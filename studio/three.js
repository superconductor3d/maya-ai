/* VoiceForge 3 functions: 3D Modeling, Voice + Sound Design, Coding Notebook. All old sections strengthen these. */
(function(){const MAP={'3D Modeling':['model','cad','image'],'Voice Creation + Sound Design':['voice','sound','reader'],'Coding Notebook':['notebook','ide','code','browser','ai','mesh','projects']};
function ui(){if(document.getElementById('threeHub'))return;const home=document.getElementById('home');if(!home)return;
const d=document.createElement('div');d.id='threeHub';d.innerHTML='<h2>VoiceForge</h2><div class="grid">'+Object.keys(MAP).map(k=>`<button class="tile" data-three="${k}"><b>${k}</b><span>${MAP[k].join(' + ')}</span></button>`).join('')+'</div>';
home.prepend(d);d.querySelectorAll('[data-three]').forEach(b=>b.onclick=()=>{const first=MAP[b.dataset.three][0];const tab=document.querySelector(`#tabs button[data-t="${first}"]`);if(tab)tab.click();});}
setTimeout(ui,600);})();
