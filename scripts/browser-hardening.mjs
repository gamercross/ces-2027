// 브라우저 시험: 위치(R12: 권한 거부 · 흐린 위치 · 튄 위치 · 뒤로 간 화면) · 홀 안 길(R21 · R89) · 인터넷 없이 다시 열기.
// 알림(R24)은 #129에서 없어진 기능이라 뺐고, 남은 것(명함 넣는 부스의 지도 테두리)만 본다.
// 쓰는 법: node scripts/browser-hardening.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<폴더>]  (틀: scripts/lib-browser.mjs)

import { run } from './lib-browser.mjs';

await run({ title: 'hardening' }, async (t) => {
  const { page } = await t.phone();
  const URL = t.url;
  const check = t.check;
  await page.setViewportSize({ width: 360, height: 740 });
  await page.addInitScript(() => {
    localStorage.setItem('ces2027.eventBooths.v1', JSON.stringify({ 'LVCC_N|10000': { by: 'team' } }));
    localStorage.setItem('ces2027.where.v1', JSON.stringify({ by: 'booth', campus: 'lvcc', place: 'LVCC_N', code: '10000', x: 10, z: 10, at: 0 }));
    window.__geo = { watches: new Map(), cleared: [], next: 0 };
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: {
      getCurrentPosition(_success, error) { error({ code: 1 }); },
      watchPosition(success, error) { const id = ++window.__geo.next; window.__geo.watches.set(id, { success, error }); return id; },
      clearWatch(id) { window.__geo.cleared.push(id); window.__geo.watches.delete(id); },
    } });
  });
  await page.route('**/data/exhibitors.json', (route) => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({
      ex: [
        ['fixture-start', '시험 시작 회사', '', -1, '', 0, '', ['10000@LVCC_N']],
        ['fixture-target', '시험 목적 회사', '', -1, '', 0, '', ['10100@LVCC_N']],
      ],
      catsKo: {},
      cats: {},
      countries: [],
      link: 'https://example.test/{id}',
    }),
  }));
  await page.goto(`${URL}#/map/at/fixture-target`);
  await page.getByRole('heading', { name: '시험 목적 회사' }).waitFor();

  await page.getByRole('button', { name: '내 자리에서 길 보기' }).click();
  // R89: 통로를 따라가는 길. 부스 자리가 어림이라 점선이다.
  await page.locator('svg.map .route-nav polyline[data-rstyle="dots"]').first().waitFor({ state: 'attached' }).catch(() => {});
  check(await page.locator('svg.map .route-nav polyline[data-rstyle="dots"]').count() >= 1 && await page.locator('#me-layer line, #me-layer polyline').count() === 0,
    'R21 · R89: 부스까지의 홀 안 길을 어림(점선)으로 그리고 곧은 줄은 없다');

  // "내 위치" 칸은 판의 바탕에 있다: 카드를 닫고 판을 올린다.
  await page.locator('.sheet-close').click();
  await page.waitForTimeout(400);
  await page.evaluate(() => document.querySelector('#view > .page').mapApi.sheet.setState('full'));
  await page.waitForTimeout(600);
  await page.getByRole('button', { name: 'GPS로 찾기' }).click();
  await page.getByText('위치를 못 쓴다. 가까운 부스 번호를 적는다.').waitFor();
  check(true, 'R12: 위치 권한을 거부하면 부스 번호로 맞추는 방법을 알린다');

  await page.getByRole('button', { name: '따라가기 켜기' }).click();
  const state = await page.evaluate(() => ({ id: window.__geo.next }));
  await page.evaluate((id) => window.__geo.watches.get(id).success({ coords: { latitude: 36.1324, longitude: -115.1523, accuracy: 400 } }), state.id);
  check(JSON.parse(await page.evaluate(() => localStorage.getItem('ces2027.where.v1'))).by === 'booth',
    'R12: 정확도가 낮은 위치는 저장하지 않는다');
  await page.evaluate((id) => window.__geo.watches.get(id).success({ coords: { latitude: 36.1324, longitude: -115.1523, accuracy: 20 } }), state.id);
  const accepted = await page.evaluate(() => localStorage.getItem('ces2027.where.v1'));
  check(JSON.parse(accepted).by === 'gps', 'R12: 정확도가 괜찮은 위치는 저장한다');
  await page.evaluate(() => { const now = Date.now; Date.now = () => now() + 21000; });
  await page.evaluate((id) => window.__geo.watches.get(id).success({ coords: { latitude: 36.2, longitude: -115.1, accuracy: 10 } }), state.id);
  check(await page.evaluate(() => localStorage.getItem('ces2027.where.v1')) === accepted,
    'R12: 갑자기 멀리 튄 위치는 저장하지 않는다');

  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  check(await page.evaluate((id) => window.__geo.cleared.includes(id), state.id),
    'R12: 화면이 뒤로 가면 위치 감시를 멈춘다');
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForFunction((id) => window.__geo.next > id, state.id);
  check(await page.getByRole('button', { name: '따라가기 끄기' }).count() === 1,
    'R12: 화면으로 돌아오면 따라가기를 다시 켠다');

  // R24(가까운 이벤트 부스 · 마감 알림 띠와 폰 알림)는 #129(앱 줄이기)에서 없어졌다: 알림 띠가 화면에 없고 알림을 거는 곳도 없다.
  // 남은 일은 지도에서 보는 것이다: 전에 표시해 둔 "명함 넣는 부스"는 지도의 부스 칸에 테두리로 남는다.
  await page.unroute('**/data/exhibitors.json');
  await page.goto('about:blank');
  await page.goto(`${URL}#/map`);
  await page.locator('svg.map').waitFor();
  await page.locator('.chip-go', { hasText: /^노스$/ }).click();
  await page.waitForTimeout(2000);
  const marked = await page.evaluate(() => {
    localStorage.setItem('ces2027.eventBooths.v1', JSON.stringify({}));
    const m = document.querySelector('#view > .page').mapApi;
    const key = [...document.querySelectorAll('rect[data-key]')][0]?.dataset.key;
    return { key, plain: document.querySelector(`rect[data-key="${key}"]`)?.getAttribute('stroke'), spot: m.spots.get(key) };
  });
  await page.addInitScript((key) => { try { localStorage.setItem('ces2027.eventBooths.v1', JSON.stringify({ [key]: { by: 'team' } })); } catch { /* 빈 쪽 */ } }, marked.key);
  await page.goto('about:blank');
  await page.goto(`${URL}#/map`);
  await page.locator('svg.map').waitFor();
  await page.locator('.chip-go', { hasText: /^노스$/ }).click();
  await page.waitForTimeout(2000);
  const edge = await page.evaluate((key) => { const r = document.querySelector(`rect[data-key="${key}"]`); return r && { stroke: r.getAttribute('stroke'), width: r.getAttribute('stroke-width') }; }, marked.key);
  check(marked.plain === 'none' && !!edge && edge.stroke !== 'none' && Number(edge.width) > 0, `R24에서 남은 것: 명함 넣는 부스(${marked.key})는 지도에 테두리가 있다 (${JSON.stringify(edge)})`);

  await page.waitForFunction(() => !!navigator.serviceWorker?.controller);
  await page.waitForFunction(() => caches.keys().then((ks) => ks.length > 0));
  t.net.up = false;
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('svg.map').waitFor();
  check(await page.evaluate(async () => (await fetch('data/places.json')).ok),
    'R12 · R21: 받은 지도 자료와 앱 화면을 인터넷 없이 다시 연다');
  t.net.up = true;
});
