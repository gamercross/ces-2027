// 브라우저 시험: 폰에 한 번 넣는 정식 배치도와 지하 · 땅 위 · 고가. 크롬 · WebKit 둘 다.
//   1. 안 넣은 폰: 층 줄이 없고 「자리는 짐작」 그대로다. 루프의 굴 · 모노레일 · 역은 이 폰에서도 글자(지하 · 고가)로 갈린다.
//   2. 넣기: 틀린 파일은 한 줄로 거절하고 아무것도 바꾸지 않는다. 맞는 파일을 넣어도 목록 · 체크 · 동선 · 기록이 그대로다. 다시 넣어도 같다.
//   3. 넣은 폰: 부스 칸이 파일의 자리 · 모양 그대로다(배치도에 없는 번호는 그리지 않고 「자리는 모름」).
//   4. 층: 고른 층의 것만 보인다. 동선의 부스가 다른 층이면 「2층으로 · 에스컬레이터」.
//   5. 장소: 같은 자리의 여 · 남 · 모두가 다 보인다. 적혀 있지 않으면 「모름」. 가까운 화장실은 같은 층부터, 다른 층은 오르내리는 곳과 함께.
//   6. 인터넷을 끊고 다시 열어도 같다. 빼면 짐작 자리로 돌아가고 목록 · 기록은 그대로다. 밖으로 나가는 요청이 없다.
// 배치도는 지어낸 것이다(scripts/fake-planfile.mjs). 동선도 지어낸 것이다.
// 쓰는 법: node scripts/browser-planfile.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<폴더>]

import { run } from './lib-browser.mjs';
import { fakePlanOf } from './fake-planfile.mjs';

