import assert from 'node:assert/strict';
import * as L from '../src/logic.js';
import * as T from '../src/titans.js';
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('ok -', name); };

ok('start land: 1 plot, 4 edges, mixer + first house inside', () => {
  const o = L.makeOwned(['2_0']); const e = L.computeEdges(o);
  assert.equal(L.countOwned(o), 1); assert.equal(e.length, 4);
  const inside = (x, z) => L.ownedAtXZ(o, x, z);
  assert.ok(inside(-7, 3) && inside(-10.6, 3) && inside(-2, 2) && inside(2, 6) && inside(5.6, 6));
  assert.ok(!inside(0, -4) && !inside(0, -3.2 - 0.01) === true);
  const slots = L.houseSlots(['2_0']); assert.deepEqual(slots[0], { x: 2, z: 6 });
});
ok('2nd plot adds 2 net edges, shared edge disappears', () => {
  const e1 = L.computeEdges(L.makeOwned(['2_0'])), e2 = L.computeEdges(L.makeOwned(['2_0', '2_1']));
  assert.equal(e2.length, 6);
  const w = { H2_1: 15, V2_0: 3 }; const back = L.dropInteriorWalls(e2, w);
  assert.equal(back, 4); assert.ok(!('H2_1' in w) && 'V2_0' in w);
});
ok('every outer edge normal points into owned land', () => {
  const o = L.makeOwned(['2_0', '1_0', '2_1', '3_1']);
  for (const e of L.computeEdges(o)) assert.ok(L.ownedAtXZ(o, e.mx + e.nx * 3, e.mz + e.nz * 3), e.key);
});
ok('buyable cells + cost 1.6x + cap', () => {
  const o = L.makeOwned(['2_0']); const b = L.buyableCells(o);
  assert.deepEqual(b.map((x) => x.join('_')).sort(), ['1_0', '2_1', '3_0']);
  const costs = [1, 2, 3, 4, 5].map(L.plotCost); assert.deepEqual(costs, [100, 160, 255, 410, 655]);
  for (let i = 1; i < costs.length; i++) assert.ok(Math.abs(costs[i] / costs[i - 1] - 1.6) < 0.02);
  const all = L.GRANT_ORDER.slice(0, L.MAX_PLOTS).map(([c, r]) => c + '_' + r);
  assert.equal(L.buyableCells(L.makeOwned(all)).length, 0);
  assert.equal(L.GRANT_ORDER.length, L.COLS * L.ROWS);
});
ok('wall perimeter never exceeds a sane maximum', () => {
  let max = 0; const all = L.GRANT_ORDER.slice(0, L.MAX_PLOTS).map(([c, r]) => c + '_' + r);
  max = L.computeEdges(L.makeOwned(all)).length; assert.ok(max <= 49, 'edges ' + max);
  console.log('   max edges at the cap:', max, 'blocks:', max * L.BPS);
});
ok('time: day = 120s, hour = 5s, wave independent', () => {
  assert.equal(L.dayOf(0), 1); assert.equal(L.dayOf(119.9), 1); assert.equal(L.dayOf(120), 2); assert.equal(L.dayOf(1799), 15); assert.equal(L.dayOf(1800), 15);
  assert.equal(L.daysLeft(0), 15); assert.equal(L.daysLeft(1799), 1); assert.equal(L.daysLeft(1800), 0);
  assert.equal(L.hourOf(0), 6); assert.equal(L.hourOf(5), 7); assert.equal(L.hourOf(60), 18); assert.equal(L.hourOf(119.99) < 6.001 || L.hourOf(119.99) > 29, true);
  assert.equal(L.nightFactor(12), 0); assert.equal(L.nightFactor(23), 1); assert.equal(L.nightFactor(18), 0.5);
  assert.equal(L.CYCLE_LEN, 1800);
});
ok('wave timer: warn -> spawn -> end, every 300s', () => {
  const S = { nextWave: 300 }, ws = L.makeWave(); const ev = []; let t = 0;
  for (; t < 700; t += 0.1) { const e = L.tickWave(S, ws, 0.1); if (e) ev.push([e, Math.round(t)]); }
  assert.deepEqual(ev.map((x) => x[0]), ['warn', 'spawn', 'end', 'warn', 'spawn', 'end']);
  assert.ok(Math.abs(ev[1][1] - 300) <= 1 && Math.abs(ev[4][1] - 600) <= 1, JSON.stringify(ev));
  assert.ok(Math.abs(ev[0][1] - 292) <= 1 && Math.abs(ev[2][1] - 390) <= 1);
});
ok('wave size 1-2 early, grows later, capped', () => {
  const S = { time: 0, cycle: 0, hardWave: false };
  const s0 = new Set([0, 0.9].map((r) => L.waveSize(S, () => r))); assert.deepEqual([...s0].sort(), [1, 2]);
  S.time = 1200; assert.equal(L.waveSize(S, () => 0.1), 4); S.cycle = 9; assert.equal(L.waveSize(S, () => 0.9), 6);
});
ok('save migration: v8 save keeps everything, gets defaults, land for houses', () => {
  const v8 = { coins: 123, house: 6, pieces: 3, up: { axe: 2 }, inv: { brick: 5 }, stats: { houses: 6 }, ach: { house1: 1 }, vol: 80, sfx: false };
  const S = L.loadSave(v8);
  assert.equal(S.coins, 123); assert.equal(S.house, 6); assert.equal(S.pieces, 3); assert.equal(S.up.axe, 2); assert.equal(S.up.cap, 0);
  assert.equal(S.inv.brick, 5); assert.equal(S.inv.mortar, 0); assert.equal(S.vol, 80); assert.equal(S.sfx, false); assert.equal(S.ach.house1, 1);
  assert.equal(S.stats.houses, 6); assert.equal(S.stats.walls, 0); assert.equal(S.time, 0); assert.equal(S.nextWave, 300); assert.equal(S.wallTier, 0);
  assert.equal(S.land.length, 3); assert.ok(L.houseSlots(S.land).length >= 7);  // 6 houses + the one in progress fit
  assert.equal(L.loadSave({}).land.length, 1); assert.equal(L.loadSave(null).coins, 0);
  const again = L.loadSave(JSON.parse(JSON.stringify(S))); assert.deepEqual(again.land, S.land);
});
ok('slots: house i fits, none left -> null, wrap at max', () => {
  const s = L.houseSlots(['2_0', '1_0']); assert.equal(s.length, 5); assert.ok(L.slotFor(s, 4)); assert.equal(L.slotFor(s, 5), null);
  const all = L.houseSlots(L.GRANT_ORDER.slice(0, L.MAX_PLOTS).map(([c, r]) => c + '_' + r)); assert.equal(all.length, L.MAX_SLOTS);
  assert.ok(L.slotFor(all, L.MAX_SLOTS + 3));
});
ok('nearestSlot builds the block closest to the player', () => {
  const e = L.computeEdges(L.makeOwned(['2_0'])); const out = {};
  const top = e.find((x) => x.key === 'H2_0');
  assert.ok(L.nearestSlot(e, {}, top.b - 1, top.line + 1, out));
  assert.equal(e[out.edge].key, 'H2_0'); assert.equal(out.k, 3);
  const w = { H2_0: 15, V2_0: 15, V3_0: 15, H2_1: 15 }; assert.equal(L.nearestSlot(e, w, 0, 0, out), false); assert.ok(L.wallComplete(e, w));
  const st = L.wallStats(e, { H2_0: 3, V2_0: 15 }); assert.deepEqual([st.segs, st.done, st.blocks], [4, 1, 6]);
});

