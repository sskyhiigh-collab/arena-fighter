import * as THREE from 'three';
import { S } from '../state.js';
import { FT, say } from '../fighter/state.js';
import { held } from '../core/input.js';
import { SOUNDS_COMMON, sfx } from '../core/audio.js';
import { ACTIVE, LOCAL } from '../fighter/context.js';
import { jointWorld, loadGlb } from '../fighter/rig.js';
import { HOLDS } from './holds.js';
import { fRoot } from '../fighter/body.js';
import { CHARS } from '../fighter/registry.js';

export const GUARD = { max: 90, slowT: 150, slowK: 0.75, regenT: 300, outK: 1.15, upK: 0.75, gain: 0.3, front: -0.15, inF: 5 };
export function guardReset() { FT.mg = GUARD.max; FT.mgBreak = 0; FT.mgSlow = 0; FT.guard = false; FT.guardF = 0; }
export const guardBroken = () => FT.mgBreak > 0;
export function guardTick(out) {
  if (FT.mg == null) guardReset();
  if (FT.mgSlow > 0) FT.mgSlow--;
  if (FT.mgBreak > 0 && FT.mgSlow <= 0) {
    FT.mg = Math.min(GUARD.max, FT.mg + GUARD.max / GUARD.regenT);
    if (FT.mg >= GUARD.max) { FT.mgBreak = 0; if (ACTIVE === LOCAL) say('Shield ready'); }
  }
  FT.guard = !!out && !FT.mgBreak && FT.mg > 0 && held('block');
  FT.guardF = Math.max(0, Math.min(GUARD.inF, (FT.guardF || 0) + (FT.guard ? 1 : -1)));
}
export function guardSpeed() {
  if (S.charId !== 'marth') return 1;
  return (FT.wpn === 1 ? GUARD.outK * (FT.guard ? GUARD.upK : 1) : 1) * (FT.mgSlow > 0 ? GUARD.slowK : 1);
}
export function guardBlock(m, cost) {
  if (!FT.guard || FT.dying) return null;
  const front = -(Math.sin(FT.yaw) * (m.hx || 0) + Math.cos(FT.yaw) * (m.hz || 0));
  if ((m.hx || m.hz) && front < GUARD.front) return null;
  FT.mg -= cost;
  FT.vel.x += (m.hx || 0) * 0.04; FT.vel.z += (m.hz || 0) * 0.04;
  if (!m.ns) S.hitstop = Math.max(S.hitstop || 0, 3);
  sfx(SOUNDS_COMMON['punch hit medium'], 0.3, 1.6);
  if (FT.mg <= 0) {
    FT.mg = 0; FT.mgBreak = 1; FT.mgSlow = GUARD.slowT; FT.guard = false; FT.guardF = 0; FT.wpn = 0;
    if (ACTIVE === LOCAL) say('Shield broken!');
    sfx(SOUNDS_COMMON['punch hit medium'], 0.7, 0.55);
  }
  return 'shield';
}
export function guardGain(dealt) { if (S.charId === 'marth' && !FT.mgBreak && FT.mg != null) FT.mg = Math.min(GUARD.max, FT.mg + dealt * GUARD.gain); }

const _gq = new THREE.Quaternion(), _gq2 = new THREE.Quaternion();
function guardBones(GL) {
  if (GL._gd) return GL._gd;
  const MH = HOLDS.marthGuard, T = GL.model.getObjectByName('joint_21'), L = [];
  for (const n in MH.upper) { const b = GL.model.getObjectByName(n); if (b) L.push([b, new THREE.Quaternion().fromArray(MH.upper[n]), MH.pos[n] ? new THREE.Vector3().fromArray(MH.pos[n]) : null]); }
  if (GL.an) for (const b of [T, ...L.map(e => e[0])]) if (b && !GL.an.some(a => a.b === b)) GL.an.push({ b, rq: b.quaternion.clone(), rp: b.position.clone(), rs: b.scale.clone(), q: [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()], p: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], s: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] });
  GL._upper = null; GL.legSet = null; GL._anSet = null;
  return (GL._gd = { T, L });
}
export function guardPose() {
  const k = (FT.guardF || 0) / GUARD.inF, GL = S.GLB; if (!GL.model || !HOLDS.marthGuard) return;
  const { T, L } = guardBones(GL); if (k <= 0 || !T) return;
  fRoot.updateMatrixWorld(); GL.model.updateMatrixWorld(true);
  GL.model.getWorldQuaternion(_gq).multiply(_gq2.fromArray(HOLDS.marthGuard.chest));
  T.parent.getWorldQuaternion(_gq2).invert(); T.quaternion.slerp(_gq2.multiply(_gq), k);
  for (const [b, q, p] of L) { b.quaternion.slerp(q, k); if (p) b.position.lerp(p, k); }
}

