// Race rules: grid, laps, order, contact, pickups, obstacles and rival balancing.
import { clamp, lerp, mod, rng } from './util.js';
import { Car, collide } from './car.js';
import { Driver } from './ai.js';
import { CARS, DIFFICULTY, RIVALS, TRACKS, TRACK_PERF, stats } from './data.js';

export function rivalSpec(perf, r) {
  // One performance band per event. Rivals differ a little around it by car type.
  const c = CARS[r.car], lean = k => (c[k] / ((CARS[0][k] + CARS[5][k]) / 2) - 1) * .16, b = k => lerp(CARS[0][k], CARS[5][k] * 1.05, perf);
  return { top: b('top') * (1 + lean('top') * .35), acc: b('acc') * (1 + lean('acc')), grip: b('grip') * (1 + lean('grip')), nitro: b('nitro') };
}
export const eventPerf = (ti, di) => clamp(TRACK_PERF[ti] + DIFFICULTY[di].perf, -.2, 1);
export function eventRating(ti, di) { const p = eventPerf(ti, di), o = {}; for (const k of ['top', 'acc', 'grip', 'nitro']) o[k] = lerp(CARS[0][k], CARS[5][k] * 1.05, p); return stats({ ...o }).rating; }

export class Race {
  constructor(track, o) {
    this.track = track; this.o = o; this.laps = track.def.laps; this.time = 0; this.running = false; this.listeners = []; this.cars = []; this.drivers = []; this.finishers = 0;
    const R = this.R = rng(o.seed ?? 5), ti = TRACKS.indexOf(track.def), D = DIFFICULTY[o.difficulty ?? 0], perf = eventPerf(ti, o.difficulty ?? 0), slot = 5;
    const grid = RIVALS.map(r => ({ r })); grid.splice(slot, 0, null);
    grid.forEach((g, i) => {
      const me = !g, spec = me ? o.player.spec : rivalSpec(perf, g.r), c = new Car(spec, track, { id: i, isPlayer: me, name: me ? 'You' : g.r.name, model: me ? o.player.model : g.r.car, color: me ? o.player.color : null, race: this });
      const u = -(6 + i * 3.1); c.prog = u; c.place(mod(u, track.n), (i % 2 ? 1 : -1) * 3.4); c.prog = u; this.cars.push(c);
      if (me) { this.player = c; c.assist = o.assist ?? .5; c.easy = (o.difficulty ?? 0) === 0; }
      else this.drivers.push(new Driver(c, this, { style: g.r.style, skill: clamp(D.skill + g.r.skill, .1, 1), seed: 100 + i * 17 + (o.seed ?? 5), goal: [160, 90, 45, 10, -30, -80, -140][this.drivers.length] }));
    });
    this.auto = new Driver(this.player, this, { style: 'balanced', skill: o.autoSkill ?? .7, seed: 3 });
    this.obs = track.obstacles.map(q => ({ ...q, alive: true, off: 0 })); this.cans = track.pickups.map(q => ({ ...q, back: 0 })); this.rankAll();
  }
  on(f) { this.listeners.push(f); }
  emit(type, car, data) { for (const f of this.listeners) f(type, car, data); }
  gapU(a, b) { return mod(b - a + this.track.n / 2, this.track.n) - this.track.n / 2; }
  // What a driver can see: everything on the same road within range.
  nearby(c, range) {
    const p = c.path, st = p.step, along = u => p.closed ? this.gapU(c.u, u) * st : (u - c.u) * st, out = { cars: [], obs: [], cans: [], ramps: [] };
    for (const o of this.cars) if (o !== c && o.path === p) { const g = along(o.u); if (Math.abs(g) < range) out.cars.push({ car: o, gap: g }); }
    for (const o of this.obs) if (o.alive && o.path === p) { const g = along(o.u); if (g > 3 && g < range + 25) out.obs.push({ o, gap: g, d: o.slide ? this.gateAt(o, this.time + g / Math.max(c.v, 20)) : o.d }); }
    for (const o of this.cans) if (!o.back && o.path === p) { const g = along(o.u); if (g > 4 && g < range) out.cans.push({ d: o.d, gap: g }); }
    for (const r of this.track.ramps) if (r.path === p) { const g = along(r.u); if (g > 5 && g < range) out.ramps.push({ r, d: r.d, gap: g }); }
    return out;
  }
  gateAt(o, t) { return Math.sin(t * o.rate + o.phase) * o.amp; }
  balance() {
    // Rivals aim for loose positions around the player by driving slightly better or
    // worse (corner margin, mistakes, nitro timing) and never by changing the car. The effect is
    // capped, and it fades out over the last fifth of the race.
    const P = this.player, total = this.laps * this.track.n, f = clamp(P.prog / total), fade = 1 - clamp((f - .8) / .2);
    for (const d of this.drivers) { const gap = (d.car.prog - P.prog) * this.track.main.step, goal = d.goal * (1 - f * .8); d.skill = clamp(d.base + clamp((goal - gap) / 260, -1, 1) * .15 * fade, .05, 1); }
  }
  update(dt, input) {
    this.time += this.running ? dt : 0; const n = this.track.n;
    if (!this.running) { for (const c of this.cars) { c.nitro = Math.max(c.nitro, .35); } return; }
    this.balance();
    for (const d of this.drivers) d.update(dt);
    const P = this.player; if (P.finished || this.o.autopilot) this.auto.update(dt); else if (input) { const I = P.input; I.steer = input.steer; I.throttle = input.throttle; I.brake = input.brake; I.drift = input.drift; if (input.nitro) I.nitro = true; if (input.spin) I.spin = true; }
    for (const o of this.obs) {
      if (o.moving && o.alive) { o.u = mod(o.u + o.v * dt / this.track.main.step, n); }
      if (o.slide) o.d = this.gateAt(o, this.time);
      if (!o.alive) { o.off += dt; if (o.off > 9) { o.alive = true; o.off = 0; } }
    }
    for (const c of this.cars) { c.slip = 0; if (!c.wreck) for (const o of this.cars) if (o !== c && !o.wreck && o.path === c.path) { const g = c.path.closed ? this.gapU(c.u, o.u) * c.path.step : (o.u - c.u) * c.path.step; if (g > 5 && g < 28 && Math.abs(o.d - c.d) < 1.7 && c.v > 35) c.slip = 1 - (g - 5) / 23 * .6; } }
    for (const c of this.cars) c.step(dt);
    for (let i = 0; i < this.cars.length; i++) for (let j = i + 1; j < this.cars.length; j++) collide(this.cars[i], this.cars[j], dt);
    for (const c of this.cars) this.touch(c, dt);
    for (const c of this.cars) {
      const lap = Math.floor(c.prog / n); if (lap > c.stat.laps.length && !c.finished && lap <= this.laps) { const prev = c.lapAt || 0; c.lapAt = this.time; c.stat.laps.push(this.time - prev); if (lap >= this.laps) { c.finished = this.time; c.place_ = ++this.finishers; this.emit('finish', c, c.place_); } else this.emit('lap', c, lap); }
    }
    for (const o of this.cans) if (o.back > 0) o.back = Math.max(0, o.back - dt);
    this.rankAll();
  }
  touch(c, dt) {
    if (c.wreck) return; const st = c.path.step, along = o => o.path.closed ? this.gapU(c.u, o.u) * st : (o.u - c.u) * st;
    for (const o of this.cans) if (!o.back && o.path === c.path && Math.abs(along(o)) < 3 && Math.abs(o.d - c.d) < 1.9 && c.y - c.path.get(c.path.y, c.u) < 2.6) { o.back = 5; c.addNitro(o.big ? .3 : .115); c.stat.cans++; this.emit('can', c, o); }
    for (const o of this.obs) {
      if (!o.alive || o.path !== c.path) continue; const g = along(o), L = 2.1 + (o.hl || o.r), lat = Math.abs(o.d - c.d), high = c.y - (c.path.get(c.path.y, c.u) - c.d * c.path.get(c.path.bank, c.u)); if (Math.abs(g) > L + 6 || high > 1.9) continue;
      const rel = c.v - (o.v || 0);
      if (Math.abs(g) < L && lat < o.r + .92) {
        if (c.ghost > 0) continue;
        if (o.soft) { o.alive = false; c.v *= .985; this.emit('smash', c, o); continue; }
        if (c.tier || c.spinT > 0) { o.alive = false; c.v *= c.tier === 4 ? .99 : .9; this.emit('smash', c, o); if (c.isPlayer) c.addNitro(.05); continue; }
        if (g > 0 && rel > (c.easy ? 46 : 34) && lat < o.r * .8) { o.alive = o.kind === 'gate'; this.emit('smash', c, o); c.crash(.9); return; }
        const s = Math.sign(c.d - o.d) || 1, a = c.path.at(c.u, 0, c.a); c.push[0] += -a.tz * s * 9; c.push[1] += a.tx * s * 9; c.v = Math.max((o.v || 0) * .9, c.v * .72); if (o.kind !== 'gate') o.alive = false; this.emit('smash', c, o);
      } else if (c.isPlayer && o.moving && lat < o.r + 2.1 && Math.abs(g) < 1.5 && rel > 22 && !(o.near > this.time - 3)) { o.near = this.time; c.stat.near++; c.addNitro(.07); this.emit('near', c, o); }
    }
  }
  rankAll() { this.order = [...this.cars].sort((a, b) => (a.finished || 1e9) - (b.finished || 1e9) || b.prog - a.prog); this.order.forEach((c, i) => c.rank = i + 1); }
}
