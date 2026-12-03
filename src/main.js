import * as THREE from 'three';
import { App as CapApp } from '@capacitor/app';
import { icon, hydrate } from './icons.js';
import * as L from './logic.js';
import * as TT from './titans.js';

const $ = (id) => document.getElementById(id);
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
hydrate(document);

/* ================= SAVE ================= */
// Same key as every earlier version, so installs keep their progress. New fields get defaults in L.loadSave.
const SAVE_KEY = 'graut_save_v1';
let S;
try { S = L.loadSave(JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')); } catch (e) { S = L.loadSave({}); }
const save = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) {} };

/* ================= AUDIO ================= */
const AC = window.AudioContext || window.webkitAudioContext;
const ac = new AC();
const sfxGain = ac.createGain(); sfxGain.gain.value = S.vol / 100; sfxGain.connect(ac.destination);
const musicGain = ac.createGain(); musicGain.gain.value = 0.07; musicGain.connect(ac.destination);
let sfxOn = S.sfx !== false, musicOn = S.music !== false;
let appActive = true, audioUnlocked = false;      // appActive is false while the app is in the background
const FILES = {
  collect_graut: 'collect_graut.mp3', collect_sand: 'collect_sand.mp3', collect_brick: 'collect_brick.mp3',
  axe_hit: 'axe_hit.wav', mixer_loop: 'mixer_loop.mp3', coin: 'coin.mp3',
  button_click: 'button_click.mp3', upgrade: 'upgrade.mp3', house_complete: 'house_complete.mp3',
};
const buffers = {};
Object.entries(FILES).forEach(([k, f]) => {
  fetch('sounds/' + f).then((r) => r.arrayBuffer()).then((a) => ac.decodeAudioData(a))
    .then((b) => { buffers[k] = b; }).catch(() => {});
});
/* every sound source that is playing is remembered here, so going to the background can stop all of them for good */
const live = new Set();
const track = (src) => { live.add(src); src.onended = () => live.delete(src); return src; };
function play(name, vol = 1, rate = 1) {
  if (!sfxOn || !appActive || !buffers[name]) return;
  const s = track(ac.createBufferSource()); s.buffer = buffers[name]; s.playbackRate.value = rate;
  const g = ac.createGain(); g.gain.value = vol; s.connect(g); g.connect(sfxGain); s.start();
}
let mixSrc = null;
function mixLoop(on) {
  if (on && sfxOn && appActive && buffers.mixer_loop) {
    if (!mixSrc) {
      mixSrc = track(ac.createBufferSource()); mixSrc.buffer = buffers.mixer_loop; mixSrc.loop = true;
      const g = ac.createGain(); g.gain.value = 0.5; mixSrc.connect(g); g.connect(sfxGain); mixSrc.start();
    }
  } else if (mixSrc) { try { mixSrc.stop(); } catch (e) {} mixSrc = null; }
}
function tone(f, d, type = 'sine', vol = 0.25, when = 0, dest = sfxGain, f2 = 0) {
  if (!appActive) return;
  const o = track(ac.createOscillator()), g = ac.createGain(), t = ac.currentTime + when;
  o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
  o.connect(g); g.connect(dest); o.start(t); o.stop(t + d);
}
// one second of noise, reused for every rumble / stomp (generated in code, no sound files needed)
const noiseBuf = (() => {
  const b = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
})();
function noiseBurst(dur, freq, vol, when = 0) {
  if (!appActive) return;
  const s = track(ac.createBufferSource()); s.buffer = noiseBuf;
  const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
  const g = ac.createGain(), t = ac.currentTime + when;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f); f.connect(g); g.connect(sfxGain); s.start(t, Math.random() * 0.5, dur + 0.05);
}
const mixDone = () => { if (!sfxOn) return; tone(660, 0.15); tone(880, 0.2, 'sine', 0.25, 0.12); };
const buildPlace = () => { if (!sfxOn) return; tone(120, 0.15, 'square', 0.25); tone(80, 0.2, 'triangle', 0.3, 0.03); };
let stompCd = 0;
function sfxStomp(vol) {               // heavy footstep: low thump + dull crunch
  if (!sfxOn || !appActive || stompCd > 0 || vol < 0.04) return;
  stompCd = 0.15;
  tone(75, 0.4, 'sine', 0.9 * vol, 0, sfxGain, 32); noiseBurst(0.3, 260, 0.7 * vol);
}
function sfxWarn() {                   // wave-warning horn: three falling two-tone blasts + a swell of rumble
  if (!sfxOn || !appActive) return;
  for (let i = 0; i < 3; i++) { tone(233, 0.5, 'sawtooth', 0.16, i * 0.75); tone(175, 0.5, 'sawtooth', 0.16, i * 0.75 + 0.5); }
  noiseBurst(2.4, 120, 0.8);
}
function sfxDeath() {
  if (!sfxOn || !appActive) return;
  tone(330, 0.9, 'triangle', 0.35, 0, sfxGain, 90); tone(165, 1.1, 'sawtooth', 0.15, 0.1, sfxGain, 45);
  tone(60, 0.6, 'sine', 0.9, 0, sfxGain, 28); noiseBurst(0.8, 400, 0.8);
}
let rumbleSrc = null, rumbleGain = null;
function rumble(level) {               // continuous low rumble that grows as titans get closer
  if (level > 0.02 && sfxOn && appActive) {
    if (!rumbleSrc) {
      rumbleSrc = track(ac.createBufferSource()); rumbleSrc.buffer = noiseBuf; rumbleSrc.loop = true;
      const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 90;
      rumbleGain = ac.createGain(); rumbleGain.gain.value = 0;
      rumbleSrc.connect(f); f.connect(rumbleGain); rumbleGain.connect(sfxGain); rumbleSrc.start();
    }
    rumbleGain.gain.setTargetAtTime(level, ac.currentTime, 0.15);
  } else if (rumbleSrc) { try { rumbleSrc.stop(); } catch (e) {} rumbleSrc = null; rumbleGain = null; }
}
const scaleN = [261.6, 293.7, 329.6, 392, 440, 523.3];
let mstep = 0;
setInterval(() => {
  if (!musicOn || !appActive || ac.state !== 'running') return;
  for (let i = 0; i < 4; i++) tone(scaleN[(mstep + i * 2) % 6] * (i % 2 ? 1 : 0.5), 0.9, 'triangle', 0.5, i * 0.5, musicGain);
  mstep = (mstep + 1) % 6;
}, 2000);
// browsers only allow audio after a first touch
const unlockAudio = () => { audioUnlocked = true; if (appActive && ac.state !== 'running') ac.resume().catch(() => {}); };
addEventListener('pointerdown', unlockAudio);
addEventListener('touchend', unlockAudio);
addEventListener('keydown', unlockAudio);
/* Background / close handling: every sound source is stopped and the AudioContext is suspended, the game clock
   and the wave timer stop (the loop does nothing while inactive), and the save is written. */
let resetInputs = () => {};
let onResumeHook = () => {};
function setAppActive(active) {
  if (!active) {
    if (!appActive) return;
    appActive = false;
    for (const s of live) { try { s.stop(); } catch (e) {} }
    live.clear(); mixSrc = null; rumbleSrc = null; rumbleGain = null;
    resetInputs();
    try { ac.suspend().catch(() => {}); } catch (e) {}
    try { save(); } catch (e) {}
  } else {
    if (appActive) return;
    appActive = true; onResumeHook();
    if (audioUnlocked) { try { ac.resume().catch(() => {}); } catch (e) {} }
  }
}
document.addEventListener('visibilitychange', () => setAppActive(!document.hidden));
addEventListener('pagehide', () => setAppActive(false));
addEventListener('pageshow', () => setAppActive(!document.hidden));
document.addEventListener('pause', () => setAppActive(false));   // Cordova/Capacitor style events
document.addEventListener('resume', () => setAppActive(true));
try {
  CapApp.addListener('appStateChange', ({ isActive }) => setAppActive(isActive));
  CapApp.addListener('pause', () => setAppActive(false));
  CapApp.addListener('resume', () => setAppActive(true));
} catch (e) { /* plain browser: the DOM events above cover it */ }

/* ================= SCENE ================= */
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.domElement.id = 'game';
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const DAY_BG = new THREE.Color(0x8fd3ff), NIGHT_BG = new THREE.Color(0x151d38);
scene.background = new THREE.Color(0x8fd3ff);
scene.fog = new THREE.Fog(0x8fd3ff, 35, 95);
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 220);
const hemi = new THREE.HemisphereLight(0xffffff, 0x6a8f4a, 1.7); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(10, 20, 8); scene.add(sun);
// Portrait screens are narrow, so widen the lens and pull the camera back a little there.
let viewScale = 1;
function resize() {
  const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight), a = w / h;
  renderer.setSize(w, h); camera.aspect = a;
  camera.fov = 50 + Math.max(0, Math.min(20, (1.3 - a) * 30));
  viewScale = a < 1.3 ? Math.min(1.5, Math.sqrt(1.3 / a)) : 1;
  camera.updateProjectionMatrix();
}
// Android reports the new size a moment after a rotation, so measure again shortly after.
const onResize = () => { resize(); setTimeout(resize, 120); setTimeout(resize, 450); };
addEventListener('resize', onResize);
addEventListener('orientationchange', onResize);
if (window.visualViewport) visualViewport.addEventListener('resize', resize);
resize();
const mat = (c) => new THREE.MeshLambertMaterial({ color: c });
const basic = (c, o = {}) => new THREE.MeshBasicMaterial({ color: c, ...o });

// reusable temporaries: nothing below allocates inside the game loop
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _sv = new THREE.Vector3(), _pv = new THREE.Vector3(), _v3 = new THREE.Vector3();
const UP_Y = new THREE.Vector3(0, 1, 0);
function setInst(mesh, i, x, y, z, ry, sx, sy, sz) {
  _q.setFromAxisAngle(UP_Y, ry); _sv.set(sx, sy, sz); _pv.set(x, y, z);
  _m4.compose(_pv, _q, _sv); mesh.setMatrixAt(i, _m4);
}
const _col = new THREE.Color();

const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), mat(0x62c554));
ground.rotation.x = -Math.PI / 2; scene.add(ground);
const jungleFloor = new THREE.Mesh(new THREE.PlaneGeometry(400, 62), mat(0x3f9a43));
jungleFloor.rotation.x = -Math.PI / 2; jungleFloor.position.set(0, 0.02, -39); scene.add(jungleFloor);

/* trees (instanced = fast on phones). The land grid grows south of the jungle, so keep it clear of trees. */
const treePts = [];
for (let tries = 0; treePts.length < 170 && tries < 3000; tries++) {
  const x = rnd(-75, 75), z = rnd(-75, -8);
  if (treePts.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < 4)) continue;
  treePts.push({ x, z, s: rnd(0.8, 1.5) });
}
for (let tries = 0, n = 0; n < 50 && tries < 800; tries++) {
  const x = (Math.random() < 0.5 ? -1 : 1) * rnd(54, 80), z = rnd(-8, 86);
  if (treePts.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < 4)) continue;
  treePts.push({ x, z, s: rnd(0.8, 1.5) }); n++;
}
for (let tries = 0, n = 0; n < 24 && tries < 400; tries++) {
  const x = rnd(-60, 60), z = rnd(76, 96);
  if (treePts.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < 4)) continue;
  treePts.push({ x, z, s: rnd(0.8, 1.5) }); n++;
}
const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.25, 0.3, 1.4, 6), mat(0x7a4a24), treePts.length);
const crown1 = new THREE.InstancedMesh(new THREE.ConeGeometry(1.3, 2, 7), mat(0x2e8b3a), treePts.length);
const crown2 = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1.7, 7), mat(0x37a043), treePts.length);
treePts.forEach((t, i) => {
  setInst(trunk, i, t.x, 0.7 * t.s, t.z, 0, t.s, t.s, t.s);
  setInst(crown1, i, t.x, 2.0 * t.s, t.z, 0, t.s, t.s, t.s);
  setInst(crown2, i, t.x, 3.1 * t.s, t.z, 0, t.s, t.s, t.s);
});
scene.add(trunk, crown1, crown2);

