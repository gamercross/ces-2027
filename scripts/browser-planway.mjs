// 브라우저 시험: 정식 배치도를 넣은 폰의 길 안내 — 배치도의 층 · 벽 · 문으로 걷고, 층을 모르는 GPS · 배치도에 없는 번호 · 대답하지 않는 저장소에서도 거짓으로 안내하지 않는다. 크롬 · WebKit 둘 다.
//   1. 걸음마다 화면에 그려진 줄을 그 층의 칸 · 벽 · 문짝으로 잰다(scripts/wayfind-lib.mjs). 켜지 않은 층의 길은 옅고, 안내를 시작하면 걷기 시작하는 층이 켜지며, 길이 위아래 줄에 가리지 않는다.
//   2. GPS로 2층에서 2층으로 갈 때 1층에서 떠나지 않는다. 층 단추를 누르면 그 층에서 떠난다.
//   3. 배치도에 없는 번호: 점선 · 「대략」 · 속이 빈 핀.   4. 번호로 자리를 맞추면 「정식 배치도의 것이다」.   5. 지도를 미는 동안 바닥 그물을 짜지 않는다.   6. 폰의 저장소가 멈춰도 지도는 배치도 없이 열린다.
// 배치도와 동선은 모두 지어낸 것이다(scripts/fake-planfile.mjs).
// 쓰는 법: node scripts/browser-planway.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<폴더>]

import { run } from './lib-browser.mjs';
import { fakePlanOf } from './fake-planfile.mjs';
import { judgeOf } from './wayfind-lib.mjs';
import { boothBoxes } from '../web/boothgrid.js';
import { openPlan, parsePlan } from '../web/floorplan.js';
import { latLngOf } from '../web/geo.js';

