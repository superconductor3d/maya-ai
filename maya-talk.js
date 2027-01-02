/* v10: force talking.mp4 on the SAME visible avatar <video> while speaking,
   idle.mp4 on that same element when speech ends. Faded edges, no square. */
(function () {
  var TALK = 'anim/talking.mp4', IDLE = 'anim/idle.mp4';
  var el = null, mode = 'idle', timer = null, orig = window.mayaAnim || null;
  var test = /[?&]talktest=1/.test(location.search);

  var css = document.createElement('style');
  css.textContent =
    '#avatar{overflow:hidden!important;border-radius:24px!important;' +
    '-webkit-mask-image:radial-gradient(ellipse 92% 92% at 50% 50%,#000 62%,transparent 98%)!important;' +
    'mask-image:radial-gradient(ellipse 92% 92% at 50% 50%,#000 62%,transparent 98%)!important}' +
    '#avatar video{transition:opacity .35s ease!important;object-fit:cover!important;' +
    '-webkit-mask-image:radial-gradient(ellipse 92% 92% at 50% 50%,#000 62%,transparent 98%)!important;' +
    'mask-image:radial-gradient(ellipse 92% 92% at 50% 50%,#000 62%,transparent 98%)!important}';
  document.head.appendChild(css);

  function videos() {
    return Array.prototype.slice.call(document.querySelectorAll('#avatar video'));
  }
  function pick() {
    if (el && document.contains(el)) return el;
    var best = null, bo = -1;
    videos().forEach(function (v) {
      var o = parseFloat(getComputedStyle(v).opacity || '0');
      if (o > bo) { bo = o; best = v; }
    });
    el = best;
    return el;
  }
  function badge() {
    if (!test) return;
    var b = document.getElementById('mayaTalkBadge');
    if (!b) {
      b = document.createElement('div'); b.id = 'mayaTalkBadge';
      b.style.cssText = 'position:fixed;left:8px;right:8px;top:8px;z-index:99999;' +
        'background:rgba(0,0,0,.85);color:#7CFC9A;font:700 15px monospace;' +
        'padding:10px;border-radius:12px;word-break:break-all';
      document.body.appendChild(b);
    }
    var s = window.__mayaTalkState || {};
    b.textContent = 'TALKTEST mode=' + s.mode + ' src=' + s.src +
      ' paused=' + s.paused + ' opacity=' + s.opacity + ' sameEl=' + s.sameEl;
  }
  function force(file, label) {
    var v = pick();
    if (!v) return;
    videos().forEach(function (x) {
      x.style.opacity = x === v ? '1' : '0';
      x.style.zIndex = x === v ? '2' : '1';
      if (x !== v) { try { x.pause(); } catch (e) {} }
    });
    v.muted = true; v.loop = true; v.playsInline = true;
    v.setAttribute('playsinline', ''); v.setAttribute('muted', '');
    if (!v.src || v.src.indexOf(file) === -1) { v.src = file; v.load(); }
    var p = v.play();
    if (p && p.catch) p.catch(function () {});
    window.__mayaTalkState = {
      mode: label, src: v.currentSrc || v.src, paused: v.paused,
      opacity: v.style.opacity, sameEl: true, at: Date.now()
    };
    document.documentElement.dataset.mayaTalk = label;
    badge();
  }
  function enforce() { force(mode === 'talking' ? TALK : IDLE, mode); }

  window.mayaForceTalk = function (on) {
    mode = on ? 'talking' : 'idle';
    enforce();
    clearInterval(timer);
    timer = setInterval(enforce, 150);
    if (!on) setTimeout(function () {
      if (mode === 'idle') { clearInterval(timer); timer = null; enforce(); }
    }, 4000);
  };

  /* Inner speak() calls mayaAnim('talking') on audio playing and
     mayaAnim('thinking') when the queue empties. Route both here and do
     NOT call the original: its 250ms interval crossfades to the back
     <video> and falls back to thinking/listening on any play() rejection,
     which is the stuck thinking square. */
  window.mayaAnim = function (state) {
    if (state === 'talking') { window.mayaForceTalk(true); return; }
    if (state === 'idle') { window.mayaForceTalk(false); return; }
    if (state === 'thinking' && mode === 'talking') {
      window.mayaForceTalk(false); return;
    }
    clearInterval(timer); timer = null; mode = state;
    if (orig) orig(state);
  };

  /* Any DOM <audio> that starts/stops also drives the same element. */
  setInterval(function () {
    document.querySelectorAll('audio').forEach(function (a) {
      if (a.__mayaHooked) return; a.__mayaHooked = true;
      a.addEventListener('playing', function () { window.mayaForceTalk(true); });
      a.addEventListener('ended', function () { window.mayaForceTalk(false); });
      a.addEventListener('pause', function () {
        if (a.ended) window.mayaForceTalk(false);
      });
    });
  }, 500);

  function init() { pick(); force(IDLE, 'idle'); }
  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', init);
  else init();

  /* ?talktest=1 : audible simulated speak, talking during, idle after. */
  if (test) {
    window.addEventListener('load', function () {
      setTimeout(function () {
        var done = false;
        function finish() {
          if (done) return; done = true; window.mayaForceTalk(false);
        }
        window.mayaForceTalk(true);
        try {
          var u = new SpeechSynthesisUtterance(
            'Hello, this is Maya talking. Watch the avatar while I speak, ' +
            'then it should return to idle when I finish.');
          u.onstart = function () { window.mayaForceTalk(true); };
          u.onend = finish; u.onerror = finish;
          speechSynthesis.cancel(); speechSynthesis.speak(u);
        } catch (e) {}
        setTimeout(finish, 9000);
      }, 800);
    });
  }
})();
/* talktest also when injected after load (outer iframe injector) */
(function () {
  if (!/[?&]talktest=1/.test(location.search) || window.__mayaTalkTestRan) return;
  window.__mayaTalkTestRan = true;
  setTimeout(function () {
    var done = false;
    function finish() { if (!done) { done = true; window.mayaForceTalk(false); } }
    window.mayaForceTalk(true);
    try {
      var u = new SpeechSynthesisUtterance(
        'Hello, this is Maya talking. Watch the avatar while I speak, ' +
        'then it should return to idle when I finish.');
      u.onstart = function () { window.mayaForceTalk(true); };
      u.onend = finish; u.onerror = finish;
      speechSynthesis.cancel(); speechSynthesis.speak(u);
    } catch (e) {}
    setTimeout(finish, 9000);
  }, 1000);
})();
/* v12: inner frame may be img#maya with no #avatar video. Use any video,
   else create ONE video over the img and reuse that same element. */
