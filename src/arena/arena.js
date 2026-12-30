import { PIKACHU_HOLD } from '../characters/pikachu-hold.js';
import * as THREE from 'three';
import { S } from '../state.js';
import { camera, scene, sun, fill } from '../core/renderer.js';
import { rnd, srnd, wrap } from '../core/util.js';
import { NET } from '../net/net.js';
import { KB_DECAY, launchSpeed, meleeKnockback, meleeWeight } from '../fighter/melee.js';
import { SND_OPTS, SOUNDS_COMMON, narrate, sfx, sfxAt, sfxCue, stageMusic } from '../core/audio.js';
import { applyGlbPose, armIK, loadGlb } from '../fighter/rig.js';
import { pose } from '../fighter/poses.js';
import { HOLDS } from './holds.js';
import { makePoseClip } from '../fighter/clips.js';
import { SFA_HOLDS } from './sfa-holds.js';
import { ACTS, BUF, FOV_MAX, FOV_MIN, IN, NO_AIM, VIEW, arenaHooks, held, took } from '../core/input.js';
import { WD_FRIC, WD_SLIDE_T, CUR, FT, friction, hsp, say, setState } from '../fighter/state.js';
import { gravity, startMove, startRoll, wavedash } from '../fighter/actions.js';
import { compensated } from '../net/lagcomp.js';
import { fireArrow, fireBolt, fireShot, flameRedMat, gearHit, gunHit, hitZone } from '../fighter/projectiles.js';
import { queueHit } from '../fighter/takeHit.js';
import { jointWorld } from '../fighter/rig.js';
import { targets, COLORS, colorOf, allies, teamOf, TEAM_COLORS, TEAM_NAMES } from '../fighter/targets.js';
import { fxEvent, fxIsOn, fxNote, fxSend, isQuiet } from '../core/particles.js';
import { achKO } from '../achievements.js';
const gunFx = (k, fn) => ACTIVE === LOCAL ? fn() : fxEvent(k + ACTIVE.slot + ':' + FT.t, fn);
import { ACTIVE, FIGHTERS, LOCAL, addFighter, primaryFighter, removeFighter, removeOthers, resetFighter, withFighter } from '../fighter/context.js';
import { addTag, fighterSpawnAt } from '../fighter/fighter.js';
import { myName } from '../core/username.js';
import { botName } from './botnames.js';
import { CHARS, CHAR_IDS, WIP_IDS, savedSkin, setCharacter } from '../fighter/registry.js';
import { dRoot, dmgEl } from '../fighter/dummy.js';
import { fRoot } from '../fighter/body.js';
import { clipLen, djRise } from '../fighter/clips.js';
import { CH_SND, charSfx, voice } from '../fighter/sounds.js';
import { STAGE_G } from '../world/stage.js';
import { groundAt, sphereVsWorld } from '../world/collision.js';
import { NAV_LIP, NAV_PAD, NAV_T, navFor, navNearest, navPath, navSafe, navSample, walkLine } from './nav.js';
import { ARENA, MAPS, arenaMapFrame, pickMusic, useMap } from './map.js';
import { mesaReady } from './mesa.js';
import { physReady } from './physics.js';
import { glyphs, staminaTint } from '../hud-glyphs.js';
import { whispyTick, whispyWind } from './whispy.js';
import { randallTick, randallCarry } from './randall.js';
import { ragFrame } from './ragdoll.js';
import { CTF, CTF_CAPS, CTF_SLOW, ctfCarrying, ctfFighter, ctfFrame, ctfHooks, ctfStart, ctfStop, ctfWorld } from './ctf.js';
import { floatPose } from './float.js';
import { GUARD, guardBlock, guardBroken, guardGain, guardPose, guardReset, guardSpeed, guardTick, renderShield } from './guard.js';
import { AMMO_BACK, AMMO_FIRST, AMMO_PACK } from './ammo.js';
import { H, hordeDown, hordeStart, hordeBossTest } from './horde.js';
import { SLOW_K, PR, tallOf, extraRay, primidHit } from './primid.js';
const EXTRA_RANGE = 130;
import { AGILITY_MUL, RUNES, SFA_SHOT, WEAPONS, dropPick, fighterWorld, fireRocket, npcAlarm, npcRay, renderCarrier, renderPick, renderRider, rideArmed, rideLogic, ridePose, runeHas, usePrompt, vehicleHud, vehicleOf, worldDeath, worldFrame, worldStart, worldStop, worldTick } from './world.js';
import { footFx, koFx } from '../fighter/ultfx.js';

const RUN = 1.15;
const SPLAT = 0.4;
const SPLAT_KB = 0.5;
const BOUNCE_KB = 0.25;
const BOUNCE_MUL = 1.25;
const BOW_CD = 34;
const BOW_REST = 26;
const BOW_FULL = 30;
export const GUNS = {
  fox: { name: 'Blaster', kind: 'proj', hand: 'fistR', mag: 18, res: 72, cd: 18, tapCd: 9, fall: [15, 40, 0.5], head: 1.35, reload: 90, delay: 4, speed: 4.8, life: 15, size: 0.3, shot: 6, dmg: 3.1, model: 'models/fox-blaster.glb', bone: 'joint_67', boneScl: 0.85, snd: 'aFoxBolt', vol: 1.1, tsnd: 'aLaserGun', tlen: 0.12, rsnd: 'aLaserReload' },
  pluto: { name: 'Bow', res: 12, fall: [25, 60, 0.65], head: 1.6 },
  falcon: { name: 'Deagle', kind: 'scan', hand: 'fistR', mag: 7, res: 28, cd: 38, reload: 95, pellets: 1, spread: 0.006, range: 34, near: 14, dmg: 16, head: 1.6, kick: 0.3, hit: { bkb: 38, kbg: 62, a: 361 }, tracer: 0xffe2a0, snd: 'aRevolver', rsnd: 'aRevolverReload',
    model: 'models/falco-blaster.glb', bone: 'joint_57', boneScl: 0.85,
    hold: { muzzle: [0, 0.05, 0.4], pitch: 1, posed: true } },
  ganondorf: { name: 'Sword of Power', sword: true, speedK: 1.3 },
  marth: { name: 'Shield', shield: true },
  dk: { name: 'Coconut Gun', kind: 'proj', hand: 'fistR', mag: 3, res: 12, cd: 42, reload: 120, delay: 1, speed: 1.3, life: 40, shot: 10, dmg: 21, fall: [10, 30, 0.6], head: 1.35, snd: 'aCoconut', rsnd: 'aShotgunReload', model: 'models/dk-coconut-gun.glb',
    hold: { muzzle: [0, 0.08, 0.9], pitch: 1, posed: true } },
  mario: { name: 'Super Scope', kind: 'scan', hand: 'fistR', mag: 2, res: 18, cd: 36, reload: 100, pellets: 8, spread: 0.04, range: 16, near: 5, dmg: 2.6, head: 1.35, hit: { bkb: 34, kbg: 55, a: 28 }, tracer: 0xffc46b, snd: 'aShotgun', rsnd: 'aShotgunReload',
    aim: ['scope_start', -1], model: 'models/mario-super-scope.glb', bone: 'joint_42', attach: 'joint_01', boneScl: 1.03, posedGun: true },
  luigi: { name: 'Green flame', kind: 'burst', res: 16, burst: 3, gap: 4, cd: 62, fall: [10, 30, 0.6], head: 1.2, speed: 1.4, life: 45, dmg: 4, snd: 'aFlame' },
  falco: { name: 'Heavy Blaster', kind: 'proj', hand: 'fistR', mag: 8, res: 32, cd: 22, reload: 85, delay: 4, speed: 3.6, life: 19, size: 0.3, shot: 6, dmg: 9.5, fall: [20, 50, 0.6], head: 1.55,
    alt: { cost: 2, cd: 40, speed: 1.1, life: 55, shot: 13, dmg: 5, stun: 32 }, snd: 'aFalcoBolt', vol: 1.1, tsnd: 'aLaserGun', tlen: 0.12, rsnd: 'aRevolverReload',
    model: 'models/falco-blaster.glb', bone: 'joint_61', boneScl: 0.85 },
  sheik: { name: 'Needle SMG', kind: 'scan', hand: 'fistR', mag: 30, res: 90, cd: 4, reload: 75, pellets: 1, spread: 0.03, range: 35, near: 14, dmg: 1.4, head: 1.35, hit: { bkb: 6, kbg: 10, a: 361 }, tracer: 0xdfe8f2, snd: 'aRevolver', rate: 1.8, vol: 0.35, rsnd: 'aReload',
    hold: { muzzle: [0, 0.057, 0.405], pitch: 1, posed: true } },
  pikachu: { name: 'Volt SMG', upPose: PIKACHU_HOLD, kind: 'scan', hand: 'fistR', mag: 30, res: 90, cd: 5, reload: 80, pellets: 1, spread: 0.035, range: 32, near: 12, dmg: 1.55, head: 1.35, hit: { bkb: 6, kbg: 10, a: 361 }, el: 'electric', tracer: 0xffe04a, snd: 'aLaser', rate: 1.6, vol: 0.35, rsnd: 'aReload' },
  jigglypuff: { name: 'Double-barrel', kind: 'scan', hand: 'fistR', mag: 2, res: 12, cd: 18, reload: 90, pellets: 10, spread: 0.05, range: 16, near: 6, dmg: 2.15, pr: 0.3, head: 1.35, hit: { bkb: 40, kbg: 60, a: 30 }, tracer: 0xffb0d8, snd: 'aJigglyShot', rsnd: 'aShotgunReload' },
  samus: { name: 'Arm Cannon', kind: 'burst', cannon: true, res: 20, shot: 4, burst: 3, gap: 4, cd: 40, speed: 2.0, life: 40, dmg: 4.3, fall: [14, 40, 0.6], head: 1.25, tap: 10, full: 110, cSpeed: 1.3, cLife: 70, cDmg: [6, 20], from: 'fistR', fromJoint: 'joint_51' },
  ness: { name: 'Ray Gun', kind: 'proj', hand: 'fistR', mag: 16, res: 48, cd: 16, tapCd: 9, fall: [15, 40, 0.5], head: 1.35, reload: 90, delay: 2, speed: 3.0, life: 24, shot: 6, dmg: 4,
    model: 'models/ness-ray-gun.glb', bone: 'joint_42', attach: 'joint_01', boneScl: 0.8, snd: 'aLaser', tsnd: 'aLaserGun', rsnd: 'aLaserReload' },
  peach: { name: 'Star Rod', kind: 'proj', hand: 'fistR', mag: 16, res: 48, cd: 26, reload: 90, delay: 4, speed: 1.6, life: 45, shot: 3, dmg: 6, fall: [15, 40, 0.6], head: 1.3,
    model: 'models/peach-star-rod.glb', bone: 'joint_109', attach: 'joint_01', boneScl: 1.0, snd: 'aLaser', rate: 1.5, rsnd: 'aLaserReload' },
  snake: { name: 'SOCOM', kind: 'scan', hand: 'fistR', mag: 12, res: 48, cd: 12, tapCd: 7, reload: 80, pellets: 1, spread: 0.008, range: 34, near: 16, dmg: 6.5, head: 1.6, hit: { bkb: 10, kbg: 18, a: 361 }, tracer: 0xfff0c0, snd: 'aRevolver', rate: 1.4, vol: 0.3, rsnd: 'aReload', hold: { posed: true, pitch: 1, muzzle: [0, 0.05, 0.4] },
   
    model: 'models/snake-socom.glb', bone: 'joint_39', xf: { q: [0, 0, 0, 1], p: [0, 0, 0], s: 0.85 } },
  ike: { name: 'Hand Axe', kind: 'proj', hand: 'fistR', mag: 1, res: 15, one: true, cd: 24, reload: 150, delay: 6, speed: 1.6, life: 110, shot: 50, dmg: 7, head: 1.2, snd: 'aWhiz', hideOut: true, hold: { posed: true, pitch: 1, hide: ['joint_63'], muzzle: [0, 0.3, 0] }, fire: 'ftilt_m', fireAt: 11, fireTo: 11.5, fireEnd: 13,
   
    model: 'models/ike-hand-axe.glb', bone: 'joint_60', xf: { q: [-0.7339, -0.1617, 0.5726, -0.3277], p: [-0.0168, 0.0202, -0.0081], s: 0.055 } },
  littlemac: { name: 'Dodgeball', kind: 'proj', hand: 'fistR', mag: 4, res: 48, cd: 30, reload: 70, delay: 3, speed: 0.85, life: 150, shot: 51, dmg: 9.6, head: 1, snd: 'aWhiz', rate: 1.3, rsnd: 'aReload', hold: { posed: true, pitch: 1, muzzle: [0, 0, 0] }, fire: 'jab2',
    bone: 'joint_32', xf: { q: [0, 0, 0, 1], p: [0, 0, 0], s: 1 } },
};
GUNS.megaman = { name: 'Mega Buster', kind: 'proj', hand: 'fistL', mag: 14, res: 56, cd: 11, tapCd: 8, reload: 75, delay: 2, speed: 2.2, life: 34, shot: 60, dmg: 5, fall: [18, 45, 0.6], head: 1.4, snd: 'aBuster', vol: 1.6, rsnd: 'aLaserReload',
  aim: ['ftilt', 0], aimFire: true, bone: 'HandL', make: () => new THREE.Group() };
GUNS['littlemac-ult'] = { ...GUNS.littlemac, bone: 'HandR', grow: -0.1 };
const LOCO = new Set(['idle', 'walk', 'run', 'dash', 'turn', 'skid', 'crouch', 'air']);
const BIT = a => 1 << ACTS.indexOf(a);

export const hpFor = FA => Math.round(120 + 55 * (FA.weight || 1));
export function fighterStats() {
  const G = GUNS[S.charId] || {};
  return { hp: hpFor(S.FA), speed: S.FA.runMax * RUN * (SPEED_K[S.charId] || 1) * 60, gun: G.name || '' };
}
export function previewWeapon() {
  const G = GUNS[S.charId] || {}; FT.wpn = 1; FT.upC = null;
  if (G.shield) FT.guardF = GUARD.inF;
  if ((G.kind || S.charId === 'pluto') && LOCO.has(FT.state)) { const a = aimPose(G); FT.upC = a.c; FT.upT = a.t; }
}
export const arenaPct = () => FT.hpMax ? Math.max(0, 1 - FT.hp / FT.hpMax) * 110 : 0;
function initFT() {
  FT.hpMax = FT.hp = hpFor(S.FA); FT.kills = FT.kills || 0; FT.deaths = FT.deaths || 0; FT.wpn = 0; FT.shield = BLOCK.max; guardReset();
  FT.dying = 0; FT.bow = 0; FT.shotT = -99; FT.wallT = -99; FT.wallJ = 0; FT.padT = 0; FT.gunCD = 0; FT.legW = 0; FT.legY = 0; FT.upC = null;
}
const nameOf = C => !C ? '?' : C === LOCAL ? myName() || 'You' : (C.label || 'CPU') + ' ' + (CHARS[C.charId] || {}).name;
const bySlot = s => FIGHTERS.find(C => C.slot === s);
const DMG_MUL = 2.5;
export const BOSS_FT = { dmg: null, fall: null };
export function arenaDamage(dmg, from, hs, how) {
  if (FT.dying || allies(from, ACTIVE.slot)) return;
  if (BOSS_FT.dmg) { dmg = BOSS_FT.dmg(dmg, from, how); if (!(dmg > 0)) return; }
  const hp0 = FT.hp;
  FT.hp = Math.max(0, FT.hp - dmg * DMG_MUL);
  if (from != null) { FT.lastBy = from; FT.lastByT = FT.t; FT.lastHow = how || ''; }
  if (from != null && hp0 > FT.hp) { const A = bySlot(from); if (A && A !== ACTIVE) withFighter(A, () => guardGain(hp0 - FT.hp)); }
  if (LOCAL && from === LOCAL.slot && ACTIVE !== LOCAL) hitMarker(FT.hp <= 0);
  if (hp0 > FT.hp) fxEvent('d' + ACTIVE.slot + ':' + FT.t, () => {
    if (isQuiet()) return;
    fxNote('d' + ACTIVE.slot + ':' + FT.t, { ty: 'd', s: ACTIVE.slot, from, a: Math.round((hp0 - FT.hp) * 10) / 10, hs: !!hs, kill: FT.hp <= 0 });
    if (LOCAL && from === LOCAL.slot && ACTIVE !== LOCAL) { dmgNumber(hp0 - FT.hp, hs, FT.hp <= 0); hitSound(FT.hp <= 0); }
    if (ACTIVE === LOCAL) { hurtFlash(hp0 - FT.hp, from); hurtSound(); }
  });
  if (FT.hp <= 0) die(from, false);
}
export const BLOCK = { max: 100, chip: 0.1, cost: 1.6, front: 0.17, drain: 0.05, regen: 0.133, broken: 40, slide: 0.5, slideMax: 0.3 };
export function canBlock() {
  const G = GUNS[S.charId];
  return FT.shield > 4 && !(FT.wpn === 1 && G && G.shield) && !swordOut() && !(FT.wpn === 1 && G && G.alt);
}
export function arenaBlock(m) {
  const G = GUNS[S.charId];
  if (G && G.shield && FT.wpn === 1) return guardBlock(m, m.dmg * DMG_MUL);
  if (!FT.blocking || FT.dying) return null;
  const front = -(Math.sin(FT.yaw) * (m.hx || 0) + Math.cos(FT.yaw) * (m.hz || 0));
  if (front < BLOCK.front) return null;
  FT.shield -= m.dmg * BLOCK.cost;
  arenaDamage(m.dmg * BLOCK.chip, m.from);
  const hl = Math.hypot(m.hx || 0, m.hz || 0);
  if (!m.ns && hl > 0) {
    const kb = m.mel ? meleeKnockback(m.mel, m.dmg, arenaPct(), meleeWeight(S.FA)) : 30, sp = Math.min(BLOCK.slideMax, launchSpeed(kb) * BLOCK.slide * (m.kbMul || 1));
    const k0 = launch(); if (k0) { FT.vel.x -= FT.kbDir.x * k0; FT.vel.y -= FT.kbDir.y * k0; FT.vel.z -= FT.kbDir.z * k0; }
    if (!FT.kbDir) FT.kbDir = new THREE.Vector3();
    FT.kbDir.set(m.hx / hl, 0, m.hz / hl); FT.kbN = Math.floor(sp / KB_DECAY);
    FT.vel.x += FT.kbDir.x * sp; FT.vel.z += FT.kbDir.z * sp;
  }
  S.hitstop = 3; sfx(SOUNDS_COMMON.shieldHit, 0.5);
  if (FT.shield <= 0) {
    FT.shield = BLOCK.broken; FT.blocking = false; FT.stun = 100; FT.vel.set(0, 0.25, 0); FT.grounded = false; FT.tumble = false; FT.hitClip = 'hitstun_high3';
    setState('hitstun'); say('Guard break!');
  }
  return 'shield';
}
const seenDeaths = new Set();
const KO_HEAL = 0.25;
function die(from, splat) {
  if (hordeDown()) return;
  worldDeath();
  FT.dying = splat ? 55 : 80; FT.deaths++;
  if (splat) narrate('wallsplat kill');
  if (FT.state !== 'hitstun') { FT.vel.set(FT.vel.x, 0.18, FT.vel.z); FT.grounded = false; FT.tumble = true; FT.kbHard = false; FT.hitClip = 'hitstun_air3'; setState('hitstun'); }
  FT.stun = Math.max(FT.stun || 0, FT.dying + 5);
  const me = ACTIVE, src = from != null && from >= 0 && from !== me.slot ? from : FT.lastBy != null && FT.t - FT.lastByT < 300 ? FT.lastBy : null;
  const K = src != null ? bySlot(src) : null;
  let dom = 0;
  if (K && K !== me) {
    K.ft.kills++;
    if ((FT['domK' + K.slot] || 0) >= DOM_KILLS) dom = 2;
    FT['domK' + K.slot] = 0;
    const n = K.ft['domK' + me.slot] = (K.ft['domK' + me.slot] || 0) + 1;
    if (n === DOM_KILLS) dom = 1;
    if (!K.ft.dying && !K.ft.dead) {
      const got = Math.min(K.ft.hpMax - K.ft.hp, Math.round(K.ft.hpMax * KO_HEAL));
      if (got > 0) { K.ft.hp += got; if (K === LOCAL && !isQuiet()) { K.ft.msg = '+' + got + ' health'; K.ft.msgT = 50; } }
    }
  }
  voice('die', K === LOCAL && K !== me ? 1 : 0.7, K === LOCAL && K !== me);
  const key = me.slot + ':' + FT.t;
  if (!seenDeaths.has(key)) {
    seenDeaths.add(key); if (seenDeaths.size > 200) seenDeaths.clear();
    feed(K && K !== me ? nameOf(K) : null, nameOf(me), splat ? 'WALL SPLAT' : null);
    if (K && K !== me && (!NET.on || NET.host)) {
      const ev = { ty: 'k', k: K.slot, v: me.slot, how: from == null || from === K.slot ? FT.lastHow || '' : '', dom };
      achKO(ev); fxSend('K' + key, ev);
    }
    if (K === LOCAL && splat) banner('Wall splat!');
    if (dom === 1) {
      feed(null, null, null, `${nameOf(K)} ${K === LOCAL ? 'are' : 'is'} DOMINATING ${nameOf(me)}`, 'dom');
      if (K === LOCAL) { sfxCue(SOUNDS_COMMON.aDominate, 1); banner('Dominating ' + nameOf(me) + '!'); }
      if (me === LOCAL) { sfxCue(SOUNDS_COMMON.aDominated, 1); banner(nameOf(K) + ' is dominating you!'); }
    } else if (dom === 2) {
      feed(null, null, null, `${nameOf(K)} got REVENGE on ${nameOf(me)}`, 'dom');
      if (K === LOCAL) { sfxCue(SOUNDS_COMMON.aRevenge, 1); banner('Revenge!'); }
      if (me === LOCAL) { sfxCue(SOUNDS_COMMON.aRevenged, 1); banner(nameOf(K) + ' got revenge!'); }
    }
  }
}
const DOM_KILLS = 4;
export function clearDom(slot = null) {
  for (const C of FIGHTERS) for (const k in C.ft) if (k.startsWith('domK') && (slot == null || k === 'domK' + slot || C.slot === slot)) delete C.ft[k];
}
export function arenaWall(hx, hz, vn) {
  FT.wallIn = FT.t - FT.wallT > 8 ? Math.max(0, -vn) : Math.max(-vn, (FT.wallIn || 0) * 0.9);
  FT.wallT = FT.t; FT.wallNx = hx; FT.wallNz = hz;
  const k = launch();
  if (!k || FT.dying || FT.inv > 0 || vn >= 0) return;
  const lv = -(FT.kbDir.x * hx + FT.kbDir.z * hz) * k;
  if (lv < 0.1) return;
  if (k > 0.12 && FT.t - (FT.techAt ?? -99) < 20) { FT.kbN = 0; FT.vel.set(0, Math.max(FT.vel.y, 0), 0); FT.techAt = -99; FT.inv = Math.max(FT.inv, 10); say('Wall tech!'); return; }
  if (k < SPLAT_KB || lv < SPLAT) { if (FT.state === 'hitstun') arenaBounce(hx, 0, hz); return; }
  FT.hp = 0; S.hitstop = 14;
  koFx(FT.pos);
  sfx(SOUNDS_COMMON['punch hit strong'], 0.9, 0.7);
  die(FT.comboBy != null && FT.comboBy >= 0 ? FT.comboBy : FT.lastBy, true);
  FT.vel.set(0, 0, 0); FT.kbN = 0;
  say('Wall splat!');
}
export function arenaFall() { if (BOSS_FT.fall && BOSS_FT.fall()) return; FT.hp = 0; die(null, false); FT.dying = 20; }
export const HORDE_RES = 3;
const resOf = G => (G.res || 0) * (S.horde ? HORDE_RES : 1);
export function arenaRespawn() { respawn(false); }
export const SPAWN_HOOK = { pool: null, c: null };
export const arenaLook = L => setLook(L);
function respawn(first) {
  const TS = CTF.on && ARENA.teamSpawns && ARENA.teamSpawns[teamOf(ACTIVE.slot)], hp = SPAWN_HOOK.pool && SPAWN_HOOK.pool(), pool = hp || (TS && TS.length ? TS : ARENA.spawns);
  let best = pool[0], bd = -1;
  for (const p of pool) {
    let d = 1e9; for (const C of FIGHTERS) if (C !== ACTIVE && !C.ft.dying) d = Math.min(d, C.pos.distanceToSquared(p));
    d += srnd() * 30; if (d > bd) { bd = d; best = p; }
  }
  const o = hp && SPAWN_HOOK.c || ARENA.o, yaw = Math.atan2(o.x - best.x, o.z - best.z);
  fighterSpawnAt(best.x, best.y + 0.5, best.z, yaw);
  FT.hp = FT.hpMax = hpFor(S.FA); FT.dying = 0; FT.hDown = 0; FT.inv = first ? 0 : 90; FT.bow = 0; FT.blocking = false; FT.shield = BLOCK.max; guardReset(); FT.stun = 0; FT.kbN = 0; FT.bomb = 0; FT.veg = 0; FT.peFlN = null;
  FT.pct = 0; FT.lastBy = null; FT.ammo = null; FT.res = null; FT.reloadT = 0; FT.gunCD = 0; FT.cnH = 0; FT.burstN = 0;
  if (ACTIVE === LOCAL) { S.camYaw = yaw + Math.PI; S.camPitch = 0.08; }
}

