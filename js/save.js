// Progress lives in this browser only. If storage is blocked the game still runs.
import { CARS, TRACKS, starsFor } from './data.js';
const KEY = 'overdrive.v1', fresh = () => ({ credits: 1500, sel: 'tarn', cars: { tarn: { up: {}, paint: CARS[0].color } }, best: {}, times: {}, races: 0, track: 0, diff: 0, set: { assist: .5, qual: 'auto', auto: false, sfx: .8, mus: .5 } });
export const S = fresh();
try { const o = JSON.parse(localStorage.getItem(KEY) || localStorage.getItem('overtide.v1') /* saves from the old name */ || 'null'); if (o) { Object.assign(S, o); S.set = { ...fresh().set, ...o.set }; } } catch { }
if (!S.cars[S.sel]) S.sel = 'tarn';
export const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { } };
export const stars = () => { let n = 0; for (const t of TRACKS) for (const d of [0, 1, 2]) n += starsFor(S.best[t.id]?.[d] || 9); return n; };
export const trackStars = t => [0, 1, 2].reduce((n, d) => n + starsFor(S.best[t.id]?.[d] || 9), 0);
