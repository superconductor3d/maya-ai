/* AI visual fill while speaking, through browser: generated frames fill gaps. */
window.mayaVisualFill=(function(){
 var overlay=document.createElement('img');
 overlay.style.cssText='position:fixed;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;pointer-events:none;z-index:5;transition:opacity .45s';
 document.body.appendChild(overlay);
 var busy=false,last=0;
 function fill(){
  var b=window.mayaFaceBridge;
  if(!b||!b.talking){overlay.style.opacity='0';return;}
  if(busy||Date.now()-last<3500)return;
  busy=true;last=Date.now();
  var prompt='photorealistic Black woman mid 30s long black hair pearl earrings tan blazer cream top speaking naturally mouth '+(b.jaw>0.55?'open':'slightly open')+' warm smile studio portrait';
  var src='https://image.pollinations.ai/prompt/'+encodeURIComponent(prompt)+'?width=1080&height=1350&seed='+Date.now()+'&nologo=true';
  var img=new Image();img.crossOrigin='anonymous';
  img.onload=function(){overlay.src=src;overlay.style.opacity='0.28';busy=false;};
  img.onerror=function(){busy=false;};
  img.src=src;
 }
 setInterval(fill,700);
 return{fill:fill,overlay:overlay};
})();
