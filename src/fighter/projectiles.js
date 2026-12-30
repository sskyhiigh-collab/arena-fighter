import { efItem, efItemKill, grandchild } from './efspawn.js';
import { requestQuake } from './quake.js';
import * as THREE from 'three';
import { SkeletonUtils } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { CSHOT_ANIM } from '../characters/samus-cshot-anim.js';
import { JOLT_ANIM } from '../characters/pikachu-jolt-anim.js';
import { S } from '../state.js';
import { scene, camera } from '../core/renderer.js';
import { v1, v2 } from '../core/util.js';
import { groundAt, segWorld, sphereVsWorld } from '../world/collision.js';
import { arenaAimDir, GUNS } from '../arena/arena.js';
import { npcPoint } from '../arena/world.js';
import { primidSeg } from '../arena/primid.js';
import { sfxAt } from '../core/audio.js';
import { LOCAL } from './context.js';
const hitsWall = p => { let h = false; sphereVsWorld(p, 0.06, () => { h = true; }); return h; };
import { SOUNDS_COMMON, sfx } from '../core/audio.js';
import { FT, fwdX, fwdZ, targetAng } from './state.js';
import { jointWorld, loadGlb, poseArticle } from './rig.js';
import { CHARS } from './registry.js';
import { CH_SND, charSfx } from './sounds.js';
import { DM } from './dummy.js';
import { lockTarget, targets, touches } from './targets.js';
import { queueHit, setHow } from './takeHit.js';
import { hitDummy } from './hitboxes.js';
import { sysFx, spawnExplosion } from './ultfx.js';

const boltGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.8, 5); boltGeo.rotateX(Math.PI / 2);
const boltMat = new THREE.MeshBasicMaterial({ color: 0x9ff0ff });
const BOLT_SPEED0 = 1.5, ZAX = new THREE.Vector3(0, 0, 1), v3 = new THREE.Vector3();
const shotBox = (n, st = 0) => { const l = S.MOVES[n] && S.MOVES[n].shotHb; return l ? l.find(b => b.st === st) || l[0] : null; };
const reach = (b, def) => b ? b.size * (S.GLB.model ? S.GLB.model.scale.x : 0.11) + 0.42 : def;
const HEAD_F = { jigglypuff: 0.55, pikachu: 0.62, dk: 0.78 }, LEG_F = { jigglypuff: 0.2, pikachu: 0.3 };
const ZONE = { k: 1, hs: false };
export function hitZone(T, at, v) {
  ZONE.k = 1; ZONE.hs = false;
  if (!at || !T.charId) return ZONE;
  const h = (CHARS[T.charId] || {}).height || 1.72, l2 = v.x * v.x + v.z * v.z;
  const t = l2 > 1e-8 ? ((T.pos.x - at.x) * v.x + (T.pos.z - at.z) * v.z) / l2 : 0;
  const f = (at.y + v.y * t - T.pos.y) / h, lat = Math.hypot(at.x + v.x * t - T.pos.x, at.z + v.z * t - T.pos.z);
  const G = GUNS[S.charId] || {};
  if (f > (HEAD_F[T.charId] || 0.8) && T.charId !== 'jigglypuff') { ZONE.k = G.head || 1.6; ZONE.hs = true; }
  else if (f < (LEG_F[T.charId] ?? 0.42)) ZONE.k = 0.8;
  else if (lat > 0.4 * h / 1.8) ZONE.k = 0.85;
  return ZONE;
}
export function gunHit(T, dmg, v, at, went, hs, stun) {
  let k = 1;
  if (at) { const z = hitZone(T, at, v); k = z.k; hs = z.hs; }
  const G = GUNS[S.charId] || {};
  if (went != null && G.fall) { const [n, e, m] = G.fall; if (went > n) k *= Math.max(m, 1 - (1 - m) * (went - n) / (e - n)); }
  const l = Math.hypot(v.x, v.z) || 1;
  queueHit(T, { dmg: Math.round(dmg * k * 10) / 10, ns: 1, proj: true, hx: v.x / l, hz: v.z / l, hs: !!hs, stun: stun || 0 });
}
const shotHit = (b, dir, dmg) => ({ dmg: dmg ?? b.dmg, a: b.a, bkb: b.bkb, kbg: b.kbg, wdsk: b.wdsk, el: b.el, dir });
export function fireBolt(at) {
  const b = bolts.find(b => b.life <= 0); if (!b) return;
  const BOLT_SPEED = (CHARS[S.charId].bolt || {}).speed || BOLT_SPEED0;
  jointWorld('fistR', b.pos); b.prev.copy(b.pos);
  if (!at && S.arena && arenaAimDir(b.pos, v1)) b.vel.copy(v1).normalize().multiplyScalar(BOLT_SPEED);
  else if (at) b.vel.set(at.pos.x, at.pos.y + 0.6, at.pos.z).sub(b.pos).normalize().multiplyScalar(BOLT_SPEED);
  else if (FT.lock) {
    const L = lockTarget(), T = v1.set(L.pos.x, L.pos.y + 0.8, L.pos.z);
    for (let i = 0, t = T.distanceTo(b.pos) / BOLT_SPEED; i < 3; i++, t = T.distanceTo(b.pos) / BOLT_SPEED)
      T.set(L.pos.x + L.vel.x * t, Math.max(L.pos.y + 0.4, L.pos.y + 0.8 + L.vel.y * t - (L.grounded ? 0 : 0.007 * t * t)), L.pos.z + L.vel.z * t);
    b.vel.subVectors(T, b.pos).normalize().multiplyScalar(BOLT_SPEED);
  } else b.vel.set(fwdX() * BOLT_SPEED, 0, fwdZ() * BOLT_SPEED);
  b.life = 34; b.h = 0; b.t = 0; b.thr = !!(FT.move && FT.move.throw);
  b.m.quaternion.setFromUnitVectors(ZAX, v2.copy(b.vel).normalize()); b.m.visible = true;
  if (!(S.arena && sfxAt('aLaser', b.pos, 0.45))) charSfx(CH_SND().bolt, 0.45);
}
export const GUN_KINDS = new Set([1, 4, 6, 10, 12, 13]);
export function boltsTick() {
  try { boltsRun(); } finally { setHow(null); }
}
const npcAlong = (b, r) => { for (let k = 1; k <= 8; k++) if (npcPoint(v3.lerpVectors(b.prev, b.pos, k / 8), r, b.vel)) return true; return false; };
function boltsRun() {
  for (const b of bolts) {
    if (b.life <= 0) continue;
    setHow(b.h === 2 ? 'reflect' : b.h === 5 ? (b.c >= 0.999 ? 'chargeFull' : 'charge') : GUN_KINDS.has(b.h) ? 'gun' : null);
    if (b.h >= 7 && b.h <= 9 || b.h === 11) { itemShotTick(b); continue; }
    if (XK[b.h]) { XK[b.h].tick(b); continue; }
    b.prev.copy(b.pos); if (b.h === 10) b.vel.y -= 0.0035; b.pos.add(b.vel); b.t = (b.t || 0) + 1;
    if (--b.life <= 0) { b.m.visible = false; continue; }
    const las = b.h === 6 || b.h === 13; let end = false;
    if (las) { const t = segWorld(b.prev, b.pos); if (t <= 1) { end = true; b.pos.lerpVectors(b.prev, b.pos, t); } }
    const g = !las && groundAt(b.pos.x, b.pos.z, b.pos.y + 0.5, b.pos.y - 0.05);
    if (g || !las && S.arena && hitsWall(b.pos)) { b.life = 0; b.m.visible = false; continue; }
    let hitT = null;
    const ts = targets(), hb = shotBox('nspecialLoop'), r = (b.h === 1 || b.h === 12 ? 0.6 : b.h === 6 ? 0.55 + (b.c || 0) : b.h === 13 ? 0.7 : b.h === 10 ? 0.9 : b.h === 5 ? 0.55 + 0.9 * (b.c || 0) : reach(hb, 0.5)) + (S.arena ? 0.25 : 0), dmg = hb ? hb.dmg : 3;
    if (b.h === 1 || b.h === 4 || b.h === 12) flameHoming(b); else if (b.h === 3) flameHoming(b, NOTE_TURN); else if (b.h === 5) flameHoming(b, 0.004 + 0.026 * (b.c || 0), 0.2 + 0.25 * (b.c || 0));
    for (let k = 1, n = las ? 10 : 6; k <= n && !hitT; k++) { v3.lerpVectors(b.prev, b.pos, k / n); hitT = ts.find(T => touches(T, v3, r)); }
    if (!hitT && S.arena && (primidSeg(b.prev, b.pos, r, b.d || dmg, b.vel) || (las ? npcAlong(b, r) : npcPoint(b.pos, r, b.vel)))) { b.life = 0; b.m.visible = false; continue; }
    if (end) { b.life = 0; b.m.visible = false; continue; }
    if (hitT && las) {
      if (hitT.ft) gunHit(hitT, b.d, b.vel, b.prev, b.t * b.vel.length(), false, b.h === 13 ? b.st : 0); else { DM.pct += b.d; DM.flash = 4; }
      b.life = 0; b.m.visible = false;
      sysFx('sys_hit_normal', b.pos, { s: 0.35 });
    } else if (hitT && hitT.ft && S.arena && (b.h === 1 || b.h === 4 || b.h === 5 || b.h === 10 || b.h === 12)) {
      gunHit(hitT, b.d, b.vel, b.prev, b.t * b.vel.length()); b.life = 0; b.m.visible = false;
    } else if (hitT && b.h) {
      const l = Math.hypot(b.vel.x, b.vel.z) || 1;
      gearHit(hitT, b, b.h === 2 ? { dmg: b.d, a: 361, bkb: 22, kbg: 40, el: 'normal', dir: [b.vel.x / l, b.vel.z / l] } : b.h === 4 ? { dmg: b.d, a: 361, bkb: 8, kbg: 20, el: 'normal', dir: [b.vel.x / l, b.vel.z / l] } : b.h === 5 ? { dmg: b.d, a: 361, bkb: 30, kbg: 70, el: 'electric', dir: [b.vel.x / l, b.vel.z / l] } : b.h === 3 ? { dmg: b.d, a: 80, bkb: 16, kbg: 22, el: 'normal', dir: [b.vel.x / l, b.vel.z / l] } : { dmg: b.d, a: 45, bkb: 14, kbg: 35, el: 'fire', dir: [b.vel.x / l, b.vel.z / l] });
      b.life = 0; b.m.visible = false;
    } else if (hitT && b.thr) {
      if (hitT.ft) queueHit(hitT, { dmg, ns: 1 }); else { DM.pct += dmg; DM.flash = 4; }
      b.life = 0; b.m.visible = false;
    } else if (hitT) {
      if (hitT.ft && S.arena && !(CHARS[S.charId].bolt || {}).hit) { const l = Math.hypot(b.vel.x, b.vel.z) || 1; gearHit(hitT, b, { dmg, a: 361, bkb: 12, kbg: 25, el: 'normal', dir: [b.vel.x / l, b.vel.z / l] }); }
      else if (hb && (CHARS[S.charId].bolt || {}).hit) { const l = Math.hypot(b.vel.x, b.vel.z) || 1; gearHit(hitT, b, shotHit(hb, [b.vel.x / l, b.vel.z / l])); }
      else if (hitT.ft) queueHit(hitT, { dmg, ns: 1 }); else { DM.pct += dmg; DM.flash = 4; }
      b.life = 0; b.m.visible = false;
      sysFx('sys_hit_normal', b.pos, { s: 0.35 });
    }
  }
}
export function renderBolts(alpha) {
  for (const b of bolts) if (b.life > 0) {
    b.m.position.lerpVectors(b.prev, b.pos, alpha); if (b.cs) b.cs.visible = false; if (b.pk) for (const k in b.pk) b.pk[k].o.visible = false; if (b.xm) for (const k in b.xm) b.xm[k].visible = false;
    if (b.h >= 7 && b.h <= 9 || b.h === 11) { renderItemShot(b, alpha); continue; }
    if (XK[b.h]) { XK[b.h].render(b, alpha); continue; }
    if (b.h === 13) { b.m.material = stunMat; b.m.geometry = stunGeo; b.m.quaternion.setFromUnitVectors(ZAX, v2.copy(b.vel).normalize()); b.m.scale.set(1, 1, Math.min(1, (b.t + alpha) * b.vel.length() / 1.6)); continue; }
    if (b.h === 6 || b.h === 0) { b.m.material = laserMat; b.m.geometry = laserGeo; b.m.quaternion.setFromUnitVectors(ZAX, v2.copy(b.vel).normalize()); b.m.scale.set(1, 1, Math.min(1, (b.t + alpha) * b.vel.length() / 2.4)); continue; }
    const fl = b.h > 0 && b.h !== 4; b.m.material = b.h === 2 ? energyMat : b.h === 3 ? noteMat : b.h === 4 ? cannonMat : b.h === 5 ? plasmaMat : b.h === 12 ? flameRedMat : fl ? flameMat : boltMat; b.m.geometry = b.h === 3 ? noteGeo : b.h === 12 ? flameBigGeo : fl ? flameGeo : boltGeo;
    if (b.h === 4) b.m.quaternion.setFromUnitVectors(ZAX, v2.copy(b.vel).normalize());
    if (b.h === 5) {
      if (!b.cs && (b.cs = cshotModel())) b.m.add(b.cs);
      if (b.cs) { b.m.material = HIDDEN; b.m.scale.setScalar(1); b.cs.visible = true; b.cs.scale.setScalar(CS_SCALE * (0.5 + 1.5 * (b.c || 0))); cshotPose(b.cs, b.t + alpha); }
      else { b.m.rotation.x += 0.4; b.m.scale.setScalar(0.5 + 1.6 * (b.c || 0)); }
      continue;
    }
    if (fl) { b.m.rotation.x += 0.4; b.m.rotation.y += 0.3; b.m.scale.setScalar(0.8 + 0.4 * Math.random()); } else b.m.scale.setScalar(1);
  }
}

