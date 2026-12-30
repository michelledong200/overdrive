// Track geometry: a closed main road plus open shortcut branches, all sampled
// at an even spacing. No rendering here, so the simulation can run on its own.
import { clamp, lerp, mod, rng, smooth } from './util.js';

const STEP = 3;

// Polygon with a corner radius at each vertex -> dense polyline of straights and arcs.
function fillet(poly) {
  const out = [], n = poly.length;
  for (let i = 0; i < n; i++) {
    const [ax, , az] = poly[(i + n - 1) % n], [bx, by, bz, r] = poly[i], [cx, , cz] = poly[(i + 1) % n];
    let ux = ax - bx, uz = az - bz, vx = cx - bx, vz = cz - bz;
    const lu = Math.hypot(ux, uz), lv = Math.hypot(vx, vz); ux /= lu; uz /= lu; vx /= lv; vz /= lv;
    const half = Math.acos(clamp(ux * vx + uz * vz, -1, 1)) / 2;
    const t = Math.min(r / Math.tan(half), lu * .48, lv * .48), R = t * Math.tan(half);
    const mx = ux + vx, mz = uz + vz, ml = Math.hypot(mx, mz) || 1, k = R / Math.sin(half);
    const ox = bx + mx / ml * k, oz = bz + mz / ml * k;
    let a0 = Math.atan2(bz + uz * t - oz, bx + ux * t - ox), a1 = Math.atan2(bz + vz * t - oz, bx + vx * t - ox);
    let da = a1 - a0; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
    const m = Math.max(3, Math.ceil(Math.abs(da) * R / 4));
    for (let j = 0; j <= m; j++) out.push([ox + Math.cos(a0 + da * j / m) * R, by, oz + Math.sin(a0 + da * j / m) * R]);
  }
  return out;
}
function resample(pts, closed, step) {
  const P = closed ? [...pts, pts[0]] : pts, L = [0];
  for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][2] - P[i - 1][2]));
  const total = L[L.length - 1], n = Math.max(8, Math.round(total / step)), out = [];
  let k = 0;
  for (let i = 0; i < (closed ? n : n + 1); i++) {
    const s = Math.min(total, i * total / n); while (k < P.length - 2 && L[k + 1] < s) k++;
    const t = clamp((s - L[k]) / (L[k + 1] - L[k] || 1));
    out.push([0, 1, 2].map(c => lerp(P[k][c], P[k + 1][c], t)));
  }
  return out;
}
function blur(p, comp, passes, closed) {
  const n = p.length;
  for (let q = 0; q < passes; q++) {
    const o = p.map(a => a[comp]);
    for (let i = 0; i < n; i++) {
      if (!closed && (i < 1 || i > n - 2)) continue;
      p[i][comp] = (o[mod(i - 1, n)] + o[i] * 2 + o[(i + 1) % n]) / 4;
    }
  }
}

