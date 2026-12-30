import { S } from './state.js';
import { setMuted } from './core/audio.js';
import { netKill } from './net/online.js';

const LOCAL = /^(localhost|127\.\d+\.\d+\.\d+|\[::1\]|::1|.*\.localhost)$/.test(location.hostname) || location.protocol === 'file:';
const URL_ = new URL('status.json', location.href).href, EVERY = 60000;
const DEFAULT_MSG = 'This game is offline.';

async function check() {
  if (S.killed) return;
  let r;
  try { r = await fetch(URL_ + '?t=' + Date.now(), { cache: 'no-store' }); }
  catch (e) { return; }
  if (!r.ok) { kill(DEFAULT_MSG); return; }
  let st = null; try { st = await r.json(); } catch (e) {}
  if (!st || st.online === false) kill(st && st.message || DEFAULT_MSG);
}

function kill(msg) {
  if (S.killed) return;
  S.killed = true;
  try { netKill(msg); } catch (e) {}
  try { setMuted(true); } catch (e) {}
  for (const a of document.querySelectorAll('audio, video')) a.pause();
  if (document.pointerLockElement) document.exitPointerLock();
  const el = document.createElement('div');
  el.className = 'killed'; el.setAttribute('role', 'alertdialog'); el.setAttribute('aria-label', msg);
  const p = document.createElement('p'); p.textContent = msg; el.append(p);
  document.body.append(el);
  const block = e => { if (!el.contains(e.target) || e.type === 'keydown') { e.stopImmediatePropagation(); e.preventDefault(); } };
  for (const t of ['keydown', 'keyup', 'mousedown', 'mouseup', 'click', 'wheel', 'contextmenu', 'touchstart']) addEventListener(t, block, { capture: true, passive: false });
}

const ENABLED = false;
if (ENABLED && !LOCAL) {
  check();
  setInterval(check, EVERY);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
}
export const killswitchTest = msg => kill(msg || DEFAULT_MSG);