(function () {
  var TALK = 'anim/talking.mp4', IDLE = 'anim/idle.mp4';
  var el = null, mode = 'idle', timer = null;
  var test = /[?&]talktest=1/.test(location.search);
  var base = location.href.indexOf('/maya-ai/') > -1 ?
    location.origin + '/maya-ai/' : location.href.replace(/[^/]*$/, '');
  function pick() {
    if (el && document.contains(el)) return el;
    el = document.querySelector('#avatar video') ||
         document.querySelector('video');
    if (!el) {
      var img = document.querySelector('#maya, img');
      el = document.createElement('video');
      el.id = 'mayaTalkVideo';
      el.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;' +
        'object-fit:cover;z-index:5;transition:opacity .35s ease;' +
        '-webkit-mask-image:radial-gradient(ellipse 92% 92% at 50% 50%,#000 62%,transparent 98%);' +
        'mask-image:radial-gradient(ellipse 92% 92% at 50% 50%,#000 62%,transparent 98%)';
      if (img && img.parentNode) {
        if (getComputedStyle(img.parentNode).position === 'static')
          img.parentNode.style.position = 'relative';
        img.parentNode.appendChild(el);
      } else document.body.appendChild(el);
    }
    return el;
  }
  function badge() {
    if (!test) return;
    var b = document.getElementById('mayaTalkBadge');
    if (!b) {
      b = document.createElement('div'); b.id = 'mayaTalkBadge';
      b.style.cssText = 'position:fixed;left:8px;right:8px;top:8px;z-index:99999;' +
        'background:rgba(0,0,0,.88);color:#7CFC9A;font:700 15px monospace;' +
        'padding:10px;border-radius:12px;word-break:break-all';
      document.body.appendChild(b);
    }
    var s = window.__mayaTalkState || {};
    b.textContent = 'TALKTEST mode=' + s.mode + ' src=' + s.src +
      ' paused=' + s.paused + ' opacity=' + s.opacity + ' sameEl=' + s.sameEl;
  }
  function force() {
    var v = pick();
    var file = mode === 'talking' ? TALK : IDLE;
    document.querySelectorAll('video').forEach(function (x) {
      x.style.opacity = x === v ? '1' : '0';
      if (x !== v) { try { x.pause(); } catch (e) {} }
    });
    v.muted = true; v.loop = true; v.playsInline = true;
    v.style.opacity = '1'; v.style.zIndex = '5';
    if (!v.src || v.src.indexOf(file) === -1) {
      v.src = base + file; v.load();
    }
    var p = v.play(); if (p && p.catch) p.catch(function () {});
    window.__mayaTalkState = { mode: mode, src: v.currentSrc || v.src,
      paused: v.paused, opacity: v.style.opacity, sameEl: true };
    document.documentElement.dataset.mayaTalk = mode;
    badge();
    try {
      var fr = window.parent.document.getElementById('frame');
      if (fr) { fr.style.borderRadius = '24px'; fr.style.borderColor = 'transparent';
        fr.style.webkitMaskImage =
          'radial-gradient(ellipse 96% 96% at 50% 50%,#000 72%,transparent 99%)';
        fr.style.maskImage = fr.style.webkitMaskImage; }
    } catch (e) {}
  }
  window.mayaForceTalk = function (on) {
    mode = on ? 'talking' : 'idle'; force();
    clearInterval(timer); timer = setInterval(force, 150);
    if (!on) setTimeout(function () {
      if (mode === 'idle') { clearInterval(timer); timer = null; force(); }
    }, 4000);
  };
  var prevAnim = window.mayaAnim;
  window.mayaAnim = function (state) {
    if (state === 'talking') return window.mayaForceTalk(true);
    if (state === 'idle') return window.mayaForceTalk(false);
    if (state === 'thinking' && mode === 'talking')
      return window.mayaForceTalk(false);
    if (prevAnim) prevAnim(state);
  };
  if (test && !window.__mayaTalkTest12) {
    window.__mayaTalkTest12 = true;
    setTimeout(function () {
      var done = false;
      function finish() { if (!done) { done = true; window.mayaForceTalk(false); } }
      window.mayaForceTalk(true);
      try {
        var u = new SpeechSynthesisUtterance(
          'Hello, this is Maya talking. Watch the avatar while I speak, ' +
          'then it should return to idle when I finish.');
        u.onstart = function () { window.mayaForceTalk(true); };
        u.onend = finish; u.onerror = finish;
        speechSynthesis.cancel(); speechSynthesis.speak(u);
      } catch (e) {}
      setTimeout(finish, 9000);
    }, 1000);
  }
})();
/* v13: visible proof badge on parent + faded frame edges */
(function () {
  var test = /[?&]talktest=1/.test(location.search);
  setInterval(function () {
    try {
      var pd = window.parent.document;
      var fr = pd.getElementById('frame');
      if (fr) {
        fr.style.borderRadius = '28px';
        fr.style.borderColor = 'transparent';
        fr.style.webkitMaskImage =
          'radial-gradient(ellipse 96% 96% at 50% 50%,#000 70%,transparent 99%)';
        fr.style.maskImage = fr.style.webkitMaskImage;
      }
      if (!test) return;
      var b = pd.getElementById('mayaTalkBadgeParent');
      if (!b) {
        b = pd.createElement('div'); b.id = 'mayaTalkBadgeParent';
        b.style.cssText = 'position:fixed;left:8px;right:8px;top:8px;z-index:99999;' +
          'background:rgba(0,0,0,.9);color:#7CFC9A;font:700 16px monospace;' +
          'padding:12px;border-radius:12px;word-break:break-all';
        pd.body.appendChild(b);
      }
      var s = window.__mayaTalkState || {};
      b.textContent = 'TALKTEST mode=' + s.mode + ' src=' + s.src +
        ' paused=' + s.paused + ' opacity=' + s.opacity + ' sameEl=' + s.sameEl;
    } catch (e) {}
  }, 200);
})();
