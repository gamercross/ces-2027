// Playwright CLI test for R65: 후기 1주일 — 마지막 날 다음 날부터 7일 동안 탭 위 띠 "후기를 쓸 때 · 1/16까지 · 모은 일기 열기 · 닫기" + 설정의 "후기" 한 줄.
// Run with: playwright-cli open about:blank
//           playwright-cli run-code "$(cat scripts/browser-review.mjs)"
// The app must be served from a stamped dist at http://127.0.0.1:47571/ (자료가 있는 지은 것).
// 시계를 돌린다(page.clock): 1/9(마지막 전시일, 아직) → 1/10(뜬다) → 1/16(마지막 날) → 1/17(지났다). 날은 폰의 날짜로 센다.
// 띠는 한 번에 하나: 새 판 · 보내지 않은 일기 · 링크드인 이틀 띠가 있으면 후기 띠가 겹쳐 뜨지 않는지도 본다.
// SHOTS를 채우면(절대 경로, 끝에 /) 그 폴더에 그림을 남긴다. 사람 · 일기는 지어낸 것이다.
async (page) => {
  const URL = 'http://127.0.0.1:47571/';
  const SHOTS = '';
  const checks = [];
  const check = (ok, what) => { checks.push({ ok, what }); if (!ok) throw new Error(`안 됨: ${what}`); };
  const shot = async (name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}${name}` }); };
  const settle = (ms = 500) => page.waitForTimeout(ms);
  const bands = () => page.evaluate(() => ({
    notice: !document.getElementById('notice').hidden,
    update: !document.getElementById('update').hidden,
    text: document.getElementById('notice-text').textContent,
    go: document.getElementById('notice-go').textContent,
    goTone: document.getElementById('notice-go').className,
    close: !document.getElementById('notice-close').hidden,
  }));
  const isReview = (b) => b.notice && b.text.startsWith('후기를 쓸 때');
  // 시계를 그 때로 놓고 앱을 다시 연다(앱을 열 때 센다).
  const openAt = async (iso, hash = '#/home') => {
    await page.clock.setFixedTime(new Date(iso));
    await page.goto('about:blank');
    await page.goto(`${URL}${hash}`);
    await settle(900);
  };
  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('ces2027.review.v1') || 'null'));
  const seed = (theme = 'light', text = 1) => page.evaluate(([th, t]) => {
    localStorage.setItem('ces2027.theme.v1', JSON.stringify(th));
    localStorage.setItem('ces2027.text.v1', JSON.stringify(t));
    localStorage.setItem('ces2027.profile.v1', JSON.stringify({ nick: '가짜 가', tag: 'stu', line: '', github: '', discord: '' }));
    localStorage.setItem('ces2027.paper.v1', JSON.stringify({ has: true, asked: '2026-11-22', remindOn: '2027-01-01' }));
  }, [theme, text]);
  const tallShot = async (name, W) => { if (!SHOTS) return; const h = await page.evaluate(() => document.documentElement.scrollHeight); await page.setViewportSize({ width: W, height: Math.max(h, 600) }); await settle(400); await page.screenshot({ path: `${SHOTS}${name}` }); await page.setViewportSize({ width: W, height: W === 390 ? 844 : 740 }); };

  await page.clock.install({ time: new Date('2027-01-09T10:00:00') });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(URL);
  await page.evaluate(async () => { for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister(); for (const k of await caches.keys()) await caches.delete(k); localStorage.clear(); sessionStorage.clear(); });

  // 0. 명함을 만들지 않은 사람에게는 1/10에도 띠가 없다
  await openAt('2027-01-10T10:00:00');
  check(!(await bands()).notice, '명함을 만들지 않은 폰에서는 1/10에도 후기 띠가 없다');
  await seed();

  // 1. 1/9(마지막 전시일): 아직 안 뜬다
  await openAt('2027-01-09T10:00:00');
  check(!(await bands()).notice, '1/9(마지막 전시일)에는 띠가 없다');
  await openAt('2027-01-09T23:59:00');
  check(!(await bands()).notice, '1/9 밤 23:59에도 없다');

  // 2. 1/10(다음 날): 뜬다. 글 · 단추 · 닫기
  await openAt('2027-01-10T00:01:00');
  check(isReview(await bands()), '1/10 0시 1분부터 뜬다');
  await openAt('2027-01-10T10:00:00');
  let b = await bands();
  check(b.notice && b.text === '후기를 쓸 때 · 1/16까지' && b.go === '모은 일기 열기' && b.goTone === 'pick' && b.close, `1/10: 띠 "${b.text}" + 톤 단추 "${b.go}" + 닫기`);
  const sizes = await page.evaluate(() => ({ small: [...document.querySelectorAll('#notice button:not([hidden])')].map((x) => x.getBoundingClientRect()).filter((r) => r.height < 44 || r.width < 44).length, blacks: [...document.querySelectorAll('#notice .btn:not(.ghost)')].filter((x) => x.checkVisibility()).length, side: document.documentElement.scrollWidth > innerWidth, role: document.getElementById('notice').getAttribute('role') }));
  check(sizes.small === 0 && sizes.blacks === 0 && !sizes.side && sizes.role === 'status', '띠의 단추 둘은 44px 이상이고 검정 단추가 아니며 옆으로 밀리지 않는다(화면 읽기에는 상태로 알린다)');
  await shot('3-후-홈-띠-1월10일-390.png');

  // 3. "모은 일기 열기" → 모은 일기 화면(R46). 그 화면에서는 띠가 안 보인다
  await page.locator('#notice-go').click();
  await page.locator('.collectpage').waitFor();
  await settle(400);
  check((await page.evaluate(() => location.hash)) === '#/collect' && (await page.locator('h1').textContent()) === '모은 일기' && !(await bands()).notice, '"모은 일기 열기"를 누르면 모은 일기 화면이 열리고, 거기서는 띠가 안 보인다');
  await shot('4-후-띠를-눌러-연-모은일기-390.png');
  // 다른 화면으로 가면 다시 보인다(닫지 않았다)
  await page.evaluate(() => { location.hash = '#/diary'; });
  await settle(700);
  check(isReview(await bands()), '닫지 않고 다른 화면으로 가면 띠가 다시 보인다');

  // 4. 닫기: 그날은 다시 안 뜬다. 다음 날 다시 뜬다
  await page.locator('#notice-close').click();
  await settle(300);
  check(!(await bands()).notice && (await stored())?.closed === '2027-01-10', '"닫기"를 누르면 띠가 닫히고 닫은 날이 이 폰에 남는다');
  await openAt('2027-01-10T22:00:00');
  check(!(await bands()).notice, '닫은 날에는 앱을 다시 열어도 안 뜬다');
  await openAt('2027-01-11T09:00:00');
  check(isReview(await bands()), '다음 날(1/11)에는 다시 뜬다');

  // 5. 1/16(일곱째 날)까지 뜨고 1/17부터는 안 뜬다
  await openAt('2027-01-16T23:00:00');
  b = await bands();
  check(isReview(b) && b.text === '후기를 쓸 때 · 1/16까지', '1/16(일곱째 날) 밤에도 뜬다');
  await openAt('2027-01-17T00:01:00');
  check(!(await bands()).notice, '1/17(7일이 지난 뒤)부터는 안 뜬다');
  await openAt('2027-01-20T10:00:00');
  check(!(await bands()).notice, '1/20에도 안 뜬다');
  await shot('5-후-홈-7일뒤-띠없음-390.png');

  // 6. 띠는 한 번에 하나. 차례: 새 판 > 명함 이벤트 부스 > 보내지 않은 일기 > 링크드인 이틀 > 후기
  await page.evaluate(() => localStorage.removeItem('ces2027.review.v1')); // 4번에서 닫은 날(1/10)을 지우고 다시 본다
  await page.evaluate(() => localStorage.setItem('ces2027.people.v1', JSON.stringify([{ id: 'p1', nick: '이부스', links: [], met: '2027-01-08', metAt: new Date('2027-01-08T09:00:00').getTime(), company: '', exId: '', booth: '', note: '', followed: '' }])));
  await openAt('2027-01-10T10:00:00');
  b = await bands();
  check(b.notice && b.text === '링크드인 팔로우 안 한 사람 1명' && b.go === '보기', `이틀이 지난 사람이 있으면 링크드인 띠가 먼저다: "${b.text}"`);
  // 링크드인 띠를 닫으면 같은 날 후기 띠가 그 자리에 뜬다(차례가 밀려 못 보는 일이 없다)
  await page.locator('#notice-close').click();
  await settle(300);
  b = await bands();
  check(isReview(b) && b.go === '모은 일기 열기', '링크드인 띠를 닫으면 그 자리에 후기 띠가 뜬다');
  check(!(await stored())?.closed, '링크드인 띠의 닫기는 후기 띠의 닫은 날을 남기지 않는다');
  // 후기 띠의 닫기는 링크드인 띠의 닫은 기록을 건드리지 않는다
  const followBefore = await page.evaluate(() => localStorage.getItem('ces2027.followBand.v1'));
  await page.locator('#notice-close').click();
  await settle(300);
  check(!(await bands()).notice && (await page.evaluate(() => localStorage.getItem('ces2027.followBand.v1'))) === followBefore && (await stored()).closed === '2027-01-10', '후기 띠를 닫아도 링크드인 띠의 닫은 기록은 그대로다(둘 다 닫으면 그날은 띠가 없다)');
  await page.evaluate(() => { localStorage.removeItem('ces2027.people.v1'); localStorage.removeItem('ces2027.followBand.v1'); localStorage.removeItem('ces2027.review.v1'); });
  // 새 판 띠가 있으면 그것 하나만
  await openAt('2027-01-10T10:00:00');
  await page.evaluate(async () => { const { offline } = await import('./offline.js'); offline.band = true; window.dispatchEvent(new Event('ces-offline')); });
  b = await bands();
  check(b.update && !b.notice, '새 판 띠가 있으면 그것 하나만 보인다(후기 띠는 숨는다)');
  await page.evaluate(async () => { const { offline } = await import('./offline.js'); offline.band = false; window.dispatchEvent(new Event('ces-offline')); });
  check(isReview(await bands()), '새 판 띠가 사라지면 후기 띠가 보인다');
  // 보내지 않은 일기(전시 날 저녁)와 겹치는 것은 마지막 날을 앞당겼을 때뿐이다: 1/7로 바꾸면 1/8 ~ 1/14, 1/8 저녁에는 일기 띠가 먼저
  await page.evaluate(() => { localStorage.setItem('ces2027.review.v1', JSON.stringify({ last: '2027-01-07', closed: null })); localStorage.setItem('ces2027.diary.v1', JSON.stringify([{ id: 'd1', date: '2027-01-08', exId: '', company: '가짜 회사', saw: '본 것', felt: '', for: [], sent: null }])); });
  await openAt('2027-01-08T19:30:00-08:00');
  b = await bands();
  check(b.notice && b.text.startsWith('보내지 않은 일기') && !b.close, `전시 날 저녁에 보내지 않은 일기가 있으면 그 띠가 먼저다: "${b.text}"`);
  await page.evaluate(() => { localStorage.removeItem('ces2027.diary.v1'); localStorage.removeItem('ces2027.review.v1'); });

  // 7. 설정의 "후기" 한 줄: 모은 일기 열기 바로 아래, 기본값은 CES 마지막 전시일(1/9) → "1/10 ~ 1/16에 알린다"
  await openAt('2027-01-05T10:00:00', '#/settings');
  // R77(12/6): 홈에도 줄 목록(.setlist)이 둘 생겼다. 설정 화면은 맨 위 묶음(.setpanel) 아래의 목록으로 기다린다.
  await page.locator('.setpanel ~ .panel .setlist').waitFor();
  const rows = await page.locator('.setrow').evaluateAll((ns) => ns.map((n) => n.querySelector('b')?.textContent || ''));
  const row = page.locator('.setrow', { has: page.locator('b', { hasText: /^후기$/ }) });
  check(rows.indexOf('후기') === rows.indexOf('모은 일기 열기') + 1 && (await row.locator('.setrow-state').textContent()) === '1/10 ~ 1/16에 알린다' && (await row.locator('button').textContent()) === '바꾸기', '설정 목록의 "모은 일기 열기" 바로 아래에 "후기 · 1/10 ~ 1/16에 알린다 · 바꾸기" 한 줄이 있다');
  check(!(await bands()).notice, '1/5(가기 전)에는 띠가 없다');
  await row.scrollIntoViewIfNeeded();
  await tallShot('1-후-설정-후기줄-390.png', 390);
  await row.locator('button').click();
  await page.locator('.pcard input[name=review-last]').waitFor();
  await settle(400);
  const sheet = await page.evaluate(() => { const c = document.querySelector('.pcard'); const i = c.querySelector('input[name=review-last]'); return { title: c.querySelector('.pcard-tools-title').textContent, type: i.type, value: i.value, label: i.closest('label').querySelector('.label').textContent, hint: i.closest('label').querySelector('.hint').textContent, when: c.querySelector('p.note[role=status]').textContent, blacks: [...c.querySelectorAll('.btn:not(.ghost)')].filter((x) => x.checkVisibility()).map((x) => x.textContent).join(), small: [...c.querySelectorAll('button, input')].filter((x) => x.checkVisibility() && x.getBoundingClientRect().height < 43.5).length }; });
  check(sheet.title === '후기' && sheet.type === 'date' && sheet.value === '' && sheet.label === '마지막 날' && sheet.hint === '비우면 CES 마지막 날 1/9' && sheet.when === '1/10 ~ 1/16에 알린다' && sheet.blacks === '저장' && sheet.small === 0, `"바꾸기" 창: 날짜 칸 하나("${sheet.label}", ${sheet.hint}) · 지금 알리는 때 "${sheet.when}" · 검정 단추는 "저장" 하나 · 44px 이상`);
  await shot('2-후-설정-후기-날짜바꾸기-390.png');
  // 날짜를 바꾸면 알리는 때가 바로 보인다 → 저장
  await page.locator('.pcard input[name=review-last]').fill('2027-01-12');
  check((await page.locator('.pcard p.note[role=status]').textContent()) === '1/13 ~ 1/19에 알린다', '날짜를 1/12로 바꾸면 "1/13 ~ 1/19에 알린다"가 바로 보인다');
  await shot('2-후-설정-후기-날짜바꾼뒤-390.png');
  await page.locator('.pcard .btn', { hasText: '저장' }).click();
  await settle(400);
  check((await row.locator('.setrow-state').textContent()) === '1/13 ~ 1/19에 알린다' && (await stored())?.last === '2027-01-12', '저장하면 줄이 "1/13 ~ 1/19에 알린다"로 바뀌고 이 폰(ces2027.review.v1)에 남는다');

  // 8. 바꾼 날: 1/10 · 1/12에는 없고, 1/13 ~ 1/19에 뜨고("1/19까지"), 1/20에는 없다
  await openAt('2027-01-10T10:00:00');
  check(!(await bands()).notice, '마지막 날을 1/12로 바꾸면 1/10에는 띠가 없다');
  await openAt('2027-01-12T20:00:00');
  check(!(await bands()).notice, '1/12(바꾼 마지막 날)에도 없다');
  await openAt('2027-01-13T09:00:00');
  b = await bands();
  check(isReview(b) && b.text === '후기를 쓸 때 · 1/19까지', `1/13부터 뜬다: "${b.text}"`);
  await openAt('2027-01-19T21:00:00');
  check(isReview(await bands()), '1/19(일곱째 날)에도 뜬다');
  await openAt('2027-01-20T09:00:00');
  check(!(await bands()).notice, '1/20부터는 안 뜬다');
  // 열어 둔 채 날짜를 바꾸면 띠가 바로 따라 바뀐다(앱을 다시 열지 않아도)
  await openAt('2027-01-13T09:00:00', '#/settings');
  await page.locator('.setpanel ~ .panel .setlist').waitFor();
  check(isReview(await bands()), '설정 화면에서도 띠가 보인다(1/13)');
  await row.locator('button').click();
  await page.locator('.pcard input[name=review-last]').waitFor();
  check((await page.locator('.pcard input[name=review-last]').inputValue()) === '2027-01-12', '창을 다시 열면 바꾼 날이 들어 있다');
  // 비우기 → 기본값(1/9)으로. 1/13은 1/10 ~ 1/16 안이라 띠가 "1/16까지"로 바뀐다
  await page.locator('.pcard .btn.ghost', { hasText: '비우기' }).click();
  check((await page.locator('.pcard input[name=review-last]').inputValue()) === '' && (await page.locator('.pcard p.note[role=status]').textContent()) === '1/10 ~ 1/16에 알린다', '"비우기"를 누르면 칸이 비고 기본값 "1/10 ~ 1/16에 알린다"가 보인다');
  await page.locator('.pcard .btn', { hasText: '저장' }).click();
  await settle(600);
  b = await bands();
  check((await stored()).last === null && (await row.locator('.setrow-state').textContent()) === '1/10 ~ 1/16에 알린다' && b.text === '후기를 쓸 때 · 1/16까지', '비우고 저장하면 기본값으로 돌아오고, 열어 둔 띠도 "1/16까지"로 바로 바뀐다');
  // 틀린 값은 저장하지 않는다(날짜 칸을 못 쓰는 브라우저를 흉내 낸다)
  await row.locator('button').click();
  await page.locator('.pcard input[name=review-last]').waitFor();
  await page.locator('.pcard input[name=review-last]').evaluate((i) => { i.type = 'text'; i.value = '1월 12일'; });
  await page.locator('.pcard .btn', { hasText: '저장' }).click();
  check((await page.locator('.pcard .field-error:not([hidden])').textContent()) === '날짜를 고른다.' && (await stored()).last === null, '날짜 꼴이 아니면 칸 아래에 "날짜를 고른다."로 알리고 저장하지 않는다');
  await page.locator('.pcard .pcard-close').click();

  // 9. 폰에 깨진 값이 있어도 기본값으로 읽는다
  await page.evaluate(() => localStorage.setItem('ces2027.review.v1', JSON.stringify({ last: '2027-02-30', closed: 'x' })));
  await openAt('2027-01-10T10:00:00');
  check(isReview(await bands()), '폰에 남은 값이 날짜 꼴이 아니면 기본값(1/9)으로 센다');

  // 10. 서버 · 알림(푸시) 없이: 띠가 뜨는 동안 밖으로 나간 요청이 없고 알림을 띄우지 않는다
  const outside = [];
  page.on('request', (r) => { if (!r.url().startsWith(URL) && !r.url().startsWith('about:') && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) outside.push(r.url()); });
  await page.evaluate(() => { window.__shown = 0; const reg = navigator.serviceWorker?.ready; reg?.then((r) => { const keep = r.showNotification?.bind(r); if (keep) r.showNotification = (...a) => { window.__shown += 1; return keep(...a); }; }); });
  await openAt('2027-01-11T10:00:00');
  check(isReview(await bands()) && outside.length === 0 && (await page.evaluate(() => window.__shown || 0)) === 0, `띠가 뜨는 동안 밖으로 나간 요청 ${outside.length}개 · 띄운 알림 0개`);

  // 11. "이 폰의 내 자료 지우기": 바꾼 날 · 닫은 날이 같이 지워진다
  await page.evaluate(() => localStorage.setItem('ces2027.review.v1', JSON.stringify({ last: '2027-01-12', closed: '2027-01-13' })));
  await openAt('2027-01-11T10:00:00', '#/settings');
  await page.locator('.setpanel ~ .panel .setlist').waitFor();
  await page.locator('#mine-open').click();
  await page.locator('#mine-next').click();
  await page.locator('#mine-wipe').click();
  await settle(1300);
  check((await page.evaluate(() => localStorage.getItem('ces2027.review.v1'))) === null, '"이 폰의 내 자료 지우기"에 바꾼 날 · 닫은 날이 같이 지워진다');

  // 12. 360 · 390px × 밝게 · 어둡게 × 글자 네 단계: 띠 · 설정 줄 · 날짜 창
  for (const W of [360, 390]) for (const theme of ['light', 'dark']) for (const text of [1, 2, 3, 4]) {
    const look = `${W}px ${theme === 'dark' ? '어둡게' : '밝게'} 글자 ${text}`;
    const big = W === 360 && text === 4;
    await page.setViewportSize({ width: W, height: W === 390 ? 844 : 740 });
    await page.goto(`${URL}#/home`);
    await seed(theme, text);
    await openAt('2027-01-10T10:00:00');
    b = await bands();
    const m = await page.evaluate(() => {
      const bar = document.getElementById('notice');
      const small = [...bar.querySelectorAll('button:not([hidden])')].map((x) => x.getBoundingClientRect()).filter((r) => r.height < 44 || r.width < 44).length;
      const r = bar.getBoundingClientRect();
      const t = document.getElementById('notice-text');
      scrollTo(0, document.documentElement.scrollHeight);
      const last = [...document.querySelectorAll('#view > *')].filter((x) => x.getBoundingClientRect().height > 0).pop();
      const covered = last.getBoundingClientRect().bottom - bar.getBoundingClientRect().top;
      scrollTo(0, 0);
      const lines = Math.round(t.getBoundingClientRect().height / parseFloat(getComputedStyle(t).lineHeight));
      return { small, inside: r.left >= 0 && r.right <= innerWidth, side: document.documentElement.scrollWidth > innerWidth, covered: Math.round(covered), cut: t.scrollWidth > t.clientWidth + 1, h: Math.round(r.height), lines };
    });
    check(isReview(b) && m.small === 0 && m.inside && !m.side && m.covered <= 0 && !m.cut && m.lines === 1, `${look}: 띠가 화면 안에 있고(높이 ${m.h}px) 글은 한 줄(자리가 모자라면 단추가 아랫줄로) · 단추 44px 이상 · 옆으로 안 밀림 · 끝까지 내리면 마지막 칸이 띠에 가리지 않는다`);
    if (big) await shot(theme === 'light' ? '6-후-360-가장큰글자-홈-띠.png' : '8-후-360-가장큰글자-홈-띠-어둡게.png');
    await page.evaluate(() => { location.hash = '#/settings'; });
    await page.locator('.setpanel ~ .panel .setlist').waitFor();
    await settle(300);
    const r2 = page.locator('.setrow', { has: page.locator('b', { hasText: /^후기$/ }) });
    await r2.locator('button').click();
    await page.locator('.pcard input[name=review-last]').waitFor();
    await settle(350);
    const s = await page.evaluate(() => { const c = document.querySelector('.pcard'); const host = c.getBoundingClientRect(); return { small: [...c.querySelectorAll('button, input')].filter((x) => x.checkVisibility() && x.getBoundingClientRect().height < 43.5).length, side: document.documentElement.scrollWidth > innerWidth, out: [...c.querySelectorAll('input, button, p, span, h2')].filter((x) => x.checkVisibility()).some((x) => { const r = x.getBoundingClientRect(); return r.right > host.right + 0.5 || r.left < host.left - 0.5; }), row: (() => { const li = [...document.querySelectorAll('.setrow')].find((n) => n.querySelector('b')?.textContent === '후기'); return li.getBoundingClientRect().height; })(), rowBtn: (() => { const li = [...document.querySelectorAll('.setrow')].find((n) => n.querySelector('b')?.textContent === '후기'); return li.querySelector('button').getBoundingClientRect().height; })() }; });
    check(s.small === 0 && !s.side && !s.out && s.row >= 56 && s.rowBtn >= 44, `${look}: 설정의 "후기" 줄(${Math.round(s.row)}px)과 날짜 창이 옆으로 안 밀리고 누르는 곳 44px 이상`);
    if (big && theme === 'light') await shot('7-후-360-가장큰글자-날짜바꾸기.png');
    await page.locator('.pcard .pcard-close').click();
  }
  await page.evaluate(() => { localStorage.setItem('ces2027.theme.v1', JSON.stringify('light')); localStorage.setItem('ces2027.text.v1', JSON.stringify(1)); });

  console.log(JSON.stringify(checks.map((c) => `${c.ok ? '됨' : '안 됨'} | ${c.what}`), null, 1));
  return `${checks.length}개 통과`;
}
