const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type'};
Deno.serve(async(req)=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:cors});
 try{
  const {message,imageBase64,mimeType}=await req.json();
  const key=Deno.env.get('GEMINI_API_KEY');
  if(!key)return new Response(JSON.stringify({reply:'Gemini not configured'}),{status:503,headers:{...cors,'Content-Type':'application/json'}});
  const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent',{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':key},body:JSON.stringify({contents:[{parts:[{text:String(message||'Describe this image simply.').slice(0,12000)},...(imageBase64?[{inlineData:{mimeType:mimeType||'image/jpeg',data:String(imageBase64).slice(0,4000000)}}]:[])]}]})});
  const j=await r.json();
  const reply=j?.candidates?.[0]?.content?.parts?.map((p:any)=>p.text).join('')||('Gemini error: '+(j?.error?.message||r.status));
  return new Response(JSON.stringify({reply}),{headers:{...cors,'Content-Type':'application/json'}});
 }catch(e){return new Response(JSON.stringify({reply:'Gemini error: '+String(e)}),{status:500,headers:{...cors,'Content-Type':'application/json'}});}
});
