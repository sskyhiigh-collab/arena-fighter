import { handFx } from '../fighter/efspawn.js';
import { S } from '../state.js';
import { IN, took } from '../core/input.js';
import { FT, fwdX, fwdZ } from '../fighter/state.js';
import { RIGS, jointWorld } from '../fighter/rig.js';
import * as THREE from 'three';
import { grabSet } from '../fighter/grabs.js';
import { startMove } from '../fighter/actions.js';
import { MU } from '../fighter/melee.js';
import { arenaAimDir } from '../arena/arena.js';
import { fromFD as buildMove, nameMoves, pummelFD } from '../fighter/framedata.js';
import { fireItemShot } from '../fighter/projectiles.js';
import { cmdVar } from '../fighter/events.js';
import { MARIO_FD as FD } from './mario-frames.js';

RIGS.mario = { hips: 'joint_02', spine: ['joint_05'], torso: 'joint_05', head: 'joint_22', shL: 'joint_07', elL: 'joint_09', fistL: 'joint_10', shR: 'joint_30', elR: 'joint_32', fistR: 'joint_33', hipL: 'joint_48', knL: 'joint_49', footL: 'joint_51', toeL: 'joint_52', hipR: 'joint_54', knR: 'joint_55', footR: 'joint_57', toeR: 'joint_58' };
export const MARIO_FA = { walkAccel: 0.1 * MU, runAccel: 0.06 * MU, wdSpeed: 0.2, jumpH: 1.0 * MU, jumpHMax: 1.5 * MU, djumpH: 0.9 * MU, maxJumps: 2 };

const U = v => v * MU;
const fromFD = (n, o) => buildMove(FD, n, o);
const air = { air: true }, sp = { special: true }, asp = { air: true, special: true, landLag: 10 };
const MR = {
  sVxDecay: 2, sVx: 0.0025, sVy: 0.7, sGrav: 0.025, sTerm: 0.7,
  hMobility: 0.6, hLand: 30, hVx: 0.6666, hVmul: 0.95,
  lVy: 0.5, lMom: 1.0, lAirMom: 0.5, lMomMul: 0.2, lAirMomMul: 0.08, lFricEnd: 0.66, lTapUp: 1.2, lTapMax: 1.4, lLand: 0,
};
export const MARIO_MOVES = {
  jab1: fromFD('jab1', { next: ['jab2', 3, 16] }), jab2: fromFD('jab2', { next: ['jab3', 3, 18] }), jab3: fromFD('jab3'),
  dashattack: fromFD('dashattack'),
  ftilt: fromFD('ftilt_m', { angled: ['ftilt_h', 'ftilt_m', 'ftilt_l'] }), ftilt_h: fromFD('ftilt_h'), ftilt_m: fromFD('ftilt_m'), ftilt_l: fromFD('ftilt_l'),
  utilt: fromFD('utilt'), dtilt: fromFD('dtilt'),
  fsmash: fromFD('fsmash_m', { chargeKey: 'smash', angled: ['fsmash_h', 'fsmash_m', 'fsmash_l'] }),
  fsmash_h: fromFD('fsmash_h', { chargeKey: 'smash' }), fsmash_m: fromFD('fsmash_m', { chargeKey: 'smash' }), fsmash_l: fromFD('fsmash_l', { chargeKey: 'smash' }),
  usmash: fromFD('usmash', { chargeKey: 'usmash' }), dsmash: fromFD('dsmash', { chargeKey: 'smash' }),
  nair: fromFD('nair', air), fair: fromFD('fair', air), bair: fromFD('bair', air), uair: fromFD('uair', air), dair: fromFD('dair', air),
  nspecial: fromFD('nspecial', sp), nspecialAir: fromFD('nspecial_air', asp),
  sspecial: fromFD('sspecial', sp), sspecialAir: fromFD('sspecial_air', asp),
  uspecial: fromFD('uspecial', { ...sp, helpless: true, landLag: MR.hLand }), uspecialAir: fromFD('uspecial_air', { ...asp, helpless: true, landLag: MR.hLand }),
  dspecial: fromFD('dspecial', sp), dspecialAir: fromFD('dspecial_air', { ...asp, landLag: MR.lLand || undefined }),
};
const M = MARIO_MOVES;
const keep = n => () => { const f = FT.f; startMove(n); FT.f = f; };
const _o = new THREE.Vector3(), _d = new THREE.Vector3();

function fireball() {
  if (!FT.evThrow) return; FT.evThrow = 0;
  const L1 = S.GLB.ready && S.GLB.model && S.GLB.model.getObjectByName('joint_11');
  if (L1) L1.getWorldPosition(_o); else jointWorld('fistL', _o);
  if (!(S.arena && arenaAimDir(_o, _d))) _d.set(fwdX(), 0, fwdZ());
  _d.y = 0; if (_d.lengthSq() < 1e-6) _d.set(fwdX(), 0, fwdZ());
  fireItemShot(11, _o, _d.normalize());
  handFx(0x47A, 11);
}
M.nspecial.tick = () => { fireball(); return false; };
M.nspecialAir.tick = () => { fireball(); return false; };
M.nspecial.offEdge = keep('nspecialAir'); M.nspecialAir.onLand = () => { keep('nspecial')(); FT.vel.y = 0; };