/* ================= PLAYER ================= */
const player = new THREE.Group();
const body = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.4, 0.9, 10), mat(0x4a90e2)); body.position.y = 0.75;
const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), mat(0xffd9a0)); head.position.y = 1.45;
const hat = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xffc93c)); hat.position.y = 1.5;
const axePivot = new THREE.Group(); axePivot.position.set(0.55, 1.0, 0);
const handle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.9, 0.08), mat(0x7a4a24)); handle.position.y = 0.3;
const axeHead = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.3, 0.4), mat(0xbfc5cc)); axeHead.position.set(0, 0.7, 0.15);
axePivot.add(handle, axeHead);
player.add(body, head, hat, axePivot);
const HOME = { x: -2, z: 5 };
player.position.set(-2, 0, 2);
scene.add(player);
let protect = 0;                      // seconds of titan protection left after a respawn

/* ================= FX (pooled, so bursts never allocate) + GUIDE ARROW ================= */
const buzz = (ms) => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };
const fxGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
const fxMats = {};
const fxMat = (c) => fxMats[c] || (fxMats[c] = new THREE.MeshBasicMaterial({ color: c }));
const FXN = 160, fx = [];
for (let i = 0; i < FXN; i++) {
  const m = new THREE.Mesh(fxGeo, fxMat(0xffffff)); m.visible = false; scene.add(m);
  fx.push({ m, vx: 0, vy: 0, vz: 0, life: 0 });
}
let fxCur = 0;
function burst(x, y, z, color, n = 10, power = 4) {
  const mt = fxMat(color);
  for (let i = 0; i < n; i++) {
    const p = fx[fxCur]; fxCur = (fxCur + 1) % FXN;
    p.m.material = mt; p.m.position.set(x, y, z); p.m.visible = true;
    const a = rnd(0, 6.28); p.vx = Math.cos(a) * rnd(1, power); p.vy = rnd(3, 3 + power); p.vz = Math.sin(a) * rnd(1, power); p.life = rnd(0.5, 0.9);
  }
}
function updateFx(dt) {
  for (let i = 0; i < FXN; i++) {
    const p = fx[i]; if (p.life <= 0) continue;
    p.life -= dt; p.vy -= 14 * dt;
    p.m.position.x += p.vx * dt; p.m.position.y = Math.max(0.05, p.m.position.y + p.vy * dt); p.m.position.z += p.vz * dt;
    p.m.rotation.x += dt * 8; p.m.scale.setScalar(Math.max(0.01, p.life * 1.6));
    if (p.life <= 0) p.m.visible = false;
  }
}
const guide = new THREE.Group(), arrowMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
const arrowCone = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.9, 4), arrowMat); arrowCone.rotation.x = Math.PI / 2; arrowCone.position.z = 1.7;
const arrowTail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.9), arrowMat); arrowTail.position.z = 0.95;
guide.add(arrowCone, arrowTail); guide.visible = false; scene.add(guide);

/* ================= RESOURCES ================= */
const NODE = {
  graut: { name: 'Graut', snd: 'collect_graut', col: 0xb8bdc4 },
  sand: { name: 'Sand', snd: 'collect_sand', col: 0xe6c88a },
  brick: { name: 'Brick', snd: 'collect_brick', col: 0xc9573a },
};
function makeNodeMesh(type) {
  const g = new THREE.Group();
  if (type === 'graut') {
    const sack = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.7, 0.6), mat(0x9a9fa6)); sack.position.y = 0.35;
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.93, 0.14, 0.63), mat(0x4d5560)); band.position.y = 0.4;
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.12, 0.4), mat(0xb8bdc4)); top.position.y = 0.76;
    g.add(sack, band, top);
  } else if (type === 'sand') {
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.85, 0.9, 8), mat(0xe6c88a)); c.position.y = 0.45; g.add(c);
  } else {
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.28, 0.4), mat(i % 2 ? 0xb5472a : 0xc9573a));
      b.position.set(i === 1 ? 0.1 : -0.05, 0.14 + i * 0.3, 0); g.add(b);
    }
  }
  return g;
}
const nodes = [];
function freeSpot() {
  for (let i = 0; i < 40; i++) {
    const x = rnd(-34, 34), z = rnd(-50, -12);
    if (treePts.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < 6)) continue;
    if (nodes.some((n) => n.alive && (n.x - x) ** 2 + (n.z - z) ** 2 < 6)) continue;
    return { x, z };
  }
  return { x: rnd(-30, 30), z: rnd(-45, -12) };
}
const TYPES3 = ['graut', 'sand', 'sand', 'brick', 'brick'];
for (let i = 0; i < 28; i++) {
  const type = TYPES3[Math.floor(Math.random() * TYPES3.length)];
  const mesh = makeNodeMesh(type), p = freeSpot();
  mesh.position.set(p.x, 0, p.z); mesh.rotation.y = rnd(0, 6.28); scene.add(mesh);
  nodes.push({ type, mesh, x: p.x, z: p.z, hp: 3, alive: true, respawn: 0 });
}

/* ================= MIXER ================= */
const MIXER = { x: -7, z: 3 };
const mixerGroup = new THREE.Group(); mixerGroup.position.set(MIXER.x, 0, MIXER.z);
const mBase = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.3, 2.4), mat(0x6d737a)); mBase.position.y = 0.15;
const drumSpin = new THREE.Group(); drumSpin.position.y = 1.4;
const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 1.5, 14), mat(0xf28c28)); drum.rotation.z = Math.PI / 2;
const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.93, 0.93, 0.25, 14), mat(0x3a3f45)); stripe.rotation.z = Math.PI / 2;
drumSpin.add(drum, stripe);
const legA = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.1, 0.2), mat(0x3a3f45)); legA.position.set(-0.9, 0.8, 0);
const legB = legA.clone(); legB.position.x = 0.9;
mixerGroup.add(mBase, drumSpin, legA, legB); scene.add(mixerGroup);

function makeRing(r, color) {
  const m = new THREE.Mesh(new THREE.RingGeometry(r - 0.25, r, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.06; scene.add(m); return m;
}
const mixRing = makeRing(3.6, 0xf28c28); mixRing.position.x = MIXER.x; mixRing.position.z = MIXER.z;
const plotRing = makeRing(3.6, 0xffffff);

/* ================= LAND, FENCE, WALLS (all instanced) ================= */
let owned = L.makeOwned(S.land), edges = L.computeEdges(owned), slots = L.houseSlots(S.land), buyables = L.buyableCells(owned);
let wallSt = L.wallStats(edges, S.wall), wasComplete = false;
const W = TT.makeWorld();                     // what the titans can see
W.owned = owned; W.edges = edges; W.wall = S.wall; W.bb = L.landBounds(owned);

const tileGeo = new THREE.PlaneGeometry(L.CS - 0.3, L.CS - 0.3); tileGeo.rotateX(-Math.PI / 2);
const landTiles = new THREE.InstancedMesh(tileGeo, mat(0xd8c49a), L.MAX_PLOTS); landTiles.frustumCulled = false; scene.add(landTiles);
const postMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.4, 1.2, 0.4), mat(0x8a5a2e), (L.COLS + 1) * (L.ROWS + 1)); postMesh.frustumCulled = false; scene.add(postMesh);
const MAXE = (L.COLS + 1) * L.ROWS + (L.ROWS + 1) * L.COLS;           // every possible edge of the grid (49)
const railMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.16, 0.16), mat(0xa8794a), MAXE); railMesh.frustumCulled = false; scene.add(railMesh);
const DASHES = 9;
const dashMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1.3, 0.05, 0.5), basic(0xff3b3b), MAXE * DASHES); dashMesh.frustumCulled = false; scene.add(dashMesh);
const wallMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat(0xffffff), MAXE * L.BPS); wallMesh.frustumCulled = false;
wallMesh.setColorAt(0, _col.set(0xffffff)); scene.add(wallMesh);
const TIER_COL = [0xb07a45, 0x9ba3ad, 0x59647a], TIER_H = [2.2, 2.8, 3.4];

/* glowing buyable plots: one shared frame geometry, one shared price label texture */
const buyFrameGeo = (() => {
  const o = L.CS - 1.0, i = o - 1.0, sh = new THREE.Shape();
  sh.moveTo(-o / 2, -o / 2); sh.lineTo(o / 2, -o / 2); sh.lineTo(o / 2, o / 2); sh.lineTo(-o / 2, o / 2); sh.lineTo(-o / 2, -o / 2);
  const hole = new THREE.Path(); hole.moveTo(-i / 2, -i / 2); hole.lineTo(-i / 2, i / 2); hole.lineTo(i / 2, i / 2); hole.lineTo(i / 2, -i / 2); hole.lineTo(-i / 2, -i / 2);
  sh.holes.push(hole);
  const g = new THREE.ShapeGeometry(sh); g.rotateX(-Math.PI / 2); return g;
})();
const buyFillGeo = new THREE.PlaneGeometry(L.CS - 2.2, L.CS - 2.2); buyFillGeo.rotateX(-Math.PI / 2);
const buyFrameMat = basic(0xffd24a, { transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide });
const buyFillMat = basic(0xffd24a, { transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide });
function labelTexture(draw, w, h) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d'); draw(g, w, h);
  const tex = new THREE.CanvasTexture(cv); return tex;
}
function roundRect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function priceTexture(cost, afford) {
  return labelTexture((g, w, h) => {
    g.clearRect(0, 0, w, h);
    roundRect(g, 4, 4, w - 8, h - 8, 26); g.fillStyle = afford ? 'rgba(13,19,32,.92)' : 'rgba(40,30,34,.92)'; g.fill();
    g.lineWidth = 5; g.strokeStyle = afford ? '#ffc53d' : '#8a7a7a'; g.stroke();
    g.beginPath(); g.arc(52, h / 2, 24, 0, 6.283); g.fillStyle = afford ? '#ffc53d' : '#8a7a7a'; g.fill();
    g.beginPath(); g.arc(52, h / 2, 12, 0, 6.283); g.lineWidth = 5; g.strokeStyle = '#0d1320'; g.stroke();
    g.fillStyle = afford ? '#ffffff' : '#c9b6b6'; g.font = '900 52px system-ui,Arial,sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'left';
    g.fillText(String(cost), 92, h / 2 + 3);
  }, 256, 96);
}
const buySprMat = new THREE.SpriteMaterial({ transparent: true, depthWrite: false });
let priceTexOn = null, priceTexOff = null, priceKey = '';
const buyFrames = [], buyFills = [], buySprites = [];
for (let i = 0; i < 14; i++) {
  const f = new THREE.Mesh(buyFrameGeo, buyFrameMat); f.position.y = 0.09; f.visible = false; scene.add(f); buyFrames.push(f);
  const fl = new THREE.Mesh(buyFillGeo, buyFillMat); fl.position.y = 0.07; fl.visible = false; scene.add(fl); buyFills.push(fl);
  const sp = new THREE.Sprite(buySprMat); sp.scale.set(7.2, 2.7, 1); sp.position.y = 3.4; sp.visible = false; scene.add(sp); buySprites.push(sp);
}
/* "n/4" labels over unfinished wall segments */
const progMats = [0, 1, 2, 3].map((n) => new THREE.SpriteMaterial({
  transparent: true, depthWrite: false,
  map: labelTexture((g, w, h) => {
    g.clearRect(0, 0, w, h); roundRect(g, 4, 4, w - 8, h - 8, 22); g.fillStyle = 'rgba(13,19,32,.9)'; g.fill();
    g.lineWidth = 4; g.strokeStyle = '#ff6b66'; g.stroke(); g.fillStyle = '#fff'; g.font = '900 40px system-ui,Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(n + '/' + L.BPS + ' wall', w / 2, h / 2 + 2);
  }, 192, 72),
}));
const progSprites = [];
for (let i = 0; i < 28; i++) { const sp = new THREE.Sprite(progMats[0]); sp.scale.set(5.2, 1.95, 1); sp.visible = false; scene.add(sp); progSprites.push(sp); }

