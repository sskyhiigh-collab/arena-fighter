import * as THREE from 'three';
import { scene } from '../core/renderer.js';

export const lam = c => new THREE.MeshLambertMaterial({ color: c });
export function part(geo, mat, parent, x, y, z) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; }
export function joint(parent, x, y, z, order) { const g = new THREE.Group(); g.position.set(x, y, z); if (order) g.rotation.order = order; parent.add(g); return g; }
export const ico = (r, d = 1) => new THREE.IcosahedronGeometry(r, d);
const SHIELD_GEO = new THREE.SphereGeometry(0.85, 48, 32);
export function shieldMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { col: { value: new THREE.Color(0x8fe3ff) }, t: { value: 0 }, hp: { value: 1 }, a: { value: 1 } },
    vertexShader: `
      varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - wp.xyz); vP = position;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `
      uniform vec3 col; uniform float t; uniform float hp; uniform float a;
      varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main() {
        float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
        float rim = pow(f, 2.6), edge = pow(f, 7.0);
        vec3 p = normalize(vP);
        float sh = 0.5 + 0.5 * sin(p.x * 5.0 + p.y * 3.0 + t * (1.6 + (1.0 - hp) * 4.0)) * sin(p.z * 4.0 - p.y * 5.0 - t * 1.3);
        float s = a * (0.75 + 0.25 * hp);
        vec3 c = mix(col * (1.15 + 0.25 * sh), vec3(1.0), clamp(edge * 1.2 + 0.15 * sh * rim, 0.0, 1.0));
        float al = (0.16 + 0.07 * sh) + rim * 0.62 + edge * 0.3;
        gl_FragColor = vec4(c, clamp(al * s, 0.0, 0.95));
      }`,
    transparent: true, depthWrite: false, side: THREE.FrontSide,
  });
}
export const FIELD_UD = {};
export let fRoot, J, shieldMesh, BAG, BODY;
export function bindBody(b) { BODY = b; ({ fRoot, J, shieldMesh, BAG } = b); }
let bagParts = null; const bags = [], HIP_Y = 0.62, BAG_K = 1.2 * 1.56 / 16.5;
function fill(g) { for (const [geo, mat, y] of bagParts) { const m = part(geo, mat, g, 0, y - HIP_Y, 0); m.scale.setScalar(BAG_K); m.userData.glb = true; } }
export function fillBags(model, brighten) {
  const box = new THREE.Box3().setFromObject(model); bagParts = [];
  model.traverse(o => { if (!o.isMesh) return; const mat = o.material.clone(); mat.skinning = false; brighten(mat); bagParts.push([o.geometry, mat, -box.min.y * BAG_K]); });
  for (const g of bags) fill(g);
}
export function makeBody() {
  const fRoot = new THREE.Group(); fRoot.visible = false; scene.add(fRoot);
  const J = {};
  J.hips = joint(fRoot, 0, HIP_Y, 0, 'YXZ');
  J.torso = joint(J.hips, 0, 0.04, 0, 'YXZ');
  J.head = joint(J.torso, 0, 0.52, 0, 'YXZ');
  for (const [side, k] of [[1, 'L'], [-1, 'R']]) {
    const sh = J['sh' + k] = joint(J.torso, side * 0.31, 0.4, 0, 'ZXY'), el = J['el' + k] = joint(sh, 0, -0.21, 0);
    J['fist' + k] = joint(el, 0, -0.2, 0);
    const hp = J['hip' + k] = joint(J.hips, side * 0.13, -0.02, 0, 'ZXY'), kn = J['kn' + k] = joint(hp, 0, -0.24, 0);
    J['foot' + k] = joint(kn, 0, -0.3, 0);
  }
  J.tipR = new THREE.Object3D(); J.tipR.position.set(0, -0.97, 0.1); J.fistR.add(J.tipR);
  const BAG = new THREE.Group(); J.hips.add(BAG); bags.push(BAG); if (bagParts) fill(BAG);
  const shieldMesh = new THREE.Mesh(SHIELD_GEO, shieldMaterial());
  shieldMesh.position.y = 0.85; shieldMesh.visible = false; shieldMesh.renderOrder = 5; fRoot.add(shieldMesh);

  return { fRoot, J, shieldMesh, BAG };
}
bindBody(makeBody());
