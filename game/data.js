// Realm of Valor — original heroes, enemies and campaign.
// Roles: tank, warrior, mage, healer, archer, support.

const HEROES = {
  bram:    { name: 'Bram Ironward',   role: 'tank',    rarity: 'common', color: '#7a8aa0', glyph: '🛡️', hp: 1400, atk: 70,  armor: 60, speed: 90,  skill: { name: 'Bulwark',        type: 'shield_team', power: 0.6, desc: 'Shields all allies for 60% of his attack ×4.' } },
  kesh:    { name: 'Kesh Duneblade',  role: 'warrior', rarity: 'common', color: '#c8843a', glyph: '⚔️', hp: 900,  atk: 120, armor: 30, speed: 110, skill: { name: 'Sandstorm Cut',  type: 'aoe',         power: 1.4, desc: 'Slashes all enemies for 140% attack.' } },
  lyra:    { name: 'Lyra Embersong',  role: 'mage',    rarity: 'rare',   color: '#e0533a', glyph: '🔥', hp: 650,  atk: 165, armor: 12, speed: 105, skill: { name: 'Cinder Rain',    type: 'aoe',         power: 1.8, desc: 'Burns all enemies for 180% attack.' } },
  oriel:   { name: 'Oriel Dawnmend',  role: 'healer',  rarity: 'rare',   color: '#f2d25c', glyph: '✨', hp: 720,  atk: 90,  armor: 18, speed: 100, skill: { name: 'Sunrise Hymn',   type: 'heal_team',   power: 2.2, desc: 'Heals all allies for 220% attack.' } },
  fen:     { name: 'Fen Quickarrow',  role: 'archer',  rarity: 'common', color: '#4d9a5a', glyph: '🏹', hp: 700,  atk: 135, armor: 15, speed: 125, skill: { name: 'Piercing Volley', type: 'snipe',      power: 2.6, desc: 'Hits the weakest enemy for 260% attack.' } },
  mirelle: { name: 'Mirelle Frostveil', role: 'mage',  rarity: 'epic',   color: '#5aa8e0', glyph: '❄️', hp: 700,  atk: 175, armor: 14, speed: 102, skill: { name: 'Glacier Bloom',  type: 'aoe_slow',    power: 1.6, desc: 'Freezes all enemies for 160% attack and slows them.' } },
  tor:     { name: 'Tor Stonehide',   role: 'tank',    rarity: 'rare',   color: '#8b6b4a', glyph: '🪨', hp: 1650, atk: 65,  armor: 75, speed: 80,  skill: { name: 'Earthen Taunt',  type: 'self_shield', power: 2.0, desc: 'Raises a huge shield on himself (200% attack ×5).' } },
  sable:   { name: 'Sable Nightveil', role: 'warrior', rarity: 'epic',   color: '#6a4a9a', glyph: '🗡️', hp: 850,  atk: 160, armor: 25, speed: 130, skill: { name: 'Shadow Execution', type: 'snipe',    power: 3.0, desc: 'Strikes the weakest enemy for 300% attack.' } },
  wren:    { name: 'Wren Brightleaf', role: 'support', rarity: 'common', color: '#79c26b', glyph: '🍃', hp: 760,  atk: 85,  armor: 20, speed: 115, skill: { name: 'Verdant Rally',  type: 'buff_team',   power: 0.25, desc: 'Raises all allies\' attack by 25%.' } },
  goran:   { name: 'Goran Thunderfist', role: 'warrior', rarity: 'rare', color: '#d8b43a', glyph: '⚡', hp: 1000, atk: 130, armor: 35, speed: 98,  skill: { name: 'Storm Hammer',   type: 'aoe',         power: 1.5, desc: 'Lightning hits all enemies for 150% attack.' } },
  ysolde:  { name: 'Ysolde Moonpetal', role: 'healer', rarity: 'epic',   color: '#b98be0', glyph: '🌙', hp: 780,  atk: 100, armor: 20, speed: 108, skill: { name: 'Lunar Grace',    type: 'heal_team',   power: 2.8, desc: 'Heals all allies for 280% attack.' } },
  arkos:   { name: 'Arkos the Unbroken', role: 'tank', rarity: 'legendary', color: '#e0a040', glyph: '👑', hp: 2100, atk: 95, armor: 90, speed: 88, skill: { name: 'Last Stand',   type: 'shield_team', power: 1.2, desc: 'Shields all allies for 120% attack ×4.' } },
  kira:    { name: 'Kira Frostarrow', role: 'archer',  rarity: 'epic',   color: '#8fd4ff', glyph: '❄️', hp: 760,  atk: 170, armor: 16, speed: 132, skill: { name: 'Blizzard Volley', type: 'aoe_slow',   power: 1.7, desc: 'Icy arrows hit all enemies for 170% attack and slow them.' } },
  bjorn:   { name: 'Bjorn Iceshield', role: 'tank',    rarity: 'rare',   color: '#a8c8e0', glyph: '🧊', hp: 1750, atk: 72,  armor: 78, speed: 84,  skill: { name: 'Glacier Wall',    type: 'shield_team', power: 0.8, desc: 'A wall of ice shields all allies for 80% of his attack ×4.' } },
  zahra:   { name: 'Zahra Sunblade',  role: 'warrior', rarity: 'epic',   color: '#e0a83a', glyph: '☀️', hp: 920,  atk: 165, armor: 28, speed: 126, skill: { name: 'Solar Lunge',     type: 'snipe',       power: 2.9, desc: 'Strikes the weakest enemy for 290% attack.' } },
  amun:    { name: 'Amun Sandseer',   role: 'mage',    rarity: 'rare',   color: '#c89a50', glyph: '🏜️', hp: 680,  atk: 160, armor: 14, speed: 104, skill: { name: 'Dune Tempest',    type: 'aoe',         power: 1.7, desc: 'A sandstorm hits all enemies for 170% attack.' } },
  marina:  { name: 'Marina Tidecaller', role: 'healer', rarity: 'epic',  color: '#3ab0c8', glyph: '🐚', hp: 790,  atk: 98,  armor: 20, speed: 110, skill: { name: 'Healing Tide',    type: 'heal_team',   power: 2.6, desc: 'Heals all allies for 260% attack.' } },
  thalos:  { name: 'Thalos Wavebreaker', role: 'warrior', rarity: 'legendary', color: '#2a7ab8', glyph: '🔱', hp: 1150, atk: 175, armor: 40, speed: 112, skill: { name: 'Riptide',     type: 'aoe',         power: 2.0, desc: 'A crashing wave hits all enemies for 200% attack.' } },
  zephra:  { name: 'Zephra Skyrend',  role: 'archer',  rarity: 'legendary', color: '#3ac8c0', glyph: '🌪️', hp: 800, atk: 190, armor: 18, speed: 140, skill: { name: 'Tempest Arrows', type: 'aoe',       power: 2.2, desc: 'A storm of arrows hits all enemies for 220% attack.' } },
  // chapters 7-10
  celeste: { name: 'Celeste Windsong', role: 'support', rarity: 'epic',   color: '#9ad8ff', glyph: '🪶', hp: 820,  atk: 105, armor: 22, speed: 128, skill: { name: 'Tailwind Hymn',  type: 'buff_team',   power: 0.32, desc: 'A rushing wind raises all allies\' attack by 32%.' } },
  rook:    { name: 'Rook Stormguard', role: 'tank',    rarity: 'rare',   color: '#7a8ac8', glyph: '⛈️', hp: 1800, atk: 78,  armor: 80, speed: 86,  skill: { name: 'Thunder Bastion', type: 'shield_team', power: 0.85, desc: 'Storm clouds shield all allies for 85% of his attack ×4.' } },
  morra:   { name: 'Morra Bogwitch',  role: 'mage',    rarity: 'epic',   color: '#6aa05a', glyph: '🍄', hp: 720,  atk: 178, armor: 14, speed: 103, skill: { name: 'Miasma Bloom',   type: 'aoe_slow',    power: 1.7, desc: 'Toxic spores hit all enemies for 170% attack and slow them.' } },
  vex:     { name: 'Vex Venomfang',   role: 'warrior', rarity: 'rare',   color: '#8a5ab0', glyph: '🐍', hp: 880,  atk: 158, armor: 24, speed: 134, skill: { name: 'Serpent Strike', type: 'snipe',       power: 2.8, desc: 'A venomous strike hits the weakest enemy for 280% attack.' } },
  gideon:  { name: 'Gideon Gearwright', role: 'support', rarity: 'rare', color: '#c89048', glyph: '⚙️', hp: 900,  atk: 98,  armor: 34, speed: 100, skill: { name: 'Overclock',      type: 'buff_team',   power: 0.28, desc: 'Tunes everyone\'s gear, raising all allies\' attack by 28%.' } },
  pip:     { name: 'Pip Sparkwrench', role: 'archer',  rarity: 'common', color: '#e0b030', glyph: '🔧', hp: 720,  atk: 140, armor: 16, speed: 124, skill: { name: 'Spark Bolt',     type: 'snipe',       power: 2.5, desc: 'An electric crossbow bolt hits the weakest enemy for 250% attack.' } },
  astra:   { name: 'Astra Starseer',  role: 'healer',  rarity: 'legendary', color: '#c8b8ff', glyph: '🌟', hp: 860, atk: 112, armor: 24, speed: 112, skill: { name: 'Starfall Grace', type: 'heal_team', power: 3.0, desc: 'Falling stars heal all allies for 300% attack.' } },
  solen:   { name: 'Solen Dawnlord',  role: 'warrior', rarity: 'legendary', color: '#ffc850', glyph: '🌅', hp: 1200, atk: 182, armor: 42, speed: 115, skill: { name: 'Sunbreak',     type: 'aoe',         power: 2.1, desc: 'The rising sun burns all enemies for 210% attack.' } },
};

