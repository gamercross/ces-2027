// 브라우저 시험: 걸어가는 길(R89) — 줄이 부스 · 방 · 벽을 뚫지 않고 통로 · 문 · 오르내리는 곳으로 가는지 본다. 크롬 · WebKit 둘 다.
//   1. 날을 보는 동안 길은 「지금 → 다음 한 곳」 하나뿐이다(나머지는 번호로만).  2. 길 안내: 걸음마다 뚫는 곳 0 · 층이 다르면 오르내리는 곳 · 건물이 다르면 문 · 어림이면 점선과 「대략」.
//   4-2. 어느 곳이 다음이어도 말없이 비어 있지 않다(방만 그린 건물 · 길을 모르는 사이 · 루프) · 자리를 준 부스의 카드.  2-1. 짐작한 문은 문마다 점선과 「대략」(퐁텐블로).  3. 「다음」으로 다음 한 곳.  4. 걸은 만큼 옅어지고 남은 거리가 준다. 지도는 저절로 움직이지 않는다.  5. 3D도 같은 길 · 같은 표시.  6. 고른 부스까지 「홀 입구에서 길 보기」.
// 잣대(scripts/wayfind-lib.mjs)는 지도 코드와 따로 짰고 화면에 그려진 줄만 잰다. 앞 판의 지도에 대면 빨강이다.
// 동선은 모두 지어낸 것이다(이 저장소는 공개다). 부스는 받은 자료에서 자리 차례로 고른다.
// 쓰는 법: node scripts/browser-wayfind.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<폴더>]

import { run } from './lib-browser.mjs';
import { judgeOf, sum } from './wayfind-lib.mjs';
import { boothBoxes } from '../web/boothgrid.js';

