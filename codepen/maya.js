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
document.getElementById('f').onsubmit=async function(e){e.preventDefault();var v=q.value.trim();if(!v)return;q.value='';add(v,1);var b=add('Thinking…');
try{var r=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:'You are Maya, a Black woman from Chicago, super smart, know everything, funny with light jokes, simple clear answers. User: '+v})});var d=await r.json();b.textContent=d.reply||'Try again.';if(d.reply)speak(d.reply);}catch(x){b.textContent='Try again.';}log.scrollTop=log.scrollHeight;};
var SR=window.SpeechRecognition||window.webkitSpeechRecognition;document.getElementById('mic').onclick=function(){if(!SR){add('Voice talk needs Safari mic permission. Type to me.');return;}var r=new SR();r.lang='en-US';r.onresult=function(e){q.value=e.results[0][0].transcript;document.getElementById('f').requestSubmit();};r.start();add('Listening… talk to me.');};
setTimeout(function(){speak('Hello, I am Maya, your AI assistant. Ask me anything.');},600);addEventListener('pointerdown',function once(){speak('Hello, I am Maya, your AI assistant. Ask me anything.');removeEventListener('pointerdown',once);});
