import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const url = process.argv[2], out = process.argv[3];
const sizes = [[360,800],[412,915],[800,360],[915,412]];
const b = await chromium.launch(); let bad = 0;
for (const [w,h] of sizes) {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await p.goto(url + '/index.html?tw-debug'); await p.waitForTimeout(500);
  await p.evaluate(() => { document.getElementById('tutOk').click(); const T = window.__tw; T.S.time = 1600; T.S.coins = 12345; T.S.inv.graut=12; T.S.inv.sand=33; T.S.inv.brick=10; T.S.inv.mortar=7;
    T.step(5, 0.1); wallTxt.textContent='Wall 12/20'; waveTxt.textContent='1:30'; waveSub.textContent='4 titans'; waveChip.classList.add('warn'); dayTxt.textContent='Day 15/15';
    const s = document.getElementById('station'); s.style.display='block'; s.innerHTML='<div class="st-title">Wall segment</div><div class="st-row">2/4 blocks · total 3/6</div><div class="st-sub">Each block = 1 mortar + 2 bricks</div><div class="st-row">7 3</div><div class="mbar"><i style="width:50%"></i></div>';
    hintTxt.textContent='BREACH! Finish the wall: 14 blocks left'; });
  const rects = await p.evaluate(() => {
    const q = (sel) => [...document.querySelectorAll(sel)].filter(e => getComputedStyle(e).display !== 'none').map(e => { const r = e.getBoundingClientRect(); return { n: e.id || e.className, x: r.left, y: r.top, r: r.right, b: r.bottom }; });
    return [...q('#hud .stat'), ...q('#status .chip'), ...q('#hint'), ...q('#bar'), ...q('#side .btn'), ...q('#station'), ...q('#mini'), ...q('#joybase')];
  });
  let msgs = [];
  for (let i = 0; i < rects.length; i++) { const a = rects[i]; if (a.r > w + 0.5 || a.b > h + 0.5 || a.x < -0.5 || a.y < -0.5) msgs.push('offscreen ' + a.n);
    for (let j = i + 1; j < rects.length; j++) { const c = rects[j]; if (a.x < c.r - 0.5 && c.x < a.r - 0.5 && a.y < c.b - 0.5 && c.y < a.b - 0.5) msgs.push(`overlap ${a.n} / ${c.n}`); } }
  const hs = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight);
  if (hs) msgs.push('page scrolls');
  // banner overlap with persistent ui
  await p.evaluate(() => { const bn = document.getElementById('banner'); bnTitle.textContent = 'Titans incoming'; bnSub.textContent = '2 titans from the jungle. Get behind the wall!'; bn.className = 'red show'; });
  const br = await p.evaluate(() => { const r = banner.getBoundingClientRect(); return { x: r.left, y: r.top, r: r.right, b: r.bottom }; });
  for (const c of rects) if (!/station/.test(c.n) && br.x < c.r && c.x < br.r && br.y < c.b && c.y < br.b) msgs.push('banner overlaps ' + c.n);
  await p.screenshot({ path: `${out}/hud-${w}x${h}.png` });
  await p.evaluate(() => { banner.className=''; deathTitle.textContent='A titan got you'; deathMsg.innerHTML='You lost <b>12</b> bag items (half of what you carried). Coins are untouched.'; deathSub.textContent='You get 5 seconds of protection after you respawn.'; document.getElementById('death').style.display='flex'; });
  const fit = await p.evaluate(() => { const s = document.querySelector('#death .sheet').getBoundingClientRect(); const bt = deathOk.getBoundingClientRect(); return [s.top >= 0 && s.bottom <= innerHeight + 1, bt.bottom <= innerHeight]; });
  if (!fit[0] || !fit[1]) msgs.push('death sheet does not fit');
  await p.screenshot({ path: `${out}/death-${w}x${h}.png` });
  console.log(`${w}x${h}:`, msgs.length ? msgs.join('; ') : 'OK'); bad += msgs.length; await p.close();
}
await b.close(); process.exit(bad ? 1 : 0);
