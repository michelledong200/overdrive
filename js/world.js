// Builds everything you see around the road: sky, terrain, road surface, barriers
// and scenery, one theme per track.
import * as THREE from 'three';
import { TAU, PI, clamp, fbm, lerp, mod, noise, rng, smooth } from './util.js';
import { part, box, cyl, merge, crease, quads } from './geo.js';
import { trafficGeo, trafficLamps } from './cars.js';

const V3 = THREE.Vector3, col = (h, k = 1) => new THREE.Color(h).multiplyScalar(k);
export const THEMES = {
  halden: { sun: [-.5, .55, -.35], sunC: '#9fbcff', sunI: 1.5, amb: ['#6f8fc4', '#3a3340', 1.9], fog: '#27405c', fogD: .0019, zen: '#0b1b33', hor: '#3f6286', gnd: '#141a26', glow: '#8a5a48', cloud: .55, cloudC: '#35506e', stars: .5, exp: 1.25, bloom: .85, env: .9, night: true,
    road: ['#3a3e45', .42], line: '#d9dde2', edge: '#e6b34a', wall: '#6d747c', accent: '#ff7a3c', shoulder: '#30343a' },
  veyra: { sun: [.55, .62, .45], sunC: '#fff1d6', sunI: 3.4, amb: ['#a9d4f5', '#8a7f66', 1.15], fog: '#a8d3ea', fogD: .00052, zen: '#1b6fc4', hor: '#a9dbf2', gnd: '#5aa8c4', glow: '#fff0c8', cloud: .42, cloudC: '#ffffff', stars: 0, exp: .92, bloom: .35, env: 1,
    road: ['#5b5c5e', .82], line: '#f7f5ee', edge: '#f7f5ee', wall: '#f1e6d2', accent: '#ff5a3c', shoulder: '#c8b48c' },
  skarn: { sun: [-.75, .3, .42], sunC: '#ffc98a', sunI: 3.6, amb: ['#8fb0dc', '#5a5148', 1.0], fog: '#d2b9a6', fogD: .0005, zen: '#1c58ac', hor: '#ffc88f', gnd: '#8a8078', glow: '#ff8a3c', cloud: .36, cloudC: '#ffe3cc', stars: 0, exp: .95, bloom: .45, env: .95,
    road: ['#48494d', .85], line: '#f3efe6', edge: '#f1b63a', wall: '#aab2b8', accent: '#e8402c', shoulder: '#77705f' },
  cirrus: { sun: [.7, .22, .6], sunC: '#ffd9b0', sunI: 3.4, amb: ['#8fc4dc', '#c79a86', .95], fog: '#f0c4a8', fogD: .00036, zen: '#1b7fb4', hor: '#ffc49a', gnd: '#f1ded2', glow: '#ff9d58', cloud: .26, cloudC: '#fff4ea', stars: 0, exp: .8, bloom: .5, env: 1,
    road: ['#6c7a82', .38], line: '#eafcff', edge: '#27d7d0', wall: '#eef3f3', accent: '#12c9c4', shoulder: '#d5dee0' }
};

const NOISE = `float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*vn(p);p=p*2.03+17.;a*=.5;}return s;}
`;

export function skyMesh(T) {
  const s = new V3(...T.sun).normalize(), m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { t: { value: 0 }, sun: { value: s }, zen: { value: col(T.zen) }, hor: { value: col(T.hor) }, gnd: { value: col(T.gnd) }, glow: { value: col(T.glow) }, sc: { value: col(T.sunC) }, cc: { value: col(T.cloudC) }, k: { value: new THREE.Vector3(T.cloud, T.stars, T.night ? .0 : 1) } },
    vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
    fragmentShader: NOISE + `varying vec3 d;uniform vec3 sun,zen,hor,gnd,glow,sc,cc,k;uniform float t;
void main(){vec3 v=normalize(d);float h=v.y,mu=max(dot(v,sun),0.);vec3 c=mix(hor,zen,pow(clamp(h,0.,1.),.52));c=mix(c,gnd,smoothstep(0.,-.12,h));
c+=glow*pow(mu,5.)*.32*(1.-abs(h))+glow*pow(1.-abs(h),14.)*.1;
if(h>.0){vec2 p=v.xz/(h+.09);float n=fbm(p*.75+t*.004),n2=fbm(p*2.1-t*.006);float a=smoothstep(1.-k.x,1.-k.x+.34,n*.8+n2*.3)*smoothstep(.0,.14,h);float lit=smoothstep(.25,.85,fbm(p*.75+sun.xz*.22+t*.004));vec3 cl=mix(cc*1.08+sc*pow(mu,6.)*.8,mix(cc,zen,.45)*.72,lit);c=mix(c,cl,a*.92);
if(k.y>0.){vec2 g=floor(v.xz/(h+.3)*170.);float s=step(.9965,h21(g));c+=s*k.y*(1.-a)*h21(g+3.)*1.4;}}
if(k.z>.5){c+=sc*(smoothstep(.9992,.9997,mu)*26.+pow(mu,420.)*2.4+pow(mu,36.)*.24);}else c+=vec3(.7,.8,1.)*(smoothstep(.9993,.9996,mu)*3.+pow(mu,300.)*.35);
gl_FragColor=vec4(c,1.);}` });
  const g = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), m); g.frustumCulled = false; g.renderOrder = -10; return g;
}

