/* Tor CodePen IDE — CodePen playground + cloud IDE + inline coding.
   Virtual file system, editor with highlighting/line numbers, live
   preview with inline <style>/<script> injection, console capture,
   terminal, templates, CDN packages, GitHub load, ZIP export,
   real Python via Pyodide. All on-device; files autosave locally. */
'use strict';
(function(){
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const DEFAULTS={
'index.html':'<!DOCTYPE html>\n<html>\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n<title>My App</title>\n<!-- Inline coding: style and script live right in this file,\n     and style.css / script.js are injected inline on Run -->\n<style>\n  body{font-family:system-ui;background:#0b0b10;color:#fff;padding:24px}\n  button{background:#0a84ff;color:#fff;border:0;border-radius:12px;padding:12px 18px;font-weight:800}\n</style>\n</head>\n<body>\n<h1 id="title">Hello from Tor CodePen IDE</h1>\n<p>Playground + cloud IDE + notebook + CAD, one site.</p>\n<button id="btn">Tap me</button>\n<p id="out"></p>\n<script>\n  let taps=0;\n  document.getElementById("btn").onclick=()=>{\n    taps++;\n    document.getElementById("out").textContent="Taps: "+taps;\n    console.log("button tapped",taps);\n  };\n<\/script>\n</body>\n</html>',
'style.css':'/* Injected inline into index.html on Run */\nh1{letter-spacing:-.02em}\n#out{color:#7dd3fc;font-weight:700}',
'script.js':'// Injected inline into index.html on Run\nconsole.log("script.js running inside the preview");',
'app.py':'# Real Python in the browser (Pyodide)\nimport math\n\ndef fibonacci(n):\n    a, b = 0, 1\n    out = []\n    for _ in range(n):\n        out.append(a)\n        a, b = b, a + b\n    return out\n\nprint("fibonacci:", fibonacci(12))\nprint("pi:", math.pi)\nprint("squares:", [x*x for x in range(1, 11)])',
'data.json':'{\n  "project": "Tor CodePen IDE",\n  "modes": ["playground", "cloud-ide", "notebook", "inline", "cad"],\n  "version": 1\n}',
'README.md':'# Tor CodePen IDE\n\n- **Playground** — write HTML/CSS/JS, Run, live preview + console\n- **Cloud IDE** — file explorer, editor, terminal, GitHub load, ZIP export\n- **Notebook** — Python/JS/markdown cells (Notebook tab)\n- **Inline coding** — `<style>` and `<script>` inside index.html\n- **CAD** — Blender/SketchUp modeling (Hyper3D + SketchUp tab)\n\nFiles autosave on this device.'};
let files;
try{files=JSON.parse(localStorage.getItem('tor-ide-files')||'null')||{...DEFAULTS};}
catch(e){files={...DEFAULTS};}
let current='index.html',openTabs=['index.html','style.css','script.js','app.py'];
const ed=$('ideEditor'),hl=$('ideHighlight'),gutter=$('ideGutter');
function save(){try{localStorage.setItem('tor-ide-files',JSON.stringify(files));}catch(e){}
$('ideStatus').textContent='Autosaved on this device · '+Object.keys(files).length+' files';}
function lang(name){return /\.html?$/.test(name)?'html':/\.css$/.test(name)?'css':
/\.py$/.test(name)?'python':/\.json$/.test(name)?'json':/\.md$/.test(name)?'md':'js';}
function highlight(code,l){
let s=esc(code);
s=s.replace(/(&lt;!--[\s\S]*?--&gt;|\/\/[^\n]*|#[^\n]*)/g,'\x01$1\x02');
s=s.replace(/(&quot;[^&]*?&quot;|'[^'\n]*'|"[^"\n]*")/g,'\x03$1\x02');
s=s.replace(/\b(const|let|var|function|return|if|else|for|while|new|class|import|from|def|print|async|await|try|except|in|of|True|False|None|true|false|null)\b/g,'\x04$1\x02');
s=s.replace(/(&lt;\/?[a-zA-Z][\w-]*)/g,'\x05$1\x02');
s=s.replace(/\b(\d+(?:\.\d+)?)\b/g,'\x06$1\x02');
return s.replace(/\x01/g,'<span class="tok-com">').replace(/\x03/g,'<span class="tok-str">')
.replace(/\x04/g,'<span class="tok-kw">').replace(/\x05/g,'<span class="tok-tag">')
.replace(/\x06/g,'<span class="tok-num">').replace(/\x02/g,'</span>')+'\n';}
function renderEditor(){
ed.value=files[current]||'';
hl.innerHTML=highlight(ed.value,lang(current));
gutter.textContent=ed.value.split('\n').map((_,i)=>i+1).join('\n');
$('ideFileName').textContent=current+' · '+lang(current).toUpperCase();
renderTree();renderTabs();}
function renderTree(){
$('ideTree').innerHTML=Object.keys(files).sort().map(n=>
'<button class="ide-file'+(n===current?' on':'')+'" data-f="'+esc(n)+'">'+
(/\.html?$/.test(n)?'🌐 ':/\.css$/.test(n)?'🎨 ':/\.py$/.test(n)?'🐍 ':/\.md$/.test(n)?'📝 ':/\.json$/.test(n)?'🗂 ':'📄 ')+esc(n)+'</button>').join('');
document.querySelectorAll('#ideTree .ide-file').forEach(b=>b.onclick=()=>openFile(b.dataset.f));}
function renderTabs(){
$('ideTabs').innerHTML=openTabs.filter(n=>files[n]!=null).map(n=>
'<button class="chip'+(n===current?' on':'')+'" data-t="'+esc(n)+'">'+esc(n)+'</button>').join('');
document.querySelectorAll('#ideTabs .chip').forEach(b=>b.onclick=()=>openFile(b.dataset.t));}
function openFile(name){files[current]=ed.value;current=name;
if(!openTabs.includes(name))openTabs.push(name);renderEditor();save();}
ed.addEventListener('input',()=>{files[current]=ed.value;
hl.innerHTML=highlight(ed.value,lang(current));
gutter.textContent=ed.value.split('\n').map((_,i)=>i+1).join('\n');save();});
ed.addEventListener('scroll',()=>{hl.parentElement.scrollTop=ed.scrollTop;
hl.parentElement.scrollLeft=ed.scrollLeft;gutter.scrollTop=ed.scrollTop;});
ed.addEventListener('keydown',e=>{
if(e.key==='Tab'){e.preventDefault();
const s=ed.selectionStart;ed.setRangeText('  ',s,ed.selectionEnd,'end');
ed.dispatchEvent(new Event('input'));}
const pairs={'(' :')','[':']','{':'}','"':'"',"'":"'"};
if(pairs[e.key]){const s=ed.selectionStart;
ed.setRangeText(e.key+pairs[e.key],s,ed.selectionEnd,'end');
ed.selectionStart=ed.selectionEnd=s+1;e.preventDefault();
ed.dispatchEvent(new Event('input'));}});
function log(msg,cls){const c=$('ideConsole');
c.innerHTML+='<div class="'+(cls||'')+'">'+esc(msg)+'</div>';c.scrollTop=c.scrollHeight;}
window.addEventListener('message',e=>{
if(e.data&&e.data.__ideConsole)log(e.data.__ideConsole,'con-'+e.data.level);});
function buildPreview(){
files[current]=ed.value;
let html=files['index.html']||'';
const css=files['style.css']||'',js=files['script.js']||'';
const hook='<script>(function(){["log","warn","error","info"].forEach(function(l){'+
'var o=console[l];console[l]=function(){parent.postMessage({__ideConsole:'+
'[].map.call(arguments,String).join(" "),level:l},"*");o.apply(console,arguments);};});'+
'window.onerror=function(m){parent.postMessage({__ideConsole:"Error: "+m,level:"error"},"*");};})();<\/script>';
if(!/<\/head>/i.test(html))html='<head></head>'+html;
html=html.replace(/<\/head>/i,hook+'<style>'+css+'</style></head>');
html=html.replace(/<\/body>/i,'<script>'+js+'<\/script></body>');
if(!/<\/body>/i.test(html))html+='<script>'+js+'<\/script>';
return html;}
async function run(){
files[current]=ed.value;save();
if(/\.py$/.test(current)){await runPython(files[current]);return;}
if(/\.js$/.test(current)&&current!=='script.js'){
log('▶ '+current);
try{const fn=new Function('console',files[current]);
fn({log:(...a)=>log(a.join(' ')),warn:(...a)=>log(a.join(' '),'con-warn'),
error:(...a)=>log(a.join(' '),'con-error')});}
catch(e){log('Error: '+e.message,'con-error');}return;}
$('ideConsole').innerHTML='';
const blob=new Blob([buildPreview()],{type:'text/html'});
$('idePreview').src=URL.createObjectURL(blob);
log('▶ Preview running — index.html + inline style.css/script.js');
$('idePreview').scrollIntoView({behavior:'smooth',block:'center'});}
let pyodide=null,pyLoading=null;
window.loadPython=function(){
if(pyodide)return Promise.resolve(pyodide);
if(pyLoading)return pyLoading;
pyLoading=(async()=>{
log('Loading Python engine (Pyodide, first time only)…');
await new Promise((res,rej)=>{const s=document.createElement('script');
s.src='https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.js';
s.onload=res;s.onerror=rej;document.head.appendChild(s);});
pyodide=await loadPyodide({indexURL:'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/'});
log('Python ready.');return pyodide;})();
return pyLoading;};
async function runPython(code){
const py=await window.loadPython();
log('▶ Python');
py.setStdout({batched:s=>log(s)});
py.setStderr({batched:s=>log(s,'con-error')});
try{const r=await py.runPythonAsync(code);
if(r!==undefined&&r!==null)log(String(r));}
catch(e){log(String(e.message||e),'con-error');}}
window.runPythonCode=runPython;
$('ideRun').onclick=run;
$('ideNew').onclick=()=>{const name=prompt('New file name (e.g. game.js, page.html, notes.py)');
if(!name)return;if(files[name]!=null){alert('File exists');return;}
files[name]=name.endsWith('.py')?'print("hello")\n':name.endsWith('.html')?'<!DOCTYPE html>\n<html><body><h1>New page</h1></body></html>':'// '+name+'\n';
openFile(name);};
$('ideDelete').onclick=()=>{if(!confirm('Delete '+current+'?'))return;
delete files[current];openTabs=openTabs.filter(n=>n!==current);
current=Object.keys(files)[0]||'index.html';if(!files[current])files[current]='';
renderEditor();save();};
$('ideRename').onclick=()=>{const name=prompt('Rename '+current+' to:',current);
if(!name||name===current)return;files[name]=files[current];delete files[current];
openTabs=openTabs.map(n=>n===current?name:n);current=name;renderEditor();save();};
$('ideDownload').onclick=()=>{files[current]=ed.value;
const a=document.createElement('a');
a.href=URL.createObjectURL(new Blob([files[current]],{type:'text/plain'}));
a.download=current;a.click();};
$('ideExportHtml').onclick=()=>{const a=document.createElement('a');
a.href=URL.createObjectURL(new Blob([buildPreview()],{type:'text/html'}));
a.download='tor-codepen-app.html';a.click();
log('Exported one self-contained HTML file with inline CSS/JS.');};
$('ideZip').onclick=async()=>{
if(!window.JSZip)await new Promise((res,rej)=>{const s=document.createElement('script');
s.src='https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js';
s.onload=res;s.onerror=rej;document.head.appendChild(s);});
const zip=new JSZip();files[current]=ed.value;
Object.keys(files).forEach(n=>zip.file(n,files[n]));
const blob=await zip.generateAsync({type:'blob'});
const a=document.createElement('a');a.href=URL.createObjectURL(blob);
a.download='tor-codepen-project.zip';a.click();log('Project ZIP downloaded.');};
$('ideFormat').onclick=()=>{
if(lang(current)==='json'){try{ed.value=JSON.stringify(JSON.parse(ed.value),null,2);}catch(e){}}
else ed.value=ed.value.replace(/[ \t]+$/gm,'').replace(/\n{3,}/g,'\n\n');
ed.dispatchEvent(new Event('input'));log('Formatted '+current);};
$('ideFind').onclick=()=>{const q=prompt('Find in '+current);if(!q)return;
const i=ed.value.indexOf(q);if(i<0){log('Not found: '+q,'con-warn');return;}
ed.focus();ed.setSelectionRange(i,i+q.length);};
const TEMPLATES={
'Web app':{'index.html':'<!DOCTYPE html>\n<html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font-family:system-ui;background:#111;color:#fff;padding:24px}input,button{padding:12px;border-radius:10px;border:0}button{background:#30d158;font-weight:800}</style></head><body><h1>Task app</h1><input id="t" placeholder="New task"> <button id="add">Add</button><ul id="list"></ul><script>add.onclick=()=>{if(!t.value)return;const li=document.createElement("li");li.textContent=t.value;li.onclick=()=>li.remove();list.appendChild(li);t.value="";};<\/script></body></html>'},
'Canvas game':{'index.html':'<!DOCTYPE html>\n<html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;background:#000}canvas{display:block;margin:auto;background:#101820}</style></head><body><canvas id="c" width="380" height="520"></canvas><script>const x=c.getContext("2d");let px=170,py=450,balls=[],score=0;addEventListener("pointermove",e=>px=e.clientX-c.getBoundingClientRect().left-40);setInterval(()=>balls.push({x:Math.random()*360,y:-10}),700);(function loop(){x.clearRect(0,0,380,520);x.fillStyle="#0a84ff";x.fillRect(px,py,80,14);x.fillStyle="#ffd60a";balls=balls.filter(b=>{b.y+=4;x.beginPath();x.arc(b.x,b.y,10,0,7);x.fill();if(b.y>py&&b.x>px&&b.x<px+80){score++;return false}return b.y<540});x.fillStyle="#fff";x.font="800 22px system-ui";x.fillText("Score "+score,14,30);requestAnimationFrame(loop)})();<\/script></body></html>'},
'Chart':{'index.html':'<!DOCTYPE html>\n<html><head><meta name="viewport" content="width=device-width,initial-scale=1"><script src="https://cdn.jsdelivr.net/npm/chart.js@4"><\/script><style>body{font-family:system-ui;background:#0b0b10;color:#fff;padding:20px}</style></head><body><h1>Chart</h1><canvas id="c"></canvas><script>new Chart(c,{type:"bar",data:{labels:["Jan","Feb","Mar","Apr","May"],datasets:[{label:"Sales",data:[12,19,8,25,17],backgroundColor:"#0a84ff"}]}});<\/script></body></html>'},
'3D scene':{'index.html':'<!DOCTYPE html>\n<html><head><meta name="viewport" content="width=device-width,initial-scale=1"><script src="https://unpkg.com/three@0.147.0/build/three.min.js"><\/script><style>body{margin:0}</style></head><body><script>const r=new THREE.WebGLRenderer({antialias:true});r.setSize(innerWidth,innerHeight);document.body.appendChild(r.domElement);const s=new THREE.Scene();s.background=new THREE.Color(0x0b0b10);const cam=new THREE.PerspectiveCamera(50,innerWidth/innerHeight,.1,100);cam.position.z=6;const cube=new THREE.Mesh(new THREE.BoxGeometry(2,2,2),new THREE.MeshStandardMaterial({color:0x0a84ff,roughness:.3,metalness:.4}));s.add(cube);s.add(new THREE.DirectionalLight(0xffffff,1.6));s.children[1].position.set(3,4,5);(function loop(t){cube.rotation.x=t/900;cube.rotation.y=t/700;r.render(s,cam);requestAnimationFrame(loop)})(0);<\/script></body></html>'},
'Python data':{'app.py':'data = [12, 19, 8, 25, 17, 30, 22]\nprint("count", len(data))\nprint("sum", sum(data))\nprint("average", sum(data)/len(data))\nprint("max", max(data), "min", min(data))\nfor v in data:\n    print("#" * v, v)'},
'API fetch':{'index.html':'<!DOCTYPE html>\n<html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font-family:system-ui;background:#0b0b10;color:#fff;padding:24px}button{background:#bf5af2;color:#fff;border:0;border-radius:12px;padding:12px 18px;font-weight:800}</style></head><body><h1>API fetch</h1><button id="b">Load joke</button><p id="out"></p><script>b.onclick=async()=>{out.textContent="Loading…";const r=await fetch("https://official-joke-api.appspot.com/random_joke");const j=await r.json();out.textContent=j.setup+" — "+j.punchline;console.log(j);};<\/script></body></html>'}};
$('ideTemplates').innerHTML=Object.keys(TEMPLATES).map(t=>
'<button class="chip" data-tpl="'+esc(t)+'">'+esc(t)+'</button>').join('');
document.querySelectorAll('#ideTemplates .chip').forEach(b=>b.onclick=()=>{
const tpl=TEMPLATES[b.dataset.tpl];
Object.keys(tpl).forEach(n=>files[n]=tpl[n]);
openFile(Object.keys(tpl)[0]);log('Template loaded: '+b.dataset.tpl+' — tap Run.');});
const PACKAGES={'Three.js':'https://unpkg.com/three@0.147.0/build/three.min.js',
'Chart.js':'https://cdn.jsdelivr.net/npm/chart.js@4',
'GSAP':'https://cdn.jsdelivr.net/npm/gsap@3.12.5/dist/gsap.min.js',
'p5.js':'https://cdn.jsdelivr.net/npm/p5@1.9.4/lib/p5.min.js',
'Lodash':'https://cdn.jsdelivr.net/npm/lodash@4.17.21/lodash.min.js',
'Axios':'https://cdn.jsdelivr.net/npm/axios@1.7.9/dist/axios.min.js',
'Tailwind':'https://cdn.tailwindcss.com'};
$('idePackages').innerHTML=Object.keys(PACKAGES).map(p=>
'<button class="chip" data-pkg="'+esc(p)+'">+ '+esc(p)+'</button>').join('');
document.querySelectorAll('#idePackages .chip').forEach(b=>b.onclick=()=>{
files[current]=ed.value;
const tag='<script src="'+PACKAGES[b.dataset.pkg]+'"><\/script>';
if(files['index.html'].includes(PACKAGES[b.dataset.pkg])){log(b.dataset.pkg+' already added.');return;}
files['index.html']=files['index.html'].replace(/<\/head>/i,tag+'</head>');
if(current==='index.html')renderEditor();save();
log('Added '+b.dataset.pkg+' to index.html head.');});
$('ideGithub').onclick=async()=>{
const path=$('ideGithubPath').value.trim();
if(!path){log('Type owner/repo/path e.g. superconductor3d/maya-ai/tor-codepen.html','con-warn');return;}
log('Loading from GitHub: '+path);
try{const r=await fetch('https://raw.githubusercontent.com/'+path.replace(/^https?:\/\/github\.com\//,'').replace('/blob/','/'));
if(!r.ok)throw new Error('HTTP '+r.status);
const text=await r.text();
const name=path.split('/').pop()||'github-file.txt';
files[name]=text;openFile(name);
log('Loaded '+name+' ('+text.length.toLocaleString()+' chars) from GitHub.');}
catch(e){log('GitHub load failed: '+e.message,'con-error');}};
/* Terminal */
const term=$('ideTermOut'),termIn=$('ideTermIn');
function tlog(s){term.innerHTML+='<div>'+esc(s)+'</div>';term.scrollTop=term.scrollHeight;}
tlog('Tor CodePen terminal — type help');
termIn.addEventListener('keydown',async e=>{
if(e.key!=='Enter')return;const cmd=termIn.value.trim();termIn.value='';
tlog('$ '+cmd);const [c,...args]=cmd.split(/\s+/);const arg=args.join(' ');
files[current]=ed.value;
if(c==='help')tlog('ls · cat <file> · open <file> · run · python · echo <text> · date · clear · whoami');
else if(c==='ls')tlog(Object.keys(files).sort().join('  '));
else if(c==='cat')tlog(files[arg]!=null?files[arg].slice(0,2000):'no file '+arg);
else if(c==='open'){if(files[arg]!=null){openFile(arg);tlog('opened '+arg);}else tlog('no file '+arg);}
else if(c==='run')run();
else if(c==='python')runPython(files['app.py']||'print("hello")');
else if(c==='echo')tlog(arg);
else if(c==='date')tlog(new Date().toString());
else if(c==='whoami')tlog('Jawanza — Tor CodePen IDE');
else if(c==='clear')term.innerHTML='';
else if(cmd)tlog('unknown command: '+c+' (type help)');});
window.IDE={openContent:function(name,content){files[name]=content;openFile(name);},
getFiles:function(){files[current]=ed.value;return files;},
run:run,log:log,current:function(){return current;}};
renderEditor();save();
log('IDE ready. Run = live preview. Open app.py and Run for real Python.');
})();
