/* Suno clone sound + own voice combined, DuckDuckGo/Tor search route.
   Suno signature clips for intro/greeting, own tuned voice for everything else. */
window.mayaSunoOwnVoice=(function(){
 var base=(location.hostname.indexOf('codepen')>-1)?'https://superconductor3d.github.io/maya-ai/':'';
 var clips=[
  {match:/ask me anything|i'?m maya|hi,? i am maya/i,src:base+'voice/eleven-intro.mp3'},
  {match:/^(hi|hey|hello)\b/i,src:base+'voice/greeting.mp3'}
 ];
 function playClip(src,thenText){
  var a=new Audio(src);a.crossOrigin='anonymous';
  a.onplaying=function(){if(window.mayaAnim)window.mayaAnim('talking');};
  a.onended=a.onerror=function(){
   if(window.mayaAnim)window.mayaAnim('thinking');
   if(thenText&&window.mayaOwnVoice)window.mayaOwnVoice.speak(thenText);};
  a.play().catch(function(){if(window.mayaOwnVoice)window.mayaOwnVoice.speak(thenText||'Hi, I am Maya. Ask me anything.');});
 }
 function speak(text){
  var clean=String(text||'').trim();
  for(var i=0;i<clips.length;i++){
   if(clips[i].match.test(clean)){
    var rest=clean.replace(/^[^.!?]*[.!?]\s*/,'');
    playClip(clips[i].src,rest.length>20?rest:'');
    return;
   }
  }
  if(window.mayaOwnVoice)window.mayaOwnVoice.speak(clean);
 }
 window.speak=speak;
 return{speak:speak,clips:clips};
})();
