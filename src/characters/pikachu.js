import { quickAttackFx, thunderCloud } from '../fighter/efspawn.js';
import { S } from '../state.js';
import { IN, held, took } from '../core/input.js';
import { FT, friction, fwdX, fwdZ, setState } from '../fighter/state.js';
import { RIGS } from '../fighter/rig.js';
import * as THREE from 'three';
import { grabSet } from '../fighter/grabs.js';
import { startMove } from '../fighter/actions.js';
import { MU } from '../fighter/melee.js';
import { arenaAimDir } from '../arena/arena.js';
import { fromFD as buildMove, nameMoves, pummelFD } from '../fighter/framedata.js';
import { fireItemShot } from '../fighter/projectiles.js';
import { cmdVar } from '../fighter/events.js';
import { charSfx, voice } from '../fighter/sounds.js';
import { PIKACHU_FD as FD } from './pikachu-frames.js';

RIGS.pikachu = { hips: 'joint_02', spine: ['joint_05'], torso: 'joint_05', head: 'joint_14', shL: 'joint_07', elL: 'joint_09', fistL: 'joint_10', shR: 'joint_23', elR: 'joint_25', fistR: 'joint_26', hipL: 'joint_32', knL: 'joint_33', footL: 'joint_35', toeL: 'joint_36', hipR: 'joint_40', knR: 'joint_41', footR: 'joint_43', toeR: 'joint_44' };
export const PIKACHU_FA = { walkAccel: 0.1 * MU, runAccel: 0.06 * MU, wdSpeed: 0.24, jumpH: 0.8 * MU, jumpHMax: 1.8 * MU, djumpH: 0.8 * MU, maxJumps: 2 };

const U = v => v * MU;
const fromFD = (n, o) => buildMove(FD, n, o);
const air = { air: true }, sp = { special: true }, asp = { air: true, special: true, landLag: 10 };
export const PIKACHU_MOVES = {
  jab1: fromFD('jab1'),
  dashattack: fromFD('dashattack'),
  ftilt: fromFD('ftilt_m', { angled: ['ftilt_h', 'ftilt_m', 'ftilt_l'] }), ftilt_h: fromFD('ftilt_h'), ftilt_m: fromFD('ftilt_m'), ftilt_l: fromFD('ftilt_l'),
  utilt: fromFD('utilt'), dtilt: fromFD('dtilt'),
  fsmash: fromFD('fsmash_m', { chargeKey: 'smash' }), usmash: fromFD('usmash', { chargeKey: 'usmash' }), dsmash: fromFD('dsmash', { chargeKey: 'smash' }),
  nair: fromFD('nair', air), fair: fromFD('fair', air), bair: fromFD('bair', air), uair: fromFD('uair', air), dair: fromFD('dair', air),
  nspecial: fromFD('nspecial', sp), nspecialAir: fromFD('nspecial_air', asp),
  sspecial: fromFD('sspecial_start', sp), sspecialAir: fromFD('sspecial_start_air', asp),
  sspecialHold: fromFD('sspecial_hold', { ...sp, hb: [], clipLoop: true }), sspecialHoldAir: fromFD('sspecial_hold_air', { ...asp, hb: [], clipLoop: true }),
  sspecialGo: fromFD('sspecial', sp), sspecialGoAir: fromFD('sspecial_air', asp),
  sspecialFly: fromFD('sspecial_ground', asp),
  sspecialEnd: fromFD('sspecial_end', sp), sspecialEndAir: fromFD('sspecial_end_air', asp),
  uspecial: fromFD('uspecial_start', sp), uspecialAir: fromFD('uspecial_start_air', asp),
  uspecialEnd: fromFD('uspecial_end', sp), uspecialEndAir: fromFD('uspecial_end_air', { ...asp, helpless: true, landLag: 24 }),
  dspecial: fromFD('dspecial_start', sp), dspecialAir: fromFD('dspecial_start_air', asp),
  dspecialLoop: fromFD('dspecial_loop', { ...sp, clipLoop: true }), dspecialLoopAir: fromFD('dspecial_loop_air', { ...asp, clipLoop: true }),
  dspecialHit: fromFD('dspecial_loop2', { ...sp, clipLoop: true }), dspecialHitAir: fromFD('dspecial_loop2_air', { ...asp, clipLoop: true }),
  dspecialEnd: fromFD('dspecial_end', sp), dspecialEndAir: fromFD('dspecial_end_air', asp),
};
const M = PIKACHU_MOVES;
const keep = n => () => { const f = FT.f; startMove(n); FT.f = f; };
const _o = new THREE.Vector3(), _d = new THREE.Vector3();
const aimOr = (dx, dy) => { if (!(S.arena && arenaAimDir(_o, _d))) _d.set(fwdX() * dx, dy, fwdZ() * dx); _d.y = Math.min(_d.y, dy); return _d.normalize(); };

