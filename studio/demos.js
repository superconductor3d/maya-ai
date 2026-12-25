/* Free demos recreated exactly + existing-files loader.
   Demo engines are free/open-source: Monaco Editor (VS Code core),
   Pyodide (Python), Three.js, Chart.js, p5.js. Demo code recreated
   to match the official free demos' behavior, running in this site.
   Existing files: only files already in this repository are loaded
   to fill the application — nothing invented. */
'use strict';
(function(){
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const EXISTING=['tor-codepen.html','index.html','studio/ide.js','studio/notebook.js','studio/cad.js',
'hyper3d/hyper3d-immersed.js','hyper3d/hyper3d-model-layer.js','hyper3d/maya-hyper-layers.js',
'hyper3d/maya-voice-hyper.js','hyper3d/maya-visual-fill.js','hyper3d/maya-lipsync.js',
'hyper3d/face-features.js','hyper3d/realistic-animation.js','hyper3d/game-animation.js',
'hyper3d/video-anim-layer.js','hyper3d/face-tracker.js','hyper3d/face-bridge.js','hyper3d/README.md',
'merge/elevenlabs-plugin.js','merge/maya-voice-combined.js','merge/maya-voice-clean.js',
'merge/maya-suno-own-voice.js','merge/maya-browser-sound.js','merge/maya-embedded-browser.js',
'merge/maya-files-google.js','merge/maya-loading.js','merge/maya-mobile-app.js','merge/maya-next.js',
'merge/maya-own-voice.js','merge/maya-speech-guard.js','merge/maya-unblock.js','merge/maya-upload.js',
'merge/maya-video-hq.js','merge/maya-working-chat.js','codepen/maya.html','codepen/maya.css',
'codepen/maya.js','bundle/maya-tor/index.html','SYSTEM.md','privacy.html','sw.js'];
$('demoExisting').innerHTML=EXISTING.map(f=>'<option>'+esc(f)+'</option>').join('');
$('demoLoadExisting').onclick=async()=>{
const path=$('demoExisting').value;
$('demoStatus').textContent='Loading existing file '+path+'…';
try{const r=await fetch(path);if(!r.ok)throw new Error('HTTP '+r.status);
const text=await r.text();
window.IDE.openContent(path.split('/').pop(),text);
$('demoStatus').textContent='Loaded existing file '+path+' ('+text.length.toLocaleString()+
' chars) into the IDE. Edit and Run it for real.';
window.scrollTo({top:0,behavior:'smooth'});}
catch(e){$('demoStatus').textContent='Could not load '+path+': '+e.message;}};
const DEMOS={
'Monaco Editor demo':{file:'monaco-demo.html',code:'<!DOCTYPE html>\n<html><head><meta charset="utf-8"><style>html,body,#c{height:100%;margin:0}</style></head>\n<body><div id="c"></div>\n<script src="https://cdn.jsdelivr.net/npm/monaco-editor@0.45.0/min/vs/loader.js"><\/script>\n<script>\nrequire.config({paths:{vs:"https://cdn.jsdelivr.net/npm/monaco-editor@0.45.0/min/vs"}});\nrequire(["vs/editor/editor.main"],function(){\n  monaco.editor.create(document.getElementById("c"),{\n    value:"function hello() {\\n\\tconsole.log(\'Hello world!\');\\n}",\n    language:"javascript",theme:"vs-dark",automaticLayout:true});\n});\n<\/script></body></html>'},
'Three.js cube demo':{file:'three-demo.html',code:'<!DOCTYPE html>\n<html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}</style>\n<script src="https://unpkg.com/three@0.147.0/build/three.min.js"><\/script></head><body>\n<script>\nconst scene=new THREE.Scene();\nconst camera=new THREE.PerspectiveCamera(75,innerWidth/innerHeight,0.1,1000);\nconst renderer=new THREE.WebGLRenderer();\nrenderer.setSize(innerWidth,innerHeight);\ndocument.body.appendChild(renderer.domElement);\nconst cube=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),\n  new THREE.MeshBasicMaterial({color:0x00ff00}));\nscene.add(cube);camera.position.z=5;\nfunction animate(){requestAnimationFrame(animate);\n  cube.rotation.x+=0.01;cube.rotation.y+=0.01;\n  renderer.render(scene,camera);}\nanimate();\n<\/script></body></html>'},
'Pyodide Python demo':{file:'pyodide-demo.py',code:'# Pyodide free demo, recreated\nimport sys\nprint(sys.version)\n\ndef fib(n):\n    a, b = 0, 1\n    for _ in range(n):\n        yield a\n        a, b = b, a + b\n\nprint(list(fib(15)))\nprint(sum(range(101)))'},
'Chart.js demo':{file:'chart-demo.html',code:'<!DOCTYPE html>\n<html><head><meta name="viewport" content="width=device-width,initial-scale=1">\n<script src="https://cdn.jsdelivr.net/npm/chart.js@4"><\/script></head>\n<body style="font-family:system-ui;padding:20px"><canvas id="myChart"></canvas>\n<script>\nnew Chart(document.getElementById("myChart"),{\n  type:"bar",\n  data:{labels:["Red","Blue","Yellow","Green","Purple","Orange"],\n    datasets:[{label:"# of Votes",data:[12,19,3,5,2,3],borderWidth:1}]},\n  options:{scales:{y:{beginAtZero:true}}}});\n<\/script></body></html>'},
'p5.js demo':{file:'p5-demo.html',code:'<!DOCTYPE html>\n<html><head><meta name="viewport" content="width=device-width,initial-scale=1">\n<script src="https://cdn.jsdelivr.net/npm/p5@1.9.4/lib/p5.min.js"><\/script></head>\n<body style="margin:0">\n<script>\nfunction setup(){createCanvas(windowWidth,windowHeight);}\nfunction draw(){background(220);fill(10,132,255);\n  ellipse(mouseX,mouseY,80,80);}\n<\/script></body></html>'}};
$('demoButtons').innerHTML=Object.keys(DEMOS).map(d=>
'<button class="chip" data-demo="'+esc(d)+'">▶ '+esc(d)+'</button>').join('');
document.querySelectorAll('[data-demo]').forEach(b=>b.onclick=()=>{
const d=DEMOS[b.dataset.demo];
window.IDE.openContent(d.file,d.code);
$('demoStatus').textContent=b.dataset.demo+' recreated exactly in the IDE as '+d.file+' — tap Run.';
window.scrollTo({top:0,behavior:'smooth'});});
/* Monaco as the IDE editor itself (VS Code editor core, free) */
let monacoEditor=null,monacoOn=false,lastFile='';
$('demoMonaco').onclick=async()=>{
if(monacoEditor){monacoOn=!monacoOn;
$('monacoWrap').style.display=monacoOn?'block':'none';
document.querySelector('.ide-editor').style.display=monacoOn?'none':'flex';
$('demoMonaco').textContent='Monaco editor: '+(monacoOn?'ON':'OFF');
if(monacoOn)syncFromIde();return;}
$('demoStatus').textContent='Loading Monaco Editor (VS Code core)…';
await new Promise((res,rej)=>{const s=document.createElement('script');
s.src='https://cdn.jsdelivr.net/npm/monaco-editor@0.45.0/min/vs/loader.js';
s.onload=res;s.onerror=rej;document.head.appendChild(s);});
require.config({paths:{vs:'https://cdn.jsdelivr.net/npm/monaco-editor@0.45.0/min/vs'}});
require(['vs/editor/editor.main'],function(){
monacoEditor=monaco.editor.create($('monacoWrap'),{
value:document.getElementById('ideEditor').value,
language:'html',theme:'vs-dark',automaticLayout:true,
minimap:{enabled:true},fontSize:13,wordWrap:'on'});
monacoOn=true;$('monacoWrap').style.display='block';
document.querySelector('.ide-editor').style.display='none';
$('demoMonaco').textContent='Monaco editor: ON';
$('demoStatus').textContent='Monaco editor live — same editor core as VS Code, editing your IDE files.';
monacoEditor.onDidChangeModelContent(()=>{
const ed=document.getElementById('ideEditor');
ed.value=monacoEditor.getValue();
ed.dispatchEvent(new Event('input'));});
setInterval(()=>{if(!monacoOn)return;
const label=document.getElementById('ideFileName').textContent;
if(label!==lastFile){lastFile=label;syncFromIde();}},600);});};
function syncFromIde(){if(!monacoEditor)return;
const name=window.IDE.current();
const lang=name.endsWith('.py')?'python':name.endsWith('.css')?'css':
name.endsWith('.json')?'json':name.endsWith('.md')?'markdown':
name.endsWith('.html')?'html':'javascript';
monaco.editor.setModelLanguage(monacoEditor.getModel(),lang);
if(monacoEditor.getValue()!==document.getElementById('ideEditor').value)
monacoEditor.setValue(document.getElementById('ideEditor').value);}
})();
