// Realm of Valor — Pets, Airship expeditions, Shop and Grand Arena screens (uses helpers from app.js)
const PCT = b => Object.entries(b).map(([k, v]) => `+${Math.round(v * 1000) / 10}% ${k === 'atk' ? 'ATK' : k === 'hp' ? 'HP' : 'Armor'}`).join(' · ');
const openModal = html => { $('#modalCard').innerHTML = html; $('#modal').classList.remove('hidden'); };
const closeModal = () => $('#modal').classList.add('hidden');
const here = m => tab === 'tower' && mode === m;
const petAv = (p, cls = '') => `<div class="petav ${cls}" style="--c:${p.color}"><span>${p.glyph}</span></div>`;

// ================= Pets =================
async function petsTab() {
  $('#view').innerHTML = modeBar() + '<div class="card">Loading…</div>';
  let D; try { D = await api('pets'); } catch (e) { toast(e.message); return; } if (!here('pets')) return;
  const draw = D => {
    const eggIn = D.freeEggReady ? '' : fmtTime(D.freeEggAt - Date.now());
    $('#view').innerHTML = modeBar() + `<h2>Pets</h2><p class="sub">Each pet is the patron of one hero and makes them stronger. Hatch eggs for soul stones, then level up and evolve your pets.</p>
      <div class="card eggbar"><div class="egg ${D.freeEggReady ? 'ready' : ''}">🥚</div><div class="eggtxt"><b>Pet egg</b><small>Hatches ${D.eggShards} soul stones of a random pet${D.pets.some(p => p.owned || p.shards) ? '' : '. Your first egg hatches a whole pet!'}</small></div>
        <div class="row"><button class="btn ${D.freeEggReady ? 'gold' : ''}" data-egg="1">${D.freeEggReady ? 'Open free egg' : `💎 ${D.eggCost}`}</button><button class="btn" data-egg="10">×10 · 💎 ${D.eggCost * 9}</button></div>
        ${eggIn ? `<small class="dim">Free egg in ${eggIn}</small>` : ''}</div>
      <div class="pets">${D.pets.map(p => `<div class="card pet ${p.owned ? '' : 'locked'}" style="--c:${p.color}">
        ${petAv(p, 'big')}<h3>${p.name} ${p.owned ? `<small>Lv ${p.lv}/${p.maxLv}</small>` : ''}</h3>${p.owned ? `<div class="stars">${stars(p.stars)}</div>` : ''}
        <p class="pdesc">${p.desc}</p><div class="pbonus">${PCT(p.bonus)} ${p.owned ? '' : '<small>at level 1</small>'}</div>
        <div class="shbar"><i style="width:${Math.min(100, p.shards / (p.owned ? (p.starCost || 1) : p.unlock) * 100)}%"></i><span>🔮 ${p.shards} / ${p.owned ? (p.starCost || 'max') : p.unlock}</span></div>
        ${p.owned ? `<div class="patron">${p.patron ? `Patron of <b>${p.patronName}</b>` : '<span class="dim">Not guarding a hero yet</span>'}</div>
          <div class="row"><button class="btn small gold" data-pat="${p.key}">${p.patron ? 'Change hero' : 'Choose hero'}</button>
          <button class="btn small" data-plv="${p.key}" ${p.lvCost && S.gold >= p.lvCost ? '' : 'disabled'}>${p.lvCost ? `Level up · 🪙 ${fmt(p.lvCost)}` : 'Max level'}</button>
          <button class="btn small" data-pev="${p.key}" ${p.starCost && p.shards >= p.starCost ? '' : 'disabled'}>Evolve ★</button></div>`
        : `<button class="btn small ${p.shards >= p.unlock ? 'gold' : ''}" data-pun="${p.key}" ${p.shards >= p.unlock ? '' : 'disabled'}>Unlock</button>`}</div>`).join('')}</div>`;
    const act = async (path, body, msg) => { try { const j = await api(path, body); msg && toast(msg); draw(j); return j; } catch (e) { toast(e.message); } };
    document.querySelectorAll('[data-egg]').forEach(b => b.onclick = async () => { b.disabled = true; const j = await act('pets/egg', { count: +b.dataset.egg }); if (!j) return;
      const got = Object.entries(j.got).map(([k, n]) => { const p = j.pets.find(x => x.key === k); return `<div class="hatch">${petAv(p, 'big')}<b>${p.name}</b><small>🔮 +${n}</small></div>`; }).join('');
      openModal(`<div class="eggpop">🥚</div><h3 class="win">Hatched!</h3><div class="hatches">${got}</div><button class="btn gold" id="mOk">Great</button>`); window.Sfx && Sfx.chest();
      $('#mOk').onclick = closeModal; });
    document.querySelectorAll('[data-pun]').forEach(b => b.onclick = () => act('pets/unlock', { key: b.dataset.pun }, 'A new pet joins you!'));
    document.querySelectorAll('[data-plv]').forEach(b => b.onclick = () => act('pets/levelup', { key: b.dataset.plv }));
    document.querySelectorAll('[data-pev]').forEach(b => b.onclick = () => act('pets/evolve', { key: b.dataset.pev }, 'Your pet evolved!'));
    document.querySelectorAll('[data-pat]').forEach(b => b.onclick = () => {
      const p = D.pets.find(x => x.key === b.dataset.pat);
      openModal(`<h3>${p.glyph} ${p.name}: guard which hero?</h3><p class="dim">${PCT(p.bonus)} for that hero. A hero can have one pet.</p>
        <div class="pickl">${D.heroes.map(h => `<button class="pickh ${p.patron === h.key ? 'on' : ''}" data-ph="${h.key}">${av(h)}<span><b>${h.name}</b><small>power ${fmt(h.power)}${h.pet && h.pet !== p.key ? ' · has ' + D.pets.find(x => x.key === h.pet).name : ''}</small></span></button>`).join('')}</div>
        <div class="row">${p.patron ? '<button class="btn" data-ph="">Remove</button>' : ''}<button class="btn" id="mX">Cancel</button></div>`);
      $('#mX').onclick = closeModal;
      document.querySelectorAll('[data-ph]').forEach(x => x.onclick = async () => { closeModal(); await act('pets/patron', { key: p.key, hero: x.dataset.ph || null }, x.dataset.ph ? `${p.name} now guards ${D.heroes.find(h => h.key === x.dataset.ph).name}` : 'Patron removed'); });
    });
  };
  draw(D);
}

