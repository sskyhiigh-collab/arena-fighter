import * as THREE from 'three';
import { S } from '../state.js';
import { BUF, IN, held } from '../core/input.js';
import { FT, fwdX, fwdZ, setState, say } from '../fighter/state.js';
import { RIGS } from '../fighter/rig.js';
import { grabSet, seize, freeHeld, GRIP } from '../fighter/grabs.js';
import { startMove } from '../fighter/actions.js';
import { requestQuake } from '../fighter/quake.js';
import { LOCAL } from '../fighter/context.js';
import { isQuiet } from '../core/particles.js';
import { MU } from '../fighter/melee.js';
import { fromFD as buildMove, nameMoves, pummelFD, ultGroups } from '../fighter/framedata.js';
import { DM } from '../fighter/dummy.js';
import { arenaAirCancel, arenaCancel, arenaDamage, arenaRun } from '../arena/arena.js';
import { groundAt, segWorld } from '../world/collision.js';
import { ropeBend, ropeDrop, ropeSpawn, ropeZ } from './incineroar-items.js';
import { INCINEROAR_FD as FD } from './incineroar-frames.js';

RIGS.incineroar = { hips: 'Rot', spine: ['Bust'], torso: 'Bust', head: 'Head', shL: 'ShoulderL', elL: 'ArmL', fistL: 'HandL', shR: 'ShoulderR', elR: 'ArmR', fistR: 'HandR', hipL: 'LegL', knL: 'KneeL', footL: 'FootL', toeL: 'ToeL', hipR: 'LegR', knR: 'KneeR', footR: 'FootR', toeR: 'ToeR' };
export const INCINEROAR_FA = { walkAccel: 0.1 * MU, runAccel: 0.1 * MU, wdSpeed: 0.18, jumpH: 1.0 * MU, jumpHMax: 1.0 * MU, djumpH: 0.9 * MU, maxJumps: 2 };

const U = v => v * MU;
const fromFD = (n, o) => buildMove(FD, n, o);
const air = { air: true }, sp = { special: true }, asp = { air: true, special: true };
const N = { stickAccel: 0.075, maxX: 0.5, brake: 0.01, airY: 0.4, airAccelY: 0.06, airMaxY: 1.1, arenaK: 1.12, arenaAccel: 0.3 };
const SS = { outSpeed: 11.2, backSpeed: 2.8, ropeAt: 36, bend: 12, lariatFar: 24, lariatNear: 10, failNear: 6, failDmg: 4, armor: 12, endF: 180, brake: 0.25, catchMul: 0.2 };
const HI = { turnBrake: 0.12, turnAccel: 0.01, turnMaxY: 0.3, deg: [302, 307], deg2: [285, 294], sp: [4.7, 5.3], landing: 35, endY: 1.46, endBrake: 4, boundX: 1.0, boundBrake: 0.02, armor: 12 };
const LW = { dmgMul: 0.4, base: 1.5, perPct: 0.075, max: 3.0, time: 3600, cancelPct: 36 };

const fwd = () => FT.vel.x * fwdX() + FT.vel.z * fwdZ();
const setFwd = v => { FT.vel.x = fwdX() * v; FT.vel.z = fwdZ() * v; };
const grav = (a, max) => { FT.vel.y = Math.max(FT.vel.y - (a == null ? S.FA.gravity : U(a)), -(max == null ? S.FA.terminal : U(max))); };
const fall = () => { setState('air'); FT.airAnim = 'fall'; FT.airF = 99; };
const keep = n => () => { const f = FT.f, c = FT.charge; startMove(n); FT.f = f; FT.charge = c; };
const takeOff = () => { if (FT.grounded) { FT.grounded = false; FT.pos.y += 0.02; } };
const btn = () => held('atk') || held('spec') || held('ab1') || held('ab2') || held('ab3') || held('ab4');
const armorEv = (n, pct) => { const w = []; let on = null; for (const e of FD[n].ev || []) if (e[1] === 'armor') { if (e[2] !== 'normal') on = e[0]; else if (on != null) { w.push([on, e[0] - 1]); on = null; } } if (on != null) w.push([on, 999]); return f => w.some(([a, b]) => f >= a && f <= b) ? pct : 0; };
const flagAt = (n, s) => ((FD[n].ev || []).find(e => e[1] === 'uflag' && e[2].endsWith(s)) || [null])[0];