/* ---------- titans ---------- */
function world(landList, wall, px = -2, pz = 6) {
  const W = T.makeWorld(); W.owned = L.makeOwned(landList); W.edges = L.computeEdges(W.owned); W.wall = wall;
  W.bb = L.landBounds(W.owned); W.nRects = L.buildRects(W.edges, wall, W.rects); W.px = px; W.pz = pz; return W;
}
const FULLW = { H2_0: 15, H2_1: 15, V2_0: 15, V3_0: 15 };
function run(t, W, secs, dt = 0.05) { for (let s = 0; s < secs; s += dt) { T.stepTitan(t, dt, W); } }
const inZone = (W, t) => L.ownedAtXZ(W.owned, t.x, t.z);

ok('titan cannot pass a sealed wall (any type, 300s of trying)', () => {
  for (const type of [0, 1, 2]) for (const [sx, sz] of [[-2, -40], [-40, 6], [40, 6], [-2, 60]]) {
    const W = world(['2_0'], FULLW); const t = T.resetTitan(T.makeTitan(), type, sx, sz, type === 1, 1);
    let maxIn = false; for (let s = 0; s < 300; s += 0.05) { T.stepTitan(t, 0.05, W); if (inZone(W, t)) maxIn = true; if (t.hit) t.pound = 0; }
    assert.ok(!maxIn, `type ${type} from ${sx},${sz} got in at ${t.x.toFixed(1)},${t.z.toFixed(1)}`);
  }
});
ok('hunter inside sight radius heads for the player; outside it ignores', () => {
  const W = world(['2_0'], FULLW, -2, -30); // player outside the wall
  const t = T.resetTitan(T.makeTitan(), 1, -2, -50, false, 1); run(t, W, 2);
  assert.ok(t.chase && t.z > -50);
  const far = T.resetTitan(T.makeTitan(), 1, 60, -80, false, 1); run(far, W, 2); assert.ok(!far.chase);
});
ok('titan touching an outside player is detected', () => {
  const W = world(['2_0'], FULLW, -2, -30); const t = T.resetTitan(T.makeTitan(), 1, -2, -45, false, 1);
  let hit = false; for (let s = 0; s < 60 && !hit; s += 0.05) { T.stepTitan(t, 0.05, W); hit = T.touches(t, W.px, W.pz); } assert.ok(hit);
});
ok('titan reaching an unwalled edge walks in and hunts the player', () => {
  const W = world(['2_0'], { H2_0: 0, H2_1: 15, V2_0: 15, V3_0: 15 }, -2, 8);  // north edge open
  const t = T.resetTitan(T.makeTitan(), 0, -2, -8, false, 1); let enteredAt = -1;
  for (let s = 0; s < 120; s += 0.05) { T.stepTitan(t, 0.05, W); if (enteredAt < 0 && inZone(W, t)) enteredAt = s; }
  assert.ok(enteredAt > 0 && t.hunt, 'entered ' + enteredAt + ' hunt ' + t.hunt);
  assert.ok(Math.hypot(t.x - W.px, t.z - W.pz) < 3, 'reached the player');
});
ok('hunter chasing a player behind walls goes round through the opening', () => {
  const W = world(['2_0'], { H2_0: 15, H2_1: 15, V2_0: 15, V3_0: 7 }, -2, 6);  // east edge has a gap
  const t = T.resetTitan(T.makeTitan(), 1, 22, 6, false, 1); let got = false;
  for (let s = 0; s < 120 && !got; s += 0.05) { T.stepTitan(t, 0.05, W); got = T.touches(t, W.px, W.pz); } assert.ok(got);
});
ok('breaker walks to the weakest wall and pounds it; tier slows it', () => {
  // west wall is the weakest built wall? all complete -> breaker picks by score (tier equal) and distance
  const W = world(['2_0'], FULLW, -2, 6); W.poundTime = 14;
  const t = T.resetTitan(T.makeTitan(), 2, -30, 6, false, 1); let hits = 0, firstHit = -1;
  for (let s = 0; s < 80; s += 0.05) { T.stepTitan(t, 0.05, W); if (t.hit) { hits++; if (firstHit < 0) firstHit = s; } }
  assert.ok(hits >= 1 && !inZone(W, t), 'hits ' + hits);
  W.poundTime = 50; const t2 = T.resetTitan(T.makeTitan(), 2, -30, 6, false, 1); let h2 = 0;
  for (let s = 0; s < 40; s += 0.05) { T.stepTitan(t2, 0.05, W); if (t2.hit) h2++; } assert.equal(h2, 0);
});
ok('breaker prefers an open edge over a built one', () => {
  const W = world(['2_0'], { H2_0: 15, H2_1: 3, V2_0: 15, V3_0: 15 }, -2, 6);
  const t = T.resetTitan(T.makeTitan(), 2, -2, -40, false, 1); let into = false;
  for (let s = 0; s < 200 && !into; s += 0.05) { T.stepTitan(t, 0.05, W); into = inZone(W, t); }
  assert.ok(into && t.seg >= 0 && W.edges[t.seg].key === 'H2_1');
});
ok('titan stuck inside a freshly built block can walk out', () => {
  const W = world(['2_0'], FULLW); const t = T.resetTitan(T.makeTitan(), 0, -2, -3, false, 1); t.wx = -2; t.wz = -40; t.goalT = 99;
  run(t, W, 10); assert.ok(t.z < -6);
});
ok('titans never leave map bounds', () => {
  const W = world(['2_0'], FULLW); const t = T.resetTitan(T.makeTitan(), 0, 89, 87, false, 1); t.wx = 500; t.wz = 500; t.goalT = 99; run(t, W, 30);
  assert.ok(t.x <= 90 && t.z <= 88);
});
ok('footsteps ~ once per second for a wanderer', () => {
  const W = world(['2_0'], FULLW); const t = T.resetTitan(T.makeTitan(), 0, 40, -60, false, 1); let st = 0;
  for (let s = 0; s < 20; s += 0.05) { T.stepTitan(t, 0.05, W); if (t.stomp) st++; } assert.ok(st >= 12 && st <= 22, 'steps ' + st);
});
ok('hunter on the far side walks round the land to reach the only opening', () => {
  for (let i = 0; i < 5; i++) {
    const W = world(['2_0'], { H2_0: 15, H2_1: 0, V2_0: 15, V3_0: 15 }, -2, 6);   // only the south edge is open
    const t = T.resetTitan(T.makeTitan(), 1, -2, -15, false, 1); let got = false;
    for (let s = 0; s < 150 && !got; s += 0.05) { T.stepTitan(t, 0.05, W); got = T.touches(t, W.px, W.pz); }
    assert.ok(got, 'run ' + i + ' at ' + t.x.toFixed(1) + ',' + t.z.toFixed(1));
  }
});
console.log(n + ' tests passed');
