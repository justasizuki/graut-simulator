/* Titan behaviour. Pure maths (no three.js, no DOM) and no allocations while stepping,
   so it is safe in the render loop and easy to test in Node. */
import { BPS, FULL, segMask, gapPoint, ownedAtXZ } from './logic.js';

export const WANDERER = 0, HUNTER = 1, BREAKER = 2;
export const TYPES = [
  { name: 'Wanderer', speed: 1.9, see: 0 },
  { name: 'Hunter', speed: 2.7, see: 26 },
  { name: 'Breaker', speed: 2.1, see: 0 },
];
export const MAX_TITANS = 8;
export const TOUCH_R = 2.1;           // a titan's foot reach: touching the player inside this kills
export const GAP_R = 6;               // a titan this close to an open edge walks in and hunts
export const BOUND = { x0: -90, x1: 90, z0: -92, z1: 88 };

export function makeTitan() {
  return { alive: false, x: 0, z: 0, ry: 0, type: 0, speed: 2, hunt: false, chase: false, leaving: false, fade: 0,
    gx: 0, gz: 0, ox: 0, oz: 0, gd: 0, hasGap: false, goalT: 0, gapT: 0, wx: 0, wz: 0, phase: 0, step: 0, seg: -1, blocked: false,
    pound: 0, hit: false, stomp: false, age: 0, pushing: false, stuck: 0, way: false, wayX: 0, wayZ: 0, wayT: 0 };
}
export function resetTitan(t, type, x, z, hunt, speedMul) {
  t.alive = true; t.x = x; t.z = z; t.ry = 0; t.type = type; t.speed = TYPES[type].speed * speedMul;
  t.hunt = hunt; t.chase = false; t.leaving = false; t.fade = 0; t.goalT = 0; t.gapT = 0; t.wx = x; t.wz = z;
  t.phase = 0; t.step = 0; t.seg = -1; t.blocked = false; t.pound = 0; t.hit = false; t.stomp = false; t.age = 0;
  t.stuck = 0; t.way = false; t.wayT = 0; t.hasGap = false; t.gd = 0;
  return t;
}

/* World the titans see. Filled by the game; tests fill it by hand. */
export function makeWorld() {
  return { px: 0, pz: 0, owned: null, edges: [], wall: {}, rects: new Float32Array(4 * 4 * 60), nRects: 0, bb: null, poundTime: 14, tier: 0, rnd: Math.random };
}

const _g = { x: 0, z: 0 };
function inRects(W, x, z) {
  const r = W.rects;
  for (let i = 0, n = W.nRects * 4; i < n; i += 4) if (x > r[i] && x < r[i + 1] && z > r[i + 2] && z < r[i + 3]) return true;
  return false;
}

function pickDetour(t, W, gx, gz) {
  const b = W.bb, m = 5; let best = Infinity;
  for (let i = 0; i < 4; i++) {
    const cx = i & 1 ? b.x1 + m : b.x0 - m, cz = i & 2 ? b.z1 + m : b.z0 - m;
    const s = Math.hypot(cx - t.x, cz - t.z) + Math.hypot(gx - cx, gz - cz);
    if (s < best) { best = s; t.wayX = cx; t.wayZ = cz; }
  }
  t.way = true; t.wayT = 0; t.stuck = 0;
}

/* how weak is a segment? (lower = more attractive to a Breaker) */
function segScore(W, e) {
  const m = segMask(W.wall, e);
  if (m === FULL) return 10 + W.tier * 10;
  let n = 0; for (let k = 0; k < BPS; k++) n += (m >> k) & 1;
  return n; // open edges are 0..3: always weaker than any complete wall
}

function pickBreakerTarget(t, W) {
  let best = Infinity, bi = -1;
  for (let i = 0; i < W.edges.length; i++) {
    const e = W.edges[i];
    const d = Math.hypot(e.mx - t.x, e.mz - t.z);
    const s = segScore(W, e) + d * 0.02;
    if (s < best) { best = s; bi = i; }
  }
  t.seg = bi;
}

/* find the open edge gap that is cheapest to reach (titan -> gap -> player) */
function pickGap(t, W) {
  let best = Infinity, found = false;
  for (let i = 0; i < W.edges.length; i++) {
    const e = W.edges[i], m = segMask(W.wall, e);
    if (m === FULL) continue;
    gapPoint(e, m, _g);
    const d1 = Math.hypot(_g.x - t.x, _g.z - t.z), d = d1 + Math.hypot(_g.x - W.px, _g.z - W.pz);
    if (d < best) { best = d; t.gx = _g.x + e.nx * 3; t.gz = _g.z + e.nz * 3; t.ox = _g.x - e.nx * 5; t.oz = _g.z - e.nz * 5; t.gd = d1; found = true; }  // aim a little inside the opening
  }
  return found;
}