// ================= Airship expeditions =================
let airTimer = null;
async function airshipTab() {
  $('#view').innerHTML = modeBar() + '<div class="card">Loading…</div>';
  let D; try { D = await api('airship'); } catch (e) { toast(e.message); return; } if (!here('airship')) return;
  const RC = { Common: '#9aa4b2', Rare: '#58a6e8', Epic: '#b06cf0', Legendary: '#f5b342' };
  const draw = D => {
    $('#view').innerHTML = modeBar() + `<div class="airhead"><div class="ship">🛸</div><div><h2>Airship</h2><p class="sub">Send heroes on expeditions. They come back with gold, gems, gear and pet soul stones. New missions every day, and your heroes can still fight while they're away.</p></div></div>
      <div class="missions">${D.missions.map(m => { const fly = m.heroes.length && !m.claimed, done = fly && m.left === 0, pct = fly ? 100 - Math.round(m.left / (m.hours * 3.6e6) * 100) : 0;
        return `<div class="card mission ${m.claimed ? 'claimed' : ''}" style="--rc:${RC[m.rarity]}"><div class="mtop"><span class="rar">${m.rarity}</span><b>${m.name}</b><small>⏱ ${m.hours}h · 👥 up to ${m.slots}</small></div>
          <div class="mrew">${rewardText(m.reward)}</div>
          ${m.claimed ? '<div class="dim">Collected ✓</div>' : fly ? `<div class="lineup">${m.heroInfo.map(h => `<div class="unit">${av(h)}</div>`).join('')}</div>
            <div class="mbar"><i style="width:${pct}%"></i><span data-left="${m.id}">${done ? 'Back home!' : fmtTime(m.left) + ' left'}</span></div>
            ${done ? `<button class="btn gold" data-acl="${m.id}">Collect</button>` : `<button class="btn small" data-aru="${m.id}">Hurry back · 💎 ${m.rushCost}</button>`}`
          : `<small>Needs <b>${fmt(m.minPower)}</b> power</small><button class="btn gold" data-asend="${m.id}">Send heroes</button>`}</div>`; }).join('')}</div>`;
    const act = async (path, body) => { try { const j = await api(path, body); D = j; draw(j); return j; } catch (e) { toast(e.message); } };
    document.querySelectorAll('[data-acl]').forEach(b => b.onclick = async () => { const j = await act('airship/claim', { id: b.dataset.acl }); if (j) chest('Expedition back!', '', j.reward); });
    document.querySelectorAll('[data-aru]').forEach(b => b.onclick = () => act('airship/rush', { id: b.dataset.aru }));
    document.querySelectorAll('[data-asend]').forEach(b => b.onclick = () => sendSheet(D.missions.find(m => m.id === b.dataset.asend), D.heroes, act));
    clearInterval(airTimer); airTimer = setInterval(() => { if (!here('airship')) return clearInterval(airTimer);
      if (D.missions.some(m => m.heroes.length && !m.claimed && m.left > 0 && m.left - 1000 <= 0)) return airshipTab();
      D.missions.forEach(m => { if (m.left > 0) { m.left -= 1000; const el = document.querySelector(`[data-left="${m.id}"]`); if (el) el.textContent = fmtTime(m.left) + ' left'; } }); }, 1000);
  };
  draw(D);
}
function sendSheet(m, heroes, act) {
  const sel = new Set(), free = heroes.filter(h => !h.busy);
  const auto = () => { sel.clear(); // the weakest heroes that still reach the power needed, so strong ones stay free
    const asc = [...free].sort((a, b) => a.power - b.power);
    for (let n = 1; n <= m.slots; n++) { const pick = asc.slice(-n); if (pick.reduce((s, h) => s + h.power, 0) >= m.minPower) {
      let best = pick; for (let i = 0; i + n <= asc.length; i++) { const c = asc.slice(i, i + n); if (c.reduce((s, h) => s + h.power, 0) >= m.minPower) { best = c; break; } } best.forEach(h => sel.add(h.key)); return; } }
    asc.slice(-m.slots).forEach(h => sel.add(h.key)); };
  const draw = () => { const pw = [...sel].reduce((s, k) => s + heroes.find(h => h.key === k).power, 0), ok = sel.size && pw >= m.minPower;
    openModal(`<h3>${m.name}</h3><p class="dim">Pick up to ${m.slots} heroes · ⏱ ${m.hours}h</p>
      <div class="pwneed ${ok ? 'ok' : ''}"><i style="width:${Math.min(100, pw / m.minPower * 100)}%"></i><span>${fmt(pw)} / ${fmt(m.minPower)} power</span></div>
      <div class="pickl">${heroes.map(h => `<button class="pickh ${sel.has(h.key) ? 'on' : ''}" data-sh="${h.key}" ${h.busy ? 'disabled' : ''}>${av(h)}<span><b>${h.name}</b><small>${h.busy ? 'on another mission' : 'power ' + fmt(h.power)}</small></span></button>`).join('')}</div>
      <div class="row"><button class="btn" id="sAuto">Auto pick</button><button class="btn gold" id="sGo" ${ok ? '' : 'disabled'}>Send ✈️</button><button class="btn" id="mX">Cancel</button></div>`);
    $('#mX').onclick = closeModal; $('#sAuto').onclick = () => { auto(); draw(); };
    $('#sGo').onclick = async () => { closeModal(); const j = await act('airship/send', { id: m.id, heroes: [...sel] }); if (j) toast('Your heroes took off! ✈️'); };
    document.querySelectorAll('[data-sh]').forEach(b => b.onclick = () => { const k = b.dataset.sh; sel.has(k) ? sel.delete(k) : sel.size < m.slots ? sel.add(k) : toast(`Up to ${m.slots} heroes`); draw(); }); };
  auto(); draw();
}

