// 지도 글자 겹침 시험(2026-12-06, 항목 137 · 장부 252): 길 안내 화면에서 번호 · 이름이 핀 · 내 자리 고리 · 다른 글자에 가려지지 않는지.
// 크롬과 사파리 엔진(WebKit) 둘 다, 390px 폰 크기, 밝게 · 어둡게.
//   1) 끝 핀이 갈 곳 번호 동그라미를 가리지 않는다(핀은 번호 위에 선다).
//   2) 내 자리 표시(점 · 고리)에 걸리는 이름은 숨거나 비킨다.
//   3) 한 건물 안에서 같은 회사 이름은 한 번만 보인다(자료는 그대로).
//   4) 홀 · 건물 이름은 번호 동그라미와 겹치지 않는다.
// 쓰는 법: node scripts/browser-mapclash.mjs <지은 dist 폴더> [그림 폴더] [--browser=chromium|webkit]
//   --browser=chromium|webkit 을 주면 그 엔진만 본다. WebKit만 보라고 했는데 없으면 본 것이 없으니 실패다.
//   그림 폴더를 주면 길 안내 화면을 엔진 · 색마다 찍는다(<그림 폴더>/길안내-내자리-<엔진>-<색>.png).
//   Playwright는 playwright-cli(전역)의 것을 쓴다. 다른 곳의 것을 쓰려면 PLAYWRIGHT_CORE=<playwright-core 폴더>.
// 사람은 지어낸 것이다(물개).

import { createServer } from 'node:http';
import { mkdir, readFile, stat } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { launchWebkit, NO_WEBKIT, pw } from './lib-browser.mjs';

