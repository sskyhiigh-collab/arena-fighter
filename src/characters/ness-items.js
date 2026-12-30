import * as THREE from 'three';
import { S } from '../state.js';
import { FT } from '../fighter/state.js';
import { IN, held } from '../core/input.js';
import { XK, freeBolt, boltModel, hitsWall, gearHit, ssDir, MUm, SHOTS } from '../fighter/projectiles.js';
import { arenaAimDir } from '../arena/arena.js';
import { targets, touches } from '../fighter/targets.js';
import { groundAt } from '../world/collision.js';
import { npcPoint } from '../arena/world.js';
import { camera } from '../core/renderer.js';
import { NESS_PKFLASH_ANIM } from './ness-pkflash-anim.js';
import { NESS_PKTHUNDER_ANIM } from './ness-pkthunder-anim.js';
import { sysFx, spawnExplosion } from '../fighter/ultfx.js';

export const FLASH = 30, FLASH_BLAST = 31, FIRE = 32, PILLAR = 33, BALL = 34, TRAIL = 35;
const GLB = { flash: 'models/ness-pkflash.glb', blast: 'models/ness-pkflash-explode.glb', fire: 'models/ness-pkfire.glb', pillar: 'models/ness-pkfire-pillar.glb', ball: 'models/ness-pkthunder.glb', trail: 'models/ness-pkthunder-trail.glb' };
const v3 = new THREE.Vector3(), v4 = new THREE.Vector3(), _q = new THREE.Quaternion(), YAX = new THREE.Vector3(0, 1, 0);
const bit = T => 1 << (((T.slot ?? 29) | 0) % 30);
const gone = b => { b.life = 0; b.m.visible = false; };
const reach = sz => sz * MUm + 0.42 + (S.arena ? 0.25 : 0);
const floorAt = p => groundAt(p.x, p.z, p.y + 0.2, p.y - 0.05);
const blocked = (p, v) => floorAt(p) != null || S.arena && (hitsWall(p) || npcPoint(p, 0.2, v));
const glow = add => o => o.traverse(m => {
  if (!m.isMesh) return; m.frustumCulled = false;
  m.material = new THREE.MeshBasicMaterial({ map: m.material.map, skinning: !!m.isSkinnedMesh, transparent: true, alphaTest: add ? 0 : 0.3, depthWrite: !add, side: THREE.DoubleSide, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });
});
const show = (b, k, s, add = true) => { const o = boltModel(b, GLB[k], glow(add)); if (o) { o.visible = true; o.scale.setScalar(s); } return o; };
export const boltIndex = b => SHOTS.bolts.indexOf(b);
const _e = new THREE.Euler(0, 0, 0, 'ZYX'), _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), ZAX = new THREE.Vector3(0, 0, 1);
function artPose(o, A, BB, st, f) {
  const J = o.userData.artJ || (o.userData.artJ = A.bind.map((_, i) => o.getObjectByName('joint_' + String(i).padStart(2, '0'))));
  const S0 = A.states[st] || A.states[0], fr = Math.max(0, f | 0), rz = [];
  A.bind.forEach((b, i) => {
    const j = J[i]; if (!j) return;
    const tr = S0.joints[i] || {}, v = (ty, x) => { const k = tr[ty]; return k == null ? x : typeof k === 'number' ? k : k[Math.min(fr, k.length - 1)]; };
    j.position.set(v(5, b.t[0]), v(6, b.t[1]), v(7, b.t[2]));
    rz[i] = v(3, b.r[2]); j.quaternion.setFromEuler(_e.set(v(1, b.r[0]), v(2, b.r[1]), rz[i]));
    if (v(12, 1) < 0.5) j.scale.setScalar(1e-4); else j.scale.set(v(8, b.s[0]), v(9, b.s[1]), v(10, b.s[2]));
  });
  for (const [i, kind] of BB) {
    const j = J[i]; if (!j || !j.parent) continue;
    j.parent.updateWorldMatrix(true, false); j.parent.getWorldQuaternion(_qa).invert();
    _qb.copy(camera.quaternion); if (kind === 4) _qb.multiply(_qa.clone().identity().setFromAxisAngle(ZAX, rz[i]));
    j.quaternion.copy(_qa.multiply(_qb));
  }
}
const FLASH_BB = [[1, 1], [3, 4], [4, 4], [5, 4], [6, 4], [7, 4], [8, 4], [9, 4]], BALL_BB = [[1, 4], [2, 1], [3, 4], [4, 4], [5, 4], [6, 4]];
function hitArea(b, h, r, from) {
  for (const T of targets()) {
    const k = bit(T); if (b.st & k || !touches(T, b.pos, r)) continue;
    b.st |= k; gearHit(T, b, { dmg: h.dmg, a: h.a, kbg: h.kbg, bkb: h.bkb, wdsk: 0, el: h.el, dir: ssDir(from ? v4.subVectors(T.pos, from) : b.vel) });
  }
}
function sweep(b, r) {
  const n = Math.max(1, Math.ceil(b.vel.length() / 0.25)), ts = targets();
  for (let k = 1; k <= n; k++) { v3.lerpVectors(b.prev, b.pos, k / n); const T = ts.find(T => touches(T, v3, r)); if (T) return T; if (blocked(v3, b.vel)) return 'wall'; }
  return null;
}

