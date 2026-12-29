// Battle view: side-view battlefield with animated fighters, skill effects and a hero HUD.
// Uses globals from app.js: $, toast, speed, skip, auto, wait.
let POSES = null; // painted battle poses per hero (public/art/pose/poses.json)
async function loadPoses() { if (POSES) return POSES; try { POSES = await (await fetch('/art/pose/poses.json')).json(); } catch { POSES = {}; } return POSES; }
async function playBattleDom(start) {
  skip = false;
  await loadPoses();
  const A = window.RovArt, E = window.RovEngine, st = E.create(start.units, start.seed);
  const U = {}; st.units.forEach(u => U[u.id] = u);
  const casts = [], taps = new Set();
  const arena = $('#arena'), world = $('#world'), stageEl = $('#stage'), fx = $('#fx');
  $('#autoBtn').textContent = 'Auto: ' + (auto ? 'ON' : 'OFF'); $('#autoBtn').classList.toggle('gold', auto);
  $('#bgLayer').innerHTML = A.scene(start.stage.art || start.stage.chapter);
  if (window.Sfx) Sfx.music('battle');
  $('#stageName').textContent = start.stage.tower ? start.stage.chapterName : start.stage.arena ? `Arena · ${start.stage.chapterName}` : `${start.stage.chapter}-${start.stage.stage} · ${start.stage.chapterName || ''}`;

  // ---------- formation ----------
  const FRONT = { tank: 0, warrior: 1, enemy: 1 }, RANGED_ENEMY = new Set(['shaman', 'imp', 'wraith', 'naga']);
  const isRanged = u => u.side === 'a' ? !(u.role in FRONT) : RANGED_ENEMY.has(u.key);
  const SLOTS = [[38, 75], [33, 94], [25, 65], [19, 85], [9, 74]];
  const place = side => {
    const list = st.units.filter(u => u.side === side).sort((a, b) => (isRanged(a) - isRanged(b)) || a.id.localeCompare(b.id));
    list.forEach((u, i) => { const s = SLOTS[i % SLOTS.length]; u._x = side === 'a' ? s[0] : 100 - s[0]; u._y = s[1]; });
  };
  place('a'); place('e');

  world.querySelectorAll('.ft').forEach(n => n.remove());
  for (const u of st.units) {
    const d = document.createElement('div');
    d.className = 'ft ' + (u.side === 'a' ? 'ally' : 'foe');
    d.id = 'u_' + u.id;
    d.style.left = u._x + '%'; d.style.top = u._y + '%'; d.style.zIndex = Math.round(u._y);
    d.style.setProperty('--s', (A.SIZE[u.key] || 1) * (u.boss ? 1.45 : 1)); if (u.boss) d.classList.add('boss'); if (u.side === 'e' && u.role !== 'enemy') d.classList.add('herofoe');
    d.style.setProperty('--d', (Math.random() * 1.2).toFixed(2) + 's');
    d.innerHTML = `<div class="ft-move"><div class="ft-shadow"></div><div class="ft-bars"><i class="hp"><b></b><em></em></i><i class="en"><b></b></i></div>
      <div class="ft-sprite">${A.sprite(u)}</div></div>`;
    world.appendChild(d);
  }
  // Chapter boss: name + big health bar across the top
  const boss = st.units.find(u => u.boss);
  document.getElementById('bossBar')?.remove();
  if (boss) { stageEl.insertAdjacentHTML('beforeend', `<div id="bossBar" class="bossbar"><span>${boss.name}</span><i><b></b></i></div>`); }
  // HUD portraits (tap for super)
  $('#hud').innerHTML = st.units.filter(u => u.side === 'a').map(u => `<button class="pt" id="p_${u.id}" data-id="${u.id}" style="--c:${u.color}">
      <span class="ring"><span class="face">${A.face && A.face(u.key) ? `<img class="art" src="${A.face(u.key)}" alt="">` : A.sprite(u)}</span></span><span class="pn">${u.name.split(' ')[0]}</span><span class="php"><b></b></span><span class="go">TAP!</span></button>`).join('');
  document.querySelectorAll('.pt').forEach(p => p.onclick = () => tap(p.dataset.id));
  document.querySelectorAll('.ft.ally').forEach(f => f.onclick = () => tap(f.id.slice(2)));
  function tap(id) {
    const u = U[id];
    if (u.hp > 0 && u.energy >= 100) { taps.add(id); $('#p_' + id).classList.add('tapped'); }
    else if (u.hp > 0) toast(`${u.name.split(' ')[0]}'s super charges as they fight (${u.energy}%)`);
  }
  $('#tip').textContent = 'Move your hero with Back / Forward. Press SUPER when the energy bar is full.';
  if (window.Sfx) { Sfx.unlock(); $('#muteBtn').textContent = Sfx.muted ? '🔇' : '🔊'; $('#muteBtn').onclick = () => { $('#muteBtn').textContent = Sfx.toggle() ? '🔇' : '🔊'; }; }
  // Solo / lead-hero controls: move the hero along the field and fire its super attack.
  const leadOf = () => st.units.find(u => u.side === 'a' && u.hp > 0);
  function nudge(dx) {
    const lead = leadOf(); if (!lead) return;
    lead._x = Math.max(10, Math.min(40, lead._x + dx));
    const n = document.getElementById('u_' + lead.id); if (!n) return;
    n.classList.add('walking'); n.style.setProperty('--wk', '.42s'); n.style.left = lead._x + '%';
    clearTimeout(n._wt); n._wt = setTimeout(() => n.classList.remove('walking'), 520);
  }
  $('#backBtn').onclick = () => nudge(-4);
  $('#fwdBtn').onclick = () => nudge(4);
  $('#superBtn').onclick = () => { const lead = leadOf(); if (lead) tap(lead.id); };
  $('#battle').classList.remove('hidden');

  // ---------- helpers ----------
  const el = id => document.getElementById('u_' + id);
  const anim = (node, frames, ms, opt = {}) => skip || !node ? Promise.resolve() : node.animate(frames, { duration: ms / speed, easing: 'ease-out', ...opt }).finished.catch(() => {});
  const sleep = ms => wait(ms);
  const stageRect = () => stageEl.getBoundingClientRect();
  const FX = window.Fx && !matchMedia('(prefers-reduced-motion: reduce)').matches ? window.Fx : null;
  if (FX) { FX.attach(stageEl); FX.ambient(start.stage.art || start.stage.chapter); }
  const fxOn = () => FX && !skip;
  // camera punch: quick zoom-kick of the whole world on big hits
  function punch(k = 1) { if (skip) return; anim(world, [{ transform: 'scale(1)' }, { transform: `scale(${1 + .035 * k})`, offset: .25 }, { transform: 'scale(1)' }], 260); }
  function pos(id, part = 'mid') {
    const s = stageRect(), r = el(id).querySelector('.ft-sprite').getBoundingClientRect();
    const y = part === 'feet' ? r.bottom - r.height * .06 : part === 'head' ? r.top + r.height * .2 : r.top + r.height * .55;
    return { x: r.left - s.left + r.width / 2, y: y - s.top, w: r.width, h: r.height };
  }
  function spawn(cls, x, y, html = '') {
    const d = document.createElement('div'); d.className = 'fx ' + cls; d.style.left = x + 'px'; d.style.top = y + 'px'; d.innerHTML = html; fx.appendChild(d); return d;
  }
  const kill = (n, p) => p.then(() => n.remove());
  function setBars(id) {
    const u = U[id], f = el(id), hp = Math.max(0, 100 * u.hp / u.maxHp);
    f.querySelector('.hp b').style.width = hp + '%';
    f.querySelector('.hp em').style.width = Math.min(100, 100 * u.shield / u.maxHp) + '%';
    f.querySelector('.en b').style.width = u.energy + '%';
    f.classList.toggle('low', u.hp > 0 && hp < 25); f.classList.toggle('full', u.energy >= 100);
    if (u.boss) { const bb = document.querySelector('#bossBar b'); if (bb) bb.style.width = hp + '%'; }
    if (u.side === 'a') {
      const p = $('#p_' + id); p.style.setProperty('--en', u.energy); p.querySelector('.php b').style.width = hp + '%';
      p.classList.toggle('ready', u.hp > 0 && u.energy >= 100); p.classList.toggle('dead', u.hp <= 0);
      f.classList.toggle('ready', u.hp > 0 && u.energy >= 100);
    }
  }
  function number(id, text, cls) {
    if (skip) return; const p = pos(id, 'head'), n = spawn('num ' + cls, p.x + (Math.random() * 30 - 15), p.y, cls === 'crit' ? `<small>CRITICAL</small>${String(text).replace(/^CRIT\s*/i, '')}` : text);
    kill(n, anim(n, [{ transform: 'translate(-50%,-50%) scale(.3)', opacity: 0 }, { transform: 'translate(-50%,-90%) scale(1.25)', opacity: 1, offset: .2 }, { transform: 'translate(-50%,-120%) scale(1)', opacity: 1, offset: .65 }, { transform: 'translate(-50%,-190%) scale(.9)', opacity: 0 }], 1000, { easing: 'cubic-bezier(.2,.8,.3,1)' }));
  }
  function sparks(x, y, color, n = 10, spread = 60, size = 7) {
    if (skip) return;
    for (let i = 0; i < n; i++) {
      const p = spawn('spark', x, y); p.style.background = color; p.style.width = p.style.height = (size * (.5 + Math.random())) + 'px';
      const a = Math.random() * Math.PI * 2, d = spread * (.4 + Math.random() * .8);
      kill(p, anim(p, [{ transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }, { transform: `translate(calc(-50% + ${Math.cos(a) * d}px), calc(-50% + ${Math.sin(a) * d + 18}px)) scale(.1)`, opacity: 0 }], 520 + Math.random() * 300, { easing: 'cubic-bezier(.1,.7,.4,1)' }));
    }
  }
  function ring(x, y, color, size = 120, ms = 500, cls = 'ringfx') {
    if (skip) return; const r = spawn(cls, x, y); r.style.borderColor = color; r.style.width = r.style.height = size + 'px';
    return kill(r, anim(r, [{ transform: 'translate(-50%,-50%) scale(.1)', opacity: 1 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 0 }], ms));
  }
  function shake(power = 8, ms = 320) {
    return anim(stageEl, [...Array(6)].map((_, i) => ({ transform: i === 5 ? 'none' : `translate(${(Math.random() * 2 - 1) * power}px, ${(Math.random() * 2 - 1) * power * .6}px)` })), ms);
  }
  function flashScreen(color, ms = 380, peak = .5) {
    if (skip) return; const f = spawn('screenflash', 0, 0); f.style.background = color;
    kill(f, anim(f, [{ opacity: peak }, { opacity: 0 }], ms));
  }
  async function hitFx(h, attacker, kind) {
    const f = el(h.id), sp = f.querySelector('.ft-sprite'), p = pos(h.id), dir = U[h.id].side === 'a' ? -1 : 1;
    const col = kind === 'ice' ? '#bfeaff' : kind === 'fire' ? '#ffb04a' : kind === 'shadow' ? '#c08aff' : kind === 'bolt' ? '#fff27a' : h.crit ? '#ffd24a' : '#ff8a6a';
    sparks(p.x, p.y, col, h.crit ? 10 : 5, h.crit ? 80 : 55);
    if (fxOn()) {
      if (kind === 'fire') FX.fire(p.x, p.y, h.crit); else if (kind === 'ice') FX.ice(p.x, p.y); else if (kind === 'bolt') FX.bolt(p.x, p.y); else if (kind === 'shadow') FX.shadow(p.x, p.y);
      else { FX.hit(p.x, p.y, col, h.crit); if (!kind) FX.slash(p.x, p.y, -fdir(h.id), h.crit ? '#ffd24a' : '#ffe6c0', h.crit ? 80 : 60); }
    }
    if (!skip) { const sl = spawn('slashfx' + (h.crit ? ' crit' : ''), p.x, p.y); sl.style.setProperty('--r', (Math.random() * 60 - 30) + 'deg'); kill(sl, anim(sl, [{ transform: 'translate(-50%,-50%) rotate(var(--r)) scaleX(0)', opacity: 1 }, { transform: 'translate(-50%,-50%) rotate(var(--r)) scaleX(1)', opacity: 1, offset: .4 }, { transform: 'translate(-50%,-50%) rotate(var(--r)) scaleX(1.15)', opacity: 0 }], 300)); }
    number(h.id, h.dodge ? 'DODGE' : h.crit ? 'CRIT ' + h.dmg : (h.block ? 'BLOCK -' : '-') + h.dmg, h.crit ? 'crit' : 'dmg');
    const sx = (window.Sfx && !skip ? Sfx : {hit(){},crit(){},super(){},heal(){},death(){},win(){},lose(){},shoot(){}}); h.crit ? sx.crit() : sx.hit();
    sp.classList.remove('flash'); void sp.offsetWidth; sp.classList.add('flash');
    if (hasPose(h.id, 'hurt') && !el(h.id).classList.contains('walking') && !h.dead) posed(h.id, [['hurt', h.crit ? 380 : 260]]);
    torso(h.id, [{ transform: 'rotate(0)' }, { transform: `rotate(${-fdir(h.id) * (h.crit ? 16 : 9)}deg) translateY(2px)`, offset: .25 }, { transform: 'rotate(0)' }], h.crit ? 420 : 300);
    anim(f.querySelector('.ft-move'), [{ transform: 'translateX(0)' }, { transform: `translateX(${dir * (h.crit ? 22 : 12)}px)`, offset: .3 }, { transform: 'translateX(0)' }], 300);
    if (h.crit) { shake(10); ring(p.x, p.y, '#ffd24a', 150, 420); punch(1); await sleep(Math.round(70 / speed)); }
    setBars(h.id);
    if (h.dead) die(h.id);
  }
  function die(id) {
    if (hasPose(id, 'hurt')) setPose(id, 'hurt');
    const f = el(id); if (fxOn()) { const p = pos(id, 'feet'); FX.dust(p.x, p.y); FX.burst(p.x, p.y - 40, { type: 'glow', color: '#c8d0ff', n: 10, speed: 1.5, size: 10, life: 1000, gravity: -.08, fade: 'in-out', jitter: 20 }); } f.classList.add('dead'); (window.Sfx && !skip ? Sfx : {hit(){},crit(){},super(){},heal(){},death(){},win(){},lose(){},shoot(){}}).death();
    const p = pos(id); sparks(p.x, p.y, '#ddd', 14, 60, 9); ring(p.x, p.y, '#d8c8a0', 130, 700);
    anim(f.querySelector('.ft-sprite'), [{ transform: 'rotate(0) translateY(0)', opacity: 1 }, { transform: `rotate(${U[id].side === 'a' ? -80 : 80}deg) translateY(10px)`, opacity: .35 }], 600, { fill: 'forwards' });
    if (!skip) { const soul = spawn('soul', p.x, p.y); kill(soul, anim(soul, [{ transform: 'translate(-50%,-50%) scale(.6)', opacity: .9 }, { transform: 'translate(-50%,-260%) scale(1.2)', opacity: 0 }], 1100)); }
  }
  // Torso animation on the painted rig. dir: +1 faces right (allies), -1 faces left.
  const fdir = id => U[id].side === 'a' ? 1 : -1;
  // ---- painted poses: swap the hero's picture for a drawn frame (wind-up, strike, cast, hurt, walk) ----
  const hasPose = (id, p) => !!(POSES[U[id].key] && POSES[U[id].key][p]);
  function setPose(id, p) {
    const f = el(id); if (!f) return; const s = f.querySelector('.ft-sprite'); if (!s) return;
    const m = p && POSES[U[id].key] && POSES[U[id].key][p];
    let img = s.querySelector('img.poseimg');
    if (!m) { s.classList.remove('posed'); if (img) img.style.display = 'none'; return; }
    if (!img) { img = document.createElement('img'); img.className = 'poseimg'; img.alt = ''; img.draggable = false; s.appendChild(img); }
    const flip = f.classList.contains('herofoe');
    img.src = `/art/pose/${U[id].key}_${p}.webp`;
    img.style.cssText = `display:block;left:${flip ? 100 - m.l - m.w : m.l}%;top:${m.t}%;width:${m.w}%;height:${m.h}%`;
    s.classList.add('posed');
  }
  async function posed(id, seq) { // seq: [[pose, ms], ...]; ends back on the normal picture
    if (skip || !POSES[U[id].key]) return;
    for (const [p, ms] of seq) { if (hasPose(id, p)) setPose(id, p); await sleep(ms); }
    if (U[id].hp > 0) setPose(id, null);
  }
  // preload every pose image used in this battle so frames swap without flicker
  st.units.forEach(u => { const P = POSES[u.key]; if (P) Object.keys(P).forEach(p => { const i = new Image(); i.src = `/art/pose/${u.key}_${p}.webp`; }); });
  function torso(id, frames, ms, opts = {}) {
    const up = el(id).querySelector('.rig .up'); if (!up || skip) return Promise.resolve();
    return anim(up, frames, ms, { composite: 'replace', ...opts });
  }
  function body(id, frames, ms) { const s = el(id).querySelector('.ft-sprite'); return skip || !s ? Promise.resolve() : anim(s, frames, ms); }
  async function swing(id, big) {
    if (hasPose(id, 'strike')) posed(id, [['windup', big ? 200 : 150], ['strike', big ? 320 : 260]]);
    if (el(id).querySelector('.rig')) {
      const d = fdir(id), w = big ? 1.35 : 1;
      body(id, [{ transform: 'scale(1,1)' }, { transform: 'scale(1.04,.95)', offset: .3 }, { transform: `scale(.97,1.04) translateX(${d * 6}px)`, offset: .6 }, { transform: 'scale(1,1)' }], big ? 460 : 360);
      return torso(id, [{ transform: 'rotate(0)' }, { transform: `rotate(${-d * 16 * w}deg) translate(${-d * 4}px,-3px)`, offset: .35 },
        { transform: `rotate(${d * 24 * w}deg) translate(${d * 10}px,4px)`, offset: .62 }, { transform: `rotate(${d * 18 * w}deg) translate(${d * 8}px,3px)`, offset: .78 }, { transform: 'rotate(0)' }], big ? 460 : 360);
    }
    const arm = el(id).querySelector('.arm'); if (!arm) return;
    await anim(arm, [{ transform: 'rotate(0)' }, { transform: `rotate(${big ? -95 : -70}deg)`, offset: .35 }, { transform: `rotate(${big ? 75 : 55}deg)`, offset: .7 }, { transform: 'rotate(0)' }], big ? 420 : 320);
  }
  // Walking: legs stride, body bobs, torso sways while the fighter travels.
  function gait(id, on, run) {
    const f = el(id); if (!f) return;
    f.style.setProperty('--wk', ((run ? .3 : .44) / speed).toFixed(3) + 's');
    f.classList.toggle('walking', on); f.classList.toggle('running', on && !!run);
    clearInterval(f._wf); f._wf = null;
    if (on && hasPose(id, 'walk1') && !skip) {
      let n = 0; setPose(id, 'walk1');
      f._wf = setInterval(() => setPose(id, ++n % 2 ? 'walk2' : 'walk1'), ((run ? .3 : .44) / speed) * 500);
    } else if (!on && f.querySelector('.posed') && !f.classList.contains('dead')) setPose(id, null);
  }
  async function walkTo(id, dx, dy, ms, opts = {}) {
    const mv = el(id).querySelector('.ft-move');
    gait(id, true, opts.run);
    const steps = fxOn() ? setInterval(() => { const f = pos(id, 'feet'); FX.burst(f.x, f.y, { type: 'smoke', color: '#b8a07a', n: 2, speed: 1.2, size: 12, life: 500, gravity: -.02, angle: -Math.PI / 2, cone: 1.2, grow: .8, fade: 'in-out' }); }, (opts.run ? 110 : 200) / speed) : null;
    await anim(mv, [{ transform: `translate(${opts.fx || 0}px, ${opts.fy || 0}px)` }, { transform: `translate(${dx}px, ${dy}px)` }], ms, { easing: opts.easing || 'linear', fill: 'forwards' });
    clearInterval(steps); gait(id, false);
  }
  async function runTo(id, tid) {
    const a = pos(id, 'feet'), b = pos(tid, 'feet'), dir = U[id].side === 'a' ? 1 : -1;
    const dx = (b.x - a.x) - dir * b.w * .62, dy = b.y - a.y;
    const mv = el(id).querySelector('.ft-move'); el(id).style.zIndex = 200;
    el(id)._shuf = null; mv.getAnimations().forEach(a => a.cancel()); gait(id, false);
    const dist = Math.hypot(dx, dy), ms = Math.max(280, Math.min(700, dist * 1.5));
    await walkTo(id, dx, dy, ms, { run: true, easing: 'cubic-bezier(.3,.1,.6,1)' });
    return async () => {
      await walkTo(id, 0, 0, ms * 1.15, { fx: dx, fy: dy, easing: 'ease-in-out' });
      el(id).style.zIndex = Math.round(U[id]._y); mv.getAnimations().forEach(a => a.cancel());
    };
  }
  // projectile from a to b; type: arrow | orb | fireball | bolt | wisp
  async function shoot(fromId, toId, type, color, opts = {}) {
    if (skip) return;
    const a = pos(fromId), b = pos(toId), ang = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
    const p = spawn('proj ' + type, a.x, a.y); p.style.setProperty('--c', color); p.style.setProperty('--a', ang + 'deg');
    if (opts.size) p.style.setProperty('--z', opts.size);
    const arc = type === 'arrow' ? -30 : type === 'fireball' ? -60 : -14, steps = 12, frames = [];
    for (let i = 0; i <= steps; i++) { const t = i / steps; frames.push({ left: a.x + (b.x - a.x) * t + 'px', top: a.y + (b.y - a.y) * t + arc * Math.sin(Math.PI * t) + 'px' }); }
    const trail = setInterval(() => { if (!p.isConnected) return; const r = p.getBoundingClientRect(), s = stageRect(); if (fxOn()) { FX.trail(r.left - s.left + r.width / 2, r.top - s.top + r.height / 2, color); return; } const t = spawn('trail', r.left - s.left + r.width / 2, r.top - s.top + r.height / 2); t.style.background = color; kill(t, anim(t, [{ opacity: .8, transform: 'translate(-50%,-50%) scale(1)' }, { opacity: 0, transform: 'translate(-50%,-50%) scale(.2)' }], 300)); }, 30);
    await anim(p, frames, opts.ms || 360, { easing: 'linear' });
    clearInterval(trail); p.remove();
    if (type !== 'arrow') { sparks(b.x, b.y, color, 8, 50); ring(b.x, b.y, color, 90, 380); if (fxOn()) FX.hit(b.x, b.y, color, false); }
  }
  async function banner(u, name) {
    if (skip) return;
    (window.Sfx && !skip ? Sfx : {hit(){},crit(){},super(){},heal(){},death(){},win(){},lose(){},shoot(){}}).super();
    if (A.has && A.has(u.key)) {
      const c = spawn('cutin ' + (u.side === 'a' ? 'l' : 'r'), 0, 0, `<span class="cbg"></span><span class="cart">${A.art(u.key)}</span><span class="ctxt"><small>${u.name}</small><b>${name}</b></span>`);
      c.style.setProperty('--c', u.color);
      const dx = u.side === 'a' ? -1 : 1;
      anim(c.querySelector('.cart'), [{ transform: `translateX(${dx * 60}%) scale(.9)`, opacity: 0 }, { transform: 'translateX(0) scale(1)', opacity: 1, offset: .2 }, { transform: `translateX(${-dx * 6}%) scale(1.04)`, opacity: 1, offset: .8 }, { transform: `translateX(${-dx * 40}%) scale(1.06)`, opacity: 0 }], 1150);
      anim(c.querySelector('.cbg'), [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)', offset: .15 }, { transform: 'scaleY(1)', offset: .85 }, { transform: 'scaleY(0)' }], 1150);
      kill(c, anim(c.querySelector('.ctxt'), [{ opacity: 0, transform: `translateX(${-dx * 30}px)` }, { opacity: 1, transform: 'translateX(0)', offset: .25 }, { opacity: 1, offset: .8 }, { opacity: 0 }], 1150));
      await sleep(Math.round(700 / speed));
      return;
    }
    const b = spawn('skillbanner ' + (u.side === 'a' ? 'l' : 'r'), 0, 0, `<span class="bface">${A.sprite(u)}</span><span><small>${u.name}</small><b>${name}</b></span>`);
    b.style.setProperty('--c', u.color);
    kill(b, anim(b, [{ transform: `translateX(${u.side === 'a' ? -40 : 40}%)`, opacity: 0 }, { transform: 'translateX(0)', opacity: 1, offset: .18 }, { transform: 'translateX(0)', opacity: 1, offset: .82 }, { transform: `translateX(${u.side === 'a' ? -20 : 20}%)`, opacity: 0 }], 1400));
  }
  async function focus(id, on) {
    if (skip) return;
    $('#dim').classList.toggle('on', on);
    el(id).classList.toggle('focus', on);
    if (on) { const p = pos(id), s = stageRect(); world.style.transformOrigin = `${p.x / s.width * 100}% ${p.y / s.height * 100}%`; }
    await anim(world, on ? [{ transform: 'scale(1)' }, { transform: 'scale(1.07)' }] : [{ transform: 'scale(1.07)' }, { transform: 'scale(1)' }], 260, { fill: 'forwards' });
    if (!on) world.getAnimations().forEach(a => a.cancel());
  }
  async function powerUp(id) {
    if (skip) return;
    posed(id, [['cast', 900]]);
    const p = pos(id, 'feet'), u = U[id];
    const aura = spawn('aura', p.x, p.y); aura.style.setProperty('--c', u.color); if (fxOn()) FX.aura(p.x, p.y, u.color);
    kill(aura, anim(aura, [{ transform: 'translate(-50%,-80%) scale(.3)', opacity: 0 }, { transform: 'translate(-50%,-80%) scale(1.1)', opacity: .95, offset: .4 }, { transform: 'translate(-50%,-80%) scale(1.3)', opacity: 0 }], 800));
    for (let i = 0; i < 8; i++) { const s = spawn('rise', p.x + (Math.random() * 60 - 30), p.y); s.style.background = u.color; kill(s, anim(s, [{ transform: 'translate(-50%,0)', opacity: 1 }, { transform: 'translate(-50%,-110px)', opacity: 0 }], 600 + Math.random() * 300)); }
    torso(id, [{ transform: 'rotate(0) scale(1)' }, { transform: `rotate(${-fdir(id) * 12}deg) scale(1.06) translateY(-6px)`, offset: .45 }, { transform: `rotate(${fdir(id) * 10}deg) scale(1.03)`, offset: .8 }, { transform: 'rotate(0) scale(1)' }], 600);
    await anim(el(id).querySelector('.ft-move'), [{ transform: 'translateY(0) scale(1)' }, { transform: 'translateY(-22px) scale(1.12)', offset: .5 }, { transform: 'translateY(0) scale(1)' }], 520);
  }

  // ---------- skill effects ----------
  const FX_KIND = { lyra: 'meteor', imp: 'fireball', drake: 'breath', goran: 'lightning', mirelle: 'ice', kesh: 'sand', zephra: 'arrowrain', kira: 'ice', amun: 'sand', thalos: 'lightning', fen: 'bigarrow', sable: 'shadowstep', wraith: 'shadowstep', troll: 'quake', goblin: 'lunge', wolf: 'lunge' };
  async function meteor(t, color = '#ff7a2a') {
    if (skip) return; const b = pos(t.id), m = spawn('meteor', b.x - 140, -60); m.style.setProperty('--c', color);
    await anim(m, [{ left: b.x - 160 + 'px', top: '-60px' }, { left: b.x + 'px', top: b.y + 'px' }], 420, { easing: 'ease-in' });
    m.remove(); ring(b.x, b.y, color, 150, 450); sparks(b.x, b.y, color, 10, 90, 9); if (fxOn()) { FX.fire(b.x, b.y, true); FX.dust(b.x, b.y + b.h * .3); const f = pos(t.id, 'feet'); FX.crack(f.x, f.y, 80); } shake(8); punch(1.2);
  }
  async function lightning(t) {
    if (skip) return; const b = pos(t.id); let d = `M${b.x} -10`, x = b.x;
    for (let y = 30; y < b.y; y += 40) { x += Math.random() * 40 - 20; d += ` L${x} ${y}`; } d += ` L${b.x} ${b.y}`;
    const s = stageRect(), z = spawn('boltsvg', 0, 0, `<svg width="${s.width}" height="${s.height}"><path d="${d}" stroke="#fff" stroke-width="5" fill="none"/><path d="${d}" stroke="#fff27a" stroke-width="12" fill="none" opacity=".45"/></svg>`);
    flashScreen('#fff8c0', 200, .35); if (fxOn()) FX.bolt(b.x, b.y); punch(1);
    await anim(z, [{ opacity: 1 }, { opacity: .2, offset: .3 }, { opacity: 1, offset: .5 }, { opacity: 0 }], 320); z.remove();
  }
  async function iceSpike(t) {
    if (skip) return; const b = pos(t.id, 'feet'), i = spawn('icespike', b.x, b.y);
    await anim(i, [{ transform: 'translate(-50%,-100%) scaleY(0)', opacity: 1 }, { transform: 'translate(-50%,-100%) scaleY(1.1)', opacity: 1, offset: .5 }, { transform: 'translate(-50%,-100%) scaleY(1)', opacity: 0 }], 650);
    i.remove(); sparks(b.x, b.y - 30, '#d8f4ff', 6, 50); if (fxOn()) FX.ice(b.x, b.y - 30);
  }
  // ---------- each hero fights in their own way ----------
  const MELEE = { kesh: 'spin', sable: 'dash', goran: 'leap', bram: 'bash', tor: 'bash', arkos: 'bash', troll: 'leap', wolf: 'dash' };
  async function spin(id) {
    posed(id, [['windup', 120], ['strike', 300]]);
    const r = el(id).querySelector('.rig') || el(id).querySelector('.ft-sprite'), p = pos(id), d = fdir(id);
    if (fxOn()) { FX.slash(p.x + d * 20, p.y, d, '#ffd9a0', 70); setTimeout(() => fxOn() && FX.slash(p.x + d * 30, p.y + 10, -d, '#ffd9a0', 60), 160 / speed); }
    await anim(r, [{ transform: 'rotateY(0)' }, { transform: 'rotateY(180deg) scale(1.05)', offset: .5 }, { transform: 'rotateY(360deg)' }], 380, { easing: 'ease-in-out' });
  }
  async function leap(id) {
    posed(id, [['windup', 260], ['strike', 300]]);
    const s = el(id).querySelector('.ft-sprite');
    torso(id, [{ transform: 'rotate(0)' }, { transform: `rotate(${-fdir(id) * 18}deg)`, offset: .5 }, { transform: `rotate(${fdir(id) * 22}deg)`, offset: .85 }, { transform: 'rotate(0)' }], 520);
    await anim(s, [{ transform: 'translateY(0) scale(1,1)' }, { transform: 'translateY(4px) scale(1.08,.9)', offset: .15 }, { transform: 'translateY(-70px) scale(.95,1.06)', offset: .55 }, { transform: 'translateY(0) scale(1.12,.86)', offset: .85 }, { transform: 'translateY(0) scale(1,1)' }], 520);
    if (!skip) { const f = pos(id, 'feet'); shake(7); punch(.8); if (fxOn()) { FX.dust(f.x + fdir(id) * 30, f.y); FX.crack(f.x + fdir(id) * 40, f.y, 55); FX.shock(f.x + fdir(id) * 40, f.y, '#ffe0a0', 90, 380, 6); } }
  }
  async function bash(id) {
    posed(id, [['windup', 170], ['strike', 280]]);
    const s = el(id).querySelector('.ft-sprite'), d = fdir(id);
    torso(id, [{ transform: 'rotate(0)' }, { transform: `rotate(${-d * 10}deg)`, offset: .4 }, { transform: `rotate(${d * 14}deg) translateX(${d * 6}px)`, offset: .7 }, { transform: 'rotate(0)' }], 420);
    await anim(s, [{ transform: 'translateX(0)' }, { transform: `translateX(${-d * 10}px)`, offset: .4 }, { transform: `translateX(${d * 22}px) scale(1.06)`, offset: .7 }, { transform: 'translateX(0)' }], 420);
    if (!skip && fxOn()) { const p = pos(id); FX.shock(p.x + d * 50, p.y, '#cfe0ff', 70, 320, 7); }
  }
  // shadowy afterimages while dashing
  function ghosts(id, ms) {
    if (skip) return;
    const n = 5, src = el(id).querySelector('.ft-sprite');
    for (let i = 0; i < n; i++) setTimeout(() => {
      if (!src.isConnected) return; const r = src.getBoundingClientRect(), s = stageRect();
      const g = spawn('ghost', r.left - s.left, r.top - s.top, src.innerHTML); g.style.width = r.width + 'px';
      if (el(id).classList.contains('herofoe')) g.classList.add('flip');
      kill(g, anim(g, [{ opacity: .55 }, { opacity: 0 }], 360));
    }, i * ms / n / speed);
  }
  async function drawBow(id) {
    posed(id, [['windup', 300], ['strike', 260]]);
    const d = fdir(id);
    torso(id, [{ transform: 'rotate(0)' }, { transform: `rotate(${-d * 14}deg) translateX(${-d * 4}px)`, offset: .7 }, { transform: `rotate(${d * 6}deg)`, offset: .85 }, { transform: 'rotate(0)' }], 420);
    await anim(el(id).querySelector('.ft-sprite'), [{ transform: 'translateX(0)' }, { transform: `translateX(${-d * 8}px) scale(1.02,.98)`, offset: .7 }, { transform: 'translateX(0)' }], 420);
  }
  async function castPose(id, color) {
    posed(id, [['windup', 240], ['strike', 260]]);
    if (!skip && fxOn()) { const f = pos(id, 'feet'); FX.circle(f.x, f.y, color, 46, 700); }
    torso(id, [{ transform: 'rotate(0) translateY(0)' }, { transform: `rotate(${-fdir(id) * 8}deg) translateY(-6px) scale(1.04)`, offset: .6 }, { transform: 'rotate(0)' }], 380);
    await anim(el(id).querySelector('.ft-sprite'), [{ transform: 'translateY(0)' }, { transform: 'translateY(-8px)', offset: .6 }, { transform: 'translateY(0)' }], 380);
  }

  async function playSkill(ev) {
    const u = U[ev.src], kind = FX_KIND[u.key] || ev.kind;
    await focus(u.id, true);
    if (!skip && fxOn()) { const f = pos(u.id, 'feet'); FX.circle(f.x, f.y, u.color, 90, 1500); FX.aura(f.x, f.y, u.color); }
    banner(u, ev.name);
    await powerUp(u.id);
    // your team's supers play in slow motion for a moment, like Hero Wars
    const sp = speed; if (u.side === 'a' && !skip) speed = sp * .6;
    try { await skillBody(ev, u, kind); } finally { speed = sp; }
  }
  async function skillBody(ev, u, kind) {
    const hits = ev.hits || [];
    if (ev.kind === 'heal_team') { (window.Sfx && !skip ? Sfx : {hit(){},crit(){},super(){},heal(){},death(){},win(){},lose(){},shoot(){}}).heal();
      flashScreen('#fff6c0', 400, .25);
      await Promise.all(ev.heals.map(async (h, i) => {
        await sleep(i * 70); if (skip) return; const p = pos(h.id, 'feet');
        const pil = spawn('pillar', p.x, p.y); kill(pil, anim(pil, [{ transform: 'translate(-50%,-100%) scaleX(0)', opacity: 0 }, { transform: 'translate(-50%,-100%) scaleX(1)', opacity: .9, offset: .3 }, { transform: 'translate(-50%,-100%) scaleX(.2)', opacity: 0 }], 800));
        for (let k = 0; k < 6; k++) { const s = spawn('plus', p.x + (Math.random() * 50 - 25), p.y - 20, '+'); kill(s, anim(s, [{ transform: 'translate(-50%,0)', opacity: 1 }, { transform: 'translate(-50%,-90px)', opacity: 0 }], 700 + k * 60)); }
        if (fxOn()) FX.heal(p.x, p.y - 20); number(h.id, '+' + h.amt, 'heal'); setBars(h.id);
      }));
    } else if (ev.kind === 'shield_team' || ev.kind === 'self_shield') {
      await Promise.all(ev.shields.map(async (h, i) => {
        await sleep(i * 70); if (skip) return; const p = pos(h.id), d = spawn('dome', p.x, p.y);
        kill(d, anim(d, [{ transform: 'translate(-50%,-50%) scale(.2)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1.05)', opacity: 1, offset: .35 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 0 }], 1000));
        if (fxOn()) FX.shield(p.x, p.y + 20); number(h.id, '🛡 ' + h.amt, 'shield'); setBars(h.id);
      }));
    } else if (ev.kind === 'buff_team') {
      await Promise.all(ev.shields.map(async (h, i) => {
        await sleep(i * 70); if (skip) return; const p = pos(h.id, 'feet');
        ring(p.x, p.y - 10, '#ffb04a', 110, 600);
        for (let k = 0; k < 4; k++) { const s = spawn('uparrow', p.x + (k * 16 - 24), p.y - 10, '▲'); kill(s, anim(s, [{ transform: 'translate(-50%,0)', opacity: 1 }, { transform: 'translate(-50%,-80px)', opacity: 0 }], 650 + k * 80)); }
        number(h.id, 'ATK +' + h.buff + '%', 'buff');
      }));
    } else if (kind === 'meteor') {
      flashScreen('#ff7a2a', 400, .25);
      await Promise.all(hits.map(async (h, i) => { await sleep(i * 120); await meteor(h); await hitFx(h, u, 'fire'); }));
      shake(12, 400);
    } else if (kind === 'fireball') {
      await Promise.all(hits.map(async (h, i) => { await sleep(i * 90); await shoot(u.id, h.id, 'fireball', '#ff8a2a', { size: 1.4 }); await hitFx(h, u, 'fire'); }));
    } else if (kind === 'breath') {
      const a = pos(u.id, 'head');
      for (let k = 0; k < 26 && !skip; k++) {
        const tgt = hits[k % hits.length]; if (!tgt) break; const b = pos(tgt.id);
        const f = spawn('flame', a.x - 30, a.y + 10); kill(f, anim(f, [{ left: a.x - 30 + 'px', top: a.y + 10 + 'px', transform: 'translate(-50%,-50%) scale(.4)', opacity: 1 }, { left: b.x + (Math.random() * 40 - 20) + 'px', top: b.y + (Math.random() * 40 - 20) + 'px', transform: 'translate(-50%,-50%) scale(1.6)', opacity: 0 }], 520));
        await sleep(24);
      }
      await Promise.all(hits.map(h => hitFx(h, u, 'fire'))); shake(12, 420);
    } else if (kind === 'lightning') {
      for (const h of hits) { await lightning(h); await hitFx(h, u, 'bolt'); }
      shake(10);
    } else if (kind === 'ice') {
      flashScreen('#bfeaff', 500, .3);
      await Promise.all(hits.map(async (h, i) => { await sleep(i * 100); await iceSpike(h); await hitFx(h, u, 'ice'); el(h.id).classList.add('frozen'); setTimeout(() => el(h.id).classList.remove('frozen'), 2500 / speed); }));
    } else if (kind === 'sand') {
      const back = hits[0] ? await runTo(u.id, hits[0].id) : null;
      const s = stageRect(), wave = spawn('sandwave', U[u.id].side === 'a' ? s.width * .35 : s.width * .65, s.height * .72);
      swing(u.id, true);
      await anim(wave, [{ transform: 'translate(-50%,-50%) scaleX(.2)', opacity: 1 }, { transform: `translate(${U[u.id].side === 'a' ? 30 : -130}%,-50%) scaleX(1.6)`, opacity: 0 }], 520);
      wave.remove();
      await Promise.all(hits.map(h => hitFx(h, u))); shake(10);
      if (back) await back();
    } else if (kind === 'arrowrain') {
      await Promise.all(hits.map(async (h, i) => {
        for (let k = 0; k < 4 && !skip; k++) {
          const b = pos(h.id), ar = spawn('proj arrow', b.x - 60 + k * 14, -30); ar.style.setProperty('--c', '#3ac8c0'); ar.style.setProperty('--a', '62deg');
          kill(ar, anim(ar, [{ left: b.x - 80 + k * 14 + 'px', top: '-30px' }, { left: b.x - 10 + k * 8 + 'px', top: b.y + 'px' }], 300, { delay: (i * 60 + k * 70) / speed, easing: 'ease-in' }));
        }
        await sleep(380 + i * 60); await hitFx(h, u);
      }));
    } else if (kind === 'bigarrow') {
      for (const h of hits) { await shoot(u.id, h.id, 'arrow', '#9fffb0', { size: 2.2, ms: 260 }); await hitFx(h, u); }
      shake(8);
    } else if (kind === 'shadowstep' && hits[0]) {
      const h = hits[0], f = el(u.id);
      await anim(f.querySelector('.ft-sprite'), [{ opacity: 1, filter: 'none' }, { opacity: 0, filter: 'blur(4px) brightness(0)' }], 200, { fill: 'forwards' });
      const back = await runTo(u.id, h.id);
      await anim(f.querySelector('.ft-sprite'), [{ opacity: 0 }, { opacity: 1 }], 140, { fill: 'forwards' });
      swing(u.id, true);
      if (!skip) { const p = pos(h.id); for (const r of [45, -45]) { const x = spawn('slashfx big', p.x, p.y); x.style.setProperty('--r', r + 'deg'); x.style.background = 'linear-gradient(90deg,transparent,#c08aff,#fff,#c08aff,transparent)'; kill(x, anim(x, [{ transform: 'translate(-50%,-50%) rotate(var(--r)) scaleX(0)', opacity: 1 }, { transform: 'translate(-50%,-50%) rotate(var(--r)) scaleX(1.3)', opacity: 0 }], 380)); } }
      await sleep(120); await hitFx(h, u, 'shadow');
      await back(); f.querySelector('.ft-sprite').getAnimations().forEach(a => a.cancel());
    } else if (kind === 'quake') {
      const back = hits[0] ? await runTo(u.id, hits[0].id) : null;
      await swing(u.id, true);
      const p = pos(u.id, 'feet'); ring(p.x, p.y, '#c8a060', 320, 600, 'ringfx ground');
      shake(16, 500);
      await Promise.all(hits.map(h => hitFx(h, u)));
      if (back) await back();
    } else {   // generic: lunge or projectile burst
      for (const h of hits) {
        if (isRanged(u)) { await shoot(u.id, h.id, 'orb', u.color, { size: 1.8 }); }
        else { const back = await runTo(u.id, h.id); await swing(u.id, true); await hitFx(h, u); await back(); continue; }
        await hitFx(h, u);
      }
    }
    await sleep(250);
    await focus(u.id, false);
  }

  async function playAttack(ev) {
    const u = U[ev.src], h = ev.hits && ev.hits[0];
    if (!h) return;
    el(u.id).classList.add('act');
    if (isRanged(u)) { (window.Sfx && !skip ? Sfx : {hit(){},crit(){},super(){},heal(){},death(){},win(){},lose(){},shoot(){}}).shoot();
      const type = u.role === 'archer' ? 'arrow' : u.key === 'imp' ? 'fireball' : u.key === 'wraith' ? 'wisp' : 'orb';
      const col = u.role === 'archer' ? '#f0e6c0' : u.key === 'shaman' ? '#7aff9a' : u.key === 'imp' ? '#ff8a2a' : u.key === 'wraith' ? '#9af0ff' : u.role === 'healer' ? '#ffe27a' : u.color;
      anim(el(u.id).querySelector('.ft-sprite'), [{ transform: 'translateX(0)' }, { transform: `translateX(${u.side === 'a' ? -6 : 6}px)`, offset: .4 }, { transform: 'translateX(0)' }], 250);
      if (u.role === 'archer') await drawBow(u.id); else if (u.side === 'a') await castPose(u.id, col); else swing(u.id);
      if (!skip) { const m = pos(u.id); sparks(m.x, m.y, col, 8, 40); ring(m.x, m.y, col, 60, 240); }
      await shoot(u.id, h.id, type, col);
      await hitFx(h, u);
    } else {
      await anim(el(u.id).querySelector('.ft-sprite'), [{ transform: 'scale(1,1)' }, { transform: 'scale(1.06,.92)' }], 120);
      const style = MELEE[u.key] || (u.role === 'tank' ? 'bash' : null);
      if (style === 'dash') ghosts(u.id, 380);
      const back = await runTo(u.id, h.id);
      if (style === 'spin') await spin(u.id);
      else if (style === 'leap') await leap(u.id);
      else if (style === 'bash') await bash(u.id);
      else await swing(u.id, u.key === 'troll' || u.key === 'drake');
      await hitFx(h, u);
      await sleep(80);
      await back();
    }
    el(u.id).classList.remove('act');
  }

  // ---------- main loop ----------
  st.units.forEach(u => setBars(u.id));
  // Both teams march onto the field, like Hero Wars' battle opening.
  if (!skip) {
    const W = stageRect().width;
    await Promise.all(st.units.map(async (u, i) => {
      const mv = el(u.id).querySelector('.ft-move'), from = (u.side === 'a' ? -1 : 1) * W * .45;
      mv.style.transform = `translateX(${from}px)`;
      await sleep(i % 5 * 90);
      await walkTo(u.id, 0, 0, 1100, { fx: from, easing: 'cubic-bezier(.2,.6,.4,1)' });
      mv.style.transform = ''; mv.getAnimations().forEach(a => a.cancel());
    }));
  }
  // FIGHT! call before the first blow
  if (!skip) {
    const t = spawn('endtitle fight', stageRect().width / 2, stageRect().height * .4, 'FIGHT!');
    window.Sfx && Sfx.super();
    await anim(t, [{ transform: 'translate(-50%,-50%) scale(3)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: .25 }, { transform: 'translate(-50%,-50%) scale(1.05)', opacity: 1, offset: .7 }, { transform: 'translate(-50%,-50%) scale(1.4)', opacity: 0 }], 900);
    t.remove();
  }
  await sleep(300);
  // Between actions, idle fighters shuffle a step forward or back so the field stays alive.
  const shuffle = setInterval(() => {
    if (skip || document.hidden) return;
    const idle = st.units.filter(u => u.hp > 0 && !el(u.id).classList.contains('act') && !el(u.id).classList.contains('walking') && !el(u.id).classList.contains('frozen') && !el(u.id).querySelector('.ft-move').getAnimations().length);
    const u = idle[Math.floor(Math.random() * idle.length)]; if (!u) return;
    const d = (Math.random() < .5 ? -1 : 1) * (14 + Math.random() * 14);
    const n = el(u.id), tok = {}; n._shuf = tok;
    walkTo(u.id, d, 0, 380).then(() => n._shuf === tok && walkTo(u.id, 0, 0, 420, { fx: d })).then(() => { if (n._shuf === tok) { n._shuf = null; n.querySelector('.ft-move').getAnimations().forEach(a => a.cancel()); } });
  }, 700);
  while (!st.over) {
    const ready = st.units.filter(u => u.side === 'a' && u.hp > 0 && u.energy >= 100 && (auto || skip || taps.has(u.id)));
    for (const u of ready) {
      taps.delete(u.id); $('#p_' + u.id).classList.remove('tapped');
      const at = st.step, ev = E.cast(st, u);
      if (ev) { casts.push({ at, unit: u.id }); await playSkill(ev); setBars(u.id); }
      if (st.over) break;
    }
    if (st.over) break;
    const ev = E.step(st, false);
    if (ev) { if (ev.t === 'skill') await playSkill(ev); else await playAttack(ev); setBars(ev.src); }
    await sleep(60);
  }
  clearInterval(shuffle); if (FX) FX.ambient(null);
  // victory / defeat pose
  if (!skip) {
    const W2 = stageRect().width;
    await Promise.all(st.units.filter(u => u.side === (st.win ? 'a' : 'e') && u.hp > 0).map(u => { const mv = el(u.id).querySelector('.ft-move'); mv.getAnimations().forEach(a => a.cancel()); return walkTo(u.id, (u.side === 'a' ? 1 : -1) * W2 * .06, 0, 600); }));
    const winners = st.units.filter(u => u.side === (st.win ? 'a' : 'e') && u.hp > 0);
    winners.forEach((u, i) => { const x = (u.side === 'a' ? 1 : -1) * W2 * .06; anim(el(u.id).querySelector('.ft-move'), [{ transform: `translate(${x}px,0)` }, { transform: `translate(${x}px,-30px)` }, { transform: `translate(${x}px,0)` }, { transform: `translate(${x}px,-18px)` }, { transform: `translate(${x}px,0)` }], 900, { delay: i * 80, fill: 'forwards' }); });
    (window.Sfx && !skip ? Sfx : {hit(){},crit(){},super(){},heal(){},death(){},win(){},lose(){},shoot(){}})[st.win ? 'win' : 'lose']();
    const t = spawn('endtitle ' + (st.win ? 'win' : 'lose'), stageRect().width / 2, stageRect().height * .38, st.win ? 'VICTORY' : 'DEFEAT');
    // stars like Hero Wars: 3 if nobody fell, 2 if half or more survived, else 1
    let starsEl = null;
    if (st.win) {
      const mine = st.units.filter(u => u.side === 'a'), alive = mine.filter(u => u.hp > 0).length;
      const n = alive === mine.length ? 3 : alive * 2 >= mine.length ? 2 : 1;
      starsEl = spawn('endstars', stageRect().width / 2, stageRect().height * .38 + 70, [0, 1, 2].map(i => `<i class="${i < n ? 'on' : ''}" style="--i:${i}">★</i>`).join(''));
      for (let i = 0; i < n; i++) setTimeout(() => window.Sfx && Sfx.coin(i * 3), 500 + i * 260);
    }
    await anim(t, [{ transform: 'translate(-50%,-50%) scale(2.2)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: .3 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }], st.win ? 1700 : 1300);
    t.remove(); starsEl && starsEl.remove();
  }
  $('#battle').classList.add('hidden');
  fx.innerHTML = ''; if (window.Sfx) Sfx.music('menu');
  return casts;
}