let curCost = L.plotCost(L.countOwned(owned)), costAfford = false;
function refreshPriceTex() {
  curCost = L.plotCost(L.countOwned(owned)); costAfford = S.coins >= curCost;
  const k = curCost + ':' + (costAfford ? 1 : 0);
  if (k === priceKey) return; priceKey = k;
  if (priceTexOn) priceTexOn.dispose();
  priceTexOn = priceTexture(curCost, costAfford); buySprMat.map = priceTexOn; buySprMat.needsUpdate = true;
}
const _bpt = { x: 0, z: 0 };
function rebuildGround() {
  let n = 0;
  for (let c = 0; c < L.COLS; c++) for (let r = 0; r < L.ROWS; r++) if (owned[c * L.ROWS + r]) { setInst(landTiles, n++, L.cellCX(c), 0.03, L.cellCZ(r), 0, 1, 1, 1); }
  landTiles.count = n; landTiles.instanceMatrix.needsUpdate = true;
  let p = 0; const seen = new Set();
  for (const e of edges) for (const end of [e.a, e.b]) {
    const x = e.ax === 0 ? end : e.line, z = e.ax === 0 ? e.line : end, k = x + ',' + z;
    if (seen.has(k)) continue; seen.add(k); setInst(postMesh, p++, x, 0.6, z, 0, 1, 1, 1);
  }
  postMesh.count = p; postMesh.instanceMatrix.needsUpdate = true;
}
/* walls: rebuilt whenever a block is placed, damaged, a plot is bought or the tier changes (never per frame) */
function rebuildWalls() {
  wallSt = L.wallStats(edges, S.wall);
  W.nRects = L.buildRects(edges, S.wall, W.rects); W.poundTime = L.WALL_TIERS[S.wallTier].pound; W.tier = S.wallTier;
  let nb = 0, nd = 0, nr = 0, ns = 0;
  const h = TIER_H[S.wallTier], tc = TIER_COL[S.wallTier];
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i], m = L.segMask(S.wall, e), full = m === L.FULL;
    for (let k = 0; k < L.BPS; k++) {
      if (!((m >> k) & 1)) continue;
      L.blockPos(e, k, _bpt);
      const lx = L.BLK - 0.14, th = 1.0 + S.wallTier * 0.25;
      setInst(wallMesh, nb, _bpt.x, h / 2, _bpt.z, e.ax === 0 ? 0 : Math.PI / 2, lx, h, th);
      wallMesh.setColorAt(nb, _col.set(tc).offsetHSL(0, 0, (k % 2) * 0.04));
      nb++;
    }
    if (!full) {
      setInst(railMesh, nr++, e.ax === 0 ? e.mx : e.line, 0.65, e.ax === 0 ? e.line : e.mz, e.ax === 0 ? 0 : Math.PI / 2, L.CS - 0.5, 1, 1);
      for (let d = 0; d < DASHES; d++) {
        const u = e.a + 1 + d * 2, k = Math.min(L.BPS - 1, Math.floor((u - e.a) / L.BLK));
        if ((m >> k) & 1) continue;                    // that stretch is already built
        setInst(dashMesh, nd++, e.ax === 0 ? u : e.line, 0.07, e.ax === 0 ? e.line : u, e.ax === 0 ? 0 : Math.PI / 2, 1, 1, 1);
      }
      if (ns < progSprites.length) {
        const sp = progSprites[ns++]; L.gapPoint(e, m, _bpt);
        sp.material = progMats[L.pop4(m)]; sp.position.set(_bpt.x, 3.0, _bpt.z); sp.visible = true;
      }
    }
  }
  for (let i = ns; i < progSprites.length; i++) progSprites[i].visible = false;
  wallMesh.count = nb; wallMesh.instanceMatrix.needsUpdate = true; if (wallMesh.instanceColor) wallMesh.instanceColor.needsUpdate = true;
  railMesh.count = nr; railMesh.instanceMatrix.needsUpdate = true;
  dashMesh.count = nd; dashMesh.instanceMatrix.needsUpdate = true;
}
function rebuildBuyables() {
  buyables = L.buyableCells(owned); refreshPriceTex();
  for (let i = 0; i < buyFrames.length; i++) {
    const b = buyables[i], vis = !!b;
    buyFrames[i].visible = buyFills[i].visible = buySprites[i].visible = vis;
    if (!vis) continue;
    const x = L.cellCX(b[0]), z = L.cellCZ(b[1]);
    buyFrames[i].position.x = buyFills[i].position.x = buySprites[i].position.x = x;
    buyFrames[i].position.z = buyFills[i].position.z = buySprites[i].position.z = z;
  }
}
function recomputeLand() {
  owned = L.makeOwned(S.land); edges = L.computeEdges(owned); slots = L.houseSlots(S.land);
  W.owned = owned; W.edges = edges; W.bb = L.landBounds(owned);
  rebuildGround(); rebuildWalls(); rebuildBuyables(); movePlotRing();
}

/* ================= HOUSES (instanced) ================= */
const needFor = (i) => Math.min(8 + 4 * i, 24);
const PERIM = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];
const HOUSE_CAP = 2800;
const houseMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1.25, 1, 1.25), mat(0xffffff), HOUSE_CAP); houseMesh.frustumCulled = false; houseMesh.count = 0;
houseMesh.setColorAt(0, _col.set(0xffffff)); scene.add(houseMesh);
const roofMesh = new THREE.InstancedMesh(new THREE.ConeGeometry(2.9, 1.7, 4), mat(0x8b3a2b), L.MAX_SLOTS + 8); roofMesh.frustumCulled = false; roofMesh.count = 0; scene.add(roofMesh);
function addPiece(i, k) {
  const sl = L.slotFor(slots, i); if (!sl || houseMesh.count >= HOUSE_CAP) return;
  const [dx, dz] = PERIM[k % 8], layer = Math.floor(k / 8), n = houseMesh.count++;
  setInst(houseMesh, n, sl.x + dx * 1.3, 0.5 + layer, sl.z + dz * 1.3, 0, 1, 1, 1);
  houseMesh.setColorAt(n, _col.set(k % 2 ? 0xc9573a : 0xd9d2c5));
  houseMesh.instanceMatrix.needsUpdate = true; houseMesh.instanceColor.needsUpdate = true;
}
function addRoof(i) {
  const sl = L.slotFor(slots, i); if (!sl || roofMesh.count >= L.MAX_SLOTS + 8) return;
  const layers = Math.ceil(needFor(i) / 8), n = roofMesh.count++;
  setInst(roofMesh, n, sl.x, layers + 0.85, sl.z, Math.PI / 4, 1, 1, 1); roofMesh.instanceMatrix.needsUpdate = true;
}
function movePlotRing() {
  const sl = L.slotFor(slots, S.house);
  plotRing.visible = !!sl; if (sl) { plotRing.position.x = sl.x; plotRing.position.z = sl.z; }
}
recomputeLand();
for (let i = 0; i < S.house; i++) { for (let k = 0; k < needFor(i); k++) addPiece(i, k); addRoof(i); }
for (let k = 0; k < S.pieces; k++) addPiece(S.house, k);
wasComplete = L.wallComplete(edges, S.wall);

/* ================= TITANS (pooled meshes, built from primitives) ================= */
const titans = [], tviews = [];
const tGeo = {
  leg: new THREE.BoxGeometry(1.5, 4.4, 1.6), hips: new THREE.BoxGeometry(3.2, 1.2, 2.0), torso: new THREE.BoxGeometry(3.6, 3.8, 2.2),
  arm: new THREE.BoxGeometry(1.0, 3.8, 1.0), head: new THREE.IcosahedronGeometry(1.25, 0), eye: new THREE.BoxGeometry(0.44, 0.26, 0.2),
  horn: new THREE.ConeGeometry(0.34, 1.4, 5), spike: new THREE.ConeGeometry(0.5, 1.2, 4), brow: new THREE.BoxGeometry(1.7, 0.22, 0.3),
};
const tMats = [
  { skin: mat(0xc2ad8c), cloth: mat(0x6b5b45), eye: basic(0x222222), horn: mat(0xc2ad8c) },    // Wanderer
  { skin: mat(0xb86a6a), cloth: mat(0x5a2f3f), eye: basic(0xffe14a), horn: mat(0xb86a6a) },    // Hunter
  { skin: mat(0x6a7380), cloth: mat(0x2c3340), eye: basic(0xff7a1a), horn: mat(0xd9d2c5) },    // Breaker
];
function makeTitanView() {
  const g = new THREE.Group(), parts = { skin: [], cloth: [], eye: [], horn: [] };
  const add = (geo, kind, x, y, z, parent = g) => { const m = new THREE.Mesh(geo, tMats[0][kind]); m.position.set(x, y, z); parent.add(m); parts[kind].push(m); return m; };
  const legL = new THREE.Group(), legR = new THREE.Group(), armL = new THREE.Group(), armR = new THREE.Group();
  legL.position.set(-0.9, 4.6, 0); legR.position.set(0.9, 4.6, 0); armL.position.set(-2.4, 9.3, 0); armR.position.set(2.4, 9.3, 0);
  add(tGeo.leg, 'skin', 0, -2.2, 0, legL); add(tGeo.leg, 'skin', 0, -2.2, 0, legR);
  add(tGeo.arm, 'skin', 0, -1.9, 0, armL); add(tGeo.arm, 'skin', 0, -1.9, 0, armR);
  g.add(legL, legR, armL, armR);
  add(tGeo.hips, 'cloth', 0, 5.2, 0); add(tGeo.torso, 'skin', 0, 7.7, 0);
  const headM = add(tGeo.head, 'skin', 0, 10.9, 0.2);
  add(tGeo.eye, 'eye', -0.5, 11.15, 1.28); add(tGeo.eye, 'eye', 0.5, 11.15, 1.28); add(tGeo.brow, 'cloth', 0, 11.55, 1.2);
  const hl = add(tGeo.horn, 'horn', -0.75, 12.2, 0.2); hl.rotation.z = 0.35;
  const hr = add(tGeo.horn, 'horn', 0.75, 12.2, 0.2); hr.rotation.z = -0.35;
  const sl = add(tGeo.spike, 'horn', -2.5, 9.9, 0); sl.rotation.z = 0.8; const sr = add(tGeo.spike, 'horn', 2.5, 9.9, 0); sr.rotation.z = -0.8;
  g.visible = false; scene.add(g);
  return { g, parts, legL, legR, armL, armR, headM, type: -1 };
}
function applyTitanType(v, type) {
  if (v.type === type) return; v.type = type;
  const mt = tMats[type];
  for (const kind of ['skin', 'cloth', 'eye', 'horn']) for (const m of v.parts[kind]) { m.material = mt[kind]; if (kind === 'horn') m.visible = type === TT.BREAKER; }
}
for (let i = 0; i < TT.MAX_TITANS; i++) { titans.push(TT.makeTitan()); tviews.push(makeTitanView()); }
let shake = 0;
const titanCount = () => { let n = 0; for (let i = 0; i < titans.length; i++) if (titans[i].alive && !titans[i].leaving) n++; return n; };
function spawnTitan(type, x, z, hunt) {
  for (let i = 0; i < titans.length; i++) {
    if (titans[i].alive) continue;
    TT.resetTitan(titans[i], type, x, z, hunt, 1 + 0.06 * S.cycle);
    const v = tviews[i]; applyTitanType(v, type); v.g.visible = true; v.g.position.set(x, -12, z); v.g.scale.setScalar(0.01);
    return titans[i];
  }
  return null;
}
function clearTitans(instant) {
  for (let i = 0; i < titans.length; i++) {
    const t = titans[i]; if (!t.alive) continue;
    if (instant) { t.alive = false; tviews[i].g.visible = false; } else { t.leaving = true; t.fade = 0; }
  }
}
const RISE = 2.5;                   // seconds a new titan takes to climb out of the ground (harmless while rising)
function drawTitan(i) {
  const t = titans[i], v = tviews[i];
  if (!t.alive) return;
  const g = v.g, ph = t.phase;
  let y = 0, sc = 1;
  if (t.age < RISE) { const k = t.age / RISE; sc = 0.2 + 0.8 * k; y = -12 * (1 - k) * (1 - k); }
  if (t.leaving) y = -t.fade * 5;
  const sw = Math.sin(ph), moving = !t.leaving && t.age >= RISE;
  g.position.set(t.x, y + (moving ? Math.abs(sw) * 0.25 : 0), t.z); g.rotation.y = t.ry; g.scale.setScalar(sc);
  v.legL.rotation.x = moving ? sw * 0.55 : 0; v.legR.rotation.x = moving ? -sw * 0.55 : 0;
  if (t.pound > 0.2 && t.type === TT.BREAKER) {      // pounding the wall: both arms hammer down
    const a = -1.5 + Math.sin(t.age * 7) * 0.7; v.armL.rotation.x = a; v.armR.rotation.x = a;
  } else { v.armL.rotation.x = moving ? -sw * 0.45 : 0; v.armR.rotation.x = moving ? sw * 0.45 : 0; }
  g.rotation.x = moving ? 0.06 : 0;
}

