// 브라우저 시험: 파일을 넣은 뒤 무엇이 바뀌었는지 말하고, 다 바뀌거나 하나도 안 바뀌고, 꼴이 틀린 갈래를 말없이 빼지 않는다.
//   「일정과 챙길 것」(#/trip)과 「가기 전 준비」(#/prep/list) 두 길에서 본다. 저장이 꽉 찬 폰은 저장 칸을 정말로 가득 채워 만든다.
// 목록 · 일정 · 동선 · 사람은 지어낸 것이다(이 저장소는 공개다).
// 쓰는 법: node scripts/browser-tripwords.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<폴더>]

import { run } from './lib-browser.mjs';

const pack = (글, 이름 = '지어낸 목록') => ({ 이름, 묶음: [{ id: 'g1', 제목: '지어낸 묶음', 줄: [{ id: 'k1', 글 }] }] });
const PLAN = [{ id: 'd6', 날: '2027-01-06', 제목: '연습 첫날', 줄: [{ 때: '09:30', 글: '연습 모임' }] }];
const route = (글, extra = {}) => [{ 날: '2027-01-06', 줄: [{ id: 'a1', 때: '10:00', 글, 부스: '12345@LVCC_N', ...extra }] }];
const KEYS = ['stops', 'stopsPeople', 'stopsWho', 'prepList'];
const WAYS = [['일정과 챙길 것', '#/trip', '.trip-import input[type="file"]', '.trip-import [role="alert"]'], ['가기 전 준비', '#/prep/list', '.prep-import input[type="file"]', '.prep-import [role="alert"]']];

