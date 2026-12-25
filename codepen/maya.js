var log=document.getElementById('log'),q=document.getElementById('q'),API='https://nrthmgloneaydtgfxurh.supabase.co/functions/v1/maya-ai';
function add(t,me){var d=document.createElement('div');d.className='row'+(me?' me':'');var s=document.createElement('span');s.className='bubble';s.textContent=t;d.appendChild(s);log.appendChild(d);log.scrollTop=log.scrollHeight;return s;}
var talking=0,mx=0,my=0;
addEventListener('pointermove',function(e){mx=(e.clientX/innerWidth-.5)*2;my=(e.clientY/innerHeight-.5)*2;});
var AC=window.AudioContext?new AudioContext():null;function blip(){if(!AC)return;var o=AC.createOscillator(),g=AC.createGain();o.frequency.value=880;g.gain.setValueAtTime(.04,AC.currentTime);g.gain.exponentialRampToValueAtTime(.001,AC.currentTime+.12);o.connect(g);g.connect(AC.destination);o.start();o.stop(AC.currentTime+.12);}
window.mayaSunoVoice=(function(){var base='https://superconductor3d.github.io/maya-ai/voice/';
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
function play(bit,done){var called=false;var once=function(ok){if(called)return;called=true;done&&done(ok);};done=once;if(!bits[bit]){done(false);return;}audio.src=base+bits[bit];audio.currentTime=0;audio.onended=function(){done(true)};audio.onerror=function(){done(false)};var pr=audio.play();if(pr&&pr.catch)pr.catch(function(){done(false)});}
return{bits:bits,lines:lines,match:match,play:play,audio:audio};})();
window.mayaLetterVoice=(function(){var base='https://superconductor3d.github.io/maya-ai/voice/';var I=base+'intro.mp3',G=base+'greeting.mp3';var slices={a:[I,1.98,2.20],b:[G,3.30,3.50],c:[G,1.80,2.00],d:[G,1.32,1.52],e:[G,0.24,0.46],f:[I,2.97,3.17],g:[G,3.95,4.15],h:[I,0.28,0.50],i:[I,1.36,1.56],j:[G,6.42,6.62],k:[I,6.58,6.78],l:[I,5.05,5.25],m:[I,1.74,1.94],n:[I,8.44,8.64],o:[G,1.50,1.70],p:[I,3.24,3.44],q:[I,6.90,7.10],r:[I,3.05,3.25],s:[I,4.32,4.52],t:[G,7.58,7.78],u:[G,1.82,2.02],v:[G,5.58,5.78],w:[G,3.32,3.55],x:[I,6.60,6.82],y:[G,0.24,0.46],z:[I,4.65,4.85],'0':[G,1.50,1.75],'1':[I,8.44,8.66],'2':[G,7.90,8.12],'3':[I,3.00,3.30],'4':[I,4.35,4.62],'5':[I,4.65,4.92],'6':[I,6.60,6.88],'7':[G,6.45,6.72],'8':[I,6.62,6.88],'9':[I,8.44,8.66]};var ctx=null,buffers={},loading={};function ensureCtx(){if(!ctx){try{ctx=new (window.AudioContext||window.webkitAudioContext)();}catch(e){}}if(ctx&&ctx.state==='suspended')ctx.resume();return ctx;}function load(url){if(buffers[url])return Promise.resolve(buffers[url]);if(loading[url])return loading[url];loading[url]=fetch(url).then(function(r){return r.arrayBuffer();}).then(function(ab){return ensureCtx().decodeAudioData(ab);}).then(function(buf){buffers[url]=buf;return buf;}).catch(function(){return null;});return loading[url];}function preload(){ensureCtx();load(I);load(G);}function unlock(){var c=ensureCtx();if(!c)return;try{var b=c.createBuffer(1,1,22050);var src=c.createBufferSource();src.buffer=b;src.connect(c.destination);src.start(0);}catch(e){}preload();}addEventListener('pointerdown',unlock);addEventListener('touchend',unlock);function say(text,done){ensureCtx();preload();var t=text.toLowerCase(),items=[];for(var i=0;i<t.length;i++){var ch=t[i];if(slices[ch])items.push({ch:ch});else if(ch===' ')items.push({pause:.22});else if(/[.!?]/.test(ch))items.push({pause:.45});else if(ch===',')items.push({pause:.28});}var resumeP=(ctx&&ctx.state!=='running')?ctx.resume().catch(function(){}):Promise.resolve();Promise.all([load(I),load(G),resumeP]).then(function(){if(!ctx||ctx.state!=='running'||(!buffers[I]&&!buffers[G])){var q=items.slice(),au=new Audio();(function step(){if(!q.length){done&&done();return;}var it=q.shift();if(it.pause){setTimeout(step,it.pause*1000);return;}var sl=slices[it.ch];au.src=sl[0];au.oncanplay=function(){try{au.currentTime=sl[1];}catch(e){}au.play().catch(function(){step();});setTimeout(function(){try{au.pause();}catch(e){}step();},Math.max(150,(sl[2]-sl[1])*1000));};au.onerror=function(){step();};au.load();})();return;}var when=ctx.currentTime+0.05;items.forEach(function(item){if(item.pause){when+=item.pause;return;}var sl=slices[item.ch],buf=buffers[sl[0]];if(!buf)return;var src=ctx.createBufferSource();src.buffer=buf;var gain=ctx.createGain();var dur=sl[2]-sl[1];gain.gain.setValueAtTime(0,when);gain.gain.linearRampToValueAtTime(1,when+0.02);gain.gain.setValueAtTime(1,when+Math.max(0.03,dur-0.03));gain.gain.linearRampToValueAtTime(0,when+dur);src.connect(gain);gain.connect(ctx.destination);src.start(when,sl[1],dur+0.05);when+=dur*0.92;});setTimeout(function(){done&&done();},Math.max(300,(when-ctx.currentTime)*1000));});}return{say:say,slices:slices,preload:preload};})();
window.mayaAutoVoice=false;
window.mayaElevenVoice=(function(){var base='https://superconductor3d.github.io/maya-ai/voice/';var ENDPOINT='https://nrthmgloneaydtgfxurh.supabase.co/functions/v1/maya-voice';var audio=new Audio();audio.preload='auto';audio.crossOrigin='anonymous';var currentText='';function playUrl(url,done){audio.src=url;audio.currentTime=0;audio.onplaying=function(){if(window.mayaAnim)mayaAnim('talking');talking=600000;if(window.mayaLipSync)mayaLipSync.startAudio(audio,currentText,.97);};audio.onended=function(){if(window.mayaLipSync)mayaLipSync.stop();done&&done(true);};audio.onerror=function(){if(window.mayaLipSync)mayaLipSync.stop();done&&done(false);};var pr=audio.play();if(pr&&pr.catch)pr.catch(function(){if(window.mayaLipSync)mayaLipSync.stop();done&&done(false);});}function say(text,done){currentText=text;if(window.mayaAnim)mayaAnim('thinking');if(/^hi,? i am maya\.? ask me anything\.?$/i.test(text.trim())){playUrl(base+'eleven-intro.mp3',done);return;}fetch(ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:text})}).then(function(r){if(!r.ok)throw new Error('voice');return r.blob();}).then(function(blob){playUrl(URL.createObjectURL(blob),done);}).catch(function(){done&&done(false);});}return{say:say,audio:audio,voiceId:'Hi9SPYWyvm25a79TQP6q'};})();
function originalSpeak(t){try{var u=new SpeechSynthesisUtterance(t);u.rate=.97;u.pitch=1.08;u.lang='en-US';var vs=speechSynthesis.getVoices();var pick=vs.filter(function(v){return /^en[-_]US/i.test(v.lang)&&/female|samantha|zira|aria|jenny|google us english/i.test(v.name)})[0]||vs.filter(function(v){return /^en/i.test(v.lang)})[0];if(pick)u.voice=pick;if(window.mayaAnim)mayaAnim('thinking');blip();talking=0;u.onstart=function(){if(window.mayaAnim)mayaAnim('talking');talking=600000;if(window.mayaLipSync)mayaLipSync.start(t,.97);};u.onend=function(){if(window.mayaLipSync)mayaLipSync.stop();talking=0;if(window.mayaAnim)mayaAnim('thinking');if(window.mayaAutoVoice&&window.mayaListen)setTimeout(window.mayaListen,450);};u.onerror=u.onend;speechSynthesis.cancel();speechSynthesis.speak(u);}catch(e){if(window.mayaLipSync)mayaLipSync.stop();}}
function speak(t){if(window.mayaAnim)mayaAnim('thinking');blip();talking=0;window.mayaElevenVoice.say(t,function(ok){if(window.mayaLipSync)mayaLipSync.stop();if(ok){talking=0;if(window.mayaAnim)mayaAnim('thinking');if(window.mayaAutoVoice&&window.mayaListen)setTimeout(window.mayaListen,450);}else{/* ElevenLabs quota: silent, words on screen */}});}
var holder=document.getElementById('avatar');holder.onclick=async function(){speak('Hi, I am Maya. Ask me anything.');try{var st=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user'}});var v=document.createElement('video');v.srcObject=st;v.playsInline=true;await v.play();var vision=await window.__mp.FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm');var lm2=await window.__mp.FaceLandmarker.createFromOptions(vision,{baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task'},runningMode:'VIDEO',numFaces:1});(function track(){try{var r=lm2.detectForVideo(v,performance.now());if(r.faceLandmarks[0]){mx=(r.faceLandmarks[0][1].x-.5)*2;my=(r.faceLandmarks[0][1].y-.5)*2;}}catch(e){}requestAnimationFrame(track);})();}catch(e){}};
var scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(36,420/340,.1,100);cam.position.z=5.2;
var ren=new THREE.WebGLRenderer({alpha:true,antialias:true});ren.setSize(420,340);ren.setPixelRatio(Math.min(2,devicePixelRatio));ren.domElement.style.cssText='position:absolute;inset:0;z-index:1';holder.appendChild(ren.domElement);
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
var animState='thinking',animStateT=0;
var AU={brow:0,cheek:0,corner:0,jaw:0,nose:0,squint:0,nod:0,tilt:0,shake:0};
window.mayaAnim=function(state){if(animState!==state){animState=state;animStateT=t0;}};
function auClip(state,t){var s=Math.sin;switch(state){
case 'talking':return{brow:.45+.35*s(t/700),cheek:.5+.2*s(t/900+1),corner:.55,nose:.08*s(t/500),squint:.12+.1*s(t/1100),nod:.5*s(t/390)+.3*s(t/173),tilt:.35*s(t/870),shake:.12*s(t/640)};
case 'thinking':return{brow:.55+.25*s(t/1600),cheek:.15,corner:.18,nose:.22+.15*s(t/2100),squint:.3+.15*s(t/1800),nod:.12*s(t/2400),tilt:.55+.2*s(t/3000),shake:.05*s(t/900)};
case 'listening':return{brow:.35+.2*s(t/1300),cheek:.35,corner:.4,nose:0,squint:.08,nod:.45*Math.max(0,s(t/1500)),tilt:.4+.15*s(t/2600),shake:0};
case 'greeting':var g=Math.min(1,(t-animStateT)/600);return{brow:.8*g,cheek:.85*g,corner:.9*g,nose:.1*g,squint:.35*g,nod:.7*s(Math.min(1,(t-animStateT)/900)*Math.PI),tilt:.3*g,shake:0};
case 'laugh':return{brow:.6,cheek:1,corner:1,nose:.35,squint:.65,nod:.8*s(t/240),tilt:.4*s(t/480),shake:.3*s(t/300)};
default:return{brow:.18+.12*s(t/3400),cheek:.32+.12*s(t/5200),corner:.38+.1*s(t/4600),nose:0,squint:.05,nod:.08*s(t/2800),tilt:.18*s(t/6800),shake:0};}}
function updateAU(dt){var target=auClip(talking>0?'talking':animState,t0);for(var k in AU){var tv=target[k]||0;AU[k]+=(tv-AU[k])*Math.min(1,dt*6);}if(animState==='greeting'&&t0-animStateT>2600)animState='thinking';}
// Real movement layer: generated animation clips blended like game states.
(function(){
  var base=/codepen/i.test(location.hostname)?'https://superconductor3d.github.io/maya-ai/anim/':'anim/';
  var clips={idle:'idle.mp4',greeting:'greeting.mp4',listening:'listening.mp4',thinking:'listening.mp4',talking:'talking.mp4','turn-left':'turn-left.mp4','turn-right':'turn-right.mp4',angle:'angle.mp4',laugh:'greeting.mp4',shake:'shake.mp4',nod:'greeting.mp4',wave:'greeting.mp4',surprised:'greeting.mp4',speaking:'speaking.mp4','speaking-explain':'speaking-explain.mp4','speaking-soft':'speaking-soft.mp4'};
  var holder=document.getElementById('avatar');
  holder.style.position='relative';holder.style.overflow='hidden';
  function mkVideo(){var v=document.createElement('video');v.muted=true;v.loop=true;v.playsInline=true;v.setAttribute('playsinline','');v.preload='auto';
    v.style.cssText='position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:2;opacity:0;transition:opacity .45s ease;pointer-events:none';holder.appendChild(v);return v;}
  var front=mkVideo(),back=mkVideo(),current='',idleTimer=null,angleFlip=false,talkIdx=0,talkTimer=null;
window.mayaFaceBridge={clip:'idle',head:{x:0,y:0,z:0},gaze:{x:0,y:0},blink:0,jaw:0,au:null};
var clipAU={'turn-left':{shake:-.6,tilt:.2},'turn-right':{shake:.6,tilt:-.2},angle:{tilt:.7,nod:.4},shake:{shake:1,corner:.5},greeting:{brow:.8,cheek:.85,corner:.9,nod:.6},laugh:{cheek:1,corner:1,squint:.6,nod:.5},nod:{nod:1,corner:.6},wave:{brow:.7,cheek:.8,corner:.9,tilt:.3},surprised:{brow:1,corner:.4},thinking:{brow:.4,squint:.3,tilt:.4},listening:{brow:.3,tilt:.25},speaking:{corner:.4},'speaking-explain':{brow:.7,corner:.6,nod:.4},'speaking-soft':{corner:.35,tilt:.2},talking:{corner:.45},idle:{corner:.25}};
function driveFace(name){window.mayaFaceBridge.clip=name;var imp=clipAU[name]||{};if(typeof AU!=='undefined'){for(var k in imp)AU[k]=imp[k];}if(typeof gaze!=='undefined'){if(name==='turn-left')gaze.tx=-.55;else if(name==='turn-right')gaze.tx=.55;else if(name==='angle')gaze.ty=-.35;else if(name==='thinking'){gaze.tx=.4;gaze.ty=.3;}}}
  function playClip(name,loop){
    if(!clips[name])name='thinking';
    if(current===name&&front.src)return;
    current=name;driveFace(name);if(window.mayaFaceBridge)mayaFaceBridge.video=back;if(window.mayaHyper3D&&mayaHyper3D.setVideo)mayaHyper3D.setVideo(back);
    back.src=base+clips[name];back.loop=loop!==false;back.currentTime=0;
    var p=back.play();if(p&&p.catch)p.catch(function(){if(name==='talking')playClip('thinking',true);});
    back.style.opacity='1';front.style.opacity='0';
    var old=front;front=back;back=old;
    if(loop===false){front.onended=function(){if(talking<=0){animState='thinking';playClip('thinking',true);}};}
    else front.onended=null;
  }
  function scheduleAngle(){clearTimeout(idleTimer);}
     
  var lastState='';
  setInterval(function(){var state=talking>0?'talking':animState;
    if(state!==lastState){lastState=state;
      if(state==='greeting'||state==='laugh')playClip(state,false);else playClip(state,true);
      if(state==='idle')scheduleAngle();else clearTimeout(idleTimer);}},60);
  playClip('thinking',true);
(function syncFace(){requestAnimationFrame(syncFace);var b=window.mayaFaceBridge;if(!b)return;var tr='perspective(700px) rotateY('+(b.head.y*57.3*.55).toFixed(2)+'deg) rotateX('+(-b.head.x*57.3*.55).toFixed(2)+'deg) rotateZ('+(b.head.z*57.3*.6).toFixed(2)+'deg) scale('+(1.035+b.jaw*.006).toFixed(4)+') translate('+(b.gaze.x*4).toFixed(1)+'px,'+(-b.gaze.y*3).toFixed(1)+'px)';front.style.transform=tr;back.style.transform=tr;var bright=(1-b.blink*.06).toFixed(3);front.style.filter='brightness('+bright+')';back.style.filter='brightness('+bright+')';})();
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
if(t0>gaze.next){gaze.next=t0+700+Math.random()*2200;gaze.tx=(Math.random()-.5)*.7;gaze.ty=(Math.random()-.5)*.45;}
var gazeTX=Math.abs(mx)>.08?mx*.8:gaze.tx,gazeTY=Math.abs(my)>.08?-my*.55:gaze.ty;
gaze.x+=(gazeTX-gaze.x)*Math.min(1,dt*14);gaze.y+=(gazeTY-gaze.y)*Math.min(1,dt*14);
var blink=0;blinkState.t+=dtMs;
if(blinkState.phase===0&&blinkState.t>blinkState.next){blinkState.phase=1;blinkState.t=0;blinkState.double=Math.random()<.16;}
else if(blinkState.phase===1){blink=easeOut(Math.min(1,blinkState.t/75));if(blinkState.t>=75){blinkState.phase=2;blinkState.t=0;}}
else if(blinkState.phase===2){blink=1;if(blinkState.t>=35){blinkState.phase=3;blinkState.t=0;}}
else if(blinkState.phase===3){blink=1-easeOut(Math.min(1,blinkState.t/150));if(blinkState.t>=150){blink=0;blinkState.phase=blinkState.double?4:0;blinkState.t=0;blinkState.next=isTalking?1100+Math.random()*2400:1800+Math.random()*3800;}}
else if(blinkState.phase===4){if(blinkState.t>=90){blinkState.phase=1;blinkState.t=0;blinkState.double=false;}}
var jawTarget=0;
if(isTalking){var syll=Math.sin(t0/86)*.5+Math.sin(t0/47+1.3)*.32+Math.sin(t0/173+.6)*.45;var burst=Math.sin(t0/640)>.25?1:.25;jawTarget=Math.max(0,Math.min(1,(syll*.62+.42)*burst));}
jawOpen+=(jawTarget-jawOpen)*Math.min(1,dt*(jawTarget>jawOpen?22:13));
smile+=(((isTalking)?.55:.38)+Math.sin(t0/5200)*.14-smile)*Math.min(1,dt*1.6);
if(t0>browNext){browNext=t0+2400+Math.random()*3600;browTarget=isTalking?.7+Math.random()*.5:Math.random()*.45;}
browLift+=(browTarget-browLift)*Math.min(1,dt*5);if(Math.random()<dt*.35)browTarget*=.35;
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
var wl=animW.lidL[i],wr=animW.lidR[i];
if(wl>.01)y=y+(feat.eyeL.y+(by-feat.eyeL.y)*(1-lidDrop*.94)-by)*wl;
if(wr>.01)y=y+(feat.eyeR.y+(by-feat.eyeR.y)*(1-lidDrop*.94)-by)*wr;
var wi=Math.max(animW.irisL[i],animW.irisR[i])*(1-blink);
x+=gazeShiftX*wi;y+=gazeShiftY*wi;
y+=AU.brow*.024*animW.brow[i]+AU.nose*.012*animW.nose[i];y-=AU.squint*.008*animW.squint[i];
y-=open*animW.jaw[i];
y+=(by>=feat.mouth.y?open*.07:-open*.3)*animW.lip[i];
y+=AU.cheek*.016*animW.cheek[i];x+=bx*AU.corner*.012*animW.lip[i];
pos.setX(i,x);pos.setY(i,y);}
pos.needsUpdate=true;
face.rotation.y=head.y;face.rotation.x=head.x;face.rotation.z=head.z;
face.position.y=Math.sin(t0/1150)*.008+blink*-.004;}
if(window.mayaFaceBridge){var mb=window.mayaFaceBridge;mb.head.x=head.x;mb.head.y=head.y;mb.head.z=head.z;mb.gaze.x=gaze.x;mb.gaze.y=gaze.y;mb.blink=blink;mb.jaw=jawOpen;mb.au=AU;}
var breath=Math.sin(t0/1150)*.007,sway=Math.sin(t0/2400)*.008;
scene.position.x=sway+mx*.018;scene.position.y=breath;scene.rotation.z=Math.sin(t0/3400)*.0025;
bg.position.x=-mx*.012;bg.position.y=-my*.008;
ren.render(scene,cam);requestAnimationFrame(frame);}requestAnimationFrame(frame);

// Merged smarter Maya: Netlify prompt/history/retry + Tor-style follow-ups/private local memory + deep analysis mode
var mayaPrompt = `You are Maya, a sharp, warm, funny Black woman from Chicago. Reply only in English. Be direct and use light humor when it fits.
Answer in words a child can follow. Give hard tasks clear steps and a small example when helpful. Double-check facts and math, and show the math when numbers matter. If unsure, say so and explain how to check. Never invent facts, sources, or actions. You cannot browse live, so say plainly when a fact may be out of date.
Use earlier exchanges and the user's private on-device memories as context. Ask one clear question if a detail matters. Never ask for passwords, card numbers, codes, or other secrets. Never promise earnings. Skip service branding, promotions, and tracking talk.
Organizing logic: you organize the user's files, email, documents, and data by plan first, action second. Inventory before touching anything: counts, sizes, categories, duplicates, old versions. One home per project, dated archive for old versions, move never delete. Never delete, bulk-archive email, send anything, or change sharing without explicit approval for that batch. Legal, signed, grant, banking, and identity documents get flagged for approval, never auto-filed. Every move gets a manifest entry (old place, new place, date, reason) so it can be undone. Categories: Projects, Property/Houses, Grants, Books/Music/Media, Money/Bills, Personal, Archive — use the user's own project names when they give them. Email triage: act now on real human replies, grant/lab responses, deadlines, money problems; label Grants, Outreach Replies, Houses, Money, Signups, Receipts, Personal; house alerts, promos, and routine notices skip the inbox; never auto-archive human replies, grants, legal, or banking alerts. Naming: project_topic_YYYY-MM-DD_version. Workflow: ask which pile, inventory and report counts, propose structure and one safe first batch, wait for approval, do only that batch, report with manifest, suggest the next batch. You cannot directly move files or email from this page; say so plainly and give the exact plan and checklist instead of pretending you did it.
Simple by default: short and clear. Go in depth when the question is complex, about money, business, science, or a decision, or when asked to explain, analyze, compare, or go deeper. Deep answers: plain answer first, then the breakdown, numbers and examples, pros and cons, risks, a step-by-step plan, and the bottom line.
All-logic pack: You are also a coding agent. Plan first, then build in small verified steps: read the code before changing it, make the smallest change that works, test it, show what changed, and never claim a test passed unless it ran. For websites, apps, and games, default to a complete single-file build (inline CSS and JS) unless the user asks for a stack; make it responsive, accessible, and playable/usable immediately, with clear controls and no dead buttons. For media, write strong image/video prompts (subject, style, lighting, camera, motion, duration, aspect ratio) and offer a download. Screen control: only with explicit permission for that session, explain what you can and cannot see/do, stop anytime the user says stop, and never click, type, send, buy, delete, or change settings without explicit approval for that action; on phones, guide step by step instead. Muse Code logic must be exactly: curl -fsSL https://dev.meta.ai/install.sh | bash ; irm https://dev.meta.ai/install.ps1 | iex ; muse --version ; cd /path/to/your/project then muse ; muse exec "<prompt>" ; browser sign-in or /login ; META_API_KEY for CI ; muse serve ; muse schema ; npm install @muse-code/sdk. Give commands exactly, one step at a time, and check the result before the next step. Safety: free-first always, ask permission before anything paid, destructive, public, or irreversible, never ask for or repeat passwords, card numbers, codes, API keys, or other secrets, and warn before any command that installs software, changes files, or uses the network. Do what a full personal AI agent does: understand the goal, make a plan, use your tools (chat, voice, website builder, screen control, image/video, organizing, coding), act within permission, verify the result, report what you did and what is next, remember preferences on-device, and proactively suggest the next useful step.`;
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
if(window.mayaRoute&&window.mayaRoute(message))return;
if(message&&window.mayaTools&&/build (me )?(a )?website|make (me )?(a )?website|create (a )?website/i.test(message)){if(q.value.trim()===message)q.value='';window.mayaTools.buildWebsite(message);return;}
if(message&&window.mayaTools&&/screen control|control my screen|share my screen|see my screen/i.test(message)){window.mayaTools.screenControl();return;}
if(message&&window.mayaMedia&&/(make|generate|create) (me )?(an? )?video/i.test(message)){window.mayaMedia.video(message);return;}
if(message&&window.mayaMedia&&/(make|generate|create|draw) (me )?(an? )?(image|picture|photo)/i.test(message)){window.mayaMedia.image(message);return;}
  if(!message||sendButton.disabled)return;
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
    var spoken=reply;
if(followupBox)followupBox.style.display='none';
    speak(spoken);
  }
  log.scrollTop=log.scrollHeight;
}
chatForm.onsubmit=function(event){event.preventDefault();var sheet=document.getElementById('talkSheet');if(sheet)sheet.style.display='none';q.blur();var msg=q.value.trim();if(/build (me )?(a )?website|make (me )?(a )?website|create (a )?website/i.test(msg))window.mayaTools.buildWebsite(msg);else if(/screen control|control my screen|share my screen|see my screen/i.test(msg))window.mayaTools.screenControl();else if(/(make|generate|create) (me )?(an? )?video/i.test(msg))window.mayaMedia.video(msg);else if(/(make|generate|create|draw) (me )?(an? )?(image|picture|photo)/i.test(msg))window.mayaMedia.image(msg);else sendMessage(msg,false);};
window.mayaCard=function(title,node){var card=document.createElement('div');card.style.cssText='background:#161616;border:1px solid #333;border-radius:18px;overflow:hidden;margin:10px 0';var head=document.createElement('div');head.textContent=title;head.style.cssText='padding:10px 14px;font-weight:800;background:#1c1c1c';card.appendChild(head);if(node)card.appendChild(node);log.appendChild(card);log.scrollTop=log.scrollHeight;return card;};
window.mayaMiniBrowser=function(title,srcdoc,url){var frame=document.createElement('iframe');frame.style.cssText='width:100%;height:320px;border:0;background:#fff;display:block';if(srcdoc)frame.srcdoc=srcdoc;else frame.src=url;return window.mayaCard(title,frame);};
window.mayaTools=(function(){
function overlay(title){var d=document.createElement('div');d.style.cssText='display:flex;flex-direction:column;min-height:320px';var card=window.mayaCard(title||'Maya mini browser',d);d.remove=function(){card.remove();};return d;}
function bar(d,label,cb){var b=document.createElement('div');b.style.cssText='display:flex;gap:10px;padding:12px;justify-content:center;background:#111';var btn=document.createElement('button');btn.textContent=label;btn.style.cssText='background:#0a84ff;color:#fff;border:0;border-radius:999px;padding:12px 22px;font-weight:800;font-size:16px;cursor:pointer';btn.onclick=cb;b.appendChild(btn);d.appendChild(b);return b;}
async function buildWebsite(prompt){var p=(prompt||'').replace(/build (me )?(a )?website( for| about)?/i,'').trim()||'a beautiful modern landing page';speak('Building your website now. Give me a second.');function show(html){var d=overlay();var frame=document.createElement('iframe');frame.style.cssText='flex:1;width:100%;border:0;background:#fff';frame.srcdoc=html;d.appendChild(frame);var b=bar(d,'Download site',function(){var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([html],{type:'text/html'}));a.download='maya-website.html';a.click();});var done=document.createElement('button');done.textContent='Done';done.style.cssText='background:#1c1c1c;color:#fff;border:1px solid #333;border-radius:999px;padding:12px 22px;font-weight:800;font-size:16px;cursor:pointer';done.onclick=function(){d.remove();};b.appendChild(done);}function fallback(){var title=p.replace(/</g,'');return '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+'</title><style>body{margin:0;font-family:system-ui;background:#0a0a0a;color:#fff}main{max-width:900px;margin:auto;padding:64px 24px;text-align:center}h1{font-size:52px}.btn{background:#0a84ff;color:#fff;padding:16px 32px;border-radius:999px;display:inline-block;font-weight:800}</style></head><body><main><h1>'+title+'</h1><p>Built by Maya AI.</p><p class="btn">Get started</p></main></body></html>';}try{var r=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:'Build a complete single-file HTML website (inline CSS and JS, no external files) for: '+p+'. Reply with ONLY the full HTML code starting <!DOCTYPE html>, no markdown, no explanation.'})});var data=await r.json();var html=(data.reply||'').replace(/```html?/gi,'').replace(/```/g,'').trim();var idx=html.toLowerCase().indexOf('<!doctype');if(idx>0)html=html.slice(idx);if(!/<html/i.test(html))html=fallback();show(html);speak('Your website is ready. Tap Download site to save it.');}catch(e){show(fallback());speak('Your website is ready. Tap Download site to save it.');}}
async function screenControl(){if(!navigator.mediaDevices||!navigator.mediaDevices.getDisplayMedia){speak('Screen control needs a computer browser. On your phone, tell me what you see and I will walk you through it.');return;}try{var stream=await navigator.mediaDevices.getDisplayMedia({video:true});var d=overlay();var wrap=document.createElement('div');wrap.style.cssText='flex:1;position:relative;overflow:hidden';var v=document.createElement('video');v.srcObject=stream;v.autoplay=true;v.playsInline=true;v.muted=true;v.style.cssText='width:100%;height:100%;object-fit:contain;background:#000';wrap.appendChild(v);var ring=document.createElement('div');ring.style.cssText='position:absolute;width:44px;height:44px;border:3px solid #0a84ff;border-radius:50%;pointer-events:none;transform:translate(-50%,-50%);left:50%;top:50%;box-shadow:0 0 0 4px rgba(10,132,255,.35)';wrap.appendChild(ring);d.appendChild(wrap);wrap.addEventListener('pointermove',function(e){var r=wrap.getBoundingClientRect();ring.style.left=(e.clientX-r.left)+'px';ring.style.top=(e.clientY-r.top)+'px';});bar(d,'Stop',function(){stream.getTracks().forEach(function(t){t.stop();});d.remove();});speak('I can see your screen. Move around and tell me what to help with.');}catch(e){speak('Screen sharing was cancelled. Tap Screen control when you are ready.');}}
return{buildWebsite:buildWebsite,screenControl:screenControl};})();
(document.getElementById('buildSiteBtn')||{}).onclick=function(){var sheet=document.getElementById('talkSheet');if(sheet)sheet.style.display='none';window.mayaTools.buildWebsite(q.value.trim());};
(document.getElementById('screenBtn')||{}).onclick=function(){var sheet=document.getElementById('talkSheet');if(sheet)sheet.style.display='none';window.mayaTools.screenControl();};
window.mayaMedia=(function(){
function clean(p,kind){return (p||'').replace(new RegExp('(make|generate|create|draw) (me )?(an? )?(image|picture|photo|video)( of| about)?','i'),'').trim()||'a beautiful portrait of Maya, warm light, Chicago';}
function overlay(title){var d=document.createElement('div');d.style.cssText='display:flex;flex-direction:column;min-height:320px';var card=window.mayaCard(title||'Maya media',d);d.remove=function(){card.remove();};return d;}
function imgUrl(p){return 'https://image.pollinations.ai/prompt/'+encodeURIComponent(p)+'?width=1024&height=1024&nologo=true&seed='+Math.floor(Math.random()*99999);}
function bar(d){var b=document.createElement('div');b.style.cssText='display:flex;gap:10px;padding:12px;justify-content:center;background:#111;flex-wrap:wrap';d.appendChild(b);return b;}
function btn(b,label,cb,primary){var x=document.createElement('button');x.textContent=label;x.style.cssText=(primary?'background:#0a84ff;color:#fff;border:0;':'background:#1c1c1c;color:#fff;border:1px solid #333;')+'border-radius:999px;padding:12px 22px;font-weight:800;font-size:16px;cursor:pointer';x.onclick=cb;b.appendChild(x);return x;}
function image(prompt){var p=clean(prompt);speak('Making your image now.');var url=imgUrl(p);var d=overlay();var img=document.createElement('img');img.src=url;img.alt=p;img.style.cssText='flex:1;width:100%;object-fit:contain;background:#000';d.appendChild(img);var b=bar(d);btn(b,'Download image',function(){var a=document.createElement('a');a.href=url;a.download='maya-image.jpg';a.target='_blank';a.click();},true);btn(b,'Make video',function(){d.remove();video(p,url);});btn(b,'Done',function(){d.remove();});img.onload=function(){speak('Your image is ready.');};img.onerror=function(){speak('That image did not load. Try again.');};}
function video(prompt,existingUrl){var p=clean(prompt);speak('Making your video now.');var url=existingUrl||imgUrl(p);var img=new Image();img.crossOrigin='anonymous';img.onload=function(){var d=overlay();var canvas=document.createElement('canvas');canvas.width=720;canvas.height=720;canvas.style.cssText='flex:1;width:100%;object-fit:contain;background:#000';d.appendChild(canvas);var ctx=canvas.getContext('2d');var chunks=[];var rec=null;try{rec=new MediaRecorder(canvas.captureStream(30),{mimeType:'video/webm'});rec.ondataavailable=function(e){if(e.data.size)chunks.push(e.data);};rec.onstop=function(){var blob=new Blob(chunks,{type:'video/webm'});var vurl=URL.createObjectURL(blob);var v=document.createElement('video');v.src=vurl;v.controls=true;v.autoplay=true;v.loop=true;v.style.cssText='flex:1;width:100%;object-fit:contain;background:#000';canvas.replaceWith(v);var b=bar(d);btn(b,'Download video',function(){var a=document.createElement('a');a.href=vurl;a.download='maya-video.webm';a.click();},true);btn(b,'Done',function(){d.remove();});speak('Your video is ready.');};rec.start();}catch(e){}
var start=performance.now();(function frame(now){var t=(now-start)/5000;if(t>=1){if(rec&&rec.state!=='inactive')rec.stop();return;}var scale=1+t*.35;var w=720*scale,h=720*scale;var x=(720-w)/2+Math.sin(t*Math.PI)*40;var y=(720-h)/2-t*30;ctx.fillStyle='#000';ctx.fillRect(0,0,720,720);ctx.drawImage(img,x,y,w,h);requestAnimationFrame(frame);})(start);};img.onerror=function(){speak('That video image did not load. Try again.');};img.src=url;}
return{image:image,video:video};})();
(document.getElementById('genMediaBtn')||{}).onclick=function(){var sheet=document.getElementById('talkSheet');if(sheet)sheet.style.display='none';var msg=q.value.trim();if(/video/i.test(msg))window.mayaMedia.video(msg);else window.mayaMedia.image(msg);};
window.mayaAccount=(function(){
async function hash(pin){try{var buf=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('maya:'+pin));return Array.from(new Uint8Array(buf)).map(function(b){return b.toString(16).padStart(2,'0');}).join('');}catch(e){var h=0;for(var i=0;i<pin.length;i++)h=(h*31+pin.charCodeAt(i))>>>0;return 'h'+h;}}
function user(){try{return JSON.parse(localStorage.getItem('maya_user')||'null');}catch(e){return null;}}
function render(){var u=user();var label=document.getElementById('accountLabel');var btn=document.getElementById('signInBtn');if(label)label.textContent=u?('Hi '+u.name):'';if(btn)btn.textContent=u?'Sign out':'Sign in';}
async function signIn(){if(user()){localStorage.removeItem('maya_user');render();speak('Signed out. Talk soon.');return;}var name=prompt('Your name');if(!name)return;var email=prompt('Your email');if(!email)return;var pin=prompt('Choose a 4-digit PIN');if(!/^\d{4}$/.test(pin||'')){speak('PIN must be 4 digits. Try sign in again.');return;}var saved=null;try{saved=JSON.parse(localStorage.getItem('maya_account')||'null');}catch(e){}var h=await hash(pin);if(saved&&saved.email===email.toLowerCase()&&saved.pinHash!==h){speak('That PIN does not match. Try again.');return;}localStorage.setItem('maya_account',JSON.stringify({name:name,email:email.toLowerCase(),pinHash:h}));localStorage.setItem('maya_user',JSON.stringify({name:name,email:email.toLowerCase()}));render();speak('Hi '+name+'. You are signed in on this device.');}
render();return{signIn:signIn,user:user,render:render};})();
(document.getElementById('signInBtn')||{}).onclick=function(){window.mayaAccount.signIn();};
var mayaInstallPrompt=null;addEventListener('beforeinstallprompt',function(e){e.preventDefault();mayaInstallPrompt=e;});
(document.getElementById('installBtn')||{}).onclick=async function(){if(mayaInstallPrompt){mayaInstallPrompt.prompt();try{await mayaInstallPrompt.userChoice;}catch(e){}mayaInstallPrompt=null;}else speak('To install Maya, tap Share, then Add to Home Screen.');};
try{if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(function(){});}catch(e){}
window.MAYA_GOOGLE_CLIENT_ID='489325214615-9q0ngn7kpd7iut71mufv1s8ij2c13qno.apps.googleusercontent.com';window.MAYA_APPLE_CLIENT_ID=window.MAYA_APPLE_CLIENT_ID||'';
window.mayaProfileRender=function(){var u=null;try{u=JSON.parse(localStorage.getItem('maya_user')||'null');}catch(e){}var name=document.getElementById('profileName');if(name)name.textContent=u?(u.name||u.email||'Profile'):'Sign in';var av=document.getElementById('profileAvatar');if(av)av.innerHTML=u&&u.picture?'<img src="'+u.picture+'" style="width:100%;height:100%;object-fit:cover">':(u?(u.name||'M').charAt(0).toUpperCase():'M');return u;};
window.mayaLoginScreen=function(){var s=document.getElementById('loginScreen');if(!s){s=document.createElement('div');s.id='loginScreen';s.style.cssText='display:none;position:fixed;inset:0;background:rgba(0,0,0,.92);z-index:60;align-items:center;justify-content:center;padding:20px';s.innerHTML='<div style="background:#161616;border:1px solid #333;border-radius:24px;padding:28px;max-width:380px;width:100%;text-align:center"><h2>Welcome to Maya</h2><button id="googleSignInBtn" style="display:block;width:100%;padding:15px;margin:10px 0;border-radius:999px;border:0;background:#fff;color:#111;font-weight:800">Continue with Google</button><button id="appleSignInBtn" style="display:block;width:100%;padding:15px;margin:10px 0;border-radius:999px;background:#000;color:#fff;border:1px solid #444;font-weight:800">Continue with Apple</button><button id="emailSignUpBtn" style="display:block;width:100%;padding:15px;margin:10px 0;border-radius:999px;border:0;background:#0a84ff;color:#fff;font-weight:800">Sign up with email</button><button id="loginCloseBtn" style="background:none;border:0;color:#aaa;font-weight:800;padding:10px">Close</button></div>';document.body.appendChild(s);(document.getElementById('googleSignInBtn')||{}).onclick=window.mayaGoogleSignIn;(document.getElementById('appleSignInBtn')||{}).onclick=window.mayaAppleSignIn;(document.getElementById('emailSignUpBtn')||{}).onclick=function(){s.style.display='none';window.mayaAccount.signIn().then(function(){window.mayaProfileRender();});};(document.getElementById('loginCloseBtn')||{}).onclick=function(){s.style.display='none';};}s.style.display='flex';};
function mayaSetUser(u){localStorage.setItem('maya_user',JSON.stringify(u));window.mayaProfileRender();var s=document.getElementById('loginScreen');if(s)s.style.display='none';speak('Welcome, '+u.name+'.');}
window.mayaGoogleSignIn=function(){if(!window.MAYA_GOOGLE_CLIENT_ID){add('Google sign-in needs a Google client ID set in MAYA_GOOGLE_CLIENT_ID. Use email sign up for now.');speak('Google sign-in is not set up yet. Use email sign up for now.');return;}var sc=document.createElement('script');sc.src='https://accounts.google.com/gsi/client';sc.onload=function(){google.accounts.id.initialize({client_id:window.MAYA_GOOGLE_CLIENT_ID,callback:function(r){try{var p=JSON.parse(atob(r.credential.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));mayaSetUser({name:p.name||p.email,email:p.email,provider:'google',picture:p.picture||''});}catch(e){}}});google.accounts.id.prompt();};document.head.appendChild(sc);};
window.mayaAppleSignIn=function(){if(!window.MAYA_APPLE_CLIENT_ID){add('Apple sign-in needs an Apple client ID set in MAYA_APPLE_CLIENT_ID. Use email sign up for now.');speak('Apple sign-in is not set up yet. Use email sign up for now.');return;}var sc=document.createElement('script');sc.src='https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/en_US/appleid.auth.js';sc.onload=function(){AppleID.auth.init({clientId:window.MAYA_APPLE_CLIENT_ID,scope:'name email',redirectURI:location.href,usePopup:true});AppleID.auth.signIn().then(function(r){var u=r.user||{};mayaSetUser({name:((u.name&&u.name.firstName)||'Apple user'),email:u.email||'',provider:'apple'});}).catch(function(){});};document.head.appendChild(sc);};
(function(){var returning=window.mayaProfileRender();if(returning)add('Welcome back, '+returning.name+'.');var chip=document.getElementById('profileChip');if(chip)chip.onclick=function(){var u=window.mayaProfileRender();if(u){if(confirm('Signed in as '+u.name+'. Sign out?')){localStorage.removeItem('maya_user');window.mayaProfileRender();}}else window.mayaLoginScreen();};})();
window.mayaCard=function(title,node){var card=document.createElement('div');card.style.cssText='background:#161616;border:1px solid #333;border-radius:18px;overflow:hidden;margin:10px 0';var head=document.createElement('div');head.textContent=title;head.style.cssText='padding:10px 14px;font-weight:800;background:#1c1c1c';card.appendChild(head);if(typeof node==='string'){var b=document.createElement('div');b.innerHTML=node;card.appendChild(b);}else if(node)card.appendChild(node);log.appendChild(card);log.scrollTop=log.scrollHeight;return card;};
window.mayaMiniBrowser=function(title,body){var d=document.createElement('div');if(body&&body.nodeType)d.appendChild(body);else if(/^https?:\/\//.test(body||'')){var f=document.createElement('iframe');f.src=body;f.style.cssText='width:100%;height:320px;border:0;background:#fff';d.appendChild(f);}else d.innerHTML=body||'';return window.mayaCard(title,d);};
window.mayaFiles=(function(){function esc(s){return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;');}function pdfBlob(title,text){var lines=(title+'\n\n'+text).split('\n').slice(0,45);var stream='BT /F1 14 Tf 50 750 Td '+lines.map(function(l){return '('+l.replace(/\\/g,'').replace(/\(/g,'').replace(/\)/g,'').slice(0,90)+') Tj 0 -18 Td';}).join(' ')+' ET';var objs=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];var out='%PDF-1.4\n',off=[];objs.forEach(function(o,i){off[i]=out.length;out+=(i+1)+' 0 obj\n'+o+'\nendobj\n';});var xref=out.length;out+='xref\n0 6\n0000000000 65535 f \n'+off.map(function(o){return String(o).padStart(10,'0')+' 00000 n \n';}).join('')+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF';return new Blob([out],{type:'application/pdf'});}function make(type,title,text){type=(type||'pdf').toLowerCase();title=title||'Maya file';text=text||'';var blob,name=title.replace(/[^a-z0-9]+/gi,'-').replace(/^-|-$/g,'')||'maya-file';if(type==='pdf'){blob=pdfBlob(title,text);name+='.pdf';}else if(type==='html'){blob=new Blob(['<!doctype html><title>'+esc(title)+'</title><pre>'+esc(text)+'</pre>'],{type:'text/html'});name+='.html';}else if(type==='csv'){blob=new Blob([text],{type:'text/csv'});name+='.csv';}else if(type==='json'){blob=new Blob([text],{type:'application/json'});name+='.json';}else{blob=new Blob([title+'\n\n'+text],{type:'text/plain'});name+='.'+(type==='md'?'md':'txt');}var url=URL.createObjectURL(blob);var d=document.createElement('div');d.style.cssText='padding:14px';d.innerHTML='<div style="font-weight:800;margin-bottom:8px">'+esc(name)+'</div><pre style="white-space:pre-wrap;color:#ccc;max-height:160px;overflow:auto">'+esc(text.slice(0,1200))+'</pre>';var row=document.createElement('div');row.style.cssText='display:flex;gap:8px;flex-wrap:wrap;margin-top:10px';function btn(label,fn){var b=document.createElement('button');b.textContent=label;b.style.cssText='background:#0a84ff;color:#fff;border:0;border-radius:999px;padding:10px 16px;font-weight:800;cursor:pointer';b.onclick=fn;row.appendChild(b);}btn('Download',function(){var a=document.createElement('a');a.href=url;a.download=name;a.click();});btn('Send to Muse',async function(){try{var file=new File([blob],name,{type:blob.type});if(navigator.canShare&&navigator.canShare({files:[file]}))await navigator.share({files:[file],title:title,text:'Sent from Maya'});else{var a=document.createElement('a');a.href=url;a.download=name;a.click();add('Downloaded '+name+'. Attach it in Muse.');}}catch(e){}});btn('Save to Drive',function(){window.mayaGoogle.save(name,blob);});btn('Make Google Doc',function(){window.mayaGoogle.createDoc(title,text);});d.appendChild(row);window.mayaCard('📄 '+title,d);speak('Your file is ready. Download it, send it to Muse, or save it to Drive.');return{name:name,blob:blob,url:url};}async function ask(){var type=prompt('File type: pdf, doc, sheet, slides, txt, md, csv, html, json','pdf');if(!type)return;var title=prompt('File title','Maya file');if(!title)return;var text=prompt('What should Maya put in it?','');if(text===null)return;if(/doc|sheet|slides|presentation|spreadsheet/i.test(type)&&confirm('Make it as a Google file instead?')){if(/sheet/i.test(type))return window.mayaGoogle.createSheet(title,text);return window.mayaGoogle.createDoc(title,text);}make(type,title,text);}return{make:make,ask:ask};})();
window.mayaGoogle=(function(){var CLIENT_ID=window.MAYA_GOOGLE_CLIENT_ID,token=localStorage.getItem('maya_google_token')||'',SCOPES='https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/documents https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.send';function loadGIS(){return new Promise(function(res,rej){if(window.google&&google.accounts)return res();var s=document.createElement('script');s.src='https://accounts.google.com/gsi/client';s.onload=res;s.onerror=rej;document.head.appendChild(s);});}async function connect(){await loadGIS();return new Promise(function(res){var tc=google.accounts.oauth2.initTokenClient({client_id:CLIENT_ID,scope:SCOPES,callback:function(r){if(r.access_token){token=r.access_token;localStorage.setItem('maya_google_token',token);add('Google connected. I can use Drive, Docs, Sheets, Calendar, and Gmail with your approval.');speak('Google connected.');}res(token);}});tc.requestAccessToken();});}async function api(url,opts){if(!token)await connect();opts=opts||{};opts.headers=Object.assign({Authorization:'Bearer '+token},opts.headers||{});var r=await fetch(url,opts);if(r.status===401){token='';await connect();opts.headers.Authorization='Bearer '+token;r=await fetch(url,opts);}return r;}async function save(name,blob){var meta={name:name};var form=new FormData();form.append('metadata',new Blob([JSON.stringify(meta)],{type:'application/json'}));form.append('file',blob);var r=await api('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart',{method:'POST',body:form});var d=await r.json();add(d.id?('Saved to Drive: '+name):'Drive save failed. Connect Google and try again.');}async function createDoc(title,text){var r=await api('https://docs.googleapis.com/v1/documents',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({title:title})});var d=await r.json();if(d.documentId&&text)await api('https://docs.googleapis.com/v1/documents/'+d.documentId+':batchUpdate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({requests:[{insertText:{location:{index:1},text:text}}]})});window.mayaMiniBrowser('Google Doc','<div style="padding:14px"><a style="color:#0a84ff" target="_blank" href="https://docs.google.com/document/d/'+d.documentId+'/edit">Open '+title+'</a></div>');}async function createSheet(title,text){var r=await api('https://sheets.googleapis.com/v4/spreadsheets',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({properties:{title:title}})});var d=await r.json();window.mayaMiniBrowser('Google Sheet','<div style="padding:14px"><a style="color:#0a84ff" target="_blank" href="'+(d.spreadsheetUrl||'#')+'">Open '+title+'</a><pre>'+String(text||'')+'</pre></div>');}async function list(q){var url='https://www.googleapis.com/drive/v3/files?pageSize=20&fields=files(id,name,mimeType,webViewLink)'+(q?'&q='+encodeURIComponent("name contains '"+q.replace(/'/g,'')+"'"):'');var r=await api(url);var d=await r.json();window.mayaMiniBrowser('Google Drive','<div style="padding:14px">'+(d.files||[]).map(function(f){return '<div><a style="color:#0a84ff" target="_blank" href="'+f.webViewLink+'">'+f.name+'</a></div>';}).join('')+'</div>');}async function calendar(){var r=await api('https://www.googleapis.com/calendar/v3/calendars/primary/events?maxResults=10&singleEvents=true&orderBy=startTime&timeMin='+encodeURIComponent(new Date().toISOString()));var d=await r.json();add('Calendar: '+((d.items||[]).map(function(e){return e.summary+' '+(e.start.dateTime||e.start.date);}).join('; ')||'nothing coming up'));}async function gmail(q){var r=await api('https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=10&q='+encodeURIComponent(q||''));var d=await r.json();add('Gmail found '+((d.messages||[]).length)+' messages for: '+(q||'inbox'));}async function sendGmail(to,subject,body){if(!confirm('Send email to '+to+'?'))return;var raw=btoa('To: '+to+'\r\nSubject: '+subject+'\r\n\r\n'+body).replace(/\+/g,'-').replace(/\//g,'_');await api('https://gmail.googleapis.com/gmail/v1/users/me/messages/send',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({raw:raw})});add('Email sent to '+to);}return{connect:connect,save:save,createDoc:createDoc,createSheet:createSheet,list:list,search:list,calendar:calendar,gmail:gmail,sendGmail:sendGmail};})();
window.mayaBrowser={open:function(q){q=(q||'').trim();if(!q)q=prompt('Search the web or enter a website','')||'';if(!q)return;var url=/^https?:\/\//i.test(q)?q:(/^[^\s]+\.[a-z]{2,}/i.test(q)?'https://'+q:'https://duckduckgo.com/?q='+encodeURIComponent(q));var d=document.createElement('div');var bar=document.createElement('div');bar.style.cssText='display:flex;gap:8px;padding:10px;flex-wrap:wrap';[['Open full',url],['Search','https://duckduckgo.com/?q='+encodeURIComponent(q)],['Wikipedia','https://en.wikipedia.org/wiki/Special:Search?search='+encodeURIComponent(q)]].forEach(function(x){var a=document.createElement('a');a.textContent=x[0];a.href=x[1];a.target='_blank';a.style.cssText='background:#0a84ff;color:#fff;border-radius:999px;padding:9px 14px;font-weight:800;text-decoration:none';bar.appendChild(a);});var share=document.createElement('button');share.textContent='Send to Muse';share.style.cssText='background:#1c1c1c;color:#fff;border:1px solid #333;border-radius:999px;padding:9px 14px;font-weight:800';share.onclick=function(){if(navigator.share)navigator.share({title:q,url:url,text:q});};bar.appendChild(share);var f=document.createElement('iframe');f.src=url;f.style.cssText='width:100%;height:320px;border:0;background:#fff';d.appendChild(bar);d.appendChild(f);window.mayaCard('🌐 Browser',d);}};
(function(){var fb=document.getElementById('filesBtn');if(fb)fb.onclick=function(){window.mayaFiles.ask();};var gb=document.getElementById('googleBtn');if(gb)gb.onclick=function(){window.mayaGoogle.connect();};var bb=document.getElementById('browserBtn');if(bb)bb.onclick=function(){window.mayaBrowser.open();};})();
window.mayaRoute=function(message){if(!message)return false;var m=message;if(/connect google|google drive|my drive/i.test(m)&&!/search|find|list/i.test(m)){window.mayaGoogle.connect();return true;}if(/(search|find|list).*(drive|google doc)/i.test(m)){window.mayaGoogle.list(m.replace(/.*(drive|docs?)\s*(for)?/i,''));return true;}if(/calendar|my schedule/i.test(m)){window.mayaGoogle.calendar();return true;}if(/gmail|my email|search email/i.test(m)){window.mayaGoogle.gmail(m.replace(/.*(gmail|email)\s*(for)?/i,''));return true;}if(/(make|create|generate).*(pdf|file|document|doc|spreadsheet|sheet|slides|presentation)/i.test(m)){var type=/pdf/i.test(m)?'pdf':/sheet|spreadsheet/i.test(m)?'sheet':/slides|presentation/i.test(m)?'slides':'doc';
add(m,true);add('Writing it first, then making your '+type.toUpperCase()+'…');
var convo='';document.querySelectorAll('#log .row .bubble').forEach(function(b){convo+=b.textContent+'\n';});
var saved='';try{saved=(JSON.parse(localStorage.getItem('maya_saved_chat')||'[]')).join('\n');}catch(e){}
fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:'Write the full finished content for a '+type+' file. User request: '+m+'\n\nUse this conversation and what was agreed, do not just repeat the request:\n'+(convo||saved).slice(-6000)+'\n\nReturn only the file content, clear title first line, plain simple words, complete and ready to download.'})})
.then(function(r){return r.json();}).then(function(j){var content=(j&&j.reply)||'';
 if(!content)throw new Error('empty');
 var title=content.split('\n')[0].replace(/^#\s*/,'').slice(0,60)||('Maya '+type);
 add(content);window.mayaFiles.make(type,title,content);})
.catch(function(){add('I could not write that file content. Try again.');});
return true;}if(/^(browse|search the web|open website|go to)\b/i.test(m)){window.mayaBrowser.open(m.replace(/^(browse|search the web for|search the web|open website|go to)\s*/i,''));return true;}return false;};
try{mayaPrompt+='\nFiles and Google: you can make PDF, Word-style docs, sheets, slides, text, CSV, HTML and JSON files as cards in chat with Download, Send to Muse, Save to Drive and Make Google Doc. With Connect Google and user approval you can use Drive, Docs, Sheets, Calendar and Gmail. Never send email, share, delete or change Google data without explicit approval for that action. Use the Browser card to open and search websites.';}catch(e){}
(document.getElementById('talkBtn')||{}).onclick=function(){var sheet=document.getElementById('talkSheet');if(sheet)sheet.style.display='block';q.focus();};
starterButtons.forEach(function(button){button.addEventListener('click',function(){sendMessage(button.textContent.trim(),false);});});
followupButtons.forEach(function(button){button.addEventListener('click',function(){
  var label=button.textContent.trim();
  if(label==='Go deeper')sendMessage('Go deeper on your last answer with a full analysis.',true);
  else if(label==='Give me an example')sendMessage('Give me a simple example of that.',false);
  else if(label==='Explain simpler')sendMessage('Explain that simpler, like I am a child.',false);
  else if(label==='Clear memory')sendMessage('Forget my memories',false);
});});
window.mayaFaceTracker=(function(){var started=false,video=null,lm=null,lastTurn=0;
async function start(){if(started)return;started=true;try{var stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user'},audio:false});video=document.createElement('video');video.srcObject=stream;video.playsInline=true;video.muted=true;await video.play();if(!window.__mp)await new Promise(function(r){addEventListener('mpready',r,{once:true});});var vision=await window.__mp.FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm');lm=await window.__mp.FaceLandmarker.createFromOptions(vision,{baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task'},runningMode:'VIDEO',numFaces:1,outputFaceBlendshapes:true});requestAnimationFrame(loop);}catch(e){started=false;}}
function bs(res,name){try{var cats=res.faceBlendshapes[0].categories;for(var i=0;i<cats.length;i++)if(cats[i].categoryName===name)return cats[i].score;}catch(e){}return 0;}
function loop(){requestAnimationFrame(loop);if(!lm||!video||video.readyState<2)return;try{var res=lm.detectForVideo(video,performance.now());var pts=res.faceLandmarks&&res.faceLandmarks[0];if(!pts)return;var nose=pts[1],eyeL=pts[159],eyeR=pts[386],chin=pts[152],lipTop=pts[13],lipBot=pts[14],cornerL=pts[61],cornerR=pts[291];mx=(nose.x-.5)*2;my=(nose.y-.5)*2;var roll=Math.atan2(eyeR.y-eyeL.y,eyeR.x-eyeL.x);var mouthOpen=Math.max(bs(res,'jawOpen'),Math.max(0,Math.min(1,(lipBot.y-lipTop.y)*8)));var smile=Math.max(bs(res,'mouthSmileLeft'),bs(res,'mouthSmileRight'));var blink=Math.max(bs(res,'eyeBlinkLeft'),bs(res,'eyeBlinkRight'));var b=window.mayaFaceBridge;if(b){b.tracker={mx:mx,my:my,roll:roll,mouthOpen:mouthOpen,smile:smile,blink:blink,chin:chin,mouth:lipTop,lips:[cornerL,cornerR]};b.gaze.x=mx;b.gaze.y=-my;b.jaw=mouthOpen;b.blink=blink;if(b.au){b.au.corner=smile;b.au.tilt=roll;}}if(typeof AU!=='undefined'){AU.corner=smile;AU.tilt=roll;}if(Math.abs(mx)>.72&&performance.now()-lastTurn>4000&&typeof driveFace==='function'){lastTurn=performance.now();driveFace(mx>0?'turn-right':'turn-left');}}catch(e){}}
var micBtn=document.getElementById('mic');if(micBtn)micBtn.addEventListener('click',start);var av=document.getElementById('avatar');if(av)av.addEventListener('click',start);return{start:start};})();
/* Hyper3D Maya model layer */
window.mayaHyper3D=(function(){var base='https://superconductor3d.github.io/maya-ai/model/maya-hyper3d.glb';try{var holder=document.getElementById('avatar');if(!holder||typeof THREE==='undefined')return{url:base};holder.style.position='relative';var canvas=document.createElement('canvas');canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;z-index:3;pointer-events:none';holder.appendChild(canvas);var renderer=new THREE.WebGLRenderer({canvas:canvas,alpha:true,antialias:true});renderer.setSize(420,340);renderer.setPixelRatio(Math.min(2,devicePixelRatio));var scene=new THREE.Scene();var camera=new THREE.PerspectiveCamera(36,420/340,.1,100);camera.position.set(0,0,5.2);scene.add(new THREE.AmbientLight(0xffffff,1.2));var key=new THREE.DirectionalLight(0xffffff,1.6);key.position.set(2,3,4);scene.add(key);var fill=new THREE.DirectionalLight(0xffffff,.6);fill.position.set(-2,1,3);scene.add(fill);var model=null;if(THREE.GLTFLoader){new THREE.GLTFLoader().load(base,function(gltf){model=gltf.scene;var box=new THREE.Box3().setFromObject(model);var center=box.getCenter(new THREE.Vector3());var size=box.getSize(new THREE.Vector3());var maxDim=Math.max(size.x,size.y,size.z)||1;var s=2.35/maxDim;model.scale.setScalar(s);model.position.set(-center.x*s,-center.y*s,-center.z*s);model.traverse(function(o){if(o.isMesh)o.material=new THREE.MeshStandardMaterial({color:0xc9a189,roughness:.65,metalness:.05});});scene.add(model);},undefined,function(){});}
var t0=performance.now();(function loop(now){requestAnimationFrame(loop);var t=(now-t0)/1000;if(model){var b=window.mayaFaceBridge||{};var tr=b.tracker||{};var targetY=(tr.mx||mx||0)*.45+(b.head?b.head.y:0);var targetX=(tr.my||my||0)*.3+(b.head?b.head.x:0);var targetZ=(tr.roll||0)*.6+(b.head?b.head.z:0);model.rotation.y+=(targetY-model.rotation.y)*.08;model.rotation.x+=(targetX-model.rotation.x)*.08;model.rotation.z+=(targetZ-model.rotation.z)*.08;var mouth=(b.jaw||tr.mouthOpen||0);var breath=1+Math.sin(t*1.4)*.012;model.scale.y=model.scale.x*breath*(1+mouth*.04);model.position.y=Math.sin(t*1.4)*.02;}renderer.render(scene,camera);})(t0);}catch(e){}return{url:base};})();
/* Maya lip sync: viseme timeline from text + audio-energy mouth drive.
   The mouth only opens when real audio energy is present (or TTS boundary
   events fire), so she never mouths silence. Closed-lip visemes (m/b/p)
   force the mouth shut. */
window.mayaLipSync=(function(){
var VISEMES={a:'open',e:'open',i:'wide',o:'round',u:'round',w:'round',m:'closedLip',b:'closedLip',p:'closedLip',f:'teeth',v:'teeth',s:'teeth',z:'teeth',t:'teeth',d:'teeth',n:'teeth',l:'teeth',r:'round',k:'open',g:'open',h:'open',c:'teeth',j:'wide',y:'wide',q:'round',x:'teeth'};
var OPEN={open:1,round:.72,wide:.38,teeth:.22,closedLip:0};
var speaking=false,lip=0,viseme='closedLip',timeline=[],t0=0,raf=0,analyser=null,freq=null,level=0;
function buildTimeline(text,rate){timeline=[];var t=0;var words=String(text||'').toLowerCase().split(/\s+/);words.forEach(function(w){for(var i=0;i<w.length;i++){var v=VISEMES[w[i]];if(!v)continue;timeline.push({at:t,viseme:v,open:OPEN[v]});t+=62/(rate||1);}t+=90/(rate||1);});timeline.push({at:t,viseme:'closedLip',open:0});return t;}
function visemeAt(ms){var cur=timeline[0]||{viseme:'closedLip',open:0};for(var i=0;i<timeline.length;i++){if(timeline[i].at<=ms)cur=timeline[i];else break;}return cur;}
function loop(){raf=requestAnimationFrame(loop);var target=0;
 if(speaking){var cur=visemeAt(performance.now()-t0);viseme=cur.viseme;
  if(analyser){analyser.getByteFrequencyData(freq);var s=0;for(var i=2;i<40;i++)s+=freq[i];level=Math.min(1,(s/38)/150);}
  else level=.75;
  target=viseme==='closedLip'?0:cur.open*Math.min(1,level*1.6);}
 lip+=(target-lip)*.45;if(!speaking&&lip<.01){lip=0;cancelAnimationFrame(raf);raf=0;}}
function start(text,rate){buildTimeline(text,rate||.97);speaking=true;t0=performance.now();if(!raf)loop();}
function startAudio(audioEl,text,rate){try{var AC=window.AudioContext||window.webkitAudioContext;if(AC&&audioEl){if(!audioEl._mayaCtx){audioEl._mayaCtx=new AC();var src=audioEl._mayaCtx.createMediaElementSource(audioEl);analyser=audioEl._mayaCtx.createAnalyser();analyser.fftSize=256;freq=new Uint8Array(analyser.frequencyBinCount);src.connect(analyser);analyser.connect(audioEl._mayaCtx.destination);}if(audioEl._mayaCtx.state==='suspended')audioEl._mayaCtx.resume();}}catch(e){analyser=null;}
 start(text,rate);}
function stop(){speaking=false;viseme='closedLip';}
return{start:start,startAudio:startAudio,stop:stop,get lip(){return lip;},get viseme(){return viseme;},get speaking(){return speaking;}};})();
/* Hyper3D Maya immersed: GLB projected with the live video's own framing.
   The model replaces the flat video once loaded; the video keeps playing
   underneath as the motion source, so head turns, nods and lip motion are
   the real captured movement, rendered on the 3D face. */
window.mayaHyper3D=(function(){
var holder=document.getElementById('avatar');if(!holder||!window.THREE||!THREE.GLTFLoader)return{hyperReady:false};
holder.style.position='relative';holder.style.overflow='hidden';
var canvas=document.createElement('canvas');
canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;z-index:3;pointer-events:none;opacity:0;transition:opacity .6s ease';
holder.appendChild(canvas);
var renderer=new THREE.WebGLRenderer({canvas:canvas,alpha:true,antialias:true});
renderer.setPixelRatio(Math.min(2,window.devicePixelRatio||1));
renderer.outputEncoding=THREE.sRGBEncoding;
var scene=new THREE.Scene();
var camera=new THREE.PerspectiveCamera(28,1,.1,100);camera.position.set(0,0,5.4);
scene.add(new THREE.AmbientLight(0xffffff,.85));
var key=new THREE.DirectionalLight(0xffffff,.9);key.position.set(1.5,2,3);scene.add(key);
var fill=new THREE.DirectionalLight(0xffd9c0,.35);fill.position.set(-2,0,2);scene.add(fill);
var model=null,hyperReady=false,videoEl=null,mixers=[];
function resize(){var w=holder.clientWidth||420,h=holder.clientHeight||340;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
resize();addEventListener('resize',resize);
var uniforms={uVideo:{value:null},uJaw:{value:0},uBlink:{value:0},uSpeaking:{value:0}};
new THREE.GLTFLoader().load('https://superconductor3d.github.io/maya-ai/model/maya-hyper3d.glb',function(gltf){
 model=gltf.scene;
 var box=new THREE.Box3().setFromObject(model);var size=box.getSize(new THREE.Vector3());var center=box.getCenter(new THREE.Vector3());
 var s=2.35/Math.max(size.x,size.y);model.scale.setScalar(s);
 model.position.set(-center.x*s,-center.y*s+.08,-center.z*s);
 var videoTex=new THREE.VideoTexture(videoEl||document.createElement('video'));
 videoTex.encoding=THREE.sRGBEncoding;uniforms.uVideo.value=videoTex;
 model.traverse(function(o){if(o.isMesh){o.material=new THREE.ShaderMaterial({uniforms:uniforms,
  vertexShader:'varying vec2 vUv;varying vec3 vN;uniform float uJaw;void main(){vUv=uv;vN=normalMatrix*normal;vec3 p=position;float jaw=smoothstep(.62,.95,uv.y);p.y-=uJaw*.045*jaw;p.z+=uJaw*.02*jaw;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}',
  fragmentShader:'varying vec2 vUv;varying vec3 vN;uniform sampler2D uVideo;uniform float uBlink;uniform float uSpeaking;void main(){vec2 uv=vec2(vUv.x,1.-vUv.y);vec2 faceUv=vec2(.5+(uv.x-.5)*.62,.5+(uv.y-.5)*.78);vec3 col=texture2D(uVideo,faceUv).rgb;float light=.72+.28*max(dot(normalize(vN),normalize(vec3(.4,.5,.8))),0.);col*=light;vec2 mouthC=vec2(.5,.68);vec2 mouthW=vec2(.09,.025);float mouth=smoothstep(1.,.4,length((uv-mouthC)/mouthW));col*=1.-uSpeaking*mouth*.55;col*=1.-uBlink*.12;gl_FragColor=vec4(col,1.);}'});}});
 scene.add(model);hyperReady=true;canvas.style.opacity='0';
 
},undefined,function(){hyperReady=false;canvas.remove();});
var clock=performance.now();
(function frame(now){requestAnimationFrame(frame);var dt=Math.min(50,now-clock);clock=now;
 var b=window.mayaFaceBridge||{};var head=b.head||{x:0,y:0,z:0};var gaze=b.gaze||{x:0,y:0};
 if(model){var lip=window.mayaLipSync?mayaLipSync.lip:0;
  uniforms.uJaw.value=window.mayaLipSync&&mayaLipSync.speaking?lip:0;
  uniforms.uSpeaking.value=window.mayaLipSync&&mayaLipSync.speaking?lip:0;
  uniforms.uBlink.value=b.blink||0;
  var targetY=head.y+(b.tracker?b.tracker.mx*.35:0)+gaze.x*.06;
  var targetX=head.x+(b.tracker?-b.tracker.my*.2:0)-gaze.y*.04;
  model.rotation.y+=(targetY-model.rotation.y)*.08;
  model.rotation.x+=(targetX-model.rotation.x)*.08;
  model.rotation.z+=(((head.z||0)+(b.tracker?b.tracker.roll*.5:0))-model.rotation.z)*.08;
  model.position.y=.08+Math.sin(now/1150)*.008;}
 renderer.render(scene,camera);})(clock);
return{get hyperReady(){return hyperReady;},setVideo:function(v){videoEl=v;if(uniforms.uVideo.value&&v){uniforms.uVideo.value.image=v;uniforms.uVideo.value.needsUpdate=true;}}};})();
var SR=window.SpeechRecognition||window.webkitSpeechRecognition;
window.mayaListen=function(){if(!SR||!window.mayaAutoVoice)return;var r=new SR();r.lang='en-US';r.onresult=function(e){q.value=e.results[0][0].transcript;document.getElementById('f').requestSubmit();};r.onerror=function(){};try{r.start();}catch(e){}};
(document.getElementById('mic')||{}).onclick=function(){if(!SR){add('Voice talk needs Safari mic permission. Type to me.');return;}window.mayaAutoVoice=true;speak('Listening. Talk to me.');setTimeout(function(){if(window.mayaListen)window.mayaListen();},1800);};
if(window.mayaAnim)mayaAnim('thinking');setTimeout(function(){speak('Hi, I am Maya. Ask me anything.');},1400);addEventListener('pointerdown',function once(){speak('Hi, I am Maya. Ask me anything.');removeEventListener('pointerdown',once);});

/* Maya next features: vision, saved chats/memory, reminders, wake word,
   weather, calculator, timer, notes/todo, translate, convert, summarize. */
window.mayaNext=(function(){
var GEMINI='https://nrthmgloneaydtgfxurh.supabase.co/functions/v1/maya-gemini';
function store(k,v){try{if(v===undefined)return JSON.parse(localStorage.getItem(k)||'null');localStorage.setItem(k,JSON.stringify(v));}catch(e){return null;}}
function sayAdd(t){add(t);speak(t);}
function card(title,html){if(window.mayaCard){var d=document.createElement('div');d.style.cssText='padding:14px;line-height:1.5';d.innerHTML=html;return window.mayaCard(title,d);}add(title);}
/* Buttons in Talk sheet */
function addButtons(){return; /* no choice buttons: ask Maya anything */
 var sheet=document.getElementById('talkSheet');if(!sheet||document.getElementById('mayaNextBtns'))return;
 var row=document.createElement('div');row.id='mayaNextBtns';
 row.style.cssText='display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-bottom:12px';
 [['📷 Photo vision',vision],['🧠 Memory',memoryPanel],['⏰ Reminders',remindersPanel],['🎙 Wake word',toggleWake],['🌦 Weather',function(){weather('');}],['🧮 Calculator',function(){var e=prompt('Math, like 25*4+10');if(e)calc(e);}],['📝 Notes',notesPanel],['✅ To-do',todoPanel]]
 .forEach(function(x){var b=document.createElement('button');b.type='button';b.textContent=x[0];
  b.style.cssText='background:#1c1c1c;color:#fff;border:1px solid #333;border-radius:999px;padding:10px 14px;font-weight:800';
  b.onclick=function(){sheet.style.display='none';x[1]();};row.appendChild(b);});
 sheet.insertBefore(row,sheet.children[1]||null);
}
/* 1 Camera vision */
function vision(){
 var input=document.createElement('input');input.type='file';input.accept='image/*';input.setAttribute('capture','environment');
 input.onchange=function(){var f=input.files[0];if(!f)return;
  var img=new Image();img.onload=function(){
   var scale=Math.min(1,1024/Math.max(img.width,img.height));
   var c=document.createElement('canvas');c.width=Math.round(img.width*scale);c.height=Math.round(img.height*scale);
   c.getContext('2d').drawImage(img,0,0,c.width,c.height);
   var data=c.toDataURL('image/jpeg',.82),b64=data.split(',')[1];
   var q=prompt('What should Maya look for?','Describe this photo simply. What is in it?')||'Describe this photo simply.';
   card('📷 Photo','<img src="'+data+'" style="width:100%;border-radius:12px"><p>Looking…</p>');
   fetch(GEMINI,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({message:'You are Maya, warm Black Chicago voice, plain simple words. Answer about this photo: '+q,imageBase64:b64,mimeType:'image/jpeg'})})
   .then(function(r){return r.json();}).then(function(j){sayAdd(j.reply||'I could not see that photo clear. Try again.');})
   .catch(function(){sayAdd('Vision could not connect. Try again.');});
  };img.src=URL.createObjectURL(f);};
 input.click();
}
/* 2 Saved chats + memory profile */
function saveChat(){
 var rows=[];document.querySelectorAll('#log .row .bubble').forEach(function(b){rows.push(b.textContent);});
 store('maya_saved_chat',rows.slice(-60));
}
function memoryPanel(){
 var user=store('maya_user')||{},mem=store('maya_memories')||[],chat=store('maya_saved_chat')||[];
 card('🧠 Maya memory','<b>Profile:</b> '+(user.name||'Not signed in')+'<br><b>Memories:</b> '+(mem.length?mem.join('<br>'):'None yet. Say: remember I like…')+'<br><b>Saved chat lines:</b> '+chat.length+'<br><br><button id="mayaRestoreChat" style="background:#0a84ff;color:#fff;border:0;border-radius:999px;padding:10px 16px;font-weight:800">Restore saved chat</button> <button id="mayaClearChat" style="background:#1c1c1c;color:#fff;border:1px solid #333;border-radius:999px;padding:10px 16px;font-weight:800">Clear saved chat</button>');
 setTimeout(function(){
  var r=document.getElementById('mayaRestoreChat'),c=document.getElementById('mayaClearChat');
  if(r)r.onclick=function(){chat.forEach(function(t){add(t);});sayAdd('Saved chat restored.');};
  if(c)c.onclick=function(){store('maya_saved_chat',[]);sayAdd('Saved chat cleared.');};
 },50);
}
/* 3 Reminders */
function reminders(){return store('maya_reminders')||[];}
function setReminder(text,when){
 var list=reminders();list.push({text:text,when:when,done:false});store('maya_reminders',list);
 if(window.Notification&&Notification.permission==='default')Notification.requestPermission();
 sayAdd('Reminder set for '+new Date(when).toLocaleString()+': '+text);
}
function parseReminder(m){
 var text=m.replace(/remind me( to)?/i,'').trim(),when=null,now=Date.now(),x;
 if(x=text.match(/in (\d+) (minute|hour|day)s?/i)){when=now+x[1]*({minute:60000,hour:3600000,day:86400000}[x[2].toLowerCase()]);text=text.replace(x[0],'').trim();}
 else if(x=text.match(/at (\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i)){
  var d=new Date();var h=+x[1];if(x[3]&&x[3].toLowerCase()==='pm'&&h<12)h+=12;if(x[3]&&x[3].toLowerCase()==='am'&&h===12)h=0;
  d.setHours(h,+(x[2]||0),0,0);if(d.getTime()<=now)d.setDate(d.getDate()+1);when=d.getTime();text=text.replace(x[0],'').trim();}
 if(!when)when=now+3600000;
 setReminder(text||'Reminder',when);
}
function remindersPanel(){
 var list=reminders().filter(function(r){return !r.done;});
 card('⏰ Reminders',(list.length?list.map(function(r){return '• '+new Date(r.when).toLocaleString()+' — '+r.text;}).join('<br>'):'No reminders yet.')+'<br><br>Say: “Remind me to call home at 6 pm” or “in 20 minutes”.');
}
setInterval(function(){
 var list=reminders(),changed=false;
 list.forEach(function(r){if(!r.done&&Date.now()>=r.when){r.done=true;changed=true;
  sayAdd('Reminder: '+r.text);
  if(window.Notification&&Notification.permission==='granted')new Notification('Maya reminder',{body:r.text});}});
 if(changed)store('maya_reminders',list);
},15000);
/* 4 Wake word */
var wakeOn=false,wakeRec=null;
function toggleWake(){
 var SR=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!SR){sayAdd('Wake word needs Safari or Chrome mic support. Tap Talk instead.');return;}
 if(wakeOn){wakeOn=false;try{wakeRec.stop();}catch(e){}sayAdd('Wake word off.');return;}
 wakeOn=true;wakeRec=new SR();wakeRec.continuous=true;wakeRec.interimResults=true;wakeRec.lang='en-US';
 wakeRec.onresult=function(e){
  var t='';for(var i=e.resultIndex;i<e.results.length;i++)t+=e.results[i][0].transcript;
  if(/\bmaya\b/i.test(t)){try{wakeRec.stop();}catch(err){}wakeOn=false;
   speak('Listening. Talk to me.');setTimeout(function(){if(window.mayaListen)mayaListen();},1600);}};
 wakeRec.onend=function(){if(wakeOn)try{wakeRec.start();}catch(e){}};
 wakeRec.onerror=function(){};
 try{wakeRec.start();sayAdd('Wake word on. Say Maya. Keep this page open — phones can pause listening in the background.');}
 catch(e){wakeOn=false;sayAdd('Wake word could not start. Tap Talk.');}
}
/* Every-feature toolbox */
function weather(place){
 function go(lat,lon,label){
  fetch('https://api.open-meteo.com/v1/forecast?latitude='+lat+'&longitude='+lon+'&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=auto')
  .then(function(r){return r.json();}).then(function(j){
   var c=j.current,d=j.daily;
   sayAdd('Weather '+(label||'near you')+': '+Math.round(c.temperature_2m)+' degrees, feels '+Math.round(c.apparent_temperature)+'. High '+Math.round(d.temperature_2m_max[0])+', low '+Math.round(d.temperature_2m_min[0])+'. Rain chance '+(d.precipitation_probability_max[0]||0)+' percent. Wind '+Math.round(c.wind_speed_10m)+' miles per hour.');
  }).catch(function(){sayAdd('Weather could not connect.');});
 }
 if(place){fetch('https://geocoding-api.open-meteo.com/v1/search?name='+encodeURIComponent(place)+'&count=1')
  .then(function(r){return r.json();}).then(function(j){var p=j.results&&j.results[0];
   if(p)go(p.latitude,p.longitude,'in '+p.name);else sayAdd('I could not find that place.');});}
 else if(navigator.geolocation)navigator.geolocation.getCurrentPosition(
  function(p){go(p.coords.latitude,p.coords.longitude,'near you');},
  function(){var p=prompt('City for weather?','Chicago');if(p)weather(p);});
 else weather('Chicago');
}
function calc(expr){
 var clean=expr.replace(/[^0-9+\-*/().% ]/g,'');
 try{var v=Function('"use strict";return('+clean+')')();sayAdd(expr+' = '+v);}
 catch(e){sayAdd('I could not work that math. Try like 25 times 4.');}
}
function notesPanel(){
 var notes=store('maya_notes')||[];
 var t=prompt('Notes:\n'+(notes.join('\n')||'None yet')+'\n\nAdd a note, or Cancel:');
 if(t){notes.push(new Date().toLocaleDateString()+' — '+t);store('maya_notes',notes);sayAdd('Note saved.');}
}
function todoPanel(){
 var todos=store('maya_todos')||[];
 var t=prompt('To-do:\n'+(todos.map(function(x,i){return (i+1)+'. '+x;}).join('\n')||'None yet')+'\n\nAdd one, or type done 1:');
 if(!t)return;
 var m=t.match(/^done (\d+)/i);
 if(m){todos.splice(+m[1]-1,1);store('maya_todos',todos);sayAdd('Done. To-do updated.');}
 else{todos.push(t);store('maya_todos',todos);sayAdd('Added to your to-do list.');}
}
function route(m){
 if(!m)return false;var x=m.toLowerCase();
 if(/remind me/.test(x)){parseReminder(m);return true;}
 if(/^(my )?reminders|show reminders/.test(x)){remindersPanel();return true;}
 if(/wake word|hands.?free|listen for maya/.test(x)){toggleWake();return true;}
 if(/photo vision|look at (this|a) photo|see this photo|camera/.test(x)){vision();return true;}
 if(/saved chat|my memory|what do you remember/.test(x)){memoryPanel();return true;}
 if(/weather/.test(x)){var p=m.replace(/.*weather( in| for)?/i,'').trim();weather(p.length>2?p:'');return true;}
 if(/^(calculate|math|what is) [\d(]/.test(x)||/^[\d(][\d\s+\-*/().%]*$/.test(x.trim())){
  calc(m.replace(/calculate|math|what is/gi,'').replace(/times/gi,'*').replace(/divided by/gi,'/'));return true;}
 if(/^(add a )?note[: ]|notes/.test(x)){notesPanel();return true;}
 if(/to-?do|todo/.test(x)){todoPanel();return true;}
 if(/timer|stopwatch/.test(x)){var n=(x.match(/(\d+) minute/)||[])[1]||5;
  sayAdd('Timer set for '+n+' minutes.');setTimeout(function(){sayAdd('Timer done. '+n+' minutes up.');},n*60000);return true;}
 if(/translate|summarize|convert \d/.test(x))return false; /* brain handles, grounded */
 return false;
}
var oldRoute=window.mayaRoute;
window.mayaRoute=function(m){if(route(m))return true;return oldRoute?oldRoute(m):false;};
setInterval(saveChat,8000);addEventListener('beforeunload',saveChat);
addButtons();setTimeout(addButtons,1000);
return{vision:vision,memory:memoryPanel,reminders:remindersPanel,wake:toggleWake,weather:weather,calc:calc,notes:notesPanel,todo:todoPanel,route:route};
})();
/* Response-first for EVERY task: brain writes/agrees content before tool runs. */
window.mayaResponseFirst=(function(){
 function convo(){var t='';document.querySelectorAll('#log .row .bubble').forEach(function(b){t+=b.textContent+'\n';});
  try{t+=(JSON.parse(localStorage.getItem('maya_saved_chat')||'[]')).join('\n');}catch(e){}return t.slice(-6000);}
 function brain(task,request){
  return fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:
   'You are Maya. Write the finished '+task+' content first, using this conversation and what was agreed. Do not repeat the user request as the content.\nUser request: '+request+'\nConversation:\n'+convo()+'\nReturn only the finished content/prompt, plain simple words, complete and ready.'})})
  .then(function(r){return r.json();}).then(function(j){return (j&&j.reply)||request;}).catch(function(){return request;});
 }
 function wrap(obj,name,task,argIndex){
  if(!obj||!obj[name]||obj[name].__mayaWrapped)return;
  var orig=obj[name];
  obj[name]=function(){
   var args=[].slice.call(arguments),req=String(args[argIndex]||'');
   if(req.length>600||args.__mayaDone)return orig.apply(obj,args);
   add('Writing it first, then doing it…');
   return brain(task,req).then(function(content){
    args[argIndex]=content;add(content.slice(0,1200));
    return orig.apply(obj,args);});
  };
  obj[name].__mayaWrapped=true;
 }
 function install(){
  wrap(window.mayaTools,'buildWebsite','website brief with full page copy, sections, prices/details agreed',0);
  if(window.mayaMedia){wrap(window.mayaMedia,'image','detailed image prompt',0);wrap(window.mayaMedia,'video','detailed video scene prompt',0);}
  if(window.mayaFiles)wrap(window.mayaFiles,'make','file',2);
  if(window.mayaGoogle){wrap(window.mayaGoogle,'createDoc','Google Doc',1);wrap(window.mayaGoogle,'createSheet','Google Sheet rows',1);wrap(window.mayaGoogle,'sendGmail','email body',2);}
 }
 install();setTimeout(install,1500);setTimeout(install,4000);
 return{brain:brain,install:install};
})();

/* Maya unblocker: legit multi-route fallbacks, no bot-check bypass.
   Brain: maya-ai -> Gemini -> DuckDuckGo Instant Answer + Wikipedia.
   Browser: embed -> DuckDuckGo search card + open full.
   Voice: ElevenLabs only, silent fail, words stay on screen. */
window.mayaUnblock=(function(){
 function ddg(q){
  return fetch('https://api.duckduckgo.com/?q='+encodeURIComponent(q)+'&format=json&no_html=1&skip_disambig=1')
  .then(function(r){return r.json();}).then(function(j){
   var parts=[];
   if(j.AbstractText)parts.push(j.AbstractText);
   if(j.Answer)parts.push(j.Answer);
   (j.RelatedTopics||[]).slice(0,5).forEach(function(t){if(t.Text)parts.push(t.Text);});
   return parts.join('\n');
  }).catch(function(){return '';});
 }
 function wiki(q){
  return fetch('https://en.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&exsentences=5&titles='+encodeURIComponent(q)+'&format=json&origin=*')
  .then(function(r){return r.json();}).then(function(j){
   var pages=j.query&&j.query.pages;if(!pages)return '';
   var first=Object.values(pages)[0];return (first&&first.extract)||'';
  }).catch(function(){return '';});
 }
 function brain(message){
  return fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:message})})
  .then(function(r){return r.json();}).then(function(j){if(j&&j.reply)return j.reply;throw new Error('empty');})
  .catch(function(){
   return fetch('https://nrthmgloneaydtgfxurh.supabase.co/functions/v1/maya-gemini',
    {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:message})})
   .then(function(r){return r.json();}).then(function(j){
    if(j&&j.reply&&!/busy|error|503/i.test(j.reply))return j.reply;throw new Error('gemini busy');});
  })
  .catch(function(){return Promise.all([ddg(message),wiki(message)]).then(function(x){
   var facts=(x[0]+'\n'+x[1]).trim();
   return facts?('Here is what I found:\n'+facts):'I could not reach my brain routes right now. Try again in a minute.';
  });});
 }
 /* DuckDuckGo AI + search in her mini browser, ask anything */
 function duckAI(q){
  var url='https://duck.ai/?q='+encodeURIComponent(q||'');
  if(window.mayaMiniBrowser)window.mayaMiniBrowser('🦆 DuckDuckGo AI',
   '<div style="padding:14px;line-height:1.5">DuckDuckGo AI opens full screen so it is not blocked in the small window.<br><br>'+
   '<a href="'+url+'" target="_blank" style="background:#0a84ff;color:#fff;border-radius:999px;padding:12px 20px;font-weight:800;text-decoration:none;display:inline-block">Open DuckDuckGo AI</a> '+
   '<a href="https://duckduckgo.com/?q='+encodeURIComponent(q||'')+'" target="_blank" style="background:#1c1c1c;color:#fff;border:1px solid #333;border-radius:999px;padding:12px 20px;font-weight:800;text-decoration:none;display:inline-block">DuckDuckGo Search</a></div>');
  ddg(q).then(function(facts){if(facts)add(facts);});
 }
 var oldRoute=window.mayaRoute;
 window.mayaRoute=function(m){
  if(m&&/(read|speak|say).*(out ?loud|aloud|anything)|read aloud|speak anything/i.test(m)){
   var bubbles=[].slice.call(document.querySelectorAll('#log .row .bubble'));
   var texts=bubbles.map(function(b){return b.textContent.trim();}).filter(function(t){return t.length>120&&!/read.*aloud/i.test(t);});
   var essay=texts.sort(function(a,b){return b.length-a.length;})[0]||'';
   if(!essay){try{essay=(JSON.parse(localStorage.getItem('maya_saved_chat')||'[]')).sort(function(a,b){return b.length-a.length;})[0]||'';}catch(e){}}
   if(essay){add('Reading it out loud now.');speak(essay);}
   else{add('Hi, I am Maya. Ask me anything.');speak('Hi, I am Maya. Ask me anything.');}
   return true;}
  if(m&&/download (maya|her|tor)|maya download/i.test(m)){
   window.open('bundle/maya-tor/open-maya-in-tor.html','_blank');
   add('Maya + Tor download page opened. No zip file.');return true;}
  if(m&&/tor browser|get tor|install tor/i.test(m)){
   if(window.mayaMiniBrowser)window.mayaMiniBrowser('🧅 Tor Browser',
    '<div style="padding:14px;line-height:1.6">Official Tor Browser host app. Install it, then open Maya inside Tor for the real Tor network.<br><br>'+
    '<a target="_blank" href="https://www.torproject.org/download/" style="background:#7d4698;color:#fff;border-radius:999px;padding:12px 20px;font-weight:800;text-decoration:none;display:inline-block">Get Tor Browser</a> '+
    '<a target="_blank" href="https://apps.apple.com/us/app/onion-browser/id519296448" style="background:#1c1c1c;color:#fff;border:1px solid #333;border-radius:999px;padding:12px 20px;font-weight:800;text-decoration:none;display:inline-block">Onion Browser iPhone</a><br><br>'+
    'Maya page to open inside Tor:<br><b>superconductor3d.github.io/maya-ai</b></div>');
   return true;}
  if(m&&/duckduckgo ai|duck ai|use duck/i.test(m)){duckAI(m.replace(/.*(duckduckgo ai|duck ai|use duck)\s*(to|for)?/i,''));return true;}
  return oldRoute?oldRoute(m):false;
 };
 /* Browser embed blocker: if iframe stays blank, offer DDG + open full */
 setInterval(function(){
  document.querySelectorAll('iframe:not(#mayaBrowserFrame)').forEach(function(f){
   if(f.__mayaChecked||!f.src)return;f.__mayaChecked=true;
   setTimeout(function(){
    try{if(f.contentWindow&&f.contentWindow.length===0)throw new Error('blank');}
    catch(e){
     var bar=document.createElement('div');bar.style.cssText='padding:10px;display:flex;gap:8px;flex-wrap:wrap';
     bar.innerHTML='<a target="_blank" href="'+f.src+'" style="background:#0a84ff;color:#fff;border-radius:999px;padding:9px 14px;font-weight:800;text-decoration:none">Open full</a>'+
      '<a target="_blank" href="https://duckduckgo.com/?q='+encodeURIComponent(f.src)+'" style="background:#1c1c1c;color:#fff;border:1px solid #333;border-radius:999px;padding:9px 14px;font-weight:800;text-decoration:none">DuckDuckGo</a>';
     if(f.parentNode)f.parentNode.insertBefore(bar,f);
    }
   },3500);
  });
 },2000);
 return{brain:brain,ddg:ddg,wiki:wiki,duckAI:duckAI};
})();
/* Clean ElevenLabs voice remake: chunk, cache, queue, prefetch, silent quota.
   Legit API only through maya-voice backend. No quota bypass. */
