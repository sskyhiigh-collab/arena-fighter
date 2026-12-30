import * as THREE from 'three';
import { NET } from './net.js';
import { FIGHTERS, withFighter } from '../fighter/context.js';
import { NO_AIM, arenaHooks, captureInput } from '../core/input.js';
import { pollPads } from '../core/controllers.js';
import { simTick } from '../fighter/fighter.js';
import { decodeState, encodeState, loadState, saveState } from './rollback.js';
import { resimMute, sfx } from '../core/audio.js';
import { fxMark, fxSeen, setFx, setQuiet, setReplayFx } from '../core/particles.js';
import { arenaCue, tracer } from '../arena/arena.js';
import { achKO } from '../achievements.js';
import { vehEase, vehEaseTick, vehPos, worldNetFx } from '../arena/world.js';
import { S } from '../state.js';
import { LC, lcSeen, lcStart, lcStop, lcTrack, lcValid } from './lagcomp.js';
import { NEUTRAL, QUIT, N, toA, toF } from './session.js';

export const SNAP_EVERY = 2, REDUND = 8, MAX_REPLAY = 45;
export const AU = { on: false, frame: 0, snaps: 0, replayed: 0, maxReplay: 0, bytes: 0, corr: 0, buf: 0, held: 0, skip: 0, ack: -1 };

let bots = new Set(), gone = new Set();
const held = a => a ? [a[0], a[1], a[2], 0, NO_AIM, a[5], a[6], a[7], a[8], a[9], a[10], a[11], a[12] | 0, a[13] | 0] : NEUTRAL;
const SEE = new Map();
const Q = new Map(), nx = [], hi = [], last = [], low = [], lowT = [];
const mine = [], know = [], seen = [], tested = [];
let n = 0, pend = null, snapF = -1;
const before = new Map(), v = new THREE.Vector3(), va = new THREE.Vector3(), vb = new THREE.Vector3();
let fxCur = [], fxPrev = [];

export function auStart(botSlots = []) {
  AU.on = true; AU.frame = 0; AU.snaps = AU.replayed = AU.maxReplay = AU.bytes = AU.corr = AU.buf = AU.held = AU.skip = 0; AU.ack = -1;
  bots = new Set(botSlots); gone = new Set();
  Q.clear(); SEE.clear(); seen.length = tested.length = 0; lcStart(!!NET.host); nx.length = hi.length = last.length = know.length = mine.length = low.length = lowT.length = 0;
  n = 0; pend = null; snapF = -1; setReplayFx(false); fxCur = []; fxPrev = [];
  for (const C of FIGHTERS) C.sOff = null;
}
export function auStop() { AU.on = false; lcStop(); }

const pack = v => typeof v === 'number' ? (Number.isInteger(v) ? v : Math.round(v * 1e4) / 1e4)
  : Array.isArray(v) ? v.map(pack) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, pack(x)])) : v;
const NO_SHOT = { pos: { $v: [0, 0, 0] }, prev: { $v: [0, 0, 0] }, vel: { $v: [0, 0, 0] }, life: 0, q: { $q: [0, 0, 0, 1] } };
function shrink(st) { for (const f of st.fs) if (f.shots) f.shots = f.shots.map(b => b.life > 0 ? b : 0); return pack(st); }
function grow(st) { for (const f of st.fs) if (f.shots) f.shots = f.shots.map(b => b || NO_SHOT); return st; }

const charOf = C => withFighter(C, () => [S.charId, S.skin | 0]);

export function auOnInput(m) {
  if (!AU.on || !NET.host) return;
  const s = m.from; if (gone.has(s)) return;
  let q = Q.get(s); if (!q) { q = new Map(); Q.set(s, q); nx[s] = m.n0 + m.i.length / N - 1; hi[s] = -1; low[s] = 99; lowT[s] = 0; }
  for (let k = 0, c = m.n0; k + N - 1 < m.i.length; k += N, c++) {
    if (c < nx[s] || q.has(c)) continue;
    q.set(c, m.i.slice(k, k + N)); if (c > hi[s]) hi[s] = c;
  }
  if (Array.isArray(m.se)) {
    let w = SEE.get(s); if (!w) SEE.set(s, w = new Map());
    for (const [c, a] of m.se) if (c >= nx[s] && c <= hi[s] && lcValid(a)) w.set(c, a);
    for (const c of w.keys()) if (c < nx[s]) w.delete(c);
  }
}
function nextIn(s) {
  const q = Q.get(s); if (!q) return held(last[s]);
  let press = 0;
  const depth = hi[s] - nx[s] + 1;
  low[s] = Math.min(low[s], depth);
  if (++lowT[s] >= 60) {
    if (low[s] >= 3 && q.has(nx[s])) { press |= q.get(nx[s])[3]; q.delete(nx[s]); nx[s]++; AU.skip++; }
    low[s] = depth; lowT[s] = 0;
  }
  if (!q.has(nx[s]) && hi[s] > nx[s] + 2) nx[s]++;
  let a = q.get(nx[s]);
  if (!a) { AU.held++; const h = held(last[s]); if (press) h[3] = press; return h; }
  const w = SEE.get(s); if (w) { LC.see[s] = w.get(nx[s]); w.delete(nx[s]); }
  q.delete(nx[s]); nx[s]++;
  if (press) { a = a.slice(); a[3] |= press; }
  return (last[s] = a);
}
function hostTick() {
  const used = {}; LC.see.length = 0; lcTrack();
  const frames = FIGHTERS.map(C => {
    const s = C.slot; let a;
    if (gone.has(s)) a = QUIT;
    else if (s === NET.me) a = toA(captureInput());
    else if (bots.has(s)) a = C.ft.dead || !arenaHooks.botIn ? NEUTRAL : toA(arenaHooks.botIn(C));
    else a = nextIn(s);
    used[s] = a;
    return toF(a);
  });
  setFx(true, fxCur); try { simTick(frames); } finally { setFx(false); LC.see.length = 0; } AU.frame++;
  let buf = 0; for (const [s, q] of Q) buf = Math.max(buf, q.size); AU.buf = buf;
  if (AU.frame % SNAP_EVERY) return;
  const ak = {}, ch = {};
  for (const [s] of Q) ak[s] = nx[s] - 1;
  for (const C of FIGHTERS) ch[C.slot] = charOf(C);
  const st = shrink(encodeState(saveState()));
  if (AU.frame % 60 === 0) AU.bytes = JSON.stringify(st).length;
  NET.send({ t: 'snap', f: AU.frame, ak, in: used, ch, st, fx: fxPrev.concat(fxCur) }, true);
  fxPrev = fxCur; fxCur = [];
}
export function auGone(s) { gone.add(s); Q.delete(s); SEE.delete(s); }
export function auBotGo(s) {
  if (!NET.host || bots.has(s)) return;
  bots.add(s); const C = FIGHTERS.find(c => c.slot === s); if (C && arenaHooks.botActivate) arenaHooks.botActivate(C);
}
export function auBotLeave(s) { bots.delete(s); gone.delete(s); Q.delete(s); }
export function auSwap(m) {
  if (!AU.on || !NET.host || gone.has(m.from)) return;
  const C = FIGHTERS.find(c => c.slot === m.from); if (C && arenaHooks.swapNow) arenaHooks.swapNow(C, m.char, m.skin | 0);
}

