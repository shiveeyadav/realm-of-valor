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
const av = (u, cls = '') => { const f = window.RovArt && RovArt.face(u.key); return f ? `<div class="av art ${cls}" style="background:${u.color}"><img src="${f}" alt="" loading="lazy"></div>` : `<div class="av ${cls}" style="background:${u.color}">${u.glyph}</div>`; };

// ---------- auth ----------
$('#authForm').addEventListener('submit', async e => {
  e.preventDefault();
  const mode = e.submitter?.dataset.mode || 'login';
  $('#authErr').textContent = '';
  try {
    if (RESET) { const r = await api('reset', { t: RESET, password: $('#p').value }); RESET = null; history.replaceState(null, '', '/'); token = r.token; localStorage.setItem('rov_token', token); await api('me'); enter(); toast('Password changed'); return; }
    const j = await api(mode, { username: $('#u').value, password: $('#p').value, email: mode === 'register' ? $('#em').value : undefined, ref: mode === 'register' ? $('#ref').value : undefined });
    token = j.token; localStorage.setItem('rov_token', token);
    enter();
    if (mode === 'register') welcome(j.welcome);
  } catch (err) { $('#authErr').textContent = err.message; }
});
let RESET = new URLSearchParams(location.search).get('reset');
if (RESET) { $('#u').classList.add('hidden'); $('#u').required = false; $('#em').classList.add('hidden'); $('#ref').classList.add('hidden'); $('#forgot').classList.add('hidden'); $('#p').placeholder = 'New password (at least 6 characters)'; $('#p').autocomplete = 'new-password'; document.querySelector('[data-mode=register]').classList.add('hidden'); document.querySelector('[data-mode=login]').textContent = 'Save new password'; }
$('#forgot').onclick = async () => { const who = $('#u').value.trim(); if (!who) { $('#authErr').textContent = 'Type your username or e-mail first, then tap Forgot password.'; return $('#u').focus(); }
  try { const j = await api('forgot', { who }); $('#authErr').textContent = j.email ? 'If that account has an e-mail, a reset link is on its way. Check your inbox (and spam).' : 'Password reset by e-mail is not switched on yet.'; } catch (e) { $('#authErr').textContent = e.message; } };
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
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ITEM_ICON = { blade: '🗡️', plate: '🥋', helm: '⛑️', charm: '📿' };
function rewardText(r) { return [r.gems && '💎 ' + r.gems, r.gold && '🪙 ' + fmt(r.gold), r.essence && '✨ ' + r.essence + ' essence', r.energy && '⚡ ' + r.energy, r.coins && '🏅 ' + r.coins, r.potions && '⚗️ ' + r.potions, ...Object.values(r.petShards || {}).filter(Boolean).map(n => '🔮 ×' + n), ...Object.values(r.titanSouls || {}).filter(Boolean).map(n => '🗿 ×' + n), ...Object.entries(r.items || {}).filter(x => x[1]).map(([k, n]) => (ITEM_ICON[k] || '🎁') + ' ×' + n)].filter(Boolean).join(' · '); }

function logout() { token = ''; localStorage.removeItem('rov_token'); $('#game').classList.add('hidden'); $('#auth').classList.remove('hidden'); }
function enter() { $('#auth').classList.add('hidden'); $('#game').classList.remove('hidden'); renderTop(); render(); if (S.tutorial && !localStorage.getItem('rov_tour')) { const wait = () => $('#modal').classList.contains('hidden') ? window.tutorial && tutorial() : setTimeout(wait, 600); setTimeout(wait, 900); } }

function renderTop() {
  if (!S) return;
  window.RovPets = Object.fromEntries((S.heroes || []).filter(h => h.pet).map(h => [h.key, h.pet])); // pets that join their heroes in battle
  $('#pname').textContent = S.name;
  $('#ppower').textContent = 'Team power ' + fmt(S.teamPower);
  $('#gold').textContent = fmt(S.gold);
  $('#gems').textContent = fmt(S.gems);
  $('#energy').textContent = S.energy + '/' + S.energyMax;
  // red dot on Gifts when something can be collected
  const q = S.quests, ready = (S.login && !S.login.claimedToday) || (S.event && S.event.ready) || S.achReady > 0 || (q && (q.bonusReady || q.list.some(x => !x.claimed && x.have >= x.goal)));
  document.querySelector('nav [data-tab=gifts]')?.classList.toggle('dot', !!ready);
  document.querySelector('nav [data-tab=ranks]')?.classList.toggle('dot', !!(S.friendGifts || S.friendReqs));
}

document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => {
  tab = b.dataset.tab; teamDraft = null;
  document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('on', x === b));
  render();
});

function render() { ({ campaign, heroes, team, summon, tower: modes, arena, gifts, ranks: () => ranksHub() })[tab](); }

