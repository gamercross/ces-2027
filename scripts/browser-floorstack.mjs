// 브라우저 시험: 정식 배치도를 넣은 폰의 「층 벌려 보기」 — 3D에서 한 건물의 층을 위아래로 벌려 쌓고, 층을 오르내리는 곳과 길을 세로로 잇는다. 크롬 · WebKit 둘 다.
//   1. 배치도가 없는 폰과 층이 하나인 건물에는 단추가 없다.
//   2. 단추 하나로 층이 다 화면에 들어온다: 층마다 이름표, 층 사이에는 에스컬레이터 · 승강기의 줄. 2D에서 누르면 3D로 바뀐다.
//   3. 벌려 놓은 다른 층을 누르면 그 층이 켜지고, 쌓인 층들은 화면에서 그 자리에 있다.
//   4. 갈 곳의 번호와 길 안내의 줄이 제 층 위에 선다. 층을 바꾸는 자리는 위아래로 이어진다.
//   5. 다시 누르면 고른 층만 남는다.
// 배치도와 동선은 모두 지어낸 것이다(scripts/fake-planfile.mjs).
// 쓰는 법: node scripts/browser-floorstack.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<폴더>]

import { run } from './lib-browser.mjs';
import { fakePlanOf } from './fake-planfile.mjs';

