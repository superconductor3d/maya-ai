var log=document.getElementById('log'),q=document.getElementById('q'),API='https://nrthmgloneaydtgfxurh.supabase.co/functions/v1/black-dollar-ai';
function add(t,me){var d=document.createElement('div');d.className='row'+(me?' me':'');var s=document.createElement('span');s.className='bubble';s.textContent=t;d.appendChild(s);log.appendChild(d);log.scrollTop=log.scrollHeight;return s;}

// Avatar: MediaPipe 468-point 3D face mapper (MyAIAvatar approach, MIT) + Three.js, her photo as skin
var talking=0,mx=0,my=0;
addEventListener('pointermove',function(e){mx=(e.clientX/innerWidth-.5)*2;my=(e.clientY/innerHeight-.5)*2;});
var AC=window.AudioContext?new AudioContext():null;function blip(){if(!AC)return;var o=AC.createOscillator(),g=AC.createGain();o.frequency.value=880;g.gain.setValueAtTime(.04,AC.currentTime);g.gain.exponentialRampToValueAtTime(.001,AC.currentTime+.12);o.connect(g);g.connect(AC.destination);o.start();o.stop(AC.currentTime+.12);}function speak(t){blip();talking=Math.max(1200,t.length*55);try{var u=new SpeechSynthesisUtterance(t);u.rate=1.02;u.lang='en-US';var vs=speechSynthesis.getVoices();var pick=vs.filter(function(v){return /^en[-_]US/i.test(v.lang)&&/female|samantha|zira|aria|jenny|google us english/i.test(v.name)})[0]||vs.filter(function(v){return /^en/i.test(v.lang)})[0];if(pick)u.voice=pick;speechSynthesis.cancel();speechSynthesis.speak(u);}catch(e){}}
var holder=document.getElementById('avatar');holder.onclick=async function(){speak('Hi, I am Maya. Ask me anything.');try{var st=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user'}});var v=document.createElement('video');v.srcObject=st;v.playsInline=true;await v.play();var vision=await window.__mp.FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm');var lm2=await window.__mp.FaceLandmarker.createFromOptions(vision,{baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task'},runningMode:'VIDEO',numFaces:1});(function track(){try{var r=lm2.detectForVideo(v,performance.now());if(r.faceLandmarks[0]){mx=(r.faceLandmarks[0][1].x-.5)*2;my=(r.faceLandmarks[0][1].y-.5)*2;}}catch(e){}requestAnimationFrame(track);})();}catch(e){}};
var scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(36,420/340,.1,100);cam.position.z=5.2;
var ren=new THREE.WebGLRenderer({alpha:true,antialias:true});ren.setSize(420,340);ren.setPixelRatio(Math.min(2,devicePixelRatio));holder.appendChild(ren.domElement);
scene.add(new THREE.AmbientLight(0xffffff,1.25));var key=new THREE.DirectionalLight(0xffffff,1.3);key.position.set(2,3,4);scene.add(key);
var tex=new THREE.TextureLoader().load('https://superconductor3d.github.io/maya-ai/avatar.webp');tex.colorSpace=THREE.SRGBColorSpace;
var face=null,baseY=null;var bg=new THREE.Mesh(new THREE.PlaneGeometry(3.4,3.4),new THREE.MeshBasicMaterial({map:tex}));bg.position.z=-.55;scene.add(bg);
async function buildFace(){try{
var vision=await window.__mp.FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm');
var lm=await window.__mp.FaceLandmarker.createFromOptions(vision,{baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task'},runningMode:'IMAGE',numFaces:1});
var img=new Image();img.src='https://superconductor3d.github.io/maya-ai/avatar.webp';await img.decode();
var res=lm.detect(img);var pts=res.faceLandmarks[0];if(!pts)return;
var W=3.1,H=3.1,verts=[],uvs=[],flat=[];
pts.forEach(function(l){verts.push((l.x-.5)*W,(.5-l.y)*H,-l.z*W*1.15);uvs.push(l.x,1-l.y);flat.push(l.x,l.y);});
var del=d3.Delaunay.from(pts.map(function(l){return[l.x,l.y]}));var idx=[];
for(var i=0;i<del.triangles.length;i+=3){var a=del.triangles[i],b=del.triangles[i+1],c=del.triangles[i+2];
var d=function(p,q){return Math.hypot(pts[p].x-pts[q].x,pts[p].y-pts[q].y)};
if(Math.max(d(a,b),d(b,c),d(c,a))<.09)idx.push(a,b,c);}
var geo=new THREE.BufferGeometry();
geo.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));
geo.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
geo.setIndex(idx);geo.computeVertexNormals();baseY=geo.attributes.position.array.slice();
face=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({map:tex,side:THREE.DoubleSide}));
face.scale.set(1.097,1.097,1);face.position.z=-.55;scene.add(face);
}catch(e){console.log('face mapper',e);}}
if(window.__mp)buildFace();else addEventListener('mpready',buildFace);
var last=performance.now(),t0=0;
function frame(now){var dt=Math.min(50,now-last);last=now;t0+=dt;if(talking>0)talking-=dt;
if(face){var pos=face.geometry.attributes.position,open=talking>0?(Math.abs(Math.sin(t0/70))*.6+Math.abs(Math.sin(t0/31))*.4)*.08:0;
var mn=9,mx2=-9;for(var j=0;j<pos.count;j++){mn=Math.min(mn,baseY[j*3+1]);mx2=Math.max(mx2,baseY[j*3+1]);}var lip=mn+(mx2-mn)*.38;for(var i=0;i<pos.count;i++){var y=baseY[i*3+1];pos.setY(i,y-(y<lip?open*Math.min(1,(lip-y)*3):0));var bx=baseY[i*3];pos.setX(i,bx+(y<lip&&y>lip-.25?bx*open*.35:0));}
pos.needsUpdate=true;
face.rotation.y=talking>0?Math.sin(t0/420)*.07:0;face.rotation.x=talking>0?Math.sin(t0/260)*.045:0;face.rotation.z=talking>0?Math.sin(t0/520)*.03:0;face.position.y=0;}
var blink=(t0%3400)<140?Math.sin((t0%3400)/140*Math.PI):0;if(face){var p2=face.geometry.attributes.position;for(var k=0;k<p2.count;k++){var yy=baseY[k*3+1];if(yy>mn+(mx2-mn)*.62&&yy<mn+(mx2-mn)*.78)p2.setY(k,yy-blink*.035);}p2.needsUpdate=true;}var sway=Math.sin(t0/1400)*.012,breath=Math.sin(t0/900)*.006;scene.position.x=sway+mx*.05;scene.position.y=breath;scene.rotation.z=Math.sin(t0/1700)*.004;ren.render(scene,cam);requestAnimationFrame(frame);}requestAnimationFrame(frame);
// Merged smarter Maya: Netlify prompt/history/retry + Tor-style follow-ups/private local memory + deep analysis mode
const mayaPrompt = `You are Maya, a sharp, warm, funny Black woman from Chicago. Reply only in English. Be direct and use light humor when it fits.
Answer in words a child can follow. Give hard tasks clear steps and a small example when helpful. Double-check facts and math, and show the math when numbers matter. If unsure, say so and explain how to check. Never invent facts, sources, or actions. You cannot browse live, so say plainly when a fact may be out of date.
Use earlier exchanges and the user's private on-device memories as context. Ask one clear question if a detail matters. Never ask for passwords, card numbers, codes, or other secrets. Never promise earnings. Skip service branding, promotions, and tracking talk.
Simple by default: short and clear. Go in depth when the question is complex, about money, business, science, or a decision, or when asked to explain, analyze, compare, or go deeper. Deep answers: plain answer first, then the breakdown, numbers and examples, pros and cons, risks, a step-by-step plan, and the bottom line.`;
const chatForm = document.getElementById('f');
const sendButton = chatForm.querySelector('button:last-child');
const starterButtons = document.querySelectorAll('#starters button');
const followupBox = document.getElementById('followups');
const followupButtons = followupBox.querySelectorAll('button');
const conversation = [];
const historyLimit = 6;
const replyTimeoutMs = 25000;
function loadMemories(){try{return JSON.parse(localStorage.getItem('maya_memories')||'[]').slice(0,8);}catch(e){return[];}}
function saveMemory(text){try{var m=loadMemories();m.unshift(text.slice(0,200));localStorage.setItem('maya_memories',JSON.stringify(m.slice(0,8)));}catch(e){}}
function clearMemories(){try{localStorage.removeItem('maya_memories');}catch(e){}}
function setBusy(busy){sendButton.disabled=busy;starterButtons.forEach(function(b){b.disabled=busy;});followupButtons.forEach(function(b){b.disabled=busy;});}
async function sendMessage(message,deep){
  if(!message||sendButton.disabled)return;
  if(/^forget (my )?memories/i.test(message)){clearMemories();add(message,true);add('Done. I cleared your memories on this device.');return;}
  var rememberMatch=message.match(/^remember[:\s]+(.+)/i);
  if(rememberMatch){saveMemory(rememberMatch[1].trim());add(message,true);add('Got it. I saved that on this device only. Say "forget my memories" anytime to clear it.');return;}
  if(q.value.trim()===message)q.value='';
  setBusy(true);
  add(message,true);
  const bubble=add('Thinking…');
  const controller=new AbortController();
  const timeout=setTimeout(function(){controller.abort();},replyTimeoutMs);
  let reply;
  const wantsDeep=deep||/\b(explain|analyze|analyse|compare|pros and cons|go deeper|in depth|why does|how does .+ work|should i)\b/i.test(message);
  try{
    const recentChat=conversation.map(function(x){return 'User said: '+JSON.stringify(x.user)+'\nMaya replied: '+JSON.stringify(x.maya);}).join('\n\n');
    const memories=loadMemories();
    const response=await fetch(API,{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({message:'Current user question: '+JSON.stringify(message)+'\n\nMaya instructions:\n'+mayaPrompt+(wantsDeep?'\n\nDEEP MODE: Give a full in-depth analysis now: plain answer first, breakdown, numbers/examples, pros and cons, risks, step-by-step plan, bottom line.':'')+'\n\nPrivate on-device memories (use only if relevant):\n'+(memories.length?memories.map(function(m){return '- '+m;}).join('\n'):'(none)')+'\n\nRecent conversation, newest first:\n'+(recentChat||'(none yet)')}),
      signal:controller.signal
    });
    if(!response.ok)throw new Error('Request failed');
    const data=await response.json();
    reply=typeof data?.reply==='string'?data.reply.trim():'';
    if(!reply)throw new Error('Empty reply');
  }catch(e){
    bubble.textContent=controller.signal.aborted?'That took too long. Please try again.':'I couldn’t answer that. Please try again.';
    if(!q.value.trim())q.value=message;
  }finally{
    clearTimeout(timeout);
    setBusy(false);
  }
  if(reply){
    bubble.textContent=reply;
    conversation.unshift({user:message,maya:reply});
    if(conversation.length>historyLimit)conversation.pop();
    followupBox.style.display='flex';
    var spoken=reply.length>420?reply.split(/(?<=[.!?])\s+/).slice(0,2).join(' '):reply;
    speak(spoken);
  }
  log.scrollTop=log.scrollHeight;
}
chatForm.onsubmit=function(event){event.preventDefault();sendMessage(q.value.trim(),false);};
starterButtons.forEach(function(button){button.addEventListener('click',function(){sendMessage(button.textContent.trim(),false);});});
followupButtons.forEach(function(button){button.addEventListener('click',function(){
  var label=button.textContent.trim();
  if(label==='Go deeper')sendMessage('Go deeper on your last answer with a full analysis.',true);
  else if(label==='Give me an example')sendMessage('Give me a simple example of that.',false);
  else if(label==='Explain simpler')sendMessage('Explain that simpler, like I am a child.',false);
  else if(label==='Clear memory')sendMessage('Forget my memories',false);
});});
var SR=window.SpeechRecognition||window.webkitSpeechRecognition;document.getElementById('mic').onclick=function(){if(!SR){add('Voice talk needs Safari mic permission. Type to me.');return;}var r=new SR();r.lang='en-US';r.onresult=function(e){q.value=e.results[0][0].transcript;document.getElementById('f').requestSubmit();};r.start();add('Listening… talk to me.');};
setTimeout(function(){speak('Hello, I am Maya, your AI assistant. Ask me anything.');},600);addEventListener('pointerdown',function once(){speak('Hello, I am Maya, your AI assistant. Ask me anything.');removeEventListener('pointerdown',once);});
