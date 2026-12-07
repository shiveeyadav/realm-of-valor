// Realm of Valor — client
const $ = s => document.querySelector(s);
let token = localStorage.getItem('rov_token') || '';
let S = null;            // player state
let tab = 'campaign';
let teamDraft = null;

async function api(path, body) {
  const r = await fetch('/api/' + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== 'login') { logout(); throw new Error(j.error || 'Please log in.'); }
  if (!r.ok) throw new Error(j.error || 'Something went wrong.');
  if (j.state) { S = j.state; renderTop(); }
  return j;
}
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 2200); }
const fmt = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(1) + 'k' : String(n);
const stars = n => '★'.repeat(n);
const av = (u, cls = '') => `<div class="av ${cls}" style="background:${u.color}">${u.glyph}</div>`;

// ---------- auth ----------
$('#authForm').addEventListener('submit', async e => {
  e.preventDefault();
  const mode = e.submitter?.dataset.mode || 'login';
  $('#authErr').textContent = '';
  try {
    const j = await api(mode, { username: $('#u').value, password: $('#p').value });
    token = j.token; localStorage.setItem('rov_token', token);
    enter();
    if (mode === 'register') toast('Welcome, ' + S.name + '! Four heroes have joined you.');
  } catch (err) { $('#authErr').textContent = err.message; }
});
function logout() { token = ''; localStorage.removeItem('rov_token'); $('#game').classList.add('hidden'); $('#auth').classList.remove('hidden'); }
function enter() { $('#auth').classList.add('hidden'); $('#game').classList.remove('hidden'); renderTop(); render(); }

function renderTop() {
  if (!S) return;
  $('#pname').textContent = S.name;
  $('#ppower').textContent = 'Team power ' + fmt(S.teamPower);
  $('#gold').textContent = fmt(S.gold);
  $('#gems').textContent = fmt(S.gems);
}

document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => {
  tab = b.dataset.tab; teamDraft = null;
  document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('on', x === b));
  render();
});

function render() { ({ campaign, heroes, team, summon, ranks })[tab](); }

// ---------- campaign ----------
function campaign() {
  const n = S.next, ok = S.teamPower >= n.enemyPower * 0.8;
  $('#view').innerHTML = `
    <h2>Campaign</h2>
    <div class="card">
      <div class="stage-head"><div><b>Chapter ${n.chapter} · Stage ${n.stage}</b> <span class="ch">${n.chapterName}</span></div>${n.boss ? '<span class="boss">BOSS</span>' : ''}</div>
      <div class="lineup">${n.enemies.map(e => `<div class="unit">${av(e)}<small>${e.name}<br>Lv ${n.level}</small></div>`).join('')}</div>
      <div class="vs"><span>Your power <b>${fmt(S.teamPower)}</b></span><span>Enemy power <b>${fmt(n.enemyPower)}</b></span></div>
      <p class="meta" style="color:var(--dim);margin:0 0 12px">Rewards: 🪙 ${n.rewards.gold} · 💎 ${n.rewards.gems}${ok ? '' : ' — <span style="color:var(--red)">this fight looks hard; level up your heroes first</span>'}</p>
      <button class="btn gold" id="fight">Fight</button>
    </div>
    <div class="card idle">
      <div><b>Camp rewards</b><br><small style="color:var(--dim)">${fmt(S.idleRates.goldPerHour)} gold/hour while you are away (up to ${S.idle.cap} h)</small></div>
      <div><span style="margin-right:10px">🪙 ${fmt(S.idle.gold)} · 💎 ${S.idle.gems}</span><button class="btn" id="collect" ${S.idle.gold > 0 ? '' : 'disabled'}>Collect</button></div>
    </div>
    <div class="card idle">
      <div><b>Daily gift</b><br><small style="color:var(--dim)">Free gold and gems once a day</small></div>
      <button class="btn" id="daily" ${S.dailyReady ? '' : 'disabled'}>${S.dailyReady ? 'Claim' : 'Claimed'}</button>
    </div>`;
  $('#fight').onclick = fight;
  $('#collect').onclick = async () => { try { const j = await api('idle', {}); toast(`Collected ${j.collected.gold} gold and ${j.collected.gems} gems`); render(); } catch (e) { toast(e.message); } };
  $('#daily').onclick = async () => { try { const j = await api('daily', {}); toast(`Daily gift: ${j.gift.gold} gold, ${j.gift.gems} gems`); render(); } catch (e) { toast(e.message); } };
}

