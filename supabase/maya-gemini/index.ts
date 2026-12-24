const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type'};
Deno.serve(async(req)=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:cors});
 try{
  const {message,imageBase64,mimeType}=await req.json();
  const key=Deno.env.get('GEMINI_API_KEY');
  if(!key)return new Response(JSON.stringify({reply:'Gemini not configured'}),{status:503,headers:{...cors,'Content-Type':'application/json'}});
  const parts=[{text:String(message||'Describe this image simply.').slice(0,12000)},...(imageBase64?[{inlineData:{mimeType:mimeType||'image/jpeg',data:String(imageBase64).slice(0,4000000)}}]:[])];
  let last='';
  for(const model of ['gemini-flash-latest','gemini-2.0-flash','gemini-1.5-flash']){
   const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent',{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':key},body:JSON.stringify({contents:[{parts}]})});
   const j=await r.json();
   const reply=j?.candidates?.[0]?.content?.parts?.map((p:any)=>p.text).join('');
   if(reply)return new Response(JSON.stringify({reply,model}),{headers:{...cors,'Content-Type':'application/json'}});
   last=j?.error?.message||String(r.status);
   if(r.status!==503&&r.status!==404)break;
  }
  return new Response(JSON.stringify({reply:'Gemini busy right now. Try again in a minute. ('+last+')'}),{headers:{...cors,'Content-Type':'application/json'}});
 }catch(e){return new Response(JSON.stringify({reply:'Gemini error: '+String(e)}),{status:500,headers:{...cors,'Content-Type':'application/json'}});}
});