/* ================= HUD / UI ================= */
let lastCoins = S.coins;
const total = () => S.inv.graut + S.inv.sand + S.inv.brick + S.inv.mortar;
const cap = () => 10 + 5 * S.up.cap;
const speed = () => 5 + 0.8 * S.up.speed;
const mixTime = () => 3 / (1 + 0.4 * S.up.mixer);
const cache = {};
function setTxt(id, v) { if (cache[id] !== v) { cache[id] = v; $(id).textContent = v; } }
function setHtml(id, v) { if (cache[id] !== v) { cache[id] = v; $(id).innerHTML = v; } }
function setCls(id, name, on) { const k = id + '.' + name; if (cache[k] !== on) { cache[k] = on; $(id).classList.toggle(name, on); } }
function refreshHUD() {
  if (S.coins !== lastCoins) { lastCoins = S.coins; const el = $('coinPill'); el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
  setTxt('coins', S.coins);
  setTxt('bag', total() + '/' + cap());
  setCls('bagPill', 'full', total() >= cap());
  setTxt('graut', S.inv.graut); setTxt('sand', S.inv.sand); setTxt('brick', S.inv.brick); setTxt('mortar', S.inv.mortar);
  const need = needFor(S.house), hasSlot = !!L.slotFor(slots, S.house);
  setTxt('houseTxt', hasSlot ? 'House ' + (S.house + 1) + ' • ' + S.pieces + '/' + need : 'House ' + (S.house + 1) + ' • buy land for a plot');
  $('houseFill').style.width = (hasSlot ? S.pieces / need * 100 : 0) + '%';
}
const fmtClock = (s) => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
let dayIc = '';
function refreshStatus() {
  const day = L.dayOf(S.time), left = L.daysLeft(S.time), hr = L.hourOf(S.time);
  setTxt('dayTxt', 'Day ' + day + '/' + L.DAYS);
  const want = L.isDayHour(hr) ? 'sun' : 'moon';
  if (want !== dayIc) { dayIc = want; $('dayIc').innerHTML = icon(want); }
  $('skyDot').style.left = (L.dayFrac(S.time) * 100).toFixed(1) + '%';
  const complete = wallSt.done === wallSt.segs;
  setTxt('wallTxt', 'Wall ' + wallSt.done + '/' + wallSt.segs);
  setTxt('wallDays', S.breach ? 'BREACH! finish it' : complete ? 'complete' : left + (left === 1 ? ' day left' : ' days left'));
  setCls('wallChip', 'ok', complete && !S.breach);
  setCls('wallChip', 'bad', !complete && (S.breach || left <= 2));
  setCls('wallChip', 'warn', !complete && !S.breach && left > 2 && left <= 5);
  const n = titanCount();
  if (S.breach) { setTxt('waveTxt', 'BREACH'); setTxt('waveSub', n + (n === 1 ? ' titan' : ' titans')); setCls('waveChip', 'warn', true); }
  else if (ws.phase === 'warn') { setTxt('waveTxt', fmtClock(S.nextWave)); setTxt('waveSub', 'TITANS!'); setCls('waveChip', 'warn', true); }
  else if (ws.phase === 'active') { setTxt('waveTxt', fmtClock(ws.left)); setTxt('waveSub', n + (n === 1 ? ' titan' : ' titans')); setCls('waveChip', 'warn', true); }
  else { setTxt('waveTxt', fmtClock(S.nextWave)); setTxt('waveSub', 'next wave'); setCls('waveChip', 'warn', false); }
}
/* the thin bar under the wall text shows blocks built, drawn with a CSS gradient so the status chip stays two lines */
function wallBar() {
  const f = wallSt.totalBlocks ? wallSt.blocks / wallSt.totalBlocks : 0;
  const el = $('wallChip'), p = (f * 100).toFixed(0);
  if (cache.wallBar !== p) { cache.wallBar = p; el.style.setProperty('--wp', p + '%'); }
}

/* ---- big centre banner ---- */
let bannerTO = 0;
function banner(title, sub, cls, ic, ms) {
  const b = $('banner');
  $('bnTitle').innerHTML = icon(ic || 'alert') + title; $('bnSub').textContent = sub || '';
  b.className = (cls || '') + ' show'; clearTimeout(bannerTO);
  bannerTO = setTimeout(() => { b.className = ''; }, ms || 3500);
}
function edgeFlash() { const e = $('edge'); e.classList.remove('flash'); void e.offsetWidth; e.classList.add('flash'); }

/* ---- objective: what should the player do next? (writes into one reusable object) ---- */
const OB = { x: 0, z: 0, color: 0xffffff, icon: 'home', text: '' };
const setOB = (x, z, color, ic, text) => { OB.x = x; OB.z = z; OB.color = color; OB.icon = ic; OB.text = text; return OB; };
const _ns = { edge: -1, k: -1, d2: 0 };
function nearestNode(type) {
  let best = null, bd = Infinity;
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i]; if (!n.alive || n.type !== type) continue;
    const d = (n.x - player.position.x) ** 2 + (n.z - player.position.z) ** 2;
    if (d < bd) { bd = d; best = n; }
  }
  return best;
}
function jungleOB(type, text) { const n = nearestNode(type); return setOB(n ? n.x : 0, n ? n.z : -30, 0x4cd964, 'tree', text); }
function computeObjective() {
  const pp = player.position, left = L.daysLeft(S.time), wallLeft = wallSt.totalBlocks - wallSt.blocks;
  const sl = L.slotFor(slots, S.house), canBuild = S.inv.mortar >= 1 && S.inv.brick >= 2;
  const hasWall = wallLeft > 0 && L.nearestSlot(edges, S.wall, pp.x, pp.z, _ns);
  let wx = 0, wz = 0;
  if (hasWall) { L.blockPos(edges[_ns.edge], _ns.k, _bpt); wx = _bpt.x; wz = _bpt.z; }
  const wallFirst = hasWall && (S.breach || !sl || left <= 3 || _ns.d2 < ((sl.x - pp.x) ** 2 + (sl.z - pp.z) ** 2));
  const BUILD = wallFirst
    ? { x: wx, z: wz, color: 0xff7b72, icon: 'wall', text: (S.breach ? 'BREACH! Finish the wall: ' : 'Stand by the red dashed edge to build the wall: ') + wallLeft + ' blocks left' }
    : sl ? { x: sl.x, z: sl.z, color: 0xffffff, icon: 'home', text: 'Stand in the WHITE ring to build (1 mortar + 2 bricks per block)' } : null;
  if (canBuild && BUILD) return setOB(BUILD.x, BUILD.z, BUILD.color, BUILD.icon, BUILD.text);
  const MIX = { x: MIXER.x, z: MIXER.z, color: 0xf28c28, icon: 'mixer' };
  const mix = (text) => setOB(MIX.x, MIX.z, MIX.color, MIX.icon, text);
  if (S.mixer.out > 0 && total() < cap()) return mix('Step in the ORANGE ring to pick up your mortar');
  if ((S.inv.graut > 0 && S.mixer.g < 10) || (S.inv.sand > 0 && S.mixer.s < 20)) return mix('Drop Graut + Sand in the Mixer (ORANGE ring)');
  const mixing = S.mixer.g >= 1 && S.mixer.s >= 2;
  const mortarSoon = S.inv.mortar >= 1 || S.mixer.out > 0 || mixing;
  if (!BUILD && wallLeft === 0) {                 // nothing to build: land is the next goal
    const b = buyables[0];
    if (b) return setOB(L.cellCX(b[0]), L.cellCZ(b[1]), 0xffd24a, 'land', S.coins >= curCost ? 'Stand still on a glowing plot to buy more land' : 'Need ' + curCost + ' coins for the next plot. Build houses to earn them');
  }
  if (mortarSoon && S.inv.brick < 2) return jungleOB('brick', 'Chop bricks (they go to the house or wall, not the mixer)');
  if (mortarSoon) return mix('Mixer is making mortar… wait in the ORANGE ring');
  if (total() >= cap() && BUILD) return setOB(BUILD.x, BUILD.z, BUILD.color, BUILD.icon, 'Bag full! Build, or empty into the Mixer');
  if (S.inv.graut + S.mixer.g < 1) return jungleOB('graut', 'Chop a graut sack in the jungle');
  if (S.inv.sand + S.mixer.s < 2) return jungleOB('sand', 'Chop sand piles (need 2 per mortar)');
  return jungleOB('brick', 'Chop bricks in the jungle');
}

