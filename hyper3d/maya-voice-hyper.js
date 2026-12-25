/* Recreated: merge/maya-voice-hyper.js
   Every voice route drives the face bridge / lip sync: jaw and
   viseme follow the spoken words at 90ms sync updates. */
window.Hyper3D = window.Hyper3D || {};
Hyper3D.VoiceHyper = (function () {
  function create(face, speakFn) {
    var timer = null;
    function start(text) {
      stop();
      face.talking = true;
      var words = String(text || '').split(/\s+/), i = 0;
      timer = setInterval(function () {
        var w = words[i++ % Math.max(words.length,1)] || '';
        var open = /[aeiou]/i.test(w) ? .75 : .35;
        face.jaw = (face.jaw || 0) * .45 + open * .55;
        face.viseme = /[oouw]/i.test(w) ? 3 : /[eiy]/i.test(w) ? 4 : /[bmp]/i.test(w) ? 1 : 2;
      }, 90);
    }
    function stop() {
      if (timer) clearInterval(timer); timer = null;
      face.jaw = 0; face.talking = false; face.viseme = 0;
    }
    function speak(text) {
      start(text);
      var est = Math.max(1600, String(text || '').length * 62);
      setTimeout(stop, est);
      if (speakFn) return speakFn(text);
    }
    return { start:start, stop:stop, speak:speak };
  }
  return { create:create };
})();
