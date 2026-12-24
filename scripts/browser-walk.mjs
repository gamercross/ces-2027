// 브라우저 시험: 걸으면 지도 속의 나도 걷는다(R83). 위치를 꾸며서 넣는다: 걷기 · 버스 · 모노레일 · 튀는 값 · 실내의 나쁜 값 · 권한 거부.
// 누르기 전에는 묻지도 움직이지도 않는다 · 끄기는 한 번 · 화면이 뒤로 가면 멈춘다 · 걸은 길은 폰에만 · 지우기 · 끊고 다시 열기 · 움직임 줄이기 · 2D.
// 위치의 때(timestamp)를 꾸며 넣어서, 3초에 한 번 오는 위치를 0.12초마다 넣는다(가르기는 위치의 때로만 셈한다).
// 쓰는 법: node scripts/browser-walk.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<폴더>]  (틀: scripts/lib-browser.mjs)

import { run } from './lib-browser.mjs';

// 꾸민 위치 장치. window.__geo에 부른 수가 남고, deny면 권한을 거부한 폰이다.
const GEO = (deny) => {
  window.__geo = { watches: new Map(), next: 0, watch: 0, once: 0, cleared: 0, deny };
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: {
    getCurrentPosition(_ok, bad) { window.__geo.once += 1; bad?.({ code: deny ? 1 : 2 }); },
    watchPosition(ok, bad) {
      window.__geo.watch += 1;
      const id = ++window.__geo.next;
      if (deny) { setTimeout(() => bad?.({ code: 1 }), 0); return id; }
      window.__geo.watches.set(id, ok);
      return id;
    },
    clearWatch(id) { window.__geo.cleared += 1; window.__geo.watches.delete(id); },
  } });
};

