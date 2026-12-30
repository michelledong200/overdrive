// Content: cars, tracks, rivals, difficulty and prices. Tuning lives here.
export const CARS = [
  { id: 'tarn', name: 'Tarn 180', tag: 'Compact coupe', price: 0, top: 73, acc: 19, grip: 35, nitro: 1.0, color: '#ff4b2b',
    shape: { len: 4.2, W: .95, roof: 1.27, nose: .52, hood: .74, deck: .88, cab: [-1.55, 1.0], peak: -.35, wheel: .33, base: 1.28, wing: 0, spokes: 5, lamp: 0 } },
  { id: 'halberd', name: 'Brandt Halberd', tag: 'Muscle', price: 9000, top: 77, acc: 24, grip: 33, nitro: 1.0, color: '#f2b21b',
    shape: { len: 4.75, W: 1.0, roof: 1.25, nose: .66, hood: .86, deck: .9, cab: [-1.5, .55], peak: -.5, wheel: .37, base: 1.45, wing: 1, spokes: 5, lamp: 1 } },
  { id: 'vireo', name: 'Ostra Vireo', tag: 'Lightweight', price: 20000, top: 79, acc: 22.5, grip: 43, nitro: 1.05, color: '#19a974',
    shape: { len: 4.05, W: .96, roof: 1.08, nose: .4, hood: .6, deck: .8, cab: [-1.2, 1.05], peak: -.05, wheel: .33, base: 1.25, wing: 2, spokes: 7, lamp: 2 } },
  { id: 'nightjar', name: 'Sable Nightjar', tag: 'Grand tourer', price: 36000, top: 87, acc: 23, grip: 38, nitro: 1.1, color: '#24408e',
    shape: { len: 4.7, W: 1.01, roof: 1.17, nose: .5, hood: .76, deck: .84, cab: [-1.65, .75], peak: -.4, wheel: .37, base: 1.42, wing: 0, spokes: 10, lamp: 0 } },
  { id: 'zephyr', name: 'Keiro Zephyr 9', tag: 'Hypercar', price: 62000, top: 92, acc: 26.5, grip: 42, nitro: 1.15, color: '#e8edf0',
    shape: { len: 4.6, W: 1.03, roof: 1.06, nose: .36, hood: .58, deck: .8, cab: [-1.35, 1.2], peak: .1, wheel: .36, base: 1.38, wing: 2, spokes: 6, lamp: 2 } },
  { id: 'perihelion', name: 'Axiom Perihelion', tag: 'Prototype', price: 98000, top: 98, acc: 29, grip: 45, nitro: 1.25, color: '#8a1538',
    shape: { len: 4.85, W: 1.05, roof: 1.0, nose: .3, hood: .5, deck: .74, cab: [-1.1, 1.3], peak: .25, wheel: .38, base: 1.48, wing: 3, spokes: 3, lamp: 3 } }
];
export const PAINTS = ['#ff4b2b', '#f2b21b', '#19a974', '#24408e', '#e8edf0', '#8a1538', '#101418', '#1fb6d1', '#ff7eb0', '#7c8a94'];

export const UPGRADES = [
  { id: 'top', name: 'Top speed', per: .018 }, { id: 'acc', name: 'Acceleration', per: .035 },
  { id: 'grip', name: 'Handling', per: .03 }, { id: 'nitro', name: 'Nitro', per: .05 }
];
export const MAX_LEVEL = 5;
export const upgradeCost = (car, lvl) => Math.round((700 + car.price * .035) * Math.pow(1.45, lvl) / 50) * 50;
export function stats(car, up = {}) {
  const o = {}; for (const u of UPGRADES) o[u.id] = car[u.id] * (1 + u.per * (up[u.id] || 0));
  o.rating = Math.round(((o.top - 60) * 9 + (o.acc - 12) * 9 + (o.grip - 25) * 6 + (o.nitro - .8) * 200) * 1.1); return o;
}

