// Realm of Valor — small game server (Express + JSON file store).
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { HEROES, RARITY, STARTERS, ENEMIES, stageInfo, TITANS } = require('./game/data');
const { simulate, buildUnits, heroStats, enemyStats, power } = require('./game/battle');
const PG = require('./game/progress');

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

// write pending changes before a redeploy or restart stops the server
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { try { clearTimeout(saveTimer); fs.writeFileSync(DB_FILE, JSON.stringify(db)); } catch (_) {} process.exit(0); });

const SUMMON_COST = 100;      // gems per summon
const IDLE_CAP_H = 12;        // hours of idle rewards that can pile up
const MAX_STARS = 6;
const ENERGY_MAX = 60;          // battle energy, like Clash of Clans hero recovery
const ENERGY_COST = 6;          // energy per battle
const ENERGY_REGEN_MS = 2 * 60 * 1000; // +1 energy every 2 minutes
const REFILL_GEMS = 50;         // gems to refill energy instantly
const LOSS_SHARE = 0.35;        // share of gold you still get when you lose
// Rewards for new players, friends and promo codes
const SIGNUP_BONUS = { gold: 3000, gems: 500 };                  // everyone, on sign-up
const REF_NEW = { gold: 2000, gems: 250, energy: 30 };           // new player who used a friend's code
const REF_OWNER = { gold: 1500, gems: 200, energy: 30 };         // the friend who invited them
const REF_MAX = 25;                                              // invites that pay the inviter
const REF_WINDOW_MS = 7 * 24 * 3.6e6;                            // can add a friend's code up to 7 days after sign-up
// Promo codes: code -> rewards. Extra codes can be added with PROMO_CODES='{"CODE":{"gems":100}}'
const PROMOS = Object.assign({
  WELCOME: { gems: 300, gold: 3000 },
  VALOR100: { gems: 100 },
  FRIENDS: { gems: 200, energy: 30 },
  HEROWEEK: { gems: 150, gold: 5000 },
}, (() => { try { return JSON.parse(process.env.PROMO_CODES || '{}'); } catch (_) { return {}; } })());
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
    name, created: now(), gold: 1500 + SIGNUP_BONUS.gold, gems: 300 + SIGNUP_BONUS.gems, stage: 0, battles: 0, wins: 0,
    code: newRefCode(name), refBy: null, refCount: 0, promos: [],
    heroes: Object.fromEntries(STARTERS.map(k => [k, { level: 1, stars: 1 }])),
    team: [...STARTERS], idleFrom: now(), freeSummonAt: 0, dailyAt: 0,
  };
}

function newRefCode(name) {
  const base = String(name).replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 5) || 'HERO';
  let c; do { c = base + crypto.randomInt(100, 1000); } while (Object.values(db.users).some(u => u.player.code === c));
  return c;
}
function ensureCode(p) { if (!p.code) { p.code = newRefCode(p.name); p.refCount = p.refCount || 0; p.promos = p.promos || []; save(); } }
function give(p, r) {
  p.gold += r.gold || 0; p.gems += r.gems || 0;
  if (r.energy) { syncEnergy(p); p.energy += r.energy; }   // may go above the cap as a bonus
}
function ownerOfCode(code) {
  code = String(code || '').trim().toUpperCase();
  return code ? Object.values(db.users).find(u => u.player.code === code) : null;
}
// Links a new player to the friend who invited them and pays both. Returns an error string or null.
function applyReferral(p, code) {
  if (p.refBy) return 'You already used a friend\'s code.';
  if (now() - p.created > REF_WINDOW_MS) return 'Friend codes can only be added in your first 7 days.';
  const owner = ownerOfCode(code);
  if (!owner) return 'That friend code does not exist.';
  if (owner.player === p) return 'You cannot use your own code.';
  p.refBy = owner.player.code;
  give(p, REF_NEW);
  ensureCode(owner.player);
  if ((owner.player.refCount || 0) < REF_MAX) give(owner.player, REF_OWNER);
  owner.player.refCount = (owner.player.refCount || 0) + 1;
  return null;
}

function teamPower(p) {
  return p.team.reduce((s, k) => s + (p.heroes[k] ? power(heroStats(k, p.heroes[k].level, p.heroes[k].stars, p.heroes[k])) : 0), 0);
}
function idleRates(p) {
  const s = stageInfo(p.stage);
  return { goldPerHour: 400 + p.stage * 120, xpPerHour: 0, gemsPerHour: 2 + Math.floor(p.stage / 5) };
}
function idlePending(p) {
  const hrs = Math.min(IDLE_CAP_H, (now() - p.idleFrom) / 3.6e6);
  const r = idleRates(p);
  return { hours: +hrs.toFixed(2), gold: Math.floor(r.goldPerHour * hrs), gems: Math.floor(r.gemsPerHour * hrs), cap: IDLE_CAP_H };
}
function levelCost(level) { return Math.round(70 * Math.pow(level, 1.5)); }
// ---------- daily quests + 7-day login calendar (Hero Wars style) ----------
const QUESTS = [
  { id: 'fight5', name: 'Fight 5 battles', goal: 5, track: 'battles', reward: { gold: 800, gems: 20 } },
  { id: 'win3', name: 'Win 3 battles', goal: 3, track: 'wins', reward: { gold: 1500, gems: 40 } },
  { id: 'super5', name: 'Use 5 super attacks', goal: 5, track: 'supers', reward: { gems: 30, energy: 12 } },
  { id: 'level2', name: 'Level up heroes 2 times', goal: 2, track: 'levelups', reward: { gold: 600, gems: 20 } },
  { id: 'summon1', name: 'Summon a hero', goal: 1, track: 'summons', reward: { gems: 50 } },
];
const QUEST_BONUS = { gems: 100, energy: 30 };
const LOGIN_REWARDS = [{ gold: 1000 }, { gems: 50 }, { energy: 30 }, { gold: 2500 }, { gems: 100 }, { energy: 60 }, { gems: 300 }];
const today = () => new Date().toISOString().slice(0, 10);
function quests(p) {
  if (!p.quests || p.quests.day !== today()) p.quests = { day: today(), prog: {}, claimed: [] };
  return p.quests;
}
const trackHooks = [];
function track(p, key, n = 1) { for (const f of trackHooks) f(p, key, n); const q = quests(p); q.prog[key] = (q.prog[key] || 0) + n; const e = evState(p); if (e) { e.prog[key] = (e.prog[key] || 0) + n; if (key === 'wins') e.flakes += 2 * n; } }

// --- Limited-time events (like Hero Wars' seasonal events): event quests earn a currency spent in the event shop. ---
const EVENTS = [{ id: 'winter26', name: 'Winter Festival', icon: '❄️', cur: 'Snowflakes', from: '2026-12-20', to: '2027-01-06',
  blurb: 'Win battles, finish festival quests and spend your snowflakes in the festival shop before it melts away.',
  quests: [
    { id: 'w10', name: 'Win 10 battles', goal: 10, track: 'wins', flakes: 40 },
    { id: 'w40', name: 'Win 40 battles', goal: 40, track: 'wins', flakes: 120 },
    { id: 'f25', name: 'Fight 25 battles', goal: 25, track: 'battles', flakes: 50 },
    { id: 's15', name: 'Use 15 super attacks', goal: 15, track: 'supers', flakes: 40 },
    { id: 'l10', name: 'Level up heroes 10 times', goal: 10, track: 'levelups', flakes: 40 },
    { id: 'u3', name: 'Summon 3 heroes', goal: 3, track: 'summons', flakes: 40 },
  ],
  daily: 15,
  shop: [
    { id: 'gold', name: '5,000 gold', icon: '🪙', price: 20, limit: 5, give: { gold: 5000 } },
    { id: 'energy', name: '30 energy', icon: '⚡', price: 15, limit: 5, give: { energy: 30 } },
    { id: 'gems', name: '100 gems', icon: '💎', price: 40, limit: 3, give: { gems: 100 } },
    { id: 'gear', name: 'Gear chest (4 items)', icon: '🎁', price: 30, limit: 5, give: { items: 4 } },
    { id: 'souls', name: 'Titan souls ×5', icon: '🗿', price: 35, limit: 3, give: { souls: 5 } },
    { id: 'summon', name: 'Festive hero summon', icon: '✨', price: 60, limit: 3, give: { summon: 1 } },
    { id: 'star', name: 'Star for a hero you pick', icon: '⭐', price: 90, limit: 2, give: { star: 1 } },
  ] }];
const activeEvent = () => { const d = process.env.EVENT_DATE || today(); return EVENTS.find(e => d >= e.from && d <= e.to) || null; };
function evState(p) { const e = activeEvent(); if (!e) return null; p.events = p.events || {}; const s = p.events[e.id] = p.events[e.id] || { flakes: 0, prog: {}, claimed: [], bought: {}, day: '' }; return s; }
function eventView(p) {
  const e = activeEvent(); if (!e) return null; const s = evState(p), d = process.env.EVENT_DATE || today();
  return { id: e.id, name: e.name, icon: e.icon, cur: e.cur, blurb: e.blurb, endsAt: Date.parse(e.to + 'T23:59:59Z'), flakes: s.flakes, daily: e.daily, dailyReady: s.day !== d,
    quests: e.quests.map(q => ({ id: q.id, name: q.name, goal: q.goal, have: Math.min(q.goal, s.prog[q.track] || 0), flakes: q.flakes, claimed: s.claimed.includes(q.id) })),
    shop: e.shop.map(x => ({ id: x.id, name: x.name, icon: x.icon, price: x.price, left: x.limit - (s.bought[x.id] || 0) })) };
}
function give(p, r) {
  p.gold += r.gold || 0; p.gems += r.gems || 0;
  if (r.energy) { syncEnergy(p); p.energy = Math.min(ENERGY_MAX * 3, p.energy + r.energy); }
}
function questView(p) {
  const q = quests(p);
  const list = QUESTS.map(x => ({ id: x.id, name: x.name, goal: x.goal, have: Math.min(x.goal, q.prog[x.track] || 0), reward: x.reward, claimed: q.claimed.includes(x.id) }));
  const allDone = list.every(x => x.claimed);
  return { list, bonus: QUEST_BONUS, bonusReady: allDone && !q.claimed.includes('all'), bonusClaimed: q.claimed.includes('all') };
}
function loginView(p) {
  const l = p.login || { day: -1, last: null };
  const y = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
  const claimedToday = l.last === today();
  const next = claimedToday ? l.day : (l.last === y ? (l.day + 1) % 7 : 0);
  return { rewards: LOGIN_REWARDS, day: next, claimedToday };
}

