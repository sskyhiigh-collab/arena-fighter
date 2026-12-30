import { FT, fwdX, fwdZ } from './state.js';
import { STAND } from './poses.js';

const chain = (f, o, g, parts) => parts.map(([s, t, k], i) => ({ ...o, f, g, s, t, r: o.r * k, ...(i ? { quiet: true, fx: 0, sweet: false } : {}) }));
export const ARM = (side, f, o, g = 0) => chain(f, { snd: 'punch', ...o }, g, [[['el' + side, 'fist' + side], 1.75, 1], [['el' + side, 'fist' + side], 1.05, 0.9], [['el' + side, 'fist' + side], 0.45, 0.75], [['sh' + side, 'el' + side], 0.5, 0.65]]);
export const LEG = (side, f, o, g = 0) => chain(f, { snd: 'kick', ...o }, g, [[['kn' + side, 'foot' + side], 1.4, 1], [['foot' + side, 'toe' + side], 1.0, 0.85], [['kn' + side, 'foot' + side], 0.95, 0.9], [['kn' + side, 'foot' + side], 0.4, 0.75], [['hip' + side, 'kn' + side], 0.6, 0.65]]);
export const KNEE = (side, f, o, g = 0) => chain(f, { snd: 'kick', ...o }, g, [[['hip' + side, 'kn' + side], 1.15, 1], [['hip' + side, 'kn' + side], 0.55, 0.8], [['kn' + side, 'foot' + side], 0.4, 0.8]]);
export const ELBOW = (side, f, o, g = 0) => chain(f, { snd: 'punch', ...o }, g, [[['sh' + side, 'el' + side], 1.25, 1], [['sh' + side, 'el' + side], 0.6, 0.8], [['el' + side, 'fist' + side], 0.55, 0.8]]);

export function finishMoves(M) {
  for (const m of Object.values(M)) m.keys = m.keys.map(([f, o]) => [f, { ...(m.base || STAND), ...o }]);
  for (const [n, m] of Object.entries(M)) m.name = n;
}
export const liftOff = (vy, h) => { FT.grounded = false; FT.state = 'aerial'; FT.ff = false; FT.vel.set(fwdX() * h, vy, fwdZ() * h); };
export const airCopy = (M, n, extra = {}) => { M[n + 'Air'] = { ...M[n], air: true, ...extra }; };
