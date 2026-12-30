import { XK, SHOTS, freeBolt, boltModel, itemPreload, MUm } from '../fighter/projectiles.js';
import { INCINEROAR_ROPE as ANIM } from './incineroar-rope.js';

const ROPE = 70, GLB = 'models/incineroar-rope.glb', BEND = 12, REBOUND = 36, WAIT_MAX = 120;
const KIND = ['appear', 'wait', 'bend', 'end'];
itemPreload(GLB);
const mine = () => SHOTS.bolts.find(b => b.life > 0 && b.h === ROPE);
const go = (b, st) => { b.st = st; b.t = 0; };
export function ropeSpawn(from, yaw, dist) {
  const b = mine() || freeBolt(); if (!b) return;
  b.pos.set(from.x + Math.sin(yaw) * dist, from.y, from.z + Math.cos(yaw) * dist); b.prev.copy(b.pos); b.vel.set(0, 0, 0);
  b.life = 9999; b.h = ROPE; b.c = yaw; b.d = 0; go(b, 0); b.m.quaternion.set(0, 0, 0, 1); b.m.visible = true;
}
export function ropeBend() { const b = mine(); if (b) go(b, 2); }
export function ropeDrop() { const b = mine(); if (b && b.st < 2) go(b, 3); }
export const ropeZ = t => { const p = ANIM.bend.Throw_TR.p; return p[Math.min(p.length - 1, t)][2]; };

XK[ROPE] = {
  tick(b) {
    b.prev.copy(b.pos); b.t++;
    if (b.st === 0 && b.t >= ANIM.appear.len) go(b, 1);
    else if (b.st === 1 && b.t >= WAIT_MAX) go(b, 3);
    else if (b.st === 2 && b.t === BEND) b.t = REBOUND;
    else if (b.st === 2 && b.t >= ANIM.bend.len) go(b, 3);
    else if (b.st === 3 && b.t >= ANIM.end.len) { b.life = 0; b.m.visible = false; }
  },
  render(b) {
    const o = boltModel(b, GLB); if (!o) return;
    o.visible = true; o.scale.setScalar(MUm); o.rotation.set(0, b.c, 0); b.m.scale.setScalar(1);
    const A = ANIM[KIND[b.st | 0]], f = b.st === 1 ? b.t % A.len : Math.min(A.len, b.t), B = o.userData.bn || (o.userData.bn = {});
    for (const n in A) {
      if (n === 'len') continue;
      const j = B[n] || (B[n] = o.getObjectByName(n)), v = A[n], at = k => v[k][Math.min(v[k].length - 1, f)]; if (!j) continue;
      j.position.fromArray(at('p')); j.quaternion.fromArray(at('q')); j.scale.fromArray(at('s'));
    }
  },
};