export function spawnFlash(at) {
  const b = freeBolt(); if (!b) return null;
  const a = (90 + 3 * 1) * Math.PI / 180, h = Math.cos(a) * 1.2 * MUm;
  b.pos.copy(at); b.prev.copy(at); b.vel.set(Math.sin(FT.yaw) * h, Math.sin(a) * 1.2 * MUm, Math.cos(FT.yaw) * h);
  b.life = 120; b.h = FLASH; b.c = 0; b.st = 0; b.d = 0; b.t = 0; b.m.visible = true;
  return b;
}
export const flashScale = b => 0.3 + 1.4 * Math.min(1, (b.c || 0) / 100);
function flashBlast(b) {
  const c = b.c || 0, s = flashScale(b);
  b.h = FLASH_BLAST; b.life = 20; b.t = 0; b.st = 0; b.d = c; b.c = s; b.vel.set(0, 0, 0);
  spawnExplosion(b.pos, 0.6 * s);
}
XK[FLASH] = {
  tick(b) {
    b.prev.copy(b.pos); b.t++;
    if (b.st === 0 && b.c < 100) b.c++;
    if (b.st === 1) { b.vel.set(0, 0, 0); if (--b.d <= 2) flashBlast(b); return; }
    if (b.st === 2) { if (--b.d <= 0) gone(b); return; }
    if (IN.mag > 0.2) {
      b.vel.x += IN.x / IN.mag * 0.01 * MUm; b.vel.z += IN.z / IN.mag * 0.01 * MUm;
      const h = Math.hypot(b.vel.x, b.vel.z), cap = 2 * MUm; if (h > cap) { b.vel.x *= cap / h; b.vel.z *= cap / h; }
    }
    b.vel.y = Math.max(b.vel.y - 0.02 * MUm, -2 * MUm);
    b.pos.add(b.vel);
    if (blocked(b.pos, b.vel)) { b.pos.copy(b.prev); b.vel.set(0, 0, 0); b.st = 2; b.d = 16; sysFx('sys_erace_smoke', b.pos, { s: 0.4 }); return; }
    if (--b.life <= 0) flashBlast(b);
  },
  render(b) {
    const o = show(b, 'flash', MUm * flashScale(b)); if (!o) return;
    artPose(o, NESS_PKFLASH_ANIM, FLASH_BB, b.st, b.st === 0 ? b.t % 32 : b.st === 1 ? 20 - b.d : 16 - b.d);
  },
};
XK[FLASH_BLAST] = {
  tick(b) {
    b.prev.copy(b.pos); b.t++;
    if (b.t <= 4) hitArea(b, { dmg: Math.round(1 + 0.35 * b.d), a: 70, kbg: 70, bkb: 20, el: 'electric' }, reach(2150 / 255 * b.c), b.pos);
    if (--b.life <= 0) gone(b);
  },
  render(b, alpha) { const o = show(b, 'blast', MUm * b.c * Math.min(1, (b.t + alpha) / 6)); if (o) o.rotation.y = (b.t + alpha) * 0.08; },
};

export function spawnFire(at, dir, sp) {
  const b = freeBolt(); if (!b) return null;
  b.pos.copy(at); b.prev.copy(at); b.vel.copy(dir).multiplyScalar(sp * MUm);
  b.life = 20; b.h = FIRE; b.st = 0; b.d = 0; b.c = 0; b.t = 0; b.m.visible = true;
  return b;
}
function pillar(b, at) { b.h = PILLAR; b.pos.copy(at); b.pos.y += 3 * MUm; b.prev.copy(b.pos); b.vel.set(0, 0, 0); b.life = 100; b.t = 0; b.st = 0; }
XK[FIRE] = {
  tick(b) {
    b.prev.copy(b.pos); b.t++; b.pos.add(b.vel);
    const T = sweep(b, reach(550 / 255));
    if (T === 'wall') { const g = floorAt(v3); if (g != null && b.vel.y <= 0) { v3.y = g.y ?? g; pillar(b, v3); } else gone(b); return; }
    if (T) { gearHit(T, b, { dmg: 2, a: 80, kbg: 50, bkb: 40, wdsk: 0, el: 'fire', dir: ssDir(b.vel) }); pillar(b, v3.copy(T.pos).setY(T.pos.y + 0.3)); return; }
    if (--b.life <= 0) gone(b);
  },
  render(b) { const o = show(b, 'fire', MUm); if (o) o.rotation.set(0, Math.atan2(b.vel.x, b.vel.z), 0); },
};
XK[PILLAR] = {
  tick(b) {
    b.prev.copy(b.pos); b.t++;
    const g = groundAt(b.pos.x, b.pos.z, b.pos.y + 0.1, b.pos.y - 0.5);
    if (g == null) { b.vel.y = Math.max(b.vel.y - 0.01 * MUm, -0.8 * MUm); b.pos.add(b.vel); } else b.vel.y = 0;
    if (b.t <= 2) hitArea(b, { dmg: 3, a: 90, kbg: 100, bkb: 10, el: 'fire' }, reach(700 / 255), b.pos);
    else { if ((b.t - 3) % 9 === 0) b.st = 0; if ((b.t - 3) % 9 < 2) hitArea(b, { dmg: 2, a: 93, kbg: 50, bkb: 24, el: 'fire' }, reach(1400 / 255), b.pos); }
    if (--b.life <= 0) gone(b);
  },
  render(b, alpha) { const o = show(b, 'pillar', MUm); if (o) { o.rotation.y = (b.t + alpha) * 0.3; o.scale.y = MUm * (0.9 + 0.1 * Math.sin((b.t + alpha) * 0.9)); } },
};

