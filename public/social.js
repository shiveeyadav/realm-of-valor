// Realm of Valor — Guild War, Valor Pass, Hall of Fame, Friends, Settings and the first-time tutorial (uses helpers from app.js / extras.js)
const rwLabel = r => [r.gold && '🪙 ' + fmt(r.gold), r.gems && '💎 ' + fmt(r.gems), r.energy && '⚡ ' + r.energy, r.items && (typeof r.items === 'number' ? '🎁 ' + r.items + ' gear' : rewardText({ items: r.items })), r.summon && '✨ ' + r.summon + ' hero summon' + (r.summon > 1 ? 's' : '')].filter(Boolean).join(' · ');
const gotText = list => list.map(g => [rwLabel({ ...g, items: g.items, summon: 0 }), ...(g.summoned || []).map(s => `${s.glyph} ${s.name}${s.isNew ? ' joined!' : ' ★' + s.stars}`)].filter(Boolean).join(' · ')).join(' · ');
const left = ms => { ms = Math.max(0, ms); const d = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5); return d ? `${d}d ${h}h` : `${h}h ${Math.floor(ms % 36e5 / 6e4)}m`; };
const winModal = (title, line, after) => { openModal(`<h3 class="${title.lose ? 'lose' : 'win'}">${title.text}</h3><p class="big loot">${line}</p><button class="btn gold" id="mOk">OK</button>`); $('#mOk').onclick = () => { closeModal(); after && after(); }; };

// ================= Guild War =================
async function warTab() {
  $('#view').innerHTML = modeBar() + '<div class="card">Loading…</div>';
  let W; try { W = (await api('guild/war')).war; } catch (e) { if (!here('war')) return; $('#view').innerHTML = modeBar() + `<h2>Guild War</h2><div class="card"><p>${esc(e.message)}</p><p class="sub">Every week your guild fights another guild. Join or start a guild to take part.</p><button class="btn gold" data-mode2="guild">Go to guilds</button></div>`; return; }
  if (!here('war')) return;
  const total = W.us + W.them, pct = total ? Math.round(100 * W.us / total) : 50;
  $('#view').innerHTML = modeBar() + `<h2>⚔️ Guild War</h2><p class="sub">This week your guild fights <b>${esc(W.oppName)}</b>${W.bot ? ' (bot guild)' : ''}. Beat their players: a first win on someone gives ${W.first} points, beating them again gives ${W.again}. The guild with more points on Monday wins. Ends in ${left(W.endsAt - Date.now())}.</p>
    ${W.prev && W.prev.canClaim ? `<div class="card bossnext"><b>Last week vs ${esc(W.prev.oppName)}: ${W.prev.us} – ${W.prev.them} · ${W.prev.result === 'won' ? '🏆 Victory' : W.prev.result === 'draw' ? '🤝 Draw' : 'Defeat'}</b><p>${rwLabel(W.prev.reward)}</p><button class="btn gold" id="wClaim">Open war chest 🎁</button></div>`
      : W.prev ? `<p class="sub">Last week vs ${esc(W.prev.oppName)}: ${W.prev.us} – ${W.prev.them} (${W.prev.result})</p>` : ''}
    <div class="card warscore"><div class="row" style="justify-content:space-between"><b>Your guild · ${W.us}</b><b>${W.them} · ${esc(W.oppName)}</b></div><div class="warbar"><i style="width:${pct}%"></i></div>
      <small>You scored ${W.myPts} points this week · ${W.triesLeft}/${W.tries} attacks left today</small></div>
    <div class="wartargets">${W.targets.map(t => `<div class="card wt ${t.beaten ? 'beaten' : ''}"><div class="row" style="justify-content:space-between"><b>${esc(t.name)}</b><small>Power ${fmt(t.power)}</small></div>
      <div class="lineup">${t.team.map(h => `<div class="unit">${av(h)}<small>Lv ${h.level}</small></div>`).join('')}</div>
      <div class="row" style="justify-content:space-between"><small>${t.beaten ? `Beaten ${t.beaten}× · +${W.again} next win` : `+${W.first} points`}</small><button class="btn small gold" data-wt="${t.id}" ${W.triesLeft ? '' : 'disabled'}>Attack</button></div></div>`).join('') || '<div class="card">The enemy guild has no players with a team yet.</div>'}</div>
    ${W.log.length ? `<div class="card"><b>War log</b><table>${W.log.map(l => `<tr><td>${esc(l.by)}</td><td>beat ${esc(l.vs)}</td><td>+${l.pts}</td></tr>`).join('')}</table></div>` : ''}`;
  if ($('#wClaim')) $('#wClaim').onclick = async () => { try { const j = await api('guild/war/claim', {}); S = j.state; renderTop(); chest('War chest!', j.result === 'won' ? 'Your guild won the war' : 'Thanks for fighting', j.reward, warTab); } catch (e) { toast(e.message); } };
  document.querySelectorAll('[data-wt]').forEach(b => b.onclick = async () => { document.querySelectorAll('[data-wt]').forEach(x => x.disabled = true);
    try { await fightThen('guild/war/start', { target: b.dataset.wt }, j => { S = j.state; renderTop(); winModal(j.win ? { text: `Victory! +${j.war.pts} war points` } : { text: 'Defeat', lose: true }, rwLabel(j.rewards) || 'Train your heroes and try again.', warTab); }); }
    catch (e) { toast(e.message); warTab(); } });
}

