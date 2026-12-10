// Battle sounds made with Web Audio (no sound files to download).
(function () {
  let ctx = null, muted = localStorage.getItem('rov_mute') === '1';
  const ac = () => { if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } } if (ctx.state === 'suspended') ctx.resume(); return ctx; };

  function tone(freq, dur, type = 'sine', vol = .18, slide = 0, delay = 0) {
    const a = ac(); if (!a || muted) return;
    const t = a.currentTime + delay, o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + .02);
  }
  function noise(dur, vol = .2, hp = 800, delay = 0) {
    const a = ac(); if (!a || muted) return;
    const t = a.currentTime + delay, n = Math.floor(a.sampleRate * dur), buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    s.buffer = buf; f.type = 'highpass'; f.frequency.value = hp; g.gain.value = vol;
    s.connect(f).connect(g).connect(a.destination); s.start(t);
  }

  window.Sfx = {
    get muted() { return muted; },
    toggle() { muted = !muted; localStorage.setItem('rov_mute', muted ? '1' : '0'); if (!muted) this.click(); return muted; },
    unlock() { ac(); },
    click() { tone(660, .06, 'square', .06); },
    hit() { noise(.09, .16, 1200); tone(180, .08, 'triangle', .12, .6); },
    crit() { noise(.16, .26, 600); tone(120, .22, 'sawtooth', .12, .4); tone(880, .1, 'square', .05, 1.5, .02); },
    shoot() { noise(.07, .08, 3000); tone(1200, .08, 'sine', .05, .5); },
    super() { tone(220, .5, 'sawtooth', .07, 2.2); tone(330, .5, 'sawtooth', .06, 2.2, .04); noise(.4, .1, 2500, .15); },
    heal() { [523, 659, 784].forEach((f, i) => tone(f, .35, 'sine', .08, 1, i * .07)); },
    death() { tone(300, .45, 'triangle', .1, .35); },
    win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, .35, 'triangle', .1, 1, i * .12)); },
    lose() { [392, 330, 262].forEach((f, i) => tone(f, .45, 'triangle', .1, .9, i * .18)); },
  };
})();
