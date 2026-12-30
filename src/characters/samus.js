import { S } from '../state.js';
import { IN, held, took } from '../core/input.js';
import { FT, friction, fwdX, fwdZ } from '../fighter/state.js';
import { RIGS, jointWorld } from '../fighter/rig.js';
import { fRoot } from '../fighter/body.js';
import { fxLoad, spawnFx } from '../fighter/meleefx.js';
import { missilePuff, efItem, grandchild } from '../fighter/efspawn.js';
import * as THREE from 'three';
import { grabSet } from '../fighter/grabs.js';
import { startMove } from '../fighter/actions.js';
import { MU } from '../fighter/melee.js';
import { fromFD as buildMove, nameMoves, pummelFD } from '../fighter/framedata.js';
import { fireChargeShot, fireMissile, dropSamusBomb, gearModel, gearPreload, cshotPose } from '../fighter/projectiles.js';
import { CH_SND, charSfx } from '../fighter/sounds.js';
import { sfx, sfxStop } from '../core/audio.js';
import { SAMUS_FD as FD } from './samus-frames.js';
import { wrap } from '../core/util.js';

RIGS.samus = { hips: 'joint_02', spine: ['joint_19'], torso: 'joint_19', head: 'joint_41', shL: 'joint_25', elL: 'joint_26', fistL: 'joint_27', shR: 'joint_47', elR: 'joint_48', fistR: 'joint_49', hipL: 'joint_06', knL: 'joint_07', footL: 'joint_09', toeL: 'joint_10', hipR: 'joint_13', knR: 'joint_14', footR: 'joint_16', toeR: 'joint_17' };

export const SAMUS_FA = { walkAccel: 0.1 * MU, runAccel: 0.06 * MU, wdSpeed: 0.17, jumpH: 1.0 * MU, jumpHMax: 1.3 * MU, djumpH: 0.9 * MU };

const U = v => v * MU;
const fromFD = (n, o) => buildMove(FD, n, o);
const air = { air: true }, sp = { special: true }, asp = { air: true, special: true, landLag: 10 };
export const SAMUS_MOVES = {
  jab1: fromFD('jab1', { next: ['jab2', 3, 20] }), jab2: fromFD('jab2'),
  dashattack: fromFD('dashattack'),
  ftilt: fromFD('ftilt_m', { angled: ['ftilt_h', 'ftilt_m', 'ftilt_l'] }), ftilt_h: fromFD('ftilt_h'), ftilt_m: fromFD('ftilt_m'), ftilt_l: fromFD('ftilt_l'),
  utilt: fromFD('utilt'), dtilt: fromFD('dtilt'),
  fsmash: fromFD('fsmash_m', { chargeKey: 'smash', angled: ['fsmash_h', 'fsmash_m', 'fsmash_l'] }),
  fsmash_h: fromFD('fsmash_h', { chargeKey: 'smash' }), fsmash_m: fromFD('fsmash_m', { chargeKey: 'smash' }), fsmash_l: fromFD('fsmash_l', { chargeKey: 'smash' }),
  usmash: fromFD('usmash', { chargeKey: 'usmash' }), dsmash: fromFD('dsmash', { chargeKey: 'smash' }),
  nair: fromFD('nair', air), fair: fromFD('fair', air), bair: fromFD('bair', air), uair: fromFD('uair', air), dair: fromFD('dair', air),
  nspecial: fromFD('nspecial_start', sp), nspecialCharge: fromFD('nspecial_charge', sp), nspecialCancel: fromFD('nspecial_cancel', sp), nspecialShoot: fromFD('nspecial_shoot', sp),
  nspecialAir: fromFD('nspecial_start_air', asp), nspecialShootAir: fromFD('nspecial_shoot_air', asp),
  sspecial: fromFD('sspecial', { ...sp, pick: () => held('smash') ? 'sspecialSmash' : 'sspecialHoming' }),
  sspecialHoming: fromFD('sspecial', sp), sspecialSmash: fromFD('sspecial_smash', sp),
  sspecialAir: fromFD('sspecial_air', { ...asp, pick: () => held('smash') ? 'sspecialSmashAir' : 'sspecialHomingAir' }),
  sspecialHomingAir: fromFD('sspecial_air', asp), sspecialSmashAir: fromFD('sspecial_smash_air', asp),
  uspecial: fromFD('uspecial', sp), uspecialAir: fromFD('uspecial_air', { ...asp, helpless: true, landLag: 24 }),
  dspecial: fromFD('dspecial', sp), dspecialAir: fromFD('dspecial_air', asp),
  dspecialHit: fromFD('dspecial_hit_air', { ...asp, clip: 'dspecial_hit_air' }),
};
const M = SAMUS_MOVES;
const keep = n => () => { const f = FT.f; startMove(n); FT.f = f; };
for (const [g, a] of [['sspecialHoming', 'sspecialHomingAir'], ['sspecialSmash', 'sspecialSmashAir'], ['dspecial', 'dspecialAir']]) { M[g].offEdge = keep(a); M[a].onLand = keep(g); }

