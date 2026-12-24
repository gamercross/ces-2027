// 브라우저 시험: 일정과 챙길 것을 한 쪽에서(R87, #/trip). 크롬 · WebKit 둘 다.
//   1. 첫 화면에서 아래 줄을 한 번 누르면 일정, 두 번째에 챙길 것까지. 지도를 거치지 않는다. 375 · 430px.
//   2. 일정: 동선의 줄이 때 차례로 선다. 공식 일정은 꼬리표로 갈린다. 줄을 누르면 지도의 그 자리와 카드. 줄이 없는 날은 비었다고만.
//   3. 전시 날이면 지금 · 다음이 맞는 줄에 붙고, 켜 둔 채 때가 되면 넘어간다. 자정을 넘기면 새 오늘로.
//   4. 챙길 것: 「가기 전 준비」와 체크가 서로 같다. 남은 것이 위, 챙긴 것은 접힌다. 있던 것(목록 · 체크 · 내 줄)이 사라지지 않는다.
//   5. 아무것도 안 넣은 폰의 빈 화면.  6. 인터넷 없이 같다.  7. 전에 폰에 넣어 둔 내 일정(events.v1)도 보인다.
// 일정 · 챙길 것은 모두 지어낸 것이다(이 저장소는 공개다).
// 쓰는 법: node scripts/browser-trip.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<폴더>]

import { run, SPLIT_WORDS } from './lib-browser.mjs';

// 폰의 날짜를 옮기는 장치(scripts/browser-night.mjs와 같다).
const SHIFT = () => {
  let off = 0;
  try { off = Number(localStorage.getItem('test.shift')) || 0; } catch { /* 빈 쪽에는 저장소가 없다 */ }
  window.__shift = off;
  const Real = Date;
  window.Date = class extends Real {
    constructor(...a) { if (a.length) super(...a); else super(Real.now() + window.__shift); }
    static now() { return Real.now() + window.__shift; }
  };
};
const TZ = 'America/Los_Angeles';

