// Maya outer-page hook. Design untouched: no DOM/CSS changes, only
// routing, the actual inner speak() talking swap, and faster speech.
(function () {
  'use strict';
  if (window.__mayaAskHooked) return;
  window.__mayaAskHooked = 1;
  var RATE = 1.18;          // speechSynthesis fallback rate (was ~0.94-1.08)
  var PLAYBACK = 1.12;      // backend-audio playbackRate (was 1.0)
  var hooked = [];

  function topicOf(text) {
    var m = String(text || '').trim().match(/^(?:please\s+)?(?:teach\s+me|teach|i\s+want\s+to\s+learn|learn)(?:\s+about)?\s+(.+?)[.!?]*$/i);
    if (!m) return null;
    var t = m[1].trim().replace(/^(?:me\s+)?(?:about\s+)?/i, '');
    return t && t.length < 80 ? t : null;
  }
  function route(text) {
    var t = topicOf(text);
    if (!t) return false;
    location.href = 'lesson.html?topic=' + encodeURIComponent(t);
    return true;
  }
  window.__mayaRoute = route;

  function setTalking(win, on) {
    try { if (win.mayaAnim) win.mayaAnim(on ? 'talking' : 'idle'); } catch (e) {}
    try {
      var v = win.document.querySelector('#avatar video, video');
      if (v) {
        var want = on ? 'anim/talking.mp4' : 'anim/idle.mp4';
        if ((v.getAttribute('src') || '').indexOf(want) < 0) { v.src = want; }
        v.muted = true; v.loop = true;
        var p = v.play(); if (p && p.catch) p.catch(function () {});
      }
    } catch (e) {}
  }

  function hookFetch(win) {
    if (!win.fetch || win.fetch.__mayaHooked) return;
    var orig = win.fetch;
    var wrapped = function (input, init) {
      var url = typeof input === 'string' ? input : (input && input.url) || '';
      // Never leave the phone stuck on "thinking": cap chat/voice calls.
      if (/maya-ai|maya-voice/.test(url) && !(init && init.signal) && win.AbortController) {
        var ctl = new win.AbortController();
        init = Object.assign({}, init || {}, { signal: ctl.signal });
        setTimeout(function () { try { ctl.abort(); } catch (e) {} }, 30000);
      }
      return orig.call(this, input, init);
    };
    wrapped.__mayaHooked = 1;
    try { win.fetch = wrapped; } catch (e) {}
  }

  function hookWin(win) {
    if (!win || hooked.indexOf(win) >= 0) return;
    var doc;
    try { doc = win.document; } catch (e) { return; }
    if (!doc) return;
    hooked.push(win);
    hookFetch(win);

    // Actual speak(): inner app defines window.speak (not speechSynthesis).
    var tries = 0;
    var iv = setInterval(function () {
      tries++;
      try {
        if (typeof win.speak === 'function' && !win.speak.__mayaHooked) {
          var origSpeak = win.speak;
          var wrappedSpeak = function (text) {
            var r = origSpeak.apply(this, arguments);
            // If TTS never starts, clear the stuck thinking/talking state.
            var wait = Math.min(20000, 6000 + String(text || '').length * 60);
            setTimeout(function () {
              try {
                var a = doc.querySelector('audio');
                if ((!a || a.paused) && !win.speechSynthesis.speaking) setTalking(win, false);
              } catch (e) {}
            }, wait);
            return r;
          };
          wrappedSpeak.__mayaHooked = 1;
          win.speak = wrappedSpeak;
        }
        if (typeof win.send === 'function' && !win.send.__mayaHooked) {
          var origSend = win.send;
          var wrappedSend = function (text) {
            if (route(text)) return;
            return origSend.apply(this, arguments);
          };
          wrappedSend.__mayaHooked = 1;
          win.send = wrappedSend;
        }
      } catch (e) {}
      if (tries > 80) clearInterval(iv);
    }, 250);

    // Talking swap tied to real audio playback, at faster rate.
    doc.addEventListener('play', function (e) {
      var a = e.target;
      if (a && a.tagName === 'AUDIO') {
        try { a.playbackRate = PLAYBACK; a.preservesPitch = true; } catch (err) {}
        setTalking(win, true);
      }
    }, true);
    ['ended', 'pause', 'error'].forEach(function (ev) {
      doc.addEventListener(ev, function (e) {
        if (e.target && e.target.tagName === 'AUDIO') setTalking(win, false);
      }, true);
    });

    // Fallback voice: faster rate + talking swap on utterance start/end.
    try {
      var ss = win.speechSynthesis;
      if (ss && !ss.speak.__mayaHooked) {
        var origSS = ss.speak.bind(ss);
        var wrappedSS = function (u) {
          try {
            u.rate = RATE;
            var os = u.onstart, oe = u.onend;
            u.onstart = function () { setTalking(win, true); if (os) os.apply(this, arguments); };
            u.onend = function () { setTalking(win, false); if (oe) oe.apply(this, arguments); };
          } catch (e) {}
          return origSS(u);
        };
        wrappedSS.__mayaHooked = 1;
        ss.speak = wrappedSS;
      }
    } catch (e) {}

    // teach/learn X typed in either the outer or inner form -> lesson.
    doc.addEventListener('submit', function (e) {
      try {
        var f = e.target;
        var input = f && f.querySelector && f.querySelector('input,textarea');
        if (input && route(input.value)) { e.preventDefault(); e.stopPropagation(); }
      } catch (err) {}
    }, true);
  }

  function scan() {
    hookWin(window);
    var frames = document.querySelectorAll('iframe');
    for (var i = 0; i < frames.length; i++) {
      try { hookWin(frames[i].contentWindow); } catch (e) {}
    }
  }
  scan();
  setInterval(scan, 500);
})();
/* v10: inject maya-talk.js into the inner avatar iframe. It forces
   talking.mp4 on the same visible video on speak start, idle.mp4 on end. */
