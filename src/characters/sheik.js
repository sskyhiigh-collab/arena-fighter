import { worldFx } from '../fighter/efspawn.js';
import { S } from '../state.js';
import { IN, held, took } from '../core/input.js';
import { FT, friction, fwdX, fwdZ, setState } from '../fighter/state.js';
import { RIGS } from '../fighter/rig.js';
import * as THREE from 'three';
import { grabSet } from '../fighter/grabs.js';
import { startMove } from '../fighter/actions.js';
import { MU } from '../fighter/melee.js';
import { arenaAimDir } from '../arena/arena.js';
import { addHits, fromFD as buildMove, hit, nameMoves, pummelFD } from '../fighter/framedata.js';
import { fireItemShot } from '../fighter/projectiles.js';
import { cmdVar } from '../fighter/events.js';
import { charSfx } from '../fighter/sounds.js';
import { SHEIK_FD as FD } from './sheik-frames.js';

RIGS.sheik = { hips: 'joint_02', spine: ['joint_17'], torso: 'joint_17', head: 'joint_35', shL: 'joint_20', elL: 'joint_22', fistL: 'joint_23', shR: 'joint_40', elR: 'joint_42', fistR: 'joint_43', hipL: 'joint_06', knL: 'joint_07', footL: 'joint_09', toeL: 'joint_10', hipR: 'joint_12', knR: 'joint_13', footR: 'joint_15', toeR: 'joint_16' };
export const SHEIK_FA = { walkAccel: 0.1 * MU, runAccel: 0.06 * MU, wdSpeed: 0.215, jumpH: 0.8 * MU, jumpHMax: 1.4 * MU, djumpH: 1.0 * MU, maxJumps: 2 };

const U = v => v * MU;
const fromFD = (n, o) => buildMove(FD, n, o);
const air = { air: true }, sp = { special: true }, asp = { air: true, special: true, landLag: 10 };
export const SHEIK_MOVES = {
  jab1: fromFD('jab1', { next: ['jab2', 3, 18] }), jab2: fromFD('jab2', { rapid: 9 }),
  rapidA: fromFD('rapidjabs_start', { loop: 'rapidLoop', loopEnd: 'rapidEnd' }),
  rapidLoop: fromFD('rapidjabs_loop', { loop: 'rapidLoop', loopEnd: 'rapidEnd' }), rapidEnd: fromFD('rapidjabs_end'),
  dashattack: fromFD('dashattack'),
  ftilt: fromFD('ftilt_m'), utilt: fromFD('utilt'), dtilt: fromFD('dtilt'),
  fsmash: fromFD('fsmash_m', { chargeKey: 'smash' }), usmash: fromFD('usmash', { chargeKey: 'usmash' }), dsmash: fromFD('dsmash', { chargeKey: 'smash' }),
  nair: fromFD('nair', air), fair: fromFD('fair', air), bair: fromFD('bair', air), uair: fromFD('uair', air), dair: fromFD('dair', air),
  nspecial: fromFD('nspecial_start', sp), nspecialLoop: fromFD('nspecial_loop', sp), nspecialCancel: fromFD('nspecial_cancel', sp), nspecialEnd: fromFD('nspecial_end', sp),
  nspecialAir: fromFD('nspecial_start_air', asp), nspecialLoopAir: fromFD('nspecial_loop_air', asp), nspecialCancelAir: fromFD('nspecial_cancel_air', asp), nspecialEndAir: fromFD('nspecial_end_air', asp),
  sspecial: fromFD('sspecial_start', sp), sspecialHold: fromFD('sspecial', sp), sspecialEnd: fromFD('sspecial_end', sp),
  sspecialAir: fromFD('sspecial_start_air', asp), sspecialHoldAir: fromFD('sspecial_air', asp), sspecialEndAir: fromFD('sspecial_end_air', asp),
  uspecial: fromFD('uspecial_start', sp), uspecialAir: fromFD('uspecial_start_air', asp),
  uspecialGo: fromFD('uspecial', { ...sp, clip: 'uspecial' }), uspecialGoAir: fromFD('uspecial_air', { ...asp, helpless: true, landLag: 30 }),
};
const M = SHEIK_MOVES;
const keep = n => () => { const f = FT.f; startMove(n); FT.f = f; };

