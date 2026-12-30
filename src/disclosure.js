import { SOUNDS_COMMON, holdAudio, initAudio, sfx } from './core/audio.js';
// this is supposed to only show on first visit but it keeps occasionally repeating sometimes. investigate later
const KEY = 'aiDisclosureOk';
const ENABLED = true;
let seen = !ENABLED; try { seen = seen || localStorage.getItem(KEY) === '1'; } catch (e) {}
if (!seen) {
  holdAudio(true);
  const el = document.createElement('div');
  el.className = 'aidisc'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'aidiscText');
  el.innerHTML = `<div class="aidisc-panel">
      <p id="aidiscText" class="aidisc-text">The code for this game was written with the use of AI, notably Claude by Anthropic. Click Okay to confirm you have read this.
      <b>Thanks for playing!</b></p>
      <button type="button" class="aidisc-ok">Okay</button>
    </div>`;
  document.body.appendChild(el);
  const stop = e => e.stopPropagation();
  for (const t of ['keydown', 'keyup']) addEventListener(t, e => { if (el.isConnected) e.stopImmediatePropagation(); }, true);
  el.addEventListener('mousedown', stop); el.addEventListener('pointerdown', stop);
  const ok = el.querySelector('.aidisc-ok');
  ok.addEventListener('click', () => {
    try { localStorage.setItem(KEY, '1'); } catch (e) {}
    el.remove(); holdAudio(false); initAudio(); sfx(SOUNDS_COMMON.mClick, 0.55, 1, null, false);
  });
  ok.focus();
}
