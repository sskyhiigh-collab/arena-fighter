import { S } from '../state.js';
import { wrap } from '../core/util.js';
import { voice } from './sounds.js';
import { BUF, IN, held, took } from '../core/input.js';
import { CUR, FT, friction, say, setState } from './state.js';
import { clipLen, clipStep } from './clips.js';
import { STAGE_R } from '../world/stage.js';
import { D2, Z2 } from '../world/stage2d.js';
import { CHARS } from './registry.js';
import { ACTIVE, FIGHTERS } from './context.js';
import { startMove, startRoll } from './actions.js';
import { boxes, fromFD } from './framedata.js';
import { STAND } from './poses.js';
import { footFx } from './ultfx.js';

const SEG = Math.PI / 4, APO3 = STAGE_R * Math.cos(Math.PI / 8), HALF3 = STAGE_R * Math.sin(Math.PI / 8);
let APO = APO3, HALF = HALF3, CZ = 0;
const setEdges = () => { APO = S.d2 ? D2.edge : APO3; HALF = S.d2 ? 1.2 : HALF3; CZ = S.d2 ? Z2 : 0; };
const height = () => CHARS[S.charId].height || 1.72;
function edgeOf(x, z) {
  if (S.d2) return { phi: x < 0 ? -Math.PI / 2 : Math.PI / 2, d: Math.abs(x), t: 0 };
  const phi = Math.round(Math.atan2(x, z) / SEG) * SEG, nx = Math.sin(phi), nz = Math.cos(phi);
  return { phi, d: x * nx + z * nz, t: x * nz - z * nx };
}
const own = n => clipLen(n) > 0;
const slowly = () => FT.pct >= 100;
function ledgePos(u) {
  const s = u * u * (3 - 2 * u), d = APO + (own('ledge_hang') ? 0.05 : 0.32) * (1 - s) - 0.55 * s, y = -height() * 0.82 * (1 - s);
  const nx = Math.sin(FT.ledgePhi), nz = Math.cos(FT.ledgePhi);
  FT.pos.set(nx * d + nz * FT.ledgeT, y, CZ + nz * d - nx * FT.ledgeT);
}
export function tryLedge() {
  if (FT.grounded || FT.vel.y > 0 || FT.ledgeCD > 0) return false;
  setEdges();
  const e = edgeOf(FT.pos.x, FT.pos.z), h = height();
  if (Math.abs(e.t) > HALF - 0.3 || e.d < APO - 0.3 || e.d > APO + 0.9 + h * 0.15) return false;
  if (FT.pos.y > -0.15 || FT.pos.y < -h * 1.15) return false;
  for (const C of FIGHTERS) if (C !== ACTIVE && C.ft.state === 'ledge' && Math.abs(C.ft.ledgePhi - e.phi) < 0.01 && Math.abs(C.ft.ledgeT - e.t) < 1.5) return false;
  FT.ledgePhi = e.phi; FT.ledgeT = Math.max(-HALF + 0.5, Math.min(HALF - 0.5, e.t));
  voice('ledge', 0.5); setState('ledge'); FT.move = null; FT.vel.set(0, 0, 0); FT.kbN = 0; FT.yaw = e.phi + Math.PI;
  FT.jumps = S.FA.maxJumps; FT.sideUsed = FT.lwOff = false; FT.ff = false;
  FT.ledgeInv = FT.ledgeFresh === false ? 0 : 30; FT.ledgeFresh = false;
  ledgePos(0); say('Ledge');
  return true;
}
function drop() { setState('air'); FT.airAnim = 'fall'; FT.airF = 99; FT.ledgeCD = 30; FT.vel.set(0, 0, 0); }
function climb(kind) { FT.climb = kind; FT.climbClip = null; FT.climbN = kind === 'stand' ? 30 : kind === 'attack' ? 20 : 16; setState('ledgeClimb'); }
function onLedgeTop(back = 0) {
  const nx = Math.sin(FT.ledgePhi), nz = Math.cos(FT.ledgePhi), d = APO - 0.05 - back;
  FT.pos.set(nx * d + nz * FT.ledgeT, 0, CZ + nz * d - nx * FT.ledgeT); FT.vel.set(0, 0, 0);
}
function clipClimb(kind, c) {
  if (!own(c)) return false;
  onLedgeTop(); FT.climb = kind; FT.climbClip = c; FT.climbN = clipLen(c); FT.slowLedge = slowly(); setState('ledgeClimb');
  return true;
}
function ledgeAttack() {
  const n = slowly() && own('ledge_attack_slow') ? 'ledgeAttackSlow' : 'ledgeAttack';
  if (!own(n === 'ledgeAttack' ? 'ledge_attack' : 'ledge_attack_slow')) return false;
  const C = S.GLB.clips[n === 'ledgeAttack' ? 'ledge_attack' : 'ledge_attack_slow'], v = C.hip ? C.hip.v : [];
  let z = C.h0[2]; for (let i = 2; i < v.length; i += 3) z = Math.min(z, v[i]);
  onLedgeTop((C.h0[2] - z) * S.GLB.model.scale.x + 0.03); FT.grounded = true; FT.ledgeCD = 0; FT.ledgeFresh = true; startMove(n);
  return true;
}
export function ledgeTick(f) {
  setEdges();
  FT.vel.set(0, 0, 0); ledgePos(0);
  if (f < 8) return;
  const toward = S.d2 && (IN.y || 0) > 0.6 ? 1 : IN.mag > 0.5 ? Math.cos(wrap(IN.ang - (FT.ledgePhi + Math.PI))) : 0;
  const sl = slowly() ? '_slow' : '';
  if (took('jump')) {
    if (clipClimb('jump', 'ledge_jump' + sl + '_1')) return;
    ledgePos(0.35); setState('air'); FT.airAnim = 'jump'; FT.airF = 0; FT.jumps = S.FA.maxJumps - 1; FT.ledgeCD = 20;
    FT.vel.set(-Math.sin(FT.ledgePhi) * 0.06, S.FA.fullHop, -Math.cos(FT.ledgePhi) * 0.06); footFx('sys_dash_smoke');
  }
  else if (took('atk') || took('smash')) { if (!ledgeAttack()) climb('attack'); }
  else if (took('shield')) { if (!clipClimb('roll', 'ledge_roll' + sl)) climb('roll'); }
  else if (took('crouch') || took('down') || toward < -0.6) drop();
  else if (toward > 0.6 || took('up')) { if (!clipClimb('stand', 'ledge_getup' + sl)) climb('stand'); }
  else if (f > 300) drop();
}
export function climbTick(f) {
  if (FT.climbClip) {
    const d = clipStep(FT.climbClip, f); FT.vel.set(0, 0, 0); FT.pos.x += d[0]; FT.pos.z += d[1];
    if (f < FT.climbN) return;
    FT.grounded = true; FT.ledgeCD = 0; FT.ledgeFresh = true; FT.climbClip = null;
    if (FT.climb !== 'jump') { setState('idle'); return; }
    setState('air'); FT.grounded = false; FT.airAnim = FT.slowLedge ? 'ledgejumpslow' : 'ledgejump'; FT.airF = 0;
    FT.jumps = S.FA.maxJumps - 1; FT.ledgeCD = 20;
    FT.vel.set(-Math.sin(FT.ledgePhi) * 0.06, S.FA.fullHop, -Math.cos(FT.ledgePhi) * 0.06); footFx('sys_dash_smoke');
    return;
  }
  FT.vel.set(0, 0, 0); ledgePos(Math.min(1, f / FT.climbN));
  if (f < FT.climbN) return;
  FT.pos.y = 0; FT.grounded = true; FT.ledgeCD = 0; FT.ledgeFresh = true;
  const inward = FT.ledgePhi + Math.PI;
  if (FT.climb === 'attack') startMove('ledgeAttack');
  else if (FT.climb === 'roll') { FT.yaw = inward; FT.rollDir = inward; FT.rollFlip = 1; FT.rollEnd = inward + Math.PI; FT.rollClip = null; setState('roll'); }
  else setState('idle');
}

