import * as THREE from 'three';
import { S } from '../state.js';
import { scene, camera } from '../core/renderer.js';
import { isQuiet } from '../core/particles.js';
import { FT } from './state.js';
import { CHARS } from './registry.js';
import { BLAST } from '../world/stage.js';
import { sfxAt } from '../core/audio.js';

const quad = new THREE.PlaneBufferGeometry(1, 1); quad.setAttribute('vc', new THREE.Float32BufferAttribute(new Array(16).fill(1), 4));
const BANKS = {}, live = [], MAX = 700;
let count = 0;
const R = Math.random, D2 = Math.PI / 180;
const VS = 'attribute vec4 vc; varying vec4 vC; varying vec2 vU; void main(){ vU = uv; vC = vc; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const FS = `varying vec4 vC; varying vec2 vU; uniform sampler2D t0, t1; uniform vec4 u0, u1; uniform vec3 c0, c1; uniform float a, two, mul;
void main(){ vec4 x = texture2D(t0, vU * u0.zw + u0.xy); vec3 c = (mul > 0.5 ? c0 * x.rgb : mix(c1, c0, x.r)) * vC.rgb; float k = x.a * a * vC.a;
  if (two > 0.5) k *= texture2D(t1, vU * u1.zw + u1.xy).a;
  if (k < 0.004) discard; gl_FragColor = vec4(min(c, vec3(1.0)), min(k, 1.0)); }`;

export function ultFxLoad(path) {
  if (!path || BANKS[path] !== undefined) return;
  BANKS[path] = null;
  fetch(path).then(r => r.json()).then(j => {
    if (j.base) ultFxLoad(j.base);
    const L = new THREE.TextureLoader(), T = {}, WR = [THREE.MirroredRepeatWrapping, THREE.RepeatWrapping, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping];
    const tex = t => { const k = t.f + t.wrap; if (!T[k]) { const x = T[k] = L.load(j.dir + t.f); x.flipY = false; x.wrapS = WR[t.wrap[0]] || WR[1]; x.wrapT = WR[t.wrap[1]] || WR[1]; } return T[k]; };
    const G = {};
    for (const [k, m] of Object.entries(j.meshes)) {
      const g = G[k] = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(m.p, 3)); g.setIndex(m.i);
      g.setAttribute('vc', new THREE.Float32BufferAttribute(m.c || new Array(m.p.length / 3 * 4).fill(1), 4));
      g.computeBoundingBox(); const z = g.boundingBox.getSize(new THREE.Vector3()), lo = Math.min(z.x, z.y, z.z);
      if (lo < 0.35 * (z.x + z.y + z.z - lo) / 2) g.flat = new THREE.Vector3(z.x === lo ? 1 : 0, z.x !== lo && z.y === lo ? 1 : 0, z.x !== lo && z.y !== lo ? 1 : 0);
      g.setAttribute('uv', new THREE.Float32BufferAttribute(m.u || new Array(m.p.length / 3 * 2).fill(0), 2));
    }
    for (const L of Object.values(j.sets)) for (const e of L) {
      e.tex = e.tex.filter(Boolean); if (!e.tex.length) continue;
      e.geo = e.mesh ? G[e.mesh] : quad;
      e.mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: e.add === 1 ? THREE.AdditiveBlending : THREE.NormalBlending,
        uniforms: { t0: { value: tex(e.tex[0]) }, t1: { value: e.tex[1] ? tex(e.tex[1]) : null }, u0: { value: new THREE.Vector4() }, u1: { value: new THREE.Vector4() },
          c0: { value: new THREE.Vector3() }, c1: { value: new THREE.Vector3() }, a: { value: 1 }, two: { value: e.tex[1] ? 1 : 0 }, mul: { value: e.comb[0] === 1 ? 1 : 0 } } });
      if (e.side && e.mesh) e.mat.side = e.side === 1 ? THREE.FrontSide : THREE.BackSide;
    }
    BANKS[path] = j;
  }).catch(() => console.info(path + ' not loaded'));
}

const key = (K, u, out) => {
  let i = 0; while (i < K.length && K[i][3] <= u) i++;
  if (!i) return out.set(K[0][0], K[0][1], K[0][2]); const a = K[i - 1]; if (i === K.length) return out.set(a[0], a[1], a[2]);
  const b = K[i], w = (u - a[3]) / Math.max(1e-6, b[3] - a[3]); return out.set(a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w, a[2] + (b[2] - a[2]) * w);
};
const _k = new THREE.Vector3(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4(), _e = new THREE.Euler(), _d = new THREE.Vector3(), _w = new THREE.Quaternion(), YAX = new THREE.Vector3(0, 1, 0);
const spread = (k, x) => k * (1 - R() * Math.min(100, x) / 100);
function emitOne(fx, e) {
  if (count >= MAX) return;
  const o = new THREE.Mesh(e.geo, e.mat); o.frustumCulled = false; o.renderOrder = 5; count++;
  const d = new THREE.Vector3(R() - 0.5, R() - 0.5, R() - 0.5).normalize(), at = new THREE.Vector3();
  if (e.vol >= 8) at.set((R() - 0.5) * 2 * e.vr[0], (R() - 0.5) * 2 * e.vr[1], (R() - 0.5) * 2 * e.vr[2]);
  else if (e.vol >= 4) at.set(d.x * e.vr[0], d.y * e.vr[1], d.z * e.vr[2]);
  else if (e.vol) { const a = R() * 6.283; d.set(Math.sin(a), 0, Math.cos(a)); at.set(d.x * e.vr[0], 0, d.z * e.vr[2]); }
  _q.setFromEuler(_e.set(e.er[0], e.er[1], e.er[2], 'ZYX')); at.applyQuaternion(_q);
  const v = d.applyQuaternion(_q).multiplyScalar(e.va).add(_d.fromArray(e.dir).applyQuaternion(_q).multiplyScalar(e.vd)).multiplyScalar(1 - R() * e.vR / 100);
  at.x += e.at[0] + (R() - 0.5) * 2 * e.atR[0]; at.y += e.at[1] + (R() - 0.5) * 2 * e.atR[1]; at.z += e.at[2] + (R() - 0.5) * 2 * e.atR[2];
  const r = i => e.rot[i] + (R() - 0.5) * e.rotR[i], rv = i => e.rotV[i] + (R() - 0.5) * 2 * e.rotVR[i], k = 1 - R() * e.sR[0] / 100;
  const P = { o, e, at, v, d0: v.lengthSq() > 1e-12 ? v.clone().normalize() : YAX, t: 0, life: e.inf ? Infinity : Math.max(1, Math.round(spread(e.life, e.lifeR))), r: [r(0), r(1), r(2)], rv: [rv(0), rv(1), rv(2)],
    s: [e.s[0] * k * e.es[0], e.s[1] * k * e.es[1], e.s[2] * k * e.es[2]], uv: e.tex.slice(0, 2).map(t => [t.s0[0] + (R() - 0.5) * 2 * t.sR[0], t.s0[1] + (R() - 0.5) * 2 * t.sR[1], t.pat ? (R() * t.pat.length) | 0 : 0]), c0: new THREE.Vector3(), c1: new THREE.Vector3(), a: 1 };
  o.onBeforeRender = () => {
    const u = e.mat.uniforms; u.c0.value.copy(P.c0); u.c1.value.copy(P.c1); u.a.value = P.a;
    e.tex.slice(0, 2).forEach((t, i) => {
      const w = P.uv[i], x = u['u' + i].value; let ox = w[0] + t.sv[0] * P.t, oy = w[1] + t.sv[1] * P.t;
      const n = Math.max(1, t.div[0]), m = Math.max(1, t.div[1]);
      if (n > 1 || m > 1) { const c = t.pat ? t.pat[t.pr ? w[2] : Math.min(t.pat.length - 1, Math.floor(P.t / Math.max(1, t.pf)))] : 0; ox += (c % n) / n; oy += Math.floor(c / n) / m; }
      x.set(ox, oy, (t.rep ? t.rep[0] : 1) / n, (t.rep ? t.rep[1] : 1) / m);
    });
    e.mat.uniformsNeedUpdate = true;
  };
  fx.g.add(o); fx.parts.push(P); look(fx, P);
}
function look(fx, P) {
  const e = P.e, u = P.life === Infinity ? Math.min(1, P.t / 60) : P.t / P.life, o = P.o, cs = e.cs;
  if (e.c0.length) key(e.c0, u, P.c0); else P.c0.fromArray(e.k0); P.c0.multiplyScalar(cs);
  if (e.c1.length) key(e.c1, u, P.c1); else P.c1.fromArray(e.k1); P.c1.multiplyScalar(cs);
  if (fx.tint) { P.c0.multiply(_k.fromArray(fx.tint)); P.c1.multiply(_k); }
  P.a = (e.a0.length ? key(e.a0, u, _k).x : e.k0[3]) * (fx.fade ?? 1) * fx.alpha;
  if (e.sk.length) key(e.sk, u, _k); else _k.set(1, 1, 1);
  o.position.copy(P.at); o.scale.set(P.s[0] * _k.x || 1e-4, P.s[1] * _k.y || 1e-4, P.s[2] * _k.z || 1e-4);
  _q.setFromEuler(_e.set(P.r[0], P.r[1], P.r[2], 'ZXY'));
  if (e.bb <= 2 || e.bb === 5) {
    fx.g.getWorldQuaternion(_w).invert();
    if (e.bb === 5 || e.bb === 2) {
      const y = _d.copy(e.bb !== 5 ? YAX : P.v.lengthSq() > 1e-6 ? P.v : P.d0).normalize(), c = _p.copy(camera.position).applyMatrix4(_m.copy(fx.g.matrixWorld).invert()).sub(P.at), x = _s.crossVectors(y, c).normalize(), z = c.crossVectors(x, y);
      o.quaternion.setFromRotationMatrix(_m.makeBasis(x, y, z));
    } else o.quaternion.copy(_w).multiply(camera.quaternion);
    if (e.bb !== 5) o.quaternion.multiply(_q.setFromAxisAngle(_d.set(0, 0, 1), P.r[2]));
  } else {
    o.quaternion.copy(_q);
    if (e.bb === 4) o.quaternion.multiply(_q.setFromAxisAngle(_d.set(1, 0, 0), -Math.PI / 2));
    if (e.bb === 6) {
      const d = P.v.lengthSq() > 1e-6 ? _d.copy(P.v).normalize() : _d.copy(P.d0), flat = e.geo.flat;
      if (flat) o.quaternion.setFromUnitVectors(flat, d).multiply(_q.setFromAxisAngle(flat, P.r[1] + P.r[2])); else o.quaternion.premultiply(_q.setFromUnitVectors(YAX, d));
    }
    else if (e.er[0] || e.er[1] || e.er[2]) o.quaternion.premultiply(_q.setFromEuler(_e.set(e.er[0], e.er[1], e.er[2], 'ZYX')));
  }
}
export function ultFx(path, name, place, { follow = true, on = null, move = false, tint = null, alpha = 1, speed = 1, settle = false } = {}) {
  const B = BANKS[path], L = B && (B.sets[name] || (B.base && BANKS[B.base] || B).sets[name]); if (!L || isQuiet()) return null;
  const g = new THREE.Group(); if (place(g) === null) return null;
  scene.add(g); g.updateMatrixWorld(true);
  const fx = { g, L: L.filter(e => e.mat), place: follow || settle ? place : null, settle: settle && !follow, tint, alpha, speed, name, on, move, t: 0, acc: 0, parts: [], stop: false };
  live.push(fx); step(fx, false); return fx;
}
export function ultFxStop(fx, hard) { if (!fx) return; fx.stop = true; if (hard) fx.fade = fx.fade ?? 1; fx.place = null; }
const stopWhere = f => { for (const fx of live) if (!fx.stop && f(fx)) ultFxStop(fx, true); };
function step(fx, age = true) {
  if (fx.settle && fx.t > 2) fx.place = null;
  if (fx.place && fx.place(fx.g) === null) ultFxStop(fx, true);
  if (fx.fade != null) fx.fade = Math.max(0, fx.fade - 0.15);
  if (age) for (const P of fx.parts) {
    P.t++; P.at.add(P.v); P.v.multiplyScalar(P.e.drag); P.v.x += P.e.g[0]; P.v.y += P.e.g[1]; P.v.z += P.e.g[2];
    for (let i = 0; i < 3; i++) P.r[i] += P.rv[i];
    if (P.t >= P.life || fx.fade === 0) { fx.g.remove(P.o); count--; P.dead = true; }
  }
  fx.parts = fx.parts.filter(P => !P.dead);
  let more = false;
  if (fx.until && fx.t >= fx.until) fx.stop = true;
  if (!fx.stop) for (const e of fx.L) {
    const f = fx.t - e.t0, end = e.once ? e.dur : Infinity; if (f < end) more = true;
    if (f < 0 || f >= end || f % (e.gap + 1)) continue;
    for (let n = Math.max(1, Math.floor(e.rate) + (R() < e.rate % 1 ? 1 : 0)); n-- > 0;) emitOne(fx, e);
  }
  fx.g.updateMatrixWorld(true); for (const P of fx.parts) look(fx, P);
  fx.t++;
  return more || fx.parts.length > 0;
}
export function updateUltFx(dt) {
  for (let i = live.length - 1; i >= 0; i--) {
    const fx = live[i]; fx.acc += Math.min(dt, 0.1) * fx.speed; let on = true;
    while (fx.acc >= 1 / 60 && on) { fx.acc -= 1 / 60; on = step(fx); }
    if (!on) { scene.remove(fx.g); live.splice(i, 1); }
  }
}
const bones = G => G.ufxBones || (G.ufxBones = (() => { const m = {}; G.model.traverse(o => { if (o.isBone || !o.isMesh) m[o.name.toLowerCase()] = m[o.name.toLowerCase()] || o; }); return m; })());
function onBone(G, bone, at, rot, s) {
  const rig = bone.startsWith('rig:') && (G.bones && G.bones[bone.slice(4)] || bones(G)[bone.slice(4).toLowerCase()]);
  const b = rig || bone === 'top' || bone === 'trans' ? G.model : bones(G)[bone] || G.model, off = new THREE.Vector3().fromArray(at), turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0] * D2, rot[1] * D2, rot[2] * D2, 'ZYX'));
  return g => {
    b.updateWorldMatrix(true, false); b.matrixWorld.decompose(_p, g.quaternion, _s);
    if (rig) { rig.updateWorldMatrix(true, false); g.position.copy(off).multiplyScalar(G.model.scale.x).applyQuaternion(g.quaternion).add(_p.setFromMatrixPosition(rig.matrixWorld)); } else g.position.copy(off).applyMatrix4(b.matrixWorld);
    g.quaternion.multiply(turn); g.scale.setScalar(G.model.scale.x * s);
  };
}
export const ultFxReset = () => { FT.ufxF = -1; FT.ufxC = -1; ultFxLoad(CHARS[S.charId].ultfx); if (CHARS[S.charId].ultfx && !isQuiet()) { const G = S.GLB; stopWhere(fx => fx.move && fx.on === G); } };
export function ultMoveFx() {
  const path = CHARS[S.charId].ultfx, B = path && BANKS[path], G = S.GLB; if (!path) return;
  if (!B) { ultFxLoad(path); return; }
  if (isQuiet() || !G || !G.ready) return;
  if (FT.hold && FT.charge > (FT.ufxC ?? -1)) { play(path, B.moves[FT.move.clip + '_charge'], FT.ufxC ?? -1, FT.charge, G); FT.ufxC = FT.charge; }
  const f = FT.move.clipAt ? FT.move.clipAt(FT.f) : FT.f, last = FT.ufxF ?? -1;
  if (f <= last) return; FT.ufxF = f;
  play(path, B.moves[FT.move.clip], last, f, G);
}
function play(path, script, last, f, G) {
  for (const e of script || []) {
    if (e[0] <= last || e[0] > f) continue;
    if (e[1] === 3) { stopWhere(fx => fx.move && fx.on === G && fx.name === e[2]); continue; }
    if (e[1] === 2 && !FT.grounded) continue;
    ultFx(path, e[2], onBone(G, e[3], e[4], e[5], e[6]), { follow: e[1] === 1, settle: e[3] !== 'top', on: G, move: true, tint: e[7] || null, alpha: e[8] ?? 1, speed: e[9] ?? 1 });
  }
}
const ZAX = new THREE.Vector3(0, 0, 1);
export function boltFx(path, b, names, s, dir = null) {
  if (b.fxTok === b.tok) return; b.fxTok = b.tok;
  const tok = b.tok, h = b.h, d = dir && dir.clone().normalize();
  for (const n of names) ultFx(path, n, g => { if (b.tok !== tok || b.life <= 0 || b.h !== h) return null; g.position.copy(b.m.position); if (d) g.quaternion.setFromUnitVectors(ZAX, d); g.scale.setScalar(s); });
}
export const fxAt = (path, name, pos, s, dir = null) => ultFx(path, name, g => { g.position.copy(pos); if (dir) g.quaternion.setFromUnitVectors(ZAX, _d.copy(dir).normalize()); g.scale.setScalar(s); }, { follow: false });
const SYS = 'models/ult-common-ultfx.json', SYS_U = 0.092;
ultFxLoad(SYS);
export const sysFx = (name, pos, { s = 1, yaw = 0, up = 0, tint = null } = {}) => {
  const fx = ultFx(SYS, name, g => { g.position.copy(pos); g.position.y += up * SYS_U; g.rotation.set(0, yaw, 0); g.scale.setScalar(SYS_U * s); }, { follow: false, tint });
  if (fx && fx.L.some(e => !e.once)) fx.until = 12;
  return fx;
};
export const footFx = (name, s = 1, back = false) => sysFx(name, FT.pos, { s, yaw: FT.yaw + (back ? Math.PI : 0) });
export const explosionFx = (pos, R) => sysFx(EXPLOSION.name, pos, { s: R / EXPLOSION.r });
const EXPLOSION = { name: 'sys_bananagun_bomb', r: 2.3 };
const koP = new THREE.Vector3();
export function koFx(p) {
  const d = Math.hypot(p.x, p.z), k = !S.arena && d > BLAST.r - 3 ? (BLAST.r - 3) / d : 1;
  koP.set(p.x * k, S.arena ? p.y : Math.max(BLAST.bottom + 3, Math.min(BLAST.top - 3, p.y)), p.z * k); sysFx('sys_dead_light', koP, { up: 9 });
}
export function spawnExplosion(p, R = 1, snd = true) { if (snd) sfxAt('aExplosion', p, 0.9); explosionFx(p, R); }