async function fight() {
  $('#fight').disabled = true;
  try { const j = await api('battle', {}); await playBattle(j.result); showResult(j); }
  catch (e) { toast(e.message); }
  render();
}

// ---------- battle playback ----------
let speed = 1, skip = false;
$('#speedBtn').onclick = () => { speed = speed === 1 ? 2 : speed === 2 ? 4 : 1; $('#speedBtn').textContent = 'Speed ×' + speed; };
$('#skipBtn').onclick = () => { skip = true; };
const wait = ms => new Promise(r => setTimeout(r, skip ? 0 : ms / speed));

async function playBattle(res) {
  skip = false;
  const units = {}, hp = {}, sh = {}, en = {};
  const card = u => `<div class="bu" id="u_${u.id}">${av(u)}<div class="nm">${u.name}</div>
    <div class="bar"><i style="width:100%"></i></div><div class="bar sh"><i style="width:0"></i></div><div class="bar en"><i style="width:0"></i></div></div>`;
  res.units.forEach(u => { units[u.id] = u; hp[u.id] = u.maxHp; sh[u.id] = 0; en[u.id] = 0; });
  $('#sideA').innerHTML = res.units.filter(u => u.side === 'a').map(card).join('');
  $('#sideE').innerHTML = res.units.filter(u => u.side === 'e').map(card).join('');
  $('#blog').innerHTML = '';
  $('#battle').classList.remove('hidden');
  const el = id => document.getElementById('u_' + id);
  const setBars = id => {
    const b = el(id).querySelectorAll('.bar i'), u = units[id];
    b[0].style.width = (100 * hp[id] / u.maxHp) + '%';
    b[1].style.width = Math.min(100, 100 * sh[id] / u.maxHp) + '%';
    b[2].style.width = en[id] + '%';
    el(id).classList.toggle('dead', hp[id] <= 0);
  };
  const float = (id, text, cls) => { const f = document.createElement('div'); f.className = 'float ' + cls; f.textContent = text; el(id).appendChild(f); setTimeout(() => f.remove(), 900); };
  const line = html => { const b = $('#blog'); b.insertAdjacentHTML('beforeend', `<div>${html}</div>`); b.scrollTop = b.scrollHeight; };

  for (const ev of res.log) {
    const src = el(ev.src); src.classList.add('act');
    if (ev.t === 'skill') { en[ev.src] = 0; line(`<span class="sk">${units[ev.src].name}: ${ev.name}!</span>`); }
    else en[ev.src] = ev.energy;
    for (const h of ev.hits || []) {
      const t = el(h.id); t.classList.remove('hit'); void t.offsetWidth; t.classList.add('hit');
      hp[h.id] = h.hp; sh[h.id] = h.shield; en[h.id] = Math.min(100, en[h.id] + 12);
      float(h.id, (h.crit ? 'CRIT ' : '-') + h.dmg, h.crit ? 'crit' : 'dmg');
      if (ev.t === 'atk') line(`${units[ev.src].name} hits ${units[h.id].name} for ${h.dmg}${h.crit ? ' (critical)' : ''}`);
      if (h.dead) line(`<b>${units[h.id].name} falls.</b>`);
      setBars(h.id);
    }
    for (const h of ev.heals || []) { hp[h.id] = h.hp; float(h.id, '+' + h.amt, 'heal'); setBars(h.id); }
    for (const s of ev.shields || []) { if (s.shield !== undefined) { sh[s.id] = s.shield; float(s.id, '🛡 ' + s.amt, 'shield'); } else float(s.id, 'ATK +' + s.buff + '%', 'shield'); setBars(s.id); }
    setBars(ev.src);
    await wait(ev.t === 'skill' ? 900 : 520);
    src.classList.remove('act');
  }
  await wait(600);
  $('#battle').classList.add('hidden');
}

function showResult(j) {
  const r = j.result;
  $('#modalCard').innerHTML = r.win
    ? `<h3 class="win">Victory!</h3><p>Stage ${j.stage.chapter}-${j.stage.stage} cleared.</p><p>🪙 +${j.rewards.gold} · 💎 +${j.rewards.gems}</p><button class="btn gold" id="mOk">Continue</button>`
    : `<h3 class="lose">Defeat</h3><p>Your team fell. Level up heroes, try a different team, or summon new heroes.</p><button class="btn gold" id="mOk">OK</button>`;
  $('#modal').classList.remove('hidden');
  $('#mOk').onclick = () => $('#modal').classList.add('hidden');
}

