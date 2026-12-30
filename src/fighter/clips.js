import * as THREE from 'three';
import { S } from '../state.js';
import { CUR, FT, fwdX, fwdZ, hsp } from './state.js';
import { wrap } from '../core/util.js';
import { IN } from '../core/input.js';
import { CHARS } from './registry.js';

const UP = new THREE.Vector3(0, 1, 0), _q = new THREE.Quaternion(), _qy = new THREE.Quaternion(), _h = [0, 0, 0], _h2 = [0, 0, 0];

export function buildClips(G, clips, model, rootV = {}) {
  const an = [], idx = new Map(), out = {};
  const slot = b => {
    if (!idx.has(b)) { idx.set(b, an.length); an.push({ b, rq: b.quaternion.clone(), rp: b.position.clone(), rs: b.scale.clone(), q: [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()], p: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], s: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] }); }
    return idx.get(b);
  };
  for (const c of clips) {
    const tr = []; let hip = null;
    for (const t of c.tracks) {
      const dot = t.name.lastIndexOf('.'), bn = t.name.slice(0, dot), prop = t.name.slice(dot + 1);
      if (prop !== 'quaternion' && prop !== 'position' && prop !== 'scale') continue;
      const b = model.getObjectByName(bn); if (!b) continue;
      const e = { i: slot(b), q: prop === 'quaternion', sc: prop === 'scale', t: t.times, v: t.values, k: 0 };
      tr.push(e); if (b === G.hipBone && !e.q && !e.sc) hip = e;
    }
    const C = { name: c.name, len: Math.max(1, Math.round(c.duration * 60)), tr, hip, h0: [0, 0, 0], rh: false, rv: rootV[c.name] || null };
    if (hip) {
      const v = hip.v, n = v.length;
      C.h0 = [v[0], v[1], v[2]];
      C.rh = Math.hypot(v[n - 3] - v[0], v[n - 1] - v[2]) > 3 && !/^victory/.test(c.name);
      if (rootV.auto && !(c.name in rootV) && /^([dfu]tilt|[dfu]smash|dashattack|[nfbud]air|[nsud]special)/.test(c.name)) {
        let top = v[1]; for (let i = 1; i < n; i += 3) top = Math.max(top, v[i]); if (top - v[1] > 3) C.rv = 'apply';
      }
    }
    out[c.name] = C;
  }
  const idle = out.idle && out.idle.hip;
  if (rootV.center && idle) {
    const mz = v => { let t = 0, n = 0; for (let i = 2; i < v.length; i += 3) { t += v[i]; n++; } return t / n; }, iz = mz(idle.v);
    for (const [n, k] of Object.entries(rootV.center)) {
      const C = out[n]; if (!C || !C.hip) continue;
      const v = C.hip.v = Float32Array.from(C.hip.v), m = mz(v);
      for (let i = 2; i < v.length; i += 3) v[i] = iz + (v[i] - m) * k;
      C.h0[2] = v[2];
    }
  }
  const qEnd = (C, last) => { const m = new Map(); for (const e of C.tr) if (e.q) { const o = last ? e.v.length - 4 : 0; m.set(e.i, new THREE.Quaternion(e.v[o], e.v[o + 1], e.v[o + 2], e.v[o + 3])); } return m; };
  for (const C of Object.values(out)) {
    if (!/^victory\d$/.test(C.name)) continue;
    const lp = out[C.name + '_loop']; if (!lp) { C.endLoop = true; continue; }
    const a = qEnd(C, true), b = qEnd(lp, false); let worst = 0;
    for (const [i, q] of a) if (b.has(i)) worst = Math.max(worst, q.angleTo(b.get(i)));
    const e = qEnd(lp, true); let seam = 0;
    for (const [i, q] of e) if (b.has(i)) seam = Math.max(seam, q.angleTo(b.get(i)));
    C.endLoop = worst > 0.35 || seam > 0.15;
  }
  G.an = an;
  return out;
}
function seek(e, s) {
  const t = e.t, n = t.length;
  if (n < 2 || s <= t[0]) { e.u = 0; return 0; }
  if (s >= t[n - 1]) { e.u = 0; return n - 1; }
  let i = e.k < n - 1 && t[e.k] <= s ? e.k : 0;
  while (i < n - 2 && t[i + 1] <= s) i++;
  e.k = i; e.u = (s - t[i]) / (t[i + 1] - t[i]);
  return i;
}
function hipAt(C, f, out) {
  const e = C.hip; if (!e) { out[0] = C.h0[0]; out[1] = C.h0[1]; out[2] = C.h0[2]; return out; }
  const i = seek(e, Math.max(0, Math.min(C.len, f)) / 60), v = e.v, u = e.u, o = i * 3, o2 = Math.min(i + 1, v.length / 3 - 1) * 3;
  for (let k = 0; k < 3; k++) out[k] = v[o + k] + (v[o2 + k] - v[o + k]) * u;
  return out;
}
function poseSlot(G, C, f, s, off) {
  for (const a of G.an) { a.q[s].copy(a.rq); a.p[s].copy(a.rp); a.s[s].copy(a.rs); }
  const sec = Math.max(0, Math.min(C.len, f)) / 60;
  for (const e of C.tr) {
    const i = seek(e, sec), a = G.an[e.i], v = e.v;
    if (e.q) { const o = i * 4; a.q[s].fromArray(v, o); if (e.u > 0) a.q[s].slerp(_q.fromArray(v, o + 4), e.u); }
    else if (e.sc) { const o = i * 3; a.s[s].fromArray(v, o); if (e.u > 0) a.s[s].x += (v[o + 3] - v[o]) * e.u, a.s[s].y += (v[o + 4] - v[o + 1]) * e.u, a.s[s].z += (v[o + 5] - v[o + 2]) * e.u; }
    else { const o = i * 3; a.p[s].fromArray(v, o); if (e.u > 0) a.p[s].x += (v[o + 3] - v[o]) * e.u, a.p[s].y += (v[o + 4] - v[o + 1]) * e.u, a.p[s].z += (v[o + 5] - v[o + 2]) * e.u; }
  }
  if (!C.hip) return;
  const h = G.an[C.hip.i];
  if (C.rh) { h.p[s].x = C.h0[0]; h.p[s].z = C.h0[2]; }
  if (C.rv === 'apply') h.p[s].y = C.h0[1];
  else if (C.rv === 'strip') h.p[s].y = Math.min(h.p[s].y, C.h0[1]);
  if (off) {
    _qy.setFromAxisAngle(UP, off); h.q[s].premultiply(_qy);
    if (s === 2) h.p[s].sub(h.rp).applyQuaternion(_qy).add(h.rp); else h.p[s].applyQuaternion(_qy);
  }
}
export function animPose() {
  const G = S.GLB; if (!G.ready || !G.clips || !FT.ac || !G.clips[FT.ac]) return;
  poseSlot(G, G.clips[FT.ac], FT.at, 0, FT.aF ? FT.aY - FT.yaw : FT.aS ? CUR.spin : 0);
  const w = FT.ab > 0 && FT.ap && G.clips[FT.ap] ? 1 - FT.ab / FT.abN : 1;
  if (w < 1) poseSlot(G, G.clips[FT.ap], FT.apt, 1, FT.apY - FT.yaw);
  for (const a of G.an) {
    if (w < 1) { a.b.quaternion.copy(a.q[1]).slerp(a.q[0], w); a.b.position.copy(a.p[1]).lerp(a.p[0], w); a.b.scale.copy(a.s[1]).lerp(a.s[0], w); }
    else { a.b.quaternion.copy(a.q[0]); a.b.position.copy(a.p[0]); a.b.scale.copy(a.s[0]); }
  }
  if ((S.arena || S.wpnPreview) && FT.legW > 0.01 && FT.legC && G.clips[FT.legC]) legPose(G);
  const UF = (CHARS[S.charId] || {}).upFix;
  if (UF && FT.wpn === 1 && FT.upC && UF.clips.includes(FT.upC) && (S.arena || S.wpnPreview)) {
    const K = G._anSet || (G._anSet = new Set(G.an.map(a => a.b)));
    for (const n in UF.bones) {
      const b = G.model.getObjectByName(n); if (!b) continue;
      if (!K.has(b)) { const r = b.userData.upRest || (b.userData.upRest = { q: b.quaternion.clone(), p: b.position.clone() }); b.quaternion.copy(r.q); b.position.copy(r.p); }
      b.quaternion.multiply(_qf.fromArray(UF.bones[n])); if (UF.pos && UF.pos[n]) b.position.add(_vf.fromArray(UF.pos[n]));
    }
  } else if (UF && G.model) for (const n in UF.bones) { const b = G.model.getObjectByName(n), r = b && b.userData.upRest; if (r) { b.quaternion.copy(r.q); b.position.copy(r.p); } }
}
const _qf = new THREE.Quaternion(), _vf = new THREE.Vector3();
const HIP_W = 0.55;
const _qa = new THREE.Quaternion(), _qh = new THREE.Quaternion(), _qp = new THREE.Quaternion(), _qr = new THREE.Quaternion(), _ax = new THREE.Vector3();
const _qb = new THREE.Quaternion(), _qt = new THREE.Quaternion(), _qm = new THREE.Quaternion(), _qn = new THREE.Quaternion(), _vm = new THREE.Vector3(), _vt = new THREE.Vector3();
const _A = [], _B = [], _C = [];
for (let i = 0; i < 6; i++) { _A.push(new THREE.Quaternion()); _B.push(new THREE.Quaternion()); _C.push(new THREE.Quaternion()); }
function legSet(G) {
  if (G.legSet) return G.legSet;
  let hip = G.hipBone; const legs = new Set(), path = [], pre = new Set();
  const tor = G.bones && G.bones.torso, hl = G.bones && G.bones.hipL;
  if (tor && hl) {
    const up = new Set(); for (let b = tor; b; b = b.parent) up.add(b);
    let sh = null; for (let b = hl.parent; b; b = b.parent) if (up.has(b)) { sh = b; break; }
    let under = false; for (let b = sh; b; b = b.parent) if (b === hip) { under = true; break; }
    if (sh && under && sh !== hip) { for (let b = sh.parent; b !== hip.parent; b = b.parent) pre.add(b); hip = sh; }
  }
  for (const b of G.legTail || []) b.traverse(o => legs.add(o));
  for (const k of ['hipL', 'hipR']) { const b = G.bones && G.bones[k]; if (!b) continue; b.traverse(o => legs.add(o)); for (let p = b.parent; p && p !== hip; p = p.parent) legs.add(p); }
  for (let b = G.bones && G.bones.torso; b && b !== hip; b = b.parent) path.unshift(b);
  if (path.length > 6 || path[0] && path[0].parent !== hip) path.length = 0;
  const legI = [], rootI = [], upI = [], preI = [], mid = {}; let hipI = -1;
  const anB = new Set(G.an.map(a => a.b));
  G.an.forEach((a, i) => {
    if (a.b === hip) hipI = i;
    else if (pre.has(a.b)) preI.push(i);
    else if (legs.has(a.b)) {
      legI.push(i);
      if (a.b.parent === hip || !anB.has(a.b.parent)) { const m = []; for (let p = a.b.parent; p && p !== hip; p = p.parent) m.unshift(p); if (m.every(p => !anB.has(p)) && (m.length ? m[0].parent : a.b.parent) === hip) { rootI.push(i); mid[i] = m; } }
    }
    else if (a.b.parent === hip && a.b !== path[0]) upI.push(i);
  });
  const depth = b => { let d = 0; for (; b; b = b.parent) d++; return d; };
  preI.sort((i, j) => depth(G.an[i].b) - depth(G.an[j].b));
  return (G.legSet = { legI, rootI, mid, upI, hipI, preI, path, top: (preI.length ? G.hipBone : hip).parent });
}
function legPose(G) {
  const LS = legSet(G); if (LS.hipI < 0) return;
  const w = Math.min(1, FT.legW), h = G.an[LS.hipI], P = LS.path, n = P.length;
  poseSlot(G, G.clips[FT.legC], FT.legT, 2, FT.legY || 0);
  _qa.identity(); _qh.identity();
  for (const i of LS.preI) { const a = G.an[i]; _qa.multiply(a.b.quaternion); _qh.multiply(a.q[2]); }
  _qa.multiply(h.b.quaternion); _qh.multiply(h.q[2]);
  _qb.identity();
  for (const i of LS.preI) { const a = G.an[i]; a.b.quaternion.slerp(a.q[2], w); a.b.position.lerp(a.p[2], w); _qb.multiply(a.b.quaternion); }
  _qt.copy(_qa).slerp(_qh, w * HIP_W);
  h.b.quaternion.copy(_qb).invert().multiply(_qt); h.b.position.lerp(h.p[2], w);
  _qp.copy(_qt).invert().multiply(_qh);
  for (const i of LS.legI) { const a = G.an[i]; if (LS.mid[i]) continue; a.b.quaternion.slerp(a.q[2], w); a.b.position.lerp(a.p[2], w); }
  for (const i of LS.rootI) {
    const a = G.an[i], M = LS.mid[i];
    _qm.identity(); _vm.set(0, 0, 0);
    for (const b of M) { _vm.add(_vt.copy(b.position).applyQuaternion(_qm)); _qm.multiply(b.quaternion); }
    _qr.copy(_qm).invert().multiply(_qp).multiply(_qm).multiply(a.q[2]);
    _vt.copy(a.p[2]).applyQuaternion(_qm).add(_vm).applyQuaternion(_qp).sub(_vm).applyQuaternion(_qn.copy(_qm).invert());
    a.b.quaternion.slerp(_qr, w); a.b.position.lerp(_vt, w);
  }
  _qr.copy(_qt).invert().multiply(_qa);
  for (const i of LS.upI) G.an[i].b.quaternion.premultiply(_qr);
  if (!n) return;
  let aim = 0;
  if ((S.arena || S.wpnPreview) && (FT.wpn === 1 || FT.wpn === 2 && /^sfa_/.test(FT.upC || '')) && FT.upC && G.model) {
    aim = Math.max(-1, Math.min(1, IN.ap || 0)) * 0.85 + ((CHARS[S.charId] || {}).aimUp || 0);
    _ax.set(-Math.cos(FT.yaw), 0, Math.sin(FT.yaw));
    LS.top.updateWorldMatrix(true, false); LS.top.getWorldQuaternion(_qp).invert(); _ax.applyQuaternion(_qp).normalize();
  }
  for (let k = 0; k < n; k++) {
    const q = P[k].quaternion;
    _A[k].copy(k ? _A[k - 1] : _qa).multiply(q); _B[k].copy(k ? _B[k - 1] : _qt).multiply(q);
  }
  for (let k = 0; k < n; k++) {
    _C[k].copy(_B[k]).slerp(_A[k], (k + 1) / n);
    if (aim) _C[k].premultiply(_qr.setFromAxisAngle(_ax, aim * (k + 1) / n));
    P[k].quaternion.copy(k ? _C[k - 1] : _qt).invert().multiply(_C[k]);
  }
}
function locoClip() {
  if (!FT.grounded) return airClip();
  const s = hsp();
  if (s < 0.01) return { c: 'idle', t: loopT('idle', FT.t) };
  const w = s / S.FA.walkMax, run = w > 1.05;
  const ar = run && (S.arena || S.wpnPreview) && FT.wpn === 1 && (CHARS[S.charId] || {}).armedRun;
  const c = ar && has(ar) ? ar : run ? 'run' : w < 0.45 ? 'walk_slow' : w < 0.8 ? 'walk_middle' : 'walk_fast';
  return { c, t: strideT(c) };
}
function strideT(c) {
  const C = CHARS[S.charId] || {}, sw = (S.arena || S.wpnPreview) && FT.wpn === 1 && C.runAnimSwordK;
  const k = c === 'run' ? (sw || C.runAnimK || 1) : 1;
  return (FT.phase * k / (4 * Math.PI) % 1 + 1) % 1 * L(c);
}
const LOCO_ST = { idle: 1, walk: 1, run: 1, air: 1 };
function arenaSel(sel) {
  const st = FT.state, loco = !!LOCO_ST[st], moving = FT.grounded && hsp() > 0.02;
  let legs = null;
  if (loco && FT.upC && has(FT.upC)) { legs = locoClip(); sel = { c: FT.upC, t: Math.max(0, Math.min(L(FT.upC) - 1, FT.upT)), blend: 3 }; }
  else if (st === 'attack' && moving && !(FT.wdVx || FT.wdVz) && (/^(jab|rapid)/.test(FT.moveName || '') || FT.jabOn && /^(ftilt|utilt)/.test(FT.moveName || '') || /^(dash)?grab$/.test(FT.moveName || '') || FT.move && FT.move.arenaMob)) legs = locoClip();
  else if (loco && FT.grounded) legs = sel;
  if (legs && !has(legs.c)) legs = null;
  FT.legW = (FT.legW || 0) + ((legs ? 1 : 0) - (FT.legW || 0)) * 0.3;
  let d = 0;
  FT.legBack = false;
  if (moving && legs) { d = wrap(Math.atan2(FT.vel.x, FT.vel.z) - FT.yaw); if (Math.abs(d) > 1.75) { FT.legBack = true; d = wrap(d + Math.PI); } d = Math.max(-1.0, Math.min(1.0, d)); }
  FT.legY = (FT.legY || 0) + (d - (FT.legY || 0)) * 0.3;
  if (legs) { FT.legC = legs.c; FT.legT = FT.legBack && /^(run|walk)/.test(legs.c) ? L(legs.c) - 1 - legs.t : legs.t; }
  return sel;
}
export function rootMotion(m, f) {
  const G = S.GLB; if (!G.ready || !G.clips || !m.clip || m.noRoot) return 0;
  const C = G.clips[m.clip]; if (!C || !(C.rh || C.rv === 'apply')) return 0;
  const moved = FT.rmF !== f; FT.rmF = f;
  let dx = 0, dy = 0, dz = 0;
  if (moved && !FT.hold && f >= 1) {
    hipAt(C, m.clipAt ? m.clipAt(f - 1) : f - 1, _h); hipAt(C, m.clipAt ? m.clipAt(f) : f, _h2);
    const s = G.model.scale.x, c = Math.cos(FT.yaw), n = Math.sin(FT.yaw), x = (_h2[0] - _h[0]) * s, z = (_h2[2] - _h[2]) * s;
    dx = x * c + z * n; dz = -x * n + z * c; dy = (_h2[1] - _h[1]) * s;
  }
  let r = 0;
  if (C.rh) { const k = S.arena && m.arenaK || 1; FT.vel.x = dx * k; FT.vel.z = dz * k; r |= 1; }
  if (C.rv === 'apply') { FT.vel.y = dy; r |= 2; }
  return r;
}