export const launch = () => FT.kbN > 0 ? FT.kbN * KB_DECAY : 0;
const STUN_K = 0.32, STUN_FREE = 6, STUN_MIN = 8;
const THROW_ADV = 15;
export const arenaThrowLink = (m, f) => Math.max(0, (m.iasa || m.total || 0) - f) + THROW_ADV;
export function arenaKnock(m) {
  const s0 = FT.stun0 || 0; FT.stun0 = 0;
  FT.stun = 0;
  if (FT.state === 'ride') { FT.kbN = 0; FT.grounded = true; FT.tumble = false; return; }
  FT.bounced = false;
  if (m.melee && !FT.dying) {
    FT.stun = Math.max(STUN_MIN, Math.round((FT.hitKb || 0) * STUN_K) - STUN_FREE, m.link || 0, s0);
    FT.move = null; FT.charge = 0; FT.jabOn = false; FT.jabFin = false; FT.blocking = false;
    if (m.hx || m.hz) FT.yaw = Math.atan2(-m.hx, -m.hz);
    setState('hitstun'); return;
  }
  if (s0 > 0 && !FT.dying) { FT.stun = s0; return; }
  FT.tumble = false;
  if (FT.vel.y > 0.02 || !FT.grounded) {
    FT.grounded = false;
    if (FT.state !== 'aerial' && FT.state !== 'airdodge') { FT.move = null; setState('air'); FT.airAnim = 'fall'; FT.airF = 99; }
  }
}
export function arenaStunDrift() {
  if (IN.mag < 0.2) return;
  withLaunch(() => {
    const s0 = hsp(), cap = Math.max(s0, runMax() * 0.3), a = 0.004;
    FT.vel.x += IN.x * a; FT.vel.z += IN.z * a;
    const s1 = hsp(); if (s1 > cap) { FT.vel.x *= cap / s1; FT.vel.z *= cap / s1; }
  });
}
export function arenaBounce(nx, ny, nz) {
  const k = launch(), v = FT.vel, vn = v.x * nx + v.y * ny + v.z * nz;
  if (k < BOUNCE_KB || vn >= 0 || FT.floored && ny > 0.5 || FT.t - (FT.techAt ?? -999) <= 20 || ny > 0.5 && (held('dodge') || FT.techQ)) return false;
  v.x -= 2 * vn * nx; v.y -= 2 * vn * ny; v.z -= 2 * vn * nz;
  FT.kbDir.copy(v).normalize();
  if (ny > 0.5 && FT.kbDir.y < 0.35) { FT.kbDir.y = 0.35; FT.kbDir.normalize(); }
  const k2 = k * (FT.bounced ? 0.8 : BOUNCE_MUL); FT.bounced = true;
  FT.kbN = Math.floor(k2 / KB_DECAY); v.copy(FT.kbDir).multiplyScalar(k2);
  FT.grounded = false; FT.stun = Math.max(FT.stun, 14); S.hitstop = Math.max(S.hitstop || 0, 4);
  footFx('sys_down_smoke'); sfx(SOUNDS_COMMON['punch hit medium'], 0.45, 0.8);
  return true;
}
function withLaunch(fn) {
  const k = launch(), lx = k ? FT.kbDir.x * k : 0, lz = k ? FT.kbDir.z * k : 0;
  FT.vel.x -= lx; FT.vel.z -= lz; fn(); FT.vel.x += lx; FT.vel.z += lz;
}
const GUN_SLOW = 0.7;
const NO_GUN_SLOW = new Set(['luigi', 'mario', 'samus', 'marth', 'ganondorf', 'snake', 'ike', 'littlemac', 'littlemac-ult']);
const GUN_SLOW_K = { falco: 0.85 };
const SPEED_K = { pluto: 1.4, falco: 1.12, incineroar: 1.27 };
const runMax = () => S.FA.runMax * RUN * (ctfCarrying(ACTIVE.slot) ? CTF_SLOW : 1) * (FT.hSlow > 0 ? SLOW_K : 1) * (PR.perk && PR.perk(ACTIVE, 'bunny') ? 1.15 : 1) * (SPEED_K[S.charId] || 1) * (FT.wpn === 1 && !NO_GUN_SLOW.has(S.charId) ? GUN_SLOW_K[S.charId] || GUN_SLOW : 1) * (FT.wpn === 1 && GUNS[S.charId] && GUNS[S.charId].speedK || 1) * (runeHas(FT, 'agility') ? AGILITY_MUL : 1) * guardSpeed();
export const arenaRun = () => runMax();
const WD_K = () => RUN * (SPEED_K[S.charId] || 1);
export const arenaWdK = WD_K;
function slide() {
  if (IN.mag < 0.25) FT.slideHold = false;
  if (!(FT.slideT > 0 && hsp() > 0.02) || !(FT.slideHold || IN.mag < 0.25)) return false;
  friction(S.FA.friction * WD_FRIC * WD_K());
  if (FT.state !== 'idle') setState('idle');
  return true;
}
export function arenaDrive(mul, stride) {
  if (stride) { const s = hsp(); FT.phase += s * Math.PI * 2 / (s > S.FA.walkMax * 1.05 ? 2.6 : 1.1); }
  withLaunch(() => drive(mul));
}
function drive(mul) {
  const max = runMax() * mul * (FT.blocking ? 0.45 : 1), sp = hsp();
  if (sp > max * 1.02 && IN.mag > 0.2) {
    const ns = Math.max(max, sp - S.FA.friction * 0.6), cur = Math.atan2(FT.vel.x, FT.vel.z), a = cur + Math.max(-0.1, Math.min(0.1, wrap(IN.ang - cur)));
    FT.vel.x = Math.sin(a) * ns; FT.vel.z = Math.cos(a) * ns; return;
  }
  const tx = IN.x * max, tz = IN.z * max, dx = tx - FT.vel.x, dz = tz - FT.vel.z, dl = Math.hypot(dx, dz), a = max / (IN.mag > 0.2 ? 6 : 4);
  if (dl > a) { FT.vel.x += dx / dl * a; FT.vel.z += dz / dl * a; } else { FT.vel.x = tx; FT.vel.z = tz; }
}
const BHOP_CAP = 5;
export function arenaAirMove(mul = 1) { if (IN.mag >= 0.2) withLaunch(() => airMove(mul)); }
function airMove(mul) {
  const k = S.FA.airCtl || 1;
  const wx = IN.x / IN.mag, wz = IN.z / IN.mag, base = runMax(), max = base * k * mul, sp = hsp();
  if (sp < max) {
    const tx = wx * max, tz = wz * max, dx = tx - FT.vel.x, dz = tz - FT.vel.z, dl = Math.hypot(dx, dz), a = max / 14 * k;
    if (dl > a) { FT.vel.x += dx / dl * a; FT.vel.z += dz / dl * a; } else { FT.vel.x = tx; FT.vel.z = tz; }
  } else {
    const add = max * 0.14 - (FT.vel.x * wx + FT.vel.z * wz);
    if (add > 0) { const a = Math.min(add, max * 0.1); FT.vel.x += wx * a; FT.vel.z += wz * a; }
  }
  const s2 = hsp(), cap = base * BHOP_CAP; if (s2 > cap) { FT.vel.x *= cap / s2; FT.vel.z *= cap / s2; }
}
const JSQ = () => Math.min(4, S.FA.jumpSquat || 3);
function jump() { FT.qHop = !FT.autoHop && BUF.smash > 0; setState('jumpsquat'); }
function hop() {
  const auto = FT.autoHop; FT.autoHop = false;
  const q = !auto && FT.qHop; FT.qHop = false;
  if (q) BUF.smash = Math.max(BUF.smash, 2);
  const full = auto ? !FT.bhopShort : !q && held('jump');
  FT.vel.y = full ? S.FA.fullHop : S.FA.shortHop; FT.shCut = !auto && !held('jump'); FT.grounded = false; FT.jumps = S.FA.maxJumps - 1; FT.ff = false;
  setState('air'); FT.airAnim = 'jump'; FT.airF = 0;
  footFx('sys_landing_smoke_s'); sfx(SOUNDS_COMMON.jump, 0.4);
}
const DJ_TURN = 0.6;
function djump() {
  FT.vel.y = S.FA.djump; FT.jumps--; FT.ff = false;
  if (IN.mag > 0.2) withLaunch(() => {
    const sp = hsp(), base = runMax() * 0.9;
    const a = sp < base ? IN.ang : Math.atan2(FT.vel.x, FT.vel.z) + Math.max(-DJ_TURN, Math.min(DJ_TURN, wrap(IN.ang - Math.atan2(FT.vel.x, FT.vel.z))));
    const s = Math.max(sp, base); FT.vel.x = Math.sin(a) * s; FT.vel.z = Math.cos(a) * s;
  });
  FT.shCut = false; setState('air'); FT.airAnim = FT.wpn === 1 ? 'jump' : 'djump'; FT.airF = 0;
  if (FT.airAnim === 'djump' && CHARS[S.charId].tnJump) FT.vel.y = 0;
  footFx('sys_jump_aerial'); sfx(SOUNDS_COMMON.jump, 0.4, 1.12); voice('djump', 0.5);
}
const _wp = new THREE.Vector3();
function wallProbe() {
  let best = 0; _wp.set(FT.pos.x, FT.pos.y + 1, FT.pos.z);
  sphereVsWorld(_wp, 0.9, (nx, ny, nz, pen) => { const hl = Math.hypot(nx, nz); if (Math.abs(ny) > 0.55 || hl < 1e-4 || pen <= best) return; best = pen; FT.wallNx = nx / hl; FT.wallNz = nz / hl; });
  return best > 0;
}
const WR_INTO = 0.64, WR_FACE = 0.82;
function wallStart() {
  const nx = FT.wallNx, nz = FT.wallNz, vn = FT.vel.x * nx + FT.vel.z * nz, tx = FT.vel.x - vn * nx, tz = FT.vel.z - vn * nz, ts = Math.hypot(tx, tz);
  const vIn = Math.max(-vn, FT.t - FT.wallT < 8 ? FT.wallIn || 0 : 0), sp = Math.hypot(ts, vIn);
  const faceIn = -(Math.sin(FT.yaw) * nx + Math.cos(FT.yaw) * nz);
  if (ts < 0.03 || vIn / Math.max(sp, 1e-6) > WR_INTO || faceIn > WR_FACE) { FT.move = null; wallJump(); return; }
  FT.wallJ++; FT.ff = false; FT.move = null; FT.wallT = FT.t;
  FT.wrDx = tx / ts; FT.wrDz = tz / ts; FT.wrS = Math.max(sp, runMax() * 1.05); FT.vel.y = 0.15; setState('wallrun');
  FT.wrRoll = (nx * Math.cos(FT.yaw) - nz * Math.sin(FT.yaw)) > 0 ? -0.75 : 0.75;
  footFx('sys_landing_smoke_s');
}
function wallLogic() {
  const nx = FT.wallNx, nz = FT.wallNz, run = FT.state === 'wallrun';
  const toAir = () => { setState('air'); FT.airAnim = 'fall'; FT.airF = 99; };
  if (took('jump')) {
    const k = run ? 1 : 0;
    FT.vel.set(nx * 0.3 + (run ? FT.wrDx * FT.wrS * k : 0), S.FA.djump * 1.05, nz * 0.3 + (run ? FT.wrDz * FT.wrS * k : 0));
    FT.wallT = -99; setState('air'); FT.airAnim = run ? 'djump' : 'walljump'; FT.airF = 0;
    footFx('sys_landing_smoke_s'); sfx(SOUNDS_COMMON.jump, 0.4, 1.1);
    return;
  }
  if (FT.t - FT.wallT > 3) {
    if (!run) FT.vel.set(-nx * 0.14, 0.17, -nz * 0.14);
    toAir(); return;
  }
  if (run) {
    FT.yaw = Math.atan2(FT.wrDx, FT.wrDz);
    FT.vel.x = FT.wrDx * FT.wrS - nx * 0.04; FT.vel.z = FT.wrDz * FT.wrS - nz * 0.04;
    FT.vel.y -= S.FA.gravity * 0.22;
    FT.phase += FT.wrS * Math.PI * 2 / 2.6;
    if (FT.f >= 80 || FT.vel.y < -0.14) toAir();
  } else {
    FT.yaw = Math.atan2(-nx, -nz);
    FT.vel.set(-nx * 0.05, Math.max(0.04, 0.2 - FT.f * 0.0055), -nz * 0.05);
    if (FT.f >= 30) toAir();
  }
}
function wallJump() {
  const k = IN.mag > 0.2 ? 0.08 : 0, nx = FT.wallNx, nz = FT.wallNz, vn = FT.vel.x * nx + FT.vel.z * nz;
  const out = Math.max(0.24, Math.abs(vn), FT.t - FT.wallT < 8 ? (FT.wallIn || 0) * 0.9 : 0);
  FT.vel.set(FT.vel.x - vn * nx + nx * out + IN.x * k, S.FA.djump * 0.95, FT.vel.z - vn * nz + nz * out + IN.z * k);
  FT.wallJ++; FT.wallT = -99; FT.ff = false;
  setState('air'); FT.airAnim = 'walljump'; FT.airF = 0;
  footFx('sys_landing_smoke_s'); say('Wall jump');
}
const DODGE_CD = 50, DODGE_WIN = 480, DODGE_LOCK = 36;
export const dodgesLeft = F => 3 - [F.dg0, F.dg1, F.dg2].filter(t => t != null && F.t - t < DODGE_WIN).length;
const canDodge = () => !(FT.dodgeCD > 0) && dodgesLeft(FT) > 0;
function useDodge() { FT.dodgeCD = DODGE_CD; FT.dg0 = FT.dg1; FT.dg1 = FT.dg2; FT.dg2 = FT.t; FT.atkLock = DODGE_LOCK; }
function airDodge() {
  FT.adUsed = true; useDodge();
  const a = IN.mag > 0.2 ? IN.ang : FT.yaw;
  FT.vel.set(Math.sin(a) * 0.52, 0.05, Math.cos(a) * 0.52); FT.ff = false;
  setState('airdodge'); FT.adK = 0;
}
const AD_SPEED = 0.78, AD_T = 13, AD_CD = 32;
export function airDash(hit = false) {
  if (!hit && (FT.adCD > 0 || !FT.grounded && FT.adAir)) return false;
  const a = IN.mag > 0.2 ? IN.ang : FT.yaw;
  FT.adAir = !hit; FT.adCD = AD_CD; FT.adHit = 0; FT.jabOn = false; FT.move = null; FT.kbN = 0;
  if (FT.grounded) { FT.grounded = false; FT.pos.y += 0.05; }
  FT.vel.set(Math.sin(a) * AD_SPEED, 0.05, Math.cos(a) * AD_SPEED); FT.ff = false;
  setState('airdodge'); FT.adK = 1; FT.atkLock = AD_T;
  charSfx('se_rockman_dash_start', 0.8); footFx('sys_dash_smoke');
  return true;
}
function dodge() {
  if (IN.mag < 0.2) IN.ang = FT.yaw + Math.PI;
  startRoll(); FT.rollEnd = IN.ay; useDodge();
}
export function arenaLCancel() { FT.jabOn = false; FT.jabFin = false; FT.hamSwing = false; FT.meleeCD = 0; }
export function arenaLand() {
  FT.vel.y = 0; FT.grounded = true; FT.ff = false; FT.jumps = S.FA.maxJumps; FT.kbN = 0; FT.adUsed = false; FT.wallJ = 0; FT.sideUsed = FT.lwOff = false;
  if (held('jump')) { FT.autoHop = true; jump(); return; }
  FT.adAir = false; if (FT.state === 'airdodge' && FT.adK) { FT.adK = 0; setState('run'); footFx('sys_landing_smoke_s'); return; }
  if (FT.state === 'airdodge' && hsp() > 0.1) {
    setState('land'); FT.lag = 10; FT.landClip = 'land'; FT.landFit = false; FT.slideT = WD_SLIDE_T; FT.slideHold = IN.mag > 0.25;
    say(IN.mag > 0.25 ? 'Wavedash' : 'Waveland'); footFx('sys_landing_smoke'); sfx(SOUNDS_COMMON.land, 0.3); return;
  }
  setState(hsp() > 0.02 ? 'run' : 'idle');
  const v = Math.min(1, hsp() / 0.3); sfx(SOUNDS_COMMON.land, 0.2 + v * 0.2);
}
function launchPad(p) {
  const g = S.FA.gravity, dy = p.to.y - FT.pos.y, H = Math.max(0, dy) + p.arc, vy = Math.sqrt(2 * g * H);
  const T = vy / g + Math.sqrt(2 * Math.max(0.01, H - dy) / g);
  FT.vel.set((p.to.x - FT.pos.x) / T, vy, (p.to.z - FT.pos.z) / T);
  FT.grounded = false; FT.jumps = S.FA.maxJumps; FT.adUsed = false; FT.padT = 30; FT.kbN = 0;
  setState('air'); FT.airAnim = 'jump'; FT.airF = 0;
  footFx('sys_jump_aerial', 1.5); sfxAt('aPad', FT.pos, 0.35);
}

