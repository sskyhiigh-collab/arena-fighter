import * as THREE from 'three';
import { BufferGeometryUtils } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { camera, renderer } from '../core/renderer.js';
import { pbrMaps } from './research-look.js';

export const CN_SUN = new THREE.Vector3(14, 28, 10).normalize();
const U = {
  cnSh: { value: null }, cnShM: { value: new THREE.Matrix4() }, cnShT: { value: 1 / 2048 }, cnBias: { value: 0.001 },
  cnH: { value: null }, cnHM: { value: new THREE.Matrix4() }, cnH0: { value: 0 },
  cnSun: { value: CN_SUN }, cnSunC: { value: new THREE.Color(0.62, 0.6, 0.55) },
  cnSky: { value: new THREE.Color(0.56, 0.6, 0.68) }, cnGnd: { value: new THREE.Color(0.36, 0.36, 0.38) }, cnAOk: { value: 0.55 }, cnShK: { value: 0.2 },
  cnLP: { value: [] }, cnLC: { value: [] }, cnLampK: { value: 1 },
};
export const CN_LIGHT = U;
export const CN_BAKE = {};
const FRAG_HEAD = `
uniform sampler2D cnSh; uniform mat4 cnShM; uniform float cnShT, cnBias;
uniform sampler2D cnH; uniform mat4 cnHM; uniform float cnH0;
uniform vec3 cnSun, cnSunC, cnSky, cnGnd; uniform float cnAOk, cnShK;
uniform vec4 cnLP[CN_LAMPS]; uniform vec3 cnLC[CN_LAMPS]; uniform float cnLampK;
varying vec3 vCnW; varying vec3 vCnN;
float cnDepth(vec2 uv) { vec4 v = texture2D(cnSh, uv); return dot(v, vec4(1.0 / (256.0 * 256.0 * 256.0), 1.0 / (256.0 * 256.0), 1.0 / 256.0, 1.0)) * (255.0 / 256.0); }
float cnShadow(vec3 w) {
  vec4 c = cnShM * vec4(w, 1.0); vec3 p = c.xyz * 0.5 + 0.5;
  if (p.x < 0.0 || p.y < 0.0 || p.x > 1.0 || p.y > 1.0) return 1.0;
  float z = p.z - cnBias;
  vec2 t = p.xy / cnShT - 1.0, f = fract(t), b = (floor(t) + 0.5) * cnShT;
  float s00 = step(z, cnDepth(b)), s10 = step(z, cnDepth(b + vec2(cnShT, 0.0))), s20 = step(z, cnDepth(b + vec2(2.0 * cnShT, 0.0)));
  float s01 = step(z, cnDepth(b + vec2(0.0, cnShT))), s11 = step(z, cnDepth(b + vec2(cnShT))), s21 = step(z, cnDepth(b + vec2(2.0 * cnShT, cnShT)));
  float s02 = step(z, cnDepth(b + vec2(0.0, 2.0 * cnShT))), s12 = step(z, cnDepth(b + vec2(cnShT, 2.0 * cnShT))), s22 = step(z, cnDepth(b + vec2(2.0 * cnShT)));
  float a0 = mix(mix(s00, s10, f.x), mix(s01, s11, f.x), f.y), a1 = mix(mix(s10, s20, f.x), mix(s11, s21, f.x), f.y);
  float a2 = mix(mix(s01, s11, f.x), mix(s02, s12, f.x), f.y), a3 = mix(mix(s11, s21, f.x), mix(s12, s22, f.x), f.y);
  return (a0 + a1 + a2 + a3) * 0.25;
}
vec3 cnLamps(vec3 w, vec3 n) {
  vec3 s = vec3(0.0);
  for (int i = 0; i < CN_LAMPS; i++) {
    vec3 d = cnLP[i].xyz - w; float q = dot(d, d), r2 = cnLP[i].w * cnLP[i].w;
    if (q >= r2) continue;
    float f = 1.0 - q / r2; f *= f;
    s += cnLC[i] * f * (max(dot(n, d * inversesqrt(q + 1e-4)), 0.0) * 0.75 + 0.25);
  }
  return s * cnLampK;
}
float cnHt(vec2 xz) { vec4 c = cnHM * vec4(xz.x, 0.0, xz.y, 1.0); return texture2D(cnH, c.xy * 0.5 + 0.5).r + cnH0; }
float cnAO(vec3 w, vec3 n) {
  vec2 b = w.xz + n.xz * 0.35; float y = w.y + 0.2, o = 0.0;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.7853982, r = (i - 2 * (i / 2)) == 0 ? 1.2 : 3.0;
    o += clamp((cnHt(b + vec2(cos(a), sin(a)) * r) - y) / r, 0.0, 1.0);
  }
  float cover = step(1.5, cnHt(w.xz) - w.y);
  return (1.0 - cnAOk * o * 0.125) * (1.0 - 0.45 * cover);
}
`;
const FRAG_LIGHT = `
GeometricContext geometry;
geometry.position = - vViewPosition;
geometry.normal = normal;
geometry.viewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );
IncidentLight directLight;
vec3 cnN = normalize(vCnN); if (!gl_FrontFacing) cnN = -cnN;
vec3 cnNb = inverseTransformDirection(normal, viewMatrix);
float cnNd = max(dot(cnN, cnSun), 0.0), cnLive = 1.0;
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  { DirectionalLightShadow cnDs = directionalLightShadows[ 0 ];
    cnLive = getShadow( directionalShadowMap[ 0 ], cnDs.shadowMapSize, cnDs.shadowBias, cnDs.shadowRadius, vDirectionalShadowCoord[ 0 ] ); }
#endif
float cnS = cnNd > 0.0 ? cnShadow(vCnW + cnN * 0.15) * cnLive : 0.0;
float cnVis = cnS * smoothstep(0.0, 0.2, cnNd), cnOcc = cnAO(vCnW, cnN) * mix(1.0 - cnShK, 1.0, cnVis);
directLight.direction = normalize((viewMatrix * vec4(cnSun, 0.0)).xyz);
directLight.color = cnSunC * cnS * smoothstep(0.0, 0.1, cnNd);
directLight.visible = true;
RE_Direct( directLight, geometry, material, reflectedLight );
vec3 iblIrradiance = vec3( 0.0 );
vec3 irradiance = (mix(cnGnd, cnSky, cnNb.y * 0.5 + 0.5) * cnOcc + cnLamps(vCnW, cnNb)) * PI;
vec3 radiance = vec3( 0.0 );
vec3 clearcoatRadiance = vec3( 0.0 );
`;
const CLASS = {
  grass: { metal: 0, rough: 1, bump: 0.4, env: 0.15 },
  stone: { metal: 0, rough: 0.95, bump: 0.6, env: 0.25 },
  paint: { metal: 0.15, rough: 0.6, bump: 0.45, env: 0.45 },
  glass: { metal: 0.3, rough: 0.15, bump: 0.1, env: 0.7 },
  polished: { metal: 0.45, rough: 0.62, bump: 0.5, env: 0.5 },
  metal: { metal: 0.35, rough: 0.8, bump: 0.6, env: 0.45 },
};
export const CN_CLASS = new Map();
function classify(im, glossy) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 48; const g = cv.getContext('2d'); g.drawImage(im, 0, 0, 48, 48);
  const d = g.getImageData(0, 0, 48, 48).data, Y = new Float32Array(48 * 48);
  let R = 0, G = 0, B = 0, S = 0, n = 0;
  for (let i = 0; i < 48 * 48; i++) {
    const r = d[i * 4] / 255, gg = d[i * 4 + 1] / 255, b = d[i * 4 + 2] / 255; Y[i] = 0.3 * r + 0.59 * gg + 0.11 * b;
    if (d[i * 4 + 3] < 128) continue;
    const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b); R += r; G += gg; B += b; S += mx > 0.04 ? (mx - mn) / mx : 0; n++;
  }
  let E = 0; for (let y = 1; y < 47; y++) for (let x = 1; x < 47; x++) { const k = y * 48 + x; E += Math.abs(Y[k + 1] - Y[k - 1]) + Math.abs(Y[k + 48] - Y[k - 48]); }
  n = Math.max(n, 1); R /= n; G /= n; B /= n; S /= n; E /= 46 * 46;
  if (G > R * 1.12 && G > B * 1.02 && S > 0.22) return 'grass';
  if (S > 0.42 && !(B > R && B > G)) return 'paint';
  if (glossy && B > R * 1.25 && (R + G + B) / 3 < 0.35 && E < 0.09) return 'glass';
  if (glossy) return 'polished';
  if (S < 0.2 || R > B * 1.08) return 'stone';
  return 'metal';
}
function litMaterial(y) {
  const m = new THREE.MeshStandardMaterial({ map: y.map, color: y.color, vertexColors: y.vertexColors, transparent: y.transparent, depthWrite: y.depthWrite,
    alphaTest: y.alphaTest, side: THREE.DoubleSide, fog: y.fog, polygonOffset: y.polygonOffset, polygonOffsetFactor: y.polygonOffsetFactor, polygonOffsetUnits: y.polygonOffsetUnits });
  if (y.vertexAlphas) m.vertexAlphas = true;
  m.userData.tex = y.userData.tex; m.userData.glossy = y.userData.glossy;
  const im = y.map && y.map.image;
  let k = 'metal';
  if (im && im.width) { k = CN_CLASS.get(im) || classify(im, y.userData.glossy); CN_CLASS.set(im, k); }
  const c = CLASS[k]; m.userData.cls = k;
  m.metalness = c.metal; m.envMapIntensity = c.env;
  if (im && im.width) { m.userData.pbr = c.bump; pbrMaps(m, y.map); }
  m.roughness = c.rough;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'varying vec3 vCnW; varying vec3 vCnN;\n' + sh.vertexShader.replace('#include <worldpos_vertex>',
      '#include <worldpos_vertex>\n  vCnW = (modelMatrix * vec4(transformed, 1.0)).xyz; vCnN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = '#define CN_LAMPS ' + N_LAMPS + '\n' + FRAG_HEAD + sh.fragmentShader
      .replace('#include <lights_fragment_begin>', FRAG_LIGHT)
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\nradiance *= cnOcc;');
  };
  m.customProgramCacheKey = () => 'cnPbr';
  return m;
}

