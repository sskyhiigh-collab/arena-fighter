import * as THREE from 'three';
import { S } from '../state.js';
import { FT } from './state.js';
import { isQuiet } from '../core/particles.js';
import { DYNAMICS } from './dynamics-data.js';
import { brawlClothTick } from './brawlcloth.js';

const DOWN = new THREE.Vector3(0, -1, 0);
const _rm = new THREE.Matrix4(), _pm = new THREE.Matrix4(), _bm = new THREE.Matrix4(), _cm = new THREE.Matrix4(), _tm = new THREE.Matrix4(), _sm = new THREE.Matrix4();
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'ZYX'), _sv = new THREE.Vector3();
const p = new THREE.Vector3(), nat = new THREE.Vector3(), cur = new THREE.Vector3(), want = new THREE.Vector3(), saved = new THREE.Vector3();
const ax = new THREE.Vector3(), tmp = new THREE.Vector3(), cc = new THREE.Vector3(), nxt = new THREE.Vector3();
const ang = (a, b) => { const d = a.dot(b) / (a.length() * b.length() || 1); return Math.acos(Math.max(-1, Math.min(1, d))); };
const rot = (v, k, a) => v.applyQuaternion(_q2.setFromAxisAngle(k, a));
const toward = (v, to, a) => { ax.crossVectors(v, to); if (ax.lengthSq() < 1e-12) return v; ax.normalize(); return rot(v, ax, a); };
const units = o => _sv.setFromMatrixScale(o.matrixWorld).x || 1;

function build(G, D) {
  const byName = n => G.model.getObjectByName('joint_' + String(n).padStart(2, '0'));
  G.model.updateMatrixWorld(true);
  const chains = [];
  for (const c of D.chains) {
    const J = []; let j = byName(c.bone);
    for (let k = 0; k < c.count && j; k++) { J.push(j); j = j.children.find(o => o.isBone || /^joint_/.test(o.name)); }
    if (J.length < 2 || !J[0].parent) continue;
    const N = J.map((b, k) => ({ b, t: b.position.clone(), s: b.scale.clone(), q: b.quaternion.clone(), p: b.getWorldPosition(new THREE.Vector3()),
      w: 0, wa: new THREE.Vector3(1, 0, 0), L: c.links[k] || c.links[c.links.length - 1] }));
    for (let k = 0; k < N.length - 1; k++) {
      const n = N[k], u = units(J[k].parent);
      n.len = n.p.distanceTo(N[k + 1].p) / u;
      const t = N[k + 1].t, x = Math.abs(t.x), y = Math.abs(t.y), z = Math.abs(t.z);
      n.twist = z > y ? (z > x ? 'z' : 'x') : y > x ? 'y' : 'x';
      n.grav = n.len ? c.pos[2] / n.len : 0;
      n.restQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(n.L.rest[0], n.L.rest[1], n.L.rest[2], 'ZYX'));
    }
    chains.push({ N, stiffMul: c.pos[0] });
  }
  const cols = D.colliders.map(c => ({ b: byName(c.bone), off: new THREE.Vector3(...c.off), r: c.r, at: new THREE.Vector3() })).filter(c => c.b);
  return { chains, cols, t: -1 };
}

