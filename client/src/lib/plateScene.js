import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/**
 * Small three.js helpers for the 3D menu:
 *  - plate mode: a ceramic plate with the dish photo projected onto a domed "food" mound, orbitable
 *  - model mode: a .glb 3D model of the dish, orbitable
 * Returns a dispose() function.
 */
export function createDishScene(container, { image, model, autoRotate = true, interactive = true, background = null } = {}) {
  const width = container.clientWidth || 300;
  const height = container.clientHeight || 300;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: background === null });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(width, height);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  if (background !== null) scene.background = new THREE.Color(background);
  const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 100);
  camera.position.set(0, 3.2, 4.6);

  scene.add(new THREE.HemisphereLight(0xfff4e6, 0x332211, 1.1));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(3, 6, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 6;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xffb36b, 0.8);
  rim.position.set(-4, 2, -3);
  scene.add(rim);

  // Soft shadow catcher under the plate
  const ground = new THREE.Mesh(new THREE.CircleGeometry(6, 48), new THREE.ShadowMaterial({ opacity: 0.35 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const dish = new THREE.Group();
  scene.add(dish);
  const disposables = [];

  if (model) {
    new GLTFLoader().load(model, (gltf) => {
      const obj = gltf.scene;
      const box = new THREE.Box3().setFromObject(obj);
      const size = box.getSize(new THREE.Vector3());
      const scale = 2.6 / Math.max(size.x, size.y, size.z);
      obj.scale.setScalar(scale);
      const center = new THREE.Box3().setFromObject(obj).getCenter(new THREE.Vector3());
      obj.position.sub(center).add(new THREE.Vector3(0, (size.y * scale) / 2, 0));
      obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      dish.add(obj);
    });
  } else {
    buildPlate(dish, image, disposables);
  }

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0.3, 0);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.enableZoom = interactive;
  controls.enableRotate = interactive;
  controls.minDistance = 2.6;
  controls.maxDistance = 8;
  controls.maxPolarAngle = Math.PI * 0.47; // never look from under the table
  controls.autoRotate = autoRotate;
  controls.autoRotateSpeed = 1.6;
  controls.update();

  let frame;
  const tick = () => {
    controls.update();
    renderer.render(scene, camera);
    frame = requestAnimationFrame(tick);
  };
  tick();

  const ro = new ResizeObserver(() => {
    const w = container.clientWidth; const h = container.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  });
  ro.observe(container);

  return () => {
    cancelAnimationFrame(frame);
    ro.disconnect();
    controls.dispose();
    disposables.forEach((d) => d.dispose());
    scene.traverse((o) => { o.geometry?.dispose?.(); [].concat(o.material || []).forEach((m) => { m.map?.dispose?.(); m.dispose?.(); }); });
    renderer.dispose();
    renderer.domElement.remove();
  };
}

function buildPlate(group, image, disposables) {
  // Plate profile (radius, height) revolved into a lathe: foot, well, rim lip.
  const profile = [[0, 0.02], [0.9, 0.02], [1.0, 0.06], [1.05, 0.1], [1.35, 0.14], [1.6, 0.24], [1.66, 0.27], [1.68, 0.24], [1.62, 0.2], [1.36, 0.1], [1.05, 0.06], [0, 0.06]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  const plate = new THREE.Mesh(
    new THREE.LatheGeometry(profile, 96),
    new THREE.MeshStandardMaterial({ color: 0xf7f5f0, roughness: 0.25, metalness: 0.05, side: THREE.DoubleSide }),
  );
  plate.castShadow = true;
  plate.receiveShadow = true;
  group.add(plate);

  if (!image) return;
  // Domed food mound: top of a sphere, squashed, with the photo projected from above.
  const r = 1.12;
  const geo = new THREE.SphereGeometry(r, 64, 24, 0, Math.PI * 2, 0, Math.PI * 0.42);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const capR = r * Math.sin(Math.PI * 0.42);
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) / (2 * capR) + 0.5, 0.5 - pos.getZ(i) / (2 * capR));
  }
  geo.scale(1, 0.34, 1);
  geo.translate(0, 0.06 - r * 0.34 * Math.cos(Math.PI * 0.42), 0);

  const material = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0 });
  new THREE.TextureLoader().load(image, (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    // Centre-crop to a square so the photo is not stretched.
    // Also zoom to the central 78%: dish photos usually have table/background at the edges.
    const { width: w, height: h } = tex.image;
    const zoom = 0.78;
    const rx = (w > h ? h / w : 1) * zoom;
    const ry = (w > h ? 1 : w / h) * zoom;
    tex.repeat.set(rx, ry);
    tex.offset.set((1 - rx) / 2, (1 - ry) / 2);
    tex.anisotropy = 8;
    material.map = tex;
    material.needsUpdate = true;
    disposables.push(tex);
  });
  const food = new THREE.Mesh(geo, material);
  food.castShadow = true;
  group.add(food);
}

export function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch { return false; }
}
