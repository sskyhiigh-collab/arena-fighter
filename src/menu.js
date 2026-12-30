import * as THREE from 'three';
import { DEV } from './dev.js';
import { S } from './state.js';
import { camera, scene } from './core/renderer.js';
import { SND_OPTS, VOL, initAudio, menuMusic, narrate, setSndOpt, setVolume, sfx, SOUNDS_COMMON } from './core/audio.js';
import { FOV_MAX, FOV_MIN, MOUSE, VIEW, setFov, setMouseSens } from './core/input.js';
import { openControls } from './controls-menu.js';
import { achHooks, achList, achStamp, openAch, skinUnlocked } from './achievements.js';
import { renderSkins, saveSkin, savedSkin, setCharacter, skinHooks, skinsOf } from './fighter/registry.js';
import { SKIN_WEAPON_TEXT, WEAPON_TEXT } from './weapon-descriptions.js';
import { texUrl } from './core/util.js';
import { FT, setState } from './fighter/state.js';
import { CHARS } from './fighter/registry.js';
import { fighterSpawnAt, fighterTick } from './fighter/fighter.js';
import { LOCAL, withFighter } from './fighter/context.js';
import { STAGE_G } from './world/stage.js';
import { dRoot } from './fighter/dummy.js';
import { NET } from './net/net.js';
import { TEST_MAPS, mapWait } from './arena/map.js';

import { MAP_TEXT, MODE_TEXT, PAGE_TEXT, flavorImage, imageOnly } from './descriptions.js';
import { initMenu3d, menu3dFrame } from './menu3d.js';
import { fighterStats, previewWeapon, hideWeapon } from './arena/arena.js';
import { glyphs } from './hud-glyphs.js';
const $ = id => document.getElementById(id);
const overlay = $('overlay'), barEl = $('mmBar'), nameEl = $('mmName'), createBtn = $('createBtn');
function setBar(text) {
  const src = flavorImage(text), only = imageOnly(text);
  barEl.textContent = only ? '' : text; barEl.classList.toggle('img-only', only);
  if (src) { const img = document.createElement('img'); img.className = 'mm-bar-img'; img.src = src; img.alt = ''; barEl.appendChild(img); }
}

export const MODES = Object.fromEntries(Object.keys(MODE_TEXT).map(k => [k, { get text() { return MODE_TEXT[k]; }, maps: MAP_TEXT[k] }]));
const modeBtns = [...document.querySelectorAll('[data-gm]')], modesEl = $('mmModes'), mapsEl = $('mmMaps'), mapList = $('mapList'), tabEl = $('mmModeT');
export let gameMode = 'arena', gameMap = 'battlefield';
try { const m = localStorage.getItem('gameMode2'), p = localStorage.getItem('gameMap2');
  if (m === 'foundry' || m === 'mesa') { gameMode = 'arena'; gameMap = m; } else if (MODES[m]) { gameMode = m; gameMap = MODES[m].maps[p] ? p : Object.keys(MODES[m].maps)[0]; } } catch (e) {}
