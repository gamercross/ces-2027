// 브라우저 시험: 첫 화면의 "회사 찾기" 목록(CES 공식 전시사 A–Z). 360 · 390px 폰 크기, 밝게.
// #129(앱 줄이기) 뒤: 따로 있던 전시사 목록 화면(#/list)의 거르기 · 글자 바로 가기 · 부스순은 없어져 그 검사는 뺐다.
//   같은 일(이름순 목록 · 더 보기 · 영어 · 한글 · 부스 번호로 찾기 · ☆ 고르기 · 줄을 누르면 지도 · 뒤로)은 첫 화면에서 본다.
// 쓰는 법: node scripts/browser-list.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<폴더>]  (틀: scripts/lib-browser.mjs)

import { run } from './lib-browser.mjs';

await run({ title: 'list' }, async (t) => {
  const check = t.check;
  const data = await t.json('data/exhibitors.json');
  const total = data.ex.length;
  const { page, context } = await t.phone({ width: 360, height: 740, hasTouch: true });
  await context.addInitScript(() => {
    if (location.protocol === 'about:' || sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('ces2027.theme.v1', JSON.stringify('light'));
  });
  const rows = () => page.locator('.fc-choose .fc-row');
  const names = () => page.locator('.fc-choose .fc-name').allInnerTexts();
  const said = () => page.locator('.fc-choose p[role="status"]').innerText();
  const input = () => page.locator('.fc-input');
  const noOverflow = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  const smallTaps = () => page.evaluate(() => [...document.querySelectorAll('.fc-page button, .fc-page a')].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && !b.disabled && (r.height < 43.5 || r.width < 43.5); }).map((b) => b.textContent.trim()).slice(0, 5));
  const cold = async () => { await page.goto('about:blank'); await page.goto(`${t.url}#/find`); await rows().first().waitFor(); await page.waitForTimeout(300); };

  for (const w of [360, 390]) {
    await page.setViewportSize({ width: w, height: 740 });
    await cold();
    // 1. 처음: 몇 곳 · 이름순 · 40곳만 · 받은 날짜
    const foot = await page.locator('.fc-choose > p.note').last().innerText();
    check((await said()) === `전체 ${total}곳 · 이름순` && /\d{4}-\d\d-\d\d 받음/.test(foot), `${w}px 목록: "${await said()}"이고 아래에 받은 날짜가 있다`);
    check((await rows().count()) === 40, `${w}px 처음에는 40줄만 그린다 (${total}곳을 한 번에 그리지 않는다)`);
    check(await noOverflow(), `${w}px 옆으로 밀리지 않는다`);
    const small = await smallTaps();
    check(small.length === 0, `${w}px 누르는 곳은 모두 44px 이상 (작은 것: ${small.join(', ') || '없음'})`);
    await t.shot(page, `170-list-${w}`);

    // 2. 더 보기
    await page.locator('.fc-more-btn').click();
    check((await rows().count()) === 80, `${w}px "더 보기"를 누르면 40줄이 더 붙는다`);

    // 3. 찾기: 영어 · 한글 · 부스 번호 · 없는 말
    await input().fill('samsung');
    await page.waitForTimeout(250);
    const sam = await names();
    check(sam.length > 0 && sam.every((n) => /samsung/i.test(n)), `${w}px "samsung"으로 찾으면 그 이름만 (${sam.length}곳)`);
    await input().fill('삼성');
    await page.waitForFunction(() => [...document.querySelectorAll('.fc-choose .fc-name')].some((x) => /samsung/i.test(x.textContent)));
    check(true, `${w}px 한글 "삼성"도 찾는다 (한글 별칭 색인)`);
    await input().fill('14731');
    await page.waitForTimeout(300);
    check((await names()).includes('1NCE'), `${w}px 부스 번호 "14731"로 찾으면 1NCE가 나온다`);
    await input().fill('zzzzqqq');
    await page.waitForTimeout(250);
    check((await rows().count()) === 0 && /맞는 회사가 없어요/.test(await said()), `${w}px 맞는 것이 없으면 그렇게 말한다`);
    await page.locator('.fc-clear').click();
    await page.waitForTimeout(250);
    check((await input().inputValue()) === '' && (await rows().count()) === 40, `${w}px "찾는 말 지우기"로 전체 목록이 돌아온다`);

    // 4. ☆ 고르기 → 폰에 남고 "내가 고른 회사"에 든다
    const first = (await names())[0];
    const star = rows().first().locator('.fc-star');
    await star.click();
    const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('ces2027.interests.v1') || '[]').length);
    check((await star.getAttribute('aria-pressed')) === 'true' && kept === 1 && (await page.locator('.fc-group .fc-name').allInnerTexts()).join() === first, `${w}px 줄의 ☆을 누르면 폰에 남고 위의 "내가 고른 회사"에 든다 (${first})`);
    // 위 묶음의 ★을 끄면 폰에서는 바로 빠지고, 줄은 되돌릴 수 있게 그 자리에 남는다. 다시 열면 없다.
    const top = page.locator('.fc-group .fc-star');
    await top.click();
    const left = await page.evaluate(() => JSON.parse(localStorage.getItem('ces2027.interests.v1') || '[]').length);
    const off = await top.getAttribute('aria-pressed');
    await cold();
    check(left === 0 && off === 'false' && (await page.locator('.fc-group').count()) === 0, `${w}px 위에서 ★을 다시 누르면 폰에서 빠지고, 다시 열면 "내가 고른 회사"에 없다`);

    // 5. 줄을 누르면 지도에서 카드, 뒤로면 찾던 글자가 그대로
    await input().fill('samsung');
    await page.waitForTimeout(300);
    const name = (await names())[0];
    await rows().first().locator('.fc-go').click();
    await page.locator('.sheet .card h2').waitFor();
    check((await page.locator('.sheet .card h2').innerText()) === name, `${w}px 줄을 누르면 지도에서 그 회사 카드가 열린다 (${name})`);
    await page.locator('#back').click();
    await rows().first().waitFor();
    await page.waitForTimeout(300);
    check((await input().inputValue()) === 'samsung' && (await names())[0] === name, `${w}px 뒤로 오면 찾던 글자와 결과가 남는다`);
  }

  // 6. 가장 큰 글자(150%)에서도 넘치지 않는다
  await page.setViewportSize({ width: 360, height: 740 });
  await page.evaluate(() => localStorage.setItem('ces2027.text.v1', JSON.stringify(4)));
  await cold();
  const clipped = await page.evaluate(() => [...document.querySelectorAll('.fc-page .btn, .fc-page .fc-star, .fc-page .fc-route-btn, .fc-page .fc-name')].filter((b) => b.getBoundingClientRect().width > 0 && b.scrollWidth > b.clientWidth + 1 && getComputedStyle(b).display !== 'inline' && getComputedStyle(b).textOverflow !== 'ellipsis').map((b) => b.textContent.trim()).slice(0, 5));
  check((await noOverflow()) && clipped.length === 0, `가장 큰 글자에서도 옆으로 밀리지 않고 글자가 잘리지 않는다 (잘린 것: ${clipped.join(', ') || '없음'})`);
});