await run({ title: 'planfile', timeout: 15000 }, async (t) => {
  const { check } = t;
  const { doc, at, lost } = await fakePlanOf(t.dist);
  const rows = (await t.json('data/exhibitors.json')).ex;
  const pickOf = (k, n = 0) => [...at.keys()].filter((key) => key.startsWith(`${k}|`) && (k !== 'LVCC_W' || /^\d+$/.test(key.split('|')[1])))[n];
  const boothText = (key) => { const [k, code] = key.split('|'); return `${code}@${k}`; };
  const [w1, w2, room] = [pickOf('LVCC_W', 3), pickOf('LVCC_W', 40), pickOf('LVCC_W_MTG', 2)];
  const STOPS = { 동선: [{ 날: '2027-01-06', 줄: [
    { id: 'p1', 때: '10:00', 글: '연습 하나', 부스: boothText(w1), 탈것: '루프로 웨스트역까지' },
    { id: 'p2', 때: '11:00', 글: '연습 둘', 부스: boothText(room), 탈것: '걸어서' },
    { id: 'p3', 때: '12:00', 글: '연습 셋', 부스: boothText(w2), 탈것: '걸어서' },
    { id: 'p4', 때: '14:00', 글: '연습 넷', 장소: 'FONT', 탈것: '모노레일' },
    { id: 'p5', 때: '15:00', 글: '연습 다섯', 부스: boothText(lost[0]), 탈것: '셔틀' },
  ] }] };
  const until = async (page, ok, ms = 8000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await ok()) return true; await page.waitForTimeout(80); } return false; };
  const cold = async (page, hash) => { await page.goto('about:blank'); await page.goto(`${t.url}${hash}`); };
  const said = (page) => page.evaluate(() => [...document.querySelectorAll('.prep-page p.note[role="status"], .prep-import [role="alert"]')].map((n) => n.textContent).join(' ').trim());
  const put = async (page, text, name = '배치도.json') => {
    await cold(page, '#/prep/list');
    await page.locator('.prep-page .prep-item').first().waitFor();
    await page.locator('.prep-open-import').click();
    await page.locator('.prep-import input[type="file"]').setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(typeof text === 'string' ? text : JSON.stringify(text)) });
    await until(page, () => page.evaluate(() => !!document.querySelector('.prep-import [role="alert"]')?.textContent.trim() || document.querySelector('.prep-import').hidden));
    await page.waitForTimeout(200);
    return said(page);
  };
  const ready = async (page) => { await page.locator('.map-frame .map, .map-frame canvas').first().waitFor(); await until(page, () => page.evaluate(() => !!document.querySelector('.chip-go') && !!document.querySelector('.mapx')?.dataset.marks)); await page.waitForTimeout(600); };
  const go = async (page, chip) => { await page.evaluate((c) => [...document.querySelectorAll('.chip-go')].find((x) => x.textContent === c).click(), chip); await page.waitForTimeout(1000); };
  const keep = (page) => page.evaluate(() => Object.fromEntries(['interests.v1', 'diary.v1', 'prepDone.v1', 'prepExtra.v1', 'prepList.v1', 'people.v1', 'stops.v1', 'trail.v1'].map((k) => [k, localStorage.getItem(`ces2027.${k}`)])));
  const look = (page) => page.evaluate(() => ({
    bar: document.querySelector('.plan-bar:not([hidden])') ? { name: document.querySelector('.plan-name').textContent, floors: [...document.querySelectorAll('.plan-floors .seg')].map((b) => `${b.textContent}${b.getAttribute('aria-pressed') === 'true' ? '*' : ''}`).join(' '), note: document.querySelector('.plan-note').textContent, finds: [...document.querySelectorAll('.plan-find')].map((b) => b.textContent) } : null,
    marks: [...document.querySelectorAll('.plan-marks [data-mark]')].map((g) => ({ ids: g.dataset.mark, say: g.getAttribute('aria-label') })),
    floors: [...document.querySelectorAll('.plan-ground [data-floor]')].map((g) => g.dataset.floor),
    rough: document.querySelector('.map-rough')?.textContent || '',
    text: document.querySelector('.mapx').textContent,
  }));
  // 화면에 그린 부스 칸 → 열쇠마다 점들
  const cells = (page) => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-key]')].map((n) => [n.dataset.key, n.getAttribute('points')]).filter(([, p]) => p)));
  const ringOf = (f) => { const o = []; let x = 0, z = 0; for (let i = 0; i < f.length; i += 2) { x += f[i]; z += f[i + 1]; o.push([x / 10, z / 10]); } return o; };
  const want = new Map(doc.floors.flatMap((f) => f.places.flatMap((k) => f.booths.map(([c, , r]) => [`${k}|${c}`, ringOf(r)]))));
  const off = (got) => Math.max(0, ...Object.entries(got).map(([k, p]) => { const pts = p.trim().split(/\s+/).map((v) => v.split(',').map(Number)), w = want.get(k); return !w || w.length !== pts.length ? Infinity : Math.max(...w.map(([x, z], i) => Math.hypot(x - pts[i][0], z - pts[i][1]))); }));

  // 1. 안 넣은 폰
  const { page, context } = await t.phone({ width: 430, height: 932, hasTouch: true });
  await put(page, STOPS, '동선.json');
  const before = await keep(page);
  await cold(page, '#/map');
  await ready(page);
  const wide = await look(page);
  const osm = await t.json('data/osm-map.json'), places = await t.json('data/places.json');
  check(!wide.bar && !wide.floors.length && wide.marks.length >= 4 && wide.marks.some((m) => /지하/.test(m.say)) && wide.marks.some((m) => /지상/.test(m.say)) && wide.marks.some((m) => /고가/.test(m.say)), `안 넣은 폰의 지도: 층 줄 없이, 루프 · 모노레일 역 ${wide.marks.length}곳이 타는 곳의 높이(지하 · 지상 · 고가)를 말한다`);
  const shapes = await page.evaluate(() => { const d = (w) => [...document.querySelectorAll(`.map-frame .way-${w}`)].map((n) => n.getAttribute('stroke-dasharray') || '이음'); return { under: d('under'), ground: d('ground'), high: d('high') }; });
  check(shapes.under.length && shapes.high.length && new Set([shapes.under, shapes.ground, shapes.high].map(String)).size === 3 && /지하 · 루프/.test(wide.text) && /고가 · 모노레일/.test(wide.text), `굴과 모노레일의 줄은 꼴이 다르고(끊은 겹줄 · 마디 선) 이름이 옆에 선다 (${JSON.stringify(shapes)})`);
  check(osm.loop.length > 50 && osm.loop.some((l) => l[0] === 1) && osm.loop.some((l) => l[0] === 0) && places.rides.list.every((r) => r.src?.length || r.board == null), '자료: 루프의 길은 걷는 길과 따로 있고 땅속 · 땅 위가 적혀 있다. 역의 높이는 모두 출처가 있다');
  await t.shot(page, 'noplan-all');
  await go(page, '웨스트');
  check(!(await look(page)).bar && Object.keys(await cells(page)).length === 0 && /대략/.test((await look(page)).rough), '안 넣은 폰의 홀: 부스 칸은 짐작 네모 그대로, 「부스 자리는 대략」');
  // 차례 줄: 탈것마다 지하 · 땅 위 · 고가가 글자로
  await page.evaluate(() => document.querySelector('.chip-go[data-day="1"]').click());
  await page.waitForTimeout(700);
  const order = await page.evaluate(() => document.querySelector('.stops-part').textContent);
  check(/지하 · 루프로/.test(order) && /고가 · 모노레일/.test(order) && /땅 위 · 셔틀/.test(order) && !/땅 위 · 걸어서/.test(order), '차례 줄: 루프는 「지하」, 모노레일은 「고가」, 셔틀은 「땅 위」라고 글자로 말한다(걷기에는 붙이지 않는다)');
  // 역의 카드
  await page.evaluate(() => { const n = [...document.querySelectorAll('.plan-marks [data-mark]')].find((g) => /지하/.test(g.getAttribute('aria-label'))); document.querySelector('.mappage').mapApi.openSpot(n.dataset.mark.split(' ')[0]); });
  await page.waitForTimeout(500);
  const ride = await page.evaluate(() => document.querySelector('.ride-card')?.textContent || '');
  check(/타는 곳은 지하/.test(ride) && /\d+\/\d+/.test(ride), '역의 카드: 「타는 곳은 지하」와 출처 · 읽은 날이 보인다');

  // 2. 넣기
  const bads = [[JSON.stringify(doc).slice(0, 5000), /끝까지 오지 않았어요/], [{ ...doc, v: 9 }, /모르는 판/], [{ ...doc, floors: [{ ...doc.floors[0], booths: [['1', '가', ['x', 1]]] }] }, /부스의 꼴/], [{ ...doc, got: '12/20' }, /받은 날/], [{ ...doc, links: [['esc', 'T1', 0, 0, 'T99', 0, 0]] }, /층 잇기/]];
  const words = [];
  for (const [bad] of bads) words.push(await put(page, bad));
  check(bads.every(([, re], i) => re.test(words[i])) && JSON.stringify(await keep(page)) === JSON.stringify(before) && !/들어 있어요/.test(words.join()), `틀린 배치도 ${bads.length}가지는 까닭 한 줄로 거절하고 아무것도 바꾸지 않는다`);
  const ok1 = await put(page, doc), ok2 = await put(page, doc);
  check(/정식 배치도를 넣었어요/.test(ok1) && /층 4개/.test(ok1) && ok1 === ok2 && JSON.stringify(await keep(page)) === JSON.stringify(before), '넣기 · 다시 넣기: 들어간 것을 말하고, 목록 · 체크 · 동선 · 기록은 그대로다');

  // 3. 부스 칸
  await cold(page, '#/map');
  await ready(page);
  await go(page, '웨스트');
  let now = await look(page);
  const got = await cells(page);
  check(Object.keys(got).length > 100 && off(got) < 0.06 && !(lost[0] in got), `부스 칸 ${Object.keys(got).length}개가 파일의 자리 · 모양 그대로다(가장 큰 차이 ${off(got).toFixed(2)}m), 배치도에 없는 번호는 그리지 않는다`);
  check(/정식 배치도 · 받은 날 12\/1/.test(now.rough), `「부스 자리는 대략」이 받은 날로 바뀐다 (${now.rough})`);
  // 5. 장소
  check(now.bar?.name === '지어낸 서쪽 홀' && now.bar.floors === '1층* 2층' && now.bar.note === '지어낸 전시장과 입구 W8 · W9' && now.bar.finds[0] === '화장실 3곳' && now.bar.finds.includes('타는 곳 모름') === false, `홀을 열면 층 단추와 그 층의 한 줄 · 장소가 먼저 보인다 (${now.bar?.finds.join(' / ')})`);
  const three = now.marks.find((m) => /여자 화장실/.test(m.say) && /남자 화장실/.test(m.say) && /모두의 화장실/.test(m.say));
  check(!!three && now.marks.some((m) => m.say === '입구 W9') && now.marks.some((m) => m.say === '에스컬레이터 · 2층으로') && now.marks.some((m) => m.say === '승강기 · 2층으로(짐작)'), '같은 자리의 여 · 남 · 모두가 한 표시에 다 있고, 입구 이름과 오르내리는 곳(가는 층, 짐작이면 짐작)이 보인다');
  const over = await page.evaluate(() => { const r = [...document.querySelectorAll('.plan-marks [data-mark]')].map((n) => n.querySelector(':scope > g > g > rect').getBoundingClientRect()); let n = 0; for (let i = 0; i < r.length; i += 1) for (let j = 0; j < i; j += 1) if (Math.min(r[i].right, r[j].right) - Math.max(r[i].left, r[j].left) > 5 && Math.min(r[i].bottom, r[j].bottom) - Math.max(r[i].top, r[j].top) > 5) n += 1; return n; });
  check(over === 0 && now.marks.length > 5, `장소 표시 ${now.marks.length}개끼리 겹쳐 가린 것 ${over}곳`);
  await t.shot(page, 'west-1');
  await page.evaluate(() => [...document.querySelectorAll('.plan-find')].find((b) => /^화장실/.test(b.textContent)).click());
  await page.waitForTimeout(600);
  const near = await page.evaluate(() => [...document.querySelectorAll('.plan-near .pick-row')].map((b) => b.textContent));
  check(near.length === 4 && /1층/.test(near[0]) && /m/.test(near[0]) && /2층으로 · 에스컬레이터/.test(near[3]), `가까운 화장실: 같은 층부터 거리와 함께, 다른 층은 오르내리는 곳과 함께 (${near.join(' / ')})`);
  check((await look(page)).marks.every((m) => /화장실/.test(m.say)), '찾는 동안에는 그것만 남는다');
  await t.shot(page, 'west-near');
  await page.evaluate(() => [...document.querySelectorAll('.plan-find')].find((b) => /^화장실/.test(b.textContent)).click());
  await page.waitForTimeout(400);

  // 4. 층
  await page.evaluate(() => [...document.querySelectorAll('.plan-floors .seg')].find((b) => b.textContent === '2층').click());
  await page.waitForTimeout(600);
  now = await look(page);
  const up = await cells(page);
  check(now.bar.floors === '1층 2층*' && now.floors.includes('T2') && !now.floors.includes('T1') && Object.keys(up).length > 0 && Object.keys(up).every((k) => !k.startsWith('LVCC_W|')) && now.marks.every((m) => !/T1:/.test(m.ids)), '2층을 고르면 2층의 바닥 · 부스 · 표시만 남는다(1층 것이 섞이지 않는다)');
  await t.shot(page, 'west-2');
  await page.evaluate(() => document.querySelector('.chip-go[data-day="1"]').click());
  await page.waitForTimeout(700);
  const climb = await page.evaluate(() => [...document.querySelectorAll('.stops-part .stop-row')].map((b) => b.textContent));
  check(/2층으로 · 에스컬레이터/.test(climb[1]) && /1층으로 · 에스컬레이터/.test(climb[2]), `차례: 다음 곳이 다른 층이면 오르내리는 곳과 함께 말한다 (${climb.slice(1, 3).join(' / ')})`);
  await page.evaluate(() => document.querySelectorAll('.stops-part .stop-row')[4].click());
  await page.waitForTimeout(600);
  const gone = await page.evaluate(() => document.querySelector('.card')?.textContent || '');
  check(/배치도에 없는 번호 · 자리는 모름/.test(gone), '배치도에 없는 번호의 카드는 자리를 몰라요고 말한다');
  // 모름
  await go(page, '노스');
  now = await look(page);
  check(now.bar?.name === '지어낸 북쪽 홀' && now.bar.finds.includes('화장실 모름') && now.bar.finds.findIndex((t) => / 모름$/.test(t)) > now.bar.finds.findLastIndex((t) => /곳$/.test(t)), `적혀 있지 않은 것은 「모름」이라고 쓰고, 아는 것 뒤에 둔다 (${now.bar?.finds.join(' / ')})`);
  await page.evaluate(() => document.querySelector('.plan-find[data-g="wc"]').click());
  await page.waitForTimeout(500);
  check(/모름/.test(await page.evaluate(() => document.querySelector('.plan-unknown')?.textContent || '')), '「모름」을 누르면 없다는 뜻이 아니라고 말한다');
  await page.evaluate(() => document.querySelector('.plan-find[data-g="wc"]').click());
  // 3D: 같은 층 상태와 표시, 굴은 땅 아래
  await page.evaluate(() => document.querySelector('.ctl-wide').click());
  await until(page, () => page.evaluate(() => document.querySelector('.mapx').dataset.mode === '3d' && !!document.querySelector('.map-frame canvas')?.dataset.ms));
  await go(page, '노스');
  const bar3d = (await look(page)).bar?.name;
  await go(page, '전체');
  check(bar3d === '지어낸 북쪽 홀' && !(await look(page)).bar, '3D: 홀을 고르면 그 건물의 층 줄이 뜨고, 넓게 보면 남지 않는다');
  const dig = await page.evaluate(() => Number(document.querySelector('.map-frame canvas').dataset.dig));
  check(dig > 0, `3D: 루프의 굴은 땅 아래 ${dig}m에 그린다`);
  await t.shot(page, '3d-all');

  // 6. 인터넷 없이 · 빼기
  await cold(page, '#/map');
  await until(page, () => page.evaluate(async () => !!(await navigator.serviceWorker?.getRegistration())?.active));
  await until(page, () => page.evaluate(async () => (await caches.keys()).length > 0));
  await page.waitForTimeout(1500);
  t.net.up = false;
  await cold(page, '#/map').catch(() => {});
  const offline = await ready(page).then(async () => { await go(page, '웨스트'); return look(page); }).catch(() => null);
  check(offline?.bar?.name === '지어낸 서쪽 홀', '인터넷을 끊고 다시 열어도 배치도가 그대로다');
  t.net.up = true;
  await cold(page, '#/prep/list');
  await page.locator('.prep-plan-drop').click();
  await page.waitForTimeout(300);
  check(/배치도를 뺐어요/.test(await said(page)) && JSON.stringify(await keep(page)) === JSON.stringify(before), '배치도 빼기: 목록 · 체크 · 동선 · 기록은 그대로다');
  await cold(page, '#/map');
  await ready(page);
  await go(page, '웨스트');
  const back = await look(page);
  check(!back.bar && !back.floors.length && Object.keys(await cells(page)).length === 0 && /대략/.test(back.rough), '빼면 짐작 자리로 돌아간다');
  check(t.outside.length === 0, `밖으로 나간 요청 ${t.outside.length}번`);
  await context.close();
});