const TECH = 20;
const TECH_IN_INV = 16;
const teched = () => FT.t - (FT.techAt ?? -999) <= TECH;
function clipRoll(base, suf = '', back = false) {
  const ang = back ? FT.yaw + Math.PI : IN.ang, fwd = !back && Math.cos(wrap(ang - FT.yaw)) >= 0;
  const c = base + (fwd ? 'forward' : 'back') + suf; if (!own(c)) return false;
  const yaw = fwd ? ang : ang + Math.PI; CUR.spin += wrap(FT.yaw - yaw); FT.yaw = yaw;
  FT.rollClip = c; FT.rollDir = ang; FT.rollFlip = fwd ? 1 : -1; FT.rollEnd = yaw; setState('roll');
  return true;
}
export function hitGround(vy) {
  FT.kbN = 0; FT.jumps = S.FA.maxJumps; FT.ledgeFresh = true; FT.floored = false;
  const q = FT.techQ; FT.techQ = false;
  if (!FT.hDown && (teched() || S.arena && (held('dodge') || q))) {
    FT.grounded = true; FT.vel.set(0, 0, 0); FT.techAt = -999; say('Tech!');
    voice('tech', 0.5);
    if (S.arena) {
      BUF.dodge = 0; FT.atkLock = 0; FT.stun = 0; FT.techD = 0;
      if (IN.mag > 0.5) {
        const a0 = IN.ang, q = Math.PI / 2; FT.yaw = IN.ay; IN.ang = IN.ay + Math.round(wrap(IN.ang - IN.ay) / q) * q;
        if (!clipRoll('tech_roll_')) startRoll();
        IN.ang = a0;
      } else { setState('tech'); FT.inv = Math.max(FT.inv || 0, TECH_IN_INV); }
      return true;
    }
    if (IN.mag > 0.5) { if (!clipRoll('tech_roll_')) startRoll(); } else setState('tech');
    return true;
  }
  if (FT.tumble || -vy > 0.12) {
    FT.downU = FT.vel.x * Math.sin(FT.yaw) + FT.vel.z * Math.cos(FT.yaw) <= 0;
    FT.grounded = true; FT.vel.set(FT.vel.x * 0.3, 0, FT.vel.z * 0.3); FT.downStick = IN.mag < 0.3;
    setState('down'); footFx('sys_down_smoke');
    return true;
  }
  return false;
}
export function wallTech(ceiling) {
  if (FT.floored) return false;
  if (FT.state !== 'hitstun' && !(FT.state === 'air' && FT.airAnim === 'tumble') || !teched()) return false;
  FT.vel.set(0, ceiling ? -0.02 : 0, 0); FT.kbN = 0; FT.techAt = -999; FT.inv = Math.max(FT.inv, TECH);
  setState('air'); FT.airAnim = ceiling ? 'techceil' : 'techwall'; FT.airF = 0; say(ceiling ? 'Ceiling tech!' : 'Wall tech!');
  return true;
}
export function downTick(f) {
  friction(S.FA.friction * 2);
  if (FT.hDown) return;
  if (IN.mag < 0.3) FT.downStick = true;
  if (f < 26) return;
  const u = FT.downU ? '_up' : '_down';
  if (took('atk') || took('smash')) startMove(FT.downU ? 'getupAttackUp' : 'getupAttackDown');
  else if (took('shield') || FT.downStick && IN.mag > 0.6) {
    if (IN.mag > 0.6) { if (!clipRoll('getup_roll_', u)) startRoll(); }
    else if (!clipRoll('getup_roll_', u, true)) { FT.rollDir = FT.yaw + Math.PI; FT.rollFlip = -1; FT.rollEnd = FT.yaw; FT.rollClip = null; setState('roll'); }
  }
  else if (took('jump') || took('up') || f > 26 + 120) { FT.resetUp = false; setState('getup'); }
}
export function recoveryIntangible() {
  const s = FT.state, f = FT.f, m = FT.move;
  return s === 'ledge' && f <= (FT.ledgeInv || 0) || s === 'ledgeClimb' || s === 'tech' && f <= TECH || s === 'getup' && f <= 22 && !FT.resetUp
    || (s === 'attack' || s === 'aerial') && m && m.intang && f >= m.intang[0] && f <= m.intang[1];
}
const H = (x, dmg) => ({ bone: 0, x, y: 6, z: 0, size: 6, damage: dmg, angle: 361, baseKb: 80, kbGrowth: 50, weightDepKb: 0, element: 'normal', shieldDamage: 0, sfx: 33, hitGrounded: true, hitAirborne: true, hitboxInteraction: 3 });
const mk = (clip, clipAlt, total, hitFrames, intang) => ({ clip, clipAlt, total, iasa: total, hb: boxes({ hitFrames }).hb, keys: [[0, { ...STAND }]], intang, lagSet: true });
function fdOr(FD, n, alt) {
  const d = FD && FD[n]; if (!d || !d.hitFrames || !d.hitFrames.length) return alt;
  const m = fromFD(FD, n), h0 = m.hb.reduce((a, h) => Math.min(a, h.f[0]), 99); m.intang = [1, h0 - 1];
  return m;
}
const getupHits = [{ start: 16, end: 18, hitboxes: [H(8, 6)] }, { start: 22, end: 24, hitboxes: [H(-8, 6)] }];
export const recoveryMoves = FD => ({
  getupAttackUp: fdOr(FD, 'getup_attack_up', mk('getup_attack_up', 'dsmash', 50, getupHits, [1, 22])),
  getupAttackDown: fdOr(FD, 'getup_attack_down', mk('getup_attack_down', 'dsmash', 50, getupHits, [1, 22])),
  ledgeAttack: fdOr(FD, 'ledge_attack', mk('ledge_attack', 'ftilt_m', 40, [{ start: 10, end: 14, hitboxes: [H(9, 8)] }], [1, 12])),
  ledgeAttackSlow: fdOr(FD, 'ledge_attack_slow', mk('ledge_attack_slow', 'ftilt_m', 40, [{ start: 10, end: 14, hitboxes: [H(9, 8)] }], [1, 12])),
});
