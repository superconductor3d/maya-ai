/* Tor CodePen workshop: Maya voice fix.
   One queue. Calm thinking face silent first. Talking only while audio
   actually plays. ElevenLabs first, own voice fallback, never silent,
   never overlapping. Back to calm when speech ends. */
(function(){
  var queue=[], playing=false, greeted=false, player=new Audio(); player.preload='auto';
  function setTalking(on){
    try{ talking = on ? 600000 : 0; }catch(e){}
    if(window.mayaAnim) window.mayaAnim(on ? 'talking' : 'thinking');
    if(!on && window.mayaLipSync) window.mayaLipSync.stop();
  }
  function chunks(text){
    var clean=String(text||'').replace(/\s+/g,' ').trim();
    if(!clean) return [];
    var parts=clean.match(/[^.!?]+[.!?]+|[^.!?]+$/g)||[clean], out=[], cur='';
    parts.forEach(function(p){
      if((cur+' '+p).length>220 && cur){ out.push(cur.trim()); cur=p; }
      else cur+=' '+p;
    });
    if(cur.trim()) out.push(cur.trim());
    return out.filter(Boolean);
  }
  function ownVoice(part){
    return new Promise(function(resolve){
      if(!window.speechSynthesis){ resolve(); return; }
      var u=new SpeechSynthesisUtterance(part);
      u.lang='en-US'; u.rate=0.97; u.pitch=1.08; u.volume=1;
      var vs=speechSynthesis.getVoices()||[];
      var pick=vs.filter(function(v){return /en[-_]US/i.test(v.lang)&&/samantha|zira|aria|jenny|google us english|female/i.test(v.name);})[0]
            || vs.filter(function(v){return /en[-_]US/i.test(v.lang);})[0];
      if(pick) u.voice=pick;
      var done=false;
      function finish(){ if(done) return; done=true; setTalking(false); resolve(); }
      u.onstart=function(){ setTalking(true); if(window.mayaLipSync) mayaLipSync.start(part,.97); };
      u.onend=finish; u.onerror=finish;
      setTimeout(finish, Math.max(4000, part.length*110));
      speechSynthesis.speak(u);
    });
  }
  function eleven(part){
    return fetch('https://nrthmgloneaydtgfxurh.supabase.co/functions/v1/maya-voice',
      {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:part})})
    .then(function(r){ if(!r.ok) throw new Error('voice'); return r.blob(); })
    .then(function(blob){
      return new Promise(function(resolve,reject){
        var a=player; a.src=URL.createObjectURL(blob); a.crossOrigin='anonymous';
        if(window.mayaLipSync) mayaLipSync.bind(a);
        a.onplaying=function(){ setTalking(true); };
        a.onended=function(){ setTalking(false); resolve(); };
        a.onerror=function(){ setTalking(false); reject(new Error('audio')); };
        a.play().catch(reject);
      });
    });
  }
  function next(){
    var part=queue.shift();
    if(!part){ playing=false; setTalking(false);
      if(window.mayaAutoVoice && window.mayaListen) setTimeout(window.mayaListen,450);
      return; }
    eleven(part).catch(function(){ return ownVoice(part); }).then(next);
  }
  function speak(text){
    var clean=String(text||'').trim(); if(!clean) return;
    if(/hi,? i am maya/i.test(clean)){
      if(greeted) return; greeted=true;
    }
    setTalking(false);
    queue.push.apply(queue, chunks(clean));
    if(!playing){ playing=true; next(); }
  }
  window.speak=speak;
  window.mayaFix={speak:speak,chunks:chunks,setTalking:setTalking};
  /* Calm face first, silent. Greet once, only after first tap
     (autoplay rules), never twice. */
  setTalking(false);
  addEventListener('pointerdown', function once(){
    removeEventListener('pointerdown', once);
    try{ player.src='data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA='; player.play().catch(function(){}); }catch(e){}
    if(window.speechSynthesis){ var w=new SpeechSynthesisUtterance(' '); w.volume=0; speechSynthesis.speak(w); }
    setTimeout(function(){ speak('Hi, I am Maya. Ask me anything.'); }, 600);
  });
})();