function syncEnergy(p) {
  if (p.energy === undefined) { p.energy = ENERGY_MAX; p.energyAt = now(); }
  if (p.energy >= ENERGY_MAX) { p.energyAt = now(); return; }
  const gained = Math.floor((now() - p.energyAt) / ENERGY_REGEN_MS);
  if (gained > 0) { p.energy = Math.min(ENERGY_MAX, p.energy + gained); p.energyAt += gained * ENERGY_REGEN_MS; if (p.energy >= ENERGY_MAX) p.energyAt = now(); }
}

const { PETS } = require('./game/extras');
function petOf(p, key) { const e = Object.entries(p.pets || {}).find(([, v]) => v.patron === key); return e && PETS[e[0]] ? { key: e[0], name: PETS[e[0]].name, glyph: PETS[e[0]].glyph, color: PETS[e[0]].color, lv: e[1].lv } : null; }
function publicState(p) {
  const heroes = Object.entries(p.heroes).map(([key, h]) => {
    const st = heroStats(key, h.level, h.stars, h);
    const b = HEROES[key];
    return { key, name: b.name, role: b.role, rarity: b.rarity, glyph: b.glyph, color: b.color, level: h.level, stars: h.stars,
      ...st, power: power(st), skill: b.skill, levelCost: levelCost(h.level),
      rank: h.rank || 0, gear: h.gear || {}, skillLv: h.skill || 1, skillMax: PG.SKILL_MAX, skillCost: PG.skillCost(h.skill || 1), skillNeeds: PG.skillNeedsLevel(h.skill || 1),
      need: PG.itemsNeeded(h.rank || 0), promoteCost: PG.promoteCost(h.rank || 0), pet: petOf(p, key),
      art: TITANS[key] ? null : Object.fromEntries(PG.ARTIFACTS.map(a => [a.id, (h.art || {})[a.id] || 0])),
      artNext: TITANS[key] ? null : Object.fromEntries(PG.ARTIFACTS.map(a => { const lv = (h.art || {})[a.id] || 0; return [a.id, lv ? PG.artCost(lv) : { essence: 0, gold: 0 }]; })) };
  }).sort((a, b) => b.power - a.power);
  const s = stageInfo(p.stage);
  syncEnergy(p); ensureCode(p);
  return {
    code: p.code, refBy: p.refBy, refCount: p.refCount || 0,
    canAddRef: !p.refBy && now() - p.created < REF_WINDOW_MS,
    refRewards: { you: REF_NEW, friend: REF_OWNER, max: REF_MAX }, signupBonus: SIGNUP_BONUS,
    energy: p.energy, energyMax: ENERGY_MAX, energyCost: ENERGY_COST, refillGems: REFILL_GEMS,
    nextEnergyIn: p.energy >= ENERGY_MAX ? 0 : Math.max(0, ENERGY_REGEN_MS - (now() - p.energyAt)),
    items: Object.fromEntries(PG.SLOTS.map(x => [x.id, (p.items || {})[x.id] || 0])), ranks: PG.RANKS, slots: PG.SLOTS.map(({ id, name, icon, stat }) => ({ id, name, icon, stat })), guild: p.guild || null,
    coins: p.coins || 0, essence: p.essence || 0, artifacts: { list: PG.ARTIFACTS, unlock: PG.ART_UNLOCK, max: PG.ART_MAX }, name: p.name, gold: p.gold, gems: p.gems, stage: p.stage, battles: p.battles, wins: p.wins,
    heroes, team: p.team, teamPower: teamPower(p), idle: idlePending(p), idleRates: idleRates(p),
    freeSummonReady: now() >= p.freeSummonAt, freeSummonAt: p.freeSummonAt, summonCost: SUMMON_COST,
    dailyReady: now() >= p.dailyAt,
    achReady: EX.achReady ? EX.achReady(p) : 0,     tutorial: !p.tutDone && (p.stage || 0) <= 3, mailEnergy: p.mailEnergy !== false, friendGifts: (p.giftsIn || []).length, friendReqs: (p.freq || []).length,
    quests: questView(p), login: loginView(p), event: (() => { const v = eventView(p); return v ? { name: v.name, icon: v.icon, flakes: v.flakes, ready: v.dailyReady || v.quests.some(q => q.have >= q.goal && !q.claimed) } : null; })(),
    next: { ...s, enemies: s.enemies.map(k0 => { const [k, tag] = k0.split('@'); return { key: k, boss: tag === 'boss', name: (tag === 'boss' ? 'Chieftain ' : '') + ENEMIES[k].name, glyph: ENEMIES[k].glyph, color: ENEMIES[k].color }; }),
      enemyPower: buildUnits([], s.enemies.map(k => ({ key: k, level: s.level }))).reduce((t, u) => t + power({ hp: u.maxHp, atk: u.atk, armor: u.armor }), 0) },
  };
}

// --- tiny router (no dependencies) ---
const routes = [];
const app = {
  get: (p, ...h) => routes.push({ m: 'GET', p, h }),
  post: (p, ...h) => routes.push({ m: 'POST', p, h }),
};
// gzip cache for static text files, refreshed when the file changes size
const GZ = { m: new Map(), get(f, buf) { const c = this.m.get(f); if (c && c.n === buf.length) return c.z; const z = require('zlib').gzipSync(buf); this.m.set(f, { n: buf.length, z }); return z; } };
const MIME = { '.xml': 'application/xml; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.json': 'application/json' };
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
    const ext = path.extname(f);
    res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
    // the bundled game engine never changes under the same name: let browsers keep it for a week
    if (url.pathname.startsWith('/vendor/')) res.setHeader('Cache-Control', 'public, max-age=604800');
    // text files go out gzip-compressed (Phaser drops from about 1.2 MB to about 300 KB)
    if (/^\.(js|css|html|json|svg)$/.test(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
      res.setHeader('Content-Encoding', 'gzip'); res.setHeader('Vary', 'Accept-Encoding');
      return res.end(GZ.get(f, buf));
    }
    res.end(buf);
  });
});

function auth(req, res, next) {
  const tok = (req.headers.authorization || '').replace(/^Bearer /, '');
  const uname = db.sessions[tok];
  if (!uname || !db.users[uname]) return res.status(401).json({ error: 'Please log in again.' });
  req.user = db.users[uname];
  req.player = req.user.player; req.player.seen = Date.now();
  next();
}

