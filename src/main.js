import * as THREE from 'three';
import { App as CapApp } from '@capacitor/app';
import { icon, hydrate } from './icons.js';

const $ = (id) => document.getElementById(id);
const rnd = (a, b) => a + Math.random() * (b - a);
hydrate(document);

/* ================= SAVE ================= */
const SAVE_KEY = 'graut_save_v1';
const DEF = {
  coins: 0, house: 0, pieces: 0, sfx: true, music: true, tut: 0,
  vol: 150, arrow: true, ach: {},
  stats: { graut: 0, sand: 0, brick: 0, lucky: 0, mortar: 0, blocks: 0, houses: 0 },
  up: { axe: 0, cap: 0, speed: 0, mixer: 0, reach: 0 },
  inv: { graut: 0, sand: 0, brick: 0, mortar: 0 },
  mixer: { g: 0, s: 0, out: 0 },
};
let S = JSON.parse(JSON.stringify(DEF));
try {
  const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
  S = { ...S, ...raw, up: { ...DEF.up, ...raw.up }, inv: { ...DEF.inv, ...raw.inv }, mixer: { ...DEF.mixer, ...raw.mixer }, stats: { ...DEF.stats, ...raw.stats }, ach: { ...raw.ach } };
} catch (e) { /* fresh save */ }
const save = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) {} };

/* ================= AUDIO ================= */
const AC = window.AudioContext || window.webkitAudioContext;
const ac = new AC();
const sfxGain = ac.createGain(); sfxGain.gain.value = S.vol / 100; sfxGain.connect(ac.destination);
const musicGain = ac.createGain(); musicGain.gain.value = 0.07; musicGain.connect(ac.destination);
let sfxOn = S.sfx !== false, musicOn = S.music !== false;
let audioPaused = false, audioUnlocked = false; // paused while the app is in the background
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
function play(name, vol = 1, rate = 1) {
  if (!sfxOn || audioPaused || !buffers[name]) return;
  const s = ac.createBufferSource(); s.buffer = buffers[name]; s.playbackRate.value = rate;
  const g = ac.createGain(); g.gain.value = vol; s.connect(g); g.connect(sfxGain); s.start();
}
let mixSrc = null;
function mixLoop(on) {
  if (on && sfxOn && !audioPaused && buffers.mixer_loop) {
    if (!mixSrc) {
      mixSrc = ac.createBufferSource(); mixSrc.buffer = buffers.mixer_loop; mixSrc.loop = true;
      const g = ac.createGain(); g.gain.value = 0.5; mixSrc.connect(g); g.connect(sfxGain); mixSrc.start();
    }
  } else if (mixSrc) { try { mixSrc.stop(); } catch (e) {} mixSrc = null; }
}
function tone(f, d, type = 'sine', vol = 0.25, when = 0, dest = sfxGain) {
  if (audioPaused) return;
  const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + when;
  o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
  o.connect(g); g.connect(dest); o.start(t); o.stop(t + d);
}
// placeholders generated in code (no file yet)
const mixDone = () => { if (!sfxOn) return; tone(660, 0.15); tone(880, 0.2, 'sine', 0.25, 0.12); };
const buildPlace = () => { if (!sfxOn) return; tone(120, 0.15, 'square', 0.25); tone(80, 0.2, 'triangle', 0.3, 0.03); };
const scale = [261.6, 293.7, 329.6, 392, 440, 523.3];
let mstep = 0;
setInterval(() => {
  if (!musicOn || ac.state !== 'running') return;
  for (let i = 0; i < 4; i++) tone(scale[(mstep + i * 2) % 6] * (i % 2 ? 1 : 0.5), 0.9, 'triangle', 0.5, i * 0.5, musicGain);
  mstep = (mstep + 1) % 6;
}, 2000);
// browsers only allow audio after a first touch
const unlockAudio = () => { audioUnlocked = true; if (!audioPaused && ac.state !== 'running') ac.resume().catch(() => {}); };
addEventListener('pointerdown', unlockAudio);
addEventListener('touchend', unlockAudio);
addEventListener('keydown', unlockAudio);
/* Background / close handling: suspending the AudioContext freezes the music, every effect and the
   mixer loop at once. Without this, Android keeps playing after you leave the app. */
