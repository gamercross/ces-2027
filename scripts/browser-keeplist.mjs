// 브라우저 시험: 「묶음」이 없는 파일(일정만 · 동선만 · 둘 다)을 넣어도 폰의 챙길 것 목록 · 체크 · 내가 더한 줄이 그대로다.
//   「일정과 챙길 것」(#/trip)의 「일정 파일 넣기」와 「가기 전 준비」(#/prep/list)의 「내 목록 넣기」 두 길에서 본다.
// 목록 · 일정 · 동선은 지어낸 것이다(이 저장소는 공개다).
// 쓰는 법: node scripts/browser-keeplist.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<폴더>]

import { run } from './lib-browser.mjs';

const MINE = { 이름: '지어낸 목록', 판: 'v1', 묶음: [{ id: 'g1', 제목: '지어낸 묶음', 줄: [{ id: 'k1', 글: '연습 여권' }, { id: 'k2', 글: '연습 어댑터' }, { id: 'k3', 글: '연습 신발' }] }],
  일정: [{ id: 'old', 날: '2027-01-06', 제목: '앞 일정', 줄: [{ 때: '08:00', 글: '연습 앞 일정' }] }], 말하기: [{ id: 's1', 제목: '연습 인사', 줄: [{ 글: 'Hello.' }] }] };
const DONE = { k1: true, k2: true }, EXTRA = [{ id: 'mine-1', 글: '연습 내 줄' }];
const PLAN = [{ id: 'd6', 날: '2027-01-06', 제목: '연습 첫날', 줄: [{ 때: '09:30', 글: '연습 모임' }] }];
const ROUTE = [{ 날: '2027-01-06', 줄: [{ id: 'a1', 때: '10:00', 글: '연습 회사 가', 부스: '12345@LVCC_N' }] }];
const FILES = [['일정만', { 일정: PLAN }], ['동선만', { 동선: ROUTE }], ['일정과 동선', { 일정: PLAN, 동선: ROUTE }]];

await run({ title: 'keeplist', timeout: 15000 }, async (t) => {
  const { check } = t;
  const until = async (ok, ms = 6000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await ok().catch(() => false)) return true; await new Promise((r) => setTimeout(r, 60)); } return false; };
  const file = (doc) => ({ name: '지어낸.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(doc)) });
  const kept = (page) => page.evaluate(() => Object.fromEntries(['prepList', 'prepDone', 'prepExtra', 'stops'].map((k) => [k, JSON.parse(localStorage.getItem(`ces2027.${k}.v1`))])));
  const open = async (page, hash) => { await page.goto('about:blank'); await page.goto(`${t.url}${hash}`); await page.locator('#view .page').first().waitFor(); };

  for (const [way, hash, input] of [['일정과 챙길 것', '#/trip', '.trip-import input[type="file"]'], ['가기 전 준비', '#/prep/list', '.prep-import input[type="file"]']]) {
    for (const [name, doc] of FILES) {
      const { page, context } = await t.phone({ hasTouch: true });
      await page.goto(t.url);
      await page.evaluate((v) => { for (const [k, x] of Object.entries(v)) localStorage.setItem(`ces2027.${k}.v1`, JSON.stringify(x)); }, { prepList: MINE, prepDone: DONE, prepExtra: EXTRA });
      await open(page, hash);
      const before = JSON.stringify(await kept(page));
      await page.locator(input).setInputFiles(file(doc));
      await until(async () => JSON.stringify(await kept(page)) !== before);
      await page.waitForTimeout(300);
      const said = hash === '#/prep/list' ? (await page.locator('.prep-foot p.note[role="status"]').first().textContent()).trim() : '';
      const s = await kept(page);
      check(JSON.stringify(s.prepList.묶음) === JSON.stringify(MINE.묶음) && s.prepList.이름 === MINE.이름 && JSON.stringify(s.prepList.말하기) === JSON.stringify(MINE.말하기) && JSON.stringify(s.prepDone) === JSON.stringify(DONE) && JSON.stringify(s.prepExtra) === JSON.stringify(EXTRA),
        `${way} · ${name}: 폰의 챙길 것 · 체크 · 내가 더한 줄 · 말하기가 그대로다 (${s.prepList.묶음.flatMap((g) => g.줄).length}줄 · 체크 ${Object.keys(s.prepDone).length})`);
      check(s.prepList.일정?.[0]?.제목 === (doc.일정 ? '연습 첫날' : '앞 일정') && s.prepList.일정.length === 1 && (doc.동선 ? s.stops?.[0]?.줄[0].id === 'a1' : s.stops === null),
        `${way} · ${name}: 파일에 든 것만 바뀐다 (일정 "${s.prepList.일정?.[0]?.제목}" · 동선 ${s.stops ? `${s.stops[0].줄.length}곳` : '그대로'})`);
      await open(page, '#/trip');
      await page.locator('.trip-days [data-day="2027-01-06"]').click();
      const seen = await page.evaluate(() => ({ day: document.querySelector('.trip-day').textContent, open: [...document.querySelectorAll('.trip-pack .prep-group .prep-item')].length, done: document.querySelector('.trip-done summary')?.textContent }));
      check(seen.day.includes(doc.일정 ? '연습 모임' : '연습 앞 일정') && (!doc.동선 || seen.day.includes('연습 회사 가')) && seen.open === 2 && seen.done === '챙긴 것 2개', `${way} · ${name}: 화면에도 넣은 것이 서고 챙길 것은 2개 남음 · 챙긴 것 2개다 (${seen.open} · ${seen.done})`);
      if (said) check(!/바꿨어요/.test(said) && (!doc.일정 || /일정/.test(said)) && (!doc.동선 || /동선/.test(said)), `${way} · ${name}: 목록을 바꿨다고 말하지 않고 넣은 것을 말한다 ("${said}")`);
      await context.close();
    }
  }
  // 내 목록이 없는 폰: 기본 목록 그대로이고 체크도 남는다
  const { page, context } = await t.phone({ hasTouch: true });
  await open(page, '#/trip');
  const rows = await page.locator('.trip-pack .prep-group .prep-item').count();
  await page.locator('.trip-pack .prep-cb').first().click();
  await page.locator('.trip-import input[type="file"]').setInputFiles(file({ 일정: PLAN }));
  await page.getByText('연습 모임').first().waitFor();
  check((await page.locator('.trip-pack .prep-group .prep-item').count()) === rows - 1 && (await page.locator('.trip-done summary').textContent()) === '챙긴 것 1개', `내 목록이 없는 폰에 일정만 넣어도 기본 목록 ${rows}줄과 체크가 그대로다`);
  await context.close();
});
