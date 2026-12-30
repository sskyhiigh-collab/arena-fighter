import { STAND } from './poses.js';
import { MU } from './melee.js';

const SND = (s, el) => el === 'slash' ? 'sword' : (s & 31) === 2 ? 'kick' : 'punch';
export function boxes(d) {
  const hb = [], gb = []; let set = -1, last = -9, prev = '';
  for (const w of d.hitFrames) {
    const sig = w.hitboxes.map(b => b.bone + ':' + b.damage).join();
    if (w.start > last + 1 || sig === prev) set++;
    last = w.end; prev = sig;
    w.hitboxes.forEach((b, i) => {
      const h = { f: [w.start, w.end], g: set, bone: b.bone, o: [b.x, b.y, b.z], size: b.size, r: 0.3, dmg: b.damage, a: b.angle,
        bkb: b.baseKb, kbg: b.kbGrowth, wdsk: b.weightDepKb, el: b.element, sd: b.shieldDamage, sfx: b.sfx,
        hg: b.hitGrounded, ha: b.hitAirborne, hi: b.hitboxInteraction, snd: SND(b.sfx, b.element), quiet: i > 0, slot: i };
      if (b.element === 'fire' || b.element === 'electric') h.fx = b.damage >= 15 ? 1 : 0;
      if (b.element === 'ground') h.bury = true;
      if (b.element === 'empty') h.det = true;
      (b.element === 'grab' || b.element === 'empty' ? gb : hb).push(h);
    });
  }
  return { hb, gb };
}
export function fromFD(FD, n, o = {}) {
  const d = FD[n];
  if (!d) throw new Error('frame data has no ' + n);
  const { hb, gb } = boxes(d);
  const m = { clip: n, total: d.totalFrames, iasa: d.iasa ?? d.totalFrames, hb, keys: [[0, { ...STAND }]], lagSet: true };
  if (gb.length) m.gb = gb;
  if (d.chargeFrame) { m.charge = d.chargeFrame; m.chargeClip = n + '_charge'; }
  if (d.landingLag != null) { m.landLag = d.landingLag; m.lcLag = d.lcancelledLandingLag; m.ac = [d.autoCancelBefore, d.autoCancelAfter]; m.landClip = n + '_landing'; }
  if (d.throw) {
    const t = d.throw;
    const a = /bthrow/.test(n) && t.angle < 90 ? 180 - t.angle : t.angle;
    m.throw = { dmg: t.damage, a, bkb: t.baseKb, kbg: t.kbGrowth, wdsk: t.weightDepKb, snd: 'punch' };
  }
  if (d.rates) {
    const R = d.rates, G = [0]; for (let i = 1; i < R.length; i++) G[i] = G[i - 1] + (R[i][0] - R[i - 1][0]) * R[i - 1][1];
    m.clipAt = f => { let i = R.length - 1; while (i > 0 && G[i] > f) i--; return Math.max(0, R[i][0] + (f - G[i]) / R[i][1]); };
    m.clipG = c => { let i = R.length - 1; while (i > 0 && R[i][0] > c) i--; return Math.round(G[i] + (c - R[i][0]) * R[i][1]); };
  }
  if (d.ev) m.ev = d.ev;
  if (d.projectiles && d.projectiles.length) m.shots = d.projectiles;
  if (d.projectileHitboxes) m.shotHb = d.projectileHitboxes.hitboxes.map(b => ({ st: b.state, dmg: b.damage, size: b.size, a: b.angle, bkb: b.baseKb, kbg: b.kbGrowth, wdsk: b.weightDepKb, el: b.element }));
  return Object.assign(m, o);
}
export function ultGroups(moves) {
  for (const m of Object.values(moves)) {
    if (!m || !m.hb || !m.hb.length) continue;
    const ws = [...new Set(m.hb.map(h => h.f[0] + ':' + h.f[1]))].map(k => k.split(':').map(Number)).sort((a, b) => a[0] - b[0]);
    let g = -1, last = -9; const G = {};
    for (const [a, b] of ws) { if (a > last + 1) g++; G[a + ':' + b] = g; last = Math.max(last, b); }
    for (const h of m.hb) h.g = G[h.f[0] + ':' + h.f[1]];
  }
}
export function pummelFD(FD) {
  const p = FD.pummel, w = p && p.hitFrames[0];
  return { dmg: w ? w.hitboxes[0].damage : 3, total: p ? p.totalFrames : 14, hitF: w ? w.start : 4 };
}
export const hit = (bone, x, y, z, size, damage, angle, baseKb, kbGrowth, element = 'normal', sfx = 65) =>
  ({ bone, x, y, z, size, damage, angle, baseKb, kbGrowth, weightDepKb: 0, element, shieldDamage: 0, sfx, hitGrounded: true, hitAirborne: true, hitboxInteraction: 3 });
