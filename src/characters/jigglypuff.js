import { S } from '../state.js';
import { IN, held, took } from '../core/input.js';
import { FT, friction, fwdX, fwdZ, turnToward, setState } from '../fighter/state.js';
import * as THREE from 'three';
import { tryLedge } from '../fighter/recovery.js';
import { charSfx } from '../fighter/sounds.js';
import { RIGS } from '../fighter/rig.js';
import { grabSet } from '../fighter/grabs.js';
import { airDrift, startMove } from '../fighter/actions.js';
import { MU } from '../fighter/melee.js';
import { groundAt } from '../world/collision.js';
import { cmdVar } from '../fighter/events.js';
import { wrap } from '../core/util.js';
import { fromFD as buildMove, nameMoves, pummelFD } from '../fighter/framedata.js';
import { JIGGLYPUFF_FD as FD } from './jigglypuff-frames.js';

RIGS.jigglypuff = { hips: 'joint_02', spine: ['joint_05'], torso: 'joint_05', head: 'joint_11', shL: 'joint_28', elL: 'joint_30', fistL: 'joint_31', shR: 'joint_32', elR: 'joint_34', fistR: 'joint_35', hipL: 'joint_37', knL: 'joint_38', footL: 'joint_40', toeL: 'joint_41', hipR: 'joint_43', knR: 'joint_44', footR: 'joint_46', toeR: 'joint_47' };

export const JIGGLYPUFF_FA = {
  walkAccel: 0.1 * MU, runAccel: 0.085 * MU, wdSpeed: 0.15, jumpH: 0.7 * MU, jumpHMax: 1.35 * MU, djumpH: 0.5 * MU,
  maxJumps: 6, djumps: [1.65, 1.59, 1.47, 1.36, 1.25].map(v => v * MU),
  airCtl: 1.35,
};

const fromFD = (n, o) => buildMove(FD, n, o);
const air = { air: true }, sp = { special: true }, asp = { air: true, special: true, landLag: 20 };
const PR_XD8 = 30;
export const JIGGLYPUFF_MOVES = {
  jab1: fromFD('jab1', { next: ['jab2', 5, 16] }), jab2: fromFD('jab2'),
  dashattack: fromFD('dashattack'),
  ftilt: fromFD('ftilt_m', { angled: ['ftilt_h', 'ftilt_m', 'ftilt_l'] }), ftilt_h: fromFD('ftilt_h'), ftilt_m: fromFD('ftilt_m'), ftilt_l: fromFD('ftilt_l'),
  utilt: fromFD('utilt'), dtilt: fromFD('dtilt'),
  fsmash: fromFD('fsmash_m', { chargeKey: 'smash' }), usmash: fromFD('usmash', { chargeKey: 'usmash' }), dsmash: fromFD('dsmash', { chargeKey: 'smash' }),
  nair: fromFD('nair', air), fair: fromFD('fair', air), bair: fromFD('bair', air), uair: fromFD('uair', air), dair: fromFD('dair', air),
  nspecial: fromFD('nspecial_start', sp), nspecialAir: fromFD('nspecial_start_air', asp),
  nspecialCharge: fromFD('nspecial_roll', { ...sp, clip: 'nspecial_charge', clipHold: 0, hb: [], ev: undefined }), nspecialChargeAir: fromFD('nspecial_roll_air', { ...asp, clip: 'nspecial_charge_air', clipHold: 0, hb: [], ev: undefined }),
  nspecialRoll: fromFD('nspecial_roll', { ...sp, clipHold: 0 }), nspecialRollAir: fromFD('nspecial_roll_air', { ...asp, clipHold: 0 }),
  nspecialHit: fromFD('nspecial_roll_air', { ...asp, clip: 'nspecial_charge_air', clipHold: 0, hb: [], ev: undefined, landLag: PR_XD8 }),
  nspecialEnd: fromFD('nspecial_end', sp), nspecialEndAir: fromFD('nspecial_end_air', { ...asp, helpless: true, helpLag: PR_XD8 }),
  sspecial: fromFD('sspecial', sp), sspecialAir: fromFD('sspecial_air', asp),
  uspecial: fromFD('uspecial', sp), uspecialAir: fromFD('uspecial_air', asp),
  dspecial: fromFD('dspecial', sp), dspecialAir: fromFD('dspecial_air', { ...asp, landLag: 4 }),
};
const M = JIGGLYPUFF_MOVES;
const keep = n => () => { const f = FT.f; startMove(n); FT.f = f; };
for (const [g, a] of [['sspecial', 'sspecialAir'], ['uspecial', 'uspecialAir'], ['dspecial', 'dspecialAir']]) {
  M[g].offEdge = keep(a); M[a].onLand = keep(g);
}