function jolt(ox, oy, d) {
  if (cmdVar(0) !== 1) return;
  FT.cmd0 = 0; if (FT.cmd1) return; FT.cmd1 = 1;
  _o.set(FT.pos.x + fwdX() * U(ox), FT.pos.y + U(oy), FT.pos.z + fwdZ() * U(ox));
  fireItemShot(8, _o, d ? aimOr(1, 0) : aimOr(Math.cos(0.698), -Math.sin(0.698)), d);
  charSfx('240076');
}
M.nspecial.tick = () => { jolt(6, 2, 1); return false; };
M.nspecialAir.tick = () => { jolt(3, 2, 0); return false; };
M.nspecial.arenaMob = true; M.nspecial.mobK = 1;
M.nspecial.offEdge = keep('nspecialAir'); M.nspecialAir.onLand = () => { keep('nspecial')(); FT.vel.y = 0; };
const SB = { slow: 1.25, f0: 0.02, max: 90, dmg: 4, dmgK: 0.2778, v: 1.4, vK: 0.01667, up: 0.8, g0: 0.01, tv: 1, end: 1.5, f1: 0.05, g1: 0.1 };
const sbAir = () => { FT.vel.y = Math.max(FT.vel.y - S.FA.gravity, -S.FA.terminal); friction(S.FA.airFriction); return true; };
for (const s of ['', 'Air']) {
  M['sspecial' + s].tick = f => {
    if (f === 1) { FT.pkC = 0; FT.vel.x /= SB.slow; FT.vel.z /= SB.slow; if (s) FT.vel.y = 0; }
    friction(U(SB.f0)); if (s) FT.vel.y = 0;
    return true;
  };
  M['sspecial' + s].then = () => { voice(['240064']); charSfx('240088'); return 'sspecialHold' + s; };
  M['sspecialHold' + s].total = M['sspecialHold' + s].iasa = 1e9;
  M['sspecialHold' + s].tick = () => {
    if (S.arena) FT.yaw = IN.ay;
    if (++FT.pkC > SB.max || !held('spec')) { startMove('sspecialGo' + (FT.grounded ? '' : 'Air')); return true; }
    return s ? sbAir() : false;
  };
  M['sspecialGo' + s].tick = () => {
    if (cmdVar(0)) {
      const c = FT.pkC || 0, v = U(SB.vK * c + SB.v);
      voice(['240067']); charSfx('240094');
      FT.grounded = false; startMove('sspecialFly');
      FT.vel.set(fwdX() * v, U(0.5 * SB.up + SB.up * (0.5 * c / SB.max)), fwdZ() * v);
      for (const h of M.sspecialFly.hb) h.dmg = Math.trunc(c * SB.dmgK + SB.dmg);
      return true;
    }
    return s ? sbAir() : false;
  };
}
M.sspecial.offEdge = keep('sspecialAir'); M.sspecialAir.onLand = keep('sspecial');
M.sspecialHold.offEdge = keep('sspecialHoldAir'); M.sspecialHoldAir.onLand = keep('sspecialHold');
M.sspecialGo.offEdge = keep('sspecialGoAir'); M.sspecialGoAir.onLand = keep('sspecialGo');
M.sspecialFly.hb = M.sspecialGo.hb.map(h => ({ ...h, f: [1, 1e9] }));
const sbEnd = air => { FT.vel.x /= SB.end; FT.vel.z /= SB.end; startMove(air ? 'sspecialEndAir' : 'sspecialEnd'); if (!air) FT.vel.y = 0; };
M.sspecialFly.tick = () => {
  if (FT.wallHitT >= FT.t - 1) { sbEnd(true); return true; }
  FT.vel.y = Math.max(FT.vel.y - U(cmdVar(0) ? SB.g1 : SB.g0), -U(SB.tv));
  if (cmdVar(0)) friction(U(SB.f1));
  return true;
};
M.sspecialFly.then = () => { FT.vel.x /= SB.end; FT.vel.z /= SB.end; return 'sspecialEndAir'; };
M.sspecialFly.onLand = () => sbEnd(false);
M.sspecialFly.onHit = () => { FT.vel.x = 0; FT.vel.z = 0; if (FT.vel.y >= 0) FT.vel.y = 0; sbEnd(true); };
M.sspecialEnd.tick = () => { friction(U(SB.f1)); return true; };
M.sspecialEndAir.tick = () => { FT.vel.y = Math.max(FT.vel.y - U(SB.g1), -S.FA.terminal); friction(U(SB.f1)); return true; };
M.sspecialEndAir.onLand = () => { FT.vel.x /= SB.end; FT.vel.z /= SB.end; startMove('sspecialEnd'); };
M.sspecialEnd.offEdge = () => { setState('air'); FT.airAnim = 'fall'; FT.airF = 99; };
const QA = { hang: 10, g: 0.0267, zipF: 5, dead: 0.5, mul: 4.0, add: 5.9, second: 0.9, drift: 0.6, keep: 0.1, turn: 38, lag: 24, tapEnd: 14 };
const qaTap = () => took('ab3') || took('specUp');
M.uspecialZip = { ...fromFD('uspecial_start2', { ...asp }), total: QA.zipF, iasa: QA.zipF, sndAs: 'uspecial2' };
M.uspecialEndAir.helpless = true; M.uspecialEndAir.landLag = QA.lag;
function qaDir() {
  let mag = Math.min(1, IN.mag || 0), th, yaw = FT.yaw;
  if (S.arena) { mag = 1; yaw = IN.ay; th = Math.max(-0.5, Math.min(Math.PI / 2, (IN.ap || 0) + 0.35)); }
  else { if (mag < QA.dead) return null; yaw = IN.ang; th = Math.atan2(IN.y || 0, mag); }
  if (!(mag >= QA.dead)) return null;
  return { x: Math.sin(yaw) * Math.cos(th), y: Math.sin(th), z: Math.cos(yaw) * Math.cos(th), mag, yaw };
}
for (const s of ['', 'Air']) {
  M['uspecial' + s].tick = f => {
    if (f === 1) { FT.pkN = 0; FT.pkZ = null; FT.pkTap = 0; }
    if (FT.grounded) { friction(S.FA.friction); return true; }
    FT.vel.x *= 0.9; FT.vel.z *= 0.9;
    FT.vel.y = f <= QA.hang ? 0 : Math.max(FT.vel.y - U(QA.g), -U(S.FA.fallMax ? S.FA.fallMax / MU : 1.9));
    return true;
  };
  M['uspecial' + s].then = () => FT.grounded ? 'uspecialDash' : 'uspecialZip';
}
const PD = { len: 3.2, f: 3, endV: 2, endFr: 0.1, tap: 14 };
const pdDir = () => (IN.mag || 0) > 0.3 ? IN.ang : FT.yaw;
M.uspecialDash = { ...fromFD('uspecial_start2', sp), total: PD.f, iasa: PD.f, noRoot: true };
M.uspecialDash.hb = M.uspecialDash.hb.map(h => ({ ...h, f: [1, PD.f] }));
M.uspecialDashAir = { ...M.uspecialDash, air: true, landLag: QA.lag };
M.uspecialDashEnd = fromFD('uspecial_end', sp);
M.uspecialDashEndAir = { ...fromFD('uspecial_end_air', asp), helpless: true, landLag: QA.lag };
M.uspecialDashEnd.arenaIasa = Math.max(1, Math.round(M.uspecialDashEnd.total / 3));
for (const s of ['', 'Air']) {
  M['uspecialDash' + s].tick = f => {
    if (f === 1) {
      FT.yaw = FT.pkD = pdDir(); charSfx('240085');
      if (!FT.pkN) voice(['240028']);
    }
    if (f > 1 && !FT.pkN && qaTap()) FT.pkTap = 1;
    const v = PD.len / PD.f; FT.vel.x = Math.sin(FT.pkD) * v; FT.vel.z = Math.cos(FT.pkD) * v;
    if (!FT.grounded) FT.vel.y = 0;
    return true;
  };
  M['uspecialDash' + s].then = () => FT.grounded ? 'uspecialDashEnd' : 'uspecialDashEndAir';
  M['uspecialDashEnd' + s].tick = f => {
    if (!FT.pkN && f <= PD.tap && (FT.pkTap || qaTap())) { FT.pkN = 1; FT.pkTap = 0; startMove(FT.grounded ? 'uspecialDash' : 'uspecialDashAir'); return true; }
    if (f === 1) { const v = U(PD.endV); FT.vel.x = Math.sin(FT.pkD) * v; FT.vel.z = Math.cos(FT.pkD) * v; if (!FT.grounded) FT.vel.y = 0; }
    if (!FT.grounded) return false;
    const h = Math.hypot(FT.vel.x, FT.vel.z), k = h ? Math.max(0, h - U(PD.endFr)) / h : 0; FT.vel.x *= k; FT.vel.z *= k;
    return true;
  };
}
M.uspecialDash.offEdge = keep('uspecialDashAir'); M.uspecialDashAir.onLand = keep('uspecialDash');
M.uspecialDashEnd.offEdge = keep('uspecialDashEndAir');
M.uspecialZip.tick = f => {
  quickAttackFx(f >= QA.zipF);
  if (f === 1) {
    const d = qaDir() || { x: 0, y: 1, z: 0, mag: 1, yaw: FT.yaw };
    if (d.x || d.z) FT.yaw = d.yaw;
    const v = U(QA.mul * d.mag + QA.add) * (FT.pkN ? QA.second : 1);
    if (!FT.pkN) FT.pkZ = { x: d.x, y: d.y, z: d.z };
    FT.pkV = { x: d.x * v, y: d.y * v, z: d.z * v }; FT.jumps = 0;
    if (d.y > 0) FT.grounded = false;
  }
  if (!FT.pkN && f > 1 && qaTap()) FT.pkTap = 1;
  const v = FT.pkV; FT.vel.set(v.x, FT.grounded ? 0 : v.y, v.z);
  return true;
};
M.uspecialZip.onLand = () => { if (FT.pkV) FT.pkV.y = 0; };
M.uspecialZip.then = () => { FT.vel.multiplyScalar(QA.keep); return FT.grounded ? 'uspecialEnd' : 'uspecialEndAir'; };
for (const s of ['', 'Air']) {
  M['uspecialEnd' + s].tick = f => {
    if (!FT.pkN && f <= QA.tapEnd && (FT.pkTap || qaTap())) { FT.pkN = 1; FT.pkTap = 0; startMove('uspecialZip'); return true; }
    if (cmdVar(0) === 1) FT.cmd0 = 2;
    if (FT.grounded) { if (cmdVar(0)) friction(S.FA.friction); return true; }
    if (!cmdVar(0)) { FT.vel.y -= FT.vel.y / 9; FT.vel.x *= 0.95; FT.vel.z *= 0.95; return true; }
    const max = (S.FA.airMax || Infinity) * QA.drift, h = Math.hypot(FT.vel.x, FT.vel.z);
    if (h > max) { FT.vel.x *= max / h; FT.vel.z *= max / h; }
    return false;
  };
}