// ---------- campaign ----------
function fmtTime(ms) { const m = Math.ceil(ms / 60000); return m >= 60 ? Math.floor(m / 60) + 'h ' + (m % 60) + 'm' : m + ' min'; }
function campaign() {
  const n = S.next, ok = S.teamPower >= n.enemyPower * 0.8;
  const canFight = S.energy >= S.energyCost;
  $('#view').innerHTML = `
    <h2>Campaign</h2>
    ${chapterMap(n)}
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
      <button class="btn small advpick" id="solo">${advHero() ? `<img src="${RovArt.face(advHero().key)}" alt=""> ${advHero().name.split(' ')[0]} · Change` : 'Choose hero'}</button>
      <p style="color:var(--dim);font-size:13px;margin:10px 0 0">Your hero runs through the stage and fights the enemies on the way. ◀ ▶ move · ⚔ attack · ✦ super when the bar is full · ⤴ dash. Keyboard: A/D, Space, K, Shift.</p>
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
  // animated layer over the chapter map (clouds, weather, birds, the hero walking the trail)
  if (window.RovMap && window.Phaser) { const m = document.querySelector('.map'); loadPoses().then(() => { if (m.isConnected) { RovMap.mount(m, { art: n.art, chapter: n.chapter, stage: n.stage, hero: S.team && S.team[0], pts: MAP_PTS }); m.classList.add('live'); } }); }
  $('#solo').onclick = () => pickHero(campaign);
  $('#refill').onclick = async () => { try { await api('energy/refill', {}); toast('Energy full — your heroes are ready!'); render(); } catch (e) { toast(e.message); } };
  $('#collect').onclick = async () => { try { const j = await api('idle', {}); chest('Camp rewards', 'Your heroes gathered this while you were away', j.collected, render); } catch (e) { toast(e.message); } };
  $('#daily').onclick = async () => { try { const j = await api('daily', {}); chest('Daily gift!', '', j.gift, render); } catch (e) { toast(e.message); } };
}
// Painted chapter map: five stages along a trail over the chapter's scenery; boss at the end.
var MAP_PTS = [[12, 78], [31, 60], [50, 78], [69, 56], [87, 70]];
function chapterMap(n) {
  const PTS = MAP_PTS;
  const bg = `/art/bg${n.art || ((n.chapter - 1) % 6) + 1}.jpg`;
  const path = PTS.map((p, i) => (i ? 'L' : 'M') + p[0] + ' ' + p[1]).join(' ');
  const done = PTS.slice(0, n.stage - 1).map((p, i) => (i ? 'L' : 'M') + p[0] + ' ' + p[1]).join(' ') + (n.stage > 1 ? ` L${PTS[n.stage - 1][0]} ${PTS[n.stage - 1][1]}` : '');
  const nodes = PTS.map((p, i) => {
    const st = i + 1, state = st < n.stage ? 'done' : st === n.stage ? 'now' : 'locked', boss = st === PTS.length;
    const inner = state === 'done' ? '<i class="stars">★★★</i>' : boss ? '<i class="skull">☠</i>' : `<i>${st}</i>`;
    return `<button class="node ${state}${boss ? ' bossn' : ''}" style="left:${p[0]}%;top:${p[1]}%" ${state === 'now' ? 'data-go' : 'disabled'} aria-label="Stage ${st}${boss ? ' boss' : ''}">${inner}${state === 'now' ? '<span class="flag">Fight</span>' : ''}</button>`;
  }).join('');
  return `<div class="map" style="--bg:url(${bg})">
    <div class="mapbg"></div>
    <div class="maptitle"><small>Chapter ${n.chapter}</small><b>${n.chapterName}</b></div>
    <svg class="trail" viewBox="0 0 100 100" preserveAspectRatio="none"><path d="${path}"/>${n.stage > 1 ? `<path class="lit" d="${done}"/>` : ''}</svg>
    ${nodes}
    ${S.team && S.team[0] && window.RovArt && RovArt.has(S.team[0]) ? `<div class="mapHero" style="left:${PTS[n.stage - 1][0] - 9}%;top:${PTS[n.stage - 1][1]}%">${RovArt.sprite({ key: S.team[0], side: 'a' })}</div>` : ''}
  </div>`;
}
document.addEventListener('click', e => { const b = e.target.closest('.map [data-go]'); if (b && $('#fight') && !$('#fight').disabled) fight(); });

setInterval(() => { if (S && tab === 'campaign' && $('#battle').classList.contains('hidden') && $('#modal').classList.contains('hidden')) api('me').then(() => campaign()).catch(() => {}); }, 30000);

// Campaign = Adventure: you choose ONE hero and play the stage with that hero (like Hero Wars' hero mode).
function advHero() { const k = localStorage.getItem('rov_advhero'); return (S.heroes || []).find(h => h.key === k && h.role !== 'titan') || (S.heroes || []).filter(h => h.role !== 'titan').sort((a, b) => b.power - a.power)[0]; }
function pickHero(after) {
  const cur = advHero(), list = (S.heroes || []).filter(h => h.role !== 'titan').sort((a, b) => b.power - a.power);
  $('#modalCard').innerHTML = `<h3>Choose your hero</h3><p style="color:var(--dim);margin:0">One hero goes into the adventure. Pick the one you want to play.</p>
    <div class="hpick">${list.map(h => `<button data-k="${h.key}" class="${cur && cur.key === h.key ? 'on' : ''}"><img src="${RovArt.face(h.key)}" alt=""><b>${h.name.split(' ')[0]}</b><small>${h.role} · Lv ${h.level} · ⚔ ${fmt(h.power)}</small></button>`).join('')}</div>
    <button class="btn" id="mOk">Done</button>`;
  $('#modal').classList.remove('hidden');
  document.querySelectorAll('.hpick [data-k]').forEach(b => b.onclick = () => { localStorage.setItem('rov_advhero', b.dataset.k); document.querySelectorAll('.hpick button').forEach(x => x.classList.toggle('on', x === b)); });
  $('#mOk').onclick = () => { $('#modal').classList.add('hidden'); after && after(); };
}
async function fight() {
  $('#fight').disabled = true;
  try {
    const h = advHero(); if (!h) throw new Error('You need a hero first.');
    const start = await api('adventure/start', { hero: h.key });
    const r = await RovAdventure.play(start);
    const j = await api('adventure/finish', { advId: start.advId, win: r.win, kills: r.kills });
    showResult(j);
  } catch (e) { toast(e.message); }
  render();
}

// ---------- battle (you tap heroes to fire super attacks) ----------
let speed = 1, skip = false, auto = localStorage.getItem('rov_auto') === '1';
let soloMode = localStorage.getItem('rov_solo') === '1';
$('#speedBtn').onclick = () => { speed = speed === 1 ? 2 : speed === 2 ? 4 : 1; $('#speedBtn').textContent = '×' + speed; };
$('#skipBtn').onclick = () => { skip = true; };
$('#autoBtn').onclick = () => { auto = !auto; localStorage.setItem('rov_auto', auto ? '1' : '0'); $('#autoBtn').textContent = 'Auto: ' + (auto ? 'ON' : 'OFF'); $('#autoBtn').classList.toggle('gold', auto); };
const wait = ms => new Promise(r => setTimeout(r, skip ? 0 : ms / speed));

function showResult(j) {
  if (j.win) return chest('Victory!', `Stage ${j.stage.chapter}-${j.stage.stage} cleared`, j.rewards);
  $('#modalCard').innerHTML = `<h3 class="lose">Defeat</h3><p>You still earned 🪙 +${j.rewards.gold}. Level up heroes, change the team, or time your super attacks better.</p><button class="btn gold" id="mOk">OK</button>`;
  $('#modal').classList.remove('hidden');
  $('#mOk').onclick = () => { $('#modal').classList.add('hidden'); flyLoot(j.rewards, $('#modalCard')); };
}

// Reward chest: shakes, bursts open with light, then the loot flies up into the counters.
function chest(title, sub, rewards, after) {
  const line = rewardText(rewards || {});
  $('#modalCard').innerHTML = `<div class="chestwrap"><div class="rays"></div><div class="chest"><div class="lid"></div><div class="box"><i></i></div></div></div>
    <h3 class="win">${title}</h3>${sub ? `<p>${sub}</p>` : ''}<p class="big loot">${line}</p>${rewards && rewards.hero ? `<div class="newhero"><img src="${RovArt.face(rewards.hero.key)}" alt=""><span><small>A new hero joins your team!</small><b>${esc(rewards.hero.name)}</b></span></div>` : ''}<button class="btn gold" id="mOk">Collect</button>`;
  $('#modal').classList.remove('hidden');
  const c = $('#modalCard .chestwrap');
  setTimeout(() => { c.classList.add('open'); window.Sfx && Sfx.chest(); }, 650);
  $('#mOk').onclick = () => { const from = $('#modalCard .chest'); const r = from.getBoundingClientRect(); $('#modal').classList.add('hidden'); flyLoot(rewards || {}, r); after && after(); };
}
function flyLoot(rw, from) {
  const r = from.getBoundingClientRect ? from.getBoundingClientRect() : from;
  const jobs = [['gold', '🪙', rw.gold], ['gems', '💎', rw.gems], ['energy', '⚡', rw.energy]].filter(x => x[2]);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  jobs.forEach(([id, icon, amt], j) => {
    const to = $('#' + id); if (!to) return; const t = to.getBoundingClientRect();
    const n = Math.min(10, 3 + Math.round(Math.log10(amt + 1) * 2));
    for (let i = 0; i < n; i++) {
      const c = document.createElement('div'); c.className = 'flycoin'; c.textContent = icon; document.body.appendChild(c);
      const x0 = r.left + r.width / 2 + (Math.random() * 80 - 40), y0 = r.top + r.height / 2 + (Math.random() * 40 - 20);
      const mx = x0 + (Math.random() * 160 - 80), my = y0 - 60 - Math.random() * 80;
      const delay = j * 180 + i * 55;
      c.animate([{ transform: `translate(${x0}px,${y0}px) scale(.4)`, opacity: 0 }, { transform: `translate(${mx}px,${my}px) scale(1.2)`, opacity: 1, offset: .35 },
        { transform: `translate(${t.left + t.width / 2}px,${t.top + t.height / 2}px) scale(.6)`, opacity: 1 }], { duration: 750, delay, easing: 'cubic-bezier(.4,0,.6,1)', fill: 'both' })
        .finished.then(() => { c.remove(); window.Sfx && Sfx.coin(i); to.parentElement.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.25)' }, { transform: 'scale(1)' }], 180); });
    }
  });
}

// ---------- heroes ----------
function heroCard(h, extra = '') {
  const rk = S.ranks && S.ranks[h.rank || 0];
  return `<div class="hero ${extra}" data-key="${h.key}" style="${rk && h.rank ? `--rk:${rk.color};box-shadow:inset 0 0 0 2px ${rk.color}66` : ''}">
    <div class="top2">${av(h)}<div><div class="nm">${h.name}</div><div class="meta"><span class="rar-${h.rarity}">${h.rarity}</span> · ${h.role} · Lv ${h.level}</div><div class="stars">${stars(h.stars)}${h.rank ? ` <span class="rkpill" style="--rk:${S.ranks[h.rank].color}">${S.ranks[h.rank].name}</span>` : ''}</div></div></div>
    <div class="stats"><span>HP <b>${fmt(h.hp)}</b></span><span>ATK <b>${fmt(h.atk)}</b></span><span>Armor <b>${h.armor}</b></span><span>Power <b>${fmt(h.power)}</b></span></div>
    <div class="skill"><b>${h.skill.name}</b> — ${h.skill.desc}</div>`;
}
function heroes() {
  $('#view').innerHTML = `<h2>Heroes (${S.heroes.length})</h2><div class="grid">${S.heroes.map(h => heroCard(h) +
    `<button class="btn small lvl" data-key="${h.key}" ${S.gold < h.levelCost ? 'disabled' : ''}>Level up · 🪙 ${fmt(h.levelCost)}</button></div>`).join('')}</div>`;
  document.querySelectorAll('.lvl').forEach(b => b.onclick = async e => { e.stopPropagation(); try { await api('levelup', { key: b.dataset.key }); heroes(); } catch (err) { toast(err.message); } });
  document.querySelectorAll('#view .hero').forEach(c => c.onclick = () => heroProfile(c.dataset.key));
}
// Big hero profile, like Hero Wars: painted art, stats, skill, level up in place.
function heroProfile(key) {
  const h = S.heroes.find(x => x.key === key); if (!h) return;
  const art = window.RovArt && RovArt.has(key) ? `<div class="stand">${RovArt.sprite({ key, side: 'a' })}</div><div class="pedestal"></div>` : `<div class="av" style="background:${h.color};width:140px;height:140px;font-size:64px">${h.glyph}</div>`;
  $('#modalCard').innerHTML = `<div class="profile" style="--c:${h.color}">
      <div class="pf-art">${art}</div>
      <div class="pf-info"><div class="pf-rar rar-${h.rarity}">${h.rarity} · ${h.role}</div><h3>${h.name}</h3><div class="stars">${stars(h.stars)}</div>
        <div class="pf-lv">Level <b>${h.level}</b></div>
        ${(() => { const sk = window.RovSkin ? [['frost', 4, 'Frostpeak'], ['desert', 5, 'Dunes'], ['sea', 6, 'Coral City'], ['winter', 0, 'Winter Festival']].filter(([t]) => RovSkin.list().includes(key + '-' + t)) : [];
          return sk.length ? `<div class="pf-skins" aria-label="Chapter costumes"><span class="pf-sk on"><img src="${RovArt.face(key)}" alt=""><small>Classic</small></span>${sk.map(([t, ch, nm]) => `<span class="pf-sk" title="${ch ? 'Worn in chapter ' + ch : 'Worn 1 Dec to 15 Jan'}"><img src="${RovArt.face(key + '-' + t)}" alt=""><small>${ch ? 'Ch ' + ch + ' · ' : ''}${nm}</small></span>`).join('')}</div>` : ''; })()}
        <div class="pf-stats"><span>HP<b>${fmt(h.hp)}</b></span><span>Attack<b>${fmt(h.atk)}</b></span><span>Armor<b>${h.armor}</b></span><span>Power<b>${fmt(h.power)}</b></span></div>
        <div class="skill"><b>${h.skill.name}</b> <span class="sklv">Lv ${h.skillLv}/${h.skillMax}</span> — ${h.skill.desc}
          ${h.skillLv < h.skillMax ? `<button class="btn small" id="pfSkill" ${S.gold < h.skillCost || h.level < h.skillNeeds ? 'disabled' : ''}>${h.level < h.skillNeeds ? `Needs hero Lv ${h.skillNeeds}` : `Upgrade skill · 🪙 ${fmt(h.skillCost)}`}</button>` : '<small>Max skill</small>'}</div>
        <div class="gearbox"><div class="row" style="justify-content:space-between;align-items:center"><b>Gear</b><span class="rkpill" style="--rk:${S.ranks[h.rank].color}">${S.ranks[h.rank].name} rank</span></div>
          <div class="gslots">${S.slots.map(sl => { const on = h.gear[sl.id], have = S.items[sl.id] || 0; return `<button class="gslot ${on ? 'on' : have >= h.need ? 'ready' : ''}" data-slot="${sl.id}" ${on ? 'disabled' : ''} title="${sl.name}: +${sl.stat}"><span>${sl.icon}</span><small>${on ? 'Equipped' : `${have}/${h.need}`}</small></button>`; }).join('')}</div>
          ${h.rank < S.ranks.length - 1 ? `<button class="btn ${S.slots.every(sl => h.gear[sl.id]) ? 'gold' : ''}" id="pfPromote" ${S.slots.every(sl => h.gear[sl.id]) && S.gold >= h.promoteCost ? '' : 'disabled'}>Promote to ${S.ranks[h.rank + 1].name} · 🪙 ${fmt(h.promoteCost)}</button>` : '<small>Top rank reached</small>'}
          <small class="ghint">Gear drops from campaign, Tower, Arena, Outland and guild raids. Fill all 4 slots, then promote for +12% to every stat.</small></div>
        ${h.art ? (() => { const A = S.artifacts, locked = h.level < A.unlock;
          return `<div class="gearbox artbox"><div class="row" style="justify-content:space-between;align-items:center"><b>Artifacts</b><span class="rkpill" style="--rk:#c9a0ff">✨ ${fmt(S.essence)} essence</span></div>
          ${locked ? `<small class="ghint">Artifacts open at hero level ${A.unlock}. ${h.name} is level ${h.level}.</small>` : `<div class="gslots arts">${A.list.map(a => { const lv = h.art[a.id], c = h.artNext[a.id], can = lv < A.max && S.essence >= c.essence && S.gold >= c.gold;
            return `<button class="gslot ${lv ? 'on' : ''} ${can ? 'ready' : ''}" data-art="${a.id}" ${lv >= A.max ? 'disabled' : ''} title="${a.name}: +${a.stat}"><span>${a.icon}</span><b class="artlv">${lv ? 'Lv ' + lv : 'Locked'}</b><small>${lv >= A.max ? 'Max' : lv ? `✨${c.essence} · 🪙${fmt(c.gold)}` : 'Free to open'}</small></button>`; }).join('')}</div>`}
          <small class="ghint">Weapon adds attack, Book adds health and attack, Ring adds armor. Essence comes from Airship Expeditions, Outland and every 5th Tower floor.</small>
          ${locked ? '' : `<button class="btn small" id="pfEss" ${S.gems < 60 ? 'disabled' : ''}>Buy 25 essence · 💎 60</button>`}</div>`; })() : ''}
        <div class="row"><button class="btn gold" id="pfLvl" ${S.gold < h.levelCost ? 'disabled' : ''}>Level up · 🪙 ${fmt(h.levelCost)}</button><button class="btn" id="mOk">Close</button></div></div></div>`;
  $('#modal').classList.remove('hidden');
  $('#mOk').onclick = () => { $('#modal').classList.add('hidden'); window.RovShow && RovShow.clear(); heroes(); };
  // Phaser showcase: the hero breathes on a glowing rune and fights when tapped
  if (window.RovShow && window.Phaser && RovArt.has(key)) {
    const box = document.querySelector('.pf-art'); window.RovShow.clear();
    loadPoses().then(() => { if (!box.isConnected) return; box.innerHTML = '<div class="pshow"></div>'; curShow = RovShow.mount(box.firstChild, key, h.color); });
  }
  // tap the hero: they strike a pose
  const st = document.querySelector('.pf-art .stand');
  if (st) st.onclick = () => { const up = st.querySelector('.rig .up'); window.Sfx && Sfx.hit();
    up && up.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(-16deg) translateY(-4px)', offset: .35 }, { transform: 'rotate(22deg) translateX(8px)', offset: .62 }, { transform: 'rotate(0)' }], 480);
    st.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-12px)', offset: .4 }, { transform: 'translateY(0)' }], 480); };
  const act = async (path, body, msg) => { const before = { hp: h.hp, atk: h.atk, power: h.power }; try { const j = await api(path, body); heroProfile(key); levelBurst(key, before); msg && toast(typeof msg === 'function' ? msg(j) : msg); } catch (e) { toast(e.message); } };
  if ($('#pfSkill')) $('#pfSkill').onclick = () => act('skill/up', { key }, `${h.skill.name} is stronger!`);
  document.querySelectorAll('[data-slot]').forEach(b => b.onclick = () => act('gear/equip', { key, slot: b.dataset.slot }));
  document.querySelectorAll('[data-art]').forEach(b => b.onclick = () => act('artifact/up', { key, slot: b.dataset.art }, j => `${S.artifacts.list.find(a => a.id === b.dataset.art).name} is now level ${j.level}!`));
  if ($('#pfEss')) $('#pfEss').onclick = () => act('artifact/essence', {}, '+25 Artifact Essence');
  if ($('#pfPromote')) $('#pfPromote').onclick = () => act('gear/promote', { key }, j => `${h.name} is now ${j.rank.name} rank!`);
  $('#pfLvl').onclick = async () => {
    const before = { hp: h.hp, atk: h.atk, power: h.power };
    try { await api('levelup', { key }); heroProfile(key); levelBurst(key, before); } catch (e) { toast(e.message); }
  };
}

let curShow = null;
// Level up: light pillar, sparkles, LEVEL UP! and the stat gains popping up
function levelBurst(key, before) {
  setTimeout(() => curShow && curShow.burst && curShow.burst(), 700);
  const h = S.heroes.find(x => x.key === key), a = document.querySelector('.pf-art'); if (!a || !h) return;
  window.Sfx && Sfx.win();
  const fx = document.createElement('div'); fx.className = 'lvburst';
  fx.innerHTML = `<i class="pillar"></i>${Array.from({ length: 14 }, (_, i) => `<b class="spk" style="--x:${Math.random() * 100}%;--d:${i * 60}ms"></b>`).join('')}<span class="lvtxt">LEVEL UP!</span>`;
  a.appendChild(fx); setTimeout(() => fx.remove(), 1600);
  const gains = { hp: h.hp - before.hp, atk: h.atk - before.atk, power: h.power - before.power };
  document.querySelectorAll('.pf-stats span').forEach(s => {
    const k = /HP/.test(s.textContent) ? 'hp' : /Attack/.test(s.textContent) ? 'atk' : /Power/.test(s.textContent) ? 'power' : null;
    if (k && gains[k] > 0) { const g = document.createElement('em'); g.className = 'gain'; g.textContent = '+' + fmt(gains[k]); s.appendChild(g); setTimeout(() => g.remove(), 1500); }
  });
}

// Summon: a portal opens, then the best hero you pulled steps out in a beam of their rarity colour
function summonReveal(got) {
  return new Promise(done => {
    if (!got || !got.length) return done();
    const order = ['common', 'rare', 'epic', 'legendary'];
    const best = [...got].sort((a, b) => order.indexOf(b.rarity) - order.indexOf(a.rarity))[0];
    const ov = document.createElement('div'); ov.className = 'portal rar-bg-' + best.rarity;
    const fig = window.RovArt && RovArt.has(best.key) ? RovArt.sprite({ key: best.key, side: 'a' }) : `<div class="av" style="background:${best.color};width:120px;height:120px;font-size:56px">${best.glyph || '?'}</div>`;
    ov.innerHTML = `<div class="swirl"></div><div class="beam"></div><div class="who"><div class="stand">${fig}</div><div class="pedestal"></div>
      <div class="nm2 rar-${best.rarity}">${best.rarity.toUpperCase()}</div><h3>${best.name}</h3>${best.isNew ? '<div class="new">NEW HERO!</div>' : `<div class="stars">${stars(best.stars)}</div>`}
      ${got.length > 1 ? `<p>+ ${got.length - 1} more</p>` : ''}<button class="btn gold" id="pOk">Continue</button></div>`;
    document.body.appendChild(ov);
    window.Sfx && Sfx.super();
    setTimeout(() => {
      ov.classList.add('show'); window.Sfx && Sfx.chest();
      // the pulled hero rises from the portal as a living Phaser figure
      const st = ov.querySelector('.who .stand');
      if (st && window.RovShow && window.Phaser && RovArt.has(best.key)) loadPoses().then(() => { st.innerHTML = '<div class="pshow sum"></div>'; RovShow.mount(st.firstChild, best.key, best.color, { intro: 'rise' }); });
    }, 1100);
    const close = () => { window.RovShow && RovShow.clear(); ov.remove(); done(); };
    ov.querySelector('#pOk').onclick = close;
  });
}

// ---------- team ----------
function team() {
  if (!teamDraft) teamDraft = [...S.team];
  const lineup = teamDraft.map(k => S.heroes.find(x => x.key === k)).filter(Boolean)
    .sort((a, b) => (['tank', 'warrior'].includes(b.role) - ['tank', 'warrior'].includes(a.role)));
  $('#view').innerHTML = `<h2>Team <small style="color:var(--dim);font-size:14px">${teamDraft.length}/5 selected — tap heroes to add or remove</small></h2>
    <div class="formation">${[0, 1, 2, 3, 4].map(i => { const h = lineup[lineup.length - 1 - i];
      return `<div class="slot">${h ? `<div class="stand">${window.RovArt && RovArt.has(h.key) ? RovArt.sprite({ key: h.key, side: 'a' }) : av(h)}</div><small>${h.name.split(' ')[0]} · ${h.level}</small>` : '<div class="empty">+</div>'}<div class="pedestal"></div></div>`; }).join('')}</div>
    <div class="grid">${S.heroes.map(h => heroCard(h, 'pick' + (teamDraft.includes(h.key) ? ' sel' : '')) + '</div>').join('')}</div>
    <p><button class="btn gold" id="saveTeam">Save team</button></p>`;
  document.querySelectorAll('.pick').forEach(c => c.onclick = () => {
    const k = c.dataset.key;
    if (teamDraft.includes(k)) teamDraft = teamDraft.filter(x => x !== k);
    else if (teamDraft.length < 5) teamDraft.push(k); else return toast('A team has at most 5 heroes.');
    team();
  });
  $('#saveTeam').onclick = async () => { try { await api('team', { team: teamDraft }); toast('Team saved'); teamDraft = null; } catch (e) { toast(e.message); } };
  // living formation (Phaser): the chosen heroes breathe in line and attack when tapped
  if (window.RovShow && window.Phaser && lineup.length) {
    RovShow.clear();
    const fm = document.querySelector('.formation');
    loadPoses().then(() => { if (!fm.isConnected) return; fm.classList.add('live'); fm.insertAdjacentHTML('afterbegin', '<div class="fmstage"></div>');
      RovShow.lineup(fm.firstChild, [...lineup].reverse().filter(h => RovArt.has(h.key)).map(h => ({ key: h.key, color: h.color }))); });
  }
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
  const go = async n => { try { const j = await api('summon', { count: n }); await summonReveal(j.got); summon(j.got); } catch (e) { toast(e.message); } };
  $('#s1').onclick = () => go(1); $('#s10').onclick = () => go(10);
}

// ---------- gifts: invite friends + promo codes ----------
function gifts() {
  const link = location.origin + '/?ref=' + S.code, R = S.refRewards;
  const L = S.login, Q = S.quests;
  $('#view').innerHTML = `<h2>Gifts</h2>${S.event ? '<div class="card fest quests" id="evbox"><b>' + S.event.icon + ' ' + S.event.name + '</b><p style="color:var(--dim)">Loading…</p></div>' : ''}
    <div class="card login7">
      <b>7-day login rewards</b>
      <p style="color:var(--dim);margin:4px 0 10px">Come back every day. Miss a day and it starts again from day 1.</p>
      <div class="days">${L.rewards.map((r, i) => `<div class="day ${i < L.day || (i === L.day && L.claimedToday) ? 'got' : ''} ${i === L.day && !L.claimedToday ? 'now' : ''}"><small>Day ${i + 1}</small><span>${r.gems ? '💎' : r.energy ? '⚡' : '🪙'}</span><b>${fmt(r.gems || r.energy || r.gold)}</b></div>`).join('')}</div>
      <button class="btn gold" id="loginGo" ${L.claimedToday ? 'disabled' : ''}>${L.claimedToday ? 'Collected today ✓ Come back tomorrow' : 'Collect day ' + (L.day + 1)}</button>
    </div>
    <div class="card quests">
      <b>Daily quests</b> <span style="color:var(--dim);font-size:13px">· reset every day</span>
      ${Q.list.map(x => `<div class="quest ${x.claimed ? 'done' : ''}"><div class="qt"><span>${x.name}</span><small>${rewardText(x.reward)}</small><i><b style="width:${100 * x.have / x.goal}%"></b></i></div>
        <button class="btn small ${x.have >= x.goal && !x.claimed ? 'gold' : ''}" data-q="${x.id}" ${x.claimed || x.have < x.goal ? 'disabled' : ''}>${x.claimed ? '✓' : x.have >= x.goal ? 'Claim' : x.have + '/' + x.goal}</button></div>`).join('')}
      <div class="quest bonus ${Q.bonusClaimed ? 'done' : ''}"><div class="qt"><span>🏆 Finish all quests</span><small>${rewardText(Q.bonus)}</small></div>
        <button class="btn small ${Q.bonusReady ? 'gold' : ''}" data-q="all" ${Q.bonusReady ? '' : 'disabled'}>${Q.bonusClaimed ? '✓' : 'Claim'}</button></div>
    </div>
    <div class="card quests" id="achbox"><b>🏅 Achievements</b> <span style="color:var(--dim);font-size:13px">Loading…</span></div>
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
  if (S.event) festival(); window.achievements && achievements();
  $('#loginGo').onclick = async () => { try { const j = await api('login-reward', {}); S = j.state; renderTop(); celebrate(rewardText(j.reward), j.reward); gifts(); } catch (e) { toast(e.message); } };
  document.querySelectorAll('[data-q]').forEach(b => b.onclick = async () => { try { const j = await api('quests/claim', { id: b.dataset.q }); S = j.state; renderTop(); celebrate(rewardText(j.reward), j.reward); gifts(); } catch (e) { toast(e.message); } });
  const copy = async (text, msg) => { try { await navigator.clipboard.writeText(text); toast(msg); } catch (_) { prompt('Copy this:', text); } };
  $('#copyCode').onclick = () => copy(S.code, 'Code copied');
  $('#share').onclick = async () => {
    const text = `Join me in Realm of Valor! Use my code ${S.code} and get extra diamonds 💎`;
    if (navigator.share) { try { await navigator.share({ title: 'Realm of Valor', text, url: link }); return; } catch (_) { return; } }
    copy(text + ' ' + link, 'Invite link copied');
  };
  const redeem = async (path, val) => {
    try { const j = await api(path, { code: val }); celebrate(rewardText(j.reward), j.reward); gifts(); } catch (e) { toast(e.message); }
  };
  if ($('#refGo')) $('#refGo').onclick = () => redeem('referral', $('#refIn').value);
  $('#promoGo').onclick = () => redeem('promo', $('#promoIn').value);
}
// ---------- limited-time event: festival quests → snowflakes → festival shop ----------
async function festival() {
  let E; try { E = (await api('event')).event; } catch (e) { return; } const box = $('#evbox'); if (!E || !box) { box && box.remove(); return; }
  const left = Math.max(0, E.endsAt - Date.now()), days = Math.floor(left / 864e5), hrs = Math.floor(left % 864e5 / 36e5);
  box.innerHTML = `<div class="fest-head"><div><b>${E.icon} ${E.name}</b><br><small style="color:var(--dim)">Ends in ${days ? days + 'd ' : ''}${hrs}h · ${E.blurb}</small></div><div class="flakes" title="${E.cur}">❄ <b>${fmt(E.flakes)}</b></div></div>
    <div class="quest ${E.dailyReady ? '' : 'done'}"><div class="qt"><span>🎄 Daily festival gift</span><small>❄ ${E.daily} · every win also gives ❄ 2</small></div><button class="btn small ${E.dailyReady ? 'gold' : ''}" id="evDaily" ${E.dailyReady ? '' : 'disabled'}>${E.dailyReady ? 'Collect' : '✓'}</button></div>
    ${E.quests.map(x => `<div class="quest ${x.claimed ? 'done' : ''}"><div class="qt"><span>${x.name}</span><small>❄ ${x.flakes}</small><i><b style="width:${100 * x.have / x.goal}%"></b></i></div>
      <button class="btn small ${x.have >= x.goal && !x.claimed ? 'gold' : ''}" data-eq="${x.id}" ${x.claimed || x.have < x.goal ? 'disabled' : ''}>${x.claimed ? '✓' : x.have >= x.goal ? 'Claim' : x.have + '/' + x.goal}</button></div>`).join('')}
    <b style="display:block;margin:14px 0 8px">Festival shop</b><div class="fest-shop">${E.shop.map(x => `<button class="fest-item" data-eb="${x.id}" ${x.left <= 0 || E.flakes < x.price ? 'disabled' : ''}><span>${x.icon}</span><b>${x.name}</b><small>${x.left <= 0 ? 'Sold out' : '❄ ' + x.price + ' · ' + x.left + ' left'}</small></button>`).join('')}</div>`;
  const done = j => { S = j.state; renderTop(); festival(); };
  $('#evDaily').onclick = async () => { try { const j = await api('event/claim', { daily: true }); celebrate('❄ ' + j.got); done(j); } catch (e) { toast(e.message); } };
  box.querySelectorAll('[data-eq]').forEach(b => b.onclick = async () => { try { const j = await api('event/claim', { id: b.dataset.eq }); celebrate('❄ ' + j.got); done(j); } catch (e) { toast(e.message); } });
  box.querySelectorAll('[data-eb]').forEach(b => b.onclick = async () => {
    const body = { id: b.dataset.eb };
    if (b.dataset.eb === 'star') { const hs = S.heroes.filter(h => h.stars < 6); if (!hs.length) return toast('All your heroes have every star.');
      const pick = await new Promise(res => { const m = document.createElement('div'); m.className = 'fest-pick'; m.innerHTML = `<div class="card"><b>Pick a hero for the star</b><div class="fest-heroes">${hs.map(h => `<button data-h="${h.key}" style="--c:${h.color}"><span>${h.glyph}</span>${h.name}<small>${'★'.repeat(h.stars)}</small></button>`).join('')}</div><button class="btn" data-h="">Cancel</button></div>`; document.body.appendChild(m); m.querySelectorAll('[data-h]').forEach(x => x.onclick = () => { m.remove(); res(x.dataset.h); }); });
      if (!pick) return; body.hero = pick; }
    try { const j = await api('event/buy', body); const g = j.got;
      celebrate(g.summon ? `${g.summon.glyph} ${g.summon.name}${g.summon.isNew ? ' joined you!' : ' ★' + g.summon.stars}` : g.hero ? `⭐ ${g.hero.name} now has ${g.hero.stars} stars` : g.items ? Object.entries(g.items).map(([k, n]) => (ITEM_ICON[k] || '🎁') + ' ×' + n).join(' ') : g.souls ? '🗿 Titan souls ×' + Object.values(g.souls).reduce((a, n) => a + n, 0) : b.querySelector('b').textContent);
      done(j); } catch (e) { toast(e.message); } });
}

