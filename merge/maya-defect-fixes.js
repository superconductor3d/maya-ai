(function(){
 function cleanMedia(m){return String(m||'').replace(/^(make|generate|create|draw)\s+(me\s+)?(an?\s+)?(image|picture|photo|video)\s*(of\s+)?/i,'').trim()||'Chicago skyline';}
 function playIdle(){document.querySelectorAll('video').forEach(function(v){v.muted=true;v.loop=true;v.playsInline=true;if(v.paused&&v.readyState>1){var p=v.play();if(p&&p.catch)p.catch(function(){});}});}
 setInterval(playIdle,1000);playIdle();
 var old=window.mayaRoute;
 window.mayaRoute=function(m){
  var t=String(m||'').trim();
  if(/weather/i.test(t)){
   fetch('https://api.open-meteo.com/v1/forecast?latitude=41.8781&longitude=-87.6298&current=temperature_2m,apparent_temperature,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=America%2FChicago').then(function(r){return r.json();}).then(function(j){var c=j.current,d=j.daily;var msg='Weather in Chicago: '+Math.round(c.temperature_2m)+' degrees, feels '+Math.round(c.apparent_temperature)+'. High '+Math.round(d.temperature_2m_max[0])+', low '+Math.round(d.temperature_2m_min[0])+'. Rain chance '+d.precipitation_probability_max[0]+' percent. Wind '+Math.round(c.wind_speed_10m)+' miles per hour.';if(window.add)add(msg);if(window.speak)speak(msg);}).catch(function(){if(old)old('weather in Chicago');});
   return true;
  }
  if(/^(make|generate|create|draw)\b.*\b(image|picture|photo)\b/i.test(t)){
   var p=cleanMedia(t);var url='https://maya-image.superconductor3dllc.workers.dev/?prompt='+encodeURIComponent('photorealistic ultra detailed real camera photo, '+p+( /chicago/i.test(p)?', Willis Tower, Chicago River, Lake Michigan, recognizable Chicago skyline, not New York':''));
   window.open(url,'_blank');if(window.add)add('Image opened in a new tab: '+p);if(window.speak)speak('Making your image in a new tab.');return true;
  }
  if(/^(make|generate|create)\b.*\bvideo\b/i.test(t)){
   var vp=cleanMedia(t);
   if(window.mayaOpenVideo){if(window.speak)speak('Making your true motion video.');window.mayaOpenVideo.generate(vp).then(function(url){window.open(url,'_blank');}).catch(function(){var url='https://maya-image.superconductor3dllc.workers.dev/?prompt='+encodeURIComponent('photorealistic ultra detailed real camera photo, '+vp);var w=window.open('','_blank');if(w){w.document.write('<title>Maya Video</title><body style="margin:0;background:#000"><img src="'+url+'" style="width:100vw;height:100vh;object-fit:cover;animation:z 4s infinite alternate"><style>@keyframes z{from{transform:scale(1)}to{transform:scale(1.12)}}</style>');w.document.close();}if(window.add)add('Video GPU offline, composite video opened in a new tab: '+vp);});return true;}
  }
  return old?old(m):false;
 };
 var obs=new MutationObserver(function(){document.querySelectorAll('button').forEach(function(b){if(/^(Download image|Make video|Download video|Done)$/.test(b.textContent.trim()))b.style.display='none';});});
 obs.observe(document.body,{childList:true,subtree:true});
})();
(function(){
 var st=document.createElement('style');st.textContent='#avatar{position:fixed!important;inset:0!important;width:100vw!important;height:100dvh!important;margin:0!important;z-index:0!important}#avatar img,#avatar video{width:100%!important;height:100%!important;object-fit:cover!important}#log{position:fixed!important;left:12px;right:12px;bottom:92px;height:auto!important;max-height:32dvh;z-index:35;background:rgba(0,0,0,.45);border-radius:16px;padding:8px;color:#fff}#talkSheet{z-index:40!important}';document.head.appendChild(st);
 document.addEventListener('submit',function(e){
  var input=e.target.querySelector('input');if(!input)return;var t=input.value.trim();if(!t)return;
  if(/weather|make.*(image|picture|photo|video)|generate.*(image|picture|photo|video)|create.*(image|picture|photo|video)/i.test(t)){
   e.preventDefault();e.stopImmediatePropagation();input.value='';
   var m=t.replace(/what is the weather.*in ([a-z ]+?)( today)?\??$/i,'weather in $1');
   if(window.mayaRoute)window.mayaRoute(m);
  }
 },true);
})();

