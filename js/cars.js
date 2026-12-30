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
const DARK = '#0c0e10', MID = '#22262a';

function shell(s) {
  const L = s.len / 2, W = s.W, b = s.base, R = s.wheel, ft = R * 2 + .1;
  const yc = curve([[-L, s.deck - .1], [-b, s.deck], [s.cab[0] + .3, s.deck], [s.cab[1], s.hood], [b, lerp(s.hood, s.nose, .35)], [L - .12, s.nose], [L, s.nose - .06]]);
  const ys = curve([[-L, s.deck - .14], [-b, Math.max(ft + .06, s.deck - .02)], [0, lerp(s.deck, s.hood, .5) - .12], [b - .05, ft + .02], [L - .3, s.nose + .02], [L, s.nose - .1]]);
  const yb = curve([[-L, .36], [-L + .35, .2], [-b + .5, .13], [b - .5, .13], [L - .3, .13], [L, .17]]);
  const hw = curve([[-L, W * .88], [-b, W], [-.1, W * .915], [b, W * .985], [L - .35, W * .88], [L, W * .66]]);
  const sec = z => { const w = hw(z), y0 = yb(z), y1 = ys(z), y2 = yc(z), m = (a) => lerp(y0, y1, a), top = Math.max(y1, y2);
    return [[w * .86, y0], [w * .97, m(.1)], [w, m(.32)], [w * .955, m(.56)], [w * .985, m(.8)], [w * .9, m(.98)], [w * .7, lerp(y1, y2, .55) + (y1 > y2 ? .01 : .015)], [w * .36, y2 + .012], [0, y2 + .02]]; };
  const surf = (z, p) => { const q = sec(z), i = Math.min(7, Math.floor(p)), t = p - i; return [lerp(q[i][0], q[i + 1][0], t), lerp(q[i][1], q[i + 1][1], t), z]; };
  const Z = []; for (let i = 0; i <= 46; i++) Z.push(-L + s.len * i / 46);
  const rows = Z.map(z => { const q = sec(z), r = q.map(p => [p[0], p[1], z]); return [...r, ...r.slice(0, -1).reverse().map(p => [-p[0], p[1], p[2]])]; });
  const cap = (r, f) => { const c = [0, (r[0][1] + r[8][1]) / 2, r[0][2] + f * .02]; const g = []; for (let i = 0; i < r.length - 1; i++) f > 0 ? g.push(c, r[i], r[i + 1]) : g.push(c, r[i + 1], r[i]); g.push(...(f > 0 ? [c, r[r.length - 1], r[0]] : [c, r[0], r[r.length - 1]])); const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(g.flat(), 3)); o.computeVertexNormals(); return o; };
  const body = merge([part(crease(quads(rows), 38)), part(cap(rows[46], 1)), part(cap(rows[0], -1))]);
  // A patch lying on the shell, between z0..z1 and section parameters p0..p1.
  const patch = (z0, z1, p0, p1, color, off = .008, both = true, skew = 0) => {
    const out = []; for (const m of both ? [1, -1] : [1]) { const g = []; for (let i = 0; i <= 8; i++) { const r = []; for (let j = 0; j <= 5; j++) { const p = lerp(p0, p1, j / 5), z = clamp(lerp(z0, z1, i / 8) + skew * (j / 5), -L, L), a = surf(z, p), e = surf(z, Math.min(8, p + .05)), n = [-(e[1] - a[1]), e[0] - a[0]], l = -Math.hypot(...n) || 1; r.push([(a[0] + n[0] / l * off) * m, a[1] + n[1] / l * off, z]); } g.push(r); } const q = quads(g); if (m < 0) flip(q); out.push(part(q, color)); } return merge(out); };
  return { body, patch, surf, sec, yc, ys, hw, L, b };
}
function flip(g) { const i = g.index.array; for (let k = 0; k < i.length; k += 3) { const t = i[k]; i[k] = i[k + 1]; i[k + 1] = t; } g.computeVertexNormals(); }

