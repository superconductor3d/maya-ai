/* VOICE LOCK: Maya's Southern Coral voice only, via the existing backend endpoint (unchanged). MAAT/upgrades conduct around the voice; they never generate or replace it. No browser TTS voice is used for Maya. Classroom auto-speak after first tap: intro, question, feedback. */
(function(){
if(window.__mayaVoice)return;window.__mayaVoice=1;
var VOICE_ENDPOINT='https://nrthmgloneaydtgfxurh.supabase.co/functions/v1/maya-voice'; /* unchanged Southern Coral endpoint */
window.MAYA_VOICE_ENDPOINT=VOICE_ENDPOINT;
var room=(location.pathname.split('/').pop()||'').replace('.html','');
var INTRO={
 lesson:"Hey y'all, I'm Maya. Welcome to your lesson, sugar. I'll read things out loud as we go, and you just follow along with me.",
 game:"Hey y'all, I'm Maya. Welcome to the game, honey. I'll call out each question and cheer you on as you play.",
 flashcards:"Hey y'all, I'm Maya. Let's run these flashcards together, darlin'. I'll say each card out loud for you.",
 battle:"Hey y'all, I'm Maya. Welcome to the battle, sugar. I'll call the questions and the score as we go. May the best learner win."};
var started=false,last='',timer=null,queue=[],playing=false,cache={};
function playNext(){
 if(playing||!queue.length)return;var text=queue.shift();playing=true;
 var done=function(){playing=false;playNext()};
 var play=function(url){var a=new Audio(url);a.onended=done;a.onerror=done;a.play().catch(done)};
 if(cache[text]){play(cache[text]);return}
 fetch(VOICE_ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:text})})
  .then(function(r){if(!r.ok)throw new Error(r.status);return r.blob()})
  .then(function(b){var url=URL.createObjectURL(b);cache[text]=url;play(url)})
  .catch(done); /* if Coral endpoint is unreachable, stay silent rather than replace her voice */
}
function speak(text){
 if(!text)return;text=String(text).replace(/\s+/g,' ').trim();
 if(!text||text===last||text.length>400)return;last=text;
 /* chunk streaming: queue sentences so Coral starts fast, same voice throughout */
 (text.match(/[^.!?]+[.!?]?/g)||[text]).forEach(function(part){part=part.trim();if(part)queue.push(part)});
 playNext();
}
window.mayaSpeak=speak;window.mayaChunkSpeak=speak;
/* conductor guard: any legacy speechSynthesis call in classroom pages is routed to Coral, never a replacement voice */
if(window.speechSynthesis){try{speechSynthesis.cancel();speechSynthesis.speak=function(u){if(started&&u&&u.text)speak(u.text)}}catch(e){}}
function visibleText(sel){var els=document.querySelectorAll(sel);for(var i=0;i<els.length;i++){var t=(els[i].innerText||'').trim();if(t&&els[i].offsetParent!==null)return t}return ''}
function question(){return visibleText('#q,#question,.question,#prompt,.prompt,#card .front,.card .front,#word,.word,h2')}
function feedback(){return visibleText('#feedback,.feedback,#result,.result,#msg,.msg,#status,.status')}
function start(){
 if(started)return;started=true;
 speak(INTRO[room]||"Hey y'all, I'm Maya. Let's get started, sugar.");
 setTimeout(function(){var q=question();if(q)speak(q)},6000);
 var seenQ=question(),seenF=feedback();
 new MutationObserver(function(){
  clearTimeout(timer);timer=setTimeout(function(){
   if(document.querySelector('#mayaAudit.open,#mayaRoom.open,#maat.open'))return;
   var f=feedback();if(f&&f!==seenF){seenF=f;if(f.length<200)speak(f);return}
   var q=question();if(q&&q!==seenQ){seenQ=q;speak(q)}
  },450);
 }).observe(document.body,{childList:true,subtree:true,characterData:true});
}
['pointerdown','touchstart','keydown'].forEach(function(ev){document.addEventListener(ev,start,{once:true,passive:true})});
})();
