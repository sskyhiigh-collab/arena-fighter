import * as THREE from 'three';
import { FT } from '../fighter/state.js';
import { XK, boltModel, gearHit, ssDir } from '../fighter/projectiles.js';
import { targets, touches } from '../fighter/targets.js';
import { sphereVsWorld } from '../world/collision.js';
import { sfxAt } from '../core/audio.js';
import { S } from '../state.js';
import { GUNS } from './arena.js';
import { sysFx } from '../fighter/ultfx.js';

export const AXE = 50, BALL = 51;
export const AXE_GLB = 'models/ike-hand-axe.glb';
const AXE_SCALE = 0.095;
const AXE_OUT = 22, AXE_CATCH = 1.1, AXE_R = 0.6, AXE_BACK = 1.8;
const AXE_HOME = 0.025, AXE_SEEK = 30, AXE_CONE = 0.6;
const BALL_R = 0.3, BALL_BOUNCES = 4, BALL_G = 0.008, BALL_E = 0.75;
const BALL_DROP = 0.24, BALL_MIN = 4;
const bit = T => 1 << (((T.slot ?? 29) | 0) % 30);
const gone = b => { b.life = 0; b.m.visible = false; };
const v3 = new THREE.Vector3(), home = new THREE.Vector3(), want = new THREE.Vector3(), seek = new THREE.Vector3();
const reach = r => r + 0.3 + (S.arena ? 0.25 : 0);
function hitAlong(b, r) {
  const n = Math.max(1, Math.ceil(b.vel.length() / 0.2));
  for (let k = 1; k <= n; k++) {
    v3.lerpVectors(b.prev, b.pos, k / n);
    const T = targets().find(T => !(b.st & bit(T)) && touches(T, v3, r));
    if (T) return T;
  }
  return null;
}

XK[AXE] = {
  tick(b) {
    b.prev.copy(b.pos); b.t++;
    if (b.c === 0) {
      b.vel.multiplyScalar(0.955);
      const sp = b.vel.length(); let best = null, bd = AXE_SEEK;
      for (const T of targets()) {
        seek.set(T.pos.x - b.pos.x, T.pos.y + 1 - b.pos.y, T.pos.z - b.pos.z); const d = seek.length();
        if (d < bd && d > 1e-3 && seek.dot(b.vel) > AXE_CONE * d * sp) { bd = d; best = T; }
      }
      if (best && sp > 1e-4) {
        seek.set(best.pos.x - b.pos.x, best.pos.y + 1 - b.pos.y, best.pos.z - b.pos.z).setLength(sp);
        b.vel.lerp(seek, AXE_HOME).setLength(sp);
      }
      if (b.t >= AXE_OUT) { b.c = 1; b.st = 0; }
    } else {
      home.set(FT.pos.x, FT.pos.y + 1.1, FT.pos.z);
      want.subVectors(home, b.pos); const d = want.length();
      if (d < AXE_CATCH && b.t > 6) {
        gone(b);
        if (FT.gunOf === 'ike' && !FT.dead) { if (!(FT.ammo > 0) && FT.res > 0) { FT.ammo = 1; FT.res--; } FT.reloadT = 0; sfxAt('aReload', FT.pos, 0.4, 1.4); }
        return;
      }
      const sp = Math.min(AXE_BACK, 0.4 + 0.05 * (b.t - AXE_OUT));
      b.vel.lerp(want.multiplyScalar(sp / Math.max(d, 1e-3)), 0.3);
    }
    b.pos.add(b.vel);
    if (--b.life <= 0) { gone(b); return; }
    if (b.c === 0) {
      let wall = false;
      sphereVsWorld(b.pos, 0.3, (nx, ny, nz, pen) => { wall = true; b.pos.x += nx * pen; b.pos.y += ny * pen; b.pos.z += nz * pen; });
      if (wall) { b.c = 1; b.st = 0; b.t = Math.max(b.t, AXE_OUT); }
    }
    const T = hitAlong(b, reach(AXE_R));
    if (T) { b.st |= bit(T); gearHit(T, b, { dmg: b.d, a: 45, bkb: 30, kbg: 55, el: 'slash', snd: 'sword', dir: ssDir(b.vel) }); }
  },
  render(b, alpha) {
    const o = boltModel(b, AXE_GLB); if (!o) return;
    o.visible = true; o.scale.setScalar(AXE_SCALE);
    o.rotation.set(0, Math.atan2(b.vel.x, b.vel.z) + Math.PI / 2 + (b.c ? Math.PI : 0), (b.t + alpha) * 0.55, 'YXZ');
  },
};

const ballGeo = new THREE.SphereGeometry(BALL_R, 14, 10), ballMat = new THREE.MeshLambertMaterial({ color: 0xd8342c });
const heldGeo = new THREE.SphereGeometry(0.11, 14, 10);
export const ballMesh = () => { const m = new THREE.Mesh(heldGeo, ballMat); m.castShadow = true; return m; };
XK[BALL] = {
  tick(b) {
    b.prev.copy(b.pos); b.t++;
    b.vel.y -= BALL_G;
    if (--b.life <= 0) { gone(b); return; }
    let hit = false;
    b.d = Math.max(BALL_MIN, b.d - BALL_DROP * b.vel.length());
    const n = Math.max(1, Math.ceil(b.vel.length() / (BALL_R * 0.8)));
    for (let k = 0; k < n; k++) {
      b.pos.addScaledVector(b.vel, 1 / n);
      sphereVsWorld(b.pos, BALL_R, (nx, ny, nz, pen) => {
        b.pos.x += nx * pen; b.pos.y += ny * pen; b.pos.z += nz * pen;
        const vn = b.vel.x * nx + b.vel.y * ny + b.vel.z * nz;
        if (vn < 0) { const k = (1 + BALL_E) * vn; b.vel.x -= k * nx; b.vel.y -= k * ny; b.vel.z -= k * nz; hit = true; }
      });
    }
    if (hit) {
      if (++b.c > BALL_BOUNCES || b.vel.lengthSq() < 0.0025) { sysFx('sys_erace_smoke', b.pos, { s: 0.25 }); gone(b); return; }
      sfxAt('aCoconut', b.pos, 0.25, 1.8);
    }
    const T = hitAlong(b, reach(BALL_R));
    if (T) {
      b.st |= bit(T); gearHit(T, b, { dmg: Math.round(b.d * 10) / 10, a: 361, bkb: 16, kbg: 30, el: 'normal', snd: 'punch', dir: ssDir(b.vel) });
      b.vel.set(-b.vel.x * 0.35, 0.1, -b.vel.z * 0.35); b.c++;
    }
  },
  render(b) { b.m.geometry = ballGeo; b.m.material = ballMat; b.m.scale.setScalar(1); b.m.rotation.x += 0.3; },
};
GUNS.littlemac.make = GUNS['littlemac-ult'].make = ballMesh;