function cabin(s, H) {
  const [z0, z1] = s.cab, zp = s.peak, W = s.W;
  const top = curve([[z0, H.yc(z0) + .005], [lerp(z0, zp, .55), lerp(H.yc(z0), s.roof, .8)], [zp, s.roof], [lerp(zp, z1, .5), lerp(H.yc(z1), s.roof, .66)], [z1, H.yc(z1) + .005]]), rows = [], sec = z => {
    const t = top(z), y0 = H.yc(z) - .03, k = clamp((t - y0) / (s.roof - .7)), wb = W * lerp(.62, .8, Math.min(1, k * 1.6)), wt = W * lerp(.5, .58, k);
    return [[wb, Math.min(y0, H.ys(z) - .02)], [lerp(wb, wt, .5) + .025 * k, lerp(y0, t, .52)], [wt, lerp(y0, t, .9)], [wt * .72, t - .004], [0, t + .012]]; };
  for (let i = 0; i <= 26; i++) { const z = lerp(z0, z1, i / 26), r = sec(z).map(p => [p[0], p[1], z]); rows.push([...r, ...r.slice(0, -1).reverse().map(p => [-p[0], p[1], p[2]])]); }
  const patch = (a, b, p0, p1, off) => { const out = []; for (const m of [1, -1]) { const g = []; for (let i = 0; i <= 14; i++) { const z = lerp(a, b, i / 14), q = sec(z), r = []; for (let j = 0; j <= 4; j++) { const p = lerp(p0, p1, j / 4), k = Math.min(3, Math.floor(p)); r.push([(lerp(q[k][0], q[k + 1][0], p - k) + (p > 3.9 ? 0 : off * .7)) * m, lerp(q[k][1], q[k + 1][1], p - k) + off, z]); } g.push(r); } const q = quads(g); if (m < 0) flip(q); out.push(part(q)); } return merge(out); };
  return { glass: part(crease(quads(rows), 30), '#05080a'), roof: merge([patch(lerp(z0, zp, .35), lerp(zp, z1, .22), 2, 4, .012), patch(z0 + .04, lerp(z0, zp, .5), 1.75, 2.6, .012), patch(lerp(zp, z1, .15), z1 - .05, 1.95, 2.25, .012)]) };
}

export function wheelGeo(R, spokes, w = .29) {
  const L = [], pts = [[R * .68, -w / 2], [R * .93, -w / 2], [R, -w / 2 + .045], [R, w / 2 - .045], [R * .93, w / 2], [R * .68, w / 2]].map(p => new THREE.Vector2(...p));
  L.push(part(crease(new THREE.LatheGeometry(pts, 28), 40), '#131416', { r: [0, 0, Math.PI / 2] }));
  L.push(part(new THREE.LatheGeometry([[R * .7, -w / 2 + .02], [R * .62, -w / 2 + .05], [R * .62, w / 2 - .02], [R * .7, w / 2 - .005]].map(p => new THREE.Vector2(...p)), 28), '#8b9196', { r: [0, 0, Math.PI / 2] }));
  L.push(cyl(R * .5, R * .5, .03, 20, '#5a5d60', [0, 0, 0], [0, 0, Math.PI / 2]));
  for (let i = 0; i < spokes; i++) { const a = i / spokes * Math.PI * 2; for (const sd of [1, -1]) L.push(box(.035, R * .62, spokes > 7 ? .035 : .075, '#c9ced2', [sd * (w / 2 - .035), Math.cos(a) * R * .34, Math.sin(a) * R * .34], [a, 0, 0])); }
  for (const sd of [1, -1]) L.push(cyl(R * .15, R * .15, .05, 12, '#e8ebee', [sd * (w / 2 - .03), 0, 0], [0, 0, Math.PI / 2]));
  return merge(L);
}

