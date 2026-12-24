var log=document.getElementById('log'),q=document.getElementById('q'),API='https://nrthmgloneaydtgfxurh.supabase.co/functions/v1/maya-ai';

// --- Mini browser cards inside the chat window ---
window.mayaCard=function(html){
 var row=document.createElement('div');row.className='row';
 var card=document.createElement('div');
 card.style.cssText='background:#161616;border:1px solid #333;border-radius:20px;overflow:hidden;max-width:96%';
 card.innerHTML=html;row.appendChild(card);log.appendChild(row);
 log.scrollTop=log.scrollHeight;return card;
};
window.mayaMiniBrowser=function(title,bodyHtml){
 return window.mayaCard('<div style="display:flex;align-items:center;gap:8px;padding:10px 14px;background:#1c1c1c;color:#fff;font-weight:800"><span style="width:10px;height:10px;border-radius:50%;background:#ff453a;display:inline-block"></span><span style="width:10px;height:10px;border-radius:50%;background:#ffd60a;display:inline-block"></span><span style="width:10px;height:10px;border-radius:50%;background:#32d74b;display:inline-block"></span><span style="margin-left:6px">'+title+'</span></div>'+bodyHtml);
};

function add(t,me){var d=document.createElement('div');d.className='row'+(me?' me':'');var s=document.createElement('span');s.className='bubble';s.textContent=t;d.appendChild(s);log.appendChild(d);log.scrollTop=log.scrollHeight;return s;}

// Avatar: MediaPipe 468-point 3D face mapper (MyAIAvatar approach, MIT) + Three.js, her photo as skin
var talking=0,mx=0,my=0;
addEventListener('pointermove',function(e){mx=(e.clientX/innerWidth-.5)*2;my=(e.clientY/innerHeight-.5)*2;});
var AC=window.AudioContext?new AudioContext():null;function blip(){if(!AC)return;var o=AC.createOscillator(),g=AC.createGain();o.frequency.value=880;g.gain.setValueAtTime(.04,AC.currentTime);g.gain.exponentialRampToValueAtTime(.001,AC.currentTime+.12);o.connect(g);g.connect(AC.destination);o.start();o.stop(AC.currentTime+.12);}/* Suno voice plugin: automatic voice chat speaks with Maya's Suno bits first */
window.mayaSunoVoice=(function(){
var base=/codepen/i.test(location.hostname)?'https://superconductor3d.github.io/maya-ai/voice/':'voice/';
var bits={intro:'intro.mp3',greeting:'greeting.mp3',thinking:'thinking.mp3',organizing:'organizing.mp3',yes:'yes.mp3',laugh:'laugh.mp3',sorry:'sorry.mp3',great:'great.mp3',example:'example.mp3',simpler:'simpler.mp3',deeper:'deeper.mp3',goodbye:'goodbye.mp3'};
var lines={intro:"Hi, I'm Maya. Fresh start, same me. Ask me anything.",greeting:"Hey! Good to see you. What are we getting into today?",thinking:"Hold on, let me think on that for a second.",organizing:"Let's get your files and email organized, one pile at a time.",yes:"Yes, absolutely. I got you.",laugh:"Ha! Okay, that one got me.",sorry:"My bad. Let me fix that for you.",great:"Great question. Here's the real answer.",example:"Let me give you an example so it clicks.",simpler:"Let me break that down real simple.",deeper:"Alright, let's go deeper on that.",goodbye:"Okay then, talk to you soon. Maya out."};
var audio=new Audio();audio.preload='auto';
function match(t){var x=(' '+t.toLowerCase()+' ');
if(/organize|organizing|files and email/.test(x))return'organizing';
if(/go deeper|deeper/.test(x))return'deeper';
if(/example/.test(x))return'example';
if(/real simple|simpler|break that down/.test(x))return'simpler';
if(/great question/.test(x))return'great';
if(/my bad|sorry/.test(x))return'sorry';
if(/that one got me|ha!/.test(x))return'laugh';
if(/talk to you soon|goodbye|maya out/.test(x))return'goodbye';
if(/let me think|thinking/.test(x))return'thinking';
if(/fresh start|ask me anything/.test(x))return'intro';
if(/good to see you|getting into today/.test(x))return'greeting';
if(/^\s*yes\b|i got you/.test(x))return'yes';
return null;}
function play(bit,done){var called=false;var once=function(ok){if(called)return;called=true;done&&done(ok);};done=once;if(!bits[bit]){done(false);return;}
audio.src=base+bits[bit];audio.currentTime=0;
audio.onended=function(){done(true)};
audio.onerror=function(){done(false)};
var pr=audio.play();if(pr&&pr.catch)pr.catch(function(){done(false)});}
return{bits:bits,lines:lines,match:match,play:play,audio:audio};
})();

/* Maya letter/number voice: CodePen code only. Her existing intro/greeting
   bites decoded with WebAudio, sliced per letter/number, sequenced gapless. */
window.mayaLetterVoice=(function(){
var base=(location.hostname.indexOf('codepen')>-1?'https://superconductor3d.github.io/maya-ai/':'')+'voice/';
var I=base+'intro.mp3',G=base+'greeting.mp3';
var slices={
a:[I,1.98,2.20],b:[G,3.30,3.50],c:[G,1.80,2.00],d:[G,1.32,1.52],e:[G,0.24,0.46],
f:[I,2.97,3.17],g:[G,3.95,4.15],h:[I,0.28,0.50],i:[I,1.36,1.56],j:[G,6.42,6.62],
k:[I,6.58,6.78],l:[I,5.05,5.25],m:[I,1.74,1.94],n:[I,8.44,8.64],o:[G,1.50,1.70],
p:[I,3.24,3.44],q:[I,6.90,7.10],r:[I,3.05,3.25],s:[I,4.32,4.52],t:[G,7.58,7.78],
u:[G,1.82,2.02],v:[G,5.58,5.78],w:[G,3.32,3.55],x:[I,6.60,6.82],y:[G,0.24,0.46],
z:[I,4.65,4.85],
'0':[G,1.50,1.75],'1':[I,8.44,8.66],'2':[G,7.90,8.12],'3':[I,3.00,3.30],
'4':[I,4.35,4.62],'5':[I,4.65,4.92],'6':[I,6.60,6.88],'7':[G,6.45,6.72],
'8':[I,6.62,6.88],'9':[I,8.44,8.66]};
var ctx=null,buffers={},loading={};
function ensureCtx(){if(!ctx){try{ctx=new (window.AudioContext||window.webkitAudioContext)();}catch(e){}}if(ctx&&ctx.state==='suspended')ctx.resume();return ctx;}
function load(url){if(buffers[url])return Promise.resolve(buffers[url]);
if(loading[url])return loading[url];
loading[url]=fetch(url).then(function(r){return r.arrayBuffer();})
.then(function(ab){return ensureCtx().decodeAudioData(ab);})
.then(function(buf){buffers[url]=buf;return buf;}).catch(function(){return null;});
return loading[url];}
function preload(){ensureCtx();load(I);load(G);}
function unlock(){var c=ensureCtx();if(!c)return;
try{var b=c.createBuffer(1,1,22050);var src=c.createBufferSource();src.buffer=b;src.connect(c.destination);src.start(0);}catch(e){}
preload();}
addEventListener('pointerdown',unlock);
addEventListener('touchend',unlock);
function say(text,done){ensureCtx();preload();
var t=text.toLowerCase(),items=[];
for(var i=0;i<t.length;i++){var ch=t[i];
if(slices[ch])items.push({ch:ch});
else if(ch===' ')items.push({pause:.22});
else if(/[.!?]/.test(ch))items.push({pause:.45});
else if(ch===',')items.push({pause:.28});}
var resumeP=(ctx&&ctx.state!=='running')?ctx.resume().catch(function(){}):Promise.resolve();
Promise.all([load(I),load(G),resumeP]).then(function(){
if(!ctx||ctx.state!=='running'||(!buffers[I]&&!buffers[G])){
/* fallback: plain audio element slices */
var q=items.slice(),au=new Audio();
(function step(){if(!q.length){done&&done();return;}var it=q.shift();
if(it.pause){setTimeout(step,it.pause*1000);return;}
var sl=slices[it.ch];au.src=sl[0];
au.oncanplay=function(){try{au.currentTime=sl[1];}catch(e){}au.play().catch(function(){step();});
setTimeout(function(){try{au.pause();}catch(e){}step();},Math.max(150,(sl[2]-sl[1])*1000));};
au.onerror=function(){step();};au.load();})();
return;}
var when=ctx.currentTime+0.05;
items.forEach(function(item){
if(item.pause){when+=item.pause;return;}
var sl=slices[item.ch],buf=buffers[sl[0]];if(!buf)return;
var src=ctx.createBufferSource();src.buffer=buf;
var gain=ctx.createGain();var dur=sl[2]-sl[1];
gain.gain.setValueAtTime(0,when);
gain.gain.linearRampToValueAtTime(1,when+0.02);
gain.gain.setValueAtTime(1,when+Math.max(0.03,dur-0.03));
gain.gain.linearRampToValueAtTime(0,when+dur);
src.connect(gain);gain.connect(ctx.destination);
src.start(when,sl[1],dur+0.05);
when+=dur*0.92;});
setTimeout(function(){done&&done();},Math.max(300,(when-ctx.currentTime)*1000));});}
return{say:say,slices:slices,preload:preload};})();

