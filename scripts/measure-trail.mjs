// 걸은 길이 폰 저장 칸을 얼마나 쓰는지 잰다(R83): 하루 1500점(MOTION.TRAIL_MAX)으로 30일(MOTION.TRAIL_DAYS)이 찼을 때.
// 쓰는 법: node scripts/measure-trail.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--cpu=4]
//   재는 것: 걸은 길 한 칸(trail.v1)의 글자 수 · 이 브라우저가 주는 저장 칸(localStorage)의 크기 · 걸은 길을 한 번 적는 데 걸리는 시간(읽기 → 여섯 점 보태기 → 적기)
//           · 가득 찬 걸은 길을 든 폰에서 지도가 열리는 시간 · 그 폰에서 새로 걸은 길이 적히는지.
//   크롬은 CPU를 --cpu배 느리게 해서도 잰다(WebKit에는 그 길이 없다). 혼자 돌린다(다른 시험과 같이 돌리면 값이 흔들린다).
// 검사가 아니라 재는 도구다: 값을 적어 줄 뿐 실패로 끝나지 않는다(지도가 안 열리면 멈춘다).

import { resolve } from 'node:path';
import { pw, serve } from './lib-browser.mjs';

const args = process.argv.slice(2);
const opt = (k, d = '') => (args.find((a) => a.startsWith(`--${k}=`)) || '').split('=').slice(1).join('=') || d;
const dist = resolve(args.find((a) => !a.startsWith('--')) || 'dist');
const engines = opt('browser') ? [opt('browser')] : ['chromium', 'webkit'];
const CPU = Number(opt('cpu', '4'));
const r1 = (n) => Math.round(n * 10) / 10;
const mb = (chars) => `${(chars / 1e6).toFixed(2)}M 글자`;

// 꾸민 위치 장치(scripts/browser-trail.mjs와 같다).
const GEO = () => {
  window.__geo = { watches: new Map(), next: 0 };
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: {
    getCurrentPosition(_ok, bad) { bad?.({ code: 2 }); },
    watchPosition(ok) { const id = ++window.__geo.next; window.__geo.watches.set(id, ok); return id; },
    clearWatch(id) { window.__geo.watches.delete(id); },
  } });
};