export const INCINEROAR_MOVES = {
  jab1: fromFD('jab1', { next: ['jab2', 7, 24] }), jab2: fromFD('jab2', { next: ['jab3', 7, 30] }), jab3: fromFD('jab3'), jab3Hit: fromFD('jab3_hit'),
  dashattack: fromFD('dashattack'), dashattackHit: fromFD('dashattack_hit'),
  ftilt: fromFD('ftilt_m', { angled: ['ftilt_h', 'ftilt_m', 'ftilt_l'] }), ftilt_h: fromFD('ftilt_h'), ftilt_m: fromFD('ftilt_m'), ftilt_l: fromFD('ftilt_l'),
  utilt: fromFD('utilt'), dtilt: fromFD('dtilt'),
  fsmash: fromFD('fsmash_m', { chargeKey: 'smash', angled: ['fsmash_h', 'fsmash_m', 'fsmash_l'] }),
  fsmash_h: fromFD('fsmash_h', { chargeKey: 'smash' }), fsmash_m: fromFD('fsmash_m', { chargeKey: 'smash' }), fsmash_l: fromFD('fsmash_l', { chargeKey: 'smash' }), fsmashHit: fromFD('fsmash_hit'),
  usmash: fromFD('usmash', { chargeKey: 'usmash' }), usmashHit: fromFD('usmash_hit'), dsmash: fromFD('dsmash', { chargeKey: 'smash' }), dsmashHit: fromFD('dsmash_hit'),
  nair: fromFD('nair', air), fair: fromFD('fair', air), bair: fromFD('bair', air), uair: fromFD('uair', air), dair: fromFD('dair', air),
  nspecial: fromFD('nspecial', sp), nspecialAir: fromFD('nspecial_air', asp),
  sspecial: fromFD('sspecial', sp), sspecialAir: fromFD('sspecial_air', asp),
  sspecialThrow: fromFD('sspecial_throw', { ...sp, grip: 'fistR' }), sspecialThrowAir: fromFD('sspecial_throw_air', { ...asp, grip: 'fistR' }),
  sspecialLariat: fromFD('sspecial_lariat', { ...sp, grip: 'fistR' }), sspecialLariatAir: fromFD('sspecial_lariat_air', { ...asp, grip: 'fistR' }),
  sspecialShoulder: fromFD('sspecial_shoulder', { ...sp, grip: 'fistR' }), sspecialShoulderAir: fromFD('sspecial_shoulder_air', { ...asp, grip: 'fistR' }),
  sspecialFailure: fromFD('sspecial_failure', { ...sp, grip: 'fistR' }), sspecialFailureAir: fromFD('sspecial_failure_air', { ...asp, grip: 'fistR' }),
  sspecialEnd: fromFD('sspecial_end', sp), sspecialEndAir: fromFD('sspecial_end_air', asp),
  uspecial: fromFD('uspecial', sp), uspecialAir: fromFD('uspecial_air', asp),
  uspecialTurn: fromFD('uspecial_turn', asp), uspecialFall: fromFD('uspecial_fall', asp),
  uspecialBound: fromFD('uspecial_bound', sp), uspecialEnd: fromFD('uspecial_end', { ...asp, helpless: true, helpLag: HI.landing }),
  dspecial: fromFD('dspecial_start', sp), dspecialAir: fromFD('dspecial_start_air', asp),
  dspecialHit: fromFD('dspecial', sp), dspecialHitAir: fromFD('dspecial_air', asp),
};
const M = INCINEROAR_MOVES;
const swap = (g, a) => { M[g].offEdge = keep(a); M[a].onLand = () => { keep(g)(); FT.vel.y = 0; }; };

for (const [n, h, clip] of [['jab3', 'jab3Hit', 'jab3'], ['dashattack', 'dashattackHit', 'dashattack'], ['fsmash_h', 'fsmashHit', 'fsmash_h'], ['fsmash_m', 'fsmashHit', 'fsmash_m'], ['fsmash_l', 'fsmashHit', 'fsmash_l'], ['usmash', 'usmashHit', 'usmash'], ['dsmash', 'dsmashHit', 'dsmash']]) {
  const at = flagAt(clip, 'IS_FOLLOW_THROUGH'); if (at == null) continue;
  const prev = M[n].tick;
  M[n].tick = (f, rm) => { if (f === at && FT.hit.size) { startMove(h); return true; } return prev ? prev(f, rm) : false; };
}
M.dashattackHit.offEdge = fall;

