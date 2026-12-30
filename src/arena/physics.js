import * as THREE from 'three';
import { TA, triCount } from '../world/collision.js';

const K = 60, GRAV = 0.016 * K * K, REACH = 320;
const WHEEL = { len: 0.4, sag: 0.12, stiff: 90, comp: 10, relax: 12 };
let R = null, loading = null, failed = false, P = null;
export function physLoad() {
  if (R || loading) return;
  loading = import('rapier').then(async m => { const L = m.default && m.default.World ? m.default : m; await L.init(); R = L; })
    .catch(e => { failed = true; console.warn('Rapier could not load: vehicles use the simple physics', e); });
}
export const physReady = () => !!R || failed || !loading;
export function physStop() { if (P) { try { P.w.free(); } catch (e) {} } P = null; }
export const PH = { off: false };
export const physOn = () => !!R && !PH.off;

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _F = new THREE.Vector3(), _X = new THREE.Vector3(), _U = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
function build(vehicles, props) {
  physStop();
  const w = new R.World({ x: 0, y: -GRAV, z: 0 }); w.timestep = 1 / K;
  const c = _a.set(0, 0, 0), all = [...vehicles, ...props]; for (const o of all) c.add(o.sp.at); c.divideScalar(all.length);
  const vs = [];
  for (let i = 0; i < triCount; i++) { const o = i * 12; if (Math.abs(TA[o] - c.x) < REACH && Math.abs(TA[o + 2] - c.z) < REACH) for (let k = 0; k < 9; k++) vs.push(TA[o + k]); }
  if (vs.length) w.createCollider(R.ColliderDesc.trimesh(new Float32Array(vs), new Uint32Array(vs.length / 3).map((_, i) => i)).setFriction(0.8));
  P = { w, ta: TA, veh: new Map(), prop: new Map() };
  for (const V of vehicles) {
    const D = V.def, b = w.createRigidBody(R.RigidBodyDesc.dynamic().setCanSleep(false).setCcdEnabled(true)), m = D.hl * D.hw * 400;
    const lo = 0.42, hy = (D.top - lo) / 2, r = Math.min(0.32, hy * 0.9), hx = D.hw * 0.9, hz = D.hl * 0.95;
    w.createCollider(R.ColliderDesc.roundCuboid(hx - r, hy - r, hz - r, r).setTranslation(0, lo + hy, 0).setFriction(0).setFrictionCombineRule(R.CoefficientCombineRule.Min).setRestitution(0.25)
      .setMassProperties(m, { x: 0, y: 0.35 - lo - hy, z: 0 }, { x: m * hz * hz / 3, y: m * (hz * hz + hx * hx) / 3, z: m * hx * hx / 2 }, { x: 0, y: 0, z: 0, w: 1 }), b);
    const vc = w.createVehicleController(b); vc.indexUpAxis = 1; vc.setIndexForwardAxis = 2;
    [[1, 1], [-1, 1], [1, -1], [-1, -1]].forEach(([x, z], i) => {
      vc.addWheel({ x: x * D.hw * 0.85, y: D.wheelR + WHEEL.len - WHEEL.sag, z: z * D.hl * 0.72 }, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, WHEEL.len, D.wheelR);
      vc.setWheelSuspensionStiffness(i, WHEEL.stiff); vc.setWheelSuspensionCompression(i, WHEEL.comp); vc.setWheelSuspensionRelaxation(i, WHEEL.relax);
      vc.setWheelMaxSuspensionTravel(i, WHEEL.len); vc.setWheelMaxSuspensionForce(i, m * GRAV * 4); vc.setWheelFrictionSlip(i, 0); vc.setWheelSideFrictionStiffness(i, 0);
    });
    P.veh.set(V, { b, vc });
  }
  for (const B of props) {
    const D = B.D, b = w.createRigidBody(R.RigidBodyDesc.dynamic().setAngularDamping(0.6).setLinearDamping(0.15).setCcdEnabled(true));
    w.createCollider((B.kind === 'drum' ? R.ColliderDesc.cylinder(D.h, D.r) : R.ColliderDesc.cuboid(D.r, D.h, D.r)).setMass(D.mass).setFriction(0.6).setRestitution(0.15), b);
    P.prop.set(B, { b });
  }
}
const off = (a, b, e) => Math.abs(a.x - b.x) > e || Math.abs(a.y - b.y) > e || Math.abs(a.z - b.z) > e;
function put(o, b) {
  if (o.dead) { if (b.isEnabled()) b.setEnabled(false); return false; }
  if (!b.isEnabled()) b.setEnabled(true);
  const q = b.rotation(), v = b.linvel(), w = b.angvel();
  if (off(o.pos, b.translation(), 3e-4)) b.setTranslation(o.pos, true);
  if (off(o.q, q, 3e-4) || Math.abs(o.q.w - q.w) > 3e-4) { _q.copy(o.q).normalize(); b.setRotation(_q, true); }
  if (Math.abs(o.vel.x * K - v.x) > 7e-3 || Math.abs(o.vel.y * K - v.y) > 7e-3 || Math.abs(o.vel.z * K - v.z) > 7e-3) b.setLinvel({ x: o.vel.x * K, y: o.vel.y * K, z: o.vel.z * K }, true);
  if (off(o.angv, w, 1e-3)) b.setAngvel(o.angv, true);
  if (o.D && !b.isSleeping() && o.vel.lengthSq() < 1e-10 && o.angv.lengthSq() < 1e-8) b.sleep();
  return true;
}
const _q = new THREE.Quaternion();
function take(o, b) {
  const p = b.translation(), q = b.rotation(), v = b.linvel(), w = b.angvel();
  o.pos.set(p.x, p.y, p.z); o.q.set(q.x, q.y, q.z, q.w); o.vel.set(v.x / K, v.y / K, v.z / K); o.angv.set(w.x, w.y, w.z);
}
const axes = V => { _U.set(0, 1, 0).applyQuaternion(V.q); _F.set(0, 0, 1).applyQuaternion(V.q); _X.set(1, 0, 0).applyQuaternion(V.q); };
function drive(V) {
  const D = V.def, c = V.ctl, driven = V.seats.some((s, i) => s && D.seats[i].drive); if (!driven) V.ctl = null;
  let thr = 0, steer = 0;
  if (c && driven) { thr = Math.max(-1, Math.min(1, -c.sz)); steer = Math.max(-1, Math.min(1, c.sx)); if (Math.abs(thr) < 0.15) thr = 0; if (Math.abs(steer) < 0.15) steer = 0; }
  V.steer += (steer - V.steer) * 0.25;
  axes(V);
  if (_U.y < 0.8) {
    _a.crossVectors(_U, Y);
    if (_a.lengthSq() > 0.02) { _a.normalize(); const t = V.angv.dot(_a); V.angv.addScaledVector(_a, (0.8 - _U.y) * 1.8 - (t < 0 ? t * 0.5 : 0)); }
  }
  if (V.grounded) {
    let fwd = V.vel.dot(_F), lat = V.vel.dot(_X); const nrm = V.vel.dot(_U);
    if (thr) fwd += thr * D.acc * (thr > 0 && fwd < -0.02 || thr < 0 && fwd > 0.02 ? 2.2 : thr < 0 ? 0.8 : 1); else fwd *= 0.985;
    if (c && c.brake) fwd *= 0.93;
    fwd = Math.max(-D.max * 0.45, Math.min(D.max, fwd));
    lat *= _U.y > 0.8 ? D.grip : D.grip + (1 - D.grip) * Math.min(1, (0.8 - _U.y) / 0.2);
    const turn = -V.steer * D.turn * Math.min(1, Math.abs(fwd) / 0.12) * Math.sign(fwd || 1) * K;
    if (!driven && _U.y > 0.8) {
      fwd *= 0.95; if (Math.abs(fwd) < 0.03) { fwd = 0; lat = 0; }
    }
    V.vel.copy(_F).multiplyScalar(fwd).addScaledVector(_X, lat).addScaledVector(_U, nrm);
    if (!driven && fwd === 0 && _U.y > 0.8) { const g = GRAV / K / K; V.vel.x -= _U.x * _U.y * g; V.vel.z -= _U.z * _U.y * g; V.vel.y += (1 - _U.y * _U.y) * g; }
    V.angv.addScaledVector(_U, (turn - V.angv.dot(_U)) * (Math.abs(fwd) < 0.12 ? 0.2 : 0.6));
    if (thr >= 0 || V.vel.lengthSq() > 4e-4) V.over = 0;
    else if (++V.over > 40) { V.over = 0; V.vel.y += 0.2; V.vel.addScaledVector(_F, -0.12); }
  } else {
    V.angv.multiplyScalar(0.985);
    if (_U.y < 0.5) {
      _a.crossVectors(_U, Y); if (_a.lengthSq() < 0.02) _a.copy(_F); _a.normalize();
      if (V.vel.lengthSq() < 0.0025 && ++V.over > 40) {
        V.over = 0; V.vel.y = 0.24; V.angv.copy(_a).multiplyScalar(Math.acos(Math.max(-1, _U.y)) * 2.1);
      } else if (V.vel.lengthSq() >= 0.0025) V.angv.multiplyScalar(0.97).addScaledVector(_a, 0.12);
    } else V.over = 0;
  }
}
export function physTick(vehicles, props, hit, knock) {
  if (!P || P.ta !== TA || P.veh.size !== vehicles.length || P.prop.size !== props.length || vehicles.some(V => !P.veh.has(V)) || props.some(B => !P.prop.has(B))) build(vehicles, props);
  const live = [];
  for (const V of vehicles) {
    const e = P.veh.get(V); if (!V.dead) drive(V);
    if (!put(V, e.b)) continue;
    e.vc.updateVehicle(1 / K, undefined, undefined, c => c.parent() !== e.b); e.v0 = e.b.linvel(); e.air = V.grounded ? 0 : V.vel.y; live.push(V);
  }
  for (const B of props) { B.prev.copy(B.pos); B.prevQ.copy(B.q); put(B, P.prop.get(B).b); }
  P.w.step();
  for (const V of live) {
    const e = P.veh.get(V); take(V, e.b); axes(V);
    V.up.copy(_U); V.yaw = Math.atan2(_F.x, _F.z);
    let n = 0; for (let i = 0; i < 4; i++) if (e.vc.wheelIsInContact(i)) n++;
    V.grounded = n >= 2;
    const side = Math.hypot(V.vel.x - e.v0.x / K, V.vel.z - e.v0.z / K);
    e.side = side; e.down = V.grounded ? -e.air : 0;
  }
  for (const B of props) {
    if (B.dead) continue;
    const vx = B.vel.x, vy = B.vel.y, vz = B.vel.z; take(B, P.prop.get(B).b);
    B.tilt = Math.acos(Math.min(1, Math.abs(_b.set(0, 1, 0).applyQuaternion(B.q).y)));
    knock(B, Math.hypot(B.vel.x - vx, B.vel.y - vy, B.vel.z - vz));
  }
  for (const V of live) { const e = P.veh.get(V); hit(V, e.side, e.down); }
}
