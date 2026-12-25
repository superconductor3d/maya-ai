/* AI visual fill while speaking, through browser: generated frames fill gaps. */
window.mayaVisualFill=(function(){
 var overlay=document.createElement('img');
 overlay.style.cssText='position:fixed;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;pointer-events:none;z-index:5;transition:opacity .45s;-webkit-mask-image:radial-gradient(ellipse 42% 52% at 50% 38%,#000 55%,transparent 78%);mask-image:radial-gradient(ellipse 42% 52% at 50% 38%,#000 55%,transparent 78%)';
 document.body.appendChild(overlay);
 var busy=false,last=0;
 function fill(){
  var b=window.mayaFaceBridge;
  if(!b||!b.talking){overlay.style.opacity='0';return;}
  if(busy||Date.now()-last<9000)return;
  busy=true;last=Date.now();
  var prompt='photorealistic Black woman mid 30s long black hair pearl earrings tan blazer cream top, Hyper3D mapped face, jaw '+(b.jaw||0).toFixed(2)+', viseme '+(b.viseme||0)+', gaze '+(b.gazeX||0).toFixed(2)+','+(b.gazeY||0).toFixed(2)+', blink '+(b.blink||0)+', head sway '+(b.headSway||0).toFixed(3)+', mouth '+(b.jaw>0.55?'open':'slightly open')+', animation guide clip '+(b.clip||'talking')+', expression smile '+(b.smile||0).toFixed(2)+' brow '+(b.brow||0).toFixed(2)+' cheek '+(b.cheek||0).toFixed(2)+' breath '+(b.breath||0).toFixed(2)+', natural facial expression automation, correct face anatomy, studio portrait';
  var src='https://image.pollinations.ai/prompt/'+encodeURIComponent(prompt)+'?width=1080&height=1350&seed='+Date.now()+'&nologo=true';
  var img=new Image();img.crossOrigin='anonymous';
  img.onload=function(){overlay.src=src;overlay.style.opacity='0.28';busy=false;};
  img.onerror=function(){busy=false;};
  img.src=src;
 }
 /* visual fill paused for touch */
 return{fill:fill,overlay:overlay};
})();