const PR = { x34: 90, x38: 20, x3C: 0.07, x40: 1.3, x4C: 6, x50: 16, x58: 0.1, x5C: 0.5, x68: 0.5, x6C: 4, x78: 0.4, x7C: 0.8,
  x80: 2, x84: 3, velX: -0.13, velY: 1.6, x90: 0.6, x94: 0.8, x98: 1.2, x9C: 32, xA0: 50, xA4: 180, xA8: 3, xAC: 0.21, xB4: 0,
  xB8: 40, xBC: 1.3, xC0: 0.03, xC4: 0.9, xCC: 2, xD0: 0.25, xD4: 0.75, xD8: PR_XD8 };
const U = v => v * MU;
const TAU = Math.PI * 2, D2R = Math.PI / 180;
const SQ_Y = [0.65, 0.7, 0.8, 1], SQ_Z = [1.1, 1.35, 1.3, 1.2];
const normA = () => { FT.prAng = ((FT.prAng % TAU) + TAU) % TAU; };
const fall = () => { FT.vel.y = Math.max(FT.vel.y - U(PR.x3C), -U(PR.x40)); };
const setV = s => { FT.vel.x = fwdX() * U(s); FT.vel.z = fwdZ() * U(s); };
const turnRound = () => { FT.yaw = wrap(FT.yaw + Math.PI); FT.prSpd = -FT.prSpd; };
const stickAlong = () => S.d2 ? IN.x * fwdX() : IN.mag * Math.cos(wrap(Math.atan2(IN.x, IN.z) - FT.yaw));
const steer = () => { if (!S.d2 && IN.mag > 0.5 && stickAlong() >= -PR.x68) turnToward(Math.atan2(IN.x, IN.z), 0.05); };
function rollSfx(rev) {
  normA(); const a = FT.prAng, p = FT.prPrev;
  if (p == null || (rev ? a > p : a < p)) charSfx(FT.grounded ? '250064' : '250067');
  FT.prPrev = a;
}
const squash = () => { FT.prSqI = FT.prSq >= 0 && FT.prSq < 4 ? FT.prSq++ : -1; };
function rollHit() {
  const m = FT.move, sp = Math.abs(FT.prSpd);
  if (++FT.prRe >= PR.x9C && !m.hb[0].off) { FT.hit.clear(); FT.prRe = 0; }
  m.hb[0].off = sp < PR.xCC;
  m.hb[0].dmg = Math.max(1, Math.trunc(PR.x84 * (PR.x80 + sp)));
}
function rollEnd(air) {
  const sq = FT.prSq;
  if (air) { startMove('nspecialEndAir'); FT.vel.x *= PR.x90; FT.vel.z *= PR.x90; FT.vel.y *= PR.x94; }
  else { startMove('nspecialEnd'); FT.vel.x *= PR.x90; FT.vel.z *= PR.x90; FT.vel.y = 0; }
  FT.prSq = sq;
}
function rollSpin(delta, air) {
  const old = FT.prAng; FT.prAng += delta; normA();
  if (--FT.prX0 > 0) return false;
  const a = FT.prAng;
  if (a > Math.PI / 2 && a < Math.PI * 1.5 && (delta > 0 ? a > Math.PI && old < Math.PI : a < Math.PI && old > Math.PI)) { FT.prX0 = 0; rollEnd(air); return true; }
  return false;
}
function wallBounce() {
  if (FT.wallHitT == null || FT.wallHitT < FT.t - 1 || FT.prWall === FT.wallHitT) return;
  const d = fwdX() * FT.wallHx + fwdZ() * FT.wallHz;
  if (d * Math.sign(FT.prSpd || 1) > -0.3) return;
  FT.prWall = FT.wallHitT;
  FT.prChg = Math.max(0, FT.prChg * PR.xD4); FT.prX18 *= PR.xD4; FT.prSpd *= PR.xD4;
  const fx = fwdX() - 2 * d * FT.wallHx, fz = fwdZ() - 2 * d * FT.wallHz; FT.yaw = Math.atan2(fx, fz);
  FT.prSpd = Math.abs(FT.prSpd); setV(FT.prSpd);
  charSfx('250070');
}
function rollStart() {
  FT.prX0 = PR.x34; FT.prSq = -1; FT.prSqI = -1; FT.prRe = 0; FT.prAng = 0; FT.prPrev = null; FT.prChg = PR.xA0;
  FT.prFull = 0; FT.prPh = 0; FT.prSpd = 0; FT.prX18 = 0; FT.prTv = 0; FT.prTa = 0; FT.prWall = null;
}
const keepF = n => { const f = FT.f, sq = FT.prSq; startMove(n); FT.f = f; FT.prSq = sq; };
M.nspecial.tick = f => { if (f === 1) rollStart(); FT.vel.set(0, 0, 0); return true; };
M.nspecialAir.tick = f => { if (f === 1) rollStart(); fall(); return true; };
M.nspecial.then = () => 'nspecialCharge'; M.nspecialAir.then = () => 'nspecialChargeAir';
M.nspecial.offEdge = () => keepF('nspecialAir'); M.nspecialAir.onLand = () => keepF('nspecial');
for (const s of ['', 'Air']) {
  M['nspecialCharge' + s].tick = f => {
    if (f === 1) { FT.vel.x = 0; FT.vel.z = 0; }
    rollSfx(false);
    FT.prChg += PR.xA8;
    if (FT.prChg >= PR.xA4) { FT.prChg = PR.xA4; if (!FT.prFull) FT.lcFlash = 8; FT.prFull = 1; }
    FT.prAng += FT.prChg * PR.xAC * D2R; normA();
    if (FT.grounded) FT.vel.set(0, 0, 0); else fall();
    if (!held('spec')) { startMove(FT.grounded ? 'nspecialRoll' : 'nspecialRollAir'); FT.prPh = 0; charSfx('250073'); }
    return true;
  };
}
M.nspecialCharge.offEdge = () => keepF('nspecialChargeAir'); M.nspecialChargeAir.onLand = () => keepF('nspecialCharge');
const RO_CANCEL = Math.round(PR.x34 * 0.25);
function rollJump() {
  if (!FT.prFull || FT.f < RO_CANCEL || !took('jump')) return false;
  const vx = FT.vel.x, vz = FT.vel.z;
  FT.vel.y = S.FA.fullHop; FT.vel.x = vx; FT.vel.z = vz; FT.grounded = false; FT.jumps = S.FA.maxJumps - 1; FT.ff = false;
  setState('air'); FT.airAnim = 'jump'; FT.airF = 0;
  return true;
}
M.nspecialRoll.tick = () => {
  if (rollJump()) return true;
  if (FT.prPh === 1) return turnTick(false);
  rollSfx(false); squash(); rollHit();
  if (rollSpin(FT.prChg * D2R * 0.2 * PR.x98, false)) return true;
  if (stickAlong() < -PR.x68) {
    FT.prPh = 1; FT.prTv = FT.prSpd; FT.prTa = -0.05 * FT.prSpd; FT.prX24 = 0; charSfx('250073');
    return turnTick(true);
  }
  steer();
  FT.prSpd = Math.min(PR.x4C, PR.x50, PR.xC0 * (FT.prChg - PR.xB8)); FT.prX18 = Math.abs(FT.prSpd);
  setV(FT.prSpd); FT.vel.y = 0;
  FT.prChg -= PR.xB4;
  if (FT.prChg < PR.xB8) { rollEnd(false); return true; }
  wallBounce();
  return true;
};
function turnTick(first) {
  if (!first) {
    rollSfx(true); squash();
    FT.prAng += 0.2 * PR.x6C * -1; normA();
    if (--FT.prX0 <= 0) { FT.prX0 = 0; turnRound(); rollEnd(false); return true; }
  }
  FT.prX24++;
  FT.prSpd += PR.xC4 * FT.prTa;
  setV(FT.prSpd); FT.vel.y = 0;
  FT.move.hb[0].off = true;
  if (FT.prTv > 0 ? FT.prSpd < 0 : FT.prSpd > 0) if (Math.abs(FT.prSpd) >= Math.abs(FT.prTv * PR.xD0)) {
    turnRound(); FT.prPh = 0; FT.prRe = 0; FT.hit.clear();
  }
  return true;
}
M.nspecialRollAir.tick = () => {
  if (FT.prPh === 1) return airTurnTick();
  rollSfx(false); squash(); rollHit();
  if (rollSpin(PR.xBC * FT.prChg * D2R * 0.2 * PR.x98, true)) return true;
  steer();
  let v = PR.xC0 * (FT.prChg - PR.xB8); v -= v > 0 ? PR.x58 : -PR.x58;
  if (Math.abs(v) < PR.x5C) v = v < 0 ? -PR.x5C : PR.x5C;
  FT.prSpd = v; FT.prX18 = Math.abs(v); setV(v); fall();
  FT.prChg -= PR.xB4;
  if (FT.prChg < PR.xB8) { rollEnd(true); return true; }
  wallBounce();
  if (FT.vel.y <= 0 && tryLedge()) return true;
  return true;
};
function airTurnTick() {
  rollSfx(true); squash();
  FT.prAng += PR.xBC * 0.2 * PR.x6C * -1; normA();
  if (--FT.prX0 <= 0) {
    FT.prX0 = 0; turnRound(); rollEnd(true); FT.vel.x *= PR.x90; FT.vel.z *= PR.x90; FT.vel.y = 0; return true;
  }
  let v = FT.prSpd; v -= v > 0 ? PR.x58 : -PR.x58;
  if (Math.abs(v) < PR.x5C) v = v < 0 ? -PR.x5C : PR.x5C;
  FT.prSpd = v; setV(v); fall();
  FT.move.hb[0].off = true;
  return true;
}
M.nspecialRoll.offEdge = () => keepF('nspecialRollAir');
M.nspecialRollAir.onLand = vy => {
  if (FT.prPh === 1) { keepF('nspecialRoll'); setV(FT.prSpd); return; }
  const b = Math.abs(vy / MU * PR.x78);
  if (b < PR.x7C) { keepF('nspecialRoll'); FT.prSpd = FT.prX18; setV(FT.prSpd); }
  else {
    FT.grounded = false; FT.vel.y = U(b);
    if (stickAlong() < -PR.x68) FT.yaw = wrap(FT.yaw + Math.PI);
    else if (!S.d2 && IN.mag > PR.x68) FT.yaw = Math.atan2(IN.x, IN.z);
    FT.prSpd = FT.prX18; setV(FT.prSpd);
  }
  FT.prSq = 0;
};
for (const n of ['nspecialRoll', 'nspecialRollAir']) M[n].onHit = () => {
  if (FT.prPh === 1) return;
  FT.prX0 -= PR.x38;
  const v = FT.prSpd * PR.velX;
  FT.grounded = false; startMove('nspecialHit'); setV(v); FT.vel.y = U(PR.velY);
  charSfx('250070');
};
M.nspecialHit.tick = () => {
  squash(); FT.prAng += PR.xBC * 0.2 * PR.x6C * -1; normA();
  if (FT.vel.y <= -U(PR.x40)) airDrift(1);
  fall(); return true;
};
M.nspecialEnd.tick = () => { squash(); friction(S.FA.friction); return true; };
M.nspecialEndAir.tick = () => { squash(); fall(); return true; };
M.nspecialEnd.offEdge = () => { keepF('nspecialEndAir'); FT.vel.x *= PR.x90; FT.vel.z *= PR.x90; FT.vel.y *= PR.x94; };
M.nspecialEndAir.onLand = () => { keepF('nspecialEnd'); FT.vel.x *= PR.x90; FT.vel.z *= PR.x90; FT.vel.y = 0; };
const _e = new THREE.Euler();
function rollPose(G, spin) {
  const yr = G._prY || (G._prY = G.model.getObjectByName('joint_03')), top = G._prT || (G._prT = G.model.getObjectByName('joint_00'));
  if (!yr || !top) return;
  if (!G._prS) G._prS = top.scale.clone();
  if (spin) { _e.setFromQuaternion(yr.quaternion, 'ZYX'); _e.x = FT.prAng; yr.quaternion.setFromEuler(_e); }
  const i = FT.prSqI; top.scale.set(G._prS.x, G._prS.y * (i >= 0 ? SQ_Y[i] : 1), G._prS.z * (i >= 0 ? SQ_Z[i] : 1));
  const y0 = top.position.y, sl = FT.grounded && spin ? floorSlope() : 0;
  if (sl) top.position.y += ROLL_R * (Math.sqrt(1 + sl * sl) - 1) / G.model.scale.y;
  G.posed = () => { top.scale.copy(G._prS); top.position.y = y0; };
}
const ROLL_R = 0.42;
function floorSlope() {
  const p = FT.pos, d = 0.25, h = (x, z) => { const g = groundAt(p.x + x, p.z + z, p.y + 0.5, p.y - 0.5); return g ? g.y : p.y; };
  return Math.min(1.5, Math.hypot(h(d, 0) - h(-d, 0), h(0, d) - h(0, -d)) / (2 * d));
}
for (const n of ['nspecialCharge', 'nspecialChargeAir', 'nspecialRoll', 'nspecialRollAir', 'nspecialHit']) M[n].pose = G => rollPose(G, true);
for (const n of ['nspecialEnd', 'nspecialEndAir']) M[n].pose = G => rollPose(G, false);
for (const n of ['nspecialCharge', 'nspecialChargeAir', 'nspecialRoll', 'nspecialRollAir', 'nspecialHit']) M[n].total = M[n].iasa = 1e9;
for (const n of ['nspecialRoll', 'nspecialRollAir']) { M[n].iasa = RO_CANCEL; M[n].keepStick = true; M[n].hugs = true; }
for (const n of ['nspecialRoll', 'nspecialRollAir']) M[n].hb.forEach((h, i) => { h.f = [1, 1e9]; if (i) h.off = true; });

