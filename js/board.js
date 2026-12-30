// Fastest players today. Each player owns one shared document holding their best time
// per track for the current day. Without shared storage (a plain web host, or signed out)
// the board still works, with only this browser's own times.
import { CARS, TRACKS } from './data.js';
import { S, save } from './save.js';

export const ZONE = 'America/Los_Angeles';   // one clock for everyone, so all players share a reset
export const today = () => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()).map(x => [x.type, x.value])); return `${p.year}-${p.month}-${p.day}`; };
const okRun = r => r && Number.isFinite(r.t) && r.t > 20 && r.t < 900 && CARS[r.car] && [0, 1, 2].includes(r.diff);
const B = { state: 'wait', db: null, user: null, me: null, rows: new Map(), names: {}, day: '', stop: null, busy: false, again: false };
const subs = new Set(), tell = () => subs.forEach(f => f());
export const onBoard = f => { subs.add(f); return () => subs.delete(f); };

function mine() { if (S.day?.day !== today()) S.day = { day: today(), best: {} }; return S.day.best; }
const faster = (a, b) => !okRun(b) ? a : !okRun(a) ? b : a.t <= b.t ? a : b;

function listen() {
  if (!B.db || B.day === today()) return; B.stop?.(); B.day = today(); B.rows = new Map(); let timer = setTimeout(() => { if (B.state === 'wait') { B.state = 'slow'; tell(); } }, 10000);
  B.stop = B.db.collection('scores').where('day', '==', B.day).limit(500).onSnapshot(async s => {
    B.rows = new Map(s.docs.map(d => [d.id, d.data()?.best || {}])); if (!s.metadata.fromCache) { clearTimeout(timer); if (B.state !== 'readonly') B.state = 'live'; } tell();
    const ids = [...B.rows.keys()].filter(i => !(i in B.names)); if (ids.length && B.user) { const p = await B.user.profiles(ids); for (const i of ids) B.names[i] = p[i]?.name || ''; tell(); }
  }, () => { clearTimeout(timer); B.state = 'local'; B.day = ''; tell(); });
}
export async function startBoard() {
  try { B.db = await globalThis.claude?.use?.('db') || null; B.user = B.db ? await claude.use('user') : null; B.me = await B.user?.id() || null; } catch { B.db = null; }
  if (!B.db) { B.state = 'local'; tell(); return; } listen(); push();
}
// One write at a time, and only when a time actually improves.
async function push() {
  if (!B.db || !B.me || B.state === 'readonly') return; if (B.busy) { B.again = true; return; } B.busy = true;
  try {
    const best = mine(); if (Object.keys(best).length) {
      const doc = B.db.doc('scores/' + B.me); let snap = await doc.get(); for (let i = 0; i < 4 && snap.metadata.fromCache; i++) { await new Promise(r => setTimeout(r, 1500)); snap = await doc.get(); }
      if (!snap.metadata.fromCache) { const old = snap.exists ? snap.data() : null, had = old?.day === today() ? old.best || {} : {}, next = {}; let better = false; for (const t of TRACKS) { const r = faster(best[t.id], had[t.id]); if (okRun(r)) next[t.id] = { t: r.t, car: r.car, diff: r.diff }; if (okRun(r) && r.t !== had[t.id]?.t) better = true; } if (better) await doc.set({ day: today(), best: next }); }
    }
  } catch (e) { if (e?.code === 'invalid_argument') { B.state = 'readonly'; tell(); } } finally { B.busy = false; if (B.again) { B.again = false; push(); } }
}
export function submit(track, run) { const b = mine(), old = b[track]; if (!okRun(run)) return; if (!okRun(old) || run.t < old.t) { b[track] = run; save(); } listen(); push(); tell(); }

export function list(track) {
  listen(); const out = []; for (const [id, best] of B.rows) if (id !== B.me && okRun(best[track])) out.push({ ...best[track], name: B.names[id] || 'Player' });
  const r = faster(mine()[track], B.me ? B.rows.get(B.me)?.[track] : null); if (okRun(r)) out.push({ ...r, name: 'You', me: true }); return out.sort((a, b) => a.t - b.t);
}
export const note = () => ({ wait: 'Loading today’s times.', slow: 'Today’s shared times can’t be reached yet, so this may be out of date.', live: 'Resets at midnight Pacific.', readonly: 'You can see this board but not post to it. Ask the owner for Contributor access. Resets at midnight Pacific.', local: 'Only your own times show here, because this copy has no shared leaderboard. Resets at midnight Pacific.' })[B.state];
