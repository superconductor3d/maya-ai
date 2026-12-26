// maya-gemini: Google AI Studio / Gemini fills voices, sounds, code, 3D prompts.
// GEMINI_API_KEY secret only. Modes: chat/code (text), tts (voice), image.
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type'};
Deno.serve(async(req)=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:cors});
 try{
  const body=await req.json();
  const {message,imageBase64,mimeType,mode,voice}=body;
  const key=Deno.env.get('GEMINI_API_KEY');
  if(!key)return new Response(JSON.stringify({reply:'Gemini not configured'}),{status:503,headers:{...cors,'Content-Type':'application/json'}});
  const call=async(model:string,payload:any)=>{
   const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent',
    {method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':key},body:JSON.stringify(payload)});
   return {r,j:await r.json()};
  };
  if(mode==='tts'){
   // Gemini TTS voices: Kore, Puck, Charon, Fenrir, Aoede, Leda, Orus, Zephyr...
   for(const model of ['gemini-2.5-flash-preview-tts','gemini-2.5-pro-preview-tts']){
    const {r,j}=await call(model,{contents:[{parts:[{text:String(message||'Hello').slice(0,2000)}]}],
     generationConfig:{responseModalities:['AUDIO'],speechConfig:{voiceConfig:{prebuiltVoiceConfig:{voiceName:voice||'Kore'}}}}});
    const data=j?.candidates?.[0]?.content?.parts?.find((p:any)=>p.inlineData)?.inlineData?.data;
    if(data)return new Response(JSON.stringify({audioBase64:data,mimeType:'audio/L16;rate=24000',model,voice:voice||'Kore'}),
     {headers:{...cors,'Content-Type':'application/json'}});
    if(r.status!==404&&r.status!==503)break;
   }
   return new Response(JSON.stringify({reply:'Gemini voice unavailable'}),{status:503,headers:{...cors,'Content-Type':'application/json'}});
  }
  if(mode==='image'){
   for(const model of ['gemini-2.5-flash-image','gemini-2.0-flash-preview-image-generation']){
    const {r,j}=await call(model,{contents:[{parts:[{text:String(message||'').slice(0,2000)}]}],
     generationConfig:{responseModalities:['IMAGE','TEXT']}});
    const part=j?.candidates?.[0]?.content?.parts?.find((p:any)=>p.inlineData);
    if(part)return new Response(JSON.stringify({imageBase64:part.inlineData.data,mimeType:part.inlineData.mimeType,model}),
     {headers:{...cors,'Content-Type':'application/json'}});
    if(r.status!==404&&r.status!==503)break;
   }
   return new Response(JSON.stringify({reply:'Gemini image unavailable'}),{status:503,headers:{...cors,'Content-Type':'application/json'}});
  }
  const parts=[{text:String(message||'Describe this image simply.').slice(0,12000)},
   ...(imageBase64?[{inlineData:{mimeType:mimeType||'image/jpeg',data:String(imageBase64).slice(0,4000000)}}]:[])];
  let last='';
  for(const model of ['gemini-flash-latest','gemini-2.5-flash','gemini-2.0-flash']){
   const {r,j}=await call(model,{contents:[{parts}]});
   const reply=j?.candidates?.[0]?.content?.parts?.map((p:any)=>p.text).join('');
   if(reply)return new Response(JSON.stringify({reply,model}),{headers:{...cors,'Content-Type':'application/json'}});
   last=j?.error?.message||String(r.status);
   if(r.status!==503&&r.status!==404)break;
  }
  return new Response(JSON.stringify({reply:'Gemini busy right now. ('+last+')'}),{headers:{...cors,'Content-Type':'application/json'}});
 }catch(e){return new Response(JSON.stringify({reply:'Gemini error: '+String(e)}),{status:500,headers:{...cors,'Content-Type':'application/json'}});}
});
