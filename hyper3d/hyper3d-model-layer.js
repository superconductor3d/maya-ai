/* Recreated: index.html Hyper3D model layer (mayaHyper3D v1)
   GLB head/bust layer turning/tilting/breathing mapped around the
   face tracker and animations. Requires THREE + GLTFLoader. */
window.Hyper3D = window.Hyper3D || {};
Hyper3D.ModelLayer = (function () {
  function load(group, url, face, opts) {
    opts = opts || {};
    return new Promise(function (resolve, reject) {
      new THREE.GLTFLoader().load(url, function (gltf) {
        var model = gltf.scene;
        var box = new THREE.Box3().setFromObject(model);
        var center = box.getCenter(new THREE.Vector3());
        var size = box.getSize(new THREE.Vector3());
        var maxDim = Math.max(size.x, size.y, size.z) || 1;
        var s = (opts.scale || 2.35) / maxDim;
        model.scale.setScalar(s);
        model.position.set(-center.x*s, -center.y*s, -center.z*s);
        model.traverse(function (o) {
          if (o.isMesh) {
            o.castShadow = true; o.receiveShadow = true;
            if (!o.material || !o.material.map)
              o.material = new THREE.MeshPhysicalMaterial({
                color:0xc9a189, roughness:.55, metalness:.05,
                clearcoat:.3, envMapIntensity:.9 });
          }
        });
        group.add(model);
        if (face) face.hyperReady = true;
        resolve(model);
      }, undefined, reject);
    });
  }
  /* Per-frame: tracker/head/gaze drive rotation, jaw + breath scale */
  function update(model, face, now) {
    if (!model || !face) return;
    var tr = face.tracker || {}, head = face.head || {x:0,y:0,z:0};
    var targetY = (tr.mx || 0) * .45 + head.y;
    var targetX = (tr.my || 0) * .3 + head.x;
    var targetZ = (tr.roll || 0) * .6 + head.z;
    model.rotation.y += (targetY - model.rotation.y) * .08;
    model.rotation.x += (targetX - model.rotation.x) * .08;
    model.rotation.z += (targetZ - model.rotation.z) * .08;
    var t = now / 1000, breath = 1 + Math.sin(t * 1.4) * .012;
    model.scale.y = model.scale.x * breath * (1 + (face.jaw || 0) * .04);
  }
  return { load:load, update:update };
})();