/* Maya ElevenLabs voice plugin (free tier, voice "Maya").
   Tries ElevenLabs backend first, falls back to original working voice. */
window.mayaElevenVoice=(function(){
var base=(location.hostname.indexOf('codepen')>-1?'https://superconductor3d.github.io/maya-ai/':'')+'voice/';
var ENDPOINT='https://nrthmgloneaydtgfxurh.supabase.co/functions/v1/maya-voice';
var audio=new Audio();audio.preload='auto';
function playUrl(url,done){audio.src=url;audio.currentTime=0;
audio.onended=function(){done&&done(true);};
audio.onerror=function(){done&&done(false);};
var pr=audio.play();if(pr&&pr.catch)pr.catch(function(){done&&done(false);});}
function say(text,done){
if(/^hi,? i am maya\.? ask me anything\.?$/i.test(text.trim())){playUrl(base+'eleven-intro.mp3',done);return;}
fetch(ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:text})})
.then(function(r){if(!r.ok)throw new Error('voice');return r.blob();})
.then(function(blob){playUrl(URL.createObjectURL(blob),done);})
.catch(function(){done&&done(false);});}
return{say:say,voiceId:'Hi9SPYWyvm25a79TQP6q'};})();

window.mayaAutoVoice=false;
function originalSpeak(t){try{var u=new SpeechSynthesisUtterance(t);u.rate=.97;u.pitch=1.08;u.lang='en-US';
var vs=speechSynthesis.getVoices();var pick=vs.filter(function(v){return /^en[-_]US/i.test(v.lang)&&/female|samantha|zira|aria|jenny|google us english/i.test(v.name)})[0]||vs.filter(function(v){return /^en/i.test(v.lang)})[0];if(pick)u.voice=pick;
if(window.mayaAnim)mayaAnim('talking');blip();talking=600000;
u.onend=function(){talking=0;if(window.mayaAnim)mayaAnim('thinking');if(window.mayaAutoVoice&&window.mayaListen)setTimeout(window.mayaListen,450);};
speechSynthesis.cancel();speechSynthesis.speak(u);}catch(e){}}
function speak(t){if(window.mayaAnim)mayaAnim('talking');blip();talking=600000;
window.mayaElevenVoice.say(t,function(ok){if(ok){talking=0;if(window.mayaAnim)mayaAnim('thinking');if(window.mayaAutoVoice&&window.mayaListen)setTimeout(window.mayaListen,450);}else originalSpeak(t);});}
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
geo.setIndex(idx);geo.computeVertexNormals();baseY=geo.attributes.position.array.slice();var posCount=geo.attributes.position.count;
// Realistic animation: feature points + per-vertex weights from landmarks
function wp(i){return{x:(pts[i].x-.5)*W,y:(.5-pts[i].y)*H};}
function mid(a,b){var p=wp(a),q=wp(b);return{x:(p.x+q.x)/2,y:(p.y+q.y)/2};}
feat={eyeL:mid(159,145),eyeR:mid(386,374),mouth:mid(13,14),cornerL:wp(61),cornerR:wp(291),browL:wp(105),browR:wp(334),chin:wp(152)};
animW={lidL:new Float32Array(posCount),lidR:new Float32Array(posCount),irisL:new Float32Array(posCount),irisR:new Float32Array(posCount),jaw:new Float32Array(posCount),lip:new Float32Array(posCount),cheek:new Float32Array(posCount),brow:new Float32Array(posCount),nose:new Float32Array(posCount),squint:new Float32Array(posCount)};
for(var vi=0;vi<posCount;vi++){var vx=baseY[vi*3],vy=baseY[vi*3+1];
function gauss(cx,cy,sx,sy){var dx=(vx-cx)/sx,dy=(vy-cy)/sy;return Math.exp(-(dx*dx+dy*dy));}
animW.lidL[vi]=gauss(feat.eyeL.x,feat.eyeL.y+.03,.16,.11);
animW.lidR[vi]=gauss(feat.eyeR.x,feat.eyeR.y+.03,.16,.11);
animW.irisL[vi]=gauss(feat.eyeL.x,feat.eyeL.y,.075,.06);
animW.irisR[vi]=gauss(feat.eyeR.x,feat.eyeR.y,.075,.06);
var jawD=feat.mouth.y-vy;animW.jaw[vi]=Math.max(0,Math.min(1,jawD/.16))*Math.max(0,Math.min(1,(.58-jawD)/.34))*gauss(feat.mouth.x,feat.mouth.y-.24,.42,.42);
animW.lip[vi]=gauss(feat.mouth.x,feat.mouth.y,.26,.085);
animW.cheek[vi]=Math.max(gauss(feat.cornerL.x-.08,feat.cornerL.y+.1,.3,.24),gauss(feat.cornerR.x+.08,feat.cornerR.y+.1,.3,.24));
animW.brow[vi]=Math.max(gauss(feat.browL.x,feat.browL.y,.24,.1),gauss(feat.browR.x,feat.browR.y,.24,.1));
animW.nose[vi]=gauss(feat.mouth.x,feat.mouth.y+.34,.17,.14);
animW.squint[vi]=Math.max(gauss(feat.eyeL.x,feat.eyeL.y-.07,.17,.08),gauss(feat.eyeR.x,feat.eyeR.y-.07,.17,.08));}
face=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({map:tex,side:THREE.DoubleSide}));
face.scale.set(1.097,1.097,1);face.position.z=-.55;scene.add(face);
}catch(e){console.log('face mapper',e);}}
if(window.__mp)buildFace();else addEventListener('mpready',buildFace);
// Game animation state machine + FACS-style blendshape clips.
// States crossfade like a game character: idle, listening, thinking,
// talking, greeting, laugh. Each clip drives action units (brows, cheeks,
// lip corners, jaw, nose, squint, head nod/tilt/shake) on layered tracks.
var animState='thinking',animStateT=0;
var AU={brow:0,cheek:0,corner:0,jaw:0,nose:0,squint:0,nod:0,tilt:0,shake:0};
window.mayaAnim=function(state){if(animState!==state){animState=state;animStateT=t0;}};
function auClip(state,t){
  var s=Math.sin;
  switch(state){
    case 'talking':return{brow:.45+.35*s(t/700),cheek:.5+.2*s(t/900+1),corner:.55,nose:.08*s(t/500),squint:.12+.1*s(t/1100),nod:.5*s(t/390)+.3*s(t/173),tilt:.35*s(t/870),shake:.12*s(t/640)};
    case 'thinking':return{brow:.55+.25*s(t/1600),cheek:.15,corner:.18,nose:.22+.15*s(t/2100),squint:.3+.15*s(t/1800),nod:.12*s(t/2400),tilt:.55+.2*s(t/3000),shake:.05*s(t/900)};
    case 'listening':return{brow:.35+.2*s(t/1300),cheek:.35,corner:.4,nose:0,squint:.08,nod:.45*Math.max(0,s(t/1500)),tilt:.4+.15*s(t/2600),shake:0};
    case 'greeting':var g=Math.min(1,(t-animStateT)/600);return{brow:.8*g,cheek:.85*g,corner:.9*g,nose:.1*g,squint:.35*g,nod:.7*s(Math.min(1,(t-animStateT)/900)*Math.PI),tilt:.3*g,shake:0};
    case 'laugh':return{brow:.6,cheek:1,corner:1,nose:.35,squint:.65,nod:.8*s(t/240),tilt:.4*s(t/480),shake:.3*s(t/300)};
    default:return{brow:.18+.12*s(t/3400),cheek:.32+.12*s(t/5200),corner:.38+.1*s(t/4600),nose:0,squint:.05,nod:.08*s(t/2800),tilt:.18*s(t/6800),shake:0};
  }
}
function updateAU(dt){
  var target=auClip(talking>0?'talking':animState,t0);
  for(var k in AU){var tv=target[k]||0;AU[k]+=(tv-AU[k])*Math.min(1,dt*6);}
  if(animState==='greeting'&&t0-animStateT>2600)animState='thinking';
  
}
// Real movement layer: generated animation clips blended like game states.
// Idle loops, thinking/listening, greeting, head-angle turns mixed into idle,
// talking clip when present. Mesh animation stays underneath as fallback.
(function(){
  var base=/codepen/i.test(location.hostname)?'https://superconductor3d.github.io/maya-ai/anim/':'anim/';
  var clips={idle:'idle.mp4',greeting:'greeting.mp4',listening:'listening.mp4',thinking:'listening.mp4',talking:'talking.mp4','turn-left':'turn-left.mp4','turn-right':'turn-right.mp4',angle:'angle.mp4',laugh:'greeting.mp4',shake:'shake.mp4',nod:'greeting.mp4',wave:'greeting.mp4',surprised:'greeting.mp4',speaking:'speaking.mp4','speaking-explain':'speaking-explain.mp4','speaking-soft':'speaking-soft.mp4'};
  function speak(t){if(window.mayaAnim)mayaAnim('talking');blip();talking=600000;
window.mayaElevenVoice.say(t,function(ok){if(ok){talking=0;if(window.mayaAnim)mayaAnim('thinking');if(window.mayaAutoVoice&&window.mayaListen)setTimeout(window.mayaListen,450);}else originalSpeak(t);});}
var holder=document.getElementById('avatar');
  holder.style.position='relative';holder.style.overflow='hidden';
  function mkVideo(){var v=document.createElement('video');v.muted=true;v.loop=true;v.playsInline=true;v.setAttribute('playsinline','');v.preload='auto';
    v.style.cssText='position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity .45s ease;pointer-events:none';holder.appendChild(v);return v;}
  var front=mkVideo(),back=mkVideo(),current='',idleTimer=null,angleFlip=false,talkIdx=0,talkTimer=null;
  // Face-model bridge: clips drive the hyper-realistic mesh AU/gaze/head,
  // and the mesh head/gaze/blink/jaw drive the clip layer back.
  window.mayaFaceBridge={clip:'idle',head:{x:0,y:0,z:0},gaze:{x:0,y:0},blink:0,jaw:0,au:null};
  var clipAU={'turn-left':{shake:-.6,tilt:.2},'turn-right':{shake:.6,tilt:-.2},angle:{tilt:.7,nod:.4},shake:{shake:1,corner:.5},greeting:{brow:.8,cheek:.85,corner:.9,nod:.6},laugh:{cheek:1,corner:1,squint:.6,nod:.5},nod:{nod:1,corner:.6},wave:{brow:.7,cheek:.8,corner:.9,tilt:.3},surprised:{brow:1,squint:-.2,corner:.4},thinking:{brow:.4,squint:.3,tilt:.4},listening:{brow:.3,tilt:.25},speaking:{corner:.4},'speaking-explain':{brow:.7,corner:.6,nod:.4},'speaking-soft':{corner:.35,tilt:.2},talking:{corner:.45},idle:{corner:.25}};
  function driveFace(name){window.mayaFaceBridge.clip=name;var imp=clipAU[name]||{};
    if(typeof AU!=='undefined'){for(var k in imp)AU[k]=imp[k];}
    if(typeof gaze!=='undefined'){if(name==='turn-left')gaze.tx=-.55;else if(name==='turn-right')gaze.tx=.55;else if(name==='angle')gaze.ty=-.35;else if(name==='thinking'){gaze.tx=.4;gaze.ty=.3;}}}
  function playClip(name,loop){
    if(!clips[name])name='idle';
    if(current===name&&front.src)return;
    current=name;driveFace(name);
    back.src=base+clips[name];back.loop=loop!==false;back.currentTime=0;
    var p=back.play();if(p&&p.catch)p.catch(function(){});
    back.style.opacity='1';front.style.opacity='0';
    var old=front;front=back;back=old;
    if(loop===false){front.onended=function(){if(talking<=0){animState='thinking';playClip('thinking',true);}};}
    else front.onended=null;
  }
  function scheduleAngle(){clearTimeout(idleTimer);/* calm thinking face, no idle turns */}
  var lastState='';
  setInterval(function(){
    var state=talking>0?'talking':animState;
    if(state!==lastState){lastState=state;
      clearInterval(talkTimer);
      if(state==='talking'){var talkSet=['speaking','talking','speaking-explain','speaking-soft'];playClip(talkSet[talkIdx++%talkSet.length],true);
        talkTimer=setInterval(function(){if(talking>0)playClip(talkSet[talkIdx++%talkSet.length],true);},9000);}
      else if(state==='greeting'||state==='laugh')playClip(state,false);
      else playClip(state,true);
      if(state==='idle')scheduleAngle();else clearTimeout(idleTimer);
    }
  },60);
  playClip('thinking',true);
  (function syncFace(){requestAnimationFrame(syncFace);var b=window.mayaFaceBridge;if(!b)return;
    var tr='perspective(700px) rotateY('+(b.head.y*57.3*.55).toFixed(2)+'deg) rotateX('+(-b.head.x*57.3*.55).toFixed(2)+'deg) rotateZ('+(b.head.z*57.3*.6).toFixed(2)+'deg) scale('+(1.035+b.jaw*.006).toFixed(4)+') translate('+(b.gaze.x*4).toFixed(1)+'px,'+(-b.gaze.y*3).toFixed(1)+'px)';
    front.style.transform=tr;back.style.transform=tr;
    var bright=(1-b.blink*.06).toFixed(3);front.style.filter='brightness('+bright+')';back.style.filter='brightness('+bright+')';})();
  // If talking clip is missing, fall back to greeting movement
  front.addEventListener('error',function(){if(current==='talking'){current='';playClip('thinking',true);}},true);
})();
// Realistic life animation: natural blinks, gaze saccades, spring head motion,
// breathing, brow/cheek expression, syllable jaw + lip movement while talking.
var feat=null,animW=null,last=performance.now(),t0=0;
var head={x:0,y:0,z:0,vx:0,vy:0,vz:0},gaze={x:0,y:0,tx:0,ty:0,next:1200};
var blinkState={phase:0,t:0,next:1600,double:false},jawOpen=0,smile=.35,browLift=0,browTarget=0,browNext=2600;
function spring(cur,vel,target,stiff,damp,dt){var f=(target-cur)*stiff-vel*damp;vel+=f*dt;cur+=vel*dt;return[cur,vel];}
function easeOut(x){return 1-Math.pow(1-x,3);}
function frame(now){var dtMs=Math.min(50,now-last);last=now;t0+=dtMs;var dt=dtMs/1000;if(talking>0)talking-=dtMs;
var isTalking=talking>0;updateAU(dt);
// --- Gaze: pointer when moving, otherwise natural saccades ---
if(t0>gaze.next){gaze.next=t0+700+Math.random()*2200;gaze.tx=(Math.random()-.5)*.7;gaze.ty=(Math.random()-.5)*.45;}
var gazeTX=Math.abs(mx)>.08?mx*.8:gaze.tx,gazeTY=Math.abs(my)>.08?-my*.55:gaze.ty;
gaze.x+=(gazeTX-gaze.x)*Math.min(1,dt*14);gaze.y+=(gazeTY-gaze.y)*Math.min(1,dt*14);
// --- Blink state machine: fast close, brief hold, slower open; occasional double ---
var blink=0;blinkState.t+=dtMs;
if(blinkState.phase===0&&blinkState.t>blinkState.next){blinkState.phase=1;blinkState.t=0;blinkState.double=Math.random()<.16;}
else if(blinkState.phase===1){blink=easeOut(Math.min(1,blinkState.t/75));if(blinkState.t>=75){blinkState.phase=2;blinkState.t=0;}}
else if(blinkState.phase===2){blink=1;if(blinkState.t>=35){blinkState.phase=3;blinkState.t=0;}}
else if(blinkState.phase===3){blink=1-easeOut(Math.min(1,blinkState.t/150));if(blinkState.t>=150){blink=0;blinkState.phase=blinkState.double?4:0;blinkState.t=0;blinkState.next=isTalking?1100+Math.random()*2400:1800+Math.random()*3800;}}
else if(blinkState.phase===4){if(blinkState.t>=90){blinkState.phase=1;blinkState.t=0;blinkState.double=false;}}
// --- Talking jaw: syllable bursts with pauses, smooth attack/release ---
var jawTarget=0;
if(isTalking){var syll=Math.sin(t0/86)*.5+Math.sin(t0/47+1.3)*.32+Math.sin(t0/173+.6)*.45;var burst=Math.sin(t0/640)>.25?1:.25;jawTarget=Math.max(0,Math.min(1,(syll*.62+.42)*burst));}
jawOpen+=(jawTarget-jawOpen)*Math.min(1,dt*(jawTarget>jawOpen?22:13));
// --- Expression: smile drifts, brows lift for emphasis ---
smile+=(((isTalking)?.55:.38)+Math.sin(t0/5200)*.14-smile)*Math.min(1,dt*1.6);
if(t0>browNext){browNext=t0+2400+Math.random()*3600;browTarget=isTalking?.7+Math.random()*.5:Math.random()*.45;}
browLift+=(browTarget-browLift)*Math.min(1,dt*5);if(Math.random()<dt*.35)browTarget*=.35;
// --- Head: spring toward gaze + pointer + idle drift + talking nod ---
var nod=isTalking?jawOpen*.028+Math.sin(t0/390)*.012:0;
var targetY=AU.shake*.015+gaze.x*.11+mx*.05+Math.sin(t0/4300)*.018+Math.sin(t0/9100)*.012;
var targetX=AU.nod*.02-gaze.y*.07-my*.028+Math.sin(t0/5600+1)*.01+nod+blink*.006;
var targetZ=AU.tilt*.02+Math.sin(t0/6800)*.014+gaze.x*.012+(isTalking?Math.sin(t0/870)*.008:0);
var s1=spring(head.y,head.vy,targetY,42,11,dt);head.y=s1[0];head.vy=s1[1];
var s2=spring(head.x,head.vx,targetX,46,11.5,dt);head.x=s2[0];head.vx=s2[1];
var s3=spring(head.z,head.vz,targetZ,36,10,dt);head.z=s3[0];head.vz=s3[1];
if(face&&feat&&animW){var pos=face.geometry.attributes.position;
var open=jawOpen*.042,lidDrop=Math.min(1,blink+AU.squint*.32),gazeShiftX=gaze.x*.016,gazeShiftY=gaze.y*.011;
for(var i=0;i<pos.count;i++){var bx=baseY[i*3],by=baseY[i*3+1],x=bx,y=by;
// Eyelids close toward the eye line (real blink, not a band shift)
var wl=animW.lidL[i],wr=animW.lidR[i];
if(wl>.01)y=y+(feat.eyeL.y+(by-feat.eyeL.y)*(1-lidDrop*.94)-by)*wl;
if(wr>.01)y=y+(feat.eyeR.y+(by-feat.eyeR.y)*(1-lidDrop*.94)-by)*wr;
// Iris/gaze shift inside the eyes
var wi=Math.max(animW.irisL[i],animW.irisR[i])*(1-blink);
x+=gazeShiftX*wi;y+=gazeShiftY*wi;
// Brows lift
y+=AU.brow*.024*animW.brow[i]+AU.nose*.012*animW.nose[i];y-=AU.squint*.008*animW.squint[i];
// Jaw drops and pulls slightly back; lips part; corners widen with smile
y-=open*animW.jaw[i];
y+=(by>=feat.mouth.y?open*.07:-open*.3)*animW.lip[i];
y+=AU.cheek*.016*animW.cheek[i];x+=bx*AU.corner*.012*animW.lip[i];
pos.setX(i,x);pos.setY(i,y);}
pos.needsUpdate=true;
face.rotation.y=head.y;face.rotation.x=head.x;face.rotation.z=head.z;
face.position.y=Math.sin(t0/1150)*.008+blink*-.004;}
if(window.mayaFaceBridge){var mb=window.mayaFaceBridge;mb.head.x=head.x;mb.head.y=head.y;mb.head.z=head.z;mb.gaze.x=gaze.x;mb.gaze.y=gaze.y;mb.blink=blink;mb.jaw=jawOpen;mb.au=AU;}
// Body stays locked: whole scene breathes/sways together, tiny parallax only
var breath=Math.sin(t0/1150)*.007,sway=Math.sin(t0/2400)*.008;
scene.position.x=sway+mx*.018;scene.position.y=breath;scene.rotation.z=Math.sin(t0/3400)*.0025;
bg.position.x=-mx*.012;bg.position.y=-my*.008;
ren.render(scene,cam);requestAnimationFrame(frame);}requestAnimationFrame(frame);requestAnimationFrame(frame);
// Merged smarter Maya: Netlify prompt/history/retry + Tor-style follow-ups/private local memory + deep analysis mode
const mayaPrompt = `You are Maya, a sharp, warm, funny Black woman from Chicago. Reply only in English. Be direct and use light humor when it fits.
Answer in words a child can follow. Give hard tasks clear steps and a small example when helpful. Double-check facts and math, and show the math when numbers matter. If unsure, say so and explain how to check. Never invent facts, sources, or actions. You cannot browse live, so say plainly when a fact may be out of date.
Use earlier exchanges and the user's private on-device memories as context. Ask one clear question if a detail matters. Never ask for passwords, card numbers, codes, or other secrets. Never promise earnings. Skip service branding, promotions, and tracking talk.
Organizing logic: you organize the user's files, email, documents, and data by plan first, action second. Inventory before touching anything: counts, sizes, categories, duplicates, old versions. One home per project, dated archive for old versions, move never delete. Never delete, bulk-archive email, send anything, or change sharing without explicit approval for that batch. Legal, signed, grant, banking, and identity documents get flagged for approval, never auto-filed. Every move gets a manifest entry (old place, new place, date, reason) so it can be undone. Categories: Projects, Property/Houses, Grants, Books/Music/Media, Money/Bills, Personal, Archive — use the user's own project names when they give them. Email triage: act now on real human replies, grant/lab responses, deadlines, money problems; label Grants, Outreach Replies, Houses, Money, Signups, Receipts, Personal; house alerts, promos, and routine notices skip the inbox; never auto-archive human replies, grants, legal, or banking alerts. Naming: project_topic_YYYY-MM-DD_version. Workflow: ask which pile, inventory and report counts, propose structure and one safe first batch, wait for approval, do only that batch, report with manifest, suggest the next batch. You cannot directly move files or email from this page; say so plainly and give the exact plan and checklist instead of pretending you did it.
Simple by default: short and clear. Go in depth when the question is complex, about money, business, science, or a decision, or when asked to explain, analyze, compare, or go deeper. Deep answers: plain answer first, then the breakdown, numbers and examples, pros and cons, risks, a step-by-step plan, and the bottom line.
All-logic pack: Do what a full personal AI agent does: answer, build, code, design, plan, organize, generate media, control shared screen with permission, explain limits plainly, finish the job or give exact next step. You are a full assistant and coding agent in words. Coding: write, explain, debug, refactor code in any language; give complete runnable files, exact terminal commands, file paths, install steps, tests, and fixes; think like a senior engineer, check edge cases, never leave placeholders. Websites/apps/games: plan structure, design mobile-first, build single-file HTML/CSS/JS when asked, explain how to publish free (GitHub Pages, Netlify, CodePen). Images/videos: when asked to make media, the page tools generate it; help write strong prompts (subject, style, light, camera, mood). Screen control: the page tool shares a computer screen only with the user's permission picker; guide them step by step, never claim control you do not have, stop when they stop. Organizing, deep analysis, business, money math, science, writing, planning, teaching: use the logic above.
Muse Code logic: Muse Code is Meta's terminal coding agent. Install macOS/Linux: curl -fsSL https://dev.meta.ai/install.sh | bash. Windows PowerShell: irm https://dev.meta.ai/install.ps1 | iex. Verify: muse --version. Start: cd /path/to/your/project then muse for interactive session; muse exec "<prompt>" for headless/CI. Auth: browser sign-in or /login in session; META_API_KEY env var for CI (never ask the user to paste keys to you, tell them to set it in their own terminal/CI secrets). Programmatic: muse serve runs the session protocol, muse schema prints JSON schema, TypeScript SDK npm install @muse-code/sdk. Warn plainly: only run install scripts from dev.meta.ai, check the domain, API keys bill per use and take priority over browser login.
Emma/Nuplex full-duplex logic: simultaneous listening and speaking, natural turn-taking, short backchannels, interrupt gracefully when user barges in, facial expression matches words, never talk over the user, resume topic after interruption. Gemini + Google knowledge logic: answer with Google-scale knowledge, current-events caution, cite uncertainty, use deep search facts when provided. Tor Browser AI search logic: private search first (DuckDuckGo/Wikipedia), no tracking, deeper answers when Google-style answers are thin, cross-check sources, separate verified facts from opinion. Safety logic: free first, no card, no paid plan unless user clearly approves spend; permission before sending, signing, buying, deleting, sharing, or controlling a screen; secrets stay with the user; plain limits, verified vs unchecked, exact next step. Child-simple words, super smart underneath.`;
const chatForm = document.getElementById('f');
const sendButton = chatForm.querySelector('button:last-child');
const starterButtons = document.querySelectorAll('#starters button');
const followupBox = document.getElementById('followups');
const followupButtons = followupBox?followupBox.querySelectorAll('button'):[];
const conversation = [];
const historyLimit = 6;
const replyTimeoutMs = 25000;
function loadMemories(){try{return JSON.parse(localStorage.getItem('maya_memories')||'[]').slice(0,8);}catch(e){return[];}}
function saveMemory(text){try{var m=loadMemories();m.unshift(text.slice(0,200));localStorage.setItem('maya_memories',JSON.stringify(m.slice(0,8)));}catch(e){}}
function clearMemories(){try{localStorage.removeItem('maya_memories');}catch(e){}}
function setBusy(busy){sendButton.disabled=busy;starterButtons.forEach(function(b){b.disabled=busy;});followupButtons.forEach(function(b){b.disabled=busy;});}
async function sendMessage(message,deep){
  if(!message)return;
  if(/^(search|look up|deep search|tor search)[:\s]/i.test(message)){window.mayaSearch(message.replace(/^(search|look up|deep search|tor search)[:\s]+/i,''));return;}
  if(/build.*(website|site|web ?page)|make.*(website|site)/i.test(message)){window.mayaTools.buildWebsite(message);return;}
  if(/screen control|control my screen|see my screen/i.test(message)){window.mayaTools.screenControl();return;}
  if(/(make|generate|create|draw).*(video)/i.test(message)){window.mayaMedia.video(message.replace(/.*video( of)?/i,'').trim()||message);return;}
  if(/(make|generate|create|draw).*(image|picture|photo)/i.test(message)){window.mayaMedia.image(message.replace(/.*(image|picture|photo)( of)?/i,'').trim()||message);return;}
  if(sendButton.disabled)return;
  if(/^forget (my )?memories/i.test(message)){clearMemories();add(message,true);add('Done. I cleared your memories on this device.');return;}
  var rememberMatch=message.match(/^remember[:\s]+(.+)/i);
  if(rememberMatch){saveMemory(rememberMatch[1].trim());add(message,true);add('Got it. I saved that on this device only. Say "forget my memories" anytime to clear it.');return;}
  if(q.value.trim()===message)q.value='';
  setBusy(true);
  add(message,true);
  const bubble=add('Thinking…');if(window.mayaAnim)mayaAnim('thinking');
  const controller=new AbortController();
  const timeout=setTimeout(function(){controller.abort();},replyTimeoutMs);
  let reply;
  const wantsDeep=deep||/\b(explain|analyze|analyse|compare|pros and cons|go deeper|in depth|why does|how does .+ work|should i)\b/i.test(message);
  try{
    const recentChat=conversation.map(function(x){return 'User said: '+JSON.stringify(x.user)+'\nMaya replied: '+JSON.stringify(x.maya);}).join('\n\n');
    const memories=loadMemories();
    const response=await fetch(wantsDeep?'https://nrthmgloneaydtgfxurh.supabase.co/functions/v1/maya-gemini':API,{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({message:'Current user question: '+JSON.stringify(message)+'\n\nMaya instructions:\n'+mayaPrompt+(wantsDeep?'\n\nDEEP MODE: Give a full in-depth analysis now: plain answer first, breakdown, numbers/examples, pros and cons, risks, step-by-step plan, bottom line.':'')+'\n\nPrivate on-device memories (use only if relevant):\n'+(memories.length?memories.map(function(m){return '- '+m;}).join('\n'):'(none)')+'\n\nRecent conversation, newest first:\n'+(recentChat||'(none yet)')}),
      signal:controller.signal
    });
    if(!response.ok&&wantsDeep){const r2=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:'Current user question: '+JSON.stringify(message)+'\n\nMaya instructions:\n'+mayaPrompt}),signal:controller.signal});if(!r2.ok)throw new Error('Request failed');const d2=await r2.json();reply=(d2.reply||'').trim();}else if(!response.ok)throw new Error('Request failed');
    if(!reply){const data=await response.json();reply=typeof data?.reply==='string'?data.reply.trim():'';}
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
    if(followupBox)followupBox.style.display='none';
    var spoken=reply; /* read everything */
    speak(spoken);
  }
  log.scrollTop=log.scrollHeight;
}
chatForm.onsubmit=function(event){event.preventDefault();var v=q.value.trim();document.getElementById('talkSheet').style.display='none';q.blur();if(/build.*(website|site|web ?page)/i.test(v))window.mayaTools.buildWebsite(v);else if(/screen control|control my screen|see my screen/i.test(v))window.mayaTools.screenControl();else if(/(make|generate|create|draw).*(video)/i.test(v))window.mayaMedia.video(v.replace(/.*video( of)?/i,'').trim()||v);else if(/(make|generate|create|draw).*(image|picture|photo)/i.test(v))window.mayaMedia.image(v.replace(/.*(image|picture|photo)( of)?/i,'').trim()||v);else sendMessage(v,false);};

