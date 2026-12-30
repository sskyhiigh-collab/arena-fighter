import { S } from '../state.js';
export const MU = 0.115;
export const KB_DECAY = 0.051 * MU;
export const meleeWeight = FA => 100 * (FA.weight || 1);
export function meleeKnockback(h, d, pct, w) {
  const p = pct + d, wf = 200 / (w + 100) * 1.4;
  const kb = h.wdsk ? ((1 + h.wdsk * 10 / 20) * wf + 18) * h.kbg / 100 + h.bkb
                    : ((p / 10 + p * d / 20) * wf + 18) * h.kbg / 100 + h.bkb;
  return Math.min(2500, kb);
}
export const meleeAngle = (a, kb, grounded) => a !== 361 ? a : grounded ? (kb < 32 ? 0 : 44) : 45;
export const launchSpeed = kb => kb * 0.03 * MU;
export const HITSTUN_MUL = 1.5, THROW_HITSTUN_MUL = 2;
const stunMul = () => S.d2 ? 1 : HITSTUN_MUL;
export const throwStunMul = () => S.d2 ? 1 : THROW_HITSTUN_MUL;
export const meleeHitstun = kb => Math.max(1, Math.floor(kb * 0.4 * stunMul()));
export const oldHitstun = kb => Math.round((8 + kb * 60) * stunMul());
export const BOUNCE_VY = 0.2;
export const meleeHitlag = (d, el, k = 1) => Math.min(20, Math.floor((d / 3 + 3) * (el === 'electric' ? 1.5 : 1) * k));
export const meleeShieldstun = d => Math.floor((d + 4.45) / 2.235);
export const TUMBLE_KB = 80;
export const CC_MUL = 2 / 3;
export const DI_MAX = 18 * Math.PI / 180;
export function applyDI(vel, dir, sx, sz, sy = 0) {
  const m = Math.hypot(sx, sy, sz); if (m < 0.2) return;
  const d = sx * dir.x + sy * dir.y + sz * dir.z, px = sx - d * dir.x, py = sy - d * dir.y, pz = sz - d * dir.z, pm = Math.hypot(px, py, pz);
  if (pm < 1e-4) return;
  const th = DI_MAX * Math.min(1, pm), c = Math.cos(th), s = Math.sin(th) / pm, sp = vel.length();
  dir.set(dir.x * c + px * s, dir.y * c + py * s, dir.z * c + pz * s).normalize();
  vel.copy(dir).multiplyScalar(sp);
}
export const launchVY = (dir, n) => n > 0 ? dir.y * n * KB_DECAY : 0;
export const fallWithLaunch = (vy, ky, g, term) => Math.max(-term, vy - ky - g) + ky;
export const flinchLevel = kb => kb < 30 ? 1 : kb < 60 ? 2 : 3;
export const flinchHeight = rel => rel < 0.4 ? 'low' : rel < 0.7 ? 'mid' : 'high';