function solve(C, cols, grounded, floorY) {
  const N = C.N, root = N[0].b.parent;
  root.updateWorldMatrix(true, false); _pm.copy(root.matrixWorld);
  let onGround = false;
  for (let k = 0; k < N.length - 1; k++) {
    const n = N[k], L = n.L, child = N[k + 1].t;
    _tm.makeTranslation(n.t.x, n.t.y, n.t.z); _sm.makeScale(n.s.x, n.s.y, n.s.z);
    _bm.multiplyMatrices(_pm, _tm);
    _cm.copy(_bm).multiply(_rm.makeRotationFromQuaternion(n.restQ)).multiply(_sm);
    _bm.multiply(_rm.makeRotationFromQuaternion(n.q)).multiply(_sm);
    p.setFromMatrixPosition(_bm);
    const u = _sv.setFromMatrixScale(_pm).x || 1;
    const lenW = n.len * u;
    nat.copy(child).applyMatrix4(_cm).sub(p).normalize();
    cur.copy(child).applyMatrix4(_bm).sub(p).normalize();
    want.copy(N[k + 1].p).sub(p).normalize();
    saved.copy(want);
    const st = L.stiff * C.stiffMul;
    if (st < 1) { const a = ang(want, cur); if (a) toward(want, cur, a * (1 - st)); }
    { const a = ang(want, DOWN); if (a) toward(want, DOWN, Math.abs(n.grav * Math.sin(a))); }
    if (n.w) rot(want, n.wa, n.w);
    if (ang(saved, want) > L.maxStep) { tmp.copy(saved); toward(tmp, want, L.maxStep); want.copy(tmp); }
    if (L.conv > 0) { if (ang(nat, want) < L.conv) want.copy(nat); else toward(want, nat, L.conv); }
    { const d = ang(nat, want); if (d > L.maxDev) toward(want, nat, d - L.maxDev); }
    want.normalize();
    for (const c of cols) {
      cc.subVectors(c.at, p); const dist = cc.length(), r = c.r * u;
      nxt.copy(want).multiplyScalar(lenW).add(p);
      if (dist > r && segSphere(p, nxt, c.at, r + 0.1 * u)) {
        const ca = ang(cc, want);
        if (ca) { const adj = r + 0.1 * u, side = Math.sqrt(Math.max(0, dist * dist - adj * adj)), av = Math.abs(Math.atan2(adj, side)) - ca;
          if (av > 0) { ax.crossVectors(cc, want); if (ax.lengthSq() > 1e-12) rot(want, ax.normalize(), av); } }
      }
    }
    if (grounded) {
      const one = u;
      if (onGround) {
        const ey = p.y + want.y * lenW;
        onGround = ey + one > floorY && ey - one <= floorY;
        tmp.copy(want); tmp.y = 0; if (tmp.lengthSq() > 1e-10) want.copy(tmp.normalize());
      } else if (p.y + one > floorY && p.y <= floorY) {
        tmp.copy(want); tmp.y = 0; if (tmp.lengthSq() > 1e-10) want.copy(tmp.normalize()); onGround = true;
      } else {
        const ey = p.y + want.y * lenW;
        if (p.y > floorY && ey < floorY) {
          const h = p.y - floorY, hz = Math.sqrt(Math.max(0, lenW * lenW - h * h)), ga = Math.abs(Math.atan2(hz, h));
          tmp.copy(DOWN); ax.crossVectors(DOWN, want); if (ax.lengthSq() > 1e-12) { rot(tmp, ax.normalize(), ga); want.copy(tmp); }
          onGround = true;
        } else onGround = false;
      }
    }
    const ad = ang(cur, want);
    ax.crossVectors(cur, want);
    if (onGround) n.w = 0; else { n.w = ang(saved, want); if (n.w > 0) { n.wa.crossVectors(saved, want); if (n.wa.lengthSq() > 1e-12) n.wa.normalize(); else n.w = 0; } }
    if (n.w) n.w = n.w > L.damp ? n.w - L.damp : n.w < -L.damp ? n.w + L.damp : 0;
    if (ad > 1e-5 && ax.lengthSq() > 1e-12) {
      ax.normalize();
      _q.setFromRotationMatrix(_pm).invert(); ax.applyQuaternion(_q).normalize();
      n.q.premultiply(_q2.setFromAxisAngle(ax, ad));
    }
    _e.setFromQuaternion(n.q, 'ZYX'); _e[n.twist] *= 0.9; n.q.setFromEuler(_e);
    n.p.copy(p);
    _pm.multiply(_tm.makeTranslation(n.t.x, n.t.y, n.t.z)).multiply(_rm.makeRotationFromQuaternion(n.q)).multiply(_sm);
  }
  const tail = N[N.length - 1];
  tail.p.copy(tail.t).applyMatrix4(_pm);
}
function segSphere(a, b, c, r) {
  tmp.subVectors(b, a); const l2 = tmp.lengthSq();
  const t = l2 ? Math.max(0, Math.min(1, cc.copy(c).sub(a).dot(tmp) / l2)) : 0;
  return nxt.copy(a).addScaledVector(tmp, t).distanceToSquared(c) <= r * r;
}

export function dynamicsTick() {
  brawlClothTick();
  const G = S.GLB, D = DYNAMICS[S.charId];
  if (!D || !G || !G.ready || !G.model) return;
  if (!G.dyn || G.dyn.model !== G.model) { G.dyn = build(G, D); G.dyn.model = G.model; }
  const Y = G.dyn;
  for (const C of Y.chains) for (const n of C.N) { n.b.quaternion.copy(n.q); n.b.position.copy(n.t); n.b.scale.copy(n.s); }
  if (isQuiet() || Y.t === FT.t) return;
  Y.t = FT.t;
  for (const c of Y.cols) { c.b.updateWorldMatrix(true, false); c.at.copy(c.off).applyMatrix4(c.b.matrixWorld); }
  for (const C of Y.chains) solve(C, Y.cols, FT.grounded, FT.pos.y);
  for (const C of Y.chains) for (const n of C.N) n.b.quaternion.copy(n.q);
}
