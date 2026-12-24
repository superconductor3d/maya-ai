/* Hyper3D Maya: animation video is projected INTO the layered 3D model.
   Every clip/AU/tracker motion warps the model vertices in the shader;
   the flat video layer is hidden once the model is ready. */
window.mayaHyper3D=(function(){
var base=(location.hostname.indexOf('codepen')>-1?'https://superconductor3d.github.io/maya-ai/':'')+'model/maya-hyper3d.glb';
function init(){
if(!window.THREE||!THREE.GLTFLoader){setTimeout(init,600);return;}
var holder=document.getElementById('avatar');if(!holder)return;
holder.style.background='radial-gradient(circle at 50% 38%,#2b211c 0,#120d0b 58%,#000 100%)';
var canvas=document.createElement('canvas');
canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:3;opacity:1';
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
 uGaze:{value:new THREE.Vector2(0,0)},uTalk:{value:0},uClip:{value:0}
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
  'uniform sampler2D uMap;uniform float uHasMap,uBlink;',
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
  '  vec2 uv=clamp(vProj,0.015,0.985);',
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
if(window.mayaFaceBridge)window.mayaFaceBridge.hyperReady=true;Array.prototype.forEach.call(holder.children,function(el){if(el!==canvas)el.style.opacity='0';});
},undefined,function(){canvas.remove();if(window.mayaFaceBridge)window.mayaFaceBridge.hyperReady=false;});
var clipImpulse={'turn-left':-1,'turn-right':1,angle:.55,shake:.8,greeting:.35,laugh:.5,nod:.3,wave:.45,surprised:.3,thinking:.25,listening:.15};
function frame(now){
requestAnimationFrame(frame);
var w=holder.clientWidth||420,h=holder.clientHeight||340;
if(canvas.width!==Math.round(w*renderer.getPixelRatio())||canvas.height!==Math.round(h*renderer.getPixelRatio())){renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
bindVideo();if(currentVideo&&currentVideo.paused){var pp=currentVideo.play();if(pp&&pp.catch)pp.catch(function(){});}if(videoTexture)videoTexture.needsUpdate=true;
var b=window.mayaFaceBridge||{},tr=b.tracker||{},head=b.head||{},au=b.au||{};
uniforms.uTime.value=now;
uniforms.uJaw.value=(b.jaw!==undefined?b.jaw:(tr.mouthOpen||0));
uniforms.uBlink.value=(b.blink!==undefined?b.blink:(tr.blink||0));
uniforms.uBrow.value=au.brow||0;uniforms.uCheek.value=au.cheek||0;uniforms.uCorner.value=au.corner||0;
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
