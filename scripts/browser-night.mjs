// 앱을 켠 채 밤을 넘겨도 「오늘」이 오늘인지 본다 (R83, 날 고르기 리뷰의 남은 약점 나). 크롬 · WebKit 둘 다.
//   1. 따라가기를 켠 채 걷다가 화면이 뒤로 가고(잠), 다음 날 아침 화면으로 돌아온다. 움직이지 않아도 어제 길은 「오늘」이 아니라 날짜로 불린다.
//      그때 지도 자리 · 배율 · 쪽 · 판 · 그려진 길 · 폰에 적힌 길은 그대로다. 그 뒤에 걸으면 새 날의 길이 「오늘」이 된다.
//   2. 화면을 켜 둔 채 자정을 넘긴다(돌아오는 일도, 움직임도 없다). 3D 지도에서 본다.
//   3. 자정을 넘겼는데 아직 「오늘」이라고 적혀 있는 칩을 누른 것은 새 날을 따라가는 것이다(어제에 묶이지 않는다).
//   4. 사람이 눌러 고른 지난 날은 밤을 넘기고 걸어도 그대로다.
//   5. 쪽이 통째로 되살아날 때(pageshow) · 창이 다시 앞에 올 때(focus)에도 날짜를 다시 본다.
//   6. 내 기록의 「하루 한 줄」: 자정 전에 적어 둔 줄 → 아침에 새로 씀 · 쓰는 중에 자정 · 같은 날 고쳐 쓰기. 어제 줄은 한 글자도 안 바뀌고 새 글은 새 날에 들어간다.
//      옮겨 갈 날에 이미 줄이 있을 때(있음 · 없음 × 날짜가 앞으로 · 뒤로 × 쉰 것 9분 · 12분 × 돌아온 신호 있음 · 없음)와 600자 상한에서도 적힌 글자가 사라지지 않는다.
//   7. 가기 전 준비의 남은 날 · 「오늘 일정」 · 「오늘」 꼬리표, 8. 지도의 굵은 동선과 「다음 갈 곳」도 날을 따라온다(쓰던 글 · 쪽 자리 · 지도는 그대로).
//      걷는 모습이 도는 중에 날이 바뀌어도 끌어 둔 지도는 그 자리이고, 준비 일정의 묶음은 저절로 펴지거나 접히지 않는다(누르지 않은 이동 0).
//   9. 밖으로 나가는 요청이 없고, 앱 주소로 가는 요청에도 좌표가 없다.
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
//   window.__zone(ms)은 시간대를 옮긴 것을 흉내 낸다: 달력의 날짜(new Date())만 옮기고 흐른 때(Date.now())는 그대로다.
const SHIFT = () => {
  let off = 0;
  try { off = Number(localStorage.getItem('test.shift')) || 0; } catch { /* 빈 쪽에는 저장소가 없다 */ }
  window.__shift = off;
  window.__zone = 0;
  const Real = Date;
  window.Date = class extends Real {
    constructor(...a) { if (a.length) super(...a); else super(Real.now() + window.__shift + window.__zone); }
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
  // 걸은 길만 본다. 앱에 든 차례(R93)는 자정에 줄 수가 달라져 판의 굴린 값도 달라진다 — 그때 보던 글이 제자리인지는 browser-ourroute가 본다.
  const a = await t.phone({ map: '2d', init: GEO, timezoneId: TZ, route: false });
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
  const b = await t.phone({ map: 'auto', init: GEO, timezoneId: TZ, route: false });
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

  // ======== 다른 화면의 「오늘」 ========
  const openAt = async (page, hash, wait) => {
    for (let i = 0; ; i += 1) {
      try { await page.goto('about:blank'); await page.goto(`${URL}${hash}`); break; } catch (e) { if (i >= 2) throw e; await page.waitForTimeout(600); }
    }
    await page.locator(wait).first().waitFor();
    await page.waitForTimeout(600);
  };
  const store = (page, map, shift) => page.evaluate(([m, s]) => { for (const [k, v] of Object.entries(m)) localStorage.setItem(`ces2027.${k}`, JSON.stringify(v)); localStorage.setItem('test.shift', String(s)); }, [map, shift]);
  const plain = async (iso, map = {}, opt = {}) => {
    const p = await t.phone({ timezoneId: TZ, ...opt });
    await p.context.addInitScript(SHIFT);
    watch(p);
    await p.page.goto(URL);
    await p.page.waitForTimeout(400);
    await store(p.page, map, shiftTo(iso));
    return p;
  };
  const night = async (page, ms) => { await hide(page, true); await sleep(page, ms); await hide(page, false); };

  // ---- 6. 내 기록 · 하루 한 줄: 켠 채 자정을 넘겨도 어제 줄은 한 글자도 안 바뀌고, 새로 적은 글은 새 날에 들어간다
  const BOX = 'textarea[aria-labelledby="record-future-h"]';
  const DIARY = Array.from({ length: 7 }, (_, i) => ({ id: `d${i}`, date: i < 4 ? '2027-01-05' : '2027-01-04', exId: '', company: '', booth: '', saw: `지어낸 기록 ${i + 1}`, learned: '', phrase: '', felt: '', for: [], sent: null }));
  const REC = { 'future.v1': { '2027-01-05': '그제 줄' }, 'diary.v1': DIARY };
  const rec = (page) => page.evaluate((sel) => {
    const head = document.querySelector('#record-future-h');
    return {
      head: head?.textContent || '',
      box: document.querySelector(sel)?.value ?? null,
      note: head?.closest('section')?.querySelector('p.note')?.textContent || '',
      past: [...document.querySelectorAll('.record-page .record-future')].map((p) => `${p.closest('section').querySelector('h2')?.textContent}:${p.textContent.replace(/^내 미래에\s*/, '')}`),
      y: Math.round(window.scrollY),
      raw: localStorage.getItem('ces2027.future.v1'),
    };
  }, BOX);
  const lines = (raw) => JSON.parse(raw || '{}');
  // 하루 한 줄은 「더 보기」 안에 있다(R114): 열 때마다 펴고 본다.
  const openRec = async (page) => { await openAt(page, '#/record', '.record-page'); await page.locator('#record-more > summary').click(); await page.locator(BOX).waitFor(); };
  const same = (raw, want) => JSON.stringify(Object.entries(lines(raw)).sort()) === JSON.stringify(Object.entries(want).sort());
  const typeIn = async (page, text) => { await page.locator(BOX).click(); await page.keyboard.type(text); };
  const leave = async (page) => { await page.evaluate(() => document.activeElement?.blur()); await page.waitForTimeout(150); }; // 칸 밖을 누른 것과 같다
  const EVENING = '어제 밤에 적은 줄', MORNING = '아침에 적은 줄';

  // 6-가. 자정 전에 적어 둔 줄 → 다음 날 아침 화면으로 돌아와 새로 쓴다
  const r = await plain('2027-01-06T23:00:00-08:00', REC);
  await openRec(r.page);
  await typeIn(r.page, EVENING);
  await leave(r.page);
  await r.page.evaluate(() => window.scrollTo(0, 90));
  await r.page.waitForTimeout(200);
  const r0 = await rec(r.page);
  await night(r.page, 9 * HOUR); // 1/7 아침 8시
  await until(r.page, async () => (await rec(r.page)).box === '', 3000);
  const r1 = await rec(r.page);
  await t.shot(r.page, '6-하루한줄-다음날아침');
  await r.page.locator(BOX).fill(MORNING); // 칸에 있는 글을 지우고 새로 쓴다
  await leave(r.page);
  const r2 = await rec(r.page);
  check(same(r0.raw, { '2027-01-05': '그제 줄', '2027-01-06': EVENING }) && r1.raw === r0.raw && r1.box === '' && /^오늘/.test(r1.head) && r1.past.includes(`2027-01-06:${EVENING}`),
    `하루 한 줄: 다음 날 아침 화면으로 돌아오면 칸은 새 날 것으로 비고, 어제 줄은 그 날 묶음에 그대로 보인다 (칸 "${r1.box}" · 머리 "${r1.head.slice(0, 8)}" · 지난 줄 ${r1.past.join(' / ') || '없음'})`);
  check(same(r2.raw, { '2027-01-05': '그제 줄', '2027-01-06': EVENING, '2027-01-07': MORNING }),
    `하루 한 줄: 아침에 새로 쓴 글은 새 날(1/7)에 들어가고 어제 줄(1/6)은 한 글자도 안 바뀐다 (폰에 적힌 것 ${r2.raw})`);
  check(r0.y > 0 && r1.y === r0.y, `하루 한 줄: 칸이 새 날로 넘어갈 때 쪽은 구르지 않는다 (${r0.y} → ${r1.y})`);
  t.info(`6-가(1/6 밤에 적고 켠 채 → 1/7 아침): 폰에 적힌 것 ${r0.raw} → ${r2.raw}`);
  await r.context.close();

  // 6-나. 돌아왔다는 신호가 없다: 아침에 칸을 눌러서 쓴다
  const s2 = await plain('2027-01-06T23:00:00-08:00', REC);
  await openRec(s2.page);
  await typeIn(s2.page, EVENING);
  await leave(s2.page);
  await sleep(s2.page, 9 * HOUR); // 날짜만 넘어간다
  await s2.page.locator(BOX).click();
  await until(s2.page, async () => (await rec(s2.page)).box === '', 2000);
  const s2a = await rec(s2.page);
  await s2.page.locator(BOX).fill(MORNING);
  const s2b = await rec(s2.page);
  check(s2a.box === '' && same(s2b.raw, { '2027-01-05': '그제 줄', '2027-01-06': EVENING, '2027-01-07': MORNING }),
    `하루 한 줄: 돌아왔다는 신호 없이 칸을 눌러도 칸이 새 날 것으로 비고, 쓴 글은 1/7에 · 어제 줄은 그대로다 (누른 뒤 칸 "${s2a.box}" · 폰에 적힌 것 ${s2b.raw})`);
  await s2.context.close();

  // 6-다. 신호도 없고 칸에 손이 간 채 밤을 넘겼다: 그대로 이어 쳐도 어제 줄은 안 바뀐다
  const s3 = await plain('2027-01-06T23:00:00-08:00', REC);
  await openRec(s3.page);
  await typeIn(s3.page, EVENING);
  await sleep(s3.page, 9 * HOUR);
  await s3.page.keyboard.type(' 아침에 이어 친 글');
  const s3a = await rec(s3.page), s3l = lines(s3a.raw);
  check(s3l['2027-01-06'] === EVENING && s3l['2027-01-07'] === `${EVENING} 아침에 이어 친 글` && s3a.box === `${EVENING} 아침에 이어 친 글` && /1월 6일/.test(s3a.note) && /1월 7일/.test(s3a.note),
    `하루 한 줄: 칸에 손이 간 채 밤을 넘기고 이어 쳐도 어제 줄은 그대로고, 친 글은 한 글자도 잃지 않고 1/7에 들어가며, 화면이 날짜로 알린다 (1/6 "${s3l['2027-01-06']}" · 1/7 "${s3l['2027-01-07'] || ''}" · 알림 "${s3a.note.slice(0, 40)}")`);
  t.info(`6-다(칸에 손이 간 채 밤을 넘기고 이어 침): 폰에 적힌 것 ${s3a.raw} · 알림 "${s3a.note}"`);
  await s3.context.close();
  // 한글처럼 키 누름 없이 들어오는 글 · 붙여 넣기 · 받아쓰기: 어제 줄은 그대로 두고, 칸의 글은 오늘 것으로 적는다(첫 글자를 잃지 않는다)
  const s3k = await plain('2027-01-06T23:00:00-08:00', REC);
  await openRec(s3k.page);
  await typeIn(s3k.page, EVENING);
  await sleep(s3k.page, 9 * HOUR);
  await s3k.page.keyboard.insertText('이어');
  await s3k.page.keyboard.insertText(' 쓴다');
  const s3r = await rec(s3k.page), s3n = lines(s3r.raw);
  check(s3n['2027-01-06'] === EVENING && s3n['2027-01-07'] === `${EVENING}이어 쓴다` && s3r.box === `${EVENING}이어 쓴다`,
    `하루 한 줄: 밤을 넘긴 뒤 한글이 들어와도(글자 넣기) 첫 글자를 잃지 않고, 어제 줄은 그대로다 (1/6 "${s3n['2027-01-06']}" · 1/7 "${s3n['2027-01-07'] || ''}" · 칸 "${s3r.box}")`);
  await s3k.context.close();
  const s3p = await plain('2027-01-06T23:00:00-08:00', REC);
  await openRec(s3p.page);
  await typeIn(s3p.page, EVENING);
  await sleep(s3p.page, 9 * HOUR);
  await s3p.page.evaluate((sel) => { const box = document.querySelector(sel); box.value += ' 붙여 넣은 글'; box.dispatchEvent(new Event('input', { bubbles: true })); }, BOX);
  const s3q = await rec(s3p.page), s3m = lines(s3q.raw);
  check(s3m['2027-01-06'] === EVENING && s3m['2027-01-07'] === `${EVENING} 붙여 넣은 글` && s3q.box === `${EVENING} 붙여 넣은 글` && /1월 6일/.test(s3q.note) && /1월 7일/.test(s3q.note) && s3q.past.some((p) => p === `2027-01-06:${EVENING}`),
    `하루 한 줄: 밤을 넘긴 뒤 키 누름 없이 글이 들어와도(붙여 넣기) 어제 줄은 그대로고, 칸의 글은 한 글자도 잃지 않고 1/7에 들어가며 화면이 두 날짜로 알린다 (1/6 "${s3m['2027-01-06']}" · 1/7 "${s3m['2027-01-07'] || ''}" · 알림 "${s3q.note.slice(0, 30)}")`);
  await s3p.context.close();

  // 6-라. 쓰는 중에 자정을 넘긴다: 쓰던 글은 쓰기 시작한 날(1/6)의 줄이고, 화면에 그 날짜가 보인다. 칸 밖을 누르면 칸이 새 날 것으로 바뀐다.
  const BEFORE = '자정 전에 쓰기 시작한', AFTER = ' 글을 이어 쓴다';
  const s4 = await plain('2027-01-06T23:59:40-08:00', REC);
  await openRec(s4.page);
  await typeIn(s4.page, BEFORE);
  const s4at = await s4.page.evaluate(() => new Date().toTimeString().slice(0, 8));
  const crossed = await until(s4.page, () => s4.page.evaluate(() => new Date().getDate() === 7), 40000);
  await s4.page.waitForTimeout(1500); // 자정의 시계가 울린 뒤
  await s4.page.keyboard.type(AFTER);
  const s4a = await rec(s4.page), s4l = lines(s4a.raw);
  await t.shot(s4.page, '6-하루한줄-쓰는중자정');
  check(crossed && s4a.box === BEFORE + AFTER && s4l['2027-01-06'] === BEFORE + AFTER && !('2027-01-07' in s4l) && /^1월 6일/.test(s4a.head) && /1월 6일/.test(s4a.note) && /1월 7일/.test(s4a.note),
    `하루 한 줄: 쓰는 중에 자정을 넘기면 쓰던 글은 칸에 그대로고 쓰기 시작한 날(1/6)의 줄로 남으며, 화면에 그 날짜가 보인다 (쓰기 시작 ${s4at} · 칸 "${s4a.box}" · 머리 "${s4a.head.slice(0, 9)}" · 알림 "${s4a.note.slice(0, 44)}" · 폰에 적힌 것 ${s4a.raw})`);
  await leave(s4.page);
  await until(s4.page, async () => (await rec(s4.page)).box === '', 2000);
  const s4b = await rec(s4.page);
  await s4.page.locator(BOX).fill('새 날의 줄');
  const s4c = await rec(s4.page);
  check(s4b.box === '' && /^오늘/.test(s4b.head) && s4b.raw === s4a.raw && s4b.past.includes(`2027-01-06:${BEFORE + AFTER}`) && same(s4c.raw, { '2027-01-05': '그제 줄', '2027-01-06': BEFORE + AFTER, '2027-01-07': '새 날의 줄' }),
    `하루 한 줄: 다 쓰고 칸 밖을 누르면 칸이 새 날 것으로 비고(쓴 글은 1/6 묶음에 보인다), 그 뒤에 쓴 글은 1/7에 들어간다 (칸 "${s4b.box}" · 머리 "${s4b.head.slice(0, 8)}" · 폰에 적힌 것 ${s4c.raw})`);
  t.info(`6-라(쓰는 중에 자정): 쓰기 시작 ${s4at} · 머리 "${s4a.head}" · 알림 "${s4a.note}" → 칸 밖을 누른 뒤 머리 "${s4b.head}" · 알림 "${s4b.note}" · 폰에 적힌 것 ${s4c.raw}`);
  await s4.context.close();

  // 6-마. 같은 날 고쳐 쓰기: 그 날 줄만 바뀌고, 비우면 그 날 줄만 없어진다
  const s5 = await plain('2027-01-06T20:00:00-08:00', REC);
  await openRec(s5.page);
  await typeIn(s5.page, '저녁에 적은 줄');
  await leave(s5.page);
  await night(s5.page, HOUR); // 같은 날 밤 9시에 돌아온다
  await s5.page.waitForTimeout(300);
  const s5a = await rec(s5.page);
  await s5.page.locator(BOX).fill('저녁에 적은 줄을 고쳐 썼다');
  const s5b = await rec(s5.page);
  await s5.page.locator(BOX).fill('');
  const s5c = await rec(s5.page);
  check(s5a.box === '저녁에 적은 줄' && /^오늘/.test(s5a.head) && same(s5b.raw, { '2027-01-05': '그제 줄', '2027-01-06': '저녁에 적은 줄을 고쳐 썼다' }) && same(s5c.raw, { '2027-01-05': '그제 줄' }),
    `하루 한 줄: 같은 날 돌아오면 칸의 글이 그대로고, 고쳐 쓰면 그 날 줄만 바뀐다 (칸 "${s5a.box}" · 고친 뒤 ${s5b.raw} · 비운 뒤 ${s5c.raw})`);
  await s5.context.close();

  // 6-바. 폰에 적지 못한 글이 칸에 있으면 밤을 넘겨도 칸에서 지우지 않는다
  const s6 = await plain('2027-01-06T23:00:00-08:00', REC);
  await openRec(s6.page);
  await s6.page.evaluate(() => { const real = Storage.prototype.setItem; Storage.prototype.setItem = function set(k, v) { if (String(k).includes('future')) throw new DOMException('꽉 찼다', 'QuotaExceededError'); return real.call(this, k, v); }; });
  await typeIn(s6.page, '폰에 적지 못한 글');
  await leave(s6.page);
  await night(s6.page, 9 * HOUR);
  await s6.page.waitForTimeout(500);
  const s6a = await rec(s6.page);
  check(s6a.box === '폰에 적지 못한 글' && /^1월 6일/.test(s6a.head) && /^이 폰에 (저장하지|남기지) 못했어요\. .*사생활 보호 창이면 보통 창으로 다시 열어요\./.test(s6a.note) && same(s6a.raw, { '2027-01-05': '그제 줄' }),
    `하루 한 줄: 폰에 적지 못한 글은 밤을 넘겨도 칸에 남고, 어느 날의 글인지 날짜로 보인다 (칸 "${s6a.box}" · 머리 "${s6a.head.slice(0, 9)}" · 알림 "${s6a.note.slice(0, 30)}")`);
  await s6.context.close();

  // 6-사. 옮겨 갈 날에 이미 줄이 있을 때(비행기에서 떠나온 곳의 날짜로 적어 둔 줄 · 시간대가 뒤로 가서 다시 만난 날의 줄).
  //   열여섯 칸: 옮겨 갈 날에 줄이 있음 · 없음 × 날짜가 앞으로 · 뒤로 × 쉰 것 9분 · 12분 × 돌아온 신호 있음 · 없음.
  //   칸에 손을 둔 채 쉬고, 칸을 누르지 않고 이어 친다. 모든 칸에서 앞서 적힌 글자와 새로 친 글자가 폰 어딘가에 다 있어야 한다.
  //   앞으로: 1/5 23:57에 쓰다가 쉬는 동안 자정을 넘는다. 뒤로: 폰이 1/6 10:00인데 쉬는 동안 시간대가 17시간 뒤로 간다(1/5).
  const MIN = 60000;
  const PLANE = '비행기에서 적은 줄', FIRST = '첫날 밤 글', MORE = ' 더 씀';
  const zone = (page, ms) => page.evaluate((d) => { window.__zone += d; }, ms);
  const words = []; // 날짜가 뒤로 간 칸에서 치는 동안 칸 아래에 적힌 글
  for (const has of [true, false]) for (const dir of ['앞으로', '뒤로']) for (const rest of [9, 12]) for (const signal of [false, true]) {
    const fwd = dir === '앞으로';
    const from = fwd ? '2027-01-05' : '2027-01-06', to = fwd ? '2027-01-06' : '2027-01-05';
    const c = await plain(fwd ? '2027-01-05T23:57:00-08:00' : '2027-01-06T10:00:00-08:00', { 'future.v1': { '2027-01-03': '그제 줄', ...(has ? { [to]: PLANE } : {}) } });
    await openRec(c.page);
    await typeIn(c.page, FIRST);
    if (signal) await hide(c.page, true);
    await sleep(c.page, rest * MIN);
    if (!fwd) await zone(c.page, -17 * HOUR);
    if (signal) await hide(c.page, false);
    await c.page.waitForTimeout(150);
    await c.page.keyboard.type(MORE); // 칸을 누르지 않고 이어 친다
    const mid = await rec(c.page);
    await leave(c.page);
    const end = await rec(c.page), got = lines(end.raw), all = Object.values(got);
    const kept = (!has || (got[to] || '').includes(PLANE)) && all.some((v) => v.includes(FIRST)) && all.some((v) => v.includes(MORE.trim())) && got['2027-01-03'] === '그제 줄';
    const shown = end.box === (got[to] || '') && /^오늘/.test(end.head); // 손을 뗀 뒤 칸은 오늘 것이고, 폰에 적힌 오늘 줄이 그대로 보인다
    const cell = `옮겨 갈 날에 줄 ${has ? '있음' : '없음'} · 날짜가 ${dir} · ${rest}분 쉼 · 돌아온 신호 ${signal ? '있음' : '없음'}`;
    check(kept && shown, `하루 한 줄(${cell}): 앞서 적힌 글자와 새로 친 글자가 폰에 다 있다 (${from.slice(5)} "${got[from] || ''}" · ${to.slice(5)} "${got[to] || ''}" · 치는 동안 머리 "${mid.head.slice(0, 6)}" · 손 뗀 뒤 칸 "${end.box}")`);
    t.info(`6-사 ${has ? '있음' : '없음'} · ${dir} · ${rest}분 · 신호 ${signal ? '있음' : '없음'}: ${from.slice(5)} "${got[from] || ''}" · ${to.slice(5)} "${got[to] || ''}" · 알림 "${mid.note.slice(0, 12)}"`);
    if (!fwd) words.push(mid.note);
    await c.context.close();
  }
  check(words.length === 8 && words.every((w) => w && !/자정/.test(w) && /1월 5일/.test(w) && /1월 6일/.test(w)),
    `하루 한 줄: 날짜가 뒤로 간 때(시간대를 옮김)의 알림은 「자정을 넘겼다」고 하지 않고 두 날짜를 말한다 (${[...new Set(words.map((w) => w.slice(0, 12)))].join(' / ')})`);
  // 6-아. 600자 상한과 만날 때: 있던 줄은 글자 그대로고, 칸에 보이는 글과 폰에 적힌 글이 같다(보이지 않게 잘린 글이 없다).
  //   칸에 590자가 있는 채 12분을 쉬고(신호 없음) 20자를 이어 친다. 칸은 600자까지만 받는다: 받지 않은 글자는 칸에도 안 보인다.
  const LONG = '가'.repeat(590), TAIL = 'abcdefghijklmnopqrst', OLD = '나'.repeat(300);
  for (const has of [true, false]) {
    const c = await plain('2027-01-05T23:57:00-08:00', { 'future.v1': { '2027-01-03': '그제 줄', ...(has ? { '2027-01-06': OLD } : {}) } });
    await openRec(c.page);
    await c.page.locator(BOX).fill(LONG);
    await sleep(c.page, 12 * MIN);
    await c.page.keyboard.type(TAIL);
    const mid = await rec(c.page), got = lines(mid.raw), all = Object.values(got);
    const whole = LONG + TAIL.slice(0, 10);
    check(mid.box === whole && all.includes(whole) && got['2027-01-05'].startsWith(LONG) && (!has || got['2027-01-06'] === OLD) && got['2027-01-03'] === '그제 줄',
      `하루 한 줄(600자 상한 · 옮겨 갈 날에 줄 ${has ? '있음' : '없음'}): 있던 줄은 글자 그대로고, 칸에 보이는 ${mid.box.length}자가 폰에 그대로 적힌다 (1/5 ${(got['2027-01-05'] || '').length}자 · 1/6 ${(got['2027-01-06'] || '').length}자 · 머리 "${mid.head.slice(0, 6)}")`);
    await c.context.close();
  }

  // 6-자. 「기록 쓰기」를 켠 채 자정을 넘긴다: 머리의 날짜는 저장될 날짜다. 고치기 화면의 날짜는 그 기록의 것이라 그대로다.
  const formHead = (page) => page.locator('.diary-form p.note').first().innerText();
  const savedDates = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('ces2027.diary.v1') || '[]').filter((e) => e.saw.startsWith('지어낸 새 기록')).map((e) => e.date));
  const s7 = await plain('2027-01-06T23:59:40-08:00', REC);
  await openAt(s7.page, '#/record/new', '.diary-form');
  const f0 = await formHead(s7.page);
  await s7.page.locator('.diary-form textarea').first().fill('지어낸 새 기록');
  const f1ok = await until(s7.page, async () => (await formHead(s7.page)).startsWith('2027-01-07'), 40000); // 신호 없이 자정의 시계
  const f1 = await formHead(s7.page);
  await night(s7.page, 24 * HOUR); // 1/8 아침에 돌아온다
  await until(s7.page, async () => (await formHead(s7.page)).startsWith('2027-01-08'), 3000);
  const f2 = await formHead(s7.page);
  const kept = await s7.page.locator('.diary-form textarea').first().inputValue();
  await s7.page.getByRole('button', { name: '폰에 남기기' }).click();
  await s7.page.waitForTimeout(600);
  const saved = await savedDates(s7.page);
  check(f0.startsWith('2027-01-06') && f1ok && f2.startsWith('2027-01-08') && kept === '지어낸 새 기록' && saved.join() === '2027-01-08',
    `기록 쓰기: 켠 채 자정을 넘기면 머리 날짜가 새 날로 바뀌고 그 날짜로 저장되며 쓰던 글은 그대로예요 ("${f0.slice(0, 10)}" → "${f1.slice(0, 10)}" → "${f2.slice(0, 10)}" · 저장 ${saved.join() || '없음'})`);
  await openAt(s7.page, '#/record/edit/d0', '.diary-form');
  await night(s7.page, 24 * HOUR);
  await s7.page.waitForTimeout(400);
  const e1 = await formHead(s7.page);
  check(e1.startsWith('2027-01-05'), `기록 고치기: 머리는 그 기록의 날짜 그대로다 ("${e1.slice(0, 10)}")`);
  await s7.context.close();

  // ---- 7. 가기 전 준비: 남은 날 · 「오늘 일정」 · 「오늘」 꼬리표가 날을 따라온다. 쓰던 글 · 쪽 자리 · 칩 줄은 그대로다.
  const prep = (page) => page.evaluate(() => ({
    big: document.querySelector('.prep-dday-big')?.textContent || '',
    label: document.querySelector('.prep-next-label')?.textContent || '',
    tags: [...document.querySelectorAll('.prep-fold .tag:not(.tag-slot)')].map((n) => `${n.closest('.prep-fold').querySelector('.prep-fold-day')?.textContent}=${n.textContent}`).join(' '),
    y: Math.round(window.scrollY),
    chips: Math.round(document.querySelector('.prep-tabs')?.scrollLeft || 0),
    tab: document.querySelector('.prep-tabs [aria-pressed="true"]')?.textContent || '',
  }));
  const pp = await plain('2027-01-04T21:00:00-08:00');
  await openAt(pp.page, '#/prep', '.prep-dday-big');
  await pp.page.evaluate(() => window.scrollTo(0, 60));
  await pp.page.waitForTimeout(200);
  const p0 = await prep(pp.page);
  await night(pp.page, 10 * HOUR); // 1/5 아침 7시
  await until(pp.page, async () => (await prep(pp.page)).big !== p0.big, 3000);
  const p1 = await prep(pp.page);
  check(/2일/.test(p0.big) && p0.label === '다음 일정' && /1일/.test(p1.big) && p1.label === '오늘 일정' && p1.y === p0.y && p1.chips === p0.chips && p1.tab === p0.tab,
    `가기 전 준비: 켠 채 밤을 넘기고 돌아오면 남은 날과 「오늘 일정」이 새 날 것이다. 쪽 · 칩 줄은 그대로다 ("${p0.big} · ${p0.label}" → "${p1.big} · ${p1.label}" · 쪽 ${p0.y} → ${p1.y} · 칩 줄 ${p0.chips} → ${p1.chips})`);
  await pp.page.locator('.prep-tabs button', { hasText: '일정' }).click(); // 사람이 일정 갈래를 누른다
  await pp.page.waitForTimeout(300);
  const p2 = await prep(pp.page);
  await night(pp.page, 24 * HOUR); // 1/6 아침
  await until(pp.page, async () => (await prep(pp.page)).tags !== p2.tags, 3000);
  const p3 = await prep(pp.page);
  check(/^1\/5[^=]*=오늘$/.test(p2.tags) && /^1\/6[^=]*=오늘$/.test(p3.tags) && p3.tab === '일정' && p3.y === p2.y,
    `가기 전 준비 · 일정: 「오늘」 꼬리표가 다음 날로 옮겨 가고, 보던 갈래와 쪽 자리는 그대로다 (${p2.tags} → ${p3.tags} · 갈래 ${p3.tab} · 쪽 ${p2.y} → ${p3.y})`);
  t.info(`7번(가기 전 준비): "${p0.big} · ${p0.label}" → "${p1.big} · ${p1.label}" · 일정의 꼬리표 ${p2.tags} → ${p3.tags} · 쪽 ${p0.y} → ${p1.y}`);
  // 챙길 것에 한 줄을 쓰는 중이면 다 쓸 때까지 다시 그리지 않는다(쓰던 글과 커서가 그대로다).
  await pp.page.locator('.prep-tabs button', { hasText: '챙길 것' }).click();
  await pp.page.waitForTimeout(300);
  const addBox = pp.page.locator('.prep-add input');
  await addBox.click();
  await pp.page.keyboard.type('지어낸 챙길 것');
  await night(pp.page, 24 * HOUR);
  await pp.page.waitForTimeout(400);
  const held = await pp.page.evaluate(() => ({ on: document.activeElement === document.querySelector('.prep-add input'), text: document.querySelector('.prep-add input')?.value }));
  await pp.page.keyboard.type(' 이어 씀');
  const held2 = await addBox.inputValue();
  check(held.on && held.text === '지어낸 챙길 것' && held2 === '지어낸 챙길 것 이어 씀', `가기 전 준비 · 챙길 것: 한 줄을 쓰는 중에 날이 바뀌어도 쓰던 글과 커서가 그대로다 (칸에 손 ${held.on} · "${held2}")`);
  await pp.context.close();

  // ---- 8. 지도의 갈 곳 동선: 굵은 선(오늘 차례)과 「다음 갈 곳」이 날을 따라온다. 지도는 움직이지 않는다.
  //   날짜가 정해진 고름에만 차례 선이 그려진다(날을 정하는 화면은 없어졌고, 전에 정해 둔 폰의 자료에 남아 있다).
  const exAll = (await t.json('data/exhibitors.json')).ex;
  const byName = new Map(exAll.map((row) => [row[1], row]));
  const FIRMS = ['LG Electronics', 'Waymo', 'Qualcomm', '1NCE', '2Pi'].map((n) => byName.get(n)).filter((row) => row && /^\d+@LVCC_/.test(row[7]?.[0] || ''));
  check(FIRMS.length === 5, `시험에 쓸 회사 다섯(LVCC에 번호 부스가 있는 곳)이 자료에 있다 (${FIRMS.length})`);
  const PICKS = FIRMS.map((row, i) => ({ id: row[0], day: i < 3 ? 1 : 2 })); // 1/6에 셋, 1/7에 둘
  const ME = { nick: '시험', tag: 'stu', line: '', github: '', discord: '' };
  const names1 = FIRMS.slice(0, 3).map((row) => row[1]), names2 = FIRMS.slice(3).map((row) => row[1]);
  for (const kind of ['2d', 'auto']) {
    const mp = await plain('2027-01-06T21:00:00-08:00', { 'profile.v1': ME, 'interests.v1': PICKS, 'mapHint.v1': 1, 'mapRough.v1': 1 }, { route: false, map: kind, init: GEO });
    await openAt(mp.page, '#/map', '.map-frame .map, .map-frame canvas');
    const band = (page) => page.evaluate(() => { const n = document.querySelector('.nav-head'); return n && !n.closest('[hidden]') ? n.textContent : ''; });
    const bold = (page) => page.evaluate(() => [...document.querySelectorAll('.map polyline[data-today="1"]')].map((n) => n.getAttribute('points')).join('|'));
    await until(mp.page, async () => /다음 갈 곳/.test(await band(mp.page)) && (kind !== '2d' || !!(await bold(mp.page))), 8000);
    await mp.page.waitForTimeout(1500); // 지도가 다 선다
    const m0 = { band: await band(mp.page), bold: await bold(mp.page), view: await view(mp.page) };
    await night(mp.page, 10 * HOUR);
    await until(mp.page, async () => (await band(mp.page)) !== m0.band, 3000);
    await mp.page.waitForTimeout(700);
    const m1 = { band: await band(mp.page), bold: await bold(mp.page), view: await view(mp.page) };
    const in1 = names1.some((n) => m0.band.includes(n)), in2 = names2.some((n) => m1.band.includes(n));
    check(in1 && in2 && (kind !== '2d' || (!!m0.bold && !!m1.bold && m1.bold !== m0.bold)) && m1.view === m0.view,
      `지도(${kind === '2d' ? '2D' : '3D'}): 켠 채 밤을 넘기고 돌아오면 「다음 갈 곳」${kind === '2d' ? '과 굵은 동선' : ''}이 새 날 것이고 지도는 그대로다 ("${m0.band.slice(0, 26)}" → "${m1.band.slice(0, 26)}"${kind === '2d' ? ` · 굵은 선 ${m1.bold !== m0.bold ? '바뀜' : '그대로'}` : ''} · 보는 곳 ${m1.view === m0.view ? '같다' : `${m0.view} → ${m1.view}`})`);
    t.info(`8번(지도 ${kind === '2d' ? '2D' : '3D'}): "${m0.band.slice(0, 40)}" → "${m1.band.slice(0, 40)}" · 보는 곳 ${m0.view} → ${m1.view}`);
    await mp.context.close();
  }

  // 날이 바뀐 뒤 돌아온 신호보다 위치가 먼저 온다: 위치가 올 때마다 걸은 길의 글은 새 날로 다시 적힌다.
  // 그래도 그 뒤의 신호에, 「오늘 동선」(R85)을 골라 둔 지도는 새 날의 동선 · 칩 · 띠로 넘어가야 한다. 동선은 지어낸 것이다.
  {
    const stop = (id, row) => ({ id, 글: `연습 ${id}`, 부스: row[7][0] });
    const PLAN = [{ 날: '2027-01-06', 줄: [stop('a1', FIRMS[0]), stop('a2', FIRMS[1])] }, { 날: '2027-01-07', 줄: [stop('b1', FIRMS[3]), stop('b2', FIRMS[4])] }];
    const shift = shiftTo('2027-01-06T21:00:00-08:00');
    const gp = await plain('2027-01-06T21:00:00-08:00', { 'profile.v1': ME, 'stops.v1': PLAN, 'mapHint.v1': 1, 'mapRough.v1': 1 }, { map: '2d', init: GEO });
    await openAt(gp.page, '#/map', '.chip-go[data-day]');
    const seen = () => gp.page.evaluate(() => ({
      chips: [...document.querySelectorAll('.chip-go[data-day]')].map((c) => `${c.textContent}${c.getAttribute('aria-pressed') === 'true' ? '*' : ''}`).join(' '),
      rows: [...document.querySelectorAll('.stops-part .stop-row')].map((b) => b.dataset.stop).join(' '),
      band: document.querySelector('.nav-head')?.textContent || '',
    }));
    await startFollow(gp.page);
    let at = await move(gp.page, [C1[0] + 60, C1[1] + 520], [1, 0], 1.4, 6, shift);
    await gp.page.locator('.chip-go', { hasText: '오늘 동선' }).click();
    await gp.page.waitForTimeout(1500);
    const before = await seen();
    await sleep(gp.page, 10 * HOUR); // 날짜만 넘어간다(신호 없음)
    clock += 120 * 1000;
    at = await move(gp.page, at, [1, 0], 1.4, 4, shift + 10 * HOUR);
    await gp.page.evaluate(() => window.dispatchEvent(new Event('focus')));
    // 아래 띠는 걷는 모습이 도는 중이면 그것이 끝난 뒤에 새 날 것으로 그려진다(지도를 붙든 채, #148). 줄과 띠를 다 기다린다.
    await until(gp.page, async () => { const s = await seen(); return s.rows !== before.rows && /연습 b1/.test(s.band); }, 5000);
    const after = await seen();
    check(before.rows === 'a1 a2' && after.rows === 'b1 b2' && /오늘 동선\*/.test(after.chips) && /연습 b1/.test(after.band),
      `지도(2D): 날이 바뀐 직후 돌아온 신호보다 위치가 먼저 와도 「오늘 동선」이 새 날 것이 된다 (줄 ${before.rows} → ${after.rows} · 칩 ${before.chips} → ${after.chips} · 띠 "${after.band.slice(0, 30)}")`);
    await gp.context.close();
  }

  // 새 날에 갈 곳이 없으면 아래 띠가 사라지고,어제 갈 곳이 없었으면 새로 생긴다. 사람이 누른 것이 아니니 그때도 지도는 화면에서 그 자리다.
  //   2D는 보는 네모가 같은지, 3D는 땅의 한 점이 화면의 같은 자리에 있는지 본다(3D의 카메라 값은 보이는 자리의 가운데를 따라 바뀐다).
  const bandOf = (page) => page.evaluate(() => { const n = document.querySelector('.nav-head'); return n && !n.closest('[hidden]') ? n.textContent : ''; });
  const placeOf = (page, at) => page.evaluate(async (pt) => {
    const pg = document.querySelector('#view > .page');
    if (!pg.three?.getCam) return { at: null, screen: [...pg.mapApi.view].map((n) => n.toFixed(1)).join(',') };
    const { screenOf } = await import('./mapfeel.js');
    const cam = pg.three.getCam();
    const g = pt || [cam.x, cam.z];
    return { at: g, screen: screenOf(cam, pg.three.anchor(), g[0], g[1]).map((n) => n.toFixed(1)).join(',') };
  }, at);
  for (const [word, day] of [['사라질', 1], ['생길', 2]]) {
    for (const kind of ['2d', 'auto']) {
      const mp = await plain('2027-01-06T21:00:00-08:00', { 'profile.v1': ME, 'interests.v1': FIRMS.slice(0, 3).map((row) => ({ id: row[0], day })), 'mapHint.v1': 1, 'mapRough.v1': 1 }, { route: false, map: kind, init: GEO });
      await openAt(mp.page, '#/map', '.map-frame .map, .map-frame canvas');
      await mp.page.waitForTimeout(2500); // 지도가 다 서고 띠가 선다
      const b0 = await bandOf(mp.page), g0 = await placeOf(mp.page, null);
      await night(mp.page, 10 * HOUR);
      await until(mp.page, async () => (await bandOf(mp.page)) !== b0, 3000);
      await mp.page.waitForTimeout(700);
      const b1 = await bandOf(mp.page), g1 = await placeOf(mp.page, g0.at);
      const turned = day === 1 ? /다음 갈 곳/.test(b0) && b1 === '' : b0 === '' && /다음 갈 곳/.test(b1);
      check(turned && g1.screen === g0.screen,
        `지도(${kind === '2d' ? '2D' : '3D'}): 날이 바뀌어 아래 띠가 ${word} 때에도 지도는 화면에서 그 자리다 (띠 "${b0.slice(0, 16)}" → "${b1.slice(0, 16)}" · ${kind === '2d' ? '보는 네모' : '땅의 한 점이 화면에 놓인 자리'} ${g0.screen} → ${g1.screen})`);
      await mp.context.close();
    }
  }

  // 걷는 모습이 도는 중에 날이 바뀌어 아래 띠가 사라진다(띠는 걷는 모습이 끝날 때 다시 그려진다). 손으로 끌어 둔 지도는 그때도 화면에서 그 자리다.
  for (const kind of ['2d', 'auto']) {
    const mp = await plain('2027-01-06T21:00:00-08:00', { 'profile.v1': ME, 'interests.v1': FIRMS.slice(0, 3).map((row) => ({ id: row[0], day: 1 })), 'mapHint.v1': 1, 'mapRough.v1': 1 }, { route: false, map: kind, init: GEO });
    await openAt(mp.page, '#/map', '.map-frame .map, .map-frame canvas');
    const shift = shiftTo('2027-01-06T21:00:00-08:00');
    await startFollow(mp.page);
    let at = await move(mp.page, [C1[0] + 60, C1[1] + 520], [1, 0], 1.4, 4, shift);
    await mp.page.waitForTimeout(2800);
    const fbox = await mp.page.locator('.map-frame').boundingBox();
    await mp.page.mouse.move(fbox.x + 200, fbox.y + 300);
    await mp.page.mouse.down();
    await mp.page.mouse.move(fbox.x + 160, fbox.y + 340, { steps: 5 });
    await mp.page.mouse.up();
    await mp.page.waitForTimeout(2800); // 끈 뒤의 움직임 · 걷는 모습이 다 선다
    const b0 = await bandOf(mp.page), g0 = await placeOf(mp.page, null);
    const walked0 = await mp.page.evaluate(() => Number(document.querySelector('[data-walked]')?.dataset.walked) || 0);
    at = await move(mp.page, at, [1, 0], 1.4, 1, shift); // 걷는 모습이 2.5초 돈다
    await sleep(mp.page, 10 * HOUR);
    await mp.page.evaluate(() => window.dispatchEvent(new Event('focus'))); // 걷는 중에 날이 바뀐 것을 안다
    const bMid = await bandOf(mp.page);
    await until(mp.page, async () => (await bandOf(mp.page)) === '', 5000);
    await mp.page.waitForTimeout(900);
    const b1 = await bandOf(mp.page), g1 = await placeOf(mp.page, g0.at);
    const walked1 = await mp.page.evaluate(() => Number(document.querySelector('[data-walked]')?.dataset.walked) || 0);
    check(/다음 갈 곳/.test(b0) && /다음 갈 곳/.test(bMid) && b1 === '' && walked1 > walked0 && g1.screen === g0.screen,
      `지도(${kind === '2d' ? '2D' : '3D'}): 걷는 모습이 도는 중에 날이 바뀌어 아래 띠가 사라져도 끌어 둔 지도는 화면에서 그 자리다 (걷는 중 띠 ${bMid ? '있음' : '없음'} → 끝난 뒤 ${b1 ? '있음' : '없음'} · 걸음 ${walked0} → ${walked1} · ${kind === '2d' ? '보는 네모' : '땅의 한 점이 화면에 놓인 자리'} ${g0.screen} → ${g1.screen})`);
    t.info(`자정 · 걷는 중(${kind === '2d' ? '2D' : '3D'}): ${g0.screen} → ${g1.screen}`);
    await mp.context.close();
  }

  // 가기 전 준비 · 일정: 켠 채 날이 바뀌어도 묶음이 저절로 펴지거나 접히지 않는다(사람이 누르지 않은 이동 0). 「오늘」 꼬리표만 옮긴다.
  {
    const folds = (page) => page.evaluate(() => [...document.querySelectorAll('.prep-folds > .prep-fold')].map((li) => {
      const d = li.querySelector('details');
      return { day: li.querySelector('.prep-fold-day')?.textContent || '', open: d ? d.open : null, top: Math.round(li.getBoundingClientRect().top), tag: li.querySelector('.tag:not(.tag-slot)')?.textContent || '' };
    }));
    // 지어낸 내 목록: 날마다 줄이 든 일정(접히는 묶음). 실제 일정이 아니다.
    const day = (d, n) => ({ id: `s-${d}`, 날: `2027-01-0${d}`, 제목: `연습 날 ${d}`, 줄: Array.from({ length: n }, (_, i) => ({ 때: `${9 + i}:00`, 글: `연습 줄 ${i + 1}` })) });
    const LIST = { 묶음: [{ id: 'g', 제목: '연습 묶음', 줄: [{ id: 'r', 글: '연습 줄' }] }], 일정: [day(5, 3), day(6, 5), day(7, 5), day(8, 5)] };
    const sp = await plain('2027-01-06T21:00:00-08:00', { 'prepList.v1': LIST });
    await openAt(sp.page, '#/prep/sched', '.prep-folds');
    await sp.page.locator('.prep-fold[data-id="s-5"] summary').click(); // 사람이 어제 묶음을 펴 둔다
    await sp.page.waitForTimeout(200);
    const f0 = await folds(sp.page);
    await night(sp.page, 10 * HOUR); // 1/7 아침
    await until(sp.page, async () => (await folds(sp.page)).map((f) => f.tag).join() !== f0.map((f) => f.tag).join(), 3000);
    const f1 = await folds(sp.page);
    const tagged = (list) => list.find((f) => f.tag)?.day || '없음';
    const same = f0.length > 2 && f1.length === f0.length && f0.every((f, i) => f.open === f1[i].open && f.top === f1[i].top);
    const moved = f0.map((f, i) => `${f.day} ${f.open ? '펴짐' : '접힘'}→${f1[i]?.open ? '펴짐' : '접힘'} ${f1[i] ? f1[i].top - f.top : '?'}px`).join(' · ');
    check(same && tagged(f0) !== tagged(f1) && tagged(f1) !== '없음',
      `가기 전 준비 · 일정: 켠 채 날이 바뀌어도 묶음이 저절로 펴지거나 접히지 않고 줄이 밀리지 않는다 (「오늘」 ${tagged(f0)} → ${tagged(f1)} · ${moved})`);
    t.info(`자정 · 준비 일정: ${moved}`);
    await sp.context.close();

    // 긴 제목: 「오늘」 꼬리표가 붙고 떨어질 때 묶음 머리의 줄 수가 바뀌면 아래 줄이 움직인다. 제목 길이를 6 ~ 34자로 바꿔 가며 여러 밤을 넘긴다.
    //   제목은 지어낸 낱말이다. 폭은 360 · 390px.
    const WORD = '연습 일정 묶음 제목 낱말 하나 둘 셋 넷 다섯 여섯 일곱 여덟 아홉';
    const title = (n) => WORD.slice(0, n).trim();
    const LENS = [6, 9, 12, 14, 15, 16, 18, 20, 23, 26, 30, 34];
    const longDay = (i) => ({ id: `l-${i}`, 날: `2027-01-${String(4 + i).padStart(2, '0')}`, 제목: title(LENS[i]), 줄: [{ 때: '09:00', 글: '연습 줄' }] });
    const LONG = { 묶음: [{ id: 'g', 제목: '연습 묶음', 줄: [{ id: 'r', 글: '연습 줄' }] }], 일정: LENS.map((_, i) => longDay(i)) };
    for (const width of [390, 360]) {
      const lp = await plain('2027-01-03T21:00:00-08:00', { 'prepList.v1': LONG }, { width });
      await openAt(lp.page, '#/prep/sched', '.prep-folds');
      const bad = [];
      let prev = await folds(lp.page), nights = 0;
      for (let k = 0; k < LENS.length - 1; k += 1) {
        await night(lp.page, 24 * HOUR);
        await until(lp.page, async () => (await folds(lp.page)).map((f) => f.tag).join() !== prev.map((f) => f.tag).join(), 3000);
        await lp.page.waitForTimeout(150);
        const now = await folds(lp.page);
        if (now.map((f) => f.tag).join() !== prev.map((f) => f.tag).join()) nights += 1;
        const off = now.map((f, i) => f.top - prev[i].top).filter((d) => d !== 0);
        if (off.length || now.some((f, i) => f.open !== prev[i].open)) bad.push(`${tagged(now)} ${off.join('/') || '펴짐 바뀜'}px`);
        prev = now;
      }
      check(nights === LENS.length - 1 && bad.length === 0,
        `가기 전 준비 · 일정 (${width}px, 제목 ${LENS[0]} ~ ${LENS.at(-1)}자): 「오늘」 꼬리표가 옮겨 가도 묶음 머리 높이가 그대로라 아래 줄이 움직이지 않는다 (넘긴 자정 ${nights} · 움직인 자정 ${bad.length}${bad.length ? `: ${bad.join(', ')}` : ''})`);
      await lp.context.close();
    }
  }

  // ---- 9. 밖으로 나가는 요청이 없고, 앱 주소로 가는 요청에도 좌표가 없다
  const marks = [...new Set(fed.flatMap(([lat, lng]) => [lat.toFixed(3), lng.toFixed(3)]))];
  const leak = sent.filter((s) => marks.some((m) => s.includes(m)) || /[?&](lat|lng|lon|latitude|longitude)=/i.test(s));
  const out = sent.filter((s) => !s.split(' ')[1].startsWith(URL) && !/^(data|blob|about):/.test(s.split(' ')[1]));
  check(fed.length > 30 && sent.length > 0 && leak.length === 0 && out.length === 0 && sent.every((s) => s.startsWith('GET ')),
    `요청 ${sent.length}개가 모두 앱 주소로 가는 GET이고 좌표가 든 것이 없다 (넣은 위치 ${fed.length}개 · 좌표 든 요청 ${leak.length} · 밖으로 나간 요청 ${out.length})`);
  t.info(`9번: 요청 ${sent.length}개(모두 앱 주소 GET) · 넣은 위치 ${fed.length}개 · 좌표 든 요청 ${leak.length} · 밖으로 나간 요청 ${out.length}`);
});
