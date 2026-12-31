// Fastest times of the day: the seven AI rivals plus the player's own best.
// Runs entirely in the browser. The date seeds the rivals' times, so every copy of the
// game shows the same board on the same day.
import { RIVALS } from './data.js';
import { S, save } from './save.js';
import { rng } from './util.js';

// Average race time in seconds for each rival, in RIVALS order, measured by simulating
// five races per track and difficulty (Rookie, Pro, Elite).
const PACE = {
  halden: [[90.1, 92.5, 94.4, 94.2, 92.2, 94.7, 92.1], [81.4, 83.7, 87.4, 81.9, 80.0, 85.4, 85.4], [73.4, 76.8, 78.6, 75.4, 74.1, 79.6, 75.8]],
  veyra: [[99.1, 96.2, 101.9, 99.9, 97.9, 100.7, 100.2], [87.8, 89.2, 90.8, 87.3, 86.5, 89.9, 89.3], [80.5, 79.8, 81.0, 80.1, 77.8, 81.5, 79.0]],
  skarn: [[106.7, 107.2, 110.3, 108.3, 104.8, 109.8, 106.5], [97.6, 97.5, 101.0, 97.2, 94.8, 100.6, 100.5], [91.1, 90.5, 93.7, 92.1, 89.2, 94.4, 93.3]],
  cirrus: [[131.2, 132.8, 136.8, 135.2, 132.9, 137.1, 135.2], [121.4, 122.1, 124.8, 123.6, 117.8, 125.9, 121.2], [110.2, 113.2, 116.9, 112.8, 108.8, 114.1, 113.5]]
};
export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const seed = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const mine = () => { if (S.day?.day !== today()) S.day = { day: today(), best: {} }; return S.day.best; };

// A day's best sits between 3.5% quicker and 1% slower than that rival's average.
export const bots = (track, diff, day = today()) => RIVALS.map((r, i) => ({ name: r.name, car: r.car, bot: true, t: Math.round(PACE[track][diff][i] * (.965 + .045 * rng(seed(`${day}|${track}|${diff}|${i}`))()) * 100) / 100 }));
export function submit(track, diff, run) { const b = mine(), k = track + ':' + diff; if (!b[k] || run.t < b[k].t) { b[k] = run; save(); } }
export function list(track, diff) { const L = bots(track, diff), r = mine()[track + ':' + diff]; if (r) L.push({ ...r, name: 'You', me: true }); return L.sort((a, b) => a.t - b.t); }
