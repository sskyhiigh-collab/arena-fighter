import * as THREE from 'three';
import { SkeletonUtils } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { scene } from '../core/renderer.js';
import { srnd, wrap } from '../core/util.js';
import { sfxAt } from '../core/audio.js';
import { isQuiet } from '../core/particles.js';
import { loadGlb, brighten } from '../fighter/rig.js';
import { FT } from '../fighter/state.js';
import { S } from '../state.js';
import { meleeHitlag } from '../fighter/melee.js';
import { ACTIVE, FIGHTERS, LOCAL, withFighter } from '../fighter/context.js';
import { CHARS } from '../fighter/registry.js';
import { groundAt, sphereVsWorld } from '../world/collision.js';
import { navFor, navPath, walkLine, NAV_T } from './nav.js';
import { ARENA } from './map.js';
import { arenaDamage } from './arena.js';
import { sysFx } from '../fighter/ultfx.js';

export const K = 0.115;
const R = 0.42, TALL = 1.75;
const GRAV = 0.016, FALL = 0.6;
export const SPEED = [2 / 60, 5.2 / 60, 7.6 / 60, 9.2 / 60];
const REACH = 1.5, WIN_REACH = 2.3;
export const SLOW_T = 45, SLOW_K = 0.5;
export const BODY = 0.42;
const DMG_MUL = 2.5;
const ATK = { Punch: { w: [0.36, 0.5], r: 1.55, dmg: 22, snd: ['pPunch', 48] }, Kick: { w: [0.34, 0.5], r: 1.7, dmg: 24, snd: ['pKick', 96] },
  Rush: { w: [0.25, 0.6], r: 1.5, dmg: 26, lunge: 0.16, snd: ['pRush', 48] },
  SwordAttackN: { w: [0.25, 0.45], r: 2.4, dmg: 30, snd: ['pSwordS', 88] }, SwordAttackF: { w: [0.3, 0.5], r: 2.5, dmg: 32, snd: ['pSwordS', 88] },
  SwordAttackDash: { w: [0.2, 0.55], r: 2.3, dmg: 28, lunge: 0.17, snd: ['pSwordL', 88] },
  BoomerangThrowN: { shoot: [0.4], snd: ['pBoomThrow', 32] }, BoomerangCatch: { snd: ['pBoomCatch', 96] },
  ScopeRapidN: { shoot: [0.3, 0.38, 0.46, 0.54, 0.62, 0.7] }, ScopeChargeShot: { shoot: [0.3], snd: ['pScopeCharge', 110] },
  FlameBreath: { breath: [0.25, 0.8], snd: ['pFire', 80] } };
export const VAR = { normal: { hp: 1 }, metal: { wait: 'WaitMetal', hp: 2.5 }, sword: { wait: 'WaitSword', wpn: 'Beamsword', hand: 'R', hp: 1.2 },
  boom: { wait: 'WaitBoomerang', wpn: 'Boomerang', hand: 'R', hp: 1 }, scope: { wait: 'WaitSuperScope', wpn: 'Superscope', hand: 'R', hp: 1 },
  fire: { wait: 'WaitFire', hp: 1.3 }, big: { wait: 'WaitBig', hp: 4, sz: 3 } };
const szOf = P => (VAR[P.kind] && VAR[P.kind].sz) || 1;
export const rad = P => P.kind === 'big' ? R * 2.2 : R;
export const tallOf = P => TALL * szOf(P);
const SHOT = { S: { sp: 0.55, dmg: 7, r: 0.55, life: 80 }, L: { sp: 0.45, dmg: 26, r: 1.1, life: 100 }, B: { sp: 0.32, dmg: 14, r: 0.7, life: 240, out: 38 } };
const bvol = v => v / 127 * 0.8;
export const PR = { list: [], shots: [], sid: 0, nid: 0, tick: 0, insta: false, extra: [], gate: null, blocked: null, onHit: null, onKill: null, down: null, perk: null, dmgK: null, clips: null, model: null };
const perk = (C, id) => !!(PR.perk && PR.perk(C, id));
const G = new THREE.Group(); scene.add(G);
const _v = new THREE.Vector3(), _c = new THREE.Vector3();