await run({ title: 'wayfind', timeout: 20000 }, async (t) => {
  const { check } = t;
  const [places, osm, guess, ex, off] = await Promise.all(['places', 'osm-map', 'indoor-paths-guess', 'exhibitors', 'booth-spots'].map((f) => t.json(`data/${f}.json`)));
  const boxes = boothBoxes(places, ex, off);
  const judge = judgeOf({ places, osm, guess, boxes });
  // 홀마다 부스를 자리 차례로 늘어놓고 f(0 ~ 1)쯤의 것을 고른다
  const pick = (k, f) => { const all = [...boxes].filter(([key, b]) => key.startsWith(`${k}|`) && /\|\d+$/.test(key) && !b.lost).sort((a, b) => a[1].x + a[1].z - b[1].x - b[1].z); const [key, b] = all[Math.floor((all.length - 1) * f)]; return { booth: `${key.split('|')[1]}@${k}`, key, x: b.x, z: b.z, k }; };
  // 지어낸 하루: 노스 안 → 센트럴(문) → 센트럴 안 → 웨스트(바깥 길) → 베네시안 2층 → 1층(오르내리는 곳) → 1층 안
  const STOPS = [pick('LVCC_N', 0.2), pick('LVCC_N', 0.8), pick('LVCC_C', 0.7), pick('LVCC_C', 0.1), pick('LVCC_W', 0.5), pick('VEN_AD', 0.5), pick('VEN_G', 0.3), pick('VEN_G', 0.9)];
  const PLAN = { 이름: '지어낸 동선', 동선: [
    { 날: '2027-01-06', 줄: STOPS.map((s, i) => ({ id: `w${i + 1}`, 때: `${String(9 + i).padStart(2, '0')}:00`, 글: `연습 회사 ${i + 1}`, 부스: s.booth, ...(i ? { 탈것: i === 5 ? '셔틀' : '걸어서' } : {}) })) },
    { 날: '2027-01-07', 줄: [pick('LVCC_S1', 0.3), pick('LVCC_S1', 0.7), pick('LVCC_W', 0.5), { booth: `${[...boxes.keys()].find((k) => k.startsWith('FONT|')).split('|')[1]}@FONT` }].map((s, i) => ({ id: `v${i + 1}`, 때: `1${i}:00`, 글: `연습 둘째 날 ${i + 1}`, 부스: s.booth })) },
    // 셋째 날: 방만 그린 건물(윈 회의장)에서 떠나고, 길을 모르는 건물(앙코르 회의장)을 들르고, 자료에 없는 부스에 파일이 자리를 준다
    { 날: '2027-01-08', 줄: [{ 장소: 'WYNN_C' }, { 부스: STOPS[4].booth }, { 장소: 'WYNN_E' }, { 부스: '99998@LVCC_N', 위치: [36.1326, -115.1521] }, { 부스: '99999@LVCC_N' }, { 장소: 'LVCC_W', 탈것: '루프' }, { 장소: 'LVCC_N_MTG' }, { 장소: 'WYNN_E', 탈것: '루프' }].map((s, i) => ({ id: `x${i + 1}`, 때: `1${i}:00`, 글: `연습 셋째 날 ${i + 1}`, ...s })) }] };
  const floorY = (k) => places.places.find((p) => p.k === k).floorY ?? 0;
  const building = (k) => places.gpsAreas.find((a) => a.places.includes(k))?.ko || k;

  const start = async (map) => {
    const { page, context } = await t.phone({ width: 375, height: 812, hasTouch: true, map });
    await page.goto(`${t.url}#/prep/list`);
    await page.locator('.prep-page .prep-item').first().waitFor();
    await page.locator('.prep-open-import').click();
    await page.locator('.prep-import input[type="file"]').setInputFiles({ name: '동선.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(PLAN)) });
    await page.waitForFunction(() => !!localStorage.getItem('ces2027.stops.v1'));
    const cold = async (hash) => {
      await page.evaluate(() => localStorage.removeItem('ces2027.nav.v1')).catch(() => {});
      await page.goto('about:blank');
      await page.goto(`${t.url}${hash}`);
      await page.waitForFunction(() => document.querySelector('#view > .page')?.mapApi);
      await page.evaluate(() => document.querySelector('#view > .page').mapApi.ensureFull());
      // 길을 찾을 준비(앞 판에는 waynet이 없어 길 그물만 기다린다)
      await page.waitForFunction(() => document.querySelector('.mapx')?.dataset.waynet || (document.querySelector('.mapx')?.dataset.roadnet && !document.querySelector('.mapx').dataset.wayfind), null, { timeout: 20000 });
      await page.waitForTimeout(300);
    };
    const standAt = (s) => page.evaluate(([w]) => localStorage.setItem('ces2027.where.v1', JSON.stringify({ ...w, at: Date.now() })), [{ by: 'booth', code: s.key.split('|')[1], place: s.k, campus: places.places.find((p) => p.k === s.k).c, x: s.x, z: s.z }]);
    return { page, context, cold, standAt };
  };
  const linesOf = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].filter((n) => n.dataset.case !== '1').map((n) => ({ style: n.dataset.rstyle || 'solid', alpha: Number(n.getAttribute('opacity') ?? 1), today: n.dataset.today === '1', pts: n.getAttribute('points').trim().split(/\s+/).map((q) => q.split(',').map(Number)) })), sel);
  const ends = (s) => [s.x, s.z];
  const pierced = (lines, a, b) => lines.reduce((n, l) => n + sum(judge(l.pts, a, b)), 0);
  const bar = (page) => page.evaluate(() => document.querySelector('.navbar')?.innerText.replace(/\n+/g, ' · ') || '');
  const tags = (page) => page.evaluate(() => [...document.querySelectorAll('.way-tag text')].map((n) => n.textContent));

  const { page, context, cold, standAt } = await start('2d');
  // ---- 1. 하루 동선: 길 하나
  await standAt(STOPS[0]);
  await page.evaluate(() => { const day = 1; localStorage.setItem('ces2027.stops.seen.v1', JSON.stringify({})); return day; });
  await cold('#/map/day/1');
  const order = await linesOf(page, '.route-order polyline');
  const pins = await page.locator('[data-pin^="stop:"]').count();
  const first = order.length ? pierced(order, ends(STOPS[0]), ends(STOPS[0])) : -1;
  check(pins === STOPS.length && order.every((l) => l.today) && first <= 0 && await page.locator('#me-layer line, #me-layer polyline:not(.trail)').count() === 0, `하루 동선: 번호 ${pins}개는 다 보이고, 줄은 「지금 → 다음 한 곳」뿐이며 곧은 줄이 없다 (줄 ${order.length}개 · 뚫은 곳 ${Math.max(0, first)})`);
  await page.evaluate(() => localStorage.removeItem('ces2027.where.v1'));
  await cold('#/map/day/1');
  const door = await linesOf(page, '.route-order polyline');
  check(door.length >= 1 && door.every((l) => l.today) && pierced(door, undefined, ends(STOPS[0])) === 0, `내 자리를 모르면 그 홀의 입구에서 첫 곳까지 길 하나를 보인다 (줄 ${door.length}개 · 뚫은 곳 ${pierced(door, undefined, ends(STOPS[0]))})`);

  // ---- 2. 길 안내: 걸음마다
  for (let i = 1; i < STOPS.length; i += 1) {
    const a = STOPS[i - 1], b = STOPS[i];
    await standAt(a);
    await cold(`#/map/day/1/w${i + 1}`);
    await page.locator('.stop-card button', { hasText: '길 안내 시작' }).click();
    await page.waitForFunction(() => document.querySelector('.route-nav polyline') && /끝내기/.test(document.querySelector('.navbar').innerText));
    const way = await linesOf(page, '.route-nav polyline'), text = await bar(page), tag = await tags(page);
    await page.evaluate(() => document.querySelector('#view > .page').mapApi.menu('full'));
    const list = await page.locator('.way-steps li').allTextContents();
    const rough = way.some((l) => l.style === 'dots');
    const up = building(a.k) === building(b.k) && Math.abs(floorY(a.k) - floorY(b.k)) >= 6, out = a.k !== b.k && !up;
    const bad = pierced(way, ends(a), ends(b));
    const note = await page.locator('.way-part .note').textContent().catch(() => '');
    check(bad === 0 && way.length > 0 && /\d+(m|km)/.test(text) && /걸어서/.test(text) && (!up || (tag.some((x) => /[↑↓] \d층/.test(x)) && list.some((x) => /(에스컬레이터|승강기)로 \d층/.test(x)))) && (!out || list.some((x) => /문을 지나/.test(x))) && (!rough || /대략/.test(note + list.join())) && await page.locator('.route-order polyline').count() === 0,
      `길 안내 ${i} → ${i + 1} (${a.k} → ${b.k}): 뚫은 곳 ${bad} · ${up ? '오르내리는 곳을 지난다' : out ? '문을 지난다' : '통로로 간다'} · ${rough ? '점선에 「대략」' : '실선'} · 안내 ${list.length}줄 ("${text.slice(0, 60)}")`);
    if (i === 2 || i === 6) await t.shot(page, `wayfind-2d-${i}`);
  }

  // ---- 3. 「다음」: 앞 곳을 시작으로 다음 한 곳
  await page.evaluate(() => localStorage.removeItem('ces2027.where.v1'));
  await cold('#/map/day/1/w2');
  await page.locator('.stop-card button', { hasText: '길 안내 시작' }).click();
  await page.locator('.navbar button', { hasText: /^다음$/ }).click();
  await page.waitForFunction(() => /연습 회사 3/.test(document.querySelector('.navbar').innerText) && document.querySelector('.route-nav polyline'));
  const then = await linesOf(page, '.route-nav polyline'), thenBar = await bar(page);
  check(Math.hypot(then[0].pts[0][0] - STOPS[1].x, then[0].pts[0][1] - STOPS[1].z) < 12 && pierced(then, ends(STOPS[1]), ends(STOPS[2])) === 0 && /앞 곳에서 약 \d/.test(thenBar), `「다음」을 누르면 앞 곳에서 다음 한 곳까지의 길로 바뀐다 ("${thenBar.slice(0, 80)}")`);

  // ---- 4. 걸은 만큼 옅어진다 · 저절로 움직이지 않는다
  const path = then.flatMap((l) => l.pts), mid = path[Math.floor(path.length / 2)];
  await standAt(STOPS[1]);
  await page.evaluate(() => document.querySelector('#view > .page').mapApi.drawMe());
  // 앞에서 누른 것(「다음」)의 움직임이 다 끝난 뒤의 자리
  await page.evaluate(async () => { const m = document.querySelector('#view > .page').mapApi; let was = '', same = 0; while (same < 8) { const v = m.view.join(); same = v === was ? same + 1 : 0; was = v; await new Promise((r) => requestAnimationFrame(r)); } });
  const full = await bar(page), view0 = await page.evaluate(() => document.querySelector('#view > .page').mapApi.view.join());
  await page.evaluate(([x, z]) => { const w = JSON.parse(localStorage.getItem('ces2027.where.v1')); localStorage.setItem('ces2027.where.v1', JSON.stringify({ ...w, x, z, code: '' })); document.querySelector('#view > .page').mapApi.drawMe(); }, mid);
  await page.waitForTimeout(700);
  const half = await bar(page), view1 = await page.evaluate(() => document.querySelector('#view > .page').mapApi.view.join());
  const cut = await linesOf(page, '.route-nav polyline');
  const m = (s) => { const q = /([\d.]+)(km|m) · 걸어서/.exec(s); return q ? Number(q[1]) * (q[2] === 'km' ? 1000 : 1) : NaN; };
  check(cut.some((l) => l.alpha < 0.5) && cut.some((l) => l.alpha === 1) && m(half) < m(full) && view0 === view1, `걸으면 지나온 길은 옅게 남고 남은 거리가 준다 (${m(full)}m → ${m(half)}m). 지도는 저절로 움직이지 않는다 (${view0 === view1})`);
  await page.locator('.navbar button', { hasText: '끝내기' }).click();
  check(await page.locator('.route-nav polyline').count() === 0, '「끝내기」를 누르면 길이 지워진다');

  // ---- 4-1. 길이 끊긴 걸음(층을 오르는 곳을 모르는 건물): 모른다는 말이 다른 글에 가리지 않는다
  await page.evaluate(() => localStorage.removeItem('ces2027.where.v1'));
  await cold('#/map/day/2/v4');
  await page.locator('.stop-card button', { hasText: '길 안내 시작' }).click();
  await page.waitForFunction(() => document.querySelector('.route-nav polyline') && /끝내기/.test(document.querySelector('.navbar').innerText));
  const lostTags = await tags(page);
  await page.evaluate(() => document.querySelector('#view > .page').mapApi.menu('full'));
  const lostSteps = await page.locator('.way-steps li').allTextContents();
  check(lostTags.length > 1 && lostTags.at(-1) === '여기부터 모름' && lostSteps.some((x) => /길을 몰라요. 안내판을 봐요/.test(x)), `길이 끊긴 걸음은 모른다고 말하고, 그 말이 맨 위에 보인다 (${lostTags.join(' · ')})`);
  await page.locator('.navbar button', { hasText: '끝내기' }).click();

  // ---- 2-1. 문마다: 짐작한 문을 지나는 자리는 점선이고 「대략」이라고 말한다. 퐁텐블로는 적힌 문으로 들어간다
  await cold('#/map/day/2/v3');
  await page.locator('.stop-card button', { hasText: '길 안내 시작' }).click();
  await page.locator('.navbar button', { hasText: /^다음$/ }).click();
  await page.waitForFunction(() => /연습 둘째 날 4/.test(document.querySelector('.navbar').innerText) && document.querySelector('.route-nav polyline'));
  const hotel = await linesOf(page, '.route-nav polyline');
  await page.evaluate(() => document.querySelector('#view > .page').mapApi.menu('full'));
  const hotelSteps = await page.locator('.way-steps li').allTextContents();
  const doors = hotel.flatMap((l) => judge(l.pts).guess.filter(([k]) => k.startsWith('FONT')).map(([k, x, z]) => ({ k, x, z, style: l.style })));
  check(doors.length > 0 && doors.every((d) => d.style === 'dots') && hotelSteps.some((x) => /문을 지나 퐁텐블로/.test(x)) && hotelSteps.some((x) => /로비를 지나요 \(자리는 대략\)/.test(x)), `퐁텐블로로 들어가는 짐작한 문은 점선이고 「대략」이라고 말한다 (${doors.map((d) => `${d.k} ${Math.round(d.x)},${Math.round(d.z)} ${d.style}`).join(' · ') || '문 없음'} · ${hotelSteps.filter((x) => /문을|로비/.test(x)).join(' / ')})`);
  await page.locator('.navbar button', { hasText: '끝내기' }).click();

  // ---- 4-2. 날을 고르면 어느 곳이 다음이어도 말없이 비어 있지 않다: 줄이 다음 곳에 닿거나, 줄이 없으면 까닭이 아래 띠에 보인다
  const nextSub = () => page.evaluate(() => { const n = document.querySelector('.navbar'); return n && !n.hidden && n.getBoundingClientRect().height > 0 ? n.innerText.replace(/\n+/g, ' · ') : ''; });
  // 까닭이 좁은 폰에서 말줄임으로 잘리지 않고 끝까지 보이는가
  const whole = () => page.evaluate(() => { const w = document.createTreeWalker(document.querySelector('.navbar'), NodeFilter.SHOW_TEXT), say = '길을 몰라요. 안내판을 봐요'; for (let n = w.nextNode(); n; n = w.nextNode()) { const at = n.data.indexOf(say); if (at < 0) continue; const r = document.createRange(); r.setStart(n, at); r.setEnd(n, at + say.length); return r.getBoundingClientRect().right <= n.parentElement.getBoundingClientRect().right + 0.5; } return false; });
  const LOST = /길을 몰라요\. 안내판을 봐요/;
  for (const [i, want] of [[1, 'line'], [2, 'line'], [3, 'lost'], [4, 'lost'], [5, 'line'], [6, 'loop']]) {
    await page.evaluate((n) => localStorage.setItem('ces2027.stopsSeen.v1', JSON.stringify(Object.fromEntries(Array.from({ length: n }, (_, j) => [`x${j + 1}`, true])))), i - 1);
    await cold('#/map/day/3');
    const step = await linesOf(page, '.route-order polyline'), say = await nextSub(), goal = await page.evaluate((id) => { const c = document.querySelector(`[data-pin="stop:${id}"] circle`); return [Number(c.getAttribute('cx')), Number(c.getAttribute('cy'))]; }, `x${i}`);
    const tail = step.length ? Math.hypot(step.at(-1).pts.at(-1)[0] - goal[0], step.at(-1).pts.at(-1)[1] - goal[1]) : Infinity;
    const good = want === 'line' ? step.length > 0 && tail < 60 && !LOST.test(say) && (i !== 2 || step.some((l) => l.style === 'solid')) : !step.length && (want === 'lost' ? LOST.test(say) && await whole() : /루프/.test(say) && !LOST.test(say));
    check(good, `셋째 날 ${i}번이 다음일 때: ${{ line: '줄이 다음 곳에 닿는다', lost: '모르는 사이라 줄이 없고 까닭이 잘리지 않고 보인다', loop: '땅속 루프라 줄이 없고 루프라고 말한다' }[want]} (줄 ${step.length} · 실선 ${step.filter((l) => l.style === 'solid').length} · 끝에서 ${Math.round(tail)}m · 「${say}」)`);
    if (i <= 3) await t.shot(page, `wayfind-gap-${i}`);
  }
  // 모르는 사이인 곳으로 「길 안내」를 켜도 줄 없이 거리 · 「도착」을 말하지 않는다(내 자리를 알 때 · 모를 때)
  for (const from of [STOPS[4], null]) {
    await page.evaluate(() => { localStorage.setItem('ces2027.stopsSeen.v1', JSON.stringify({ x1: true, x2: true })); localStorage.removeItem('ces2027.where.v1'); });
    if (from) await standAt(from);
    await cold('#/map/day/3');
    await page.locator('.navbar button', { hasText: '길 안내' }).click();
    await page.waitForFunction(() => /끝내기/.test(document.querySelector('.navbar').innerText));
    await page.waitForTimeout(600);
    const say = await nextSub(), drawn = (await linesOf(page, '.route-nav polyline')).length, list = await page.evaluate(() => document.querySelector('.way-part')?.textContent || '');
    check(!drawn && LOST.test(say) && await whole() && !/도착|\d(m|km)|걸어서/.test(say + list), `길 안내, 길을 모르는 곳(${from ? '내 자리를 안다' : '모른다'}): 줄 · 거리 · 「도착」 없이 모른다고 말한다 (줄 ${drawn} · 「${say}」 · 가는 길 「${list}」)`);
    if (from) await t.shot(page, 'wayfind-nav-lost');
  }
  // 루프를 타고 가는 걸음도 같다: 길을 모르면 거리 · 분 없이 까닭 한 줄(내 자리를 알 때 · 모를 때 · 「다음」으로 앞 곳에서 떠날 때). 길을 아는 루프 걸음은 「루프를 탄다. 걸으면 …」 그대로다
  for (const [how, from, n] of [['내 자리를 안다', STOPS[4], 8], ['모른다', null, 8], ['앞 곳에서', null, 7], ['길을 아는 곳', STOPS[0], 6]]) {
    await page.evaluate((k) => { localStorage.setItem('ces2027.stopsSeen.v1', JSON.stringify(Object.fromEntries(Array.from({ length: k }, (_, j) => [`x${j + 1}`, true])))); localStorage.removeItem('ces2027.where.v1'); }, n - 1);
    if (from) await standAt(from);
    await cold('#/map/day/3');
    await page.locator('.navbar button', { hasText: '길 안내' }).click();
    if (n === 7) await page.locator('.navbar button', { hasText: /^다음$/ }).click();
    await page.waitForFunction((k) => { const s = document.querySelector('.navbar').innerText; return /끝내기/.test(s) && s.includes(`연습 셋째 날 ${k}`); }, n === 7 ? 8 : n);
    await page.waitForTimeout(600);
    const say = await nextSub(), drawn = (await linesOf(page, '.route-nav polyline')).length, list = await page.evaluate(() => document.querySelector('.way-part')?.textContent || '');
    const good = n === 6 ? drawn > 0 && !LOST.test(say) && /루프를 타요\. 걸으면 \d+분 · [\d.]+(m|km)/.test(say)
      : !drawn && say.split('길을 몰라요').length === 2 && await whole() && !/도착|\d(m|km)|\d분|걸어서|걸으면/.test(say + list) && (!from || /루프를 타요/.test(say));
    check(good, `길 안내, 루프를 타는 걸음(${how}): ${n === 6 ? '줄과 걷는 거리를 그대로 말한다' : '거리 · 분 없이 모른다고 한 번 말한다'} (줄 ${drawn} · 「${say}」 · 가는 길 「${list}」)`);
    if (n === 8 && from) await t.shot(page, 'wayfind-nav-lost-loop');
  }
  // 끝만 모르는 길(웨스트에서 노스 회의실까지): 아는 데까지 줄을 긋고, 차례의 끝은 「도착」이 아니라 모른다는 말이다
  {
    await page.evaluate(() => { localStorage.setItem('ces2027.stopsSeen.v1', JSON.stringify({ x1: true, x2: true, x3: true, x4: true, x5: true, x6: true })); });
    await standAt(STOPS[4]);
    await cold('#/map/day/3');
    await page.locator('.navbar button', { hasText: '길 안내' }).click();
    await page.waitForFunction(() => document.querySelector('.route-nav polyline'));
    await page.waitForTimeout(600);
    const list = await page.evaluate(() => document.querySelector('.way-part')?.textContent || '');
    check(LOST.test(list) && !/도착/.test(list + await nextSub()), `길 안내, 끝만 모르는 길: 줄은 긋고 「도착」 대신 모른다고 말한다 (가는 길 「${list}」)`);
  }
  await page.evaluate(() => localStorage.removeItem('ces2027.stopsSeen.v1'));
  // 자료에 없는 부스의 카드: 파일이 자리를 줬으면 「홀 가운데」라고 하지 않는다
  const said = [];
  for (const id of ['x4', 'x5']) { await cold(`#/map/day/3/${id}`); await page.locator('.stop-card').waitFor(); said.push(await page.locator('.stop-card').innerText()); }
  check(!/홀 가운데/.test(said[0]) && /파일에 적힌 자리에 찍었어요/.test(said[0]) && /홀 가운데에 찍었어요/.test(said[1]), '자료에 없는 부스: 파일이 자리를 준 카드에는 「홀 가운데」가 없고, 자리도 없는 카드에는 그대로 있다');

  // ---- 6. 고른 부스까지 「홀 입구에서 길 보기」
  await page.evaluate(() => localStorage.removeItem('ces2027.where.v1'));
  await cold('#/map');
  const id = ex.ex.find((r) => (r[7] || []).includes(STOPS[3].booth))[0];
  await cold(`#/map/at/${encodeURIComponent(id)}`);
  const look = page.getByRole('button', { name: '홀 입구에서 길 보기' }).first();
  await look.waitFor();
  await look.click();
  await page.waitForFunction(() => document.querySelector('.route-nav polyline, #me-layer polyline'));
  const one = await linesOf(page, '.route-nav polyline, #me-layer polyline');
  const goal = one.at(-1).pts.at(-1);
  check(pierced(one, undefined, goal) === 0, `「홀 입구에서 길 보기」도 통로를 따라간다 (줄 ${one.length}개 · 뚫은 곳 ${pierced(one, undefined, goal)})`);
  await context.close();

  // ---- 5. 3D: 같은 길 · 같은 표시
  const d3 = await start('3d');
  await d3.standAt(STOPS[6]);
  await d3.cold('#/map/day/1/w6');
  await d3.page.waitForFunction(() => document.querySelector('#view > .page')?.three);
  await d3.page.locator('.stop-card button', { hasText: '길 안내 시작' }).click();
  await d3.page.waitForFunction(() => document.querySelector('#view > .page').three.linesOnScreen().some((l) => l.nav));
  const s3 = await d3.page.evaluate(() => { const g = document.querySelector('#view > .page').three; return { nav: g.linesOnScreen().filter((l) => l.nav && !l.case).length, other: g.linesOnScreen().filter((l) => !l.nav).length, tags: g.node.dataset.tags || '' }; });
  check(s3.nav >= 2 && s3.other === 0 && /[↑↓] \d층/.test(s3.tags), `3D에도 같은 길 하나와 층 바뀌는 표시가 선다 (길 토막 ${s3.nav} · 다른 줄 ${s3.other} · 표시 "${s3.tags}")`);
  await t.shot(d3.page, 'wayfind-3d');
  await d3.context.close();
});