const DA_SIDE = 0.25;
export function arenaDashAtk(m, f) {
  const a = IN.ay, fx = Math.sin(a), fz = Math.cos(a); FT.yaw = a;
  const side = IN.x * fz - IN.z * fx;
  const sp = (FT.daSp || runMax()) * Math.max(0, Math.min(1, 1.2 - f / (m.total || 40))), ls = side * runMax() * DA_SIDE;
  FT.vel.x = fx * sp + fz * ls; FT.vel.z = fz * sp - fx * ls;
}
export const arenaMobile = () => S.arena && FT.grounded && (/^(jab|rapid)/.test(FT.moveName || '') || FT.jabOn && /^(ftilt|utilt)/.test(FT.moveName || '') || isGrab(FT.moveName) || !!(FT.move && FT.move.arenaMob));
export const isGrab = n => /^(dash)?grab$/.test(n || '');
const GRAB_TURN = 0.025;
function grabAim(f) {
  const m = FT.move; if (!m || m.mobK != null || !isGrab(FT.moveName) || FT.state !== 'attack') return;
  const last = m.grab ? m.grab[1] : m.gb && m.gb.length ? Math.max(...m.gb.map(b => b.f[1])) : 0;
  if (f > last || (FT.lungeS != null && FT.lungeG && f <= FT.lungeE)) return;
  FT.yaw += Math.max(-GRAB_TURN, Math.min(GRAB_TURN, wrap(IN.ay - FT.yaw)));
}
const usable = n => S.MOVES[n] && !(S.MOVES[n].hb && S.MOVES[n].hb.length === 0 && !S.MOVES[n].tick);
const JAB_CD_HIT = 0, JAB_CD_MISS = 0;
const SWORD_CD = 9, SWQ_T = 20;
const STRING = { marth: ['jab1', 'jab2'], dk: ['jab1', 'jab2'], ganondorf: ['jab1'] };
function jabString() {
  if (swordOut()) return ['swordFtilt', 'swordJab'].filter(n => S.MOVES[n]);
  const s = STRING[S.charId]; if (s) return s.filter(n => S.MOVES[n]);
  return ['jab1', 'jab2', usable('jab3') ? 'jab3' : 'ftilt'].filter(n => S.MOVES[n]);
}
function tilt(n) { FT.jabOn = false; return go(n); }
function startString(n) { FT.jabOn = true; FT.jabHit = false; FT.jabI = 0; const s = jabString(); FT.jabFin = n !== 'nair' && s.length === 1; return go(n); }
const ABIL_CD = { fox: { sspecial: 90 } };
const HOP_UP = new Set();
function assist() {
  let best = null, bd = 2.8 * 2.8;
  for (const C of FIGHTERS) {
    if (C === ACTIVE || C.ft.dying || C.ft.dead || allies(ACTIVE.slot, C.slot)) continue;
    const dx = C.pos.x - FT.pos.x, dz = C.pos.z - FT.pos.z, d = dx * dx + dz * dz;
    if (d < bd && Math.abs(C.pos.y - FT.pos.y) < 2 && Math.abs(wrap(Math.atan2(dx, dz) - FT.yaw)) < 0.8) { bd = d; best = C; }
  }
  for (const X of PR.extra) {
    const T = X.aim && X.aim(FT.pos); if (!T) continue;
    const dx = T.pos.x - FT.pos.x, dz = T.pos.z - FT.pos.z, d = Math.max(0, Math.hypot(dx, dz) - T.r);
    if (d * d < bd && Math.abs(T.pos.y - FT.pos.y) < 2 && Math.abs(wrap(Math.atan2(dx, dz) - FT.yaw)) < 0.8) { bd = d * d; best = T; }
  }
  if (best) FT.yaw = Math.atan2(best.pos.x - FT.pos.x, best.pos.z - FT.pos.z);
}
const AIR_F_BACK = new Set(['jigglypuff']);
function go(n, back = false) {
  if (!S.MOVES[n]) return false; FT.revAim = back; FT.yaw = IN.ay + (back ? Math.PI : 0); BUF.spec = 0; if (!back) assist(); startMove(n); lungeStart(n);
  if ((S.charId === 'fox' || S.charId === 'falco') && /^dspecial/.test(n)) sfxAt('aReflector', FT.pos, 0.5);
  return true;
}
export function arenaReflect(m) {
  const A = m.from != null ? bySlot(m.from) : null;
  _o.copy(FT.pos).y += 1;
  if (A) _dir.set(A.pos.x - _o.x, A.pos.y + 1 - _o.y, A.pos.z - _o.z).normalize(); else _dir.set(Math.sin(FT.yaw), 0, Math.cos(FT.yaw));
  _o.addScaledVector(_dir, 0.8);
  fireShot(_o, _dir, 1.1, 60, Math.max(3, m.dmg || 0), 2);
  sfxAt('aReflector', FT.pos, 0.6);
}
const AER_R = 5.5, AER_CONE = 1.1, DASH_R = 16, DASH_CONE = 0.75;
const GRAB_R = 3.6, GRAB_CONE = 0.9, GRAB_STOP = 1, GRAB_ACC = 0.05;
const DASHES = { falcon: /^sspecial/, ganondorf: /^sspecial/, luigi: /^sspecial/ };
function pickTarget(range, cone, prims = true) {
  let best = null, bs = Infinity;
  const at = T => {
    const dx = T.pos.x - FT.pos.x, dz = T.pos.z - FT.pos.z, d = Math.hypot(dx, dz) - (T.r || 0), a = Math.abs(wrap(Math.atan2(dx, dz) + (FT.revAim ? Math.PI : 0) - FT.yaw));
    if (d > range || a > cone || Math.abs(T.pos.y - FT.pos.y) > 4) return;
    const s = d * (1 + a); if (s < bs) { bs = s; best = T; }
  };
  for (const C of FIGHTERS) if (C !== ACTIVE && !C.ft.dying && !C.ft.dead && !allies(ACTIVE.slot, C.slot)) at(C);
  if (prims) for (const P of PR.list) if (P.st !== 'dead' && P.st !== 'spawn') at(P);
  if (prims) for (const X of PR.extra) { const T = X.aim && X.aim(FT.pos); if (T) at(T); }
  return best;
}
const primById = id => typeof id === 'string' ? extraAim(id) : PR.list.find(P => P.id === id && P.st !== 'dead');
const extraAim = id => { for (const X of PR.extra) { const T = X.aim && X.aim(FT.pos); if (T && T.id === id) return T; } return null; };
function lungeStart(n) {
  FT.lungeS = null; FT.lungeP = null;
  const m = S.MOVES[n]; if (!m) return;
  const dash = DASHES[S.charId] && DASHES[S.charId].test(n), gf = /grab$/.test(n) ? m.grab ? m.grab[0] : m.gb && m.gb.length ? Math.min(...m.gb.map(b => b.f[0])) : 0 : 0;
  if (gf) {
    const T = pickTarget(GRAB_R, GRAB_CONE, false); if (!T) return;
    FT.lungeS = T.slot; FT.lungeD = false; FT.lungeG = true; FT.lungeF = gf; FT.lungeE = Math.max(1, gf - GRAB_STOP); return;
  }
  FT.lungeG = false;
  if (!(m.air && !m.special) && !dash) return;
  const T = pickTarget(dash ? DASH_R : AER_R, dash ? DASH_CONE : AER_CONE); if (!T) return;
  if (T.ft) FT.lungeS = T.slot; else { FT.lungeS = -1; FT.lungeP = T.id; } FT.lungeD = dash;
  FT.lungeF = m.hb && m.hb.length ? Math.min(...m.hb.map(h => h.f[0])) : 8;
  FT.lungeE = m.hb && m.hb.length ? Math.min(FT.lungeF + 14, Math.max(...m.hb.map(h => h.f[1]))) : FT.lungeF;
}
const SECOND = { falcon: ['nair', 12, 20, 0.11], ganondorf: ['nair', 8, 20, 0.11] };
function arenaLunge2(f) {
  const L = SECOND[S.charId]; if (!L || FT.moveName !== L[0] || f <= L[1] || f >= L[2]) return;
  if (FT.lastHitF == null || FT.lastHitF > L[1] || !FT.hit.size) return;
  const T = targets().find(t => (t.k || 0) === FT.lastHitK); if (!T || !T.pos || T.ft && T.ft.dying) return;
  const left = Math.max(1, L[2] - f), tv = T.vel || T.ft && T.ft.vel || _o.set(0, 0, 0);
  const px = T.pos.x + tv.x * left, pz = T.pos.z + tv.z * left, dx = px - FT.pos.x, dz = pz - FT.pos.z, d = Math.hypot(dx, dz);
  if (d > 0.05) {
    FT.yaw += Math.max(-0.25, Math.min(0.25, wrap(Math.atan2(dx, dz) - FT.yaw)));
    const want = Math.max(0, d - 0.8), vmax = Math.max(runMax() * 1.8, Math.hypot(tv.x, tv.z) + 0.1), tx = dx / d * Math.min(vmax, want / left), tz = dz / d * Math.min(vmax, want / left);
    const ex = tx - FT.vel.x, ez = tz - FT.vel.z, el = Math.hypot(ex, ez), acc = L[3];
    if (el > acc) { FT.vel.x += ex / el * acc; FT.vel.z += ez / el * acc; } else { FT.vel.x = tx; FT.vel.z = tz; }
  }
  const h = (CHARS[T.charId] || {}).height || 1.72, dy = T.pos.y + (tv.y || 0) * left + h * 0.45 - (FT.pos.y + 0.9);
  FT.vel.y += Math.max(-0.035, Math.min(0.035, dy / left * 0.5));
}
export function arenaLunge(f) {
  if (FT.state === 'aerial') arenaLunge2(f);
  grabAim(f);
  if (FT.lungeS == null) return;
  const T = FT.lungeP != null ? primById(FT.lungeP) : bySlot(FT.lungeS), mv = FT.moveName || '';
  if (!T || T.ft && T.ft.dying || (FT.state !== 'attack' && FT.state !== 'aerial') || (FT.lungeD ? !DASHES[S.charId].test(mv) : f > FT.lungeE || FT.hit.size > 0)) { FT.lungeS = null; return; }
  const left = Math.max(1, FT.lungeF - f), k = FT.lungeD ? 6 : left;
  const px = T.pos.x + T.vel.x * k, pz = T.pos.z + T.vel.z * k, dx = px - FT.pos.x, dz = pz - FT.pos.z, d = Math.hypot(dx, dz);
  if (d < 0.05) return;
  const turn = Math.max(-0.22, Math.min(0.22, wrap(Math.atan2(dx, dz) + (FT.revAim ? Math.PI : 0) - FT.yaw))) * (FT.lungeD ? 0.25 : 1);
  FT.yaw += turn;
  if (FT.lungeD) { const c = Math.cos(turn), s = Math.sin(turn), x = FT.vel.x, z = FT.vel.z; FT.vel.x = x * c + z * s; FT.vel.z = -x * s + z * c; return; }
  if (FT.lungeG) {
    const reach = (FT.move && FT.move.reach || 0.85) + 0.15, want = Math.max(0, d - reach), vmax = Math.max(runMax() * 0.9, Math.hypot(T.vel.x, T.vel.z) + 0.05);
    const tx = dx / d * Math.min(vmax, want / left), tz = dz / d * Math.min(vmax, want / left), ex = tx - FT.vel.x, ez = tz - FT.vel.z, el = Math.hypot(ex, ez);
    if (el > GRAB_ACC) { FT.vel.x += ex / el * GRAB_ACC; FT.vel.z += ez / el * GRAB_ACC; } else { FT.vel.x = tx; FT.vel.z = tz; }
    return;
  }
  const want = Math.max(0, d - 1.0), vmax = Math.max(runMax() * 1.6, Math.hypot(T.vel.x, T.vel.z) + 0.08), tx = dx / d * Math.min(vmax, want / left), tz = dz / d * Math.min(vmax, want / left);
  const ex = tx - FT.vel.x, ez = tz - FT.vel.z, el = Math.hypot(ex, ez), acc = 0.07;
  if (el > acc) { FT.vel.x += ex / el * acc; FT.vel.z += ez / el * acc; } else { FT.vel.x = tx; FT.vel.z = tz; }
  const h = T.ft ? (CHARS[T.charId] || {}).height || 1.72 : tallOf(T), py = T.pos.y + T.vel.y * left + h * 0.45, dy = py - (FT.pos.y + 0.9);
  FT.vel.y += Math.max(-0.03, Math.min(0.03, dy / left * 0.4));
}
const shieldOut = () => FT.wpn === 1 && !!(GUNS[S.charId] || {}).shield;
const swordOut = () => FT.wpn === 1 && !!(GUNS[S.charId] || {}).sword;
function setWeapon(w) {
  if (w === FT.wpn) return;
  if (w === 2 && !FT.pick) { if (ACTIVE === LOCAL) say('No pickup'); return; }
  if (w === 1 && !GUNS[S.charId]) { if (ACTIVE === LOCAL) say('No weapon: melee only'); return; }
  if (w === 1 && ctfCarrying(ACTIVE.slot)) { if (ACTIVE === LOCAL) say('Carrying the flag: no secondary'); return; }
  if (w === 1 && GUNS[S.charId].shield && guardBroken()) { if (ACTIVE === LOCAL) say('Shield regenerating'); return; }
  FT.wpn = w; FT.bow = 0; FT.burstN = 0; if (ACTIVE === LOCAL) say(w === 2 ? WEAPONS[FT.pick.id].name : w ? GUNS[S.charId].name : 'Melee');
}
const SMASH_W = 5;
function smashKey() { return held('upMod') || BUF.upMod > 0 ? 'usmash' : held('crouch') ? 'dsmash' : 'fsmash'; }
const swordSmash = n => 'sword' + n[0].toUpperCase() + n.slice(1);
function smashSwap(f) {
  if (f + (FT.charge || 0) > SMASH_W || !FT.grounded || FT.hit.size) return false;
  const n = FT.moveName || '', sw = n === 'swordFsmash', q = sw || n === 'dashattack' || /^fsmash/.test(n);
  if (!q && !(n === 'utilt' && BUF.smash > 0)) return false;
  const k = q ? smashKey() : 'usmash'; if (k === 'fsmash' || !S.MOVES[sw ? swordSmash(k) : k]) return false;
  BUF.smash = BUF.upMod = 0; FT.jabOn = false; return go(sw ? swordSmash(k) : k);
}
function actions(ground) {
  if (took('wpn0')) setWeapon(0); if (took('wpn1')) setWeapon(1); if (took('wpn2')) setWeapon(2);
  if (FT.atkLock > 0) return false;
  if ((FT.bomb > 0 || FT.veg > 0) && (FT.veg === 11 ? BUF.grab > 0 || BUF.ab4 > 0 : BUF.ab4 > 0 || BUF.atk > 0 || BUF.smash > 0) && S.MOVES.itemThrow) {
    FT.throwHard = BUF.smash > 0; BUF.ab4 = BUF.atk = BUF.smash = BUF.grab = 0;
    FT.throwDir = IN.ap > 0.6 ? 'up' : IN.ap < -0.6 ? 'down' : 'fwd'; FT.yaw = IN.ay;
    startMove(!ground && S.MOVES.itemThrowAir ? 'itemThrowAir' : 'itemThrow'); return true;
  }
  const ab = took('ab1') ? 'nspecial' : took('ab2') ? 'sspecial' : took('ab3') ? 'uspecial' : took('ab4') ? 'dspecial' : null;
  if (ab && (FT['cd_' + ab] > 0)) { if (ACTIVE === LOCAL) say('Not ready'); }
  else if (ab && !(ab === 'dspecial' && !ground && FT.lwOff) && !(ab === 'sspecial' && !ground && FT.sideUsed) && !(!ground && !S.MOVES[ab + 'Air'] && S.MOVES[ab] && S.MOVES[ab].groundOnly)) {
    const cd = (ABIL_CD[S.charId] || {})[ab]; if (cd) FT['cd_' + ab] = cd;
    if (ab === 'sspecial' && !ground && S.charId !== 'jigglypuff') FT.sideUsed = true;
    if (ab === 'uspecial' && ground && HOP_UP.has(S.charId) && S.MOVES.uspecialAir) {
      FT.grounded = false; FT.vel.y = Math.max(FT.vel.y, 0.1); FT.pos.y += 0.05; FT.ff = false;
      return go('uspecialAir');
    }
    if (go(!ground && S.MOVES[ab + 'Air'] ? ab + 'Air' : ab)) return true;
  }
  if (ground && (took('grab') || FT.wpn !== 1 && held('block') && took('atk'))) { BUF.grab = 0; return go('grab'); }
  if (!ground && !swordOut()) BUF.upMod = 0;
  if (swordOut()) {
    if (!ground) {
      BUF.airF = BUF.airU = BUF.airD = 0;
      if (took('smash')) return go('dair');
      if (took('upMod') || took('grab')) return go('uair');
    }
    if (ground && S.MOVES.swordFsmash && took('smash')) { const k = smashKey(); BUF.upMod = 0; return go(swordSmash(k)); }
    if (took('block')) { FT.swQ = 2; FT.swQT = FT.t; } else if (took('atk')) { FT.swQ = 1; FT.swQT = FT.t; }
    if (!FT.swQ) return false;
    if (FT.t - FT.swQT > SWQ_T) { FT.swQ = 0; return false; }
    if (FT.jabOn || FT.meleeCD > 0) return false;
    const heavy = FT.swQ === 2; FT.swQ = 0;
    if (!heavy && ground) return startString('swordFtilt');
    FT.jabOn = true; FT.jabHit = false; FT.jabI = 99; FT.jabFin = true;
    return go(heavy ? (ground ? 'swordSmash' : 'swordFair') : 'swordAir');
  }

  if (!ground && !shieldOut()) {
    if (AIR_F_BACK.has(S.charId) && S.MOVES.bair && took('airF')) return go('bair', true);
    const n = took('airF') ? 'fair' : took('airU') ? 'uair' : took('airD') ? 'dair' : null;
    if (n) return go(S.MOVES[n] ? n : 'nair');
  }
  const fwdHeld = IN.mag > 0.2 && IN.x * Math.sin(IN.ay) + IN.z * Math.cos(IN.ay) > 0.5;
  if (ground && !shieldOut() && BUF.smash > 0 && smashKey() !== 'fsmash') { const k = smashKey(); BUF.smash = BUF.upMod = 0; return go(k); }
  if (ground && fwdHeld && FT.wpn !== 1 && S.MOVES.dashattack && hsp() > S.FA.walkMax * 1.05 && !shieldOut() && took('smash')) {
    FT.daSp = Math.max(hsp(), runMax()); return go('dashattack');
  }
  if (took('smash') && !shieldOut()) return go(ground ? 'fsmash' : (IN.ap > 0.45 ? 'uair' : IN.ap < -0.45 ? 'dair' : 'fair'));
  if (FT.wpn === 2 && FT.pick && FT.pick.id === 'ham' && took('atk')) {
    if (FT.jabOn || FT.meleeCD > 0) return false;
    const n = ground ? 'ftilt' : S.MOVES.fair ? 'fair' : 'nair';
    FT.jabOn = true; FT.jabHit = false; FT.jabI = 99; FT.jabFin = true; FT.hamSwing = true; FT.hamUsed = false;
    return go(n);
  }
  if (shieldOut() && took('atk')) {
    if (!S.MOVES.parry) return false;
    if (FT.parryCD > 0) { if (ACTIVE === LOCAL) say('Parry not ready'); return false; }
    FT.parryCD = S.MOVES.parry.cd; FT.parried = 0; return go(ground ? 'parry' : 'parryAir');
  }
  if (ground && FT.wpn !== 1 && took('upMod') && S.MOVES.utilt) return tilt('utilt');
  if (FT.wpn !== 1 && took('atk')) {
    if (CHARS[S.charId].atkDash && !(ground && held('crouch') && S.MOVES.dtilt)) return airDash();
    if (FT.jabOn || FT.meleeCD > 0) return false;
    if (!ground) return startString('nair');
    const sliding = FT.slideT > 0 && hsp() > 0.02;
    if (held('crouch') && S.MOVES.dtilt) return tilt('dtilt');
    if ((sliding || fwdHeld && hsp() <= S.FA.walkMax * 1.05) && S.MOVES.ftilt) return tilt('ftilt');
    return startString(jabString()[0] || 'jab1');
  }
  return false;
}
export function arenaAttack(m, f) {
  if (smashSwap(f)) return true;
  if (!FT.jabOn || FT.wpn === 1 && !swordOut()) return false;
  const s = jabString(), i = FT.jabI | 0, nx = s[i + 1];
  if (!i && f <= 2 && FT.wpn !== 1 && FT.moveName === s[0] && held('block') && S.MOVES.grab) { FT.jabOn = false; startMove('grab'); return true; }
  if (!nx || FT.moveName !== s[i]) return false;
  const hc = m.hitNext && FT.hit.size > 0;
  const from = hc ? 1 : m.next ? m.next[1] : Math.ceil((m.iasa || m.total) * 0.5);
  if (f >= from && took('atk')) { if (FT.hit.size) FT.jabHit = true; FT.jabI = i + 1; FT.jabFin = i + 1 === s.length - 1; startMove(nx); if (hc && S.MOVES[nx].skipTo) FT.f = S.MOVES[nx].skipTo; return true; }
  return false;
}
export function arenaCancel(m) {
  if (took('jump')) { jump(); return true; }
  if (took('dodge')) { dodge(); return true; }
  if (actions(true)) return true;
  if (IN.mag > 0.25 && !m.then && !m.loop && (!m.special || m.arenaIasa)) { setState('run'); return true; }
  return false;
}
export function arenaAirCancel() {
  if (took('jump')) { if (!S.horde && FT.wallJ < 3 && (FT.t - FT.wallT < 8 || wallProbe())) { wallStart(); return true; } if (FT.jumps > 0) { djump(); return true; } }
  if (BUF.dodge > 0 && !FT.adUsed && canDodge()) { BUF.dodge = 0; airDodge(); return true; }
  return actions(false);
}

export function arenaLogic() {
  const st = FT.state;
  switch (st) {
    case 'idle': case 'walk': case 'run': case 'dash': case 'turn': case 'skid': case 'crouch': {
      FT.yaw = IN.ay;
      FT.blocking = held('block') && canBlock();
      const kb = launch() > 0.12;
      if (!kb && took('jump')) { jump(); return true; }
      if (!kb && BUF.dodge > 0 && canDodge()) { BUF.dodge = 0; dodge(); return true; }
      if (actions(true)) return true;
      if (slide()) return true;
      arenaDrive(1);
      const s = hsp(), want = s < 0.01 && IN.mag < 0.2 ? 'idle' : s < S.FA.walkMax * 1.05 ? 'walk' : 'run';
      if (want !== st) setState(want);
      FT.phase += s * Math.PI * 2 / (want === 'run' ? 2.6 : 1.1);
      return true;
    }
    case 'air': {
      const kb = launch() > 0.12;
      if (kb && took('dodge')) FT.techAt = FT.t;
      FT.yaw = IN.ay;
      FT.blocking = false;
      if (!kb && CHARS[S.charId].onAir && CHARS[S.charId].onAir()) return true;
      if (!(kb ? actions(false) : arenaAirCancel())) { arenaAirMove(); if (!djRise()) gravity(); }
      return true;
    }
    case 'airdodge': {
      if (FT.f > 3) { FT.vel.x *= 0.93; FT.vel.z *= 0.93; }
      if (FT.adK && FT.f >= AD_T) { FT.adK = 0; setState('air'); FT.airAnim = 'fall'; FT.airF = 99; return true; }
      FT.vel.y -= S.FA.gravity * 0.4;
      if (FT.f >= 18) { setState('air'); FT.airAnim = 'fall'; FT.airF = 99; }
      return true;
    }
    case 'roll': if (!FT.rollClip && FT.f >= 18) { setState('idle'); return true; } return false;
    case 'land': {
      friction(S.FA.friction * (FT.slideT > 0 ? WD_FRIC : 1) * WD_K());
      if (FT.f >= FT.lag) setState('idle');
      return true;
    }
    case 'jumpsquat': {
      FT.yaw = IN.ay;
      if (took('dodge')) {
        const n = IN.mag <= 0.25, s = n && { x: IN.x, z: IN.z, mag: IN.mag };
        if (n) { IN.x = Math.sin(IN.ay); IN.z = Math.cos(IN.ay); IN.mag = 1; }
        wavedash(); FT.vel.x *= WD_K(); FT.vel.z *= WD_K();
        if (n) { Object.assign(IN, s); FT.slideHold = true; }
        return true;
      }
      if (BUF.smash > 0 && !FT.autoHop) FT.qHop = true;
      if (FT.f >= JSQ()) hop();
      return true;
    }
    case 'ride': rideLogic(); return true;
    case 'wallrun': case 'wallclimb': wallLogic(); return true;
    case 'hitstun': if (took('dodge')) FT.techAt = FT.t; return false;
    case 'down': if (took('dodge')) BUF.shield = 6; return false;
    case 'hold': {
      if (FT.pf > 0) return false;
      const n = took('upMod') ? 'uthrow' : took('crouch') ? 'dthrow' : took('down') ? 'bthrow' : took('up') || took('smash') || took('grab') ? 'fthrow' : null;
      if (!n) return false;
      startMove(n); return true;
    }
    case 'carry':
      BUF.up = BUF.down = 0; if (took('upMod')) BUF.up = 6;
      return false;
  }
  return false;
}