(function () {
  var test = /[?&]talktest=1/.test(location.search);
  function inject() {
    document.querySelectorAll('iframe').forEach(function (f) {
      try {
        var w = f.contentWindow, d = f.contentDocument;
        if (!w || !d || !d.head || w.__mayaTalkInjected) return;
        w.__mayaTalkInjected = true;
        if (test) {
          try { w.history.replaceState(null, '',
            w.location.pathname + '?talktest=1'); } catch (e) {}
        }
        var s = d.createElement('script');
        s.src = 'maya-talk.js?v=10';
        d.head.appendChild(s);
      } catch (e) {}
    });
  }
  inject();
  setInterval(inject, 500);
})();
/* v12 injector (cache-bust) */
(function () {
  var test = /[?&]talktest=1/.test(location.search);
  function inject12() {
    document.querySelectorAll('iframe').forEach(function (f) {
      try {
        var w = f.contentWindow, d = f.contentDocument;
        if (!w || !d || !d.head || w.__mayaTalk12) return;
        w.__mayaTalk12 = true;
        if (test) { try { w.history.replaceState(null, '',
          w.location.pathname + '?talktest=1'); } catch (e) {} }
        var s = d.createElement('script');
        s.src = 'maya-talk.js?v=12'; d.head.appendChild(s);
      } catch (e) {}
    });
  }
  inject12(); setInterval(inject12, 500);
})();
(function(){var t=/[?&]talktest=1/.test(location.search);function i13(){document.querySelectorAll('iframe').forEach(function(f){try{var w=f.contentWindow,d=f.contentDocument;if(!w||!d||!d.head||w.__mayaTalk13)return;w.__mayaTalk13=true;if(t){try{w.history.replaceState(null,'',w.location.pathname+'?talktest=1')}catch(e){}}var s=d.createElement('script');s.src='maya-talk.js?v=13';d.head.appendChild(s)}catch(e){}})}i13();setInterval(i13,500)})();
