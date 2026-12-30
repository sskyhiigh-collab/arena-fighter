import { S } from '../state.js';
import { IN, held } from '../core/input.js';
import { FT, friction, hsp } from '../fighter/state.js';
import { RIGS } from '../fighter/rig.js';
import { grabSet } from '../fighter/grabs.js';
import { airDrift, startMove } from '../fighter/actions.js';
import { fireArrow, throwRang, pullBomb, throwBomb } from '../fighter/projectiles.js';
import { fromFD as buildMove, nameMoves, pummelFD } from '../fighter/framedata.js';
import { PLUTO_FD as FD } from './pluto-frames.js';
import { BOW_ANIM } from './pluto-bow-anim.js';

RIGS.pluto = { hips: 'joint_02', spine: ['joint_17'], torso: 'joint_17', head: 'joint_39', shL: 'joint_20', elL: 'joint_22', fistL: 'joint_23', shR: 'joint_52', elR: 'joint_54', fistR: 'joint_55', hipL: 'joint_06', knL: 'joint_07', footL: 'joint_09', toeL: 'joint_10', hipR: 'joint_12', knR: 'joint_13', footR: 'joint_15', toeR: 'joint_16' };

export const PLUTO_FA = {
  walkMax: 0.13, walkAccel: 0.014, dashInit: 0.15, dashMax: 0.15, dashFrames: 12, runMax: 0.15, runAccel: 0.012, wdSpeed: 0.17,
  friction: 0.0115, jumpSquat: 6, fullHop: 0.3, shortHop: 0.18, jumpH: 0.05, jumpHMax: 0.12, djump: 0.27, djumpH: 0.08,
  gravity: 0.0127, terminal: 0.245, fastFall: 0.34, airAccel: 0.009, airMax: 0.115, airFriction: 0.0006, maxJumps: 2, landLag: 4,
};

const doing = re => (FT.state === 'attack' || FT.state === 'aerial') && FT.move && re.test(FT.move.name || '');
const RANG_AT = 24;
const bowOut = () => doing(/^nspecial/) || FT.wpn === 1 && FT.state !== 'attack' && FT.state !== 'aerial',     hooking = () => doing(/^(dash)?grab$/), bombInHand = () => FT.bomb > 0,
  bowState = () => {
    if (FT.wpn === 1 && FT.upC && !doing(/^nspecial/)) {
      const M = S.MOVES, st = FT.upC === (M.nspecialAir || {}).clip ? 3 : FT.upC === (M.nspecialLoopAir || {}).clip ? 4 : FT.upC === (M.nspecialEndAir || {}).clip ? 5 : -1;
      return st < 0 ? null : [st, st === 4 ? FT.upT % Math.round(BOW_ANIM.states[4].end) : Math.round(FT.upT)];
    }
    if (!doing(/^nspecial/)) return null; const n = FT.move.name, s = /Loop/.test(n) ? 1 : /End/.test(n) ? 2 : 0, st = s + (/Air$/.test(n) ? 3 : 0), f = Math.max(0, FT.f - 1);
    return [st, s === 1 ? f % Math.round(BOW_ANIM.states[st].end) : f]; },
  rangInHand = () => doing(/^sspecial(N|Alt|AirN|AirAlt)$/) && FT.f < RANG_AT;
export const PLUTO_PROPS = [
  { model: 'models/pluto-bow.glb', bone: 'joint_64', article: 1, show: bowOut, anim: { data: BOW_ANIM, at: bowState } },
  { model: 'models/pluto-hookshot.glb', bone: 'joint_67', show: hooking },
  { model: 'models/pluto-bomb.glb', bone: 'joint_67', show: bombInHand },
  { model: 'models/pluto-boomerang.glb', bone: 'joint_67', show: rangInHand },
];
export const PLUTO_GEAR = { arrow: 'models/pluto-arrow.glb', rang: 'models/pluto-boomerang.glb', bomb: 'models/pluto-bomb.glb' };

