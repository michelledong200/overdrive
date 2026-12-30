// Procedural car models. A body is lofted from side and plan profiles, then lamps,
// vents, glass and trim are cut as patches that follow the same surface.
import * as THREE from 'three';
import { part, box, cyl, merge, crease, quads } from './geo.js';
import { clamp, lerp } from './util.js';
import { CARS } from './data.js';

// Smooth interpolation through [z, value] pairs.
function curve(k) {
  return z => { let i = 0; while (i < k.length - 2 && z > k[i + 1][0]) i++; const p0 = k[Math.max(0, i - 1)], p1 = k[i], p2 = k[i + 1], p3 = k[Math.min(k.length - 1, i + 2)], h = p2[0] - p1[0], t = clamp((z - p1[0]) / h);
    const m1 = i ? (p2[1] - p0[1]) / (p2[0] - p0[0]) * h : p2[1] - p1[1], m2 = i < k.length - 2 ? (p3[1] - p1[1]) / (p3[0] - p1[0]) * h : p2[1] - p1[1], t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * p1[1] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[1] + (t3 - t2) * m2; };
}
const DARK = '#0b0c0e', MID = '#1b1e21', STEEL = '#aeb4b8';
const HI = { z: 132, p: 40, c: 48, w: 56 }, LO = { z: 44, p: 16, c: 18, w: 22 };

