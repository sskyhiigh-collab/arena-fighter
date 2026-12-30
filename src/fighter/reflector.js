import { S } from '../state.js';
import { FT } from './state.js';
import { fRoot } from './body.js';
import { fxLoad, killFx, spawnFx } from './meleefx.js';
import { jointWorld } from './rig.js';
import * as THREE from 'three';
import { camera } from '../core/renderer.js';

const FX = 'models/fox-effects.glb', _p = new THREE.Vector3(), _q = new THREE.Quaternion();
fxLoad(FX);
export function reflectorRender(dt) {
  const U = fRoot.userData, on = (FT.state === 'attack' || FT.state === 'aerial') && !!(FT.move && FT.move.tick && FT.move.tick.field);
  const n = on ? FT.moveName || '' : '';
  if (!S.GLB.ready) return;
  const s = S.GLB.model.scale.x / fRoot.scale.x;
  if (n !== U.rfN) {
    const prev = U.rfN || '';
    if (/^dspecial(Air)?$/.test(n)) U.rfS = spawnFx(FX, 1, { parent: fRoot, s });
    const held = /^dspecial(Loop|Hit)(Air)?$/;
    if (held.test(n) && !held.test(prev) && !U.rfL) U.rfL = spawnFx(FX, 0, { parent: fRoot, s, loop: true });
    if (!held.test(n) && U.rfL) { killFx(U.rfL); U.rfL = null; }
    if (/^dspecialHit(Air)?$/.test(n)) U.rfH = spawnFx(FX, 2, { parent: fRoot, s });
    U.rfN = n;
  }
  jointWorld('hips', _p); fRoot.updateMatrixWorld(); fRoot.worldToLocal(_p);
  fRoot.getWorldQuaternion(_q).invert().multiply(camera.quaternion);
  for (const k of ['rfS', 'rfL', 'rfH']) if (U[k] && U[k].outer.parent) { U[k].outer.position.copy(_p); if (k !== 'rfS') U[k].outer.quaternion.copy(_q); }
}