const RIM = { value: new THREE.Color(0x2c64ff) };
function rimHook(sh) {
  sh.uniforms.rimC = RIM;
  sh.fragmentShader = 'uniform vec3 rimC;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>',
    '#include <emissivemap_fragment>\n  totalEmissiveRadiance += rimC * (0.1 + 0.85 * pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.5));');
}
function rim(m) { if (m.onBeforeCompile !== rimHook) { m.onBeforeCompile = rimHook; m.customProgramCacheKey = () => 'primidRim'; m.needsUpdate = true; } return m; }
let loading = false;
export function primidLoad() {
  if (PR.model || loading) return; loading = true;
  loadGlb('models/enemies/primid.glb', g => {
    for (const c of g.animations) for (const t of c.tracks) {
      if (!/^(TopN|TransN)\.position$/.test(t.name)) continue;
      const v = t.values; for (let i = 0; i < v.length; i += 3) { v[i] = 0; v[i + 2] = 0; }
    }
    g.scene.traverse(o => { if (o.isMesh) { [].concat(o.material).forEach(m => rim(brighten(m) || m)); o.castShadow = true; o.frustumCulled = false; if (/Kagemushi/.test(o.name)) o.userData.bug = true; } });
    PR.model = g; PR.clips = Object.fromEntries(g.animations.map(c => [c.name, c]));
    for (const P of PR.list) dress(P);
  }, () => console.info('primid.glb not loaded'));
  loadGlb('models/enemies/primid-weapons.glb', g => {
    g.scene.traverse(o => { if (!o.isMesh) return; const ms = [].concat(o.material); ms.forEach(brighten);
      for (const mt of ms) if (mt.userData && mt.userData.glow) { mt.blending = THREE.AdditiveBlending; mt.depthWrite = false; mt.transparent = true; }
      o.frustumCulled = false;
      if (/^Beamsword_0/.test(o.name)) { o.geometry.computeBoundingBox(); if (o.geometry.boundingBox.max.x > 3) o.visible = false; } });
    PR.wpn = g.scene; for (const P of PR.list) if (P.m) { G.remove(P.m); P.m = null; dress(P); }
  }, () => console.info('primid-weapons.glb not loaded'));
}
const FIRE = { EnmPrim_Body: [200 + 67, 50 + 70, 80 + 57], EnmPrim_Teashi: [200 + 85, 190 + 67, 0 + 67] }, fireMats = new Map();
function fireMat(mt) {
  const c = FIRE[mt.name]; if (!c) return mt;
  if (!fireMats.has(mt)) { const f = mt.clone(); f.color.setRGB(...c.map(v => Math.min(1, v / 255))); if (f.emissive) f.emissive.setRGB(0.18, 0.05, 0); fireMats.set(mt, rim(f)); }
  return fireMats.get(mt);
}
const metalMats = new Map();
function metalMat(mt, skinned) {
  const key = mt.uuid + skinned;
  if (!metalMats.has(key)) metalMats.set(key, rim(new THREE.MeshPhongMaterial({ color: 0xc4c8d4, specular: 0xffffff, shininess: 90, skinning: skinned,
    map: /Face/.test(mt.name) ? mt.map : null, transparent: mt.transparent, opacity: mt.opacity, alphaTest: mt.alphaTest, side: mt.side, depthWrite: mt.depthWrite })));
  return metalMats.get(key);
}
const spare = new Map();
function dress(P) {
  if (P.m) return;
  const s = spare.get(P.id); if (s) { spare.delete(P.id); Object.assign(P, s.v); G.add(P.m); return; }
  if (!PR.model) return;
  const m = SkeletonUtils.clone(PR.model.scene); m.scale.setScalar(K);
  m.traverse(o => { if (!o.isMesh) return; if (o.userData.bug) { o.visible = false; P.bug = o; } else if (P.kind === 'metal') o.material = metalMat(o.material, !!o.isSkinnedMesh); else if (P.kind === 'fire') o.material = fireMat(o.material); });
  const V = VAR[P.kind] || VAR.normal; P.wpnM = null;
  if (V.wpn && PR.wpn) { const bone = m.getObjectByName(V.hand + 'HaveN'), w = PR.wpn.getObjectByName(V.wpn); if (bone && w) { P.wpnM = w.clone(); P.wpnM.position.set(0, 0, 0); bone.add(P.wpnM); } }
  const bg = new THREE.Sprite(barBg), fill = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x4ee05a, depthTest: false, transparent: true }));
  bg.renderOrder = 10; fill.renderOrder = 11; bg.scale.set(BAR_W / K, BAR_H / K, 1); fill.scale.set(BAR_W / K, (BAR_H - 0.03) / K, 1);
  bg.position.y = fill.position.y = BAR_Y / K; if (szOf(P) > 1) { bg.scale.multiplyScalar(1 / szOf(P)); fill.scale.multiplyScalar(1 / szOf(P)); } m.add(bg, fill); m.userData.bar = [bg, fill];
  P.m = m; P.mixer = new THREE.AnimationMixer(m); P.acts = {}; P.cur = null; G.add(m);
}
const BAR_W = 0.9, BAR_H = 0.11, BAR_Y = 2.15;
const barBg = new THREE.SpriteMaterial({ color: 0x140a20, depthTest: false, transparent: true, opacity: 0.85 });
const _hc = new THREE.Color(), _red = new THREE.Color(0xe0302a), _grn = new THREE.Color(0x4ee05a);
function drawBar(P) {
  const [bg, fill] = P.m.userData.bar, k = Math.max(0, Math.min(1, P.hp / P.hpMax)), on = P.st !== 'dead' && P.st !== 'spawn' && k > 0 && P.hp < P.hpMax;
  bg.visible = fill.visible = on; if (!on) return;
  fill.scale.x = Math.max(0.001, (BAR_W - 0.03) * k) / K; fill.center.set(0.5 / Math.max(k, 0.001), 0.5);
  fill.material.color.copy(_hc.copy(_red).lerp(_grn, k)); if (P.kind === 'metal') fill.material.color.lerp(_hc.set(0xd0d8e8), 0.4);
}
function play(P, name, fade = 0.12, ts = 1) {
  if (!P.mixer) return;
  if (P.cur === name) { P.acts[name].timeScale = ts; return; }
  const c = PR.clips[name]; if (!c) return;
  const a = P.acts[name] || (P.acts[name] = P.mixer.clipAction(c));
  const once = !/^(Wait|Walk|Run|Fall$|Down$|Push)/.test(name);
  a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat); a.clampWhenFinished = true; a.timeScale = ts; a.play();
  const old = P.cur && P.acts[P.cur]; if (old) a.crossFadeFrom(old, fade, false);
  P.cur = name;
}
const CLIP_F = { Punch: 31, Kick: 42, Rush: 90, DownStand: 30, SwordAttackN: 55, SwordAttackF: 40, SwordAttackDash: 66, BoomerangThrowN: 85,
  BoomerangCatch: 38, ScopeRapidN: 59, ScopeChargeShot: 70, FlameBreath: 87 };
const clipF = n => CLIP_F[n] || 40;

export function spawnPrimid(at, o) {
  const P = { id: PR.nid++, kind: o.kind || 'normal', pos: at.clone(), prev: at.clone(), vel: new THREE.Vector3(), yaw: srnd() * 6.283, grounded: false,
    hp: o.hp, hpMax: o.hp, sp: o.sp | 0, st: 'spawn', f: 0, atk: null, hitDone: false, stun: 0, down: 0, tgt: -1, pickT: 0, bar: o.bar ?? -1, inside: o.bar == null || o.bar < 0,
    jump: !!o.jump, path: null, pathI: 0, pathT: 0, goalAt: null, prog: Infinity, progT: 0, rushT: 60 + (srnd() * 120 | 0), rngT: 30 + (srnd() * 60 | 0), boom: true, seeT: 0, gear: 0, gearT: srnd() * 90 | 0, spK: 0.9 + srnd() * 0.22, fan: srnd() * 2 - 1, fl: null, hitT: {}, last: -1, lastHow: '', dieT: 0, lag: 0, wT: 20, tearN: 0, brace: false,
    m: null, mixer: null, acts: {}, cur: null, bug: null };
  PR.list.push(P); dress(P);
  return P;
}
export function clearPrimids() { for (const P of PR.list) if (P.m) G.remove(P.m); PR.list.length = 0; PR.shots.length = 0; PR.sid = 0; spare.clear(); PR.nid = 0; PR.tick = 0; }
export const alivePrimids = () => PR.list.reduce((n, P) => n + (P.st !== 'dead' ? 1 : 0), 0);

