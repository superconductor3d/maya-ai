/* Recreated: merge/maya-hyper-layers.js
   10 animation layers wrapped around the Hyper3D model, locked
   to jaw/audio timing: breathing, blink, gaze, brow, cheek, jaw,
   head-sway, smile, idle, talking. */
window.Hyper3D = window.Hyper3D || {};
Hyper3D.Layers = (function () {
  var layers = ['breathing','blink','gaze','brow','cheek','jaw','head-sway','smile','idle','talking'];
  function start(face, onFrame) {
    var t0 = Date.now(), alive = true;
    (function frame() {
      if (!alive) return;
      var t = (Date.now() - t0) / 1000;
      face.breath = Math.sin(t * 1.4) * .5 + .5;
      face.blink = (t % 4.2) < .12 ? 1 : 0;
      face.gazeX = Math.sin(t * .37) * .18;
      face.gazeY = Math.cos(t * .29) * .10;
      face.brow = face.talking ? .35 + face.jaw * .25 : .08;
      face.cheek = face.talking ? .25 + face.jaw * .35 : .12;
      face.headSway = Math.sin(t * .55) * .035 + (face.talking ? face.jaw * .012 : 0);
      face.headTilt = Math.cos(t * .43) * .025;
      face.smile = face.talking ? .45 : .22;
      face.layers = layers;
      if (onFrame) onFrame(face);
      setTimeout(frame, 90); /* fast sync updates */
    })();
    return { layers:layers, stop:function(){ alive = false; } };
  }
  return { start:start, layers:layers };
})();
