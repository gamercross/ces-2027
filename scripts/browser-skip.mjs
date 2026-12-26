// 브라우저 시험: 정류장 건너뛰기(R94) — 현장에서 계획이 바뀌어 안 가기로 한 곳을 폰에서 바로 넘긴다.
//   1. 정류장 카드의 「건너뛴다」를 누르면 다음 갈 곳이 그 뒤로 넘어간다. 다녀온 표시는 생기지 않는다. 번호는 그대로다.
//   2. 건너뛴 곳은 다녀온 곳과 같이 접히되 따로 세고, 줄과 카드에 「건너뜀」이라고 적힌다.
//   3. 「다시 넣는다」로 되돌리면 다음 갈 곳으로 돌아온다.
//   4. 「일정·준비」(#/trip)에도 「건너뜀」이 적히고 그 줄은 옅다.
// 동선은 지어낸 것이다(이 저장소는 공개다). 부스는 받은 자료에서 아무 것이나 고른다.
// 쓰는 법: node scripts/browser-skip.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<폴더>]

import { run } from './lib-browser.mjs';

await run({ title: 'skip', timeout: 15000 }, async (t) => {
  const { check } = t;
  const rows = (await t.json('data/exhibitors.json')).ex;
  const boothAt = (k) => { const all = rows.flatMap((r) => (r[7] || []).filter((b) => b.endsWith(`@${k}`) && /^\d+@/.test(b))); return all[Math.floor(all.length / 2)]; };
  const PLAN = { 이름: '지어낸 동선', 동선: [{ 날: '2027-01-06', 줄: [
    { id: 'a1', 때: '09:05', 글: '연습 회사 가', 부스: boothAt('LVCC_N') },
    { id: 'a2', 때: '09:50', 글: '연습 회사 나', 부스: boothAt('LVCC_C') },
    { id: 'a3', 때: '11:05', 글: '연습 회사 다', 부스: boothAt('LVCC_S1') },
    { id: 'a4', 때: '12:20', 글: '연습 회사 라', 부스: boothAt('LVCC_W') },
  ] }] };
  const until = async (page, ok, ms = 8000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await ok()) return true; await page.waitForTimeout(80); } return false; };
  const cold = async (page, hash) => { await page.goto('about:blank'); await page.goto(`${t.url}${hash}`); };
  const put = async (page, doc) => {
    await cold(page, '#/prep/list');
    await page.locator('.prep-page .prep-item').first().waitFor();
    await page.locator('.prep-open-import').click();
    await page.locator('.prep-import input[type="file"]').setInputFiles({ name: '동선.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(doc)) });
    await until(page, async () => (await page.locator('.prep-page p.note[role="status"], .prep-import [role="alert"]').allTextContents()).join('').trim() !== '', 4000);
  };
  const open = async (page) => { await cold(page, '#/map/day/1'); await page.locator('.map-frame .map, .map-frame canvas').first().waitFor(); await until(page, () => page.evaluate(() => document.querySelectorAll('.stops-part .stop-row').length >= 4)); await page.waitForTimeout(500); };
  const list = (page) => page.evaluate(() => {
    const box = document.querySelector('.stops-part');
    const row = (b) => ({ id: b.dataset.stop, head: b.querySelector('b').textContent, sub: [...b.querySelectorAll('span')].at(-1).textContent });
    return { goal: box.querySelector('.stop-row[aria-current="true"]')?.dataset.stop || '', todo: [...box.querySelectorAll(':scope > .pick-list .stop-row')].map((b) => b.dataset.stop).join(' '), fold: box.querySelector('.stops-done summary')?.textContent || '', done: [...box.querySelectorAll('.stops-done .stop-row')].map(row) };
  });
  const store = (page) => page.evaluate(() => ['stopsSkip.v1', 'stopsSeen.v1'].map((k) => Object.keys(JSON.parse(localStorage.getItem(`ces2027.${k}`) || '{}')).join(',')));
  const card = async (page, id) => {
    await page.locator(`.stop-row[data-stop="${id}"]`).evaluate((b) => b.click());
    await page.locator('.stop-card').waitFor();
    return page.evaluate(() => ({ title: document.querySelector('.stop-card h2').textContent, tags: [...document.querySelectorAll('.stop-card .card-tags .tag')].map((x) => x.textContent).join(' '), buttons: [...document.querySelectorAll('.stop-card .actions button')].map((b) => b.textContent), tall: [...document.querySelectorAll('.stop-card .actions button')].every((b) => b.getBoundingClientRect().height >= 44), wide: document.querySelector('.stop-card').getBoundingClientRect().right <= innerWidth }));
  };
  const press = async (page, name) => { await page.locator('.stop-card .actions button', { hasText: name }).evaluate((b) => b.click()); await page.waitForTimeout(400); };

  for (const [width, height] of [[360, 740], [430, 932]]) {
    const { page, context } = await t.phone({ width, height, hasTouch: true });
    await cold(page, '#/map');
    await page.locator('.map-frame .map').first().waitFor();
    await put(page, PLAN);
    await open(page);
    const l0 = await list(page), c0 = await card(page, 'a1');
    check(l0.goal === 'a1' && l0.todo === 'a1 a2 a3 a4' && c0.buttons.includes('다녀왔어요') && c0.buttons.includes('건너뛰어요') && c0.tall && c0.wide,
      `${width}px 정류장 카드: 「다녀왔다」 옆에 「건너뛴다」가 있고 누르는 크기(44px)이며 화면을 넘지 않는다 (${c0.buttons.join(' · ')})`);
    await t.shot(page, `${width}-skip-카드`);

    await press(page, '건너뛰어요');
    const l1 = await list(page), s1 = await store(page);
    check(l1.goal === 'a2' && l1.todo === 'a2 a3 a4' && l1.fold === '건너뛴 곳 1곳' && l1.done[0]?.id === 'a1' && l1.done[0].head.startsWith('1 ·') && l1.done[0].sub.startsWith('건너뜀') && s1[0] === 'a1' && s1[1] === '',
      `${width}px 「건너뛴다」: 다음 갈 곳이 뒤로 넘어가고, 건너뛴 곳은 번호 그대로 접히며 다녀온 표시는 생기지 않는다 (다음 ${l1.goal} · "${l1.fold}" · "${l1.done[0]?.sub}" · 건너뜀 [${s1[0]}] 다녀옴 [${s1[1]}])`);

    await card(page, 'a2');
    await press(page, '다녀왔어요');
    const l2 = await list(page);
    check(l2.goal === 'a3' && l2.fold === '다녀온 곳 1곳 · 건너뛴 곳 1곳' && l2.done.map((r) => `${r.id}:${r.sub.split(' · ')[0]}`).join(' ') === 'a1:건너뜀 a2:다녀옴',
      `${width}px 다녀온 곳과 건너뛴 곳을 따로 센다 ("${l2.fold}" · ${l2.done.map((r) => `${r.id}:${r.sub.split(' · ')[0]}`).join(' ')})`);

    // 다시 열어도 남는다
    await open(page);
    const l3 = await list(page), c3 = await card(page, 'a1');
    check(l3.goal === 'a3' && l3.fold === '다녀온 곳 1곳 · 건너뛴 곳 1곳' && c3.tags.includes('건너뜀') && !c3.tags.includes('다녀옴') && c3.buttons.includes('다시 넣어요') && !c3.buttons.includes('건너뛰어요') && !c3.buttons.includes('다녀왔어요'),
      `${width}px 다시 열어도 남고, 건너뛴 곳의 카드는 「건너뜀」과 「다시 넣는다」만 보인다 (${c3.tags} · ${c3.buttons.join(' · ')})`);
    await t.shot(page, `${width}-skip-건너뜀`);

    // 일정·준비: 줄에 「건너뜀」이 적히고 옅다
    await cold(page, '#/trip');
    await page.locator('.trip-day .trip-row').first().waitFor();
    await page.locator('.trip-days [data-day="2027-01-06"]').click();
    const trip = await page.evaluate(() => [...document.querySelectorAll('.trip-day .trip-row[data-kind="stop"]')].map((li) => `${li.dataset.row}:${[...li.querySelectorAll('.tag')].map((x) => x.textContent).filter((x) => /다녀옴|건너뜀/.test(x)).join('')}${li.dataset.other ? '-' : ''}`).join(' '));
    check(trip === 'a1:건너뜀- a2:다녀옴 a3: a4:', `${width}px 「일정·준비」: 건너뛴 줄에 「건너뜀」이 적히고 옅다 (${trip})`);

    await open(page);
    await card(page, 'a1');
    await press(page, '다시 넣어요');
    const l4 = await list(page), s4 = await store(page);
    check(l4.goal === 'a1' && l4.todo === 'a1 a3 a4' && l4.fold === '다녀온 곳 1곳' && s4[0] === '' && s4[1] === 'a2',
      `${width}px 「다시 넣는다」: 다음 갈 곳으로 돌아오고 다녀온 표시는 그대로다 (다음 ${l4.goal} · "${l4.fold}")`);
    await context.close();
  }
});