const mapFits = id => MODES[gameMode].maps[id] && (DEV || !TEST_MAPS.has(id)), firstMap = () => Object.keys(MODES[gameMode].maps).find(mapFits) || 'battlefield';
if (!mapFits(gameMap)) gameMap = firstMap();
function save() { try { localStorage.setItem('gameMode2', gameMode); localStorage.setItem('gameMap2', gameMap); } catch (e) {} }
const prevEl = $('mapPrev'), prevImg = $('mapPrevImg'), prevName = $('mapPrevName');
prevImg.addEventListener('error', () => { prevEl.hidden = true; });
function showPrev(id) {
  if (!id || gameMode !== 'arena') { prevEl.hidden = true; return; }
  prevImg.src = 'previews/maps/' + id + '.jpg'; prevName.textContent = MODES[gameMode].maps[id].name; prevEl.hidden = false;
}
export function stageGrid(el, maps, pick) {
  el.textContent = '';
  const rows = [[], []];
  for (const [id, M] of Object.entries(maps)) {
    if (!DEV && TEST_MAPS.has(id)) continue;
    const b = document.createElement('button'); b.type = 'button'; b.dataset.map = id; b.title = M.name; b.setAttribute('aria-label', M.name);
    const img = document.createElement('img'); img.src = 'previews/maps/' + id + '.jpg'; img.alt = ''; img.addEventListener('error', () => { img.remove(); b.textContent = M.name; });
    b.append(img); b.addEventListener('click', () => pick(id)); rows[TEST_MAPS.has(id) ? 1 : 0].push(b);
  }
  rows.forEach((r, i) => {
    if (!r.length) return;
    if (i) { const h = document.createElement('p'); h.className = 'mm-stage-head'; h.textContent = 'Test maps'; el.append(h); }
    const d = document.createElement('div'); d.className = 'mm-stage-row'; d.append(...r); el.append(d);
  });
  return [...rows[0], ...rows[1]];
}
let lobbyShown = null;
export function lobbyMapShow(id) {
  if (id === lobbyShown || !MODES.arena.maps[id]) return;
  lobbyShown = id; setBar(MODES.arena.maps[id].text); showPrev(id);
}
export function lobbyMapReset() { lobbyShown = null; }
initMenu3d($('mmBg'));
function fitMenu() { overlay.style.zoom = Math.min(1.75, Math.max(1, Math.min(innerWidth / 1280, innerHeight / 900))).toFixed(3); }
addEventListener('resize', fitMenu); fitMenu();
function pickMap(id) {
  gameMap = id;
  for (const b of mapList.querySelectorAll('[data-map]')) b.setAttribute('aria-pressed', String(b.dataset.map === id));
  setBar(MODES[gameMode].maps[id].text);
  showPrev(id);
  if (gameMode === 'arena') { const w = mapWait(id); if (w) w.catch(() => {}); }
  roomMode();
  save();
}
export let hordeDiff = 'endless';
const hordeDiffEl = $('hordeDiff');
function roomMode() {
  const h = gameMode === 'horde';
  NET.mode = h ? 'arena' : gameMode; NET.map = gameMode === 'arena' || h ? gameMap : NET.map || 'battlefield';
  if (h) NET.gm = 'horde'; else if (NET.gm === 'horde') NET.gm = 'ffa';
  NET.hdiff = hordeDiff;
}
for (const b of hordeDiffEl.querySelectorAll('[data-diff]')) b.addEventListener('click', () => { hordeDiff = b.dataset.diff; NET.hdiff = hordeDiff; for (const o of hordeDiffEl.children) o.setAttribute('aria-pressed', String(o === b)); });
const otherEl = $('mmOther'), otherBtn = $('otherBtn'), OTHER = new Set(['platform', '2d']);
if (OTHER.has(gameMode)) { gameMode = 'arena'; gameMap = 'battlefield'; }
function showOther(on) {
  modesEl.hidden = on; otherEl.hidden = !on; mapsEl.hidden = true; showPrev(null);
  tabEl.textContent = on ? 'Other' : 'Game mode';
  setBar(on ? PAGE_TEXT.other : MODES[gameMode].text);
}
otherBtn?.addEventListener('click', () => showOther(true));
$('otherBack').addEventListener('click', () => showOther(false));
function showMaps(on) {
  const sub = OTHER.has(gameMode);
  modesEl.hidden = on || sub; otherEl.hidden = on || !sub; mapsEl.hidden = !on;
  tabEl.textContent = on ? 'Map' : sub ? 'Other' : 'Game mode';
  otherBtn?.setAttribute('aria-pressed', String(sub));
  hordeDiffEl.hidden = !on || gameMode !== 'horde';
  $('soloBtn').hidden = !on || gameMode !== 'horde';
  $('bossTest').hidden = !DEV || !on || gameMode !== 'horde';
  if (!on) { setBar(MODES[gameMode].text); showPrev(null); return; }
  stageGrid(mapList, MODES[gameMode].maps, pickMap);
  pickMap(mapFits(gameMap) ? gameMap : firstMap());
}
function pickMode(m) {
  gameMode = m;
  for (const b of modeBtns) b.setAttribute('aria-pressed', String(b.dataset.gm === m));
  showMaps(true);
}
for (const b of modeBtns) b.addEventListener('click', () => pickMode(b.dataset.gm));
$('mapBack').addEventListener('click', () => showMaps(false));
for (const b of modeBtns) b.setAttribute('aria-pressed', String(b.dataset.gm === gameMode));
roomMode();
showMaps(false);

