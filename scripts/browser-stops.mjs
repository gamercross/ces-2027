// 브라우저 시험: 날마다의 동선(R85) — 빈 폰에 파일 하나를 넣으면 날마다 정류장이 지도에 때 차례로 서는지 본다. 크롬 · WebKit 둘 다.
//   1. 파일 넣기(가기 전 준비 → 챙길 것 → 내 목록 넣기) → "지도에서 보기" → 그 날의 번호 · 선 · 판의 차례. 375 · 430px, 2D · 3D.
//   2. 회사가 아닌 정류장(셔틀 타는 곳 · 점심 · 호텔)도 번호를 받고, 자리를 모르는 줄은 차례에만 선다. 카드 · 다녀왔다 · 길 안내 · 다음 갈 곳.
//   3. 같은 파일을 두 번 넣어도 늘지 않고, 있던 관심 회사 · 기록 · 챙길 것 · 체크 · 내 줄이 그대로다. 틀린 파일은 아무것도 바꾸지 않는다.
//   4. 인터넷을 끊고 다시 열어도 같다.  5. 켠 채 자정을 넘기면 「오늘」의 동선이 새 날 것으로 바뀌고 지도는 그 자리다.
//   6. 밖으로 나가는 요청이 없다.
// 동선은 모두 지어낸 것이다(이 저장소는 공개다). 부스는 받은 자료에서 아무 것이나 고른다.
// 쓰는 법: node scripts/browser-stops.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<폴더>]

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

