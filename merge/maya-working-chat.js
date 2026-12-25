/* Working chat: composer visible, touchable, intro on first tap. */
(function(){
 var css=document.createElement('style');
 css.textContent='#talkSheet{display:block!important;position:fixed;left:0;right:0;bottom:0;z-index:99999;padding:12px;background:rgba(0,0,0,.92)}'+
 '#f{display:flex;gap:8px;max-width:760px;margin:auto}'+
 '#q{flex:1;min-width:0;border-radius:999px;padding:15px 18px;font-size:17px}'+
 'canvas,video,img{pointer-events:none!important}';
 document.head.appendChild(css);
 document.addEventListener('pointerdown',function(){
  if(window.speak&&!window.__mayaIntroDone){window.__mayaIntroDone=true;speak('Hi, I am Maya. Ask me anything.');}
 },{once:true});
})();
