// 브라우저 시험: 층 지도(#/floormap, R97). 폰에 넣은 지도 묶음을 3D로 그리고 층을 벌려 본다. 크롬 · WebKit 둘 다.
//   1. 안 넣은 폰: 「지도 파일 고르기」만 보이고, 지도 탭의 지도는 앱 지도 그대로다. 앱 지도의 「지도 보기」에 「층 지도」가 있다.
//   2. 넣기: 틀린 파일은 한 줄로 거절하고 아무것도 남기지 않는다. 묶음 파일(gzip)을 넣으면 지도가 열린다. 받은 날은 정보 단추 안에 있다(R112).
//   3. 그림 규칙: 동선 층은 걷어 내고 모든 부스를 그린다. 장소 이름표는 숨긴다.
//   4. 층 벌리기: 켜면 층 사이가 벌어지고(0 · 120 · 240), 끄면 실제 높이(0 · 16 · 34)다. 오르내리는 기둥은 지도에 있는 층끼리만 잇는다.
//   5. 층 고르기: 고른 층의 부스만 보이고, 보는 가운데가 그 층의 높이로 간다.
//   6. 찾기: 이름으로 찾아 누르면 그 부스로 가고(그 층의 높이), 이름과 부스 번호가 뜬다.
//      카드에는 전시사의 분야 · 소개가 같이 뜨고, 이름 없는 칸은 「배정 전」, 옛 목록에만 이름이 있는 칸은 「짐작」이다.
//   7. 지도 HTML 파일로 넣어도 같다. 파일 안의 코드는 돌리지 않는다.
//      묶음에 한국어로 옮긴 이름 · 소개가 있으면(R99) 한국어를 앞에 두고 원래 이름을 같이 보인다. 한국어 이름으로도 찾는다.
//      찾기는 회사마다 한 줄이다(R100): 칸이 여럿인 회사를 고르면 칸마다 표시가 서고, 여러 건물에 있으면 카드에서 건물을 고른다.
//   8. 넣은 뒤 지도는 층 지도 하나다(R98): 지도(#/map)도, 회사를 골라 온 주소(#/map/at/…)도 층 지도에서 열린다. 이 지도가 앱의 지도라서 「앱 지도」 단추는 없다(R112).
//      층 지도에 없는 회사와 날의 동선(#/map/day/…)만 앱 지도가 받는다.
//   9. 인터넷을 끊고 다시 열어도 열린다. 밖으로 나가는 요청이 없다. 파일로 넣은 지도는 뺄 수 있고, 빼면 넣기 전으로 돌아간다. 360px에서 위 줄이 넘치지 않는다.
//   7-다2. 지도의 범위(R113): 전시장 둘레 밖으로는 옮겨지지 않는다.
//  10. 배포에 묶음이 실려 있으면(map-pack.json) 파일을 고르지 않아도 지도(#/map)가 바로 층 지도로 열리고, 끊고 다시 열어도 열린다. 안 실린 배포는 앱 지도 그대로이고, 묻지도 폰에 적지도 않는다. 손님 화면(#/got)에서도 묻지 않는다.
//      배포의 지도가 바뀌면 거기서 받은 폰은 다음에 열 때 새것으로 바뀐다. 파일로 넣은 폰은 그대로다. 배포에서 받은 지도에는 빼는 단추도 없다.
//  11. 막힌 때에 나갈 길: 지도가 없고 받을 수도 없으면 앱 지도가 열린다. 받는 동안 · 받지 못한 때 · 속이 깨진 묶음 · 늦게 열리는 폰에서는 「앱 지도 보기」가 있다. 새 지도를 받는 동안에는 옛 지도를 그대로 본다.
//      지도 엔진 파일이 오지 않고 매달려도 같다. 받는 중에 드나들어도 같은 묶음은 한 번만 받는다.
// 지도 묶음은 지어낸 것이다(scripts/fake-mappack.mjs).
// 쓰는 법: node scripts/browser-floormap.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<폴더>]

