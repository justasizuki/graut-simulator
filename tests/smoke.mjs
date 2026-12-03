import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const url = process.argv[2];
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 412, height: 915 } });
const errs = []; p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message + '\n' + (e.stack||'').split('\n').slice(0,4).join('\n'))); p.on('console', (m) => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
await p.goto(url + '/index.html?tw-debug'); await p.waitForTimeout(800);
const r = await p.evaluate(() => {
  const T = window.__tw, out = {}; document.getElementById('tutOk').click();
  T.S.tut = 1; out.frames = window.__frames;
  T.step(200, 0.05); out.hud = [dayTxt.textContent, wallTxt.textContent, wallDays.textContent, waveTxt.textContent, waveSub.textContent];
  // build the 4 walls by hand: stand at slots with resources
  T.S.inv.mortar = 40; T.S.inv.brick = 80; const ed = T.edges();
  const pl = document.querySelector('#hintTxt').textContent; out.hint = pl;
  // buy plot
  T.S.coins = 1000; out.buy = T.buyPlot(3, 0, true); out.edgesAfter = T.edges().length; out.land = T.S.land.join();
  // fast-forward to wave warning
  T.S.time = 0; T.S.nextWave = 10; T.step(100, 0.1); out.wavePhase = [waveTxt.textContent, waveSub.textContent, T.titans.filter(t=>t.alive).length, document.getElementById('banner').className];
  T.step(400, 0.1); out.afterWave = [T.titans.filter(t=>t.alive).length, T.S.stats.waves, T.S.stats.deaths];
  return out;
});
console.log(JSON.stringify(r));
// deadline -> breach
const r2 = await p.evaluate(() => {
  const T = window.__tw, out = {}; document.getElementById('deathOk').click();
  T.S.time = 1799.9; T.step(20, 0.1);
  out.breach = T.S.breach; out.titans = T.titans.filter(t => t.alive).length; out.chip = [waveTxt.textContent, wallDays.textContent];
  T.step(1500, 0.05); out.deathShown = getComputedStyle(document.getElementById('death')).display; out.deaths = T.S.stats.deaths; out.breachAfter = T.S.breach; out.time = T.S.time;
  document.getElementById('deathOk').click();
  // survive deadline: complete walls then hit day 15
  for (const e of T.edges()) T.S.wall[e.key] = 15;
  T.S.time = 1799.9; T.step(20, 0.1);
  out.survived = [getComputedStyle(document.getElementById('dl')).display, T.S.cycle, T.S.stats.deadlines, T.S.tierUnlock, T.S.time < 5];
  return out;
});
console.log(JSON.stringify(r2));
// background pause
const r3 = await p.evaluate(async () => { const T = window.__tw; const t0 = T.S.time; Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); await new Promise(r => setTimeout(r, 600)); return [t0, T.S.time]; });
console.log('bg', JSON.stringify(r3));
console.log(errs.length ? errs.join('\n') : 'NO ERRORS');
await b.close();