export function incinTick() {
  if (FT.dead) { FT.icRev = 0; FT.dmgMul = 1; FT.icPct = null; return; }
  if (FT.icRev > 1) {
    FT.icRevT = (FT.icRevT || 0) - 1;
    if (FT.icPct != null && FT.pct - FT.icPct >= LW.cancelPct) FT.icRevT = 0;
    if (FT.icRevT <= 0) { FT.icRev = 0; say('Revenge lost'); }
  }
  const strike = FT.move === M.dspecialHit || FT.move === M.dspecialHitAir;
  FT.dmgMul = FT.icRev > 1 && !strike ? FT.icRev : 1;
  if (FT.icRev > 1 && !strike && FT.hit.size && (FT.state === 'attack' || FT.state === 'aerial')) { FT.icUsed = FT.move; }
  else if (FT.icUsed && FT.move !== FT.icUsed) { FT.icUsed = null; FT.icRev = 0; FT.dmgMul = 1; }
}

M.nspecialAir.pick = () => { FT.vel.y = U(N.airY); return 'nspecialAir'; };
for (const n of ['nspecial', 'nspecialAir']) {
  M[n].tick = () => {
    if (S.arena && FT.hit.size && BUF.jump > 0) {
      if (FT.grounded) arenaCancel(M[n]); else { FT.jumps = Math.max(1, FT.jumps); arenaAirCancel(); }
      return true;
    }
    const ax = IN.mag > 0.2 ? IN.x : 0, az = IN.mag > 0.2 ? IN.z : 0, max = S.arena ? arenaRun() * N.arenaK : U(N.maxX), acc = U(S.arena ? N.arenaAccel : N.stickAccel);
    const h0 = Math.hypot(FT.vel.x, FT.vel.z);
    FT.vel.x += ax * acc; FT.vel.z += az * acc;
    const h = Math.hypot(FT.vel.x, FT.vel.z), top = Math.max(max, Math.min(h, h0 - U(0.05)));
    if (h > top) { FT.vel.x *= top / h; FT.vel.z *= top / h; }
    if (!ax && !az && h > 0) { const k = Math.max(0, h - U(N.brake)) / h; FT.vel.x *= k; FT.vel.z *= k; }
    if (!FT.grounded) grav(N.airAccelY, N.airMaxY);
    return true;
  };
  M[n].noRoot = true;
}
swap('nspecial', 'nspecialAir');

