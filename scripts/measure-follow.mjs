// 따라가기를 켜 둔 동안을 잰다(R83): 위치를 묻는 횟수 · 받은 위치 수 · 「나」를 옮긴 횟수 · 초당 장 수(움직이는 동안).
// 쓰는 법: node scripts/measure-follow.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--seconds=600] [--every=1] [--cpu=4]
//   폰 크기 390 x 844 · 3D 지도 · 꾸민 위치(LVCC 캠퍼스 안을 초속 1.4m로 오가며 --every초마다 하나, 정확도 8m쯤). 크롬은 CPU를 --cpu배 느리게(WebKit에는 그 길이 없다).
//   초당 장 수는 화면 장면 사이의 시간(requestAnimationFrame)으로 센다. 「나」의 자리가 앞 장면과 달라진 장면만 "움직이는 동안"으로 친다.
//   실제 폰이 위치를 얼마나 자주 주는지는 폰이 정한다(여기서는 --every로 꾸민다). 혼자 돌린다(다른 시험과 같이 돌리면 값이 흔들린다).
// 검사가 아니라 재는 도구다: 값을 적어 줄 뿐 실패로 끝나지 않는다(지도가 안 열리면 멈춘다).

import { resolve } from 'node:path';
import { pw, serve } from './lib-browser.mjs';

const args = process.argv.slice(2);
const opt = (k, d = '') => (args.find((a) => a.startsWith(`--${k}=`)) || '').split('=').slice(1).join('=') || d;
const dist = resolve(args.find((a) => !a.startsWith('--')) || 'dist');
const engines = opt('browser') ? [opt('browser')] : ['chromium', 'webkit'];
const SECONDS = Number(opt('seconds', '600'));
const EVERY = Number(opt('every', '1'));
const CPU = Number(opt('cpu', '4'));
const r1 = (n) => Math.round(n * 10) / 10;

