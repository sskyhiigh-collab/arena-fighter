import { S } from '../state.js';
import { IN } from '../core/input.js';
import { FT, fwdX, fwdZ } from '../fighter/state.js';
import { RIGS } from '../fighter/rig.js';
import { targets } from '../fighter/targets.js';
import { grabSet, seize } from '../fighter/grabs.js';
import { airDrift, startMove } from '../fighter/actions.js';
import { MU } from '../fighter/melee.js';
import { fromFD as buildMove, nameMoves, pummelFD, hit, addHits } from '../fighter/framedata.js';
import { GANONDORF_FD as FD } from './ganondorf-frames.js';
import { GANONDORF_SWORD_FD as SFD, GANONDORF_SWORD_SND } from './ganondorf-sword-frames.js';
import { MELEE_SOUNDS } from './melee-sounds.js';

RIGS.ganondorf = { hips: 'joint_02', spine: ['joint_17'], torso: 'joint_17', head: 'joint_19', shL: 'joint_21', elL: 'joint_22', fistL: 'joint_23', shR: 'joint_65', elR: 'joint_66', fistR: 'joint_67', hipL: 'joint_06', knL: 'joint_07', footL: 'joint_09', toeL: 'joint_10', hipR: 'joint_12', knR: 'joint_13', footR: 'joint_15', toeR: 'joint_16' };
export const GANONDORF_FA = { walkAccel: 0.08 * MU,
  runAccel: 0.08 * MU, wdSpeed: 0.2, jumpH: 0.9 * MU, jumpHMax: 1.8 * MU, djumpH: 1.0 * MU, maxJumps: 2 };

const fromFD = (n, o) => buildMove(FD, n, o);
const air = { air: true }, sp = { special: true }, asp = { air: true, special: true, landLag: 10 };
export const GANONDORF_MOVES = {
  jab1: fromFD('jab1'),
  jab2: fromFD('jab2'),
  dashattack: fromFD('dashattack'),
  ftilt: fromFD('ftilt_m', { angled: ['ftilt_h', 'ftilt_m', 'ftilt_l'] }), ftilt_h: fromFD('ftilt_h'), ftilt_m: fromFD('ftilt_m'), ftilt_l: fromFD('ftilt_l'),
  utilt: fromFD('utilt'), dtilt: fromFD('dtilt'),
  fsmash: fromFD('fsmash_m', { chargeKey: 'smash' }), usmash: fromFD('usmash', { chargeKey: 'usmash' }), dsmash: fromFD('dsmash', { chargeKey: 'smash' }),
  nair: fromFD('nair', air), fair: fromFD('fair', air), bair: fromFD('bair', air), uair: fromFD('uair', air), dair: fromFD('dair', air),
  nspecial: fromFD('nspecial', sp), nspecialAir: fromFD('nspecial_air', air),
  sspecial: fromFD('sspecial_start', sp), sspecialHit: fromFD('sspecial', sp),
  sspecialAir: fromFD('sspecial_start_air', { ...asp, landLag: 20 }), sspecialAirHit: fromFD('sspecial_air', { ...asp, helpless: true, landLag: 20 }),
  uspecial: fromFD('uspecial', { ...sp, helpless: true, landLag: 20, noRoot: true }), uspecialAir: fromFD('uspecial_air', { ...asp, helpless: true, landLag: 20, noRoot: true }),
  uspecialCatch: fromFD('uspecial_catch', { ...asp, grip: 'fistL', landLag: 10 }),
  uspecialThrow: fromFD('uspecial_throw', { ...asp, grip: 'fistL', landLag: 10 }),
  dspecial: fromFD('dspecial', sp), dspecialOff: fromFD('dspecial', { ...air, special: true }), dspecialEnd: fromFD('dspecial_end', sp), dspecialEndAir: fromFD('dspecial_end_air', air),
  dspecialAir: fromFD('dspecial_air', { ...air, special: true }), dspecialAirEnd: fromFD('dspecial_air_end', sp), dspecialAirEndAir: fromFD('dspecial_air_end_air', air),
};
const M = GANONDORF_MOVES;
const U = v => v * MU;
const keep = n => () => { const f = FT.f, c = [FT.cmd0, FT.cmd1, FT.cmd2, FT.cmd3]; startMove(n); FT.f = f; [FT.cmd0, FT.cmd1, FT.cmd2, FT.cmd3] = c; };
const fall = () => { FT.vel.y = Math.max(FT.vel.y - S.FA.gravity, -S.FA.terminal); };
const GN = {
  nStickNeg: 0.125, nStickPos: 0.7, nAngle: 45, nVel: 0.8, nVelMul: 0.92,
  lHitSpd: 0.7, lHitMax: 0, lGroundLag: 0.8, lLandLag: 0.8, lGroundTraction: 1.6, lAirLandTraction: 3.0,
};

