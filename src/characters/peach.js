import { FT } from '../fighter/state.js';
import { RIGS } from '../fighter/rig.js';
import { grabSet } from '../fighter/grabs.js';
import { startMove } from '../fighter/actions.js';
import { MU } from '../fighter/melee.js';
import { srnd } from '../core/util.js';
import { fromFD as buildMove, nameMoves, pummelFD, hit, addHits } from '../fighter/framedata.js';
import { PEACH_FD as FD } from './peach-frames.js';
import { peachSpecials } from './peach-specials.js';

RIGS.peach = { hips: 'joint_02', spine: ['joint_66'], torso: 'joint_66', head: 'joint_86', shL: 'joint_70', elL: 'joint_71', fistL: 'joint_72', shR: 'joint_96', elR: 'joint_97', fistR: 'joint_98', hipL: 'joint_06', knL: 'joint_07', footL: 'joint_09', toeL: 'joint_10', hipR: 'joint_12', knR: 'joint_13', footR: 'joint_15', toeR: 'joint_16' };
export const PEACH_FA = { walkAccel: 0.1 * MU, runAccel: 0.1 * MU, wdSpeed: 0.2, jumpH: 0.7 * MU, jumpHMax: 1.1 * MU, djumpH: 0.9 * MU, maxJumps: 2 };

