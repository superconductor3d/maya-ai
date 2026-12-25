/* Game loading screen: download everything first, then intro + chat. */
window.mayaLoading=(function(){
 var isMirror=location.search.indexOf('mirror=1')>-1;
 if(!isMirror)return{done:true};
 var overlay=document.createElement('div');
 overlay.id='mayaLoading';
 overlay.style.cssText='position:fixed;inset:0;z-index:100000;background:#000;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;font-family:-apple-system,system-ui';
 overlay.innerHTML='<div style="font-size:34px;font-weight:900">Maya</div>'+
  '<div style="width:72%;height:10px;background:#222;border-radius:999px;overflow:hidden"><div id="mayaLoadBar" style="height:100%;width:5%;background:#0a84ff;border-radius:999px;transition:width .3s"></div></div>'+
  '<div id="mayaLoadText" style="color:#aaa">Downloading Maya…</div>';
 document.body.appendChild(overlay);
 var assets=['avatar.webp','voice/eleven-intro.mp3','voice/greeting.mp3','anim/idle.mp4','anim/talking.mp4','anim/listening.mp4'];
 var loaded=0;
 function tick(){
  loaded++;
  var pct=Math.round(loaded/assets.length*100);
  var bar=document.getElementById('mayaLoadBar');
  var text=document.getElementById('mayaLoadText');
  if(bar)bar.style.width=pct+'%';
  if(text)text.textContent='Downloading Maya… '+pct+'%';
  if(loaded>=assets.length)finish();
 }
 var finished=false;
 function finish(){
  if(finished)return;finished=true;
  var bar=document.getElementById('mayaLoadBar');if(bar)bar.style.width='100%';
  overlay.style.pointerEvents='none';
  setTimeout(function(){
   overlay.style.transition='opacity .5s';overlay.style.opacity='0';
   setTimeout(function(){overlay.remove();
    var sheet=document.getElementById('talkSheet');
    if(sheet)sheet.style.display='block';
    document.addEventListener('pointerdown',function introTap(){document.removeEventListener('pointerdown',introTap);if(window.speak)speak('Hi, I am Maya. Ask me anything.');},{once:true});
   },520);
  },350);
 }
 assets.forEach(function(src){
  fetch(src).then(function(r){return r.blob();}).then(tick).catch(tick);
 });
 setTimeout(function(){if(document.getElementById('mayaLoading')){loaded=assets.length;finish();}},2500);
 return{overlay:overlay};
})();
