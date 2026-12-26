// 브라우저 시험: 통역 판(#/interpret, R84). 두 번 안에 닿고, 고른 말대로 열리는 주소와 복사한 글이 맞고, 인터넷이 없으면 번역 앱 안내가 보인다.
// claude.ai로는 아무것도 보내지 않는다: 그 주소의 요청은 여기서 붙잡아 빈 쪽을 돌려준다.
// 쓰는 법: node scripts/browser-interpret.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<폴더>]  (틀: scripts/lib-browser.mjs)

import { run } from './lib-browser.mjs';

// 기대 글은 화면 코드에서 가져오지 않고 여기에 그대로 적는다.
const WANT = {
  영어: '영어로 말하는 사람과 이야기하게 실시간 통역을 열어 줘. 나는 한국어로 말하고, 상대는 영어로 말해.',
  스페인어: '스페인어로 말하는 사람과 이야기하게 실시간 통역을 열어 줘. 나는 한국어로 말하고, 상대는 스페인어로 말해.',
  프랑스어: '프랑스어로 말하는 사람과 이야기하게 실시간 통역을 열어 줘. 나는 한국어로 말하고, 상대는 프랑스어로 말해.',
  '다른 말': '다른 말을 쓰는 사람과 이야기하게 실시간 통역을 열어 줘. 나는 한국어로 말해. 상대의 말은 카드에서 내가 고를게.',
};
const WEAK = '인터넷이 안 되면 아이폰 「번역」 앱 → 대화를 써요.';
const NOT_OPEN = '앱이 안 열리거나 글 칸이 비면 클로드 앱을 직접 열어 새 채팅에 붙여 넣어요.';