const orbGeo = new THREE.IcosahedronGeometry(0.2, 1), orbMat = new THREE.MeshBasicMaterial({ color: 0x8dff6a, transparent: true, opacity: 0.88 });
const shot = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.visible = false; scene.add(m); return { m, pos: new THREE.Vector3(), prev: new THREE.Vector3(), vel: new THREE.Vector3(), life: 0 }; };
export function makeShots() {
  const s = { bolts: [], orbs: [], gear: [] }; for (let i = 0; i < 16; i++) s.bolts.push(shot(boltGeo, boltMat)); for (let i = 0; i < 4; i++) s.orbs.push(shot(orbGeo, orbMat));
  for (const k of GEAR_KINDS) s.gear.push(gearShot(k));
  return s;
}
let bolts, orbs, gear;
export let SHOTS;
export function bindShots(s) { SHOTS = s; bolts = s.bolts; orbs = s.orbs; gear = s.gear; }
export function fireOrb() {
  const o = orbs.find(o => o.life <= 0); if (!o) return;
  jointWorld('fistR', o.pos); o.prev.copy(o.pos);
  const a = FT.lock ? targetAng() : FT.yaw;
  o.vel.set(Math.sin(a) * 0.2, 0, Math.cos(a) * 0.2); o.life = 80; o.m.visible = true;
}
export function orbsTick() {
  for (const o of orbs) {
    if (o.life <= 0) continue;
    o.prev.copy(o.pos); o.pos.add(o.vel); o.m.rotation.y += 0.3; o.m.rotation.x += 0.2;
    if (--o.life <= 0 || groundAt(o.pos.x, o.pos.z, o.pos.y + 0.3, o.pos.y - 0.05)) { o.life = 0; o.m.visible = false; continue; }
    const hb = shotBox('nspecial'), hitT = targets().find(T => touches(T, o.pos, reach(hb, 0.6)));
    if (hitT) {
      const l = Math.hypot(o.vel.x, o.vel.z) || 1;
      if (hb) gearHit(hitT, o, shotHit(hb, [o.vel.x / l, o.vel.z / l]));
      else if (hitT.ft) queueHit(hitT, { dmg: 6, kb: 0.1, kg: 0, a: 60, hx: o.vel.x / l, hz: o.vel.z / l });
      else {
        DM.pct += 6; DM.flash = 6; DM.stun = 14; DM.grounded = false;
        DM.vel.set(o.vel.x / l * 0.05, 0.09, o.vel.z / l * 0.05);
      }
      o.life = 0; o.m.visible = false;
      sysFx('sys_hit_normal', o.pos, { s: 0.35 });
      sfx(SOUNDS_COMMON['punch hit light'], 0.5);
    }
  }
}
export function shotState() { return [...bolts, ...orbs, ...gear].map(b => ({ pos: b.pos.clone(), prev: b.prev.clone(), vel: b.vel.clone(), life: b.life, q: b.m.quaternion.clone(), t: b.t, d: b.d, h: b.h, st: b.st, c: b.c })); }
export function setShotState(st) {
  [...bolts, ...orbs, ...gear].forEach((b, i) => { const o = st[i]; b.pos.copy(o.pos); b.prev.copy(o.prev); b.vel.copy(o.vel); b.life = o.life; b.m.quaternion.copy(o.q); b.m.visible = o.life > 0; if (o.t != null) { b.t = o.t; b.d = o.d; b.h = o.h; b.st = o.st; b.c = o.c; } });
}
export function renderOrbs(alpha) { for (const o of orbs) if (o.life > 0) o.m.position.lerpVectors(o.prev, o.pos, alpha); }

const arrowGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.75, 4); arrowGeo.rotateX(Math.PI / 2);
const rangGeo = new THREE.TorusGeometry(0.2, 0.045, 4, 10, Math.PI * 1.2), bombGeo = new THREE.SphereGeometry(0.19, 10, 8);
const GEAR_KINDS = ['arrow', 'arrow', 'arrow', 'arrow', 'arrow', 'arrow', 'rang', 'bomb', 'bomb', 'cshot', 'missile', 'missile', 'sbomb', 'sbomb', 'sbomb'];
const cshotGeo = new THREE.SphereGeometry(0.22, 12, 10), missileGeo = new THREE.CylinderGeometry(0.06, 0.08, 0.5, 8), sbombGeo = new THREE.SphereGeometry(0.12, 10, 8);
missileGeo.rotateX(Math.PI / 2);
const GEAR_GEO = { arrow: arrowGeo, rang: rangGeo, bomb: bombGeo, cshot: cshotGeo, missile: missileGeo, sbomb: sbombGeo };
const GEAR_MAT = { arrow: new THREE.MeshBasicMaterial({ color: 0xd8c39a }), rang: new THREE.MeshLambertMaterial({ color: 0x9a6b3a }), bomb: new THREE.MeshLambertMaterial({ color: 0x23284a }),
  cshot: new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.9 }), missile: new THREE.MeshLambertMaterial({ color: 0xc8503a }), sbomb: new THREE.MeshBasicMaterial({ color: 0xffe0a0 }) };
