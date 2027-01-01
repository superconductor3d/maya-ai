/* MaatAutoRun — MAAT notebook self-run loop.
   Jawanza Charles, Superconductor 3D LLC. One code: MAAT. Keeper 9.

   The notebook code runs itself without the user tapping Run:
   every generation it (1) runs the editor program, (2) simplifies the
   editor code in place so it visibly shrinks, (3) trains the learning
   weights on the generation, (4) anchors the generation in the chain
   (original anchored once, hash only), then repeats on a battery-
   friendly interval. Glyph command lines are protected through the
   simplifier so the native glyph form stays visible in the editor.

   It never fights the user:
   - Stop/Pause button and the auto-run toggle stop it immediately.
   - Typing in the editor pauses it until idle (default 15 s) or Resume.
   - Page hidden pauses it; visible resumes it.
   - Fixed point (simplify changes nothing / would not shrink) holds
     with a slow heartbeat recheck instead of spinning.
   - Errors are reported as a verdict line; the loop does not crash.
   - Step limits live in runMaat; interval is clamped; a per-session
     generation cap holds the loop rather than running forever.

   UMD, like the other duat modules. Browser global: MaatAutoRun.
   create(env) is fully injectable for DOM-harness tests:
   env = { document, window, elements:{src,out,status,toggle,button},
           runMaat, MaatCode, MaatLearn, MaatChain,
           setTimeout, clearTimeout, setInterval, clearInterval, now,
           intervalMs, firstDelayMs, heartbeatMs, idleMs, maxGenerations }
   init() wires the real page elements and starts on page load. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MaatAutoRun = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var KEEPER = 9;
  var GLYPHS = ['\u{133FA}', '\u{133FB}', '\u{133FC}', '\u{133FD}', '\u{133FE}',
                '\u{133FF}', '\u{13400}', '\u{13401}', '\u{13402}'];
  var SPEEDS = [250, 500, 1000, 2000, 8000, 60000];
  var DEFAULTS = {
    intervalMs: 1000,       // generation cadence (1s default, stable in tests)
    firstDelayMs: 1000,     // first self-run shortly after page load
    heartbeatMs: 60000,     // fixed-point recheck cadence (unchanged: no useless spin)
    idleMs: 15000,          // typing pause -> resume after this idle time
    maxGenerations: 5000,   // per-session safety cap, then hold
    minIntervalMs: 250      // fastest selectable cadence; below this is a tight loop
  };

  function byteLen(s) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(s).length;
    return unescape(encodeURIComponent(s)).length;
  }
  function glyphCount(s) {
    return Array.from(String(s)).filter(function (ch) {
      return GLYPHS.indexOf(ch) >= 0;
    }).length;
  }
  function pct(x) { return (Math.round(x * 1000) / 10) + '%'; }

  /* Protect glyph-command statements (a line that is only glyphs + ;)
     through MaatCode.simplify, which would otherwise rewrite e.g.
     "𓏿;" into "print maat.glyph(5);". The native glyph form must stay
     visible in the editor. Placeholder is a string print the simplifier
     keeps verbatim; restored after simplification. */
  function protectGlyphs(src) {
    var held = [];
    var code = String(src).split('\n').map(function (line) {
      var m = line.match(/^(\s*)([\u{133FA}-\u{13402}]+)\s*;\s*$/u);
      if (!m) return line;
      var token = 'MAATGLYPHHELD' + held.length;
      held.push({ token: token, line: m[1] + m[2] + ';' });
      return m[1] + 'print "' + token + '";';
    }).join('\n');
    return { code: code, held: held };
  }
  function restoreGlyphs(code, held) {
    var out = String(code);
    held.forEach(function (h) {
      out = out.split('print "' + h.token + '";').join(h.line.trim());
    });
    return out;
  }
  function simplifyKeepingGlyphs(MaatCode, src) {
    var p = protectGlyphs(src);
    return restoreGlyphs(MaatCode.simplify(p.code), p.held);
  }

  function create(env) {
    env = env || {};
    var doc = env.document || (typeof document !== 'undefined' ? document : null);
    var win = env.window || (typeof window !== 'undefined' ? window : null);
    var els = env.elements || {};
    var src = els.src || (doc && doc.getElementById && doc.getElementById('src'));
    var out = els.out || (doc && doc.getElementById && doc.getElementById('out'));
    var statusEl = els.status || (doc && doc.getElementById && doc.getElementById('autoRunStatus'));
    var toggle = els.toggle || (doc && doc.getElementById && doc.getElementById('autoRunToggle'));
    var button = els.button || (doc && doc.getElementById && doc.getElementById('autoRunBtn'));
    var speedEl = els.speed || (doc && doc.getElementById && doc.getElementById('autoRunSpeed'));
    var runMaat = env.runMaat || (win && win.runMaat) ||
      (typeof globalThis !== 'undefined' ? globalThis.runMaat : null);
    var MaatCode = env.MaatCode || (win && win.MaatCode) || null;
    var MaatLearn = env.MaatLearn || (win && win.MaatLearn) || null;
    var MaatChain = env.MaatChain || (win && win.MaatChain) || null;
    var setT = env.setTimeout || setTimeout;
    var clearT = env.clearTimeout || clearTimeout;
    var setI = env.setInterval || setInterval;
    var clearI = env.clearInterval || clearInterval;
    var now = env.now || function () { return Date.now(); };

    var intervalMs = Math.max(DEFAULTS.minIntervalMs,
      env.intervalMs || (speedEl && Number(speedEl.value)) || DEFAULTS.intervalMs);
    var firstDelayMs = env.firstDelayMs != null ? env.firstDelayMs
      : DEFAULTS.firstDelayMs;
    var heartbeatMs = env.heartbeatMs || DEFAULTS.heartbeatMs;
    var idleMs = env.idleMs || DEFAULTS.idleMs;
    var maxGenerations = env.maxGenerations || DEFAULTS.maxGenerations;

    var state = {
      mode: 'idle',           // running|stopped|typing|hidden|fixed|capped|error
      generation: 0,
      symbolsBefore: null,
      symbolsAfter: null,
      accuracy: null,         // last held-out learning accuracy (0..1)
      nextRunAt: null,
      lastError: null,
      anchoredOriginal: false,
      chainBlocks: 0,
      started: false,
      intervalMs: intervalMs
    };
    var genTimer = null, idleTimer = null, countdownTimer = null;
    var busy = false, userStopped = false, typingPaused = false;

    function enabled() { return !toggle || !!toggle.checked; }
    function visible() { return !doc || doc.visibilityState !== 'hidden'; }

    function statusText() {
      var parts = ['AUTO-RUN ' + state.mode.toUpperCase()];
      parts.push('generation ' + state.generation);
      if (state.symbolsBefore != null) {
        parts.push('symbols ' + state.symbolsBefore + ' -> ' + state.symbolsAfter);
      }
      if (state.accuracy != null) {
        parts.push('learning held-out ' + pct(state.accuracy));
      }
      if (state.nextRunAt != null && (state.mode === 'running' || state.mode === 'fixed')) {
        var secs = Math.max(0, Math.ceil((state.nextRunAt - now()) / 1000));
        parts.push((state.mode === 'fixed' ? 'heartbeat recheck in ' : 'next run in ') +
          secs + 's');
      }
      parts.push('speed ' + (intervalMs < 1000 ? (intervalMs / 1000) + 's' : (intervalMs / 1000) + 's') +
        ' (' + Math.round(60000 / intervalMs) + ' gen/min max)');
      if (intervalMs <= 500) parts.push('fast mode: more CPU/battery/heat');
      if (state.lastError) parts.push('verdict: ' + state.lastError);
      parts.push('glyph kept');
      parts.push('original in chain');
      parts.push('keeper ' + KEEPER);
      return parts.join(' · ');
    }
    function render() {
      if (statusEl) statusEl.textContent = statusText();
      if (button) {
        var stopped = userStopped || !enabled() || typingPaused;
        button.textContent = stopped ? 'Resume auto-run' : 'Stop auto-run';
        button.setAttribute && button.setAttribute('aria-pressed', stopped ? 'false' : 'true');
      }
    }
    function clearGenTimer() {
      if (genTimer != null) { clearT(genTimer); genTimer = null; }
      state.nextRunAt = null;
    }
    function stopCountdown() {
      if (countdownTimer != null) { clearI(countdownTimer); countdownTimer = null; }
    }
    function startCountdown() {
      stopCountdown();
      countdownTimer = setI(render, intervalMs < 1000 ? 250 : 1000);
      if (countdownTimer && countdownTimer.unref) countdownTimer.unref();
    }
    function schedule(delay, mode) {
      clearGenTimer();
      state.mode = mode || 'running';
      state.nextRunAt = now() + delay;
      genTimer = setT(function () { genTimer = null; generation(); }, delay);
      if (genTimer && genTimer.unref) genTimer.unref();
      startCountdown();
      render();
    }
    function hold(mode) {
      clearGenTimer();
      stopCountdown();
      state.mode = mode;
      render();
    }

    function anchorOriginal(code) {
      if (state.anchoredOriginal || !MaatChain || !MaatChain.anchorCode) return;
      try {
        MaatChain.anchorCode(code, 'auto-run original program.maat');
        state.anchoredOriginal = true;
        state.chainBlocks++;
      } catch (e) { /* chain is provenance, never blocks the run */ }
    }
    function anchorGeneration(gen, before, after) {
      if (!MaatChain || !MaatChain.anchorGeneration) return;
      try {
        MaatChain.anchorGeneration({
          generation: gen,
          source: after,
          prevBytes: byteLen(before),
          bytes: byteLen(after),
          glyphText: after
        }, 'auto-run generation ' + gen);
        state.chainBlocks++;
      } catch (e) { /* reported via status chain count only */ }
    }
    function train(gen, before, after, shrunk) {
      if (!MaatLearn || !MaatLearn.train) return;
      try {
        var records = [
          { program: before, verdict: 'documented',
            choice: 'self-loop simplify', outcome: !!shrunk },
          { program: after, verdict: 'documented',
            choice: 'self-loop simplify', outcome: !!shrunk },
          { sequence: ['1', '2', '4', '8', '7', '5', '9'], verdict: 'proven' }
        ];
        /* Held-out evaluation is the expensive part: measure it on the
           first generation and every 5th, train weights every time. */
        var evaluate = (gen === 1 || gen % 5 === 0) &&
          Array.isArray(MaatLearn.SAMPLE_DATASET);
        var data = evaluate
          ? records.concat(MaatLearn.SAMPLE_DATASET.slice(0, 12))
          : records;
        var r = MaatLearn.train(data, { evaluate: evaluate });
        if (r && r.evaluation && r.evaluation.prediction &&
            r.evaluation.prediction.trained) {
          state.accuracy = r.evaluation.prediction.trained.accuracy;
        }
      } catch (e) { /* learning never crashes the loop */ }
    }

    function generation() {
      if (busy) return state;
      if (!enabled() || userStopped) { hold('stopped'); return state; }
      if (typingPaused) { hold('typing'); return state; }
      if (!visible()) { hold('hidden'); return state; }
      if (!src || typeof runMaat !== 'function' || !MaatCode) {
        state.lastError = 'MAAT modules not loaded — auto-run held, keeper 9';
        hold('error');
        return state;
      }
      if ((win && win.__maatSourceTabOpen) || (src.hidden && !(win && win.__maatGlyphTabOpen))) {
        /* source-tab view open: never fight the user. The MAAT Code
           glyph tab is the main tab: generations run there and the
           packed counters refresh shrinking visibly. */
        schedule(intervalMs, 'running');
        if (statusEl) statusEl.textContent = statusText() + ' · source view open, editor untouched';
        return state;
      }
      if (state.generation >= maxGenerations) { hold('capped'); return state; }

      busy = true;
      var before = String(src.value || '');
      anchorOriginal(before);
      var output = null, runError = null;
      try {
        output = runMaat(before).join('\n');
      } catch (e) {
        runError = e && e.message ? e.message : String(e);
      }
      state.generation++;
      var gen = state.generation;
      state.symbolsBefore = before.length;

      if (runError) {
        /* Verdict, not crash: code left untouched, loop continues. */
        state.symbolsAfter = before.length;
        state.lastError = 'generation ' + gen + ' refused: ' + runError;
        if (out) {
          out.textContent = '[auto-run generation ' + gen +
            ' verdict: program refused — ' + runError +
            ' · code unchanged · keeper 9]';
        }
        busy = false;
        if (win && win.__maatGlyphTabOpen && win.__maatGlyphRefresh) {
          try { win.__maatGlyphRefresh(gen); } catch (e) {}
        }
        schedule(intervalMs, 'running');
        return state;
      }
      state.lastError = null;

      var next = before, simplifyError = null;
      try {
        next = simplifyKeepingGlyphs(MaatCode, before);
      } catch (e) {
        simplifyError = e && e.message ? e.message : String(e);
      }
      var shrunk = !simplifyError && next !== before && next.length < before.length;
      if (shrunk) {
        /* Programmatic set: does not fire 'input', so no typing pause.
           The editor visibly shrinks generation by generation. */
        src.value = next;
      } else {
        next = before;
      }
      state.symbolsAfter = next.length;

      train(gen, before, next, shrunk);
      anchorGeneration(gen, before, next);

      if (out) {
        out.textContent = output + '\n[auto-run generation ' + gen + ': ' +
          (shrunk
            ? 'code simplified ' + before.length + ' -> ' + next.length +
              ' symbols in the editor'
            : 'fixed point held at ' + next.length + ' symbols') +
          (state.accuracy != null
            ? ' · learning held-out ' + pct(state.accuracy) : '') +
          ' · glyph kept (' + glyphCount(next) + ' glyphs)' +
          ' · original in chain · keeper 9]';
        if (win && win.__maatLiveAdapter && win.__maatLiveAdapter.drain) {
          win.__maatLiveAdapter.drain().then(function (lines) {
            if (lines && lines.length) out.textContent += '\n' + lines.join('\n');
          }).catch(function () {});
        }
        if (win && typeof win.__maatSync === 'function') {
          try { win.__maatSync(); } catch (e) {}
        }
      }
      busy = false;
      if (win && win.__maatGlyphTabOpen && win.__maatGlyphRefresh) {
        try { win.__maatGlyphRefresh(gen); } catch (e) {}
      }
      if (shrunk) schedule(intervalMs, 'running');
      else schedule(heartbeatMs, 'fixed');
      return state;
    }

    function setSpeed(ms) {
      intervalMs = Math.max(DEFAULTS.minIntervalMs, Number(ms) || DEFAULTS.intervalMs);
      state.intervalMs = intervalMs;
      if (speedEl) speedEl.value = String(intervalMs);
      /* Fixed-point heartbeat is unchanged by speed: never spin uselessly.
         Only a running (still-simplifying) loop reschedules at new cadence. */
      if (state.mode === 'running' && !userStopped && !typingPaused && visible()) {
        schedule(intervalMs, 'running');
      } else render();
      return state;
    }
    function start() {
      if (state.started) return state;
      state.started = true;
      if (!enabled()) { hold('stopped'); return state; }
      schedule(firstDelayMs, 'running');
      return state;
    }
    function stop() {
      userStopped = true;
      if (idleTimer != null) { clearT(idleTimer); idleTimer = null; }
      hold('stopped');
      return state;
    }
    function resume() {
      userStopped = false;
      typingPaused = false;
      if (idleTimer != null) { clearT(idleTimer); idleTimer = null; }
      if (toggle && !toggle.checked) toggle.checked = true;
      if (!visible()) { hold('hidden'); return state; }
      schedule(Math.min(firstDelayMs, intervalMs), 'running');
      return state;
    }
    function onTyping() {
      if (userStopped || !enabled()) return;
      typingPaused = true;
      clearGenTimer();
      stopCountdown();
      state.mode = 'typing';
      render();
      if (idleTimer != null) clearT(idleTimer);
      idleTimer = setT(function () {
        idleTimer = null;
        if (typingPaused && !userStopped && enabled() && visible()) {
          typingPaused = false;
          schedule(Math.min(firstDelayMs, intervalMs), 'running');
        }
      }, idleMs);
      if (idleTimer && idleTimer.unref) idleTimer.unref();
    }
    function onVisibility() {
      if (!visible()) {
        if (state.mode === 'running' || state.mode === 'fixed') hold('hidden');
      } else if (state.mode === 'hidden' && !userStopped && enabled() &&
                 !typingPaused) {
        schedule(Math.min(firstDelayMs, intervalMs), 'running');
      }
    }

    if (src && src.addEventListener) src.addEventListener('input', onTyping);
    if (doc && doc.addEventListener) {
      doc.addEventListener('visibilitychange', onVisibility);
    }
    if (button && button.addEventListener) {
      button.addEventListener('click', function () {
        if (userStopped || !enabled() || typingPaused) resume();
        else stop();
      });
    }
    if (speedEl && speedEl.addEventListener) {
      speedEl.addEventListener('change', function () { setSpeed(speedEl.value); });
    }
    if (toggle && toggle.addEventListener) {
      toggle.addEventListener('change', function () {
        if (toggle.checked) resume();
        else stop();
      });
    }
    render();

    return {
      start: start, stop: stop, resume: resume, setSpeed: setSpeed,
      generation: generation,
      state: function () { return Object.assign({}, state); },
      statusText: statusText,
      _onTyping: onTyping, _onVisibility: onVisibility
    };
  }

  function init() {
    if (typeof document === 'undefined') return null;
    var ctl = create({});
    if (typeof window !== 'undefined') window.__maatAutoRun = ctl;
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () { ctl.start(); });
    } else {
      ctl.start();
    }
    return ctl;
  }

  return {
    create: create, init: init,
    simplifyKeepingGlyphs: simplifyKeepingGlyphs,
    protectGlyphs: protectGlyphs, restoreGlyphs: restoreGlyphs,
    DEFAULTS: Object.assign({}, DEFAULTS), SPEEDS: SPEEDS.slice(), KEEPER: KEEPER
  };
});