function lungeAngle() {
  if (!S.d2) return 0;
  const y = IN.y || 0, a = Math.max(0, Math.min(Math.abs(y), GN.nStickPos) - GN.nStickNeg);
  return Math.sign(y) * a * GN.nAngle / (GN.nStickPos - GN.nStickNeg) * Math.PI / 180;
}
M.nspecialAir.tick = () => {
  if (FT.cmd0) { FT.cmd0 = 0; const a = lungeAngle(), v = U(GN.nVel); FT.vel.set(fwdX() * v * Math.cos(a), v * Math.sin(a), fwdZ() * v * Math.cos(a)); }
  if (FT.cmd1 === 1) { FT.vel.multiplyScalar(GN.nVelMul); return true; }
  if (FT.cmd1 === 2) { fall(); return true; }
  return false;
};
M.nspecial.offEdge = keep('nspecialAir'); M.nspecialAir.onLand = () => { keep('nspecial')(); FT.vel.y = 0; };

const inReach = T => {
  const dx = T.pos.x - FT.pos.x, dz = T.pos.z - FT.pos.z, along = dx * fwdX() + dz * fwdZ();
  const a = S.arena ? 1.4 : 1;
  return along > 0 && along < 1.6 * a && Math.abs(dx * fwdZ() - dz * fwdX()) < 0.9 * a && Math.abs(T.pos.y - FT.pos.y) < 1.6 * a;
};
const dragonTick = f => {
  if (f > 6 && targets().some(inReach)) { startMove(FT.grounded ? 'sspecialHit' : 'sspecialAirHit'); return true; }
  if (!FT.grounded) { FT.vel.y = Math.max(FT.vel.y - 0.004, -0.05); return true; }
  return false;
};
M.sspecial.tick = M.sspecialAir.tick = dragonTick;
M.sspecial.then = () => targets().some(inReach) ? (FT.grounded ? 'sspecialHit' : 'sspecialAirHit') : null;
M.sspecialAir.then = () => targets().some(inReach) ? 'sspecialAirHit' : null;
M.sspecialHit.onHit = M.sspecialAirHit.onHit = () => { FT.vel.x *= 0.1; FT.vel.z *= 0.1; };
M.sspecial.arenaK = M.sspecialAir.arenaK = 2.2;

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
M.uspecialThrow.throw.f = 1;