const full = () => (FT.ssC || 0) >= 7;
const hum = () => { const l = CH_SND().charge; sfxStop(FT.humH); FT.humH = l ? charSfx(l[Math.min(4, Math.floor(5 * (FT.ssC || 0) / 7))], 0.45) : null; };
const humOff = () => { sfxStop(FT.humH); FT.humH = null; };
export function cannonHum(on, k = 0) {
  if (!on) { if (FT.cHumH) sfxStop(FT.cHumH); FT.cHumH = null; FT.cHumL = -1; return; }
  const t = CH_SND(), i = Math.min(4, Math.floor(5 * k));
  if (FT.cHumH && FT.cHumL === i) return;
  sfxStop(FT.cHumH); FT.cHumL = i; FT.cHumH = t.charge ? sfx([t.dir + '/' + t.charge[i]], 0.45, 1, FT.pos) : null;
}
M.nspecial.tick = () => { friction(S.FA.friction); return true; };
M.nspecial.then = () => full() ? 'nspecialShoot' : 'nspecialCharge';
const FX = 'models/samus-effects.glb'; fxLoad(FX);
const mScale = () => S.GLB.model ? S.GLB.model.scale.x : 0.11;
const _bp = new THREE.Vector3();
export function chargeBall(on, k = (FT.ssC || 0) / 7, at, flash = on) {
  if (flash && !FT.chFlash) FT.chT = FT.t;
  FT.chFlash = !!flash;
  let b = fRoot.userData.ssBall;
  if (on && !b && (b = gearModel('cshot'))) { fRoot.add(b); fRoot.userData.ssBall = b; }
  if (!b) return;
  b.visible = on; if (!on) { b.userData.efFull = false; return; }
  if (!b.userData.efLive) efItem(0x47F, b, grandchild(b));
  if (k >= 1 && !b.userData.efFull) { b.userData.efFull = true; efItem(0x480, b); efItem(0x481, b); }
  fRoot.updateMatrixWorld(true); const tip = !at && S.GLB.model && S.GLB.model.getObjectByName('joint_51');
  b.position.copy(fRoot.worldToLocal(at ? _bp.copy(at) : tip ? tip.getWorldPosition(_bp) : jointWorld('fistR', _bp)));
  b.scale.setScalar(mScale() * (0.5 + 1.5 * k) / fRoot.scale.x);
  cshotPose(b, FT.t);
}
M.nspecialCharge.tick = () => {
  friction(S.FA.friction); chargeBall(true);
  if (!FT.humH) hum();
  if (took('spec')) { humOff(); chargeBall(false); startMove('nspecialShoot'); return true; }
  if (took('shield')) { humOff(); chargeBall(false); startMove('nspecialCancel'); return true; }
  if (++FT.ssT > 16) { FT.ssT = 0; FT.ssC = Math.min(7, (FT.ssC || 0) + 1); if (full()) { humOff(); chargeBall(false); startMove('nspecialCancel'); } else hum(); }
  return true;
};
M.nspecialCharge.then = () => 'nspecialCharge';
for (const s of ['', 'Air']) {
  M['nspecialShoot' + s].tick = f => {
    if (f === 1) { chargeBall(false); const c = FT.ssC || 0; if (fireChargeShot(c)) { FT.ssC = 0; FT.ssT = 0; FT.recoil = U(0.1 * c); spawnFx(FX, 1, { pos: jointWorld('fistR', _bp), yaw: FT.yaw, s: mScale() }); } }
    if (FT.recoil > 0) { FT.vel.x -= fwdX() * FT.recoil * 0.12; FT.vel.z -= fwdZ() * FT.recoil * 0.12; FT.recoil *= 0.88; }
    return false;
  };
}
M.nspecialAir.then = () => 'nspecialShootAir';