// ---------- heroes ----------
function heroCard(h, extra = '') {
  return `<div class="hero ${extra}" data-key="${h.key}">
    <div class="top2">${av(h)}<div><div class="nm">${h.name}</div><div class="meta"><span class="rar-${h.rarity}">${h.rarity}</span> · ${h.role} · Lv ${h.level}</div><div class="stars">${stars(h.stars)}</div></div></div>
    <div class="stats"><span>HP <b>${fmt(h.hp)}</b></span><span>ATK <b>${fmt(h.atk)}</b></span><span>Armor <b>${h.armor}</b></span><span>Power <b>${fmt(h.power)}</b></span></div>
    <div class="skill"><b>${h.skill.name}</b> — ${h.skill.desc}</div>`;
}
function heroes() {
  $('#view').innerHTML = `<h2>Heroes (${S.heroes.length})</h2><div class="grid">${S.heroes.map(h => heroCard(h) +
    `<button class="btn small lvl" data-key="${h.key}" ${S.gold < h.levelCost ? 'disabled' : ''}>Level up · 🪙 ${fmt(h.levelCost)}</button></div>`).join('')}</div>`;
  document.querySelectorAll('.lvl').forEach(b => b.onclick = async () => { try { await api('levelup', { key: b.dataset.key }); heroes(); } catch (e) { toast(e.message); } });
}

// ---------- team ----------
function team() {
  if (!teamDraft) teamDraft = [...S.team];
  $('#view').innerHTML = `<h2>Team <small style="color:var(--dim);font-size:14px">${teamDraft.length}/5 selected — tap heroes to add or remove</small></h2>
    <div class="grid">${S.heroes.map(h => heroCard(h, 'pick' + (teamDraft.includes(h.key) ? ' sel' : '')) + '</div>').join('')}</div>
    <p><button class="btn gold" id="saveTeam">Save team</button></p>`;
  document.querySelectorAll('.pick').forEach(c => c.onclick = () => {
    const k = c.dataset.key;
    if (teamDraft.includes(k)) teamDraft = teamDraft.filter(x => x !== k);
    else if (teamDraft.length < 5) teamDraft.push(k); else return toast('A team has at most 5 heroes.');
    team();
  });
  $('#saveTeam').onclick = async () => { try { await api('team', { team: teamDraft }); toast('Team saved'); teamDraft = null; } catch (e) { toast(e.message); } };
}

// ---------- summon ----------
function summon(got) {
  const c = S.summonCost;
  $('#view').innerHTML = `<h2>Summon</h2><div class="card summon">
    <div class="orb">🔮</div>
    <p style="color:var(--dim)">Common 60% · Rare 28% · Epic 10% · Legendary 2%. Duplicates add a star.</p>
    <div class="row" style="justify-content:center;flex-wrap:wrap">
      <button class="btn gold" id="s1">${S.freeSummonReady ? 'Free summon' : 'Summon ×1 · 💎 ' + c}</button>
      <button class="btn" id="s10">Summon ×10 · 💎 ${c * 9}</button>
    </div>
    <div class="pulls">${(got || []).map((g, i) => `<div class="unit pull" style="animation-delay:${i * 0.08}s">${av(g)}<small><span class="rar-${g.rarity}">${g.name}</span><br>${g.isNew ? '<span class="new">NEW</span>' : stars(g.stars)}</small></div>`).join('')}</div>
  </div>`;
  const go = async n => { try { const j = await api('summon', { count: n }); summon(j.got); } catch (e) { toast(e.message); } };
  $('#s1').onclick = () => go(1); $('#s10').onclick = () => go(10);
}

// ---------- ranks ----------
async function ranks() {
  $('#view').innerHTML = '<h2>Leaderboard</h2><div class="card">Loading…</div>';
  try {
    const j = await api('leaderboard');
    $('#view').innerHTML = `<h2>Leaderboard</h2><div class="card"><table><tr><th>#</th><th>Player</th><th>Stages cleared</th><th>Power</th></tr>
      ${j.rows.map((r, i) => `<tr${r.name === S.name ? ' style="color:var(--gold)"' : ''}><td>${i + 1}</td><td>${r.name}</td><td>${r.stage}</td><td>${fmt(r.power)}</td></tr>`).join('')}</table></div>
      <p><button class="btn small" id="logout">Log out</button></p>`;
    $('#logout').onclick = logout;
  } catch (e) { toast(e.message); }
}

// ---------- boot ----------
(async () => { if (token) { try { await api('me'); enter(); } catch (_) { logout(); } } })();