function celebrate(text, rewards) {
  if (rewards) return chest('Reward!', '', rewards);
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



// ---------- modes: Tower, Outland and Guild ----------
let mode = localStorage.getItem('rov_mode') || 'tower';
function modes() { const M = { tower: towerTab, outland: outlandTab, titans: titansTab, guild: guildTab, war: warTab, pass: passTab, pets: petsTab, airship: airshipTab, shop: shopTab }; (M[mode] || towerTab)(); }
const modeBar = () => `<div class="modebar">${[['tower', '🗼 Tower'], ['outland', '🌋 Outland'], ['titans', '🗿 Titans'], ['guild', '🏰 Guild'], ['war', '⚔️ War'], ['pass', '🎖️ Pass'], ['pets', '🐾 Pets'], ['airship', '🛸 Airship'], ['shop', '🛒 Shop']].map(([k, l]) => `<button data-mode2="${k}" class="${mode === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
document.addEventListener('click', e => { const b = e.target.closest('[data-mode2]'); if (!b) return; mode = b.dataset.mode2; localStorage.setItem('rov_mode', mode); modes(); });
async function fightThen(startPath, body, done) {
  const start = await api(startPath, body); const casts = await playBattle(start); const j = await api('battle/finish', { battleId: start.battleId, casts }); done(j, start);
}
async function titansTab() {
  $('#view').innerHTML = modeBar() + '<div class="card">Loading…</div>';
  let D; try { D = await api('titans'); } catch (e) { toast(e.message); return; } if (tab !== 'tower' || mode !== 'titans') return;
  const V = D.valley, EL = { fire: '🔥', water: '💧', earth: '🌿', air: '🌪️' };
  $('#view').innerHTML = modeBar() + `<h2>Titans</h2><p class="sub">Giant elemental warriors with their own team. Collect soul stones from Titan Valley, Outland and guild raids to unlock and evolve them. ⚗️ Potions: <b>${D.potions}</b></p>
    ${D.freeTitan ? '<div class="card bossnext"><b>🎁 Your first titan is free!</b> Pick one below.</div>' : ''}
    <div class="titans">${D.titans.map(t => `<div class="card titan ${t.owned ? '' : 'locked'}" style="--c:${t.color}"><div class="tart">${window.RovArt && RovArt.has(t.key) ? `<img src="/art/cut/hero_${t.key}.webp" alt="">` : t.glyph}</div>
      <h3>${EL[t.element]} ${t.name} ${t.owned ? `<small>Lv ${t.level}</small>` : ''}</h3>${t.owned ? `<div class="stars">${stars(t.stars)}</div><div class="pf-stats"><span>HP<b>${fmt(t.hp)}</b></span><span>ATK<b>${fmt(t.atk)}</b></span><span>Power<b>${fmt(t.power)}</b></span></div>` : ''}
      <div class="skill"><b>${t.skill.name}</b> — ${t.skill.desc}</div><small>Soul stones: <b>${t.souls}</b>${t.owned ? (t.starCost ? ` / ${t.starCost} to evolve` : ' · max stars') : ` / ${t.unlock} to unlock`}</small>
      <div class="row">${t.owned ? `<button class="btn small gold" data-tl="${t.key}" ${D.potions >= t.potionCost ? '' : 'disabled'}>Level up · ⚗️ ${t.potionCost}</button><button class="btn small" data-te="${t.key}" ${t.starCost && t.souls >= t.starCost ? '' : 'disabled'}>Evolve ★</button>`
        : `<button class="btn small ${D.freeTitan || t.souls >= t.unlock ? 'gold' : ''}" data-tu="${t.key}" ${D.freeTitan || t.souls >= t.unlock ? '' : 'disabled'}>${D.freeTitan ? 'Take for free' : 'Unlock'}</button>`}</div></div>`).join('')}</div>
    ${D.freeTitan ? '' : `<div class="card valley"><div class="row" style="justify-content:space-between"><b>⛰️ Titan Valley · level ${V.lv}</b><small>${V.tries}/${V.max} tries today</small></div>
      <p>All your titans fight the guardians of the valley. Each win opens the next level.</p><div class="lineup">${V.enemies.map(e => `<div class="unit">${av(e, 'bossav')}<small>${e.name}</small></div>`).join('')}</div>
      <p>Reward: 🪙 ${fmt(V.rewards.gold)} · ⚗️ ${V.rewards.potions} potions · 🗿 ${V.rewards.souls} soul stones</p><button class="btn gold big" id="vGo" ${V.tries ? '' : 'disabled'}>Fight ⚔️</button></div>`}`;
  const act = async (path, body, msg) => { try { await api(path, body); msg && toast(msg); titansTab(); } catch (e) { toast(e.message); } };
  document.querySelectorAll('[data-tu]').forEach(b => b.onclick = () => act('titans/unlock', { key: b.dataset.tu }, 'A titan joins you!'));
  document.querySelectorAll('[data-tl]').forEach(b => b.onclick = () => act('titans/levelup', { key: b.dataset.tl }));
  document.querySelectorAll('[data-te]').forEach(b => b.onclick = () => act('titans/evolve', { key: b.dataset.te }, 'Your titan evolved!'));
  if ($('#vGo')) $('#vGo').onclick = async () => { $('#vGo').disabled = true;
    try { await fightThen('valley/start', {}, j => j.win ? chest('Valley conquered!', `Next: level ${j.valley.lv}`, { gold: j.rewards.gold }, titansTab) || toast(`⚗️ +${j.rewards.potions} potions · 🗿 +${Object.values(j.rewards.souls || {}).reduce((a, b) => a + b, 0)} soul stones`)
      : (() => { $('#modalCard').innerHTML = '<h3 class="lose">Defeat</h3><p>Level up and evolve your titans, then try again.</p><button class="btn gold" id="mOk">OK</button>'; $('#modal').classList.remove('hidden'); $('#mOk').onclick = () => { $('#modal').classList.add('hidden'); titansTab(); }; })()); }
    catch (e) { toast(e.message); titansTab(); } };
}
async function outlandTab() {
  $('#view').innerHTML = modeBar() + '<div class="card">Loading…</div>';
  let O; try { O = (await api('outland')).outland; } catch (e) { toast(e.message); return; } if (tab !== 'tower' || mode !== 'outland') return;
  $('#view').innerHTML = modeBar() + `<h2>Outland</h2><p class="sub">Three mighty bosses. Each one gets stronger every time you beat it, and drops a big chest with gear. ${O.tries}/${O.max} tries left today.</p>
    <div class="outl">${O.bosses.map(b => `<div class="card oboss" style="--c:${b.color}"><div class="obart">${av({ key: b.key, glyph: b.glyph, color: b.color }, 'bossav big')}</div>
      <h3>${b.name} <small>Lv ${b.lv}</small></h3><p>${b.desc}</p><div class="lineup">${b.adds.map(a => `<div class="unit">${av(a)}<small>${a.name}</small></div>`).join('')}</div>
      <p>Chest: 🪙 ${fmt(b.rewards.gold)} · 💎 ${b.rewards.gems} · 🎁 ${b.rewards.items} gear</p><button class="btn gold" data-ob="${b.id}" ${O.tries ? '' : 'disabled'}>Fight ⚔️</button></div>`).join('')}</div>`;
  document.querySelectorAll('[data-ob]').forEach(b => b.onclick = async () => { b.disabled = true;
    try { await fightThen('outland/start', { boss: b.dataset.ob }, j => j.win ? chest('Boss defeated!', `Next time it's level ${j.outland.lv}`, j.rewards, outlandTab) : (() => { $('#modalCard').innerHTML = `<h3 class="lose">Defeat</h3><p>Upgrade gear, skills and levels, then try again. 🪙 +${j.rewards.gold}</p><button class="btn gold" id="mOk">OK</button>`; $('#modal').classList.remove('hidden'); $('#mOk').onclick = () => { $('#modal').classList.add('hidden'); outlandTab(); }; })()); }
    catch (e) { toast(e.message); outlandTab(); } });
}
async function guildTab() {
  $('#view').innerHTML = modeBar() + '<div class="card">Loading…</div>';
  let G; try { G = await api('guild'); } catch (e) { toast(e.message); return; } if (tab !== 'tower' || mode !== 'guild') return;
  if (!G.guild) {
    $('#view').innerHTML = modeBar() + `<h2>Guilds</h2><p class="sub">Team up with other players: chat, donate for gifts, and beat the guild raid boss together.</p>
      <div class="card"><b>Start a guild</b> <small>· 5,000 gold</small><div class="row" style="margin-top:8px"><input id="gName" maxlength="24" placeholder="Guild name"><input id="gMotto" maxlength="80" placeholder="Motto (optional)"><button class="btn gold" id="gNew">Create</button></div></div>
      <h3>Join a guild</h3><div class="glist">${G.list.map(x => `<div class="card grow"><div><b>${esc(x.name)}</b> <small>Lv ${x.level} · ${x.members}/${x.max} members</small><br><small>${esc(x.motto || '')}</small></div><button class="btn" data-gj="${x.id}">Join</button></div>`).join('') || '<p class="sub">No guilds yet. Start the first one!</p>'}</div>`;
    $('#gNew').onclick = async () => { try { await api('guild/create', { name: $('#gName').value, motto: $('#gMotto').value }); toast('Guild created!'); guildTab(); } catch (e) { toast(e.message); } };
    document.querySelectorAll('[data-gj]').forEach(b => b.onclick = async () => { try { await api('guild/join', { id: b.dataset.gj }); toast('Welcome to the guild!'); guildTab(); } catch (e) { toast(e.message); } });
    return;
  }
  const g = G.guild, r = g.raid, pct = Math.round(100 * r.hp / r.hpMax);
  $('#view').innerHTML = modeBar() + `<div class="ghead"><h2>🏰 ${esc(g.name)} <small>Lv ${g.level}</small></h2><button class="btn small" id="gLeave">Leave</button></div>${g.motto ? `<p class="sub">${esc(g.motto)}</p>` : ''}
    <div class="tbar"><i style="width:${100 * g.xp / g.xpNext}%"></i></div><small>Guild XP ${g.xp}/${g.xpNext}</small>
    <div class="gcols"><div>
      <div class="card raid" style="--c:${r.color}"><div class="row" style="justify-content:space-between"><b>⚔️ ${esc(r.name)} · level ${r.lv}</b><small>${r.triesLeft}/${r.tries} tries today</small></div>
        <div class="raidrow">${av({ key: r.key, glyph: r.glyph, color: r.color }, 'bossav big')}<div style="flex:1"><div class="hpbar"><i style="width:${pct}%"></i><span>${fmt(r.hp)} / ${fmt(r.hpMax)}</span></div>
        <small>Everyone's damage adds up. When it falls, every attacker gets a big chest.</small></div></div>
        ${r.claim ? '<button class="btn gold" id="rClaim">Open raid chest 🎁</button>' : `<button class="btn gold" id="rGo" ${r.triesLeft && r.hp > 0 ? '' : 'disabled'}>${r.hp > 0 ? 'Attack the boss' : 'Boss defeated! New one tomorrow'}</button>`}
        ${r.top.length ? `<table style="margin-top:10px"><tr><th>#</th><th>Damage</th><th></th></tr>${r.top.map((t, i) => `<tr><td>${i + 1}</td><td>${esc(t.name)}</td><td>${fmt(t.dmg)}</td></tr>`).join('')}</table>` : ''}</div>
      <div class="card"><div class="row" style="justify-content:space-between"><b>Daily donation</b><button class="btn small ${g.donatedToday ? '' : 'gold'}" id="gDon" ${g.donatedToday ? 'disabled' : ''}>${g.donatedToday ? 'Donated today ✓' : 'Donate 🪙 1,000'}</button></div><small>Gives the guild XP and you a gift of gems and gear.</small></div>
      <div class="card"><b>Members (${g.members.length})</b><table>${g.members.map(m => `<tr><td>${m.owner ? '👑 ' : ''}${esc(m.name)}</td><td>${fmt(m.power)}</td><td>${m.gave ? '✓' : ''}</td></tr>`).join('')}</table></div>
    </div><div class="card gchat"><b>Guild chat</b><div class="msgs" id="gMsgs">${g.chat.map(c => c.sys ? `<div class="sys">${esc(c.text)}</div>` : `<div><b>${esc(c.by)}</b> ${esc(c.text)}</div>`).join('') || '<div class="sys">Say hello!</div>'}</div>
      <form class="row" id="gChat"><input id="gText" maxlength="300" placeholder="Message your guild" style="flex:1"><button class="btn">Send</button></form></div></div>`;
  const m = $('#gMsgs'); m.scrollTop = m.scrollHeight;
  $('#gChat').onsubmit = async e => { e.preventDefault(); const t = $('#gText').value.trim(); if (!t) return; try { await api('guild/chat', { text: t }); guildTab(); } catch (er) { toast(er.message); } };
  $('#gLeave').onclick = async () => { if (!confirm('Leave this guild?')) return; try { await api('guild/leave', {}); guildTab(); } catch (e) { toast(e.message); } };
  $('#gDon').onclick = async () => { try { const j = await api('guild/donate', {}); chest('Thanks for donating!', 'Your guild grows stronger', j.reward, guildTab); } catch (e) { toast(e.message); } };
  if ($('#rClaim')) $('#rClaim').onclick = async () => { try { const j = await api('guild/raid/claim', {}); chest('Raid chest!', 'The boss fell to your guild', j.reward, guildTab); } catch (e) { toast(e.message); } };
  if ($('#rGo')) $('#rGo').onclick = async () => { $('#rGo').disabled = true;
    try { await fightThen('guild/raid/start', {}, j => { $('#modalCard').innerHTML = `<h3 class="win">${j.raid.killed ? 'The raid boss falls!' : 'Raid attack done'}</h3><p class="big loot">💥 ${fmt(j.raid.dmg)} damage</p><p>${rewardText(j.rewards)}</p><button class="btn gold" id="mOk">OK</button>`;
      $('#modal').classList.remove('hidden'); $('#mOk').onclick = () => { $('#modal').classList.add('hidden'); flyLoot(j.rewards, $('#modalCard')); guildTab(); }; }); }
    catch (e) { toast(e.message); guildTab(); } };
}

// ---------- tower: a daily 30-floor climb with blessings ----------
async function towerTab() {
  $('#view').innerHTML = modeBar() + '<h2>Tower</h2><div class="card">Loading…</div>';
  let T; try { T = (await api('tower')).tower; } catch (e) { toast(e.message); return; }
  if (tab !== 'tower' || mode !== 'tower') return;
  const pct = k => Math.round((T.buff[k] || 0) * 100);
  const narrow = matchMedia('(max-width:600px)').matches, floors = Array.from({ length: T.floors }, (_, i) => narrow ? i + 1 : T.floors - i).map(f => `<div class="tfl ${f <= T.floor ? 'done' : ''} ${f === T.floor + 1 && !T.dead ? 'next' : ''} ${f % 10 === 0 ? 'boss' : f % 5 === 0 ? 'gem' : ''}"><span>${f}</span>${f % 10 === 0 ? '👑' : f % 5 === 0 ? '💎' : ''}</div>`).join('');
  const n = T.next;
  $('#view').innerHTML = modeBar() + `<h2>Tower</h2><p class="sub">Climb ${T.floors} floors a day. No energy needed. Each win gives a blessing for the rest of today's climb. Resets at midnight UTC.</p>
    <div class="towerwrap"><div class="towerstack" id="tstack">${floors}</div>
    <div class="tside">
      <div class="card"><div class="row" style="justify-content:space-between"><b>Floor ${T.floor}/${T.floors}</b><small>Best ${T.best}</small></div>
        <div class="tbar"><i style="width:${100 * T.floor / T.floors}%"></i></div>
        <small>Earned today: 🪙 ${fmt(T.earned.gold)} · 💎 ${T.earned.gems}</small></div>
      <div class="card"><b>Blessings</b><div class="bless">${T.blessings.length ? [['atk', '⚔️', 'attack'], ['hp', '❤️', 'health'], ['armor', '🛡️', 'armor']].filter(x => pct(x[0])).map(x => `<span>${x[1]} +${pct(x[0])}% ${x[2]}</span>`).join('') : '<small>Win a floor to choose your first blessing.</small>'}</div></div>
      ${T.done ? `<div class="card win"><b>🏆 You conquered the Tower today!</b><p>Come back tomorrow for a new climb.</p></div>`
        : T.dead ? `<div class="card"><b class="lose">Your team fell on floor ${T.floor + 1}.</b><p>${T.canRevive ? `Revive once to keep climbing with your blessings.` : 'The Tower resets tomorrow.'}</p>${T.canRevive ? `<button class="btn gold" id="trev">Revive · 💎 ${T.revive}</button>` : ''}</div>`
        : n ? `<div class="card ${n.boss ? 'bossnext' : ''}"><div class="row" style="justify-content:space-between"><b>${n.boss ? '👑 Boss floor ' : 'Floor '}${n.floor}</b><small>Enemy level ${n.level}</small></div>
          <div class="lineup">${n.enemies.map(e => `<div class="unit">${av(e, e.boss ? 'bossav' : '')}<small>${e.name}</small></div>`).join('')}</div>
          <p>Reward: 🪙 ${fmt(n.rewards.gold)}${n.rewards.gems ? ' · 💎 ' + n.rewards.gems : ''}</p>
          <button class="btn gold big" id="tclimb">${T.choice ? 'Pick a blessing first' : 'Climb ⚔️'}</button></div>` : ''}
    </div></div>`;
  const st = $('#tstack'), nx = st.querySelector('.next') || st.querySelector('.done'); if (nx) { if (narrow) st.scrollLeft = nx.offsetLeft - st.clientWidth / 2; else st.scrollTop = nx.offsetTop - st.clientHeight / 2; }
  if ($('#trev')) $('#trev').onclick = async () => { try { await api('tower/revive', {}); toast('Your team rises again!'); towerTab(); renderTop && renderTop(); } catch (e) { toast(e.message); } };
  if (T.choice) return pickBlessing(T.choice.map(id => BLESS[id]));
  if ($('#tclimb')) $('#tclimb').onclick = async () => {
    $('#tclimb').disabled = true;
    try {
      const start = await api('tower/start', {}); const casts = await playBattle(start);
      const j = await api('battle/finish', { battleId: start.battleId, casts });
      if (!j.win) { $('#modalCard').innerHTML = `<h3 class="lose">Defeat on floor ${start.stage.stage}</h3><p>${j.tower.canRevive ? `Revive for 💎 ${j.tower.revive} to keep your blessings and try again.` : 'The Tower resets tomorrow.'}</p><button class="btn gold" id="mOk">OK</button>`;
        $('#modal').classList.remove('hidden'); $('#mOk').onclick = () => { $('#modal').classList.add('hidden'); towerTab(); }; return; }
      const after = () => j.blessings ? pickBlessing(j.blessings) : towerTab();
      if (start.stage.boss || j.tower.done) chest(j.tower.done ? 'Tower conquered!' : 'Boss defeated!', `Floor ${start.stage.stage}`, j.rewards, after);
      else { flyLoot(j.rewards, $('#view')); after(); }
    } catch (e) { toast(e.message); towerTab(); }
  };
}
const BLESS = { atk: { id: 'atk', name: 'Fury', desc: '+5% attack', icon: '⚔️' }, hp: { id: 'hp', name: 'Vigor', desc: '+6% health', icon: '❤️' }, armor: { id: 'armor', name: 'Stoneskin', desc: '+8% armor', icon: '🛡️' }, war: { id: 'war', name: 'Warcry', desc: '+3% attack, +4% health', icon: '📯' } };
function pickBlessing(list) {
  $('#modalCard').innerHTML = `<h3 class="win">Choose a blessing</h3><p>It lasts for the rest of today's climb.</p><div class="blesspick">${list.map(b => `<button class="bcard" data-b="${b.id}"><span>${b.icon}</span><b>${b.name}</b><small>${b.desc}</small></button>`).join('')}</div>`;
  $('#modal').classList.remove('hidden');
  document.querySelectorAll('[data-b]').forEach(x => x.onclick = async () => { try { await api('tower/bless', { id: x.dataset.b }); } catch (e) { toast(e.message); } $('#modal').classList.add('hidden'); window.Sfx && Sfx.chest && Sfx.chest(); towerTab(); });
}

// ---------- arena ----------
async function arena() {
  if (arenaMode === 'grand') return grandTab();
  $('#view').innerHTML = arenaBar() + '<h2>Arena</h2><div class="card">Loading…</div>';
  let A;
  try { A = (await api('arena')).arena; } catch (e) { toast(e.message); return; }
  const tierCls = A.tier.name.toLowerCase();
  if (tab !== 'arena' || arenaMode !== 'arena') return;
  $('#view').innerHTML = arenaBar() + `<h2>Arena</h2>
    <div class="card arena-head">
      <div class="tier ${tierCls}"><span>${A.tier.name}</span><b>${fmt(A.points)}</b><small>points</small></div>
      <div class="ainfo"><div>Wins <b>${A.wins}</b> · Losses <b>${A.losses}</b></div><div>Fights left today <b>${A.triesLeft}/${A.tries}</b></div>
        <div class="tierline">${A.tiers.map(t => `<span class="${t.name === A.tier.name ? 'on' : ''}">${t.name}<small>${t.min}+ · 💎${t.gems}/day</small></span>`).join('')}</div>
        <button class="btn small ${A.rewardReady ? 'gold' : ''}" id="arenaDaily" ${A.rewardReady ? '' : 'disabled'}>${A.rewardReady ? `Collect daily reward · 💎 ${A.tier.gems}` : 'Daily reward collected ✓'}</button></div>
    </div>
    <div class="row" style="justify-content:space-between;align-items:center;margin:14px 0 6px"><b>Choose an opponent</b><button class="btn small" id="arenaRefresh">↻ New opponents</button></div>
    <div class="opps">${A.opps.map(o => `<div class="card opp"><div class="on"><b>${o.name}</b><small>${fmt(o.points)} pts · power ${fmt(o.power)}</small></div>
      <div class="lineup">${o.team.map(h => `<div class="unit">${av(h)}<small>Lv ${h.level}</small></div>`).join('')}</div>
      <button class="btn gold" data-opp="${o.id}" ${A.triesLeft ? '' : 'disabled'}>Fight</button></div>`).join('')}</div>
    <h3 style="margin-top:18px">Top players</h3>
    <div class="card"><table><tr><th>#</th><th>Player</th><th>Points</th><th>Wins</th></tr>${A.top.map((r, i) => `<tr${r.name === S.name ? ' style="color:var(--gold)"' : ''}><td>${i + 1}</td><td>${r.name}</td><td>${fmt(r.points)}</td><td>${r.wins}</td></tr>`).join('')}</table></div>`;
  $('#arenaDaily').onclick = async () => { try { const j = await api('arena/daily', {}); celebrate(rewardText(j.reward), j.reward); arena(); } catch (e) { toast(e.message); } };
  $('#arenaRefresh').onclick = async () => { try { await api('arena/refresh', {}); arena(); } catch (e) { toast(e.message); } };
  document.querySelectorAll('[data-opp]').forEach(b => b.onclick = async () => {
    b.disabled = true;
    try {
      const start = await api('arena/start', { opp: b.dataset.opp });
      const casts = await playBattle(start);
      const j = await api('battle/finish', { battleId: start.battleId, casts });
      // did this fight move you into a new tier?
      const tierOf = pts => [...A.tiers].reverse().find(t => pts >= t.min) || A.tiers[0];
      const newTier = tierOf(j.arena.points), up = A.tiers.indexOf(newTier) > A.tiers.findIndex(t => t.name === A.tier.name);
      $('#modalCard').innerHTML = `${up ? `<div class="rankup"><div class="tier ${newTier.name.toLowerCase()}"><span>${newTier.name}</span></div><b>RANK UP!</b></div>` : ''}<h3 class="${j.win ? 'win' : 'lose'}">${j.win ? 'Victory!' : 'Defeat'}</h3><p>vs ${j.arena.opponent}</p>
        <p class="ptschange ${j.arena.change >= 0 ? 'up' : 'down'}">${j.arena.change >= 0 ? '+' : ''}${j.arena.change} points → <span id="ptsCount">${fmt(A.points)}</span></p>
        <p>🪙 +${fmt(j.rewards.gold)}${j.rewards.gems ? ' · 💎 +' + j.rewards.gems : ''}${j.rewards.coins ? ' · 🏅 +' + j.rewards.coins : ''}</p><button class="btn gold" id="mOk">Continue</button>`;
      $('#modal').classList.remove('hidden'); $('#mOk').onclick = () => { const r = $('#modalCard').getBoundingClientRect(); $('#modal').classList.add('hidden'); flyLoot(j.rewards, r); arena(); };
      // points count up (or down) to the new total
      const from = A.points, to = j.arena.points, t0 = performance.now();
      const tick = now => { const k = Math.min(1, (now - t0) / 900), el = document.getElementById('ptsCount'); if (!el) return; el.textContent = fmt(Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3)))); if (k < 1) requestAnimationFrame(tick); };
      requestAnimationFrame(tick); if (up) { window.Sfx && Sfx.win(); }
    } catch (e) { toast(e.message); arena(); }
  });
}

