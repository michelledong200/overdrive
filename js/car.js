// Arcade vehicle model. A car has a travel direction (phi) and a speed; the body
// can point away from it (slip). That keeps handling predictable while drifting.
import { PI, TAU, clamp, damp, lerp, mod, wrapAngle, smooth } from './util.js';

export const G = 27;                         // stronger than life, so jumps stay snappy
export const TIERS = [
  { name: 'idle' },
  { name: 'burn', top: .15, acc: 17, use: 1 / 6.0 },
  { name: 'boost', top: .20, acc: 22, use: 1 / 3.6 },
  { name: 'perfect', top: .22, acc: 26, use: 1 / 4.9 },
  { name: 'overdrive', top: .31, acc: 42, use: 1 / 3.0 }
];
const HALF_L = 2.25, HALF_W = 1.0;

export class Car {
  constructor(spec, track, o = {}) {
    Object.assign(this, { spec, track, isPlayer: false, name: '', id: 0 }, o);
    this.path = track.main; this.u = 0; this.d = 0; this.x = this.y = this.z = 0; this.phi = 0; this.v = 0; this.vy = 0;
    this.beta = 0; this.body = 0; this.push = [0, 0]; this.st = 0; this.air = false; this.airT = 0; this.nitro = .35; this.tier = 0;
    this.zone = null; this.tapT = 9; this.drift = 0; this.driftT = 0; this.roll = 0; this.pitch = 0; this.spin = 0; this.spinT = 0; this.rollFx = null;
    this.wreck = 0; this.ghost = 0; this.prog = 0; this.lastMain = 0; this.finished = 0; this.rank = 1; this.wrong = 0; this.squash = 0; this.slip = 0;
    this.stat = { top: 0, drift: 0, air: 0, ko: 0, wrecks: 0, perfect: 0, over: 0, near: 0, cans: 0, spins: 0, cuts: 0, laps: [] };
    this.q = {}; this.a = {}; this.input = { steer: 0, throttle: 1, brake: 0, drift: false, nitro: false, spin: false };
  }
  place(u, d, path = this.track.main) {
    path.at(u, d, this.a); this.path = path; this.u = path.closed ? mod(u, path.n) : u; this.d = d;
    this.x = this.a.x; this.z = this.a.z; this.y = this.track.ground(path, this.u, d); if (this.y < -1e3) this.y = this.a.y;
    this.phi = this.body = path.heading(u); this.vy = 0; this.air = false; this.push[0] = this.push[1] = 0; this.lastMain = this.track.mainU(path, this.u);
  }
  emit(type, data) { this.race?.emit(type, this, data); }
  grade() { return this.path.get(this.path.grade, this.u) * Math.cos(wrapAngle(this.phi - this.path.heading(this.u))); }

  // Nitro: tap = burn. Tap again as the bar crosses the marked zone = perfect.
  // Double-tap on a full bar = overdrive.
  tapNitro() {
    if (this.wreck || this.nitro <= .02 && !this.tier) return;
    if (!this.tier) {
      this.full = this.nitro >= .985; this.tier = 1; this.tapT = 0;
      const L = this.nitro; this.zone = L > .3 ? [L * .52, L * .52 + .13] : null; this.emit('nitro', 1);
    } else if (this.tier === 1) {
      if (this.full && this.tapT < .38) { this.tier = 4; this.zone = null; this.stat.over++; this.emit('nitro', 4); }
      else if (this.zone && this.nitro >= this.zone[0] && this.nitro <= this.zone[1]) { this.tier = 3; this.zone = null; this.stat.perfect++; this.emit('nitro', 3); }
      else { this.tier = 2; this.zone = null; this.emit('nitro', 2); }
    }
  }
  addNitro(x) { if (this.tier !== 4) this.nitro = clamp(this.nitro + x); }
  startSpin() { if (this.spinT > 0 || this.wreck || this.v < 25) return; this.spinT = .78; this.spinDir = this.st < 0 ? -1 : 1; this.stat.spins++; if (!this.air) this.v *= .955; this.emit('spin'); }

