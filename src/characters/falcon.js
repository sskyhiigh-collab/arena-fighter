import { S } from '../state.js';
import { wrap } from '../core/util.js';
import { IN } from '../core/input.js';
import { FT, fwdX, fwdZ } from '../fighter/state.js';
import { LOOKS, STAND, pose } from '../fighter/poses.js';
import { RIGS } from '../fighter/rig.js';
import { grabSet, seize } from '../fighter/grabs.js';
import { airDrift, startMove } from '../fighter/actions.js';
import { targets } from '../fighter/targets.js';
import { FALCON_FD as FD } from './falcon-frames.js';
import { fromFD as buildMove, nameMoves, pummelFD } from '../fighter/framedata.js';

export const FALCON_FA = {
  walkMax: 0.085, walkAccel: 0.014, dashInit: 0.2, dashMax: 0.25, dashFrames: 14, runMax: 0.27, runAccel: 0.02,
  wdSpeed: 0.235, friction: 0.014, jumpSquat: 4, fullHop: 0.36, shortHop: 0.22, jumpH: 0.06, jumpHMax: 0.22, djump: 0.32, djumpH: 0.11,
  gravity: 0.022, terminal: 0.36, fastFall: 0.5, airAccel: 0.008, airMax: 0.135, airFriction: 0.004, maxJumps: 2, landLag: 4,
};
const D_STAND = pose({ y: -0.08, twist: 0.32, tY: -0.26, lean: 0.16, hP: -0.08, aLf: 1.0, aLo: 0.18, aLe: 2.0, aRf: 0.6, aRo: 0.32, aRe: 2.2, lLf: 0.42, lLo: 0.14, lLk: 0.46, lRf: -0.26, lRo: 0.16, lRk: 0.3 });
const D_CROUCH = pose({ y: -0.26, lean: 0.5, hP: -0.4, twist: 0.2, tY: -0.15, aLf: 1.0, aLo: 0.3, aLe: 2.0, aRf: 0.7, aRo: 0.35, aRe: 2.2, lLf: 1.15, lLk: 1.9, lRf: 0.7, lRk: 2.0, lLo: 0.3, lRo: 0.25 });
const D_SQUAT = pose({ y: -0.24, lean: 0.6, hP: -0.45, aLf: -1.1, aRf: -1.1, aLe: 0.5, aRe: 0.5, aLo: 0.35, aRo: 0.35, lLf: 1.1, lLk: 1.9, lRf: 1.0, lRk: 1.8, lLo: 0.18, lRo: 0.18 });
const D_RISE = pose({ y: 0.03, lean: -0.08, hP: 0.05, aLf: -0.5, aLo: 0.9, aLe: 0.7, aRf: 1.9, aRo: 0.25, aRe: 0.8, lLf: 1.45, lLk: 2.0, lRf: -0.35, lRk: 0.7, roll: 0.06 });
const D_FALL = pose({ lean: 0.18, hP: 0.1, aLf: 0.3, aLo: 1.15, aLe: 0.55, aRf: -0.2, aRo: 1.0, aRe: 0.4, lLf: 0.75, lLk: 1.2, lRf: -0.15, lRk: 0.7 });
const D_LAND = pose({ y: -0.28, lean: 0.55, hP: -0.45, aLf: -0.4, aLo: 0.9, aLe: 0.6, aRf: -0.3, aRo: 0.9, aRe: 0.6, lLf: 1.2, lLk: 2.0, lRf: 0.9, lRk: 1.9, lLo: 0.3, lRo: 0.3 });
const D_SKID = pose({ y: -0.16, lean: -0.5, hP: 0.25, flip: -0.08, aLf: 1.1, aLo: 0.9, aLe: 0.6, aRf: -0.3, aRo: 1.0, aRe: 0.4, lLf: 1.0, lLk: 0.35, lRf: -0.15, lRk: 1.3 });
const D_DASH = pose({ y: -0.08, lean: 0.8, flip: 0.2, hP: -0.65, aLf: -1.3, aLe: 0.7, aLo: 0.2, aRf: 1.1, aRe: 1.5, aRo: 0.15, lLf: 1.5, lLk: 1.9, lRf: -0.9, lRk: 0.35 });
const D_RUN = pose({ y: -0.05, lean: 0.62, flip: 0.16, hP: -0.6 });
function sprintPose(out, ph, amp) {
  Object.assign(out, D_RUN);
  const s = Math.sin(ph), c = Math.cos(ph), kick = x => Math.pow(Math.max(0, x), 1.2);
  out.lLf = 0.3 + 1.1 * amp * s; out.lRf = 0.3 - 1.1 * amp * s;
  out.lLk = 0.2 + 2.1 * amp * kick(Math.cos(ph + 1.0)); out.lRk = 0.2 + 2.1 * amp * kick(-Math.cos(ph + 1.0));
  out.aLf = 0.15 - 1.25 * amp * s; out.aRf = 0.15 + 1.25 * amp * s;
  out.aLe = 1.55 - 0.45 * s; out.aRe = 1.55 + 0.45 * s; out.aLo = 0.12; out.aRo = 0.12;
  out.tY = 0.28 * amp * s; out.twist = -0.12 * amp * s; out.roll = 0.04 * s;
  out.y += -0.05 * Math.abs(c) * amp;
}
function strutPose(out, ph) {
  Object.assign(out, pose({ y: -0.04, lean: 0.14, hP: -0.1, aLe: 0.7, aRe: 0.7, aLo: 0.18, aRo: 0.18 }));
  const s = Math.sin(ph), c = Math.cos(ph);
  out.lLf += 0.62 * s; out.lRf -= 0.62 * s;
  out.lLk += 1.0 * Math.max(0, Math.cos(ph + 0.8)); out.lRk += 1.0 * Math.max(0, -Math.cos(ph + 0.8));
  out.aLf -= 0.6 * s; out.aRf += 0.6 * s;
  out.tY = 0.3 * s; out.twist = -0.12 * s; out.roll = 0.06 * s;
  out.y -= 0.035 * Math.abs(c);
}
LOOKS.falcon = { b: 0.45, stand: D_STAND, crouch: D_CROUCH, squat: D_SQUAT, rise: D_RISE, fall: D_FALL, land: D_LAND, skid: D_SKID,
    dash: (o, f) => f < 6 ? Object.assign(o, D_DASH) : sprintPose(o, FT.phase, 0.9),
    run: o => sprintPose(o, FT.phase, 1), walk: o => strutPose(o, FT.phase),
    idle: o => {
      Object.assign(o, D_STAND);
      const t = FT.t * 0.13, s = Math.sin(t), s2 = Math.sin(t * 0.5);
      o.y += 0.022 * s; o.lLk += 0.1 * s; o.lRk += 0.1 * s; o.lean += 0.04 * s;
      o.aLf += 0.08 * Math.sin(t + 0.6); o.aRf += 0.06 * Math.sin(t + 1.2); o.aLe -= 0.08 * s;
      o.tY += 0.08 * s2; o.twist += 0.05 * s2; o.roll = 0.03 * s2; o.hP += 0.04 * Math.sin(t + 0.3);
    } };
