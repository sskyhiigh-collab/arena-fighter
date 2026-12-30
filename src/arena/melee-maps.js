import * as THREE from 'three';
import { camera, scene } from '../core/renderer.js';
import { addMeshCollider, addPlatform, buildCollision, triTotal } from '../world/collision.js';
import { brighten, loadGlb } from '../fighter/rig.js';
import { loadBg, battlefieldBg, finalDestinationBg } from './melee-bg.js';
import { brawlBg } from './brawl-bg.js';
import { whispy, whispyFrame } from './whispy.js';
import { randall, randallFrame } from './randall.js';
import { ammoPack, packY, snapAmmo } from './ammo.js';
import { bakedLoad, bakedReady, placeBaked, placePlatform } from './baked-map.js';
import { BufferGeometryUtils } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { metal, metalEnv, pbrMaps, floorRing, flicker, lightPool, captureEnv, bakeLight } from './research-look.js';

const lam = (color, tex, tile = 4) => { const m = new THREE.MeshLambertMaterial({ color }); m.userData.tex = tex; m.userData.tile = tile; return m; };
const band = (tex, h, top, aspect = 1, color = 0xffffff) => { const m = lam(color, tex, 1); m.userData.rep = [1 / (h * aspect), -1 / h]; m.userData.off = [0, top / h]; return m; };
const glow = (color, tex, tile = 2) => { const m = new THREE.MeshBasicMaterial({ color }); m.userData.tex = tex; m.userData.tile = tile; return m; };
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _n = new THREE.Vector3(), _bv = new THREE.Vector3();
function worldUV(m, tile) {
  let g = m.geometry; if (g.index) { g = g.toNonIndexed(); m.geometry = g; }
  m.updateMatrix(); const S = 1 / tile, p = g.attributes.position, uv = new Float32Array(p.count * 2), w = [], l = [];
  const mats = [].concat(m.material), groups = g.groups.length ? g.groups : [{ start: 0, count: p.count, materialIndex: 0 }];
  g.computeBoundingBox(); const bb = g.boundingBox;
  for (const gr of groups) {
    const f = (mats[gr.materialIndex] || mats[0]).userData.uvf;
    for (let i = gr.start; i < gr.start + gr.count; i += 3) {
      for (let k = 0; k < 3; k++) { l[k] = new THREE.Vector3().fromBufferAttribute(p, i + k); w[k] = l[k].clone().applyMatrix4(m.matrix); }
      const q = f ? l : w;
      _n.crossVectors(_a.subVectors(q[1], q[0]), _b.subVectors(q[2], q[0]));
      const ax = Math.abs(_n.x), ay = Math.abs(_n.y), az = Math.abs(_n.z), face = ay >= ax && ay >= az ? 'y' : ax >= az ? 'x' : 'z';
      for (let k = 0; k < 3; k++) {
        const v = q[k], j = (i + k) * 2;
        if (f) { const t = f(v, face, bb); uv[j] = t[0]; uv[j + 1] = t[1]; }
        else if (face === 'y') { uv[j] = v.x * S; uv[j + 1] = v.z * S; } else if (face === 'x') { uv[j] = v.z * S; uv[j + 1] = v.y * S; } else { uv[j] = v.x * S; uv[j + 1] = v.y * S; }
      }
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
function loadTextures(M, file) {
  loadGlb('models/arena/' + file, g => {
    const maps = {}; g.scene.traverse(o => { if (o.isMesh && o.material.map) { const t = o.material.map; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; brighten(o.material); maps[o.name] = t; } });
    M.tex = Object.assign(M.tex || {}, maps);
    M.group.traverse(o => { if (!o.isMesh) return; for (const m of [].concat(o.material)) if (m.userData.tex && maps[m.userData.tex] && !m.map) {
      let t = maps[m.userData.tex];
      if (m.userData.rep) { t = t.clone(); t.repeat.set(...m.userData.rep); if (m.userData.off) t.offset.set(...m.userData.off); if (m.userData.mirror) t.wrapS = THREE.MirroredRepeatWrapping; t.needsUpdate = true; }
      if (m.userData.wrap) { t = t.clone(); t.wrapS = t.wrapT = m.userData.wrap === 'clamp' ? THREE.ClampToEdgeWrapping : THREE.MirroredRepeatWrapping; t.needsUpdate = true; }
      m.map = t; m.needsUpdate = true;
      if (m.userData.pbr) pbrMaps(m, t);
    } });
  }, () => console.info(file + ' not loaded'));
}

function batcher(M) {
  const B = new Map();
  return {
    box(x, y0, z, w, h, d, mat, ry = 0) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y0 + h / 2, z); m.rotation.y = ry;
      worldUV(m, mat.userData.tile || 4); m.updateMatrix(); m.geometry.applyMatrix4(m.matrix); m.geometry.clearGroups();
      if (!B.has(mat)) B.set(mat, []); B.get(mat).push(m.geometry);
    },
    done() {
      for (const [mat, gs] of B) { const m = new THREE.Mesh(BufferGeometryUtils.mergeBufferGeometries(gs), mat); m.castShadow = m.receiveShadow = !mat.isMeshBasicMaterial; M.group.add(m); }
      B.clear();
    },
  };
}
function add(M, m, col, tile) {
  worldUV(m, tile); m.castShadow = m.receiveShadow = true; m.userData.col = col; M.group.add(m);
  if (col) { M.group.updateMatrixWorld(true); addMeshCollider(m); }
  return m;
}
const tileOf = mat => { const l = [].concat(mat); return l[Math.min(2, l.length - 1)].userData.tile || 4; };
function box(M, x, y0, z, w, h, d, mat, col = true, ry = 0) {
  const mats = Array.isArray(mat) ? [mat[0], mat[0], mat[1], mat[0], mat[0], mat[0]] : mat;
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats); m.position.set(x, y0 + h / 2, z); m.rotation.y = ry;
  return add(M, m, col, tileOf(mat));
}
function cyl(M, x, y0, z, r, h, n, mat, col = true, r0 = r) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r0, h, n), Array.isArray(mat) ? [mat[0], mat[1], mat[2] || mat[0]] : mat);
  m.position.set(x, y0 + h / 2, z); m.rotation.y = Math.PI / n; return add(M, m, col, tileOf(mat));
}
function ramp(M, x0, z0, x1, z1, y0, h, w, mat) {
  const L = Math.hypot(x1 - x0, z1 - z0), hw = w / 2, e = 0.05;
  const A = [-hw, 0, -e], B = [hw, 0, -e], C = [hw, h, L + e], D = [-hw, h, L + e], E = [hw, 0, L + e], Fv = [-hw, 0, L + e];
  const tris = [A, C, B, A, D, C, B, C, E, A, Fv, D, Fv, E, C, Fv, C, D, A, B, E, A, E, Fv];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(), 3)); g.computeVertexNormals();
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(tris.length * 2), 2));
  const m = new THREE.Mesh(g, [].concat(mat)[0]);
  m.rotation.y = Math.atan2(x1 - x0, z1 - z0); m.position.set(x0, y0, z0);
  return add(M, m, true, tileOf(mat));
}
function soft(M, x, y, z, w, d, mat, th = 0.4) {
  box(M, x, y - th, z, w, th, d, mat, false);
  addPlatform(M.o.x + x, M.o.y + y, M.o.z + z, w / 2, d / 2, 0);
}
const plat = (M, x, y, z) => placePlatform(M, x, y, z, M.platform);
const trim = (M, x, y, z, w, d, mat) => box(M, x, y, z, w, 0.06, d, mat, false);
const padGeo = new THREE.CylinderGeometry(1.2, 1.35, 0.16, 20);
function pad(M, x, y, z, to, arc) {
  const c = M.padColor, mat = new THREE.MeshBasicMaterial({ color: c }), beamMat = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide });
  const m = new THREE.Mesh(padGeo, mat); m.position.set(x, y + 0.08, z); M.group.add(m);
  const b = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.2, 3, 20, 1, true), beamMat); b.position.set(x, y + 1.5, z); M.group.add(b);
  M.pads.push({ x: M.o.x + x, y: M.o.y + y, z: M.o.z + z, to: V(M, ...to), arc, beam: b });
}
const crossMat = new THREE.MeshBasicMaterial({ color: 0x5fdc7a });
function pack(M, x, y, z, heal = 50) {
  const m = new THREE.Group(); m.add(new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.22, 0.22), crossMat), new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.7, 0.22), crossMat));
  m.position.set(x, y + 0.9, z); M.group.add(m);
  M.packs.push({ x: M.o.x + x, y: M.o.y + y, z: M.o.z + z, heal, t: 0, m });
}
const ammo = (M, x, y, z) => ammoPack(M, M.group, x, y, z);
const V = (M, x, y, z) => new THREE.Vector3(M.o.x + x, M.o.y + y, M.o.z + z);
const spawn = (M, x, y, z, team) => { const p = V(M, x, y, z); M.spawns.push(p); if (team != null) M.teamSpawns[team].push(p); };
const hill = (M, x, y, z) => M.hills.push(V(M, x, y, z)), flag = (M, x, y, z) => M.bases.push(V(M, x, y, z));