// Catmull-Rom through section control points, evaluated at a fractional index.
function spline(q, p) {
  const n = q.length - 1, i = Math.min(n - 1, Math.max(0, Math.floor(p))), t = p - i, a = q[Math.max(0, i - 1)], b = q[i], c = q[i + 1], d = q[Math.min(n, i + 2)], k = .42, t2 = t * t, t3 = t2 * t, r = [];
  for (let j = 0; j < 2; j++) { const m1 = i ? (c[j] - a[j]) * k : (c[j] - b[j]) * k * 2, m2 = i < n - 1 ? (d[j] - b[j]) * k : (c[j] - b[j]) * k * 2; r.push((2 * t3 - 3 * t2 + 1) * b[j] + (t3 - 2 * t2 + t) * m1 + (3 * t2 - 2 * t3) * c[j] + (t3 - t2) * m2); } return r;
}
const bell = (x, w) => Math.exp(-(x * x) / (w * w));
function shell(s, Q) {
  const L = s.len / 2, W = s.W, b = s.base, R = s.wheel, ft = R * 2 + .1;
  const yc = curve([[-L, s.deck - .07], [-b, s.deck], [s.cab[0] + .3, s.deck], [s.cab[1], s.hood], [b, lerp(s.hood, s.nose, .32)], [L - .2, s.nose + .02], [L, s.nose - .02]]);
  const ys = curve([[-L, s.deck - .1], [-b, Math.max(ft + .07, s.deck - .02)], [0, lerp(s.deck, s.hood, .5) - .13], [b - .05, ft + .03], [L - .34, s.nose + .04], [L, s.nose - .05]]);
  const yb = curve([[-L, .34], [-L + .35, .2], [-b + .5, .13], [b - .5, .13], [L - .3, .12], [L, .14]]);
  const hw = curve([[-L, W * .9], [-b, W * .99], [-.05, W * .9], [b, W * .975], [L - .38, W * .9], [L, W * .74]]);
  const sec = z => {
    const flare = Math.max(bell(z - b, .56), bell(z + b, .56)), y0 = yb(z), ar = R + .16, hump = zc => { const d = Math.abs(z - zc); return d < ar ? R + Math.sqrt(ar * ar - d * d) - .045 : 0; }, hm = Math.max(hump(b), hump(-b)), ya = ys(z) + flare * .018, sm = .14, df = clamp(.5 + .5 * (ya - hm) / sm), y1 = hm > 0 ? lerp(hm, ya, df) + sm * df * (1 - df) : ya, y2 = yc(z), w = hw(z) + flare * .028, m = a => lerp(y0, y1, a), waist = 1 - .05 * (1 - flare);
    let q = [[w * .84, y0], [w * .95, m(.09)], [w * .995, m(.3)], [w * waist * .965, m(.55)], [w * .985, m(.8)], [w * .915, m(.985)], [w * .7, lerp(y1, y2, .5 - .46 * flare) + .012 + flare * .012], [w * .36, lerp(y2, y1, .1 * flare) + .014], [0, y2 + .026]];
    const e = clamp((Math.abs(z) - (L - .2)) / .2); if (e > 0) { const k = Math.sqrt(1 - e * e * (z > 0 ? .5 : .16)), cy = (y0 + y2) / 2 - .02; q = q.map(([x, y]) => [x * lerp(1, k, .6), cy + (y - cy) * k]); } return q;
  };
  const surf = (z, p) => { const r = spline(sec(z), p); return [Math.max(0, r[0]), r[1], z]; };
  const Z = [], P = []; for (let i = 0; i <= Q.z; i++) { const t = i / Q.z * 2 - 1; Z.push(L * (t * .72 + .28 * Math.sin(t * Math.PI / 2))); } for (let j = 0; j <= Q.p; j++) P.push(8 * j / Q.p);
  const rows = Z.map(z => { const q = sec(z), r = P.map(p => { const a = spline(q, p); return [p === 8 ? 0 : a[0], a[1], z]; }); return [...r, ...r.slice(0, -1).reverse().map(p => [-p[0], p[1], p[2]])]; });
  const cap = (r, f) => { const c = [0, (r[0][1] + r[Q.p][1]) / 2, r[0][2] + f * .006], g = [], n = r.length; for (let i = 0; i < n; i++) { const a = r[i], d = r[(i + 1) % n]; f > 0 ? g.push(c, a, d) : g.push(c, d, a); } const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(g.flat(), 3)); o.computeVertexNormals(); return o; };
  const body = merge([part(quads(rows)), part(cap(rows[Q.z], 1)), part(cap(rows[0], -1))]);
  const nrm = (z, p) => { const a = surf(z, p), e = surf(z, Math.min(8, p + .05)), d = surf(z, Math.max(0, p - .05)), h = surf(z + .02, p), T = [e[0] - d[0], e[1] - d[1]], l = Math.hypot(...T) || 1, n = [T[1] / l, -T[0] / l], dz = -((h[0] - a[0]) * n[0] + (h[1] - a[1]) * n[1]) / .02; return [n[0], n[1], dz, a]; };
  const at = (z, p, off) => { const [nx, ny, nz, a] = nrm(z, p); const l = Math.hypot(nx, ny, nz); return [Math.max(0, a[0] + nx / l * off), a[1] + ny / l * off, a[2] + nz / l * off]; };
  const mirror = f => merge([1, -1].map(m => f(m)));
  // A patch lying on the shell. edge() may shape its outline.
  const patch = (z0, z1, p0, p1, color, off = .006, both = true, skew = 0, nz = 18, np = 10) => mirror(m => { if (m < 0 && !both) return part(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([], 3)), color); const g = []; for (let i = 0; i <= nz; i++) { const r = []; for (let j = 0; j <= np; j++) { const p = lerp(p0, p1, j / np), z = clamp(lerp(z0, z1, i / nz) + skew * j / np, -L, L), a = at(z, p, off); r.push([a[0] * m, a[1], a[2]]); } g.push(r); } const q = quads(g); if (m < 0) flip(q); return part(q, color); });
  // Thin shut line along [z, p] points.
  const seam = (pts, w = .0045, color = '#050506') => mirror(m => { const L0 = [], L1 = []; const N = 26; for (let i = 0; i <= N; i++) { const t = i / N * (pts.length - 1), k = Math.min(pts.length - 2, Math.floor(t)), f = t - k, z = lerp(pts[k][0], pts[k + 1][0], f), p = lerp(pts[k][1], pts[k + 1][1], f), z2 = z + (pts[k + 1][0] - pts[k][0]) * .01, p2 = p + (pts[k + 1][1] - pts[k][1]) * .01, a = at(z, p, .0025), e = at(z2, p2, .0025), n = nrm(z, p), T = new THREE.Vector3(e[0] - a[0], e[1] - a[1], e[2] - a[2]).normalize(), S = T.cross(new THREE.Vector3(n[0], n[1], n[2]).normalize()).multiplyScalar(w); L0.push([(a[0] + S.x) * m, a[1] + S.y, a[2] + S.z]); L1.push([(a[0] - S.x) * m, a[1] - S.y, a[2] - S.z]); } const q = quads([L0, L1]); if (m < 0) flip(q); return part(q, color); });
  const xAt = (z, y) => { let a = 0, d = 5; for (let i = 0; i < 18; i++) { const k = (a + d) / 2; surf(z, k)[1] < y ? a = k : d = k; } return surf(z, (a + d) / 2)[0]; };
  // Rolled arch lip with real depth.
  const arch = zc => mirror(m => { const r = R + .055, g = [[], [], [], []]; for (let i = 0; i <= 40; i++) { const t = lerp(-.18, Math.PI + .18, i / 40), z = zc + Math.cos(t) * r, y = R + Math.sin(t) * r, x = xAt(clamp(z, -L, L), y), z2 = zc + Math.cos(t) * (r + .035), y2 = R + Math.sin(t) * (r + .035), x2 = xAt(clamp(z2, -L, L), y2); g[0].push([(x2 + .001) * m, y2, z2]); g[1].push([(x + .014) * m, y, z]); g[2].push([(x + .006) * m, y - Math.sin(t) * .012, z - Math.cos(t) * .012]); g[3].push([(x - .12) * m, y - Math.sin(t) * .004, z - Math.cos(t) * .004]); } const q = quads(g); if (m < 0) flip(q); return part(q); });
  return { body, patch, surf, at, seam, arch, sec, yc, ys, hw, xAt, mirror, L, b };
}
function flip(g) { const i = g.index.array; for (let k = 0; k < i.length; k += 3) { const t = i[k]; i[k] = i[k + 1]; i[k + 1] = t; } g.computeVertexNormals(); }

