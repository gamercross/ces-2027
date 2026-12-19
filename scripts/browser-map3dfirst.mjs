// 브라우저 시험: 지도는 3D로 먼저 열린다(R82). LVCC 캠퍼스 한 장면 · 못 그리는 폰과 느린 폰은 2D · 끊고 다시 열기 · 글자 14px · 대비 · 저절로 움직이지 않기 · 지켜야 하는 기능.
// 390 x 844 · 1440 x 900, 밝게 · 어둡게.
// 쓰는 법: node scripts/browser-map3dfirst.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<폴더>]  (틀: scripts/lib-browser.mjs)

import { run } from './lib-browser.mjs';

await run({ title: 'map3dfirst', timeout: 25000 }, async (t) => {
  const URL = t.url;
  const check = t.check;
  const consoleErrors = [];
  const watch = (page) => page.on('console', (m) => { if (m.type() === 'error' && page.url().startsWith(URL) && !t.left(m.text()) && !/Failed to load resource/.test(m.text())) consoleErrors.push(m.text().slice(0, 160)); });
  const three = (page, fn, arg) => page.evaluate(([src, a]) => { const p = document.querySelector('#view > .page'); return new Function('t', 'm', 'a', `return (${src})(t, m, a)`)(p.three, p.mapApi, a); }, [fn.toString(), arg]);
  // 그 쪽이 3D 조각을 불러왔나(서비스 워커가 미리 담아 두는 것은 세지 않는다).
  const got3d = (page) => page.evaluate(() => performance.getEntriesByType('resource').some((e) => /\/map3d\.js(\?|$)/.test(e.name)));
  const settle = (page, ms = 600) => page.waitForTimeout(ms);
  const state = (page) => page.evaluate(() => { const x = document.querySelector('.mapx'), c = document.querySelector('.map-frame canvas.map'); return { mode: x?.dataset.mode, canvas: !!c, svg: !!document.querySelector('.map-frame svg.map'), faces: Number(c?.dataset.faces || 0), labels: Number(c?.dataset.labels || 0), ms: Number(x?.dataset.ms3d || 0), slow: !document.querySelector('.map-slow')?.hidden, stored: localStorage.getItem('ces2027.mapMode.v1') }; });
  const open = async (page, hash = '#/map') => { await page.goto('about:blank'); await page.goto(`${URL}${hash}`); await page.locator('.map-frame .map').waitFor(); };
  const lookLvcc = async (page) => { await three(page, (th, m) => { const c = m.L.campuses.find((x) => x.k === 'lvcc'); m.goBox(m.pad(c.box, 60), { ms: 0 }); }); await settle(page, 900); };
  const overlaps = (rects) => { let n = 0; for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) { const a = rects[i], b = rects[j]; if (a[0] < b[2] - 0.5 && b[0] < a[2] - 0.5 && a[1] < b[3] - 0.5 && b[1] < a[3] - 0.5) n++; } return n; };
  // 지금 화면의 글자: 가장 작은 크기 · 겹친 쌍 · 글.
  const letters = async (page) => { const l = await three(page, (th) => th.labelsOnScreen()); const rects = [...l.labels.map((x) => x.rect), ...(l.nextRect ? [l.nextRect] : [])]; return { n: rects.length, min: Math.min(...l.labels.map((x) => x.size), l.nextRect ? l.nextSize : Infinity), clash: overlaps(rects), texts: l.labels.map((x) => x.text), ids: l.labels.map((x) => x.id) }; };
  const sheet = (page) => page.evaluate(() => { const s = document.querySelector('.sheet'); return { state: s.dataset.state, title: s.querySelector('.sheet-body h2')?.innerText || '', text: s.innerText, maps: [...s.querySelectorAll('a[href]')].map((a) => a.href).filter((h) => h.startsWith('https://www.google.com/maps')) }; });
  const tapAt = async (page, x, y) => { const b = await page.locator('canvas.map').boundingBox(); await page.mouse.click(b.x + x, b.y + y); await settle(page, 800); };
  const sameCam = (a, b) => ['x', 'z', 'k', 'rot', 'tilt'].every((k) => Math.abs(a[k] - b[k]) < 1e-6);
  // 대비(WCAG): 두 색의 밝기 비.
  const lum = (c) => { const [r, g, b] = c.map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const FILLS = ['--m3-land', '--m3-road', '--m3-main', '--m3-build', '--m3-hall', '--m3-room', '--m3-hotel', '--m3-out', '--panel'];
  const contrast = async (page, tag) => {
    const c = await page.evaluate((names) => { const s = getComputedStyle(document.documentElement); const v = (n) => s.getPropertyValue(n).trim(); return { ink: v('--ink'), ink2: v('--ink-2'), fills: names.map((n) => [n, v(n)]) }; }, FILLS);
    const ink = hex(c.ink), soft = hex(c.ink).map((v, i) => Math.round((v + hex(c.ink2)[i]) / 2));
    const all = c.fills.flatMap(([n, f]) => [[`글자색 / ${n}`, ratio(ink, hex(f))], [`옅은 글자색 / ${n}`, ratio(soft, hex(f))]]);
    const worst = all.sort((a, b) => a[1] - b[1])[0];
    t.info(`${tag} 대비: 가장 낮은 것 ${worst[0]} ${worst[1].toFixed(2)}:1 (글자색 ${c.ink} · 옅은 글자색 rgb(${soft.join(',')}))`);
    check(all.length === FILLS.length * 2 && worst[1] >= 4.5, `${tag} 3D 글자색 둘(글자색 · 옅은 글자색)과 바탕 ${FILLS.length}색의 대비가 모두 4.5:1 이상이다 (가장 낮은 것 ${worst[0]} ${worst[1].toFixed(2)}:1)`);
  };

  // ---- 1. 아무것도 적지 않은 폰(390 x 844): 첫 화면에서는 3D 조각을 받지 않고, 지도를 열면 3D가 먼저 선다
  const { page } = await t.phone({ map: 'auto' });
  watch(page);
  await page.goto(URL);
  await page.locator('#view > .page').first().waitFor();
  await settle(page, 600);
  check(!(await got3d(page)), '첫 화면에서는 3D 조각(map3d.js)을 불러오지 않는다');
  await page.goto(`${URL}#/map`);
  await page.locator('.map-frame canvas.map').waitFor();
  const cam0 = await three(page, (th) => th.getCam());
  const s1 = await state(page);
  check(s1.mode === '3d' && s1.canvas && !s1.svg && s1.faces > 100, `390 지도를 열면 누르지 않아도 3D가 먼저 선다 (그린 면 ${s1.faces} · 다 그리는 데 ${s1.ms}ms)`);
  check(await page.getByRole('button', { name: '2D 지도로 보기' }).isVisible(), '2D로 바꾸는 단추가 남아 있다');
  check(await got3d(page), '3D 조각은 지도 화면에서 불러온다');
  // 저절로 움직이지 않는다: 선 때의 카메라(곳 · 크기 · 방향 · 기울기)가 1.6초 뒤에도 그대로다.
  await settle(page, 1600);
  const cam1 = await three(page, (th) => ({ cam: th.getCam(), busy: th.busy(), home: th.tiltHome }));
  check(sameCam(cam0, cam1.cam) && !cam1.busy && Math.abs(cam0.tilt - cam1.home) < 1e-6, `열릴 때 저절로 움직이지 않는다 (처음부터 ${Math.round((cam0.tilt * 180) / Math.PI)}도 기울어진 채 서고 1.6초 뒤에도 같은 자리)`);
  let l = await letters(page);
  check(l.n >= 3 && l.min >= 14 && l.clash === 0, `390 전체: 글자 ${l.n}개 · 가장 작은 글자 ${l.min}px(14px 이상) · 겹침 ${l.clash}`);
  // 멀리서는 큰 이름만: 폰 폭에서 전체를 볼 때는 캠퍼스 이름과 가장 큰 길 이름만 놓는다(홀 · 호텔 이름은 가까이 가면 나온다).
  const farOn = await three(page, (th) => th.node.dataset.far);
  check(farOn === '1' && l.ids.length >= 2 && l.ids.every((id) => /^(c|r):/.test(id)) && l.ids.some((id) => id.startsWith('c:')), `390 전체: 멀리서는 큰 이름만 보인다 (${l.texts.join(' / ')})`);
  await contrast(page, '밝게');
  check(await page.locator('.map-credit').isVisible() && /OpenStreetMap/.test(await page.locator('.map-credit').innerText()), '지도 아래에 "© OpenStreetMap 기여자"가 그대로 있다');
  await t.shot(page, '390-all');

  // ---- 2. LVCC 캠퍼스 한 장면: 홀 넷과 웨스트게이트 · 퐁텐블로 · 둘레 길 · 모노레일
  await lookLvcc(page);
  l = await letters(page);
  const scene = await three(page, (th, m) => {
    const keys = ['LVCC_W', 'LVCC_N', 'LVCC_C', 'LVCC_S1', 'LVCC_S2', 'LVCC_S3', 'WESTGATE', 'FONT'];
    const w = th.node.clientWidth, h = th.node.clientHeight;
    return { stood: keys.filter((k) => { const s = th.screenOf(k); return s && s[0] > 0 && s[0] < w && s[1] > 0 && s[1] < h; }), n: keys.length, faces: Number(th.node.dataset.faces), level: th.node.dataset.level };
  });
  check(scene.stood.length === scene.n && scene.faces > 300, `LVCC 캠퍼스: 웨스트 · 노스 · 센트럴 · 사우스 1 · 2 · 3 홀과 웨스트게이트 · 퐁텐블로가 한 화면에 서 있다 (${scene.stood.length}/${scene.n}곳 · 그린 면 ${scene.faces})`);
  const roads = l.texts.filter((x) => /길$/.test(x));
  check(l.texts.some((x) => /홀/.test(x)) && roads.length >= 1, `LVCC 캠퍼스: 홀 이름과 길 이름이 보인다 (${l.texts.join(' / ')})`);
  t.info(`LVCC 캠퍼스 390: 글자 ${l.n}개 · 가장 작은 글자 ${l.min}px · 겹침 ${l.clash} · 그린 면 ${scene.faces} (${l.texts.join(' / ')})`);
  check(l.min >= 14 && l.clash === 0, `LVCC 캠퍼스: 글자 ${l.n}개 · 가장 작은 글자 ${l.min}px · 겹침 ${l.clash}`);
  await t.shot(page, '390-lvcc');

  // ---- 3. 홀을 누르면 지붕이 걷히고 안의 구역 · 부스가 3D로
  const at = await three(page, (th) => th.screenOf('LVCC_W'));
  const what = await three(page, (th, m, [x, y]) => th.whatAt(x, y), at);
  await tapAt(page, at[0], at[1]);
  await page.waitForFunction(() => document.querySelector('#view > .page').three.boothsOnScreen().length > 20, null, { timeout: 15000 });
  await settle(page, 900);
  const hall = await three(page, (th) => ({ open: th.node.dataset.open, zones: Number(th.node.dataset.zones), booths: th.boothsOnScreen().length, level: th.node.dataset.level }));
  let sh = await sheet(page);
  check(what.kind === 'place' && what.name === 'LVCC_W' && hall.open.split(',').includes('LVCC_W') && hall.booths > 20 && hall.zones >= 2, `웨스트 홀을 누르면 지붕이 걷히고 안이 선다 (구역 ${hall.zones} · 부스 ${hall.booths})`);
  check(sh.state !== 'closed' && /웨스트 홀/.test(sh.title) && sh.maps.length >= 1, `홀 카드가 열리고 "구글맵에서 열기"가 있다 ("${sh.title}" · 구글맵 주소 ${sh.maps.length}개)`);
  check(/대략|짐작/.test(sh.text), '홀 카드에 부스 자리가 대략(짐작)이라고 적혀 있다');
  l = await letters(page);
  const bands = l.texts.filter((x) => /번대$|^\d000$/.test(x));
  check(bands.length >= 2 && l.min >= 14 && l.clash === 0, `홀 안: 번호 구역 이름이 보인다 (${bands.join(' / ')}) · 글자 ${l.n}개 · 가장 작은 글자 ${l.min}px · 겹침 ${l.clash}`);
  await t.shot(page, '390-hall');
  // 부스를 누르면 회사 카드
  await page.locator('.sheet').getByRole('button', { name: '닫기' }).click();
  await settle(page, 600);
  // 홀 가운데를 가까이 본다(부스를 손가락으로 누를 만한 크기).
  await three(page, (th, m) => { const p = m.L.list.find((x) => x.k === 'LVCC_W'); m.goBox([p.center[0] - 45, p.center[1] - 45, p.center[0] + 45, p.center[1] + 45], { ms: 0 }); });
  await settle(page, 1100);
  const dot = await three(page, (th) => { const { band } = th.labelsOnScreen(); return th.boothsOnScreen().find((d) => /\|\d+$/.test(d.key) && d.sx > 20 && d.sx < th.node.clientWidth - 80 && d.sy > band[0] + 20 && d.sy < band[1] - 20 && th.whatAt(d.sx, d.sy).name === d.key) || null; });
  if (check(!!dot, '홀 안에 누를 수 있는 부스가 있다')) {
    await tapAt(page, dot.sx, dot.sy);
    sh = await sheet(page);
    const code = dot.key.split('|')[1];
    check(sh.state !== 'closed' && sh.text.includes(code), `부스 ${code}을 누르면 그 부스의 카드가 열린다 ("${sh.title}")`);
    await page.locator('.sheet').getByRole('button', { name: '닫기' }).click();
    await settle(page, 500);
  }

  // ---- 4. 2D 단추: 고른 것이 남고, 다시 3D로
  await page.getByRole('button', { name: '2D 지도로 보기' }).click();
  await page.locator('.map-frame svg.map').waitFor();
  let s = await state(page);
  check(s.mode === '2d' && s.svg && !s.canvas && s.stored === '"2d"', '2D 단추를 누르면 지금의 2D 지도가 열리고, 고른 것이 폰에 남는다');
  await open(page);
  await settle(page, 900);
  s = await state(page);
  check(s.mode === '2d' && s.svg && !s.canvas, '2D를 골라 둔 폰은 다시 열어도 2D로 열린다');
  await page.getByRole('button', { name: '3D 지도로 보기' }).click();
  await page.locator('.map-frame canvas.map').waitFor();
  await settle(page, 900);
  s = await state(page);
  check(s.mode === '3d' && s.stored === '"3d"', '3D 단추를 누르면 다시 3D로 가고, 고른 것이 남는다');

  // ---- 5. 지켜야 하는 것: 갈 곳 번호 · 그 날 차례 선 · 내 위치 · 길 안내 선 (3D로 먼저 열리는 길에서)
  const seed = await page.evaluate(async () => {
    const d = await (await fetch('data/exhibitors.json')).json();
    const by = (hall) => d.ex.filter((x) => new RegExp(`^\\d+@${hall}$`).test(x[7][0] || ''));
    const day1 = [...by('LVCC_N').slice(0, 3), ...by('LVCC_C').slice(0, 2)];
    return { list: day1.map((r) => ({ id: r[0], day: 1 })), first: { id: day1[0][0], name: day1[0][1] }, me: day1[2][7][0] };
  });
  const put = (where) => page.evaluate(([list, wh]) => {
    localStorage.setItem('ces2027.profile.v1', JSON.stringify({ nick: '시험', tag: 'stu', line: '', github: '', discord: '' }));
    localStorage.setItem('ces2027.interests.v1', JSON.stringify(list));
    if (wh) localStorage.setItem('ces2027.where.v1', JSON.stringify(wh));
  }, [seed.list, where]);
  await put(null);
  await open(page, '#/map/day/1');
  await page.locator('.map-frame canvas.map').waitFor();
  await page.waitForFunction(() => document.querySelector('#view > .page').three?.pinsOnScreen().length >= 5, null, { timeout: 15000 });
  await settle(page, 1200);
  const day = await three(page, (th) => ({ pins: th.pinsOnScreen(), lines: th.linesOnScreen(), l: th.labelsOnScreen(), w: th.node.clientWidth }));
  const mine = day.pins.filter((p) => seed.list.some((it) => it.id === p.id));
  check(mine.length === 5 && mine.every((p) => p.sx > 0 && p.sx < day.w && p.sy > day.l.band[0] - 1 && p.sy < day.l.band[1] + 1), `갈 곳: 그 날의 번호 다섯이 3D로 먼저 열린 지도에 보이는 칸 안에 선다 (${mine.length}개)`);
  check(day.lines.filter((x) => x.today).length === 1 && day.l.next === seed.first.name.slice(0, 16), `그 날 차례 선이 하나 그려지고 다음에 갈 곳 이름 "${day.l.next}"이 보인다`);
  const pin1 = mine.find((p) => p.id === seed.first.id);
  await tapAt(page, pin1.sx, pin1.sy);
  sh = await sheet(page);
  check(sh.state !== 'closed' && sh.title === seed.first.name, `번호를 누르면 그 회사 "${sh.title}" 카드가 열린다`);
  // 내 위치(부스 번호로 맞춘 자리)와 길 안내
  const meSpot = await three(page, (th, m, booth) => { const i = booth.lastIndexOf('@'); const sp = m.spots.get(`${booth.slice(i + 1)}|${booth.slice(0, i)}`); return { place: booth.slice(i + 1), code: booth.slice(0, i), x: sp.x, z: sp.z }; }, seed.me);
  await put({ by: 'booth', campus: 'lvcc', place: meSpot.place, code: meSpot.code, x: meSpot.x, z: meSpot.z, at: Date.now() });
  await open(page, '#/map/day/1');
  await page.locator('.map-frame canvas.map').waitFor();
  await page.waitForFunction(() => document.querySelector('#view > .page').three?.pinsOnScreen().length >= 5, null, { timeout: 15000 });
  await settle(page, 1200);
  const me = await three(page, (th) => ({ dots: th.dotsOnScreen(), w: th.node.clientWidth, h: th.node.clientHeight }));
  check(me.dots.some((d) => !d.pin && d.sx > 0 && d.sx < me.w && d.sy > 0 && d.sy < me.h), `내 위치: 부스 번호로 맞춘 내 자리의 점이 3D에 선다 (점 ${me.dots.length}개)`);
  await page.locator('.navbar').getByRole('button', { name: '길 안내', exact: true }).click();
  await page.waitForFunction(() => /걸어서/.test(document.querySelector('.navbar').innerText), null, { timeout: 15000 });
  await settle(page, 1000);
  const nav = await three(page, (th) => ({ lines: th.linesOnScreen(), dots: th.dotsOnScreen() }));
  const bar = await page.locator('.navbar').innerText();
  check(nav.lines.some((x) => x.nav && !x.case && x.width >= 2 && x.width <= 4.5) && nav.lines.some((x) => x.nav && x.case) && nav.dots.some((d) => d.pin), '길 안내: 얇은 길 선(흰 테 + 강조색)과 가는 곳 핀이 3D에 그려진다');
  check(bar.includes('짐작'), '길 안내 띠에 "(짐작)"이 그대로 있다');
  await page.locator('.navbar').getByRole('button', { name: '끝내기' }).click();
  await settle(page, 500);
  check(!(await three(page, (th) => th.linesOnScreen())).some((x) => x.nav), '끝내기를 누르면 길 선이 지워진다');

  // ---- 6. 어둡게: 같은 3D, 대비
  await page.evaluate(() => localStorage.setItem('ces2027.theme.v1', JSON.stringify('dark')));
  await open(page);
  await page.locator('.map-frame canvas.map').waitFor();
  await lookLvcc(page);
  l = await letters(page);
  check(l.min >= 14 && l.clash === 0, `어둡게 LVCC 캠퍼스: 글자 ${l.n}개 · 가장 작은 글자 ${l.min}px · 겹침 ${l.clash}`);
  await contrast(page, '어둡게');
  await t.shot(page, '390-lvcc-dark');
  await page.evaluate(() => localStorage.setItem('ces2027.theme.v1', JSON.stringify('light')));

  // ---- 7. 인터넷을 끊고 다시 열어도 같은 장면
  await open(page);
  await page.locator('.map-frame canvas.map').waitFor();
  await page.evaluate(async () => { await navigator.serviceWorker.ready; for (let i = 0; i < 100; i += 1) { const names = await caches.keys(); const name = names.find((n) => n.startsWith('ces2027-')); if (name && (await (await caches.open(name)).keys()).length > 100) return; await new Promise((d) => setTimeout(d, 200)); } });
  await settle(page, 800);
  await lookLvcc(page);
  const online = await state(page);
  t.net.up = false;
  try {
    await page.reload();
    await page.locator('.map-frame canvas.map').waitFor();
    await lookLvcc(page);
    const off = await state(page);
    check(off.mode === '3d' && off.faces > 300 && Math.abs(off.faces - online.faces) <= online.faces * 0.05, `인터넷을 끊고 다시 열어도 3D가 먼저, 같은 장면이다 (그린 면 ${off.faces} · 이어져 있을 때 ${online.faces})`);
    const hallAt = await three(page, (th) => th.screenOf('LVCC_N'));
    await tapAt(page, hallAt[0], hallAt[1]);
    await page.waitForFunction(() => document.querySelector('#view > .page').three.boothsOnScreen().length > 20, null, { timeout: 15000 });
    check(true, '끊긴 채로 노스 홀을 눌러도 지붕이 걷히고 부스가 선다');
    await t.shot(page, '390-offline');
  } finally { t.net.up = true; }

  // ---- 8. 1440 x 900
  const wide = await t.phone({ map: 'auto', width: 1440, height: 900 });
  watch(wide.page);
  await wide.page.goto(`${URL}#/map`);
  await wide.page.locator('.map-frame canvas.map').waitFor();
  await settle(wide.page, 900);
  s = await state(wide.page);
  l = await letters(wide.page);
  check(s.mode === '3d' && s.faces > 100 && l.min >= 14 && l.clash === 0, `1440 지도를 열면 3D가 먼저 선다 (그린 면 ${s.faces} · 글자 ${l.n}개 · 가장 작은 글자 ${l.min}px · 겹침 ${l.clash})`);
  await lookLvcc(wide.page);
  l = await letters(wide.page);
  check(l.min >= 14 && l.clash === 0, `1440 LVCC 캠퍼스: 글자 ${l.n}개 · 가장 작은 글자 ${l.min}px · 겹침 ${l.clash}`);
  check(await wide.page.evaluate(() => document.documentElement.scrollWidth <= 1440), '1440px 폭에서 옆으로 밀리지 않는다');
  await t.shot(wide.page, '1440-lvcc');
  await wide.context.close();

  // ---- 9. 3D를 못 그리는 폰(캔버스가 없다): 지금의 2D가 그대로 열린다
  const none = await t.phone({ map: 'auto', init: () => { HTMLCanvasElement.prototype.getContext = () => null; } });
  watch(none.page);
  await none.page.goto(`${URL}#/map`);
  await none.page.locator('.map-frame svg.map').waitFor();
  await settle(none.page, 1200);
  s = await state(none.page);
  check(s.mode === '2d' && s.svg && !s.canvas && !s.slow, '3D를 못 그리는 폰에서는 말없이 2D 지도가 열린다');
  check(!(await got3d(none.page)), '그 폰은 3D 조각을 불러오지 않는다');
  check(await none.page.evaluate(() => document.querySelectorAll('svg.map [data-place], svg.map .place').length > 5 || document.querySelector('svg.map').childElementCount > 0), '2D 지도에 장소가 그려져 있다');
  await none.page.getByRole('button', { name: '3D 지도로 보기' }).click();
  await none.page.locator('.map-wait').filter({ hasText: '3D를 불러오지 못했다' }).waitFor();
  s = await state(none.page);
  check(s.mode === '2d' && s.svg, '그 폰에서 3D 단추를 누르면 "3D를 불러오지 못했다. 2D로 본다."가 뜨고 2D가 남는다');
  await none.context.close();

  // ---- 10. 느린 폰(다 그리는 데 오래 걸린다): 2D로 열고 까닭을 한 줄로 알린다
  const slow = await t.phone({ map: 'auto', init: () => {
    const fillRect = CanvasRenderingContext2D.prototype.fillRect;
    // 바탕을 칠할 때(한 장에 한 번) 0.15초를 잡아 둔다: 한 장 그리기가 느린 폰을 흉내 낸다.
    CanvasRenderingContext2D.prototype.fillRect = function (x, y, w, h) { if (x === 0 && y === 0 && w > 300 && this.canvas.classList.contains('map')) { const end = Date.now() + 150; while (Date.now() < end); } return fillRect.call(this, x, y, w, h); };
  } });
  watch(slow.page);
  await slow.page.goto(`${URL}#/map`);
  await slow.page.locator('.map-frame svg.map').waitFor();
  await settle(slow.page, 900);
  s = await state(slow.page);
  const flag = await slow.page.evaluate(() => sessionStorage.getItem('ces2027.map3dSlow'));
  check(s.mode === '2d' && s.svg && !s.canvas && s.ms > 90 && flag === '1', `느린 폰(한 장 ${s.ms}ms)에서는 2D 지도가 열린다`);
  check(s.slow && (await slow.page.locator('.map-slow').innerText()) === '3D가 느려 2D로 열었다' && s.stored !== '"2d"', '"3D가 느려 2D로 열었다"가 보이고, 사람이 고른 것으로 남기지는 않는다');
  await slow.page.reload();
  await slow.page.locator('.map-frame svg.map').waitFor();
  await settle(slow.page, 900);
  s = await state(slow.page);
  check(s.mode === '2d' && !s.canvas, '이번에 연 동안은 다시 열어도 2D로 열린다(3D를 다시 해 보느라 버벅이지 않는다)');
  await slow.page.getByRole('button', { name: '3D 지도로 보기' }).click();
  await slow.page.locator('.map-frame canvas.map').waitFor();
  s = await state(slow.page);
  check(s.mode === '3d' && !s.slow, '그래도 3D 단추를 누르면 3D를 연다(고르는 것은 사람이다)');
  await slow.context.close();

  check(consoleErrors.length === 0, `콘솔 오류 0 (${consoleErrors.length}개${consoleErrors.length ? `: ${consoleErrors.slice(0, 3).join(' | ')}` : ''})`);
});