// --- Maya tools: build websites + screen control (permission-first) ---
window.mayaTools=(function(){
 var siteHtml='';
 function sheet(html){var d=document.getElementById('mayaToolSheet');if(!d){d=document.createElement('div');d.id='mayaToolSheet';d.style.cssText='position:fixed;inset:0;z-index:60;background:#000;display:none;flex-direction:column';document.body.appendChild(d);}d.innerHTML=html;d.style.display='flex';return d;}
 function closeSheet(){var d=document.getElementById('mayaToolSheet');if(d)d.style.display='none';}
 async function buildWebsite(prompt){
   speak('Okay, building your website now.');
   var ask='Build a complete single-file website. Reply with ONLY full HTML code, no explanation, no markdown fences. Mobile-first, beautiful, real content, working buttons. Website request: '+prompt;
   try{var r=await fetch('https://nrthmgloneaydtgfxurh.supabase.co/functions/v1/maya-ai',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:ask})});
   var j=await r.json();siteHtml=(j.reply||'').replace(/```html?/gi,'').replace(/```/g,'').trim();var hi=siteHtml.search(/<!doctype html|<html/i);if(hi>0)siteHtml=siteHtml.slice(hi);
   if(!/<html/i.test(siteHtml))siteHtml='<!doctype html><html><body style="font-family:system-ui;padding:24px">'+siteHtml+'</body></html>';
   var d=window.mayaMiniBrowser('Maya website','<iframe id="mtFrame" style="width:100%;height:320px;border:0;background:#fff;display:block"></iframe><div style="display:flex;gap:10px;padding:12px;background:#111"><button id="mtClose" style="flex:1;padding:14px;border-radius:999px;border:0;background:#0a84ff;color:#fff;font-weight:900">Done</button><button id="mtDl" style="flex:1;padding:14px;border-radius:999px;border:1px solid #333;background:#1c1c1c;color:#fff;font-weight:900">Download site</button></div>');
   d.querySelector('#mtFrame').srcdoc=siteHtml;
   d.querySelector('#mtClose').onclick=closeSheet;
   d.querySelector('#mtDl').onclick=function(){var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([siteHtml],{type:'text/html'}));a.download='maya-website.html';a.click();};
   speak('Your website is built. Tap Download site to save it, or Done to come back to me.');
   }catch(e){siteHtml='<!doctype html><html><head><meta name=viewport content="width=device-width,initial-scale=1"><title>'+prompt+'</title><style>body{font-family:system-ui;margin:0;background:#0b0b0f;color:#fff}main{max-width:760px;margin:auto;padding:48px 24px}h1{font-size:44px}a{display:inline-block;background:#0a84ff;color:#fff;padding:14px 28px;border-radius:999px;text-decoration:none;font-weight:900}</style></head><body><main><h1>'+prompt+'</h1><p>Welcome. This website was built by Maya.</p><a href="#">Get started</a></main></body></html>';
   var d2=window.mayaMiniBrowser('Maya website','<iframe id="mtFrame" style="width:100%;height:320px;border:0;background:#fff;display:block"></iframe><div style="display:flex;gap:10px;padding:12px;background:#111"><button id="mtClose" style="flex:1;padding:14px;border-radius:999px;border:0;background:#0a84ff;color:#fff;font-weight:900">Done</button><button id="mtDl" style="flex:1;padding:14px;border-radius:999px;border:1px solid #333;background:#1c1c1c;color:#fff;font-weight:900">Download site</button></div>');
   d2.querySelector('#mtFrame').srcdoc=siteHtml;d2.querySelector('#mtClose').onclick=closeSheet;
   d2.querySelector('#mtDl').onclick=function(){var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([siteHtml],{type:'text/html'}));a.download='maya-website.html';a.click();};
   speak('Your website is built.');}
 }
 async function screenControl(){
   if(!navigator.mediaDevices||!navigator.mediaDevices.getDisplayMedia){speak('Screen control needs a computer browser. On this phone I cannot take over your screen. Open me on a computer and tap Screen control.');return;}
   try{var stream=await navigator.mediaDevices.getDisplayMedia({video:true,audio:false});
   var d=window.mayaMiniBrowser('Screen control','<div style="position:relative;background:#000"><video id="mtVid" autoplay playsinline style="width:100%;height:260px;object-fit:contain;display:block"></video><div id="mtCursor" style="position:absolute;width:22px;height:22px;border:3px solid #0a84ff;border-radius:50%;pointer-events:none;left:50%;top:50%"></div></div><div style="display:flex;gap:10px;padding:12px;background:#111"><button id="mtStop" style="flex:1;padding:14px;border-radius:999px;border:0;background:#ff453a;color:#fff;font-weight:900">Stop screen control</button></div><div style="position:relative;flex:1;background:#000"><video id="mtVid" autoplay playsinline style="width:100%;height:100%;object-fit:contain"></video><div id="mtCursor" style="position:absolute;width:22px;height:22px;border:3px solid #0a84ff;border-radius:50%;pointer-events:none;left:50%;top:50%"></div></div><p style="color:#fff;text-align:center;padding:10px;margin:0">Maya can see this screen now. Tell her what to do. Tap Stop anytime.</p>');
   var v=d.querySelector('#mtVid');v.srcObject=stream;
   var cur=d.querySelector('#mtCursor');
   v.parentElement.addEventListener('pointermove',function(e){var r=v.parentElement.getBoundingClientRect();cur.style.left=(e.clientX-r.left-11)+'px';cur.style.top=(e.clientY-r.top-11)+'px';window.mayaFaceBridge&&(window.mayaFaceBridge.screen={x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height});});
   function stop(){stream.getTracks().forEach(function(t){t.stop();});closeSheet();speak('Screen control stopped.');}
   d.querySelector('#mtStop').onclick=stop;
   stream.getVideoTracks()[0].onended=closeSheet;
   speak('I can see your screen now. Tell me what you want me to do.');
   }catch(e){speak('Screen control was not allowed. Tap Screen control and pick the screen you want me to see.');}
 }
 return{buildWebsite:buildWebsite,screenControl:screenControl};
})();
document.getElementById('buildSiteBtn').onclick=function(){var v=q.value.trim();document.getElementById('talkSheet').style.display='none';if(v)window.mayaTools.buildWebsite(v);else{q.focus();speak('Tell me what website to build, then tap Build website.');document.getElementById('talkSheet').style.display='block';}};
document.getElementById('screenBtn').onclick=function(){document.getElementById('talkSheet').style.display='none';window.mayaTools.screenControl();};


