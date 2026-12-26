// 브라우저 시험: 회사 이름이 드는 길 (2026-12-05, 장부 224에서 시작): 첫 화면에서 회사를 찾아 지도 카드를 열고 ☆ 고르기까지, 카드의 비공식 한 줄.
// 390px 폰 크기, 밝게 · 어둡게. 마지막에 인터넷을 끊고 같은 길이 열리는지 본다.
// #129(앱 줄이기) 뒤: 전시사 목록 화면의 거르기 · 자주 찾는 회사, 카드의 "보내기", 설정의 "달력으로"(.ics)는 없어져 그 검사는 뺐다.
// 쓰는 법: node scripts/browser-company.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<폴더>]  (틀: scripts/lib-browser.mjs)

import { run } from './lib-browser.mjs';

await run({ title: 'company' }, async (t) => {
  const check = t.check;
  const data = await t.json('data/exhibitors.json');
  const target = data.ex.find((r) => r[1] === 'ITZAL AI');
  if (!target?.[7]?.[0]) throw new Error('시험에 쓸 회사(ITZAL AI)를 자료에서 못 찾았다.');
  const [booth] = target[7][0].split('@');

  for (const theme of ['light', 'dark']) {
    const ko = theme === 'light' ? '밝게' : '어둡게';
    const { page, context } = await t.phone({ hasTouch: true, colorScheme: theme });
    await context.addInitScript((th) => {
      if (location.protocol === 'about:' || sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem('ces2027.theme.v1', JSON.stringify(th));
      localStorage.setItem('ces2027.mapHint.v1', '1');
      localStorage.setItem('ces2027.mapRough.v1', '1');
    }, theme);
    const cold = async (hash, wait) => { await page.goto('about:blank'); await page.goto(`${t.url}${hash}`); await page.locator(wait).first().waitFor(); await page.waitForTimeout(300); };

    async function path(label) {
      const tag = `${ko} · ${label}`;
      await cold('#/find', '.fc-row');
      await page.locator('.fc-input').fill('ITZAL');
      const row = page.locator('.fc-choose .fc-row', { hasText: 'ITZAL AI' });
      await row.waitFor();
      check((await row.count()) === 1 && (await row.innerText()).includes(booth), `${tag} · 첫 화면 찾기 칸에 "ITZAL"을 넣으면 ITZAL AI 줄에 부스 ${booth}이 보인다`);
      await row.locator('.fc-go').click();
      await page.locator('.sheet .card h2', { hasText: 'ITZAL AI' }).waitFor();
      await page.waitForTimeout(900);
      const src = await page.locator('.sheet .card .card-src').innerText();
      check(/비공식 앱 · 공식 정보는 CES에서 확인/.test(src) && src.includes(data.v || '2026-'), `${tag} · 줄을 누르면 지도 카드가 열리고 맨 아래에 비공식 한 줄과 받은 날짜 (${src})`);
      const link = await page.locator('.sheet .card a', { hasText: '공식 링크' }).getAttribute('href');
      check(/^https:\/\/exhibitors\.ces\.tech\//.test(link || ''), `${tag} · 카드의 "공식 링크"는 CES 공식 전시사 주소다 (${(link || '').slice(0, 60)})`);
      const wide = await page.evaluate(() => document.documentElement.scrollWidth);
      check(wide <= 390, `${tag} · 회사 카드가 390px 밖으로 넘치지 않는다 (${wide}px)`);
      if (label === '켜짐') await t.shot(page, `99c-회사-카드-${ko}`);
      await page.getByRole('button', { name: '☆ 고르기' }).click();
      check((await page.getByRole('button', { name: '★ 고름 · 빼기' }).count()) === 1, `${tag} · "☆ 고르기"를 누르면 "★ 고름 · 빼기"가 된다`);
      await cold('#/find', '.fc-group');
      const mine = await page.locator('.fc-group .fc-name').allInnerTexts();
      check(mine.join() === 'ITZAL AI' && (await page.locator('h1').innerText()) === '내가 고른 회사 1곳', `${tag} · 첫 화면의 "내가 고른 회사 1곳"에 ITZAL AI가 있다`);
      if (label === '켜짐') await t.shot(page, `99a-고른회사-${ko}`);
      // 다음 바퀴가 같은 자리에서 시작하게 뺀다.
      await page.locator('.fc-group .fc-star').click();
      check((await page.evaluate(() => JSON.parse(localStorage.getItem('ces2027.interests.v1') || '[]').length)) === 0, `${tag} · ★을 다시 누르면 빠진다`);
    }

    await path('켜짐');
    if (theme === 'light') {
      // 앱이 다 담길 때까지 기다린 뒤 인터넷을 끊는다.
      await cold('#/find', '.fc-row');
      await page.waitForFunction(() => /다 담았어요/.test(document.body.innerText) && !!navigator.serviceWorker?.controller, null, { timeout: 90000 });
      t.net.up = false;
      await path('끊김');
      t.net.up = true;
    }
    await context.close();
  }
});
