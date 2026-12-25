/* Better voice: Suno signature + ElevenLabs clone + own voice fallback.
   One combined CodePen module. Eleven when credits, own voice when not. */
window.mayaVoiceCombined=(function(){
 function speak(text){
  var clean=String(text||'').trim();if(!clean)return;
  if(/ask me anything|i'?m maya/i.test(clean)&&window.mayaSunoOwnVoice){
   window.mayaSunoOwnVoice.speak(clean);return;}
  var parts=window.mayaVoiceClean?window.mayaVoiceClean.chunks(clean):[clean];
  var mayaVoicePrefetch=parts.map(function(p){return fetch('https://nrthmgloneaydtgfxurh.supabase.co/functions/v1/maya-voice',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:p})}).then(function(r){if(!r.ok)throw new Error('voice');return r.blob();});});
  var i=0;
  function next(){
   if(i>=parts.length){if(window.mayaAnim)window.mayaAnim('thinking');return;}
   var part=parts[i++];
   mayaVoicePrefetch[i-1]
   .then(function(b){
    var a=new Audio(URL.createObjectURL(b));a.crossOrigin='anonymous';
    if(window.mayaLipSync)window.mayaLipSync.bind(a);
    a.onplaying=function(){if(window.mayaAnim)window.mayaAnim('talking');};
    a.onended=a.onerror=next;a.play().catch(next);})
   .catch(function(){
    if(part.length>80){parts.splice(i,0,part.slice(0,80),part.slice(80));}
    setTimeout(next,600);});
  }
  next();
 }
 window.speak=speak;
 return{speak:speak};
})();

/* Tor-style private route: DuckDuckGo + Wikipedia facts, combined voice speaks. */
window.mayaTorVoice=function(question){
 var ask=String(question||'').replace(/.*(tor|duckduckgo)\s*(search|ai)?\s*(for|to)?/i,'').trim()||question;
 if(window.mayaUnblock){
  return Promise.all([window.mayaUnblock.ddg(ask),window.mayaUnblock.wiki(ask)])
  .then(function(x){var text=(x[0]+'\n'+x[1]).trim()||'I could not find that in the private search route.';
   add(text);window.speak(text);return text;});
 }
 add(ask);window.speak(ask);
};
