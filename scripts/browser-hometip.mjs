// 브라우저 시험: 첫 화면의 담김 한 줄(인터넷 없이 열릴 준비가 됐나, web/offline.js의 savedState). 사실대로만 말하는지 본다.
//   담는 중 · 못 담았다 · 다 담았다(그때 정말 담겨 있었다) · 담지 못하는 브라우저. 두 번째로 열 때 · 인터넷을 끊었을 때, 360px · 가장 큰 글자 · 밝게 · 어둡게.
// #129(앱 줄이기) 뒤: 홈이 없어져 "홈 화면에 추가" 안내 칸 · 설정의 "인터넷 없이" 줄 · 후기 띠 검사는 뺐다. 담김 줄은 지도 탭의 첫 화면에 남았다.
// 쓰는 법: node scripts/browser-hometip.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<폴더>]  (틀: scripts/lib-browser.mjs)

import { run } from './lib-browser.mjs';

const READY = '인터넷 없이도 열린다 · 다 담았다';
const SAVING = '인터넷 없이 열리게 담는 중이다';
const LATE = '아직 담지 못했다 · 와이파이에서 다시 연다';
const NONE = '인터넷 없이는 안 열린다 · 이 브라우저는 안 된다';

await run({ title: 'hometip' }, async (t) => {
  const check = t.check;
  let open = null;
  const hung = [];
  // 새 폰 하나. sw: 'ok'(그대로) · 'hang'(서비스 워커 파일이 오지 않는다 = 담는 중) · 'fail'(파일이 없다 = 못 담았다) · 'none'(서비스 워커가 없는 브라우저).
  async function phone({ w = 390, h = 780, theme = 'light', text = 1, sw = 'ok' } = {}) {
    if (open) await open.context.close();
    t.net.swap = sw === 'hang' ? (path, body) => (path === '/sw.js' ? new Promise((done) => hung.push(done)) : body)
      : sw === 'fail' ? (path, body) => (path === '/sw.js' ? null : body)
        : null;
    open = await t.phone({ width: w, height: h });
    await open.context.addInitScript(([th, size, noSw]) => {
      if (location.protocol === 'about:') return;
      localStorage.setItem('ces2027.theme.v1', JSON.stringify(th));
      localStorage.setItem('ces2027.text.v1', JSON.stringify(size));
      if (noSw) delete Navigator.prototype.serviceWorker;
      // 담김 줄이 말한 것을 차례대로 적어 둔다(빈 것은 빼고). "다 담았다"가 처음 보인 그때 정말 담겨 있었는지도 같이 적는다.
      window.__saved = [];
      const look = () => {
        const now = document.querySelector('.fc-saved')?.textContent || '';
        if (!now || window.__saved[window.__saved.length - 1] === now) return;
        window.__saved.push(now);
        if (now.includes('다 담았다') && window.__kept === undefined) {
          window.__kept = null;
          caches.keys().then(async (names) => { const name = names.find((n) => /^ces2027-\d/.test(n)); window.__kept = name ? (await (await caches.open(name)).keys()).length : 0; });
        }
      };
      new MutationObserver(look).observe(document, { childList: true, subtree: true, characterData: true });
    }, [theme, text, sw === 'none']);
    await open.page.goto(`${t.url}#/find`, { waitUntil: 'domcontentloaded' });
    await open.page.locator('.fc-row').first().waitFor();
    return open.page;
  }
  const again = async (p) => { await p.goto('about:blank'); await p.goto(`${t.url}#/find`); await p.locator('.fc-row').first().waitFor(); };
  const until = (p, kind, timeout) => p.waitForFunction((k) => document.querySelector('.fc-saved')?.dataset.saved === k, kind, { timeout });
  const line = (p) => p.evaluate(() => {
    const saved = document.querySelector('.fc-saved');
    const color = (v) => { const i = document.createElement('i'); i.style.color = v; document.body.append(i); const c = getComputedStyle(i).color; i.remove(); return c; };
    const r = saved.getBoundingClientRect();
    return {
      text: saved.textContent, kind: saved.dataset.saved, role: saved.getAttribute('role'),
      color: getComputedStyle(saved).color, warn: color('var(--warn)'), size: parseFloat(getComputedStyle(saved).fontSize),
      weight: Number(getComputedStyle(saved).fontWeight),
      seen: r.top > 0 && r.bottom <= document.querySelector('.tabs').getBoundingClientRect().top,
      under: r.top >= document.querySelector('.fc-page h1').getBoundingClientRect().bottom - 1,
      over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });

  // 담는 중: 서비스 워커 파일이 아직 오지 않았다.
  let p = await phone({ sw: 'hang' });
  await p.waitForTimeout(3600);
  let v = await line(p);
  check(v.text === SAVING && v.kind === 'saving' && v.role === 'status' && v.color !== v.warn, `담는 중: "${v.text}" (조용한 보조 글자)`);
  check(v.under && v.seen, '담김 줄은 제목 바로 아래에 있고 스크롤 없이 보인다');
  await t.shot(p, 'hometip-4-saved-saving-390');
  hung.splice(0).forEach((done) => done(null));

  // 못 담았다: 담다가 끊겼다. 눈에 띄게.
  p = await phone({ sw: 'fail' });
  await until(p, 'late', 40000);
  v = await line(p);
  check(v.text === LATE && v.kind === 'late', `못 담았다: "${v.text}"`);
  // 알려진 것(2026-12-11): 옛 홈은 못 담은 줄을 굵은 경고색으로 보였는데, 첫 화면(.fc-saved)에는 그 꾸밈이 옮겨지지 않았다(app.css의 .homepage .saved만 있다).
  t.known(v.color === v.warn && v.weight >= 700, `못 담았다 · 담지 못하는 브라우저의 줄은 눈에 띄게(굵은 경고색) 보인다 (지금 굵기 ${v.weight} · ${v.size}px)`);
  check(!(await p.evaluate(() => window.__saved)).some((s) => s.includes('다 담았다')), '담지 못한 폰에서는 "다 담았다"가 한 번도 보이지 않았다');
  await t.shot(p, 'hometip-6-saved-late-390');

  // 다 담았다: 처음 여는 폰. "담는 중이다" → "다 담았다" 차례이고, "다 담았다"가 처음 보인 그때 담음에 파일이 다 들어 있었다.
  p = await phone();
  await until(p, 'ready', 90000);
  await p.waitForFunction(() => typeof window.__kept === 'number', null, { timeout: 5000 });
  v = await line(p);
  const first = await p.evaluate(() => ({ said: window.__saved, kept: window.__kept }));
  check(v.text === READY && v.color !== v.warn && first.said.join(' → ') === `${SAVING} → ${READY}` && first.kept > 100, `다 담았다: "${first.said.join(' → ')}" · 그때 담긴 파일 ${first.kept}개`);
  await t.shot(p, 'hometip-5-saved-ready-390');
  // 두 번째로 열 때(이미 담은 폰): "담는 중이다"가 잠깐도 비치지 않는다. 인터넷을 끊고 열어도 "다 담았다"다.
  await again(p);
  await until(p, 'ready', 8000);
  const second = await p.evaluate(() => window.__saved.join(' → '));
  t.net.up = false;
  await again(p);
  await until(p, 'ready', 8000);
  const cut = await p.evaluate(() => window.__saved.join(' → '));
  t.net.up = true;
  check(second === READY && cut === READY, `이미 담은 폰을 다시 열면 "담는 중이다" 없이 바로 "${second}"이고, 인터넷을 끊고 열어도 같다`);

  // 서비스 워커가 없는 브라우저: 안 된다고 말한다(눈에 띄게).
  p = await phone({ sw: 'none' });
  v = await line(p);
  check(v.text === NONE && v.kind === 'none', `담지 못하는 브라우저: "${v.text}"`);

  // 360px · 가장 큰 글자 · 밝게 · 어둡게에서 넘침 0
  for (const theme of ['light', 'dark']) for (const text of [1, 4]) {
    for (const [name, sw] of [['담지 못하는 브라우저', 'none'], ['못 담았다', 'fail']]) {
      p = await phone({ w: 360, h: 740, theme, text, sw });
      if (sw === 'fail') await until(p, 'late', 40000);
      v = await line(p);
      check(v.over <= 0 && v.seen, `360px · ${theme === 'light' ? '밝게' : '어둡게'} · 글자 ${text === 1 ? '기본' : '가장 크게'} · ${name}: 옆으로 넘치지 않고 담김 줄이 보인다`);
    }
  }
  check(t.outside.length === 0, `밖으로 나간 요청 0 (${t.outside.slice(0, 3).join(' ')})`);
});