window.mayaVoiceClean=(function(){
 var cache={},queue=[],playing=false;
 function chunks(text){
  var clean=String(text||'').replace(/\s+/g,' ').trim(),out=[];
  while(clean.length>700){var cut=clean.lastIndexOf('. ',700);if(cut<200)cut=clean.lastIndexOf(' ',700);
   out.push(clean.slice(0,cut+1));clean=clean.slice(cut+1).trim();}
  if(clean)out.push(clean);return out;
 }
 function fetchAudio(text){
  if(cache[text])return Promise.resolve(cache[text]);
  return fetch('https://nrthmgloneaydtgfxurh.supabase.co/functions/v1/maya-voice',
   {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:text})})
  .then(function(r){if(!r.ok)throw new Error('voice '+r.status);return r.blob();})
  .then(function(b){var url=URL.createObjectURL(b);cache[text]=url;return url;});
 }
 function play(url){
  return new Promise(function(resolve){
   var a=new Audio(url);a.crossOrigin='anonymous';
   if(window.mayaLipSync)window.mayaLipSync.bind(a);
   a.onplaying=function(){if(window.mayaAnim)window.mayaAnim('talking');};
   a.onended=a.onerror=function(){if(window.mayaAnim)window.mayaAnim('thinking');resolve();};
   a.play().catch(resolve);
  });
 }
 function speak(text){
  var parts=chunks(text);if(!parts.length)return;
  queue.push.apply(queue,parts);
  if(playing)return;playing=true;
  (function next(){
   var part=queue.shift();
   if(!part){playing=false;return;}
   if(queue[0])fetchAudio(queue[0]).catch(function(){});
   fetchAudio(part).then(play).then(next).catch(next);
  })();
 }
 window.speak=speak;
 return{speak:speak,chunks:chunks,cache:cache};
})();
/* DuckDuckGo route: facts through DuckDuckGo, voice through ElevenLabs. */
window.mayaDuckVoice=function(question){
 if(window.mayaUnblock&&window.mayaUnblock.ddg){
  return window.mayaUnblock.ddg(question).then(function(facts){
   var text=facts||question;add(text);window.speak(text);return text;});
 }
 add(question);window.speak(question);
};
/* Maya own voice, no ElevenLabs: browser speech engine remade clean.
   Chicago Black girl tuning: US English female, warm rate/pitch, sentence queue. */
