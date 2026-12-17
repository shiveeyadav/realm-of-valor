// Adventure: the campaign played like Hero Wars' hero mode.
// You pick ONE hero. The hero runs to the right through the stage; enemies come at you in waves,
// the camera stops at each wave until you beat it, and boss stages end with a chieftain.
// Controls: ◀ ▶ (or A/D, arrows) move · ⚔ (J/Space) attack · ✦ (K) super when the bar is full · ⤴ (L/Shift) dash.
// With Auto on, the hero walks, attacks and fires the super by itself.
(function () {
  const $ = s => document.querySelector(s);
  const rnd = (a, b) => a + Math.random() * (b - a);
  const SX = () => window.Sfx || { hit() {}, crit() {}, shoot() {}, super() {}, heal() {}, death() {}, win() {}, lose() {}, coin() {} };
  const HEROKEYS = new Set(['arkos', 'bram', 'fen', 'goran', 'kesh', 'lyra', 'mirelle', 'oriel', 'sable', 'tor', 'wren', 'ysolde', 'zephra', 'ignar', 'nerith', 'gromm', 'aeris']);
  const artName = k => (HEROKEYS.has(k) ? 'hero_' : 'enemy_') + k;
  const RANGED_HERO = new Set(['archer', 'mage', 'healer', 'support']);
  const SIZE = { troll: 1.3, drake: 1.35, wolf: 1.05, imp: .92, goblin: .95 };
  let POSES = null;

  function overlay() {
    let el = $('#adv'); if (el) return el;
    document.body.insertAdjacentHTML('beforeend', `<div id="adv" class="overlay hidden" role="dialog" aria-label="Adventure">
      <div class="adv-stage" id="advStage"></div>
      <div class="adv-top"><span class="sname" id="advName"></span><div class="adv-prog"><i id="advProg"></i><span id="advWave"></span></div>
        <span class="adv-ctl"><button class="btn small" id="advAuto">Auto</button><button class="btn small" id="advSnd" aria-label="Sound">🔊</button><button class="btn small" id="advQuit">Retreat</button></span></div>
      <div class="adv-boss hidden" id="advBoss"><span id="advBossName"></span><i><b id="advBossHp"></b></i></div>
      <div class="adv-hero"><img id="advFace" alt=""><div><b id="advHeroName"></b><span class="php"><b id="advHp"></b></span><span class="pen"><b id="advEn"></b></span></div></div>
      <div class="adv-pad"><button class="ab mv" id="advL" aria-label="Move left">◀</button><button class="ab mv" id="advR" aria-label="Move right">▶</button></div>
      <div class="adv-act"><button class="ab dash" id="advDash" aria-label="Dash">⤴</button><button class="ab atk" id="advAtk" aria-label="Attack">⚔</button><button class="ab sk" id="advSk" aria-label="Super attack">✦<small id="advSkName"></small></button></div>
      <div class="adv-msg" id="advMsg"></div>
    </div>`);
    return $('#adv');
  }

  async function play(start) {
    const el = overlay(); el.classList.remove('hidden');
    const stageEl = $('#advStage'); stageEl.innerHTML = '';
    if (!POSES) POSES = await fetch('/art/pose/poses.json').then(r => r.json()).catch(() => ({}));
    const r0 = stageEl.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1), W = Math.round(r0.width * dpr), H = Math.round(r0.height * dpr);
    const narrow = r0.width < r0.height;
    const chapter = ((start.stage.chapter || 1) - 1) % 3 + 1;
    $('#advName').textContent = `${start.stage.chapter}-${start.stage.stage} · ${start.stage.chapterName}`;
    $('#advFace').src = `/art/face/${artName(start.hero.key)}.jpg`; $('#advHeroName').textContent = start.hero.name.split(' ')[0];
    $('#advSkName').textContent = start.hero.skill.name;
    let auto = localStorage.getItem('rov_advauto') === '1'; const paintAuto = () => { $('#advAuto').textContent = 'Auto: ' + (auto ? 'ON' : 'OFF'); $('#advAuto').classList.toggle('gold', auto); }; paintAuto();
    $('#advAuto').onclick = () => { auto = !auto; localStorage.setItem('rov_advauto', auto ? '1' : '0'); paintAuto(); };
    $('#advSnd').onclick = () => { if (window.Sfx) { const on = Sfx.toggle(); $('#advSnd').textContent = on ? '🔊' : '🔈'; } };
    if (window.Sfx) Sfx.music && Sfx.music('battle');

    return new Promise(resolve => {
      let result = null;
      class Run extends Phaser.Scene {
        constructor() { super('run'); }
        preload() {
          this.load.image('lv', `/art/lv${chapter}.jpg`);
          const keys = new Set([start.hero.key, ...start.waves.flat().map(e => e.key)]);
          for (const k of keys) {
            this.load.image('cut_' + k, `/art/cut/${artName(k)}.webp`);
            for (const p of ['windup', 'strike', 'cast', 'hurt', 'walk1', 'walk2']) if (POSES[k] && POSES[k][p]) this.load.image(`pose_${k}_${p}`, `/art/pose/${k}_${p}.webp`);
          }
        }
        create() { setup(this); }
        update(t, dt) { tick(this, Math.min(50, dt)); }
      }
      const game = new Phaser.Game({ type: Phaser.AUTO, parent: stageEl, width: W, height: H, transparent: false, backgroundColor: '#1a1424', scene: Run,
        scale: { mode: Phaser.Scale.NONE }, render: { antialias: true }, audio: { noAudio: true }, banner: false });
      game.canvas && (game.canvas.style.width = '100%');
      game.events.once('ready', () => { game.canvas.style.width = '100%'; game.canvas.style.height = '100%'; });

      // ---------- state ----------
      let S, cam, heroE, ents = [], waveIdx = -1, waveX = [], kills = 0, total = start.waves.reduce((n, w) => n + w.length, 0);
      let freeze = 0, input = { l: false, r: false }, ended = false, worldLen, groundY, BW, segment, nextWaveX, endX, slow = 1;
      const keys = {};

      function setup(scene) {
        S = scene; cam = S.cameras.main;
        groundY = H * (narrow ? .74 : .83); BW = Math.min(H * (narrow ? .27 : .42), W * (narrow ? .46 : .26));
        segment = Math.max(W * 1.05, BW * 6); worldLen = segment * (start.waves.length + 1) + W;
        // textures for effects
        const g = S.make.graphics({ x: 0, y: 0, add: false });
        g.fillStyle(0xffffff, 1); g.fillCircle(16, 16, 16); g.generateTexture('dot', 32, 32); g.clear();
        g.lineStyle(6, 0xffffff, 1); g.strokeCircle(64, 64, 58); g.generateTexture('ring', 128, 128); g.clear();
        g.fillStyle(0xffffff, 1); g.fillRect(0, 0, 64, 6); g.generateTexture('streak', 64, 6); g.destroy();
        // scrolling level: the painting repeated, every second copy mirrored so the seams match
        const src = S.textures.get('lv').getSourceImage(), sc = H / src.height * 1.0, tw = src.width * sc;
        for (let i = 0, x = 0; x < worldLen + tw; i++, x += tw) S.add.image(x, 0, 'lv').setOrigin(0, 0).setScale(sc).setFlipX(i % 2 === 1).setDepth(-100);
        // soft vignette at the bottom so the HUD reads well
        const vg = S.add.graphics().setScrollFactor(0).setDepth(9000); vg.fillGradientStyle(0, 0, 0, 0, 0, 0, .55, .55); vg.fillRect(0, H * .82, W, H * .18);
        cam.setBounds(0, 0, worldLen, H);
        heroE = make(start.hero, 'a', W * .18, groundY);
        heroE.energy = 0; heroE.dashCd = 0; heroE.shield = 0; heroE.buff = 0;
        waveX = start.waves.map((w, i) => segment * (i + 1));
        nextWaveX = waveX[0] - W * .45; endX = worldLen - W * .35;
        cam.startFollow(heroE.c, true, .09, .09, -W * (narrow ? .12 : .18), 0);
        bindInput();
        banner(start.stage.boss ? 'BOSS STAGE' : 'GO!', '#ffe27a');
        updateHud();
      }

      // ---------- fighters ----------
      function make(d, side, x, y) {
        const k = d.key, bw = BW * (SIZE[k] || 1) * (d.boss ? 1.5 : 1), c = S.add.container(x, y).setDepth(y);
        const sh = S.add.ellipse(0, 0, bw * .55, bw * .12, 0x000000, .45);
        const body = S.add.container(0, 0);
        const img = S.add.image(0, 0, 'cut_' + k).setOrigin(.5, 1).setDisplaySize(bw, bw);
        const pose = S.add.image(0, 0, 'cut_' + k).setOrigin(0, 0).setVisible(false);
        body.add([img, pose]); c.add([sh, body]);
        const bar = S.add.graphics(); c.add(bar);
        const e = { d, k, side, c, body, img, pose, bar, bw, x, y, hp: d.hp, maxHp: d.hp, atk: d.atk, armor: d.armor, speed: d.speed || 100, face: side === 'a' ? 1 : -1,
          state: 'idle', cd: rnd(300, 900), ranged: side === 'a' ? RANGED_HERO.has(d.role) : !!d.ranged, boss: !!d.boss, walkT: 0, wf: 0, kb: 0, busyUntil: 0, dead: false };
        e.range = e.ranged ? (narrow ? W * .45 : W * .3) : bw * .86;
        // enemies are painted facing left, heroes facing right
        e.baseFlip = side === 'a' ? false : true; e.flipFor = f => side === 'a' ? f < 0 : f > 0;
        setFlip(e);
        return e;
      }
      function setFlip(e) { const fl = e.flipFor(e.face); e.img.setFlipX(fl); if (e.pose.visible) e.pose.setFlipX(fl); e.fl = fl; }
      function setPose(e, p) {
        const m = p && POSES[e.k] && POSES[e.k][p];
        if (!m || !S.textures.exists(`pose_${e.k}_${p}`)) { e.pose.setVisible(false); e.img.setVisible(true); e.posed = null; return; }
        const bw = e.bw, L = e.fl ? 100 - m.l - m.w : m.l;
        e.pose.setTexture(`pose_${e.k}_${p}`).setFlipX(e.fl).setPosition(-bw / 2 + bw * L / 100, -bw + bw * m.t / 100).setDisplaySize(bw * m.w / 100, bw * m.h / 100).setVisible(true);
        e.img.setVisible(false); e.posed = p;
      }
      function drawBar(e) {
        const b = e.bar; b.clear(); if (e.dead || e.boss) return;
        const w = e.bw * .5, x = -w / 2, y = -e.bw * .98;
        b.fillStyle(0x000000, .75).fillRoundedRect(x - 2, y - 2, w + 4, 9, 3);
        b.fillStyle(e.side === 'a' ? 0x4ad05a : 0xe0402a, 1).fillRoundedRect(x, y, Math.max(0, w * e.hp / e.maxHp), 5, 2);
      }

      // ---------- input ----------
      function bindInput() {
        const hold = (id, k) => { const b = $(id); const on = ev => { ev.preventDefault(); input[k] = true; }, off = () => { input[k] = false; };
          b.onpointerdown = on; b.onpointerup = b.onpointerleave = b.onpointercancel = off; };
        hold('#advL', 'l'); hold('#advR', 'r');
        $('#advAtk').onpointerdown = ev => { ev.preventDefault(); attack(heroE, true); };
        $('#advSk').onpointerdown = ev => { ev.preventDefault(); superAtk(); };
        $('#advDash').onpointerdown = ev => { ev.preventDefault(); dash(); };
        $('#advQuit').onclick = () => { if (!ended && confirm('Retreat? You keep a little gold for the enemies you beat.')) finish(false); };
        S.input.keyboard.on('keydown', ev => { const c = ev.code;
          if (c === 'ArrowLeft' || c === 'KeyA') input.l = true; if (c === 'ArrowRight' || c === 'KeyD') input.r = true;
          if (c === 'Space' || c === 'KeyJ') attack(heroE, true); if (c === 'KeyK') superAtk(); if (c === 'KeyL' || c === 'ShiftLeft' || c === 'ShiftRight') dash(); });
        S.input.keyboard.on('keyup', ev => { const c = ev.code; if (c === 'ArrowLeft' || c === 'KeyA') input.l = false; if (c === 'ArrowRight' || c === 'KeyD') input.r = false; });
      }

      // ---------- the loop ----------
      function tick(scene, dt) {
        if (!heroE || ended) return;
        if (freeze > 0) { freeze -= dt; return; }
        dt *= slow;
        const h = heroE; let alive = ents.filter(e => !e.dead);
        // spawn the next wave when the hero gets close
        if (waveIdx + 1 < start.waves.length && h.x > nextWaveX && !alive.length) { spawnWave(++waveIdx); alive = ents.filter(e => !e.dead); }
        // hero: move by input, or by itself on Auto / when the field is clear
        const front = alive.filter(e => e.x > h.x - h.bw).sort((a, b) => a.x - b.x)[0];
        let mv = (input.r ? 1 : 0) - (input.l ? 1 : 0);
        if (!mv && !h.dead && h.state !== 'attack' && h.state !== 'cast') {
          if (!alive.length) mv = h.x < endX ? 1 : 0; // the hero keeps running through the stage by itself
          else if (auto && front && Math.abs(front.x - h.x) > h.range * .92) mv = Math.sign(front.x - h.x);
        }
        const blocking = alive.length ? Math.min(...alive.map(e => e.x)) - (h.ranged ? h.bw * .8 : h.bw * .72) : Infinity;
        if (h.state !== 'attack' && h.state !== 'cast' && !h.dead && mv) {
          h.face = mv; setFlip(h);
          const v = W * (alive.length ? .28 : .36) / 1000 * dt;
          h.x = Math.max(W * .06, Math.min(worldLen - W * .05, Math.min(blocking, h.x + mv * v)));
          walk(h, dt);
        } else if (h.state === 'walk') { h.state = 'idle'; setPose(h, null); }
        if (alive.length) { const t = front || alive[0]; if (h.state !== 'attack' && !mv) { h.face = Math.sign(t.x - h.x) || 1; setFlip(h); } }
        // auto attack when in range (also without Auto, like Hero Wars' auto-fight on contact)
        h.cd -= dt; h.dashCd -= dt; if (h.buff > 0) h.buff -= dt; if (h.shield > 0) h.shieldT -= dt; if (h.shieldT <= 0) h.shield = 0;
        if (front && Math.abs(front.x - h.x) <= h.range && h.cd <= 0) attack(h);
        if (auto && h.energy >= 100 && alive.length) superAtk();
        if (!alive.length && h.hp < h.maxHp && !h.dead) h.hp = Math.min(h.maxHp, h.hp + h.maxHp * .04 * dt / 1000);
        // enemies
        for (const e of alive) {
          e.cd -= dt;
          if (e.state === 'attack' || e.state === 'hurt') { idleBob(e, dt); continue; }
          const dist = e.x - h.x, want = e.ranged ? e.range : e.bw * .46 + h.bw * .34;
          if (Math.abs(dist) > want && !h.dead) { e.face = -Math.sign(dist); setFlip(e); e.x -= Math.sign(dist) * W * (.16 + e.speed / 1200) / 1000 * dt; walk(e, dt); }
          else { if (e.state === 'walk') { e.state = 'idle'; setPose(e, null); } e.face = -Math.sign(dist) || -1; setFlip(e); idleBob(e, dt); if (e.cd <= 0 && !h.dead) attack(e); }
        }
        // keep enemies from stacking on one spot
        alive.sort((a, b) => a.x - b.x); for (let i = 1; i < alive.length; i++) if (alive[i].x - alive[i - 1].x < alive[i].bw * .3) alive[i].x = alive[i - 1].x + alive[i].bw * .3;
        if (h.state === 'idle') idleBob(h, dt);
        for (const e of [h, ...ents]) { e.c.x = e.x + e.kb; e.kb *= .85; e.c.setDepth(e.y + (e === h ? 1 : 0)); drawBar(e); }
        // stage cleared: walk out to the right
        if (!ents.some(e => !e.dead) && waveIdx === start.waves.length - 1 && !ended) {
          if (!h.clearShown) { h.clearShown = true; banner('STAGE CLEAR!', '#8affc8'); }
          if (h.x >= endX - 4) finish(true);
        }
        updateHud();
      }
      function walk(e, dt) {
        e.state = 'walk'; e.walkT += dt;
        if (e.walkT > 140) { e.walkT = 0; e.wf ^= 1; setPose(e, e.wf ? 'walk1' : 'walk2'); }
        e.body.y = -Math.abs(Math.sin(S.time.now / 120)) * e.bw * .03; e.body.angle = e.face * 2;
      }
      function idleBob(e, dt) { e.body.y = Math.sin(S.time.now / 300 + e.x) * e.bw * .008; e.body.angle *= .8; e.body.scaleY = 1 + Math.sin(S.time.now / 300 + e.x) * .012; }

      function spawnWave(i) {
        const list = start.waves[i], baseX = Math.max(heroE.x + W * .75, waveX[i]);
        list.forEach((d, j) => { const e = make(d, 'e', baseX + j * BW * .55 + (d.ranged ? BW * .6 : 0), groundY + (j % 2 ? -1 : 1) * H * .025 * (j % 3)); e.c.setAlpha(0); S.tweens.add({ targets: e.c, alpha: 1, duration: 300 }); ents.push(e); });
        nextWaveX = (waveX[i + 1] || endX) - W * .45;
        const boss = list.find(e => e.boss);
        if (boss) { $('#advBoss').classList.remove('hidden'); $('#advBossName').textContent = boss.name; banner(boss.name.toUpperCase(), '#ff8a6a'); cam.shake(400, .006); }
        else banner(i === start.waves.length - 1 ? 'FINAL WAVE' : `WAVE ${i + 1}`, '#ffe27a');
      }

      // ---------- combat ----------
      function attack(e, manual) {
        if (e.dead || ended && e === heroE) return;
        if (e.state === 'attack' || e.state === 'cast' || e.cd > (manual ? 250 : 0)) return;
        const h = heroE, foes = e.side === 'a' ? ents.filter(x => !x.dead) : [h];
        const t = foes.sort((a, b) => Math.abs(a.x - e.x) - Math.abs(b.x - e.x))[0];
        if (!t || Math.abs(t.x - e.x) > e.range * (manual ? 1.25 : 1)) { if (manual) swingAir(e); return; }
        e.state = 'attack'; e.cd = (e.side === 'a' ? 820 : 1350) * 100 / Math.max(60, e.speed);
        e.face = Math.sign(t.x - e.x) || e.face; setFlip(e);
        setPose(e, 'windup');
        S.tweens.add({ targets: e, kb: -e.face * e.bw * .06, duration: 160 });
        S.time.delayedCall(e.side === 'a' ? 170 : 300, () => {
          if (e.dead) return; setPose(e, 'strike');
          if (!e.ranged) { S.tweens.add({ targets: e, kb: e.face * e.bw * .16, duration: 90, yoyo: true }); trail(e); slashFx(t, e.face, e.side === 'a' ? 0xfff2c0 : 0xffb0a0); hit(e, t, 1); }
          else shoot(e, t, () => hit(e, t, 1));
          S.time.delayedCall(230, () => { if (!e.dead) { e.state = 'idle'; setPose(e, null); } });
        });
      }
      function swingAir(e) { if (e.state !== 'idle' && e.state !== 'walk') return; e.state = 'attack'; e.cd = 400; setPose(e, 'strike'); trail(e); S.time.delayedCall(220, () => { e.state = 'idle'; setPose(e, null); }); }
      function hit(src, t, mult, o = {}) {
        if (t.dead) return;
        const crit = Math.random() < (o.crit ?? .12), atk = src.atk * (1 + (src.buff > 0 ? .5 : 0));
        let dmg = Math.max(1, Math.round(atk * mult * (100 / (100 + t.armor)) * rnd(.9, 1.1) * (crit ? 1.6 : 1)));
        if (t === heroE && heroE.invuln) { num(t, 'DODGE', '#cfefff', 26); return; }
        if (t === heroE && heroE.shield > 0) { const ab = Math.min(heroE.shield, dmg); heroE.shield -= ab; dmg -= ab; if (ab) num(t, 'BLOCK', '#bcd0ff', 24); if (!dmg) return; }
        t.hp = Math.max(0, t.hp - dmg);
        num(t, (crit ? '' : '-') + dmg, crit ? '#ffe14a' : t.side === 'a' ? '#ff8a7a' : '#ffffff', crit ? 46 : 32, crit);
        if (src === heroE) heroE.energy = Math.min(100, heroE.energy + (o.noEnergy ? 0 : 12)); if (t === heroE) heroE.energy = Math.min(100, heroE.energy + 5);
        flash(t); burst(t.x + t.kb, t.y - t.bw * .45, crit ? 18 : 10, crit ? 0xffd24a : 0xffffff);
        t.kb += src.face * t.bw * (crit ? .22 : .1) * (t.boss ? .4 : 1);
        if (t.state !== 'attack' && !t.boss) { t.state = 'hurt'; setPose(t, 'hurt'); S.time.delayedCall(220, () => { if (!t.dead && t.state === 'hurt') { t.state = 'idle'; setPose(t, null); } }); }
        if (crit || o.big) { cam.shake(160, .006); freeze = 70; SX().crit(); } else { freeze = 35; SX().hit(); }
        if (t.boss) $('#advBossHp').style.width = (100 * t.hp / t.maxHp) + '%';
        if (t.hp <= 0) die(t);
      }
      function die(t) {
        t.dead = true; t.state = 'dead'; setPose(t, 'hurt'); SX().death();
        if (t === heroE) { S.tweens.add({ targets: t.body, angle: -70, alpha: .4, duration: 600 }); banner('DEFEAT', '#ff6a5a'); S.time.delayedCall(1600, () => finish(false)); return; }
        kills++;
        S.tweens.add({ targets: t.c, alpha: 0, y: t.y + 6, duration: 520, delay: 200, onComplete: () => t.c.destroy() });
        S.tweens.add({ targets: t.body, angle: t.face * 75, duration: 380, ease: 'Quad.easeIn' });
        burst(t.x, t.y - t.bw * .3, 16, 0xd8c8a0); loot(t);
        if (t.boss) { $('#advBoss').classList.add('hidden'); cam.flash(300, 255, 230, 160); }
      }
      function superAtk() {
        const h = heroE; if (h.dead || h.energy < 100 || h.state === 'cast' || ended) return;
        h.energy = 0; h.state = 'cast'; setPose(h, 'cast'); SX().super();
        const col = Phaser.Display.Color.HexStringToColor(h.d.color || '#ffd24a').color, sk = h.d.skill, foes = ents.filter(e => !e.dead);
        slow = .35; S.time.delayedCall(450, () => { slow = 1; });
        cam.zoomTo(1.12, 250, 'Sine.easeOut'); S.time.delayedCall(700, () => cam.zoomTo(1, 400));
        banner(sk.name.toUpperCase(), h.d.color || '#ffe27a', true);
        ring(h.x, h.y - h.bw * .4, col, h.bw * 2.4); burst(h.x, h.y - h.bw * .5, 30, col);
        S.time.delayedCall(380, () => {
          const t = sk.type, near = foes.filter(e => Math.abs(e.x - h.x) < W * .7);
          if (t === 'heal_team' || t === 'heal' || t === 'heal_one') { const amt = Math.round(h.maxHp * .35); h.hp = Math.min(h.maxHp, h.hp + amt); num(h, '+' + amt, '#7aff8a', 40); SX().heal(); near.forEach(e => hit(h, e, .9, { noEnergy: true })); }
          else if (/shield/.test(t)) { h.shield = Math.round(h.maxHp * .35); h.shieldT = 6000; num(h, 'SHIELD', '#bcd8ff', 34); near.forEach(e => hit(h, e, 1.1, { noEnergy: true })); }
          else if (t === 'snipe') { const e = near.sort((a, b) => b.hp - a.hp)[0] || foes[0]; if (e) { beam(h, e, col); hit(h, e, sk.power * 1.6, { big: true, crit: .5, noEnergy: true }); } }
          else if (/buff/.test(t)) { h.buff = 6000; num(h, 'POWER UP', '#ffb04a', 34); near.forEach(e => hit(h, e, 1, { noEnergy: true })); }
          else { cam.flash(220, 255, 240, 200); near.forEach((e, i) => S.time.delayedCall(i * 70, () => { ring(e.x, e.y - e.bw * .3, col, e.bw * 1.4); hit(h, e, Math.max(1.4, sk.power * 1.3), { big: true, noEnergy: true }); })); }
          cam.shake(320, .012);
          S.time.delayedCall(300, () => { if (!h.dead) { h.state = 'idle'; setPose(h, null); } });
        });
      }
      function dash() {
        const h = heroE; if (h.dead || h.dashCd > 0 || ended) return;
        h.dashCd = 2200; h.invuln = true; trail(h, 6);
        const alive = ents.filter(e => !e.dead), dir = input.l ? -1 : 1;
        const block = alive.length && dir > 0 ? Math.min(...alive.map(e => e.x)) - h.bw * .3 : Infinity;
        const to = Math.max(W * .06, Math.min(block, h.x + dir * h.bw * .9));
        S.tweens.add({ targets: h, x: to, duration: 180, ease: 'Cubic.easeOut' }); S.time.delayedCall(380, () => { h.invuln = false; });
      }

      // ---------- effects ----------
      function flash(e) { const im = e.posed ? e.pose : e.img; im.setTintFill(0xffffff); S.time.delayedCall(70, () => { e.img.clearTint(); e.pose.clearTint(); }); }
      function burst(x, y, n, tint) {
        const p = S.add.particles(0, 0, 'dot', { speed: { min: 80, max: 320 }, lifespan: { min: 200, max: 520 }, scale: { start: .35 * BW / 300, end: 0 }, tint, blendMode: 'ADD', emitting: false });
        p.setDepth(9500); p.explode(n, x, y); S.time.delayedCall(700, () => p.destroy());
      }
      function ring(x, y, tint, size) { const r = S.add.image(x, y, 'ring').setTint(tint).setBlendMode('ADD').setDepth(9400).setScale(.1); S.tweens.add({ targets: r, scale: size / 128, alpha: 0, duration: 480, ease: 'Cubic.easeOut', onComplete: () => r.destroy() }); }
      function slashFx(t, face, tint) {
        const s = S.add.graphics().setDepth(9450).setBlendMode('ADD'), x = t.x + t.kb, y = t.y - t.bw * .45, r = t.bw * .38;
        s.lineStyle(Math.max(4, t.bw * .05), tint, 1); s.beginPath(); s.arc(x - face * r * .3, y, r, face > 0 ? -1.2 : Math.PI - 1.9, face > 0 ? 1.9 : Math.PI + 1.2); s.strokePath();
        S.tweens.add({ targets: s, alpha: 0, duration: 220, onComplete: () => s.destroy() });
      }
      function trail(e, n = 3) { for (let i = 0; i < n; i++) S.time.delayedCall(i * 40, () => { if (!e.c.active) return; const src = e.posed ? e.pose : e.img; const g = S.add.image(e.c.x + src.x, e.c.y + src.y, src.texture.key).setOrigin(src.originX, src.originY).setDisplaySize(src.displayWidth, src.displayHeight).setFlipX(src.flipX).setTintFill(0xaad8ff).setAlpha(.35).setBlendMode('ADD').setDepth(e.c.depth - 1); S.tweens.add({ targets: g, alpha: 0, duration: 260, onComplete: () => g.destroy() }); }); }
      function shoot(e, t, done) {
        SX().shoot(); const col = Phaser.Display.Color.HexStringToColor(e.d.color || '#ffffff').color;
        const o = S.add.image(e.x + e.face * e.bw * .3, e.y - e.bw * .5, e.d.role === 'archer' ? 'streak' : 'dot').setTint(col).setBlendMode('ADD').setDepth(9300).setScale(e.d.role === 'archer' ? BW / 250 : BW / 180);
        const tr = S.add.particles(0, 0, 'dot', { follow: o, frequency: 16, lifespan: 260, scale: { start: BW / 600, end: 0 }, tint: col, blendMode: 'ADD' }).setDepth(9290);
        S.tweens.add({ targets: o, x: t.x, y: t.y - t.bw * .45, duration: 260, ease: 'Quad.easeIn', onComplete: () => { o.destroy(); tr.stop(); S.time.delayedCall(300, () => tr.destroy()); burst(t.x, t.y - t.bw * .45, 8, col); done(); } });
      }
      function beam(a, b, col) { const g = S.add.graphics().setDepth(9450).setBlendMode('ADD'); g.lineStyle(BW * .08, col, 1).lineBetween(a.x, a.y - a.bw * .5, b.x, b.y - b.bw * .45); g.lineStyle(BW * .03, 0xffffff, 1).lineBetween(a.x, a.y - a.bw * .5, b.x, b.y - b.bw * .45); S.tweens.add({ targets: g, alpha: 0, duration: 380, onComplete: () => g.destroy() }); }
      function num(e, txt, color, size, crit) {
        const t = S.add.text(e.x + e.kb + rnd(-12, 12), e.y - e.bw * 1.02, txt, { fontFamily: 'Nunito, "Arial Black", sans-serif', fontStyle: '900', fontSize: Math.round(size * BW / 260) + 'px', color, stroke: '#000', strokeThickness: Math.max(4, BW / 45) }).setOrigin(.5).setDepth(9600).setScale(.4);
        S.tweens.add({ targets: t, scale: crit ? 1.3 : 1, duration: 140, ease: 'Back.easeOut' }); S.tweens.add({ targets: t, y: t.y - BW * .4, alpha: 0, duration: 750, delay: 260, onComplete: () => t.destroy() });
      }
      function loot(t) {
        for (let i = 0; i < (t.boss ? 12 : 4); i++) {
          const c = S.add.image(t.x, t.y - t.bw * .4, 'dot').setTint(i % 4 === 3 ? 0x9ff0ff : 0xffcc33).setScale(BW / 900).setDepth(9400);
          const gx = t.x + rnd(-1, 1) * t.bw * .6;
          S.tweens.add({ targets: c, x: gx, duration: 500 }); S.tweens.add({ targets: c, y: t.y - rnd(.6, 1) * t.bw * .6, duration: 220, ease: 'Quad.easeOut', yoyo: false, onComplete: () => S.tweens.add({ targets: c, y: t.y - 4, duration: 280, ease: 'Bounce.easeOut', onComplete: () => S.time.delayedCall(250 + i * 60, () => {
            const p = cam.worldView; S.tweens.add({ targets: c, x: p.x + p.width * .9, y: p.y + p.height * .05, duration: 480, ease: 'Cubic.easeIn', onComplete: () => { c.destroy(); if (!i) SX().coin(1); } }); }) }) });
        }
      }
      function banner(text, color, small) {
        const m = $('#advMsg'); m.innerHTML = `<b style="color:${color}">${text}</b>`; m.className = 'adv-msg on' + (small ? ' small' : '');
        clearTimeout(m._t); m._t = setTimeout(() => { m.className = 'adv-msg'; }, small ? 900 : 1300);
      }
      function updateHud() {
        const h = heroE; $('#advHp').style.width = (100 * h.hp / h.maxHp) + '%'; $('#advEn').style.width = h.energy + '%';
        $('#advSk').classList.toggle('ready', h.energy >= 100); $('#advDash').classList.toggle('cool', h.dashCd > 0);
        $('#advProg').style.width = Math.min(100, 100 * h.x / endX) + '%'; $('#advWave').textContent = `Wave ${Math.max(1, waveIdx + 1)}/${start.waves.length} · ${kills}/${total}`;
      }
      async function finish(win) {
        if (ended) return; ended = true; if (win) { SX().win(); } else SX().lose();
        result = { win, kills };
        setTimeout(() => { game.destroy(true); el.classList.add('hidden'); $('#advBoss').classList.add('hidden'); if (window.Sfx && Sfx.music) Sfx.music('menu'); resolve(result); }, win ? 900 : 300);
      }
    });
  }
  window.RovAdventure = { play };
})();
