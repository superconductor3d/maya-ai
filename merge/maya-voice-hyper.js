/* Combined voice + Hyper3D: every voice route drives face bridge/lip sync. */
window.mayaVoiceHyper=(function(){
 var timer=null;
 function start(text){
  stop();
  if(window.mayaAnim)window.mayaAnim('talking');
  var words=String(text||'').split(/\s+/),i=0;
  timer=setInterval(function(){
   var w=words[i++%Math.max(words.length,1)]||'';
   var open=/[aeiou]/i.test(w)?0.75:0.35;
   if(window.mayaFaceBridge){
    window.mayaFaceBridge.jaw=(window.mayaFaceBridge.jaw||0)*0.45+open*0.55;
    window.mayaFaceBridge.talking=true;
    window.mayaFaceBridge.viseme=/[oouw]/i.test(w)?3:/[eiy]/i.test(w)?4:/[bmp]/i.test(w)?1:2;
   }
   if(window.mayaLipSync&&window.mayaLipSync.setViseme)
    window.mayaLipSync.setViseme(window.mayaFaceBridge?window.mayaFaceBridge.viseme:2,open);
  },90);
 }
 function stop(){
  if(timer)clearInterval(timer);timer=null;
  if(window.mayaFaceBridge){window.mayaFaceBridge.jaw=0;window.mayaFaceBridge.talking=false;window.mayaFaceBridge.viseme=0;}
  if(window.mayaAnim)window.mayaAnim('thinking');
 }
 var combined=window.speak;
 window.speak=function(text){
  start(text);
  var est=Math.max(1600,String(text||'').length*62);
  setTimeout(stop,est);
  if(combined)combined(text);
 };
 return{start:start,stop:stop};
})();