window.mayaOwnVoice=(function(){
 function pickVoice(){
  var voices=(window.speechSynthesis?speechSynthesis.getVoices():[])||[];
  var prefs=[/samantha/i,/zira/i,/google us english/i,/microsoft aria/i,/female/i];
  for(var i=0;i<prefs.length;i++){
   var v=voices.find(function(x){return prefs[i].test(x.name)&&/en[-_]US/i.test(x.lang);});
   if(v)return v;
  }
  return voices.find(function(x){return /en[-_]US/i.test(x.lang);})||voices[0]||null;
 }
 function chunks(text){
  var clean=String(text||'').replace(/\s+/g,' ').trim();
  var parts=clean.match(/[^.!?]+[.!?]+|[^.!?]+$/g)||[clean],out=[],cur='';
  parts.forEach(function(p){
   if((cur+' '+p).length>220&&cur){out.push(cur.trim());cur=p;}
   else cur+=' '+p;
  });
  if(cur.trim())out.push(cur.trim());
  return out.filter(Boolean);
 }
 function speak(text){
  if(!window.speechSynthesis)return;
  var parts=chunks(text);if(!parts.length)return;
  speechSynthesis.cancel();
  parts.forEach(function(part,index){
   var u=new SpeechSynthesisUtterance(part);
   u.voice=pickVoice();u.lang='en-US';u.rate=0.97;u.pitch=1.08;u.volume=1;
   u.onstart=function(){if(window.mayaAnim)window.mayaAnim('talking');};
   u.onend=u.onerror=function(){
    if(index===parts.length-1&&window.mayaAnim)window.mayaAnim('thinking');};
   speechSynthesis.speak(u);
  });
 }
 if(window.speechSynthesis)speechSynthesis.onvoiceschanged=pickVoice;
 window.speak=speak;
 return{speak:speak,pickVoice:pickVoice,chunks:chunks};
})();
/* Suno clone sound + own voice combined, DuckDuckGo/Tor search route.
   Suno signature clips for intro/greeting, own tuned voice for everything else. */
