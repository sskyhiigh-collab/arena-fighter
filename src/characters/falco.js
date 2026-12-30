import { S } from '../state.js';
import { IN, held, took } from '../core/input.js';
import { FT, friction, fwdX, fwdZ, setState } from '../fighter/state.js';
import { RIGS } from '../fighter/rig.js';
import { ARM, LEG } from '../fighter/moves.js';
import { fireBolt } from '../fighter/projectiles.js';
import { grabSet } from '../fighter/grabs.js';
import { doubleJump, startMove } from '../fighter/actions.js';
import { spacieSpecials, FALCO_SP } from './spacies.js';
import { addHits, fromFD as buildMove, hit, nameMoves, pummelFD } from '../fighter/framedata.js';
import { FALCO_FD as FD } from './falco-frames.js';
import { MU } from '../fighter/melee.js';

RIGS.falco = { legTail: ['joint_17'], hips: 'joint_02', spine: ['joint_18'], torso: 'joint_18', head: 'joint_38', shL: 'joint_22', elL: 'joint_24', fistL: 'joint_26', shR: 'joint_48', elR: 'joint_50', fistR: 'joint_52', hipL: 'joint_06', knL: 'joint_07', footL: 'joint_09', toeL: 'joint_10', hipR: 'joint_12', knR: 'joint_13', footR: 'joint_15', toeR: 'joint_16' };

