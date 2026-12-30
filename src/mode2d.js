import { S } from './state.js';
import { STAGE_G } from './world/stage.js';
import { STAGE2_G } from './world/stage2d.js';

const keysF = document.getElementById('keysFighter'), keys2 = document.getElementById('keys2D');
export function set2D(on) {
  S.d2 = on; S.lockOn = false;
  STAGE2_G.visible = on; STAGE_G.visible = !on && !S.arena;
  if (!S.arena) { keysF.hidden = on; keys2.hidden = !on; } else keys2.hidden = true;
}
