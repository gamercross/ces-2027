// 브라우저 시험: 길 안내(이동 안내 모드): 목적지까지 선 · 남은 거리 · 걷는 시간 · 방향, 걸으면 따라오고, 도착하면 "다녀왔다".
// 쓰는 법: node scripts/browser-nav.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<폴더>]  (틀: scripts/lib-browser.mjs)

import { run } from './lib-browser.mjs';

await run({ title: 'nav' }, async (t) => {
  let { page } = await t.phone({ route: false }); // 갈 곳은 시험이 고른 한 곳뿐이다
  const URL = t.url;
  const check = t.check;
  const api = (fn, arg) => page.evaluate(([src, a]) => { const m = document.querySelector('#view > .page').mapApi; return new Function('m', 'a', `return (${src})(m, a)`)(m, a); }, [fn.toString(), arg]);
  const bar = () => page.evaluate(() => { const n = document.querySelector('.navbar'); return n.hidden ? null : n.innerText; });
  const prepare = async () => {
    await page.context().grantPermissions(['geolocation']);
    await page.setViewportSize({ width: 360, height: 740 });
    await page.addInitScript(() => { try { localStorage.setItem('ces2027.theme.v1', JSON.stringify('light')); localStorage.setItem('ces2027.profile.v1', JSON.stringify({ nick: '시험', tag: 'stu', line: '', github: '', discord: '' })); } catch { /* 빈 쪽에는 저장 칸이 없다 */ } });
  };
  await prepare();
  await page.context().setGeolocation({ latitude: 36.1338, longitude: -115.1577, accuracy: 20 }); // LVCC 웨스트 홀 근처
  await page.goto(URL);
  await page.evaluate(async () => { for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister(); for (const k of await caches.keys()) await caches.delete(k); localStorage.removeItem('ces2027.where.v1'); localStorage.removeItem('ces2027.interests.v1'); });
  const row = await page.evaluate(async () => { const d = await (await fetch('data/exhibitors.json')).json(); const r = d.ex.find((x) => /@LVCC_N$/.test(x[7][0])); return { id: r[0], name: r[1], booth: r[7][0] }; });

  // 1. 카드의 "길 안내 시작": 내 위치(GPS)가 잡히면 선 · 거리 · 걷는 시간 · 방향
  await page.goto('about:blank');
  await page.goto(`${URL}#/map/at/${encodeURIComponent(row.id)}`);
  await page.locator('.sheet .card h2').waitFor({ timeout: 15000 });
  await page.waitForTimeout(1200);
  await page.getByRole('button', { name: '길 안내 시작' }).click();
  await page.waitForFunction(() => /걸어서/.test(document.querySelector('.navbar').innerText), null, { timeout: 15000 });
  let text = await bar();
  check(text.startsWith(`→ ${row.name}`) && /\d+m|km/.test(text) && /걸어서 \d+분/.test(text) && /(북|동|남|서)(북|동|남|서)?쪽/.test(text) && text.includes('끝내기'), `길 안내를 시작하면 아래 띠에 목적지 · 남은 거리 · 걷는 시간 · 방향 · 끝내기가 나온다 (${text.replace(/\n/g, ' · ')})`);
  check((await page.locator('.sheet').getAttribute('data-state')) === 'closed', '안내 중에는 카드가 접히고 지도가 넓게 보인다');
  // R77(12/6): 길 안내 선은 내 위치 층(맨 위)이 아니라 차례 선과 같은 높이(.route-nav, 번호 핀 · 글자 아래)에 그린다. 맨 위(#me-layer)에는 내 자리 점과 도착 핀만 있다.
  const lines = await page.evaluate(() => document.querySelectorAll('.route-nav polyline').length);
  check(lines >= 2, `내 위치에서 목적지까지 선이 그어진다 (${lines}줄)`);
  const under = await page.evaluate(() => {
    const world = document.querySelector('svg.map .world');
    const kids = [...world.children];
    const navAt = kids.indexOf(world.querySelector('.route-nav'));
    const meAt = kids.indexOf(world.querySelector('#me-layer'));
    const textAt = kids.findIndex((g) => g.getAttribute('font-weight') === '700');
    const ws = [...world.querySelectorAll('.route-nav polyline')].map((n) => Number(n.getAttribute('stroke-width')));
    return { navAt, meAt, textAt, onTop: world.querySelectorAll('#me-layer polyline').length, pin: world.querySelectorAll('#me-layer [data-endpin]').length, start: world.querySelectorAll('.route-nav [data-start]').length, max: Math.max(...ws), min: Math.min(...ws) };
  });
  check(under.navAt > 0 && under.navAt < under.textAt && under.textAt < under.meAt && under.onTop === 0 && under.pin === 1 && under.start === 1 && under.max <= 9.2 && under.min >= 3.2,
    `길 안내 선은 글자 · 핀 아래에 있고(층 ${under.navAt} < 글자 ${under.textAt} < 내 자리 ${under.meAt}) 굵기는 차례 선의 1.6배(3.2 ~ 7.2px) + 흰 테 2px(${under.min} ~ ${under.max}px), 시작 흰 점 하나 · 끝 핀 하나`);
  const fits = await api((m) => { const t = m.nav.spot; const v = m.view; return t.x > v[0] && t.x < v[2] && t.z > v[1] && t.z < v[3]; });
  check(fits, '내 자리와 목적지가 한 화면에 들어온다');
  const noScroll = await page.evaluate(() => document.documentElement.scrollWidth <= 360);
  check(noScroll, '360px 폭에서 옆으로 밀리지 않는다');
  await page.waitForTimeout(1800);
  await t.shot(page, `98-nav`);

  // 2. 걸으면(위치가 바뀌면) 내 자리를 새로 잡는다 (너무 빠른 점프는 버린다: 초속 3m)
  const lat0 = await page.evaluate(() => JSON.parse(localStorage.getItem('ces2027.where.v1') || 'null')?.lat);
  await page.waitForTimeout(5500);
  await page.context().setGeolocation({ latitude: 36.13392, longitude: -115.1577, accuracy: 20 });
  await page.waitForFunction((l) => { const w = JSON.parse(localStorage.getItem('ces2027.where.v1') || 'null'); return w && Math.abs(w.lat - l) > 0.00005; }, lat0, { timeout: 20000 });
  check(true, '걸어서 위치가 바뀌면 내 자리를 새로 잡는다 (5초마다 확인)');
  await page.context().setGeolocation({ latitude: 40.0, longitude: -115.1577, accuracy: 20 });
  await page.waitForTimeout(6500);
  const lat1 = await page.evaluate(() => JSON.parse(localStorage.getItem('ces2027.where.v1') || 'null')?.lat);
  check(lat1 < 36.2, '갑자기 수십 km를 뛴 위치는 버린다 (내 자리가 튀지 않는다)');
  await page.context().setGeolocation({ latitude: 36.13392, longitude: -115.1577, accuracy: 20 });

  // 3. 손으로 끌면 따라오기가 멈춘다
  await page.evaluate(() => { const svg = document.querySelector('svg.map'); const r = svg.getBoundingClientRect(); const f = (t, x) => svg.dispatchEvent(new PointerEvent(t, { pointerId: 1, clientX: x, clientY: r.top + 300, bubbles: true, pointerType: 'touch', isPrimary: true })); f('pointerdown', r.left + 200); for (let i = 1; i <= 6; i++) f('pointermove', r.left + 200 - i * 12); f('pointerup', r.left + 128); });
  await page.waitForTimeout(700);
  const v1 = await api((m) => m.view.slice());
  await page.context().setGeolocation({ latitude: 36.13396, longitude: -115.15771, accuracy: 20 });
  await page.waitForTimeout(6500);
  const v2 = await api((m) => m.view.slice());
  check(Math.abs(v2[0] - v1[0]) < 1 && Math.abs(v2[1] - v1[1]) < 1, '손으로 끌면 지도가 그 자리에 남는다 (위치가 바뀌어도 끌려가지 않는다)');

  // 4. 도착: 목적지 가까이로 맞추면 "도착했어요" + "다녀왔다"
  const spot = await api((m) => m.nav.spot);
  await page.evaluate((s) => { localStorage.setItem('ces2027.where.v1', JSON.stringify({ by: 'booth', campus: 'lvcc', place: 'LVCC_N', code: '1', x: s.x + 4, z: s.z + 4, at: Date.now() })); }, spot);
  await api((m) => m.drawMe());
  text = await bar();
  check(text && text.includes('도착했어요') && text.includes('다녀왔어요'), `목적지 가까이(30m 안)면 "도착했어요"와 "다녀왔어요"가 나온다 (${(text || '').replace(/\n/g, ' · ')})`);
  // 도착한 띠의 단추 글은 가장 큰 글자에서도 한 줄이다. 다음 차례가 있어 단추가 셋인 때(가장 좁다)를 본다.
  {
    const p = await t.phone({ route: false, width: 390 });
    const rows = await page.evaluate(async (first) => { const d = await (await fetch('data/exhibitors.json')).json(); return [first, d.ex.find((x) => x[0] !== first && /@LVCC_N$/.test(x[7][0]))[0]]; }, row.id);
    await p.page.goto(`${URL}#/find`);
    await p.page.evaluate(([ids, s]) => {
      localStorage.setItem('ces2027.interests.v1', JSON.stringify(ids.map((id) => ({ id, day: 1 }))));
      localStorage.setItem('ces2027.text.v1', '4');
      localStorage.setItem('ces2027.where.v1', JSON.stringify({ by: 'booth', campus: 'lvcc', place: 'LVCC_N', code: '1', x: s.x + 4, z: s.z + 4, at: Date.now() }));
    }, [rows, spot]);
    const bad = [], most = [];
    for (const width of [320, 360, 390]) {
      await p.page.setViewportSize({ width, height: 844 });
      await p.page.goto('about:blank');
      await p.page.goto(`${URL}#/map/go/${encodeURIComponent(row.id)}`);
      await p.page.locator('.nav-actions .btn', { hasText: '다녀왔어요' }).waitFor({ timeout: 15000 });
      await p.page.waitForTimeout(900);
      const got = await p.page.evaluate(() => [...document.querySelectorAll('.nav-actions .btn')].map((b) => {
        const range = document.createRange(); range.selectNodeContents(b);
        const r = b.getBoundingClientRect(), tab = document.querySelector('.tabs')?.getBoundingClientRect().top ?? innerHeight;
        return { text: b.textContent, lines: new Set([...range.getClientRects()].map((q) => Math.round(q.top))).size, cut: b.scrollWidth > b.clientWidth + 1 || r.right > innerWidth || r.left < 0, under: r.bottom > tab + 1 };
      }));
      most.push(got.length);
      for (const g of got) if (g.lines !== 1 || g.cut || g.under) bad.push(`${width}px ${JSON.stringify(g)}`);
      await t.shot(p.page, `arrived-${width}`);
    }
    check(!bad.length && most.every((n) => n === 3), `도착한 띠: 가장 큰 글자에서 단추 셋의 글이 갈리거나 잘리지 않고 탭 줄에 가리지 않는다 (단추 ${most.join(' · ')}${bad.length ? ` · ${bad.join(' / ')}` : ''})`);
    await p.context.close();
  }
  await page.getByRole('button', { name: '끝내기' }).click();
  check((await bar()) === null || !(await bar()).includes('끝내기'), '끝내기를 누르면 안내 띠가 사라진다');

  // 5. 지도의 "다음 갈 곳": 관심 회사가 있으면 띠에서 바로 안내를 시작한다
  await page.evaluate((r) => { localStorage.setItem('ces2027.interests.v1', JSON.stringify([{ id: r.id, day: 1 }])); localStorage.removeItem('ces2027.where.v1'); }, row);
  await page.goto('about:blank');
  await page.goto(`${URL}#/map`);
  await page.waitForFunction(() => document.querySelectorAll('g[data-pin]').length === 1, null, { timeout: 15000 });
  await page.waitForTimeout(600);
  text = await bar();
  check(text && text.includes('다음 갈 곳') && text.includes(row.name) && text.includes('길 안내'), `관심 회사가 있으면 지도 아래 띠에 "다음 갈 곳"과 "길 안내"가 있다 (${(text || '').replace(/\n/g, ' · ')})`);
  await page.getByRole('button', { name: '길 안내', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('.navbar').innerText.startsWith('→'), null, { timeout: 15000 });
  check(true, '"길 안내"를 누르면 그 회사로 안내가 시작된다');
  // 갈 곳 탭의 "길 안내" 링크(#/map/go/<회사>)
  await page.goto('about:blank');
  await page.goto(`${URL}#/map/go/${encodeURIComponent(row.id)}`);
  await page.waitForFunction(() => document.querySelector('.navbar') && /^→/.test(document.querySelector('.navbar').innerText), null, { timeout: 15000 });
  check(true, '#/map/go/<회사> 주소로 오면 바로 길 안내가 시작된다');

  // 6. 폰이 라스베이거스 밖이면(서울) 띠가 그 까닭과 거리를 말하고 구글맵을 준다. 카드에는 "다른 캠퍼스"가 아니라 "전시장 밖" (폰 확인 2차 C · D)
  // 새 창에서 본다: 앱은 30초 안에 잡은 위치를 다시 쓰는데(maximumAge), 흉내 낸 WebKit은 앞의 라스베이거스 위치를 계속 돌려준다.
  await page.context().close();
  ({ page } = await t.phone({ route: false }));
  await prepare();
  await page.context().setGeolocation({ latitude: 37.5665, longitude: 126.978, accuracy: 30 });
  await page.goto('about:blank');
  await page.goto(`${URL}#/map/go/${encodeURIComponent(row.id)}`);
  await page.waitForFunction(() => /전시장 밖/.test(document.querySelector('.navbar')?.innerText || ''), null, { timeout: 15000 });
  text = await bar();
  const farLink = await page.locator('.navbar a', { hasText: '구글맵' }).getAttribute('href');
  check(/가장 가까운 전시장까지 약 [\d,]+km/.test(text) && text.includes('다시 잡기') && text.includes('끝내기') && /^https:\/\/www\.google\.com\/maps\/dir\//.test(farLink || ''), `라스베이거스 밖이면 띠에 "전시장 밖 · 거리"와 다시 잡기 · 구글맵 · 끝내기가 나온다 (${text.replace(/\n/g, ' · ')})`);
  const fits360 = await page.evaluate(() => { const n = document.querySelector('.navbar'); return document.documentElement.scrollWidth <= 360 && [...n.querySelectorAll('.nav-actions .btn')].every((b) => b.getBoundingClientRect().height >= 44 && b.scrollWidth <= b.clientWidth + 1); });
  check(fits360, '띠의 단추 셋이 360px 안에 들고 글자가 잘리지 않는다 (누르는 곳 44px 이상)');
  await page.waitForTimeout(900);
  await t.shot(page, `98b-nav-far`);
  await page.getByRole('button', { name: '끝내기' }).click();
  await page.goto('about:blank');
  await page.goto(`${URL}#/map/at/${encodeURIComponent(row.id)}`);
  await page.locator('.sheet .card h2').waitFor({ timeout: 15000 });
  const way = await page.locator('.card-way').innerText();
  check(way.includes('전시장 밖이에요') && !way.includes('다른 캠퍼스'), `카드의 "여기까지 길"도 "전시장 밖"이라고 말한다 (${way.split('\n')[1] || way})`);

  // 7. 위치를 못 쓸 때(허락하지 않음): 판 안에 "가까운 부스 번호" 칸 + 맞추기가 바로 있다 (2026-11-24, 편의성 점검 6절 2번. 예전에는 GPS 다시 묻기만 있고 칸은 두 화면 아래였다)
  const others = await page.evaluate(async () => { const d = await (await fetch('data/exhibitors.json')).json(); const one = (h) => d.ex.filter((x) => x[7].length === 1 && x[7][0].endsWith(`@${h}`)); return { near: one('LVCC_N')[1][7][0].split('@')[0], far: one('VEN_G')[0][0] }; });
  // 판을 재는 것: 글 · 단추 · 보이는 칸 · 탭 위에 다 보이는지 · 44px · 안 잘림 · 화면에 보이는 검정 단추 수
  const panel = () => page.evaluate(() => {
    const n = document.querySelector('.navbar'); const r = n.getBoundingClientRect(); const tabs = innerHeight - document.querySelector('.tabs').offsetHeight;
    const shown = (x) => { const q = x.getBoundingClientRect(); return q.width > 0 && q.height > 0; };
    return { sub: n.querySelector('.nav-sub').textContent, acts: [...n.querySelectorAll('.nav-actions > *')].map((b) => b.textContent), form: shown(n.querySelector('.nav-form')),
      inputs: [...document.querySelectorAll('input[aria-label="가까운 부스 번호"]')].filter(shown).length, inside: r.top >= 0 && r.bottom <= tabs + 1 && document.documentElement.scrollWidth <= innerWidth,
      small: [...n.querySelectorAll('button, a, input')].filter((b) => shown(b) && (b.getBoundingClientRect().height < 43.5 || b.getBoundingClientRect().width < 43.5)).length,
      cut: [...n.querySelectorAll('.btn')].filter((b) => b.scrollWidth > b.clientWidth + 1).length,
      blacks: [...document.querySelectorAll('.btn:not(.ghost)')].filter((b) => { const q = b.getBoundingClientRect(); return q.width > 0 && q.top >= 0 && q.bottom <= tabs + 1; }).length };
  });
  const go = async (id) => { await page.goto('about:blank'); await page.goto(`${URL}#/map/go/${encodeURIComponent(id)}`); await page.waitForFunction(() => /^→/.test(document.querySelector('.navbar')?.innerText || '') && !/받는 중/.test(document.querySelector('.navbar .nav-sub')?.textContent || ''), null, { timeout: 15000 }); await page.waitForTimeout(700); };
  await page.evaluate(() => { localStorage.removeItem('ces2027.where.v1'); });
  await page.context().clearPermissions();
  await go(row.id);
  let p = await panel();
  check(p.sub === '위치를 못 써요. 부스 번호 적기' && p.form && p.inputs === 1 && p.acts.join(' · ') === '끝내기' && p.blacks === 1 && p.inside && p.small === 0 && p.cut === 0, `위치를 못 쓰면 판이 한 줄로 말하고 판 안에 부스 번호 칸 + 맞추기(검정 하나) · 끝내기가 있다. 같은 칸은 화면에 하나다 (${p.sub} / ${p.acts.join(' · ')})`);
  await t.shot(page, `202-guide-nogps-360`);
  await page.locator('.navbar input').fill('없는번호zz');
  await page.locator('.navbar .nav-form .btn').click();
  await page.waitForTimeout(300);
  p = await panel();
  check(p.form && (/찾지 못했어요/.test(p.sub) || /걸어서/.test(p.sub)), `번호가 틀리면 판이 그 자리에서 말한다 (${p.sub})`);
  await page.locator('.navbar input').fill(others.near);
  await page.locator('.navbar input').press('Enter');
  await page.waitForFunction(() => /걸어서 \d+분/.test(document.querySelector('.navbar .nav-sub')?.textContent || ''), null, { timeout: 15000 });
  p = await panel();
  const fitted = await page.evaluate(() => ({ by: JSON.parse(localStorage.getItem('ces2027.where.v1') || 'null')?.by, lines: document.querySelectorAll('.route-nav polyline').length }));
  check(!p.form && p.inputs === 1 && fitted.by === 'booth' && fitted.lines >= 2 && p.acts.join(' · ') === '끝내기', `번호를 적고 맞추면(누른 수 2, 굴리지 않는다) 판이 거리 · 분으로 바뀌고 선이 그어진다 (${p.sub})`);
  await page.waitForTimeout(900);
  await t.shot(page, `203-guide-fitted-360`);

  // 8. 다른 캠퍼스: 판에 "구글맵으로 가기"(화면의 검정 단추 하나) + "끝내기". 셔틀 화면은 #129에서 없어져 그 단추도 없다.
  await page.evaluate((id) => localStorage.setItem('ces2027.interests.v1', JSON.stringify([{ id, day: 1 }])), others.far);
  await go(others.far);
  p = await panel();
  const far = await page.evaluate(() => { const n = document.querySelector('.navbar'); const a = [...n.querySelectorAll('.nav-actions a')]; return { maps: a[0]?.href || '', black: a[0]?.className === 'btn', below: [...document.querySelectorAll('.panel a')].filter((x) => x.textContent === '구글맵 길찾기' && x.getBoundingClientRect().width > 0).length }; });
  check(/다른 캠퍼스/.test(p.sub) && p.acts.join(' · ') === '구글맵으로 가기 · 끝내기' && /^https:\/\/www\.google\.com\/maps\/dir\//.test(far.maps) && far.black && p.blacks === 1 && p.inside && p.small === 0 && p.cut === 0 && far.below === 0, `다른 캠퍼스면 판에 구글맵으로 가기(검정 하나, Maps URLs) · 끝내기가 있고, 아래 묶음의 같은 구글맵 단추는 겹쳐 보이지 않는다 (${p.sub})`);
  await t.shot(page, `204-guide-far-360`);

  // 9. 360 · 390px × 밝게 · 어둡게 × 글자 네 단계: 두 판 모두 탭 위에 다 보이고, 옆으로 안 밀리고, 누르는 곳 44px 이상, 글자 안 잘림, 보이는 검정 단추 하나
  await page.addInitScript(() => { try { const l = JSON.parse(sessionStorage.getItem('__look') || 'null'); if (l) { localStorage.setItem('ces2027.theme.v1', JSON.stringify(l.theme)); localStorage.setItem('ces2027.text.v1', JSON.stringify(l.text)); } } catch { /* 없으면 그대로 */ } });
  for (const W of [360, 390]) for (const theme of ['light', 'dark']) for (const size of [1, 2, 3, 4]) {
    await page.setViewportSize({ width: W, height: 740 });
    await page.evaluate((l) => { sessionStorage.setItem('__look', JSON.stringify(l)); localStorage.removeItem('ces2027.where.v1'); }, { theme, text: size });
    await go(row.id);
    const a = await panel();
    if (W === 360 && ((theme === 'dark' && size === 1) || (theme === 'light' && size === 4))) await t.shot(page, `202-guide-nogps-${theme === 'dark' ? 'dark' : 'text4'}-360`);
    await page.locator('.navbar input').fill(others.near);
    await page.locator('.navbar input').press('Enter');
    await page.waitForFunction(() => /걸어서 \d+분/.test(document.querySelector('.navbar .nav-sub')?.textContent || ''), null, { timeout: 15000 });
    await go(others.far);
    const b = await panel();
    if (W === 360 && ((theme === 'dark' && size === 1) || (theme === 'light' && size === 4))) await t.shot(page, `204-guide-far-${theme === 'dark' ? 'dark' : 'text4'}-360`);
    const ok = (x) => x.inside && x.small === 0 && x.cut === 0 && x.blacks === 1;
    check(ok(a) && a.form && ok(b) && b.acts.length === 2, `${W}px ${theme === 'dark' ? '어둡게' : '밝게'} 글자 ${size}: 위치를 못 쓸 때의 판 · 다른 캠퍼스의 판이 탭 위에 다 보이고 44px 이상 · 안 잘림 · 검정 단추 하나`);
  }
  await page.evaluate(() => { sessionStorage.removeItem('__look'); localStorage.setItem('ces2027.text.v1', JSON.stringify(1)); });
  await page.setViewportSize({ width: 360, height: 740 });
  await page.context().grantPermissions(['geolocation']);
  await page.evaluate(() => { localStorage.removeItem('ces2027.interests.v1'); localStorage.removeItem('ces2027.where.v1'); });
});
