// 브라우저 시험: 걸은 길이 거짓을 말하지 않는다(R83, 리뷰에서 걸린 것).
//   1. 부스 번호로 맞춘 점은 걸은 거리에 들어가지 않는다. 따라가기를 켠 적이 없으면 거리도 길도 생기지 않는다. 부스로 맞춘 뒤 다시 걸으면 앞 점과 잇지 않는다.
//   2. 「걸은 길을 지웠다」 뒤에 길이 되살아나지 않는다(지도가 다시 그려질 때 · 다른 창에서 지웠을 때).
//   3. 7일이 지난 날의 길은 지도를 열 때 지운다. 며칠 남는지 화면에 적혀 있다.
//   4. 2D 지도에서도 손으로 끌면 보는 곳이 나에게 저절로 돌아오지 않는다.
//   5. 홀 자료를 받기 전에 적은 부스 번호도 자료를 받고 나서 찾는다.
// 위치는 꾸며서 넣는다(scripts/browser-walk.mjs와 같은 장치).
// 쓰는 법: node scripts/browser-trail.mjs <지은 dist 폴더> [--browser=chromium|webkit]  (틀: scripts/lib-browser.mjs)

import { run } from './lib-browser.mjs';

// 꾸민 위치 장치. window.__geo에 부른 수가 남는다.
const GEO = () => {
  window.__geo = { watches: new Map(), next: 0, watch: 0, once: 0, cleared: 0 };
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: {
    getCurrentPosition(_ok, bad) { window.__geo.once += 1; bad?.({ code: 2 }); },
    watchPosition(ok) { window.__geo.watch += 1; const id = ++window.__geo.next; window.__geo.watches.set(id, ok); return id; },
    clearWatch(id) { window.__geo.cleared += 1; window.__geo.watches.delete(id); },
  } });
};

