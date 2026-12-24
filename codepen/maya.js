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
var audio=new Audio();audio.preload='auto';audio.crossOrigin='anonymous';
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
function play(bit,done,onStart){var called=false;var once=function(ok){if(called)return;called=true;done&&done(ok);};done=once;if(!bits[bit]){done(false);return;}
audio.src=base+bits[bit];audio.currentTime=0;audio.onplaying=function(){onStart&&onStart(audio);};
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
function say(text,done,onStart){ensureCtx();preload();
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
function playUrl(url,done,onStart){audio.src=url;audio.currentTime=0;audio.onplaying=function(){onStart&&onStart(audio);};
audio.onended=function(){done&&done(true);};
audio.onerror=function(){done&&done(false);};
var pr=audio.play();if(pr&&pr.catch)pr.catch(function(){done&&done(false);});}
function say(text,done){
if(/^hi,? i am maya\.? ask me anything\.?$/i.test(text.trim())){playUrl(base+'eleven-intro.mp3',done,onStart);return;}
fetch(ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:text})})
.then(function(r){if(!r.ok)throw new Error('voice');return r.blob();})
.then(function(blob){playUrl(URL.createObjectURL(blob),done,onStart);})
.catch(function(){done&&done(false);});}
return{say:say,audio:audio,voiceId:'Hi9SPYWyvm25a79TQP6q'};})();

