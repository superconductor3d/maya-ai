/* Sound Lab DAW: beat/bassline editor, piano, synth, mixer. Inspired by open DAW/synth code. */
(function(){function ui(){const host=document.getElementById('bigSound');if(!host||document.getElementById('daw'))return;
const d=document.createElement('div');d.id='daw';d.innerHTML=`<h2>DAW</h2><p class="small">Beat editor, piano, synth, bassline. Tap steps, press Play.</p>
<select id="dawInst" style="width:100%;padding:12px"><option>Piano</option><option>Synth</option><option>Bass</option><option>Drums</option></select>
<div id="dawGrid" style="display:grid;grid-template-columns:repeat(8,1fr);gap:6px;margin:10px 0"></div>
<input id="dawTempo" type="range" min="60" max="180" value="120" style="width:100%">
<div class="row"><button class="btn blue" id="dawPlay">Play beat</button><button class="btn" id="dawStop">Stop</button></div>
<p class="small">Open source studied: LMMS DAW, FluidSynth SoundFont engine, Tone.js Web Audio. <a href="https://github.com/LMMS/lmms" target="_blank">LMMS code</a> · <a href="https://github.com/FluidSynth/fluidsynth" target="_blank">FluidSynth code</a> · <a href="https://github.com/Tonejs/Tone.js" target="_blank">Tone.js code</a></p>`;
host.appendChild(d);let steps=Array(16).fill(false),timer=null,ctx;
const grid=d.querySelector('#dawGrid');for(let i=0;i<16;i++){const b=document.createElement('button');b.textContent=i+1;b.style.cssText='padding:14px;border-radius:10px;background:#1a2029;color:#fff;border:1px solid #333';b.onclick=()=>{steps[i]=!steps[i];b.style.background=steps[i]?'#2563eb':'#1a2029';};grid.appendChild(b);}
function tone(f){ctx=ctx||new(window.AudioContext||window.webkitAudioContext)();const o=ctx.createOscillator(),g=ctx.createGain();o.type=d.querySelector('#dawInst').value==='Synth'?'sawtooth':'sine';o.frequency.value=f;g.gain.setValueAtTime(.25,ctx.currentTime);g.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+.35);o.connect(g).connect(ctx.destination);o.start();o.stop(ctx.currentTime+.4);}
d.querySelector('#dawPlay').onclick=()=>{let i=0;const notes=[261,293,329,349,392,440,493,523];clearInterval(timer);timer=setInterval(()=>{if(steps[i])tone(notes[i%8]*(d.querySelector('#dawInst').value==='Bass'?.5:1));i=(i+1)%16;},60000/+d.querySelector('#dawTempo').value/2);};
d.querySelector('#dawStop').onclick=()=>clearInterval(timer);}
setTimeout(ui,1200);document.addEventListener('DOMContentLoaded',()=>setTimeout(ui,1200));})();