export function arenaStopTick() { if (S.horde && ACTIVE === FIGHTERS[0] && !(H.phase === 'boss' && !PR.list.length)) worldTick(); }
export function arenaTick() {
  if (!FT.hpMax) initFT();
  if (ACTIVE === FIGHTERS[0]) { worldTick(); ctfWorld(); if (ARENA.whispy) whispyTick(ARENA.whispy); if (ARENA.randall) randallTick(ARENA.randall); }
  if (ARENA.whispy && !FT.dying) FT.pos.z += whispyWind(ARENA.whispy, FT.pos);
  if (ARENA.randall && !FT.dying) randallCarry(ARENA.randall, FT);
  fighterWorld();
  ctfFighter(); if (FT.wpn === 1 && ctfCarrying(ACTIVE.slot)) FT.wpn = 0;
  if (FT.dying > 0) {
    FT.inv = Math.max(FT.inv, 2);
    if (--FT.dying === 0) { koFx(FT.pos); respawn(false); return; }
  }
  if (ACTIVE === FIGHTERS[0]) for (const k of ARENA.packs) if (k.t > 0) k.t--;
  if (FT.padT > 0) FT.padT--;
  if (FT.gunCD > 0) FT.gunCD--;
  if (FT.dodgeCD > 0) FT.dodgeCD--;
  if (FT.adCD > 0) FT.adCD--;
  if (FT.grounded) FT.adAir = false;
  for (const k of ['cd_nspecial', 'cd_sspecial', 'cd_uspecial', 'cd_dspecial', 'parryCD']) if (FT[k] > 0) FT[k]--;
  if (FT.atkLock > 0) FT.atkLock--;
  if (FT.meleeCD > 0) FT.meleeCD--;
  if (FT.jabOn) {
    if (FT.hit.size) FT.jabHit = true;
    const s = jabString(), inString = (FT.state === 'attack' || FT.state === 'aerial') && (s.includes(FT.moveName) || FT.moveName === 'nair' || /^sword/.test(FT.moveName || ''));
    if (!inString && !(FT.hamSwing && (FT.state === 'attack' || FT.state === 'aerial'))) { FT.jabOn = false; FT.jabFin = false; FT.hamSwing = false; FT.meleeCDmax = FT.meleeCD = swordOut() ? SWORD_CD : FT.jabHit ? JAB_CD_HIT : JAB_CD_MISS; }
  }
  if (FT.grounded) BUF.hopMode = 0;
  else if (took('hopMode')) { FT.bhopShort = !FT.bhopShort; say(FT.bhopShort ? 'Bunny-hop: short hops' : 'Bunny-hop: full hops'); }
  if (FT.shCut && FT.state === 'air' && FT.airAnim === 'jump' && FT.vel.y > 0 && !held('jump') && FT.airF <= 8) {
    FT.vel.y = Math.min(FT.vel.y, Math.max(0, S.FA.shortHop - S.FA.gravity * FT.airF)); FT.shCut = false;
  }
  const loco = LOCO.has(FT.state);
  if (!loco || FT.shield == null) FT.blocking = false;
  if (FT.blocking) FT.shield = Math.max(0, FT.shield - BLOCK.drain);
  guardTick(shieldOut() && loco);
  if (FT.grounded && FT.padT <= 0 && !FT.dying) for (const p of ARENA.pads)
    if ((FT.pos.x - p.x) ** 2 + (FT.pos.z - p.z) ** 2 < 1.7 && Math.abs(FT.pos.y - p.y) < 0.5) { launchPad(p); break; }
  const GA = GUNS[S.charId] || {};
  for (const k of ARENA.packs) {
    if (k.t > 0 || FT.dying || (FT.pos.x - k.x) ** 2 + (FT.pos.z - k.z) ** 2 >= 1.6 || Math.abs(FT.pos.y - k.y) >= 1.3) continue;
    if (k.ammo) {
      if (!GA.res || FT.res == null || FT.gunOf !== S.charId || FT.res >= resOf(GA)) continue;
      const n = Math.min(resOf(GA) - FT.res, Math.ceil(resOf(GA) * AMMO_PACK)); FT.res += n; k.t = AMMO_BACK;
      if (!sfxAt('aAmmo', FT.pos, 0.55)) sfx(SOUNDS_COMMON.jump, 0.3, 1.3); if (ACTIVE === LOCAL) say('+' + n + ' ammo');
    } else if (FT.hp < FT.hpMax) {
      FT.hp = Math.max(FT.hp, Math.min(FT.hpMax, FT.hp + k.heal)); k.t = 900; if (!sfxAt('aHealth', FT.pos, 0.55)) sfx(SOUNDS_COMMON.jump, 0.3, 1.6); if (ACTIVE === LOCAL) say('+' + k.heal + ' health');
    }
  }
  FT.upC = null;
  if (FT.blocking && loco) { FT.upC = 'shield'; FT.upT = FT.t % Math.max(1, clipLen('shield')); }
  weapon(loco || rideArmed());
}
function weapon(loco) {
  bloomTick();
  if (FT.wpn === 2) { pickWeapon(loco); return; }
  if (FT.wpn !== 1) return;
  const G = GUNS[S.charId] || {};
  if (G.shield || G.sword) return;
  if ((G.mag || G.res) && (FT.ammo == null || FT.res == null || FT.gunOf !== S.charId)) { FT.ammo = G.mag || 0; FT.res = resOf(G); FT.gunOf = S.charId; FT.reloadT = 0; }
  if (FT.reloadT > 0 && --FT.reloadT === 0) { const n = Math.min(G.mag - FT.ammo, FT.res); FT.ammo += n; FT.res -= n; if (G.csnd) sfxAt(G.csnd, FT.pos, 0.5); }
  const dry = () => { if (held('atk') && FT.t - (FT.dryT ?? -99) > 60 && ACTIVE === LOCAL) { FT.dryT = FT.t; say('Out of ammo: find an ammo pack'); sfx(SOUNDS_COMMON.jump, 0.2, 2.2); } };
  if (!loco) { FT.bow = 0; FT.burstN = 0; FT.cnH = 0; FT.lzT = 0; return; }
  BUF.atk = 0;
  const M = S.MOVES, cl = n => M[n] && M[n].clip;
  if (G.kind) {
    const a = aimPose(G); FT.upC = a.c; FT.upT = a.t;
    if (G.mag) {
      const reload = () => { FT.reloadT = PR.perk && PR.perk(ACTIVE, 'reload') ? Math.ceil(G.reload / 2) : G.reload;     if (G.rsnd) gunFx('r', () => sfxAt(G.rsnd, FT.pos, 0.5)); };
      if (BUF.reload > 0 && FT.ammo < G.mag && FT.res > 0 && !(FT.reloadT > 0)) { BUF.reload = 0; reload(); }
      else if (FT.ammo <= 0 && FT.res > 0 && !(FT.reloadT > 0)) reload();
      if (FT.ammo <= 0 && FT.res <= 0) dry();
      if (G.pump && FT.ammo > 0 && !(FT.reloadT > 0)) { const d = FT.t - FT.shotT; if (d === 12) sfxAt('aPumpBack', FT.pos, 0.45); else if (d === 20) sfxAt('aPumpFwd', FT.pos, 0.45); }
      const fresh = held('atk') && !FT.atkPrev; FT.atkPrev = held('atk');
      const A = G.alt, ready = !(FT.atkLock > 0) && !(FT.reloadT > 0) && !(FT.lzT > 0);
      if (A && held('block') && ready && FT.gunCD <= 0 && FT.ammo >= A.cost) {
        FT.ammo -= A.cost; FT.gunCD = A.cd; FT.shotT = FT.t; FT.lzT = G.delay; FT.lzAlt = true;
        if (G.tsnd) gunFx('t', () => sfxAt(G.tsnd, FT.pos, 0.45, 0.8));
      } else if (held('atk') && ready && (FT.gunCD <= 0 || fresh && G.tapCd && FT.t - FT.shotT >= G.tapCd) && FT.ammo > 0) {
        FT.ammo--; FT.gunCD = G.cd; FT.shotT = FT.t;
        if (G.kind === 'proj') { FT.lzT = G.delay; FT.lzAlt = false; if (G.tsnd) gunFx('t', () => sfxAt(G.tsnd, FT.pos, 0.45)); } else gunFx('g', () => compensated(true, () => fireScan(G)));
      }
      if (FT.lzT > 0 && --FT.lzT === 0) {
        aimFrom(handOf(G), true); const after = r => G.tlen ? Math.max(0, G.tlen / r - (G.delay - 1) / 60) : 0;
        if (FT.lzAlt && A) { fireShot(_o, _dir, A.speed, A.life, A.dmg, A.shot, A.stun); gunFx('g', () => sfxAt(G.snd, _o, G.vol || 0.55, 0.7, after(0.8))); }
        else { fireShot(_o, _dir, G.speed, G.life, G.dmg, G.shot, 0, G.size || 0); gunFx('g', () => sfxAt(G.snd, _o, G.vol || 0.5, G.rate || 1, after(1))); }
        FT.lzAlt = false;
      }
    } else if (G.cannon) {
      if (held('atk') && !(FT.cnH > 0) && FT.res <= 0) dry();
      else if (held('atk') && !(FT.atkLock > 0) && (FT.cnH > 0 || FT.gunCD <= 0)) {
        FT.cnH = (FT.cnH || 0) + 1;
      } else if (FT.cnH > 0) {
        const h = FT.cnH; FT.cnH = 0;
        if (h <= G.tap) { if (FT.gunCD <= 0 && !(FT.burstN > 0)) { FT.burstN = G.burst; FT.gunCD = G.cd; FT.shotT = FT.t - G.gap; FT.res--; } }
        else cannonCharge(G, h - G.tap);
      }
      if (FT.cnH - G.tap >= G.full) { cannonCharge(G, G.full); FT.cnH = 0; }
      if (FT.burstN > 0 && FT.t - FT.shotT >= G.gap) { FT.burstN--; FT.shotT = FT.t; aimFrom(G.from, true); fireShot(_o, _dir, G.speed, G.life, G.dmg, 4); gunFx('g', () => cannonSfx(0.35, 1.7)); }
    } else {
      if (held('atk') && FT.gunCD <= 0 && !(FT.burstN > 0) && G.res && FT.res <= 0) dry();
      else if (held('atk') && !(FT.atkLock > 0) && FT.gunCD <= 0 && !(FT.burstN > 0)) { FT.burstN = G.burst; FT.gunCD = G.cd; FT.shotT = FT.t - G.gap; if (G.res) FT.res--; }
      if (FT.burstN > 0 && FT.t - FT.shotT >= G.gap) { FT.burstN--; FT.shotT = FT.t; gunFx('g', () => fireFlame(G)); }
      if (G.hover && !FT.grounded && FT.t - FT.shotT < 12 && FT.vel.y < -G.hover) FT.vel.y = -G.hover;
    }
  } else if (S.charId === 'fox') {
    if (held('atk') && FT.gunCD <= 0) { FT.gunCD = 9; FT.shotT = FT.t; fireBolt(); }
    const c = cl('nspecialLoop');
    if (c) { FT.upC = c; FT.upT = FT.t - FT.shotT < 20 ? (FT.t - FT.shotT) % Math.max(1, clipLen(c)) : 0; }
  } else if (S.charId === 'pluto') {
    const c0 = cl('nspecialAir'), c1 = cl('nspecialLoopAir'), c2 = cl('nspecialEndAir'), n0 = clipLen(c0);
    if (held('atk') && !(FT.bow > 0) && FT.gunCD <= 0 && FT.res <= 0) dry();
    else if (held('atk') && (FT.bow > 0 || FT.gunCD <= 0)) {
      FT.bow = Math.min(BOW_FULL, (FT.bow || 0) + 1); FT.bowT = (FT.bowT || 0) + 1;
      if (FT.bow === 1) sfxAt('aBowPull', FT.pos, 0.45);
      const t = BOW_REST + FT.bowT;
      if (t < n0) { FT.upC = c0; FT.upT = t; } else { FT.upC = c1; FT.upT = (t - n0) % Math.max(1, clipLen(c1)); }
    } else if (FT.bow > 0) { fireArrow(Math.min(1, FT.bow / BOW_FULL)); FT.res--; FT.bow = 0; FT.bowT = 0; FT.shotT = FT.t; FT.gunCD = BOW_CD; }
    if (!FT.bow && c2 && FT.t - FT.shotT < clipLen(c2)) { FT.upC = c2; FT.upT = FT.t - FT.shotT; }
    else if (!FT.bow && c0) { FT.upC = c0; FT.upT = BOW_REST; }
  }
}
function cannonCharge(G, h) {
  const c = Math.min(1, h / G.full); aimFrom(G.from, true);
  fireShot(_o, _dir, G.cSpeed, G.cLife, Math.round(G.cDmg[0] + (G.cDmg[1] - G.cDmg[0]) * c), 5, 0, c); FT.gunCD = Math.round(G.cd * 1.5); FT.shotT = FT.t; FT.res--;
  gunFx('g', () => cannonSfx(0.55, 1));
}
const ROCKET_CD = 48;
function pickWeapon(loco) {
  const P = FT.pick;
  if (!P) { FT.wpn = 0; return; }
  if (WEAPONS[P.id].sfa) { sfaWeapon(P, WEAPONS[P.id], loco); return; }
  if (P.id !== 'rocket' || !loco) return;
  BUF.atk = 0;
  const a = aimPose({}); FT.upC = a.c; FT.upT = a.t;
  if (held('atk') && !(FT.atkLock > 0) && FT.gunCD <= 0 && P.n > 0) {
    FT.pick = { ...P, n: P.n - 1 }; FT.gunCD = ROCKET_CD; FT.shotT = FT.t;
    jointWorld('fistR', _o); _o.y += 0.25;
    if (IN.tp && (IN.tp[0] || IN.tp[2])) _dir.set(IN.tp[0] - _o.x, IN.tp[1] - _o.y, IN.tp[2] - _o.z).normalize();
    else _dir.set(Math.cos(IN.ap || 0) * Math.sin(FT.yaw), Math.sin(IN.ap || 0), Math.cos(IN.ap || 0) * Math.cos(FT.yaw));
    fireRocket(_o.clone().addScaledVector(_dir, 0.6), _dir.clone(), ACTIVE.slot);
    if (FT.pick.n <= 0) { dropPick(); if (ACTIVE === LOCAL) say('Out of rockets'); }
  }
}
function sfaAim() {
  jointWorld('fistR', _o); _o.y += 0.25;
  if (IN.tp && (IN.tp[0] || IN.tp[2])) _dir.set(IN.tp[0] - _o.x, IN.tp[1] - _o.y, IN.tp[2] - _o.z).normalize();
  else _dir.set(Math.cos(IN.ap || 0) * Math.sin(FT.yaw), Math.sin(IN.ap || 0), Math.cos(IN.ap || 0) * Math.cos(FT.yaw));
}
function sfaShoot(id, snd, rate) {
  const R = SFA_SHOT[id]; sfaAim();
  if (R.spread) { _dir.x += (srnd() - 0.5) * 2 * R.spread; _dir.y += (srnd() - 0.5) * 2 * R.spread; _dir.z += (srnd() - 0.5) * 2 * R.spread; _dir.normalize(); }
  fireShot(_o.addScaledVector(_dir, 0.4), _dir, R.sp, R.life, R.dmg, 6);
  gunFx('g', () => sfxAt(snd, _o, 0.5, rate));
}
function sfaWeapon(P, D, loco) {
  if (!loco) { FT.cnH = 0; return; }
  BUF.atk = 0;
  const h = sfaHold(P.id), a = h ? { c: h.c, t: 0 } : aimPose({}); FT.upC = a.c; FT.upT = a.t;
  const ready = !(FT.atkLock > 0) && FT.gunCD <= 0, fresh = held('atk') && !FT.atkPrev; FT.atkPrev = held('atk');
  let shot = false;
  if (D.sfa === 'charge') {
    if (held('atk')) {
      FT.cnH = (FT.cnH || 0) + 1;
    } else if (FT.cnH > 0) {
      const lv = D.charge.filter(t => FT.cnH >= t).length; FT.cnH = 0;
      if (ready || lv) { sfaShoot(D.shots[lv], 'aLaser', lv ? 0.85 - 0.1 * lv : 1.15); shot = true; }
    }
  } else if (ready && (D.sfa === 'auto' ? held('atk') : fresh)) {
    if (D.sfa === 'homing') {
      sfaAim(); const R = SFA_SHOT[D.shots[0]];
      let tgt = null, best = 80;
      for (const C of FIGHTERS) {
        if (C === ACTIVE || C.ft.dead || C.ft.dying || allies(C.slot, ACTIVE.slot)) continue;
        const d = new THREE.Vector3(C.pos.x - _o.x, C.pos.y + 1 - _o.y, C.pos.z - _o.z), l = d.length();
        if (l < best && d.dot(_dir) > l * Math.cos(Math.PI / 6)) { best = l; tgt = C.slot; }
      }
      fireRocket(_o.clone().addScaledVector(_dir, 0.6), _dir.clone(), ACTIVE.slot, { sp: R.sp, life: R.life, dmg: R.dmg, R: 4, turn: R.turn * Math.PI / 180 / 4, tgt });
    } else if (P.id === 'sfaMachineGun') sfaShoot(D.shots[0], 'aLaser', 0.75);
    else sfaShoot(D.shots[0], D.sfa === 'auto' ? 'hChaingun' : 'aLaser', D.sfa === 'auto' ? 1.1 : 0.6);
    shot = true;
  }
  if (!shot) return;
  FT.gunCD = D.cd; FT.shotT = FT.t;
  if (!D.inf) { FT.pick = { ...P, n: P.n - 1 }; if (FT.pick.n <= 0) { dropPick(); if (ACTIVE === LOCAL) say(D.name + ': out of ammo'); } }
}
const SFA_PILOT = { fox: { pilot: 'fox', grip: ['nspecial_loop', 3], hand: 'joint_57', headRoll: 0.3,
  map: [[3, 'joint_21'], [4, 'joint_22'], [7, 'joint_40'], [8, 'joint_53'], [9, 'joint_54'], [10, 'joint_56'], [11, 'joint_57'], [12, 'joint_23'], [13, 'joint_24'], [14, 'joint_26'], [15, 'joint_27']] } };
