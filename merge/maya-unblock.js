
/* Maya unblocker: legit multi-route fallbacks, no bot-check bypass.
   Brain: maya-ai -> Gemini -> DuckDuckGo Instant Answer + Wikipedia.
   Browser: embed -> DuckDuckGo search card + open full.
   Voice: ElevenLabs only, silent fail, words stay on screen. */
window.mayaUnblock=(function(){
 function ddg(q){
  return fetch('https://api.duckduckgo.com/?q='+encodeURIComponent(q)+'&format=json&no_html=1&skip_disambig=1')
  .then(function(r){return r.json();}).then(function(j){
   var parts=[];
   if(j.AbstractText)parts.push(j.AbstractText);
   if(j.Answer)parts.push(j.Answer);
   (j.RelatedTopics||[]).slice(0,5).forEach(function(t){if(t.Text)parts.push(t.Text);});
   return parts.join('\n');
  }).catch(function(){return '';});
 }
 function wiki(q){
  return fetch('https://en.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&exsentences=5&titles='+encodeURIComponent(q)+'&format=json&origin=*')
  .then(function(r){return r.json();}).then(function(j){
   var pages=j.query&&j.query.pages;if(!pages)return '';
   var first=Object.values(pages)[0];return (first&&first.extract)||'';
  }).catch(function(){return '';});
 }
 function brain(message){
  return fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:message})})
  .then(function(r){return r.json();}).then(function(j){if(j&&j.reply)return j.reply;throw new Error('empty');})
  .catch(function(){
   return fetch('https://nrthmgloneaydtgfxurh.supabase.co/functions/v1/maya-gemini',
    {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:message})})
   .then(function(r){return r.json();}).then(function(j){
    if(j&&j.reply&&!/busy|error|503/i.test(j.reply))return j.reply;throw new Error('gemini busy');});
  })
  .catch(function(){return Promise.all([ddg(message),wiki(message)]).then(function(x){
   var facts=(x[0]+'\n'+x[1]).trim();
   return facts?('Here is what I found:\n'+facts):'I could not reach my brain routes right now. Try again in a minute.';
  });});
 }
 /* DuckDuckGo AI + search in her mini browser, ask anything */
 function duckAI(q){
  var url='https://duck.ai/?q='+encodeURIComponent(q||'');
  if(window.mayaMiniBrowser)window.mayaMiniBrowser('🦆 DuckDuckGo AI',
   '<div style="padding:14px;line-height:1.5">DuckDuckGo AI opens full screen so it is not blocked in the small window.<br><br>'+
   '<a href="'+url+'" target="_blank" style="background:#0a84ff;color:#fff;border-radius:999px;padding:12px 20px;font-weight:800;text-decoration:none;display:inline-block">Open DuckDuckGo AI</a> '+
   '<a href="https://duckduckgo.com/?q='+encodeURIComponent(q||'')+'" target="_blank" style="background:#1c1c1c;color:#fff;border:1px solid #333;border-radius:999px;padding:12px 20px;font-weight:800;text-decoration:none;display:inline-block">DuckDuckGo Search</a></div>');
  ddg(q).then(function(facts){if(facts)add(facts);});
 }
 var oldRoute=window.mayaRoute;
 window.mayaRoute=function(m){
  if(m&&/(read|speak|say).*(out ?loud|aloud|anything)|read aloud|speak anything/i.test(m)){
   var bubbles=[].slice.call(document.querySelectorAll('#log .row .bubble'));
   var texts=bubbles.map(function(b){return b.textContent.trim();}).filter(function(t){return t.length>120&&!/read.*aloud/i.test(t);});
   var essay=texts.sort(function(a,b){return b.length-a.length;})[0]||'';
   if(!essay){try{essay=(JSON.parse(localStorage.getItem('maya_saved_chat')||'[]')).sort(function(a,b){return b.length-a.length;})[0]||'';}catch(e){}}
   if(essay){add('Reading it out loud now.');speak(essay);}
   else{add('Hi, I am Maya. Ask me anything.');speak('Hi, I am Maya. Ask me anything.');}
   return true;}
  if(m&&/download (maya|her|tor)|maya download/i.test(m)){
   var a=document.createElement('a');a.href='maya-tor-bundle.zip';a.download='maya-tor-bundle.zip';a.click();
   add('Downloading Maya + Tor bundle. Tor host launcher is inside with Maya.');return true;}
  if(m&&/tor browser|get tor|install tor/i.test(m)){
   if(window.mayaMiniBrowser)window.mayaMiniBrowser('🧅 Tor Browser',
    '<div style="padding:14px;line-height:1.6">Official Tor Browser host app. Install it, then open Maya inside Tor for the real Tor network.<br><br>'+
    '<a target="_blank" href="https://www.torproject.org/download/" style="background:#7d4698;color:#fff;border-radius:999px;padding:12px 20px;font-weight:800;text-decoration:none;display:inline-block">Get Tor Browser</a> '+
    '<a target="_blank" href="https://apps.apple.com/us/app/onion-browser/id519296448" style="background:#1c1c1c;color:#fff;border:1px solid #333;border-radius:999px;padding:12px 20px;font-weight:800;text-decoration:none;display:inline-block">Onion Browser iPhone</a><br><br>'+
    'Maya page to open inside Tor:<br><b>superconductor3d.github.io/maya-ai</b></div>');
   return true;}
  if(m&&/duckduckgo ai|duck ai|use duck/i.test(m)){duckAI(m.replace(/.*(duckduckgo ai|duck ai|use duck)\s*(to|for)?/i,''));return true;}
  return oldRoute?oldRoute(m):false;
 };
 /* Browser embed blocker: if iframe stays blank, offer DDG + open full */
 setInterval(function(){
  document.querySelectorAll('iframe').forEach(function(f){
   if(f.__mayaChecked||!f.src)return;f.__mayaChecked=true;
   setTimeout(function(){
    try{if(f.contentWindow&&f.contentWindow.length===0)throw new Error('blank');}
    catch(e){
     var bar=document.createElement('div');bar.style.cssText='padding:10px;display:flex;gap:8px;flex-wrap:wrap';
     bar.innerHTML='<a target="_blank" href="'+f.src+'" style="background:#0a84ff;color:#fff;border-radius:999px;padding:9px 14px;font-weight:800;text-decoration:none">Open full</a>'+
      '<a target="_blank" href="https://duckduckgo.com/?q='+encodeURIComponent(f.src)+'" style="background:#1c1c1c;color:#fff;border:1px solid #333;border-radius:999px;padding:9px 14px;font-weight:800;text-decoration:none">DuckDuckGo</a>';
     if(f.parentNode)f.parentNode.insertBefore(bar,f);
    }
   },3500);
  });
 },2000);
 return{brain:brain,ddg:ddg,wiki:wiki,duckAI:duckAI};
})();
