/* Big Sound Studio: free samples, instruments, voices, upload/save. Few buttons, many options. */
(function(){const B='https://tonejs.github.io/audio/';
const LIB={Drums:['kick','snare','hihat','tom1','tom2','tom3','conga1','conga2','cowbell','maraca'].map(n=>[n,B+'drum-samples/CR78/'+n+'.mp3']),
Piano:['C2','C3','C4','C5','D4','E4','F4','G4','A4','B4'].map(n=>[n,B+'salamander/'+n+'.mp3']),
Loops:[['drums','loop/FWDL.mp3'],['beat','loop/loop_1.mp3'],['guitar','guitar/guitar_1.mp3']].map(x=>[x[0],B+x[1]]),
Voices:[['Maya',''],['Warm',''],['Deep',''],['Bright','']]};
let saved=JSON.parse(localStorage.getItem('vfSounds')||'[]');
function ui(){const host=document.querySelector('#tab-sound .card');if(!host||document.getElementById('bigSound'))return;
const d=document.createElement('div');d.id='bigSound';d.innerHTML=`<h2>Sound Studio</h2><p class="small">Free samples, instruments, voices. Pick, play, save, upload your own.</p>
<select id="ssCat" style="width:100%;padding:14px">${Object.keys(LIB).concat(['Saved']).map(c=>`<option>${c}</option>`).join('')}</select>
<select id="ssPick" size="8" style="width:100%;margin-top:8px"></select>
<input id="ssText" placeholder="Type words for voice / search sounds" style="width:100%;padding:12px;margin-top:8px">
<input type="file" id="ssUp" accept="audio/*" multiple style="width:100%;margin-top:8px">
<div class="row"><button class="btn blue" id="ssPlay">Play</button><button class="btn" id="ssSave">Save</button></div><audio id="ssAudio" controls style="width:100%;margin-top:8px"></audio><p class="small" id="ssNote"></p>`;
host.prepend(d);const cat=d.querySelector('#ssCat'),pick=d.querySelector('#ssPick');
function fill(){const items=cat.value==='Saved'?saved:LIB[cat.value];pick.innerHTML=items.map((x,i)=>`<option value="${i}">${x[0]}</option>`).join('')||'<option>None saved yet</option>';}
cat.onchange=fill;fill();
d.querySelector('#ssPlay').onclick=async()=>{const items=cat.value==='Saved'?saved:LIB[cat.value];const it=items[pick.value];if(!it)return;
if(cat.value==='Voices'){BackendVoice(d.querySelector('#ssText').value||'Hello from VoiceForge Sound Studio');return;}
const a=d.querySelector('#ssAudio');a.src=it[1];a.play();d.querySelector('#ssNote').textContent='Playing '+it[0];};
d.querySelector('#ssSave').onclick=()=>{const items=LIB[cat.value]||[];const it=items[pick.value];if(it&&!saved.find(x=>x[1]===it[1]))saved.push(it);localStorage.setItem('vfSounds',JSON.stringify(saved));d.querySelector('#ssNote').textContent='Saved. '+saved.length+' sounds.';};
d.querySelector('#ssUp').onchange=e=>{[...e.target.files].forEach(f=>{const r=new FileReader();r.onload=()=>{saved.push([f.name,r.result]);localStorage.setItem('vfSounds',JSON.stringify(saved));fill();};r.readAsDataURL(f);});};}
document.addEventListener('DOMContentLoaded',ui);setTimeout(ui,800);})();
