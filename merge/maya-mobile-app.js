/* Mobile app format, no buttons: avatar scene + chat + composer only. */
(function(){
 var css=document.createElement('style');
 css.textContent=
 'body{margin:0;background:#000;font-family:-apple-system,system-ui,sans-serif;overflow:hidden}'+
 '#talkBtn{display:none!important}'+
 '#talkSheet{display:block!important;position:fixed;left:0;right:0;bottom:0;z-index:99999;background:rgba(10,10,10,.96);pointer-events:auto;backdrop-filter:blur(18px);border-top:1px solid #222;border-radius:24px 24px 0 0;padding:12px 12px calc(12px + env(safe-area-inset-bottom))}'+
 '#f{display:flex;gap:8px;align-items:center;max-width:760px;margin:auto}'+
 '#q{flex:1;min-width:0;background:#1c1c1e;color:#fff;border:0;border-radius:999px;padding:15px 18px;font-size:17px;outline:none}'+
 '#log{scrollbar-width:none}'+
 '.bubble{border-radius:22px!important}'+'canvas,video,img{pointer-events:none!important}'+'#talkSheet,#f,#q,#mic,#mayaUploadBtn{pointer-events:auto!important;touch-action:manipulation}';
 document.head.appendChild(css);
 function openComposer(){
  var sheet=document.getElementById('talkSheet');
  if(sheet)sheet.style.display='block';
 }
 openComposer();setTimeout(openComposer,800);setTimeout(openComposer,2500);document.addEventListener('click',function(){openComposer();},true);
})();