export function djRise() {
  const G = S.GLB; if (FT.airAnim !== 'djump' || !CHARS[S.charId].tnJump || !G.ready || !G.clips) return false;
  const C = G.clips[FT.jb ? 'double_jump_back' : 'double_jump_forward'] || G.clips.double_jump_forward;
  if (!C || !C.hip || FT.airF >= C.len) return false;
  if (FT.airF < 1) { FT.vel.y = 0; return true; }
  hipAt(C, FT.airF - 1, _h); hipAt(C, FT.airF, _h2);
  FT.vel.y = (_h2[1] - _h[1]) * G.model.scale.x;
  return true;
}

export function makePoseClip(G, name, bones) {
  const tr = [];
  for (const [bn, v] of Object.entries(bones)) {
    const b = G.model.getObjectByName(bn); if (!b) continue;
    let i = G.an.findIndex(a => a.b === b);
    if (i < 0) { i = G.an.length; G.an.push({ b, rq: b.quaternion.clone(), rp: b.position.clone(), rs: b.scale.clone(), q: [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()], p: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], s: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] }); }
    tr.push({ i, q: true, t: [0], v: v.q, k: 0 });
    if (b !== G.hipBone) tr.push({ i, q: false, t: [0], v: v.p, k: 0 });
  }
  return { name, len: 1, tr, hip: null, h0: [0, 0, 0], rh: false, rv: null };
}
export function clipStep(n, f, out = [0, 0], df = 1) {
  const G = S.GLB, C = G.clips && G.clips[n]; out[0] = out[1] = 0;
  if (!C || !C.rh || f < df) return out;
  hipAt(C, f - df, _h); hipAt(C, f, _h2);
  const s = G.model.scale.x, c = Math.cos(FT.yaw), sn = Math.sin(FT.yaw), x = (_h2[0] - _h[0]) * s, z = (_h2[2] - _h[2]) * s;
  out[0] = x * c + z * sn; out[1] = -x * sn + z * c; return out;
}
export function clipTravel(n) {
  const G = S.GLB, C = G.clips && G.clips[n]; if (!C || !C.rh) return 0;
  hipAt(C, 0, _h); hipAt(C, C.len, _h2);
  return Math.hypot(_h2[0] - _h[0], _h2[2] - _h[2]) * G.model.scale.x;
}
export const TECH_IN_T = 8;
export const clipLen = n => { const C = S.GLB.clips && S.GLB.clips[n]; return C ? C.len : 0; };
const has = n => !!S.GLB.clips[n];
const L = n => S.GLB.clips[n].len;
const first = (...ns) => ns.find(has) || 'idle';
const drift = () => FT.vel.x * fwdX() + FT.vel.z * fwdZ();
const loopT = (n, t) => ((t % L(n)) + L(n)) % L(n);
const SETTLE = /^(land|turn|skid|spotdodge|crouch_end|shield_end|grab_release|grabbed_release|roll_forward|roll_back|.*_landing|dspecial_end|dspecial_air_end)$/;
const EXIT = { crouch: 'crouch_end', crouch_start: 'crouch_end', shield: 'shield_end', shield_start: 'shield_end', shield_stun: 'shield_end' };
function settle() { const c = FT.ac && FT.ac.replace(/_front$/, ''); return c && SETTLE.test(c) && FT.at + 1 < L(c) ? { c, t: FT.at + 1 } : null; }
function intoLoop(start, loop) {
  if (FT.ac === loop) return { c: loop, t: loopT(loop, FT.at + 1) };
  if (FT.ac === start && FT.at + 1 < L(start)) return { c: start, t: FT.at + 1 };
  if (FT.ac === start) return { c: loop, t: 0, blend: 1 };
  return { c: start, t: 0, blend: 2 };
}
function fallClip(base) {
  const a = drift(), c = a > 0.05 && has(base + '_forward') ? base + '_forward' : a < -0.05 && has(base + '_back') ? base + '_back' : base;
  return { c, t: loopT(c, FT.t), blend: 6 };
}
function airClip() {
  if (FT.airAnim === 'tumble') return { c: 'tumble_fall', t: loopT('tumble_fall', FT.t), blend: 6 };
  if (FT.airAnim === 'escape' && FT.airF < L('grabbed_escape_jump')) return { c: 'grabbed_escape_jump', t: FT.airF };
  const once = { ledgejump: 'ledge_jump_2', ledgejumpslow: 'ledge_jump_slow_2', techwall: 'tech_wall', techceil: 'tech_ceiling', walljump: 'tech_walljump' }[FT.airAnim];
  if (once && has(once) && FT.airF < L(once)) return { c: once, t: FT.airF, blend: 2 };
  const dj = FT.airAnim === 'djump';
  if (FT.airF <= 1) FT.jb = drift() < -0.03;
  if (dj || FT.airAnim === 'jump') {
    let c = dj ? (FT.jb ? 'double_jump_back' : 'double_jump_forward') : (FT.jb ? 'rise_back' : 'rise_forward');
    if (dj && FT.djN > 1 && has('double_jump_forward_' + FT.djN)) c = 'double_jump_forward_' + FT.djN;
    if (dj ? FT.airF < L(c) : FT.vel.y > 0) return { c, t: Math.min(FT.airF, L(c) - 1), blend: 2 };
  }
  return fallClip(dj ? 'double_jump_fall' : 'fall');
}
function moveClip() {
  const m = FT.move, c = m && (has(m.clip) ? m.clip : m.clipAlt && has(m.clipAlt) ? m.clipAlt : m.clip);
  if (!c || !has(c)) return { c: 'idle', t: 0 };
  if (FT.hold && m.chargeClip && has(m.chargeClip)) return { c: m.chargeClip, t: 0, blend: 5 };
  return { c, t: m.clipHold ?? (m.clipT ? m.clipT(FT.f - 1) : m.clipAt ? Math.min(L(c) - 1, m.clipAt(FT.f)) : m.clipLoop ? FT.f % L(c) : Math.min(L(c) - 1, Math.max(0, FT.f + (m.clipFrom || 0)))), blend: m.blendIn ?? 0 };
}
function hitClip() {
  if (!FT.tumble) return { c: FT.hitClip || 'hitstun_mid1', t: FT.f, blend: 1 };
  if (FT.kbHard && FT.f < 32) return { c: 'tumble_spin', t: loopT('tumble_spin', FT.f), blend: 1 };
  const b = FT.tumbleC || 'tumble_mid';
  if (FT.f < L(b)) return { c: b, t: FT.f, blend: 1 };
  if (!FT.topF && FT.vel.y <= 0) FT.topF = FT.f;
  if (FT.topF && FT.f - FT.topF < L('tumble_top')) return { c: 'tumble_top', t: FT.f - FT.topF };
  return { c: 'tumble_fall', t: loopT('tumble_fall', FT.f), blend: 6 };
}
function grabbedClip() {
  if (FT.heldC && has(FT.heldC)) return { c: FT.heldC, t: FT.heldT % L(FT.heldC), blend: 3 };
  const hi = FT.grabHi ? 'grabbed_high' : 'grabbed_low';
  if (FT.pumT > 0) return { c: hi + '_hit', t: 20 - FT.pumT, blend: 2 };
  if (FT.f < L(hi + '_pulled')) return { c: hi + '_pulled', t: FT.f, blend: 2 };
  return { c: hi, t: loopT(hi, FT.f), blend: 4 };
}
function pickClip() {
  const f = FT.f;
  switch (FT.state) {
    case 'idle': return (EXIT[FT.ac] && { c: EXIT[FT.ac], t: 0, blend: 2 }) || settle() || { c: 'idle', t: loopT('idle', FT.t), blend: 8 };
    case 'turn': return { c: 'turn', t: f, flip: true, blend: 2 };
    case 'walk': {
      const s = hsp() / S.FA.walkMax, c = s < 0.45 ? 'walk_slow' : s < 0.8 ? 'walk_middle' : 'walk_fast';
      return { c, t: (FT.phase / (4 * Math.PI) % 1 + 1) % 1 * L(c), blend: 6 };
    }
    case 'dash': return { c: 'dash', t: f, blend: 3 };
    case 'run': return { c: 'run', t: strideT('run'), blend: 5 };
    case 'skid': return FT.skidTurn ? { c: 'turn_run', t: f, flip: true, blend: 3 } : { c: 'skid', t: f, blend: 3 };
    case 'crouch': return intoLoop('crouch_start', 'crouch');
    case 'jumpsquat': return { c: 'jumpsquat', t: f, blend: 2 };
    case 'air': return airClip();
    case 'ride': {
      if (FT.upC && has(FT.upC)) return { c: FT.upC, t: Math.max(0, Math.min(L(FT.upC) - 1, FT.upT)), blend: 3 };
      const c = FT.rideClip && has(FT.rideClip) ? FT.rideClip : 'idle'; return { c, t: loopT(c, FT.t), blend: 4 };
    }
    case 'wallrun': case 'wallclimb': return { c: 'run', t: (FT.t * (FT.state === 'wallclimb' ? 0.8 : 1.3)) % L('run'), blend: 4 };
    case 'attack': case 'aerial': return moveClip();
    case 'land': {
      const c = FT.landClip && has(FT.landClip) ? FT.landClip : 'land';
      const rate = FT.landFit ? Math.max(1, L(c) / Math.max(1, FT.lag)) : 1;
      return { c, t: Math.min(L(c) - 1, f * rate), blend: 2 };
    }
    case 'shield': return FT.sstun > 0 ? { c: 'shield_stun', t: (FT.sstunN - FT.sstun) * L('shield_stun') / Math.max(1, FT.sstunN), blend: 1 } : intoLoop('shield_start', 'shield');
    case 'roll': { if (FT.rollClip && has(FT.rollClip)) return { c: FT.rollClip, t: f * (FT.rollSp || 1), blend: 2 };
      const c = FT.rollFlip < 0 ? 'roll_back' : 'roll_forward'; return { c, t: f * L(c) / 24, flip: FT.rollFlip > 0, blend: 2 }; }
    case 'spotdodge': return { c: 'spotdodge', t: f, blend: 2 };
    case 'airdodge': if (FT.adK && has('dtilt')) return { c: 'dtilt', t: 5 + f, blend: 2 };
      return { c: 'airdodge', t: f * L('airdodge') / 30, blend: 2 };
    case 'fallspecial': return fallClip(FT.helpClip && has(FT.helpClip) ? FT.helpClip : 'helpless_fall');
    case 'hitstun': return hitClip();
    case 'ledge': { if (has('ledge_grab') && f < L('ledge_grab')) return { c: 'ledge_grab', t: f, blend: 1 }; const c = first('ledge_hang', 'fall'); return { c, t: loopT(c, FT.f), blend: 3 }; }
    case 'ledgeClimb': {
      if (FT.climbClip && has(FT.climbClip)) return { c: FT.climbClip, t: Math.min(L(FT.climbClip) - 1, f), blend: 1 };
      const c = first('ledge_getup', 'land'); return { c, t: Math.min(L(c) - 1, f * L(c) / Math.max(1, FT.climbN) * 0.6), blend: 2 };
    }
    case 'down': {
      const u = FT.downU ? '_up' : '_down', b = first('knockdown_bounce' + u, 'down_bounce', 'hitstun_low3');
      if (f < Math.min(26, L(b))) return { c: b, t: f, blend: 2 };
      const c = first('knockdown_lying' + u, 'down_wait', 'crouch'); return { c, t: loopT(c, f - 26), blend: 6 };
    }
    case 'downHit': { const c = first('knockdown_hit' + (FT.downU ? '_up' : '_down'), 'hitstun_low1'); return { c, t: Math.min(L(c) - 1, f), blend: 1 }; }
    case 'getup': { const c = first('getup' + (FT.downU ? '_up' : '_down'), 'getup', 'crouch_end'); return { c, t: Math.min(L(c) - 1, f * L(c) / 30), blend: 4 }; }
    case 'tech': { const c = first('tech_inplace', 'tech', 'land'); return { c, t: Math.min(L(c) - 1, S.arena ? f * L(c) / TECH_IN_T : f), blend: 2 }; }
    case 'grabbed': return grabbedClip();
    case 'carry': if (has('carry_idle')) {
      const s = hsp() / S.FA.walkMax;
      if (s < 0.1) return { c: 'carry_idle', t: loopT('carry_idle', FT.t), blend: 6 };
      const c = s < 0.45 ? 'carry_walk_slow' : s < 0.8 ? 'carry_walk_middle' : 'carry_walk_fast';
      return { c, t: (FT.phase / (4 * Math.PI) % 1 + 1) % 1 * L(c), blend: 6 };
    }
    case 'hold': return FT.pf > 0 && FT.pmN ? { c: 'pummel', t: FT.pmN - FT.pf, blend: 2 } : { c: 'grab_hold', t: loopT('grab_hold', FT.t), blend: 3 };
    case 'victory': {
      if (f <= 1 || !FT.winN) FT.winN = 1 + (Math.round(FT.pct) + FT.kos + FT.stocks) % 3;
      const c = 'victory' + FT.winN;
      if (f < L(c)) return { c, t: f, blend: 6 };
      if (S.GLB.clips[c].endLoop || !has(c + '_loop')) return { c, t: L(c) - 1, blend: 6 };
      return { c: c + '_loop', t: loopT(c + '_loop', f - L(c)), blend: 6 };
    }
  }
  return { c: 'idle', t: loopT('idle', FT.t) };
}
export function animTick() {
  const G = S.GLB; if (!G.ready || !G.clips) return;
  let sel = pickClip();
  if (S.view && S.view.clip && has(S.view.clip)) { sel = { c: S.view.clip, t: Math.max(0, Math.min(L(S.view.clip) - 1, S.view.t)) }; FT.legW = 0; }
  else if (S.arena || S.wpnPreview) sel = arenaSel(sel);
  if (!has(sel.c)) sel = { c: 'idle', t: loopT('idle', FT.t) };
  if (S.arena && sel.c === 'idle' && has('idle_front')) sel = { ...sel, c: 'idle_front', t: loopT('idle_front', FT.t) };
  else if (S.arena && has(sel.c + '_front')) sel = { ...sel, c: sel.c + '_front' };
  if (sel.c !== FT.ac) {
    if (FT.ac && has(FT.ac)) { FT.ap = FT.ac; FT.apt = FT.at; FT.apY = FT.aF ? FT.aY : FT.yaw + (FT.aS ? CUR.spin : 0); FT.abN = FT.ab = sel.blend ?? 4; }
    FT.ac = sel.c; FT.aF = !!sel.flip; FT.aY = FT.yaw; FT.aS = FT.state !== 'attack' && FT.state !== 'aerial';
  } else if (FT.ab > 0) FT.ab--;
  FT.at = sel.t;
  animPose();
}