let resetInputs = () => {};
function setAppActive(active) {
  if (!active) {
    if (audioPaused) return;
    audioPaused = true; mixLoop(false); resetInputs();
    try { ac.suspend().catch(() => {}); } catch (e) {}
    try { save(); } catch (e) {}
  } else {
    if (!audioPaused) return;
    audioPaused = false;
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
scene.background = new THREE.Color(0x8fd3ff);
scene.fog = new THREE.Fog(0x8fd3ff, 35, 95);
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 200);
scene.add(new THREE.HemisphereLight(0xffffff, 0x6a8f4a, 1.7));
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

const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), mat(0x62c554));
ground.rotation.x = -Math.PI / 2; scene.add(ground);
const jungleFloor = new THREE.Mesh(new THREE.PlaneGeometry(400, 62), mat(0x3f9a43));
jungleFloor.rotation.x = -Math.PI / 2; jungleFloor.position.set(0, 0.02, -39); scene.add(jungleFloor);
const pad = new THREE.Mesh(new THREE.PlaneGeometry(40, 34), mat(0xd8c49a));
pad.rotation.x = -Math.PI / 2; pad.position.set(6, 0.03, 12); scene.add(pad);

/* trees (instanced = fast on phones) */
const treePts = [];
for (let tries = 0; treePts.length < 170 && tries < 3000; tries++) {
  const x = rnd(-75, 75), z = rnd(-75, -8);
  if (treePts.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < 4)) continue;
  treePts.push({ x, z, s: rnd(0.8, 1.5) });
}
for (let tries = 0, n = 0; n < 40 && tries < 500; tries++) {
  const x = (Math.random() < 0.5 ? -1 : 1) * rnd(38, 75), z = rnd(-8, 75);
  if (treePts.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < 4)) continue;
  treePts.push({ x, z, s: rnd(0.8, 1.5) }); n++;
}
const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.25, 0.3, 1.4, 6), mat(0x7a4a24), treePts.length);
const crown1 = new THREE.InstancedMesh(new THREE.ConeGeometry(1.3, 2, 7), mat(0x2e8b3a), treePts.length);
const crown2 = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1.7, 7), mat(0x37a043), treePts.length);
{
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3();
  treePts.forEach((t, i) => {
    sc.set(t.s, t.s, t.s);
    m.compose(p.set(t.x, 0.7 * t.s, t.z), q, sc); trunk.setMatrixAt(i, m);
    m.compose(p.set(t.x, 2.0 * t.s, t.z), q, sc); crown1.setMatrixAt(i, m);
    m.compose(p.set(t.x, 3.1 * t.s, t.z), q, sc); crown2.setMatrixAt(i, m);
  });
  scene.add(trunk, crown1, crown2);
}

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
player.position.set(-2, 0, 2);
scene.add(player);

/* ================= FX + GUIDE ARROW ================= */
const buzz = (ms) => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };
const fxGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
const fxMats = {};
const fxMat = (c) => fxMats[c] || (fxMats[c] = new THREE.MeshBasicMaterial({ color: c }));
const fx = [];
function burst(x, y, z, color, n = 10, power = 4) {
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(fxGeo, fxMat(color)); m.position.set(x, y, z); scene.add(m);
    const a = rnd(0, 6.28);
    fx.push({ m, vx: Math.cos(a) * rnd(1, power), vy: rnd(3, 3 + power), vz: Math.sin(a) * rnd(1, power), life: rnd(0.5, 0.9) });
  }
}
function updateFx(dt) {
  for (let i = fx.length - 1; i >= 0; i--) {
    const p = fx[i]; p.life -= dt; p.vy -= 14 * dt;
    p.m.position.x += p.vx * dt; p.m.position.y = Math.max(0.05, p.m.position.y + p.vy * dt); p.m.position.z += p.vz * dt;
    p.m.rotation.x += dt * 8; p.m.scale.setScalar(Math.max(0.01, p.life * 1.6));
    if (p.life <= 0) { scene.remove(p.m); fx.splice(i, 1); }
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
const TYPES = ['graut', 'sand', 'sand', 'brick', 'brick'];
for (let i = 0; i < 28; i++) {
  const type = TYPES[Math.floor(Math.random() * TYPES.length)];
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

/* ================= HOUSES ================= */
const needFor = (i) => Math.min(8 + 4 * i, 24);
const plotPos = (i) => ({ x: 2 + (i % 3) * 8, z: 6 + Math.floor(i / 3) * 8 });
const PERIM = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];
const houseGroups = [];
function houseGroup(i) {
  if (!houseGroups[i]) {
    const g = new THREE.Group(), p = plotPos(i); g.position.set(p.x, 0, p.z); scene.add(g); houseGroups[i] = g;
  }
  return houseGroups[i];
}
function addPiece(i, k) {
  const [dx, dz] = PERIM[k % 8], layer = Math.floor(k / 8);
  const b = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1, 1.25), mat(k % 2 ? 0xc9573a : 0xd9d2c5));
  b.position.set(dx * 1.3, 0.5 + layer, dz * 1.3); houseGroup(i).add(b);
}
function addRoof(i) {
  const layers = Math.ceil(needFor(i) / 8);
  const r = new THREE.Mesh(new THREE.ConeGeometry(2.9, 1.7, 4), mat(0x8b3a2b));
  r.rotation.y = Math.PI / 4; r.position.y = layers + 0.85; houseGroup(i).add(r);
}
for (let i = 0; i < S.house; i++) { for (let k = 0; k < needFor(i); k++) addPiece(i, k); addRoof(i); }
for (let k = 0; k < S.pieces; k++) addPiece(S.house, k);
function movePlotRing() { const p = plotPos(S.house); plotRing.position.x = p.x; plotRing.position.z = p.z; }
movePlotRing();

