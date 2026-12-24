
/* Maya next features: vision, saved chats/memory, reminders, wake word,
   weather, calculator, timer, notes/todo, translate, convert, summarize. */
window.mayaNext=(function(){
var GEMINI='https://nrthmgloneaydtgfxurh.supabase.co/functions/v1/maya-gemini';
function store(k,v){try{if(v===undefined)return JSON.parse(localStorage.getItem(k)||'null');localStorage.setItem(k,JSON.stringify(v));}catch(e){return null;}}
function sayAdd(t){add(t);speak(t);}
function card(title,html){if(window.mayaCard){var d=document.createElement('div');d.style.cssText='padding:14px;line-height:1.5';d.innerHTML=html;return window.mayaCard(title,d);}add(title);}
/* Buttons in Talk sheet */
function addButtons(){return; /* no choice buttons: ask Maya anything */
 var sheet=document.getElementById('talkSheet');if(!sheet||document.getElementById('mayaNextBtns'))return;
 var row=document.createElement('div');row.id='mayaNextBtns';
 row.style.cssText='display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-bottom:12px';
 [['📷 Photo vision',vision],['🧠 Memory',memoryPanel],['⏰ Reminders',remindersPanel],['🎙 Wake word',toggleWake],['🌦 Weather',function(){weather('');}],['🧮 Calculator',function(){var e=prompt('Math, like 25*4+10');if(e)calc(e);}],['📝 Notes',notesPanel],['✅ To-do',todoPanel]]
 .forEach(function(x){var b=document.createElement('button');b.type='button';b.textContent=x[0];
  b.style.cssText='background:#1c1c1c;color:#fff;border:1px solid #333;border-radius:999px;padding:10px 14px;font-weight:800';
  b.onclick=function(){sheet.style.display='none';x[1]();};row.appendChild(b);});
 sheet.insertBefore(row,sheet.children[1]||null);
}
/* 1 Camera vision */
function vision(){
 var input=document.createElement('input');input.type='file';input.accept='image/*';input.setAttribute('capture','environment');
 input.onchange=function(){var f=input.files[0];if(!f)return;
  var img=new Image();img.onload=function(){
   var scale=Math.min(1,1024/Math.max(img.width,img.height));
   var c=document.createElement('canvas');c.width=Math.round(img.width*scale);c.height=Math.round(img.height*scale);
   c.getContext('2d').drawImage(img,0,0,c.width,c.height);
   var data=c.toDataURL('image/jpeg',.82),b64=data.split(',')[1];
   var q=prompt('What should Maya look for?','Describe this photo simply. What is in it?')||'Describe this photo simply.';
   card('📷 Photo','<img src="'+data+'" style="width:100%;border-radius:12px"><p>Looking…</p>');
   fetch(GEMINI,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({message:'You are Maya, warm Black Chicago voice, plain simple words. Answer about this photo: '+q,imageBase64:b64,mimeType:'image/jpeg'})})
   .then(function(r){return r.json();}).then(function(j){sayAdd(j.reply||'I could not see that photo clear. Try again.');})
   .catch(function(){sayAdd('Vision could not connect. Try again.');});
  };img.src=URL.createObjectURL(f);};
 input.click();
}
/* 2 Saved chats + memory profile */
function saveChat(){
 var rows=[];document.querySelectorAll('#log .row .bubble').forEach(function(b){rows.push(b.textContent);});
 store('maya_saved_chat',rows.slice(-60));
}
function memoryPanel(){
 var user=store('maya_user')||{},mem=store('maya_memories')||[],chat=store('maya_saved_chat')||[];
 card('🧠 Maya memory','<b>Profile:</b> '+(user.name||'Not signed in')+'<br><b>Memories:</b> '+(mem.length?mem.join('<br>'):'None yet. Say: remember I like…')+'<br><b>Saved chat lines:</b> '+chat.length+'<br><br><button id="mayaRestoreChat" style="background:#0a84ff;color:#fff;border:0;border-radius:999px;padding:10px 16px;font-weight:800">Restore saved chat</button> <button id="mayaClearChat" style="background:#1c1c1c;color:#fff;border:1px solid #333;border-radius:999px;padding:10px 16px;font-weight:800">Clear saved chat</button>');
 setTimeout(function(){
  var r=document.getElementById('mayaRestoreChat'),c=document.getElementById('mayaClearChat');
  if(r)r.onclick=function(){chat.forEach(function(t){add(t);});sayAdd('Saved chat restored.');};
  if(c)c.onclick=function(){store('maya_saved_chat',[]);sayAdd('Saved chat cleared.');};
 },50);
}
/* 3 Reminders */
function reminders(){return store('maya_reminders')||[];}
function setReminder(text,when){
 var list=reminders();list.push({text:text,when:when,done:false});store('maya_reminders',list);
 if(window.Notification&&Notification.permission==='default')Notification.requestPermission();
 sayAdd('Reminder set for '+new Date(when).toLocaleString()+': '+text);
}
function parseReminder(m){
 var text=m.replace(/remind me( to)?/i,'').trim(),when=null,now=Date.now(),x;
 if(x=text.match(/in (\d+) (minute|hour|day)s?/i)){when=now+x[1]*({minute:60000,hour:3600000,day:86400000}[x[2].toLowerCase()]);text=text.replace(x[0],'').trim();}
 else if(x=text.match(/at (\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i)){
  var d=new Date();var h=+x[1];if(x[3]&&x[3].toLowerCase()==='pm'&&h<12)h+=12;if(x[3]&&x[3].toLowerCase()==='am'&&h===12)h=0;
  d.setHours(h,+(x[2]||0),0,0);if(d.getTime()<=now)d.setDate(d.getDate()+1);when=d.getTime();text=text.replace(x[0],'').trim();}
 if(!when)when=now+3600000;
 setReminder(text||'Reminder',when);
}
function remindersPanel(){
 var list=reminders().filter(function(r){return !r.done;});
 card('⏰ Reminders',(list.length?list.map(function(r){return '• '+new Date(r.when).toLocaleString()+' — '+r.text;}).join('<br>'):'No reminders yet.')+'<br><br>Say: “Remind me to call home at 6 pm” or “in 20 minutes”.');
}
setInterval(function(){
 var list=reminders(),changed=false;
 list.forEach(function(r){if(!r.done&&Date.now()>=r.when){r.done=true;changed=true;
  sayAdd('Reminder: '+r.text);
  if(window.Notification&&Notification.permission==='granted')new Notification('Maya reminder',{body:r.text});}});
 if(changed)store('maya_reminders',list);
},15000);
/* 4 Wake word */
var wakeOn=false,wakeRec=null;
function toggleWake(){
 var SR=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!SR){sayAdd('Wake word needs Safari or Chrome mic support. Tap Talk instead.');return;}
 if(wakeOn){wakeOn=false;try{wakeRec.stop();}catch(e){}sayAdd('Wake word off.');return;}
 wakeOn=true;wakeRec=new SR();wakeRec.continuous=true;wakeRec.interimResults=true;wakeRec.lang='en-US';
 wakeRec.onresult=function(e){
  var t='';for(var i=e.resultIndex;i<e.results.length;i++)t+=e.results[i][0].transcript;
  if(/\bmaya\b/i.test(t)){try{wakeRec.stop();}catch(err){}wakeOn=false;
   speak('Listening. Talk to me.');setTimeout(function(){if(window.mayaListen)mayaListen();},1600);}};
 wakeRec.onend=function(){if(wakeOn)try{wakeRec.start();}catch(e){}};
 wakeRec.onerror=function(){};
 try{wakeRec.start();sayAdd('Wake word on. Say Maya. Keep this page open — phones can pause listening in the background.');}
 catch(e){wakeOn=false;sayAdd('Wake word could not start. Tap Talk.');}
}
/* Every-feature toolbox */
function weather(place){
 function go(lat,lon,label){
  fetch('https://api.open-meteo.com/v1/forecast?latitude='+lat+'&longitude='+lon+'&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=auto')
  .then(function(r){return r.json();}).then(function(j){
   var c=j.current,d=j.daily;
   sayAdd('Weather '+(label||'near you')+': '+Math.round(c.temperature_2m)+' degrees, feels '+Math.round(c.apparent_temperature)+'. High '+Math.round(d.temperature_2m_max[0])+', low '+Math.round(d.temperature_2m_min[0])+'. Rain chance '+(d.precipitation_probability_max[0]||0)+' percent. Wind '+Math.round(c.wind_speed_10m)+' miles per hour.');
  }).catch(function(){sayAdd('Weather could not connect.');});
 }
 if(place){fetch('https://geocoding-api.open-meteo.com/v1/search?name='+encodeURIComponent(place)+'&count=1')
  .then(function(r){return r.json();}).then(function(j){var p=j.results&&j.results[0];
   if(p)go(p.latitude,p.longitude,'in '+p.name);else sayAdd('I could not find that place.');});}
 else if(navigator.geolocation)navigator.geolocation.getCurrentPosition(
  function(p){go(p.coords.latitude,p.coords.longitude,'near you');},
  function(){var p=prompt('City for weather?','Chicago');if(p)weather(p);});
 else weather('Chicago');
}
function calc(expr){
 var clean=expr.replace(/[^0-9+\-*/().% ]/g,'');
 try{var v=Function('"use strict";return('+clean+')')();sayAdd(expr+' = '+v);}
 catch(e){sayAdd('I could not work that math. Try like 25 times 4.');}
}
function notesPanel(){
 var notes=store('maya_notes')||[];
 var t=prompt('Notes:\n'+(notes.join('\n')||'None yet')+'\n\nAdd a note, or Cancel:');
 if(t){notes.push(new Date().toLocaleDateString()+' — '+t);store('maya_notes',notes);sayAdd('Note saved.');}
}
function todoPanel(){
 var todos=store('maya_todos')||[];
 var t=prompt('To-do:\n'+(todos.map(function(x,i){return (i+1)+'. '+x;}).join('\n')||'None yet')+'\n\nAdd one, or type done 1:');
 if(!t)return;
 var m=t.match(/^done (\d+)/i);
 if(m){todos.splice(+m[1]-1,1);store('maya_todos',todos);sayAdd('Done. To-do updated.');}
 else{todos.push(t);store('maya_todos',todos);sayAdd('Added to your to-do list.');}
}
function route(m){
 if(!m)return false;var x=m.toLowerCase();
 if(/remind me/.test(x)){parseReminder(m);return true;}
 if(/^(my )?reminders|show reminders/.test(x)){remindersPanel();return true;}
 if(/wake word|hands.?free|listen for maya/.test(x)){toggleWake();return true;}
 if(/photo vision|look at (this|a) photo|see this photo|camera/.test(x)){vision();return true;}
 if(/saved chat|my memory|what do you remember/.test(x)){memoryPanel();return true;}
 if(/weather/.test(x)){var p=m.replace(/.*weather( in| for)?/i,'').trim();weather(p.length>2?p:'');return true;}
 if(/^(calculate|math|what is) [\d(]/.test(x)||/^[\d(][\d\s+\-*/().%]*$/.test(x.trim())){
  calc(m.replace(/calculate|math|what is/gi,'').replace(/times/gi,'*').replace(/divided by/gi,'/'));return true;}
 if(/^(add a )?note[: ]|notes/.test(x)){notesPanel();return true;}
 if(/to-?do|todo/.test(x)){todoPanel();return true;}
 if(/timer|stopwatch/.test(x)){var n=(x.match(/(\d+) minute/)||[])[1]||5;
  sayAdd('Timer set for '+n+' minutes.');setTimeout(function(){sayAdd('Timer done. '+n+' minutes up.');},n*60000);return true;}
 if(/translate|summarize|convert \d/.test(x))return false; /* brain handles, grounded */
 return false;
}
var oldRoute=window.mayaRoute;
window.mayaRoute=function(m){if(route(m))return true;return oldRoute?oldRoute(m):false;};
setInterval(saveChat,8000);addEventListener('beforeunload',saveChat);
addButtons();setTimeout(addButtons,1000);
return{vision:vision,memory:memoryPanel,reminders:remindersPanel,wake:toggleWake,weather:weather,calc:calc,notes:notesPanel,todo:todoPanel,route:route};
})();

/* Response-first for EVERY task: brain writes/agrees content before tool runs. */
window.mayaResponseFirst=(function(){
 function convo(){var t='';document.querySelectorAll('#log .row .bubble').forEach(function(b){t+=b.textContent+'\n';});
  try{t+=(JSON.parse(localStorage.getItem('maya_saved_chat')||'[]')).join('\n');}catch(e){}return t.slice(-6000);}
 function brain(task,request){
  return fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:
   'You are Maya. Write the finished '+task+' content first, using this conversation and what was agreed. Do not repeat the user request as the content.\nUser request: '+request+'\nConversation:\n'+convo()+'\nReturn only the finished content/prompt, plain simple words, complete and ready.'})})
  .then(function(r){return r.json();}).then(function(j){return (j&&j.reply)||request;}).catch(function(){return request;});
 }
 function wrap(obj,name,task,argIndex){
  if(!obj||!obj[name]||obj[name].__mayaWrapped)return;
  var orig=obj[name];
  obj[name]=function(){
   var args=[].slice.call(arguments),req=String(args[argIndex]||'');
   if(req.length>600||args.__mayaDone)return orig.apply(obj,args);
   add('Writing it first, then doing it…');
   return brain(task,req).then(function(content){
    args[argIndex]=content;add(content.slice(0,1200));
    return orig.apply(obj,args);});
  };
  obj[name].__mayaWrapped=true;
 }
 function install(){
  wrap(window.mayaTools,'buildWebsite','website brief with full page copy, sections, prices/details agreed',0);
  if(window.mayaMedia){wrap(window.mayaMedia,'image','detailed image prompt',0);wrap(window.mayaMedia,'video','detailed video scene prompt',0);}
  if(window.mayaFiles)wrap(window.mayaFiles,'make','file',2);
  if(window.mayaGoogle){wrap(window.mayaGoogle,'createDoc','Google Doc',1);wrap(window.mayaGoogle,'createSheet','Google Sheet rows',1);wrap(window.mayaGoogle,'sendGmail','email body',2);}
 }
 install();setTimeout(install,1500);setTimeout(install,4000);
 return{brain:brain,install:install};
})();