const cache = new Map();
// Dark inner tub, kept just under the bonnet line, so you cannot see through the arches.
function liner(W, H, b, r) { const z1 = b + r * 1.15, top = Math.min(H.yc(b + r), H.yc(b), .68) - .07; return box(W * 1.2, top - .17, z1 * 2, '#050505', [0, (top + .17) / 2, 0]); }
function geometry(i) {
  if (cache.has(i)) return cache.get(i);
  const s = CARS[i].shape, H = shell(s), { patch, L, b } = H, cab = cabin(s, H), W = s.W, trim = [], front = [], rear = [], paint = [H.body, cab.roof];
  // Lamps
  if (s.lamp === 0) front.push(patch(L - .62, L - .16, 5.1, 5.75, '#fff', .012, true, -.12)); else if (s.lamp === 1) front.push(patch(L - .16, L - .05, 3.2, 4.6, '#fff', .02), patch(L - .16, L - .05, 1.9, 2.4, '#fff', .02));
  else if (s.lamp === 2) front.push(patch(L - .95, L - .2, 5.15, 5.45, '#fff', .014, true, -.1)); else front.push(patch(L - .5, L - .1, 5.6, 5.8, '#fff', .014), patch(L - .5, L - .1, 4.6, 4.8, '#fff', .014));
  trim.push(patch(L - .72, L - .1, 4.95, 5.95, DARK, .006, true, -.12));
  const rw = H.hw(-L), ty = s.deck - .24;
  trim.push(box(rw * 1.72, .19, .05, DARK, [0, ty, -L - .008])); rear.push(box(rw * 1.64, s.lamp === 1 ? .075 : .04, .05, '#fff', [0, ty + .03, -L - .022])); if (s.lamp !== 3) for (const m of [1, -1]) rear.push(box(.3, .1, .05, '#fff', [m * rw * .68, ty + .02, -L - .022]));
  // Lower trim: splitter, intakes, skirts, diffuser
  trim.push(box(W * 1.5, .035, .42, DARK, [0, .13, L - .17]), box(W * .82, s.nose * .3, .1, DARK, [0, s.nose * .52, L - .015]));
  for (const m of [1, -1]) {
    trim.push(box(.28, s.nose * .34, .16, DARK, [m * W * .62, s.nose * .5, L - .1], [0, m * .4, 0]), box(.07, .1, b * 2 - s.wheel * 2 - .2, DARK, [m * W * .93, .14, 0]), box(.05, .24, .5, DARK, [m * W * .97, .22, -b + s.wheel + .32], [0, 0, m * -.1]));
    trim.push(box(.2, .1, .13, DARK, [m * (W * .8), H.yc(s.cab[1] - .35) + .13, s.cab[1] - .42], [0, m * .12, 0]), box(.3, .03, .05, DARK, [m * (W * .68), H.yc(s.cab[1] - .35) + .09, s.cab[1] - .42]));
    trim.push(cyl(.065, .075, .14, 14, '#7d8488', [m * (s.lamp === 3 ? .16 : .42), .36, -L - .02], [Math.PI / 2, 0, 0])); for (const k of [.15, .38, .62]) trim.push(box(.025, .2, .34, DARK, [m * k, .22, -L + .1]));
  }
  trim.push(box(rw * 1.55, .24, .12, DARK, [0, .29, -L + .03]), liner(W, H, b, s.wheel));
  // Vents and side intake
  trim.push(patch(b - .25, b + .3, 6.5, 7.2, DARK, .007, true, .12), patch(-.75, -.25, 2.5, 3.9, DARK, .007, true, .22)); if (s.lamp === 1) paint.push(box(.62, .07, .9, '#fff', [0, H.yc(b - .5) + .03, b - .55], [.06, 0, 0]));
  trim.push(patch(-L + .1, s.cab[0] - .02, 6.6, 7.9, MID, .006));
  // Wings
  const wing = (y, z, w, c, chord = .3) => { trim.push(box(w * 2, .028, chord, '#15181b', [0, y, z], [.12, 0, 0])); for (const m of [1, -1]) trim.push(box(.025, .2, chord + .08, '#15181b', [m * w, y - .02, z]), box(.03, y - s.deck + .1, .12, DARK, [m * w * .55, (y + s.deck) / 2 - .06, z + .06], [-.25, 0, 0])); };
  if (s.wing === 0) paint.push(box(rw * 1.6, .03, .2, '#fff', [0, s.deck - .02, -L + .08], [.28, 0, 0])); if (s.wing === 1) paint.push(box(rw * 1.75, .05, .26, '#fff', [0, s.deck + .07, -L + .12], [.1, 0, 0])); if (s.wing === 2) wing(s.deck + .3, -L + .16, W * .86); if (s.wing === 3) { wing(s.deck + .27, -L + .02, W * .95, 0, .36); trim.push(box(.03, .42, 1.2, '#15181b', [0, s.deck + .2, -L + .75], [.12, 0, 0])); }
  const g = { paint: merge(paint), glass: cab.glass, trim: merge(trim), front: merge(front), rear: merge(rear), wheel: wheelGeo(s.wheel, s.spokes), s, L, b };
  cache.set(i, g); return g;
}
// Round wheel arches are cut in the shader, so they stay crisp at any distance.
function arches(mat, s) {
  mat.onBeforeCompile = sh => {
    sh.uniforms.uArch = { value: new THREE.Vector4(s.base, s.wheel, s.wheel + .055, s.W * .56) };
    sh.vertexShader = 'varying vec3 vO;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;');
    sh.fragmentShader = 'varying vec3 vO;uniform vec4 uArch;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', 'if(abs(vO.x)>uArch.w&&vO.y<uArch.y+uArch.z&&length(vec2(abs(vO.z)-uArch.x,vO.y-uArch.y))<uArch.z)discard;');
  }; mat.customProgramCacheKey = () => 'arch'; return mat;
}
const trimMat = {}, glassMat = new THREE.MeshStandardMaterial({ color: '#070a0c', roughness: .06, metalness: .2, envMapIntensity: 1.3 }), wheelMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .42, metalness: .45 });
const flameGeo = new THREE.ConeGeometry(.12, 1, 14, 6, true).rotateX(-Math.PI / 2).translate(0, 0, -.5);
const flameMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color() }, t: { value: 0 }, k: { value: 0 } },
  vertexShader: 'varying float a;uniform float t;void main(){a=-position.z;vec3 p=position;p.xy*=1.+.35*sin(a*9.-t*50.)*a;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}', fragmentShader: 'varying float a;uniform vec3 c;uniform float k;void main(){float f=pow(1.-a,1.6);gl_FragColor=vec4(mix(c,vec3(1.),f*f*.8)*f*k*5.,1.);}' });

