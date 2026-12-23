// A little synthesised band organ playing "Auld Lang Syne" (public domain), plus distant booms.
const N = { C4: 60, D4: 62, E4: 64, F4: 65, G4: 67, A4: 69, C5: 72, D5: 74 };
// [note, beats]
const TUNE = [
  ['C4', 1], ['F4', 1.5], ['F4', 0.5], ['F4', 1], ['A4', 1], ['G4', 1.5], ['F4', 0.5], ['G4', 1], ['A4', 1],
  ['F4', 1.5], ['F4', 0.5], ['A4', 1], ['C5', 1], ['D5', 3], ['D5', 1],
  ['C5', 1.5], ['A4', 0.5], ['A4', 1], ['F4', 1], ['G4', 1.5], ['F4', 0.5], ['G4', 1], ['A4', 1],
  ['F4', 1.5], ['D4', 0.5], ['D4', 1], ['C4', 1], ['F4', 3], ['D5', 1],
  ['C5', 1.5], ['A4', 0.5], ['A4', 1], ['F4', 1], ['G4', 1.5], ['F4', 0.5], ['G4', 1], ['D5', 1],
  ['C5', 1.5], ['A4', 0.5], ['A4', 1], ['C5', 1], ['D5', 3], ['D5', 1],
  ['C5', 1.5], ['A4', 0.5], ['A4', 1], ['F4', 1], ['G4', 1.5], ['F4', 0.5], ['G4', 1], ['A4', 1],
  ['F4', 1.5], ['D4', 0.5], ['D4', 1], ['C4', 1], ['F4', 3],
];
// One chord per four-beat bar, after the pickup.
const F = [41, 57, 60, 65], C = [36, 55, 60, 64], Bb = [46, 58, 62, 65];
const CHORDS = [F, C, F, Bb, F, C, Bb, F, F, C, F, Bb, F, C, Bb, F];
const BEAT = 0.5;
const hz = (m) => 440 * 2 ** ((m - 69) / 12);

export class Sound {
  on = false;
  start() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.out = this.ctx.createGain();
      this.out.gain.value = 0.5;
      const comp = this.ctx.createDynamicsCompressor();
      this.out.connect(comp).connect(this.ctx.destination);
      const n = this.ctx.sampleRate * 2;
      this.noise = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    }
    this.on = true;
    this.ctx.resume();
    if (!this.timer) this.loop();
  }
  stop() {
    this.on = false;
    this.ctx?.suspend();
  }
  pipe(midi, t, len, vol) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.02);
    g.gain.setValueAtTime(vol * 0.8, t + len * 0.8);
    g.gain.linearRampToValueAtTime(0, t + len);
    g.connect(this.out);
    for (const [mult, type, amt] of [[1, 'triangle', 1], [2, 'sine', 0.5], [2.01, 'sine', 0.3]]) {
      const o = this.ctx.createOscillator();
      const a = this.ctx.createGain();
      a.gain.value = amt;
      o.type = type;
      o.frequency.value = hz(midi) * mult;
      o.connect(a).connect(g);
      o.start(t);
      o.stop(t + len + 0.05);
    }
  }
  loop() {
    let t = this.ctx.currentTime + 0.15;
    const begin = t;
    for (const [n, b] of TUNE) {
      this.pipe(N[n] + 12, t, b * BEAT * 0.94, 0.13);
      t += b * BEAT;
    }
    CHORDS.forEach((c, i) => {
      const bar = begin + BEAT * (1 + i * 4);
      for (const b of [0, 2]) this.pipe(c[0], bar + b * BEAT, BEAT * 0.8, 0.16);
      for (const b of [1, 3]) for (const m of c.slice(1)) this.pipe(m, bar + b * BEAT, BEAT * 0.45, 0.045);
    });
    // The audio clock stops while sound is off, so poll it rather than using a fixed timeout.
    this.timer = setInterval(() => {
      if (this.ctx.currentTime < t + 1.2) return;
      clearInterval(this.timer);
      this.loop();
    }, 300);
  }
  boom(delay, scale) {
    if (!this.on) return;
    const t = this.ctx.currentTime + delay + 0.25;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(700, t);
    f.frequency.exponentialRampToValueAtTime(60, t + 1.1);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.5 * Math.min(scale, 1.3), t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.4);
    s.connect(f).connect(g).connect(this.out);
    s.start(t, Math.random() * 0.4, 1.5);
  }
}
