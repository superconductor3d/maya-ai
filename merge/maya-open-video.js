/* Maya open video model inside her code.
   True-motion model (Wan2.1 1.3B / LTX-Video) runs on GPU backend/Colab,
   never on the phone. Maya page sends prompt+image to maya-video endpoint;
   if endpoint is offline/quota, falls back to composite multi-scene video. */
window.mayaOpenVideo=(function(){
 var endpoint=localStorage.getItem('maya_video_endpoint')||'https://nrthmgloneaydtgfxurh.supabase.co/functions/v1/maya-video';
 async function generate(prompt,imageUrl){
  var r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prompt:prompt,imageUrl:imageUrl||'',model:'wan2.1-1.3b',seconds:5,fps:16,width:832,height:480})});
  if(!r.ok)throw new Error('maya-video '+r.status);
  var ct=r.headers.get('content-type')||'';
  if(ct.indexOf('video')>-1)return URL.createObjectURL(await r.blob());
  var j=await r.json(); if(j.videoUrl)return j.videoUrl; throw new Error(j.error||'no video');
 }
 return{endpoint:endpoint,generate:generate,setEndpoint:function(u){localStorage.setItem('maya_video_endpoint',u);endpoint=u;}};
})();
