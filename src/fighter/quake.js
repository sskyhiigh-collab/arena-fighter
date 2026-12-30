import * as THREE from 'three';
import { onPtclFrame } from './ptcl.js';
let ANIMS = null;
fetch('models/effects/quakes.json').then(r => r.json()).then(j => { ANIMS = j.anims; }).catch(() => {});
const live = [];
const off = { x: 0, y: 0 };
export function requestQuake(kind) { if (ANIMS && ANIMS[kind]) live.push({ k: kind, t: 0 }); }
onPtclFrame(() => {
  off.x = off.y = 0;
  for (let i = 0; i < live.length; i++) {
    const q = live[i], [X, Y] = ANIMS[q.k];
    if (q.t >= X.length) { live.splice(i--, 1); continue; }
    off.x = X[q.t]; off.y = Y[q.t]; q.t++;
  }
});
const _r = new THREE.Vector3(), _u = new THREE.Vector3(), _d = new THREE.Vector3();
export function quakeOn(camera, focus) {
  if (!off.x && !off.y) return false;
  const dist = focus ? camera.position.distanceTo(focus) : 10;
  const px = dist * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / 240;
  _r.setFromMatrixColumn(camera.matrixWorld, 0); _u.setFromMatrixColumn(camera.matrixWorld, 1);
  _d.copy(_r).multiplyScalar(off.x * 10 * px).addScaledVector(_u, off.y * 10 * px);
  camera.position.add(_d); camera.updateMatrixWorld(); return true;
}
export function quakeOff(camera) { camera.position.sub(_d); camera.updateMatrixWorld(); }