export function buildCar(i, color, hq = true) {
  const g = geometry(i), s = g.s, root = new THREE.Group(), tilt = new THREE.Group(), body = new THREE.Group(); root.add(tilt); tilt.add(body); tilt.position.y = .6; body.position.y = -.6;
  const paint = arches(hq ? new THREE.MeshPhysicalMaterial({ color, metalness: .35, roughness: .34, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 1.15 }) : new THREE.MeshStandardMaterial({ color, metalness: .3, roughness: .25, envMapIntensity: 1.1 }), s);
  const trim = trimMat[i] ||= arches(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: .2 }), s), front = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.7, 3) }), rear = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, .06, .04) });
  const add = (geo, mat, cast) => { const m = new THREE.Mesh(geo, mat); m.castShadow = !!cast; body.add(m); return m; };
  add(g.paint, paint, true); add(g.glass, glassMat, true); add(g.trim, trim); add(g.front, front); add(g.rear, rear);
  const wheels = []; for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { const p = new THREE.Group(), m = new THREE.Mesh(g.wheel, wheelMat); m.castShadow = true; p.position.set(x * (s.W - .15), s.wheel, z * g.b); p.add(m); tilt.add(p); p.position.y -= .6; wheels.push(p); }
  const flames = [], fm = flameMat(); for (const m of [1, -1]) { const f = new THREE.Mesh(flameGeo, fm); f.position.set(m * (s.lamp === 3 ? .16 : .42), .36, -g.L - .06); f.visible = false; f.frustumCulled = false; body.add(f); flames.push(f); }
  // Soft contact shadow keeps the car planted even when sun shadows are off.
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(s.W * 3, s.len * 1.35).rotateX(-Math.PI / 2), blobMat()); blob.position.y = .05; blob.renderOrder = 1; root.add(blob);
  return { root, tilt, body, wheels, flames, fm, paint, rear, front, blob, spin: 0, size: s, dispose() { paint.dispose(); front.dispose(); rear.dispose(); fm.dispose(); } };
}
let bm; function blobMat() { if (bm) return bm; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 6, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,.8)'); g.addColorStop(.5, 'rgba(0,0,0,.5)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return bm = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }); }

// Everyday traffic: plain shapes, one mesh each.
export function trafficGeo(t) {
  const L = [], w = .33, col = ['#c9cdd0', '#d8a13a', '#5d7f95'][t];
  if (t === 2) { L.push(box(2.1, .5, 5, '#26292c', [0, .55, 0]), box(2.15, 2, 3.6, '#e4e6e3', [0, 1.75, -.7]), box(2.1, 1.5, 1.2, col, [0, 1.5, 1.85]), box(1.9, .6, .06, '#0b0e10', [0, 1.8, 2.46])); }
  else { L.push(box(1.9, .62, 4.5, col, [0, .66, 0]), box(1.84, .16, 4.6, '#1a1c1e', [0, .36, 0]), box(1.6, t ? .72 : .52, t ? 3 : 2.2, '#10151a', [0, 1.2, t ? -.5 : -.2]), box(1.5, .06, t ? 2.8 : 1.7, col, [0, t ? 1.58 : 1.48, t ? -.5 : -.2])); }
  for (const x of [1, -1]) for (const z of [1.4, -1.4]) L.push(cyl(w, w, .24, 16, '#141414', [x * .88, w, z], [0, 0, Math.PI / 2]));
  return merge(L);
}
export function trafficLamps(t) { const z = t === 2 ? 2.5 : 2.27, y = t === 2 ? .8 : .74, L = []; for (const x of [.7, -.7]) L.push(box(.36, .12, .05, '#ff2a1c', [x, y, -z]), box(.36, .12, .05, '#ffffff', [x, y, z])); return merge(L); }
