/* Pure game rules: time, land grid, wall edges, waves, deadline.
   No three.js and no DOM in this file, so it can be unit tested in Node (see tests/). */

/* ---------- land grid ---------- */
export const CS = 18;               // size of one plot (world units)
export const HALF = CS / 2;
export const COLS = 5, ROWS = 4;    // grid the land can grow into (jungle is north of row 0)
export const START_C = 2, START_R = 0;
export const MAX_PLOTS = 16;        // hard cap so the map and phone performance stay fine
export const BPS = 4;               // blocks per wall segment
export const BLK = CS / BPS;        // length of one wall block

export const cellCX = (c) => (c - 2) * CS - 2;
export const cellCZ = (r) => r * CS + 6;
export const colOf = (x) => Math.floor((x + 11) / CS) + 2;
export const rowOf = (z) => Math.floor((z + 3) / CS);
export const inGrid = (c, r) => c >= 0 && c < COLS && r >= 0 && r < ROWS;
export const cellKey = (c, r) => c + '_' + r;
export const START_KEY = cellKey(START_C, START_R);

export function makeOwned(list) {
  const o = new Uint8Array(COLS * ROWS);
  for (const k of list) {
    const [c, r] = k.split('_').map(Number);
    if (inGrid(c, r)) o[c * ROWS + r] = 1;
  }
  return o;
}
export const ownedAt = (o, c, r) => (inGrid(c, r) ? o[c * ROWS + r] === 1 : false);
export const ownedAtXZ = (o, x, z) => ownedAt(o, colOf(x), rowOf(z));
export const countOwned = (o) => { let n = 0; for (let i = 0; i < o.length; i++) n += o[i]; return n; };

/* neighbouring cells the player may still buy */
export function buyableCells(o) {
  const out = [];
  if (countOwned(o) >= MAX_PLOTS) return out;
  for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) {
    if (ownedAt(o, c, r)) continue;
    if (ownedAt(o, c - 1, r) || ownedAt(o, c + 1, r) || ownedAt(o, c, r - 1) || ownedAt(o, c, r + 1)) out.push([c, r]);
  }
  return out;
}
/* price of the next plot: ~1.6x more each time */
export const plotCost = (ownedCount) => Math.round(100 * Math.pow(1.6, Math.max(0, ownedCount - 1)) / 5) * 5;

/* order in which land is handed out to old saves that already had many houses */
export const GRANT_ORDER = (() => {
  const seen = new Set([START_KEY]), order = [[START_C, START_R]], q = [[START_C, START_R]];
  while (q.length) {
    const [c, r] = q.shift();
    for (const [dc, dr] of [[-1, 0], [1, 0], [0, 1]]) {
      const nc = c + dc, nr = r + dr, k = cellKey(nc, nr);
      if (!inGrid(nc, nr) || seen.has(k)) continue;
      seen.add(k); order.push([nc, nr]); q.push([nc, nr]);
    }
  }
  return order;
})();

/* house plots: the start plot has one (next to the mixer), every other plot has four */
export const SLOTS_START = 1, SLOTS_PER_PLOT = 4;
export const MAX_SLOTS = SLOTS_START + (MAX_PLOTS - 1) * SLOTS_PER_PLOT;
const SLOT_OFF = [[-4.5, -4.5], [4.5, -4.5], [-4.5, 4.5], [4.5, 4.5]];
export function houseSlots(landList) {
  const out = [];
  for (const k of landList) {
    const [c, r] = k.split('_').map(Number);
    if (c === START_C && r === START_R) out.push({ x: cellCX(c) + 4, z: cellCZ(r) });
    else for (const [dx, dz] of SLOT_OFF) out.push({ x: cellCX(c) + dx, z: cellCZ(r) + dz });
  }
  return out;
}
/* slot for house number i (null = no free house plot yet, buy more land) */
export function slotFor(slots, i) {
  if (i < slots.length) return slots[i];
  if (slots.length >= MAX_SLOTS) return slots[i % slots.length];
  return null;
}
/* how many plots an old save needs so all its houses (+ the one in progress) fit */
export const plotsNeededForHouses = (n) => (n <= SLOTS_START ? 1 : Math.min(MAX_PLOTS, 1 + Math.ceil((n - SLOTS_START) / SLOTS_PER_PLOT)));

/* world rectangle that contains all owned land (titans walk round it when a wall is in the way) */
export function landBounds(o, out = {}) {
  let c0 = 99, c1 = -1, r0 = 99, r1 = -1;
  for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) if (o[c * ROWS + r]) { c0 = Math.min(c0, c); c1 = Math.max(c1, c); r0 = Math.min(r0, r); r1 = Math.max(r1, r); }
  out.x0 = cellCX(c0) - HALF; out.x1 = cellCX(c1) + HALF; out.z0 = cellCZ(r0) - HALF; out.z1 = cellCZ(r1) + HALF;
  return out;
}