window.mayaSunoOwnVoice=(function(){
 var base=(location.hostname.indexOf('codepen')>-1)?'https://superconductor3d.github.io/maya-ai/':'';
 var clips=[
  {match:/ask me anything|i'?m maya|hi,? i am maya/i,src:base+'voice/eleven-intro.mp3'},
  {match:/^(hi|hey|hello)\b/i,src:base+'voice/greeting.mp3'}
 ];
 function playClip(src,thenText){
  var a=new Audio(src);a.crossOrigin='anonymous';
  a.onplaying=function(){if(window.mayaAnim)window.mayaAnim('talking');};
  a.onended=a.onerror=function(){
   if(window.mayaAnim)window.mayaAnim('thinking');
   if(thenText&&window.mayaOwnVoice)window.mayaOwnVoice.speak(thenText);};
  a.play().catch(function(){if(window.mayaOwnVoice)window.mayaOwnVoice.speak(thenText||'Hi, I am Maya. Ask me anything.');});
 }
 function speak(text){
  var clean=String(text||'').trim();
  for(var i=0;i<clips.length;i++){
   if(clips[i].match.test(clean)){
    var rest=clean.replace(/^[^.!?]*[.!?]\s*/,'');
    playClip(clips[i].src,rest.length>20?rest:'');
    return;
   }
  }
  if(window.mayaOwnVoice)window.mayaOwnVoice.speak(clean);
 }
 window.speak=speak;
 return{speak:speak,clips:clips};
})();
/* Better voice: Suno signature + ElevenLabs clone + own voice fallback.
   One combined CodePen module. Eleven when credits, own voice when not. */
window.mayaVoiceCombined=(function(){
 function speak(text){
  var clean=String(text||'').trim();if(!clean)return;
  if(/ask me anything|i'?m maya/i.test(clean)&&window.mayaSunoOwnVoice){
   window.mayaSunoOwnVoice.speak(clean);return;}
  var parts=window.mayaVoiceClean?window.mayaVoiceClean.chunks(clean):[clean];
  var mayaVoicePrefetch=parts.map(function(p){return fetch('https://nrthmgloneaydtgfxurh.supabase.co/functions/v1/maya-voice',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:p})}).then(function(r){if(!r.ok)throw new Error('voice');return r.blob();});});
  var i=0;
  function next(){
   if(i>=parts.length){if(window.mayaAnim)window.mayaAnim('thinking');return;}
   var part=parts[i++];
   mayaVoicePrefetch[i-1]
   .then(function(b){
    var a=new Audio(URL.createObjectURL(b));a.crossOrigin='anonymous';
    if(window.mayaLipSync)window.mayaLipSync.bind(a);
    a.onplaying=function(){if(window.mayaAnim)window.mayaAnim('talking');};
    a.onended=a.onerror=next;a.play().catch(next);})
   .catch(function(){
    if(part.length>80){parts.splice(i,0,part.slice(0,80),part.slice(80));}
    setTimeout(next,600);});
  }
  next();
 }
 window.speak=speak;
 return{speak:speak};
})();

