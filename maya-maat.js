/* MAAT beside Maya: truth verdicts, learner hash-chain (progress/mistakes/audit), glyph memory compression, referee questions, adaptive loop, verified proof report. Face/lip-sync/animations untouched. */
(function(){
if(window.__maat)return;window.__maat=1;
function hash(s){var h=5381;for(var i=0;i<s.length;i++)h=((h<<5)+h+s.charCodeAt(i))>>>0;return h.toString(16).padStart(8,'0')}
var chain=JSON.parse(localStorage.getItem('maatChain')||'[]');
function saveChain(){localStorage.setItem('maatChain',JSON.stringify(chain.slice(-200)))}
function addEvent(type,data){var prev=chain.length?chain[chain.length-1].h:'GENESIS';var e={t:new Date().toISOString(),type:type,data:String(data).slice(0,160),prev:prev};e.h=hash(prev+e.t+e.type+e.data);chain.push(e);saveChain();return e}
function verify(){var prev='GENESIS';for(var i=0;i<chain.length;i++){var e=chain[i];if(e.prev!==prev)return{ok:false,at:i};if(e.h!==hash(e.prev+e.t+e.type+e.data))return{ok:false,at:i};prev=e.h}return{ok:true,head:prev,n:chain.length}}
window.MAAT={add:addEvent,verify:verify,chain:function(){return chain}};
if(!chain.length)addEvent('genesis','MAAT learner chain started beside Maya');
/* chain audit + conversation results automatically */
var seen='';new MutationObserver(function(){var r=document.getElementById('maResult');if(r&&r.innerText&&r.innerText!==seen&&/\/100/.test(r.innerText)){seen=r.innerText;addEvent('audit',(r.innerText.match(/(\d+)\/100/)||[])[0]+' '+(r.innerText.match(/Missing[^\n]*/)||[''])[0])}}).observe(document.body,{childList:true,subtree:true,characterData:true});
/* glyph memory: compress learner state to glyphs */
var GLYPH={A1:'𓂀',A2:'𓆣',B1:'𓅓',B2:'𓆑',C1:'𓇋'};
function glyphs(){var P=JSON.parse(localStorage.getItem('mayaLearner')||'{}');var v=verify();var miss=Object.keys(P.mistakes||{}).length;return '⚖️'+(GLYPH[P.level]||'𓂀')+' 🔥'+(P.streak||0)+' 🎓'+(P.audits||0)+' ✦'+miss+' ⛓️'+v.n+' #'+(v.head||'').slice(0,6)+(v.ok?' ✓':' ✗')}
/* truth verdicts */
var FACTS=[[/water.*boil.*100|100.*boil/i,true,'Water boils at 100°C at sea level.'],[/earth.*flat/i,false,'Earth is an oblate spheroid.'],[/spanish.*official.*spain|spain.*spanish/i,true,'Spanish is official in Spain.'],[/french.*canada|canada.*french/i,true,'French is an official language of Canada.'],[/always|never|everyone|nobody|guaranteed/i,null,'Absolute claim — MAAT flags it: demand evidence and exceptions.'],[/\d+\s*%|percent/i,null,'Statistic claim — MAAT asks: source, sample, date?']];
function verdict(claim){for(var i=0;i<FACTS.length;i++)if(FACTS[i][0].test(claim))return{v:FACTS[i][1],why:FACTS[i][2]};return{v:null,why:'No verified fact on file. MAAT verdict: UNCERTAIN — check a primary source before teaching it.'}}
/* referee questions */
var REF=[['Referee: In Spanish, which is correct for "I have lived here for years"? A) Vivo aquí desde hace años B) Yo soy vivo aquí','a|vivo aqui desde hace'],['Referee: French polite request: A) Je voudrais… B) Je veux maintenant!','a|je voudrais'],['Referee: German word order in a subordinate clause puts the verb… A) first B) last','b|last'],['Referee: A B2 speaker should mainly… A) memorise single words B) argue a viewpoint with reasons','b|argue|viewpoint']];
var refIdx=0;
/* UI beside Maya: small pill above Conversation, clean mobile */
var css=document.createElement('style');css.textContent="#maatBtn{position:fixed;left:12px;bottom:calc(64px + env(safe-area-inset-bottom));z-index:99998;min-height:44px;padding:10px 14px;border:0;border-radius:999px;background:#1c1917;color:#facc15;font:800 14px system-ui;box-shadow:0 6px 24px #0008;cursor:pointer}#maat{position:fixed;left:10px;right:10px;bottom:calc(116px + env(safe-area-inset-bottom));z-index:99999;max-width:560px;margin:auto;max-height:78dvh;overflow:auto;background:#14100bf2;color:#fff;border:1px solid #facc1555;border-radius:20px;padding:16px;font:15px/1.45 system-ui;display:none}#maat.open{display:block}#maat button{min-height:44px;border:0;border-radius:999px;padding:9px 14px;font:700 14px system-ui;cursor:pointer;background:#292524;color:#fff}#maat input{width:100%;min-height:44px;border-radius:12px;border:1px solid #ffffff44;background:#0b1220;color:#fff;padding:10px;font:15px system-ui;box-sizing:border-box;margin:6px 0}#maat .row{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}#maat .card{background:#ffffff10;border-radius:14px;padding:12px;margin-top:10px}";document.head.appendChild(css);
var btn=document.createElement('button');btn.id='maatBtn';btn.textContent='⚖️ MAAT';document.body.appendChild(btn);
var p=document.createElement('section');p.id='maat';p.setAttribute('aria-label','MAAT truth and learner chain');
p.innerHTML="<h2 style='margin:0'>⚖️ MAAT beside Maya</h2><p style='opacity:.85'>Truth verdicts on lesson claims, your verified learner chain, glyph memory, referee questions and the adaptive loop.</p>"+
"<div class='card'><b>🪶 Truth verdict</b><input id='mtClaim' placeholder='Type a lesson claim to weigh, e.g. Water boils at 100 degrees'><button id='mtCheck'>Weigh claim</button><div id='mtVerdict' aria-live='polite'></div></div>"+
"<div class='card'><b>⛓️ Learner chain</b><div id='mtChain'></div><div class='row'><button id='mtVerify'>Verify chain</button><a href='certificate.html' style='color:#facc15;align-self:center'>Proof report / certificate</a></div><div id='mtProof'></div></div>"+
"<div class='card'><b>𓂀 Glyph memory</b><div id='mtGlyph' style='font-size:20px'></div><button id='mtCopy'>Copy glyph memory</button></div>"+
"<div class='card'><b>🏁 Referee question</b><div id='mtRef'></div><input id='mtRefAns' placeholder='Your answer (A or B)'><div class='row'><button id='mtRefGo'>Referee verdict</button><button id='mtRefNext'>Next referee →</button></div><div id='mtRefOut'></div></div>"+
"<div class='card'><b>🔁 Adaptive loop</b><div id='mtAdapt'></div><button id='mtApply'>Apply next level to Maya Audit</button></div>";
document.body.appendChild(p);
function el(id){return document.getElementById(id)}
function adapt(){var s=JSON.parse(localStorage.getItem('mayaAuditScores')||'[]');var avg=s.length?s.reduce(function(a,b){return a+b},0)/s.length:0;var P=JSON.parse(localStorage.getItem('mayaLearner')||'{}');var lv=P.level||'B1';var order=['A1','A2','B1','B2','C1'];var i=order.indexOf(lv);var next=avg>=85&&i<4?order[i+1]:avg&&avg<50&&i>0?order[i-1]:lv;return{avg:Math.round(avg),level:lv,next:next}}
function render(){var v=verify();el('mtChain').innerHTML='Events: <b>'+v.n+'</b> · Head: <b>#'+(v.head||'').slice(0,8)+'</b> · '+(v.ok?'✓ chain verified':'✗ broken at '+v.at)+'<br>'+chain.slice(-3).map(function(e){return '⛓️ '+e.type+': '+e.data}).join('<br>');el('mtGlyph').textContent=glyphs();el('mtRef').textContent=REF[refIdx%REF.length][0];var a=adapt();el('mtAdapt').textContent='Average audit '+a.avg+'/100 at '+a.level+'. MAAT loop: next level '+a.next+(a.next===a.level?' (consolidate, then re-audit)':'')+'.'}
btn.onclick=function(){p.classList.toggle('open');render()};
el('mtCheck').onclick=function(){var c=el('mtClaim').value.trim();if(!c)return;var r=verdict(c);var label=r.v===true?'✓ TRUE':r.v===false?'✗ FALSE':'🪶 UNCERTAIN';el('mtVerdict').innerHTML='<b>'+label+'</b> — '+r.why;addEvent('verdict',label+' '+c);render()};
el('mtVerify').onclick=function(){var v=verify();el('mtProof').innerHTML=v.ok?'✓ <b>Proof chain verified</b>: '+v.n+' events, head #'+v.head+'. Report: <a href="certificate.html" style="color:#facc15">certificate.html</a>':'✗ Chain broken at event '+v.at;addEvent('proof',v.ok?'chain verified '+v.n+' events':'chain broken')};
el('mtCopy').onclick=function(){var g=glyphs();if(navigator.clipboard)navigator.clipboard.writeText(g);el('mtGlyph').textContent=g+' (copied)'};
el('mtRefGo').onclick=function(){var a=el('mtRefAns').value.toLowerCase();var ok=new RegExp(REF[refIdx%REF.length][1]).test(a);el('mtRefOut').innerHTML=ok?'✓ <b>Referee: correct.</b> Point to you.':'✗ <b>Referee: not yet.</b> Re-read the options and try the other.';addEvent('referee',(ok?'correct ':'miss ')+REF[refIdx%REF.length][0].slice(0,60));render()};
el('mtRefNext').onclick=function(){refIdx++;render()};
el('mtApply').onclick=function(){var a=adapt();localStorage.setItem('mayaAuditLevel',a.next);addEvent('adaptive','level '+a.level+' -> '+a.next+' avg '+a.avg);var chip=document.querySelector('#maLevels button[data-l="'+a.next+'"]');if(chip)chip.click();el('mtAdapt').textContent='Applied: Maya Audit level set to '+a.next+'. Open 🎓 Maya Audit and speak.';render()};
render();
})();
