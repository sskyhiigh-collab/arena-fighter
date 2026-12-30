import { CHARS } from './registry.js';
import { S } from '../state.js';
import { v1, wrap } from '../core/util.js';
import { SOUNDS_COMMON, sfx } from '../core/audio.js';
import { voice } from './sounds.js';
import { BUF, IN, held, took } from '../core/input.js';
import { fallWithLaunch, launchVY } from './melee.js';
import { WD_FRIC, CUR, FT, faceTarget, friction, fwdX, fwdZ, groundDrive, hsp, rotateVel, say, setState, turnToward } from './state.js';
import { grabRelease, heldPos, pummelHit, tryGrab } from './grabs.js';
import { NET } from '../net/net.js';
import { lockTarget } from './targets.js';
import { ACTIVE, FIGHTERS } from './context.js';
import { AIM } from '../core/controllers.js';
import { upbReverse, airActions, airDrift, dashStart, gravity, startMove, startRoll, tryGroundAttack, tryJump, tryShield, wavedash } from './actions.js';
import { DM } from './dummy.js';
import { TECH_IN_T, clipLen, clipStep, clipTravel, djRise, rootMotion } from './clips.js';
import { climbTick, downTick, ledgeTick, tryLedge } from './recovery.js';
import { groundAt } from '../world/collision.js';
const TECH_ROLL_K = 2;
const TECH_ROLL_K_ARENA = 2, TECH_ROLL_T = 26, TECH_AFTER = 6;
function getupRollK(clip) {
  const own = clipTravel(clip), tech = clipTravel('tech_roll_' + (clip.includes('_back') ? 'back' : 'forward'));
  return own > 0.2 && tech > 0.2 ? tech * TECH_ROLL_K_ARENA / own : 1;
}
const TECH_KEEP = 0.8;
import { arenaWdK, arenaStunDrift, arenaAirCancel, arenaAirMove, arenaAttack, arenaCancel, arenaDrive, arenaLogic, arenaLunge, arenaMobile, arenaDashAtk } from '../arena/arena.js';
import { sysFx, footFx } from './ultfx.js';
const CARRY_HOLD = 480, CARRY_MASH = 11, CARRY_MIN = 120;