/* Tor-style private route: DuckDuckGo + Wikipedia facts, combined voice speaks. */
window.mayaTorVoice=function(question){
 var ask=String(question||'').replace(/.*(tor|duckduckgo)\s*(search|ai)?\s*(for|to)?/i,'').trim()||question;
 if(window.mayaUnblock){
  return Promise.all([window.mayaUnblock.ddg(ask),window.mayaUnblock.wiki(ask)])
  .then(function(x){var text=(x[0]+'\n'+x[1]).trim()||'I could not find that in the private search route.';
   add(text);window.speak(text);return text;});
 }
 add(ask);window.speak(ask);
};
/* Combined voice + Hyper3D: every voice route drives face bridge/lip sync. */
window.mayaVoiceHyper=(function(){
 var timer=null;
 function start(text){
  stop();
  if(window.mayaAnim)window.mayaAnim('talking');
  var words=String(text||'').split(/\s+/),i=0;
  timer=setInterval(function(){
   var w=words[i++%Math.max(words.length,1)]||'';
   var open=/[aeiou]/i.test(w)?0.75:0.35;
   if(window.mayaFaceBridge){
    window.mayaFaceBridge.jaw=(window.mayaFaceBridge.jaw||0)*0.45+open*0.55;
    window.mayaFaceBridge.talking=true;
    window.mayaFaceBridge.viseme=/[oouw]/i.test(w)?3:/[eiy]/i.test(w)?4:/[bmp]/i.test(w)?1:2;
   }
   if(window.mayaLipSync&&window.mayaLipSync.setViseme)
    window.mayaLipSync.setViseme(window.mayaFaceBridge?window.mayaFaceBridge.viseme:2,open);
  },90);
 }
 function stop(){
  if(timer)clearInterval(timer);timer=null;
  if(window.mayaFaceBridge){window.mayaFaceBridge.jaw=0;window.mayaFaceBridge.talking=false;window.mayaFaceBridge.viseme=0;}
  if(window.mayaAnim)window.mayaAnim('thinking');
 }
 var combined=window.speak;
 window.speak=function(text){
  start(text);
  var est=Math.max(1600,String(text||'').length*62);
  setTimeout(stop,est);
  if(combined)combined(text);
 };
 return{start:start,stop:stop};
})();
/* Embedded browser in Maya system: DuckDuckGo/Tor-style private search built in. */
window.mayaEmbeddedBrowser=(function(){
 function open(query){
  var q=query||'Maya AI';
  var id='mayaEmbeddedBrowser';
  var old=document.getElementById(id);if(old)old.remove();
  var card=document.createElement('div');card.id=id;
  card.style.cssText='position:fixed;top:0;left:0;right:0;bottom:0;width:100vw;height:100dvh;z-index:9999;padding:0;background:#000;overflow:hidden;box-sizing:border-box';
  card.innerHTML=''+
   '<div style="display:none">'+
   '<input id="mayaBrowserQ" value="'+q.replace(/"/g,'')+'" style="flex:1;background:#000;color:#fff;border:1px solid #333;border-radius:999px;padding:11px 14px">'+
   '<button id="mayaBrowserGo" style="background:#0a84ff;color:#fff;border:0;border-radius:999px;padding:11px 18px;font-weight:900">Go</button></div>'+
   '<iframe id="mayaBrowserFrame" sandbox="allow-scripts allow-same-origin allow-forms allow-popups" '+
   'style="width:100vw;height:100dvh;border:0;border-radius:0;background:#000;display:block" '+
   'src="https://superconductor3d.github.io/maya-ai/?mirror=1"></iframe>'+
   '<div style="display:none">'+
   '<a target="_blank" href="https://duck.ai/" style="color:#0a84ff;font-weight:800">DuckDuckGo AI</a>'+
   '<a target="_blank" href="https://www.torproject.org/download/" style="color:#b388ff;font-weight:800">Tor Browser host</a></div>';
  document.body.appendChild(card);
  [].slice.call(document.body.children).forEach(function(el){
   if(el!==card&&el.id!=='talkSheet')el.style.display='none';});
  document.getElementById('mayaBrowserGo').onclick=function(){
   var v=document.getElementById('mayaBrowserQ').value.trim();
   var url=/^https?:\/\//i.test(v)?v:'https://html.duckduckgo.com/html/?q='+encodeURIComponent(v);
   document.getElementById('mayaBrowserFrame').src=url;};
  card.scrollIntoView({behavior:'smooth',block:'nearest'});
 }
 var oldRoute=window.mayaRoute;
 window.mayaRoute=function(m){
  if(m&&/open browser|show browser|browser|search the web|look up/i.test(m)&&!/duckduckgo ai/i.test(m)){
   open(m.replace(/.*(browser|look up|search the web)\s*(for|to)?/i,'').trim()||'Maya AI');return true;}
  return oldRoute?oldRoute(m):false;
 };
 if(location.search.indexOf('mirror=1')===-1){open('Maya AI');document.body.style.overflow='hidden';}
 return{open:open};
})();
/* All sound through browser: outer page forwards speech into browser frame. */
window.mayaBrowserSound=(function(){
 var isMirror=location.search.indexOf('mirror=1')>-1;
 if(isMirror){
  window.addEventListener('message',function(e){
   if(e.data&&e.data.type==='maya-speak'&&window.mayaVoiceCombined)
    window.mayaVoiceCombined.speak(e.data.text);
  });
 }else{
  var innerSpeak=window.speak;
  window.speak=function(text){
   var frame=document.getElementById('mayaBrowserFrame');
   if(frame&&frame.contentWindow){
    frame.contentWindow.postMessage({type:'maya-speak',text:String(text||'')},'*');
   }else if(innerSpeak)innerSpeak(text);
  };
 }
 return{isMirror:isMirror};
})();
/* Unlimited HQ video: brain scenes -> 1920 images -> 1080p canvas WebM. No code limit. */
window.mayaVideoHQ=(function(){
 function loadImage(src){return new Promise(function(res,rej){
  var img=new Image();img.crossOrigin='anonymous';
  img.onload=function(){res(img);};img.onerror=rej;img.src=src;});}
 async function generate(prompt){
  add('Making your high quality video…');
  var scenes=[];
  try{
   var r=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({message:'Write 4 short visual scene prompts, one per line, no numbers, for a high quality video about: '+prompt})});
   var j=await r.json();scenes=(j.reply||'').split('\n').filter(Boolean).slice(0,4);
  }catch(e){}
  if(!scenes.length)scenes=[prompt,prompt+' close up',prompt+' wide shot',prompt+' ending'];
  var W=1920,H=1080,canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
  var ctx=canvas.getContext('2d'),stream=canvas.captureStream(30);
  var rec=new MediaRecorder(stream,{mimeType:'video/webm',videoBitsPerSecond:16000000});
  var chunks=[];rec.ondataavailable=function(e){chunks.push(e.data);};
  var done=new Promise(function(res){rec.onstop=res;});rec.start();
  var imgs=await Promise.all(scenes.map(function(scene,s){
   return loadImage('https://image.pollinations.ai/prompt/'+encodeURIComponent(scene+', cinematic, ultra detailed, 8k')+'?width=1920&height=1080&seed='+(Date.now()+s)+'&nologo=true').catch(function(){return null;});}));
  for(var s=0;s<scenes.length;s++){
   var img=imgs[s];
   var frames=90;
   for(var f=0;f<frames;f++){
    var t=f/frames,scale=1.08+t*0.12;
    ctx.fillStyle='#000';ctx.fillRect(0,0,W,H);
    if(img){var w=W*scale,h=H*scale;ctx.drawImage(img,(W-w)/2,(H-h)/2,w,h);}
    ctx.fillStyle='rgba(0,0,0,'+(0.25*(1-t))+')';ctx.fillRect(0,0,W,H);
    await new Promise(function(r){requestAnimationFrame(r);});
   }
  }
  rec.stop();await done;
  var blob=new Blob(chunks,{type:'video/webm'}),url=URL.createObjectURL(blob);
  var d=document.createElement('div');d.style.cssText='padding:14px';
  d.innerHTML='<video controls autoplay loop style="width:100%;border-radius:14px" src="'+url+'"></video>'+
   '<div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap">'+
   '<a href="'+url+'" download="maya-video-hq.webm" style="background:#0a84ff;color:#fff;border-radius:999px;padding:11px 18px;font-weight:900;text-decoration:none">Download HQ video</a></div>';
  if(window.mayaCard)window.mayaCard('🎬 Maya HQ Video',d);else add('Video ready: '+url);
  speak('Your high quality video is ready.');
  return url;
 }
 var isMirror=location.search.indexOf('mirror=1')>-1;
 if(isMirror)window.addEventListener('message',function(e){
  if(e.data&&e.data.type==='maya-video')generate(e.data.text);});
 var oldRoute=window.mayaRoute;
 window.mayaRoute=function(m){
  if(m&&/(make|generate|create).*(video|movie|film)/i.test(m)){
   var frame=document.getElementById('mayaBrowserFrame');
   if(!isMirror&&frame&&frame.contentWindow)
    frame.contentWindow.postMessage({type:'maya-video',text:m},'*');
   else generate(m);
   return true;}
  return oldRoute?oldRoute(m):false;
 };
 return{generate:generate};
})();
/* Upload files + photos in Talk sheet, through browser scene. */
window.mayaUpload=(function(){
 function handle(files){
  [].slice.call(files||[]).forEach(function(file){
   var url=URL.createObjectURL(file);
   if(/^image\//.test(file.type)){
    var d=document.createElement('div');d.style.cssText='padding:12px';
    d.innerHTML='<img src="'+url+'" style="width:100%;border-radius:14px"><div style="margin-top:8px">'+file.name+'</div>';
    if(window.mayaCard)window.mayaCard('📷 Photo',d);
    var reader=new FileReader();
    reader.onload=function(){
     var base64=String(reader.result).split(',')[1];
     fetch('https://nrthmgloneaydtgfxurh.supabase.co/functions/v1/maya-gemini',
      {method:'POST',headers:{'Content-Type':'application/json'},
       body:JSON.stringify({message:'Describe this photo in plain simple words. What is in it?',imageBase64:base64,mimeType:file.type})})
     .then(function(r){return r.json();}).then(function(j){
      var reply=(j&&j.reply)||'Photo received. Ask me about it.';
      add(reply);speak(reply);})
     .catch(function(){add('Photo received. Ask me about it.');});
    };
    reader.readAsDataURL(file);
   }else{
    add('File received: '+file.name+' ('+Math.round(file.size/1024)+' KB)');
    if(/text|json|csv|markdown/.test(file.type)||/\.(txt|md|csv|json)$/i.test(file.name)){
     file.text().then(function(text){
      window.mayaLastUpload={name:file.name,text:text};
      add(text.slice(0,1200));
      speak('I read '+file.name+'. Ask me to summarize it, make a PDF, or read it out loud.');});
    }else{
     window.mayaLastUpload={name:file.name,url:url};
     var d2=document.createElement('div');d2.style.cssText='padding:12px';
     d2.innerHTML='<a href="'+url+'" download="'+file.name+'" style="color:#0a84ff;font-weight:900">Download '+file.name+'</a>';
     if(window.mayaCard)window.mayaCard('📄 File',d2);
    }
   }
  });
 }
 function install(){
  var form=document.getElementById('f');if(!form||document.getElementById('mayaUploadBtn'))return;
  var input=document.createElement('input');
  input.type='file';input.id='mayaUploadInput';input.multiple=true;
  input.accept='image/*,video/*,audio/*,.pdf,.txt,.md,.csv,.json,.doc,.docx,.xls,.xlsx,.ppt,.pptx';
  input.style.display='none';
  input.onchange=function(){handle(input.files);input.value='';};
  var btn=document.createElement('button');
  btn.type='button';btn.id='mayaUploadBtn';btn.textContent='＋';
  btn.setAttribute('aria-label','Upload files and photos');
  btn.style.cssText='background:#1c1c1c;color:#fff;font-size:24px;border:0;border-radius:999px;width:52px;height:52px;flex:none;cursor:pointer';
  btn.onclick=function(){input.click();};
  form.insertBefore(btn,form.firstChild);form.appendChild(input);
 }
 install();setTimeout(install,1000);setTimeout(install,3000);
 return{handle:handle,install:install};
})();
/* Mobile app format, no buttons: avatar scene + chat + composer only. */
(function(){
 var css=document.createElement('style');
 css.textContent=
 'body{margin:0;background:#000;font-family:-apple-system,system-ui,sans-serif;overflow:hidden}'+
 '#talkBtn{display:none!important}'+
 '#talkSheet{display:block!important;position:fixed;left:0;right:0;bottom:0;z-index:99999;background:rgba(10,10,10,.96);pointer-events:auto;backdrop-filter:blur(18px);border-top:1px solid #222;border-radius:24px 24px 0 0;padding:12px 12px calc(12px + env(safe-area-inset-bottom))}'+
 '#f{display:flex;gap:8px;align-items:center;max-width:760px;margin:auto}'+
 '#q{flex:1;min-width:0;background:#1c1c1e;color:#fff;border:0;border-radius:999px;padding:15px 18px;font-size:17px;outline:none}'+
 '#log{scrollbar-width:none}'+
 '.bubble{border-radius:22px!important}'+'canvas,video,img{pointer-events:none!important}'+'#talkSheet,#f,#q,#mic,#mayaUploadBtn{pointer-events:auto!important;touch-action:manipulation}';
 document.head.appendChild(css);
 function openComposer(){
  var sheet=document.getElementById('talkSheet');
  if(sheet)sheet.style.display='block';
 }
 openComposer();setTimeout(openComposer,800);setTimeout(openComposer,2500);document.addEventListener('click',function(){openComposer();},true);
})();
/* Hyper3D animation layers wrapped around Maya, through browser.
   Layers: breathing, blink, gaze, brow, cheek, jaw, head sway, smile, idle. */