// ================= Valor Pass =================
async function passTab() {
  $('#view').innerHTML = modeBar() + '<div class="card">Loading…</div>';
  let P; try { P = (await api('pass')).pass; } catch (e) { toast(e.message); return; } if (!here('pass')) return;
  const inLv = P.level >= P.levels ? P.perLevel : P.xp % P.perLevel, ready = P.rows.filter(r => r.open && (!r.freeGot || (P.premium && !r.premGot))).length;
  $('#view').innerHTML = modeBar() + `<h2>🎖️ Valor Pass</h2><p class="sub">Every battle, win, summon and level-up gives pass XP. Each level opens a reward. Season ${P.season} ends in ${left(P.endsAt - Date.now())}; then a new pass starts.</p>
    <div class="card passhead"><div><b>Level ${P.level} / ${P.levels}</b><div class="tbar"><i style="width:${100 * inLv / P.perLevel}%"></i></div><small>${P.level >= P.levels ? 'Max level!' : `${inLv}/${P.perLevel} XP to level ${P.level + 1}`} · battle +${P.xpFor.battles}, win +${P.xpFor.wins}, summon +${P.xpFor.summons}, level-up +${P.xpFor.levelups}</small></div>
      <div class="row">${P.premium ? '<span class="pill gold">Pass+ ✓</span>' : `<button class="btn gold" id="pPrem">Get Pass+ · 💎 ${P.premiumCost}</button>`}<button class="btn ${ready ? 'gold' : ''}" id="pAll" ${ready ? '' : 'disabled'}>Collect all${ready ? ' (' + ready + ')' : ''}</button></div></div>
    <div class="passrows"><div class="prow head"><span>Level</span><span>Free</span><span>Pass+</span></div>${P.rows.map(r => `<div class="prow ${r.open ? 'open' : ''}"><span class="plv">${r.level}</span>
      <button class="pr ${r.freeGot ? 'got' : ''}" data-pl="${r.level}" data-pt="free" ${r.open && !r.freeGot ? '' : 'disabled'}>${r.freeGot ? '✓ ' : ''}${rwLabel(r.free)}</button>
      <button class="pr prem ${r.premGot ? 'got' : ''}" data-pl="${r.level}" data-pt="prem" ${r.open && P.premium && !r.premGot ? '' : 'disabled'}>${r.premGot ? '✓ ' : P.premium ? '' : '🔒 '}${rwLabel(r.prem)}</button></div>`).join('')}</div>`;
  const claim = async body => { try { const j = await api('pass/claim', body); S = j.state; renderTop(); winModal({ text: 'Pass reward!' }, gotText(j.got), passTab); } catch (e) { toast(e.message); } };
  document.querySelectorAll('[data-pl]').forEach(b => b.onclick = () => claim({ level: +b.dataset.pl, track: b.dataset.pt }));
  $('#pAll').onclick = () => claim({ all: true });
  if ($('#pPrem')) $('#pPrem').onclick = async () => { if (!confirm(`Unlock Valor Pass+ for ${P.premiumCost} gems? It opens every Pass+ reward for this season.`)) return; try { const j = await api('pass/premium', {}); S = j.state; renderTop(); toast('Valor Pass+ unlocked!'); passTab(); } catch (e) { toast(e.message); } };
}