const args = process.argv.slice(2);
const [dist, shots] = args.filter((a) => !a.startsWith('--'));
const ONLY = (args.find((a) => a.startsWith('--browser=')) || '').slice('--browser='.length);
if (ONLY && !['chromium', 'webkit'].includes(ONLY)) { console.error(`모르는 브라우저: ${ONLY} (chromium이나 webkit)`); process.exit(2); }
if (!dist) { console.error('쓰는 법: node scripts/browser-mapclash.mjs <지은 dist 폴더> [그림 폴더] [--browser=chromium|webkit]'); process.exit(2); }
if (shots) await mkdir(shots, { recursive: true });

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8', '.gz': 'application/gzip' };
const server = await new Promise((ok, no) => {
  const s = createServer(async (req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const file = join(dist, p);
    try { if (p.includes('..') || !(await stat(file)).isFile()) throw 0; res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' }); res.end(await readFile(file)); } catch { res.writeHead(404); res.end(); }
  });
  s.once('error', no);
  s.listen(0, '127.0.0.1', () => ok(s));
});
const BASE = `http://127.0.0.1:${server.address().port}/`;

const ex = JSON.parse(await readFile(join(dist, 'data/exhibitors.json'), 'utf8')).ex;
const byName = new Map(ex.map((r) => [r[1], r]));
// R77 그림(6b)과 같은 곳들: LG 부스에서 Waymo(2번)까지 길 안내. 웨스트 홀 이름 옆에 4번(SoundHound)이 있다. 내 자리 고리 옆에 다른 회사(AURZEN) 이름이 있다.
const rows = ['LG Electronics', 'Waymo', 'Qualcomm', 'SoundHound AI', 'Agility Robotics', 'Red Hat'].map((n) => byName.get(n)).filter((r) => r && r[7]?.[0]);
if (rows.length < 3) { console.error('시험에 쓸 회사(부스가 있는 곳)를 자료에서 못 찾았다.'); process.exit(2); }
const INTERESTS = rows.map((r) => ({ id: r[0], day: 1 }));
const from = rows[0], to = rows[1];
const fromKey = from[7][0].split('@').reverse().join('|');

let bad = 0, good = 0;
const skipped = [];
const ok = (cond, what, more = '') => { if (cond) good += 1; else bad += 1; console.log(`${cond ? '됨' : '!! 안 됨'} | ${what}${more !== '' ? ` · ${more}` : ''}`); };
const launch = (engine) => (engine === 'chromium' ? pw.chromium.launch({ channel: 'chromium' }).catch(() => pw.chromium.launch({ channel: 'chrome' })) : launchWebkit());

// 화면의 지도 위 것들의 네모(px): 글자 · 번호 동그라미 · 끝 핀 · 내 자리.
const MEASURE = () => {
  const svg = document.querySelector('svg.map');
  const world = svg.querySelector('.world');
  const kids = [...world.children];
  const labelLayer = kids.find((g) => g.getAttribute('font-weight') === '700');
  const pinLayer = kids[kids.indexOf(labelLayer) - 1];
  const box = (n) => { const r = n.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
  const labels = [...labelLayer.querySelectorAll('text')].map((t) => ({ text: t.textContent, rect: box(t) }));
  const pins = [...pinLayer.children].map((g) => ({ id: g.dataset.pin, no: g.querySelector('text').textContent, circle: box(g.querySelector('circle')), num: box(g.querySelector('text')) }));
  const end = world.querySelector('#me-layer [data-endpin]');
  const meDots = [...world.querySelectorAll('#me-layer > circle')].map(box).filter((r) => r[2] - r[0] < 80);
  const vis = svg.getBoundingClientRect();
  return { labels, pins, end: end ? box(end) : null, meDots, vis: [vis.left, vis.top, vis.right, vis.bottom], navId: document.querySelector('#view > .page').mapApi.nav?.id || null };
};
const cut = (a, b, m = 0) => a[0] < b[2] - m && b[0] < a[2] - m && a[1] < b[3] - m && b[1] < a[3] - m;
const area = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
const inView = (r, v) => r[2] > v[0] && r[0] < v[2] && r[3] > v[1] && r[1] < v[3];

for (const engine of ONLY ? [ONLY] : ['chromium', 'webkit']) {
  for (const theme of ['light', 'dark']) {
    const tag = `${engine === 'chromium' ? '크롬' : '사파리'} · ${theme === 'light' ? '밝게' : '어둡게'}`;
    const browser = await launch(engine);
    if (!browser) { skipped.push(tag); console.log(`건너뜀 | ${tag} | ${NO_WEBKIT}`); continue; }
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: engine === 'chromium', colorScheme: theme, locale: 'ko-KR' });
    await ctx.addInitScript(([items, th]) => {
      if (location.protocol === 'about:' || sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      const put = (k, v) => localStorage.setItem(`ces2027.${k}`, JSON.stringify(v));
      put('theme.v1', th);
      put('profile.v1', { nick: '물개', tag: 'stu', line: '바다에서 온 개발자' });
      put('interests.v1', items);
      put('stops.v1', { 비움: true }); // 고른 회사들의 번호만 본다(앱에 든 차례는 browser-ourroute · browser-map3dfirst가 본다)
      put('hometip.v1', { closed: true });
      put('mapHint.v1', 1); put('mapRough.v1', 1);
      // 이 시험은 2D 지도의 글자 겹침을 본다. 지도는 3D로 먼저 열리므로(R82) "2D를 골라 둔 폰"으로 둔다.
      put('mapMode.v1', '2d');
    }, [INTERESTS, theme]);
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    await page.goto(`${BASE}#/map`);
    await page.locator('svg.map').first().waitFor({ timeout: 20000 });
    await page.waitForFunction(() => document.querySelector('#view > .page')?.mapApi?.spots?.size > 0, null, { timeout: 20000 });
    await page.evaluate((key) => { const g = document.querySelector('#view > .page').mapApi; const s = g.spots.get(key); const [place, code] = key.split('|'); localStorage.setItem('ces2027.where.v1', JSON.stringify({ by: 'booth', campus: 'LVCC', place, code, x: s.x, z: s.z, at: Date.now() })); }, fromKey);
    await page.evaluate(() => { location.hash = '#/home'; });
    await page.waitForTimeout(400);
    await page.evaluate((id) => { location.hash = `#/map/go/${encodeURIComponent(id)}`; }, to[0]);
    await page.locator('svg.map .route-nav polyline').first().waitFor({ timeout: 20000 });
    await page.waitForFunction(() => document.querySelector('.mapx')?.dataset.roadnet, null, { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(1800);
    if (shots) await page.screenshot({ path: join(shots, `길안내-내자리-${engine === 'chromium' ? '크롬' : '사파리'}-${theme === 'light' ? '밝게' : '어둡게'}.png`) });
    const m = await page.evaluate(MEASURE);
    const shown = m.labels.filter((l) => inView(l.rect, m.vis));
    const target = m.pins.find((p) => p.id === m.navId);
    ok(!!m.end && !!target, `${tag} · 길 안내 중: 끝 핀과 가는 곳의 번호(${target?.no ?? '?'})가 있어요`);
    if (m.end && target) ok(area(m.end, target.num) === 0, `${tag} · 끝 핀이 번호 글자를 가리지 않는다(핀은 번호 동그라미 위에 선다)`, `겹친 넓이 ${area(m.end, target.num).toFixed(1)}px²`);
    const underMe = shown.filter((l) => m.meDots.some((d) => cut(l.rect, d, 1)));
    ok(m.meDots.length > 0 && underMe.length === 0, `${tag} · 내 자리 표시(점 · 고리)에 걸린 이름이 없다`, underMe.map((l) => l.text).join(', ') || `내 자리 표시 ${m.meDots.length}개`);
    const underEnd = m.end ? shown.filter((l) => cut(l.rect, m.end, 1)) : [];
    ok(underEnd.length === 0, `${tag} · 끝 핀에 걸린 이름이 없다`, underEnd.map((l) => l.text).join(', '));
    const onNums = shown.filter((l) => m.pins.some((p) => cut(l.rect, p.circle, 1)));
    ok(onNums.length === 0, `${tag} · 번호 동그라미에 걸친 이름(홀 이름 · 회사 이름)이 없다`, onNums.map((l) => l.text).join(', '));
    const texts = shown.map((l) => l.text);
    const twice = [...new Set(texts.filter((t, i) => texts.indexOf(t) !== i))];
    ok(twice.length === 0, `${tag} · 같은 이름이 두 번 보이지 않는다`, twice.join(', ') || texts.join(' · '));
    const pinNums = m.pins.filter((p) => inView(p.circle, m.vis)).map((p) => p.no);
    ok(pinNums.length >= 3, `${tag} · 번호 동그라미가 화면에 보인다`, pinNums.join(' '));
    ok(errs.length === 0, `${tag} · 오류 없음`, errs.slice(0, 2).join(' | '));
    await browser.close();
  }
}
server.close();
if (!good && !bad) { bad += 1; console.log('!! 안 됨 | 본 엔진이 하나도 없다'); }
console.log(`\n됨 ${good} · 안 됨 ${bad} · 건너뜀 ${skipped.length}${skipped.length ? ` (${skipped.join(', ')})` : ''}`);
process.exit(bad ? 1 : 0);