const NEEDLES = 6, _o = new THREE.Vector3(), _d = new THREE.Vector3();
const airPhys = () => { FT.vel.y = Math.max(FT.vel.y - S.FA.gravity, -S.FA.terminal); friction(S.FA.airFriction); return true; };
function shootNeedle() {
  if (!(FT.skN > 0)) return;
  const r = (Math.floor(Math.random() * 9) - 4) * 0.25, g = FT.grounded, fx = U(g ? 8 : 7), fy = U(g ? 8 + r : 6 + 2 * r);
  _o.set(FT.pos.x + fwdX() * fx, FT.pos.y + fy, FT.pos.z + fwdZ() * fx);
  if (!(S.arena && arenaAimDir(_o, _d))) { const dn = g ? 0 : -0.7071, h = Math.sqrt(1 - dn * dn); _d.set(fwdX() * h, dn, fwdZ() * h); }
  fireItemShot(7, _o, _d.normalize(), 0);
  worldFx(0x503, _o);
  FT.skN--; charSfx('270140');
}
for (const s of ['', 'Air']) {
  const st = M['nspecial' + s], lp = M['nspecialLoop' + s], en = M['nspecialEnd' + s], ca = M['nspecialCancel' + s];
  for (const m of [st, lp, en, ca]) m.onHurt = () => { FT.skN = 0; };
  st.tick = f => { if (f === 1) { if (!FT.skN) FT.skN = 1; FT.skFull = 0; FT.skW = 0; } return s ? airPhys() : false; };
  st.then = () => 'nspecialLoop' + s;
  lp.tick = f => {
    if (f === 1 && FT.skW) { FT.skN = (FT.skN || 0) + 1; if (FT.skN > NEEDLES) { FT.skN = NEEDLES; FT.lcFlash = 8; FT.skFull = 1; } }
    if (f === 1) { FT.skW = 1; if (!FT.skFull) charSfx('270134'); else FT.skFull = 0; }
    if (!held('spec')) { startMove('nspecialEnd' + s); return true; }
    if (took('shield')) { startMove('nspecialCancel' + s); return true; }
    return s ? airPhys() : false;
  };
  lp.then = () => 'nspecialLoop' + s;
  en.tick = f => { if (f % 3 === 0 && f <= 18) shootNeedle(); return s ? airPhys() : false; };
  ca.tick = () => s ? airPhys() : false;
  if (s) { en.acFrom = ca.acFrom = 1; en.onLand = () => { FT.skN = 0; return false; }; }
}
M.nspecial.offEdge = keep('nspecialAir'); M.nspecialAir.onLand = keep('nspecial');
M.nspecialLoop.offEdge = keep('nspecialLoopAir'); M.nspecialLoopAir.onLand = keep('nspecialLoop');
M.nspecialEnd.offEdge = () => { FT.skN = 0; setState('air'); };