await run({ title: 'stops', timeout: 15000 }, async (t) => {
  const { check } = t;
  const rows = (await t.json('data/exhibitors.json')).ex;
  // 장소마다 부스 하나(목록의 가운데쯤에서)
  const boothAt = (k) => { const all = rows.flatMap((r) => (r[7] || []).filter((b) => b.endsWith(`@${k}`) && /^\d+@/.test(b)).map((b) => [b, r[0]])); return all[Math.floor(all.length / 2)]; };
  const [S, sId] = boothAt('LVCC_S1'), [C] = boothAt('LVCC_C'), [W] = boothAt('LVCC_W'), [G] = boothAt('VEN_G'), [N] = boothAt('LVCC_N');
  const PLAN = {
    이름: '지어낸 동선',
    동선: [
      { 날: '2027-01-07', 줄: [
        { id: 'b1', 때: '10:30', 글: '연습 회사 마', 부스: C },
        { id: 'b2', 때: '11:40', 글: '연습 회사 바', 부스: N, 탈것: '걸어서' },
        { id: 'b3', 때: '12:40', 글: '연습 도시락', 위치: [36.1352, -115.1571], 탈것: '걸어서' },
        { id: 'b4', 때: '15:10', 글: '연습 거리 구경', 장소: 'FREMONT', 탈것: '택시' }, // 전시장 밖 공개 장소
      ] },
      { 날: '2027-01-06', 줄: [ // 일부러 때를 섞어 적었다
        { id: 'a3', 때: '12:10', 글: '연습 회사 다', 부스: C, 탈것: '걸어서', 더: '연습용 덧붙이는 글이다.' },
        { id: 'a1', 때: '09:20', 글: '연습 회사 가', 부스: G },
        { id: 'a2', 때: '11:00', 글: '연습 회사 나', 부스: S, 탈것: '셔틀' },
        { id: 'a4', 때: '13:00', 글: '연습 셔틀 타는 곳', 위치: [36.1329, -115.1552], 탈것: '루프' },
        { id: 'a5', 때: '13:50', 글: '연습 회사 라', 부스: W, 탈것: '걸어서' },
        { id: 'a6', 때: '17:20', 글: '연습 모임', 위치: [36.1268, -115.1655], 탈것: '셔틀', 공식: true },
        { id: 'a7', 때: '19:00', 글: '연습 자유 시간' }, // 자리를 모르는 줄
      ] },
    ],
  };
  const D1 = ['연습 회사 가', '연습 회사 나', '연습 회사 다', '연습 셔틀 타는 곳', '연습 회사 라', '연습 모임', '연습 자유 시간'];
  const D2 = ['연습 회사 마', '연습 회사 바', '연습 도시락', '연습 거리 구경'];

  const until = async (page, ok, ms = 8000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await ok()) return true; await page.waitForTimeout(80); } return false; };
  const cold = async (page, hash) => { await page.goto('about:blank'); await page.goto(`${t.url}${hash}`); };
  const put = async (page, doc, name = '동선.json') => {
    await cold(page, '#/prep/list');
    await page.locator('.prep-page .prep-item').first().waitFor();
    await page.locator('.prep-open-import').click();
    await page.locator('.prep-import input[type="file"]').setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(typeof doc === 'string' ? doc : JSON.stringify(doc)) });
    await until(page, async () => (await page.locator('.prep-page p.note[role="status"], .prep-import [role="alert"]').allTextContents()).join('').trim() !== '', 4000);
    return (await page.locator('.prep-page p.note[role="status"], .prep-import [role="alert"]').allTextContents()).join(' ').trim();
  };
  const ready = async (page) => { await page.locator('.map-frame .map, .map-frame canvas').first().waitFor(); await until(page, () => page.evaluate(() => !!document.querySelector('.chip-go[data-day]'))); await page.waitForTimeout(700); };
  const list = (page) => page.evaluate(() => { const box = document.querySelector('.stops-part'); return !box || box.hidden ? null : { head: box.querySelector('h2').textContent, rows: [...box.querySelectorAll('.stop-row')].map((b) => b.querySelector('b').textContent) }; });
  const names = (l) => (l?.rows || []).map((r) => r.split(' · ').slice(2).join(' · ') || r.split(' · ').pop());
  const day = (page) => page.evaluate(() => document.querySelector('.daybar:not([hidden])')?.textContent || '');
  // 지도에 찍힌 번호(흐려지지 않은 것)와 그 날의 차례 선
  const drawn = (page) => page.evaluate(() => ({
    pins: [...document.querySelectorAll('[data-pin^="stop:"]')].map((g) => ({ id: g.dataset.pin.slice(5), no: g.querySelector('text')?.textContent, dim: Number(g.querySelector('circle').getAttribute('opacity')) < 0.5 })),
    lines: document.querySelectorAll('.route-order > *').length,
  }));
  const bright = (d) => d.pins.filter((p) => !p.dim).sort((a, b) => a.no - b.no).map((p) => `${p.no}${p.id}`).join(' ');
  const keep = (page) => page.evaluate(() => Object.fromEntries(['interests.v1', 'diary.v1', 'prepDone.v1', 'prepExtra.v1', 'prepList.v1', 'people.v1', 'stops.v1'].map((k) => [k, localStorage.getItem(`ces2027.${k}`)])));

  // ---- 1. 빈 폰(새 저장소)에 파일 하나 → 지도
  for (const [width, height] of [[375, 812], [430, 932]]) {
    const { page, context } = await t.phone({ width, height, timezoneId: TZ, hasTouch: true, route: false });
    await cold(page, '#/map');
    await page.locator('.map-frame .map').first().waitFor();
    await page.waitForTimeout(500);
    const before = await page.evaluate(() => [document.querySelectorAll('.chip-go[data-day]').length, document.querySelector('.stops-part')?.hidden ?? true, localStorage.getItem('ces2027.stops.v1')]);
    const said = await put(page, PLAN);
    const links = await page.locator('.prep-stop-links a').evaluateAll((a) => a.map((x) => [x.textContent.trim(), x.getAttribute('href')]));
    const listName = await page.evaluate(() => JSON.parse(localStorage.getItem('ces2027.prepList.v1') || 'null'));
    check(before[0] === 0 && before[1] && before[2] === '{"비움":true}' && /동선/.test(said) && links.length === 2 && /7곳/.test(links[0]?.[0]) && links[0]?.[1] === '#/map/day/1' && links[1]?.[1] === '#/map/day/2' && listName === null,
      `${width}px 빈 폰: 파일 하나를 넣으면 날마다 "지도에서 보기"가 생긴다. 동선만 든 파일은 챙길 것 목록을 바꾸지 않는다 ("${said}" · ${links.map((l) => l.join(' → ')).join(' / ')})`);
    if (!links.length) { await context.close(); continue; } // 앞 판: 동선을 모른다
    await page.locator('.prep-stop-links a').first().click();
    await ready(page);
    await until(page, async () => (await drawn(page)).pins.length >= 6);
    const d1 = await list(page), p1 = await drawn(page), b1 = await day(page);
    check(names(d1).join('|') === D1.join('|') && d1.rows.every((r, i) => r.startsWith(`${i + 1} · `)), `${width}px 1/6: 판에 정류장이 때 차례대로 모두 선다 (${d1?.head}: ${d1?.rows.join(' / ')})`);
    check(bright(p1) === '1a1 2a2 3a3 4a4 5a5 6a6' && p1.pins.length === 6 && p1.lines > 0 && /7곳/.test(b1), `${width}px 1/6: 지도에 그 날 번호 1 ~ 6과 선이 보이고(자리를 모르는 7번은 차례에만) 다른 날 번호는 감춘다 (${bright(p1)} · 선 ${p1.lines} · "${b1}")`);
    // 번호가 화면 안(지도가 보이는 곳)에 다 들어온다
    const inside = await page.evaluate(() => { const f = document.querySelector('.map-frame').getBoundingClientRect(); return [...document.querySelectorAll('[data-pin^="stop:a"]')].map((g) => { const r = g.getBoundingClientRect(); const x = r.x + r.width / 2, y = r.y + r.height / 2; return x > f.left && x < f.right && y > f.top && y < f.bottom; }); });
    check(inside.length === 6 && inside.every(Boolean), `${width}px 1/6: 번호 여섯이 모두 지도 안에 들어온다 (${inside.map(Number).join('')})`);
    await t.shot(page, `${width}-2d-1월6일`);
    await page.locator('.daybar').getByRole('button', { name: '차례 보기' }).click();
    await page.waitForTimeout(500);
    const open = await page.evaluate(() => { const r = document.querySelector('.stop-row').getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight; });
    check(open, `${width}px: "차례"를 누르면 판이 올라와 첫 정류장이 보인다`);
    await t.shot(page, `${width}-2d-1월6일-차례`);
    const wide = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    const split = await page.evaluate(SPLIT_WORDS, '.stops-part, .daybar');
    const splitBad = Array.isArray(split) ? split : split?.bad || [];
    check(wide[0] <= wide[1] && splitBad.length === 0, `${width}px: 가로로 넘치지 않고 낱말 가운데서 줄이 바뀌지 않는다 (${wide.join('/')} · ${splitBad.join(', ') || '없음'})`);
    // 날 칩으로 1/7
    const chip = await page.evaluate(() => [...document.querySelectorAll('.chip-go')].slice(1, 4).map((c) => { const r = c.getBoundingClientRect(); return [c.textContent, r.right <= innerWidth]; }));
    await page.locator('.chip-go[data-day="2"]').click();
    await page.waitForTimeout(900);
    const d2 = await list(page), p2 = await drawn(page), b2 = await day(page);
    check(names(d2).join('|') === D2.join('|') && bright(p2) === '1b1 2b2 3b3 4b4' && /4곳/.test(b2), `${width}px 1/7: 날 칩을 누르면 그 날 차례로 바뀐다 (${d2?.rows.join(' / ')} · ${bright(p2)})`);
    check(/전체/.test(chip[0][0]) && /동선/.test(chip[1][0]) && /동선/.test(chip[2][0]) && chip.every((c) => c[1]) && await page.locator('.chip-go[data-day="2"]').getAttribute('aria-pressed') === 'true', `${width}px: 날 칩 둘이 "전체" 바로 뒤에 밀지 않아도 보인다 (${chip.map((c) => c[0]).join(' · ')})`);
    await t.shot(page, `${width}-2d-1월7일`);
    await page.locator('.daybar').getByRole('button', { name: '모두 보기' }).click();
    const both = await drawn(page);
    check(both.pins.length === 10 && await day(page) === '', `${width}px: "모두 보기"를 누르면 두 날의 번호가 다 보인다 (${both.pins.length}개)`);
    await context.close();
  }

  // ---- 1-나. 3D로 먼저 열리는 폰(아무것도 고르지 않은 새 폰)
  {
    const { page, context } = await t.phone({ width: 430, height: 932, timezoneId: TZ, hasTouch: true, map: 'auto' });
    await put(page, PLAN);
    const has = await page.locator('.prep-stop-links a').count();
    if (check(has === 2, '3D 폰: 파일이 들어간다')) {
      for (const [k, want] of [[0, D1], [1, D2]]) {
        if (k) await page.locator('.chip-go[data-day="2"]').click(); else await page.locator('.prep-stop-links a').first().click();
        await page.locator('.map-frame canvas').first().waitFor();
        await ready(page);
        await page.waitForTimeout(1800);
        check(names(await list(page)).join('|') === want.join('|'), `3D 폰 1/${6 + k}: 같은 차례가 판에 선다`);
        await t.shot(page, `430-3d-1월${6 + k}일`);
      }
    }
    await context.close();
  }

  // ---- 2 · 3 · 4. 쓰던 폰: 관심 회사 · 기록 · 챙길 것이 있는 채로 넣는다
  {
    const { page, context } = await t.phone({ width: 390, height: 844, timezoneId: TZ, hasTouch: true });
    const other = rows.find((r) => r[0] !== sId && /@LVCC_N$/.test(r[7]?.[0] || ''));
    await page.goto(`${t.url}#/prep/list`);
    await page.evaluate(([a, b]) => {
      const set = (k, v) => localStorage.setItem(`ces2027.${k}`, JSON.stringify(v));
      set('interests.v1', [{ id: a, day: 1, memo: '연습 메모' }, { id: b, day: 1 }]);
      set('prepDone.v1', { passport: true });
      set('prepExtra.v1', [{ id: 'x1', 글: '내가 더한 연습 줄' }]);
      set('prepList.v1', { 이름: '연습 목록', 묶음: [{ id: 'g', 제목: '연습 묶음', 줄: [{ id: 'passport', 글: '연습 줄' }] }] });
      set('diary.v1', [{ id: 'd1', text: '연습 기록' }]);
    }, [sId, other[0]]);
    const k0 = await keep(page);
    await put(page, PLAN);
    const k1 = await keep(page);
    await put(page, PLAN);
    const k2 = await keep(page);
    const rest = (k) => JSON.stringify({ ...k, 'stops.v1': null });
    const count = (JSON.parse(k2['stops.v1'] || '[]')).map((d) => d.줄.length).join('+');
    check(rest(k0) === rest(k1) && rest(k1) === rest(k2) && k1['stops.v1'] === k2['stops.v1'] && count === '7+4', `같은 파일을 두 번 넣어도 줄이 늘지 않고(${count}) 관심 회사 · 기록 · 챙길 것 · 체크 · 내 줄이 그대로다`);
    if (count !== '7+4') { await context.close(); return; }
    const bad = await put(page, { ...PLAN, 동선: [{ 날: '2027-01-06', 줄: [{ 글: '' }] }] });
    const k3 = await keep(page);
    check(JSON.stringify(k3) === JSON.stringify(k2) && /글/.test(bad), `틀린 파일은 한 줄로 알리고 아무것도 바꾸지 않는다 ("${bad}")`);

    await cold(page, '#/map/day/1');
    await ready(page);
    const all = await page.evaluate(() => [...document.querySelectorAll('[data-pin]')].filter((g) => Number(g.querySelector('circle').getAttribute('opacity')) >= 0.5).map((g) => [g.querySelector('text')?.textContent, g.dataset.pin]));
    const nos = all.map((p) => Number(p[0])).sort((a, b) => a - b);
    check(all.some((p) => p[1] === String(other[0]) && p[0] === '8') && !all.some((p) => p[1] === String(sId)) && new Set(nos).size === nos.length, `그 날 관심 회사는 동선 뒤 번호로 잇고, 동선에 든 부스는 두 번 찍지 않는다 (번호 ${nos.join(' ')})`);

    // 카드: 회사가 아닌 정류장
    await page.locator('.daybar').getByRole('button', { name: '차례 보기' }).click();
    await page.locator('.stop-row[data-stop="a4"]').click();
    await page.locator('.stop-card').waitFor();
    const card = await page.evaluate(() => { const c = document.querySelector('.stop-card'); return { text: c.innerText, maps: c.querySelector('a')?.href || '' }; });
    check(/4 · 연습 셔틀 타는 곳/.test(card.text) && /13:00/.test(card.text) && /루프/.test(card.text) && /길 안내 시작/.test(card.text) && /36\.1329/.test(decodeURIComponent(card.maps)), `회사가 아닌 정류장도 카드가 열린다 (${card.text.replace(/\s+/g, ' ').slice(0, 90)})`);
    await page.waitForTimeout(1200);
    const spot = await page.evaluate(() => { const r = document.querySelector('[data-pin="stop:a4"]').getBoundingClientRect(), top = document.querySelector('.daybar').getBoundingClientRect().bottom, low = document.querySelector('.stop-card').getBoundingClientRect().top; return [r.y + r.height / 2, top, low, r.x + r.width / 2, innerWidth].map(Math.round); });
    check(spot[0] > spot[1] && spot[0] < spot[2] && spot[3] > 0 && spot[3] < spot[4], `카드를 열면 그 정류장이 보이는 자리로 온다 (위 칸 아래 ${spot[1]} < 번호 ${spot[0]} < 판 위 ${spot[2]})`);
    await t.shot(page, '390-카드');
    await page.locator('.stop-card').getByRole('button', { name: '길 안내 시작' }).click();
    const nav = await until(page, async () => /연습 셔틀 타는 곳/.test(await page.evaluate(() => document.querySelector('.nav-head')?.textContent || '')), 4000);
    check(nav, '회사가 아닌 정류장까지 길 안내가 열린다');

    // 다녀왔다 → 다음 갈 곳이 다음 정류장으로
    await cold(page, '#/map/day/1');
    await ready(page);
    const next = () => page.evaluate(() => [...document.querySelectorAll('h3')].map((h) => h.textContent).find((x) => /^다음 갈 곳/.test(x)) || '');
    const n0 = await next();
    await page.locator('.daybar').getByRole('button', { name: '차례 보기' }).click();
    await page.locator('.stop-row[data-stop="a1"]').click();
    await page.locator('.stop-card').getByRole('button', { name: '다녀왔어요' }).click();
    await page.waitForTimeout(300);
    const n1 = await next();
    check(/연습 회사 가/.test(n0) && /연습 회사 나/.test(n1), `다녀왔다고 하면 다음 갈 곳이 다음 정류장이 된다 ("${n0}" → "${n1}")`);
    await put(page, PLAN);
    await cold(page, '#/map/day/1');
    await ready(page);
    check(/연습 회사 나/.test(await next()), '파일을 다시 넣어도 다녀온 표시가 남는다');

    // 인터넷을 끊고 다시 열기
    const held = await page.evaluate(() => Promise.race([navigator.serviceWorker?.ready.then(() => true), new Promise((r) => setTimeout(() => r(false), 8000))]).catch(() => false));
    await until(page, () => page.evaluate(() => !!navigator.serviceWorker?.controller), 8000);
    await page.waitForTimeout(2500); // 담아 두기가 끝나기를
    const on = await list(page), onPins = bright(await drawn(page));
    t.net.up = false;
    if (t.engine === 'chromium') await context.setOffline(true);
    let offOk = false, off = null, offPins = '';
    try { await cold(page, '#/map/day/1'); await ready(page); off = await list(page); offPins = bright(await drawn(page)); offOk = true; } catch (e) { offOk = String(e.message).slice(0, 80); }
    if (offOk === true) await t.shot(page, '390-오프라인');
    t.net.up = true;
    if (t.engine === 'chromium') await context.setOffline(false);
    const same = offOk === true && JSON.stringify(on) === JSON.stringify(off) && onPins === offPins && onPins.length > 0;
    check(held && same, `인터넷을 끊고 다시 열어도 차례 · 번호가 같다 (${off?.head || offOk} · ${offPins})`);
    await context.close();
  }

  // ---- 5. 켠 채 자정을 넘긴다: 1/6 밤 → 1/7 아침. 「오늘」의 동선이 새 날 것이 되고 지도는 그 자리다. 사람이 고른 다른 날은 그대로다.
  for (const [pick, word] of [[null, '고르지 않은 채'], ['오늘', '「오늘 동선」을 고른 채'], ['1/7', '내일(1/7)을 고른 채']]) {
    const { page, context } = await t.phone({ width: 390, height: 844, timezoneId: TZ, hasTouch: true, init: SHIFT });
    await put(page, PLAN);
    await page.evaluate((ms) => localStorage.setItem('test.shift', String(ms)), Date.parse('2027-01-06T21:00:00-08:00') - Date.now());
    await cold(page, '#/map');
    await ready(page);
    if (pick) { await page.locator('.chip-go', { hasText: `${pick} 동선` }).click(); await page.waitForTimeout(900); }
    const look = () => page.evaluate(() => ({ view: [...document.querySelector('#view > .page').mapApi.view].map((n) => n.toFixed(1)).join(','), chips: [...document.querySelectorAll('.chip-go[data-day]')].map((c) => c.textContent).join(' '), band: document.querySelector('.nav-head')?.textContent || '' }));
    const a = { ...(await look()), list: await list(page) };
    await page.evaluate((h) => { Object.defineProperty(document, 'hidden', { configurable: true, value: h }); document.dispatchEvent(new Event('visibilitychange')); }, true);
    await page.evaluate((ms) => { window.__shift += ms; }, 10 * 3600000);
    await page.evaluate((h) => { Object.defineProperty(document, 'hidden', { configurable: true, value: h }); document.dispatchEvent(new Event('visibilitychange')); }, false);
    await page.waitForTimeout(900);
    const b = { ...(await look()), list: await list(page) };
    const first = pick === '1/7' ? D2 : D1;
    check(names(a.list).join('|') === first.join('|') && names(b.list).join('|') === D2.join('|') && /오늘 동선 4곳/.test(b.list?.head || '') && a.chips === '오늘 동선 1/7 동선' && b.chips === '1/6 동선 오늘 동선' && a.view === b.view && /연습 회사 마/.test(b.band),
      `${word} 켠 채 밤을 넘기면 동선이 새 「오늘」 것이 되고 지도는 그 자리다 ("${a.list?.head}" → "${b.list?.head}" · 칩 ${a.chips} → ${b.chips} · 띠 "${b.band.slice(0, 30)}" · 보는 곳 ${a.view === b.view ? '같다' : `${a.view} → ${b.view}`})`);
    if (pick) await t.shot(page, `390-자정뒤-${pick.replace('/', '월')}`);
    await context.close();
  }

  check(t.outside.length === 0, `밖으로 나가는 요청이 없다 (${t.outside.slice(0, 2).join(' · ') || '0'})`);
});
