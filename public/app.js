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
    const j = await api(mode, { username: $('#u').value, password: $('#p').value, ref: mode === 'register' ? $('#ref').value : undefined });
    token = j.token; localStorage.setItem('rov_token', token);
    enter();
    if (mode === 'register') welcome(j.welcome);
  } catch (err) { $('#authErr').textContent = err.message; }
});
// friend code from an invite link (?ref=CODE)
const urlRef = new URLSearchParams(location.search).get('ref');
if (urlRef) { $('#ref').value = urlRef.toUpperCase(); localStorage.setItem('rov_ref', urlRef.toUpperCase()); }
else if (localStorage.getItem('rov_ref')) $('#ref').value = localStorage.getItem('rov_ref');

function welcome(w) {
  const r = w && w.ref;
  $('#modalCard').innerHTML = `<h3 class="win">Welcome, ${S.name}!</h3>
    <p>Four heroes have joined you, plus a welcome gift:</p>
    <p class="big">💎 ${w.gems} · 🪙 ${fmt(w.gold)}</p>
    ${r ? `<p>Friend bonus: <b>💎 ${r.gems} · 🪙 ${fmt(r.gold)} · ⚡ ${r.energy}</b></p>` : ''}
    <p style="color:var(--dim)">Invite friends from the 🎁 Gifts tab to earn more diamonds.</p>
    <button class="btn gold" id="mOk">Let's go</button>`;
  $('#modal').classList.remove('hidden');
  $('#mOk').onclick = () => $('#modal').classList.add('hidden');
  localStorage.removeItem('rov_ref');
}
function rewardText(r) { return [r.gems && '💎 ' + r.gems, r.gold && '🪙 ' + fmt(r.gold), r.energy && '⚡ ' + r.energy].filter(Boolean).join(' · '); }

function logout() { token = ''; localStorage.removeItem('rov_token'); $('#game').classList.add('hidden'); $('#auth').classList.remove('hidden'); }
function enter() { $('#auth').classList.add('hidden'); $('#game').classList.remove('hidden'); renderTop(); render(); }

function renderTop() {
  if (!S) return;
  $('#pname').textContent = S.name;
  $('#ppower').textContent = 'Team power ' + fmt(S.teamPower);
  $('#gold').textContent = fmt(S.gold);
  $('#gems').textContent = fmt(S.gems);
  $('#energy').textContent = S.energy + '/' + S.energyMax;
}

document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => {
  tab = b.dataset.tab; teamDraft = null;
  document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('on', x === b));
  render();
});

function render() { ({ campaign, heroes, team, summon, gifts, ranks })[tab](); }

