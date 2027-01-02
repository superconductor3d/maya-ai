/* Maya fix 2027-01-02: talking scale, faster natural speech, teaching routes. */
(function(){
'use strict';
var RATE=1.22,PLAYBACK=1.08;
var css='#mayaTalking{object-fit:contain!important;object-position:center top!important;transform:scale(.82)!important;transform-origin:center top!important;-webkit-mask-image:radial-gradient(ellipse 74% 78% at 50% 42%,#000 64%,transparent 99%)!important;mask-image:radial-gradient(ellipse 74% 78% at 50% 42%,#000 64%,transparent 99%)!important}'
+'#mayaTeach{position:absolute;top:85.7%;left:3%;right:3%;z-index:30;display:flex;justify-content:center;gap:5px;flex-wrap:wrap}'
+'#mayaTeach a{font:600 11px/1 system-ui,sans-serif;color:#d8ccff;text-decoration:none;padding:6px 9px;border:1px solid rgba(167,139,250,.45);border-radius:999px;background:rgba(20,12,45,.72);backdrop-filter:blur(8px)}'
+'#mayaTeach a:active{background:rgba(124,58,237,.55)}';
var st=document.createElement('style');st.id='mayaFix20270102';st.textContent=css;document.head.appendChild(st);
function patchSpeech(w){
 try{
  if(!w||w.__mayaRatePatched)return;w.__mayaRatePatched=true;
  var ss=w.speechSynthesis;
  if(ss&&ss.speak){var orig=ss.speak.bind(ss);ss.speak=function(u){try{if(u&&(!u.rate||u.rate<RATE))u.rate=RATE;}catch(e){}return orig(u);};}
  w.document.addEventListener('play',function(ev){var t=ev.target;if(t&&t.tagName==='AUDIO'){try{t.playbackRate=PLAYBACK;t.preservesPitch=true;}catch(e){}}},true);
 }catch(e){}
}
patchSpeech(window);
function hookFrame(){var f=document.querySelector('#frame iframe');if(!f)return;var go=function(){try{patchSpeech(f.contentWindow);}catch(e){}};f.addEventListener('load',go);go();setInterval(go,2000);}
var ROUTES=[['flashcards','flashcards.html'],['flash cards','flashcards.html'],['battle','battle.html'],['lesson','lesson.html'],['quiz','game.html'],['game','game.html']];
function teachRoute(text){
 var t=' '+String(text||'').toLowerCase().trim()+' ';
 for(var i=0;i<ROUTES.length;i++){
  var kw=ROUTES[i][0];
  if(t.indexOf(kw)<0)continue;
  if(!/(make|create|give|start|play|teach|learn|study|practice|open|show|want|quiz|battle|lesson|flash)/.test(t))continue;
  var topic=String(text).replace(new RegExp('^.*?(?:'+kw.replace(' ','\\s*')+')\\b','i'),'').replace(/^\s*(?:about|for|on|in|to learn|me|please|:|-)\s*/i,'').replace(/^(?:make|create|give me|start|play|open|show me)\s+(?:a|an|the)?\s*/i,'').trim();
  if(!topic||topic.length>80)topic='Spanish';
  var mode=kw==='quiz'?'&mode=quiz':'';
  return ROUTES[i][1]+'?topic='+encodeURIComponent(topic)+mode;
 }
 return null;
}
window.mayaTeachRoute=teachRoute;
window.mayaVoiceTest=function(){
 var u=new SpeechSynthesisUtterance('Hey yall, it is Maya. This is my natural, faster Southern voice, ready to teach you something fun today.');
 u.rate=RATE;u.pitch=1.02;u.lang='en-US';
 var vs=speechSynthesis.getVoices().filter(function(v){return /^en[-_]/i.test(v.lang)&&/(female|zira|samantha|aria|jenny|joanna|salli|kimberly)/i.test(v.name);});
 if(vs[0])u.voice=vs[0];
 speechSynthesis.cancel();speechSynthesis.speak(u);return RATE;
};
function init(){
 hookFrame();
 if(!document.getElementById('mayaTeach')){
  var nav=document.createElement('nav');nav.id='mayaTeach';nav.setAttribute('aria-label','Teaching');
  [['Game','game.html?topic=Spanish'],['Quiz','game.html?topic=Spanish&mode=quiz'],['Flashcards','flashcards.html?topic=Spanish'],['Battle','battle.html?topic=Spanish'],['Lesson','lesson.html?topic=Spanish']].forEach(function(x){var a=document.createElement('a');a.textContent=x[0];a.href=x[1];nav.appendChild(a);});
  (document.querySelector('.phone')||document.body).appendChild(nav);
 }
 var form=document.getElementById('ask'),q=document.getElementById('q');
 if(form&&q&&!form.__mayaTeach){
  form.__mayaTeach=true;
  form.addEventListener('submit',function(ev){
   var url=teachRoute(q.value);
   if(url){ev.preventDefault();ev.stopImmediatePropagation();location.href=url;}
  },true);
 }
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