const a3 = new THREE.Vector3(), b3 = new THREE.Vector3();
const holding = () => GRIP.P || (DM.held ? DM : null);
const drop = () => { if (holding()) freeHeld(0, 0); };
const going = n => FT.grounded ? n : n + 'Air';
const SWING = [[0, 13], [4, 14], [26, 14], [28, 12.2], [32, -1], [36, -18.8], [38, -20.5]];
const swingZ = c => { let i = 0; while (i < SWING.length - 2 && SWING[i + 1][0] < c) i++; const [a, x] = SWING[i], [b, y] = SWING[i + 1]; return x + (y - x) * Math.max(0, Math.min(1, (c - a) / (b - a))); };
function wayBehind() {
  const far = SS.ropeAt + 14; a3.copy(FT.pos).y += 1; b3.set(FT.pos.x - fwdX() * U(far), a3.y, FT.pos.z - fwdZ() * U(far));
  const t = segWorld(a3, b3); return t > 1 ? SS.ropeAt : Math.max(12, Math.min(SS.ropeAt, t * far - 14));
}
const heldAt = gp => {
  const x = FT.pos.x + fwdX() * U(FT.icD), z = FT.pos.z + fwdZ() * U(FT.icD), g = groundAt(x, z, FT.pos.y + 1, FT.pos.y);
  gp.set(x, Math.max(FT.pos.y, g ? g.y : -Infinity), z);
};
const heldAs = F => F.icPh === 0 ? null : F.icPh < 3 ? { c: 'tumble_mid', t: 4 + F.icT } : { c: 'run', t: F.icT };
for (const n of ['sspecial', 'sspecialAir']) {
  M[n].onGrab = T => {
    seize(T); FT.icPh = 0; FT.icT = 0; FT.icE = 0; FT.icD = SWING[0][1]; FT.icRope = wayBehind();
    ropeSpawn(FT.pos, FT.yaw + Math.PI, U(FT.icRope)); FT.vel.x *= SS.catchMul; FT.vel.z *= SS.catchMul;
    startMove(going('sspecialThrow'));
  };
  M[n].tick = (f, rm) => { if (!FT.grounded) grav(0.06, 1.5); return !!(rm & 1); };
}
M.sspecial.offEdge = keep('sspecialAir');
for (const n of ['sspecialThrow', 'sspecialThrowAir']) {
  const m = M[n], ropeF = flagAt(FD[m.clip] ? m.clip : 'sspecial_throw', 'THROW_ROPE');
  m.armor = () => SS.armor; m.gpAt = heldAt; m.heldAs = heldAs; m.noRoot = true;
  m.tick = f => {
    const v = Math.hypot(FT.vel.x, FT.vel.z), k = v > 0 ? Math.max(0, v - U(SS.brake)) / v : 0; FT.vel.x *= k; FT.vel.z *= k;
    if (!FT.grounded) grav(0.01, 0.05);
    if (!holding()) { ropeDrop(); startMove(going('sspecialEnd')); return true; }
    if (f < ropeF) { FT.icD = swingZ(m.clipAt(f)); return true; }
    if (btn() && FT.icPh < 3) FT.icE = 1;
    if (FT.icPh === 0) FT.icPh = 1;
    if (FT.icPh === 1) { FT.icD -= SS.outSpeed; if (-FT.icD >= FT.icRope) { FT.icD = -FT.icRope; FT.icPh = 2; FT.icT = 0; ropeBend(); } return true; }
    FT.icT++;
    if (FT.icPh === 2) { FT.icD = -FT.icRope - ropeZ(FT.icT); if (FT.icT >= SS.bend) { FT.icD = -FT.icRope; FT.icPh = 3; FT.icT = 0; } return true; }
    FT.icD += SS.backSpeed; const d = -FT.icD;
    if (d > SS.lariatFar && btn()) FT.icE = 1;
    if (d <= SS.failNear) startMove(going('sspecialFailure'));
    else if (d <= SS.lariatFar && FT.icE) startMove(going('sspecialShoulder'));
    else if (d <= SS.lariatFar && d > SS.lariatNear && btn()) {
      startMove(going('sspecialLariat'));
      FT.f = Math.round((SS.lariatFar - d) / (SS.lariatFar - SS.lariatNear) * 4);
    } else if (f >= SS.endF) { drop(); ropeDrop(); startMove(going('sspecialEnd')); }
    return true;
  };
  m.then = () => { drop(); ropeDrop(); return going('sspecialEnd'); };
}
for (const [n, clip, near] of [['sspecialLariat', 'sspecial_lariat', 9], ['sspecialShoulder', 'sspecial_shoulder', 4], ['sspecialFailure', 'sspecial_failure', 5]]) for (const air of ['', 'Air']) {
  const m = M[n + air], hit0 = FD[clip].hitFrames[0].start, fail = n === 'sspecialFailure';
  m.armor = armorEv(clip, SS.armor); m.heldAs = heldAs; m.gpAt = heldAt;
  for (const h of m.hb) h.radial = true;
  m.tick = (f, rm) => {
    if (holding()) { FT.icD = Math.min(-near, FT.icD + SS.backSpeed); FT.icT++; if (f >= hit0 - 1) { FT.hit.clear(); drop(); } }
    if (fail && f === 1) { if (S.arena) arenaDamage(SS.failDmg, null); else FT.pct += SS.failDmg; }
    if (!(rm & 1)) { FT.vel.x *= 0.85; FT.vel.z *= 0.85; }
    if (!FT.grounded) grav(0.01, 0.05);
    return true;
  };
  m.onHurt = drop;
}
for (const n of ['sspecialThrow', 'sspecialThrowAir']) M[n].onHurt = () => { drop(); ropeDrop(); };
M.sspecialEnd.offEdge = fall;

