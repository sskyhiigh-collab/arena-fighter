export const BOT_NAMES = [
  'Fires in Spurts', 'the ufo on fourside', 'Weegee',
  'shouldve teched',
  'L+R+A+Start',
  '20XX', 'HappyFeet', 'Johns', 'NoJohns', 'RoysOurBoy', 'DasKoo', 'TheKid', 'TheBuster',
  'ScorpionMaster', 'evidence.zip', 'RespectYourElders',
  'PlupClub', 'LOL_M2K', 'doctor pee pee', 'Bobby Scar', "People's Champ", 'UnplugYourController',
  'H2YL', 'MYDICKHURTS', 'K Word',
];
const ONLY_WEIGHT = 2;
const ONLY = [
  { id: 'falcon', names: ['Isai', 'Bond', 'Wizzyfan109', 'Darkrain', 'Tricky', 'papa johns'] },
  { id: 'fox', names: ['Dokie', 'my b', 'that aint falco'] },
  { id: 'fox', skin: 'Default', names: ['Zumper', 'BigLeff'] },
  { id: 'jigglypuff', skin: 'Green', names: ['Hungrybox'] },
  { id: 'marth', skin: 'Red', names: ['Ken', 'DontTestMe', 'In Apoplexia', 'Ninkendo'] },
  { id: 'marth', names: ['Chris Best', 'net1234'] },
  { id: 'falco', skin: 'Red', names: ['C9_Mang0'] },
  { id: 'falco', names: ['Ludvix'] },
];
export function botName(taken, id, skinName) {
  const own = [].concat(...ONLY.filter(o => o.id === id && (!o.skin || o.skin === skinName)).map(o => o.names));
  const pool = BOT_NAMES.concat(...Array(ONLY_WEIGHT).fill(own));
  const free = pool.filter(n => !taken.includes(n)), from = free.length ? free : pool;
  return from[(Math.random() * from.length) | 0];
}
