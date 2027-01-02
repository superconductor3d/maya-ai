/* Maya auto-voice: in every classroom room Maya speaks the intro, each new question and feedback automatically after the first tap (browser autoplay rule). Warm Southern female tone via speech synthesis. No button needed. */
(function(){
if(window.__mayaVoice)return;window.__mayaVoice=1;
var room=(location.pathname.split('/').pop()||'').replace('.html','');
var INTRO={
 lesson:"Hey y'all, I'm Maya. Welcome to your lesson, sugar. I'll read things out loud as we go, and you just follow along with me.",
 game:"Hey y'all, I'm Maya. Welcome to the game, honey. I'll call out each question and cheer you on as you play.",
 flashcards:"Hey y'all, I'm Maya. Let's run these flashcards together, darlin'. I'll say each card out loud for you.",
 battle:"Hey y'all, I'm Maya. Welcome to the battle, sugar. I'll call the questions and the score as we go. May the best learner win."};
var started=false,last='',timer=null;
function voice(){var vs=speechSynthesis.getVoices()||[];var pref=[/zira/i,/samantha/i,/jenny/i,/aria/i,/female/i,/google us english/i,/microsoft.*english.*united states/i];for(var i=0;i<pref.length;i++){var v=vs.find(function(x){return pref[i].test(x.name)&&/^en[-_]US/i.test(x.lang)});if(v)return v}return vs.find(function(x){return /^en[-_]US/i.test(x.lang)})||vs[0]}
function speak(text){
 if(!started||!text)return;text=String(text).replace(/\s+/g,' ').trim();
 if(!text||text===last||text.length>260)return;last=text;
 try{var u=new SpeechSynthesisUtterance(text);u.lang='en-US';var v=voice();if(v)u.voice=v;u.rate=.92;u.pitch=1.08;speechSynthesis.speak(u)}catch(e){}
}
window.mayaSpeak=speak;
function visibleText(sel){var els=document.querySelectorAll(sel);for(var i=0;i<els.length;i++){var t=(els[i].innerText||'').trim();if(t&&els[i].offsetParent!==null)return t}return ''}
function question(){return visibleText('#q,#question,.question,#prompt,.prompt,#card .front,.card .front,#word,.word,h2')}
function feedback(){return visibleText('#feedback,.feedback,#result,.result,#msg,.msg,#status,.status')}
function start(){
 if(started)return;started=true;
 try{speechSynthesis.getVoices()}catch(e){}
 speak(INTRO[room]||"Hey y'all, I'm Maya. Let's get started, sugar.");
 setTimeout(function(){var q=question();if(q)speak(q)},3500);
 var seenQ=question(),seenF=feedback();
 new MutationObserver(function(){
  clearTimeout(timer);timer=setTimeout(function(){
   if(document.querySelector('#mayaAudit.open'))return;
   var f=feedback();if(f&&f!==seenF){seenF=f;if(f.length<200)speak(f);return}
   var q=question();if(q&&q!==seenQ){seenQ=q;speak(q)}
  },450);
 }).observe(document.body,{childList:true,subtree:true,characterData:true});
}
['pointerdown','touchstart','keydown'].forEach(function(ev){document.addEventListener(ev,start,{once:true,passive:true})});
if(window.speechSynthesis)speechSynthesis.onvoiceschanged=function(){voice()};
})();