import { createHash } from 'node:crypto';
import { rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { run } from './lib-browser.mjs';
import { fakePack, NAMES, shipSwap } from './fake-mappack.mjs';

await run({ title: 'floormap', timeout: 20000 }, async (t) => {
  const { check } = t;
  const pack = fakePack();
  const until = async (page, ok, ms = 15000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await ok().catch(() => false)) return true; await page.waitForTimeout(100); } return false; };
  const cold = async (page, hash) => { await page.goto('about:blank'); await page.goto(`${t.url}${hash}`); };
  const state = (page) => page.evaluate(() => ({ ...document.querySelector('.fmap')?.dataset }));
  const ready = (page) => until(page, async () => (await state(page)).state === 'ready');
  const said = (page) => page.evaluate(() => document.querySelector('.fmap [role="status"]')?.textContent || '');
  const put = async (page, buffer, name, mimeType = 'application/gzip') => {
    await page.locator('.fmap input[type="file"]').setInputFiles({ name, mimeType, buffer });
    await until(page, async () => (await state(page)).state === 'ready' || /아니|못|빈|크다|커요/.test(await said(page)));
    await page.waitForTimeout(300);
  };
  const map = (page, fn, arg) => page.evaluate(([f, a]) => new Function('map', 'a', `return (${f})(map, a)`)(document.querySelector('.fmap').fmap.map, a), [fn.toString(), arg]);
  const settled = async (page) => { await until(page, () => map(page, (m) => m.loaded() && !m.isMoving())); await page.waitForTimeout(900); };
  const kept = (page) => page.evaluate(async () => (await caches.has('ces2027keep-map-v1')) ? (await (await caches.open('ces2027keep-map-v1')).keys()).length : 0);

  // 1. 안 넣은 폰
  const { page } = await t.phone({ width: 390, height: 844, hasTouch: true });
  await cold(page, '#/floormap');
  await page.locator('.fmap').waitFor();
  const empty = await page.evaluate(() => ({ state: document.querySelector('.fmap').dataset.state, pick: document.querySelector('.fmap .btn')?.textContent, canvas: !!document.querySelector('.fmap canvas'), lib: !!window.maplibregl }));
  check(empty.state === 'empty' && empty.pick === '지도 파일 고르기' && !empty.canvas && !empty.lib, '안 넣은 폰: 「지도 파일 고르기」만 보이고 지도 엔진은 불러오지 않는다');
  await cold(page, '');
  await page.locator('.fc-all-map').waitFor();
  const light = await page.evaluate(() => ({ hash: location.hash, tab: document.querySelector('.tabs a[data-tab="map"]').getAttribute('href'), lib: !!window.maplibregl }));
  check(light.hash === '#/find' && light.tab === '#/find' && !light.lib, `안 넣은 폰: 앱을 열면 전처럼 고른 회사(목록)이고 지도 엔진은 불러오지 않는다 (${light.hash})`);
  await cold(page, '#/map');
  await page.locator('.map-frame .map, .map-frame canvas').first().waitFor();
  const appMap = await page.evaluate(() => ({ hash: location.hash, link: document.querySelector('.floormap-link')?.getAttribute('href') }));
  check(appMap.hash === '#/map' && appMap.link === '#/floormap', '안 넣은 폰: 지도는 앱 지도 그대로이고, 「지도 보기」에 「층 지도」로 가는 줄이 있다');

  // 2. 넣기
  await cold(page, '#/floormap');
  await page.locator('.fmap').waitFor();
  await put(page, Buffer.from('{"이름":"목록"}'), '목록.json', 'application/json');
  const bad1 = await said(page);
  await put(page, Buffer.from('<!doctype html><title>그냥 쪽</title><p>지도 아님</p>'), '쪽.html', 'text/html');
  const bad2 = await said(page);
  check(/아니/.test(bad1) && /아니/.test(bad2) && (await state(page)).state === 'empty' && (await kept(page)) === 0, `틀린 파일은 한 줄로 거절하고 아무것도 남기지 않는다 (${bad1})`);
  await put(page, pack.gz, '지도.gz');
  check(await ready(page), '묶음 파일(gzip)을 넣으면 층 지도가 열린다');
  await settled(page);
  const first = await page.evaluate(() => ({ segs: [...document.querySelectorAll('.fmap-floors .seg')].map((b) => `${b.textContent}${b.getAttribute('aria-pressed') === 'true' ? '*' : ''}`).join(' '), gap: document.querySelector('.fmap-gap').getAttribute('aria-pressed'), note: document.querySelector('.fmap-got')?.textContent, face: document.querySelector('.fmap-more summary').innerText.trim(), faceName: document.querySelector('.fmap-more summary').getAttribute('aria-label'), shown: document.querySelector('.fmap-got')?.checkVisibility(), canvas: !!document.querySelector('.fmap-map canvas'), kind: localStorage.getItem('ces2027.mapKind.v1') }));
  check(first.segs === '모두* 1층 2층 4층' && first.gap === 'true' && first.canvas && first.kind === '"pack"', `층 단추는 묶음에 든 층이고(${first.segs}) 벌리기가 켜진 채 열린다`);
  await page.locator('.fmap-more summary').click();
  const opened0 = await page.evaluate(() => document.querySelector('.fmap-got')?.checkVisibility() === true);
  await page.locator('.fmap-more summary').click();
  check(first.note === '공식 배치도 · 받은 날 12/1' && first.face === 'i' && first.faceName === '지도 정보' && first.shown === false && opened0, `지도의 얼굴에는 받은 날 줄이 없고(작은 정보 단추 하나), 누르면 출처와 받은 날이 보인다 (${first.note} · 얼굴 "${first.face}")`);

  await t.shot(page, 'floormap-first');

  // 두 손가락: 벌리면서 돌리면 키우기와 돌리기가 함께 된다(R101). 손가락 둘은 크롬에서만 흉내 낼 수 있다.
  const cdp = await page.context().newCDPSession(page).catch(() => null);
  if (cdp) {
    const camOf = () => map(page, (m) => ({ center: m.getCenter().toArray(), zoom: m.getZoom(), bearing: m.getBearing(), pitch: m.getPitch() }));
    const pinch = async (d0, d1, deg) => {
      const at = (k) => { const d = d0 + (d1 - d0) * k, r = (deg * k * Math.PI) / 180, x = (Math.cos(r) * d) / 2, y = (Math.sin(r) * d) / 2; return [{ x: 195 - x, y: 420 - y, id: 1 }, { x: 195 + x, y: 420 + y, id: 2 }]; };
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
      for (let i = 1; i <= 20; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(i / 20) }); await page.waitForTimeout(16); }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await settled(page);
    };
    const c0 = await camOf();
    await pinch(160, 260, 10);
    const c1 = await camOf();
    await pinch(160, 260, 0);
    const c2 = await camOf();
    const turn = Math.abs(c1.bearing - c0.bearing), grow = c1.zoom - c0.zoom;
    check(grow > 0.4 && turn > 5 && turn < 10.5, `두 손가락으로 벌리면서 10도 돌리면 커지면서 함께 돈다 (크기 +${grow.toFixed(2)}, 방향 ${turn.toFixed(1)}도)`);
    check(c2.zoom - c1.zoom > 0.4 && Math.abs(c2.bearing - c1.bearing) < 0.01, '돌리지 않고 벌리기만 하면 방향은 그대로다');
    await map(page, (m, c) => m.jumpTo(c), c0);
    await settled(page);
  } else console.log('  건너뜀 | 두 손가락 흉내는 크롬에서만 한다');
  // 3. 그림 규칙
  const rules = await map(page, (m) => ({ stops: !!m.getLayer('stops-lo'), src: !!m.getSource('stops'), filter: m.getFilter('x-b1') ?? null, lbl: m.getLayoutProperty('ko-lbl', 'visibility'), drawn: [1, 2, 4].map((lv) => new Set(m.queryRenderedFeatures({ layers: [`x-b${lv}`] }).map((f) => f.properties.id)).size).join() }));
  check(!rules.stops && !rules.src && rules.filter === null && rules.lbl === 'none', '동선 층은 걷어 내고 부스를 빼던 거름도 걷는다. 장소 이름표는 숨긴다');
  check(rules.drawn === `${pack.meta.geo.b1.features.length},${NAMES[2].length},${NAMES[4].length}`, `세 층의 부스가 모두 그려진다. 빈 칸도 그린다 (${rules.drawn})`);

  // 4. 층 벌리기
  const heights = (page2) => map(page2, (m) => ({ slab: [2, 4].map((lv) => m.getPaintProperty(`slab${lv}`, 'fill-extrusion-height')).join(), booth: [2, 4].map((lv) => m.getPaintProperty(`x-b${lv}`, 'fill-extrusion-base')).join(), posts: m.getLayoutProperty('fm-posts', 'visibility'), rises: m.getSource('fm-rises').serialize().data.features.map((f) => `${f.properties.kind}${f.properties.a}${f.properties.b}${f.properties.guess}`).join() }));
  const open = await heights(page);
  check((await state(page)).z === '0,120,240' && open.slab === '120,240' && open.booth === '120,240' && open.posts === 'visible', `벌리면 층 사이가 120m씩 벌어진다 (${open.slab})`);
  check(open.rises === 'esc120,lift241', `오르내리는 기둥은 지도에 있는 층끼리만 잇고 짐작한 것을 가른다 (${open.rises})`);
  const tagsOpen = await page.evaluate(() => [...document.querySelectorAll('.fmap-tag')].map((b) => b.textContent).sort().join());
  await page.locator('.fmap-gap').click();
  await until(page, async () => (await state(page)).z === '0,16,34');
  await page.waitForTimeout(300);
  const shut = await heights(page);
  const tagsShut = await page.evaluate(() => document.querySelectorAll('.fmap-tag').length);
  check(shut.slab === '16,34' && shut.posts === 'none' && (await state(page)).gap === '0' && tagsOpen === '1층,2층,4층' && tagsShut === 0, `벌리기를 끄면 실제 높이로 돌아가고 층 이름표가 사라진다 (${shut.slab})`);
  await page.locator('.fmap-gap').click();
  await until(page, async () => (await state(page)).z === '0,120,240');

  // 5. 층 고르기
  await page.locator('.fmap-floors .seg[data-lv="2"]').click();
  await until(page, () => map(page, (m) => Math.abs(m.getCenterElevation() - 120) < 0.5));
  const two = await map(page, (m) => ({ vis: [1, 2, 4].map((lv) => m.getLayoutProperty(`x-b${lv}`, 'visibility')).join(), slab4: m.getLayoutProperty('slab4', 'visibility'), rises: m.getLayoutProperty('fm-rises', 'visibility'), elev: Math.round(m.getCenterElevation()) }));
  check(two.vis === 'none,visible,none' && two.slab4 === 'none' && two.rises === 'none' && two.elev === 120 && (await state(page)).lv === '2', `2층을 고르면 2층의 부스만 보이고 보는 가운데가 그 층 높이로 간다 (${two.vis} · ${two.elev}m)`);
  await page.locator('.fmap-floors .seg[data-lv="0"]').click();
  await until(page, () => map(page, (m) => Math.abs(m.getCenterElevation()) < 0.5));

  // 6. 찾기
  await page.locator('.fmap-q').fill('top floor');
  await page.locator('.fmap-hit').first().waitFor();
  const hit = await page.locator('.fmap-hit').first().textContent();
  await page.locator('.fmap-hit').first().click();
  await until(page, () => map(page, (m) => Math.abs(m.getCenterElevation() - 240) < 0.5));
  const found = await page.evaluate(() => ({ title: document.querySelector('.fmap-card h2')?.textContent, line: document.querySelector('.fmap-card .note')?.textContent, pin: document.querySelector('.fmap-pin')?.textContent, hidden: document.querySelector('.fmap-card').hidden }));
  const want = pack.meta.search.find((r) => r[0] === NAMES[4][0]);
  const off = await map(page, (m, c) => { const at = m.getCenter(); return Math.hypot((at.lng - c[0]) * 89900, (at.lat - c[1]) * 110574); }, [want[3], want[4]]);
  check(hit.includes(NAMES[4][0]) && found.title === NAMES[4][0] && found.line === 'Practice Tower, Level 4 · 부스 4001' && found.pin === '4001' && !found.hidden && off < 1, `이름으로 찾으면 그 부스로 가고 이름 · 건물 · 부스 번호가 뜬다 (${found.line})`);
  await page.locator('.fmap-close').click();
  check(await page.evaluate(() => document.querySelector('.fmap-card').hidden && !document.querySelector('.fmap-pin')), '카드를 닫으면 찾은 곳 표시도 사라진다');
  await t.shot(page, 'floormap-found');

  // 6-가2. 고른 회사(★, R106): 카드의 별표로 고르면 폰의 관심 목록에 들고, 카드를 닫으면 그 칸에 ★가 선다. ★를 누르면 그 회사가 다시 열린다.
  const favIds = () => page.evaluate(() => JSON.parse(localStorage.getItem('ces2027.interests.v1') || '[]').map((it) => it.id).join());
  const starPins = () => page.evaluate(() => [...document.querySelectorAll('.fmap-fav-pin')].map((b) => b.getAttribute('aria-label')).join());
  const starNow = () => page.evaluate(() => { const b = document.querySelector('.fmap-fav'); return b ? `${b.textContent}|${b.getAttribute('aria-pressed')}|${b.getAttribute('aria-label')}` : ''; });
  await page.locator('.fmap-q').fill('practice alpha');
  await page.locator('.fmap-hit').first().click();
  await settled(page);
  const star0 = await starNow();
  await page.locator('.fmap-fav').click();
  const star1 = await starNow();
  const kept1 = await favIds();
  const under = await starPins(); // 찾은 표시가 선 칸에는 겹쳐 세우지 않는다
  await page.locator('.fmap-close').click();
  await until(page, async () => (await starPins()) !== '', 3000);
  const pinned = await starPins();
  await page.locator('.fmap-fav-pin').click();
  const reopened = await until(page, () => page.evaluate((n) => { const c = document.querySelector('.fmap-card'); return !c.hidden && c.querySelector('h2').textContent === n && c.querySelector('.fmap-fav')?.getAttribute('aria-pressed') === 'true'; }, NAMES[1][0]), 3000);
  check(star0 === `☆|false|${NAMES[1][0]} 고르기` && star1 === `★|true|${NAMES[1][0]} 고르기` && kept1 === 'x10' && under === '' && pinned === `고른 회사 ${NAMES[1][0]}` && reopened,
    `카드의 별표로 회사를 고르면 폰의 관심 목록에 들고, 그 칸에 ★가 선다. ★를 누르면 그 회사가 열린다 (${star0} → ${star1} · ${kept1} · ${pinned})`);
  await t.shot(page, 'floormap-fav');
  // 카드를 연 채 다른 곳(받은 파일 넣기 · 다른 창)에서 관심 목록이 바뀌었다: 보이던 별을 누르면 거꾸로 뒤집지 않고 지금 상태를 보인다.
  await page.evaluate(() => localStorage.setItem('ces2027.interests.v1', '[]'));
  await page.locator('.fmap-fav').click();
  const staleOff = `${await starNow()}/${await favIds()}`;
  await page.evaluate(() => localStorage.setItem('ces2027.interests.v1', JSON.stringify([{ id: 'x10', day: 1 }])));
  await page.locator('.fmap-fav').click();
  const staleOn = `${await starNow()}/${await favIds()}`;
  check(/^☆.*\/$/.test(staleOff) && /^★.*\/x10$/.test(staleOn), `카드를 연 채 관심 목록이 다른 곳에서 바뀌었으면 그것을 뒤집지 않는다 (${staleOff} · ${staleOn})`);
  // 다시 열어도 ★가 그대로이고, 별표를 풀면 ★도 관심 목록에서도 빠진다.
  await cold(page, '#/floormap');
  await ready(page);
  const starKept = await until(page, async () => (await starPins()) === `고른 회사 ${NAMES[1][0]}`, 5000);
  await settled(page);
  await page.locator('.fmap-fav-pin').click();
  await page.locator('.fmap-fav').click();
  const star2 = await starNow();
  const kept2 = await favIds();
  await page.locator('.fmap-close').click();
  await settled(page);
  check(starKept && star2 === `☆|false|${NAMES[1][0]} 고르기` && kept2 === '' && (await starPins()) === '', `앱을 다시 열어도 ★가 그대로이고, 별표를 풀면 ★가 사라진다 (${star2})`);

  // 6-가3. 카드에서 바로 기록(R109): 「메모 쓰기」는 그 회사와 부스가 적힌 채로 기록 쓰기를 열고, 남기면 그 부스의 카드로 돌아온다.
  await page.locator('.fmap-q').fill('practice alpha');
  await page.locator('.fmap-hit').first().click();
  await settled(page);
  const memoHref = await page.locator('.fmap-memo').getAttribute('href');
  await page.locator('.fmap-memo').click();
  await page.locator('.diary-form').waitFor();
  const aboutLine = await page.locator('.record-about').textContent();
  await page.locator('textarea[name="saw"]').fill('지어낸 메모');
  await page.locator('.diary-form button[type="submit"]').click();
  await page.locator('.fmap').waitFor();
  await ready(page);
  const cameBack = await until(page, () => page.evaluate((n) => { const c = document.querySelector('.fmap-card'); return !!c && !c.hidden && c.querySelector('h2').textContent === n; }, NAMES[1][0]), 5000);
  const wrote = await page.evaluate(() => ({ hash: location.hash, rows: JSON.parse(localStorage.getItem('ces2027.diary.v1') || '[]').map((e) => [e.exId, e.company, e.booth, e.saw].join('|')).join() }));
  await page.evaluate(() => { location.hash = '#/record'; });
  await page.locator('.stop-open').first().waitFor();
  const listed = await page.evaluate(() => [...document.querySelector('.stop-open .stop-main').children].filter((c) => !c.hidden).map((c) => c.textContent).join(' / '));
  check(memoHref === `#/record/new/at/x10/1001/${encodeURIComponent(NAMES[1][0])}` && aboutLine === `회사 ${NAMES[1][0]} · 부스 1001` && cameBack && wrote.hash === '#/floormap/at/x10/1001' && wrote.rows === `x10|${NAMES[1][0]}|1001|지어낸 메모` && listed === `지어낸 메모 / ${NAMES[1][0]} · 부스 1001`,
    `카드의 「메모 쓰기」는 회사와 부스가 적힌 채로 기록 쓰기를 열고, 남기면 그 부스의 카드로 돌아온다. 기록 목록에 회사와 부스가 보인다 (${aboutLine} · ${wrote.hash} · ${listed})`);
  await page.evaluate(() => { localStorage.removeItem('ces2027.diary.v1'); });
  await cold(page, '#/floormap');
  await ready(page);
  await settled(page);

  // 6-가4. 이름이 길고 글자가 커도 카드의 닫기 · 별표가 보이고, 「메모 쓰기」까지 밀어 누를 수 있다.
  for (const [width, height, text] of [[390, 844, 1], [844, 390, 4], [320, 568, 4]]) {
    const c = await t.phone({ width, height, hasTouch: true });
    await cold(c.page, '#/floormap');
    await c.page.evaluate((v) => localStorage.setItem('ces2027.text.v1', JSON.stringify(v)), text);
    await cold(c.page, '#/floormap');
    await put(c.page, fakePack({ edit: (m) => { m.search[0][0] = 'Practice Alpha International Robotics and Automation Research Institute Company Limited'; } }).gz, '지도.gz');
    await ready(c.page);
    await c.page.locator('.fmap-q').fill('1001');
    await c.page.locator('.fmap-hit').first().click();
    await settled(c.page);
    const reach = (q) => c.page.evaluate((s) => { const n = document.querySelector(s), b = n.getBoundingClientRect(), h = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return !!h && (h === n || n.contains(h)); }, q);
    const top = (await reach('.fmap-close')) && (await reach('.fmap-fav'));
    await c.page.evaluate(() => { const n = document.querySelector('.fmap-card'); n.scrollTop = n.scrollHeight; });
    const end = await reach('.fmap-memo');
    check(top && end, `${width}x${height} · 글자 ${text}단계 · 긴 이름: 카드의 닫기 · 별표가 보이고 「메모 쓰기」를 누를 수 있다 (닫기 · 별표 ${top} · 메모 ${end})`);
    await c.context.close();
  }

  // 6-가5. 함께 쓰는 관에서 회사를 여럿 고르면 ★ 하나에 수가 적히고, 카드에서 고른 회사를 모두 열 수 있다.
  {
    const by = new Map();
    for (const r of (await t.json('data/exhibitors.json')).ex) for (const b of r[7] || []) if (/^\d+@/.test(b)) by.set(b, [...(by.get(b) || []), r]);
    const [booth, firms] = [...by].find(([, l]) => l.length > 5), three = firms.slice(0, 3);
    const c = await t.phone({ width: 390, height: 844, hasTouch: true });
    await cold(c.page, '#/floormap');
    await c.page.evaluate((ids) => localStorage.setItem('ces2027.interests.v1', JSON.stringify(ids.map((id) => ({ id, day: 0 })))), three.map((r) => r[0]));
    await cold(c.page, '#/floormap');
    await put(c.page, fakePack({ edit: (m) => { m.search[2][1] = booth.split('@')[0]; } }).gz, '지도.gz');
    await ready(c.page);
    await until(c.page, () => c.page.evaluate(() => !!document.querySelector('.fmap-fav-pin')), 5000);
    await settled(c.page);
    const pin = await c.page.evaluate(() => [...document.querySelectorAll('.fmap-fav-pin')].map((n) => `${n.textContent} ${n.getAttribute('aria-label')}`));
    const spot = await c.page.locator('.fmap-fav-pin').first().boundingBox();
    await c.page.mouse.click(spot.x + spot.width / 2, spot.y + spot.height / 2);
    await c.page.locator('.fmap-card:not([hidden])').waitFor();
    const opened = [await c.page.locator('.fmap-card h2').textContent()], focus = [];
    for (const r of three.slice(1)) {
      const b = c.page.locator('.fmap-same .fmap-at', { hasText: r[1] });
      if (!(await b.count())) break;
      await b.first().click();
      opened.push(await c.page.locator('.fmap-card h2').textContent());
      focus.push(await c.page.evaluate(() => document.activeElement.className.includes('fmap-close')));
    }
    check(pin.length === 1 && pin[0] === `★3 고른 회사 3곳: ${three.map((r) => r[1]).join(', ')}` && opened.join('|') === three.map((r) => r[1]).join('|') && focus.every(Boolean), `함께 쓰는 관에서 고른 회사 셋: ★ 하나에 수가 적히고, 셋 다 열린다 (${pin.join(' + ')} · 연 곳 ${opened.length})`);
    await t.shot(c.page, 'floormap-fav-many');
    await c.context.close();
  }

  // 6-나. 카드의 정보: 전시사의 분야 · 소개, 빈 칸은 「배정 전」, 옛 목록에만 있는 이름은 「짐작」. 빈 칸은 옅은 색.
  await page.locator('.fmap-q').fill('practice alpha');
  await page.locator('.fmap-hit').first().click();
  await settled(page);
  const cardNow = () => page.evaluate(() => ({ title: document.querySelector('.fmap-card h2')?.textContent, notes: [...document.querySelectorAll('.fmap-card .note')].map((n) => n.textContent), desc: document.querySelector('.fmap-desc')?.textContent || '', open: document.querySelector('.fmap-desc')?.getAttribute('aria-expanded') || '', h: Math.round(document.querySelector('.fmap-desc')?.getBoundingClientRect().height || 0) }));
  const rich = await cardNow();
  await page.locator('.fmap-desc').click();
  const richOpen = await cardNow();
  const scrolls = await page.evaluate(() => { const b = document.querySelector('.fmap-desc'); b.scrollTop = 9999; const ok = b.scrollTop + b.clientHeight >= b.scrollHeight - 1; b.scrollTop = 0; return ok; }); // 편 글의 끝까지 볼 수 있다
  check(rich.title === NAMES[1][0] && rich.notes.join('|') === 'Practice Hall, Level 1 · 부스 1001|로봇 · Made Up Field · 오디오' && rich.desc.startsWith('A made-up company') && rich.open === 'false' && richOpen.open === 'true' && rich.h <= 66 && richOpen.h > rich.h && scrolls,
    `전시사 카드에 분야(한글 이름, 셋까지)와 소개가 뜨고, 소개는 석 줄로 접혀 있다가 누르면 펴진다 (${rich.notes[1]} · ${rich.h}→${richOpen.h}px)`);
  const tap = async (id) => {
    const at = await map(page, (m, id) => { const f = m.getSource('booths').serialize().data.features.find((x) => x.properties.id === id); const r = f.geometry.coordinates[0]; const p = m.project([(r[0][0] + r[2][0]) / 2, (r[0][1] + r[2][1]) / 2]); const b = m.getCanvas().getBoundingClientRect(); return [b.left + p.x, b.top + p.y]; }, id);
    await page.mouse.click(at[0], at[1]);
    await page.waitForTimeout(200);
    return cardNow();
  };
  await page.locator('.fmap-close').click();
  await settled(page);
  const hold = await tap('1090');
  const holdFav = await page.evaluate(() => !!document.querySelector('.fmap-fav, .fmap-memo') || /null|undefined/.test(document.querySelector('.fmap-card').textContent)); // 회사가 없는 칸에는 별표도 메모도 없다(빈 자리에 군글자도 없다)
  const old = await tap('1091');
  const paint = await map(page, (m) => JSON.stringify(m.getPaintProperty('x-b1', 'fill-extrusion-color')));
  // 6-다. 위층 바닥판에 가린 아래층 부스는 눌리지 않는다. 1층만 보면 눌린다.
  await page.locator('.fmap-close').click();
  const over = async () => { // 1층 넷째 칸(위에 2 · 4층 바닥판만 있고 부스는 없다)을 바로 위에서 내려다보고 한가운데를 누른다
    const at = await map(page, (m) => { const f = m.getSource('booths').serialize().data.features.find((x) => x.properties.id === '1004'); const r = f.geometry.coordinates[0]; m.jumpTo({ center: [(r[0][0] + r[2][0]) / 2, (r[0][1] + r[2][1]) / 2], zoom: 18.5, pitch: 0, bearing: 0, elevation: 0 }); const b = m.getCanvas().getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; });
    await settled(page);
    await page.mouse.click(at[0], at[1]);
    await page.waitForTimeout(300);
    return page.evaluate(() => { const c = document.querySelector('.fmap-card'); return c.hidden ? '' : c.querySelector('h2')?.textContent || '?'; });
  };
  const through = await over();
  await page.locator('.fmap-floors .seg[data-lv="1"]').click();
  await settled(page);
  const alone = await over();
  check(through === '' && alone === NAMES[1][3], `위층 바닥판에 가린 아래층 부스는 눌리지 않고(${through || '안 눌림'}), 1층만 보면 눌린다(${alone})`);
  await page.locator('.fmap-floors .seg[data-lv="0"]').click();
  await settled(page);
  // 6-라. 식사 자리의 점은 그리지 않는다. 자리 자료는 묶음에 그대로 있다.
  await map(page, (m) => { const fs = m.getSource('ko').serialize().data.features; const c = fs.map((f) => f.geometry.coordinates); m.jumpTo({ center: [(c[0][0] + c[1][0]) / 2, (c[0][1] + c[1][1]) / 2], zoom: 18, pitch: 0, bearing: 0, elevation: 0 }); });
  await settled(page);
  const dots = await map(page, (m) => ({ drawn: [...new Set(m.queryRenderedFeatures({ layers: ['ko-pts'] }).map((f) => f.properties.name))].join(), kept: m.getSource('ko').serialize().data.features.map((f) => f.properties.name).join() }));
  check(dots.drawn === '지어낸 역' && dots.kept === '지어낸 역,지어낸 식당', `식사 자리의 점은 그리지 않고 자리 자료는 그대로 있다 (그린 것 ${dots.drawn} · 자료 ${dots.kept})`);
  check(hold.title === '부스 1090' && hold.notes.join('|') === '1층 · 부스 1090 · 배정 전' && !hold.desc && !holdFav && old.title === 'Old List Co' && old.notes.join('|') === '1층 · 부스 1091 · 짐작 (11/30 목록)' && /^\["case",\["==",\["coalesce",\["get","exhname"\],""\],""\],/.test(paint),
    `이름 없는 칸을 누르면 「배정 전」(별표 · 메모 없음), 옛 목록에만 이름이 있는 칸은 그 이름과 「짐작」이 뜨고, 빈 칸은 옅은 색으로 그린다 (${hold.notes[0]} / ${old.notes[0]})`);
  await page.locator('.fmap-close').click();

  // 9-가. 인터넷 없이 · 밖으로 나가는 요청
  await until(page, () => page.evaluate(async () => !!(await navigator.serviceWorker?.getRegistration())?.active));
  await until(page, () => page.evaluate(async () => (await caches.keys()).some((k) => k.startsWith('ces2027-'))));
  await page.waitForTimeout(2500);
  t.net.up = false;
  await cold(page, '#/floormap').catch(() => {});
  const offline = (await ready(page)) && (await map(page, (m) => m.getStyle().layers.length > 5));
  t.net.up = true;
  check(offline, '인터넷을 끊고 다시 열어도 층 지도가 열린다');
  check(t.outside.length === 0, `밖으로 나가는 요청이 없다 (${t.outside.slice(0, 2).join(' ') || '없음'})`);

  // 8. 지도는 층 지도 하나
  await cold(page, '#/map');
  await page.locator('.fmap').waitFor();
  const turned = await page.evaluate(() => location.hash);
  await ready(page);
  await page.locator('.fmap-more summary').click();
  const choice = await page.evaluate(() => ({ drop: document.querySelector('.fmap-more button')?.textContent || '' }));
  check(turned === '#/floormap' && choice.drop === '지도 파일 빼기', `넣은 폰의 지도는 층 지도다 (${turned})`);
  // 8-가. 이 지도가 앱의 지도다(R112): 다른 지도로 건너가는 「앱 지도」 단추도, 「숙소」 단추도 없다. 숙소는 지도 위의 이름표로 연다(9-나).
  await page.locator('.fmap-more summary').click();
  const face = await page.evaluate(() => ({ app: !!document.querySelector('.fmap-app, .fmap a[href="#/map/app"]'), stay: !!document.querySelector('.fmap-stay, .fmap-side'), words: [...document.querySelectorAll('.fmap :is(a, button, summary)')].filter((n) => n.checkVisibility()).map((n) => n.textContent.trim()).filter((x) => /앱 지도|숙소와/.test(x)) }));
  check(!face.app && !face.stay && !face.words.length, `층 지도에 「앱 지도」 단추와 「숙소」 단추가 없다 (${JSON.stringify(face)})`);
  // 폭 · 글자 · 숙소가 있고 없고: 접힌 정보 단추가 찾기 · 층 단추 · 아래 탭과 겹치지 않고 44px 이상이다.
  for (const [width, height, text, colorScheme, stay] of [[390, 844, 1, 'light', true], [844, 390, 1, 'dark', true], [320, 568, 1, 'light', false], [320, 568, 4, 'light', false], [320, 568, 4, 'dark', true]]) {
    const c = await t.phone({ width, height, hasTouch: true, colorScheme });
    await cold(c.page, '#/floormap');
    await c.page.evaluate((v) => localStorage.setItem('ces2027.text.v1', JSON.stringify(v)), text);
    await cold(c.page, '#/floormap');
    await put(c.page, fakePack({ stay }).gz, '지도.gz');
    await ready(c.page);
    const hit = await c.page.evaluate(() => {
      const all = ['.fmap-more', '.fmap-q', '.fmap-bar', '.tabs'].map((q) => [q, document.querySelector(q)]).filter(([, n]) => n?.checkVisibility()).map(([q, n]) => [q, n.getBoundingClientRect()]), bad = [];
      all.forEach(([p, a], i) => all.slice(i + 1).forEach(([q, b]) => { if (a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5) bad.push(`${p} ${q}`); }));
      const a = all.find(([q]) => q === '.fmap-more')?.[1];
      return { bad, ok: !!a && a.left >= 0 && a.right <= innerWidth && a.height >= 44 && a.width >= 44 && a.width <= 60 };
    });
    check(hit.ok && !hit.bad.length, `${width}x${height} · 글자 ${text}단계 · ${colorScheme} · 숙소 ${stay ? '있음' : '없음'}: 정보 단추가 작게 다 보이고 다른 것과 겹치지 않는다 (${hit.bad.join(', ') || '겹침 없음'})`);
    await c.page.waitForTimeout(700);
    await t.shot(c.page, `floormap-face-${width}x${height}-글자${text}-${colorScheme}`);
    await c.context.close();
  }
  // 앱을 열면 바로 지도(R105): 주소 없이 열어도 층 지도이고, 「지도」 탭은 어디서든 층 지도로, 층 지도에서는 목록으로 간다
  const tabTo = () => page.evaluate(() => document.querySelector('.tabs a[data-tab="map"]').getAttribute('href'));
  await cold(page, '');
  await page.locator('.fmap').waitFor();
  const homeHash = await page.evaluate(() => location.hash);
  const homeReady = await ready(page);
  const onMap = await tabTo();
  await page.evaluate(() => { location.hash = '#/trip'; });
  await page.locator('.tabs a[data-tab="trip"][aria-current="page"]').waitFor();
  const onTrip = await tabTo();
  await page.locator('.tabs a[data-tab="map"]').click();
  await page.locator('.fmap').waitFor();
  const backHash = await page.evaluate(() => location.hash);
  await page.locator('.tabs a[data-tab="map"]').click();
  await page.locator('.find-view, .fc-all-map').first().waitFor();
  const listHash = await page.evaluate(() => location.hash);
  const onList = await tabTo();
  check(homeHash === '#/floormap' && homeReady && onMap === '#/find' && onTrip === '#/floormap' && backHash === '#/floormap' && listHash === '#/find' && onList === '#/floormap',
    `지도를 넣은 폰은 앱을 열면 바로 층 지도다. 「지도」 탭은 다른 탭 · 목록에서는 층 지도로, 층 지도에서는 목록으로 간다 (${homeHash} · ${onMap} · ${onTrip} · ${backHash} · ${listHash} · ${onList})`);
  // 회사를 골라 온 길: 층 지도에서 그 부스가 열린다
  await cold(page, `#/map/at/x40/${encodeURIComponent('VENETIAN|4001')}`);
  await page.locator('.fmap').waitFor();
  await ready(page);
  const atCard = await until(page, () => page.evaluate((n) => { const c = document.querySelector('.fmap-card'); return !!c && !c.hidden && c.textContent.includes(n) && c.textContent.includes('4001'); }, NAMES[4][0]));
  await settled(page);
  const atLv = await map(page, (m) => Math.round(m.getCenterElevation()));
  check(atCard && (await page.evaluate(() => location.hash)).startsWith('#/floormap/at/x40') && atLv === 240, `회사를 골라 지도로 오면 층 지도에서 그 부스가 열린다 (높이 ${atLv})`);
  // 묶음에 그 회사 이름의 칸이 없어도 부스 번호가 있으면 그 칸이 열린다(여럿이 함께 쓰는 관)
  await cold(page, `#/map/at/no-such-company/${encodeURIComponent('LVCC_N|1001')}`);
  await page.locator('.fmap').waitFor({ state: 'attached' });
  await ready(page);
  const byCode = await until(page, () => page.evaluate((n) => { const c = document.querySelector('.fmap-card'); return !!c && !c.hidden && c.textContent.includes(n) && c.textContent.includes('1001'); }, NAMES[1][0]));
  check(byCode && (await page.evaluate(() => location.hash)).startsWith('#/floormap/at/no-such-company'), '묶음에 그 회사 이름의 칸이 없으면 부스 번호가 같은 칸이 열린다');
  // 층 지도에 없는 회사 · 날의 동선은 앱 지도가 받는다
  await cold(page, '#/map/at/no-such-company');
  await page.locator('.map-frame .map, .map-frame canvas').first().waitFor();
  const missed = await page.evaluate(() => location.hash);
  await cold(page, '#/map/day/0');
  await page.locator('.map-frame .map, .map-frame canvas').first().waitFor();
  const dayHash = await page.evaluate(() => location.hash);
  check(/^#\/map\/at\/no-such-company\/.*\/app$/.test(missed) && dayHash === '#/map/day/0' && !(await page.evaluate(() => !!document.querySelector('.fmap'))), `층 지도에 없는 회사와 날의 동선은 앱 지도에서 열린다 (${missed} · ${dayHash})`);

  // 9-나. 빼기 (파일로 넣은 지도)
  await cold(page, '#/floormap');
  await ready(page);
  await page.locator('.fmap-more summary').click();
  await page.locator('.fmap-more button').click();
  await until(page, async () => (await state(page)).state === 'empty');
  const dropped = (await kept(page)) === 0 && /뺐어요/.test(await said(page)) && !(await page.evaluate(() => !!document.querySelector('.fmap canvas')));
  await cold(page, '#/map');
  await page.locator('.map-frame .map, .map-frame canvas').first().waitFor();
  check(dropped && (await page.evaluate(() => location.hash)) === '#/map', '지도 파일을 빼면 폰에서 지워지고, 지도는 넣기 전처럼 앱 지도로 열린다');

  // 7. 지도 HTML 파일로 넣기 (360px)
  const small = await t.phone({ width: 360, height: 740, hasTouch: true });
  const p2 = small.page;
  await cold(p2, '#/floormap');
  await p2.locator('.fmap').waitFor();
  const packKo = fakePack({ ko: true, many: true, stay: true }); // 한국어로 옮긴 이름 · 소개가 들고(R99), 한 회사가 칸 셋을 쓰고(R100), 숙소와 오가는 길이 든(R102) 묶음
  await put(p2, packKo.html, '지도.html', 'text/html');
  const viaHtml = await ready(p2);
  await settled(p2);
  const same = viaHtml && await map(p2, (m) => [1, 2, 4].map((lv) => new Set(m.queryRenderedFeatures({ layers: [`x-b${lv}`] }).map((f) => f.properties.id)).size).join());
  const ran = await p2.evaluate(() => window.__ran ?? null);
  check(viaHtml && same === rules.drawn && ran === null, `지도 HTML 파일을 넣어도 같은 지도이고, 파일 안의 코드는 돌리지 않는다 (${same})`);
  const fit = await p2.evaluate(() => { const bar = document.querySelector('.fmap-bar').getBoundingClientRect(), q = document.querySelector('.fmap-q').getBoundingClientRect(); const taps = [...document.querySelectorAll('.fmap-bar .seg')].map((b) => b.getBoundingClientRect()); return { over: Math.max(bar.right, q.right) > innerWidth || bar.left < 0, small: taps.filter((r) => r.height < 44 || r.width < 44).length, scroll: document.querySelector('.fmap-floors').scrollWidth - document.querySelector('.fmap-floors').clientWidth }; });
  check(!fit.over && fit.small === 0 && fit.scroll <= 1, `360px: 찾기 칸과 층 단추가 화면 안에 있고 단추는 44px보다 작지 않다 (작은 것 ${fit.small} · 밀림 ${fit.scroll})`);
  await t.shot(p2, 'floormap-360');

  // 7-나. 한국어(R99): 옮긴 이름이 있으면 제목은 한국어이고 원래 이름이 바로 아래에 있다. 한국어 이름으로도 찾는다. 원래 소개는 폈을 때 보인다.
  await p2.locator('.fmap-q').fill('연습 알');
  await p2.locator('.fmap-hit').first().waitFor();
  const koHit = await p2.evaluate(() => [...document.querySelectorAll('.fmap-hit')].map((b) => [b.querySelector('b').textContent, b.querySelector('.note').textContent].join(' / ')));
  await p2.locator('.fmap-hit').first().click();
  await settled(p2);
  const koCard = () => p2.evaluate(() => { const c = document.querySelector('.fmap-card'), o = c.querySelector('.fmap-orig'); return { title: c.querySelector('h2')?.textContent, notes: [...c.querySelectorAll('.note')].map((n) => n.textContent), desc: c.querySelector('.fmap-desc span')?.textContent || '', orig: o ? [o.textContent.slice(0, 17), getComputedStyle(o).display, o.lang].join() : '', over: c.scrollWidth > c.clientWidth || c.getBoundingClientRect().right > innerWidth }; });
  const ko1 = await koCard();
  await p2.locator('.fmap-desc').click();
  const ko2 = await koCard();
  check(koHit.join() === '연습 알파 / Practice Alpha · 부스 1001 · 1층' && ko1.title === '연습 알파' && ko1.notes.join('|') === 'Practice Alpha|연습 홀 1층 · 부스 1001|로봇 · Made Up Field · 오디오' && ko1.desc.startsWith('시험에 쓰는')
    && ko1.orig === 'A made-up company,none,en' && ko2.orig === 'A made-up company,block,en' && !ko1.over && !ko2.over,
    `한국어로 옮긴 이름이 있으면 찾은 줄과 카드의 제목은 한국어이고 원래 이름이 같이 보인다. 건물 이름과 소개도 한국어이고, 소개를 펴면 원래 글이 아래에 보인다 (${ko1.notes[0]} · ${ko1.notes[1]})`);
  await p2.locator('.fmap-close').click();
  await p2.locator('.fmap-q').fill('top floor');
  await p2.locator('.fmap-hit').first().waitFor();
  const enHit = await p2.locator('.fmap-hit').first().textContent();
  await p2.locator('.fmap-hit').first().click();
  await settled(p2);
  const en1 = await koCard();
  const saidKo = await p2.evaluate(() => document.querySelector('.fmap-more .note:not(.fmap-got)')?.textContent || '');
  check(enHit === `${NAMES[4][0]}부스 4001 · 4층` && en1.title === NAMES[4][0] && en1.notes.join('|') === '연습 타워 4층 · 부스 4001' && !en1.orig && /한국어 이름과 소개는 기계가 옮긴 것이라\(12\/2\) 원래 글과 다를 수 있어요/.test(saidKo)
    && !/기계가 옮긴/.test(await page.evaluate(() => document.querySelector('.fmap-more .note:not(.fmap-got)')?.textContent || '')),
    `옮긴 이름이 없는 회사는 원래 이름 그대로이고, 기계가 옮겼다는 말과 옮긴 날은 옮긴 것이 든 지도에서만 보인다 (${en1.notes[0]})`);
  await p2.locator('.fmap-close').click();

  // 7-다. 찾기는 회사마다 한 줄(R100): 칸이 셋인 회사가 한 줄로 나오고, 고르면 칸마다 표시가 서고 카드에서 건물을 고른다. 부스 번호로 찾으면 그 칸 하나다.
  await p2.locator('.fmap-q').fill('practice d');
  await p2.locator('.fmap-hit').first().waitFor();
  const oneHit = await p2.evaluate(() => [...document.querySelectorAll('.fmap-hit')].map((b) => [b.querySelector('b').textContent, b.querySelector('.note').textContent].join(' / ')));
  await p2.locator('.fmap-hit').first().click();
  await settled(p2);
  const grp = () => p2.evaluate(() => { const c = document.querySelector('.fmap-card'); return { title: c.querySelector('h2')?.textContent, at: [...c.querySelectorAll('.fmap-at')].map((b) => `${b.textContent}${b.getAttribute('aria-pressed') === 'true' ? '*' : ''}`), small: [...c.querySelectorAll('.fmap-at')].filter((b) => b.getBoundingClientRect().height < 44).length, pins: [...document.querySelectorAll('.fmap-pin')].map((b) => b.textContent).sort().join(), lv: document.querySelector('.fmap').dataset.lv, over: c.getBoundingClientRect().right > innerWidth }; });
  const g1 = await grp();
  const inView = await map(p2, (m, cs) => cs.every((c) => { const p = m.project(c), b = m.getCanvas().getBoundingClientRect(); return p.x > 0 && p.y > 0 && p.x < b.width && p.y < b.height; }), packKo.meta.search.filter((r) => r[1] === '1003' || r[1] === '1004').map((r) => [r[3], r[4]]));
  await p2.locator('.fmap-floors .seg[data-lv="1"]').click();
  await settled(p2);
  const g1lv = await grp();
  await p2.locator('.fmap-at').nth(1).click();
  await until(p2, () => map(p2, (m) => Math.abs(m.getCenterElevation() - 120) < 0.5));
  const g2 = await grp();
  check(oneHit.join() === `${NAMES[1][3]} / 부스 3곳` && g1.title === NAMES[1][3] && g1.at.join('|') === '연습 홀 1층 · 부스 1003 · 1004*|연습 홀 2층 · 부스 2002' && g1.small === 0 && g1.pins === '1003,1004,2002' && inView && !g1.over
    && g1lv.pins === '1003,1004' && g2.at.join('|') === '연습 홀 1층 · 부스 1003 · 1004|연습 홀 2층 · 부스 2002*' && g2.lv === '2' && g2.pins === '2002',
    `칸이 여럿인 회사는 찾기에 한 줄로 나오고, 고르면 칸마다 표시가 서고 그 건물의 칸들이 화면에 들어온다. 카드에서 다른 건물을 고르면 그 층으로 간다 (${oneHit.join()} · ${g1.at.join(' / ')})`);
  await p2.locator('.fmap-close').click();
  await p2.locator('.fmap-floors .seg[data-lv="0"]').click();
  await p2.locator('.fmap-q').fill('1003');
  await p2.locator('.fmap-hit').first().waitFor();
  const codeHit = await p2.evaluate(() => [...document.querySelectorAll('.fmap-hit')].map((b) => b.querySelector('.note').textContent));
  await p2.locator('.fmap-hit').first().click();
  await settled(p2);
  const single = await p2.evaluate(() => ({ pins: [...document.querySelectorAll('.fmap-pin')].map((b) => b.textContent).join(), at: document.querySelectorAll('.fmap-at').length, notes: [...document.querySelectorAll('.fmap-card .note')].map((n) => n.textContent).join('|') }));
  check(codeHit.join() === '부스 1003 · 1층' && single.pins === '1003' && single.at === 0 && single.notes === '연습 홀 1층 · 부스 1003', `부스 번호로 찾으면 그 칸 하나만 고른다 (${single.notes})`);
  await p2.locator('.fmap-close').click();

  // 7-다2. 지도의 범위(R113): 전시장과 숙소 둘레(400m쯤) 밖으로는 옮겨지지 않는다.
  const edge = await map(p2, (m) => { const was = { center: m.getCenter(), zoom: m.getZoom(), bearing: m.getBearing(), pitch: m.getPitch() }, far = (center) => { m.jumpTo({ center, zoom: 17, pitch: 0, bearing: 0 }); const c = m.getCenter(); return [c.lng, c.lat]; }, b = [...far([-115.3, 36]), ...far([-115.05, 36.25])]; m.jumpTo(was);
    return { b, home: m.getSource('ko').serialize().data.features.find((f) => f.properties.name === '숙소: 지어낸 호텔').geometry.coordinates }; });
  const span = [(edge.b[2] - edge.b[0]) * 89900, (edge.b[3] - edge.b[1]) * 110574].map(Math.round); // 남서와 북동으로 멀리 보냈을 때 가운데가 닿는 두 끝
  check(span[0] > 800 && span[0] < 1100 && span[1] > 1900 && span[1] < 2200 && edge.home[0] > edge.b[0] && edge.home[0] < edge.b[2] && edge.home[1] > edge.b[1] && edge.home[1] < edge.b[3],
    `지도는 전시장과 숙소 둘레 밖으로 옮겨지지 않는다 (범위 ${span.join(' x ')}m, 멀리 보내도 그 안)`);
  // 7-라. 숙소와 오가는 길(R102 · R112): 지도 위의 「숙소」 이름표를 누르면 카드에 숙소와 거기서 타는 셔틀이 뜬다. 「숙소」 단추는 없다. 공항 · 다른 호텔의 셔틀은 그리지 않는다.
  const noStay = await page.evaluate(() => !document.querySelector('.fmap-stay') && !document.querySelector('.fmap-home'));
  const stayTag = await p2.evaluate(() => ({ btn: !!document.querySelector('.fmap-stay'), tag: document.querySelector('.fmap-home')?.textContent }));
  // 층을 「모두」로 돌리고, 숙소와 셔틀이 닿는 곳이 한 화면에 들어오게 지도를 옮겨 놓고 이름표를 누른다.
  await p2.locator('.fmap-floors .seg').first().click();
  await settled(p2);
  await map(p2, (m) => { const cs = m.getSource('ko').serialize().data.features.filter((f) => ['숙소: 지어낸 호텔', '연습 홀 셔틀 승하차장', '지어낸 역', '셔틀 99번 탑승'].includes(f.properties.name)).flatMap((f) => (f.geometry.type === 'Point' ? [f.geometry.coordinates] : f.geometry.type === 'LineString' ? f.geometry.coordinates : [])); const xs = cs.map((c) => c[0]), ys = cs.map((c) => c[1]); m.jumpTo({ pitch: 0, bearing: 0, elevation: 0 }); m.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: 70, animate: false }); });
  await settled(p2);
  await p2.locator('.fmap-home').click();
  await settled(p2);
  const stayed = await p2.evaluate(() => ({ title: document.querySelector('.fmap-card h2')?.textContent, notes: [...document.querySelectorAll('.fmap-card .note')].map((n) => n.textContent).join('|') }));
  const seen = await map(p2, (m) => { const fs = m.getSource('ko').serialize().data.features, at = (n) => m.project(fs.find((f) => f.properties.name === n).geometry.coordinates), box = m.getContainer().getBoundingClientRect(); const inside = (p) => p.x > 0 && p.x < box.width && p.y > 0 && p.y < box.height;
    return { home: inside(at('숙소: 지어낸 호텔')), hall: inside(at('연습 홀 셔틀 승하차장')), pts: [...new Set(m.queryRenderedFeatures({ layers: ['ko-pts'] }).map((f) => f.properties.name))].sort().join(), lines: [...new Set(m.queryRenderedFeatures({ layers: ['ko-lines', 'fm-walk'] }).map((f) => `${f.layer.id}:${f.properties.name}`))].sort().join(), kept: fs.length }; });
  check(noStay && !stayTag.btn && stayTag.tag === '숙소', '숙소가 든 묶음에서만 지도 위에 숙소 이름표가 서고, 「숙소」 단추는 어느 묶음에도 없다');
  check(stayed.title === '숙소: 지어낸 호텔' && stayed.notes === 'Made Up Hotel|셔틀 99번 탑승 · 지어낸 버스 구역 · 20분마다' && seen.home && seen.hall, `숙소 이름표를 누르면 카드에 숙소와 거기서 타는 셔틀이 뜬다 (${stayed.notes})`);
  check(seen.pts === '셔틀 99번 탑승,연습 홀 셔틀 승하차장,지어낸 역' && seen.lines === 'fm-walk:도보 약 2분,ko-lines:셔틀 99번 → 연습 홀' && seen.kept === 9, `공항 · 다른 호텔의 셔틀과 숙소의 점은 그리지 않고 걷는 길은 점선 층에 그린다. 자료는 그대로 있다 (점 ${seen.pts} · 선 ${seen.lines})`);
  await t.shot(p2, 'floormap-stay');
  await p2.locator('.fmap-close').click();
  await settled(p2);
  // 길을 누르면 그 길의 이름과 설명이 뜬다. 걷는 길과 겹친 자리(타는 곳 바로 옆)에서는 셔틀 길이 먼저다.
  await map(p2, (m) => { const c = m.getSource('ko').serialize().data.features.find((f) => f.properties.name === '셔틀 99번 탑승').geometry.coordinates; m.jumpTo({ center: c, zoom: 17, pitch: 0, bearing: 0, elevation: 0 }); });
  await settled(p2);
  const onRoad = await map(p2, (m) => { const fs = m.getSource('ko').serialize().data.features, bus = fs.find((f) => f.properties.name === '셔틀 99번 → 연습 홀').geometry.coordinates, r = m.getContainer().getBoundingClientRect(); const a = m.project(bus[0]), b = m.project(bus[1]); return [a.x + (b.x - a.x) * 0.5 + r.left, a.y + (b.y - a.y) * 0.5 + r.top]; });
  await p2.touchscreen.tap(onRoad[0], onRoad[1]);
  await until(p2, () => p2.evaluate(() => !document.querySelector('.fmap-card').hidden));
  const roadCard = await p2.evaluate(() => [document.querySelector('.fmap-card h2')?.textContent, ...[...document.querySelectorAll('.fmap-card .note')].map((n) => n.textContent)].join('|'));
  check(roadCard === '셔틀 99번 → 연습 홀|셔틀 예상 경로', `길을 누르면 그 길의 이름과 설명이 뜬다 (${roadCard})`);
  await p2.locator('.fmap-close').click();

  // 10. 배포에 실린 묶음
  const kind = (pg) => pg.evaluate(() => [localStorage.getItem('ces2027.mapKind.v1'), localStorage.getItem('ces2027.mapShipAsked.v1')]);
  const a = await t.phone({ width: 390, height: 844, hasTouch: true });
  let asks = 0; // 묶음의 이름표를 물은 횟수
  a.page.on('request', (r) => { if (r.url().includes('map-pack')) asks += 1; });
  await cold(a.page, '#/find');
  await a.page.waitForTimeout(1500);
  await cold(a.page, '#/map');
  await a.page.locator('.map-frame .map, .map-frame canvas').first().waitFor();
  const plainHash = await a.page.evaluate(() => location.hash);
  await cold(a.page, '#/floormap');
  await a.page.locator('.fmap').waitFor();
  await a.page.waitForTimeout(800);
  const plain = await kind(a.page);
  check(plain[0] === null && plain[1] === null && plainHash === '#/map' && asks === 0, `묶음이 안 실린 배포: 지도는 앱 지도 그대로이고, 묶음이 있는지 묻지도 폰에 적지도 않는다 (물은 횟수 ${asks})`);
  await a.context.close();
  // 파일로 넣은 폰(c): 묶음이 실리기 전에 넣어 둔다.
  const c = await t.phone({ width: 390, height: 844, hasTouch: true });
  await cold(c.page, '#/floormap');
  await c.page.locator('.fmap').waitFor();
  await put(c.page, pack.gz, 'mine.gz');
  const files = [join(t.dist, 'map-pack.json'), join(t.dist, 'map-pack.gz')];
  try {
    await writeFile(files[1], pack.gz);
    await writeFile(files[0], JSON.stringify({ v: 1, file: 'map-pack.gz', bytes: pack.gz.length }));
    t.net.swap = await shipSwap(t.dist);
    // 명함만 보러 온 손님: 묶음이 실린 배포여도 묻지 않고 남기지 않는다. 앱으로 넘어오면 그때 묻는다.
    const g = await t.phone({ width: 390, height: 844, hasTouch: true });
    let guestAsks = 0;
    g.page.on('request', (r) => { if (r.url().includes('map-pack')) guestAsks += 1; });
    await cold(g.page, '#/got');
    await g.page.waitForTimeout(1500);
    const quiet = guestAsks === 0 && (await kind(g.page)).every((v) => v === null);
    await g.page.evaluate(() => { location.hash = '#/find'; });
    check(quiet && (await until(g.page, async () => (await kind(g.page))[0] === '"pack"', 6000)), '묶음이 실린 배포의 손님 화면(#/got): 묻지도 적지도 않는다. 앱으로 넘어오면 그때 묻는다');
    await g.context.close();
    const b = await t.phone({ width: 390, height: 844, hasTouch: true });
    const before = t.outside.length;
    let pulls = 0; // 실린 묶음을 받은 횟수
    b.page.on('request', (r) => { if (r.url().includes('map-pack.gz')) pulls += 1; });
    await cold(b.page, '#/find');
    const turnedOn = await until(b.page, async () => (await kind(b.page))[0] === '"pack"', 6000);
    await cold(b.page, '#/map');
    await b.page.locator('.fmap').waitFor();
    const opened = await ready(b.page);
    await settled(b.page);
    const drawn = opened && await map(b.page, (m) => [1, 2, 4].map((lv) => new Set(m.queryRenderedFeatures({ layers: [`x-b${lv}`] }).map((f) => f.properties.id)).size).join());
    check(turnedOn && opened && (await b.page.evaluate(() => location.hash)) === '#/floormap' && drawn === rules.drawn && (await kept(b.page)) === 2 && t.outside.length === before,
      `묶음이 실린 배포: 파일을 고르지 않아도 지도가 층 지도로 열리고 폰에 남는다. 밖으로 나가는 요청은 없다 (${drawn})`);
    // 처음 여는 폰(R105): 주소 없이 열면 목록에 닿았다가, 이 배포에 지도가 실린 것을 알면 층 지도로 옮겨 받는다. 목록을 골라 온 폰(b)은 옮기지 않는다.
    const fresh = await t.phone({ width: 390, height: 844, hasTouch: true });
    await cold(fresh.page, '');
    const moved = await until(fresh.page, async () => (await fresh.page.evaluate(() => location.hash)) === '#/floormap', 8000);
    check(moved && (await ready(fresh.page)) && (await kept(fresh.page)) === 2, '묶음이 실린 배포를 처음 여는 폰: 주소 없이 열면 층 지도로 옮겨 가 지도를 받는다');
    await fresh.context.close();
    // 아직 지도를 받지 않은 폰이 회사를 골라 지도로 오면: 받은 뒤 그 부스가 열린다.
    const d = await t.phone({ width: 390, height: 844, hasTouch: true });
    await cold(d.page, '#/find');
    await until(d.page, async () => (await kind(d.page))[0] === '"pack"', 6000);
    await cold(d.page, `#/map/at/x40/${encodeURIComponent('VENETIAN|4001')}`);
    await d.page.locator('.fmap').waitFor({ state: 'attached' });
    const dReady = await ready(d.page);
    const dCard = await until(d.page, () => d.page.evaluate((n) => { const c = document.querySelector('.fmap-card'); return !!c && !c.hidden && c.textContent.includes(n); }, NAMES[4][0]));
    check(dReady && dCard && (await kept(d.page)) === 2, '지도를 아직 받지 않은 폰이 회사를 골라 지도로 오면, 지도를 받은 뒤 그 부스가 열린다');
    await d.context.close();
    await until(b.page, () => b.page.evaluate(async () => !!(await navigator.serviceWorker?.getRegistration())?.active));
    await until(b.page, () => b.page.evaluate(async () => (await caches.keys()).some((k) => k.startsWith('ces2027-'))));
    await b.page.waitForTimeout(2500);
    t.net.up = false;
    await cold(b.page, '#/map').catch(() => {});
    const off = (await ready(b.page)) && (await b.page.evaluate(() => location.hash)) === '#/floormap';
    t.net.up = true;
    check(off, '받아 둔 뒤에는 인터넷을 끊고 열어도 지도가 층 지도로 열린다');
    await cold(b.page, '#/floormap');
    await ready(b.page);
    await b.page.waitForTimeout(1500);
    check(pulls === 1 && (await state(b.page)).state === 'ready', `배포의 지도가 그대로면 다시 열어도 다시 받지 않는다 (받은 횟수 ${pulls})`);
    // 배포의 지도가 바뀌면: 이 배포에서 받은 폰은 다음에 열 때 새것으로 바뀐다. 파일로 넣은 폰은 그대로다.
    const gotDay = (pg) => pg.evaluate(() => document.querySelector('.fmap-got')?.textContent || '');
    const next = fakePack({ pack: { v: 1, got: '2026-12-25', credit: '지어낸 배치도, 둘째 판' } });
    await writeFile(files[1], next.gz);
    await writeFile(files[0], JSON.stringify({ v: 1, file: 'map-pack.gz', bytes: next.gz.length }));
    await cold(b.page, '#/floormap');
    const swapped = await until(b.page, async () => (await state(b.page)).state === 'ready' && /12\/25/.test(await gotDay(b.page)));
    await cold(c.page, '#/floormap');
    await ready(c.page);
    await c.page.waitForTimeout(1500);
    const mine = (await state(c.page)).state === 'ready' && /12\/1$/.test(await gotDay(c.page));
    check(next.gz.length !== pack.gz.length && swapped && (await kept(b.page)) === 2 && mine, `배포의 지도가 바뀌면 거기서 받은 폰은 다음에 열 때 새 지도로 바뀌고(${await gotDay(b.page)}), 파일로 넣은 폰은 그대로다(${await gotDay(c.page)})`);
    await c.context.close();
    // 지문(R103). 이름표에 지문이 생기면: 지문 없이 받아 둔 폰은 크기가 같으니 다시 받지 않고 지문만 적는다.
    const noted = (pg) => pg.evaluate(async () => (await (await (await caches.open('ces2027keep-map-v1')).match('./map-pack-info'))?.json())?.shipId || '');
    const reopen = async () => { await cold(b.page, '#/floormap'); await ready(b.page); await b.page.waitForTimeout(1500); };
    const idNow = createHash('sha256').update(next.gz).digest('hex'), was = pulls;
    await writeFile(files[0], JSON.stringify({ v: 1, file: 'map-pack.gz', bytes: next.gz.length, id: idNow }));
    await reopen();
    const adopted = await until(b.page, async () => (await noted(b.page)) === idNow, 4000);
    check(adopted && pulls === was && (await state(b.page)).state === 'ready', `이름표에 지문이 생겨도 이미 받은 폰은 다시 받지 않고 지문만 적는다 (받은 횟수 ${pulls - was})`);
    // 새 이름표에 옛 파일이 섞여 온 배포(배포 직후): 받은 파일의 지문이 이름표와 다르니 넣지 않고, 갖고 있던 지도를 그대로 연다.
    const later = fakePack({ pack: { v: 1, got: '2026-12-26', credit: '지어낸 배치도, 셋째 판' } });
    const idLater = createHash('sha256').update(later.gz).digest('hex');
    await writeFile(files[0], JSON.stringify({ v: 1, file: 'map-pack.gz', bytes: later.gz.length, id: idLater }));
    await cold(b.page, '#/floormap');
    await until(b.page, async () => pulls > was, 6000);
    await b.page.waitForTimeout(1500);
    const stale = (await ready(b.page)) && pulls === was + 1 && (await noted(b.page)) === idNow && /12\/25/.test(await gotDay(b.page)) && (await kept(b.page)) === 2;
    check(stale, `이름표는 새것인데 파일이 옛것이면 넣지 않고, 갖고 있던 지도를 그대로 쓴다 (적힌 지문 ${(await noted(b.page)).slice(0, 8)} · 받은 파일 ${idNow.slice(0, 8)} · 이름표 ${idLater.slice(0, 8)})`);
    // 파일도 새것이 되면 다음에 열 때 다시 받아 바꾼다.
    await writeFile(files[1], later.gz);
    await cold(b.page, '#/floormap');
    const caught = await until(b.page, async () => (await state(b.page)).state === 'ready' && (await noted(b.page)) === idLater && /12\/26/.test(await gotDay(b.page)));
    check(caught && pulls === was + 2, `파일도 새것이 되면 다음에 열 때 새 지도로 바꾼다 (${await gotDay(b.page)})`);
    // 내용이 바뀌었는데 크기가 같을 때: 지문이 다르니 새로 받는다. 그다음에는 다시 받지 않는다.
    const twin = Buffer.from(later.gz);
    twin[4] ^= 1; // gzip 머리의 때 한 자리: 크기와 푼 내용은 같고 지문만 다르다
    const idNext = createHash('sha256').update(twin).digest('hex'), was2 = pulls;
    await writeFile(files[1], twin);
    await writeFile(files[0], JSON.stringify({ v: 1, file: 'map-pack.gz', bytes: twin.length, id: idNext }));
    await cold(b.page, '#/floormap');
    const retaken = await until(b.page, async () => pulls === was2 + 1 && (await state(b.page)).state === 'ready' && (await noted(b.page)) === idNext);
    await reopen();
    check(retaken && pulls === was2 + 1 && (await kept(b.page)) === 2, `크기가 같아도 지문이 다르면 새로 받고, 그다음에는 다시 받지 않는다 (받은 횟수 ${pulls - was2})`);
    // 배포에서 받은 지도: 빼는 단추가 없다. 「앱 지도」 단추도 없다(R112). 예전에 「앱 지도」를 골라 둔 폰도 층 지도로 열린다.
    await cold(b.page, '#/floormap');
    await ready(b.page);
    await b.page.locator('.fmap-more summary').click();
    const only = await b.page.evaluate(() => !document.querySelector('.fmap a[href="#/map/app"]') && !document.querySelector('.fmap-more button'));
    await b.page.evaluate(() => { localStorage.setItem('ces2027.mapKind.v1', '"app"'); localStorage.removeItem('ces2027.mapShipAsked.v1'); });
    await cold(b.page, '#/find');
    const again = await until(b.page, async () => (await kind(b.page))[0] === '"pack"', 6000);
    await cold(b.page, '#/map');
    await b.page.locator('.fmap').waitFor();
    check(only && again && (await ready(b.page)), '배포에서 받은 지도에는 「지도 파일 빼기」도 「앱 지도」도 없다. 예전에 앱 지도를 골라 둔 폰도 층 지도로 열린다');
    await t.shot(b.page, 'floormap-shipped');
    await b.context.close();

    // 11. 막힌 때에 나갈 길
    const ship = t.net.swap, onApp = (pg) => until(pg, () => pg.evaluate(() => !document.querySelector('.fmap') && !!document.querySelector('.map-frame .map, .map-frame canvas')), 6000);
    const wayOut = async (pg) => { const a = pg.locator('.fmap-out'); if (!(await until(pg, () => a.isVisible(), 8000))) return false; const r = await a.boundingBox(); await a.click(); return r.height >= 44 && r.x >= 0 && r.x + r.width <= 390; };
    const hold = (path) => { let go; const gate = new Promise((ok) => { go = ok; }); t.net.swap = async (p, body) => { if (p === path) await gate; return ship(p, body); }; return () => { t.net.swap = ship; go(); }; };
    const lay = async (p) => { await writeFile(files[1], p.gz); await writeFile(files[0], JSON.stringify({ v: 1, file: 'map-pack.gz', bytes: p.gz.length, id: createHash('sha256').update(p.gz).digest('hex') })); };
    await lay(pack);
    // 서비스 워커가 서고 앱을 다 담을 때까지 기다린다. WebKit의 임시 창은 그 앞에 쪽을 떠나면 받아 둔 지도도 잃는다(시험 창의 버릇이다).
    const rooted = async (pg) => { await until(pg, () => pg.evaluate(async () => !!(await navigator.serviceWorker?.getRegistration())?.active)); await until(pg, () => pg.evaluate(async () => (await caches.keys()).some((k) => k.startsWith('ces2027-')))); await pg.waitForTimeout(2500); };
    // 11-가. 아직 못 받은 폰을 전시장에서 끊긴 채 연다: 앱 지도가 열린다. 인터넷이 되면 다음에 앱을 열 때 층 지도가 된다.
    const e = await t.phone({ width: 390, height: 844, hasTouch: true });
    await cold(e.page, '#/find');
    await until(e.page, async () => (await kind(e.page))[0] === '"pack"', 6000);
    await rooted(e.page);
    t.net.up = false;
    await cold(e.page, '#/map').catch(() => {});
    const lostMap = await onApp(e.page), lostHash = await e.page.evaluate(() => location.hash);
    await e.page.evaluate(() => { location.hash = '#/floormap'; });
    const asked = await until(e.page, async () => (await state(e.page)).state === 'empty', 4000);
    await e.page.waitForTimeout(700);
    const picker = asked && (await e.page.evaluate(() => location.hash)) === '#/floormap' && (await e.page.locator('.fmap .btn').first().textContent()) === '지도 파일 고르기';
    t.net.up = true;
    check(lostMap && lostHash === '#/map' && picker, `지도를 못 받은 폰을 끊긴 채 열면 앱 지도가 열린다. 「층 지도」를 누르면 파일 넣는 곳은 그대로 있다 (${lostHash})`);
    await cold(e.page, '#/find');
    const relit = await until(e.page, async () => (await kind(e.page))[0] === '"pack"', 6000);
    await cold(e.page, '#/map');
    check(relit && (await ready(e.page)), '그 폰도 인터넷이 되면 다음에 앱을 열 때 지도를 받아 층 지도가 된다');
    await e.context.close();
    // 11-나. 받는 동안 앱 지도로 갈 수 있다. 다 받아도 보던 앱 지도를 뺏지 않고, 다음에 지도를 누르면 층 지도다. 두 번 받지 않는다.
    const f = await t.phone({ width: 390, height: 844, hasTouch: true });
    let pulled = 0;
    f.page.on('request', (r) => { if (r.url().includes('map-pack.gz')) pulled += 1; });
    let release = hold('/map-pack.gz');
    await cold(f.page, '#/floormap');
    await until(f.page, async () => (await state(f.page)).state === 'busy');
    await t.shot(f.page, 'floormap-taking');
    const left1 = (await wayOut(f.page)) && (await onApp(f.page));
    if (left1) { await f.page.evaluate(() => { location.hash = '#/floormap'; }); await until(f.page, async () => (await state(f.page)).state === 'busy'); await wayOut(f.page); await onApp(f.page); }
    release();
    const late = left1 && (await until(f.page, async () => (await kind(f.page))[0] === '"pack"', 6000));
    const stay = await f.page.evaluate(() => location.hash);
    await f.page.evaluate(() => { location.hash = '#/map'; });
    check(late && stay === '#/map/app' && (await ready(f.page)) && pulled === 1, `받는 동안 앱 지도로 갈 수 있고, 다 받으면 다음에 지도를 열 때 층 지도다 (머문 곳 ${stay} · 받은 횟수 ${pulled})`);
    await f.context.close();
    // 받다가 실패해도 길이 있다
    const g2 = await t.phone({ width: 390, height: 844, hasTouch: true });
    t.net.swap = async (p, body) => (p === '/map-pack.gz' ? null : ship(p, body));
    await cold(g2.page, '#/floormap');
    await until(g2.page, async () => /받지 못했어요/.test(await said(g2.page)));
    check((await wayOut(g2.page)) && (await onApp(g2.page)), '지도를 받지 못했을 때도 앱 지도로 갈 수 있다');
    t.net.swap = ship;
    await g2.context.close();
    // 11-다. 새 지도를 받는 동안 옛 지도를 그대로 본다. 다 받으면 보던 자리에서 새 지도로 바뀐다.
    const h = await t.phone({ width: 390, height: 844, hasTouch: true });
    await cold(h.page, '#/floormap');
    await ready(h.page);
    await rooted(h.page);
    await lay(later);
    release = hold('/map-pack.gz');
    const asking = h.page.waitForRequest((r) => r.url().includes('map-pack.gz'), { timeout: 8000 }).catch(() => null);
    await cold(h.page, '#/floormap');
    await asking;
    await h.page.waitForTimeout(1200);
    await until(h.page, () => h.page.evaluate(() => /받는 중/.test(document.querySelector('.fmap-say')?.textContent || '')), 2000);
    const heard = await h.page.evaluate(() => ({ name: document.querySelector('.fmap-more summary').getAttribute('aria-label'), say: document.querySelector('.fmap-say')?.textContent || '' }));
    const during = { state: (await state(h.page)).state, day: `${await gotDay(h.page)} · ${await h.page.evaluate(() => document.querySelector('.fmap-more summary').innerText.replace(/\s+/g, ' ').trim())}`, canvas: await h.page.evaluate(() => !!document.querySelector('.fmap canvas')) };
    await t.shot(h.page, 'floormap-renewing');
    const spot = during.canvas ? await map(h.page, (m) => { m.jumpTo({ zoom: 17.2, bearing: 20 }); return m.getZoom(); }) : 0;
    release();
    const renewed = await until(h.page, async () => (await state(h.page)).state === 'ready' && /12\/26$/.test(await gotDay(h.page)));
    const same2 = renewed && await map(h.page, (m) => Math.abs(m.getZoom() - 17.2) < 0.01 && Math.abs(m.getBearing() - 20) < 0.01);
    check(during.state === 'ready' && during.canvas && /12\/1 · i ?새 지도 받는 중/.test(during.day) && spot && same2, `새 지도를 받는 동안 옛 지도를 그대로 보고(${during.state} · ${during.day}), 다 받으면 보던 자리에서 새 지도로 바뀐다`);
    const after = await h.page.evaluate(() => ({ name: document.querySelector('.fmap-more summary').getAttribute('aria-label'), say: !!document.querySelector('.fmap-say') }));
    check(heard.name === '지도 정보 · 새 지도 받는 중' && heard.say === '새 지도를 받는 중이에요. 그동안 지금 지도를 볼 수 있어요.' && after.name === '지도 정보' && !after.say, `새 지도를 받는 중이라는 말이 화면 읽기에도 들리고(단추 이름 · 알림 한 번), 다 받으면 걷힌다 (${heard.name} · ${heard.say})`);
    await h.context.close();
    // 11-라. 겉은 맞고 속이 깨진 묶음: 말없이 머물지 않는다. 앱 지도로 갈 수 있고, 성한 묶음을 다시 넣으면 열린다.
    for (const [what, edit] of [['칸의 모양이 없는', (m) => { m.geo.slabs.features[0].geometry = null; }], ['그림 규칙이 깨진', (m) => { m.layers[1].type = 'nope'; }], ['시작 자리가 깨진', (m) => { m.pack.start.center = ['x', 'y']; }]]) {
      const told = what.startsWith('그림') ? /여는 데 문제가 있어요/ : /깨져/; // 엔진이 오류만 알린 때에는 깨졌다고 단정하지 않는다
      const k = await t.phone({ width: 390, height: 844, hasTouch: true });
      await lay(fakePack({ edit }));
      await cold(k.page, '#/map/app');
      await until(k.page, async () => (await kind(k.page))[0] === '"pack"', 6000);
      await cold(k.page, '#/map');
      await until(k.page, async () => told.test(await said(k.page)), 9000);
      const line = await said(k.page);
      if (what.startsWith('그림')) await t.shot(k.page, 'floormap-stuck');
      await rooted(k.page);
      const out = (await wayOut(k.page)) && (await onApp(k.page));
      await k.page.evaluate(() => { location.hash = '#/find'; });
      await k.page.evaluate(() => { location.hash = '#/map'; });
      const stays = await onApp(k.page);
      await lay(pack);
      await cold(k.page, '#/floormap');
      const healed = await until(k.page, async () => (await state(k.page)).state === 'ready' && (await kind(k.page))[0] === '"pack"' && !(await k.page.evaluate(() => !!document.querySelector('.fmap-out'))));
      if (!(out && stays && healed)) t.info(`앱 지도로 감 ${out} · 다시 열어도 앱 지도 ${stays} · 다시 열림 ${healed} · ${JSON.stringify(await state(k.page))} ${(await kind(k.page))[0]} ${await said(k.page)}`);
      check(told.test(line) && out && stays && healed, `${what} 묶음: 한 줄로 알리고 앱 지도로 갈 수 있다. 배포의 지도가 성해지면 다시 열린다 (${line})`);
      await k.context.close();
    }
    // 11-마. 그저 느린 폰: 12초가 넘으면 앱 지도로 갈 길을 얹고, 늦게라도 열리면 걷는다.
    const l = await t.phone({ width: 390, height: 844, hasTouch: true });
    release = hold('/vendor/maplibre/maplibre-gl-csp-worker.js');
    await cold(l.page, '#/floormap');
    const offered = await until(l.page, async () => /아직 열리지/.test(await said(l.page)) && (await l.page.locator('.fmap-out').isVisible()), 20000);
    release();
    check(offered && (await ready(l.page)) && !(await l.page.evaluate(() => !!document.querySelector('.fmap-out, .fmap-stuck'))) && (await kind(l.page))[0] === '"pack"', '지도가 늦게 열리는 폰: 기다리는 동안 앱 지도로 갈 길이 있고, 열리면 그 길을 걷는다');
    await l.context.close();
    // 11-바. 지도 엔진 파일이 실패하지도 오지도 않고 매달린다(앱을 아직 다 담지 못한 폰). 지도를 만들기 앞이어도 나갈 길이 있고, 떠나면 지켜보던 타이머가 남지 않는다.
    const ticks = () => { const live = window.__ticks = new Set(), set = window.setInterval, clear = window.clearInterval; window.setInterval = (fn, ms, ...a) => { const id = set(fn, ms, ...a); if (ms === 700) live.add(id); return id; }; window.clearInterval = (id) => { live.delete(id); clear(id); }; };
    const stuck = (pg) => pg.evaluate(() => { const b = document.querySelector('.fmap-stuck'), a = b?.querySelector('.fmap-out'); return !!a && a.checkVisibility() && /아직 열리지/.test(b.textContent); });
    const n = await t.phone({ width: 390, height: 844, hasTouch: true, init: ticks });
    release = hold('/vendor/maplibre/maplibre-gl-csp.js');
    await cold(n.page, '#/floormap');
    await until(n.page, async () => (await state(n.page)).state === 'opening');
    const from = Date.now(), way = await until(n.page, () => stuck(n.page), 16000), took = Date.now() - from;
    await t.shot(n.page, 'floormap-engine-stuck');
    const away = way && (await wayOut(n.page)) && (await onApp(n.page));
    await n.page.waitForTimeout(1600);
    const left2 = await n.page.evaluate(() => window.__ticks.size);
    await n.page.evaluate(() => { location.hash = '#/find'; });
    await n.page.evaluate(() => { location.hash = '#/floormap'; });
    const back = await until(n.page, () => stuck(n.page), 3000);
    release();
    const opens = (await ready(n.page)) && !(await n.page.evaluate(() => !!document.querySelector('.fmap-stuck'))) && (await kind(n.page))[0] === '"pack"';
    check(way && took < 14000 && away && left2 === 0 && back && opens, `엔진 파일이 매달린 폰: 12초쯤이면 앱 지도로 갈 수 있고(${way ? `${(took / 1000).toFixed(1)}초` : '길 없음'}), 떠나면 타이머가 없고(${left2}), 다녀와도 길이 있고(${back}), 오면 열린다(${opens})`);
    await n.context.close();
    // 11-사. 새 지도를 받는 중에 나갔다 온다. 돌아온 화면이 옛 지도를 본 뒤에 받기가 끝나도 같은 묶음을 다시 받지 않고, 새 지도로 바뀐다.
    const o = await t.phone({ width: 390, height: 844, hasTouch: true });
    await cold(o.page, '#/floormap');
    await ready(o.page);
    await rooted(o.page);
    await lay(later);
    let gz = 0, asks = 0;
    o.page.on('request', (r) => { if (r.url().includes('map-pack.gz')) gz += 1; if (r.url().includes('map-pack.json')) asks += 1; });
    let goGz, goJson;
    const gateGz = new Promise((ok) => { goGz = ok; }), gateJson = new Promise((ok) => { goJson = ok; });
    let late2 = false;
    t.net.swap = async (p, body) => { if (p === '/map-pack.gz') await gateGz; if (p === '/map-pack.json' && late2) await gateJson; return ship(p, body); };
    await cold(o.page, '#/floormap');
    await until(o.page, async () => gz === 1 && /받는 중/.test(await gotDay(o.page)));
    await o.page.evaluate(() => { location.hash = '#/find'; });
    await until(o.page, () => o.page.evaluate(() => !document.querySelector('.fmap')));
    late2 = true; asks = 0;
    await o.page.evaluate(() => { location.hash = '#/map'; });
    await until(o.page, async () => asks > 0 && (await state(o.page)).state === 'ready');
    const seenOld = /12\/1$/.test(await gotDay(o.page));
    goGz();
    await until(o.page, () => o.page.evaluate(async () => (await (await (await caches.open('ces2027keep-map-v1')).match('./map-pack-info')).json()).got === '2026-12-26'));
    await o.page.waitForTimeout(500);
    goJson();
    const turned = await until(o.page, async () => (await state(o.page)).state === 'ready' && /12\/26$/.test(await gotDay(o.page)));
    await o.page.waitForTimeout(800);
    check(seenOld && turned && gz === 1, `받는 중에 나갔다 와도 같은 묶음을 한 번만 받고 새 지도로 바뀐다 (받은 횟수 ${gz} · 바뀜 ${turned})`);
    t.net.swap = ship;
    await o.context.close();
  } finally {
    t.net.swap = null;
    for (const f of files) await rm(f, { force: true });
  }
});