// ================= Ranks hub: leaderboard, Hall of Fame, friends, settings =================
let rankSub = localStorage.getItem('rov_rank') || 'board';
const rankBar = () => `<div class="modebar">${[['board', '🏆 Leaderboard'], ['hof', '🏛️ Hall of Fame'], ['friends', '🤝 Friends' + (S.friendGifts || S.friendReqs ? ' •' : '')], ['settings', '⚙️ Settings']].map(([k, l]) => `<button data-rk="${k}" class="${rankSub === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
document.addEventListener('click', e => { const b = e.target.closest('[data-rk]'); if (!b) return; rankSub = b.dataset.rk; localStorage.setItem('rov_rank', rankSub); ranksHub(); });
const onRank = k => tab === 'ranks' && rankSub === k;
function ranksHub() { ({ board: boardTab, hof: hofTab, friends: friendsTab, settings: settingsTab })[rankSub in { board: 1, hof: 1, friends: 1, settings: 1 } ? rankSub : 'board'](); }
async function boardTab() {
  $('#view').innerHTML = rankBar() + '<h2>Leaderboard</h2><div class="card">Loading…</div>';
  try { const j = await api('leaderboard'); if (!onRank('board')) return;
    $('#view').innerHTML = rankBar() + `<h2>Leaderboard</h2><div class="card"><table><tr><th>#</th><th>Player</th><th>Stages cleared</th><th>Power</th></tr>
      ${j.rows.map((r, i) => `<tr${r.name === S.name ? ' style="color:var(--gold)"' : ''}><td>${i + 1}</td><td>${esc(r.name)}</td><td>${r.stage}</td><td>${fmt(r.power)}</td></tr>`).join('')}</table></div>`;
  } catch (e) { toast(e.message); }
}
async function hofTab() {
  $('#view').innerHTML = rankBar() + '<h2>Hall of Fame</h2><div class="card">Loading…</div>';
  let H; try { H = await api('hof'); } catch (e) { toast(e.message); return; } if (!onRank('hof')) return;
  $('#view').innerHTML = rankBar() + `<h2>🏛️ Hall of Fame</h2><p class="sub">The biggest guild raid damage this week. Top players get gems every Monday. Ends in ${left(H.endsAt - Date.now())}.</p>
    ${H.prev && H.prev.canClaim ? `<div class="card bossnext"><b>Last week you were #${H.prev.myRank}!</b><p>${rwLabel(H.prev.reward)}</p><button class="btn gold" id="hClaim">Collect</button></div>` : ''}
    ${H.prev && H.prev.top.length ? `<div class="card podium">${H.prev.top.map((t, i) => `<div class="pod p${i + 1}"><span>${['🥇', '🥈', '🥉'][i]}</span><b>${esc(t.name)}</b><small>${fmt(t.dmg)}</small></div>`).join('')}<small class="dim" style="width:100%;text-align:center">Last week's champions</small></div>` : ''}
    <div class="card"><div class="row" style="justify-content:space-between"><b>This week</b><small>You: ${H.me.rank ? '#' + H.me.rank + ' · ' + fmt(H.me.dmg) : 'no raid damage yet'}</small></div>
      ${H.top.length ? `<table><tr><th>#</th><th>Player</th><th>Guild</th><th>Damage</th></tr>${H.top.map((t, i) => `<tr${t.name === S.name ? ' style="color:var(--gold)"' : ''}><td>${i + 1}</td><td>${esc(t.name)}</td><td>${esc(t.guild)}</td><td>${fmt(t.dmg)}</td></tr>`).join('')}</table>` : '<p class="sub">No raid damage yet this week. Attack your guild raid boss to get on the board.</p>'}
      <p class="sub">Rewards: ${H.rewards.map(([r, w]) => `#${r} ${rwLabel(w)}`).join(' · ')}</p><button class="btn" data-go-guild>Go to guild raid</button></div>`;
  if ($('#hClaim')) $('#hClaim').onclick = async () => { try { const j = await api('hof/claim', {}); S = j.state; renderTop(); chest('Hall of Fame!', `You finished #${j.rank} last week`, j.reward, hofTab); } catch (e) { toast(e.message); } };
  document.querySelector('[data-go-guild]').onclick = () => { mode = 'guild'; localStorage.setItem('rov_mode', mode); document.querySelector('nav [data-tab=tower]').click(); };
}
async function friendsTab() {
  $('#view').innerHTML = rankBar() + '<h2>Friends</h2><div class="card">Loading…</div>';
  let F; try { F = await api('friends'); } catch (e) { toast(e.message); return; } if (!onRank('friends')) return;
  const draw = F => { const canAny = F.friends.some(f => f.canGift);
    $('#view').innerHTML = rankBar() + `<h2>🤝 Friends</h2><p class="sub">Send each friend ⚡ ${F.giftEnergy} energy once a day (you get 🪙 100 for each). Open up to ${10} gifts a day.</p>
      ${F.gifts ? `<div class="card bossnext"><b>🎁 ${F.gifts} energy gift${F.gifts > 1 ? 's' : ''} from friends</b><button class="btn gold" id="fOpen" ${F.giftsLeftToday ? '' : 'disabled'}>${F.giftsLeftToday ? 'Open' : 'Come back tomorrow'}</button></div>` : ''}
      ${F.requests.length ? `<div class="card"><b>Friend requests</b>${F.requests.map(r => `<div class="frow"><span><b>${esc(r.name)}</b> <small>Power ${fmt(r.power)}</small></span><span><button class="btn small gold" data-fa="${esc(r.name)}">Accept</button><button class="btn small" data-fd="${esc(r.name)}">No</button></span></div>`).join('')}</div>` : ''}
      <div class="card"><form class="row" id="fAdd"><input id="fName" maxlength="24" placeholder="Player name" style="flex:1" autocomplete="off"><button class="btn gold">Add friend</button></form></div>
      <div class="card"><div class="row" style="justify-content:space-between"><b>Your friends (${F.friends.length}/${F.max})</b><button class="btn small ${canAny ? 'gold' : ''}" id="fAll" ${canAny ? '' : 'disabled'}>Send to all ⚡</button></div>
        ${F.friends.map(f => `<div class="frow"><span>${f.online ? '🟢' : '⚪'} <b>${esc(f.name)}</b> <small>Power ${fmt(f.power)} · stage ${f.stage}${f.guild ? ' · ' + esc(f.guild) : ''}</small></span><span><button class="btn small ${f.canGift ? 'gold' : ''}" data-fg="${esc(f.name)}" ${f.canGift ? '' : 'disabled'}>${f.canGift ? 'Send ⚡' : 'Sent ✓'}</button><button class="btn small" data-fr="${esc(f.name)}" title="Remove friend">✕</button></span></div>`).join('') || '<p class="sub">No friends yet. Add someone below or from the suggestions.</p>'}</div>
      ${F.suggestions.length ? `<div class="card"><b>People you may know</b>${F.suggestions.map(s => `<div class="frow"><span><b>${esc(s.name)}</b> <small>Power ${fmt(s.power)}${s.sameGuild ? ' · your guild' : ''}</small></span><button class="btn small" data-fs="${esc(s.name)}">Add</button></div>`).join('')}</div>` : ''}`;
    const act = async (path, body, msg) => { try { const j = await api(path, body); if (j.state) { S = j.state; renderTop(); } else { S.friendGifts = j.gifts; S.friendReqs = j.requests.length; renderTop(); } msg && toast(typeof msg === 'function' ? msg(j) : msg); draw(j); } catch (e) { toast(e.message); } };
    $('#fAdd').onsubmit = e => { e.preventDefault(); const n = $('#fName').value.trim(); if (n) act('friends/add', { name: n }, j => j.added ? `You and ${n} are now friends!` : `Friend request sent to ${n}`); };
    if ($('#fOpen')) $('#fOpen').onclick = () => act('friends/collect', {}, j => `+${j.energy} energy from ${j.from.join(', ')}`);
    $('#fAll').onclick = () => act('friends/gift', { all: true }, j => `Sent ${j.sent} gift${j.sent > 1 ? 's' : ''} · +🪙 ${j.gold}`);
    document.querySelectorAll('[data-fg]').forEach(b => b.onclick = () => act('friends/gift', { name: b.dataset.fg }, j => `Energy sent · +🪙 ${j.gold}`));
    document.querySelectorAll('[data-fa]').forEach(b => b.onclick = () => act('friends/accept', { name: b.dataset.fa }, 'New friend!'));
    document.querySelectorAll('[data-fd]').forEach(b => b.onclick = () => act('friends/accept', { name: b.dataset.fd, no: true }));
    document.querySelectorAll('[data-fs]').forEach(b => b.onclick = () => act('friends/add', { name: b.dataset.fs }, j => j.added ? 'New friend!' : 'Friend request sent'));
    document.querySelectorAll('[data-fr]').forEach(b => b.onclick = () => { if (confirm(`Remove ${b.dataset.fr} from your friends?`)) act('friends/remove', { name: b.dataset.fr }); });
  };
  draw(F);
}
function settingsTab() {
  $('#view').innerHTML = rankBar() + `<h2>⚙️ Settings</h2><div class="card"><label class="row" style="gap:10px"><input type="checkbox" id="sEn" ${S.mailEnergy ? 'checked' : ''}> E-mail me when my energy is full and I haven't played for a while (at most once a day)</label></div>
    <div class="card"><b>New here?</b><p class="sub">See the quick tour of the game again.</p><button class="btn" id="sTour">Show the tour</button></div>
    <div class="card"><button class="btn" id="logout">Log out</button></div>`;
  $('#sEn').onchange = async e => { try { const j = await api('settings/mail', { energy: e.target.checked }); S = j.state; toast(S.mailEnergy ? 'Energy e-mails on' : 'Energy e-mails off'); } catch (er) { toast(er.message); } };
  $('#sTour').onclick = () => tutorial(true); $('#logout').onclick = logout;
}