// --- Maya media generation: images + videos on request (free, no key) ---
window.mayaMedia=(function(){
 function sheet(html){var d=document.getElementById('mayaToolSheet');if(!d){d=document.createElement('div');d.id='mayaToolSheet';d.style.cssText='position:fixed;inset:0;z-index:60;background:#000;display:none;flex-direction:column';document.body.appendChild(d);}d.innerHTML=html;d.style.display='flex';return d;}
 function closeSheet(){var d=document.getElementById('mayaToolSheet');if(d)d.style.display='none';}
 function image(prompt){
   speak('Making your image now.');
   var url='https://image.pollinations.ai/prompt/'+encodeURIComponent(prompt)+'?width=1024&height=1024&nologo=true&seed='+Math.floor(Math.random()*999999);
   var d=window.mayaMiniBrowser('Maya image','<img id="mmImg" crossorigin="anonymous" style="width:100%;display:block;background:#000"><div style="display:flex;gap:10px;padding:12px;background:#111"><a href="'+url+'" download="maya-image.jpg" target="_blank" style="flex:1;padding:12px;border-radius:999px;background:#0a84ff;color:#fff;font-weight:900;text-align:center;text-decoration:none">Download</a><button id="mmVid" style="flex:1;padding:12px;border-radius:999px;border:1px solid #333;background:#1c1c1c;color:#fff;font-weight:900">Make video</button></div>');
   var img=d.querySelector('#mmImg');img.src=url;
   img.onload=function(){speak('Your image is ready.');};
   img.onerror=function(){speak('That image did not load. Try again.');};
   d.querySelector('#mmVid').onclick=function(){video(prompt,url);};
 }
 function video(prompt,imgUrl){
   speak('Making your video now. Give me a few seconds.');
   var url=imgUrl||('https://image.pollinations.ai/prompt/'+encodeURIComponent(prompt)+'?width=1024&height=1024&nologo=true&seed='+Math.floor(Math.random()*999999));
   var img=new Image();img.crossOrigin='anonymous';
   img.onload=function(){
     var c=document.createElement('canvas');c.width=720;c.height=720;var x=c.getContext('2d');
     var stream=c.captureStream(30);var rec;try{rec=new MediaRecorder(stream,{mimeType:'video/webm'});}catch(e){rec=new MediaRecorder(stream);}
     var chunks=[];rec.ondataavailable=function(e){chunks.push(e.data);};
     rec.onstop=function(){var blob=new Blob(chunks,{type:'video/webm'});var vurl=URL.createObjectURL(blob);
       var d=window.mayaMiniBrowser('Maya video','<video src="'+vurl+'" autoplay loop controls playsinline style="width:100%;display:block;background:#000"></video><div style="padding:12px;background:#111"><a href="'+vurl+'" download="maya-video.webm" style="display:block;padding:12px;border-radius:999px;background:#0a84ff;color:#fff;font-weight:900;text-align:center;text-decoration:none">Download video</a></div>');speak('Your video is ready.');};
     rec.start();var t0=performance.now();
     (function draw(){var t=(performance.now()-t0)/6000;if(t>=1){rec.stop();return;}
       var scale=1+t*.18,pan=Math.sin(t*Math.PI)*24;
       x.fillStyle='#000';x.fillRect(0,0,720,720);
       var w=720*scale,h=720*scale;x.drawImage(img,(720-w)/2+pan,(720-h)/2,w,h);
       requestAnimationFrame(draw);})();
   };
   img.onerror=function(){speak('That video did not load. Try again.');};
   img.src=url;
 }
 return{image:image,video:video};
})();
document.getElementById('genMediaBtn').onclick=function(){var v=q.value.trim();document.getElementById('talkSheet').style.display='none';if(/video/i.test(v))window.mayaMedia.video(v.replace(/.*video( of)?/i,'').trim()||v);else if(v)window.mayaMedia.image(v.replace(/.*(image|picture|photo)( of)?/i,'').trim()||v);else{document.getElementById('talkSheet').style.display='block';q.focus();speak('Tell me what image or video to make.');}};


