import * as THREE from 'three';
import { FT } from '../fighter/state.js';
import { RIGS } from '../fighter/rig.js';
import { grabSet } from '../fighter/grabs.js';
import { startMove } from '../fighter/actions.js';
import { MU } from '../fighter/melee.js';
import { fromFD as buildMove, nameMoves, pummelFD, hit, addHits } from '../fighter/framedata.js';
import { NESS_FD as FD } from './ness-frames.js';
import { nessSpecials } from './ness-specials.js';

RIGS.ness = { hips: 'joint_02', spine: ['joint_05'], torso: 'joint_05', head: 'joint_23', shL: 'joint_08', elL: 'joint_09', fistL: 'joint_10', shR: 'joint_30', elR: 'joint_31', fistR: 'joint_32', hipL: 'joint_48', knL: 'joint_49', footL: 'joint_51', toeL: 'joint_52', hipR: 'joint_55', knR: 'joint_56', footR: 'joint_58', toeR: 'joint_59' };
export const NESS_FA = { walkAccel: 0.1 * MU, runAccel: 0.04 * MU, wdSpeed: 0.2, jumpH: 1.0 * MU, jumpHMax: 1.3 * MU, djumpH: 0.8 * MU, maxJumps: 2 };

const fromFD = (n, o) => buildMove(FD, n, o);
const air = { air: true }, sp = { special: true }, asp = { air: true, special: true, landLag: 10 };
const ABSORB = { absorb: true, counter: [0, 9999] };
export const NESS_MOVES = {
  jab1: fromFD('jab1', { next: ['jab2', 3, 16] }),
  jab2: fromFD('jab2', { next: ['jab3', 3, 18] }), jab3: fromFD('jab3'),
  dashattack: fromFD('dashattack'),
  ftilt: fromFD('ftilt_m', { angled: ['ftilt_h', 'ftilt_m', 'ftilt_l'] }), ftilt_h: fromFD('ftilt_h'), ftilt_m: fromFD('ftilt_m'), ftilt_l: fromFD('ftilt_l'),
  utilt: fromFD('utilt'), dtilt: fromFD('dtilt'),
  fsmash: fromFD('fsmash_m', { chargeKey: 'smash' }), usmash: fromFD('usmash', { chargeKey: 'usmash' }), dsmash: fromFD('dsmash', { chargeKey: 'smash' }),
  usmashCharge: addHits(fromFD('usmash', { hb: [], clipHold: 11, total: 9999, iasa: 9999, chargeMul: 0, ev: null }), [{ start: 1, end: 9999, hitboxes: [hit(61, 0, 0, 0, 500 / 255, 4, 80, 20, 50)] }]),
  dsmashCharge: addHits(fromFD('dsmash', { hb: [], clipHold: 11, total: 9999, iasa: 9999, chargeMul: 0, ev: null }), [{ start: 1, end: 9999, hitboxes: [hit(61, 0, 0, 0, 500 / 255, 4, 80, 20, 50)] }]),
  usmashRelease: fromFD('usmash_charge_loop', { clip: 'usmash', chargeMul: 0.3671875, chargeMax: 60 }),
  dsmashRelease: fromFD('dsmash_charge_loop', { clip: 'dsmash', chargeMul: 0.3671875, chargeMax: 60 }),
  nair: fromFD('nair', air), fair: fromFD('fair', air), bair: fromFD('bair', air), uair: fromFD('uair', air), dair: fromFD('dair', air),
  nspecial: fromFD('nspecial_start', sp), nspecialHold: fromFD('nspecial_hold', sp), nspecialRelease: fromFD('nspecial_hold2', sp), nspecialEnd: fromFD('nspecial_end', sp),
  nspecialAir: fromFD('nspecial_start_air', asp), nspecialHoldAir: fromFD('nspecial_hold_air', asp), nspecialReleaseAir: fromFD('nspecial_hold2_air', asp),
  nspecialEndAir: fromFD('nspecial_end_air', { ...asp, helpless: true, landLag: 30, helpLag: 30 }),
  sspecial: fromFD('sspecial', sp), sspecialAir: fromFD('sspecial_air', { ...asp, landLag: 30 }),
  uspecial: fromFD('uspecial_start', sp), uspecialHold: fromFD('uspecial_hold', sp), uspecialEnd: fromFD('uspecial_end', sp),
  uspecialAir: fromFD('uspecial_start_air', asp), uspecialHoldAir: fromFD('uspecial_hold_air', asp),
  uspecialEndAir: fromFD('uspecial_end_air', { ...asp, helpless: true, landLag: 24, helpLag: 24 }),
  uspecialPKT2: fromFD('uspecial_air', { ...asp, helpless: true, landLag: 24, helpLag: 24, noRoot: true }),
  uspecialPKT2Ground: fromFD('uspecial', { ...sp, noRoot: true }),
  uspecialRebound: fromFD('uspecial_fall', { ...asp, helpless: true, landLag: 24, helpLag: 24, noRoot: true }),
  dspecial: fromFD('dspecial_start', sp), dspecialHold: fromFD('dspecial_hold', { ...sp, ...ABSORB }), dspecialHit: fromFD('dspecial_hit', { ...sp, ...ABSORB }), dspecialEnd: fromFD('dspecial_end', sp),
  dspecialAir: fromFD('dspecial_start_air', asp), dspecialHoldAir: fromFD('dspecial_hold_air', { ...asp, ...ABSORB }), dspecialHitAir: fromFD('dspecial_hit_air', { ...asp, ...ABSORB }), dspecialEndAir: fromFD('dspecial_end_air', asp),
};
const M = NESS_MOVES;
const keep = n => () => { const f = FT.f; startMove(n); FT.f = f; };
for (const [g, a] of [['sspecial', 'sspecialAir'], ['nspecialHold', 'nspecialHoldAir'], ['nspecialRelease', 'nspecialReleaseAir'], ['uspecialHold', 'uspecialHoldAir'], ['dspecialHold', 'dspecialHoldAir'], ['dspecialHit', 'dspecialHitAir'], ['dspecialEnd', 'dspecialEndAir']]) { M[g].offEdge = keep(a); M[a].onLand = keep(g); }
nessSpecials(M);
for (const n of ['nspecialHold', 'nspecialRelease', 'uspecialHold', 'dspecialHold', 'dspecialHit']) M[n].iasa = M[n + 'Air'].iasa = 9999;
Object.assign(NESS_MOVES, grabSet({
  grab: fromFD('grab'), dashgrab: fromFD('dashgrab', { fric: 0.45 }),
  pummel: pummelFD(FD),
  fthrow: fromFD('fthrow', { grip: 'fistR' }), bthrow: fromFD('bthrow', { grip: 'fistR' }),
  uthrow: fromFD('uthrow', { grip: 'fistR' }), dthrow: fromFD('dthrow', { grip: 'fistR', slam: true }),
}));
for (const [n, f] of Object.entries({ fthrow: 27, bthrow: 27, uthrow: 36, dthrow: 30 })) M[n].throw.f = Math.min(f, M[n].total - 1);
nameMoves(NESS_MOVES);
export const NESS_ROOTV = { double_jump_forward: 'apply', double_jump_back: 'apply' };
const isMove = (F, re) => (F.state === 'attack' || F.state === 'aerial') && re.test(F.moveName || '');
const yoyoOut = F => {
  if (isMove(F, /^(u|d)smashCharge$/)) return true;
  const end = /^u/.test(F.moveName || '') ? 49 : 60;
  return isMove(F, /^(u|d)smash(Release)?$/) && F.f > 2 && F.f <= end;
};
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
function yoyoLook(o, F) {
  const ball = o.getObjectByName('joint_01'); if (ball) ball.rotation.x += 0.436;
  let str = o.userData.str;
  if (!str) {
    str = o.userData.str = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 4, 1, true).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: 0xf2f2f2 }));
    str.userData.glb = true; str.frustumCulled = false; o.add(str);
    let r = o; while (r.parent && !r.getObjectByName('joint_35')) r = r.parent; o.userData.hand = r.getObjectByName('joint_35');
  }
  const h = o.userData.hand; if (!h) return;
  o.updateWorldMatrix(true, false); h.getWorldPosition(_a); o.worldToLocal(_a);
  _b.set(0, 0, 0); const len = _a.distanceTo(_b);
  str.position.copy(_b); str.scale.set(0.12, Math.max(1e-3, len), 0.12);
  str.quaternion.setFromUnitVectors(_UP, _a.sub(_b).normalize());
}
const _UP = new THREE.Vector3(0, 1, 0);
export const NESS_PROPS = [
  { model: 'models/ness-bat.glb', bone: 'joint_42', article: 1, attach: 0, show: F => isMove(F, /^fsmash/) },
  { model: 'models/ness-yoyo.glb', bone: 'joint_61', article: 1, attach: 0, show: yoyoOut, look: yoyoLook },
];
