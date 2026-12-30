import * as THREE from 'three';
import { Bg } from './arena/melee-bg.js';
import { loadGlb } from './fighter/rig.js';

const Z = 20.5, PLATE = [-7.5, 7.6, -1.4, 1.3];
let R = null, sc = null, cam = null, bg = null, src = null, ready = false;
const lastHov = new WeakMap();
export const plates = new Map();

function seek(b, q, f) {
  q.t = f; for (const a of q.acts) { a.enabled = true; a.paused = false; a.time = f / 60; }
  for (const m of b.mixers) m.update(0);
  b.apply(q);
}
function range(b, q, [s, e, l]) {
  if (!q) return;
  if (q.t < s || q.t > e) seek(b, q, s);
  if (l === -0.1) { if (q.t > e) seek(b, q, e); }
  else if (q.t >= e) seek(b, q, l + (q.t - e));
}
const hideAll = (b, j, on) => { for (const c of b.under[j] || []) b.hidden[c] = on; b.showMeshes(); };

export function initMenu3d(canvas) {
  loadGlb('models/menu/melee-menu.glb', gltf => {
    const C = gltf.parser.json.nodes.at(-1).extras.camera;
    src = { parser: gltf.parser, animations: gltf.animations, node: gltf.scene.getObjectByName('g3_j0').clone(true) };
    sc = new THREE.Scene(); const M = { group: new THREE.Group() }; sc.add(M.group);
    sc.fog = new THREE.Fog(0x000019, 60, 250);
    bg = new Bg(M, { ...gltf, scene: gltf.scene }, { at: [0, 0, 0], k: 1, fog: true });
    bg.show(2, false); bg.show(3, false);
    for (const j of [43, 60, 77, 82, 83, 84, 85, 86]) { const o = bg.obj('g1_j' + j + '_d0'); if (o) o.parent.remove(o); }
    bg.back = bg.play(0, 0, 0, true, false);
    bg.p4 = bg.play(1, 0, 4, true, false); bg.p41 = bg.play(1, 0, 41, true, false); bg.p41.enter = true;
    cam = new THREE.PerspectiveCamera(C.fov, 1, C.near, C.far); cam.position.fromArray(C.eye); cam.lookAt(new THREE.Vector3(...C.interest));
    R = new THREE.WebGLRenderer({ canvas, antialias: true }); R.setClearColor(0x000019);
    ready = true;
  }, () => console.info('melee-menu.glb not loaded'));
}

function plateFor(btn, into = sc) {
  let p = plates.get(btn); if (p) return p;
  const root = new THREE.Group(); into.add(root);
  const b = new Bg({ group: root }, { parser: src.parser, animations: src.animations, scene: src.node.clone(true) }, { at: [0, 0, 0], k: 1, fog: true });
  hideAll(b, 'g3_j3', true); hideAll(b, 'g3_j9', true); hideAll(b, 'g3_j11', true);
  p = { bg: b, root, hov: false, q: { plate: b.play(3, 0, 2, true, false), ring: b.play(3, 0, 4, true, false), flash: b.play(3, 0, 9, true, false) } };
  seek(b, p.q.ring, 49); seek(b, p.q.flash, 10); hideAll(b, 'g3_j4', true);
  plates.set(btn, p); return p;
}
function hover(p, on) {
  if (p.hov === on) return; p.hov = on; const b = p.bg, q = p.q;
  if (on) {
    seek(b, q.plate, 50 + (q.plate.t - 0)); seek(b, q.ring, 50 + (q.ring.t - 0));
    seek(b, q.flash, 0); hideAll(b, 'g3_j9', false); hideAll(b, 'g3_j4', false);
  } else {
    seek(b, q.plate, q.plate.t - 50 + 0); seek(b, q.ring, 0); hideAll(b, 'g3_j4', true);
  }
}

function place(p, r, w, h) {
  const hh = (cam.position.z - Z) * Math.tan(cam.fov * Math.PI / 360), hw = hh * cam.aspect;
  const x0 = (r.left / w * 2 - 1) * hw, x1 = (r.right / w * 2 - 1) * hw, y0 = (1 - r.bottom / h * 2) * hh, y1 = (1 - r.top / h * 2) * hh;
  const sy = (y1 - y0) / (PLATE[3] - PLATE[2]), sx = Math.min(sy, (x1 - x0) / (PLATE[1] - PLATE[0]));
  p.root.scale.set(sx, sy, sx);
  p.root.position.set(x0 - PLATE[0] * sx, y0 - PLATE[2] * sy, Z);
}
function stretch(p, d) {
  if (Math.abs((p.long || 0) - d) < 0.01) return; p.long = d;
  const at = n => p.root.getObjectByName(n);
  if (!p.ends) {
    p.ends = [];
    const end = (n, pick, k) => at(n).traverse(o => { if (!o.isMesh) return; o.geometry = o.geometry.clone(); o.frustumCulled = false;
      const a = o.geometry.attributes.position; for (let i = 0; i < a.count; i++) if (pick(a.getX(i))) p.ends.push([a, i, a.getX(i), k]); });
    end('g3_j2_d0', x => x > 0, 1); end('g3_j8_d0', x => x < -6, -1 / 0.7);
    p.at4 = at('g3_j4').position.x; p.at9 = at('g3_j9').position.x;
  }
  for (const [a, i, x, k] of p.ends) { a.setX(i, x + d * k); a.needsUpdate = true; }
  at('g3_j4').position.x = p.at4 + d; at('g3_j9').position.x = p.at9 + d / 2;
}
function stepPlate(pl) {
  const b = pl.bg, q = pl.q; b.tick();
  range(b, q.plate, pl.hov ? [50, 99, 50] : [0, 49, 0]);
  range(b, q.ring, pl.hov ? [50, 250, 50] : [0, 49, -0.1]);
  if (q.flash.t >= 10 && !b.hidden['g3_j9']) hideAll(b, 'g3_j9', true);
  else if (q.flash.t > 10) seek(b, q.flash, 10);
}

