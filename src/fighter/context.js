import * as THREE from 'three';
import { S } from '../state.js';
import { scene } from '../core/renderer.js';
import { STAND } from './poses.js';
import { CUR, FT, TGT, bindState, newFT } from './state.js';
import { BUF, IN, bindInput } from '../core/input.js';
import { AIM, bindAim } from '../core/controllers.js';
import { GRIP, bindGrip } from './grabs.js';
import { BODY, bindBody, makeBody } from './body.js';
import { GLBS, bindGlbs } from './rig.js';
import { SHOTS, bindShots, makeShots } from './projectiles.js';
import { setCharacter } from './registry.js';
import { OUTLINED } from '../core/outline.js';

export const FIGHTERS = [];
export let ACTIVE = null, LOCAL = null;
const SF = ['charId', 'skin', 'FA', 'MOVES', 'LOOK', 'WIN', 'GLB', 'hitstop'];
class Fighter {
  get pos() { return this.ft.pos; } get vel() { return this.ft.vel; } get grounded() { return this.ft.grounded; }
  get pct() { return this.ft.pct; } get rpos() { return this.body.fRoot.position; }
}
export function primaryFighter() {
  if (!FIGHTERS[0]) {
    const C = Object.assign(new Fighter(), { slot: 0, k: 1, ft: FT, cur: CUR, tgt: TGT, buf: BUF, inp: IN, aim: AIM, grip: GRIP, body: BODY, glbs: GLBS, shots: SHOTS });
    for (const k of SF) C[k] = S[k];
    FIGHTERS[0] = C; ACTIVE = LOCAL = C;
  }
  return LOCAL;
}
export function bindFighter(C) {
  if (C === ACTIVE) return;
  if (ACTIVE) for (const k of SF) ACTIVE[k] = S[k];
  ACTIVE = C;
  for (const k of SF) S[k] = C[k];
  bindState(C.ft, C.cur, C.tgt); bindInput(C.buf, C.inp); bindAim(C.aim); bindGrip(C.grip);
  bindBody(C.body); bindGlbs(C.glbs); bindShots(C.shots);
}
export function withFighter(C, fn) { const P = ACTIVE; bindFighter(C); try { return fn(); } finally { bindFighter(P); } }
export function addFighter(slot, charId, skin = 0) {
  primaryFighter();
  const C = Object.assign(new Fighter(), { slot, k: slot + 1, ft: newFT(), cur: { ...STAND }, tgt: { ...STAND }, buf: {}, inp: { x: 0, z: 0, mag: 0, ang: 0, held: 0 },
    aim: { ang: 0, t: 0 }, grip: { P: null, gp: new THREE.Vector3() }, body: makeBody(), glbs: {}, shots: makeShots(),
    charId: null, skin: 0, FA: null, MOVES: null, LOOK: null, WIN: null, GLB: { ready: false, rig: [], mats: [], fist: 1 }, hitstop: 0 });
  FIGHTERS.push(C); FIGHTERS.sort((a, b) => a.slot - b.slot);
  withFighter(C, () => setCharacter(charId, skin));
  return C;
}
export function removeFighter(C) {
  const i = FIGHTERS.indexOf(C); if (i < 0 || C === LOCAL) return;
  FIGHTERS.splice(i, 1);
  for (const D of FIGHTERS) if (D.grip.P === C) D.grip.P = null;
  scene.remove(C.body.fRoot);
  for (const k in C.glbs) OUTLINED.delete(C.glbs[k]);
  for (const b of [...C.shots.bolts, ...C.shots.orbs]) scene.remove(b.m);
  if (C.tag) C.tag.remove();
}
export const fighterBySlot = s => FIGHTERS.find(C => C.slot === s);
export function setLocalSlot(s) { primaryFighter(); LOCAL.slot = s; LOCAL.k = s + 1; FIGHTERS.sort((a, b) => a.slot - b.slot); }
export function removeOthers() { for (const C of FIGHTERS.slice()) if (C !== LOCAL) removeFighter(C); }
export function resetFighter() {
  for (const k in FT) delete FT[k];
  Object.assign(FT, newFT());
  for (const k in CUR) delete CUR[k]; for (const k in TGT) delete TGT[k];
  Object.assign(CUR, STAND); Object.assign(TGT, STAND);
  for (const k in BUF) delete BUF[k];
  Object.assign(IN, { x: 0, z: 0, mag: 0, ang: 0, held: 0 }); AIM.ang = 0; AIM.t = 0;
  GRIP.P = null; GRIP.gp.set(0, 0, 0); S.hitstop = 0;
  const G = S.GLB;
  if (G.ready) { G.fist = 1; G.plantW = 0; G.handW = 0; (G.arms || []).forEach(a => { a.prevLift = 0; }); G.rig.forEach(r => { if ('last' in r) r.last = 0; }); }
  for (const b of [...SHOTS.bolts, ...SHOTS.orbs]) { b.life = 0; b.m.visible = false; }
}