// ================= Shop =================
let shopSide = 'merchant';
async function shopTab() {
  $('#view').innerHTML = modeBar() + '<div class="card">Loading…</div>';
  let D; try { D = await api('shop'); } catch (e) { toast(e.message); return; } if (!here('shop')) return;
  const price = c => Object.entries(c).map(([k, v]) => `${{ gold: '🪙', gems: '💎', coins: '🏅' }[k]} ${fmt(v)}`).join(' ');
  const draw = D => {
    $('#view').innerHTML = modeBar() + `<h2>Shop</h2>
      <div class="modebar sub2"><button data-ss="merchant" class="${shopSide === 'merchant' ? 'on' : ''}">🧙‍♂️ Merchant</button><button data-ss="arena" class="${shopSide === 'arena' ? 'on' : ''}">🏅 Arena shop</button></div>
      ${shopSide === 'merchant' ? `<div class="row shophead"><span class="dim">New goods in ${fmtTime(D.resetIn)}</span><button class="btn small" id="shRef">↻ New goods · 💎 ${D.refreshCost}</button></div>
        <div class="offers">${D.offers.map(o => `<div class="card offer ${o.bought ? 'sold' : ''}">${o.off ? `<span class="ribbon">-${o.off}%</span>` : ''}<div class="oicon">${o.icon}</div><b>${o.label}</b>
          <button class="btn ${o.bought ? '' : 'gold'}" data-buy="${o.id}" ${o.bought ? 'disabled' : ''}>${o.bought ? 'Sold out' : price(o.cost)}</button></div>`).join('')}</div>`
      : `<div class="row shophead"><span>Your arena coins: <b>🏅 ${fmt(D.coins)}</b></span><span class="dim">Win Arena and Grand Arena fights to earn more</span></div>
        <div class="offers">${D.arena.map(o => `<div class="card offer ${o.left ? '' : 'sold'}"><div class="oicon">${o.icon}</div><b>${o.label}</b><small class="dim">${o.left} left today</small>
          <button class="btn ${o.left && D.coins >= o.cost.coins ? 'gold' : ''}" data-abuy="${o.id}" ${o.left && D.coins >= o.cost.coins ? '' : 'disabled'}>${price(o.cost)}</button></div>`).join('')}</div>`}`;
    const act = async (path, body) => { try { const j = await api(path, body); D = j; draw(j); return j; } catch (e) { toast(e.message); } };
    document.querySelectorAll('[data-ss]').forEach(b => b.onclick = () => { shopSide = b.dataset.ss; draw(D); });
    if ($('#shRef')) $('#shRef').onclick = () => act('shop/refresh', {});
    document.querySelectorAll('[data-buy]').forEach(b => b.onclick = async () => { const j = await act('shop/buy', { id: b.dataset.buy }); if (j) { toast('Bought ' + j.got.label); window.Sfx && Sfx.chest(); } });
    document.querySelectorAll('[data-abuy]').forEach(b => b.onclick = async () => { const j = await act('shop/arena', { id: b.dataset.abuy }); if (j) { toast('Bought ' + j.got.label); window.Sfx && Sfx.chest(); } });
  };
  draw(D);
}

