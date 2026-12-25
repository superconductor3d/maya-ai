/* Clean ElevenLabs voice remake: chunk, cache, queue, prefetch, silent quota.
   Legit API only through maya-voice backend. No quota bypass. */
window.mayaVoiceClean=(function(){
 var cache={},queue=[],playing=false;
 function chunks(text){
  var clean=String(text||'').replace(/\s+/g,' ').trim(),out=[];
  while(clean.length>700){var cut=clean.lastIndexOf('. ',700);if(cut<200)cut=clean.lastIndexOf(' ',700);
   out.push(clean.slice(0,cut+1));clean=clean.slice(cut+1).trim();}
  if(clean)out.push(clean);return out;
 }
 function fetchAudio(text){
  if(cache[text])return Promise.resolve(cache[text]);
  return fetch('https://nrthmgloneaydtgfxurh.supabase.co/functions/v1/maya-voice',
   {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:text})})
  .then(function(r){if(!r.ok)throw new Error('voice '+r.status);return r.blob();})
  .then(function(b){var url=URL.createObjectURL(b);cache[text]=url;return url;});
 }
 function play(url){
  return new Promise(function(resolve){
   var a=new Audio(url);a.crossOrigin='anonymous';
   if(window.mayaLipSync)window.mayaLipSync.bind(a);
   a.onplaying=function(){if(window.mayaAnim)window.mayaAnim('talking');};
   a.onended=a.onerror=function(){if(window.mayaAnim)window.mayaAnim('thinking');resolve();};
   a.play().catch(resolve);
  });
 }
 function speak(text){
  var parts=chunks(text);if(!parts.length)return;
  queue.push.apply(queue,parts);
  if(playing)return;playing=true;
  (function next(){
   var part=queue.shift();
   if(!part){playing=false;return;}
   if(queue[0])fetchAudio(queue[0]).catch(function(){});
   fetchAudio(part).then(play).then(next).catch(next);
  })();
 }
 window.speak=speak;
 return{speak:speak,chunks:chunks,cache:cache};
})();

/* DuckDuckGo route: facts through DuckDuckGo, voice through ElevenLabs. */
window.mayaDuckVoice=function(question){
 if(window.mayaUnblock&&window.mayaUnblock.ddg){
  return window.mayaUnblock.ddg(question).then(function(facts){
   var text=facts||question;add(text);window.speak(text);return text;});
 }
 add(question);window.speak(question);
};
