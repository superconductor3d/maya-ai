/* Maya ElevenLabs voice plugin (free tier).
   Page -> Supabase maya-voice function (key stays server-side) -> MP3.
   Falls back to her original working voice if ElevenLabs is unavailable. */
window.mayaElevenVoice=(function(){
var ENDPOINT='https://nrthmgloneaydtgfxurh.supabase.co/functions/v1/maya-voice';
var audio=new Audio();audio.preload='auto';
function say(text,done){
fetch(ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json'},
body:JSON.stringify({text:text})})
.then(function(r){if(!r.ok)throw new Error('voice');return r.blob();})
.then(function(blob){audio.src=URL.createObjectURL(blob);
audio.onended=function(){done&&done(true);};
audio.onerror=function(){done&&done(false);};
return audio.play();})
.catch(function(){done&&done(false);});}
return{say:say,endpoint:ENDPOINT};})();
