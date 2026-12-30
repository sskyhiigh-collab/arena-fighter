import * as THREE from 'three';
import { S } from '../state.js';
import { v1 } from '../core/util.js';
import { hitSpark } from './efspawn.js';
const _sp = new THREE.Vector3();
import { SOUNDS_COMMON, sfx } from '../core/audio.js';
import { groundAt } from '../world/collision.js';
import { FT, say, setState } from './state.js';
import { DM } from './dummy.js';
import { GRIP, grabRelease } from './grabs.js';
import { voice } from './sounds.js';
import { isIntangible } from './fighter.js';
import { ACTIVE, FIGHTERS, LOCAL, withFighter } from './context.js';
import { CHARS } from './registry.js';
import { allies } from './targets.js';
import { arenaBlock, arenaDamage, arenaKnock, arenaPct, arenaReflect } from '../arena/arena.js';
import { worldHitMod } from '../arena/world.js';
const KD_LAG = 10, KD_LAG_KB = 150;
import { CC_MUL, BOUNCE_VY, throwStunMul, oldHitstun, KB_DECAY, TUMBLE_KB, flinchHeight, flinchLevel, launchSpeed, meleeAngle, meleeHitlag, meleeHitstun, meleeKnockback, meleeShieldstun, meleeWeight } from './melee.js';
import { sysFx } from './ultfx.js';

