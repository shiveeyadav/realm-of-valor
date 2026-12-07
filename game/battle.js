// Server-side auto battle. Deterministic given a seed, returns a log for the client to animate.
const { HEROES, ENEMIES } = require('./data');

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; };
}

function heroStats(key, level, stars) {
  const b = HEROES[key];
  const m = (1 + 0.09 * (level - 1)) * (1 + 0.15 * (stars - 1));
  return { hp: Math.round(b.hp * m), atk: Math.round(b.atk * m), armor: Math.round(b.armor * (1 + 0.04 * (level - 1))), speed: b.speed };
}
function enemyStats(key, level) {
  const b = ENEMIES[key];
  const m = 1 + 0.11 * (level - 1);
  return { hp: Math.round(b.hp * m), atk: Math.round(b.atk * m), armor: Math.round(b.armor * (1 + 0.04 * (level - 1))), speed: b.speed };
}
function power(st) { return Math.round(st.hp / 4 + st.atk * 3 + st.armor * 2); }

function makeUnit(side, i, base, st, key) {
  return { id: side + i, side, key, name: base.name, glyph: base.glyph, color: base.color, role: base.role || 'enemy',
    skill: base.skill, maxHp: st.hp, hp: st.hp, atk: st.atk, armor: st.armor, speed: st.speed,
    shield: 0, energy: 0, gauge: 0, atkBuff: 0, slow: 0 };
}

function simulate(team, enemies, seed) {
  const r = rng(seed);
  const A = team.map((h, i) => makeUnit('a', i, HEROES[h.key], heroStats(h.key, h.level, h.stars), h.key));
  const E = enemies.map((e, i) => makeUnit('e', i, ENEMIES[e.key], enemyStats(e.key, e.level), e.key));
  const all = [...A, ...E];
  const log = [];
  const alive = s => (s === 'a' ? A : E).filter(u => u.hp > 0);
  const foes = u => alive(u.side === 'a' ? 'e' : 'a');
  const friends = u => alive(u.side);

  function hit(src, tgt, mult) {
    const atk = src.atk * (1 + src.atkBuff);
    let dmg = Math.max(1, Math.round(atk * mult * (100 / (100 + tgt.armor)) * (0.9 + r() * 0.2)));
    const crit = r() < 0.12; if (crit) dmg = Math.round(dmg * 1.5);
    let absorbed = Math.min(tgt.shield, dmg); tgt.shield -= absorbed;
    tgt.hp = Math.max(0, tgt.hp - (dmg - absorbed));
    tgt.energy = Math.min(100, tgt.energy + 12);
    return { id: tgt.id, dmg, crit, hp: tgt.hp, shield: tgt.shield, dead: tgt.hp === 0 };
  }
  function pickBasic(u) {
    const f = foes(u); if (!f.length) return null;
    const tanks = f.filter(x => x.role === 'tank' || x.key === 'skeleton' || x.key === 'troll');
    const pool = tanks.length && r() < 0.65 ? tanks : f;
    return pool[Math.floor(r() * pool.length)];
  }
  function weakest(list) { return list.reduce((a, b) => (b.hp / b.maxHp < a.hp / a.maxHp ? b : a)); }

  let turns = 0;
  while (alive('a').length && alive('e').length && turns < 200) {
    // advance gauges until someone reaches 1000
    let next = null;
    while (!next) {
      for (const u of all) if (u.hp > 0) {
        u.gauge += u.speed * (u.slow > 0 ? 0.6 : 1);
        if (u.gauge >= 1000 && (!next || u.gauge > next.gauge)) next = u;
      }
    }
    next.gauge -= 1000; if (next.slow > 0) next.slow--;
    turns++;
    const u = next;
    if (u.energy >= 100) {
      u.energy = 0;
      const s = u.skill, ev = { t: 'skill', src: u.id, name: s.name, kind: s.type, hits: [], heals: [], shields: [] };
      if (s.type === 'aoe' || s.type === 'aoe_slow') {
        for (const f of foes(u)) { ev.hits.push(hit(u, f, s.power)); if (s.type === 'aoe_slow') f.slow = 2; }
      } else if (s.type === 'snipe') {
        const f = foes(u); if (f.length) ev.hits.push(hit(u, weakest(f), s.power));
      } else if (s.type === 'heal_team') {
        for (const f of friends(u)) { const amt = Math.round(u.atk * s.power); f.hp = Math.min(f.maxHp, f.hp + amt); ev.heals.push({ id: f.id, amt, hp: f.hp }); }
      } else if (s.type === 'shield_team') {
        for (const f of friends(u)) { const amt = Math.round(u.atk * s.power * 4); f.shield += amt; ev.shields.push({ id: f.id, amt, shield: f.shield }); }
      } else if (s.type === 'self_shield') {
        const amt = Math.round(u.atk * s.power * 5); u.shield += amt; ev.shields.push({ id: u.id, amt, shield: u.shield });
      } else if (s.type === 'buff_team') {
        for (const f of friends(u)) { f.atkBuff = Math.min(0.75, f.atkBuff + s.power); ev.shields.push({ id: f.id, buff: Math.round(f.atkBuff * 100) }); }
      }
      log.push(ev);
    } else {
      const tgt = pickBasic(u); if (!tgt) break;
      const h = hit(u, tgt, 1);
      u.energy = Math.min(100, u.energy + 34);
      log.push({ t: 'atk', src: u.id, hits: [h], energy: u.energy });
    }
  }
  const win = alive('a').length > 0 && alive('e').length === 0;
  return {
    win, turns,
    units: all.map(u => ({ id: u.id, side: u.side, key: u.key, name: u.name, glyph: u.glyph, color: u.color, role: u.role, maxHp: u.maxHp, skill: u.skill.name })),
    log,
    survivors: alive('a').length,
  };
}

module.exports = { simulate, heroStats, enemyStats, power };