const base = n => (n.match(/^g\d+_j\d+/) || [''])[0];
function pick(root, want, not = []) {
  const has = (list, b) => list.includes(b) || list.includes(b.split('_')[0]);
  const out = []; root.traverse(o => { if (!o.isMesh) return; const b = base(o.name) || base(o.parent.name); if (has(want, b) && !has(not, b)) out.push(o); });
  return out;
}
function part(M, src, s) {
  const ms = pick(src, s.n, s.not); if (!ms.length) { console.info(M.id + ': no meshes for', s.n); return; }
  const inner = new THREE.Group(), outer = new THREE.Group();
  ms.forEach((m, i) => {
    const c = m.clone(), mats = [].concat(m.material).map(x => {
      let y = s.bg || s.layers ? x.clone() : x; brighten(y); if (s.bg) y.fog = false;
      if (s.unlit) y = new THREE.MeshBasicMaterial({ map: y.map, color: y.color, vertexColors: y.vertexColors, transparent: y.transparent, opacity: y.opacity, alphaTest: y.alphaTest, side: y.side, depthWrite: y.depthWrite, fog: false });
      if (s.glow && y.map && y.emissive && (!s.glowSize || s.glowSize === y.map.image.width + 'x' + y.map.image.height)) { y.emissiveMap = glowMap(y.map, s.glow); y.emissive.set(0xffffff); y.emissiveIntensity = 1; }
      if (s.layers) { y.polygonOffset = true; y.polygonOffsetFactor = -i; y.polygonOffsetUnits = -4 * i; }
      return y;
    });
    c.material = mats.length === 1 ? mats[0] : mats; c.castShadow = !s.bg; c.receiveShadow = !s.bg; if (s.fix) s.fix(c); inner.add(c);
  });
  if (s.fill) fillGap(inner);
  const bx = new THREE.Box3().setFromObject(s.ref ? (() => { const r = new THREE.Group(); for (const m of pick(src, s.ref)) r.add(m.clone()); return r; })() : inner), ctr = bx.getCenter(new THREE.Vector3());
  if (!s.origin) inner.position.set(-ctr.x, s.keepY ? 0 : s.bottom ? -bx.min.y : -bx.max.y, -ctr.z);
  outer.add(inner); outer.scale.setScalar(s.k); outer.rotation.y = s.ry || 0; outer.position.set(...s.at); (s.to || M.group).add(outer);
  if (s.mirror === 'z') {
    const twin = outer.clone(true); twin.scale.z *= -1; M.group.add(twin);
    outer.updateMatrixWorld(true); const zc = new THREE.Vector3().setFromMatrixPosition(outer.matrixWorld).z;
    const clip = (g, n) => g.traverse(o => {
      if (!o.isMesh) return;
      const l = [].concat(o.material).map(m => { const c = m.clone(); c.clippingPlanes = [new THREE.Plane(new THREE.Vector3(0, 0, n), -n * zc)]; c.side = THREE.DoubleSide; return c; });
      o.material = l.length === 1 ? l[0] : l;
    });
    clip(outer, -1); clip(twin, 1);
  }
}
const glowMaps = new Map();
function glowMap(t, thr) {
  const key = t.uuid + thr; if (glowMaps.has(key)) return glowMaps.get(key);
  const im = t.image, c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
  const g = c.getContext('2d'); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, c.width, c.height), p = d.data;
  for (let i = 0; i < p.length; i += 4) if ((0.3 * p[i] + 0.59 * p[i + 1] + 0.11 * p[i + 2]) / 255 < thr) p[i] = p[i + 1] = p[i + 2] = 0;
  g.putImageData(d, 0, 0);
  const e = t.clone(); e.image = c; e.needsUpdate = true; glowMaps.set(key, e); return e;
}
function fillGap(G) {
  const box = new THREE.Box3().setFromObject(G), cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2;
  const ang = (x, z) => Math.atan2(x - cx, z - cz), all = [];
  for (const c of G.children) { const p = c.geometry.attributes.position; for (let i = 0; i < p.count; i++) all.push(ang(p.getX(i), p.getZ(i))); }
  all.sort((a, b) => a - b);
  let a0 = all[all.length - 1], w = all[0] + 2 * Math.PI - a0;
  for (let i = 1; i < all.length; i++) if (all[i] - all[i - 1] > w) { w = all[i] - all[i - 1]; a0 = all[i - 1]; }
  const inSide = a => { let d = a - (a0 - w); d -= Math.floor(d / (2 * Math.PI)) * 2 * Math.PI; return d <= w + 1e-3; };
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), w), v = new THREE.Vector3();
  for (const c of [...G.children]) {
    const g = c.geometry.index ? c.geometry.toNonIndexed() : c.geometry, p = g.attributes.position, keep = [];
    for (let t = 0; t < p.count / 3; t++) if (inSide(ang((p.getX(t * 3) + p.getX(t * 3 + 1) + p.getX(t * 3 + 2)) / 3, (p.getZ(t * 3) + p.getZ(t * 3 + 1) + p.getZ(t * 3 + 2)) / 3))) keep.push(t);
    if (!keep.length) continue;
    const out = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(g.attributes)) {
      const n = a.itemSize, arr = new Float32Array(keep.length * 3 * n);
      keep.forEach((t, j) => { for (let k = 0; k < 3; k++) for (let e = 0; e < n; e++) arr[(j * 3 + k) * n + e] = a.getComponent ? a.getComponent(t * 3 + k, e) : a.array[(t * 3 + k) * n + e]; });
      out.setAttribute(name, new THREE.BufferAttribute(arr, n));
    }
    const P = out.attributes.position, N = out.attributes.normal, mid = a0 + w / 2;
    for (let i = 0; i < P.count; i++) {
      v.set(P.getX(i) - cx, P.getY(i), P.getZ(i) - cz).applyQuaternion(q);
      let d = Math.atan2(v.x, v.z) - mid; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI;
      const r = Math.hypot(v.x, v.z), a = mid + d * 1.03; P.setXYZ(i, Math.sin(a) * r + cx, v.y, Math.cos(a) * r + cz);
      if (N) { v.fromBufferAttribute(N, i).applyQuaternion(q); N.setXYZ(i, v.x, v.y, v.z); }
    }
    const m = new THREE.Mesh(out, c.material); m.renderOrder = c.renderOrder; G.add(m);
  }
}
function loadParts(M, file, parts) {
  loadGlb('models/arena/' + file, g => { for (const s of parts) part(M, g.scene, s); }, () => console.info(file + ' not loaded'));
}

function frame(M, t) {
  for (const p of M.packs) { p.m.visible = p.t <= 0; p.m.rotation.y = t * (p.ammo ? 0.9 : 1.8); p.m.position.y = p.y - M.o.y + packY(p, t); }
  for (const p of M.pads) p.beam.material.opacity = 0.14 + 0.08 * Math.sin(t * 5);
  if (M.bgFrame) M.bgFrame(t);
  if (M.whispy) whispyFrame(M.whispy);
  if (M.skyFrame) M.skyFrame(t);
  if (M.randall) randallFrame(M.randall, t);
  if (M.tick) M.tick(t);
}
function meleeMap(id, name, o, def) {
  const M = { id, name, o: new THREE.Vector3(...o), group: new THREE.Group(), spawns: [], pads: [], packs: [], hills: [], bases: [], teamSpawns: [[], []],
    killY: def.killY, half: 60, look: def.look, padColor: def.padColor || 0x3fd8ff, music: def.music, built: false };
  M.frame = t => frame(M, t); M.platform = def.platform;
  M.load = () => !def.place || M.built || bakedReady(id, def.platform) ? null : bakedLoad(id, def.platform);
  M.build = () => {
    if (M.built) return M;
    M.built = true; M.group.visible = false; M.group.position.copy(M.o); scene.add(M.group);
    if (def.place) { placeBaked(M); def.place(M); } else def.build(M);
    buildCollision(); snapAmmo(M);
    for (const f of def.texFiles || (def.place ? [] : [def.stage, ...(def.moreTex || [])].map(f => 'melee-' + f + '-materials.glb'))) loadTextures(M, f);
    if (def.parts) {
      const by = new Map(); for (const s of def.parts) { const f = s.file || 'melee-' + def.stage + '.glb'; if (!by.has(f)) by.set(f, []); by.get(f).push(s); }
      for (const [f, l] of by) loadParts(M, f, l);
    }
    if (def.bg) loadBg(M, 'melee-' + def.stage + '-bg.glb', def.bg, bg => def.bg.make(bg, M));
    return M;
  };
  return M;
}

export const BATTLEFIELD = meleeMap('battlefield', 'Battlefield', [1400, 0, 0], {
  stage: 'battlefield', killY: -30,
  music: { main: 'sp_zako', alt: 'hyaku', chance: 12 },
  look: { bg: 0x241d4a, fog: 0x2c2556, near: 140, far: 700, camFar: 2600, sun: 0xffd2b0, sunI: 0.85, hemiSky: 0xb49cff, hemiGround: 0x40285a, hemiI: 0.75, fill: 0x7a5cff, fillI: 0.4 },
  bg: { k: 1.5, copies: [[0, 0, 0, 0], [0, 0, 0, Math.PI]], make: bg => battlefieldBg(bg) },
  platform: [7, 3.5],
  place(M) {
    for (const [x, y] of [[-7.5, 4.6], [7.5, 4.6], [0, 7.7]]) plat(M, x, y, 0);
    for (const s of [-1, 1]) {
      const x = s * 25;
      pad(M, s * 18, 0, s * 9, [0, 7.7, 0], 2);
      pack(M, x, 4.5, 0); flag(M, x, 0, 0); hill(M, x, 4.5, 0); ammo(M, s * 14, 0, -s * 8);
      for (const [px, pz] of [[s * 25, 0], [s * 28, s * 15], [s * 20, -s * 15], [s * 28, -s * 17]]) spawn(M, px, 0, pz);
    }
    pack(M, 0, 7.7, 0); hill(M, 0, 1.5, 0);
  },
});

export const FINAL_DESTINATION = meleeMap('fd', 'Final Destination', [1400, 0, -700], {
  stage: 'final-destination', killY: -30, padColor: 0xff5fd8,
  music: { main: 'sp_end', alt: 'hyaku2', chance: 12 },
  look: { bg: 0x07040f, fog: 0x0b0718, near: 160, far: 900, camFar: 8000, sun: 0xf0e8ff, sunI: 1.0, hemiSky: 0xc8b8ff, hemiGround: 0x201830, hemiI: 0.8 },
  bg: { k: 0.3, copies: [[0, 0, 0, 0], [0, 0, 0, Math.PI]], make: bg => finalDestinationBg(bg, 0x07040f) },
  place(M) {
    for (const s of [-1, 1]) { spawn(M, s * 17, 2.5, 0); spawn(M, 0, 0, s * 17); pack(M, s * 17, 2.5, 0); ammo(M, s * 6, 0, -s * 12); }
    hill(M, 0, 0, 0);
  },
});

export const YOSHIS_STORY = meleeMap('yoshi', "Yoshi's Story", [1400, 0, 700], {
  stage: 'yoshis-story', killY: -30, padColor: 0xff8fb0,
  music: { main: 'ystory' },
  look: { bg: 0x7fb8dc, fog: 0x9cc8e4, near: 150, far: 700, camFar: 1600, sun: 0xfff0c0, sunI: 0.9, hemiSky: 0xbfe4ff, hemiGround: 0x7aa050, hemiI: 0.72, fill: 0xffa0c8, fillI: 0.25 },
  platform: [6, 3],
  place(M) {
    for (const [x, y] of [[-8.5, 4.4], [8.5, 4.4], [0, 6.6]]) plat(M, x, y, 0);
    for (const s of [-1, 1]) spawn(M, s * 14, 0, 0);
    pack(M, 0, 6.6, 0); hill(M, 0, 1.5, 0); for (const s of [-1, 1]) ammo(M, s * 8.5, 4.4, 0);
    randall(M, 20.5, 17.5);
  },
});

