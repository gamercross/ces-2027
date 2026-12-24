// 브라우저 시험: 배포 직후에 서버가 옛 파일과 새 파일을 섞어 줄 때(12/20 배포 직후에 처음 연 폰에서 지도가 안 열린 일).
// 고장의 까닭: 서비스 워커는 받은 파일을 그 판 이름으로 통째로 담는다. 섞인 것을 담으면 다음 배포까지 그대로 쓴다:
//   새 화면 조각이 옛 store.js를 만나 "이름을 못 찾는다"로 「화면을 불러오지 못했어요」가 되고, 다시 받아도 같은 담음에서 나와 못 고친다.
// 그래서 담기 전에 파일마다 지문을 확인하고(web/sw.js의 fill), 하나라도 그 판의 것이 아니면 담지 않는다. 다음에 열 때 처음부터 다시 받는다.
// 두 길을 본다: ① 처음 연 폰 ② 옛 판을 쓰던 폰. 끝에 인터넷을 끊고도 연다.
// "새 판"과 섞임은 scripts/fake-next.mjs로 흉내 낸다(섞임 = 새 sw.js · version.json · 화면 조각 + 옛 store.js).
// 쓰는 법: node scripts/browser-mix.mjs <지은 dist 폴더> [--browser=chromium|webkit]  (틀: scripts/lib-browser.mjs)

import { run } from './lib-browser.mjs';
import { fakeNext } from './fake-next.mjs';

