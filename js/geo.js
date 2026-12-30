// Geometry helpers: every part is non-indexed with position, normal and colour,
// so many parts can be merged into one draw call.
import * as THREE from 'three';
const C = new THREE.Color(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3();
export function part(geo, color = '#fff', o = {}) {
  geo = geo.index ? geo.toNonIndexed() : geo.clone(); for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal') geo.deleteAttribute(k);
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const n = geo.attributes.position.count, c = new Float32Array(n * 3); C.set(color); for (let i = 0; i < n; i++) C.toArray(c, i * 3); geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const s = o.s ?? 1; geo.applyMatrix4(M.compose(V.set(...(o.p || [0, 0, 0])), Q.setFromEuler(E.set(...(o.r || [0, 0, 0]))), Array.isArray(s) ? S.set(...s) : S.setScalar(s))); return geo;
}
export const box = (w, h, d, color, p, r) => part(new THREE.BoxGeometry(w, h, d), color, { p, r });
export const cyl = (a, b, h, seg, color, p, r) => part(new THREE.CylinderGeometry(a, b, h, seg), color, { p, r });
export function merge(list) {
  list = list.filter(Boolean); const g = new THREE.BufferGeometry();
  for (const [k, sz] of [['position', 3], ['normal', 3], ['color', 3]]) { let n = 0; for (const x of list) n += x.attributes[k].array.length; const a = new Float32Array(n); let o = 0; for (const x of list) { a.set(x.attributes[k].array, o); o += x.attributes[k].array.length; } g.setAttribute(k, new THREE.BufferAttribute(a, sz)); }
  return g;
}
// Smooth normals, except across edges sharper than the angle.
export function crease(geo, deg = 32) {
  geo = geo.index ? geo.toNonIndexed() : geo; const p = geo.attributes.position.array, n = p.length / 9, F = [], map = new Map(), cos = Math.cos(deg * Math.PI / 180), N = new Float32Array(p.length);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), key = i => Math.round(p[i] * 2000) + '_' + Math.round(p[i + 1] * 2000) + '_' + Math.round(p[i + 2] * 2000);
  for (let i = 0; i < n; i++) { const o = i * 9; a.fromArray(p, o); b.fromArray(p, o + 3); c.fromArray(p, o + 6); b.sub(a); c.sub(a); const f = b.clone().cross(c); f.u = f.clone().normalize(); F.push(f); for (let k = 0; k < 3; k++) { const q = key(o + k * 3); if (!map.has(q)) map.set(q, []); map.get(q).push(i); } }
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const o = i * 9 + k * 3; a.set(0, 0, 0); for (const j of map.get(key(o))) if (F[j].u.dot(F[i].u) > cos) a.add(F[j]); a.normalize().toArray(N, o); }
  geo.setAttribute('normal', new THREE.BufferAttribute(N, 3)); return geo;
}
export function quads(rows, close = false) { // rows of equal-length point lists -> surface
  const pos = [], idx = [], w = rows[0].length; for (const r of rows) for (const q of r) pos.push(q[0], q[1], q[2]);
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < w - (close ? 0 : 1); j++) { const a = i * w + j, b = i * w + (j + 1) % w, c = a + w, d = b + w; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