const airPhys = () => { FT.vel.y = Math.max(FT.vel.y - S.FA.gravity, -S.FA.terminal); friction(S.FA.airFriction); return true; };
const stickY = () => S.d2 ? IN.y : held('up') ? 1 : held('down') ? -1 : 0;
M.sspecialAir.tick = () => {
  if (cmdVar(0)) {
    FT.cmd0 = 0;
    const y = stickY(), a = Math.max(0, Math.min(Math.abs(y), 0.5) - 0.1) * (y < 0 ? -1 : 1) * 20 / (0.5 - 0.1) * D2R;
    setV(2.2 * Math.cos(a)); FT.vel.y = U(2.2 * Math.sin(a));
  }
  switch (cmdVar(1)) {
    case 0: return airPhys();
    case 1: FT.vel.multiplyScalar(0.92); return true;
    default: return false;
  }
};
M.uspecialAir.tick = M.dspecialAir.tick = airPhys;
{ const t = M.uspecialAir.tick; M.uspecialAir.tick = () => { if (FT.vel.y <= 0 && tryLedge()) return true; return t(); }; }

Object.assign(JIGGLYPUFF_MOVES, grabSet({
  grab: fromFD('grab'), dashgrab: fromFD('dashgrab', { fric: 0.45 }),
  pummel: pummelFD(FD),
  fthrow: fromFD('fthrow', { grip: 'fistR' }), bthrow: fromFD('bthrow', { grip: 'fistR' }),
  uthrow: fromFD('uthrow', { grip: 'fistR' }), dthrow: fromFD('dthrow', { grip: 'fistR', slam: true }),
}));
for (const [n, f] of Object.entries({ fthrow: 10, bthrow: 25, uthrow: 8, dthrow: 63 })) M[n].throw.f = Math.min(f, M[n].total - 1);
nameMoves(JIGGLYPUFF_MOVES);
export const JIGGLYPUFF_ROOTV = {};
