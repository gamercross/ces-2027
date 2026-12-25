// 브라우저 시험: 옛 판에서 새 판으로 넘어가기 (11/22 폰 확인 2차 A번: "다시 열기"를 누르면 "화면을 불러오지 못했어요").
// 고장의 까닭: WebKit은 화면을 다시 열 때 미리 받는 조각(app.js · store.js …)을 서비스 워커에 묻지 않고 메모리의 옛 것으로 쓴다.
//   새로 부르는 화면 조각(새 판)이 옛 조각을 만나 이름을 못 찾는다. 그래서 다시 열기 전에 새 파일을 한 번씩 받아 둔다(web/offline.js · index.html).
// 11/24부터 새 판은 받아만 두고 "다시 열기"를 누를 때만 쓴다(web/sw.js의 "쓰는 판"). 누르기 전에는 옛 화면에 옛 조각만 가서 섞이지 않는다.
// 세 길을 본다: ① 띠의 "다시 열기"(새 판으로) ② 누르지 않고 브라우저의 새로 고침(쓰던 판 그대로, 그 뒤에 누르면 새 판) ③ 누르지 않고 다른 탭(쓰던 판 그대로).
// 쓰는 법: node scripts/browser-update.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<폴더>]  (틀: scripts/lib-browser.mjs)

import { run } from './lib-browser.mjs';
import { fakeNext } from './fake-next.mjs';

