import * as THREE from 'three';
import { S } from '../state.js';
import { FT } from './state.js';
import { isQuiet } from '../core/particles.js';
import { BRAWL_CLOTH } from './brawl-cloth-data.js';

const GRAV = 9.8 / (1.8 / 19) / 3600;
const KEEP = 0.9;
const _m = new THREE.Matrix4(), _mi = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
const head = new THREE.Vector3(), rest = new THREE.Vector3(), pn = new THREE.Vector3(), dir = new THREE.Vector3(), v = new THREE.Vector3();
const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), dl = new THREE.Vector3();
const X = new THREE.Vector3(1, 0, 0);

function build(G, D) {
  const bone = n => G.model.getObjectByName('joint_' + String(n).padStart(2, '0'));
  G.model.updateMatrixWorld(true);
  const L = [];
  for (const d of D.links) {
    const B = bone(d.bone); if (!B || !B.parent) continue;
    const x = new THREE.Vector3(...d.axis).normalize(), y = new THREE.Vector3(...d.plane).normalize(), z = new THREE.Vector3().crossVectors(x, y).normalize();
    y.crossVectors(z, x).normalize();
    const restQ = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    L.push({ d, B, restQ, axis: x, plane: y, pos: B.position.clone(), solved: B.quaternion.clone(), q: new THREE.Vector3(), qp: new THREE.Vector3(), init: false });
  }
  const C = D.colliders.map(d => ({ d, B: bone(d.bone), A: new THREE.Vector3(), Bp: new THREE.Vector3(), r: 0 })).filter(o => o.B);
  return { L, C, t: -1, hp: new THREE.Vector3(), has: false };
}

const closest = (p, a0, b0, out) => { c.subVectors(b0, a0); const l2 = c.lengthSq(); const t = l2 ? Math.max(0, Math.min(1, _p.subVectors(p, a0).dot(c) / l2)) : 0; return out.copy(a0).addScaledVector(c, t); };

function step(Y) {
  for (const o of Y.C) {
    o.B.updateWorldMatrix(true, false);
    const u = _s.setFromMatrixScale(o.B.matrixWorld).x || 1;
    o.A.set(...o.d.a).applyMatrix4(o.B.matrixWorld); o.Bp.set(...o.d.b).applyMatrix4(o.B.matrixWorld); o.r = o.d.r * u;
  }
  for (const n of Y.L) {
    const P = n.B.parent; P.updateWorldMatrix(true, false);
    _m.copy(P.matrixWorld); const u = _s.setFromMatrixScale(_m).x || 1, len = n.d.len * u;
    head.copy(n.pos).applyMatrix4(_m);
    _q.setFromRotationMatrix(_mi.extractRotation(_m));
    rest.copy(n.axis).applyQuaternion(_q).normalize(); pn.copy(n.plane).applyQuaternion(_q).normalize();
    if (!n.init || n.q.distanceTo(head) > len * 4) {
      n.q.copy(head).addScaledVector(rest, len); n.qp.copy(n.q); n.init = true;
    }
    v.subVectors(n.q, n.qp).multiplyScalar(KEEP); n.qp.copy(n.q);
    n.q.add(v); n.q.y -= GRAV * u;
    dir.subVectors(n.q, head).normalize();
    for (const o of Y.C) {
      for (const k of [0.5, 1]) {
        _p.copy(head).addScaledVector(dir, len * k); closest(_p, o.A, o.Bp, a);
        const rr = o.r + n.d.r * u; b.subVectors(_p, a); const dd = b.length();
        if (dd < rr && dd > 1e-6) { _p.addScaledVector(b, (rr - dd) / dd); dir.subVectors(_p, head).normalize(); }
      }
    }
    const ca = Math.acos(Math.max(-1, Math.min(1, dir.dot(rest))));
    if (ca > n.d.cone) { a.crossVectors(rest, dir); if (a.lengthSq() < 1e-12) a.copy(pn); a.normalize(); dir.copy(rest).applyAxisAngle(a, n.d.cone); }
    const s = Math.max(-1, Math.min(1, dir.dot(pn))), pa = Math.asin(s);
    if (pa < n.d.pmin || pa > n.d.pmax) {
      const t = Math.max(n.d.pmin, Math.min(n.d.pmax, pa));
      b.copy(dir).addScaledVector(pn, -s); if (b.lengthSq() < 1e-12) b.copy(rest); b.normalize();
      dir.copy(b).multiplyScalar(Math.cos(t)).addScaledVector(pn, Math.sin(t)).normalize();
    }
    n.q.copy(head).addScaledVector(dir, len);
    dl.copy(dir).applyQuaternion(_q.invert()).normalize();
    n.solved.setFromUnitVectors(n.axis, dl).multiply(n.restQ);
    n.B.quaternion.copy(n.solved); n.B.position.copy(n.pos);
    n.B.updateMatrixWorld(true);
  }
}

export function brawlClothTick() {
  const G = S.GLB, D = BRAWL_CLOTH[S.charId];
  if (!D || !G || !G.ready || !G.model) return;
  if (!G.bcloth || G.bcloth.model !== G.model) { G.bcloth = build(G, D); G.bcloth.model = G.model; }
  const Y = G.bcloth;
  for (const n of Y.L) { n.B.quaternion.copy(n.solved); n.B.position.copy(n.pos); }
  if (isQuiet() || Y.t === FT.t) return;
  Y.t = FT.t;
  step(Y);
}
