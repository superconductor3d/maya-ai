/* Maya own voice, no ElevenLabs: browser speech engine remade clean.
   Chicago Black girl tuning: US English female, warm rate/pitch, sentence queue. */
window.mayaOwnVoice=(function(){
 function pickVoice(){
  var voices=(window.speechSynthesis?speechSynthesis.getVoices():[])||[];
  var prefs=[/samantha/i,/zira/i,/google us english/i,/microsoft aria/i,/female/i];
  for(var i=0;i<prefs.length;i++){
   var v=voices.find(function(x){return prefs[i].test(x.name)&&/en[-_]US/i.test(x.lang);});
   if(v)return v;
  }
  return voices.find(function(x){return /en[-_]US/i.test(x.lang);})||voices[0]||null;
 }
 function chunks(text){
  var clean=String(text||'').replace(/\s+/g,' ').trim();
  var parts=clean.match(/[^.!?]+[.!?]+|[^.!?]+$/g)||[clean],out=[],cur='';
  parts.forEach(function(p){
   if((cur+' '+p).length>220&&cur){out.push(cur.trim());cur=p;}
   else cur+=' '+p;
  });
  if(cur.trim())out.push(cur.trim());
  return out.filter(Boolean);
 }
 function speak(text){
  if(!window.speechSynthesis)return;
  var parts=chunks(text);if(!parts.length)return;
  speechSynthesis.cancel();
  parts.forEach(function(part,index){
   var u=new SpeechSynthesisUtterance(part);
   u.voice=pickVoice();u.lang='en-US';u.rate=0.97;u.pitch=1.08;u.volume=1;
   u.onstart=function(){if(window.mayaAnim)window.mayaAnim('talking');};
   u.onend=u.onerror=function(){
    if(index===parts.length-1&&window.mayaAnim)window.mayaAnim('thinking');};
   speechSynthesis.speak(u);
  });
 }
 if(window.speechSynthesis)speechSynthesis.onvoiceschanged=pickVoice;
 window.speak=speak;
 return{speak:speak,pickVoice:pickVoice,chunks:chunks};
})();
