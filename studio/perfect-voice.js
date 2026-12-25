/* PerfectVoice — one function. ElevenLabs x Hyper3D combo:
   Speechify accuracy + Emma pipeline + robot timing mesh +
   sound mapping + Suno FX + Hyper3D face mapping (lip-sync). */
function PerfectVoice(text,voice,done){
  if(typeof voice==='function'){done=voice;voice='emma';}
  var clean=TorVoice.normalize(text);
  var plan=TorVoice.emma.prosody(clean);
  TorVoice.set({voice:voice||'emma'});
  if(window.HyperVoiceFace)HyperVoiceFace.map(plan);
  TorVoice.speak(clean,done);
  return {text:clean,voice:voice||'emma',phonemes:plan.length};
}
window.PerfectVoice=PerfectVoice;
