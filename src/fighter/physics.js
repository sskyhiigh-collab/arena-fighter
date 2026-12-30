import * as THREE from 'three';
import { S } from '../state.js';
import { groundAt, insideSolid, sphereVsWorld } from '../world/collision.js';
import { SOUNDS_COMMON, sfx } from '../core/audio.js';
import { IN } from '../core/input.js';
import { WD_SLIDE_T, FT, hsp, say, setState } from './state.js';
import { startMove, wdLag } from './actions.js';
import { hitGround, wallTech } from './recovery.js';
import { arenaBounce, arenaLand, arenaLCancel, arenaWall } from '../arena/arena.js';
import { footFx } from './ultfx.js';

const BODY = [[0.4, 0.3], [0.95, 0.3], [1.35, 0.24]];
const bc = new THREE.Vector3();
export const BODY_HOOK = { after: null };
function resolveBody() {
  for (let k = 0; k < BODY.length; k++) {
    const h = BODY[k][0], r = BODY[k][1];
    bc.set(FT.pos.x, FT.pos.y + h, FT.pos.z);
    sphereVsWorld(bc, r, (nx, ny, nz, pen) => {
      if (ny > 0.55) return;
      if (ny < -0.55) { if (!FT.grounded) { bc.y -= pen; if (FT.vel.y > 0) FT.vel.y = 0; wallTech(true); FT.ceilHitT = FT.t; } return; }
      const hl = Math.hypot(nx, nz); if (hl < 1e-4) return;
      if (!FT.grounded) wallTech(false);
      const hx = nx / hl, hz = nz / hl, push = Math.min(r, pen / hl);
      FT.wallHitT = FT.t; FT.wallHx = hx; FT.wallHz = hz;
      bc.x += hx * push; bc.z += hz * push;
      const vn = FT.vel.x * hx + FT.vel.z * hz;
      if (S.arena) arenaWall(hx, hz, vn);
      const vn2 = FT.vel.x * hx + FT.vel.z * hz;
      if (vn2 < 0) { FT.vel.x -= vn2 * hx; FT.vel.z -= vn2 * hz; }
    });
    FT.pos.set(bc.x, bc.y - h, bc.z);
  }
  if (S.arena && BODY_HOOK.after) BODY_HOOK.after();
}
function leaveGround() {
  FT.grounded = false; FT.vel.y = 0; FT.jumps = S.FA.maxJumps - 1; FT.ff = false; FT.airAnim = 'fall'; FT.airF = 99;
  if (S.arena && FT.state === 'roll' && FT.rollClip && /^(tech|getup)_roll_/.test(FT.rollClip)) { const h = Math.hypot(FT.vel.x, FT.vel.z), cap = 0.3; if (h > cap) { FT.vel.x *= cap / h; FT.vel.z *= cap / h; } FT.rollClip = null; FT.rollSp = 1; }
  if (FT.state === 'attack' && FT.move && FT.move.offEdge) { if (typeof FT.move.offEdge === 'function') FT.move.offEdge(); else startMove(FT.move.offEdge); }
  else if (FT.state !== 'airdodge' && FT.state !== 'hitstun' && FT.state !== 'carry') setState('air');
}
function landNow() {
  const vy = FT.vel.y, s = FT.state;
  if (s === 'hitstun' || s === 'air' && FT.airAnim === 'tumble') {
    if (S.arena && s === 'hitstun' && arenaBounce(0, 1, 0)) return;
    if (hitGround(vy)) return;
    if (s === 'hitstun') { FT.vel.y = 0; FT.grounded = true; FT.ff = false; FT.jumps = S.FA.maxJumps; return; }
  }
  FT.ledgeFresh = true; FT.landN = (FT.landN || 0) + 1;
  if (S.arena && (s === 'air' || s === 'airdodge' || s === 'wallrun' || s === 'wallclimb')) { arenaLand(); return; }
  FT.vel.y = 0; FT.grounded = true; FT.ff = false; FT.jumps = S.FA.maxJumps; FT.kbN = 0;
  if (s === 'carry') { footFx('sys_landing_smoke_s'); sfx(SOUNDS_COMMON.land, 0.4); return; }
  let lag = S.FA.landLag, clip = 'land', fit = false;
  FT.sideUsed = FT.lwOff = false;
  if (s === 'aerial' && FT.move.onLand && FT.move.onLand(vy) !== false) return;
  if (s === 'aerial' && FT.move.special) lag = FT.move.acFrom && FT.f >= FT.move.acFrom ? S.FA.landLag : FT.move.landLag ?? 20;
  else if (s === 'aerial') {
    const m = FT.move;
    if (m.ac && FT.f >= m.ac[0] && FT.f <= m.ac[1]) {
      if (FT.lc > 0 || FT.hf) { lag = m.lcLag ?? Math.max(S.FA.landLag, Math.round(m.landLag / 3)); say(FT.lc > 0 ? 'L-cancel' : 'Hitfall'); FT.lcFlash = 8; if (S.arena) arenaLCancel(); } else lag = m.landLag;
      if (m.landClip) { clip = m.landClip; fit = true; }
    }
  } else if (s === 'airdodge' || s === 'fallspecial') {
    lag = s === 'fallspecial' && FT.helpLag || 10;
    if (s === 'airdodge' && hsp() > 0.1) { say('Wavedash'); FT.slideT = WD_SLIDE_T; FT.slideHold = IN.mag > 0.25; lag = wdLag(lag); }
  }
  setState('land'); FT.lag = lag; FT.landClip = clip; FT.landFit = fit;
  const st = Math.min(1, -vy / 0.3);
  footFx(st > 0.5 ? 'sys_landing_smoke' : 'sys_landing_smoke_s', 0.9); sfx(SOUNDS_COMMON.land, 0.3 + st * 0.4);
}
const HUG_UP = 0.4, HUG_TOP = 0.85;
function hugFloor(x, z, last) {
  const p = FT.pos, v = FT.vel;
  if (!FT.grounded && v.y > 0) return;
  const over = FT.grounded && groundAt(p.x, p.z, p.y + HUG_TOP, p.y + HUG_UP + 0.01, true), h = Math.hypot(v.x, v.z);
  if (over && h > 1e-4) {
    p.x = x; p.z = z;
    FT.wallHitT = FT.t; FT.wallHx = -v.x / h; FT.wallHz = -v.z / h; v.x = v.z = 0;
    return;
  }
  if (last) return;
  const g = groundAt(p.x, p.z, p.y + HUG_UP, p.y - (FT.grounded ? 0.45 : 0.02), FT.dropT > 0); if (g) p.y = g.y;
}
export function fighterPhysics() {
  if (FT.state === 'grabbed' || FT.state === 'ledge' || FT.state === 'ledgeClimb' || FT.state === 'ride') return;
  const p = FT.pos, v = FT.vel;
  const n = Math.max(1, Math.min(12, Math.ceil(Math.hypot(v.x, v.z) / 0.25)));
  const hug = (FT.state === 'attack' || FT.state === 'aerial') && FT.move && FT.move.hugs;
  const step = last => { const x = p.x, z = p.z; p.x += v.x / n; p.z += v.z / n; if (!last) resolveBody(); if (hug) hugFloor(x, z, last); };
  for (let k = 1; k < n; k++) step(false);
  step(true);
  if (FT.dropT > 0) FT.dropT--;
  if (FT.grounded && v.y > 0.02 && FT.state === 'attack') FT.grounded = false;
  if (FT.grounded) {
    resolveBody();
    const g = groundAt(p.x, p.z, p.y + 0.4, p.y - 0.45, FT.dropT > 0);
    if (g && g.soft && FT.state === 'crouch' && FT.f >= 3) { FT.dropT = 14; p.y -= 0.05; leaveGround(); }
    else if (g) { p.y = g.y; v.y = 0; }
    else if (FT.state === 'attack' && FT.move && FT.move.edgeStop && FT.move.edgeStop()) { p.x -= v.x; p.z -= v.z; v.x = v.z = 0; }
    else leaveGround();
  } else {
    const y0 = p.y; p.y += v.y;
    resolveBody();
    if (v.y <= 0) { const g = groundAt(p.x, p.z, Math.max(y0, p.y) + 0.3, p.y - 0.02, FT.dropT > 0); if (g) { p.y = g.y; landNow(); } }
  }
  unstick();
}
const DIRS = [...Array(8)].map((_, i) => [Math.sin(i * Math.PI / 4), Math.cos(i * Math.PI / 4)]);
function unstick() {
  if (!S.arena) return;
  const p = FT.pos, top = insideSolid(p.x, p.z, p.y);
  if (top == null) return;
  if (top - p.y <= 1.0) { p.y = top; if (!FT.grounded) landNow(); else FT.vel.y = 0; return; }
  for (let d = 0.3; d <= 3.01; d += 0.3) for (const [sx, sz] of DIRS)
    if (insideSolid(p.x + sx * d, p.z + sz * d, p.y) == null) { p.x += sx * (d + 0.3); p.z += sz * (d + 0.3); FT.vel.x = FT.vel.z = 0; return; }
  p.y = top; if (!FT.grounded) landNow();
}
