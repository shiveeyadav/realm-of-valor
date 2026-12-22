// Living hero showcase drawn with Phaser: the hero breathes and sways on a bending spring rig,
// stands on a glowing rune with drifting sparks, and fights the air when tapped
// (painted wind-up/strike/super frames + slashes and bursts). Used by the hero profile and summon.
(function () {
  const MONSTERS = new Set(['drake', 'goblin', 'imp', 'shaman', 'skeleton', 'troll', 'wolf', 'wraith', 'yeti', 'scorpion', 'naga', 'kraken']);
  const artName = k => (MONSTERS.has(k) ? 'enemy_' : 'hero_') + k;
  const col = c => { try { return Phaser.Display.Color.HexStringToColor(c || '#ffffff').color; } catch { return 0xffffff; } };
  const LOW = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let live = [];
  const getP = () => (typeof POSES !== 'undefined' && POSES) || {};

  function paintTextures(T) {
    const paint = (key, w, h, draw) => { if (T.exists(key)) return; const c = T.createCanvas(key, w, h); draw(c.getContext(), w, h); c.refresh(); };
    const radial = (x, w, stops) => { const g = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); stops.forEach(([o, c]) => g.addColorStop(o, c)); x.fillStyle = g; x.fillRect(0, 0, w, w); };
    paint('dot', 64, 64, (x, w) => radial(x, w, [[0, '#fff'], [.3, 'rgba(255,255,255,.75)'], [1, 'rgba(255,255,255,0)']]));
    paint('ring', 128, 128, (x) => { x.strokeStyle = '#fff'; for (const [lw, a] of [[14, .25], [8, .6], [4, 1]]) { x.globalAlpha = a; x.lineWidth = lw; x.beginPath(); x.arc(64, 64, 54, 0, Math.PI * 2); x.stroke(); } });
    paint('star', 32, 32, (x) => { x.fillStyle = '#fff'; x.beginPath(); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, r = i % 2 ? 4 : 16; x.lineTo(16 + Math.cos(a) * r, 16 + Math.sin(a) * r); } x.closePath(); x.fill(); });
    paint('slash', 256, 256, (x) => { const g = x.createLinearGradient(0, 0, 256, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.55, 'rgba(255,255,255,.9)'); g.addColorStop(1, '#fff'); x.fillStyle = g; x.beginPath(); x.arc(128, 150, 118, Math.PI * 1.08, Math.PI * 1.92); x.arc(128, 190, 112, Math.PI * 1.86, Math.PI * 1.14, true); x.closePath(); x.fill(); });
    paint('beam', 64, 256, (x) => { const g = x.createLinearGradient(0, 0, 64, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.5, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 256); x.globalCompositeOperation = 'destination-in'; const v = x.createLinearGradient(0, 0, 0, 256); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(.4, '#000'); v.addColorStop(1, '#000'); x.fillStyle = v; x.fillRect(0, 0, 64, 256); });
    paint('rune', 256, 256, (x) => {
      x.strokeStyle = '#fff'; x.lineWidth = 6; x.beginPath(); x.arc(128, 128, 120, 0, 7); x.stroke(); x.lineWidth = 3; x.beginPath(); x.arc(128, 128, 98, 0, 7); x.stroke();
      for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; x.beginPath(); x.moveTo(128 + Math.cos(a) * 100, 128 + Math.sin(a) * 100); x.lineTo(128 + Math.cos(a) * (i % 2 ? 110 : 118), 128 + Math.sin(a) * (i % 2 ? 110 : 118)); x.stroke(); }
      for (const off of [0, Math.PI / 3]) { x.beginPath(); for (let i = 0; i <= 3; i++) { const a = off + i / 3 * Math.PI * 2 - Math.PI / 2; x[i ? 'lineTo' : 'moveTo'](128 + Math.cos(a) * 96, 128 + Math.sin(a) * 96); } x.stroke(); }
    });
  }

  // el: the box to draw in. key: hero key. color: hero colour. opts.intro: 'rise' (summon) or 'drop'
  function mount(el, key, color, opts = {}) {
    if (!window.Phaser || !el) return null;
    const r = el.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.max(120, Math.round(r.width * dpr)), H = Math.max(160, Math.round(r.height * dpr)), K = H / 400;
    const C = col(color);
    const api = { game: null, scene: null, play() {}, burst() {}, destroy() { try { api.game && api.game.destroy(true); } catch {} live = live.filter(x => x !== api); } };
    class Show extends Phaser.Scene {
      constructor() { super('show'); }
      preload() {
        paintTextures(this.textures);
        this.load.image('hero', `/art/cut/${artName(key)}.webp`);
        const P = getP()[key]; if (P) for (const p of Object.keys(P)) this.load.image('p_' + p, `/art/pose/${key}_${p}.webp`);
      }
      create() {
        const S = this; api.scene = S;
        const src = S.textures.get('hero').getSourceImage(), TW = src.width, TH = src.height;
        const fitH = H * .78, sc = Math.min(fitH / TH, W * .9 / TW), bx = TW * sc, by = TH * sc, fx = W / 2, fy = H * .9;
        // floor glow, rotating rune circle and a soft back light in the hero's colour
        S.add.image(fx, fy - by * .45, 'dot').setTint(C).setBlendMode('ADD').setDisplaySize(Math.min(W, bx * 2.4), Math.min(H * .95, by * 1.5)).setAlpha(.28);
        const rune = S.add.image(fx, fy, 'rune').setTint(C).setBlendMode('ADD').setDisplaySize(bx * 1.25, bx * .36).setAlpha(.75);
        S.tweens.add({ targets: rune, angle: 360, duration: 14000, repeat: -1 });
        S.add.ellipse(fx, fy, bx * .7, bx * .12, 0x000000, .35);
        if (!LOW) S.add.particles(0, 0, 'dot', { x: { min: fx - bx * .55, max: fx + bx * .55 }, y: { min: fy - 6, max: fy + 4 }, speedY: { min: -70 * K, max: -25 * K }, speedX: { min: -8, max: 8 },
          lifespan: 2400, scale: { start: .14 * K, end: 0 }, tint: [C, 0xffffff], blendMode: 'ADD', frequency: 90 });
        // the hero: a bendable strip on WebGL, a plain picture otherwise
        const bend = S.game.renderer.type === Phaser.WEBGL, SEG = 14;
        let body;
        if (bend) { const pts = []; for (let i = 0; i < SEG; i++) pts.push({ x: 0, y: -TH + TH * i / (SEG - 1) }); body = S.add.rope(fx, fy, 'hero', null, pts, false).setScale(sc); }
        else body = S.add.image(fx, fy, 'hero').setOrigin(.5, 1).setScale(sc);
        const pose = S.add.image(0, 0, 'hero').setOrigin(0).setVisible(false);
        const rig = { lean: 0, sq: 1, cur: 0, vel: 0, scur: 1, svel: 0 }, P = getP()[key] || {};
        S.events.on('update', (t) => {
          const sway = Math.sin(t / 2100) * .025, br = Math.sin(t / 420) * .016;
          rig.vel += (rig.lean + sway - rig.cur) * .15; rig.vel *= .76; rig.cur += rig.vel;
          rig.svel += (rig.sq + br - rig.scur) * .2; rig.svel *= .7; rig.scur += rig.svel;
          if (bend && body.visible) { const lag = rig.cur - (rig.lean + sway); body.points.forEach((p, i) => { const h = 1 - i / (SEG - 1); p.x = (rig.cur * TW * h * h + lag * TW * .9 * Math.max(0, h - .65)); p.y = -TH * h * rig.scur; }); body.dirty = true; }
        });
        const setPose = p => {
          const m = p && P[p] && S.textures.exists('p_' + p) && P[p];
          if (!m) { pose.setVisible(false); body.setVisible(true); return; }
          pose.setTexture('p_' + p).setPosition(fx - bx / 2 + bx * m.l / 100, fy - by + by * m.t / 100).setDisplaySize(bx * m.w / 100, by * m.h / 100).setVisible(true); body.setVisible(false);
        };
        const wait = ms => new Promise(res => S.time.delayedCall(ms, res));
        const lean = (v, ms) => new Promise(res => S.tweens.add({ targets: rig, lean: v, duration: ms, ease: 'Sine.easeInOut', onComplete: res }));
        const burst = (x, y, o) => { const e = S.add.particles(0, 0, o.tex || 'dot', { speed: { min: o.sp[0] * K, max: o.sp[1] * K }, angle: o.ang || { min: 0, max: 360 }, lifespan: o.life || 600,
          scale: { start: (o.size || .4) * K, end: 0 }, tint: o.tint, blendMode: 'ADD', gravityY: (o.grav || 0) * K, emitting: false }); e.explode(o.n || 16, x, y); S.time.delayedCall((o.life || 600) + 100, () => e.destroy()); };
        let busy = false;
        api.play = async (kind = 'strike') => {
          if (busy) return; busy = true;
          try {
            if (kind === 'cast') {
              setPose('cast'); lean(-.1, 200);
              const pil = S.add.image(fx, fy, 'beam').setOrigin(.5, 1).setTint(C).setBlendMode('ADD').setDisplaySize(bx * .2, by * 1.4).setAlpha(0);
              S.tweens.add({ targets: pil, displayWidth: bx * .9, alpha: .8, duration: 260, yoyo: true, hold: 200, onComplete: () => pil.destroy() });
              burst(fx, fy - by * .5, { n: 30, sp: [60, 260], tint: [C, 0xffffff, 0xffe14a], tex: 'star', size: .6, life: 900, grav: -60 });
              window.Sfx && Sfx.super();
              await wait(900);
            } else {
              setPose('windup'); await lean(-.3, 200);
              setPose('strike'); lean(.42, 120); window.Sfx && Sfx.hit();
              const s = S.add.image(fx + bx * .35, fy - by * .55, 'slash').setTint(0xffe6c0).setBlendMode('ADD').setScale(.3 * K);
              S.tweens.add({ targets: s, scale: .95 * K, alpha: 0, duration: 300, onComplete: () => s.destroy() });
              burst(fx + bx * .45, fy - by * .5, { n: 16, sp: [120, 380], tint: [0xffe6c0, C], size: .35, life: 450 });
              S.cameras.main.shake(140, .006);
              await wait(380);
            }
            setPose(null); await lean(0, 260);
          } finally { busy = false; }
        };
        // level up / reveal flourish
        api.burst = () => {
          const ring = S.add.image(fx, fy, 'ring').setTint(0xffe14a).setBlendMode('ADD').setScale(.1, .035);
          S.tweens.add({ targets: ring, scaleX: bx * 1.6 / 128, scaleY: bx * .5 / 128, alpha: 0, duration: 700, onComplete: () => ring.destroy() });
          burst(fx, fy - by * .4, { n: 40, sp: [80, 360], tint: [0xffe14a, 0xffffff, C], tex: 'star', size: .7, life: 1100, grav: 120 });
          rig.sq = 1.08; S.time.delayedCall(160, () => { rig.sq = 1; });
          api.play('cast');
        };
        // entrance
        if (opts.intro === 'rise') { body.setAlpha(0); body.y = fy + 30 * K; S.tweens.add({ targets: body, alpha: 1, y: fy, duration: 700, ease: 'Back.easeOut' }); burst(fx, fy - by * .3, { n: 40, sp: [60, 300], tint: [C, 0xffffff], tex: 'star', size: .6, life: 1000 }); }
        S.input.on('pointerdown', () => api.play(Math.random() < .3 ? 'cast' : 'strike'));
        // every few seconds the hero shows off on their own
        S.time.addEvent({ delay: 6500, loop: true, callback: () => !LOW && api.play(Math.random() < .5 ? 'cast' : 'strike') });
      }
    }
    try {
      api.game = new Phaser.Game({ type: Phaser.AUTO, parent: el, width: W, height: H, transparent: true, banner: false, audio: { noAudio: true },
        scale: { mode: Phaser.Scale.FIT }, render: { antialias: true }, scene: [Show] });
      live.push(api);
      return api;
    } catch { return null; }
  }
  // A row of heroes on one battle-ground strip (team formation): each breathes on its own rhythm,
  // has a rune under the feet, and attacks when tapped. heroes: [{ key, color }], front (tanks) on the right.
  function lineup(el, heroes) {
    if (!window.Phaser || !el || !heroes.length) return null;
    const r = el.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.max(200, Math.round(r.width * dpr)), H = Math.max(140, Math.round(r.height * dpr)), K = H / 260;
    const api = { game: null, destroy() { try { api.game && api.game.destroy(true); } catch {} live = live.filter(x => x !== api); } };
    class Line extends Phaser.Scene {
      constructor() { super('line'); }
      preload() { paintTextures(this.textures); heroes.forEach(h => { this.load.image('h_' + h.key, `/art/cut/${artName(h.key)}.webp`); const P = getP()[h.key]; if (P) ['windup', 'strike', 'cast'].forEach(p => P[p] && this.load.image(`p_${h.key}_${p}`, `/art/pose/${h.key}_${p}.webp`)); }); }
      create() {
        const S = this, bend = S.game.renderer.type === Phaser.WEBGL, SEG = 12, n = heroes.length, figs = [];
        heroes.forEach((h, i) => {
          const C = col(h.color), slot = n === 1 ? .5 : .12 + .76 * i / (n - 1), x = W * slot, y = H * (i % 2 ? .82 : .92);
          const src = S.textures.get('h_' + h.key).getSourceImage(), TW = src.width, TH = src.height, sc = H * .72 / TH;
          S.add.image(x, y, 'rune').setTint(C).setBlendMode('ADD').setDisplaySize(TW * sc * .95, TW * sc * .28).setAlpha(.55).setAngle(i * 30);
          S.add.ellipse(x, y, TW * sc * .55, TW * sc * .1, 0x000000, .35);
          let body; if (bend) { const pts = []; for (let j = 0; j < SEG; j++) pts.push({ x: 0, y: -TH + TH * j / (SEG - 1) }); body = S.add.rope(x, y, 'h_' + h.key, null, pts, false).setScale(sc); } else body = S.add.image(x, y, 'h_' + h.key).setOrigin(.5, 1).setScale(sc);
          const pose = S.add.image(0, 0, 'h_' + h.key).setOrigin(0).setVisible(false);
          const f = { h, x, y, TW, TH, sc, body, pose, lean: 0, cur: 0, vel: 0, ph: Math.random() * 6, P: getP()[h.key] || {}, busy: false };
          figs.push(f);
        });
        S.events.on('update', t => figs.forEach(f => {
          const sway = Math.sin(t / 2000 + f.ph) * .025; f.vel += (f.lean + sway - f.cur) * .15; f.vel *= .76; f.cur += f.vel;
          if (bend && f.body.visible) { const br = Math.sin(t / 400 + f.ph) * .016, lag = f.cur - (f.lean + sway); f.body.points.forEach((p, j) => { const hh = 1 - j / (SEG - 1); p.x = f.cur * f.TW * hh * hh + lag * f.TW * .9 * Math.max(0, hh - .65); p.y = -f.TH * hh * (1 + br); }); f.body.dirty = true; }
        }));
        const setPose = (f, p) => { const m = p && f.P[p] && S.textures.exists(`p_${f.h.key}_${p}`) && f.P[p]; const bx = f.TW * f.sc, by = f.TH * f.sc;
          if (!m) { f.pose.setVisible(false); f.body.setVisible(true); return; }
          f.pose.setTexture(`p_${f.h.key}_${p}`).setPosition(f.x - bx / 2 + bx * m.l / 100, f.y - by + by * m.t / 100).setDisplaySize(bx * m.w / 100, by * m.h / 100).setDepth(1).setVisible(true); f.body.setVisible(false); };
        const act = async f => {
          if (f.busy) return; f.busy = true; const wait = ms => new Promise(res => S.time.delayedCall(ms, res));
          setPose(f, 'windup'); f.lean = -.25; await wait(200); setPose(f, 'strike'); f.lean = .35; window.Sfx && Sfx.hit();
          const e = S.add.particles(0, 0, 'star', { speed: { min: 80 * K, max: 260 * K }, lifespan: 500, scale: { start: .5 * K, end: 0 }, tint: [col(f.h.color), 0xffffff], blendMode: 'ADD', emitting: false }); e.explode(14, f.x + f.TW * f.sc * .3, f.y - f.TH * f.sc * .5); S.time.delayedCall(600, () => e.destroy());
          await wait(380); setPose(f, null); f.lean = 0; f.busy = false;
        };
        S.input.on('pointerdown', p => { const f = figs.find(f => Math.abs(p.x - f.x) < f.TW * f.sc * .4 && p.y < f.y && p.y > f.y - f.TH * f.sc); if (f) act(f); });
        // now and then one of them shows off
        S.time.addEvent({ delay: 3200, loop: true, callback: () => !LOW && act(figs[Math.floor(Math.random() * figs.length)]) });
      }
    }
    try { api.game = new Phaser.Game({ type: Phaser.AUTO, parent: el, width: W, height: H, transparent: true, banner: false, audio: { noAudio: true }, scale: { mode: Phaser.Scale.FIT }, render: { antialias: true }, scene: [Line] }); live.push(api); return api; } catch { return null; }
  }
  // close every showcase (when a dialog closes)
  function clear() { [...live].forEach(a => a.destroy()); }
  window.RovShow = { mount, lineup, clear };
})();