const fromFD = (n, o) => buildMove(FD, n, o);
const throwMove = (clip, rel, inAir) => fromFD('nspecial', { ...(inAir ? asp : sp), clip, total: 23, iasa: 23, landLag: 4, rel, noRoot: true, ev: null });
const TDIR = () => FT.throwDir === 'up' ? 'Hi' : FT.throwDir === 'down' ? 'Lw' : 'F';
const S4 = ['fsmashClub', 'fsmashPan', 'fsmashRacket'];
const air = { air: true }, sp = { special: true }, asp = { air: true, special: true, landLag: 10 };
export const PEACH_MOVES = {
  jab1: fromFD('jab1', { next: ['jab2', 3, 16] }),
  jab2: fromFD('jab2'),
  dashattack: fromFD('dashattack'),
  ftilt: fromFD('ftilt_m'),
  utilt: fromFD('utilt'), dtilt: fromFD('dtilt'),
  fsmash: fromFD('fsmash_club', { chargeKey: 'smash', pick: () => { let i; do i = Math.floor(srnd() * 3); while (i === (FT.peS4 || 0) - 1); FT.peS4 = i + 1; return S4[i]; } }),
  fsmashClub: fromFD('fsmash_club', { chargeKey: 'smash' }), fsmashPan: fromFD('fsmash_pan', { chargeKey: 'smash' }), fsmashRacket: fromFD('fsmash_racket', { chargeKey: 'smash' }), usmash: fromFD('usmash', { chargeKey: 'usmash' }), dsmash: fromFD('dsmash', { chargeKey: 'smash' }),
  nair: fromFD('nair', air), fair: fromFD('fair', air), bair: fromFD('bair', air), uair: fromFD('uair', air), dair: fromFD('dair', air),
  nspecial: fromFD('dspecial', { ...sp, counter: [10, 30] }), nspecialAir: fromFD('dspecial_air', { ...asp, counter: [10, 30] }),
  nspecialHit: fromFD('dspecial_hit', sp), nspecialHitAir: fromFD('dspecial_hit_air', asp),
  sspecial: fromFD('sspecial_start', { ...sp, noRoot: true }), sspecialAir: fromFD('sspecial_start_air', { ...asp, noRoot: true }),
  sspecialJump: fromFD('sspecial_jump', { ...asp, noRoot: true }),
  sspecialEnd: fromFD('sspecial_end', { ...sp, noRoot: true }), sspecialEndAir: fromFD('sspecial_end_air', { ...asp, noRoot: true }), sspecialEndAir2: fromFD('sspecial_end_air2', { ...asp, noRoot: true }),
  uspecial: fromFD('uspecial_start', sp), uspecialAir: fromFD('uspecial_start_air', asp),
  float: fromFD('float', air), floatFallF: fromFD('float', { ...air, clip: 'double_jump_forward' }), floatFallB: fromFD('float', { ...air, clip: 'double_jump_back' }),
  uspecialOpen: fromFD('parasol_open', { ...asp, helpless: true, landLag: 30 }), uspecialFloat: fromFD('parasol_fall', { ...asp, helpless: true, landLag: 30 }),
  dspecial: fromFD('nspecial', { ...sp, groundOnly: true }),
  itemThrow: { ...fromFD('nspecial', sp), pick: () => 'itemThrow' + TDIR() }, itemThrowAir: { ...fromFD('nspecial', asp), pick: () => 'itemThrowAir' + TDIR() },
  itemThrowF: throwMove('item_throw', 10, false), itemThrowAirF: throwMove('item_throw_air', 10, true),
  itemThrowB: throwMove('item_throw_b', 9, false), itemThrowAirB: throwMove('item_throw_air_b', 9, true),
  itemThrowHi: throwMove('item_throw_hi', 11, false), itemThrowAirHi: throwMove('item_throw_air_hi', 11, true),
  itemThrowLw: throwMove('item_throw_lw', 9, false), itemThrowAirLw: throwMove('item_throw_air_lw', 10, true),
};
const blade = (dmg, bkb) => [[109, 3408, 1278], [109, 1704, 1278], [109, 0, 852], [69, 0, 800]].map(([b, y, sz]) => hit(b, 0, y / 256, 0, sz / 256, dmg, 361, bkb, 100, 'slash'));
const swing = (clip, total, wins, dmg, bkb, o = {}) => addHits(fromFD('jab1', { clip, total, iasa: total, hb: [], next: null, ev: null, ...o }), wins.map(([start, end]) => ({ start, end, hitboxes: blade(dmg, bkb) })));
Object.assign(PEACH_MOVES, {
  swordJab: swing('sword_jab', 24, [[9, 11]], 7, 10),
  swordTilt: swing('sword_ftilt', 42, [[14, 17]], 11, 15),
  swordSmash: swing('sword_fsmash', 60, [[17, 20]], 15, 28, { charge: 11, chargeKey: 'smash' }),
  swordDash: swing('sword_dash', 46, [[2, 4], [14, 16]], 10, 8),
  itemGet: fromFD('jab1', { clip: 'item_get', total: 8, iasa: 8, hb: [], next: null, ev: null }),
  itemGetAir: fromFD('nair', { clip: 'item_get', total: 8, iasa: 8, hb: [], ev: null, air: true, special: true, landLag: 4 }),
});
const M = PEACH_MOVES;
const keep = n => () => { const f = FT.f; startMove(n); FT.f = f; };
for (const [g, a] of [['nspecial', 'nspecialAir'], ['nspecialHit', 'nspecialHitAir'], ['sspecialEnd', 'sspecialEndAir']]) { M[g].offEdge = keep(a); M[a].onLand = keep(g); }
M.sspecialEndAir2.onLand = keep('sspecialEnd');
peachSpecials(M);
Object.assign(PEACH_MOVES, grabSet({
  grab: fromFD('grab'), dashgrab: fromFD('dashgrab', { fric: 0.45 }),
  pummel: pummelFD(FD),
  fthrow: fromFD('fthrow', { grip: 'fistR' }), bthrow: fromFD('bthrow', { grip: 'fistR' }),
  uthrow: fromFD('uthrow', { grip: 'fistR' }), dthrow: fromFD('dthrow', { grip: 'fistR', slam: true }),
}));
for (const [n, f] of Object.entries({ fthrow: 15, bthrow: 21, uthrow: 25, dthrow: 43 })) M[n].throw.f = Math.min(f, M[n].total - 1);
nameMoves(PEACH_MOVES);
export const PEACH_ROOTV = { uspecial_start: 'apply', uspecial_start_air: 'apply', double_jump_forward: 'apply', double_jump_back: 'apply' };
export const PEACH_PARTS = {
  def: { lo: -1, 2: 0, 3: -1, 4: 0, 5: 0 },
  rows: {
    _: { lo: [[44, 45, 62, 63, 64, 65, 68, 69, 70, 71, 72, 73, 29, 30, 66, 67]], 2: [[50, 51]], 3: [[55, 56, 57, 58], [74, 75, 76], [77, 78, 79, 80]], 4: [[4, 5, 6], [59, 60, 61]] },
    Ye: { lo: [[40, 41, 64, 65, 66, 67, 70, 71, 72, 73, 74, 75, 25, 26, 68, 69]], 2: [[43, 44]], 3: [[57, 58, 59, 60], [76, 77, 78], [79, 80, 81, 82]], 4: [[3, 4, 5], [61, 62, 63]], 5: [[45, 46, 47, 48, 49, 50, 51]] },
  },
};