const _shq = new THREE.Quaternion(), _shd = new THREE.Quaternion();
export function sfaHold(wid) {
  const G = S.GLB, F = SFA_PILOT[S.charId], H = F && SFA_HOLDS[F.pilot], D = H && H[wid];
  if (!D || !G.ready || !G.clips || !G.bones) return null;
  const C = G.sfaH || (G.sfaH = {}); if (C[wid]) return C[wid];
  const M = F.map.map(([j, n]) => [j, G.model.getObjectByName(n)]), hand = G.model.getObjectByName(F.hand);
  if (!hand || M.some(m => !m[1])) return null;
  const keep = G.an.map(a => [a.b.quaternion.clone(), a.b.position.clone()]);
  for (const a of G.an) { a.b.quaternion.copy(a.rq); a.b.position.copy(a.rp); }
  fRoot.updateMatrixWorld(true);
  const rq = fRoot.getWorldQuaternion(new THREE.Quaternion()), rqi = rq.clone().invert(), Q = a => new THREE.Quaternion().fromArray(a);
  const rest = M.map(([, b]) => rqi.clone().multiply(b.getWorldQuaternion(new THREE.Quaternion())));
  const own = new Set(G.an.map(a => a.b)), fing = new Set(), gc = G.clips[F.grip[0]];
  for (const h of [G.bones.fistR, G.bones.fistL]) h.traverse(o => { if (o !== h && own.has(o)) fing.add(o); });
  if (gc) for (const e of gc.tr) { const an = G.an[e.i]; if (!e.q || !fing.has(an.b)) continue; let k = 0; while (k < e.t.length - 1 && e.t[k + 1] <= F.grip[1] / 60) k++; an.b.quaternion.fromArray(e.v, k * 4); }
  M.forEach(([j, b], i) => {
    _shd.copy(Q(D.q[j])).multiply(Q(H.bind.q[j]).invert());
    if (j === 7 && F.headRoll != null) { const z = new THREE.Vector3(0, 0, 1); _shq.setFromUnitVectors(z, z.clone().applyQuaternion(_shd)); _shd.copy(_shq.slerp(_shd.clone(), F.headRoll)); }
    b.parent.updateWorldMatrix(true, false);
    b.quaternion.copy(b.parent.getWorldQuaternion(_shq).invert().multiply(rq).multiply(_shd).multiply(rest[i]));
  });
  fRoot.updateMatrixWorld(true);
  const w = b => b.getWorldPosition(new THREE.Vector3()), P = (o, k) => new THREE.Vector3().fromArray(o.p[k]);
  const s = w(G.bones.shR).distanceTo(w(hand)) / P(H.bind, 9).distanceTo(P(H.bind, 11));
  const gp = w(hand).add(P(D, 24).sub(P(D, 11)).multiplyScalar(s).applyQuaternion(rq)), gq = rq.clone().multiply(Q(D.q[24]));
  const gun = new THREE.Matrix4().copy(hand.matrixWorld).invert().multiply(new THREE.Matrix4().compose(gp, gq, hand.getWorldScale(new THREE.Vector3())));
  const bones = {};
  for (const b of [...M.map(m => m[1]), ...fing]) bones[b.name] = { q: b.quaternion.toArray(), p: b.position.toArray() };
  G.an.forEach((a, i) => { a.b.quaternion.copy(keep[i][0]); a.b.position.copy(keep[i][1]); });
  fRoot.updateMatrixWorld(true);
  const c = 'sfa_' + wid; G.clips[c] = makePoseClip(G, c, bones);
  return (C[wid] = { c, hand, gun });
}
const FIRE_OUT = 9;
function fireClipT(G) {
  const d = FT.t - FT.shotT; if (!G.fire || d < 0 || !S.GLB.clips || !S.GLB.clips[G.fire]) return -1;
  if (G.fireEnd && d >= G.fireEnd + FIRE_OUT) return -1;
  const n = G.delay - 1, t = G.fireTo && d >= n ? G.fireAt + (G.fireTo - G.fireAt) * Math.min(1, (d - n) / 3) : !G.fireAt ? d : d < n ? d * G.fireAt / n : G.fireAt + d - n;
  return t < clipLen(G.fire) ? t : -1;
}
function aimPose(G) {
  const ft = fireClipT(G); if (ft >= 0) return { c: G.fire, t: ft };
  if (G.aim && S.GLB.clips && S.GLB.clips[G.aim[0]]) {
    const c = G.aim[0], d = FT.t - FT.shotT; if (G.aimFire && d >= 0 && d < clipLen(c)) return { c, t: d };
    return { c, t: G.aim[1] < 0 ? Math.max(0, clipLen(c) - 1) : G.aim[1] };
  }
  if ((G.pose || G.upPose) && S.GLB.clips) {
    const c = 'hold_' + S.charId; if (!S.GLB.clips[c]) S.GLB.clips[c] = makePoseClip(S.GLB, c, (G.pose || G.upPose).bones);
    return { c, t: 0 };
  }
  if (G.scope && S.GLB.clips && S.GLB.clips.scope_rapid) {
    const air = FT.grounded ? '' : 'air_', fire = 'scope_' + air + 'fire', hold = 'scope_' + air + 'rapid', d = FT.t - FT.shotT;
    if (d >= 0 && d < clipLen(fire)) return { c: fire, t: d };
    return { c: hold, t: 0 };
  }
  if (G.hold) return { c: 'idle', t: FT.t % Math.max(1, clipLen('idle')) };
  if ((S.charId === 'fox' || S.charId === 'falco') && S.MOVES.nspecialLoop) {
    const c = S.MOVES.nspecialLoop.clip, rest = S.charId === 'fox' ? 3 : 0;
    return { c, t: FT.t - FT.shotT < 12 ? (rest + FT.t - FT.shotT) % Math.max(1, clipLen(c)) : rest };
  }
  if (S.charId === 'pluto' && S.MOVES.nspecialAir) return { c: S.MOVES.nspecialAir.clip, t: BOW_REST };
  if (S.charId === 'samus' && S.MOVES.nspecialShoot) {
    const ch = S.MOVES.nspecialCharge && S.MOVES.nspecialCharge.clip, G = GUNS.samus;
    if (ch && G && FT.cnH > G.tap) return { c: ch, t: (FT.cnH - G.tap) % Math.max(1, clipLen(ch)) };
    return { c: S.MOVES.nspecialShoot.clip, t: 0 };
  }
  const m = (S.charId === 'luigi' || S.charId === 'mario') && S.MOVES.nspecial ? S.MOVES.nspecial : S.MOVES.jab1;
  const c = m && m.clip, f = m ? (m.shots && m.shots[0]) || (m.hb && m.hb[0] && m.hb[0].f[0]) || 4 : 0;
  const kick = FT.t - FT.shotT < 6 ? 2 - (FT.t - FT.shotT) / 3 : 0;
  return { c, t: Math.max(0, f - 1 - kick) };
}
const _o = new THREE.Vector3(), _dir = new THREE.Vector3(), _end = new THREE.Vector3(), scanRay = new THREE.Raycaster();
const handOf = G => G.hand === 'both' ? (FT.t & 1 ? 'fistL' : 'fistR') : G.hand || 'fistR';
const _he = new THREE.Euler();
function holdPoint(G, p, out, local) {
  const H = G.hold, gs = H.scale || (CHARS[S.charId].height || 1.72) / 1.8, pitch = Math.max(-0.6, Math.min(0.6, (IN.ap || 0) * H.pitch)) + gunKick;
  _he.set(-pitch, 0, 0);
  out.set(H.at[0] + p[0], H.at[1] + p[1], H.at[2] + p[2]).multiplyScalar(gs).applyEuler(_he);
  fRoot.updateMatrixWorld(); out.applyQuaternion(fRoot.getWorldQuaternion(_hq)).add(S.GLB.bones.torso.getWorldPosition(_hp2));
  if (local) fRoot.worldToLocal(out);
  return pitch;
}
const _sq1 = new THREE.Quaternion(), _sq2 = new THREE.Quaternion();
function bindOf(GL, bone) {
  const C = GL._bind || (GL._bind = new Map());
  if (C.has(bone)) return C.get(bone);
  const rq = new Map((GL.an || []).map(a => [a.b, a.rq])), q = new THREE.Quaternion();
  for (let b = bone; b && b !== GL.model; b = b.parent) q.premultiply(rq.get(b) || b.quaternion);
  C.set(bone, q); return q;
}
const _hq = new THREE.Quaternion(), UPPER = new Set(['spine', 'head', 'armL', 'armR', 'elbowL', 'elbowR']);
const upperOf = GL => GL._upper || (GL._upper = (GL.an || []).filter(a => { for (let b = a.b; b; b = b.parent) if (b === GL.bones.torso) return true; return false; }));
const _hp = new THREE.Vector3(), _hp2 = new THREE.Vector3(), _pole = new THREE.Vector3();
let gunKick = 0;
function heldKick(G) {
  const d = FT.t - FT.shotT, k = d >= 0 && d < 8 ? (G.kick ?? 0.15) * (1 - d / 8) : 0;
  const r = FT.reloadT > 0 ? 0.5 * Math.sin(Math.PI * (1 - FT.reloadT / G.reload)) : 0;
  return k - r;
}
function heldReset(GL) {
  if (GL._heldReset || !GL.an) return; GL._heldReset = true;
  const bs = new Set([GL.bones.torso, GL.bones.head, ...[...UPPER].map(k => GL.bones[k]), ...GL.arms.flatMap(a => [a.h, a.k, a.a])]);
  for (const b of bs) if (b && !GL.an.some(a => a.b === b)) GL.an.push({ b, rq: b.quaternion.clone(), rp: b.position.clone(), rs: b.scale.clone(), q: [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()], p: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], s: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] });
  GL._upper = null; GL.legSet = null;
}
export function arenaHoldGun() {
  ridePose();
  if (floatPose()) return;
  const G = GUNS[S.charId]; gunKick = G && G.hold ? heldKick(G) : 0;
  if (G && G.sword) { swordStance(); return; }
  if (G && G.shield) { if (FT.wpn === 1 && !FT.dying && S.GLB.ready) { if (S.GLB.arms) heldReset(S.GLB); guardPose(); } return; }
  if (!G || !G.hold || FT.wpn !== 1 || !(LOCO.has(FT.state) || rideArmed()) || FT.dying || !S.GLB.ready || !S.GLB.arms) return;
  const MH = HOLDS[S.charId], GL = S.GLB;
  heldReset(GL);
  if (fireClipT(G) >= 0) {
    if (G.fireEnd && MH) {
      const d = FT.t - FT.shotT, e = Math.max(0, Math.min(1, (d - G.fireEnd) / FIRE_OUT)), w = d < 2 ? 1 - (d + 1) / 3 : e * e * (3 - 2 * e);
      if (w > 0) {
        const bs = [...new Set([GL.bones.torso, ...upperOf(GL).map(a => a.b), ...heldBones(GL, MH).map(h => h[0])])], was = bs.map(b => [b.quaternion.clone(), b.position.clone()]);
        posedHold(G, MH);
        bs.forEach((b, i) => { b.quaternion.copy(was[i][0].slerp(b.quaternion, w)); b.position.copy(was[i][1].lerp(b.position, w)); });
        GL.model.updateMatrixWorld(true);
      }
    }
    return;
  }
  if (G.hold.posed) { if (MH) posedHold(G, MH); return; }
  if (G.hold.stance) {
    for (const a of upperOf(S.GLB)) { a.b.quaternion.copy(a.rq); a.b.position.copy(a.rp); }
    const aim = Math.max(-0.6, Math.min(0.6, IN.ap || 0)) + gunKick;
    applyGlbPose(pose({ ...G.hold.stance, lean: (G.hold.stance.lean || 0) - aim * 0.6, hL: 1 }), UPPER);
    const T = S.GLB.bones.torso, P = T.parent;
    S.GLB.model.updateMatrixWorld(true);
    fRoot.getWorldQuaternion(_sq1).multiply(bindOf(S.GLB, P)); P.getWorldQuaternion(_sq2).invert();
    T.quaternion.premultiply(_sq2.multiply(_sq1));
  }
  S.GLB.model.updateMatrixWorld(true);
  const [aL, aR] = S.GLB.arms, c = Math.cos(FT.yaw), s = Math.sin(FT.yaw);
  holdPoint(G, G.hold.grip, _hp); armIK(aR, _hp, _pole.set(-c * 0.8 + s * -0.2, -1, s * 0.8 + c * -0.2));
  holdPoint(G, G.hold.front, _hp); armIK(aL, _hp, _pole.set(c * 0.8 + s * -0.2, -1, -s * 0.8 + c * -0.2));
  if (MH) for (const [b, q, p] of heldBones(GL, MH)) { b.quaternion.fromArray(q); if (p) b.position.fromArray(p); }
  steadyHead(Math.max(-0.6, Math.min(0.6, IN.ap || 0)));
}
function heldBones(GL, MH) {
  if (GL._mh) return GL._mh;
  GL._mh = [];
  for (const n in MH.upper) { const b = GL.model.getObjectByName(n); if (b) GL._mh.push([b, MH.upper[n], MH.pos && MH.pos[n]]); }
  if (GL.an) { let n = 0; for (const [b] of GL._mh) if (!GL.an.some(a => a.b === b)) { n++; GL.an.push({ b, rq: b.quaternion.clone(), rp: b.position.clone(), rs: b.scale.clone(), q: [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()], p: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], s: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] }); }
    if (n) { GL._upper = null; GL.legSet = null; GL._anSet = null; } }
  return GL._mh;
}
const mhsOf = GL => GL.mhs || (GL.mhs = { p: 0, m: new THREE.Matrix4() });
const _mq = new THREE.Quaternion(), _me = new THREE.Euler(), _mv = new THREE.Vector3(), _mm = new THREE.Matrix4();
const _fq = new THREE.Quaternion(), _fq2 = new THREE.Quaternion();
function posedHold(G, MH) {
  const GL = S.GLB, T = GL.bones.torso, P = T.parent, MHS = mhsOf(GL);
  if (MH.follow) {
    GL.model.updateMatrixWorld(true); GL.model.getWorldQuaternion(_fq).invert().multiply(T.getWorldQuaternion(_fq2));
    MHS.ref = MHS.ref ? MHS.ref.slerp(_fq, 0.04) : _fq.clone();
    _fq.multiply(_fq2.copy(MHS.ref).invert());
  }
  for (const a of upperOf(GL)) { a.b.quaternion.copy(a.rq); a.b.position.copy(a.rp); }
  for (const [b, q, p] of heldBones(GL, MH)) { b.quaternion.fromArray(q); if (p) b.position.fromArray(p); }
  MHS.p = Math.max(-0.6, Math.min(0.6, (IN.ap || 0) * G.hold.pitch)) + gunKick;
  fRoot.updateMatrixWorld(); GL.model.updateMatrixWorld(true);
  fRoot.getWorldQuaternion(_sq1);
  _sq2.copy(_sq1).multiply(_mq.setFromEuler(_me.set(-MHS.p, 0, 0))).multiply(_sq1.invert());
  _sq2.multiply(GL.model.getWorldQuaternion(_sq1));
  if (MH.follow) _fq2.copy(_sq2).multiply(_mq.fromArray(MH.chest));
  _sq2.multiply(MH.follow ? _mq.fromArray(MH.chest).premultiply(_fq) : _mq.fromArray(MH.chest));
  P.getWorldQuaternion(_mq).invert(); T.quaternion.copy(_mq.multiply(_sq2));
  if (MH.follow) {
    _mq.copy(_sq2).invert().multiply(_fq2);
    const F = MH.follow, sh = F.shoulders || 0, arms = sh && (GL._fArms || (GL._fArms = (F.arms || []).map(n => GL.model.getObjectByName(n)).filter(Boolean)));
    for (const c of T.children) if (c.isBone) c.quaternion.premultiply(_mq);
    if (arms && arms.length) {
      T.updateMatrixWorld(true);
      const keep = arms.map(a => a.getWorldQuaternion(new THREE.Quaternion()));
      _fq.identity().slerp(_mq, 1 - sh);
      for (const c of T.children) if (c.isBone && c.name !== F.neck) c.quaternion.premultiply(_mq.clone().invert()).premultiply(_fq);
      T.updateMatrixWorld(true);
      arms.forEach((a, i) => { a.parent.getWorldQuaternion(_fq2).invert(); a.quaternion.copy(_fq2.multiply(keep[i])); });
    }
  }
  T.updateMatrixWorld(true);
  const H = GL.hand || (GL.hand = GL.model.getObjectByName(MH.hand));
  MHS.m.copy(fRoot.matrixWorld).invert().multiply(_mm.multiplyMatrices(H.matrixWorld, _mm.fromArray(MH.gun)));
}
const _hdq = new THREE.Quaternion();
function steadyHead(pitch) {
  const H = S.GLB.bones.head; if (!H) return;
  fRoot.getWorldQuaternion(_hdq).multiply(_mq.setFromEuler(_me.set(-pitch * 0.5, 0, 0))).multiply(bindOf(S.GLB, H));
  H.parent.updateMatrixWorld(true); H.parent.getWorldQuaternion(_mq).invert(); H.quaternion.copy(_mq.multiply(_hdq));
}
function aimFrom(hand, shot) {
  const G = GUNS[S.charId], U = fRoot.userData;
  if (U.muzzleOn && U.muzzleOff) _o.copy(FT.pos).add(U.muzzleOff);
  else if (G && G.hold && G.hold.posed && HOLDS[S.charId]) _o.fromArray(G.hold.muzzle).applyQuaternion(fRoot.getWorldQuaternion(_mq).multiply(_hdq.setFromEuler(_me.set(-mhsOf(S.GLB).p, 0, 0)))).add(_mv.setFromMatrixPosition(mhsOf(S.GLB).m).applyMatrix4(fRoot.matrixWorld));
  else if (G && G.hold) holdPoint(G, G.hold.muzzle, _o);
  else if (G && G.fromJoint && S.GLB.model && S.GLB.model.getObjectByName(G.fromJoint)) S.GLB.model.getObjectByName(G.fromJoint).getWorldPosition(_o);
  else jointWorld(hand, _o);
  if (IN.tp && (IN.tp[0] || IN.tp[2])) _dir.set(IN.tp[0] - _o.x, IN.tp[1] - _o.y, IN.tp[2] - _o.z).normalize();
  else _dir.set(Math.cos(IN.ap || 0) * Math.sin(FT.yaw), Math.sin(IN.ap || 0), Math.cos(IN.ap || 0) * Math.cos(FT.yaw));
  aimAssist(_o, _dir);
  if (shot && G) bloomShot(G, _dir);
}
const BLOOM_HOLD = 4, BLOOM_REC = 18, _bu = new THREE.Vector3(), _bv = new THREE.Vector3();
export const bloomMax = G => G.bloomMax ?? (G.pellets > 1 || !G.kind ? 0 : G.spread || 0.03);
const bloomUp = G => G.bloomUp ?? 0.35;
function bloomTick() {
  if (FT.bloom > 0 && FT.t - (FT.bloomT ?? -99) > BLOOM_HOLD) FT.bloom = Math.max(0, FT.bloom - 1 / BLOOM_REC);
}
function bloomShot(G, d) {
  const cone = bloomMax(G) * (FT.bloom || 0);
  if (cone > 0) {
    _bu.set(-d.z, 0, d.x); if (_bu.lengthSq() < 1e-6) _bu.set(1, 0, 0); _bu.normalize(); _bv.crossVectors(d, _bu);
    const r = Math.tan(cone) * Math.sqrt(srnd()), a = srnd() * Math.PI * 2;
    d.addScaledVector(_bu, Math.cos(a) * r).addScaledVector(_bv, Math.sin(a) * r).normalize();
  }
  FT.bloom = Math.min(1, (FT.bloom || 0) + bloomUp(G)); FT.bloomT = FT.t;
}
const _t = new THREE.Vector3();
function aimAssist(o, d) {
  let best = null, bs = 1;
  for (const T of targets()) {
    const h = (CHARS[T.charId] || {}).height || 1.72;
    const hz = Math.hypot(T.pos.x - o.x, T.pos.z - o.z), ay = o.y + d.y / (Math.hypot(d.x, d.z) || 1e-3) * hz;
    _t.set(T.pos.x - o.x, Math.max(T.pos.y + h * 0.15, Math.min(T.pos.y + h * 0.95, ay)) - o.y, T.pos.z - o.z);
    const dist = _t.length(); if (dist < 0.5 || dist > 60) continue;
    const ang = Math.acos(Math.max(-1, Math.min(1, _t.dot(d) / dist))), cone = Math.min(0.05, 0.012 + 0.2 / dist), s = ang / cone;
    if (s < bs) { bs = s; best = _t.clone().divideScalar(dist); }
  }
  if (best) d.lerp(best, 0.75).normalize();
}
export function rayHits(T, o, d, max, pr = 0) {
  const h = ((CHARS[T.charId] || {}).height || 1.72), r = 0.75 + pr;
  const wx = o.x - T.pos.x, wz = o.z - T.pos.z, dh = d.x * d.x + d.z * d.z;
  if (dh < 1e-6) return Infinity;
  const t = -(wx * d.x + wz * d.z) / dh, cx = wx + d.x * t, cz = wz + d.z * t, q = cx * cx + cz * cz;
  if (q > r * r || t < 0) return Infinity;
  const te = Math.max(0, t - Math.sqrt(r * r - q) / Math.sqrt(dh)), y = o.y + d.y * te;
  return te < max && y > T.pos.y + 0.15 - pr && y < T.pos.y + h + pr ? te : Infinity;
}
function fireScan(G) {
  aimFrom(handOf(G), true);
  mapColliders(); npcAlarm(_o, 25);
  const per = new Map(), ts = targets(), rx = -_dir.z, rz = _dir.x;
  for (let i = 0; i < G.pellets; i++) {
    const sp = G.pellets > 1 ? G.spread : 0, sx = (srnd() - 0.5) * 2 * sp, sy = (srnd() - 0.5) * 2 * sp;
    const d = _end.set(_dir.x + rx * sx, _dir.y + sy, _dir.z + rz * sx).normalize().clone();
    const R = PR.extra.length ? Math.max(G.range, EXTRA_RANGE) : G.range;
    scanRay.set(_o, d); scanRay.far = R;
    const w = scanRay.intersectObjects(colliders, false)[0], wd = w ? w.distance : R;
    let best = Math.min(wd, G.range), hitT = null;
    const lim = best;
    for (const T of ts) { const t = rayHits(T, _o, d, best, G.pr || 0); if (t < best) { best = t; hitT = T; } }
    { const t = npcRay(_o, d, best, true, G.dmg * 2); if (t < best) { best = t; hitT = null; } }
    if (!hitT && best >= lim && wd > lim) { const x = extraRay(_o, d, lim, wd); if (x) { best = x.t; primidHit(x.P, G.dmg, d, ACTIVE ? ACTIVE.slot : -1, 'gun', _o.y + d.y * best); } }
    if (hitT) {
      const k = best <= G.near ? 1 : Math.max(0.4, 1 - 0.6 * (best - G.near) / Math.max(1, G.range - G.near));
      const e = per.get(hitT) || { dmg: 0, at: _o.clone().addScaledVector(d, best), d, hs: false };
      const z = hitZone(hitT, _o, d); e.dmg += G.dmg * k * z.k; e.hs = e.hs || z.hs; per.set(hitT, e);
    }
    tracer(_o, _end.copy(_o).addScaledVector(d, best), G.tracer);
    if (i === 0 && LOCAL && LOCAL !== ACTIVE && hitT !== LOCAL && !isQuiet()) {
      const cx = LOCAL.pos.x - _o.x, cy = LOCAL.pos.y + 1 - _o.y, cz = LOCAL.pos.z - _o.z, t = Math.max(0, Math.min(best, cx * d.x + cy * d.y + cz * d.z));
      if (Math.hypot(cx - d.x * t, cy - d.y * t, cz - d.z * t) < 2.5) sfxAt('aWhiz', _t.set(_o.x + d.x * t, _o.y + d.y * t, _o.z + d.z * t), 0.55);
    }
  }
  for (const [T, e] of per) {
    const l = Math.hypot(e.d.x, e.d.z) || 1;
    if (T.ft) gunHit(T, Math.round(e.dmg * 10) / 10, e.d, null, null, e.hs);
    else gearHit(T, { pos: e.at }, { dmg: Math.round(e.dmg * 10) / 10, ...G.hit, el: G.el || 'normal', dir: [e.d.x / l, e.d.z / l], g: 96 });
  }
  if (G.snd) sfxAt(G.snd, _o, G.vol || 0.6, G.rate || 1);
}
const cannonSfx = (vol, rate) => { const t = CH_SND(); if (t.dir && !isQuiet()) sfx([t.dir + '/260021'], vol, rate); };
function fireFlame(G) {
  aimFrom(G.from || (FT.burstN & 1 ? 'fistL' : 'fistR'), true);
  fireShot(_o, _dir, G.speed, G.life, G.dmg, G.shot || 1);
  if (G.snd) sfxAt(G.snd, _o, 0.4);
}
const TRACERS = [];
let trK = '', trN = 0;
export function tracer(a, b, color) {
  if (fxIsOn()) {
    const k = ACTIVE.slot + ':' + FT.t + ':tr'; trN = k === trK ? trN + 1 : 0; trK = k;
    const r = v => [v.x, v.y, v.z].map(x => Math.round(x * 100) / 100);
    fxNote(k + trN, { ty: 't', s: ACTIVE.slot, a: r(a), b: r(b), c: color });
  }
  if (isQuiet()) return;
  let t = TRACERS.find(t => t.life <= 0);
  if (!t) {
    if (TRACERS.length >= 24) return;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(6), 3));
    t = { m: new THREE.Line(g, new THREE.LineBasicMaterial({ transparent: true, depthWrite: false })), life: 0 }; scene.add(t.m); TRACERS.push(t);
  }
  const p = t.m.geometry.attributes.position; p.setXYZ(0, a.x, a.y, a.z); p.setXYZ(1, b.x, b.y, b.z); p.needsUpdate = true; t.m.geometry.computeBoundingSphere();
  t.m.material.color.setHex(color || 0xffffff); t.life = 1; t.m.visible = true;
}
const gm = c => new THREE.MeshLambertMaterial({ color: c });
const MAT = { steel: gm(0x8a919e), dark: gm(0x40444d), wood: gm(0x7a4a22), brass: gm(0xc9a04a), blue: gm(0x2f5fc8), cloth: gm(0xd9d4c4), purple: gm(0x3b3358), red: gm(0xc8202a),
  yellow: gm(0xf4cf2a), brown: gm(0x6b3e1c), pink: gm(0xf2a6c8), white: gm(0xf4f2ee), glowY: new THREE.MeshBasicMaterial({ color: 0xfff27a }), glowW: new THREE.MeshBasicMaterial({ color: 0xcfe9ff }) };