await run({ title: 'mix', timeout: 30000 }, async (t) => {
  const URL = t.url;
  const check = t.check;
  const next = await fakeNext(t.dist, 1);
  // 서버가 주는 것: 'old' 옛 판 · 'mixed' 섞임 · 'new' 새 판
  let mode = 'old';
  t.net.cache = 'max-age=600'; // GitHub Pages와 같은 머리글
  t.net.swap = (path, body) => {
    if (mode === 'old' || body == null) return body;
    if (mode === 'mixed' && path === '/store.js') return body;
    return next.body(path, body);
  };
  // 서비스 워커만 받는 파일(첫 화면은 안 쓴다)이 나간 횟수: 담기를 한 번 해 봤는지 안다.
  const fills = () => t.net.served.filter((p) => p === '/vendor/jsqr/jsQR.js').length;
  const until = async (page, fn, ms = 40000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await page.waitForTimeout(400); } return false; };
  const state = (page) => page.evaluate(async (name) => {
    const names = (await caches.keys()).filter((k) => k.startsWith('ces2027-2'));
    const held = [];
    for (const n of names) {
      const cache = await caches.open(n);
      const has = async (path, word) => { const hit = await cache.match(path); return hit ? (await hit.text()).includes(word) : null; };
      const store = await has('store.js', `export const ${name}`), view = await has('views/map.js', `import { ${name} }`);
      held.push({ n, files: (await cache.keys()).length, store, view, mixed: view === true && store === false });
    }
    return {
      ctrl: !!navigator.serviceWorker.controller,
      held,
      mixed: held.filter((h) => h.mixed).length,
      map: !!document.querySelector('.map-frame .map'),
      fail: !!document.querySelector('#view [role="alert"]'),
      text: (document.querySelector('#view')?.innerText || '').slice(0, 20).replace(/\n/g, ' / '),
      band: !document.getElementById('update')?.hidden,
      v: await fetch('version.json').then((r) => r.json()).then((j) => j.v).catch(() => ''),
    };
  }, next.name).catch(() => ({ held: [], mixed: 0 }));
  // 쪽을 새로 여는 것은 "다시 들어오기"로 한다. 앱이 스스로 다시 여는 중이면(다시 열기를 누른 뒤) 그것이 끝난 뒤에 한다.
  const enter = async (page, hash = '') => {
    for (let i = 0; ; i += 1) {
      try { await page.goto('about:blank'); await page.goto(`${URL}${hash}`); return; } catch (e) { if (i >= 3 || !/interrupted by another navigation/.test(String(e))) throw e; await page.waitForTimeout(1500); }
    }
  };
  // 지도가 열리거나 「화면을 불러오지 못했어요」가 뜰 때까지(저절로 한 번 다시 여는 것까지) 기다린 뒤의 모습
  const mapOpen = async (page, ms = 20000) => { await until(page, async () => (await state(page)).map, ms); await page.waitForTimeout(600); return state(page); };
  const says = (s) => `${s.map ? '지도가 열림' : `안 열림("${s.text || ''}")`} · 판 ${s.v || '?'} · 담음 ${s.held.map((h) => `${h.n.slice(8)}(${h.files}개${h.mixed ? ' · 섞임' : ''})`).join(', ') || '없음'}`;

  // ---- ① 처음 연 폰: 배포 직후(섞인 서버)에 첫 화면을 연다
  mode = 'mixed';
  const a = await t.phone({ map: 'auto' });
  await a.page.goto(URL);
  await until(a.page, () => fills() >= 1);
  await a.page.waitForTimeout(3000); // 담기가 끝나거나 버려질 때까지
  const a1 = await state(a.page);
  check(a1.mixed === 0, `처음 연 폰: 섞인 파일은 새 판 이름으로 담지 않는다 (섞인 담음 ${a1.mixed}개 · 서비스 워커가 ${a1.ctrl ? '맡음' : '안 맡음'} · 담음 ${a1.held.map((h) => `${h.n.slice(8)} ${h.files}개`).join(', ') || '없음'})`);
  // 배포가 자리 잡았다(모두 새 판). 다시 열면 이번에는 담는다. 그다음에 열면 지도가 열린다.
  mode = 'new';
  await enter(a.page);
  const settled = await until(a.page, async () => { const s = await state(a.page); return s.ctrl && s.held.some((h) => h.store && h.view); });
  await enter(a.page, '#/map');
  const a2 = await mapOpen(a.page);
  check(settled && a2.map && !a2.fail && a2.mixed === 0 && a2.v === next.version, `처음 연 폰: 서버가 자리 잡은 뒤 다시 열면 새 판을 담고, 그다음에 열면 지도가 열린다 — ${says(a2)}`);
  await a.context.setOffline(true);
  await enter(a.page, '#/map');
  const a3 = await mapOpen(a.page);
  check(a3.map && !a3.fail, `처음 연 폰: 그 뒤에는 인터넷을 끊고 열어도 지도가 열린다 — ${says(a3)}`);
  await a.context.setOffline(false);
  t.info(`① 처음 연 폰: 섞인 채 담은 것 ${a1.mixed}개 → 자리 잡은 뒤 ${says(a2)}`);
  await a.context.close();

  // ---- ② 옛 판을 쓰던 폰: 새 판이 섞여 올라온다
  mode = 'old';
  const b = await t.phone({ map: 'auto' });
  await b.page.goto(URL);
  const had = await until(b.page, async () => { const s = await state(b.page); return s.ctrl && s.held.length === 1; });
  const before = fills();
  mode = 'mixed';
  await b.page.reload();
  await until(b.page, () => fills() > before);
  await b.page.waitForTimeout(3000);
  const b1 = await state(b.page);
  check(had && b1.mixed === 0, `쓰던 폰: 섞인 새 판은 받아 두지 않는다 (섞인 담음 ${b1.mixed}개 · 띠 ${b1.band ? '뜸' : '안 뜸'})`);
  // 띠가 떴으면(섞인 것을 받아 둔 폰) 사람이 누르는 대로 눌러 본다.
  if (b1.band) { await b.page.locator('#update-go').click().catch(() => {}); await b.page.waitForTimeout(6000); }
  await enter(b.page, '#/map');
  const b2 = await mapOpen(b.page);
  check(b2.map && !b2.fail, `쓰던 폰: 섞인 판이 올라온 동안에도 지도가 열린다 — ${says(b2)}`);
  // 배포가 자리 잡았다. 다시 열면 새 판을 받아 두고 띠가 뜬다. 누르면 새 판으로 열린다.
  mode = 'new';
  await b.page.reload();
  const band = await until(b.page, async () => (await state(b.page)).band);
  const b3 = await state(b.page);
  check(band && b3.mixed === 0 && b3.v !== next.version, `쓰던 폰: 서버가 자리 잡으면 새 판을 받아 두고 "새 판이 있다" 띠가 뜬다. 누르기 전에는 쓰던 판이다 (띠 ${band ? '뜸' : '안 뜸'} · 판 ${b3.v})`);
  if (band) await b.page.locator('#update-go').click();
  await until(b.page, async () => (await state(b.page)).v === next.version, 15000);
  await b.page.waitForTimeout(3000); // 앱이 새 판으로 스스로 다시 여는 것이 끝날 때까지
  await enter(b.page, '#/map');
  const b4 = await mapOpen(b.page);
  check(b4.map && !b4.fail && b4.v === next.version && b4.held.length === 1 && b4.mixed === 0, `쓰던 폰: "다시 열기"를 누르면 새 판으로 올라가고 지도가 열린다. 옛 담음은 지워진다 — ${says(b4)}`);
  await b.context.setOffline(true);
  await enter(b.page, '#/map');
  const b5 = await mapOpen(b.page);
  check(b5.map && !b5.fail, `쓰던 폰: 새 판으로 올라간 뒤 인터넷을 끊고 열어도 지도가 열린다 — ${says(b5)}`);
  await b.context.setOffline(false);
  t.info(`② 쓰던 폰: 섞인 채 받아 둔 것 ${b1.mixed}개 · 섞인 동안 ${says(b2)} → 자리 잡은 뒤 ${says(b4)}`);
  await b.context.close();
});