for (const engine of engines) {
  const label = engine === 'chromium' ? '크롬' : 'WebKit';
  const site = await serve(dist);
  const browser = await pw[engine].launch(engine === 'chromium' ? { channel: 'chrome' } : {});
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR' });
  context.setDefaultTimeout(30000);
  await context.addInitScript(GEO);
  const page = await context.newPage();
  const open = async () => { await page.goto('about:blank'); const t0 = Date.now(); await page.goto(`${site.url}#/map`); await page.locator('.map-frame .map').waitFor(); return Date.now() - t0; };
  const emptyOpen = [await open(), await open(), await open()].sort((a, b) => a - b)[1];

  // 1. 30일 × 1500점을 앱의 셈(motion.js의 trailAdd)으로 만들어 넣는다. 자리는 캠퍼스 안팎(±2km, 소수 한 자리), 때는 8초마다.
  const made = await page.evaluate(async () => {
    const mo = await import('./motion.js');
    const M = mo.MOTION;
    const trail = { days: {} };
    const now = Date.now();
    for (let d = M.TRAIL_DAYS - 1; d >= 0; d -= 1) {
      const start = new Date(now - d * 86400000); start.setHours(9, 0, 0, 0);
      let x = -1500, z = 900;
      for (let i = 0; i < M.TRAIL_MAX; i += 1) {
        x += 11 * Math.cos(i / 40); z -= 11 * Math.sin(i / 40);
        mo.trailAdd(trail, x, z, start.getTime() + i * 8000, i % 5 ? 'walk' : 'ride');
      }
    }
    const text = JSON.stringify(trail);
    let saved = true;
    try { localStorage.setItem('ces2027.trail.v1', text); } catch { saved = false; }
    const others = Object.keys(localStorage).filter((k) => k !== 'ces2027.trail.v1').reduce((n, k) => n + k.length + localStorage.getItem(k).length, 0);
    const pts = Object.values(trail.days).reduce((n, l) => n + l.length, 0);
    return { days: Object.keys(trail.days).length, pts, chars: text.length, perPoint: text.length / pts, saved, others, max: M.TRAIL_MAX, keep: M.TRAIL_DAYS };
  });
  console.log(`${label} | 걸은 길 ${made.days}일 × ${made.max}점 = ${made.pts}점: ${mb(made.chars)}(점 하나 ${r1(made.perPoint)}글자) · 폰에 ${made.saved ? '적힘' : '안 적힘'} · 앱의 다른 것 ${made.others}글자`);

  // 2. 이 브라우저의 저장 칸 크기: 걸은 길을 넣은 채 남은 자리를 끝까지 채워 본다.
  const room = await page.evaluate(() => {
    let s = '';
    for (const size of [1 << 20, 1 << 16, 1 << 12, 1 << 8, 16, 1]) for (;;) { try { localStorage.setItem('test.fill', s + 'x'.repeat(size)); s += 'x'.repeat(size); } catch { break; } }
    localStorage.removeItem('test.fill');
    return s.length + 'test.fill'.length;
  });
  const total = made.chars + 'ces2027.trail.v1'.length + made.others + room;
  console.log(`${label} | 저장 칸: 모두 ${mb(total)} · 걸은 길이 ${r1(made.chars / total * 100)}% · 남은 자리 ${mb(room)}`);

  // 3. 걸은 길을 한 번 적는 시간(읽기 → 여섯 점 보태기 → 적기). 앱의 saveTrail과 같은 일이다.
  const timeSave = () => page.evaluate(async () => {
    const mo = await import('./motion.js');
    const times = [], reads = [];
    let x = 3000;
    for (let n = 0; n < 15; n += 1) {
      const t0 = performance.now();
      const stored = mo.readTrail(JSON.parse(localStorage.getItem('ces2027.trail.v1')));
      const t1 = performance.now();
      for (let i = 0; i < 6; i += 1) { x += 11; mo.trailAdd(stored, x, 0, Date.now() + n * 60000 + i * 8000, 'walk'); }
      localStorage.setItem('ces2027.trail.v1', JSON.stringify(stored));
      times.push(performance.now() - t0); reads.push(t1 - t0);
    }
    const mid = (a) => [...a].sort((p, q) => p - q)[Math.floor(a.length / 2)];
    return { save: mid(times), read: mid(reads), worst: Math.max(...times) };
  });
  const fast = await timeSave();
  console.log(`${label} | 한 번 적기(가운데 값): ${r1(fast.save)}ms(그중 읽기 ${r1(fast.read)}ms) · 가장 느린 것 ${r1(fast.worst)}ms`);
  if (engine === 'chromium') {
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
    const slow = await timeSave();
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(`${label} | CPU ${CPU}배 느리게: 한 번 적기 ${r1(slow.save)}ms(그중 읽기 ${r1(slow.read)}ms) · 가장 느린 것 ${r1(slow.worst)}ms`);
  }

  // 4. 가득 찬 걸은 길을 든 폰에서 지도가 열리는 시간, 그리고 새로 걸은 길이 적히는지.
  const fullOpen = [await open(), await open(), await open()].sort((a, b) => a - b)[1];
  const before = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('ces2027.trail.v1')).days).reduce((n, l) => n + l.length, 0));
  await page.evaluate(() => document.querySelector('#view > .page').mapApi.menu('full'));
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: '따라가기 켜기' }).click();
  let clock = Date.now() - 120000;
  for (let i = 0; i < 20; i += 1) {
    clock += 3000;
    await page.evaluate(([step, tm]) => { const g = document.querySelector('#view > .page').mapApi.places.geoRef; for (const ok of [...window.__geo.watches.values()]) ok({ coords: { latitude: g.lat - 600 / g.mz, longitude: g.lng + (4000 + step * 4.2) / g.mx, accuracy: 8 }, timestamp: tm }); }, [i, clock]);
    await page.waitForTimeout(110);
  }
  await page.evaluate(() => document.querySelector('#view > .page').mapApi.menu('closed'));
  await page.waitForTimeout(300);
  await page.locator('.map-follow button', { hasText: '끄기' }).click();
  await page.waitForTimeout(300);
  const after = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('ces2027.trail.v1')).days).reduce((n, l) => n + l.length, 0));
  console.log(`${label} | 지도가 열리는 시간(가운데 값, 세 번): 걸은 길이 없을 때 ${emptyOpen}ms · 가득 찼을 때 ${fullOpen}ms`);
  console.log(`${label} | 가득 찬 폰에서 84m를 더 걸음: 폰에 적힌 점 ${before} → ${after}`);
  await context.close();
  await browser.close();
  site.close();
}
