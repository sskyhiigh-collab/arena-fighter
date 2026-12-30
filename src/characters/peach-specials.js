import * as THREE from 'three';
import { S } from '../state.js';
import { held, took, IN, BUF } from '../core/input.js';
import { FT, fwdX, fwdZ, setState } from '../fighter/state.js';
import { startMove, airDrift, gravity, airActions } from '../fighter/actions.js';
import { arenaAirMove, arenaAirCancel } from '../arena/arena.js';
import { cmdVar } from '../fighter/events.js';
import { MU } from '../fighter/melee.js';
import { srnd, wrap } from '../core/util.js';
import { FACES, throwTurnip, throwPull, peachCatch, bomberBlast, toadSpore } from './peach-items.js';
import { spawnExplosion } from '../fighter/ultfx.js';

const U = v => v * MU;
const _p = new THREE.Vector3(), _d = new THREE.Vector3();
const boneW = (n, out) => { const o = S.GLB.model && S.GLB.model.getObjectByName(n); return o ? o.getWorldPosition(out) : out.set(FT.pos.x, FT.pos.y + 1, FT.pos.z); };
const fall = (g, t) => { FT.vel.y = Math.max(FT.vel.y - U(g), -U(t)); };
const slowH = d => { const h = Math.hypot(FT.vel.x, FT.vel.z); if (h > 0) { const k = Math.max(0, h - U(d)) / h; FT.vel.x *= k; FT.vel.z *= k; } };
const drift = k => { if (S.arena) arenaAirMove(k); else airDrift(k); };

const THROW = { F: [2.6, 0.2967], Hi: [3.1, Math.PI / 2], Lw: [3.3, -Math.PI / 2] };
const THROW4 = { F: [3.64, 0.192], Hi: [4.34, Math.PI / 2], Lw: [4.62, -Math.PI / 2] };
const THROW4_AIR = { F: [2.6, 0.2269], Hi: [3.1, Math.PI / 2], Lw: [3.3, -Math.PI / 2] };

const FLOAT_T = 150, FLOAT_OFF = 5, DJ_LEN = 60;
const floatHeld = () => held('jump');
const AERIALS = ['nair', 'fair', 'bair', 'uair', 'dair'];
function startFloat(fresh) {
  FT.peFlN = FT.landN || 0; if (fresh) FT.peFlT = FLOAT_T;
  startMove('float'); FT.vel.y = 0; FT.ff = false;
}
function floatFall() {
  const back = IN.mag > 0.3 && Math.abs(wrap(IN.ang - FT.yaw)) > 1.95;
  startMove(back ? 'floatFallB' : 'floatFallF'); FT.f = DJ_LEN - FLOAT_OFF; FT.peFA = 0;
}
export function peachAir() {
  if (FT.peFlN === (FT.landN || 0) || FT.airAnim === 'tumble') return false;
  if (BUF.jump > 0 && FT.jumps > 0) return false;
  if (FT.vel.y <= 0 && floatHeld() && (FT.airF || 0) > 2) { BUF.jump = 0; startFloat(true); return true; }
  return false;
}
function peachFloat(M) {
  const fl = { air: true, special: true, landLag: 4, iasa: 9999, noRoot: true };
  M.float = Object.assign(M.float, fl);
  M.float.then = () => 'float';
  M.float.tick = () => {
    if (FT.peFlT > 0) FT.peFlT--;
    if (FT.peFlT <= 0) { floatFall(); return true; }
    if (BUF.jump > 0 && FT.jumps > 0) { setState('air'); FT.airAnim = 'fall'; FT.airF = 99; return true; }
    BUF.jump = 0; BUF.shield = 0; BUF.dodge = 0;
    const was = FT.move;
    if (S.arena ? arenaAirCancel() : airActions()) {
      if (FT.move !== was && AERIALS.includes(FT.moveName)) FT.peFA = 1;
      return true;
    }
    if (!floatHeld()) { floatFall(); return true; }
    FT.vel.y = 0; drift(1); return true;
  };
  for (const d of ['F', 'B']) {
    const m = M['floatFall' + d]; Object.assign(m, { air: true, special: true, landLag: 4, iasa: 9999, total: DJ_LEN });
  }
  for (const n of AERIALS) {
    const m = M[n], tick = m.tick, then = m.then;
    m.pick = () => { FT.peFA = 0; if (!(FT.veg > 0)) { const v = peachCatch(); if (v) { FT.veg = v; return 'itemGetAir'; } } return n; };
    m.tick = (f, rm) => {
      if (FT.peFA) {
        if (FT.peFlT > 0) FT.peFlT--;
        if (FT.peFA === 1 && !floatHeld()) FT.peFA = 2;
        if (FT.peFA === 1) { FT.vel.y = 0; drift(1); return true; }
      }
      return tick ? tick(f, rm) : false;
    };
    m.then = () => { const a = FT.peFA; FT.peFA = 0; if (a === 1) { FT.vel.y = 0; return 'float'; } return then ? then() : null; };
  }
}

