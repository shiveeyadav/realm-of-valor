// Realm of Valor — Guild War, Valor Pass, Hall of Fame, friends + energy gifts, tutorial and "energy is full" e-mails.
// Like Hero Wars: guilds fight a weekly war, a monthly pass rewards playing, raid damage has a weekly Hall of Fame.
const crypto = require('crypto'), fs = require('fs');

// Clock that tests can move forward (TIME_SHIFT_FILE holds an offset in ms).
function clock() { let off = 0; const f = process.env.TIME_SHIFT_FILE; if (f) { try { off = +fs.readFileSync(f, 'utf8') || 0; } catch (_) {} } return Date.now() + off; }
const dayOf = t => new Date(t).toISOString().slice(0, 10);
function weekStart(t) { const d = new Date(t); const wd = (d.getUTCDay() + 6) % 7; return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - wd); }
const weekKey = t => dayOf(weekStart(t));
const seasonKey = t => new Date(t).toISOString().slice(0, 7);

const WAR_TRIES = 2, WAR_FIRST = 3, WAR_AGAIN = 1, BOT_GUILDS = ['Shadow Legion', 'Iron Wolves', 'Crimson Pact', 'Storm Riders', 'Ashen Crown', 'Frost Giants'];
const WAR_REWARD = { won: { gems: 300, gold: 20000, items: 3 }, draw: { gems: 180, gold: 12000, items: 2 }, lost: { gems: 100, gold: 8000, items: 1 } };
const PASS_LEVELS = 30, PASS_XP = 100, PASS_PREMIUM = 800, PASS_XP_FOR = { battles: 10, wins: 10, summons: 15, levelups: 5, supers: 2 };
const passFree = i => i % 10 === 0 ? { gems: 100 } : i % 5 === 0 ? { gems: 50 } : i % 3 === 0 ? { energy: 20 } : { gold: 1500 + i * 100 };
const passPrem = i => i === PASS_LEVELS ? { summon: 2, gems: 300 } : i % 10 === 0 ? { summon: 1 } : i % 5 === 0 ? { gems: 120 } : i % 2 === 0 ? { items: 2 } : { gold: 3000 + i * 200 };
const HOF_REWARD = rank => rank === 1 ? { gems: 600 } : rank <= 3 ? { gems: 350 } : rank <= 10 ? { gems: 180 } : { gems: 60 };
const FRIEND_MAX = 30, GIFT_ENERGY = 5, GIFTS_PER_DAY = 10;