const VOL_ROWS = [['master', 'Master'], ['music', 'Music'], ['sfx', 'Sound effects']];
const volInputs = [];
for (const box of document.querySelectorAll('[data-vol]'))
  for (const [k, label] of VOL_ROWS) {
    const row = document.createElement('label'), name = document.createElement('span'), inp = document.createElement('input'), val = document.createElement('b');
    name.textContent = label; inp.type = 'range'; inp.min = 0; inp.max = 100; inp.step = 1; inp.value = Math.round(VOL[k] * 100); val.textContent = inp.value;
    inp.dataset.k = k; inp.addEventListener('input', () => { initAudio(); setVolume(k, inp.value / 100); for (const o of volInputs) if (o.dataset.k === k) { o.value = inp.value; o.nextSibling.textContent = inp.value; } });
    inp.addEventListener('keydown', e => e.stopPropagation());
    row.append(name, inp, val); box.append(row); volInputs.push(inp);
  }
const OPT_ROWS = [['hit', 'Hit sound'], ['kill', 'Kill sound'], ['hurt', 'Hurt sound'], ['subs', 'Voice subtitles']];
const optInputs = [];
for (const box of document.querySelectorAll('[data-vol]'))
  for (const [k, label] of OPT_ROWS) {
    const row = document.createElement('label'), name = document.createElement('span'), inp = document.createElement('input'), val = document.createElement('b');
    row.className = 'opt'; name.textContent = label; inp.type = 'checkbox'; inp.checked = SND_OPTS[k]; val.textContent = inp.checked ? 'On' : 'Off';
    inp.dataset.k = k; inp.addEventListener('change', () => { setSndOpt(k, inp.checked); for (const o of optInputs) if (o.dataset.k === k) { o.checked = inp.checked; o.nextSibling.textContent = inp.checked ? 'On' : 'Off'; } });
    inp.addEventListener('keydown', e => e.stopPropagation());
    row.append(name, inp, val); box.append(row); optInputs.push(inp);
  }
const sensOf = p => p <= 50 ? 0.25 + (p / 50) * 0.75 : 1 + ((p - 50) / 50) * 1.5;
const posOf = v => v <= 1 ? (v - 0.25) / 0.75 * 50 : 50 + (v - 1) / 1.5 * 50;
const sensInputs = [];
for (const box of document.querySelectorAll('[data-vol]')) {
  const row = document.createElement('label'), name = document.createElement('span'), inp = document.createElement('input'), val = document.createElement('b');
  name.textContent = 'Mouse sensitivity'; inp.type = 'range'; inp.min = 0; inp.max = 100; inp.step = 1; inp.value = Math.round(posOf(MOUSE.sens)); val.textContent = MOUSE.sens.toFixed(2) + 'x';
  inp.addEventListener('input', () => { setMouseSens(sensOf(+inp.value)); for (const o of sensInputs) { o.value = inp.value; o.nextSibling.textContent = MOUSE.sens.toFixed(2) + 'x'; } });
  inp.addEventListener('dblclick', () => { inp.value = 50; inp.dispatchEvent(new Event('input')); });
  inp.addEventListener('keydown', e => e.stopPropagation());
  row.append(name, inp, val); box.append(row); sensInputs.push(inp);
}
const fovInputs = [];
const fovShow = () => { for (const o of fovInputs) { const lock = !!S.horde && !!S.playing; o.value = VIEW.fov; o.disabled = lock; o.nextSibling.textContent = lock ? 'Locked' : VIEW.fov + '°'; } };
for (const box of document.querySelectorAll('[data-vol]')) {
  const row = document.createElement('label'), name = document.createElement('span'), inp = document.createElement('input'), val = document.createElement('b');
  name.textContent = 'Field of view (Arena)'; inp.type = 'range'; inp.min = FOV_MIN; inp.max = FOV_MAX; inp.step = 1; row.title = 'Arena Smash only: Primid Horde has its own camera';
  inp.addEventListener('input', () => { setFov(+inp.value); fovShow(); });
  inp.addEventListener('dblclick', () => { setFov(FOV_MIN); fovShow(); });
  inp.addEventListener('keydown', e => e.stopPropagation());
  row.append(name, inp, val); box.append(row); fovInputs.push(inp);
}
fovShow(); $('gmOpts').addEventListener('click', fovShow);
for (const box of document.querySelectorAll('[data-vol]')) {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'ctrl-open'; b.textContent = 'Controls…';
  b.addEventListener('click', () => openControls(true)); box.append(b);
  const a = document.createElement('button'); a.type = 'button'; a.className = 'ctrl-open'; a.textContent = 'Achievements…';
  a.addEventListener('click', () => openAch(true)); box.append(a);
}
achHooks.closed = () => renderSkins();
const optsEl = $('mmOpts'), optsBtn = $('optsBtn');
function showOpts(on) { modesEl.hidden = on; optsEl.hidden = !on; tabEl.textContent = on ? 'Options' : 'Game mode'; setBar(on ? PAGE_TEXT.options : MODES[gameMode].text); }
optsBtn.addEventListener('click', () => showOpts(true));
$('optsBack').addEventListener('click', () => showOpts(false));
addEventListener('keydown', e => {
  if (e.key !== 'Escape' || optsEl.hidden || overlay.hidden || document.querySelector('.ctrlm:not([hidden])')) return;
  e.preventDefault(); showOpts(false);
}, true);
$('gmOpts').addEventListener('click', () => { const v = $('gmVol'); v.hidden = !v.hidden; $('gmOpts').setAttribute('aria-expanded', String(!v.hidden)); });

