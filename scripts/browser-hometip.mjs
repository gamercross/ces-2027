// Playwright CLI test: 홈의 "홈 화면에 추가" 안내(안드로이드에도, R72)와 담김 한 줄(R73). 12/16 OT 전에 채운 빈 곳 둘.
// Run with: playwright-cli open about:blank
//           playwright-cli run-code "$(cat scripts/browser-hometip.mjs)"
// The app must be served from a stamped dist at http://127.0.0.1:47551/.
// 여섯 가지 폰 흉내(사용자 에이전트): 안드로이드 카카오톡 안 · 안드로이드 크롬 · 아이폰 Safari · 아이폰 카카오톡 안 · 홈 화면 앱 · 컴퓨터.
// 담김 줄은 서비스 워커 파일(sw.js)을 붙잡거나 끊어 세 가지(담는 중 · 다 담았다 · 못 담았다)를 만든다.
// SHOTS를 채우면(절대 경로, 끝에 /) 그 폴더에 그림을 남긴다. 사람 · 명함은 지어낸 것이다.
async (page) => {
  const URL = 'http://127.0.0.1:47551/';
  const SHOTS = '';
  const browser = page.context().browser();
  const checks = [];
  const check = (ok, what) => { checks.push({ ok, what }); if (!ok) throw new Error(`안 됨: ${what}`); };

  const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36';
  const ANDROID_KAKAO = 'Mozilla/5.0 (Linux; Android 14; SM-S918N Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36 KAKAOTALK 10.4.5';
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
  const IPHONE_KAKAO = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KAKAOTALK 11.0.0';
  const DESKTOP = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
  const PROFILE = { nick: '가짜 가', tag: 'stu', line: '', github: '', discord: '' };

  // 새 폰 하나. sw: 'ok'(그대로) · 'hang'(서비스 워커 파일이 오지 않는다 = 담는 중) · 'fail'(끊긴다 = 못 담았다) · 'none'(서비스 워커가 없는 브라우저).
  const outside = [];
  let ctx = null;
  async function phone({ ua, w = 390, h = 780, theme = 'light', text = 1, profile = false, standalone = false, sw = 'ok', clock = null } = {}) {
    if (ctx) await ctx.close();
    ctx = await browser.newContext({ viewport: { width: w, height: h }, userAgent: ua });
    if (sw === 'hang') await ctx.route('**/sw.js', () => {});
    if (sw === 'fail') await ctx.route('**/sw.js', (route) => route.abort());
    const p = await ctx.newPage();
    p.on('request', (r) => { if (!r.url().startsWith(URL) && !r.url().startsWith('about:') && !r.url().startsWith('data:')) outside.push(r.url()); });
    if (clock) await p.clock.install({ time: new Date(clock) });
    await p.addInitScript(([th, t, prof, app, noSw]) => {
      localStorage.setItem('ces2027.theme.v1', JSON.stringify(th));
      localStorage.setItem('ces2027.text.v1', JSON.stringify(t));
      if (prof) localStorage.setItem('ces2027.profile.v1', JSON.stringify(prof));
      if (app) Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true, configurable: true });
      if (noSw) delete Navigator.prototype.serviceWorker;
      // 담김 줄이 말한 것을 차례대로 적어 둔다(빈 것은 빼고). "다 담았다"가 처음 보인 그때 정말 담겨 있었는지도 같이 적는다.
      window.__saved = [];
      const look = () => {
        const line = document.querySelector('.homepage .saved');
        const now = line?.textContent || '';
        if (!now || window.__saved[window.__saved.length - 1] === now) return;
        window.__saved.push(now);
        if (now.includes('다 담았다') && window.__kept === undefined) {
          window.__kept = null;
          caches.keys().then(async (names) => { const name = names.find((n) => /^ces2027-\d/.test(n)); window.__kept = name ? (await (await caches.open(name)).keys()).length : 0; });
        }
      };
      new MutationObserver(look).observe(document, { childList: true, subtree: true, characterData: true });
    }, [theme, text, profile ? PROFILE : null, standalone, sw === 'none']);
    await p.goto(URL);
    await p.locator('.homepage .home-now').waitFor({ timeout: 10000 });
    return p;
  }
  const home = (p) => p.evaluate(() => {
    const box = document.querySelector('.tip-box');
    const para = box?.querySelector('p');
    const saved = document.querySelector('.homepage .saved');
    const rect = (n) => { const r = n.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), h: Math.round(r.height) }; };
    return {
      tips: document.querySelectorAll('.tip-box').length,
      tip: para?.textContent || '',
      tipLines: para ? Math.round(para.getBoundingClientRect().height / parseFloat(getComputedStyle(para).lineHeight)) : 0,
      acts: [...(box?.querySelectorAll('.tip-acts > *') || [])].map((n) => n.textContent),
      actHeights: [...(box?.querySelectorAll('.tip-acts > *') || [])].map((n) => Math.round(n.getBoundingClientRect().height)),
      actsInside: [...(box?.querySelectorAll('.tip-acts > *') || [])].every((n) => n.getBoundingClientRect().right <= box.getBoundingClientRect().right + 0.5 && n.getBoundingClientRect().left >= box.getBoundingClientRect().left - 0.5),
      saved: saved?.textContent || '',
      kind: saved?.dataset.saved || '',
      savedRole: saved?.getAttribute('role'),
      savedWeight: saved ? getComputedStyle(saved).fontWeight : '',
      savedColor: saved ? getComputedStyle(saved).color : '',
      savedSize: saved ? parseFloat(getComputedStyle(saved).fontSize) : 0,
      warn: (() => { const t = document.createElement('i'); t.style.color = 'var(--warn)'; document.body.append(t); const c = getComputedStyle(t).color; t.remove(); return c; })(),
      ink2: (() => { const t = document.createElement('i'); t.style.color = 'var(--ink-2)'; document.body.append(t); const c = getComputedStyle(t).color; t.remove(); return c; })(),
      savedRect: saved ? rect(saved) : null,
      nowRect: rect(document.querySelector('.home-now')),
      tabsTop: Math.round(document.querySelector('.tabs').getBoundingClientRect().top),
      order: [...document.querySelectorAll('.homepage > *')].map((n) => n.className.split(' ').pop()).join(' '),
      filled: document.querySelectorAll('.homepage .btn:not(.ghost)').length,
      over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  // 설정의 "인터넷 없이" 줄이 말하는 것(같은 화면에서 탭만 바꾼다. 다시 열지 않는다).
  const settingsWord = async (p) => {
    await p.evaluate(() => { location.hash = '#/settings'; });
    await p.getByText('인터넷 없이', { exact: true }).first().waitFor({ timeout: 8000 });
    const said = await p.evaluate(() => { const row = [...document.querySelectorAll('.setrow')].find((li) => li.textContent.includes('인터넷 없이')); return row ? row.textContent.replace('인터넷 없이', '').trim() : ''; });
    await p.evaluate(() => { location.hash = '#/home'; });
    await p.locator('.homepage .home-now').waitFor({ timeout: 8000 });
    return said;
  };
  const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}${name}` }); };
  const fakeInstall = (p) => p.evaluate(() => {
    const ev = new Event('beforeinstallprompt', { cancelable: true });
    window.__prompted = window.__prompted || 0;
    ev.prompt = () => { window.__prompted += 1; };
    ev.userChoice = Promise.resolve({ outcome: 'accepted' });
    window.dispatchEvent(ev);
  });

  // ---------- 1. 안내가 여섯 곳에서 각각 무엇을 보이나 ----------
  let p = await phone({ ua: ANDROID_KAKAO });
  let v = await home(p);
  check(v.tips === 1 && v.tip === '먼저 메뉴에서 "다른 브라우저로 열기"를 눌러 크롬으로 연다.' && v.acts.join('|') === '닫기' && v.tipLines <= 2, `안드로이드 카카오톡 안(명함 전): "${v.tip}" · 단추는 닫기뿐 · ${v.tipLines}줄`);
  check(v.order.startsWith('head tip-box home-now') && v.filled === 1, '안내 칸은 제목과 지금 할 일 사이에 하나만 있고 검정 단추는 하나다');
  await shot(p, 'hometip-1-android-kakao-390.png');
  p = await phone({ ua: ANDROID_KAKAO, profile: true });
  v = await home(p);
  check(v.tip === '메뉴에서 "다른 브라우저로 열기"를 눌러 크롬으로 연다.', `안드로이드 카카오톡 안(명함 뒤): "${v.tip}"`);

  p = await phone({ ua: ANDROID });
  v = await home(p);
  check(v.tips === 1 && v.tip === '오른쪽 위 점 셋 메뉴에서 "홈 화면에 추가"를 누른다.' && v.acts.join('|') === '닫기' && v.tipLines <= 2, `안드로이드 크롬 탭(설치 창을 못 띄울 때): "${v.tip}" · ${v.tipLines}줄`);
  await shot(p, 'hometip-2-android-chrome-menu-390.png');
  // 설치 창을 띄울 수 있게 되면 그 자리에서 단추가 생긴다. 누르면 창을 한 번 띄운다.
  await fakeInstall(p);
  v = await home(p);
  check(v.tips === 1 && v.tip === '홈 화면에 두면 전시장에서 바로 연다.' && v.acts.join('|') === '홈 화면에 추가|닫기' && v.tipLines <= 2 && v.actHeights.every((x) => x >= 44) && v.actsInside && v.filled === 1,
    `안드로이드 크롬 탭(설치 창을 띄울 수 있을 때): "${v.tip}" + 글자 단추 "홈 화면에 추가" · "닫기"(44px 이상, 검정 단추는 그대로 하나)`);
  await shot(p, 'hometip-3-android-chrome-button-390.png');
  await p.getByRole('button', { name: '홈 화면에 추가' }).click();
  await p.waitForTimeout(200);
  check((await p.evaluate(() => window.__prompted)) === 1, '"홈 화면에 추가"를 누르면 브라우저의 설치 창을 한 번 띄운다');
  // 설정의 단추도 같은 창을 띄운다(같은 코드).
  await fakeInstall(p);
  await p.evaluate(() => { location.hash = '#/settings'; });
  await p.locator('.setrow button', { hasText: '홈 화면에 추가' }).click();
  await p.waitForTimeout(200);
  check((await p.evaluate(() => window.__prompted)) === 2, '설정 "인터넷 없이" 줄의 "홈 화면에 추가"도 같은 설치 창을 띄운다');
  // 설치를 마치면 안내는 사라지고, 다시 열어도 안 뜬다.
  await p.evaluate(() => { location.hash = '#/home'; });
  await p.locator('.homepage .home-now').waitFor();
  await p.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
  await p.waitForTimeout(200);
  const gone = (await home(p)).tips;
  await p.goto('about:blank'); await p.goto(URL); await p.locator('.homepage .home-now').waitFor();
  await p.waitForTimeout(300);
  check(gone === 0 && (await home(p)).tips === 0, '홈 화면에 추가를 마치면 안내 칸이 사라지고 다시 열어도 안 뜬다');

  // 닫으면 다시 안 뜬다(안드로이드에서도).
  p = await phone({ ua: ANDROID_KAKAO });
  await p.getByRole('button', { name: '안내 닫기' }).click();
  const closedNow = (await home(p)).tips;
  await p.goto('about:blank'); await p.goto(URL); await p.locator('.homepage .home-now').waitFor();
  await p.waitForTimeout(300);
  check(closedNow === 0 && (await home(p)).tips === 0, '안드로이드에서도 "닫기"를 누르면 이 폰에서 다시 안 뜬다');

  // 삼성 인터넷처럼 크롬이 아닌 브라우저: 메뉴 자리를 짚지 않는다.
  p = await phone({ ua: `${ANDROID} SamsungBrowser/27.0` });
  v = await home(p);
  check(v.tip === '브라우저 메뉴에서 "홈 화면에 추가"를 누른다.', `안드로이드의 다른 브라우저: "${v.tip}"`);

  // 라인 안: 공식 글에 있는 길(openExternalBrowser=1)로 가는 글자 단추가 하나 더 있다. 글은 그대로 남는다.
  p = await phone({ ua: `${ANDROID} Line/14.19.1`, w: 360, h: 740 });
  v = await home(p);
  const lineHref = await p.locator('.tip-go').getAttribute('href');
  check(v.tip === '먼저 메뉴에서 "다른 브라우저로 열기"를 눌러 크롬으로 연다.' && v.acts.join('|') === '바깥 브라우저로 열기|닫기' && lineHref.startsWith(URL) && /[?&]openExternalBrowser=1/.test(lineHref) && v.actsInside && v.over <= 0,
    `안드로이드 라인 안: 글은 같고 "바깥 브라우저로 열기"(주소 뒤 openExternalBrowser=1) · "닫기"가 아랫줄에 선다`);

  p = await phone({ ua: IPHONE });
  v = await home(p);
  check(v.tips === 1 && v.tip === '먼저 아래 공유 단추에서 "홈 화면에 추가"를 누른다. 그 아이콘으로 열어 명함을 만든다.' && v.acts.join('|') === '닫기', `아이폰 Safari(명함 전): 전과 같은 글 "${v.tip}"`);
  p = await phone({ ua: IPHONE, profile: true });
  v = await home(p);
  check(v.tip === '아래 공유 단추에서 "홈 화면에 추가"를 누른다. 인터넷 없이도 열린다.', `아이폰 Safari(명함 뒤): 전과 같은 글 "${v.tip}"`);
  p = await phone({ ua: IPHONE_KAKAO });
  v = await home(p);
  check(v.tips === 1 && v.tip === 'Safari로 연 뒤 공유 단추에서 "홈 화면에 추가"를 누른다.' && v.acts.join('|') === '닫기', `아이폰 카카오톡 안: 전과 같은 글 "${v.tip}"`);

  p = await phone({ ua: IPHONE, standalone: true });
  const appIphone = (await home(p)).tips;
  p = await phone({ ua: ANDROID });
  await p.emulateMedia({ media: 'screen' });
  // 안드로이드 홈 화면 앱: display-mode가 standalone이다. 그 값을 흉내 낸 뒤 홈을 다시 그린다.
  await p.addInitScript(() => { const real = window.matchMedia.bind(window); window.matchMedia = (q) => (/display-mode:\s*standalone/.test(q) ? { matches: true, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} } : real(q)); });
  await p.goto('about:blank'); await p.goto(URL); await p.locator('.homepage .home-now').waitFor();
  await p.waitForTimeout(300);
  const appAndroid = (await home(p)).tips;
  check(appIphone === 0 && appAndroid === 0, '홈 화면 앱으로 열면(아이폰 · 안드로이드) 안내 칸이 없다');
  p = await phone({ ua: DESKTOP, w: 1280, h: 800 });
  v = await home(p);
  check(v.tips === 0 && v.saved !== '', `컴퓨터에서는 안내 칸이 없다(담김 줄은 있다: "${v.saved}")`);

  // ---------- 2. 홈의 담김 한 줄: 세 가지 + 설정 줄과 같은 낱말 ----------
  // 담는 중: 서비스 워커 파일이 아직 오지 않았다.
  p = await phone({ ua: ANDROID, sw: 'hang' });
  await p.waitForTimeout(3600);
  v = await home(p);
  let word = await settingsWord(p);
  check(v.saved === '인터넷 없이 열리게 담는 중이다' && v.kind === 'saving' && v.savedRole === 'status' && v.savedColor === v.ink2 && word.startsWith('담는 중이다') && v.saved.includes('담는 중이다'),
    `담는 중: 홈 "${v.saved}"(조용한 보조 글자) · 설정 "${word}"`);
  check(v.savedRect.bottom <= v.nowRect.top && v.savedRect.top > 0 && v.nowRect.bottom <= v.tabsTop, '담김 줄은 제목 바로 아래, 지금 할 일 위에 있고 스크롤 없이 보인다(명함 전)');
  await shot(p, 'hometip-4-saved-saving-390.png');

  // 못 담았다: 담다가 끊겼다. 눈에 띄게(굵은 상태 글자, 본문 크기).
  p = await phone({ ua: ANDROID, sw: 'fail' });
  await p.waitForFunction(() => document.querySelector('.homepage .saved')?.dataset.saved === 'late', null, { timeout: 8000 });
  v = await home(p);
  word = await settingsWord(p);
  check(v.saved === '아직 담지 못했다 · 와이파이에서 다시 연다' && v.kind === 'late' && Number(v.savedWeight) >= 700 && v.savedColor === v.warn && v.savedSize >= 16 && word.startsWith(v.saved),
    `못 담았다: 홈 "${v.saved}"(굵은 상태 글자 ${v.savedSize}px) · 설정 "${word}"`);
  check(!(await p.evaluate(() => window.__saved)).some((t) => t.includes('다 담았다')), '담지 못한 폰에서는 "다 담았다"가 한 번도 보이지 않았다');
  await shot(p, 'hometip-6-saved-late-390.png');

  // 다 담았다: 처음 여는 폰. "담는 중이다" → "다 담았다" 차례이고, "다 담았다"가 처음 보인 그때 담음에 파일이 다 들어 있었다.
  p = await phone({ ua: ANDROID });
  await p.waitForFunction(() => document.querySelector('.homepage .saved')?.dataset.saved === 'ready', null, { timeout: 30000 });
  await p.waitForFunction(() => typeof window.__kept === 'number', null, { timeout: 5000 });
  v = await home(p);
  const first = await p.evaluate(() => ({ said: window.__saved, kept: window.__kept }));
  word = await settingsWord(p);
  check(v.saved === '인터넷 없이도 열린다 · 다 담았다' && v.kind === 'ready' && v.savedColor === v.ink2 && word.startsWith('다 담았다') && first.said.join(' → ') === '인터넷 없이 열리게 담는 중이다 → 인터넷 없이도 열린다 · 다 담았다' && first.kept > 100,
    `다 담았다: 홈 "${first.said.join(' → ')}" · 그때 담긴 파일 ${first.kept}개 · 설정 "${word}"`);
  await shot(p, 'hometip-5-saved-ready-390.png');
  // 두 번째로 열 때(이미 담은 폰): "담는 중이다"가 잠깐도 비치지 않는다. 인터넷을 끊고 열어도 "다 담았다"다.
  await p.goto('about:blank'); await p.goto(URL); await p.locator('.homepage .home-now').waitFor();
  await p.waitForFunction(() => document.querySelector('.homepage .saved')?.dataset.saved === 'ready', null, { timeout: 8000 });
  const second = await p.evaluate(() => window.__saved.join(' → '));
  await ctx.setOffline(true);
  await p.goto('about:blank').catch(() => {}); await p.goto(URL); await p.locator('.homepage .home-now').waitFor();
  await p.waitForFunction(() => document.querySelector('.homepage .saved')?.dataset.saved === 'ready', null, { timeout: 8000 });
  const cut = await p.evaluate(() => window.__saved.join(' → '));
  await ctx.setOffline(false);
  check(second === '인터넷 없이도 열린다 · 다 담았다' && cut === '인터넷 없이도 열린다 · 다 담았다', `이미 담은 폰을 다시 열면 "담는 중이다" 없이 바로 "${second}"이고, 인터넷을 끊고 열어도 같다`);

  // 서비스 워커가 없는 브라우저: 안 된다고 말한다(눈에 띄게).
  p = await phone({ ua: IPHONE_KAKAO, sw: 'none' });
  v = await home(p);
  word = await settingsWord(p);
  check(v.saved === '인터넷 없이는 안 열린다 · 이 브라우저는 안 된다' && v.kind === 'none' && v.savedColor === v.warn && word.startsWith('이 브라우저는 안 된다'), `담지 못하는 브라우저: 홈 "${v.saved}" · 설정 "${word}"`);

  // 명함을 만든 뒤에도 같은 자리에 보인다.
  p = await phone({ ua: ANDROID, profile: true, w: 360, h: 740 });
  await p.waitForFunction(() => document.querySelector('.homepage .saved')?.dataset.saved === 'ready', null, { timeout: 30000 });
  v = await home(p);
  check(v.saved === '인터넷 없이도 열린다 · 다 담았다' && v.order.startsWith('head tip-box home-now') && v.savedRect.bottom <= v.nowRect.top && v.over <= 0, '명함을 만든 뒤에도 담김 줄이 제목 아래에 보인다(360px)');

  // ---------- 3. 후기 띠(R65)와 겹치지 않는다 ----------
  p = await phone({ ua: IPHONE, profile: true, clock: '2027-01-10T10:00:00' });
  await p.waitForFunction(() => !document.getElementById('notice').hidden, null, { timeout: 8000 });
  const band = await p.evaluate(() => {
    const r = (n) => n.getBoundingClientRect();
    const bar = r(document.getElementById('notice'));
    window.scrollTo(0, document.documentElement.scrollHeight);
    const last = r([...document.querySelectorAll('.homepage > *')].pop());
    return { text: document.getElementById('notice-text').textContent, bars: [...document.querySelectorAll('.update:not([hidden])')].length, tip: document.querySelectorAll('.tip-box').length, saved: document.querySelector('.homepage .saved').textContent, barTop: Math.round(bar.top), lastBottom: Math.round(last.bottom), tabsTop: Math.round(r(document.querySelector('.tabs')).top), barBottom: Math.round(bar.bottom) };
  });
  check(band.text.startsWith('후기를 쓸 때') && band.bars === 1 && band.tip === 1 && band.saved !== '' && band.lastBottom <= band.barTop && band.barBottom <= band.tabsTop,
    `후기 띠가 뜬 날(1/10): 띠 하나 · 안내 칸 하나 · 담김 줄이 같이 있고, 끝까지 굴리면 마지막 칸(아래 끝 ${band.lastBottom}px)이 띠(위 끝 ${band.barTop}px) 위에 있다`);
  await p.evaluate(() => window.scrollTo(0, 0));
  await shot(p, 'hometip-7-review-band-390.png');

  // ---------- 4. 360px · 가장 큰 글자 · 밝게 · 어둡게에서 넘침 0 ----------
  for (const theme of ['light', 'dark']) {
    for (const text of [1, 4]) {
      for (const [name, opt, prep] of [
        ['안드로이드 카카오톡 안', { ua: ANDROID_KAKAO }, null],
        ['안드로이드 크롬(단추)', { ua: ANDROID }, fakeInstall],
        ['안드로이드 라인 안', { ua: `${ANDROID} Line/14.19.1` }, null],
        ['못 담았다', { ua: ANDROID, sw: 'fail', profile: true }, async (q) => { await q.waitForFunction(() => document.querySelector('.homepage .saved')?.dataset.saved === 'late', null, { timeout: 8000 }); }],
      ]) {
        p = await phone({ ...opt, w: 360, h: 740, theme, text });
        if (prep) await prep(p);
        await p.waitForTimeout(200);
        v = await home(p);
        check(v.over <= 0 && v.actsInside && v.actHeights.every((x) => x >= 44) && (text > 1 || v.tipLines <= 2), `360px · ${theme === 'light' ? '밝게' : '어둡게'} · 글자 ${text === 1 ? '기본' : '가장 크게'} · ${name}: 옆으로 넘치지 않고 단추는 칸 안에 44px 이상이다${text === 1 ? ` (글 ${v.tipLines}줄)` : ''}`);
        if (text === 4 && theme === 'light') await shot(p, `hometip-8-360-text4-${name.replace(/[^가-힣a-z]/g, '')}.png`);
      }
    }
  }

  check(outside.length === 0, `밖으로 나간 요청 0 (${outside.slice(0, 3).join(' ')})`);
  if (ctx) await ctx.close();
  return `${checks.length}가지 통과\n${checks.map((c) => `됨 | ${c.what}`).join('\n')}`;
}
