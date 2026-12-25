/* VoiceForge sound: backend voice, ElevenLabs first, AI TTS fallback regenerates, MP3 queue. No model on phone. */
(function(){const API='https://nrthmgloneaydtgfxurh.supabase.co/functions/v1/maya-voice';let q=Promise.resolve(),player=null;
async function one(text){const r=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:String(text).slice(0,900)})});if(!r.ok)throw new Error('voice');const url=URL.createObjectURL(await r.blob());await new Promise(res=>{player=new Audio(url);player.onended=player.onerror=res;player.play().catch(res);});URL.revokeObjectURL(url);}
function speak(text,done){q=q.then(()=>one(text)).catch(()=>{}).then(()=>done&&done());return q;}
window.BackendVoice=speak;window.PerfectVoice=function(t,v,d){speak(t,d);};
if(window.TorVoice){TorVoice.speak=function(t,d){speak(t,d);};}
})();
/* Sound + Voice joined: sound bed generates under voice */
(function(){const old=window.BackendVoice;window.BackendVoice=function(text,done){try{const ctx=new(window.AudioContext||window.webkitAudioContext)();[261,329,392].forEach(f=>{const o=ctx.createOscillator(),g=ctx.createGain();o.frequency.value=f;g.gain.value=.04;o.connect(g).connect(ctx.destination);o.start();setTimeout(()=>o.stop(),6000);});}catch(e){}return old(text,done);};})();
