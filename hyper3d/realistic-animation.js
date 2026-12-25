/* Recreated: merge/realistic-animation.js
   Natural blinks, gaze saccades, spring head motion, breathing,
   brow/cheek expression, syllable jaw + lip movement while talking.
   Calm closed mouth when not talking. */
window.Hyper3D = window.Hyper3D || {};
Hyper3D.RealisticAnimation = (function () {
  function create() {
    var t0=0, head={x:0,y:0,z:0,vx:0,vy:0,vz:0},
        gaze={x:0,y:0,tx:0,ty:0,next:1200},
        blinkState={phase:0,t:0,next:1600,double:false},
        jawOpen=0, smile=.35, browLift=0, browTarget=0, browNext=2600;
    function spring(cur,vel,target,stiff,damp,dt){
      var f=(target-cur)*stiff-vel*damp; vel+=f*dt; cur+=vel*dt; return [cur,vel]; }
    function easeOut(x){ return 1-Math.pow(1-x,3); }
    function update(dtMs, talking, pointer) {
      pointer = pointer || {x:0,y:0};
      t0 += dtMs; var dt = dtMs/1000, isTalking = !!talking;
      if (t0 > gaze.next) { gaze.next=t0+700+Math.random()*2200;
        gaze.tx=(Math.random()-.5)*.7; gaze.ty=(Math.random()-.5)*.45; }
      var gTX=Math.abs(pointer.x)>.08?pointer.x*.8:gaze.tx;
      var gTY=Math.abs(pointer.y)>.08?-pointer.y*.55:gaze.ty;
      gaze.x+=(gTX-gaze.x)*Math.min(1,dt*14);
      gaze.y+=(gTY-gaze.y)*Math.min(1,dt*14);
      var blink=0; blinkState.t+=dtMs;
      if (blinkState.phase===0 && blinkState.t>blinkState.next){
        blinkState.phase=1; blinkState.t=0; blinkState.double=Math.random()<.16; }
      else if (blinkState.phase===1){ blink=easeOut(Math.min(1,blinkState.t/75));
        if (blinkState.t>=75){ blinkState.phase=2; blinkState.t=0; } }
      else if (blinkState.phase===2){ blink=1;
        if (blinkState.t>=35){ blinkState.phase=3; blinkState.t=0; } }
      else if (blinkState.phase===3){ blink=1-easeOut(Math.min(1,blinkState.t/150));
        if (blinkState.t>=150){ blink=0; blinkState.phase=blinkState.double?4:0; blinkState.t=0;
          blinkState.next=isTalking?1100+Math.random()*2400:1800+Math.random()*3800; } }
      else if (blinkState.phase===4){ if (blinkState.t>=90){ blinkState.phase=1; blinkState.t=0; blinkState.double=false; } }
      var jawTarget=0;
      if (isTalking){ var syll=Math.sin(t0/86)*.5+Math.sin(t0/47+1.3)*.32+Math.sin(t0/173+.6)*.45;
        var burst=Math.sin(t0/640)>.25?1:.25;
        jawTarget=Math.max(0,Math.min(1,(syll*.62+.42)*burst)); }
      jawOpen+=(jawTarget-jawOpen)*Math.min(1,dt*(jawTarget>jawOpen?22:13));
      smile+=(((isTalking)?.55:.38)+Math.sin(t0/5200)*.14-smile)*Math.min(1,dt*1.6);
      if (t0>browNext){ browNext=t0+2400+Math.random()*3600;
        browTarget=isTalking?.7+Math.random()*.5:Math.random()*.45; }
      browLift+=(browTarget-browLift)*Math.min(1,dt*5);
      var nod=isTalking?jawOpen*.028+Math.sin(t0/390)*.012:0;
      var tY=gaze.x*.11+pointer.x*.05+Math.sin(t0/4300)*.018;
      var tX=-gaze.y*.07-pointer.y*.028+Math.sin(t0/5600+1)*.01+nod+blink*.006;
      var tZ=Math.sin(t0/6800)*.014+gaze.x*.012;
      var s; s=spring(head.y,head.vy,tY,42,11,dt); head.y=s[0]; head.vy=s[1];
      s=spring(head.x,head.vx,tX,46,11.5,dt); head.x=s[0]; head.vx=s[1];
      s=spring(head.z,head.vz,tZ,36,10,dt); head.z=s[0]; head.vz=s[1];
      return { blink:blink, jaw:jawOpen, smile:smile, brow:browLift,
        gaze:{x:gaze.x,y:gaze.y}, head:{x:head.x,y:head.y,z:head.z},
        breath:Math.sin(t0/900)*.5+.5, talking:isTalking };
    }
    return { update:update };
  }
  return { create:create };
})();