await run({ title: 'trail', timeout: 25000 }, async (t) => {
  const URL = t.url;
  const check = t.check;
  const consoleErrors = [];
  const watch = (page) => page.on('console', (m) => { if (m.type() === 'error' && page.url().startsWith(URL) && !t.left(m.text()) && !/Failed to load resource/.test(m.text())) consoleErrors.push(m.text().slice(0, 160)); });
  const api = (page, fn, arg) => page.evaluate(([src, a]) => { const p = document.querySelector('#view > .page'); return new Function('t', 'm', 'a', `return (${src})(t, m, a)`)(p.three, p.mapApi, a); }, [fn.toString(), arg]);
  // 쪽을 새로 여는 것은 "새로 고침"이 아니라 "다시 들어오기"로 한다(새로 고침은 앱이 스스로 한 번 더 열 수 있다).
  const open = async (page, hash = '#/map') => { await page.goto('about:blank'); await page.goto(`${URL}${hash}`); await page.locator('.map-frame .map').waitFor(); await page.waitForTimeout(900); };
  const where = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('ces2027.where.v1') || 'null'));
  const trail = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('ces2027.trail.v1') || 'null'));
  const points = (tr) => Object.values(tr?.days || {}).reduce((n, l) => n + l.length, 0);
  const geo = (page) => page.evaluate(() => ({ watch: window.__geo.watch, once: window.__geo.once, live: window.__geo.watches.size }));
  const feed = (page, x, z, acc, time) => page.evaluate(([px, pz, a, tm]) => {
    const g = document.querySelector('#view > .page').mapApi.places.geoRef;
    for (const ok of [...window.__geo.watches.values()]) ok({ coords: { latitude: g.lat - pz / g.mz, longitude: g.lng + px / g.mx, accuracy: a }, timestamp: tm });
  }, [x, z, acc, time]);
  const menu = (page, size) => page.evaluate((s) => document.querySelector('#view > .page').mapApi.menu(s), size);
  const startFollow = async (page) => { await menu(page, 'full'); await page.waitForTimeout(500); await page.getByRole('button', { name: '따라가기 켜기' }).click(); await menu(page, 'closed'); await page.waitForTimeout(500); };
  // 「걸은 길」 칸의 한 줄과 거기 적힌 걸은 거리(m). 길이 없다고 하면 0.
  const say = (page) => page.locator('.me-part h3:has-text("걸은 길") + p').innerText();
  const meters = (text) => { const m = text.match(/걸은 길 ([\d.]+)(km|m)/); return m ? Number(m[1]) * (m[2] === 'km' ? 1000 : 1) : 0; };
  const spot = (page, key) => api(page, (th, m, k) => { const s = m.spots.get(k); return s ? [s.x, s.z] : null; }, key);
  const fit = async (page, code) => {
    await menu(page, 'full');
    await page.waitForTimeout(400);
    const box = page.locator('input[aria-describedby="map-where-note"]');
    await box.fill(code);
    await box.press('Enter');
    await page.waitForTimeout(3200); // 걸어가는 모습이 끝날 때까지(길어야 2.5초)
  };
  const clearTrail = async (page) => {
    await menu(page, 'full');
    await page.waitForTimeout(400);
    await page.getByRole('button', { name: '걸은 길 지우기' }).click();
    await page.getByRole('button', { name: '한 번 더 누르면 지운다' }).click();
    await page.waitForTimeout(200);
  };
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  // 시험의 시계: 10분 전부터 흐른다(꾸민 때가 지금보다 앞서지 않게).
  let clock = Date.now() - 600 * 1000;
  // from에서 dir 쪽으로 초속 speed로 n번, 3초마다 위치를 넣는다. 끝 자리를 돌려준다.
  const move = async (page, from, dir, speed, n, { acc = 8, every = 3, real = 110 } = {}) => {
    let at = from;
    for (let i = 0; i < n; i += 1) {
      clock += every * 1000;
      at = [at[0] + dir[0] * speed * every, at[1] + dir[1] * speed * every];
      await feed(page, at[0], at[1], acc, clock);
      await page.waitForTimeout(real);
    }
    return at;
  };

  // ---- 1-가. 따라가기를 켠 적이 없다: 부스 번호를 두 번 맞춰도 걸은 길이 생기지 않는다 (리뷰의 「다시 해 보는 법」 1번)
  const a = await t.phone({ map: 'auto', init: GEO });
  watch(a.page);
  await open(a.page);
  await api(a.page, (th, m) => Promise.all([m.ensureHall('LVCC_N'), m.ensureHall('LVCC_C')]));
  const N1 = await spot(a.page, 'LVCC_N|14731'), C1 = await spot(a.page, 'LVCC_C|21860');
  check(!!N1 && !!C1 && dist(N1, C1) > 100, `시험에 쓰는 부스 둘(14731 · 21860)이 자료에 있고 서로 멀다 (${N1 && C1 ? dist(N1, C1).toFixed(0) : '?'}m)`);
  await fit(a.page, '14731');
  await fit(a.page, '21860');
  const wa = await where(a.page), sa = await say(a.page), ga = await geo(a.page), ta = await trail(a.page);
  check(wa?.by === 'booth' && wa.code === '21860', '부스 번호 둘을 차례로 맞추면 뒤의 부스에 선다');
  check(ga.watch === 0 && points(ta) === 0 && /걸은 길이 아직 없다/.test(sa), `따라가기를 켠 적이 없으면 부스 번호를 두 번 맞춰도 걸은 길이 생기지 않는다 (남은 점 ${points(ta)}개 · "${sa.slice(0, 24)}")`);
  t.info(`1번(따라가기 안 켬, 14731 → 21860): 걸은 길 칸 "${sa}" · 남은 점 ${points(ta)}개 · 위치를 부른 수 ${ga.watch + ga.once}`);
  await a.context.close();

  // ---- 1-나. 따라가는 중: 부스로 맞춘 점은 걸은 거리에 안 들어가고, 그 뒤에 다시 걸으면 앞 점과 잇지 않는다 (그려진 줄을 재려고 2D로 연다)
  const b = await t.phone({ map: '2d', init: GEO });
  watch(b.page);
  await open(b.page);
  await api(b.page, (th, m) => Promise.all([m.ensureHall('LVCC_N'), m.ensureHall('LVCC_C')]));
  await startFollow(b.page);
  const B0 = [C1[0] + 70, C1[1] + 20];
  const B1 = await move(b.page, B0, [0, 1], 1.4, 15); // 63m를 걷는다
  await b.page.waitForTimeout(800);
  await move(b.page, B1, [0, 0], 0, 4, { acc: 90 }); // 실내처럼 나쁜 값
  await menu(b.page, 'full');
  await b.page.waitForTimeout(400);
  const say0 = await say(b.page), walked0 = meters(say0);
  await fit(b.page, '21860');
  await fit(b.page, '14731'); // 번호를 고쳐 적는다
  const say1 = await say(b.page), walked1 = meters(say1);
  check(walked0 >= 40 && walked0 <= 70, `63m를 걸으면 걸은 길이 그만큼이다 (${walked0}m)`);
  check(walked1 === walked0, `따라가는 중에 부스 번호를 두 번 맞춰도 걸은 거리가 늘지 않는다 (${walked0}m → ${walked1}m)`);
  // 맞춘 부스 옆에서 다시 걷는다(45초 안): 걸은 만큼만 늘고, 앞 점과 곧은 줄로 이어지지 않는다.
  clock += 10 * 1000;
  await move(b.page, [N1[0] + 6, N1[1]], [0, 1], 1.4, 15);
  await b.page.waitForTimeout(800);
  await menu(b.page, 'full');
  await b.page.waitForTimeout(400);
  const say2 = await say(b.page), walked2 = meters(say2);
  await b.page.getByRole('button', { name: /걸은 길 보기/ }).click();
  await b.page.waitForTimeout(600);
  // 그려진 걸은 길: 토막마다 가장 긴 마디(부스로 건너뛴 곳을 곧은 줄로 이었으면 100m가 넘는다).
  const longest = await b.page.evaluate(() => { let top = 0; for (const tr of document.querySelectorAll('#me-layer polyline.trail')) { const p = tr.getAttribute('points').trim().split(/\s+/).map((q) => q.split(',').map(Number)); for (let i = 1; i < p.length; i += 1) top = Math.max(top, Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); } return top; });
  const stored = points(await trail(b.page));
  const far = Math.round(dist(B1, [N1[0] + 6, N1[1]]));
  check(walked2 - walked1 >= 40 && walked2 - walked1 <= 75, `부스로 맞춘 뒤 다시 63m를 걸으면 그만큼만 는다 — 떨어진 ${far}m가 걸은 거리에 들어가지 않는다 (${walked1}m → ${walked2}m)`);
  check(longest > 5 && longest < 40, `그려진 걸은 길에 부스 사이를 곧게 이은 줄이 없다 (가장 긴 마디 ${longest.toFixed(0)}m)`);
  check(stored >= 6, `걸은 길은 폰에 남아 있다 (${stored}점)`);
  t.info(`1번(따라가는 중, 21860 → 14731로 고쳐 적음): 걸은 거리 ${walked0}m → ${walked1}m, 다시 걸은 뒤 ${walked2}m · 그려진 가장 긴 마디 ${longest.toFixed(0)}m`);
  await b.context.close();

  // ---- 2-가. 지운 길이 되살아나지 않는다: 따라가는 중에 주소가 지도 안에서 바뀐 뒤 지운다 (리뷰의 「다시 해 보는 법」 2번)
  const c = await t.phone({ map: 'auto', init: GEO });
  watch(c.page);
  await open(c.page);
  await startFollow(c.page);
  clock += 120 * 1000;
  const C9 = await move(c.page, [C1[0] + 60, C1[1] + 300], [1, 0], 1.4, 40); // 168m
  await c.page.waitForTimeout(600);
  await c.page.evaluate(() => { location.hash = '#/map/at/LVCC_W'; });
  await c.page.waitForTimeout(1500);
  const live = (await geo(c.page)).live;
  check(live === 0, `주소가 바뀌어 지도가 다시 그려지면 옛 지도의 위치 지켜보기를 바로 멈춘다 (살아 있는 지켜보기 ${live}개)`);
  const kept = points(await trail(c.page));
  await clearTrail(c.page);
  const wiped = points(await trail(c.page));
  clock += 3000;
  await feed(c.page, C9[0] + 5, C9[1], 8, clock); // 옛 지도가 듣고 있었다면 이 위치에서 옛 길을 다시 적는다
  await c.page.waitForTimeout(400);
  await open(c.page);
  await menu(c.page, 'full');
  await c.page.waitForTimeout(400);
  const back = points(await trail(c.page)), sc = await say(c.page);
  check(kept >= 12 && wiped === 0, `지도가 다시 그려져도 걸은 길은 남아 있고(${kept}점), 두 번 눌러 지우면 비어 있다(${wiped}점)`);
  check(back === 0 && /걸은 길이 아직 없다/.test(sc), `지운 뒤 위치가 하나 더 와도, 다시 열어도 길이 되살아나지 않는다 (되살아난 점 ${back}개 · "${sc.slice(0, 24)}")`);
  t.info(`2번(주소를 #/map/at/LVCC_W로 바꾼 뒤 지움): 살아 있는 옛 지켜보기 ${live}개 · 지우기 전 ${kept}점 · 지운 뒤 ${wiped}점 · 위치 하나 더 받고 다시 연 뒤 ${back}점 · "${sc.slice(0, 20)}"`);
  await c.context.close();

  // ---- 2-나. 다른 창에서 지웠다: 이 창이 멈추며 적을 때, 지우기 전의 길을 다시 적지 않는다
  const d = await t.phone({ map: 'auto', init: GEO });
  watch(d.page);
  await open(d.page);
  await startFollow(d.page);
  clock += 120 * 1000;
  await move(d.page, [C1[0] + 60, C1[1] + 300], [1, 0], 1.4, 20); // 84m: 여섯 점은 적고 나머지는 아직 안 적었다
  await d.page.waitForTimeout(600);
  const other = await d.context.newPage();
  watch(other);
  await open(other);
  const before = points(await trail(other));
  await clearTrail(other);
  await d.page.bringToFront();
  await d.page.locator('.map-follow button', { hasText: '끄기' }).click(); // 멈추면서 걸은 길을 적는다
  await d.page.waitForTimeout(300);
  const after = points(await trail(d.page));
  check(before >= 6 && after === 0, `다른 창에서 지운 뒤 이 창이 멈춰도 지우기 전의 길을 다시 적지 않는다 (지우기 전 ${before}점 → 멈춘 뒤 ${after}점)`);
  t.info(`2번(다른 창에서 지움): 지우기 전 ${before}점 → 이 창이 멈춘 뒤 ${after}점`);
  await d.context.close();

  // ---- 3. 7일이 지난 날은 지도를 열 때 지운다. 며칠 남는지 화면에 있다 (리뷰의 「다시 해 보는 법」 3번)
  const e = await t.phone({ map: 'auto', init: GEO });
  watch(e.page);
  await open(e.page);
  const days = await e.page.evaluate(() => {
    const key = (ago) => { const x = new Date(); x.setHours(12, 0, 0, 0); x.setDate(x.getDate() - ago); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
    const at = (ago) => Math.round(Date.now() / 1000) - ago * 86400;
    const day = (ago) => [[0, 0, at(ago), 1], [30, 0, at(ago) + 20, 1], [60, 0, at(ago) + 40, 1]];
    const out = { old: key(49), eight: key(8), seven: key(7), six: key(6) };
    localStorage.setItem('ces2027.trail.v1', JSON.stringify({ days: { [out.old]: day(49), [out.eight]: day(8), [out.seven]: day(7), [out.six]: day(6) } }));
    return out;
  });
  await open(e.page);
  await menu(e.page, 'full');
  await e.page.waitForTimeout(400);
  const left = Object.keys((await trail(e.page))?.days || {}).sort();
  const se = await say(e.page);
  check(left.join() === days.six, `지도를 열면 7일이 지난 날의 길(49일 전 · 8일 전 · 7일 전)은 지워지고 6일 전의 길만 남는다 (남은 날 ${left.length}개: ${left.join(' · ') || '없음'})`);
  check(/걸은 길 50m|걸은 길 60m/.test(se) && !/오늘/.test(se), `남은 날의 길은 그대로 보인다 ("${se.slice(0, 28)}")`);
  const keep = await e.page.evaluate(() => { const p = [...document.querySelectorAll('.me-part p')].find((x) => /7일/.test(x.textContent)); return p ? { text: p.textContent, size: parseFloat(getComputedStyle(p).fontSize) } : null; });
  check(!!keep && /7일/.test(keep.text) && keep.size >= 14, `걸은 길이 며칠 남는지 화면에 한 줄로 있다 ("${keep?.text || '없음'}" · ${keep?.size || 0}px)`);
  // 7주 전의 길만 있던 폰(리뷰가 본 것): 열면 걸은 길이 없다.
  await e.page.evaluate((k) => localStorage.setItem('ces2027.trail.v1', JSON.stringify({ days: { [k]: [[0, 0, 1, 1], [30, 0, 2, 1]] } })), days.old);
  await open(e.page);
  await menu(e.page, 'full');
  await e.page.waitForTimeout(400);
  const gone = await trail(e.page), sg = await say(e.page);
  check(points(gone) === 0 && /걸은 길이 아직 없다/.test(sg), `7주 전의 길만 있던 폰은 지도를 열면 걸은 길이 없다 (남은 점 ${points(gone)}개)`);
  t.info(`3번(49 · 8 · 7 · 6일 전의 길을 넣고 엶): 남은 날 ${left.join(' · ') || '없음'} · 화면의 한 줄 "${keep?.text || '없음'}"`);
  await e.context.close();

  // ---- 4. 2D 지도에서도 손으로 끌면 보는 곳이 나에게 돌아오지 않는다 (리뷰의 「다시 해 보는 법」 4번)
  const f = await t.phone({ map: '2d', init: GEO });
  watch(f.page);
  await open(f.page);
  await startFollow(f.page);
  clock += 120 * 1000;
  const view = (page) => api(page, (th, m) => [...m.view]);
  const dot = (page) => page.evaluate(() => { const x = document.querySelector('#me-layer [data-me]'); return x ? [Number(x.getAttribute('cx')), Number(x.getAttribute('cy'))] : null; });
  const mid = (v) => [(v[0] + v[2]) / 2, (v[1] + v[3]) / 2];
  let F = await move(f.page, [C1[0] + 60, C1[1] + 300], [1, 0], 1.4, 8);
  await f.page.waitForTimeout(2800);
  const v0 = await view(f.page), d0 = await dot(f.page);
  check(!!d0 && dist(mid(v0), d0) < 5, `2D: 따라가는 동안에는 내 자리가 지도 가운데에 있다 (가운데에서 ${d0 ? dist(mid(v0), d0).toFixed(1) : '?'})`);
  const box = await f.page.locator('.map-frame').boundingBox();
  await f.page.mouse.move(box.x + 200, box.y + 300);
  await f.page.mouse.down();
  await f.page.mouse.move(box.x + 110, box.y + 390, { steps: 6 });
  await f.page.waitForTimeout(400);
  await f.page.mouse.up();
  await f.page.waitForTimeout(1500);
  const v1 = await view(f.page);
  F = await move(f.page, F, [1, 0], 1.4, 8);
  await f.page.waitForTimeout(2800);
  const v2 = await view(f.page), d2 = await dot(f.page);
  check(dist(mid(v0), mid(v1)) > 20, '2D: 손으로 끌면 보는 곳이 옮겨진다');
  check(v1.every((n, i) => Math.abs(n - v2[i]) < 0.5) && dist(d2, d0) > 20, `2D: 손으로 끈 뒤에는 위치를 더 받아도 보는 곳이 그대로다 — 내 점만 옮겨 간다 (보는 곳이 옮겨진 거리 ${dist(mid(v1), mid(v2)).toFixed(1)} · 내 점 ${dist(d2, d0).toFixed(0)})`);
  // 「내 위치」 단추를 누르면 다시 따라온다.
  await f.page.getByRole('button', { name: '내 위치', exact: true }).click();
  F = await move(f.page, F, [1, 0], 1.4, 4);
  await f.page.waitForTimeout(2800);
  const v3 = await view(f.page), d3 = await dot(f.page);
  check(dist(mid(v3), d3) < 5, `2D: 「내 위치」를 누르면 다시 따라온다 (가운데에서 ${dist(mid(v3), d3).toFixed(1)})`);
  t.info(`4번(2D, 끈 뒤 위치 여덟 번): 보는 곳이 옮겨진 거리 ${dist(mid(v1), mid(v2)).toFixed(1)} · 내 점이 옮겨 간 거리 ${dist(d2, d0).toFixed(0)}`);
  await f.context.close();

  // ---- 5. 홀 자료를 받기 전에 적은 부스 번호: 자료를 받고 나서 찾는다
  const g = await t.phone({ map: 'auto', init: GEO });
  watch(g.page);
  await open(g.page);
  const had = await api(g.page, (th, m) => m.spots.has('LVCC_N|14731'));
  await fit(g.page, '14731');
  const wg = await where(g.page), note = await g.page.locator('#map-where-note').innerText();
  check(!had && wg?.by === 'booth' && wg.code === '14731' && !/찾지 못했다/.test(note), `지도를 열자마자(노스 홀 자료를 받기 전) 14731을 적어도 그 부스로 맞춘다 ("${note.slice(0, 30)}")`);
  await fit(g.page, '99999999');
  const note2 = await g.page.locator('#map-where-note').innerText();
  check(/찾지 못했다/.test(note2) && (await where(g.page))?.code === '14731', `없는 번호는 찾지 못했다고 하고 자리를 바꾸지 않는다 ("${note2.slice(0, 30)}")`);
  t.info(`홀 자료를 받기 전의 14731: "${note}"`);
  await g.context.close();

  check(consoleErrors.length === 0, `콘솔 오류 0 (${consoleErrors.length}개${consoleErrors.length ? `: ${consoleErrors.slice(0, 3).join(' | ')}` : ''})`);
});
