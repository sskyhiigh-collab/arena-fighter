const HUD = new URL('textures/hud/', location.href).href;
const FILE = { dmg: { '%': 'pct', H: 'hp' }, tim: { ':': 'colon' } };
export function glyphs(el, text, set) {
  if (el.dataset.g === text) return; el.dataset.g = text;
  el.classList.add('gl', 'gl-' + set);
  el.replaceChildren(...[...text].map(c => {
    const i = document.createElement('i'), f = FILE[set][c] || c;
    i.className = 'g-' + f; i.style.setProperty('--g', `url("${HUD}${set}-${f}.png")`); return i;
  }));
}
export function staminaTint(hp) {
  const f = 1 - Math.min(100, Math.max(0, hp)) / 100, c = (a, b) => Math.round(a + (b - a) * f);
  return `rgb(${c(255, 0x50)}, ${c(255, 0)}, ${c(255, 0)})`;
}