const lamRep = (color, tex, rep) => { const m = lam(color, tex); m.userData.rep = rep; return m; };
const rng = seed => { let x = Math.floor(seed * 2147483646) + 1; return () => (x = x * 16807 % 2147483647) / 2147483647; };
const SKY_VS = `varying vec3 vDir; void main() { vDir = normalize(position); vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w * 0.99999; }`;
const SKY_FS = `
varying vec3 vDir; uniform float uT;
float h(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * n3(p); p = p * 2.03 + 1.7; a *= 0.5; } return s; }
void main() {
  vec3 d = normalize(vDir); float y = d.y;
  vec3 top = vec3(0.14, 0.52, 1.0), mid = vec3(0.36, 0.70, 1.0), hor = vec3(0.80, 0.92, 1.0);
  vec3 col = mix(hor, mix(mid, top, smoothstep(0.25, 0.9, y)), smoothstep(0.0, 0.3, y));
  vec3 q = d * 3.2 + vec3(uT * 0.004, 0.0, uT * 0.002);
  float c = fbm(q * vec3(1.0, 2.2, 1.0));
  float band = mix(0.62, 0.5, exp(-abs(y) * 6.0));
  float a = smoothstep(band, band + 0.16, c) * smoothstep(-0.02, 0.06, y + 0.04);
  vec3 cc = mix(vec3(0.90, 0.88, 1.0), vec3(1.0), smoothstep(band, band + 0.3, fbm(q * vec3(1.0, 2.2, 1.0) + vec3(0.0, 0.05, 0.0))));
  col = mix(col, cc, a * 0.95);
  float lo = smoothstep(0.02, -0.08, y), s = fbm(d * 6.0 + vec3(uT * 0.003, 0.0, 0.0));
  col = mix(col, mix(vec3(0.86, 0.88, 1.0), vec3(1.0, 1.0, 1.0), smoothstep(0.35, 0.7, s)), lo);
  gl_FragColor = vec4(col, 1.0);
}`;
const DL_TREE = ['g5_j3', 'g5_j4', 'g5_j5', 'g5_j7', 'g5_j8', 'g5_j9', 'g5_j10', 'g5_j11', 'g5_j13', 'g5_j14', 'g5_j15', 'g5_j16', 'g5_j17', 'g5_j18', 'g5_j19'];
const dlTree = (x, y, z, k, ry, extra = {}) => ({ n: DL_TREE, k, at: [x, y, z], bottom: true, ry, ...extra });
function starGeo(r0, r1, h, spin) {
  const pts = []; for (let i = 0; i < 10; i++) { const a = spin + i / 10 * Math.PI * 2, r = i % 2 ? r1 : r0; pts.push([Math.sin(a) * r, Math.cos(a) * r]); }
  const P = [], G = [[], [], []], tri = (g, ...v) => { for (const p of v) P.push(...p); G[g].push(P.length / 3 - 3); };
  const low = [0, -h * 3.2, 0];
  for (let i = 0; i < 10; i++) {
    const [x0, z0] = pts[i], [x1, z1] = pts[(i + 1) % 10];
    tri(0, [0, 0, 0], [x0, 0, z0], [x1, 0, z1]);
    tri(1, [x0, 0, z0], [x0, -h, z0], [x1, -h, z1]); tri(1, [x0, 0, z0], [x1, -h, z1], [x1, 0, z1]);
    tri(2, [x0 * 0.9, -h, z0 * 0.9], low, [x1 * 0.9, -h, z1 * 0.9]);
    tri(2, [x0, -h, z0], [x0 * 0.9, -h, z0 * 0.9], [x1 * 0.9, -h, z1 * 0.9]); tri(2, [x0, -h, z0], [x1 * 0.9, -h, z1 * 0.9], [x1, -h, z1]);
  }
  const g = new THREE.BufferGeometry(), out = []; let at = 0;
  G.forEach((l, gi) => { for (const t of l) out.push(...P.slice(t * 3, t * 3 + 9)); g.addGroup(at, l.length * 3, gi); at += l.length * 3; });
  g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); g.computeVertexNormals();
  return g;
}
const HAZE = new THREE.Color(0x9cc8ff);
function haze(m, f) { m.color.lerp(HAZE, f * 0.6); if (m.emissive) m.emissive.copy(HAZE).multiplyScalar(f * 0.75); return m; }
function kirbySky(M) {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 48, 24), new THREE.ShaderMaterial({
    vertexShader: SKY_VS, fragmentShader: SKY_FS, uniforms: { uT: { value: 0 } }, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false }));
  sky.renderOrder = -10; sky.frustumCulled = false; M.group.add(sky);
  const nofog = m => { m.fog = false; return m; };
  const mats = [nofog(lam(0xbcd8b4, 'StgKirbywgrassfloor1')), nofog(lamRep(0xffffff, 'GrdOldpupupuWwall3', [1, -1])), nofog(lam(0xffffff, 'GrdOldpupupuWwall2n'))], isl = [], trees = [];
  const r = rng(0.29);
  const N = 24, W = water(M); let lakes = 0;
  for (let i = 0; i < N; i++) {
    const huge = i % 4 === 1, a = (i + 0.2 + r() * 0.6) / N * Math.PI * 2, u = (0.37 + i * 0.618034) % 1;
    const d = huge ? 1000 + u * 1150 : 350 + u * 1500, k = huge ? 90 + r() * 140 : 15 + r() * 75;
    const h = k * 0.3, hz = Math.min(0.85, 0.25 + (d - 350) / 2200), spin = r() * 6.28;
    const m = new THREE.Mesh(starGeo(k, k * 0.5, h, spin), mats.map(x => haze(x.clone(), hz)));
    worldUV(m, h);
    let y = -250 + r() * 600; if (y > 0) y *= 0.25;
    m.position.set(Math.sin(a) * d, y, Math.cos(a) * d);
    m.rotation.set(0, Math.atan2(m.position.x, m.position.z), 0); m.rotateX((y > 0 ? -0.25 : -0.08) - r() * 0.15);
    M.group.add(m);
    const lake = lakes < 6 && y > -170 && r() < 0.45; if (lake) lakes++;
    const o = { m, hz, y, ph: r() * 6.28, sp: 0.35 + r() * 0.3, amp: 3 + d * 0.012, rx: m.rotation.x, rz: m.rotation.z, sw: 0.012 + r() * 0.012 };
    if (lake) o.fall = W.lake(m, k, spin, hz);
    if (r() < (huge ? 0.9 : 0.5)) for (let j = (huge ? 2 : 1) + (r() * (huge ? 3 : 2) | 0); j > 0; j--)
      trees.push(dlTree((r() - 0.5) * k * 0.7, 0, lake ? k * (0.15 + r() * 0.3) : (r() - 0.5) * k * 0.5, k / 300 * (0.7 + r() * 0.5), Math.PI, { to: m, bg: true }));
    isl.push(o);
  }
  loadGlb('models/arena/melee-dreamland.glb', g => {
    for (const s of trees) part(M, g.scene, s);
    for (const o of isl) o.m.traverse(c => { if (c !== o.m && c.isMesh && !c.userData.water) [].concat(c.material).forEach(x => haze(x, o.hz)); });
  }, () => {});
  const _c = new THREE.Vector3();
  return t => {
    sky.position.copy(camera.getWorldPosition(_c)).sub(M.o); sky.material.uniforms.uT.value = t;
    for (const o of isl) {
      const b = Math.sin(t * o.sp + o.ph) * o.amp; o.m.position.y = o.y + b; if (o.fall) o.fall.position.y = o.fall.userData.y + b;
      if (!o.fall) { o.m.rotation.x = o.rx + Math.sin(t * o.sp * 0.7 + o.ph * 2) * o.sw; o.m.rotation.z = o.rz + Math.cos(t * o.sp * 0.6 + o.ph) * o.sw; }
    }
    W.frame(t);
  };
}
function water(M) {
  const BLUE = new THREE.Color(0x4f9cf0), CLOUD = new THREE.Color(0xf2f4ff), TILE = 8;
  const ripple = (rep, col) => { const m = new THREE.MeshBasicMaterial({ color: col, alphaTest: 0.5, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }); m.userData.tex = 'GrdOldpupupuWpond2'; m.userData.rep = rep; return m; };
  const lakeRip = ripple([1, 1], 0xd8f4ff), fallRip = ripple([1, 1], 0xffffff); fallRip.vertexColors = true; fallRip.side = THREE.DoubleSide;
  const two = (g, base, rip) => { const G = new THREE.Group(), a = new THREE.Mesh(g, base), b = new THREE.Mesh(g, rip); a.userData.water = b.userData.water = true; G.add(a, b); return G; };
  const scaleUV = (g, su, sv) => { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv); return g; };
  return {
    lake(m, k, spin, hz) {
      const surf = new THREE.MeshBasicMaterial({ color: BLUE.clone().lerp(HAZE, hz * 0.6), fog: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
      let best = 0, bd = 9; for (let i = 0; i < 5; i++) { const ang = spin + i / 5 * Math.PI * 2, dd = Math.abs(Math.atan2(Math.sin(ang - Math.PI), Math.cos(ang - Math.PI))); if (dd < bd) { bd = dd; best = ang; } }
      const dx = Math.sin(best), dz = Math.cos(best), lr = k * 0.26, lc = k * 0.3, y = 0.05;
      const disc = two(scaleUV(new THREE.CircleGeometry(lr, 20), lr * 2 / TILE, lr * 2 / TILE), surf, lakeRip);
      disc.rotation.x = -Math.PI / 2; disc.position.set(dx * lc, y, dz * lc); m.add(disc);
      const len = k - lc, w = k * 0.07;
      const riv = two(scaleUV(new THREE.PlaneGeometry(w, len), w / TILE, len / TILE), surf, lakeRip);
      riv.rotation.y = best; riv.children.forEach(c => c.rotation.x = -Math.PI / 2);
      riv.position.set(dx * (lc + len / 2), y, dz * (lc + len / 2)); m.add(riv);
      const top = new THREE.Vector3(dx * k * 1.005, y, dz * k * 1.005).applyQuaternion(m.quaternion).add(m.position);
      const dist = Math.hypot(top.x, top.z), bottom = -0.8 * dist - 400, H = top.y - bottom;
      const g = scaleUV(new THREE.PlaneGeometry(w, H, 1, 4), w / TILE, H / TILE), P = g.attributes.position, C = new Float32Array(P.count * 3), c = new THREE.Color();
      for (let i = 0; i < P.count; i++) { const f = Math.min(0.55, Math.max(0, (0.2 - (P.getY(i) / H)) * 0.8)); c.copy(surf.color).lerp(CLOUD, f); C.set([c.r, c.g, c.b], i * 3); }
      g.setAttribute('color', new THREE.BufferAttribute(C, 3));
      const fsurf = surf.clone(); fsurf.color.set(0xffffff); fsurf.vertexColors = true; fsurf.side = THREE.DoubleSide;
      const fall = two(g, fsurf, fallRip); fall.position.set(top.x, top.y - H / 2, top.z); fall.rotation.y = Math.atan2(top.x, top.z);
      fall.userData.y = fall.position.y;
      M.group.add(fall); return fall;
    },
    frame(t) {
      if (lakeRip.map) lakeRip.map.offset.set(t * 0.02, t * 0.013);
      if (fallRip.map) fallRip.map.offset.y = t * 1.2;
    },
  };
}
function floaters(M) {
  const F = [];
  for (const [file, R, h, k, sp, a0] of [['melee-dedede.glb', 380, 70, 0.7, 0.035, 0.5], ['melee-metaknight.glb', 330, 95, 0.8, -0.05, 3.4]]) {
    loadGlb('models/arena/' + file, g => {
      const o = g.scene; o.scale.setScalar(k);
      o.traverse(c => { if (c.isMesh) { c.frustumCulled = false; for (const m of [].concat(c.material)) brighten(m); } });
      const mixer = new THREE.AnimationMixer(o), clip = g.animations.find(a => a.name === 'flap') || g.animations[0];
      if (clip) mixer.clipAction(clip).play();
      M.group.add(o); F.push({ o, mixer, R, h, sp, a0, ph: a0 * 2 });
    }, () => console.info(file + ' not loaded'));
  }
  let last = 0;
  return t => {
    const dt = Math.min(0.1, Math.max(0, t - last)); last = t;
    for (const f of F) {
      const a = f.a0 + t * f.sp;
      f.o.position.set(Math.sin(a) * f.R, f.h + Math.sin(t * 0.9 + f.ph) * 6, Math.cos(a) * f.R);
      f.o.rotation.y = a + (f.sp > 0 ? Math.PI / 2 : -Math.PI / 2);
      f.mixer.update(dt);
    }
  };
}
export const DREAMLAND = meleeMap('dreamland', 'Dreamland 64', [-1100, 0, -1300], {
  stage: 'dreamland', killY: -30, padColor: 0xffe25f, texFiles: ['melee-dreamland-materials.glb'],
  music: { main: 'old_kb' },
  look: { bg: 0x4aa8ff, fog: 0xbfe0ff, near: 220, far: 1100, camFar: 3200, sun: 0xffe8b8, sunI: 0.95, hemiSky: 0xa8d4ff, hemiGround: 0x6fa050, hemiI: 0.72, fill: 0x8cc0ff, fillI: 0.3 },
  platform: [6, 3],
  place(M) {
    whispy(M, -45 * 0.12, 1.5, 0, 0.12);
    plat(M, -9, 4.4, 0); plat(M, 9, 4.4, 0);
    for (const s of [-1, 1]) {
      const z = s * 70;
      ammo(M, -12, 0, s * 38); ammo(M, 12, 0, s * 38);
      pad(M, s * 17, 0, 0, [s * 42, 0, 0], 4); pad(M, s * 42, 0, 5, [s * 12, 0, 4], 4);
      ammo(M, s * 48, 0, -s * 5);
      plat(M, -12, 3.4, z - s * 10); plat(M, 12, 3.4, z - s * 10);
      pack(M, -12, 3.4, z - s * 10); pack(M, 12, 3.4, z - s * 10); pack(M, s * 45, 2.5, 0);
      flag(M, 0, 0, z); hill(M, s * 45, 2.5, 0); ammo(M, 0, 4.5, z);
      for (let i = 0; i < 8; i++) spawn(M, -17.5 + i * 5, 0, z + s * (i % 2 ? 12 : 9), s < 0 ? 0 : 1);
    }
    pack(M, 9, 4.4, 0); hill(M, -9, 4.4, 0); ammo(M, -9, 4.4, 0);
    const sky = kirbySky(M), fl = floaters(M);
    M.skyFrame = t => { sky(t); fl(t); };
  },
});

export const POKEMON_STADIUM = meleeMap('stadium', 'Pokémon Stadium', [600, 0, 1700], {
  stage: 'pokemon-stadium', killY: -25, padColor: 0xff6a4a,
  music: { main: 'pstadium', alt: 'pokesta', chance: 12 },
  look: { bg: 0x000000, fog: 0x000000, near: 900, far: 4000, camFar: 7000, sun: 0xe0ecff, sunI: 0.8, hemiSky: 0x6f88d8, hemiGround: 0x2a3550, hemiI: 0.65, fill: 0xff7a50, fillI: 0.35,
    bloom: { strength: 0.55, radius: 0.35, threshold: 0.85 } },
  platform: [8, 3],
  place(M) {
    plat(M, -6.5, 5.4, 0); plat(M, 6.5, 5.4, 0);
    for (const s of [-1, 1]) {
      const x = s * 44;
      pad(M, s * 22, 0, -5, [s * 9, 2, -3], 2); pad(M, s * 22, 0, 5, [s * 9, 2, 3], 2);
      pack(M, 0, 4, s * 29.5); pack(M, x, 4.5, 0);
      flag(M, x, 0, 0); hill(M, 0, 4, s * 29.5); ammo(M, s * 30, 0, s * 10); ammo(M, s * 30, 0, -s * 10);
      ammo(M, -s * 10, 0, s * 20); ammo(M, s * 52, 0, -s * 24);
      for (const sx of [40, 47]) for (const sz of [-15, -11.5, 11.5, 15]) spawn(M, s * sx, 0, sz, s < 0 ? 0 : 1);
    }
    pack(M, 0, 2, 0); hill(M, 0, 2, 0);
  },
});

const HW = 9;
function wallRun(M, axis, at, a0, a1, holes, mat, th = 0.8) {
  const hs = [...holes].sort((p, q) => p.c - q.c); let a = a0;
  const seg = (s0, s1, y0, h) => { if (s1 - s0 < 0.01) return; const c = (s0 + s1) / 2, L = s1 - s0;
    if (axis === 'x') box(M, c, y0, at, L, h, th, mat); else box(M, at, y0, c, th, h, L, mat); };
  for (const o of hs) { seg(a, o.c - o.w / 2, 0, HW); seg(o.c - o.w / 2, o.c + o.w / 2, o.h, HW - o.h); a = o.c + o.w / 2; }
  seg(a, a1, 0, HW);
}
export const SUBSPACE_FORTRESS = meleeMap('fortress', 'Primid Test Map 1', [2600, 0, -1400], {
  stage: 'battlefield', moreTex: ['final-destination', 'yoshis-story', 'pokemon-stadium'], killY: -30, padColor: 0xb060ff,
  music: { main: 'sp_zako' },
  look: { bg: 0x120820, fog: 0x1c0e30, near: 40, far: 220, camFar: 600, sun: 0xd8c0ff, sunI: 0.7, hemiSky: 0x9a7cff, hemiGround: 0x2a1040, hemiI: 0.7, fill: 0x8040ff, fillI: 0.35 },
  build(M) {
    const T = {
      bfFloor: lam(0x6a6478, 'GrdBattleWall5', 4), bfWall: lam(0x8a84a0, 'GrdBattleWall4', 4.5), bfBand: lam(0xb4acc8, 'GrdBattleWall0', 2),
      fdFloor: lam(0x3c3c46, 'GrdLastTile2', 1.4), fdWall: lam(0x4a4a5a, 'GrdLastWall1', 2), fdEdge: glow(0xff3fd2, 'GrdLastLine2', 1.5),
      ysFloor: lam(0xffffff, 'GrdStoryPE', 3), ysWall: lam(0xffffff, 'GrdStoryPA', 3), ysRim: lam(0xffffff, 'GrdStoryPC', 2),
      psFloor: lam(0xc8ccd4, 'GrdPStadiumFloorB', 3), psWall: lam(0xe8eaf0, 'GrdPStadiumWallC', 4), psSteel: lam(0xd8dce4, 'GrdPStadiumSteelB', 4),
      yard: lam(0x3a2a50, 'GrdBattleWall5', 3), yardWall: lam(0x2a2040, 'GrdBattleWall4', 3), bug: glow(0x9040ff),
    };
    M.world = true; M.runes = []; M.weapons = []; M.vehicles = [];
    const H = M.horde = { zones: { hub: 'Battlefield Ruins', west: 'Final Destination Hall', east: "Yoshi's Story Workshop", north: 'Pokémon Stadium Concourse' },
      doors: [], barriers: [], wallbuys: [], boxSpots: [], spawners: [], start: [] };
    const ZR = (zone, x, z, w, d) => ({ zone, x0: M.o.x + x - w / 2, x1: M.o.x + x + w / 2, z0: M.o.z + z - d / 2, z1: M.o.z + z + d / 2 });
    H.rooms = [ZR('hub', 0, 0, 18, 18), ZR('west', -22, 0, 18, 18), ZR('east', 22, 0, 18, 18), ZR('north', 0, 22, 62, 14)];
    const WIN = { w: 2.2, h: 2.6 }, DOOR = { w: 4, h: 4 };
    box(M, 0, -0.5, 0, 18, 0.5, 18, T.bfFloor); box(M, -22, -0.5, 0, 18, 0.5, 18, T.fdFloor); box(M, 22, -0.5, 0, 18, 0.5, 18, T.ysFloor);
    box(M, 0, -0.5, 22, 62, 0.5, 14, T.psFloor);
    box(M, -11, -0.5, 0, 4, 0.5, 4, T.bfFloor); box(M, 11, -0.5, 0, 4, 0.5, 4, T.bfFloor);
    box(M, -22, -0.5, 12, 4, 0.5, 6, T.fdFloor); box(M, 22, -0.5, 12, 4, 0.5, 6, T.ysFloor);
    const barrier = (zone, x, z, nx, nz) => {
      const ox = x - nx * 3.3, oz = z - nz * 3.3;
      box(M, ox, -0.5, oz, nx ? 5.2 : 6, 0.5, nz ? 5.2 : 6, T.yard);
      box(M, x - nx * 0.6, -0.5, z - nz * 0.6, nx ? 2.8 : WIN.w + 0.4, 0.5, nz ? 2.8 : WIN.w + 0.4, T.yard);
      if (nx) { box(M, x - nx * 5.9, 0, z, 0.8, HW, 6, T.yardWall); box(M, ox, 0, z - 3.4, 5.2, HW, 0.8, T.yardWall); box(M, ox, 0, z + 3.4, 5.2, HW, 0.8, T.yardWall); }
      else { box(M, x, 0, z - nz * 5.9, 6, HW, 0.8, T.yardWall); box(M, x - 3.4, 0, oz, 0.8, HW, 5.2, T.yardWall); box(M, x + 3.4, 0, oz, 0.8, HW, 5.2, T.yardWall); }
      box(M, ox, 0.01, oz, 2.4, 0.04, 2.4, T.bug, false);
      H.barriers.push({ zone, c: V(M, x, 0, z), n: [nx, nz], w: WIN.w, h: WIN.h, spawn: V(M, ox - nx * 0.8, 0, oz - nz * 0.8), out: V(M, x - nx * 0.55, 0, z - nz * 0.55), in: V(M, x + nx * 1.1, 0, z + nz * 1.1) });
      return { c: nx ? z : x, ...WIN };
    };
    const spawner = (zone, x, z) => { box(M, x, 0.01, z, 1.8, 0.04, 1.8, T.bug, false); H.spawners.push({ zone, at: V(M, x, 0, z) }); };
    const door = (id, zones, cost, x, z, axis) => { H.doors.push({ id, zones, cost, c: V(M, x, 0, z), axis, w: DOOR.w, h: DOOR.h }); return { c: axis === 'x' ? x : z, ...DOOR }; };
    wallRun(M, 'x', -9, -9.4, 9.4, [barrier('hub', -4.5, -9.4, 0, 1), barrier('hub', 4.5, -9.4, 0, 1)], T.bfWall);
    wallRun(M, 'x', 9, -9.4, 9.4, [barrier('hub', 0, 9.4, 0, -1)], T.bfWall);
    wallRun(M, 'z', -9, -9, 9, [door('hubWest', ['hub', 'west'], 750, -9, 0, 'z')], T.bfWall);
    wallRun(M, 'z', 9, -9, 9, [door('hubEast', ['hub', 'east'], 750, 9, 0, 'z')], T.bfWall);
    for (const s of [-1, 1]) { box(M, 0, 2.6, s * 8.55, 18, 0.5, 0.12, T.bfBand, false); box(M, s * 8.55, 2.6, 0, 0.12, 0.5, 18, T.bfBand, false); }
    box(M, 0, 0, 0, 3, 1.1, 3, T.bfWall);
    H.boxSpots.push({ at: V(M, -6, 0, -6.6), ry: 0 });
    H.wallbuys.push({ id: 'sfaBlaster', cost: 500, at: V(M, 4.5, 1.6, 8.55), n: [0, -1] });
    for (const [x, z] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) H.start.push(V(M, x, 0, z));
    for (const s of [-1, 1]) { box(M, s * 11, 0, 2.4, 4, HW, 0.8, T.bfWall); box(M, s * 11, 0, -2.4, 4, HW, 0.8, T.bfWall); }
    wallRun(M, 'z', -31, -9, 9, [barrier('west', -31.4, 0, 1, 0)], T.fdWall);
    wallRun(M, 'x', -9, -31.4, -12.6, [barrier('west', -22, -9.4, 0, 1)], T.fdWall);
    wallRun(M, 'x', 9, -31.4, -12.6, [door('westNorth', ['west', 'north'], 1000, -22, 9, 'x')], T.fdWall);
    wallRun(M, 'z', -13, -9, 9, [{ c: 0, w: 4, h: 4 }], T.fdWall);
    for (const s of [-1, 1]) box(M, -22, 0.02, s * 4, 14, 0.04, 0.12, T.fdEdge, false);
    box(M, -22, 0, 0, 2, 2.5, 6, T.fdWall);
    H.boxSpots.push({ at: V(M, -28.2, 0, -6.5), ry: Math.PI / 2 });
    H.wallbuys.push({ id: 'sfaMachineGun', cost: 1000, at: V(M, -30.55, 1.6, 6), n: [1, 0] });
    wallRun(M, 'z', 31, -9, 9, [barrier('east', 31.4, 0, -1, 0)], T.ysWall);
    wallRun(M, 'x', -9, 12.6, 31.4, [barrier('east', 22, -9.4, 0, 1)], T.ysWall);
    wallRun(M, 'x', 9, 12.6, 31.4, [door('eastNorth', ['east', 'north'], 1000, 22, 9, 'x')], T.ysWall);
    wallRun(M, 'z', 13, -9, 9, [{ c: 0, w: 4, h: 4 }], T.ysWall);
    for (const s of [-1, 1]) box(M, 22, 2.6, s * 8.55, 18, 0.5, 0.12, T.ysRim, false);
    for (const [x, z] of [[18, 4], [26, -4]]) box(M, x, 0, z, 2.2, 2.2, 2.2, T.ysRim);
    H.boxSpots.push({ at: V(M, 28.2, 0, 6.5), ry: -Math.PI / 2 });
    for (const s of [-1, 1]) for (const e of [-1, 1]) box(M, s * 22 + e * 2.4, 0, 12, 0.8, HW, 6, s < 0 ? T.fdWall : T.ysWall);
    wallRun(M, 'x', 29.4, -31.4, 31.4, [barrier('north', -15, 29.4, 0, -1), barrier('north', 15, 29.4, 0, -1)], T.psWall);
    wallRun(M, 'x', 15, -31.4, 31.4, [{ c: -22, w: 4, h: 4 }, { c: 22, w: 4, h: 4 }], T.psWall);
    wallRun(M, 'z', -31, 15, 29.4, [], T.psWall); wallRun(M, 'z', 31, 15, 29.4, [], T.psWall);
    for (const x of [-8, 8]) box(M, x, 0, 22, 3, 3, 3, T.psSteel);
    H.boxSpots.push({ at: V(M, 0, 0, 27.4), ry: Math.PI });
    spawner('hub', -6.5, 6.5);
    spawner('west', -17, -6); spawner('west', -27, 3.5);
    spawner('east', 27, 3.5); spawner('east', 17, -5.5);
    spawner('north', -27, 22); spawner('north', 27, 22); spawner('north', 0, 19.5);
    const roof = box(M, 0, HW, 10, 77, 1.5, 53, T.yardWall); roof.visible = false; roof.castShadow = roof.receiveShadow = false;
    for (const p of H.start) M.spawns.push(p);
  },
});

let padGlowMat = null;
function padGlow() {
  if (padGlowMat) return padGlowMat;
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 128; const g = cv.getContext('2d');
  const v = g.createLinearGradient(0, 128, 0, 0); v.addColorStop(0, 'rgba(170,90,255,0.75)'); v.addColorStop(0.35, 'rgba(140,60,255,0.3)'); v.addColorStop(1, 'rgba(120,40,255,0)');
  g.fillStyle = v; g.fillRect(0, 0, 64, 128);
  g.globalCompositeOperation = 'destination-in'; const h = g.createLinearGradient(0, 0, 64, 0);
  h.addColorStop(0, 'rgba(0,0,0,0)'); h.addColorStop(0.5, 'rgba(0,0,0,1)'); h.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = h; g.fillRect(0, 0, 64, 128);
  return padGlowMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
}
const RF_WIN = { w: 2.2, h: 2.6 }, RF_DOOR = { w: 4, h: 4.2 }, RF_YH = 4, RF_TH = 0.6, RF_ENV = 0.25;
function wallH(M, axis, at, a0, a1, H, holes, mat, th = RF_TH) {
  const hs = [...holes].sort((p, q) => p.c - q.c); let a = a0;
  const seg = (s0, s1, y0, h) => { if (s1 - s0 < 0.01 || h < 0.01) return; const c = (s0 + s1) / 2, L = s1 - s0;
    if (axis === 'x') box(M, c, y0, at, L, h, th, mat); else box(M, at, y0, c, th, h, L, mat); };
  for (const o of hs) { seg(a, o.c - o.w / 2, 0, H); seg(o.c - o.w / 2, o.c + o.w / 2, o.h, H - o.h); a = o.c + o.w / 2; }
  seg(a, a1, 0, H);
}
export const RESEARCH_FACILITY = meleeMap('research', 'The Research Facility', [-2600, 0, 2600], {
  texFiles: ['brawl-research-materials.glb', 'brawl-fd-materials.glb'], killY: -30, padColor: 0x40d0ff,
  music: { main: 'step-subspace.brstm' },
  look: { bg: 0x010205, fog: 0x020409, near: 12, far: 72, camFar: 400, sun: 0x7a96d0, sunI: 0, hemiSky: 0x22324e, hemiGround: 0x020306, hemiI: 0.07, fill: 0x2a56d8, fillI: 0.04,
    bloom: { strength: 0.85, radius: 0.42, threshold: 0.7 } },
  build(M) {
    const mt = metal;
    const T = {
      floor: mt(0x5a606c, '2801kd_yuka08', 3, { metal: 0.5 }), wall: mt(0x8a90a0, '280im_wall04', 4), ceil: mt(0x4a5060, '2802kd_tenjou01', 4),
      cFloor: mt(0x50565f, '2802st_f02', 3), cWall: mt(0x7c8494, '2802tn_inwallA', 3),
      labFloor: mt(0x565c68, '2801kd_yuka07', 3, { metal: 0.5 }), labWall: mt(0x8a90a0, '280im_wall01', 5), labDeck: mt(0x6a7080, '2802st_f01', 2.5), labCeil: mt(0x40454f, '2802kd_tenjou01', 5),
      tank: mt(0xa0a8b8, 'kt_tank1b', 4, { rough: 0.5 }), tankTop: mt(0x8a90a0, 'kt_tank5', 3), handrail: mt(0xa8b0c0, 'Factry01handrail01', 2, { rough: 0.4 }),
      suitFloor: mt(0x6a6064, '2801kd_yuka01', 2.5), suitWall: mt(0x8a8288, '2801kd_kabe01', 3), suitCeil: mt(0x4a4448, '2802kd_tenjou01', 3), suitObj: mt(0x9a9aa4, '2801kd_obj05', 1.5),
      bayFloor: mt(0x4e545e, '2802tn_floor', 3, { metal: 0.45 }), bayWall: mt(0x7a8090, '2802tn_wall', 4), bayCeil: mt(0x40454f, '2802kd_tenjou01', 4), crate: mt(0x9a9080, 'Factry01Box01', 2.4, { metal: 0.35 }), dock: mt(0x5a606c, '2802st_yuka01', 3),
      reFloor: mt(0x4a505a, '2802st_yuka01', 3), reWall: mt(0x7a8090, '2802st_wall01', 4), reCeil: mt(0x3a3f48, '2802st_kabe01', 4), reDeck: mt(0x6a7080, '2802st_f02', 3),
      base: mt(0x5a606c, '280im_wallbase', 2, { rough: 0.85 }), rib: mt(0x7c8494, '280im_hasira', 2.2, { rough: 0.55 }), frame: mt(0x6a7080, '280im_hasira', 1.5),
      groove: new THREE.MeshStandardMaterial({ color: 0x07080b, metalness: 0.2, roughness: 0.95 }),
      strip: glow(0x7adcff), blue: glow(0x4a90ff), led: glow(0x66d4ff), red: glow(0xffffff, '2802tn_red_light', 1.5), redLed: glow(0xff3020),
      yard: mt(0x5a5068, 'Factry01Floar04', 3, { metal: 0.45 }), yardWall: mt(0x4c4458, 'Factry01Wall08', 3),
    };
    const D = batcher(M), walls = [], rooms = [], flick = [], zones = [], pool = lightPool(M.group, zones);
    const aoZones = [], occs = [], solid = (x, y0, z, w, h, d, mat) => { occs.push([x, y0, z, w, h, d]); return box(M, x, y0, z, w, h, d, mat); };
    const detail = (axis, at, a0, a1, h, holes, f, ri, trim = RF_TH / 2) => walls.push({ axis, at, a0: a0 + trim, a1: a1 - trim, h, holes, f, ri });
    const wallR = (axis, at, a0, a1, h, holes, mat) => {
      wallH(M, axis, at, a0, a1, h, holes, mat);
      const ri = rooms.length - 1, r = rooms[ri], mid = axis === 'x' ? (r.z0 + r.z1) / 2 : (r.x0 + r.x1) / 2;
      detail(axis, at, a0, a1, h, holes, Math.sign(mid - at), ri);
    };
    M.world = true; M.runes = []; M.weapons = []; M.vehicles = [];
    const H = M.horde = {
      zones: { hub: 'Containment Lobby', hall: 'Main Lab', suit: 'Exit', cargo: 'Cargo Bay', reactor: 'Reactor' },
      doors: [], barriers: [], wallbuys: [], boxSpots: [], spawners: [], start: [], machines: [] };
    const ZR = (zone, x0, x1, z0, z1) => ({ zone, x0: M.o.x + x0, x1: M.o.x + x1, z0: M.o.z + z0, z1: M.o.z + z1 });
    H.rooms = [ZR('hub', -10, 10, -10, 10), ZR('hall', -22, 22, 14, 44), ZR('suit', -40, -26, 22, 36), ZR('cargo', 14, 50, -13, 13), ZR('reactor', 28, 52, 20, 44)];
    const room = (x0, x1, z0, z1, h, fl, ce) => { rooms.push({ x0, x1, z0, z1, h }); zones.push({ x0, x1, z0, z1 }); aoZones.push({ x0: x0 + RF_TH / 2, x1: x1 - RF_TH / 2, y0: 0, y1: h, z0: z0 + RF_TH / 2, z1: z1 - RF_TH / 2 }); box(M, (x0 + x1) / 2, -0.5, (z0 + z1) / 2, x1 - x0 + RF_TH, 0.5, z1 - z0 + RF_TH, fl); box(M, (x0 + x1) / 2, h, (z0 + z1) / 2, x1 - x0 + RF_TH, 0.6, z1 - z0 + RF_TH, ce); };
    const corridor = (axis, at, a0, a1, fl = false) => {
      const c = (a0 + a1) / 2, L = a1 - a0 - RF_TH, hw = RF_DOOR.w / 2 + RF_TH / 2;
      zones.push(axis === 'x' ? { x0: a0 + RF_TH / 2, x1: a1 - RF_TH / 2, z0: at - 2, z1: at + 2 } : { x0: at - 2, x1: at + 2, z0: a0 + RF_TH / 2, z1: a1 - RF_TH / 2 });
      aoZones.push({ ...zones[zones.length - 1], y0: 0, y1: RF_DOOR.h });
      if (axis === 'x') { box(M, c, -0.5, at, L, 0.5, RF_DOOR.w, T.cFloor); box(M, c, RF_DOOR.h, at, L, 0.6, RF_DOOR.w + 2 * RF_TH, T.ceil); for (const s of [-1, 1]) box(M, c, 0, at + s * hw, L, RF_DOOR.h, RF_TH, T.cWall); }
      else { box(M, at, -0.5, c, RF_DOOR.w, 0.5, L, T.cFloor); box(M, at, RF_DOOR.h, c, RF_DOOR.w + 2 * RF_TH, 0.6, L, T.ceil); for (const s of [-1, 1]) box(M, at + s * hw, 0, c, RF_TH, RF_DOOR.h, L, T.cWall); }
      const led = fl ? T.led.clone() : T.led;
      if (axis === 'x') box(M, c, RF_DOOR.h - 0.08, at, L, 0.06, 0.3, led, false); else box(M, at, RF_DOOR.h - 0.08, c, 0.3, 0.06, L, led, false);
      const v = pool.add({ p: [axis === 'x' ? c : at, RF_DOOR.h - 0.6, axis === 'x' ? at : c], color: 0x3fbcff, I: 1.5, dist: 8 });
      if (fl) { v.live = true; flick.push({ v, mat: led }); }
      for (const s of [-1, 1]) detail(axis, at + s * hw, a0 + RF_TH / 2, a1 - RF_TH / 2, RF_DOOR.h, [], -s, 0, 0);
    };
    const hole = c => ({ c, w: RF_DOOR.w, h: RF_DOOR.h });
    const barrier = (zone, x, z, nx, nz) => {
      const cx = x - nx * RF_TH / 2, cz = z - nz * RF_TH / 2, ox = cx - nx * 2.9, oz = cz - nz * 2.9;
      const wx = nx ? 5 : 6, wz = nz ? 5 : 6;
      box(M, ox, -0.5, oz, wx, 0.5, wz, T.yard); box(M, ox, RF_YH, oz, wx + 1, 0.6, wz + 1, T.yardWall);
      box(M, cx - nx * 0.2, -0.5, cz - nz * 0.2, nx ? 0.4 : RF_WIN.w + 0.4, 0.5, nz ? 0.4 : RF_WIN.w + 0.4, T.yard);
      if (nx) { box(M, cx - nx * 5.7, 0, cz, RF_TH, RF_YH, 6.6, T.yardWall); for (const s of [-1, 1]) box(M, ox, 0, cz + s * 3.3, 5, RF_YH, RF_TH, T.yardWall); }
      else { box(M, cx, 0, cz - nz * 5.7, 6.6, RF_YH, RF_TH, T.yardWall); for (const s of [-1, 1]) box(M, cx + s * 3.3, 0, oz, RF_TH, RF_YH, 5, T.yardWall); }
      aoZones.push({ x0: ox - wx / 2, x1: ox + wx / 2, y0: 0, y1: RF_YH, z0: oz - wz / 2, z1: oz + wz / 2 });
      spawnPad(ox, oz);
      pool.add({ p: [ox, 2.6, oz], color: 0xa040ff, I: 5, dist: 11 });
      H.barriers.push({ zone, c: V(M, cx, 0, cz), n: [nx, nz], w: RF_WIN.w, h: RF_WIN.h, spawn: V(M, ox - nx * 0.8, 0, oz - nz * 0.8), out: V(M, cx - nx * 0.55, 0, cz - nz * 0.55), in: V(M, cx + nx * 1.1, 0, cz + nz * 1.1) });
      return { c: nx ? z : x, ...RF_WIN };
    };
    const spawnPad = (x, z) => {
      box(M, x, 0, z, 2.4, 0.1, 2.4, T.base, false); box(M, x, 0.1, z, 1.9, 0.06, 1.9, T.rib, false);
      floorRing(M.group, x, z, 0.45, 0.95, 0x9a40ff, 0.17); floorRing(M.group, x, z, 0.0, 0.5, 0x4a1890, 0.165);
      for (const r of [0, Math.PI / 2]) { const c = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 3.2), padGlow()); c.position.set(x, 1.75, z); c.rotation.y = r; c.renderOrder = 1; M.group.add(c); }
    };
    const door = (id, zones, cost, x, z, axis) => H.doors.push({ id, zones, cost, c: V(M, x, 0, z), axis, w: RF_DOOR.w, h: RF_DOOR.h });
    const machine = (id, x, z, nx, nz) => {
      const pap = id === 'pap', r = pap ? 0.9 : 0.6, h = pap ? 2.1 : 2.25, fx = x + nx * RF_TH / 2, fz = z + nz * RF_TH / 2, cx = fx + nx * (r + 0.25), cz = fz + nz * (r + 0.25);
      cyl(M, cx, 0, cz, r, h, 16, T.base).visible = false; occs.push([cx, 0, cz, 2 * r, h, 2 * r]);
      H.machines.push({ id, c: V(M, cx, 0, cz), face: V(M, cx, 0, cz), at: V(M, cx + nx * (r + 0.7), 0, cz + nz * (r + 0.7)), n: [nx, nz], r, h });
    };
    const spawner = (zone, x, y, z) => {
      H.spawners.push({ zone, at: V(M, x, y, z) });
      floorRing(M.group, x, z, 0.7, 1.5, 0x9a40ff, y); pool.add({ p: [x, y + 0.8, z], color: 0xa040ff, I: 2.5, dist: 7 });
    };
    const lamp = (x, y, z, color, I, dist, o = {}) => {
      pool.add({ p: [x, y, z], at: o.at || [x, 0, z], color, I, dist, angle: o.angle ?? 0.95, shadow: !!o.shadow });
      if (o.panel !== false) box(M, x, y + 0.12, z, 1.6, 0.06, 0.4, T.led, false);
    };
    const floorLight = (x, z, nx, nz, c = 0x52c8ff, mat = T.strip) => {
      D.box(x + nx * 0.25, 0, z + nz * 0.25, nx ? 0.18 : 2.6, 0.07, nx ? 2.6 : 0.18, mat);
      pool.add({ p: [x + nx * 0.7, 0.45, z + nz * 0.7], color: c, I: 3, dist: 7 });
    };
    const strip = (axis, at, a0, a1, y, c = 0) => {
      if (axis === 'x') box(M, (a0 + a1) / 2, y, at, a1 - a0, 0.25, 0.08, T.strip, false); else box(M, at, y, (a0 + a1) / 2, 0.08, 0.25, a1 - a0, T.strip, false);
      const n = Math.max(1, Math.round((a1 - a0) / 14)), out = -Math.sign(at - c) * 0.5;
      for (let i = 0; i < n; i++) {
        const a = a0 + (a1 - a0) * (i + 0.5) / n;
        pool.add({ p: axis === 'x' ? [a, y - 0.3, at + out] : [at + out, y - 0.3, a], color: 0x52c8ff, I: 1.6, dist: 16 });
      }
    };

    room(-10, 10, -10, 10, 7, T.floor, T.ceil);
    wallR('x', -10, -10.3, 10.3, 7, [barrier('hub', -5, -10, 0, 1), barrier('hub', 5, -10, 0, 1)], T.wall);
    wallR('z', -10, -10, 10, 7, [barrier('hub', -10, 3, 1, 0)], T.wall);
    wallR('x', 10, -10.3, 10.3, 7, [hole(0)], T.wall);
    wallR('z', 10, -10, 10, 7, [hole(0)], T.wall);
    for (const s of [-1, 1]) { strip('x', s * 9.65, -9, 9, 5.6); strip('z', s * 9.65, -9, 9, 5.6); }
    solid(-4, 0, 4, 2.4, 1.2, 2.4, T.crate); solid(4.5, 0, -2.5, 1.2, 1.2, 4, T.crate);
    H.boxSpots.push({ at: V(M, 6.5, 0, -6.5), ry: 0 });
    H.wallbuys.push({ id: 'sfaBlaster', cost: 500, at: V(M, 5, 1.6, 9.65), n: [0, -1] });
    for (const [x, z] of [[-3, -3], [3, -3], [-3, 0.5], [2, 3]]) H.start.push(V(M, x, 0, z));
    machine('healer', -10, -6, 1, 0);
    spawner('hub', -6.5, 0, 7);
    corridor('z', 0, 10, 14); door('lobbyLab', ['hub', 'hall'], 750, 0, 12, 'x');
    corridor('x', 0, 10, 14, true); door('lobbyBay', ['hub', 'cargo'], 750, 12, 0, 'z');

    room(-22, 22, 14, 44, 16, T.labFloor, T.labCeil);
    wallR('x', 14, -22.3, 22.3, 16, [hole(0)], T.labWall);
    wallR('x', 44, -22.3, 22.3, 16, [barrier('hall', -10, 44, 0, -1), barrier('hall', 10, 44, 0, -1)], T.labWall);
    wallR('z', -22, 14, 44, 16, [barrier('hall', -22, 18, 1, 0), hole(29)], T.labWall);
    wallR('z', 22, 14, 44, 16, [hole(32)], T.labWall);
    solid(0, 5.6, 41.5, 44, 0.4, 5, T.labDeck); solid(-19.5, 5.6, 28, 5, 0.4, 23, T.labDeck); solid(19.5, 5.6, 28, 5, 0.4, 23, T.labDeck);
    for (const x of [-12, 12]) ramp(M, x, 23.9, x, 39.05, 0, 6, 3, T.labDeck);
    box(M, 0, 6, 38.95, 20, 1.05, 0.12, T.handrail, false); for (const s of [-1, 1]) box(M, s * 16.95, 6, 28, 0.12, 1.05, 21, T.handrail, false);
    for (const [x, z] of [[-6, 24], [6, 24], [-6, 32], [6, 32]]) { cyl(M, x, 0, z, 1.6, 9, 16, [T.tank, T.tankTop]); occs.push([x, 0, z, 2.9, 9, 2.9]); box(M, x, 9, z, 0.5, 7, 0.5, T.labWall); }
    for (const s of [-1, 1]) strip('z', s * 21.65, 16, 42, 12);
    strip('x', 43.65, -20, 20, 12);
    H.boxSpots.push({ at: V(M, 15.5, 0, 40.5), ry: Math.PI });
    machine('mushroom', -12, 14, 0, 1); machine('reload', 22, 20, -1, 0);
    spawner('hall', 14, 0, 20); spawner('hall', -14, 0, 22); spawner('hall', 0, 6, 41.5);
    corridor('x', 29, -26, -22, true); door('labSuit', ['hall', 'suit'], 3000, -24, 29, 'z'); H.doors[H.doors.length - 1].exit = true;
    corridor('x', 32, 22, 28); door('labReactor', ['hall', 'reactor'], 1250, 25, 32, 'z');

    room(-40, -26, 22, 36, 6, T.suitFloor, T.suitCeil);
    wallR('z', -40, 22, 36, 6, [barrier('suit', -40, 29, 1, 0)], T.suitWall);
    wallR('x', 36, -40.3, -25.7, 6, [barrier('suit', -33, 36, 0, -1)], T.suitWall);
    wallR('x', 22, -40.3, -25.7, 6, [], T.suitWall);
    wallR('z', -26, 22, 36, 6, [hole(29)], T.suitWall);
    cyl(M, -33, 0, 29, 1.3, 0.9, 12, T.suitObj); occs.push([-33, 0, 29, 2.4, 0.9, 2.4]);
    for (const [x, z] of [[-39.6, 25], [-39.6, 33], [-26.4, 25], [-26.4, 33]]) box(M, x, 4.2, z, 0.1, 0.8, 1.2, T.red, false);
    H.wallbuys.push({ id: 'sfaMachineGun', cost: 1000, at: V(M, -33, 1.6, 22.35), n: [0, 1] });
    H.boxSpots.push({ at: V(M, -37, 0, 25.2), ry: 0 });
    spawner('suit', -36.5, 0, 33);

    room(14, 50, -13, 13, 12, T.bayFloor, T.bayCeil);
    wallR('z', 14, -13, 13, 12, [hole(0)], T.bayWall);
    wallR('x', -13, 13.7, 50.3, 12, [barrier('cargo', 24, -13, 0, 1), barrier('cargo', 40, -13, 0, 1)], T.bayWall);
    wallR('z', 50, -13, 13, 12, [barrier('cargo', 50, 0, -1, 0)], T.bayWall);
    wallR('x', 13, 13.7, 50.3, 12, [hole(40)], T.bayWall);
    for (const [x, z, y] of [[22, 5, 0], [24.4, 5, 0], [23.2, 5, 2.4], [32, -4, 0], [32, -6.4, 0], [34.4, -4, 0], [32, -4, 2.4], [44, 6.5, 0], [21, -7, 0]]) solid(x, y, z, 2.4, 2.4, 2.4, T.crate);
    solid(47, 0, -8.5, 6, 1.6, 9, T.dock); ramp(M, 41.9, -10, 44.05, -10, 0, 1.6, 3, T.dock);
    for (const s of [-1, 1]) strip('z', 14.35 + (s > 0 ? 35.3 : 0), -12, 12, 9, 32);
    H.boxSpots.push({ at: V(M, 30, 0, 10.5), ry: Math.PI });
    machine('bunny', 24, 13, 0, -1); machine('badge', 14, -8, 1, 0);
    spawner('cargo', 19, 0, 9.5); spawner('cargo', 40, 0, -8);
    corridor('z', 40, 13, 20, true); door('bayReactor', ['cargo', 'reactor'], 1250, 40, 16.5, 'x');

    room(28, 52, 20, 44, 22, T.reFloor, T.reCeil);
    wallR('z', 28, 20, 44, 22, [hole(32)], T.reWall);
    wallR('x', 20, 27.7, 52.3, 22, [hole(40)], T.reWall);
    wallR('x', 44, 27.7, 52.3, 22, [barrier('reactor', 44, 44, 0, -1)], T.reWall);
    wallR('z', 52, 20, 44, 22, [barrier('reactor', 52, 32, -1, 0)], T.reWall);
    cyl(M, 40, 0, 32, 1.8, 22, 16, T.reDeck).visible = false; occs.push([40, 0, 32, 3.4, 22, 3.4]);
    floorRing(M.group, 40, 32, 2.0, 4.4, 0x30ffd0); M.podMats = [];
    for (const f of ['brawl-research-pod.glb', 'brawl-research-suit.glb']) loadGlb('models/arena/' + f, g => {
      const p = g.scene; p.scale.setScalar(0.105); p.rotation.y = Math.PI; p.position.set(40, 0, 32 - 65 * 0.105);
      p.traverse(o => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = true;
        for (const m of [].concat(o.material)) {
          if (m.isMeshStandardMaterial) { m.metalness = 0.3; m.roughness = 0.45; m.envMap = M.envs ? M.envs[4] : metalEnv(); m.envMapIntensity = 1; M.podMats.push(m); }
          if (/kasan|light/i.test(m.name)) { m.blending = THREE.AdditiveBlending; m.transparent = true; m.depthWrite = false; o.castShadow = false; }
          if (/window/i.test(o.name)) { m.transparent = true; m.opacity = 1; m.depthWrite = false; o.castShadow = false;
            m.side = THREE.DoubleSide; m.color.set(0xc0fff0); m.emissive.set(0x2a9a80); o.renderOrder = 1; }
        } });
      const bills = []; p.traverse(o => { if (o.isMesh && /^billboard/i.test(o.name)) bills.push(o); });
      for (const o of bills) {
        const piv = new THREE.Group(); piv.position.set(0, 0, -65); o.parent.add(piv); piv.add(o); o.position.z += 65;
        o.onBeforeRender = (r, sc, cam) => {
          _bv.setFromMatrixPosition(cam.matrixWorld); p.worldToLocal(_bv);
          piv.rotation.y = Math.atan2(_bv.x, _bv.z + 65); piv.updateMatrixWorld(true);
        };
      }
      M.group.add(p);
    });
    solid(32, 0, 40, 8, 2, 8, T.reDeck); solid(30, 2, 42, 4, 2, 4, T.reDeck);
    solid(49, 0, 24, 6, 2, 8, T.reDeck); solid(50, 2, 22, 4, 2, 4, T.reDeck);
    for (const y of [6, 12, 18]) { strip('z', 28.35, 21, 43, y, 40); strip('z', 51.65, 21, 43, y, 40); }
    H.boxSpots.push({ at: V(M, 46, 0, 40.5), ry: Math.PI });
    machine('pap', 36, 20, 0, 1);
    spawner('reactor', 34, 0, 29); spawner('reactor', 46, 0, 36); spawner('reactor', 30, 4, 42);

    lamp(0, 6.6, 0, 0x5cc8ff, 4, 16, { shadow: true });
    lamp(0, 14.5, 22, 0x4fc0ff, 5, 26, { shadow: true, angle: 0.7 }); lamp(0, 14.5, 35, 0x4fc0ff, 4, 26, { angle: 0.7 });
    lamp(0, 5.2, 41.5, 0x3fa8ff, 2, 9, { panel: false, angle: 1.1 });
    lamp(-33, 5.6, 29, 0xff3a2a, 3.5, 12, { shadow: true, angle: 1.1 });
    lamp(24, 11.5, 0, 0x58c6ff, 4.5, 20, { shadow: true, angle: 0.8 }); lamp(41, 11.5, 0, 0x58c6ff, 4, 20, { angle: 0.8 });
    lamp(34, 21, 26, 0x5ee0ff, 4, 34, { shadow: true, angle: 0.6, at: [40, 2, 32] });
    for (const [z, I] of [[32, 3.2], [29, 2.2]]) pool.add({ p: [40, 3.8, z], color: 0x30ffd0, I, dist: 14 });
    for (const s of [-1, 1]) { floorLight(s * 6, 9.7, 0, -1); floorLight(9.7, s * 6, -1, 0); }
    for (const x of [-16, -8, 8, 16]) floorLight(x, 14.3, 0, 1);
    for (const x of [20, 28, 34]) floorLight(x, 12.7, 0, -1); for (const x of [18, 32]) floorLight(x, -12.7, 0, 1);
    floorLight(28.3, 24, 1, 0); floorLight(51.7, 40, -1, 0); floorLight(32, 20.3, 0, 1); floorLight(40, 43.7, 0, -1);
    floorLight(-39.7, 24.5, 1, 0, 0xff2a1a, T.redLed); floorLight(-39.7, 33.5, 1, 0, 0xff2a1a, T.redLed);

    const nearBuy = (x, z, r) => H.wallbuys.some(w => Math.hypot(w.at.x - M.o.x - x, w.at.z - M.o.z - z) < r) || H.machines.some(w => Math.hypot(w.face.x - M.o.x - x, w.face.z - M.o.z - z) < r);
    const dms = [], dm = ri => dms[ri] || (dms[ri] = ri <= 0 ? { base: T.base, rib: T.rib, frame: T.frame, groove: T.groove } : { base: T.base.clone(), rib: T.rib.clone(), frame: T.frame.clone(), groove: T.groove.clone() });
    for (const w of walls) {
      const { axis, at, a0, a1, h, holes, f, ri } = w, hs = [...holes].sort((p, q) => p.c - q.c), spans = []; let a = a0;
      const { base, rib, frame, groove } = dm(ri);
      for (const o of hs) { spans.push([a, o.c - o.w / 2]); a = o.c + o.w / 2; } spans.push([a, a1]);
      const put = (c, off, y0, L, hh, dd, mat) => axis === 'x' ? D.box(c, y0, off, L, hh, dd, mat) : D.box(off, y0, c, dd, hh, L, mat);
      for (const o of hs) {
        for (const sd of [-1, 1]) put(o.c + sd * (o.w / 2 + 0.1), at, 0, 0.28, o.h + 0.26, RF_TH + 0.26, frame);
        put(o.c, at, o.h - 0.04, o.w + 0.48, 0.3, RF_TH + 0.26, frame);
      }
      for (const [s0, s1] of spans) {
        const L = s1 - s0; if (L < 0.4) continue;
        const face = at + f * RF_TH / 2, c = (s0 + s1) / 2;
        put(c, face + f * 0.05, 0, L, 0.35, 0.1, base);
        put(c, face + f * 0.012, 2.7, L, 0.05, 0.024, groove);
        if (h > 5) { put(c, face + f * 0.06, h - 0.55, L, 0.3, 0.12, base); put(c, face + f * 0.012, h * 0.55, L, 0.05, 0.024, groove); }
        const n = Math.floor(L / 3.2);
        for (let k = 0; k < n; k++) {
          const rc = s0 + (k + 0.5) * L / n;
          if (nearBuy(axis === 'x' ? rc : face, axis === 'x' ? face : rc, 1.3)) continue;
          put(rc, face + f * 0.07, 0, 0.34, h, 0.14, rib);
          if (k % 2 === 0) for (const y of h > 5 ? [1.1, 1.3, h - 1.2] : [1.1, 1.3]) put(rc, face + f * 0.145, y, 0.07, 0.07, 0.02, T.redLed);
        }
      }
    }
    rooms.forEach((r, ri) => {
      const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, { rib, groove } = dm(ri);
      if (r.x1 - r.x0 >= r.z1 - r.z0) for (let x = r.x0 + 4; x < r.x1 - 1; x += 4) D.box(x, r.h - 0.6, cz, 0.45, 0.6, r.z1 - r.z0, rib);
      else for (let z = r.z0 + 4; z < r.z1 - 1; z += 4) D.box(cx, r.h - 0.6, z, r.x1 - r.x0, 0.6, 0.45, rib);
      for (let x = r.x0 + 4; x < r.x1 - 0.5; x += 4) D.box(x, 0, cz, 0.06, 0.012, r.z1 - r.z0, groove);
      for (let z = r.z0 + 4; z < r.z1 - 0.5; z += 4) D.box(cx, 0, z, r.x1 - r.x0, 0.012, 0.06, groove);
    });
    D.done();
    const envList = [
      { p: [0, 3.5, 0], mats: [T.floor, T.wall, T.ceil, T.cFloor, T.cWall, T.yard, T.yardWall, ...Object.values(dm(0))] },
      { p: [0, 8, 30], mats: [T.labFloor, T.labWall, T.labDeck, T.labCeil, T.tank, T.tankTop, T.handrail, ...Object.values(dm(1))] },
      { p: [-33, 3, 26], mats: [T.suitFloor, T.suitWall, T.suitCeil, T.suitObj, ...Object.values(dm(2))] },
      { p: [32, 5, 2], mats: [T.bayFloor, T.bayWall, T.bayCeil, T.crate, T.dock, ...Object.values(dm(3))] },
      { p: [34, 8, 38], mats: [T.reFloor, T.reWall, T.reCeil, T.reDeck, ...Object.values(dm(4))] },
    ];
    H.lamps = pool.lamps.map(v => V(M, v.p[0], v.p[1], v.p[2]));
    M.lightmap = bakeLight(M.group, [...new Set(envList.flatMap(r => r.mats))], aoZones, occs, M.o, pool);
    const fl = flicker(flick); let waited = 0;
    M.tick = t => {
      fl(t);
      if (!M.envs && (++waited > 1200 || envList.every(r => r.mats.every(m => !m.userData.tex || m.normalMap)))) {
        envList[4].mats.push(...M.podMats);
        M.envs = captureEnv(M.group, pool, envList, RF_ENV);
      }
      pool.update(camera.position);
    };
    for (const p of H.start) M.spawns.push(p);
    M.boss = bossStage(M);
  },
});

