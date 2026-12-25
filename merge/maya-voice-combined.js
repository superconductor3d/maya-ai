/* Better voice: Suno signature + ElevenLabs clone + own voice fallback.
   One combined CodePen module. Eleven when credits, own voice when not. */
window.mayaVoiceCombined=(function(){
 function speak(text){
  var clean=String(text||'').trim();if(!clean)return;
  if(/ask me anything|i'?m maya/i.test(clean)&&window.mayaSunoOwnVoice){
   window.mayaSunoOwnVoice.speak(clean);return;}
  var parts=window.mayaVoiceClean?window.mayaVoiceClean.chunks(clean):[clean];
  var i=0;
  function next(){
   if(i>=parts.length){if(window.mayaAnim)window.mayaAnim('thinking');return;}
   var part=parts[i++];
   fetch('https://nrthmgloneaydtgfxurh.supabase.co/functions/v1/maya-voice',
    {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:part})})
   .then(function(r){if(!r.ok)throw new Error('eleven quota');return r.blob();})
   .then(function(b){
    var a=new Audio(URL.createObjectURL(b));a.crossOrigin='anonymous';
    if(window.mayaLipSync)window.mayaLipSync.bind(a);
    a.onplaying=function(){if(window.mayaAnim)window.mayaAnim('talking');};
    a.onended=a.onerror=next;a.play().catch(next);})
   .catch(function(){
    if(window.mayaOwnVoice)window.mayaOwnVoice.speak(part);
    setTimeout(next,Math.max(1200,part.length*55));});
  }
  next();
 }
 window.speak=speak;
 return{speak:speak};
})();