M.dspecial.tick = M.dspecialOff.tick = f => { if (f === 1) FT.gnLw = 1; FT.vel.x *= FT.gnLw; FT.vel.z *= FT.gnLw; return true; };
M.dspecial.onHit = M.dspecialOff.onHit = () => { if (FT.gnLw === 1) FT.gnLw = GN.lHitSpd; };
M.dspecial.offEdge = keep('dspecialOff'); M.dspecialOff.onLand = () => { keep('dspecial')(); FT.vel.y = 0; };
M.dspecial.then = () => 'dspecialEnd'; M.dspecialOff.then = () => 'dspecialEndAir';
M.dspecialEnd.tick = () => { if (FT.cmd2) { const k = Math.max(0, 1 - S.FA.friction * GN.lGroundTraction / Math.max(1e-6, Math.hypot(FT.vel.x, FT.vel.z))); FT.vel.x *= k; FT.vel.z *= k; return true; } return false; };
M.dspecialAir.onLand = () => { startMove('dspecialAirEnd'); FT.vel.y = 0; };
M.dspecialAir.then = () => 'dspecialAirEndAir';
M.dspecialAirEnd.tick = () => { if (FT.cmd2) { const k = Math.max(0, 1 - S.FA.friction * GN.lAirLandTraction / Math.max(1e-6, Math.hypot(FT.vel.x, FT.vel.z))); FT.vel.x *= k; FT.vel.z *= k; return true; } return false; };
Object.assign(GANONDORF_MOVES, grabSet({
  grab: fromFD('grab'), dashgrab: fromFD('dashgrab', { fric: 0.45 }),
  pummel: pummelFD(FD),
  fthrow: fromFD('fthrow', { grip: 'fistR' }), bthrow: fromFD('bthrow', { grip: 'fistR' }),
  uthrow: fromFD('uthrow', { grip: 'fistR' }), dthrow: fromFD('dthrow', { grip: 'fistR', slam: true }),
}));
M.dthrow.throw.bounce = true;
for (const [n, f] of Object.entries({ fthrow: 18, bthrow: 20, uthrow: 15, dthrow: 20 })) M[n].throw.f = Math.min(f, M[n].total - 1);
const BOX_K = 1.2, HIT_EXT = 3;
const blade = (dmg, a, bkb, kbg) => [hit(78, 0, 5, 0, 3.2 * BOX_K, dmg, a, bkb, kbg, 'slash'), hit(78, 0, 9.5, 0, 3.6 * BOX_K, dmg, a, bkb, kbg, 'slash'), hit(78, 0, 14, 0, 3.6 * BOX_K, dmg, a, bkb, kbg, 'slash'), hit(78, 0, 17.5, 0, 3.6 * BOX_K, dmg, a, bkb, kbg, 'slash'),
  hit(67, 0, 0, 0, 3.4, dmg, a, bkb, kbg, 'slash'), hit(66, 0, 0, 0, 3.4, dmg, a, bkb, kbg, 'slash'), hit(17, 0, 0, 0, 4.5, dmg, a, bkb, kbg, 'slash')];
