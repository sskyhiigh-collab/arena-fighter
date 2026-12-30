import { S } from '../state.js';
import { FT } from '../fighter/state.js';
import { RIGS } from '../fighter/rig.js';
import { CHARS } from '../fighter/registry.js';
import { MU } from '../fighter/melee.js';
import { grabSet } from '../fighter/grabs.js';
import { startMove } from '../fighter/actions.js';
import { fromFD as buildMove, nameMoves, pummelFD } from '../fighter/framedata.js';
import { GIGABOWSER_FD as FD } from './gigabowser-frames.js';
import { HURT } from './hurtboxes.js';

RIGS.gigabowser = { hips: 'joint_02', spine: ['joint_29'], torso: 'joint_29', head: 'joint_47', shL: 'joint_32', elL: 'joint_33', fistL: 'joint_34', shR: 'joint_59', elR: 'joint_60', fistR: 'joint_61', hipL: 'joint_06', knL: 'joint_07', footL: 'joint_09', toeL: 'joint_10', hipR: 'joint_15', knR: 'joint_16', footR: 'joint_18', toeR: 'joint_19' };
export const GIGABOWSER_FA = { walkAccel: 0.05 * MU, runAccel: 0.04 * MU, wdSpeed: 0.12, jumpH: 1.0 * MU, jumpHMax: 1.0 * MU, djumpH: 0.9 * MU, maxJumps: 2 };
if (HURT.gigabowser) for (const h of HURT.gigabowser) h[2] = 0;

const fromFD = (n, o) => buildMove(FD, n, o);
const air = { air: true }, sp = { special: true }, asp = { air: true, special: true, landLag: 30 };
export const GIGABOWSER_MOVES = {
  jab1: fromFD('jab1'), jab2: fromFD('jab2'),
  dashattack: fromFD('dashattack'),
  ftilt: fromFD('ftilt_m', { angled: ['ftilt_h', 'ftilt_m', 'ftilt_l'] }), ftilt_h: fromFD('ftilt_h'), ftilt_m: fromFD('ftilt_m'), ftilt_l: fromFD('ftilt_l'),
  utilt: fromFD('utilt'), dtilt: fromFD('dtilt'),
  fsmash: fromFD('fsmash_m', { chargeKey: 'smash' }), usmash: fromFD('usmash', { chargeKey: 'usmash' }), dsmash: fromFD('dsmash', { chargeKey: 'smash' }),
  nair: fromFD('nair', air), fair: fromFD('fair', air), bair: fromFD('bair', air), uair: fromFD('uair', air), dair: fromFD('dair', air),
  nspecial: fromFD('nspecial_start', sp), nspecialEnd: fromFD('nspecial_end', sp),
  nspecialAir: fromFD('nspecial_start_air', asp), nspecialEndAir: fromFD('nspecial_end_air', asp),
  sspecial: fromFD('sspecial_start', sp), sspecialAir: fromFD('sspecial_start_air', asp),
  uspecial: fromFD('uspecial', { ...sp, helpless: true, landLag: 30 }), uspecialAir: fromFD('uspecial_air', { ...asp, helpless: true }),
  dspecial: fromFD('dspecial', sp), dspecialAir: fromFD('dspecial_air', asp), dspecialLanding: fromFD('dspecial_landing', sp),
};
const M = GIGABOWSER_MOVES;
M.nspecial.then = () => 'nspecialEnd'; M.nspecialAir.then = () => 'nspecialEndAir';
const U = v => v * MU;
export const GK = { lwVx: 1.0, lwVy: 0.5, lwDecel: 0.02, lwGrav: 0.03, lwMax: 0.4, lwDrop: -9.0 };

M.dspecial.tick = (f, rm) => { if (FT.vel.y < 0) FT.vel.y = 0; if (!(rm & 1)) { FT.vel.x *= 0.9; FT.vel.z *= 0.9; } return true; };
M.dspecial.then = () => { FT.gkSkip = 29; return 'dspecialAir'; };
M.dspecialAir.pick = () => { if (!FT.gkSkip) { FT.vel.x *= GK.lwVx; FT.vel.z *= GK.lwVx; FT.vel.y *= GK.lwVy; } return 'dspecialAir'; };
const bombFall = () => {
  if (FT.cmd1) { FT.vel.set(0, U(GK.lwDrop), 0); return true; }
  FT.vel.y = Math.max(FT.vel.y - U(GK.lwGrav), -U(GK.lwMax));
  const h = Math.hypot(FT.vel.x, FT.vel.z), k = h > 1e-6 ? Math.max(0, h - U(GK.lwDecel)) / h : 0; FT.vel.x *= k; FT.vel.z *= k;
  if (FT.vel.y < U(GK.lwDrop)) FT.vel.y = U(GK.lwDrop);
  return true;
};
M.dspecialAir.tick = f => {
  if (FT.gkSkip) { FT.f += FT.gkSkip; FT.gkSkip = 0; }
  const n = FD.dspecial_air.totalFrames || 31;
  if (FT.f >= 30) FT.cmd0 = 1; if (FT.f >= n - 1) FT.cmd1 = 1;
  return bombFall();
};
M.dspecialAir.total = M.dspecialAir.iasa = 9999;
M.dspecialAir.clipT = f => Math.min(f, (FD.dspecial_air.totalFrames || 32) - 1);
M.dspecialAir.onLand = vy => { if (!(FT.cmd0 || FT.cmd1) || vy > 0) return false; startMove('dspecialLanding'); return true; };
const stomp = leap => { const f = CHARS.gigabowser && CHARS.gigabowser.onStomp; if (f) f(leap); };
M.dspecialLanding.tick = f => { if (f === 1) stomp(false); return false; };
M.gkLeap = { ...buildMove(FD, 'dspecial_air', asp), total: 9999, iasa: 9999, clipT: f => Math.min(f, (FD.dspecial_air.totalFrames || 32) - 1) };
M.gkLeap.tick = f => {
  const A = FT.gkArc; if (!A) return bombFall();
  const n = A[6], t0 = Math.min(1, (f - 1) / n), t1 = Math.min(1, f / n);
  const y = t => A[1] + (A[4] - A[1]) * t + 4 * A[7] * t * (1 - t);
  if (t0 >= 1) { FT.vel.set(0, U(GK.lwDrop), 0); return true; }
  FT.vel.set((A[3] - A[0]) / n, y(t1) - y(t0), (A[5] - A[2]) / n);
  if (f === 1 && Math.hypot(A[3] - A[0], A[5] - A[2]) > 0.5) FT.yaw = Math.atan2(A[3] - A[0], A[5] - A[2]);
  return true;
};
M.gkLeap.onLand = vy => { if (vy > 0) return false; FT.gkArc = null; startMove('gkLeapLand'); return true; };
for (const m of [M.dspecialAir, M.gkLeap]) for (const h of m.hb) h.f = [h.f[0], 9999];
M.gkLeapLand = { ...M.dspecialLanding, tick: f => { if (f === 1) stomp(true); return false; } };

Object.assign(GIGABOWSER_MOVES, grabSet({
  grab: fromFD('grab'), dashgrab: fromFD('dashgrab', { fric: 0.45 }),
  pummel: pummelFD(FD),
  fthrow: fromFD('fthrow', { grip: 'fistR' }), bthrow: fromFD('bthrow', { grip: 'fistR' }),
  uthrow: fromFD('uthrow', { grip: 'fistR' }), dthrow: fromFD('dthrow', { grip: 'fistR' }),
}));
nameMoves(GIGABOWSER_MOVES);
export const GIGABOWSER_ROOTV = { dspecial: 'apply' };
