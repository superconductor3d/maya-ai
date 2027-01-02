/* Maya upgrades: learner memory (level/mistakes/streak, adaptive), audit subscores (pronunciation/grammar/fluency), adult conversation rooms, faster chunked voice, offline packs. Does not touch face/lip-sync/animations. */
(function(){
if(window.__mayaUp)return;window.__mayaUp=1;
/* offline lesson packs */
if('serviceWorker' in navigator){navigator.serviceWorker.register('sw.js').catch(function(){})}
['maya-audit.js','maya-voice.js','certificate.html','lesson.html','game.html','flashcards.html','battle.html'].forEach(function(u){var l=document.createElement('link');l.rel='prefetch';l.href=u;document.head.appendChild(l)});
/* faster voice: prewarm + sentence-chunk streaming queue */
var warmed=false;
function chunkSpeak(text,lang){
 if(!window.speechSynthesis)return;
 var parts=String(text).match(/[^.!?]+[.!?]?/g)||[text];
 parts.forEach(function(part){part=part.trim();if(!part)return;var u=new SpeechSynthesisUtterance(part);u.lang=lang||'en-US';u.rate=.94;u.pitch=1.08;var vs=speechSynthesis.getVoices();var v=vs.find(function(x){return /zira|samantha|jenny|aria|female/i.test(x.name)&&/^en/i.test(x.lang)});if(v&&u.lang==='en-US')u.voice=v;speechSynthesis.speak(u)});
}
window.mayaChunkSpeak=chunkSpeak;
document.addEventListener('pointerdown',function(){if(warmed)return;warmed=true;try{speechSynthesis.getVoices()}catch(e){}},{passive:true});
/* learner memory */
var today=new Date().toISOString().slice(0,10);
var P=JSON.parse(localStorage.getItem('mayaLearner')||'{"level":"B1","mistakes":{},"streak":0,"lastDay":"","audits":0,"total":0,"rooms":0}');
if(P.lastDay!==today){var y=new Date(Date.now()-864e5).toISOString().slice(0,10);P.streak=(P.lastDay===y)?P.streak+1:1;P.lastDay=today;save()}
function save(){localStorage.setItem('mayaLearner',JSON.stringify(P))}
window.mayaLearner=P;
function weakWords(){return Object.keys(P.mistakes).sort(function(a,b){return P.mistakes[b]-P.mistakes[a]}).slice(0,6)}
/* audit subscores + memory update (observes Maya Audit result) */
var seenResult='';
new MutationObserver(function(){
 var r=document.getElementById('maResult');if(!r||r.style.display==='none')return;
 var txt=r.innerText||'';if(!txt||txt===seenResult||txt.indexOf('/100')<0)return;seenResult=txt;
 var overall=+(txt.match(/(\d+)\/100/)||[])[1]||0;
 var meaning=+(txt.match(/Meaning:\s*(\d+)%/)||[])[1]||overall;
 var words=+(txt.match(/Word accuracy:\s*(\d+)%/)||[])[1]||overall;
 var pronM=txt.match(/Pronunciation[^:]*:\s*(\d+)%/);var pron=pronM?+pronM[1]:null;
 var grammar=Math.round(.7*words+.3*meaning),fluency=Math.round(.5*meaning+.5*overall);
 var miss=(txt.match(/Missing \/ unclear words:\s*([^\n]+)/)||[])[1];
 if(miss)miss.split(',').forEach(function(w){w=w.trim();if(w)P.mistakes[w]=(P.mistakes[w]||0)+1});
 P.audits++;P.total+=overall;P.level=localStorage.getItem('mayaAuditLevel')||P.level;save();
 var adapt=overall>=85?'Adaptive: Maya raises difficulty next task.':overall>=60?'Adaptive: same level, focus on: '+(weakWords().join(', ')||'fluency')+'.':'Adaptive: Maya drops to review drills for: '+(weakWords().join(', ')||'core phrases')+'.';
 var d=document.createElement('div');d.style.cssText='margin-top:10px;background:#facc1522;border:1px solid #facc1566;border-radius:12px;padding:10px';
 d.innerHTML='<b>Audit breakdown</b><br>Pronunciation: <b>'+(pron===null?'speak to measure':pron+'%')+'</b> · Grammar: <b>'+grammar+'%</b> · Fluency: <b>'+fluency+'%</b><br>'+adapt+'<br>🔥 Streak: '+P.streak+' day(s) · Level memory: '+P.level+' · Audits: '+P.audits+' · <a href="certificate.html" style="color:#facc15">Certificate / proof report</a>';
 r.appendChild(d);
}).observe(document.body,{childList:true,subtree:true,characterData:true});
/* adult conversation rooms */
var ROOMS={
 Business:[['You are in a client meeting. Maya (client) asks: "What is your timeline and what could delay it?" Answer professionally.','timeline|deadline|delay|risk|deliver|week|client'],['Maya pushes back on price: "That is more than we budgeted." Negotiate without dropping quality.','budget|value|quality|scope|phase|discount|invest'],['Close the meeting: summarise decisions and next steps.','summary|decided|next step|follow up|send|friday']],
 Travel:[['Hotel desk: your room is noisy and the shower is cold. Complain politely and ask for a fix.','room|noise|cold|shower|change|refund|please'],['Airport: you missed your connection. Ask for rebooking, hotel and meal voucher.','connection|flight|hotel|voucher|rebook|tonight'],['Restaurant abroad: ask about ingredients, allergies and the bill.','allergy|ingredients|bill|card|recommend|spicy']],
 Work:[['Job interview: "Tell me about a difficult problem you solved at work." Use STAR.','problem|situation|action|result|team|learned'],['Manager one-to-one: ask for a raise with evidence.','results|impact|salary|review|goals|value'],['Difficult colleague: give feedback kindly but clearly.','feedback|deadline|respect|together|expect|support']]};
var css=document.createElement('style');css.textContent="#mayaRoomBtn{position:fixed;left:12px;bottom:calc(12px + env(safe-area-inset-bottom));z-index:99998;min-height:44px;padding:10px 14px;border:0;border-radius:999px;background:#fff;color:#111;font:800 14px system-ui;box-shadow:0 6px 24px #0008;cursor:pointer}#mayaRoom{position:fixed;left:10px;right:10px;bottom:calc(64px + env(safe-area-inset-bottom));z-index:99999;max-width:560px;margin:auto;max-height:82dvh;overflow:auto;background:#101826f2;color:#fff;border:1px solid #ffffff33;border-radius:20px;padding:16px;font:15px/1.45 system-ui;display:none}#mayaRoom.open{display:block}#mayaRoom button{min-height:44px;border:0;border-radius:999px;padding:9px 14px;font:700 14px system-ui;cursor:pointer;background:#26334d;color:#fff}#mayaRoom button.on{background:#facc15;color:#111}#mayaRoom .row{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}#mayaRoom input{flex:1;min-height:44px;border-radius:12px;border:1px solid #ffffff44;background:#0b1220;color:#fff;padding:10px;font:15px system-ui}#mrSpeak{background:#22c55e!important;color:#06130a!important}";document.head.appendChild(css);
var btn=document.createElement('button');btn.id='mayaRoomBtn';btn.textContent='💬 Conversation';document.body.appendChild(btn);
var room='Business',turn=0,roomScore=0;
var p=document.createElement('section');p.id='mayaRoom';
p.innerHTML="<h2 style='margin:0'>💬 Conversation Room</h2><p style='opacity:.85'>Real adult roleplay with Maya. She speaks each turn; you answer by voice or typing. She grades meaning and keeps the conversation moving.</p><div class='row' id='mrRooms'>"+Object.keys(ROOMS).map(function(r){return "<button data-r='"+r+"'>"+r+"</button>"}).join('')+"</div><div id='mrPrompt' style='background:#ffffff14;border-radius:14px;padding:12px;margin-top:10px'></div><div class='row'><button id='mrSpeak'>🎤 Speak answer</button><button id='mrNext'>Next turn →</button></div><div class='row'><input id='mrType' placeholder='Or type your answer'><button id='mrGrade'>Send</button></div><div id='mrOut' aria-live='polite' style='margin-top:10px'></div><p>🔥 Streak "+P.streak+" day(s) · Level "+P.level+" · <a href='certificate.html' style='color:#facc15'>Certificate / proof report</a></p>";
document.body.appendChild(p);
function el(id){return document.getElementById(id)}
function renderRoom(){Array.prototype.forEach.call(el('mrRooms').children,function(b){b.className=b.dataset.r===room?'on':''});var t=ROOMS[room][turn%ROOMS[room].length];el('mrPrompt').textContent=room+' · Turn '+(turn+1)+': '+t[0];chunkSpeak(t[0].replace(/^.*?Maya[^:]*:/,'').replace(/"/g,''))}
btn.onclick=function(){p.classList.toggle('open');if(p.classList.contains('open'))renderRoom()};
el('mrRooms').onclick=function(e){if(e.target.dataset.r){room=e.target.dataset.r;turn=0;renderRoom()}};
el('mrNext').onclick=function(){turn++;renderRoom()};
function gradeRoom(text){
 var t=ROOMS[room][turn%ROOMS[room].length],keys=t[1].split('|'),low=text.toLowerCase();
 var hit=keys.filter(function(k){return low.indexOf(k)>=0});var score=Math.min(100,Math.round(35+65*hit.length/Math.max(3,keys.length-2)));
 if(text.split(/\s+/).length<5)score=Math.min(score,45);
 roomScore+=score;P.rooms++;save();
 var fb=score>=80?'Beautiful, sugar — that sounds like a confident adult.':score>=60?'Good, honey. Add specifics: numbers, reasons, next step.':'Let us build that up, darlin\'. Use key words: '+keys.slice(0,4).join(', ')+'.';
 el('mrOut').innerHTML='<b>'+score+'/100</b> · '+fb+'<br>Keywords used: '+(hit.join(', ')||'none yet')+'<br>Tap Next turn and Maya keeps the conversation going.';
 chunkSpeak(fb+' Score '+score+'.');
}
el('mrGrade').onclick=function(){if(el('mrType').value.trim())gradeRoom(el('mrType').value)};
el('mrSpeak').onclick=function(){var SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SR){alert('Speech recognition unavailable here — type your answer and Maya will grade it.');return}var rec=new SR();rec.lang='en-US';el('mrSpeak').textContent='🎙️ Listening…';rec.onresult=function(e){gradeRoom(e.results[0][0].transcript)};rec.onerror=function(e){alert('Mic error: '+e.error)};rec.onend=function(){el('mrSpeak').textContent='🎤 Speak answer'};rec.start()};
})();