await run({ title: 'trip', timeout: 15000 }, async (t) => {
  const { check } = t;
  const rows = (await t.json('data/exhibitors.json')).ex;
  const boothAt = (k) => { const all = rows.flatMap((r) => (r[7] || []).filter((b) => b.endsWith(`@${k}`) && /^\d+@/.test(b))); return all[Math.floor(all.length / 3)]; };
  const DOC = {
    이름: '지어낸 챙길 것',
    묶음: [
      { id: 'ga', 제목: '연습 묶음 하나', 줄: [{ id: 'p1', 글: '연습 모자' }, { id: 'p2', 글: '연습 물병', 언제: '12/1' }, { id: 'p3', 글: '연습 우산', 더: '접는 것.' }] },
      { id: 'na', 제목: '연습 묶음 둘', 줄: [{ id: 'p4', 글: '연습 공책' }, { id: 'p5', 글: '연습 연필' }] },
    ],
    일정: [
      { id: 's8', 날: '2027-01-08', 제목: '연습하는 날', 한줄: '연습 한 줄', 줄: [{ 때: '08:00', 글: '연습 아침' }, { 글: '연습 적어 둔 말' }] },
      { id: 's11', 날: '2027-01-11', 제목: '연습 쉬는 날', 줄: [{ 때: '13:00', 글: '연습 산책' }, { 때: '10:00', 글: '연습 늦잠' }] },
      { id: 's12', 날: '2027-01-12', 제목: '연습 마감' },
    ],
    동선: [
      { 날: '2027-01-08', 줄: [
        { id: 'c3', 때: '15:20', 글: '연습 수박', 부스: boothAt('LVCC_C'), 탈것: '걸어서' },
        { id: 'c1', 때: '09:40', 글: '연습 참외', 부스: boothAt('LVCC_N') },
        { id: 'c2', 때: '12:00', 글: '연습 발표 듣기', 장소: 'LVCC_N', 공식: true },
      ] },
      { 날: '2027-01-09', 줄: [{ id: 'd1', 때: '11:00', 글: '연습 자두', 부스: boothAt('LVCC_W') }] },
    ],
  };
  const until = async (page, ok, ms = 8000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await ok()) return true; await page.waitForTimeout(80); } return false; };
  const first = async (page) => { await page.goto('about:blank'); await page.goto(t.url); await page.locator('.tabs a').first().waitFor(); await page.locator('#view h1').first().waitFor(); await page.waitForTimeout(400); };
  const put = async (page, doc) => {
    await page.goto(`${t.url}#/prep/list`);
    await page.locator('.prep-page .prep-item').first().waitFor();
    await page.locator('.prep-open-import').click();
    await page.locator('.prep-import input[type="file"]').setInputFiles({ name: '목록.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(doc)) });
    await until(page, () => page.evaluate(() => !!localStorage.getItem('ces2027.prepList.v1')), 4000);
  };
  const tab = (page) => page.locator('.tabs a[data-tab="trip"]');
  const openTrip = async (page) => { await page.goto('about:blank'); await page.goto(`${t.url}#/trip`); await page.locator('.trip-page').waitFor(); await page.waitForTimeout(250); };
  const look = (page) => page.evaluate(() => {
    const q = (s, n = document) => [...n.querySelectorAll(s)];
    const seen = (n) => n.getClientRects().length > 0;
    return {
      days: q('.trip-days .seg').map((b) => b.textContent), on: document.querySelector('.trip-days [aria-pressed="true"]')?.dataset.day,
      head: document.querySelector('.trip-head h3')?.textContent, official: document.querySelector('.trip-official')?.textContent || '',
      rows: q('.trip-day > .trip-rows > li').map((li) => ({ id: li.dataset.row, t: li.querySelector('.prep-ftime').textContent, w: li.querySelector('.prep-fmain').textContent, tags: q('.tag', li).map((x) => x.textContent).join(' '), href: li.querySelector('a')?.getAttribute('href') || '' })),
      now: q('.trip-now-line').map((p) => p.textContent), empty: document.querySelector('.trip-empty')?.textContent || '', notes: document.querySelector('.trip-day .trip-notes summary')?.textContent || '',
      left: document.querySelector('.trip-jump')?.textContent, count: document.querySelector('.trip-pack .prep-count')?.textContent,
      open: q('.trip-pack .prep-item:not(.done)').filter(seen).map((li) => li.querySelector('.prep-title').textContent), done: q('.trip-done .prep-item').map((li) => li.querySelector('.prep-title').textContent), foldOpen: document.querySelector('.trip-done')?.open ?? null, doneSum: document.querySelector('.trip-done summary')?.textContent || '',
    };
  });
  const order = (l) => l.rows.map((r) => `${r.t} ${r.w}`).join(' / ');
  const inView = (page, sel) => page.evaluate((s) => { const n = document.querySelector(s); if (!n) return false; const r = n.getBoundingClientRect(), b = document.querySelector('.tabs').getBoundingClientRect(); return r.top >= 0 && r.top < b.top - 40; }, sel);

  // ---- 1 · 2 · 4. 넣은 폰
  for (const [width, height] of [[375, 812], [430, 932]]) {
    const { page, context } = await t.phone({ width, height, timezoneId: TZ, hasTouch: true });
    await put(page, DOC);
    await first(page);
    if (!check(await tab(page).count() === 1, `${width}px: 아래 줄에 「일정·준비」가 있다`)) { await context.close(); continue; } // 앞 판
    await tab(page).click();
    await page.locator('.trip-page').waitFor();
    await page.waitForTimeout(300);
    const a = await look(page);
    const seenDay = await inView(page, '.trip-day .trip-row');
    check(seenDay && a.on === '2027-01-08' && order(a) === '09:40 연습 참외 / 12:00 연습 발표 듣기 / 15:20 연습 수박', `${width}px: 첫 화면에서 한 번 누르면 줄이 있는 첫 날의 일정이 때 차례로 보인다 (${order(a)})`);
    check(a.rows[1].tags === '공식 일정' && a.rows[0].tags === '' && /공식.*CES 전시/.test(a.official) && /적어 둔 일정 2줄/.test(a.notes) && /연습하는 날/.test(a.head), `${width}px: 공식 일정은 꼬리표로 갈리고, 전시 시간은 머리에, 적어 둔 일정은 따로 접힌다 (${a.head} · ${a.official} · ${a.notes})`);
    check(a.days.join(' ') === '1/5 1/6 1/7 1/8 1/9 1/11 1/12', `${width}px: 날 칩은 공식 날짜와 넣은 날을 합친 것이다 (${a.days.join(' ')})`);
    await t.shot(page, `${width}-일정`);
    const wide = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    const split = await page.evaluate(SPLIT_WORDS, '.trip-page, .tabs');
    const splitBad = Array.isArray(split) ? split : split?.bad || [];
    const taps = await page.evaluate(() => [...document.querySelectorAll('.trip-page a, .trip-page button, .trip-page summary, .tabs a')].filter((n) => n.getClientRects().length).map((n) => n.getBoundingClientRect()).filter((r) => r.height < 44 || r.width < 44).length);
    check(wide[0] <= wide[1] && !splitBad.length && taps === 0, `${width}px: 가로로 넘치지 않고 낱말 가운데서 끊기지 않으며 누르는 곳은 모두 44px 이상이다 (${wide.join('/')} · ${splitBad.join(', ') || '없음'} · 작은 것 ${taps})`);
    await page.locator('.trip-jump').click();
    await page.waitForTimeout(400);
    check(/챙길 것 5개 남음/.test(a.left) && await inView(page, '.trip-pack h2'), `${width}px: 두 번째 누름에 챙길 것이 보인다 ("${a.left}")`);
    await t.shot(page, `${width}-챙길것`);
    // 체크 둘 → 챙긴 것으로 내려가 접힌다
    await page.locator('.trip-pack .prep-item', { hasText: '연습 물병' }).locator('.prep-cb').click();
    await page.locator('.trip-pack .prep-item', { hasText: '연습 연필' }).locator('.prep-cb').click();
    const b = await look(page);
    check(b.open.join() === '연습 모자,연습 우산,연습 공책' && b.done.join() === '연습 물병,연습 연필' && b.foldOpen === false && /3개 남음/.test(b.count) && /3개 남음/.test(b.left) && /챙긴 것 2개/.test(b.doneSum), `${width}px: 체크하면 남은 것은 위, 챙긴 것은 아래에 접힌다 (남은 ${b.open.join(' · ')} / ${b.doneSum} · "${b.count}")`);
    // 가기 전 준비에서도 같은 값
    await page.goto(`${t.url}#/prep/list`);
    await page.locator('.prep-list-head').waitFor();
    const p1 = await page.evaluate(() => [...document.querySelectorAll('.prep-item.done .prep-title')].map((n) => n.textContent).join());
    await page.locator('.prep-item', { hasText: '연습 물병' }).locator('.prep-cb').click();
    await page.locator('.prep-item', { hasText: '연습 모자' }).locator('.prep-cb').click();
    await page.locator('.prep-add-input').fill('연습 더한 줄');
    await page.locator('.prep-add button[type="submit"]').click();
    await tab(page).click();
    await page.locator('.trip-page').waitFor();
    const c = await look(page);
    check(p1 === '연습 물병,연습 연필' && c.open.join() === '연습 물병,연습 우산,연습 공책,연습 더한 줄' && c.done.join() === '연습 모자,연습 연필', `${width}px: 「가기 전 준비」와 체크가 서로 같다. 거기서 더한 줄도 여기 선다 (준비 쪽 ${p1} → 여기 남은 ${c.open.join(' · ')})`);
    // 줄을 누르면 지도의 그 자리
    await page.locator('.trip-row[data-row="c3"] a').click();
    await page.locator('.stop-card h2').waitFor();
    await page.waitForTimeout(700);
    const m = await page.evaluate(() => { const pin = document.querySelector('[data-pin="stop:c3"]')?.getBoundingClientRect(), f = document.querySelector('.map-frame').getBoundingClientRect(), s = document.querySelector('.mapx .sheet').getBoundingClientRect(); return { h: document.querySelector('.stop-card h2').textContent, hash: location.hash, inMap: !!pin && pin.x > f.x && pin.right < f.right && pin.y > f.y && pin.bottom < s.top, back: !document.getElementById('back').hidden }; });
    check(/연습 수박/.test(m.h) && m.inMap && m.back, `${width}px: 줄을 누르면 지도가 그 정류장 자리에서 열리고 카드가 선다 ("${m.h}" · ${m.hash})`);
    await page.locator('#back').click();
    await page.locator('.trip-page').waitFor();
    // 다른 날: 묶음만 있는 날 · 빈 날
    await page.locator('.trip-days [data-day="2027-01-11"]').click();
    const e = await look(page);
    await page.locator('.trip-days [data-day="2027-01-06"]').click();
    const g = await look(page);
    await page.locator('.trip-days [data-day="2027-01-12"]').click();
    const only = await look(page);
    check(/연습 마감/.test(only.head) && only.rows.length === 0 && only.empty === '', `${width}px: 제목만 적어 둔 날은 제목이 보이고 비었다고 하지 않는다 ("${only.head}")`);
    check(order(e) === '10:00 연습 늦잠 / 13:00 연습 산책' && !e.notes && g.rows.length === 0 && g.empty === '이 날은 넣은 일정이 없다.' && /CES 전시/.test(g.official), `${width}px: 동선이 없는 날은 적어 둔 일정이 때 차례로, 아무것도 없는 날은 비었다고만 (${order(e)} / "${g.empty}")`);
    const kept = await page.evaluate(() => ({ list: JSON.parse(localStorage.getItem('ces2027.prepList.v1')).묶음.flatMap((x) => x.줄).length, extra: JSON.parse(localStorage.getItem('ces2027.prepExtra.v1')).length, days: JSON.parse(localStorage.getItem('ces2027.stops.v1')).length, done: Object.keys(JSON.parse(localStorage.getItem('ces2027.prepDone.v1'))).sort().join() }));
    check(kept.list === 5 && kept.extra === 1 && kept.days === 2 && kept.done === 'p1,p5', `${width}px: 넣은 목록 · 체크 · 내 줄 · 동선이 그대로다 (${JSON.stringify(kept)})`);
    await context.close();
  }

  // ---- 3. 전시 날: 지금 · 다음
  {
    const at = new Date('2027-01-08T12:30:00-08:00').getTime();
    const { page, context } = await t.phone({ width: 390, height: 844, timezoneId: TZ, hasTouch: true, init: SHIFT });
    await put(page, DOC);
    await page.evaluate((to) => { localStorage.setItem('test.shift', String(to - (Date.now() - window.__shift))); }, at);
    await openTrip(page);
    if (await tab(page).count()) {
      const a = await look(page);
      const mark = (l) => l.rows.filter((r) => /지금|다음/.test(r.tags)).map((r) => `${r.tags.split(' ')[0]} ${r.w}`).join(' / ');
      check(a.on === '2027-01-08' && a.days.includes('오늘') && mark(a) === '지금 연습 발표 듣기 / 다음 연습 수박' && a.now.length === 2 && /지금12:00/.test(a.now[0]) && await inView(page, '.trip-now'), `전시 날 12:30: 오늘이 펴지고 지금 · 다음이 맨 위와 줄에 붙는다 (${mark(a)})`);
      await t.shot(page, '390-지금다음');
      // 켜 둔 채 15:21이 된다
      const wake = async (ms) => { await page.evaluate((v) => { window.__shift += v; Object.defineProperty(document, 'hidden', { configurable: true, value: false }); document.dispatchEvent(new Event('visibilitychange')); }, ms); await page.waitForTimeout(300); };
      await page.evaluate(() => window.scrollTo(0, 260));
      await wake(171 * 60000);
      const b = await look(page), y = await page.evaluate(() => Math.round(scrollY));
      check(mark(b) === '지금 연습 수박' && b.now.length === 1 && y === 260, `켜 둔 채 15:21이 되면 지금이 넘어가고 쪽 자리는 그대로다 (${mark(b)} · ${y}px)`);
      await wake(10 * 3600000);
      const c = await look(page);
      check(c.on === '2027-01-09' && order(c) === '11:00 연습 자두' && mark(c) === '다음 연습 자두', `자정을 넘기면 새 오늘의 일정이 선다 (${c.head} · ${mark(c)})`);
    } else check(false, '전시 날의 지금 · 다음: 화면이 없다');
    await context.close();
  }

  // ---- 5 · 7. 안 넣은 폰 · 전에 넣어 둔 내 일정
  for (const [width, height] of [[375, 812], [430, 932]]) {
    const { page, context } = await t.phone({ width, height, timezoneId: TZ, hasTouch: true, route: false }); // 앱에 든 차례(R93)까지 비운 폰: 빈 화면의 말을 본다;
    await first(page);
    if (!check(await tab(page).count() === 1, `${width}px 빈 폰: 아래 줄에 「일정·준비」가 있다`)) { await context.close(); continue; }
    await tab(page).click();
    await page.locator('.trip-page').waitFor();
    await page.waitForTimeout(300);
    const a = await look(page);
    const hint = await page.locator('.trip-page .prep-hint a').getAttribute('href');
    check(a.days.length === 5 && a.rows.length === 0 && a.empty && hint === '#/prep/list' && /24개 남음/.test(a.left) && a.open.length === 24 && a.foldOpen === null, `${width}px 빈 폰: 공식 날짜만 있고 비었다고 적힌다. 넣는 곳이 있고, 챙길 것은 기본 목록 ${a.open.length}줄이다 ("${a.empty}")`);
    check(await page.locator('.trip-pack .prep-more').count() === 0 && (await page.locator('.trip-edit').textContent()).startsWith('설명 보기'), `${width}px 챙길 것은 제목만 서고, 설명은 「가기 전 준비」로 간다`);
    await t.shot(page, `${width}-빈폰`);
    if (width === 375) {
      await page.evaluate(() => localStorage.setItem('ces2027.events.v1', JSON.stringify([{ id: 'e1', date: '2027-01-07', from: '18:30', to: '19:30', name: '연습 옛 일정', place: '연습 자리' }])));
      await openTrip(page);
      const b = await look(page);
      check(b.on === '2027-01-07' && order(b) === '18:30 연습 옛 일정' && b.rows[0].tags === '내 일정', `전에 폰에 넣어 둔 내 일정도 여기서 다시 보인다 (${order(b)} · ${b.rows[0]?.tags})`);
    }
    await context.close();
  }

  // ---- 6. 인터넷 없이
  {
    const { page, context } = await t.phone({ width: 390, height: 844, timezoneId: TZ });
    await put(page, DOC);
    await first(page);
    if (await tab(page).count()) {
      const held = await until(page, () => page.evaluate(async () => !!navigator.serviceWorker?.controller && (await caches.keys()).length > 0), 12000);
      await page.waitForTimeout(2500); // 담아 두기가 끝나기를
      await openTrip(page);
      const on = await look(page);
      t.net.up = false;
      if (t.engine === 'chromium') await context.setOffline(true);
      let off = null;
      try { await openTrip(page); off = await look(page); } catch (e) { off = String(e.message).slice(0, 80); }
      t.net.up = true;
      if (t.engine === 'chromium') await context.setOffline(false);
      check(held && JSON.stringify(on) === JSON.stringify(off) && on.rows.length === 3, `인터넷을 끊고 다시 열어도 일정과 챙길 것이 같다 (${off?.rows ? order(off) : off})`);
    } else check(false, '인터넷 없이: 화면이 없다');
    await context.close();
  }

  check(t.outside.length === 0, `밖으로 나가는 요청이 없다 (${t.outside.slice(0, 2).join(' · ') || '0'})`);
});