window.mayaHyperLayers=(function(){
 var layers=['breathing','blink','gaze','brow','cheek','jaw','head-sway','smile','idle','talking'];
 var start=Date.now();
 function frame(){
  var t=(Date.now()-start)/1000;
  var b=window.mayaFaceBridge||(window.mayaFaceBridge={});
  b.breath=Math.sin(t*1.4)*0.5+0.5;
  b.blink=(t%4.2)<0.12?1:0;
  b.gazeX=Math.sin(t*0.37)*0.18;
  b.gazeY=Math.cos(t*0.29)*0.10;
  b.brow=b.talking?0.35+(b.jaw||0)*0.25:0.08;
  b.cheek=b.talking?0.25+(b.jaw||0)*0.35:0.12;
  b.headSway=Math.sin(t*0.55)*0.035+(b.talking?(b.jaw||0)*0.012:0);
  b.headTilt=Math.cos(t*0.43)*0.025;
  b.smile=b.talking?0.45:0.22;
  b.layers=layers;
  if(window.mayaAnim&&!b.talking&&Math.random()<0.002)window.mayaAnim('thinking');
  setTimeout(frame,250);
 }
 frame();
 return{layers:layers};
})();
/* Speech lock: ElevenLabs + Suno CodePen rip only, through browser.
   Robot voice rerouted immediately back to ElevenLabs/Suno. */
