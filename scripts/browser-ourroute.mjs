// 브라우저 시험: 앱에 든 차례(R93)와 한 줄 소개 — 파일을 넣지 않은 폰에서도 날을 고르면 그 날 볼 회사가 차례로 서는지 본다. 크롬 · WebKit 둘 다.
//   1. 빈 폰: 날마다 차례가 web/ourroute.js와 같다. 때는 없다. 폰에 아무것도 적지 않는다. 다음 한 곳이 가장 크다.
//   2. 다녀왔다 → 다음 곳으로 넘어가고 다녀온 곳은 접힌다. 일정·준비에도 같은 차례가 선다.
//   3. 파일을 넣은 폰: 파일이 이긴다. 넣기 · 빼기 · 비우기에도 체크 · 기록 · 관심 · 다녀온 표시가 그대로다. 앞 판이 남긴 빈 배열이면 앱에 든 차례가 나온다.
//   4. 회사 카드: 소개가 있으면 소개, 없으면 분야가 이름 바로 아래. 목록과 지도에서 빠진 회사가 없다.
//   5. 인터넷을 끊고 새로 열어도 차례와 소개가 같다.  6. 밖으로 나가는 요청이 없다.
// 넣는 파일은 지어낸 것이다(이 저장소는 공개다).
// 쓰는 법: node scripts/browser-ourroute.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<폴더>]

import { run, SPLIT_WORDS } from './lib-browser.mjs';
import { OUR_ROUTE } from '../web/ourroute.js';
import { introIds, introOf } from '../web/intros.js';

const TZ = 'America/Los_Angeles';
const FILE = { 이름: '지어낸 동선', 동선: [{ 날: '2027-01-06', 줄: [{ id: 'z1', 때: '09:40', 글: '연습 모임', 장소: 'LVCC_N' }, { id: 'd7-nvidia', 때: '10:50', 글: '연습 회사', 부스: 'FT-02@FONT', 탈것: '걸어서' }, { id: 'z2', 때: '12:20', 글: '연습 도시락' }] }] };

