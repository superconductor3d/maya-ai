/* Unlimited HQ video: brain scenes -> 1920 images -> 1080p canvas WebM. No code limit. */
window.mayaVideoHQ=(function(){
 function loadImage(src){return new Promise(function(res,rej){
  var img=new Image();img.crossOrigin='anonymous';
  img.onload=function(){res(img);};img.onerror=rej;img.src=src;});}
 async function generate(prompt){
  add('Making your high quality video…');
  var scenes=[];
  try{
   var r=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({message:'Write 4 short visual scene prompts, one per line, no numbers, for a high quality video about: '+prompt})});
   var j=await r.json();scenes=(j.reply||'').split('\n').filter(Boolean).slice(0,4);
  }catch(e){}
  if(!scenes.length)scenes=[prompt,prompt+' close up',prompt+' wide shot',prompt+' ending'];
  var W=1920,H=1080,canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
  var ctx=canvas.getContext('2d'),stream=canvas.captureStream(30);
  var rec=new MediaRecorder(stream,{mimeType:'video/webm',videoBitsPerSecond:16000000});
  var chunks=[];rec.ondataavailable=function(e){chunks.push(e.data);};
  var done=new Promise(function(res){rec.onstop=res;});rec.start();
  var imgs=await Promise.all(scenes.map(function(scene,s){
   return loadImage('https://image.pollinations.ai/prompt/'+encodeURIComponent(scene+', cinematic, ultra detailed, 8k')+'?width=1920&height=1080&seed='+(Date.now()+s)+'&nologo=true').catch(function(){return null;});}));
  for(var s=0;s<scenes.length;s++){
   var img=imgs[s];
   var frames=90;
   for(var f=0;f<frames;f++){
    var t=f/frames,scale=1.08+t*0.12;
    ctx.fillStyle='#000';ctx.fillRect(0,0,W,H);
    if(img){var w=W*scale,h=H*scale;ctx.drawImage(img,(W-w)/2,(H-h)/2,w,h);}
    ctx.fillStyle='rgba(0,0,0,'+(0.25*(1-t))+')';ctx.fillRect(0,0,W,H);
    await new Promise(function(r){requestAnimationFrame(r);});
   }
  }
  rec.stop();await done;
  var blob=new Blob(chunks,{type:'video/webm'}),url=URL.createObjectURL(blob);
  var d=document.createElement('div');d.style.cssText='padding:14px';
  d.innerHTML='<video controls autoplay loop style="width:100%;border-radius:14px" src="'+url+'"></video>'+
   '<div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap">'+
   '<a href="'+url+'" download="maya-video-hq.webm" style="background:#0a84ff;color:#fff;border-radius:999px;padding:11px 18px;font-weight:900;text-decoration:none">Download HQ video</a></div>';
  if(window.mayaCard)window.mayaCard('🎬 Maya HQ Video',d);else add('Video ready: '+url);
  speak('Your high quality video is ready.');
  return url;
 }
 var isMirror=location.search.indexOf('mirror=1')>-1;
 if(isMirror)window.addEventListener('message',function(e){
  if(e.data&&e.data.type==='maya-video')generate(e.data.text);});
 var oldRoute=window.mayaRoute;
 window.mayaRoute=function(m){
  if(m&&/(make|generate|create).*(video|movie|film)/i.test(m)){
   var frame=document.getElementById('mayaBrowserFrame');
   if(!isMirror&&frame&&frame.contentWindow)
    frame.contentWindow.postMessage({type:'maya-video',text:m},'*');
   else generate(m);
   return true;}
  return oldRoute?oldRoute(m):false;
 };
 return{generate:generate};
})();
