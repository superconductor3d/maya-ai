/* Recreated: index.html MediaPipe FaceLandmarker tracker
   Camera face landmarks + blendshapes mapped through the face
   bridge: nose position, roll, mouth open, smile, blink.
   Camera starts only on an explicit user tap. */
window.Hyper3D = window.Hyper3D || {};
Hyper3D.FaceTracker = (function () {
  async function start(videoEl, face, onUpdate) {
    var stream = await navigator.mediaDevices.getUserMedia(
      { video:{ facingMode:'user' }, audio:false });
    videoEl.srcObject = stream; videoEl.playsInline = true; videoEl.muted = true;
    await videoEl.play();
    var vision = await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs');
    var fileset = await vision.FilesetResolver.forVisionTasks(
      'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm');
    var lm = await vision.FaceLandmarker.createFromOptions(fileset, {
      baseOptions:{ modelAssetPath:'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task' },
      runningMode:'VIDEO', numFaces:1, outputFaceBlendshapes:true });
    var alive = true;
    function bs(res, name) {
      try { var cats = res.faceBlendshapes[0].categories;
        for (var i=0;i<cats.length;i++) if (cats[i].categoryName===name) return cats[i].score;
      } catch (e) {} return 0;
    }
    (function loop() {
      if (!alive) return;
      try {
        var res = lm.detectForVideo(videoEl, performance.now());
        var pts = res.faceLandmarks && res.faceLandmarks[0];
        if (pts) {
          var nose=pts[1], eyeL=pts[159], eyeR=pts[386],
              lipTop=pts[13], lipBot=pts[14];
          var mx=(nose.x-.5)*2, my=(nose.y-.5)*2;
          var roll=Math.atan2(eyeR.y-eyeL.y, eyeR.x-eyeL.x);
          var mouthOpen=Math.max(bs(res,'jawOpen'),
            Math.max(0, Math.min(1, (lipBot.y-lipTop.y)*8)));
          var smile=Math.max(bs(res,'mouthSmileLeft'), bs(res,'mouthSmileRight'));
          var blink=Math.max(bs(res,'eyeBlinkLeft'), bs(res,'eyeBlinkRight'));
          face.tracker={ mx:mx, my:my, roll:roll, mouthOpen:mouthOpen,
            smile:smile, blink:blink, landmarks:pts };
          face.gaze.x=mx; face.gaze.y=-my;
          face.jaw=mouthOpen; face.blink=blink;
          if (face.au) { face.au.corner=smile; face.au.tilt=roll; }
          if (onUpdate) onUpdate(face);
        }
      } catch (e) {}
      requestAnimationFrame(loop);
    })();
    return { stop:function(){ alive=false;
      stream.getTracks().forEach(function(t){ t.stop(); }); } };
  }
  return { start:start };
})();