// ================= Grand Arena =================
let arenaMode = localStorage.getItem('rov_amode') || 'arena';
const arenaBar = () => `<div class="modebar"><button data-am="arena" class="${arenaMode === 'arena' ? 'on' : ''}">🏟️ Arena</button><button data-am="grand" class="${arenaMode === 'grand' ? 'on' : ''}">👑 Grand Arena</button></div>`;
document.addEventListener('click', e => { const b = e.target.closest('[data-am]'); if (!b) return; arenaMode = b.dataset.am; localStorage.setItem('rov_amode', arenaMode); arena(); });
async function grandTab() {
  $('#view').innerHTML = arenaBar() + '<div class="card">Loading…</div>';
  let G; try { G = await api('grand'); } catch (e) { toast(e.message); return; } if (tab !== 'arena' || arenaMode !== 'grand') return;
  const draw = G => {
    const tc = G.tier.name.toLowerCase();
    $('#view').innerHTML = arenaBar() + `<h2>Grand Arena</h2><p class="sub">Three teams against three teams. Win two of the three battles to win the match.</p>
      ${G.unlocked ? `<div class="card arena-head"><div class="tier ${tc}"><span>${G.tier.name}</span><b>${fmt(G.points)}</b><small>points</small></div>
        <div class="ainfo"><div>Wins <b>${G.wins}</b> · Losses <b>${G.losses}</b> · 🏅 <b>${fmt(G.coins)}</b> coins</div><div>Matches left today <b>${G.triesLeft}/${G.tries}</b></div>
          <div class="tierline">${G.tiers.map(t => `<span class="${t.name === G.tier.name ? 'on' : ''}">${t.name}<small>${t.min}+ · 💎${t.gems} 🏅${t.coins}</small></span>`).join('')}</div>
          <button class="btn small ${G.rewardReady ? 'gold' : ''}" id="gDaily" ${G.rewardReady ? '' : 'disabled'}>${G.rewardReady ? `Collect daily reward · 💎 ${G.tier.gems} · 🏅 ${G.tier.coins}` : 'Daily reward collected ✓'}</button></div></div>
        <div class="row" style="justify-content:space-between;align-items:center;margin:14px 0 6px"><b>Your three teams</b><button class="btn small" id="gEdit">✏️ Edit teams</button></div>
        <div class="gteams">${G.teams.map((t, i) => `<div class="card gteam"><small>Team ${i + 1} · power ${fmt(t.reduce((s, h) => s + h.power, 0))}</small><div class="lineup">${t.map(h => `<div class="unit">${av(h)}<small>Lv ${h.level}</small></div>`).join('')}</div></div>`).join('')}</div>
        <div class="row" style="justify-content:space-between;align-items:center;margin:14px 0 6px"><b>Choose an opponent</b><button class="btn small" id="gRef">↻ New opponents</button></div>
        <div class="opps">${G.opps.map(o => `<div class="card opp"><div class="on"><b>${o.name}</b><small>${fmt(o.points)} pts · power ${fmt(o.power)}</small></div>
          ${o.teams.map((t, i) => `<div class="lineup gl"><em>${i + 1}</em>${t.map(h => `<div class="unit">${av(h)}</div>`).join('')}</div>`).join('')}
          <button class="btn gold" data-gopp="${o.id}" ${G.triesLeft ? '' : 'disabled'}>Fight best of 3</button></div>`).join('')}</div>
        <h3 style="margin-top:18px">Top players</h3><div class="card"><table><tr><th>#</th><th>Player</th><th>Points</th></tr>${G.top.map((r, i) => `<tr${r.name === S.name ? ' style="color:var(--gold)"' : ''}><td>${i + 1}</td><td>${esc(r.name)}</td><td>${fmt(r.points)}</td></tr>`).join('')}</table></div>`
      : '<div class="card">🔒 Grand Arena opens when you have 3 heroes. Summon more heroes to join.</div>'}`;
    if (!G.unlocked) return;
    $('#gDaily').onclick = async () => { try { const j = await api('grand/daily', {}); chest('Grand Arena reward!', G.tier.name, j.reward, () => draw(j)); } catch (e) { toast(e.message); } };
    $('#gRef').onclick = async () => { try { draw(await api('grand/refresh', {})); } catch (e) { toast(e.message); } };
    $('#gEdit').onclick = () => editTeams(G, draw);
    document.querySelectorAll('[data-gopp]').forEach(b => b.onclick = async () => { b.disabled = true; try { await grandMatch(b.dataset.gopp, G); } catch (e) { toast(e.message); grandTab(); } });
  };
  draw(G);
}
function editTeams(G, done) {
  const T = G.teams.map(t => t.map(h => h.key)); let cur = 0;
  const draw = () => { const used = new Set(T.flat()), H = k => G.heroes.find(h => h.key === k);
    openModal(`<h3>Grand Arena teams</h3><p class="dim">Tap a team, then tap heroes to add or remove them. Up to 5 heroes per team.</p>
      <div class="gedit">${T.map((t, i) => `<button class="gslot ${cur === i ? 'on' : ''}" data-gt="${i}"><small>Team ${i + 1} · ${fmt(t.reduce((s, k) => s + H(k).power, 0))}</small><div class="lineup">${t.map(k => `<div class="unit">${av(H(k))}</div>`).join('') || '<span class="dim">empty</span>'}</div></button>`).join('')}</div>
      <div class="pickl">${G.heroes.map(h => { const inT = T.findIndex(t => t.includes(h.key)); return `<button class="pickh ${inT === cur ? 'on' : ''}" data-gh="${h.key}">${av(h)}<span><b>${h.name}</b><small>power ${fmt(h.power)}${inT >= 0 && inT !== cur ? ' · team ' + (inT + 1) : ''}</small></span></button>`; }).join('')}</div>
      <div class="row"><button class="btn" id="gAuto">Balance automatically</button><button class="btn gold" id="gSave" ${T.every(t => t.length) ? '' : 'disabled'}>Save</button><button class="btn" id="mX">Cancel</button></div>`);
    $('#mX').onclick = closeModal;
    document.querySelectorAll('[data-gt]').forEach(b => b.onclick = () => { cur = +b.dataset.gt; draw(); });
    document.querySelectorAll('[data-gh]').forEach(b => b.onclick = () => { const k = b.dataset.gh, inT = T.findIndex(t => t.includes(k));
      if (inT === cur) T[cur].splice(T[cur].indexOf(k), 1); else { if (T[cur].length >= 5) return toast('A team has up to 5 heroes'); if (inT >= 0) T[inT].splice(T[inT].indexOf(k), 1); T[cur].push(k); } draw(); });
    $('#gAuto').onclick = () => { const ks = G.heroes.map(h => h.key).slice(0, 15); T.forEach(t => t.length = 0); ks.forEach((k, i) => { const r = Math.floor(i / 3), c = i % 3; T[r % 2 ? 2 - c : c].push(k); }); draw(); };
    $('#gSave').onclick = async () => { try { const j = await api('grand/teams', { teams: T }); closeModal(); toast('Teams saved'); done(j); } catch (e) { toast(e.message); } };
  };
  draw();
}
async function grandMatch(opp, G) {
  let start = await api('grand/start', { opp }), j;
  for (;;) {
    const casts = await playBattle(start);
    j = await api('battle/finish', { battleId: start.battleId, casts });
    const r = j.grand.results, dots = [0, 1, 2].map(i => `<span class="gdot ${r[i] === true ? 'w' : r[i] === false ? 'l' : ''}">${i + 1}</span>`).join('');
    if (j.grand.done) break;
    await new Promise(ok => { openModal(`<h3 class="${j.win ? 'win' : 'lose'}">Battle ${r.length}: ${j.win ? 'won' : 'lost'}</h3><div class="gdots">${dots}</div><p>Next up: your team ${r.length + 1}</p><button class="btn gold" id="mOk">Next battle ⚔️</button>`); $('#mOk').onclick = () => { closeModal(); ok(); }; });
    start = j.grand.next;
  }
  const r = j.grand.results, dots = [0, 1, 2].map(i => `<span class="gdot ${r[i] === true ? 'w' : r[i] === false ? 'l' : ''}">${i + 1}</span>`).join('');
  openModal(`<h3 class="${j.win ? 'win' : 'lose'}">${j.win ? 'Grand victory!' : 'Defeat'}</h3><p>vs ${esc(j.grand.opponent)}</p><div class="gdots">${dots}</div>
    <p class="ptschange ${j.grand.change >= 0 ? 'up' : 'down'}">${j.grand.change >= 0 ? '+' : ''}${j.grand.change} points → ${fmt(j.grand.points)}</p><p>${rewardText(j.rewards)}</p><button class="btn gold" id="mOk">Continue</button>`);
  if (j.win) window.Sfx && Sfx.win();
  $('#mOk').onclick = () => { const rc = $('#modalCard').getBoundingClientRect(); closeModal(); flyLoot(j.rewards, rc); grandTab(); };
}
