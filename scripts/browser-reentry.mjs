// 브라우저 시험: 쓰던 폰이 앱에 다시 들어올 때 새 판이 있는지 묻는다(R10, 셋째 리뷰의 남는 약점 5를 재현해 본 것).
// 리뷰는 "WebKit은 같은 탭에 머물다 주소로 다시 들어가면 새 판을 묻지 않는다"고 했다. 여기서 길마다 재 본다:
//   옛 판을 서비스 워커가 맡은 뒤 서버에 새 판을 올리고, 그 길로 다시 들어온 다음 서버가 sw.js 요청을 받았는지 · "새 판이 있다" 띠가 뜨는지 본다.
//   ① 쪽을 새로 여는 길(같은 탭에서 주소로 다시 들어옴 · 다른 곳에 갔다가 들어옴 · 새로 고침 · 새 탭)은 묻는다 — 검사.
//   ② 화면으로 돌아오는 길(뒤에 있다가 10분 넘어 돌아옴, web/offline.js)도 묻는다 — 검사.
//   ③ 쪽을 새로 열지 않는 길(주소의 # 뒤만 바뀜 · 앱 안의 탭)은 어느 브라우저도 묻지 않는다 — 재 본 값만 적는다(브라우저가 쪽을 받지 않으니 물을 때가 없다).
// "새 판" 흉내는 scripts/fake-next.mjs(서버가 sw.js · version.json · 조각을 바꿔 준다). 머리글은 GitHub Pages와 같은 max-age=600.
// 쓰는 법: node scripts/browser-reentry.mjs <지은 dist 폴더> [--browser=chromium|webkit]  (틀: scripts/lib-browser.mjs)

import { run } from './lib-browser.mjs';
import { fakeNext } from './fake-next.mjs';

await run({ title: 'reentry', timeout: 30000 }, async (t) => {
  const URL = t.url;
  let turn = 0;
  const next = await fakeNext(t.dist, 1);
  t.net.cache = 'max-age=600';
  t.net.swap = async (path, body) => (!turn || body == null ? body : next.body(path, body));
  const asks = () => t.net.served.filter((p) => p === '/sw.js').length;
  // 길: [이름, 묻는 것이 맞나(null이면 재 보기만), 하는 일(page, context) → 볼 쪽]
  const WAYS = [
    ['같은 탭에서 주소로 다시 들어옴(빈 쪽 → 앱)', true, async (page) => { await page.goto('about:blank'); await page.goto(`${URL}#/find`); return page; }],
    ['같은 탭에서 다른 곳에 갔다가 주소로 다시 들어옴', true, async (page) => { await page.goto(`${URL}version.json`); await page.goto(`${URL}#/find`); return page; }],
    ['새로 고침', true, async (page) => { await page.reload(); return page; }],
    ['새 탭', true, async (page, context) => { const p = await context.newPage(); await p.goto(`${URL}#/find`); return p; }],
    ['뒤에 있다가 11분 뒤에 화면으로 돌아옴(시계를 돌림)', true, async (page) => {
      await page.evaluate(() => { const real = Date.now.bind(Date); Date.now = () => real() + 11 * 60 * 1000; document.dispatchEvent(new Event('visibilitychange')); });
      return page;
    }],
    ['주소의 # 뒤만 바뀜(쪽을 새로 열지 않음)', null, async (page) => { await page.goto(`${URL}#/card`); return page; }],
    ['앱 안의 탭을 누름(쪽을 새로 열지 않음)', null, async (page) => { await page.locator('.tabs a[data-tab="record"]').click(); await page.waitForTimeout(500); await page.locator('.tabs a[data-tab="map"]').click(); return page; }],
  ];
  for (const [name, must, go] of WAYS) {
    turn = 0;
    const { page, context } = await t.phone();
    await page.goto(`${URL}#/find`);
    let held = false;
    for (let i = 0; i < 40 && !held; i += 1) { held = await page.evaluate(async () => !!navigator.serviceWorker.controller && (await caches.keys()).some((k) => k.startsWith('ces2027-2'))).catch(() => false); if (!held) await page.waitForTimeout(500); }
    await page.waitForTimeout(1500);
    const before = asks();
    turn = 1; // 서버에 새 판이 올라왔다
    const t0 = Date.now();
    let seen = page, failed = '';
    try { seen = await go(page, context); } catch (e) { failed = String(e).slice(0, 80); }
    let band = false, at = 0;
    for (let i = 0; i < 24 && !band; i += 1) {
      await seen.waitForTimeout(500);
      band = await seen.evaluate(() => { const u = document.getElementById('update'); return !!u && !u.hidden; }).catch(() => false);
      if (asks() > before && !at) at = Date.now() - t0;
    }
    const asked = asks() - before;
    const line = `sw.js를 다시 물은 수 ${asked}${at ? ` (${(at / 1000).toFixed(1)}초 뒤)` : ''} · "새 판이 있다" 띠 ${band ? '뜸' : '안 뜸'}${failed ? ` · 가는 중 오류 ${failed}` : ''}`;
    if (must) t.check(held && asked >= 1 && band, `${name}: 새 판이 있는지 묻고 띠가 뜬다 — ${line}`);
    else t.info(`${name}: ${line}`);
    await context.close();
  }
});