const SW = n => ['marth/melee/' + n], SW_RATE = 0.85;
const swordMove = (clip, total, f0, f1, dmg, bkb, kbg, o = {}) => addHits({ clip, total, iasa: total, hb: [], keys: M.jab1.keys, lagSet: true, arenaMob: true, mobK: 1, ...o }, [{ start: f0, end: f1 + HIT_EXT, hitboxes: blade(dmg, 361, bkb, kbg) }]);
const stretch = segs => {
  const P = [[0, 0]]; let e = 0, c = 0;
  for (const [c1, k] of segs) { e += (c1 - c) * k; c = c1; P.push([e, c]); }
  const T = x => { for (let i = 1; i < P.length; i++) if (x <= P[i][0]) return P[i - 1][1] + (x - P[i - 1][0]) * (P[i][1] - P[i - 1][1]) / (P[i][0] - P[i - 1][0]); return c; };
  T.f = cf => { for (let i = 1; i < P.length; i++) if (cf <= P[i][1]) return Math.round(P[i - 1][0] + (cf - P[i - 1][1]) * (P[i][0] - P[i - 1][0]) / (P[i][1] - P[i - 1][1])) + 1; return Math.round(e) + 1; };
  T.total = Math.ceil(e) + 1; return T;
};
const fairT = stretch([[13, 1.6], [19, 1], [44, 1.6]]);
const smashT = stretch([[21, 1.25], [62, 1.05]]);
const LIGHT_K = 0.75, AIR_K = 0.65;
const ftiltT = stretch([[42, 1 / LIGHT_K]]), jabT = stretch([[24, 1 / LIGHT_K]]), airT = stretch([[24, 1 / AIR_K]]);
Object.assign(GANONDORF_MOVES, {
  swordFtilt: swordMove('sword_ftilt', ftiltT.total, ftiltT.f(5), ftiltT.f(8), 14, 15, 100, { clipT: ftiltT, next: ['swordJab', ftiltT.f(23), ftiltT.f(39)], hitNext: true, grunt: 0.7, swingSfx: [[ftiltT.f(5), SW(159), SW_RATE, 0.55]] }),
  swordJab: swordMove('sword_jab', jabT.total, jabT.f(5), jabT.f(7), 10, 10, 100, { clipT: jabT, skipTo: jabT.f(5) - 1, grunt: 0.7, swingSfx: [[jabT.f(5), SW(159), SW_RATE, 0.55]] }),
  swordSmash: swordMove('sword_fsmash', smashT.total, smashT.f(21), smashT.f(24), 26, 45, 105, { clipT: smashT, mobK: 0.7, grunt: 1, swingSfx: [[smashT.f(21), SW(158), SW_RATE, 0.65]] }),
  swordAir: swordMove('sword_jab_air', airT.total, airT.f(5), airT.f(7), 10, 10, 100, { clipT: airT, air: true, landLag: 10, ac: [1, airT.total], grunt: 0.7, swingSfx: [[airT.f(5), SW(160), SW_RATE, 0.55]] }),
  swordFair: addHits({ clip: 'fair', clipT: fairT, total: fairT.total, iasa: fairT.total, hb: [], keys: M.jab1.keys, lagSet: true, air: true, landLag: 40, ac: [1, fairT.total], landClip: 'fair_landing', grunt: 1, swingSfx: [[fairT.f(13), SW(158), SW_RATE, 0.65]] },
    [{ start: fairT.f(13), end: fairT.f(18) + HIT_EXT, hitboxes: [...blade(36, 361, 90, 110), hit(67, 0, 0, 4.7, 5.1 * BOX_K, 36, 361, 90, 110)] }]),
});
Object.assign(GANONDORF_MOVES, {
  swordFsmash: buildMove(SFD, 'ult_fsmash', { chargeKey: 'smash', grunt: 0 }),
  swordUsmash: buildMove(SFD, 'ult_usmash', { chargeKey: 'usmash', grunt: 0 }),
  swordDsmash: buildMove(SFD, 'ult_dsmash', { chargeKey: 'smash', grunt: 0 }),
});
if (MELEE_SOUNDS.ganondorf && MELEE_SOUNDS.ganondorf.moves) Object.assign(MELEE_SOUNDS.ganondorf.moves, GANONDORF_SWORD_SND);
export const GANONDORF_PARTSEL = g => g === '1' && !(FT.flt > 0) && ((S.arena || S.wpnPreview) && FT.wpn === 1 || FT.state === 'victory' && FT.winN === 3) ? 0 : undefined;
const ARM_HOLD = 0.8;
export const GANONDORF_SWORD_POSE = { run: { joint_64: [0.0079, -0.1447, 0.1479, 0.9783, ARM_HOLD],
  joint_66: [-0.4025, -0.3024, -0.1752, 0.8461], joint_67: [-0.0291, 0.1206, -0.1073, 0.9865], joint_69: [0.4941, 0.0964, 0.1372, 0.8531] }, idle: { joint_22: [0.0600, 0.4983, 0.1555, 0.8509], joint_23: [-0.0988, -0.1297, -0.4953, 0.8533], joint_65: [0.3110, -0.6384, 0.6910, 0.1352],
  joint_66: [-0.4636, -0.4308, 0.0774, 0.7704], joint_67: [0.1392, -0.0087, -0.3357, 0.9316], joint_69: [0.3834, -0.0917, -0.0096, 0.9190] } };