export function spawnBall(at) {
  const b = freeBolt(); if (!b) return null;
  b.pos.copy(at); b.prev.copy(at); b.vel.set(0, 2 * MUm, 0);
  b.life = 120; b.h = BALL; b.st = 0; b.d = 0; b.c = 0; b.t = 0; b.m.visible = true;
  return b;
}
const SIX = Math.PI / 30, _a = new THREE.Vector3();
function steer(b) {
  let ok = false;
  if (S.arena) ok = !!arenaAimDir(b.pos, _a);
  else {
    const up = held('upMod') ? 1 : held('crouch') ? -1 : 0;
    _a.set(IN.mag > 0.25 ? IN.x : 0, up, IN.mag > 0.25 ? IN.z : 0); ok = _a.length() >= 0.5;
  }
  if (!ok) return;
  _a.normalize(); v3.copy(b.vel).normalize();
  const ang = Math.acos(Math.max(-1, Math.min(1, v3.dot(_a)))); if (ang < 1e-4) return;
  const turn = ang >= Math.PI / 4 ? SIX : ang / 7.5;
  v4.crossVectors(v3, _a); if (v4.lengthSq() < 1e-8) v4.copy(YAX).cross(v3).normalize(); else v4.normalize();
  v3.applyQuaternion(_q.setFromAxisAngle(v4, Math.min(turn, ang)));
  b.vel.copy(v3).multiplyScalar(2 * MUm);
}
const trailOf = (bi) => SHOTS.bolts.filter(t => t.life > 0 && t.h === TRAIL && t.d === bi).sort((p, q) => q.c - p.c);
export function killBall(b) {
  const bi = boltIndex(b); for (const t of trailOf(bi)) gone(t);
  sysFx('sys_erace_smoke', b.pos, { s: 0.4 }); gone(b);
}
XK[BALL] = {
  tick(b) {
    const bi = boltIndex(b), segs = trailOf(bi);
    for (const t of segs) {
      const lead = t.c === 1 ? b : segs.find(s => s.c === t.c - 1) || b;
      t.prev.copy(t.pos); t.pos.copy(lead.prev);
    }
    if (b.t % 2 === 0 && b.t <= 10) {
      const t = freeBolt(); if (t) { t.pos.copy(b.pos); t.prev.copy(b.pos); t.vel.set(0, 0, 0); t.life = 999; t.h = TRAIL; t.d = bi; t.c = b.t / 2 + 1; t.st = 0; t.t = 0; t.m.visible = true; }
    }
    b.prev.copy(b.pos); b.t++;
    steer(b); b.pos.add(b.vel);
    const T = sweep(b, reach(1024 / 255));
    if (T && T !== 'wall') gearHit(T, b, { dmg: 8, a: 110, kbg: 50, bkb: 70, wdsk: 0, el: 'electric', dir: ssDir(b.vel) });
    if (T || --b.life <= 0) killBall(b);
  },
  render(b) { const o = show(b, 'ball', MUm); if (o) { o.quaternion.setFromUnitVectors(YAX, v3.copy(b.vel).normalize()); artPose(o, NESS_PKTHUNDER_ANIM, BALL_BB, 0, b.t % 15); } },
};
XK[TRAIL] = {
  tick(t) {
    const B = SHOTS.bolts[t.d];
    if (!B || B.life <= 0 || B.h !== BALL) { gone(t); return; }
    t.t++; hitArea(t, { dmg: 1, a: 80, kbg: 40, bkb: 4, el: 'electric' }, reach(512 / 255), t.pos);
  },
  render(t, alpha) { const o = show(t, 'trail', MUm * (1 - 0.08 * (t.c - 1))); if (o) o.rotation.y = (t.t + alpha) * 0.4; },
};