// ---------- campaign ----------
function fmtTime(ms) { const m = Math.ceil(ms / 60000); return m >= 60 ? Math.floor(m / 60) + 'h ' + (m % 60) + 'm' : m + ' min'; }
function campaign() {
  const n = S.next, ok = S.teamPower >= n.enemyPower * 0.8;
  const canFight = S.energy >= S.energyCost;
  $('#view').innerHTML = `
    <h2>Campaign</h2>
    <div class="card energy">
      <div><b>⚡ Energy ${S.energy}/${S.energyMax}</b><br><small style="color:var(--dim)">Each battle uses ${S.energyCost}. Heroes recover 1 energy every 2 min${S.energy < S.energyMax ? ` — next in ${fmtTime(S.nextEnergyIn)}` : ' — full'}.</small>
        <div class="bar big"><i style="width:${100 * S.energy / S.energyMax}%"></i></div></div>
      <button class="btn" id="refill" ${S.energy >= S.energyMax ? 'disabled' : ''}>Refill · 💎 ${S.refillGems}</button>
    </div>
    <div class="card">
      <div class="stage-head"><div><b>Chapter ${n.chapter} · Stage ${n.stage}</b> <span class="ch">${n.chapterName}</span></div>${n.boss ? '<span class="boss">BOSS</span>' : ''}</div>
      <div class="lineup">${n.enemies.map(e => `<div class="unit">${av(e)}<small>${e.name}<br>Lv ${n.level}</small></div>`).join('')}</div>
      <div class="vs"><span>Your power <b>${fmt(S.teamPower)}</b></span><span>Enemy power <b>${fmt(n.enemyPower)}</b></span></div>
      <p class="meta" style="color:var(--dim);margin:0 0 12px">Win: 🪙 ${n.rewards.gold} · 💎 ${n.rewards.gems}. Lose: you still get 🪙 ${Math.round(n.rewards.gold * 0.35)}.${ok ? '' : ' <span style="color:var(--red)">This fight looks hard — level up your heroes first.</span>'}</p>
      <button class="btn gold" id="fight" ${canFight ? '' : 'disabled'}>${canFight ? `Fight · ⚡${S.energyCost}` : 'Heroes resting — refill or wait'}</button>
      <p style="color:var(--dim);font-size:13px;margin:10px 0 0">Tip: in battle, tap a glowing hero to fire their <b>super attack</b>.</p>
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
  $('#refill').onclick = async () => { try { await api('energy/refill', {}); toast('Energy full — your heroes are ready!'); render(); } catch (e) { toast(e.message); } };
  $('#collect').onclick = async () => { try { const j = await api('idle', {}); toast(`Collected ${j.collected.gold} gold and ${j.collected.gems} gems`); render(); } catch (e) { toast(e.message); } };
  $('#daily').onclick = async () => { try { const j = await api('daily', {}); toast(`Daily gift: ${j.gift.gold} gold, ${j.gift.gems} gems`); render(); } catch (e) { toast(e.message); } };
}
setInterval(() => { if (S && tab === 'campaign' && $('#battle').classList.contains('hidden') && $('#modal').classList.contains('hidden')) api('me').then(() => campaign()).catch(() => {}); }, 30000);

async function fight() {
  $('#fight').disabled = true;
  try {
    const start = await api('battle/start', {});
    const casts = await playBattle(start);
    const j = await api('battle/finish', { battleId: start.battleId, casts });
    showResult(j);
  } catch (e) { toast(e.message); }
  render();
}

// ---------- battle (you tap heroes to fire super attacks) ----------
let speed = 1, skip = false, auto = localStorage.getItem('rov_auto') === '1';
$('#speedBtn').onclick = () => { speed = speed === 1 ? 2 : speed === 2 ? 4 : 1; $('#speedBtn').textContent = 'Speed ×' + speed; };
$('#skipBtn').onclick = () => { skip = true; };
$('#autoBtn').onclick = () => { auto = !auto; localStorage.setItem('rov_auto', auto ? '1' : '0'); $('#autoBtn').textContent = 'Auto super: ' + (auto ? 'ON' : 'OFF'); $('#autoBtn').classList.toggle('gold', auto); };
const wait = ms => new Promise(r => setTimeout(r, skip ? 0 : ms / speed));

async function playBattle(start) {
  skip = false;
  $('#autoBtn').textContent = 'Auto super: ' + (auto ? 'ON' : 'OFF'); $('#autoBtn').classList.toggle('gold', auto);
  const E = window.RovEngine, st = E.create(start.units, start.seed);
  const U = {}; st.units.forEach(u => U[u.id] = u);
  const casts = [], taps = new Set();
  const card = u => `<div class="bu ${u.side === 'a' ? 'mine' : ''}" id="u_${u.id}" data-id="${u.id}">${av(u)}<div class="nm">${u.name}</div>
    <div class="bar"><i style="width:100%"></i></div><div class="bar sh"><i style="width:0"></i></div><div class="bar en"><i style="width:0"></i></div><div class="tap">SUPER!</div></div>`;
  $('#sideA').innerHTML = st.units.filter(u => u.side === 'a').map(card).join('');
  $('#sideE').innerHTML = st.units.filter(u => u.side === 'e').map(card).join('');
  $('#blog').innerHTML = `<div class="sk">Stage ${start.stage.chapter}-${start.stage.stage}. Fill a hero's blue bar, then tap the hero for a super attack!</div>`;
  $('#battle').classList.remove('hidden');
  const el = id => document.getElementById('u_' + id);
  document.querySelectorAll('.bu.mine').forEach(c => c.onclick = () => {
    const u = U[c.dataset.id];
    if (u.hp > 0 && u.energy >= 100) { taps.add(u.id); c.classList.add('tapped'); }
    else if (u.hp > 0) toast(`${u.name}'s super attack charges as they fight (${u.energy}%)`);
  });
  const setBars = id => {
    const u = U[id], b = el(id).querySelectorAll('.bar i');
    b[0].style.width = (100 * u.hp / u.maxHp) + '%';
    b[1].style.width = Math.min(100, 100 * u.shield / u.maxHp) + '%';
    b[2].style.width = u.energy + '%';
    el(id).classList.toggle('dead', u.hp <= 0);
    el(id).classList.toggle('ready', u.side === 'a' && u.hp > 0 && u.energy >= 100);
  };
  const float = (id, text, cls) => { const f = document.createElement('div'); f.className = 'float ' + cls; f.textContent = text; el(id).appendChild(f); setTimeout(() => f.remove(), 900); };
  const line = html => { const b = $('#blog'); b.insertAdjacentHTML('beforeend', `<div>${html}</div>`); b.scrollTop = b.scrollHeight; };
  // ---- animation helpers (Web Animations API) ----
  const arena = $('#arena'), fx = $('#fx');
  const center = id => { const a = arena.getBoundingClientRect(), r = el(id).querySelector('.av').getBoundingClientRect(); return { x: r.left - a.left + r.width / 2, y: r.top - a.top + r.height / 2 }; };
  const anim = (node, frames, ms, opt = {}) => skip ? Promise.resolve() : node.animate(frames, { duration: ms / speed, easing: 'ease-out', ...opt }).finished.catch(() => {});
  const spawn = (cls, x, y, html = '') => { const d = document.createElement('div'); d.className = 'fxi ' + cls; d.style.left = x + 'px'; d.style.top = y + 'px'; d.innerHTML = html; fx.appendChild(d); return d; };
  const burst = (id, color, n = 8) => {
    if (skip) return; const c = center(id);
    for (let i = 0; i < n; i++) {
      const p = spawn('spark', c.x, c.y); p.style.background = color;
      const a = Math.PI * 2 * i / n + Math.random() * .5, d = 28 + Math.random() * 26;
      anim(p, [{ transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }, { transform: `translate(calc(-50% + ${Math.cos(a) * d}px), calc(-50% + ${Math.sin(a) * d}px)) scale(.2)`, opacity: 0 }], 520).then(() => p.remove());
    }
  };
  const slash = (id, crit) => {
    if (skip) return; const c = center(id), sl = spawn('slash' + (crit ? ' crit' : ''), c.x, c.y);
    anim(sl, [{ transform: 'translate(-50%,-50%) rotate(-35deg) scaleX(0)', opacity: 1 }, { transform: 'translate(-50%,-50%) rotate(-35deg) scaleX(1)', opacity: 1, offset: .5 }, { transform: 'translate(-50%,-50%) rotate(-35deg) scaleX(1.2)', opacity: 0 }], 320).then(() => sl.remove());
  };
  const shakeArena = (power = 6) => anim(arena, [0, 1, 2, 3, 4].map(i => ({ transform: i === 4 ? 'none' : `translate(${(i % 2 ? -1 : 1) * power}px, ${(i % 2 ? 1 : -1) * power / 2}px)` })), 260);
  const projectile = async (from, to, glyph, color) => {
    if (skip) return; const a = center(from), b = center(to), pj = spawn('proj', a.x, a.y, glyph); pj.style.color = color; pj.style.filter = `drop-shadow(0 0 8px ${color})`;
    await anim(pj, [{ left: a.x + 'px', top: a.y + 'px' }, { left: b.x + 'px', top: b.y + 'px' }], 300, { easing: 'ease-in' }); pj.remove();
  };
  const lunge = async (src, tgt) => {
    if (skip) return; const a = center(src), b = center(tgt), dx = (b.x - a.x) * .55, dy = (b.y - a.y) * .55, node = el(src);
    await anim(node, [{ transform: 'translate(0,0) scale(1)' }, { transform: `translate(${dx * .15}px,${dy * .15}px) scale(1.05)`, offset: .25 }, { transform: `translate(${dx}px,${dy}px) scale(1.15)` }], 190, { easing: 'ease-in' });
    return () => anim(node, [{ transform: `translate(${dx}px,${dy}px) scale(1.15)` }, { transform: 'translate(0,0) scale(1)' }], 220);
  };
  const banner = (text, color) => {
    if (skip) return; const b = spawn('banner', arena.clientWidth / 2, arena.clientHeight / 2, text); b.style.color = color;
    anim(b, [{ transform: 'translate(-50%,-50%) scale(.4)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1.1)', opacity: 1, offset: .25 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: .75 }, { transform: 'translate(-50%,-50%) scale(1.3)', opacity: 0 }], 900).then(() => b.remove());
  };
  const flash = color => { if (skip) return; const f = spawn('flash', 0, 0); f.style.background = color; anim(f, [{ opacity: .45 }, { opacity: 0 }], 380).then(() => f.remove()); };
  const fall = id => anim(el(id).querySelector('.av'), [{ transform: 'none' }, { transform: 'translateY(14px) rotate(80deg) scale(.8)' }], 450, { fill: 'forwards' });
  const RANGED = new Set(['mage', 'ranger', 'support', 'healer']);

  async function applyHits(ev) {
    for (const h of ev.hits || []) {
      const t = el(h.id); t.classList.remove('hit'); void t.offsetWidth; t.classList.add('hit');
      slash(h.id, h.crit); burst(h.id, h.crit ? '#ffd24a' : '#ff7a5a', h.crit ? 12 : 6);
      float(h.id, (h.crit ? 'CRIT ' : '-') + h.dmg, h.crit ? 'crit' : 'dmg');
      if (h.crit) shakeArena(7);
      if (h.dead) { line(`<b>${U[h.id].name} falls.</b>`); fall(h.id); }
      setBars(h.id);
    }
    for (const h of ev.heals || []) { float(h.id, '+' + h.amt, 'heal'); burst(h.id, '#6ff09a', 10); setBars(h.id); }
    for (const sh of ev.shields || []) {
      float(sh.id, sh.amt !== undefined ? '🛡 ' + sh.amt : 'ATK +' + sh.buff + '%', 'shield');
      if (!skip) { const c = center(sh.id), bub = spawn('bubble', c.x, c.y); bub.style.borderColor = sh.amt !== undefined ? '#9fc2ff' : '#ffb04a'; anim(bub, [{ transform: 'translate(-50%,-50%) scale(.3)', opacity: .9 }, { transform: 'translate(-50%,-50%) scale(1.25)', opacity: 0 }], 600).then(() => bub.remove()); }
      setBars(sh.id);
    }
  }

  async function show(ev) {
    const su = U[ev.src], src = el(ev.src);
    src.classList.add('act');
    if (ev.t === 'skill') {
      line(`<span class="sk">${su.name}: ${ev.name}!</span>`);
      src.classList.add('casting'); flash(su.color); banner(ev.name, su.side === 'a' ? '#ffe27a' : '#ff8a7a');
      await anim(src, [{ transform: 'translateY(0) scale(1)' }, { transform: 'translateY(-14px) scale(1.25)' }, { transform: 'translateY(0) scale(1.15)' }], 420);
      if (ev.hits && ev.hits.length > 1) {          // area attack: shockwave across the enemy line
        if (!skip) { const side = el(ev.hits[0].id).parentElement, a = arena.getBoundingClientRect(), r = side.getBoundingClientRect();
          const w = spawn('wave', r.left - a.left + r.width / 2, r.top - a.top + r.height / 2); w.style.borderColor = su.color;
          anim(w, [{ transform: 'translate(-50%,-50%) scale(.1)', opacity: 1 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 0 }], 520).then(() => w.remove()); }
        shakeArena(9);
      } else if (ev.hits && ev.hits.length === 1) await projectile(ev.src, ev.hits[0].id, su.glyph, su.color);
      await applyHits(ev);
      await wait(520);
    } else {
      const tgt = ev.hits && ev.hits[0] && ev.hits[0].id;
      if (tgt && RANGED.has(su.role)) { await projectile(ev.src, tgt, '✦', su.color); await applyHits(ev); await wait(260); }
      else if (tgt) { const back = await lunge(ev.src, tgt); await applyHits(ev); if (back) await back(); await wait(120); }
      else { await applyHits(ev); await wait(300); }
    }
    setBars(ev.src);
    src.classList.remove('act', 'casting');
  }
  st.units.forEach(u => setBars(u.id));
  while (!st.over) {
    // fire super attacks the player tapped (or all ready heroes when Auto is on / Skip pressed)
    const ready = st.units.filter(u => u.side === 'a' && u.hp > 0 && u.energy >= 100 && (auto || skip || taps.has(u.id)));
    for (const u of ready) {
      taps.delete(u.id); el(u.id).classList.remove('tapped');
      const at = st.step, ev = E.cast(st, u);
      if (ev) { casts.push({ at, unit: u.id }); await show(ev); }
      if (st.over) break;
    }
    if (st.over) break;
    const ev = E.step(st, false);
    if (ev) await show(ev);
  }
  await wait(700);
  $('#battle').classList.add('hidden');
  return casts;
}