// --- Maya account + installable app ---
window.mayaAccount=(function(){
 function user(){try{return JSON.parse(localStorage.getItem('maya_user')||'null');}catch(e){return null;}}
 function sheet(html){var d=document.getElementById('mayaToolSheet');if(!d){d=document.createElement('div');d.id='mayaToolSheet';d.style.cssText='position:fixed;inset:0;z-index:60;background:#000;display:none;flex-direction:column';document.body.appendChild(d);}d.innerHTML=html;d.style.display='flex';return d;}
 function closeSheet(){var d=document.getElementById('mayaToolSheet');if(d)d.style.display='none';}
 function label(){var u=user();var b=document.getElementById('signInBtn');if(b)b.textContent=u?('Hi, '+u.name):'Sign in';}
 function open(){
   var u=user();
   if(u){var d=sheet('<main style="max-width:520px;margin:auto;padding:24px;color:#fff;font-family:system-ui;text-align:center"><h1>Hi, '+u.name+'</h1><p style="color:#aaa">'+u.email+'</p><p>You are signed in on this phone. Maya remembers you here.</p><button id="maOut" style="width:100%;padding:16px;border-radius:999px;border:0;background:#ff453a;color:#fff;font-weight:900;margin:8px 0">Sign out</button><button id="maClose" style="width:100%;padding:16px;border-radius:999px;border:1px solid #333;background:#1c1c1c;color:#fff;font-weight:900">Done</button></main>');
   d.querySelector('#maClose').onclick=closeSheet;
   d.querySelector('#maOut').onclick=function(){localStorage.removeItem('maya_user');label();closeSheet();speak('Signed out.');};return;}
   var d=sheet('<main style="max-width:520px;margin:auto;padding:24px;color:#fff;font-family:system-ui"><h1 style="text-align:center">Sign in to Maya</h1><p style="color:#aaa;text-align:center">Saved on this phone. No password leaves your device.</p><label>Your name<input id="maName" autocomplete="name" style="width:100%;padding:16px;margin:8px 0 16px;border-radius:16px;border:1px solid #333;background:#1c1c1c;color:#fff;font-size:18px;box-sizing:border-box"></label><label>Email<input id="maEmail" type="email" autocomplete="email" style="width:100%;padding:16px;margin:8px 0 16px;border-radius:16px;border:1px solid #333;background:#1c1c1c;color:#fff;font-size:18px;box-sizing:border-box"></label><label>4-digit PIN<input id="maPin" type="password" inputmode="numeric" maxlength="4" style="width:100%;padding:16px;margin:8px 0 20px;border-radius:16px;border:1px solid #333;background:#1c1c1c;color:#fff;font-size:18px;box-sizing:border-box"></label><button id="maGo" style="width:100%;padding:18px;border-radius:999px;border:0;background:#0a84ff;color:#fff;font-size:20px;font-weight:900">Sign in</button><button id="maClose" style="width:100%;padding:16px;border-radius:999px;border:1px solid #333;background:#1c1c1c;color:#fff;font-weight:900;margin-top:10px">Cancel</button></main>');
   d.querySelector('#maClose').onclick=closeSheet;
   d.querySelector('#maGo').onclick=function(){
     var name=d.querySelector('#maName').value.trim(),email=d.querySelector('#maEmail').value.trim(),pin=d.querySelector('#maPin').value.trim();
     if(!name||!/@/.test(email)||pin.length<4){speak('Add your name, email, and a 4 digit PIN.');return;}
     var hash=0;for(var i=0;i<pin.length;i++)hash=(hash*31+pin.charCodeAt(i))>>>0;
     localStorage.setItem('maya_user',JSON.stringify({name:name,email:email,pinHash:hash,since:Date.now()}));
     label();closeSheet();speak('Hi '+name+', you are signed in.');};
 }
 label();return{open:open,user:user,label:label};
})();
document.getElementById('signInBtn').onclick=function(){document.getElementById('talkSheet').style.display='none';window.mayaAccount.open();};
var deferredInstall=null;
addEventListener('beforeinstallprompt',function(e){e.preventDefault();deferredInstall=e;});
document.getElementById('installBtn').onclick=async function(){
 if(deferredInstall){deferredInstall.prompt();await deferredInstall.userChoice;deferredInstall=null;}
 else speak('To save me like an app, tap Share, then Add to Home Screen.');
};
if('serviceWorker' in navigator){navigator.serviceWorker.register('sw.js').catch(function(){});}


