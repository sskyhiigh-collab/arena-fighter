import * as THREE from 'three';
import { loadGlb } from '../fighter/rig.js';
import { groundAt } from '../world/collision.js';

export const AMMO_PACK = 0.5;
export const AMMO_FIRST = 2700, AMMO_BACK = 2700;
let src = null; const waiting = [];
function model(g) {
  if (src) { g.add(src.clone()); return; }
  waiting.push(g);
  if (waiting.length > 1) return;
  loadGlb('models/arena/ammopack-medium.glb', G => {
    src = G.scene; src.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
    for (const w of waiting.splice(0)) w.add(src.clone());
  }, () => console.info('ammopack-medium.glb not loaded'));
}
export function ammoPack(M, group, x, y, z) {
  const m = new THREE.Group(); m.scale.setScalar(1.25); m.position.set(x, y, z); group.add(m); model(m);
  M.packs.push({ x: M.o.x + x, y: M.o.y + y, z: M.o.z + z, ammo: true, t: 0, m });
}
export function snapAmmo(M) {
  for (const p of M.packs) {
    if (!p.ammo) continue;
    const g = groundAt(p.x, p.z, p.y + 2, p.y - 3);
    if (g) { p.y = g.y; p.m.position.y = g.y - M.o.y; }
  }
}
export const packY = (p, t) => p.ammo ? 0.05 + Math.sin(t * 2.4) * 0.05 : 0.9 + Math.sin(t * 2.4) * 0.12;
