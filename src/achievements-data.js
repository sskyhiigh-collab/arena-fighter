export const ACH_GENERIC = [
  { id: 'win', name: 'Top Scorer', text: 'Top score in 3 matches', goal: 3 },
  { id: 'dom', name: 'Dominator', text: 'Dominate a player', goal: 1 },
];

export const ACH_OWN = {
  falcon: { name: 'Show Me Your Moves', text: 'K.O. a player with a Falcon Punch', kill: h => /^nspecial/.test(h) },
  fox: { name: "Can't Let You Do That", text: 'K.O. a player with their own shot, sent back by your Reflector', kill: h => h === 'reflect' },
  falco: { name: 'Personal Space', text: "K.O. a player with the Reflector's hit", kill: h => /^dspecial/.test(h) },
  marth: { name: 'Tipper', text: 'K.O. a player with a tipper hit', kill: h => h.endsWith('*') },
  dk: { name: 'Leader of the Bunch', text: 'Get 5 or more K.O.s in a match with ONLY the Coconut Gun (no melee K.O.s)', end: M => M.gun >= 5 && M.other === 0 },
  luigi: { name: 'Misfire', text: 'K.O. a player with a misfired Green Missile', kill: h => h === 'sspecial3' },
  pluto: { name: "Hero's Bow", text: 'K.O. 3 players with arrows in one match', match: M => (M.by.arrow || 0) >= 3 },
  jigglypuff: { name: 'Lullaby', text: 'K.O. a player with Rest', kill: h => /^dspecial/.test(h) },
  samus: { name: 'Full Charge', text: 'K.O. a player with a fully charged Charge Shot', kill: h => h === 'chargeFull' },
  sheik: { name: 'Shadow Folk', text: "K.O. a player with Vanish's blast", kill: h => /^uspecial/.test(h) },
  pikachu: { name: 'Thunderstruck', text: 'K.O. a player with Thunder', kill: h => /^dspecial/.test(h) },
  mario: { name: 'Wahoo!', text: 'K.O. a player with Super Jump Punch', kill: h => /^uspecial/.test(h) },
  ganondorf: { name: 'Warlock', text: 'K.O. a player with Warlock Punch', kill: h => /^nspecial/.test(h) },
  ness: { name: 'PK Thunder', text: 'K.O. a player with PK Thunder 2', kill: h => /^uspecial/.test(h) },
  peach: { name: 'Turnip', text: 'K.O. a player with a turnip', kill: h => /^dspecial/.test(h) },
};

export const ACH_SKINS = {
  dk: { code: 'Funky', name: 'Funky Kong', color: 0x3a8fd8 },
  falcon: { code: 'Shirtless', name: 'Shirtless Falcon', color: 0xd8a070 },
  ganondorf: { code: 'Phantom', name: 'Phantom Ganon', color: 0x2c3a5a },
  luigi: { code: 'MrL', name: 'Mr. L', color: 0x1e2a1e },
};