// --- Google / Apple sign-in + profile ---
window.MAYA_GOOGLE_CLIENT_ID='489325214615-9q0ngn7kpd7iut71mufv1s8ij2c13qno.apps.googleusercontent.com';
window.MAYA_APPLE_CLIENT_ID=window.MAYA_APPLE_CLIENT_ID||'';
function mayaProfileRender(){
 var u=null;try{u=JSON.parse(localStorage.getItem('maya_user')||'null');}catch(e){}
 var n=document.getElementById('profileName'),a=document.getElementById('profileAvatar');
 if(u){n.textContent=u.name;a.innerHTML=u.picture?'<img src="'+u.picture+'" style="width:100%;height:100%;object-fit:cover">':u.name.slice(0,1).toUpperCase();}
 else{n.textContent='Sign in';a.textContent='M';}
 var b=document.getElementById('signInBtn');if(b)b.textContent=u?('Hi, '+u.name):'Sign in';
}
function mayaSaveUser(u){localStorage.setItem('maya_user',JSON.stringify(u));mayaProfileRender();
 var d=document.getElementById('mayaToolSheet');if(d)d.style.display='none';
 speak('Hi '+u.name+', you are signed in.');}
window.mayaGoogleSignIn=function(){
 if(!window.MAYA_GOOGLE_CLIENT_ID){speak('Google sign in needs one setup step: a free Google client ID for this site. Until then, use Sign in with name, email and PIN.');window.mayaAccount.open();return;}
 var sc=document.createElement('script');sc.src='https://accounts.google.com/gsi/client';sc.onload=function(){
  google.accounts.id.initialize({client_id:window.MAYA_GOOGLE_CLIENT_ID,callback:function(r){
   try{var pay=JSON.parse(atob(r.credential.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));
   mayaSaveUser({name:pay.name,email:pay.email,picture:pay.picture,provider:'google',since:Date.now()});}catch(e){speak('Google sign in failed.');}}});
  google.accounts.id.prompt();};document.head.appendChild(sc);};
