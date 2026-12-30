import * as THREE from 'three';
import { Bg } from './melee-bg.js';
import { loadGlb } from '../fighter/rig.js';
import { srnd } from '../core/util.js';
import { FIGHTERS } from '../fighter/context.js';
import { sfx, SOUNDS_COMMON } from '../core/audio.js';

const MU = 0.115;
const SEQ = [0, 1, 0, 1, 0, 2, 0, 1, 0, 2], IDLE = [0, 0, 0, 14, 0, 0, 0, 14];
const BLOW = [[1, 8], [15, 16], [2, 9], [3, 10], [4, 11], [5, 12], [6, 13]];
const END = [100, 30, 10, 20, 10, 30, 30, 48, 30, 10, 20, 10, 30, 30, 100, 20, 20], LOOP = new Set([0, 2, 4, 9, 11, 14]);
const P = { tMin: 1000, tMax: 2200,
  speed: 0.24, holdLoops: 5, blowLoops: 35, turnLoops: 70, appleMin: 2, appleMax: 5, appleAt: 40, appleEvery: 16 };
const WIND_REACH = 95, WIND_LO = -10, WIND_HI = 30;
const randi = n => Math.floor(srnd() * n), randrange = (max, min) => min + randi(max - min);

export function whispy(M, x, y, z, k) {
  const W = M.whispy = { x: M.o.x + x, y: M.o.y + y, z: M.o.z + z, s: null, bg: null, shown: -1 };
  whispyReset(W);
  loadGlb('models/arena/melee-whispy.glb', gltf => {
    W.bg = new Bg(M, gltf, { at: [x, y, z], ry: -Math.PI / 2, k });
    W.bg.roots[0].traverse(o => { if (o.isMesh) o.castShadow = true; });
  }, () => console.info('melee-whispy.glb not loaded'));
  return W;
}
export function whispyReset(W) { W.s = { ev: 0, kind: 0, fresh: 1, ph: 0, c: 0, dir: 0, wind: 0, anim: 0, t: 0, apples: 0, side: 0 }; }
const play = (s, n) => { s.anim = n; s.t = 0; };
const looped = s => LOOP.has(s.anim) && s.t > 0 && s.t % END[s.anim] === 0;
const done = s => s.t >= END[s.anim];
function next(s) { s.ev = (s.ev + 1) % 10; s.kind = SEQ[s.ev]; s.fresh = 1; }
function crowd(W) {
  let r = 0; for (const C of FIGHTERS) if (C.ft && !(C.ft.dying > 0)) r += Math.sign(C.ft.pos.z - W.z);
  if (r === 0) r = randi(2) ? 1 : -1;
  return r > 0 ? 1 : 0;
}

export function whispyTick(W) {
  const s = W.s; s.wind = 0; s.t++;
  if (s.kind === 0) {
    if (s.fresh) { s.fresh = 0; s.ph = randi(8); s.c = randrange(P.tMax, P.tMin); play(s, IDLE[s.ph]); return; }
    s.c--;
    if (looped(s)) { if (s.c > 0) { s.ph = randi(8); play(s, IDLE[s.ph]); } else next(s); }
  } else if (s.kind === 1) {
    const go = () => { s.ph++; play(s, BLOW[s.ph][s.dir]); };
    if (s.fresh) { s.fresh = 0; s.ph = 0; s.dir = crowd(W); s.c = 0; play(s, BLOW[0][s.dir]); return; }
    switch (s.ph) {
      case 0: case 1: case 3: case 5: if (done(s)) go(); break;
      case 2: if (looped(s) && ++s.c > P.holdLoops) { s.c = 0; go(); } break;
      case 4:
        s.wind = s.dir + 1;
        if (looped(s) && (++s.c > P.blowLoops || (s.c > P.turnLoops && s.dir !== crowd(W)))) { s.c = 0; go(); }
        break;
      case 6: if (done(s)) next(s); break;
    }
  } else {
    if (s.fresh) { s.fresh = 0; s.ph = 0; s.c = 0; play(s, 7); s.apples = randrange(P.appleMax, P.appleMin - 1); s.side = randi(2); }
    else if (done(s)) { if (s.apples < 0) next(s); else play(s, 7); }
    else if (s.apples >= 0 && s.c >= P.appleAt && (s.c - P.appleAt) % P.appleEvery === 0) { srnd(); srnd(); s.apples--; s.side ^= 1; }
    s.c++;
  }
}
export function whispyWind(W, pos) {
  const w = W.s.wind; if (!w) return 0;
  const d = pos.z - W.z, h = pos.y - W.y, sg = w === 2 ? 1 : -1;
  return d * sg >= 0 && d * sg < WIND_REACH && h > WIND_LO && h < WIND_HI ? sg * P.speed * MU : 0;
}
export function whispyFrame(W) {
  const b = W.bg, s = W.s; if (!b) return;
  const blowing = s.kind === 1 && s.ph === 4;
  if (blowing && !W.blew) sfx(SOUNDS_COMMON[s.dir ? 'wBlow1' : 'wBlow0'], 0.8, 1, null, false);
  W.blew = blowing;
  if (W.shown !== s.anim || !W.q) { W.q = b.play(5, s.anim, 0, true, LOOP.has(s.anim)); W.shown = s.anim; }
  const q = W.q, f = LOOP.has(s.anim) ? s.t % END[s.anim] : Math.min(s.t, END[s.anim]);
  if (q.t === f) return;
  q.t = f; for (const a of q.acts) { a.enabled = true; a.paused = false; a.time = f / 60; }
  for (const m of b.mixers) m.update(0);
  b.apply(q);
}
export const whispySave = W => ({ ...W.s });
export const whispyLoad = (W, s) => { W.s = { ...s }; };