// ================= First-time tour =================
const TOUR = [
  ['campaign', '⚔️ Campaign', 'Fight through the chapters. Each battle uses energy, which refills over time. Tap your heroes in battle to use their super attacks.'],
  ['heroes', '🧙 Heroes', 'Level up your heroes with gold, equip gear and promote them to make them much stronger.'],
  ['team', '🛡️ Team', 'Pick up to 5 heroes for your team. A tank in front and damage dealers behind work best.'],
  ['summon', '🔮 Summon', 'Call new heroes. You get one free summon every day, and duplicates add stars.'],
  ['tower', '🗺️ Modes', 'Tower, Outland, Titans, Guild raids, Guild War, the Valor Pass, Pets and the Shop. More unlock as you play.'],
  ['gifts', '🎁 Gifts', 'Daily login rewards, daily quests and events. A red dot means something is waiting for you.'],
];
function tutorial(again) {
  if (document.querySelector('.tour')) return; let i = 0; const box = document.createElement('div'); box.className = 'tour'; document.body.appendChild(box);
  const done = async () => { box.remove(); try { localStorage.setItem('rov_tour', '1'); } catch (_) {} document.querySelectorAll('nav button.tourhi').forEach(b => b.classList.remove('tourhi')); if (!again && S.tutorial) { try { const j = await api('tutorial', {}); S = j.state; } catch (_) {} } };
  const step = () => { const [t, title, text] = TOUR[i]; document.querySelectorAll('nav button').forEach(b => b.classList.toggle('tourhi', b.dataset.tab === t));
    box.innerHTML = `<div class="card tourcard"><small class="dim">${i + 1} / ${TOUR.length}</small><h3>${title}</h3><p>${text}</p><div class="row" style="justify-content:space-between"><button class="btn small" id="tSkip">Skip tour</button><button class="btn gold" id="tNext">${i === TOUR.length - 1 ? "Let's play!" : 'Next'}</button></div></div>`;
    $('#tSkip').onclick = done; $('#tNext').onclick = () => { if (++i >= TOUR.length) return done(); step(); }; };
  step();
}


