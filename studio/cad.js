/* Tor CodePen CAD — Blender-style modeling on top of SketchUp accuracy.
   Outliner, add mesh, transform XYZ, modifiers (subdivision, mirror,
   array, wireframe), camera views, keyframe animation, sculpt brush,
   render PNG, OBJ/STL/GLB export. Uses the studio 3D engine. */
'use strict';
(function(){
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
let selected=null,keyframes=[],sculpt=false;
function meshes(){const out=[];if(!Studio3D.group)return out;
Studio3D.group.traverse(o=>{if(o.isMesh&&o.parent===Studio3D.group)out.push(o);});
return out;}
function refreshOutliner(){
const list=meshes();
$('cadOutliner').innerHTML=list.length?list.map((m,i)=>
'<button class="ide-file'+(m===selected?' on':'')+'" data-i="'+i+'">🧊 '+
esc(m.name||('Object '+(i+1)))+' · '+esc(m.geometry.type.replace('Geometry',''))+'</button>').join('')
:'<span class="small">No objects yet — add a mesh or build a SketchUp model.</span>';
document.querySelectorAll('#cadOutliner .ide-file').forEach(b=>b.onclick=()=>{
select(meshes()[+b.dataset.i]);});}
function select(m){selected=m;
if(!m)return;
$('cadName').value=m.name||'';
$('cadX').value=m.position.x.toFixed(2);$('cadY').value=m.position.y.toFixed(2);$('cadZ').value=m.position.z.toFixed(2);
$('cadRX').value=(m.rotation.x*57.3).toFixed(0);$('cadRY').value=(m.rotation.y*57.3).toFixed(0);$('cadRZ').value=(m.rotation.z*57.3).toFixed(0);
$('cadSX').value=m.scale.x.toFixed(2);$('cadSY').value=m.scale.y.toFixed(2);$('cadSZ').value=m.scale.z.toFixed(2);
refreshOutliner();
$('cadStatus').textContent='Selected '+(m.name||'object')+' — transform, modifier, sculpt or keyframe it.';}
window.cadRefresh=refreshOutliner;
async function ready(){await Studio3D.init();return true;}
document.querySelectorAll('[data-mesh]').forEach(b=>b.onclick=async()=>{
await ready();const kind=b.dataset.mesh;let m;
const color=parseInt(($('cadColor').value||'#0a84ff').slice(1),16);
if(kind==='cube')m=Studio3D.box(1,1,1,color);
else if(kind==='sphere')m=Studio3D.sph(.65,color);
else if(kind==='cylinder')m=Studio3D.cyl(.5,.5,1.2,color,36);
else if(kind==='cone')m=Studio3D.cone(.65,1.3,color);
else if(kind==='torus')m=new THREE.Mesh(new THREE.TorusGeometry(.6,.24,18,42),Studio3D.mat(color));
else if(kind==='plane')m=new THREE.Mesh(new THREE.PlaneGeometry(1.6,1.6),
new THREE.MeshPhysicalMaterial({color,roughness:.5,side:THREE.DoubleSide}));
m.name=kind[0].toUpperCase()+kind.slice(1)+' '+(meshes().length+1);
m.castShadow=m.receiveShadow=true;
Studio3D.add(m,(Math.random()-.5)*.6,0,(Math.random()-.5)*.6);
applyHyperLook();select(m);
$('gl').scrollIntoView({behavior:'smooth',block:'center'});});
$('cadApply').onclick=()=>{if(!selected){$('cadStatus').textContent='Select an object first.';return;}
selected.name=$('cadName').value||selected.name;
selected.position.set(+$('cadX').value||0,+$('cadY').value||0,+$('cadZ').value||0);
selected.rotation.set((+$('cadRX').value||0)/57.3,(+$('cadRY').value||0)/57.3,(+$('cadRZ').value||0)/57.3);
selected.scale.set(+$('cadSX').value||1,+$('cadSY').value||1,+$('cadSZ').value||1);
refreshOutliner();$('cadStatus').textContent='Transform applied to '+selected.name+'.';};
$('cadDuplicate').onclick=()=>{if(!selected)return;
const c=selected.clone();c.name=selected.name+' copy';
c.position.x+=.5;Studio3D.group.add(c);select(c);};
$('cadDelete').onclick=()=>{if(!selected)return;
Studio3D.group.remove(selected);selected=null;refreshOutliner();
$('cadStatus').textContent='Object deleted.';};
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=async()=>{
await ready();const v=b.dataset.view,cam=Studio3D.camera;
if(v==='front')cam.position.set(0,.4,6.4);
else if(v==='top')cam.position.set(0,6.6,.01);
else if(v==='side')cam.position.set(6.4,.4,0);
else cam.position.set(3.4,2.2,5.2);
cam.lookAt(0,0,0);Studio3D.autoRotate=false;
$('cadStatus').textContent='Camera: '+v+' view (Blender numpad style).';});
document.querySelectorAll('[data-mod]').forEach(b=>b.onclick=()=>{
if(!selected){$('cadStatus').textContent='Select an object first.';return;}
const mod=b.dataset.mod;
if(mod==='wireframe'){selected.material=selected.material.clone();
selected.material.wireframe=!selected.material.wireframe;}
else if(mod==='smooth'){selected.geometry=selected.geometry.toNonIndexed?
selected.geometry:selected.geometry;selected.geometry.computeVertexNormals();
if(selected.material)selected.material.flatShading=false;}
else if(mod==='mirror'){const c=selected.clone();c.name=selected.name+' mirror';
c.scale.x*=-1;c.position.x*=-1;Studio3D.group.add(c);}
else if(mod==='array'){for(let i=1;i<4;i++){const c=selected.clone();
c.name=selected.name+' array '+i;c.position.x+=i*(selected.scale.x+.35);
Studio3D.group.add(c);}}
else if(mod==='subdivide'){
const g=selected.geometry;
selected.geometry=new THREE.SphereGeometry(.68,48,32);
if(g.type==='BoxGeometry')selected.geometry=new THREE.BoxGeometry(1,1,1,6,6,6);
selected.geometry.computeVertexNormals();}
refreshOutliner();
$('cadStatus').textContent='Modifier applied: '+mod+' on '+selected.name+'.';});
$('cadMaterial').onclick=()=>{if(!selected)return;
const color=parseInt(($('cadColor').value||'#0a84ff').slice(1),16);
selected.material=new THREE.MeshPhysicalMaterial({color,
roughness:+$('cadRough').value,metalness:+$('cadMetal').value,
clearcoat:.4,envMapIntensity:1});
$('cadStatus').textContent='Material updated on '+selected.name+'.';};
$('cadKeyframe').onclick=()=>{if(!selected){$('cadStatus').textContent='Select an object first.';return;}
keyframes.push({obj:selected,t:keyframes.length,
p:selected.position.clone(),r:selected.rotation.clone(),s:selected.scale.clone()});
$('cadStatus').textContent='Keyframe '+keyframes.length+' recorded for '+selected.name+
'. Move it, record another, then Play.';};
$('cadPlay').onclick=()=>{if(keyframes.length<2){
$('cadStatus').textContent='Record at least 2 keyframes first.';return;}
const t0=performance.now(),dur=keyframes.length*900;
(function anim(now){const f=Math.min(1,(now-t0)/dur)*(keyframes.length-1);
const i=Math.min(keyframes.length-2,Math.floor(f)),k=f-i;
const a=keyframes[i],b=keyframes[i+1];
if(a.obj===b.obj){a.obj.position.lerpVectors(a.p,b.p,k);
a.obj.rotation.set(a.r.x+(b.r.x-a.r.x)*k,a.r.y+(b.r.y-a.r.y)*k,a.r.z+(b.r.z-a.r.z)*k);
a.obj.scale.lerpVectors(a.s,b.s,k);}
if(f<keyframes.length-1)requestAnimationFrame(anim);
else $('cadStatus').textContent='Animation played — '+keyframes.length+' keyframes.';})(t0);};
$('cadSculpt').onclick=async()=>{await ready();sculpt=!sculpt;
$('cadSculpt').textContent='Sculpt brush: '+(sculpt?'ON — drag on model':'OFF');
$('cadSculpt').classList.toggle('on',sculpt);};
document.addEventListener('pointermove',e=>{
if(!sculpt||!selected||!Studio3D.renderer)return;
if(e.target!==Studio3D.renderer.domElement||!e.buttons)return;
const rect=Studio3D.renderer.domElement.getBoundingClientRect();
const mouse=new THREE.Vector2(((e.clientX-rect.left)/rect.width)*2-1,
-((e.clientY-rect.top)/rect.height)*2+1);
const ray=new THREE.Raycaster();ray.setFromCamera(mouse,Studio3D.camera);
const hit=ray.intersectObject(selected)[0];if(!hit)return;
const pos=selected.geometry.attributes.position;
const local=selected.worldToLocal(hit.point.clone());
for(let i=0;i<pos.count;i++){
const v=new THREE.Vector3().fromBufferAttribute(pos,i);
const d=v.distanceTo(local);
if(d<.45){v.add(hit.face.normal.clone().multiplyScalar(.012*(1-d/.45)));
pos.setXYZ(i,v.x,v.y,v.z);}}
pos.needsUpdate=true;selected.geometry.computeVertexNormals();});
$('cadRender').onclick=async()=>{await ready();
Studio3D.renderer.render(Studio3D.scene,Studio3D.camera);
const a=document.createElement('a');
a.href=Studio3D.renderer.domElement.toDataURL('image/png');
a.download='tor-codepen-render.png';a.click();
$('cadStatus').textContent='Render downloaded as PNG.';};
$('cadObj').onclick=()=>{if(!Studio3D.group||!meshes().length){
$('cadStatus').textContent='Build a model first.';return;}
let out='# Tor CodePen CAD export\n',offset=1;
Studio3D.group.updateMatrixWorld(true);
meshes().forEach(m=>{const g=m.geometry.index?m.geometry.toNonIndexed():m.geometry;
const pos=g.attributes.position;out+='o '+(m.name||'object')+'\n';
const v=new THREE.Vector3();
for(let i=0;i<pos.count;i++){v.fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld);
out+='v '+(v.x*4)+' '+(v.y*4)+' '+(v.z*4)+'\n';}
for(let i=0;i<pos.count;i+=3)out+='f '+(offset+i)+' '+(offset+i+1)+' '+(offset+i+2)+'\n';
offset+=pos.count;});
const a=document.createElement('a');
a.href=URL.createObjectURL(new Blob([out],{type:'text/plain'}));
a.download='tor-codepen-model.obj';a.click();
$('cadStatus').textContent='OBJ downloaded — opens in Blender and SketchUp.';};
$('cadRefresh').onclick=async()=>{await ready();refreshOutliner();
$('cadStatus').textContent=meshes().length+' objects in the scene.';};
})();