export function primidsTick() {
  PR.tick++;
  const nav = navFor(ARENA);
  for (let i = PR.list.length - 1; i >= 0; i--) {
    const P = PR.list[i]; P.prev.copy(P.pos);
    if (P.lag > 0) { P.lag--; continue; }
    P.f++;
    if (P.st === 'dead') { if (++P.dieT > 50) { if (P.m) G.remove(P.m); PR.list.splice(i, 1); } continue; }
    if (P.st === 'spawn') { if (P.f >= 45) setSt(P, 'move'); else { if (P.f % 12 === 1) sysFx('sys_damage_purple', P.pos, { up: 9 }); physics(P, 0, 0); } continue; }
    let wx = 0, wz = 0;
    if (P.st === 'hurt') { if (--P.stun <= 0 && P.grounded) setSt(P, P.down ? 'getup' : 'move'); }
    else if (P.st === 'getup') { if (P.f >= clipF('DownStand')) { P.down = 0; setSt(P, 'move'); } }
    else if (P.st === 'attack') [wx, wz] = attack(P);
    else if (P.st === 'barrier') { if (!PR.gate || !PR.gate(P)) setSt(P, 'move'); else windowAtk(P); }
    else [wx, wz] = brain(P, nav);
    physics(P, wx, wz);
    if (P.pos.y < ARENA.killY) { P.hp = 0; kill(P, -1, 'fall'); }
  }
  separate();
  shotsTick();
}
function setSt(P, st) { P.st = st; P.f = 0; if (st !== 'attack') P.atk = null; }
function liveTargets() { return FIGHTERS.filter(C => !C.ft.dead && !C.ft.dying && !(PR.down && PR.down(C))); }
const tall = C => (CHARS[C.charId] || {}).height || 1.72;