function captureCity(G, mats) {
  const scene = G.parent; if (!scene) return;
  const rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: false });
  const cam = new THREE.CubeCamera(0.5, 4000, rt), pm = new THREE.PMREMGenerator(renderer);
  cam.position.set(G.position.x, G.position.y + 22, G.position.z); scene.add(cam); cam.updateMatrixWorld(true);
  const hid = scene.children.filter(o => o !== G && o !== cam && o.visible && !o.isLight); for (const o of hid) o.visible = false;
  const gv = G.visible; G.visible = true;
  cam.update(renderer, scene);
  G.visible = gv; for (const o of hid) o.visible = true; scene.remove(cam);
  const env = pm.fromCubemap(rt.texture).texture; rt.dispose(); pm.dispose();
  for (const m of mats) { m.envMap = env; m.needsUpdate = true; }
}

export function lightCity(G, model) {
  G.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(G.matrixWorld).invert(), m4 = new THREE.Matrix4(), groups = new Map();
  model.traverse(o => {
    if (!o.isMesh) return;
    for (let p = o; p && p !== G; p = p.parent) if (!p.visible) return;
    const y = o.material, g = o.geometry.clone(), keep = ['position', 'normal', 'uv', 'color'];
    for (const k of Object.keys(g.attributes)) if (!keep.includes(k)) g.deleteAttribute(k);
    g.applyMatrix4(m4.multiplyMatrices(inv, o.matrixWorld));
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
    const lit = y.isMeshBasicMaterial && y.fog && y.blending !== THREE.AdditiveBlending;
    const sig = ['uv', 'color'].map(k => g.attributes[k] ? k + g.attributes[k].itemSize : '-').join(',');
    const key = [!!y.userData.glossy, y.type, y.map && y.map.uuid, y.matcap && y.matcap.uuid, y.color.getHex(), y.transparent, y.blending, y.depthWrite, y.alphaTest, y.polygonOffset, y.fog, y.vertexColors, o.renderOrder, sig].join('|');
    let e = groups.get(key); if (!e) groups.set(key, e = { mat: y, lit, order: o.renderOrder, geos: [] });
    e.geos.push(g);
  });
  G.remove(model);
  const out = [], casters = [];
  for (const e of groups.values()) {
    const geo = BufferGeometryUtils.mergeBufferGeometries(e.geos); for (const g of e.geos) g.dispose();
    if (!geo) continue;
    const mesh = new THREE.Mesh(geo, e.lit ? litMaterial(e.mat) : e.mat);
    mesh.renderOrder = e.order; mesh.matrixAutoUpdate = false; mesh.receiveShadow = e.lit;
    G.add(mesh); out.push(mesh);
    if (e.mat.fog && !e.mat.transparent && !e.mat.polygonOffset) casters.push(mesh);
  }
  G.updateMatrixWorld(true);
  bake(G, casters);
  G.updateMatrixWorld(true);
  cityLamps(G, out, casters);
  captureCity(G, out.filter(m => m.material.userData.cls).map(m => m.material));
  return out;
}

