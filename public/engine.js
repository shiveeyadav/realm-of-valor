// Realm of Valor battle engine — shared by the server (to check results) and the browser (to play).
// Deterministic: same units + seed + player inputs => same battle.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RovEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  function rng(seed) {
    let s = (seed >>> 0) || 1;
    return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; };
  }

  // units: [{id, side:'a'|'e', key, name, glyph, color, role, maxHp, atk, armor, speed, skill:{name,type,power}}]
  function create(units, seed) {
    const st = {
      r: rng(seed), step: 0, over: false, win: false,
      units: units.map(u => ({ ...u, hp: u.maxHp, shield: 0, energy: 0, gauge: 0, atkBuff: 0, slow: 0 })),
    };
    return st;
  }
  const alive = (st, side) => st.units.filter(u => u.side === side && u.hp > 0);
  const foesOf = (st, u) => alive(st, u.side === 'a' ? 'e' : 'a');
  const friendsOf = (st, u) => alive(st, u.side);
  const weakest = list => list.reduce((a, b) => (b.hp / b.maxHp < a.hp / a.maxHp ? b : a));

  function hit(st, src, tgt, mult, basic) {
    // like Hero Wars: basic attacks can be dodged, and tanks sometimes block half the damage
    if (basic && st.r() < 0.06) { tgt.energy = Math.min(100, tgt.energy + 6); return { id: tgt.id, dmg: 0, dodge: true, crit: false, hp: tgt.hp, shield: tgt.shield, energy: tgt.energy, dead: false }; }
    const atk = src.atk * (1 + src.atkBuff);
    let dmg = Math.max(1, Math.round(atk * mult * (100 / (100 + tgt.armor)) * (0.9 + st.r() * 0.2)));
    const crit = st.r() < 0.12; if (crit) dmg = Math.round(dmg * 1.5);
    const block = !crit && (tgt.role === 'tank' || tgt.tanky) && st.r() < 0.2; if (block) dmg = Math.max(1, Math.round(dmg * 0.5));
    const absorbed = Math.min(tgt.shield, dmg); tgt.shield -= absorbed;
    tgt.hp = Math.max(0, tgt.hp - (dmg - absorbed));
    tgt.energy = Math.min(100, tgt.energy + 12);
    return { id: tgt.id, dmg, crit, block, hp: tgt.hp, shield: tgt.shield, energy: tgt.energy, dead: tgt.hp === 0 };
  }

  function checkEnd(st) {
    if (!alive(st, 'a').length || !alive(st, 'e').length || st.step >= 400) {
      st.over = true; st.win = alive(st, 'a').length > 0 && alive(st, 'e').length === 0;
    }
  }

  // Super attack: only when energy is full.
  function cast(st, u) {
    if (st.over || u.hp <= 0 || u.energy < 100) return null;
    u.energy = 0;
    const s = u.skill, ev = { t: 'skill', src: u.id, name: s.name, kind: s.type, hits: [], heals: [], shields: [] };
    if (s.type === 'aoe' || s.type === 'aoe_slow') {
      for (const f of foesOf(st, u)) { ev.hits.push(hit(st, u, f, s.power)); if (s.type === 'aoe_slow') f.slow = 2; }
    } else if (s.type === 'snipe') {
      const f = foesOf(st, u); if (f.length) ev.hits.push(hit(st, u, weakest(f), s.power));
    } else if (s.type === 'heal_team') {
      for (const f of friendsOf(st, u)) { const amt = Math.round(u.atk * s.power); f.hp = Math.min(f.maxHp, f.hp + amt); ev.heals.push({ id: f.id, amt, hp: f.hp }); }
    } else if (s.type === 'shield_team') {
      for (const f of friendsOf(st, u)) { const amt = Math.round(u.atk * s.power * 4); f.shield += amt; ev.shields.push({ id: f.id, amt, shield: f.shield }); }
    } else if (s.type === 'self_shield') {
      const amt = Math.round(u.atk * s.power * 5); u.shield += amt; ev.shields.push({ id: u.id, amt, shield: u.shield });
    } else if (s.type === 'buff_team') {
      for (const f of friendsOf(st, u)) { f.atkBuff = Math.min(0.75, f.atkBuff + s.power); ev.shields.push({ id: f.id, buff: Math.round(f.atkBuff * 100) }); }
    }
    checkEnd(st);
    return ev;
  }

  // One normal turn. Enemies (and heroes when auto) fire their super attack themselves when full.
  function step(st, autoAllies) {
    if (st.over) return null;
    let u = null;
    while (!u) {
      for (const x of st.units) if (x.hp > 0) {
        x.gauge += x.speed * (x.slow > 0 ? 0.6 : 1);
        if (x.gauge >= 1000 && (!u || x.gauge > u.gauge)) u = x;
      }
    }
    u.gauge -= 1000; if (u.slow > 0) u.slow--;
    st.step++;
    if (u.energy >= 100 && (u.side === 'e' || autoAllies)) return cast(st, u);
    const f = foesOf(st, u);
    if (!f.length) { checkEnd(st); return null; }
    const tanks = f.filter(x => x.role === 'tank' || x.tanky);
    const pool = tanks.length && st.r() < 0.65 ? tanks : f;
    const tgt = pool[Math.floor(st.r() * pool.length)];
    const h = hit(st, u, tgt, 1, true);
    u.energy = Math.min(100, u.energy + 34);
    checkEnd(st);
    return { t: 'atk', src: u.id, hits: [h], energy: u.energy };
  }

  // Replays a whole battle. casts: [{at: stepNumber, unit: id}] — a hero's super attack fired by the
  // player just before normal turn number `at`. With no casts list, heroes fire automatically.
  function simulate(units, seed, casts) {
    const st = create(units, seed);
    const auto = !Array.isArray(casts);
    const byStep = {};
    if (!auto) for (const c of casts.slice(0, 200)) (byStep[c.at] = byStep[c.at] || []).push(c.unit);
    const log = [];
    while (!st.over) {
      for (const id of byStep[st.step] || []) {
        const u = st.units.find(x => x.id === id && x.side === 'a');
        const ev = u && cast(st, u); if (ev) log.push(ev);
      }
      if (st.over) break;
      const ev = step(st, auto); if (ev) log.push(ev);
    }
    return { win: st.win, steps: st.step, log, survivors: alive(st, 'a').length };
  }

  return { rng, create, step, cast, simulate };
});