const SKC = { loopMin: 10, live: 16, spawn: 22, start: 32, back: 18, gone: 28 };
const CHAIN = { chain: 0x8d939c, claw: 0x5a5f68, r: 0.016 };
const chainLen = 40 * MU;
const chainHits = [0.25, 0.5, 0.75, 1].map(k => hit(1, 0, 9, k * 40, 3, 5, 80, 35, 30, 'normal', 30));
for (const s of ['', 'Air']) {
  const st = M['sspecial' + s], lp = M['sspecialHold' + s], en = M['sspecialEnd' + s], o = s ? '' : 'Air';
  st.hb = []; lp.hb = []; en.hb = [];
  st.total = st.iasa = SKC.start + 1; lp.total = lp.iasa = 1e9; en.total = en.iasa = 39;
  st.hook = { from: SKC.spawn - 4, out: SKC.spawn, hold: 1e9, back: 1e9 + 1, max: chainLen, look: CHAIN, noGrab: true };
  lp.hook = { from: 0, out: 0, hold: 1e9, back: 1e9 + 1, max: chainLen * 0.6, look: CHAIN, noGrab: true };
  en.hook = { from: 0, out: 0, hold: SKC.back, back: SKC.gone, max: chainLen * 0.6, look: CHAIN, noGrab: true };
  addHits(st, [{ start: SKC.spawn, end: SKC.start, hitboxes: chainHits }]);
  addHits(lp, [{ start: 1, end: SKC.spawn + SKC.live - SKC.start - 2, hitboxes: chainHits }]);
  lp.clipHold = 4;
  st.tick = s ? () => { if (!cmdVar(0)) { FT.vel.y = 0; friction(S.FA.airFriction); return true; } FT.vel.y = Math.max(FT.vel.y - S.FA.gravity, -S.FA.terminal); friction(S.FA.airFriction); return true; } : () => false;
  st.then = () => 'sspecialHold' + s;
  lp.tick = f => {
    if (f === 1) FT.skRel = 0;
    if (!held('spec') && !held('specSide')) FT.skRel = 1;
    if (f > SKC.loopMin && FT.skRel) { startMove('sspecialEnd' + s); return true; }
    if (!s) return false;
    FT.vel.y = Math.max(FT.vel.y - S.FA.gravity, -S.FA.terminal); friction(S.FA.airFriction); return true;
  };
  en.tick = () => {
    if (!s) return false;
    FT.vel.y = Math.max(FT.vel.y - S.FA.gravity, -S.FA.terminal); friction(S.FA.airFriction); return true;
  };
  for (const m of [st, lp, en]) { const t = m === st ? 'sspecial' : m === lp ? 'sspecialHold' : 'sspecialEnd';
    if (s) m.onLand = keep(t); else m.offEdge = keep(t + 'Air'); }
}

const VAN = { g: 0.19, term: 0.25, frames: 20, dead: 0.5, mul: 1.0, add: 1.0, drift: 0.6, keep: 0.3, lag: 30 };
for (const n of ['uspecial', 'uspecialAir']) addHits(M[n], [{ start: 18, end: 19, hitboxes: [hit(1, 0, 6, 0, 10.2, 12, 90, 80, 60, 'fire', 34)] }]);
for (const s of ['', 'Air']) {
  M['uspecial' + s].tick = () => {
    if (FT.grounded) { friction(S.FA.friction); return true; }
    FT.vel.y = Math.max(FT.vel.y - U(VAN.g), -U(VAN.term)); return true;
  };
  M['uspecial' + s].then = () => 'uspecialTravel';
}
M.uspecialTravel = { ...fromFD('uspecial_start', { ...asp }), clip: 'uspecial_start', total: VAN.frames, iasa: VAN.frames, hb: [], ev: null,
  hide: () => true, then: () => FT.grounded ? 'uspecialGo' : 'uspecialGoAir' };
M.uspecialTravel.tick = f => {
  if (f === 1) {
    let mag = Math.min(1, IN.mag || 0), up = 0, th;
    if (S.arena) { FT.yaw = IN.ay; mag = 1; th = Math.max(-0.3, Math.min(Math.PI / 2, (IN.ap || 0) + 0.5)); up = 1; }
    else if (mag >= VAN.dead) { FT.yaw = IN.ang; th = Math.atan2(IN.y || 0, mag); up = 1; }
    if (!up) { mag = 1; th = Math.PI / 2; }
    const sp = U(VAN.mul * mag + VAN.add), ground = FT.grounded && th <= 0;
    if (!ground) FT.grounded = false;
    FT.sk = { x: fwdX() * Math.cos(th) * sp, y: ground ? 0 : Math.sin(th) * sp, z: fwdZ() * Math.cos(th) * sp };
    FT.jumps = 0;
  }
  FT.inv = Math.max(FT.inv || 0, 1);
  const v = FT.sk || { x: 0, y: U(2), z: 0 }; FT.vel.set(v.x, v.y, v.z);
  return true;
};
M.uspecialTravel.onLand = () => { if (FT.sk) FT.sk.y = 0; };
const reappear = () => { const v = FT.sk || { x: 0, y: 0, z: 0 }; FT.vel.set(v.x * VAN.keep, v.y * VAN.keep, v.z * VAN.keep); };
M.uspecialGoAir.tick = f => {
  if (f === 1) reappear();
  if (!cmdVar(0)) { FT.vel.y -= FT.vel.y / 10; FT.vel.x *= 0.95; FT.vel.z *= 0.95; return true; }
  const max = S.FA.airMax ? S.FA.airMax * VAN.drift : Infinity, h = Math.hypot(FT.vel.x, FT.vel.z);
  if (h > max) { FT.vel.x *= max / h; FT.vel.z *= max / h; }
  return false;
};
M.uspecialGoAir.landLag = VAN.lag;
M.uspecialGo.tick = f => { if (f === 1) { reappear(); FT.vel.y = 0; } friction(S.FA.friction); return true; };

