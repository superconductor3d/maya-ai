/* All sound through browser: outer page forwards speech into browser frame. */
window.mayaBrowserSound=(function(){
 var isMirror=location.search.indexOf('mirror=1')>-1;
 if(isMirror){
  window.addEventListener('message',function(e){
   if(e.data&&e.data.type==='maya-speak'&&window.mayaVoiceCombined)
    window.mayaVoiceCombined.speak(e.data.text);
  });
 }else{
  var innerSpeak=window.speak;
  window.speak=function(text){
   var frame=document.getElementById('mayaBrowserFrame');
   if(frame&&frame.contentWindow){
    frame.contentWindow.postMessage({type:'maya-speak',text:String(text||'')},'*');
   }else if(innerSpeak)innerSpeak(text);
  };
 }
 return{isMirror:isMirror};
})();