await run({ title: 'walk', timeout: 25000 }, async (t) => {
  const URL = t.url;
  const check = t.check;
  const consoleErrors = [];
  const sent = []; // GET이 아닌 요청 · 위치가 든 주소
  const watch = (page) => {
    page.on('console', (m) => { if (m.type() === 'error' && page.url().startsWith(URL) && !t.left(m.text()) && !/Failed to load resource/.test(m.text())) consoleErrors.push(m.text().slice(0, 160)); });
    page.on('request', (r) => { if (r.method() !== 'GET' || /36\.1\d|115\.1\d|trail/i.test(r.url().replace(URL, ''))) sent.push(`${r.method()} ${r.url().slice(0, 120)}`); });
  };
  const three = (page, fn, arg) => page.evaluate(([src, a]) => { const p = document.querySelector('#view > .page'); return new Function('t', 'm', 'a', `return (${src})(t, m, a)`)(p.three, p.mapApi, a); }, [fn.toString(), arg]);
  const open = async (page, hash = '#/map') => { await page.goto('about:blank'); await page.goto(`${URL}${hash}`); await page.locator('.map-frame .map').waitFor(); await page.waitForTimeout(900); };
  const data = (page) => page.evaluate(() => { const x = document.querySelector('.mapx'); return { ...x.dataset }; });
  const where = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('ces2027.where.v1') || 'null'));
  const trail = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('ces2027.trail.v1') || 'null'));
  const geo = (page) => page.evaluate(() => ({ watch: window.__geo.watch, once: window.__geo.once, cleared: window.__geo.cleared, live: window.__geo.watches.size }));
  const meAt = (page) => three(page, (th) => th?.meOnScreen?.() || null);
  // 세계 좌표(미터) → 위도 · 경도로 바꿔 위치 하나를 넣는다.
  const feed = (page, x, z, acc, time) => page.evaluate(([px, pz, a, tm]) => {
    const g = document.querySelector('#view > .page').mapApi.places.geoRef;
    for (const ok of [...window.__geo.watches.values()]) ok({ coords: { latitude: g.lat - pz / g.mz, longitude: g.lng + px / g.mx, accuracy: a }, timestamp: tm });
  }, [x, z, acc, time]);
  const menu = (page, size) => page.evaluate((s) => document.querySelector('#view > .page').mapApi.menu(s), size);
  const startFollow = async (page) => { await menu(page, 'full'); await page.waitForTimeout(500); await page.getByRole('button', { name: '따라가기 켜기' }).click(); await menu(page, 'closed'); await page.waitForTimeout(500); };
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  // 시험의 시계: 한 시간 전부터 흐른다(꾸민 때가 지금보다 앞서지 않게).
  let clock = Date.now() - 3600 * 1000;
  // 길 하나를 넣는다: from에서 dir 쪽으로 speed(m/s)로 n번, 3초마다. 끝 자리를 돌려준다.
  const move = async (page, from, dir, speed, n, { acc = 8, every = 3, real = 120, jitter = 0 } = {}) => {
    let at = from;
    for (let i = 0; i < n; i += 1) {
      clock += every * 1000;
      at = [at[0] + dir[0] * speed * every, at[1] + dir[1] * speed * every];
      const j = jitter ? [Math.sin(i * 2.1) * jitter, Math.cos(i * 1.7) * jitter] : [0, 0];
      await feed(page, at[0] + j[0], at[1] + j[1], acc, clock);
      await page.waitForTimeout(real);
    }
    return at;
  };

  // ---- 1. 누르기 전: 위치를 묻지 않고, 지도가 움직이지 않고, 「나」가 없다 (390 x 844, 3D)
  const { page } = await t.phone({ map: 'auto', init: GEO, initArg: false });
  watch(page);
  await open(page);
  const start = await three(page, (th, m) => { const p = m.places.places.find((x) => x.k === 'LVCC_W') || m.places.places[0]; const c = m.L.campuses.find((x) => x.k === 'lvcc'); return { hall: p?.k, box: c.box, bounds: m.bounds }; });
  const cam0 = await three(page, (th) => th.getCam());
  await page.waitForTimeout(1500);
  const cam1 = await three(page, (th) => th.getCam());
  const g0 = await geo(page);
  check(g0.watch === 0 && g0.once === 0, `누르기 전에는 위치를 묻지 않는다 (지켜보기 ${g0.watch} · 한 번 묻기 ${g0.once})`);
  check(['x', 'z', 'k', 'rot', 'tilt'].every((k) => Math.abs(cam0[k] - cam1[k]) < 1e-6), '누르기 전에는 지도가 저절로 움직이지 않는다 (1.5초 동안 보는 곳 · 크기 · 돌림 · 기울기가 같다)');
  check((await meAt(page)) === null && !(await data(page)).follow?.replace('0', ''), '누르기 전에는 3D 안에 「나」가 없다');
  check(await page.locator('.map-follow').isHidden(), '누르기 전에는 지도 위의 따라가기 줄이 없다');

  // 걷는 길의 처음: LVCC 캠퍼스 가운데에서 서쪽으로 300m(길 위가 아니어도 된다 — 곧게 옮겨 간다).
  const mid = [(start.box[0] + start.box[2]) / 2, (start.box[1] + start.box[3]) / 2];
  const A = [mid[0] - 300, mid[1]];

  // ---- 2. 걷기: 누르면 「나」가 서고, 위치를 받을 때마다 옮겨 가고, 「걷는 중」이 된다
  await startFollow(page);
  const g1 = await geo(page);
  check(g1.watch === 1 && g1.live === 1, `따라가기를 누르면 위치 지켜보기를 하나 건다 (${g1.watch})`);
  check(await page.locator('.map-follow').isVisible() && /따라가는 중/.test(await page.locator('.map-follow p').innerText()), '따라가기를 켜면 지도 위에 「따라가는 중」과 끄기 단추가 뜬다');
  await feed(page, A[0], A[1], 8, clock);
  await page.waitForTimeout(900);
  const first = await meAt(page);
  const camFirst = await three(page, (th) => th.getCam());
  check(!!first && dist([first.x, first.z], A) < 1, `첫 위치를 받으면 3D 안에 「나」가 그 자리에 선다 (${first ? `${Math.round(first.x)}, ${Math.round(first.z)}` : '없음'})`);
  check(first?.mode === 'unknown' && first.label === '', '위치 셋이 모이기 전에는 걷는지 타는지 말하지 않는다');
  check(Math.abs(camFirst.x - A[0]) < 30 && Math.abs(camFirst.z - A[1]) < 30 && camFirst.k > cam1.k, '첫 위치에서 한 번만 내 자리로 가까이 간다');
  let B = await move(page, A, [1, 0], 1.4, 5);
  const midway = [await meAt(page)];
  await page.waitForTimeout(160);
  midway.push(await meAt(page));
  check(midway[0] && midway[1] && dist([midway[0].x, midway[0].z], [midway[1].x, midway[1].z]) > 0.05 && midway[1].x > midway[0].x && midway[1].x < B[0], `위치 사이를 부드럽게 옮겨 간다 (0.16초 사이에 ${dist([midway[0].x, midway[0].z], [midway[1].x, midway[1].z]).toFixed(2)}m, 뛰지 않는다)`);
  B = await move(page, B, [1, 0], 1.4, 11);
  await page.waitForTimeout(2800);
  const walked = await meAt(page);
  const d2 = await data(page);
  check(d2.me === 'walk' && walked?.mode === 'walk' && walked.label === '걷는 중', `걷기(초속 1.4m · 정확도 8m · 16번): 「걷는 중」으로 가른다 (${d2.me} · ${walked?.label})`);
  check(dist([walked.x, walked.z], B) < 1, `걷기: 「나」가 마지막 위치에 와 있다 (${dist([walked.x, walked.z], B).toFixed(1)}m)`);
  const camWalk = await three(page, (th) => th.getCam());
  check(Math.abs(camWalk.k - camFirst.k) < 1e-6 && Math.abs(camWalk.tilt - camFirst.tilt) < 1e-6, '걷는 동안 지도 크기 · 기울기는 그대로다(확대하지 않는다)');
  check(Math.abs(camWalk.x - B[0]) < 5 && Math.abs(camWalk.z - B[1]) < 5, '걷는 동안 보는 곳이 나를 따라온다');
  check(/따라가는 중 · 걷는 중/.test(await page.locator('.map-follow p').innerText()), '지도 위 한 줄에 「걷는 중」이 보인다');
  const w2 = await where(page);
  check(w2?.by === 'gps' && w2.follow === true, '걷는 자리를 내 자리로 적는다(폰 안)');
  const lab = await three(page, (th) => th.labelsOnScreen().labels.find((l) => l.id === 'me'));
  check(!!lab && lab.size >= 14, `「나」 옆 글자는 14px 이상이다 (${lab?.size}px)`);
  await t.shot(page, 'walk-390');

  // 손으로 끌면 보는 곳은 따라오지 않는다(「나」는 계속 옮겨 간다).
  const box = await page.locator('canvas.map').boundingBox();
  await page.mouse.move(box.x + 200, box.y + 300); await page.mouse.down(); await page.mouse.move(box.x + 120, box.y + 380, { steps: 6 }); await page.waitForTimeout(400); await page.mouse.up();
  await page.waitForTimeout(1500);
  const camDrag = await three(page, (th) => th.getCam());
  B = await move(page, B, [1, 0], 1.4, 3);
  await page.waitForTimeout(2800);
  const camAfter = await three(page, (th) => th.getCam());
  const meDrag = await meAt(page);
  check(Math.abs(camAfter.x - camDrag.x) < 1e-6 && Math.abs(camAfter.z - camDrag.z) < 1e-6 && dist([meDrag.x, meDrag.z], B) < 1, `손으로 지도를 끌면 보는 곳은 따라오지 않고, 「나」는 계속 옮겨 간다 (보는 곳 ${Math.hypot(camAfter.x - camDrag.x, camAfter.z - camDrag.z).toFixed(2)}m 움직임 · 끌기 ${Math.hypot(camDrag.x - camWalk.x, camDrag.z - camWalk.z).toFixed(1)}m · 「나」 ${dist([meDrag.x, meDrag.z], B).toFixed(1)}m)`);

  // ---- 3. 튀는 값: 한 번 튄 위치로는 자리도 판정도 바꾸지 않는다
  const before = await where(page);
  clock += 3000;
  await feed(page, B[0] + 2600, B[1] - 900, 8, clock);
  await page.waitForTimeout(700);
  const spike = await meAt(page);
  check(JSON.stringify(await where(page)) === JSON.stringify(before) && dist([spike.x, spike.z], B) < 1 && spike.mode === 'walk', '튀는 값(3초에 2.7km): 자리도 「걷는 중」도 바꾸지 않는다');
  await menu(page, 'full');
  await page.waitForTimeout(400);
  check(/한 번 튀었다/.test(await page.locator('#map-where-note').innerText()), '튀는 값: 자리를 바꾸지 않았다고 글로 알린다');
  check(/화면을 끄거나 다른 앱으로 가면 따라가기가 멈춘다/.test(await page.locator('.sheet').innerText()), '화면을 끄거나 앱을 뒤로 보내면 멈춘다는 것을 화면 글로 알린다');
  const small = await page.evaluate(() => [...document.querySelectorAll('.sheet .me-part .note, .sheet .me-part .btn, .map-follow p, .map-follow button')].filter((n) => n.checkVisibility?.() !== false).map((n) => parseFloat(getComputedStyle(n).fontSize)).sort((a, b) => a - b)[0]);
  check(small >= 14, `내 위치 칸 · 지도 위 한 줄의 글자는 14px 이상이다 (가장 작은 것 ${small}px)`);
  await menu(page, 'closed');
  await page.waitForTimeout(400);
  B = await move(page, B, [1, 0], 1.4, 2);

  // ---- 4. 버스: 빠르게 움직이면 「타는 중」(모노레일 줄 위가 아니라서 이름은 붙이지 않는다)
  B = await move(page, B, [0.2, 1], 9 / Math.hypot(0.2, 1), 14);
  await page.waitForTimeout(2800);
  const ride = await meAt(page);
  const d4 = await data(page);
  check(d4.me === 'ride' && ride?.mode === 'ride' && ride.label === '타는 중' && d4.ride === '', `버스(초속 9m · 14번): 「타는 중」으로 가르고 이름은 붙이지 않는다 (${d4.me} · ${ride?.label})`);
  check(dist([ride.x, ride.z], B) < 1, '버스: 「나」가 마지막 위치에 와 있다');
  await t.shot(page, 'ride-390');
  // 신호에 서도(15초) 바로 걷기 · 서 있음으로 바꾸지 않는다.
  B = await move(page, B, [0, 1], 0, 5);
  check((await data(page)).me === 'ride', '버스가 신호에 15초 서도 「타는 중」을 바꾸지 않는다');

  // ---- 5. 모노레일: 모노레일 줄 위에서 타고 있으면 이름을 붙인다
  const rail = await page.evaluate(async () => {
    const osm = await (await fetch('data/osm-map.json')).json();
    const lines = (osm.rail || []).map((flat) => { const out = []; for (let i = 0; i + 1 < flat.length; i += 2) out.push([flat[i], flat[i + 1]]); return out; });
    const len = (l) => l.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) : 0), 0);
    return lines.sort((a, b) => len(b) - len(a))[0];
  });
  // 줄을 따라 초속 12m로 3초마다 한 점.
  const onRail = [];
  { let need = 0; for (let i = 1; i < rail.length; i += 1) { const a = rail[i - 1], b = rail[i]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]); let u = need; while (u <= l) { onRail.push([a[0] + (b[0] - a[0]) * (u / l), a[1] + (b[1] - a[1]) * (u / l)]); u += 36; } need = u - l; } }
  check(onRail.length >= 8, `모노레일 줄에서 점 ${onRail.length}개를 얻었다(자료의 가장 긴 줄)`);
  clock += 120 * 1000; // 오래 끊겼다 이어진 것(다른 곳에서 다시 시작)
  for (const p of onRail.slice(0, 14)) { clock += 3000; await feed(page, p[0], p[1], 10, clock); await page.waitForTimeout(120); }
  await page.waitForTimeout(2800);
  const mono = await meAt(page);
  const d5 = await data(page);
  check(d5.me === 'ride' && d5.ride === '모노레일' && mono?.label === '모노레일 타는 중', `모노레일 줄 위(초속 12m): 「모노레일 타는 중」 (${d5.me} · ${d5.ride} · ${mono?.label})`);

  // ---- 6. 실내의 나쁜 값: 움직이는 척하지 않고 어림이라고 알린다. 부스 번호를 적으면 걸어서 맞춘다
  // 홀 안의 부스 하나를 골라 그 80m 옆에 서 있는 것으로 한다.
  await three(page, (th, m) => m.ensureFull());
  await page.waitForTimeout(1200);
  const booth = await three(page, (th, m) => { const of = (key, s) => ({ key, code: key.slice(key.indexOf('|') + 1), x: s.x, z: s.z, place: key.slice(0, key.indexOf('|')) }); const same = new Map(); for (const key of m.spots.keys()) { const c = key.slice(key.indexOf('|') + 1); same.set(c, (same.get(c) || 0) + 1); } for (const [key, s] of m.spots) { const b = of(key, s); if (/^LVCC_[NC]/.test(b.place) && /^\d+$/.test(b.code) && same.get(b.code) === 1) return b; } return of(...[...m.spots][0]); });
  const C = [booth.x + 80, booth.z + 20];
  clock += 120 * 1000;
  await move(page, [C[0], C[1] - 4.2], [0, 1], 1.4, 1); // 좋은 위치 하나로 그 자리에 선다
  await page.waitForTimeout(700);
  const stand = await meAt(page);
  const whereIn = await where(page);
  await move(page, C, [0, 0], 0, 8, { acc: 85, jitter: 45 });
  const roughA = await meAt(page);
  await page.waitForTimeout(400);
  const roughB = await meAt(page);
  const d6 = await data(page);
  check(d6.me === 'rough' && roughA?.rough === true && roughA.label === '어림', `실내(정확도 85m · 45m씩 흔들림 · 8번): 어림으로 보인다 (${d6.me} · ${roughA?.label})`);
  check(dist([roughA.x, roughA.z], [stand.x, stand.z]) < 0.01 && dist([roughB.x, roughB.z], [stand.x, stand.z]) < 0.01 && JSON.stringify(await where(page)) === JSON.stringify(whereIn), '실내의 나쁜 값으로는 「나」가 움직이지 않는다(자리도 그대로)');
  check((await page.locator('.map-follow p').innerText()).trim() === '안쪽은 어림 — 가까운 부스 번호를 적으면 맞춰요', '실내: 지도 위에 「안쪽은 어림 — 가까운 부스 번호를 적으면 맞춰요」라고 알린다');
  await t.shot(page, 'rough-390');
  const walks0 = Number((await data(page)).walked || 0);
  await page.locator('.map-follow button', { hasText: '부스 번호 적기' }).click();
  await page.waitForTimeout(500);
  check(await page.evaluate(() => document.activeElement?.getAttribute('aria-label')) === '가까운 부스 번호', '「부스 번호 적기」를 누르면 부스 번호 칸으로 간다');
  await page.locator('input[aria-describedby="map-where-note"]').fill(booth.code);
  await page.locator('input[aria-describedby="map-where-note"]').press('Enter');
  await menu(page, 'closed');
  await page.waitForTimeout(250);
  const going = await meAt(page);
  await page.waitForTimeout(3000);
  const fitted = await meAt(page);
  const w6 = await where(page);
  check(w6?.by === 'booth' && w6.code === booth.code, `부스 번호(${booth.code})를 적으면 그 부스로 맞춘다`);
  check(!!going && going.mode === 'walk' && dist([going.x, going.z], [booth.x, booth.z]) > 1 && dist([going.x, going.z], [stand.x, stand.z]) > 0.5, `부스 번호로 맞추면 앞 자리에서 걸어가는 모습으로 간다 (가는 중 ${going ? dist([going.x, going.z], [booth.x, booth.z]).toFixed(0) : '?'}m 남음 · ${going?.mode})`);
  check(dist([fitted.x, fitted.z], [booth.x, booth.z]) < 0.5 && Number((await data(page)).walked) === walks0 + 1 && !fitted.rough, '부스 번호로 맞춘 뒤 「나」가 그 부스에 서 있다(흐리지 않다)');

  // ---- 7. 끄기는 한 번: 지도 위의 끄기를 한 번 누르면 멈춘다
  const g6 = await geo(page);
  await page.locator('.map-follow button', { hasText: '끄기' }).last().click();
  await page.waitForTimeout(400);
  const g7 = await geo(page);
  const d7 = await data(page);
  check(g7.live === 0 && g7.cleared === g6.cleared + 1 && d7.follow === '0' && await page.locator('.map-follow').isHidden(), '끄기를 한 번 누르면 위치 지켜보기를 풀고 지도 위 줄이 사라진다');
  check((await meAt(page)) === null, '끄면 걷는 사람 모습이 사라진다(내 자리는 점으로 남는다)');
  const dots = await three(page, (th) => th.dotsOnScreen().filter((d) => d.tag === 'me').length);
  check(dots === 1, '끈 뒤에도 내 자리는 점으로 보인다');

  // ---- 8. 걸은 길: 폰에만 남고, 볼 수 있고, 지울 수 있다. 다른 기록은 지우지 않는다
  await page.evaluate(() => localStorage.setItem('ces2027.keep-test.v1', JSON.stringify({ note: '지우면 안 되는 기록' })));
  const keys0 = await page.evaluate(() => Object.keys(localStorage).filter((k) => k !== 'ces2027.trail.v1').sort().map((k) => `${k}=${localStorage.getItem(k).length}`));
  const tr = await trail(page);
  const days = Object.keys(tr?.days || {});
  const pts = days.reduce((n, k) => n + tr.days[k].length, 0);
  check(days.length >= 1 && pts >= 20, `걸은 길이 폰에 남았다 (${days.length}일 · 점 ${pts}개)`);
  await menu(page, 'full');
  await page.waitForTimeout(500);
  const sayTrail = await page.locator('.sheet-part', { hasText: '걸은 길' }).last().innerText();
  check(/걸은 길 \d[\d.,]*\s?(m|km)/.test(sayTrail) && /타고 간 길/.test(sayTrail) && /이 폰에만 있고 밖으로 보내지 않는다/.test(sayTrail), `「걸은 길」 칸에 걸은 거리 · 타고 간 거리와 폰에만 있다는 말이 보인다 (${sayTrail.split('\n').find((l) => /걸은 길 \d/.test(l))?.slice(0, 60)})`);
  const lines0 = await three(page, (th) => th.linesOnScreen().length);
  await page.getByRole('button', { name: /걸은 길 보기$/ }).click();
  await menu(page, 'closed');
  await page.waitForTimeout(1200);
  const lines1 = await three(page, (th) => th.linesOnScreen().length);
  check(lines1 > lines0, `「걸은 길 보기」를 누르면 지도에 지나온 길이 그려진다 (선 ${lines0} → ${lines1})`);
  await t.shot(page, 'trail-390');
  await menu(page, 'full');
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: '걸은 길 지우기' }).click();
  check(Object.keys((await trail(page))?.days || {}).length >= 1, '지우기를 한 번 누른 것으로는 지워지지 않는다(한 번 더 묻는다)');
  await page.getByRole('button', { name: '한 번 더 누르면 지운다' }).click();
  await page.waitForTimeout(300);
  const gone = await trail(page);
  check(Object.keys(gone?.days || {}).length === 0 && /걸은 길을 지웠다/.test(await page.locator('.sheet').innerText()), '한 번 더 누르면 걸은 길이 모두 지워진다');
  const keys1 = await page.evaluate(() => Object.keys(localStorage).filter((k) => k !== 'ces2027.trail.v1').sort().map((k) => `${k}=${localStorage.getItem(k).length}`));
  const others = keys0.filter((k) => !k.startsWith('ces2027.where.v1='));
  check(others.length === keys0.length - 1 && JSON.stringify(others) === JSON.stringify(keys1), `걸은 길을 지우면 마지막 위치도 같이 지워지고, 다른 기록(${others.length}가지)은 그대로다`);
  await menu(page, 'closed');
  check(sent.length === 0 && t.outside.length === 0, `위치 · 걸은 길을 밖으로 보내지 않는다 (GET이 아닌 요청 · 위치가 든 주소 ${sent.length} · 밖으로 나간 요청 ${t.outside.length})`);

  // ---- 9. 화면이 뒤로 가면 멈추고, 돌아오면 다시 잇는다
  await startFollow(page);
  clock += 120 * 1000;
  let D = await move(page, A, [1, 0], 1.4, 4);
  const g8 = await geo(page);
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange')); });
  const g9 = await geo(page);
  check(g9.live === 0 && g9.cleared === g8.cleared + 1, '화면이 뒤로 가면 위치 지켜보기를 푼다');
  check(Object.keys((await trail(page))?.days || {}).length >= 1, '화면이 뒤로 갈 때 걸은 길을 폰에 적어 둔다');
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: false }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(300);
  const g10 = await geo(page);
  check(g10.live === 1 && g10.watch === g9.watch + 1, '화면으로 돌아오면 다시 지켜본다');
  clock += 200 * 1000;
  D = [D[0] + 220, D[1]];
  await feed(page, D[0], D[1], 8, clock);
  await page.waitForTimeout(700);
  const back = await meAt(page);
  check(dist([back.x, back.z], D) < 1 && back.mode !== 'walk', '오래 끊겼다 이어지면 걷는 척하지 않고 새 자리에 바로 선다(가르기는 처음부터)');

  // ---- 10. 끊고 다시 열기(비행기 모드): 같은 화면이 뜨고, 따라가기 · 걸은 길이 그대로 된다
  await page.waitForFunction(() => !!navigator.serviceWorker?.controller);
  await page.waitForFunction(() => caches.keys().then((ks) => ks.length > 0));
  await page.waitForTimeout(1500);
  t.net.up = false;
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('.map-frame .map').waitFor();
  await page.waitForTimeout(1200);
  const off = await data(page);
  check(off.mode === '3d' && off.follow !== '1' && (await geo(page)).watch === 0, `인터넷 없이 다시 열어도 3D 지도가 뜨고, 따라가기는 꺼진 채다(누르기 전에는 묻지 않는다) (${off.mode})`);
  await startFollow(page);
  clock += 120 * 1000;
  let E = await move(page, A, [1, 0], 1.4, 14);
  await page.waitForTimeout(2800);
  const offMe = await meAt(page);
  check((await data(page)).me === 'walk' && offMe?.label === '걷는 중' && dist([offMe.x, offMe.z], E) < 1, '인터넷 없이도 「나」가 걷는다');
  await page.locator('.map-follow button', { hasText: '끄기' }).last().click();
  check(Object.values((await trail(page))?.days || {}).some((l) => l.length > 5), '인터넷 없이도 걸은 길이 폰에 남는다');
  t.net.up = true;

  // ---- 11. 권한 거부: 켜지지 않고, 부스 번호로 맞추라고 알린다
  const denied = await t.phone({ map: 'auto', init: GEO, initArg: true });
  watch(denied.page);
  await open(denied.page);
  await startFollow(denied.page);
  await denied.page.waitForTimeout(400);
  await menu(denied.page, 'full');
  await denied.page.waitForTimeout(400);
  const dn = await data(denied.page);
  check(dn.follow === '0' && await denied.page.getByRole('button', { name: '따라가기 켜기' }).count() === 1 && await denied.page.locator('.map-follow').isHidden(), '권한 거부: 따라가기가 켜지지 않는다(단추가 「켜기」로 돌아온다)');
  check(/위치를 못 쓴다\. 가까운 부스 번호를 적는다/.test(await denied.page.locator('#map-where-note').innerText()), '권한 거부: 「위치를 못 쓴다. 가까운 부스 번호를 적는다.」고 알린다');
  check((await meAt(denied.page)) === null && (await where(denied.page)) === null, '권한 거부: 「나」를 세우지 않고 자리도 적지 않는다');

  // 홀 안팎의 사실: 장소 카드에 공식 안내에서 읽은 것과 본 날이 보인다(자리는 모른다고 적는다).
  await three(denied.page, (th, m) => m.pickPlace(m.L.list.find((p) => p.k === 'LVCC_CP')));
  await denied.page.waitForTimeout(900);
  const cardText = await denied.page.locator('.sheet .card').innerText();
  check(/이 안팎에서/.test(cardText) && /더 가든/.test(cardText) && /Tech Express/.test(cardText) && /CES 공식 안내에서 읽었다 \(\d{4}-\d{2}-\d{2}\)/.test(cardText) && /자리는 모른다/.test(cardText), '센트럴 플라자 카드: 쉬는 곳 · 짐 · 타는 곳이 공식 안내에서 읽은 날과 함께 보이고, 자리는 모른다고 적혀 있다');
  await three(denied.page, (th, m) => m.pickPlace(m.L.list.find((p) => p.k === 'RW')));
  await denied.page.waitForTimeout(700);
  check(!/이 안팎에서/.test(await denied.page.locator('.sheet .card').innerText()), '읽은 사실이 없는 곳(호텔)의 카드에는 그 칸이 없다');

  // ---- 12. 움직임 줄이기를 켠 폰: 미끄러지지 않고 바로 옮긴다
  const calm = await t.phone({ map: 'auto', init: GEO, initArg: false, reducedMotion: 'reduce' });
  watch(calm.page);
  await open(calm.page);
  await startFollow(calm.page);
  clock += 120 * 1000;
  E = await move(calm.page, A, [1, 0], 1.4, 6);
  const calmMe = await meAt(calm.page);
  check(dist([calmMe.x, calmMe.z], E) < 0.01 && !(await data(calm.page)).walked, '"움직임 줄이기"를 켠 폰에서는 미끄러지지 않고 새 자리에 바로 선다');

  // ---- 13. 2D 지도: 같은 가르기, 점이 옮겨 간다
  const flat = await t.phone({ map: '2d', init: GEO, initArg: false });
  watch(flat.page);
  await open(flat.page);
  await startFollow(flat.page);
  clock += 120 * 1000;
  E = await move(flat.page, A, [1, 0], 1.4, 14);
  await flat.page.waitForTimeout(2800);
  const dot = await flat.page.evaluate(() => { const c = document.querySelector('#me-layer [data-me]'); return c ? [Number(c.getAttribute('cx')), Number(c.getAttribute('cy'))] : null; });
  const f2 = await data(flat.page);
  check(f2.me === 'walk' && !!dot && /걷는 중/.test(await flat.page.locator('.map-follow p').innerText()), `2D 지도에서도 「걷는 중」으로 가르고 내 점이 있다 (${f2.me})`);
  check(Number(f2.walked) >= 1, '2D 지도에서도 점이 옮겨 간다');
  // 2D에서 켠 채 3D로 바꿔도 「나」가 사람으로 선다.
  await flat.page.getByRole('button', { name: '3D 지도로 보기' }).click();
  await flat.page.locator('.map-frame canvas.map').waitFor();
  await flat.page.waitForTimeout(1500);
  const swapped = await meAt(flat.page);
  check(swapped?.mode === 'walk' && swapped.label === '걷는 중' && dist([swapped.x, swapped.z], E) < 1, `2D에서 따라가기를 켠 뒤 3D로 바꿔도 「나」가 걷는 사람으로 서 있다 (${swapped?.label})`);
  // 때가 틀린 위치(1996년)와 끈 뒤에 늦게 온 위치: 걸은 길의 날짜가 틀리지 않고, 끈 뒤에는 자리가 바뀌지 않는다.
  await flat.page.evaluate(([px, pz]) => { const g = document.querySelector('#view > .page').mapApi.places.geoRef; window.__late = [...window.__geo.watches.values()][0]; window.__late({ coords: { latitude: g.lat - pz / g.mz, longitude: g.lng + (px + 400) / g.mx, accuracy: 8 }, timestamp: 820454400000 }); }, E);
  await flat.page.waitForTimeout(400);
  await flat.page.locator('.map-follow button', { hasText: '끄기' }).last().click();
  const daysOld = Object.keys((await trail(flat.page))?.days || {});
  check(daysOld.length >= 1 && daysOld.every((k) => k >= '2026-12'), `때가 틀린 위치(1996년)를 받아도 걸은 길의 날짜는 오늘이다 (${daysOld.join(' ')})`);
  const whereOff = JSON.stringify(await where(flat.page));
  await flat.page.evaluate(([px, pz]) => { const g = document.querySelector('#view > .page').mapApi.places.geoRef; window.__late({ coords: { latitude: g.lat - pz / g.mz, longitude: g.lng + (px + 900) / g.mx, accuracy: 8 }, timestamp: Date.now() }); }, E);
  await flat.page.waitForTimeout(300);
  check(JSON.stringify(await where(flat.page)) === whereOff && (await data(flat.page)).follow === '0', '끈 뒤에 늦게 온 위치로는 자리를 바꾸지 않는다');

  // ---- 14. 1440 x 900(3D): 따라가기 줄 · 「나」
  const wide = await t.phone({ width: 1440, height: 900, map: 'auto', init: GEO, initArg: false });
  watch(wide.page);
  await open(wide.page);
  await startFollow(wide.page);
  clock += 120 * 1000;
  E = await move(wide.page, A, [1, 0], 1.4, 14);
  await wide.page.waitForTimeout(2800);
  const wideMe = await meAt(wide.page);
  check(wideMe?.label === '걷는 중' && await wide.page.locator('.map-follow').isVisible(), '1440 x 900에서도 「나」가 걷고 지도 위 줄이 보인다');
  const wideLabels = await three(wide.page, (th) => th.labelsOnScreen().labels);
  check(wideLabels.every((l) => l.size >= 14), `1440: 지도 글자는 모두 14px 이상이다 (${Math.min(...wideLabels.map((l) => l.size))}px)`);
  await t.shot(wide.page, 'walk-1440');

  // 대비: 지도 위 한 줄(글자색 / 판 색) · 「나」의 색과 땅 색.
  const tone = await page.evaluate(() => { const s = getComputedStyle(document.documentElement); const v = (n) => s.getPropertyValue(n).trim(); return { ink: v('--ink'), panel: v('--panel'), accent: v('--accent'), land: v('--m3-land'), road: v('--m3-road'), hall: v('--m3-hall') }; });
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const lum = (c) => { const [r, g, b] = c.map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const [hi, lo] = [lum(hex(a)), lum(hex(b))].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
  const textRatio = ratio(tone.ink, tone.panel);
  const figure = Math.min(ratio(tone.accent, tone.land), ratio(tone.accent, tone.road), ratio(tone.accent, tone.hall));
  t.info(`대비: 지도 위 한 줄 글자 ${textRatio.toFixed(2)}:1 · 「나」의 색과 바닥(땅 · 길 · 홀) 가장 낮은 것 ${figure.toFixed(2)}:1`);
  check(textRatio >= 4.5, `지도 위 한 줄의 글자 대비가 4.5:1 이상이다 (${textRatio.toFixed(2)}:1)`);
  check(figure >= 3, `「나」의 색과 바닥의 대비가 3:1 이상이다(글자가 아닌 그림의 기준, ${figure.toFixed(2)}:1)`);

  check(consoleErrors.length === 0, `콘솔 오류가 없다 (${consoleErrors.length}${consoleErrors.length ? `: ${consoleErrors[0]}` : ''})`);
});
