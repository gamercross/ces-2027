// 브라우저 시험: 가까운 부스 번호로 맞춘 자리는 그곳을 떠나면 「지금 자리」가 아니다.
//   1. 「다음」을 누르면 번호를 안 넣었을 때와 똑같이 앞 곳에서 재고, 번호 칸이 다시 열린다. 다시 맞추면 그 자리에서 잰다.   2. 맞춘 지 오래됐으면(다음 날) 모르는 자리로 본다: 띠 · 카드 · 지도의 점이 같다.
//   3. 적어 둔 자리는 지우지 않는다.   4. 방금 맞춘 자리는 다른 탭에 갔다 와도 그대로 쓴다.   5. 명함 이벤트 부스 「가까이에 있다」 알림도 같은 가름을 쓴다.
// 위치를 거절한 폰(실내에서 GPS가 안 잡히는 폰)으로 본다. 차례는 앱에 든 것이다.
// 쓰는 법: node scripts/browser-fitted.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<폴더>]  (틀: scripts/lib-browser.mjs)

import { run } from './lib-browser.mjs';
import { OUR_ROUTE } from '../web/ourroute.js';

await run({ title: 'fitted', timeout: 15000 }, async (t) => {
  const { check, url } = t;
  const ex = await t.json('data/exhibitors.json');
  const venice = ex.ex.find((r) => (r[7] || []).some((b) => /^\d+@VEN_G$/.test(b)));
  const list = OUR_ROUTE.find((d) => d.줄.some((s) => /@LVCC_N$/.test(s.부스)));
  const at = list.줄.findIndex((s) => /@LVCC_N$/.test(s.부스)), first = list.줄[at], third = list.줄[at + 2];
  const near = first.부스.split('@')[0];
  const { page, context } = await t.phone({ timezoneId: 'America/Los_Angeles' });
  await page.goto(`${url}#/map`);
  const day = await page.evaluate(async (d) => { const [{ dayKeyOf }, info] = await Promise.all([import('./days.js'), fetch('data/info.json').then((r) => r.json())]); return dayKeyOf(info, d); }, list.날);
  const ready = () => page.waitForFunction(() => document.querySelector('#view > .page')?.mapApi?.rows.size > 1000 && document.querySelector('.mapx')?.dataset.waynet);
  const open = async (hash) => { await page.goto('about:blank'); await page.goto(`${url}${hash}`); await ready(); await page.waitForTimeout(300); };
  const forget = (...keys) => page.evaluate((l) => l.forEach((k) => localStorage.removeItem(`ces2027.${k}`)), keys);
  const where = () => page.evaluate(() => JSON.parse(localStorage.getItem('ces2027.where.v1')));
  const look = async () => { await page.waitForTimeout(400); return page.evaluate(() => {
    const n = document.querySelector('.navbar'), f = n.querySelector('.nav-form');
    return { bar: n.querySelector('.nav-head').innerText.replace(/\n+/g, ' · '), form: !!f && f.getBoundingClientRect().height > 0, me: document.querySelectorAll('#me-layer [data-me="dot"]').length, text: document.querySelector('#map-where-note').parentElement.textContent };
  }); };
  const start = async () => { await open(`#/map/day/${day}/${first.id}`); await page.locator('.stop-card button', { hasText: '길 안내 시작' }).click(); await page.waitForFunction(() => /^→/.test(document.querySelector('.navbar .nav-head b')?.textContent || '')); };
  const fit = async (code) => { await page.locator('.navbar input').fill(code); await page.locator('.navbar input').press('Enter'); await page.waitForFunction(() => /걸어서 \d+분|도착했어요/.test(document.querySelector('.navbar .nav-sub')?.textContent || '')); await page.waitForFunction(() => document.querySelector('.navbar .nav-form').hidden); await page.waitForTimeout(2800); };
  const next = async (name) => { await page.locator('.navbar button', { hasText: /^다음$/ }).click(); await page.waitForFunction((x) => document.querySelector('.navbar .nav-head b')?.textContent === `→ ${x}`, name); };
  const second = list.줄[at + 1];

  // ---- 견줄 것: 번호를 한 번도 안 넣은 폰
  await start();
  await next(second.글);
  await next(third.글);
  const plain = await look();
  check(/앞 곳에서 약 \d/.test(plain.bar) && plain.form && plain.me === 0, `번호를 안 넣은 폰: 「다음」 뒤에 앞 곳에서 재고 번호 칸이 있다 ("${plain.bar}")`);

  // ---- 1. 번호로 맞춘 뒤 「다음」
  await forget('nav.v1', 'where.v1');
  await start();
  await fit(near);
  const here = await look(), was = await where();
  check(!here.form && here.me === 1, `번호로 맞추면 그 자리에서 재고 점이 선다 ("${here.bar}")`);
  await next(second.글);
  const one = await look();
  check(/앞 곳에서 약 \d/.test(one.bar) && one.form && one.me === 0, `「다음」을 누르면 맞춘 자리가 아니라 앞 곳에서 재고 번호 칸이 열린다 ("${one.bar}")`);
  await next(third.글);
  const two = await look(), kept = await where();
  check(two.bar === plain.bar && two.form && two.me === 0, `「다음」을 두 번 눌러도 번호를 안 넣은 폰과 글자까지 같다 ("${two.bar}")`);
  check(kept && ['by', 'campus', 'place', 'code', 'x', 'z', 'at'].every((k) => kept[k] === was[k]), `적어 둔 자리는 지우지 않는다 (${kept?.place} ${kept?.code})`);
  check(/지금 자리를 몰라요. 앞에 맞춘 곳은 .*부스 /.test(two.text.replace(/\u00a0|\u2060/g, ' ')) && two.text.includes(was.code), '「내 위치」 칸은 지금 자리를 모른다고 하고, 앞에 맞춘 곳이 어디였는지 말한다');
  await t.shot(page, 'fitted-next');
  const again = third.부스.split('@')[0];
  await fit(second.부스.split('@')[0]);
  const back = await look();
  check(!back.form && back.me === 1 && !(await where()).passed && !/앞 곳에서/.test(back.bar), `다시 맞추면 그 자리에서 잰다 ("${back.bar}" · 가는 곳 ${again})`);

  // ---- 4. 다른 탭에 갔다 온다
  await page.locator('.tabs a[data-tab="record"]').click();
  await page.locator('.record-page').waitFor();
  await page.locator('.tabs a[data-tab="map"]').click();
  await ready();
  await page.waitForFunction(() => /^→/.test(document.querySelector('.navbar .nav-head b')?.textContent || ''));
  const tab = await look();
  check(!tab.form && tab.me === 1, `방금 맞춘 자리는 다른 탭에 갔다 와도 그대로 쓴다 ("${tab.bar}")`);

  // ---- 2. 다음 날: 다른 건물로 「길 안내 시작」
  const old = async (ms) => { await page.evaluate(([w, d]) => localStorage.setItem('ces2027.where.v1', JSON.stringify({ ...w, at: d == null ? 0 : Date.now() - d })), [was, ms]); await forget('nav.v1'); await open(`#/map/at/${encodeURIComponent(venice[0])}`); const card = (await page.locator('.card-way').innerText()).replace(/\n+/g, ' · '), dot = await page.locator('#me-layer [data-me="dot"]').count(); await page.goto('about:blank'); await page.goto(`${url}#/map/go/${encodeURIComponent(venice[0])}`); await page.waitForFunction(() => /^→/.test(document.querySelector('.navbar .nav-head b')?.textContent || '')); await page.waitForFunction(() => !/받는 중/.test(document.querySelector('.navbar .nav-sub')?.textContent || '')); return { card, dot, ...await look() }; };
  // 맞춘 자리에서 잰 거리 · 분 · 「도착했다」가 띠에 있나. 자리를 모를 때 홀 입구에서 잰 「입구에서 약 150m · 걸어서 2분」은 맞는 말이라 빼고 본다.
  const mine = (bar) => /\d(m|km)|걸어서 (약 )?\d+분|도착했어요/.test(bar.replace(/\u00a0/g, ' ').replace(/\u2060/g, '').replace(/입구에서 약 [\d.,]+(m|km) · (루프를 타요\. 걸으면|걸어서) \d+분/, ''));
  await forget('where.v1');
  const none = await old(14 * 3600e3);
  check(!mine(none.bar) && none.form && none.me === 0 && none.dot === 0 && /내 자리 넣기/.test(none.card), `어제 맞춘 자리로는 재지 않는다: 띠에 거리가 없고 번호 칸이 있고, 카드는 자리를 넣으라고 하고, 점도 없다 ("${none.bar}" · "${none.card}")`);
  await t.shot(page, 'fitted-nextday');
  const soon = await old(50 * 60e3);
  check(mine(soon.bar) && !soon.form && soon.dot === 1, `맞춘 지 50분이면 아직 그 자리다 ("${soon.bar}")`);
  const undated = await old(null);
  check(!undated.form && undated.dot === 1, '맞춘 때가 안 적힌 옛 기록은 전처럼 쓴다');
  // 지도를 켜 둔 채 주머니에 넣어 두었다가 꺼냈다
  await old(10 * 60e3);
  await page.evaluate(() => { const w = JSON.parse(localStorage.getItem('ces2027.where.v1')); localStorage.setItem('ces2027.where.v1', JSON.stringify({ ...w, at: Date.now() - 2 * 3600e3 })); document.dispatchEvent(new Event('visibilitychange')); });
  const pocket = await look();
  check(pocket.form && pocket.me === 0, `지도를 켜 둔 채 두 시간 뒤에 돌아와도 옛 자리로 재지 않는다 ("${pocket.bar}")`);

  // ---- 5. 명함 이벤트 부스 「가까이에 있다」 알림도 지난 자리로 울리지 않는다. 폰의 알림 자리에 받아 적는 것을 끼운다.
  const ring = (w) => page.evaluate(async ([spot, key]) => {
    const put = (k, v) => localStorage.setItem(`ces2027.${k}`, JSON.stringify(v));
    const said = [], had = Object.getOwnPropertyDescriptor(window, 'Notification');
    const { alerts, checkAlerts } = await import('./notify.js');
    await checkAlerts(); // 앱이 하던 확인이 있으면 먼저 끝낸다
    put('where.v1', spot);
    put('eventBooths.v1', { [key]: { by: 'me' } });
    localStorage.removeItem('ces2027.alerts.v1');
    Object.defineProperty(window, 'Notification', { configurable: true, value: { permission: 'granted' } });
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { ready: Promise.resolve({ showNotification: async (title, o) => { said.push(o.tag); } }) } });
    try { await checkAlerts(); return { near: alerts.near.join(), said: said.filter((x) => x.startsWith('ces-near-')).join(), wrong: alerts.error }; } finally {
      delete navigator.serviceWorker;
      if (had) Object.defineProperty(window, 'Notification', had); else delete window.Notification;
      for (const k of ['eventBooths.v1', 'alerts.v1']) localStorage.removeItem(`ces2027.${k}`);
    }
  }, [w, `${was.place}|${was.code}`]);
  const key = `${was.place}|${was.code}`, now = Date.now();
  const fitted = await ring({ ...was, at: now }), left = await ring({ ...was, at: now, passed: true }), stale = await ring({ ...was, at: now - 14 * 3600e3 });
  const gps = await ring({ by: 'gps', campus: was.campus, area: { places: [was.place] }, at: now });
  check(fitted.near === key && fitted.said === `ces-near-${key}` && gps.said === fitted.said, `방금 맞춘 자리와 GPS 자리에서는 가까운 명함 이벤트 부스를 알린다 ("${fitted.said}" · "${gps.said}")`);
  check(!left.near && !left.said && !left.wrong, `「다음」으로 떠난 자리로는 「가까이에 있다」고 알리지 않는다 ("${left.said}")`);
  check(!stale.near && !stale.said && !stale.wrong, `어제 맞춘 자리로도 알리지 않는다 ("${stale.said}")`);
  await context.close();
});