await run({ title: 'interpret' }, async (t) => {
  const check = t.check;
  const URL0 = t.url;
  // clipboard: 'keep'은 적힌 글을 받아 두고, 'refuse'는 거절하고, 'none'은 복사 기능이 아예 없다.
  const open = async ({ clipboard = 'keep', ...rest } = {}) => {
    const sent = [];
    const errors = [];
    const made = await t.phone({
      ...rest,
      init: (mode) => {
        window.__clip = null;
        const value = mode === 'none' ? undefined : { writeText: (text) => (mode === 'refuse' ? Promise.reject(new Error('막힘')) : (window.__clip = text, Promise.resolve())) };
        Object.defineProperty(Navigator.prototype, 'clipboard', { get: () => value, configurable: true });
      },
      initArg: clipboard,
    });
    await made.context.route(/^https:\/\/claude\.ai\//, (route) => { sent.push(route.request().url()); return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: '<!doctype html><title>붙잡음</title>' }); });
    made.page.on('console', (m) => { if (m.type() === 'error' && !t.left(m.text())) errors.push(m.text()); });
    return { ...made, sent, errors };
  };
  const panel = (page) => page.locator('.interpret-page');
  const tap = async (ctx) => {
    const popup = ctx.context.waitForEvent('page');
    await ctx.page.getByRole('link', { name: '클로드 열기' }).click();
    const other = await popup;
    await other.waitForLoadState();
    await other.close();
  };

  // 1. 어디서든 두 번: 지도 · 명함 · 내 기록 탭에서 "내 기록" → "통역"
  const ctx = await open();
  const { page } = ctx;
  for (const from of ['#/find', '#/map', '#/trip', '#/card', '#/record/new']) {
    await page.goto(`${URL0}${from}`);
    await page.locator('#view > :not(.wait)').first().waitFor();
    await page.locator('.tabs a[data-tab="record"]').click();
    await page.getByRole('link', { name: '통역 · 말로 이야기하기' }).click();
    await panel(page).waitFor();
    check(await page.evaluate(() => location.hash === '#/interpret'), `${from}에서 두 번 눌러 통역 판에 닿는다`);
  }
  check((await page.locator('.tabs a[aria-current="page"]').getAttribute('data-tab')) === 'record' && (await page.locator('#back').isVisible()), '통역 판은 내 기록 탭 아래이고 "뒤로"가 있다');
  check((await page.getByRole('button', { name: '영어', exact: true }).getAttribute('aria-pressed')) === 'true' && (await page.locator('.interpret-page [aria-pressed="true"]').count()) === 1, '처음에는 영어가 골라져 있다');

  // 2. 판의 크기: 390에서 옆으로 밀리지 않고, 누르는 곳 44px 이상, "클로드 열기"는 굴리지 않고 보인다
  const size = () => page.evaluate(() => ({
    wide: document.documentElement.scrollWidth,
    small: [...document.querySelectorAll('.interpret-page :is(a, button)')].filter((n) => n.checkVisibility()).filter((n) => { const r = n.getBoundingClientRect(); return r.width < 44 || r.height < 44; }).map((n) => n.textContent),
    open: document.querySelector('.interpret-page a').getBoundingClientRect().bottom,
    tabs: document.querySelector('.tabs').getBoundingClientRect().top,
  }));
  const s = await size();
  check(s.wide <= 390 && !s.small.length && s.open <= s.tabs, `390에서 옆으로 안 밀리고 누르는 곳 44px 이상, "클로드 열기"가 첫 화면에 있다 (${JSON.stringify(s)})`);
  await t.shot(page, 'interpret-panel');

  check((await page.locator('.interpret-page .head .note').textContent()).startsWith('클로드를 열어 실시간 통역을 시작해요.'), '머리 글은 본 만큼만 말한다("클로드를 열어 … 시작한다")');

  // 2-1. 인터넷이 안 될 때 쓸 "번역 앱" 줄: "클로드 열기"보다 위에 하나만, 누르기 전후 모두 첫 화면에 (사파리의 위아래 막대가 있는 390x664에서도)
  const first = () => page.evaluate((weak) => {
    const lines = [...document.querySelectorAll('.interpret-page p')].filter((n) => n.textContent === weak);
    const tabs = document.querySelector('.tabs').getBoundingClientRect().top;
    const status = document.querySelector('.interpret-page [role="status"]');
    const bottom = (n) => (n ? Math.round(n.getBoundingClientRect().bottom) : null);
    return { count: lines.length, above: !!lines[0] && bottom(lines[0]) <= document.querySelector('.interpret-page a').getBoundingClientRect().top, line: bottom(lines[0]), status: bottom(status), open: bottom(document.querySelector('.interpret-page a')), tabs: Math.round(tabs), said: status.textContent };
  }, WEAK);
  const fitsFirst = (v) => v.count === 1 && v.above && v.line <= v.tabs && v.open <= v.tabs;
  for (const height of [844, 664]) {
    await page.setViewportSize({ width: 390, height });
    const v = await first();
    check(fitsFirst(v), `390x${height} 누르기 전: "번역 앱" 줄이 "클로드 열기" 위에 하나만, 첫 화면에 있다 (${JSON.stringify({ ...v, said: undefined })})`);
  }
  // 2-2. 누른 뒤: 앱이 안 열릴 때 할 일이 누른 자리에 보인다
  await tap(ctx);
  for (const height of [844, 664]) {
    await page.setViewportSize({ width: 390, height });
    const v = await first();
    check(v.said === `시킬 말을 복사했어요. ${NOT_OPEN}` && v.status <= v.tabs, `390x${height} 누른 뒤: 앱이 안 열릴 때 할 일이 첫 화면에 보인다 (${v.said})`);
    check(fitsFirst(v), `390x${height} 누른 뒤에도 단추와 "번역 앱" 줄이 첫 화면에 있다 (${JSON.stringify({ ...v, said: undefined })})`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  // 2-3. 카드의 내 말이 한국어인지 먼저 확인시킨다
  const steps = await page.locator('.it-steps li').allTextContents();
  check(steps[1] === '카드의 내 말이 한국어인지 먼저 보고, 상대 말을 확인해요. 다르면 눌러 바꿔요.' && steps[2] === '「시작」을 눌러요.', `「시작」 앞에서 카드의 내 말이 한국어인지 확인시킨다 (${steps[1]})`);

  // 3. 말 네 가지: 열리는 주소와 복사한 글
  for (const [name, line] of Object.entries(WANT)) {
    await page.getByRole('button', { name, exact: true }).click();
    const before = ctx.sent.length;
    await page.evaluate(() => { window.__clip = null; });
    await tap(ctx);
    const got = new URL(ctx.sent[before] || 'about:blank');
    const clip = await page.evaluate(() => window.__clip);
    check(got.origin === 'https://claude.ai' && got.pathname === '/new' && got.hash === '' && [...got.searchParams.keys()].join() === 'q' && got.searchParams.get('q') === line, `${name}: claude.ai/new?q=<시킬 말>이 열린다 (# 없음)`);
    check(clip === line && (await page.locator('.it-line').textContent()) === line, `${name}: 복사한 글 · 화면의 시킬 말이 주소의 글과 같다`);
  }
  check((await page.locator('.interpret-page [role="status"]').textContent()).startsWith('시킬 말을 복사했어요'), '누른 뒤 복사했다고 알리고, 비어 있으면 붙여 넣으라고 한다');
  check(await page.evaluate(() => location.hash === '#/interpret') && (await page.getByRole('button', { name: '다른 말' }).getAttribute('aria-pressed')) === 'true', '클로드를 연 뒤 앱은 그 판 · 고른 말 그대로다');

  // 3-1. 고른 말은 폰에 남는다: 새로 열어도 그 말, 알 수 없는 값이면 영어
  const pressed = () => page.evaluate(() => ({ seg: document.querySelector('.interpret-page [aria-pressed="true"]')?.textContent, line: document.querySelector('.it-line')?.textContent }));
  await page.getByRole('button', { name: '스페인어', exact: true }).click();
  // 한 번 열어 둔 폰처럼: 이 판을 본 적이 있다고 적어 둔다(안 적으면 index.html이 새 판인 줄 알고 스스로 한 번 더 열어 시험의 새로 고침과 겹친다).
  await page.evaluate(async () => localStorage.setItem('ces2027.boot.v1', `ces2027-${(await (await fetch('version.json')).json()).v}`));
  await page.reload();
  await panel(page).waitFor();
  let kept = await pressed();
  check(kept.seg === '스페인어' && kept.line === WANT['스페인어'], `스페인어를 고르고 새로 열어도 스페인어다 (${kept.seg})`);
  await page.evaluate(() => localStorage.setItem('ces2027.interpretLang.v1', JSON.stringify('없는말')));
  await page.reload();
  await panel(page).waitFor();
  kept = await pressed();
  check(kept.seg === '영어' && kept.line === WANT['영어'], `폰에 알 수 없는 값이 있으면 영어다 (${kept.seg})`);
  await page.getByRole('button', { name: '다른 말', exact: true }).click();

  // 4. 상대에게 알리기: 크게 띄우기 + 읽어 주기
  await page.getByRole('button', { name: '크게 띄우기 · 읽어 주기' }).click();
  const big = page.getByRole('dialog', { name: '크게 보기' });
  check((await big.locator('.big-en').textContent()) === 'AI is translating for us, and our conversation is saved as text.' && (await big.getByRole('button', { name: '읽어 주기' }).count()) === 1, '영어 한 문장이 크게 뜨고 "읽어 주기"가 있다');
  await big.getByRole('button', { name: '닫기' }).click();

  // 5. 글자 가장 크게 · 360 폭에서도 옆으로 안 밀리고 네 가지가 다 눌린다
  await page.setViewportSize({ width: 360, height: 740 });
  await page.evaluate(() => { document.documentElement.dataset.text = '4'; });
  const huge = await size();
  const all = await page.evaluate(() => [...document.querySelectorAll('.interpret-page .seg')].every((n) => { const r = n.getBoundingClientRect(); return r.left >= 0 && r.right <= 360; }));
  check(huge.wide <= 360 && !huge.small.length && all, `360 · 가장 큰 글자에서도 말 네 가지가 다 화면 안에 있다 (${JSON.stringify(huge)})`);
  await page.evaluate(() => { delete document.documentElement.dataset.text; });
  await page.setViewportSize({ width: 390, height: 844 });

  // 6. 인터넷이 끊기면: "클로드 열기" 대신 번역 앱 안내. 다시 이어지면 돌아온다
  const off = async () => ({
    claude: await page.getByRole('link', { name: '클로드 열기' }).isVisible(),
    apple: (await page.getByText('아이폰 「번역」 앱 → 대화를 써요').filter({ visible: true }).count()) === 1,
    big: await page.locator('.it-off').isVisible(),
  });
  check(!(await off()).big && (await off()).apple, '인터넷이 있을 때도 번역 앱 한 줄이 보이고, 끊김 안내는 숨는다');
  await ctx.context.setOffline(true);
  await page.waitForFunction(() => document.documentElement.hasAttribute('data-offline'));
  let now = await off();
  check(!now.claude && now.apple && now.big, '끊기면 "클로드 열기"는 없고 아이폰 「번역」 → 대화 안내가 보인다');
  await t.shot(page, 'interpret-offline');
  await ctx.context.setOffline(false);
  await page.waitForFunction(() => !document.documentElement.hasAttribute('data-offline'));
  now = await off();
  check(now.claude && !now.big, '다시 이어지면 "클로드 열기"가 돌아온다');

  // 7. 인터넷 없이 새로 열어도 판이 뜬다(담아 둔 것으로)
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(async () => !!(await caches.match('views/interpret.js')), null, { timeout: 30000 });
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  t.net.up = false;
  await ctx.context.setOffline(t.engine === 'chromium');
  const cold = await page.reload().then(() => panel(page).waitFor().then(() => true), (e) => e.message.split('\n')[0]);
  if (t.engine === 'chromium') check(cold === true && (await off()).big, `인터넷 없이 새로 열어도 판과 번역 앱 안내가 뜬다 (${cold})`);
  // WebKit은 연결을 끊은 채 navigator.onLine을 흉내 낼 수 없어, 판이 뜨는 것까지만 본다.
  else check(cold === true, `서버가 끊긴 채 새로 열어도 판이 뜬다 (${cold})`);
  t.net.up = true;
  await ctx.context.setOffline(false);
  check(!ctx.errors.length, `콘솔 오류 0 (${ctx.errors.join(' / ').slice(0, 200)})`);

  // 8. 복사가 막혀도 링크는 열린다
  for (const clipboard of ['refuse', 'none']) {
    const b = await open({ clipboard });
    await b.page.goto(`${URL0}#/interpret`);
    await panel(b.page).waitFor();
    await tap(b);
    check(b.sent.length === 1 && new URL(b.sent[0]).searchParams.get('q') === WANT['영어'], `복사 ${clipboard === 'none' ? '기능이 없는' : '가 막힌'} 폰에서도 클로드 주소가 열린다`);
    const said = await b.page.locator('.interpret-page [role="status"]').textContent();
    check(said === '복사하지 못했어요. 위의 시킬 말을 길게 눌러 복사해 클로드 앱의 새 채팅에 붙여 넣어요.' && !b.errors.length, `복사하지 못했어요고 알리고 어디에 붙일지 말한다, 콘솔 오류가 없다 (${said})`);
  }

  const elsewhere = t.outside.filter((u) => !u.startsWith('https://claude.ai/'));
  check(!elsewhere.length, `claude.ai(붙잡음) 말고 밖으로 나간 요청이 없다 (${elsewhere.slice(0, 3).join(' ')})`);
});
