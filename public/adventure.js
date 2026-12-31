// Adventure: the campaign played like Hero Wars.
// The story starts with ONE hero (the one you pick); more heroes join your party as you clear stages (up to 5).
// The party runs to the right through the level; enemies come at you in waves; boss stages end with a chieftain.
// You steer the lead hero: ◀ ▶ (A/D, arrows) move · ⚔ (Space/J) attack · ✦ (K) super · ⤴ (Shift/L) dash.
// Party members fight by themselves; tap a glowing portrait (or keys 1–5) to fire that hero's super, or turn on Auto.
(function () {
  const $ = s => document.querySelector(s);
  const rnd = (a, b) => a + Math.random() * (b - a);
  const sfx = (k, ...a) => { try { const s = window.Sfx; s && s[k] && s[k](...a); } catch (_) {} };
  const HEROKEYS = new Set(['arkos', 'bram', 'fen', 'goran', 'kesh', 'lyra', 'mirelle', 'oriel', 'sable', 'tor', 'wren', 'ysolde', 'zephra', 'ignar', 'nerith', 'gromm', 'aeris', 'kira', 'bjorn', 'zahra', 'amun', 'marina', 'thalos']);
  const artName = k => (HEROKEYS.has(String(k).split('-')[0]) ? 'hero_' : 'enemy_') + k;
  const RANGED_HERO = new Set(['archer', 'mage', 'healer', 'support']);
  // what each fighter hits with: picks the impact sound and how a clash looks
  const KIND = d => { const r = d.role, k = String(d.key || ''); if (r === 'archer') return 'arrow'; if (r === 'mage' || r === 'healer' || r === 'support') return 'magic'; if (r === 'tank' || r === 'titan') return 'blunt';
    if (/wolf|drake|scorpion|kraken/.test(k)) return 'claw'; if (/troll|yeti/.test(k)) return 'blunt'; if (/shaman|imp|wraith|naga/.test(k)) return 'magic'; return 'blade'; };
  const METAL = new Set(['blade', 'blunt']);
  const SIZE = { troll: 1.3, drake: 1.35, wolf: 1.08, imp: .95, goblin: .98, yeti: 1.3, kraken: 1.4, scorpion: 1.12 };
  const hex = c => Phaser.Display.Color.HexStringToColor(c || '#ffd24a').color;
  let POSES = null;

  function overlay() {
    let el = $('#adv'); if (el) return el;
    document.body.insertAdjacentHTML('beforeend', `<div id="adv" class="overlay hidden" role="dialog" aria-label="Adventure">
      <div class="adv-stage" id="advStage"></div>
      <div class="adv-top"><span class="sname" id="advName"></span><div class="adv-prog"><i id="advProg"></i><span id="advWave"></span></div>
        <span class="adv-ctl"><button class="btn small" id="advSpd" aria-label="Game speed">×1</button><button class="btn small" id="advAuto">Auto</button><button class="btn small" id="advSnd" aria-label="Sound">🔊</button><button class="btn small" id="advQuit">Retreat</button></span></div>
      <div class="adv-boss hidden" id="advBoss"><span id="advBossName"></span><i><b id="advBossHp"></b></i></div>
      <div class="adv-party" id="advParty"></div>
      <div class="adv-pad"><button class="ab mv" id="advL" aria-label="Move left">◀</button><button class="ab mv" id="advR" aria-label="Move right">▶</button></div>
      <div class="adv-act"><button class="ab dash" id="advDash" aria-label="Dash">⤴</button><button class="ab atk" id="advAtk" aria-label="Attack">⚔</button><button class="ab sk" id="advSk" aria-label="Super attack">✦<small id="advSkName"></small></button></div>
      <div class="adv-msg" id="advMsg"></div>
    </div>`);
    return $('#adv');
  }

  async function play(start) {
    const party = start.heroes && start.heroes.length ? start.heroes : [start.hero];
    const el = overlay(); el.classList.remove('hidden');
    const stageEl = $('#advStage'); stageEl.innerHTML = '';
    if (!POSES) POSES = await fetch('/art/pose/poses.json').then(r => r.json()).catch(() => ({}));
    const r0 = stageEl.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1), W = Math.round(r0.width * dpr), H = Math.round(r0.height * dpr);
    const narrow = r0.width < r0.height;
    const chapter = start.stage.art || ((start.stage.chapter || 1) - 1) % 6 + 1, ak = k => window.RovSkin ? RovSkin.key(k, chapter) : k; // the chapter's costume when there is one
    $('#advName').textContent = `${start.stage.chapter}-${start.stage.stage} · ${start.stage.chapterName}`;
    $('#advParty').innerHTML = party.map((h, i) => `<button class="pp" data-i="${i}" aria-label="${h.name}: super attack"><img src="/art/face/${artName(ak(h.key))}.jpg" alt=""><span class="php"><b></b></span><span class="pen"><b></b></span><small>${h.name.split(' ')[0]}</small></button>`).join('');
    let auto = localStorage.getItem('rov_advauto') === '1'; const paintAuto = () => { $('#advAuto').textContent = 'Auto: ' + (auto ? 'ON' : 'OFF'); $('#advAuto').classList.toggle('gold', auto); }; paintAuto();
    $('#advAuto').onclick = () => { auto = !auto; localStorage.setItem('rov_advauto', auto ? '1' : '0'); paintAuto(); };
    // game speed: x1, x1.5, x2, x3 (the whole fight runs faster: movement, attacks, effects)
    const SPEEDS = [1, 1.5, 2, 3]; let gsp = SPEEDS.includes(+localStorage.getItem('rov_advspd')) ? +localStorage.getItem('rov_advspd') : 1; window.__advSpeed = gsp;
    const paintSpd = () => { $('#advSpd').textContent = '×' + gsp; $('#advSpd').classList.toggle('gold', gsp > 1); window.__advSpeed = gsp; const sc = window.__advScene; if (sc) { sc.tweens.timeScale = gsp; sc.time.timeScale = gsp; } }; paintSpd();
    $('#advSpd').onclick = () => { gsp = SPEEDS[(SPEEDS.indexOf(gsp) + 1) % SPEEDS.length]; localStorage.setItem('rov_advspd', String(gsp)); paintSpd(); };
    $('#advSnd').onclick = () => { if (window.Sfx) { const on = Sfx.toggle(); $('#advSnd').textContent = on ? '🔊' : '🔈'; } };
    sfx('music', 'battle');

    return new Promise(resolve => {
      class Run extends Phaser.Scene {
        constructor() { super('run'); }
        preload() {
          this.load.image('lv', `/art/lv${chapter}.jpg`);
          const keys = new Set([...party.map(h => ak(h.key)), ...start.waves.flat().map(e => e.key)]);
          for (const k of keys) {
            this.load.image('cut_' + k, `/art/cut/${artName(k)}.webp`);
            for (const p of ['windup', 'strike', 'cast', 'hurt', 'walk1', 'walk2']) if (POSES[k] && POSES[k][p]) this.load.image(`pose_${k}_${p}`, `/art/pose/${k}_${p}.webp`);
          }
        }
        create() { window.__advScene = this; this.tweens.timeScale = this.time.timeScale = window.__advSpeed || 1; setup(this); }
        update(t, dt) { tick(Math.min(50, dt) * (window.__advSpeed || 1)); }
      }
      const game = new Phaser.Game({ type: Phaser.AUTO, parent: stageEl, width: W, height: H, backgroundColor: '#1a1424', scene: Run,
        scale: { mode: Phaser.Scale.NONE }, render: { antialias: true }, audio: { noAudio: true }, banner: false });
      game.events.once('ready', () => { game.canvas.style.width = '100%'; game.canvas.style.height = '100%'; });

      let S, cam, allies = [], ents = [], waveIdx = -1, waveX = [], kills = 0, total = start.waves.reduce((n, w) => n + w.length, 0);
      let freeze = 0, input = { l: false, r: false }, ended = false, worldLen, groundY, BW, segment, nextWaveX, endX, slow = 1, dark, followed = null;
      const lead = () => allies.find(a => !a.dead);

      function setup(scene) {
        S = scene; cam = S.cameras.main;
        groundY = H * (narrow ? .74 : .83);
        BW = Math.min(H * (narrow ? .27 : .42), W * (narrow ? .46 : .26)) * (party.length > 3 ? .86 : party.length > 1 ? .93 : 1);
        segment = Math.max(W * 1.05, BW * 6); worldLen = segment * (start.waves.length + 1) + W;
        const g = S.make.graphics({ x: 0, y: 0, add: false });
        g.fillStyle(0xffffff, 1); g.fillCircle(16, 16, 16); g.generateTexture('dot', 32, 32); g.clear();
        g.lineStyle(6, 0xffffff, 1); g.strokeCircle(64, 64, 58); g.generateTexture('ring', 128, 128); g.clear();
        g.fillStyle(0xffffff, 1); g.fillRect(0, 0, 64, 6); g.generateTexture('streak', 64, 6); g.clear();
        g.fillStyle(0xffffff, 1); g.fillPoints([{ x: 64, y: 0 }, { x: 74, y: 54 }, { x: 128, y: 64 }, { x: 74, y: 74 }, { x: 64, y: 128 }, { x: 54, y: 74 }, { x: 0, y: 64 }, { x: 54, y: 54 }], true); g.generateTexture('star4', 128, 128); g.clear();
        for (let i = 12; i > 0; i--) { g.fillStyle(0xffffff, .09); g.fillCircle(64, 64, i * 5.3); } g.generateTexture('glow', 128, 128); g.destroy();
        // the level art has its dirt path starting ~80% down: line the image up so the heroes' feet stand ON that path
        // (on phones the ground sits higher on screen, so the art slides up and the strip below is filled with the same soil)
        const src = S.textures.get('lv').getSourceImage(), sc = H / src.height, tw = src.width * sc, FEET = .885, y0 = Math.min(0, groundY - FEET * H);
        for (let i = 0, x = 0; x < worldLen + tw; i++, x += tw) S.add.image(x, y0, 'lv').setOrigin(0, 0).setScale(sc).setFlipX(i % 2 === 1).setDepth(-100);
        if (y0 < 0) { const px = S.textures.getPixel(Math.floor(src.width / 2), src.height - 3, 'lv'), soil = px ? px.color : 0x2a1a24;
          S.add.rectangle(0, H + y0 - 1, worldLen + tw, -y0 + 2, soil, 1).setOrigin(0, 0).setDepth(-100); }
        const vg = S.add.graphics().setScrollFactor(0).setDepth(9000); vg.fillGradientStyle(0, 0, 0, 0, 0, 0, .55, .55); vg.fillRect(0, H * .82, W, H * .18);
        dark = S.add.rectangle(0, 0, W, H, 0x05030a, 1).setOrigin(0).setScrollFactor(0).setDepth(8000).setAlpha(0);
        cam.setBounds(0, 0, worldLen, H);
        party.forEach((d, i) => { const a = make(d, 'a', W * .2 - i * BW * .42, groundY + (i % 2 ? -1 : 1) * H * .018 * Math.ceil(i / 2)); a.energy = i ? 20 : 0; a.shield = 0; a.shieldT = 0; a.buff = 0; a.dashCd = 0; allies.push(a); });
        waveX = start.waves.map((w, i) => segment * (i + 1));
        nextWaveX = waveX[0] - W * .45; endX = worldLen - W * .35;
        follow(allies[0]);
        bindInput();
        banner(party.length === 1 ? 'GO!' : `PARTY OF ${party.length}`, '#ffe27a');
        if (party.length > 1 && [1, 2, 4, 6].includes(start.stage.index)) setTimeout(() => banner(party[party.length - 1].name.split(' ')[0] + ' joins you!', '#8affc8', true), 1400);
        updateHud();
      }
      function follow(a) { followed = a; const k = party.length > 2 ? .04 : party.length > 1 ? .1 : .18; cam.startFollow(a.c, true, .09, .09, -W * (narrow ? k * .6 : k), 0); }

      // ---------- fighters ----------
      function make(d, side, x, y) {
        const k = d.key, bw = BW * (SIZE[k] || 1) * (d.boss ? 1.5 : 1), c = S.add.container(x, y).setDepth(y);
        const sh = S.add.ellipse(0, -bw * .01, bw * .5, bw * .1, 0x000000, .55);
        const aura = S.add.image(0, -bw * .45, 'glow').setTint(hex(side === 'a' ? d.color : '#ff3a2a')).setBlendMode('ADD').setAlpha(0).setScale(bw / 90);
        const body = S.add.container(0, 0);
        const a = side === 'a' ? ak(k) : k, img = S.add.image(0, 0, 'cut_' + a).setOrigin(.5, 1).setDisplaySize(bw, bw);
        const pose = S.add.image(0, 0, 'cut_' + a).setOrigin(0, 0).setVisible(false);
        body.add([img, pose]); c.add([sh, aura, body]);
        const bar = S.add.graphics(); c.add(bar);
        const e = { d, k, a, side, c, body, img, pose, bar, aura, bw, x, y, hp: d.hp, maxHp: d.hp, atk: d.atk, armor: d.armor, speed: d.speed || 100, face: side === 'a' ? 1 : -1,
          state: 'idle', cd: rnd(300, 900), ranged: side === 'a' ? RANGED_HERO.has(d.role) : !!d.ranged, boss: !!d.boss, walkT: 0, wf: 0, kb: 0, dead: false, dustT: 0, energy: 0 };
        e.range = e.ranged ? (narrow ? W * .45 : W * .3) : bw * .86;
        e.flipFor = f => side === 'a' ? f < 0 : f > 0;
        setFlip(e);
        if (d.boss) { aura.setAlpha(.35); }
        return e;
      }
      function setFlip(e) { const fl = e.flipFor(e.face); e.img.setFlipX(fl); if (e.pose.visible) e.pose.setFlipX(fl); e.fl = fl; }
      function setPose(e, p) {
        const m = p && POSES[e.a] && POSES[e.a][p];
        if (!m || !S.textures.exists(`pose_${e.a}_${p}`)) { e.pose.setVisible(false); e.img.setVisible(true); e.posed = null; return; }
        const bw = e.bw, L = e.fl ? 100 - m.l - m.w : m.l;
        e.pose.setTexture(`pose_${e.a}_${p}`).setFlipX(e.fl).setPosition(-bw / 2 + bw * L / 100, -bw + bw * m.t / 100).setDisplaySize(bw * m.w / 100, bw * m.h / 100).setVisible(true);
        e.img.setVisible(false); e.posed = p;
      }
      function drawBar(e) {
        const b = e.bar; b.clear(); if (e.dead || e.boss) return;
        const w = e.bw * .5, x = -w / 2, y = -e.bw * .98;
        b.fillStyle(0x000000, .75).fillRoundedRect(x - 2, y - 2, w + 4, 9, 3);
        b.fillStyle(e.side === 'a' ? 0x4ad05a : 0xe0402a, 1).fillRoundedRect(x, y, Math.max(0, w * e.hp / e.maxHp), 5, 2);
        if (e.shield > 0) b.fillStyle(0x9fc4ff, 1).fillRoundedRect(x, y - 4, Math.min(w, w * e.shield / e.maxHp), 3, 1);
      }

      // ---------- input ----------
      function bindInput() {
        const hold = (id, k) => { const b = $(id); const on = ev => { ev.preventDefault(); input[k] = true; }, off = () => { input[k] = false; };
          b.onpointerdown = on; b.onpointerup = b.onpointerleave = b.onpointercancel = off; };
        hold('#advL', 'l'); hold('#advR', 'r');
        $('#advAtk').onpointerdown = ev => { ev.preventDefault(); const L = lead(); L && attack(L, true); };
        $('#advSk').onpointerdown = ev => { ev.preventDefault(); superAtk(lead()); };
        $('#advDash').onpointerdown = ev => { ev.preventDefault(); dash(); };
        document.querySelectorAll('#advParty .pp').forEach(b => b.onpointerdown = ev => { ev.preventDefault(); superAtk(allies[+b.dataset.i]); });
        $('#advQuit').onclick = () => { if (!ended && confirm('Retreat? You keep a little gold for the enemies you beat.')) finish(false); };
        S.input.keyboard.on('keydown', ev => { const c = ev.code, L = lead(); if (!L) return;
          if (c === 'ArrowLeft' || c === 'KeyA') input.l = true; if (c === 'ArrowRight' || c === 'KeyD') input.r = true;
          if (c === 'Space' || c === 'KeyJ') attack(L, true); if (c === 'KeyK') superAtk(L); if (c === 'KeyL' || c === 'ShiftLeft' || c === 'ShiftRight') dash();
          if (/^Digit[1-5]$/.test(c)) superAtk(allies[+c.slice(5) - 1]); });
        S.input.keyboard.on('keyup', ev => { const c = ev.code; if (c === 'ArrowLeft' || c === 'KeyA') input.l = false; if (c === 'ArrowRight' || c === 'KeyD') input.r = false; });
      }

      // ---------- the loop ----------
      function tick(dt) {
        const L = lead(); if (!L || ended) return;
        if (freeze > 0) { freeze -= dt; return; }
        dt *= slow;
        let alive = ents.filter(e => !e.dead);
        if (waveIdx + 1 < start.waves.length && L.x > nextWaveX && !alive.length) { spawnWave(++waveIdx); alive = ents.filter(e => !e.dead); }
        if (followed !== L) follow(L);
        const front = alive.slice().sort((a, b) => a.x - b.x)[0];
        const blocking = alive.length ? front.x : Infinity;
        // the lead hero: your input, or it runs on by itself when the field is clear (or Auto is on)
        let mv = (input.r ? 1 : 0) - (input.l ? 1 : 0);
        if (!mv && L.state !== 'attack' && L.state !== 'cast') {
          if (!alive.length) mv = L.x < endX ? 1 : 0;
          else if (auto && Math.abs(front.x - L.x) > L.range * .92) mv = Math.sign(front.x - L.x);
        }
        moveHero(L, mv, blocking, dt, alive.length);
        // the rest of the party follows the lead and fights by itself
        // like Hero Wars, the whole party fights: melee heroes walk up to the nearest enemy on their own lane,
        // ranged heroes keep a safe distance but stay in range; with no enemies they fall back into formation
        allies.filter(a => !a.dead && a !== L).forEach((a, i) => {
          if (a.state === 'attack' || a.state === 'cast') return;
          const t = alive.length ? nearest(a, alive) : null;
          let want = L.x - (i + 1) * a.bw * .42 - (a.ranged ? a.bw * .25 : 0);
          if (t) want = a.ranged ? Math.min(t.x - a.range * .7, Math.max(want, t.x - a.range * .92)) : t.x - a.range * .78 - (i % 2) * a.bw * .08;
          const d = want - a.x; moveHero(a, Math.abs(d) > a.bw * .12 ? Math.sign(d) : 0, blocking, dt, alive.length, true);
        });
        for (const a of allies) {
          if (a.dead) continue;
          a.cd -= dt; if (a.buff > 0) a.buff -= dt; if (a.shield > 0) { a.shieldT -= dt; if (a.shieldT <= 0) a.shield = 0; } if (a.dashCd > 0) a.dashCd -= dt;
          const t = alive.length ? nearest(a, alive) : null;
          if (t && a.state !== 'attack' && a.state !== 'cast' && a.state !== 'walk') { a.face = Math.sign(t.x - a.x) || 1; setFlip(a); }
          if (t && Math.abs(t.x - a.x) <= a.range && a.cd <= 0) attack(a);
          if (a.energy >= 100 && alive.length && (auto || a.autoSuper)) superAtk(a);
          if (!alive.length && a.hp < a.maxHp) a.hp = Math.min(a.maxHp, a.hp + a.maxHp * .05 * dt / 1000);
          if (a.state === 'idle') idleBob(a);
          a.aura.setAlpha(a.energy >= 100 ? .35 + .2 * Math.sin(S.time.now / 120) : 0);
        }
        const mates = allies.filter(a => !a.dead);
        for (const e of alive) {
          e.cd -= dt;
          if (e.state === 'attack' || e.state === 'hurt') { idleBob(e); continue; }
          const t = nearest(e, mates); if (!t) break;
          const dist = e.x - t.x, want = e.ranged ? e.range : e.bw * .46 + t.bw * .34;
          if (Math.abs(dist) > want) { e.face = -Math.sign(dist); setFlip(e); e.x -= Math.sign(dist) * W * (.16 + e.speed / 1200) / 1000 * dt; walk(e, dt); }
          else { if (e.state === 'walk') { e.state = 'idle'; setPose(e, null); } e.face = -Math.sign(dist) || -1; setFlip(e); idleBob(e); if (e.cd <= 0) attack(e); }
        }
        alive.sort((a, b) => a.x - b.x); for (let i = 1; i < alive.length; i++) if (alive[i].x - alive[i - 1].x < alive[i].bw * .3) alive[i].x = alive[i - 1].x + alive[i].bw * .3;
        for (const e of [...allies, ...ents]) { e.c.x = e.x + e.kb; e.kb *= .85; e.c.setDepth(e.y + (e.side === 'a' ? 1 : 0)); drawBar(e); }
        if (!ents.some(e => !e.dead) && waveIdx === start.waves.length - 1) {
          if (!L.clearShown) { L.clearShown = true; banner('STAGE CLEAR!', '#8affc8'); }
          if (L.x >= endX - 4) finish(true);
        }
        updateHud();
      }
      function nearest(a, list) { let b = null, d = 1e9; for (const x of list) { const dd = Math.abs(x.x - a.x); if (dd < d) { d = dd; b = x; } } return b; }
      function moveHero(h, mv, blocking, dt, fighting, follower) {
        if (h.state === 'attack' || h.state === 'cast' || h.dead) return;
        if (!mv) { if (h.state === 'walk') { h.state = 'idle'; setPose(h, null); } return; }
        h.face = mv; setFlip(h);
        const v = W * (fighting ? .28 : .36) * (follower ? 1.15 : 1) / 1000 * dt, gap = h.ranged ? h.bw * .8 : h.bw * .72;
        h.x = Math.max(W * .04, Math.min(worldLen - W * .05, Math.min(blocking - gap, h.x + mv * v)));
        walk(h, dt);
      }
      function walk(e, dt) {
        e.state = 'walk'; e.walkT += dt; e.dustT += dt;
        if (e.walkT > 140) { e.walkT = 0; e.wf ^= 1; setPose(e, e.wf ? 'walk1' : 'walk2'); }
        if (e.dustT > 260 && e.side === 'a') { e.dustT = 0; puff(e.x - e.face * e.bw * .12, e.y, .5); }
        e.body.y = -Math.abs(Math.sin(S.time.now / 120)) * e.bw * .03; e.body.angle = e.face * 2;
      }
      function idleBob(e) { e.body.y = Math.sin(S.time.now / 300 + e.x) * e.bw * .008; e.body.angle *= .8; e.body.scaleY = 1 + Math.sin(S.time.now / 300 + e.x) * .012; }

      function spawnWave(i) {
        const list = start.waves[i], baseX = Math.max(lead().x + W * .75, waveX[i]);
        list.forEach((d, j) => { const e = make(d, 'e', baseX + j * BW * .55 + (d.ranged ? BW * .6 : 0), groundY + (j % 2 ? -1 : 1) * H * .025 * (j % 3));
          e.c.setAlpha(0); S.tweens.add({ targets: e.c, alpha: 1, duration: 300 }); ents.push(e); });
        nextWaveX = (waveX[i + 1] || endX) - W * .45;
        const boss = list.find(e => e.boss);
        if (boss) { $('#advBoss').classList.remove('hidden'); $('#advBossName').textContent = boss.name; banner(boss.name.toUpperCase(), '#ff8a6a'); cam.shake(500, .008); sfx('crit'); }
        else banner(i === start.waves.length - 1 ? 'FINAL WAVE' : `WAVE ${i + 1}`, '#ffe27a');
      }

      // ---------- combat ----------
      function attack(e, manual) {
        if (e.dead || ended) return;
        if (e.state === 'attack' || e.state === 'cast' || e.cd > (manual ? 250 : 0)) return;
        const t = nearest(e, e.side === 'a' ? ents.filter(x => !x.dead) : allies.filter(x => !x.dead));
        if (!t || Math.abs(t.x - e.x) > e.range * (manual ? 1.25 : 1)) { if (manual) swingAir(e); return; }
        e.state = 'attack'; e.cd = (e.side === 'a' ? 820 : 1350) * 100 / Math.max(60, e.speed);
        if (e.side === 'a') { const sw = window.__advSwings = window.__advSwings || {}; sw[e.k] = (sw[e.k] || 0) + 1; } // swings per hero (for tests)
        e.face = Math.sign(t.x - e.x) || e.face; setFlip(e);
        // heroes chain hits: 1, 2, then a big spinning finisher (like a combo in Hero Wars style games)
        let step = 1; if (e.side === 'a') { step = S.time.now - (e.lastHit || 0) < 1100 ? (e.combo || 0) % 3 + 1 : 1; e.combo = step; e.lastHit = S.time.now; if (step === 3) e.cd *= 1.25; }
        setPose(e, 'windup'); squash(e, .9, 1.07, 140);
        S.tweens.add({ targets: e, kb: -e.face * e.bw * .07, duration: 160 });
        if (e.side === 'e') telegraph(e);
        S.time.delayedCall(e.side === 'a' ? 170 : 320, () => {
          if (e.dead) return; setPose(e, 'strike'); squash(e, 1.12, .93, 110);
          if (step === 3) finisher(e); else if (step === 2 && !e.ranged) S.time.delayedCall(70, () => !e.dead && slash(e.x + e.face * e.bw * .5, e.y - e.bw * .55, e.bw * .38, -e.face, hex(e.d.color)));
          if (!e.ranged) { S.tweens.add({ targets: e, kb: e.face * e.bw * (step === 3 ? .3 : .18), duration: 90, yoyo: true }); trail(e, step === 3 ? 5 : 3); sfx('swing', KIND(e.d) === 'blunt');
            // two melee fighters swinging at the same moment: their weapons meet (clash); otherwise a facing melee target sometimes parries
            const bothMetal = !t.ranged && !t.dead && METAL.has(KIND(t.d)) && KIND(e.d) !== 'claw', facing = Math.sign(e.x - t.x) === t.face;
            if (bothMetal && t.state === 'attack' && facing && Math.random() < .7) clash(e, t);
            else if (bothMetal && facing && t.state !== 'hurt' && !t.boss && Math.random() < (t.side === 'a' ? .12 : .18)) parry(e, t);
            else { slash(t.x + t.kb, t.y - t.bw * .45, t.bw * (step === 3 ? .6 : .42), e.face, hex(e.side === 'a' ? e.d.color : '#ff5a3a')); hit(e, t, step === 3 ? 1.6 : 1, step === 3 ? { big: true } : {}); if (step > 1) comboText(e, step); } }
          else shoot(e, t, () => { hit(e, t, step === 3 ? 1.6 : 1, step === 3 ? { big: true } : {}); if (step > 1) comboText(e, step); });
          S.time.delayedCall(240, () => { if (!e.dead) { e.state = 'idle'; setPose(e, null); } });
        });
      }
      // squash and stretch: the body gathers before a swing and stretches into it
      function squash(e, sx, sy, ms) { if (!e.body || !e.body.active) return; S.tweens.add({ targets: e.body, scaleX: sx, scaleY: sy, duration: ms / 2, yoyo: true, ease: 'Sine.easeOut', onComplete: () => { if (e.body.active) { e.body.scaleX = 1; } } }); }
      // third hit: the hero spins, a ring of light and a heavy knock-back
      function finisher(e) { window.__advFinishers = (window.__advFinishers || 0) + 1;
        S.tweens.add({ targets: e.body, angle: e.face * 360, duration: 260, ease: 'Cubic.easeOut', onComplete: () => { if (e.body.active) e.body.angle = 0; } });
        ring(e.x + e.face * e.bw * .3, e.y - e.bw * .45, hex(e.d.color), e.bw * 1.4); burst(e.x + e.face * e.bw * .4, e.y - e.bw * .5, 18, hex(e.d.color), 1); }
      function comboText(e, n) { const w = S.add.text(e.x, e.y - e.bw * 1.15, n === 3 ? 'COMBO x3!' : 'x' + n, { fontFamily: 'Georgia, serif', fontStyle: 'bold', fontSize: Math.round(e.bw * (n === 3 ? .17 : .13)) + 'px', color: n === 3 ? '#ffe06a' : '#ffffff', stroke: '#2a1a00', strokeThickness: Math.round(e.bw * .025) }).setOrigin(.5).setDepth(9650).setScale(.5);
        S.tweens.add({ targets: w, scale: 1, duration: 120, ease: 'Back.easeOut', onComplete: () => S.tweens.add({ targets: w, y: w.y - e.bw * .2, alpha: 0, duration: 450, delay: 200, onComplete: () => w.destroy() }) }); }
      function swingAir(e) { if (e.state !== 'idle' && e.state !== 'walk') return; e.state = 'attack'; e.cd = 400; setPose(e, 'strike'); trail(e); slash(e.x + e.face * e.bw * .45, e.y - e.bw * .45, e.bw * .36, e.face, hex(e.d.color)); S.time.delayedCall(220, () => { e.state = 'idle'; setPose(e, null); }); }
      function hit(src, t, mult, o = {}) {
        if (t.dead) return;
        const crit = Math.random() < (o.crit ?? .12), atk = src.atk * (1 + (src.buff > 0 ? .5 : 0));
        let dmg = Math.max(1, Math.round(atk * mult * (100 / (100 + t.armor)) * rnd(.9, 1.1) * (crit ? 1.6 : 1)));
        if (t.invuln) { num(t, 'DODGE', '#cfefff', 26); return; }
        if (t.shield > 0) { const ab = Math.min(t.shield, dmg); t.shield -= ab; dmg -= ab; if (ab) { num(t, 'BLOCK', '#bcd0ff', 24); ring(t.x, t.y - t.bw * .45, 0x9fc4ff, t.bw * .9); } if (!dmg) return; }
        t.hp = Math.max(0, t.hp - dmg);
        num(t, (crit ? '' : '-') + dmg, crit ? '#ffe14a' : t.side === 'a' ? '#ff8a7a' : '#ffffff', crit ? 50 : 32, crit);
        if (crit) num(t, 'CRITICAL!', '#ffb02a', 22, false, -.32);
        if (src.side === 'a' && !o.noEnergy) src.energy = Math.min(100, src.energy + 14); if (t.side === 'a') t.energy = Math.min(100, t.energy + 6);
        flash(t); impact(t, src.side === 'a' ? hex(src.d.color) : 0xff5a3a, crit || o.big);
        t.kb += (src.face || 1) * t.bw * (crit ? .26 : .11) * (t.boss ? .4 : 1);
        if (t.state !== 'attack' && t.state !== 'cast' && !t.boss) { t.state = 'hurt'; setPose(t, 'hurt'); S.time.delayedCall(220, () => { if (!t.dead && t.state === 'hurt') { t.state = 'idle'; setPose(t, null); } }); }
        if ((crit || o.big) && t.side === 'e' && !t.boss) launch(t);
        if (crit || o.big) { cam.shake(180, .008); freeze = 80; punch(); sfx('crit'); } else { freeze = 40; sfx('hit', o.kind || KIND(src.d)); }
        if (t.boss) $('#advBossHp').style.width = (100 * t.hp / t.maxHp) + '%';
        if (t.hp <= 0) die(t);
      }
      // weapons meet: bright spark burst where the blades cross, a ringing clang, both fighters pushed apart, a tiny freeze-frame
      function clashFx(x, y, c1, c2, big) { window.__rovClash = (window.__rovClash || 0) + 1;
        const sc = BW / 260 * (big ? 1.5 : 1);
        const fl = S.add.image(x, y, 'glow').setTint(0xffffff).setBlendMode('ADD').setDepth(9560).setScale(sc * .6).setAlpha(1);
        S.tweens.add({ targets: fl, scale: sc * 3, alpha: 0, duration: 420, ease: 'Cubic.easeOut', onComplete: () => fl.destroy() });
        [0, 45].forEach((a, i) => { const st = S.add.image(x, y, 'star4').setTint(i ? 0xfff2b0 : 0xffffff).setBlendMode('ADD').setDepth(9570).setAngle(a).setScale(sc * .2);
          S.tweens.add({ targets: st, scale: sc * (i ? 1.3 : 1.9), angle: a + (i ? -25 : 25), alpha: 0, duration: 440 + i * 100, ease: 'Cubic.easeOut', onComplete: () => st.destroy() }); });
        // the two blades: crossed streaks in each fighter's colour
        const g = S.add.graphics({ x, y }).setDepth(9550).setBlendMode('ADD'); const L = BW * .32 * (big ? 1.3 : 1);
        [[c1, 1], [c2, -1]].forEach(([c, s]) => { g.lineStyle(BW * .045, c, .9); g.lineBetween(-L * s, -L * .8, L * s, L * .8); g.lineStyle(BW * .018, 0xffffff, 1); g.lineBetween(-L * s, -L * .8, L * s, L * .8); });
        g.setScale(.6); S.tweens.add({ targets: g, scale: 1.3, alpha: 0, duration: 380, ease: 'Cubic.easeOut', onComplete: () => g.destroy() });
        sparks(x, y, [0xffffff, 0xffe28a, 0xffb040], big ? 30 : 20); sparks(x, y - BW * .05, [c1, c2], 10);
        const emb = S.add.particles(0, 0, 'dot', { speed: { min: 60, max: 220 }, angle: { min: 200, max: 340 }, gravityY: 900, lifespan: { min: 380, max: 720 }, scale: { start: BW / 900, end: 0 }, tint: [0xffd060, 0xff8a30, 0xffffff], blendMode: 'ADD', emitting: false });
        emb.setDepth(9540); emb.explode(big ? 30 : 20, x, y); S.time.delayedCall(900, () => emb.destroy());
        ring(x, y, 0xffe9a0, BW * (big ? .9 : .6));
        const wf = S.add.rectangle(cam.worldView.centerX, cam.worldView.centerY, cam.worldView.width * 1.2, cam.worldView.height * 1.2, 0xffffff, big ? .22 : .12).setDepth(9900).setBlendMode('ADD');
        S.tweens.add({ targets: wf, alpha: 0, duration: 120, onComplete: () => wf.destroy() });
        const w = S.add.text(x, y - BW * .35, big ? 'CLASH!' : 'CLANG!', { fontFamily: 'Georgia, serif', fontStyle: 'bold', fontSize: Math.round(BW * (big ? .2 : .16)) + 'px', color: '#fff3c4', stroke: '#6a3a00', strokeThickness: Math.round(BW * .03) }).setOrigin(.5).setDepth(9600).setScale(.4).setAngle(rnd(-8, 8));
        S.tweens.add({ targets: w, scale: 1, duration: 120, ease: 'Back.easeOut', onComplete: () => S.tweens.add({ targets: w, y: w.y - BW * .15, alpha: 0, duration: 420, delay: 160, onComplete: () => w.destroy() }) });
        cam.shake(big ? 220 : 140, big ? .011 : .007); punch(); freeze = big ? 110 : 85; sfx('clang');
      }
      function clash(a, b) {
        const x = (a.x + a.kb + b.x + b.kb) / 2, y = Math.min(a.y - a.bw * .5, b.y - b.bw * .5), big = a.boss || b.boss || Math.random() < .25;
        clashFx(x, y, hex(a.side === 'a' ? a.d.color : '#ff5a3a'), hex(b.side === 'a' ? b.d.color : '#ff5a3a'), big);
        // both are thrown back a step; the stronger one wins a little chip damage
        a.kb -= a.face * a.bw * .22; b.kb -= b.face * b.bw * .22; setPose(b, 'hurt');
        if (a.side === 'a') a.energy = Math.min(100, a.energy + 10);
        const win = a.atk >= b.atk ? a : b, lose = win === a ? b : a;
        S.time.delayedCall(140, () => { if (!lose.dead) hit(win, lose, .35, { crit: 0, noEnergy: true, kind: 'blunt' }); });
        b.state = 'idle'; b.cd = Math.max(b.cd, 260); S.time.delayedCall(220, () => { if (!b.dead && b.state === 'idle') setPose(b, null); });
      }
      function parry(a, t) {
        const x = (a.x + a.kb + t.x + t.kb) / 2, y = t.y - t.bw * .5;
        clashFx(x, y, 0xcfe6ff, hex(t.side === 'a' ? t.d.color : '#ff5a3a'), false); sfx('block');
        num(t, 'PARRY', '#cfe6ff', 26); a.kb -= a.face * a.bw * .16; setPose(t, 'windup'); S.time.delayedCall(180, () => { if (!t.dead && t.state !== 'attack') setPose(t, null); });
        if (t.side === 'a') t.energy = Math.min(100, t.energy + 12);
        hit(a, t, .25, { crit: 0, noEnergy: true });
      }
      function die(t) {
        t.dead = true; t.state = 'dead'; setPose(t, 'hurt'); sfx('death');
        if (t.side === 'a') {
          S.tweens.add({ targets: t.body, angle: -70, alpha: .35, duration: 600 }); t.aura.setAlpha(0);
          if (!allies.some(a => !a.dead)) { banner('DEFEAT', '#ff6a5a'); S.time.delayedCall(1600, () => finish(false)); }
          else banner(t.d.name.split(' ')[0] + ' is down!', '#ff8a7a', true);
          return;
        }
        kills++;
        S.tweens.add({ targets: t.c, alpha: 0, y: t.y + 6, duration: 520, delay: 260, onComplete: () => t.c.destroy() });
        S.tweens.add({ targets: t.body, angle: t.face * 75, duration: 380, ease: 'Quad.easeIn' });
        smoke(t); loot(t);
        if (t.boss) { $('#advBoss').classList.add('hidden'); cam.flash(400, 255, 230, 160); slow = .3; S.time.delayedCall(700, () => { slow = 1; }); }
      }
      function superAtk(h) {
        if (!h || h.dead || h.energy < 100 || h.state === 'cast' || ended) return;
        if (h.state === 'attack') { h.autoSuper = true; return; }
        h.energy = 0; h.autoSuper = false; h.state = 'cast'; setPose(h, 'cast'); sfx('super');
        const col = hex(h.d.color), sk = h.d.skill, foes = ents.filter(e => !e.dead), mates = allies.filter(a => !a.dead);
        // the big moment: darker screen, slow motion, zoom, glowing aura, skill name
        S.tweens.add({ targets: dark, alpha: .5, duration: 150, yoyo: true, hold: 420 });
        slow = .3; S.time.delayedCall(520, () => { slow = 1; });
        cam.zoomTo(1.14, 220, 'Sine.easeOut'); S.time.delayedCall(650, () => cam.zoomTo(1, 380));
        h.aura.setAlpha(.9); S.tweens.add({ targets: h.aura, alpha: 0, duration: 900 });
        banner(sk.name.toUpperCase(), h.d.color || '#ffe27a', true);
        ring(h.x, h.y - h.bw * .4, col, h.bw * 2.6); burst(h.x, h.y - h.bw * .5, 36, col, 1.3); speedLines(col);
        S.time.delayedCall(360, () => {
          const t = sk.type, near = foes.filter(e => Math.abs(e.x - h.x) < W * .75);
          if (/heal/.test(t)) {
            mates.forEach(a => { const amt = Math.round(a.maxHp * (t === 'heal_team' ? .28 : .4)); a.hp = Math.min(a.maxHp, a.hp + amt); num(a, '+' + amt, '#7aff8a', 38); rise(a, 0x7aff8a); }); sfx('heal');
            near.slice(0, 3).forEach(e => hit(h, e, .9, { noEnergy: true }));
          } else if (/shield/.test(t)) {
            mates.forEach(a => { a.shield = Math.round(a.maxHp * .3); a.shieldT = 6000; dome(a, 0x9fc4ff); }); num(h, 'SHIELD', '#bcd8ff', 34);
            near.forEach(e => hit(h, e, 1.1, { noEnergy: true }));
          } else if (t === 'snipe') {
            const e = near.sort((a, b) => b.hp - a.hp)[0] || foes[0]; if (e) { beam(h, e, col); hit(h, e, sk.power * 1.7, { big: true, crit: .5, noEnergy: true }); }
          } else if (/buff/.test(t)) {
            mates.forEach(a => { a.buff = 6000; rise(a, 0xffb04a); }); num(h, 'POWER UP', '#ffb04a', 34); near.forEach(e => hit(h, e, 1, { noEnergy: true }));
          } else { // area attack: magic rains down on every enemy in reach
            cam.flash(220, 255, 240, 200);
            near.forEach((e, i) => S.time.delayedCall(i * 80, () => meteor(e, col, () => hit(h, e, Math.max(1.4, sk.power * 1.3), { big: true, noEnergy: true }))));
          }
          cam.shake(340, .013);
          S.time.delayedCall(320, () => { if (!h.dead) { h.state = 'idle'; setPose(h, null); } });
        });
      }
      function dash() {
        const h = lead(); if (!h || h.dashCd > 0 || ended) return;
        h.dashCd = 2200; h.invuln = true; trail(h, 6);
        const alive = ents.filter(e => !e.dead), dir = input.l ? -1 : 1;
        const block = alive.length && dir > 0 ? Math.min(...alive.map(e => e.x)) - h.bw * .3 : Infinity;
        const to = Math.max(W * .04, Math.min(block, h.x + dir * h.bw * .9));
        S.tweens.add({ targets: h, x: to, duration: 180, ease: 'Cubic.easeOut' }); puff(h.x, h.y, 1.2); squash(h, 1.15, .9, 160);
        S.tweens.add({ targets: h.body, y: -h.bw * .12, duration: 90, yoyo: true, ease: 'Sine.easeOut' }); S.time.delayedCall(380, () => { h.invuln = false; });
      }

      // ---------- effects ----------
      function flash(e) { const im = e.posed ? e.pose : e.img; im.setTintFill(0xffffff); S.time.delayedCall(70, () => { e.img.clearTint(); e.pose.clearTint(); }); }
      function burst(x, y, n, tint, power = 1) {
        const p = S.add.particles(0, 0, 'dot', { speed: { min: 90 * power, max: 360 * power }, lifespan: { min: 220, max: 560 }, scale: { start: .35 * BW / 300, end: 0 }, tint, blendMode: 'ADD', emitting: false });
        p.setDepth(9500); p.explode(n, x, y); S.time.delayedCall(800, () => p.destroy());
      }
      function sparks(x, y, tint, n = 10) {
        const p = S.add.particles(0, 0, 'streak', { speed: { min: 260, max: 620 }, lifespan: { min: 120, max: 260 }, scaleX: { start: BW / 400, end: 0 }, scaleY: BW / 900, rotate: { onEmit: pp => Phaser.Math.RadToDeg(Math.atan2(pp.velocityY, pp.velocityX)) }, tint, blendMode: 'ADD', emitting: false });
        p.setDepth(9520); p.explode(n, x, y); S.time.delayedCall(500, () => p.destroy());
      }
      function impact(t, tint, big) {
        const x = t.x + t.kb, y = t.y - t.bw * .45;
        const st = S.add.image(x, y, 'star4').setTint(0xffffff).setBlendMode('ADD').setDepth(9510).setScale(.1).setAngle(rnd(0, 45));
        S.tweens.add({ targets: st, scale: (big ? 1.4 : .8) * BW / 260, alpha: 0, duration: big ? 260 : 170, ease: 'Cubic.easeOut', onComplete: () => st.destroy() });
        sparks(x, y, [tint, 0xffffff], big ? 16 : 8); burst(x, y, big ? 16 : 8, tint);
        if (big) { ring(x, y, tint, t.bw * 1.2); puff(t.x, t.y, 1); }
      }
      // a glowing crescent cut in the weapon's colour (white core, coloured edge), drawn around (x, y)
      function slash(x, y, r, face, tint) {
        const g = S.add.graphics({ x, y }).setDepth(9450).setBlendMode('ADD'), from = face > 0 ? -1.3 : Math.PI - 1.9, to = face > 0 ? 1.9 : Math.PI + 1.3;
        for (let i = 0; i < 4; i++) { g.lineStyle(Math.max(3, r * (.24 - i * .05)), i ? tint : 0xffffff, 1 - i * .2); g.beginPath(); g.arc(-face * r * .3, 0, r * (1 - i * .07), from, to); g.strokePath(); }
        g.setScale(.55).setAngle(rnd(-20, 20)); S.tweens.add({ targets: g, scale: 1.15, alpha: 0, duration: 230, ease: 'Cubic.easeOut', onComplete: () => g.destroy() });
      }
      function telegraph(e) { const r = S.add.image(e.x, e.y - e.bw * .5, 'glow').setTint(0xff3a2a).setBlendMode('ADD').setDepth(e.c.depth - 1).setScale(e.bw / 160).setAlpha(0); S.tweens.add({ targets: r, alpha: .7, scale: e.bw / 110, duration: 200, yoyo: true, onComplete: () => r.destroy() }); }
      function ring(x, y, tint, size) { const r = S.add.image(x, y, 'ring').setTint(tint).setBlendMode('ADD').setDepth(9400).setScale(.1); S.tweens.add({ targets: r, scale: size / 128, alpha: 0, duration: 480, ease: 'Cubic.easeOut', onComplete: () => r.destroy() }); }
      function puff(x, y, k) { for (let i = 0; i < 4; i++) { const d = S.add.image(x + rnd(-12, 12) * k, y - 4, 'dot').setTint(0xd8c4a0).setAlpha(.5).setScale(BW / 900 * k).setDepth(y - 1); S.tweens.add({ targets: d, x: d.x + rnd(-40, 40) * k, y: y - rnd(10, 30) * k, scale: BW / 360 * k, alpha: 0, duration: rnd(380, 620), onComplete: () => d.destroy() }); } }
      function smoke(t) {
        for (let i = 0; i < 9; i++) { const d = S.add.image(t.x + rnd(-.3, .3) * t.bw, t.y - rnd(.1, .6) * t.bw, 'glow').setTint(i % 3 ? 0x2a1830 : 0x7a3aa0).setAlpha(.7).setScale(t.bw / 400).setDepth(t.c.depth + 1); S.tweens.add({ targets: d, y: d.y - t.bw * rnd(.2, .5), scale: t.bw / 160, alpha: 0, duration: rnd(500, 800), onComplete: () => d.destroy() }); }
        const soul = S.add.image(t.x, t.y - t.bw * .5, 'glow').setTint(0xbfe8ff).setBlendMode('ADD').setScale(t.bw / 500).setDepth(9500); S.tweens.add({ targets: soul, y: soul.y - t.bw, alpha: 0, duration: 900, onComplete: () => soul.destroy() });
      }
      function launch(t) { if (t.launching) return; t.launching = true; const y0 = t.y; S.tweens.add({ targets: t, y: y0 - t.bw * .3, duration: 180, ease: 'Quad.easeOut', yoyo: true, onUpdate: () => t.c.setY(t.y), onComplete: () => { t.y = y0; t.c.setY(y0); t.launching = false; puff(t.x, y0, 1); } }); }
      function punch() { cam.zoomTo(1.04, 60); S.time.delayedCall(80, () => cam.zoomTo(1, 160)); }
      function trail(e, n = 3) { for (let i = 0; i < n; i++) S.time.delayedCall(i * 40, () => { if (!e.c.active) return; const s = e.posed ? e.pose : e.img; const g = S.add.image(e.c.x + s.x, e.c.y + s.y + e.body.y, s.texture.key).setOrigin(s.originX, s.originY).setDisplaySize(s.displayWidth, s.displayHeight).setFlipX(s.flipX).setTintFill(e.side === 'a' ? hex(e.d.color) : 0xff6a4a).setAlpha(.32).setBlendMode('ADD').setDepth(e.c.depth - 1); S.tweens.add({ targets: g, alpha: 0, duration: 260, onComplete: () => g.destroy() }); }); }
      function shoot(e, t, done) {
        sfx('shoot', KIND(e.d)); const col = e.side === 'a' ? hex(e.d.color) : 0xff7a3a, arrow = e.d.role === 'archer';
        const o = S.add.image(e.x + e.face * e.bw * .3, e.y - e.bw * .5, arrow ? 'streak' : 'glow').setTint(col).setBlendMode('ADD').setDepth(9300).setScale(arrow ? BW / 220 : BW / 380);
        const tr = S.add.particles(0, 0, 'dot', { follow: o, frequency: 14, lifespan: 300, scale: { start: BW / 560, end: 0 }, tint: [col, 0xffffff], blendMode: 'ADD' }).setDepth(9290);
        S.tweens.add({ targets: o, x: t.x, y: t.y - t.bw * .45, duration: 260, ease: 'Quad.easeIn', onComplete: () => { o.destroy(); tr.stop(); S.time.delayedCall(320, () => tr.destroy()); done(); } });
      }
      function meteor(e, col, done) {
        const m = S.add.image(e.x + e.bw * .6, e.y - H * .9, 'glow').setTint(col).setBlendMode('ADD').setScale(BW / 260).setDepth(9480);
        const tr = S.add.particles(0, 0, 'dot', { follow: m, frequency: 10, lifespan: 300, scale: { start: BW / 500, end: 0 }, tint: [col, 0xffffff], blendMode: 'ADD' }).setDepth(9470);
        S.tweens.add({ targets: m, x: e.x, y: e.y - e.bw * .2, duration: 280, ease: 'Quad.easeIn', onComplete: () => { m.destroy(); tr.stop(); S.time.delayedCall(320, () => tr.destroy()); ring(e.x, e.y - e.bw * .2, col, e.bw * 1.6); puff(e.x, e.y, 1.4); done(); } });
      }
      function beam(a, b, col) { const g = S.add.graphics().setDepth(9450).setBlendMode('ADD'); g.lineStyle(BW * .1, col, 1).lineBetween(a.x, a.y - a.bw * .5, b.x, b.y - b.bw * .45); g.lineStyle(BW * .035, 0xffffff, 1).lineBetween(a.x, a.y - a.bw * .5, b.x, b.y - b.bw * .45); S.tweens.add({ targets: g, alpha: 0, duration: 420, onComplete: () => g.destroy() }); }
      function rise(a, col) { for (let i = 0; i < 10; i++) { const d = S.add.image(a.x + rnd(-.25, .25) * a.bw, a.y - rnd(0, .3) * a.bw, 'dot').setTint(col).setBlendMode('ADD').setScale(BW / 900).setDepth(9450); S.tweens.add({ targets: d, y: d.y - a.bw * rnd(.5, 1), alpha: 0, duration: rnd(500, 900), delay: i * 40, onComplete: () => d.destroy() }); } }
      function dome(a, col) { const d = S.add.image(a.x, a.y - a.bw * .45, 'ring').setTint(col).setBlendMode('ADD').setDepth(a.c.depth + 1).setScale(.1).setAlpha(.9); S.tweens.add({ targets: d, scale: a.bw / 110, alpha: .25, duration: 300, onComplete: () => S.tweens.add({ targets: d, alpha: 0, duration: 900, onComplete: () => d.destroy() }) }); }
      function speedLines(col) { const g = S.add.graphics().setScrollFactor(0).setDepth(8100).setBlendMode('ADD'); for (let i = 0; i < 40; i++) { const an = rnd(0, Math.PI * 2), r1 = Math.max(W, H) * rnd(.35, .5), r2 = Math.max(W, H); g.lineStyle(rnd(1, 4) * BW / 260, i % 3 ? 0xffffff : col, rnd(.3, .7)); g.lineBetween(W / 2 + Math.cos(an) * r1, H / 2 + Math.sin(an) * r1, W / 2 + Math.cos(an) * r2, H / 2 + Math.sin(an) * r2); } g.setAlpha(0); S.tweens.add({ targets: g, alpha: 1, duration: 100, yoyo: true, hold: 300, onComplete: () => g.destroy() }); }
      function num(e, txt, color, size, crit, dy = 0) {
        const t = S.add.text(e.x + e.kb + rnd(-12, 12), e.y - e.bw * (1.02 - dy), txt, { fontFamily: 'Nunito, "Arial Black", sans-serif', fontStyle: '900', fontSize: Math.round(size * BW / 260) + 'px', color, stroke: '#000', strokeThickness: Math.max(4, BW / 45) }).setOrigin(.5).setDepth(9600).setScale(.4);
        S.tweens.add({ targets: t, scale: crit ? 1.35 : 1, duration: 140, ease: 'Back.easeOut' }); S.tweens.add({ targets: t, y: t.y - BW * .4, alpha: 0, duration: 760, delay: 260, onComplete: () => t.destroy() });
      }
      function loot(t) {
        for (let i = 0; i < (t.boss ? 12 : 4); i++) {
          const c = S.add.image(t.x, t.y - t.bw * .4, 'dot').setTint(i % 4 === 3 ? 0x9ff0ff : 0xffcc33).setScale(BW / 900).setDepth(9400);
          const gx = t.x + rnd(-1, 1) * t.bw * .6;
          S.tweens.add({ targets: c, x: gx, duration: 500 }); S.tweens.add({ targets: c, y: t.y - rnd(.6, 1) * t.bw * .6, duration: 220, ease: 'Quad.easeOut', onComplete: () => S.tweens.add({ targets: c, y: t.y - 4, duration: 280, ease: 'Bounce.easeOut', onComplete: () => S.time.delayedCall(250 + i * 60, () => {
            const p = cam.worldView; S.tweens.add({ targets: c, x: p.x + p.width * .9, y: p.y + p.height * .05, duration: 480, ease: 'Cubic.easeIn', onComplete: () => { c.destroy(); if (!i) sfx('coin', 1); } }); }) }) });
        }
      }
      function banner(text, color, small) {
        const m = $('#advMsg'); m.innerHTML = `<b style="color:${color}">${text}</b>`; m.className = 'adv-msg on' + (small ? ' small' : '');
        clearTimeout(m._t); m._t = setTimeout(() => { m.className = 'adv-msg'; }, small ? 900 : 1300);
      }
      function updateHud() {
        const L = lead() || allies[0];
        document.querySelectorAll('#advParty .pp').forEach((b, i) => { const a = allies[i]; if (!a) return;
          b.querySelector('.php b').style.width = (100 * a.hp / a.maxHp) + '%'; b.querySelector('.pen b').style.width = a.energy + '%';
          b.classList.toggle('ready', a.energy >= 100 && !a.dead); b.classList.toggle('dead', a.dead); b.classList.toggle('lead', a === L); });
        $('#advSk').classList.toggle('ready', L.energy >= 100); $('#advDash').classList.toggle('cool', (L.dashCd || 0) > 0); $('#advSkName').textContent = L.d.skill.name;
        $('#advProg').style.width = Math.min(100, 100 * L.x / endX) + '%'; $('#advWave').textContent = `Wave ${Math.max(1, waveIdx + 1)}/${start.waves.length} · ${kills}/${total}`;
      }
      function finish(win) {
        if (ended) return; ended = true; sfx(win ? 'win' : 'lose');
        setTimeout(() => { game.destroy(true); el.classList.add('hidden'); $('#advBoss').classList.add('hidden'); sfx('music', 'menu'); resolve({ win, kills }); }, win ? 900 : 300);
      }
    });
  }
  window.RovAdventure = { play };
})();
