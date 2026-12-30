// All sound is synthesised: engine, wind, tyres, nitro, hits and a small sequenced score.
import { clamp } from './util.js';
export class Sound {
  constructor() { this.sfx = .8; this.mus = .5; }
  start() {
    if (this.ctx) { this.ctx.resume?.(); return; } const A = window.AudioContext || window.webkitAudioContext; if (!A) return; const c = this.ctx = new A(); const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.connect(c.destination);
    this.out = c.createGain(); this.out.connect(comp); this.mout = c.createGain(); this.mout.connect(comp); this.levels();
    const nb = this.nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const noise = (type, f, q) => { const s = c.createBufferSource(); s.buffer = nb; s.loop = true; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(b).connect(g).connect(this.out); s.start(); return { b, g }; };
    this.wind = noise('bandpass', 500, .5); this.tyre = noise('bandpass', 1700, 5); this.jet = noise('lowpass', 900, 1); this.scr = noise('bandpass', 3200, 1.2);
    const e = this.eng = { g: c.createGain(), f: c.createBiquadFilter(), o: [] }; e.g.gain.value = 0; e.f.type = 'lowpass'; e.f.Q.value = 2.5; const sh = c.createWaveShaper(), cv = new Float32Array(257); for (let i = 0; i < 257; i++) cv[i] = Math.tanh((i / 128 - 1) * 2.6); sh.curve = cv; [['sawtooth', 1, .34], ['square', .5, .28], ['sawtooth', 1.505, .16], ['triangle', 2.01, .2]].forEach(([t, r, v]) => { const o = c.createOscillator(), g = c.createGain(); o.type = t; g.gain.value = v; o.connect(g).connect(sh); o.start(); e.o.push([o, r]); }); sh.connect(e.f).connect(e.g).connect(this.out);
    this.next = c.currentTime + .1; this.stepN = 0; this.timer = setInterval(() => this.seq(), 60);
  }
  levels() { if (!this.ctx) return; this.out.gain.value = this.sfx; this.mout.gain.value = this.mus * .55; }
  set(p, v, t = .05) { p.setTargetAtTime(v, this.ctx.currentTime, t); }
  drive(s) { // s: {on, v, top, throttle, drift, tier, scrape}
    if (!this.ctx) return; const e = this.eng; if (!s.on) { this.set(e.g.gain, 0, .15); for (const k of ['wind', 'tyre', 'jet', 'scr']) this.set(this[k].g.gain, 0, .1); return; }
    const r = clamp(s.v / s.top, 0, 1.4), gears = [0, .17, .32, .48, .66, .85, 9]; let g = 0; while (r > gears[g + 1]) g++; const lo = gears[g], hi = Math.min(gears[g + 1], 1.35), q = clamp((r - lo) / (hi - lo)); this.gear = g + 1; const rpm = (g ? .52 : .2) + q * (g ? .48 : .8), f = 42 + rpm * 118 + g * 5;
    for (const [o, k] of e.o) this.set(o.frequency, f * k * (s.tier ? 1.05 : 1), .035); this.set(e.f.frequency, 380 + rpm * 1500 + (s.throttle ? 900 : 0), .05); this.set(e.g.gain, s.air ? .11 : s.throttle ? .15 : .08, .06);
    this.set(this.wind.g.gain, clamp(r) ** 2 * .16); this.set(this.wind.b.frequency, 300 + r * 900); this.set(this.tyre.g.gain, s.drift ? .11 : 0, .06); this.set(this.tyre.b.frequency, 1400 + r * 700 + Math.random() * 120); this.set(this.jet.g.gain, s.tier ? [0, .3, .36, .4, .55][s.tier] : 0, .08); this.set(this.jet.b.frequency, s.tier === 4 ? 2600 : 900 + s.tier * 320); this.set(this.scr.g.gain, s.scrape ? .16 : 0, .04);
  }
  tone(f0, f1, dur, type = 'sine', v = .3, when = 0, out = this.out) { if (!this.ctx) return; const c = this.ctx, t = c.currentTime + when, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(g).connect(out); o.start(t); o.stop(t + dur); }
  burst(f, dur, v = .4, type = 'lowpass', at = 0, out = this.out, q = .7) { if (!this.ctx) return; const c = this.ctx, t = at || c.currentTime, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.nb; b.type = type; b.frequency.setValueAtTime(f, t); b.Q.value = q; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); s.connect(b).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + dur); }
  play(n) {
    if (!this.ctx) return; const T = (...a) => this.tone(...a), B = (...a) => this.burst(...a);
    ({ click: () => T(900, 1300, .07, 'triangle', .16), back: () => T(700, 420, .09, 'triangle', .14), deny: () => T(170, 120, .18, 'square', .1), buy: () => [523, 659, 784, 1047].forEach((f, i) => T(f, f, .3, 'triangle', .16, i * .07)),
      count: () => T(440, 440, .22, 'square', .14), go: () => { T(880, 880, .6, 'square', .16); T(1320, 1320, .6, 'triangle', .14); }, can: () => { T(880, 1760, .14, 'triangle', .17); }, near: () => T(600, 1500, .18, 'sine', .15),
      burn: () => { B(1200, .5, .4); T(90, 260, .4, 'sawtooth', .12); }, perfect: () => { B(2400, .7, .45); [784, 1175].forEach((f, i) => T(f, f, .35, 'triangle', .15, i * .06)); }, overdrive: () => { T(60, 30, 1.1, 'sine', .75); B(5000, 1.1, .6); T(200, 1600, .5, 'sawtooth', .14); },
      hit: () => { B(700, .3, .5); T(120, 50, .22, 'sine', .4); }, smash: () => { B(2600, .35, .4, 'highpass'); B(900, .3, .4); }, crash: () => { B(1600, 1.1, .9); B(4200, .6, .3, 'highpass'); T(90, 28, .8, 'sine', .7); }, ko: () => { B(1300, .7, .6); T(300, 900, .3, 'square', .1); T(1200, 1200, .4, 'triangle', .12, .1); }, land: () => { T(110, 45, .25, 'sine', .55); B(500, .2, .35); }, jump: () => T(220, 520, .3, 'sine', .13), spin: () => B(1500, .6, .25, 'bandpass'), lap: () => [660, 880].forEach((f, i) => T(f, f, .25, 'triangle', .17, i * .11)),
      win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => T(f, f, .6, 'sawtooth', .08, i * .11)), lose: () => [440, 392, 330].forEach((f, i) => T(f, f, .5, 'triangle', .13, i * .18)) })[n]?.();
  }
  // Score: drums, bass and an arpeggio over a four-chord loop. It gets busier in a race.
  seq() {
    const c = this.ctx; if (!c || c.state !== 'running') return; if (this.next < c.currentTime - .3) this.next = c.currentTime + .05; const race = this.mode === 'race', bpm = race ? 148 : 104, s16 = 60 / bpm / 4;
    while (this.next < c.currentTime + .2) {
      const n = this.stepN++, b = n % 16, bar = Math.floor(n / 16), when = this.next - c.currentTime, root = [45, 41, 48, 43][bar % 4], hz = m => 440 * 2 ** ((m - 69) / 12), o = this.mout, full = bar % 16 > 3;
      if (this.mus > 0) {
        if (race ? b % 4 === 0 : b === 0 || b === 8) this.tone(150, 42, .2, 'sine', .75, when, o); if (b === 4 || b === 12) { this.burst(1900, .16, .32, 'bandpass', this.next, o); if (race) this.tone(210, 120, .1, 'triangle', .22, when, o); } if (race ? b % 2 === 0 || full && b % 4 === 3 : b % 4 === 2) this.burst(8000, .05, .11, 'highpass', this.next, o);
        if (race ? [0, 3, 6, 8, 11, 14].includes(b) : [0, 6, 10].includes(b)) { const g = hz(root - 12 + (b === 14 ? 7 : 0)); this.tone(g, g, s16 * 2.2, 'sawtooth', .17, when, o); this.tone(g / 2, g / 2, s16 * 2.2, 'sine', .3, when, o); }
        const ch = bar % 4 === 0 ? [0, 3, 7, 10] : [0, 4, 7, 11]; if (race ? full : b % 2 === 0) { const m = root + 12 + ch[(n * 3 + (b >> 2)) % 4] + (b % 8 > 5 ? 12 : 0); this.tone(hz(m), hz(m), s16 * 1.7, 'triangle', race ? .085 : .1, when, o); } if (b === 0) for (const k of ch.slice(0, 3)) this.tone(hz(root + 12 + k), hz(root + 12 + k), s16 * 15, 'sawtooth', .022, when, o);
      } this.next += s16;
    }
  }
}
