import { S } from '../state.js';
import { SOUNDS_COMMON, ac, sfx, sfxCue, sfxStop } from '../core/audio.js';
import { FT } from './state.js';
import { CHARS } from './registry.js';

export const STAGE_CLEAR = 'victory/melee-stage-clear';
export const SOUND_FILES = () => {
  const out = new Set(Object.values(SOUNDS_COMMON).flat());
  for (const id of [144, 145, 158]) out.add('melee-common/' + id);
  out.add(STAGE_CLEAR); for (const c of Object.values(CHARS)) { if (c.victory) out.add(c.victory); if (c.announce) out.add('narrator/' + c.announce); }
  for (const t of Object.values(CHARS).map(c => c.sounds).filter(t => t && t.dir)) {
    const add = f => out.add(t.dir + '/' + f);
    for (const k of ['grunt', 'damage', 'damageFly', 'die', 'dodge', 'djump', 'jump', 'smash', 'ledge', 'tech', 'charge']) (t[k] || []).forEach(add);
    Object.values(t.moveVoice || {}).flat().forEach(add);
    for (const ev of Object.values(t.moves || {})) ev.forEach(e => Array.isArray(e[1]) ? e[1].forEach(add) : e[1] !== 'smash' && add(e[1]));
    for (const k of ['hold', 'onHit']) Object.values(t[k] || {}).forEach(add);
    for (const k of ['rapid', 'bolt']) if (t[k]) add(t[k]);
    (t.extra || []).forEach(add);
  }
  return [...out];
};
export const CH_SND = () => CHARS[S.charId].sounds || {};
export function charSfx(file, vol = 0.55) { const t = CH_SND(); return file ? sfx([t.dir + '/' + file], vol) : null; }
export function voice(kind, vol = 0.6, cue = false) {
  const t = CH_SND(), list = Array.isArray(kind) ? kind : t[kind] || (kind === 'damageFly' ? t.damage : null);
  if (!list) return;
  vol *= t.voiceVol || 1;
  const h = cue ? sfxCue(list.map(f => t.dir + '/' + f), vol, 1) : sfx(list.map(f => t.dir + '/' + f), vol);
  if (h) { sfxStop(FT.voiceH); FT.voiceH = h; }
}
function fighterHurt(launch) { voice(launch > 0.25 ? 'damageFly' : 'damage'); }
export function swingSfx(hb) {
  const k = hb.snd || 'punch', d = hb.dmg;
  if (CH_SND().melee || (FT.move && FT.move.loop && CH_SND().rapid)) return;
  const key = k === 'kick' ? (d < 9 ? 'kick swing light' : 'kick swing medium') : k === 'sword' ? 'sword swing ' + (d < 6 ? 'light' : d < 13 ? 'medium' : 'strong') : 'swing';
  sfx(SOUNDS_COMMON[key], 0.35 + Math.min(0.3, d / 40), k === 'punch' ? 1.1 - Math.min(0.25, d / 60) : 1);
}
function gruntChance(n, m) {
  if (m.loop || n === 'pummel') return 0;
  if (m.throw || /smash/.test(n)) return 1;
  if (m.special) return 0.8;
  if (m.grab) return 0.25;
  if (n.startsWith('jab')) return 0.2;
  return m.air ? 0.5 : 0.45;
}
let rapidT = -9;
export function moveSoundStart(n, m) {
  sfxStop(FT.cutSnd); FT.cutSnd = null; FT.sndKey = null;
  m.onHitSnd = (CH_SND().onHit || {})[n.replace(/Air$/, '')] || null;
  const t = CH_SND();
  if (t.melee) {
    const ev = (t.moves || {})[n] || (t.moves || {})[n.replace(/Air$/, '')] || [];
    if (t.grunt && !ev.some(e => e[2] === 2 || e[2] === 6) && Math.random() < (m.grunt ?? gruntChance(n, m))) voice('grunt', 0.55);
    return;
  }
  if (m.loop) { const t = CH_SND(); if (t.rapid && ac && ac.currentTime - rapidT > 0.55) { rapidT = ac.currentTime; charSfx(t.rapid, 0.5); } return; }
  const mv = (CH_SND().moveVoice || {})[n] || (CH_SND().moveVoice || {})[n.replace(/Air$/, '')];
  if (mv) voice(mv, 0.6); else if (Math.random() < gruntChance(n, m)) voice('grunt', 0.55);
}
function meleeSfx(files, beh) {
  if (files === 'smash') return voice('smash');
  if (beh === 2 || beh === 6) return voice(files);
  const t = CH_SND(), h = sfx(files.map(f => t.dir + '/' + f), 0.6);
  if (beh && h) { const slot = FT.sndSlot || (FT.sndSlot = {}); sfxStop(slot[beh]); slot[beh] = h; }
}
export function fighterSounds() {
  const t = CH_SND(), m = FT.move, inMove = m && (FT.state === 'attack' || FT.state === 'aerial');
  if (FT.state !== FT.vState) {
    const was = FT.vState; FT.vState = FT.state;
    if (t.dodge && (FT.state === 'roll' || FT.state === 'spotdodge' || FT.state === 'airdodge') && was !== 'jumpsquat') voice('dodge', 0.55);
  }
  if (!inMove && FT.chgSnd) { sfxStop(FT.chgSnd); FT.chgSnd = null; }
  if (!inMove) { if (FT.cutSnd) { sfxStop(FT.cutSnd); FT.cutSnd = null; } }
  else {
    const n = FT.moveName, base = n.replace(/Air$/, '');
    const hold = t.hold && t.hold[base];
    if (hold && FT.hold && FT.t % 16 === 0) charSfx(hold, 0.45);
    if (FT.hold) for (const [f, files] of (t.moves || {})[m.clip + '_charge'] || []) { if (f === FT.charge) { sfxStop(FT.chgSnd); FT.chgSnd = sfx(files.map(x => t.dir + '/' + x), 0.8); } }
    else if (FT.chgSnd) { sfxStop(FT.chgSnd); FT.chgSnd = null; }
    const key = n + ':' + FT.f;
    if (FT.sndKey !== key) {
      FT.sndKey = key;
      if (m.charge && FT.f === m.charge && FT.hold) sfx(SOUNDS_COMMON.smashStart, 0.4);
      if (m.swingSfx) for (const [f, files, rate, vol] of m.swingSfx) if (f === FT.f) sfx(files, vol, rate);
      const evs = (t.moves || {})[n] || (t.moves || {})[base] || (m.sndAs && (t.moves || {})[m.sndAs]) || [];
      for (const [f, file, cut] of evs) if ((m.clipG ? m.clipG(f) : f) === FT.f) {
        if (t.melee) { meleeSfx(file, cut); continue; }
        if (FT.cutSnd) { sfxStop(FT.cutSnd); FT.cutSnd = null; }
        const h = charSfx(file, 0.6);
        if (cut) FT.cutSnd = h;
      }
    }
  }
  if (FT.grounded && (FT.state === 'walk' || FT.state === 'run' || FT.state === 'dash')) {
    const step = Math.floor(FT.phase * (S.LOOK.pk || 1) / Math.PI);
    if (step !== FT.stepN) { FT.stepN = step; sfx(SOUNDS_COMMON[t.step || 'step medium'], FT.state === 'walk' ? 0.18 : 0.3); }
  }
}
