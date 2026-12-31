// Realm of Valor — Hero Wars-style extras: Pets, Shop (Merchant + Arena Shop), Airship Expeditions, Grand Arena.
// Installed into the main server with install(ctx); everything is stored on the player object.
const crypto = require('crypto');

const PETS = {
  emberfox: { name: 'Ember Fox', glyph: '🦊', color: '#ff7a3d', stat: { atk: 0.06 }, desc: 'A quick little fire fox. As a patron it sharpens its hero\'s attacks.' },
  stoneback: { name: 'Stoneback', glyph: '🐢', color: '#8aa05f', stat: { armor: 0.1 }, desc: 'An ancient tortoise with a shell like a castle wall. Adds armor.' },
  moonowl: { name: 'Moon Owl', glyph: '🦉', color: '#9a8cff', stat: { hp: 0.04, atk: 0.03 }, desc: 'Sees every move in the dark. Adds health and attack.' },
  stormlynx: { name: 'Storm Lynx', glyph: '🐆', color: '#3fb6ff', stat: { atk: 0.05, armor: 0.04 }, desc: 'Strikes like lightning. Adds attack and armor.' },
  frostdrake: { name: 'Frost Drake', glyph: '🐉', color: '#7fe3ff', stat: { hp: 0.07 }, desc: 'A baby ice dragon that shields its hero. Adds lots of health.' },
  bloomsprite: { name: 'Bloom Sprite', glyph: '🧚', color: '#6ee7a0', stat: { hp: 0.05, armor: 0.05 }, desc: 'A forest spirit that heals scratches. Adds health and armor.' },
};
const PET_UNLOCK = 10, PET_STAR = [0, 10, 20, 40, 60, 100], PET_MAXLV = 30, PET_EGG = 150, PET_EGG_SHARDS = 5;
const petLvCost = lv => Math.round(900 * Math.pow(lv, 1.45));
const petMul = pt => (1 + 0.08 * (pt.lv - 1)) * (1 + 0.25 * (pt.stars - 1));
const petBonus = (key, pt) => Object.fromEntries(Object.entries(PETS[key].stat).map(([k, v]) => [k, Math.round(v * petMul(pt) * 1000) / 1000]));

const EXP_NAMES = ['Sunken Temple', 'Dragon Graveyard', 'Crystal Caves', 'Pirate Cove', 'Sky Ruins', 'Frozen Pass', 'Haunted Mill', 'Ember Mines', 'Whispering Woods', 'Lost Library', 'Giant\'s Causeway', 'Moonlit Marsh'];
const EXP_RAR = [{ name: 'Common', mul: 1, req: 0.55 }, { name: 'Rare', mul: 1.6, req: 0.75 }, { name: 'Epic', mul: 2.5, req: 0.95 }, { name: 'Legendary', mul: 4, req: 1.15 }];
const GRAND_TRIES = 5, GRAND_TIERS = [{ name: 'Bronze', min: 0, gems: 50, coins: 60 }, { name: 'Silver', min: 1100, gems: 90, coins: 100 }, { name: 'Gold', min: 1300, gems: 140, coins: 150 }, { name: 'Legend', min: 1600, gems: 220, coins: 220 }];