function showResult(j) {
  $('#modalCard').innerHTML = j.win
    ? `<h3 class="win">Victory!</h3><p>Stage ${j.stage.chapter}-${j.stage.stage} cleared.</p><p>🪙 +${j.rewards.gold} · 💎 +${j.rewards.gems}</p><button class="btn gold" id="mOk">Continue</button>`
    : `<h3 class="lose">Defeat</h3><p>You still earned 🪙 +${j.rewards.gold}. Level up heroes, change the team, or time your super attacks better.</p><button class="btn gold" id="mOk">OK</button>`;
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

// ---------- gifts: invite friends + promo codes ----------
function gifts() {
  const link = location.origin + '/?ref=' + S.code, R = S.refRewards;
  $('#view').innerHTML = `<h2>Gifts</h2>
    <div class="card invite">
      <b>Invite friends, both get diamonds</b>
      <p style="color:var(--dim);margin:6px 0 12px">When a friend signs up with your code, <b>you</b> get ${rewardText(R.friend)} and <b>they</b> get ${rewardText(R.you)}.</p>
      <div class="codebox"><span>Your code</span><b id="myCode">${S.code}</b></div>
      <div class="row"><button class="btn gold" id="share">Share invite link</button><button class="btn" id="copyCode">Copy code</button></div>
      <p style="color:var(--dim);font-size:13px;margin:10px 0 0">Friends joined: <b style="color:var(--ink)">${S.refCount}</b>${S.refCount >= R.max ? ` (rewards paid for the first ${R.max})` : ''}</p>
    </div>
    ${S.canAddRef ? `<div class="card">
      <b>Got a friend's code?</b>
      <p style="color:var(--dim);margin:6px 0 10px">Add it in your first 7 days for ${rewardText(R.you)}.</p>
      <div class="row"><input id="refIn" class="inp" placeholder="Friend's code" maxlength="12"><button class="btn gold" id="refGo">Add</button></div>
    </div>` : S.refBy ? `<div class="card"><b>Invited by</b> <span style="color:var(--gold)">${S.refBy}</span></div>` : ''}
    <div class="card">
      <b>Promo code</b>
      <p style="color:var(--dim);margin:6px 0 10px">Got a code from a friend or an event? Redeem it here.</p>
      <div class="row"><input id="promoIn" class="inp" placeholder="Enter code" maxlength="20"><button class="btn gold" id="promoGo">Redeem</button></div>
    </div>`;
  const copy = async (text, msg) => { try { await navigator.clipboard.writeText(text); toast(msg); } catch (_) { prompt('Copy this:', text); } };
  $('#copyCode').onclick = () => copy(S.code, 'Code copied');
  $('#share').onclick = async () => {
    const text = `Join me in Realm of Valor! Use my code ${S.code} and get extra diamonds 💎`;
    if (navigator.share) { try { await navigator.share({ title: 'Realm of Valor', text, url: link }); return; } catch (_) { return; } }
    copy(text + ' ' + link, 'Invite link copied');
  };
  const redeem = async (path, val) => {
    try { const j = await api(path, { code: val }); celebrate(rewardText(j.reward)); gifts(); } catch (e) { toast(e.message); }
  };
  if ($('#refGo')) $('#refGo').onclick = () => redeem('referral', $('#refIn').value);
  $('#promoGo').onclick = () => redeem('promo', $('#promoIn').value);
}
function celebrate(text) {
  $('#modalCard').innerHTML = `<div class="orb" style="font-size:64px">🎁</div><h3 class="win">Reward!</h3><p class="big">${text}</p><button class="btn gold" id="mOk">Nice</button>`;
  $('#modal').classList.remove('hidden'); $('#mOk').onclick = () => $('#modal').classList.add('hidden');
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