let hudSc = null, hudAcc = 0; const hudEls = [...document.querySelectorAll('#inv > li, #abil > li')], scoreBar = document.getElementById('ascore'), SCORE = [{}, {}];
export function hudPlates(renderer, dt, on) {
  on = on && ready; document.body.classList.toggle('hud3d', on);
  if (!on) return;
  if (!hudSc) { hudSc = new THREE.Scene(); hudSc.fog = sc.fog; }
  const w = innerWidth, h = innerHeight; if (Math.abs(cam.aspect - w / h) > 1e-6) { cam.aspect = w / h; cam.updateProjectionMatrix(); }
  hudAcc = Math.min(hudAcc + dt, 0.1); const n = Math.floor(hudAcc * 60 + 1e-6); hudAcc -= n / 60;
  let any = false;
  for (const [key, el, score] of [...hudEls.map(e => [e, e]), ...SCORE.map((k, i) => [k, scoreBar.children[i], true])]) {
    const up = !!(el && el.offsetParent); if (!up && !plates.has(key)) continue;
    const p = plateFor(key, hudSc); p.root.visible = up; if (!up) continue; any = true;
    const c = el.classList, r = el.getBoundingClientRect(); place(p, r, w, h); hover(p, c.contains(score ? 'me' : 'on'));
    if (score) stretch(p, Math.max(0, r.width / r.height * (PLATE[3] - PLATE[2]) - (PLATE[1] - PLATE[0])));
    const fade = c.contains('off') && !c.contains('on') ? 0.4 : 1;
    if (p.fade !== fade) { p.fade = fade; p.root.traverse(o => { if (o.isMesh) { o.material.userData.fade = fade; o.material.transparent = true; } }); }
    for (let i = 0; i < n; i++) stepPlate(p);
  }
  if (!any) return;
  const auto = renderer.autoClear; renderer.autoClear = false; renderer.clearDepth(); renderer.render(hudSc, cam); renderer.autoClear = auto;
}

let acc = 0;
export function menu3dFrame(dt, open) {
  if (!ready) return;
  const cv = R.domElement;
  if (!open) { if (cv.style.display !== 'none') cv.style.display = 'none'; return; }
  if (cv.style.display === 'none') { cv.style.display = ''; }
  const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio || 1, 2);
  if (cv.width !== Math.floor(w * pr) || cv.height !== Math.floor(h * pr) || Math.abs(cam.aspect - w / h) > 1e-6) { R.setPixelRatio(pr); R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
  const btns = [...document.querySelectorAll('#overlay .mm-modes > button')].filter(b => b.offsetParent);
  for (const [b, p] of plates) if (p.root.parent === sc) p.root.visible = btns.includes(b);
  const groups = new Map();
  for (const b of btns) { const g = b.parentElement; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(b); }
  for (const list of groups.values()) {
    const now = list.find(b => b.matches(':hover') || b.matches(':focus-visible'));
    const g = list[0].parentElement; if (now) lastHov.set(g, now);
    const act = now || (list.includes(lastHov.get(g)) ? lastHov.get(g) : null) || list.find(b => b.getAttribute('aria-pressed') === 'true');
    for (const b of list) {
      const p = plateFor(b); place(p, b.getBoundingClientRect(), w, h);
      hover(p, b === act); b.classList.toggle('mm-hov', b === act);
    }
  }
  acc = Math.min(acc + dt, 0.1);
  while (acc >= 1 / 60) {
    acc -= 1 / 60;
    bg.tick();
    range(bg, bg.p4, [0, 799, 0]);
    const p = bg.p41; range(bg, p, p.enter ? [0, 99, -0.1] : [100, 199, 100]);
    if (p.enter && p.t >= 99) { p.enter = false; seek(bg, p, 100); }
    for (const pl of plates.values()) if (pl.root.visible && pl.root.parent === sc) stepPlate(pl);
  }
  R.render(sc, cam);
}
