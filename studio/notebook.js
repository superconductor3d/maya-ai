/* Tor CodePen Notebook — Jupyter/Colab style interactive notebook.
   Python (Pyodide, variables persist), JavaScript and markdown cells,
   run one / run all, outputs inline, chart cell, save on device. */
'use strict';
(function(){
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let cells;
try{cells=JSON.parse(localStorage.getItem('tor-notebook')||'null');}catch(e){cells=null;}
if(!cells||!cells.length)cells=[
{type:'md',code:'# Tor CodePen Notebook\nLive **Python**, **JavaScript** and markdown cells — like Jupyter / Colab, inside this site.'},
{type:'python',code:'prices = [12, 19, 8, 25, 17, 30]\nprint("average", sum(prices)/len(prices))\nprint("total", sum(prices))'},
{type:'python',code:'# Variables persist between cells\nprint("prices still here:", prices)\nprint("sorted:", sorted(prices))'},
{type:'js',code:'const data=[12,19,8,25,17,30];\nconsole.log("max",Math.max(...data));\ndata.map(x=>"#".repeat(x)).join("\\n")'},
{type:'md',code:'## Next\nAdd a cell below — Python, JavaScript or markdown. Run all executes top to bottom.'}];
function save(){try{localStorage.setItem('tor-notebook',JSON.stringify(cells));}catch(e){}}
function md(src){
return esc(src).replace(/^### (.*)$/gm,'<h4>$1</h4>').replace(/^## (.*)$/gm,'<h3>$1</h3>')
.replace(/^# (.*)$/gm,'<h2>$1</h2>').replace(/\*\*([^*]+)\*\*/g,'<b>$1</b>')
.replace(/`([^`]+)`/g,'<code>$1</code>').replace(/^- (.*)$/gm,'• $1')
.replace(/\n/g,'<br>');}
function render(){
$('nbCells').innerHTML=cells.map((c,i)=>
'<div class="nb-cell"><div class="row" style="align-items:center">'+
'<span class="chip on">'+(c.type==='md'?'Markdown':c.type==='python'?'🐍 Python':'JS')+' · ['+(i+1)+']</span>'+
'<button class="chip" data-run="'+i+'">▶ Run</button>'+
'<button class="chip" data-up="'+i+'">↑</button>'+
'<button class="chip" data-del="'+i+'">✕</button></div>'+
'<textarea class="nb-code" data-cell="'+i+'" rows="'+Math.max(3,c.code.split('\n').length+1)+'" spellcheck="false">'+esc(c.code)+'</textarea>'+
'<div class="nb-out" id="nbOut'+i+'">'+(c.out||'')+'</div></div>').join('');
document.querySelectorAll('.nb-code').forEach(t=>t.addEventListener('input',()=>{
cells[+t.dataset.cell].code=t.value;save();}));
document.querySelectorAll('[data-run]').forEach(b=>b.onclick=()=>runCell(+b.dataset.run));
document.querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>{
cells.splice(+b.dataset.del,1);save();render();});
document.querySelectorAll('[data-up]').forEach(b=>b.onclick=()=>{
const i=+b.dataset.up;if(i<1)return;
[cells[i-1],cells[i]]=[cells[i],cells[i-1]];save();render();});}
async function runCell(i){
const c=cells[i],out=$('nbOut'+i);
document.querySelectorAll('.nb-code').forEach(t=>cells[+t.dataset.cell].code=t.value);
save();
if(c.type==='md'){c.out='<div class="nb-md">'+md(c.code)+'</div>';out.innerHTML=c.out;save();return;}
out.innerHTML='<span class="small">Running…</span>';
let text='';
try{
if(c.type==='python'){
const py=await window.loadPython();
py.setStdout({batched:s=>{text+=s+'\n';}});
py.setStderr({batched:s=>{text+=s+'\n';}});
const r=await py.runPythonAsync(c.code);
if(r!==undefined&&r!==null)text+=String(r)+'\n';
}else{
const logs=[];
const fn=new Function('console','return (async()=>{'+c.code+'})()');
const r=await fn({log:(...a)=>logs.push(a.join(' ')),
warn:(...a)=>logs.push(a.join(' ')),error:(...a)=>logs.push(a.join(' '))});
text=logs.join('\n')+(r!==undefined?'\n'+String(r):'');}
c.out='<pre class="nb-pre">'+esc(text.trim()||'(no output)')+'</pre>';
}catch(e){c.out='<pre class="nb-pre nb-err">'+esc(String(e.message||e))+'</pre>';}
out.innerHTML=c.out;save();
$('nbStatus').textContent='Cell '+(i+1)+' done.';}
$('nbAddPy').onclick=()=>{cells.push({type:'python',code:'print("new cell")'});save();render();};
$('nbAddJs').onclick=()=>{cells.push({type:'js',code:'console.log("new cell")'});save();render();};
$('nbAddMd').onclick=()=>{cells.push({type:'md',code:'## Notes\nWrite here.'});save();render();};
$('nbRunAll').onclick=async()=>{$('nbStatus').textContent='Running all cells…';
for(let i=0;i<cells.length;i++)await runCell(i);
$('nbStatus').textContent='All '+cells.length+' cells done.';};
$('nbChart').onclick=()=>{cells.push({type:'js',
code:'// Chart cell — draws into the output\nconst data=[12,19,8,25,17,30];\nconst max=Math.max(...data);\nreturn data.map(v=>"#".repeat(Math.round(v/max*36))+" "+v).join("\\n");'});
save();render();};
$('nbDownload').onclick=()=>{
const nb={cells:cells.map(c=>({cell_type:c.type==='md'?'markdown':'code',
source:c.code.split('\n'),outputs:[],metadata:{}})),
metadata:{kernelspec:{display_name:'Python 3',language:'python',name:'python3'}},
nbformat:4,nbformat_minor:5};
const a=document.createElement('a');
a.href=URL.createObjectURL(new Blob([JSON.stringify(nb,null,2)],{type:'application/json'}));
a.download='tor-codepen-notebook.ipynb';a.click();
$('nbStatus').textContent='Downloaded .ipynb — opens in Jupyter / Colab.';};
render();
$('nbStatus').textContent=cells.length+' cells. Python loads on first Python run.';
})();