function gearShot(k) {
  const m = new THREE.Group(), prim = new THREE.Mesh(GEAR_GEO[k], GEAR_MAT[k]);
  if (k === 'rang') prim.rotation.x = Math.PI / 2;
  m.add(prim); m.visible = false; scene.add(m);
  return { m, prim, pos: new THREE.Vector3(), prev: new THREE.Vector3(), vel: new THREE.Vector3(), life: 0, kind: k, t: 0, d: 0, h: 0, dress: null };
}
const TPL = {};
function dress(g) {
  let path = (CHARS[S.charId].gear || {})[g.kind] || null;
  const SK = (CHARS[S.charId].skins || [])[S.skin]; if (path && SK && SK.parts && SK.parts[path]) path = SK.parts[path];
  if (path && TPL[path] === undefined) { TPL[path] = null; loadGlb(path, gg => { TPL[path] = gg.scene; }, () => console.info(path + ' not loaded')); }
  const want = path && TPL[path] ? path : null;
  if (g.dress === want) return;
  if (g.model) { g.m.remove(g.model); g.model = null; }
  g.dress = want; g.prim.visible = !want;
  if (!want) return;
  if (g.kind === 'cshot') cshotLook(TPL[want]);
  g.model = cloneGear(TPL[want]); g.model.scale.setScalar(S.GLB.model ? S.GLB.model.scale.x : 0.11);
  if (g.kind === 'rang') g.model.rotation.z = Math.PI / 2;
  if (g.kind === 'bomb') fitBomb(g.model);
  g.m.add(g.model);
}
const _fb = new THREE.Box3(), _fv = new THREE.Vector3();
function fitBomb(o) {
  o.updateMatrixWorld(true); _fb.setFromObject(o); const r = Math.max(..._fb.getSize(_fv).toArray()) / 2; if (!(r > 0)) return;
  const k = bombR() / r; o.scale.multiplyScalar(k); _fb.getCenter(_fv).multiplyScalar(k); o.position.sub(_fv);
}
function cloneGear(t) { const c = SkeletonUtils.clone(t); c.traverse(o => { if (o.isMesh) o.frustumCulled = false; }); return c; }
function cshotLook(t) {
  if (t.userData.look) return; t.userData.look = 1;
  t.traverse(o => {
    if (!o.isMesh) return;
    const shell = o.material.name !== 'dobj_2', map = o.material.map;
    if (map) { map.wrapS = map.wrapT = THREE.MirroredRepeatWrapping; map.repeat.set(2, 2); map.offset.set(0, -1); map.needsUpdate = true; }
    o.material = new THREE.MeshBasicMaterial({ map, skinning: !!o.isSkinnedMesh, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      opacity: shell ? 0.5 : 1, blending: shell ? THREE.AdditiveBlending : THREE.NormalBlending, name: o.material.name });
    o.renderOrder = shell ? 2 : 1;
  });
}
const _cq = new THREE.Quaternion(), _ce = new THREE.Euler(0, 0, 0, 'ZYX');
export function cshotPose(model, t) {
  const f = Math.floor(t) % (CSHOT_ANIM.end | 0);
  for (const [j, tr] of Object.entries(CSHOT_ANIM.tracks)) {
    const o = model.userData['j' + j] || (model.userData['j' + j] = model.getObjectByName('joint_0' + j)); if (!o) continue;
    const v = k => tr[k] ? tr[k][Math.min(f, tr[k].length - 1)] : null;
    if (tr[8]) o.scale.set(v(8), v(9), v(10));
    if (j === '7') {
      o.parent.updateMatrixWorld(true); o.parent.getWorldQuaternion(_cq).invert();
      o.quaternion.copy(_cq).multiply(camera.quaternion).multiply(_cq.setFromEuler(_ce.set(0, 0, v(3) || 0)));
    } else o.quaternion.setFromEuler(_ce.set(v(1) || 0, v(2) || 0, v(3) || 0));
  }
}
export function cshotModel() {
  const path = (CHARS.samus && CHARS.samus.gear || {}).cshot; if (!path) return null;
  if (TPL[path] === undefined) { TPL[path] = null; loadGlb(path, gg => { TPL[path] = gg.scene; }, () => console.info(path + ' not loaded')); }
  if (!TPL[path]) return null;
  cshotLook(TPL[path]); return cloneGear(TPL[path]);
}
const hand = () => CHARS[S.charId].shotHand || 'fistR';
export function gearPreload(id) {
  for (const path of Object.values((CHARS[id] || {}).gear || {})) if (TPL[path] === undefined) { TPL[path] = null; loadGlb(path, gg => { TPL[path] = gg.scene; }, () => console.info(path + ' not loaded')); }
}
export function gearModel(k) { const g = { kind: k, m: new THREE.Group(), prim: {}, dress: null }; dress(g); return g.model || null; }
const itemHand = () => CHARS[S.charId].itemHand || hand();
bindShots(makeShots());
const aimAng = () => FT.lock ? targetAng() : FT.yaw;
const freeGear = k => gear.find(g => g.kind === k && g.life <= 0);
const hasGround = h => h != null;
export function gearHit(T, g, hb) {
  const hs = S.hitstop, ch = FT.charge, mv = FT.move; FT.charge = 0;
  if (FT.state !== 'attack' && FT.state !== 'aerial') FT.move = null;
  hitDummy(Object.assign({ wdsk: 0, sd: 0, g: 90, snd: 'punch', proj: true }, hb), g.pos, T);
  FT.charge = ch; FT.move = mv; FT.hit.delete((hb.g ?? 90) + (T.k || 0) * 100); if (T.ft) S.hitstop = hs;
}
const flameMat = new THREE.MeshBasicMaterial({ color: 0x7dff4a, transparent: true, opacity: 0.9 });
const flameGeo = new THREE.IcosahedronGeometry(0.16, 1);
export const flameRedMat = new THREE.MeshBasicMaterial({ color: 0xff3a1e, transparent: true, opacity: 0.9 });
const flameBigGeo = new THREE.IcosahedronGeometry(0.22, 1);
const HOME_TURN = 0.022, HOME_CONE = 0.3, _hv = new THREE.Vector3(), _ht = new THREE.Vector3();
function flameHoming(b, turn = HOME_TURN, cone = HOME_CONE) {
  const sp = b.vel.length(); if (sp < 1e-4) return;
  _hv.copy(b.vel).divideScalar(sp);
  let best = null, ba = cone;
  for (const T of targets()) {
    const h = T.charId && CHARS[T.charId] ? CHARS[T.charId].height || 1.72 : 1.72;
    _ht.set(T.pos.x - b.pos.x, T.pos.y + h * 0.55 - b.pos.y, T.pos.z - b.pos.z);
    const d = _ht.length(); if (d < 0.3 || d > 25) continue;
    const a = Math.acos(Math.max(-1, Math.min(1, _ht.dot(_hv) / d)));
    if (a < ba) { ba = a; best = _ht.clone().divideScalar(d); }
  }
  if (!best) return;
  const t = Math.min(1, turn / Math.max(ba, 1e-4));
  _hv.lerp(best, t).normalize(); b.vel.copy(_hv).multiplyScalar(sp);
}
const NOTE_TURN = 0.035, noteMat = new THREE.MeshBasicMaterial({ color: 0xff8fc8, transparent: true, opacity: 0.92 }), noteGeo = new THREE.OctahedronGeometry(0.15, 0);
const HIDDEN = new THREE.MeshBasicMaterial({ visible: false }), CS_SCALE = 0.115;
const cannonMat = new THREE.MeshBasicMaterial({ color: 0xffc85a }), plasmaMat = new THREE.MeshBasicMaterial({ color: 0x9dff7a, transparent: true, opacity: 0.9 });
export function fireShot(from, dir, sp, life, dmg, kind = 1, stun = 0, c = 0) {
  const b = bolts.find(b => b.life <= 0); if (!b) return;
  b.pos.copy(from); b.prev.copy(from); b.vel.copy(dir).normalize().multiplyScalar(sp); b.life = life; b.d = dmg; b.h = kind; b.t = 0; b.st = stun; b.c = c; b.tok = FT.t; b.m.visible = true;
}
const laserGeo = new THREE.CylinderGeometry(0.075, 0.075, 2.4, 6); laserGeo.rotateX(Math.PI / 2); laserGeo.translate(0, 0, -1.0);
const laserMat = new THREE.MeshBasicMaterial({ color: 0xff3a2a, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending });
const stunGeo = new THREE.CylinderGeometry(0.13, 0.13, 1.6, 8); stunGeo.rotateX(Math.PI / 2); stunGeo.translate(0, 0, -0.7);
const stunMat = new THREE.MeshBasicMaterial({ color: 0x7fd8ff, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending });
const coconutMat = new THREE.MeshLambertMaterial({ color: 0x6b4423 }), coconutGeo = new THREE.SphereGeometry(0.3, 12, 10);
const energyMat = new THREE.MeshBasicMaterial({ color: 0x8ff6ff, transparent: true, opacity: 0.95 });
export function fireArrow(c) {
  const g = freeGear('arrow'); if (!g) return;
  dress(g); jointWorld(hand(), g.pos); g.prev.copy(g.pos);
  const a = aimAng(), sp = S.arena ? 2.6 + 0.8 * c : 0.5 + 0.6 * c;
  g.vel.set(Math.sin(a) * sp, 0.02, Math.cos(a) * sp);
  if (S.arena && arenaAimDir(g.pos, v1)) { const d = v1.length() || 1; g.vel.copy(v1).multiplyScalar(sp / d); g.vel.y += 0.003 * d / sp; }
  g.life = S.arena ? 40 : 70; g.t = 0; g.d = Math.round(S.arena ? 6 + 8 * c : 4 + 8 * c); g.h = 0; g.m.visible = true; g.nm = 0;
  if (S.arena) sfxAt('aBowShoot', g.pos, 0.55);
}
export function throwRang() {
  const g = freeGear('rang'); if (!g) return;
  dress(g); jointWorld(itemHand(), g.pos); g.prev.copy(g.pos);
  const a = aimAng(); g.vel.set(Math.sin(a), 0, Math.cos(a)); g.life = 160; g.t = 0; g.d = 0; g.h = 0; g.m.visible = true;
}
export const BOMB_FUSE = 240;
const BOMB_REACH = 1.35, BOMB_SPEED = 1.4, BOMB_DMG = 1.5, BOMB_TURN = 0.006, BOMB_CONE = 0.35;
const bombR = () => { const hb = shotBox('dspecial', 1); return hb ? hb.size * (S.GLB.model ? S.GLB.model.scale.x : 0.11) : 0.3; };
const bombHit = (hb, dir) => shotHit(hb, dir, Math.round(hb.dmg * BOMB_DMG));
function bombHoming(g) {
  const sp = Math.hypot(g.vel.x, g.vel.z); if (sp < 0.05) return;
  const a = Math.atan2(g.vel.x, g.vel.z); let bd = BOMB_CONE, found = false;
  for (const T of targets()) {
    const dx = T.pos.x - g.pos.x, dz = T.pos.z - g.pos.z, d = Math.hypot(dx, dz); if (d < 0.5 || d > 20) continue;
    let da = Math.atan2(dx, dz) - a; da = Math.atan2(Math.sin(da), Math.cos(da));
    if (Math.abs(da) < Math.abs(bd)) { bd = da; found = true; }
  }
  if (!found) return;
  const na = a + Math.max(-BOMB_TURN, Math.min(BOMB_TURN, bd)); g.vel.x = Math.sin(na) * sp; g.vel.z = Math.cos(na) * sp;
}
export function pullBomb() { if (!(FT.bomb > 0) && freeGear('bomb')) FT.bomb = BOMB_FUSE; }
export function throwBomb(dir, hard) {
  const g = freeGear('bomb'), fuse = FT.bomb; FT.bomb = 0; if (!g || !(fuse > 0)) return;
  dress(g); jointWorld(itemHand(), g.pos); g.prev.copy(g.pos);
  const a = FT.yaw, s = Math.sin(a), c = Math.cos(a), k = (hard ? 1.3 : 1) * BOMB_SPEED;
  if (dir === 'up') g.vel.set(s * 0.02 + FT.vel.x * 0.5, 0.28 * k, c * 0.02 + FT.vel.z * 0.5);
  else if (dir === 'down') g.vel.set(FT.vel.x * 0.5, FT.grounded ? 0 : -0.3 * k, FT.vel.z * 0.5);
  else g.vel.set(s * 0.3 * k + FT.vel.x * 0.5, 0.1, c * 0.3 * k + FT.vel.z * 0.5);
  g.prim.scale.setScalar(bombR() / 0.19);
  g.life = fuse; g.t = 0; g.h = 0; g.hm = dir !== 'down'; g.m.visible = true;
}
function dropBomb() { const d = FT.vel.clone(); FT.vel.set(0, 0, 0); throwBomb('down', false); FT.vel.copy(d); }
function heldBombTick() {
  if (!(FT.bomb > 0)) return;
  if (FT.state === 'hitstun' || FT.state === 'grabbed' || FT.dead) { dropBomb(); return; }
  if (--FT.bomb <= 0) { const g = freeGear('bomb'); if (g) { dress(g); jointWorld(itemHand(), g.pos); boom(g); } }
}
function boom(g) {
  g.life = 0; g.m.visible = false; spawnExplosion(g.pos, 1.1);
  const hb = shotBox('dspecial', 2);
  for (const T of targets()) if (touches(T, g.pos, reach(hb, 1.4))) {
    const dx = T.pos.x - g.pos.x, dz = T.pos.z - g.pos.z, l = Math.hypot(dx, dz) || 1;
    gearHit(T, g, hb ? bombHit(hb, [dx / l, dz / l]) : { dmg: 12, a: 75, bkb: 40, kbg: 60, el: 'fire', dir: [dx / l, dz / l] });
  }
}
export function gearTick() {
  try { gearRun(); } finally { setHow(null); }
}
function gearRun() {
  heldBombTick();
  const ht = CHARS[S.charId].heldTick; if (ht) ht();
  for (const g of gear) {
    if (g.life <= 0) continue;
    setHow(g.kind === 'cshot' ? (g.d >= 7 ? 'chargeFull' : 'charge') : g.kind);
    g.prev.copy(g.pos); g.t++;
    if (SS_KINDS.has(g.kind)) { ssTick(g); continue; }
    if (g.kind === 'arrow') {
      g.vel.y -= 0.006; g.pos.add(g.vel);
      g.m.quaternion.setFromUnitVectors(ZAX, v2.copy(g.vel).normalize());
      if (S.arena && !g.nm && LOCAL && LOCAL.ft !== FT && g.t > 3 && LOCAL.pos.distanceTo(v3.set(g.pos.x, g.pos.y - 1, g.pos.z)) < 1.8) { g.nm = 1; sfxAt('aArrowNear', g.pos, 0.6); }
      if (S.arena) {
        const hb = shotBox('nspecialEnd'), r = reach(hb, 0.4) * 2 + 0.25, ts = targets(), n = Math.max(4, Math.ceil(g.vel.length() / 0.4));
        let T = null, blocked = false;
        for (let k = 1; k <= n && !T && !blocked; k++) {
          v3.lerpVectors(g.prev, g.pos, k / n); T = ts.find(T => touches(T, v3, r));
          if (!T && npcPoint(v3, 0.3, g.vel)) blocked = true;
          if (!T && (hitsWall(v3) || hasGround(groundAt(v3.x, v3.z, v3.y + 0.4, v3.y - 0.05)))) blocked = true;
        }
        if (T) {
          g.pos.copy(v3); sfxAt('aArrowFlesh', g.pos, 0.6);
          const l = Math.hypot(g.vel.x, g.vel.z) || 1, dir = [g.vel.x / l, g.vel.z / l];
          if (T.ft) gunHit(T, hb ? hb.dmg + g.d - 1 : g.d, g.vel, g.prev, g.t * g.vel.length()); else gearHit(T, g, hb ? shotHit(hb, dir, hb.dmg + g.d - 1) : { dmg: g.d, a: 361, bkb: 10, kbg: 50, el: 'normal', dir });
          g.life = 0; g.m.visible = false; continue;
        }
        if (blocked) { g.pos.copy(v3); sfxAt('aArrowWall', g.pos, 0.5); g.life = 0; g.m.visible = false; continue; }
        if (--g.life <= 0) { g.m.visible = false; }
        continue;
      }
      if (--g.life <= 0 || hasGround(groundAt(g.pos.x, g.pos.z, g.pos.y + 0.4, g.pos.y - 0.05)) || S.arena && hitsWall(g.pos)) {
        if (S.arena && g.life > 0) sfxAt('aArrowWall', g.pos, 0.5); g.life = 0; g.m.visible = false; continue; }
      let T = null; const ts = targets(), hb = shotBox('nspecialEnd'), r = reach(hb, 0.4) + (S.arena ? 0.25 : 0);
      for (let k = 1; k <= 4 && !T; k++) { v3.lerpVectors(g.prev, g.pos, k / 4); T = ts.find(T => touches(T, v3, r)); }
      if (T && S.arena) sfxAt('aArrowFlesh', g.pos, 0.6);
      if (T) { const l = Math.hypot(g.vel.x, g.vel.z) || 1, dir = [g.vel.x / l, g.vel.z / l]; gearHit(T, g, hb ? shotHit(hb, dir, hb.dmg + g.d - 1) : { dmg: g.d, a: 361, bkb: 10, kbg: 50, el: 'normal', dir }); g.life = 0; g.m.visible = false; }
    } else if (g.kind === 'rang') {
      if (!g.d) { const sp = Math.max(0, 0.42 - 0.012 * g.t), l = Math.hypot(g.vel.x, g.vel.z) || 1; g.vel.x *= sp / l; g.vel.z *= sp / l; if (sp <= 0.02) g.d = 1; }
      else { jointWorld(itemHand(), v3); v3.sub(g.pos); const l = v3.length(); if (l < 0.7) { g.life = 0; g.m.visible = false; const c = CHARS[S.charId].onRangCatch; if (c) c(); continue; } g.vel.copy(v3).multiplyScalar(Math.min(0.36, 0.08 + g.t * 0.004) / l); }
      g.pos.add(g.vel); g.m.rotation.y += 0.5;
      if (--g.life <= 0) { g.life = 0; g.m.visible = false; continue; }
      const bit = g.d ? 2 : 1; if (g.h & bit) continue;
      const early = !g.d && g.t < 18, hb = shotBox('sspecialN', g.d ? 2 : early ? 0 : 1);
      const T = targets().find(T => touches(T, g.pos, reach(hb, 0.45)));
      if (T) {
        const l = Math.hypot(g.vel.x, g.vel.z) || 1, dir = [g.vel.x / l, g.vel.z / l];
        gearHit(T, g, hb ? shotHit(hb, dir) : { dmg: g.d ? 5 : early ? 10 : 7, a: 361, bkb: g.d ? 5 : 20, kbg: g.d ? 40 : 60, el: 'normal', dir });
        g.h |= bit; g.d = 1;
      }
    } else {
      if (g.hm) bombHoming(g);
      g.vel.y -= 0.012; g.pos.add(g.vel);
      const R = bombR(), gy = groundAt(g.pos.x, g.pos.z, g.pos.y + 0.3 + R, g.pos.y - 0.3);
      if (hasGround(gy) && g.vel.y < 0 && g.pos.y < gy.y + R) { g.hm = false; g.pos.y = gy.y + R; g.vel.y = g.vel.y < -0.06 ? -g.vel.y * 0.35 : 0; g.vel.x *= 0.85; g.vel.z *= 0.85; }
      g.m.rotation.x += g.vel.z * 2; g.m.rotation.z -= g.vel.x * 2;
      if (g.pos.y < -25) { g.life = 0; g.m.visible = false; continue; }
      const hb = shotBox('dspecial', 1), T = g.t > 6 ? targets().find(T => touches(T, g.pos, hb ? R * BOMB_REACH + 0.42 : 0.55)) : null;
      if (T && hb) { const l = Math.hypot(g.vel.x, g.vel.z) || 1; gearHit(T, g, bombHit(hb, [g.vel.x / l, g.vel.z / l])); }
      if (--g.life <= 0 || T) boom(g);
    }
  }
}
const trailGeo = new THREE.CylinderGeometry(0.035, 0.0, 1, 6, 1, true); trailGeo.rotateX(-Math.PI / 2); trailGeo.translate(0, 0, -0.5);
const trailMat = new THREE.MeshBasicMaterial({ color: 0xfff1c4, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending });
export function renderGear(alpha) {
  for (const g of gear) {
    if (g.life <= 0) continue;
    g.m.position.lerpVectors(g.prev, g.pos, alpha);
    if (g.kind === 'cshot' && g.model) cshotPose(g.model, g.t + alpha);
    if (g.kind !== 'arrow') continue;
    if (!g.trail) { g.trail = new THREE.Mesh(trailGeo, trailMat); g.trail.frustumCulled = false; g.m.add(g.trail); }
    const sp = g.vel.length(), len = Math.min(g.t * sp, S.arena ? 5 : 1.4, sp * 2.2);
    g.trail.scale.set(1, 1, Math.max(0.05, len)); g.trail.visible = len > 0.1;
  }
}

