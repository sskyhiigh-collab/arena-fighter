import { FT } from './state.js';
import { S } from '../state.js';
import { colStart, colNewAction } from './colanim.js';
import { trailSet, trailStop } from './swordtrail.js';
import { ultFxReset, ultMoveFx } from './ultfx.js';
import { scriptGfx, efPreload, throwFlag1, stateFx, flagFx } from './efspawn.js';

export const cmdVar = n => FT['cmd' + n] || 0;
const clearGroups = () => { for (let g = 1; g < 7; g++) if (FT['evM' + g]) FT['evM' + g] = 0; };
export function resetEvents() { ultFxReset(); efPreload(S.charId); colNewAction(); trailStop(); FT.cmd0 = FT.cmd1 = FT.cmd2 = FT.cmd3 = 0; FT.evBody = 0; FT.evHide = 0; FT.evMs = 0; FT.evThrow = 0; FT.evTf1 = 0; clearGroups(); }
export function moveEvents() {
  if (FT.fxPend) { const n = FT.fxPend; FT.fxPend = 0; stateFx(S.charId, n, FT.f, FT.fxAng); }
  if (!(FT.state === 'attack' || FT.state === 'aerial') || !FT.move) {
    if (FT.evBody || FT.evHide || FT.evMs) { FT.evBody = 0; FT.evHide = 0; FT.evMs = 0; }
    if (FT.ufxF !== -1) ultFxReset();
    colNewAction(); trailStop();
    clearGroups();
    return;
  }
  ultMoveFx();
  const ev = FT.move.ev; if (!ev) return;
  for (const e of ev) {
    if (e[0] !== FT.f) continue;
    switch (e[1]) {
      case 'flag': FT['cmd' + e[2]] = e[3]; flagFx(S.charId, FT.move.name, e[2], e[3]); break;
      case 'body': FT.evBody = e[2]; break;
      case 'model': if (e[2] === 0) FT.evMs = e[3]; else FT['evM' + e[2]] = e[3] + 2; break;
      case 'revert': FT.evMs = 0; clearGroups(); break;
      case 'hide': FT.evHide = e[2] ? 1 : 0; break;
      case 'throw': FT.evThrow = 1; break;
      case 'tf1': if (!FT.evTf1) { FT.evTf1 = 1; throwFlag1(S.charId, FT.move.name); } break;
      case 'color': colStart(e[2], e[3]); break;
      case 'trail': trailSet(e[2]); break;
      case 'gfx': scriptGfx(e); if (FT.move.onGfx) FT.move.onGfx(e); break;
    }
  }
}