  crash(power = 1, by = null) {
    if (this.wreck || this.ghost > 0) return; this.wreck = 1.6; this.tier = 0; this.drift = 0; this.spinT = 0; this.rollFx = null; this.zone = null;
    this.wv = this.v * .55; this.vy = 6 + 4 * power; this.air = true; this.tumble = [(this.id % 2 ? 1 : -1) * (5 + 2 * power), 2.5]; this.stat.wrecks++; this.emit('wreck', by);
    if (by && by !== this) { by.stat.ko++; by.addNitro(.3); by.emit('ko', this); }
  }
  respawn() {
    const p = this.path; let u = this.u;
    if (!p.closed) { while (u < p.n - 3 && (p.gap[Math.round(u)] || p.gap[Math.min(p.n - 1, Math.round(u) + 2)])) u++; if (this.fell) u = Math.min(p.n - 3, u + 4); }
    this.fell = false; this.place(u, clamp(this.d, -p.w[0] * .5, p.w[0] * .5)); this.v = Math.max(26, this.spec.top * .45); this.wreck = 0; this.ghost = 2.2; this.beta = this.roll = this.pitch = 0; this.addNitro(.25); this.emit('respawn');
  }

  step(dt) {
    const I = this.input, T = this.track, S = this.spec; this.ghost = Math.max(0, this.ghost - dt); this.tapT += dt;
    if (this.wreck > 0) return this.stepWreck(dt);
    if (I.nitro) { I.nitro = false; this.tapNitro(); }
    if (I.spin) { I.spin = false; this.startSpin(); }

    // Steering eases in, and lets go faster than it builds.
    const want = clamp(I.steer, -1, 1); this.st = damp(this.st, want, Math.abs(want) < Math.abs(this.st) || want * this.st < 0 ? 13 : 8.5, dt);
    const v = this.v, ground = !this.air, grip = S.grip;
    // Drift
    if (!this.drift && I.drift && ground && v > 22 && Math.abs(this.st) > .18) { this.drift = Math.sign(this.st); this.driftT = 0; this.emit('drift'); }
    if (this.drift && (!I.drift || v < 17 || this.airT > .35)) { if (this.driftT > .7) { this.v += Math.min(3.5, this.driftT * 1.6); this.emit('driftEnd', this.driftT); } this.drift = 0; }
    const cap = Math.min(2.1, grip / Math.max(v, 9)) * clamp(v / 9);
    let turn;                                  // yaw rate, + = right
    if (this.drift) { this.driftT += dt; const e = smooth(0, .22, this.driftT); turn = lerp(cap * this.st, cap * 1.68 * (this.drift * .5 + this.st * .62), e); }
    else turn = cap * this.st;
    if (this.air) turn *= .4;
    // Road-following help for the player (0..1).
    const road = this.path.heading(this.u), off = wrapAngle(this.phi - road);
    if (this.assist && ground && Math.abs(off) < 1.2) {
      const follow = this.path.get(this.path.k, this.u + v * .1 / this.path.step) * v, lim = cap * .62;
      turn += clamp(follow, -lim, lim) * this.assist * (this.drift ? .25 : 1) + off * 1.5 * this.assist * (1 - Math.min(1, Math.abs(this.st) * 1.6)) * (this.drift ? 0 : 1);
    }
    this.phi = wrapAngle(this.phi - turn * dt); this.turn = turn;

    // Speed
    let top = S.top, acc = S.acc;
    if (this.tier) {
      const t = TIERS[this.tier]; top *= 1 + t.top * S.nitro; acc += t.acc * (this.air ? .5 : 1); this.nitro -= t.use * dt;
      if (this.nitro <= 0) { this.nitro = 0; this.tier = 0; this.zone = null; this.emit('nitroEnd'); }
      if (this.zone && this.nitro < this.zone[0]) this.zone = null;
    } else this.addNitro(.022 * dt);
    if (this.slip > 0) { top *= 1 + .035 * this.slip; acc += 4 * this.slip; this.addNitro(.06 * this.slip * dt); }
    let a = 0;
    if (I.throttle > 0) a = v < top ? acc * I.throttle * (1 - Math.pow(v / top, 2.4)) : -(v - top) * .75 - 2; else a = -5 - v * .05;
    if (I.brake > 0 && !this.drift && ground) a = -44 * I.brake;
    a -= Math.abs(turn) * v * (this.drift ? .055 : .045); if (this.drift) a -= 2.2; if (ground) a -= this.grade() * 9;
    this.v = Math.max(0, v + a * dt); this.accel = a;
    if (this.v > this.stat.top) this.stat.top = this.v;

    // Body slip angle and the drift reward
    const bt = this.drift ? -this.drift * (.36 + .26 * clamp(this.st * this.drift)) : -this.st * .07 * clamp(v / 30);
    this.beta = damp(this.beta, bt, this.drift ? 6.5 : 5, dt);
    if (this.drift && ground) { this.addNitro((.085 + .16 * Math.min(1, Math.abs(this.beta) / .6)) * dt * clamp(v / 45)); this.stat.drift += v * dt; }

    // Move
    const f = Math.exp(-4.5 * dt); this.push[0] *= f; this.push[1] *= f;
    this.x += (Math.sin(this.phi) * this.v + this.push[0]) * dt; this.z += (Math.cos(this.phi) * this.v + this.push[1]) * dt;
    this.locate(dt); this.vertical(dt); this.pose(dt); this.progress();

    // Pointing the wrong way for too long puts you back.
    if (Math.abs(off) > 1.9 && this.v > 3) { this.wrong += dt; if (this.wrong > 1.6) { this.wrong = 0; this.respawn(); } } else this.wrong = 0;
  }