// ---------- account e-mail and forgot password (Resend) ----------
const RESEND = process.env.RESEND_API_KEY || '', MAIL_FROM = process.env.MAIL_FROM || 'Realm of Valor <onboarding@resend.dev>', PUBLIC_URL = (process.env.PUBLIC_URL || '').replace(/\/$/, '');
const EMAIL_RE = /^[^\s@,]+@[^\s@,]+\.[^\s@,]{2,}$/, resetHits = new Map();
async function sendMail(to, subject, html) { if (!RESEND || !to) return false; try { const r = await fetch(process.env.RESEND_API || 'https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + RESEND, 'Content-Type': 'application/json' }, body: JSON.stringify({ from: MAIL_FROM, to: [to], subject, html }), signal: AbortSignal.timeout(10000) }); return r.ok; } catch (_) { return false; } }
const byLogin = who => { who = String(who || '').trim().toLowerCase(); return db.users[who] ? who : Object.keys(db.users).find(k => db.users[k].email && db.users[k].email === who); };
app.post('/api/forgot', (req, res) => {
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0] || 'x', a = (resetHits.get(ip) || []).filter(t => Date.now() - t < 36e5); if (a.length >= 5) return res.status(429).json({ error: 'Too many tries. Wait an hour.' }); a.push(Date.now()); resetHits.set(ip, a);
  const k = byLogin(req.body && req.body.who), u = k && db.users[k];
  if (u && u.email) { const t = crypto.randomBytes(24).toString('hex'); db.resets = db.resets || {}; for (const [x, v] of Object.entries(db.resets)) if (v.user === k || Date.now() - v.at > 36e5) delete db.resets[x]; db.resets[t] = { user: k, at: Date.now() }; save();
    const link = (PUBLIC_URL || 'https://' + req.headers.host) + '/?reset=' + t;
    sendMail(u.email, 'Reset your Realm of Valor password', `<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#1b1626"><h2 style="margin:0 0 12px">Reset your password</h2><p>Someone (hopefully you) asked to reset the password of <b>${u.username}</b>. The link works for 1 hour.</p><p style="margin:24px 0"><a href="${link}" style="background:#d4a017;color:#1b1626;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:700">Choose a new password</a></p><p style="color:#667;font-size:13px">If you did not ask for this, ignore this e-mail.</p></div>`); }
  res.json({ ok: true, email: !!RESEND });
});
app.post('/api/reset', (req, res) => {
  const t = String((req.body || {}).t || ''), r = (db.resets || {})[t], u = r && db.users[r.user];
  if (!r || Date.now() - r.at > 36e5 || !u) return res.status(400).json({ error: 'This link has expired. Ask for a new one.' });
  if (String(req.body.password || '').length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  u.pw = hashPw(String(req.body.password)); delete db.resets[t]; for (const [x, v] of Object.entries(db.sessions)) if (v === r.user) delete db.sessions[x];
  const tok = crypto.randomBytes(24).toString('hex'); db.sessions[tok] = r.user; save(); res.json({ token: tok, state: publicState(u.player) });
});
app.post('/api/account/email', auth, (req, res) => {
  const em = String((req.body || {}).email || '').trim().toLowerCase(); if (!EMAIL_RE.test(em)) return res.status(400).json({ error: 'That e-mail does not look right.' });
  if (Object.entries(db.users).some(([k, x]) => x.email === em && x !== req.user)) return res.status(409).json({ error: 'That e-mail is used by another account.' });
  req.user.email = em; save(); res.json({ ok: true });
});

app.post('/api/register', (req, res) => {
  const { username, password } = req.body || {};
  const u = String(username || '').trim();
  if (!/^[A-Za-z0-9_]{3,16}$/.test(u)) return res.status(400).json({ error: 'Username must be 3–16 letters, numbers or _.' });
  if (String(password || '').length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  const k = u.toLowerCase();
  if (db.users[k]) return res.status(409).json({ error: 'That username is taken.' });
  const email = String(req.body.email || '').trim().toLowerCase(); if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Add your e-mail, so you can get back in if you forget your password.' });
  if (Object.values(db.users).some(x => x.email === email)) return res.status(409).json({ error: 'That e-mail already has an account. Log in instead.' });
  const ref = String(req.body.ref || '').trim();
  if (ref && !ownerOfCode(ref)) return res.status(400).json({ error: 'That friend code does not exist. Check it or leave it empty.' });
  db.users[k] = { username: u, email, pw: hashPw(password), player: newPlayer(u) };
  const refUsed = ref ? !applyReferral(db.users[k].player, ref) : false;
  const tok = crypto.randomBytes(24).toString('hex');
  db.sessions[tok] = k; save();
  res.json({ token: tok, welcome: { ...SIGNUP_BONUS, ref: refUsed ? REF_NEW : null }, state: publicState(db.users[k].player) });
});

app.post('/api/login', (req, res) => {
  const { username, password } = req.body || {};
  const k = byLogin(username) || '';
  const user = db.users[k];
  if (!user || !checkPw(String(password || ''), user.pw)) return res.status(401).json({ error: 'Wrong username or password.' });
  const tok = crypto.randomBytes(24).toString('hex');
  db.sessions[tok] = k; save();
  res.json({ token: tok, state: publicState(user.player) });
});

app.get('/api/me', auth, (req, res) => res.json({ state: publicState(req.player), hasEmail: !!req.user.email }));

app.post('/api/team', auth, (req, res) => {
  const team = Array.isArray(req.body.team) ? [...new Set(req.body.team)] : [];
  if (!team.length || team.length > 5) return res.status(400).json({ error: 'Pick 1 to 5 heroes.' });
  if (team.some(k => TITANS[k])) return res.status(400).json({ error: 'Titans fight in Titan Valley, not in the hero team.' });
  if (team.some(k => !req.player.heroes[k])) return res.status(400).json({ error: 'You do not own one of those heroes.' });
  req.player.team = team; save();
  res.json({ state: publicState(req.player) });
});

// Battles are played in the browser (player taps super attacks). The server hands out the seed,
// then replays the battle with the player's taps to get the real result before paying rewards.
const pending = new Map(); // battleId -> {user, seed, stage, units, at}
app.post('/api/battle/start', auth, (req, res) => {
  const p = req.player;
  syncEnergy(p);
  if (p.energy < ENERGY_COST) {
    const mins = Math.ceil(((ENERGY_COST - p.energy) * ENERGY_REGEN_MS - (now() - p.energyAt)) / 60000);
    return res.status(400).json({ error: `Your heroes are resting. Energy back in about ${mins} min, or refill now for ${REFILL_GEMS} gems.`, code: 'no_energy' });
  }
  p.energy -= ENERGY_COST; if (p.energy < ENERGY_MAX && p.energy + ENERGY_COST >= ENERGY_MAX) p.energyAt = now();
  const s = stageInfo(p.stage);
  // Solo mode: only the lead hero goes into the fight, and fights every enemy alone.
  const solo = req.body && req.body.solo === true;
  // Solo: the strongest hero in the team steps up alone.
  const strongest = () => [...p.team].sort((a, b) => power(heroStats(b, p.heroes[b].level, p.heroes[b].stars, p.heroes[b])) - power(heroStats(a, p.heroes[a].level, p.heroes[a].stars, p.heroes[a])))[0];
  const team = (solo ? [strongest()] : p.team).map(k => ({ key: k, ...p.heroes[k], ...(solo ? { solo: true } : {}) }));
  const units = buildUnits(team, s.enemies.map(k => ({ key: k, level: s.level })));
  const seed = crypto.randomInt(1, 2 ** 31);
  const id = crypto.randomBytes(12).toString('hex');
  for (const [k, v] of pending) if (now() - v.at > 3.6e6) pending.delete(k);
  pending.set(id, { user: p.name.toLowerCase(), seed, stageIndex: p.stage, team, enemies: s.enemies.map(k => ({ key: k, level: s.level })), at: now() });
  save();
  res.json({ battleId: id, seed, units, stage: s, state: publicState(p) });
});


// ---------- Tower: a daily 30-floor climb (like Hero Wars' Tower). No energy cost. ----------
// Win a floor -> gold + pick one of three blessings that last for the rest of today's climb.
// Every 10th floor is a boss with a big chest. Lose -> the climb stops; one revive per day for gems.
const TOWER_FLOORS = 30, TOWER_REVIVE = 60, TOWER_EASE = +(process.env.TOWER_EASE || 0.75), TOWER_STEP = +(process.env.TOWER_STEP || 0.035);
const BLESSINGS = [
  { id: 'atk', name: 'Fury', desc: '+5% attack', icon: '⚔️', add: { atk: .05 } },
  { id: 'hp', name: 'Vigor', desc: '+6% health', icon: '❤️', add: { hp: .06 } },
  { id: 'armor', name: 'Stoneskin', desc: '+8% armor', icon: '🛡️', add: { armor: .08 } },
  { id: 'war', name: 'Warcry', desc: '+3% attack, +4% health', icon: '📯', add: { atk: .03, hp: .04 } },
];
const ENEMY_KEYS = Object.keys(ENEMIES);
function tower(p) {
  const t = p.tower = p.tower || { best: 0 };
  if (t.day !== today()) Object.assign(t, { day: today(), floor: 0, buff: { atk: 0, hp: 0, armor: 0 }, blessings: [], dead: false, revived: false, choice: null, gold: 0, gems: 0 });
  return t;
}
function towerTeam(p) { return arenaTeam(p); }
// Each floor is tuned to the player's own team: find how strong the enemies can be before the team
// (no blessings, no super attacks) stops winning, then scale from 80% of that on floor 1 up past it.
function towerFloor(p, f) { // f = 1..30
  const team = towerTeam(p), lv = Math.max(1, Math.round(team.reduce((n, h) => n + h.level, 0) / Math.max(1, team.length)));
  const h = crypto.createHash('sha256').update(today() + ':' + f).digest(); // same monsters for everyone today
  const count = Math.min(5, (f <= 3 ? 2 : 3) + (f > 8) + (f > 18)), boss = f % 10 === 0;
  const keys = Array.from({ length: count }, (_, i) => ENEMY_KEYS[h[i] % ENEMY_KEYS.length] + (boss && i === 0 ? '@boss' : ''));
  const t = tower(p), sig = team.map(x => x.key + x.level + '.' + x.stars + '.' + x.rank + Object.keys(x.gear).length + '.' + x.skill).join() + ':' + f;
  t.cal = t.cal || {};
  if (!t.cal[sig]) {
    const wins = m => [11, 22, 33].filter(sd => simulate(team, keys.map(k => ({ key: k, level: lv, mul: m })), sd, []).win).length;
    let lo = 0.05, hi = 8; for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; wins(m) >= 2 ? lo = m : hi = m; }
    t.cal = { [sig]: lo }; // keep only the latest
  }
  const mul = Math.round(t.cal[sig] * (TOWER_EASE + f * TOWER_STEP) * 1000) / 1000;
  return { floor: f, level: lv, boss, enemies: keys.map(k => ({ key: k, level: lv, mul })), rewards: { gold: 250 + f * 90 + (boss ? 2500 : 0), gems: boss ? 60 + f * 2 : (f % 5 === 0 ? 15 : 0) } };
}
function towerView(p) {
  const t = tower(p), next = t.floor < TOWER_FLOORS ? towerFloor(p, t.floor + 1) : null;
  return { floor: t.floor, floors: TOWER_FLOORS, best: t.best, buff: t.buff, blessings: t.blessings, dead: t.dead, canRevive: t.dead && !t.revived, revive: TOWER_REVIVE, choice: t.choice,
    earned: { gold: t.gold, gems: t.gems }, next: next && { floor: next.floor, level: next.level, boss: next.boss, enemies: next.enemies.map(e => { const [k, tag] = e.key.split('@'), E = ENEMIES[k]; return { key: k, name: (tag ? 'Chieftain ' : '') + E.name, glyph: E.glyph, color: E.color, boss: !!tag }; }), rewards: next.rewards }, done: t.floor >= TOWER_FLOORS };
}
app.get('/api/tower', auth, (req, res) => { const v = towerView(req.player); save(); res.json({ tower: v, state: publicState(req.player) }); });
app.post('/api/tower/start', auth, (req, res) => {
  const p = req.player, t = tower(p);
  if (t.dead) return res.status(400).json({ error: 'Your team fell in the Tower today. Revive or come back tomorrow.' });
  if (t.choice) return res.status(400).json({ error: 'Pick a blessing first.' });
  if (t.floor >= TOWER_FLOORS) return res.status(400).json({ error: 'You reached the top today! The Tower resets tomorrow.' });
  const fl = towerFloor(p, t.floor + 1), team = p.team.filter(k => p.heroes[k]).map(k => ({ key: k, ...p.heroes[k], buff: { ...t.buff } }));
  const units = buildUnits(team, fl.enemies), seed = crypto.randomInt(1, 2 ** 31), id = crypto.randomBytes(12).toString('hex');
  for (const [k, v] of pending) if (now() - v.at > 3.6e6) pending.delete(k);
  pending.set(id, { user: p.name.toLowerCase(), seed, team, enemies: fl.enemies, at: now(), tower: { floor: fl.floor, day: t.day } });
  res.json({ battleId: id, seed, units, stage: { chapter: 3, stage: fl.floor, chapterName: 'Tower · Floor ' + fl.floor + ' of ' + TOWER_FLOORS, boss: fl.boss, tower: true }, state: publicState(p) });
});
app.post('/api/tower/bless', auth, (req, res) => {
  const p = req.player, t = tower(p); if (!t.choice) return res.status(400).json({ error: 'No blessing to pick.' });
  const b = BLESSINGS.find(x => x.id === req.body.id && t.choice.includes(x.id)); if (!b) return res.status(400).json({ error: 'Pick one of the offered blessings.' });
  for (const k in b.add) t.buff[k] = Math.round((t.buff[k] + b.add[k]) * 100) / 100; t.blessings.push(b.id); t.choice = null; save();
  res.json({ tower: towerView(p), state: publicState(p) });
});
app.post('/api/tower/revive', auth, (req, res) => {
  const p = req.player, t = tower(p); if (!t.dead || t.revived) return res.status(400).json({ error: 'Nothing to revive.' });
  if (p.gems < TOWER_REVIVE) return res.status(400).json({ error: `You need ${TOWER_REVIVE} gems.` });
  p.gems -= TOWER_REVIVE; t.dead = false; t.revived = true; save(); res.json({ tower: towerView(p), state: publicState(p) });
});
function towerFinish(p, b, result, res) {
  const t = tower(p);
  if (b.tower.day !== t.day || b.tower.floor !== t.floor + 1) return res.status(400).json({ error: 'That Tower fight has expired.' });
  track(p, 'battles'); if (result.win) track(p, 'wins');
  let rewards = { gold: 0, gems: 0, win: result.win };
  if (result.win) {
    const fl = towerFloor(p, b.tower.floor); rewards = { ...fl.rewards, win: true }; p.gold += rewards.gold; p.gems += rewards.gems; t.gold += rewards.gold; t.gems += rewards.gems; if (fl.boss) rewards.items = dropItems(p, 3); else if (fl.floor % 5 === 0) rewards.items = dropItems(p, 1);
    if (fl.floor % 5 === 0) { rewards.essence = 4 + fl.floor; p.essence = (p.essence || 0) + rewards.essence; }
    t.floor = fl.floor; t.best = Math.max(t.best, t.floor);
    if (t.floor < TOWER_FLOORS) { const pool = [...BLESSINGS].sort(() => Math.random() - .5).slice(0, 3); t.choice = pool.map(x => x.id); }
  } else t.dead = true;
  save();
  return res.json({ win: result.win, rewards, tower: towerView(p), blessings: t.choice ? BLESSINGS.filter(x => t.choice.includes(x.id)) : null, state: publicState(p) });
}


// ---------- items, gear, ranks and skills (Hero Wars-style progression) ----------
function dropItems(p, n) { p.items = p.items || {}; const got = {}; for (let i = 0; i < n; i++) { const k = PG.SLOTS[crypto.randomInt(0, PG.SLOTS.length)].id; p.items[k] = (p.items[k] || 0) + 1; got[k] = (got[k] || 0) + 1; } return got; }
app.post('/api/gear/equip', auth, (req, res) => {
  const p = req.player, h = p.heroes[req.body.key], slot = PG.SLOTS.find(x => x.id === req.body.slot);
  if (!h || !slot) return res.status(400).json({ error: 'Pick a hero and a slot.' });
  h.gear = h.gear || {}; if (h.gear[slot.id]) return res.status(400).json({ error: 'That slot is already filled.' });
  const need = PG.itemsNeeded(h.rank || 0), have = (p.items || {})[slot.id] || 0;
  if (have < need) return res.status(400).json({ error: `You need ${need} ${slot.name}${need > 1 ? 's' : ''} (you have ${have}). Win battles to find more.` });
  p.items[slot.id] -= need; h.gear[slot.id] = true; save(); res.json({ state: publicState(p) });
});
app.post('/api/gear/promote', auth, (req, res) => {
  const p = req.player, h = p.heroes[req.body.key]; if (!h) return res.status(400).json({ error: 'Unknown hero.' });
  const r = h.rank || 0; if (r >= PG.RANKS.length - 1) return res.status(400).json({ error: 'This hero is already at the top rank.' });
  if (!PG.SLOTS.every(x => (h.gear || {})[x.id])) return res.status(400).json({ error: 'Fill all four gear slots first.' });
  const cost = PG.promoteCost(r); if (p.gold < cost) return res.status(400).json({ error: `You need ${cost} gold.` });
  p.gold -= cost; h.rank = r + 1; h.gear = {}; save(); res.json({ rank: PG.RANKS[h.rank], state: publicState(p) });
});
app.post('/api/skill/up', auth, (req, res) => {
  const p = req.player, h = p.heroes[req.body.key]; if (!h) return res.status(400).json({ error: 'Unknown hero.' });
  const lv = h.skill || 1; if (lv >= PG.SKILL_MAX) return res.status(400).json({ error: 'Skill is at max level.' });
  if (h.level < PG.skillNeedsLevel(lv)) return res.status(400).json({ error: `Hero needs level ${PG.skillNeedsLevel(lv)} first.` });
  const cost = PG.skillCost(lv); if (p.gold < cost) return res.status(400).json({ error: `You need ${cost} gold.` });
  p.gold -= cost; h.skill = lv + 1; save(); res.json({ state: publicState(p) });
});

// ---------- Outland: three bosses that get stronger each time you beat them ----------
const OUTLAND = [
  { id: 'troll', name: 'Mountain King', boss: 'troll', adds: ['goblin', 'goblin'], desc: 'A huge troll that hits hard. Bring armor.' },
  { id: 'drake', name: 'Cinder Wyrm', boss: 'drake', adds: ['imp', 'imp'], desc: 'Burns the whole team. Bring health.' },
  { id: 'wraith', name: 'Grave Lord', boss: 'wraith', adds: ['skeleton', 'skeleton'], desc: 'Drains life. Kill it fast.' },
].filter(b => ENEMIES[b.boss] && b.adds.every(a => ENEMIES[a]));
const OUTLAND_TRIES = 3;
function outland(p) { const o = p.outland = p.outland || { lv: {} }; if (o.day !== today()) { o.day = today(); o.used = 0; } return o; }
function outlandFight(p, b) {
  const o = outland(p), lv = o.lv[b.id] || 1, team = arenaTeam(p), tl = Math.max(1, Math.round(team.reduce((n, h) => n + h.level, 0) / Math.max(1, team.length)));
  const keys = [b.boss + '@boss', ...b.adds], sig = 'out:' + b.id + ':' + team.map(x => x.key + x.level + '.' + x.stars + '.' + x.rank + Object.keys(x.gear).length + '.' + x.skill).join();
  o.cal = o.cal || {};
  if (!o.cal[sig]) { const wins = m => [11, 22, 33].filter(sd => simulate(team, keys.map(k => ({ key: k, level: tl, mul: m })), sd, []).win).length; let lo = .05, hi = 8; for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; wins(m) >= 2 ? lo = m : hi = m; } o.cal = { ...o.cal, [sig]: lo }; }
  const mul = Math.round(o.cal[sig] * (0.8 + 0.07 * lv) * 1000) / 1000;
  return { lv, level: tl, enemies: keys.map(k => ({ key: k, level: tl, mul })), rewards: { gold: 1500 + lv * 500, gems: 20 + lv * 6, items: 2 + Math.floor(lv / 2) } };
}
app.get('/api/outland', auth, (req, res) => { const p = req.player, o = outland(p);
  res.json({ outland: { tries: OUTLAND_TRIES - o.used, max: OUTLAND_TRIES, bosses: OUTLAND.map(b => { const f = outlandFight(p, b), E = ENEMIES[b.boss]; return { id: b.id, name: b.name, desc: b.desc, key: b.boss, glyph: E.glyph, color: E.color, lv: f.lv, rewards: f.rewards, adds: b.adds.map(a => ({ key: a, name: ENEMIES[a].name, glyph: ENEMIES[a].glyph, color: ENEMIES[a].color })) }; }) }, state: publicState(p) }); save(); });
app.post('/api/outland/start', auth, (req, res) => {
  const p = req.player, o = outland(p), b = OUTLAND.find(x => x.id === req.body.boss); if (!b) return res.status(400).json({ error: 'Pick a boss.' });
  if (o.used >= OUTLAND_TRIES) return res.status(400).json({ error: 'No Outland tries left today. Come back tomorrow.' });
  const f = outlandFight(p, b), team = p.team.filter(k => p.heroes[k]).map(k => ({ key: k, ...p.heroes[k] }));
  o.used++; const seed = crypto.randomInt(1, 2 ** 31), id = crypto.randomBytes(12).toString('hex');
  pending.set(id, { user: p.name.toLowerCase(), seed, team, enemies: f.enemies, at: now(), outland: { boss: b.id, lv: f.lv } }); save();
  res.json({ battleId: id, seed, units: buildUnits(team, f.enemies), stage: { chapter: 2, stage: f.lv, chapterName: `Outland · ${b.name} · level ${f.lv}`, boss: true, tower: true }, state: publicState(p) });
});
function outlandFinish(p, b, result, res) {
  const o = outland(p); track(p, 'battles'); let rewards = { gold: 300, gems: 0, win: false };
  if (result.win) { const f = outlandFight(p, OUTLAND.find(x => x.id === b.outland.boss)); rewards = { gold: f.rewards.gold, gems: f.rewards.gems, win: true, essence: 6 + 2 * Math.min(20, f.lv) }; p.essence = (p.essence || 0) + rewards.essence; rewards.items = dropItems(p, f.rewards.items); rewards.souls = giveSouls(p, 3); o.lv[b.outland.boss] = b.outland.lv + 1; track(p, 'wins'); }
  p.gold += rewards.gold; p.gems += rewards.gems; save();
  return res.json({ win: result.win, rewards, outland: { boss: b.outland.boss, lv: o.lv[b.outland.boss] || 1 }, state: publicState(p) });
}

// ---------- Guilds: members, chat, daily donation, and a shared raid boss ----------
db.guilds = db.guilds || {};
const GUILD_MAX = 30, RAID_TRIES = 2, RAID_BOSSES = ['troll', 'drake', 'wraith', 'skeleton'].filter(k => ENEMIES[k]);
const guildOf = p => p.guild && db.guilds[p.guild] ? db.guilds[p.guild] : null;
function raid(g) {
  if (!g.raid || g.raid.hp <= 0 && g.raid.day !== today()) { const lv = g.raid ? g.raid.lv + (g.raid.hp <= 0 ? 1 : 0) : 1; g.raid = { lv, key: RAID_BOSSES[(lv - 1) % RAID_BOSSES.length], hpMax: 12000 * lv * Math.max(1, g.members.length / 3), dmg: {}, day: today(), tries: {} }; g.raid.hp = g.raid.hpMax; }
  if (g.raid.day !== today()) { g.raid.day = today(); g.raid.tries = {}; }
  return g.raid;
}
function guildView(g, p) {
  const r = raid(g), E = ENEMIES[r.key];
  return { id: g.id, name: g.name, motto: g.motto, owner: g.owner, level: g.level, xp: g.xp, xpNext: 1000 * g.level, members: g.members.map(n => { const u = db.users[n]; return { name: u ? u.player.name : n, power: u ? teamPower(u.player) : 0, owner: n === g.owner, gave: (g.donated || {})[n] === today() }; }).sort((a, b) => b.power - a.power),
    chat: (g.chat || []).slice(-40), donatedToday: (g.donated || {})[p.name.toLowerCase()] === today(),
    raid: { lv: r.lv, name: 'Raid ' + E.name, key: r.key, glyph: E.glyph, color: E.color, hp: Math.max(0, Math.round(r.hp)), hpMax: Math.round(r.hpMax), triesLeft: RAID_TRIES - (r.tries[p.name.toLowerCase()] || 0), tries: RAID_TRIES,
      top: Object.entries(r.dmg).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([n, d]) => ({ name: db.users[n] ? db.users[n].player.name : n, dmg: Math.round(d) })), claim: !!(g.raidWins || {})[p.name.toLowerCase()] } };
}
app.get('/api/guild', auth, (req, res) => {
  const p = req.player, g = guildOf(p); if (g) { const v = guildView(g, p); save(); return res.json({ guild: v, state: publicState(p) }); }
  res.json({ guild: null, list: Object.values(db.guilds).filter(x => x.members.length < GUILD_MAX).sort((a, b) => b.level - a.level || b.members.length - a.members.length).slice(0, 30).map(x => ({ id: x.id, name: x.name, motto: x.motto, level: x.level, members: x.members.length, max: GUILD_MAX })), state: publicState(p) });
});
app.post('/api/guild/create', auth, (req, res) => {
  const p = req.player; if (guildOf(p)) return res.status(400).json({ error: 'Leave your guild first.' });
  const name = String(req.body.name || '').replace(/[^\p{L}\p{N} _'-]/gu, '').trim().slice(0, 24); if (name.length < 3) return res.status(400).json({ error: 'Guild name: 3–24 letters.' });
  if (Object.values(db.guilds).some(g => g.name.toLowerCase() === name.toLowerCase())) return res.status(400).json({ error: 'That name is taken.' });
  if (p.gold < 5000) return res.status(400).json({ error: 'Starting a guild costs 5,000 gold.' });
  p.gold -= 5000; const id = crypto.randomBytes(5).toString('hex'), me = p.name.toLowerCase();
  db.guilds[id] = { id, name, motto: String(req.body.motto || '').slice(0, 80), owner: me, members: [me], level: 1, xp: 0, created: now(), chat: [], donated: {} }; p.guild = id; save();
  res.json({ guild: guildView(db.guilds[id], p), state: publicState(p) });
});
app.post('/api/guild/join', auth, (req, res) => {
  const p = req.player, g = db.guilds[req.body.id]; if (guildOf(p)) return res.status(400).json({ error: 'Leave your guild first.' });
  if (!g) return res.status(404).json({ error: 'Guild not found.' }); if (g.members.length >= GUILD_MAX) return res.status(400).json({ error: 'That guild is full.' });
  g.members.push(p.name.toLowerCase()); p.guild = g.id; (g.chat = g.chat || []).push({ sys: true, text: `${p.name} joined the guild`, at: now() }); save();
  res.json({ guild: guildView(g, p), state: publicState(p) });
});
app.post('/api/guild/leave', auth, (req, res) => {
  const p = req.player, g = guildOf(p), me = p.name.toLowerCase(); if (!g) return res.status(400).json({ error: 'You are not in a guild.' });
  g.members = g.members.filter(n => n !== me); p.guild = null;
  if (!g.members.length) delete db.guilds[g.id]; else { if (g.owner === me) g.owner = g.members[0]; g.chat.push({ sys: true, text: `${p.name} left the guild`, at: now() }); }
  save(); res.json({ ok: true, state: publicState(p) });
});
app.post('/api/guild/chat', auth, (req, res) => {
  const p = req.player, g = guildOf(p); if (!g) return res.status(400).json({ error: 'Join a guild first.' });
  const text = String(req.body.text || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 300); if (!text) return res.status(400).json({ error: 'Write something.' });
  g.chat = (g.chat || []).concat({ by: p.name, text, at: now() }).slice(-100); save(); res.json({ guild: guildView(g, p) });
});
app.post('/api/guild/donate', auth, (req, res) => {
  const p = req.player, g = guildOf(p), me = p.name.toLowerCase(); if (!g) return res.status(400).json({ error: 'Join a guild first.' });
  g.donated = g.donated || {}; if (g.donated[me] === today()) return res.status(400).json({ error: 'You already donated today.' });
  if (p.gold < 1000) return res.status(400).json({ error: 'Donating costs 1,000 gold.' });
  p.gold -= 1000; g.donated[me] = today(); g.xp += 100; while (g.xp >= 1000 * g.level) { g.xp -= 1000 * g.level; g.level++; g.chat.push({ sys: true, text: `Guild reached level ${g.level}!`, at: now() }); }
  const gift = { gems: 20 + g.level * 5 }; gift.items = dropItems(p, 1); p.gems += gift.gems; save();
  res.json({ reward: gift, guild: guildView(g, p), state: publicState(p) });
});
app.post('/api/guild/raid/start', auth, (req, res) => {
  const p = req.player, g = guildOf(p), me = p.name.toLowerCase(); if (!g) return res.status(400).json({ error: 'Join a guild first.' });
  const r = raid(g); if (r.hp <= 0) return res.status(400).json({ error: 'The raid boss is already down. A stronger one comes tomorrow.' });
  if ((r.tries[me] || 0) >= RAID_TRIES) return res.status(400).json({ error: 'No raid tries left today.' });
  r.tries[me] = (r.tries[me] || 0) + 1;
  const team = p.team.filter(k => p.heroes[k]).map(k => ({ key: k, ...p.heroes[k] })), tl = Math.max(1, Math.round(team.reduce((n, h) => n + h.level, 0) / Math.max(1, team.length)));
  const enemies = [{ key: r.key + '@boss', level: tl + r.lv * 2, mul: 6 }], seed = crypto.randomInt(1, 2 ** 31), id = crypto.randomBytes(12).toString('hex');
  pending.set(id, { user: me, seed, team, enemies, at: now(), raid: { guild: g.id, lv: r.lv } }); save();
  res.json({ battleId: id, seed, units: buildUnits(team, enemies), stage: { chapter: 3, stage: r.lv, chapterName: `Guild raid · ${ENEMIES[r.key].name} · level ${r.lv}`, boss: true, tower: true }, state: publicState(p) });
});
function raidFinish(p, b, result, res) {
  const g = db.guilds[b.raid.guild], me = p.name.toLowerCase(); track(p, 'battles');
  const dmg = (result.log || []).reduce((n, e) => n + (e.hits || []).filter(h => String(h.id).startsWith('e')).reduce((m, h) => m + (h.dmg || 0), 0), 0);
  let killed = false; const rewards = { gold: 500 + Math.round(dmg / 20), gems: 0, win: result.win };
  EX.hofAdd(p, dmg); if (g) { const r = raid(g); if (r.lv === b.raid.lv && r.hp > 0) { r.hp -= dmg; r.dmg[me] = (r.dmg[me] || 0) + dmg; if (r.hp <= 0) { killed = true; r.hp = 0; g.chat.push({ sys: true, text: `${p.name} landed the final blow on the raid boss!`, at: now() }); g.raidWins = Object.fromEntries(Object.keys(r.dmg).map(n => [n, r.lv])); } } }
  rewards.items = dropItems(p, 1 + (killed ? 2 : 0)); rewards.souls = giveSouls(p, 2); if (killed) rewards.gems = 100;
  p.gold += rewards.gold; p.gems += rewards.gems; save();
  res.json({ win: result.win, rewards, raid: { dmg: Math.round(dmg), killed }, guild: g ? guildView(g, p) : null, state: publicState(p) });
}
app.post('/api/guild/raid/claim', auth, (req, res) => {
  const p = req.player, g = guildOf(p), me = p.name.toLowerCase(); if (!g || !(g.raidWins || {})[me]) return res.status(400).json({ error: 'No raid reward to claim.' });
  const lv = g.raidWins[me]; delete g.raidWins[me]; const reward = { gems: 150 + lv * 30, gold: 5000 + lv * 1500 }; reward.items = dropItems(p, 3 + lv); p.gems += reward.gems; p.gold += reward.gold; save();
  res.json({ reward, guild: guildView(g, p), state: publicState(p) });
});


// ---------- Titans + Titan Valley ----------
const TITAN_UNLOCK = 40, TITAN_STAR = [0, 20, 40, 80, 120, 200], VALLEY_TRIES = 3;
function titansOf(p) { p.titans = p.titans || {}; p.titanSouls = p.titanSouls || {}; p.potions = p.potions || 0; return p.titans; }
const potionCost = lv => 5 + lv * 3;
function titanView(p) {
  const T = titansOf(p);
  return Object.entries(TITANS).map(([k, b]) => { const t = T[k], st = t ? heroStats(k, t.level, t.stars) : null;
    return { key: k, name: b.name, element: b.element, color: b.color, glyph: b.glyph, skill: b.skill, owned: !!t, level: t ? t.level : 0, stars: t ? t.stars : 0, souls: p.titanSouls[k] || 0,
      unlock: TITAN_UNLOCK, starCost: t && t.stars < 6 ? TITAN_STAR[t.stars] : null, potionCost: t ? potionCost(t.level) : null, ...(st ? { hp: st.hp, atk: st.atk, armor: st.armor, power: power(st) } : {}) }; });
}
function giveSouls(p, n) { titansOf(p); const ks = Object.keys(TITANS), got = {}; for (let i = 0; i < n; i++) { const k = ks[crypto.randomInt(0, ks.length)]; p.titanSouls[k] = (p.titanSouls[k] || 0) + 1; got[k] = (got[k] || 0) + 1; } return got; }
function valley(p) { const v = p.valley = p.valley || { lv: 1 }; if (v.day !== today()) { v.day = today(); v.used = 0; } return v; }
function valleyFight(p) {
  const v = valley(p), T = titansOf(p), team = Object.entries(T).map(([k, t]) => ({ key: k, level: t.level, stars: t.stars }));
  const ks = Object.keys(TITANS), h = crypto.createHash('sha256').update(today() + ':valley:' + v.lv).digest();
  const foes = Array.from({ length: Math.min(4, 1 + Math.floor(v.lv / 3) + 1) }, (_, i) => ks[h[i] % ks.length]);
  const tl = Math.max(1, Math.round(team.reduce((n, x) => n + x.level, 0) / Math.max(1, team.length)));
  const sig = 'val:' + v.lv + ':' + team.map(x => x.key + x.level + '.' + x.stars).join();
  v.cal = v.cal || {};
  if (team.length && !v.cal[sig]) { const wins = m => [11, 22, 33].filter(sd => simulate(team, foes.map(k => ({ key: k, level: tl, hero: true, mul: m })), sd, []).win).length; let lo = .05, hi = 8; for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; wins(m) >= 2 ? lo = m : hi = m; } v.cal = { [sig]: lo }; }
  const mul = Math.round((v.cal[sig] || 1) * (0.8 + 0.05 * v.lv) * 1000) / 1000;
  return { lv: v.lv, team, enemies: foes.map(k => ({ key: k, level: tl, hero: true, mul })), rewards: { gold: 1000 + v.lv * 300, potions: 6 + v.lv, souls: 4 + Math.floor(v.lv / 2) } };
}
app.get('/api/titans', auth, (req, res) => { const p = req.player; titansOf(p); const v = valley(p), f = Object.keys(p.titans).length ? valleyFight(p) : null; save();
  res.json({ titans: titanView(p), potions: p.potions, freeTitan: !Object.keys(p.titans).length, valley: { lv: v.lv, tries: VALLEY_TRIES - v.used, max: VALLEY_TRIES, enemies: f ? f.enemies.map(e => ({ key: e.key, name: TITANS[e.key].name, color: TITANS[e.key].color, glyph: TITANS[e.key].glyph })) : [], rewards: f && f.rewards }, state: publicState(p) }); });
app.post('/api/titans/unlock', auth, (req, res) => {
  const p = req.player, T = titansOf(p), k = req.body.key; if (!TITANS[k]) return res.status(400).json({ error: 'Unknown titan.' }); if (T[k]) return res.status(400).json({ error: 'You already have this titan.' });
  const free = !Object.keys(T).length; if (!free && (p.titanSouls[k] || 0) < TITAN_UNLOCK) return res.status(400).json({ error: `You need ${TITAN_UNLOCK} ${TITANS[k].name} soul stones.` });
  if (!free) p.titanSouls[k] -= TITAN_UNLOCK; T[k] = { level: 1, stars: 1 }; save(); res.json({ ok: true, state: publicState(p) });
});
app.post('/api/titans/levelup', auth, (req, res) => {
  const p = req.player, t = titansOf(p)[req.body.key]; if (!t) return res.status(400).json({ error: 'Unlock this titan first.' });
  const c = potionCost(t.level); if (p.potions < c) return res.status(400).json({ error: `You need ${c} titan potions. Win in Titan Valley to get more.` });
  if (t.level >= 10 + p.stage * 2) return res.status(400).json({ error: 'Titan level is capped by your campaign progress.' });
  p.potions -= c; t.level++; save(); res.json({ ok: true, state: publicState(p) });
});
app.post('/api/titans/evolve', auth, (req, res) => {
  const p = req.player, k = req.body.key, t = titansOf(p)[k]; if (!t) return res.status(400).json({ error: 'Unlock this titan first.' }); if (t.stars >= 6) return res.status(400).json({ error: 'Max stars.' });
  const c = TITAN_STAR[t.stars]; if ((p.titanSouls[k] || 0) < c) return res.status(400).json({ error: `You need ${c} soul stones.` });
  p.titanSouls[k] -= c; t.stars++; save(); res.json({ ok: true, state: publicState(p) });
});
app.post('/api/valley/start', auth, (req, res) => {
  const p = req.player, v = valley(p); if (!Object.keys(titansOf(p)).length) return res.status(400).json({ error: 'Unlock a titan first.' });
  if (v.used >= VALLEY_TRIES) return res.status(400).json({ error: 'No Titan Valley tries left today.' });
  const f = valleyFight(p); v.used++; const seed = crypto.randomInt(1, 2 ** 31), id = crypto.randomBytes(12).toString('hex');
  pending.set(id, { user: p.name.toLowerCase(), seed, team: f.team, enemies: f.enemies, at: now(), valley: { lv: f.lv } }); save();
  res.json({ battleId: id, seed, units: buildUnits(f.team, f.enemies), stage: { chapter: 1, stage: f.lv, chapterName: `Titan Valley · level ${f.lv}`, boss: false, tower: true }, state: publicState(p) });
});
function valleyFinish(p, b, result, res) {
  const v = valley(p); track(p, 'battles'); let rewards = { gold: 300, win: false };
  if (result.win) { const f = valleyFight(p); rewards = { gold: f.rewards.gold, potions: f.rewards.potions, win: true }; rewards.souls = giveSouls(p, f.rewards.souls); p.potions += f.rewards.potions; if (b.valley.lv === v.lv) v.lv++; track(p, 'wins'); }
  p.gold += rewards.gold; save(); res.json({ win: result.win, rewards, valley: { lv: v.lv }, state: publicState(p) });
}

// ---------- Arena: fight other players' teams (bots fill in while there are few players) ----------
const ARENA_TRIES = 5;
const ARENA_TIERS = [{ name: 'Bronze', min: 0, gems: 30 }, { name: 'Silver', min: 1100, gems: 60 }, { name: 'Gold', min: 1300, gems: 100 }, { name: 'Legend', min: 1600, gems: 150 }];
const BOT_NAMES = ['Ironclaw', 'Duskblade', 'Mossheart', 'Stormveil', 'Ashwind', 'Brightspear', 'Grimhollow', 'Frostmantle', 'Emberkin', 'Thornwatch'];
function arena(p) {
  p.arena = p.arena || { points: 1000, wins: 0, losses: 0, day: '', used: 0, rewardDay: '', opps: null, oppsAt: 0 };
  if (p.arena.day !== today()) { p.arena.day = today(); p.arena.used = 0; }
  return p.arena;
}
const tierOf = pts => [...ARENA_TIERS].reverse().find(t => pts >= t.min);
function arenaTeam(p) { return p.team.filter(k => p.heroes[k]).map(k => ({ key: k, level: p.heroes[k].level, stars: p.heroes[k].stars, rank: p.heroes[k].rank || 0, gear: { ...(p.heroes[k].gear || {}) }, skill: p.heroes[k].skill || 1, petBonus: p.heroes[k].petBonus })); }
function makeOpps(p) {
  const a = arena(p), mine = arenaTeam(p), avg = Math.max(1, Math.round(mine.reduce((s, h) => s + h.level, 0) / Math.max(1, mine.length)));
  const real = Object.values(db.users).map(u => u.player).filter(o => o.name.toLowerCase() !== p.name.toLowerCase() && o.team && o.team.length)
    .map(o => ({ id: 'p:' + o.name.toLowerCase(), name: o.name, points: arena(o).points, team: arenaTeam(o), bot: false }))
    .sort((x, y) => Math.abs(x.points - a.points) - Math.abs(y.points - a.points)).slice(0, 3);
  const keys = Object.keys(HEROES).filter(k => !TITANS[k]), opps = [...real];
  for (let i = 0; opps.length < 3; i++) {
    const lv = Math.max(1, avg + [-1, 0, 1][opps.length % 3]);
    const team = [...keys].sort(() => Math.random() - .5).slice(0, Math.max(3, Math.min(5, mine.length))).map(k => ({ key: k, level: lv, stars: 1 }));
    opps.push({ id: 'b:' + crypto.randomBytes(4).toString('hex'), name: BOT_NAMES[crypto.randomInt(0, BOT_NAMES.length)] + ' (bot)', points: Math.max(900, a.points + crypto.randomInt(-80, 81)), team, bot: true });
  }
  a.opps = opps.map(o => ({ ...o, power: o.team.reduce((s, h) => s + power(heroStats(h.key, h.level, h.stars, h)), 0) })); a.oppsAt = now();
  return a.opps;
}
function arenaView(p) {
  const a = arena(p); if (!a.opps || now() - a.oppsAt > 30 * 60e3) makeOpps(p);
  const top = Object.values(db.users).map(u => ({ name: u.player.name, points: arena(u.player).points, wins: arena(u.player).wins })).sort((x, y) => y.points - x.points).slice(0, 10);
  return { points: a.points, tier: tierOf(a.points), tiers: ARENA_TIERS, wins: a.wins, losses: a.losses, triesLeft: Math.max(0, ARENA_TRIES - a.used), tries: ARENA_TRIES,
    rewardReady: a.rewardDay !== today(), opps: a.opps.map(o => ({ id: o.id, name: o.name, points: o.points, power: o.power, bot: o.bot, team: o.team.map(h => ({ key: h.key, level: h.level, name: HEROES[h.key].name, color: HEROES[h.key].color, glyph: HEROES[h.key].glyph })) })), top };
}
app.get('/api/arena', auth, (req, res) => { const v = arenaView(req.player); save(); res.json({ arena: v, state: publicState(req.player) }); });
app.post('/api/arena/refresh', auth, (req, res) => { makeOpps(req.player); save(); res.json({ arena: arenaView(req.player) }); });
app.post('/api/arena/daily', auth, (req, res) => {
  const p = req.player, a = arena(p);
  if (a.rewardDay === today()) return res.status(400).json({ error: 'Arena reward already collected today.' });
  const t = tierOf(a.points); a.rewardDay = today(); p.gems += t.gems; save();
  res.json({ reward: { gems: t.gems }, tier: t.name, arena: arenaView(p), state: publicState(p) });
});
app.post('/api/arena/start', auth, (req, res) => {
  const p = req.player, a = arena(p);
  if (a.used >= ARENA_TRIES) return res.status(400).json({ error: 'No arena fights left today. Come back tomorrow!' });
  const o = (a.opps || []).find(x => x.id === String(req.body.opp || ''));
  if (!o) return res.status(400).json({ error: 'That opponent is gone. Refresh the list.' });
  a.used++;
  const team = arenaTeam(p), enemies = o.team.map(h => ({ ...h, hero: true }));
  const units = buildUnits(team, enemies), seed = crypto.randomInt(1, 2 ** 31), id = crypto.randomBytes(12).toString('hex');
  pending.set(id, { user: p.name.toLowerCase(), seed, team, enemies, arena: { opp: o.id, name: o.name, points: o.points }, at: now() });
  save();
  res.json({ battleId: id, seed, units, stage: { chapter: 3, stage: 'Arena', chapterName: 'vs ' + o.name, arena: true }, state: publicState(p) });
});

// Pets, Shop, Airship expeditions and Grand Arena live in game/extras.js
// ----- Artifacts: Weapon, Book and Ring for every hero (game/progress.js has the numbers) -----
const ESSENCE_PACK = { gems: 60, essence: 25 };
app.post('/api/artifact/up', auth, (req, res) => {
  const p = req.player, key = String(req.body.key || ''), h = p.heroes[key], a = PG.ARTIFACTS.find(x => x.id === req.body.slot);
  if (!h || TITANS[key]) return res.status(400).json({ error: 'Pick one of your heroes.' }); if (!a) return res.status(400).json({ error: 'Pick an artifact.' });
  if (h.level < PG.ART_UNLOCK) return res.status(400).json({ error: `Artifacts open at hero level ${PG.ART_UNLOCK}.` });
  h.art = h.art || {}; const lv = h.art[a.id] || 0; if (lv >= PG.ART_MAX) return res.status(400).json({ error: 'This artifact is at the top level.' });
  const c = lv ? PG.artCost(lv) : { essence: 0, gold: 0 };
  if ((p.essence || 0) < c.essence) return res.status(400).json({ error: `You need ${c.essence} Artifact Essence. Get it from Airship Expeditions, Outland and every 5th Tower floor.` });
  if (p.gold < c.gold) return res.status(400).json({ error: 'Not enough gold.' });
  p.essence -= c.essence; p.gold -= c.gold; h.art[a.id] = lv + 1; track(p, 'artifacts'); save(); res.json({ level: lv + 1, state: publicState(p) });
});
app.post('/api/artifact/essence', auth, (req, res) => { const p = req.player; if (p.gems < ESSENCE_PACK.gems) return res.status(400).json({ error: 'Not enough gems.' });
  p.gems -= ESSENCE_PACK.gems; p.essence = (p.essence || 0) + ESSENCE_PACK.essence; save(); res.json({ state: publicState(p) }); });
const EX = { app, auth, db, save, publicState, pending, buildUnits, simulate, heroStats, power, HEROES, TITANS, PG, today, now, track, syncEnergy, BOT_NAMES };
require('./game/extras').install(EX);
Object.assign(EX, { arenaTeam, dropItems, summonOne, sendMail, guildOf, PUBLIC_URL, ENERGY_MAX, giveBasic: give, trackHooks, teamPower });
require('./game/social').install(EX);
// Beating a new chapter's boss for the first time: that chapter's hero joins the team (like story heroes in Hero Wars)
const CHAPTER_HERO = { 4: 'bjorn', 5: 'amun', 6: 'marina' };
function chapterHero(p, s, rewards) {
  const k = s.boss && !(s.chapter > 6) && CHAPTER_HERO[s.chapter]; if (!k || !HEROES[k]) return;
  if (p.heroes[k]) { rewards.gems = (rewards.gems || 0) + 200; return; }
  p.heroes[k] = { level: Math.max(1, Math.round(s.level * 0.8)), stars: 1 }; rewards.hero = { key: k, name: HEROES[k].name };
}
app.post('/api/battle/finish', auth, (req, res) => {
  const p = req.player, b = pending.get(String(req.body.battleId || ''));
  if (!b || b.user !== p.name.toLowerCase()) return res.status(400).json({ error: 'That battle has expired. Start a new one.' });
  pending.delete(String(req.body.battleId));
  const casts = Array.isArray(req.body.casts)
    ? req.body.casts.filter(c => c && Number.isInteger(c.at) && /^a[0-4]$/.test(c.unit)).slice(0, 200) : null;
  const result = simulate(b.team, b.enemies, b.seed, casts || []);
  if (b.tower) return towerFinish(p, b, result, res);
  if (b.outland) return outlandFinish(p, b, result, res);
  if (b.raid) return raidFinish(p, b, result, res);
  if (b.war) return EX.warFinish(p, b, result, res);
  if (b.valley) return valleyFinish(p, b, result, res);
  if (b.grand) return EX.grandFinish(p, b, result, res);
  if (b.arena) {
    const a = arena(p), diff = Math.max(-15, Math.min(15, Math.round((b.arena.points - a.points) / 10)));
    const change = result.win ? 20 + diff : -Math.max(5, 10 - diff);
    a.points = Math.max(0, a.points + change); result.win ? a.wins++ : a.losses++;
    const rewards = result.win ? { gold: 1200, gems: 25, win: true, items: dropItems(p, 1) } : { gold: 300, gems: 0, win: false };
    p.gold += rewards.gold; p.gems += rewards.gems; EX.arenaCoins(p, result.win); rewards.coins = result.win ? 30 : 10;
    track(p, 'battles'); if (result.win) track(p, 'wins'); if (casts && casts.length) track(p, 'supers', Math.min(casts.length, 20));
    if (b.arena.opp.startsWith('p:')) { const d = db.users[b.arena.opp.slice(2)]; if (d) { const da = arena(d.player); da.points = Math.max(0, da.points + (result.win ? -5 : 5)); } }
    makeOpps(p); save();
    return res.json({ win: result.win, rewards, arena: { change, points: a.points, opponent: b.arena.name }, state: publicState(p) });
  }
  track(p, 'battles'); if (result.win) track(p, 'wins'); if (casts && casts.length) track(p, 'supers', Math.min(casts.length, 20));
  const s = stageInfo(b.stageIndex);
  p.battles++;
  let rewards;
  if (result.win && p.stage === b.stageIndex) {
    p.wins++; rewards = { ...s.rewards, win: true, items: dropItems(p, s.boss ? 3 : 1) }; p.stage++; chapterHero(p, s, rewards);
  } else {
    rewards = { gold: Math.round(s.rewards.gold * LOSS_SHARE), gems: 0, win: false };
  }
  p.gold += rewards.gold; p.gems += rewards.gems;
  save();
  res.json({ win: result.win, rewards, stage: s, state: publicState(p) });
});

// ---------- Adventure: the campaign played like Hero Wars' hero mode ----------
// You pick ONE hero and run through the stage in real time: enemies come at you in waves, you fight
// them as you go, and a boss waits at the end of boss stages. The fight runs in the browser; the
// server sets the stats and checks that the result is possible (time, kills) before paying rewards.
const { skillMul: advSkillMul } = require('./game/progress');
const ADV = { hp: 3.2, atk: 2.6 }; // a lone hero is a champion: tougher and harder-hitting than in a team fight
const advPending = new Map();
app.post('/api/adventure/start', auth, (req, res) => {
  const p = req.player; syncEnergy(p);
  const key = String(req.body.hero || p.team[0] || '');
  if (!p.heroes[key] || TITANS[key]) return res.status(400).json({ error: 'Pick one of your heroes.' });
  if (p.energy < ENERGY_COST) {
    const mins = Math.ceil(((ENERGY_COST - p.energy) * ENERGY_REGEN_MS - (now() - p.energyAt)) / 60000);
    return res.status(400).json({ error: `Your heroes are resting. Energy back in about ${mins} min, or refill now for ${REFILL_GEMS} gems.`, code: 'no_energy' });
  }
  p.energy -= ENERGY_COST; if (p.energy < ENERGY_MAX && p.energy + ENERGY_COST >= ENERGY_MAX) p.energyAt = now();
  const s = stageInfo(p.stage);
  // Like Hero Wars: you start the story alone with your hero, and more heroes join as you go (up to 5)
  const size = Math.min(5, [1, 2, 3, 3, 4][p.stage] || 5);
  const others = [...p.team.filter(k => k !== key && p.heroes[k] && !TITANS[k]), ...Object.keys(p.heroes).filter(k => k !== key && !p.team.includes(k) && !TITANS[k])
    .sort((x, y) => power(heroStats(y, p.heroes[y].level, p.heroes[y].stars, p.heroes[y])) - power(heroStats(x, p.heroes[x].level, p.heroes[x].stars, p.heroes[x])))];
  const keysIn = [key, ...others].slice(0, size), solo = keysIn.length === 1;
  const mkHero = k => { const h = p.heroes[k], b = HEROES[k], st = heroStats(k, h.level, h.stars, h), sk = advSkillMul(h), m = solo ? ADV : { hp: 1.6 + 1.6 / keysIn.length, atk: 1.2 + 1.4 / keysIn.length };
    return { key: k, name: b.name, role: b.role, color: b.color, level: h.level, hp: Math.round(st.hp * m.hp), atk: Math.round(st.atk * m.atk), armor: st.armor, speed: st.speed,
      skill: { name: b.skill.name, type: b.skill.type, power: Math.round(b.skill.power * sk * 100) / 100 } }; };
  const heroes = keysIn.map(mkHero), hero = heroes[0];
  // three waves of the stage's enemies, a little stronger each wave; the boss (if any) comes last, alone
  const plain = s.enemies.filter(k => !String(k).includes('@boss')), boss = s.enemies.find(k => String(k).includes('@boss'));
  const mk = (k, mul, isBoss) => { const key2 = String(k).split('@')[0], e = ENEMIES[key2], es = enemyStats(key2, s.level);
    const m = isBoss ? 2.4 : mul; return { key: key2, name: (isBoss ? 'Chieftain ' : '') + e.name, color: e.color, hp: Math.round(es.hp * m), atk: Math.round(es.atk * (isBoss ? 1.1 : mul)), armor: es.armor, speed: es.speed, boss: !!isBoss,
      ranged: ['shaman', 'imp', 'wraith', 'naga'].includes(key2) }; };
  const waves = [0, 1, 2].map(w => (plain.length ? plain : s.enemies).map(k => mk(k, 1 + w * 0.12)));
  if (boss) waves.push([mk(boss, 1, true)]);
  const id = crypto.randomBytes(12).toString('hex'), total = waves.reduce((n, w) => n + w.length, 0);
  for (const [k, v] of advPending) if (now() - v.at > 3.6e6) advPending.delete(k);
  advPending.set(id, { user: p.name.toLowerCase(), stageIndex: p.stage, total, at: now(), hero: key });
  save();
  res.json({ advId: id, hero, heroes, waves, stage: s, state: publicState(p) });
});
app.post('/api/adventure/finish', auth, (req, res) => {
  const p = req.player, a = advPending.get(String(req.body.advId || ''));
  if (!a || a.user !== p.name.toLowerCase()) return res.status(400).json({ error: 'That run has expired. Start a new one.' });
  advPending.delete(String(req.body.advId));
  const kills = Math.max(0, Math.min(a.total, Math.round(+req.body.kills || 0))), secs = (now() - a.at) / 1000;
  // a real run takes time: at least ~1.2 s per enemy defeated (the browser can't just claim a win)
  const win = req.body.win === true && kills === a.total && secs >= a.total * 1.2;
  track(p, 'battles'); if (win) track(p, 'wins');
  const s = stageInfo(a.stageIndex); p.battles++;
  let rewards;
  if (win && p.stage === a.stageIndex) { p.wins++; rewards = { ...s.rewards, win: true, items: dropItems(p, s.boss ? 3 : 1) }; p.stage++; chapterHero(p, s, rewards); }
  else if (win) rewards = { gold: Math.round(s.rewards.gold * LOSS_SHARE), gems: 0, win: true };
  else rewards = { gold: Math.round(s.rewards.gold * LOSS_SHARE * Math.max(.3, kills / a.total)), gems: 0, win: false };
  p.gold += rewards.gold; p.gems += rewards.gems; save();
  res.json({ win, rewards, stage: s, kills, total: a.total, state: publicState(p) });
});

app.post('/api/energy/refill', auth, (req, res) => {
  const p = req.player; syncEnergy(p);
  if (p.energy >= ENERGY_MAX) return res.status(400).json({ error: 'Energy is already full.' });
  if (p.gems < REFILL_GEMS) return res.status(400).json({ error: `You need ${REFILL_GEMS} gems.` });
  p.gems -= REFILL_GEMS; p.energy = ENERGY_MAX; p.energyAt = now(); save();
  res.json({ state: publicState(p) });
});

app.post('/api/levelup', auth, (req, res) => {
  const p = req.player, key = req.body.key, h = p.heroes[key];
  if (!h) return res.status(400).json({ error: 'Unknown hero.' });
  const cap = 10 + p.stage * 2;
  if (h.level >= cap) return res.status(400).json({ error: `Level cap is ${cap}. Clear more stages to raise it.` });
  const cost = levelCost(h.level);
  if (p.gold < cost) return res.status(400).json({ error: `You need ${cost} gold.` });
  p.gold -= cost; h.level++; track(p, 'levelups'); save();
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
  track(p, 'summons', count);
  save();
  res.json({ got, state: publicState(p) });
});

function summonOne(p) { const key = rollHero(crypto.randomInt(0, 1e6) / 1e6); let isNew = false, refund = 0; if (!p.heroes[key]) { p.heroes[key] = { level: 1, stars: 1 }; isNew = true; } else if (p.heroes[key].stars < MAX_STARS) p.heroes[key].stars++; else { refund = 500; p.gold += refund; }
  const b = HEROES[key]; return { key, name: b.name, glyph: b.glyph, color: b.color, rarity: b.rarity, isNew, stars: p.heroes[key].stars, refund }; }
app.get('/api/event', auth, (req, res) => { const v = eventView(req.player); save(); res.json({ event: v }); });
app.post('/api/event/claim', auth, (req, res) => {
  const p = req.player, e = activeEvent(); if (!e) return res.status(400).json({ error: 'There is no event on right now.' }); const s = evState(p), d = process.env.EVENT_DATE || today();
  if (req.body.daily) { if (s.day === d) return res.status(400).json({ error: 'Come back tomorrow for more.' }); s.day = d; s.flakes += e.daily; save(); return res.json({ got: e.daily, event: eventView(p), state: publicState(p) }); }
  const q = e.quests.find(x => x.id === req.body.id); if (!q) return res.status(404).json({ error: 'Quest not found.' });
  if (s.claimed.includes(q.id)) return res.status(400).json({ error: 'Already claimed.' }); if ((s.prog[q.track] || 0) < q.goal) return res.status(400).json({ error: 'Not finished yet.' });
  s.claimed.push(q.id); s.flakes += q.flakes; save(); res.json({ got: q.flakes, event: eventView(p), state: publicState(p) });
});
app.post('/api/event/buy', auth, (req, res) => {
  const p = req.player, e = activeEvent(); if (!e) return res.status(400).json({ error: 'There is no event on right now.' }); const s = evState(p);
  const x = e.shop.find(z => z.id === req.body.id); if (!x) return res.status(404).json({ error: 'Not in the shop.' });
  if ((s.bought[x.id] || 0) >= x.limit) return res.status(400).json({ error: 'Sold out for you.' }); if (s.flakes < x.price) return res.status(400).json({ error: `You need ${x.price} ${e.cur.toLowerCase()}.` });
  const g = x.give, out = {};
  if (g.star) { const h = p.heroes[req.body.hero]; if (!h) return res.status(400).json({ error: 'Pick one of your heroes.' }); if (h.stars >= MAX_STARS) return res.status(400).json({ error: 'That hero already has every star.' }); h.stars++; out.hero = { key: req.body.hero, name: HEROES[req.body.hero].name, stars: h.stars }; }
  if (g.summon) out.summon = summonOne(p);
  if (g.items) out.items = dropItems(p, g.items); if (g.souls) out.souls = giveSouls(p, g.souls); give(p, g);
  s.flakes -= x.price; s.bought[x.id] = (s.bought[x.id] || 0) + 1; save(); res.json({ got: out, event: eventView(p), state: publicState(p) });
});

app.post('/api/idle', auth, (req, res) => {
  const p = req.player, pend = idlePending(p);
  if (pend.gold <= 0) return res.status(400).json({ error: 'Nothing to collect yet.' });
  p.gold += pend.gold; p.gems += pend.gems; p.idleFrom = now(); save();
  res.json({ collected: pend, state: publicState(p) });
});

app.post('/api/quests/claim', auth, (req, res) => {
  const p = req.player, q = quests(p), id = String(req.body.id || '');
  if (id === 'all') {
    if (!questView(p).bonusReady) return res.status(400).json({ error: 'Finish and claim every quest first.' });
    q.claimed.push('all'); give(p, QUEST_BONUS); save(); return res.json({ reward: QUEST_BONUS, state: publicState(p) });
  }
  const x = QUESTS.find(z => z.id === id);
  if (!x) return res.status(400).json({ error: 'Unknown quest.' });
  if (q.claimed.includes(id)) return res.status(400).json({ error: 'Already claimed today.' });
  if ((q.prog[x.track] || 0) < x.goal) return res.status(400).json({ error: 'Not finished yet.' });
  q.claimed.push(id); give(p, x.reward); save();
  res.json({ reward: x.reward, state: publicState(p) });
});

app.post('/api/login-reward', auth, (req, res) => {
  const p = req.player, v = loginView(p);
  if (v.claimedToday) return res.status(400).json({ error: 'Already collected today. Come back tomorrow!' });
  const r = LOGIN_REWARDS[v.day]; give(p, r); p.login = { day: v.day, last: today() }; save();
  res.json({ reward: r, day: v.day, state: publicState(p) });
});

app.post('/api/daily', auth, (req, res) => {
  const p = req.player;
  if (now() < p.dailyAt) return res.status(400).json({ error: 'Daily reward already claimed. Come back later.' });
  const gift = { gold: 800 + p.stage * 50, gems: 120 };
  p.gold += gift.gold; p.gems += gift.gems; p.dailyAt = now() + 20 * 3.6e6; save();
  res.json({ gift, state: publicState(p) });
});

app.post('/api/referral', auth, (req, res) => {
  const err = applyReferral(req.player, req.body.code);
  if (err) return res.status(400).json({ error: err });
  save();
  res.json({ reward: REF_NEW, state: publicState(req.player) });
});

app.post('/api/promo', auth, (req, res) => {
  const p = req.player, code = String(req.body.code || '').trim().toUpperCase();
  p.promos = p.promos || [];
  // A friend's referral code typed here works too
  if (!PROMOS[code] && ownerOfCode(code)) {
    const err = applyReferral(p, code);
    if (err) return res.status(400).json({ error: err });
    save(); return res.json({ reward: REF_NEW, state: publicState(p) });
  }
  const r = PROMOS[code];
  if (!r) return res.status(400).json({ error: 'That code is not valid.' });
  if (p.promos.includes(code)) return res.status(400).json({ error: 'You already used this code.' });
  p.promos.push(code); give(p, r); save();
  res.json({ reward: r, state: publicState(p) });
});

app.get('/api/leaderboard', (req, res) => {
  const rows = Object.values(db.users).map(u => ({ name: u.player.name, stage: u.player.stage, power: teamPower(u.player) }))
    .sort((a, b) => b.stage - a.stage || b.power - a.power).slice(0, 25);
  res.json({ rows });
});

app.get('/healthz', (req, res) => res.json({ ok: true }));

if (require.main === module) server.listen(PORT, () => console.log('Realm of Valor on :' + PORT));
module.exports = server;