export class Path {
  constructor(pts, closed, width) {
    this.closed = closed; const n = this.n = pts.length;
    for (const k of ['x', 'y', 'z', 'tx', 'tz', 'w', 'bank', 'k', 'grade']) this[k] = new Float32Array(n);
    this.openL = new Uint8Array(n); this.openR = new Uint8Array(n); this.gap = new Uint8Array(n);
    let len = 0;
    for (let i = 0; i < n; i++) { [this.x[i], this.y[i], this.z[i]] = pts[i]; this.w[i] = width; }
    for (let i = 1; i < n; i++) len += Math.hypot(this.x[i] - this.x[i - 1], this.z[i] - this.z[i - 1]);
    if (closed) len += Math.hypot(this.x[0] - this.x[n - 1], this.z[0] - this.z[n - 1]);
    this.len = len; this.step = len / (closed ? n : n - 1);
    this.derive();
  }
  id(i) { return this.closed ? mod(i, this.n) : clamp(i, 0, this.n - 1); }
  derive() {
    const { n } = this;
    for (let i = 0; i < n; i++) {
      const a = this.id(i - 1), b = this.id(i + 1), dx = this.x[b] - this.x[a], dz = this.z[b] - this.z[a], l = Math.hypot(dx, dz) || 1;
      this.tx[i] = dx / l; this.tz[i] = dz / l; this.grade[i] = (this.y[b] - this.y[a]) / l;
    }
    const k = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = this.id(i - 2), b = this.id(i + 2);
      const c = this.tx[a] * this.tz[b] - this.tz[a] * this.tx[b]; // >0 turns toward +right (see right())
      k[i] = Math.asin(clamp(c, -1, 1)) / (4 * this.step);
    }
    for (let q = 0; q < 3; q++) for (let i = 0; i < n; i++) k[i] = (k[this.id(i - 1)] + 2 * k[i] + k[this.id(i + 1)]) / 4;
    for (let i = 0; i < n; i++) { this.k[i] = k[i]; let s = 0; for (let j = -8; j <= 8; j++) s += k[this.id(i + j)]; this.bank[i] = clamp(s / 17 * 9, -.13, .13); }
  }
  get(arr, u) {
    if (this.closed) u = mod(u, this.n); else u = clamp(u, 0, this.n - 1.0001);
    const i = Math.floor(u) % this.n; return lerp(arr[i], arr[this.id(i + 1)], u - Math.floor(u));
  }
  // World position at (u along, d to the right).
  at(u, d, o = {}) {
    const tx = this.get(this.tx, u), tz = this.get(this.tz, u);
    o.x = this.get(this.x, u) - tz * d; o.z = this.get(this.z, u) + tx * d; o.tx = tx; o.tz = tz;
    o.y = this.get(this.y, u) - d * this.get(this.bank, u); return o;
  }
  heading(u) { return Math.atan2(this.get(this.tx, u), this.get(this.tz, u)); }
  nearest(x, z) { let b = 0, m = 1e18; for (let i = 0; i < this.n; i++) { const q = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2; if (q < m) { m = q; b = i; } } return b; }
  project(x, z, hint, o = {}) {
    let i = this.id(Math.round(hint)), m = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2;
    for (let c = 0; c < 60; c++) {
      const a = this.id(i - 1), b = this.id(i + 1), da = (this.x[a] - x) ** 2 + (this.z[a] - z) ** 2, db = (this.x[b] - x) ** 2 + (this.z[b] - z) ** 2;
      if (db < m && b !== i) { i = b; m = db; } else if (da < m && a !== i) { i = a; m = da; } else break;
    }
    const al = (x - this.x[i]) * this.tx[i] + (z - this.z[i]) * this.tz[i];
    const u = i + clamp(al / this.step, -4, 4), cx = this.get(this.x, u), cz = this.get(this.z, u);
    o.u = this.closed ? mod(u, this.n) : u;
    o.d = -(x - cx) * this.get(this.tz, u) + (z - cz) * this.get(this.tx, u); return o;
  }
}