const RARITY = {
  common:    { weight: 60, stars: 1 },
  rare:      { weight: 28, stars: 2 },
  epic:      { weight: 10, stars: 3 },
  legendary: { weight: 2,  stars: 4 },
};

const STARTERS = ['bram', 'kesh', 'fen', 'wren'];

const ENEMIES = {
  goblin:   { name: 'Goblin Raider',   glyph: '👺', color: '#6a8a3a', hp: 520,  atk: 70,  armor: 10, speed: 105, skill: { name: 'Dirty Stab',   type: 'snipe',      power: 1.8 } },
  wolf:     { name: 'Ash Wolf',        glyph: '🐺', color: '#7a7a7a', hp: 480,  atk: 85,  armor: 8,  speed: 130, skill: { name: 'Pack Bite',    type: 'snipe',      power: 2.0 } },
  skeleton: { name: 'Bone Guard',      glyph: '💀', color: '#d0d0c0', hp: 800,  atk: 60,  armor: 40, speed: 85,  skill: { name: 'Rattle',       type: 'self_shield', power: 1.5 } },
  shaman:   { name: 'Bog Shaman',      glyph: '🧙', color: '#4a7a6a', hp: 560,  atk: 95,  armor: 12, speed: 100, skill: { name: 'Swamp Mend',   type: 'heal_team',  power: 1.6 } },
  imp:      { name: 'Ember Imp',       glyph: '😈', color: '#c04030', hp: 450,  atk: 115, armor: 6,  speed: 120, skill: { name: 'Fireball',     type: 'aoe',        power: 1.2 } },
  troll:    { name: 'Cave Troll',      glyph: '👹', color: '#5a6a4a', hp: 1500, atk: 95,  armor: 45, speed: 70,  skill: { name: 'Club Sweep',   type: 'aoe',        power: 1.1 } },
  wraith:   { name: 'Hollow Wraith',   glyph: '👻', color: '#9aa0c0', hp: 700,  atk: 130, armor: 20, speed: 115, skill: { name: 'Soul Drain',   type: 'snipe',      power: 2.4 } },
  drake:    { name: 'Cinder Drake',    glyph: '🐉', color: '#c05020', hp: 2600, atk: 150, armor: 50, speed: 95,  skill: { name: 'Dragon Breath', type: 'aoe',       power: 1.6 } },
  yeti:     { name: 'Frost Yeti',      glyph: '❄️', color: '#9ad0f0', hp: 1700, atk: 105, armor: 50, speed: 72,  skill: { name: 'Avalanche',    type: 'aoe',        power: 1.15 } },
  scorpion: { name: 'Dune Scorpion',   glyph: '🦂', color: '#d0a040', hp: 900,  atk: 120, armor: 35, speed: 110, skill: { name: 'Venom Sting',  type: 'snipe',      power: 2.2 } },
  naga:     { name: 'Tide Naga',       glyph: '🌊', color: '#2ab0a0', hp: 650,  atk: 125, armor: 14, speed: 108, skill: { name: 'Tidal Wave',   type: 'aoe',        power: 1.25 } },
  kraken:   { name: 'Abyss Kraken',    glyph: '🐙', color: '#7a3aa0', hp: 3000, atk: 160, armor: 55, speed: 90,  skill: { name: 'Crushing Grip', type: 'aoe',       power: 1.7 } },
  // chapters 7-10
  harpy:     { name: 'Storm Harpy',      glyph: '🦅', color: '#7a9ad0', hp: 720,  atk: 130, armor: 14, speed: 132, skill: { name: 'Gale Talons',   type: 'snipe',      power: 2.3 } },
  sentinel:  { name: 'Sky Sentinel',     glyph: '🗿', color: '#b0b8c8', hp: 1600, atk: 100, armor: 70, speed: 78,  skill: { name: 'Stone Ward',    type: 'self_shield', power: 1.8 } },
  roc:       { name: 'Thunder Roc',      glyph: '⚡', color: '#5a7ae0', hp: 3300, atk: 168, armor: 55, speed: 105, skill: { name: 'Storm Dive',    type: 'aoe',        power: 1.75 } },
  lurker:    { name: 'Bog Lurker',       glyph: '🐊', color: '#4a6a3a', hp: 1500, atk: 125, armor: 50, speed: 82,  skill: { name: 'Death Roll',    type: 'snipe',      power: 2.2 } },
  spider:    { name: 'Plague Spider',    glyph: '🕷️', color: '#6a3a7a', hp: 820,  atk: 140, armor: 18, speed: 125, skill: { name: 'Venom Web',     type: 'aoe',        power: 1.3 } },
  hydra:     { name: 'Marsh Hydra',      glyph: '🐲', color: '#3a8a5a', hp: 3700, atk: 172, armor: 58, speed: 92,  skill: { name: 'Triple Bite',   type: 'aoe',        power: 1.8 } },
  automaton: { name: 'Clockwork Soldier', glyph: '🤖', color: '#a8885a', hp: 1300, atk: 135, armor: 60, speed: 92, skill: { name: 'Piston Punch',  type: 'snipe',      power: 2.1 } },
  gremlin:   { name: 'Steam Gremlin',    glyph: '🔥', color: '#c86a3a', hp: 760,  atk: 150, armor: 16, speed: 136, skill: { name: 'Scalding Vent', type: 'aoe',        power: 1.35 } },
  colossus:  { name: 'Iron Colossus',    glyph: '🦾', color: '#7a7a8a', hp: 4200, atk: 178, armor: 70, speed: 80,  skill: { name: 'Furnace Slam',  type: 'aoe',        power: 1.85 } },
  starguard: { name: 'Star Guardian',    glyph: '✨', color: '#d8d0ff', hp: 1400, atk: 150, armor: 55, speed: 108, skill: { name: 'Radiant Mend',  type: 'heal_team',  power: 1.9 } },
  voidwisp:  { name: 'Void Wisp',        glyph: '🌑', color: '#3a2a6a', hp: 900,  atk: 175, armor: 20, speed: 140, skill: { name: 'Null Pulse',    type: 'snipe',      power: 2.6 } },
  seraph:    { name: 'Eclipse Seraph',   glyph: '🌘', color: '#8a5ae0', hp: 4800, atk: 190, armor: 65, speed: 110, skill: { name: 'Eclipse',       type: 'aoe',        power: 1.95 } },
};

