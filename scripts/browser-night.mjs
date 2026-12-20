// 앱을 켠 채 밤을 넘겨도 「오늘」이 오늘인지 본다 (R83, 날 고르기 리뷰의 남은 약점 나). 크롬 · WebKit 둘 다.
//   1. 따라가기를 켠 채 걷다가 화면이 뒤로 가고(잠), 다음 날 아침 화면으로 돌아온다. 움직이지 않아도 어제 길은 「오늘」이 아니라 날짜로 불린다.
//      그때 지도 자리 · 배율 · 쪽 · 판 · 그려진 길 · 폰에 적힌 길은 그대로다. 그 뒤에 걸으면 새 날의 길이 「오늘」이 된다.
//   2. 화면을 켜 둔 채 자정을 넘긴다(돌아오는 일도, 움직임도 없다). 3D 지도에서 본다.
//   3. 자정을 넘겼는데 아직 「오늘」이라고 적혀 있는 칩을 누른 것은 새 날을 따라가는 것이다(어제에 묶이지 않는다).
//   4. 사람이 눌러 고른 지난 날은 밤을 넘기고 걸어도 그대로다.
//   5. 쪽이 통째로 되살아날 때(pageshow) · 창이 다시 앞에 올 때(focus)에도 날짜를 다시 본다.
//   6. 밖으로 나가는 요청이 없고, 앱 주소로 가는 요청에도 좌표가 없다.
// 위치와 날짜는 꾸며서 넣는다(scripts/browser-traildays.mjs와 같은 장치). 시험의 길은 지어낸 것이다.
// 쓰는 법: node scripts/browser-night.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<그림 폴더>]  (틀: scripts/lib-browser.mjs)

import { run } from './lib-browser.mjs';

const GEO = () => {
  window.__geo = { watches: new Map(), next: 0, watch: 0, once: 0, cleared: 0 };
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: {
    getCurrentPosition(_ok, bad) { window.__geo.once += 1; bad?.({ code: 2 }); },
    watchPosition(ok) { window.__geo.watch += 1; const id = ++window.__geo.next; window.__geo.watches.set(id, ok); return id; },
    clearWatch(id) { window.__geo.cleared += 1; window.__geo.watches.delete(id); },
  } });
};
// 폰의 날짜를 옮기는 장치: localStorage의 test.shift(ms)만큼 Date가 앞선다. 쪽이 열린 채로도 옮길 수 있다(window.__shift).
const SHIFT = () => {
  let off = 0;
  try { off = Number(localStorage.getItem('test.shift')) || 0; } catch { /* 빈 쪽에는 저장소가 없다 */ }
  window.__shift = off;
  const Real = Date;
  window.Date = class extends Real {
    constructor(...a) { if (a.length) super(...a); else super(Real.now() + window.__shift); }
    static now() { return Real.now() + window.__shift; }
  };
};
const TZ = 'America/Los_Angeles'; // 라스베이거스와 같은 시간대
const HOUR = 3600000;

