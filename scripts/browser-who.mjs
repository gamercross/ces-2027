// 브라우저 시험: 사람별 동선(R92) — 동선 파일의 「사람」과 정류장의 「누구」로, 지도에서 한 사람의 것만 골라 본다. 크롬 · WebKit 둘 다.
//   1. 「누구」가 든 날에는 날 줄 아래에 사람 칩이 선다(모두 + 동선에 나오는 사람만). 처음에는 모두다.
//   2. 한 사람을 고르면 그 사람과 모두의 정류장만 진하고, 다른 사람만의 정류장은 지도와 차례에서 옅다. 다음 갈 곳도 그 사람 것이다.
//   3. 고른 사람은 다시 열어도 남는다. 카드에 "누구"가 글로 보인다.  4. 「누구」가 없는 날에는 칩이 없다.
//   5. 「사람」이 없는 새 동선을 넣으면 고른 사람이 풀린다. 틀린 「누구」는 아무것도 바꾸지 않는다.  6. 3D에서도 같다.
// 동선과 이름은 모두 지어낸 것이다(이 저장소는 공개다). 부스는 받은 자료에서 아무 것이나 고른다.
// 쓰는 법: node scripts/browser-who.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<폴더>]

import { run } from './lib-browser.mjs';
import { OUR_ROUTE } from '../web/ourroute.js';

