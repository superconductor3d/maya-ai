// Maya: original listening/talking WebP in the iframe's original avatar
// element (same spot/size, no overlay, no scaling). Talking only while
// speech/audio is actually playing. Edges faded with a mask only.
(function () {
  'use strict';
  var LISTENING = 'anim/listening.webp';
  var TALKING = 'anim/talking.webp';
  var MASK = 'radial-gradient(ellipse 74% 74% at 50% 50%, #000 64%, transparent 99%)';
  var forced = /[?&]mayaTalking=1(?:&|$)/.test(location.search);
  var speakingUntil = 0;
  var audioPlaying = 0;
  var avatars = [];
  var hookedDocs = [];
  var hookedWins = [];

  function abs(path) { return new URL(path, location.href).href; }

  // Fast load: fetch listening first (high priority), then preload talking
  // in idle time so the first swap never waits on the network.
  function preload(src, priority, done) {
    var img = new Image();
    try { img.fetchPriority = priority; } catch (e) {}
    img.decoding = 'async';
    img.onload = img.onerror = function () { if (done) done(); };
    img.src = abs(src);
    if (img.decode) img.decode().catch(function () {});
    return img;
  }
  preload(LISTENING, 'high', function () {
    var idle = window.requestIdleCallback || function (fn) { setTimeout(fn, 300); };
    idle(function () { preload(TALKING, 'low'); });
  });

  // Repeat visits: cache-first/stale-while-revalidate via service worker.
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js?v=1').catch(function () {});
    });
  }

  function isSpeaking() {
    if (forced) return true;
    if (audioPlaying > 0) return true;
    if (Date.now() < speakingUntil) return true;
    try { if (window.speechSynthesis && speechSynthesis.speaking) return true; } catch (e) {}
    return avatars.some(function (a) {
      try {
        var w = a.ownerDocument.defaultView;
        return !!(w && w.speechSynthesis && w.speechSynthesis.speaking);
      } catch (e) { return false; }
    });
  }

  function apply() {
    var want = abs(isSpeaking() ? TALKING : LISTENING);
    avatars.forEach(function (img) {
      if (img.src !== want) img.src = want;
    });
  }
  window.__mayaSetTalking = function (on) {
    speakingUntil = on ? Date.now() + 60000 : 0;
    apply();
  };

  function hookWindow(win) {
    if (!win || hookedWins.indexOf(win) >= 0) return;
    hookedWins.push(win);
    try {
      var synth = win.speechSynthesis;
      if (synth && !synth.__mayaHooked) {
        var origSpeak = synth.speak.bind(synth);
        synth.__mayaHooked = true;
        synth.speak = function (utter) {
          try {
            utter.addEventListener('start', function () {
              speakingUntil = Date.now() + 120000; apply();
            });
            ['end', 'error'].forEach(function (ev) {
              utter.addEventListener(ev, function () {
                speakingUntil = 0; setTimeout(apply, 60);
              });
            });
          } catch (e) {}
          return origSpeak(utter);
        };
      }
    } catch (e) {}
  }

  function hookDocument(doc) {
    if (!doc || hookedDocs.indexOf(doc) >= 0) return;
    hookedDocs.push(doc);
    // Capture phase catches play/playing/pause/ended from any <audio>
    // the chat creates later (ElevenLabs playback included).
    ['play', 'playing'].forEach(function (ev) {
      doc.addEventListener(ev, function (e) {
        if (e.target && e.target.tagName === 'AUDIO') { audioPlaying++; apply(); }
      }, true);
    });
    ['pause', 'ended', 'error', 'emptied'].forEach(function (ev) {
      doc.addEventListener(ev, function (e) {
        if (e.target && e.target.tagName === 'AUDIO') {
          audioPlaying = Math.max(0, audioPlaying - 1);
          setTimeout(apply, 60);
        }
      }, true);
    });
    hookWindow(doc.defaultView);
  }

  function adopt(img) {
    if (!img || avatars.indexOf(img) >= 0) return;
    avatars.push(img);
    // Same element, same spot/size: only make it visible above the
    // canvas layer that was covering it, and fade its edges.
    img.style.opacity = '1';
    img.style.visibility = 'visible';
    if (!img.style.position || img.style.position === 'static') {
      img.style.position = 'relative';
    }
    img.style.zIndex = '5';
    img.style.webkitMaskImage = MASK;
    img.style.maskImage = MASK;
    try { img.fetchPriority = 'high'; } catch (e) {}
    img.decoding = 'async';
    apply();
  }

  function scanDocument(doc) {
    if (!doc) return;
    hookDocument(doc);
    var img = doc.querySelector('#mayaFallbackImg, img#maya, img[alt="Maya"], img[src*="avatar"], img[src*="anim/listening"], img[src*="anim/talking"]');
    if (img) adopt(img);
  }

  function scan() {
    hookWindow(window);
    hookDocument(document);
    document.querySelectorAll('iframe').forEach(function (frame) {
      try {
        if (frame.contentDocument) scanDocument(frame.contentDocument);
      } catch (e) {}
      if (!frame.__mayaHooked) {
        frame.__mayaHooked = true;
        frame.addEventListener('load', scan);
      }
    });
    apply();
  }

  scan();
  document.addEventListener('DOMContentLoaded', scan);
  window.addEventListener('load', scan);
  // Iframe app boots asynchronously; keep adopting/checking cheaply.
  setInterval(scan, 700);
})();