function canvas(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
function roadTex(T, cut) {
  const R = rng(4), t = canvas(1024, 1024, (x, w, h) => {
    x.fillStyle = T.road[0]; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 26000; i++) { const b = R(); x.fillStyle = b < .5 ? 'rgba(0,0,0,.13)' : 'rgba(255,255,255,.055)'; x.fillRect(R() * w, R() * h, 1 + R() * 3, 1 + R() * 3); }
    for (const c of [.18, .32, .43, .57, .68, .82]) { const g = x.createLinearGradient(w * (c - .035), 0, w * (c + .035), 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(.5, 'rgba(0,0,0,.2)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(w * (c - .035), 0, w * .07, h); }
    for (let i = 0; i < 9; i++) { x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 2; x.beginPath(); let a = R() * w, b = R() * h; x.moveTo(a, b); for (let j = 0; j < 9; j++) { a += (R() - .5) * 90; b += R() * 60; x.lineTo(a, b); } x.stroke(); }
    if (T === THEMES.cirrus) { x.strokeStyle = 'rgba(255,255,255,.16)'; x.lineWidth = 5; for (let i = 0; i <= 4; i++) { x.strokeRect(0, i * h / 4, w, h / 4); } }
    const wear = (X, W, y0, H, c) => { x.fillStyle = c; x.globalAlpha = .9; x.fillRect(X, y0, W, H); x.globalAlpha = 1; for (let i = 0; i < 260; i++) { x.fillStyle = T.road[0]; x.fillRect(X + R() * W, y0 + R() * H, 1 + R() * 3, 2 + R() * 6); } };
    if (cut) { wear(w * .03, 16, 0, h, T.accent); wear(w * .97 - 16, 16, 0, h, T.accent); x.fillStyle = T.accent; x.globalAlpha = .8; x.beginPath(); x.moveTo(w * .5, h * .60); x.lineTo(w * .68, h * .47); x.lineTo(w * .68, h * .41); x.lineTo(w * .5, h * .54); x.lineTo(w * .32, h * .41); x.lineTo(w * .32, h * .47); x.fill(); x.globalAlpha = 1; }
    else { wear(w * .035, 13, 0, h, T.edge); wear(w * .965 - 13, 13, 0, h, T.edge); for (const c of [1 / 3, 2 / 3]) wear(w * c - 6, 12, h * .1, h * .42, T.line); }
  }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function wetTex() { const t = canvas(512, 512, (x, w, h) => { const im = x.createImageData(w, h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = i / w * TAU, b = j / h * TAU, n = fbm(3 + Math.cos(a) * 1.5 + Math.cos(b) * 1.1, 5 + Math.sin(a) * 1.5 + Math.sin(b) * 1.7, 4), k = lerp(50, 225, smooth(.42, .62, n)); const o = (j * w + i) * 4; im.data[o] = im.data[o + 1] = im.data[o + 2] = k; im.data[o + 3] = 255; } x.putImageData(im, 0, 0); }); t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
function sign(text, bg, fg, w = 1024, h = 256, sub) { return canvas(w, h, x => { x.fillStyle = bg; x.fillRect(0, 0, w, h); x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `italic 800 ${h * .56}px "Barlow Condensed","Arial Narrow",sans-serif`; const m = x.measureText(text).width, k = Math.min(1, w * .86 / m); x.save(); x.translate(w / 2, h * (sub ? .42 : .53)); x.scale(k, 1); x.fillText(text, 0, 0); x.restore(); if (sub) { x.font = `600 ${h * .16}px "Barlow Condensed",sans-serif`; x.fillText(sub, w / 2, h * .82); } }); }

export class World {
  constructor(track, renderer, hq = true) {
    this.track = track; this.id = track.def.id; const T = this.T = THEMES[this.id]; this.group = new THREE.Group(); this.hq = hq; this.R = rng(track.def.seed * 7 + 1); this.anim = []; this.trash = [];
    this.scene = new THREE.Scene(); this.scene.add(this.group); this.scene.fog = new THREE.FogExp2(T.fog, T.fogD);
    this.sky = skyMesh(T); this.scene.add(this.sky);
    const es = new THREE.Scene(); es.add(skyMesh({ ...T, stars: 0 })); if (T.night) for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, m = new THREE.Mesh(new THREE.BoxGeometry(.7, 3 + this.R() * 6, .4), new THREE.MeshBasicMaterial({ color: col(['#ffb070', '#8fc2ff', '#ffb070', '#7fe0ff', '#ff6a4a'][i % 5], 1.6) })); m.position.set(Math.cos(a) * 12, 2.5, Math.sin(a) * 12); m.lookAt(0, 2.5, 0); es.add(m); }
    const pm = new THREE.PMREMGenerator(renderer); this.env = pm.fromScene(es, .015, .1, 100); pm.dispose(); this.scene.environment = this.env.texture;
    const [a, b, k] = T.amb; this.hemi = new THREE.HemisphereLight(a, b, k * .75); this.scene.add(this.hemi);
    this.sunDir = new V3(...T.sun).normalize(); this.sun = new THREE.DirectionalLight(T.sunC, T.sunI); this.scene.add(this.sun, this.sun.target); this.sun.castShadow = true; const c = this.sun.shadow.camera; c.left = c.bottom = -62; c.right = c.top = 62; c.near = 10; c.far = 460; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -.0004; this.sun.shadow.normalBias = .06;
  }
  *build() {
    const T = this.T; yield 'Shaping the land'; this.field(); if (this.id !== 'cirrus') this.terrain(); yield 'Laying the road'; this.roads(); yield 'Raising barriers'; this.barriers(); this.furniture(); yield 'Building the scenery';
    this[this.id](); yield 'Setting the lights'; this.props(); this.group.traverse(o => { o.updateMatrix(); if (!o.userData.live) o.matrixAutoUpdate = false; });
  }
  mat(o) { const m = new THREE.MeshStandardMaterial({ envMapIntensity: this.T.env * .8, ...o }); this.trash.push(m); return m; }
  mesh(g, m, o = {}) { const x = new THREE.Mesh(g, m); x.castShadow = !!o.cast; x.receiveShadow = o.recv !== false; if (o.order) x.renderOrder = o.order; this.group.add(x); return x; }
  // Distance from any road, used to keep scenery off the tarmac.
  field() { this.pts = []; for (const p of this.track.paths) for (let i = 0; i < p.n; i += 2) this.pts.push([p.x[i], p.z[i], p.y[i], p.w[i], p, i]); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const p of this.pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); } this.bb = [x0, x1, z0, z1]; this.cx = (x0 + x1) / 2; this.cz = (z0 + z1) / 2; }
  clear(x, z) { let m = 1e18, b; for (const p of this.pts) { const q = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (q < m) { m = q; b = p; } } return Math.sqrt(m) - b[3]; }
  within(x, z) { const p = this.track.main; let c = false; for (let i = 0, j = p.n - 4; i < p.n; j = i, i += 4) if ((p.z[i] > z) !== (p.z[j] > z) && x < (p.x[j] - p.x[i]) * (z - p.z[i]) / (p.z[j] - p.z[i]) + p.x[i]) c = !c; return c; }
  terrain() {
    const id = this.id, cell = 13, M = 620, [x0, x1, z0, z1] = this.bb, nx = Math.ceil((x1 - x0 + 2 * M) / cell), nz = Math.ceil((z1 - z0 + 2 * M) / cell), H = new Float32Array((nx + 1) * (nz + 1)); this.tg = { ox: x0 - M, oz: z0 - M, cell, nx, nz, H };
    const D = new Float32Array(H.length), IN = new Uint8Array(H.length), LO = new Float32Array(H.length);
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const x = x0 - M + i * cell, z = z0 - M + j * cell, o = j * (nx + 1) + i; let m = 1e18, b, lo = 1e9;
      for (const p of this.pts) { const q = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (q < m) { m = q; b = p; } if (q < 1100 && p[2] < lo) lo = p[2]; }
      const d = Math.sqrt(m) - b[3], y = b[2], ins = this.within(x, z); D[o] = d; IN[o] = ins; LO[o] = Math.min(lo, y) - 1.2; let h;
      if (id === 'halden') h = y - 1 - smooth(20, 300, d) * 3;
      else if (id === 'veyra') { const n = fbm(x * .006, z * .006, 4); h = ins ? y + smooth(8, 150, d) * (10 + 70 * n * n) * 1.1 : y - smooth(2, 46 + 40 * n, d) * (y + 9) - smooth(60, 300, d) * 12; }
      else { const n = fbm(x * .0042 + 9, z * .0042, 5), r = 1 - Math.abs(2 * fbm(x * .0035, z * .0035 + 4, 4) - 1); h = ins ? y + smooth(10, 170, d) * (150 * n * r + 6) : y - smooth(4, 90, d) * (12 + 26 * n) + smooth(150, 600, d) * 330 * Math.pow(r, 2.6) * (.4 + n); }
      H[o] = h;
    }
    for (let q = 0; q < 3; q++) { const C = H.slice(); for (let j = 1; j < nz; j++) for (let i = 1; i < nx; i++) { const o = j * (nx + 1) + i; H[o] = (C[o] * 2 + C[o - 1] + C[o + 1] + C[o - nx - 1] + C[o + nx + 1]) / 6; } }
    for (let o = 0; o < H.length; o++) { const k = smooth(cell * .8, cell * 2.6, D[o]); H[o] = lerp(Math.min(LO[o], H[o]), H[o], k); }
    const pos = new Float32Array(H.length * 3), C = new Float32Array(H.length * 3), idx = []; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const o = j * (nx + 1) + i; pos[o * 3] = x0 - M + i * cell; pos[o * 3 + 1] = H[o]; pos[o * 3 + 2] = z0 - M + j * cell; if (i < nx && j < nz) idx.push(o, o + nx + 1, o + 1, o + 1, o + nx + 1, o + nx + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const N = g.attributes.normal.array, c = new THREE.Color(), pal = { halden: ['#2b2f35', '#23272c', '#23272c', '#23272c'], veyra: ['#7d8f45', '#b98d5e', '#e8d3a0', '#5d7a38'], skarn: ['#5f6b3a', '#7a6c5f', '#eef3f8', '#3f5230'] }[id].map(h => col(h));
    for (let o = 0; o < H.length; o++) { const x = pos[o * 3], z = pos[o * 3 + 2], n = fbm(x * .02, z * .02, 3), up = N[o * 3 + 1], y = H[o]; c.copy(pal[0]).lerp(pal[3], smooth(.35, .65, n)); if (id === 'veyra') { c.lerp(pal[1], 1 - smooth(.72, .88, up + (n - .5) * .1)); c.lerp(pal[2], 1 - smooth(1.5, 4.5, y + n * 2)); } if (id === 'skarn') { c.lerp(pal[1], 1 - smooth(.66, .86, up + (n - .5) * .12)); c.lerp(pal[2], smooth(92, 150, y + (n - .5) * 60) * smooth(.45, .75, up)); } c.toArray(C, o * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(C, 3)); const m = this.mat({ vertexColors: true, roughness: .96 });
    m.onBeforeCompile = s => { s.vertexShader = 'varying vec3 vP;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position;'); s.fragmentShader = 'varying vec3 vP;\n' + NOISE + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nfloat dq=1.-smoothstep(25.,140.,length(vViewPosition));float dn=mix(.5,fbm(vP.xz*.35+vP.y*.2),.35+.65*dq)+.5*mix(.5,vn(vP.xz*2.6),dq);diffuseColor.rgb*=.62+.6*dn;').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nvec3 bp=vP*.55;float b0=fbm(bp.xz+bp.y);normal=normalize(normal+(vec3(fbm(bp.xz+bp.y+vec2(.25,0.))-b0,0.,fbm(bp.xz+bp.y+vec2(0.,.25))-b0))*1.6*(1.-smoothstep(25.,140.,length(vViewPosition))));'); };
    const mesh = this.mesh(g, m); mesh.frustumCulled = false;
  }
  height(x, z) { const t = this.tg; if (!t) return 0; const i = clamp((x - t.ox) / t.cell, 0, t.nx - .001), j = clamp((z - t.oz) / t.cell, 0, t.nz - .001), a = Math.floor(i), b = Math.floor(j), u = i - a, v = j - b, w = t.nx + 1, o = b * w + a; return lerp(lerp(t.H[o], t.H[o + 1], u), lerp(t.H[o + w], t.H[o + w + 1], u), v); }

  // A strip following a path. cols: [lateral, height above road] per column, or a function of i.
  ribbon(p, cols, o = {}) {
    const n = p.n, m = p.closed ? n + 1 : n, w = cols.length, pos = [], uv = [], idx = [], A = {}, rep = Math.max(1, Math.round(p.len / (o.tile || 24))), from = o.from ?? 0, to = o.to ?? m - 1;
    for (let i = from; i <= to; i++) { const k = p.closed ? i % n : Math.min(i, n - 1); cols.forEach((c, j) => { const [d, h, u] = typeof c === 'function' ? c(k) : c; p.at(k, d, A); pos.push(A.x, A.y + h, A.z); uv.push(u ?? j / (w - 1), i / (m - 1) * rep); }); if (i < to && !(o.skip && (o.skip(k) || o.skip(p.id(k + 1))))) for (let j = 0; j < w - 1; j++) { const a = (i - from) * w + j, b = a + 1, c = a + w, d = c + 1; idx.push(a, b, c, b, d, c); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); if (o.flip) { const q = g.index.array; for (let i = 0; i < q.length; i += 3) { const t = q[i]; q[i] = q[i + 1]; q[i + 1] = t; } } g.computeVertexNormals(); return o.sharp ? crease(g, 30) : g;
  }
  roads() {
    const T = this.T, tr = this.track, wet = this.id === 'halden' ? wetTex() : null;
    for (const p of tr.paths) {
      const b = !p.closed, w = p.w[0], tex = roadTex(T, b), m = this.mat({ map: tex, roughness: T.road[1], roughnessMap: wet, metalness: wet ? .12 : 0, envMapIntensity: wet ? 1.5 : this.id === 'cirrus' ? .8 : .45 }); if (wet) m.roughness = 1; this.trash.push(tex);
      const cols = []; for (let j = 0; j <= 6; j++) cols.push([lerp(-w, w, j / 6), b ? -.035 : 0]); const g = this.ribbon(p, cols, { skip: i => b && p.gap[i] }); this.mesh(g, m, {});
      // Shoulders shrink where another road is close, so they never cover it.
      const near = tr.paths.filter(q => q !== p && (b ? q.closed : true)); const sh = s => { const a = new Float32Array(p.n), A = {}; for (let i = 0; i < p.n; i++) { let r = 6.5; for (let k = 0; k <= 6; k++) { p.at(i, s * (w + k), A); if (near.some(q => { const c = q.nearest(A.x, A.z), e = q.project(A.x, A.z, c, {}); return Math.abs(e.d) < q.w[0] + .9; })) { r = Math.max(0, k - 1); break; } } a[i] = r; } return a; };
      for (const s of [1, -1]) { const W = sh(s), open = s > 0 ? p.openR : p.openL, sky = this.id === 'cirrus', wd = sky ? 1 : 1.0; p[s > 0 ? 'shR' : 'shL'] = W;
        const skip = i => open[i] || p.gap[i] || W[i] < .3; const c = sky ? [i => [s * w, 0], i => [s * (w + Math.min(1.2, W[i])), 0], i => [s * (w + Math.min(1.2, W[i])), -1.7], i => [s * w * .55, -3]] : [i => [s * w, 0], i => [s * (w + W[i] * wd), -.12], i => [s * (w + W[i] * 1.6 + 1), -9]];
        this.mesh(this.ribbon(p, c, { skip, flip: s < 0, sharp: true }), this.sh ||= this.mat({ color: T.shoulder, roughness: sky ? .45 : .95 })); }
      if (this.id === 'cirrus') this.mesh(this.ribbon(p, [[w * .56, -3], [-w * .56, -3]], { skip: i => p.gap[i], flip: true }), this.mat({ color: '#aeb9bd', roughness: .6, side: 2 }));
      if (b) for (const e of [p.gap.indexOf(1), p.gap.lastIndexOf(1)]) if (e > 0) { const A = p.at(e, 0, {}); const k = this.mesh(new THREE.BoxGeometry(w * 2, 7, 1.4), this.mat({ color: '#7d7468', roughness: .9 })); k.position.set(A.x, A.y - 3.65, A.z); k.rotation.y = p.heading(e); }
    }
    // Start line
    const chk = canvas(512, 64, (x, w, h) => { for (let j = 0; j < 2; j++) for (let i = 0; i < 16; i++) { x.fillStyle = (i + j) % 2 ? '#111' : '#f4f4f4'; x.fillRect(i * 32, j * 32, 32, 32); } }), q = this.ribbon(tr.main, [[-tr.main.w[0], .03], [tr.main.w[0], .03]], { from: 0, to: 1, tile: 3 }); const uv = q.attributes.uv.array; for (let i = 0; i < uv.length; i += 2) uv[i + 1] = i < 4 ? 0 : 1; this.mesh(q, this.mat({ map: chk, roughness: .7, polygonOffset: true, polygonOffsetFactor: -2 }));
    this.ramps(); if (tr.def.tunnels) for (const [a, b] of tr.def.tunnels) this.tunnel(tr.main, Math.round(a * tr.n), Math.round(b * tr.n));
  }
  ramps() {
    const tx = c => canvas(256, 256, (x, w, h) => { x.fillStyle = '#15181b'; x.fillRect(0, 0, w, h); x.fillStyle = c; for (let i = -1; i < 3; i++) { x.beginPath(); const y = i * 128; x.moveTo(0, y); x.lineTo(128, y + 90); x.lineTo(256, y); x.lineTo(256, y + 56); x.lineTo(128, y + 146); x.lineTo(0, y + 56); x.fill(); } }), jump = tx('#ffb02e'), roll = tx('#27e0d0'); for (const t of [jump, roll]) t.wrapT = THREE.RepeatWrapping;
    for (const r of this.track.ramps) {
      const p = r.path, rows = [], uv = [], N = 8, A = {}; for (let i = 0; i <= N; i++) { const t = i / N, u = r.u + t * r.len / p.step, h = r.h * t * (.55 + .45 * t); const row = []; for (const [k, f] of [[r.w, 0], [r.w, 1], [-r.w, 1], [-r.w, 0]]) { p.at(u, r.d + k, A); row.push([A.x, A.y + h * f - (f ? 0 : .3), A.z]); uv.push(k > 0 ? 0 : 1, t * 2); } rows.push(row); }
      const L = rows[N]; rows.push([L[0], L[0], L[3], L[3]]); uv.push(0, 0, 0, 0, 0, 0, 0, 0); const g = quads(rows); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); const c = r.roll ? roll : jump;
      const gg = g.toNonIndexed(); gg.computeVertexNormals(); this.mesh(gg, this.mat({ map: c, emissiveMap: c, emissive: '#fff', emissiveIntensity: this.T.night ? .7 : .28, roughness: .5, side: 2 }), { cast: true });
    }
  }
  tunnel(p, a, b) {
    const w = p.w[0] + 1.1, id = this.id, arc = []; const N = 12; for (let i = 0; i <= N; i++) { const t = i / N * PI; arc.push([Math.cos(t) * w * (Math.abs(Math.cos(t)) > .92 ? 1 : 1), Math.pow(Math.sin(t), .6) * 8.2]); }
    const lcol = { halden: '#ffb066', veyra: '#ffc98a', skarn: '#ffb060', cirrus: '#fff' }[id]; const inner = this.ribbon(p, arc, { from: a, to: b, flip: true }), glass = id === 'cirrus' || id === 'veyra';
    if (id === 'cirrus') { this.mesh(inner, this.mat({ color: '#bfeef0', transparent: true, opacity: .22, roughness: .08, metalness: .1, side: 2, depthWrite: false })); }
    else this.mesh(inner, this.mat({ color: id === 'halden' ? '#8d8f8c' : '#b1a898', roughness: .75, side: 2, envMapIntensity: .12, emissive: lcol, emissiveIntensity: .1 }), { cast: true });
    if (id !== 'cirrus') { const out = arc.map(([d, h]) => [d * 1.09, h * 1.1 + .1]); this.mesh(this.ribbon(p, out, { from: a, to: b }), this.mat({ color: id === 'halden' ? '#3c4046' : '#8d8577', roughness: .95, side: 2 }), { cast: true }); }
    const rib = [], q = p.step; for (let i = a; i <= b; i += id === 'cirrus' ? 5 : (b - a)) rib.push(i); const A = {}; const rg = quads([0, 1, 2, 3].map(k => arc.map(([d, h]) => [d * [1, 1, 1.12, 1.12][k], h * [1, 1, 1.12, 1.12][k] + .02, [-.5, .5, .5, -.5][k]])).map(r => r)); const rm = this.mat({ color: id === 'cirrus' ? '#f2f6f6' : '#c9c1b2', roughness: .6, side: 2 });
    for (const i of rib) { p.at(i, 0, A); const m = this.mesh(rg, rm, { cast: true }); m.position.set(A.x, A.y, A.z); m.rotation.y = p.heading(i); }
    const lc = { halden: col('#ffb066', 5), veyra: col('#ffe2b0', 4), skarn: col('#ffc070', 5), cirrus: col('#8ffcf4', 3) }[id], lm = new THREE.MeshBasicMaterial({ color: lc }), skip = i => id !== 'cirrus' && i % 5 > 1;
    for (const s of [1, -1]) this.mesh(this.ribbon(p, [[s * (w - 2.1), 5.6], [s * (w - 2.7), 5.95]], { from: a, to: b, skip: i => (i - a) % 6 > 3 }), new THREE.MeshBasicMaterial({ color: lc, side: 2 }), { recv: false });
    (this.tunnels ||= []).push([a, b]);
  }
  barriers() {
    const T = this.T, tr = this.track, id = this.id, wm = this.mat({ color: T.wall, roughness: id === 'cirrus' ? .3 : id === 'skarn' ? .42 : .85, metalness: id === 'skarn' ? .65 : 0, side: 2 }), glow = new THREE.MeshBasicMaterial({ color: col(T.accent, T.night ? 2.6 : 1.5), side: 2 }), rp = [];
    const glass = id === 'cirrus' ? this.mat({ color: '#c8f4f4', transparent: true, opacity: .28, roughness: .05, side: 2, depthWrite: false }) : null;
    for (const p of tr.paths) for (const s of [1, -1]) {
      const w = p.w[0], open = s > 0 ? p.openR : p.openL, skip = i => open[i] || p.gap[i], R = (prof, m, o) => this.mesh(this.ribbon(p, prof.map(([d, h]) => [s * (w + d), h]), { skip, sharp: true, flip: s > 0 }), m, o);
      if (id === 'halden') { R([[0, 0], [.16, .22], [.26, .92], [.52, .92], [.6, -.1]], wm, { cast: true }); R([[.235, .72], [.25, .8]], glow, { recv: false }); }
      if (id === 'veyra') { R([[.02, 0], [.02, .78], [-.05, .8], [-.05, .92], [.6, .92], [.6, .8], [.52, .78], [.52, -.2]], wm, { cast: true }); }
      if (id === 'skarn') { R([[.1, .42], [.02, .5], [.1, .6], [.02, .7], [.1, .8]], wm, { cast: true }); for (let i = 0; i < p.n; i += 1) if (!skip(i) && i % 2 === 0) rp.push([p, i, s * (w + .2)]); }
      if (id === 'cirrus') { R([[0, 0], [.05, .42], [.4, .42], [.45, -.1]], wm); R([[.04, .30], [.05, .38]], glow, { recv: false }); R([[.2, .42], [.24, 1.35]], glass, { recv: false, order: 3 }); R([[.18, 1.35], [.3, 1.4]], wm); }
    }
    if (rp.length) this.scatter(merge([box(.12, 1, .12, '#8b9298', [0, .4, 0]), box(.13, .16, .05, '#e8402c', [0, .86, 0])]), this.mat({ vertexColors: true, roughness: .6 }), rp.map(([p, i, d]) => { const A = p.at(i, d, {}); return { x: A.x, y: A.y, z: A.z, ry: p.heading(i) }; }));
  }
  // Instanced copies, split into map cells so off-screen groups are skipped.
  scatter(geo, mat, items, o = {}) {
    const cell = o.cell || 300, G = new Map(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new V3(), S = new V3(); for (const i of items) { const k = Math.floor(i.x / cell) + ',' + Math.floor(i.z / cell); if (!G.has(k)) G.set(k, []); G.get(k).push(i); }
    for (const L of G.values()) { const m = new THREE.InstancedMesh(geo, mat, L.length); L.forEach((i, n) => { m.setMatrixAt(n, M.compose(P.set(i.x, i.y, i.z), Q.setFromEuler(E.set(i.rx || 0, i.ry || 0, i.rz || 0, 'YXZ')), Array.isArray(i.s) ? S.set(...i.s) : S.setScalar(i.s ?? 1))); if (i.c) m.setColorAt(n, i.c); }); m.castShadow = !!o.cast; m.receiveShadow = !!o.recv; if (o.order) m.renderOrder = o.order; m.computeBoundingSphere(); this.group.add(m); }
  }
  // Points beside the main road: every `gap` samples, on both sides, at a chosen offset.
  along(gap, dist, f, sides = [1, -1]) { const p = this.track.main, A = {}; for (let i = 0; i < p.n; i += gap) for (const s of sides) { if (this.track.def.tunnels?.some(([a, b]) => i > a * p.n - 5 && i < b * p.n + 5)) continue; const d = s * (p.w[0] + (typeof dist === 'function' ? dist() : dist)); p.at(i, d, A); f(A.x, A.z, p.heading(i), s, i, A.y, d); } }
  random(n, lo, hi, f) { const [x0, x1, z0, z1] = this.bb, R = this.R; for (let k = 0; k < n; k++) { const x = lerp(x0 - hi, x1 + hi, R()), z = lerp(z0 - hi, z1 + hi, R()), d = this.clear(x, z); if (d > lo && d < hi) f(x, z, d); } }

  furniture() {
    const T = this.T, tr = this.track, p = tr.main, A = {}, W = p.w[0];
    // Start gantry
    const h = 8.4, m = this.mat({ color: this.id === 'cirrus' ? '#f4f7f7' : '#1c2024', roughness: .4, metalness: .3 }); const g = merge([box(.9, h + 1.6, .9, '#fff', [W + 1.4, h / 2 + .3, 0]), box(.9, h + 1.6, .9, '#fff', [-W - 1.4, h / 2 + .3, 0]), box(W * 2 + 3.6, 2.3, .7, '#fff', [0, h, 0])]); p.at(1, 0, A); const o = this.mesh(g, m, { cast: true }); o.position.set(A.x, A.y, A.z); o.rotation.y = p.heading(1);
    const tex = sign('OVERTIDE', T.accent, '#ffffff', 2048, 256); for (const s of [1, -1]) { const b = this.mesh(new THREE.PlaneGeometry(W * 2, 2.0), new THREE.MeshBasicMaterial({ map: tex, color: col('#fff', T.night ? 1.3 : 1.05) }), { recv: false }); b.position.set(A.x, A.y + h, A.z).add(new V3(Math.sin(p.heading(1)), 0, Math.cos(p.heading(1))).multiplyScalar(s * .37)); b.rotation.y = p.heading(1) + (s > 0 ? 0 : PI); }
    // Corner chevrons
    const arrow = f => canvas(256, 128, (x, w, hh) => { x.fillStyle = T.night ? '#14171b' : '#ffffff'; x.fillRect(0, 0, w, hh); x.fillStyle = T.accent; x.save(); if (f) { x.translate(w, 0); x.scale(-1, 1); } for (const k of [20, 130]) { x.beginPath(); x.moveTo(k, 14); x.lineTo(k + 44, 14); x.lineTo(k + 96, 64); x.lineTo(k + 44, 114); x.lineTo(k, 114); x.lineTo(k + 52, 64); x.fill(); } x.restore(); }), L = [[], []]; let last = -9;
    for (let i = 0; i < p.n; i++) if (Math.abs(p.k[i]) > .0075 && i - last >= 5) { const s = -Math.sign(p.k[i]); if ((s > 0 ? p.openR : p.openL)[i] || (s > 0 ? p.shR : p.shL)[i] < 1.4) continue; last = i; p.at(i, s * (W + .95), A); L[s > 0 ? 0 : 1].push({ x: A.x, y: A.y + 1.75, z: A.z, ry: p.heading(i) + PI + s * .75 }); }
    L.forEach((q, k) => { const t = arrow(k === 0); this.scatter(new THREE.PlaneGeometry(2.7, 1.35), new THREE.MeshBasicMaterial({ map: t, color: col('#fff', T.night ? 1.7 : .95), side: 2 }), q); });
    // Shortcut boards
    for (const b of tr.branches) { const t = sign('SHORTCUT  »', '#10241f', '#5dffd9', 1024, 256), u = b.u0 + 5, s = b.side; p.at(u, s * (W + 3.6), A); const q = this.mesh(new THREE.PlaneGeometry(7, 1.75), new THREE.MeshBasicMaterial({ map: t, color: col('#fff', 1.5) }), { recv: false }); q.position.set(A.x, A.y + 5.6, A.z); q.rotation.y = p.heading(u) + PI - s * -.12; const pole = this.mesh(new THREE.BoxGeometry(.25, 7, .25), m); pole.position.set(A.x, A.y + 2.2, A.z); }
  }
  // Facades: windows are drawn in the shader at real size, whatever the block's scale.
  facade(o) {
    const m = this.mat({ color: '#fff', roughness: .55, metalness: .1, ...o.mat }); m.onBeforeCompile = s => {
      s.uniforms.wc = { value: col(o.lit) }; s.uniforms.wk = { value: new THREE.Vector4(o.fx, o.fy, o.on, o.power) }; s.uniforms.gc = { value: col(o.glass) };
      s.vertexShader = 'varying vec3 vB,vBn;varying float vS;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 sc=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));vB=position*sc;vBn=normal;vS=floor(fract(instanceMatrix[3].x*.137+instanceMatrix[3].z*.071)*90.)+.5;');
      s.fragmentShader = 'varying vec3 vB,vBn;varying float vS;uniform vec3 wc,gc;uniform vec4 wk;\n' + NOISE + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
vec2 wp=vec2(abs(vBn.x)>.5?vB.z:vB.x,vB.y)/wk.xy;vec2 wi=floor(wp),wf=fract(wp);vec2 fw=max(fwidth(wp),1e-3);float wall=step(abs(vBn.y),.5)*step(0.8,wp.y);
vec2 wa=smoothstep(vec2(.14,.2)-fw,vec2(.14,.2)+fw,wf)*(1.-smoothstep(vec2(.86,.84)-fw,vec2(.86,.84)+fw,wf));float win=wa.x*wa.y;win=mix(win,.46,smoothstep(.35,1.1,max(fw.x,fw.y)))*wall;
float hh=h21(wi+floor(vS)*7.),fl=h21(vec2(wi.y,floor(vS)*3.));float on=step(1.-wk.z*(.5+fl),hh);on=mix(on,wk.z*.6,smoothstep(.5,1.4,max(fw.x,fw.y)));
diffuseColor.rgb=mix(diffuseColor.rgb*(.85+.3*vn(vB.xy*.7+vS*9.)),gc,win);float winL=win*on;`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.12,win);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=mix(wc,wc.bgr*.8,step(.78,fract(hh*17.)))*winL*wk.w*(.35+.65*fract(hh*7.));'); }; return m;
  }

  halden() {
    const R = this.R, T = this.T, B = [[], [], []], unit = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), step2 = merge([part(unit), part(unit, '#fff', { s: [.78, 1.22, .78] }), part(unit, '#fff', { s: [.5, 1.38, .5] })]), slab = merge([part(unit), part(unit, '#fff', { s: [1.05, .06, 1.05] }), part(unit, '#fff', { s: [.12, 1.12, .7], p: [.3, 0, 0] })]);
    const tint = ['#5d6672', '#6e625a', '#4a5564', '#7a7f85', '#584f52'].map(c => col(c)), put = (x, z, ry, w, d, h) => { B[Math.floor(R() * 3)].push({ x, y: this.height(x, z) - 3, z, ry, s: [w, h, d], c: tint[Math.floor(R() * 5)] }); }, used = [];
    const free = (x, z, r) => { if (this.clear(x, z) < r + 5.5) return false; for (const u of used) if ((u[0] - x) ** 2 + (u[1] - z) ** 2 < (u[2] + r) ** 2 * .72) return false; used.push([x, z, r]); return true; };
    this.along(6, () => 17 + R() * 5, (x, z, h, s) => { const w = 15 + R() * 9, d = 15 + R() * 9; if (free(x, z, Math.max(w, d) * .62)) put(x, z, h, d, w, 16 + R() * R() * 75); });
    this.random(900, 36, 420, (x, z, d) => { const w = 22 + R() * 22; if (free(x, z, w * .7)) put(x, z, Math.floor(R() * 4) * PI / 2 + .1, w, w, 30 + R() * R() * 190 * smooth(20, 200, d) + 20); });
    const fm = this.facade({ lit: '#ffc68a', glass: '#0b121c', fx: 1.9, fy: 3.2, on: .3, power: 1.1 }); [unit, step2, slab].forEach((g, i) => this.scatter(g, fm, B[i]));
    // Street lamps with light pools on the wet road
    const lamps = [], pools = [], p = this.track.main; this.along(13, .9, (x, z, h, s, i, y) => { if ((i / 13 & 1) === (s > 0 ? 0 : 1) || (s > 0 ? p.openR : p.openL)[i]) return; if (this.tunnels?.some(t => i > t[0] - 3 && i < t[1] + 3)) return; lamps.push({ x, y, z, ry: h + (s > 0 ? PI / 2 : -PI / 2) }); const A = p.at(i, s * (p.w[0] - 3.4), {}); pools.push({ x: A.x, y: A.y + .05, z: A.z, ry: h, rx: 0 }); });
    this.scatter(merge([cyl(.07, .13, 8.5, 8, '#30363c', [0, 4.25, 0]), box(.12, .12, 3.6, '#30363c', [0, 8.5, 1.7]), box(.42, .1, 1.1, '#1b1f23', [0, 8.46, 3.4])]), this.mat({ vertexColors: true, roughness: .5, metalness: .5 }), lamps); this.scatter(box(.36, .05, 1, '#fff', [0, 8.39, 3.4]), new THREE.MeshBasicMaterial({ color: col('#ffb468', 7) }), lamps);
    const pt = canvas(128, 256, (x, w, h) => { const g = x.createRadialGradient(64, 64, 2, 64, 64, 64); g.addColorStop(0, 'rgba(255,180,105,.85)'); g.addColorStop(.35, 'rgba(255,150,80,.28)'); g.addColorStop(1, 'rgba(255,130,60,0)'); x.fillStyle = g; x.setTransform(1, 0, 0, 2, 0, 0); x.fillRect(0, 0, w, h); }); this.scatter(new THREE.PlaneGeometry(13, 19).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ map: pt, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: .5, polygonOffset: true, polygonOffsetFactor: -3 }), pools, { order: 2 });
    // Billboards with their own fictional sponsors
    const ads = [['TIDEWORKS', '#ff4b2b', '#fff', 'Harbour lights since 1961'], ['KASK & DAUGHTERS', '#f4e7c8', '#8a1f14', 'Tyres, day and night'], ['HALDEN 98.4', '#0f6b8f', '#d8fbff', 'All night radio'], ['NORRSKEN', '#12302b', '#7cffd0', 'Cold brew'], ['PIER NINE', '#f2b21b', '#20150a', 'Open until four']].map(a => new THREE.MeshBasicMaterial({ map: sign(a[0], a[1], a[2], 1024, 400, a[3]), color: col('#fff', 1.5) })); let k = 0;
    this.along(37, 8.5, (x, z, h, s, i, y) => { if (R() < .35 || this.clear(x, z) < 6) return; const m = this.mesh(new THREE.PlaneGeometry(10, 3.9), ads[k++ % 5], { recv: false }); m.position.set(x, y + 8.5, z); m.rotation.y = h + PI + s * .55; const q = this.mesh(new THREE.BoxGeometry(.5, 9, .5), this.pole ||= this.mat({ color: '#23282d', roughness: .6 })); q.position.set(x, y + 2, z); const bk = this.mesh(new THREE.BoxGeometry(10.4, 4.3, .3), this.pole); bk.position.set(x + Math.sin(h + s * .55) * .22, y + 8.5, z + Math.cos(h + s * .55) * .22); bk.rotation.y = m.rotation.y; });
    // Harbour cranes and stacked containers
    const cr = merge([box(1.2, 44, 1.2, '#c2452f', [-7, 22, -6]), box(1.2, 44, 1.2, '#c2452f', [7, 22, -6]), box(1.2, 44, 1.2, '#c2452f', [-7, 22, 6]), box(1.2, 44, 1.2, '#c2452f', [7, 22, 6]), box(15, 1.6, 13, '#a93a27', [0, 30, 0]), box(3, 2.4, 74, '#c2452f', [0, 45, 14]), box(1, 18, 1, '#c2452f', [0, 54, 0], [.12, 0, 0]), box(3.4, 3, 5, '#dfe4e6', [0, 42, 16])]), C = []; this.random(500, 45, 260, (x, z) => { if (C.length < 7 && free(x, z, 26)) C.push({ x, y: this.height(x, z), z, ry: R() * TAU }); }); this.scatter(cr, this.mat({ vertexColors: true, roughness: .6, emissive: '#a03020', emissiveIntensity: .1 }), C);
    const ct = []; for (const b of this.track.branches) for (let i = 8; i < b.path.n - 8; i += 3) for (const s of [1, -1]) { const A = b.path.at(i, s * (b.path.w[0] + 3.2), {}); if (this.clear(A.x, A.z) < 2.2 || R() < .15) continue; for (let j = 0, n = 1 + Math.floor(R() * 3.4); j < n; j++) ct.push({ x: A.x, y: A.y - .6 + j * 2.7, z: A.z, ry: b.path.heading(i), c: col(['#b5402c', '#2c6c8c', '#c99a35', '#4d7a56', '#8c8f92'][Math.floor(R() * 5)]) }); } const ribs = [part(new THREE.BoxGeometry(2.6, 2.65, 8.6).translate(0, 1.33, 0))]; for (let i = -5; i <= 5; i++) ribs.push(box(2.68, 2.4, .22, '#d5d5d5', [0, 1.33, i * .8])); this.scatter(merge(ribs), this.mat({ vertexColors: true, roughness: .65, metalness: .25 }), ct, { recv: true });
  }
  tree(kind) {
    if (kind === 'pine') { const L = [cyl(.12, .22, 2, 6, '#4a3728', [0, 1, 0])]; for (let i = 0; i < 5; i++) { const g = new THREE.ConeGeometry(2.1 - i * .37, 2.5, 8, 1, true), q = g.attributes.position; for (let j = 0; j < q.count; j++) if (q.getY(j) < -1) q.setY(j, q.getY(j) - (j % 2) * .45); L.push(part(g, ['#223c28', '#2a4830', '#33563a', '#3c6244', '#48704d'][i], { p: [0, 2.6 + i * 1.35, 0], r: [0, i, 0] })); } return merge(L); }
    if (kind === 'palm') { const L = []; for (let i = 0; i < 6; i++) L.push(cyl(.17 - i * .012, .2 - i * .012, 1.35, 7, i % 2 ? '#8b7355' : '#97805f', [Math.pow(i / 6, 2) * 1.3, .6 + i * 1.25, 0], [0, 0, -.1 - i * .03])); for (let i = 0; i < 11; i++) { const a = i / 11 * TAU, up = i % 2 ? .35 : -.1, rows = []; for (let k = 0; k <= 6; k++) { const t = k / 6, r = t * 3.5, y = up * r * 1.2 - t * t * 2.3, w = .42 * Math.sin(PI * (.12 + .88 * t)) + .02; rows.push([[Math.cos(a) * r - Math.sin(a) * w, y - .16, Math.sin(a) * r + Math.cos(a) * w], [Math.cos(a) * r, y, Math.sin(a) * r], [Math.cos(a) * r + Math.sin(a) * w, y - .16, Math.sin(a) * r - Math.cos(a) * w]]); } L.push(part(quads(rows), i % 2 ? '#5c8f3a' : '#47772f', { p: [1.42, 7.9, 0] })); } return merge(L); }
    if (kind === 'cypress') { const g = new THREE.SphereGeometry(1, 9, 9), q = g.attributes.position; for (let i = 0; i < q.count; i++) { const y = q.getY(i); q.setXYZ(i, q.getX(i) * .85 * (1 - y * .35), 3.6 + y * 3.4, q.getZ(i) * .85 * (1 - y * .35)); } g.computeVertexNormals(); return merge([part(g, '#35552e'), cyl(.12, .16, 1, 6, '#5b4634', [0, .4, 0])]); }
    const g = new THREE.IcosahedronGeometry(1, 2), q = g.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), z = q.getZ(i), n = .72 + .55 * noise(x * 1.7 + 9, z * 1.7 + y * 2.1 + 5); q.setXYZ(i, x * n, y * n * .8, z * n); } return part(crease(g, 25), '#fff');
  }
  rocks(list, c, o) { this.scatter(this.rockG ||= this.tree('rock'), this.mat({ color: c, roughness: .95, flatShading: false }), list, { cast: true, recv: true, ...o }); }
  veyra() {
    const R = this.R, T = this.T;
    // Sea
    const m = new THREE.ShaderMaterial({ fog: false, uniforms: { t: { value: 0 }, sun: { value: this.sunDir }, sc: { value: col(T.sunC) }, fc: { value: col(T.fog) }, fd: { value: T.fogD }, hor: { value: col(T.hor) }, zen: { value: col(T.zen) } }, vertexShader: 'varying vec3 w;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
      fragmentShader: NOISE + `varying vec3 w;uniform float t,fd;uniform vec3 sun,sc,fc,hor,zen;float hf(vec2 p){return fbm(p*.045+t*.05)*2.2+vn(p*.22-t*.35)*.5+vn(p*.6+t*.7)*.16;}
void main(){vec3 v=normalize(cameraPosition-w);float d=length(cameraPosition-w),e=.35+d*.004;float h=hf(w.xz);vec3 n=normalize(vec3(h-hf(w.xz+vec2(e,0.)),e*2.6,h-hf(w.xz+vec2(0.,e))));float f=.03+.97*pow(1.-max(dot(n,v),0.),5.);vec3 r=reflect(-v,n);vec3 sk=mix(hor,zen,pow(clamp(r.y,0.,1.),.5));
float sh=fbm(w.xz*.012);vec3 c=mix(vec3(.0,.17,.30),vec3(.02,.42,.46),smoothstep(.35,.7,sh));c+=vec3(.05,.22,.2)*max(h-1.4,0.);c=mix(c,sk,f);c+=sc*pow(max(dot(r,sun),0.),260.)*9.;c+=smoothstep(1.92,2.25,h)*.35;float fg=1.-exp(-d*d*fd*fd);gl_FragColor=vec4(mix(c,fc,fg),1.);}` });
    const sea = this.mesh(new THREE.CircleGeometry(4200, 48).rotateX(-PI / 2), m, { recv: false }); sea.position.set(this.cx, .3, this.cz); this.anim.push(t => m.uniforms.t.value = t);
    // Planting: palms by the road, cypress and scrub on the hills
    const palms = [], cyp = [], scrub = [], rk = []; this.along(7, () => 3 + R() * 2.5, (x, z, h, s, i, y) => { if (R() < .45 && this.clear(x, z) > 2.4) palms.push({ x, y: y - .7, z, ry: R() * TAU, s: .85 + R() * .5 }); });
    this.random(2600, 9, 200, (x, z, d) => { const y = this.height(x, z); if (y < 6) return; const k = R(); if (k < .3) cyp.push({ x, y: y - .4, z, s: .8 + R() * 1.1 }); else scrub.push({ x, y, z, ry: R() * 6, s: [1 + R() * 2, .7 + R() * 1.2, 1 + R() * 2], c: col(['#5f7a35', '#788b45', '#8d9350', '#4d6b30'][Math.floor(R() * 4)]) }); });
    this.random(1500, 8, 95, (x, z) => { const y = this.height(x, z); if (y < 5 && y > -7) rk.push({ x, y, z, ry: R() * 6, s: [2 + R() * 5, 2 + R() * 6, 2 + R() * 5] }); });
    const vm = this.mat({ vertexColors: true, roughness: .8, side: 2 }); this.scatter(this.tree('palm'), vm, palms, { cast: true }); this.scatter(this.tree('cypress'), vm, cyp, { cast: true }); this.rockG = this.tree('rock'); this.scatter(this.rockG, this.mat({ roughness: .95 }), scrub, { cast: true }); this.rocks(rk, '#b0906a');
    // White houses with tiled roofs
    const house = (w, h, d, two) => { const L = [box(w, h + 5, d, '#f6efe0', [0, h / 2 - 2.5, 0]), box(w + .7, .25, d + .7, '#e6d9c0', [0, h + .05, 0])], roof = new THREE.ConeGeometry(1, 1, 4, 1).rotateY(PI / 4); L.push(part(roof, '#c4623c', { p: [0, h + 1.1, 0], s: [(w + 1) * .72, 2, (d + 1) * .72] })); for (let i = 0; i < 3; i++) for (const f of [1, -1]) { L.push(box(.95, 1.5, .1, '#2f5d74', [(i - 1) * w * .29, h * .55, f * (d / 2 + .02)]), box(1.15, .12, .2, '#fff', [(i - 1) * w * .29, h * .55 - .82, f * (d / 2 + .05)])); L.push(box(.1, 1.5, .95, '#2f5d74', [f * (w / 2 + .02), h * .55, (i - 1) * d * .29])); } if (two) L.push(box(w * .5, h + 6, d * .7, '#fbe6cf', [w * .68, h / 2 - 1.5, 0]), box(w * .55, .3, d * .75, '#c4623c', [w * .68, h + 1.6, 0])); return merge(L); }, H = [[], [], []];
    const used = []; this.random(1500, 13, 150, (x, z) => { const y = this.height(x, z); if (y < 7 || used.length > 130 || used.some(u => (u[0] - x) ** 2 + (u[1] - z) ** 2 < 330)) return; used.push([x, z]); H[Math.floor(R() * 3)].push({ x, y, z, ry: Math.floor(R() * 8) * PI / 4, s: .9 + R() * .5 }); }); const hm = this.mat({ vertexColors: true, roughness: .85 }); [[8, 5, 7, 0], [9, 8, 8, 1], [12, 4.5, 8, 1]].forEach((a, i) => this.scatter(house(...a), hm, H[i], { cast: true, recv: true }));
    // Sails, and a lighthouse
    const sail = quads([[[0, 1, -2.6], [0, 1, 2]], [[.5, 5, -1.5], [.5, 5, 1]], [[0, 10, -.1], [0, 10, 0]]]), boat = merge([part(sail, '#fff'), box(2, 1, 7, '#f3f3ee', [0, .4, 0]), box(.12, 10, .12, '#8a6a45', [0, 5, .1])]), bs = []; for (let i = 0; i < 46; i++) { const a = R() * TAU, r = 640 + R() * 900, x = this.cx + Math.cos(a) * r, z = this.cz + Math.sin(a) * r; if (this.height(x, z) < 0) bs.push({ x, y: .5, z, ry: R() * TAU, s: 1.3 + R() * 1.8 }); } this.scatter(boat, this.mat({ vertexColors: true, roughness: .7, side: 2 }), bs, { cell: 900 });
    const lh = merge([cyl(2.2, 3.4, 22, 20, '#fbf7ee', [0, 11, 0]), cyl(2.75, 2.95, 4, 20, '#d8432c', [0, 8, 0]), cyl(2.35, 2.55, 4, 20, '#d8432c', [0, 16, 0]), cyl(3.2, 3.2, .5, 20, '#444', [0, 22.2, 0]), cyl(1.6, 1.6, 3, 12, '#fff3c0', [0, 24, 0]), part(new THREE.ConeGeometry(2.2, 2, 16), '#d8432c', { p: [0, 26.4, 0] })]); const p = this.track.main; for (const u of [.31, .84]) { const A = p.at(u * p.n, p.w[0] + 24, {}), m2 = this.mesh(lh, vm, { cast: true }); m2.position.set(A.x, Math.max(2, this.height(A.x, A.z)) - 2, A.z); }
    this.ranges('#7fa8bd', 1500, 2500, 150, 260);
  }
  // Distant silhouettes. Fog does the rest.
  ranges(c, r0, r1, h0, h1) { for (let k = 0; k < 2; k++) { const r = k ? r1 : r0, H = k ? h1 : h0, rows = [[], []], N = 220; for (let i = 0; i <= N; i++) { const a = i / N * TAU, n = fbm(Math.cos(a) * 3.2 + 7 + k * 9, Math.sin(a) * 3.2 + 3, 5), y = Math.max(0, n - .4) * 2.4 * H; rows[0].push([this.cx + Math.cos(a) * r, -30, this.cz + Math.sin(a) * r]); rows[1].push([this.cx + Math.cos(a) * (r + 180), y, this.cz + Math.sin(a) * (r + 180)]); } const cc = col(c).lerp(col(this.T.fog), k ? .75 : .5); this.mesh(quads(rows), new THREE.MeshBasicMaterial({ color: cc, fog: false, side: 2 }), { recv: false }).frustumCulled = false; } }
  skarn() {
    const R = this.R, pines = [], rk = [], tuft = [], p = this.track.main;
    this.random(9000, 5.5, 230, (x, z, d) => { const y = this.height(x, z); if (y > 170 || noise(x * .012, z * .012) < .3) return; const e = 3, s = Math.abs(this.height(x + e, z) - this.height(x - e, z)) + Math.abs(this.height(x, z + e) - this.height(x, z - e)); if (s < 11) pines.push({ x, y: y - .5, z, ry: R() * 6, s: [.9 + R() * .7, 1 + R() * 1.1, .9 + R() * .7] }); }); this.along(5, () => 5 + R() * 9, (x, z, h, s, i, y) => { if (R() < .5 && this.clear(x, z) > 4) pines.push({ x, y: this.height(x, z) - .4, z, ry: R() * 6, s: .8 + R() * .8 }); });
    this.scatter(this.tree('pine'), this.mat({ vertexColors: true, roughness: .9 }), pines, { cast: true, cell: 170 });
    this.random(1500, 5, 150, (x, z) => rk.push({ x, y: this.height(x, z) - .3, z, ry: R() * 6, s: [1 + R() * 3.4, 1 + R() * 3, 1 + R() * 3.4] })); this.rocks(rk, '#8b8177'); this.along(3, () => 2.2 + R() * 5, (x, z, h, s, i, y) => { if (this.clear(x, z) > 1.6) tuft.push({ x, y: y - .5, z, ry: R() * 6, s: [.4 + R() * .9, .35 + R() * .6, .4 + R() * .9], c: col(['#8a7f4a', '#6f7440', '#9a8a58'][Math.floor(R() * 3)]) }); }); this.scatter(this.rockG, this.mat({ roughness: 1 }), tuft);
    const cab = merge([box(8, 4.5, 6.5, '#7a5236', [0, .8, 0]), box(8.2, 1.2, 6.7, '#a9a197', [0, -.6, 0]), part(new THREE.CylinderGeometry(4.9, 4.9, 9.6, 3, 1).rotateX(PI / 2).rotateZ(0), '#4b3327', { p: [0, 4.2, 0], s: [1, .62, 1] }), box(.9, 3, .9, '#8f867b', [2.2, 6, 1]), box(1.2, 1.2, .1, '#ffd48a', [-2, 1.4, 3.3]), box(1.2, 1.2, .1, '#ffd48a', [2, 1.4, 3.3]), box(1.1, 2.1, .1, '#33221a', [0, .7, 3.3])]), cs = []; this.random(900, 12, 90, (x, z) => { if (cs.length < 26 && !cs.some(c => (c.x - x) ** 2 + (c.z - z) ** 2 < 3000)) cs.push({ x, y: this.height(x, z) + .8, z, ry: R() * TAU, s: 1 + R() * .3 }); }); this.scatter(cab, this.mat({ vertexColors: true, roughness: .85 }), cs, { cast: true, recv: true });
    // Cable car line crossing the course
    const a = [this.cx - 260, 150, this.cz + 420], b = [this.cx + 330, 190, this.cz - 40], ln = quads([[a, [a[0], a[1] + .25, a[2]]], [b, [b[0], b[1] + .25, b[2]]]]); this.mesh(ln, new THREE.MeshBasicMaterial({ color: '#2b2b2b', side: 2 }), { recv: false }); const gon = merge([box(2.6, 2.4, 4.2, '#d23b2a', [0, -3.4, 0]), box(2.65, 1, 3.6, '#1a2126', [0, -3.1, 0]), box(.14, 2.6, .14, '#333', [0, -1.1, 0])]), gm = this.mat({ vertexColors: true, roughness: .4 }); for (let i = 0; i < 5; i++) { const g = this.mesh(gon, gm); g.userData.live = true; g.rotation.y = Math.atan2(b[0] - a[0], b[2] - a[2]); this.anim.push(t => { const k = mod(t * .012 + i / 5, 1); g.position.set(lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)); }); }
    this.ranges('#7d86a4', 1500, 2600, 460, 820);
  }
  cirrus() {
    const R = this.R, T = this.T;
    // Cloud deck
    const m = new THREE.ShaderMaterial({ fog: false, uniforms: { t: { value: 0 }, sun: { value: this.sunDir }, fc: { value: col(T.fog) }, a: { value: col('#fff6ee') }, b: { value: col('#c9aeb0') }, sc: { value: col(T.sunC) } }, vertexShader: NOISE + 'varying vec3 w;varying float h;uniform float t;void main(){vec4 p=modelMatrix*vec4(position,1.);h=fbm(p.xz*.0045+t*.004);p.y+=h*62.;w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
      fragmentShader: NOISE + `varying vec3 w;varying float h;uniform float t;uniform vec3 sun,fc,a,b,sc;void main(){float n=fbm(w.xz*.012+t*.01),l=fbm(w.xz*.0045+sun.xz*.12+t*.004),k=clamp((h-l)*4.5+.55+(n-.5)*.8,0.,1.);vec3 c=mix(b,a,k);vec3 v=normalize(w-cameraPosition);c+=sc*pow(max(dot(v,sun),0.),8.)*.35;float d=length(w-cameraPosition);c=mix(c,fc,1.-exp(-d*d*1.1e-7));gl_FragColor=vec4(c,1.);}` }); const g = new THREE.PlaneGeometry(7000, 7000, 150, 150).rotateX(-PI / 2), c = this.mesh(g, m, { recv: false }); c.position.set(this.cx, -18, this.cz); c.frustumCulled = false; this.anim.push(t => m.uniforms.t.value = t);
    // Towers: smooth white forms with window bands
    const tower = f => new THREE.LatheGeometry(Array.from({ length: 25 }, (_, i) => new THREE.Vector2(Math.max(.001, f(i / 24)), i / 24)), 28), shapes = [t => (1 - .55 * t) * (t > .97 ? .35 : 1), t => .62 + .38 * Math.cos(t * 5.2) * (1 - t * .4) - (t > .95 ? .5 : 0), t => t < .5 ? 1 : lerp(1, .02, Math.pow((t - .5) * 2, 1.7)), t => .5 + .5 * Math.sin(PI * clamp(t * 1.02)) * .9 * (t > .985 ? .1 : 1)];
    const tm = this.mat({ color: '#f3f5f4', roughness: .35, envMapIntensity: .9 }); tm.onBeforeCompile = s => { s.vertexShader = 'varying vec3 vB;varying float vA;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvB=vec3(position.x,position.y*length(instanceMatrix[1].xyz),position.z);vA=atan(position.x,position.z);'); s.fragmentShader = 'varying vec3 vB;varying float vA;\n' + NOISE + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
float fy=vB.y/4.6,wf=fwidth(fy);float band=smoothstep(.5-wf,.5+wf,fract(fy))*(1.-smoothstep(.86-wf,.86+wf,fract(fy)));band=mix(band,.34,smoothstep(.3,.9,wf));float blk=step(.12,fract(floor(fy)/14.));band*=blk;float on=smoothstep(.62,.8,vn(vec2(floor(fy)*3.7,vA*3.)));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.07,.2,.25),band*.85);`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.06,band);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(1.,.72,.42)*band*on*.55;'); };
    const L = [[], [], [], []], used = [], pads = []; const add = (x, z, r, h, k) => { if (this.clear(x, z) < r + 7 || used.some(u => (u[0] - x) ** 2 + (u[1] - z) ** 2 < (u[2] + r + 6) ** 2)) return; used.push([x, z, r]); L[k].push({ x, y: -40, z, ry: R() * 6, s: [r, h, r], c: col(['#ffffff', '#f3e7dc', '#dbe9ea', '#f7f1e8'][k]) }); if (R() < .4) pads.push({ x, y: -40 + h * (.35 + R() * .3), z, s: r }); };
    this.along(26, () => 40 + R() * 60, (x, z) => add(x, z, 9 + R() * 9, 110 + R() * R() * 230, Math.floor(R() * 4))); this.random(260, 110, 760, (x, z, d) => add(x, z, 16 + R() * 34, 90 + R() * R() * 560, Math.floor(R() * 4))); shapes.forEach((f, i) => this.scatter(tower(f), tm, L[i], { cast: false, cell: 500 }));
    // Sky gardens ringing some of the towers
    const gd = merge([cyl(1.5, 1.15, .1, 28, '#eef2f2', [0, 0, 0]), part(new THREE.TorusGeometry(1.32, .13, 7, 26).rotateX(PI / 2), '#5f9b57', { p: [0, .08, 0] })]); this.scatter(gd, this.mat({ vertexColors: true, roughness: .7 }), pads.map(q => ({ ...q, s: [q.s, q.s * .9, q.s] })), { cell: 500 });
    // Road pylons and energy rings
    const p = this.track.main, py = [], rg = [], A = {}; for (let i = 6; i < p.n; i += 17) { p.at(i, 0, A); py.push({ x: A.x, y: A.y - 3, z: A.z, ry: p.heading(i) }); } this.scatter(merge([part(new THREE.CylinderGeometry(1.3, 3.4, 130, 14).translate(0, -65, 0), '#e6ebec'), box(12, 1.6, 2.6, '#dfe5e6', [0, -.6, 0])]), this.mat({ vertexColors: true, roughness: .5 }), py);
    for (let i = 24; i < p.n; i += 58) { if (this.tunnels?.some(t => i > t[0] - 14 && i < t[1] + 14) || i > p.n - 16) continue; p.at(i, 0, A); rg.push({ x: A.x, y: A.y + 1.2, z: A.z, ry: p.heading(i) }); } const W = p.w[0] + 2.6; this.scatter(new THREE.TorusGeometry(W, .55, 10, 64), this.mat({ color: '#f4f7f7', roughness: .3 }), rg); this.scatter(new THREE.TorusGeometry(W - .58, .09, 6, 64), new THREE.MeshBasicMaterial({ color: col('#3ff5ea', 2.6) }), rg);
    // Airships
    const hull = new THREE.SphereGeometry(1, 28, 16); hull.scale(9, 9, 34); const ship = merge([part(hull, '#f6f1ea'), box(5, 3, 14, '#33474f', [0, -9.4, 2]), box(.6, 12, 9, '#12a9a4', [0, 5, -29]), box(16, .6, 9, '#12a9a4', [0, 0, -29])]), sm = this.mat({ vertexColors: true, roughness: .45 }); for (let i = 0; i < 5; i++) { const s = this.mesh(ship, sm), r = 420 + i * 130; s.userData.live = true; s.scale.setScalar(.9 + i * .25); this.anim.push(t => { const a = t * .008 * (i % 2 ? 1 : -1) + i * 1.4; s.position.set(this.cx + Math.cos(a) * r, 190 + i * 26, this.cz + Math.sin(a) * r); s.rotation.y = -a + (i % 2 ? PI : 0); }); }
    // Low cloud drifting past the road
    const ct = canvas(256, 128, (x, w, h) => { const Q = rng(9); for (let i = 0; i < 34; i++) { const a = 40 + Q() * 176, b = 44 + Q() * 44, r = 14 + Q() * 30, q = x.createRadialGradient(a, b, 0, a, b, r); q.addColorStop(0, 'rgba(255,250,245,.3)'); q.addColorStop(1, 'rgba(255,250,245,0)'); x.fillStyle = q; x.fillRect(0, 0, w, h); } }), cm = new THREE.SpriteMaterial({ map: ct, transparent: true, depthWrite: false, opacity: .8, fog: true }); for (let i = 0; i < 70; i++) { const u = R() * p.n, s = R() < .5 ? 1 : -1; p.at(u, s * (55 + R() * 130), A); const q = new THREE.Sprite(cm), k = 60 + R() * 110; q.scale.set(k, k * .42, 1); q.position.set(A.x, A.y - 12 - R() * 46, A.z); this.group.add(q); }
  }

  // Things the simulation owns: obstacles and nitro canisters.
  props() {
    const G = this.live = new THREE.Group(); this.scene.add(G); const vm = this.mat({ vertexColors: true, roughness: .6 }), lamp = new THREE.MeshBasicMaterial({ vertexColors: true, color: col('#fff', 2) });
    const geo = { cones: merge([part(new THREE.ConeGeometry(.24, .8, 14), '#ff6a21', { p: [0, .44, 0] }), cyl(.13, .17, .16, 14, '#fff', [0, .5, 0]), box(.6, .06, .6, '#1b1b1b', [0, .03, 0])]), crates: merge([box(1.5, 1.4, 1.5, '#b88450', [0, .7, 0]), box(1.56, .14, 1.56, '#8a5f36', [0, .1, 0]), box(1.56, .14, 1.56, '#8a5f36', [0, 1.33, 0]), box(.9, .8, .9, '#e0a53a', [.1, 1.8, 0], [0, .4, 0])]), rocks: part(this.rockG || this.tree('rock'), '#8d8379', { p: [0, .8, 0], s: 1.75 }), gate: merge([box(3, 3.2, .5, '#f1f5f5', [0, 1.7, 0]), box(2.5, .3, .56, '#111', [0, 2.6, 0]), box(3.3, .3, .8, '#20313a', [0, .15, 0])]) }, tg = [0, 1, 2].map(trafficGeo), tl = [0, 1, 2].map(trafficLamps), gl = box(2.4, .22, .6, '#fff', [0, 1.6, 0]), gm = new THREE.MeshBasicMaterial({ color: col('#ff3d2e', 3) });
    this.obs = this.track.obstacles.map(o => { const g = new THREE.Group(); const add = (q, m, c) => { const x = new THREE.Mesh(q, m); x.castShadow = c; g.add(x); }; if (o.kind === 'traffic') { add(tg[o.type], vm, true); add(tl[o.type], lamp); } else { add(geo[o.kind], vm, true); if (o.kind === 'gate') add(gl, gm); } G.add(g); return g; });
    const can = merge([cyl(.27, .27, .8, 14, '#eafff9', [0, 0, 0]), cyl(.13, .2, .18, 12, '#8fa7a4', [0, .48, 0]), cyl(.285, .285, .2, 14, '#0d3b36', [0, 0, 0])]), cm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .25, emissive: '#26e6c4', emissiveIntensity: .75 }), n = this.track.pickups.length; this.canMesh = new THREE.InstancedMesh(can, cm, n); this.canMesh.frustumCulled = false; const ht = canvas(64, 64, x => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(90,255,220,.9)'); g.addColorStop(.3, 'rgba(60,240,205,.25)'); g.addColorStop(1, 'rgba(40,220,190,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }); this.canGlow = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.4, 2.4).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ map: ht, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), n); this.canGlow.frustumCulled = false; this.canGlow.renderOrder = 3; G.add(this.canMesh, this.canGlow);
  }
  sync(race, t) {
    const A = {}, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new V3(), S = new V3(), Y = new V3(0, 1, 0), obs = race ? race.obs : this.track.obstacles, cans = race ? race.cans : this.track.pickups;
    obs.forEach((o, i) => { const g = this.obs[i]; g.visible = o.alive !== false; if (!g.visible) return; o.path.at(o.u, o.d, A); g.position.set(A.x, A.y, A.z); g.rotation.y = o.path.heading(o.u) + (o.kind === 'rocks' || o.kind === 'crates' ? i * 2.4 : 0); g.rotation.x = -Math.atan(o.path.get(o.path.grade, o.u)) * (o.moving ? 1 : 0); });
    cans.forEach((c, i) => { c.path.at(c.u, c.d, A); const k = c.back ? 0 : c.big ? 1.6 : 1; P.set(A.x, A.y + .95 + Math.sin(t * 3 + i) * .1, A.z); this.canMesh.setMatrixAt(i, M.compose(P, Q.setFromAxisAngle(Y, t * 2.5 + i), S.setScalar(k || .0001))); P.y = A.y + .09; this.canGlow.setMatrixAt(i, M.compose(P, Q.identity(), S)); }); this.canMesh.instanceMatrix.needsUpdate = this.canGlow.instanceMatrix.needsUpdate = true;
  }
  update(t, focus, cam) { this.sky.material.uniforms.t.value = t; for (const f of this.anim) f(t); this.sun.target.position.copy(focus); this.sun.position.copy(focus).addScaledVector(this.sunDir, 220); this.sky.position.copy(cam); }
  inTunnel(u) { return !!this.tunnels?.some(([a, b]) => u > a - 1 && u < b + 1); }
  dispose() { this.scene.traverse(o => { o.geometry?.dispose(); if (o.material && !o.userData.car) { const m = o.material; for (const k of ['map', 'roughnessMap', 'emissiveMap']) m[k]?.dispose?.(); m.dispose(); } }); this.env.dispose(); }
}
