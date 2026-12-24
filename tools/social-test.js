// Guild War, Valor Pass, Hall of Fame, friends + energy gifts, tutorial, energy-full e-mail. Starts its own server.
const { spawn } = require('child_process'), http = require('http'), fs = require('fs');
const PORT = 3964, B = 'http://127.0.0.1:' + PORT, SHIFT = '/tmp/realm-shift'; let pass = 0, fail = 0; const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : ' — ' + JSON.stringify(x).slice(0, 200))); };
const mails = []; const fake = http.createServer((q, r) => { let b = ''; q.on('data', c => b += c); q.on('end', () => { mails.push(JSON.parse(b)); r.end('{"id":"1"}'); }); }).listen(4991);
fs.rmSync('/tmp/realmsoc', { recursive: true, force: true }); fs.writeFileSync(SHIFT, '0');
let srv; const boot = () => { srv = spawn('node', ['server.js'], { env: { ...process.env, PORT, DATA_DIR: '/tmp/realmsoc', PUBLIC_URL: B, RESEND_API_KEY: 'x', RESEND_API: 'http://127.0.0.1:4991/', TIME_SHIFT_FILE: SHIFT, MAIL_TICK_MS: '400' }, stdio: 'ignore' }); return new Promise(r => setTimeout(r, 900)); };
const j = async (p, b, t) => { const r = await fetch(B + '/api' + p, { method: b ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', ...(t ? { Authorization: 'Bearer ' + t } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { s: r.status, d: await r.json().catch(() => ({})) }; };
const fight = async (path, body, t) => { const s = await j(path, body, t); if (s.s !== 200) return s; return j('/battle/finish', { battleId: s.d.battleId, casts: [] }, t); };
const reg = async n => (await j('/register', { username: n, password: 'secret1', email: n + '@x.com' })).d.token;
const shift = days => fs.writeFileSync(SHIFT, String(days * 864e5));
(async () => { await boot();
  const A = await reg('alpha'), Bt = await reg('bravo'), C = await reg('charlie');
  let r = await j('/me', null, A); ok(r.d.state.tutorial === true && r.d.state.mailEnergy === true, 'new player sees the tutorial, energy mails on');
  r = await j('/tutorial', {}, A); ok(r.d.state.tutorial === false, 'tutorial can be finished');

  // ---- Guild War vs a bot guild ----
  for (const t of [A]) { const me = await j('/me', null, t); /* enough gold to start a guild */ }
  const give = async (n, f) => { srv.kill(); await new Promise(r => setTimeout(r, 400)); const db = JSON.parse(fs.readFileSync('/tmp/realmsoc/db.json')); f(db.users[n].player, db); fs.writeFileSync('/tmp/realmsoc/db.json', JSON.stringify(db)); await boot(); };
  await give('alpha', p => { p.gold = 50000; p.gems = 5000; }); await give('charlie', p => { p.gold = 50000; });
  r = await j('/guild/create', { name: 'Alpha Guild' }, A); ok(r.s === 200, 'alpha starts a guild');
  r = await j('/guild/war', null, A); let W = r.d.war; ok(r.s === 200 && W.bot && W.targets.length >= 3 && W.triesLeft === 2 && W.us === 0, 'war against a bot guild with 3+ enemies', r.d);
  const t0 = W.targets[0].id; r = await fight('/guild/war/start', { target: t0 }, A); ok(r.s === 200 && typeof r.d.win === 'boolean', 'war attack fights a battle', r.d);
  const firstWin = r.d.win, p1 = r.d.war.pts; ok(firstWin ? p1 === 3 : p1 === 0, 'first win on an enemy = 3 points');
  r = await fight('/guild/war/start', { target: t0 }, A); const p2 = r.d.war.pts; ok(!r.d.win || p2 === (firstWin ? 1 : 3), 'beating the same enemy again = 1 point');
  r = await j('/guild/war/start', { target: t0 }, A); ok(r.s === 400 && /No war attacks/.test(r.d.error), '2 attacks a day');
  r = await j('/guild/war/start', { target: 'nope' }, A); ok(r.s === 400, 'unknown enemy refused');
  r = await j('/guild/war', null, A); W = r.d.war; const usPts = W.us; ok(usPts === (p1 + p2) && (usPts === 0 || W.log.length >= 1), 'war score and log', W);
  r = await j('/guild/war/claim', {}, A); ok(r.s === 400, 'no war chest before the week ends');
  shift(1); r = await j('/guild/war', null, A); ok(r.d.war.triesLeft === 2 && r.d.war.them > 0, 'next day: tries back, bot guild scores over time');
  shift(8); r = await j('/guild/war', null, A); W = r.d.war; ok(W.prev && W.prev.us === usPts && ['won', 'draw', 'lost'].includes(W.prev.result) && W.prev.canClaim, 'week over: result kept, war chest ready', W.prev);
  const g0 = (await j('/me', null, A)).d.state.gems; r = await j('/guild/war/claim', {}, A); ok(r.s === 200 && r.d.reward.gems >= 100 && r.d.state.gems === g0 + r.d.reward.gems, 'war chest gives gems, gold and items', r.d);
  r = await j('/guild/war/claim', {}, A); ok(r.s === 400, 'war chest only once');
  r = await j('/guild/war', null, Bt); ok(r.s === 400, 'no war without a guild');

  // ---- two real guilds are matched together ----
  shift(15); r = await j('/guild/create', { name: 'Charlie Guild' }, C); ok(r.s === 200, 'charlie starts a second guild');
  r = await j('/guild/war', null, A); const WA = r.d.war; r = await j('/guild/war', null, C); const WC = r.d.war;
  ok(!WA.bot && WA.oppName === 'Charlie Guild' && WC.oppName === 'Alpha Guild', 'two guilds are paired against each other', [WA.oppName, WC.oppName]);
  ok(WA.targets[0].name === 'charlie', 'enemy targets are the other guild\'s players', WA.targets);
  let won = 0; for (let i = 0; i < 2; i++) { r = await fight('/guild/war/start', { target: WA.targets[0].id }, A); if (r.d.win) won++; }
  r = await j('/guild/war', null, C); ok(r.d.war.them === (await j('/guild/war', null, A)).d.war.us, 'each guild sees the other\'s score');

  // ---- Valor Pass ----
  r = await j('/pass', null, Bt); let P = r.d.pass; ok(P.levels === 30 && P.rows.length === 30 && !P.premium, 'pass has 30 levels');
  for (let i = 0; i < 6; i++) await fight('/battle/start', {}, Bt);
  r = await j('/pass', null, Bt); P = r.d.pass; ok(P.xp >= 60 && P.xp <= 120, 'battles give pass XP', P.xp);
  r = await j('/pass/claim', { level: 5, track: 'free' }, Bt); ok(r.s === 400, 'cannot claim a level not reached');
  await give('bravo', p => { p.pass.xp = 1050; p.gems = 900; });
  r = await j('/pass/claim', { level: 1, track: 'free' }, Bt); ok(r.s === 200 && r.d.got[0].gold === 1600, 'level 1 free reward', r.d);
  r = await j('/pass/claim', { level: 1, track: 'free' }, Bt); ok(r.s === 400, 'reward only once');
  r = await j('/pass/claim', { level: 2, track: 'prem' }, Bt); ok(r.s === 400 && /Pass\+/.test(r.d.error), 'premium needs Pass+');
  r = await j('/pass/premium', {}, Bt); ok(r.s === 200 && r.d.pass.premium && r.d.state.gems === 100, 'buy Pass+ for 800 gems');
  r = await j('/pass/premium', {}, Bt); ok(r.s === 400, 'Pass+ only once');
  r = await j('/pass/claim', { all: true }, Bt); ok(r.s === 200 && r.d.got.length === 9 + 10, 'claim all: 9 free + 10 premium', r.d.got && r.d.got.length);
  ok(r.d.got.some(g => g.summoned && g.summoned[0].name), 'level 10 Pass+ gives a hero summon');
  r = await j('/pass/claim', { all: true }, Bt); ok(r.s === 400, 'nothing left to claim');

  // ---- Hall of Fame ----
  r = await fight('/guild/raid/start', {}, A); const dmg = r.d.raid && r.d.raid.dmg; ok(r.s === 200 && dmg > 0, 'raid attack does damage', r.d);
  r = await j('/hof', null, A); ok(r.d.top[0] && r.d.top[0].name === 'alpha' && r.d.top[0].dmg === dmg && r.d.me.rank === 1 && r.d.top[0].guild === 'Alpha Guild', 'Hall of Fame lists raid damage', r.d);
  r = await j('/hof/claim', {}, A); ok(r.s === 400, 'no reward until the week ends');
  shift(23); r = await j('/hof', null, A); ok(r.d.prev && r.d.prev.myRank === 1 && r.d.prev.canClaim && r.d.top.length === 0, 'new week: last week\'s rank kept', r.d.prev);
  r = await j('/hof/claim', {}, A); ok(r.s === 200 && r.d.reward.gems === 600, 'rank 1 gets 600 gems');
  r = await j('/hof/claim', {}, A); ok(r.s === 400, 'only once');

  // ---- Friends ----
  r = await j('/friends', null, A); ok(r.d.suggestions.some(s => s.name === 'charlie' || s.name === 'bravo'), 'friend suggestions');
  r = await j('/friends/add', { name: 'nobody' }, A); ok(r.s === 404, 'unknown name');
  r = await j('/friends/add', { name: 'alpha' }, A); ok(r.s === 400, 'cannot add yourself');
  r = await j('/friends/add', { name: 'Bravo' }, A); ok(r.d.requested, 'request sent');
  r = await j('/friends/add', { name: 'bravo' }, A); ok(r.s === 400, 'request not twice');
  r = await j('/me', null, Bt); ok(r.d.state.friendReqs === 1, 'bravo sees a request');
  r = await j('/friends/accept', { name: 'alpha' }, Bt); ok(r.s === 200 && r.d.friends[0].name === 'alpha', 'bravo accepts');
  r = await j('/friends', null, A); ok(r.d.friends[0].name === 'bravo' && r.d.friends[0].canGift, 'friends on both sides');
  r = await j('/friends/add', { name: 'alpha' }, C); r = await j('/friends/add', { name: 'charlie' }, A); ok(r.d.added, 'adding someone who asked you = friends right away');
  r = await j('/friends/gift', { name: 'bravo' }, A); ok(r.s === 200 && r.d.sent === 1 && r.d.gold === 100, 'send energy gift (+100 gold)');
  r = await j('/friends/gift', { name: 'bravo' }, A); ok(r.s === 400, 'one gift a day per friend');
  r = await j('/friends/gift', { all: true }, A); ok(r.d.sent === 1, 'send to all: only charlie left');
  const e0 = (await j('/me', null, Bt)).d.state; ok(e0.friendGifts === 1, 'bravo sees a gift');
  r = await j('/friends/collect', {}, Bt); ok(r.s === 200 && r.d.energy === 5 && r.d.state.energy === e0.energy + 5, 'collect gift = +5 energy', r.d);
  r = await j('/friends/collect', {}, Bt); ok(r.s === 400, 'nothing left to collect');
  r = await j('/friends/remove', { name: 'alpha' }, Bt); r = await j('/friends', null, A); ok(!r.d.friends.some(f => f.name === 'bravo'), 'remove friend on both sides');
  r = await j('/friends/add', { name: 'alpha' }, Bt); r = await j('/friends/accept', { name: 'bravo', no: true }, A); r = await j('/friends', null, A); ok(!r.d.requests.length && !r.d.friends.some(f => f.name === 'bravo'), 'decline a request');

  // ---- energy full e-mail ----
  await give('charlie', p => { p.energy = 60; p.energyAt = Date.now(); p.seen = Date.now() - 3 * 36e5; p.energyMailAt = 0; p.energyMailed = false; });
  await new Promise(r => setTimeout(r, 1500)); const m = mails.find(x => x.to === 'charlie@x.com' || (Array.isArray(x.to) && x.to.includes('charlie@x.com')));
  ok(m && /energy is full/i.test(m.html), 'energy-full e-mail sent to a player who is away', mails.map(x => x.to));
  ok(!mails.some(x => JSON.stringify(x.to).includes('alpha@')), 'not sent to players who just played');
  await new Promise(r => setTimeout(r, 1000)); ok(mails.filter(x => JSON.stringify(x.to).includes('charlie@')).length === 1, 'only once');
  const link = m && m.html.match(/href="([^"]*unsub[^"]*)"/)[1].replace(/&amp;/g, '&');
  let u = await fetch(link); ok(u.status === 200 && /will not e-mail/.test(await u.text()), 'unsubscribe link works');
  r = await j('/me', null, C); ok(r.d.state.mailEnergy === false, 'setting switched off');
  u = await fetch(B + '/api/unsub?u=charlie&t=bad'); ok(u.status === 400, 'bad unsubscribe link refused');
  r = await j('/settings/mail', { energy: true }, C); ok(r.d.state.mailEnergy === true, 'switch e-mails back on in settings');

  console.log(`\n${pass} passed, ${fail} failed`); srv.kill(); fake.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); srv && srv.kill(); process.exit(1); });
