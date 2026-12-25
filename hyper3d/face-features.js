/* Recreated: merge/face-features.js
   Feature points + per-vertex animation weights from face landmarks
   (MediaPipe indices): lids, iris, jaw, lip, cheek, brow. */
window.Hyper3D = window.Hyper3D || {};
Hyper3D.FaceFeatures = (function () {
  function features(pts, W, H) {
    function wp(i){ return { x:(pts[i].x-.5)*W, y:(.5-pts[i].y)*H }; }
    function mid(a,b){ var p=wp(a), q=wp(b); return { x:(p.x+q.x)/2, y:(p.y+q.y)/2 }; }
    return { eyeL:mid(159,145), eyeR:mid(386,374), mouth:mid(13,14),
      cornerL:wp(61), cornerR:wp(291), browL:wp(105), browR:wp(334), chin:wp(152) };
  }
  function weights(pts, W, H, basePositions) {
    var feat = features(pts, W, H);
    var count = basePositions.length / 3;
    var w = { lidL:new Float32Array(count), lidR:new Float32Array(count),
      irisL:new Float32Array(count), irisR:new Float32Array(count),
      jaw:new Float32Array(count), lip:new Float32Array(count),
      cheek:new Float32Array(count), brow:new Float32Array(count) };
    for (var vi=0; vi<count; vi++) {
      var vx=basePositions[vi*3], vy=basePositions[vi*3+1];
      var gauss=function(cx,cy,sx,sy){ var dx=(vx-cx)/sx, dy=(vy-cy)/sy; return Math.exp(-(dx*dx+dy*dy)); };
      w.lidL[vi]=gauss(feat.eyeL.x,feat.eyeL.y+.03,.16,.11);
      w.lidR[vi]=gauss(feat.eyeR.x,feat.eyeR.y+.03,.16,.11);
      w.irisL[vi]=gauss(feat.eyeL.x,feat.eyeL.y,.075,.06);
      w.irisR[vi]=gauss(feat.eyeR.x,feat.eyeR.y,.075,.06);
      w.jaw[vi]=Math.max(0,Math.min(1,(feat.mouth.y-vy)/.55))*gauss(feat.mouth.x,feat.mouth.y-.28,.62,.5);
      w.lip[vi]=gauss(feat.mouth.x,feat.mouth.y,.34,.13);
      w.cheek[vi]=Math.max(gauss(feat.cornerL.x-.08,feat.cornerL.y+.1,.3,.24),
                           gauss(feat.cornerR.x+.08,feat.cornerR.y+.1,.3,.24));
      w.brow[vi]=Math.max(gauss(feat.browL.x,feat.browL.y,.24,.1),
                          gauss(feat.browR.x,feat.browR.y,.24,.1));
    }
    return { feat:feat, weights:w };
  }
  return { features:features, weights:weights };
})();