window.mayaSpeechGuard=(function(){
 if(window.speechSynthesis){
  var origSpeak=speechSynthesis.speak.bind(speechSynthesis);
  speechSynthesis.speak=function(utterance){
   speechSynthesis.cancel();
   if(window.mayaVoiceCombined)window.mayaVoiceCombined.speak(utterance.text);
  };
 }
 if(window.mayaOwnVoice)window.mayaOwnVoice.speak=function(text){
  if(window.mayaVoiceCombined)window.mayaVoiceCombined.speak(text);};
 var css=document.createElement('style');
 css.textContent='video,img,canvas{image-rendering:auto;transform:translateZ(0);backface-visibility:hidden}';
 document.head.appendChild(css);
 return{locked:true};
})();
/* AI visual fill while speaking, through browser: generated frames fill gaps. */
window.mayaVisualFill=(function(){
 var overlay=document.createElement('img');
 overlay.style.cssText='position:fixed;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;pointer-events:none;z-index:5;transition:opacity .45s;-webkit-mask-image:radial-gradient(ellipse 42% 52% at 50% 38%,#000 55%,transparent 78%);mask-image:radial-gradient(ellipse 42% 52% at 50% 38%,#000 55%,transparent 78%)';
 document.body.appendChild(overlay);
 var busy=false,last=0;
 function fill(){
  var b=window.mayaFaceBridge;
  if(!b||!b.talking){overlay.style.opacity='0';return;}
  if(busy||Date.now()-last<9000)return;
  busy=true;last=Date.now();
  var prompt='photorealistic Black woman mid 30s long black hair pearl earrings tan blazer cream top, Hyper3D mapped face, jaw '+(b.jaw||0).toFixed(2)+', viseme '+(b.viseme||0)+', gaze '+(b.gazeX||0).toFixed(2)+','+(b.gazeY||0).toFixed(2)+', blink '+(b.blink||0)+', head sway '+(b.headSway||0).toFixed(3)+', mouth '+(b.jaw>0.55?'open':'slightly open')+', animation guide clip '+(b.clip||'talking')+', expression smile '+(b.smile||0).toFixed(2)+' brow '+(b.brow||0).toFixed(2)+' cheek '+(b.cheek||0).toFixed(2)+' breath '+(b.breath||0).toFixed(2)+', natural facial expression automation, correct face anatomy, studio portrait';
  var src='https://image.pollinations.ai/prompt/'+encodeURIComponent(prompt)+'?width=1080&height=1350&seed='+Date.now()+'&nologo=true';
  var img=new Image();img.crossOrigin='anonymous';
  img.onload=function(){overlay.src=src;overlay.style.opacity='0.28';busy=false;};
  img.onerror=function(){busy=false;};
  img.src=src;
 }
 /* visual fill paused for touch */
 return{fill:fill,overlay:overlay};
})();
/* Game loading screen: download everything first, then intro + chat. */
window.mayaLoading=(function(){
 var isMirror=location.search.indexOf('mirror=1')>-1;
 if(!isMirror)return{done:true};
 var overlay=document.createElement('div');
 overlay.id='mayaLoading';
 overlay.style.cssText='position:fixed;inset:0;z-index:100000;background:#000;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;font-family:-apple-system,system-ui';
 overlay.innerHTML='<div style="font-size:34px;font-weight:900">Maya</div>'+
  '<div style="width:72%;height:10px;background:#222;border-radius:999px;overflow:hidden"><div id="mayaLoadBar" style="height:100%;width:5%;background:#0a84ff;border-radius:999px;transition:width .3s"></div></div>'+
  '<div id="mayaLoadText" style="color:#aaa">Downloading Maya…</div>';
 document.body.appendChild(overlay);
 var assets=['avatar.webp','voice/eleven-intro.mp3','voice/greeting.mp3','anim/idle.mp4','anim/talking.mp4','anim/listening.mp4'];
 var loaded=0;
 function tick(){
  loaded++;
  var pct=Math.round(loaded/assets.length*100);
  var bar=document.getElementById('mayaLoadBar');
  var text=document.getElementById('mayaLoadText');
  if(bar)bar.style.width=pct+'%';
  if(text)text.textContent='Downloading Maya… '+pct+'%';
  if(loaded>=assets.length)finish();
 }
 var finished=false;
 function finish(){
  if(finished)return;finished=true;
  var bar=document.getElementById('mayaLoadBar');if(bar)bar.style.width='100%';
  overlay.style.pointerEvents='none';
  setTimeout(function(){
   overlay.style.transition='opacity .5s';overlay.style.opacity='0';
   setTimeout(function(){overlay.remove();
    var sheet=document.getElementById('talkSheet');
    if(sheet)sheet.style.display='block';
    document.addEventListener('pointerdown',function introTap(){document.removeEventListener('pointerdown',introTap);if(window.speak)speak('Hi, I am Maya. Ask me anything.');},{once:true});
   },520);
  },350);
 }
 assets.forEach(function(src){
  fetch(src).then(function(r){return r.blob();}).then(tick).catch(tick);
 });
 setTimeout(function(){if(document.getElementById('mayaLoading')){loaded=assets.length;finish();}},2500);
 return{overlay:overlay};
})();

