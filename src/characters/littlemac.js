import { S } from '../state.js';
import { IN, held, took } from '../core/input.js';
import { FT, fwdX, fwdZ, setState, say, WD_SLIDE_T } from '../fighter/state.js';
import { RIGS } from '../fighter/rig.js';
import { grabSet } from '../fighter/grabs.js';
import { startMove } from '../fighter/actions.js';
import { MU } from '../fighter/melee.js';
import { fromFD as buildMove, nameMoves, pummelFD } from '../fighter/framedata.js';
import { FIGHTERS, ACTIVE } from '../fighter/context.js';
import { DM } from '../fighter/dummy.js';
import { charSfx } from '../fighter/sounds.js';
import { sfxStop } from '../core/audio.js';
import { MELEE_SOUNDS } from './melee-sounds.js';
import { LITTLEMAC_FD as FD } from './littlemac-frames.js';

RIGS.littlemac = { hips: 'joint_02', spine: ['joint_14'], torso: 'joint_14', head: 'joint_26', shL: 'joint_16', elL: 'joint_17', fistL: 'joint_18', shR: 'joint_30', elR: 'joint_31', fistR: 'joint_32', hipL: 'joint_05', knL: 'joint_06', footL: 'joint_07', toeL: 'joint_08', hipR: 'joint_09', knR: 'joint_10', footR: 'joint_11', toeR: 'joint_12' };
export const LITTLEMAC_FA = { walkAccel: 0.1 * MU, runAccel: 0.1 * MU, wdSpeed: 0.2, jumpH: 1.0 * MU, jumpHMax: 1.0 * MU, djumpH: 0.9 * MU, maxJumps: 2 };

const U = v => v * MU;
const fromFD = (n, o) => buildMove(FD, n, o);
const air = { air: true }, sp = { special: true }, asp = { air: true, special: true, landLag: 4 };
const specHeld = () => held('spec') || held('specDown') || held('specUp');
const lerp = (a, b, t) => a + (b - a) * t;
export const MA = { nChargeMax: 90, nDmgMin: 9, nDmgMax: 22, nFullDmg: 35, nVelMin: 1.6, nVelMax: 3.0, nFullVel: 3.75, nAirVelMin: 1.0, nAirVelMax: 2.2, nLungeFrames: 12,
  sLanding: 25, sFallMobility: 0.6, hiLanding: 12, hiFallMobility: 0.5, hiStick: 0.3, hiDrift: 0.04, lwMult: 1.3, lwMin: 10, lwStart: 3, lwEnd: 27, lwRadius: 9,
  koTaken: 1.0, koDealt: 0.4, koMax: 100, nAirLanding: 20, koSfx: '5014', hiRise: 51.49, hiRiseStart: 2, hiRiseFrames: 36, nFullArenaK: 1.6, nArenaK: 1.5 };
const dmgSet = { chargeMax: 1, chargeMul: 1 };
const keep = n => () => { const f = FT.f, c = FT.charge; startMove(n); FT.f = f; FT.charge = c; };