await run({ title: 'floorstack', timeout: 20000 }, async (t) => {
  const { check } = t;
  const { doc, at } = await fakePlanOf(t.dist);
  const pick = (k, f) => { const all = [...at.keys()].filter((key) => key.startsWith(`${k}|`) && (k !== 'LVCC_W' || /^\d+$/.test(key.split('|')[1]))); return `${all[Math.floor((all.length - 1) * f)].split('|')[1]}@${k}`; };
  const day = { 동선: [{ 날: '2027-01-06', 줄: [pick('LVCC_W', 0.3), pick('LVCC_W_MTG', 0.5)].map((b, i) => ({ id: `s${i + 1}`, 때: `1${i}:00`, 글: `연습 회사 ${i + 1}`, 부스: b, ...(i ? { 탈것: '걸어서' } : {}) })) }] };
  const put = async (page, what) => {
    await page.goto('about:blank');
    await page.goto(`${t.url}#/prep/list`);
    await page.locator('.prep-page .prep-item').first().waitFor();
    await page.locator('.prep-open-import').click();
    await page.locator('.prep-import input[type="file"]').setInputFiles({ name: '넣기.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(what)) });
    await page.waitForFunction(() => document.querySelector('.prep-import').hidden);
  };
  const cold = async (page, hash) => { await page.goto('about:blank'); await page.goto(`${t.url}${hash}`); await page.waitForFunction(() => document.querySelector('#view > .page')?.mapApi && document.querySelector('.mapx')?.dataset.waynet); };
  const three = (page) => page.waitForFunction(() => document.querySelector('.mapx').dataset.mode === '3d' && document.querySelector('.map-frame canvas')?.dataset.ms);
  const hall = async (page, ko) => { await page.evaluate((c) => [...document.querySelectorAll('.chip-go')].find((x) => x.textContent === c).click(), ko); await page.waitForTimeout(700); };
  const see = (page) => page.evaluate(() => {
    const cv = document.querySelector('.map-frame canvas'), api = document.querySelector('#view > .page').three, bar = document.querySelector('.plan-bar:not([hidden])'), btn = bar?.querySelector('.plan-stack');
    return { mode: document.querySelector('.mapx').dataset.mode, stack: cv?.dataset.stack || '', climbs: Number(cv?.dataset.climbs || 0), btn: btn ? btn.getAttribute('aria-pressed') : null, floor: bar?.querySelector('.plan-floors [aria-pressed="true"]')?.textContent || '',
      top: document.querySelector('.mapx-top').getBoundingClientRect().bottom, bottom: document.querySelector('.sheet')?.getBoundingClientRect().top || innerHeight, cv: cv ? cv.getBoundingClientRect().top : 0,
      floors: api?.floorsOnScreen() || [], pins: api?.pinsOnScreen() || [], lines: api?.linesOnScreen().filter((l) => !l.case).map((l) => ({ floor: l.floor, alpha: l.alpha, y: l.pts.map((p) => p[1]) })) || [], labels: api?.labelsOnScreen().labels.map((l) => l.text) || [], wide: document.documentElement.scrollWidth - innerWidth };
  });
  const press = async (page) => { await page.locator('.plan-stack').click(); await page.waitForTimeout(700); };
  const inside = (s) => s.floors.length === 2 && s.floors.every((f) => f.rect[1] + s.cv >= s.top - 1 && f.rect[3] + s.cv <= s.bottom + 1 && f.rect[0] >= 0);

  // 1. 배치도가 없는 폰
  const { page, context } = await t.phone({ width: 360, height: 740, hasTouch: true, map: '3d' });
  await put(page, day);
  await cold(page, '#/map');
  await three(page);
  await hall(page, '웨스트');
  check((await see(page)).btn === null, '배치도가 없는 폰에는 「층 벌려 보기」가 없다');

  // 2. 벌리기
  await put(page, doc);
  await cold(page, '#/map');
  await three(page);
  await hall(page, '노스');
  const north = await see(page);
  await hall(page, '웨스트');
  const flat = await see(page);
  check(north.btn === null && flat.btn === 'false' && !flat.stack && !flat.floors.length, '층이 하나인 건물에는 단추가 없고, 둘 이상이면 있다. 누르기 전에는 고른 층만 보인다');
  await press(page);
  const open = await see(page);
  check(open.btn === 'true' && open.stack === 'west:1,2:1:2' && inside(open) && open.wide <= 0, `누르면 두 층의 이름표가 다 보이는 칸 안에 서고(360px), 층 사이가 에스컬레이터 · 승강기로 이어진다 (${open.stack})`);
  check(!open.labels.some((l) => l === '에스컬레이터' || l === '승강기' || /층으로/.test(l)), `벌린 동안에는 줄이 말하는 것을 글로 또 적지 않는다 (${open.labels.join(' · ')})`);
  await t.shot(page, 'floorstack-1');

  // 3. 다른 층 누르기
  const tag = (s, ko) => s.floors.find((f) => f.ko === ko)?.rect;
  const up = tag(open, '2층');
  await page.touchscreen.tap((up[0] + up[2]) / 2, (up[1] + up[3]) / 2 + open.cv);
  await page.waitForTimeout(700);
  const second = await see(page);
  const moved = Math.max(...['1층', '2층'].map((ko) => { const a = tag(open, ko), b = tag(second, ko); return a && b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : Infinity; }));
  check(second.floor === '2층' && second.stack === 'west:1,2:2:2' && moved < 4, `벌려 놓은 2층의 이름표를 누르면 2층이 켜지고, 쌓인 층들은 화면에서 그 자리다 (움직임 ${moved.toFixed(1)}px)`);
  await page.locator('.plan-floors .seg', { hasText: '1층' }).click();
  await page.waitForTimeout(500);
  check((await see(page)).stack === 'west:1,2:1:2', '위의 층 단추로도 바꾼다');

  // 짐작으로 이은 승강기: 이름이 놓이게 그 자리로 가까이 간다
  const lift = doc.links.find((l) => l[0] === 'lift');
  await page.evaluate(([x, z]) => { const api = document.querySelector('#view > .page').three, c = api.getCam(); api.setCam({ ...c, x, z: z - 60, k: c.k * 1.4 }); }, [lift[2] / 10, lift[3] / 10]);
  await page.waitForTimeout(400);
  const close = await see(page);
  check(close.labels.includes('승강기(짐작)'), `짐작으로 이은 줄에는 「짐작」이라고 쓴다 (${close.labels.filter((l) => /짐작/.test(l)).join(' · ')})`);

  // 5. 접기
  await press(page);
  const shut = await see(page);
  check(shut.btn === 'false' && !shut.stack && !shut.floors.length && shut.floor === '1층', '다시 누르면 고른 층만 남는다');

  // 2D에서 누르기
  await page.locator('.ctl-wide').click();
  await page.waitForFunction(() => document.querySelector('.mapx').dataset.mode === '2d');
  await page.waitForTimeout(600);
  const two = await see(page);
  await press(page);
  await three(page);
  await page.waitForTimeout(700);
  const back = await see(page);
  check(two.btn === 'false' && back.mode === '3d' && back.stack.startsWith('west:') && inside(back), '2D에서 누르면 3D로 바뀌면서 벌어진다');

  // 4. 번호와 길 (3D를 골라 둔 폰으로 돌아간다: 「층 벌려 보기」는 어느 지도로 열지를 바꾸지 않는다)
  await page.evaluate(() => localStorage.setItem('ces2027.mapMode.v1', JSON.stringify('3d')));
  await cold(page, '#/map/day/1/s2');
  await three(page);
  await page.locator('.stop-card button', { hasText: '길 안내 시작' }).click();
  await page.waitForFunction(() => /끝내기/.test(document.querySelector('.navbar')?.innerText || ''));
  await page.waitForTimeout(900);
  if ((await see(page)).btn !== 'true') await press(page);
  await page.waitForTimeout(500);
  const way = await see(page);
  const on = (id) => way.lines.filter((l) => l.floor === id), mean = (id) => { const y = on(id).flatMap((l) => l.y); return y.reduce((a, b) => a + b, 0) / y.length; };
  check(on('T1').length > 0 && on('T2').length > 0 && way.climbs === 1 && [...on('T1'), ...on('T2')].every((l) => l.alpha >= 0.9), `길 안내: 1층의 길과 2층의 길이 다 진하게 제 층 위에 서고, 층을 바꾸는 자리 ${way.climbs}곳이 위아래로 이어진다`);
  check(mean('T2') < mean('T1') - 30, `2층의 길이 화면에서 1층의 길보다 위에 있다 (${Math.round(mean('T1') - mean('T2'))}px)`);
  await t.shot(page, 'floorstack-2');
  await context.close();
});
