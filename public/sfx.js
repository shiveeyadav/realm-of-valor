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
