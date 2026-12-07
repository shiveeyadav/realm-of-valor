// Realm of Valor — small game server (Express + JSON file store).
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { HEROES, RARITY, STARTERS, ENEMIES, stageInfo } = require('./game/data');
const { simulate, heroStats, enemyStats, power } = require('./game/battle');

const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
fs.mkdirSync(DATA_DIR, { recursive: true });

let db = { users: {}, sessions: {} };
try { db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); } catch (_) {}
let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const tmp = DB_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(db));
    fs.renameSync(tmp, DB_FILE);
  }, 200);
}

const SUMMON_COST = 100;      // gems per summon
const IDLE_CAP_H = 12;        // hours of idle rewards that can pile up
const MAX_STARS = 6;
const now = () => Date.now();

function hashPw(pw, salt = crypto.randomBytes(16).toString('hex')) {
  return salt + ':' + crypto.scryptSync(pw, salt, 32).toString('hex');
}
function checkPw(pw, stored) {
  const [salt, h] = stored.split(':');
  const test = crypto.scryptSync(pw, salt, 32).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(h, 'hex'), Buffer.from(test, 'hex'));
}

function newPlayer(name) {
  return {
    name, created: now(), gold: 1500, gems: 300, stage: 0, battles: 0, wins: 0,
    heroes: Object.fromEntries(STARTERS.map(k => [k, { level: 1, stars: 1 }])),
    team: [...STARTERS], idleFrom: now(), freeSummonAt: 0, dailyAt: 0,
  };
}

function teamPower(p) {
  return p.team.reduce((s, k) => s + (p.heroes[k] ? power(heroStats(k, p.heroes[k].level, p.heroes[k].stars)) : 0), 0);
}
function idleRates(p) {
  const s = stageInfo(p.stage);
  return { goldPerHour: 200 + p.stage * 60, xpPerHour: 0, gemsPerHour: 2 + Math.floor(p.stage / 5) };
}
function idlePending(p) {
  const hrs = Math.min(IDLE_CAP_H, (now() - p.idleFrom) / 3.6e6);
  const r = idleRates(p);
  return { hours: +hrs.toFixed(2), gold: Math.floor(r.goldPerHour * hrs), gems: Math.floor(r.gemsPerHour * hrs), cap: IDLE_CAP_H };
}
function levelCost(level) { return Math.round(80 * Math.pow(level, 1.6)); }

function publicState(p) {
  const heroes = Object.entries(p.heroes).map(([key, h]) => {
    const st = heroStats(key, h.level, h.stars);
    const b = HEROES[key];
    return { key, name: b.name, role: b.role, rarity: b.rarity, glyph: b.glyph, color: b.color, level: h.level, stars: h.stars,
      ...st, power: power(st), skill: b.skill, levelCost: levelCost(h.level) };
  }).sort((a, b) => b.power - a.power);
  const s = stageInfo(p.stage);
  return {
    name: p.name, gold: p.gold, gems: p.gems, stage: p.stage, battles: p.battles, wins: p.wins,
    heroes, team: p.team, teamPower: teamPower(p), idle: idlePending(p), idleRates: idleRates(p),
    freeSummonReady: now() >= p.freeSummonAt, freeSummonAt: p.freeSummonAt, summonCost: SUMMON_COST,
    dailyReady: now() >= p.dailyAt,
    next: { ...s, enemies: s.enemies.map(k => ({ key: k, name: ENEMIES[k].name, glyph: ENEMIES[k].glyph, color: ENEMIES[k].color })),
      enemyPower: s.enemies.reduce((t, k) => t + power(enemyStats(k, s.level)), 0) },
  };
}

// --- tiny router (no dependencies) ---
const routes = [];
const app = {
  get: (p, ...h) => routes.push({ m: 'GET', p, h }),
  post: (p, ...h) => routes.push({ m: 'POST', p, h }),
};
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.json': 'application/json' };
const PUB = path.join(__dirname, 'public');
function wrapRes(res) {
  res.status = c => { res.statusCode = c; return res; };
  res.json = o => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(o)); };
  return res;
}
const server = http.createServer((req, res) => {
  wrapRes(res);
  const url = new URL(req.url, 'http://x');
  const r = routes.find(x => x.m === req.method && x.p === url.pathname);
  if (r) {
    let raw = '';
    req.on('data', c => { raw += c; if (raw.length > 20000) req.destroy(); });
    req.on('end', () => {
      try { req.body = raw ? JSON.parse(raw) : {}; } catch (_) { return res.status(400).json({ error: 'Bad JSON' }); }
      let i = 0; const next = () => { const h = r.h[i++]; if (h) h(req, res, next); };
      try { next(); } catch (e) { console.error(e); if (!res.headersSent) res.status(500).json({ error: 'Server error' }); }
    });
    return;
  }
  if (req.method !== 'GET') return res.status(404).json({ error: 'Not found' });
  let f = path.normalize(path.join(PUB, url.pathname === '/' ? 'index.html' : url.pathname));
  if (!f.startsWith(PUB)) return res.status(403).end();
  fs.readFile(f, (err, buf) => {
    if (err) return res.status(404).end('Not found');
    res.setHeader('Content-Type', MIME[path.extname(f)] || 'application/octet-stream');
    res.end(buf);
  });
});

function auth(req, res, next) {
  const tok = (req.headers.authorization || '').replace(/^Bearer /, '');
  const uname = db.sessions[tok];
  if (!uname || !db.users[uname]) return res.status(401).json({ error: 'Please log in again.' });
  req.user = db.users[uname];
  req.player = req.user.player;
  next();
}

