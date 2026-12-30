import * as THREE from 'three';
import { addMeshCollider, addPlatform } from '../world/collision.js';
import { loadGlb } from '../fighter/rig.js';

const DIR = 'models/arena/stages/', FILES = new Map();
const TYPES = { MeshLambertMaterial: THREE.MeshLambertMaterial, MeshBasicMaterial: THREE.MeshBasicMaterial, MeshStandardMaterial: THREE.MeshStandardMaterial };
function file(name) {
  let F = FILES.get(name); if (F) return F;
  FILES.set(name, F = { scene: null, mats: new Map() });
  const go = n => new Promise((ok, bad) => loadGlb(DIR + name + '.glb', g => { F.scene = g.scene; ok(); }, bad)).catch(e => { if (n > 1) return new Promise(r => setTimeout(r, 700)).then(() => go(n - 1)); throw e; });
  F.p = go(3).catch(e => { FILES.delete(name); console.warn(name + '.glb not loaded', e); throw e; });
  return F;
}
export const bakedReady = (id, plat) => !!file(id).scene && (!plat || !!file(id + '-platform').scene);
export const bakedLoad = (id, plat) => Promise.all([file(id).p, plat && file(id + '-platform').p]);

function material(F, m) {
  if (F.mats.has(m)) return F.mats.get(m);
  const u = m.userData.mat, map = m.map || null, em = m.emissiveMap || null;
  for (const t of [map, em]) if (t) { t.encoding = u && u.encoding || THREE.LinearEncoding; t.anisotropy = u && u.anisotropy || 4; t.needsUpdate = true; }
  let y;
  if (!u) y = new THREE.MeshLambertMaterial({ color: m.color, map, transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest, side: m.side });
  else {
    const { type, color, emissive, encoding, anisotropy, ...o } = u;
    y = new (TYPES[type] || THREE.MeshLambertMaterial)({ ...o, map }); y.color.fromArray(color);
    if (emissive && y.emissive) y.emissive.fromArray(emissive); if (em && 'emissiveMap' in y) y.emissiveMap = em;
  }
  y.name = m.name; y.userData.lit = true; F.mats.set(m, y); return y;
}
function look(F, G) {
  F.scene.updateMatrixWorld(true);
  F.scene.traverse(o => {
    if (!o.isMesh || o.name === 'collision') return;
    const m = new THREE.Mesh(o.geometry, material(F, o.material)), u = o.userData; o.matrixWorld.decompose(m.position, m.quaternion, m.scale);
    m.name = o.name; m.castShadow = u.cast == null || !!u.cast; m.receiveShadow = u.receive == null || !!u.receive; m.renderOrder = u.order || 0; G.add(m);
  });
}
export function placeBaked(M) {
  const F = file(M.id); look(F, M.group); M.group.updateMatrixWorld(true);
  F.scene.traverse(o => {
    if (!o.isMesh || o.name !== 'collision') return;
    const c = new THREE.Mesh(o.geometry, new THREE.MeshBasicMaterial()); o.matrixWorld.decompose(c.position, c.quaternion, c.scale);
    c.name = 'collision'; c.visible = false; c.userData.col = true; M.group.add(c); c.updateMatrixWorld(true); addMeshCollider(c);
  });
}
export function placePlatform(M, x, y, z, [w, d]) {
  const G = new THREE.Group(); look(file(M.id + '-platform'), G); G.position.set(x, y, z); M.group.add(G);
  addPlatform(M.o.x + x, M.o.y + y, M.o.z + z, w / 2, d / 2, 0);
}