export const GANONDORF_FLOAT_POSE = { joint_06: [-0.0461, -0.0047, 0.0590, 0.9972],
  joint_07: [-0.0002, -0.0023, 0.1377, 0.9905],
  joint_09: [-0.1656, -0.0379, 0.3404, 0.9248],
  joint_12: [0.0558, 0.0060, 0.0589, 0.9967],
  joint_13: [0.0001, 0.0037, 0.1379, 0.9904],
  joint_15: [0.1647, 0.0315, 0.3416, 0.9247],
  joint_18: [-0.1862, 0.0015, 0.0003, 0.9825],
  joint_22: [0.1449, 0.1384, -0.7871, 0.5834],
  joint_23: [-0.0061, 0.2172, -0.6310, 0.7447],
  joint_25: [-0.5591, 0.2444, -0.6192, 0.4941],
  joint_26: [0.0000, 0.5765, 0.0000, 0.8171, [1.6897, -0.5400, 0.1396]],
  joint_27: [0.0000, 0.2925, -0.0000, 0.9563, [0.6336, -0.0070, -0.1079]],
  joint_28: [0.0000, 0.5765, 0.0000, 0.8171, [1.7226, -0.1600, 0.0770]],
  joint_29: [-0.0000, 0.2925, 0.0000, 0.9563, [0.6507, 0.0400, -0.1051]],
  joint_30: [0.0000, 0.5765, 0.0000, 0.8171, [1.7086, 0.2500, 0.1463]],
  joint_31: [0.0000, 0.2925, 0.0000, 0.9563, [0.5923, 0.0200, -0.0015]],
  joint_32: [0.0000, 0.5765, 0.0000, 0.8171, [1.6091, 0.6000, 0.2171]],
  joint_33: [0.0000, 0.2925, -0.0000, 0.9563, [0.4484, 0.0400, 0.1004]],
  joint_34: [0.0466, 0.2374, 0.0524, 0.9689],
  joint_35: [-0.0477, -0.0588, 0.3882, 0.9184],
  joint_37: [-0.4170, -0.0000, 0.0000, 0.9089, [-0.0004, 0.5422, -2.5989]],
  joint_38: [0.0012, 0.0000, 0.0000, 1.0000, [-0.0000, 0.0763, -2.8542]],
  joint_39: [-0.1451, 0.0000, 0.0000, 0.9894, [0.0000, 0.0018, -3.2035]],
  joint_40: [-0.0362, 0.0000, 0.0000, 0.9993, [0.0000, 0.0262, -3.3135]],
  joint_42: [-0.4129, -0.0580, 0.1265, 0.9001, [2.1323, 0.8574, -2.8032]],
  joint_43: [0.0012, 0.0698, -0.0001, 0.9976, [-0.0706, 0.0765, -3.1948]],
  joint_44: [-0.1431, 0.0522, 0.0169, 0.9882, [-0.0309, -0.0004, -3.3173]],
  joint_45: [-0.0362, 0.0349, 0.0013, 0.9987, [-0.0143, 0.0245, -3.3045]],
  joint_47: [-0.4129, 0.0580, -0.1265, 0.9001, [-2.1332, 0.8574, -2.8032]],
  joint_48: [0.0012, -0.0698, 0.0001, 0.9976, [-0.0789, 0.0765, -3.1948]],
  joint_49: [-0.1431, -0.0522, -0.0169, 0.9882, [-0.0240, 0.0133, -3.3266]],
  joint_50: [-0.0362, -0.0349, -0.0013, 0.9987, [-0.0184, 0.0282, -3.3046]],
  joint_54: [0.2029, 0.0000, 0.0000, 0.9792],
  joint_66: [-0.1543, -0.1155, -0.7698, 0.6085, [0.0012, 0.0008, 0.0003]],
  joint_67: [0.0053, -0.1845, -0.5450, 0.8179, [3.1447, 0.0023, -0.0008]],
  joint_69: [0.3590, -0.4586, -0.5230, 0.6223, [3.5609, 0.1012, 0.0495]],
  joint_70: [0.0023, -0.5765, 0.0003, 0.8171, [1.6891, -0.5400, -0.1408]],
  joint_71: [-0.0019, -0.2925, 0.0124, 0.9562, [0.5983, 0.0047, 0.1019]],
  joint_72: [-0.0032, -0.5765, -0.0035, 0.8171, [1.7230, -0.1602, -0.0777]],
  joint_73: [-0.0001, -0.2925, -0.0028, 0.9563, [0.6501, 0.0391, 0.1061]],
  joint_74: [-0.0028, -0.5765, -0.0032, 0.8171, [1.7101, 0.2499, -0.1465]],
  joint_75: [-0.0001, -0.2925, -0.0025, 0.9563, [0.5931, 0.0200, 0.0012]],
  joint_76: [0.0023, -0.5765, 0.0003, 0.8171, [1.6116, 0.6003, -0.2168]],
  joint_77: [-0.0001, -0.2925, 0.0011, 0.9563, [0.4496, 0.0391, -0.1007]],
  joint_79: [-0.0465, -0.2376, 0.0524, 0.9688],
  joint_80: [0.0478, 0.0583, 0.3883, 0.9184, [0.6511, 0.0237, -0.0090]] };
nameMoves(GANONDORF_MOVES);
export const GANONDORF_ROOTV = { uspecial_throw: 'apply', uspecial: 'strip', uspecial_air: 'strip', dspecial: 'apply', dspecial_air: 'apply' };
export const GANONDORF_PARTS = { def: { lo: -1, 1: -1 }, rows: { _: { lo: [[86, 87, 88, 89]], 1: [[82, 83, 84, 85]] } } };