function brain(P, nav) {
  if (!P.inside && PR.gate && PR.gate(P)) { setSt(P, 'barrier'); return [0, 0]; }
  let goal = P.inside ? null : P.gateGoal;
  let T = null;
  if (P.inside) {
    if (--P.pickT <= 0 || P.tgt < 0) {
      let best = -1, bs = Infinity;
      for (const C of liveTargets()) { const s = C.pos.distanceTo(P.pos) - (C.slot === P.tgt ? 3 : 0); if (s < bs) { bs = s; best = C.slot; } }
      P.tgt = best; P.pickT = 30;
    }
    T = FIGHTERS.find(C => C.slot === P.tgt);
    if (!T || T.ft.dead || T.ft.dying || PR.down && PR.down(T)) { P.tgt = -1; return [0, 0]; }
    goal = T.pos;
    if (--P.gearT <= 0) { const r = srnd(); P.gear = r < 0.45 ? 1 : r < 0.8 ? 0 : -1; P.gearT = 50 + (srnd() * 130 | 0); }
  }
  if (!goal) return [0, 0];
  const dx = goal.x - P.pos.x, dz = goal.z - P.pos.z, dist = Math.hypot(dx, dz), dy = goal.y - P.pos.y;
  if (T && P.grounded) {
    const big = szOf(P) > 1, reach = (P.kind === 'sword' ? 2.3 : REACH) * (big ? 2 : 1);
    if (dist < reach && Math.abs(dy) < 1.3 * szOf(P)) { P.yaw = Math.atan2(dx, dz); startAtk(P, P.kind === 'sword' ? (srnd() < 0.5 ? 'SwordAttackN' : 'SwordAttackF') : srnd() < 0.5 ? 'Punch' : 'Kick'); return [0, 0]; }
    if (--P.rngT <= 0) {
      P.rngT = 25; const r = ranged(P, T, dist, dy);
      if (r) { P.yaw = Math.atan2(dx, dz); startAtk(P, r); P.rngT = r === 'BoomerangThrowN' ? 60 : r === 'FlameBreath' ? 100 : 70 + (srnd() * 60 | 0); return [0, 0]; }
    }
    const rusher = P.kind === 'normal' || P.kind === 'metal' || P.kind === 'sword' || P.kind === 'fire';
    if (rusher && spOf(P) > 0 && --P.rushT <= 0 && dist > 2.5 && dist < 5 && Math.abs(dy) < 0.8 && nav && walkLine(nav, P.pos.x, P.pos.y, P.pos.z, goal.x, goal.y, goal.z)) {
      P.rushT = 150 + (srnd() * 150 | 0); P.yaw = Math.atan2(dx, dz); startAtk(P, P.kind === 'sword' ? 'SwordAttackDash' : 'Rush'); return [0, 0];
    }
    if ((P.kind === 'scope' && dist < 9 || P.kind === 'boom' && P.boom && dist < 6) && P.seeT > PR.tick) { P.yaw += Math.max(-0.15, Math.min(0.15, wrap(Math.atan2(dx, dz) - P.yaw))); return [0, 0]; }
  }
  let way = null;
  if (T && dist < 18 && nav) {
    if ((PR.tick + P.id) % 8 === 0 || P.fl == null) {
      const a = P.fan * 1.4, ux = -dx / (dist || 1), uz = -dz / (dist || 1), c = Math.cos(a), sn = Math.sin(a);
      const rr = Math.max(1.15 * szOf(P), Math.min(7, dist * 0.5)), fx = goal.x + (ux * c - uz * sn) * rr, fz = goal.z + (ux * sn + uz * c) * rr;
      P.fl = walkLine(nav, P.pos.x, P.pos.y, P.pos.z, fx, goal.y, fz) && walkLine(nav, fx, goal.y, fz, goal.x, goal.y, goal.z) ? [fx, fz] : 0;
    }
    if (P.fl) way = [P.fl[0] - P.pos.x, P.fl[1] - P.pos.z];
    else if (dist < 4 && walkLine(nav, P.pos.x, P.pos.y, P.pos.z, goal.x, goal.y, goal.z)) way = [dx, dz];
  }
  if (!way && nav) way = follow(nav, P, goal);
  if (!way) way = dist > 0.3 ? [dx, dz] : null;
  if (!way) return [0, 0];
  const l = Math.hypot(way[0], way[1]) || 1;
  let ox = way[0] / l, oz = way[1] / l;
  let sx = 0, sz = 0;
  for (const Q of PR.list) {
    if (Q === P || Q.st === 'dead' || Q.st === 'spawn' || Math.abs(Q.pos.y - P.pos.y) > 1.5) continue;
    const ex = P.pos.x - Q.pos.x, ez = P.pos.z - Q.pos.z, d2 = ex * ex + ez * ez, rr = (rad(P) + rad(Q)) * 2.4;
    if (d2 >= rr * rr || d2 < 1e-6) continue;
    const d = Math.sqrt(d2), w = (rr - d) / rr; sx += ex / d * w; sz += ez / d * w;
  }
  const sl = Math.hypot(sx, sz); if (sl > 0.8) { sx *= 0.8 / sl; sz *= 0.8 / sl; }
  if (dist > 1.5) { ox += sx; oz += sz; }
  const m = Math.hypot(ox, oz) || 1;
  return [ox / m, oz / m];
}
const spOf = P => Math.max(0, Math.min(P.kind === 'big' ? 1 : 3, P.sp + (P.gear || 0)));
function follow(nav, P, goal) {
  const far = !P.goalAt || Math.hypot(goal.x - P.goalAt.x, goal.z - P.goalAt.z) > 2.5 || Math.abs(goal.y - P.goalAt.y) > 2;
  if (P.grounded && (!P.path || far || --P.pathT <= 0)) {
    P.path = navPath(nav, P.pos.x, P.pos.y, P.pos.z, goal.x, goal.y, goal.z, 4000, PR.blocked, !P.jump); P.pathI = 1; P.pathT = 45 + (P.id % 15);
    P.goalAt = { x: goal.x, y: goal.y, z: goal.z }; P.prog = Infinity; P.progT = 0;
  }
  const L = P.path; if (!L || L.length < 2) return null;
  while (P.pathI < L.length - 1 && Math.hypot(L[P.pathI].x - P.pos.x, L[P.pathI].z - P.pos.z) < 0.8 && Math.abs(L[P.pathI].y - P.pos.y) < 1.5) P.pathI++;
  if (P.grounded) for (let k = Math.min(L.length - 1, P.pathI + 5); k > P.pathI; k--) {
    let walk = true; for (let m = P.pathI; m <= k; m++) if (L[m].t !== NAV_T.walk || PR.blocked && PR.blocked[L[m].i]) { walk = false; break; }
    if (walk && walkLine(nav, P.pos.x, P.pos.y, P.pos.z, L[k].x, L[k].y, L[k].z)) { P.pathI = k; break; }
  }
  const W = L[P.pathI], wx = W.x - P.pos.x, wz = W.z - P.pos.z, wd = Math.hypot(wx, wz);
  if (W.t === NAV_T.jump && P.grounded && wd < 1.8) hop(P, 0.3);
  if (wd < P.prog - 0.2) { P.prog = wd; P.progT = 0; }
  else if (++P.progT > 40) { P.progT = 0; P.prog = Infinity; P.path = null; if (P.grounded && P.jump) hop(P, 0.2); }
  return wd > 0.05 ? [wx, wz] : null;
}
function hop(P, vy) { P.vel.y = vy; P.grounded = false; sfxAt(szOf(P) > 1 ? 'pBJump' : 'pJump', P.pos, bvol(96) * 0.6); }
function windowAtk(P) {
  if (P.wT > 0) { P.wT--; return; }
  let T = null, bd = WIN_REACH;
  for (const C of liveTargets()) { const d = Math.hypot(C.pos.x - P.pos.x, C.pos.z - P.pos.z); if (d < bd && Math.abs(C.pos.y - P.pos.y) < 1.3 && Math.abs(wrap(Math.atan2(C.pos.x - P.pos.x, C.pos.z - P.pos.z) - P.yaw)) < 0.9) { bd = d; T = C; } }
  if (!T) return;
  P.yaw = Math.atan2(T.pos.x - P.pos.x, T.pos.z - P.pos.z); P.wT = 40 + (srnd() * 50 | 0);
  startAtk(P, P.kind === 'sword' ? 'SwordAttackN' : srnd() < 0.5 ? 'Punch' : 'Kick');
}
function startAtk(P, name) { setSt(P, 'attack'); P.atk = name; P.hitDone = false; }
function ranged(P, T, dist, dy) {
  const k = P.kind;
  if (k !== 'boom' && k !== 'scope' && k !== 'fire') return null;
  if (k === 'boom' && (!P.boom || dist < 3.5 || dist > 14 || Math.abs(dy) > 2)) return null;
  if (k === 'scope' && (dist < 3 || dist > 24 || Math.abs(dy) > 4)) return null;
  if (k === 'fire' && (dist > 4 || Math.abs(dy) > 1.2)) return null;
  if (!los(P, T)) { P.seeT = 0; return null; }
  P.seeT = PR.tick + 30;
  return k === 'boom' ? 'BoomerangThrowN' : k === 'fire' ? 'FlameBreath' : srnd() < 0.25 ? 'ScopeChargeShot' : 'ScopeRapidN';
}
function los(P, C) {
  const ay = P.pos.y + 1.1 * szOf(P), by = C.pos.y + 1;
  for (let k = 1; k < 8; k++) {
    const t = k / 8; let hit = false;
    _c.set(P.pos.x + (C.pos.x - P.pos.x) * t, ay + (by - ay) * t, P.pos.z + (C.pos.z - P.pos.z) * t);
    sphereVsWorld(_c, 0.15, () => { hit = true; }); if (hit) return false;
  }
  return true;
}
function hurtPlayer(C, dmg) {
  withFighter(C, () => {
    arenaDamage(dmg * 0.7 / DMG_MUL * (perk(C, 'mushroom') ? 0.5 : 1), null); FT.hurtT = FT.t;
    FT.hSlow = perk(C, 'bunny') ? SLOW_T >> 1 : SLOW_T;
  });
}
function attack(P) {
  const k = PR.atkK || 1, A = ATK[P.atk], n = clipF(P.atk), f = P.f * k, fp = (P.f - 1) * k, big = szOf(P) > 1;
  if (fp < 1 && f >= 1 && A.snd) { const [k, v] = big && P.atk === 'Punch' ? ['pHardPunch', 96] : A.snd; sfxAt(k, P.pos, bvol(v)); if (P.kind === 'sword' && A.w) sfxAt('pBeamSword', P.pos, bvol(88)); }
  let go = [0, 0];
  if (A.lunge && f > n * 0.2 && f < n * 0.62) go = [Math.sin(P.yaw) * A.lunge * k / SPEED[spOf(P)], Math.cos(P.yaw) * A.lunge * k / SPEED[spOf(P)]];
  const T = (A.shoot || A.breath) && FIGHTERS.find(C => C.slot === P.tgt);
  if (T) P.yaw += Math.max(-0.06, Math.min(0.06, wrap(Math.atan2(T.pos.x - P.pos.x, T.pos.z - P.pos.z) - P.yaw)));
  if (A.w && !P.hitDone && f >= n * A.w[0] && f <= n * A.w[1]) {
    const r = A.r * (big ? 2 : 1), hx = P.pos.x + Math.sin(P.yaw) * r * 0.6, hz = P.pos.z + Math.cos(P.yaw) * r * 0.6;
    for (const C of liveTargets()) {
      if (Math.hypot(C.pos.x - hx, C.pos.z - hz) > r * 0.55 + 0.5 || Math.abs(C.pos.y - P.pos.y) > 1.4 * szOf(P) || C.ft.inv > 0) continue;
      P.hitDone = true;
      hurtPlayer(C, A.dmg * (P.kind === 'metal' ? 1.25 : big ? 1.6 : 1));
      sfxAt(P.kind === 'sword' ? 'sword hit medium' : 'punch hit medium', C.pos, 0.6, P.atk === 'Kick' ? 0.9 : 1.05);
    }
  }
  if (A.shoot) for (const t of A.shoot) if (fp < Math.round(n * t) && f >= Math.round(n * t)) shoot(P, P.atk === 'BoomerangThrowN' ? 'B' : P.atk === 'ScopeChargeShot' ? 'L' : 'S');
  if (A.breath && f >= n * A.breath[0] && f <= n * A.breath[1]) {
    const mx = P.pos.x + Math.sin(P.yaw) * 0.5, mz = P.pos.z + Math.cos(P.yaw) * 0.5;
    if (P.f % 4 === 0) sysFx('sys_curry_shot', _v.set(mx, P.pos.y + 1.2, mz), { yaw: P.yaw, s: 0.7 });
    if (P.f % Math.round(6 / k) === 0) for (const C of liveTargets()) {
      const dx = C.pos.x - P.pos.x, dz = C.pos.z - P.pos.z;
      if (Math.hypot(dx, dz) > 3.8 || Math.abs(C.pos.y - P.pos.y) > 1.4 || C.ft.inv > 0 || Math.abs(wrap(Math.atan2(dx, dz) - P.yaw)) > 0.55) continue;
      hurtPlayer(C, 4);
    }
  }
  if (f >= n) setSt(P, 'move');
  return go;
}
function shoot(P, k) {
  if (k === 'B') { if (!P.boom) return; P.boom = false; }
  const T = FIGHTERS.find(C => C.slot === P.tgt), sz = szOf(P);
  const o = new THREE.Vector3(P.pos.x + Math.sin(P.yaw) * 0.6 * sz, P.pos.y + 1.15 * sz, P.pos.z + Math.cos(P.yaw) * 0.6 * sz);
  const d = T ? new THREE.Vector3(T.pos.x - o.x, T.pos.y + 1 - o.y, T.pos.z - o.z) : new THREE.Vector3(Math.sin(P.yaw), 0, Math.cos(P.yaw));
  if (k === 'S') { d.normalize(); d.x += (srnd() - 0.5) * 0.08; d.y += (srnd() - 0.5) * 0.05; d.z += (srnd() - 0.5) * 0.08; }
  if (k === 'B') d.y *= 0.5;
  d.normalize().multiplyScalar(SHOT[k].sp);
  PR.shots.push({ id: PR.sid++, k, o: P.id, p: o, v: d, t: 0, back: false, hit: {} });
  if (k === 'S') sfxAt('pScope', o, bvol(48)); else if (k === 'L') sfxAt('pScopeBig', o, bvol(110));
}
function shotsTick() {
  const L = PR.shots;
  for (let i = L.length - 1; i >= 0; i--) {
    const s = L[i], S = SHOT[s.k]; s.t++;
    let gone = s.t > S.life;
    const O = s.k === 'B' ? PR.list.find(P => P.id === s.o && P.st !== 'dead') : null;
    if (s.ref != null) {
      for (let h = 0; h < 2 && !gone; h++) {
        s.p.addScaledVector(s.v, 0.5); let w = false; sphereVsWorld(_c.copy(s.p), 0.12, () => { w = true; }); if (w) { gone = true; break; }
        const P = primidAt(s.p, S.r * 0.6); if (P) { primidHit(P, S.dmg * 1.5, s.v, s.ref, 'reflect', s.p.y); gone = true; }
      }
      if (gone || s.t > S.life * 2) { if (s.k === 'B' && O) O.boom = true; L.splice(i, 1); }
      continue;
    }
    if (s.k === 'B') {
      if (!s.back && s.t >= S.out) { s.back = true; s.hit = {}; }
      if (s.back && O) {
        _v.set(O.pos.x - s.p.x, O.pos.y + 1.1 * szOf(O) - s.p.y, O.pos.z - s.p.z); const l = _v.length();
        if (l < 0.9) { gone = true; sfxAt('pBoomCatch', O.pos, bvol(96)); if (O.st === 'move' && O.grounded) startAtk(O, 'BoomerangCatch'); }
        else s.v.copy(_v.multiplyScalar(S.sp / l));
      }
    }
    for (let h = 0; h < 2 && !gone; h++) {
      s.p.addScaledVector(s.v, 0.5);
      if (!(s.k === 'B' && s.back)) { let w = false; sphereVsWorld(_c.copy(s.p), 0.12, () => { w = true; });
        if (w) { if (s.k === 'B') { s.back = true; s.hit = {}; } else gone = true; } }
      for (const C of liveTargets()) {
        if (s.hit[C.slot] || C.ft.inv > 0) continue;
        const dy = s.p.y - C.pos.y; if (Math.hypot(C.pos.x - s.p.x, C.pos.z - s.p.z) > S.r || dy < -0.3 || dy > 2) continue;
        if (perk(C, 'badge')) { s.ref = C.slot; s.v.negate(); s.t = 0; sfxAt('aLaser', C.pos, 0.5, 0.8); break; }
        s.hit[C.slot] = 1; hurtPlayer(C, S.dmg); sfxAt(s.k === 'B' ? 'punch hit medium' : 'aLaser', C.pos, 0.5, 1.2);
        if (s.k !== 'B') { gone = true; break; }
      }
    }
    if (gone) { if (s.k === 'B' && O) O.boom = true; L.splice(i, 1); }
  }
}
function physics(P, wx, wz) {
  const sp = SPEED[spOf(P)] * (P.spK || 1) * (P.kind === 'metal' ? 0.85 : 1), free = P.st === 'move' || P.st === 'attack';
  if (P.grounded && free) {
    const k = 0.3; P.vel.x += (wx * sp - P.vel.x) * k; P.vel.z += (wz * sp - P.vel.z) * k;
    if (wx || wz) P.yaw += Math.max(-0.22, Math.min(0.22, wrap(Math.atan2(wx, wz) - P.yaw)));
  } else if (P.grounded) { P.vel.x *= 0.8; P.vel.z *= 0.8; }
  else if (free && (wx || wz)) { P.vel.x += (wx * sp - P.vel.x) * 0.05; P.vel.z += (wz * sp - P.vel.z) * 0.05; }
  P.vel.y = Math.max(-FALL, P.vel.y - GRAV);
  const n = Math.max(1, Math.ceil(Math.hypot(P.vel.x, P.vel.z) / 0.25));
  for (let s = 0; s < n; s++) { P.pos.x += P.vel.x / n; P.pos.z += P.vel.z / n; walls(P); }
  P.pos.y += P.vel.y;
  const g = groundAt(P.pos.x, P.pos.z, P.pos.y + 0.55, P.pos.y - 0.05 + Math.min(0, P.vel.y));
  if (g && P.vel.y <= 0) {
    const was = P.grounded; P.pos.y = g.y; P.grounded = true;
    if (!was && P.vel.y < -0.12 && P.st === 'hurt' && !P.down) { P.down = 1; P.stun = Math.max(P.stun, 40); sfxAt(P.kind === 'big' ? 'pBDown' : P.kind === 'metal' ? 'pMDown' : 'pDown', P.pos, bvol(96)); }
    P.vel.y = 0;
  } else P.grounded = false;
}
function walls(P) {
  const big = szOf(P) > 1, r = rad(P);
  for (const h of big ? [1.0, 2.2] : [0.55, 1.25]) {
    _c.set(P.pos.x, P.pos.y + h, P.pos.z);
    sphereVsWorld(_c, r, (nx, ny, nz, d) => {
      if (Math.abs(ny) > 0.7) return;
      const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
      _c.x += nx * d; _c.z += nz * d;
      const into = P.vel.x * nx + P.vel.z * nz; if (into < 0) { P.vel.x -= nx * into; P.vel.z -= nz * into; }
    });
    P.pos.x = _c.x; P.pos.z = _c.z;
  }
}
function separate() {
  const L = PR.list, D = 0.8;
  for (const P of L) { if (P.st === 'dead' || P.st === 'spawn') continue; for (const C of FIGHTERS) {
    if (C.ft.dead || Math.abs(C.pos.y - P.pos.y) > 1.6) continue;
    const dx = P.pos.x - C.pos.x, dz = P.pos.z - C.pos.z, d2 = dx * dx + dz * dz, m = rad(P) + BODY; if (d2 >= m * m || d2 < 1e-6) continue;
    const d = Math.sqrt(d2), nx = dx / d, nz = dz / d; P.pos.x += nx * (m - d); P.pos.z += nz * (m - d);
    const into = P.vel.x * nx + P.vel.z * nz; if (into < 0) { P.vel.x -= nx * into; P.vel.z -= nz * into; }
  } }
  for (let i = 0; i < L.length; i++) {
    const A = L[i]; if (A.st === 'dead' || A.st === 'spawn') continue;
    for (let j = i + 1; j < L.length; j++) {
      const B = L[j]; if (B.st === 'dead' || B.st === 'spawn' || Math.abs(A.pos.y - B.pos.y) > 1.5) continue;
      const dx = B.pos.x - A.pos.x, dz = B.pos.z - A.pos.z, d2 = dx * dx + dz * dz, DD = D + rad(A) + rad(B) - 2 * R;
      if (d2 >= DD * DD || d2 < 1e-6) continue;
      const d = Math.sqrt(d2), p = (DD - d) * 0.5, nx = dx / d, nz = dz / d;
      A.pos.x -= nx * p; A.pos.z -= nz * p; B.pos.x += nx * p; B.pos.z += nz * p;
    }
  }
}

