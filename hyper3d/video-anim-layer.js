/* Recreated: merge/video-anim-layer.js
   Generated animation clips blended like game states: idle loops,
   thinking/listening, greeting, head-angle turns, talking clip.
   Two video elements crossfade; mesh animation stays underneath. */
window.Hyper3D = window.Hyper3D || {};
Hyper3D.VideoAnimLayer = (function () {
  var CLIPS = { idle:'idle.mp4', greeting:'greeting.mp4', listening:'listening.mp4',
    thinking:'listening.mp4', talking:'talking.mp4', speaking:'speaking.mp4',
    'speaking-soft':'speaking-soft.mp4', 'speaking-explain':'speaking-explain.mp4',
    'turn-left':'turn-left.mp4', 'turn-right':'turn-right.mp4',
    angle:'angle.mp4', shake:'shake.mp4', laugh:'greeting.mp4' };
  function create(holder, base, onClip) {
    base = base || 'anim/';
    holder.style.position = 'relative'; holder.style.overflow = 'hidden';
    function mkVideo(){ var v=document.createElement('video');
      v.muted=true; v.loop=true; v.playsInline=true;
      v.setAttribute('playsinline',''); v.preload='auto'; v.crossOrigin='anonymous';
      v.style.cssText='position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity .45s ease;pointer-events:none';
      holder.appendChild(v); return v; }
    var front=mkVideo(), back=mkVideo(), current='';
    function playClip(name, loop) {
      if (!CLIPS[name]) name='idle';
      if (current===name && front.src) return front;
      current=name;
      back.src=base+CLIPS[name]; back.loop=loop!==false; back.currentTime=0;
      var p=back.play(); if (p&&p.catch) p.catch(function(){});
      back.style.opacity='1'; front.style.opacity='0';
      var old=front; front=back; back=old;
      if (onClip) onClip(name, front);
      return front;
    }
    return { playClip:playClip, clips:CLIPS,
      get current(){ return current; }, get video(){ return front; } };
  }
  return { create:create, clips:CLIPS };
})();