function cabin(s, H, Q) {
  const [z0, z1] = s.cab, zp = s.peak, W = s.W;
  const top = curve([[z0, H.yc(z0) + .012], [lerp(z0, zp, .5), lerp(H.yc(z0), s.roof, .74)], [zp - .12, s.roof - .004], [zp + .1, s.roof - .004], [lerp(zp, z1, .52), lerp(H.yc(z1), s.roof, .6)], [z1, H.yc(z1) + .012]]), sec = z => {
    const t = top(z), y0 = H.yc(z) - .04, k = clamp((t - y0) / (s.roof - .7)), wb = W * lerp(.6, .8, Math.min(1, k * 1.7)), wt = W * lerp(.46, .57, k);
    return [[wb, Math.min(y0, H.ys(z) - .02)], [lerp(wb, wt, .46) + .03 * k, lerp(y0, t, .5)], [wt + .012, lerp(y0, t, .88)], [wt * .74, t - .006], [0, t + .016]]; };
  const pt = (z, p, off = 0) => { const q = sec(z), a = spline(q, p), e = spline(q, Math.min(4, p + .04)), d = spline(q, Math.max(0, p - .04)), T = [e[0] - d[0], e[1] - d[1]], l = Math.hypot(...T) || 1; return [p >= 4 ? 0 : a[0] + T[1] / l * off, a[1] - T[0] / l * off, z]; };
  const patch = (a, b, p0, p1, off, color = '#fff', skew = 0, nz = Q.c, np = 8) => H.mirror(m => { const g = []; for (let i = 0; i <= nz; i++) { const r = []; for (let j = 0; j <= np; j++) { const p = lerp(p0, p1, j / np), z = clamp(lerp(a, b, i / nz) + skew * j / np, z0, z1), q = pt(z, p, off); r.push([q[0] * m, q[1], q[2]]); } g.push(r); } const q = quads(g); if (m < 0) flip(q); return part(q, color); });
  const f = lerp(zp, z1, .2), r = lerp(z0, zp, .52);
  return { glass: patch(z0, z1, 0, 4, 0, '#fff', 0, Q.c, Q === HI ? 18 : 8), pt, top,
    roof: merge([patch(r, f, 1.95, 4, .008), patch(z0, r + .02, 1.55, 2.5, .008), patch(f - .04, z1 - .03, 1.86, 2.2, .008), patch(z0 + .02, lerp(z0, zp, .34), 0, 1.7, .008)]), trim: merge([patch(zp - .3, zp - .24, .15, 2, .01, DARK, .06, 3), patch(z0 + .1, z1 - .06, .02, .16, .012, DARK, 0, 20, 2)]) };
}

export function wheelGeo(R, spokes, Q = HI, w = .3) {
  const L = [], h = w / 2, X = [0, 0, Math.PI / 2], lathe = (pts, c, seg = Q.w) => L.push(part(crease(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), seg), 34), c, { r: X })), hi = Q === HI;
  const tread = hi ? [[R - .004, -.095], [R - .013, -.09], [R - .013, -.078], [R, -.073], [R, -.028], [R - .013, -.024], [R - .013, -.012], [R, -.008], [R, .008], [R - .013, .012], [R - .013, .024], [R, .028], [R, .073], [R - .013, .078], [R - .013, .09], [R - .004, .095]] : [[R, -.09], [R, .09]];
  lathe([[R * .735, -h + .03], [R * .77, -h + .006], [R * .85, -h - .006], [R * .93, -h + .004], [R * .975, -h + .022], ...tread, [R * .975, h - .022], [R * .93, h - .004], [R * .85, h + .006], [R * .77, h - .006], [R * .735, h - .03]], '#17181a');
  lathe([[R * .77, -h + .004], [R * .755, -h - .004], [R * .735, -h + .004], [R * .715, -h + .035], [R * .69, -.03], [R * .69, .03], [R * .715, h - .035], [R * .735, h - .004], [R * .755, h + .004], [R * .77, h - .004]], '#c3c8cc');
  lathe([[.03, -.013], [R * .56, -.013], [R * .56, .013], [.03, .013]], '#7f8488', hi ? 40 : 16); if (hi) for (let i = 0; i < 30; i++) for (const k of [.4, .5]) { const a = (i + (k === .5 ? .5 : 0)) / 30 * Math.PI * 2; L.push(cyl(.006, .006, .03, 6, '#101010', [0, Math.cos(a) * R * k, Math.sin(a) * R * k], X)); }
  const sh = new THREE.Shape(), a0 = R * .12, a1 = R * .725; sh.moveTo(-.034, a0); sh.lineTo(-.024, a0 + (a1 - a0) * .45); sh.lineTo(-.045, a1); sh.lineTo(-.018, a1); sh.lineTo(0, a0 + (a1 - a0) * .62); sh.lineTo(.018, a1); sh.lineTo(.045, a1); sh.lineTo(.024, a0 + (a1 - a0) * .45); sh.lineTo(.034, a0); sh.closePath();
  const thin = spokes > 7 ? .62 : spokes < 4 ? 1.9 : 1, sp = new THREE.ExtrudeGeometry(sh, { depth: .022, bevelEnabled: hi, bevelSize: .005, bevelThickness: .006, bevelSegments: 2 }); sp.scale(thin, 1, 1);
  for (let i = 0; i < spokes; i++) for (const sd of [1, -1]) { const g = part(sp, '#d5dadd', { p: [0, 0, h - .05] }); g.rotateX(-.07); g.rotateZ(i / spokes * Math.PI * 2); g.rotateY(sd * Math.PI / 2); L.push(g); }
  for (const sd of [1, -1]) { L.push(cyl(R * .16, R * .19, .04, hi ? 24 : 10, '#c8cdd1', [sd * (h - .035), 0, 0], [0, 0, sd * -Math.PI / 2]), cyl(R * .085, R * .085, .02, 16, '#3a3e42', [sd * (h - .012), 0, 0], X)); if (hi) for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + .3; L.push(cyl(.0095, .0095, .02, 6, '#5a5f63', [sd * (h - .016), Math.cos(a) * R * .13, Math.sin(a) * R * .13], X)); } }
  return merge(L);
}
function caliper(R) { const g = new THREE.TorusGeometry(R * .5, .038, 8, 14, 1.05).rotateZ(-.52).scale(1, 1, 2.1).rotateY(Math.PI / 2); return part(g, '#d8301c'); }
const ell = (rx, ry, rz, c, p, r, k = 20) => part(new THREE.SphereGeometry(1, k, Math.round(k * .7)).scale(rx, ry, rz), c, { p, r });