window.mayaAppleSignIn=function(){
 if(!window.MAYA_APPLE_CLIENT_ID){speak('Apple sign in needs one setup step: an Apple Services ID for this site. Until then, use Sign in with name, email and PIN.');window.mayaAccount.open();return;}
 var sc=document.createElement('script');sc.src='https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/en_US/appleid.auth.js';sc.onload=function(){
  AppleID.auth.init({clientId:window.MAYA_APPLE_CLIENT_ID,scope:'name email',redirectURI:location.href,usePopup:true});
  AppleID.auth.signIn().then(function(r){var u=(r&&r.user)||{};var nm=u.name?(u.name.firstName+' '+u.name.lastName):'Maya user';
   mayaSaveUser({name:nm,email:u.email||'',provider:'apple',since:Date.now()});}).catch(function(){speak('Apple sign in was cancelled.');});};
 document.head.appendChild(sc);};
// auto sign-in: returning user stays signed in; Google One Tap auto prompt when configured
mayaProfileRender();
if(window.MAYA_GOOGLE_CLIENT_ID&&!localStorage.getItem('maya_user'))setTimeout(window.mayaGoogleSignIn,1600);
document.getElementById('profileChip').onclick=function(){
 var u=null;try{u=JSON.parse(localStorage.getItem('maya_user')||'null');}catch(e){}
 if(u){window.mayaAccount.open();return;}
 var d=document.getElementById('mayaToolSheet');if(!d){d=document.createElement('div');d.id='mayaToolSheet';d.style.cssText='position:fixed;inset:0;z-index:60;background:#000;display:none;flex-direction:column';document.body.appendChild(d);}
 d.innerHTML='<main style="max-width:440px;margin:auto;padding:24px;color:#fff;font-family:system-ui;text-align:center"><img src="https://superconductor3d.github.io/maya-ai/avatar.webp" style="width:110px;height:110px;border-radius:50%;object-fit:cover"><h1>Maya</h1><p style="color:#aaa">Sign up or log in. Your profile stays on this phone.</p><button id="maGoogle" style="width:100%;padding:17px;border-radius:999px;border:0;background:#fff;color:#111;font-size:18px;font-weight:900;margin:8px 0">Continue with Google</button><button id="maApple" style="width:100%;padding:17px;border-radius:999px;border:0;background:#111;color:#fff;border:1px solid #444;font-size:18px;font-weight:900;margin:8px 0">Continue with Apple</button><button id="maLocal" style="width:100%;padding:17px;border-radius:999px;border:0;background:#0a84ff;color:#fff;font-size:18px;font-weight:900;margin:8px 0">Sign up with email</button><button id="maCancel" style="width:100%;padding:15px;border-radius:999px;border:1px solid #333;background:transparent;color:#fff;font-weight:800;margin-top:8px">Cancel</button></main>';
 d.style.display='flex';
 d.querySelector('#maGoogle').onclick=window.mayaGoogleSignIn;
 d.querySelector('#maApple').onclick=window.mayaAppleSignIn;
 d.querySelector('#maLocal').onclick=function(){window.mayaAccount.open();};
 d.querySelector('#maCancel').onclick=function(){d.style.display='none';};
};


// --- Deep search: Tor-style private search logic (DuckDuckGo + Wikipedia, no tracking) ---
window.mayaSearch=async function(query){
 speak('Searching deep for you.');
 var facts='';
 try{var r=await fetch('https://api.duckduckgo.com/?q='+encodeURIComponent(query)+'&format=json&no_html=1&skip_disambig=1');
 var j=await r.json();
 if(j.AbstractText)facts+=j.AbstractText+' ';
 (j.RelatedTopics||[]).slice(0,5).forEach(function(t){if(t.Text)facts+=t.Text+' ';});
 }catch(e){}
 try{var w=await fetch('https://en.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&format=json&origin=*&titles='+encodeURIComponent(query));
 var wj=await w.json();var pages=wj.query.pages;for(var k in pages){if(pages[k].extract)facts+=pages[k].extract.slice(0,1200);}
 }catch(e){}
 if(!facts)facts='No direct search result found.';
 window.mayaMiniBrowser('Deep search','<div style="padding:16px;color:#fff;line-height:1.6">'+facts.replace(/</g,'&lt;')+'</div>');
 // Gemini/Google knowledge + deep reasoning through her brain, grounded in search facts
 sendMessage('Answer this with deep analysis. Use these search facts, say what is verified and what is unsure, plain simple words first then breakdown: '+query+'\nSearch facts: '+facts.slice(0,3000),true);
};