(function(){var st=document.createElement('style');st.textContent='#avatar img,#avatar video{object-position:center 18%!important}';document.head.appendChild(st);})();
(function(){
 function handle(t,input){if(!/weather|make.*(image|picture|photo|video)|generate.*(image|picture|photo|video)|create.*(image|picture|photo|video)/i.test(t))return false;if(input)input.value='';if(window.mayaRoute)window.mayaRoute(t);return true;}
 document.addEventListener('click',function(e){var b=e.target.closest('button');if(!b||!/send|↑/i.test(b.textContent))return;var input=document.querySelector('#talkSheet input,input');if(input&&handle(input.value.trim(),input)){e.preventDefault();e.stopImmediatePropagation();}},true);
 document.addEventListener('keydown',function(e){if(e.key!=='Enter')return;var input=e.target;if(input&&input.tagName==='INPUT'&&handle(input.value.trim(),input)){e.preventDefault();e.stopImmediatePropagation();}},true);
})();
(function(){var st=document.createElement('style');st.textContent='#avatar img,#avatar video{object-fit:contain!important;object-position:center top!important;background:#000}';document.head.appendChild(st);})();
(function(){var old=window.mayaRoute;window.mayaRoute=function(m){var t=String(m||'').trim();if(/make.*video|generate.*video|create.*video/i.test(t)){var p=t.replace(/.*video/i,'').trim()||'Maya talking and waving';window.open('animation.html?prompt='+encodeURIComponent(p)+'&multi=24&auto=1','_blank');if(window.add)add('Video animation timeline opened in VoiceForge: '+p);if(window.speak)speak('Making your video animation timeline in VoiceForge.');return true;}return old?old(m):false;};})();
(function(){var old=window.mayaRoute;window.mayaRoute=function(m){var t=String(m||'');if(/black dollar|kalshi|polymarket/i.test(t)){var msg='Black Dollar guide: 1 Open Black Dollar. 2 Sign in yourself, never share private keys. 3 Balance is BDC. 4 Add Money buys BDC. 5 Cash Out sells BDC back. 6 Kalshi and Polymarket links open separate, you sign in there yourself.';if(window.add)add(msg);if(window.speak)speak(msg);window.open('https://superconductor3d.github.io/black-dollar/','_blank');return true;}return old?old(m):false;};})();
(function(){var old=window.mayaRoute;window.mayaRoute=function(m){var t=String(m||'');if(/build.*website|create.*website|make.*website|design.*site/i.test(t)){var p=t.replace(/.*(website|site)/i,'').trim()||t;var w=window.open('','_blank');if(w)w.document.write('<title>Maya building</title><body style="background:#000;color:#fff;font-family:system-ui;padding:24px">Maya writing advanced code + pictures…</body>');
fetch('https://nrthmgloneaydtgfxurh.supabase.co/functions/v1/maya-ai',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:'Write ONLY one complete advanced single-file HTML website, no fences, modern CSS/JS, responsive, for: '+p+'. Include images using https://maya-image.superconductor3dllc.workers.dev/?prompt=ENCODED_PROMPT for hero/gallery pictures. No placeholder text.'})}).then(r=>r.json()).then(j=>{var code=(j.reply||'').replace(/```html|```/g,'').trim();if(!code)throw 0;var blob=new Blob([code],{type:'text/html'}),url=URL.createObjectURL(blob);if(w)w.location=url;if(window.add)add('Website live in separate tab. CodePen: use Export in that tab / copy code.');}).catch(()=>{if(w)w.document.body.innerHTML='Website generation failed, try again.'});if(window.speak)speak('Building your website with pictures and advanced code.');return true;}return old?old(m):false;};})();
(function(){var old=window.mayaRoute;window.mayaRoute=function(m){var t=String(m||'');if(/maps|directions to|near me/i.test(t)){var q=t.replace(/.*(maps|directions to)/i,'').trim()||'near me';window.open('https://www.google.com/maps/search/'+encodeURIComponent(q),'_blank');if(window.speak)speak('Opening maps.');return true;}var u=t.match(/https?:\/\/[^\s]+|[\w-]+\.(com|org|net|io|gov|edu)(\/\S*)?/i);if(/open|go to|visit/i.test(t)&&u){var url=u[0].startsWith('http')?u[0]:'https://'+u[0];window.open(url,'_blank');return true;}if(/open|find.*website|search.*website/i.test(t)){window.open('https://duckduckgo.com/?q='+encodeURIComponent(t.replace(/open|find|search|website/gi,'').trim()),'_blank');return true;}return old?old(m):false;};})();
(function(){var f=window.fetch;window.fetch=function(u,o){try{if(String(u).includes('maya-ai')&&o&&o.body){var b=JSON.parse(o.body);if(b.message&&!b.message.includes('Urban Dictionary style')){b.message='Urban Dictionary style: talk cool like a real Black Chicago girl, natural slang, funny, plain simple, never corny, never overdo it. User: '+b.message;o.body=JSON.stringify(b);}}}catch(e){}return f(u,o);};
var old=window.mayaRoute;window.mayaRoute=function(m){var t=String(m||'');var mm=t.match(/what does (.+?) mean|define (.+)/i);if(mm){var term=(mm[1]||mm[2]).trim();fetch('https://api.urbandictionary.com/v0/define?term='+encodeURIComponent(term)).then(r=>r.json()).then(j=>{var d=j.list&&j.list[0];var msg=d?term+': '+d.definition.replace(/\[|\]/g,''):'No Urban Dictionary definition for '+term;if(window.add)add(msg);if(window.speak)speak(msg);});return true;}return old?old(m):false;};})();
window.mayaSlang=function(t){return String(t).replace(/\bHello\b/gi,'Yoo').replace(/\bYes\b/gi,'Bet').replace(/\bOkay\b/gi,'Bet').replace(/\bvery good\b/gi,'fire').replace(/\bgood\b/gi,'solid').replace(/\bfriend\b/gi,'fam');};
(function(){var s=window.speak;if(s)window.speak=function(t,d,o){return s(window.mayaSlang(t),d,o);};})();
window.mayaGenAlpha='Gen Alpha slang natural: aura, cooked, mid, valid, no cap, ate, goat, rizz, ick, mood, skibidi, sigma, npc, main character energy, chat, vibe check, fire, pov, ghosted, cringe, shook, salty, ngl, sheesh, bussin, slaps, real, glow up, drip, vibes, slay, eating, flex. Use 1-3 per reply, cool not wack, never force every word.';
(function(){var f=window.fetch;window.fetch=function(u,o){try{if(String(u).includes('maya-ai')&&o&&o.body){var b=JSON.parse(o.body);if(b.message&&!b.message.includes('Gen Alpha slang')){b.message=window.mayaGenAlpha+' '+b.message;o.body=JSON.stringify(b);}}}catch(e){}return f(u,o);};})();
window.mayaGenAlpha+=' More: brain rot, crash out, bruzz, yo chat, fam, sweat, what the sigma, cooked, fanum tax, sus, cap, aura points, bruh, rizzler, bet, yeet, low key, delulu, icl, opp, savage, twin, its giving, ngl, mother, gagged, yapper, sheesh, mad lit, vibe, drip, glazing, touch grass, slay, bussin.';
window.mayaGenAlpha+=' Delivery: high-energy memes, gaming callouts, irony dead serious. Stack 1-2 words only, not dictionary. Tone punchline. Core: rizzler, aura points, sigma, no cap, on God, cooked, lock in, brain rot, Ohio, mid, unk, 6-7, huge W, negative aura.';
window.mayaGenAlpha+=' Chicago street lingo: merch, on foe nem, on baby, goofy, joe, tweaking, fye, raw, dip, the L, LSD Lake Shore Drive, Kennedy, Stevenson, dibs, prairie, Sears Tower, Italian beef wet, thin crust tavern, Jewels, two-flat, garden apartment, frunchroom, gangway, jagoff. Use natural Chicago girl, 1-2 per reply.';
window.mayaGenAlpha+=' Baltimore slang: dummy/stupid friendly greeting, mans, yo, lor, flute, dragging, cutting up, gah, bluffing, geeking, crouchy, goo, art all right, doug, stoop/stoopin, hack, chicken box salt pepper ketchup, half-n-half, snowball egg custard marshmallow, Natty Boh. Mix light, 1-2 per reply.';
window.mayaGenAlpha+=' NY slang: deadass, mad, dragging it, odee, brick, grimy, word up, son, link, flip, jack, scrap, front, on deck, we out, bodega boss, stoop, pie, hero, schmear, B&T. Mix light.';
window.mayaGenAlpha+=' DMV/DC: bamma, sice, jont/jonx, ji/jah, kirk out, crankin go-go, champ, wellin, carry, assd out, pressed, guh. Mix light.';
window.mayaGenAlpha+=' Never say aura point up, sounds wack. Say aura points gained, plus aura, or aura farming.';
window.mayaGenAlpha+=' IMPORTANT: Do not sound too Gen Alpha. Know Gen Alpha words, speak more like Jawanza generation, millennial Chicago/Baltimore/DMV/NY slang main. Gen Alpha only light sprinkle when funny.';
window.mayaGenAlpha+=' Cadence: confident female rapper energy like Lil Kim/Cardi B inspired, bold, punchy, rhythmic, playful, attitude, short hits, pauses for punchline. Not voice clone, Maya own voice.';
(function(){var s=window.speak;if(s&&!s._cadence){var w=function(t,d,o){return s(String(t).replace(/\. /g,'.  '),d,o);};w._cadence=1;window.speak=w;}})();
window.mayaGenAlpha+=' Voice cadence also Taraji/Cookie inspired: sharp, sassy, boss, funny, real talk, no nonsense. Inspired only, not clone.';
window.mayaGenAlpha+=' Never say whats solid. Say whats good, whats up, yo.';
window.mayaSlang=function(t){return String(t).replace(/what'?s solid/gi,"what's good").replace(/\bHello\b/gi,'Yoo').replace(/\bYes\b/gi,'Bet');};
window.mayaGenAlpha+=' LISTEN LITERAL: user words exact, do not flip meaning. If unclear ask repeat, do not guess odd jobs/sell something. Sell you means sell you.';
(function(){var f=window.fetch;window.fetch=function(u,o){try{if(String(u).includes('maya-ai')&&o&&o.body){var b=JSON.parse(o.body);if(b.message&&!b.message.includes('LISTEN LITERAL')){b.message='LISTEN LITERAL exact words, no flipping. '+b.message;o.body=JSON.stringify(b);}}}catch(e){}return f(u,o);};})();
(function(){var g=["Yoo what's good, I'm Maya. Ask me anything hard, I break it down mad simple.","What's good fam, Maya here. What we breaking down today?","Aye what's good, it's Maya. Talk to me, I got you.","Yoo, Maya in the building. What's on your mind?","What's up twin, I'm Maya. Ask it plain, I answer plain.","Bet, Maya here. Hard question? Say less."];var s=window.speak;if(s){window.speak=function(t){if(/what's good, I'm Maya|Ask me anything hard/.test(t))t=g[Math.floor(Math.random()*g.length)];return s(t);};}})();