const cache = new Map();
// Dark inner tub, kept just under the bonnet line, so you cannot see through the arches.
function liner(W, H, b, r) { const z1 = b + r * 1.15, top = Math.min(H.yc(b + r), H.yc(b), .66) - .09; return box(W * 1.16, top - .17, z1 * 2, '#050505', [0, (top + .17) / 2, 0]); }
function geometry(i, hi = true) {
  const key = i + (hi ? 'h' : 'l'); if (cache.has(key)) return cache.get(key); const Q = hi ? HI : LO, s = CARS[i].shape, H = shell(s, Q), { patch, seam, L, b } = H, cab = cabin(s, H, Q), W = s.W, R = s.wheel, trim = [cab.trim], front = [], rear = [], lens = [], paint = [H.body, cab.roof, H.arch(b), H.arch(-b)], inner = [], pair = f => { for (const m of [1, -1]) f(m); };
  // Headlamps: dark housing, projector lenses, daytime-running blade, clear cover.
  const lamp = (z0, z1, p0, p1, skew, dots) => { trim.push(patch(z0, z1, p0, p1, '#08090a', .011, true, skew, 26, 14)); lens.push(patch(z0 - .01, z1 + .01, p0 - .06, p1 + .06, '#fff', .024, true, skew, 26, 14)); front.push(patch(z0 + .015, z1 - .015, p1 - .2, p1 - .1, '#ffffff', .016, true, skew, 26, 4)); for (const [u, v, r] of dots) { const z = lerp(z0, z1, u) + skew * v, a = H.at(z, lerp(p0, p1, v), .012); pair(m => { front.push(ell(r, r * .3, r, '#ffffff', [a[0] * m, a[1], a[2]], undefined, 14)); trim.push(part(new THREE.TorusGeometry(r * 1.25, .006, 6, 20).rotateX(Math.PI / 2), STEEL, { p: [a[0] * m, a[1] + .004, a[2]] })); }); } };
  if (s.lamp === 0) lamp(L - .72, L - .2, 4.95, 5.85, -.14, [[.38, .4, .036], [.62, .42, .032]]); else if (s.lamp === 1) lamp(L - .36, L - .13, 4.2, 5.9, -.03, [[.5, .3, .042], [.5, .68, .042]]); else if (s.lamp === 2) lamp(L - 1.0, L - .26, 5.05, 5.62, -.1, [[.6, .45, .026], [.72, .45, .026], [.84, .45, .026]]); else { lamp(L - .62, L - .16, 5.45, 5.95, -.05, [[.6, .4, .022], [.75, .4, .022], [.9, .4, .022]]); }
  // Front bumper: main grille with slats, corner ducts with vanes, splitter.
  const nz = s.nose, gy = nz * .52, gz = L + .03; trim.push(box(W * .86, nz * .34, .12, '#040404', [0, gy, gz - .03])); for (let k = 0; k < (hi ? 5 : 2); k++) trim.push(box(W * .84, .007, .03, MID, [0, gy - nz * .14 + k * nz * .07, gz + .032])); if (hi) for (let k = -7; k <= 7; k++) trim.push(box(.005, nz * .3, .026, MID, [k * W * .055, gy, gz + .03]));
  trim.push(box(W * .92, .016, .04, DARK, [0, gy + nz * .18, gz + .03]), box(W * .92, .016, .04, DARK, [0, gy - nz * .18, gz + .03])); pair(m => { trim.push(box(.3, nz * .36, .14, '#040404', [m * W * .64, nz * .5, L - .13], [0, m * .42, 0])); for (const k of [-.07, .03]) trim.push(box(.012, nz * .34, .1, DARK, [m * (W * .64 + k), nz * .5, L - .06], [0, m * .5, 0])); trim.push(box(.2, .012, .24, DARK, [m * W * .83, .23, L - .3], [0, 0, m * .28])); });
  trim.push(box(W * 1.52, .018, .4, DARK, [0, .095, L - .16]), box(W * 1.56, .05, .02, DARK, [0, .11, L + .035])); pair(m => trim.push(box(.012, .1, .3, DARK, [m * W * .78, .14, L - .16])));
  // Sides: skirt blade, scoop, door, handle.
  pair(m => { trim.push(box(.05, .075, b * 2 - R * 2 - .16, DARK, [m * W * .9, .13, 0]), box(.13, .014, b * 2 - R * 2 - .22, DARK, [m * W * .94, .098, 0]), box(.014, .13, .3, DARK, [m * W * 1.0, .15, -b + R + .28])); });
  trim.push(patch(-.95, -.44, 2.5, 3.95, '#050506', .01, true, .24, 24, 16)); if (hi) for (const k of [2.75, 3.1, 3.45]) trim.push(patch(-.9 + (k - 2.5) * .16, -.48 + (k - 2.5) * .16, k, k + .07, MID, .026, true, 0, 10, 2)); paint.push(patch(-.5, -.4, 2.45, 4.0, '#fff', .022, true, .24, 6, 10));
  const d0 = -.42, d1 = s.cab[1] - .28; if (hi) {
    trim.push(seam([[d1, 5.6], [d1 + .05, 4], [d1 + .02, 2.2], [d1 - .12, .9]]), seam([[d0 + .1, 5.6], [d0 + .16, 4.1], [d0 + .02, 2.3], [d0 + .05, .9]]), seam([[d1 - .12, .9], [d0 + .05, .9]]), seam([[s.cab[1] + .02, 6.3], [b + .1, 6.05], [L - .62, 6.1]]), seam([[L - .56, 6.1], [L - .5, 7.98]]), seam([[-b - .5, 5.2], [-b - .56, 3.4], [-b - .5, 1.6]]), seam([[b + .52, 4.7], [b + .56, 3], [b + .5, 1.4]]), seam([[s.cab[0] + .04, 6.4], [-L + .22, 6.5]]));
    const hd = H.at(d0 + .3, 4.05, .01); pair(m => { trim.push(box(.012, .02, .15, DARK, [m * hd[0], hd[1], hd[2]])); }); const fc = H.at(-b + .12, 5.6, .003); trim.push(part(new THREE.TorusGeometry(.065, .003, 6, 28).rotateX(Math.PI / 2), '#050506', { p: [-fc[0], fc[1], fc[2]], r: [0, 0, .35] }));
  }
  // Mirrors
  const mz = s.cab[1] - .4, my = H.yc(mz) + .13, mx = W * .85; pair(m => { paint.push(ell(.105, .062, .075, '#fff', [m * mx, my, mz])); trim.push(box(.17, .06, .012, '#20262a', [m * mx, my, mz - .062]), box(.17, .02, .05, DARK, [m * (mx - .13), my - .04, mz + .01], [0, 0, m * .4])); });
  // Bonnet vents, rear deck louvres
  trim.push(patch(b - .32, b + .22, 6.45, 7.1, '#060607', .012, true, .14, 24, 14)); if (hi) for (let k = 0; k < 4; k++) trim.push(patch(b - .28 + k * .13, b - .22 + k * .13, 6.5, 7.05, DARK, .022, true, .14, 3, 12)); if (s.lamp === 1) paint.push(box(.6, .06, .8, '#fff', [0, H.yc(b - .5) + .035, b - .55], [.06, 0, 0]));
  trim.push(patch(-L + .2, s.cab[0] - .02, 6.9, 8, MID, .01)); if (hi) for (let k = 0; k < 6; k++) { const z = lerp(-L + .26, s.cab[0] - .08, k / 5); trim.push(patch(z, z + .035, 7.0, 8, DARK, .018, true, 0, 3, 6)); }
  // Tail: gloss panel, light blade, plate, diffuser, exhausts
  const rw = H.hw(-L) * .98, ty = s.deck - .2, tz = -L - .045; trim.push(box(rw * 1.66, .15, .07, '#060607', [0, ty, tz + .03])); rear.push(box(rw * 1.6, s.lamp === 1 ? .05 : .02, .02, '#fff', [0, ty + .035, tz - .008])); if (s.lamp !== 3) pair(m => { for (let k = 0; k < 3; k++) rear.push(box(.075, .036, .02, '#fff', [m * (rw * .72 - k * .1), ty - .018, tz - .008])); rear.push(box(.016, .1, .03, '#fff', [m * rw * .81, ty, tz])); }); else rear.push(box(.03, .24, .02, '#fff', [0, ty + .12, tz - .01]));
  trim.push(box(rw * 1.5, .2, .1, DARK, [0, .33, -L + .0]), box(.42, .1, .012, '#d9dcd8', [0, .42, -L - .056]), box(rw * 1.62, .02, .5, DARK, [0, .2, -L + .16], [-.22, 0, 0])); for (let k = -3; k <= 3; k++) trim.push(box(.012, .17, .46, DARK, [k * .19, .22, -L + .13], [-.12, 0, 0])); trim.push(liner(W, H, b, R)); rear.push(box(.09, .03, .02, '#fff', [0, .27, -L - .06]));
  const ex = s.lamp === 3 ? [.12] : s.lamp === 1 ? [.36, .5] : [.42], pipe = new THREE.LatheGeometry([[.043, .16], [.047, -.02], [.056, -.026], [.062, -.018], [.06, .16]].map(p => new THREE.Vector2(...p)), hi ? 26 : 12).rotateX(Math.PI / 2); pair(m => { for (const x of ex) trim.push(part(pipe, STEEL, { p: [m * x, .35, -L - .07] }), cyl(.043, .043, .01, 14, '#0a0706', [m * x, .35, -L + .02], [Math.PI / 2, 0, 0])); });
  // Wings
  const foil = (y, z, w, chord = .3) => { const f = new THREE.Shape(); f.moveTo(0, 0); f.quadraticCurveTo(chord * .12, .034, chord * .45, .026); f.quadraticCurveTo(chord * .8, .016, chord, .012); f.quadraticCurveTo(chord * .5, -.012, 0, 0); const g = new THREE.ExtrudeGeometry(f, { depth: w * 2, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, -w).rotateY(Math.PI / 2); trim.push(part(g, DARK, { p: [0, y, z + chord / 2], r: [.1, 0, 0] })); pair(m => { trim.push(box(.012, .17, chord + .07, DARK, [m * w, y - .02, z]), box(.022, y - s.deck + .1, .1, DARK, [m * w * .52, (y + s.deck) / 2 - .05, z + .05], [-.3, 0, 0])); }); };
  const lip = (y, z, w, c) => { const f = new THREE.Shape(); f.moveTo(0, 0); f.quadraticCurveTo(c * .6, .01, c, .06); f.lineTo(c, .045); f.quadraticCurveTo(c * .6, -.012, 0, -.02); paint.push(part(new THREE.ExtrudeGeometry(f, { depth: w * 2, bevelEnabled: false }).translate(0, 0, -w).rotateY(Math.PI / 2), '#fff', { p: [0, y, z] })); };
  if (s.wing === 0) lip(s.deck - .03, -L + .24, rw * .8, .26); if (s.wing === 1) lip(s.deck - .01, -L + .26, rw * .86, .3); if (s.wing === 2) foil(s.deck + .28, -L + .16, W * .86); if (s.wing === 3) { foil(s.deck + .26, -L + .04, W * .95, .36); const fin = new THREE.Shape(); fin.moveTo(0, 0); fin.lineTo(1.25, 0); fin.quadraticCurveTo(.5, .1, 0, .38); trim.push(part(new THREE.ExtrudeGeometry(fin, { depth: .018, bevelEnabled: false }).rotateY(-Math.PI / 2), DARK, { p: [.009, s.deck - .02, -L + .16] })); }
  // Cockpit: seats, dash, wheel, helmeted driver
  const cy = s.roof - .62, cz = s.peak; inner.push(box(W * 1.2, .05, 1.9, '#0a0a0b', [0, cy - .12, cz])); if (hi) { inner.push(box(W * 1.12, .16, .3, '#101113', [0, s.hood - .02, s.cab[1] - .42]), part(new THREE.TorusGeometry(.15, .016, 8, 26), '#1a1a1c', { p: [.33, s.hood + .02, s.cab[1] - .66], r: [-.35, 0, 0] })); pair(m => inner.push(ell(.2, .3, .1, '#17181b', [m * .33, cy + .18, cz - .3], [-.25, 0, 0]), ell(.1, .09, .07, '#17181b', [m * .33, cy + .41, cz - .38]))); inner.push(ell(.2, .2, .13, '#23262b', [.33, cy + .1, cz - .16]), ell(.115, .13, .135, '#e9ecee', [.33, cy + .42, cz - .16], undefined, 22), ell(.1, .045, .1, '#111', [.33, cy + .43, cz - .105])); }
  const g = { paint: merge(paint), glass: cab.glass, trim: merge(trim), front: merge(front), rear: merge(rear), lens: merge(lens), inner: merge(inner), wheel: wheelGeo(R, s.spokes, Q), cal: caliper(R), s, L, b, ex }; cache.set(key, g); return g;
}

// ---------- Materials ----------
const inject = (m, key, f) => { m.onBeforeCompile = sh => { sh.vertexShader = 'varying vec3 vO,vON;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;vON=normal;'); sh.fragmentShader = 'varying vec3 vO,vON;\nfloat h31(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}\n' + sh.fragmentShader; f(sh); }; m.customProgramCacheKey = () => key; return m; };
const cut = (sh, s) => { sh.uniforms.uArch = { value: new THREE.Vector4(s.base, s.wheel, s.wheel + .055, s.W * .66) }; sh.fragmentShader = 'uniform vec4 uArch;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', 'if(abs(vO.x)>uArch.w&&vO.y<uArch.y+uArch.z&&length(vec2(abs(vO.z)-uArch.x,vO.y-uArch.y))<uArch.z-.004)discard;'); };
// The cube the player's car reflects. The renderer refreshes one face per frame.
export const liveEnv = { map: { value: null }, k: { value: 0 } };
function paintMat(color, s, live) {
  return inject(new THREE.MeshPhysicalMaterial({ color, metalness: .62, roughness: .36, clearcoat: 1, clearcoatRoughness: .03, envMapIntensity: 1.1 }), 'paint' + (live ? 1 : 0), sh => {
    cut(sh, s); if (live) { sh.uniforms.uLive = liveEnv.map; sh.uniforms.uLiveK = liveEnv.k; }
    sh.fragmentShader = (live ? 'uniform samplerCube uLive;uniform float uLiveK;\n' : '') + sh.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat dst=length(vViewPosition);float dirt=smoothstep(.42,.12,vO.y);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.03,.028,.025),dirt*.35);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nvec3 fc=floor(vO*420.);vec3 fl=vec3(h31(fc),h31(fc+7.),h31(fc+19.))-.5;normal=normalize(normal+fl*.075*(1.-smoothstep(3.,11.,dst)));')
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n' + (live ? 'vec3 lr=inverseTransformDirection(reflect(-geometryViewDir,geometryClearcoatNormal),viewMatrix);vec3 lc=textureCube(uLive,vec3(-lr.x,lr.yz)).rgb;clearcoatRadiance=mix(clearcoatRadiance,lc,uLiveK);radiance=mix(radiance,lc,uLiveK*.35);' : ''));
  });
}
const trimMat = {}, carbon = s => inject(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .42, metalness: .1, clearcoat: .7, clearcoatRoughness: .12 }), 'trim', sh => { cut(sh, s); sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nfloat lu=dot(diffuseColor.rgb,vec3(.33));vec2 cp=(abs(vON.y)>.6?vO.xz:abs(vON.x)>.6?vO.zy:vO.xy)*62.;float tw=step(.5,fract((floor(cp.x)+floor(cp.y))*.25));float fd=1.-smoothstep(2.5,8.,length(vViewPosition));diffuseColor.rgb*=mix(1.,mix(.55,1.9,tw*(.6+.4*sin((tw>.5?cp.x:cp.y)*6.28))),fd*step(lu,.02)*step(.0025,lu));').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif(lu>.3){metalnessFactor=1.;roughnessFactor=.22;}'); });
const glassMat = new THREE.MeshPhysicalMaterial({ color: '#020405', roughness: .03, metalness: 0, transparent: true, opacity: .8, depthWrite: false, envMapIntensity: 1.5 });
glassMat.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'float gf=pow(1.-saturate(dot(normalize(vViewPosition),normal)),2.2);diffuseColor.a=clamp(mix(.74,.98,gf),0.,1.);\n#include <opaque_fragment>'); };
const lensMat = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: .02, transparent: true, opacity: .1, depthWrite: false, envMapIntensity: .8 }), innerMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .7 }), calMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .35, metalness: .2 });
const wheelMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: .5 }); wheelMat.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nfloat wl=dot(vColor.rgb,vec3(.333));roughnessFactor=wl<.02?.86:.24;metalnessFactor=wl<.02?0.:.95;'); };
export const setCarEnv = k => { glassMat.envMapIntensity = 1.5 * k; lensMat.envMapIntensity = .8 * k; };

