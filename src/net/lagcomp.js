import { ACTIVE, FIGHTERS, LOCAL } from '../fighter/context.js';

export const GUN = 15, MELEE = 9, SLACK = 0.5, RUN = 0.2;
export const LC = { on: false, host: false, see: [], used: false, moved: 0, max: 0, sum: 0, left: 0 };
const hist = new Map();

export function lcStart(host) { LC.on = true; LC.host = host; LC.see = []; LC.used = false; LC.moved = LC.max = LC.sum = LC.left = 0; hist.clear(); }
export function lcStop() { LC.on = false; LC.see = []; hist.clear(); }
export function lcTrack() {
  for (const C of FIGHTERS) {
    let H = hist.get(C.slot); if (!H) hist.set(C.slot, H = []);
    if (C.ft.dead) { H.length = 0; continue; }
    const p = C.pos, q = H[0];
    if (q && Math.hypot(p.x - q[0], p.y - q[1], p.z - q[2]) >= 3) H.length = 0;
    H.unshift([p.x, p.y, p.z]); if (H.length > GUN + 2) H.pop();
  }
}
export function lcSeen() {
  const out = [], cm = v => Math.round(v * 100);
  for (const C of FIGHTERS) {
    if (C === LOCAL || C.ft.dead) continue;
    const o = C.sOff; out.push(C.slot, cm(C.pos.x + (o ? o.x : 0)), cm(C.pos.y + (o ? o.y : 0)), cm(C.pos.z + (o ? o.z : 0)));
  }
  return out;
}
export const lcValid = a => Array.isArray(a) && a.length <= 128 && a.length % 4 === 0 && a.every(Number.isFinite);
function limit(C, p, ticks) {
  const H = hist.get(C.slot); if (!H || !H.length) return false;
  let bj = -1, bd = 0, br = 0, over = Infinity;
  for (let j = 0; j < H.length && j <= ticks; j++) {
    const h = H[j], g = H[j + 1], sp = g ? Math.hypot(h[0] - g[0], h[1] - g[1], h[2] - g[2]) : 0;
    const r = SLACK + Math.max(sp, RUN) * j, d = Math.hypot(p[0] - h[0], p[1] - h[1], p[2] - h[2]);
    if (d - r < over) { over = d - r; bj = j; bd = d; br = r; }
    if (over <= 0) return true;
  }
  const h = H[bj], k = br / bd; for (let i = 0; i < 3; i++) p[i] = h[i] + (p[i] - h[i]) * k;
  return true;
}
export function compensated(ranged, fn) {
  if (!LC.on) return fn();
  if (!LC.host && ACTIVE === LOCAL) LC.used = true;
  const a = LC.see[ACTIVE.slot]; if (!a) return fn();
  const put = [];
  for (let i = 0; i < a.length; i += 4) {
    const C = FIGHTERS.find(c => c.slot === a[i]); if (!C || C === ACTIVE || C.ft.dead) continue;
    const p = [a[i + 1] / 100, a[i + 2] / 100, a[i + 3] / 100], saw = p.slice();
    if (LC.host && !limit(C, p, ranged ? GUN : MELEE)) continue;
    const P = C.ft.pos, was = [P.x, P.y, P.z], d = p.map((x, k) => x - was[k]), m = Math.hypot(...d);
    if (m < 0.02 || !LC.host && m >= 3) continue;
    P.set(...p); shift(C, d); put.push([C, was, p, d]);
    if (LC.host) { LC.moved++; LC.max = Math.max(LC.max, m); LC.sum += m; LC.left += Math.hypot(p[0] - saw[0], p[1] - saw[1], p[2] - saw[2]); }
  }
  try { return fn(); } finally {
    for (const [C, was, p, d] of put) {
      const P = C.ft.pos; if (P.x === p[0] && P.y === p[1] && P.z === p[2]) P.set(...was);
      shift(C, d, -1);
    }
  }
}
function shift(C, d, k = 1) {
  const H = C.hurt; if (!H) return;
  for (let i = 0, n = (C.hurtN | 0) * 8; i < n; i += 8) for (let c = 0; c < 3; c++) { H[i + c] += d[c] * k; H[i + 3 + c] += d[c] * k; }
}
