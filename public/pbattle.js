// Realm of Valor battle, drawn with Phaser 3 (WebGL, or Canvas on old devices).
// What Phaser adds over the old page-element version (battle.js, kept as a fallback):
//  - every fighter is a sprite rig: legs + a breathing torso that pivots at the waist, plus the
//    painted RunPod pose frames (wind-up, strike, cast, hurt, walk) swapped in during fights
//  - GPU particle emitters (sparks, fire, ice, dust, embers, auras, projectile trails)
//  - a real camera: shake, zoom punches, pan + zoom onto the hero using a super, spotlight dimming
//  - smooth tweens at 60 fps for walking, lunges, leaps, knock-backs and falls
// The fight itself still comes from engine.js, so results stay identical to the server's check.
// Uses globals from app.js: $, toast, speed, skip, auto, wait.
(function () {
  let game = null, S = null;
  const MONSTERS = new Set(['drake', 'goblin', 'imp', 'shaman', 'skeleton', 'troll', 'wolf', 'wraith', 'yeti', 'scorpion', 'naga', 'kraken']);
  const artName = k => (MONSTERS.has(k) ? 'enemy_' : 'hero_') + k;
  const SX = () => (window.Sfx && !skip ? Sfx : { hit() {}, crit() {}, super() {}, heal() {}, death() {}, win() {}, lose() {}, shoot() {}, coin() {} });
  const col = c => { try { return Phaser.Display.Color.HexStringToColor(c || '#ffffff').color; } catch { return 0xffffff; } };
  const rnd = (a, b) => a + Math.random() * (b - a);
  // streak particles point along their flight direction
  const ALONG = { rotate: { onEmit: () => 0, onUpdate: p => Phaser.Math.RadToDeg(Math.atan2(p.velocityY, p.velocityX)) } };
  const LOW = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- one-time setup: the Phaser game lives inside #stage and is reused every battle ----------
  function boot(stageEl, w, h) {
    if (game && S) { game.scale.setGameSize(w, h); game.scale.refresh(); return Promise.resolve(S); }
    return new Promise((res, rej) => {
      const t = setTimeout(() => rej(new Error('Phaser did not start')), 8000);
      class Field extends Phaser.Scene {
        constructor() { super('field'); }
        create() { S = this; this.game.canvas.classList.add('pcv'); makeTextures(this); clearTimeout(t); res(this); }
      }
      try {
        game = new Phaser.Game({
          type: Phaser.AUTO, parent: stageEl, width: w, height: h, transparent: true, banner: false,
          audio: { noAudio: true }, scale: { mode: Phaser.Scale.FIT }, render: { antialias: true, powerPreference: 'high-performance' },
          scene: [Field],
        });
      } catch (e) { clearTimeout(t); rej(e); }
    });
  }

  // Particle and effect pictures are painted once into textures (no extra downloads).
  function makeTextures(sc) {
    const T = sc.textures;
    const paint = (key, w, h, draw) => { if (T.exists(key)) return; const c = T.createCanvas(key, w, h); draw(c.getContext(), w, h); c.refresh(); };
    const radial = (x, w, stops) => { const g = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); stops.forEach(([o, c]) => g.addColorStop(o, c)); x.fillStyle = g; x.fillRect(0, 0, w, w); };
    paint('dot', 64, 64, (x, w) => radial(x, w, [[0, '#fff'], [.3, 'rgba(255,255,255,.75)'], [1, 'rgba(255,255,255,0)']]));
    paint('core', 32, 32, (x, w) => radial(x, w, [[0, '#fff'], [.6, '#fff'], [1, 'rgba(255,255,255,0)']]));
    paint('smoke', 64, 64, (x, w) => radial(x, w, [[0, 'rgba(255,255,255,.55)'], [.5, 'rgba(255,255,255,.25)'], [1, 'rgba(255,255,255,0)']]));
    paint('streak', 64, 10, (x, w, h) => { const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.7, '#fff'); g.addColorStop(1, 'rgba(255,255,255,.2)'); x.fillStyle = g; x.beginPath(); x.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2); x.fill(); });
    paint('ring', 128, 128, (x) => { x.strokeStyle = '#fff'; for (const [lw, a] of [[14, .25], [8, .6], [4, 1]]) { x.globalAlpha = a; x.lineWidth = lw; x.beginPath(); x.arc(64, 64, 54, 0, Math.PI * 2); x.stroke(); } });
    paint('disc', 128, 128, (x, w) => radial(x, w, [[0, 'rgba(255,255,255,.05)'], [.75, 'rgba(255,255,255,.25)'], [.93, 'rgba(255,255,255,.9)'], [1, 'rgba(255,255,255,0)']]));
    paint('slash', 256, 256, (x) => { // crescent blade trail
      const g = x.createLinearGradient(0, 0, 256, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.55, 'rgba(255,255,255,.9)'); g.addColorStop(1, '#fff');
      x.fillStyle = g; x.beginPath(); x.arc(128, 150, 118, Math.PI * 1.08, Math.PI * 1.92); x.arc(128, 190, 112, Math.PI * 1.86, Math.PI * 1.14, true); x.closePath(); x.fill();
    });
    paint('shard', 32, 96, (x) => { const g = x.createLinearGradient(0, 0, 0, 96); g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(160,220,255,.5)'); x.fillStyle = g; x.beginPath(); x.moveTo(16, 0); x.lineTo(30, 96); x.lineTo(2, 96); x.closePath(); x.fill(); });
    paint('beam', 64, 256, (x) => { const g = x.createLinearGradient(0, 0, 64, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.5, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 256); x.globalCompositeOperation = 'destination-in'; const v = x.createLinearGradient(0, 0, 0, 256); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(.4, '#000'); v.addColorStop(1, '#000'); x.fillStyle = v; x.fillRect(0, 0, 64, 256); });
    paint('rune', 256, 256, (x) => { // magic circle drawn on the ground under casters
      x.strokeStyle = '#fff'; x.lineWidth = 6; x.beginPath(); x.arc(128, 128, 120, 0, 7); x.stroke(); x.lineWidth = 3; x.beginPath(); x.arc(128, 128, 98, 0, 7); x.stroke();
      for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; x.beginPath(); x.moveTo(128 + Math.cos(a) * 100, 128 + Math.sin(a) * 100); x.lineTo(128 + Math.cos(a) * (i % 2 ? 110 : 118), 128 + Math.sin(a) * (i % 2 ? 110 : 118)); x.stroke(); }
      for (const off of [0, Math.PI / 3]) { x.beginPath(); for (let i = 0; i <= 3; i++) { const a = off + i / 3 * Math.PI * 2 - Math.PI / 2; x[i ? 'lineTo' : 'moveTo'](128 + Math.cos(a) * 96, 128 + Math.sin(a) * 96); } x.stroke(); }
      x.beginPath(); x.arc(128, 128, 40, 0, 7); x.stroke();
    });
    paint('arrow', 96, 16, (x) => { x.fillStyle = '#e8dcc0'; x.fillRect(8, 7, 74, 2); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(96, 8); x.lineTo(80, 2); x.lineTo(80, 14); x.closePath(); x.fill(); x.fillStyle = '#c84'; x.beginPath(); x.moveTo(0, 2); x.lineTo(14, 8); x.lineTo(0, 14); x.closePath(); x.fill(); });
    paint('plus', 32, 32, (x) => { x.fillStyle = '#fff'; x.fillRect(12, 3, 8, 26); x.fillRect(3, 12, 26, 8); });
    paint('star', 32, 32, (x) => { x.fillStyle = '#fff'; x.beginPath(); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, r = i % 2 ? 4 : 16; x.lineTo(16 + Math.cos(a) * r, 16 + Math.sin(a) * r); } x.closePath(); x.fill(); });
    paint('shade', 4, 256, (x) => { const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(.45, 'rgba(0,0,0,0)'); g.addColorStop(.75, 'rgba(0,0,0,.25)'); g.addColorStop(1, 'rgba(0,0,0,.55)'); x.fillStyle = g; x.fillRect(0, 0, 4, 256); });
    paint('vign', 256, 256, (x, w) => radial(x, w, [[0, 'rgba(0,0,0,0)'], [.55, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.85)']]));
  }

  let SKCH = 1; const ak = k => window.RovSkin ? RovSkin.key(k, SKCH) : k; // art key: the chapter's costume when there is one
  function loadArt(units, bgName) {
    const L = S.load; let n = 0;
    const add = (key, url) => { if (!S.textures.exists(key)) { L.image(key, url); n++; } };
    add(bgName, `/art/${bgName}.jpg`);
    for (const u of units) {
      const a = ak(u.key); add('cut_' + a, `/art/cut/${artName(a)}.webp`);
      const P = POSES && POSES[a]; if (P) for (const p of Object.keys(P)) add(`pose_${a}_${p}`, `/art/pose/${a}_${p}.webp`);
    }
    if (!n) return Promise.resolve();
    return new Promise(r => { L.once('complete', r); L.start(); });
  }

  // ---------- the battle ----------
  async function playBattlePhaser(start) {
    skip = false;
    await loadPoses();
    const A = window.RovArt, E = window.RovEngine, st = E.create(start.units, start.seed);
    const U = {}; st.units.forEach(u => U[u.id] = u);
    const casts = [], taps = new Set();
    const stageEl = $('#stage'), fxl = $('#fx');
    $('#battle').classList.remove('hidden');
    const r0 = stageEl.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.round(r0.width * dpr), H = Math.round(r0.height * dpr), K = H / 600, narrow = r0.width / r0.height < 1;
    await boot(stageEl, W, H);
    stageEl.classList.add('phaser');
    // clean the field from the last battle
    S.tweens.killAll(); S.time.removeAllEvents(); S.children.removeAll(true); S.input.removeAllListeners();
    const cam = S.cameras.main; cam.setZoom(1); cam.centerOn(W / 2, H / 2); cam.resetFX && cam.resetFX();
    const k = (start.stage.art || ((start.stage.chapter || 1) - 1) % 6 + 1) - 1; SKCH = k + 1;
    // boss stages use a stormier, more dramatic version of the chapter's battlefield
    const bossFight = st.units.some(u => u.boss), bgKey = 'bg' + (k + 1) + (bossFight ? 'b' : '');
    await loadArt(st.units, bgKey);
    if (!S.textures.exists(bgKey) || S.textures.get(bgKey).key === '__MISSING') { await loadArt([], 'bg' + (k + 1)); }
    const BEND = S.game.renderer.type === Phaser.WEBGL && !/[?&]stiff\b/.test(location.search), SEG = 14;
    if (S._upd) S.events.off('update', S._upd);

    $('#autoBtn').textContent = 'Auto: ' + (auto ? 'ON' : 'OFF'); $('#autoBtn').classList.toggle('gold', auto);
    $('#bgLayer').innerHTML = '';
    if (window.Sfx) Sfx.music('battle');
    $('#stageName').textContent = start.stage.tower ? start.stage.chapterName : start.stage.arena ? `Arena · ${start.stage.chapterName}` : `${start.stage.chapter}-${start.stage.stage} · ${start.stage.chapterName || ''}`;

    // ---------- tween helpers (respect the speed button and Skip) ----------
    const sleep = ms => skip ? Promise.resolve() : wait(ms); // Skip: no timers, the rest of the fight resolves at once
    const tw = (targets, props, ms, ease = 'Sine.easeOut', extra = {}) => {
      if (skip) { if (!extra.yoyo) [].concat(targets).forEach(t => { for (const p in props) if (typeof props[p] === 'number') t[p] = props[p]; }); return Promise.resolve(); }
      return new Promise(r => S.tweens.add({ targets, ...props, duration: Math.max(1, ms / speed), ease, ...extra, onComplete: r, onStop: r }));
    };
    // run a list of keyframes one after another: [[props, ms, ease], ...]
    const seq = async (t, frames) => { for (const [p, ms, e] of frames) await tw(t, p, ms, e || 'Sine.easeInOut'); };

    // ---------- scenery ----------
    const bgUse = S.textures.exists(bgKey) ? bgKey : 'bg' + (k + 1), bgt = S.textures.get(bgUse).getSourceImage();
    const bs = Math.max(W / bgt.width, H / bgt.height) * 1.3; // extra margin: the camera pans and zooms on supers
    const bg = S.add.image(W / 2, H * .5 + (bgt.height * bs - H) * .12, bgUse).setScale(bs).setDepth(-100);
    if (!LOW) S.tweens.add({ targets: bg, x: W / 2 + W * .025, scale: bs * 1.025, duration: 22000, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    bg.setScrollFactor(.55); // background moves less than the fighters when the camera pans: depth
    bg.setTint(0xdedce6); // a touch darker than the heroes so they pop, but the arena stays bright and colourful
    { const gnd = S.add.graphics().setDepth(-58).setScrollFactor(.8);
      gnd.fillGradientStyle(0x0b0812, 0x0b0812, 0x0b0812, 0x0b0812, 0, 0, .22, .22); gnd.fillRect(-W * .2, H * .82, W * 1.4, H * .3);
      const lit = S.add.image(W * .5, H * .86, 'dot').setTint(0xfff1c8).setBlendMode('ADD').setDisplaySize(W * 1.1, H * .28).setAlpha(.16).setDepth(-57).setScrollFactor(.8); }
    // soft-focus copy of the background (shown behind supers): drawn tiny and stretched back up
    if (!S.textures.exists(bgUse + 'blur')) { const c = S.textures.createCanvas(bgUse + 'blur', 96, 96); c.getContext().drawImage(bgt, 0, 0, 96, 96); c.refresh(); }
    const bgBlur = S.add.image(bg.x, bg.y, bgUse + 'blur').setDisplaySize(bg.displayWidth, bg.displayHeight).setDepth(-99).setAlpha(0).setScrollFactor(.55);
    S.tweens.add({ targets: bgBlur, x: bg.x + W * .025, duration: 22000, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    S.add.image(0, 0, 'shade').setOrigin(0).setDisplaySize(W, H).setDepth(-90).setScrollFactor(0).setAlpha(.45);
    if (!LOW) {
      // light shafts through the trees (meadow) or moonbeams (ruins); a lava glow in the badlands
      if (k !== 1) for (let i = 0; i < 4; i++) {
        const ray = S.add.image(W * (.3 + i * .14), -H * .05, 'beam').setOrigin(.5, 0).setTint([0xfff2c8, 0, 0xb8c8ff, 0xd8ecff, 0xffe2a0, 0x9ae8ff][k]).setBlendMode('ADD')
          .setDisplaySize(W * (.06 + Math.random() * .05), H * 1.1).setAngle(18 + i * 4).setAlpha(.06 + Math.random() * .05).setDepth(-60).setScrollFactor(.7);
        S.tweens.add({ targets: ray, alpha: ray.alpha * 2.2, angle: ray.angle - 4, duration: 5000 + i * 1300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      } else {
        const glow = S.add.image(W / 2, H * 1.05, 'dot').setTint(0xff5a1a).setBlendMode('ADD').setDisplaySize(W * 1.4, H * .6).setAlpha(.18).setDepth(-60);
        S.tweens.add({ targets: glow, alpha: .3, duration: 1800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      }
      // low fog drifting across the battlefield, one band in front of the fighters for depth
      const fogTint = [0xffffff, 0xd8a070, 0xa8a0ff, 0xf0f6ff, 0xe8c890, 0x70c8e0][k];
      [[.62, -40, .22], [.78, -40, .16], [.97, 9580, .1]].forEach(([y, d, a], i) => {
        const fg = S.add.image(W * (i % 2 ? .7 : .3), H * y, 'smoke').setTint(fogTint).setDisplaySize(W * 1.1, H * .22).setAlpha(a).setDepth(d);
        S.tweens.add({ targets: fg, x: fg.x + (i % 2 ? -1 : 1) * W * .25, duration: 16000 + i * 4000, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      });
    }
    const tintBy = [0xfff4dc, 0xffd0b0, 0xc8d0ff, 0xe8f0ff, 0xffe6c0, 0xc0e8ff][k];
    // drifting air: pollen in the meadow, embers in the badlands, moonlit motes in the ruins
    if (!LOW) {
      const amb = [
        { tint: [0xfff3b0, 0xd8ff9a], speedY: { min: -12, max: -30 }, speedX: { min: -14, max: 14 }, scale: { start: .12, end: .04 }, alpha: { start: .9, end: 0 }, lifespan: 7000, frequency: 260 },
        { tint: [0xffb04a, 0xff6a2a, 0xffe08a], speedY: { min: -40, max: -90 }, speedX: { min: -20, max: 20 }, scale: { start: .14, end: 0 }, alpha: { start: 1, end: 0 }, lifespan: 4500, frequency: 120 },
        { tint: [0xbfd0ff, 0xffffff], speedY: { min: -6, max: -18 }, speedX: { min: -10, max: 10 }, scale: { start: .1, end: .03 }, alpha: { start: .8, end: 0 }, lifespan: 8000, frequency: 300 },
        { tint: [0xffffff, 0xe0f0ff], speedY: { min: 30, max: 60 }, speedX: { min: -30, max: -8 }, scale: { start: .12, end: .06 }, alpha: { start: .95, end: 0 }, lifespan: 7000, frequency: 70 },
        { tint: [0xffe0a0, 0xf0c070], speedY: { min: -4, max: 6 }, speedX: { min: -90, max: -40 }, scale: { start: .08, end: .02 }, alpha: { start: .7, end: 0 }, lifespan: 5000, frequency: 90 },
        { tint: [0xbff4ff, 0xffffff], speedY: { min: -30, max: -60 }, speedX: { min: -6, max: 6 }, scale: { start: .06, end: .14 }, alpha: { start: .8, end: 0 }, lifespan: 6000, frequency: 200 },
      ][k];
      const e = S.add.particles(0, 0, 'dot', { ...amb, x: { min: 0, max: W }, y: { min: H * .25, max: H * 1.05 }, blendMode: 'ADD',
        speedY: { min: amb.speedY.min * K, max: amb.speedY.max * K }, speedX: { min: amb.speedX.min * K, max: amb.speedX.max * K },
        scale: { start: amb.scale.start * K, end: amb.scale.end * K } });
      e.setDepth(-50); e.fastForward(6000);
    }
    const vign = S.add.image(W / 2, H / 2, 'vign').setDisplaySize(W * 1.15, H * 1.15).setDepth(9600).setAlpha(.55);
    const dimR = S.add.rectangle(0, 0, W, H, 0x000000).setOrigin(0).setDepth(9000).setAlpha(0);
    const wash = S.add.rectangle(0, 0, W, H, 0xffffff).setOrigin(0).setDepth(9010).setAlpha(0).setBlendMode('ADD').setScrollFactor(0);
    vign.setScrollFactor(0); dimR.setScrollFactor(0);

    // ---------- formation ----------
    const FRONT = { tank: 0, warrior: 1, enemy: 1, titan: 0 }, RANGED_ENEMY = new Set(['shaman', 'imp', 'wraith', 'naga']);
    const isRanged = u => u.side === 'a' ? !(u.role in FRONT) : RANGED_ENEMY.has(u.key);
    // Hero Wars style: the team stands as a loose group on the arena floor, two staggered rows, front fighters nearest the middle
    const SLOTS = narrow ? [[41, 60], [32, 71], [28, 51], [20, 63], [17, 49]] : [[43, 65], [33, 80], [31, 56], [20, 72], [14, 58]];
    const GROUND = narrow ? [50, 75] : [56, 81]; // y range of the floor where fighters stand, in % of the stage
    const place = side => {
      const list = st.units.filter(u => u.side === side).sort((a, b) => (isRanged(a) - isRanged(b)) || a.id.localeCompare(b.id));
      list.forEach((u, i) => { const s = SLOTS[i % SLOTS.length]; u._x = side === 'a' ? s[0] : 100 - s[0]; u._y = s[1]; });
    };
    place('a'); place('e');

    // ---------- fighters: a rig of legs + torso (pivoting at the waist) + painted pose frames ----------
    const F = {};
    for (const u of st.units) {
      const tex = S.textures.exists('cut_' + ak(u.key)) ? 'cut_' + ak(u.key) : 'dot';
      const src = S.textures.get(tex).getSourceImage(), TW = src.width, TH = src.height;
      const depthK = .82 + .23 * Math.max(0, Math.min(1, (u._y - GROUND[0]) / (GROUND[1] - GROUND[0]))); // nearer = bigger
      const bw = W * (narrow ? .26 : .17) * depthK * (A.SIZE[u.key] || 1) * (u.boss ? 1.4 : u.role === 'titan' ? 1.35 : 1), sc = bw / TW;
      const flip = u.side === 'e' && u.role !== 'enemy', dir = u.side === 'a' ? 1 : -1;
      const hx = u._x / 100 * W, hy = u._y / 100 * H;
      const c = S.add.container(hx, hy).setDepth(hy);
      const shadow = S.add.ellipse(0, 0, bw * .62, bw * .13, 0x000000, .55);
      const b = S.add.container(0, 0);
      const legs = S.add.image(0, 0, tex).setOrigin(.5, 1).setScale(sc).setFlipX(flip).setCrop(0, TH * .54, TW, TH * .46);
      const torso = S.add.image(0, -bw * .43, tex).setOrigin(.5, .57).setScale(sc).setFlipX(flip).setCrop(0, 0, TW, TH * .6);
      // WebGL: the whole painting becomes a bendable strip (a "spine" of points) so the body curves
      // like a rigged character instead of swinging as a stiff board
      let rope = null;
      if (BEND) {
        const pts = []; for (let i = 0; i < SEG; i++) pts.push({ x: 0, y: -TH + TH * i / (SEG - 1) });
        rope = S.add.rope(0, 0, tex, null, pts, false).setScale(sc).setFlipX(flip);
        legs.setVisible(false); torso.setVisible(false);
      }
      const pose = S.add.image(0, 0, tex).setOrigin(0).setVisible(false);
      const halo = S.add.image(0, -bw * .45, 'dot').setTint(col(u.color)).setBlendMode('ADD').setAlpha(0).setScale(bw / 64 * 1.3);
      b.add([halo, legs, torso, pose]); if (rope) b.addAt(rope, 1);
      const bars = S.add.graphics();
      c.add([shadow, b, bars]);
      const f = F[u.id] = { u, c, b, legs, torso, rope, pose, halo, bars, shadow, bw, sc, flip, dir, hx, hy, TW, TH, posed: null,
        rig: { lean: 0, sq: 1, cur: 0, vel: 0, scur: 1, svel: 0, ph: Math.random() * 6.28 } };
      // idle: the torso breathes and sways a little, each fighter on its own rhythm
      f.idle = S.tweens.add({ targets: rope ? { scaleY: sc, y: 0 } : torso, scaleY: sc * 1.025, y: torso.y - bw * .006, duration: 1100 + Math.random() * 500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: Math.random() * 900 });
      f.glow = S.tweens.add({ targets: halo, alpha: .55, scale: halo.scale * 1.12, duration: 520, yoyo: true, repeat: -1, paused: true });
    }
    const boss = st.units.find(u => u.boss);
    document.getElementById('bossBar')?.remove();
    if (boss) stageEl.insertAdjacentHTML('beforeend', `<div id="bossBar" class="bossbar"><span>${boss.name}</span><i><b></b></i></div>`);

    // ---------- HUD (page elements, same as before) ----------
    $('#hud').innerHTML = st.units.filter(u => u.side === 'a').map(u => `<button class="pt" id="p_${u.id}" data-id="${u.id}" style="--c:${u.color}">
      <span class="ring"><span class="face">${A.face && A.face(u.key) ? `<img class="art" src="${A.face(ak(u.key))}" alt="">` : A.sprite(u)}</span></span><span class="pn">${u.name.split(' ')[0]}</span><span class="php"><b></b></span><span class="pen"><b></b></span><span class="go">TAP!</span></button>`).join('');
    document.querySelectorAll('.pt').forEach(p => p.onclick = () => tap(p.dataset.id));
    function tap(id) {
      const u = U[id];
      if (u.hp > 0 && u.energy >= 100) { taps.add(id); $('#p_' + id).classList.add('tapped'); }
      else if (u.hp > 0) toast(`${u.name.split(' ')[0]}'s super charges as they fight (${u.energy}%)`);
    }
    // tapping a hero on the field also fires their super
    S.input.on('pointerdown', p => {
      const hit = st.units.filter(u => u.side === 'a' && u.hp > 0).find(u => { const f = F[u.id]; return Math.abs(p.worldX - f.c.x) < f.bw * .32 && p.worldY < f.c.y && p.worldY > f.c.y - f.bw; });
      if (hit) tap(hit.id);
    });
    $('#tip').textContent = 'Move your hero with Back / Forward. Press SUPER when the energy bar is full.';
    if (window.Sfx) { Sfx.unlock(); $('#muteBtn').textContent = Sfx.muted ? '🔇' : '🔊'; $('#muteBtn').onclick = () => { $('#muteBtn').textContent = Sfx.toggle() ? '🔇' : '🔊'; }; }
    const leadOf = () => st.units.find(u => u.side === 'a' && u.hp > 0);
    function nudge(dx) {
      const lead = leadOf(); if (!lead) return; const f = F[lead.id]; if (f.busy) return;
      lead._x = Math.max(10, Math.min(40, lead._x + dx)); f.hx = lead._x / 100 * W;
      walkTo(lead.id, f.hx, f.hy, 420, { face: dx > 0 ? 1 : -1 });
    }
    $('#backBtn').onclick = () => nudge(-4);
    $('#fwdBtn').onclick = () => nudge(4);
    $('#superBtn').onclick = () => { const lead = leadOf(); if (lead) tap(lead.id); };

    // ---------- page overlay helpers (cut-in banner, titles, stars stay as styled page elements) ----------
    const anim = (node, frames, ms, opt = {}) => skip || !node ? Promise.resolve() : node.animate(frames, { duration: ms / speed, easing: 'ease-out', ...opt }).finished.catch(() => {});
    const stageRect = () => stageEl.getBoundingClientRect();
    function spawn(cls, x, y, html = '') { const d = document.createElement('div'); d.className = 'fx ' + cls; d.style.left = x + 'px'; d.style.top = y + 'px'; d.innerHTML = html; fxl.appendChild(d); return d; }
    const kill = (n, p) => p.then(() => n.remove());

    // ---------- combo counter and damage totals ----------
    const dealt = {}, healed = {};
    let comboN = 0, comboT = null;
    function combo() {
      if (skip) return; comboN++; clearTimeout(comboT); comboT = setTimeout(() => { comboN = 0; const c = document.getElementById('combo'); c && c.classList.remove('on'); }, 1800 / speed);
      if (comboN < 3) return;
      let c = document.getElementById('combo'); if (!c) { c = document.createElement('div'); c.id = 'combo'; c.className = 'combo'; stageEl.appendChild(c); }
      c.innerHTML = `<b>${comboN}</b><small>HITS!</small>`; c.classList.add('on'); c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop');
    }
    // ---------- positions ----------
    // ---------- pets: like Hero Wars, a hero's patron pet runs beside them and pounces now and then ----------
    // (looks only: who wins is decided by the same fight the server checks)
    const PET = {};
    if (S._petUpd) S.events.off('update', S._petUpd);
    for (const u of st.units) { const pt = u.side === 'a' && (window.RovPets || {})[u.key], f = F[u.id]; if (!pt) continue;
      const glow = S.add.image(f.c.x, f.c.y, 'dot').setTint(col(pt.color)).setBlendMode('ADD').setAlpha(.45).setScale(f.bw / 64 * .55, f.bw / 64 * .2);
      const t = S.add.text(f.c.x - f.dir * f.bw * .55, f.c.y, pt.glyph, { fontSize: Math.round(f.bw * .42) + 'px' }).setOrigin(.5, 1).setScale(-f.dir || 1, 1);
      t.setDepth(f.c.depth + 1); glow.setDepth(f.c.depth);
      PET[u.id] = { t, glow, pt, x: t.x, y: t.y, busy: false }; }
    S._petUpd = (time) => { for (const id in PET) { const p = PET[id], f = F[id]; if (p.busy) continue;
      const dead = U[id].hp <= 0, tx = f.c.x + f.b.x + f.dir * f.bw * .32, ty = f.c.y + f.bw * .1;
      const dx = tx - p.x; p.x += dx * .12; p.y += (ty - p.y) * .12; const run = Math.abs(dx) > 2 * K;
      p.t.setPosition(p.x, p.y - (dead ? 0 : run ? Math.abs(Math.sin(time / 90)) * 10 * K : Math.abs(Math.sin(time / 380)) * 3 * K));
      p.t.setAlpha(dead ? .35 : 1); p.t.setAngle(dead ? -f.dir * 70 : run ? Math.sin(time / 90) * 8 : 0); p.glow.setPosition(p.x, p.y).setAlpha(dead ? 0 : .45);
      p.t.setDepth(f.c.depth + f.bw * .15); p.glow.setDepth(f.c.depth + f.bw * .14); } };
    S.events.on('update', S._petUpd);
    async function petPounce(srcId, tgtId) { const p = PET[srcId]; if (!p || p.busy || skip || !F[tgtId] || U[srcId].hp <= 0) return;
      p.busy = true; const q = pos(tgtId, 'feet'), back = { x: p.x, y: p.y }, d = fdir(srcId);
      SX().shoot && SX().shoot();
      await new Promise(r => S.tweens.add({ targets: p.t, x: q.x - d * F[tgtId].bw * .25, y: q.y - F[tgtId].bw * .3, angle: d * 25, duration: 230 / speed, ease: 'Quad.easeOut', onComplete: r }));
      burst(q.x, q.y - F[tgtId].bw * .4, { n: 14, tint: [col(p.pt.color), 0xffffff], sp: [90, 280], life: [250, 500], size: .55 });
      await new Promise(r => S.tweens.add({ targets: p.t, x: back.x, y: back.y, angle: 0, duration: 260 / speed, ease: 'Quad.easeIn', onComplete: r }));
      p.x = back.x; p.y = back.y; p.busy = false; }
    function pos(id, part = 'mid') {
      const f = F[id], x = f.c.x + f.b.x, y = f.c.y + f.b.y;
      return { x, y: part === 'feet' ? f.c.y : part === 'head' ? y - f.bw * .82 : y - f.bw * .45, w: f.bw, h: f.bw };
    }
    const fdir = id => F[id].dir;

    // ---------- health / energy bars ----------
    function drawBars(id) {
      const u = U[id], f = F[id], g = f.bars, w = f.bw * .5, x = -w / 2, y = -f.bw * .98, h = Math.max(4, 7 * K), eh = Math.max(3, 4 * K);
      g.clear(); if (u.hp <= 0) return;
      const hp = Math.max(0, u.hp / u.maxHp), low = hp < .25;
      g.fillStyle(0x000000, .6).fillRoundedRect(x - 2, y - 2, w + 4, h + eh + 6, 3);
      g.fillStyle(u.side === 'a' ? (low ? 0xff5040 : 0x5fe06a) : 0xff4a3a, 1).fillRect(x, y, w * hp, h);
      if (u.shield > 0) g.fillStyle(0xbfe8ff, .85).fillRect(x, y, w * Math.min(1, u.shield / u.maxHp), h * .45);
      g.fillStyle(u.energy >= 100 ? 0xffe14a : 0xd8a020, 1).fillRect(x, y + h + 2, w * u.energy / 100, eh);
    }
    function setBars(id) {
      const u = U[id], f = F[id], hp = Math.max(0, 100 * u.hp / u.maxHp);
      drawBars(id);
      const ready = u.hp > 0 && u.energy >= 100;
      if (ready && f.glow.isPaused()) f.glow.resume(); else if (!ready && !f.glow.isPaused()) { f.glow.pause(); f.halo.setAlpha(0); }
      if (u.boss) { const bb = document.querySelector('#bossBar b'); if (bb) bb.style.width = hp + '%'; }
      if (u.side === 'a') {
        const p = $('#p_' + id); p.style.setProperty('--en', u.energy); p.querySelector('.php b').style.width = hp + '%';
        p.classList.toggle('ready', ready); p.classList.toggle('dead', u.hp <= 0);
      }
    }
    S.time.addEvent({ delay: 240, loop: true, callback: () => { if (skip || LOW) return; st.units.forEach(u => { const f = F[u.id];
      if (u.side === 'a' && u.hp > 0 && u.energy >= 100) burst(f.c.x + rnd(-.25, .25) * f.bw, f.c.y - rnd(.1, .7) * f.bw, { tex: 'star', n: 1, tint: [0xffe14a, 0xffffff], sp: [10, 40], ang: [260, 280], life: [600, 900], size: .45, grav: -80, depth: f.c.depth + 1 }); }); } });
    // low-health bars blink
    S.time.addEvent({ delay: 450, loop: true, callback: () => st.units.forEach(u => { const f = F[u.id]; if (u.hp > 0 && u.hp / u.maxHp < .25) f.bars.setAlpha(f.bars.alpha < 1 ? 1 : .45); else f.bars.setAlpha(1); }) });

    // ---------- particles ----------
    let superNow = false;
    const FXS = narrow ? 1.25 : 1.4; // effects scale with the bigger fighters
    function burst(x, y, o = {}) {
      if (skip) return null;
      const life = o.life || [300, 650], n = LOW ? Math.ceil((o.n || 12) / 3) : lite ? Math.ceil((o.n || 12) / 2) : (o.n || 12);
      const e = S.add.particles(0, 0, o.tex || 'dot', {
        speed: { min: (o.sp ? o.sp[0] : 80) * K * FXS, max: (o.sp ? o.sp[1] : 260) * K * FXS },
        angle: { min: o.ang ? o.ang[0] : 0, max: o.ang ? o.ang[1] : 360 },
        lifespan: { min: life[0], max: life[1] }, scale: { start: (o.size || .45) * K * FXS, end: (o.end != null ? o.end : 0) * K * FXS },
        alpha: { start: o.alpha || 1, end: 0 }, tint: o.tint != null ? o.tint : 0xffffff, gravityY: (o.grav || 0) * K,
        rotate: o.rot ? { min: 0, max: 360 } : 0, blendMode: o.blend || 'ADD', emitting: false,
        ...(o.extra || {}),
      });
      e.setDepth(o.depth || 8500); e.explode(n, x, y);
      S.time.delayedCall(life[1] + 120, () => e.destroy());
      return e;
    }
    function ring(x, y, color, size = 120, ms = 500, flat = 1, tex = 'ring') {
      if (skip) return Promise.resolve();
      const r = S.add.image(x, y, tex).setTint(col(color)).setBlendMode('ADD').setDepth(8400).setScale(.1 * K, .1 * K * flat);
      return tw(r, { scaleX: size * FXS * K / 128 * 1.6, scaleY: size * FXS * K / 128 * 1.6 * flat, alpha: 0 }, ms, 'Cubic.easeOut').then(() => r.destroy());
    }
    function slash(x, y, d, color = '#ffe6c0', size = 1, rot = 0) {
      if (skip) return;
      const s = S.add.image(x, y, 'slash').setTint(col(color)).setBlendMode('ADD').setDepth(8600).setFlipX(d < 0).setAngle(rot + rnd(-25, 25)).setScale(.25 * K * size).setAlpha(1);
      tw(s, { scale: .75 * K * size * FXS, alpha: 0 }, 300, 'Cubic.easeOut').then(() => s.destroy());
      // a second, thinner cross-cut and a bright core make melee hits read clearly, like Hero Wars
      const s2 = S.add.image(x, y, 'slash').setTint(0xffffff).setBlendMode('ADD').setDepth(8601).setFlipX(d > 0).setAngle(rot + 70 + rnd(-15, 15)).setScale(.2 * K * size * FXS, .12 * K * size * FXS);
      tw(s2, { scaleX: .7 * K * size * FXS, alpha: 0 }, 260, 'Cubic.easeOut').then(() => s2.destroy());
    }
    function crack(x, y, len = 70) {
      if (skip) return; const g = S.add.graphics().setDepth(c0(y) - 1);
      g.lineStyle(Math.max(2, 3 * K), 0x1a0e06, .85);
      for (let i = 0; i < 7; i++) { let a = rnd(0, Math.PI * 2), px = x, py = y; g.beginPath(); g.moveTo(px, py); for (let s = 0; s < 4; s++) { a += rnd(-.5, .5); px += Math.cos(a) * len * K / 4; py += Math.sin(a) * len * K / 4 * .35; g.lineTo(px, py); } g.strokePath(); }
      S.tweens.add({ targets: g, alpha: 0, delay: 700, duration: 700, onComplete: () => g.destroy() });
    }
    const c0 = y => y; // ground-level depth helper
    function dust(x, y, n = 8) { burst(x, y, { tex: 'smoke', n, sp: [30, 120], ang: [190, 350], life: [400, 800], size: .7, end: 1.2, tint: 0xc8b088, alpha: .7, blend: 'NORMAL', grav: -20, depth: y + 1 }); }
    function screenFlash(color, ms = 380, peak = .5) {
      if (skip) return; const r = S.add.rectangle(0, 0, W, H, col(color)).setOrigin(0).setDepth(9700).setAlpha(peak).setScrollFactor(0).setBlendMode('ADD');
      tw(r, { alpha: 0 }, ms, 'Quad.easeOut').then(() => r.destroy());
    }
    let zoomBase = 1;
    function shake(power = 8, ms = 320) { if (!skip) cam.shake(ms / speed, power / 1000 * 1.2); }
    function punch(k2 = 1) { if (skip) return; S.tweens.add({ targets: cam, zoom: zoomBase * (1 + .035 * k2), duration: 70 / speed, yoyo: true, ease: 'Quad.easeOut', onComplete: () => cam.setZoom(zoomBase) }); }
    function number(id, text, cls) {
      if (skip) return;
      const p = pos(id, 'head'), crit = cls === 'crit';
      const C = { dodge: ['#d8f6ff', '#1d4a6a'], block: ['#e2e8ff', '#2a3a78'], dmg: ['#fff4e8', '#b0180c'], crit: ['#ffe14a', '#8a2a00'], heal: ['#8aff8a', '#0a5a1a'], shield: ['#c8ecff', '#14466a'], buff: ['#ffc06a', '#6a3000'] }[cls] || ['#fff', '#000'];
      const t = S.add.text(0, 0, String(text).replace(/^CRIT\s*/i, ''), { fontFamily: 'Nunito, "Arial Black", Arial, sans-serif', fontStyle: '900', fontSize: Math.round((crit ? 60 : 42) * K) + 'px', color: C[0], stroke: C[1], strokeThickness: Math.round(9 * K) }).setOrigin(.5);
      const box = S.add.container(p.x + rnd(-18, 18) * K, p.y, [t]).setDepth(9550).setScale(.3).setAlpha(0);
      if (crit) box.add(S.add.text(0, -32 * K, 'CRITICAL', { fontFamily: 'Nunito, Arial, sans-serif', fontStyle: '900', fontSize: Math.round(16 * K) + 'px', color: '#fff', stroke: '#8a2a00', strokeThickness: Math.round(5 * K) }).setOrigin(.5));
      seq(box, [[{ scale: crit ? 1.35 : 1.15, alpha: 1, y: p.y - 30 * K }, 160, 'Back.easeOut'], [{ scale: 1, y: p.y - 55 * K }, 380, 'Sine.easeOut'], [{ y: p.y - 100 * K, alpha: 0 }, 420, 'Sine.easeIn']]).then(() => box.destroy());
    }

    // ---------- poses ----------
    const hasPose = (id, p) => !!(POSES[ak(U[id].key)] && POSES[ak(U[id].key)][p] && S.textures.exists(`pose_${ak(U[id].key)}_${p}`));
    function setPose(id, p) {
      const f = F[id], m = p && hasPose(id, p) && POSES[ak(U[id].key)][p];
      if (!m) { f.pose.setVisible(false); if (f.rope) f.rope.setVisible(true); else { f.legs.setVisible(true); f.torso.setVisible(true); } f.posed = null; return; }
      // pose boxes are in % of the original painting's box (not always square)
      const bx = f.TW * f.sc, by = f.TH * f.sc, L = f.flip ? 100 - m.l - m.w : m.l;
      f.pose.setTexture(`pose_${ak(U[id].key)}_${p}`).setFlipX(f.flip).setPosition(-bx / 2 + bx * L / 100, -by + by * m.t / 100).setDisplaySize(bx * m.w / 100, by * m.h / 100).setVisible(true);
      f.legs.setVisible(false); f.torso.setVisible(false); if (f.rope) f.rope.setVisible(false); f.posed = p;
    }
    async function posed(id, list) { // list: [[pose, ms], ...]; ends back on the normal picture
      if (skip || !POSES[ak(U[id].key)]) return;
      for (const [p, ms] of list) { if (hasPose(id, p)) setPose(id, p); await sleep(ms); }
      if (U[id].hp > 0 && !F[id].walking) setPose(id, null);
    }
    function flash(id, color = 0xffffff, ms = 90) {
      const f = F[id]; paint(f, 'fill', color);
      S.time.delayedCall(ms * .7, () => paint(f, f.frozen ? 'tint' : 'clear', 0x9fdcff));
    }
    function paint(f, mode, color) {
      [f.legs, f.torso, f.pose].forEach(i => mode === 'fill' ? i.setTintFill(color) : mode === 'tint' ? i.setTint(color) : i.clearTint());
      if (f.rope) { f.rope.tintFill = mode === 'fill'; f.rope.setColors(mode === 'clear' ? 0xffffff : color); }
    }
    // body lean keyframes. Angles are given as before (degrees on screen); on the bending rig they
    // become a lean of the spine toward (+) or away from (-) the way the fighter faces.
    const torsoTw = (id, frames) => {
      if (skip) return Promise.resolve();
      const f = F[id];
      if (!f.rope) return seq(f.torso, frames);
      return seq(f.rig, frames.map(([p, ms, e]) => [{ lean: p.angle * f.dir / 55 }, ms, e]));
    };
    // per-frame rig update: springs give overshoot and follow-through (hair, capes, heads lag behind)
    let hold = 0, lite = false, slowT = 0;
    S._upd = (time, dt) => {
      // slow phone? halve the particles so the fight stays smooth
      if (!lite && S.game.loop.actualFps < 32) { slowT += dt; if (slowT > 2500) lite = true; } else slowT = 0;
      for (const id in F) {
        const f = F[id], r = f.rig, dead = U[id].hp <= 0;
        const idleOn = !dead && !f.frozen && !hold;
        const sway = idleOn ? Math.sin(time / 2300 + r.ph) * .018 : 0, breathe = idleOn ? Math.sin(time / 260 / 1.6 + r.ph) * .014 : 0;
        if (!hold) {
          r.vel += (r.lean + sway - r.cur) * .16; r.vel *= .74; r.cur += r.vel;
          r.svel += (r.sq + breathe - r.scur) * .2; r.svel *= .7; r.scur += r.svel;
        }
        // shadow shrinks while the body is in the air
        f.shadow.setScale(1 - Math.min(.6, Math.max(0, -f.b.y) / f.bw));
        if (!f.rope || !f.rope.visible) continue;
        const pts = f.rope.points, TW = f.TW, TH = f.TH, lag = r.cur - (r.lean + sway);
        for (let i = 0; i < SEG; i++) {
          const h = 1 - i / (SEG - 1);                  // 1 = head, 0 = feet
          const bend = r.cur * TW * h * h + lag * TW * .9 * Math.max(0, h - .65);
          pts[i].x = bend * f.dir; pts[i].y = -TH * h * r.scur;
        }
        f.rope.dirty = true;
      }
    };
    S.events.on('update', S._upd);
    // hit-stop: everything freezes for a few frames on impact so blows feel heavy
    async function hitstop(ms) {
      if (skip || LOW) return;
      if (!hold++) S.tweens.pauseAll();
      await new Promise(r => setTimeout(r, ms));
      if (!--hold) S.tweens.resumeAll();
    }

    // ---------- walking ----------
    function gait(id, on, run) {
      const f = F[id];
      f.walking = on;
      if (f.gaitEv) { f.gaitEv.remove(); f.gaitEv = null; } if (f.bob) { f.bob.stop(); f.bob = null; f.b.y = 0; f.b.angle = 0; }
      if (!on || skip) { if (!on && f.posed && f.posed.startsWith('walk') && U[id].hp > 0) setPose(id, null); return; }
      const step = (run ? 300 : 440) / speed;
      if (hasPose(id, 'walk1')) { let n = 0; setPose(id, 'walk1'); f.gaitEv = S.time.addEvent({ delay: step / 2, loop: true, callback: () => setPose(id, ++n % 2 ? 'walk2' : 'walk1') }); }
      f.bob = S.tweens.add({ targets: f.b, y: -f.bw * (run ? .045 : .03), angle: f.dir * (run ? 4 : 2), duration: step / 2, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    async function walkTo(id, x, y, ms, o = {}) {
      const f = F[id], tok = {}; f.walkTok = tok; f.walking = true;
      if (f.move) f.move.stop();
      gait(id, true, o.run);
      const puff = !skip && !LOW ? S.time.addEvent({ delay: (o.run ? 110 : 200) / speed, loop: true, callback: () => dust(f.c.x, f.c.y, 2) }) : null;
      if (skip) { f.c.setPosition(x, y); }
      else await new Promise(r => { f.move = S.tweens.add({ targets: f.c, x, y, duration: Math.max(1, ms / speed), ease: o.ease || 'Linear', onComplete: r, onStop: r, onUpdate: () => f.c.setDepth(f.c.y + (f.lift || 0)) }); });
      puff && puff.remove(); if (f.walkTok === tok) gait(id, false);
    }
    async function runTo(id, tid) {
      const f = F[id], t = F[tid];
      const tx = t.c.x - f.dir * t.bw * .55, ty = t.c.y + 1;
      f.lift = 5; f.busy = true;
      const dist = Math.hypot(tx - f.c.x, ty - f.c.y) / K, ms = Math.max(280, Math.min(700, dist * 1.4));
      if (!skip && !LOW) trail(id, ms);
      await walkTo(id, tx, ty, ms, { run: true, ease: 'Sine.easeIn' });
      return async () => { await walkTo(id, f.hx, f.hy, ms * 1.15, { ease: 'Sine.easeInOut' }); f.lift = 0; f.c.setDepth(f.hy); f.busy = false; };
    }

    // ---------- attack bodies ----------
    async function swing(id, big) {
      const d = fdir(id), w = big ? 1.35 : 1;
      if (hasPose(id, 'strike')) posed(id, [['windup', big ? 200 : 150], ['strike', big ? 320 : 260]]);
      const f = F[id];
      seq(f.b, [[{ scaleX: 1.04, scaleY: .95 }, (big ? 460 : 360) * .3], [{ scaleX: .97, scaleY: 1.04, x: d * 8 * K }, (big ? 460 : 360) * .3], [{ scaleX: 1, scaleY: 1, x: 0 }, (big ? 460 : 360) * .4]]);
      await torsoTw(id, [[{ angle: -d * 16 * w }, (big ? 460 : 360) * .35, 'Quad.easeOut'], [{ angle: d * 24 * w }, (big ? 460 : 360) * .27, 'Cubic.easeIn'], [{ angle: 0 }, (big ? 460 : 360) * .38]]);
    }
    async function spin(id) {
      posed(id, [['windup', 120], ['strike', 300]]);
      const f = F[id], p = pos(id), d = fdir(id);
      slash(p.x + d * 20 * K, p.y, d, '#ffd9a0', 1.1); S.time.delayedCall(160 / speed, () => { const q = pos(id); slash(q.x + d * 30 * K, q.y + 10 * K, -d, '#ffd9a0', 1); });
      burst(p.x, p.y, { tex: 'streak', n: 10, sp: [200, 420], life: [200, 380], size: .9, tint: 0xffe0a0, extra: ALONG });
      await seq(f.b, [[{ scaleX: -1 }, 190, 'Sine.easeInOut'], [{ scaleX: 1 }, 190, 'Sine.easeInOut']]);
    }
    async function leap(id) {
      posed(id, [['windup', 260], ['strike', 300]]);
      const f = F[id], d = fdir(id);
      torsoTw(id, [[{ angle: -d * 18 }, 260], [{ angle: d * 22 }, 180], [{ angle: 0 }, 80]]);
      await seq(f.b, [[{ scaleX: 1.08, scaleY: .9, y: 4 * K }, 80], [{ scaleX: .95, scaleY: 1.06, y: -80 * K }, 210, 'Quad.easeOut'], [{ scaleX: 1.12, scaleY: .86, y: 0 }, 160, 'Quad.easeIn'], [{ scaleX: 1, scaleY: 1 }, 80]]);
      if (!skip) { const ft = pos(id, 'feet'); shake(7); punch(.8); dust(ft.x + d * 30 * K, ft.y, 12); crack(ft.x + d * 40 * K, ft.y, 60); ring(ft.x + d * 40 * K, ft.y, '#ffe0a0', 100, 380, .35); }
    }
    async function bash(id) {
      posed(id, [['windup', 170], ['strike', 280]]);
      const f = F[id], d = fdir(id);
      torsoTw(id, [[{ angle: -d * 10 }, 170], [{ angle: d * 14 }, 120], [{ angle: 0 }, 130]]);
      await seq(f.b, [[{ x: -d * 12 * K }, 170], [{ x: d * 26 * K, scaleX: 1.06, scaleY: 1.06 }, 110, 'Quad.easeIn'], [{ x: 0, scaleX: 1, scaleY: 1 }, 140]]);
      if (!skip) { const p = pos(id); ring(p.x + d * 50 * K, p.y, '#cfe0ff', 80, 320, .6); burst(p.x + d * 50 * K, p.y, { n: 8, tint: 0xcfe0ff, sp: [120, 260] }); }
    }
    async function drawBow(id) {
      posed(id, [['windup', 300], ['strike', 260]]);
      const f = F[id], d = fdir(id);
      torsoTw(id, [[{ angle: -d * 12 }, 290], [{ angle: d * 6 }, 70], [{ angle: 0 }, 70]]);
      await seq(f.b, [[{ x: -d * 9 * K, scaleX: 1.02, scaleY: .98 }, 290], [{ x: 0, scaleX: 1, scaleY: 1 }, 130]]);
    }
    function rune(x, y, color, size, ms) {
      if (skip) return; const r = S.add.image(x, y, 'rune').setTint(col(color)).setBlendMode('ADD').setDepth(y - 2).setScale(.1 * K, .035 * K).setAlpha(0);
      S.tweens.add({ targets: r, scaleX: size * K / 128, scaleY: size * K / 128 * .34, alpha: .95, duration: 220 / speed, ease: 'Back.easeOut' });
      S.tweens.add({ targets: r, angle: 160, duration: ms / speed });
      S.tweens.add({ targets: r, alpha: 0, delay: ms * .7 / speed, duration: ms * .3 / speed, onComplete: () => r.destroy() });
    }
    async function castPose(id, color) {
      posed(id, [['windup', 240], ['strike', 260]]);
      const f = F[id], ft = pos(id, 'feet');
      rune(ft.x, ft.y, color, 52, 700);
      burst(ft.x, ft.y - f.bw * .2, { n: 8, tint: col(color), sp: [20, 60], ang: [250, 290], life: [400, 700], size: .25, grav: -60 });
      torsoTw(id, [[{ angle: -fdir(id) * 8 }, 230], [{ angle: 0 }, 150]]);
      await seq(f.b, [[{ y: -9 * K, scaleY: 1.03 }, 230], [{ y: 0, scaleY: 1 }, 150]]);
    }
    function trail(id, ms) { // speed afterimages in the hero's colour while dashing in
      const f = F[id], n = Math.max(3, Math.round(ms / 70));
      for (let i = 0; i < n; i++) S.time.delayedCall(i * ms / n / speed, () => {
        const key = f.posed && S.textures.exists('pose_' + ak(U[id].key) + '_' + f.posed) ? null : 'cut_' + ak(U[id].key); if (!key || !S.textures.exists(key)) return;
        const g = S.add.image(f.c.x + f.b.x, f.c.y + f.b.y, key).setOrigin(.5, 1).setScale(f.sc).setFlipX(f.flip).setTintFill(col(U[id].color)).setAlpha(.35).setBlendMode('ADD').setDepth(f.c.depth - 1);
        tw(g, { alpha: 0, x: g.x - f.dir * f.bw * .12 }, 260).then(() => g.destroy());
      });
    }
    // big hits launch the target: up, spinning, back down with a bounce and a cloud of dust
    async function launch(id, power = 1) {
      const f = F[id]; if (skip || LOW || !f || f.launching) return; f.launching = true;
      const d = fdir(id), x0 = f.c.x, y0 = f.c.y, up = f.bw * .42 * power, back = -d * f.bw * .3 * power;
      const spin = S.tweens.add({ targets: f.b, angle: -d * 360 * (power > 1.2 ? 1 : 0) - d * 25, duration: 520 / speed, ease: 'Cubic.easeOut' });
      await tw(f.c, { x: x0 + back * .6, y: y0 - up }, 230, 'Cubic.easeOut');
      await tw(f.c, { x: x0 + back, y: y0 }, 260, 'Quad.easeIn');
      spin.stop(); f.b.angle = 0; dust(f.c.x, f.c.y, 10); shake(6, 200); crack(f.c.x, f.c.y + 2, f.bw * .5 / K);
      await tw(f.c, { y: y0 - up * .18 }, 110, 'Quad.easeOut'); await tw(f.c, { y: y0 }, 120, 'Quad.easeIn');
      if (U[id].hp > 0) await tw(f.c, { x: x0 }, 380, 'Sine.easeInOut'); f.launching = false;
    }
    function speedLines(color, ms = 700) { // anime-style speed lines rushing to the middle during supers
      if (skip || LOW) return; const g = S.add.graphics().setDepth(9300).setScrollFactor(0).setBlendMode('ADD'), n = 46, cx = W / 2, cy = H * .5;
      for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, r1 = Math.max(W, H) * (.38 + Math.random() * .2), r2 = Math.max(W, H) * .9, w = (1 + Math.random() * 3) * K;
        g.lineStyle(w, i % 3 ? 0xffffff : col(color), .5 + Math.random() * .4); g.beginPath(); g.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); g.strokePath(); }
      g.setAlpha(0); tw(g, { alpha: 1 }, 120).then(() => tw(g, { alpha: 0, scale: 1.08 }, ms, 'Quad.easeIn')).then(() => g.destroy());
    }
    function ghosts(id, ms) {
      if (skip) return; const f = F[id];
      for (let i = 0; i < 5; i++) S.time.delayedCall(i * ms / 5 / speed, () => {
        const g = S.add.image(f.c.x + f.b.x, f.c.y + f.b.y, 'cut_' + ak(U[id].key)).setOrigin(.5, 1).setScale(f.sc).setFlipX(f.flip)
          .setTintFill(0x9a70ff).setAlpha(.5).setBlendMode('ADD').setDepth(f.c.depth - 1);
        tw(g, { alpha: 0 }, 360).then(() => g.destroy());
      });
    }

    // ---------- getting hit / dying ----------
    async function hitFx(h, attacker, kind) {
      const f = F[h.id], p = pos(h.id), d = fdir(h.id);
      if (h.dodge) { // a quick sidestep with an afterimage, and the swing whiffs past
        number(h.id, 'DODGE', 'dodge'); SX().shoot && SX().shoot();
        if (!skip) { trail(h.id, 160); seq(f.b, [[{ x: -d * f.bw * .35 }, 110, 'Quad.easeOut'], [{ x: 0 }, 260, 'Sine.easeInOut']]); burst(p.x + d * f.bw * .2, p.y, { tex: 'streak', n: 4, tint: 0xd8f6ff, sp: [300, 500], life: [100, 220], size: .7, extra: ALONG }); }
        await hitstop(30); setBars(h.id); return;
      }
      if (h.block && !skip) { // shield flash: blue ring and sparks, the target barely moves
        const sx = p.x + d * f.bw * .25; ring(sx, p.y, '#9fb8ff', 90, 300, .9); burst(sx, p.y, { tex: 'star', n: 10, tint: [0xbfd0ff, 0xffffff], sp: [160, 380], life: [150, 320], size: .6 });
        const sh = S.add.image(sx, p.y, 'ring').setTint(0x9fb8ff).setBlendMode('ADD').setDepth(8700).setScale(.5 * K * FXS, .9 * K * FXS).setAlpha(.9);
        tw(sh, { alpha: 0, scaleX: .7 * K * FXS }, 320).then(() => sh.destroy());
      }
      const C = kind === 'ice' ? 0xbfeaff : kind === 'fire' ? 0xffa040 : kind === 'shadow' ? 0xc08aff : kind === 'bolt' ? 0xfff27a : h.crit ? 0xffd24a : 0xff9a6a;
      if (!skip) {
        burst(p.x, p.y, { n: h.crit ? 22 : 12, tint: [C, 0xffffff], sp: [120, h.crit ? 460 : 320], life: [200, 480], size: .32 });
        burst(p.x, p.y, { tex: 'streak', n: h.crit ? 10 : 5, tint: C, sp: [260, 560], life: [120, 260], size: .8, extra: ALONG });
        if (kind === 'fire') burst(p.x, p.y, { n: 16, tint: [0xff6a1a, 0xffc04a, 0xff3a0a], sp: [40, 160], life: [400, 800], size: .7, end: .2, grav: -260 });
        else if (kind === 'ice') burst(p.x, p.y, { tex: 'shard', n: 10, tint: 0xd8f4ff, sp: [120, 300], life: [300, 600], size: .5, rot: true, blend: 'NORMAL', grav: 500 });
        else if (kind === 'bolt') burst(p.x, p.y, { tex: 'star', n: 10, tint: 0xfff6a0, sp: [100, 380], life: [150, 380], size: .9 });
        else if (kind === 'shadow') burst(p.x, p.y, { tex: 'smoke', n: 14, tint: 0x7a3aff, sp: [40, 160], life: [400, 800], size: .9, end: 1.4 });
        else slash(p.x, p.y, -d, h.crit ? '#ffd24a' : '#ffe6c0', h.crit ? 1.25 : 1);
      }
      number(h.id, h.crit ? 'CRIT ' + h.dmg : (h.block ? 'BLOCK -' : '-') + h.dmg, h.crit ? 'crit' : h.block ? 'block' : 'dmg');
      if (attacker) { dealt[attacker.id] = (dealt[attacker.id] || 0) + h.dmg; if (attacker.side === 'a') combo(); }
      h.crit ? SX().crit() : SX().hit();
      // your hero's portrait shakes and flashes red when they take a hit
      if (U[h.id].side === 'a' && !skip) { const pt = $('#p_' + h.id); if (pt) { pt.classList.remove('hit'); void pt.offsetWidth; pt.classList.add('hit'); } }
      // energy sparks fly from the victim up into their super bar
      if (!skip && !LOW && U[h.id].hp > 0) for (let i = 0; i < 3; i++) {
        const o = S.add.image(p.x + rnd(-20, 20) * K, p.y, 'dot').setTint(0xffd24a).setBlendMode('ADD').setScale(.22 * K).setDepth(9450);
        S.tweens.add({ targets: o, x: f.c.x + rnd(-10, 10) * K, y: f.c.y - f.bw * .9, scale: .08 * K, duration: (380 + i * 90) / speed, ease: 'Cubic.easeIn', delay: 60 * i / speed, onComplete: () => o.destroy() });
      }
      if (!skip) {
        flash(h.id, 0xffffff, h.crit ? 110 : 80);
        if (hasPose(h.id, 'hurt') && !f.walking && !h.dead) posed(h.id, [['hurt', h.crit ? 380 : 260]]);
        torsoTw(h.id, [[{ angle: -d * (h.crit ? 16 : 9) }, h.crit ? 100 : 75, 'Quad.easeOut'], [{ angle: 0 }, h.crit ? 320 : 225]]);
        seq(f.b, [[{ x: -d * (h.block ? 8 : h.crit ? 40 : 22) * K * FXS }, 90, 'Quad.easeOut'], [{ x: 0 }, 230]]);
        if ((h.crit || superNow) && !h.dead) launch(h.id, h.crit && superNow ? 1.4 : 1);
      }
      if (!skip) { // a flash of light that briefly lights up the area around the blow
        const l = S.add.image(p.x, p.y, 'dot').setTint(C).setBlendMode('ADD').setDepth(8300).setScale(f.bw * (h.crit ? 3.2 : 2.2) / 64).setAlpha(h.crit ? .5 : .32);
        tw(l, { alpha: 0 }, 260, 'Quad.easeOut').then(() => l.destroy());
      }
      const last = h.dead && st.units.filter(x => x.side === U[h.id].side && x.hp > 0).length === 0;
      if (h.crit) { shake(10); ring(p.x, p.y, '#ffd24a', 150, 420); punch(1); }
      await hitstop(last ? 140 : h.crit ? 95 : h.dead ? 80 : 45);
      setBars(h.id);
      if (last) await finisher(h.id);
      else if (h.dead) die(h.id);
    }
    // the battle-ending blow plays in slow motion with the camera pushed in, like Hero Wars
    async function finisher(id) {
      if (skip) return die(id);
      const f = F[id], p = pos(id), z = 1.18, s0 = speed;
      zoomBase = z;
      cam.pan(Phaser.Math.Clamp(p.x, W / 2 / z, W - W / 2 / z), Phaser.Math.Clamp(p.y, H / 2 / z, H - H / 2 / z), 220, 'Sine.easeOut', true);
      S.tweens.add({ targets: cam, zoom: z, duration: 220, ease: 'Sine.easeOut' });
      screenFlash('#ffffff', 300, .45); wave(1.08);
      ring(p.x, p.y, '#ffffff', 220, 700);
      burst(p.x, p.y, { tex: 'star', n: 26, tint: [0xffffff, 0xffe14a], sp: [120, 520], life: [400, 900], size: .8 });
      speed = s0 * .35;
      die(id);
      await sleep(260);
      speed = s0;
      await sleep(500);
      zoomBase = 1; cam.pan(W / 2, H / 2, 380, 'Sine.easeInOut', true); S.tweens.add({ targets: cam, zoom: 1, duration: 380, ease: 'Sine.easeInOut' });
    }
    // barrel-lens pulse: the whole picture bulges for a moment on huge impacts (WebGL only)
    function wave(amt = 1.05) {
      // (a camera barrel shader was tried: it uncovers the canvas edges, so a strong zoom kick is used instead)
      punch((amt - 1) * 40);
    }
    function loot(id) { // Hero Wars style: coins pop out of a beaten enemy, bounce, then fly to the top of the screen
      if (skip || LOW) return; const ft = pos(id, 'feet'), p = pos(id), n = U[id].boss ? 12 : 5;
      for (let i = 0; i < n; i++) {
        const c = S.add.image(p.x, p.y, i % 4 === 3 ? 'star' : 'dot').setTint(i % 4 === 3 ? 0x9ff0ff : 0xffcc33).setScale((i % 4 === 3 ? .55 : .42) * K * FXS).setDepth(9400);
        const gx = p.x + rnd(-1, 1) * F[id].bw * .7, gy = ft.y + rnd(-6, 10) * K, up = rnd(60, 130) * K;
        S.tweens.add({ targets: c, x: gx, duration: 520 / speed, ease: 'Linear' });
        S.tweens.add({ targets: c, y: Math.min(p.y, gy) - up, duration: 230 / speed, ease: 'Quad.easeOut', onComplete: () =>
          S.tweens.add({ targets: c, y: gy, duration: 290 / speed, ease: 'Bounce.easeOut', onComplete: () =>
            S.time.delayedCall((250 + i * 60) / speed, () => S.tweens.add({ targets: c, x: W * .9, y: H * .04, scale: .15 * K, duration: 520 / speed, ease: 'Cubic.easeIn', onComplete: () => { c.destroy(); if (i === 0) SX().coin && SX().coin(1); } })) }) });
      }
    }
    function die(id) {
      const f = F[id]; f.dead = true; if (f.idle) f.idle.pause(); f.glow.pause(); f.halo.setAlpha(0);
      if (hasPose(id, 'hurt')) setPose(id, 'hurt');
      SX().death(); drawBars(id); if (U[id].side === 'e') loot(id);
      if (skip) { f.b.setAngle(-f.dir * 80).setAlpha(0); f.shadow.setAlpha(0); return; }
      const p = pos(id), ft = pos(id, 'feet');
      dust(ft.x, ft.y, 12); ring(p.x, p.y, '#d8c8a0', 130, 700);
      burst(p.x, p.y - f.bw * .2, { n: 14, tint: [0xc8d0ff, 0xffffff], sp: [10, 60], ang: [240, 300], life: [800, 1300], size: .35, grav: -90 });
      f.rig.lean = -.35;
      tw(f.b, { angle: -f.dir * 80, y: 6 * K }, 600, 'Quad.easeIn').then(async () => {
        if (skip) { f.b.setAlpha(0); return; }
        dust(f.c.x, f.c.y, 8);
        const zone = new Phaser.Geom.Rectangle(f.c.x - f.bw * (f.dir > 0 ? .75 : .05), f.c.y - f.bw * .3, f.bw * .8, f.bw * .3);
        const mote = S.add.particles(0, 0, 'dot', { emitZone: { type: 'random', source: zone }, speedY: { min: -90 * K, max: -30 * K }, speedX: { min: -15 * K, max: 15 * K },
          lifespan: 900, scale: { start: .22 * K, end: 0 }, tint: [col(U[id].color), 0xdfe6ff], blendMode: 'ADD', frequency: 14 }).setDepth(f.c.depth + 1);
        await tw(f.b, { alpha: 0 }, 700, 'Quad.easeIn');
        mote.stop(); S.time.delayedCall(1000, () => mote.destroy());
      });
      tw(f.shadow, { alpha: 0 }, 1200);
      const soul = S.add.image(p.x, p.y, 'dot').setTint(0xdfe6ff).setBlendMode('ADD').setDepth(9400).setScale(.6 * K);
      tw(soul, { y: p.y - 160 * K, scale: 1.3 * K, alpha: 0 }, 1100, 'Sine.easeOut').then(() => soul.destroy());
    }

    // ---------- projectiles ----------
    async function shoot(fromId, toId, type, color, o = {}) {
      if (skip) return; // Skip: no flying projectiles
      if (skip) return;
      const a = pos(fromId), b = pos(toId), C = col(color), z = (o.size || 1) * K;
      const arc = (type === 'arrow' ? -40 : type === 'fireball' ? -80 : -18) * K;
      let obj;
      if (type === 'arrow') obj = S.add.image(a.x, a.y, 'arrow').setScale(z * .9).setTint(0xffffff);
      else { obj = S.add.container(a.x, a.y, [S.add.image(0, 0, 'dot').setTint(C).setBlendMode('ADD').setScale(z * (type === 'fireball' ? 1.1 : .8)), S.add.image(0, 0, 'core').setScale(z * .45).setBlendMode('ADD')]); }
      obj.setDepth(9300);
      const trail = S.add.particles(0, 0, type === 'fireball' ? 'dot' : type === 'arrow' ? 'streak' : 'dot', {
        follow: obj, frequency: type === 'arrow' ? 18 : 12, lifespan: type === 'fireball' ? 420 : 260, speed: { min: 0, max: 30 * K },
        scale: { start: (type === 'fireball' ? .7 : type === 'arrow' ? .5 : .45) * z, end: 0 }, alpha: { start: type === 'arrow' ? .6 : .9, end: 0 },
        tint: type === 'fireball' ? [0xff8a2a, 0xffc04a, 0xff4a0a] : C, blendMode: 'ADD',
      }).setDepth(9290);
      const ms = (o.ms || 360) / speed;
      await new Promise(r => S.tweens.addCounter({ from: 0, to: 1, duration: ms, onUpdate: tt => {
        const t = tt.getValue(), x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t + arc * Math.sin(Math.PI * t);
        if (type === 'arrow') obj.setRotation(Math.atan2(b.y - a.y + arc * Math.PI * Math.cos(Math.PI * t), b.x - a.x));
        obj.setPosition(x, y);
      }, onComplete: r }));
      obj.destroy(); trail.stop(); S.time.delayedCall(500, () => trail.destroy());
      if (type !== 'arrow') { burst(b.x, b.y, { n: 14, tint: [C, 0xffffff], sp: [80, 260], size: .4 }); ring(b.x, b.y, color, 90, 380); }
    }

    // ---------- supers ----------
    function banner(u, name) {
      if (skip) return Promise.resolve();
      SX().super();
      if (A.has && A.has(u.key)) {
        const c = spawn('cutin ' + (u.side === 'a' ? 'l' : 'r'), 0, 0, `<span class="cbg"></span><span class="cart">${A.art(ak(u.key))}</span><span class="ctxt"><small>${u.name}</small><b>${name}</b></span>`);
        c.style.setProperty('--c', u.color);
        const dx = u.side === 'a' ? -1 : 1;
        anim(c.querySelector('.cart'), [{ transform: `translateX(${dx * 60}%) scale(.9)`, opacity: 0 }, { transform: 'translateX(0) scale(1)', opacity: 1, offset: .2 }, { transform: `translateX(${-dx * 6}%) scale(1.04)`, opacity: 1, offset: .8 }, { transform: `translateX(${-dx * 40}%) scale(1.06)`, opacity: 0 }], 1150);
        anim(c.querySelector('.cbg'), [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)', offset: .15 }, { transform: 'scaleY(1)', offset: .85 }, { transform: 'scaleY(0)' }], 1150);
        kill(c, anim(c.querySelector('.ctxt'), [{ opacity: 0, transform: `translateX(${-dx * 30}px)` }, { opacity: 1, transform: 'translateX(0)', offset: .25 }, { opacity: 1, offset: .8 }, { opacity: 0 }], 1150));
      }
      return sleep(Math.round(650 / speed));
    }
    async function focus(id, on) {
      if (skip) return;
      const f = F[id];
      if (on) {
        f.c.setDepth(9100);
        const z = 1.12; zoomBase = z;
        if (!LOW) S.tweens.add({ targets: bgBlur, alpha: 1, duration: 260 / speed });
        if (!LOW) {
          wash.setFillStyle(col(U[id].color)); S.tweens.add({ targets: wash, alpha: .09, duration: 260 / speed });
          const sl = S.add.particles(0, 0, 'streak', { x: f.dir > 0 ? -40 : W + 40, y: { min: 0, max: H }, speedX: f.dir * 2400 * K, lifespan: 500, quantity: 2, frequency: 22,
            scaleX: 3 * K, scaleY: .6 * K, alpha: { start: .5, end: 0 }, tint: [0xffffff, col(U[id].color)], blendMode: 'ADD', rotate: f.dir > 0 ? 0 : 180 }).setDepth(9050).setScrollFactor(0);
          S.time.delayedCall(800 / speed, () => { sl.stop(); S.time.delayedCall(600, () => sl.destroy()); });
        }
        cam.pan(Phaser.Math.Clamp(f.c.x, W / 2 / z, W - W / 2 / z), Phaser.Math.Clamp(f.c.y - f.bw * .45, H / 2 / z, H - H / 2 / z), 260 / speed, 'Sine.easeOut', true);
        S.tweens.add({ targets: cam, zoom: z, duration: 260 / speed, ease: 'Sine.easeOut' });
        await tw(dimR, { alpha: .5 }, 260);
      } else {
        zoomBase = 1; cam.pan(W / 2, H / 2, 300 / speed, 'Sine.easeInOut', true);
        S.tweens.add({ targets: cam, zoom: 1, duration: 300 / speed, ease: 'Sine.easeInOut' });
        S.tweens.add({ targets: wash, alpha: 0, duration: 300 / speed });
        S.tweens.add({ targets: bgBlur, alpha: 0, duration: 300 / speed });
        await tw(dimR, { alpha: 0 }, 300);
        f.c.setDepth(f.c.y);
      }
    }
    async function powerUp(id) {
      if (skip) return;
      const f = F[id], u = U[id], ft = pos(id, 'feet'), C = col(u.color);
      posed(id, [['cast', 900]]);
      rune(ft.x, ft.y, u.color, 110, 1500);
      // a column of light and energy sucked upward around the hero
      const pil = S.add.image(ft.x, ft.y, 'beam').setOrigin(.5, 1).setTint(C).setBlendMode('ADD').setDepth(9150).setDisplaySize(f.bw * .2, f.bw * 1.8).setAlpha(0);
      seq(pil, [[{ displayWidth: f.bw * .9, alpha: .75 }, 260, 'Quad.easeOut'], [{ displayWidth: f.bw * .2, alpha: 0 }, 520, 'Quad.easeIn']]).then(() => pil.destroy());
      const aura = S.add.particles(0, 0, 'dot', { x: { min: ft.x - f.bw * .35, max: ft.x + f.bw * .35 }, y: ft.y, speedY: { min: -260 * K, max: -120 * K }, speedX: { min: -20 * K, max: 20 * K },
        lifespan: 700, scale: { start: .3 * K, end: 0 }, tint: [C, 0xffffff], blendMode: 'ADD', frequency: 18 }).setDepth(9160);
      S.time.delayedCall(800 / speed, () => { aura.stop(); S.time.delayedCall(800, () => aura.destroy()); });
      try { if (f.pose.preFX) { f.fx = [f.torso, f.legs, f.pose].map(i => i.preFX.addGlow(C, 6, 0, false, .1, 12)); } } catch { f.fx = null; }
      f.halo.setAlpha(.9); S.tweens.add({ targets: f.halo, alpha: 0, delay: 500 / speed, duration: 500 / speed });
      torsoTw(id, [[{ angle: -fdir(id) * 12 }, 270], [{ angle: fdir(id) * 10 }, 210], [{ angle: 0 }, 120]]);
      await seq(f.b, [[{ y: -26 * K, scaleX: 1.1, scaleY: 1.1 }, 260, 'Quad.easeOut'], [{ y: 0, scaleX: 1, scaleY: 1 }, 260, 'Quad.easeIn']]);
      if (!skip) { dust(ft.x, ft.y, 10); ring(ft.x, ft.y, u.color, 140, 450, .35); }
    }
    function unglow(id) { const f = F[id]; if (f.fx) { [f.torso, f.legs, f.pose].forEach(i => { try { i.preFX.clear(); } catch {} }); f.fx = null; } }

    const FX_KIND = { lyra: 'meteor', imp: 'fireball', drake: 'breath', goran: 'lightning', mirelle: 'ice', kesh: 'sand', zephra: 'arrowrain', kira: 'ice', amun: 'sand', thalos: 'lightning', fen: 'bigarrow', sable: 'shadowstep', wraith: 'shadowstep', troll: 'quake', goblin: 'lunge', wolf: 'lunge' };
    async function meteor(t, color = '#ff7a2a') {
      if (skip) return; const b = pos(t.id), C = col(color);
      const m = S.add.container(b.x - 260 * K, -60 * K, [S.add.image(0, 0, 'dot').setTint(C).setBlendMode('ADD').setScale(2.2 * K), S.add.image(0, 0, 'core').setScale(1.1 * K).setBlendMode('ADD')]).setDepth(9300);
      const tr = S.add.particles(0, 0, 'dot', { follow: m, frequency: 8, lifespan: 500, speed: { min: 10 * K, max: 60 * K }, scale: { start: 1.3 * K, end: 0 }, tint: [0xff6a1a, 0xffc04a, 0xff3a0a], blendMode: 'ADD' }).setDepth(9290);
      await tw(m, { x: b.x, y: b.y }, 420, 'Quad.easeIn');
      m.destroy(); tr.stop(); S.time.delayedCall(600, () => tr.destroy());
      const ft = pos(t.id, 'feet');
      ring(b.x, b.y, color, 170, 450); burst(b.x, b.y, { n: 30, tint: [0xff6a1a, 0xffc04a, 0xffffff], sp: [120, 520], life: [300, 800], size: .55, grav: 300 });
      dust(ft.x, ft.y, 12); crack(ft.x, ft.y, 80); shake(9); punch(1.2); wave(1.06);
    }
    async function lightning(t) {
      if (skip) return; const b = pos(t.id); const g = S.add.graphics().setDepth(9350).setBlendMode('ADD');
      const pts = [[b.x + rnd(-40, 40) * K, -10]]; for (let y = 40 * K; y < b.y; y += 40 * K) pts.push([pts[pts.length - 1][0] + rnd(-28, 28) * K, y]); pts.push([b.x, b.y]);
      const drawBolt = () => { g.clear(); for (const [lw, a, c] of [[16 * K, .3, 0xfff27a], [7 * K, .7, 0xfffbd0], [3 * K, 1, 0xffffff]]) { g.lineStyle(lw, c, a); g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); pts.slice(1).forEach(p => g.lineTo(p[0], p[1])); g.strokePath(); } };
      drawBolt(); screenFlash('#fff8c0', 200, .35); punch(1);
      burst(b.x, b.y, { tex: 'star', n: 14, tint: 0xfff6a0, sp: [100, 420], life: [150, 380], size: .9 });
      await seq(g, [[{ alpha: .2 }, 90], [{ alpha: 1 }, 60], [{ alpha: 0 }, 170]]); g.destroy();
    }
    async function iceSpike(t) {
      if (skip) return; const b = pos(t.id, 'feet');
      const spikes = [-.3, 0, .28].map((o, i) => S.add.image(b.x + o * F[t.id].bw, b.y + 2, 'shard').setOrigin(.5, 1).setTint(0xd8f4ff).setDepth(b.y + 2).setScale(K * (i === 1 ? 1.5 : 1), 0));
      await Promise.all(spikes.map((s, i) => tw(s, { scaleY: K * (i === 1 ? 1.6 : 1) }, 220 + i * 40, 'Back.easeOut')));
      burst(b.x, b.y - F[t.id].bw * .3, { tex: 'shard', n: 10, tint: 0xd8f4ff, sp: [120, 300], life: [300, 600], size: .4, rot: true, blend: 'NORMAL', grav: 500 });
      Promise.all(spikes.map(s => tw(s, { alpha: 0 }, 400))).then(() => spikes.forEach(s => s.destroy()));
    }
    const MELEE = { kesh: 'spin', sable: 'dash', goran: 'leap', bram: 'bash', tor: 'bash', arkos: 'bash', bjorn: 'bash', zahra: 'dash', thalos: 'leap', troll: 'leap', wolf: 'dash' };

    async function playSkill(ev) {
      const u = U[ev.src], kind = FX_KIND[u.key] || ev.kind;
      await focus(u.id, true);
      banner(u, ev.name);
      await powerUp(u.id);
      if (!skip) tw(dimR, { alpha: .18 }, 250);
      // your own supers play in slow motion for a moment, like Hero Wars
      const sp = speed; if (u.side === 'a' && !skip) speed = sp * .6;
      F[u.id].busy = true;
      speedLines(u.color, 650); superNow = u.side === 'a' || !!u.boss;
      try { await skillBody(ev, u, kind); } finally { superNow = false; speed = sp; unglow(u.id); F[u.id].busy = false; }
      if (!skip && (ev.hits || []).length) { // one big shockwave across the field when a super lands
        const t0 = pos(ev.hits[0].id, 'feet'); ring(t0.x, t0.y, u.color, W / K / 2.2, 620, .32); screenFlash(u.color, 300, .28); shake(12, 380); punch(1.4);
      }
    }
    async function skillBody(ev, u, kind) {
      const hits = ev.hits || [];
      if (ev.kind === 'heal_team') {
        SX().heal(); screenFlash('#fff6c0', 400, .22);
        await Promise.all(ev.heals.map(async (h, i) => {
          await sleep(i * 70); if (skip) { setBars(h.id); return; } const ft = pos(h.id, 'feet'), f = F[h.id];
          const pil = S.add.image(ft.x, ft.y, 'beam').setOrigin(.5, 1).setTint(0xfff0a0).setBlendMode('ADD').setDepth(9200).setDisplaySize(1, f.bw * 1.6).setAlpha(0);
          seq(pil, [[{ displayWidth: f.bw * .7, alpha: .85 }, 240], [{ displayWidth: f.bw * .15, alpha: 0 }, 560]]).then(() => pil.destroy());
          burst(ft.x, ft.y - f.bw * .2, { tex: 'plus', n: 7, tint: 0x8aff8a, sp: [20, 50], ang: [260, 280], life: [700, 1000], size: .6, grav: -120, blend: 'NORMAL' });
          burst(ft.x, ft.y - f.bw * .3, { n: 12, tint: [0xfff0a0, 0x8aff8a], sp: [20, 90], ang: [230, 310], life: [500, 900], size: .3, grav: -140 });
          number(h.id, '+' + h.amt, 'heal'); setBars(h.id); healed[u.id] = (healed[u.id] || 0) + h.amt;
        }));
      } else if (ev.kind === 'shield_team' || ev.kind === 'self_shield') {
        await Promise.all(ev.shields.map(async (h, i) => {
          await sleep(i * 70); if (skip) { setBars(h.id); return; } const p = pos(h.id), f = F[h.id];
          const dome = S.add.image(p.x, p.y + f.bw * .05, 'disc').setTint(0x9fd8ff).setBlendMode('ADD').setDepth(f.c.depth + 1).setScale(.2 * f.bw / 128).setAlpha(0);
          seq(dome, [[{ scale: 1.05 * f.bw / 128, alpha: .9 }, 330, 'Back.easeOut'], [{ alpha: .5 }, 300], [{ alpha: 0, scale: 1.1 * f.bw / 128 }, 350]]).then(() => dome.destroy());
          burst(p.x, p.y, { tex: 'star', n: 8, tint: 0xcfeeff, sp: [60, 160], size: .6 });
          number(h.id, '🛡 ' + h.amt, 'shield'); setBars(h.id);
        }));
      } else if (ev.kind === 'buff_team') {
        await Promise.all(ev.shields.map(async (h, i) => {
          await sleep(i * 70); if (skip) return; const ft = pos(h.id, 'feet'), f = F[h.id];
          ring(ft.x, ft.y - 4, '#ffb04a', 110, 600, .35);
          burst(ft.x, ft.y - f.bw * .3, { n: 16, tint: [0xffb04a, 0xffe08a], sp: [30, 90], ang: [250, 290], life: [500, 900], size: .35, grav: -200 });
          number(h.id, 'ATK +' + h.buff + '%', 'buff');
        }));
      } else if (kind === 'meteor') {
        screenFlash('#ff7a2a', 400, .2);
        await Promise.all(hits.map(async (h, i) => { await sleep(i * 120); await meteor(h); await hitFx(h, u, 'fire'); }));
        shake(12, 400);
      } else if (kind === 'fireball') {
        await Promise.all(hits.map(async (h, i) => { await sleep(i * 90); await shoot(u.id, h.id, 'fireball', '#ff8a2a', { size: 1.4 }); await hitFx(h, u, 'fire'); }));
      } else if (kind === 'breath') {
        const a = pos(u.id, 'head'), d = fdir(u.id);
        if (!skip) {
          const fl = S.add.particles(a.x + d * 30 * K, a.y + 20 * K, 'dot', { angle: { min: d > 0 ? -12 : 168, max: d > 0 ? 22 : 202 }, speed: { min: 380 * K, max: 620 * K }, lifespan: 700,
            scale: { start: .5 * K, end: 2.2 * K }, alpha: { start: 1, end: 0 }, tint: [0xff6a1a, 0xffc04a, 0xff3a0a, 0xffffff], blendMode: 'ADD', frequency: 6 }).setDepth(9300);
          await sleep(650); fl.stop(); S.time.delayedCall(800, () => fl.destroy());
        }
        await Promise.all(hits.map(h => hitFx(h, u, 'fire'))); shake(12, 420);
      } else if (kind === 'lightning') {
        for (const h of hits) { await lightning(h); await hitFx(h, u, 'bolt'); }
        shake(10);
      } else if (kind === 'ice') {
        screenFlash('#bfeaff', 500, .25);
        await Promise.all(hits.map(async (h, i) => {
          await sleep(i * 100); await iceSpike(h); await hitFx(h, u, 'ice');
          const f = F[h.id]; if (U[h.id].hp > 0 && !skip) { f.frozen = true; f.idle.pause(); paint(f, 'tint', 0x9fdcff); S.time.delayedCall(2500 / speed, () => { f.frozen = false; if (!f.dead) f.idle.resume(); paint(f, 'clear'); }); }
        }));
      } else if (kind === 'sand') {
        const back = hits[0] ? await runTo(u.id, hits[0].id) : null;
        swing(u.id, true);
        if (!skip) { const p = pos(u.id, 'feet'), d = fdir(u.id);
          const sw = S.add.particles(p.x, p.y - F[u.id].bw * .2, 'smoke', { angle: { min: d > 0 ? -25 : 155, max: d > 0 ? 10 : 205 }, speed: { min: 300 * K, max: 600 * K }, lifespan: 600,
            scale: { start: .6 * K, end: 2 * K }, alpha: { start: .8, end: 0 }, tint: [0xe0c080, 0xc8a060], frequency: 10 }).setDepth(9300);
          await sleep(450); sw.stop(); S.time.delayedCall(700, () => sw.destroy()); }
        await Promise.all(hits.map(h => hitFx(h, u))); shake(10);
        if (back) await back();
      } else if (kind === 'arrowrain') {
        await Promise.all(hits.map(async (h, i) => {
          if (!skip) for (let n = 0; n < 5; n++) {
            const b = pos(h.id), ar = S.add.image(b.x - 90 * K + n * 16 * K, -30 * K, 'arrow').setScale(.8 * K).setAngle(62).setDepth(9300);
            S.tweens.add({ targets: ar, x: b.x - 14 * K + n * 8 * K, y: b.y + rnd(-10, 20) * K, delay: (i * 60 + n * 70) / speed, duration: 300 / speed, ease: 'Quad.easeIn', onComplete: () => { burst(ar.x, ar.y, { n: 4, tint: 0x3ac8c0, sp: [60, 160], size: .25 }); ar.destroy(); } });
          }
          await sleep(380 + i * 60); await hitFx(h, u);
        }));
      } else if (kind === 'bigarrow') {
        for (const h of hits) { await shoot(u.id, h.id, 'arrow', '#9fffb0', { size: 2.2, ms: 260 }); await hitFx(h, u); }
        shake(8);
      } else if (kind === 'shadowstep' && hits[0]) {
        const h = hits[0], f = F[u.id];
        if (!skip) burst(f.c.x, f.c.y - f.bw * .4, { tex: 'smoke', n: 18, tint: 0x5a2aaa, sp: [40, 160], life: [400, 700], size: .9, end: 1.6 });
        await tw(f.b, { alpha: 0 }, 160);
        const back = await runTo(u.id, h.id);
        await tw(f.b, { alpha: 1 }, 120);
        swing(u.id, true);
        if (!skip) { const p = pos(h.id); slash(p.x, p.y, 1, '#c08aff', 1.5, 45); slash(p.x, p.y, -1, '#c08aff', 1.5, -45); }
        await sleep(120); await hitFx(h, u, 'shadow');
        await back();
      } else if (kind === 'quake') {
        const back = hits[0] ? await runTo(u.id, hits[0].id) : null;
        await swing(u.id, true);
        const ft = pos(u.id, 'feet'); ring(ft.x, ft.y, '#c8a060', 320, 600, .35); crack(ft.x, ft.y, 120); dust(ft.x, ft.y, 18); wave(1.07);
        shake(16, 500);
        await Promise.all(hits.map(h => hitFx(h, u)));
        if (back) await back();
      } else {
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
      const f = F[u.id]; f.busy = true; if (f.shufTok) { f.shufTok = null; }
      if (isRanged(u)) {
        SX().shoot();
        const type = u.role === 'archer' ? 'arrow' : u.key === 'imp' ? 'fireball' : u.key === 'wraith' ? 'wisp' : 'orb';
        const c2 = u.role === 'archer' ? '#f0e6c0' : u.key === 'shaman' ? '#7aff9a' : u.key === 'imp' ? '#ff8a2a' : u.key === 'wraith' ? '#9af0ff' : u.role === 'healer' ? '#ffe27a' : u.color;
        if (u.role === 'archer') await drawBow(u.id); else await castPose(u.id, c2);
        if (!skip) { const m = pos(u.id); burst(m.x, m.y, { n: 8, tint: col(c2), sp: [40, 140], size: .3 }); ring(m.x, m.y, c2, 60, 240); }
        await shoot(u.id, h.id, type, c2);
        await hitFx(h, u);
      } else {
        await tw(f.b, { scaleX: 1.06, scaleY: .92 }, 120);
        const style = MELEE[u.key] || (u.role === 'tank' ? 'bash' : null);
        if (style === 'dash') ghosts(u.id, 380);
        const back = await runTo(u.id, h.id);
        tw(f.b, { scaleX: 1, scaleY: 1 }, 80);
        if (style === 'spin') await spin(u.id);
        else if (style === 'leap') await leap(u.id);
        else if (style === 'bash') await bash(u.id);
        else await swing(u.id, u.key === 'troll' || u.key === 'drake');
        await hitFx(h, u);
        await sleep(80);
        await back();
      }
      f.busy = false;
    }

    // ---------- opening ----------
    st.units.forEach(u => setBars(u.id));
    if (!skip) {
      // both teams march onto the field
      await Promise.all(st.units.map(async (u, i) => {
        const f = F[u.id]; f.c.x = f.hx - f.dir * W * .45;
        await sleep(i % 5 * 90);
        await walkTo(u.id, f.hx, f.hy, 1100, { ease: 'Sine.easeOut' });
      }));
      // a chapter boss gets an entrance: camera pushes in, the ground shakes, it roars, its name slams in
      if (boss && !skip) {
        const f = F[boss.id], z = 1.22;
        f.c.setDepth(9100); zoomBase = z;
        cam.pan(Phaser.Math.Clamp(f.c.x, W / 2 / z, W - W / 2 / z), Phaser.Math.Clamp(f.c.y - f.bw * .4, H / 2 / z, H - H / 2 / z), 420, 'Sine.easeInOut', true);
        S.tweens.add({ targets: cam, zoom: z, duration: 420, ease: 'Sine.easeInOut' });
        await tw(dimR, { alpha: .45 }, 420);
        if (hasPose(boss.id, 'cast')) setPose(boss.id, 'cast');
        torsoTw(boss.id, [[{ angle: -f.dir * 14 }, 220], [{ angle: f.dir * 6 }, 300], [{ angle: 0 }, 300]]);
        shake(14, 700); screenFlash('#ff3020', 500, .3); SX().death();
        dust(f.c.x, f.c.y, 20); crack(f.c.x, f.c.y, 110); ring(f.c.x, f.c.y, '#ff6040', 260, 700, .35);
        burst(f.c.x, f.c.y - f.bw * .5, { n: 30, tint: [0xff4020, 0xffa040], sp: [80, 360], life: [400, 900], size: .5 });
        const nb = spawn('endtitle bossname', stageRect().width / 2, stageRect().height * .3, `<small>BOSS</small>${boss.name}`);
        await anim(nb, [{ transform: 'translate(-50%,-50%) scale(2.4)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: .2 }, { transform: 'translate(-50%,-50%) scale(1.03)', opacity: 1, offset: .8 }, { transform: 'translate(-50%,-50%) scale(1.1)', opacity: 0 }], 1500);
        nb.remove(); setPose(boss.id, null);
        zoomBase = 1; cam.pan(W / 2, H / 2, 380, 'Sine.easeInOut', true); S.tweens.add({ targets: cam, zoom: 1, duration: 380 });
        await tw(dimR, { alpha: 0 }, 380); f.c.setDepth(f.c.y);
      }
      const t = spawn('endtitle fight', stageRect().width / 2, stageRect().height * .4, 'FIGHT!');
      window.Sfx && Sfx.super();
      shake(4, 200);
      await anim(t, [{ transform: 'translate(-50%,-50%) scale(3)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: .25 }, { transform: 'translate(-50%,-50%) scale(1.05)', opacity: 1, offset: .7 }, { transform: 'translate(-50%,-50%) scale(1.4)', opacity: 0 }], 900);
      t.remove();
    }
    await sleep(300);
    // idle fighters shuffle a step forward or back between blows so the field stays alive
    const shuffle = S.time.addEvent({ delay: 700, loop: true, callback: () => {
      if (skip || document.hidden) return;
      const idle = st.units.filter(u => { const f = F[u.id]; return u.hp > 0 && !f.busy && !f.walking && !f.frozen && !f.shufTok; });
      const u = idle[Math.floor(Math.random() * idle.length)]; if (!u) return;
      const f = F[u.id], tok = {}; f.shufTok = tok; const d = (Math.random() < .5 ? -1 : 1) * rnd(14, 28) * K;
      walkTo(u.id, f.hx + d, f.hy, 380).then(() => f.shufTok === tok && !f.busy && walkTo(u.id, f.hx, f.hy, 420)).then(() => { if (f.shufTok === tok) f.shufTok = null; });
    } });
    const waitIdle = async id => { const f = F[id]; f.shufTok = null; if (f.move && f.move.isPlaying()) { f.move.stop(); } if (f.walking) gait(id, false); f.c.setPosition(f.c.x, f.hy); };

    // ---------- main loop ----------
    let skipN = 0;
    while (!st.over) {
      const ready = st.units.filter(u => u.side === 'a' && u.hp > 0 && u.energy >= 100 && (auto || skip || taps.has(u.id)));
      for (const u of ready) {
        taps.delete(u.id); $('#p_' + u.id).classList.remove('tapped');
        const at = st.step, ev = E.cast(st, u);
        if (ev) { casts.push({ at, unit: u.id }); await waitIdle(u.id); await playSkill(ev); setBars(u.id); }
        if (st.over) break;
      }
      if (st.over) break;
      const ev = E.step(st, false);
      if (ev) { await waitIdle(ev.src); if (ev.t === 'skill') await playSkill(ev); else await playAttack(ev); setBars(ev.src);
        if (PET[ev.src] && ev.hits && ev.hits[0] && !ev.hits[0].dodge && (ev.t === 'skill' || Math.random() < .3)) petPounce(ev.src, ev.hits[0].id); }
      if (skip) { if (++skipN % 30 === 0) await wait(0); } else await sleep(60);
    }
    shuffle.remove();

    // ---------- victory / defeat ----------
    if (!skip) {
      const winners = st.units.filter(u => u.side === (st.win ? 'a' : 'e') && u.hp > 0);
      await Promise.all(winners.map(u => { const f = F[u.id]; f.hx += f.dir * W * .06; return walkTo(u.id, f.hx, f.hy, 600); }));
      winners.forEach((u, i) => { const f = F[u.id]; S.tweens.add({ targets: f.b, y: -30 * K, duration: 220, yoyo: true, repeat: 1, delay: i * 80, ease: 'Quad.easeOut' }); if (hasPose(u.id, 'cast')) S.time.delayedCall(i * 80, () => setPose(u.id, 'cast')); });
      if (st.win) { for (let i = 0; i < 4; i++) S.time.delayedCall(i * 220, () => burst(rnd(.2, .8) * W, rnd(.15, .4) * H, { tex: 'star', n: 24, tint: [0xffe14a, 0xffffff, 0x8affc8, 0xff8ad8], sp: [80, 320], life: [700, 1200], size: .7, grav: 220, rot: true })); }
      SX()[st.win ? 'win' : 'lose']();
      const t = spawn('endtitle ' + (st.win ? 'win' : 'lose'), stageRect().width / 2, stageRect().height * .38, st.win ? 'VICTORY' : 'DEFEAT');
      let starsEl = null;
      if (st.win) {
        const mine = st.units.filter(u => u.side === 'a'), alive = mine.filter(u => u.hp > 0).length;
        const n = alive === mine.length ? 3 : alive * 2 >= mine.length ? 2 : 1;
        starsEl = spawn('endstars', stageRect().width / 2, stageRect().height * .38 + 70, [0, 1, 2].map(i => `<i class="${i < n ? 'on' : ''}" style="--i:${i}">★</i>`).join(''));
        for (let i = 0; i < n; i++) setTimeout(() => window.Sfx && Sfx.coin(i * 3), 500 + i * 260);
      }
      await anim(t, [{ transform: 'translate(-50%,-50%) scale(2.2)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: .3 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }], st.win ? 1700 : 1300);
      t.remove(); starsEl && starsEl.remove();
      // battle stats like Hero Wars: damage (and healing) per hero, best one crowned MVP
      const mine = st.units.filter(u => u.side === 'a'), top = Math.max(1, ...mine.map(u => (dealt[u.id] || 0) + (healed[u.id] || 0)));
      const mvp = mine.reduce((a, b) => ((dealt[b.id] || 0) + (healed[b.id] || 0) > (dealt[a.id] || 0) + (healed[a.id] || 0) ? b : a));
      const sb = spawn('scoreboard', stageRect().width / 2, stageRect().height / 2, `<h4>Battle stats</h4>` + mine.map(u => {
        const d = dealt[u.id] || 0, hl = healed[u.id] || 0;
        return `<div class="sbr${u === mvp ? ' mvp' : ''}${u.hp <= 0 ? ' ko' : ''}"><img src="${A.face(ak(u.key))}" alt=""><span class="nm">${u.name.split(' ')[0]}${u === mvp ? ' <i>MVP</i>' : ''}</span>
          <span class="bars"><i class="d" style="--w:${100 * d / top}%"></i>${hl ? `<i class="h" style="--w:${100 * hl / top}%"></i>` : ''}</span><span class="v">${d.toLocaleString()}${hl ? `<em>+${hl.toLocaleString()}</em>` : ''}</span></div>`; }).join(''));
      await anim(sb, [{ opacity: 0, transform: 'translate(-50%,-46%) scale(.95)' }, { opacity: 1, transform: 'translate(-50%,-50%) scale(1)' }], 260, { fill: 'forwards' });
      await new Promise(r => { const tt = setTimeout(r, skip ? 1200 : 2600); sb.onclick = () => { clearTimeout(tt); r(); }; });
      sb.remove(); document.getElementById('combo')?.remove();
    }
    $('#battle').classList.add('hidden');
    fxl.innerHTML = ''; if (window.Sfx) Sfx.music('menu');
    S.tweens.killAll(); S.time.removeAllEvents(); S.children.removeAll(true);
    return casts;
  }

  // Phaser when it is available and starts; otherwise the older page-element battle.
  window.RovScene = () => S; // for tests
  window.playBattle = async function (start) {
    if (window.Phaser && !/[?&]classic\b/.test(location.search)) {
      try { return await playBattlePhaser(start); }
      catch (e) { console.warn('Phaser battle failed, using classic view', e); $('#stage').classList.remove('phaser'); }
    }
    return playBattleDom(start);
  };
})();