// Exhaust flame: a blue jet with shock diamonds, white-hot at the pipe.
const flameGeo = new THREE.CylinderGeometry(1, 1, 1, 20, 28, true).translate(0, -.5, 0).rotateX(Math.PI / 2);
const flameMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color('#3f8cff') }, t: { value: 0 }, k: { value: 0 } },
  vertexShader: 'varying float a;varying vec3 n,vw;uniform float t;void main(){a=-position.z;float r=(.05+.062*sin(min(a*5.,1.)*1.57))*pow(1.-a,.62);r*=1.+.12*sin(a*34.-t*70.)*a+.1*sin(a*13.+t*41.+position.x*3.);vec3 p=vec3(position.xy*r,position.z);p.x+=sin(a*9.-t*47.)*.022*a;p.y+=cos(a*8.-t*39.)*.022*a;vec4 m=modelViewMatrix*vec4(p,1.);n=normalize(normalMatrix*vec3(position.xy,0.));vw=normalize(-m.xyz);gl_Position=projectionMatrix*m;}',
  fragmentShader: 'varying float a;varying vec3 n,vw;uniform vec3 c;uniform float k,t;void main(){float f=pow(abs(dot(normalize(n),normalize(vw))),1.6);float d=.5+.5*cos(a*42.);float sh=exp(-a*2.4)*smoothstep(.55,1.,d);float core=exp(-a*7.);vec3 q=c*(1.4+2.6*pow(1.-a,2.))+vec3(.75,.9,1.)*(core*7.+sh*4.5);gl_FragColor=vec4(q*f*k*pow(1.-a,.7),1.);}' });