/* ---------- walls ---------- */
/* Every outer edge of owned land is one segment. wall[key] is a 4-bit mask of the blocks built. */
export function computeEdges(o) {
  const out = [];
  for (let r = 0; r <= ROWS; r++) for (let c = 0; c < COLS; c++) {
    const above = r > 0 && o[c * ROWS + r - 1] === 1, below = r < ROWS && o[c * ROWS + r] === 1;
    if (above === below) continue;
    const x0 = cellCX(c) - HALF, z = r * CS - 3;
    out.push({ key: 'H' + c + '_' + r, ax: 0, line: z, a: x0, b: x0 + CS, mx: x0 + HALF, mz: z, nx: 0, nz: below ? 1 : -1 });
  }
  for (let c = 0; c <= COLS; c++) for (let r = 0; r < ROWS; r++) {
    const left = c > 0 && o[(c - 1) * ROWS + r] === 1, right = c < COLS && o[c * ROWS + r] === 1;
    if (left === right) continue;
    const x = (c - 2) * CS - 11, z0 = r * CS - 3;
    out.push({ key: 'V' + c + '_' + r, ax: 1, line: x, a: z0, b: z0 + CS, mx: x, mz: z0 + HALF, nx: right ? 1 : -1, nz: 0 });
  }
  return out;
}
export const pop4 = (m) => (m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1) + ((m >> 3) & 1);
export const FULL = (1 << BPS) - 1;
export const segMask = (wall, e) => (wall[e.key] | 0) & FULL;

export function wallStats(edges, wall) {
  let done = 0, blocks = 0;
  for (let i = 0; i < edges.length; i++) {
    const m = segMask(wall, edges[i]);
    blocks += pop4(m); if (m === FULL) done++;
  }
  return { segs: edges.length, done, blocks, totalBlocks: edges.length * BPS };
}
export const wallComplete = (edges, wall) => { for (let i = 0; i < edges.length; i++) if (segMask(wall, edges[i]) !== FULL) return false; return true; };

/* world position of block k of an edge (centre) */
export function blockPos(e, k, out) {
  const u = e.a + (k + 0.5) * BLK;
  if (e.ax === 0) { out.x = u; out.z = e.line; } else { out.x = e.line; out.z = u; }
  return out;
}
/* centre of the part of a segment that is still open (gap titans walk through) */
export function gapPoint(e, mask, out) {
  let sum = 0, n = 0;
  for (let k = 0; k < BPS; k++) if (!((mask >> k) & 1)) { sum += e.a + (k + 0.5) * BLK; n++; }
  const u = n ? sum / n : (e.a + e.b) / 2;
  if (e.ax === 0) { out.x = u; out.z = e.line; } else { out.x = e.line; out.z = u; }
  return out;
}
/* closest unbuilt block slot to (px,pz): writes {edge, k, d2} into out; returns false if none */
const _bp = { x: 0, z: 0 };
export function nearestSlot(edges, wall, px, pz, out) {
  let best = Infinity, be = -1, bk = -1;
  for (let i = 0; i < edges.length; i++) {
    const m = segMask(wall, edges[i]); if (m === FULL) continue;
    for (let k = 0; k < BPS; k++) {
      if ((m >> k) & 1) continue;
      blockPos(edges[i], k, _bp);
      const d2 = (_bp.x - px) ** 2 + (_bp.z - pz) ** 2;
      if (d2 < best) { best = d2; be = i; bk = k; }
    }
  }
  out.edge = be; out.k = bk; out.d2 = best;
  return be >= 0;
}
/* collision rectangles (already grown by a titan's radius) for every built block */
export const TITAN_R = 1.3, WALL_T = 0.5;
export function buildRects(edges, wall, rects) {
  let n = 0;
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i], m = segMask(wall, e);
    for (let k = 0; k < BPS; k++) {
      if (!((m >> k) & 1)) continue;
      blockPos(e, k, _bp);
      const hx = (e.ax === 0 ? BLK / 2 : WALL_T) + TITAN_R, hz = (e.ax === 0 ? WALL_T : BLK / 2) + TITAN_R;
      rects[n * 4] = _bp.x - hx; rects[n * 4 + 1] = _bp.x + hx; rects[n * 4 + 2] = _bp.z - hz; rects[n * 4 + 3] = _bp.z + hz; n++;
    }
  }
  return n;
}
/* when land is bought, edges that became interior are removed: return their blocks so no work is lost */
export function dropInteriorWalls(edges, wall) {
  const live = new Set(edges.map((e) => e.key));
  let blocks = 0;
  for (const k of Object.keys(wall)) if (!live.has(k)) { blocks += pop4(wall[k] | 0); delete wall[k]; }
  return blocks;
}