function part(g, geo, mat, x, y, z, rx) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (rx) m.rotation.x = rx; m.castShadow = true; g.add(m); return m; }
const barrel = (len, r) => { const g = new THREE.CylinderGeometry(r, r, len, 10); g.rotateX(Math.PI / 2); return g; };
const FIT = { falcon: {} };
function fitGun(o, len, fit = {}) {
  const flip = fit.flip;
  const pivot = new THREE.Group(); pivot.add(o); o.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(o), s = b.getSize(new THREE.Vector3());
  if (s.x >= s.y && s.x >= s.z) pivot.rotation.y = Math.PI / 2; else if (s.y >= s.z) pivot.rotation.x = Math.PI / 2;
  const rollG = new THREE.Group(); rollG.add(pivot); rollG.rotation.set(0, flip ? Math.PI : 0, fit.roll ? Math.PI : 0);
  const outer = new THREE.Group(); outer.add(rollG); outer.updateMatrixWorld(true);
  const b2 = new THREE.Box3().setFromObject(outer), s2 = b2.getSize(new THREE.Vector3()), k = len / Math.max(1e-6, s2.z);
  pivot.scale.setScalar(k);
  rollG.position.set(-(b2.min.x + b2.max.x) / 2 * k, -(b2.min.y + b2.max.y) / 2 * k, -(b2.min.z + s2.z * (fit.grip ?? 0.33)) * k);
  return outer;
}
function gunModel(id) {
  const g = new THREE.Group(), G = GUNS[id] || {};
  if (G.model) {
    loadGlb(G.model, gg => {
      const o = G.hold && G.hold.posed && HOLDS[id] ? gg.scene : fitGun(gg.scene, id === 'falcon' ? 0.95 : 0.8, FIT[id]);
      o.traverse(m => { m.userData.glb = true; if (m.isMesh) m.castShadow = true; }); g.add(o);
    }, () => console.info(G.model + ' not loaded'));
    return g;
  }
  if (id === 'fox') {
    part(g, barrel(0.22, 0.022), MAT.steel, 0, 0.04, 0.14); part(g, new THREE.BoxGeometry(0.05, 0.07, 0.14), MAT.dark, 0, 0.03, 0.02);
    part(g, new THREE.BoxGeometry(0.035, 0.08, 0.04), MAT.dark, 0, -0.03, -0.02, -0.3); part(g, barrel(0.05, 0.026), new THREE.MeshBasicMaterial({ color: 0x9ff0ff }), 0, 0.04, 0.26);
  } else if (id === 'falcon') {
    part(g, barrel(0.75, 0.032), MAT.steel, 0, 0.06, 0.38); part(g, barrel(0.6, 0.026), MAT.steel, 0, 0.01, 0.34);
    part(g, new THREE.BoxGeometry(0.07, 0.09, 0.22), MAT.dark, 0, 0.03, 0.05);
    part(g, new THREE.BoxGeometry(0.06, 0.06, 0.18), MAT.wood, 0, 0.0, 0.33);
    part(g, new THREE.BoxGeometry(0.06, 0.12, 0.34), MAT.wood, 0, -0.03, -0.2, 0.15);
  } else if (id === 'dk') {
    part(g, barrel(1.1, 0.045), MAT.steel, -0.05, 0.08, 0.6); part(g, barrel(1.1, 0.045), MAT.steel, 0.05, 0.08, 0.6);
    part(g, new THREE.BoxGeometry(0.2, 0.12, 0.7), MAT.wood, 0, 0.02, 0.28);
    part(g, new THREE.BoxGeometry(0.16, 0.24, 0.6), MAT.wood, 0, -0.06, -0.3, 0.18);
    part(g, new THREE.BoxGeometry(0.21, 0.05, 0.1), MAT.brass, 0, 0.1, 0.0);
  } else if (id === 'falco') {
    part(g, new THREE.BoxGeometry(0.045, 0.06, 0.27), MAT.blue, 0, 0.065, 0.1);
    part(g, new THREE.BoxGeometry(0.04, 0.03, 0.25), MAT.dark, 0, 0.025, 0.1);
    part(g, new THREE.BoxGeometry(0.05, 0.065, 0.05), MAT.dark, 0, 0.07, 0.25);
    for (const z of [0.24, 0.26]) part(g, new THREE.BoxGeometry(0.052, 0.012, 0.008), MAT.brass, 0, 0.09, z);
    part(g, new THREE.BoxGeometry(0.046, 0.008, 0.2), MAT.brass, 0, 0.098, 0.1);
    part(g, new THREE.BoxGeometry(0.04, 0.11, 0.05), MAT.dark, 0, -0.035, -0.01, -0.25);
    part(g, new THREE.BoxGeometry(0.008, 0.03, 0.05), MAT.red, 0.022, -0.03, -0.01, -0.25);
  } else if (id === 'sheik') {
    part(g, new THREE.BoxGeometry(0.04, 0.05, 0.22), MAT.purple, 0, 0.05, 0.08);
    for (const z of [0.0, 0.05, 0.1]) part(g, new THREE.BoxGeometry(0.046, 0.056, 0.018), MAT.cloth, 0, 0.05, z);
    const nd = new THREE.ConeGeometry(0.009, 0.2, 6); nd.rotateX(Math.PI / 2);
    part(g, nd, MAT.steel, 0, 0.055, 0.29);
    part(g, new THREE.BoxGeometry(0.03, 0.09, 0.035), MAT.purple, 0, -0.02, -0.03, -0.2);
    for (let i = 0; i < 4; i++) part(g, new THREE.CylinderGeometry(0.004, 0.001, 0.1, 4), MAT.glowW, -0.009 + i * 0.006, -0.02, 0.09);
    part(g, new THREE.CylinderGeometry(0.012, 0.012, 0.004, 10), MAT.red, 0.022, 0.06, 0.12, 0).rotation.z = Math.PI / 2;
  } else if (id === 'pikachu') {
    part(g, new THREE.BoxGeometry(0.045, 0.055, 0.22), MAT.yellow, 0, 0.05, 0.08);
    for (const z of [0.04, 0.12]) part(g, new THREE.BoxGeometry(0.048, 0.058, 0.015), MAT.brown, 0, 0.05, z);
    for (const x of [-0.025, 0.025]) part(g, new THREE.CylinderGeometry(0.016, 0.016, 0.004, 12), MAT.red, x, 0.05, 0.17).rotation.z = Math.PI / 2;
    part(g, barrel(0.08, 0.012), MAT.dark, 0, 0.055, 0.22); part(g, barrel(0.02, 0.016), MAT.glowY, 0, 0.055, 0.27);
    part(g, new THREE.BoxGeometry(0.034, 0.085, 0.035), MAT.yellow, 0, -0.02, -0.0, -0.2);
    part(g, new THREE.BoxGeometry(0.03, 0.08, 0.03), MAT.brown, 0, -0.02, 0.13);
    part(g, new THREE.BoxGeometry(0.02, 0.025, 0.09), MAT.yellow, 0, 0.06, -0.07).rotation.x = 0.5;
    part(g, new THREE.BoxGeometry(0.02, 0.025, 0.08), MAT.yellow, 0, 0.06, -0.13).rotation.x = -0.6;
    part(g, new THREE.BoxGeometry(0.02, 0.05, 0.07), MAT.yellow, 0, 0.06, -0.19).rotation.x = 0.5;
  } else if (id === 'jigglypuff') {
    for (const x of [-0.018, 0.018]) part(g, barrel(0.36, 0.018), MAT.steel, x, 0.05, 0.22);
    part(g, new THREE.BoxGeometry(0.075, 0.04, 0.16), MAT.wood, 0, 0.025, 0.14);
    part(g, new THREE.BoxGeometry(0.06, 0.06, 0.08), MAT.dark, 0, 0.04, 0.0);
    const st = part(g, new THREE.SphereGeometry(0.06, 12, 10), MAT.pink, 0, 0.0, -0.1); st.scale.set(0.8, 1, 1.4);
    part(g, new THREE.TorusGeometry(0.02, 0.006, 6, 12, Math.PI * 1.5), MAT.pink, 0, 0.065, -0.08);
    part(g, new THREE.SphereGeometry(0.012, 8, 6), MAT.white, 0.035, 0.03, 0.03);
  }
  g.traverse(o => { o.userData.glb = true; });
  return g;
}
function heldParts(GL, joints) {
  if (GL.held) return GL.held;
  GL.held = [];
  GL.model.traverse(o => {
    if (!o.isSkinnedMesh) return;
    const si = o.geometry.attributes.skinIndex.array, sw = o.geometry.attributes.skinWeight.array; let n = 0, m = 0;
    for (let i = 0; i < sw.length; i++) if (sw[i] > 0.5) { n++; if (joints.includes(o.skeleton.bones[si[i]].name)) m++; }
    if (n && m > n / 2) GL.held.push(o);
  });
  return GL.held;
}
export function hideWeapon() {
  const U = fRoot.userData, G = GUNS[S.charId] || {};
  renderShield(false); if (G.cannon && CHARS.samus.chargeBall) { CHARS.samus.chargeBall(false); CHARS.samus.cannonHum(false); }
  for (const k in U.guns || {}) U.guns[k].visible = false;
  if (S.GLB.heldGun) S.GLB.heldGun.visible = false;
  if (G.hold && G.hold.hide && S.GLB.ready) for (const m of heldParts(S.GLB, G.hold.hide)) m.visible = true;
}
const _swq = new THREE.Quaternion(), SW_MOVE = new Set(['walk', 'run', 'dash', 'turn', 'skid']);
function swordStance() {
  const GL = S.GLB, P = CHARS[S.charId].swordPose; if (!P || !GL.ready || !GL.model) return;
  const out = FT.wpn === 1 && (LOCO.has(FT.state) || rideArmed()) && !FT.dying, mv = SW_MOVE.has(FT.state);
  const W = GL.swW || (GL.swW = {}), B = GL.swB || (GL.swB = {});
  let any = false;
  for (const k in P) {
    const on = out && (k === 'run') === mv;
    W[k] = out ? Math.max(0, Math.min(1, (W[k] || 0) + (on ? 1 : -1) / 6)) : 0; if (!W[k]) continue;
    for (const [b, q] of B[k] || (B[k] = Object.keys(P[k]).map(n => [GL.model.getObjectByName(n), P[k][n]]))) if (b) b.quaternion.slerp(_swq.fromArray(q), W[k] * (q[4] ?? 1));
    any = true;
  }
  if (any) GL.model.updateMatrixWorld(true);
}
function placeWeapon() {
  renderCarrier(); renderPick(jointWorld); renderRider();
  const U = fRoot.userData, G = GUNS[S.charId] || {}, out = FT.wpn === 1 && (LOCO.has(FT.state) || rideArmed()) && !FT.dying && S.GLB.ready;
  U.guns = U.guns || {};
  for (const k in U.guns) U.guns[k].visible = false;
  if (S.GLB.heldGun) S.GLB.heldGun.visible = false;
  if (G.hold && G.hold.hide && S.GLB.ready) for (const m of heldParts(S.GLB, G.hold.hide)) m.visible = !out;
  renderShield(!!G.shield && FT.wpn === 1 && !FT.dying && S.GLB.ready);
  if (G.cannon && CHARS.samus.chargeBall) { const ch = out && FT.cnH > G.tap, k = ch ? Math.min(1, (FT.cnH - G.tap) / G.full) : 0; if (ch) aimFrom(G.from); CHARS.samus.chargeBall(ch, k, ch ? _o : null, ch); CHARS.samus.cannonHum(ch, k); }
  if (!out || !G.kind) return;
  if (G.kind === 'burst') {
    return;
  }
  if (G.bone) {
    const M = S.GLB;
    if (!M.heldGun) {
      M.heldGun = new THREE.Group(); M.heldGun.visible = false;
      const hb = M.model.getObjectByName(G.bone); if (hb) hb.add(M.heldGun);
      const cid = S.charId;
      if (G.make || G.xf) {
        const PH = G.hold && G.hold.posed && HOLDS[cid] && HOLDS[cid].hand === G.bone && HOLDS[cid].gun;
        const put = o => {
          const X = G.xf || {}, ws = hb ? hb.getWorldScale(new THREE.Vector3()).x : 1;
          o.quaternion.fromArray(X.q || [0, 0, 0, 1]); o.position.fromArray(X.p || [0, 0, 0]).multiplyScalar(1 / ws); o.scale.setScalar((X.s || 1) / ws);
          if (PH && G.make) { const w = new THREE.Group(); new THREE.Matrix4().fromArray(PH).decompose(w.position, w.quaternion, w.scale); if (G.grow) w.position.setLength(w.position.length() + G.grow / ws); w.add(o); o = w; }
          else if (PH) new THREE.Matrix4().fromArray(PH).decompose(o.position, o.quaternion, o.scale);
          o.traverse(m => { m.userData.glb = true; if (m.isMesh) { m.castShadow = true; m.frustumCulled = false; } }); M.heldGun.add(o);
        };
        if (G.make) put(G.make()); else loadGlb(G.model, gg => put(gg.scene), () => console.info(G.model + ' not loaded'));
      } else loadGlb(G.model, gg => {
        const PH = (G.posedGun || G.hold && G.hold.posed) && HOLDS[cid] && HOLDS[cid].hand === G.bone && HOLDS[cid].gun;
        if (PH) new THREE.Matrix4().fromArray(PH).decompose(gg.scene.position, gg.scene.quaternion, gg.scene.scale);
        else {
          const r = gg.scene.getObjectByName('joint_00'); if (r) { r.position.set(0, 0, 0); r.scale.setScalar(G.boneScl || 1); }
          const a = G.attach && gg.scene.getObjectByName(G.attach);
          if (a) { gg.scene.updateMatrixWorld(true); const m = a.matrixWorld.clone(), sc = new THREE.Vector3().setFromMatrixScale(m); m.scale(sc.set(1 / sc.x, 1 / sc.y, 1 / sc.z)); m.invert().decompose(gg.scene.position, gg.scene.quaternion, gg.scene.scale); }
        }
        gg.scene.traverse(o => { o.userData.glb = true; if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } }); M.heldGun.add(gg.scene);
      }, () => console.info(G.model + ' not loaded'));
    }
    M.heldGun.visible = !(G.hideOut && FT.ammo <= 0 && !(FT.lzT > 0));
    return;
  }
  if (G.pose) {
    const M = S.GLB;
    if (!M.heldGun) {
      M.heldGun = new THREE.Group(); M.heldGun.matrixAutoUpdate = false; M.heldGun.matrix.fromArray(G.pose.gun); M.heldGun.visible = false;
      const hb = M.model.getObjectByName(G.pose.hand); if (hb) hb.add(M.heldGun);
      loadGlb(G.model, gg => {
        let mesh = null; gg.scene.traverse(o => { if (!mesh && o.isMesh) mesh = o; });
        const node = mesh && (mesh.parent && mesh.parent !== gg.scene ? mesh.parent : mesh); if (!node) return;
        node.position.set(0, 0, 0); node.quaternion.identity(); node.scale.set(1, 1, 1);
        node.traverse(o => { o.userData.glb = true; if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } }); M.heldGun.add(node);
      }, () => console.info(G.model + ' not loaded'));
    }
    M.heldGun.visible = true;
    return;
  }
  let gun = U.guns[S.charId];
  if (!gun) { gun = U.guns[S.charId] = gunModel(S.charId); fRoot.add(gun); }
  const h = CHARS[S.charId].height || 1.72; gun.scale.setScalar(G.hold && G.hold.scale || (S.charId === 'dk' ? 1.25 : h / 1.8));
  if (G.hold && G.hold.posed && HOLDS[S.charId]) {
    mhsOf(S.GLB).m.decompose(gun.position, gun.quaternion, gun.scale);
    gun.visible = true; return;
  }
  if (G.hold) { const p = holdPoint(G, [0, 0, 0], _end, true); gun.position.copy(_end); gun.rotation.set(-p, 0, 0, 'YXZ'); gun.visible = true; return; }
  jointWorld(G.hand, _end); fRoot.updateMatrixWorld(); fRoot.worldToLocal(_end); gun.position.copy(_end);
  gun.rotation.set(-(IN.ap || 0), 0, 0, 'YXZ'); gun.visible = true;
}
export function arenaRenderWeapon() { placeWeapon(); recordMuzzle(); }
const _mb = new THREE.Box3(), _mbm = new THREE.Box3(), _mmi = new THREE.Matrix4(), _mml = new THREE.Matrix4(), _mzd = new THREE.Vector3(), _mzc = new THREE.Vector3(), _mzh = new THREE.Vector3(), _mzq = new THREE.Quaternion();
function gunBox(g) {
  let n = 0; g.traverse(o => { if (o.isMesh) n++; });
  if (g.userData.boxN === n) return n ? g.userData.box : null;
  g.updateMatrixWorld(true); _mmi.copy(g.matrixWorld).invert(); _mb.makeEmpty();
  g.traverse(o => { if (!o.isMesh || !o.geometry) return; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); _mbm.copy(o.geometry.boundingBox).applyMatrix4(_mml.multiplyMatrices(_mmi, o.matrixWorld)); _mb.union(_mbm); });
  g.userData.boxN = n; g.userData.box = n ? _mb.clone() : null; return g.userData.box;
}
function recordMuzzle() {
  const U = fRoot.userData, G = GUNS[S.charId] || {};
  const gun = S.GLB.heldGun && S.GLB.heldGun.visible ? S.GLB.heldGun : U.guns && U.guns[S.charId] && U.guns[S.charId].visible ? U.guns[S.charId] : null;
  U.muzzleOn = false;
  if (!gun || G.kind === 'burst') return;
  const box = gunBox(gun); if (!box) return;
  gun.updateMatrixWorld(true);
  _mzd.set(Math.cos(IN.ap || 0) * Math.sin(FT.yaw), Math.sin(IN.ap || 0), Math.cos(IN.ap || 0) * Math.cos(FT.yaw));
  if (IN.tp && (IN.tp[0] || IN.tp[2])) { gun.getWorldPosition(_mzc); _mzd.set(IN.tp[0] - _mzc.x, IN.tp[1] - _mzc.y, IN.tp[2] - _mzc.z).normalize(); }
  _mzd.applyQuaternion(gun.getWorldQuaternion(_mzq).invert());
  box.getCenter(_mzc); box.getSize(_mzh).multiplyScalar(0.5);
  const ax = [Math.abs(_mzd.x), Math.abs(_mzd.y), Math.abs(_mzd.z)], k = ax.indexOf(Math.max(...ax)), key = 'xyz'[k];
  _mzc[key] += Math.sign(_mzd[key]) * _mzh[key];
  gun.localToWorld(_mzc);
  U.muzzleOff = (U.muzzleOff || new THREE.Vector3()).subVectors(_mzc, fRoot.position); U.muzzleOn = true;
}
export function arenaTracers(dt) {
  for (const t of TRACERS) if (t.life > 0) { t.life -= dt * 7; t.m.material.opacity = Math.max(0, t.life); if (t.life <= 0) t.m.visible = false; }
}
export function arenaAimDir(from, out) {
  if (!IN.tp || !IN.tp[0] && !IN.tp[2]) return null;
  out.set(IN.tp[0] - from.x, IN.tp[1] - from.y, IN.tp[2] - from.z);
  const l = out.length() || 1; out.divideScalar(l); aimAssist(from, out); return out.multiplyScalar(l);
}