function bake(G, casters) {
  const box = new THREE.Box3(); for (const m of casters) box.expandByObject(m);
  const pc = G.position;
  const sbox = box.clone().intersect(new THREE.Box3(new THREE.Vector3(pc.x - 250, -1e4, pc.z - 250), new THREE.Vector3(pc.x + 250, 1e4, pc.z + 250)));
  const c = box.getCenter(new THREE.Vector3()), R = box.getSize(new THREE.Vector3()).length() / 2;
  const scn = new THREE.Scene();
  for (const m of casters) { const b = new THREE.Mesh(m.geometry); b.matrixAutoUpdate = false; b.matrix.copy(m.matrixWorld); scn.add(b); }
  const prev = renderer.getRenderTarget(), cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha();
  const sc = new THREE.OrthographicCamera(-R, R, R, -R, 0.1, 4 * R);
  sc.position.copy(c).addScaledVector(CN_SUN, 2 * R); sc.lookAt(c); sc.updateMatrixWorld(true);
  const pts = [], v = new THREE.Vector3();
  for (let i = 0; i < 8; i++) pts.push(v.set(i & 1 ? sbox.max.x : sbox.min.x, i & 2 ? sbox.max.y : sbox.min.y, i & 4 ? sbox.max.z : sbox.min.z).clone().applyMatrix4(sc.matrixWorldInverse));
  const lo = new THREE.Box3().setFromPoints(pts);
  Object.assign(sc, { left: lo.min.x - 1, right: lo.max.x + 1, bottom: lo.min.y - 1, top: lo.max.y + 1, near: -lo.max.z - 1, far: -lo.min.z + 1 }); sc.updateProjectionMatrix();
  const N = Math.min(4096, renderer.capabilities.maxTextureSize), shRT = new THREE.WebGLRenderTarget(N, N, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
  scn.overrideMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  renderer.setRenderTarget(shRT); renderer.setClearColor(0xffffff, 1); renderer.clear(); renderer.render(scn, sc);
  CN_BAKE.sh = shRT; CN_BAKE.cam = sc; U.cnSh.value = shRT.texture; U.cnShM.value.multiplyMatrices(sc.projectionMatrix, sc.matrixWorldInverse);
  U.cnShT.value = 1 / N; U.cnBias.value = 0.2 / (sc.far - sc.near);
  const hc = new THREE.OrthographicCamera(box.min.x - c.x - 4, box.max.x - c.x + 4, c.z - box.min.z + 4, c.z - box.max.z - 4, 0.1, box.max.y - box.min.y + 20);
  hc.position.set(c.x, box.max.y + 10, c.z); hc.up.set(0, 0, -1); hc.lookAt(c.x, box.min.y, c.z); hc.updateMatrixWorld(true);
  const y0 = box.min.y - 1, hRT = new THREE.WebGLRenderTarget(1024, 1024, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
  scn.overrideMaterial = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { y0: { value: y0 } },
    vertexShader: 'varying float vY; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vY = w.y; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: 'uniform float y0; varying float vY; void main() { gl_FragColor = vec4(vY - y0 + 1.0, 0.0, 0.0, 1.0); }' });
  renderer.setRenderTarget(hRT); renderer.setClearColor(0x000000, 1); renderer.clear(); renderer.render(scn, hc);
  U.cnH.value = hRT.texture; U.cnHM.value.multiplyMatrices(hc.projectionMatrix, hc.matrixWorldInverse); U.cnH0.value = y0 - 1;
  scn.overrideMaterial.dispose(); scn.overrideMaterial = null;
  renderer.setRenderTarget(prev); renderer.setClearColor(cc, ca);
}

const N_GLOW = 56, N_FILL = 56, N_WALL = 40, N_LAMPS = N_GLOW + N_FILL + N_WALL, CELL = 10, N_REAL = 4, FILL_STEP = 30, FILL_H = 11;
export const LAMPS = [];
const pix = new Map();
function texPixels(t) {
  const im = t && t.image; if (!im || !im.width) return null;
  let p = pix.get(im); if (p) return p;
  const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height;
  const g = cv.getContext('2d'); g.drawImage(im, 0, 0);
  p = { w: im.width, h: im.height, d: g.getImageData(0, 0, im.width, im.height).data, flip: t.flipY }; pix.set(im, p); return p;
}
function cityLamps(G, meshes, solids) {
  const cells = new Map(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), o = G.position;
  for (const m of meshes) {
    const y = m.material; if (y.blending !== THREE.AdditiveBlending) continue;
    const P = m.geometry.attributes.position, UV = m.geometry.attributes.uv, CO = m.geometry.attributes.color, I = m.geometry.index, px = texPixels(y.map);
    for (let i = 0; i < I.count; i += 3) {
      const i0 = I.getX(i), i1 = I.getX(i + 1), i2 = I.getX(i + 2);
      a.fromBufferAttribute(P, i0).applyMatrix4(m.matrixWorld); b.fromBufferAttribute(P, i1).applyMatrix4(m.matrixWorld); c.fromBufferAttribute(P, i2).applyMatrix4(m.matrixWorld);
      const cx = (a.x + b.x + c.x) / 3, cy = (a.y + b.y + c.y) / 3, cz = (a.z + b.z + c.z) / 3;
      if (Math.abs(cx - o.x) > 230 || Math.abs(cz - o.z) > 230 || cy - o.y > 90 || cy - o.y < -15) continue;
      const area = b.clone().sub(a).cross(c.clone().sub(a)).length() / 2; if (area < 1e-3) continue;
      let r = y.color.r, g = y.color.g, bl = y.color.b;
      if (px && UV) {
        let u = (UV.getX(i0) + UV.getX(i1) + UV.getX(i2)) / 3, v = (UV.getY(i0) + UV.getY(i1) + UV.getY(i2)) / 3;
        u -= Math.floor(u); v -= Math.floor(v); if (px.flip) v = 1 - v;
        const k = (Math.min(px.h - 1, v * px.h | 0) * px.w + Math.min(px.w - 1, u * px.w | 0)) * 4, al = px.d[k + 3] / 255;
        r *= px.d[k] / 255 * al; g *= px.d[k + 1] / 255 * al; bl *= px.d[k + 2] / 255 * al;
      }
      if (CO) { r *= (CO.getX(i0) + CO.getX(i1) + CO.getX(i2)) / 3; g *= (CO.getY(i0) + CO.getY(i1) + CO.getY(i2)) / 3; bl *= (CO.getZ(i0) + CO.getZ(i1) + CO.getZ(i2)) / 3; }
      const e = (r + g + bl) / 3 * Math.min(area, 40); if (e < 1e-3) continue;
      const key = Math.floor(cx / CELL) + ',' + Math.floor(cy / CELL) + ',' + Math.floor(cz / CELL);
      let q = cells.get(key); if (!q) cells.set(key, q = { x: 0, y: 0, z: 0, r: 0, g: 0, b: 0, e: 0 });
      q.x += cx * e; q.y += cy * e; q.z += cz * e; q.r += r * Math.min(area, 40); q.g += g * Math.min(area, 40); q.b += bl * Math.min(area, 40); q.e += e;
    }
  }
  const all = [...cells.values()].sort((p, q) => q.e - p.e).slice(0, N_GLOW);
  LAMPS.length = 0;
  for (const q of all) {
    const mx = Math.max(q.r, q.g, q.b, 1e-6), f = Math.sqrt(q.e / all[0].e), k = 0.5 + 0.7 * f;
    LAMPS.push({ p: new THREE.Vector3(q.x / q.e, q.y / q.e, q.z / q.e), c: new THREE.Color(q.r / mx * k, q.g / mx * k, q.b / mx * k), rad: 7 + 9 * f, e: q.e });
  }
  const rc = new THREE.Raycaster(), dn = new THREE.Vector3(0, -1, 0), fill = [];
  for (let x = -6; x <= 6; x++) for (let z = -6; z <= 6; z++) {
    const px = o.x + x * FILL_STEP + (z & 1) * FILL_STEP / 2, pz = o.z + z * FILL_STEP;
    rc.set(new THREE.Vector3(px, o.y + 150, pz), dn); rc.far = 200;
    let last = Infinity;
    for (const h of rc.intersectObjects(solids, false)) {
      if (!h.face || last - h.point.y < FILL_H + 2) continue;
      const n = h.face.normal.clone().transformDirection(h.object.matrixWorld); if (Math.abs(n.y) < 0.7) continue;
      if (h.point.y - o.y < -10) continue;
      fill.push({ p: h.point.clone().setY(h.point.y + FILL_H), d: Math.hypot(px - o.x, pz - o.z) }); last = h.point.y;
    }
  }
  fill.sort((p, q) => p.d - q.d);
  for (const f of fill.slice(0, N_FILL)) LAMPS.push({ p: f.p, c: new THREE.Color(1.0, 0.86, 0.68).multiplyScalar(0.42), rad: 36, fill: true });
  const wall = [], dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (const f of fill.slice(0, N_FILL)) for (const [dx, dz] of dirs) {
    rc.set(f.p, new THREE.Vector3(dx, 0, dz)); rc.far = 28;
    const h = rc.intersectObjects(solids, false)[0]; if (!h || !h.face) continue;
    const n = h.face.normal.clone().transformDirection(h.object.matrixWorld); if (Math.abs(n.y) > 0.3) continue;
    if (n.x * dx + n.z * dz > 0) n.negate();
    const p = h.point.clone().addScaledVector(n, 3); p.y += 5;
    if (wall.some(w => w.p.distanceToSquared(p) < 15 * 15)) continue;
    wall.push({ p, d: f.d });
  }
  wall.sort((p, q) => p.d - q.d);
  for (const w of wall.slice(0, N_WALL)) LAMPS.push({ p: w.p, c: new THREE.Color(0.8, 0.9, 1.0).multiplyScalar(0.55), rad: 22, fill: true, wall: true });
  U.cnLP.value = []; U.cnLC.value = [];
  for (let i = 0; i < N_LAMPS; i++) {
    const L = LAMPS[i]; U.cnLP.value.push(L ? new THREE.Vector4(L.p.x, L.p.y, L.p.z, L.rad) : new THREE.Vector4(0, -1e4, 0, 0)); U.cnLC.value.push(L ? L.c : new THREE.Color(0, 0, 0));
  }
  if (!G.userData.lampReal) G.userData.lampReal = Array.from({ length: N_REAL }, () => { const l = new THREE.PointLight(0xffffff, 0, 10, 2); G.add(l); return l; });
}
let pickT = 0;
export function cityLampsFrame(G, t) {
  const R = G.userData.lampReal; if (!R || !LAMPS.length || t - pickT < 0.5 && t >= pickT) return;
  pickT = t;
  const near = LAMPS.map(L => [L, L.p.distanceToSquared(camera.position)]).sort((p, q) => p[1] - q[1]).slice(0, R.length);
  R.forEach((l, i) => { const L = near[i] && near[i][0]; if (!L) { l.intensity = 0; return; }
    l.position.copy(L.p).sub(G.position); l.color.copy(L.c); l.distance = L.rad * 1.2; l.intensity = 2.2 * U.cnLampK.value; });
}