const RARE_ONE_IN = 128, RARE = [[2, 9], [3, 10], [1, 11]];
const SWORD_OF = { jab1: 'swordJab', ftilt: 'swordTilt', utilt: 'swordTilt', dtilt: 'swordTilt', dashattack: 'swordDash', fsmash: 'swordSmash', usmash: 'swordSmash', dsmash: 'swordSmash' };
function peachItems(M) {
  for (const n in SWORD_OF) {
    const m = M[n], pk = m.pick;
    m.pick = () => {
      if (FT.veg === 11) return SWORD_OF[n];
      if (!(FT.veg > 0)) { const v = peachCatch(); if (v) { FT.veg = v; return 'itemGet'; } }
      return pk ? pk() : n;
    };
  }
}

export function peachSpecials(M) {
  peachFloat(M);
  peachItems(M);
  M.dspecial.tick = () => {
    if (FT.evThrow && !(FT.veg > 0)) {
      FT.evThrow = 0;
      if (srnd() * RARE_ONE_IN < 1) {
        let r = srnd() * RARE.reduce((s, x) => s + x[0], 0), i = 0;
        while (i < RARE.length - 1 && (r -= RARE[i][0]) >= 0) i++;
        FT.veg = RARE[i][1];
      } else {
        let r = srnd() * FACES.reduce((s, f) => s + f[0], 0), i = 0;
        while (i < FACES.length - 1 && (r -= FACES[i][0]) >= 0) i++;
        FT.veg = i + 1;
      }
    }
    return false;
  };
  for (const d of ['F', 'B', 'Hi', 'Lw']) for (const air of [false, true]) {
    const m = M[(air ? 'itemThrowAir' : 'itemThrow') + d];
    m.tick = f => {
      if (f !== m.rel || !(FT.veg > 0)) return false;
      const veg = FT.veg; FT.veg = 0;
      const k = d === 'B' ? 'F' : d, [sp, ang] = (FT.throwHard ? air ? THROW4_AIR : THROW4 : THROW)[k];
      const back = d === 'B' ? -1 : 1, c = Math.cos(ang) * back;
      _d.set(fwdX() * c, Math.sin(ang), fwdZ() * c);
      if (veg >= 9) throwPull(boneW('joint_109', _p), _d, sp, veg); else throwTurnip(boneW('joint_109', _p), _d, sp, veg - 1);
      return false;
    };
  }
  const toadHit = () => { startMove(FT.grounded ? 'nspecialHit' : 'nspecialHitAir'); FT.f = 9; };
  M.nspecial.onCounter = M.nspecialAir.onCounter = toadHit;
  M.nspecialAir.pick = () => { FT.toadPh = 0; FT.vel.x /= 2; FT.vel.z /= 2; return 'nspecialAir'; };
  M.nspecialAir.tick = () => {
    if (cmdVar(0)) {
      if (FT.toadPh !== 2) { FT.toadPh = 2; FT.vel.y = FT.toadAir !== FT.landN ? U(0.7) : 0; FT.toadAir = FT.landN; }
      fall(0.025, 0.7);
    } else gravity();
    slowH(0.0025);
    return true;
  };
  const spores = () => { if (cmdVar(3)) { FT.cmd3 = 0; const p = boneW('joint_109', _p); p.y += U(2.5); toadSpore(p); } };
  M.nspecialHit.tick = () => { spores(); return false; };
  M.nspecialHitAir.tick = () => { spores(); fall(0.025, 0.7); slowH(0.0025); return true; };
  const smash = () => held('smash') ? 1 : 0;
  M.sspecial.pick = () => { FT.peSm = smash(); FT.peGr = U(0.1); return 'sspecial'; };
  M.sspecial.tick = () => { FT.peGr = Math.min(U(0.7), (FT.peGr || 0) + U(0.025)); FT.vel.x = fwdX() * FT.peGr; FT.vel.z = fwdZ() * FT.peGr; return true; };
  M.sspecial.then = () => { FT.grounded = false; FT.pos.x -= fwdX() * U(4); FT.pos.z -= fwdZ() * U(4); FT.pos.y += U(3.5); return 'sspecialJump'; };
  M.sspecial.offEdge = () => { const f = FT.f; FT.vel.x = FT.vel.z = 0; startMove('sspecialAir'); FT.f = f; };
  M.sspecialAir.pick = () => { FT.peSm = smash(); FT.vel.y = U(1.25); return 'sspecialAir'; };
  M.sspecialAir.tick = () => { gravity(); return true; };
  M.sspecialAir.then = () => 'sspecialJump';
  M.sspecialJump.pick = () => { const v = U(FT.peSm ? 3.5 : 3); FT.vel.set(fwdX() * v, U(0.5), fwdZ() * v); return 'sspecialJump'; };
  M.sspecialJump.tick = () => {
    if (cmdVar(3)) { endAir('sspecialEndAir'); return true; }
    if (cmdVar(1)) slowH(S.arena ? 0.34 * 0.4 : 0.34);
    fall(0.08, 1.5);
    return true;
  };
  M.sspecialJump.then = () => { halve(); return 'sspecialEndAir'; };
  M.sspecialJump.onLand = () => { startMove('sspecialEnd'); };
  M.sspecialJump.onDetect = () => {
    halve(); boneW('joint_02', _p); bomberBlast(_p, FT.peSm); spawnExplosion(_p, 0.9);
    startMove('sspecialEndAir2'); FT.vel.set(-fwdX() * U(1), U(1.4), -fwdZ() * U(1));
  };
  const halve = () => { FT.vel.x /= 2; FT.vel.z /= 2; FT.vel.y /= 2; };
  const endAir = n => { halve(); startMove(n); };
  M.uspecial.pick = () => { FT.paraN = -1; return 'uspecial'; };
  M.uspecialAir.pick = () => { FT.paraN = -1; FT.vel.y = 0; FT.vel.x *= 0.6666; FT.vel.z *= 0.6666; return 'uspecialAir'; };
  M.uspecialAir.tick = (f, rm) => {
    if (!cmdVar(0)) { FT.vel.y = Math.max(FT.vel.y - U(0.5), -S.FA.terminal); return false; }
    if (rm & 2) FT.vel.multiplyScalar(0.95);
    return true;
  };
  M.uspecial.then = M.uspecialAir.then = () => { FT.grounded = false; return 'uspecialOpen'; };
  const paraFall = () => { FT.vel.y = Math.max(FT.vel.y - S.FA.gravity * 0.3, -S.FA.terminal * 0.3); drift(1.2); return true; };
  M.uspecialOpen.tick = paraFall;
  M.uspecialOpen.then = () => 'uspecialFloat';
  M.uspecialFloat.tick = () => {
    if (held('crouch')) { setState('fallspecial'); FT.helpClip = null; FT.helpLag = 30; FT.paraN = FT.landN; return true; }
    return paraFall();
  };
  M.uspecialFloat.then = () => 'uspecialFloat';
}
export function peachFallSpecial() {
  if (FT.paraN !== FT.landN || FT.vel.y > 0 || !(took('jump') || held('upMod'))) return false;
  startMove('uspecialOpen'); return true;
}
export function parasolAt(F) {
  const n = F.moveName || '';
  if (F.state === 'fallspecial') return [1, 15];
  if (/^uspecial(Air)?$/.test(n)) return [0, Math.max(0, Math.min(14, (F.f | 0) - 6))];
  return [0, 14];
}
export const parasolShown = F => (F.state === 'attack' || F.state === 'aerial') && /^uspecial/.test(F.moveName || '') || F.state === 'fallspecial' && F.paraN === F.landN;
export const toadShown = F => (F.state === 'attack' || F.state === 'aerial') && /^nspecial/.test(F.moveName || '');
export const toadAt = F => [/Hit/.test(F.moveName || '') ? 1 : 0, Math.max(0, (F.f | 0) - 1)];