await run({ title: 'update' }, async (t) => {
  const { page } = await t.phone();
  const URL = t.url;
  const check = t.check;
  // 옛 판 → 새 판 흉내(scripts/fake-next.mjs): /__switch를 부르면 store.js에 새 이름(export)이 생기고 화면 조각(views/*.js)이 그 이름을 가져다 쓰며 sw.js · version.json의 판 이름과 지문이 바뀐다.
  //   옛 store.js와 새 화면 조각이 섞이면 "이름을 못 찾는다"로 화면이 안 열린다. 실제 배포에서 생기는 일과 같다. /__reset은 다시 옛 판.
  let turn = 0;
  const nexts = new Map();
  const nextOf = async (n) => { if (!nexts.has(n)) nexts.set(n, await fakeNext(t.dist, n)); return nexts.get(n); };
  t.net.cache = 'max-age=600'; // GitHub Pages와 같은 머리글
  t.net.swap = async (path, body) => {
    if (path === '/__switch') { turn += 1; return `새 판 ${turn}`; }
    if (path === '/__reset') { turn = 0; return '옛 판'; }
    if (!turn || body == null) return body;
    return (await nextOf(turn)).body(path, body);
  };
  const state = () => page.evaluate(async () => ({
    // 보이는 알림만 센다: 저장하지 못했을 때를 위해 숨겨 둔 빈 알림 칸은 고장이 아니다.
    fail: [...document.querySelectorAll('#view [role="alert"]')].some((n) => n.checkVisibility()),
    text: (document.querySelector('#view')?.innerText || '').slice(0, 24).replace(/\n/g, ' / '),
    band: !document.getElementById('update').hidden,
    v: await fetch('version.json').then((r) => r.json()).then((j) => j.v).catch(() => ''),
    caches: (await caches.keys()).filter((k) => k.startsWith('ces2027-2')).join(','),
  })).catch(() => null);
  // 화면이 자리 잡을 때까지(저절로 다시 여는 것까지) 기다린 뒤의 모습
  const settled = async (ms = 6000) => { let last = null; const end = Date.now() + ms; while (Date.now() < end) { await page.waitForTimeout(500); const s = await state(); if (s) last = s; } return last || {}; };
  const tabs = async (tag) => {
    for (const [t, ko] of [['map', '지도'], ['card', '명함']]) {
      await page.locator(`.tabs a[data-tab="${t}"]`).click();
      await page.waitForTimeout(1200);
      const s = await state();
      check(s && !s.fail, `${tag}: ${ko} 탭이 열린다${s?.fail ? ` — ${s.text}` : ''}`);
    }
  };
  // 옛 판을 열고 서비스 워커가 맡게 한 뒤, 새 판을 올리고 브라우저의 새로 고침을 한 번 한다 → "새 판이 있다" 띠
  const untilBand = async (tag) => {
    await page.request.get(`${URL}__reset`);
    await page.goto(`${URL}#/card`);
    await page.evaluate(async () => {
      for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
      for (const k of await caches.keys()) await caches.delete(k);
      localStorage.clear(); sessionStorage.clear();
      localStorage.setItem('ces2027.profile.v1', JSON.stringify({ nick: '시험', tag: 'stu', line: '', github: '', discord: '' }));
    });
    await page.goto('about:blank');
    await page.goto(`${URL}#/card`);
    await page.locator('.nc-page').waitFor();
    let old = null;
    for (let i = 0; i < 40; i++) { old = await page.evaluate(async () => !!navigator.serviceWorker.controller && (await caches.keys()).some((k) => k.startsWith('ces2027-2'))); if (old) break; await page.waitForTimeout(500); }
    const before = await state();
    await page.request.get(`${URL}__switch`);
    await page.reload();
    await page.locator('#update:not([hidden])').waitFor({ timeout: 30000 });
    const s = await state();
    check(old && s.band && s.v === before.v && s.caches.includes('next'), `${tag}: 옛 판(${before.v})이 열려 있을 때 새 판을 받아 두고 "새 판이 있다" 띠가 뜬다. 쓰는 판은 그대로다(${s.v}) — 담음 ${s.caches}`);
  };

  await page.setViewportSize({ width: 390, height: 780 });

  // ① 띠의 "다시 열기"
  await untilBand('띠의 다시 열기');
  await page.locator('#update-go').click();
  let s = await settled();
  check(!s.fail && /명함/.test(s.text) && !s.band && s.v.includes('next'), `띠의 다시 열기: 누르면 새 판으로 명함 화면이 열린다("화면을 불러오지 못했어요"가 아니다) — ${s.text} · 판 ${s.v}`);
  await tabs('띠의 다시 열기 뒤');

  // ② 띠를 누르지 않고 브라우저의 새로 고침: 쓰던 판 그대로 열리고 띠가 다시 뜬다. 그 뒤에 누르면 새 판.
  await untilBand('브라우저의 새로 고침');
  await page.reload();
  s = await settled();
  check(!s.fail && /명함/.test(s.text) && !s.v.includes('next') && s.band, `브라우저의 새로 고침: 누르기 전에는 쓰던 판 그대로 명함 화면이 열리고 띠가 다시 뜬다 — ${s.text} · 판 ${s.v}`);
  await tabs('브라우저의 새로 고침 뒤(쓰던 판)');
  await page.locator('#update-go').click();
  s = await settled();
  check(!s.fail && !s.band && s.v.includes('next') && !s.caches.includes(','), `새로 고침 뒤에 "다시 열기"를 누르면 새 판으로 열리고 옛 담음은 지워진다 — ${s.text} · 판 ${s.v}`);
  await tabs('새로 고침 뒤 다시 열기 뒤');

  // ③ 누르지 않고 다른 탭을 누름: 쓰던 판의 화면 조각이 와서 그대로 열린다(저절로 다시 열리지 않는다).
  await untilBand('다시 열지 않고 탭');
  await page.locator('.tabs a[data-tab="map"]').click();
  s = await settled(3000);
  check(!s.fail && !s.v.includes('next') && s.band && (await page.evaluate(() => location.hash)) === '#/find', `다시 열지 않고 탭: 지도 탭이 쓰던 판 그대로 열리고 띠는 남아 있다 — ${s.text}`);
  await tabs('다시 열지 않고 탭 뒤');

  // ④ 앱을 켜 둔 채(화면을 떠나지도 다시 열지도 않는다) 새 판이 올라왔다: 10분에 한 번 물어 띠가 뜬다. 쓰는 판은 그대로다.
  {
    await page.request.get(`${URL}__reset`);
    const p = await t.phone();
    await p.page.clock.install();
    await p.page.goto(`${URL}#/card`);
    await p.page.waitForFunction(async () => !!navigator.serviceWorker.controller && (await caches.keys()).some((k) => k.startsWith('ces2027-2')), null, { timeout: 30000 });
    await p.page.waitForTimeout(1500);
    const asked = () => t.net.served.filter((x) => x === '/sw.js').length;
    const start = asked();
    await p.page.request.get(`${URL}__switch`);
    await p.page.clock.fastForward('05:00');
    await p.page.waitForTimeout(800);
    const early = asked() - start;
    await p.page.clock.fastForward('06:00');
    const band = await p.page.locator('#update:not([hidden])').waitFor({ timeout: 15000 }).then(() => true, () => false);
    const v = await p.page.evaluate(() => fetch('version.json').then((r) => r.json()).then((j) => j.v));
    check(early === 0 && band && !v.includes('next'), `켜 둔 채: 10분이 지나면 새 판을 알아보고 띠가 뜬다. 그 전에는 묻지 않고, 쓰는 판은 그대로다 (5분까지 물은 수 ${early} · 판 ${v})`);
    await p.context.close();
  }

  // ⑤ 폰이 바빠, 새 판이 켜지는 순간에 물은 것의 답을 놓쳤다(새 판의 첫 답 하나를 버린다): 다시 물어 띠가 뜬다.
  {
    await page.request.get(`${URL}__reset`);
    const p = await t.phone();
    await p.page.clock.install();
    await p.page.goto(`${URL}#/card`);
    await p.page.waitForFunction(async () => !!navigator.serviceWorker.controller && (await caches.keys()).some((k) => k.startsWith('ces2027-2')), null, { timeout: 30000 });
    await p.page.waitForTimeout(1500);
    const swap = t.net.swap;
    const gate = 'if (!what || !port) return;';
    let cut = false;
    t.net.swap = async (path, body) => {
      const out = await swap(path, body);
      if (path !== '/sw.js' || !turn) return out;
      cut = String(out).includes(gate);
      return String(out).replace(gate, `${gate} if (!self.lost) { self.lost = true; return; }`);
    };
    await p.page.request.get(`${URL}__switch`);
    await p.page.evaluate(() => { window.__turned = false; navigator.serviceWorker.addEventListener('controllerchange', () => { window.__turned = true; }); });
    await p.page.clock.fastForward('11:00');
    await p.page.waitForFunction(() => window.__turned, null, { timeout: 15000 });
    await p.page.waitForTimeout(700);
    const at = await p.page.locator('#update').isVisible();
    for (let i = 0; i < 3; i++) { await p.page.clock.fastForward('00:05'); await p.page.waitForTimeout(400); }
    const band = await p.page.locator('#update').isVisible();
    t.net.swap = swap;
    check(cut && !at && band, `답을 놓친 폰: 다시 물어 띠가 뜬다 (놓친 직후 ${at ? '뜸' : '없음'} · 15초 뒤 ${band ? '뜸' : '없음'})`);
    await p.context.close();
  }

  // 뒷정리: 시험용 서비스 워커와 담아 둔 것을 지운다
  await page.request.get(`${URL}__reset`);
  await page.evaluate(async () => { for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister(); for (const k of await caches.keys()) await caches.delete(k); localStorage.clear(); sessionStorage.clear(); });
});