const botRay = new THREE.Raycaster(), _be = new THREE.Vector3(), _bt = new THREE.Vector3();
const BOT_SHOT = { fox: 4.8, falco: 3.6, luigi: 1.4, mario: 1.4, samus: 2.0, pluto: 2.8, dk: 1.3 };
function botSees(eye, T, ty = 0.6) {
  const h = (CHARS[T.charId] || {}).height || 1.72;
  _bt.set(T.pos.x, T.pos.y + h * ty, T.pos.z).sub(eye); const d = _bt.length(); if (d < 0.5) return true;
  botRay.set(eye, _bt.multiplyScalar(1 / d)); botRay.far = d - 0.3;
  return botRay.intersectObjects(mapColliders(), false).length === 0;
}
export function lineClear(ax, ay, az, bx, by, bz) {
  _bt.set(bx - ax, by - ay, bz - az); const d = _bt.length(); if (d < 0.5) return true;
  botRay.set(_be.set(ax, ay, az), _bt.multiplyScalar(1 / d)); botRay.far = d - 0.3;
  return botRay.intersectObjects(mapColliders(), false).length === 0;
}
const voidAt = (x, z, y) => groundAt(x, z, y + 1, Math.max(ARENA.killY, y - 8)) == null;
const NO_SLOW = c => c === 'samus';
const BOT_AIM = { dk: 0.5, luigi: 0.75, mario: 0.75, samus: 0.8, pluto: 0.8, falco: 0.85 };
const BOT_MELEE_ONLY = false;
function bands(cid, G, want) {
  if (want === 2) return [8, 16, 30];
  if (!want || !G || G.shield) return [0, 1.3, 3];
  if (G.kind === 'scan') return G.pellets > 1 ? [2.5, Math.max(4, G.near + 1), G.range * 0.8] : [6, Math.min(20, G.range * 0.4), G.range * 0.8];
  if (cid === 'pluto') return [8, 16, 30];
  if (cid === 'luigi' || cid === 'mario') return [5, 10, 18];
  if (cid === 'dk') return [3, 6, 11];
  return [6, 12, 24];
}
function pickSpot(nav, B, T, band, eyeH, th) {
  const c = navSample(nav, T.pos.x, T.pos.z, band[0] + 1, (band[1] + band[2]) / 2, 10, rnd);
  let best = null, bs = -Infinity;
  for (const a of c) {
    const x = nav.X[a], y = nav.Y[a], z = nav.Z[a];
    const run = Math.hypot(x - FT.pos.x, z - FT.pos.z);
    if (run > 22 || Math.abs(y - T.pos.y) > 6) continue;
    let s = -Math.abs(run - 7) * 0.4 + Math.min(3, y - T.pos.y) * 0.8 - Math.abs(Math.hypot(x - T.pos.x, z - T.pos.z) - band[1]) * 0.3;
    if (B.spot && Math.hypot(x - B.spot.x, z - B.spot.z) < 3) s -= 4;
    s += rnd() * 1.5;
    if (s <= bs) continue;
    if (!lineClear(x, y + eyeH, z, T.pos.x, T.pos.y + th * 0.6, T.pos.z)) continue;
    bs = s; best = { x, y, z };
  }
  return best;
}
function follow(nav, B, goal, press, hold) {
  const far = !B.goalAt || Math.hypot(goal.x - B.goalAt.x, goal.z - B.goalAt.z) > 2.5 || Math.abs(goal.y - B.goalAt.y) > 2;
  if (FT.grounded && (!B.path || far || --B.pathT <= 0)) {
    B.path = navPath(nav, FT.pos.x, FT.pos.y, FT.pos.z, goal.x, goal.y, goal.z, S.horde ? 15000 : 6000, BOT_HOOK.blocked ? BOT_HOOK.blocked() : null); B.pathI = 1; B.pathT = 45;
    B.goalAt = { x: goal.x, y: goal.y, z: goal.z }; B.prog = Infinity; B.progT = 0;
  }
  const P = B.path; if (!P || P.length < 2) return null;
  if (FT.padT > 0) return null;
  while (B.pathI < P.length - 1 && Math.hypot(P[B.pathI].x - FT.pos.x, P[B.pathI].z - FT.pos.z) < 0.9 && Math.abs(P[B.pathI].y - FT.pos.y) < 1.5) B.pathI++;
  if (FT.grounded) for (let k = Math.min(P.length - 1, B.pathI + 6); k > B.pathI; k--) {
    let walk = true; for (let m = B.pathI; m <= k; m++) if (P[m].t !== NAV_T.walk) { walk = false; break; }
    if (walk && walkLine(nav, FT.pos.x, FT.pos.y, FT.pos.z, P[k].x, P[k].y, P[k].z)) { B.pathI = k; break; }
  }
  const W = P[B.pathI], wx = W.x - FT.pos.x, wz = W.z - FT.pos.z, wd = Math.hypot(wx, wz);
  if (W.t === NAV_T.jump) {
    if (FT.grounded && wd < 1.8) { press('jump'); hold('jump'); }
    else if (!FT.grounded) { hold('jump'); if (FT.vel.y < 0.01 && FT.pos.y < W.y + 0.3 && FT.jumps > 0) press('jump'); }
  }
  if (wd < B.prog - 0.25) { B.prog = wd; B.progT = 0; }
  else if (++B.progT > 40) { B.progT = 0; B.prog = Infinity; B.path = null; if (FT.grounded) { press('jump'); hold('jump'); } }
  return wd > 0.05 ? [wx, wz] : null;
}
function botMelee(B, dist, dy, T, press) {
  const theyAttack = T.ft.state === 'attack' || T.ft.state === 'aerial';
  if (!B.mm) { B.mm = 'space'; B.mmT = 30; B.sp = 3.5; B.backT = 0; }
  if (B.backT > 0) B.backT--;
  else if (theyAttack && B.mm === 'space' && dist < 4 && rnd() < 0.08 * B.skill) { B.backT = 10 + (rnd() * 8 | 0); B.punish = true; }
  if (B.punish && B.backT === 0 && !theyAttack) { B.punish = false; B.mm = 'go'; B.mmT = 45; }
  if (--B.mmT <= 0) {
    if (B.mm !== 'space') { if (FT.grounded) { B.mm = 'space'; B.mmT = (25 + rnd() * 60) / B.skill | 0; B.sp = 3 + rnd() * 1.5; } }
    else { const r = rnd(); B.mm = r < 0.45 ? 'go' : r < 0.85 ? 'air' : 'space'; B.mmT = B.mm === 'space' ? 20 + (rnd() * 40 | 0) : 80; B.hopd = false; B.aer = false; B.inAir = false; }
  }
  if (B.mm === 'air') {
    if (FT.grounded && !B.hopd && dist < 4.2 && dist > 1.4 && FT.state !== 'jumpsquat') { press('jump'); B.hopd = true; }
    else if (B.hopd && B.inAir && FT.grounded && FT.state !== 'jumpsquat') { B.inAir = false; B.mm = dist < 2 ? 'go' : 'space'; B.mmT = dist < 2 ? 25 : 20 + (rnd() * 40 | 0); }
    if (!FT.grounded) { B.inAir = true; if (FT.vel.y < 0 && !FT.ff && rnd() < 0.3 * B.skill) press('crouch'); }
  }
  if (B.backT > 0) return [-1, 0.3];
  if (B.mm === 'space') return [Math.max(-1, Math.min(1, (dist - B.sp) / 1.2)), 0.9];
  return [1, B.mm === 'air' && !FT.grounded ? 0 : 0.15];
}
export const BOT_HOOK = { targets: null, task: null, blocked: null, prefer: null };
const HORDE_BOT = { react: 10, turn: 0.8, aim: 1.9, burst: [70, 38], swing: 0.55 };
export function botInput() {
  const C = ACTIVE, cid = S.charId, G = GUNS[cid] || null, nav = navFor(ARENA);
  const B = C.bot || (C.bot = { ay: FT.yaw, ap: 0, hist: [], tgt: null, pickT: 0, los: false, losT: 0, seeT: 0, last: null, lastT: 0, side: rnd() < 0.5 ? 1 : -1, sideT: 0,
    ex: 0, ey: 0, track: 0, notice: 0, hop: 0, blockT: 0, draw: 0, chg: false, hold: 0, holdK: '', recJ: 0, rec: null, recT: 0, mel: false,
    path: null, pathI: 0, pathT: 0, goalAt: null, prog: Infinity, progT: 0, spot: null, spotT: 0, fightT: 0, fightMax: 0, hp0: 0,
    react: 12 + (rnd() * 8 | 0) + (S.horde ? HORDE_BOT.react : 0), turn: (0.09 + rnd() * 0.04) * (S.horde ? HORDE_BOT.turn : 1), skill: 0.8 + rnd() * 0.4 });
  const F = { x: 0, z: 0, held: 0, press: 0, aim: NO_AIM, lock: 0, ay: B.ay, ap: B.ap, tp: null };
  const press = a => { F.press |= BIT(a); }, hold = a => { F.held |= BIT(a); };
  const stick = (x, z) => { const l = Math.hypot(x, z); if (l > 1e-3) { F.x = Math.round(x / l * 127) | 0; F.z = Math.round(z / l * 127) | 0; } };
  const look = (y, p) => {
    const tc = B.mel ? B.turn * 0.55 : B.turn;
    const dyaw = wrap(y - B.ay); B.ay = wrap(B.ay + Math.max(-tc, Math.min(tc, dyaw * 0.25))); B.ap += Math.max(-0.07, Math.min(0.07, (p - B.ap) * 0.25));
    F.ay = B.ay; F.ap = B.ap; return dyaw;
  };
  if (FT.dying) { B.path = null; B.spot = null; return F; }
  const h = CHARS[cid].height || 1.72, eye = _be.set(FT.pos.x, FT.pos.y + h * 0.88, FT.pos.z).clone();
  if (!FT.grounded && FT.state !== 'ride' && FT.padT <= 0 && voidAt(FT.pos.x, FT.pos.z, FT.pos.y)) {
    if (nav && (--B.recT <= 0 || !B.rec)) {
      let r = 4, a = -1;
      while (a < 0 && r <= 32) { a = navNearest(nav, FT.pos.x, FT.pos.y + 2, FT.pos.z, r, NAV_LIP | NAV_PAD); r *= 2; }
      if (a >= 0) { const lx = nav.X[a] - FT.pos.x, lz = nav.Z[a] - FT.pos.z, l = Math.hypot(lx, lz) || 1; B.rec = { x: nav.X[a] + lx / l * 1.5, y: nav.Y[a], z: nav.Z[a] + lz / l * 1.5 }; }
      B.recT = 15;
    }
    const R = B.rec; if (!R) return F;
    const sx = R.x - FT.pos.x, sz = R.z - FT.pos.z, sd = Math.hypot(sx, sz) || 1, below = R.y - FT.pos.y;
    stick(sx, sz); look(Math.atan2(sx, sz), Math.max(-0.2, Math.min(1.0, Math.atan2(below + 2, sd))));
    F.tp = [R.x, R.y + 1, R.z];
    if (B.recJ > 0) B.recJ--;
    const free = FT.state === 'air' && !(launch() > 0.12);
    if (free && FT.wpn !== 0) press('wpn0');
    if (free && B.recJ <= 0) {
      const falling = FT.vel.y < 0.03, air = sd / Math.max(0.2, runMax());
      if (FT.jumps > 0 && falling && (below > -2.5 || air > 40)) { press('jump'); hold('jump'); B.recJ = 12; }
      else if (sd > 3.5 && !FT.adUsed && dodgesLeft(FT) > 0 && falling && below > -3 && below < 2.5) { press('dodge'); B.recJ = 20; }
      else if (sd > 7 && !FT.sideUsed && below < 3 && below > -4) { press('ab2'); press('spec'); B.recJ = 24; }
      else if (FT.jumps <= 0 && falling && (below > -1.5 || sd > 6)) { press('ab3'); press('spec'); hold('spec'); B.recJ = 30; }
    }
    return F;
  }
  B.recJ = 0; B.rec = null;
  if (C.dummy) return F;
  const task = BOT_HOOK.task ? BOT_HOOK.task(C) : null;
  if (task && task.wait) { B.path = null; return F; }
  const doTask = K => {
    if (K.watchOnly) { B.path = null; look(Math.atan2(K.watch.x - FT.pos.x, K.watch.z - FT.pos.z), -0.1); return F; }
    const tx = K.goal.x - FT.pos.x, tz = K.goal.z - FT.pos.z, td = Math.hypot(tx, tz);
    if (FT.wpn !== 0 && FT.state !== 'hold' && !FT.jabOn && td > 3) press('wpn0');
    if (td > (K.at || 1)) {
      let gx = tx, gz = tz;
      if (nav) { const s = follow(nav, B, K.goal, press, hold); if (s) [gx, gz] = s; else if (B.path) gx = gz = 0; }
      stick(gx, gz); if (gx || gz) look(Math.atan2(gx, gz), 0);
    } else {
      B.path = null;
      const lk = K.face || K.watch; if (lk) look(Math.atan2(lk.x - FT.pos.x, lk.z - FT.pos.z), -0.2);
      if (K.act === 'hold') hold('use');
      else if (K.act === 'press' && (B.useT = (B.useT || 0) - 1) <= 0) { press('use'); B.useT = 30; }
    }
    return F;
  };
  if (task && task.now) return doTask(task);
  const pool = BOT_HOOK.targets && BOT_HOOK.targets(C) || null;
  if (--B.pickT <= 0 || !B.tgt || B.tgt.ft.dead || B.tgt.ft.dying || !(pool || FIGHTERS).includes(B.tgt)) {
    let best = null, bs = Infinity;
    for (const D of pool || FIGHTERS) {
      if (D === C || D.ft.dead || D.ft.dying || !pool && allies(C.slot, D.slot)) continue;
      const s = D.pos.distanceTo(FT.pos) - (BOT_HOOK.prefer ? BOT_HOOK.prefer(C, D) : 0) - (D === B.tgt && B.los ? 12 : 0) - (FT.lastBy === D.slot && FT.t - (FT.lastByT || -999) < 180 ? 15 : 0);
      if (s < bs) { bs = s; best = D; }
    }
    if (best !== B.tgt) { B.tgt = best; B.hist.length = 0; B.seeT = 0; B.track = 0; B.los = false; B.losT = 0; B.spot = null; }
    B.pickT = 30;
  }
  const T = B.tgt; if (!T) return task ? doTask(task) : F;
  if (task && !task.watchOnly && T.pos.distanceTo(FT.pos) > (task.fightR || 14) && !B.los) return doTask(task);
  const th = (CHARS[T.charId] || {}).height || 1.72;
  B.hist.unshift({ x: T.pos.x, y: T.pos.y, z: T.pos.z, vx: T.vel.x, vy: T.vel.y, vz: T.vel.z });
  if (B.hist.length > 30) B.hist.length = 30;
  if (--B.losT <= 0) { B.los = botSees(eye, T); B.losT = 4; }
  if (B.los) { B.seeT++; B.last = { x: T.pos.x, y: T.pos.y, z: T.pos.z }; B.lastT = 0; } else { B.seeT = 0; B.lastT++; }
  const dx = T.pos.x - FT.pos.x, dz = T.pos.z - FT.pos.z, dy = T.pos.y - FT.pos.y, dist = Math.hypot(dx, dz) || 0.01;
  const vis = B.los || B.seeT > 0;
  const thru = S.horde && T.thru || null;
  const close = dist < (B.mel ? 13.5 : 9) && Math.abs(dy) < 1.8;
  const dry = G && G.res && FT.gunOf === cid && FT.res === 0 && !(FT.ammo > 0);
  const meleeOnly = BOT_MELEE_ONLY && !S.horde;
  const usePick = S.horde && FT.pick && WEAPONS[FT.pick.id] && WEAPONS[FT.pick.id].sfa && dist > 3;
  B.mel = !usePick && (meleeOnly || close && !(thru && G && !G.shield && !dry) || !G || !!G.shield || dry);
  const rocket = usePick || !meleeOnly && FT.pick && FT.pick.id === 'rocket' && dist > 7;
  const band = usePick ? [3, 8, 18] : bands(cid, G, rocket ? 2 : B.mel ? 0 : 1);
  const lowHp = FT.hp < FT.hpMax * 0.35;
  const hurt = B.hp0 - FT.hp; B.hp0 = FT.hp;
  let goal = null, fight = false;
  const pack = (lowHp || dry) && ARENA.packs.filter(k => k.t <= 0 && !k.ammo === lowHp).sort((a, b) => Math.hypot(a.x - FT.pos.x, a.z - FT.pos.z) - Math.hypot(b.x - FT.pos.x, b.z - FT.pos.z))[0];
  if (thru) {
    const W = thru, sd = B.mel ? 2.2 : 4 + (C.slot % 3) * 1.2, lat = ((C.slot * 0.37) % 1 - 0.5) * Math.min(2, W.w);
    const sx = W.c.x + W.n[0] * sd - W.n[1] * lat, sz = W.c.z + W.n[1] * sd + W.n[0] * lat;
    if (Math.hypot(sx - FT.pos.x, sz - FT.pos.z) > 1.2) goal = { x: sx, y: W.c.y, z: sz }; else fight = !B.mel;
  }
  else if (pack && Math.hypot(pack.x - FT.pos.x, pack.z - FT.pos.z) < 45 && !close) goal = { x: pack.x, y: pack.y, z: pack.z };
  else if (B.mel) { if (!vis || !nav || !walkLine(nav, FT.pos.x, FT.pos.y, FT.pos.z, T.pos.x, T.pos.y, T.pos.z)) goal = { x: T.pos.x, y: T.pos.y, z: T.pos.z }; fight = vis; }
  else if (!vis) {
    goal = B.last && B.lastT < 200 ? B.last : { x: T.pos.x, y: T.pos.y, z: T.pos.z };
    if (B.last && Math.hypot(B.last.x - FT.pos.x, B.last.z - FT.pos.z) < 1.5) B.last = null;
    B.spot = null;
  } else {
    const off = dist < band[0] || dist > band[2];
    if (B.spot && --B.spotT <= 0) B.spot = null;
    if (!B.spot && nav && (off || B.fightT > B.fightMax || hurt > 0 && FT.hp < FT.hpMax * 0.6 && rnd() < 0.2 || FT.reloadT > 0 && rnd() < 0.05)) {
      B.spot = pickSpot(nav, B, T, band, h * 0.88, th); B.spotT = 240; B.fightT = 0; B.fightMax = 100 + (rnd() * 140 | 0);
      if (!B.spot && off) goal = { x: T.pos.x, y: T.pos.y, z: T.pos.z };
    }
    if (B.spot) {
      if (Math.hypot(B.spot.x - FT.pos.x, B.spot.z - FT.pos.z) < 1.2) { B.spot = null; B.fightT = 0; }
      else goal = B.spot;
    }
    if (!goal) { fight = true; B.fightT++; }
  }
  const gd = goal ? Math.hypot(goal.x - FT.pos.x, goal.z - FT.pos.z) : 0, running = gd > 5;
  const want = usePick ? 2 : G && (G.shield || G.sword) ? 0 :
    B.mel ? 0 : rocket ? 2 : running && !NO_SLOW(cid) && (!vis || gd > 8) ? 0 : 1;
  if (FT.wpn !== want && FT.state !== 'hold' && !FT.jabOn) press(want === 2 ? 'wpn2' : want ? 'wpn1' : 'wpn0');
  const P = B.hist[Math.min(B.hist.length - 1, B.react)];
  const spd = BOT_SHOT[cid] || 0, fly = spd && FT.wpn === 1 ? Math.min(40, dist / spd) : 0;
  const lk = spd && spd < 2.5 ? 0.75 + 0.2 * B.skill : 0.5 + 0.35 * B.skill, lead = (fly || B.react * 0.4) * lk;
  const drop = cid === 'dk' && FT.wpn === 1 ? 0.5 * 0.0035 * fly * fly : 0;
  const ax = P.x + P.vx * lead, ay0 = P.y + th * 0.6 + drop + Math.max(-0.3, P.vy * lead * 0.4), az = P.z + P.vz * lead;
  const lat = Math.abs((T.vel.x * dz - T.vel.z * dx) / dist) * 60, self = hsp() * 60;
  const errM = 0.8 * (B.mel ? 2.5 : BOT_AIM[cid] || 1) * (0.3 + 0.03 * dist + 0.06 * lat + 0.04 * self) * (1 + 2 * Math.exp(-B.track / 45)) / B.skill * (S.horde ? HORDE_BOT.aim : 1);
  B.ex += (rnd() - 0.5) * 0.4 - B.ex * 0.06; B.ey += (rnd() - 0.5) * 0.3 - B.ey * 0.06;
  const ad = Math.hypot(ax - FT.pos.x, az - FT.pos.z) || 0.01, rx = -(az - FT.pos.z) / ad, rz = (ax - FT.pos.x) / ad;
  const px = ax + rx * B.ex * errM, py = ay0 + B.ey * errM, pz = az + rz * B.ex * errM;
  const wantY = Math.atan2(px - eye.x, pz - eye.z), wantP = Math.atan2(py - eye.y, Math.hypot(px - eye.x, pz - eye.z));
  let gx = 0, gz = 0;
  if (goal && nav) { const s = follow(nav, B, goal, press, hold); if (s) { gx = s[0]; gz = s[1]; } else if (!B.path) { gx = goal.x - FT.pos.x; gz = goal.z - FT.pos.z; } }
  else if (goal) { gx = goal.x - FT.pos.x; gz = goal.z - FT.pos.z; }
  else if (thru) B.path = null;
  else {
    B.path = null;
    if (--B.sideT <= 0) { B.side = rnd() < 0.75 ? -B.side : B.side; B.sideT = 14 + (rnd() * 40 | 0); }
    const shot = FT.lastByT != null && FT.t - FT.lastByT < 20;
    if (shot && B.sideT > 10 && rnd() < 0.1) { B.side = -B.side; B.sideT = 10; }
    const ux = dx / dist, uz = dz / dist;
    let rad = Math.max(-1, Math.min(1, (dist - band[1]) / 4)) * (lowHp ? 0.4 : 1), str = 1;
    if (B.mel) [rad, str] = botMelee(B, dist / (CHARS[cid].botReach || 1), dy, T, press);
    gx = ux * rad - uz * B.side * str; gz = uz * rad + ux * B.side * str;
    const gl = Math.hypot(gx, gz);
    if (FT.grounded && gl > 0.05 && nav) {
      const k = 1.4 / gl, ok = (x, z) => navSafe(nav, FT.pos.x + x * k, FT.pos.y, FT.pos.z + z * k);
      if (!ok(gx, gz)) {
        B.side = -B.side; B.sideT = 30;
        gx = ux * rad * 0.5 - uz * B.side * str; gz = uz * rad * 0.5 + ux * B.side * str;
        if (!ok(gx, gz)) { gx = ux * 0.3; gz = uz * 0.3; if (!ok(gx, gz)) { gx = 0; gz = 0; } }
      }
    }
  }
  if (nav && FT.grounded && (gx || gz) && !(B.path && B.path[B.pathI] && B.path[B.pathI].t === NAV_T.pad))
    for (const p of ARENA.pads) {
      const qx = p.x - FT.pos.x, qz = p.z - FT.pos.z, q = Math.hypot(qx, qz);
      if (q < 3 && Math.abs(p.y - FT.pos.y) < 1 && (gx * qx + gz * qz) > 0) { const l = Math.hypot(gx, gz); gx = gx / l - qx / q * (3 - q); gz = gz / l - qz / q * (3 - q); }
    }
  stick(gx, gz);
  let lookY, lookP = 0;
  if (vis) { lookY = wantY; lookP = wantP; }
  else if (gx || gz) lookY = Math.atan2(gx, gz);
  else lookY = B.last ? Math.atan2(B.last.x - FT.pos.x, B.last.z - FT.pos.z) : B.ay;
  let dyaw = wrap(lookY - B.ay);
  if (Math.abs(dyaw) > 1.4 && B.notice <= 0 && vis && B.seeT < 3) B.notice = 6 + (rnd() * 10 | 0);
  if (B.notice > 0) { B.notice--; lookY = B.ay + dyaw * 0.15; }
  dyaw = look(lookY, lookP);
  B.track = !vis || Math.abs(dyaw) > 0.3 ? B.track * 0.5 : B.track + 1;
  const rng = Math.hypot(px - eye.x, py - eye.y, pz - eye.z), cp = Math.cos(B.ap);
  F.tp = [eye.x + Math.sin(B.ay) * cp * rng, eye.y + Math.sin(B.ap) * rng, eye.z + Math.cos(B.ay) * cp * rng];
  const offY = Math.abs(wrap(wantY - B.ay)), offP = Math.abs(wantP - B.ap), offR = Math.abs(wrap(Math.atan2(dx, dz) - B.ay));
  const cover = Math.atan2(0.45, dist) + (G && G.spread ? G.spread * (G.pellets > 1 ? 1.5 : 0.8) : 0);
  const inRange = !G || (G.kind !== 'scan' ? dist < band[2] * 1.3 : dist < G.range * 1.05);
  const onT = inRange && B.los && B.seeT > B.react && offY < cover * 1.2 && offP < cover * 1.8;
  const shot = FT.lastByT != null && FT.t - FT.lastByT < 20;
  if (B.hop <= 0 && FT.grounded && (running && rnd() < 0.02 || shot && rnd() < 0.05 || fight && !B.mel && rnd() < 0.006)) B.hop = running ? 60 + (rnd() * 60 | 0) : 20;
  if (B.hop > 0) { B.hop--; if (FT.grounded && running) press('jump'); else if (FT.grounded && B.hop === 19) press('jump'); hold('jump'); }
  if (!FT.grounded && FT.jumps > 0 && dy > 2.5 && FT.vel.y < 0 && B.mel && rnd() < 0.1) press('jump');
  if (B.blockT > 0) { B.blockT--; hold('block'); }
  const theyAttack = T.ft.state === 'attack' || T.ft.state === 'aerial';
  if (theyAttack && dist < 3 && FT.grounded && rnd() < 0.05 * B.skill) { if (FT.shield > 30 && rnd() < 0.6) B.blockT = 18; else if (rnd() < 0.4) press('dodge'); }
  if (shot && fight && !B.mel && rnd() < 0.012 && dodgesLeft(FT) > 1) { const s = B.side; stick(-dz * s, dx * s); press('dodge'); }
  const busy = FT.state !== 'idle' && FT.state !== 'run' && FT.state !== 'walk' && FT.state !== 'air' && FT.state !== 'dash' && FT.state !== 'land';
  if (FT.state === 'hold') { if (FT.f > 20) press('smash'); else if (rnd() < 0.15) press('atk'); return F; }
  if (B.hold > 0) { B.hold--; hold(B.holdK); if (/^ab/.test(B.holdK)) hold('spec'); }
  if (B.blockT > 0) return F;
  if (FT.wpn === 1 && G) {
    if (!B.los && FT.ammo != null && G.mag && FT.ammo < G.mag * 0.5 && !(FT.reloadT > 0) && rnd() < 0.05) press('reload');
    if (cid === 'pluto') {
      const full = dist > 8 ? BOW_FULL : 14;
      if (B.los && (B.draw < full || !onT)) { hold('atk'); B.draw++; } else if (B.draw > 0) B.draw = 0;
      if (!B.los && B.draw > 0 && B.draw < 120) { hold('atk'); B.draw++; }
    } else if (G.cannon) {
      if (B.draw === 0 && FT.gunCD <= 0) B.chg = dist > 12 && rnd() < 0.3;
      const full = B.chg ? G.full : 3;
      if (B.los && (B.draw > 0 || FT.gunCD <= 0 && (B.chg || onT)) && B.draw < full + 40 && (B.draw < full || !onT)) { hold('atk'); B.draw++; }
      else B.draw = 0;
    } else if (onT) {
      if (G.tapCd && B.skill > 1) { if ((FT.t % 10) < 5) hold('atk'); }
      else hold('atk');
    } else if (inRange && B.los && G.mag > 20 && FT.t - FT.shotT < 12 && offR < cover * 3) hold('atk');
    return F;
  }
  if (FT.wpn === 2 && FT.pick && WEAPONS[FT.pick.id] && WEAPONS[FT.pick.id].sfa) {
    const D = WEAPONS[FT.pick.id];
    if (S.horde && FT.t % HORDE_BOT.burst[0] >= HORDE_BOT.burst[1]) { B.draw = 0; return F; }
    if (D.sfa === 'auto') { if (onT) hold('atk'); }
    else if (D.sfa === 'charge') { if (B.draw > 0 || onT) { if (B.draw < (dist > 10 ? (D.charge[0] || 20) + 4 : 4)) { hold('atk'); B.draw++; } else B.draw = 0; } }
    else if (onT && FT.t % (S.horde ? 16 : 8) < 4) hold('atk');
    return F;
  }
  if (FT.wpn === 2) { if (onT && dist > 5) hold('atk'); return F; }
  if (!B.mel) return F;
  const onM = B.seeT > B.react && offY < Math.atan2(0.7, dist) + 0.12 && offP < 0.6;
  const md = dist / (CHARS[cid].botReach || 1);
  if (busy) { if (FT.state === 'attack' && md < 2.6 && onM && rnd() < 0.3) press('atk'); return F; }
  if (B.mm === 'air' && FT.state === 'air' && !B.aer && md < 2.6 && onM) { press(dy > 0.9 ? 'airU' : dy < -0.9 ? 'airD' : 'airF'); B.aer = true; return F; }
  if (!FT.grounded) return F;
  const engage = B.mm === 'go' || md < 1.7;
  if (engage && md < 2.3 && onM && rnd() < 0.18 * (S.horde ? HORDE_BOT.swing : 1)) { press('atk'); B.mmT = Math.min(B.mmT, 30); return F; }
  if (engage && md < 2.6 && onM && rnd() < 0.025) { press('smash'); if (B.ap > 0.5) hold('upMod'); else if (B.ap < -0.55) hold('crouch'); B.hold = 6 + (rnd() * 18 | 0); B.holdK = 'smash'; B.mmT = Math.min(B.mmT, 30); return F; }
  if (engage && md < 1.6 && rnd() < 0.015) { press('grab'); return F; }
  if (B.los && !CHARS[cid].noBotSpec && md < 8 && rnd() < (md > 5 ? 0.006 : 0.004)) {
    const k = md > 5 ? (rnd() < 0.6 ? 'ab1' : 'ab2') : ['ab1', 'ab2', 'ab4'][rnd() * 3 | 0];
    if (k === 'ab1' && cid === 'samus') return F;
    press(k); press('spec'); B.hold = 10 + (rnd() * 30 | 0); B.holdK = k;
  }
  return F;
}

const hudEl = document.getElementById('arenaHud'), keysF = document.getElementById('keysFighter'), keysA = document.getElementById('keysArena');
export const MAX_CPUS = 7;
export const CPU_PICK = { id: null, skin: null, dummy: false };
export const cpuList = () => FIGHTERS.filter(C => C !== LOCAL).map(C => ({ slot: C.slot, id: C.charId, skin: C.cpuSkin | 0, name: C.botName, dummy: !!C.dummy }));
export function addBot(id = CPU_PICK.id, skin = CPU_PICK.skin, dummy = CPU_PICK.dummy) {
  const slot = [1, 2, 3, 4, 5, 6, 7].slice(0, MAX_CPUS).find(s => !bySlot(s)); if (slot == null) return null;
  clearDom(slot);
  if (!id || !CHARS[id]) { const others = CHAR_IDS.filter(c => !WIP_IDS.has(c)); id = others[(Math.random() * others.length) | 0]; }
  const n = Math.max(1, (CHARS[id].skins || []).filter(s => !s.ach).length);
  if (skin == null || skin >= n) skin = (Math.random() * n) | 0;
  const C = addFighter(slot, id, skin); C.cpuSkin = skin; C.botName = botName(FIGHTERS.map(F => F.botName), id, (CHARS[id].skins[skin] || {}).name); C.dummy = !!dummy; addTag(C, C.botName + (dummy ? ' (Dummy)' : ' (CPU)'));
  withFighter(C, () => { initFT(); respawn(true); fRoot.visible = true; });
  return C;
}
function botActivate(C) { withFighter(C, () => { resetFighter(); initFT(); FT.kills = FT.deaths = 0; respawn(true); fRoot.visible = true; }); if (C.netKind && NETBOT.joined) NETBOT.joined(C); }
export const NETBOT = { join: null, leave: null, added: null, joined: null, left: null, cpus: null, room: null };
export function botDormant(C) { withFighter(C, () => { FT.dead = true; FT.pos.set(0, -50, 0); FT.prev.copy(FT.pos); fRoot.visible = false; }); }
export function removeBot(slot) { const C = bySlot(slot); if (C && C !== LOCAL) { removeFighter(C); clearDom(slot); } }
const hemi = scene.children.find(o => o.isHemisphereLight);
const STAGE_LOOK = { bg: 0x2b3a55, fog: 0x2b3a55, near: 45, far: 120, camFar: 300, sun: sun.color.getHex(), sunI: sun.intensity, hemiSky: hemi && hemi.color.getHex(), hemiGround: hemi && hemi.groundColor.getHex(), hemiI: hemi && hemi.intensity, fill: fill.color.getHex(), fillI: fill.intensity };
const FOUNDRY_LOOK = { ...STAGE_LOOK, bg: 0x1b1f2c, fog: 0x1b1f2c, near: 70, far: 220, sun: 0xffb070, sunI: 0.9, hemiSky: 0x7a8cb0, hemiGround: 0x4a2a1a, hemiI: 0.65, fill: 0x3f6fd0, fillI: 0.4 };
function setLook(L) {
  scene.fog.near = L.near; scene.fog.far = L.far; (scene.background || (scene.background = new THREE.Color())).setHex(L.bg); scene.fog.color.setHex(L.fog);
  if (camera.far !== L.camFar) { camera.far = L.camFar; camera.updateProjectionMatrix(); }
  sun.color.setHex(L.sun); sun.intensity = L.sunI;
  if (hemi && L.hemiSky != null) { hemi.color.setHex(L.hemiSky); hemi.groundColor.setHex(L.hemiGround); hemi.intensity = L.hemiI; }
  fill.color.setHex(L.fill != null ? L.fill : L.hemiSky != null ? L.hemiSky : 0xffffff); fill.intensity = L.fillI != null ? L.fillI : 0;
}
function enterView() {
  S.arena = true; S.lockOn = false; ARENA.group.visible = true; STAGE_G.visible = false; dRoot.visible = false; dmgEl.hidden = true;
  setLook(ARENA.look || FOUNDRY_LOOK);
  hudEl.hidden = false; hudEl.classList.toggle('net', NET.on); keysF.hidden = true; keysA.hidden = true; document.body.classList.add('arena');
  arenaHooks.keys = () => { keysA.hidden = !keysA.hidden; }; document.getElementById('fStat').hidden = true;
  arenaHooks.swap = () => {
    const ids = CHAR_IDS.filter(c => !WIP_IDS.has(c)), id = ids[(ids.indexOf(S.charId) + 1) % ids.length];
    if (!NET.on) { swapNow(LOCAL, id); FT.hp = FT.hpMax; return; }
    const f = arenaHooks.swapFrame ? arenaHooks.swapFrame() : -1;
    if (f >= 0 && !FT.dead) NET.send({ t: 'swap', f, char: id, skin: savedSkin(id) });
  };
  arenaHooks.swapNow = swapNow;
  arenaHooks.noAirBinds = swordOut;
  feedEl.textContent = ''; seenDeaths.clear();
}
function swapNow(C, id, skin) {
  withFighter(C, () => {
    const part = FT.hpMax ? FT.hp / FT.hpMax : 1;
    setCharacter(id, skin); FT.hpMax = hpFor(S.FA); FT.hp = Math.max(1, Math.round(FT.hpMax * part)); FT.wpn = 0;
    if (C === LOCAL) say(CHARS[id].name);
  });
}
export function arenaExit() {
  if (!S.arena) return;
  S.arena = false; ARENA.group.visible = false; STAGE_G.visible = true; worldStop(); ctfStop(); stageMusic(null);
  setLook(STAGE_LOOK);
  hudEl.hidden = true; keysF.hidden = false; keysA.hidden = true; fRoot.visible = true; document.body.classList.remove('arena');
}
export function startArena(mapId = 'foundry') {
  useMap(mapId); colliders = null; stageMusic(pickMusic(ARENA, Math.random()));
  resetPacks();
  primaryFighter();
  enterView();
  removeOthers();
  initFT(); FT.kills = FT.deaths = 0; clearDom(); respawn(true); fRoot.visible = true;
  arenaHooks.reset = () => { if (NET.on) return; FT.kills = FT.deaths = 0; clearDom(); respawn(false); };
  arenaHooks.bot = () => { if (NET.on) { if (arenaHooks.netBot) arenaHooks.netBot(); return; } if (cpuList().length >= MAX_CPUS) { removeOthers(); clearDom(); say('Bots gone'); } else { addBot(); say('Bots: ' + cpuList().length); } };
  worldStart();
  say('Arena: ' + ARENA.name);
}
export const HORDE_CPUS = 3;
export const cpuCap = () => S.horde ? HORDE_CPUS : MAX_CPUS;
export function startHorde(mapId = 'research', diff = 'endless', train = false, boss = 0) {
  startArena(mapId); hordeStart(diff, train); if (boss) hordeBossTest(boss);
  arenaHooks.bot = () => { if (NET.on) return; const L = cpuList().filter(c => !bySlot(c.slot).hAssist);
    if (L.length >= HORDE_CPUS) { for (const c of L) removeBot(c.slot); say('CPU teammates gone'); } else if (addBot()) say('CPU teammates: ' + (L.length + 1)); };
  arenaHooks.reset = () => { if (NET.on) return; respawn(false); hordeStart(diff, train); if (boss) hordeBossTest(boss); };
}
export const ARENA_KILLS = 10;
export const TEAM_KILLS = 20;
export const teamScore = t => FIGHTERS.reduce((n, C) => n + (teamOf(C.slot) === t ? C.ft.kills || 0 : 0), 0);
function resetPacks() { for (const k of ARENA.packs) k.t = k.ammo ? AMMO_FIRST : 0; }
export function arenaOnlineStart(mapId = 'foundry', music = 0.5) {
  useMap(MAPS[mapId] ? mapId : 'foundry'); colliders = null; worldStop(); stageMusic(pickMusic(ARENA, music));
  enterView();
  resetPacks();
  worldStart();
  ctfStart();
  if (NET.gm === 'horde') hordeStart(NET.hdiff || 'endless');
  const tsN = [0, 0];
  for (const C of FIGHTERS) withFighter(C, () => {
    initFT(); FT.kills = FT.deaths = 0; for (const k in FT) if (k.startsWith('domK')) delete FT[k];
    const tt = teamOf(C.slot), TS = CTF.on && tt >= 0 && ARENA.teamSpawns[tt].length ? ARENA.teamSpawns[tt] : null;
    const SP = TS || ARENA.spawns, n = SP.length, idx = TS ? tsN[tt]++ : C.slot, p = SP[idx % n], yaw = Math.atan2(ARENA.o.x - p.x, ARENA.o.z - p.z);
    const k = Math.floor(idx / n) * 1.6;
    fighterSpawnAt(p.x + Math.sin(yaw) * k, p.y + 0.5, p.z + Math.cos(yaw) * k, yaw); fRoot.visible = true;
    if (C === LOCAL) { S.camYaw = yaw + Math.PI; S.camPitch = 0.08; }
  });
  if (NET.gm === 'horde' && NET.bossP) hordeBossTest(NET.bossP);
  say(CTF.on ? `Capture the Flag: first team to ${CTF_CAPS} captures` : NET.teams ? `Teams: first team to ${TEAM_KILLS} K.O.s` : `Arena: first to ${ARENA_KILLS} K.O.s`);
  arenaHooks.bot = () => { if (arenaHooks.netBot) arenaHooks.netBot(); };
  arenaHooks.botIn = C => withFighter(C, botInput); arenaHooks.botActivate = botActivate;
}
export function arenaWinSpot(out) {
  if (ARENA.id === 'mesa') { const p = ARENA.spawns[ARENA.spawns.length - 1]; return out.set(p.x, p.y + 0.5, p.z); }
  return out.set(ARENA.o.x, ARENA.o.y + 3, ARENA.o.z + 3.5);
}
export const arenaReady = () => !S.arena || (ARENA.id !== 'mesa' || mesaReady()) && physReady();