/* ---------- time ---------- */
export const DAY_LEN = 120;         // real seconds per game day
export const HOUR_LEN = 5;          // real seconds per game hour (24 x 5 = 120)
export const DAYS = 15;
export const CYCLE_LEN = DAY_LEN * DAYS;
export const dayOf = (time) => Math.min(DAYS, Math.floor(time / DAY_LEN) + 1);
export const daysLeft = (time) => Math.max(0, Math.ceil((CYCLE_LEN - time) / DAY_LEN));
export const hourOf = (time) => (((time % DAY_LEN) / HOUR_LEN) + 6) % 24;   // each day starts at 06:00
export const dayFrac = (time) => (time % DAY_LEN) / DAY_LEN;
/* 0 = full day, 1 = full night (smooth dusk and dawn) */
export function nightFactor(h) {
  if (h >= 7 && h <= 17) return 0;
  if (h >= 19 || h <= 5) return 1;
  if (h > 17) return (h - 17) / 2;
  return (7 - h) / 2;
}
export const isDayHour = (h) => h >= 6 && h < 18;
export const WARN_DAYS = [10, 13, 14];

/* ---------- waves ---------- */
export const WAVE_EVERY = 300;      // real seconds between waves
export const WAVE_WARN = 8;         // warning seconds before titans appear
export const WAVE_LEN = 90;         // seconds titans stay
export const makeWave = () => ({ phase: 'idle', left: 0 });
/* advances S.nextWave and returns 'warn' | 'spawn' | 'end' | null */
export function tickWave(S, ws, dt) {
  S.nextWave -= dt;
  if (ws.phase === 'active') { ws.left -= dt; if (ws.left <= 0) { ws.phase = 'idle'; return 'end'; } return null; }
  if (ws.phase === 'idle' && S.nextWave <= WAVE_WARN) { ws.phase = 'warn'; return 'warn'; }
  if (ws.phase === 'warn' && S.nextWave <= 0) { ws.phase = 'active'; ws.left = WAVE_LEN; S.nextWave += WAVE_EVERY; return 'spawn'; }
  return null;
}
/* titans in a wave: 1-2, plus more as days and cycles pass */
export function waveSize(S, rnd) {
  const extra = Math.floor(S.time / (DAY_LEN * 5)) + S.cycle + (S.hardWave ? 1 : 0);
  return Math.min(6, 1 + (rnd() < 0.5 ? 1 : 0) + extra);
}

/* ---------- deadline ---------- */
export const WALL_TIERS = [
  { name: 'Wood', cost: 0, pound: 14 },
  { name: 'Stone', cost: 400, pound: 26 },
  { name: 'Reinforced', cost: 1200, pound: 50 },
];
export const deadlineBonus = (cycle) => 500 + 300 * cycle;

/* ---------- save defaults + migration ---------- */
export const SAVE_VERSION = 9;
export const DEF = {
  v: SAVE_VERSION,
  coins: 0, house: 0, pieces: 0, sfx: true, music: true, tut: 0,
  vol: 150, arrow: true, ach: {},
  stats: { graut: 0, sand: 0, brick: 0, lucky: 0, mortar: 0, blocks: 0, houses: 0,
    walls: 0, wallBlocks: 0, plots: 0, deaths: 0, waves: 0, deadlines: 0, fullWalls: 0 },
  up: { axe: 0, cap: 0, speed: 0, mixer: 0, reach: 0 },
  inv: { graut: 0, sand: 0, brick: 0, mortar: 0 },
  mixer: { g: 0, s: 0, out: 0 },
  // v9
  land: [START_KEY], wall: {}, wallTier: 0, tierUnlock: 0,
  time: 0, cycle: 0, nextWave: WAVE_EVERY, hardWave: false, breach: false, warned: {},
};
const clone = (o) => JSON.parse(JSON.stringify(o));
/* merge a saved game over the defaults. Old (v8 and earlier) saves keep everything and get the new fields. */
export function loadSave(raw) {
  raw = raw && typeof raw === 'object' ? raw : {};
  const S = { ...clone(DEF), ...raw };
  for (const k of ['up', 'inv', 'mixer', 'stats']) S[k] = { ...DEF[k], ...(raw[k] || {}) };
  S.ach = { ...(raw.ach || {}) };
  S.wall = { ...(raw.wall || {}) };
  S.warned = { ...(raw.warned || {}) };
  if (!Array.isArray(raw.land) || !raw.land.length) {
    // pre-v9 save: hand out enough land for every house the player already built
    const n = plotsNeededForHouses(S.house + (S.pieces > 0 ? 1 : 0));
    S.land = GRANT_ORDER.slice(0, n).map(([c, r]) => cellKey(c, r));
  } else S.land = raw.land.filter((k) => /^\d+_\d+$/.test(k));
  if (!S.land.includes(START_KEY)) S.land.unshift(START_KEY);
  S.wallTier = Math.max(0, Math.min(2, S.wallTier | 0));
  S.tierUnlock = Math.max(S.wallTier, Math.min(2, S.tierUnlock | 0));
  if (!(S.time >= 0)) S.time = 0;
  if (!(S.nextWave > 0)) S.nextWave = WAVE_EVERY;
  S.v = SAVE_VERSION;
  return S;
}