RIGS.falcon = { hips: 'joint_02', spine: ['joint_18'], torso: 'joint_18', head: 'joint_38', shL: 'joint_22', elL: 'joint_24', fistL: 'joint_25', shR: 'joint_44', elR: 'joint_46', fistR: 'joint_47', hipL: 'joint_07', knL: 'joint_08', footL: 'joint_10', toeL: 'joint_11', hipR: 'joint_13', knR: 'joint_14', footR: 'joint_16', toeR: 'joint_17' };
export const FALCON_ROOTV = { uspecial_throw: 'apply', dspecial_air: 'apply', uspecial: 'strip', uspecial_air: 'strip' };

const fromFD = (n, o) => buildMove(FD, n, o);
const air = { air: true }, sp = { special: true }, asp = { air: true, special: true };
export const FALCON_MOVES = {
  jab1: fromFD('jab1', { next: ['jab2', 3, 21] }),
  jab2: fromFD('jab2', { next: ['jab3', 3, 19], rapid: 9 }),
  jab3: fromFD('jab3'),
  rapidA: fromFD('rapidjabs_start', { loop: 'rapidLoop', loopEnd: 'rapidEnd' }),
  rapidLoop: fromFD('rapidjabs_loop', { loop: 'rapidLoop', loopEnd: 'rapidEnd' }),
  rapidEnd: fromFD('rapidjabs_end'),
  dashattack: fromFD('dashattack'),
  ftilt: fromFD('ftilt_m', { angled: ['ftilt_h', 'ftilt_mh', 'ftilt_m', 'ftilt_ml', 'ftilt_l'] }),
  ftilt_h: fromFD('ftilt_h'), ftilt_mh: fromFD('ftilt_mh'), ftilt_m: fromFD('ftilt_m'), ftilt_ml: fromFD('ftilt_ml'), ftilt_l: fromFD('ftilt_l'),
  utilt: fromFD('utilt'),
  dtilt: fromFD('dtilt'),
  fsmash: fromFD('fsmash_m', { chargeKey: 'smash', angled: ['fsmash_h', 'fsmash_m', 'fsmash_l'] }),
  fsmash_h: fromFD('fsmash_h', { chargeKey: 'smash' }), fsmash_m: fromFD('fsmash_m', { chargeKey: 'smash' }), fsmash_l: fromFD('fsmash_l', { chargeKey: 'smash' }),
  usmash: fromFD('usmash', { chargeKey: 'usmash' }),
  dsmash: fromFD('dsmash', { chargeKey: 'smash' }),
  nair: fromFD('nair', air), fair: fromFD('fair', air), bair: fromFD('bair', air), uair: fromFD('uair', air), dair: fromFD('dair', air),
  nspecial: fromFD('nspecial', { ...sp, landLag: 24 }), nspecialAir: fromFD('nspecial_air', { ...asp, landLag: 24 }),
  sspecial: fromFD('sspecial_start', sp), sspecialHit: fromFD('sspecial', sp),
  sspecialAir: fromFD('sspecial_air_start', { ...asp, landLag: 20 }), sspecialAirHit: fromFD('sspecial_air', { ...asp, helpless: true, landLag: 20 }),
  uspecial: fromFD('uspecial', { ...sp, helpless: true, landLag: 20, noRoot: true }), uspecialAir: fromFD('uspecial_air', { ...asp, helpless: true, landLag: 20, noRoot: true }),
  uspecialCatch: fromFD('uspecial_catch', { ...asp, grip: 'fistR', landLag: 10 }),
  uspecialThrow: fromFD('uspecial_throw', { ...asp, grip: 'fistR', landLag: 10 }),
  dspecial: fromFD('dspecial', { ...sp, offEdge: 'dspecialEndAir' }), dspecialEnd: fromFD('dspecial_end', sp), dspecialEndAir: fromFD('dspecial_end_air', { ...asp, landLag: 10 }),
  dspecialAir: fromFD('dspecial_air', { ...asp, landLag: 20 }), dspecialAirEnd: fromFD('dspecial_air_end', sp), dspecialAirEndAir: fromFD('dspecial_air_end_air', { ...asp, landLag: 10 }),
};
const M = FALCON_MOVES;