export function stepTitan(t, dt, W) {
  t.stomp = false; t.hit = false; t.age += dt;
  if (t.leaving) { t.fade += dt; return; }
  const dpx = W.px - t.x, dpz = W.pz - t.z, dPlayer = Math.hypot(dpx, dpz);
  const inZone = ownedAtXZ(W.owned, t.x, t.z), pIn = ownedAtXZ(W.owned, W.px, W.pz);

  // 1) any titan that reaches an open edge walks in and hunts for the rest of the wave
  t.gapT -= dt;
  let haveGap = false;
  if (t.gapT <= 0) {
    t.gapT = 0.35; t.hasGap = pickGap(t, W);
    if (t.hasGap && !t.hunt && !inZone && t.gd < GAP_R) t.hunt = true;
  }
  haveGap = t.hasGap === true;

  // 2) Hunters notice the player inside their sight radius
  if (t.type === HUNTER && !t.hunt) {
    const see = TYPES[HUNTER].see;
    t.chase = dPlayer < (t.chase ? see * 1.3 : see);
  }

  // 3) pick a goal
  let gx, gz; t.pushing = false;
  if (t.hunt || t.chase) {
    if (!inZone && pIn && haveGap) {                   // player is behind walls: line up outside the opening, then go through it
      if (t.gd > 8) { gx = t.ox; gz = t.oz; } else { gx = t.gx; gz = t.gz; }
    }
    else { gx = W.px; gz = W.pz; }
  } else if (t.type === BREAKER) {
    t.goalT -= dt;
    if (t.goalT <= 0 || t.seg < 0 || t.seg >= W.edges.length) { t.goalT = 1.5; pickBreakerTarget(t, W); }
    if (t.seg >= 0) {
      const e = W.edges[t.seg], m = segMask(W.wall, e);
      if (m === FULL) { gx = e.mx + e.nx * 2; gz = e.mz + e.nz * 2; t.pushing = Math.hypot(t.x - e.mx, t.z - e.mz) < 12; }  // push into the wall from outside
      else { gapPoint(e, m, _g); gx = _g.x; gz = _g.z; }
    } else { gx = 0; gz = 20; }
  } else {
    t.goalT -= dt;
    const dw = Math.hypot(t.wx - t.x, t.wz - t.z);
    if (t.goalT <= 0 || dw < 3) {
      t.goalT = 10 + W.rnd() * 10;
      t.wx = -60 + W.rnd() * 120; t.wz = -75 + W.rnd() * 120;
    }
    gx = t.wx; gz = t.wz;
  }

  // 4) walk (slow, heavy) and slide along built wall blocks
  if (t.way) {                                   // going round the land to get past a wall
    t.wayT += dt;
    if (Math.hypot(t.wayX - t.x, t.wayZ - t.z) < 3.5 || t.wayT > 14) { t.way = false; t.stuck = 0; }
    else { gx = t.wayX; gz = t.wayZ; }
  }
  const dx = gx - t.x, dz = gz - t.z, d = Math.hypot(dx, dz);
  t.blocked = false;
  if (d > 0.05) {
    const stepLen = Math.min(d, t.speed * dt), sx = dx / d * stepLen, sz = dz / d * stepLen, ox = t.x, oz = t.z;
    const free = inRects(W, t.x, t.z);          // already inside a block's reach (wall built on top): just walk out
    if (free || !inRects(W, t.x + sx, t.z)) t.x += sx; else t.blocked = true;
    if (free || !inRects(W, t.x, t.z + sz)) t.z += sz; else t.blocked = true;
    const want = Math.atan2(dx, dz); let da = want - t.ry; da = Math.atan2(Math.sin(da), Math.cos(da));
    t.ry += da * Math.min(1, dt * 2.5);
    // pinned against a wall with no way to slide: pick the nearest corner of the land and walk round it
    if (t.blocked && Math.hypot(t.x - ox, t.z - oz) < stepLen * 0.15) t.stuck += dt; else t.stuck = Math.max(0, t.stuck - dt * 2);
    if (t.stuck > 1.2 && !t.way && !t.pushing && W.bb) pickDetour(t, W, gx, gz);
  }
  t.x = Math.max(BOUND.x0, Math.min(BOUND.x1, t.x)); t.z = Math.max(BOUND.z0, Math.min(BOUND.z1, t.z));

  // 5) breakers pound the wall they are pushing against
  const pounding = t.type === BREAKER && t.pushing && t.blocked && !t.hunt && !t.way;
  if (pounding) { t.pound += dt; if (t.pound >= W.poundTime) { t.pound = 0; t.hit = true; } }
  else t.pound = Math.max(0, t.pound - dt * 0.5);

  // 6) footsteps
  t.phase += dt * t.speed * 1.5;
  const k = Math.floor(t.phase / Math.PI);
  if (k !== t.step) { t.step = k; t.stomp = true; }
}

/* the player is touched */
export const touches = (t, px, pz) => t.alive && !t.leaving && (t.x - px) * (t.x - px) + (t.z - pz) * (t.z - pz) < TOUCH_R * TOUCH_R;
