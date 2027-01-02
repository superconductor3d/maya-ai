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
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    });
  }
  function isSpeaking() {
    if (forced || audioPlaying > 0 || Date.now() < speakingUntil) return true;
    try { if (window.speechSynthesis && speechSynthesis.speaking) return true; } catch (e) {}
    return avatars.some(function (a) {
      try {
        var w = a.ownerDocument.defaultView;
        return !!(w && w.speechSynthesis && w.speechSynthesis.speaking);
      } catch (e) { return false; }
    });
  }
  function show(img) {
    // Same element/spot/size. Reasserted because the iframe app's render
    // loop resets this element; !important beats its inline resets.
    img.style.setProperty('opacity', '1', 'important');
    img.style.setProperty('visibility', 'visible', 'important');
    img.style.setProperty('display', 'block', 'important');
    img.style.setProperty('z-index', '9999', 'important');
    img.style.setProperty('-webkit-mask-image', MASK, 'important');
    img.style.setProperty('mask-image', MASK, 'important');
    // Hide only covering canvas/video siblings in the same container.
    if (img.parentElement) img.parentElement.querySelectorAll('canvas, video').forEach(function (el) { el.style.setProperty('opacity', '0', 'important'); el.style.setProperty('visibility', 'hidden', 'important'); });
    if (!img.style.position || img.style.position === 'static') {
      img.style.setProperty('position', 'relative', 'important');
    }
  }
  function apply() {
    var want = abs(isSpeaking() ? TALKING : LISTENING);
    avatars.forEach(function (img) {
      show(img);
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
    try { img.fetchPriority = 'high'; } catch (e) {}
    img.decoding = 'async';
    apply();
  }
  function scanDocument(doc) {
    if (!doc) return;
    hookDocument(doc);
    doc.querySelectorAll('#mayaFallbackImg, img#maya, img[alt="Maya"], img[src*="avatar"], img[src*="anim/listening"], img[src*="anim/talking"]').forEach(adopt);
  }
  function scan() {
    hookWindow(window);
    hookDocument(document);
    document.querySelectorAll('iframe').forEach(function (frame) {
      try { if (frame.contentDocument) scanDocument(frame.contentDocument); } catch (e) {}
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
  setInterval(scan, 300);
})();