function install(ctx) {
  const { app, auth, db, save, publicState, pending, buildUnits, power, heroStats, HEROES, TITANS, track, syncEnergy, BOT_NAMES, arenaTeam, dropItems, summonOne, sendMail, guildOf, PUBLIC_URL, ENERGY_MAX, giveBasic, trackHooks } = ctx;
  const fail = (res, msg, code = 400) => res.status(code).json({ error: msg });
  const lc = s => String(s || '').toLowerCase();
  const playerBy = n => db.users[lc(n)] ? db.users[lc(n)].player : null;
  const teamPow = team => team.reduce((s, h) => s + power(heroStats(h.key, h.level, h.stars, h)), 0);
  function giveR(p, r) { // gold, gems, energy, items, summon
    const out = { ...r }; giveBasic(p, r);
    if (r.items) out.items = dropItems(p, r.items);
    if (r.summon) out.summoned = Array.from({ length: r.summon }, () => summonOne(p));
    return out;
  }
  const rng = seed => { let h = crypto.createHash('sha256').update(seed).digest(), i = 0; return () => { if (i > 28) { h = crypto.createHash('sha256').update(h).digest(); i = 0; } const v = h.readUInt32BE(i) / 2 ** 32; i += 4; return v; }; };

  // ================= Guild War (weekly) =================
  function guildAvgLevel(g) { const ls = g.members.map(n => playerBy(n)).filter(Boolean).flatMap(p => arenaTeam(p).map(h => h.level)); return Math.max(1, Math.round(ls.reduce((a, b) => a + b, 0) / Math.max(1, ls.length))); }
  function botMembers(g, wk) {
    const r = rng(g.id + ':' + wk), n = Math.max(3, Math.min(10, g.members.length)), lv = guildAvgLevel(g), keys = Object.keys(HEROES).filter(k => !TITANS[k]);
    const ps = g.members.map(m => playerBy(m)).filter(Boolean), size = Math.max(2, Math.min(5, Math.round(ps.reduce((a, p) => a + arenaTeam(p).length, 0) / Math.max(1, ps.length))));
    // enemies from weaker to a bit stronger than the guild, so everyone has someone they can beat
    return Array.from({ length: n }, (_, i) => { const l = Math.max(1, Math.round(lv * (0.75 + 0.4 * i / Math.max(1, n - 1)))); const team = [...keys].sort(() => r() - .5).slice(0, size).map(k => ({ key: k, level: l, stars: i === n - 1 ? 2 : 1 })); return { id: 'b' + i, name: BOT_NAMES[Math.floor(r() * BOT_NAMES.length)] + ' ' + (i + 1), team }; });
  }
  function warTotal(w, t) { if (w.opp) { const o = db.guilds[w.opp]; if (!o) return w.oppFinal || 0; if (o.war && o.war.week === w.week) return o.war.pts; if (o.warPrev && o.warPrev.week === w.week) return o.warPrev.us; return 0; }
    const days = Math.max(0, Math.min(7, (t - Date.parse(w.week + 'T00:00:00Z')) / 864e5)); return Math.floor(days * w.botRate); }
  function war(g) {
    const t = clock(), wk = weekKey(t);
    if (g.war && g.war.week !== wk) { // the week is over: settle it
      const w = g.war, us = w.pts, them = warTotal(w, Date.parse(w.week + 'T00:00:00Z') + 7 * 864e5);
      g.warPrev = { week: w.week, us, them, oppName: w.oppName, result: us > them ? 'won' : us === them ? 'draw' : 'lost', part: Object.keys(w.part || {}), claimed: [] };
      if (g.warPrev.part.length) (g.chat = g.chat || []).push({ sys: true, text: `Guild War vs ${w.oppName}: ${us} – ${them}. ${us > them ? 'Victory!' : us === them ? 'A draw.' : 'Defeat.'} Collect your war chest.`, at: Date.now() });
      g.war = null;
    }
    if (!g.war) {
      const foe = Object.values(db.guilds).filter(x => x.id !== g.id && x.members.length && (!x.war || x.war.week !== wk)).sort((a, b) => Math.abs(a.level - g.level) - Math.abs(b.level - g.level) || Math.abs(a.members.length - g.members.length) - Math.abs(b.members.length - g.members.length))[0];
      if (foe) { // settle the foe's old week first so its result is kept
        if (foe.war && foe.war.week !== wk) war(foe);
        g.war = { week: wk, opp: foe.id, oppName: foe.name, pts: 0, part: {}, tries: {}, beaten: {}, log: [] };
        foe.war = { week: wk, opp: g.id, oppName: g.name, pts: 0, part: {}, tries: {}, beaten: {}, log: [] };
      } else {
        const r = rng(g.id + ':name:' + wk);
        g.war = { week: wk, opp: null, oppName: BOT_GUILDS[Math.floor(r() * BOT_GUILDS.length)], bots: botMembers(g, wk), botRate: Math.max(2, g.members.length * 1.6), pts: 0, part: {}, tries: {}, beaten: {}, log: [] };
      }
    }
    return g.war;
  }
  function warTargets(g, w) {
    if (w.opp) { const o = db.guilds[w.opp]; if (!o) return []; return o.members.map(n => playerBy(n)).filter(p => p && p.team && p.team.length).map(p => ({ id: 'p:' + lc(p.name), name: p.name, team: arenaTeam(p) })); }
    return w.bots.map(b => ({ id: b.id, name: b.name, team: b.team }));
  }
  function warView(g, p) {
    const w = war(g), me = lc(p.name), t = clock(), d = dayOf(t), tr = w.tries[me] && w.tries[me].day === d ? w.tries[me].n : 0;
    return { week: w.week, endsAt: Date.parse(w.week + 'T00:00:00Z') + 7 * 864e5, oppName: w.oppName, bot: !w.opp, us: w.pts, them: warTotal(w, t), triesLeft: WAR_TRIES - tr, tries: WAR_TRIES, first: WAR_FIRST, again: WAR_AGAIN,
      targets: warTargets(g, w).map(x => ({ id: x.id, name: x.name, power: teamPow(x.team), beaten: w.beaten[x.id] || 0, team: x.team.map(h => ({ key: h.key, level: h.level, name: HEROES[h.key] ? HEROES[h.key].name : h.key, glyph: HEROES[h.key] ? HEROES[h.key].glyph : '?', color: HEROES[h.key] ? HEROES[h.key].color : '#888' })) })),
      log: (w.log || []).slice(-15).reverse(), myPts: (w.part || {})[me] || 0,
      prev: g.warPrev ? { week: g.warPrev.week, us: g.warPrev.us, them: g.warPrev.them, oppName: g.warPrev.oppName, result: g.warPrev.result, canClaim: g.warPrev.part.includes(me) && !g.warPrev.claimed.includes(me), reward: WAR_REWARD[g.warPrev.result] } : null };
  }
  app.get('/api/guild/war', auth, (req, res) => { const p = req.player, g = guildOf(p); if (!g) return fail(res, 'Join a guild first.'); const v = warView(g, p); save(); res.json({ war: v }); });
  app.post('/api/guild/war/start', auth, (req, res) => {
    const p = req.player, g = guildOf(p), me = lc(p.name); if (!g) return fail(res, 'Join a guild first.');
    const w = war(g), d = dayOf(clock()); if (!w.tries[me] || w.tries[me].day !== d) w.tries[me] = { day: d, n: 0 };
    if (w.tries[me].n >= WAR_TRIES) return fail(res, 'No war attacks left today. Come back tomorrow.');
    const tg = warTargets(g, w).find(x => x.id === String(req.body.target || '')); if (!tg) return fail(res, 'That enemy is not in this war.');
    const team = arenaTeam(p); if (!team.length) return fail(res, 'Put heroes in your team first.');
    w.tries[me].n++;
    const enemies = tg.team.map(h => ({ ...h, hero: true })), seed = crypto.randomInt(1, 2 ** 31), id = crypto.randomBytes(12).toString('hex');
    pending.set(id, { user: me, seed, team, enemies, at: Date.now(), war: { guild: g.id, week: w.week, target: tg.id, name: tg.name } }); save();
    res.json({ battleId: id, seed, units: buildUnits(team, enemies), stage: { chapter: 3, stage: 1, chapterName: `Guild War · vs ${w.oppName} · ${tg.name}`, boss: false, tower: true }, state: publicState(p) });
  });
  ctx.warFinish = (p, b, result, res) => {
    const g = db.guilds[b.war.guild], me = lc(p.name); track(p, 'battles'); let pts = 0; const rewards = { gold: 500, gems: 0, win: result.win };
    if (result.win) { track(p, 'wins'); rewards.gold = 1200; rewards.items = dropItems(p, 1);
      if (g && g.war && g.war.week === b.war.week) { const w = g.war; pts = w.beaten[b.war.target] ? WAR_AGAIN : WAR_FIRST; w.beaten[b.war.target] = (w.beaten[b.war.target] || 0) + 1; w.pts += pts; w.part[me] = (w.part[me] || 0) + pts;
        w.log = (w.log || []).concat({ by: p.name, vs: b.war.name, pts, at: Date.now() }).slice(-60); } }
    else if (g && g.war && g.war.week === b.war.week) g.war.part[me] = g.war.part[me] || 0; // tried: still counts for the war chest
    p.gold += rewards.gold; save(); res.json({ win: result.win, rewards, war: { pts, ...(g ? { us: g.war ? g.war.pts : 0 } : {}) }, state: publicState(p) });
  };
  app.post('/api/guild/war/claim', auth, (req, res) => {
    const p = req.player, g = guildOf(p), me = lc(p.name); if (!g) return fail(res, 'Join a guild first.'); war(g);
    const pv = g.warPrev; if (!pv || !pv.part.includes(me) || pv.claimed.includes(me)) return fail(res, 'No war chest to collect.');
    pv.claimed.push(me); const got = giveR(p, WAR_REWARD[pv.result]); save(); res.json({ reward: got, result: pv.result, state: publicState(p) });
  });

  // ================= Valor Pass (monthly) =================
  function pass(p) { const s = seasonKey(clock()); if (!p.pass || p.pass.season !== s) p.pass = { season: s, xp: 0, free: [], prem: [], premium: false }; return p.pass; }
  trackHooks.push((p, key, n) => { const x = PASS_XP_FOR[key]; if (x) pass(p).xp += x * n; });
  function passView(p) {
    const s = pass(p), lv = Math.min(PASS_LEVELS, Math.floor(s.xp / PASS_XP)), t = clock(), d = new Date(t), end = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
    return { season: s.season, xp: s.xp, level: lv, levels: PASS_LEVELS, perLevel: PASS_XP, premium: s.premium, premiumCost: PASS_PREMIUM, endsAt: end, xpFor: PASS_XP_FOR,
      rows: Array.from({ length: PASS_LEVELS }, (_, i) => ({ level: i + 1, free: passFree(i + 1), prem: passPrem(i + 1), freeGot: s.free.includes(i + 1), premGot: s.prem.includes(i + 1), open: lv >= i + 1 })) };
  }
  app.get('/api/pass', auth, (req, res) => { const v = passView(req.player); save(); res.json({ pass: v }); });
  app.post('/api/pass/premium', auth, (req, res) => { const p = req.player, s = pass(p); if (s.premium) return fail(res, 'You already have the Valor Pass+.');
    if (p.gems < PASS_PREMIUM) return fail(res, `You need ${PASS_PREMIUM} gems.`); p.gems -= PASS_PREMIUM; s.premium = true; save(); res.json({ pass: passView(p), state: publicState(p) }); });
  app.post('/api/pass/claim', auth, (req, res) => {
    const p = req.player, s = pass(p), lv = Math.min(PASS_LEVELS, Math.floor(s.xp / PASS_XP)), got = [];
    const want = req.body.all ? Array.from({ length: lv }, (_, i) => [i + 1, 'free']).concat(s.premium ? Array.from({ length: lv }, (_, i) => [i + 1, 'prem']) : []) : [[+req.body.level, req.body.track === 'prem' ? 'prem' : 'free']];
    for (const [l, tr] of want) {
      if (!(l >= 1 && l <= lv)) { if (!req.body.all) return fail(res, 'Reach that level first.'); continue; }
      if (tr === 'prem' && !s.premium) return fail(res, 'Get the Valor Pass+ to open this reward.');
      if (s[tr].includes(l)) { if (!req.body.all) return fail(res, 'Already collected.'); continue; }
      s[tr].push(l); got.push(giveR(p, tr === 'prem' ? passPrem(l) : passFree(l)));
    }
    if (!got.length) return fail(res, 'Nothing to collect right now.');
    save(); res.json({ got, pass: passView(p), state: publicState(p) });
  });

  // ================= Hall of Fame (weekly raid damage) =================
  function hofRoll() {
    const wk = weekKey(clock()); if (db.hofWeek === wk) return wk;
    if (db.hofWeek) { const rows = Object.values(db.users).map(u => u.player).filter(p => p.hof && p.hof.week === db.hofWeek && p.hof.dmg > 0).sort((a, b) => b.hof.dmg - a.hof.dmg);
      db.hofPrev = { week: db.hofWeek, top: rows.slice(0, 10).map(p => ({ name: p.name, dmg: Math.round(p.hof.dmg) })), ranks: Object.fromEntries(rows.map((p, i) => [lc(p.name), i + 1])), claimed: [] }; }
    db.hofWeek = wk; return wk;
  }
  ctx.hofAdd = (p, dmg) => { const wk = hofRoll(); if (!p.hof || p.hof.week !== wk) p.hof = { week: wk, dmg: 0 }; p.hof.dmg += dmg; };
  app.get('/api/hof', auth, (req, res) => {
    const p = req.player, wk = hofRoll(), me = lc(p.name), rows = Object.values(db.users).map(u => u.player).filter(x => x.hof && x.hof.week === wk && x.hof.dmg > 0).sort((a, b) => b.hof.dmg - a.hof.dmg);
    const my = rows.findIndex(x => lc(x.name) === me), pv = db.hofPrev, pr = pv && pv.ranks[me]; save();
    res.json({ week: wk, endsAt: Date.parse(wk + 'T00:00:00Z') + 7 * 864e5, top: rows.slice(0, 20).map(x => ({ name: x.name, guild: x.guild && db.guilds[x.guild] ? db.guilds[x.guild].name : '', dmg: Math.round(x.hof.dmg) })),
      me: { rank: my >= 0 ? my + 1 : null, dmg: p.hof && p.hof.week === wk ? Math.round(p.hof.dmg) : 0 }, rewards: [[1, HOF_REWARD(1)], ['2–3', HOF_REWARD(2)], ['4–10', HOF_REWARD(4)], ['11+', HOF_REWARD(11)]],
      prev: pv ? { week: pv.week, top: pv.top.slice(0, 3), myRank: pr || null, canClaim: !!pr && !pv.claimed.includes(me), reward: pr ? HOF_REWARD(pr) : null } : null });
  });
  app.post('/api/hof/claim', auth, (req, res) => { const p = req.player, me = lc(p.name); hofRoll(); const pv = db.hofPrev, r = pv && pv.ranks[me];
    if (!r || pv.claimed.includes(me)) return fail(res, 'No Hall of Fame reward to collect.'); pv.claimed.push(me); const got = giveR(p, HOF_REWARD(r)); save(); res.json({ reward: got, rank: r, state: publicState(p) }); });

  // ================= Friends + daily energy gifts =================
  const fr = p => { p.friends = p.friends || []; p.freq = p.freq || []; p.giftsIn = p.giftsIn || []; p.giftSent = p.giftSent || {}; return p; };
  function friendsView(p) {
    fr(p); const d = dayOf(clock()), got = p.giftGot && p.giftGot.day === d ? p.giftGot.n : 0;
    const one = n => { const o = playerBy(n); return o ? { name: o.name, power: ctx.teamPower(o), stage: o.stage || 0, guild: o.guild && db.guilds[o.guild] ? db.guilds[o.guild].name : '', online: Date.now() - (o.seen || 0) < 10 * 60e3, canGift: p.giftSent[n] !== d } : null; };
    const sugg = Object.values(db.users).map(u => u.player).filter(o => lc(o.name) !== lc(p.name) && !p.friends.includes(lc(o.name)) && !p.freq.includes(lc(o.name)) && !fr(o).freq.includes(lc(p.name)))
      .sort((a, b) => (b.guild && b.guild === p.guild) - (a.guild && a.guild === p.guild) || Math.abs(ctx.teamPower(a) - ctx.teamPower(p)) - Math.abs(ctx.teamPower(b) - ctx.teamPower(p))).slice(0, 5).map(o => ({ name: o.name, power: ctx.teamPower(o), sameGuild: !!(o.guild && o.guild === p.guild) }));
    return { friends: p.friends.map(one).filter(Boolean), requests: p.freq.map(one).filter(Boolean).map(x => ({ name: x.name, power: x.power })), max: FRIEND_MAX,
      gifts: p.giftsIn.length, giftEnergy: GIFT_ENERGY, giftsLeftToday: GIFTS_PER_DAY - got, suggestions: sugg };
  }
  app.get('/api/friends', auth, (req, res) => { const v = friendsView(req.player); save(); res.json(v); });
  app.post('/api/friends/add', auth, (req, res) => {
    const p = fr(req.player), me = lc(p.name), n = lc(String(req.body.name || '').trim()), o = playerBy(n);
    if (!o) return fail(res, 'No player with that name.', 404); if (n === me) return fail(res, 'That is you!');
    if (p.friends.includes(n)) return fail(res, 'You are already friends.'); fr(o);
    if (p.friends.length >= FRIEND_MAX) return fail(res, `You can have up to ${FRIEND_MAX} friends.`);
    if (p.freq.includes(n)) { p.freq = p.freq.filter(x => x !== n); if (o.friends.length >= FRIEND_MAX) return fail(res, 'Their friends list is full.'); p.friends.push(n); o.friends.push(me); save(); return res.json({ added: true, ...friendsView(p) }); }
    if (o.freq.includes(me)) return fail(res, 'Request already sent. Waiting for them to accept.');
    o.freq.push(me); o.freq = o.freq.slice(-50); save(); res.json({ requested: true, ...friendsView(p) });
  });
  app.post('/api/friends/accept', auth, (req, res) => {
    const p = fr(req.player), me = lc(p.name), n = lc(req.body.name), o = playerBy(n); if (!o || !p.freq.includes(n)) return fail(res, 'No request from that player.'); fr(o);
    p.freq = p.freq.filter(x => x !== n); if (req.body.no) { save(); return res.json(friendsView(p)); }
    if (p.friends.length >= FRIEND_MAX || o.friends.length >= FRIEND_MAX) return fail(res, 'A friends list is full.');
    if (!p.friends.includes(n)) p.friends.push(n); if (!o.friends.includes(me)) o.friends.push(me); save(); res.json(friendsView(p));
  });
  app.post('/api/friends/remove', auth, (req, res) => { const p = fr(req.player), me = lc(p.name), n = lc(req.body.name), o = playerBy(n); if (!p.friends.includes(n)) return fail(res, 'Not in your friends.');
    p.friends = p.friends.filter(x => x !== n); if (o) fr(o).friends = o.friends.filter(x => x !== me); save(); res.json(friendsView(p)); });
  app.post('/api/friends/gift', auth, (req, res) => {
    const p = fr(req.player), me = lc(p.name), d = dayOf(clock()), names = req.body.all ? p.friends.filter(n => p.giftSent[n] !== d) : [lc(req.body.name)]; let sent = 0;
    for (const n of names) { if (!p.friends.includes(n)) { if (!req.body.all) return fail(res, 'Not in your friends.'); continue; } if (p.giftSent[n] === d) { if (!req.body.all) return fail(res, 'You already sent them a gift today.'); continue; }
      const o = playerBy(n); if (!o) continue; fr(o).giftsIn.push({ from: p.name, at: Date.now() }); o.giftsIn = o.giftsIn.slice(-60); p.giftSent[n] = d; sent++; }
    if (!sent) return fail(res, 'No friends left to send a gift to today.');
    p.gold += 100 * sent; save(); res.json({ sent, gold: 100 * sent, ...friendsView(p), state: publicState(p) });
  });
  app.post('/api/friends/collect', auth, (req, res) => {
    const p = fr(req.player), d = dayOf(clock()); if (!p.giftGot || p.giftGot.day !== d) p.giftGot = { day: d, n: 0 };
    const can = Math.min(p.giftsIn.length, GIFTS_PER_DAY - p.giftGot.n); if (!p.giftsIn.length) return fail(res, 'No gifts waiting.'); if (can <= 0) return fail(res, `You can open ${GIFTS_PER_DAY} gifts a day. The rest wait for tomorrow.`);
    const from = p.giftsIn.splice(0, can).map(x => x.from); p.giftGot.n += can; syncEnergy(p); p.energy += can * GIFT_ENERGY; save();
    res.json({ opened: can, energy: can * GIFT_ENERGY, from, ...friendsView(p), state: publicState(p) });
  });

  // ================= Achievements (one-time milestones with gem rewards, like Hero Wars) =================
  trackHooks.push((p, key, n) => { p.life = p.life || {}; p.life[key] = (p.life[key] || 0) + n; });
  const fmtK = v => v >= 1000 ? (v / 1000) + 'k' : String(v);
  const tiers = (id, name, icon, vals, gems, get) => vals.map((v, i) => ({ id: `${id}${v}`, name: name(v), icon, goal: v, gems: gems[i], get }));
  const ACH = [
    ...tiers('stage', v => `Clear ${v} campaign stages`, '⚔️', [5, 15, 30, 60], [30, 60, 120, 250], p => p.stage || 0),
    ...tiers('heroes', v => `Have ${v} heroes`, '🧙', [5, 10, 15], [40, 100, 200], p => Object.keys(p.heroes).filter(k => !TITANS[k]).length),
    ...tiers('stars', v => `Get a hero to ${v} stars`, '⭐', [3, 5, 6], [40, 120, 300], p => Math.max(0, ...Object.values(p.heroes).map(h => h.stars || 1))),
    ...tiers('power', v => `Reach ${fmtK(v)} team power`, '💪', [5000, 15000, 40000], [50, 120, 300], p => ctx.teamPower(p)),
    ...tiers('wins', v => `Win ${v} battles`, '🏆', [25, 100, 500], [40, 100, 300], p => Math.max((p.life || {}).wins || 0, p.wins || 0)),
    ...tiers('summon', v => `Summon ${v} heroes`, '🔮', [10, 50], [50, 150], p => (p.life || {}).summons || 0),
    ...tiers('arena', v => `Win ${v} arena fights`, '🏟️', [1, 10, 50], [20, 80, 250], p => (p.arena && p.arena.wins) || 0),
    ...tiers('tower', v => `Reach Tower floor ${v}`, '🗼', [10, 20, 30], [40, 100, 250], p => (p.tower && p.tower.best) || 0),
    ...tiers('titans', v => `Unlock ${v} titan${v > 1 ? 's' : ''}`, '🗿', [1, 3], [50, 150], p => Object.keys(p.titans || {}).length),
    ...tiers('friends', v => `Make ${v} friend${v > 1 ? 's' : ''}`, '🤝', [1, 5], [20, 60], p => (p.friends || []).length),
    { id: 'guild1', name: 'Join a guild', icon: '🏰', goal: 1, gems: 50, get: p => p.guild ? 1 : 0 },
  ];
  const achList = p => { const got = p.achGot || []; return ACH.map(a => { const have = Math.min(a.goal, a.get(p)); return { id: a.id, name: a.name, icon: a.icon, goal: a.goal, have, gems: a.gems, done: have >= a.goal, claimed: got.includes(a.id) }; }); };
  ctx.achReady = p => achList(p).filter(a => a.done && !a.claimed).length;
  app.get('/api/achievements', auth, (req, res) => { const l = achList(req.player); res.json({ list: l, done: l.filter(a => a.claimed).length, total: l.length }); });
  app.post('/api/achievements/claim', auth, (req, res) => {
    const p = req.player, l = achList(p).filter(a => a.done && !a.claimed && (req.body.all || a.id === req.body.id));
    if (!l.length) return fail(res, req.body.all ? 'Nothing to collect yet.' : 'Not finished yet, or already collected.');
    p.achGot = (p.achGot || []).concat(l.map(a => a.id)); const gems = l.reduce((s, a) => s + a.gems, 0); p.gems += gems; save();
    res.json({ gems, claimed: l.map(a => a.id), list: achList(p), state: publicState(p) });
  });

  // ================= Tutorial + mail settings =================
  app.post('/api/tutorial', auth, (req, res) => { req.player.tutDone = true; save(); res.json({ state: publicState(req.player) }); });
  app.post('/api/settings/mail', auth, (req, res) => { req.player.mailEnergy = !!req.body.energy; save(); res.json({ state: publicState(req.player) }); });
  const unsubTok = (n, u) => crypto.createHash('sha256').update('unsub:' + n + ':' + (u.pw || '')).digest('hex').slice(0, 24);
  const html = (res, code, h) => { res.statusCode = code; res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end(h); };
  app.get('/api/unsub', (req, res) => { const q = new URL(req.url, 'http://x').searchParams, n = lc(q.get('u')), u = db.users[n];
    if (!u || String(q.get('t') || '') !== unsubTok(n, u)) return html(res, 400, '<p style="font-family:sans-serif">That link is not valid.</p>');
    u.player.mailEnergy = false; save(); html(res, 200, '<div style="font-family:sans-serif;max-width:420px;margin:60px auto;text-align:center"><h2>Done</h2><p>We will not e-mail you when your energy is full. You can switch it back on in the game under Ranks → Settings.</p><a href="/">Back to Realm of Valor</a></div>'); });

  // "Your energy is full" e-mail: at most once a day, only when the player has been away for 2 hours.
  async function energyMails() {
    for (const [n, u] of Object.entries(db.users)) {
      const p = u.player; if (!u.email || p.mailEnergy === false) continue; syncEnergy(p);
      if (p.energy < ENERGY_MAX) { p.energyMailed = false; continue; }
      if (p.energyMailed || Date.now() - (p.seen || p.created || 0) < 2 * 36e5 || Date.now() - (p.energyMailAt || 0) < 20 * 36e5) continue;
      p.energyMailed = true; p.energyMailAt = Date.now();
      const base = PUBLIC_URL || 'https://realm-of-valor.shipvolta.com', off = `${base}/api/unsub?u=${encodeURIComponent(n)}&t=${unsubTok(n, u)}`;
      await sendMail(u.email, '⚡ Your heroes are rested and ready', `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto"><h2 style="color:#b8860b">Your energy is full, ${p.name}!</h2><p>Your heroes have ${ENERGY_MAX} energy and are waiting for the next battle. Energy stops filling up while it is full, so don't let it go to waste.</p>
        <p><a href="${base}" style="display:inline-block;background:#f0b429;color:#222;padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:bold">Play now</a></p><p style="color:#888;font-size:12px">Don't want these? <a href="${off}">Stop energy e-mails</a>.</p></div>`);
    }
    save();
  }
  ctx.energyMails = energyMails;
  const tick = +process.env.MAIL_TICK_MS || 10 * 60e3; setInterval(() => energyMails().catch(e => console.error('energy mails', e.message)), tick).unref();
}
module.exports = { install, weekKey, seasonKey };