  // Work out which road we are on, and keep the car inside the barriers.
  locate(dt) {
    const T = this.track, q = this.path.project(this.x, this.z, this.u, this.q), m = T.main; let lim = this.path.w[0] - HALF_W - .15;
    this.u = q.u; this.d = q.d;
    if (Math.abs(q.d) > lim || !this.path.closed) {
      if (this.path === m) for (const b of T.branches) {
        const near = Math.min(Math.abs(mod(q.u - b.u0 + m.n / 2, m.n) - m.n / 2), Math.abs(mod(q.u - b.u1 + m.n / 2, m.n) - m.n / 2)); if (near > 75) continue;
        const hint = Math.abs(mod(q.u - b.u0 + m.n / 2, m.n) - m.n / 2) === near ? near : b.path.n - 1 - near, r = b.path.project(this.x, this.z, hint, this.a);
        if (r.u > 1 && r.u < b.path.n - 3 && Math.abs(r.d) < b.path.w[0] - .4) { this.path = b.path; this.u = r.u; this.d = r.d; lim = b.path.w[0] - HALF_W - .15; if (r.u < b.path.n / 2) { this.stat.cuts++; this.emit('cut', b); } break; }
      } else {
        const b = this.path.branch, back = q.u < this.path.n / 2, r = m.project(this.x, this.z, T.mainU(this.path, q.u) + (back ? 6 : -6), this.a);
        if (q.u >= this.path.n - 3 || q.u <= 0 || (Math.abs(q.d) > lim && Math.abs(r.d) < m.w[0] - 1)) { this.path = m; this.u = r.u; this.d = r.d; lim = m.w[0] - HALF_W - .15; }
      }
    }
    if (Math.abs(this.d) > lim) {
      const s = Math.sign(this.d), open = (s < 0 ? this.path.openL : this.path.openR)[this.path.id(Math.round(this.u))];
      if (open && Math.abs(this.d) < this.path.w[0] + 2.5) return;
      const p = this.path, h = p.heading(this.u), rel = wrapAngle(this.phi - h), into = -Math.sin(rel) * s * this.v; // >0 = driving into the wall
      const c = p.at(this.u, s * lim, this.a); this.x = c.x; this.z = c.z; this.d = s * lim;
      const out = this.push[0] * -c.tz * s + this.push[1] * c.tx * s; if (out > 0) { this.push[0] += c.tz * s * out; this.push[1] -= c.tx * s * out; }
      if (into > 0) {
        if (into > 36 && this.tier < 3 && !this.easy) return this.crash(1);
        this.v *= 1 - clamp(into / 95, 0, .5); const fwd = Math.cos(rel) >= 0 ? 0 : PI;
        this.phi = wrapAngle(h + fwd + s * .015 * (fwd ? -1 : 1)); if (into > 4) this.emit('scrape', { side: s, power: into }); this.touch = .15;
      } else if (this.touch > 0) this.v -= 6 * dt;
    }
    this.touch = Math.max(0, (this.touch || 0) - dt);
  }