export const FALCO_FA = { walkAccel: 0.1 * MU, runAccel: 0.06 * MU, wdSpeed: 0.215, jumpH: 0.7 * MU, jumpHMax: 1.7 * MU, djumpH: 0.94 * MU, maxJumps: 2 };
const BIRD = 0.42 * 4.2 / 3.8;
const fromFD = (n, o) => buildMove(FD, n, o);
const air = { air: true }, sp = { special: true }, asp = { air: true, special: true };
const ground = n => FT.grounded ? n : n + 'Air';
const specHeld = () => held('spec') || held('specDown') || held('specUp');
export const FALCO_MOVES = {
  jab1: fromFD('jab1', { next: ['jab2', 3, 18] }),
  jab2: fromFD('jab2', { rapid: 9 }),
  rapidA: fromFD('rapidjabs_start', { loop: 'rapidLoop', loopEnd: 'rapidEnd' }),
  rapidLoop: fromFD('rapidjabs_loop', { loop: 'rapidLoop', loopEnd: 'rapidEnd' }),
  rapidEnd: fromFD('rapidjabs_end'),
  dashattack: fromFD('dashattack'),
  ftilt: fromFD('ftilt_m', { angled: ['ftilt_h', 'ftilt_mh', 'ftilt_m', 'ftilt_ml', 'ftilt_l'] }),
  ftilt_h: fromFD('ftilt_h'), ftilt_mh: fromFD('ftilt_mh'), ftilt_m: fromFD('ftilt_m'), ftilt_ml: fromFD('ftilt_ml'), ftilt_l: fromFD('ftilt_l'),
  utilt: fromFD('utilt'), dtilt: fromFD('dtilt'),
  fsmash: fromFD('fsmash_m', { chargeKey: 'smash' }), usmash: fromFD('usmash', { chargeKey: 'usmash' }), dsmash: fromFD('dsmash', { chargeKey: 'smash' }),
  nair: fromFD('nair', air), fair: fromFD('fair', air), bair: fromFD('bair', air), uair: fromFD('uair', air), dair: fromFD('dair', air),
  nspecial: fromFD('nspecial_start', { ...sp, then: () => 'nspecialLoop' }), nspecialLoop: fromFD('nspecial_loop', { ...sp, loop: 'nspecialLoop', loopKey: 'spec', loopEnd: 'nspecialEnd' }), nspecialEnd: fromFD('nspecial_end', sp),
  nspecialAir: fromFD('nspecial_start_air', { ...asp, landLag: 8, then: () => 'nspecialLoopAir' }), nspecialLoopAir: fromFD('nspecial_loop_air', { ...asp, landLag: 8 }), nspecialEndAir: fromFD('nspecial_end_air', { ...asp, landLag: 8 }),
  sspecial: fromFD('sspecial_start', { ...sp, then: () => ground('sspecialDash') }), sspecialDash: fromFD('sspecial', { ...sp, then: () => ground('sspecialEnd') }), sspecialEnd: fromFD('sspecial_end', sp),
  sspecialAir: fromFD('sspecial_start_air', { ...asp, landLag: 20, then: () => 'sspecialDashAir' }), sspecialDashAir: fromFD('sspecial_air', { ...asp, landLag: 20, then: () => 'sspecialEndAir' }),
  sspecialEndAir: fromFD('sspecial_end_air', { ...asp, helpless: true, landLag: 20 }),
  uspecial: fromFD('uspecial_charge', { ...sp, then: () => 'uspecialLaunch' }), uspecialAir: fromFD('uspecial_charge_air', { ...asp, landLag: 20, then: () => 'uspecialLaunch' }),
  uspecialLaunch: fromFD('uspecial', { ...asp, helpless: true, helpClip: 'uspecial_fall', landLag: 19 }),
  uspecialLand: fromFD('uspecial_landing', sp), uspecialBounce: fromFD('uspecial_bounce', { ...asp, helpless: true, helpClip: 'uspecial_fall', landLag: 19 }),
  dspecial: fromFD('dspecial_start', { ...sp, then: () => 'dspecialLoop' }), dspecialLoop: fromFD('dspecial_loop', { ...sp, then: () => specHeld() ? 'dspecialLoop' : 'dspecialEnd' }),
  dspecialHit: fromFD('dspecial_hit', { ...sp, then: () => specHeld() ? 'dspecialLoop' : 'dspecialEnd' }), dspecialEnd: fromFD('dspecial_end', sp),
  dspecialAir: fromFD('dspecial_start_air', { ...asp, landLag: 6, then: () => 'dspecialLoopAir' }), dspecialLoopAir: fromFD('dspecial_loop_air', { ...asp, landLag: 6, then: () => specHeld() ? 'dspecialLoopAir' : 'dspecialEndAir' }),
  dspecialHitAir: fromFD('dspecial_hit_air', { ...asp, landLag: 6, then: () => specHeld() ? 'dspecialLoopAir' : 'dspecialEndAir' }), dspecialEndAir: fromFD('dspecial_end_air', { ...asp, landLag: 6 }),
};
const M = FALCO_MOVES;
M.nspecialLoopAir.then = () => specHeld() ? 'nspecialLoopAir' : 'nspecialEndAir';
M.nspecialLoop.tick = M.nspecialLoopAir.tick = f => { if (f === 1) fireBolt(); if (!FT.grounded) { FT.vel.y = Math.max(FT.vel.y - 0.008, -0.08); FT.vel.x *= 0.96; FT.vel.z *= 0.96; return true; } return false; };
const dashLen = () => { const C = S.GLB.clips && S.GLB.clips.sspecial; if (!C || !C.hip) return 5; const v = C.hip.v, n = v.length; return Math.min(5.5, Math.hypot(v[n - 3] - v[0], v[n - 1] - v[2]) * S.GLB.model.scale.x); };
M.sspecialDash.noRoot = M.sspecialDashAir.noRoot = true;
M.sspecialDash.tick = M.sspecialDashAir.tick = () => {
  const s = dashLen() / 3; FT.vel.x = fwdX() * s; FT.vel.z = fwdZ() * s;
  if (!FT.grounded) FT.vel.y = 0;
  return !FT.grounded;
};
M.sspecialAir.tick = () => { FT.vel.multiplyScalar(0.5); FT.vel.y = 0; return true; };
M.sspecialEnd.tick = M.sspecialEndAir.tick = f => { if (f === 1) { FT.vel.x *= 0.04; FT.vel.z *= 0.04; FT.vel.y = Math.min(FT.vel.y, 0); } if (FT.grounded) { friction(0.03); return true; } return false; };
M.uspecial.tick = M.uspecialAir.tick = f => {
  FT.vel.x *= 0.85; FT.vel.z *= 0.85;
  if (S.arena) FT.yaw = IN.ay;
  if (!FT.grounded) { FT.vel.y = Math.max(FT.vel.y * 0.8 - 0.003, -0.03); }
  return !FT.grounded;
};
M.uspecialLaunch.tick = f => {
  if (f === 1) {
    const dn = held('crouch'), aim = IN.mag > 0.3;
    let th = dn ? (aim ? -0.5 : -Math.PI / 2) : (aim ? 0.95 : Math.PI / 2);
    if (aim) FT.yaw = IN.ang;
    if (S.arena) { FT.yaw = IN.ay; th = Math.max(-0.6, Math.min(Math.PI / 2, (IN.ap || 0) + 0.45)); }
    const h = Math.cos(th), s = BIRD;
    FT.vel.set(fwdX() * h * s, Math.sin(th) * s, fwdZ() * h * s); FT.grounded = false;
  }
  return true;
};
M.uspecialLaunch.onLand = () => {
  if (FT.vel.y > -0.2 && Math.hypot(FT.vel.x, FT.vel.z) > 0.2) { FT.grounded = false; FT.vel.y = 0.16; FT.vel.x *= 0.4; FT.vel.z *= 0.4; FT.pos.y += 0.05; startMove('uspecialBounce'); }
  else { FT.vel.set(FT.vel.x * 0.3, 0, FT.vel.z * 0.3); startMove('uspecialLand'); }
};
function fieldTick(f) {
  if (f >= 2 && took('jump')) {
    if (FT.grounded) { setState('jumpsquat'); return true; }
    if (FT.jumps > 0) { doubleJump(); return true; }
  }
  if (FT.grounded) { friction(S.FA.friction * 2); return true; }
  if (FT.move === M.dspecialAir && f <= 1) FT.vel.set(FT.vel.x * 0.3, 0, FT.vel.z * 0.3);
  else { FT.vel.y = Math.max(FT.vel.y - 0.006, -0.12); FT.vel.x *= 0.95; FT.vel.z *= 0.95; }
  return true;
}
for (const n of ['dspecial', 'dspecialLoop', 'dspecialHit', 'dspecialEnd', 'dspecialAir', 'dspecialLoopAir', 'dspecialHitAir', 'dspecialEndAir']) M[n].tick = fieldTick;
for (const n of ['sspecialEnd', 'sspecialEndAir']) M[n].arenaIasa = Math.max(1, Math.round(M[n].total / 3));
fieldTick.field = true;
for (const m of [M.dspecial, M.dspecialAir]) for (const h of m.hb) h.size *= 2;
for (const [n, h] of [['dspecialLoop', 'dspecialHit'], ['dspecialLoopAir', 'dspecialHitAir']]) Object.assign(M[n], { counter: [1, 99], reflect: true, onCounter: () => { startMove(h); } });
Object.assign(FALCO_MOVES, grabSet({
  grab: fromFD('grab'), dashgrab: fromFD('dashgrab', { fric: 0.45 }),
  pummel: pummelFD(FD),
  fthrow: fromFD('fthrow', { grip: 'fistR' }), bthrow: fromFD('bthrow', { grip: 'fistR' }),
  uthrow: fromFD('uthrow', { grip: 'fistR' }), dthrow: fromFD('dthrow', { grip: 'fistR', slam: true }),
}));
for (const [n, f] of Object.entries({ fthrow: 11, bthrow: 9, uthrow: 7, dthrow: 33 })) M[n].throw.f = Math.min(f, M[n].total - 1);
for (const n of ['bthrow', 'uthrow', 'dthrow']) M[n].fire = () => fireBolt(FT.thrownT);
for (const [n, st] of [['sspecialDash', 0], ['sspecialDashAir', 1]]) {
  const b = (M[n].shotHb || []).find(b => b.st === st);
  addHits(M[n], [{ start: 1, end: 3, hitboxes: [0, -9, -18, -27].map(z => b ? hit(1, 0, 0, z, b.size, b.dmg, b.a, b.bkb, b.kbg, b.el, 33) : hit(1, 0, 0, z, 7, 7, 40, 30, 60, 'normal', 33)) }]);
}
spacieSpecials(M, FALCO_SP, fromFD);
nameMoves(FALCO_MOVES);