export const LITTLEMAC_MOVES = {
  jab1: fromFD('jab1', { next: ['jab2', 2, 12] }), jab2: fromFD('jab2', { next: ['jab3', 3, 15] }), jab3: fromFD('jab3'),
  dashattack: fromFD('dashattack'),
  ftilt: fromFD('ftilt_m', { angled: ['ftilt_h', 'ftilt_m', 'ftilt_l'] }), ftilt_h: fromFD('ftilt_h'), ftilt_m: fromFD('ftilt_m'), ftilt_l: fromFD('ftilt_l'),
  utilt: fromFD('utilt'), dtilt: fromFD('dtilt'),
  fsmash: fromFD('fsmash_m', { chargeKey: 'smash', angled: ['fsmash_h', 'fsmash_m', 'fsmash_l'] }),
  fsmash_h: fromFD('fsmash_h', { chargeKey: 'smash' }), fsmash_m: fromFD('fsmash_m', { chargeKey: 'smash' }), fsmash_l: fromFD('fsmash_l', { chargeKey: 'smash' }),
  usmash: fromFD('usmash', { chargeKey: 'usmash' }), dsmash: fromFD('dsmash', { chargeKey: 'smash' }),
  nair: fromFD('nair', air), fair: fromFD('fair', air), bair: fromFD('bair', air), uair: fromFD('uair', air), dair: fromFD('dair', air),
  nspecial: fromFD('nspecial_start', sp), nspecialAir: fromFD('nspecial_start_air', asp),
  nspecialLunge: fromFD('nspecial', { ...sp, ...dmgSet }), nspecialLungeAir: fromFD('nspecial_air', { ...asp, ...dmgSet, landLag: MA.nAirLanding }),
  nspecialMax: fromFD('nspecial_max', { ...sp, ...dmgSet }), nspecialMaxAir: fromFD('nspecial_max_air', { ...asp, ...dmgSet, landLag: MA.nAirLanding }),
  nspecialCancel: fromFD('nspecial_cancel', sp), nspecialCancelAir: fromFD('nspecial_cancel_air', asp),
  nspecialKo: fromFD('nspecial_ko', sp), nspecialKoAir: fromFD('nspecial_ko_air', { ...asp, landLag: MA.nAirLanding, helpless: true, helpLag: MA.nAirLanding }),
  sspecial: fromFD('sspecial_start', sp), sspecialAir: fromFD('sspecial_start_air', asp),
  sspecialLeap: fromFD('sspecial_start', { ...asp, sndAs: 'sspecial' }),
  sspecialSwing: fromFD('sspecial', { ...asp, helpless: true, helpLag: MA.sLanding }),
  sspecialLand: fromFD('sspecial_land', sp),
  uspecial: fromFD('uspecial', sp), uspecialAir: fromFD('uspecial_air', { ...asp, helpless: true, landLag: MA.hiLanding, helpLag: MA.hiLanding }),
  dspecial: fromFD('dspecial', sp), dspecialAir: fromFD('dspecial_air', asp),
  dspecialHit: fromFD('dspecial_hit', { ...sp, ...dmgSet }), dspecialHitAir: fromFD('dspecial_hit_air', { ...asp, ...dmgSet }),
};
const M = LITTLEMAC_MOVES;
const swap = (g, a) => { M[g].offEdge = keep(a); M[a].onLand = () => { keep(g)(); FT.vel.y = 0; }; };
const setDmg = (m, dmg) => { const b = m.hb.length ? m.hb[0].dmg : dmg; FT.charge = b > 0 ? dmg / b - 1 : 0; };

export function macTick() {
  if (FT.dead) { FT.lmKO = 0; FT.lmSelf = 0; return; }
  const was = (FT.lmKO || 0) >= MA.koMax;
  let m = FT.lmKO || 0;
  if (FT.lmSelf != null && FT.pct > FT.lmSelf) m += (FT.pct - FT.lmSelf) * MA.koTaken;
  FT.lmSelf = FT.pct;
  const last = FT.lmOth || (FT.lmOth = {});
  for (const C of FIGHTERS) {
    if (C === ACTIVE || !C.ft) continue;
    const p = C.ft.pct || 0, k = 's' + C.slot;
    if (last[k] != null && p > last[k] && (!S.arena || C.ft.lastBy === ACTIVE.slot)) m += (p - last[k]) * MA.koDealt;
    last[k] = p;
  }
  if (!S.arena) { if (last.dm != null && DM.pct > last.dm) m += (DM.pct - last.dm) * MA.koDealt; last.dm = DM.pct; }
  FT.lmKO = Math.min(MA.koMax, m);
  if (FT.lmKO >= MA.koMax && !was) { charSfx(MA.koSfx, 0.8); say('K.O. Punch ready!'); }
}