M.nspecial.tick = M.nspecialAir.tick = f => {
  if (f <= 14 && IN.mag > 0.3 && Math.abs(wrap(IN.ang - FT.yaw)) > 2.0) FT.yaw = IN.ang;
  if (FT.grounded) return false;
  if (f <= 56) { FT.vel.y = Math.max(FT.vel.y * 0.9 - 0.004, -0.06); FT.vel.x *= 0.97; FT.vel.z *= 0.97; return true; }
  return false;
};
const inReach = T => {
  const dx = T.pos.x - FT.pos.x, dz = T.pos.z - FT.pos.z, along = dx * fwdX() + dz * fwdZ();
  const a = S.arena ? 1.4 : 1;
  return along > 0 && along < 1.6 * a && Math.abs(dx * fwdZ() - dz * fwdX()) < 0.9 * a && Math.abs(T.pos.y - FT.pos.y) < 1.6 * a;
};
const cometTick = f => {
  if (f > 6 && targets().some(inReach)) { startMove(FT.grounded ? 'sspecialHit' : 'sspecialAirHit'); return true; }
  if (!FT.grounded) { FT.vel.y = Math.max(FT.vel.y - 0.004, -0.05); return true; }
  return false;
};
M.sspecial.tick = M.sspecialAir.tick = cometTick;
M.sspecial.then = () => targets().some(inReach) ? (FT.grounded ? 'sspecialHit' : 'sspecialAirHit') : null;
M.sspecialAir.then = () => targets().some(inReach) ? 'sspecialAirHit' : null;
M.sspecialHit.onHit = M.sspecialAirHit.onHit = () => { FT.vel.x *= 0.1; FT.vel.z *= 0.1; };
M.uspecial.tick = M.uspecialAir.tick = f => {
  if (f < 13) { if (FT.grounded) return false; FT.vel.multiplyScalar(0.7); return true; }
  if (f === 13) { FT.grounded = false; FT.state = 'aerial'; FT.ff = false; FT.vel.y = 0.44; FT.vel.x = fwdX() * 0.07; FT.vel.z = fwdZ() * 0.07; return true; }
  FT.vel.y = Math.max(-S.FA.terminal, FT.vel.y - 0.014);
  airDrift(0.5);
  return true;
};
M.uspecial.onGrab = M.uspecialAir.onGrab = T => { seize(T); FT.grounded = false; startMove('uspecialCatch'); };
M.uspecialCatch.tick = () => { FT.vel.set(0, 0, 0); return true; };
M.uspecialCatch.then = () => 'uspecialThrow';
M.uspecialThrow.throw.f = 2;
M.dspecial.then = () => FT.grounded ? 'dspecialEnd' : 'dspecialEndAir';
M.sspecial.arenaK = M.sspecialAir.arenaK = M.dspecial.arenaK = M.dspecialAir.arenaK = 2.2;
M.dspecialAir.tick = () => true;
M.dspecialAir.onLand = () => startMove('dspecialAirEnd');
M.dspecialAir.then = () => 'dspecialAirEndAir';
Object.assign(FALCON_MOVES, grabSet({
  grab: fromFD('grab'), dashgrab: fromFD('dashgrab', { fric: 0.45 }),
  pummel: pummelFD(FD),
  fthrow: fromFD('fthrow', { grip: 'fistR' }), bthrow: fromFD('bthrow', { grip: 'fistR' }),
  uthrow: fromFD('uthrow', { grip: 'fistR' }), dthrow: fromFD('dthrow', { grip: 'fistR', slam: true }),
}));
M.dthrow.throw.bounce = true;
for (const [n, f] of Object.entries({ fthrow: 18, bthrow: 20, uthrow: 15, dthrow: 20 })) M[n].throw.f = Math.min(f, M[n].total - 1);
nameMoves(FALCON_MOVES);

export const FALCON_SOUNDS = { dir: 'domingo', step: 'step medium',
  grunt: [1, 2, 3, 4, 5, 6, 7].map(i => 'voice/domingo' + i), damage: ['voice/domingo damage 1', 'voice/domingo damage 2'],
  damageFly: ['voice/domingo damage fly 1', 'voice/domingo damage fly 2'], die: ['voice/domingo die'],
  moves: { nspecial: [[2, 'neutral special charge', 1], [50, 'neutral special release']], sspecial: [[10, 'side special']], uspecial: [[12, 'up special']], dspecial: [[8, 'down special', 1]], dspecialAir: [[6, 'down special', 1]] },
  onHit: { uspecialCatch: 'up special 2', dspecial: 'down special hit' } };