/* ================= HUD / UI ================= */
let lastCoins = S.coins;
const total = () => S.inv.graut + S.inv.sand + S.inv.brick + S.inv.mortar;
const cap = () => 10 + 5 * S.up.cap;
const speed = () => 5 + 0.8 * S.up.speed;
const mixTime = () => 3 / (1 + 0.4 * S.up.mixer);
function refreshHUD() {
  if (S.coins !== lastCoins) { lastCoins = S.coins; const el = $('coinPill'); el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
  $('coins').textContent = S.coins;
  $('bag').textContent = total() + '/' + cap();
  $('bagPill').classList.toggle('full', total() >= cap());
  $('graut').textContent = S.inv.graut; $('sand').textContent = S.inv.sand;
  $('brick').textContent = S.inv.brick; $('mortar').textContent = S.inv.mortar;
  const need = needFor(S.house);
  $('houseTxt').textContent = 'House ' + (S.house + 1) + ' • ' + S.pieces + '/' + need;
  $('houseFill').style.width = (S.pieces / need * 100) + '%';
}
/* ---- objective: what should the player do next? ---- */
function nearestNode(type) {
  let best = null, bd = Infinity;
  for (const n of nodes) {
    if (!n.alive || n.type !== type) continue;
    const d = (n.x - player.position.x) ** 2 + (n.z - player.position.z) ** 2;
    if (d < bd) { bd = d; best = n; }
  }
  return best;
}
function objective() {
  const pl = plotPos(S.house);
  const PLOT = { x: pl.x, z: pl.z, color: 0xffffff, icon: 'home', text: 'Stand in the WHITE ring to build (1 mortar + 2 bricks per block)' };
  const MIX = { x: MIXER.x, z: MIXER.z, color: 0xf28c28, icon: 'mixer' };
  const jungle = (type, text) => { const n = nearestNode(type); return { x: n ? n.x : 0, z: n ? n.z : -30, color: 0x4cd964, icon: 'tree', text }; };
  if (S.inv.mortar >= 1 && S.inv.brick >= 2) return PLOT;
  if (S.mixer.out > 0 && total() < cap()) return { ...MIX, text: 'Step in the ORANGE ring to pick up your mortar' };
  if ((S.inv.graut > 0 && S.mixer.g < 10) || (S.inv.sand > 0 && S.mixer.s < 20)) return { ...MIX, text: 'Drop Graut + Sand in the Mixer (ORANGE ring)' };
  const mixing = S.mixer.g >= 1 && S.mixer.s >= 2;
  const mortarSoon = S.inv.mortar >= 1 || S.mixer.out > 0 || mixing;
  if (mortarSoon && S.inv.brick < 2) return jungle('brick', 'Chop bricks (they go to the house, not the mixer)');
  if (mortarSoon) return { ...MIX, text: 'Mixer is making mortar… wait in the ORANGE ring' };
  if (total() >= cap()) return { ...PLOT, text: 'Bag full! Build, or empty into the Mixer' };
  if (S.inv.graut + S.mixer.g < 1) return jungle('graut', 'Chop a graut sack in the jungle');
  if (S.inv.sand + S.mixer.s < 2) return jungle('sand', 'Chop sand piles (need 2 per mortar)');
  return jungle('brick', 'Chop bricks in the jungle');
}
const MINI_COL = { graut: '#c9ced6', sand: '#f0d48f', brick: '#e0623f' };
const mini = $('mini'), mctx = mini.getContext('2d'), MR = 32;
function drawMini() {
  const W = mini.width, c = W / 2, k = c / MR, pp = player.position, cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
  mctx.clearRect(0, 0, W, W);
  mctx.save(); mctx.beginPath(); mctx.arc(c, c, c - 2, 0, 6.283); mctx.clip();
  mctx.fillStyle = 'rgba(25,55,30,.85)'; mctx.fillRect(0, 0, W, W);
  const pt = (x, z, col, r, clamp) => {
    const wx = (x - pp.x) * k, wz = (z - pp.z) * k;
    let dx = wx * cy - wz * sy, dz = wx * sy + wz * cy; const d = Math.hypot(dx, dz), lim = c - 14; // turn with the camera
    if (d > lim) { if (!clamp) return; dx = dx / d * lim; dz = dz / d * lim; }
    mctx.fillStyle = col; mctx.beginPath(); mctx.arc(c + dx, c + dz, r, 0, 6.283); mctx.fill();
  };
  for (const n of nodes) if (n.alive) pt(n.x, n.z, MINI_COL[n.type], 4, false);
  const pl = plotPos(S.house);
  pt(MIXER.x, MIXER.z, '#f28c28', 10, true); pt(pl.x, pl.z, '#ffffff', 10, true);
  mctx.restore();
  mctx.fillStyle = '#4a90e2'; mctx.strokeStyle = '#fff'; mctx.lineWidth = 3;
  mctx.beginPath(); mctx.arc(c, c, 8, 0, 6.283); mctx.fill(); mctx.stroke();
}
function floatText(pos, txt) {
  const v = pos.clone(); v.y += 2; v.project(camera);
  const e = document.createElement('div'); e.className = 'float'; e.innerHTML = txt;
  e.style.left = ((v.x + 1) / 2 * innerWidth) + 'px'; e.style.top = ((1 - v.y) / 2 * innerHeight) + 'px';
  document.body.appendChild(e); setTimeout(() => e.remove(), 900);
}
const ACH = [
  { id: 'house1', icon: 'home', name: 'First home', desc: 'Finish your first house', ok: (s) => s.stats.houses >= 1 },
  { id: 'house5', icon: 'home', name: 'Builder', desc: 'Finish 5 houses', ok: (s) => s.stats.houses >= 5 },
  { id: 'blocks50', icon: 'brick', name: 'Bricklayer', desc: 'Place 50 blocks', ok: (s) => s.stats.blocks >= 50 },
  { id: 'graut50', icon: 'graut', name: 'Cement hoarder', desc: 'Collect 50 graut', ok: (s) => s.stats.graut >= 50 },
  { id: 'mortar25', icon: 'mortar', name: 'Mixmaster', desc: 'Make 25 batches of mortar', ok: (s) => s.stats.mortar >= 25 },
  { id: 'lucky10', icon: 'sparkle', name: 'Lucky streak', desc: 'Land 10 lucky hits', ok: (s) => s.stats.lucky >= 10 },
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
function renderUp() {
  $('upList').innerHTML = UP.map((u) => {
    const lvl = S.up[u.k], max = lvl >= 10, c = upCost(u.k);
    const pips = Array.from({ length: 10 }, (_, i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('');
    const label = max ? 'MAX' : icon('coin') + '<span>' + c + '</span>';
    return `<div class="row"><div class="badge">${icon(u.icon)}</div>
      <div class="info"><b>${u.name}</b>Level ${lvl}/10 · ${u.desc}<div class="lvl">${pips}</div></div>
      <button class="buy" data-k="${u.k}" ${max || S.coins < c ? 'disabled' : ''}>${label}</button></div>`;
  }).join('');
}
$('upList').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-k]'); if (!btn || btn.disabled) return;
  const k = btn.dataset.k;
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
$('sfxToggle').onclick = () => { sfxOn = !sfxOn; S.sfx = sfxOn; if (!sfxOn) mixLoop(false); paintToggles(); play('button_click'); save(); };
$('musicToggle').onclick = () => { musicOn = !musicOn; S.music = musicOn; paintToggles(); play('button_click'); save(); };
$('arrowToggle').onclick = () => { S.arrow = !S.arrow; paintToggles(); play('button_click'); save(); };
$('volSlider').oninput = (e) => { S.vol = +e.target.value; sfxGain.gain.value = S.vol / 100; $('volVal').textContent = S.vol + '%'; save(); };
$('volSlider').onchange = () => play('coin');
function renderSettings() {
  $('volSlider').value = S.vol; $('volVal').textContent = S.vol + '%';
  paintToggles();
  const st = S.stats;
  const rows = [['graut', 'Graut collected', st.graut], ['sand', 'Sand collected', st.sand], ['brick', 'Bricks collected', st.brick],
    ['mortar', 'Mortar batches', st.mortar], ['brick', 'Blocks placed', st.blocks], ['home', 'Houses finished', st.houses], ['sparkle', 'Lucky hits', st.lucky]];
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
  S = { ...JSON.parse(JSON.stringify(DEF)), ...keep };
  location.reload();
};
// Home: teleport to the base, between the Mixer and the house plot
$('homeBtn').onclick = () => {
  play('button_click'); burst(player.position.x, 1, player.position.z, 0xffffff, 8);
  player.position.set(-2, 0, 5); focus.set(-2, 0, 4);
  cam.tYaw = 0; cam.tPitch = CAM_PITCH; cam.tDist = CAM_DIST;
  burst(-2, 1, 5, 0xffc93c, 12); buzz(20);
};
$('helpBtn').onclick = () => { play('button_click'); $('tut').style.display = 'flex'; };
$('tutOk').onclick = () => { play('button_click'); S.tut = 1; $('tut').style.display = 'none'; save(); };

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

/* ---- camera: drag anywhere to turn, pinch to zoom (no buttons) ---- */
const CAM_PITCH = Math.atan2(15, 11), CAM_DIST = Math.hypot(15, 11); // the original fixed view
const PITCH_MIN = 0.3, PITCH_MAX = 1.35, DIST_MIN = 6, DIST_MAX = 40;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const cam = { yaw: 0, pitch: CAM_PITCH, dist: CAM_DIST, tYaw: 0, tPitch: CAM_PITCH, tDist: CAM_DIST };
const focus = new THREE.Vector3(player.position.x, 0, player.position.z - 1);
const ptrs = new Map(); let pinchD = 0;
{
  const cv = renderer.domElement; cv.style.touchAction = 'none';
  const spread = () => { const [a, b] = [...ptrs.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
  cv.addEventListener('pointerdown', (e) => {
    try { cv.setPointerCapture(e.pointerId); } catch (err) {}
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 2) pinchD = spread();
  });
  cv.addEventListener('pointermove', (e) => {
    const p = ptrs.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (ptrs.size === 1) {            // one finger / mouse drag: turn and tilt
      cam.tYaw -= dx * 0.006; cam.tPitch = clamp(cam.tPitch + dy * 0.005, PITCH_MIN, PITCH_MAX);
    } else if (ptrs.size >= 2) {      // two fingers: pinch to zoom
      const d = spread(); if (pinchD > 0) cam.tDist = clamp(cam.tDist * pinchD / d, DIST_MIN, DIST_MAX); pinchD = d;
    }
  });
  const up = (e) => { ptrs.delete(e.pointerId); pinchD = ptrs.size === 2 ? spread() : 0; };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('lostpointercapture', up);
  cv.addEventListener('wheel', (e) => { // desktop: wheel or trackpad pinch
    e.preventDefault(); cam.tDist = clamp(cam.tDist * Math.exp(e.deltaY * 0.0012), DIST_MIN, DIST_MAX);
  }, { passive: false });
}

/* ================= GAME LOOP ================= */
let last = performance.now(), swingCd = 0, swingT = 1, xferT = 0, buildT = 0, hudT = 0, saveT = 0, warnT = 0, mixProg = 0, t = 0;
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
function update(dt) {
  t += dt; updateFx(dt);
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
  pp.x = Math.max(-68, Math.min(68, pp.x)); pp.z = Math.max(-68, Math.min(68, pp.z));
  for (const tr of treePts) {
    const dx = pp.x - tr.x, dz = pp.z - tr.z, d2 = dx * dx + dz * dz;
    if (d2 < 0.8 && d2 > 0.0001) { const d = Math.sqrt(d2), push = (0.9 - d); pp.x += dx / d * push; pp.z += dz / d * push; }
  }
  pp.y = moving ? Math.abs(Math.sin(t * 12)) * 0.12 : 0;

  // nearest resource in axe range
  const reach = 2.4 + 0.25 * S.up.reach;
  let target = null, bd = reach * reach;
  for (const n of nodes) {
    if (!n.alive) continue;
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

  for (const n of nodes) {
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

  // ---- building ----
  const plot = plotPos(S.house), need = needFor(S.house);
  const nearPlot = (pp.x - plot.x) ** 2 + (pp.z - plot.z) ** 2 < 4.2 * 4.2;
  buildT -= dt;
  if (nearPlot && buildT <= 0 && S.inv.mortar >= 1 && S.inv.brick >= 2 && S.pieces < need) {
    S.inv.mortar--; S.inv.brick -= 2; addPiece(S.house, S.pieces); S.pieces++; S.stats.blocks++; buildT = 0.35;
    buildPlace(); buzz(30); burst(plot.x, 1.2, plot.z, 0xd9d2c5, 12);
    floatText(new THREE.Vector3(plot.x, 1, plot.z), 'Built! ' + S.pieces + '/' + need);
    if (S.pieces >= need) completeHouse();
  }

  // rings pulse
  const pulse = 1 + Math.sin(t * 4) * 0.04; mixRing.scale.setScalar(pulse); plotRing.scale.setScalar(pulse);

  // guide arrow floats over the player and points at the next objective
  const ob = objective(), gx = ob.x - pp.x, gz = ob.z - pp.z;
  guide.visible = S.arrow && Math.hypot(gx, gz) > 4.5;
  guide.position.set(pp.x, 2.7 + Math.sin(t * 5) * 0.12, pp.z);
  guide.rotation.y = Math.atan2(gx, gz); arrowMat.color.setHex(ob.color);

  // camera
  const ck = Math.min(1, dt * 12);
  cam.yaw += (cam.tYaw - cam.yaw) * ck; cam.pitch += (cam.tPitch - cam.pitch) * ck; cam.dist += (cam.tDist - cam.dist) * ck;
  camTarget.set(pp.x - Math.sin(cam.yaw), 0, pp.z - Math.cos(cam.yaw)); // look a little ahead of the player
  focus.lerp(camTarget, Math.min(1, dt * 7));
  const dist = cam.dist * viewScale, cp = Math.cos(cam.pitch);
  camera.position.set(focus.x + Math.sin(cam.yaw) * cp * dist, focus.y + Math.sin(cam.pitch) * dist, focus.z + Math.cos(cam.yaw) * cp * dist);
  camera.lookAt(focus);
  scene.fog.near = 35 + Math.max(0, dist - 18.6) * 2; scene.fog.far = 95 + Math.max(0, dist - 18.6) * 2;

  // hud (throttled)
  hudT -= dt;
  if (hudT <= 0) {
    hudT = 0.1; refreshHUD(); drawMini(); checkAch();
    $('hintIc').innerHTML = icon(ob.icon); $('hintTxt').textContent = ob.text;
    const st = $('station');
    if (nearMixer) {
      st.style.display = 'block';
      const pct = mixing ? Math.round(mixProg * 100) : 0;
      st.innerHTML = `<div class="st-title">${icon('mixer')}Mixer</div>`
        + `<div class="st-row">${icon('graut')}${S.mixer.g}${icon('sand')}${S.mixer.s}${icon('mortar')}${S.mixer.out} ready</div>`
        + `<div class="st-sub">${mixing ? 'Mixing ' + pct + '%' : 'Needs 1 graut + 2 sand'}</div>`
        + `<div class="mbar"><i style="width:${pct}%"></i></div>`
        + (S.inv.brick > 0 ? `<div class="st-sub">${icon('brick')}Bricks go to the white ring, not here</div>` : '');
    } else if (nearPlot) {
      st.style.display = 'block';
      st.innerHTML = `<div class="st-title">${icon('home')}House ${S.house + 1}</div>`
        + `<div class="st-row">${S.pieces}/${need} blocks built</div>`
        + `<div class="st-sub">Each block = 1 mortar + 2 bricks</div>`
        + `<div class="st-row">${icon('mortar')}${S.inv.mortar}${icon('brick')}${S.inv.brick} in your bag</div>`;
    } else st.style.display = 'none';
  }
  saveT -= dt; if (saveT <= 0) { saveT = 3; save(); }
}
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min((now - last) / 1000, 0.05); last = now;
  update(dt); renderer.render(scene, camera);
}
addEventListener('beforeunload', save);
paintToggles();
if (!S.tut) $('tut').style.display = 'flex';
refreshHUD();
requestAnimationFrame(loop);
