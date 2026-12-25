/* Tor CodePen workshop: Maya voice fix.
   One queue. Calm thinking face silent first. Talking only while audio
   actually plays. Tor Voice generated in Tor CodePen only, no credits,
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
  function generated(part){
    return new Promise(function(resolve){
      if(window.mayaLipSync) mayaLipSync.start(part,.97);
      TorVoice.speak(part,function(){ setTalking(false); resolve(); });
      setTalking(true);
    });
  }
  function next(){
    var part=queue.shift();
    if(!part){ playing=false; setTalking(false);
      if(window.mayaAutoVoice && window.mayaListen) setTimeout(window.mayaListen,450);
      return; }
    generated(part).then(next);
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
  if(window.speechSynthesis){ speechSynthesis.cancel(); speechSynthesis.speak=function(u){ if(u&&u.text) speak(u.text); }; }
  window.mayaFix={speak:speak,chunks:chunks,setTalking:setTalking};
  /* Calm face first, silent. Greet once, only after first tap
     (autoplay rules), never twice. */
  setTalking(false);
  addEventListener('pointerdown', function once(){
    removeEventListener('pointerdown', once);
    try{ if(window.TorVoice) TorVoice.unlock(); }catch(e){}

    setTimeout(function(){ speak('Hi, I am Maya. Ask me anything.'); }, 600);
  });
})();
