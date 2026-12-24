// Winter Festival event: wins earn snowflakes, event quests, daily gift, shop with limits, star for a picked hero, off outside the dates.
const { spawn } = require('child_process'), fs = require('fs');
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const start = (port, dir, date) => { fs.rmSync(dir, { recursive: true, force: true }); return spawn('node', ['server.js'], { env: { ...process.env, PORT: port, DATA_DIR: dir, EVENT_DATE: date }, stdio: 'ignore' }); };
const J = B => async (p, b, t) => { const r = await fetch(B + '/api' + p, { method: b ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', ...(t ? { Authorization: 'Bearer ' + t } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { s: r.status, d: await r.json().catch(() => ({})) }; };
(async () => {
  const s1 = start(3961, '/tmp/realmev', '2026-12-24'), s2 = start(3962, '/tmp/realmev2', '2027-02-01'); await new Promise(r => setTimeout(r, 1000));
  const j = J('http://127.0.0.1:3961'), j2 = J('http://127.0.0.1:3962');
  let r = await j('/register', { username: 'festy', password: 'secret1', email: 'f@x.com' }); const T = r.d.token;
  r = await j('/me', null, T); ok(r.d.state.event && r.d.state.event.name === 'Winter Festival', 'event shows in state during the festival');
  r = await j('/event', null, T); let E = r.d.event; ok(E.flakes === 0 && E.quests.length === 6 && E.shop.length === 7 && E.dailyReady, 'event view: quests, shop, daily ready');
  r = await j('/event/claim', { daily: true }, T); ok(r.s === 200 && r.d.event.flakes === 15, 'daily gift +15');
  r = await j('/event/claim', { daily: true }, T); ok(r.s === 400, 'daily gift once a day');
  r = await j('/event/claim', { id: 'w10' }, T); ok(r.s === 400, 'unfinished quest cannot be claimed');
  let wins = 0; for (let i = 0; i < 6; i++) { const s = await j('/battle/start', {}, T); if (s.s !== 200) break; const f = await j('/battle/finish', { battleId: s.d.battleId, casts: [] }, T); if (f.d.win) wins++; }
  r = await j('/event', null, T); E = r.d.event; ok(E.flakes === 15 + 2 * wins && E.quests.find(q => q.id === 'w10').have === wins, `${wins} wins → ❄ ${2 * wins} and quest progress`);
  const ws = await j('/register', { username: 'ftwo', password: 'secret1', email: 'f2@x.com' }); // second player's progress is separate
  r = await j('/event', null, ws.d.token); ok(r.d.event.flakes === 0, 'each player has their own snowflakes');
  r = await j('/event/buy', { id: 'gems' }, ws.d.token); ok(r.s === 400 && /40 snowflakes/.test(r.d.error), 'cannot buy without enough snowflakes');
  r = await j('/event/buy', { id: 'gold' }, T); ok(r.s === 200 && r.d.event.flakes === E.flakes - 20 && r.d.event.shop.find(x => x.id === 'gold').left === 4, 'buy gold: flakes spent, stock down');
  const g0 = (await j('/me', null, T)).d.state.gold; ok(g0 >= 5000, 'gold arrived');
  // give flakes directly to test the rest of the shop
  s1.kill(); await new Promise(r => setTimeout(r, 400)); const db = JSON.parse(fs.readFileSync('/tmp/realmev/db.json')); const pl = db.users.festy.player;
  pl.events.winter26.flakes = 1000; pl.events.winter26.prog.wins = 10; fs.writeFileSync('/tmp/realmev/db.json', JSON.stringify(db));
  const s3 = spawn('node', ['server.js'], { env: { ...process.env, PORT: 3961, DATA_DIR: '/tmp/realmev', EVENT_DATE: '2026-12-24' }, stdio: 'ignore' }); await new Promise(r => setTimeout(r, 900));
  r = await j('/event/claim', { id: 'w10' }, T); ok(r.s === 200 && r.d.got === 40, 'finished quest claimed for ❄ 40');
  r = await j('/event/claim', { id: 'w10' }, T); ok(r.s === 400, 'quest claimed only once');
  r = await j('/event/buy', { id: 'gear' }, T); ok(r.s === 200 && Object.values(r.d.got.items).reduce((a, n) => a + n, 0) === 4, 'gear chest gives 4 items');
  r = await j('/event/buy', { id: 'souls' }, T); ok(r.s === 200 && Object.values(r.d.got.souls).reduce((a, n) => a + n, 0) === 5, 'titan souls ×5');
  r = await j('/event/buy', { id: 'summon' }, T); ok(r.s === 200 && r.d.got.summon && r.d.got.summon.name, 'festive summon gives a hero');
  const hero = r.d.state.heroes.find(h => h.stars < 6);
  r = await j('/event/buy', { id: 'star' }, T); ok(r.s === 400 && /Pick one/.test(r.d.error), 'star needs a hero');
  r = await j('/event/buy', { id: 'star', hero: hero.key }, T); ok(r.s === 200 && r.d.got.hero.stars === hero.stars + 1, 'picked hero gets a star');
  for (let i = 0; i < 2; i++) await j('/event/buy', { id: 'gems' }, T); r = await j('/event/buy', { id: 'gems' }, T); ok(r.s === 200, 'third gem pack ok');
  r = await j('/event/buy', { id: 'gems' }, T); ok(r.s === 400 && /Sold out/.test(r.d.error), 'limit 3 → sold out');
  r = await j2('/register', { username: 'late', password: 'secret1', email: 'l@x.com' }); const T2 = r.d.token;
  r = await j2('/me', null, T2); ok(r.d.state.event === null, 'no event after it ends');
  r = await j2('/event/buy', { id: 'gold' }, T2); ok(r.s === 400, 'shop closed after the event');
  console.log(`\n${pass} passed, ${fail} failed`); s2.kill(); s3.kill(); process.exit(fail ? 1 : 0);
})();
