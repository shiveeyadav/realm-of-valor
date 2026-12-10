// Glowing particle effects for battles, drawn on one canvas with additive blending.
// Fx.burst(x, y, opts) and helpers; coordinates are in stage pixels.
(function () {
  let cv = null, ctx = null, parts = [], running = false, dpr = 1, host = null;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function attach(stage) {
    host = stage;
    if (!cv) { cv = document.createElement('canvas'); cv.className = 'fxcanvas'; }
    if (cv.parentNode !== stage) stage.appendChild(cv);
    resize();
  }
  function resize() {
    if (!cv || !host) return;
    const r = host.getBoundingClientRect(); dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.max(1, r.width * dpr); cv.height = Math.max(1, r.height * dpr);
    cv.style.width = r.width + 'px'; cv.style.height = r.height + 'px';
    ctx = cv.getContext('2d');
  }
  addEventListener('resize', resize);

  const rand = (a, b) => a + Math.random() * (b - a);
  function hex(c) { const n = parseInt(c.slice(1), 16); return c.length === 4 ? [((n >> 8) & 15) * 17, ((n >> 4) & 15) * 17, (n & 15) * 17] : [n >> 16 & 255, n >> 8 & 255, n & 255]; }

  function add(p) { if (reduce && parts.length > 40) return; parts.push(p); if (!running) { running = true; requestAnimationFrame(tick); } }

  function tick(t) {
    if (!ctx) { running = false; return; }
    const W = cv.width, H = cv.height;
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    const now = performance.now();
    parts = parts.filter(p => now - p.born < p.life);
    for (const p of parts) {
      const k = (now - p.born) / p.life, dt = 1 / 60;
      p.vx *= p.drag; p.vy = p.vy * p.drag + p.g * dt * 60;
      p.x += p.vx; p.y += p.vy; p.rot += p.spin;
      const a = p.fade === 'in-out' ? Math.sin(Math.PI * k) : 1 - k;
      const size = p.size * (p.grow ? 1 + k * p.grow : 1 - k * .6) * dpr;
      const [r, g, b] = p.rgb, x = p.x * dpr, y = p.y * dpr;
      if (p.type === 'glow') {
        const gr = ctx.createRadialGradient(x, y, 0, x, y, size);
        gr.addColorStop(0, `rgba(255,255,255,${a * .9})`); gr.addColorStop(.25, `rgba(${r},${g},${b},${a * .8})`); gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
        ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, size, 0, 7); ctx.fill();
      } else if (p.type === 'streak') {
        const len = Math.hypot(p.vx, p.vy) * 3.2 * dpr + size;
        const ang = Math.atan2(p.vy, p.vx);
        ctx.strokeStyle = `rgba(${r},${g},${b},${a})`; ctx.lineWidth = Math.max(1, size * .45); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - Math.cos(ang) * len, y - Math.sin(ang) * len); ctx.stroke();
      } else if (p.type === 'shard') {
        ctx.save(); ctx.translate(x, y); ctx.rotate(p.rot);
        ctx.fillStyle = `rgba(${r},${g},${b},${a})`; ctx.beginPath(); ctx.moveTo(0, -size); ctx.lineTo(size * .35, 0); ctx.lineTo(0, size); ctx.lineTo(-size * .35, 0); ctx.fill(); ctx.restore();
      } else if (p.type === 'ring') {
        ctx.strokeStyle = `rgba(${r},${g},${b},${a})`; ctx.lineWidth = Math.max(1, p.width * (1 - k) * dpr);
        ctx.beginPath(); ctx.arc(x, y, p.size * dpr * (.2 + k * 1.1), 0, 7); ctx.stroke();
      } else if (p.type === 'smoke') {
        ctx.globalCompositeOperation = 'source-over';
        const gr = ctx.createRadialGradient(x, y, 0, x, y, size);
        gr.addColorStop(0, `rgba(${r},${g},${b},${a * .35})`); gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
        ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, size, 0, 7); ctx.fill();
        ctx.globalCompositeOperation = 'lighter';
      } else if (p.type === 'arc') {
        // crescent slash
        ctx.save(); ctx.translate(x, y); ctx.rotate(p.rot);
        const R = p.size * dpr, sweep = Math.PI * (.5 + k * .55);
        ctx.strokeStyle = `rgba(255,255,255,${a})`; ctx.lineWidth = 5 * dpr * (1 - k); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(0, 0, R, -sweep / 2, sweep / 2); ctx.stroke();
        ctx.strokeStyle = `rgba(${r},${g},${b},${a * .7})`; ctx.lineWidth = 14 * dpr * (1 - k);
        ctx.beginPath(); ctx.arc(0, 0, R * .94, -sweep / 2, sweep / 2); ctx.stroke(); ctx.restore();
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    if (parts.length) requestAnimationFrame(tick); else { running = false; ctx.clearRect(0, 0, W, H); }
  }

  function burst(x, y, o = {}) {
    const rgb = hex(o.color || '#ffd24a'), n = reduce ? Math.min(6, o.n || 14) : (o.n || 14), now = performance.now();
    for (let i = 0; i < n; i++) {
      const a = (o.angle != null ? o.angle + rand(-(o.cone || Math.PI), o.cone || Math.PI) : rand(0, Math.PI * 2)), sp = rand(.35, 1) * (o.speed || 5);
      add({ type: o.type || 'streak', x: x + rand(-(o.jitter || 0), o.jitter || 0), y: y + rand(-(o.jitter || 0), o.jitter || 0), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (o.up || 0),
        g: o.gravity ?? .12, drag: o.drag ?? .94, size: rand(.6, 1.2) * (o.size || 6), life: rand(.7, 1.1) * (o.life || 600), born: now + (o.delay || 0) * Math.random(),
        rgb, rot: rand(0, 6.3), spin: rand(-.2, .2), grow: o.grow || 0, fade: o.fade || 'out' });
    }
  }
  const glow = (x, y, color, size = 60, life = 380) => add({ type: 'glow', x, y, vx: 0, vy: 0, g: 0, drag: 1, size, life, born: performance.now(), rgb: hex(color), rot: 0, spin: 0, grow: .3, fade: 'out' });
  const shock = (x, y, color, size = 90, life = 420, width = 8) => add({ type: 'ring', x, y, vx: 0, vy: 0, g: 0, drag: 1, size, width, life, born: performance.now(), rgb: hex(color), rot: 0, spin: 0 });
  const slash = (x, y, dir, color = '#ffe08a', size = 70) => add({ type: 'arc', x, y, vx: 0, vy: 0, g: 0, drag: 1, size, life: 260, born: performance.now(), rgb: hex(color), rot: (dir > 0 ? 0 : Math.PI) + rand(-.5, .5), spin: 0 });

  // Ready-made looks
  const Fx = {
    attach, resize, burst, glow, shock, slash,
    hit(x, y, color, crit) {
      glow(x, y, color, crit ? 90 : 55, crit ? 420 : 300);
      burst(x, y, { color, n: crit ? 26 : 14, speed: crit ? 9 : 6, size: crit ? 7 : 5, life: crit ? 650 : 480, gravity: .18 });
      if (crit) { shock(x, y, '#fff3b0', 120, 450, 10); burst(x, y, { color: '#ffffff', n: 8, speed: 12, size: 3, life: 300 }); }
    },
    fire(x, y, big) {
      glow(x, y, '#ff8a2a', big ? 140 : 90, 520); shock(x, y, '#ffb04a', big ? 160 : 100, 500, 12);
      burst(x, y, { type: 'glow', color: '#ff6a1a', n: big ? 26 : 14, speed: big ? 6 : 4, size: big ? 26 : 18, life: 700, gravity: -.06, grow: .4 });
      burst(x, y, { color: '#ffd27a', n: big ? 30 : 16, speed: 8, size: 4, life: 800, gravity: .2 });
      burst(x, y - 10, { type: 'smoke', color: '#3a2a20', n: 8, speed: 2, size: 40, life: 1200, gravity: -.04, grow: 1, fade: 'in-out', delay: 150 });
    },
    ice(x, y) {
      glow(x, y, '#9fe0ff', 90, 500); shock(x, y, '#cfefff', 110, 500, 9);
      burst(x, y, { type: 'shard', color: '#bfeaff', n: 18, speed: 7, size: 11, life: 800, gravity: .25 });
      burst(x, y, { type: 'glow', color: '#ffffff', n: 10, speed: 2, size: 10, life: 900, gravity: -.02, fade: 'in-out' });
    },
    bolt(x, y) {
      glow(x, y, '#fff27a', 120, 300); shock(x, y, '#fffbd0', 130, 350, 12);
      burst(x, y, { color: '#fff7b0', n: 24, speed: 11, size: 4, life: 380, gravity: 0, drag: .9 });
    },
    shadow(x, y) {
      glow(x, y, '#a060ff', 90, 520);
      burst(x, y, { type: 'smoke', color: '#3a1a5a', n: 14, speed: 3, size: 44, life: 1000, gravity: -.03, grow: .8, fade: 'in-out' });
      burst(x, y, { color: '#d0a0ff', n: 16, speed: 7, size: 4, life: 600 });
    },
    heal(x, y) {
      glow(x, y - 30, '#8affb0', 70, 700);
      burst(x, y + 10, { type: 'glow', color: '#9cffb8', n: 16, speed: 1.6, size: 9, life: 1100, gravity: -.12, angle: -Math.PI / 2, cone: .7, jitter: 26, fade: 'in-out' });
      burst(x, y, { color: '#e8fff0', n: 10, speed: 3, size: 3, life: 900, gravity: -.1, angle: -Math.PI / 2, cone: .5, jitter: 20 });
    },
    shield(x, y) { shock(x, y - 20, '#8ad0ff', 80, 600, 6); burst(x, y - 20, { type: 'glow', color: '#7ac0ff', n: 10, speed: 2, size: 12, life: 700, gravity: -.02, fade: 'in-out' }); },
    aura(x, y, color) {
      burst(x, y, { type: 'glow', color, n: 22, speed: 1.4, size: 10, life: 900, gravity: -.16, angle: -Math.PI / 2, cone: .6, jitter: 34, fade: 'in-out' });
      shock(x, y - 40, color, 80, 600, 5);
    },
    dust(x, y) { burst(x, y, { type: 'smoke', color: '#a08a6a', n: 10, speed: 3, size: 26, life: 900, gravity: -.02, angle: -Math.PI / 2, cone: 1.4, grow: .8, fade: 'in-out' }); },
    trail(x, y, color) { add({ type: 'glow', x, y, vx: 0, vy: 0, g: 0, drag: 1, size: 12, life: 260, born: performance.now(), rgb: hex(color), rot: 0, spin: 0, fade: 'out' }); },
  };
  window.Fx = Fx;
})();
