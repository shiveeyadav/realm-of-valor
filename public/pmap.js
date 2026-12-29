// Animated campaign map layer (Phaser), drawn over the painted chapter map and under the stage buttons:
// - clouds drifting across, with their shadows sliding over the land
// - chapter weather (pollen / embers / moonlit motes) and birds or bats crossing
// - the lead hero as a breathing figure that walks along the trail to the next stage after a win
// - a pulsing beacon and light shaft on the stage you can fight, a red glow on the boss
(function () {
  const MONSTERS = new Set(['drake', 'goblin', 'imp', 'shaman', 'skeleton', 'troll', 'wolf', 'wraith', 'yeti', 'scorpion', 'naga', 'kraken']);
  const artName = k => (MONSTERS.has(k) ? 'enemy_' : 'hero_') + k;
  const col = c => { try { return Phaser.Display.Color.HexStringToColor(c || '#ffffff').color; } catch { return 0xffffff; } };
  const LOW = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let cur = null; // { sig, game, canvas }

  function textures(T) {
    const paint = (key, w, h, draw) => { if (T.exists(key)) return; const c = T.createCanvas(key, w, h); draw(c.getContext(), w, h); c.refresh(); };
    const radial = (x, w, stops) => { const g = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); stops.forEach(([o, c]) => g.addColorStop(o, c)); x.fillStyle = g; x.fillRect(0, 0, w, w); };
    paint('dot', 64, 64, (x, w) => radial(x, w, [[0, '#fff'], [.3, 'rgba(255,255,255,.75)'], [1, 'rgba(255,255,255,0)']]));
    paint('cloud', 256, 128, (x) => { // a soft puffy cloud made of overlapping blobs
      for (const [cx, cy, r] of [[70, 80, 46], [120, 60, 58], [175, 78, 44], [140, 92, 40], [95, 95, 38], [205, 92, 30]]) {
        const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(.7, 'rgba(255,255,255,.7)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill();
      }
    });
    paint('beam', 64, 256, (x) => { const g = x.createLinearGradient(0, 0, 64, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.5, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 256); x.globalCompositeOperation = 'destination-in'; const v = x.createLinearGradient(0, 0, 0, 256); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(.5, '#000'); v.addColorStop(1, '#000'); x.fillStyle = v; x.fillRect(0, 0, 64, 256); });
    paint('ring', 128, 128, (x) => { x.strokeStyle = '#fff'; for (const [lw, a] of [[14, .25], [8, .6], [4, 1]]) { x.globalAlpha = a; x.lineWidth = lw; x.beginPath(); x.arc(64, 64, 54, 0, Math.PI * 2); x.stroke(); } });
    paint('bird', 32, 16, (x) => { x.strokeStyle = '#1a1410'; x.lineWidth = 2.4; x.lineCap = 'round'; x.beginPath(); x.moveTo(2, 4); x.quadraticCurveTo(9, 12, 16, 8); x.quadraticCurveTo(23, 12, 30, 4); x.stroke(); });
  }

  // o: { chapter, stage, hero, color, pts: [[x%,y%]...] }
  function mount(el, o) {
    if (!window.Phaser || !el) return;
    const sig = [o.chapter, o.stage, o.hero].join('|');
    const r = el.getBoundingClientRect(); if (r.width < 50) return;
    // same map as before (the page re-draws every 30 s): just move the running canvas over
    if (cur && cur.sig === sig && cur.w === Math.round(r.width) && cur.game.canvas) { el.appendChild(cur.game.canvas); return; }
    if (cur) { try { cur.game.destroy(true); } catch {} cur = null; }
    const dpr = Math.min(2, window.devicePixelRatio || 1), W = Math.round(r.width * dpr), H = Math.round(r.height * dpr), K = H / 300;
    const ak = o.art || o.chapter || 1, k = (ak - 1) % 6, P = o.pts.map(([x, y]) => [x / 100 * W, y / 100 * H]);
    // remember the stage we last showed so the hero can walk to the new one after a win
    const last = +(localStorage.getItem('rov_mapstage_' + o.chapter) || o.stage); localStorage.setItem('rov_mapstage_' + o.chapter, o.stage);
    class MapScene extends Phaser.Scene {
      constructor() { super('map'); }
      preload() { textures(this.textures); const hk = o.hero && window.RovSkin ? RovSkin.key(o.hero, ak) : o.hero; // the chapter's costume
        if (o.hero) this.load.image('hero', `/art/cut/${artName(hk)}.webp`); const PZ = (typeof POSES !== 'undefined' && POSES && POSES[hk]) || {}; for (const p of ['walk1', 'walk2']) if (PZ[p]) this.load.image('p_' + p, `/art/pose/${hk}_${p}.webp`); }
      create() {
        const S = this;
        S.game.canvas.classList.add('mapfx');
        // cloud shadows on the ground and the clouds themselves
        if (!LOW) for (let i = 0; i < 4; i++) {
          const y = H * (.12 + i * .2), s = (1.1 + Math.random() * .8) * K, sp = 26000 + Math.random() * 18000, x0 = -W * .3 - i * W * .25;
          const sh = S.add.image(x0, y + H * .22, 'cloud').setTint(0x000000).setAlpha(.16).setScale(s * 1.1, s * .6);
          const cl = S.add.image(x0, y, 'cloud').setAlpha(k === 2 || k === 5 ? .2 : .5).setScale(s, s * .7).setTint([0xffffff, 0xffd8c0, 0xb8c0ff, 0xf4f8ff, 0xfff0d0, 0x9ad8f0][k]);
          S.tweens.add({ targets: [sh, cl], x: W * 1.3, duration: sp, repeat: -1, delay: -i * sp / 4, onRepeat: () => { } });
        }
        // weather
        if (!LOW) {
          const amb = [[0xfff3b0, 0xd8ff9a], [0xffb04a, 0xff6a2a], [0xbfd0ff, 0xffffff], [0xffffff, 0xe8f4ff], [0xffe0a0, 0xf0c070], [0xbff4ff, 0xffffff]][k];
          S.add.particles(0, 0, 'dot', { x: { min: 0, max: W }, y: { min: H * .1, max: H }, speedY: { min: (k === 1 ? -40 : k === 3 ? 30 : -12) * K, max: (k === 1 ? -80 : k === 3 ? 60 : -24) * K }, speedX: { min: -10 * K, max: 10 * K },
            lifespan: 5000, scale: { start: .1 * K, end: 0 }, alpha: { start: .9, end: 0 }, tint: amb, blendMode: 'ADD', frequency: 160 }).fastForward(5000);
          // a flock of birds (bats in the ruins) crossing now and then
          const flock = () => {
            const y = H * (.15 + Math.random() * .3), dir = Math.random() < .5 ? 1 : -1;
            for (let i = 0; i < 5; i++) {
              const b = S.add.image(dir > 0 ? -30 - i * 18 * K : W + 30 + i * 18 * K, y + (i % 2) * 10 * K + i * 4 * K, 'bird').setScale((k === 2 ? .8 : .6) * K).setFlipX(dir < 0).setAlpha(.85);
              S.tweens.add({ targets: b, scaleY: { from: .6 * K, to: .15 * K }, duration: 180 + i * 10, yoyo: true, repeat: -1 });
              S.tweens.add({ targets: b, x: dir > 0 ? W + 60 : -60, y: y - H * .08, duration: 9000, onComplete: () => b.destroy() });
            }
          };
          S.time.addEvent({ delay: 11000, loop: true, callback: flock }); S.time.delayedCall(1500, flock);
        }
        // beacon on the stage to fight; boss stage glows red
        const now = P[o.stage - 1], boss = P[P.length - 1];
        if (now) {
          const beam = S.add.image(now[0], now[1], 'beam').setOrigin(.5, 1).setTint(0xffe08a).setBlendMode('ADD').setDisplaySize(26 * K, H * .7).setAlpha(.45);
          S.tweens.add({ targets: beam, alpha: .18, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
          S.time.addEvent({ delay: 1300, loop: true, callback: () => { const rg = S.add.image(now[0], now[1], 'ring').setTint(0xffe08a).setBlendMode('ADD').setScale(.1 * K, .04 * K); S.tweens.add({ targets: rg, scaleX: .7 * K, scaleY: .25 * K, alpha: 0, duration: 1200, onComplete: () => rg.destroy() }); } });
        }
        if (boss && o.stage <= P.length) { const g = S.add.image(boss[0], boss[1], 'dot').setTint(0xff3020).setBlendMode('ADD').setScale(1.6 * K).setAlpha(.35); S.tweens.add({ targets: g, alpha: .12, scale: 2 * K, duration: 900, yoyo: true, repeat: -1 }); }
        // the lead hero, breathing on a bending strip; walks the trail from the last stage after a win
        if (o.hero && S.textures.exists('hero')) {
          const src = S.textures.get('hero').getSourceImage(), TW = src.width, TH = src.height, hh = 78 * K, sc = hh / TH;
          const bend = S.game.renderer.type === Phaser.WEBGL, SEG = 10;
          const c = S.add.container(0, 0);
          const shadow = S.add.ellipse(0, 0, hh * .55, hh * .12, 0x000000, .4);
          let body; if (bend) { const pts = []; for (let i = 0; i < SEG; i++) pts.push({ x: 0, y: -TH + TH * i / (SEG - 1) }); body = S.add.rope(0, 0, 'hero', null, pts, false).setScale(sc); } else body = S.add.image(0, 0, 'hero').setOrigin(.5, 1).setScale(sc);
          const walk = S.add.image(0, 0, 'hero').setOrigin(.5, 1).setVisible(false);
          c.add([shadow, body, walk]);
          const off = -26 * K; // stand just left of the stage button
          let walking = false, step = 0, lean = 0;
          S.events.on('update', (t) => {
            if (!bend || !body.visible) return;
            const sway = Math.sin(t / 1700) * .03 + lean, br = Math.sin(t / 380) * .018;
            body.points.forEach((p, i) => { const h = 1 - i / (SEG - 1); p.x = sway * TW * h * h; p.y = -TH * h * (1 + br); }); body.dirty = true;
          });
          const showWalk = on => {
            walking = on; const has = S.textures.exists('p_walk1');
            if (on && has) { body.setVisible(false); walk.setVisible(true); } else { body.setVisible(true); walk.setVisible(false); }
          };
          S.time.addEvent({ delay: 220, loop: true, callback: () => { if (!walking) return; step++; const key = step % 2 ? 'p_walk2' : 'p_walk1'; if (S.textures.exists(key)) { const im = S.textures.get(key).getSourceImage(); walk.setTexture(key).setDisplaySize(im.width * sc, im.height * sc); } } });
          const from = P[Math.max(0, Math.min(P.length - 1, last - 1))], to = now || P[P.length - 1];
          c.setPosition(from[0] + off, from[1]);
          if (last < o.stage && !LOW) {
            // walk along the trail through each stage in between
            const path = P.slice(last - 1, o.stage).map(p => [p[0] + off, p[1]]);
            showWalk(true); lean = .06;
            (async () => {
              await new Promise(res => S.time.delayedCall(600, res));
              for (let i = 1; i < path.length; i++) {
                const [x, y] = path[i];
                await new Promise(res => S.tweens.add({ targets: c, x, y, duration: Math.hypot(x - c.x, y - c.y) / K * 9 + 400, ease: 'Sine.easeInOut', onComplete: res }));
              }
              showWalk(false); lean = 0;
            })();
          } else c.setPosition(to[0] + off, to[1]);
          S.tweens.add({ targets: shadow, scaleX: .85, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        }
      }
    }
    try {
      const game = new Phaser.Game({ type: Phaser.AUTO, parent: el, width: W, height: H, transparent: true, banner: false, audio: { noAudio: true },
        scale: { mode: Phaser.Scale.FIT }, render: { antialias: true }, input: false, scene: [MapScene] });
      cur = { sig, game, w: Math.round(r.width) };
    } catch {}
  }
  window.RovMap = { mount };
})();