const FISH = { press: 15, again: 20, kicks: 2, walls: 2, g: 0.15, term: 1.75, gMul: 1.5, accel: 0.2, accF: 3, stick: 0.5, turn: 0.3,
  leap: { x: 1.6, airX: 1.5, y: 3.0, max: 2.4, wall: [13, 25] }, back: { x: 1.8, y: 3.5, max: 1.0, wall: [13, 40] }, kick: { mul: 0.9, min: 0.1, end: 9 } };
const FISH_K = 0.682;
const fishHit = dmg => [{ start: 2, end: 8, hitboxes: [
  hit(13, 0, 0, 5.5 * FISH_K, 3.5 * FISH_K, dmg, 361, dmg > 11 ? 28 : 26, 97, 'normal', 66), hit(4, -0.8 * FISH_K, -2.9 * FISH_K, 0, 3.0 * FISH_K, dmg, 361, dmg > 11 ? 28 : 26, 97, 'normal', 66)] }];
const FISH_FD = { fish_start: { totalFrames: 24 }, fish_start_air: { totalFrames: 21 }, fish_kick: { totalFrames: 29, hitFrames: fishHit(11) }, fish_kick2: { totalFrames: 29, hitFrames: fishHit(13) },
  fish_return: { totalFrames: 79 }, fish_land: { totalFrames: 34, iasa: 22 }, fish_kick_land: { totalFrames: 44, iasa: 36 }, fish_return_land: { totalFrames: 35, iasa: 20 } };
const fish = (n, o) => buildMove({ [n]: { hitFrames: [], ...FISH_FD[n] } }, n, { special: true, ...o }), fly = { air: true, noRoot: true };
Object.assign(M, { dspecial: fish('fish_start', fly), dspecialAir: fish('fish_start_air', fly),
  dspecialKick: fish('fish_kick', { ...fly, hlMul: 1.7 }), dspecialKick2: fish('fish_kick2', { ...fly, clip: 'fish_kick', hlMul: 1.7 }), dspecialBack: fish('fish_return', fly),
  dspecialLand: fish('fish_land'), dspecialKickLand: fish('fish_kick_land'), dspecialBackLand: fish('fish_return_land') });