await run({ title: 'planway', timeout: 20000 }, async (t) => {
  const { check } = t;
  const { doc, at, lost } = await fakePlanOf(t.dist);
  const plan = openPlan(parsePlan(doc).doc);
  const [places, osm, guess, ex, off] = await Promise.all(['places', 'osm-map', 'indoor-paths-guess', 'exhibitors', 'booth-spots'].map((f) => t.json(`data/${f}.json`)));
  const judge = judgeOf({ places, osm, guess, plan, boxes: boothBoxes(places, ex, { ...off, plan }) });
  const pick = (k, f) => { const all = [...at.keys()].filter((key) => key.startsWith(`${k}|`) && (k !== 'LVCC_W' || /^\d+$/.test(key.split('|')[1]))), key = all[Math.floor((all.length - 1) * f)]; return { key, text: `${key.split('|')[1]}@${k}`, x: at.get(key)[0], z: at.get(key)[1] }; };
  // 1층 안 → 2층 → 2층 안 → 1층 → 다른 건물 → 배치도에 없는 번호
  const STOPS = [pick('LVCC_W', 0.2), pick('LVCC_W', 0.8), pick('LVCC_W_MTG', 0.1), pick('LVCC_W_MTG', 0.9), pick('LVCC_W', 0.5), pick('LVCC_N', 0.4)];
  const [lk, lc] = lost[0].split('|');
  const day = { 동선: [{ 날: '2027-01-06', 줄: [...STOPS.map((s) => s.text), `${lc}@${lk}`].map((b, i) => ({ id: `w${i + 1}`, 때: `${String(9 + i).padStart(2, '0')}:00`, 글: `연습 회사 ${i + 1}`, 부스: b, ...(i ? { 탈것: '걸어서' } : {}) })) }] };
  const put = async (page, doc2) => {
    await page.goto('about:blank');
    await page.goto(`${t.url}#/prep/list`);
    await page.locator('.prep-page .prep-item').first().waitFor();
    await page.locator('.prep-open-import').click();
    await page.locator('.prep-import input[type="file"]').setInputFiles({ name: '넣기.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(doc2)) });
    await page.waitForFunction(() => document.querySelector('.prep-import').hidden);
  };
  const cold = async (page, hash) => { await page.goto('about:blank'); await page.goto(`${t.url}${hash}`); await page.waitForFunction(() => document.querySelector('.mapx')?.dataset.waynet && document.querySelector('#view > .page')?.mapApi); };
  const lines = (page) => page.evaluate(() => [...document.querySelectorAll('.route-nav polyline')].filter((n) => n.dataset.case !== '1').map((n) => ({ on: n.dataset.on || null, style: n.dataset.rstyle || 'solid', alpha: Number(n.getAttribute('opacity') ?? 1), pts: n.getAttribute('points').trim().split(/\s+/).map((q) => q.split(',').map(Number)) })));
  const tags = (page) => page.evaluate(() => [...document.querySelectorAll('.way-tag text')].map((n) => n.textContent));
  const floorNow = (page) => page.evaluate(() => document.querySelector('.plan-bar:not([hidden]) .plan-floors [aria-pressed="true"]')?.textContent || '');
  const still = (page) => page.evaluate(async () => { const m = document.querySelector('#view > .page').mapApi; let was = '', same = 0; while (same < 8) { const v = m.view.join(); same = v === was ? same + 1 : 0; was = v; await new Promise((r) => requestAnimationFrame(r)); } });
  const goNav = async (page, id) => { await cold(page, `#/map/day/1/${id}`); await page.locator('.stop-card button', { hasText: '길 안내 시작' }).click(); await page.waitForFunction(() => document.querySelector('.route-nav polyline') && /끝내기/.test(document.querySelector('.navbar').innerText)); await still(page); };
  const steps = (page) => page.evaluate(() => `${document.querySelector('.way-part .note')?.textContent || ''} / ${[...document.querySelectorAll('.way-steps li')].map((n) => n.textContent).join(' / ')}`);
  // 길의 모든 점이 위의 줄들(층 · 장소)과 아래 판 사이에 있나
  const hidden = (page) => page.evaluate(() => { const top = document.querySelector('.mapx-top').getBoundingClientRect().bottom, bottom = document.querySelector('.navbar').getBoundingClientRect().top; let n = 0; for (const l of document.querySelectorAll('.route-nav polyline')) { if (l.dataset.case === '1') continue; const m = l.getScreenCTM(); for (const q of l.points) { const y = q.matrixTransform(m).y; if (y < top || y > bottom) n += 1; } } return n; });

  const { page, context } = await t.phone({ width: 430, height: 932, hasTouch: true, map: '2d' });
  await put(page, day);
  await put(page, doc);

  // ---- 1. 「다음」으로 끝까지
  await goNav(page, 'w1');
  const FLOOR = ['', '1층', '1층', '2층', '2층', '1층'];
  for (let i = 1; i < STOPS.length; i += 1) {
    await page.locator('.navbar button', { hasText: /^다음$/ }).click();
    await page.waitForFunction((n) => document.querySelector('.navbar b')?.textContent.includes(`연습 회사 ${n}`) && document.querySelector('.route-nav polyline'), i + 1);
    await still(page);
    const way = await lines(page), a = STOPS[i - 1], b = STOPS[i], hits = way.map((l) => judge(l.pts, [a.x, a.z], [b.x, b.z], l.on)), n = (k) => hits.reduce((s, h) => s + (h[k].size ?? h[k].length), 0);
    const floor = await floorNow(page), dim = way.filter((l) => l.alpha < 1).map((l) => l.on), tag = await tags(page), cut = await hidden(page), up = i === 2 || i === 4;
    const wrong = way.filter((l) => l.on?.startsWith('f:')).filter((l) => { const f = plan.floors.get(l.on.slice(2)); return f.b === 'west' && (f.ko === FLOOR[i]) !== (l.alpha === 1); }).length;
    check(way.length > 0 && n('booths') === 0 && n('walls') === 0 && (i === 5 || floor === FLOOR[i]) && wrong === 0 && (dim.length > 0) === up && (!up || tag.some((x) => /[↑↓] \d층/.test(x))) && cut === 0,
      `걸음 ${i}: 부스 ${n('booths')} · 벽 뚫음 ${n('walls')} · 아는 문 ${n('known')} · 짐작 문 ${n('guess')}, 켠 층 ${floor || '없음(넓게 봄)'} · 옅은 줄 ${dim.length} · 위아래 줄에 가린 점 ${cut}${up ? ` · ${tag.join(' ')}` : ''}`);
    if (up) await t.shot(page, `planway-${i}`);
  }

  // ---- 2. 층을 모르는 GPS: 2층에서 2층으로
  const from = latLngOf(places, STOPS[2].x, STOPS[2].z);
  await page.evaluate(([lat, lng]) => localStorage.setItem('ces2027.where.v1', JSON.stringify({ by: 'gps', campus: 'lvcc', inside: true, meters: 0, lat, lng, accuracy: 12, at: Date.now() })), Array.isArray(from) ? from : [from.lat, from.lng]);
  await goNav(page, 'w4');
  const flat = await lines(page), flatTags = await tags(page), said = await steps(page);
  check(flat.every((l) => l.on === 'f:T2') && !flatTags.some((x) => /[↑↓]/.test(x)) && /2층으로 봤다/.test(said), `GPS로 2층에서 2층으로: 1층에서 떠나 다시 올라가게 하지 않는다 (${flat.map((l) => l.on).join(' ')} · "${said.slice(0, 60)}")`);
  await page.evaluate(() => [...document.querySelectorAll('.plan-floors .seg')].find((b) => b.textContent === '1층').click());
  await page.waitForFunction(() => [...document.querySelectorAll('.way-tag text')].some((n) => /↑ 2층/.test(n.textContent)));
  check((await lines(page))[0].on === 'f:T1', '사람이 1층을 누르면 1층에서 떠나는 길로 바뀐다');
  await page.evaluate(() => localStorage.removeItem('ces2027.where.v1'));

  // ---- 3. 배치도에 없는 번호
  await goNav(page, 'w7');
  const blind = await lines(page), blindSaid = await steps(page);
  const hollow = await page.evaluate(() => document.querySelector('[data-pin="stop:w7"] circle')?.dataset.lost === '1');
  check(blind.at(-1).style === 'dots' && /배치도에 없어 자리를 모른다/.test(blindSaid) && hollow, `배치도에 없는 번호로 가는 길은 점선이고 핀은 속이 비었다 (${blind.map((l) => l.style).join(' ')})`);

  // ---- 4. 번호로 자리 맞추기
  await cold(page, '#/map');
  const note = await page.evaluate(async (code) => { const input = [...document.querySelectorAll('input[aria-label="가까운 부스 번호"]')].find((n) => n.getAttribute('aria-describedby')); input.value = code; input.form.requestSubmit(); for (let i = 0; i < 80; i += 1) { const s = document.querySelector('#map-where-note')?.textContent || ''; if (/맞췄다|찾지 못했다/.test(s)) return s; await new Promise((r) => setTimeout(r, 100)); } return ''; }, STOPS[0].key.split('|')[1]);
  const me = await page.evaluate(() => JSON.parse(localStorage.getItem('ces2027.where.v1')));
  check(/정식 배치도의 것이다/.test(note) && Math.hypot(me.x - STOPS[0].x, me.z - STOPS[0].z) < 1, `번호로 맞추면 배치도의 자리에 서고 그렇게 말한다 ("${note}")`);
  await page.evaluate(() => localStorage.removeItem('ces2027.where.v1'));

  // ---- 5. 손가락이 움직이는 동안은 바닥 그물을 짜지 않는다(배치도의 홀은 그물 하나에 화면이 멈칫한다)
  await cold(page, '#/map');
  const warm = await page.evaluate(async () => {
    const m = document.querySelector('.mapx'), f = document.querySelector('.map-frame'), n = () => Number(m.dataset.warm || 0), wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const poke = () => f.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 9, pointerType: 'touch' }));
    poke(); await wait(60); const a = n();
    for (let i = 0; i < 60; i += 1) { poke(); await wait(30); }
    const b = n();
    for (let i = 0; i < 100 && n() === b; i += 1) await wait(50);
    return [a, b, n()];
  });
  check(warm[0] === warm[1] && warm[2] > warm[1], `지도를 미는 동안 바닥 그물을 짜지 않고, 손을 떼면 이어서 짠다 (${warm.join(' → ')})`);

  // ---- 6. 저장소가 대답하지 않는 폰
  await page.addInitScript(() => { IDBFactory.prototype.open = () => ({}); });
  const t0 = Date.now();
  await cold(page, '#/map');
  const open = Date.now() - t0, late = await page.evaluate(() => ({ bar: !!document.querySelector('.plan-bar'), text: document.querySelector('.map-rough')?.textContent || '' }));
  check(open < 15000 && !late.bar && /배치도를 읽지 못했다/.test(late.text), `폰의 저장소가 멈춰도 지도가 배치도 없이 열리고 그렇게 말한다 ("${late.text}")`);
  check(t.outside.length === 0, `밖으로 나간 요청 ${t.outside.length}번`);
  await context.close();
});