for (const k of ['nspecial', 'nspecialAir']) for (const e of (MELEE_SOUNDS.littlemac.moves[k] || [])) if (e[1][0] === '5070') e[2] = 3;
const ko = () => (FT.lmKO || 0) >= MA.koMax;
M.nspecial.pick = () => { if (ko()) { FT.lmKO = 0; return 'nspecialKo'; } FT.lmC = 0; FT.lmRev = 0; return 'nspecial'; };
M.nspecialAir.pick = () => { if (ko()) { FT.lmKO = 0; return 'nspecialKoAir'; } FT.lmC = 0; FT.lmRev = 0; FT.vel.y *= 0.5; return 'nspecialAir'; };
for (const n of ['nspecial', 'nspecialAir']) {
  const isAir = n === 'nspecialAir';
  M[n].tick = () => {
    FT.lmC = (FT.lmC || 0) + 1;
    const sx = IN.mag > 0.05 ? IN.x * fwdX() + IN.z * fwdZ() : 0;
    if (sx < -0.6) FT.lmRev = 1; else if (sx > 0.6) FT.lmRev = 0;
    if (held('shield') || held('block')) { startMove(FT.grounded ? 'nspecialCancel' : 'nspecialCancelAir'); return true; }
    if (!specHeld() && FT.lmC > 4 || FT.lmC >= MA.nChargeMax) {
      if (FT.sndSlot) { sfxStop(FT.sndSlot[1]); sfxStop(FT.sndSlot[3]); }
      if (FT.lmRev) FT.yaw += Math.PI;
      const c = Math.min(1, FT.lmC / MA.nChargeMax), full = c >= 1;
      FT.lmCh = c;
      startMove((full ? 'nspecialMax' : 'nspecialLunge') + (FT.grounded ? '' : 'Air'));
      setDmg(FT.move, full ? MA.nFullDmg : Math.floor(lerp(MA.nDmgMin, MA.nDmgMax, c)));
      return true;
    }
    if (!isAir) return false;
    FT.vel.y = Math.max(FT.vel.y - S.FA.gravity * 0.5, -S.FA.terminal * 0.5); FT.vel.x *= 0.95; FT.vel.z *= 0.95;
    return true;
  };
  M[n].then = () => n;
}
M.nspecial.offEdge = () => { const c = FT.lmC, r = FT.lmRev; keep('nspecialAir')(); FT.lmC = c; FT.lmRev = r; };
M.nspecialAir.onLand = () => { const c = FT.lmC, r = FT.lmRev; keep('nspecial')(); FT.lmC = c; FT.lmRev = r; FT.vel.y = 0; };
for (const n of ['nspecialLunge', 'nspecialMax']) M[n].tick = f => {
  if (n === 'nspecialMax') return fullLunge(f, MA.nFullVel, false);
  const g = f - 1, v = U(lerp(MA.nVelMin, MA.nVelMax, FT.lmCh || 0)) * (S.arena ? MA.nArenaK : 1);
  if (g >= 2 && g < 2 + MA.nLungeFrames) { FT.vel.x = fwdX() * v; FT.vel.z = fwdZ() * v; } else glide(g);
  return true;
};
for (const n of ['nspecialLungeAir', 'nspecialMaxAir']) M[n].tick = f => {
  if (n === 'nspecialMaxAir') return fullLunge(f, MA.nAirVelMax, true);
  const g = f - 1, c = FT.lmCh || 0;
  if (g >= 2 && g < 2 + MA.nLungeFrames) { const v = U(lerp(MA.nAirVelMin, MA.nAirVelMax, c)); FT.vel.x = fwdX() * v; FT.vel.z = fwdZ() * v; FT.vel.y = 0; return true; }
  FT.vel.x *= 0.92; FT.vel.z *= 0.92; return false;
};
const ss = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
function fullLunge(f, vel, isAir) {
  const g = f - 1, v = U(vel) * (S.arena ? MA.nFullArenaK : 1), end = 4 + MA.nLungeFrames;
  if (g < 2) return isAir ? false : true;
  if (g < end) { const k = g < 4 ? ss((g - 1) / 3) : 1; FT.vel.x = fwdX() * v * k; FT.vel.z = fwdZ() * v * k; if (isAir) FT.vel.y = 0; return true; }
  if (isAir) { FT.vel.x *= 0.92; FT.vel.z *= 0.92; return false; }
  glide(g); return true;
}
const slideOff = () => { if (S.arena) { setState('air'); FT.airAnim = 'fall'; FT.airF = 99; } else keep(FT.moveName + 'Air')(); };
M.nspecialLunge.offEdge = slideOff; M.nspecialMax.offEdge = slideOff;
for (const n of ['nspecialLunge', 'nspecialMax', 'nspecialLungeAir', 'nspecialMaxAir']) M[n].noRoot = true;
function glide(g) {
  if (!S.arena) { FT.vel.x *= 0.85; FT.vel.z *= 0.85; return; }
  FT.vel.x *= 0.96; FT.vel.z *= 0.96;
  if (g >= 2) { FT.slideT = WD_SLIDE_T; FT.slideHold = IN.mag > 0.25; }
}
M.nspecialCancel.offEdge = () => { setState('air'); FT.airAnim = 'fall'; FT.airF = 99; };
M.nspecialKo.offEdge = keep('nspecialKoAir');

