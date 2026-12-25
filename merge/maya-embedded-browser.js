/* Embedded browser in Maya system: DuckDuckGo/Tor-style private search built in. */
window.mayaEmbeddedBrowser=(function(){
 function open(query){
  var q=query||'Maya AI';
  var id='mayaEmbeddedBrowser';
  var old=document.getElementById(id);if(old)old.remove();
  var card=document.createElement('div');card.id=id;
  card.style.cssText='position:fixed;top:0;left:0;right:0;bottom:0;width:100vw;height:100dvh;z-index:9999;padding:12px;background:#000;overflow:auto;box-sizing:border-box';
  card.innerHTML='<div style="font-weight:900;margin-bottom:8px">🌐 Maya Browser</div>'+
   '<div style="display:flex;gap:8px;margin-bottom:8px">'+
   '<input id="mayaBrowserQ" value="'+q.replace(/"/g,'')+'" style="flex:1;background:#000;color:#fff;border:1px solid #333;border-radius:999px;padding:11px 14px">'+
   '<button id="mayaBrowserGo" style="background:#0a84ff;color:#fff;border:0;border-radius:999px;padding:11px 18px;font-weight:900">Go</button></div>'+
   '<iframe id="mayaBrowserFrame" sandbox="allow-scripts allow-same-origin allow-forms allow-popups" '+
   'style="width:100%;height:calc(100dvh - 170px);border:0;border-radius:14px;background:#fff" '+
   'src="https://superconductor3d.github.io/maya-ai/?mirror=1"></iframe>'+
   '<div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">'+
   '<a target="_blank" href="https://duck.ai/" style="color:#0a84ff;font-weight:800">DuckDuckGo AI</a>'+
   '<a target="_blank" href="https://www.torproject.org/download/" style="color:#b388ff;font-weight:800">Tor Browser host</a></div>';
  document.body.appendChild(card);
  [].slice.call(document.body.children).forEach(function(el){
   if(el!==card&&el.id!=='talkSheet')el.style.display='none';});
  document.getElementById('mayaBrowserGo').onclick=function(){
   var v=document.getElementById('mayaBrowserQ').value.trim();
   var url=/^https?:\/\//i.test(v)?v:'https://html.duckduckgo.com/html/?q='+encodeURIComponent(v);
   document.getElementById('mayaBrowserFrame').src=url;};
  card.scrollIntoView({behavior:'smooth',block:'nearest'});
 }
 var oldRoute=window.mayaRoute;
 window.mayaRoute=function(m){
  if(m&&/open browser|show browser|browser|search the web|look up/i.test(m)&&!/duckduckgo ai/i.test(m)){
   open(m.replace(/.*(browser|look up|search the web)\s*(for|to)?/i,'').trim()||'Maya AI');return true;}
  return oldRoute?oldRoute(m):false;
 };
 if(location.search.indexOf('mirror=1')===-1){open('Maya AI');document.body.style.overflow='hidden';}
 return{open:open};
})();