  vertical(dt) {
    const g = this.track.ground(this.path, this.u, this.d), ramp = this.track.hitRamp, was = this.lastG ?? g; this.lastG = g;
    this.vy -= G * dt; let y = this.y + this.vy * dt;
    if (y <= g || (!this.air && y - g < .22 && !this.wasRamp && g > -1e3)) {
      if (this.air) this.land(g); 
      this.vy = clamp((g - was) / dt, -40, 40); if (was < -1e3) this.vy = 0; this.y = g; this.air = false; this.airT = 0;
    } else {
      this.y = y;
      if (!this.air) { this.air = true; this.airT = 0; if (this.wasRamp) this.launch(this.wasRamp); }
      this.airT += dt; this.stat.air += dt; if (this.airT > .3) this.addNitro(.13 * dt);
      const base = this.path.get(this.path.y, this.u); if (this.y < base - 9) { this.fell = true; this.vy = -20; this.crash(.2); }
    }
    this.wasRamp = !this.air ? ramp : null;
  }
  launch(r) {
    this.vy = Math.min(this.vy, 17);
    if (r.roll) { let t = 0, y = this.y, vy = this.vy, u = this.u; while (t < 4) { t += .04; vy -= G * .04; y += vy * .04; u += this.v * .04 / this.path.step; if (y < this.path.get(this.path.y, u)) break; } this.rollFx = { t: 0, T: Math.max(.6, t * .94), n: Math.max(1, Math.round(t / .95)) * r.roll }; }
    this.emit('launch', r);
  }
  land(g) {
    const hit = Math.max(0, -this.vy); this.squash = clamp(hit / 22, 0, 1); if (this.airT > .45) { this.emit('land', { t: this.airT, hit, roll: !!this.rollFx }); if (this.rollFx) this.addNitro(.22); }
    this.rollFx = null;
  }
  pose(dt) {
    const t = this.beta; this.body = wrapAngle(this.phi + t);
    if (this.spinT > 0) { this.spinT -= dt; const k = 1 - clamp(this.spinT / .78); this.spin = this.spinDir * TAU * smooth(0, 1, k); if (this.spinT <= 0) this.spin = 0; }
    if (this.rollFx) { const r = this.rollFx; r.t += dt; this.roll = -TAU * r.n * smooth(0, 1, r.t / r.T); if (r.t >= r.T) { this.rollFx = null; this.roll = 0; } }
    else { const bank = this.air ? 0 : Math.atan(this.path.get(this.path.bank, this.u)); this.roll = damp(wrapAngle(this.roll), bank - (this.turn || 0) * this.v * .0011, 9, dt); }
    const slope = this.air ? clamp(this.vy / Math.max(this.v, 20), -.35, .35) * .75 : Math.atan(this.grade()) + (this.wasRamp ? .16 : 0);
    this.pitch = damp(this.pitch, -slope, this.air ? 3 : 11, dt); this.squash = damp(this.squash, 0, 7, dt);
  }
  progress() {
    const m = this.track.n, now = this.track.mainU(this.path, this.u); let dl = mod(now - this.lastMain + m / 2, m) - m / 2; if (Math.abs(dl) > 120) dl = 0; this.prog += dl; this.lastMain = mod(now, m);
  }
  stepWreck(dt) {
    this.wreck -= dt; this.wv *= Math.exp(-1.3 * dt); this.v = this.wv; this.vy -= G * dt; this.y += this.vy * dt;
    this.x += Math.sin(this.phi) * this.wv * dt; this.z += Math.cos(this.phi) * this.wv * dt;
    const q = this.path.project(this.x, this.z, this.u, this.q), lim = this.path.w[0] - 1; this.u = q.u; this.d = q.d;
    if (Math.abs(q.d) > lim && !this.fell) { const c = this.path.at(q.u, Math.sign(q.d) * lim, this.a); this.x = c.x; this.z = c.z; this.d = Math.sign(q.d) * lim; }
    const g = this.fell ? -1e4 : this.track.ground(this.path, this.u, this.d); this.roll += this.tumble[0] * dt; this.spin += this.tumble[1] * dt;
    if (this.y < g + .45 && g > -1e3) { this.y = g + .45; if (this.vy < -4) this.emit('scrape', { side: 0, power: 25 }); this.vy = Math.abs(this.vy) * .38; this.tumble[0] *= .62; this.tumble[1] *= .6; }
    this.air = true; this.progress(); if (this.wreck <= 0) { this.wreck = 0; this.spin = 0; this.roll = 0; this.lastG = undefined; this.respawn(); }
  }
}