app.post('/api/register', (req, res) => {
  const { username, password } = req.body || {};
  const u = String(username || '').trim();
  if (!/^[A-Za-z0-9_]{3,16}$/.test(u)) return res.status(400).json({ error: 'Username must be 3–16 letters, numbers or _.' });
  if (String(password || '').length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  const k = u.toLowerCase();
  if (db.users[k]) return res.status(409).json({ error: 'That username is taken.' });
  db.users[k] = { username: u, pw: hashPw(password), player: newPlayer(u) };
  const tok = crypto.randomBytes(24).toString('hex');
  db.sessions[tok] = k; save();
  res.json({ token: tok, state: publicState(db.users[k].player) });
});

app.post('/api/login', (req, res) => {
  const { username, password } = req.body || {};
  const k = String(username || '').trim().toLowerCase();
  const user = db.users[k];
  if (!user || !checkPw(String(password || ''), user.pw)) return res.status(401).json({ error: 'Wrong username or password.' });
  const tok = crypto.randomBytes(24).toString('hex');
  db.sessions[tok] = k; save();
  res.json({ token: tok, state: publicState(user.player) });
});

app.get('/api/me', auth, (req, res) => res.json({ state: publicState(req.player) }));

app.post('/api/team', auth, (req, res) => {
  const team = Array.isArray(req.body.team) ? [...new Set(req.body.team)] : [];
  if (!team.length || team.length > 5) return res.status(400).json({ error: 'Pick 1 to 5 heroes.' });
  if (team.some(k => !req.player.heroes[k])) return res.status(400).json({ error: 'You do not own one of those heroes.' });
  req.player.team = team; save();
  res.json({ state: publicState(req.player) });
});

app.post('/api/battle', auth, (req, res) => {
  const p = req.player;
  const s = stageInfo(p.stage);
  const team = p.team.map(k => ({ key: k, ...p.heroes[k] }));
  const result = simulate(team, s.enemies.map(k => ({ key: k, level: s.level })), crypto.randomInt(1, 2 ** 31));
  p.battles++;
  let rewards = null;
  if (result.win) {
    p.wins++;
    rewards = s.rewards;
    p.gold += rewards.gold; p.gems += rewards.gems;
    // XP goes to every hero in the team as free levels once enough piles up
    p.stage++;
  }
  save();
  res.json({ result, rewards, stage: s, state: publicState(p) });
});

app.post('/api/levelup', auth, (req, res) => {
  const p = req.player, key = req.body.key, h = p.heroes[key];
  if (!h) return res.status(400).json({ error: 'Unknown hero.' });
  const cap = 10 + p.stage * 2;
  if (h.level >= cap) return res.status(400).json({ error: `Level cap is ${cap}. Clear more stages to raise it.` });
  const cost = levelCost(h.level);
  if (p.gold < cost) return res.status(400).json({ error: `You need ${cost} gold.` });
  p.gold -= cost; h.level++; save();
  res.json({ state: publicState(p) });
});

function rollHero(r) {
  let t = Object.values(RARITY).reduce((a, x) => a + x.weight, 0) * r;
  let rarity = 'common';
  for (const [k, v] of Object.entries(RARITY)) { if ((t -= v.weight) <= 0) { rarity = k; break; } }
  const pool = Object.keys(HEROES).filter(k => HEROES[k].rarity === rarity);
  return pool[crypto.randomInt(0, pool.length)];
}

app.post('/api/summon', auth, (req, res) => {
  const p = req.player;
  const count = req.body.count === 10 ? 10 : 1;
  const free = count === 1 && now() >= p.freeSummonAt;
  const cost = free ? 0 : SUMMON_COST * count * (count === 10 ? 0.9 : 1);
  if (p.gems < cost) return res.status(400).json({ error: `You need ${cost} gems.` });
  p.gems -= cost;
  if (free) p.freeSummonAt = now() + 22 * 3.6e6;
  const got = [];
  for (let i = 0; i < count; i++) {
    const key = rollHero(crypto.randomInt(0, 1e6) / 1e6);
    let isNew = false, refund = 0;
    if (!p.heroes[key]) { p.heroes[key] = { level: 1, stars: 1 }; isNew = true; }
    else if (p.heroes[key].stars < MAX_STARS) p.heroes[key].stars++;
    else { refund = 500; p.gold += refund; }
    const b = HEROES[key];
    got.push({ key, name: b.name, glyph: b.glyph, color: b.color, rarity: b.rarity, isNew, stars: p.heroes[key].stars, refund });
  }
  save();
  res.json({ got, state: publicState(p) });
});

app.post('/api/idle', auth, (req, res) => {
  const p = req.player, pend = idlePending(p);
  if (pend.gold <= 0) return res.status(400).json({ error: 'Nothing to collect yet.' });
  p.gold += pend.gold; p.gems += pend.gems; p.idleFrom = now(); save();
  res.json({ collected: pend, state: publicState(p) });
});

app.post('/api/daily', auth, (req, res) => {
  const p = req.player;
  if (now() < p.dailyAt) return res.status(400).json({ error: 'Daily reward already claimed. Come back later.' });
  const gift = { gold: 800 + p.stage * 50, gems: 80 };
  p.gold += gift.gold; p.gems += gift.gems; p.dailyAt = now() + 20 * 3.6e6; save();
  res.json({ gift, state: publicState(p) });
});

app.get('/api/leaderboard', (req, res) => {
  const rows = Object.values(db.users).map(u => ({ name: u.player.name, stage: u.player.stage, power: teamPower(u.player) }))
    .sort((a, b) => b.stage - a.stage || b.power - a.power).slice(0, 25);
  res.json({ rows });
});

app.get('/healthz', (req, res) => res.json({ ok: true }));

if (require.main === module) server.listen(PORT, () => console.log('Realm of Valor on :' + PORT));
module.exports = server;