/* ---- minimap: land, walls, red dashed open edges, titans ---- */
const MINI_COL = { graut: '#c9ced6', sand: '#f0d48f', brick: '#e0623f' };
const mini = $('mini'), mctx = mini.getContext('2d'), MR = 46;
const DASH = [6, 5], SOLID = [];
let mcx = 0, mcy = 0, mk = 1, mcosY = 1, msinY = 0, mpx = 0, mpz = 0, mc = 0;
function mapXY(x, z) {                 // world -> minimap pixels (turns with the camera)
  const wx = (x - mpx) * mk, wz = (z - mpz) * mk;
  mcx = mc + wx * mcosY - wz * msinY; mcy = mc + wx * msinY + wz * mcosY;
}
function mapDot(x, z, col, r, clampIt) {
  const wx = (x - mpx) * mk, wz = (z - mpz) * mk;
  let dx = wx * mcosY - wz * msinY, dz = wx * msinY + wz * mcosY; const d = Math.hypot(dx, dz), lim = mc - 12;
  if (d > lim) { if (!clampIt) return; dx = dx / d * lim; dz = dz / d * lim; }
  mctx.fillStyle = col; mctx.beginPath(); mctx.arc(mc + dx, mc + dz, r, 0, 6.283); mctx.fill();
}
function drawMini() {
  const Wd = mini.width, pp = player.position;
  mc = Wd / 2; mk = mc / MR; mpx = pp.x; mpz = pp.z; mcosY = Math.cos(cam.yaw); msinY = Math.sin(cam.yaw);
  mctx.clearRect(0, 0, Wd, Wd);
  mctx.save(); mctx.beginPath(); mctx.arc(mc, mc, mc - 2, 0, 6.283); mctx.clip();
  mctx.fillStyle = 'rgba(25,55,30,.88)'; mctx.fillRect(0, 0, Wd, Wd);
  const h = L.HALF;
  for (let c = 0; c < L.COLS; c++) for (let r = 0; r < L.ROWS; r++) {     // owned plots (tan) and buyable plots (gold outline)
    const own = owned[c * L.ROWS + r] === 1;
    let isBuy = false; if (!own) for (let i = 0; i < buyables.length; i++) if (buyables[i][0] === c && buyables[i][1] === r) { isBuy = true; break; }
    if (!own && !isBuy) continue;
    const x0 = L.cellCX(c) - h, z0 = L.cellCZ(r) - h;
    mapXY(x0, z0); mctx.beginPath(); mctx.moveTo(mcx, mcy);
    mapXY(x0 + L.CS, z0); mctx.lineTo(mcx, mcy); mapXY(x0 + L.CS, z0 + L.CS); mctx.lineTo(mcx, mcy); mapXY(x0, z0 + L.CS); mctx.lineTo(mcx, mcy); mctx.closePath();
    if (own) { mctx.fillStyle = 'rgba(216,196,154,.55)'; mctx.fill(); }
    else { mctx.strokeStyle = 'rgba(255,210,74,.9)'; mctx.lineWidth = 2; mctx.setLineDash(SOLID); mctx.stroke(); }
  }
  for (let i = 0; i < nodes.length; i++) if (nodes[i].alive) mapDot(nodes[i].x, nodes[i].z, MINI_COL[nodes[i].type], 3.5, false);
  mctx.lineWidth = 4; mctx.lineCap = 'butt';
  for (let i = 0; i < edges.length; i++) {                                   // walls: red dashed = open, solid = built
    const e = edges[i], m = L.segMask(S.wall, e);
    const ax = e.ax === 0 ? e.a : e.line, az = e.ax === 0 ? e.line : e.a, bx = e.ax === 0 ? e.b : e.line, bz = e.ax === 0 ? e.line : e.b;
    if (m !== L.FULL) {
      mapXY(ax, az); mctx.beginPath(); mctx.moveTo(mcx, mcy); mapXY(bx, bz); mctx.lineTo(mcx, mcy);
      mctx.strokeStyle = '#ff3b3b'; mctx.setLineDash(DASH); mctx.stroke();
    }
    if (m !== 0) {
      mctx.setLineDash(SOLID); mctx.strokeStyle = '#ffffff';
      for (let k = 0; k < L.BPS; k++) {
        if (!((m >> k) & 1)) continue;
        const u0 = e.a + k * L.BLK, u1 = u0 + L.BLK;
        mapXY(e.ax === 0 ? u0 : e.line, e.ax === 0 ? e.line : u0); mctx.beginPath(); mctx.moveTo(mcx, mcy);
        mapXY(e.ax === 0 ? u1 : e.line, e.ax === 0 ? e.line : u1); mctx.lineTo(mcx, mcy); mctx.stroke();
      }
    }
  }
  mctx.setLineDash(SOLID);
  const sl = L.slotFor(slots, S.house);
  mapDot(MIXER.x, MIXER.z, '#f28c28', 9, true); if (sl) mapDot(sl.x, sl.z, '#ffffff', 9, true);
  if (ws.phase === 'warn' && !S.breach) {                                    // red dots where the titans will appear
    const blink = Math.floor(t * 4) % 2 === 0;
    for (let i = 0; i < pendN; i++) mapDot(pendX[i], pendZ[i], blink ? '#ff3b3b' : '#ffb3b0', 6, true);
  }
  for (let i = 0; i < titans.length; i++) if (titans[i].alive && !titans[i].leaving) mapDot(titans[i].x, titans[i].z, '#ff3b3b', 6, true);
  mctx.restore();
  mctx.fillStyle = '#4a90e2'; mctx.strokeStyle = '#fff'; mctx.lineWidth = 3;
  mctx.beginPath(); mctx.arc(mc, mc, 8, 0, 6.283); mctx.fill(); mctx.stroke();
}
const _ft = new THREE.Vector3();
function floatText(pos, txt) {
  _ft.copy(pos); _ft.y += 2; _ft.project(camera);
  const e = document.createElement('div'); e.className = 'float'; e.innerHTML = txt;
  e.style.left = ((_ft.x + 1) / 2 * innerWidth) + 'px'; e.style.top = ((1 - _ft.y) / 2 * innerHeight) + 'px';
  document.body.appendChild(e); setTimeout(() => e.remove(), 900);
}
const floatAt = (x, z, txt) => { _v3.set(x, 0, z); floatText(_v3, txt); };

const ACH = [
  { id: 'house1', icon: 'home', name: 'First home', desc: 'Finish your first house', ok: (s) => s.stats.houses >= 1 },
  { id: 'house5', icon: 'home', name: 'Builder', desc: 'Finish 5 houses', ok: (s) => s.stats.houses >= 5 },
  { id: 'blocks50', icon: 'brick', name: 'Bricklayer', desc: 'Place 50 blocks', ok: (s) => s.stats.blocks >= 50 },
  { id: 'graut50', icon: 'graut', name: 'Cement hoarder', desc: 'Collect 50 graut', ok: (s) => s.stats.graut >= 50 },
  { id: 'mortar25', icon: 'mortar', name: 'Mixmaster', desc: 'Make 25 batches of mortar', ok: (s) => s.stats.mortar >= 25 },
  { id: 'lucky10', icon: 'sparkle', name: 'Lucky streak', desc: 'Land 10 lucky hits', ok: (s) => s.stats.lucky >= 10 },
  { id: 'wall1', icon: 'wall', name: 'First brick wall', desc: 'Finish your first wall segment', ok: (s) => s.stats.walls >= 1 },
  { id: 'wallfull', icon: 'shield', name: 'Fortress', desc: 'Close every outer edge of your land', ok: (s) => s.stats.fullWalls >= 1 },
  { id: 'wave1', icon: 'titan', name: 'Wave survivor', desc: 'Survive a titan wave without dying', ok: (s) => s.stats.waves >= 1 },
  { id: 'deadline1', icon: 'flag', name: 'Deadline survivor', desc: 'Survive a 15-day deadline', ok: (s) => s.stats.deadlines >= 1 },
];
function checkAch() {
  for (const a of ACH) {
    if (S.ach[a.id] || !a.ok(S)) continue;
    S.ach[a.id] = 1; play('upgrade');
    floatText(player.position, icon('trophy') + ' ' + a.name);
  }
}
const UP = [
  { k: 'axe', icon: 'axe', name: 'Stronger Axe', desc: 'More damage per hit' },
  { k: 'cap', icon: 'bag', name: 'Bigger Bag', desc: '+5 carry space' },
  { k: 'speed', icon: 'boots', name: 'Faster Boots', desc: 'Move faster' },
  { k: 'mixer', icon: 'mixer', name: 'Turbo Mixer', desc: 'Mix mortar faster' },
  { k: 'reach', icon: 'magnet', name: 'Long Reach', desc: 'Chop from farther away' },
];
const upCost = (k) => Math.round(60 * Math.pow(1.7, S.up[k]));
const tierCost = () => (S.wallTier < 2 ? L.WALL_TIERS[S.wallTier + 1].cost : 0);
function renderUp() {
  let html = UP.map((u) => {
    const lvl = S.up[u.k], max = lvl >= 10, c = upCost(u.k);
    const pips = Array.from({ length: 10 }, (_, i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('');
    const label = max ? 'MAX' : icon('coin') + '<span>' + c + '</span>';
    return `<div class="row"><div class="badge">${icon(u.icon)}</div>
      <div class="info"><b>${u.name}</b>Level ${lvl}/10 · ${u.desc}<div class="lvl">${pips}</div></div>
      <button class="buy" data-k="${u.k}" ${max || S.coins < c ? 'disabled' : ''}>${label}</button></div>`;
  }).join('');
  // wall tier: unlocked by surviving a deadline, bought with coins
  const cur = L.WALL_TIERS[S.wallTier], nxt = L.WALL_TIERS[S.wallTier + 1];
  let btn, desc;
  if (!nxt) { btn = '<button class="buy" disabled>MAX</button>'; desc = 'Hardest to break'; }
  else if (S.tierUnlock >= S.wallTier + 1) {
    btn = `<button class="buy" data-k="wall" ${S.coins < nxt.cost ? 'disabled' : ''}>${icon('coin')}<span>${nxt.cost}</span></button>`; desc = 'Upgrade to ' + nxt.name + ' (breakers need longer)';
  } else { btn = `<button class="buy" disabled>${icon('lock')}</button>`; desc = 'Survive a deadline to unlock ' + nxt.name; }
  html += `<div class="row tierrow"><div class="badge">${icon('wall')}</div><div class="info"><b>Wall: ${cur.name}</b>${desc}<div class="lvl">${[0, 1, 2].map((i) => `<i class="${i <= S.wallTier ? 'on' : ''}"></i>`).join('')}</div></div>${btn}</div>`;
  $('upList').innerHTML = html;
}
function buyTier() {
  if (S.wallTier >= 2 || S.tierUnlock < S.wallTier + 1) return false;
  const c = L.WALL_TIERS[S.wallTier + 1].cost; if (S.coins < c) return false;
  S.coins -= c; S.wallTier++; play('upgrade'); rebuildWalls(); refreshHUD(); renderUp(); save();
  banner(L.WALL_TIERS[S.wallTier].name + ' wall', 'All your walls are upgraded', 'green', 'wall', 2500);
  return true;
}
$('upList').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-k]'); if (!btn || btn.disabled) return;
  const k = btn.dataset.k;
  if (k === 'wall') { buyTier(); return; }
  const c = upCost(k); if (S.up[k] >= 10 || S.coins < c) return;
  S.coins -= c; S.up[k]++; play('upgrade'); refreshHUD(); renderUp(); save();
});
$('upBtn').onclick = () => { play('button_click'); renderUp(); $('modal').style.display = 'flex'; };
$('close').onclick = () => { play('button_click'); $('modal').style.display = 'none'; };
function paintToggles() {
  $('sfxToggle').textContent = sfxOn ? 'On' : 'Off';
  $('sfxToggle').classList.toggle('off', !sfxOn);
  $('musicToggle').textContent = musicOn ? 'On' : 'Off';
  $('musicToggle').classList.toggle('off', !musicOn);
  $('arrowToggle').textContent = S.arrow ? 'On' : 'Off';
  $('arrowToggle').classList.toggle('off', !S.arrow);
}
$('sfxToggle').onclick = () => { sfxOn = !sfxOn; S.sfx = sfxOn; if (!sfxOn) { mixLoop(false); rumble(0); } paintToggles(); play('button_click'); save(); };
$('musicToggle').onclick = () => { musicOn = !musicOn; S.music = musicOn; paintToggles(); play('button_click'); save(); };
$('arrowToggle').onclick = () => { S.arrow = !S.arrow; paintToggles(); play('button_click'); save(); };
$('volSlider').oninput = (e) => { S.vol = +e.target.value; sfxGain.gain.value = S.vol / 100; $('volVal').textContent = S.vol + '%'; save(); };
$('volSlider').onchange = () => play('coin');
function renderSettings() {
  $('volSlider').value = S.vol; $('volVal').textContent = S.vol + '%';
  paintToggles();
  const st = S.stats;
  const rows = [['graut', 'Graut collected', st.graut], ['sand', 'Sand collected', st.sand], ['brick', 'Bricks collected', st.brick],
    ['mortar', 'Mortar batches', st.mortar], ['brick', 'Blocks placed', st.blocks], ['home', 'Houses finished', st.houses], ['sparkle', 'Lucky hits', st.lucky],
    ['wall', 'Wall segments finished', st.walls], ['wall', 'Wall blocks placed', st.wallBlocks], ['land', 'Plots bought', st.plots],
    ['titan', 'Waves survived', st.waves], ['flag', 'Deadlines survived', st.deadlines], ['alert', 'Times caught by a titan', st.deaths]];
  $('statList').innerHTML = rows.map(([ic, label, v]) =>
    `<div class="srow"><span class="sl">${icon(ic)}</span><span class="sg">${label}</span><span class="sv">${v}</span></div>`).join('');
  const got = ACH.filter((a) => S.ach[a.id]).length;
  $('achCount').textContent = got + '/' + ACH.length;
  $('achList').innerHTML = ACH.map((a) => {
    const on = !!S.ach[a.id];
    return `<div class="srow${on ? ' got' : ''}"><span class="sl">${icon(a.icon)}</span>`
      + `<span class="sg"><b>${a.name}</b>${a.desc}</span><span class="sl">${icon(on ? 'check' : 'lock')}</span></div>`;
  }).join('');
}
$('settingsBtn').onclick = () => { play('button_click'); renderSettings(); $('setg').style.display = 'flex'; };
$('setClose').onclick = () => { play('button_click'); $('setg').style.display = 'none'; };
$('creditsBtn').onclick = () => { play('button_click'); $('credits').style.display = 'flex'; };
$('creditsClose').onclick = () => { play('button_click'); $('credits').style.display = 'none'; };
let resetArmed = false;
$('resetBtn').onclick = () => {
  if (!resetArmed) {
    resetArmed = true; $('resetBtn').textContent = 'Tap again to erase everything';
    setTimeout(() => { resetArmed = false; $('resetBtn').textContent = 'Reset progress'; }, 3000);
    return;
  }
  const keep = { sfx: S.sfx, music: S.music, vol: S.vol, arrow: S.arrow, tut: 1 };
  localStorage.removeItem(SAVE_KEY);
  try { localStorage.setItem(SAVE_KEY, JSON.stringify({ ...L.loadSave({}), ...keep })); } catch (e) {}
  location.reload();
};
// Home: teleport to the base, between the Mixer and the house plot
$('homeBtn').onclick = () => {
  play('button_click'); burst(player.position.x, 1, player.position.z, 0xffffff, 8);
  player.position.set(HOME.x, 0, HOME.z); focus.set(HOME.x, 0, HOME.z - 1);
  cam.tYaw = 0; cam.tPitch = CAM_PITCH; cam.tDist = CAM_DIST;
  burst(HOME.x, 1, HOME.z, 0xffc93c, 12); buzz(20);
};
/* anything that freezes the world: the first-run guide, the death screen, the deadline result */
let pauseDeath = false, pauseDl = false, pauseTut = false;
const isPaused = () => pauseDeath || pauseDl || pauseTut;
$('helpBtn').onclick = () => { play('button_click'); $('tut').style.display = 'flex'; pauseTut = true; };
$('tutOk').onclick = () => { play('button_click'); S.tut = 1; $('tut').style.display = 'none'; pauseTut = false; save(); };
onResumeHook = () => { last = performance.now(); };