// Car-to-car contact. Hitting someone hard while on nitro takes them out.
export function collide(a, b, dt) {
  if (a.wreck || b.wreck || a.ghost > 0 && !a.isPlayer && !b.isPlayer) return; const dx = b.x - a.x, dz = b.z - a.z; if (Math.abs(a.y - b.y) > 1.7 || dx * dx + dz * dz > 30) return;
  const s = Math.sin(a.phi), c = Math.cos(a.phi), al = dx * s + dz * c, la = -dx * c + dz * s, ox = HALF_L * 2 - Math.abs(al), oy = HALF_W * 2 + .08 - Math.abs(la); if (ox <= 0 || oy <= 0) return;
  const ko = (p, q, rel) => !q.ghost && !q.finished && (p.tier === 4 || p.spinT > .08 || (p.tier > 0 && rel > (p.isPlayer ? 5 : 11)));
  if (a.ghost > 0 || b.ghost > 0) return;
  const rv = a.v * Math.cos(wrapAngle(a.phi - b.phi)) - b.v;
  if (ox < oy * 1.3) {                          // nose to tail
    const dir = Math.sign(al), closing = rv * dir, m = ox / 2; a.x -= s * m * dir; a.z -= c * m * dir; b.x += s * m * dir; b.z += c * m * dir;
    if (closing > 0) {
      const front = dir > 0 ? b : a, rear = dir > 0 ? a : b;
      if (ko(rear, front, closing)) { front.crash(1, rear); rear.v *= .97; return; }
      const avg = (a.v + b.v) / 2; front.v = Math.min(front.v + closing * .55, front.spec.top * 1.25); rear.v = Math.max(avg - closing * .12, rear.v - closing * .7); a.emit('bump', { other: b, power: closing });
    }
  } else {                                      // side by side
    const dir = Math.sign(la) || 1, rx = -c, rz = s, m = oy / 2; a.x -= rx * m * dir; a.z -= rz * m * dir; b.x += rx * m * dir; b.z += rz * m * dir;
    const lat = p => (Math.sin(p.phi) * p.v + p.push[0]) * rx + (Math.cos(p.phi) * p.v + p.push[1]) * rz, close = (lat(a) - lat(b)) * dir;
    if (close > 0) {
      if (ko(a, b, close * 1.5)) { b.crash(.8, a); return; } if (ko(b, a, close * 1.5)) { a.crash(.8, b); return; }
      const j = close * .5 + 1.6; a.push[0] -= rx * j * dir; a.push[1] -= rz * j * dir; b.push[0] += rx * j * dir; b.push[1] += rz * j * dir;
      if (close > 2) a.emit('bump', { other: b, power: close, side: true });
    }
  }
}
