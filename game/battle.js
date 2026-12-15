// Builds battle units from player/enemy data; the fight itself runs in public/engine.js (shared with the browser).
const { HEROES, ENEMIES } = require('./data');
const Engine = require('../public/engine');
const { gearMul, skillMul } = require('./progress');

function heroStats(key, level, stars, h) {
  const b = HEROES[key], g = gearMul(h);
  const m = (1 + 0.09 * (level - 1)) * (1 + 0.15 * (stars - 1));
  return { hp: Math.round(b.hp * m * g.hp), atk: Math.round(b.atk * m * g.atk), armor: Math.round(b.armor * (1 + 0.04 * (level - 1)) * g.armor), speed: b.speed };
}
function enemyStats(key, level) {
  const b = ENEMIES[key];
  const m = 1 + 0.085 * (level - 1);
  return { hp: Math.round(b.hp * m), atk: Math.round(b.atk * m), armor: Math.round(b.armor * (1 + 0.04 * (level - 1))), speed: b.speed };
}
function power(st) { return Math.round(st.hp / 4 + st.atk * 3 + st.armor * 2); }

function unit(side, i, key, base, st) {
  return { id: side + i, side, key, name: base.name, glyph: base.glyph, color: base.color, role: base.role || 'enemy',
    tanky: key === 'skeleton' || key === 'troll', maxHp: st.hp, atk: st.atk, armor: st.armor, speed: st.speed,
    skill: { name: base.skill.name, type: base.skill.type, power: base.skill.power, desc: base.skill.desc || '' } };
}

// Solo mode: one hero takes on the whole stage, so it gets a champion boost to stay fair.
const SOLO = { hp: Number(process.env.SOLO_HP || 3.4), atk: Number(process.env.SOLO_ATK || 3.0) };
function buildUnits(team, enemies) {
  return [
    ...team.map((h, i) => { const st = heroStats(h.key, h.level, h.stars, h);
      if (h.solo) { st.hp = Math.round(st.hp * SOLO.hp); st.atk = Math.round(st.atk * SOLO.atk); }
      if (h.buff) { st.hp = Math.round(st.hp * (1 + (h.buff.hp || 0))); st.atk = Math.round(st.atk * (1 + (h.buff.atk || 0))); st.armor = Math.round(st.armor * (1 + (h.buff.armor || 0))); } // Tower blessings
      const base = HEROES[h.key], sk = skillMul(h);
      return unit('a', i, h.key, sk > 1 ? { ...base, skill: { ...base.skill, power: Math.round(base.skill.power * sk * 100) / 100 } } : base, st); }),
    ...enemies.map((e, i) => {
      if (e.hero) { const st = heroStats(e.key, e.level, e.stars || 1, e); if (e.mul) { st.hp = Math.round(st.hp * e.mul); st.atk = Math.round(st.atk * e.mul); } return unit('e', i, e.key, HEROES[e.key], st); } // arena: another player's hero; valley: guardian titans
      const [key, tag] = String(e.key).split('@'); const st = enemyStats(key, e.level);
      if (e.mul) { st.hp = Math.round(st.hp * e.mul); st.atk = Math.round(st.atk * e.mul); } // Tower: smooth difficulty
      if (tag !== 'boss') return unit('e', i, key, ENEMIES[key], st);
      // Chapter boss: one big champion with a top health bar.
      st.hp = Math.round(st.hp * Number(process.env.BHP || 2.2)); st.atk = Math.round(st.atk * Number(process.env.BATK || 0.9)); st.armor = Math.round(st.armor * 1.2);
      const u = unit('e', i, key, ENEMIES[key], st); u.boss = true; u.name = 'Chieftain ' + u.name; return u;
    }),
  ];
}

function simulate(team, enemies, seed, casts) {
  const units = buildUnits(team, enemies);
  return { units, ...Engine.simulate(units, seed, casts) };
}

module.exports = { simulate, buildUnits, heroStats, enemyStats, power };