const ray = new THREE.Raycaster(), _d = new THREE.Vector3(), _p = new THREE.Vector3(), _r = new THREE.Vector3(), _c = new THREE.Vector3();
let colliders = null, camD = 4, aimPt = [0, 0, 0];
export const mapColliders = () => colliders || (colliders = ARENA.group.children.filter(o => o.userData.col));
const CAM_R = 0.28, CAM_STEP = 0.1, _s = new THREE.Vector3();
let camHit = false; const onCamHit = () => { camHit = true; };
const HORDE_CAM_D = 0.8, HORDE_FOV = 0.88, HORDE_CAM_H = 0.8;
let hordeK = 1;
const hmix = v => 1 + (v - 1) * hordeK;
function camClear(o, u, max) {
  let free = 0;
  for (let t = CAM_STEP; t <= max + 1e-6; t += CAM_STEP) {
    camHit = false; sphereVsWorld(_s.copy(o).addScaledVector(u, t), CAM_R, onCamHit);
    if (camHit) return free; free = t;
  }
  return max;
}
export const CAM_HOOK = { fn: null };
export function updateArenaCamera(dt) {
  if (CAM_HOOK.fn && CAM_HOOK.fn(dt)) return;
  mapColliders();
  if (S.horde && S.hordeArenaCam) hordeK += (0 - hordeK) * Math.min(1, dt * 0.6); else hordeK = S.horde ? 1 : 0;
  const V = vehicleOf(FT), h = CHARS[S.charId].height || 1.72, root = V ? V.root.position : fRoot.position;
  const a = S.camYaw + Math.PI, e = -S.camPitch;
  _d.set(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a));
  _r.set(-Math.cos(a), 0, Math.sin(a));
  _p.copy(root).y += V ? V.def.camH : h * 0.88 * hmix(HORDE_CAM_H);
  if (!V) { const sh = camClear(_p, _r, 0.42 + 0.18 * h); _p.addScaledVector(_r, sh); }
  const want = (V ? V.def.camD : 1.5 + 1.15 * h) * hmix(HORDE_CAM_D);
  const lim = Math.max(0.5, camClear(_p, _c.copy(_d).negate(), want));
  camD = lim < camD ? lim : camD + (lim - camD) * Math.min(1, dt * 6);
  camera.position.copy(_p).addScaledVector(_d, -camD); camera.position.y += 0.12;
  camera.rotation.set(e, a + Math.PI, 0, 'YXZ');
  fRoot.visible = (camD > 0.9 || !!FT.dying) && !fRoot.userData.hid;
  const fov = Math.min(FOV_MAX, (S.horde ? FOV_MIN : VIEW.fov) + Math.min(14, Math.max(0, hsp() * 60 - runMax() * 60) * 0.8)) * hmix(HORDE_FOV);
  if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 5); camera.updateProjectionMatrix(); }
  ray.set(camera.position, _d); ray.far = 150;
  const w = ray.intersectObjects(colliders, false)[0];
  let best = w ? w.distance : 150;
  const o = camera.position, hl = Math.hypot(_d.x, _d.z);
  for (const C of FIGHTERS) {
    if (C === LOCAL || C.ft.dead || hl < 1e-3) continue;
    const ch = (CHARS[C.charId] || {}).height || 1.72, px = C.pos.x - o.x, pz = C.pos.z - o.z;
    const t = (px * _d.x + pz * _d.z) / (hl * hl); if (t < camD || t > best) continue;
    const qx = o.x + _d.x * t - C.pos.x, qz = o.z + _d.z * t - C.pos.z, y = o.y + _d.y * t;
    if (qx * qx + qz * qz < 0.5 * 0.5 && y > C.pos.y + 0.1 && y < C.pos.y + ch) best = t;
  }
  aimPt[0] = o.x + _d.x * best; aimPt[1] = o.y + _d.y * best; aimPt[2] = o.z + _d.z * best;
  S.aimYaw = a; S.aimPitch = e; S.aimPt = aimPt.slice();
  sun.position.set(root.x + 14, root.y + 28, root.z + 10); sun.target.position.copy(root);
  const sr = ARENA.look && ARENA.look.shadowR || 30, shc = sun.shadow.camera;
  if (shc.right !== sr) { shc.left = shc.bottom = -sr; shc.right = shc.top = sr; shc.updateProjectionMatrix(); }
  const ms = ARENA.look && ARENA.look.shadowMap || 2048;
  if (sun.shadow.mapSize.x !== ms) { sun.shadow.mapSize.set(ms, ms); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
}

function fitHud() { document.documentElement.style.setProperty('--hz', (0.75 * Math.min(2.2, Math.max(1, Math.min(innerWidth / 1280, innerHeight / 720)))).toFixed(3)); }
addEventListener('resize', fitHud); fitHud();
const dodgeEls = [...document.querySelectorAll('#dodgeTxt i')], ammoEl = document.getElementById('ammoX');
const invEls = [...document.querySelectorAll('#inv li')], pcName = document.getElementById('pcName'), pcEmb = document.getElementById('pcEmb'), hpMaxEl = document.getElementById('hpMax');
const hpFill = document.getElementById('hpFill'), hpNum = document.getElementById('hpNum'), guardFill = document.getElementById('guardFill');
const abEls = [...document.querySelectorAll('#abil [data-ab]')], wpnEl = document.getElementById('wpnName'), scoreEl = document.getElementById('ascore');
const rocketEl = document.getElementById('rocketX');
const meleeEl = document.getElementById('meleeX'), runeEl = document.getElementById('runeTag'), useEl = document.getElementById('usePrompt');
const feedEl = document.getElementById('feed'), xhair = document.getElementById('xhair'), bannerEl = document.getElementById('banner');
const AB_MOVES = { ab1: /^nspecial/, ab2: /^sspecial/, ab3: /^uspecial/, ab4: /^dspecial/ };
ctfHooks.feed = (text, color) => { feed(null, null, null, text, 'ctf'); if (feedEl.firstChild) feedEl.firstChild.style.color = color; };
function feed(killer, victim, how, text, cls) {
  const li = document.createElement('li'); if (cls) li.className = cls;
  li.textContent = text || (killer ? `${killer}  ${how ? '✖ ' + how : '✖'}  ${victim}` : `${victim} ${how ? 'got splatted' : victim === 'You' ? 'are out' : 'is out'}`);
  feedEl.prepend(li); setTimeout(() => li.remove(), 6000);
  while (feedEl.children.length > 6) feedEl.lastChild.remove();
}
let bannerT = 0;
function banner(t) { bannerEl.textContent = t; bannerEl.hidden = false; clearTimeout(bannerT); bannerT = setTimeout(() => { bannerEl.hidden = true; }, 1300); }
function hitMarker(kill) { xhair.classList.remove('hit', 'kill'); void xhair.offsetWidth; xhair.classList.add(kill ? 'kill' : 'hit'); }
const dmgNumsEl = document.getElementById('dmgNums'), hurtFxEl = document.getElementById('hurtFx'), hurtDirEl = document.getElementById('hurtDir');
let numEl = null, numV = 0, numT = 0;
const restart = (el, c) => { el.classList.remove(c); void el.offsetWidth; el.classList.add(c); };
function dmgNumber(v, hs, kill) {
  const now = performance.now();
  if (!numEl || !numEl.isConnected || now - numT > 600) {
    numEl = document.createElement('b'); numV = 0; numEl.style.left = (Math.random() * 18 - 6 | 0) + 'px';
    numEl.addEventListener('animationend', e => e.target.remove()); dmgNumsEl.appendChild(numEl);
  }
  numV += v; numT = now; numEl.textContent = '-' + Math.round(numV);
  if (hs) numEl.classList.add('hs'); if (kill) numEl.classList.add('kill');
  numEl.style.animation = 'none'; void numEl.offsetWidth; numEl.style.animation = '';
}
let hitSndT = 0, hurtSndT = 0;
function hitSound(kill) {
  const now = performance.now();
  if (kill && SND_OPTS.kill) { sfxCue(SOUNDS_COMMON.aKillSnd, 1); hitSndT = now; }
  else if (!kill && SND_OPTS.hit && now - hitSndT > 45) { sfxCue(SOUNDS_COMMON.aHitSnd, 1); hitSndT = now; }
}
function hurtSound() {
  const now = performance.now(); if (!SND_OPTS.hurt || now - hurtSndT < 120 || FT.dying) return;
  hurtSndT = now; sfxCue(SOUNDS_COMMON.aHurtSnd, 1);
}
const _hd = new THREE.Vector3();
function hurtFlash(v, from) {
  hurtFxEl.style.setProperty('--a', Math.min(0.75, 0.25 + v / 45).toFixed(2)); restart(hurtFxEl, 'hit');
  const A = from != null && bySlot(from); if (!A || A === LOCAL) return;
  camera.getWorldDirection(_hd);
  const rel = wrap(Math.atan2(A.pos.x - FT.pos.x, A.pos.z - FT.pos.z) - Math.atan2(_hd.x, _hd.z));
  hurtDirEl.style.setProperty('--r', (-rel * 180 / Math.PI).toFixed(0) + 'deg'); restart(hurtDirEl, 'on');
}
export function arenaCue(e, me) {
  if (e.s === me) { hurtFlash(e.a, e.from); hurtSound(); }
  else if (e.from === me) { dmgNumber(e.a, e.hs, e.kill); hitSound(e.kill); }
}
let lastNow = 0;
export function arenaFrame(now) { invFrame(); arenaMapFrame(now / 1000, camera); ctfFrame(now); worldFrame(now); ragFrame(Math.min(0.05, (now - lastNow) / 1000 || 0)); arenaTracers(Math.min(0.05, (now - lastNow) / 1000 || 0)); lastNow = now; }
let invWas = null;
function invFrame() {
  const P = LOCAL || primaryFighter(), F = P.ft, w = F.wpn | 0, cid = P === ACTIVE ? S.charId : P.charId, out = !!(F.dead || F.dying > 0), was = invWas;
  if (was && was.w === w && was.cid === cid && was.out === out) return;
  invWas = { w, cid, out };
  invEls.forEach((el, i) => el.classList.toggle('on', i === w));
  if (was && was.w !== w && was.cid === cid && !was.out && !out) sfx(SOUNDS_COMMON.mMove, 0.55, 1, null, false);
}
export function updateArenaHud() {
  const P = LOCAL || primaryFighter(), F = P.ft;
  if (!F.hpMax) return;
  hpFill.style.width = Math.min(100, 100 * F.hp / F.hpMax).toFixed(1) + '%'; hpFill.classList.toggle('low', F.hp < F.hpMax * 0.3); hpFill.classList.toggle('over', F.hp > F.hpMax);
  { const hp = Math.max(0, Math.ceil(F.hp)); glyphs(hpNum, hp + 'H', 'dmg'); hpNum.style.setProperty('--tint', staminaTint(hp)); }
  hpMaxEl.textContent = '/ ' + F.hpMax;
  hurtFxEl.classList.toggle('low', F.hp < F.hpMax * 0.3 && !F.dying && !F.dead);
  const GS = (GUNS[P === ACTIVE ? S.charId : P.charId] || {}).shield;
  guardFill.parentNode.parentNode.hidden = false;
  if (GS && F.wpn === 1) { guardFill.style.width = (100 * (F.mg ?? GUARD.max) / GUARD.max).toFixed(0) + '%'; guardFill.classList.toggle('broken', !!F.mgBreak); }
  else { guardFill.style.width = (100 * (F.shield ?? BLOCK.max) / BLOCK.max).toFixed(0) + '%'; guardFill.classList.toggle('broken', (F.shield ?? BLOCK.max) <= 4); }
  const doing = (F.state === 'attack' || F.state === 'aerial') && F.moveName;
  for (const el of abEls) {
    const k = el.dataset.ab, active = doing && AB_MOVES[k].test(F.moveName);
    const cdKey = 'cd_' + { ab1: 'nspecial', ab2: 'sspecial', ab3: 'uspecial', ab4: 'dspecial' }[k], cd = F[cdKey] > 0;
    const locked = cd || F.state === 'fallspecial' || k === 'ab2' && !F.grounded && F.sideUsed || k === 'ab4' && !F.grounded && F.lwOff || F.dying > 0;
    el.querySelector('span').textContent = cd ? (F[cdKey] / 60).toFixed(1) + 's' : el.dataset.label || (el.dataset.label = el.querySelector('span').textContent);
    el.classList.toggle('on', !!active); el.classList.toggle('off', !active && (locked || !!doing));
  }
  const dl = dodgesLeft(F); dodgeEls.forEach((el, i) => el.classList.toggle('on', i < dl));
  const cid = P === ACTIVE ? S.charId : P.charId, ch = CHARS[cid] || {};
  if (pcName.textContent !== ch.name) pcName.textContent = ch.name || '';
  if (pcEmb.dataset.emb !== (ch.emblem || '')) { pcEmb.dataset.emb = ch.emblem || ''; pcEmb.style.setProperty('--emb', ch.emblem ? `url("${new URL(ch.emblem, location.href).href}")` : 'none'); }
  const pc = colorOf(P.slot) || COLORS[0]; const plate = pcEmb.parentNode; if (plate.dataset.c !== pc) { plate.dataset.c = pc; plate.style.setProperty('--pc', pc); }
  const G = GUNS[cid] || {}, gun = F.wpn === 1, pk = F.wpn === 2 && F.pick;
  const sub = ['', '', ''];
  sub[0] = F.meleeCD > 0 ? 'Cooling' : '';
  const own = F.gunOf === cid, res = own ? F.res ?? resOf(G) : resOf(G);
  if (G.one) sub[1] = `${(own ? F.ammo ?? 1 : 1) + res}`;
  else if (G.mag) sub[1] = gun && F.reloadT > 0 ? 'Reloading' : `${own ? (F.ammo ?? G.mag) : G.mag} / ${res}`;
  else if (G.res) sub[1] = `${res}`;
  else if (G.shield) sub[1] = F.mgBreak ? 'Broken' : '';
  if (F.pick) sub[2] = `${F.pick.n} / 4`;
  wpnEl.textContent = G.name || 'None';
  invEls[2].querySelector('b').textContent = F.pick ? WEAPONS[F.pick.id].name : 'Empty';
  invFrame();
  invEls.forEach((el, i) => { el.classList.toggle('off', i === 1 ? !G.name : i === 2 ? !F.pick : false); el.querySelector('small').textContent = sub[i]; });
  const mcd = F.meleeCD > 0 && !gun && F.state !== 'ride';
  meleeEl.hidden = !mcd;
  if (mcd) meleeEl.firstElementChild.style.width = (100 * (1 - F.meleeCD / (F.meleeCDmax || JAB_CD_MISS))).toFixed(0) + '%';
  const rk = F.move && /^sspecialCharge/.test(F.move.name) && F.rkT != null;
  rocketEl.hidden = !rk;
  if (rk) {
    rocketEl.lastElementChild.style.left = (100 * Math.min(1, F.rk / 50)).toFixed(1) + '%';
    const t = rocketEl.firstElementChild; t.hidden = !F.grounded;
    t.style.left = (100 * (F.rkT - F.rkW)).toFixed(1) + '%'; t.style.width = (200 * F.rkW).toFixed(1) + '%';
  }
  runeEl.hidden = !F.rune;
  if (F.rune) { runeEl.textContent = `${RUNES[F.rune].name} ${Math.ceil((F.runeT || 0) / 60)}s`; runeEl.style.color = '#' + RUNES[F.rune].color.toString(16).padStart(6, '0'); }
  const up = usePrompt(F), vh = vehicleHud(F); useEl.hidden = !up && !vh; if (!useEl.hidden) useEl.textContent = [vh, up].filter(Boolean).join('   ·   ');
  useEl.classList.toggle('ride', !!vh);
  if (vh && !useEl.hidden) { const r = document.getElementById('abil').getBoundingClientRect(); useEl.style.right = (innerWidth - r.right) + 'px'; useEl.style.bottom = (innerHeight - r.top + 8) + 'px'; }
  else if (useEl.style.right) { useEl.style.right = useEl.style.bottom = ''; }
  { const cone = gun && !pk ? bloomMax(G) * (F.bloom || 0) : 0, px = cone > 0 ? Math.tan(cone) / Math.tan(camera.fov * Math.PI / 360) * innerHeight / 2 : 0;
    xhair.style.setProperty('--bl', px.toFixed(1) + 'px'); }
  if (pk) { ammoEl.hidden = false; ammoEl.textContent = pk.id === 'ham' ? `${pk.n} / 4 hits` : `${pk.n} / 4`; ammoEl.classList.toggle('low', pk.n <= 1); ammoEl.classList.remove('rl'); }
  else ammoEl.hidden = !gun || !(G.mag || G.res);
  if (!ammoEl.hidden && !pk) {
    const a = G.one ? (F.ammo ?? 1) + (F.res ?? G.res) : G.mag ? F.ammo ?? G.mag : F.res ?? G.res, rl = !G.one && F.reloadT > 0;
    ammoEl.textContent = rl ? 'Reloading' : G.mag && !G.one ? `${a} / ${F.res ?? G.res}` : `${a}`; ammoEl.classList.toggle('low', !rl && a <= Math.max(1, Math.floor((!G.one && G.mag || G.res) / 4)));
    ammoEl.classList.toggle('rl', rl);
  }
  drawScores(P);
}
const boardEl = document.getElementById('aboard'), boardRows = document.getElementById('aboardRows');
const ESC = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const ORD = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
let scoreKey = '', boardKey = '';
function drawScores(P) {
  const rows = FIGHTERS.map(C => {
    const cid = C === ACTIVE ? S.charId : C.charId, skin = C === ACTIVE ? S.skin : C.skin, sk = (CHARS[cid] || {}).skins || [];
    return { me: C === P, name: C === P ? myName() || 'You' : C.label, k: C.ft.kills || 0, d: C.ft.deaths || 0, t: teamOf(C.slot), icon: (sk[skin | 0] || sk[0] || {}).icon || '' };
  }).sort((a, b) => b.k - a.k || a.d - b.d || b.me - a.me);
  rows.forEach((r, i) => { r.place = i && r.k === rows[i - 1].k && r.d === rows[i - 1].d ? rows[i - 1].place : i + 1; });
  const mi = rows.findIndex(r => r.me), top = mi === 0 ? rows.slice(0, 2) : [rows[0], rows[mi]].filter(Boolean);
  const pill = r => `<span class="as-p${r.me ? ' me' : ''}"><b class="as-pl">${ORD(r.place)}</b>${r.icon ? `<img src="${ESC(r.icon)}" alt="">` : ''}<span class="as-n">${ESC(r.name)}</span><b class="as-k">${r.k}</b></span>`;
  const myT = P ? teamOf(P.slot) : -1, tm = rows.some(r => r.t >= 0);
  const sk = tm ? [0, 1].map(t => `<span class="as-p as-team${myT === t ? ' me' : ''}" style="--tc:${TEAM_COLORS[t]}"><span class="as-n">${TEAM_NAMES[t]}</span><b class="as-k">${CTF.on ? CTF.caps[t] : teamScore(t)}</b><span class="as-of">/ ${CTF.on ? CTF_CAPS : TEAM_KILLS}${CTF.on && CTF.f[t] && CTF.f[t].st ? (CTF.f[t].st === 1 ? ' · flag taken' : ' · flag down') : ''}</span></span>`).join('') : top.map(pill).join('');
  if (sk !== scoreKey) { scoreKey = sk; scoreEl.innerHTML = sk; }
  boardEl.hidden = !S.board;
  if (!S.board) return;
  const bk = rows.map(r => `<tr class="${r.me ? 'me' : ''}"><td class="ab-pl">${ORD(r.place)}</td><td class="ab-ic">${r.icon ? `<img src="${ESC(r.icon)}" alt="">` : ''}</td><td class="ab-n"${r.t >= 0 ? ` style="color:${TEAM_COLORS[r.t]}"` : ''}>${ESC(r.name)}</td><td>${r.k}</td><td>${r.d}</td></tr>`).join('');
  if (bk !== boardKey) { boardKey = bk; boardRows.innerHTML = bk; }
}