const SH_LEN = 0.6, _e = new THREE.Vector3(), _h = new THREE.Vector3(), _c = new THREE.Vector3(), _a = new THREE.Vector3(), _n = new THREE.Vector3(), _x = new THREE.Vector3(), _m = new THREE.Matrix4(), _mi = new THREE.Matrix4(), _mp = new THREE.Matrix4(),
  _p1 = new THREE.Vector3(), _p2 = new THREE.Vector3(), _s1 = new THREE.Vector3(), _s2 = new THREE.Vector3(), _r1 = new THREE.Quaternion(), _r2 = new THREE.Quaternion();
let src = null, loading = false;
export function renderShield(show) {
  const U = fRoot.userData;
  if (!show) { if (U.shield) U.shield.visible = false; return; }
  if (!U.shield) {
    U.shield = new THREE.Group(); U.shield.matrixAutoUpdate = false; U.shield.visible = false; fRoot.add(U.shield);
    const add = () => { const o = src.clone(); o.traverse(c => { c.userData.glb = true; if (c.isMesh) { c.castShadow = true; c.frustumCulled = false; } }); U.shield.add(o); };
    if (src) add();
    else { const w = U.shield; (renderShield.wait = renderShield.wait || []).push(() => { if (!w.children.length) { const o = src.clone(); o.traverse(c => { c.userData.glb = true; if (c.isMesh) { c.castShadow = true; c.frustumCulled = false; } }); w.add(o); } });
      if (!loading) { loading = true; loadGlb('models/marth-shield.glb', g => { src = g.scene; for (const f of renderShield.wait.splice(0)) f(); }, () => console.info('marth-shield.glb not loaded')); } }
  }
  jointWorld('elL', _e); jointWorld('fistL', _h); jointWorld('torso', _c);
  _a.subVectors(_h, _e); const fl = _a.length() || 1; _a.divideScalar(fl);
  _n.subVectors(_h, _c); _n.y *= 0.3; _n.addScaledVector(_a, -_n.dot(_a));
  const k = (FT.guardF || 0) / GUARD.inF;
  _x.set(Math.sin(FT.yaw), 0, Math.cos(FT.yaw)); _x.addScaledVector(_a, -_x.dot(_a));
  if (_n.lengthSq() < 1e-6) _n.copy(_x);
  _n.normalize(); if (_x.lengthSq() > 1e-6) _n.lerp(_x.normalize(), k).normalize();
  _x.crossVectors(_n, _a).normalize();
  const s = SH_LEN / 5.2 * ((CHARS.marth && CHARS.marth.height) || 1.8) / 1.8;
  _m.makeBasis(_x.multiplyScalar(-s), _n.clone().multiplyScalar(s), _a.multiplyScalar(-s));
  _m.setPosition(_h.lerp(_e, 0.45).addScaledVector(_n, 0.06));
  const F = S.GLB.model && S.GLB.model.getObjectByName(HOLDS.marthGuard ? HOLDS.marthGuard.arm : '');
  if (k > 0 && F) {
    F.updateMatrixWorld(true); _mp.multiplyMatrices(F.matrixWorld, _mi.fromArray(HOLDS.marthGuard.shield));
    _m.decompose(_p1, _r1, _s1); _mp.decompose(_p2, _r2, _s2);
    _m.compose(_p1.lerp(_p2, k), _r1.slerp(_r2, k), _s1.lerp(_s2, k));
  }
  fRoot.updateMatrixWorld(); U.shield.matrix.copy(_mi.copy(fRoot.matrixWorld).invert().multiply(_m)); U.shield.matrixWorldNeedsUpdate = true;
  U.shield.visible = true;
}
