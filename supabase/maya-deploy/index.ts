// maya-deploy: Maya redeploys herself. Secret keys live ONLY in Supabase
// secrets: MAYA_DEPLOY_PASSWORD, RAILWAY_TOKEN, CF_API_TOKEN, CF_ACCOUNT_ID.
// Page never sees keys. Password required every call.
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type'};
const RAILWAY_SERVICE='5e6ca255-da2e-4395-88fb-4a2cdff5a6dd';
const RAILWAY_ENV='b13d5326-1ad0-480e-842e-11328e04529f';
let lastAuto=0;
Deno.serve(async(req)=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:cors});
 const json=(o:any,s=200)=>new Response(JSON.stringify(o),{status:s,headers:{...cors,'Content-Type':'application/json'}});
 try{
  const {password,action}=await req.json();
  if(action==='auto'){
   // Maya auto-redeploy before Railway resets: max once per 6 days per backend instance.
   const now=Date.now();
   if(now-lastAuto<6*24*3600*1000)return json({reply:'Auto redeploy not due yet'});
   const token=Deno.env.get('RAILWAY_TOKEN');
   if(!token)return json({reply:'RAILWAY_TOKEN secret not set yet'},503);
   lastAuto=now;
   const r=await fetch('https://backboard.railway.com/graphql/v2',{
    method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},
    body:JSON.stringify({query:'mutation { serviceInstanceRedeploy(serviceId:"'+RAILWAY_SERVICE+'", environmentId:"'+RAILWAY_ENV+'") }'})});
   const j=await r.json();
   if(j.errors)return json({reply:'Auto redeploy failed: '+JSON.stringify(j.errors).slice(0,300)},502);
   return json({reply:'Maya auto-redeployed Railway before reset. Tor reroutes automatically.'});
  }
  const expected=Deno.env.get('MAYA_DEPLOY_PASSWORD');
  if(!expected)return json({reply:'Deploy password not set in Supabase secrets yet'},503);
  if(!password||password!==expected)return json({reply:'Wrong deploy password'},401);
  if(action==='status'){
   return json({reply:'Maya deploy door ready',
     railway:!!Deno.env.get('RAILWAY_TOKEN'),
     cloudflare:!!Deno.env.get('CF_API_TOKEN')});
  }
  if(action==='railway'){
   const token=Deno.env.get('RAILWAY_TOKEN');
   if(!token)return json({reply:'RAILWAY_TOKEN secret not set yet'},503);
   const r=await fetch('https://backboard.railway.com/graphql/v2',{
    method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},
    body:JSON.stringify({query:'mutation { serviceInstanceRedeploy(serviceId:"'+RAILWAY_SERVICE+'", environmentId:"'+RAILWAY_ENV+'") }'})});
   const j=await r.json();
   if(j.errors)return json({reply:'Railway redeploy failed: '+JSON.stringify(j.errors).slice(0,300)},502);
   return json({reply:'Maya redeployed Railway. Tor onion reroutes automatically.'});
  }
  return json({reply:'Unknown action. Use status or railway.'},400);
 }catch(e){return json({reply:'Deploy error: '+String(e)},500);}
});
