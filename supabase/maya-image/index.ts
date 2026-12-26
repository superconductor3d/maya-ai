const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS'};
Deno.serve(async(req)=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:cors});
 try{
  const {prompt,seed}=await req.json();
  const p='hyper realistic, photorealistic, ultra detailed, real camera photo, sharp focus, natural light, '+String(prompt||'beautiful scene').slice(0,900);
  const hf=Deno.env.get('HF_TOKEN');
  if(hf){
   const r=await fetch('https://router.huggingface.co/hf-inference/models/black-forest-labs/FLUX.1-schnell',{
    method:'POST',headers:{Authorization:'Bearer '+hf,'Content-Type':'application/json'},
    body:JSON.stringify({inputs:p,parameters:{seed:Number(seed)||Math.floor(Math.random()*99999)}})});
   if(r.ok)return new Response(r.body,{headers:{...cors,'Content-Type':r.headers.get('Content-Type')||'image/jpeg'}});
  }
  const key=Deno.env.get('GEMINI_API_KEY');
  if(key){
   for(const model of ['gemini-2.5-flash-image','gemini-2.0-flash-preview-image-generation']){
    const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent',{
     method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':key},
     body:JSON.stringify({contents:[{parts:[{text:p}]}],generationConfig:{responseModalities:['IMAGE','TEXT']}})});
    const j=await r.json();
    const part=j?.candidates?.[0]?.content?.parts?.find((x:any)=>x.inlineData);
    if(part){
     const bin=Uint8Array.from(atob(part.inlineData.data),c=>c.charCodeAt(0));
     return new Response(bin,{headers:{...cors,'Content-Type':part.inlineData.mimeType||'image/png'}});
    }
   }
  }
  return new Response(JSON.stringify({error:'Maya image engine unavailable'}),{status:503,headers:{...cors,'Content-Type':'application/json'}});
 }catch(e){return new Response(JSON.stringify({error:'Maya image error'}),{status:500,headers:{...cors,'Content-Type':'application/json'}});}
});
