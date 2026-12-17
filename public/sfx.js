// Battle sounds made with Web Audio (no sound files to download).
(function () {
  let ctx = null, muted = localStorage.getItem('rov_mute') === '1';
  const ac = () => { if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } } if (ctx.state === 'suspended') ctx.resume(); return ctx; };

  // master bus: a compressor so big hits punch without clipping, and a short generated reverb for a "battlefield" feel
  let bus = null, verb = null;
  function out() {
    const a = ac(); if (!a) return null; if (bus) return bus;
    const comp = a.createDynamicsCompressor(); comp.threshold.value = -16; comp.knee.value = 8; comp.ratio.value = 5; comp.attack.value = .002; comp.release.value = .18; comp.connect(a.destination);
    bus = a.createGain(); bus.gain.value = 1; bus.connect(comp);
    const len = Math.floor(a.sampleRate * 1.1), ir = a.createBuffer(2, len, a.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    const conv = a.createConvolver(); conv.buffer = ir; verb = a.createGain(); verb.gain.value = .22; verb.connect(conv).connect(comp);
    return bus;
  }
  const R = (a, b) => a + Math.random() * (b - a);
  function env(g, t, vol, atk, dur) { g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + atk); g.gain.exponentialRampToValueAtTime(.0001, t + dur); }
  // filtered noise with a moving filter: whooshes, cracks, thuds
  function sweep(dur, vol, type, f0, f1, q = 1, delay = 0, wet = 0) {
    const a = ac(); if (!a || muted) return; const o = out(), t = a.currentTime + delay;
    const n = Math.floor(a.sampleRate * dur), buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); s.buffer = buf; f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur); env(g, t, vol, Math.min(.02, dur / 3), dur);
    s.connect(f).connect(g).connect(o); if (wet && verb) { const w = a.createGain(); w.gain.value = wet; g.connect(w).connect(verb); } s.start(t); s.stop(t + dur + .02);
  }
  // metal ringing: inharmonic partials like a struck blade
  function metal(base, dur, vol, delay = 0, wet = .6) {
    const a = ac(); if (!a || muted) return; const o = out(), t = a.currentTime + delay;
    [1, 2.76, 5.4, 8.93, 13.3].forEach((m, i) => { const osc = a.createOscillator(), g = a.createGain(); osc.type = 'sine'; osc.frequency.value = base * m * R(.995, 1.005);
      env(g, t, vol / (1 + i * .8), .002, dur / (1 + i * .45)); osc.connect(g).connect(o); if (verb) { const w = a.createGain(); w.gain.value = wet; g.connect(w).connect(verb); } osc.start(t); osc.stop(t + dur + .05); });
  }
  function thump(f0, dur, vol, delay = 0) { const a = ac(); if (!a || muted) return; const o = out(), t = a.currentTime + delay, osc = a.createOscillator(), g = a.createGain(); osc.type = 'sine'; osc.frequency.setValueAtTime(f0, t); osc.frequency.exponentialRampToValueAtTime(Math.max(30, f0 * .35), t + dur); env(g, t, vol, .004, dur); osc.connect(g).connect(o); osc.start(t); osc.stop(t + dur + .03); }
  function tone(freq, dur, type = 'sine', vol = .18, slide = 0, delay = 0) {
    const a = ac(); if (!a || muted) return;
    const t = a.currentTime + delay, o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g).connect(out() || a.destination); o.start(t); o.stop(t + dur + .02);
  }
  function noise(dur, vol = .2, hp = 800, delay = 0) {
    const a = ac(); if (!a || muted) return;
    const t = a.currentTime + delay, n = Math.floor(a.sampleRate * dur), buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    s.buffer = buf; f.type = 'highpass'; f.frequency.value = hp; g.gain.value = vol;
    s.connect(f).connect(g).connect(out() || a.destination); s.start(t);
  }

  // ---------- background music: a small generated score (no files) ----------
  // Two moods: 'menu' (calm, fantasy-village feel) and 'battle' (faster, drums, minor key).
  const N = m => 440 * Math.pow(2, (m - 69) / 12);
  const SONGS = {
    menu:   { bpm: 84,  chords: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]], arp: [0, 1, 2, 1, 2, 1, 0, 2], drums: false, lead: [76, 74, 72, 71, 72, 74, 72, 69] },
    battle: { bpm: 138, chords: [[50, 53, 57], [46, 50, 53], [48, 52, 55], [45, 49, 52]], arp: [0, 2, 1, 2, 0, 2, 1, 2], drums: true,  lead: [74, 77, 76, 74, 72, 74, 69, 73] },
  };
  let song = null, mood = null, mGain = null, nextT = 0, beat = 0, timer = null;
  function voice(freq, t, dur, type, vol, dest) {
    const a = ctx, o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(.04, dur / 4)); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g).connect(dest); o.start(t); o.stop(t + dur + .05);
  }
  function drum(t, low) {
    const a = ctx, n = Math.floor(a.sampleRate * (low ? .18 : .06)), buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, low ? 3 : 6);
    const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    s.buffer = buf; f.type = low ? 'lowpass' : 'highpass'; f.frequency.value = low ? 160 : 5000; g.gain.value = low ? .9 : .25;
    s.connect(f).connect(g).connect(mGain); s.start(t);
    if (low) voice(55, t, .2, 'sine', .5, mGain);
  }
  function schedule() {
    if (!song || !ctx) return;
    const step = 60 / song.bpm / 2; // eighth notes
    while (nextT < ctx.currentTime + .25) {
      const bar = Math.floor(beat / 8) % song.chords.length, i = beat % 8, ch = song.chords[bar];
      if (i === 0) { ch.forEach(m => voice(N(m), nextT, step * 8, 'triangle', .05, mGain)); voice(N(ch[0] - 12), nextT, step * 8, 'sine', .12, mGain); }
      voice(N(ch[song.arp[i]] + 12), nextT, step * 1.6, 'square', .018, mGain);
      if (beat % 16 === 8 || beat % 16 === 12) voice(N(song.lead[(beat >> 1) % song.lead.length]), nextT, step * 3.5, 'sine', .035, mGain);
      if (song.drums) { if (i === 0 || i === 4) drum(nextT, true); if (i % 2 === 1) drum(nextT, false); }
      nextT += step; beat++;
    }
  }
  function music(m) {
    mood = m || null;
    const a = ac(); if (!a) return;
    if (!mGain) { mGain = a.createGain(); mGain.gain.value = 0; mGain.connect(a.destination); }
    const want = muted || !mood ? null : SONGS[mood];
    if (want === song) return;
    const t = a.currentTime;
    mGain.gain.cancelScheduledValues(t); mGain.gain.setValueAtTime(mGain.gain.value, t); mGain.gain.linearRampToValueAtTime(0, t + .4);
    clearInterval(timer); timer = null;
    setTimeout(() => {
      song = want; if (!song) return;
      beat = 0; nextT = a.currentTime + .05;
      mGain.gain.setValueAtTime(0, a.currentTime); mGain.gain.linearRampToValueAtTime(.55, a.currentTime + 1.2);
      timer = setInterval(schedule, 90); schedule();
    }, song ? 420 : 0);
    if (!want) song = null;
  }
  document.addEventListener('visibilitychange', () => { if (!mGain || !ctx) return; mGain.gain.setTargetAtTime(document.hidden ? 0 : (song ? .55 : 0), ctx.currentTime, .2); });

  window.Sfx = {
    get muted() { return muted; },
    toggle() { muted = !muted; localStorage.setItem('rov_mute', muted ? '1' : '0'); if (!muted) this.click(); music(mood); return muted; },
    unlock() { ac(); },
    music,
    coin(i = 0) { tone(1320 + i * 40, .07, 'square', .04, 1.2, 0); tone(1760 + i * 40, .09, 'square', .03, 1, .05); },
    chest() { noise(.25, .12, 400); tone(196, .2, 'triangle', .12, 1.5); [784, 988, 1175, 1568].forEach((f, i) => tone(f, .3, 'triangle', .07, 1, .18 + i * .07)); },
    click() { tone(660, .06, 'square', .06); },
    // ---- combat ----
    swing(heavy) { sweep(heavy ? .26 : .18, heavy ? .34 : .26, 'bandpass', R(500, 700), R(2600, 3400), 1.6); },
    hit(kind = 'blade') { // a weapon landing on a body / armour
      if (kind === 'claw') { sweep(.12, .4, 'bandpass', 2400, 900, 2); sweep(.1, .3, 'lowpass', 900, 200, .7, .01); thump(140, .12, .45); return; }
      if (kind === 'blunt') { thump(110, .2, .8); sweep(.12, .35, 'lowpass', 1400, 200, .8); return; }
      if (kind === 'magic') { tone(R(700, 900), .18, 'sawtooth', .07, .3); sweep(.22, .25, 'bandpass', 3000, 600, 4, 0, .5); thump(160, .12, .35); return; }
      if (kind === 'arrow') { sweep(.06, .35, 'highpass', 3000, 1500, .7); thump(170, .09, .45); return; }
      sweep(.07, .45, 'highpass', 4000, 1800, .7); thump(R(130, 160), .14, .6); sweep(.14, .25, 'lowpass', 1200, 250, .8, .01); metal(R(900, 1100), .14, .05, .005, .2);
    },
    crit() { thump(95, .38, 1); sweep(.09, .6, 'highpass', 5000, 1500, .7); sweep(.4, .3, 'lowpass', 1600, 120, .7, .02, .4); metal(R(600, 700), .5, .1, .01); },
    clang() { // two blades meeting
      sweep(.05, .7, 'highpass', 6000, 3000, .7); metal(R(1150, 1350), 1.1, .2, 0, .8); metal(R(1750, 1950), .7, .1, .01, .8); thump(220, .1, .35);
    },
    block() { metal(R(420, 520), .5, .22, 0, .6); thump(120, .16, .6); sweep(.08, .3, 'bandpass', 2000, 800, 1.2); },
    bow() { tone(R(180, 220), .22, 'triangle', .12, .7); sweep(.18, .15, 'highpass', 2500, 6000, .7, .02); },
    zap() { tone(R(500, 600), .3, 'sawtooth', .05, 2.5); sweep(.3, .18, 'bandpass', 800, 4000, 3, 0, .5); },
    shoot(kind) { if (kind === 'arrow') return this.bow(); if (kind === 'magic') return this.zap(); sweep(.15, .2, 'bandpass', 600, 2400, 1.5); },
    super() { tone(220, .5, 'sawtooth', .07, 2.2); tone(330, .5, 'sawtooth', .06, 2.2, .04); noise(.4, .1, 2500, .15); },
    heal() { [523, 659, 784].forEach((f, i) => tone(f, .35, 'sine', .08, 1, i * .07)); },
    death() { thump(80, .5, .8); sweep(.5, .25, 'lowpass', 900, 80, .7, .02, .5); tone(300, .45, 'triangle', .06, .35); },
    win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, .35, 'triangle', .1, 1, i * .12)); },
    lose() { [392, 330, 262].forEach((f, i) => tone(f, .45, 'triangle', .1, .9, i * .18)); },
  };
})();