export function buildCar(i, color, hq = true, live = false) {
  const g = geometry(i, true), gl = geometry(i, false), s = g.s, root = new THREE.Group(), tilt = new THREE.Group(), body = new THREE.Group(); root.add(tilt); tilt.add(body); tilt.position.y = .6; body.position.y = -.6;
  const paint = paintMat(color, s, live), trim = trimMat[i] ||= carbon(s), front = new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 7.6, 8.6) }), rear = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, .06, .04) }), far = new THREE.Group(), near = new THREE.Group(); body.add(near, far); far.visible = false;
  const add = (to, geo, mat, cast, order) => { const m = new THREE.Mesh(geo, mat); m.castShadow = !!cast; m.receiveShadow = !!cast; if (order) m.renderOrder = order; to.add(m); return m; };
  for (const [to, q] of [[near, g], [far, gl]]) { add(to, q.paint, paint, true); add(to, q.trim, trim, true); add(to, q.inner, innerMat); add(to, q.front, front); add(to, q.rear, rear); add(to, q.glass, glassMat, false, 2); if (q === g) add(to, q.lens, lensMat, false, 2); }
  const wheels = []; for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { const p = new THREE.Group(), m = new THREE.Mesh(g.wheel, wheelMat); m.castShadow = m.receiveShadow = true; p.position.set(x * (s.W - .175), s.wheel - .6, z * g.b); p.add(m); const c = new THREE.Mesh(g.cal, calMat); if (z > 0) c.rotation.y = Math.PI; p.add(c); p.userData.y = p.position.y; tilt.add(p); wheels.push(p); }
  const flames = [], fm = flameMat(); for (const m of [1, -1]) for (const x of g.ex) { const f = new THREE.Mesh(flameGeo, fm); f.position.set(m * x, .35, -g.L - .09); f.visible = false; f.frustumCulled = false; f.renderOrder = 6; body.add(f); flames.push(f); }
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(s.W * 2.9, s.len * 1.3).rotateX(-Math.PI / 2), blobMat()); blob.position.y = .05; blob.renderOrder = 1; root.add(blob);
  // Swap to the light model once the car is small on screen.
  const lod = d => { const f = d > (hq ? 38 : 16); if (f === far.visible) return; far.visible = f; near.visible = !f; for (const w of wheels) { w.children[0].geometry = f ? gl.wheel : g.wheel; w.children[1].visible = !f; } };
  return { root, tilt, body, wheels, flames, fm, paint, rear, front, blob, lod, spin: 0, size: s, dispose() { blob.geometry.dispose(); paint.dispose(); front.dispose(); rear.dispose(); fm.dispose(); } };
}
let bm; function blobMat() { if (bm) return bm; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 6, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,.85)'); g.addColorStop(.55, 'rgba(0,0,0,.5)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return bm = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }); }