const hiArmor = armorEv('uspecial', HI.armor);
const hiStart = () => { if (IN.mag > 0.3 && (IN.x * fwdX() + IN.z * fwdZ()) < -0.3) FT.yaw += Math.PI; };
M.uspecial.pick = () => { hiStart(); FT.vel.x *= 0.3; FT.vel.z *= 0.3; FT.icAirStart = false; return 'uspecial'; };
M.uspecialAir.pick = () => { hiStart(); FT.vel.x *= 0.8; FT.vel.z *= 0.8; FT.vel.y *= 0.3; FT.icAirStart = true; return 'uspecialAir'; };
for (const n of ['uspecial', 'uspecialAir']) {
  M[n].armor = hiArmor;
  M[n].tick = (f, rm) => { if (f >= 9 && FT.vel.y > 0) takeOff(); if (!(rm & 2) && !FT.grounded) FT.vel.y = Math.max(FT.vel.y, 0); return true; };
  M[n].then = () => { takeOff(); return 'uspecialTurn'; };
  M[n].onLand = () => {};
}
M.uspecialTurn.tick = () => { const v = fwd(); setFwd(Math.sign(v) * Math.max(0, Math.abs(v) - U(HI.turnBrake))); FT.vel.y = Math.max(Math.min(FT.vel.y, U(HI.turnMaxY)) - U(HI.turnAccel), -U(HI.turnMaxY)); return true; };
M.uspecialTurn.then = () => { FT.icSteep = IN.mag > 0.3 && IN.x * fwdX() + IN.z * fwdZ() < -0.3 ? 1 : 0; return 'uspecialFall'; };
M.uspecialTurn.onLand = () => { setState('land'); FT.lag = HI.landing; FT.landClip = 'uspecial_end'; FT.landFit = false; };
M.uspecialFall.tick = () => {
  const i = FT.icAirStart ? 1 : 0, a = (FT.icSteep ? HI.deg2 : HI.deg)[i] * Math.PI / 180, sp = U(HI.sp[i]);
  setFwd(Math.cos(a) * sp); FT.vel.y = Math.sin(a) * sp;
  return true;
};
M.uspecialFall.then = () => 'uspecialEnd';
const QUAKE_R = 15;
const landQuake = () => { if (!isQuiet() && LOCAL && LOCAL.ft.pos.distanceTo(FT.pos) < QUAKE_R) requestQuake(2); };
M.uspecialFall.onLand = () => { landQuake(); startMove('uspecialBound'); FT.vel.set(0, 0, 0); setFwd(U(HI.boundX)); };
M.uspecialEnd.tick = () => { FT.vel.y += (-U(HI.endY) - FT.vel.y) / HI.endBrake; setFwd(fwd() * 0.85); return true; };
M.uspecialBound.tick = () => { setFwd(Math.max(0, fwd() - U(HI.boundBrake))); return true; };
M.uspecialBound.offEdge = fall;

const stance = n => { const s = flagAt(n, 'STANCE_START'), e = flagAt(n, 'STANCE_END'); return [s ?? 6, (e ?? 28) - 1]; };
M.dspecial.counter = stance('dspecial_start'); M.dspecialAir.counter = stance('dspecial_start_air');
M.dspecialAir.pick = () => { FT.vel.y *= 0.7; FT.vel.x *= 0.6; FT.vel.z *= 0.6; return 'dspecialAir'; };
const counter = hit => {
  const dmg = hit && hit.dmg || 0;
  if (!S.arena) FT.pct += dmg * LW.dmgMul;
  const r = Math.min(LW.max, Math.max(FT.icRev || 0, LW.base + LW.perPct * dmg));
  FT.icRev = r; FT.icRevT = LW.time; FT.icPct = FT.pct; FT.icUsed = null;
  say('Revenge x' + r.toFixed(2));
  startMove(FT.grounded ? 'dspecialHit' : 'dspecialHitAir');
};
for (const n of ['dspecial', 'dspecialAir']) M[n].onCounter = counter;
M.dspecialAir.tick = () => { grav(0.02, 1.0); return true; };
M.dspecialHitAir.tick = () => { grav(0.02, 1.0); return true; };
for (const n of ['dspecialHit', 'dspecialHitAir']) for (const h of M[n].hb) h.radial = true;
swap('dspecial', 'dspecialAir'); swap('dspecialHit', 'dspecialHitAir');

Object.assign(INCINEROAR_MOVES, grabSet({
  grab: fromFD('grab'), dashgrab: fromFD('dashgrab', { fric: 0.45 }),
  pummel: pummelFD(FD),
  fthrow: fromFD('fthrow', { grip: 'fistR' }), bthrow: fromFD('bthrow', { grip: 'fistR' }),
  uthrow: fromFD('uthrow', { grip: 'fistR' }), dthrow: fromFD('dthrow', { grip: 'fistR', slam: true }),
}));
for (const n of ['fthrow', 'bthrow', 'uthrow', 'dthrow']) if (M[n].throw) M[n].throw.f = Math.min(FD[n].throwRelease || M[n].total, M[n].total - 1);
for (const n of ['nspecial', 'sspecial', 'sspecialLariat', 'sspecialShoulder', 'sspecialFailure', 'sspecialEnd', 'uspecialBound', 'dspecial', 'dspecialHit']) if (M[n].iasa < M[n].total) M[n].arenaIasa = M[n].iasa;
nameMoves(INCINEROAR_MOVES);
ultGroups(INCINEROAR_MOVES);
export const INCINEROAR_ROOTV = { sspecial: 'apply', sspecial_air: 'apply', uspecial: 'apply', uspecial_air: 'apply' };

export function ultMoveSounds(t, moves) {
  const src = t.moves, out = { ...src };
  for (const [n, m] of Object.entries(moves)) if (m && m.clip && src[m.clip] && n !== m.clip) out[n] = src[m.clip].map(e => [...e]);
  return { ...t, moves: out };
}