export class Track {
  constructor(def) {
    this.def = def;
    let p = resample(fillet(def.poly), true, STEP);
    // Put the start line part-way along the first edge.
    const [ax, , az] = def.poly[0], [bx, , bz] = def.poly[1], f = def.start ?? .3, sx = lerp(ax, bx, f), sz = lerp(az, bz, f);
    let bi = 0, bm = 1e18; p.forEach((q, i) => { const m = (q[0] - sx) ** 2 + (q[2] - sz) ** 2; if (m < bm) { bm = m; bi = i; } });
    p = [...p.slice(bi), ...p.slice(0, bi)];
    blur(p, 0, 26, true); blur(p, 2, 26, true); blur(p, 1, 900, true);
    p = resample(p, true, STEP);
    this.main = new Path(p, true, def.width);
    this.main.track = this; this.n = this.main.n; this.len = this.main.len;
    this.branches = (def.cuts || []).map((c, i) => this.makeBranch(c, i));
    this.paths = [this.main, ...this.branches.map(b => b.path)];
    this.openings();
    this.items(); this.paths.forEach(q => this.racingLine(q));
  }
  makeBranch(c, id) {
    const m = this.main, u0 = Math.round(c.from * m.n), u1 = Math.round(c.to * m.n), w = c.width ?? 5.5, A = {}, pts = [];
    const add = (u, d) => { m.at(u, d, A); pts.push([A.x, A.y, A.z]); };
    const s0 = (m.w[0] - w) * c.side, s1 = (m.w[0] - w) * (c.outSide ?? c.side);
    // Bezier-like chord between the two road tangents, with optional via points.
    const a = m.at(u0, s0, {}), b = m.at(u1, s1, {}), D = Math.hypot(b.x - a.x, b.z - a.z), h = D * (c.pull ?? .38);
    if (c.via) {
      const raw = [[a.x, a.y, a.z], [a.x + a.tx * 30, a.y, a.z + a.tz * 30], ...c.via.map(v => [v[0], v[1], v[2]]), [b.x - b.tx * 30, b.y, b.z - b.tz * 30], [b.x, b.y, b.z]];
      pts.push(...raw);
    } else for (let i = 0; i <= 40; i++) {
      const t = i / 40, q = 1 - t, k = [q * q * q, 3 * q * q * t, 3 * q * t * t, t * t * t];
      const X = [a.x, a.x + a.tx * h, b.x - b.tx * h, b.x], Z = [a.z, a.z + a.tz * h, b.z - b.tz * h, b.z];
      pts.push([X[0] * k[0] + X[1] * k[1] + X[2] * k[2] + X[3] * k[3], lerp(a.y, b.y, smooth(0, 1, t)) + (c.lift || 0) * Math.sin(Math.PI * t) ** 2, Z[0] * k[0] + Z[1] * k[1] + Z[2] * k[2] + Z[3] * k[3]]);
    }
    let r = resample(pts, false, STEP); blur(r, 0, 10, false); blur(r, 2, 10, false); blur(r, 1, 30, false);
    const path = new Path(resample(r, false, STEP), false, w);
    path.branch = { path, u0, u1, id, side: c.side, def: c };
    // Where the branch still lies on the main road, take its height from the main road.
    const n = path.n, q = {};
    for (const [i0, dir, hint] of [[0, 1, u0], [n - 1, -1, u1]]) {
      let H = hint, off = 0, last = null;
      for (let i = i0, c2 = 0; c2 < n / 2; i += dir, c2++) {
        m.project(path.x[i], path.z[i], H, q); H = q.u;
        const on = Math.abs(q.d) < m.w[0] + w;
        if (on) { const my = m.at(q.u, q.d, {}).y; last = my - path.y[i]; path.y[i] = my; path.bank[i] = m.get(m.bank, q.u); }
        else { off++; const f = 1 - off / 16; if (f <= 0 || last === null) break; path.y[i] += last * smooth(0, 1, f); path.bank[i] = lerp(path.bank[i], path.bank[i - dir], f); }
      }
    }
    for (let i = 0; i < n; i++) path.grade[i] = (path.y[path.id(i + 1)] - path.y[path.id(i - 1)]) / (path.step * (i && i < n - 1 ? 2 : 1));
    if (c.gap) for (let i = Math.round(c.gap[0] * n); i <= c.gap[1] * n; i++) path.gap[i] = 1;
    path.saving = (u1 - u0) * m.step - path.len;
    return path.branch;
  }
  inside(path, x, z, margin) { const i = path.nearest(x, z), q = path.project(x, z, i, {}); return Math.abs(q.d) < path.w[0] - margin && (path.closed || (q.u > .5 && q.u < path.n - 1.5)); }
  openings() {
    for (const p of this.paths) for (let i = 0; i < p.n; i++) for (const s of [-1, 1]) {
      const a = p.at(i, s * p.w[i]); let o = 0;
      for (const q of this.paths) if (q !== p && (p === this.main || q === this.main) && this.inside(q, a.x, a.z, .2)) o = 1;
      (s < 0 ? p.openL : p.openR)[i] = o;
    }
  }
  // Straight-ish test used when placing things.
  curvyAt(p, u, span) { let m = 0; for (let j = 0; j <= span; j++) m = Math.max(m, Math.abs(p.get(p.k, u + j))); return m; }
  items() {
    const d = this.def, m = this.main, R = rng(d.seed || 7), W = d.width;
    this.ramps = []; this.pickups = []; this.obstacles = [];
    const ramp = (path, u, o) => this.ramps.push({ path, u, d: 0, w: 3, len: 14, h: 2.3, roll: 0, ...o });
    for (const r of d.ramps || []) ramp(m, r.at * m.n, r);
    this.branches.forEach(b => {
      const n = b.path.n, g = b.def.gap;
      if (g) ramp(b.path, g[0] * n - 5, { w: b.path.w[0], len: 15, h: 3, gap: true });
      else if (b.def.ramp) ramp(b.path, b.def.ramp * n, { w: 2.8, len: 13, h: 2.2, roll: b.def.roll || 0 });
      for (let i = 0; i < 4; i++) this.pickups.push({ path: b.path, u: n * .34 + i * 3.2, d: 0, big: i === 3 });
    });
    const busy = (u, span) => this.ramps.some(r => r.path === m && Math.abs(mod(u - r.u + m.n / 2, m.n) - m.n / 2) < span) || this.branches.some(b => [b.u0, b.u1].some(q => Math.abs(mod(u - q + m.n / 2, m.n) - m.n / 2) < 22));
    // Nitro canisters: rows of three, on alternating sides.
    let side = 1;
    for (let u = 70; u < m.n - 30; u += 74 + R() * 26) { side = -side; const D = side * (2 + R() * (W - 4.5)); for (let i = 0; i < 3; i++) this.pickups.push({ path: m, u: u + i * 4, d: D, big: false }); }
    // Obstacles.
    for (const o of d.obstacles || []) {
      let u = o.first ?? 90; const every = o.every;
      while (u < m.n - 40) {
        const uu = u + (R() - .5) * every * .5;
        if (!busy(uu, 26) && uu > 60 && this.curvyAt(m, uu - 14, 20) < .012) {
          if (o.kind === 'cones') { const s = R() < .5 ? -1 : 1; for (let i = 0; i < 6; i++) this.obstacles.push({ kind: 'cones', path: m, u: uu + i * 1.6, d: s * (W - 1 - i * .75), r: .5, soft: true }); }
          else if (o.kind === 'traffic') this.obstacles.push({ kind: 'traffic', path: m, u: uu, u0: uu, d: (R() < .5 ? -1 : 1) * W * (R() < .5 ? .25 : .68), r: 1.15, hl: 2.4, v: o.v ?? 20, type: Math.floor(R() * 3), moving: true });
          else if (o.kind === 'gate') this.obstacles.push({ kind: 'gate', path: m, u: uu, d: 0, r: 1.5, amp: W * .62, rate: .5 + R() * .35, phase: R() * 6.28, slide: true });
          else this.obstacles.push({ kind: o.kind, path: m, u: uu, d: (R() - .5) * 2 * (W - 2.5), r: o.r ?? 1.3 });
        }
        u += every;
      }
    }
  }
  // Racing line: relax lateral offsets toward the smoothest route inside the road.
  racingLine(p) {
    const n = p.n, o = new Float32Array(n), X = new Float32Array(n), Z = new Float32Array(n), lim = p.w[0] - 2.2;
    const put = i => { X[i] = p.x[i] - p.tz[i] * o[i]; Z[i] = p.z[i] + p.tx[i] * o[i]; };
    for (let i = 0; i < n; i++) put(i);
    for (let S = 16; S >= 1; S >>= 1) for (let q = 0; q < 90; q++) for (let i = 0; i < n; i++) {
      if (!p.closed && (i < 3 || i > n - 4)) continue;
      const a = p.id(i - S), b = p.id(i + S), mx = (X[a] + X[b]) / 2, mz = (Z[a] + Z[b]) / 2;
      const want = -(mx - p.x[i]) * p.tz[i] + (mz - p.z[i]) * p.tx[i];
      o[i] = clamp(lerp(o[i], want, .5), -lim, lim); put(i);
    }
    p.line = o; p.lk = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = p.id(i - 4), b = p.id(i + 4), ux = X[i] - X[a], uz = Z[i] - Z[a], vx = X[b] - X[i], vz = Z[b] - Z[i], lu = Math.hypot(ux, uz) || 1, lv = Math.hypot(vx, vz) || 1;
      p.lk[i] = Math.asin(clamp((ux * vz - uz * vx) / (lu * lv), -1, 1)) / ((lu + lv) / 2);
    }
  }
  rampHeight(path, u, d) {
    let h = 0;
    for (const r of this.ramps) {
      if (r.path !== path || Math.abs(d - r.d) > r.w) continue;
      let du = u - r.u; if (path.closed) du = mod(du + path.n / 2, path.n) - path.n / 2;
      const t = du * path.step / r.len; if (t >= 0 && t <= 1) { h = Math.max(h, r.h * t * (.55 + .45 * t)); this.hitRamp = r; }
    }
    return h;
  }
  ground(path, u, d) {
    this.hitRamp = null;
    if (!path.closed && path.gap[clamp(Math.round(u), 0, path.n - 1)]) return -1e4;
    return path.get(path.y, u) - d * path.get(path.bank, u) + this.rampHeight(path, u, d);
  }
  mainU(path, u) { if (path === this.main) return u; const b = path.branch; return b.u0 + clamp(u / (path.n - 1)) * (b.u1 - b.u0); }
}