const TH = { up: 0.66, g: 0.016 };
const TH2 = { start: 8, drop: 80, mob: 0.2 };
const thActionable = () => { FT.pkBoltHit = 0; if (FT.grounded) setState('idle'); else { setState('air'); FT.airAnim = 'fall'; FT.airF = 99; } };
const thDrift = () => {
  const max = (S.FA.airMax || 0.1) * TH2.mob, tx = (IN.x || 0) * max, tz = (IN.z || 0) * max;
  FT.vel.x += Math.max(-0.01, Math.min(0.01, tx - FT.vel.x)); FT.vel.z += Math.max(-0.01, Math.min(0.01, tz - FT.vel.z));
};
const thAir = () => { sbAir(); thDrift(); return true; };
for (const s of ['', 'Air']) {
  M['dspecial' + s].tick = f => { if (f === 1) { FT.pkStruck = 0; FT.pkBolt = 0; FT.pkBoltHit = 0; } return s ? thAir() : false; };
  M['dspecial' + s].total = M['dspecial' + s].iasa = TH2.start;
  M['dspecial' + s].then = () => 'dspecialLoop' + s;
  M['dspecialLoop' + s].total = M['dspecialLoop' + s].iasa = 1e9;
  M['dspecialLoop' + s].tick = () => {
    if (FT.evThrow && !FT.pkBolt) { FT.evThrow = 0; FT.pkBolt = 1; FT.pkStruck = 0; _o.set(FT.pos.x, FT.pos.y + U(TH2.drop), FT.pos.z); fireItemShot(9, _o, _d.set(0, -1, 0)); thunderCloud(); }
    if (FT.pkBoltHit) { thActionable(); return true; }
    if (cmdVar(0)) { startMove('dspecialEnd' + (FT.grounded ? '' : 'Air')); return true; }
    if (FT.pkStruck) { FT.pkStruck = 0; startMove('dspecialHit' + (FT.grounded ? '' : 'Air')); if (!FT.grounded) FT.vel.y = U(TH.up); return true; }
    return FT.grounded ? false : thAir();
  };
  M['dspecialHit' + s].total = M['dspecialHit' + s].iasa = 1e9;
  M['dspecialHit' + s].tick = () => {
    if (cmdVar(0)) { startMove('dspecialEnd' + (FT.grounded ? '' : 'Air')); return true; }
    if (FT.grounded) return false;
    FT.vel.y = Math.max(FT.vel.y - U(TH.g), -S.FA.terminal); friction(S.FA.airFriction); thDrift(); return true;
  };
  M['dspecialHit' + s].onHit = thActionable;
  M['dspecialEnd' + s].tick = () => s ? thAir() : false;
}
for (const [g, a] of [['dspecial', 'dspecialAir'], ['dspecialLoop', 'dspecialLoopAir'], ['dspecialHit', 'dspecialHitAir'], ['dspecialEnd', 'dspecialEndAir']]) { M[g].offEdge = keep(a); M[a].onLand = keep(g); }
M.dspecialHitAir.hb = M.dspecialHit.hb;
for (const h of M.dspecialHit.hb) { h.f = [1, 10]; h.size *= 1.5; }
for (const n of ['dspecial', 'dspecialLoop', 'dspecialHit', 'dspecialEnd']) Object.assign(M[n], { arenaMob: true, mobK: TH2.mob });
const _e = new THREE.Euler();
M.uspecialZip.pose = G => {
  const b = G._pkX || (G._pkX = G.model.getObjectByName('joint_02')); if (!b) return;
  const a = FT.grounded ? 0.2618 : Math.atan2(FT.vel.x * fwdX() + FT.vel.z * fwdZ(), FT.vel.y) + (0.2618 - Math.PI / 2);
  _e.setFromQuaternion(b.quaternion, 'ZYX'); _e.x = a; b.quaternion.setFromEuler(_e);
  const s0 = b.scale.clone(); b.scale.set(s0.x * 0.8, s0.y * 0.8, s0.z * 1.2);
  G.posed = () => b.scale.copy(s0);
};
Object.assign(PIKACHU_MOVES, grabSet({
  grab: fromFD('grab'), dashgrab: fromFD('dashgrab', { fric: 0.45 }),
  pummel: pummelFD(FD),
  fthrow: fromFD('fthrow', { grip: 'fistR' }), bthrow: fromFD('bthrow', { grip: 'fistR' }),
  uthrow: fromFD('uthrow', { grip: 'fistR' }), dthrow: fromFD('dthrow', { grip: 'fistR', slam: true }),
}));
for (const [n, f] of Object.entries({ fthrow: 29, bthrow: 30, uthrow: 20, dthrow: 20 })) M[n].throw.f = Math.min(f, M[n].total - 1);
nameMoves(PIKACHU_MOVES);
export const PIKACHU_ROOTV = {};