for (const n of ['sspecialHoming', 'sspecialSmash', 'sspecialHomingAir', 'sspecialSmashAir']) {
  const sup = /Smash/.test(n), inAir = /Air$/.test(n), at = !inAir ? 22 : sup ? 15 : 24;
  M[n].arenaMob = true;
  M[n].tick = f => {
    if (f === at) { fireMissile(sup); missilePuff(); }
    if (S.arena) return false;
    if (f === 1 && inAir) { FT.vel.y = 0; FT.vel.x *= 0.5; FT.vel.z *= 0.5; }
    if (inAir && f < at) { FT.vel.y = Math.max(FT.vel.y - U(0.0025), -U(0.6)); return true; }
    return false;
  };
}

const screwUp = () => {
  FT.grounded = false; FT.vel.y = U(2.5);
  const h = Math.hypot(FT.vel.x, FT.vel.z), mx = U(0.57); if (h > mx) { FT.vel.x *= mx / h; FT.vel.z *= mx / h; }
};
M.uspecial.tick = f => { if (f === 4) { screwUp(); keep('uspecialAir')(); } else friction(S.FA.friction); return true; };
M.uspecialAir.tick = f => { if (f === 1) screwUp(); return false; };

export const SAMUS_PARTS = { 1: [19], 2: [39] };
M.dspecial.tick = f => { if (f === 10) dropSamusBomb(); if (S.arena) return false; friction(S.FA.friction); return true; };
M.dspecial.arenaMob = M.dspecialAir.arenaMob = true;
M.dspecialAir.tick = f => { if (f === 1) FT.vel.y = U(0.9); if (f === 10) dropSamusBomb(); return false; };
function bombJump() {
  if (FT.state === 'hitstun' || FT.state === 'grabbed' || FT.dead) return;
  const a = Math.PI / 2 - 0.7854 * Math.max(-1, Math.min(1, IN.mag > 0.3 ? IN.mag : 0)), v = U(1.7);
  FT.grounded = false; FT.vel.set(fwdX() * Math.cos(a) * v, Math.sin(a) * v, fwdZ() * Math.cos(a) * v);
  startMove('dspecialHit');
}

const BEAM = { chain: 0x8dff5a, claw: 0xe8ff9a, r: 0.018, glow: true };
const beamGb = m => { if (m.gb) m.gb = m.gb.filter(g => g.f[0] < 20); return m; };
Object.assign(SAMUS_MOVES, grabSet({
  grab: beamGb(fromFD('grab', { hook: { from: 17, out: 29, hold: 43, back: 55, max: 30 * MU, look: BEAM } })),
  dashgrab: beamGb(fromFD('dashgrab', { fric: 0.45, hook: { from: 17, out: 29, hold: 35, back: 47, max: 30 * MU, look: BEAM } })),
  pummel: pummelFD(FD),
  fthrow: fromFD('fthrow', { grip: 'fistR' }), bthrow: fromFD('bthrow', { grip: 'fistR' }),
  uthrow: fromFD('uthrow', { grip: 'fistR' }), dthrow: fromFD('dthrow', { grip: 'fistR', slam: true }),
}));
for (const [n, f] of Object.entries({ fthrow: 15, bthrow: 11, uthrow: 31, dthrow: 21 })) M[n].throw.f = Math.min(f, M[n].total - 1);
const GRAB_MOB = 0.6, GRAB_TURN = 0.025, GRAB_LAG = { grab: 7, dashgrab: 11 };
for (const [n, g] of [['grab', M.grab], ['dashgrab', M.dashgrab]]) {
  Object.assign(g, { arenaMob: true, mobK: GRAB_MOB, arenaIasa: g.hook.back + GRAB_LAG[n] });
  g.tick = f => { if (S.arena && f <= g.hook.hold) FT.yaw += Math.max(-GRAB_TURN, Math.min(GRAB_TURN, wrap(IN.ay - FT.yaw))); return false; };
}
nameMoves(SAMUS_MOVES);
export const SAMUS_ROOTV = {};
export const samusBombJump = bombJump;

setTimeout(() => gearPreload('samus'), 0);