function capeWindow(m) {
  const on = (m.ev || []).find(e => e[1] === 'flag' && e[2] === 1 && e[3] === 1), off = (m.ev || []).find(e => e[1] === 'flag' && e[2] === 1 && e[3] === 0);
  if (on) Object.assign(m, { counter: [on[0], off ? off[0] - 1 : m.total], reflect: true, onCounter: () => {} });
}
capeWindow(M.sspecial); capeWindow(M.sspecialAir);
M.sspecialAir.tick = f => {
  if (f === 1) { FT.vel.x /= MR.sVxDecay; FT.vel.z /= MR.sVxDecay; }
  if (FT.cmd0 === 1) { FT.cmd0 = 2; if (FT.mrBoost !== (FT.landN || 0)) { FT.mrBoost = FT.landN || 0; FT.vel.y = U(MR.sVy); } else FT.vel.y = 0; }
  if (FT.cmd0) FT.vel.y = Math.max(FT.vel.y - U(MR.sGrav), -U(MR.sTerm));
  else FT.vel.y = Math.max(FT.vel.y - S.FA.gravity, -S.FA.terminal);
  const h = Math.hypot(FT.vel.x, FT.vel.z), k = h > U(MR.sVx) ? (h - U(MR.sVx)) / h : 0; FT.vel.x *= k; FT.vel.z *= k;
  return true;
};
M.sspecial.offEdge = keep('sspecialAir'); M.sspecialAir.onLand = () => { keep('sspecial')(); FT.vel.y = 0; };
export const CAPE = { cd: 90, extra: 24, from: 14, end: 34 };
const capeOK = () => FT.capeOK || FT.hit.size > 0;
const capeLong = () => S.arena && !capeOK() && FT.f > CAPE.from;
const CAPE_R = (CAPE.end - CAPE.from) / (CAPE.end - CAPE.from + CAPE.extra);
for (const m of [M.sspecial, M.sspecialAir]) {
  const base = m.total, own = m.tick;
  m.onCounter = () => { FT.capeOK = 1; };
  for (const k of ['total', 'iasa']) Object.defineProperty(m, k, { get: () => capeLong() ? base + CAPE.extra : base });
  Object.defineProperty(m, 'clipHold', { get: () => S.arena ? FT.capeT : undefined });
  m.tick = (f, rm) => {
    if (f === 1) { FT.capeT = 0; FT.capeOK = 0; }
    else if (capeOK()) FT.capeT = Math.min(f - 1, FT.capeT + (FT.capeT < f - 1 ? 2 : 1));
    else FT.capeT = Math.min(CAPE.end, FT.capeT + (f > CAPE.from + 1 ? CAPE_R : 1));
    return own ? own(f, rm) : false;
  };
  m.then = () => { if (S.arena && !capeOK()) FT.cd_sspecial = CAPE.cd; return null; };
}

M.uspecialAir.tick = f => { if (f === 1) { FT.vel.y = 0; FT.vel.x *= MR.hVx; FT.vel.z *= MR.hVx; } return false; };

const stickTo = (acc, max) => {
  const tx = IN.mag > 0.05 ? IN.x * max : 0, tz = IN.mag > 0.05 ? IN.z * max : 0, a = IN.mag * acc;
  const dx = tx - FT.vel.x, dz = tz - FT.vel.z, l = Math.hypot(dx, dz);
  if (l <= a || l < 1e-9) { FT.vel.x = tx; FT.vel.z = tz; } else { FT.vel.x += dx / l * a; FT.vel.z += dz / l * a; }
};
const lwCap = base => { if (!FT.cmd0) return base; FT.mrLw = (FT.mrLw || 0) - MR.lFricEnd; return Math.max(0, base + FT.mrLw); };
M.dspecial.tick = f => {
  if (f === 1) FT.mrLw = 0;
  stickTo(U(MR.lMomMul), U(lwCap(MR.lMom)));
  if (FT.cmd2 && took('spec')) { FT.vel.y = U(MR.lTapUp); FT.grounded = false; keep('dspecialAir')(); }
  return true;
};
M.dspecialAir.tick = f => {
  if (f === 1) { FT.mrLw = 0; FT.vel.y = U(MR.lVy - (FT.mrTorn === (FT.landN || 0) ? 0 : MR.lTapUp)); const h = Math.hypot(FT.vel.x, FT.vel.z), c = U(MR.lAirMom); if (h > c) { FT.vel.x *= c / h; FT.vel.z *= c / h; } }
  if (FT.cmd1) { FT.cmd1 = 0; FT.mrTorn = FT.landN || 0; }
  if (FT.mrTorn !== (FT.landN || 0) && FT.cmd2 && took('spec')) FT.vel.y = Math.min(FT.vel.y + U(MR.lTapUp), U(MR.lTapMax));
  FT.vel.y = Math.max(FT.vel.y - S.FA.gravity, -S.FA.terminal);
  stickTo(U(MR.lAirMomMul), U(lwCap(MR.lAirMom)));
  return true;
};
M.dspecial.offEdge = keep('dspecialAir');
M.dspecialAir.onLand = () => { keep('dspecial')(); FT.vel.y = 0; const h = Math.hypot(FT.vel.x, FT.vel.z), c = U(MR.lMom); if (h > c) { FT.vel.x *= c / h; FT.vel.z *= c / h; } };

Object.assign(MARIO_MOVES, grabSet({
  grab: fromFD('grab'), dashgrab: fromFD('dashgrab', { fric: 0.45 }),
  pummel: pummelFD(FD),
  fthrow: fromFD('fthrow', { grip: 'fistR' }), bthrow: fromFD('bthrow', { grip: 'fistR' }),
  uthrow: fromFD('uthrow', { grip: 'fistR' }), dthrow: fromFD('dthrow', { grip: 'fistR', slam: true }),
}));
for (const [n, f] of Object.entries({ fthrow: 12, bthrow: 44, uthrow: 18, dthrow: 18 })) M[n].throw.f = Math.min(f, M[n].total - 1);
nameMoves(MARIO_MOVES);
export const MARIO_ROOTV = { uspecial: 'apply', uspecial_air: 'apply' };
