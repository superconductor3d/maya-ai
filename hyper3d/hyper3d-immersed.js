/* Recreated: merge/hyper3d-immersed.js + index.html immersed v2
   Animation video projected INTO the layered 3D model. Every clip /
   action unit / tracker motion warps model vertices in the shader;
   calm closed mouth when silent, jaw drops only while speaking.
   (Clean recreation: shader uniforms all declared and bound.)
   Requires THREE + GLTFLoader. */
window.Hyper3D = window.Hyper3D || {};
Hyper3D.Immersed = (function () {
  var VERT = [
    'uniform float uTime,uJaw,uBlink,uBrow,uCheek,uCorner,uNose,uSquint,uTalk,uClip,uSpeaking;',
    'uniform vec2 uGaze;',
    'varying vec3 vPos; varying vec3 vNormal; varying vec2 vUv;',
    'float band(float v,float c,float w){ float d=(v-c)/w; return exp(-d*d); }',
    'void main(){',
    ' vec3 p = position; vUv = uv;',
    ' float fx = p.x / 0.52;',
    ' float fy = (p.y - 0.62) / 1.08;',
    ' float front = smoothstep(-0.05, 0.35, p.z);',
    ' float center = exp(-fx*fx*1.7);',
    ' float jawW = band(fy,0.16,0.17) * center * front;',
    ' p.y -= uJaw * 0.075 * jawW; p.z -= uJaw * 0.035 * jawW;',
    ' float lipW = band(fy,0.23,0.055) * center * front;',
    ' if (uSpeaking < 0.5) { p.y = mix(p.y, 0.87 + (p.y-0.87)*0.22, lipW*0.88); }',
    ' p.y += (uCorner*0.018 - uJaw*0.020) * lipW;',
    ' float cheekW = band(fy,0.36,0.16) * band(abs(fx),0.52,0.42) * front;',
    ' p.y += (uCheek*0.030 + uCorner*0.016) * cheekW;',
    ' p.z += uCheek * 0.020 * cheekW;',
    ' float noseW = band(fy,0.43,0.09) * center * front;',
    ' p.y += uNose*0.016*noseW; p.z -= uNose*0.014*noseW;',
    ' float eyeW = band(fy,0.56,0.075) * band(abs(fx),0.38,0.42) * front;',
    ' float lid = clamp(uBlink + uSquint*0.38, 0.0, 1.0);',
    ' p.y = mix(p.y, 1.225, lid * 0.72 * eyeW);',
    ' p.x += uGaze.x * 0.018 * eyeW; p.y += uGaze.y * 0.010 * eyeW;',
    ' float browW = band(fy,0.65,0.09) * band(abs(fx),0.40,0.48) * front;',
    ' p.y += uBrow*0.034*browW; p.z += uBrow*0.010*browW;',
    ' float headW = smoothstep(0.35, 1.45, p.y);',
    ' p.x += sin(uTime*0.009 + p.y*2.2) * 0.006 * headW * (0.4 + uTalk);',
    ' p.y += sin(uTime*0.0017) * 0.010 * headW;',
    ' p.x += uClip * 0.035 * headW * headW;',
    ' vPos = p; vNormal = normalMatrix * normal;',
    ' gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);',
    '}'
  ].join('\n');
  var FRAG = [
    'uniform sampler2D uMap; uniform float uHasMap,uBlink,uSpeaking;',
    'varying vec3 vPos; varying vec3 vNormal; varying vec2 vUv;',
    'void main(){',
    ' vec3 n = normalize(vNormal);',
    ' float facing = smoothstep(-0.65, 0.22, n.z);',
    ' float light = 0.90 + 0.16*max(n.z,0.0) + 0.06*max(n.y,0.0);',
    ' vec3 base = mix(vec3(0.13,0.09,0.07), vec3(0.72,0.52,0.40), facing*0.55);',
    ' vec3 col = base * light;',
    ' if (uHasMap > 0.5) {',
    '   vec2 uv = vec2(vUv.x, 1.0 - vUv.y);',
    '   vec2 faceUv = vec2(0.5 + (uv.x-0.5)*0.62, 0.5 + (uv.y-0.5)*0.78);',
    '   vec3 tex = texture2D(uMap, clamp(faceUv, 0.015, 0.985)).rgb;',
    '   col = mix(col, tex * light, clamp(facing * 1.25, 0.0, 1.0));',
    '   vec2 mouthC = vec2(0.5, 0.68); vec2 mouthW = vec2(0.09, 0.025);',
    '   float mouth = smoothstep(1.0, 0.4, length((uv - mouthC) / mouthW));',
    '   if (uSpeaking < 0.5) col = mix(col, vec3(0.42,0.23,0.21) * light, mouth * 0.55);',
    '   else col *= 1.0 - uSpeaking * mouth * 0.55;',
    ' }',
    ' col *= 1.0 - uBlink * 0.12;',
    ' gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');
  function createUniforms() {
    return { uMap:{value:null}, uHasMap:{value:0}, uTime:{value:0},
      uJaw:{value:0}, uBlink:{value:0}, uBrow:{value:0}, uCheek:{value:0},
      uCorner:{value:0}, uNose:{value:0}, uSquint:{value:0},
      uGaze:{value:new THREE.Vector2(0,0)}, uTalk:{value:0},
      uClip:{value:0}, uSpeaking:{value:0} };
  }
  var CLIP_IMPULSE = {'turn-left':-1,'turn-right':1,angle:.55,shake:.8,
    greeting:.35,laugh:.5,nod:.3,wave:.45,surprised:.3,thinking:.25,listening:.15};
  function load(group, url, face, opts) {
    opts = opts || {};
    var uniforms = createUniforms();
    var material = new THREE.ShaderMaterial({
      uniforms:uniforms, vertexShader:VERT, fragmentShader:FRAG,
      side:THREE.DoubleSide });
    if (opts.textureUrl) new THREE.TextureLoader().load(opts.textureUrl, function (tex) {
      tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
      uniforms.uMap.value = tex; uniforms.uHasMap.value = 1;
    });
    if (opts.videoEl) setVideo(uniforms, opts.videoEl);
    return new Promise(function (resolve, reject) {
      new THREE.GLTFLoader().load(url, function (gltf) {
        var model = gltf.scene;
        var box = new THREE.Box3().setFromObject(model);
        var size = box.getSize(new THREE.Vector3());
        var center = box.getCenter(new THREE.Vector3());
        var s = (opts.scale || 2.35) / Math.max(size.x, size.y, size.z);
        model.scale.setScalar(s);
        model.position.set(-center.x*s, -center.y*s, -center.z*s);
        model.traverse(function (o) { if (o.isMesh) o.material = material; });
        group.add(model);
        if (face) face.hyperReady = true;
        resolve({ model:model, uniforms:uniforms, material:material });
      }, undefined, reject);
    });
  }
  function setVideo(uniforms, videoEl) {
    var tex = new THREE.VideoTexture(videoEl);
    tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    uniforms.uMap.value = tex; uniforms.uHasMap.value = 1;
    return tex;
  }
  function update(uniforms, face, now) {
    if (!uniforms || !face) return;
    var au = face.au || {};
    uniforms.uTime.value = now;
    uniforms.uJaw.value = face.jaw || 0;
    uniforms.uSpeaking.value = face.talking ? Math.max(.25, face.jaw || 0) : 0;
    uniforms.uBlink.value = face.blink || 0;
    uniforms.uBrow.value = au.brow || face.brow || 0;
    uniforms.uCheek.value = au.cheek || face.cheek || 0;
    uniforms.uCorner.value = au.corner || 0;
    uniforms.uNose.value = au.nose || 0;
    uniforms.uSquint.value = au.squint || 0;
    uniforms.uGaze.value.set(face.gazeX || (face.gaze && face.gaze.x) || 0,
                             face.gazeY || (face.gaze && face.gaze.y) || 0);
    uniforms.uTalk.value = face.talking ? 1 : 0;
    var target = CLIP_IMPULSE[face.clip] || 0;
    uniforms.uClip.value += (target - uniforms.uClip.value) * .07;
  }
  return { load:load, update:update, setVideo:setVideo,
    createUniforms:createUniforms, VERT:VERT, FRAG:FRAG };
})();