export const TRACKS = [
  { id: 'halden', name: 'Port Halden', kind: 'Urban streets', time: 'Night, after rain', stars: 0, laps: 2, seed: 11, width: 10, start: .34,
    blurb: 'Square corners, wet asphalt and a freight yard you can cut through.',
    poly: [[0, 0, -270, 85], [0, 0, 300, 70], [215, 6, 380, 90], [215, 12, 590, 70], [580, 14, 590, 105], [650, 8, 230, 110], [440, 3, 110, 62], [440, 0, -110, 62], [670, 0, -240, 78], [560, 0, -450, 95], [190, 0, -450, 90]],
    cuts: [{ from: .475, to: .675, side: 1, pull: .3, ramp: .45 }, { from: .265, to: .405, side: -1, pull: .3 }],
    ramps: [{ at: .115, d: -4, w: 2.8 }, { at: .735, d: 3.5, w: 2.8, roll: 1 }, { at: .925, d: 4, w: 2.8 }],
    obstacles: [{ kind: 'traffic', every: 120, first: 110, v: 19 }, { kind: 'cones', every: 230, first: 170 }], tunnels: [[.545, .595]] },
  { id: 'veyra', name: 'Costa Veyra', kind: 'Coastal road', time: 'Clear morning', stars: 2, laps: 2, seed: 23, width: 10, start: .3,
    blurb: 'Fast sweepers over open water. The cliff road is shorter, if you clear the gap.',
    poly: [[0, 15, -300, 150], [-40, 17, 150, 160], [110, 27, 450, 130], [30, 25, 710, 110], [260, 16, 900, 115], [530, 28, 800, 125], [600, 38, 520, 120], [820, 24, 350, 125], [770, 13, 30, 135], [530, 19, -60, 95], [560, 27, -350, 125], [300, 17, -520, 140]],
    cuts: [{ from: .63, to: .80, side: 1, pull: .3, gap: [.5, .565] }, { from: .085, to: .26, side: 1, pull: .3, ramp: .45, roll: 1 }],
    ramps: [{ at: .035, d: 4, w: 2.8 }, { at: .455, d: -4, w: 2.8, roll: -1 }, { at: .90, d: 0, w: 3.2 }],
    obstacles: [{ kind: 'traffic', every: 135, first: 100, v: 21 }, { kind: 'crates', every: 280, first: 200, r: .9 }], tunnels: [[.355, .40]] },
  { id: 'skarn', name: 'Skarn Pass', kind: 'Mountain highway', time: 'Late sun', stars: 4, laps: 2, seed: 37, width: 9.5, start: .3,
    blurb: 'Ninety metres of climb, tight hairpins and fallen rock. Drift or lose.',
    poly: [[0, 20, -250, 105], [0, 26, 190, 90], [-170, 42, 370, 85], [-90, 62, 610, 88], [190, 82, 690, 90], [340, 98, 520, 62], [215, 106, 340, 62], [430, 98, 215, 72], [630, 80, 360, 82], [780, 58, 170, 90], [640, 40, -50, 72], [400, 32, 0, 72], [270, 26, -210, 72], [420, 21, -420, 82], [180, 17, -560, 105]],
    cuts: [{ from: .345, to: .485, side: 1, pull: .3, gap: [.5, .59] }, { from: .715, to: .815, side: 1, pull: .3, ramp: .45 }],
    ramps: [{ at: .055, d: 3.5, w: 2.8 }, { at: .575, d: -3.5, w: 2.8, roll: 1 }, { at: .95, d: -3, w: 2.8, roll: -1 }],
    obstacles: [{ kind: 'rocks', every: 125, first: 140, r: 1.4 }, { kind: 'traffic', every: 260, first: 220, v: 18 }], tunnels: [[.225, .27], [.655, .69]] },
  { id: 'cirrus', name: 'Cirrus Array', kind: 'Future city', time: 'First light', stars: 7, laps: 3, seed: 51, width: 11, start: .32,
    blurb: 'A white city above the cloud deck. Banked, very fast, and the barriers move.',
    poly: [[0, 100, -300, 135], [0, 100, 300, 135], [280, 114, 480, 125], [265, 126, 740, 105], [540, 122, 830, 120], [745, 106, 610, 135], [560, 96, 370, 98], [700, 90, 100, 105], [545, 98, -170, 120], [665, 108, -410, 100], [370, 112, -560, 120], [130, 104, -470, 110]],
    cuts: [{ from: .425, to: .57, side: 1, pull: .3, gap: [.5, .575] }, { from: .60, to: .735, side: 1, pull: .3, ramp: .4, roll: 1 }],
    ramps: [{ at: .09, d: 0, w: 4, len: 18, h: 3 }, { at: .345, d: -4, w: 2.8, roll: 1 }, { at: .775, d: 4, w: 2.8 }, { at: .92, d: 0, w: 4, len: 18, h: 3, roll: -1 }],
    obstacles: [{ kind: 'gate', every: 118, first: 120 }], tunnels: [[.235, .285]] }
];

// Rival performance is fixed per track and difficulty; it does not scale to the player.
export const DIFFICULTY = [
  { id: 'rookie', name: 'Rookie', perf: -.1, skill: .3, pay: 1 },
  { id: 'pro', name: 'Pro', perf: .24, skill: .55, pay: 1.6 },
  { id: 'elite', name: 'Elite', perf: .58, skill: .8, pay: 2.4 }
];
export const TRACK_PERF = [0, .07, .2, .4];
export const RIVALS = [
  { name: 'Imre Kask', style: 'aggressive', skill: .1, car: 1 }, { name: 'Dela Quist', style: 'balanced', skill: .08, car: 3 },
  { name: 'Noor Avani', style: 'defensive', skill: .04, car: 2 }, { name: 'Teo Marsh', style: 'balanced', skill: 0, car: 0 },
  { name: 'Yuna Brandvold', style: 'aggressive', skill: -.04, car: 4 }, { name: 'Cato Lindqvist', style: 'defensive', skill: -.08, car: 5 },
  { name: 'Pilar Osei', style: 'balanced', skill: -.12, car: 2 }
];
export const PAY = [5000, 3600, 2700, 2000, 1500, 1200, 1000, 800];
export const starsFor = pos => pos === 1 ? 3 : pos === 2 ? 2 : pos === 3 ? 1 : 0;