const along = () => FT.vel.x * fwdX() + FT.vel.z * fwdZ(), setAlong = v => { FT.vel.x = fwdX() * v; FT.vel.z = fwdZ() * v; };
const fishFall = g => { FT.vel.y = Math.max(FT.vel.y - U(g), -U(FISH.term)); };
const fishPress = () => { const a = took('atk'), b = took('spec'), c = took('ab4'); return a || b || c; };
const steer = (f, way, max) => {
  if (f < FISH.accF) return;
  const st = IN.mag * Math.cos(IN.ang - FT.yaw) * way, v = along() * way / MU + (st > FISH.stick ? FISH.accel : st < -FISH.stick ? -FISH.accel : 0);
  setAlong(way * U(Math.max(0, Math.min(max, v))));
};
const leapOff = air => () => {
  FT.lwOff = true; FT.fishK = 0; FT.fishW = 0;
  if (!S.arena && IN.mag > FISH.turn) FT.yaw = IN.ang;
  if (FT.grounded) { FT.grounded = false; FT.pos.y += 0.02; } FT.ff = false;
  setAlong(U(air ? FISH.leap.airX : FISH.leap.x)); FT.vel.y = U(FISH.leap.y); return air ? 'dspecialAir' : 'dspecial';
};
M.dspecial.pick = leapOff(false); M.dspecialAir.pick = leapOff(true);
const rebound = () => { startMove('dspecialBack'); setAlong(-U(FISH.back.x)); FT.vel.y = U(FISH.back.y); };
const onWall = () => {
  if (FT.wallHitT == null || FT.t - FT.wallHitT > 1 || FT.fishW >= FISH.walls) return false;
  FT.fishW++; FT.yaw = Math.atan2(-FT.wallHx, -FT.wallHz); FT.wallHitT = -9; rebound(); return true;
};
for (const n of ['dspecial', 'dspecialAir']) {
  M[n].tick = f => {
    if (f >= FISH.press && fishPress()) { startMove('dspecialKick'); return true; }
    if (f >= FISH.leap.wall[0] && f <= FISH.leap.wall[1] && onWall()) return true;
    fishFall(FISH.g * FISH.gMul); steer(f, 1, FISH.leap.max); return true;
  };
  M[n].then = () => 'dspecialKick'; M[n].onLand = () => startMove('dspecialLand');
}
for (const n of ['dspecialKick', 'dspecialKick2']) {
  M[n].tick = f => {
    if (onWall()) return true;
    if (f >= FISH.kick.end) return false;
    fishFall(FISH.g); const v = along() * FISH.kick.mul; setAlong(Math.abs(v) < U(FISH.kick.min) ? U(FISH.kick.min) * (v < 0 ? -1 : 1) : v); return true;
  };
  M[n].onHit = rebound; M[n].onLand = () => startMove('dspecialKickLand');
}
M.dspecialBack.tick = f => {
  if (f > FISH.again && FT.fishK < FISH.kicks && fishPress()) { FT.fishK++; FT.yaw += Math.PI; startMove('dspecialKick2'); return true; }
  if (f >= FISH.back.wall[0] && f <= FISH.back.wall[1] && onWall()) return true;
  fishFall(FISH.g); steer(f, -1, FISH.back.max); return true;
};
M.dspecialBack.onLand = () => startMove('dspecialBackLand');
const fishCry = ['vc_sheik_special_L01'], se = n => ['se_sheik_' + n];
export const SHEIK_FISH_SOUNDS = { dspecial: [[2, se('special_L01'), 0], [2, fishCry, 2]], dspecialAir: [[2, se('special_L01'), 0], [2, fishCry, 2]],
  dspecialKick: [[2, se('special_L02'), 0]], dspecialKick2: [[2, se('special_L02'), 0]], dspecialBack: [[3, se('special_L03'), 0]],
  dspecialLand: [[2, se('landing01'), 0], [20, se('landing02'), 0]], dspecialKickLand: [[2, se('landingbody'), 0]], dspecialBackLand: [[1, se('landing01'), 0], [8, se('landing02'), 0]] };

Object.assign(SHEIK_MOVES, grabSet({
  grab: fromFD('grab'), dashgrab: fromFD('dashgrab', { fric: 0.45 }),
  pummel: pummelFD(FD),
  fthrow: fromFD('fthrow', { grip: 'fistR' }), bthrow: fromFD('bthrow', { grip: 'fistR' }),
  uthrow: fromFD('uthrow', { grip: 'fistR' }), dthrow: fromFD('dthrow', { grip: 'fistR', slam: true }),
}));
for (const [n, f] of Object.entries({ fthrow: 24, bthrow: 20, uthrow: 23, dthrow: 36 })) M[n].throw.f = Math.min(f, M[n].total - 1);
nameMoves(SHEIK_MOVES);
export const SHEIK_ROOTV = {};
