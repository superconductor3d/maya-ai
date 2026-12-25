/* Hyper3D animation layers wrapped around Maya, through browser.
   Layers: breathing, blink, gaze, brow, cheek, jaw, head sway, smile, idle. */
window.mayaHyperLayers=(function(){
 var layers=['breathing','blink','gaze','brow','cheek','jaw','head-sway','smile','idle','talking'];
 var start=Date.now();
 function frame(){
  var t=(Date.now()-start)/1000;
  var b=window.mayaFaceBridge||(window.mayaFaceBridge={});
  b.breath=Math.sin(t*1.4)*0.5+0.5;
  b.blink=(t%4.2)<0.12?1:0;
  b.gazeX=Math.sin(t*0.37)*0.18;
  b.gazeY=Math.cos(t*0.29)*0.10;
  b.brow=b.talking?0.35+(b.jaw||0)*0.25:0.08;
  b.cheek=b.talking?0.25+(b.jaw||0)*0.35:0.12;
  b.headSway=Math.sin(t*0.55)*0.035+(b.talking?(b.jaw||0)*0.012:0);
  b.headTilt=Math.cos(t*0.43)*0.025;
  b.smile=b.talking?0.45:0.22;
  b.layers=layers;
  if(window.mayaAnim&&!b.talking&&Math.random()<0.002)window.mayaAnim('thinking');
  requestAnimationFrame(frame);
 }
 requestAnimationFrame(frame);
 return{layers:layers};
})();