export function addHits(m, hitFrames) {
  const { hb } = boxes({ hitFrames }), g0 = m.hb.reduce((x, h) => Math.max(x, h.g + 1), 0);
  for (const h of hb) { h.g += g0; m.hb.push(h); }
  return m;
}
export function faFromAttr(a, base) {
  const v = h => Math.sqrt(2 * a.gravity * h) * MU;
  return { ...base, weight: a.weight / 100, gravity: a.gravity * MU, terminal: a.fallSpeed * MU, fastFall: a.fastFallSpeed * MU,
    walkMax: a.walkSpeed * MU, runMax: a.runSpeed * MU, dashInit: a.initialDash * MU, dashMax: Math.max(a.initialDashSpeed, a.runSpeed) * MU, dashFrames: a.dashFrames,
    friction: a.traction * MU, airFriction: a.airFriction * MU, airMax: a.airSpeed * MU, airAccel: (a.airAccelerationBase + a.airAccelerationAdditional) * MU,
    jumpSquat: a.jumpSquat, fullHop: v(a.jumpHeight), shortHop: v(a.shortHopHeight), djump: v(a.doubleJumpHeight), landLag: a.emptyLandingLag, wallJump: !!a.canWallJump,
    maxJumps: a.maxJumps || base.maxJumps };
}
const CARGO = { carry_fthrow: 'cthrow', carry_bthrow: 'cbthrow', carry_uthrow: 'cuthrow', carry_dthrow: 'cdthrow' };
export function applyThrows(M, T) {
  for (const [k, t] of Object.entries(T)) {
    const m = M[CARGO[k] || k]; if (!m) continue;
    if (t.element === 'grab') {
      if (t.firstActive != null && m.gb) for (const b of m.gb) b.f = [t.firstActive, t.lastActive];
      if (t.totalFrames) m.total = m.iasa = t.totalFrames;
    } else if (k === 'pummel') { if (t.damage != null) m.dmg = t.damage; }
    else if (t.damage != null && m.throw) {
      const a = /bthrow/.test(k) && t.angle < 90 ? 180 - t.angle : t.angle;
      Object.assign(m.throw, { dmg: t.damage, a, bkb: t.baseKb ?? 0, kbg: t.kbGrowth ?? 100, wdsk: t.weightDepKb ?? 0 });
    }
  }
}
export function applyMeleeThrows(M, T) {
  for (const [k, t] of Object.entries(T)) {
    const m = M[k], L = t.launch; if (!m || !m.throw) continue;
    Object.assign(m.throw, L, { a: /bthrow/.test(k) && L.a < 90 ? 180 - L.a : L.a, el: L.el || 'normal' });
    if (t.release) m.throw.f = Math.min(t.release, m.total - 1);
    if (t.strikes) m.strikes = t.strikes;
    if (t.hold) m.holdAt = t.hold;
  }
}
export const nameMoves = M => { for (const [n, m] of Object.entries(M)) m.name = n; return M; };