function pummel() {
  pummelHit(S.MOVES.pummel.dmg); S.hitstop = 4; sfx(SOUNDS_COMMON['punch hit light'], 0.5);
  v1.copy(heldPos()).y += 0.9; sysFx('sys_hit_normal', v1, { s: 0.5 });
}
export function stateLogic() {
  const f = FT.f;
  if (S.arena && arenaLogic()) return;
  switch (FT.state) {
    case 'idle': {
      const sliding = FT.slideT > 0 && hsp() > 0.02;
      friction(sliding ? S.FA.friction * WD_FRIC : S.FA.friction);
      if (tryJump() || tryShield() || tryGroundAttack('idle')) break;
      if (held('crouch')) { setState('crouch'); break; }
      if (IN.mag < 0.25) FT.slideHold = false;
      if (sliding && FT.slideHold) break;
      if (IN.mag > 0.25) {
        const d = Math.abs(wrap(IN.ang - FT.yaw));
        if (held('walk')) setState('walk');
        else if (d > 1.75) { FT.turnTo = IN.ang; setState('turn'); }
        else { FT.yaw = IN.ang; dashStart(); }
      }
      break;
    }
    case 'turn': {
      friction(S.FA.friction);
      if (tryJump() || tryGroundAttack('idle')) break;
      FT.yaw += wrap(FT.turnTo - FT.yaw) * 0.5;
      if (f >= 3) {
        FT.yaw = FT.turnTo;
        if (IN.mag > 0.25 && !held('walk')) { FT.yaw = IN.ang; dashStart(); } else setState(IN.mag > 0.25 ? 'walk' : 'idle');
      }
      break;
    }
    case 'walk': {
      if (tryJump() || tryShield() || tryGroundAttack('walk')) break;
      if (held('crouch')) { setState('crouch'); break; }
      if (IN.mag < 0.25) { setState('idle'); break; }
      if (!held('walk')) { FT.yaw = IN.ang; dashStart(); break; }
      turnToward(IN.ang, 0.2);
      groundDrive(S.FA.walkMax * Math.min(1, IN.mag / 0.75), S.FA.walkAccel);
      FT.phase += hsp() * Math.PI * 2 / 1.1;
      break;
    }
    case 'dash': {
      if (tryJump() || tryShield() || tryGroundAttack('dash')) break;
      if (held('crouch')) { setState('crouch'); break; }
      if (IN.mag > 0.25 && Math.abs(wrap(IN.ang - FT.yaw)) > 2.0) { FT.yaw = IN.ang; dashStart(); break; }
      if (IN.mag > 0.25) { turnToward(IN.ang, 0.12); groundDrive(S.FA.dashMax, S.FA.runAccel * 1.5); } else friction(S.FA.friction);
      FT.phase += hsp() * Math.PI * 2 / 2.4;
      if (f >= S.FA.dashFrames) setState(IN.mag > 0.25 ? 'run' : 'idle');
      break;
    }
    case 'run': {
      if (tryJump() || tryShield() || tryGroundAttack('run')) break;
      if (held('crouch')) { setState('crouch'); break; }
      if (IN.mag < 0.25) { FT.skidTurn = false; setState('skid'); sfx(SOUNDS_COMMON.dashStop, 0.4); break; }
      if (Math.abs(wrap(IN.ang - FT.yaw)) > 2.1) { FT.skidTurn = true; setState('skid'); sfx(SOUNDS_COMMON.dashStop, 0.4); break; }
      rotateVel(turnToward(IN.ang, 0.085));
      groundDrive(S.FA.runMax * Math.max(0.6, IN.mag), S.FA.runAccel);
      FT.phase += hsp() * Math.PI * 2 / 2.6;
      break;
    }
    case 'skid': {
      if (tryJump()) break;
      friction(S.FA.friction * 2);
      if (f === 4 || f === 7) footFx('sys_turn_smoke', 1, true);
      if (f >= (FT.skidTurn ? 14 : 10)) {
        if (FT.skidTurn && IN.mag > 0.25) { FT.yaw = IN.ang; setState('run'); FT.vel.x = fwdX() * S.FA.dashInit * 0.8; FT.vel.z = fwdZ() * S.FA.dashInit * 0.8; }
        else setState('idle');
      }
      break;
    }
    case 'crouch': {
      friction(S.FA.friction);
      if (tryJump() || tryGroundAttack('crouch')) break;
      if (!held('crouch')) setState('idle');
      break;
    }
    case 'jumpsquat': {
      friction(S.FA.friction * 0.5);
      if (took('shield') || held('shield')) { wavedash(); break; }
      if (tryGrab('idle')) break;
      if (S.d2 && (BUF.usmash > 0 || BUF.spec > 0 && held('upMod')) && tryGroundAttack('idle')) break;
      if (f >= S.FA.jumpSquat) {
        FT.vel.y = held('jump') ? S.FA.fullHop : S.FA.shortHop;
        FT.vel.x = FT.vel.x * 0.85 + IN.x * S.FA.jumpH; FT.vel.z = FT.vel.z * 0.85 + IN.z * S.FA.jumpH;
        const s = hsp(); if (s > S.FA.jumpHMax) { FT.vel.x *= S.FA.jumpHMax / s; FT.vel.z *= S.FA.jumpHMax / s; }
        FT.grounded = false; FT.jumps = S.FA.maxJumps - 1; FT.ff = false;
        setState('air'); FT.airAnim = 'jump'; FT.airF = 0;
        footFx('sys_landing_smoke_s'); sfx(SOUNDS_COMMON.jump, 0.4); voice('jump', 0.5);
      }
      break;
    }
    case 'air': {
      if (tryLedge()) break;
      if (FT.airAnim === 'tumble' && took('shield')) { FT.techAt = FT.t; airDrift(1); gravity(); break; }
      { const oa = CHARS[S.charId].onAir; if (oa && oa()) break; }
      if (airActions()) break;
      airDrift(1); if (!djRise()) gravity();
      break;
    }
    case 'aerial': {
      const m = FT.move;
      upbReverse();
      if (m.charge && f === m.charge && held(m.chargeKey) && FT.charge < (m.chargeMax || 60)) { FT.charge++; FT.hold = true; }
      if (m.nextSpec && f >= m.nextSpec[1] && f <= m.nextSpec[2] && took('spec')) { BUF.ab1 = BUF.ab2 = BUF.ab3 = BUF.ab4 = 0; startMove(m.nextSpec[0]); break; }
      if (m.helpless && tryLedge()) break;
      if (!m.helpless && !FT.moveName?.startsWith('uspecial') && f >= (S.arena && m.arenaIasa || m.iasa) && (S.arena ? arenaAirCancel() : airActions())) break;
      if (took('crouch') && FT.ff) FT.hf = true;
      BUF.shield = 0;
      if (m.shots && m.fire && !FT.hold && m.shots.includes(f)) m.fire(f);
      const rm = rootMotion(m, f);
      if (!(m.tick && m.tick(f, rm))) { if (!(rm & 1)) { if (S.arena) arenaAirMove(m.mobK ?? 1); else airDrift(1); } if (!(rm & 2)) gravity(); }
      if (S.arena) arenaLunge(f);
      if (FT.state === 'aerial' && FT.move === m && f >= m.total) {
        const n = m.then && m.then();
        if (n) startMove(n);
        else if (FT.grounded) { setState('land'); FT.lag = m.helpless ? m.landLag || 10 : S.FA.landLag; FT.landClip = 'land'; FT.landFit = false; }
        else { setState(m.helpless ? 'fallspecial' : 'air'); FT.helpClip = m.helpClip || null; FT.helpLag = m.helpLag || 0; FT.airAnim = 'fall'; FT.airF = 99; }
      }
      break;
    }
    case 'airdodge': {
      if (f > 3) FT.vel.multiplyScalar(0.9);
      if (f >= 30) { setState('fallspecial'); FT.helpClip = null; FT.helpLag = 0; }
      break;
    }
    case 'fallspecial': {
      if (FT.grounded) { setState('land'); FT.lag = FT.helpLag || 10; FT.landClip = 'land'; FT.landFit = false; break; }
      if (tryLedge()) break;
      { const fs = CHARS[S.charId].onFallSpecial; if (fs && fs()) break; }
      airDrift(0.6); gravity();
      break;
    }
    case 'land': {
      friction(FT.slideT > 0 ? S.FA.friction * WD_FRIC : S.FA.friction);
      if (f >= FT.lag) setState('idle');
      break;
    }
    case 'shield': {
      friction(S.FA.friction);
      FT.shield = Math.max(0, FT.shield - 0.14);
      if (FT.sstun > 0) { FT.sstun--; break; }
      if (tryJump()) break;
      if (took('grab')) { if (FT.lock && IN.mag < 0.3) faceTarget(); startMove('grab'); break; }
      if (took('crouch') || took('down')) {
        const g = groundAt(FT.pos.x, FT.pos.z, FT.pos.y + 0.3, FT.pos.y - 0.3);
        if (g && g.soft) {
          FT.dropT = 14; FT.pos.y -= 0.05; FT.grounded = false; FT.vel.y = 0; FT.jumps = S.FA.maxJumps;
          setState('air'); FT.airAnim = 'fall'; FT.airF = 99; say('Shield drop'); break;
        }
        if (f >= 2) { setState('spotdodge'); break; }
      }
      if (IN.mag < 0.3) FT.shieldStick = false;
      if (f >= 2 && IN.mag > 0.7 && !FT.shieldStick) { startRoll(); break; }
      if (!held('shield')) { setState('land'); FT.lag = 7; FT.landClip = 'shield_end'; FT.landFit = false; }
      break;
    }
    case 'roll': {
      if (FT.rollClip && clipLen(FT.rollClip)) {
        const tech = FT.rollClip.startsWith('tech_roll_'), at = tech && S.arena, L = clipLen(FT.rollClip), sp = at ? L / TECH_ROLL_T : 1;
        const d = clipStep(FT.rollClip, f * sp, undefined, sp), k = !tech ? (S.arena ? getupRollK(FT.rollClip) : 1) : at ? TECH_ROLL_K_ARENA : TECH_ROLL_K; FT.vel.x = d[0] * k; FT.vel.z = d[1] * k;
        FT.rollSp = sp; if (at) FT.techD = (FT.techD || 0) + Math.hypot(FT.vel.x, FT.vel.z);
        if (f * sp >= L) {
          FT.rollClip = null; FT.rollSp = 1;
          if (at) {
            const v = (FT.techD || 0) / Math.max(1, f) * TECH_KEEP; FT.techD = 0;
            FT.inv = Math.max(FT.inv || 0, TECH_AFTER); FT.vel.x = Math.sin(FT.rollDir) * v; FT.vel.z = Math.cos(FT.rollDir) * v;
            setState(v > 0.02 ? 'run' : 'idle');
          } else setState('idle');
        }
        break;
      }
      const sp = (f < 2 ? 0.06 : f <= 15 ? 0.04 + 0.285 * Math.sin((f - 1) / 15 * Math.PI) : 0) * (S.arena ? 1.6 : 1);
      if (sp > 0) { FT.vel.x = Math.sin(FT.rollDir) * sp; FT.vel.z = Math.cos(FT.rollDir) * sp; } else friction(S.FA.friction * 3);
      if (f === 16) { const L = lockTarget().pos, end = FT.lock ? Math.atan2(L.x - FT.pos.x, L.z - FT.pos.z) : FT.rollEnd; CUR.spin += wrap(FT.yaw - end); FT.yaw = end; }
      if (f >= 24) setState('idle');
      break;
    }
    case 'spotdodge': {
      friction(S.FA.friction * 2);
      if (f >= 26) setState(held('shield') ? 'shield' : 'idle');
      break;
    }
    case 'carry': {
      FT.carryT++;
      if (FT.carryT === 1) FT.carryLeft = CARRY_HOLD;
      if (--FT.carryLeft <= 0 && FT.carryT >= CARRY_MIN) { grabRelease(); break; }
      if (!FT.grounded) { airDrift(0.6); gravity(); break; }
      if (IN.mag > 0.25) { turnToward(IN.ang, 0.15); groundDrive(S.FA.walkMax * 0.8, S.FA.walkAccel); FT.phase += hsp() * Math.PI * 2 / 1.1; } else friction(S.FA.friction);
      const atk = took('atk'), aim = AIM.t > 0;
      let n = null;
      if (took('up') || took('usmash') || atk && held('upMod')) n = 'uthrow';
      else if (took('down') || took('dsmash') || took('crouch') || atk && held('downMod')) n = 'dthrow';
      else if (took('smash') || took('grab') || atk) {
        const ang = aim ? AIM.ang : IN.ang, mag = aim ? 1 : IN.mag;
        n = mag > 0.3 && Math.abs(wrap(ang - FT.yaw)) > 1.95 ? 'bthrow' : 'cthrow';
        if (FT.lock && n === 'cthrow') faceTarget();
        AIM.t = 0;
      }
      if (n && n !== 'cthrow' && S.MOVES['c' + n]) n = 'c' + n;
      if (n) startMove(n);
      break;
    }
    case 'hold': {
      friction(S.FA.friction);
      if (FT.pf > 0) { FT.pf--; if (FT.pmAt && FT.pf === FT.pmAt) pummel(); break; }
      let n = null;
      const atk = took('atk'), aim = AIM.t > 0;
      if (took('up') || took('usmash') || atk && held('upMod')) n = 'uthrow';
      else if (took('down') || took('crouch') || took('dsmash') || atk && held('downMod')) n = 'dthrow';
      else if (took('smash') || aim && atk) {
        const ang = aim ? AIM.ang : IN.ang, mag = aim ? 1 : IN.mag;
        if (mag > 0.3 && Math.abs(wrap(ang - FT.yaw)) > 1.95) n = 'bthrow';
        else { if (mag > 0.3) FT.yaw = ang; n = 'fthrow'; }
        AIM.t = 0;
      } else if (atk) {
        const P = S.MOVES.pummel;
        FT.pf = FT.pmN = P.total || 14; FT.pmAt = (P.hitF || 1) > 1 ? FT.pf - P.hitF + 1 : 0;
        if (!FT.pmAt) pummel();
      }
      if (n) { startMove(n); break; }
      if (f >= FT.holdT) grabRelease();
      break;
    }
    case 'ledge': ledgeTick(f); break;
    case 'ledgeClimb': climbTick(f); break;
    case 'down': downTick(f); break;
    case 'tech': friction(S.FA.friction * 2); if (f >= (S.arena ? TECH_IN_T : 26)) setState('idle'); break;
    case 'getup': friction(S.FA.friction * 2); if (f >= 30) setState('idle'); break;
    case 'downHit': friction(S.FA.friction * 2); if (f >= Math.max(14, clipLen('knockdown_hit' + (FT.downU ? '_up' : '_down')))) { FT.resetUp = true; setState('getup'); } break;
    case 'hitstun': {
      if (took('shield')) FT.techAt = FT.t;
      if (FT.sleep && (took('atk') || took('spec') || took('jump') || took('shield'))) FT.stun -= 6;
      if (S.arena) arenaStunDrift();
      if (FT.grounded) friction(S.FA.friction * 2);
      else { FT.vel.y = fallWithLaunch(FT.vel.y, launchVY(FT.kbDir, FT.kbN), S.FA.gravity, S.FA.terminal); if (!FT.mel) { FT.vel.x *= 0.985; FT.vel.z *= 0.985; } }
      if (--FT.stun <= 0) { FT.sleep = false; setState(FT.grounded ? 'idle' : 'air'); FT.airAnim = FT.tumble && !S.arena ? 'tumble' : 'fall'; FT.airF = 99; }
      break;
    }
    case 'victory': friction(S.FA.friction); break;
    case 'grabbed': {
      FT.vel.set(0, 0, 0);
      const me = ACTIVE, H = FIGHTERS.find(c => c !== me && c.slot === FT.grabBy);
      if (FT.pumT > 0) FT.pumT--;
      if (H && H.grip.P === me) {
        FT.pos.copy(H.grip.gp); FT.yaw = H.ft.yaw + Math.PI; FT.grabMiss = 0;
        { const m = H.ft.move, a = m && m.heldAs && m.heldAs(H.ft); FT.heldC = a ? a.c : null; if (a) { FT.heldT = a.t; if (a.turn) FT.yaw = H.ft.yaw; } }
        const th = H.ft.move && H.ft.move.throw; if (S.arena && th && th.a === 270 && took('dodge')) FT.techAt = FT.t;
        const j = took('jump');
        if (j || took('atk') || took('spec') || took('shield') || took('grab')) { if (H.ft.state === 'carry') H.ft.carryLeft -= CARRY_MASH; else if (H.ft.holdT) H.ft.holdT -= 3; FT.mashJ = j; }
      }
      else if (++FT.grabMiss > 20) { FT.grounded = false; setState('air'); }
      break;
    }
    case 'attack': {
      const m = FT.move;
      upbReverse();
      if (m.charge && f === m.charge && held(m.chargeKey) && FT.charge < (m.chargeMax || 60)) { FT.charge++; FT.hold = true; }
      if (m.storable && FT.hold && took('shield')) { FT.stored = FT.charge; setState('idle'); say('Charge stored'); break; }
      if (m.nextSpec && f >= m.nextSpec[1] && f <= m.nextSpec[2] && took('spec')) { BUF.ab1 = BUF.ab2 = BUF.ab3 = BUF.ab4 = 0; startMove(m.nextSpec[0]); break; }
      if (m.shots && m.fire && !FT.hold && m.shots.includes(f)) m.fire(f);
      const da = S.arena && FT.grounded && FT.moveName === 'dashattack';
      const mob = !da && arenaMobile(), rm = mob || da ? 0 : rootMotion(m, f);
      const wd = FT.wdVx || FT.wdVz; if (wd) { FT.vel.x -= FT.wdVx; FT.vel.z -= FT.wdVz; }
      if (da) arenaDashAtk(m, f);
      else if (!(m.tick && m.tick(f, rm)) && !(rm & 1)) { if (mob) arenaDrive(m.mobK ?? (/grab$/.test(FT.moveName || '') ? 1 : 0.9), true); else friction(S.FA.friction * (m.fric ?? 1)); }
      if (wd) {
        FT.vel.x += FT.wdVx; FT.vel.z += FT.wdVz;
        const s = Math.hypot(FT.wdVx, FT.wdVz), ns = Math.max(0, s - S.FA.friction * WD_FRIC * (S.arena ? arenaWdK() : 1));
        FT.wdVx *= ns / s; FT.wdVz *= ns / s;
      }
      if (S.arena) arenaLunge(f);
      if (FT.state !== 'attack' || FT.move !== m) break;
      if (S.arena && arenaAttack(m, f)) break;
      if (m.next && f >= m.next[1] && f <= m.next[2] && took('atk')) { startMove(m.next[0]); break; }
      if (!S.arena && m.rapid && f >= m.rapid && held('atk')) { startMove('rapidA'); break; }
      if (m.loop && f >= m.total) { if (held(m.loopKey || 'atk')) startMove(m.loop); else if (m.loopEnd) startMove(m.loopEnd); else setState('idle'); break; }
      if (m.then && f >= m.total) { const n = m.then(); if (n) { startMove(n); break; } }
      if (m.helpless) {   }
      else if (S.arena && f >= (m.arenaIasa || m.iasa)) { if (arenaCancel(m)) break; }
      else if (f >= m.iasa) {
        if (tryJump() || tryShield() || tryGroundAttack('idle')) break;
        if (!m.keepStick && (IN.mag > 0.25 || held('crouch'))) { setState('idle'); break; }
      }
      if (f >= m.total && !m.helpless && !FT.grounded) { setState('air'); FT.airAnim = 'fall'; FT.airF = 99; break; }
      if (f >= m.total) { setState(m.helpless ? 'fallspecial' : held('crouch') ? 'crouch' : 'idle'); FT.helpClip = m.helpClip || null; FT.helpLag = m.helpLag || 0; }
      break;
    }
  }
}