const QUEUE = [];
let HOW = null;
export function setHow(h) { HOW = h; }
export function queueHit(T, m) {
  if (T && allies(ACTIVE.slot, T.slot)) return;
  const how = m.how ?? HOW ?? (m.ns && FT.wpn === 1 ? 'gun' : (FT.moveName || '') + (m.sweet ? '*' : ''));
  QUEUE.push({ T, A: ACTIVE, m: { ...m, from: ACTIVE.slot, how } });
}
function clanks() {
  const live = FIGHTERS.filter(C => C.live && C.live.length && C.ft.state === 'attack');
  for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
    const A = live[i], B = live[j];
    let dA = -1, dB = -1, at = null;
    for (const a of A.live) for (const b of B.live) {
      const dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z, r = a.r + b.r;
      if (dx * dx + dy * dy + dz * dz < r * r) { dA = Math.max(dA, a.dmg); dB = Math.max(dB, b.dmg); at = at || [(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2]; }
    }
    if (!at) continue;
    const reA = dA - dB < 9, reB = dB - dA < 9;
    for (let k = QUEUE.length - 1; k >= 0; k--) {
      const q = QUEUE[k];
      if (q.A === A && q.T === B && reA || q.A === B && q.T === A && reB) QUEUE.splice(k, 1);
    }
    const rebound = (C, d) => withFighter(C, () => { FT.move = null; setState('land'); FT.lag = Math.round(10 + d * 0.6); FT.landClip = 'land'; FT.landFit = false; say('Clank!'); });
    if (reA) rebound(A, dA); if (reB) rebound(B, dB);
    v1.set(at[0], at[1], at[2]); sysFx('sys_counteract_mark', v1);
  }
  for (const C of FIGHTERS) if (C.live) C.live.length = 0;
}
export function flushHits() {
  clanks();
  for (let i = 0; i < QUEUE.length; i++) {
    const { T, A, m } = QUEUE[i];
    const comboing = T.ft.state === 'hitstun' && T.ft.comboBy === m.from;
    if (withFighter(T, () => applyHit(m)) === 'hit' && !m.ns) withFighter(A, () => { FT.combo = comboing ? FT.combo + 1 : 1; FT.bestCombo = Math.max(FT.bestCombo, FT.combo); });
  }
  QUEUE.length = 0;
}
function escapeHolder() {
  const me = ACTIVE, H = FIGHTERS.find(c => c !== me && c.slot === FT.grabBy);
  if (H) withFighter(H, () => { if (GRIP.P === me) { GRIP.P = null; if (FT.state === 'hold' || FT.state === 'carry') setState('idle'); } });
}
export const HIT_HOOK = { fn: null };
export function applyHit(m) {
  if (FT.dead || FT.inv > 0 || isIntangible()) return 'miss';
  if (HIT_HOOK.fn) { const r = HIT_HOOK.fn(m); if (r) return r; }
  if (S.arena) { const b = arenaBlock(m); if (b) return b; const w = worldHitMod(m); if (w) return w; }
  v1.copy(FT.pos).y += 0.9;
  const mv = FT.move, countering = (FT.state === 'attack' || FT.state === 'aerial') && mv && mv.counter && FT.f >= mv.counter[0] && FT.f <= mv.counter[1];
  if (countering && mv.absorb && (m.proj || m.ns && m.from != null)) { mv.onAbsorb(m.dmg || 0); return 'counter'; }
  if (S.arena && countering && mv.reflect && (m.proj || m.ns && m.from != null)) { arenaReflect(m); mv.onCounter(); return 'counter'; }
  if (m.ns) {
    if (countering) { if (mv.reflect) mv.onCounter(); return 'counter'; }
    if (S.arena) arenaDamage(m.dmg, m.from, m.hs, m.how); else FT.pct += m.dmg;
    if (m.stun && S.arena && !FT.dying && FT.state !== 'ride') {
      FT.stun = Math.max(FT.stun || 0, m.stun); FT.move = null; FT.charge = 0; FT.jabOn = false; FT.kbN = 0; FT.tumble = false; FT.mel = true; FT.hitKb = 40;
      FT.vel.x *= 0.2; FT.vel.z *= 0.2; FT.hitClip = FT.grounded ? 'hitstun_mid2' : 'hitstun_air2'; FT.topF = 0; S.hitstop = Math.max(S.hitstop || 0, 4);
      setState('hitstun');
    }
    return 'damage';
  }
  const mel = m.mel;
  if (FT.state === 'shield') {
    if (mel) { FT.shield -= m.dmg + mel.sd; FT.sstun = FT.sstunN = meleeShieldstun(m.dmg); S.hitstop = meleeHitlag(m.dmg, mel.el, mel.hl); }
    else { FT.shield -= m.dmg * 1.3; S.hitstop = 4; }
    FT.vel.x += (m.hx || 0) * 0.06; FT.vel.z += (m.hz || 0) * 0.06; sfx(SOUNDS_COMMON.shieldHit, 0.5);
    if (FT.shield <= 0) { FT.shield = 30; FT.sstun = 0; FT.stun = 160; FT.vel.set(0, 0.34, 0); FT.grounded = false; FT.tumble = false; FT.hitClip = 'hitstun_high3'; setState('hitstun'); say('Shield break!'); }
    return 'shield';
  }
  if (countering && !mv.absorb && (!mv.reflect || mv.parry)) {
    if (m.hx || m.hz) FT.yaw = Math.atan2(-m.hx, -m.hz);
    mv.onCounter(m); return 'counter';
  }
  const arm = (FT.state === 'attack' || FT.state === 'aerial') && mv && mv.armor ? mv.armor(FT.f) : 0;
  if (arm && m.dmg < arm) {
    if (S.arena) arenaDamage(m.dmg, m.from, m.hs, m.how); else FT.pct += m.dmg;
    S.hitstop = Math.max(S.hitstop || 0, mel ? meleeHitlag(m.dmg, mel.el, mel.hl) : 4); sfx(SOUNDS_COMMON['punch hit light'], 0.5);
    return 'damage';
  }
  if ((FT.state === 'attack' || FT.state === 'aerial') && mv && mv.onHurt) mv.onHurt();
  if (FT.state === 'grabbed') escapeHolder();
  if (GRIP.P) grabRelease();
  if (ACTIVE === LOCAL) DM.held = false;
  const wasGrounded = FT.grounded, wasDown = FT.state === 'down' || FT.state === 'downHit'; FT.ledgeFresh = true;
  if (S.arena) FT.pct = arenaPct();
  FT.pct += m.dmg;
  FT.sleep = false;
  if (mel && mel.el === 'cape') FT.yaw = Math.atan2(-Math.sin(FT.yaw), -Math.cos(FT.yaw));
  if (mel && /^sleep/.test(mel.el || '')) {
    if (!FT.grounded) return;
    FT.vel.set(0, 0, 0); FT.kbN = 0; FT.move = null; FT.charge = 0; FT.tumble = false; FT.mel = true; FT.sleep = true;
    FT.stun = 95 + 2 * Math.round(FT.pct); FT.hitClip = 'hitstun_low1'; FT.topF = 0; S.hitstop = 0;
    setState('hitstun');
    return;
  }
  const keep = S.arena && FT.state === 'hitstun' && FT.stun > 0 ? { v: FT.vel.clone(), n: FT.kbN || 0, d: FT.kbDir ? FT.kbDir.clone() : null, kb: FT.hitKb, tb: FT.tumble, hd: FT.kbHard, s: FT.stun } : null;
  let flinch;
  FT.kbN = 0;
  if (mel) {
    const cc = !m.thr && FT.state === 'crouch' && FT.grounded;
    const kb = meleeKnockback(mel, m.dmg, FT.pct - m.dmg, meleeWeight(S.FA)) * (cc ? CC_MUL : 1), a = meleeAngle(m.a, kb, FT.grounded) * Math.PI / 180, sp = launchSpeed(kb) * (m.kbMul || 1);
    if (!FT.kbDir) FT.kbDir = v1.clone();
    FT.kbDir.set(m.hx * Math.cos(a), Math.sin(a), m.hz * Math.cos(a));
    FT.vel.copy(FT.kbDir).multiplyScalar(sp); FT.kbN = Math.floor(sp / KB_DECAY);
    FT.stun = meleeHitstun(kb); FT.hitKb = kb; FT.tumble = kb > TUMBLE_KB; FT.kbHard = kb > 150; FT.mel = true;
    FT.tumbleC = a > 1.05 ? 'tumble_up' : a > 0.35 && a < 2.8 ? 'tumble_mid' : 'tumble_down';
    flinch = flinchLevel(kb);
    S.hitstop = meleeHitlag(m.dmg, mel.el, mel.hl); FT.diPend = true;
  } else {
    const kb = (m.kb + m.kg * FT.pct / 100) / Math.sqrt(S.FA.weight || 1) * (m.kbMul || 1), a = m.a * Math.PI / 180;
    FT.vel.set(m.hx * Math.cos(a) * kb, Math.sin(a) * kb, m.hz * Math.cos(a) * kb);
    FT.stun = oldHitstun(kb); FT.hitKb = kb / 0.00345; FT.tumble = kb > 0.35; FT.kbHard = kb > 0.6; FT.mel = false;
    FT.tumbleC = a > 1.05 ? 'tumble_up' : 'tumble_mid';
    flinch = kb < 0.15 ? 1 : kb < 0.3 ? 2 : 3;
    S.hitstop = Math.min(14, Math.floor(3 + m.dmg / 3));
  }
  if (m.thr) FT.stun = Math.round(FT.stun * throwStunMul());
  if (m.bounce) {
    FT.vel.y = Math.max(Math.abs(FT.vel.y), BOUNCE_VY); FT.grounded = false;
    FT.tumble = true; FT.kbHard = false; FT.tumbleC = 'tumble_up';
    if (FT.kbN > 0) { FT.kbDir.copy(FT.vel).normalize(); FT.kbN = Math.floor(FT.vel.length() / KB_DECAY); }
  }
  FT.floored = !!(m.thr && mel && m.a === 270); if (FT.floored) FT.grounded = false;
  if (FT.grounded && FT.vel.y < 0) { FT.vel.y = -FT.vel.y * 0.7; if (FT.kbDir) FT.kbDir.y = -FT.kbDir.y; }
  if (keep && keep.d && keep.n > 0 && (FT.kbN > 0 ? FT.kbN * KB_DECAY : FT.vel.length()) < keep.n * KB_DECAY) {
    FT.vel.copy(keep.v); FT.kbN = keep.n; FT.kbDir.copy(keep.d); FT.hitKb = keep.kb; FT.tumble = keep.tb; FT.kbHard = keep.hd;
  }
  FT.stun0 = keep ? keep.s : 0;
  FT.techQ = false;
  if (S.arena && mel && (FT.hitKb || 0) > KD_LAG_KB && !FT.dying) {
    S.hitstop += KD_LAG;
    const A = FIGHTERS.find(c => c.slot === m.from); if (A && A !== ACTIVE) A.hitstop = Math.max(A.hitstop || 0, S.hitstop);
  }
  if (FT.vel.y > 0.02) FT.grounded = false;
  const rel = m.hy != null ? (m.hy - FT.pos.y) / (CHARS[S.charId].height || 1.72) : 0.55;
  FT.hitClip = FT.grounded && wasGrounded ? 'hitstun_' + flinchHeight(rel) + flinch : 'hitstun_air' + flinch;
  FT.topF = 0;
  if (S.arena && wasDown && !FT.tumble && FT.vel.y < 0.12) { FT.comboBy = m.from ?? -1; FT.vel.set(0, 0, 0); FT.kbN = 0; FT.grounded = true; FT.stun = 0; FT.move = null; setState('downHit'); }
  else if (S.arena) { FT.comboBy = m.from ?? -1; arenaKnock(m); }
  else {
  FT.move = null; FT.charge = 0; FT.comboBy = m.from ?? -1;
  if (m.hx || m.hz) FT.yaw = Math.atan2(-m.hx, -m.hz);
  if (wasDown && !FT.tumble && FT.vel.y < 0.12) { FT.vel.set(0, 0, 0); FT.kbN = 0; FT.grounded = true; FT.stun = 0; setState('downHit'); }
  else setState('hitstun');
  }
  if (S.arena) arenaDamage(m.dmg, m.from, false, m.how);
  voice(FT.tumble ? 'damageFly' : 'damage', 0.6);
  if (mel) hitSpark(m.sp ? _sp.fromArray(m.sp) : v1, mel.el, m.dmg, FT.hitKb, mel.lv);
  else sysFx('sys_hit_normal', v1, { s: 0.6 });
  const tier = m.dmg < 6 ? 'light' : m.dmg < 13 ? 'medium' : 'strong';
  sfx(SOUNDS_COMMON['punch hit ' + tier], 0.5);
  return 'hit';
}
export function beGrabbed(by) {
  if (GRIP.P) grabRelease();
  const H = FIGHTERS.find(c => c.slot === by);
  FT.grabHi = !H || (CHARS[H.charId] && CHARS[H.charId].height || 1.72) >= (CHARS[S.charId].height || 1.72);
  FT.grabBy = by; FT.grabMiss = 0; FT.move = null; FT.vel.set(0, 0, 0); FT.grounded = false; FT.kbN = 0; FT.pumT = 0; FT.mashJ = false;
  setState('grabbed'); voice('damage', 0.4);
}
export function releasedFrom(hx, hz) {
  if (FT.state !== 'grabbed') return;
  const g = groundAt(FT.pos.x, FT.pos.z, FT.pos.y + 0.8, FT.pos.y - 0.6);
  if (!FT.mashJ && g) {
    FT.pos.y = g.y; FT.grounded = true; FT.vel.set((hx || 0) * 0.08, 0, (hz || 0) * 0.08);
    setState('land'); FT.lag = 14; FT.landClip = 'grabbed_release'; FT.landFit = false;
  } else {
    FT.vel.set((hx || 0) * (FT.mashJ ? 0.06 : 0.12), FT.mashJ ? 0.2 : 0.1, (hz || 0) * (FT.mashJ ? 0.06 : 0.12)); FT.grounded = false;
    setState('air'); FT.airAnim = FT.mashJ ? 'escape' : 'fall'; FT.airF = FT.mashJ ? 0 : 99;
  }
  FT.mashJ = false;
}
