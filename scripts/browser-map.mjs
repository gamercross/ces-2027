// 브라우저 시험: 다시 짓기 4단계: 지도 자세히. 360 x 740 · 390 x 780 폰 크기, 밝게.
// 쓰는 법: node scripts/browser-map.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<폴더>]  (틀: scripts/lib-browser.mjs)

import { run } from './lib-browser.mjs';

await run({ title: 'map' }, async (t) => {
  const { page } = await t.phone({ route: false }); // 갈 곳이 아직 없는 폰: 홀로 가까이 가야 그 홀 자료를 받는다
  const URL = t.url;
  const info = [];
  const check = t.check;
  const api = (fn, arg) => page.evaluate(([src, a]) => { const m = document.querySelector('#view > .page').mapApi; return new Function('m', 'a', `return (${src})(m, a)`)(m, a); }, [fn.toString(), arg]);
  const shot = (name) => t.shot(page, name.replace(/\.png$/, ''));
  const settle = (ms = 900) => page.waitForTimeout(ms);
  // 글자 점검: 화면 안 글자의 크기(px)와 겹침
  const labelsReport = () => api((m) => {
    const svg = m.board; const r = svg.getBoundingClientRect(); const unit = (m.view[2] - m.view[0]) / r.width;
    const texts = [...svg.querySelectorAll('g[pointer-events="none"] text')].map((t) => { const b = t.getBoundingClientRect(); return { s: t.textContent, px: parseFloat(t.getAttribute('font-size')) / unit, x: b.x, y: b.y, w: b.width, h: b.height }; })
      .filter((b) => b.x >= r.left - 1 && b.x + b.w <= r.right + 1 && b.y >= r.top - 1 && b.y + b.h <= r.bottom + 1);
    let overlap = 0;
    for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) { const a = texts[i], b = texts[j]; if (a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5) overlap++; }
    return { n: texts.length, minPx: Math.round(Math.min(...texts.map((t) => t.px), 99) * 10) / 10, overlap, sample: texts.slice(0, 6).map((t) => t.s) };
  });
  const noSideScroll = async (what) => { const W = page.viewportSize().width; check(await page.evaluate((w) => document.documentElement.scrollWidth <= w, W), `${what}: ${W}px 폭에서 옆으로 밀리지 않는다`); };
  // 손짓 흉내(pointer 이벤트): 끌기 · 두 손가락 벌리기 · 두 번 톡
  const fire = (type, id, x, y) => page.evaluate(([t, i, px, py]) => document.querySelector('svg.map').dispatchEvent(new PointerEvent(t, { pointerId: i, clientX: px, clientY: py, bubbles: true, pointerType: 'touch', isPrimary: i === 1 })), [type, id, x, y]);
  const center = async () => { const b = await page.locator('svg.map').boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height * 0.55, b }; };

  await page.addInitScript(() => { localStorage.setItem('ces2027.theme.v1', JSON.stringify('light')); localStorage.setItem('ces2027.profile.v1', JSON.stringify({ nick: '시험', tag: 'stu', line: '', github: '', discord: '' })); });
  for (const [W, H] of [[360, 740], [390, 780]]) {
    await page.setViewportSize({ width: W, height: H });
    await page.goto(URL);
    await page.evaluate(async () => { for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister(); for (const k of await caches.keys()) await caches.delete(k); localStorage.removeItem('ces2027.interests.v1'); });
    await page.goto('about:blank');
    await page.goto(`${URL}#/map`);
    await page.locator('svg.map').waitFor();
    await settle(1800);
    const tag = `${W}px`;

    // 1. 캠퍼스 단계: 캠퍼스 이름 · 홀 이름, 13px 이상, 겹침 없음, 홀 칩 한 줄
    let lr = await labelsReport();
    check((await api((m) => m.level)) === 'campus' && lr.n >= 5 && lr.minPx >= 13 && lr.overlap === 0, `${tag} 캠퍼스 단계: 홀 · 캠퍼스 이름 ${lr.n}개, 가장 작은 글자 ${lr.minPx}px(13px 이상), 겹침 ${lr.overlap}`);
    const chipN = await page.locator('.chip-go').count();
    check(chipN >= 9 && (await page.locator('.chips').evaluate((n) => getComputedStyle(n).flexWrap === 'nowrap')) && (await page.locator('.mapx').evaluate((n) => n.getBoundingClientRect().height)) >= 440, `${tag} 위에 홀 칩 한 줄(${chipN}개)과 화면을 채우는 지도 칸`);
    await noSideScroll(`${tag} 캠퍼스 단계`);
    if (W === 360) await shot('91-after-campus.png');

    // 2. 홀 바로 가기 → 홀 단계: 홀 이름 · 큰 회사 이름
    await page.getByRole('button', { name: '노스', exact: true }).click();
    await settle(1500);
    lr = await labelsReport();
    check((await api((m) => m.level)) === 'hall' && lr.n >= 2 && lr.sample.includes('노스 홀') && lr.minPx >= 13 && lr.overlap === 0, `${tag} 홀 단계(노스 칩): 이름 ${lr.n}개 · ${lr.sample.slice(0, 3).join(' / ')} · 가장 작은 글자 ${lr.minPx}px · 겹침 ${lr.overlap}`);
    check((await page.evaluate(() => performance.getEntriesByType('resource').some((r) => /data\/halls\/LVCC_N\.json/.test(r.name)))), `${tag} 노스 홀로 가까이 가자 그 홀의 자료(data/halls/LVCC_N.json)만 받았다`);
    check(!(await page.evaluate(() => performance.getEntriesByType('resource').some((r) => /data\/exhibitors\.json/.test(r.name)))), `${tag} 전시사 전체 자료는 아직 받지 않았다`);
    await noSideScroll(`${tag} 홀 단계`);
    await shot(W === 360 ? '92-after-hall.png' : '96-after-hall-390.png');

    // 3. 두 번 톡 → 부스 단계. 12/20(R86)부터 확대해도 부스 번호 · 회사 이름은 나오지 않는다(전에는 나오는 것을 봤다). 자세한 것은 browser-names.mjs
    const c = await center();
    const w0 = await api((m) => m.view[2] - m.view[0]);
    await fire('pointerdown', 1, c.x, c.y); await fire('pointerup', 1, c.x, c.y);
    await page.waitForTimeout(90);
    await fire('pointerdown', 1, c.x, c.y); await fire('pointerup', 1, c.x, c.y);
    await settle(1300);
    const w1 = await api((m) => m.view[2] - m.view[0]);
    lr = await labelsReport();
    check(w1 < w0 * 0.6 && (await api((m) => m.level)) === 'booth' && lr.n >= 1 && lr.minPx >= 13 && lr.overlap === 0 && !lr.sample.some((s) => /\d{4,5}/.test(s)), `${tag} 두 번 톡으로 부스 단계: 부스 번호 · 회사 이름은 나오지 않고 홀 이름 ${lr.n}개 · ${lr.sample.slice(0, 2).join(' / ')} · 가장 작은 글자 ${lr.minPx}px · 겹침 ${lr.overlap}`);
    if (W === 360) await shot('93-after-booth.png');

    // 4. 한 손가락 끌기 · 두 손가락 벌리기
    const c0 = await api((m) => [(m.view[0] + m.view[2]) / 2, (m.view[1] + m.view[3]) / 2]);
    const wBefore = await api((m) => m.view[2] - m.view[0]);
    await fire('pointerdown', 1, c.x, c.y);
    for (let i = 1; i <= 8; i++) await fire('pointermove', 1, c.x - i * 10, c.y);
    await fire('pointerup', 1, c.x - 80, c.y);
    await settle(500);
    const c1 = await api((m) => [(m.view[0] + m.view[2]) / 2, (m.view[1] + m.view[3]) / 2]);
    const wAfter = await api((m) => m.view[2] - m.view[0]);
    check(c1[0] - c0[0] > 20 && Math.abs(wAfter - wBefore) < 1, `${tag} 한 손가락 끌기: 지도가 손가락 반대로 ${Math.round(c1[0] - c0[0])}칸 움직이고 크기는 그대로다`);
    await fire('pointerdown', 1, c.x - 30, c.y); await fire('pointerdown', 2, c.x + 30, c.y);
    for (let i = 1; i <= 6; i++) { await fire('pointermove', 1, c.x - 30 - i * 8, c.y); await fire('pointermove', 2, c.x + 30 + i * 8, c.y); }
    await fire('pointerup', 1, c.x - 80, c.y); await fire('pointerup', 2, c.x + 80, c.y);
    await settle(500);
    const wPinch = await api((m) => m.view[2] - m.view[0]);
    check(wPinch < wAfter * 0.75, `${tag} 두 손가락 벌리기: 칸 너비 ${Math.round(wAfter)} → ${Math.round(wPinch)} (가까이)`);

    // 5. 부스 칸을 누르면 아래에서 카드가 올라온다 (자리는 짐작 · 고르기 · 길 · 공식 링크)
    await api((m) => m.fit(m.pad([m.L.list.find((p) => p.k === 'LVCC_N').world[0][0] + 60, m.L.list.find((p) => p.k === 'LVCC_N').world[0][1] + 10, m.L.list.find((p) => p.k === 'LVCC_N').world[0][0] + 220, m.L.list.find((p) => p.k === 'LVCC_N').world[0][1] + 140], 0)));
    await settle(1300);
    const dot = await api((m) => {
      const r = m.board.getBoundingClientRect();
      const one = [...document.querySelectorAll('rect[data-key]')].map((c) => ({ c, key: c.dataset.key })).filter((d) => (m.boothEx.get(d.key) || []).length === 1);
      for (const d of one) { const b = d.c.getBoundingClientRect(); if (b.y > r.top + 150 && b.y < r.bottom - 330 && b.x > r.left + 20 && b.x < r.right - 70) return { x: b.x + b.width / 2, y: b.y + b.height / 2, key: d.key, name: m.boothEx.get(d.key)[0][1] }; }
      return null;
    });
    check(!!dot, `${tag} 눌러 볼 부스 칸이 있다`);
    await page.mouse.click(dot.x, dot.y);
    await page.locator('.sheet .card h2').waitFor();
    await settle(900);
    const cardInfo = await page.evaluate(() => ({ h2: document.querySelector('.sheet .card h2').textContent, state: document.querySelector('.sheet').dataset.state, text: document.querySelector('.sheet').innerText, h2px: parseFloat(getComputedStyle(document.querySelector('.sheet .card h2')).fontSize), sheetH: Math.round(document.querySelector('.sheet').getBoundingClientRect().height), mapH: Math.round(document.querySelector('.mapx').getBoundingClientRect().height) }));
    check(cardInfo.h2 === dot.name && cardInfo.state === 'half' && cardInfo.text.includes('자리는 짐작') && cardInfo.text.includes('☆ 고르기') && cardInfo.text.includes('여기까지 길') && cardInfo.text.includes('길 안내 시작') && cardInfo.text.includes('공식 링크') && cardInfo.h2px >= 24, `${tag} 부스를 누르면 반쯤 올라온 카드: ${cardInfo.h2}(${cardInfo.h2px}px) · 부스 · 홀 · 자리는 짐작 · 고르기 · 길 안내 시작 · 공식 링크`);
    const spotShown = await page.evaluate(() => { const s = document.querySelector('.sheet').getBoundingClientRect(); const d = document.querySelector('rect[data-key].on, rect[data-key]'); const b = [...document.querySelectorAll('rect[data-key]')].map((c) => c.getBoundingClientRect()).filter((r2) => r2.y > 120 && r2.y < s.top - 10); return b.length; });
    check(spotShown > 0, `${tag} 카드가 올라와도 위의 지도에 부스 칸이 보인다 (${spotShown}개)`);
    await noSideScroll(`${tag} 카드`);
    await shot(W === 360 ? '94-after-card.png' : '97-after-card-390.png');

    // 6. 카드 끌어올림 · 고르기 (날짜에 넣는 "갈 곳" 화면은 #129에서 없어졌다)
    await page.locator('.sheet-grip').click();
    await page.waitForTimeout(400);
    check((await page.locator('.sheet').getAttribute('data-state')) === 'full', `${tag} 손잡이를 누르면 끝까지 올라온다`);
    await page.locator('.sheet-grip').click();
    await page.waitForTimeout(400);
    await page.getByRole('button', { name: '☆ 고르기' }).click();
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('ces2027.interests.v1') || '[]'));
    check(stored.length === 1 && !!stored[0].id && (await page.getByRole('button', { name: '★ 고름 · 빼기' }).count()) === 1, `${tag} 고르기를 누르면 폰에 남고 단추가 "★ 고름 · 빼기"로 바뀐다 (${JSON.stringify(stored[0] || null)})`);
    await page.waitForTimeout(500);
    check((await page.locator('g[data-pin]').count()) === 1, `${tag} 고른 회사에 번호 점이 찍힌다`);

    // 7. 손잡이를 아래로 끌면 한 줄로 줄어들고, 닫기(×)로 닫는다 (R74, 2026-12-05: 전에는 아래로 끌면 닫혔다. 지도를 보면서 고른 곳을 잃지 않게 한 줄로 남긴다)
    await page.evaluate(() => { const g = document.querySelector('.sheet-grip'); const r = g.getBoundingClientRect(); const f = (t, y) => g.dispatchEvent(new PointerEvent(t, { pointerId: 5, clientX: r.x + 20, clientY: y, bubbles: true })); f('pointerdown', r.y + 10); f('pointermove', r.y + 120); f('pointermove', r.y + 260); f('pointerup', r.y + 260); });
    await page.waitForTimeout(500);
    const peeked = await page.evaluate(() => { const s = document.querySelector('.sheet'); const m = document.querySelector('.mapx').getBoundingClientRect(); return { state: s.dataset.state, shown: Math.round(m.bottom - s.getBoundingClientRect().top), title: !!s.querySelector('h2')?.innerText }; });
    check(peeked.state === 'peek' && peeked.shown >= 64 && peeked.shown <= 140 && peeked.title, `${tag} 손잡이를 아래로 끌면 카드가 한 줄로 줄어든다(보이는 높이 ${peeked.shown}px, 이름은 남는다)`);
    await page.locator('.sheet-close').click();
    await page.waitForTimeout(400);
    check((await page.locator('.sheet').getAttribute('data-state')) === 'closed', `${tag} 닫기(×)를 누르면 카드가 닫히고 판은 처음의 한 줄로 돌아간다`);

    // 8. 찾기: 이름으로 찾아 고르면 그 부스로 날아가 카드가 열린다
    await page.locator('.find-field input').fill('1NCE');
    await page.locator('.results .result').first().waitFor({ timeout: 8000 });
    const hit = await page.locator('.results .result').first().innerText();
    if (W === 360) await shot('95-after-search.png');
    await page.locator('.results .result').first().click();
    await page.locator('.sheet .card h2').waitFor();
    await settle(1300);
    check((await page.locator('.sheet .card h2').innerText()).includes('1NCE') && (await api((m) => m.level)) === 'booth', `${tag} 찾기: "1NCE" → ${hit.replace(/\n/g, ' · ')} → 그 부스로 날아가 카드가 열린다`);
    // 부스 번호로 찾기
    await page.locator('.find-field input').fill('14731');
    await page.locator('.results .result').first().waitFor({ timeout: 8000 });
    check((await page.locator('.results .result').first().innerText()).includes('1NCE'), `${tag} 부스 번호(14731)로 찾으면 그 회사가 나온다`);
    await page.locator('.find-field input').fill('');
  }

  // 8b. 내 갈 곳: 같은 날 회사 둘이면 번호 점 둘과 차례대로 이은 선
  const two = await page.evaluate(async () => { const d = await (await fetch('data/exhibitors.json')).json(); return d.ex.filter((r) => r[7].length && /@LVCC_N$/.test(r[7][0])).slice(0, 2).map((r) => ({ id: r[0], name: r[1] })); });
  await page.evaluate((two2) => localStorage.setItem('ces2027.interests.v1', JSON.stringify(two2.map((x) => ({ id: x.id, day: 1 })))), two);
  await page.goto('about:blank');
  await page.goto(`${URL}#/map`);
  await page.locator('svg.map').waitFor();
  await page.waitForFunction(() => document.querySelectorAll('g[data-pin]').length === 2, null, { timeout: 15000 });
  await page.waitForFunction(() => document.querySelector('svg.map polyline[stroke-linecap="round"]'), null, { timeout: 3000 }).catch(() => {}); // 선은 번호보다 조금(0.1초 안) 늦게 그려질 수 있다
  const lines2 = await page.evaluate(() => ({ pins: [...document.querySelectorAll('g[data-pin] text')].map((x) => x.textContent), lines: document.querySelectorAll('svg.map polyline[stroke-linecap="round"]').length, chip: [...document.querySelectorAll('.chip-go')].some((c) => c.textContent === '내 갈 곳') }));
  check(lines2.pins.join() === '1,2' && lines2.lines >= 1 && lines2.chip, `내 갈 곳: 번호 점 ${lines2.pins.join('·')}과 선 ${lines2.lines}줄, 칩에 "내 갈 곳"이 생긴다`);
  await page.getByRole('button', { name: '내 갈 곳', exact: true }).click();
  await settle(1500);
  const nm = await labelsReport();
  check(nm.sample.length > 0 && nm.minPx >= 13 && nm.overlap === 0, `"내 갈 곳" 칩: 관심 회사 이름이 늘 보인다 (${nm.sample.slice(0, 2).join(' / ')})`);
  // 8b-4. 지도를 연 바로 뒤 다른 화면으로 갔다: 떠난 지도는 전시사 자료를 받지도 셈하지도 않는다. 받는 도중에 떠나도 같다.
  for (const [ko, during] of [['열자마자', false], ['받는 도중에', true]]) {
    const p = await t.phone({ route: false, serviceWorkers: 'block', init: (list) => { localStorage.setItem('ces2027.interests.v1', JSON.stringify(list)); window.requestIdleCallback = (f) => setTimeout(() => f({ didTimeout: true, timeRemaining: () => 0 }), 600); }, initArg: two.map((x) => ({ id: x.id, day: 1 })) });
    let asked = 0;
    await p.page.route('**/data/exhibitors.json', async (r) => { asked += 1; await new Promise((ok) => { setTimeout(ok, 1500); }); await r.continue().catch(() => {}); });
    await p.page.goto(`${URL}#/map`);
    await p.page.waitForFunction(() => { window.__left = document.querySelector('#view > .page')?.mapApi; return !!window.__left; });
    if (during) { const end = Date.now() + 8000; while (!asked && Date.now() < end) await p.page.waitForTimeout(50); }
    const before = asked;
    await p.page.evaluate(() => { location.hash = '#/record'; });
    await p.page.locator('.record-page').waitFor();
    await p.page.waitForTimeout(3500);
    const n = await p.page.evaluate(() => window.__left.rows.size);
    check(n === 0 && asked === before && before === (during ? 1 : 0), `${ko} 다른 화면으로 가면 떠난 지도가 전시사 자료를 셈하지 않는다 (물은 수 ${asked} · 셈한 회사 ${n})`);
    await p.context.close();
  }
  // 8b-2. 브라우저가 빈 틈(requestIdleCallback)을 알려 주지 않아도 번호와 "다음 갈 곳"이 뜬다. 기한을 준 부름만 그 기한에 부르고, 기한이 없는 부름은 끝내 부르지 않는 폰으로 본다.
  const busy = await t.phone({ route: false, init: (list) => {
    localStorage.setItem('ces2027.interests.v1', JSON.stringify(list));
    window.requestIdleCallback = (f, o) => (o?.timeout ? setTimeout(() => f({ didTimeout: true, timeRemaining: () => 0 }), o.timeout) : 0);
  }, initArg: two.map((x) => ({ id: x.id, day: 1 })) });
  await busy.page.goto(`${URL}#/map`);
  await busy.page.locator('svg.map').waitFor();
  const came = await busy.page.waitForFunction(() => document.querySelectorAll('g[data-pin]').length === 2 && /다음 갈 곳/.test(document.querySelector('.navbar:not([hidden])')?.innerText || ''), null, { timeout: 15000 }).then(() => true, () => false);
  check(came, '브라우저가 빈 틈을 알려 주지 않아도 내 갈 곳의 번호와 "다음 갈 곳"이 뜬다');
  await busy.context.close();
  // 8b-3. 전시사 자료를 첫 번에 못 받았다: 끊긴 동안 되풀이해 묻지 않고, 다시 이어지면 한 번 더 받아 번호가 선다. 지도를 다시 열어도 받는다.
  {
    const p = await t.phone({ route: false, serviceWorkers: 'block', init: (list) => localStorage.setItem('ces2027.interests.v1', JSON.stringify(list)), initArg: two.map((x) => ({ id: x.id, day: 1 })) });
    let broken = true, asked = 0;
    await p.page.route('**/data/exhibitors.json', (r) => { asked += 1; return broken ? r.abort() : r.continue(); });
    await p.page.route('**/data/halls/*.json', (r) => (broken ? r.abort() : r.continue()));
    const pins = () => p.page.locator('g[data-pin]').count();
    const wait = (n) => p.page.waitForFunction((k) => document.querySelectorAll('g[data-pin]').length === k, n, { timeout: 8000 }).then(() => true, () => false);
    await p.page.goto(`${URL}#/map`);
    await p.page.locator('svg.map').waitFor();
    await p.page.waitForTimeout(6000);
    const first = asked, none = await pins();
    broken = false;
    await p.context.setOffline(true);
    await p.page.waitForTimeout(300);
    await p.context.setOffline(false);
    const came = await wait(2);
    check(first === 1 && none === 0 && came && asked === 2, `전시사 자료를 못 받으면 끊긴 동안 되풀이해 묻지 않고, 다시 이어지면 한 번 더 받아 번호가 선다 (물은 수 ${first} → ${asked})`);
    broken = true;
    await p.page.goto('about:blank');
    await p.page.goto(`${URL}#/map`);
    await p.page.locator('svg.map').waitFor();
    await p.page.waitForTimeout(2500);
    broken = false;
    await p.page.evaluate(() => { location.hash = '#/record'; });
    await p.page.locator('.record-page').waitFor();
    await p.page.evaluate(() => { location.hash = '#/map'; });
    check(await wait(2), '못 받은 뒤 다른 화면에 갔다가 지도를 다시 열어도 받는다');
    await p.context.close();
  }
  // 8b-3-1. 받는 도중에 「이어짐」 알림이 왔는데 그 받기가 실패했다: 알림을 잊지 않고 한 번 더 받는다. 그것도 못 받으면 다음 알림까지 묻지 않는다.
  for (const again of [true, false]) {
    const p = await t.phone({ route: false, serviceWorkers: 'block', init: (list) => localStorage.setItem('ces2027.interests.v1', JSON.stringify(list)), initArg: two.map((x) => ({ id: x.id, day: 1 })) });
    let asked = 0, drop;
    const held = new Promise((ok) => { drop = ok; });
    await p.page.route('**/data/exhibitors.json', async (r) => { asked += 1; if (asked === 1) await held; return asked === 1 || !again ? r.abort() : r.continue(); });
    await p.page.route('**/data/halls/*.json', (r) => r.abort());
    await p.page.goto(`${URL}#/map`);
    await p.page.locator('svg.map').waitFor();
    for (const end = Date.now() + 8000; !asked && Date.now() < end;) await p.page.waitForTimeout(50);
    const first = asked;
    await p.page.evaluate(() => { window.dispatchEvent(new Event('online')); window.dispatchEvent(new Event('online')); });
    await p.page.waitForTimeout(200);
    drop();
    const came = again ? await p.page.waitForFunction(() => document.querySelectorAll('g[data-pin]').length === 2, null, { timeout: 8000 }).then(() => true, () => false) : (await p.page.waitForTimeout(3000), false);
    check(first === 1 && asked === 2 && came === again, again ? `받는 도중에 다시 이어졌고 그 받기가 실패하면 한 번 더 받아 번호가 선다 (물은 수 ${asked})` : `한 번 더 받은 것도 실패하면 되풀이해 묻지 않는다 (물은 수 ${asked})`);
    await p.context.close();
  }
  // 8c. 다른 화면의 "지도" 링크(#/map/at/<회사>)로 오면 그 회사 카드가 열린다
  await page.goto('about:blank');
  await page.goto(`${URL}#/map/at/${encodeURIComponent(two[1].id)}`);
  await page.locator('.sheet .card h2').waitFor({ timeout: 15000 });
  check((await page.locator('.sheet .card h2').textContent()) === two[1].name, '다른 화면의 "지도" 링크로 오면 그 회사 카드가 열린다');
  await page.evaluate(() => localStorage.removeItem('ces2027.interests.v1'));

  // 8d. 길 이름(우리 말, 실제 모양은 오픈스트리트맵) 글자 · 홀 카드의 부스 번호 범위 · 회사 자료에 없는 번호도 홀을 알려 준다
  await page.goto('about:blank');
  await page.goto(`${URL}#/map`);
  await page.locator('svg.map').waitFor();
  await settle(1600);
  const roadWords = await api((m) => [...m.board.querySelectorAll('g[pointer-events="none"] text')].map((t) => t.textContent).filter((s) => / (길|대로)$/.test(s)));
  await api((m) => m.fit(m.pad(m.L.campuses.find((c) => c.k === 'lvcc').box, 30)));
  await settle(1400);
  const roadWords2 = await api((m) => [...m.board.querySelectorAll('g[pointer-events="none"] text')].map((t) => t.textContent).filter((s) => / (길|대로)$/.test(s)));
  check(roadWords.length >= 1 && roadWords2.length >= 3, `길 이름이 글자로 나온다: 전체 ${roadWords.length}개, LVCC 캠퍼스 ${roadWords2.length}개 (${roadWords2.slice(0, 4).join(' · ')})`);
  await api((m) => m.pickPlace(m.L.list.find((p) => p.k === 'LVCC_N')));
  await page.waitForFunction(() => /부스 번호 10000–16999/.test(document.querySelector('.sheet').innerText), null, { timeout: 15000 });
  check(true, '노스 홀 카드에 공식 지도의 부스 번호 범위(10000–16999)가 있어요');
  await api((m) => m.sheet.close());
  const free = await page.evaluate(async () => { const d = await (await fetch('data/exhibitors.json')).json(); const used = new Set(d.ex.flatMap((r) => r[7].map((b) => b.split('@')[0]))); for (let n = 6000; n < 7999; n++) if (!used.has(String(n))) return n; return null; });
  await page.locator('.find-field input').fill(String(free));
  await page.locator('.results .result').first().waitFor({ timeout: 8000 });
  const hallHit = await page.locator('.results .result').first().innerText();
  check(hallHit.includes('웨스트') && hallHit.includes('번호 범위'), `회사 자료에 없는 부스 번호(${free})도 번호 범위로 홀을 알려 준다 (${hallHit.replace(/\n/g, ' · ')})`);
  await page.locator('.find-field input').fill('');

  // 9. 3D 단추 하나로 그때 불러온다, 다시 누르면 2D (카드를 닫으면 오른쪽 단추가 나온다)
  await api((m) => m.sheet.close());
  await settle(400);
  await page.getByRole('button', { name: /3D 지도/ }).click();
  await page.locator('.map-frame canvas').waitFor({ timeout: 15000 });
  check((await page.locator('.chips').count()) === 1 && (await page.locator('.ctl-wide').innerText()) === '2D', '3D 단추를 누르면 3D가 열리고 위 찾기 칸 · 홀 칩은 그대로다');
  await page.getByRole('button', { name: /2D 지도로/ }).click();
  await page.locator('svg.map').waitFor();
  check(true, '2D 단추로 돌아온다');

  // 10. 끌기 · 확대가 부드러운가: CPU 4배 느리게 한 프레임 간격
  // CPU를 느리게 하는 것은 크롬만 할 수 있다. WebKit에서는 제 속도로 잰다.
  const client = t.engine === 'chromium' ? await page.context().newCDPSession(page) : null;
  await client?.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await api((m) => m.fit(m.pad(m.L.list.find((p) => p.k === 'LVCC_S3').world.reduce((b, [x, z]) => [Math.min(b[0], x), Math.min(b[1], z), Math.max(b[2], x), Math.max(b[3], z)], [1e9, 1e9, -1e9, -1e9]), 20)));
  await settle(1500);
  const frames = await page.evaluate(async () => {
    const svg = document.querySelector('svg.map'); const r = svg.getBoundingClientRect();
    const fire = (t, y, x) => svg.dispatchEvent(new PointerEvent(t, { pointerId: 1, clientX: x, clientY: y, bubbles: true, pointerType: 'touch', isPrimary: true }));
    const gaps = []; let last = performance.now(); let n = 0;
    fire('pointerdown', r.top + 300, r.left + 250);
    await new Promise((res) => { const step = (now) => { gaps.push(now - last); last = now; fire('pointermove', r.top + 300, r.left + 250 - n * 3); n += 1; if (n < 50) requestAnimationFrame(step); else res(); }; requestAnimationFrame(step); });
    fire('pointerup', r.top + 300, r.left + 100);
    gaps.sort((a, b) => a - b);
    return { median: Math.round(gaps[Math.floor(gaps.length / 2)]), p95: Math.round(gaps[Math.floor(gaps.length * 0.95)]) };
  });
  await client?.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  check(frames.p95 <= 50, `끌기(${client ? 'CPU 4배 느리게, ' : '제 속도, '}부스 점이 가득한 홀): 프레임 간격 중앙값 ${frames.median}ms · 95% ${frames.p95}ms`);

  // 11. 실제 좌표(R66): 부스 번호를 찾으면 맞는 홀 카드가 열리고, 위 홀 칩도 그 홀에 불이 켜진다(앞자리만 쳐도). 지도 아래에 출처 한 줄.
  await page.setViewportSize({ width: 390, height: 780 });
  await page.goto('about:blank');
  await page.goto(`${URL}#/map`);
  await page.locator('svg.map').waitFor();
  await settle(1500);
  check((await page.locator('.map-credit').innerText()) === '© OpenStreetMap 기여자' && Number(await page.locator('.mapx').getAttribute('data-osm')) > 200, '지도 아래에 "© OpenStreetMap 기여자" 한 줄이 있고, 건물 윤곽(오픈스트리트맵)을 그렸다');
  const want = { 14731: '노스', 147: '노스', 3061: '웨스트', 20000: '센트럴', 30001: '사우스', 56: '베네시안 A-D', 52000: '베네시안 A-D', 61000: '베네시안 G' };
  const got = [];
  for (const [q, chip] of Object.entries(want)) {
    const input = page.locator('.mapx-top input').first();
    await input.fill('');
    await input.fill(q);
    await settle(800);
    // R74(2026-12-05): 찾은 결과는 찾기 칸 아래가 아니라 아래 판에 담긴다(찾기 칸 바로 아래까지 올라온다).
    await page.locator('.sheet [role="option"]').first().click();
    await settle(1500);
    const lit = await page.evaluate(() => [...document.querySelectorAll('.chip-go[aria-pressed="true"]')].map((n) => n.textContent));
    got.push(`${q}→${lit.join(',')}`);
    check(lit.length === 1 && lit[0] === chip, `부스 번호 "${q}"를 찾으면 홀 칩 "${chip}"에 불이 켜진다 (켜진 칩: ${lit.join(',') || '없음'})`);
  }
  info.push(`부스 번호 찾기 → 홀 칩: ${got.join(' · ')}`);
  // 12. 부스 칸(대략 네모): 캠퍼스 단계에는 없고, 홀 단계부터 네모로 보이며 위에 "대략" 한 줄. 관심 회사의 칸은 강조색.
  await page.locator('.mapx-top input').first().fill('');
  await page.locator('.chip-go', { hasText: /^전체$/ }).click();
  await settle(1500);
  const campusBoxes = await page.locator('rect[data-key]').count();
  const roughHidden = await page.locator('.map-rough').evaluate((n) => getComputedStyle(n).display === 'none');
  await page.locator('.chip-go', { hasText: /^웨스트$/ }).click();
  await settle(2200);
  const hallBoxes = await page.evaluate(() => { const r = document.querySelector('svg.map').getBoundingClientRect(); return [...document.querySelectorAll('rect[data-key]')].filter((n) => { const b = n.getBoundingClientRect(); return b.x > r.left && b.right < r.right && b.y > r.top && b.bottom < r.bottom; }).length; });
  const rough = await page.locator('.map-rough').evaluate((n) => ({ text: n.textContent, shown: getComputedStyle(n).display !== 'none', px: parseFloat(getComputedStyle(n).fontSize) }));
  const accent = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim().toLowerCase());
  // 노스 홀 회사 하나를 갈 곳에 넣고 다시 연다.
  const mineN = await page.evaluate(async () => { const d = await (await fetch('data/exhibitors.json')).json(); const r = d.ex.find((x) => /^1\d{4}@LVCC_N$/.test(x[7][0] || '')); localStorage.setItem('ces2027.interests.v1', JSON.stringify([{ id: r[0], day: 1 }])); return 1; });
  await page.goto('about:blank');
  await page.goto(`${URL}#/map`);
  await page.locator('svg.map').waitFor();
  await settle(2500);
  await page.locator('.chip-go', { hasText: /^노스$/ }).click();
  await settle(2200);
  const mineEdge = await page.evaluate(() => [...document.querySelectorAll('rect[data-mine]')].map((n) => n.getAttribute('stroke').toLowerCase())); // R86: 칸은 분야 색이고, 담은 회사는 강조색 테를 두른다
  // R74(2026-12-05): 긴 글("… 정식 배치도가 열리면 바뀌어요")은 처음 한 번만 위에 뜨고, 한 번 본 뒤로는 지도 아래 왼쪽에 짧게 "부스 자리는 대략"으로 남는다. 여기서는 앞에서 이미 봤다.
  check(campusBoxes === 0 && roughHidden && hallBoxes >= 100 && rough.shown && ['부스 자리는 대략 · 정식 배치도가 열리면 바뀌어요', '부스 자리는 대략'].includes(rough.text) && rough.px >= 13,
    `부스 칸: 캠퍼스 단계 0개 · 웨스트 홀 단계 ${hallBoxes}개, 지도에 "${rough.text}" (${rough.px}px), 캠퍼스 단계에서는 이 줄이 없다`);
  // 8b-5. 뒤로가 있는 지도의 로고: 누를 자리가 48px 이상이고, 뒤로와 겹치거나 옆으로 밀리지 않는다.
  for (const width of [320, 390]) {
    const p = await t.phone({ width, route: false });
    await p.page.goto(`${URL}#/map/day/1`);
    await p.page.locator('svg.map').waitFor();
    const r = await p.page.evaluate(() => { const box = (s) => { const q = document.querySelector(s).getBoundingClientRect(); return { x: q.left, r: q.right, w: q.width, h: q.height }; }; return { brand: box('.brand'), back: box('#back'), wide: document.documentElement.scrollWidth - innerWidth }; });
    check(r.brand.w >= 48 && r.brand.h >= 48 && r.brand.x >= r.back.r && r.wide <= 0, `${width}px 지도 위 로고: 누를 자리 ${r.brand.w} x ${r.brand.h}, 뒤로와 겹치지 않는다`);
    await p.context.close();
  }
  check((mineN === 0 || mineEdge.length >= 1) && mineEdge.every((c) => c === accent), `관심 · 갈 곳에 넣은 회사의 칸은 강조색 테를 두른다 (노스 홀 ${mineEdge.length}칸, 담은 회사 ${mineN}곳)`);
});
