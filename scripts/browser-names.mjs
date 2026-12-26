// 브라우저 시험: 부스의 색은 분야, 이름은 동선에 넣은 곳만(R86). 크롬 · WebKit 둘 다.
//   1. 동선을 넣은 폰: 노스 홀 · 웨스트 홀 · 유레카 파크를 홀 단계 · 부스 단계 · 가장 가까이에서 보며, 지도에 놓인 글자 가운데 그 날 정류장이 아닌 회사 이름 · 부스 번호를 센다(0이어야 한다). 2D · 3D.
//   2. 이름을 잃지 않는다: 부스를 누르거나 찾으면 이름과 판, 판에는 분야가 글로. 닫으면 이름이 들어간다.
//   3. 색 풀이: 접힌 단추 하나, 펼치면 지금 화면에 있는 분야만. 부스가 안 보이면 없다.
//   4. 동선을 안 넣은 폰은 관심 회사만, 담은 곳도 없으면 홀 이름만.  5. 인터넷을 끊어도 같다.
// 동선은 모두 지어낸 것이다(이 저장소는 공개다). 부스는 받은 자료에서 아무 것이나 고른다.
// 쓰는 법: node scripts/browser-names.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<폴더>]

import { run } from './lib-browser.mjs';

await run({ title: 'names', timeout: 15000 }, async (t) => {
  const { check } = t;
  const data = await t.json('data/exhibitors.json');
  const table = await t.json('data/categories.json');
  const at = (k) => data.ex.flatMap((r) => (r[7] || []).filter((b) => b.endsWith(`@${k}`) && /^\d+@/.test(b)).map((b) => [b, r]));
  const one = (k, f) => { const all = at(k); return all[Math.floor(all.length * f)]; };
  const HALLS = [['노스', 'LVCC_N'], ['웨스트', 'LVCC_W'], ['베네시안', 'VEN_G']];
  const stops = HALLS.map(([ko, k], i) => ({ ko, k, 글: ['연습 감자', '연습 고구마', '연습 옥수수'][i], 부스: one(k, 0.5)[0] }));
  const PLAN = { 동선: [
    { 날: '2027-01-08', 줄: stops.map((s, i) => ({ id: `n${i}`, 때: `${14 + i}:05`, 글: s.글, 부스: s.부스 })) },
    { 날: '2027-01-09', 줄: [{ id: 'x1', 때: '10:15', 글: '연습 다른 날', 부스: one('LVCC_N', 0.2)[0] }] },
  ] };
  // 지도에 놓인 글자가 회사 이름(자른 것도)이거나 부스 번호인가
  const norm = (s) => s.replace(/…$/, '').replace(/ \+\d+$/, '').trim();
  const codes = new Set(data.ex.flatMap((r) => (r[7] || []).map((b) => b.split('@')[0])));
  const heads = new Map();
  for (const r of data.ex) for (let n = 3; n <= r[1].length; n += 1) heads.set(r[1].slice(0, n).trim(), r[1]);
  const foreign = (texts) => texts.filter((s) => { const bare = norm(s), [first, ...rest] = bare.split(' '); return codes.has(first) && /\d/.test(first) || heads.has(bare) || (codes.has(first) && heads.has(rest.join(' '))); });

  const until = async (page, ok, ms = 8000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await ok()) return true; await page.waitForTimeout(80); } return false; };
  const phoneWith = async ({ plan, interests, ...rest }) => t.phone({ hasTouch: true, ...rest, init: (p) => {
    if (localStorage.getItem('test.put')) return;
    localStorage.setItem('test.put', '1');
    if (p.interests) localStorage.setItem('ces2027.interests.v1', JSON.stringify(p.interests));
  }, initArg: { interests: interests || null } }).then(async (ph) => { if (plan) await put(ph.page, plan); return ph; });
  const put = async (page, doc) => {
    await page.goto(`${t.url}#/prep/list`);
    await page.locator('.prep-page .prep-item').first().waitFor();
    await page.locator('.prep-open-import').click();
    await page.locator('.prep-import input[type="file"]').setInputFiles({ name: '동선.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(doc)) });
    await until(page, () => page.evaluate(() => !!localStorage.getItem('ces2027.stops.v1')), 4000);
  };
  const open = async (page, hash = '#/map') => { await page.goto('about:blank'); await page.goto(`${t.url}${hash}`); await page.locator('.map-frame .map, .map-frame canvas').first().waitFor(); };
  // 3D 바닥의 번호 대 이름("10000번대", 자리가 좁으면 "10000")은 부스 번호가 아니다. 표시의 갈래(z:홀:번호 대)이면서 글도 바로 그 번호 대일 때만 뺀다. 그 자리에 다른 글(진짜 부스 번호 11035 같은 것)이 그려지면 센다.
  const look = (page) => page.evaluate(() => {
    const p = document.querySelector('#view > .page'), m = p.mapApi;
    const r = document.querySelector('.map-frame').getBoundingClientRect();
    const in3d = document.querySelector('.mapx').dataset.mode === '3d' && !!document.querySelector('.map-frame canvas');
    const band = (l) => { const n = /^z:[^:]+:(0|\d+000)$/.exec(l.id)?.[1]; return !!n && (l.text === n || l.text === `${n}번대`); };
    const texts = in3d ? [...p.three.labelsOnScreen().labels.filter((l) => !band(l)).map((l) => l.text), p.three.labelsOnScreen().next].filter(Boolean)
      : [...m.board.querySelectorAll('g[pointer-events="none"] text')].filter((n) => !n.closest('[data-pin]')).filter((n) => { const b = n.getBoundingClientRect(); return b.right > r.left && b.left < r.right && b.bottom > r.top && b.top < r.bottom; }).map((n) => n.textContent);
    const key = document.querySelector('.map-key');
    const cam = m.camera();
    return { at: [cam.x, cam.z, cam.k].map((v) => v.toFixed(2)).join(' '), in3d, texts, level: document.querySelector('.mapx').dataset.level, booths: in3d ? p.three.boothsOnScreen().length : document.querySelectorAll('rect[data-key]').length,
      fills: [...new Set([...document.querySelectorAll('rect[data-key]')].map((n) => n.getAttribute('fill')))],
      key: key && !key.hidden ? { open: key.getAttribute('aria-expanded') === 'true', label: key.getAttribute('aria-label'), colors: key.querySelectorAll('i').length, words: [...key.querySelectorAll('.swatch')].map((n) => n.textContent) } : null };
  });
  // 지도와 글자가 멈출 때까지(보는 곳까지 세 번 잇달아 같으면) 본다
  const still = async (page) => { let a = '', n = 0; for (let i = 0; i < 60; i += 1) { await page.waitForTimeout(160); const b = await look(page); const s = JSON.stringify(b); n = s === a ? n + 1 : 0; if (n >= 2) return b; a = s; } return look(page); };
  const goHall = async (page, ko) => {
    await page.locator('.chip-go', { hasText: new RegExp(`^${ko}`) }).first().click();
    await page.waitForTimeout(700);
    // 베네시안 칩은 건물 셋을 함께 보인다: 유레카 파크(홀 G)만 들어오게 한 번 더 맞춘다
    if (ko === '베네시안') { await page.evaluate(() => { const m = document.querySelector('#view > .page').mapApi, p = m.L.list.find((q) => q.k === 'VEN_G'), xs = p.world.map((q) => q[0]), zs = p.world.map((q) => q[1]); m.goBox([Math.min(...xs) - 28, Math.min(...zs) - 28, Math.max(...xs) + 28, Math.max(...zs) + 28]); }); await page.waitForTimeout(700); }
    return still(page);
  };
  const closer = async (page) => { await page.locator('.map-frame').focus().catch(() => {}); await page.evaluate(() => document.querySelector('.map-frame').dispatchEvent(new KeyboardEvent('keydown', { key: '+', bubbles: true }))); await page.waitForTimeout(350); };

  // ---- 1. 동선을 넣은 폰
  for (const [width, height, map] of [[375, 812, '2d'], [430, 932, '2d'], [430, 932, 'auto']]) {
    const { page, context } = await phoneWith({ width, height, map, plan: PLAN });
    await open(page, '#/map/day/3');
    if (map === 'auto') await page.locator('.map-frame canvas').first().waitFor();
    const tag = `${width}px ${map === '2d' ? '2D' : '3D'}`;
    for (const s of stops) {
      const seen = [await goHall(page, s.ko)];
      await t.shot(page, `${width}-${map}-${s.k}`);
      // 정류장으로 가까이: 판의 차례에서 그 줄을 누른다
      for (let i = 0; i < 3; i += 1) { await closer(page); seen.push(await still(page)); }
      const bad = seen.flatMap((l) => foreign(l.texts));
      check(seen.every((l) => l.booths > 0) && seen.some((l) => l.level === 'booth') && bad.length === 0,
        `${tag} ${s.ko}: 홀 단계부터 가장 가까이까지, 동선에 없는 회사 이름 · 부스 번호가 지도에 ${bad.length}개 (${seen.map((l) => `${l.level} 부스 ${l.booths}칸 글자 ${l.texts.length}개`).join(' → ')}${bad.length ? ` · ${bad.slice(0, 4).join(' / ')}` : ''})`);
      const home = await goHall(page, s.ko);
      check(home.texts.some((x) => x.startsWith(s.글)) && !home.texts.some((x) => /다른 날/.test(x)), `${tag} ${s.ko}: 그 날 정류장의 이름은 보이고 다른 날 것은 없다 (${home.texts.slice(0, 6).join(' / ')})`);
    }
    await context.close();
  }

  // ---- 2 · 3. 누르면 이름과 분야, 찾기, 색 풀이
  for (const map of ['2d', 'auto']) {
    const { page, context } = await phoneWith({ width: 430, height: 932, map, plan: PLAN });
    await open(page);
    if (map === 'auto') await page.locator('.map-frame canvas').first().waitFor();
    const tag = map === '2d' ? '2D' : '3D';
    const far = await still(page);
    const hall = await goHall(page, '노스');
    check(far.level === 'campus' && !far.key && hall.key && !hall.key.open && hall.key.colors >= 3 && hall.key.colors <= 4, `${tag} 색 풀이: 멀리서는 없고, 홀에 들어가면 접힌 단추 하나에 색 점 ${hall.key?.colors}개가 보인다`);
    if (!hall.key) { await context.close(); continue; } // 앞 판
    if (map === '2d') check(hall.fills.length >= hall.key.colors && hall.fills.length <= 4, `부스의 색은 분야다: 처음 여는 폰에서 ${hall.fills.length}가지(넷을 넘지 않는다)`);
    await page.locator('.map-key').click();
    const opened = await still(page);
    const names = ['모빌리티·로봇', '가전·헬스', 'AI·보안·양자', '그 밖'];
    const box = await page.evaluate(() => { const a = document.querySelector('.map-key').getBoundingClientRect(), b = document.querySelector('.ctls').getBoundingClientRect(); return { right: a.right, left: b.left, h: a.height, inView: a.left >= 0 && a.right <= innerWidth }; });
    check(opened.key?.open && opened.key.words.length === opened.key.colors && opened.key.words.every((w) => names.includes(w)) && box.right < box.left && box.h >= 44 && box.inView, `${tag} 색 풀이를 누르면 지금 화면에 있는 분야만 이름이 나온다 (${opened.key?.words.join(' · ')}). 오른쪽 단추를 가리지 않는다`);
    await t.shot(page, `430-${map}-색풀이`);
    await page.locator('.map-key').click();
    // 글 줄이기: 역 이름은 누른 역만, 색 풀이는 지도 위 한 곳, 표시 뜻과 출처는 접힌 채(출처와 받은 날짜는 펴면 있다).
    const quiet = await page.evaluate(() => { const box = document.querySelector('.map-about'); return { open: box?.open, text: box?.textContent || '', legends: document.querySelectorAll('.mapx .sheet .swatch i').length }; });
    check(!hall.texts.some((x) => /역( · 지상)?$/.test(x)) && quiet.open === false && /OpenStreetMap/.test(quiet.text) && /받음/.test(quiet.text) && quiet.legends === 0, `${tag} 글 줄이기: 홀 안에 역 이름이 없고, 판에 색 풀이가 또 없고, 표시 뜻과 출처는 접혀 있다`);
    // 찾기
    const row = at('LVCC_N').find(([b, r]) => b.split('@')[0] !== stops[0].부스.split('@')[0] && r[4] && r[1].length >= 6 && r[1].length <= 12 && /^[A-Za-z ]+$/.test(r[1]) && r[7].length === 1 && at('LVCC_N').filter(([q]) => q === b).length === 1)[1];
    await page.locator('.mapx-top input').first().fill(row[1]);
    await page.locator('.mapx .sheet button', { hasText: row[1] }).first().click();
    await page.locator('.card .card-field').waitFor();
    const found = await still(page);
    const card = await page.locator('.card .card-field').first().textContent();
    check(foreign(found.texts).length === 1 && foreign(found.texts)[0].includes(row[1]) && [...(table.boothGroups || []).map((g) => g.ko), '그 밖'].some((n) => card.startsWith(`분야: ${n}`)), `${tag} 찾은 회사는 지도에 이름이 보이고, 판에 "${card}"라고 글로 적힌다 (${foreign(found.texts).join(' / ')})`);
    await t.shot(page, `430-${map}-찾은곳`);
    await page.locator('.mapx .sheet').getByRole('button', { name: '닫기' }).first().click();
    await until(page, async () => !(await page.locator('.card').count()) || !(await page.locator('.card').isVisible()), 3000);
    const shut = await still(page);
    check(foreign(shut.texts).length === 0, `${tag} 판을 닫으면 그 이름도 들어간다 (${foreign(shut.texts).join(' / ') || '0개'})`);
    // 누르기: 화면 가운데 가까운 부스 칸 하나
    for (let i = 0; i < 2; i += 1) await closer(page);
    await still(page);
    const spot = await page.evaluate(() => {
      const p = document.querySelector('#view > .page'), f = document.querySelector('.map-frame').getBoundingClientRect();
      const cx = f.x + f.width / 2, cy = f.y + f.height / 2;
      const list = p.three && document.querySelector('.map-frame canvas') ? p.three.boothsOnScreen().map((b) => [f.x + b.sx, f.y + b.sy]) : [...document.querySelectorAll('rect[data-key]:not([data-mine])')].map((n) => { const r = n.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
      return list.sort((a, b) => Math.hypot(a[0] - cx, a[1] - cy) - Math.hypot(b[0] - cx, b[1] - cy))[0];
    });
    await page.touchscreen.tap(spot[0], spot[1]);
    await page.locator('.card .card-field').first().waitFor();
    const tapped = await still(page);
    const head = await page.locator('.card h2').first().textContent();
    check(foreign(tapped.texts).length === 1 && head.length > 1, `${tag} 부스를 누르면 이름과 판이 나온다 (판 "${head}" · 지도 "${foreign(tapped.texts).join(' / ')}")`);
    await context.close();
  }

  // ---- 4. 동선을 안 넣은 폰
  {
    const [, r] = one('LVCC_N', 0.4);
    const a = await phoneWith({ width: 430, height: 932, interests: [{ id: r[0] }] });
    await open(a.page);
    const l = await goHall(a.page, '노스');
    const own = foreign(l.texts);
    check(own.length === 1 && own[0].startsWith(r[1].slice(0, 5)) && l.booths > 0, `동선이 없는 폰: 담아 둔 관심 회사만 이름이 보인다 (${own.join(' / ')})`);
    // 담은 회사의 칸은 강조색 테를 두르고, 색은 그대로 분야다
    const cell = await a.page.evaluate(() => [...document.querySelectorAll('rect[data-mine]')].map((n) => [n.getAttribute('fill'), n.getAttribute('stroke'), getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()]));
    check(cell.length >= 1 && cell.every(([f, s, c]) => s === c && f !== c), `담은 회사의 칸은 분야 색 그대로, 강조색 테를 두른다 (${cell[0]?.join(' · ')})`);
    await a.context.close();
    const b = await phoneWith({ width: 430, height: 932, route: false });
    await open(b.page);
    const e = await goHall(b.page, '노스');
    check(foreign(e.texts).length === 0 && e.texts.some((x) => /노스/.test(x)), `아무것도 안 담은 폰: 홀 이름만 보인다 (${e.texts.join(' / ')})`);
    // 전에 "한 색"을 골라 둔 폰도 분야로 열리고, 새로 고른 것은 남는다
    await b.page.evaluate(() => { localStorage.setItem('ces2027.mapColor.v1', '"plain"'); });
    await open(b.page);
    const old = await goHall(b.page, '노스');
    await b.page.evaluate(() => [...document.querySelectorAll('.segs .seg')].find((n) => /한 색/.test(n.textContent)).click());
    await open(b.page);
    const plain = await goHall(b.page, '노스');
    check(old.fills.length > 1 && plain.fills.length === 1 && !plain.key, `전에 쓰던 "한 색" 폰도 분야 색으로 열리고, 새로 고른 한 색은 남는다 (${old.fills.length}가지 → ${plain.fills.length}가지)`);
    await b.context.close();
  }

  // ---- 5. 인터넷 없이
  {
    const { page, context } = await phoneWith({ width: 390, height: 844, plan: PLAN });
    // 처음 한 번 위에 뜨는 긴 글(6초)이 사라지면서 지도 가운데가 옮겨 간다. 두 번을 같은 모습으로 견주려고 이미 본 폰으로 연다.
    await page.addInitScript(() => localStorage.setItem('ces2027.mapRough.v1', '1'));
    await open(page, '#/map/day/3');
    await until(page, () => page.evaluate(async () => !!navigator.serviceWorker?.controller && (await caches.keys()).length > 0), 12000);
    await page.waitForTimeout(2500); // 담아 두기가 끝나기를
    const on = await goHall(page, '웨스트');
    t.net.up = false;
    if (t.engine === 'chromium') await context.setOffline(true);
    let off = null;
    try { await open(page, '#/map/day/3'); off = await goHall(page, '웨스트'); } catch (e) { off = { error: String(e.message).slice(0, 80) }; }
    t.net.up = true;
    if (t.engine === 'chromium') await context.setOffline(false);
    // 끊기면 맨 위에 「인터넷이 없다」 줄(39px)이 서서 위 단추가 내려온다. 그 밑에 드는 장소 이름 하나쯤은 숨는 것이 맞다. 새로 생기거나 갈 곳의 이름이 빠지면 안 된다.
    const bare = (v) => JSON.stringify({ ...v, texts: 0 }), same = !off.error && bare(on) === bare(off) && off.texts.every((x) => on.texts.includes(x)) && on.texts.filter((x) => /연습/.test(x)).join() === off.texts.filter((x) => /연습/.test(x)).join() && on.texts.length - off.texts.length <= 1;
    check(same && foreign(off.texts).length === 0 && off.fills.length > 1, `인터넷을 끊고 다시 열어도 색 · 이름이 같다 (${off.error || `${off.fills.length}색 · ${off.texts.join(' / ')}`})`);
    await context.close();
  }

  check(t.outside.length === 0, `밖으로 나가는 요청이 없다 (${t.outside.slice(0, 2).join(' · ') || '0'})`);
});