export const XK = new Proxy({}, { set(o, k, v) { if (o[k]) console.error('projectile kind ' + k + ' is taken'); o[k] = v; return true; } });
export const freeBolt = () => bolts.find(b => b.life <= 0) || null;
export function boltModel(b, path, look) {
  if (TPL[path] === undefined) { TPL[path] = null; loadGlb(path, gg => { TPL[path] = gg.scene; }, () => console.info(path + ' not loaded')); }
  if (!TPL[path]) return null;
  const X = b.xm || (b.xm = {});
  if (!X[path]) { const o = cloneGear(TPL[path]); if (look) look(o); b.m.add(o); X[path] = o; }
  b.m.material = HIDDEN; return X[path];
}
export const itemPreload = path => { if (TPL[path] === undefined) { TPL[path] = null; loadGlb(path, gg => { TPL[path] = gg.scene; }, () => console.info(path + ' not loaded')); } };
export { hitsWall, cloneGear };
export const MUm = 0.115, SS_KINDS = new Set(['cshot', 'missile', 'sbomb']);
const SS_HIT = {
  cshot: [[3, 42, 14, 300], [5, 46, 16, 400], [8, 50, 20, 500], [11, 54, 24, 600], [14, 58, 28, 700], [18, 62, 32, 800], [21, 66, 36, 900], [25, 72, 50, 1200]].map(([dmg, kbg, bkb, sz]) => ({ dmg, a: 361, kbg, bkb, el: 'electric', size: sz / 255 })),
  missile: { dmg: 5, a: 0, kbg: 20, bkb: 24, el: 'fire', size: 500 / 255 }, smissile: { dmg: 12, a: 361, kbg: 100, bkb: 30, el: 'fire', size: 600 / 255 },
  sbomb: { dmg: 4, a: 361, kbg: 45, bkb: 10, el: 'fire', size: 500 / 255 }, sblast: { dmg: 4, a: 361, kbg: 45, bkb: 10, el: 'fire', size: 1536 / 255 },
};
export const ssReach = h => h.size * MUm + 0.42;
export const ssHit = (h, dir) => ({ dmg: h.dmg, a: h.a, bkb: h.bkb, kbg: h.kbg, wdsk: 0, el: h.el, dir });
export const ssDir = v => { const l = Math.hypot(v.x, v.z) || 1; return [v.x / l, v.z / l]; };
const ssGone = g => { g.life = 0; g.m.visible = false; };
function ssAim(from, out) {
  if (S.arena && arenaAimDir(from, out)) return out.normalize();
  if (FT.lock) { const L = lockTarget(); return out.set(L.pos.x, L.pos.y + 0.8, L.pos.z).sub(from).normalize(); }
  return out.set(fwdX(), 0, fwdZ());
}
export function fireChargeShot(lvl) {
  const g = freeGear('cshot'); if (!g) return false;
  dress(g); jointWorld(hand(), g.pos); g.prev.copy(g.pos);
  g.vel.copy(ssAim(g.pos, v1)).multiplyScalar((1.5 + 1.5 * lvl / 7) * MUm);
  g.life = 70; g.t = 0; g.d = lvl; g.h = 0; g.m.visible = true; g.m.scale.setScalar(0.5 + 1.5 * lvl / 7);
  return true;
}
const MISSILE_K = 2.2;
export function fireMissile(sup) {
  const g = freeGear('missile'); if (!g) return false;
  dress(g); jointWorld(hand(), g.pos); g.prev.copy(g.pos);
  g.vel.copy(ssAim(g.pos, v1)).multiplyScalar((sup ? 0.9 : 2.0) * MUm);
  g.life = sup ? 75 : 110; g.t = 0; g.d = sup ? 1 : 0; g.h = 0; g.m.visible = true; g.m.scale.setScalar(MISSILE_K);
  g.m.quaternion.setFromUnitVectors(ZAX, v2.copy(g.vel).normalize());
  efItemKill(g.m); efItem(0x485, g.m, grandchild(g.m));
  return true;
}
export function dropSamusBomb() {
  const g = freeGear('sbomb'); if (!g) return false;
  dress(g);
  g.pos.set(FT.pos.x, FT.pos.y + 2 * MUm + 0.25, FT.pos.z); g.prev.copy(g.pos); g.vel.set(0, 0, 0);
  g.life = 72; g.t = 0; g.d = 0; g.h = 0; g.m.visible = true;
  return true;
}
function ssHome(g) {
  const sp = g.vel.length(); _hv.copy(g.vel).divideScalar(sp);
  let best = null, bd = 1e9;
  for (const T of targets()) {
    const h = T.charId && CHARS[T.charId] ? CHARS[T.charId].height || 1.72 : 1.72;
    _ht.set(T.pos.x - g.pos.x, T.pos.y + h * 0.5 - g.pos.y, T.pos.z - g.pos.z);
    const d = _ht.length(); if (d < 0.2 || d > 40 || _ht.dot(_hv) < d * 0.34) continue;
    if (d < bd) { bd = d; best = _ht.clone().divideScalar(d); }
  }
  if (!best) return;
  const a = Math.acos(Math.max(-1, Math.min(1, best.dot(_hv))));
  _hv.lerp(best, Math.min(1, 0.042 / Math.max(a, 1e-4))).normalize(); g.vel.copy(_hv).multiplyScalar(sp);
}
function ssBlast(g) {
  ssGone(g); spawnExplosion(g.pos, 0.8);
  const h = SS_HIT.sblast, r = ssReach(h);
  for (const T of targets()) if (touches(T, g.pos, r)) { const dx = T.pos.x - g.pos.x, dz = T.pos.z - g.pos.z, l = Math.hypot(dx, dz) || 1; gearHit(T, g, ssHit(h, [dx / l, dz / l])); }
  const own = CHARS[S.charId].onBombJump;
  if (own && FT.pos.distanceTo(v3.set(g.pos.x, g.pos.y - 0.4, g.pos.z)) < r) own();
}
function ssTick(g) {
  if (g.kind === 'sbomb') {
    const h = SS_HIT.sbomb, T = g.t > 4 ? targets().find(T => touches(T, g.pos, ssReach(h))) : null;
    if (T) gearHit(T, g, ssHit(h, ssDir(v3.subVectors(T.pos, g.pos))));
    if (--g.life <= 0 || T) ssBlast(g); else if (g.t % 8 < 4) g.m.scale.setScalar(1.25); else g.m.scale.setScalar(1);
    return;
  }
  if (g.kind === 'missile') {
    if (g.d && g.t === 11) { efItemKill(g.m); efItem(0x484, g.m, grandchild(g.m)); }
    if (g.d) { if (g.t > 10) { const sp = Math.min(3.2 * MUm, g.vel.length() + 0.09 * MUm); g.vel.setLength(sp); } }
    else if (g.t <= 60) ssHome(g);
    g.m.quaternion.setFromUnitVectors(ZAX, v2.copy(g.vel).normalize());
  }
  const n = Math.max(1, Math.ceil(g.vel.length() / 0.3)), ts = targets();
  const h = g.kind === 'cshot' ? SS_HIT.cshot[g.d] : g.d ? SS_HIT.smissile : SS_HIT.missile, r = ssReach(h) * (g.kind === 'missile' ? MISSILE_K : 1) + (S.arena ? 0.25 : 0);
  g.pos.add(g.vel);
  let T = null, wall = false;
  for (let k = 1; k <= n && !T && !wall; k++) {
    v3.lerpVectors(g.prev, g.pos, k / n); T = ts.find(T => touches(T, v3, r));
    if (!T && (hasGround(groundAt(v3.x, v3.z, v3.y + 0.3, v3.y - 0.05)) || S.arena && (hitsWall(v3) || npcPoint(v3, 0.3, g.vel)))) wall = true;
  }
  if (T) { g.pos.copy(v3); gearHit(T, g, ssHit(h, ssDir(g.vel))); }
  if (T || wall || --g.life <= 0) {
    if (g.kind === 'missile') spawnExplosion(g.pos, 0.5 + 0.2 * (g.d || 0));
    ssGone(g);
  }
}