M.sspecialAir.pick = () => { FT.vel.y = 0; return 'sspecialAir'; };
const toSwing = () => { if (FT.grounded) { FT.grounded = false; FT.pos.y += 0.02; } startMove('sspecialSwing'); };
for (const n of ['sspecial', 'sspecialAir', 'sspecialLeap']) {
  M[n].tick = f => {
    if (f >= 4 && (took('spec') || took('ab2'))) { toSwing(); return true; }
    if (n === 'sspecial' && f >= 3) { FT.grounded = false; FT.pos.y += 0.02; keep('sspecialLeap')(); return true; }
    return false;
  };
  M[n].then = () => { if (FT.grounded) { FT.grounded = false; FT.pos.y += 0.02; } return 'sspecialSwing'; };
}
M.sspecialAir.onLand = M.sspecialLeap.onLand = () => { startMove('sspecialLand'); FT.vel.y = 0; };
M.sspecialSwing.tick = () => { FT.vel.x *= 0.97; FT.vel.z *= 0.97; FT.vel.y = Math.max(FT.vel.y - S.FA.gravity * 0.6, -S.FA.terminal); return true; };
M.sspecialSwing.onLand = () => { startMove('sspecialLand'); FT.vel.y = 0; };
M.sspecialSwing.mobK = MA.sFallMobility;
M.sspecialLand.offEdge = () => { setState('air'); FT.airAnim = 'fall'; FT.airF = 99; };

M.uspecialAir.pick = () => { FT.vel.y = 0; FT.vel.x *= 0.5; FT.vel.z *= 0.5; return 'uspecialAir'; };
M.uspecial.tick = f => { if (f >= 2) { FT.grounded = false; FT.pos.y += 0.02; FT.ff = false; keep('uspecialAir')(); FT.vel.y = Math.max(FT.vel.y, 0.001); return true; } return false; };
M.uspecialAir.tick = (f, rm) => {
  const g = f - 1 - MA.hiRiseStart;
  if (!(rm & 2)) {
    if (g >= MA.hiRiseFrames) FT.vel.y = U(Math.max(-1.3, -0.07 * (g - MA.hiRiseFrames + 1)));
    else FT.vel.y = U(MA.hiRise * (ss(g / MA.hiRiseFrames) - ss((g - 1) / MA.hiRiseFrames)));
  }
  if (f < 8) FT.vel.y = Math.max(FT.vel.y, 0.001);
  if (!(rm & 1)) { FT.vel.x = 0; FT.vel.z = 0; }
  if (IN.mag > MA.hiStick) { FT.vel.x += IN.x * U(MA.hiDrift); FT.vel.z += IN.z * U(MA.hiDrift); }
  return true;
};

M.dspecial.pick = () => { FT.vel.y = 0; return 'dspecial'; };
M.dspecialAir.pick = () => { FT.vel.y = 0; FT.vel.x *= 0.5; FT.vel.z *= 0.5; return 'dspecialAir'; };
const counterHit = hit => {
  const dmg = Math.max(MA.lwMin, Math.floor((hit && hit.dmg || 0) * MA.lwMult));
  startMove(FT.grounded ? 'dspecialHit' : 'dspecialHitAir'); setDmg(FT.move, dmg);
};
for (const n of ['dspecial', 'dspecialAir']) Object.assign(M[n], { counter: [MA.lwStart, MA.lwEnd], onCounter: counterHit });
M.dspecialAir.tick = () => { FT.vel.y = Math.max(FT.vel.y - S.FA.gravity * 0.3, -U(1.0)); FT.vel.x *= 0.9; FT.vel.z *= 0.9; return true; };
swap('dspecial', 'dspecialAir'); swap('dspecialHit', 'dspecialHitAir');

Object.assign(LITTLEMAC_MOVES, grabSet({
  grab: fromFD('grab'), dashgrab: fromFD('dashgrab', { fric: 0.45 }),
  pummel: pummelFD(FD),
  fthrow: fromFD('fthrow', { grip: 'fistR' }), bthrow: fromFD('bthrow', { grip: 'fistR' }),
  uthrow: fromFD('uthrow', { grip: 'fistR' }), dthrow: fromFD('dthrow', { grip: 'fistR', slam: true }),
}));
for (const n of ['fthrow', 'bthrow', 'uthrow', 'dthrow']) M[n].throw.f = Math.min(FD[n].throwRelease || M[n].total, M[n].total - 1);
nameMoves(LITTLEMAC_MOVES);
export const LITTLEMAC_ROOTV = { uspecial: 'apply', uspecial_air: 'apply', sspecial_start: 'apply', sspecial_start_air: 'apply', nspecial_ko_air: 'apply', dspecial_hit_air: 'apply' };
