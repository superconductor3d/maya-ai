// Maya open video model backend. GPU host URL/key stay server-side secrets.
// Set MAYA_VIDEO_GPU_URL to Colab/HF Space/Wan server endpoint when live.
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"content-type","Access-Control-Allow-Methods":"POST,OPTIONS"};
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response(null,{headers:cors});
 const gpu=Deno.env.get("MAYA_VIDEO_GPU_URL");
 if(!gpu)return Response.json({error:"Maya open video GPU offline",model:"wan2.1-1.3b"},{status:503,headers:cors});
 const body=await req.json().catch(()=>({}));
 const r=await fetch(gpu,{method:"POST",headers:{"Content-Type":"application/json",...(Deno.env.get("MAYA_VIDEO_GPU_KEY")?{Authorization:`Bearer ${Deno.env.get("MAYA_VIDEO_GPU_KEY")}`}:{})},body:JSON.stringify({prompt:body.prompt||"Maya talking and waving, hyper realistic",imageUrl:body.imageUrl||"",model:body.model||"wan2.1-1.3b",seconds:body.seconds||5,fps:body.fps||16,width:body.width||832,height:body.height||480})});
 return new Response(r.body,{status:r.status,headers:{...cors,"Content-Type":r.headers.get("content-type")||"application/json"}});
});
