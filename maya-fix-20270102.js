/* Maya fix 2027-01-02: talking same scale as thinking, faster Southern Coral voice, teaching routes. Design unchanged. */
(function(){
'use strict';
var RATE=1.22,PLAYBACK=1.08;
var VOICE_URL='https://xayvypzqrlrvfubxgnqp.supabase.co/functions/v1/maya-voice';
var css='#mayaTalking{object-fit:contain!important;object-position:center top!important;transform:scale(.82)!important;transform-origin:center top!important;transition:opacity .18s ease!important;will-change:opacity;-webkit-mask-image:radial-gradient(ellipse 74% 78% at 50% 42%,#fff 64%,transparent 99%)!important;mask-image:radial-gradient(ellipse 74% 78% at 50% 42%,#fff 64%,transparent 99%)!important}'
+'#frame{-webkit-mask-image:radial-gradient(ellipse 68% 62% at 50% 44%,#fff 58%,transparent 99%)!important;mask-image:radial-gradient(ellipse 68% 62% at 50% 44%,#fff 58%,transparent 99%)!important}'
+'#mayaTeach{position:absolute;top:85.7%;left:3%;right:3%;z-index:30;display:flex;justify-content:center;gap:5px;flex-wrap:wrap}'
+'#mayaTeach a{font:600 11px/1 system-ui,sans-serif;color:#d8ccff;text-decoration:none;padding:6px 9px;border:1px solid rgba(167,139,250,.45);border-radius:999px;background:rgba(20,12,45,.72)}';
var st=document.createElement('style');st.id='mayaFix20270102';st.textContent=css;document.head.appendChild(st);
var pre=new Image();pre.src='anim/talking.webp';
function patchSpeech(w){try{if(!w||w.__mayaRatePatched)return;w.__mayaRatePatched=true;var ss=w.speechSynthesis;if(ss&&ss.speak){var orig=ss.speak.bind(ss);ss.speak=function(u){try{if(u&&(!u.rate||u.rate<RATE))u.rate=RATE;}catch(e){}return orig(u);};}w.document.addEventListener('play',function(ev){var t=ev.target;if(t&&t.tagName==='AUDIO'){try{t.playbackRate=PLAYBACK;t.preservesPitch=true;}catch(e){}}},true);}catch(e){}}
patchSpeech(window);
function hookFrame(){var f=document.querySelector('#frame iframe');if(!f)return;var go=function(){try{patchSpeech(f.contentWindow);}catch(e){}};f.addEventListener('load',go);go();setInterval(go,2000);}
var ROUTES=[['flashcards','flashcards.html'],['flash cards','flashcards.html'],['battle','battle.html'],['lesson','lesson.html'],['quiz','game.html'],['game','game.html']];
function teachRoute(text){var raw=String(text||'').trim();var t=' '+raw.toLowerCase()+' ';for(var i=0;i<ROUTES.length;i++){var kw=ROUTES[i][0];if(t.indexOf(kw)<0)continue;if(!/(make|create|give|start|play|teach|learn|study|practice|open|show|want|quiz|battle|lesson|flash)/.test(t))continue;var topic=raw.replace(new RegExp('^.*?(?:'+kw.replace(' ','\\s*')+')\\b','i'),'');topic=topic.replace(/^\s*(?:me|about|for|on|in|to learn|please|:|-)\b\s*/i,'').replace(/^\s*(?:me|about|for|on|in|to learn|please|:|-)\b\s*/i,'').trim();if(!topic||topic.length>80)topic='Spanish';return ROUTES[i][1]+'?topic='+encodeURIComponent(topic)+(kw==='quiz'?'&mode=quiz':'');}return null;}
window.mayaTeachRoute=teachRoute;
window.mayaVoiceTest=function(){var text='Hey yall, it is Maya. This is my natural, faster Southern voice, ready to teach you something fun today.';return fetch(VOICE_URL,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:text})}).then(function(r){if(!r.ok)throw new Error('maya-voice '+r.status);return r.blob();}).then(function(b){var a=new Audio(URL.createObjectURL(b));a.playbackRate=PLAYBACK;a.preservesPitch=true;window.__mayaVoiceAudio=a;return a.play().then(function(){return 'maya-voice Coral playback '+PLAYBACK;});});};
function init(){hookFrame();var form=document.getElementById('ask'),q=document.getElementById('q');if(form&&q&&!document.getElementById('mayaTeach')){var nav=document.createElement('nav');nav.id='mayaTeach';nav.setAttribute('aria-label','Teaching');[['Game','game.html?topic=Spanish'],['Quiz','game.html?topic=Spanish&mode=quiz'],['Flashcards','flashcards.html?topic=Spanish'],['Battle','battle.html?topic=Spanish'],['Lesson','lesson.html?topic=Spanish']].forEach(function(x){var a=document.createElement('a');a.textContent=x[0];a.href=x[1];nav.appendChild(a);});(document.querySelector('.phone')||document.body).appendChild(nav);}if(form&&q&&!form.__mayaTeach){form.__mayaTeach=true;form.addEventListener('submit',function(ev){var url=teachRoute(q.value);if(url){ev.preventDefault();ev.stopImmediatePropagation();location.href=url;}},true);}}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
/* Alpha mask (not white), small single-row teaching chips, no flash. */
(function(){var s=document.createElement('style');s.textContent='#mayaTalking{-webkit-mask-image:radial-gradient(ellipse 74% 78% at 50% 42%,rgba(0,0,0,1) 64%,transparent 99%)!important;mask-image:radial-gradient(ellipse 74% 78% at 50% 42%,rgba(0,0,0,1) 64%,transparent 99%)!important}#frame{-webkit-mask-image:radial-gradient(ellipse 68% 62% at 50% 44%,rgba(0,0,0,1) 58%,transparent 99%)!important;mask-image:radial-gradient(ellipse 68% 62% at 50% 44%,rgba(0,0,0,1) 58%,transparent 99%)!important}#mayaTeach{top:86.1%!important;flex-wrap:nowrap!important;gap:3px!important}#mayaTeach a{font-size:10px!important;padding:4px 6px!important;white-space:nowrap}';document.head.appendChild(s);})();
/* Correct maya-voice endpoint (same as maya-voice.js on every page). */
window.MAYA_VOICE_ENDPOINT='https://nrthmgloneaydtgfxurh.supabase.co/functions/v1/maya-voice';
window.mayaVoiceTest=function(){var text='Hey yall, it is Maya. This is my natural, faster Southern voice, ready to teach you something fun today.';if(window.mayaSpeak&&window.__mayaVoice){window.mayaSpeak(text);return Promise.resolve('maya-voice Coral via maya-voice.js playback 1.08');}return fetch(window.MAYA_VOICE_ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:text})}).then(function(r){if(!r.ok)throw new Error('maya-voice '+r.status);return r.blob();}).then(function(b){var a=new Audio(URL.createObjectURL(b));a.playbackRate=1.08;a.preservesPitch=true;window.__mayaVoiceAudio=a;return a.play().then(function(){return 'maya-voice Coral playback 1.08';});});};
window.mayaVoiceTest=function(){var text='Hey yall, it is Maya. This is my natural, faster Southern voice, ready to teach you something fun today.';return fetch(window.MAYA_VOICE_ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:text})}).then(function(r){if(!r.ok)throw new Error('maya-voice '+r.status);return r.blob();}).then(function(b){if(!b||b.size<1000)throw new Error('maya-voice empty audio');var a=new Audio(URL.createObjectURL(b));a.playbackRate=1.08;a.preservesPitch=true;window.__mayaVoiceAudio=a;return a.play().then(function(){return 'maya-voice Coral audio '+b.size+' bytes playback 1.08';});});};
/* No mask flash/black: faded edges via overlay, design unchanged. */
(function(){var s=document.createElement('style');s.textContent='#frame,#mayaTalking{-webkit-mask-image:none!important;mask-image:none!important}#frame{position:relative}#frame:after{content:"";position:absolute;inset:0;z-index:5;pointer-events:none;background:radial-gradient(ellipse 68% 62% at 50% 44%,transparent 58%,rgba(247,243,234,.96) 99%)}';document.head.appendChild(s);})();
/* Sign in: wire outer link/button to existing inner Google sign-in. */
(function(){function wire(){document.querySelectorAll('a,button').forEach(function(el){if(/^sign in$/i.test((el.textContent||'').trim())&&!el.__mayaSignIn){el.__mayaSignIn=true;el.addEventListener('click',function(ev){var f=document.querySelector('#frame iframe');try{var w=f&&f.contentWindow;if(w&&typeof w.mayaGoogleSignIn==='function'){ev.preventDefault();w.mayaGoogleSignIn();}}catch(e){}});}});}if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',wire);else wire();setInterval(wire,2000);})();
/* Talking at 0.6x current scale (.82*.6=.492) to match thinking head/body; rectangular faded edges, no oval mask; remove teaching chips from chat (ask-chat routes unchanged). */
(function(){var css='#mayaTalking{transform:scale(.492)!important;transform-origin:center top!important;border-radius:0!important;clip-path:none!important;-webkit-mask-image:linear-gradient(to right,transparent,#000 12%,#000 88%,transparent),linear-gradient(to bottom,transparent,#000 10%,#000 88%,transparent)!important;-webkit-mask-composite:source-in!important;mask-image:linear-gradient(to right,transparent,#000 12%,#000 88%,transparent),linear-gradient(to bottom,transparent,#000 10%,#000 88%,transparent)!important;mask-composite:intersect!important}'
+'#frame{-webkit-mask-image:none!important;mask-image:none!important}'
+'#frame:after{background:linear-gradient(to bottom,#f7f0df,transparent 14%,transparent 86%,#f3ead8),linear-gradient(to right,#f7f0df,transparent 12%,transparent 88%,#f7f0df)!important}'
+'body.maya-no-teach-chips #mayaTeach{display:none!important}';
var st=document.createElement('style');st.id='maya-talking-scale-fix';st.textContent=css;(document.head||document.documentElement).appendChild(st);
function clean(){var chat=document.querySelector('input[placeholder*="Ask Maya"],textarea[placeholder*="Ask Maya"]');if(!chat)return false;document.body&&document.body.classList.add('maya-no-teach-chips');var n=document.getElementById('mayaTeach');if(n)n.remove();return true;}
var tries=0;var iv=setInterval(function(){tries++;if(clean()||tries>40)clearInterval(iv);},250);clean();})();
/* Reassert after later homepage styles: 0.6x talking, no oval, chips out of chat. */
(function(){function apply(){var css='html body #frame>#mayaTalking{transform:scale(.492)!important;transform-origin:center top!important;border-radius:0!important;clip-path:none!important;-webkit-mask-image:linear-gradient(to right,transparent,#000 12%,#000 88%,transparent),linear-gradient(to bottom,transparent,#000 10%,#000 88%,transparent)!important;-webkit-mask-composite:source-in!important;mask-image:linear-gradient(to right,transparent,#000 12%,#000 88%,transparent),linear-gradient(to bottom,transparent,#000 10%,#000 88%,transparent)!important;mask-composite:intersect!important}'
+'html body #frame{-webkit-mask-image:none!important;mask-image:none!important}'
+'html body #frame:after{background:linear-gradient(to bottom,#f7f0df,transparent 14%,transparent 86%,#f3ead8),linear-gradient(to right,#f7f0df,transparent 12%,transparent 88%,#f7f0df)!important}'
+'html body #mayaTeach{display:none!important}';
var old=document.getElementById('maya-talking-scale-fix-2');if(old)old.remove();var st=document.createElement('style');st.id='maya-talking-scale-fix-2';st.textContent=css;(document.body||document.documentElement).appendChild(st);}
function clean(){if(!document.querySelector('input[placeholder*="Ask Maya"],textarea[placeholder*="Ask Maya"]'))return;var n=document.getElementById('mayaTeach');if(n)n.remove();}
apply();clean();var tries=0;var iv=setInterval(function(){tries++;apply();clean();if(tries>60)clearInterval(iv);},250);
if(window.MutationObserver){var mo=new MutationObserver(function(){clean();});try{mo.observe(document.documentElement,{childList:true,subtree:true});setTimeout(function(){mo.disconnect();},20000);}catch(e){}}})();
/* Chips are a Teaching nav: remove that nav from chat, keep ask-chat routes. */
(function(){function clean(){var s=document.createElement('style');s.textContent='html body nav[aria-label="Teaching"],html body #mayaTeach{display:none!important}';(document.body||document.documentElement).appendChild(s);document.querySelectorAll('nav[aria-label="Teaching"],#mayaTeach').forEach(function(n){n.remove();});}
clean();var t=0;var iv=setInterval(function(){t++;clean();if(t>80)clearInterval(iv);},250);})();
/* Short lively intro: ask any topic/language; Maya builds lesson/game/quiz/flashcards/battle. */
(function(){var INTRO='Hi, I’m Maya! ✨ Ask me any topic or language — I’ll build you a lesson, game, quiz, flashcards, or battle!';
function setIntro(){if(!document.querySelector('input[placeholder*="Ask Maya"],textarea[placeholder*="Ask Maya"]'))return;
var els=document.querySelectorAll('p,div,span,li');for(var i=0;i<els.length;i++){var el=els[i];if(el.children.length===0&&/Hi, I(?:’|'| a)m Maya/.test(el.textContent||'')&&el.textContent!==INTRO){el.textContent=INTRO;return;}}}
setIntro();var t=0;var iv=setInterval(function(){t++;setIntro();if(t>80)clearInterval(iv);},250);})();
/* One short lively intro: online classroom + ask any topic/language builds. */
(function(){var INTRO='Hi, I’m Maya — your online classroom! ✨ Ask any topic or language, and I’ll build your lesson, game, quiz, flashcards, or battle!';
function setIntro(){if(!document.querySelector('input[placeholder*="Ask Maya"],textarea[placeholder*="Ask Maya"]'))return;
var els=document.querySelectorAll('p,div,span,li');for(var i=0;i<els.length;i++){var el=els[i];var tx=el.textContent||'';if(el.children.length===0&&/^Hi, I/.test(tx)&&tx.indexOf('Maya')>-1&&tx!==INTRO){el.textContent=INTRO;return;}}}
setIntro();var t=0;var iv=setInterval(function(){t++;setIntro();if(t>80)clearInterval(iv);},250);})();
/* Intro once, never twice: per-load + per-session guard. */
(function(){if(window.__mayaIntroGuard)return;window.__mayaIntroGuard=true;
var seen=false;try{seen=sessionStorage.getItem('mayaIntroShown')==='1';if(!seen)sessionStorage.setItem('mayaIntroShown','1');}catch(e){}
function guard(){var els=document.querySelectorAll('p,div,span,li');var found=[];
for(var i=0;i<els.length;i++){var el=els[i];var tx=(el.textContent||'').trim();if(el.children.length===0&&/^Hi, I/.test(tx)&&tx.indexOf('Maya')>-1)found.push(el);}
found.forEach(function(el,idx){if(seen||idx>0)el.remove();});}
guard();var t=0;var iv=setInterval(function(){t++;guard();if(t>80)clearInterval(iv);},250);})();
/* Shorter combined intro so it fits the card. */
(function(){var INTRO='Hi, I’m Maya, your online classroom! ✨ Ask any topic/language — lesson, game, quiz, flashcards or battle, I’ll build it!';
function setIntro(){var els=document.querySelectorAll('p,div,span,li');for(var i=0;i<els.length;i++){var el=els[i];var tx=el.textContent||'';if(el.children.length===0&&/^Hi, I/.test(tx)&&tx.indexOf('Maya')>-1&&tx!==INTRO){el.textContent=INTRO;return;}}}
setIntro();var t=0;var iv=setInterval(function(){t++;setIntro();if(t>80)clearInterval(iv);},250);})();
/* Ask-chat builds: any topic/language + lesson/game/quiz/flashcards/battle. */
(function(){if(window.__mayaBuildRoute)return;window.__mayaBuildRoute=true;
var PAGES={lesson:'lesson.html',game:'game.html',quiz:'quiz.html',flashcards:'flashcards.html',flashcard:'flashcards.html',battle:'battle.html'};
function route(){var inp=document.querySelector('input[placeholder*="Ask Maya"],textarea[placeholder*="Ask Maya"]');if(!inp)return false;var text=(inp.value||'').trim();if(!text)return false;
var m=text.toLowerCase().match(/\b(lesson|game|quiz|flashcards?|battle)\b/);if(!m)return false;
var topic=text.replace(/\b(lesson|game|quiz|flashcards?|battle|teach|learn|build|make|create|give|show|me|a|an|the|please|about|on|for)\b/gi,' ').replace(/[^a-zA-ZÀ-ÿ' -]/g,' ').replace(/\s+/g,' ').trim();
if(!topic)return false;topic=topic.replace(/\b\w/g,function(c){return c.toUpperCase();});
location.href=PAGES[m[1]]+'?topic='+encodeURIComponent(topic);return true;}
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('button');if(b&&/send/i.test(b.textContent||b.getAttribute('aria-label')||'')){if(route()){e.preventDefault();e.stopPropagation();}}},true);
document.addEventListener('keydown',function(e){if(e.key==='Enter'&&e.target.matches&&e.target.matches('input[placeholder*="Ask Maya"],textarea[placeholder*="Ask Maya"]')){if(route()){e.preventDefault();e.stopPropagation();}}},true);})();
/* Send arrow also triggers ask-chat builds. */
(function(){var PAGES={lesson:'lesson.html',game:'game.html',quiz:'quiz.html',flashcards:'flashcards.html',flashcard:'flashcards.html',battle:'battle.html'};
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('button');if(!b)return;var label=(b.textContent||'')+' '+(b.getAttribute('aria-label')||'');if(label.indexOf('➤')<0&&!/send/i.test(label))return;
var inp=document.querySelector('input[placeholder*="Ask Maya"],textarea[placeholder*="Ask Maya"]');if(!inp)return;var text=(inp.value||'').trim();var m=text.toLowerCase().match(/\b(lesson|game|quiz|flashcards?|battle)\b/);if(!m)return;
var topic=text.replace(/\b(lesson|game|quiz|flashcards?|battle|teach|learn|build|make|create|give|show|me|a|an|the|please|about|on|for)\b/gi,' ').replace(/[^a-zA-ZÀ-ÿ' -]/g,' ').replace(/\s+/g,' ').trim();if(!topic)return;
topic=topic.replace(/\b\w/g,function(c){return c.toUpperCase();});e.preventDefault();e.stopPropagation();location.href=PAGES[m[1]]+'?topic='+encodeURIComponent(topic);},true);})();