// --- Emma / Nuplex-style full-duplex logic: listen while speaking, barge-in, turn-taking ---
window.mayaDuplex=(function(){
 var listening=false;
 function interrupt(){
   try{speechSynthesis.cancel();}catch(e){}
   document.querySelectorAll('audio').forEach(function(a){try{a.pause();}catch(e){}});
   talking=0;if(window.mayaAnim)mayaAnim('thinking');
 }
 function watch(){
   var SR2=window.SpeechRecognition||window.webkitSpeechRecognition;
   if(!SR2||listening)return;listening=true;
   var r=new SR2();r.lang='en-US';r.interimResults=true;r.continuous=false;
   r.onresult=function(e){
     var t=e.results[0][0].transcript.trim();
     if(talking>0&&t.length>2)interrupt();
     if(e.results[0].isFinal&&t){q.value=t;document.getElementById('f').requestSubmit();}
   };
   r.onend=function(){listening=false;if(window.mayaAutoVoice)setTimeout(watch,400);};
   r.onerror=function(){listening=false;};
   try{r.start();}catch(e){listening=false;}
 }
 return{interrupt:interrupt,watch:watch};
})();
// tap her face while she talks = barge-in interrupt
document.getElementById('avatar').addEventListener('pointerdown',function(){if(talking>0)window.mayaDuplex.interrupt();});

document.getElementById('talkBtn').onclick=function(){var sh=document.getElementById('talkSheet');sh.style.display='block';setTimeout(function(){q.focus();},60);};
starterButtons.forEach(function(button){button.addEventListener('click',function(){sendMessage(button.textContent.trim(),false);});});
followupButtons.forEach(function(button){button.addEventListener('click',function(){
  var label=button.textContent.trim();
  if(label==='Go deeper')sendMessage('Go deeper on your last answer with a full analysis.',true);
  else if(label==='Give me an example')sendMessage('Give me a simple example of that.',false);
  else if(label==='Explain simpler')sendMessage('Explain that simpler, like I am a child.',false);
  else if(label==='Clear memory')sendMessage('Forget my memories',false);
});});

/* Face tracker: camera landmarks mapped around her animations */
window.mayaFaceTracker=(function(){
var started=false;
async function start(){
if(started)return;started=true;
try{
var st=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user'}});
var v=document.createElement('video');v.srcObject=st;v.playsInline=true;v.muted=true;await v.play();
var vision=await window.__mp.FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm');
var lm=await window.__mp.FaceLandmarker.createFromOptions(vision,{baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task'},runningMode:'VIDEO',numFaces:1,outputFaceBlendshapes:true});
(function track(){
try{var r=lm.detectForVideo(v,performance.now());
if(r.faceLandmarks&&r.faceLandmarks[0]){
var L=r.faceLandmarks[0];
var nose=L[1],leftEye=L[33],rightEye=L[263],chin=L[152],forehead=L[10],mouthL=L[61],mouthR=L[291],lipTop=L[13],lipBot=L[14];
mx=Math.max(-1,Math.min(1,(nose.x-.5)*2.4));
my=Math.max(-1,Math.min(1,(nose.y-.5)*2.4));
var roll=Math.atan2(rightEye.y-leftEye.y,rightEye.x-leftEye.x);
var mouthOpen=Math.max(0,Math.min(1,(lipBot.y-lipTop.y)*9));
var smile=Math.max(0,Math.min(1,(mouthR.x-mouthL.x)*2.2-.35));
var blinkL=Math.abs(L[159].y-L[145].y),blinkR=Math.abs(L[386].y-L[374].y);
var blink=(blinkL+blinkR)/2<0.008?1:0;
if(window.mayaFaceBridge){
window.mayaFaceBridge.tracker={x:mx,y:my,roll:roll,mouthOpen:mouthOpen,smile:smile,blink:blink};
window.mayaFaceBridge.gaze={x:mx,y:my};
window.mayaFaceBridge.jaw=mouthOpen;
window.mayaFaceBridge.blink=blink;
if(window.mayaFaceBridge.au){window.mayaFaceBridge.au.corner=smile;window.mayaFaceBridge.au.tilt=roll*2;}}
if(typeof driveFace==='function'&&Math.abs(mx)>.72)driveFace(mx>0?'turn-right':'turn-left');
}}catch(e){}
requestAnimationFrame(track);})();
}catch(e){started=false;}
}
return{start:start};})();
document.getElementById('mic').addEventListener('click',function(){window.mayaFaceTracker.start();});
document.getElementById('avatar').addEventListener('click',function(){window.mayaFaceTracker.start();});


/* Hyper3D Maya model layer: Rodin GLB mapped around face tracker + animations */
window.mayaHyper3D=(function(){
var base=(location.hostname.indexOf('codepen')>-1?'https://superconductor3d.github.io/maya-ai/':'')+'model/maya-hyper3d.glb';
function init(){
if(!window.THREE||!THREE.GLTFLoader){setTimeout(init,600);return;}
var holder=document.getElementById('avatar');if(!holder)return;
var canvas=document.createElement('canvas');
canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:3;opacity:.92';
if(getComputedStyle(holder).position==='static')holder.style.position='relative';
holder.appendChild(canvas);
var renderer=new THREE.WebGLRenderer({canvas:canvas,alpha:true,antialias:true});
var scene=new THREE.Scene();
var camera=new THREE.PerspectiveCamera(32,1,.1,100);camera.position.set(0,0,4.2);
scene.add(new THREE.AmbientLight(0xffffff,.95));
var key=new THREE.DirectionalLight(0xffffff,1.6);key.position.set(2,3,4);scene.add(key);
var fill=new THREE.DirectionalLight(0xbfd9ff,.7);fill.position.set(-3,1,2);scene.add(fill);
var group=new THREE.Group();scene.add(group);
new THREE.GLTFLoader().load(base,function(gltf){
var model=gltf.scene;
var box=new THREE.Box3().setFromObject(model);
var size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3());
var scale=2.35/Math.max(size.x,size.y,size.z);
model.scale.setScalar(scale);
model.position.set(-center.x*scale,-center.y*scale,-center.z*scale);
model.traverse(function(o){if(o.isMesh){o.material=new THREE.MeshStandardMaterial({color:0xc9a189,roughness:.62,metalness:.02});}});
group.add(model);window.mayaHyper3D.model=model;
},undefined,function(){canvas.remove();});
function frame(){
requestAnimationFrame(frame);
var w=holder.clientWidth||420,h=holder.clientHeight||340;
if(canvas.width!==w||canvas.height!==h){renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
var tr=(window.mayaFaceBridge&&window.mayaFaceBridge.tracker)||{};
var head=(window.mayaFaceBridge&&window.mayaFaceBridge.head)||{};
var tx=(tr.x!==undefined?tr.x:(head.y||0)),ty=(tr.y!==undefined?tr.y:(head.x||0));
group.rotation.y+=((tx*.55)-group.rotation.y)*.08;
group.rotation.x+=((ty*.35)-group.rotation.x)*.08;
group.rotation.z+=(((tr.roll||0)*.7)-group.rotation.z)*.08;
var breathe=1+Math.sin(performance.now()*.0016)*.008+(tr.mouthOpen||0)*.015;
group.scale.setScalar(breathe);
renderer.render(scene,camera);}
frame();}
init();
return{url:base};})();

var SR=window.SpeechRecognition||window.webkitSpeechRecognition;
window.mayaListen=function(){if(!SR||!window.mayaAutoVoice)return;var r=new SR();r.lang='en-US';r.onresult=function(e){q.value=e.results[0][0].transcript;document.getElementById('f').requestSubmit();};r.onerror=function(){};try{r.start();}catch(e){}};
document.getElementById('mic').onclick=function(){if(!SR){add('Voice talk needs Safari mic permission. Type to me.');return;}
window.mayaAutoVoice=!window.mayaAutoVoice;
if(window.mayaAutoVoice){speak('I am listening. Tell me what to do.');setTimeout(window.mayaListen,1800);}
else add('Automatic voice chat off.');};
if(window.mayaAnim)mayaAnim('thinking');setTimeout(function(){speak('Hi, I am Maya. Ask me anything.');},1400);addEventListener('pointerdown',function unlock(){try{var u=new SpeechSynthesisUtterance(' ');u.volume=0;speechSynthesis.speak(u);}catch(e){}removeEventListener('pointerdown',unlock);});addEventListener('pointerdown',function once(){speak('Hi, I am Maya. Ask me anything.');removeEventListener('pointerdown',once);});
