// Playwright CLI test for 지도 손짓(R74): 크롬의 터치(CDP Input.dispatchTouchEvent)로 손짓을 하나씩 하고 잰다.
// Run with: playwright-cli open about:blank
//           playwright-cli run-code "$(cat scripts/browser-mapfeel.mjs)"
// The app must be served from a stamped dist at http://127.0.0.1:47571/ (node scripts/serve-lan.mjs dist 47571 --local).
// 재는 것: 손끝과 잡은 땅의 어긋남(px) · 관성 · 벌리기의 가운데 점 · 돌리기(8도 · 북쪽 7도) · 기울이기 · 두 번 톡 · 한 손 확대 · 두 손가락 톡 · 톡 · 이어지는 손짓 · 끝에서 되돌아옴 · 2D ↔ 3D 이어짐 · 한 장면 시간.
// SOFT를 true로 두면 떨어져도 멈추지 않고 표만 낸다(고치기 전 판을 잴 때). SHOTS를 채우면 그림을 남긴다.
async (page) => {
  const URL = 'http://127.0.0.1:47571/';
  const SOFT = false;
  const SHOTS = '';
  const W = 390, H = 664;
  const rows = [];
  const round = (n, d = 1) => (Number.isFinite(n) ? Math.round(n * 10 ** d) / 10 ** d : n);
  const check = (id, ok, what, value) => { rows.push({ id, ok: !!ok, what, value }); if (!ok && !SOFT) throw new Error(`안 됨: ${id} ${what} (${JSON.stringify(value)})\n${JSON.stringify(rows, null, 1)}`); };
  const wait = (ms) => page.waitForTimeout(ms);
  // 손짓 하나: 멈춰도(SOFT일 때) 다음 손짓으로 간다. 손가락은 늘 뗀다.
  const step = async (id, fn) => { try { await fn(); } catch (e) { await touch('touchEnd', []).catch(() => {}); if (!SOFT) throw e; rows.push({ id, ok: false, what: '손짓을 끝까지 하지 못했다', value: String(e.message || e).slice(0, 160) }); } };
  const errors = [];
  page.on('pageerror', (e) => { if (page.url().startsWith(URL)) errors.push(String(e)); });
  const client = await page.context().newCDPSession(page);
  await client.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  const touch = (type, pts) => client.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id], i) => ({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, id: id || i + 1, radiusX: 8, radiusY: 8, force: 1 })) });
  // touchEnd에 점을 주면 그 손가락만 뗀다(비우면 모두 뗀다).
  const api = (fn, arg) => page.evaluate(([src, a]) => { const p = document.querySelector('#view > .page'); return new Function('m', 't', 'a', `return (${src})(m, t, a)`)(p.mapApi, p.three, a); }, [fn.toString(), arg]);

  // 지금 카메라: 땅 (x, z) → 화면 (clientX, clientY)의 식(M)과 크기(k) · 방향(rot, 도) · 기울기(tilt, 도). 2D는 SVG의 식, 3D는 cam에서 셈한다.
  const probe = () => page.evaluate(() => {
    const p = document.querySelector('#view > .page');
    const canvas = document.querySelector('canvas.map');
    if (canvas) {
      const c = p.three.cam, r = canvas.getBoundingClientRect();
      const k = Math.min(r.width, r.height) / c.span, sp = Math.sin(c.pitch), cos = Math.cos(c.yaw), sin = Math.sin(c.yaw);
      const ax = r.left + (r.width - c.right) / 2, ay = r.top + c.top + (r.height - c.top - c.bottom) / 2;
      const a = k * cos, cc = -k * sin, b = k * sp * sin, d = k * sp * cos;
      return { mode: '3d', M: [a, b, cc, d, ax - (a * c.cx + cc * c.cz), ay - (b * c.cx + d * c.cz)], k, rot: (c.yaw * 180) / Math.PI, tilt: 90 - (c.pitch * 180) / Math.PI, box: [r.left, r.top, r.right, r.bottom] };
    }
    const svg = document.querySelector('svg.map'), r = svg.getBoundingClientRect();
    const m = svg.querySelector('polygon[data-k]').getScreenCTM();
    return { mode: '2d', M: [m.a, m.b, m.c, m.d, m.e, m.f], k: Math.hypot(m.a, m.b), rot: (Math.atan2(m.b, m.a) * 180) / Math.PI, tilt: 0, box: [r.left, r.top, r.right, r.bottom] };
  });
  const toScreen = (pr, [x, z]) => [pr.M[0] * x + pr.M[2] * z + pr.M[4], pr.M[1] * x + pr.M[3] * z + pr.M[5]];
  const toWorld = (pr, [sx, sy]) => { const [a, b, c, d, e, f] = pr.M; const det = a * d - b * c; const u = sx - e, v = sy - f; return [(d * u - c * v) / det, (a * v - b * u) / det]; };
  const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  // 손가락을 댈 수 있는 자리(위 찾기 칸 · 아래 판 · 오른쪽 단추를 뺀 곳)의 가운데.
  const free = () => page.evaluate(() => {
    const map = document.querySelector('canvas.map') || document.querySelector('svg.map'); const r = map.getBoundingClientRect();
    const top = document.querySelector('.mapx-top').getBoundingClientRect().bottom + 12;
    const cover = [...document.querySelectorAll('.sheet:not([hidden]), .navbar:not([hidden])')].map((n) => n.getBoundingClientRect()).filter((b) => b.height > 0).map((b) => b.top);
    const bottom = Math.min(r.bottom, innerHeight - (document.querySelector('.tabs')?.offsetHeight || 0), ...cover) - 14;
    return { x: r.left + (r.width - 64) / 2, y: (top + bottom) / 2, top, bottom, left: r.left + 10, right: r.right - 70 };
  });
  const drag = async (from, to, { steps = 12, ms = 16, hold = 0, lift = true } = {}) => {
    await touch('touchStart', [from]);
    for (let i = 1; i <= steps; i++) { await wait(ms); await touch('touchMove', [[from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps]]); }
    if (hold) await wait(hold);
    if (lift) await touch('touchEnd', []);
  };
  const tap = async (at, ms = 40) => { await touch('touchStart', [at]); await wait(ms); await touch('touchEnd', []); };
  const two = async (a0, b0, a1, b1, { steps = 12, ms = 16, lift = true } = {}) => {
    await touch('touchStart', [a0]); await wait(8); await touch('touchStart', [a0, b0]);
    for (let i = 1; i <= steps; i++) { await wait(ms); const t = i / steps; await touch('touchMove', [[a0[0] + (a1[0] - a0[0]) * t, a0[1] + (a1[1] - a0[1]) * t], [b0[0] + (b1[0] - b0[0]) * t, b0[1] + (b1[1] - b0[1]) * t]]); }
    if (lift) { await touch('touchEnd', []); }
  };
  const around = (c, r, deg) => { const a = (deg * Math.PI) / 180; return [[c[0] - r * Math.cos(a), c[1] - r * Math.sin(a)], [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]]; };
  const sheetState = () => page.evaluate(() => { const s = document.querySelector('.sheet'); return { state: s?.dataset.state || 'closed', title: s?.querySelector('.sheet-body h2')?.innerText || '' }; });
  const closeCard = async () => { const s = await sheetState(); if (s.state !== 'closed') { await page.evaluate(() => document.querySelector('#view > .page').mapApi.sheet.close()); await wait(350); } };
  const hall = (k, padM = 40) => api((m, t, [key, pad]) => { const p = m.L.list.find((x) => x.k === key); const xs = p.world.map((q) => q[0]), zs = p.world.map((q) => q[1]); return [Math.min(...xs) - pad, Math.min(...zs) - pad, Math.max(...xs) + pad, Math.max(...zs) + pad]; }, [k, padM]);
  const look = async (box) => { await api((m, t, b) => { if (document.querySelector('canvas.map')) t.look(b); else m.fit(b); }, box); await wait(450); };
  const reset = async () => { await page.evaluate(() => window.scrollTo(0, 0)); await closeCard(); await api((m, t) => { if (t?.north) t.north(); m.north?.(); }); await wait(120); await look(await hall('LVCC_C', 60)); };
  const turn = (a, b) => { let d = (a - b) % 360; if (d > 180) d -= 360; if (d <= -180) d += 360; return d; };

  const open = async ({ interests = [], hash = '#/map', w = W, h = H } = {}) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(URL);
    await page.evaluate(async (list) => {
      // 담아 둔 옛 판이 끼어들지 않게 지운다.
      for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
      for (const k of await caches.keys()) await caches.delete(k);
      localStorage.setItem('ces2027.theme.v1', JSON.stringify('light'));
      localStorage.setItem('ces2027.text.v1', JSON.stringify(1));
      localStorage.setItem('ces2027.profile.v1', JSON.stringify({ nick: '시험', tag: 'stu', line: '', github: '', discord: '' }));
      localStorage.setItem('ces2027.interests.v1', JSON.stringify(list));
      localStorage.setItem('ces2027.mapHint.v1', JSON.stringify(1));
      localStorage.removeItem('ces2027.where.v1');
    }, interests);
    await page.goto('about:blank');
    await page.goto(`${URL}${hash}`);
    await page.locator('svg.map').waitFor();
    await wait(1500);
  };
  const to3d = async () => { await page.getByRole('button', { name: /3D 지도/ }).click(); await page.locator('canvas.map').waitFor(); await wait(900); };
  const to2d = async () => { await page.getByRole('button', { name: /2D 지도로/ }).click(); await page.locator('svg.map').waitFor(); await wait(600); };

  // ---------- 손짓 한 벌(2D와 3D에 똑같이 한다) ----------
  async function gestures(tag, limitPx) {
    const is3d = tag === '3D';
    let f, from, to, p0, p1, a, c, held, mid, end, before, after;
    // 1. 한 손가락 끌기: 잡은 땅이 손끝을 따라온다.
    await step(`${tag}-1`, async () => {
    await reset();
    f = await free();
    from = [f.x + 60, f.y - 30]; to = [f.x - 120, f.y + 40];
    p0 = await probe();
    const grabbed = toWorld(p0, from);
    await drag(from, to, { lift: false });
    await wait(60);
    p1 = await probe();
    const off = gap(toScreen(p1, grabbed), to);
    await wait(250);
    await touch('touchEnd', []);
    await wait(500);
    check(`${tag}-끌기`, off <= limitPx && Math.abs(turn(p1.rot, p0.rot)) < 0.5, `한 손가락으로 180px 끌면 잡은 땅이 손끝을 따라온다(어긋남 ${limitPx}px 안, 돌지 않는다)`, { 어긋남px: round(off), 돈각: round(turn(p1.rot, p0.rot)) });
    });
    // 2. 관성: 빠르게 끌다 떼면 미끄러지다 멈춘다. 느리게(멈췄다가) 떼면 안 미끄러진다. 다시 대면 바로 멈춘다.
    await step(`${tag}-2`, async () => {
    await reset(); f = await free();
    from = [f.x + 90, f.y]; to = [f.x - 90, f.y + 20];
    const center = [f.x, f.y];
    await drag(from, to, { steps: 8, ms: 12 });
    a = toWorld(await probe(), center);
    await wait(120);
    mid = await probe();
    await wait(900);
    end = await probe();
    const glide = gap(toScreen(end, a), center);
    const early = gap(toScreen(mid, a), center);
    await wait(300);
    const rest = gap(toScreen(await probe(), a), toScreen(end, a));
    check(`${tag}-관성`, glide >= 30 && early > 4 && early < glide && rest < 1, '빠르게 끌다 떼면 미끄러지다 멈춘다(뗀 뒤 30px 넘게 더 가고, 멈춘 뒤에는 안 움직인다)', { 뗀뒤간거리px: round(glide), '120ms때': round(early), 멈춘뒤: round(rest) });
    await reset(); f = await free();
    await drag([f.x + 90, f.y], [f.x - 90, f.y + 20], { steps: 8, ms: 12, hold: 220 });
    a = toWorld(await probe(), center);
    await wait(500);
    const slow = gap(toScreen(await probe(), a), center);
    check(`${tag}-느리게떼기`, slow < 1.5, '끌다가 멈춘 뒤(220ms) 떼면 미끄러지지 않는다', { 뗀뒤간거리px: round(slow) });
    await reset(); f = await free();
    await drag([f.x + 90, f.y], [f.x - 90, f.y + 20], { steps: 8, ms: 12 });
    await wait(60);
    await touch('touchStart', [center]);
    await wait(30);
    a = toWorld(await probe(), center);
    await wait(250);
    const caught = gap(toScreen(await probe(), a), center);
    await wait(300); // 톡으로 세지 않게 오래 누른다
    await touch('touchEnd', []);
    await wait(700);
    const opened = (await sheetState()).state;
    check(`${tag}-다시대면멈춤`, caught < 1.5 && opened === 'closed', '미끄러지는 중에 다시 대면 바로 멈춘다(그 손가락은 톡으로 세지 않는다)', { 댄뒤간거리px: round(caught), 카드: opened });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await reset(); f = await free();
    await drag([f.x + 90, f.y], [f.x - 90, f.y + 20], { steps: 8, ms: 12 });
    a = toWorld(await probe(), center);
    await wait(500);
    const calm = gap(toScreen(await probe(), a), center);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    check(`${tag}-움직임줄이기`, calm < 1.5, '"움직임 줄이기"를 켜면 미끄러지지 않는다', { 뗀뒤간거리px: round(calm) });
    });
    // 3. 두 손가락 벌리기: 가운데 점을 붙잡고 확대. 가운데는 화면 가운데가 아닌 곳에 둔다.
    await step(`${tag}-3`, async () => {
    await reset(); f = await free();
    c = [f.x - 50, f.y - 40];
    p0 = await probe();
    held = toWorld(p0, c);
    await two([c[0] - 40, c[1]], [c[0] + 40, c[1]], [c[0] - 100, c[1]], [c[0] + 100, c[1]], { lift: false });
    await wait(60);
    p1 = await probe();
    const pinchOff = gap(toScreen(p1, held), c);
    await wait(250);
    await touch('touchEnd', []);
    await wait(500);
    check(`${tag}-벌리기`, pinchOff <= 6 && p1.k / p0.k > 2.2 && p1.k / p0.k < 2.8 && Math.abs(turn(p1.rot, p0.rot)) < 0.5, '두 손가락을 2.5배 벌리면 가운데 점을 붙잡고 2.5배 커진다(가운데 어긋남 6px 안, 돌지 않는다)', { 가운데어긋남px: round(pinchOff), 배: round(p1.k / p0.k, 2), 돈각: round(turn(p1.rot, p0.rot)) });
    });
    // 4. 두 손가락 돌리기: 6도는 안 돈다, 30도면 돈다(8도 뒤부터), 북쪽 7도 안에서 떼면 북쪽에 붙는다.
    await step(`${tag}-4`, async () => {
    await reset(); f = await free();
    c = [f.x - 20, f.y];
    p0 = await probe();
    await two(...around(c, 70, 0), ...around(c, 70, 6), { lift: false });
    await wait(60);
    const small = turn((await probe()).rot, p0.rot);
    await touch('touchEnd', []);
    await wait(400);
    held = toWorld(await probe(), c);
    await two(...around(c, 70, 0), ...around(c, 70, 30), { lift: false, steps: 16 });
    await wait(60);
    p1 = await probe();
    const big = turn(p1.rot, p0.rot);
    const rotOff = gap(toScreen(p1, held), c);
    await wait(250);
    await touch('touchEnd', []);
    await wait(500);
    const kept = turn((await probe()).rot, p0.rot);
    check(`${tag}-돌리기`, Math.abs(small) < 0.5 && big > 18 && big < 26 && rotOff <= 6 && Math.abs(kept - big) < 1, '두 손가락을 6도 돌리면 안 돌고, 30도 돌리면 8도 뒤부터 돈다(22도쯤). 가운데 점은 그대로(6px 안)이고 떼도 그 방향이다', { '6도': round(small), '30도': round(big), 가운데어긋남px: round(rotOff), 뗀뒤: round(kept) });
    // 22도에서 반대로 27도 돌려(8도 뒤부터 19도) 북쪽에서 3도쯤 남기고 뗀다 → 북쪽에 붙는다.
    await two(...around(c, 70, 0), ...around(c, 70, -27), { steps: 16 });
    await wait(600);
    const snapped = turn((await probe()).rot, p0.rot);
    check(`${tag}-북쪽붙기`, Math.abs(snapped) < 0.3, '북쪽 7도 안에서 떼면 북쪽에 붙는다', { 뗀뒤각: round(snapped, 2) });
    });
    // 5. 두 번 톡: 그 자리를 붙잡고 한 단계(두 배) 확대, 부드럽게. 카드는 열리지 않는다.
    await step(`${tag}-5`, async () => {
    await reset(); f = await free();
    c = [f.x - 60, f.y + 30];
    p0 = await probe();
    held = toWorld(p0, c);
    await tap(c); await wait(90); await tap(c);
    await wait(110);
    const midK = (await probe()).k / p0.k;
    await wait(700);
    p1 = await probe();
    const dtOff = gap(toScreen(p1, held), c);
    const dtCard = (await sheetState()).state;
    check(`${tag}-두번톡`, p1.k / p0.k > 1.9 && p1.k / p0.k < 2.1 && dtOff <= 6 && midK > 1.03 && midK < 1.98 && dtCard === 'closed', '두 번 톡하면 그 자리를 붙잡고 두 배로 부드럽게 커진다(카드는 안 열린다)', { 배: round(p1.k / p0.k, 2), 가는중: round(midK, 2), 어긋남px: round(dtOff), 카드: dtCard });
    });
    // 6. 두 번 톡하고 누른 채 위아래로: 한 손으로 확대 · 축소.
    await step(`${tag}-6`, async () => {
    await reset(); f = await free();
    c = [f.x, f.y - 20];
    p0 = await probe();
    held = toWorld(p0, c);
    await tap(c); await wait(90);
    await drag(c, [c[0], c[1] + 110], { lift: false });
    await wait(60);
    p1 = await probe();
    const oneIn = p1.k / p0.k;
    const oneOff = gap(toScreen(p1, held), c);
    await drag([c[0], c[1] + 110], [c[0], c[1] - 55], { lift: false }).catch(() => {});
    await touch('touchMove', [[c[0], c[1] - 55]]);
    await wait(60);
    const oneOut = (await probe()).k / p0.k;
    await wait(250);
    await touch('touchEnd', []);
    await wait(500);
    check(`${tag}-한손확대`, oneIn > 1.8 && oneIn < 2.2 && oneOff <= 6 && oneOut < 0.85 && oneOut > 0.6, '두 번 톡하고 누른 채 110px 내리면 두 배, 처음보다 55px 올리면 0.7배(처음 댄 자리는 그대로)', { 내림: round(oneIn, 2), 올림: round(oneOut, 2), 어긋남px: round(oneOff) });
    });
    // 7. 두 손가락으로 톡: 한 단계(반) 축소.
    await step(`${tag}-7`, async () => {
    await reset(); f = await free();
    p0 = await probe();
    await touch('touchStart', [[f.x - 40, f.y]]); await wait(10); await touch('touchStart', [[f.x - 40, f.y], [f.x + 40, f.y]]); await wait(60); await touch('touchEnd', []);
    await wait(700);
    p1 = await probe();
    check(`${tag}-두손가락톡`, p1.k / p0.k > 0.45 && p1.k / p0.k < 0.55, '두 손가락으로 톡하면 반으로 작아진다', { 배: round(p1.k / p0.k, 2) });
    });
    // 8. 이어지는 손짓: 한 손가락으로 끌다가 둘째 손가락을 대도 튀지 않고 벌리기로, 하나를 떼도 튀지 않고 다시 끌기로.
    await step(`${tag}-8`, async () => {
    await reset(); f = await free();
    const s0 = [f.x + 40, f.y + 20], s1 = [f.x - 20, f.y + 20];
    await drag(s0, s1, { lift: false, steps: 6 });
    await wait(50);
    before = await probe();
    const b0 = [f.x - 100, f.y - 40];
    await touch('touchStart', [s1, b0]);
    await wait(50);
    after = await probe();
    const jumpIn = gap(toScreen(after, toWorld(before, s1)), s1) + Math.abs(after.k / before.k - 1) * 100;
    for (let i = 1; i <= 8; i++) { await wait(16); await touch('touchMove', [[s1[0] + i * 5, s1[1]], [b0[0] - i * 5, b0[1]]]); }
    await wait(50);
    const grew = (await probe()).k / before.k;
    before = await probe();
    const rest1 = [s1[0] + 40, s1[1]];
    await touch('touchEnd', [[b0[0] - 40, b0[1], 2]]); // 둘째 손가락만 뗀다
    await wait(50);
    after = await probe();
    const jumpOut = gap(toScreen(after, toWorld(before, rest1)), rest1);
    const grab2 = toWorld(after, rest1);
    const rest2 = [rest1[0] - 60, rest1[1] + 30];
    for (let i = 1; i <= 6; i++) { await wait(16); await touch('touchMove', [[rest1[0] - i * 10, rest1[1] + i * 5]]); }
    await wait(60);
    const follow = gap(toScreen(await probe(), grab2), rest2);
    await wait(250);
    await touch('touchEnd', []);
    await wait(500);
    check(`${tag}-이어짐`, jumpIn < 2 && grew > 1.2 && jumpOut < 2 && follow <= limitPx, '끌다가 둘째 손가락을 대면 튀지 않고 벌리기가 되고, 하나를 떼면 튀지 않고 다시 끌기가 된다', { 댈때튐px: round(jumpIn), 벌린배: round(grew, 2), 뗄때튐px: round(jumpOut), 다시끌기어긋남px: round(follow) });
    });
    // 9. 지도 끝: 멀리 끌어도 지도를 잃지 않는다. 끝에서 조금 더 당겨졌다가 손을 떼면 되돌아온다.
    await step(`${tag}-9`, async () => {
    await reset(); f = await free();
    const whole = await api((m) => (!document.querySelector('canvas.map') && m.bounds) || m.pad(m.L.box, 120));
    await look(await api((m) => m.pad(m.L.box, 120)));
    f = await free();
    const lost = (pr) => { const mid2 = toWorld(pr, [f.x, f.y]); return Math.max(whole[0] - mid2[0], mid2[0] - whole[2], whole[1] - mid2[1], mid2[1] - whole[3], 0) * pr.k; };
    let pulled = 0;
    for (let n = 0; n < 9; n++) { await drag([f.left + 10, f.y], [f.right - 10, f.y + 30], { steps: 6, ms: 10, lift: false }); await wait(40); pulled = Math.max(pulled, lost(await probe())); await wait(240); await touch('touchEnd', []); await wait(420); }
    const back = lost(await probe());
    check(`${tag}-지도끝`, back <= 420 && pulled - back >= 8 && pulled - back <= 140, '오른쪽으로 아홉 번 크게 끌어도 지도가 화면을 벗어나지 않는다(끝에서 조금 더 당겨졌다가 되돌아온다)', { 끌때넘은px: round(pulled), 뗀뒤넘은px: round(back) });
    });
    // 10. 톡: 9px 흔들려도 고르기, 14px 움직이면 끌기(고르지 않는다).
    await step(`${tag}-10`, async () => {
    await reset();
    // 2D는 홀 단계(홀을 누르면 홀이 골라진다), 3D는 지붕이 덮인 멀리 보기에서 홀을 누른다.
    const tapView = is3d ? await api((m) => m.pad(m.L.box, 120)) : await hall('LVCC_W', 220);
    await look(tapView);
    f = await free();
    const spot = await page.evaluate(([is3, fr]) => {
      const p = document.querySelector('#view > .page');
      for (let y = fr.top + 30; y < fr.bottom - 30; y += 6) for (let x = fr.left + 20; x < fr.right - 20; x += 6) {
        if (is3) { const r = document.querySelector('canvas.map').getBoundingClientRect(); const hit = p.three.whatAt(x - r.left, y - r.top); if (hit.kind === 'place' && p.mapApi.L.list.find((q) => q.k === hit.name)?.kind === 'hall' && [[-6, 0], [18, 0], [0, -6], [0, 6]].every(([dx, dy]) => p.three.whatAt(x - r.left + dx, y - r.top + dy).name === hit.name)) return { x, y, k: hit.name }; }
        else { const el = document.elementFromPoint(x, y); const k = el?.dataset?.k; if (k && p.mapApi.L.list.find((q) => q.k === k)?.kind === 'hall' && [[-6, 0], [18, 0], [0, -6], [0, 6]].every(([dx, dy]) => document.elementFromPoint(x + dx, y + dy) === el)) return { x, y, k }; }
      }
      return null;
    }, [is3d, f]);
    await touch('touchStart', [[spot.x, spot.y]]); await wait(30); await touch('touchMove', [[spot.x + 9, spot.y]]); await wait(30); await touch('touchEnd', []);
    await wait(900);
    const tapped = await sheetState();
    await closeCard();
    await look(tapView);
    await touch('touchStart', [[spot.x, spot.y]]); await wait(30); await touch('touchMove', [[spot.x + 7, spot.y]]); await wait(20); await touch('touchMove', [[spot.x + 14, spot.y]]); await wait(30); await wait(220); await touch('touchEnd', []);
    await wait(900);
    const dragged = await sheetState();
    check(`${tag}-톡`, tapped.state !== 'closed' && !!tapped.title && dragged.state === 'closed', '9px 흔들린 톡은 홀을 고르고, 14px 움직이면 끌기라 고르지 않는다', { 톡: `${tapped.state} ${tapped.title}`, 끌기: dragged.state });
    await closeCard();
    });
  }

  // 움직이는 동안 한 장면: CPU 4배 느리게 · 360px에서 끌면서(홀 · 부스 단계) rAF 간격과 그리는 시간을 잰다.
  async function frames(tag) {
    await reset();
    await look(await hall('LVCC_C', -40));
    const f = await free();
    await page.evaluate(() => { window.__gaps = []; let last = 0; const step = (now) => { if (last) window.__gaps.push(now - last); last = now; window.__raf = requestAnimationFrame(step); }; window.__raf = requestAnimationFrame(step); });
    await client.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const draws = [];
    await touch('touchStart', [[f.x + 80, f.y]]);
    for (let i = 1; i <= 70; i++) { await wait(14); await touch('touchMove', [[f.x + 80 - Math.sin(i / 11) * 110, f.y + Math.sin(i / 7) * 60]]); if (tag === '3D') draws.push(Number(await page.evaluate(() => document.querySelector('canvas.map').dataset.ms))); }
    await wait(120);
    await touch('touchEnd', []);
    await client.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    const gaps = await page.evaluate(() => { cancelAnimationFrame(window.__raf); return window.__gaps; });
    await wait(600);
    const sorted = [...gaps].sort((x, y) => x - y);
    const med = sorted[Math.floor(sorted.length / 2)], p95 = sorted[Math.floor(sorted.length * 0.95)];
    const dsort = draws.filter(Number.isFinite).sort((x, y) => x - y);
    return { 프레임수: gaps.length, 가운데ms: round(med), p95ms: round(p95), 가장긴ms: round(sorted[sorted.length - 1]), ...(dsort.length ? { 그리기가운데ms: round(dsort[Math.floor(dsort.length / 2)]), 그리기p95ms: round(dsort[Math.floor(dsort.length * 0.95)]) } : {}) };
  }

  // ---------- 2D ----------
  await open();
  await gestures('2D', 2);

  let f, p0, p1, c;
  // ---------- 3D ----------
  await to3d();
  await gestures('3D', 6);
  // 기울이기: 두 손가락을 나란히 올리면 눕고(60도까지), 내리면 선다(0도 = 위에서 본 모습).
  await step('3D-기울이기', async () => {
  await reset();
  f = await free();
  p0 = await probe();
  await two([f.x - 35, f.y + 60], [f.x + 35, f.y + 60], [f.x - 35, f.y - 20], [f.x + 35, f.y - 20], { lift: false });
  await wait(60);
  p1 = await probe();
  const up80 = p1.tilt - p0.tilt;
  const kSame = p1.k / p0.k;
  await touch('touchEnd', []); await wait(300);
  for (let n = 0; n < 2; n++) { await two([f.x - 35, f.y + 80], [f.x + 35, f.y + 80], [f.x - 35, f.y - 60], [f.x + 35, f.y - 60]); await wait(300); }
  const most = (await probe()).tilt;
  for (let n = 0; n < 3; n++) { await two([f.x - 35, f.y - 60], [f.x + 35, f.y - 60], [f.x - 35, f.y + 80], [f.x + 35, f.y + 80]); await wait(300); }
  const least = (await probe()).tilt;
  check('3D-기울이기', up80 > 15 && Math.abs(kSame - 1) < 0.03 && most > 58 && most <= 60.5 && least >= -0.5 && least < 1, '두 손가락을 나란히 올리면 기울고(크기는 그대로), 60도에서 멈추고, 내리면 0도(위에서 본 모습)까지 선다', { '80px올림': round(up80), 크기: round(kSame, 3), 가장눕힘: round(most), 가장세움: round(least) });
  });

  // ---------- 2D ↔ 3D: 보던 곳 · 크기 · 방향이 이어진다 ----------
  await step('2D↔3D', async () => {
  await reset();
  await to2d();
  await reset();
  f = await free();
  c = [f.x, f.y];
  await two(...around(c, 70, 0), ...around(c, 70, 40), { steps: 16 });
  await wait(500);
  await drag([f.x + 40, f.y], [f.x - 30, f.y + 50], { hold: 250 });
  await wait(400);
  p0 = await probe();
  const seen = toWorld(p0, c);
  await to3d();
  await wait(700);
  p1 = await probe();
  const f3 = await free();
  const into = { 곳px: round(gap(toScreen(p1, seen), [f3.x, f3.y])), 크기: round(p1.k / p0.k, 3), 방향: round(turn(p1.rot, p0.rot), 1) };
  await to2d();
  await wait(500);
  const p2 = await probe();
  const f2 = await free();
  const outof = { 곳px: round(gap(toScreen(p2, seen), [f2.x, f2.y])), 크기: round(p2.k / p1.k, 3), 방향: round(turn(p2.rot, p1.rot), 1) };
  check('2D↔3D-이어짐', Math.abs(p0.rot) > 20 && into.곳px <= 40 && Math.abs(into.크기 - 1) < 0.03 && Math.abs(into.방향) < 1 && outof.곳px <= 40 && Math.abs(outof.크기 - 1) < 0.03 && Math.abs(outof.방향) < 1, '돌리고 옮긴 2D에서 3D로, 다시 2D로 바꿔도 보던 곳 · 크기 · 방향이 이어진다', { '2D방향': round(p0.rot), '2D→3D': into, '3D→2D': outof });
  });

  // ---------- 길 안내를 켠 채 · 관심 스무 곳을 담은 채 · 인터넷이 없는 채 ----------
  const twenty = await page.evaluate(async () => { const d = await (await fetch('data/exhibitors.json')).json(); return d.ex.filter((x) => /^\d+@LVCC_[CN]$/.test(x[7][0] || '')).slice(0, 20).map((r, i) => ({ id: r[0], day: 1 + (i % 2) })); });
  await open({ interests: twenty });
  await page.waitForFunction(() => document.querySelectorAll('svg.map [data-pin]').length >= 20, null, { timeout: 15000 });
  const quick = async (tag) => {
    await reset();
    const fr = await free();
    const a0 = await probe();
    const from = [fr.x + 50, fr.y], to = [fr.x - 70, fr.y + 30];
    const grabbed = toWorld(a0, from);
    await drag(from, to, { lift: false });
    await wait(60);
    const off = gap(toScreen(await probe(), grabbed), to);
    await wait(250); await touch('touchEnd', []); await wait(400);
    const b0 = await probe();
    const cc = [fr.x - 30, fr.y - 20];
    const held = toWorld(b0, cc);
    await two([cc[0] - 40, cc[1]], [cc[0] + 40, cc[1]], [cc[0] - 80, cc[1]], [cc[0] + 80, cc[1]], { lift: false });
    await wait(60);
    const b1 = await probe();
    const pinch = gap(toScreen(b1, held), cc);
    await wait(250); await touch('touchEnd', []); await wait(400);
    check(tag, off <= 6 && pinch <= 6 && b1.k / b0.k > 1.8, '끌기 · 벌리기가 같은 값으로 된다', { 끌기어긋남px: round(off), 벌리기어긋남px: round(pinch), 배: round(b1.k / b0.k, 2) });
  };
  await step('관심스무곳', () => quick('관심스무곳-2D'));
  await step('길안내 · 인터넷없이', async () => {
  await api((m, t, id) => m.startNav(m.rows.get(id), (() => { const b = m.rows.get(id)[7][0]; const at = b.lastIndexOf('@'); return `${b.slice(at + 1)}|${b.slice(0, at)}`; })()), twenty[0].id);
  await wait(900);
  check('길안내-켜짐', await api((m) => !!m.nav), '길 안내를 켰다', await api((m) => m.nav?.name || null));
  await quick('길안내중-2D');
  await to3d();
  await quick('길안내중-3D');
  await api((m) => m.endNav());
  await to2d();
  await page.context().setOffline(true);
  await quick('인터넷없이-2D');
  await to3d();
  await quick('인터넷없이-3D');
  await page.context().setOffline(false);
  });
  await page.context().setOffline(false);

  // ---------- 한 장면 시간(360px · CPU 4배 느리게) ----------
  await step('한장면', async () => {
  await open({ w: 360, h: 740, interests: twenty });
  const t2 = await frames('2D');
  check('2D-한장면', t2.가운데ms <= 17.5, '360px · CPU 4배 느리게: 2D를 끄는 동안 한 장면이 16ms 안(가운데 값. 화면이 60Hz라 16.7ms가 가장 빠르다)', t2);
  await to3d();
  const t3 = await frames('3D');
  check('3D-한장면', t3.그리기가운데ms <= 20, '360px · CPU 4배 느리게: 3D를 끄는 동안 한 장면을 그리는 시간이 20ms 안(가운데 값)', t3);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}mapfeel-3d.png` });
  });

  check('오류없음', errors.length === 0, `화면 오류 없음 (${errors.length}건${errors.length ? `: ${errors[0]}` : ''})`, errors.slice(0, 3));
  await client.send('Emulation.setTouchEmulationEnabled', { enabled: false });
  return JSON.stringify(rows, null, 1);
}
