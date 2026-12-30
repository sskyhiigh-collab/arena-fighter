import * as THREE from 'three';
export const canvas = document.getElementById('game');
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.localClippingEnabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

export const scene = new THREE.Scene();
const SKY = 0x2b3a55;
scene.background = new THREE.Color(SKY);
scene.fog = new THREE.Fog(SKY, 45, 120);

export const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 300);

scene.add(new THREE.HemisphereLight(0xffe2c4, 0x3a4a6b, 0.75));
export const sun = new THREE.DirectionalLight(0xfff0dd, 0.9);
export const fill = new THREE.DirectionalLight(0xffffff, 0);
fill.position.set(-1, 0.35, -0.8);
scene.add(fill);
sun.castShadow = true;
sun.shadow.camera.layers.enable(1);
{ const sm = renderer.shadowMap, draw = sm.render;
  sm.render = function (lights, scn, cam) { const m = cam.layers.mask; cam.layers.enable(1); try { draw.call(this, lights, scn, cam); } finally { cam.layers.mask = m; } }; }
sun.shadow.mapSize.set(2048, 2048);
const sc = sun.shadow.camera; sc.left = -30; sc.right = 30; sc.top = 30; sc.bottom = -30; sc.near = 1; sc.far = 100;
scene.add(sun, sun.target);

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize); resize();