const BOSS_AT = [0, 0, -300], BOSS_HX = 42, BOSS_HZ = 32;
function prism(M, pts, y0, h, mat, col = true) {
  const sh = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
  const g = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false }); g.rotateX(-Math.PI / 2); g.translate(0, y0, 0);
  return add(M, new THREE.Mesh(g, mat), col, [].concat(mat)[0].userData.tile || 4);
}
const chamfer = (hx, hz, c) => [[-hx + c, -hz], [hx - c, -hz], [hx, -hz + c], [hx, hz - c], [hx - c, hz], [-hx + c, hz], [-hx, hz - c], [-hx, -hz + c]];
function bossStage(M) {
  const G = new THREE.Group(); G.position.set(...BOSS_AT); M.group.add(G); M.group.updateMatrixWorld(true);
  const o = M.o.clone().add(new THREE.Vector3(...BOSS_AT)), B = Object.create(M); B.group = G; B.o = o;
  const T = { floor: lam(0x9aa4c0, 'base06', 16), floor2: lam(0x7a84a6, 'base06', 8),
    side: band('base04', 1.5, 0, 2, 0xc8d0ff), wall: lam(0xa8b0d0, 'base10', 3), wall2: lam(0x9aa0c8, 'base09', 4),
    cap: lam(0xb0b8d8, 'base03', 2), glass: glow(0xb890ff, 'glass01', 6), pink: glow(0xff4fd8, 'line04', 2), blue: glow(0x6fd0ff, 'line02', 2) };
  prism(B, chamfer(BOSS_HX, BOSS_HZ, 9), -1.5, 1.5, [T.floor, T.side]);
  prism(B, chamfer(BOSS_HX + 0.08, BOSS_HZ + 0.08, 9.03), -0.3, 0.2, T.pink, false);
  cyl(B, 0, 0, 0, 10.5, 0.02, 32, T.glass, false);
  for (const [w, d] of [[80, 0.16], [0.16, 60]]) box(B, 0, 0, 0, w, 0.03, d, T.blue, false);
  const S = new THREE.Group(); G.add(S); const SB = Object.create(B); SB.group = S; const t0 = triTotal();
  const rim = (x, y, z, w, d) => trim(SB, x, y, z, w, d, T.pink);
  const HD = 1.4, HP = 3.5, HR = 2, HC = 2.2;
  box(SB, 0, 0, 0, 14, HD, 14, [T.wall2, T.floor2]); rim(0, HD, 0, 14.1, 14.1);
  for (const s of [-1, 1]) {
    ramp(SB, s * 13, 0, s * 7, 0, 0, HD, 4, T.floor2);
    box(SB, s * 32, 0, 0, 12, HP, 20, [T.wall, T.floor2]); rim(s * 32, HP, 0, 12.1, 20.1);
    ramp(SB, s * 18, 0, s * 26, 0, 0, HP, 5, T.floor2);
    box(SB, 0, 0, s * 22, 24, HR, 5, [T.wall2, T.floor2]); rim(0, HR, s * 22, 24.1, 5.1);
    for (const e of [-1, 1]) {
      ramp(SB, e * 19, s * 22, e * 12, s * 22, 0, HR, 5, T.floor2);
      box(SB, e * 20, 0, s * 10, 4, HC, 4, [T.wall, T.cap]); rim(e * 20, HC, s * 10, 4.1, 4.1);
      ramp(SB, e * 20, s * 15.5, e * 20, s * 12, 0, HC, 3.4, T.floor2);
    }
  }
  M.group.updateMatrixWorld(true);
  const tris = [t0, triTotal()];
  const UNDER = /^StgFinal00stage\|(base5|base6|base9|base10|base62|base11|komono\d|sankaku1|line2)\||^crystal1\|/;
  loadGlb('models/arena/brawl-final-destination.glb', g => {
    const u = new THREE.Group(); u.scale.setScalar(0.477); u.position.y = -0.5;
    g.scene.traverse(c => { if (!c.isMesh || !UNDER.test(c.name)) return; const m = c.clone(); m.material = unlitOf(c.material); u.add(m); });
    G.add(u);
  }, () => console.info('brawl-final-destination.glb not loaded'));
  const sky = [];
  for (const back of [false, true]) loadGlb('models/arena/brawl-fd-bg.glb', async g => {
    const P = await brawlBg(g, back, back ? -20000 : -10000), h = new THREE.Group(); h.add(P.root); if (back) h.scale.z = -1; h.visible = false;
    scene.add(h); sky.push({ P, h });
  }, () => console.info('brawl-fd-bg.glb not loaded'));
  let skyF = 0, skyAcc = 0, skyLast = 0;
  M.sky = { list: sky, get f() { return skyF; }, set f(v) { skyF = v; } };
  const prev = M.bgFrame;
  M.bgFrame = t => {
    if (prev) prev(t);
    let on = Math.hypot(camera.position.x - o.x, camera.position.z - o.z) < 260; for (let q = G; q && on; q = q.parent) on = q.visible;
    if (!skyLast) skyLast = t; skyAcc = Math.min(skyAcc + t - skyLast, 0.25); skyLast = t;
    let n = 0; while (skyAcc >= 1 / 60) { skyAcc -= 1 / 60; skyF++; n++; }
    for (const { P, h } of sky) { h.visible = on; if (!on) continue; h.position.copy(camera.position); h.updateMatrixWorld(); P.uZ.value.setFromMatrixColumn(h.matrixWorld, 2).normalize(); if (n) P.step(skyF); }
  };
  const P = (x, y, z) => new THREE.Vector3(o.x + x, o.y + y, o.z + z);
  return {
    group: G, structs: S, tris, o, hx: BOSS_HX, hz: BOSS_HZ,
    spawns: [[0, 15], [0, -15], [9, 10], [-9, 10], [9, -10], [-9, -10], [16, 16], [-16, -16]].map(([x, z]) => P(x, 0, z)),
    pspawns: [[36, 24], [-36, 24], [36, -24], [-36, -24], [14, 29], [-14, 29], [14, -29], [-14, -29], [15, 7], [-15, -7]].map(([x, z]) => P(x, 0, z)),
    portal: V(M, -33, 0.9, 29),
    look: { bg: 0x000000, fog: 0x06040e, near: 200, far: 1400, camFar: 7000, sun: 0xeae6ff, sunI: 1.05, hemiSky: 0xbab4ff, hemiGround: 0x2a1c44, hemiI: 0.78,
      bloom: { strength: 0.55, radius: 0.4, threshold: 0.8 } },
  };
}
function unlitOf(m, bg) {
  const u = new THREE.MeshBasicMaterial({ map: m.map, color: 0xffffff, vertexColors: m.vertexColors, transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest, side: m.side, depthWrite: bg ? false : m.depthWrite, blending: m.blending });
  if (bg) u.fog = false; return u;
}

export const MELEE_MAPS = { battlefield: BATTLEFIELD, fd: FINAL_DESTINATION, yoshi: YOSHIS_STORY, dreamland: DREAMLAND, stadium: POKEMON_STADIUM, fortress: SUBSPACE_FORTRESS, research: RESEARCH_FACILITY };