for (const engine of engines) {
  const site = await serve(dist);
  const browser = await pw[engine].launch(engine === 'chromium' ? { channel: 'chrome' } : {});
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', hasTouch: true });
  const errors = [];
  context.on('weberror', (e) => errors.push(e.error().message));
  await context.addInitScript(() => {
    window.__geo = { watches: new Map(), next: 0, watch: 0, once: 0, cleared: 0, fixes: 0 };
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: {
      getCurrentPosition() { window.__geo.once += 1; },
      watchPosition(ok) { window.__geo.watch += 1; const id = ++window.__geo.next; window.__geo.watches.set(id, ok); return id; },
      clearWatch(id) { window.__geo.cleared += 1; window.__geo.watches.delete(id); },
    } });
  });
  const page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 160)); });
  await page.goto(`${site.url}#/map`);
  await page.locator('.map-frame canvas.map').waitFor();
  await page.waitForTimeout(1500);
  if (engine === 'chromium' && CPU > 1) { const cdp = await context.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU }); }
  await page.evaluate(() => document.querySelector('#view > .page').mapApi.menu('full'));
  await page.waitForTimeout(600);
  await page.getByRole('button', { name: '따라가기 켜기' }).click();
  await page.evaluate(() => document.querySelector('#view > .page').mapApi.menu('closed'));
  await page.waitForTimeout(600);

  // 화면 안에서 돈다: 위치를 every초마다 넣고, 장면마다 사이 시간과 「나」가 움직였는지를 적는다.
  const got = await page.evaluate(([seconds, every]) => new Promise((done) => {
    const p = document.querySelector('#view > .page');
    const m = p.mapApi, g = m.places.geoRef;
    const c = m.L.campuses.find((x) => x.k === 'lvcc').box;
    const mid = [(c[0] + c[2]) / 2, (c[1] + c[3]) / 2];
    const ends = [[mid[0] - 300, mid[1]], [mid[0] + 100, mid[1] + 60]];
    let at = [...ends[0]], to = 1, sent = 0, seed = 7;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 - 0.5; };
    const feed = () => {
      const goal = ends[to], d = Math.hypot(goal[0] - at[0], goal[1] - at[1]), step = 1.4 * every;
      if (d <= step) { at = [...goal]; to = 1 - to; } else at = [at[0] + (goal[0] - at[0]) / d * step, at[1] + (goal[1] - at[1]) / d * step];
      const x = at[0] + rnd() * 6, z = at[1] + rnd() * 6;
      sent += 1;
      for (const ok of [...window.__geo.watches.values()]) ok({ coords: { latitude: g.lat - z / g.mz, longitude: g.lng + x / g.mx, accuracy: 8 }, timestamp: Date.now() });
    };
    const gapsAll = [], gapsMove = [], draws = [], modes = {};
    let last = performance.now(), lastMe = null;
    const t0 = last;
    const timer = setInterval(feed, every * 1000);
    const canvas = document.querySelector('.map-frame canvas.map');
    const frame = (now) => {
      const gap = now - last; last = now;
      const me = p.three?.meOnScreen?.();
      const moved = me && lastMe && (Math.abs(me.x - lastMe.x) > 1e-6 || Math.abs(me.z - lastMe.z) > 1e-6);
      lastMe = me ? { x: me.x, z: me.z } : null;
      gapsAll.push(gap);
      if (moved) { gapsMove.push(gap); draws.push(Number(canvas.dataset.ms) || 0); }
      const mode = m.mapx.dataset.me || 'none';
      modes[mode] = (modes[mode] || 0) + gap;
      if (now - t0 < seconds * 1000) requestAnimationFrame(frame);
      else {
        clearInterval(timer);
        const fps = (list) => { if (!list.length) return { n: 0 }; const s = [...list].sort((a, b) => a - b); return { n: list.length, avg: 1000 / (list.reduce((a, b) => a + b, 0) / list.length), slow: 1000 / s[Math.floor(s.length * 0.95)], worst: 1000 / s[s.length - 1] }; };
        const sd = [...draws].sort((a, b) => a - b);
        const trail = JSON.parse(localStorage.getItem('ces2027.trail.v1') || 'null');
        done({ sent, geo: { watch: window.__geo.watch, once: window.__geo.once, cleared: window.__geo.cleared }, all: fps(gapsAll), move: fps(gapsMove), drawMid: sd[Math.floor(sd.length / 2)] || 0, drawSlow: sd[Math.floor(sd.length * 0.95)] || 0,
          moves: Number(m.mapx.dataset.moves || 0), walked: Number(m.mapx.dataset.walked || 0), modes, total: now - t0, trailPoints: Number(m.mapx.dataset.trail || 0), saved: Object.values(trail?.days || {}).reduce((n, l) => n + l.length, 0), mode: m.mapx.dataset.me });
      }
    };
    requestAnimationFrame(frame);
  }), [SECONDS, EVERY]);

  const share = (k) => `${Math.round(100 * (got.modes[k] || 0) / got.total)}%`;
  const name = engine === 'chromium' ? `크롬${CPU > 1 ? ` (CPU ${CPU}배 느리게)` : ''}` : 'WebKit';
  console.log(`${name} · 따라가기 ${Math.round(got.total / 1000)}초 · 위치 ${EVERY}초마다`);
  console.log(`  위치를 묻는 횟수: 지켜보기 걸기 ${got.geo.watch}번 · 한 번 묻기 ${got.geo.once}번 · 풀기 ${got.geo.cleared}번 (앱이 묻는 것은 지켜보기 한 번이고, 그 뒤로는 폰이 위치를 준다)`);
  console.log(`  받은 위치 ${got.sent}개 → 「나」를 옮긴 것 ${got.moves}번 (가장 짧게 3초 사이, 그 가운데 끝까지 간 것 ${got.walked}번) · 걸은 길에 남긴 점 ${got.trailPoints}개 (폰 저장소에 적힌 것 ${got.saved}개, 여섯 점마다 적는다)`);
  console.log(`  초당 장 수: 움직이는 동안 ${r1(got.move.avg)}장 (느린 5% ${r1(got.move.slow)}장 · 가장 느린 한 장 ${r1(got.move.worst)}장, 장면 ${got.move.n}개) · 켜 둔 동안 전체 ${r1(got.all.avg)}장`);
  console.log(`  움직이는 동안 한 장 그리기: 가운데 ${r1(got.drawMid)}ms · 느린 5% ${r1(got.drawSlow)}ms`);
  console.log(`  가른 것: 걷는 중 ${share('walk')} · 서 있음 ${share('still')} · 타는 중 ${share('ride')} · 아직 모름 ${share('unknown')} · 어림 ${share('rough')} (참은 내내 걷기) · 끝날 때 ${got.mode}`);
  console.log(`  오류 ${errors.length}${errors.length ? `: ${errors[0]}` : ''}`);
  await context.close();
  await browser.close();
  site.close();
}