export const ZONE_MUL = { head: 1, body: 0.75, legs: 0.55 };
export const zoneOf = (P, y) => { if (y == null) return 'body'; const f = (y - P.pos.y) / tallOf(P); return f > 0.68 ? 'head' : f > 0.38 ? 'body' : 'legs'; };
export function primidHit(P, dmg, dir, slot, how = '', y = null) {
  if (P.extra) return P.hit(dmg, dir, slot, how, PR.at);
  if (P.st === 'dead' || P.st === 'spawn' || dmg <= 0) return false;
  if (slot != null && slot >= 0) { if ((P.hitT[slot] || 0) > PR.tick) return true; P.hitT[slot] = PR.tick + 10; }
  if (how === 'melee') {
    P.lag = meleeHitlag(dmg); if (P.hitT[slot]) P.hitT[slot] += P.lag;
    if (ACTIVE && ACTIVE.slot === slot) S.hitstop = Math.max(S.hitstop || 0, P.lag);
  }
  const zone = zoneOf(P, y);
  const d = PR.insta ? Math.max(P.hp, 1) : dmg * DMG_MUL * (how === 'melee' ? 1.2 : 1) * ZONE_MUL[zone] * (PR.dmgK ? PR.dmgK(slot, how) : 1); P.hp -= d;
  P.last = slot ?? -1; P.lastHow = how;
  const kill = P.hp <= 0;
  if (PR.onHit) PR.onHit(P, P.last, d, kill, how);
  sysFx('sys_damage_purple', P.pos, { up: 11, s: 0.7 });
  if (kill) { kill_(P, dir); return true; }
  if (how !== 'melee') { if (slot != null && slot >= 0 && LOCAL && slot === LOCAL.slot) sfxAt('aHitSnd', P.pos, 0.5); return true; }
  if (P.kind === 'metal' && dmg < 12 || P.kind === 'big' && dmg < 20) return true;
  if (P.brace) { sfxAt('punch hit light', P.pos, 0.35, 1.2); if (slot != null && slot >= 0 && LOCAL && slot === LOCAL.slot) sfxAt('aHitSnd', P.pos, 0.5); return true; }
  const kb = (0.03 + dmg * 0.006) / szOf(P), hx = dir ? dir.x : 0, hz = dir ? dir.z : 0, hl = Math.hypot(hx, hz) || 1;
  P.vel.x += hx / hl * kb; P.vel.z += hz / hl * kb;
  if (dmg >= 10) { P.vel.y = Math.max(P.vel.y, 0.08 + dmg * 0.006); P.grounded = false; }
  setSt(P, 'hurt'); P.stun = Math.round(10 + dmg * 0.9); P.hurtN = dmg < 6 ? 1 : dmg < 12 ? 2 : 3;
  sfxAt('punch hit light', P.pos, 0.35, 1.2); if (slot != null && slot >= 0 && LOCAL && slot === LOCAL.slot) sfxAt('aHitSnd', P.pos, 0.5);
  return true;
}
const kill_ = (P, dir) => kill(P, P.last, P.lastHow, dir);
function kill(P, slot, how, dir) {
  if (P.st === 'dead') return;
  setSt(P, 'dead'); P.dieT = 0;
  sfxAt('aKillSnd', P.pos, 0.8); sfxAt('punch hit strong', P.pos, 0.6, 0.9);
  if (dir) { P.vel.x += dir.x * 0.08; P.vel.z += dir.z * 0.08; }
  if (PR.onKill) PR.onKill(P, slot, how);
}
export function extraRay(o, d, t0, max) {
  let best = max, hit = null;
  for (const B of PR.extra) for (const s of B.sph) {
    const wx = o.x - s[0], wy = o.y - s[1], wz = o.z - s[2], dd = d.x * d.x + d.y * d.y + d.z * d.z, b = wx * d.x + wy * d.y + wz * d.z;
    const c = wx * wx + wy * wy + wz * wz - s[3] * s[3], disc = b * b - dd * c; if (disc < 0) continue;
    const te = Math.max(0, (-b - Math.sqrt(disc)) / dd); if (te >= t0 && te < best && (-b + Math.sqrt(disc)) / dd > 0) { best = te; hit = B; }
  }
  return hit ? { t: best, P: hit } : null;
}
export function primidRay(o, d, max) {
  let best = max, hit = null, head = false;
  for (const P of PR.list) {
    if (P.st === 'dead' || P.st === 'spawn') continue;
    const wx = o.x - P.pos.x, wz = o.z - P.pos.z, dh = d.x * d.x + d.z * d.z; if (dh < 1e-6) continue;
    const t = -(wx * d.x + wz * d.z) / dh, cx = wx + d.x * t, cz = wz + d.z * t, q = cx * cx + cz * cz, r = rad(P) + 0.08;
    if (q > r * r || t < 0) continue;
    const te = Math.max(0, t - Math.sqrt(r * r - q) / Math.sqrt(dh)), y = o.y + d.y * te, tl = tallOf(P);
    if (te < best && y > P.pos.y && y < P.pos.y + tl) { best = te; hit = P; head = y > P.pos.y + tl * 0.68; }
  }
  for (const B of PR.extra) for (const s of B.sph) {
    const wx = o.x - s[0], wy = o.y - s[1], wz = o.z - s[2], dd = d.x * d.x + d.y * d.y + d.z * d.z, b = wx * d.x + wy * d.y + wz * d.z;
    const c = wx * wx + wy * wy + wz * wz - s[3] * s[3], disc = b * b - dd * c; if (disc < 0) continue;
    const te = Math.max(0, (-b - Math.sqrt(disc)) / dd); if (te < best && (-b + Math.sqrt(disc)) / dd > 0) { best = te; hit = B; head = false; }
  }
  return hit ? { t: best, P: hit, head } : null;
}
export function primidAt(p, r) {
  for (const P of PR.list) {
    if (P.st === 'dead' || P.st === 'spawn') continue;
    const dx = p.x - P.pos.x, dz = p.z - P.pos.z;
    if (dx * dx + dz * dz < (r + rad(P)) ** 2 && p.y > P.pos.y - r && p.y < P.pos.y + tallOf(P) + r) return P;
  }
  for (const B of PR.extra) for (const s of B.sph) if ((p.x - s[0]) ** 2 + (p.y - s[1]) ** 2 + (p.z - s[2]) ** 2 < (r + s[3]) ** 2) return B;
  return null;
}
export function primidSeg(a, b, r, dmg, vel) {
  if (!PR.list.length && !PR.extra.length) return false;
  for (let k = 1; k <= 6; k++) {
    _v.lerpVectors(a, b, k / 6); const P = primidAt(_v, r);
    if (P) { primidHit(P, dmg, vel, ACTIVE ? ACTIVE.slot : -1, 'shot', _v.y); return true; }
  }
  return false;
}
export function primidBlast(at, Rr, dmg, slot) {
  for (const P of PR.list) {
    if (P.st === 'dead' || P.st === 'spawn') continue;
    const d = _v.set(P.pos.x - at.x, P.pos.y + 0.9 * szOf(P) - at.y, P.pos.z - at.z), l = d.length(); if (l > Rr) continue;
    primidHit(P, dmg * (0.4 + 0.6 * (1 - l / Rr)), d.normalize(), slot, 'blast');
  }
  for (const B of PR.extra) {
    let bl = Infinity, bs = null; for (const s of B.sph) { const l = Math.hypot(s[0] - at.x, s[1] - at.y, s[2] - at.z) - s[3]; if (l < bl) { bl = l; bs = s; } }
    if (bs && bl < Rr) B.hit(dmg * (0.4 + 0.6 * (1 - Math.max(0, bl) / Rr)), _v.set(bs[0] - at.x, bs[1] - at.y, bs[2] - at.z).normalize(), slot, 'blast');
  }
}