export function auOnSnap(m) {
  if (!AU.on || NET.host || m.from !== 0 || m.f <= snapF) return;
  snapF = m.f; pend = m;
}
function clientFrames(own) {
  return FIGHTERS.map(C => toF(C.slot === NET.me ? own : held(know[C.slot])));
}
function reconcile(m) {
  AU.snaps++; AU.frame = m.f;
  for (const k in m.in) know[k] = m.in[k];
  for (const C of FIGHTERS) {
    const c = m.ch && m.ch[C.slot], h = c && charOf(C);
    if (c && (c[0] !== h[0] || c[1] !== h[1]) && arenaHooks.swapNow) arenaHooks.swapNow(C, c[0], c[1]);
  }
  before.clear(); for (const C of FIGHTERS) before.set(C, C.ft.pos.clone()); const vb = vehPos();
  const ak = m.ak[NET.me] ?? -1; AU.ack = ak;
  loadState(decodeState(grow(m.st)));
  const from = Math.max(ak + 1, n - MAX_REPLAY), k = n - from;
  AU.replayed += k; AU.maxReplay = Math.max(AU.maxReplay, k);
  resimMute(true); setQuiet(true); setReplayFx(true, resimMute); setFx(true);
  try { for (let c = from; c < n; c++) { LC.see[NET.me] = seen[c % 128]; simTick(clientFrames(mine[c % 128] || NEUTRAL)); } }
  finally { setFx(false); setReplayFx(false, resimMute); resimMute(false); setQuiet(false); }
  playFx(m.fx); vehEase(vb);
  for (const C of FIGHTERS) {
    const b = before.get(C); v.subVectors(b, C.ft.pos); const d = v.length();
    if (d > 0.001) AU.corr = Math.max(AU.corr, d);
    if (d >= 3 || C.ft.dead) { C.sOff = null; continue; }
    if (d > 0.001) C.sOff = (C.sOff || new THREE.Vector3()).add(v);
  }
}
function playFx(list) {
  if (!list) return;
  for (const e of list) {
    if (fxSeen(e.k)) continue;
    fxMark(e.k);
    if (e.ty === 'd') arenaCue(e, NET.me);
    else if (e.ty === 'k') achKO(e);
    else if (e.ty === 'g') worldNetFx(e);
    else if (e.s === NET.me) continue;
    else if (e.ty === 's') sfx(e.f, e.v, e.r, e.p ? v.fromArray(e.p) : null, true, e.w || 0);
    else if (e.ty === 't') tracer(va.fromArray(e.a), vb.fromArray(e.b), e.c);
  }
}
function clientTick() {
  if (pend) { const m = pend; pend = null; reconcile(m); }
  const a = toA(captureInput()); mine[n % 128] = a;
  LC.see[NET.me] = seen[n % 128] = lcSeen(); LC.used = false;
  setFx(true); try { simTick(clientFrames(a)); } finally { setFx(false); }
  tested[n % 128] = LC.used; LC.see.length = 0;
  const n0 = Math.max(0, n - REDUND + 1, AU.ack + 1), i = [], se = [];
  for (let c = n0; c <= n; c++) { i.push(...mine[c % 128]); if (tested[c % 128] && c > n - 4) se.push([c, seen[c % 128]]); }
  const m = { t: 'ai', to: 0, n0, i }; if (se.length) m.se = se;
  NET.send(m, true); n++;
}

export function auTick() {
  if (!AU.on) return;
  pollPads();
  if (NET.host) hostTick(); else clientTick();
  for (const C of FIGHTERS) if (C.sOff) { C.sOff.multiplyScalar(0.8); if (C.sOff.lengthSq() < 1e-6) C.sOff = null; }
  vehEaseTick();
}

const rbSwapFrame = arenaHooks.swapFrame;
arenaHooks.swapFrame = () => AU.on ? AU.frame : rbSwapFrame ? rbSwapFrame() : -1;