await run({ title: 'who', timeout: 15000 }, async (t) => {
  const { check } = t;
  const rows = (await t.json('data/exhibitors.json')).ex;
  const boothAt = (k) => { const all = rows.flatMap((r) => (r[7] || []).filter((b) => b.endsWith(`@${k}`) && /^\d+@/.test(b))); return all[Math.floor(all.length / 2)]; };
  const S = boothAt('LVCC_S1'), C = boothAt('LVCC_C'), W = boothAt('LVCC_W'), N = boothAt('LVCC_N'), G = boothAt('VEN_G');
  const PLAN = {
    이름: '지어낸 동선',
    사람: [{ id: 'ga', 이름: '연습 가' }, { id: 'na', 이름: '연습 나' }, { id: 'da', 이름: '연습 다' }], // 「다」는 동선에 안 나온다
    동선: [
      { 날: '2027-01-06', 줄: [
        { id: 'a1', 때: '09:05', 글: '연습 첫 자리', 부스: N },
        { id: 'a2', 때: '09:50', 글: '연습 회사 가', 부스: C, 누구: ['na'] },
        { id: 'a3', 때: '11:05', 글: '연습 회사 나', 부스: S, 누구: ['ga'] },
        { id: 'a4', 때: '12:20', 글: '연습 회사 다', 부스: W, 누구: ['ga', 'na'] },
        { id: 'a5', 때: '13:25', 글: '연습 쉬는 때', 누구: ['na'] }, // 자리를 모르는 줄
      ] },
      { 날: '2027-01-07', 줄: [{ id: 'b1', 때: '09:50', 글: '연습 회사 라', 부스: G }] },
    ],
  };
  const until = async (page, ok, ms = 8000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await ok()) return true; await page.waitForTimeout(80); } return false; };
  const cold = async (page, hash) => { await page.goto('about:blank'); await page.goto(`${t.url}${hash}`); };
  const put = async (page, doc) => {
    await cold(page, '#/prep/list');
    await page.locator('.prep-page .prep-item').first().waitFor();
    await page.locator('.prep-open-import').click();
    await page.locator('.prep-import input[type="file"]').setInputFiles({ name: '동선.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(doc)) });
    await until(page, async () => (await page.locator('.prep-page p.note[role="status"], .prep-import [role="alert"]').allTextContents()).join('').trim() !== '', 4000);
    return (await page.locator('.prep-page p.note[role="status"], .prep-import [role="alert"]').allTextContents()).join(' ').trim();
  };
  const open = async (page, day) => { await cold(page, `#/map/day/${day}`); await page.locator('.map-frame .map, .map-frame canvas').first().waitFor(); await until(page, () => page.evaluate(() => !!document.querySelector('.chip-go[data-day]'))); await page.waitForTimeout(700); };
  const who = (page) => page.evaluate(() => { const bar = document.querySelector('.whobar'); return !bar || bar.hidden ? null : [...bar.querySelectorAll('.chip-who')].map((b) => `${b.textContent}${b.getAttribute('aria-pressed') === 'true' ? '*' : ''}`); });
  const pins = (page) => page.evaluate(() => [...document.querySelectorAll('[data-pin^="stop:"]')].sort((a, b) => a.dataset.pin.localeCompare(b.dataset.pin)).map((g) => `${g.dataset.pin.slice(5)}${Number(g.querySelector('circle').getAttribute('opacity')) < 0.5 ? '-' : ''}`).join(' '));
  const list = (page) => page.evaluate(() => { const box = document.querySelector('.stops-part'); return { head: box.querySelector('h2')?.textContent || '', rows: [...box.querySelectorAll('.stop-row')].map((b) => `${b.dataset.stop}${b.dataset.other ? '-' : ''}`).join(' '), sub: [...box.querySelectorAll('.stop-row span')].map((s) => s.textContent) }; });
  const bar = (page) => page.evaluate(() => document.querySelector('.daybar:not([hidden]) .daybar-text')?.textContent || '');
  const saved = (page) => page.evaluate(() => [localStorage.getItem('ces2027.stopsWho.v1'), JSON.parse(localStorage.getItem('ces2027.stopsPeople.v1') || '[]').length]);

  for (const [width, height] of [[360, 740], [430, 932]]) {
    const { page, context } = await t.phone({ width, height, hasTouch: true });
    await cold(page, '#/map');
    await page.locator('.map-frame .map').first().waitFor();
    const said = await put(page, PLAN);
    await open(page, 1);
    await until(page, async () => (await pins(page)).split(' ').length >= 4);
    const w0 = await who(page), p0 = await pins(page), l0 = await list(page);
    check(/동선/.test(said) && w0?.join('|') === '모두*|연습 가|연습 나' && p0 === 'a1 a2 a3 a4' && l0.rows === 'a1 a2 a3 a4 a5' && /동선 5곳/.test(l0.head),
      `${width}px 「누구」가 든 날: 날 줄 아래에 사람 칩이 서고(동선에 안 나오는 사람은 빠진다) 처음에는 모두 진하다 (${w0?.join(' ')} · ${p0} · "${l0.head}")`);
    const fits = await page.evaluate(() => { const b = document.querySelector('.whobar').getBoundingClientRect(); return b.width <= innerWidth && [...document.querySelectorAll('.chip-who')].every((c) => c.getBoundingClientRect().height >= 44); });
    check(fits, `${width}px 사람 칩: 줄이 화면을 넘지 않고 칩은 누르는 크기(44px)다`);
    check(l0.sub[1].includes('연습 나') && l0.sub[3].includes('연습 가 · 연습 나') && !l0.sub[0].includes('연습'), `${width}px 차례: 줄마다 누구의 것인지 글로 보인다 ("${l0.sub[3]}")`);

    await page.locator('.chip-who', { hasText: '연습 가' }).click();
    await page.waitForTimeout(400);
    const w1 = await who(page), p1 = await pins(page), l1 = await list(page), b1 = await bar(page), s1 = await saved(page);
    check(w1?.join('|') === '모두|연습 가*|연습 나' && p1 === 'a1 a2- a3 a4' && l1.rows === 'a1 a2- a3 a4 a5-' && /연습 가 3곳 \(모두 5곳\)/.test(l1.head) && /3곳/.test(b1) && s1[0] === '"ga"' && s1[1] === 3,
      `${width}px 한 사람을 고르면: 그 사람과 모두의 정류장만 진하고 다른 사람만의 정류장은 지도와 차례에서 옅다 (${p1} · ${l1.rows} · "${l1.head}" · "${b1}")`);
    await t.shot(page, `${width}-who-한사람`);

    // 다녀온 곳을 넘기면 다음 갈 곳은 그 사람의 것이다(a2는 다른 사람만의 것이라 건너뛴다)
    await page.evaluate(() => localStorage.setItem('ces2027.stopsSeen.v1', JSON.stringify({ a1: true })));
    await open(page, 1);
    await until(page, async () => (await pins(page)).split(' ').length >= 4);
    const w2 = await who(page), p2 = await pins(page);
    const next = await page.evaluate(() => [...document.querySelectorAll('h3')].map((h) => h.textContent).find((x) => x.startsWith('다음 갈 곳')) || '');
    check(w2?.join('|') === '모두|연습 가*|연습 나' && p2 === 'a1 a2- a3 a4', `${width}px 다시 열어도 고른 사람이 남는다 (${w2?.join(' ')} · ${p2})`);
    check(!next || /연습 회사 나/.test(next), `${width}px 다음 갈 곳은 고른 사람의 것이다 ("${next}")`);
    const goal = await page.evaluate(() => [...document.querySelectorAll('.stops-part .stop-row[aria-current="true"]')].map((b) => b.dataset.stop).join());
    check(goal === 'a3', `${width}px 차례에서 크게 서는 다음 한 곳(R93)도 고른 사람의 것이다 (${goal})`);

    await page.locator('[data-pin="stop:a4"]').dispatchEvent('click');
    await until(page, () => page.evaluate(() => !!document.querySelector('.stop-card')));
    const card = await page.evaluate(() => document.querySelector('.stop-card .stop-who')?.textContent || '');
    check(card === '누구: 연습 가 · 연습 나', `${width}px 카드: 누구의 정류장인지 글로 보인다 ("${card}")`);

    await open(page, 2);
    const w3 = await who(page), p3 = await pins(page);
    check(w3 === null && p3 === 'b1', `${width}px 「누구」가 없는 날: 사람 칩이 없고 정류장은 모두 진하다 (${p3})`);

    // 틀린 「누구」는 아무것도 바꾸지 않는다. 「사람」이 없는 새 동선을 넣으면 고른 사람이 풀린다.
    const bad = await put(page, { ...PLAN, 사람: [PLAN.사람[0]] });
    const s2 = await saved(page);
    const plain = await put(page, { 동선: [{ 날: '2027-01-06', 줄: [{ id: 'a1', 때: '09:05', 글: '연습 첫 자리', 부스: N }] }] });
    const s3 = await saved(page);
    await open(page, 1);
    const w4 = await who(page);
    check(/사람/.test(bad) && s2[0] === '"ga"' && s2[1] === 3 && /동선/.test(plain) && s3[0] === '""' && s3[1] === 0 && w4 === null,
      `${width}px 틀린 「누구」는 한 줄로 거절하고 그대로 둔다. 「사람」이 없는 새 동선을 넣으면 고른 사람이 풀리고 칩이 사라진다 ("${bad}")`);

    // 「기본 목록으로」: 넣은 동선과 사람이 함께 빠지고 앱에 든 차례(R93)로 돌아간다. 비운 채로 남지 않는다.
    await put(page, PLAN);
    await page.evaluate(() => localStorage.setItem('ces2027.stopsWho.v1', '"ga"'));
    await cold(page, '#/prep/list');
    await page.getByRole('button', { name: '기본 목록으로' }).click();
    const s4 = await saved(page);
    await open(page, 1);
    await until(page, async () => (await list(page)).rows.split(' ').length === OUR_ROUTE[0].줄.length);
    const l4 = await list(page);
    check(s4[0] === '""' && s4[1] === 0 && await who(page) === null && l4.rows === OUR_ROUTE[0].줄.map((r) => r.id).join(' '), `${width}px 「기본 목록으로」: 사람과 동선이 빠지고 앱에 든 차례 ${l4.rows.split(' ').length}곳이 선다`);
    await context.close();
  }

  // 3D로 열어도 칩과 옅은 번호가 같다
  {
    const { page, context } = await t.phone({ width: 390, height: 844, hasTouch: true, map: '3d' });
    await cold(page, '#/map');
    await page.locator('.map-frame').first().waitFor();
    await put(page, PLAN);
    await open(page, 1);
    await page.waitForTimeout(1200);
    const has3d = await page.evaluate(() => !!document.querySelector('.map-frame canvas'));
    await page.locator('.chip-who', { hasText: '연습 나' }).click();
    await page.waitForTimeout(500);
    const w = await who(page), l = await list(page);
    check(has3d && w?.join('|') === '모두|연습 가|연습 나*' && l.rows === 'a1 a2 a3- a4 a5', `3D: 사람 칩이 같고 차례에서 다른 사람만의 정류장이 옅다 (${w?.join(' ')} · ${l.rows})`);
    await t.shot(page, '390-3d-who');
    await context.close();
  }
});