const BACK = new Set(['leaveBtn', 'gmResume', 'gmLeave', 'mapBack', 'otherBack', 'optsBack']);
document.addEventListener('click', e => {
  const b = e.target.closest('#overlay button, #gameMenu button'); if (!b) return;
  initAudio(); sfx(BACK.has(b.id) || b.getAttribute('aria-disabled') === 'true' ? SOUNDS_COMMON.mBack : SOUNDS_COMMON.mClick, 0.55, 1, null, false);
}, true);
initAudio();
{ let back = false; try { back = sessionStorage.getItem('toMenu') === '1'; sessionStorage.removeItem('toMenu'); } catch (e) {}
  narrate(back ? 'choose your character' : 'melee', null, 20000); }
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => { if (menuOpen()) initAudio(); });

const look = { bg: null, fog: null };
let shown = false, acc = 0;
const STILL = { x: 0, z: 0, held: 0, press: 0, aim: -9999, lock: 0 };
export const menuOpen = () => !overlay.hidden && (!NET.on || NET.phase === 'lobby' || NET.phase === 'off');
function pose(id = S.charId) {
  withFighter(LOCAL, () => {
    FT.dead = false; FT.dying = 0; FT.inv = 0;
    fighterSpawnAt(0, 0, 0, -0.3);
    if (S.wpnPreview) { setState('idle'); previewWeapon(); } else { FT.wpn = 0; FT.upC = null; hideWeapon(); setState('victory'); FT.winN = 0; }
  });
}
const fbox = $('fbox'), fbHp = $('fbHp'), fbSpd = $('fbSpd'), fbGun = $('fbGun'), fbGunBtn = $('fbGunBtn'), fbBtns = [...document.querySelectorAll('#fbox [data-w]')];
function showWeapon(w) {
  S.wpnPreview = w === 1 && !!fighterStats().gun;
  for (const b of fbBtns) b.setAttribute('aria-pressed', String(+b.dataset.w === (S.wpnPreview ? 1 : 0)));
  spin.yaw = spinStart(); spin.wait = 0; fbox.classList.toggle('spin', S.wpnPreview);
  if (shown) pose();
}
for (const b of fbBtns) b.addEventListener('click', () => showWeapon(+b.dataset.w));
const spin = { yaw: -0.3, drag: null, wait: 0 };
const SPIN_START = { dk: -1.1 };
const MENU_WINS = { dk: [1, 2] };
const spinStart = (id = S.charId) => SPIN_START[id] ?? -0.3;
fbox.addEventListener('pointerdown', e => {
  if (!S.wpnPreview || e.button !== 0 || e.target.closest('button')) return;
  spin.drag = { x: e.clientX, yaw: spin.yaw, id: e.pointerId }; fbox.setPointerCapture(e.pointerId); fbox.classList.add('grab'); e.preventDefault();
});
fbox.addEventListener('pointermove', e => { if (spin.drag && e.pointerId === spin.drag.id) spin.yaw = spin.drag.yaw + (e.clientX - spin.drag.x) * 0.012; });
const endDrag = e => { if (spin.drag && e.pointerId === spin.drag.id) { spin.drag = null; spin.wait = 90; fbox.classList.remove('grab'); } };
fbox.addEventListener('pointerup', endDrag); fbox.addEventListener('pointercancel', endDrag);
let fbFor = '';
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
function frameBox() {
  const bar = $('mmBar').getBoundingClientRect(), fp = document.querySelector('.mm-fighter').getBoundingClientRect(), W = innerWidth, H = innerHeight;
  const side = document.querySelector('.mm-side').getBoundingClientRect(), prev = !$('mapPrev').hidden;
  const mode = document.querySelector('.mm-panel').getBoundingClientRect();
  let left = Math.max(mode.right + 40, fp.left - fp.width * 0.5, prev ? side.right + 30 : 0);
  if (!prev && fp.right - (side.right + 20) >= fp.width * 0.9) left = Math.max(left, side.right + 20);
  const room = left - 20 - side.left, beside = !prev && room >= 150;
  const k = bar.width / (barEl.offsetWidth || 1) || 1;
  const maxW = beside ? room / k + 'px' : '';
  if (barEl.style.maxWidth !== maxW) barEl.style.maxWidth = maxW;
  const bcs = getComputedStyle(barEl), barH = !beside ? barEl.getBoundingClientRect().height : k * (parseFloat(bcs.lineHeight) + parseFloat(bcs.paddingTop) + parseFloat(bcs.paddingBottom) + parseFloat(bcs.borderTopWidth) + parseFloat(bcs.borderBottomWidth));
  const top = Math.max(side.top, 0) + barH + 30, bottom = fp.top - 30, right = fp.right, h = bottom - top;
  if (h < 90) { fbox.style.display = 'none'; $('fbFig').hidden = true; camera.clearViewOffset(); camera.zoom = 1; camera.updateProjectionMatrix(); return; }
  Object.assign(fbox.style, { display: '', left: left + 'px', top: top + 'px', width: (right - left) + 'px', height: h + 'px', right: 'auto' });
  const wide = right - left >= 700 && h >= 340; fbox.classList.toggle('wide', wide);
  const fig = wide ? fbox.querySelector('.fb-figure').getBoundingClientRect() : null, fe = $('fbFig');
  fe.hidden = !fig; if (fig) Object.assign(fe.style, { left: fig.left + 'px', top: fig.top + 'px', width: fig.width + 'px', height: fig.height + 'px' });
  camera.clearViewOffset(); camera.zoom = 1; camera.aspect = W / H; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  _a.set(0, 0, 0).project(camera); _b.set(0, 2.4, 0).project(camera);
  camera.zoom = Math.min(3, ((fig ? fig.height : h) - 16) / ((_b.y - _a.y) / 2 * H)); camera.updateProjectionMatrix();
  _a.set(0, 0, 0).project(camera);
  const fx = (_a.x + 1) / 2 * W, fy = (1 - _a.y) / 2 * H;
  const cx = fig ? fig.left + fig.width / 2 : left + (right - left) * 0.42, cy = fig ? fig.bottom - 8 : bottom - 10;
  camera.setViewOffset(W, H, fx - cx, fy - cy, W, H); camera.aspect = W / H; camera.updateProjectionMatrix();
}
function fboxFrame() {
  const key = S.charId + ':' + S.skin + ':' + achStamp();
  if (fbFor === key) return; fbFor = key;
  const st = fighterStats(); glyphs(fbHp, st.hp + 'H', 'dmg'); fbHp.setAttribute('aria-label', st.hp + ' HP');
  fbSpd.textContent = st.speed.toFixed(1); fbGun.textContent = st.gun || 'None'; fbGunBtn.disabled = !st.gun;
  if (!st.gun && S.wpnPreview) showWeapon(0);
  const sk = skinsOf(S.charId)[S.skin] || {}, own = WEAPON_TEXT[S.charId] || {}, alt = sk.ach && SKIN_WEAPON_TEXT[S.charId + ':' + sk.code] || {};
  linkText($('fbMeleeTxt'), alt.melee ?? own.melee ?? ''); linkText($('fbGunTxt'), alt.secondary ?? own.secondary ?? '');
  achPanel();
}
function linkText(el, s) {
  el.textContent = ''; let i = 0;
  for (const m of s.matchAll(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g)) {
    el.append(s.slice(i, m.index));
    const a = document.createElement('a'); a.href = m[2]; a.target = '_blank'; a.rel = 'noopener'; a.textContent = m[1]; el.append(a);
    a.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); window.open(a.href, '_blank', 'noopener'); });
    i = m.index + m[0].length;
  }
  el.append(s.slice(i));
}
const achIx = () => skinsOf(S.charId).findIndex(s => s.ach);
function achPanel() {
  const L = achList(S.charId), list = $('fbAchList'); list.textContent = '';
  for (const a of L) {
    const li = document.createElement('li'); li.className = a.done ? 'done' : '';
    li.innerHTML = '<div><b></b><em></em></div><small></small><div class="fb-bar"><i></i></div>';
    li.querySelector('b').textContent = a.name; li.querySelector('em').textContent = a.n + '/' + a.goal; li.querySelector('small').textContent = a.text;
    li.querySelector('i').style.width = (100 * a.n / a.goal) + '%'; list.append(li);
  }
  const got = L.reduce((s, a) => s + a.n / a.goal, 0) / (L.length || 1);
  $('fbAchBar').style.width = (100 * got) + '%';
  const i = achIx(), s = skinsOf(S.charId)[i], b = $('fbSkin'), open = s && skinUnlocked(s);
  b.hidden = !s; if (!s) return;
  $('fbSkinImg').src = texUrl(s.icon); $('fbSkinName').textContent = s.name;
  b.classList.toggle('locked', !open); b.setAttribute('aria-pressed', String(S.skin === i));
  b.title = open ? 'Use ' + s.name : 'Locked: preview ' + s.name + ' (complete all three achievements to use it)';
}
$('fbAchBtn').addEventListener('click', () => {
  const open = fbox.classList.toggle('ach-open'); $('fbAchBtn').setAttribute('aria-expanded', String(open));
});
$('fbSkin').addEventListener('click', () => {
  const i = achIx(), s = skinsOf(S.charId)[i]; if (!s) return;
  if (S.skin === i) { const n = savedSkin(S.charId); setCharacter(S.charId, n === i ? 0 : n); }
  else if (skinUnlocked(s)) { saveSkin(S.charId, i); if (skinHooks.pick) skinHooks.pick(i); else setCharacter(S.charId, i); }
  else setCharacter(S.charId, i);
  pose();
});
function show() {
  if (shown) return; shown = true;
  look.bg = scene.background && scene.background.getHex(); look.fog = scene.fog && scene.fog.color.getHex();
  STAGE_G.visible = false; dRoot.visible = false;
  document.body.classList.add('menu');
  look.bgObj = scene.background; scene.background = null;
  if (scene.fog) scene.fog.color.setHex(0x040824);
  pose();
}
function hide() {
  if (!shown) return; shown = false;
  document.body.classList.remove('menu');
  camera.clearViewOffset(); camera.zoom = 1; camera.updateProjectionMatrix(); fbox.removeAttribute('style'); $('fbFig').hidden = true;
  if (!skinUnlocked(skinsOf(S.charId)[S.skin])) setCharacter(S.charId, savedSkin(S.charId));
  if (S.wpnPreview) { S.wpnPreview = false; fbox.classList.remove('spin', 'grab'); spin.drag = null; withFighter(LOCAL, () => { FT.wpn = 0; FT.upC = null; }); for (const b of fbBtns) b.setAttribute('aria-pressed', String(b.dataset.w === '0')); }
  if (look.bgObj && !scene.background) scene.background = look.bgObj;
  if (!S.arena) {
    STAGE_G.visible = true;
    if (look.bg != null) scene.background.setHex(look.bg);
    if (look.fog != null) scene.fog.color.setHex(look.fog);
  }
  menuMusic(false);
}
for (const b of document.querySelectorAll('[data-char]')) b.addEventListener('click', () => { const C = CHARS[b.dataset.char]; if (C && C.announce) narrate(C.announce); spin.yaw = spinStart(b.dataset.char); spin.wait = 0; if (shown) pose(b.dataset.char); });
export function menuFrame(dt) {
  const open = menuOpen();
  if (open && !shown) show(); else if (!open && shown) hide();
  menu3dFrame(dt, open); document.body.classList.toggle('mm3d', open && $('mmBg').style.display !== 'none');
  if (!open) return;
  fboxFrame();
  nameEl.textContent = (CHARS[S.charId] || {}).name || '';
  acc = Math.min(acc + dt, 0.1);
  while (acc >= 1 / 60) {
    acc -= 1 / 60;
    withFighter(LOCAL, () => {
      if (S.wpnPreview) previewWeapon();
      fighterTick(STILL);
      if (S.wpnPreview) { if (!spin.drag && !(spin.wait > 0 && spin.wait--)) spin.yaw += 0.008; FT.yaw = spin.yaw; }
      if (FT.f === 2) { const W = MENU_WINS[S.charId] || [1, 2, 3]; FT.winN = W[(Math.random() * W.length) | 0]; }
    });
  }
  const h = 2;
  camera.position.set(-0.95 * h, 0.62 * h, 2.7 * h);
  camera.lookAt(-0.95 * h, 0.5 * h, 0);
  frameBox();
  menuMusic(true);
}