await run({ title: 'night', timeout: 25000 }, async (t) => {
  const URL = t.url;
  const check = t.check;
  const sent = []; // 앱이 보낸 요청(주소 + 실어 보낸 글)
  const watch = (phone) => phone.context.on('request', (r) => sent.push(`${r.method()} ${r.url()} ${r.postData() || ''}`));
  const api = (page, fn, arg) => page.evaluate(([src, a]) => { const p = document.querySelector('#view > .page'); return new Function('t', 'm', 'a', `return (${src})(t, m, a)`)(p.three, p.mapApi, a); }, [fn.toString(), arg]);
  const open = async (page, hash = '#/map') => {
    for (let i = 0; ; i += 1) {
      try { await page.goto('about:blank'); await page.goto(`${URL}${hash}`); break; } catch (e) { if (i >= 2) throw e; await page.waitForTimeout(600); }
    }
    await page.locator('.map-frame .map, .map-frame canvas').first().waitFor();
    await page.waitForTimeout(900);
  };
  const raw = (page) => page.evaluate(() => localStorage.getItem('ces2027.trail.v1'));
  const fed = []; // 넣은 위치(위도 · 경도): 요청에 섞여 나갔는지 볼 때 쓴다
  const feed = async (page, x, z, acc, time) => fed.push(await page.evaluate(([px, pz, a, tm]) => {
    const g = document.querySelector('#view > .page').mapApi.places.geoRef;
    const at = { latitude: g.lat - pz / g.mz, longitude: g.lng + px / g.mx };
    for (const ok of [...window.__geo.watches.values()]) ok({ coords: { ...at, accuracy: a }, timestamp: tm });
    return [at.latitude, at.longitude];
  }, [x, z, acc, time]));
  const menu = async (page, size) => { await page.evaluate((s) => document.querySelector('#view > .page').mapApi.menu(s), size); await page.waitForTimeout(450); };
  const startFollow = async (page) => { await menu(page, 'full'); await page.getByRole('button', { name: '따라가기 켜기' }).click(); await menu(page, 'closed'); };
  const say = (page) => page.locator('.me-part h3:has-text("걸은 길") + p').innerText();
  const far = (text) => (text.match(/걸은 길 ([\d.]+(?:km|m))/) || [])[1] || '';
  const spot = (page, key) => api(page, (th, m, k) => { const s = m.spots.get(k); return s ? [s.x, s.z] : null; }, key);
  // 날 칩: 칩마다 [날, 적힌 이름, 화면 읽기가 읽는 이름, 눌림]
  const chips = (page) => page.evaluate(() => {
    const row = document.querySelector('.me-part .trail-days');
    if (!row || row.hidden) return [];
    return [...row.querySelectorAll('button')].map((b) => ({ day: b.dataset.day, name: b.querySelector('.dc-day')?.textContent, label: b.getAttribute('aria-label'), on: b.getAttribute('aria-pressed') === 'true' }));
  });
  const names = (list) => list.map((c) => `${c.name}${c.on ? '*' : ''}`).join(' ') || '없음';
  const pick = async (page, day) => { await page.locator(`.me-part .trail-days button[data-day="${day}"]`).click(); await page.waitForTimeout(350); };
  const button = (page) => page.locator('.me-part .actions').last().locator('button').first().innerText(); // 「… 걸은 길 보기 · 숨기기」
  const drawn = (page) => page.evaluate(() => [...document.querySelectorAll('#me-layer polyline.trail')].map((p) => p.getAttribute('points')).join('|'));
  // 지도가 보는 곳: 2D는 보는 네모(네 값), 3D는 카메라.
  const view = (page) => api(page, (th, m) => (th?.getCam ? JSON.stringify(th.getCam()) : [...m.view].map((n) => n.toFixed(1)).join(',')));
  const rolls = (page) => page.evaluate(() => {
    let box = document.querySelector('.me-part h3');
    while (box && !(box.scrollHeight > box.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
    return `${Math.round(window.scrollY)}/${box ? Math.round(box.scrollTop) : '-'}/${Math.round(document.querySelector('.me-part .trail-days')?.scrollLeft || 0)}`; // 쪽 / 판 / 칩 줄
  });
  const look = async (page) => ({ say: await say(page), chips: await chips(page), button: await button(page).catch(() => ''), line: await drawn(page), view: await view(page), roll: await rolls(page), raw: await raw(page) });
  const shiftTo = (iso) => Date.parse(iso) - Date.now();
  const sleep = (page, ms) => page.evaluate((d) => { window.__shift += d; }, ms); // 폰의 날짜만 흐른다(쪽은 그대로 열려 있다)
  const hide = (page, hidden) => page.evaluate((h) => { Object.defineProperty(document, 'hidden', { configurable: true, value: h }); document.dispatchEvent(new Event('visibilitychange')); }, hidden);
  // from에서 dir 쪽으로 초속 speed로 n번, 3초마다 위치를 넣는다. 위치의 때는 폰의 (옮긴) 지금에서 10분 전부터 흐른다.
  let clock = Date.now() - 600 * 1000;
  const move = async (page, from, dir, speed, n, ahead) => {
    let at = from;
    for (let i = 0; i < n; i += 1) {
      clock += 3000;
      at = [at[0] + dir[0] * speed * 3, at[1] + dir[1] * speed * 3];
      await feed(page, at[0], at[1], 8, clock + ahead);
      await page.waitForTimeout(110);
    }
    return at;
  };
  // 볼 것이 나타날 때까지 기다린다(정한 초만큼 기다리지 않는다). 끝내 안 나타나면 false.
  const until = async (page, test, ms) => { for (const end = Date.now() + ms; Date.now() < end;) { if (await test()) return true; await page.waitForTimeout(200); } return !!(await test()); };
  // 지어낸 길: 그 날 10시(현지)부터 30m마다 한 점.
  const seed = (base, days) => JSON.stringify({ days: Object.fromEntries(days.map(([key, n], i) => {
    const at = Math.round(Date.parse(`${key}T10:00:00-08:00`) / 1000);
    return [key, Array.from({ length: n }, (_, j) => [Math.round((base[0] + 30 * j) * 10) / 10, Math.round((base[1] + 200 + 25 * i) * 10) / 10, at + 20 * j, 1])];
  })) });
  const put = (page, value, shift) => page.evaluate(([v, s]) => { localStorage.setItem('ces2027.trail.v1', v); localStorage.setItem('test.shift', String(s)); }, [value, shift]);
  const EVE = () => shiftTo('2027-01-07T21:00:00-08:00'); // 1/7 저녁 9시
  const NIGHT = 10 * HOUR; // 자고 일어나면 1/8 아침 7시

  // ---- 1. 따라가기를 켠 채 걷다가 잠든다 → 다음 날 아침 화면으로 돌아온다(움직이지 않는다)
  const a = await t.phone({ map: '2d', init: GEO, timezoneId: TZ });
  await a.context.addInitScript(SHIFT);
  watch(a);
  await open(a.page);
  await api(a.page, (th, m) => m.ensureHall('LVCC_C'));
  const C1 = await spot(a.page, 'LVCC_C|21860');
  check(!!C1, '시험에 쓰는 부스(21860)가 자료에 있다');
  let S = EVE();
  await put(a.page, seed(C1, [['2027-01-06', 12]]), S);
  await open(a.page);
  await startFollow(a.page);
  let A1 = await move(a.page, [C1[0] + 60, C1[1] + 520], [1, 0], 1.4, 20, S); // 1/7 저녁에 걷는다
  await menu(a.page, 'full');
  await a.page.getByRole('button', { name: '오늘 걸은 길 보기' }).click(); // 오늘 길을 지도에 그려 둔다(사람이 누른 것)
  await menu(a.page, 'closed');
  // 손으로 지도를 끌어 둔다: 그 뒤로는 보는 곳이 나를 따라오지 않으니, 지도가 움직이면 날이 넘어간 탓이다.
  const abox = await a.page.locator('.map-frame').boundingBox();
  await a.page.mouse.move(abox.x + 200, abox.y + 300);
  await a.page.mouse.down();
  await a.page.mouse.move(abox.x + 150, abox.y + 350, { steps: 5 });
  await a.page.mouse.up();
  await a.page.waitForTimeout(2800); // 걷는 모습 · 지도 움직임이 끝난다
  await menu(a.page, 'full');
  await a.page.locator('.me-part h3:has-text("걸은 길")').scrollIntoViewIfNeeded().catch(() => {});
  await a.page.waitForTimeout(400);
  const a0 = await look(a.page);
  await t.shot(a.page, '1-자기전');
  check(/^오늘 걸은 길/.test(a0.say) && names(a0.chips) === '1/6 오늘*' && a0.button === '오늘 걸은 길 숨기기' && a0.line.length > 0,
    `자기 전(1/7 저녁): 방금 걸은 길이 「오늘」이다 ("${a0.say.slice(0, 14)}" · 칩 ${names(a0.chips)} · 단추 "${a0.button}")`);
  await hide(a.page, true); // 화면이 뒤로 간다(폰을 잠근다)
  const aHid = await raw(a.page);
  await sleep(a.page, NIGHT);
  S += NIGHT;
  await hide(a.page, false); // 다음 날 아침 화면으로 돌아온다. 움직이지 않는다.
  const back = await until(a.page, async () => !/^오늘/.test(await say(a.page)), 3000);
  const a1 = await look(a.page);
  await t.shot(a.page, '1-다음날아침');
  const lab = a1.chips.find((c) => c.day === '2027-01-07')?.label || '';
  check(back && /^1월 7일 걸은 길/.test(a1.say) && far(a1.say) === far(a0.say) && names(a1.chips) === '1/6 1/7*' && /^1월 7일 걸은 길/.test(lab) && a1.button === '1월 7일 걸은 길 숨기기',
    `다음 날 아침 화면으로 돌아오면 움직이지 않아도 어제 길은 「오늘」이 아니라 날짜로 불린다 ("${a0.say.slice(0, 14)}" → "${a1.say.slice(0, 16)}" · 칩 ${names(a1.chips)} · 칩 이름 "${lab}" · 단추 "${a1.button}")`);
  check(a1.view === a0.view && a1.roll === a0.roll && a1.line === a0.line,
    `그때 지도 자리 · 배율 · 쪽 · 판 · 그려진 길은 그대로다 (보는 곳 ${a0.view} → ${a1.view} · 쪽/판 ${a0.roll} → ${a1.roll} · 그려진 길 ${a1.line === a0.line ? '같다' : '다르다'})`);
  check(!!aHid && a1.raw === aHid, `폰에 적힌 길은 글자 하나 안 바뀐다 (${(aHid || '').length}글자 → ${(a1.raw || '').length}글자)`);
  // 그 뒤에 걸으면(따라가기는 돌아올 때 다시 이어진다) 새 날의 길이 「오늘」이 된다. 어제 길은 폰에 그대로다.
  const d7 = JSON.stringify(JSON.parse(aHid || '{}').days?.['2027-01-07'] || null);
  clock += 120 * 1000;
  A1 = await move(a.page, [A1[0], A1[1] + 40], [1, 0], 1.4, 1, S);
  const walked = await until(a.page, async () => { if (/^오늘 걸은 길/.test(await say(a.page))) return true; A1 = await move(a.page, A1, [1, 0], 1.4, 1, S); return false; }, 12000);
  await hide(a.page, true); // 폰에 적게 한다
  const a2 = await look(a.page), a2days = JSON.parse(a2.raw || '{}').days || {};
  check(walked && names(a2.chips) === '1/6 1/7 오늘*' && (a2days['2027-01-08'] || []).length >= 2 && JSON.stringify(a2days['2027-01-07'] || null) === d7,
    `그 뒤에 걸으면 새 날(1/8)의 길이 「오늘」이 되고, 어제 길은 1/7에 그대로 적혀 있다 ("${a2.say.slice(0, 14)}" · 칩 ${names(a2.chips)} · 폰에 적힌 날 ${Object.keys(a2days).join(' · ')})`);
  t.info(`1번(1/7 저녁에 걷고 켠 채 잠 → 1/8 아침 돌아옴): "${a0.say.slice(0, 16)}" → "${a1.say.slice(0, 18)}" → 걸은 뒤 "${a2.say.slice(0, 14)}" · 보는 곳 ${a0.view} → ${a1.view}`);
  await a.context.close();

  // ---- 2. 화면을 켜 둔 채 자정을 넘긴다: 돌아오는 일도 움직임도 없다 (3D 지도)
  const b = await t.phone({ map: 'auto', init: GEO, timezoneId: TZ });
  await b.context.addInitScript(SHIFT);
  watch(b);
  await open(b.page);
  const WEEK = Array.from({ length: 7 }, (_, i) => [`2027-01-0${i + 1}`, 9 + i]); // 1/1 ~ 1/7: 칩 줄이 화면보다 길다
  await put(b.page, seed(C1, WEEK), shiftTo('2027-01-07T23:59:40-08:00')); // 자정 20초 전
  await open(b.page);
  await menu(b.page, 'full');
  await b.page.locator('.me-part h3:has-text("걸은 길")').scrollIntoViewIfNeeded().catch(() => {});
  await b.page.waitForTimeout(400);
  const rowAt = await b.page.evaluate(() => { const r = document.querySelector('.me-part .trail-days'); const was = r.scrollLeft; r.scrollLeft = 0; return was; }); // 사람이 칩 줄을 맨 앞으로 밀어 둔다
  await b.page.waitForTimeout(200);
  const b0 = await look(b.page), b0at = await b.page.evaluate(() => new Date().toTimeString().slice(0, 8));
  const t0 = Date.now();
  const turned = await until(b.page, async () => !/^오늘/.test(await say(b.page)), 30000);
  const b1 = await look(b.page), b1at = await b.page.evaluate(() => new Date().toTimeString().slice(0, 8));
  await t.shot(b.page, '2-자정뒤');
  check(/^오늘 걸은 길/.test(b0.say) && names(b0.chips) === '1/1 1/2 1/3 1/4 1/5 1/6 오늘*' && rowAt > 0, `자정 전(폰의 시계 ${b0at}): 1/7 길이 「오늘」이다 ("${b0.say.slice(0, 14)}" · 칩 ${names(b0.chips)})`);
  check(turned && /^1월 7일 걸은 길/.test(b1.say) && far(b1.say) === far(b0.say) && names(b1.chips) === '1/1 1/2 1/3 1/4 1/5 1/6 1/7*' && b1.button === '1월 7일 걸은 길 보기',
    `켜 둔 채 자정을 넘기면 아무것도 안 해도 「오늘」이 날짜로 바뀐다 ("${b0.say.slice(0, 14)}" → "${b1.say.slice(0, 16)}" · 칩 ${names(b1.chips)} · 단추 "${b1.button}" · 폰의 시계 ${b1at} · 기다린 때 ${((Date.now() - t0) / 1000).toFixed(0)}초)`);
  check(b1.view === b0.view && b1.roll === b0.roll && b1.raw === b0.raw, `그때 지도(3D 카메라) · 쪽 · 판 · 밀어 둔 칩 줄 · 폰에 적힌 길은 그대로다 (카메라 ${b1.view === b0.view ? '같다' : `${b0.view} → ${b1.view}`} · 쪽/판/칩 줄 ${b0.roll} → ${b1.roll} · 칩 줄은 ${rowAt}에서 사람이 0으로 밀어 둠)`);
  t.info(`2번(켜 둔 채 자정): 폰의 시계 ${b0at} "${b0.say.slice(0, 14)}" → ${b1at} "${b1.say.slice(0, 16)}" · 지도 ${/^\{|^\[/.test(b0.view) ? '3D' : '2D'}`);
  await b.context.close();

  // ---- 3. 자정을 넘겼는데 아직 「오늘」이라고 적힌 칩을 누른 것은 새 날을 따라간다
  const c = await t.phone({ map: '2d', init: GEO, timezoneId: TZ });
  await c.context.addInitScript(SHIFT);
  watch(c);
  await open(c.page);
  S = EVE();
  await put(c.page, seed(C1, [['2027-01-06', 12], ['2027-01-07', 9]]), S);
  await open(c.page);
  await menu(c.page, 'full');
  await pick(c.page, '2027-01-06'); // 지난 날을 보다가
  await sleep(c.page, NIGHT); // 날짜만 넘어간다(화면은 아직 다시 그려지지 않았다)
  S += NIGHT;
  const c0 = await chips(c.page);
  await c.page.locator('.me-part .trail-days button', { hasText: '오늘' }).click().catch(() => {}); // 「오늘」이라고 적힌 칩을 누른다(고친 판에서는 이미 날짜로 바뀌어 없을 수 있다)
  await c.page.waitForTimeout(350);
  const c1 = await look(c.page);
  await startFollow(c.page);
  clock += 120 * 1000;
  let C2 = await move(c.page, [C1[0] + 60, C1[1] + 560], [1, 0], 1.4, 8, S); // 1/8 아침에 걷는다
  await menu(c.page, 'full');
  const c2 = await look(c.page);
  check(/^1월 7일 걸은 길/.test(c1.say), `자정 뒤에 「오늘」 칩을 누르면 어제 길은 날짜로 불린다 (누르기 전 칩 ${names(c0)} → "${c1.say.slice(0, 16)}")`);
  check(/^오늘 걸은 길/.test(c2.say) && names(c2.chips) === '1/6 1/7 오늘*',
    `그 누름은 어제에 묶인 것이 아니다: 걸으면 새 날의 길이 「오늘」로 따라온다 ("${c1.say.slice(0, 16)}" → 걸은 뒤 "${c2.say.slice(0, 16)}" · 칩 ${names(c2.chips)})`);
  await c.context.close();

  // ---- 4. 사람이 눌러 고른 지난 날은 밤을 넘기고 걸어도 그대로다
  const d = await t.phone({ map: '2d', init: GEO, timezoneId: TZ });
  await d.context.addInitScript(SHIFT);
  watch(d);
  await open(d.page);
  S = EVE();
  await put(d.page, seed(C1, [['2027-01-06', 12], ['2027-01-07', 9]]), S);
  await open(d.page);
  await menu(d.page, 'full');
  await pick(d.page, '2027-01-06');
  await menu(d.page, 'closed');
  await d.page.waitForTimeout(1500); // 누른 날의 길로 지도가 다 옮겨 간다
  await menu(d.page, 'full');
  const d0 = await look(d.page);
  await hide(d.page, true);
  await sleep(d.page, NIGHT);
  S += NIGHT;
  await hide(d.page, false);
  await until(d.page, async () => !names(await chips(d.page)).includes('오늘'), 3000);
  const d1 = await look(d.page);
  check(/^1월 6일 걸은 길/.test(d0.say) && /^1월 6일 걸은 길/.test(d1.say) && names(d1.chips) === '1/6* 1/7' && d1.view === d0.view && d1.line === d0.line,
    `눌러 고른 1/6은 밤을 넘겨도 그대로고, 어제가 된 날의 칩만 「오늘」에서 날짜로 바뀐다 ("${d1.say.slice(0, 16)}" · 칩 ${names(d0.chips)} → ${names(d1.chips)} · 지도 ${d1.view === d0.view ? '그대로' : '움직임'})`);
  await startFollow(d.page);
  clock += 120 * 1000;
  await move(d.page, [C1[0] + 60, C1[1] + 600], [1, 0], 1.4, 8, S);
  await menu(d.page, 'full');
  const d2 = await look(d.page);
  check(/^1월 6일 걸은 길/.test(d2.say) && names(d2.chips) === '1/6* 1/7 오늘', `그 뒤에 걸어도 1/6이 그대로 보이고, 새 날은 칩으로만 생긴다 ("${d2.say.slice(0, 16)}" · 칩 ${names(d2.chips)})`);
  await d.context.close();

  // ---- 5. 쪽이 통째로 되살아날 때(pageshow) · 창이 다시 앞에 올 때(focus)에도 날짜를 다시 본다
  const seen = [];
  for (const how of ['pageshow', 'focus']) {
    const e = await t.phone({ map: '2d', init: GEO, timezoneId: TZ });
    await e.context.addInitScript(SHIFT);
    watch(e);
    await open(e.page);
    await put(e.page, seed(C1, [['2027-01-06', 12], ['2027-01-07', 9]]), EVE());
    await open(e.page);
    await menu(e.page, 'full');
    const e0 = await say(e.page);
    await sleep(e.page, NIGHT);
    await e.page.evaluate((h) => window.dispatchEvent(h === 'pageshow' ? new PageTransitionEvent('pageshow', { persisted: true }) : new Event('focus')), how);
    await until(e.page, async () => !/^오늘/.test(await say(e.page)), 3000);
    seen.push(`${how}: "${e0.slice(0, 9)}" → "${(await say(e.page)).slice(0, 12)}" · 칩 ${names(await chips(e.page))}`);
    await e.context.close();
  }
  check(seen.every((s) => /"오늘 걸은 길.*→ "1월 7일 걸은 길.*칩 1\/6 1\/7\*$/.test(s)), `쪽이 되살아날 때 · 창이 다시 앞에 올 때에도 「오늘」을 다시 센다 (${seen.join(' / ')})`);

  // ---- 6. 밖으로 나가는 요청이 없고, 앱 주소로 가는 요청에도 좌표가 없다
  const marks = [...new Set(fed.flatMap(([lat, lng]) => [lat.toFixed(3), lng.toFixed(3)]))];
  const leak = sent.filter((s) => marks.some((m) => s.includes(m)) || /[?&](lat|lng|lon|latitude|longitude)=/i.test(s));
  const out = sent.filter((s) => !s.split(' ')[1].startsWith(URL) && !/^(data|blob|about):/.test(s.split(' ')[1]));
  check(fed.length > 30 && sent.length > 0 && leak.length === 0 && out.length === 0 && sent.every((s) => s.startsWith('GET ')),
    `요청 ${sent.length}개가 모두 앱 주소로 가는 GET이고 좌표가 든 것이 없다 (넣은 위치 ${fed.length}개 · 좌표 든 요청 ${leak.length} · 밖으로 나간 요청 ${out.length})`);
  t.info(`6번: 요청 ${sent.length}개(모두 앱 주소 GET) · 넣은 위치 ${fed.length}개 · 좌표 든 요청 ${leak.length} · 밖으로 나간 요청 ${out.length}`);
});