// ================= Achievements =================
async function achievements() {
  const box = $('#achbox'); if (!box) return; let A; try { A = await api('achievements'); } catch (e) { return; } if (!$('#achbox')) return;
  const ready = A.list.filter(a => a.done && !a.claimed), seen = new Set(), open = A.list.filter(a => !a.claimed).filter(a => { const g = a.id.replace(/\d+$/, ''); if (seen.has(g) && !a.done) return false; seen.add(g); return true; }).sort((a, b) => (b.done - a.done) || (b.have / b.goal - a.have / a.goal)).slice(0, 6);
  box.innerHTML = `<div class="row" style="justify-content:space-between;margin:0;align-items:center"><span><b>🏅 Achievements</b> <span style="color:var(--dim);font-size:13px">· ${A.done}/${A.total} done</span></span>${ready.length > 1 ? `<button class="btn small gold" id="achAll" style="flex:0 0 auto">Collect all · 💎 ${ready.reduce((s, a) => s + a.gems, 0)}</button>` : ''}</div>
    ${open.map(a => `<div class="quest"><div class="qt"><span>${a.icon} ${esc(a.name)}</span><small>💎 ${a.gems}</small><i><b style="width:${100 * a.have / a.goal}%"></b></i></div>
      <button class="btn small ${a.done ? 'gold' : ''}" data-ach="${a.id}" ${a.done ? '' : 'disabled'}>${a.done ? 'Claim' : fmt(a.have) + '/' + fmt(a.goal)}</button></div>`).join('') || '<p class="sub">You finished every achievement. Legend!</p>'}`;
  const claim = async body => { try { const j = await api('achievements/claim', body); S = j.state; renderTop(); celebrate('💎 ' + j.gems); achievements(); } catch (e) { toast(e.message); } };
  box.querySelectorAll('[data-ach]').forEach(b => b.onclick = () => claim({ id: b.dataset.ach }));
  if ($('#achAll')) $('#achAll').onclick = () => claim({ all: true });
}