// Campaign: chapters of stages. Each stage = enemy lineup + level multiplier.
const CHAPTERS = [
  { name: 'Whisperwood Edge', stages: [
    ['goblin', 'goblin'], ['goblin', 'wolf', 'goblin'], ['wolf', 'wolf', 'shaman'],
    ['goblin', 'skeleton', 'goblin', 'shaman'], ['troll@boss', 'wolf'] ] },
  { name: 'Emberfall Pass', stages: [
    ['imp', 'imp', 'goblin'], ['skeleton', 'imp', 'shaman'], ['troll', 'imp', 'wolf'],
    ['wraith', 'skeleton', 'imp', 'shaman'], ['drake@boss', 'imp', 'imp'] ] },
  { name: 'Hollow Crown Keep', stages: [
    ['wraith', 'skeleton', 'imp'], ['skeleton', 'wraith', 'shaman', 'imp'], ['troll', 'wraith', 'shaman'],
    ['troll', 'wraith', 'shaman', 'skeleton'], ['wraith@boss', 'troll', 'shaman'] ] },
  { name: 'Frostpeak Summit', stages: [
    ['wolf', 'yeti', 'wolf'], ['yeti', 'skeleton', 'shaman'], ['wraith', 'yeti', 'imp'],
    ['yeti', 'wolf', 'yeti', 'shaman'], ['yeti@boss', 'wolf', 'shaman'] ] },
  { name: 'Sunscorch Dunes', stages: [
    ['scorpion', 'scorpion', 'goblin'], ['skeleton', 'scorpion', 'shaman'], ['scorpion', 'imp', 'scorpion', 'skeleton'],
    ['troll', 'scorpion', 'wraith', 'shaman'], ['scorpion@boss', 'skeleton', 'imp'] ] },
  { name: 'Sunken Coral City', stages: [
    ['naga', 'naga', 'skeleton'], ['naga', 'scorpion', 'wraith'], ['naga', 'yeti', 'naga', 'shaman'],
    ['troll', 'naga', 'wraith', 'naga'], ['kraken@boss', 'naga', 'naga'] ] },
  { name: 'Skyreach Citadel', stages: [
    ['harpy', 'harpy', 'naga'], ['sentinel', 'harpy', 'shaman'], ['harpy', 'sentinel', 'harpy'],
    ['sentinel', 'harpy', 'wraith', 'harpy'], ['roc@boss', 'harpy', 'sentinel'] ] },
  { name: 'Shadowmarsh', stages: [
    ['spider', 'spider', 'shaman'], ['lurker', 'spider', 'wraith'], ['lurker', 'spider', 'spider'],
    ['lurker', 'spider', 'lurker', 'shaman'], ['hydra@boss', 'spider', 'lurker'] ] },
  { name: 'Clockwork Foundry', stages: [
    ['automaton', 'gremlin', 'gremlin'], ['automaton', 'automaton', 'gremlin'], ['gremlin', 'automaton', 'sentinel'],
    ['automaton', 'gremlin', 'automaton', 'gremlin'], ['colossus@boss', 'automaton', 'gremlin'] ] },
  { name: 'Celestial Temple', stages: [
    ['starguard', 'voidwisp', 'voidwisp'], ['voidwisp', 'starguard', 'harpy'], ['starguard', 'voidwisp', 'starguard'],
    ['voidwisp', 'starguard', 'voidwisp', 'starguard'], ['seraph@boss', 'starguard', 'voidwisp'] ] },
];

