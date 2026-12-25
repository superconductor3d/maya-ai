/* Recreated: face-bridge (from index.html mayaFaceBridge + driveFace)
   One shared bridge every Hyper3D file reads/writes: clip, head,
   gaze, blink, jaw, action units, tracker, video. */
window.Hyper3D = window.Hyper3D || {};
Hyper3D.FaceBridge = (function () {
  var clipAU = {
    idle:{}, listening:{brow:.35,corner:.4}, thinking:{brow:.55,tilt:.55},
    talking:{brow:.45,cheek:.5,corner:.55}, greeting:{brow:.8,cheek:.85,corner:.9},
    laugh:{brow:.6,cheek:1,corner:1,nose:.35,squint:.65},
    'turn-left':{}, 'turn-right':{}, angle:{}, shake:{shake:.8}
  };
  function create() {
    return { clip:'idle', head:{x:0,y:0,z:0}, gaze:{x:0,y:0},
      blink:0, jaw:0, viseme:0, talking:false, breath:0, smile:.22,
      au:{brow:0,cheek:0,corner:0,jaw:0,nose:0,squint:0,nod:0,tilt:0,shake:0},
      tracker:null, video:null, hyperReady:false };
  }
  function drive(bridge, name) {
    bridge.clip = name;
    var imp = clipAU[name] || {};
    for (var k in imp) bridge.au[k] = imp[k];
    if (name === 'turn-left') bridge.gaze.x = -.55;
    else if (name === 'turn-right') bridge.gaze.x = .55;
    else if (name === 'thinking') { bridge.gaze.x = .4; bridge.gaze.y = .3; }
    return bridge;
  }
  return { create:create, drive:drive, clipAU:clipAU };
})();
