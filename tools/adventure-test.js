// node tools/adventure-test.js  (server on :3931) — checks the adventure endpoints and that a fake instant win is refused
const B = 'http://localhost:3931/api/';
const post = (p, b, t) => fetch(B + p, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(t ? { Authorization: 'Bearer ' + t } : {}) }, body: JSON.stringify(b) }).then(async r => ({ status: r.status, ...(await r.json()) }));
const ok = (c, m) => console.log((c ? 'PASS ' : 'FAIL ') + m);
(async () => {
  const r = await post('register', { username:'adv' + Date.now() % 1e6,email:('x'+Math.random().toString(36).slice(2)+'@t.io'),password: 'secret1' }); const t = r.token, hero = r.state.team[0];
  const s = await post('adventure/start', { hero }, t);
  ok(s.advId && s.hero.key === hero && s.waves.length >= 3, 'start gives one hero and waves');
  ok(s.hero.hp > 0 && s.waves.flat().every(e => e.hp > 0 && e.atk > 0), 'stats present');
  const total = s.waves.reduce((n, w) => n + w.length, 0);
  const cheat = await post('adventure/finish', { advId: s.advId, win: true, kills: total }, t);
  ok(cheat.win === false && cheat.state.stage === 0, 'instant fake win is refused');
  const bad = await post('adventure/start', { hero: 'nobody' }, t); ok(bad.status === 400, 'unknown hero refused');
  const s2 = await post('adventure/start', { hero }, t); await new Promise(z => setTimeout(z, total * 1300));
  const win = await post('adventure/finish', { advId: s2.advId, win: true, kills: total }, t);
  ok(win.win === true && win.state.stage === 1 && win.rewards.gold > 0, 'real-length win advances the stage');
  const again = await post('adventure/finish', { advId: s2.advId, win: true, kills: total }, t); ok(again.status === 400, 'a run can only be finished once');
})();
