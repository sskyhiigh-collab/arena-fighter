let quiet = false;
export function setQuiet(q) { quiet = q; }
let replayFx = false, muteFn = null; const shown = new Map();
export function setReplayFx(on, mute) { replayFx = on; if (mute) muteFn = mute; if (!on && !mute) shown.clear(); }
export function fxEvent(key, fn) {
  const fresh = !shown.has(key);
  if (fresh && (!quiet || replayFx)) { shown.set(key, 1); if (shown.size > 800) shown.delete(shown.keys().next().value); }
  if (!quiet || !replayFx || !fresh) return fn();
  quiet = false; muteFn(false);
  try { return fn(); } finally { quiet = true; muteFn(true); }
}
let fxOn = false, fxRec = null;
export function setFx(on, rec = null) { fxOn = on; fxRec = rec; }
export const fxIsOn = () => fxOn;
export function fxNote(key, ev) { if (!fxOn || quiet) return; fxMark(key); if (fxRec) { ev.k = key; fxRec.push(ev); } }
export function fxSend(key, ev) { if (fxOn && fxRec && !quiet) { ev.k = key; fxRec.push(ev); } }
export function fxMark(key) { shown.set(key, 1); if (shown.size > 800) shown.delete(shown.keys().next().value); }
export const fxSeen = key => shown.has(key);
export const isQuiet = () => quiet;
