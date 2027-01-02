/* VOICE LOCK: Maya Southern Coral voice in ALL games Maya makes.
   Generated sites include: <script src="maya-voice.js"></script>
   Auto-speaks intro/question/feedback. Backend Coral is primary;
   browser synthesis is ONLY a fallback if backend/playback fails.
   Fix (2027-01-02): one Audio element primed muted + AudioContext on
   the first tap, explicit Coral, 45s backend timeout (generation can
   be slow), tap-to-play pill if autoplay is still blocked, warm
   en-US fallback, talking animation class, queue can never stall. */
(function(){
if(window.__mayaVoice)return;window.__mayaVoice=true;
var VOICE_ENDPOINT='https://nrthmgloneaydtgfxurh.supabase.co/functions/v1/maya-voice';
window.MAYA_VOICE_ENDPOINT=VOICE_ENDPOINT;
var synth=window.speechSynthesis||null;
var nativeSpeak=synth?synth.speak.bind(synth):null;
var room=(location.pathname.split('/').pop()||'').replace('.html','');
var INTRO={
  lesson:"Hey y'all, I'm Maya. Welcome to your lesson! Let's learn something new together.",
  game:"Hey y'all, I'm Maya. Welcome to the game! Let's have some fun and learn together.",
  flashcards:"Hey y'all, I'm Maya. Welcome to flashcards! Let's flip through these together.",
  battle:"Hey y'all, I'm Maya. Welcome to the battle! Let's see what you've got."};
var started=false,last='',lastAt=0,queue=[],playing=false,unlocked=false,seq=0;
var cache={};
var player=new Audio();player.preload='auto';player.playsInline=true;
var SILENT='data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';
try{
  var st=document.createElement('style');
  st.textContent='@keyframes mayaTalk{0%,100%{transform:translateY(0) scale(1)}50%{transform:translateY(-0.6%) scale(1.012)}}'+'body.maya-talking #talking,body.maya-talking .maya-talking-target{animation:mayaTalk .42s ease-in-out infinite;transform-origin:center bottom}';
  (document.head||document.documentElement).appendChild(st);
}catch(e){}
function setTalking(on){
  try{if(document.body)document.body.classList.toggle('maya-talking',!!on);}catch(e){}
  try{window.dispatchEvent(new CustomEvent(on?'maya-voice-start':'maya-voice-end'));}catch(e){}
}
function unlock(){
  try{if(synth){synth.resume();synth.getVoices();}}catch(e){}
  try{var AC=window.AudioContext||window.webkitAudioContext;if(AC){var ctx=new AC();ctx.resume();var o=ctx.createOscillator(),g=ctx.createGain();g.gain.value=0;o.connect(g);g.connect(ctx.destination);o.start();o.stop(ctx.currentTime+0.05);}}catch(e){}
  if(unlocked||playing)return;
  try{
    player.muted=true;player.src=SILENT;
    var p=player.play();
    if(p&&p.then)p.then(function(){try{player.pause();}catch(e){}player.muted=false;unlocked=true;}).catch(function(){player.muted=false;});
    else{player.muted=false;unlocked=true;}
  }catch(e){player.muted=false;}
}
function pickVoice(){
  if(!synth)return null;
  var vs=[];try{vs=synth.getVoices()||[];}catch(e){}
  var want=['samantha','aria','jenny','zira','google us english','female'];
  for(var i=0;i<want.length;i++)for(var j=0;j<vs.length;j++)
    if((vs[j].name||'').toLowerCase().indexOf(want[i])>-1&&/^en[-_]US/i.test(vs[j].lang||''))return vs[j];
  for(var k=0;k<vs.length;k++)if(/^en[-_]US/i.test(vs[k].lang||''))return vs[k];
  return vs[0]||null;
}
function fallback(text,done){
  if(!nativeSpeak||typeof SpeechSynthesisUtterance==='undefined'){done();return;}
  var finished=false,timer=null,watch=null;
  function fin(){if(finished)return;finished=true;clearTimeout(timer);clearTimeout(watch);setTalking(false);done();}
  try{
    var u=new SpeechSynthesisUtterance(text);
    var v=pickVoice();if(v)u.voice=v;
    u.lang='en-US';u.rate=1.02;u.pitch=1.05;u.volume=1;
    u.onstart=function(){setTalking(true);};
    u.onend=fin;u.onerror=fin;
    timer=setTimeout(function(){try{synth.cancel();}catch(e){}fin();},Math.max(4000,2500+text.length*95));
    watch=setTimeout(function(){if(!finished&&synth&&!synth.speaking&&!synth.pending)fin();},1800);
    synth.resume();nativeSpeak(u);
  }catch(e){fin();}
}
function fetchVoice(text){
  if(cache[text])return cache[text];
  var ctl=('AbortController' in window)?new AbortController():null;
  var killer=ctl?setTimeout(function(){try{ctl.abort();}catch(e){}},45000):null;
  var p=fetch(VOICE_ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({text:text,voice:'coral'}),signal:ctl?ctl.signal:undefined})
    .then(function(r){if(!r.ok)throw new Error('voice '+r.status);return r.blob();})
    .then(function(b){
      if(!b||b.size<512)throw new Error('empty voice');
      if(b.type&&b.type.indexOf('audio')!==0&&b.type.indexOf('octet')<0)throw new Error('bad voice type '+b.type);
      return URL.createObjectURL(b);
    });
  cache[text]=p;
  p.then(function(){clearTimeout(killer);},function(){clearTimeout(killer);if(cache[text]===p)delete cache[text];});
  return p;
}
function tapToPlay(url,text,done,my){
  setTalking(false);
  var b=document.getElementById('maya-hear');
  if(!b){b=document.createElement('button');b.id='maya-hear';b.type='button';
    b.textContent='\uD83D\uDD0A Hear Maya';
    b.style.cssText='position:fixed;left:50%;bottom:96px;transform:translateX(-50%);z-index:9999;padding:10px 18px;border:0;border-radius:999px;background:#fff;color:#111;font:600 15px system-ui;box-shadow:0 4px 18px rgba(0,0,0,.35);cursor:pointer';
    document.body.appendChild(b);}
  b.style.display='block';
  b.onclick=function(){
    b.style.display='none';unlocked=true;
    player.onplaying=function(){if(my===seq)setTalking(true);};
    player.onended=done;player.onerror=function(){fallback(text,done);};
    player.src=url;player.muted=false;player.playbackRate=1.08;
    var p=player.play();if(p&&p.catch)p.catch(function(){fallback(text,done);});
  };
}
function playNext(){
  if(playing||!queue.length)return;
  var text=queue.shift();playing=true;var my=++seq;
  var finished=false,timer=null;
  function done(){if(finished||my!==seq)return;finished=true;clearTimeout(timer);playing=false;setTalking(false);playNext();}
  function useFallback(){if(finished||my!==seq)return;clearTimeout(timer);setTalking(false);fallback(text,done);}
  timer=setTimeout(useFallback,50000);
  fetchVoice(text).then(function(url){
    if(finished||my!==seq)return;
    try{
      player.onplaying=function(){if(my===seq)setTalking(true);};
      player.onended=done;player.onerror=useFallback;
      player.src=url;player.muted=false;player.playbackRate=1.08;
      try{player.preservesPitch=true;}catch(e){}
      var p=player.play();
      if(p&&p.catch)p.catch(function(){clearTimeout(timer);tapToPlay(url,text,done,my);});
    }catch(e){useFallback();}
  }).catch(useFallback);
}
function speak(text){
  text=String(text||'').replace(/\s+/g,' ').trim();
  if(!text||!started)return;
  var now=Date.now();
  if(text===last&&now-lastAt<2500)return;
  last=text;lastAt=now;queue.push(text);playNext();
}
window.mayaSpeak=speak;
window.mayaStopVoice=function(){
  seq++;queue=[];playing=false;setTalking(false);
  var b=document.getElementById('maya-hear');if(b)b.style.display='none';
  try{player.pause();}catch(e){}
  try{if(synth)synth.cancel();}catch(e){}
};
if(synth){
  synth.speak=function(u){speak(u&&u.text?u.text:'');};
  synth.cancel=function(){window.mayaStopVoice();};
}
var seenQ='',seenF='',deb=null;
function scan(){
  clearTimeout(deb);deb=setTimeout(function(){
    var q=document.querySelector('.question,#question,h2');
    var qt=q?q.textContent.replace(/\s+/g,' ').trim():'';
    var f=document.querySelector('#feedback,.feedback');
    var ft=f?f.textContent.replace(/\s+/g,' ').trim():'';
    if(ft&&ft!==seenF){seenF=ft;speak(ft);return;}
    if(qt&&qt!==seenQ&&qt.length>2){seenQ=qt;speak(qt);}
  },350);
}
function start(){
  unlock();
  if(started)return;started=true;
  if(INTRO[room])speak(INTRO[room]);
  try{new MutationObserver(scan).observe(document.body,{childList:true,subtree:true,characterData:true});}catch(e){}
  scan();
}
document.addEventListener('pointerdown',start,true);
document.addEventListener('keydown',start,true);
document.addEventListener('touchstart',start,true);
})();
/* v3: send only {text} to maya-voice so the backend uses its designed
   Southern Maya voice first and Southern Coral as fallback. Sending
   voice:'coral' bypassed that route and generation was very slow. */
(function(){
  var origFetch=window.fetch;
  window.fetch=function(input,init){
    try{
      var url=typeof input==='string'?input:(input&&input.url)||'';
      if(url.indexOf('/functions/v1/maya-voice')>-1&&init&&init.body){
        var body=JSON.parse(init.body);
        if(body&&body.voice){delete body.voice;init=Object.assign({},init,{body:JSON.stringify(body)});}
      }
    }catch(e){}
    return origFetch.call(this,input,init);
  };
})();
