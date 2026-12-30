import { S } from '../state.js';
import { FT } from '../fighter/state.js';
import { held } from '../core/input.js';
import { CHARS } from '../fighter/registry.js';
import * as THREE from 'three';

export const FLOAT = { max: 300 };
const AIR = new Set(['air', 'aerial']);
export function floatTick() {
  const C = CHARS[S.charId];
  if (!C || !C.float || FT.grounded) { FT.flt = 0; if (FT.grounded) FT.fltUsed = false; return; }
  const can = !FT.dying && AIR.has(FT.state);
  if (FT.flt > 0) {
    if (!can || !held('jump') || FT.flt >= FLOAT.max) { FT.flt = 0; return; }
    FT.flt++; FT.vel.x = FT.fltX; FT.vel.z = FT.fltZ; FT.vel.y = 0; return;
  }
  if (!FT.fltUsed && can && held('jump') && FT.vel.y <= 0 && FT.airF > 2) {
    FT.flt = 1; FT.fltUsed = true; FT.fltX = FT.vel.x; FT.fltZ = FT.vel.z; FT.vel.y = 0; FT.ff = false;
  }
}

Object.assign(FLOAT, { ease: 16, bob: 0.035, period: 96 });
const _q = new THREE.Quaternion(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
export function floatPose() {
  const GL = S.GLB, P = CHARS[S.charId] && CHARS[S.charId].float;
  if (!P || P === true || !GL || !GL.ready || !GL.model) return false;
  GL.fltW = Math.max(0, Math.min(1, (GL.fltW || 0) + (FT.flt > 0 && !FT.dying ? 1 : -1) / FLOAT.ease));
  if (FT.flt > 0) GL.fltT = FT.flt;
  if (!GL.fltW) return false;
  const w = GL.fltW * GL.fltW * (3 - 2 * GL.fltW);
  if (!GL.fltB) {
    GL.fltB = Object.keys(P).map(n => [GL.model.getObjectByName(n), P[n]]).filter(e => e[0]);
    const hips = GL.model.getObjectByName('joint_02'); GL.fltH = hips;
    if (GL.an) for (const b of [hips, ...GL.fltB.map(e => e[0])]) if (b && !GL.an.some(a => a.b === b)) GL.an.push({ b, rq: b.quaternion.clone(), rp: b.position.clone(), rs: b.scale.clone(), q: [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()], p: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], s: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] });
    GL._upper = null; GL.legSet = null; GL._anSet = null;
  }
  if (!GL.fltM) { GL.fltM = new Map(GL.fltB.map(([b, q]) => [b, q])); }
  for (const a of GL.an || []) {
    const q = GL.fltM.get(a.b);
    a.b.quaternion.slerp(q ? _q.set(q[0], q[1], q[2], q[3]) : a.rq, w);
    a.b.position.lerp(q && q[4] ? _a.fromArray(q[4]) : a.rp, w);
    a.b.scale.lerp(a.rs, w);
  }
  const H = GL.fltH;
  if (H && H.parent) {
    GL.model.updateMatrixWorld(true);
    H.getWorldPosition(_a); _b.copy(_a); _b.y += w * FLOAT.bob * Math.sin(2 * Math.PI * (GL.fltT || 0) / FLOAT.period);
    H.parent.worldToLocal(_a); H.parent.worldToLocal(_b); H.position.add(_b.sub(_a));
  }
  GL.model.updateMatrixWorld(true);
  return true;
}
