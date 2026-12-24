const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type'};
Deno.serve(async(req)=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:cors});
 try{
  const {message}=await req.json();
  const key=Deno.env.get('GEMINI_API_KEY');
  if(!key)return new Response(JSON.stringify({reply:'Gemini not configured'}),{status:503,headers:{...cors,'Content-Type':'application/json'}});
  const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key='+key,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({contents:[{parts:[{text:String(message||'').slice(0,12000)}]}]})});
  const j=await r.json();
  const reply=j?.candidates?.[0]?.content?.parts?.map((p:any)=>p.text).join('')||'Gemini could not answer.';
  return new Response(JSON.stringify({reply}),{headers:{...cors,'Content-Type':'application/json'}});
 }catch(e){return new Response(JSON.stringify({reply:'Gemini error'}),{status:500,headers:{...cors,'Content-Type':'application/json'}});}
});
