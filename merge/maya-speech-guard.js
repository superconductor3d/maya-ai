/* Speech lock: ElevenLabs + Suno CodePen rip only, through browser.
   Robot voice rerouted immediately back to ElevenLabs/Suno. */
window.mayaSpeechGuard=(function(){
 if(window.speechSynthesis){
  var origSpeak=speechSynthesis.speak.bind(speechSynthesis);
  speechSynthesis.speak=function(utterance){
   speechSynthesis.cancel();
   if(window.mayaVoiceCombined)window.mayaVoiceCombined.speak(utterance.text);
  };
 }
 if(window.mayaOwnVoice)window.mayaOwnVoice.speak=function(text){
  if(window.mayaVoiceCombined)window.mayaVoiceCombined.speak(text);};
 var css=document.createElement('style');
 css.textContent='video,img,canvas{image-rendering:auto;transform:translateZ(0);backface-visibility:hidden}';
 document.head.appendChild(css);
 return{locked:true};
})();