/* ================= CONTROLS ================= */
const joy = { x: 0, y: 0 }, keys = {};
addEventListener('keydown', (e) => { keys[e.key.toLowerCase()] = true; });
addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });
{
  const zone = $('joyzone'), base = $('joybase'), knob = $('knob'); let id = null;
  const move = (e) => {
    const r = base.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const max = r.width * 0.4; // knob travel scales with the joystick size
    let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy);
    if (d > max) { dx = dx / d * max; dy = dy / d * max; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    joy.x = dx / max; joy.y = dy / max;
  };
  const end = (e) => {
    if (e && e.pointerId !== id) return;
    id = null; joy.x = joy.y = 0; knob.style.transform = '';
  };
  zone.addEventListener('pointerdown', (e) => {
    if (id !== null) return; id = e.pointerId;
    try { zone.setPointerCapture(id); } catch (err) {} move(e);
  });
  zone.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); });
  zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
  zone.addEventListener('lostpointercapture', end);
  const prev = resetInputs;
  resetInputs = () => { prev(); id = null; joy.x = joy.y = 0; knob.style.transform = ''; ptrs.clear(); pinchD = 0; };
}

/* ---- camera: drag anywhere to turn, pinch to zoom (no buttons). A short tap on a glowing plot buys it. ---- */
const CAM_PITCH = Math.atan2(15, 11), CAM_DIST = Math.hypot(15, 11); // the original fixed view
const PITCH_MIN = 0.3, PITCH_MAX = 1.35, DIST_MIN = 6, DIST_MAX = 40;
const cam = { yaw: 0, pitch: CAM_PITCH, dist: CAM_DIST, tYaw: 0, tPitch: CAM_PITCH, tDist: CAM_DIST };
const focus = new THREE.Vector3(player.position.x, 0, player.position.z - 1);
const ptrs = new Map(); let pinchD = 0;
const tap = { on: false, x: 0, y: 0, t: 0, moved: 0 };
function groundAt(cx, cy, out) {       // screen point -> ground (y = 0)
  _v3.set(cx / innerWidth * 2 - 1, -(cy / innerHeight * 2 - 1), 0.5).unproject(camera).sub(camera.position);
  if (_v3.y > -1e-4) return false;
  const k = -camera.position.y / _v3.y; out.x = camera.position.x + _v3.x * k; out.z = camera.position.z + _v3.z * k; return true;
}
const _gp = { x: 0, z: 0 };
function onTap(cx, cy) {
  if (isPaused() || !groundAt(cx, cy, _gp)) return;
  const c = L.colOf(_gp.x), r = L.rowOf(_gp.z);
  for (let i = 0; i < buyables.length; i++) if (buyables[i][0] === c && buyables[i][1] === r) { buyPlot(c, r, true); return; }
}
{
  const cv = renderer.domElement; cv.style.touchAction = 'none';
  const spread = () => { const [a, b] = [...ptrs.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
  cv.addEventListener('pointerdown', (e) => {
    try { cv.setPointerCapture(e.pointerId); } catch (err) {}
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 1) { tap.on = true; tap.x = e.clientX; tap.y = e.clientY; tap.t = performance.now(); tap.moved = 0; } else tap.on = false;
    if (ptrs.size === 2) pinchD = spread();
  });
  cv.addEventListener('pointermove', (e) => {
    const p = ptrs.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (ptrs.size === 1) {            // one finger / mouse drag: turn and tilt
      tap.moved += Math.abs(dx) + Math.abs(dy);
      cam.tYaw -= dx * 0.006; cam.tPitch = clamp(cam.tPitch + dy * 0.005, PITCH_MIN, PITCH_MAX);
    } else if (ptrs.size >= 2) {      // two fingers: pinch to zoom
      const d = spread(); if (pinchD > 0) cam.tDist = clamp(cam.tDist * pinchD / d, DIST_MIN, DIST_MAX); pinchD = d;
    }
  });
  const up = (e) => {
    const was = ptrs.size === 1 && ptrs.has(e.pointerId);
    ptrs.delete(e.pointerId); pinchD = ptrs.size === 2 ? spread() : 0;
    if (was && tap.on && e.type === 'pointerup' && tap.moved < 14 && performance.now() - tap.t < 400) onTap(e.clientX, e.clientY);
    tap.on = false;
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('lostpointercapture', up);
  cv.addEventListener('wheel', (e) => { // desktop: wheel or trackpad pinch
    e.preventDefault(); cam.tDist = clamp(cam.tDist * Math.exp(e.deltaY * 0.0012), DIST_MIN, DIST_MAX);
  }, { passive: false });
}

/* ================= WAVES, DEADLINE, DEATH ================= */
const ws = L.makeWave();
const PEND_MAX = 8, pendX = new Float32Array(PEND_MAX), pendZ = new Float32Array(PEND_MAX), pendT = new Uint8Array(PEND_MAX); let pendN = 0;
let waveDied = false;
function onWaveWarn() {
  pendN = L.waveSize(S, Math.random); if (pendN > PEND_MAX) pendN = PEND_MAX;
  const first = S.stats.waves === 0 && S.cycle === 0;
  for (let i = 0; i < pendN; i++) {
    const r = Math.random();
    pendT[i] = first ? (r < 0.6 ? TT.WANDERER : TT.HUNTER) : r < 0.4 ? TT.WANDERER : r < 0.75 ? TT.HUNTER : TT.BREAKER;
    for (let tries = 0; tries < 12; tries++) {
      pendX[i] = rnd(-62, 62); pendZ[i] = rnd(-86, -58);
      if (Math.hypot(pendX[i] - player.position.x, pendZ[i] - player.position.z) > 45) break;
    }
  }
  banner('Titans incoming', pendN + (pendN === 1 ? ' titan' : ' titans') + ' from the jungle. Get behind the wall!', 'red', 'titan', 6500);
  edgeFlash(); sfxWarn(); buzz([80, 60, 80]);
}
function onWaveSpawn() {
  for (let i = 0; i < pendN; i++) spawnTitan(pendT[i], pendX[i], pendZ[i], false);
  S.hardWave = false; waveDied = false; pendN = 0;
  edgeFlash(); save();
}
function onWaveEnd() {
  clearTitans(false);
  if (!waveDied) {
    S.stats.waves++;
    banner('Wave survived', 'The titans leave. Next wave in 5 minutes', 'green', 'shield', 3500); play('house_complete');
  } else banner('The titans leave', 'Next wave in 5 minutes', '', 'titan', 3000);
  save();
}
function startBreach(fromLoad) {
  S.breach = true; clearTitans(true); ws.phase = 'idle'; pendN = 0;
  let n = 0;
  for (let i = 0; i < edges.length && n < TT.MAX_TITANS; i++) {         // a Hunter walks out of every open edge
    const e = edges[i], m = L.segMask(S.wall, e); if (m === L.FULL) continue;
    L.gapPoint(e, m, _bpt);
    if (spawnTitan(TT.HUNTER, _bpt.x - e.nx * 2.5, _bpt.z - e.nz * 2.5, true)) n++;
  }
  if (!fromLoad) {
    banner('The wall was not finished!', 'Titans breach every open edge. Finish the wall or run!', 'red', 'alert', 7000);
    edgeFlash(); sfxWarn(); buzz([100, 60, 100, 60, 100]);
  }
  save();
}
function endBreach() { S.breach = false; clearTitans(false); }
function surviveDeadline(afterBreach) {
  const bonus = L.deadlineBonus(S.cycle);
  S.coins += bonus; S.stats.deadlines++; S.cycle++;
  const unlocked = S.tierUnlock < 2; if (unlocked) S.tierUnlock++;
  S.time = 0; S.warned = {}; S.hardWave = true; S.nextWave = Math.min(S.nextWave, 40); S.breach = false;
  play('house_complete'); setTimeout(() => play('coin'), 500); buzz([60, 40, 60]);
  [0xffc93c, 0x4cd964, 0xffffff, 0x4a90e2].forEach((c) => burst(player.position.x, 1.5, player.position.z, c, 14, 6));
  $('dlTitle').textContent = 'Deadline survived!';
  $('dlMsg').innerHTML = (afterBreach ? 'You finished the wall while the titans were inside.' : 'Every edge was walled by Day 15.') + '<br>Bonus: <b>+' + bonus + ' coins</b>';
  $('dlSub').textContent = 'Day 1 of cycle ' + (S.cycle + 1) + ' begins. The first wave of the new cycle is harder.';
  const tb = $('dlTier');
  if (S.tierUnlock > S.wallTier) {
    const nx = L.WALL_TIERS[S.wallTier + 1];
    tb.style.display = ''; tb.innerHTML = icon('wall') + ' Upgrade wall to ' + nx.name + ' · ' + nx.cost + ' coins'; tb.disabled = S.coins < nx.cost;
    $('dlMsg').innerHTML += '<br>New wall tier unlocked: <b>' + nx.name + '</b>';
  } else tb.style.display = 'none';
  $('dl').style.display = 'flex'; pauseDl = true;
  refreshHUD(); checkAch(); save();
}
$('dlOk').onclick = () => { play('button_click'); $('dl').style.display = 'none'; pauseDl = false; last = performance.now(); };
$('dlTier').onclick = () => { if (buyTier()) { $('dlTier').style.display = 'none'; } };

function die() {
  S.stats.deaths++; waveDied = true;
  let lost = 0;
  for (const k of ['graut', 'sand', 'brick', 'mortar']) { const l = Math.floor(S.inv[k] / 2); S.inv[k] -= l; lost += l; }
  const wasBreach = S.breach;
  if (wasBreach) {                      // the hunt ends when the player dies; no progress is wiped
    endBreach(); S.time = 12 * L.DAY_LEN; S.breach = false; S.warned = { 10: 1 };
  } else clearTitans(false);
  player.position.set(HOME.x, 0, HOME.z); focus.set(HOME.x, 0, HOME.z - 1); resetInputs();
  sfxDeath(); rumble(0); buzz([200, 80, 200]); shake = 1;
  $('deathTitle').textContent = wasBreach ? 'The titans caught you' : 'A titan got you';
  $('deathMsg').innerHTML = lost > 0 ? 'You lost <b>' + lost + '</b> bag items (half of what you carried). Coins are untouched.' : 'Your bag was empty, so nothing was lost.';
  $('deathSub').textContent = wasBreach ? 'The titans withdrew. You get 3 more days (Day 13) to finish the wall.' : 'You get 5 seconds of protection after you respawn.';
  $('death').style.display = 'flex'; pauseDeath = true;
  refreshHUD(); save();
}
$('deathOk').onclick = () => { play('button_click'); $('death').style.display = 'none'; pauseDeath = false; protect = 5; last = performance.now(); };

function buyPlot(c, r, byTap) {
  const cost = L.plotCost(L.countOwned(owned));
  if (S.coins < cost) { if (byTap) floatAt(L.cellCX(c), L.cellCZ(r), 'Need ' + cost + ' coins'); return false; }
  S.coins -= cost; S.land.push(L.cellKey(c, r)); S.stats.plots++;
  const newOwned = L.makeOwned(S.land), back = L.dropInteriorWalls(L.computeEdges(newOwned), S.wall);
  if (back > 0) { S.inv.mortar += back; S.inv.brick += back * 2; }       // walls that ended up inside the land are salvaged
  recomputeLand();
  play('upgrade'); buzz([40, 30, 40]);
  burst(L.cellCX(c), 1.2, L.cellCZ(r), 0xffd24a, 22, 7); floatAt(L.cellCX(c), L.cellCZ(r), icon('land') + ' New plot!');
  banner('New plot unlocked', '+' + L.SLOTS_PER_PLOT + ' house plots, and ' + Math.max(0, edges.length - 4) + ' wall segments now need walls' + (back ? '. Salvaged ' + back + ' mortar + ' + back * 2 + ' bricks' : ''), 'amber', 'land', 4200);
  refreshHUD(); save();
  return true;
}

/* ================= GAME LOOP ================= */
let last = performance.now(), swingCd = 0, swingT = 1, xferT = 0, buildT = 0, hudT = 0, saveT = 0, warnT = 0, mixProg = 0, t = 0, standT = 0, skyT = 0, lightN = -1, nearTitan = false;
const camTarget = new THREE.Vector3();

function collect(n) {
  const crit = Math.random() < 0.15; // lucky hit = double drop
  const amt = Math.min(crit ? 4 : 2, cap() - total());
  S.inv[n.type] += amt; S.stats[n.type] += amt; if (crit) S.stats.lucky++; play(NODE[n.type].snd);
  floatText(n.mesh.position, (crit ? icon('sparkle') + ' LUCKY ' : '') + '+' + amt + ' ' + NODE[n.type].name);
  burst(n.x, 0.6, n.z, NODE[n.type].col, crit ? 18 : 9); buzz(15);
  n.alive = false; n.mesh.visible = false; n.respawn = 5; refreshHUD();
}
function completeHouse() {
  addRoof(S.house);
  const reward = 150 + 100 * S.house;
  S.coins += reward; S.house++; S.pieces = 0; S.stats.houses++;
  play('house_complete'); setTimeout(() => play('coin'), 500); buzz([60, 40, 60]);
  [0xffc93c, 0xe5484d, 0x4cd964, 0x4a90e2, 0xffffff].forEach((c) => burst(player.position.x, 1.5, player.position.z, c, 14, 6));
  floatText(player.position, icon('home') + ' +' + reward + ' coins');
  movePlotRing(); refreshHUD(); renderUp(); save();
}
function placeWallBlock(ei, k) {
  const e = edges[ei], m = L.segMask(S.wall, e), nm = m | (1 << k);
  S.inv.mortar--; S.inv.brick -= 2; S.wall[e.key] = nm; S.stats.wallBlocks++; S.stats.blocks++; buildT = 0.35;
  L.blockPos(e, k, _bpt); buildPlace(); buzz(30); burst(_bpt.x, 1.4, _bpt.z, 0xd9d2c5, 12);
  rebuildWalls();
  if (nm === L.FULL) {
    S.stats.walls++; play('house_complete'); burst(_bpt.x, 2.2, _bpt.z, 0x4cd964, 14, 5);
    floatAt(_bpt.x, _bpt.z, icon('wall') + ' Segment done ' + wallSt.done + '/' + wallSt.segs);
  } else floatAt(_bpt.x, _bpt.z, 'Wall ' + L.pop4(nm) + '/' + L.BPS);
  if (!wasComplete && wallSt.done === wallSt.segs) {
    wasComplete = true; S.stats.fullWalls++;
    banner('Wall complete!', S.breach ? 'Hold on, the titans are leaving' : 'Every edge is closed. Hold until Day 15 for the bonus', 'green', 'shield', 4500);
  }
  save();
}
const WARN_TXT = {
  10: ['Day 10: wall check', 'Five days to go. Close every red edge before Day 15.', 'amber'],
  13: ['Day 13: two days left', 'Finish the wall now. Open edges will be breached on Day 15!', 'red'],
  14: ['Day 14: last day!', 'Titans breach every open edge when the day ends.', 'red'],
};
function checkWarnings() {
  const d = L.dayOf(S.time);
  for (let wi = 0; wi < L.WARN_DAYS.length; wi++) {
    const w = L.WARN_DAYS[wi];
    if (d < w || S.warned[w]) continue;
    S.warned[w] = 1;
    if (wallSt.done === wallSt.segs) continue;                     // nothing to warn about
    const [ti, su, cls] = WARN_TXT[w];
    banner(ti, 'Wall ' + wallSt.done + '/' + wallSt.segs + '. ' + su, cls, 'alert', 6000); play('upgrade'); buzz([60, 40, 60]);
    if (w >= 13) edgeFlash();
  }
}

const dayBgTmp = new THREE.Color();
function applyDaylight(n) {
  if (Math.abs(n - lightN) < 0.004) return; lightN = n;
  hemi.intensity = 1.7 - 1.05 * n; sun.intensity = 2.2 - 1.6 * n;
  dayBgTmp.copy(DAY_BG).lerp(NIGHT_BG, n); scene.background.copy(dayBgTmp); scene.fog.color.copy(dayBgTmp);
}

function update(dt, rdt) {
  t += dt; updateFx(dt); stompCd -= dt;
  /* ---- clocks (real seconds; they only run while the app is visible and no result screen is open) ---- */
  if (!S.breach) {
    S.time = Math.min(S.time + rdt, L.CYCLE_LEN);
    const ev = L.tickWave(S, ws, rdt);
    if (ev === 'warn') onWaveWarn(); else if (ev === 'spawn') onWaveSpawn(); else if (ev === 'end') onWaveEnd();
    checkWarnings();
    if (S.time >= L.CYCLE_LEN) { if (L.wallComplete(edges, S.wall)) surviveDeadline(false); else startBreach(false); }
  }
  protect = Math.max(0, protect - rdt);
  player.visible = protect <= 0 || Math.floor(t * 12) % 2 === 0;

  const kx = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0);
  const kz = (keys.s || keys.arrowdown ? 1 : 0) - (keys.w || keys.arrowup ? 1 : 0);
  let ix = joy.x + kx, iz = joy.y + kz; const mag = Math.hypot(ix, iz);
  if (mag > 1) { ix /= mag; iz /= mag; }
  const moving = mag > 0.08, pp = player.position;
  if (keys.q) cam.tYaw -= dt * 1.8; if (keys.e) cam.tYaw += dt * 1.8;
  // joystick "up" always means "away from the camera", whichever way the camera is turned
  const cyw = Math.cos(cam.yaw), syw = Math.sin(cam.yaw);
  const wx = ix * cyw + iz * syw, wz = -ix * syw + iz * cyw;
  if (moving) { pp.x += wx * speed() * dt; pp.z += wz * speed() * dt; }
  pp.x = clamp(pp.x, -80, 80); pp.z = clamp(pp.z, -72, 84);
  for (let i = 0; i < treePts.length; i++) {
    const tr = treePts[i], dx = pp.x - tr.x, dz = pp.z - tr.z, d2 = dx * dx + dz * dz;
    if (d2 < 0.8 && d2 > 0.0001) { const d = Math.sqrt(d2), push = (0.9 - d); pp.x += dx / d * push; pp.z += dz / d * push; }
  }
  pp.y = moving ? Math.abs(Math.sin(t * 12)) * 0.12 : 0;

  // nearest resource in axe range
  const reach = 2.4 + 0.25 * S.up.reach;
  let target = null, bd = reach * reach;
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i]; if (!n.alive) continue;
    const d2 = (n.x - pp.x) ** 2 + (n.z - pp.z) ** 2;
    if (d2 < bd) { bd = d2; target = n; }
  }
  let face = null;
  if (target && !moving) face = Math.atan2(target.x - pp.x, target.z - pp.z);
  else if (moving) face = Math.atan2(wx, wz);
  if (face !== null) {
    let d = face - player.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); player.rotation.y += d * Math.min(1, dt * 12);
  }
  swingCd -= dt; warnT -= dt;
  if (target && swingCd <= 0) {
    if (total() >= cap()) { if (warnT <= 0) { warnT = 2; floatText(pp, 'Bag full!'); } }
    else {
      swingCd = 0.6; swingT = 0;
      target.hp -= 1 + S.up.axe; target.mesh.scale.setScalar(0.8);
      play('axe_hit', 0.8, 0.9 + Math.random() * 0.2); burst(target.x, 0.8, target.z, NODE[target.type].col, 3, 2);
      if (target.hp <= 0) collect(target);
    }
  }
  swingT = Math.min(1, swingT + dt * 3.5);
  axePivot.rotation.x = -0.4 + Math.sin(swingT * Math.PI) * 1.9;

  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    if (n.alive) { const s = n.mesh.scale.x + (1 - n.mesh.scale.x) * Math.min(1, dt * 10); n.mesh.scale.setScalar(s); }
    else { n.respawn -= dt; if (n.respawn <= 0) { const p = freeSpot(); n.x = p.x; n.z = p.z; n.mesh.position.set(p.x, 0, p.z); n.hp = 3; n.alive = true; n.mesh.visible = true; n.mesh.scale.setScalar(1); } }
  }

  // ---- mixer ----
  const nearMixer = (pp.x - MIXER.x) ** 2 + (pp.z - MIXER.z) ** 2 < 3.8 * 3.8;
  xferT -= dt;
  if (nearMixer && xferT <= 0) {
    if (S.inv.graut > 0 && S.mixer.g < 10) { S.inv.graut--; S.mixer.g++; xferT = 0.12; }
    else if (S.inv.sand > 0 && S.mixer.s < 20) { S.inv.sand--; S.mixer.s++; xferT = 0.12; }
    else if (S.mixer.out > 0 && total() < cap()) { S.mixer.out--; S.inv.mortar++; xferT = 0.12; }
  }
  const mixing = S.mixer.g >= 1 && S.mixer.s >= 2 && S.mixer.out < 10;
  if (mixing) {
    mixProg += dt / mixTime(); drumSpin.rotation.x += dt * 5;
    if (mixProg >= 1) { mixProg = 0; S.mixer.g--; S.mixer.s -= 2; S.mixer.out++; S.stats.mortar++; mixDone(); burst(MIXER.x, 2.2, MIXER.z, 0xf28c28, 8); }
  }
  mixLoop(mixing && (pp.x - MIXER.x) ** 2 + (pp.z - MIXER.z) ** 2 < 25 * 25);

  // ---- building: walls and houses share one mechanic (1 mortar + 2 bricks per block, auto-built while you stand there) ----
  const plot = L.slotFor(slots, S.house), need = needFor(S.house);
  const nearPlot = !!plot && (pp.x - plot.x) ** 2 + (pp.z - plot.z) ** 2 < 4.2 * 4.2;
  const wallLeft = wallSt.totalBlocks - wallSt.blocks;
  const haveSlot = wallLeft > 0 && L.nearestSlot(edges, S.wall, pp.x, pp.z, _ns);
  const nearWall = haveSlot && _ns.d2 < 3.4 * 3.4;
  buildT -= dt;
  if (buildT <= 0 && S.inv.mortar >= 1 && S.inv.brick >= 2) {
    if (nearWall && !(nearPlot && _ns.d2 > 3.0 * 3.0)) placeWallBlock(_ns.edge, _ns.k);
    else if (nearPlot && S.pieces < need) {
      S.inv.mortar--; S.inv.brick -= 2; addPiece(S.house, S.pieces); S.pieces++; S.stats.blocks++; buildT = 0.35;
      buildPlace(); buzz(30); burst(plot.x, 1.2, plot.z, 0xd9d2c5, 12);
      floatAt(plot.x, plot.z, 'Built! ' + S.pieces + '/' + need);
      if (S.pieces >= need) completeHouse();
    }
  }
  // wall complete check while the titans are inside: they leave and the deadline is survived
  if (S.breach && wallSt.done === wallSt.segs) { endBreach(); surviveDeadline(true); }

  // ---- buying land: tap a glowing plot, or stand still on it for a moment ----
  let buyCell = null;
  if (buyables.length) {
    const c = L.colOf(pp.x), r = L.rowOf(pp.z);
    for (let i = 0; i < buyables.length; i++) if (buyables[i][0] === c && buyables[i][1] === r) { buyCell = buyables[i]; break; }
  }
  if (buyCell && !moving && S.coins >= curCost) {
    standT += dt;
    if (standT >= 1.1) { standT = 0; buyPlot(buyCell[0], buyCell[1], false); buyCell = null; }
  } else standT = 0;

  // ---- titans ----
  W.px = pp.x; W.pz = pp.z;
  let nearest = 1e9, rum = 0; nearTitan = false;
  for (let i = 0; i < titans.length; i++) {
    const ti = titans[i]; if (!ti.alive) continue;
    if (ti.age < RISE) ti.age += dt; else TT.stepTitan(ti, dt, W);
    if (ti.leaving) { ti.fade += ti.age < RISE ? dt : 0; if (ti.fade > 2.6) { ti.alive = false; tviews[i].g.visible = false; continue; } }
    else if (Math.hypot(ti.x - pp.x, ti.z - pp.z) > 135) { ti.alive = false; tviews[i].g.visible = false; continue; }   // far away: despawn
    drawTitan(i);
    const d = Math.hypot(ti.x - pp.x, ti.z - pp.z);
    if (!ti.leaving) {
      if (d < nearest) nearest = d;
      if (d < 30 && ti.age >= RISE) nearTitan = true;
      rum = Math.max(rum, clamp(1 - d / 75, 0, 1));
    }
    if (ti.stomp) {
      const v = clamp(1 - d / 55, 0, 1); sfxStomp(v * v);
      shake = Math.max(shake, 0.5 * v); if (d < 40) burst(ti.x, 0.2, ti.z, 0x9c8765, 4, 3);
    }
    if (ti.hit) {                          // a Breaker pounded its wall long enough: one block falls
      const e = edges[ti.seg];
      if (e) {
        const m = L.segMask(S.wall, e);
        let k = L.BPS - 1; while (k >= 0 && !((m >> k) & 1)) k--;
        if (k >= 0) {
          S.wall[e.key] = m & ~(1 << k); wasComplete = false; rebuildWalls(); L.blockPos(e, k, _bpt);
          sfxStomp(1); shake = Math.max(shake, 0.9); burst(_bpt.x, 1.5, _bpt.z, 0xb07a45, 18, 6);
          banner('A Breaker cracked the wall!', 'Rebuild the red edge. A stronger wall tier takes longer to break', 'red', 'wall', 3500);
          save();
        }
      }
    }
    if (protect <= 0 && !pauseDeath && ti.age >= RISE && TT.touches(ti, pp.x, pp.z)) { die(); break; }
  }
  rumble(titanCount() ? rum * 0.9 : 0);

  // rings and glowing plots pulse
  const pulse = 1 + Math.sin(t * 4) * 0.04; mixRing.scale.setScalar(pulse); plotRing.scale.setScalar(pulse);
  buyFrameMat.opacity = 0.65 + Math.sin(t * 3.2) * 0.3; buyFillMat.opacity = 0.1 + Math.sin(t * 3.2) * 0.06;
  for (let i = 0; i < buySprites.length; i++) if (buySprites[i].visible) buySprites[i].position.y = 3.4 + Math.sin(t * 2 + i) * 0.2;

  // guide arrow floats over the player and points at the next objective (objective is recomputed 10x a second)
  const gx = OB.x - pp.x, gz = OB.z - pp.z;
  guide.visible = S.arrow && Math.hypot(gx, gz) > 4.5;
  guide.position.set(pp.x, 2.7 + Math.sin(t * 5) * 0.12, pp.z);
  guide.rotation.y = Math.atan2(gx, gz); arrowMat.color.setHex(OB.color);

  // camera (+ stomp shake)
  const ck = Math.min(1, dt * 12);
  cam.yaw += (cam.tYaw - cam.yaw) * ck; cam.pitch += (cam.tPitch - cam.pitch) * ck; cam.dist += (cam.tDist - cam.dist) * ck;
  camTarget.set(pp.x - Math.sin(cam.yaw), 0, pp.z - Math.cos(cam.yaw)); // look a little ahead of the player
  focus.lerp(camTarget, Math.min(1, dt * 7));
  const dist = cam.dist * viewScale, cp = Math.cos(cam.pitch);
  camera.position.set(focus.x + Math.sin(cam.yaw) * cp * dist, focus.y + Math.sin(cam.pitch) * dist, focus.z + Math.cos(cam.yaw) * cp * dist);
  if (shake > 0.01) { camera.position.x += Math.sin(t * 61) * shake * 0.35; camera.position.y += Math.sin(t * 47 + 1) * shake * 0.3; shake -= dt * 2.2; } else shake = 0;
  camera.lookAt(focus);
  scene.fog.near = 35 + Math.max(0, dist - 18.6) * 2; scene.fog.far = 95 + Math.max(0, dist - 18.6) * 2;

  // day / night light, ~4x a second
  skyT -= dt; if (skyT <= 0) { skyT = 0.25; applyDaylight(L.nightFactor(L.hourOf(S.time))); }

  // hud (throttled)
  hudT -= dt;
  if (hudT <= 0) {
    hudT = 0.1; refreshHUD(); refreshStatus(); wallBar(); drawMini(); checkAch(); refreshPriceTex();
    computeObjective();
    if (nearTitan && protect <= 0 && !S.breach) setOB(HOME.x, HOME.z, 0xff7b72, 'alert', 'Titan close! Run away. Built walls stop it');
    else if (nearTitan && S.breach && OB.icon !== 'wall') setOB(HOME.x, HOME.z, 0xff7b72, 'alert', 'Titans inside! Keep moving, finish the wall');
    setHtml('hintIc', icon(OB.icon)); setTxt('hintTxt', OB.text);
    $('edge').classList.toggle('near', nearTitan && protect <= 0);
    updateStation(nearMixer, mixing, nearPlot, plot, need, nearWall, buyCell);
  }
  saveT -= dt; if (saveT <= 0) { saveT = 3; save(); }
}
function updateStation(nearMixer, mixing, nearPlot, plot, need, nearWall, buyCell) {
  const st = $('station'); let html = '';
  if (nearMixer) {
    const pct = mixing ? Math.round(mixProg * 100) : 0;
    html = `<div class="st-title">${icon('mixer')}Mixer</div>`
      + `<div class="st-row">${icon('graut')}${S.mixer.g}${icon('sand')}${S.mixer.s}${icon('mortar')}${S.mixer.out} ready</div>`
      + `<div class="st-sub">${mixing ? 'Mixing ' + pct + '%' : 'Needs 1 graut + 2 sand'}</div>`
      + `<div class="mbar"><i style="width:${pct}%"></i></div>`
      + (S.inv.brick > 0 ? `<div class="st-sub">${icon('brick')}Bricks go to the white ring or the wall, not here</div>` : '');
  } else if (nearWall && !(nearPlot && _ns.d2 > 3.0 * 3.0)) {
    const e = edges[_ns.edge], m = L.segMask(S.wall, e), nb = L.pop4(m);
    html = `<div class="st-title">${icon('wall')}Wall segment</div>`
      + `<div class="st-row">${nb}/${L.BPS} blocks · total ${wallSt.done}/${wallSt.segs}</div>`
      + `<div class="st-sub">Each block = 1 mortar + 2 bricks</div>`
      + `<div class="st-row">${icon('mortar')}${S.inv.mortar}${icon('brick')}${S.inv.brick} in your bag</div>`
      + `<div class="mbar"><i style="width:${nb / L.BPS * 100}%"></i></div>`;
  } else if (nearPlot) {
    html = `<div class="st-title">${icon('home')}House ${S.house + 1}</div>`
      + `<div class="st-row">${S.pieces}/${need} blocks built</div>`
      + `<div class="st-sub">Each block = 1 mortar + 2 bricks</div>`
      + `<div class="st-row">${icon('mortar')}${S.inv.mortar}${icon('brick')}${S.inv.brick} in your bag</div>`;
  } else if (buyCell) {
    const aff = S.coins >= curCost;
    html = `<div class="st-title">${icon('land')}New plot</div>`
      + `<div class="st-row">${icon('coin')}${curCost} coins</div>`
      + `<div class="st-sub">${aff ? 'Stand still to buy, or tap the plot' : 'Need ' + (curCost - S.coins) + ' more coins'}</div>`
      + `<div class="st-sub">+${L.SLOTS_PER_PLOT} house plots, +wall to build</div>`
      + (aff ? `<div class="mbar"><i style="width:${clamp(standT / 1.1, 0, 1) * 100}%"></i></div>` : '');
  }
  st.style.display = html ? 'block' : 'none'; if (html) setHtml('station', html);
}
function loop(now) {
  requestAnimationFrame(loop);
  if (!appActive) { last = now; return; }              // in the background: no time passes, nothing moves
  const real = Math.min((now - last) / 1000, 0.5); last = now;
  if (!isPaused()) update(Math.min(real, 0.05), real);
  renderer.render(scene, camera);
}
addEventListener('beforeunload', save);
paintToggles();
if (!S.tut) { $('tut').style.display = 'flex'; pauseTut = true; }
refreshHUD(); refreshStatus(); wallBar(); computeObjective();
if (S.breach) startBreach(true);                        // the game was saved in the middle of a breach
requestAnimationFrame(loop);
// test hook for the smoke test (?tw-debug): fast-forward the world without a screen
if (location.search.indexOf('tw-debug') >= 0) window.__tw = { S, L, TT, titans, edges: () => edges, step: (n, d) => { for (let i = 0; i < n; i++) update(d, d); }, buyPlot, spawnTitan, die };