export function primidsFrame(dt) {
  for (const P of PR.list) {
    if (!P.m) { dress(P); if (!P.m) continue; }
    P.m.position.copy(P.pos); P.m.rotation.y = P.yaw;
    const hs = Math.hypot(P.pos.x - P.prev.x, P.pos.z - P.prev.z), sz = szOf(P), V = VAR[P.kind] || VAR.normal, big = sz > 1;
    if (P.wpnM && P.kind === 'boom') P.wpnM.visible = P.boom !== false;
    if (P.st === 'spawn') { play(P, V.wait || 'Wait1'); const k = Math.min(1, P.f / 45); P.m.scale.setScalar(K * sz * (0.3 + 0.7 * k)); if (P.bug) P.bug.visible = k < 0.9; }
    else if (P.st === 'dead') { play(P, P.cur === 'FallRoll' || !P.grounded ? 'FallRoll' : 'Damage3', 0.08); const k = Math.max(0, 1 - Math.max(0, P.dieT - 20) / 30); P.m.scale.setScalar(K * sz * Math.max(0.01, k)); if (P.bug) P.bug.visible = P.dieT > 15; }
    else {
      P.m.scale.setScalar(K * sz); if (P.bug) P.bug.visible = false;
      if (P.st === 'attack') play(P, P.atk, 0.08, PR.atkK || 1);
      else if (P.st === 'barrier') play(P, 'Push', 0.15);
      else if (P.st === 'getup') play(P, 'DownStand', 0.1);
      else if (P.st === 'hurt') play(P, P.down ? (P.grounded ? 'Down' : 'FallRoll') : !P.grounded ? 'FallRoll' : 'Damage' + (P.hurtN || 1), 0.06);
      else if (!P.grounded) play(P, 'Fall');
      else if (hs > 0.004) { const t = spOf(P), run = t > 0; play(P, (run ? 'Run' : 'Walk') + (big ? 'Big' : ''), 0.15, run ? (t >= 2 ? 1.2 + 0.2 * (t - 2) : 1) : Math.max(0.6, hs / SPEED[0]));
        steps(P, dt, run); }
      else play(P, V.wait || 'Wait1', 0.2);
    }
    drawBar(P);
    if (P.lag > 0) { P.m.position.x += (Math.random() - 0.5) * 0.08; P.m.position.z += (Math.random() - 0.5) * 0.08; }
    P.mixer.update(P.lag > 0 ? 0 : dt);
  }
  drawShots(dt);
}
function steps(P, dt, run) {
  if (!LOCAL || P.pos.distanceTo(LOCAL.pos) > 12) return;
  P.stepT = (P.stepT || 0) + dt * 60; const every = (run ? 16 : 26) * szOf(P);
  if (P.stepT < every) return; P.stepT = 0;
  sfxAt(P.kind === 'big' ? 'pBRun' : P.kind === 'metal' ? 'pMWalk' : 'pRun', P.pos, bvol(P.kind === 'metal' ? 64 : 96) * 0.5);
}
const shotM = new Map();
function drawShots(dt) {
  const seen = new Set();
  for (const s of PR.shots) {
    seen.add(s.id); let m = shotM.get(s.id);
    if (!m) {
      const src = PR.wpn && PR.wpn.getObjectByName(s.k === 'B' ? 'Boomerang' : s.k === 'L' ? 'BeamL' : 'BeamS'); if (!src) continue;
      const c = src.clone();
      if (s.k === 'B') {
        c.position.set(0.15, -6.75, 3.05); const mid = new THREE.Group(); mid.rotation.z = Math.PI / 2; mid.add(c);
        m = new THREE.Group(); m.add(mid);
      } else m = c;
      m.scale.setScalar(K); G.add(m); shotM.set(s.id, m);
    }
    m.position.copy(s.p);
    if (s.k === 'B') m.rotation.y += dt * 20;
    else m.lookAt(_v.copy(s.p).add(s.v));
  }
  for (const [id, m] of shotM) if (!seen.has(id)) { G.remove(m); shotM.delete(id); }
}
const KEYS = ['id', 'jump', 'kind', 'rngT', 'boom', 'seeT', 'gear', 'gearT', 'spK', 'fan', 'fl', 'yaw', 'grounded', 'hp', 'hpMax', 'sp', 'st', 'f', 'atk', 'hitDone', 'stun', 'down', 'tgt', 'pickT', 'bar', 'inside', 'rushT', 'last', 'lastHow', 'dieT', 'hurtN', 'lag', 'wT', 'tearN', 'brace', 'pathI', 'pathT', 'prog', 'progT'];
export function savePrimids() {
  return { tick: PR.tick, nid: PR.nid, sid: PR.sid, sh: PR.shots.map(s => ({ ...s, p: s.p.toArray(), v: s.v.toArray(), hit: { ...s.hit } })), l: PR.list.map(P => { const o = { p: P.pos.toArray(), q: P.prev.toArray(), v: P.vel.toArray(), ht: { ...P.hitT }, gg: P.gateGoal ? P.gateGoal.toArray() : null, pa: P.path ? P.path.map(w => ({ ...w })) : null, ga: P.goalAt ? { ...P.goalAt } : null }; for (const k of KEYS) o[k] = P[k]; return o; }) };
}
export function loadPrimids(s) {
  if (!s) return;
  PR.tick = s.tick; PR.nid = s.nid; PR.sid = s.sid || 0;
  PR.shots = (s.sh || []).map(o => ({ ...o, p: new THREE.Vector3().fromArray(o.p), v: new THREE.Vector3().fromArray(o.v), hit: { ...o.hit } }));
  const old = new Map(PR.list.map(P => [P.id, P]));
  PR.list = s.l.map(o => {
    let P = old.get(o.id); old.delete(o.id);
    if (!P) P = { pos: new THREE.Vector3(), prev: new THREE.Vector3(), vel: new THREE.Vector3(), acts: {}, cur: null, m: null, mixer: null, bug: null };
    for (const k of KEYS) P[k] = o[k];
    P.pos.fromArray(o.p); P.prev.fromArray(o.q); P.vel.fromArray(o.v); P.hitT = { ...o.ht }; P.gateGoal = o.gg ? new THREE.Vector3().fromArray(o.gg) : null;
    P.path = o.pa ? o.pa.map(w => ({ ...w })) : null; P.goalAt = o.ga ? { ...o.ga } : null;
    return P;
  });
  for (const P of old.values()) if (P.m) { G.remove(P.m); spare.set(P.id, { t: PR.tick, v: { m: P.m, mixer: P.mixer, acts: P.acts, cur: P.cur, bug: P.bug, wpnM: P.wpnM } }); }
  for (const [id, s] of spare) if (PR.tick - s.t > 120 || id < PR.nid - 200) spare.delete(id);
}
export function hashPrimids(add) { add(PR.list.length); add(PR.shots.length); for (const P of PR.list) { add(P.pos.x); add(P.pos.z); add(P.hp); } }
export function primidsVisible(on) { G.visible = on; }
