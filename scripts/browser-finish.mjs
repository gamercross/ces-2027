// 브라우저 시험: 마무리(11/22 · 11/23)에서 지금도 남은 것. 360px 폰 크기, 글자 기본 · 가장 크게.
//   ① 지도의 "이 날 보기"(#/map/day/1: 전에 날짜를 정해 둔 폰) ② 회사 카드의 부스 자리마다 한 줄(부스 둘 · 부스가 많은 회사 · 부스 하나)
// #129(앱 줄이기) 뒤: 갈 곳의 날짜 넘기기 · 갈 곳 카드 · 세션 일정 · 카드의 "이 회사 강연" · 설정의 "이 폰의 내 자료 지우기"는 없어져 그 검사는 뺐다.
// 쓰는 법: node scripts/browser-finish.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<폴더>]  (틀: scripts/lib-browser.mjs)

import { run } from './lib-browser.mjs';

await run({ title: 'finish' }, async (t) => {
  const check = t.check;
  const W = 360;
  const ex = (await t.json('data/exhibitors.json')).ex;
  const abbott = ex.find((r) => r[1] === 'Abbott');
  const big = ex.find((r) => r[7].length >= 6 && r[7].every((b) => /LVCC/.test(b)));
  const one = ex.filter((r) => r[7].length === 1 && /@LVCC_N$/.test(r[7][0]));
  if (!abbott || abbott[7].length !== 2 || !big || one.length < 4) throw new Error('시험에 쓸 회사(부스 둘 · 많은 곳 · 하나)를 자료에서 못 찾았다.');
  const interests = [abbott, one[0], one[1], one[2]].map((r, i) => ({ id: r[0], day: [1, 1, 2, 0][i] }));

  const { page } = await t.phone({ width: W, height: 740, hasTouch: true, route: false });
  const open = async (hash, text = 0) => {
    await page.goto('about:blank');
    await page.goto(`${t.url}#/card`);
    await page.evaluate(([it, size]) => {
      localStorage.clear(); sessionStorage.clear();
      localStorage.setItem('ces2027.profile.v1', JSON.stringify({ nick: '시험', tag: 'stu', line: '로봇과 AI를 보러 간다' }));
      localStorage.setItem('ces2027.interests.v1', JSON.stringify(it));
      if (size) localStorage.setItem('ces2027.text.v1', JSON.stringify(size));
    }, [interests, text]);
    await page.goto('about:blank');
    await page.goto(`${t.url}${hash}`);
    await page.locator(hash.startsWith('#/map/at/') ? '.sheet .card h2' : 'svg.map').first().waitFor();
    await page.waitForTimeout(1500);
  };
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  const smallTaps = () => page.evaluate(() => [...document.querySelectorAll('.card a, .card button')].filter((n) => { const r = n.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (r.height < 43.5 || r.width < 43.5) && !n.classList.contains('linkish'); }).map((n) => `${n.tagName} ${n.textContent.slice(0, 20)}`));
  const booths = () => page.evaluate(() => [...document.querySelectorAll('.card-booths button.pick-row')].map((b) => ({ t: b.textContent, cur: b.getAttribute('aria-current') })));

  // ① 지도의 "이 날 보기" (1/6 = 1번)
  await open('#/map/day/1');
  const bar = await page.evaluate(() => document.querySelector('.daybar')?.textContent || '');
  check(/1\/6 갈 곳 2곳만 보는 중/.test(bar) && /모두 보기/.test(bar), `지도: "이 날 보기"에서 1/6에 정해 둔 2곳만 본다 (${bar})`);
  check((await overflow()) <= 0, '지도(이 날 보기): 가로 넘침 없음');
  await t.shot(page, '142-finish-map-day');

  // ② 부스 둘인 회사
  await open(`#/map/at/${encodeURIComponent(abbott[0])}`);
  const two = await booths();
  const stray = await page.evaluate(() => /null|undefined/.test(document.querySelector('.card').textContent));
  check(!stray && two.length === 2 && two.filter((b) => b.cur === 'true').length === 1, `회사 카드(Abbott): 부스 둘이 한 줄씩 보이고 하나는 "지금 보는 곳", "null" 글자가 없다 (${JSON.stringify(two)})`);
  await t.shot(page, '144-finish-map-card-booths');
  const other = two.find((b) => b.cur !== 'true').t;
  await page.locator('.card-booths button.pick-row:not([aria-current="true"])').click();
  await page.waitForTimeout(900);
  const after = await booths();
  check(after.find((b) => b.cur === 'true')?.t.startsWith(other.replace(/지금 보는 곳$/, '').trim()), `둘째 부스 줄을 누르면 "지금 보는 곳"이 그 줄로 옮겨 간다 (${JSON.stringify(after)})`);
  const small = await smallTaps();
  check(small.length === 0, `회사 카드: 누르는 것이 모두 44px 이상 ${small.join(', ')}`);

  // 부스 하나
  await open(`#/map/at/${encodeURIComponent(one[0][0])}`);
  const single = await page.evaluate(() => ({ lines: document.querySelectorAll('.card-booths').length, where: document.querySelector('.card-where')?.textContent }));
  check(single.lines === 0 && /부스/.test(single.where || ''), `부스 하나인 회사는 부스가 한 줄로 보인다 (${single.where})`);

  // 부스가 많은 회사
  await open(`#/map/at/${encodeURIComponent(big[0])}`);
  const many = await page.evaluate(() => ({ lines: document.querySelectorAll('.card-booths .pick-row').length, more: document.querySelector('.card-booths .linkish')?.textContent, label: document.querySelector('.card-booths .label')?.textContent }));
  check(many.lines >= 4 && many.lines < big[7].length && /나머지 \d+곳 보기/.test(many.more || '') && many.label === `부스 ${big[7].length}곳`, `부스 많은 회사(${big[7].length}곳): 앞의 몇 곳만 먼저 보이고 "나머지 보기"가 있다 (${JSON.stringify(many)})`);
  await t.shot(page, '145-finish-map-card-many-booths');
  check((await overflow()) <= 0, '회사 카드: 가로 넘침 없음');

  // 글자 가장 크게
  await open(`#/map/at/${encodeURIComponent(abbott[0])}`, 4);
  const t4 = await page.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, lines: [...document.querySelectorAll('.card .pick-row')].every((n) => n.scrollWidth <= n.clientWidth + 1) }));
  check(t4.over <= 0 && t4.lines, `글자 가장 크게: 회사 카드에 가로 넘침 · 줄 안 잘림 없음 (${JSON.stringify(t4)})`);
  await t.shot(page, '148-finish-text4-map-card');
});
