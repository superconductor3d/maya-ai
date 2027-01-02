/* VOICE LOCK: Maya Southern Coral voice in ALL games Maya makes (game/flashcards/battle/lesson + generated sites).
   Generated sites include: <script src="https://superconductor3d.github.io/maya-ai/maya-voice.js"></script>
   Auto-speaks intro/question/feedback after first tap via the existing maya-voice backend (endpoint unchanged);
   browser synthesis is ONLY a fallback if the backend is unreachable. MAAT conducts around the voice, never replaces it. */
(function(){
if(window.__mayaVoice)return;window.__mayaVoice=1;
var VOICE_ENDPOINT='https://nrthmgloneaydtgfxurh.supabase.co/functions/v1/maya-voice'; /* unchanged Southern Coral endpoint */
window.MAYA_VOICE_ENDPOINT=VOICE_ENDPOINT;
var nativeSpeak=(window.speechSynthesis&&speechSynthesis.speak)?speechSynthesis.speak.bind(speechSynthesis):null;
var room=(location.pathname.split('/').pop()||'').replace('.html','');
var INTRO={
 lesson:"Hey y'all, I'm Maya. Welcome to your lesson, sugar. I'll read things out loud as we go, and you just follow along with me.",
 game:"Hey y'all, I'm Maya. Welcome to the game, honey. I'll call out each question and cheer you on as you play.",
 flashcards:"Hey y'all, I'm Maya. Let's run these flashcards together, darlin'. I'll say each card out loud for you.",
 battle:"Hey y'all, I'm Maya. Welcome to the battle, sugar. I'll call the questions and the score as we go. May the best learner win."};
var started=false,last='',timer=null,queue=[],playing=false,cache={};
function fallback(text,done){ /* synthesis fallback only */
 if(!nativeSpeak){done();return}
 try{var u=new SpeechSynthesisUtterance(text);u.lang='en-US';u.rate=.94;u.pitch=1.08;u.onend=done;u.onerror=done;nativeSpeak(u)}catch(e){done()}
}
function playNext(){
 if(playing||!queue.length)return;var text=queue.shift();playing=true;
 var done=function(){playing=false;playNext()};
 var play=function(url){var a=new Audio(url);a.onended=done;a.onerror=function(){fallback(text,done)};a.play().catch(function(){fallback(text,done)})};
 if(cache[text]){play(cache[text]);return}
 fetch(VOICE_ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:text})})
  .then(function(r){if(!r.ok)throw new Error(r.status);return r.blob()})
  .then(function(b){var url=URL.createObjectURL(b);cache[text]=url;play(url)})
  .catch(function(){fallback(text,done)});
}
function speak(text){
 if(!text)return;text=String(text).replace(/\s+/g,' ').trim();
 if(!text||text===last||text.length>400)return;last=text;
 (text.match(/[^.!?]+[.!?]?/g)||[text]).forEach(function(part){part=part.trim();if(part)queue.push(part)});
 playNext();
}
window.mayaSpeak=speak;window.mayaChunkSpeak=speak;
if(window.speechSynthesis){try{speechSynthesis.cancel();speechSynthesis.speak=function(u){if(started&&u&&u.text)speak(u.text)}}catch(e){}}
function visibleText(sel){var els=document.querySelectorAll(sel);for(var i=0;i<els.length;i++){var t=(els[i].innerText||'').trim();if(t&&els[i].offsetParent!==null)return t}return ''}
function question(){return visibleText('#q,#question,.question,#prompt,.prompt,#card .front,.card .front,#word,.word,[data-maya-speak],h2')}
function feedback(){return visibleText('#feedback,.feedback,#result,.result,#msg,.msg,#status,.status,[data-maya-feedback]')}
function start(){
 if(started)return;started=true;
 speak(INTRO[room]||"Hey y'all, I'm Maya. Welcome in, sugar. I'll talk you through this one.");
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
/* Faster natural cadence 2027-01-02: preserve Southern voice, rate 1.22, backend playback 1.08. */
(function(){try{var p=window.SpeechSynthesisUtterance&&SpeechSynthesisUtterance.prototype;var d=p&&Object.getOwnPropertyDescriptor(p,'rate');if(d&&d.set&&d.get){Object.defineProperty(p,'rate',{get:d.get,set:function(v){d.set.call(this,Math.max(1.22,+v||1.22));},configurable:true});}}catch(e){}document.addEventListener('play',function(ev){var t=ev.target;if(t&&t.tagName==='AUDIO'){try{t.playbackRate=1.08;t.preservesPitch=true;}catch(e){}}},true);window.mayaVoiceRate=1.22;})();
