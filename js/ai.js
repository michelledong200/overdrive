// Rival driver. It uses exactly the same car, inputs and grip as the player:
// it looks down the road, picks a lane, brakes for the corner, drifts when grip
// alone will not make it, and spends nitro according to its temperament.
import { clamp, damp, lerp, mod, rng, wrapAngle } from './util.js';

const STYLE = {
  aggressive: { margin: 1.03, ram: 1, block: .25, cut: .8, burst: .45, line: .6, perfect: .5 },
  balanced: { margin: 1.0, ram: .15, block: .35, cut: .55, burst: .65, line: 1, perfect: .65 },
  defensive: { margin: .975, ram: 0, block: 1, cut: .35, burst: .85, line: 1.1, perfect: .75 }
};
export class Driver {
  constructor(car, race, o) {
    this.car = car; this.race = race; this.st = STYLE[o.style] || STYLE.balanced; this.style = o.style; this.base = o.skill; this.skill = o.skill; this.R = rng(o.seed || 1);
    this.lane = car.d; this.think = this.R() * .1; this.noise = 0; this.goal = o.goal ?? 0; this.plan = new Map(); this.nitroAt = .5; this.hold = 0; this.brake = 0; this.A = {};
  }
  // Shortcut choice, made once per lap per shortcut.
  takes(b, lap) { const k = b.id + ':' + lap; if (!this.plan.has(k)) this.plan.set(k, this.R() < this.st.cut * (.45 + .6 * this.skill)); return this.plan.get(k); }
  update(dt) {
    const c = this.car, I = c.input, T = c.track, m = T.main; if (c.wreck) { this.lane = 0; this.brake = 0; return; }
    this.think -= dt; const grip = c.spec.grip * (.80 + .2 * this.skill) * this.st.margin, p = c.path, step = p.step;
    // Fork ahead?
    let cut = null; if (p === m) for (const b of T.branches) { const ahead = mod(b.u0 - c.u + m.n / 2, m.n) - m.n / 2; if (ahead < 40 && ahead > -26 && this.takes(b, Math.floor(c.prog / m.n))) cut = { b, ahead }; }
    // Speed limit from every bend within braking distance.
    let vmax = 999; const look = Math.min(66, Math.round((25 + c.v * c.v / 88) / step)), src = (cut && cut.ahead < 6) ? cut.b.path : p, off = src === p ? c.u : -cut.ahead;
    for (let j = 2; j < look; j += 2) {
      let u = off + j, q = src; if (!q.closed && u >= q.n - 2) { u = q.branch.u1 + u - q.n; q = m; } if (u < 0) continue;
      const k = Math.abs(q.get(q.lk, u)) + 1e-5, vc = Math.sqrt(grip * 1.42 / k); vmax = Math.min(vmax, Math.sqrt(vc * vc + 2 * 36 * j * step));
    }
    this.vmax = vmax;
    if (this.think <= 0) { this.think = .11 + .1 * (1 - this.skill) * this.R(); this.decide(cut); }
    // Steer toward a point ahead in the chosen lane.
    const Ld = 9 + c.v * .36, n = Ld / step; let A;
    if (cut) { const bu = n - cut.ahead; A = bu > 0 ? cut.b.path.at(bu, 0, this.A) : m.at(c.u + n, cut.b.side * (m.w[0] - cut.b.path.w[0]), this.A); }
    else { let q = p, u = c.u + n, d = this.lane; if (!q.closed && u > q.n - 2) { const b = q.branch; u = b.u1 + u - q.n + 1; d = (b.def.outSide ?? b.side) * (m.w[0] - q.w[0]); q = m; } A = q.at(u, d, this.A); }
    const err = wrapAngle(Math.atan2(A.x - c.x, A.z - c.z) - c.phi), req = -2 * c.v * Math.sin(err) / Ld, cap = Math.min(2.1, c.spec.grip / Math.max(c.v, 9)) * clamp(Math.max(c.v, 1) / 9);
    if (!c.drift) { I.steer = clamp(req / cap, -1, 1); I.drift = c.v > 30 && Math.abs(req) > cap * .93 && !c.air; }
    else { I.steer = clamp((req / (cap * 1.68) - c.drift * .5) / .62, -1, 1); I.drift = c.driftT < .4 || req * c.drift > cap * .3; }
    I.steer = clamp(I.steer + this.noise * (1 - this.skill) * .16, -1, 1);
    const over = c.v - vmax; this.brake = over > 1.5 ? clamp(over / 6, .25, 1) : 0; I.brake = this.brake; I.throttle = over > 0 ? 0 : 1;
    if (I.brake > .3) I.drift = c.drift && I.drift;
    this.nitro(dt, vmax);
  }
  decide(cut) {
    const c = this.car, p = c.path, w = p.w[0] - 1.9, S = this.st, near = this.race.nearby(c, 75); this.noise = this.R() * 2 - 1;
    const ahead = c.v * .55 / p.step, ideal = p.get(p.line, c.u + ahead); let best = 1e9, pick = this.lane, bend = Math.abs(p.get(p.lk, c.u + ahead));
    for (let i = -5; i <= 5; i++) {
      const L = i / 5 * w; let cost = Math.abs(L - ideal) * (.5 + bend * 90) * S.line + Math.abs(L - c.d) * .24;
      for (const o of near.cars) {
        const gap = o.gap, lat = Math.abs(L - o.car.d); if (o.car.wreck || o.car.ghost) { if (gap > 0 && gap < 60 && lat < 2.8) cost += 12; continue; }
        const closing = c.v - o.car.v;
        if (gap > 0 && gap < 9 + Math.max(0, closing) * 1.7 && lat < 2.7) cost += S.ram && c.tier && closing > 3 && gap < 30 ? -4 * S.ram : (9 + Math.max(0, closing) * .6) * (1 - gap / 90);
        else if (gap > 6 && gap < 26 && lat < 1.2 && closing < 3) cost -= 1.4;                                   // slipstream
        if (Math.abs(gap) < 4.6 && lat < 2.5) cost += 8;                                                         // do not drive into someone alongside
        if (gap < -4 && gap > -22 && closing < 0 && lat < 1.4) cost -= 2.6 * S.block;                            // cover the car behind
      }
      for (const o of near.obs) { const lat = Math.abs(L - o.d); if (lat < o.o.r + 1.5) cost += (o.o.soft ? 5 : 26) * (1 - o.gap / 120); }
      for (const o of near.cans) if (Math.abs(L - o.d) < 1.3) cost -= c.nitro < .85 ? 2.2 * this.skill + .4 : .2;
      for (const o of near.ramps) if (Math.abs(L - o.d) < o.r.w * .7) cost -= bend < .004 ? 1.6 : -4;
      if (cost < best) { best = cost; pick = L; }
    }
    this.lane = p.closed ? pick : clamp(pick, -w, w); this.near = near;
  }
  nitro(dt, vmax) {
    const c = this.car, S = this.st, I = c.input; this.hold -= dt; const clear = vmax > c.spec.top * 1.05 && !c.drift, tgt = this.near?.cars.find(o => o.gap > 4 && o.gap < 28 && Math.abs(o.car.d - c.d) < 2.2);
    if (!c.tier) {
      if (this.hold > 0 || c.air || c.v < 24) return; const last = c.prog > c.track.n * (this.race.laps - .25), need = last ? .2 : this.nitroAt;
      if ((clear && c.nitro >= need) || (S.ram && tgt && c.nitro > .3 && clear)) {
        I.nitro = true; this.hold = 1; this.nitroAt = clamp(S.burst + (this.R() - .5) * .5, .3, 1); this.second = this.R() < S.perfect * (.4 + .8 * this.skill) ? 'zone' : this.R() < .3 ? 'mash' : 'none'; if (c.nitro > .985 && this.R() < .35 + .6 * this.skill) this.second = 'double';
      }
    } else if (c.tier === 1) {
      if (this.second === 'double' && c.tapT > .15) I.nitro = true; else if (this.second === 'zone' && c.zone && c.nitro < (c.zone[0] + c.zone[1]) / 2) I.nitro = true; else if (this.second === 'mash' && c.tapT > .7) I.nitro = true;
    }
  }
}
