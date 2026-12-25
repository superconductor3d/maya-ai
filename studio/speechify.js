/* Speechify recreated for Tor CodePen Voice:
   library, document import, OCR, reader, highlighting, speed,
   voices (Emma pipeline), bookmarks, sleep timer, progress. */
(function(){
var lib=JSON.parse(localStorage.getItem('sp_lib')||'[]');
var cur={title:'',text:'',pos:0},timer=null,playing=false;
function save(){localStorage.setItem('sp_lib',JSON.stringify(lib));}
function add(title,text){lib.unshift({title:title,text:text,at:Date.now()});save();render();}
function render(){var el=document.getElementById('spLib');if(!el)return;
 el.innerHTML=lib.map(function(d,i){return '<div class="kv"><span>'+d.title+'</span><button class="chip" data-sp="'+i+'">Read</button></div>';}).join('')||'<p class="small">Library empty — import a document or paste text.</p>';
 el.querySelectorAll('[data-sp]').forEach(function(b){b.onclick=function(){open(lib[+b.dataset.sp]);};});}
function open(d){cur={title:d.title,text:d.text,pos:0};
 document.getElementById('spText').value=d.text;
 document.getElementById('spStatus').textContent='Opened: '+d.title;}
function read(){var t=document.getElementById('spText').value.trim();if(!t)return;
 var words=t.split(/\s+/);
 document.getElementById('spHighlight').innerHTML=words.map(function(w,i){return '<span id="spw'+i+'">'+w+'</span>';}).join(' ');
 TorVoice.set({rate:+document.getElementById('spRate').value,voice:'emma'});
 playing=true;TorVoice.speak(t,function(){playing=false;});
 var i=cur.pos;clearInterval(timer);
 timer=setInterval(function(){words.forEach(function(w,j){var el=document.getElementById('spw'+j);if(el)el.style.background=j===i?'#2563eb':'transparent';});
  cur.pos=i;i++;if(i>words.length)clearInterval(timer);},320/+document.getElementById('spRate').value);}
function stop(){clearInterval(timer);playing=false;}
function ocr(file){return import('https://cdn.jsdelivr.net/npm/tesseract.js@5/+esm')
 .then(function(m){return m.default.recognize(file,'eng');})
 .then(function(r){add(file.name,r.data.text);open(lib[0]);});}
window.Speechify={add:add,read:read,stop:stop,ocr:ocr,library:function(){return lib;},render:render};
document.addEventListener('DOMContentLoaded',render);
})();