await run({ title: 'tripwords', timeout: 15000 }, async (t) => {
  const { check } = t;
  const until = async (ok, ms = 5000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await ok().catch(() => false)) return true; await new Promise((r) => setTimeout(r, 60)); } return false; };
  const file = (doc) => ({ name: '지어낸.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(doc)) });
  const raw = (page) => page.evaluate((keys) => JSON.stringify(keys.map((k) => localStorage.getItem(`ces2027.${k}.v1`))), KEYS);
  const open = async (page, hash) => { await page.goto('about:blank'); await page.goto(`${t.url}${hash}`); await page.locator('#view .page').first().waitFor(); };
  const seed = async (page, hash, values) => { await page.goto(t.url); await page.evaluate((v) => { for (const [k, x] of Object.entries(v)) localStorage.setItem(`ces2027.${k}.v1`, JSON.stringify(x)); }, values); await open(page, hash); };

  // 1. 「일정 파일 넣기」가 무엇을 바꿨는지 말한다
  for (const [name, doc, want] of [
    ['묶음이 든 파일', pack('연습 새 줄', '새 목록'), '내 목록(1개)으로 바꿨다.'],
    ['묶음과 동선', { ...pack('연습 새 줄', '새 목록'), 동선: route('연습 회사') }, '내 목록(1개)으로 바꿨다. 동선 1/6 (수) 1곳을 넣었다.'],
    ['일정만', { 일정: PLAN }, '일정 갈래를 넣었다. 챙길 것과 체크는 그대로다.'],
  ]) {
    const { page, context } = await t.phone({ hasTouch: true });
    await seed(page, '#/trip', { prepList: pack('연습 앞 줄') });
    const before = await raw(page);
    await page.locator(WAYS[0][2]).setInputFiles(file(doc));
    await until(async () => (await raw(page)) !== before);
    await page.waitForTimeout(400);
    const said = await page.evaluate(() => [...document.querySelectorAll('.trip-page [role="status"]')].filter((n) => n.checkVisibility() && /넣었다|바꿨다/.test(n.textContent)).map((n) => { const r = n.getBoundingClientRect(); return { text: n.textContent, seen: r.top >= 0 && r.bottom <= document.querySelector('.tabs').getBoundingClientRect().top }; }));
    check(said.length === 1 && said[0].text === want && said[0].seen, `일정과 챙길 것 · ${name}: 무엇이 바뀌었는지 스크롤 없이 보이는 한 줄로 말한다 (${said[0]?.text || '말이 없다'})`);
    await page.evaluate(() => { location.hash = '#/record'; });
    await page.locator('.trip-page').waitFor({ state: 'detached' });
    await page.evaluate(() => { location.hash = '#/trip'; });
    await page.locator('.trip-page').waitFor();
    check(!/갈래를 넣었다|으로 바꿨다/.test(await page.locator('.trip-page').innerText()), `일정과 챙길 것 · ${name}: 다른 화면에 갔다 오면 그 말은 없다`);
    await context.close();
  }

  // 2. 저장 칸이 꽉 찬 폰: 다 바뀌거나 하나도 안 바뀐다. 앞의 동선은 길고, 새 파일은 동선이 짧은 대신 사람과 목록이 길다.
  const people = Array.from({ length: 6 }, (_, i) => ({ id: `p${i}`, 이름: `연습 사람 ${i}` }));
  const heavy = { ...pack('연습 새 줄 '.repeat(40)), 사람: people, 동선: route('새 회사') };
  for (const [way, hash, input, alert] of WAYS) {
    for (const [name, values] of [
      ['넣어 둔 동선이 있다', { prepList: pack('앞 줄'), stops: route('연습 앞 회사 '.repeat(10)), stopsPeople: [], stopsWho: '' }],
      ['넣어 둔 동선이 없다', { prepList: pack('앞 줄') }],
    ]) {
      const { page, context } = await t.phone({ hasTouch: true });
      await seed(page, hash, values);
      const left = await page.evaluate((room) => { // 남은 자리가 room 글자만 되게 채운다
        const fits = (n) => { try { localStorage.setItem('fill', 'x'.repeat(n)); return true; } catch { return false; } };
        let lo = 0, hi = 12e6;
        while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (fits(mid)) lo = mid; else hi = mid; }
        localStorage.setItem('fill', 'x'.repeat(lo - room));
        return room;
      }, values.stops ? 110 : 520);
      const before = await raw(page);
      await page.locator(input).setInputFiles(file(heavy));
      const told = await until(async () => /저장하지 못했다/.test(await page.locator(alert).first().innerText()));
      const after = await raw(page);
      const changed = KEYS.filter((k, i) => JSON.parse(before)[i] !== JSON.parse(after)[i]);
      check(told && !changed.length, `${way} · 꽉 찬 폰(남은 자리 ${left}글자) · ${name}: 못 적었다고 말하고 하나도 바뀌지 않는다 (바뀐 칸: ${changed.join(' · ') || '없음'})`);
      await page.evaluate(() => localStorage.removeItem('fill'));
      await page.locator(input).setInputFiles(file(heavy));
      const all = await until(async () => { const v = JSON.parse(await raw(page)); return v[0]?.includes('새 회사') && v[1]?.includes('연습 사람 5') && v[3]?.includes('연습 새 줄'); });
      check(all, `${way} · ${name}: 자리가 나면 같은 파일이 모두 들어간다`);
      await context.close();
    }
    // 3. 동선과 같이 든 갈래의 꼴이 틀렸다: 동선만 넣고 넘어가지 않는다
    for (const [name, doc, word] of [['일정이 배열이 아니다', { 일정: PLAN[0], 동선: route('연습 회사') }, '일정'], ['말하기가 글이다', { 일정: PLAN, 말하기: '안녕', 동선: route('연습 회사') }, '말하기']]) {
      const { page, context } = await t.phone({ hasTouch: true });
      await seed(page, hash, { prepList: pack('앞 줄') });
      const before = await raw(page);
      await page.locator(input).setInputFiles(file(doc));
      await page.waitForTimeout(700);
      const says = await page.locator(alert).first().innerText().catch(() => '');
      check(says.includes(`"${word}"`) && (await raw(page)) === before, `${way} · 동선과 같이 든 ${name}: 어디가 틀렸는지 말하고 아무것도 바꾸지 않는다 (${says || '말이 없다'})`);
      await context.close();
    }
  }
});
