/* Recreated: merge/game-animation.js
   Game animation state machine + FACS-style blendshape clips.
   States crossfade like a game character; each clip drives action
   units (brows, cheeks, lip corners, jaw, nose, squint, nod/tilt/shake). */
window.Hyper3D = window.Hyper3D || {};
Hyper3D.GameAnimation = (function () {
  function auClip(state, t, stateT) {
    var s = Math.sin;
    switch (state) {
      case 'talking': return {brow:.45+.35*s(t/700),cheek:.5+.2*s(t/900+1),corner:.55,nose:.08*s(t/500),squint:.12+.1*s(t/1100),nod:.5*s(t/390)+.3*s(t/173),tilt:.35*s(t/870),shake:.12*s(t/640)};
      case 'thinking': return {brow:.55+.25*s(t/1600),cheek:.15,corner:.18,nose:.22+.15*s(t/2100),squint:.3+.15*s(t/1800),nod:.12*s(t/2400),tilt:.55+.2*s(t/3000),shake:.05*s(t/900)};
      case 'listening': return {brow:.35+.2*s(t/1300),cheek:.35,corner:.4,nose:0,squint:.08,nod:.45*Math.max(0,s(t/1500)),tilt:.4+.15*s(t/2600),shake:0};
      case 'greeting': var g=Math.min(1,(t-stateT)/600);
        return {brow:.8*g,cheek:.85*g,corner:.9*g,nose:.1*g,squint:.35*g,nod:.7*s(Math.min(1,(t-stateT)/900)*Math.PI),tilt:.3*g,shake:0};
      case 'laugh': return {brow:.6,cheek:1,corner:1,nose:.35,squint:.65,nod:.8*s(t/240),tilt:.4*s(t/480),shake:.3*s(t/300)};
      default: return {brow:.18+.12*s(t/3400),cheek:.32+.12*s(t/5200),corner:.38+.1*s(t/4600),nose:0,squint:.05,nod:.08*s(t/2800),tilt:.18*s(t/6800),shake:0};
    }
  }
  function create() {
    var state='idle', stateT=0;
    var AU={brow:0,cheek:0,corner:0,jaw:0,nose:0,squint:0,nod:0,tilt:0,shake:0};
    return {
      setState:function(name, now){ if (state!==name){ state=name; stateT=now||performance.now(); } },
      update:function(now, talking, dt){
        var target=auClip(talking?'talking':state, now, stateT);
        for (var k in AU){ var tv=target[k]||0; AU[k]+=(tv-AU[k])*Math.min(1,(dt||.016)*6); }
        if (state==='greeting' && now-stateT>2600) state='idle';
        return AU;
      },
      get state(){ return state; }, AU:AU
    };
  }
  return { create:create, auClip:auClip };
})();