await run({ title: 'ourroute', timeout: 15000 }, async (t) => {
  const { check } = t;
  const ex = (await t.json('data/exhibitors.json')).ex;
  const until = async (page, ok, ms = 9000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await ok()) return true; await page.waitForTimeout(80); } return false; };
  const cold = async (page, hash) => { await page.goto('about:blank'); await page.goto(`${t.url}${hash}`); };
  const phone = (o = {}) => t.phone({ width: 390, height: 844, timezoneId: TZ, hasTouch: true, ...o });
  const rows = (page) => page.evaluate(() => { const b = document.querySelector('.stops-part'); return !b || b.hidden ? [] : [...b.querySelectorAll('.stop-row')].map((r) => ({ id: r.dataset.stop, text: r.querySelector('b').textContent, size: parseFloat(getComputedStyle(r.querySelector('b')).fontSize), now: r.getAttribute('aria-current') === 'true', all: r.textContent })); });
  const openDay = async (page, n) => { await cold(page, `#/map/day/${n}`); await until(page, async () => (await rows(page)).length > 0); await page.waitForTimeout(500); };
  const mine = (page) => page.evaluate(() => Object.fromEntries(['interests.v1', 'diary.v1', 'talks.v1', 'prepDone.v1', 'prepExtra.v1', 'people.v1', 'stopsSeen.v1'].map((k) => [k, localStorage.getItem(`ces2027.${k}`)])));
  const put = async (page, doc) => {
    await cold(page, '#/prep/list');
    await page.locator('.prep-open-import').click();
    await page.locator('.prep-import input[type="file"]').setInputFiles({ name: '동선.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(doc)) });
    await until(page, async () => /동선/.test((await page.locator('.prep-page p.note[role="status"]').allTextContents()).join('')));
  };
  const same = (list, day) => list.map((r) => r.text).join('|') === day.줄.map((s, i) => `${i + 1} · ${s.글}`).join('|');

  // ---- 1. 빈 폰
  const empty = async () => {
    const { page, context } = await phone();
    for (const [i, day] of OUR_ROUTE.entries()) {
      if (i) { await page.locator(`.chip-go[data-day="${i + 1}"]`).click(); await until(page, async () => same(await rows(page), day), 4000); } else await openDay(page, 1);
      const list = await rows(page);
      check(same(list, day) && !list.some((r) => /\d{1,2}:\d\d/.test(r.all)), `빈 폰 ${day.날.slice(5)}: 파일 없이 ${day.줄.length}곳이 차례로 서고 때는 없다 (${list.length}곳 · 처음 "${list[0]?.text}" · 끝 "${list.at(-1)?.text}")`);
      const big = list.filter((r) => r.now);
      check(big.length === 1 && big[0].id === day.줄[0].id && /다음 갈 곳/.test(big[0].all) && list.every((r) => r.now || r.size < big[0].size), `빈 폰 ${day.날.slice(5)}: 다음 한 곳만 크다 (${big[0]?.size}px, 나머지 ${list[1]?.size}px)`);
      await page.locator('.daybar').getByRole('button', { name: '차례 보기' }).click();
      await page.waitForTimeout(600);
      const seen = await page.evaluate(() => { const r = document.querySelector('.stop-row[aria-current="true"]').getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight; });
      const split = (await page.evaluate(SPLIT_WORDS, '.stops-part')).bad, wide = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
      check(seen && !split.length && wide, `빈 폰 ${day.날.slice(5)}: 「차례」를 누르면 다음 곳이 바로 보이고, 낱말이 잘리거나 옆으로 넘치지 않는다 (${split.join(', ') || '없음'})`);
      await t.shot(page, `1-차례-${day.날.slice(5)}`);
    }
    const stored = await page.evaluate(() => Object.keys(localStorage).filter((k) => /stops/.test(k)));
    check(stored.length === 0, `빈 폰: 앱에 든 차례를 폰에 적지 않는다 (${stored.join(', ') || '없음'})`);

    // ---- 2. 다녀왔다
    await openDay(page, 1);
    const [a, b] = OUR_ROUTE[0].줄;
    await page.locator('.daybar').getByRole('button', { name: '차례 보기' }).click();
    await page.locator(`.stop-row[data-stop="${a.id}"]`).click();
    await page.locator('.stop-card').getByRole('button', { name: '다녀왔다' }).click();
    await until(page, async () => (await rows(page)).find((r) => r.now)?.id === b.id, 4000);
    const after = await rows(page), fold = await page.locator('.stops-done > summary').textContent(), head = await page.locator('.nav-head b').textContent();
    check(after.find((r) => r.now)?.text === `2 · ${b.글}` && fold === '다녀온 곳 1곳' && head.includes(b.글) && after.length === OUR_ROUTE[0].줄.length, `다녀왔다: 다음 곳이 "${after.find((r) => r.now)?.text}"로 넘어가고 번호는 그대로, 다녀온 곳은 접힌다 ("${fold}" · 띠 "${head}")`);
    await cold(page, '#/trip');
    await page.locator('.trip-order .trip-row').first().waitFor();
    const trip = await page.evaluate(() => [...document.querySelectorAll('.trip-order .trip-row')].map((r) => ({ id: r.dataset.row, mark: r.dataset.mark, text: r.textContent })));
    check(trip.map((r) => r.id).join() === OUR_ROUTE[0].줄.map((s) => s.id).join() && trip.filter((r) => r.mark).map((r) => r.id).join() === b.id && /다녀옴/.test(trip[0].text), `일정·준비: 같은 차례가 서고 "다음 갈 곳"은 ${trip.find((r) => r.mark)?.id} 하나다 (${trip.length}줄)`);
    await t.shot(page, '2-일정');
    await context.close();
  };

  // ---- 3. 파일을 넣은 폰
  const filed = async () => {
    const { page, context } = await phone();
    await page.goto(`${t.url}#/prep/list`);
    await page.evaluate((id) => {
      const set = (k, v) => localStorage.setItem(`ces2027.${k}`, JSON.stringify(v));
      set('interests.v1', [{ id, day: 1, memo: '연습 메모' }]); set('prepDone.v1', { passport: true }); set('prepExtra.v1', [{ id: 'x1', 글: '연습 줄' }]);
      set('diary.v1', [{ id: 'd1', text: '연습 기록' }]); set('talks.v1', [{ id: 't1', company: '연습', pairs: [] }]); set('stopsSeen.v1', { 'd7-nvidia': true });
    }, ex.find((r) => /@LVCC_N$/.test(r[7][0] || ''))[0]);
    const k0 = JSON.stringify(await mine(page));
    await put(page, FILE);
    await openDay(page, 1);
    const f = await rows(page), chips = await page.locator('.chip-go[data-day]').count();
    check(f.map((r) => r.id).sort().join() === 'd7-nvidia,z1,z2' && f.some((r) => /09:40/.test(r.text)) && chips === 1 && !(await page.locator('.stops-from').count()), `파일을 넣은 폰: 파일이 이긴다. 앱에 든 차례는 섞이지 않는다 (${f.map((r) => r.text).join(' / ')})`);
    check(/다녀옴/.test(f.find((r) => r.id === 'd7-nvidia').all), '같은 id의 다녀온 표시가 파일을 넣어도 이어진다');
    await cold(page, '#/prep/list');
    await page.getByRole('button', { name: '기본 목록으로' }).click();
    await openDay(page, 1);
    const back = await rows(page);
    check(back.length === OUR_ROUTE[0].줄.length && /다녀옴/.test(back.find((r) => r.id === 'd7-nvidia').all), `파일을 빼면 앱에 든 차례로 돌아온다 (${back.length}곳, 다녀온 표시 그대로)`);
    await put(page, { 동선: [] });
    await cold(page, '#/map');
    await page.locator('.map-frame .map').first().waitFor();
    await page.waitForTimeout(800);
    check((await rows(page)).length === 0 && await page.locator('.chip-go[data-day]').count() === 0, '동선을 비운 폰(「"동선": []」)에는 앱에 든 차례도 없다');
    await page.evaluate(() => localStorage.setItem('ces2027.stops.v1', '[]'));
    await openDay(page, 1);
    check((await rows(page)).length === OUR_ROUTE[0].줄.length, '앞 판이 남긴 빈 배열이면 앱에 든 차례가 나온다');
    check(JSON.stringify(await mine(page)) === k0, '넣고 빼고 비워도 체크 · 기록 · 대화 · 관심 · 다녀온 표시가 그대로다');
    await context.close();
  };
  await Promise.all([empty(), filed()]); // 폰마다 저장소가 따로라 나란히 본다

  // ---- 4 · 5. 회사 카드와 인터넷 끊기
  {
    const { page, context } = await phone();
    const known = new Set(introIds()), onRoute = new Set(OUR_ROUTE.flatMap((d) => d.줄.map((s) => s.부스)));
    const away = (r) => r[7].length === 1 && /^\d+@LVCC_[NCW]$/.test(r[7][0]) && !r[7].some((b) => onRoute.has(b));
    const picks = [
      ['3-차례에 있는 회사', ex.find((r) => r[1] === 'Qualcomm')],
      ['4-소개 있음', ex.find((r) => known.has(r[0]) && r[7].length && !r[7].some((b) => onRoute.has(b)))],
      ['4-분야만', ex.find((r) => r[4] && !known.has(r[0]) && away(r))],
      ['4-갈래도 없음', ex.find((r) => !r[4] && !known.has(r[0]) && away(r))],
    ];
    const look = async (row) => { await cold(page, `#/map/at/${encodeURIComponent(row[0])}`); await page.locator('.card .card-head h2').waitFor(); await page.waitForTimeout(500); return page.evaluate(() => { const h = document.querySelector('.card .card-head'); return { name: h.querySelector('h2').textContent, next: h.children[1].textContent, all: h.textContent }; }); };
    const seen = [];
    for (const [name, row] of picks) {
      const c = await look(row), want = introOf(row[0]);
      seen.push(c.next);
      check(c.name === row[1] && (want ? c.next === want && /분야: /.test(c.all) : /^분야: /.test(c.next)) && (row[4] || want || /갈래가 없다/.test(c.next)), `카드 ${name}: ${c.name} 바로 아래 "${c.next}"`);
      await t.shot(page, name);
    }
    await openDay(page, 2);
    await page.locator('.daybar').getByRole('button', { name: '차례 보기' }).click();
    await page.locator('.stop-row[data-stop="d7-waymo"]').click();
    await page.locator('.stop-card').waitFor();
    const stop = await page.evaluate(() => document.querySelector('.stop-card .card-head').children[1].textContent);
    check(stop === introOf(ex.find((r) => r[1] === 'Waymo')[0]), `차례에 있는 회사의 카드도 소개가 먼저다 ("${stop}")`);
    await t.shot(page, '3-차례 카드');
    await cold(page, '#/find');
    await page.locator('.fc-choose .fc-item').first().waitFor();
    const total = await page.locator('.fc-choose p[role="status"]').textContent();
    check(total.replace(/\D/g, '') === String(ex.length), `목록에서 뺀 회사가 없다 (${total} / 자료 ${ex.length})`);

    const held = await page.evaluate(() => Promise.race([navigator.serviceWorker?.ready.then(() => true), new Promise((r) => setTimeout(() => r(false), 8000))]).catch(() => false));
    await until(page, () => page.evaluate(() => !!navigator.serviceWorker?.controller), 8000);
    await page.waitForTimeout(2500);
    t.net.up = false;
    if (t.engine === 'chromium') await context.setOffline(true);
    let off = [], card = '';
    try { for (const n of [1, 2, 3]) { await openDay(page, n); off.push(same(await rows(page), OUR_ROUTE[n - 1])); } card = (await look(picks[1][1])).next; } catch (e) { card = String(e.message).slice(0, 80); }
    t.net.up = true;
    if (t.engine === 'chromium') await context.setOffline(false);
    check(held && off.join() === 'true,true,true' && card === seen[1], `인터넷을 끊고 새로 열어도 사흘의 차례와 소개가 나온다 (${off.join(' ')} · "${card}")`);
    await context.close();
  }
  check(t.outside.length === 0, `밖으로 나가는 요청이 없다 (${t.outside.slice(0, 2).join(' · ') || '0'})`);
});