// ---------- boot ----------
(async () => { if (RESET) return; if (token) { try { const m = await api('me'); enter(); if (m && m.hasEmail === false) askEmail(); } catch (_) { logout(); } } })();
function askEmail() { if (localStorage.getItem('rov_noemail') === '1') return; setTimeout(() => { if (!$('#modal').classList.contains('hidden')) return;
  $('#modalCard').innerHTML = `<h3>Keep your heroes safe</h3><p style="color:var(--dim)">Add your e-mail so you can get back in if you ever forget your password.</p><input id="aem" type="email" placeholder="you@example.com" style="width:100%;margin:8px 0"><p id="aerr" class="err"></p><div class="row"><button class="btn gold" id="mOk">Save</button><button class="btn" id="mNo">Later</button></div>`;
  $('#modal').classList.remove('hidden'); $('#mNo').onclick = () => { localStorage.setItem('rov_noemail', '1'); $('#modal').classList.add('hidden'); };
  $('#mOk').onclick = async () => { try { await api('account/email', { email: $('#aem').value }); $('#modal').classList.add('hidden'); toast('E-mail saved'); } catch (e) { $('#aerr').textContent = e.message; } }; }, 1500); }

// Menu music starts with the first tap (browsers block sound before that).
document.addEventListener('pointerdown', () => { if (window.Sfx && $('#battle').classList.contains('hidden')) Sfx.music('menu'); }, { once: true });