window.mayaSpeakWithSuno=function(t,done,onStart){
 var bit=window.mayaSunoVoice&&mayaSunoVoice.match(t);
 if(bit&&(bit==='intro'||bit==='greeting')){
  mayaSunoVoice.play(bit,function(ok){if(ok)done(true);else window.mayaElevenVoice.say(t,done,onStart);},onStart);
 }else window.mayaElevenVoice.say(t,done,onStart);
};
window.mayaAutoVoice=false;
function originalSpeak(t){try{var u=new SpeechSynthesisUtterance(t);u.rate=.97;u.pitch=1.08;u.lang='en-US';
var vs=speechSynthesis.getVoices();var pick=vs.filter(function(v){return /^en[-_]US/i.test(v.lang)&&/female|samantha|zira|aria|jenny|google us english/i.test(v.name)})[0]||vs.filter(function(v){return /^en/i.test(v.lang)})[0];if(pick)u.voice=pick;
talking=0;if(window.mayaAnim)mayaAnim('thinking');if(window.mayaLipSync)mayaLipSync.prepare(t);blip();
u.onstart=function(){talking=600000;if(window.mayaAnim)mayaAnim('talking');if(window.mayaLipSync)mayaLipSync.startEstimated(t);};
u.onend=function(){talking=0;if(window.mayaLipSync)mayaLipSync.stop();if(window.mayaAnim)mayaAnim('thinking');if(window.mayaAutoVoice&&window.mayaListen)setTimeout(window.mayaListen,450);};
speechSynthesis.cancel();speechSynthesis.speak(u);}catch(e){}}
function speak(t){talking=0;if(window.mayaAnim)mayaAnim('thinking');if(window.mayaLipSync)mayaLipSync.prepare(t);blip();
window.mayaSpeakWithSuno(t,function(ok){talking=0;if(window.mayaLipSync)mayaLipSync.stop();if(window.mayaAnim)mayaAnim('thinking');if(ok){if(window.mayaAutoVoice&&window.mayaListen)setTimeout(window.mayaListen,450);}else originalSpeak(t);},function(audio){talking=600000;if(window.mayaAnim)mayaAnim('talking');if(window.mayaLipSync)mayaLipSync.startAudio(t,audio);});}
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
  function speak(t){talking=0;if(window.mayaAnim)mayaAnim('thinking');if(window.mayaLipSync)mayaLipSync.prepare(t);blip();
window.mayaSpeakWithSuno(t,function(ok){talking=0;if(window.mayaLipSync)mayaLipSync.stop();if(window.mayaAnim)mayaAnim('thinking');if(ok){if(window.mayaAutoVoice&&window.mayaListen)setTimeout(window.mayaListen,450);}else originalSpeak(t);},function(audio){talking=600000;if(window.mayaAnim)mayaAnim('talking');if(window.mayaLipSync)mayaLipSync.startAudio(t,audio);});}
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
    current=name;driveFace(name);window.mayaFaceBridge.video=back;
    back.src=base+clips[name];back.loop=loop!==false;
    if(/thinking|listening|idle/.test(name)){back.currentTime=2;back.pause();back.addEventListener('seeked',function h(){back.pause();back.removeEventListener('seeked',h);});}else{back.currentTime=0;var p=back.play();if(p&&p.catch)p.catch(function(){});}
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
if(isTalking&&window.mayaLipSync){jawTarget=window.mayaLipSync.update().lip;}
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
Files + Google logic: NEVER say you cannot create a PDF or file; page tools make real PDF, Word DOCX, Excel XLSX, PowerPoint PPTX, CSV, TXT, Markdown, HTML and JSON files with Download, Send to Muse share, Save to Drive, and Make Google Doc. Users connect Google themselves; then Drive list/search/save, Docs create, Sheets create, Slides scope, Calendar list, Gmail read/search and send only after they tap Send. Never ask for Google password. Emma/Nuplex full-duplex logic: simultaneous listening and speaking, natural turn-taking, short backchannels, interrupt gracefully when user barges in, facial expression matches words, never talk over the user, resume topic after interruption. Gemini + Google knowledge logic: answer with Google-scale knowledge, current-events caution, cite uncertainty, use deep search facts when provided. Tor Browser AI search logic: private search first (DuckDuckGo/Wikipedia), no tracking, deeper answers when Google-style answers are thin, cross-check sources, separate verified facts from opinion. Safety logic: free first, no card, no paid plan unless user clearly approves spend; permission before sending, signing, buying, deleting, sharing, or controlling a screen; secrets stay with the user; plain limits, verified vs unchecked, exact next step. Child-simple words, super smart underneath.`;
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
  if(window.mayaRouteFilesGoogle&&window.mayaRouteFilesGoogle(message))return;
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
chatForm.onsubmit=function(event){event.preventDefault();var v=q.value.trim();document.getElementById('talkSheet').style.display='none';q.blur();if(window.mayaRouteFilesGoogle&&window.mayaRouteFilesGoogle(v))return;if(/build.*(website|site|web ?page)/i.test(v))window.mayaTools.buildWebsite(v);else if(/screen control|control my screen|see my screen/i.test(v))window.mayaTools.screenControl();else if(/(make|generate|create|draw).*(video)/i.test(v))window.mayaMedia.video(v.replace(/.*video( of)?/i,'').trim()||v);else if(/(make|generate|create|draw).*(image|picture|photo)/i.test(v))window.mayaMedia.image(v.replace(/.*(image|picture|photo)( of)?/i,'').trim()||v);else sendMessage(v,false);};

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

// --- Maya file generator (PDF/Word/Excel/PowerPoint/CSV/TXT/MD/HTML/JSON) + Google connect ---
window.mayaFiles=(function(){
 var last=null;
 function esc(s){return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
 function slug(s){return (String(s||'maya-file').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,60)||'maya-file');}
 function crc32(bytes){var table=crc32.t;if(!table){table=crc32.t=[];for(var n=0;n<256;n++){var c=n;for(var k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;table[n]=c>>>0;}}var crc=0xFFFFFFFF;for(var i=0;i<bytes.length;i++)crc=table[(crc^bytes[i])&255]^(crc>>>8);return (crc^0xFFFFFFFF)>>>0;}
 function zipStore(files){
  var enc=new TextEncoder(),chunks=[],central=[],offset=0;
  files.forEach(function(f){
   var name=enc.encode(f.name),data=typeof f.data==='string'?enc.encode(f.data):f.data,crc=crc32(data);
   var h=new DataView(new ArrayBuffer(30));h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(8,0,true);h.setUint32(14,crc,true);h.setUint32(18,data.length,true);h.setUint32(22,data.length,true);h.setUint16(26,name.length,true);
   chunks.push(new Uint8Array(h.buffer),name,data);
   var c=new DataView(new ArrayBuffer(46));c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint32(16,crc,true);c.setUint32(20,data.length,true);c.setUint32(24,data.length,true);c.setUint16(28,name.length,true);c.setUint32(42,offset,true);
   central.push(new Uint8Array(c.buffer),name);offset+=30+name.length+data.length;
  });
  var centralSize=central.reduce(function(a,b){return a+b.length;},0);
  var end=new DataView(new ArrayBuffer(22));end.setUint32(0,0x06054b50,true);end.setUint16(8,files.length,true);end.setUint16(10,files.length,true);end.setUint32(12,centralSize,true);end.setUint32(16,offset,true);
  return new Blob(chunks.concat(central,[new Uint8Array(end.buffer)]),{type:'application/zip'});
 }
 function wrap(text,width){var out=[];String(text||'').split(/\n/).forEach(function(line){if(!line.trim()){out.push('');return;}var words=line.split(/\s+/),cur='';words.forEach(function(w){if((cur+' '+w).trim().length>width){out.push(cur);cur=w;}else cur=(cur+' '+w).trim();});if(cur)out.push(cur);});return out;}
 function pdfBlob(title,text){
  var lines=[title,''].concat(wrap(text,92)),pages=[];
  for(var i=0;i<lines.length;i+=46)pages.push(lines.slice(i,i+46));
  if(!pages.length)pages=[['']];
  var objects=[],offsets=[];
  function clean(s){return String(s).replace(/[^\x20-\x7E]/g,'-').replace(/\\/g,'\\\\').replace(/\(/g,'\\(').replace(/\)/g,'\\)');}
  objects[1]='<< /Type /Catalog /Pages 2 0 R >>';
  objects[2]='<< /Type /Pages /Kids ['+pages.map(function(_,i){return (4+i*2)+' 0 R';}).join(' ')+'] /Count '+pages.length+' >>';
  objects[3]='<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
  pages.forEach(function(page,pi){
   var content='BT /F1 12 Tf 54 742 Td 15 TL '+page.map(function(line,li){return (li?'T* ':'')+'('+clean(line)+') Tj';}).join(' ')+' ET';
   objects[4+pi*2]='<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents '+(5+pi*2)+' 0 R >>';
   objects[5+pi*2]='<< /Length '+content.length+' >>\nstream\n'+content+'\nendstream';
  });
  var pdf='%PDF-1.4\n';
  for(var n=1;n<objects.length;n++){offsets[n]=pdf.length;pdf+=n+' 0 obj\n'+objects[n]+'\nendobj\n';}
  var xref=pdf.length;pdf+='xref\n0 '+objects.length+'\n0000000000 65535 f \n';
  for(var m=1;m<objects.length;m++)pdf+=String(offsets[m]).padStart(10,'0')+' 00000 n \n';
  pdf+='trailer\n<< /Size '+objects.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF';
  return new Blob([pdf],{type:'application/pdf'});
 }
 function docxBlob(title,text){
  var paras=['# '+title].concat(String(text||'').split(/\n/));
  var body=paras.map(function(line){
   var style='',size=24,bold='';
   if(/^# /.test(line)){style='<w:pStyle w:val="Heading1"/>';size=36;bold='<w:b/>';line=line.slice(2);}
   else if(/^## /.test(line)){style='<w:pStyle w:val="Heading2"/>';size=30;bold='<w:b/>';line=line.slice(3);}
   else if(/^[-*] /.test(line))line='• '+line.slice(2);
   return '<w:p><w:pPr>'+style+'<w:spacing w:after="140"/></w:pPr><w:r><w:rPr>'+bold+'<w:sz w:val="'+size+'"/></w:rPr><w:t xml:space="preserve">'+esc(line)+'</w:t></w:r></w:p>';
  }).join('');
  var blob=zipStore([
   {name:'[Content_Types].xml',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>'},
   {name:'_rels/.rels',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'},
   {name:'word/_rels/document.xml.rels',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'},
   {name:'word/styles.xml',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:pPr><w:outlineLvl w:val="0"/></w:pPr></w:style><w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:pPr><w:outlineLvl w:val="1"/></w:pPr></w:style></w:styles>'},
   {name:'word/document.xml',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+body+'<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080"/></w:sectPr></w:body></w:document>'}
  ]);
  return new Blob([blob],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
 }
 function rowsFrom(text){
  var lines=String(text||'').split(/\n/).map(function(x){return x.trim();}).filter(function(x){return x&&!/^\|?[\s:|-]+\|?$/.test(x);});
  return lines.map(function(line){
   if(line.indexOf('|')>-1)return line.replace(/^\||\|$/g,'').split('|').map(function(x){return x.trim();});
   if(line.indexOf(',')>-1)return line.split(',').map(function(x){return x.trim().replace(/^"|"$/g,'');});
   return [line];
  });
 }
 function colName(n){var s='';n++;while(n){var r=(n-1)%26;s=String.fromCharCode(65+r)+s;n=Math.floor((n-1)/26);}return s;}
 function xlsxBlob(title,text){
  var rows=rowsFrom(text);if(!rows.length)rows=[[title]];
  var sheet=rows.map(function(row,ri){return '<row r="'+(ri+1)+'">'+row.map(function(cell,ci){
   var num=/^-?\d+(\.\d+)?$/.test(cell);
   return num?'<c r="'+colName(ci)+(ri+1)+'"><v>'+cell+'</v></c>':'<c r="'+colName(ci)+(ri+1)+'" t="inlineStr"><is><t>'+esc(cell)+'</t></is></c>';
  }).join('')+'</row>';}).join('');
  var blob=zipStore([
   {name:'[Content_Types].xml',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'},
   {name:'_rels/.rels',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'},
   {name:'xl/_rels/workbook.xml.rels',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'},
   {name:'xl/workbook.xml',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>'},
   {name:'xl/worksheets/sheet1.xml',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'+sheet+'</sheetData></worksheet>'}
  ]);
  return new Blob([blob],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
 }
 function pptxBlob(title,text){
  var chunks=String(text||'').split(/\n(?=## )/).filter(Boolean);
  if(!chunks.length)chunks=[text||title];
  var slides=[{title:title,body:'Made by Maya'}].concat(chunks.map(function(c){
   var lines=c.split(/\n/);return{title:(lines[0]||'Slide').replace(/^#+\s*/,''),body:lines.slice(1).join('\n')||lines[0]};
  })).slice(0,20);
  function slideXml(s){
   function box(id,name,x,y,cx,cy,txt,size){return '<p:sp><p:nvSpPr><p:cNvPr id="'+id+'" name="'+name+'"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="'+x+'" y="'+y+'"/><a:ext cx="'+cx+'" cy="'+cy+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr wrap="square"><a:normAutofit/></a:bodyPr><a:lstStyle/>'+String(txt).split(/\n/).map(function(line){return '<a:p><a:r><a:rPr lang="en-US" sz="'+size+'"/><a:t>'+esc(line.replace(/^[-*]\s*/,''))+'</a:t></a:r></a:p>';}).join('')+'</p:txBody></p:sp>';}
   return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>'+box(2,'Title',685800,457200,10820400,1143000,s.title,4000)+box(3,'Body',685800,1828800,10820400,4114800,s.body,2400)+'</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>';
  }
  var files=[
   {name:'[Content_Types].xml',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>'+slides.map(function(_,i){return '<Override PartName="/ppt/slides/slide'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>';}).join('')+'</Types>'},
   {name:'_rels/.rels',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/></Relationships>'},
   {name:'ppt/_rels/presentation.xml.rels',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>'+slides.map(function(_,i){return '<Relationship Id="rId'+(i+2)+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide'+(i+1)+'.xml"/>';}).join('')+'</Relationships>'},
   {name:'ppt/presentation.xml',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>'+slides.map(function(_,i){return '<p:sldId id="'+(256+i)+'" r:id="rId'+(i+2)+'"/>';}).join('')+'</p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/></p:presentation>'},
   {name:'ppt/slideMasters/slideMaster1.xml',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" cy="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>'},
   {name:'ppt/slideMasters/_rels/slideMaster1.xml.rels',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/></Relationships>'},
   {name:'ppt/slideLayouts/slideLayout1.xml',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank"><p:cSld name="Blank"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>'},
   {name:'ppt/slideLayouts/_rels/slideLayout1.xml.rels',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>'},
   {name:'ppt/theme/theme1.xml',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Maya"><a:themeElements><a:clrScheme name="Maya"><a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="1F497D"/></a:dk2><a:lt2><a:srgbClr val="EEECE1"/></a:lt2><a:accent1><a:srgbClr val="4F81BD"/></a:accent1><a:accent2><a:srgbClr val="C0504D"/></a:accent2><a:accent3><a:srgbClr val="9BBB59"/></a:accent3><a:accent4><a:srgbClr val="8064A2"/></a:accent4><a:accent5><a:srgbClr val="4BACC6"/></a:accent5><a:accent6><a:srgbClr val="F79646"/></a:accent6><a:hlink><a:srgbClr val="0000FF"/></a:hlink><a:folHlink><a:srgbClr val="800080"/></a:folHlink></a:clrScheme><a:fontScheme name="Maya"><a:majorFont><a:latin typeface="Calibri"/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/></a:minorFont></a:fontScheme><a:fmtScheme name="Maya"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>'}
  ];
  slides.forEach(function(s,i){
   files.push({name:'ppt/slides/slide'+(i+1)+'.xml',data:slideXml(s)});
   files.push({name:'ppt/slides/_rels/slide'+(i+1)+'.xml.rels',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/></Relationships>'});
  });
  return new Blob([zipStore(files)],{type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'});
 }
 function makeBlob(type,title,text){
  if(type==='pdf')return pdfBlob(title,text);
  if(type==='docx')return docxBlob(title,text);
  if(type==='xlsx')return xlsxBlob(title,text);
  if(type==='pptx')return pptxBlob(title,text);
  if(type==='csv')return new Blob([rowsFrom(text).map(function(r){return r.map(function(c){return '"'+String(c).replace(/"/g,'""')+'"';}).join(',');}).join('\n')],{type:'text/csv'});
  if(type==='html')return new Blob(['<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+'</title><style>body{font-family:system-ui;max-width:760px;margin:auto;padding:28px;line-height:1.6;white-space:pre-wrap}</style></head><body><h1>'+esc(title)+'</h1>'+esc(text)+'</body></html>'],{type:'text/html'});
  if(type==='json'){var obj;try{obj=JSON.parse(text);}catch(e){obj={title:title,content:text};}return new Blob([JSON.stringify(obj,null,2)],{type:'application/json'});}
  if(type==='md')return new Blob(['# '+title+'\n\n'+text],{type:'text/markdown'});
  return new Blob([title+'\n\n'+text],{type:'text/plain'});
 }
 function typeFrom(prompt){
  var p=String(prompt).toLowerCase();
  if(/\bpdf\b/.test(p))return'pdf';
  if(/\b(word|docx|document|doc)\b/.test(p))return'docx';
  if(/\b(excel|xlsx|spreadsheet|sheet)\b/.test(p))return'xlsx';
  if(/\b(powerpoint|pptx|presentation|slides?)\b/.test(p))return'pptx';
  if(/\bcsv\b/.test(p))return'csv';
  if(/\bhtml\b/.test(p))return'html';
  if(/\bjson\b/.test(p))return'json';
  if(/\b(markdown|md)\b/.test(p))return'md';
  return'txt';
 }
 async function contentFor(prompt,type){
  var instruction='Create the full content for a '+type.toUpperCase()+' file. Reply with ONLY the file content, no explanation. First line is a clear title. Use ## headings and - bullets where helpful. '+(type==='xlsx'||type==='csv'?'Use a simple comma-separated table with a header row after the title. ':'')+(type==='pptx'?'Use ## for each slide title, short bullets under each. ':'')+'Request: '+prompt;
  var r=await fetch('https://nrthmgloneaydtgfxurh.supabase.co/functions/v1/maya-ai',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:instruction})});
  var j=await r.json();var text=(j.reply||'').replace(/```[a-z]*\n?/gi,'').replace(/```/g,'').trim();
  if(!text)throw new Error('empty');
  var lines=text.split(/\n/);var title=lines[0].replace(/^#+\s*/,'').slice(0,90)||'Maya file';
  return{title:title,text:lines.slice(1).join('\n').trim()||text};
 }
 function showFile(file,title,text){
  last={file:file,title:title,text:text};
  var url=URL.createObjectURL(file);
  var d=window.mayaMiniBrowser('Maya file','<div style="padding:16px;color:#fff"><b style="font-size:19px">'+esc(file.name)+'</b><div style="color:#aaa;margin:6px 0 12px">'+Math.max(1,Math.round(file.size/1024))+' KB · ready</div><div style="max-height:180px;overflow:auto;white-space:pre-wrap;background:#0d0d0d;border:1px solid #333;border-radius:14px;padding:12px;line-height:1.5">'+esc((title+'\n\n'+text).slice(0,4000))+'</div><div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:12px"><a href="'+url+'" download="'+esc(file.name)+'" style="padding:14px;border-radius:999px;background:#0a84ff;color:#fff;font-weight:900;text-align:center;text-decoration:none">Download</a><button id="mfShare" style="padding:14px;border-radius:999px;border:0;background:#32d74b;color:#062b12;font-weight:900">Send to Muse</button><button id="mfDrive" style="padding:14px;border-radius:999px;border:1px solid #333;background:#1c1c1c;color:#fff;font-weight:900">Save to Drive</button><button id="mfDoc" style="padding:14px;border-radius:999px;border:1px solid #333;background:#1c1c1c;color:#fff;font-weight:900">Make Google Doc</button></div><p style="color:#aaa;line-height:1.45">Send to Muse opens your phone share sheet — pick Muse / Messages to drop this file into the message section.</p></div>');
  d.querySelector('#mfShare').onclick=async function(){
   try{
    if(navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file],title:title,text:'Maya made this file: '+file.name});speak('File sent to your share sheet.');}
    else{var a=document.createElement('a');a.href=url;a.download=file.name;a.click();speak('Share is not available here, so I downloaded it. Attach it in the Muse message section.');}
   }catch(e){if(e.name!=='AbortError')speak('Sharing did not finish. Tap Download, then attach it in Muse.');}
  };
  d.querySelector('#mfDrive').onclick=function(){window.mayaGoogle.saveToDrive(file);};
  d.querySelector('#mfDoc').onclick=function(){window.mayaGoogle.createDoc(title,text);};
 }
 async function generate(prompt,forcedType){
  var type=forcedType||typeFrom(prompt);
  speak('Making your '+type.toUpperCase()+' file now.');
  add(prompt,true);
  try{
   var c=await contentFor(prompt,type);
   var blob=makeBlob(type,c.title,c.text);
   var file=new File([blob],slug(c.title)+'.'+type,{type:blob.type});
   showFile(file,c.title,c.text);
   speak('Your '+type.toUpperCase()+' file is ready. Download it, save it to Drive, make a Google Doc, or tap Send to Muse.');
  }catch(e){
   var title='Maya file',text=prompt;
   var blob2=makeBlob(type,title,text);
   showFile(new File([blob2],slug(title)+'.'+type,{type:blob2.type}),title,text);
   speak('I made the file from your words. My writing brain did not answer, so check it before you use it.');
  }
 }
 function menu(prompt){
  var types=[['pdf','PDF'],['docx','Word'],['xlsx','Excel'],['pptx','PowerPoint'],['csv','CSV'],['txt','Text'],['md','Markdown'],['html','HTML'],['json','JSON']];
  var d=window.mayaMiniBrowser('Make a file','<div style="padding:16px;color:#fff"><b>What file do you need?</b><p style="color:#aaa">Type or say what goes in it, then pick a type. Or say: “Make a PDF about…”</p><div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px">'+types.map(function(t){return '<button data-type="'+t[0]+'" style="padding:15px 6px;border-radius:16px;border:1px solid #333;background:#1c1c1c;color:#fff;font-weight:900">'+t[1]+'</button>';}).join('')+'</div></div>');
  d.querySelectorAll('button[data-type]').forEach(function(b){b.onclick=function(){
   var p=(q.value||'').trim()||prompt;
   if(!p){document.getElementById('talkSheet').style.display='block';q.focus();speak('Tell me what goes in the '+b.textContent+' file, then tap Files again.');return;}
   document.getElementById('talkSheet').style.display='none';generate(p,b.dataset.type);
  };});
 }
 return{generate:generate,menu:menu,makeBlob:makeBlob,last:function(){return last;},showFile:showFile};
})();

window.mayaGoogle=(function(){
 var token='',expires=0;
 var CORE='openid email profile https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/documents https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/presentations https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/calendar.events';
 var GMAIL='openid email profile https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.send';
 function esc(s){return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
 function loadGis(){return new Promise(function(resolve,reject){
  if(window.google&&google.accounts&&google.accounts.oauth2)return resolve();
  var sc=document.createElement('script');sc.src='https://accounts.google.com/gsi/client';sc.onload=resolve;sc.onerror=reject;document.head.appendChild(sc);
 });}
 async function connect(scope){
  await loadGis();
  return new Promise(function(resolve,reject){
   var client=google.accounts.oauth2.initTokenClient({client_id:window.MAYA_GOOGLE_CLIENT_ID,scope:scope||CORE,callback:function(r){
    if(r.error)return reject(new Error(r.error));
    token=r.access_token;expires=Date.now()+(r.expires_in||3600)*1000;
    sessionStorage.setItem('maya_google_token',token);sessionStorage.setItem('maya_google_expires',String(expires));
    resolve(token);
   }});
   client.requestAccessToken({prompt:token?'':'consent'});
  });
 }
 async function ensure(scope){
  token=token||sessionStorage.getItem('maya_google_token')||'';
  expires=expires||Number(sessionStorage.getItem('maya_google_expires')||0);
  if(token&&Date.now()<expires-60000)return token;
  return connect(scope);
 }
 async function api(url,options,scope){
  var t=await ensure(scope);options=options||{};options.headers=Object.assign({},options.headers||{},{Authorization:'Bearer '+t});
  var r=await fetch(url,options);var j=await r.json().catch(function(){return{};});
  if(!r.ok)throw new Error((j.error&&j.error.message)||('Google error '+r.status));
  return j;
 }
 function card(title,html){return window.mayaMiniBrowser(title,'<div style="padding:16px;color:#fff;line-height:1.55">'+html+'</div>');}
 function fail(e){card('Google','<b>That did not finish.</b><p style="color:#aaa">'+esc(e.message||e)+'</p><p style="color:#aaa">Tap Connect Google and allow access, then try again.</p>');speak('Google did not finish. Connect Google and allow access, then try again.');}
 async function connectCard(){
  var d=card('Connect Google','<b>Connect your Google account</b><p style="color:#aaa">Drive, Docs, Sheets, Slides, Calendar, and Gmail. Google asks you first. Maya never sees your password.</p><div style="display:grid;gap:10px"><button id="mgCore" style="padding:16px;border-radius:999px;border:0;background:#fff;color:#111;font-weight:900">Connect Drive / Docs / Sheets / Calendar</button><button id="mgGmail" style="padding:16px;border-radius:999px;border:0;background:#0a84ff;color:#fff;font-weight:900">Connect Gmail</button><button id="mgDrive" style="padding:14px;border-radius:999px;border:1px solid #333;background:#1c1c1c;color:#fff;font-weight:900">Show my Drive files</button><button id="mgInbox" style="padding:14px;border-radius:999px;border:1px solid #333;background:#1c1c1c;color:#fff;font-weight:900">Show my Gmail</button><button id="mgCal" style="padding:14px;border-radius:999px;border:1px solid #333;background:#1c1c1c;color:#fff;font-weight:900">Show my calendar</button></div>');
  d.querySelector('#mgCore').onclick=async function(){try{await connect(CORE);speak('Google is connected. Drive, Docs, Sheets, Slides, and Calendar are ready.');card('Google connected','<b>Connected ✅</b><p style="color:#aaa">Say “show my Drive files”, “make a Google Doc”, or “show my calendar”.</p>');}catch(e){fail(e);}};
  d.querySelector('#mgGmail').onclick=async function(){try{await connect(GMAIL);speak('Gmail is connected.');inbox('');}catch(e){fail(e);}};
  d.querySelector('#mgDrive').onclick=function(){driveList('');};
  d.querySelector('#mgInbox').onclick=function(){inbox('');};
  d.querySelector('#mgCal').onclick=function(){calendar();};
 }
 async function driveList(query){
  try{
   speak('Opening your Drive.');
   var qy=query?"name contains '"+query.replace(/'/g,"\\'")+"' and trashed=false":'trashed=false';
   var j=await api('https://www.googleapis.com/drive/v3/files?pageSize=20&orderBy=modifiedTime desc&fields=files(id,name,mimeType,modifiedTime,webViewLink)&q='+encodeURIComponent(qy));
   var files=j.files||[];
   card('Google Drive',files.length?files.map(function(f){return '<p><a href="'+esc(f.webViewLink||'#')+'" target="_blank" style="color:#0a84ff;font-weight:800">'+esc(f.name)+'</a><br><span style="color:#aaa">'+esc(f.mimeType.replace('application/vnd.google-apps.','Google '))+'</span></p>';}).join(''):'No files found.');
   speak('Here are your Drive files.');
  }catch(e){fail(e);}
 }
 async function saveToDrive(file){
  try{
   speak('Saving to your Drive.');
   var meta={name:file.name,mimeType:file.type};
   var form=new FormData();form.append('metadata',new Blob([JSON.stringify(meta)],{type:'application/json'}));form.append('file',file);
   var j=await api('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink',{method:'POST',body:form});
   card('Saved to Drive','<b>'+esc(j.name)+'</b><p><a href="'+esc(j.webViewLink||'#')+'" target="_blank" style="color:#0a84ff;font-weight:900">Open in Drive</a></p>');
   speak('Saved to your Google Drive.');
  }catch(e){fail(e);}
 }
 async function createDoc(title,text){
  try{
   speak('Making your Google Doc.');
   var doc=await api('https://docs.googleapis.com/v1/documents',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({title:title||'Maya document'})});
   await api('https://docs.googleapis.com/v1/documents/'+doc.documentId+':batchUpdate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({requests:[{insertText:{location:{index:1},text:(title||'Maya document')+'\n\n'+(text||'')}}]})});
   card('Google Doc ready','<b>'+esc(title)+'</b><p><a href="https://docs.google.com/document/d/'+doc.documentId+'/edit" target="_blank" style="color:#0a84ff;font-weight:900">Open Google Doc</a></p>');
   speak('Your Google Doc is ready.');
  }catch(e){fail(e);}
 }
 async function createSheet(title,text){
  try{
   var rows=String(text||'').split(/\n/).filter(Boolean).map(function(line){return line.split(',').map(function(x){return x.trim();});});
   var sheet=await api('https://sheets.googleapis.com/v4/spreadsheets',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({properties:{title:title||'Maya sheet'}})});
   if(rows.length)await api('https://sheets.googleapis.com/v4/spreadsheets/'+sheet.spreadsheetId+'/values/A1?valueInputOption=USER_ENTERED',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({values:rows})});
   card('Google Sheet ready','<p><a href="'+esc(sheet.spreadsheetUrl)+'" target="_blank" style="color:#0a84ff;font-weight:900">Open Google Sheet</a></p>');
   speak('Your Google Sheet is ready.');
  }catch(e){fail(e);}
 }
 function header(msg,name){var h=((msg.payload||{}).headers||[]).find(function(x){return x.name.toLowerCase()===name;});return h?h.value:'';}
 async function inbox(query){
  try{
   speak('Opening your Gmail.');
   var j=await api('https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=10'+(query?'&q='+encodeURIComponent(query):''),{},GMAIL);
   var ids=(j.messages||[]).map(function(m){return m.id;});
   if(!ids.length){card('Gmail','No email found.');speak('No email found.');return;}
   var msgs=[];
   for(var i=0;i<ids.length;i++)msgs.push(await api('https://gmail.googleapis.com/gmail/v1/users/me/messages/'+ids[i]+'?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date',{},GMAIL));
   card('Gmail',msgs.map(function(m){return '<p><b>'+esc(header(m,'subject')||'(no subject)')+'</b><br><span style="color:#aaa">'+esc(header(m,'from'))+'</span><br>'+esc(m.snippet||'')+'</p>';}).join(''));
   speak('Here is your email.');
  }catch(e){fail(e);}
 }
 function emailForm(to,subject,body){
  var d=card('Send email','<label style="color:#aaa">To</label><input id="mgTo" value="'+esc(to||'')+'" style="width:100%;margin:6px 0 12px;background:#0d0d0d;border:1px solid #333;color:#fff;border-radius:14px;padding:14px"><label style="color:#aaa">Subject</label><input id="mgSubject" value="'+esc(subject||'')+'" style="width:100%;margin:6px 0 12px;background:#0d0d0d;border:1px solid #333;color:#fff;border-radius:14px;padding:14px"><label style="color:#aaa">Message</label><textarea id="mgBody" rows="6" style="width:100%;margin:6px 0 12px;background:#0d0d0d;border:1px solid #333;color:#fff;border-radius:14px;padding:14px">'+esc(body||'')+'</textarea><button id="mgSend" style="width:100%;padding:16px;border-radius:999px;border:0;background:#0a84ff;color:#fff;font-weight:900">Send this email</button><p style="color:#aaa">Nothing sends until you tap Send.</p>');
  d.querySelector('#mgSend').onclick=async function(){
   try{
    var raw='To: '+d.querySelector('#mgTo').value+'\r\nSubject: '+d.querySelector('#mgSubject').value+'\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n'+d.querySelector('#mgBody').value;
    var encoded=btoa(unescape(encodeURIComponent(raw))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
    await api('https://gmail.googleapis.com/gmail/v1/users/me/messages/send',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({raw:encoded})},GMAIL);
    card('Email sent','<b>Sent ✅</b>');speak('Email sent.');
   }catch(e){fail(e);}
  };
 }
 async function calendar(){
  try{
   var now=new Date().toISOString();
   var j=await api('https://www.googleapis.com/calendar/v3/calendars/primary/events?singleEvents=true&orderBy=startTime&maxResults=10&timeMin='+encodeURIComponent(now));
   var items=j.items||[];
   card('Calendar',items.length?items.map(function(e){var when=(e.start&&(e.start.dateTime||e.start.date))||'';return '<p><b>'+esc(e.summary||'(no title)')+'</b><br><span style="color:#aaa">'+esc(when?new Date(when).toLocaleString():when)+'</span></p>';}).join(''):'Nothing coming up.');
   speak('Here is your calendar.');
  }catch(e){fail(e);}
 }
 return{connect:connect,connectCard:connectCard,driveList:driveList,saveToDrive:saveToDrive,createDoc:createDoc,createSheet:createSheet,inbox:inbox,emailForm:emailForm,calendar:calendar};
})();

window.mayaRouteFilesGoogle=function(message){
 var m=String(message||'');
 if(/connect (my )?google|connect (my )?(gmail|drive|docs|email)/i.test(m)){add(m,true);window.mayaGoogle.connectCard();return true;}
 if(/show (my )?(drive|google drive)|search (my )?drive/i.test(m)){add(m,true);window.mayaGoogle.driveList(m.replace(/.*(drive|for)\s*/i,'').trim());return true;}
 if(/show (my )?(gmail|email|inbox)|check (my )?(gmail|email|inbox)|search (my )?(gmail|email)/i.test(m)){add(m,true);window.mayaGoogle.inbox(/search/i.test(m)?m.replace(/.*(email|gmail)( for)?\s*/i,'').trim():'');return true;}
 if(/send (an )?email|write (an )?email/i.test(m)){add(m,true);var to=(m.match(/[\w.+-]+@[\w-]+\.[\w.-]+/)||[''])[0];window.mayaGoogle.emailForm(to,'',m);return true;}
 if(/show (my )?calendar|what.*on my calendar/i.test(m)){add(m,true);window.mayaGoogle.calendar();return true;}
 if(/google doc/i.test(m)&&/(make|create|write|turn|save)/i.test(m)){
  add(m,true);var last=window.mayaFiles.last();
  if(last)window.mayaGoogle.createDoc(last.title,last.text);
  else window.mayaFiles.generate(m,'docx');
  return true;
 }
 if(/(make|generate|create|write|build|give me).*\b(pdf|word|docx|document|excel|xlsx|spreadsheet|powerpoint|pptx|presentation|slides?|csv|text file|markdown|html file|json file)\b/i.test(m)||/\bas a (pdf|word|docx|excel|xlsx|powerpoint|pptx|csv)\b/i.test(m)){
  window.mayaFiles.generate(m);return true;
 }
 return false;
};
(function(){
 var filesBtn=document.getElementById('filesBtn');
 if(filesBtn)filesBtn.onclick=function(){document.getElementById('talkSheet').style.display='none';window.mayaFiles.menu((q.value||'').trim());};
 var googleBtn=document.getElementById('googleBtn');
 if(googleBtn)googleBtn.onclick=function(){document.getElementById('talkSheet').style.display='none';window.mayaGoogle.connectCard();};
})();

// --- Maya small browser window inside her message feed ---
window.mayaBrowser=function(input){
 var raw=String(input||'').trim();
 var url=/^https?:\/\//i.test(raw)?raw:(/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(raw)?'https://'+raw:'https://duckduckgo.com/?q='+encodeURIComponent(raw||'Maya AI'));
 var d=window.mayaMiniBrowser('Maya browser',
  '<div style="display:flex;gap:8px;padding:10px;background:#111"><input id="mbUrl" value="'+url.replace(/"/g,'&quot;')+'" style="flex:1;min-width:0;background:#0d0d0d;border:1px solid #333;color:#fff;border-radius:999px;padding:11px 14px"><button id="mbGo" style="border:0;border-radius:999px;background:#0a84ff;color:#fff;font-weight:900;padding:0 18px">Go</button></div>'+
  '<iframe id="mbFrame" src="'+url.replace(/"/g,'&quot;')+'" sandbox="allow-scripts allow-same-origin allow-forms allow-popups" style="width:100%;height:340px;border:0;background:#fff;display:block"></iframe>'+
  '<div style="display:flex;gap:10px;padding:12px;background:#111"><a id="mbOpen" href="'+url.replace(/"/g,'&quot;')+'" target="_blank" style="flex:1;padding:13px;border-radius:999px;background:#0a84ff;color:#fff;font-weight:900;text-align:center;text-decoration:none">Open full</a><button id="mbReload" style="flex:1;padding:13px;border-radius:999px;border:1px solid #333;background:#1c1c1c;color:#fff;font-weight:900">Reload</button></div>'+
  '<p style="color:#aaa;padding:0 14px 12px;margin:0;line-height:1.45">Some sites block small windows. If it stays blank, tap Open full.</p>');
 function go(){
  var v=d.querySelector('#mbUrl').value.trim();
  var next=/^https?:\/\//i.test(v)?v:(/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(v)?'https://'+v:'https://duckduckgo.com/?q='+encodeURIComponent(v));
  d.querySelector('#mbUrl').value=next;d.querySelector('#mbFrame').src=next;d.querySelector('#mbOpen').href=next;
 }
 d.querySelector('#mbGo').onclick=go;
 d.querySelector('#mbUrl').onkeydown=function(e){if(e.key==='Enter')go();};
 d.querySelector('#mbReload').onclick=function(){var f=d.querySelector('#mbFrame');f.src=f.src;};
 speak('Browser is open in my message feed.');
 return d;
};
(function(){
 var oldRoute=window.mayaRouteFilesGoogle;
 window.mayaRouteFilesGoogle=function(message){
  var m=String(message||'');
  if(/^(open|show|browse|go to)\s+(the\s+)?(browser|website|site|page)\b/i.test(m)||/^open\s+https?:\/\//i.test(m)||/^browse\s+/i.test(m)){
   add(m,true);
   window.mayaBrowser(m.replace(/^(open|show|browse|go to)\s+(the\s+)?(browser|website|site|page)?\s*/i,'').trim());
   return true;
  }
  return oldRoute?oldRoute(message):false;
 };
 var b=document.getElementById('browserBtn');
 if(b)b.onclick=function(){document.getElementById('talkSheet').style.display='none';window.mayaBrowser((q.value||'').trim());};
})();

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


/* Maya precise lip sync: calm closed mouth when silent; while voice plays,
   words are chopped into visemes and composited into the Hyper3D mouth warp,
   gated by the real audio amplitude so pauses close her lips. */
window.mayaLipSync=(function(){
 var active=false,text='',timeline=[],audio=null,ctx=null,analyser=null,source=null,data=null;
 var lip=0,viseme=0,word='',startedAt=0,estimatedMs=0,amp=0;
 var OPEN={0:0,1:0.02,2:1,3:0.55,4:0.35,5:0.28}; // rest closed open round wide teeth
 function visemeFor(chunk){
  var c=chunk.toLowerCase();
  if(/^[mbp]/.test(c))return 1;
  if(/^(oo|ou|ow|o|u|w)/.test(c))return 3;
  if(/^(ee|ea|e|i|y)/.test(c))return 4;
  if(/^[fvsz]/.test(c))return 5;
  if(/^[aeiou]/.test(c))return 2;
  if(/^[ltdn]/.test(c))return 5;
  return 2;
 }
 function buildTimeline(t){
  var words=String(t||'').match(/[A-Za-z']+|[.,!?;:]/g)||[];
  var total=0,parts=[];
  words.forEach(function(w){
   if(/^[.,!?;:]$/.test(w)){parts.push({word:'',viseme:0,weight:/[.!?]/.test(w)?5:3});total+=parts[parts.length-1].weight;return;}
   var chunks=w.match(/oo|ou|ow|ee|ea|ch|sh|th|[a-z]/gi)||[w];
   chunks.forEach(function(ch){var weight=/[aeiou]/i.test(ch)?1.25:0.8;parts.push({word:w,viseme:visemeFor(ch),weight:weight});total+=weight;});
   parts.push({word:w,viseme:0,weight:0.45});total+=0.45;
  });
  var at=0;
  timeline=parts.map(function(p){var start=at/total;at+=p.weight;return{start:start,end:at/total,word:p.word,viseme:p.viseme};});
  estimatedMs=Math.max(700,String(t||'').length*68);
 }
 function prepare(t){text=t||'';buildTimeline(text);active=false;lip=0;viseme=0;word='';amp=0;}
 function ensureAnalyser(a){
  try{
   if(!ctx)ctx=new (window.AudioContext||window.webkitAudioContext)();
   if(ctx.state==='suspended')ctx.resume();
   if(source&&source.mediaElement===a)return;
   if(source)return; // one source per element lifetime
   source=ctx.createMediaElementSource(a);
   analyser=ctx.createAnalyser();analyser.fftSize=512;analyser.smoothingTimeConstant=0.35;
   source.connect(analyser);analyser.connect(ctx.destination);
   data=new Uint8Array(analyser.fftSize);
  }catch(e){analyser=null;}
 }
 function startAudio(t,a){prepare(t);audio=a||null;active=true;startedAt=performance.now();if(audio)ensureAnalyser(audio);}
 function startEstimated(t){prepare(t);audio=null;active=true;startedAt=performance.now();}
 function stop(){active=false;lip=0;viseme=0;word='';amp=0;}
 function amplitude(){
  if(!analyser||!data)return null;
  analyser.getByteTimeDomainData(data);
  var sum=0;for(var i=0;i<data.length;i++){var v=(data[i]-128)/128;sum+=v*v;}
  return Math.sqrt(sum/data.length);
 }
 function update(){
  if(!active){lip+=(0-lip)*0.45;if(lip<0.01)lip=0;viseme=0;return{lip:lip,viseme:0,word:'',speaking:false,amp:0};}
  if(audio&&(audio.ended||(audio.paused&&performance.now()-startedAt>350))){stop();return{lip:0,viseme:0,word:'',speaking:false,amp:0};}
  if(!audio&&performance.now()-startedAt>estimatedMs+400){stop();return{lip:0,viseme:0,word:'',speaking:false,amp:0};}
  var frac;
  if(audio&&audio.duration&&isFinite(audio.duration))frac=Math.min(1,audio.currentTime/audio.duration);
  else frac=Math.min(1,(performance.now()-startedAt)/estimatedMs);
  var ev=timeline.find(function(x){return frac>=x.start&&frac<x.end;})||{viseme:0,word:''};
  viseme=ev.viseme;word=ev.word||'';
  var raw=amplitude();
  if(raw!==null){
   amp+=(raw-amp)*(raw>amp?0.65:0.35);
   var gate=Math.max(0,Math.min(1,(amp-0.012)*9));
   var target=OPEN[viseme]*gate;
   lip+=(target-lip)*(target>lip?0.72:0.55);
   if(gate<0.04&&lip<0.03)lip=0;
  }else{
   var target2=OPEN[viseme]*(0.72+0.28*Math.sin(performance.now()/55));
   lip+=(target2-lip)*0.55;
  }
  return{lip:lip,viseme:viseme,word:word,speaking:true,amp:amp};
 }
 return{prepare:prepare,startAudio:startAudio,startEstimated:startEstimated,stop:stop,update:update,
  state:function(){return{active:active,lip:lip,viseme:viseme,word:word,amp:amp};}};
})();

/* Hyper3D Maya: animation video is projected INTO the layered 3D model.
   Every clip/AU/tracker motion warps the model vertices in the shader;
   the flat video layer is hidden once the model is ready. */
window.mayaHyper3D=(function(){
var base=(location.hostname.indexOf('codepen')>-1?'https://superconductor3d.github.io/maya-ai/':'')+'model/maya-hyper3d.glb';
function init(){
if(!window.THREE||!THREE.GLTFLoader){setTimeout(init,600);return;}
var holder=document.getElementById('avatar');if(!holder)return;
holder.style.background='#000';
var canvas=document.createElement('canvas');
canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:3;opacity:.10;mix-blend-mode:overlay';
if(getComputedStyle(holder).position==='static')holder.style.position='relative';
holder.appendChild(canvas);
var renderer=new THREE.WebGLRenderer({canvas:canvas,alpha:true,antialias:true});
renderer.setPixelRatio(Math.min(2,window.devicePixelRatio||1));
var scene=new THREE.Scene();
var camera=new THREE.PerspectiveCamera(31,1,.1,100);camera.position.set(0,.02,4.15);
var group=new THREE.Group();group.position.y=-.24;scene.add(group);
var uniforms={
 uMap:{value:null},uHasMap:{value:0},uTime:{value:0},uJaw:{value:0},uBlink:{value:0},
 uBrow:{value:0},uCheek:{value:0},uCorner:{value:0},uNose:{value:0},uSquint:{value:0},
 uGaze:{value:new THREE.Vector2(0,0)},uTalk:{value:0},uClip:{value:0},uLip:{value:0},uViseme:{value:0},uSpeaking:{value:0}
};
var material=new THREE.ShaderMaterial({
 uniforms:uniforms,side:THREE.DoubleSide,
 vertexShader:[
  'uniform float uTime,uJaw,uBlink,uBrow,uCheek,uCorner,uNose,uSquint,uTalk,uClip,uSpeaking;',
  'uniform vec2 uGaze;',
  'varying vec3 vPos;varying vec3 vNormal;varying vec2 vProj;',
  'float band(float v,float c,float w){float d=(v-c)/w;return exp(-d*d);}',
  'void main(){',
  ' vec3 p=position;',
  ' float fx=p.x/0.52;',
  ' float fy=(p.y-0.62)/1.08;',
  ' float front=smoothstep(-0.05,0.35,p.z);',
  ' float center=exp(-fx*fx*1.7);',
  // Jaw + lips: talking opens and drops the lower face inside the model
  ' float jawW=band(fy,0.16,0.17)*center*front;',
  ' p.y-=uJaw*0.075*jawW;',
  ' p.z-=uJaw*0.035*jawW;',
  ' float lipW=band(fy,0.23,0.055)*center*front;',
  ' if(uSpeaking<0.5){p.y=mix(p.y,0.87+(p.y-0.87)*0.22,lipW*0.88);p.z=mix(p.z,p.z*0.92,lipW*0.5);}',
  ' p.y+=(uCorner*0.018-uJaw*0.020)*lipW;',
  ' p.x+=sign(p.x)*uCorner*0.022*band(fy,0.23,0.10)*band(abs(fx),0.48,0.28)*front;',
  // Cheeks smile lift
  ' float cheekW=band(fy,0.36,0.16)*band(abs(fx),0.52,0.42)*front;',
  ' p.y+=(uCheek*0.030+uCorner*0.016)*cheekW;',
  ' p.z+=uCheek*0.020*cheekW;',
  // Nose wrinkle
  ' float noseW=band(fy,0.43,0.09)*center*front;',
  ' p.y+=uNose*0.016*noseW;p.z-=uNose*0.014*noseW;',
  // Eyelids blink/squint compress toward the eye line; gaze shifts eye band
  ' float eyeW=band(fy,0.56,0.075)*band(abs(fx),0.38,0.42)*front;',
  ' float lid=clamp(uBlink+uSquint*0.38,0.0,1.0);',
  ' p.y=mix(p.y,0.62+0.56*1.08,p.y*0.0+lid*0.72*eyeW);',
  ' p.x+=uGaze.x*0.018*eyeW;p.y+=uGaze.y*0.010*eyeW;',
  // Brows lift
  ' float browW=band(fy,0.65,0.09)*band(abs(fx),0.40,0.48)*front;',
  ' p.y+=uBrow*0.034*browW;p.z+=uBrow*0.010*browW;',
  // Talking micro-motion + breathing, stronger higher on the head
  ' float headW=smoothstep(0.35,1.45,p.y);',
  ' p.x+=sin(uTime*0.009+p.y*2.2)*0.006*headW*(0.4+uTalk);',
  ' p.y+=sin(uTime*0.0017)*0.010*headW;',
  ' p.z+=sin(uTime*0.0021+p.x*1.8)*0.008*front;',
  // Clip impulses bend the whole head layer
  ' p.x+=uClip*0.035*headW*headW;',
  ' vPos=p;vNormal=normal;',
  ' vProj=vec2(0.5+p.x*0.74+uGaze.x*0.012,0.015+p.y*0.500+uGaze.y*0.008);',
  ' gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);',
  '}'
 ].join('\n'),
 fragmentShader:[
  'uniform sampler2D uMap;uniform float uHasMap,uBlink,uLip,uViseme,uSpeaking;',
  'varying vec3 vPos;varying vec3 vNormal;varying vec2 vProj;',
  'void main(){',
  ' vec3 n=normalize(vNormal);',
  ' float facing=smoothstep(-0.65,0.22,n.z);',
  ' float light=0.90+0.16*max(n.z,0.0)+0.06*max(n.y,0.0);',
  ' vec3 side=vec3(0.13,0.09,0.07);',
  ' vec3 skin=vec3(0.72,0.52,0.40);',
  ' vec3 base=mix(side,skin,facing*0.55);',
  ' vec3 col=base;',
  ' if(uHasMap>0.5){',
  '  vec2 uv=vProj;',
  '  vec2 mouthC=vec2(0.5,0.415);',
  '  vec2 md=(uv-mouthC)/vec2(0.092,0.046);',
  '  float mouthW=exp(-dot(md,md)*1.65);',
  '  if(uSpeaking<0.5){uv.x=mix(uv.x,mouthC.x+(uv.x-mouthC.x)*0.97,mouthW);}',
  '  else if(uViseme<0.5||uViseme>0.5&&uViseme<1.5){uv.y=mix(uv.y,mouthC.y+(uv.y-mouthC.y)*0.16,mouthW*0.9);}',
  '  else if(uViseme>1.5&&uViseme<2.5){uv.y=mix(uv.y,mouthC.y+(uv.y-mouthC.y)/(1.0+uLip*0.95),mouthW);}',
  '  else if(uViseme>2.5&&uViseme<3.5){uv.x=mix(uv.x,mouthC.x+(uv.x-mouthC.x)*(1.0+uLip*0.85),mouthW);uv.y=mix(uv.y,mouthC.y+(uv.y-mouthC.y)/(1.0+uLip*0.45),mouthW);}',
  '  else if(uViseme>3.5&&uViseme<4.5){uv.x=mix(uv.x,mouthC.x+(uv.x-mouthC.x)/(1.0+uLip*0.55),mouthW);uv.y=mix(uv.y,mouthC.y+(uv.y-mouthC.y)*0.72,mouthW);}',
  '  else{uv.y=mix(uv.y,mouthC.y+(uv.y-mouthC.y)*0.58,mouthW);}',
  '  uv=clamp(uv,0.015,0.985);',
  '  vec3 tex=texture2D(uMap,uv).rgb;',
  '  if(tex.r>0.62&&abs(tex.r-tex.b)<0.15&&(abs(vPos.x)>0.52||vPos.y>1.50))discard;',
  '  float inFrame=smoothstep(0.0,0.06,vProj.x)*smoothstep(1.0,0.94,vProj.x)*smoothstep(-0.02,0.08,vProj.y)*smoothstep(1.02,0.94,vProj.y);',
  '  col=mix(base,tex*light,clamp(facing*inFrame*1.25,0.0,1.0));',
  '  if(uSpeaking<0.5){float lipLine=smoothstep(0.010,0.002,abs(vProj.y-mouthC.y));vec3 closedLip=mix(vec3(0.55,0.32,0.29),vec3(0.30,0.15,0.14),lipLine);col=mix(col,closedLip*light,mouthW*0.55);}',
  ' }else{col=base*light;}',
  ' gl_FragColor=vec4(col,1.0);',
  '}'
 ].join('\n')
});
var videoTexture=null,currentVideo=null;
new THREE.TextureLoader().load((location.hostname.indexOf('codepen')>-1?'https://superconductor3d.github.io/maya-ai/':'')+'avatar.webp',function(tex){tex.minFilter=THREE.LinearFilter;tex.generateMipmaps=false;if(!videoTexture){uniforms.uMap.value=tex;uniforms.uHasMap.value=1;}});
function bindVideo(){
 var b=window.mayaFaceBridge||{};
 var v=b.video;
 if(v&&v!==currentVideo&&v.readyState>=1&&v.videoWidth>0){
  currentVideo=v;
  if(videoTexture)videoTexture.dispose();
  videoTexture=new THREE.VideoTexture(v);
  videoTexture.minFilter=THREE.LinearFilter;videoTexture.magFilter=THREE.LinearFilter;
  videoTexture.generateMipmaps=false;
  uniforms.uMap.value=videoTexture;uniforms.uHasMap.value=1;
 }
}
new THREE.GLTFLoader().load(base,function(gltf){
var model=gltf.scene;
var box=new THREE.Box3().setFromObject(model);
var size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3());
var scale=2.05/Math.max(size.x,size.y,size.z);
model.scale.setScalar(scale);
model.position.set(-center.x*scale,-center.y*scale,-center.z*scale);
model.traverse(function(o){if(o.isMesh)o.material=material;});
group.add(model);window.mayaHyper3D.model=model;
if(window.mayaFaceBridge)window.mayaFaceBridge.hyperReady=true;
},undefined,function(){canvas.remove();if(window.mayaFaceBridge)window.mayaFaceBridge.hyperReady=false;});
var clipImpulse={'turn-left':-1,'turn-right':1,angle:.55,shake:.8,greeting:.35,laugh:.5,nod:.3,wave:.45,surprised:.3,thinking:.25,listening:.15};
function frame(now){
requestAnimationFrame(frame);
var w=holder.clientWidth||420,h=holder.clientHeight||340;
if(canvas.width!==Math.round(w*renderer.getPixelRatio())||canvas.height!==Math.round(h*renderer.getPixelRatio())){renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
bindVideo();if(currentVideo&&currentVideo.paused){var pp=currentVideo.play();if(pp&&pp.catch)pp.catch(function(){});}if(videoTexture)videoTexture.needsUpdate=true;
var b=window.mayaFaceBridge||{},tr=b.tracker||{},head=b.head||{},au=b.au||{};
uniforms.uTime.value=now;
var lipState=window.mayaLipSync?window.mayaLipSync.update():{lip:0,viseme:0,speaking:false};uniforms.uLip.value=lipState.lip;uniforms.uViseme.value=lipState.viseme;uniforms.uSpeaking.value=lipState.speaking?1:0;uniforms.uJaw.value=lipState.speaking?lipState.lip:0;
uniforms.uBlink.value=(b.blink!==undefined?b.blink:(tr.blink||0));
uniforms.uBrow.value=au.brow||0;uniforms.uCheek.value=(au.cheek||0)*(lipState.speaking?1:0.25);uniforms.uCorner.value=(au.corner||0)*(lipState.speaking?1:0.18);
uniforms.uNose.value=au.nose||0;uniforms.uSquint.value=au.squint||0;
uniforms.uGaze.value.set((b.gaze&&b.gaze.x)||0,(b.gaze&&b.gaze.y)||0);
uniforms.uTalk.value=(typeof talking!=='undefined'&&talking>0)?1:0;
var targetClip=clipImpulse[b.clip]||0;
uniforms.uClip.value+=(targetClip-uniforms.uClip.value)*.07;
var tx=(tr.x!==undefined?tr.x*0.85:(head.y||0)*3.2);
var ty=(tr.y!==undefined?tr.y*0.65:(head.x||0)*3.0);
var nod=(au.nod||0)*0.055,tilt=(au.tilt||0)*0.075,shake=(au.shake||0)*0.11;
group.rotation.y+=((tx*0.52+shake)-group.rotation.y)*.10;
group.rotation.x+=((ty*0.34+nod)-group.rotation.x)*.10;
group.rotation.z+=(((tr.roll||0)*0.7+(head.z||0)*2.4+tilt)-group.rotation.z)*.10;
group.position.x=((b.gaze&&b.gaze.x)||0)*0.045;
group.position.y=-.24+Math.sin(now*.0016)*.012-((b.blink||0)*.008);
var breathe=1+Math.sin(now*.0016)*.009+uniforms.uJaw.value*.012;
group.scale.setScalar(breathe);
renderer.render(scene,camera);}
requestAnimationFrame(frame);}
init();
return{url:base};})();

var SR=window.SpeechRecognition||window.webkitSpeechRecognition;
window.mayaListen=function(){if(!SR||!window.mayaAutoVoice)return;var r=new SR();r.lang='en-US';r.onresult=function(e){q.value=e.results[0][0].transcript;document.getElementById('f').requestSubmit();};r.onerror=function(){};try{r.start();}catch(e){}};
document.getElementById('mic').onclick=function(){if(!SR){add('Voice talk needs Safari mic permission. Type to me.');return;}
window.mayaAutoVoice=!window.mayaAutoVoice;
if(window.mayaAutoVoice){speak('I am listening. Tell me what to do.');setTimeout(window.mayaListen,1800);}
else add('Automatic voice chat off.');};
if(window.mayaAnim)mayaAnim('thinking');setTimeout(function(){speak('Hi, I am Maya. Ask me anything.');},1400);addEventListener('pointerdown',function unlock(){try{var u=new SpeechSynthesisUtterance(' ');u.volume=0;speechSynthesis.speak(u);}catch(e){}removeEventListener('pointerdown',unlock);});addEventListener('pointerdown',function once(){speak('Hi, I am Maya. Ask me anything.');removeEventListener('pointerdown',once);});