const IT_HIT = {
  7: a => ({ dmg: 3, a, bkb: 24, kbg: 34, el: 'slash', size: 500 / 255 }),
  8: g => g ? { dmg: 7, a: 361, bkb: 10, kbg: 20, el: 'electric', size: 2.7 * 1024 / 255 } : { dmg: 6, a: 361, bkb: 10, kbg: 20, el: 'electric', size: 2.7 * 1024 / 255 },
  9: () => ({ dmg: 10, a: 70, bkb: 100, kbg: 50, el: 'electric', size: 1.5 * 1800 / 255 }),
  11: () => ({ dmg: 6, a: 361, bkb: 5, kbg: 25, el: 'fire', size: 600 / 255 }),
};
const FB = { sp: 1.5, ang: -0.174533, life: 75, g: 0.036, tv: 1.65, bounce: 0.85, min: 0.9 };
export function fireItemShot(kind, from, dir, d = 0) {
  const b = bolts.find(b => b.life <= 0); if (!b) return null;
  const sp = kind === 7 ? 4 : kind === 8 ? 1.5 : kind === 11 ? FB.sp : 5;
  if (kind === 9) {
    const top = from.y; v3.set(FT.pos.x, FT.pos.y + 1, FT.pos.z);
    while (v3.y < top && !hitsWall(v3) && !hasGround(groundAt(v3.x, v3.z, v3.y + 0.35, v3.y + 0.05))) v3.y += 0.3;
    from = v3.y < top ? v3.setY(v3.y - 0.4).clone() : from;
  }
  b.pos.copy(from); b.prev.copy(from); b.vel.copy(dir).normalize().multiplyScalar(sp * MUm);
  if (kind === 11) { const h = Math.hypot(b.vel.x, b.vel.z) || 1, c = Math.cos(FB.ang) * sp * MUm; b.vel.set(b.vel.x / h * c, Math.sin(FB.ang) * sp * MUm, b.vel.z / h * c); }
  b.life = kind === 7 ? 30 : kind === 8 ? 100 : kind === 11 ? FB.life : 40; b.h = kind; b.d = d; b.t = 0; b.m.visible = true;
  return b;
}
function itemShotTick(b) {
  b.prev.copy(b.pos); b.t++;
  if (b.h === 8) {
    const g = groundAt(b.pos.x, b.pos.z, b.pos.y + 0.4, b.pos.y - 0.5);
    if (g && b.vel.y <= 0) { b.d = 1; b.pos.y = g.y + 0.22; const h = Math.hypot(b.vel.x, b.vel.z) || 1, sp = 1.5 * MUm; b.vel.set(b.vel.x / h * sp, 0, b.vel.z / h * sp); }
    else if (b.d) { b.d = 0; }
    if (!b.d) b.vel.y -= 0.12 * MUm;
  }
  if (b.h === 11) {
    b.vel.y = Math.max(b.vel.y - FB.g * MUm, -FB.tv * MUm);
    v3.copy(b.pos).add(b.vel);
    const g = groundAt(v3.x, v3.z, b.pos.y + 0.1, v3.y - 0.05);
    let hit = false;
    if (g && b.vel.y < 0 && v3.y <= g.y + 0.12) { b.vel.y = -b.vel.y; b.pos.y = g.y + 0.12; hit = true; }
    else if (S.arena && hitsWall(v3)) { b.vel.x = -b.vel.x; b.vel.z = -b.vel.z; hit = true; }
    if (hit) { b.vel.multiplyScalar(FB.bounce); if (b.vel.length() < FB.min * MUm) { b.life = 0; b.m.visible = false; sysFx('sys_erace_smoke', b.pos, { s: 0.3 }); return; } }
  }
  b.pos.add(b.vel);
  if (--b.life <= 0) { b.m.visible = false; return; }
  if (b.h === 9) {
    const dx = Math.hypot(b.pos.x - FT.pos.x, b.pos.z - FT.pos.z), dy = b.pos.y - FT.pos.y;
    if (dx < 6.66 * MUm && dy < 10 * MUm && dy > -1) { b.life = 0; b.m.visible = false; FT.pkStruck = 1; return; }
  }
  const h = IT_HIT[b.h](b.h === 8 ? b.d : b.d), r = ssReach(h) + (S.arena ? 0.25 : 0), n = Math.max(1, Math.ceil(b.vel.length() / 0.3));
  let T = null, wall = false;
  for (let k = 1; k <= n && !T && !wall; k++) {
    v3.lerpVectors(b.prev, b.pos, k / n); T = targets().find(T => touches(T, v3, r));
    if (!T && (b.h !== 8 && b.h !== 11 && hasGround(groundAt(v3.x, v3.z, v3.y + 0.2, v3.y - 0.05)) || S.arena && (hitsWall(v3) || npcPoint(v3, 0.3, b.vel)))) wall = true;
  }
  if (T) { b.pos.copy(v3); gearHit(T, b, ssHit(h, ssDir(b.vel))); if (b.h === 9) FT.pkBoltHit = 1; }
  if (T || wall) { b.life = 0; b.m.visible = false; }
  if (wall && !T && b.h === 9 && !FT.pkStruck) requestQuake(1);
}
const needleGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.45, 4); needleGeo.rotateX(Math.PI / 2);
const needleMat = new THREE.MeshBasicMaterial({ color: 0xe8f0ff });
const joltGeo = new THREE.IcosahedronGeometry(0.2, 1), joltMat = new THREE.MeshBasicMaterial({ color: 0xfff15a, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
const fireMat = new THREE.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
const thunderGeo = new THREE.CylinderGeometry(0.12, 0.2, 4, 6, 1, true); thunderGeo.translate(0, 2, 0);
const thunderMat = new THREE.MeshBasicMaterial({ color: 0xfff6a0, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
const PK_FX = { 8: 'jolt', 9: 'thunder' };
function pkLook(o, k) {
  o.traverse(m => {
    if (!m.isMesh) return; m.frustumCulled = false;
    const add = k === 'jolt' && m.material.name !== 'dobj_5', a = k === 'thunder' ? 0.9 : 1;
    m.material = new THREE.MeshBasicMaterial({ map: m.material.map, skinning: !!m.isSkinnedMesh, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      opacity: a, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, name: m.material.name });
  });
}
function pkFx(b, alpha) {
  const k = PK_FX[b.h], path = k && ((CHARS.pikachu || {}).gear || {})[k]; if (!path) return false;
  if (TPL[path] === undefined) { TPL[path] = null; loadGlb(path, gg => { TPL[path] = gg.scene; }, () => console.info(path + ' not loaded')); }
  if (!TPL[path]) return false;
  const P = b.pk || (b.pk = {});
  if (!P[k]) { const o = cloneGear(TPL[path]); pkLook(o, k); o.scale.setScalar(CS_SCALE * (k === 'jolt' ? 0.75 : 1)); b.m.add(o); P[k] = { o, joints: {}, anim: { data: JOLT_ANIM } }; }
  const x = P[k]; x.o.visible = true; b.m.material = HIDDEN; b.m.scale.setScalar(1);
  if (k === 'jolt') {
    b.m.rotation.set(0, Math.atan2(b.vel.x, b.vel.z), 0);
    const f = Math.floor(b.t + alpha) % (JOLT_ANIM.states[0].end | 0); poseArticle(x, [0, f]);
    for (const j in JOLT_ANIM.states[0].joints) { const v = JOLT_ANIM.states[0].joints[j][12]; if (v != null && !(typeof v === 'number' ? v : v[f]) && x.joints[j]) x.joints[j].scale.setScalar(1e-4); }
  } else {
    b.m.rotation.set(0, Math.atan2(camera.position.x - b.m.position.x, camera.position.z - b.m.position.z), 0);
    x.o.position.set(0, 40 * CS_SCALE, 0);
  }
  return true;
}
function renderItemShot(b, alpha = 0) {
  if (pkFx(b, alpha)) return;
  if (b.h === 7) { b.m.material = needleMat; b.m.geometry = needleGeo; b.m.quaternion.setFromUnitVectors(ZAX, v2.copy(b.vel).normalize()); b.m.scale.setScalar(1); }
  else if (b.h === 11) { b.m.material = fireMat; b.m.geometry = joltGeo; b.m.rotation.set(Math.random() * 6, Math.random() * 6, 0); b.m.scale.setScalar(0.7 + 0.3 * Math.random()); }
  else if (b.h === 8) { b.m.material = joltMat; b.m.geometry = joltGeo; b.m.rotation.set(Math.random() * 6, Math.random() * 6, 0); b.m.scale.setScalar(0.8 + 0.4 * Math.random()); }
  else { b.m.material = thunderMat; b.m.geometry = thunderGeo; b.m.rotation.set(0, Math.random() * 6, 0); b.m.scale.set(1 + 0.3 * Math.random(), 1, 1 + 0.3 * Math.random()); }
}