const fromFD = (n, o) => buildMove(FD, n, o);
const air = { air: true }, sp = { special: true, noRoot: true }, asp = { air: true, special: true, noRoot: true };
export const PLUTO_MOVES = {
  jab1: fromFD('jab1', { next: ['jab2', 3, 23] }),
  jab2: fromFD('jab2', { next: ['jab3', 3, 20], rapid: 9 }),
  jab3: fromFD('jab3'),
  rapidA: fromFD('rapidjabs_start', { loop: 'rapidLoop', loopEnd: 'rapidEnd' }),
  rapidLoop: fromFD('rapidjabs_loop', { loop: 'rapidLoop', loopEnd: 'rapidEnd' }),
  rapidEnd: fromFD('rapidjabs_end'),
  dashattack: fromFD('dashattack'),
  ftilt: fromFD('ftilt_m'), utilt: fromFD('utilt'), dtilt: fromFD('dtilt'),
  fsmash: fromFD('fsmash_m', { chargeKey: 'smash', next: ['fsmash2', 20, 40] }),
  usmash: fromFD('usmash', { chargeKey: 'usmash' }), dsmash: fromFD('dsmash', { chargeKey: 'smash' }),
  nair: fromFD('nair', air), fair: fromFD('fair', air), bair: fromFD('bair', air), uair: fromFD('uair', air), dair: fromFD('dair', air),
  nspecial: fromFD('nspecial_start', sp), nspecialLoop: fromFD('nspecial_loop', sp), nspecialEnd: fromFD('nspecial_end', sp),
  nspecialAir: fromFD('nspecial_start_air', asp), nspecialLoopAir: fromFD('nspecial_loop_air', asp), nspecialEndAir: fromFD('nspecial_end_air', asp),
  sspecialN: fromFD('sspecial', { ...sp, shots: [RANG_AT] }), sspecialAlt: fromFD('sspecial_alt', { ...sp, shots: [RANG_AT] }),
  sspecialAirN: fromFD('sspecial_air', { ...asp, shots: [RANG_AT] }), sspecialAirAlt: fromFD('sspecial_air_alt', { ...asp, shots: [RANG_AT] }),
  sspecialCatch: fromFD('sspecial_catch', sp), sspecialCatchAir: fromFD('sspecial_catch_air', asp),
  uspecial: fromFD('uspecial', { ...sp, landLag: 20 }), uspecialAir: fromFD('uspecial_air', { ...asp, helpless: true, landLag: 20 }),
  dspecial: fromFD('dspecial', sp), dspecialAir: fromFD('dspecial_air', asp),
  itemThrow: fromFD('sspecial', { ...sp, clipFrom: 16, total: 22, iasa: 18, shots: [RANG_AT - 16] }),
  itemThrowAir: fromFD('sspecial_air', { ...asp, clipFrom: 16, total: 22, iasa: 18, shots: [RANG_AT - 16] }),
};
const M = PLUTO_MOVES;
const FSM2_AT = 22;
M.fsmash2 = fromFD('fsmash_m', { clip: 'fsmash_m_2', total: 60, iasa: 60 });
delete M.fsmash2.charge; delete M.fsmash2.chargeClip;
for (const h of M.fsmash2.hb) { const d = FSM2_AT - h.f[0]; h.f = [h.f[0] + d, h.f[1] + d]; h.dmg += 2; }
M.sspecial = { pick: () => held('smash') ? 'sspecialAlt' : 'sspecialN' };
M.sspecialAir = { pick: () => held('smash') ? 'sspecialAirAlt' : 'sspecialAirN' };
M.sspecialN.fire = M.sspecialAirN.fire = () => throwRang(false);
M.sspecialAlt.fire = M.sspecialAirAlt.fire = () => throwRang(true);
export function plutoCatch() {
  if (FT.state === 'idle' || FT.state === 'walk') startMove('sspecialCatch');
  else if (FT.state === 'air') startMove('sspecialCatchAir');
}
for (const s of ['', 'Air']) {
  M['nspecial' + s].tick = f => {
    if (f === 1) FT.bow = 0;
    FT.bow++;
    if (f >= 12 && !held('spec')) { startMove('nspecialEnd' + s); return true; }
    return bowDrift();
  };
  M['nspecial' + s].then = () => held('spec') ? 'nspecialLoop' + s : 'nspecialEnd' + s;
  M['nspecialLoop' + s].tick = () => {
    FT.bow++;
    if (!held('spec')) { startMove('nspecialEnd' + s); return true; }
    return bowDrift();
  };
  M['nspecialLoop' + s].then = () => 'nspecialLoop' + s;
  M['nspecialEnd' + s].tick = () => bowDrift();
  M['nspecialEnd' + s].shots = [2];
  M['nspecialEnd' + s].fire = () => fireArrow(Math.min(1, FT.bow / 60));
}
function bowDrift() {
  if (FT.grounded) { friction(0.02); return true; }
  FT.vel.y = Math.max(FT.vel.y - S.FA.gravity, -S.FA.terminal * 0.8); airDrift(0.6);
  return true;
}
M.dspecial.fire = M.dspecialAir.fire = () => pullBomb();
M.itemThrow.fire = M.itemThrowAir.fire = () => throwBomb(FT.throwDir, FT.throwHard);
M.itemThrowAir.tick = () => bowDrift();
M.uspecialAir.tick = f => {
  if (f < 5) { FT.vel.multiplyScalar(0.8); return true; }
  if (f === 5) { FT.vel.y = S.arena ? 0.33 : 0.22; return true; }
  FT.vel.y = Math.max(-S.FA.terminal, FT.vel.y - 0.012);
  FT.vel.x += IN.x * 0.006; FT.vel.z += IN.z * 0.006;
  const h = hsp(), cap = 0.1; if (h > cap) { FT.vel.x *= cap / h; FT.vel.z *= cap / h; }
  return true;
};
M.uspecial.tick = () => { if (FT.grounded) friction(0.02); return FT.grounded; };
Object.assign(PLUTO_MOVES, grabSet({
  grab: fromFD('grab', { hook: { from: 10, out: 17, hold: 20, back: 44, max: 2.2 } }),
  dashgrab: fromFD('dashgrab', { fric: 0.45, hook: { from: 11, out: 17, hold: 20, back: 46, max: 2.2 } }),
  pummel: pummelFD(FD),
  fthrow: fromFD('fthrow', { grip: 'fistR' }), bthrow: fromFD('bthrow', { grip: 'fistR' }),
  uthrow: fromFD('uthrow', { grip: 'fistR' }), dthrow: fromFD('dthrow', { grip: 'fistR', slam: true }),
}));
for (const [n, f] of Object.entries({ fthrow: 16, bthrow: 16, uthrow: 27, dthrow: 28 })) M[n].throw.f = Math.min(f, M[n].total - 1);
nameMoves(PLUTO_MOVES);
export const PLUTO_ROOTV = { uspecial_air: 'strip' };