function stageInfo(index) {
  // index is 0-based across all chapters; beyond the written content, loop with scaling.
  const per = CHAPTERS[0].stages.length;
  const total = CHAPTERS.length * per;
  const loop = Math.floor(index / total);
  const local = index % total;
  const ch = Math.floor(local / per);
  const st = local % per;
  const level = Math.round(1 + index * 0.85);
  return {
    index,
    chapter: ch + 1 + loop * CHAPTERS.length,
    art: ch + 1, // which chapter's paintings, music and costumes to use (chapters loop after the last one)
    stage: st + 1,
    chapterName: CHAPTERS[ch].name + (loop ? ` ${'I'.repeat(loop + 1)}` : ''),
    enemies: CHAPTERS[ch].stages[st],
    level,
    boss: st === per - 1,
    rewards: { gold: Math.round((300 + index * 110) * 1.5), xp: 60 + index * 25, gems: st === per - 1 ? 100 : 30 },
  };
}

// Titans: giant elemental fighters with their own team and mode (Titan Valley). They share the battle code with heroes.
const TITANS = {
  ignar:  { name: 'Ignar',  element: 'fire',  role: 'titan', rarity: 'titan', color: '#e2552c', glyph: '🌋', hp: 3200, atk: 190, armor: 55, speed: 95,  skill: { name: 'Magma Wave',     type: 'aoe',         power: 2.1, desc: 'A wave of lava hits all enemies for 210% attack.' } },
  nerith: { name: 'Nerith', element: 'water', role: 'titan', rarity: 'titan', color: '#2a9fd6', glyph: '🌊', hp: 3000, atk: 150, armor: 50, speed: 100, skill: { name: 'Tidal Blessing', type: 'heal_team',   power: 2.0, desc: 'Heals all titans for 200% attack.' } },
  gromm:  { name: 'Gromm',  element: 'earth', role: 'titan', rarity: 'titan', color: '#6f9a3a', glyph: '🪨', hp: 4200, atk: 120, armor: 95, speed: 80,  skill: { name: 'Stone Wall',     type: 'shield_team', power: 0.8, desc: 'Shields all titans for 80% attack ×4.' } },
  lumen:  { name: 'Lumen',  element: 'light', role: 'titan', rarity: 'titan', color: '#ffe8a0', glyph: '☀️', hp: 3100, atk: 175, armor: 60, speed: 105, skill: { name: 'Dawn Radiance', type: 'heal_team', power: 2.3, desc: 'Holy light heals all titans for 230% attack.' } },
  aeris:  { name: 'Aeris',  element: 'air',   role: 'titan', rarity: 'titan', color: '#9fb8ff', glyph: '🌪️', hp: 2700, atk: 210, armor: 40, speed: 125, skill: { name: 'Thunderstrike',  type: 'snipe',       power: 3.0, desc: 'Lightning hits the weakest enemy for 300% attack.' } },
};
Object.assign(HEROES, TITANS);
// New content goes live only once its paintings exist, so a half-made release never shows broken pictures.
{ const fs = require('fs'), path = require('path'), ART = path.join(__dirname, '..', 'public', 'art'), has = f => fs.existsSync(path.join(ART, f));
  for (let n = CHAPTERS.length; n > 6; n--) if (!has(`bg${n}.jpg`) || !has(`bg${n}b.jpg`)) CHAPTERS.splice(n - 1, 1);
  for (const k of Object.keys(HEROES)) if (!has(`hero_${k}.jpg`) && !has(`cut/hero_${k}.webp`)) { delete HEROES[k]; delete TITANS[k]; } }
module.exports = { HEROES, RARITY, STARTERS, ENEMIES, CHAPTERS, stageInfo, TITANS };