// Everyday traffic: plain shapes, one mesh each.
export function trafficGeo(t) {
  const L = [], w = .33, col = ['#c9cdd0', '#d8a13a', '#5d7f95'][t];
  if (t === 2) { L.push(box(2.1, .5, 5, '#26292c', [0, .55, 0]), box(2.15, 2, 3.6, '#e4e6e3', [0, 1.75, -.7]), box(2.1, 1.5, 1.2, col, [0, 1.5, 1.85]), box(1.9, .6, .06, '#0b0e10', [0, 1.8, 2.46])); }
  else { L.push(box(1.9, .62, 4.5, col, [0, .66, 0]), box(1.84, .16, 4.6, '#1a1c1e', [0, .36, 0]), box(1.6, t ? .72 : .52, t ? 3 : 2.2, '#10151a', [0, 1.2, t ? -.5 : -.2]), box(1.5, .06, t ? 2.8 : 1.7, col, [0, t ? 1.58 : 1.48, t ? -.5 : -.2])); }
  for (const x of [1, -1]) for (const z of [1.4, -1.4]) L.push(cyl(w, w, .24, 16, '#141414', [x * .88, w, z], [0, 0, Math.PI / 2]));
  return merge(L);
}
export function trafficLamps(t) { const z = t === 2 ? 2.5 : 2.27, y = t === 2 ? .8 : .74, L = []; for (const x of [.7, -.7]) L.push(box(.36, .12, .05, '#ff2a1c', [x, y, -z]), box(.36, .12, .05, '#ffffff', [x, y, z])); return merge(L); }