function install(ctx) {
  const { app, auth, db, save, publicState, pending, buildUnits, simulate, heroStats, power, HEROES, TITANS, PG, today, now, track, syncEnergy, BOT_NAMES } = ctx;
  const rng = seed => { let h = crypto.createHash('sha256').update(seed).digest(), i = 0; return () => { if (i > 28) { h = crypto.createHash('sha256').update(h).digest(); i = 0; } const v = h.readUInt32BE(i) / 2 ** 32; i += 4; return v; }; };
  const heroKeys = p => Object.keys(p.heroes).filter(k => !TITANS[k]);
  const heroPow = (p, k) => { const h = p.heroes[k]; return h ? power(heroStats(k, h.level, h.stars, h)) : 0; };
  const fail = (res, msg, code = 400) => res.status(code).json({ error: msg });
  const giveAll = (p, r) => {
    p.gold += r.gold || 0; p.gems += r.gems || 0;
    if (r.energy) { syncEnergy(p); p.energy += r.energy; }
    if (r.items) { p.items = p.items || {}; for (const [k, n] of Object.entries(r.items)) p.items[k] = (p.items[k] || 0) + n; }
    if (r.petShards) { pets(p); for (const [k, n] of Object.entries(r.petShards)) p.petShards[k] = (p.petShards[k] || 0) + n; }
    if (r.potions) { p.potions = (p.potions || 0) + r.potions; }
    if (r.titanSouls) { p.titanSouls = p.titanSouls || {}; for (const [k, n] of Object.entries(r.titanSouls)) p.titanSouls[k] = (p.titanSouls[k] || 0) + n; }
    if (r.coins) p.coins = (p.coins || 0) + r.coins;
    if (r.essence) p.essence = (p.essence || 0) + r.essence;
  };

  // ================= Pets =================
  function pets(p) { p.pets = p.pets || {}; p.petShards = p.petShards || {}; return p.pets; }
  // a pet's patron bonus is copied onto its hero, where gear/rank stats already live
  function syncPets(p) {
    for (const k in p.heroes) delete p.heroes[k].petBonus;
    for (const [k, pt] of Object.entries(pets(p))) if (pt.patron && p.heroes[pt.patron]) p.heroes[pt.patron].petBonus = petBonus(k, pt);
  }
  function petView(p) {
    pets(p);
    return Object.entries(PETS).map(([key, b]) => { const pt = p.pets[key], sh = p.petShards[key] || 0;
      return { key, name: b.name, glyph: b.glyph, color: b.color, desc: b.desc, stat: b.stat, owned: !!pt, shards: sh, unlock: PET_UNLOCK,
        lv: pt ? pt.lv : 0, stars: pt ? pt.stars : 0, maxLv: PET_MAXLV, lvCost: pt && pt.lv < PET_MAXLV ? petLvCost(pt.lv) : 0,
        starCost: pt && pt.stars < PET_STAR.length ? PET_STAR[pt.stars] : 0, bonus: pt ? petBonus(key, pt) : petBonus(key, { lv: 1, stars: 1 }), patron: pt ? pt.patron || null : null,
        patronName: pt && pt.patron && HEROES[pt.patron] ? HEROES[pt.patron].name : null }; });
  }
  const petsOut = p => ({ pets: petView(p), freeEggReady: now() >= (p.petEggAt || 0), freeEggAt: p.petEggAt || 0, eggCost: PET_EGG, eggShards: PET_EGG_SHARDS,
    heroes: heroKeys(p).map(k => ({ key: k, name: HEROES[k].name, color: HEROES[k].color, glyph: HEROES[k].glyph, power: heroPow(p, k), pet: Object.entries(pets(p)).find(([, v]) => v.patron === k)?.[0] || null })).sort((a, b) => b.power - a.power),
    state: publicState(p) });
  app.get('/api/pets', auth, (req, res) => { syncPets(req.player); save(); res.json(petsOut(req.player)); });
  app.post('/api/pets/egg', auth, (req, res) => {
    const p = req.player; pets(p); const count = req.body.count === 10 ? 10 : 1, free = count === 1 && now() >= (p.petEggAt || 0);
    const cost = free ? 0 : count === 10 ? PET_EGG * 9 : PET_EGG;
    if (p.gems < cost) return fail(res, `You need ${cost} gems.`);
    p.gems -= cost; if (free) p.petEggAt = now() + 22 * 3.6e6;
    const keys = Object.keys(PETS), got = {};
    // the very first egg always hatches a whole pet, so new players see what pets do straight away
    if (!Object.keys(p.pets).length && !Object.values(p.petShards).some(Boolean)) { const k = keys[crypto.randomInt(0, keys.length)]; got[k] = PET_UNLOCK; }
    else for (let i = 0; i < count; i++) { const k = keys[crypto.randomInt(0, keys.length)]; got[k] = (got[k] || 0) + PET_EGG_SHARDS; }
    for (const [k, n] of Object.entries(got)) p.petShards[k] = (p.petShards[k] || 0) + n;
    save(); res.json({ got, ...petsOut(p) });
  });
  app.post('/api/pets/unlock', auth, (req, res) => {
    const p = req.player, k = String(req.body.key || ''); pets(p);
    if (!PETS[k]) return fail(res, 'Unknown pet.'); if (p.pets[k]) return fail(res, 'You already have this pet.');
    if ((p.petShards[k] || 0) < PET_UNLOCK) return fail(res, `You need ${PET_UNLOCK} soul stones of this pet.`);
    p.petShards[k] -= PET_UNLOCK; p.pets[k] = { lv: 1, stars: 1, patron: null }; save(); res.json(petsOut(p));
  });
  app.post('/api/pets/levelup', auth, (req, res) => {
    const p = req.player, k = String(req.body.key || ''), pt = pets(p)[k];
    if (!pt) return fail(res, 'Unlock this pet first.'); if (pt.lv >= PET_MAXLV) return fail(res, 'This pet is at max level.');
    const c = petLvCost(pt.lv); if (p.gold < c) return fail(res, `You need ${c} gold.`);
    p.gold -= c; pt.lv++; syncPets(p); save(); res.json(petsOut(p));
  });
  app.post('/api/pets/evolve', auth, (req, res) => {
    const p = req.player, k = String(req.body.key || ''), pt = pets(p)[k];
    if (!pt) return fail(res, 'Unlock this pet first.'); if (pt.stars >= PET_STAR.length) return fail(res, 'This pet has all its stars.');
    const c = PET_STAR[pt.stars]; if ((p.petShards[k] || 0) < c) return fail(res, `You need ${c} soul stones.`);
    p.petShards[k] -= c; pt.stars++; syncPets(p); save(); res.json(petsOut(p));
  });
  app.post('/api/pets/patron', auth, (req, res) => {
    const p = req.player, k = String(req.body.key || ''), pt = pets(p)[k], hero = req.body.hero ? String(req.body.hero) : null;
    if (!pt) return fail(res, 'Unlock this pet first.');
    if (hero && (!p.heroes[hero] || TITANS[hero])) return fail(res, 'Pick one of your heroes.');
    for (const o of Object.values(p.pets)) if (hero && o.patron === hero) o.patron = null; // one pet per hero
    pt.patron = hero; syncPets(p); save(); res.json(petsOut(p));
  });

  // ================= Shop: Merchant (daily offers) + Arena Shop (coins) =================
  const SLOT_ICON = Object.fromEntries(PG.SLOTS.map(s => [s.id, s.icon]));
  function shopOffers(p) {
    const s = p.shop = p.shop && p.shop.day === today() ? p.shop : { day: today(), refresh: 0, bought: [], arena: {} };
    const r = rng(p.name + ':shop:' + s.day + ':' + s.refresh), pick = a => a[Math.floor(r() * a.length)], petKeys = Object.keys(PETS), tKeys = Object.keys(TITANS);
    const make = i => {
      const t = r(), off = [0, 0, 10, 20, 30, 50][Math.floor(r() * 6)], d = c => Math.max(1, Math.round(c * (100 - off) / 100));
      if (t < 0.34) { const sl = pick(PG.SLOTS), gem = r() < 0.4, n = gem ? 3 : 1 + Math.floor(r() * 2);
        return { label: `${sl.name} ×${n}`, icon: sl.icon || '🎁', give: { items: { [sl.id]: n } }, cost: gem ? { gems: d(30 * n) } : { gold: d(3200 * n) }, off }; }
      if (t < 0.55) { const k = pick(petKeys), n = 5; return { label: `${PETS[k].name} soul stones ×${n}`, icon: PETS[k].glyph, give: { petShards: { [k]: n } }, cost: { gems: d(110) }, off }; }
      if (t < 0.68) { const k = pick(tKeys), n = 3; return { label: `${TITANS[k].name} soul stones ×${n}`, icon: '🗿', give: { titanSouls: { [k]: n } }, cost: { gems: d(90) }, off }; }
      if (t < 0.8) return { label: 'Titan potions ×10', icon: '⚗️', give: { potions: 10 }, cost: { gold: d(8000) }, off };
      if (t < 0.9) return { label: 'Energy ×30', icon: '⚡', give: { energy: 30 }, cost: { gems: d(40) }, off };
      return { label: 'Bag of gold ×25k', icon: '💰', give: { gold: 25000 }, cost: { gems: d(110) }, off };
    };
    const seen = new Set();
    return Array.from({ length: 6 }, (_, i) => { let o = make(i); for (let t = 0; t < 6 && seen.has(o.label); t++) o = make(i); seen.add(o.label);
      return { id: s.refresh + '-' + i, ...o, bought: s.bought.includes(s.refresh + '-' + i) }; });
  }
  const ARENA_SHOP = () => [
    ...Object.entries(PETS).map(([k, b]) => ({ id: 'pet-' + k, label: `${b.name} soul stones ×10`, icon: b.glyph, give: { petShards: { [k]: 10 } }, cost: { coins: 300 }, limit: 2 })),
    ...PG.SLOTS.map(s => ({ id: 'gear-' + s.id, label: `${s.name} ×3`, icon: s.icon || '🎁', give: { items: { [s.id]: 3 } }, cost: { coins: 120 }, limit: 3 })),
    { id: 'gems', label: 'Gems ×100', icon: '💎', give: { gems: 100 }, cost: { coins: 250 }, limit: 1 },
  ];
  const refreshCost = s => Math.min(100, 20 * (s.refresh + 1));
  const shopOut = p => { const offers = shopOffers(p), s = p.shop;
    return { offers, refreshCost: refreshCost(s), resetIn: new Date(today() + 'T00:00:00Z').getTime() + 864e5 - now(), coins: p.coins || 0,
      arena: ARENA_SHOP().map(o => ({ ...o, left: o.limit - (s.arena[o.id] || 0) })), state: publicState(p) }; };
  const pay = (p, c) => { for (const [k, v] of Object.entries(c)) if ((k === 'coins' ? p.coins || 0 : p[k]) < v) return `You need ${v} ${k === 'coins' ? 'arena coins' : k}.`; for (const [k, v] of Object.entries(c)) { if (k === 'coins') p.coins -= v; else p[k] -= v; } return null; };
  app.get('/api/shop', auth, (req, res) => { const o = shopOut(req.player); save(); res.json(o); });
  app.post('/api/shop/buy', auth, (req, res) => {
    const p = req.player, id = String(req.body.id || ''), o = shopOffers(p).find(x => x.id === id);
    if (!o) return fail(res, 'That offer is gone. The shop has new ones.'); if (o.bought) return fail(res, 'Already bought.');
    const e = pay(p, o.cost); if (e) return fail(res, e);
    p.shop.bought.push(id); giveAll(p, o.give); save(); res.json({ got: o, ...shopOut(p) });
  });
  app.post('/api/shop/refresh', auth, (req, res) => {
    const p = req.player; shopOffers(p); const c = refreshCost(p.shop); if (p.gems < c) return fail(res, `You need ${c} gems.`);
    p.gems -= c; p.shop.refresh++; save(); res.json(shopOut(p));
  });
  app.post('/api/shop/arena', auth, (req, res) => {
    const p = req.player; shopOffers(p); const o = ARENA_SHOP().find(x => x.id === String(req.body.id || ''));
    if (!o) return fail(res, 'Unknown item.'); if ((p.shop.arena[o.id] || 0) >= o.limit) return fail(res, 'Sold out for today.');
    const e = pay(p, o.cost); if (e) return fail(res, e);
    p.shop.arena[o.id] = (p.shop.arena[o.id] || 0) + 1; giveAll(p, o.give); save(); res.json({ got: o, ...shopOut(p) });
  });

  // ================= Airship expeditions =================
  function airship(p) {
    const a = p.airship = p.airship || { day: '', list: [] };
    if (a.day !== today()) { // new board each day; missions still flying stay on it
      const keep = a.list.filter(m => m.heroes && m.heroes.length && !m.claimed), r = rng(p.name + ':air:' + today());
      const top = heroKeys(p).map(k => heroPow(p, k)).sort((x, y) => y - x), avg = Math.max(200, Math.round(top.slice(0, 5).reduce((s, x) => s + x, 0) / Math.max(1, Math.min(5, top.length))));
      const fresh = Array.from({ length: 5 }, (_, i) => {
        const ri = Math.min(3, Math.floor(r() * r() * 4.3)), R = EXP_RAR[ri], hours = [1, 2, 4, 6, 8][Math.floor(r() * 5)], slots = Math.min(Math.max(1, heroKeys(p).length), 1 + Math.floor(r() * 3) + (ri > 1 ? 1 : 0));
        const petK = Object.keys(PETS)[Math.floor(r() * 6)], slot = PG.SLOTS[Math.floor(r() * PG.SLOTS.length)].id;
        const reward = { gold: Math.round(900 * hours * R.mul / 50) * 50, gems: Math.round(4 * hours * R.mul), items: { [slot]: Math.max(1, Math.round(hours * R.mul / 4)) }, essence: Math.round(3 * hours * R.mul) };
        if (ri >= 1 || r() < 0.4) reward.petShards = { [petK]: Math.max(2, Math.round(hours * R.mul / 2)) };
        return { id: today() + '-' + i, name: EXP_NAMES[Math.floor(r() * EXP_NAMES.length)], rarity: R.name, hours, slots, minPower: Math.round(avg * slots * R.req / 10) * 10, reward, heroes: [], endsAt: 0, claimed: false };
      });
      a.day = today(); a.list = [...keep, ...fresh];
    }
    return a;
  }
  const busy = p => new Set(airship(p).list.filter(m => m.heroes.length && !m.claimed).flatMap(m => m.heroes));
  const airOut = p => { const a = airship(p), b = busy(p);
    return { missions: a.list.map(m => ({ ...m, left: m.heroes.length ? Math.max(0, m.endsAt - now()) : null, rushCost: m.heroes.length && m.endsAt > now() ? Math.max(5, Math.ceil((m.endsAt - now()) / 360000)) : 0,
      heroInfo: m.heroes.map(k => ({ key: k, name: HEROES[k].name, color: HEROES[k].color, glyph: HEROES[k].glyph })) })),
      heroes: heroKeys(p).map(k => ({ key: k, name: HEROES[k].name, color: HEROES[k].color, glyph: HEROES[k].glyph, level: p.heroes[k].level, power: heroPow(p, k), busy: b.has(k) })).sort((x, y) => y.power - x.power), state: publicState(p) }; };
  app.get('/api/airship', auth, (req, res) => { const o = airOut(req.player); save(); res.json(o); });
  app.post('/api/airship/send', auth, (req, res) => {
    const p = req.player, m = airship(p).list.find(x => x.id === String(req.body.id || ''));
    if (!m || m.claimed) return fail(res, 'That mission is gone.'); if (m.heroes.length) return fail(res, 'Heroes are already on this mission.');
    const hs = [...new Set((Array.isArray(req.body.heroes) ? req.body.heroes : []).map(String))];
    if (hs.length < 1 || hs.length > m.slots) return fail(res, `Send 1 to ${m.slots} heroes.`);
    const b = busy(p); if (hs.some(k => !p.heroes[k] || TITANS[k] || b.has(k))) return fail(res, 'One of those heroes is busy on another mission.');
    const pw = hs.reduce((s, k) => s + heroPow(p, k), 0); if (pw < m.minPower) return fail(res, `Not strong enough: ${pw} of ${m.minPower} power needed.`);
    m.heroes = hs; m.endsAt = now() + m.hours * 3.6e6; track(p, 'battles'); save(); res.json(airOut(p));
  });
  app.post('/api/airship/rush', auth, (req, res) => {
    const p = req.player, m = airship(p).list.find(x => x.id === String(req.body.id || ''));
    if (!m || !m.heroes.length || m.claimed) return fail(res, 'That mission is not flying.'); if (m.endsAt <= now()) return fail(res, 'It\'s already back.');
    const c = Math.max(5, Math.ceil((m.endsAt - now()) / 360000)); if (p.gems < c) return fail(res, `You need ${c} gems.`);
    p.gems -= c; m.endsAt = now(); save(); res.json(airOut(p));
  });
  app.post('/api/airship/claim', auth, (req, res) => {
    const p = req.player, a = airship(p), m = a.list.find(x => x.id === String(req.body.id || ''));
    if (!m || !m.heroes.length || m.claimed) return fail(res, 'Nothing to collect there.'); if (m.endsAt > now()) return fail(res, 'Still flying.');
    m.claimed = true; giveAll(p, m.reward); if (m.day !== today()) a.list = a.list.filter(x => !(x.claimed && !x.id.startsWith(today())));
    save(); res.json({ reward: m.reward, ...airOut(p) });
  });

  // ================= Grand Arena: three teams, best of three =================
  function grand(p) {
    const g = p.grand = p.grand || { points: 1000, wins: 0, losses: 0, day: '', used: 0, rewardDay: '', teams: null, opps: null, oppsAt: 0 };
    if (g.day !== today()) { g.day = today(); g.used = 0; }
    return g;
  }
  const snake = keys => { const t = [[], [], []]; keys.slice(0, 15).forEach((k, i) => { const r = Math.floor(i / 3), c = i % 3; t[r % 2 ? 2 - c : c].push(k); }); return t; };
  function teamsOf(p) { const g = grand(p), ok = g.teams && g.teams.every(t => t.every(k => p.heroes[k])) && g.teams.every(t => t.length);
    return ok ? g.teams : snake(heroKeys(p).sort((x, y) => heroPow(p, y) - heroPow(p, x))); }
  const squad = (p, keys) => keys.filter(k => p.heroes[k]).map(k => { const h = p.heroes[k]; return { key: k, level: h.level, stars: h.stars, rank: h.rank || 0, gear: { ...(h.gear || {}) }, skill: h.skill || 1, petBonus: h.petBonus }; });
  const tPow = t => t.reduce((s, h) => s + power(heroStats(h.key, h.level, h.stars, h)), 0);
  const gTier = pts => [...GRAND_TIERS].reverse().find(t => pts >= t.min);
  function makeGrandOpps(p) {
    const g = grand(p), mine = teamsOf(p).map(t => squad(p, t)), allMine = mine.flat(), avg = Math.max(1, Math.round(allMine.reduce((s, h) => s + h.level, 0) / Math.max(1, allMine.length)));
    const real = Object.values(db.users).map(u => u.player).filter(o => o.name.toLowerCase() !== p.name.toLowerCase() && heroKeys(o).length >= 3)
      .map(o => ({ id: 'p:' + o.name.toLowerCase(), name: o.name, points: grand(o).points, teams: teamsOf(o).map(t => squad(o, t)), bot: false }))
      .sort((x, y) => Math.abs(x.points - g.points) - Math.abs(y.points - g.points)).slice(0, 3);
    const keys = Object.keys(HEROES).filter(k => !TITANS[k]), opps = [...real];
    while (opps.length < 3) { const lv = Math.max(1, avg + [-1, 0, 1][opps.length % 3]), pool = [...keys].sort(() => Math.random() - 0.5);
      const teams = mine.map((t, i) => pool.slice(i * 5, i * 5 + Math.max(1, t.length)).map(k => ({ key: k, level: lv, stars: 1 })));
      opps.push({ id: 'b:' + crypto.randomBytes(4).toString('hex'), name: BOT_NAMES[crypto.randomInt(0, BOT_NAMES.length)] + ' (bot)', points: Math.max(900, g.points + crypto.randomInt(-80, 81)), teams, bot: true }); }
    g.opps = opps.map(o => ({ ...o, power: o.teams.reduce((s, t) => s + tPow(t), 0) })); g.oppsAt = now(); return g.opps;
  }
  const hInfo = h => ({ key: h.key, level: h.level, name: HEROES[h.key].name, color: HEROES[h.key].color, glyph: HEROES[h.key].glyph });
  function grandOut(p) {
    const g = grand(p); if (!g.opps || now() - g.oppsAt > 30 * 60e3) makeGrandOpps(p);
    const teams = teamsOf(p);
    return { points: g.points, tier: gTier(g.points), tiers: GRAND_TIERS, wins: g.wins, losses: g.losses, triesLeft: Math.max(0, GRAND_TRIES - g.used), tries: GRAND_TRIES, rewardReady: g.rewardDay !== today(), coins: p.coins || 0,
      unlocked: heroKeys(p).length >= 3, teams: teams.map(t => squad(p, t).map(h => ({ ...hInfo(h), power: power(heroStats(h.key, h.level, h.stars, h)) }))),
      heroes: heroKeys(p).map(k => ({ ...hInfo({ key: k, level: p.heroes[k].level }), power: heroPow(p, k) })).sort((x, y) => y.power - x.power),
      opps: g.opps.map(o => ({ id: o.id, name: o.name, points: o.points, power: o.power, bot: o.bot, teams: o.teams.map(t => t.map(hInfo)) })),
      top: Object.values(db.users).map(u => ({ name: u.player.name, points: grand(u.player).points })).sort((x, y) => y.points - x.points).slice(0, 10), state: publicState(p) };
  }
  app.get('/api/grand', auth, (req, res) => { const o = grandOut(req.player); save(); res.json(o); });
  app.post('/api/grand/refresh', auth, (req, res) => { makeGrandOpps(req.player); save(); res.json(grandOut(req.player)); });
  app.post('/api/grand/teams', auth, (req, res) => {
    const p = req.player, t = req.body.teams;
    if (!Array.isArray(t) || t.length !== 3) return fail(res, 'Make three teams.');
    const clean = t.map(x => (Array.isArray(x) ? x : []).map(String).slice(0, 5)), flat = clean.flat();
    if (clean.some(x => !x.length)) return fail(res, 'Every team needs at least one hero.');
    if (new Set(flat).size !== flat.length) return fail(res, 'A hero can only be in one team.');
    if (flat.some(k => !p.heroes[k] || TITANS[k])) return fail(res, 'Use your own heroes.');
    grand(p).teams = clean; grand(p).opps = null; save(); res.json(grandOut(p));
  });
  app.post('/api/grand/daily', auth, (req, res) => {
    const p = req.player, g = grand(p); if (g.rewardDay === today()) return fail(res, 'Grand Arena reward already collected today.');
    const t = gTier(g.points); g.rewardDay = today(); p.gems += t.gems; p.coins = (p.coins || 0) + t.coins; save(); res.json({ reward: { gems: t.gems, coins: t.coins }, ...grandOut(p) });
  });
  const startRound = (p, s) => {
    const r = s.round, team = s.mine[r], enemies = s.opp.teams[r].map(h => ({ ...h, hero: true }));
    const seed = crypto.randomInt(1, 2 ** 31), id = crypto.randomBytes(12).toString('hex');
    pending.set(id, { user: p.name.toLowerCase(), seed, team, enemies, grand: s, at: now() });
    return { battleId: id, seed, units: buildUnits(team, enemies), stage: { chapter: 3, stage: 'Grand Arena', chapterName: `Battle ${r + 1} of 3 · vs ${s.opp.name}`, arena: true, grand: { round: r + 1, results: s.results } } };
  };
  app.post('/api/grand/start', auth, (req, res) => {
    const p = req.player, g = grand(p);
    if (heroKeys(p).length < 3) return fail(res, 'Grand Arena opens when you have 3 heroes.');
    if (g.used >= GRAND_TRIES) return fail(res, 'No Grand Arena fights left today. Come back tomorrow!');
    const o = (g.opps || []).find(x => x.id === String(req.body.opp || '')); if (!o) return fail(res, 'That opponent is gone. Refresh the list.');
    g.used++; const s = { opp: o, mine: teamsOf(p).map(t => squad(p, t)), round: 0, results: [] };
    save(); res.json({ ...startRound(p, s), state: publicState(p) });
  });
  // called from /api/battle/finish for a Grand Arena round
  ctx.grandFinish = (p, b, result, res) => {
    const s = b.grand, g = grand(p); s.results.push(result.win); s.round++; track(p, 'battles'); if (result.win) track(p, 'wins');
    const w = s.results.filter(Boolean).length, l = s.results.length - w;
    if (w < 2 && l < 2) return res.json({ win: result.win, grand: { round: s.round, results: s.results, done: false, next: startRound(p, s) }, state: publicState(p) });
    const won = w >= 2, diff = Math.max(-15, Math.min(15, Math.round((s.opp.points - g.points) / 10))), change = won ? 30 + diff : -Math.max(8, 15 - diff);
    g.points = Math.max(0, g.points + change); won ? g.wins++ : g.losses++;
    const rewards = won ? { gold: 2500, gems: 40, coins: 60, win: true } : { gold: 600, coins: 15, win: false };
    p.gold += rewards.gold; p.gems += rewards.gems || 0; p.coins = (p.coins || 0) + rewards.coins;
    if (s.opp.id.startsWith('p:')) { const d = db.users[s.opp.id.slice(2)]; if (d) { const dg = grand(d.player); dg.points = Math.max(0, dg.points + (won ? -8 : 8)); } }
    makeGrandOpps(p); save();
    res.json({ win: won, rewards, grand: { round: s.round, results: s.results, done: true, change, points: g.points, opponent: s.opp.name }, state: publicState(p) });
  };
  ctx.arenaCoins = (p, win) => { p.coins = (p.coins || 0) + (win ? 30 : 10); };
  ctx.syncPets = syncPets;
}
module.exports = { install, PETS };
