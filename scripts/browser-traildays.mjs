// 브라우저 시험: 걸은 길을 날마다 골라 본다 · 꽉 찬 폰이 들고 있던 길을 잃지 않는다(R83, 셋째 리뷰의 남는 약점 1 · 2 · 4).
//   1. 날의 이름은 걸은 곳의 날짜다: 라스베이거스 시간대의 폰으로 1/6 · 1/7에 걷고, 한국 시간대로 1/21에 열어도 1/6 · 1/7로 나온다. 날을 골라 그 날의 길과 걸은 거리를 본다.
//   2. 열흘 치 길(1/5 ~ 1/14)을 넣고 1/21에 연다: 날마다 고른다(누르기 · 키보드 · 화면 읽기의 이름). 처음은 가장 최근 날. 칩은 44px 넘는다.
//      지난 날을 보는 동안 걸어도 새 점은 오늘에 쌓이고 보던 날은 그대로다. 지도 안에서 주소가 바뀌어도 그대로고, 지도를 떠났다 오면 오늘부터다.
//   3. 길이 하루뿐이면 고르는 칸이 없다. 길이 없으면 앞 판의 글 그대로다.
//   4. 인터넷을 끊고도 날을 고른다. 앞 판(62d4350)이 남긴 꼴의 길은 날을 골라 봐도 글자 하나 안 바뀐다.
//   5. 저장 공간이 꽉 찬 채 지도 안에서 주소가 바뀌어도(#/map/at/…) 들고 있던 점과 알림이 남는다. 자리가 나면 모두 적는다.
//   6. 꽉 찬 폰의 알림이 사실을 말한다: 폰에 적힌 걸은 길이 없으면 「걸은 길 지우기」를 권하지 않고, 알림이 말한 대로 「내 기록」에서 지우면 들고 있던 길이 적힌다.
//      옛 길이 있으면 「걸은 길 지우기」 뒤의 길이 적힌다. 저장이 막힌 폰에는 막혔다고 말한다.
//   7. 390 · 1440, 밝게 · 어둡게, 글자 가장 크게에서 칩의 글자가 잘리지 않는다(--shots를 주면 그림을 남긴다).
//   8. 날 칩을 누른 적이 없으면 오늘을 따라간다: 어제 길만 있는 폰을 열고 걸으면 오늘 길이 생기는 때에 글 · 칩 · 그려진 길이 오늘로 넘어간다. 그때 지도 자리 · 배율 · 쪽 · 판은 그대로다.
//      「오늘」 칩을 누르면 다시 오늘을 따라간다. 자정을 넘기면 새 날의 길이 생길 때 새 날로 넘어가고, 사람이 누른 지난 날은 자정을 넘겨도 그대로다.
//   9. 「걸은 길 지우기」는 모든 날을 지운다. 날이 둘 넘으면 단추와 묻는 글이 며칠 치를 모두 지우는지 말한다.
// 위치는 꾸며서 넣는다(scripts/browser-trail.mjs와 같은 장치). 시험의 길은 지어낸 것이다.
// 쓰는 법: node scripts/browser-traildays.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<그림 폴더>]  (틀: scripts/lib-browser.mjs)

import { run } from './lib-browser.mjs';

const GEO = () => {
  window.__geo = { watches: new Map(), next: 0, watch: 0, once: 0, cleared: 0 };
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: {
    getCurrentPosition(_ok, bad) { window.__geo.once += 1; bad?.({ code: 2 }); },
    watchPosition(ok) { window.__geo.watch += 1; const id = ++window.__geo.next; window.__geo.watches.set(id, ok); return id; },
    clearWatch(id) { window.__geo.cleared += 1; window.__geo.watches.delete(id); },
  } });
};
// 폰의 날짜를 옮기는 장치: localStorage의 test.shift(ms)만큼 Date가 앞선다. 쪽을 열 때 읽는다.
const SHIFT = () => {
  let off = 0;
  try { off = Number(localStorage.getItem('test.shift')) || 0; } catch { /* 빈 쪽에는 저장소가 없다 */ }
  window.__shift = off; // 쪽이 열린 채로도 옮길 수 있다(자정을 넘기는 시험)
  const Real = Date;
  window.Date = class extends Real {
    constructor(...a) { if (a.length) super(...a); else super(Real.now() + window.__shift); }
    static now() { return Real.now() + window.__shift; }
  };
};
// 저장이 막힌 폰(쿠키를 막아 둠): localStorage를 건드리기만 해도 오류가 난다.
const BLOCK = () => { Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('The operation is insecure.', 'SecurityError'); } }); };

await run({ title: 'traildays', timeout: 25000 }, async (t) => {
  const URL = t.url;
  const check = t.check;
  const consoleErrors = [];
  const watch = (page) => page.on('console', (m) => { if (m.type() === 'error' && page.url().startsWith(URL) && !t.left(m.text()) && !/Failed to load resource/.test(m.text())) consoleErrors.push(m.text().slice(0, 160)); });
  const api = (page, fn, arg) => page.evaluate(([src, a]) => { const p = document.querySelector('#view > .page'); return new Function('t', 'm', 'a', `return (${src})(t, m, a)`)(p.three, p.mapApi, a); }, [fn.toString(), arg]);
  // 쪽을 새로 여는 것은 "다시 들어오기"로 한다(새로 고침은 앱이 스스로 한 번 더 열 수 있다). 앱이 스스로 다시 여는 것과 겹치면 한 번 더 한다.
  const open = async (page, hash = '#/map') => {
    for (let i = 0; ; i += 1) {
      try { await page.goto('about:blank'); await page.goto(`${URL}${hash}`); break; } catch (e) { if (i >= 2) throw e; await page.waitForTimeout(600); }
    }
    await page.locator('.map-frame .map').waitFor();
    await page.waitForTimeout(900);
  };
  // 앱 안에서 주소만 바꾼다(쪽을 새로 열지 않는다: 들고 있는 점은 쪽이 살아 있는 동안만 남는다).
  const hop = async (page, hash, wait = '.map-frame .map') => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForTimeout(700); await page.locator(wait).first().waitFor(); await page.waitForTimeout(700); };
  const raw = (page) => page.evaluate(() => localStorage.getItem('ces2027.trail.v1'));
  const trail = async (page) => JSON.parse((await raw(page)) || 'null');
  const points = (tr) => Object.values(tr?.days || {}).reduce((n, l) => n + l.length, 0);
  const feed = (page, x, z, acc, time) => page.evaluate(([px, pz, a, tm]) => {
    const g = document.querySelector('#view > .page').mapApi.places.geoRef;
    for (const ok of [...window.__geo.watches.values()]) ok({ coords: { latitude: g.lat - pz / g.mz, longitude: g.lng + px / g.mx, accuracy: a }, timestamp: tm });
  }, [x, z, acc, time]);
  const menu = async (page, size) => { await page.evaluate((s) => document.querySelector('#view > .page').mapApi.menu(s), size); await page.waitForTimeout(450); };
  const startFollow = async (page) => { await menu(page, 'full'); await page.getByRole('button', { name: '따라가기 켜기' }).click(); await menu(page, 'closed'); };
  const stopFollow = async (page) => { await page.locator('.map-follow button', { hasText: '끄기' }).click(); await page.waitForTimeout(300); };
  const say = (page) => page.locator('.me-part h3:has-text("걸은 길") + p').innerText();
  const meters = (text) => { const m = text.match(/걸은 길 ([\d.]+)(km|m)/); return m ? Number(m[1]) * (m[2] === 'km' ? 1000 : 1) : 0; };
  const spot = (page, key) => api(page, (th, m, k) => { const s = m.spots.get(k); return s ? [s.x, s.z] : null; }, key);
  // 날 칩: 줄이 보이는가 · 칩마다 [날 글자, 거리 글자, 이름, 눌림]
  const chips = (page) => page.evaluate(() => {
    const row = document.querySelector('.me-part .trail-days');
    if (!row || row.hidden || !row.getClientRects().length) return [];
    return [...row.querySelectorAll('button')].map((b) => ({ day: b.dataset.day, name: b.querySelector('.dc-day')?.textContent, far: b.querySelector('.dc-n')?.textContent, label: b.getAttribute('aria-label'), on: b.getAttribute('aria-pressed') === 'true' }));
  });
  const pick = async (page, day) => { await page.locator(`.me-part .trail-days button[data-day="${day}"]`).click(); await page.waitForTimeout(350); };
  const drawn = (page) => page.evaluate(() => [...document.querySelectorAll('#me-layer polyline.trail')].map((p) => p.getAttribute('points')).join('|'));
  const shown = async (page) => Number(await page.locator('.mapx').getAttribute('data-trail'));
  const setShift = (page, ms) => page.evaluate((v) => { if (v) localStorage.setItem('test.shift', String(v)); else localStorage.removeItem('test.shift'); }, ms);
  const shiftTo = (iso) => Date.parse(iso) - Date.now();
  // from에서 dir 쪽으로 초속 speed로 n번, 3초마다 위치를 넣는다. 위치의 때는 폰의 (옮긴) 지금에서 10분 전부터 흐른다.
  let clock = Date.now() - 600 * 1000;
  const move = async (page, from, dir, speed, n, { ahead = 0 } = {}) => {
    let at = from;
    for (let i = 0; i < n; i += 1) {
      clock += 3000;
      at = [at[0] + dir[0] * speed * 3, at[1] + dir[1] * speed * 3];
      await feed(page, at[0], at[1], 8, clock + ahead);
      await page.waitForTimeout(110);
    }
    return at;
  };
  const fill = (page) => page.evaluate(() => {
    let s = '';
    for (const size of [1 << 20, 1 << 16, 1 << 12, 1 << 8, 16, 1]) for (;;) { try { localStorage.setItem('test.fill', s + 'x'.repeat(size)); s += 'x'.repeat(size); } catch { break; } }
    return s.length;
  });
  const fullNote = async (page) => { const n = page.locator('.me-part .trail-full'); return (await n.isVisible().catch(() => false)) ? n.innerText() : ''; };

  // ---- 1. 라스베이거스 시간대의 폰으로 1/6 저녁 · 1/7 아침에 걷는다. 두 때 모두 한국 날짜로는 다음 날이다(1/6 20:00 = 한국 1/7 13:00, 1/7 10:00 = 한국 1/8 03:00).
  const lv = await t.phone({ map: '2d', init: GEO, timezoneId: 'America/Los_Angeles' });
  await lv.context.addInitScript(SHIFT);
  watch(lv.page);
  await open(lv.page);
  await api(lv.page, (th, m) => m.ensureHall('LVCC_C'));
  const C1 = await spot(lv.page, 'LVCC_C|21860');
  check(!!C1, '시험에 쓰는 부스(21860)가 자료에 있다');
  const S1 = shiftTo('2027-01-06T20:00:00-08:00'), S2 = shiftTo('2027-01-07T10:00:00-08:00');
  await setShift(lv.page, S1);
  await open(lv.page);
  await startFollow(lv.page);
  await move(lv.page, [C1[0] + 60, C1[1] + 300], [1, 0], 1.4, 20, { ahead: S1 });
  await stopFollow(lv.page);
  await setShift(lv.page, S2);
  await open(lv.page);
  await startFollow(lv.page);
  clock += 120 * 1000;
  await move(lv.page, [C1[0] + 60, C1[1] + 360], [1, 0], 1.4, 44, { ahead: S2 });
  await stopFollow(lv.page);
  const lvRaw = await raw(lv.page), lvTrail = JSON.parse(lvRaw || 'null');
  const lvKeys = Object.keys(lvTrail?.days || {}).sort();
  check(lvKeys.join() === '2027-01-06,2027-01-07', `현지 시간대의 폰으로 1/6 저녁 · 1/7 아침에 걸으면 폰에 1/6 · 1/7로 적힌다 (적힌 날: ${lvKeys.join(' · ') || '없음'})`);
  await lv.context.close();

  // 같은 저장값을 한국 시간대의 폰(1/21 오전 10시)으로 연다.
  const kr = await t.phone({ map: '2d', init: GEO, timezoneId: 'Asia/Seoul' });
  await kr.context.addInitScript(SHIFT);
  watch(kr.page);
  await open(kr.page);
  await kr.page.evaluate(([v, s]) => { localStorage.setItem('ces2027.trail.v1', v); localStorage.setItem('test.shift', String(s)); }, [lvRaw, shiftTo('2027-01-21T10:00:00+09:00')]);
  await open(kr.page);
  await menu(kr.page, 'full');
  const krNow = await kr.page.evaluate(() => { const d = new Date(); return `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}시 (UTC${-d.getTimezoneOffset() / 60 >= 0 ? '+' : ''}${-d.getTimezoneOffset() / 60})`; });
  const s1 = await say(kr.page), c1 = await chips(kr.page);
  check(/^1월 7일 걸은 길/.test(s1), `한국 시간대로 1/21에 열어도 가장 최근 길은 걸은 곳의 날짜(1월 7일)로 나온다 (폰의 지금 ${krNow} · "${s1.slice(0, 22)}")`);
  check(c1.length === 2 && c1[0].name === '1/6' && c1[1].name === '1/7' && c1[1].on && !c1[0].on, `길이 남은 날 둘(1/6 · 1/7)이 고르는 칩으로 나오고 가장 최근 날이 골라져 있다 (칩 ${c1.map((c) => `${c.name}${c.on ? '*' : ''}`).join(' ') || '없음'})`);
  if (c1.length === 2) await pick(kr.page, '2027-01-06');
  const s1b = await say(kr.page), c1b = await chips(kr.page), d1b = await drawn(kr.page);
  check(/^1월 6일 걸은 길/.test(s1b) && Math.abs(meters(s1b) - 84) <= 20 && c1b[0]?.on && d1b.length > 0, `1/6을 고르면 1월 6일의 길과 걸은 거리가 나온다 ("${s1b.slice(0, 22)}" · 그려진 줄 ${d1b ? d1b.split('|').length : 0}개)`);
  check((await raw(kr.page)) === lvRaw, '다른 시간대로 열어 날을 골라 봐도 폰에 적힌 길은 글자 하나 안 바뀐다');
  t.info(`1번(현지 시간대로 1/6 20시 · 1/7 10시에 걷고 한국 시간대 ${krNow}에 열기): 적힌 날 ${lvKeys.join(' · ')} · 화면 "${s1.slice(0, 22)}" · 칩 ${c1.map((c) => `${c.name} ${c.far}`).join(' | ') || '없음'}`);
  await kr.context.close();

  // 견줄 것(시험이 아니라 재 본 값): 폰의 시간대를 한국에 둔 채 현지에서 걸으면 어느 날로 적히나.
  const stuck = await t.phone({ map: '2d', init: GEO, timezoneId: 'Asia/Seoul' });
  await stuck.context.addInitScript(SHIFT);
  await open(stuck.page);
  await setShift(stuck.page, S2);
  await open(stuck.page);
  await startFollow(stuck.page);
  clock += 120 * 1000;
  await move(stuck.page, [C1[0] + 60, C1[1] + 300], [1, 0], 1.4, 20, { ahead: S2 });
  await stopFollow(stuck.page);
  t.info(`재 본 값(폰의 시간대를 한국에 둔 채 현지 1/7 10시에 걸음): 폰에 적힌 날 ${Object.keys((await trail(stuck.page))?.days || {}).join(' · ') || '없음'} — 폰의 날짜로 적는다`);
  await stuck.context.close();

  // ---- 2. 열흘 치 길(1/5 ~ 1/14)을 넣고 한국 시간대 1/21에 연다. i째 날은 30m 간격으로 (8 + 3i)점: 걸은 거리 210 · 300 · … · 1020m.
  const DAYS = Array.from({ length: 10 }, (_, i) => ({ key: `2027-01-${String(5 + i).padStart(2, '0')}`, name: `1/${5 + i}`, n: 8 + 3 * i, m: 30 * (7 + 3 * i) }));
  const seed = (base, days) => JSON.stringify({ days: Object.fromEntries(days.map((d, i) => {
    const at = Math.round(Date.parse(`${d.key}T10:00:00-08:00`) / 1000);
    return [d.key, Array.from({ length: d.n }, (_, j) => [Math.round((base[0] + 30 * j) * 10) / 10, Math.round((base[1] + 200 + 25 * i) * 10) / 10, at + 20 * j, 1])];
  })) });
  const TEN = seed(C1, DAYS);
  const p = await t.phone({ map: '2d', init: GEO, timezoneId: 'Asia/Seoul' });
  await p.context.addInitScript(SHIFT);
  watch(p.page);
  await open(p.page);
  const S21 = shiftTo('2027-01-21T10:00:00+09:00');
  await p.page.evaluate(([v, s]) => { localStorage.setItem('ces2027.trail.v1', v); localStorage.setItem('test.shift', String(s)); }, [TEN, S21]);
  await open(p.page);
  await menu(p.page, 'full');
  const s2 = await say(p.page), c2 = await chips(p.page);
  check(c2.length === 10 && c2.map((c) => c.name).join() === DAYS.map((d) => d.name).join() && c2.filter((c) => c.on).length === 1 && c2[9].on && /^1월 14일 걸은 길 1\.0km/.test(s2),
    `열흘 치 길을 1/21에 열면 날 칩 열 개(1/5 ~ 1/14)가 날짜 차례로 나오고, 처음은 가장 최근 날이다 (칩 ${c2.length}개 · "${s2.slice(0, 22)}")`);
  // 고른 칩이 칩 줄 안에 보인다 · 칩은 44px 넘는다 · 글자가 칩 밖으로 나가지 않는다.
  const fit = (page) => page.evaluate(() => {
    const row = document.querySelector('.me-part .trail-days');
    if (!row || row.hidden) return null;
    const r = row.getBoundingClientRect(), on = row.querySelector('[aria-pressed="true"]')?.getBoundingClientRect();
    const bs = [...row.querySelectorAll('button')].map((b) => {
      const q = b.getBoundingClientRect();
      const out = [...b.querySelectorAll('span')].some((sp) => { const g = sp.getBoundingClientRect(); return g.left < q.left - 0.5 || g.right > q.right + 0.5 || g.top < q.top - 0.5 || g.bottom > q.bottom + 0.5; });
      return { w: q.width, h: q.height, out };
    });
    const part = row.closest('.me-part').getBoundingClientRect();
    return { minW: Math.min(...bs.map((b) => b.w)), minH: Math.min(...bs.map((b) => b.h)), out: bs.filter((b) => b.out).length, onIn: !!on && on.left >= r.left - 1 && on.right <= r.right + 1, rowIn: r.left >= part.left - 1 && r.right <= part.right + 1 && r.right <= innerWidth + 1, pageWide: document.documentElement.scrollWidth <= innerWidth + 1 };
  });
  const f2 = await fit(p.page);
  check(!!f2 && f2.minW >= 44 && f2.minH >= 44 && f2.out === 0 && f2.onIn && f2.rowIn && f2.pageWide, `칩은 44px 넘고 글자가 칩 안에 있으며, 고른 칩이 칩 줄 안에 보이고 쪽이 옆으로 넘치지 않는다 (${f2 ? `가장 작은 칩 ${f2.minW.toFixed(0)}x${f2.minH.toFixed(0)} · 넘친 글자 ${f2.out} · 고른 칩 보임 ${f2.onIn} · 줄이 묶음 안 ${f2.rowIn}` : '칩 줄 없음'})`);
  // 날마다 골라 본다: 그 날의 이름 · 거리 · 길. 고르는 동안 쪽과 판은 저절로 구르지 않는다(칩 줄만 옆으로 민다).
  const rolls = (page) => page.evaluate(() => {
    let box = document.querySelector('.me-part .trail-days');
    while (box && !(box.scrollHeight > box.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
    return `${Math.round(window.scrollY)}/${box ? Math.round(box.scrollTop) : '-'}`;
  });
  await p.page.locator('.me-part .trail-days').scrollIntoViewIfNeeded().catch(() => {});
  await p.page.waitForTimeout(300);
  const roll0 = await rolls(p.page);
  const seen = [];
  for (const d of c2.length === 10 ? DAYS : []) {
    await pick(p.page, d.key);
    const s = await say(p.page), n = await shown(p.page), line = await drawn(p.page);
    seen.push({ d, ok: s.startsWith(`${d.name.replace('/', '월 ')}일 걸은 길`) && Math.abs(meters(s) - d.m) <= 50 && n === d.n && line.split(' ').length === d.n, s });
  }
  check(seen.length === 10 && seen.every((x) => x.ok), `날마다 고르면 그 날의 이름 · 걸은 거리 · 길이 나온다 (맞은 날 ${seen.filter((x) => x.ok).length}/10${seen.find((x) => !x.ok) ? ` · 틀린 날 "${seen.find((x) => !x.ok).s.slice(0, 24)}"` : ''})`);
  check((await raw(p.page)) === TEN, '날을 골라 보는 것만으로는 폰에 적힌 길이 바뀌지 않는다');
  const roll1 = await rolls(p.page);
  check(roll1 === roll0, `날을 열 번 고르는 동안 쪽과 판이 저절로 구르지 않는다 (쪽/판의 구른 자리 ${roll0} → ${roll1})`);
  // 키보드와 화면 읽기: 칩에 자리를 두고 Enter · Space로 고른다. 이름과 눌림이 화면 읽기에 간다.
  const group = p.page.getByRole('group', { name: '걸은 길을 볼 날' });
  const k5 = group.getByRole('button', { name: /^1월 5일 걸은 길 200m$/ }), k9 = group.getByRole('button', { name: /^1월 9일 걸은 길/ });
  await k5.focus().catch(() => {});
  await p.page.keyboard.press('Enter');
  await p.page.waitForTimeout(300);
  const sK1 = await say(p.page), pressed5 = await group.getByRole('button', { name: /^1월 5일 걸은 길/, pressed: true }).count();
  await k9.focus().catch(() => {});
  await p.page.keyboard.press('Space');
  await p.page.waitForTimeout(300);
  const sK2 = await say(p.page), pressedAll = await group.getByRole('button', { pressed: true }).count();
  check(/^1월 5일/.test(sK1) && pressed5 === 1 && /^1월 9일/.test(sK2) && pressedAll === 1, `키보드(Enter · Space)로도 날을 고르고, 칩의 이름(「1월 5일 걸은 길 200m」)과 눌림이 화면 읽기에 간다 ("${sK1.slice(0, 8)}" → "${sK2.slice(0, 8)}" · 눌린 칩 ${pressedAll}개)`);
  // 지난 날(1/9)을 보는 동안 걷는다: 새 점은 오늘(1/21)에 쌓이고 보던 날 · 글 · 길은 그대로다.
  const before = { s: await say(p.page), line: await drawn(p.page), n: await shown(p.page) };
  await startFollow(p.page);
  clock = Date.now() - 600 * 1000;
  await move(p.page, [C1[0] + 60, C1[1] + 520], [1, 0], 1.4, 20, { ahead: S21 });
  await stopFollow(p.page);
  await menu(p.page, 'full');
  const tr2 = await trail(p.page), after = { s: await say(p.page), line: await drawn(p.page), n: await shown(p.page) }, c2w = await chips(p.page);
  const todayPts = tr2?.days?.['2027-01-21']?.length || 0;
  check(todayPts >= 6 && DAYS.every((d) => JSON.stringify(tr2.days[d.key]) === JSON.stringify(JSON.parse(TEN).days[d.key])), `지난 날을 보는 동안 걸으면 새 점은 오늘(1/21)에 쌓이고 지난 날의 점은 그대로다 (오늘 ${todayPts}점)`);
  check(after.s === before.s && after.line === before.line && after.n === before.n && c2w.length === 11 && c2w[10].name === '오늘' && !c2w[10].on && c2w.find((c) => c.on)?.name === '1/9',
    `그동안 보던 날 · 글 · 그려진 길은 저절로 바뀌지 않고, 칩에 「오늘」이 생긴다 ("${after.s.slice(0, 18)}" · 칩 ${c2w.length}개 · 고른 칩 ${c2w.find((c) => c.on)?.name})`);
  // 지도 안에서 주소가 바뀌어도(회사 카드) 보던 날은 그대로다. 지도를 떠났다 오면 오늘부터다.
  await hop(p.page, '#/map/at/fixture-none');
  await menu(p.page, 'full');
  const sHop = await say(p.page);
  await hop(p.page, '#/find', '#view');
  await hop(p.page, '#/map');
  await menu(p.page, 'full');
  const sBack = await say(p.page), cBack = await chips(p.page);
  check(/^1월 9일/.test(sHop) && /^오늘 걸은 길/.test(sBack) && cBack.find((c) => c.on)?.name === '오늘', `지도 안에서 주소가 바뀌어도 보던 날(1/9)은 그대로고, 지도를 떠났다 오면 오늘부터다 (주소 바뀐 뒤 "${sHop.slice(0, 8)}" · 다녀온 뒤 "${sBack.slice(0, 10)}")`);
  t.info(`2번(열흘 치를 1/21에 열기): 칩 ${c2.map((c) => `${c.name} ${c.far}`).join(' | ')} · 걷고 난 뒤 오늘 ${todayPts}점`);
  await p.context.close();

  // ---- 3. 길이 하루뿐이면 고르는 칸이 없다. 길이 없으면 앞 판의 글 그대로다.
  const one = await t.phone({ map: '2d', init: GEO, timezoneId: 'Asia/Seoul' });
  await one.context.addInitScript(SHIFT);
  watch(one.page);
  await open(one.page);
  await menu(one.page, 'full');
  const s3a = await say(one.page), c3a = await chips(one.page), row3 = await one.page.locator('.me-part .trail-days').count();
  check(s3a === '걸은 길이 아직 없어요. 따라가기를 켜고 다니면 이 폰에만 남아요.' && c3a.length === 0, `길이 없으면 앞 판의 글 그대로고 고르는 칸이 없다 ("${s3a.slice(0, 20)}")`);
  await one.page.evaluate(([v, s]) => { localStorage.setItem('ces2027.trail.v1', v); localStorage.setItem('test.shift', String(s)); }, [seed(C1, DAYS.slice(2, 3)), S21]);
  await open(one.page);
  await menu(one.page, 'full');
  const s3b = await say(one.page), c3b = await chips(one.page);
  check(row3 === 1 && /^1월 7일 걸은 길/.test(s3b) && c3b.length === 0 && (await one.page.getByRole('button', { name: '1월 7일 걸은 길 보기' }).count()) === 1, `길이 하루뿐이면 고르는 칸을 보이지 않고 그 하루가 나온다 ("${s3b.slice(0, 20)}" · 보이는 칩 ${c3b.length}개)`);
  await one.context.close();

  // ---- 4. 인터넷을 끊고도 날을 고른다. 앞 판(62d4350)이 남긴 꼴(끊김 표시 · 지운 때가 든 것)도 그대로 읽는다.
  const off = await t.phone({ map: '2d', init: GEO, timezoneId: 'Asia/Seoul' });
  await off.context.addInitScript(SHIFT);
  watch(off.page);
  await open(off.page);
  const OLD = JSON.stringify({ days: {
    '2027-01-05': [[C1[0], C1[1] + 200, 1799172000, 1], [C1[0] + 25.5, C1[1] + 200, 1799172010, 1], [C1[0] + 40, C1[1] + 200.3, 1799172020, 2], [C1[0] + 300, C1[1] + 200, 1799172030, 1, 1], [C1[0] + 315, C1[1] + 200, 1799172040, 0]].map((q) => q.map((v, i) => (i < 2 ? Math.round(v * 10) / 10 : v))),
    '2027-01-06': [[C1[0], C1[1] + 240, 1799258400, 1], [C1[0] + 30, C1[1] + 240, 1799258420, 1], [C1[0] + 60, C1[1] + 240, 1799258440, 1]].map((q) => q.map((v, i) => (i < 2 ? Math.round(v * 10) / 10 : v))),
  }, cleared: Date.parse('2027-01-04T09:00:00-08:00') });
  await off.page.evaluate(([v, s]) => { localStorage.setItem('ces2027.trail.v1', v); localStorage.setItem('test.shift', String(s)); }, [OLD, S21]);
  await off.page.evaluate(async () => { await navigator.serviceWorker?.ready; });
  await off.page.waitForTimeout(2500); // 인터넷 없이 열 것을 다 담을 때까지
  await off.context.setOffline(true);
  let offOpen = true;
  try { await open(off.page); } catch { offOpen = false; }
  const s4 = offOpen ? (await menu(off.page, 'full'), await say(off.page)) : '';
  if (offOpen && (await chips(off.page)).length === 2) await pick(off.page, '2027-01-05');
  const s4b = offOpen ? await say(off.page) : '', raw4 = offOpen ? await raw(off.page) : '';
  check(offOpen && /^1월 6일 걸은 길 60m/.test(s4) && /^1월 5일 걸은 길/.test(s4b), `인터넷을 끊고도 지도가 열리고 날을 고른다 ("${s4.slice(0, 16)}" → "${s4b.slice(0, 16)}")`);
  check(raw4 === OLD, '앞 판이 남긴 꼴의 길은 날을 골라 봐도 글자 하나 안 바뀐다');
  await off.context.setOffline(false);
  await off.context.close();

  // ---- 5. 저장 공간이 꽉 찬 채 지도 안에서 주소가 바뀌어도 들고 있던 점과 알림이 남는다 (셋째 리뷰의 남는 약점 1)
  const h = await t.phone({ map: '2d', init: GEO });
  watch(h.page);
  await open(h.page);
  await startFollow(h.page);
  clock = Date.now() - 600 * 1000;
  let H1 = await move(h.page, [C1[0] + 60, C1[1] + 300], [1, 0], 1.4, 20); // 꽉 차기 전: 폰에 적힌다
  await stopFollow(h.page);
  const stored5 = points(await trail(h.page));
  const filled = await fill(h.page);
  await startFollow(h.page);
  H1 = await move(h.page, H1, [1, 0], 1.4, 44);
  await menu(h.page, 'full');
  // 폰에 적힌 점은 주소를 바꾸기 바로 전에 다시 센다(브라우저에 따라 꽉 채운 뒤에도 몇 점은 더 적힌다).
  const n5a = await shown(h.page), note5a = await fullNote(h.page), m5a = meters(await say(h.page)), disk5a = points(await trail(h.page));
  await hop(h.page, '#/map/at/fixture-none');
  await menu(h.page, 'full');
  const n5b = await shown(h.page), note5b = await fullNote(h.page), m5b = meters(await say(h.page)), disk5 = points(await trail(h.page));
  check(stored5 >= 6 && n5a > disk5a && /꽉 차/.test(note5a), `저장 공간이 꽉 차면 못 적은 점을 들고 있고 알린다 (폰에 ${disk5a}점 · 화면에 ${n5a}점)`);
  check(n5b === n5a && m5b === m5a && /꽉 차/.test(note5b) && disk5 === disk5a, `그 채로 지도 안에서 주소가 바뀌어도(#/map/at/…) 들고 있던 점과 알림이 남는다 (주소 바뀌기 전 ${n5a}점 ${m5a}m → 뒤 ${n5b}점 ${m5b}m · 알림 ${note5b ? '있음' : '없음'} · 폰에는 ${disk5}점)`);
  // 자리가 나면 들고 있던 점까지 모두 적는다(다시 걷지 않아도, 지도가 다시 그려질 때).
  await h.page.evaluate(() => localStorage.removeItem('test.fill'));
  await hop(h.page, '#/map');
  await menu(h.page, 'full');
  const disk5c = points(await trail(h.page)), note5c = await fullNote(h.page);
  check(disk5c === n5a && !note5c, `자리가 나면 들고 있던 점까지 모두 적고 알림이 사라진다 (폰에 ${disk5c}점 · 화면에 있던 ${n5a}점)`);
  t.info(`5번(84m를 적은 뒤 ${(filled / 1e6).toFixed(2)}M 글자로 꽉 채우고 185m를 더 걸은 다음 주소를 바꿈): 폰에 ${disk5a}점 · 들고 있는 것까지 ${n5a}점 → 주소 바뀐 뒤 ${n5b}점 · 비운 뒤 폰에 ${disk5c}점`);
  await h.context.close();

  // ---- 6-가. 폰에 적힌 걸은 길이 없는 채 꽉 찼다: 「걸은 길 지우기」를 권하지 않는다. 알림이 말한 대로 「내 기록」에서 지우면 들고 있던 길이 적힌다 (남는 약점 2)
  const e = await t.phone({ map: '2d', init: GEO });
  watch(e.page);
  await open(e.page);
  await e.page.evaluate(() => {
    localStorage.setItem('ces2027.profile.v1', JSON.stringify({ name: '시험 사람', tag: 'stu' }));
    localStorage.setItem('ces2027.diary.v1', JSON.stringify([{ id: 'test-entry-1', date: '2027-01-06', company: '지어낸 회사', saw: '지어낸 글 '.repeat(800), felt: '', draft: false }]));
  });
  await open(e.page);
  await fill(e.page);
  await startFollow(e.page);
  clock = Date.now() - 600 * 1000;
  await move(e.page, [C1[0] + 60, C1[1] + 300], [1, 0], 1.4, 30);
  await menu(e.page, 'full');
  const note6 = await fullNote(e.page), n6 = await shown(e.page), disk6 = points(await trail(e.page));
  check(/꽉 차/.test(note6) && disk6 === 0 && !/걸은 길 지우기"를 누르면|눌러 옛 길을 지우면/.test(note6) && /지우기"로는 자리가 나지 않아요/.test(note6) && /"내 기록"에서/.test(note6),
    `걸은 길을 한 번도 못 적은 채 꽉 찬 폰에는 「걸은 길 지우기」를 권하지 않고 「내 기록」에서 자리를 내라고 한다 ("${note6.slice(0, 70) || '알림 없음'}…")`);
  // 알림이 말한 대로 한다: 내 기록에서 기록 하나를 지우고 지도로 돌아온다(쪽을 새로 열지 않는다).
  await hop(e.page, '#/record/edit/test-entry-1', '#view');
  const del = e.page.getByRole('button', { name: '이 기록 지우기' });
  const canDel = await del.count();
  if (canDel) { await del.click(); await e.page.waitForTimeout(700); await e.page.getByRole('button', { name: '정말 지우기' }).click(); await e.page.waitForTimeout(600); }
  const diaryLeft = await e.page.evaluate(() => JSON.parse(localStorage.getItem('ces2027.diary.v1') || '[]').length);
  await hop(e.page, '#/map');
  await menu(e.page, 'full');
  const disk6b = points(await trail(e.page)), note6b = await fullNote(e.page);
  check(canDel === 1 && diaryLeft === 0 && n6 >= 8 && disk6b === n6 && !note6b, `알림이 말한 대로 「내 기록」에서 기록을 지우고 지도로 돌아오면 들고 있던 길이 모두 적힌다 (들고 있던 ${n6}점 → 폰에 ${disk6b}점 · 알림 ${note6b ? '남음' : '사라짐'})`);
  t.info(`6-가(걸은 길이 없는 채 꽉 참): 알림 "${note6}"`);
  await e.context.close();

  // ---- 6-나. 옛 길이 폰에 있는 채 꽉 찼다: 「걸은 길 지우기」를 누르면 그 뒤의 길이 적힌다(알림 그대로).
  const g = await t.phone({ map: '2d', init: GEO });
  watch(g.page);
  await open(g.page);
  await startFollow(g.page);
  clock = Date.now() - 600 * 1000;
  let G1 = await move(g.page, [C1[0] + 60, C1[1] + 300], [1, 0], 1.4, 60);
  await stopFollow(g.page);
  await fill(g.page);
  await startFollow(g.page);
  G1 = await move(g.page, G1, [1, 0], 1.4, 30);
  await menu(g.page, 'full');
  const note7 = await fullNote(g.page);
  await g.page.getByRole('button', { name: '걸은 길 지우기' }).click();
  await g.page.getByRole('button', { name: '한 번 더 누르면 지워요' }).click();
  await menu(g.page, 'closed');
  await move(g.page, [G1[0], G1[1] + 40], [1, 0], 1.4, 30);
  await stopFollow(g.page);
  await menu(g.page, 'full');
  const disk7 = points(await trail(g.page)), note7b = await fullNote(g.page);
  check(/꽉 차/.test(note7) && /"걸은 길 지우기"를 누르면/.test(note7) && /"내 기록"에서/.test(note7) && disk7 >= 6 && !note7b, `옛 길이 있는 채 꽉 찬 폰에서는 알림대로 「걸은 길 지우기」 뒤의 길이 적힌다 (지운 뒤 폰에 ${disk7}점 · 알림 ${note7b ? '남음' : '사라짐'})`);
  t.info(`6-나(옛 길이 있는 채 꽉 참): 알림 "${note7}"`);
  await g.context.close();

  // ---- 6-다. 저장이 막힌 폰(쿠키를 막아 둠): 꽉 찼다고 하지 않고 막혔다고 말한다.
  const b = await t.phone({ map: '2d', init: GEO });
  await b.context.addInitScript(BLOCK);
  await open(b.page);
  await startFollow(b.page);
  clock = Date.now() - 600 * 1000;
  await move(b.page, [C1[0] + 60, C1[1] + 300], [1, 0], 1.4, 30);
  await menu(b.page, 'full');
  const note8 = await fullNote(b.page), m8 = meters(await say(b.page));
  check(/저장이 막혀/.test(note8) && !/꽉 차/.test(note8) && m8 >= 50, `저장이 막힌 폰에는 꽉 찼다고 하지 않고 막혔다고 알리며, 걸은 길은 화면에 보인다 ("${note8.slice(0, 40) || '알림 없음'}…" · ${m8}m)`);
  t.info(`6-다(저장이 막힌 폰): 알림 "${note8}"`);
  await b.context.close();

  // ---- 7. 390 · 1440, 밝게 · 어둡게, 글자 기본 · 가장 크게: 칩의 글자가 잘리지 않는다. 그림은 --shots를 줄 때 남긴다.
  const looks = [];
  for (const [width, height] of [[390, 844], [1440, 900]]) for (const theme of ['light', 'dark']) for (const size of [1, 4]) {
    const v = await t.phone({ width, height, map: '2d', init: GEO, timezoneId: 'Asia/Seoul', colorScheme: theme });
    await v.context.addInitScript(SHIFT);
    watch(v.page);
    await open(v.page);
    await v.page.evaluate(([raw10, s, th, sz]) => {
      localStorage.setItem('ces2027.trail.v1', raw10);
      localStorage.setItem('test.shift', String(s));
      localStorage.setItem('ces2027.theme.v1', JSON.stringify(th));
      localStorage.setItem('ces2027.text.v1', JSON.stringify(sz));
    }, [TEN, S21, theme, size]);
    await open(v.page);
    await menu(v.page, 'full');
    const name = `${width}-${theme === 'light' ? '밝게' : '어둡게'}-${size === 4 ? '글자가장크게' : '글자기본'}`;
    await v.page.locator('.me-part .trail-days').scrollIntoViewIfNeeded().catch(() => {});
    await v.page.waitForTimeout(250);
    const f0 = await fit(v.page);
    await t.shot(v.page, `${name}-처음`);
    // 날마다 골라 본다: 판의 그림과(글자 기본일 때는) 판을 접은 지도의 그림.
    const fits = [f0];
    let said = 0;
    for (const d of f0 ? DAYS : []) {
      await pick(v.page, d.key);
      fits.push(await fit(v.page));
      if ((await say(v.page)).startsWith(`${d.name.replace('/', '월 ')}일 걸은 길`)) said += 1;
      await t.shot(v.page, `${name}-판-${d.name.replace('/', '월')}일`);
      if (size === 1) {
        await menu(v.page, 'closed');
        await t.shot(v.page, `${name}-지도-${d.name.replace('/', '월')}일`);
        await menu(v.page, 'full');
        await v.page.locator('.me-part .trail-days').scrollIntoViewIfNeeded().catch(() => {});
        await v.page.waitForTimeout(200);
      }
    }
    const worst = fits.find((f) => !f || !(f.minW >= 44 && f.minH >= 44 && f.out === 0 && f.onIn && f.rowIn && f.pageWide));
    looks.push({ name, ok: fits.length === 11 && worst === undefined && said === 10, f: worst === undefined ? f0 : worst });
    await v.context.close();
  }
  const bad = looks.filter((l) => !l.ok);
  check(looks.length === 8 && bad.length === 0, `390 · 1440, 밝게 · 어둡게, 글자 기본 · 가장 크게 여덟 화면에서 날마다 골라도 칩이 44px 넘고 글자가 잘리지 않으며 고른 칩이 보인다 (맞은 화면 ${looks.length - bad.length}/8${bad.length ? ` · 틀린 화면 ${bad.map((l) => `${l.name}${l.f ? `(가장 작은 칩 ${l.f.minW.toFixed(0)}x${l.f.minH.toFixed(0)} · 넘친 글자 ${l.f.out} · 고른 칩 보임 ${l.f.onIn} · 줄 안 ${l.f.rowIn} · 쪽 안 넘침 ${l.f.pageWide})` : '(칩 줄 없음)'}`).join(' | ')}` : ''})`);

  // ---- 8. 날 칩을 누른 적이 없으면 오늘을 따라간다 (어제 길만 있는 폰: 칩도 없다)
  const view = (page) => api(page, (th, m) => [...m.view]);
  const same = (a, b) => !!a && !!b && a.every((n, i) => Math.abs(n - b[i]) < 0.5);
  const DAYMS = 86400000;
  const y = await t.phone({ map: '2d', init: GEO, timezoneId: 'Asia/Seoul', route: false });
  await y.context.addInitScript(SHIFT);
  watch(y.page);
  await open(y.page);
  const YDAY = [{ key: '2027-01-20', name: '1/20', n: 12, m: 330 }];
  await y.page.evaluate(([v, s]) => { localStorage.setItem('ces2027.trail.v1', v); localStorage.setItem('test.shift', String(s)); }, [seed(C1, YDAY), S21]);
  await open(y.page);
  await menu(y.page, 'full');
  await y.page.getByRole('button', { name: '1월 20일 걸은 길 보기' }).click(); // 어제 길을 지도에 그려 둔다(날 칩을 누른 것이 아니다)
  await y.page.getByRole('button', { name: '따라가기 켜기' }).click();
  await menu(y.page, 'closed');
  clock = Date.now() - 600 * 1000;
  let Y1 = await move(y.page, [C1[0] + 60, C1[1] + 520], [1, 0], 1.4, 1, { ahead: S21 }); // 첫 위치: 내 자리로 가까이 간다
  await y.page.waitForTimeout(2800);
  // 손으로 지도를 끌어 둔다: 그 뒤로는 보는 곳이 나를 따라오지 않으니, 지도가 움직이면 날이 넘어간 탓이다.
  const ybox = await y.page.locator('.map-frame').boundingBox();
  await y.page.mouse.move(ybox.x + 200, ybox.y + 300);
  await y.page.mouse.down();
  await y.page.mouse.move(ybox.x + 150, ybox.y + 350, { steps: 5 });
  await y.page.mouse.up();
  await y.page.waitForTimeout(1200);
  await menu(y.page, 'full');
  await y.page.locator('.me-part h3:has-text("걸은 길")').scrollIntoViewIfNeeded().catch(() => {});
  await y.page.waitForTimeout(400);
  const y0 = { s: await say(y.page), line: await drawn(y.page), v: await view(y.page), roll: await rolls(y.page), chips: (await chips(y.page)).length };
  let fed = 0;
  for (; fed < 14 && !/^오늘 걸은 길/.test(await say(y.page)); fed += 1) Y1 = await move(y.page, Y1, [1, 0], 1.4, 1, { ahead: S21 });
  // 그려진 길은 걷는 모습(길어야 2.5초)이 끝날 때 다시 그린다: 바뀔 때까지 기다린다.
  for (let i = 0; i < 16 && (await drawn(y.page)) === y0.line; i += 1) await y.page.waitForTimeout(250);
  const y1 = { s: await say(y.page), line: await drawn(y.page), v: await view(y.page), roll: await rolls(y.page), chips: await chips(y.page) };
  check(/^1월 20일 걸은 길/.test(y0.s) && y0.chips === 0 && y0.line.split(' ').length === 12, `어제 길만 있는 폰을 열면 어제가 보이고 고르는 칸은 없다 ("${y0.s.slice(0, 16)}")`);
  check(/^오늘 걸은 길/.test(y1.s) && y1.chips.length === 2 && y1.chips[1].name === '오늘' && y1.chips[1].on && !y1.chips[0].on && y1.line !== y0.line && y1.line.length > 0,
    `날 칩을 누르지 않은 채 걸으면 오늘 길이 생기는 때에 글 · 눌린 칩 · 그려진 길이 오늘로 넘어간다 ("${y0.s.slice(0, 12)}" → "${y1.s.slice(0, 12)}" · 칩 ${y1.chips.map((c) => `${c.name}${c.on ? '*' : ''}`).join(' ') || '없음'} · 위치 ${fed + 1}번째에)`);
  check(same(y0.v, y1.v) && y0.roll === y1.roll, `그때 지도 자리와 배율은 그대로고 쪽 · 판도 구르지 않는다 (보는 곳 ${y0.v.map((n) => n.toFixed(0)).join(',')} → ${y1.v.map((n) => n.toFixed(0)).join(',')} · 쪽/판 ${y0.roll} → ${y1.roll})`);
  // 지난 날(1/20)을 눌러 본 뒤 「오늘」 칩을 누르면 다시 오늘을 따라간다. 자정을 넘기면 새 날의 길이 생길 때 새 날로 넘어간다.
  await menu(y.page, 'closed');
  await stopFollow(y.page);
  await menu(y.page, 'full');
  if (y1.chips.length === 2) { await pick(y.page, '2027-01-20'); await pick(y.page, '2027-01-21'); }
  const sToday = await say(y.page);
  await y.page.evaluate((d) => { window.__shift += d; }, DAYMS); // 폰의 날짜가 1/22가 됐다(쪽은 그대로 열려 있다)
  await y.page.getByRole('button', { name: '따라가기 켜기' }).click();
  await menu(y.page, 'closed');
  clock += 120 * 1000;
  Y1 = await move(y.page, [Y1[0], Y1[1] + 40], [1, 0], 1.4, 1, { ahead: S21 + DAYMS });
  await menu(y.page, 'full');
  const sMid = await say(y.page), cMid0 = await chips(y.page);
  for (let i = 0; i < 14 && !/^오늘 걸은 길/.test(await say(y.page)); i += 1) Y1 = await move(y.page, Y1, [1, 0], 1.4, 1, { ahead: S21 + DAYMS });
  const sNext = await say(y.page), cNext = await chips(y.page);
  check(/^오늘 걸은 길/.test(sToday) && /^1월 21일 걸은 길/.test(sMid) && /^오늘 걸은 길/.test(sNext) && cNext.map((c) => c.name).join() === '1/20,1/21,오늘' && cNext[2].on,
    `「오늘」 칩을 누르면 오늘을 따라간다: 자정을 넘기면 그 날은 날짜로 불리고("${sMid.slice(0, 10)}"), 새 날의 길이 생기면 새 날로 넘어간다 ("${sNext.slice(0, 10)}" · 칩 ${cNext.map((c) => `${c.name}${c.on ? '*' : ''}`).join(' ')}${cMid0.length ? '' : ' · 자정 직후 칩 없음'})`);
  // 사람이 누른 지난 날은 자정을 넘기고 걸어도 그대로다.
  await menu(y.page, 'closed');
  await stopFollow(y.page);
  await menu(y.page, 'full');
  if (cNext.length === 3) await pick(y.page, '2027-01-20');
  await y.page.evaluate((d) => { window.__shift += d; }, DAYMS); // 1/23
  await y.page.getByRole('button', { name: '따라가기 켜기' }).click();
  await menu(y.page, 'closed');
  clock += 120 * 1000;
  await move(y.page, [Y1[0], Y1[1] + 40], [1, 0], 1.4, 14, { ahead: S21 + 2 * DAYMS });
  await menu(y.page, 'closed');
  await stopFollow(y.page);
  await menu(y.page, 'full');
  const sPin = await say(y.page), cPin = await chips(y.page), trPin = await trail(y.page);
  check(/^1월 20일 걸은 길/.test(sPin) && cPin.length === 4 && cPin[0].on && cPin[3].name === '오늘' && (trPin?.days?.['2027-01-23']?.length || 0) >= 2,
    `사람이 누른 지난 날은 자정을 넘기고 걸어도 그대로다 ("${sPin.slice(0, 10)}" · 칩 ${cPin.map((c) => `${c.name}${c.on ? '*' : ''}`).join(' ')} · 새 날 ${trPin?.days?.['2027-01-23']?.length || 0}점)`);
  t.info(`8번(어제 길만 있는 폰으로 1/21에 걷기 → 자정 두 번): "${y0.s.slice(0, 16)}" → "${y1.s.slice(0, 14)}" → 자정 뒤 "${sMid.slice(0, 14)}" → "${sNext.slice(0, 12)}" → 1/20을 누르고 자정 뒤 "${sPin.slice(0, 14)}" · 오늘로 넘어갈 때(위치 ${fed + 1}번째) 지도가 보는 곳 ${y0.v.map((n) => n.toFixed(0)).join(',')} → ${y1.v.map((n) => n.toFixed(0)).join(',')} · 쪽/판 구름 ${y0.roll} → ${y1.roll}`);
  await y.context.close();

  // ---- 9. 「걸은 길 지우기」는 모든 날을 지운다: 날이 둘 넘으면 단추와 묻는 글이 며칠 치를 모두 지우는지 말한다
  const z = await t.phone({ map: '2d', init: GEO, timezoneId: 'Asia/Seoul' });
  await z.context.addInitScript(SHIFT);
  watch(z.page);
  await open(z.page);
  await z.page.evaluate(([v, s]) => { localStorage.setItem('ces2027.trail.v1', v); localStorage.setItem('test.shift', String(s)); }, [TEN, S21]);
  await open(z.page);
  await menu(z.page, 'full');
  await pick(z.page, '2027-01-09');
  const acts = () => z.page.locator('.me-part .actions').last().locator('button').allInnerTexts();
  const before9 = await acts();
  await z.page.locator('.me-part .actions').last().scrollIntoViewIfNeeded().catch(() => {});
  await t.shot(z.page, '390-밝게-지우기-누르기전');
  await z.page.locator('.me-part .actions').last().locator('button').nth(1).click();
  await z.page.waitForTimeout(200);
  const ask9 = await acts(), kept9 = Object.keys((await trail(z.page))?.days || {}).length;
  await t.shot(z.page, '390-밝게-지우기-묻는글');
  await z.page.locator('.me-part .actions').last().locator('button').nth(1).click();
  await z.page.waitForTimeout(300);
  const left9 = Object.keys((await trail(z.page))?.days || {}).length, s9 = await say(z.page);
  check(before9[0] === '1월 9일 걸은 길 숨기기' && /^걸은 길 지우기/.test(before9[1]) && /10일 치 모두/.test(before9[1]) && /^한 번 더 누르면 10일 치를 모두 지워요$/.test(ask9[1]) && kept9 === 10,
    `1/9를 골라 보는 중에도 지우기 단추와 묻는 글이 열흘 치를 모두 지운다고 말한다 (단추 "${before9.join('" · "')}" → 묻는 글 "${ask9[1]}" · 그때까지 남은 날 ${kept9})`);
  check(left9 === 0 && s9 === '걸은 길을 지웠어요.', `한 번 더 누르면 말한 대로 모든 날이 지워진다 (남은 날 ${left9} · "${s9}")`);
  // 가장 좁은 폰(360px) · 글자 가장 크게: 길어진 단추와 묻는 글이 잘리거나 화면 밖으로 나가지 않는다.
  const n = await t.phone({ width: 360, height: 740, map: '2d', init: GEO, timezoneId: 'Asia/Seoul' });
  await n.context.addInitScript(SHIFT);
  watch(n.page);
  await open(n.page);
  await n.page.evaluate(([v, s]) => { localStorage.setItem('ces2027.trail.v1', v); localStorage.setItem('test.shift', String(s)); localStorage.setItem('ces2027.text.v1', JSON.stringify(4)); }, [TEN, S21]);
  await open(n.page);
  await menu(n.page, 'full');
  const box9 = () => n.page.evaluate(() => {
    const b = [...document.querySelectorAll('.me-part .actions')].pop().querySelectorAll('button')[1];
    const r = b.getBoundingClientRect();
    return { text: b.innerText, left: Math.round(r.left), right: Math.round(r.right), h: Math.round(r.height), cut: b.scrollWidth > b.clientWidth + 1, wide: document.documentElement.scrollWidth - innerWidth };
  });
  await n.page.locator('.me-part .actions').last().scrollIntoViewIfNeeded().catch(() => {});
  const nb = await box9();
  await t.shot(n.page, '360-글자가장크게-지우기-누르기전');
  await n.page.locator('.me-part .actions').last().locator('button').nth(1).click();
  await n.page.waitForTimeout(200);
  const na = await box9();
  await t.shot(n.page, '360-글자가장크게-지우기-묻는글');
  const in9 = (b) => b.left >= 0 && b.right <= 360 && !b.cut && b.wide <= 0 && b.h >= 44;
  check(in9(nb) && in9(na),
    `360px · 글자 가장 크게에서도 지우기 단추와 묻는 글이 잘리지 않고 화면 안에 있다 ("${nb.text}" → "${na.text}" · 단추 ${nb.left}~${nb.right}px 높이 ${nb.h} · 묻는 글 ${na.left}~${na.right}px 높이 ${na.h} · 쪽 넘침 ${Math.max(nb.wide, na.wide)})`);
  await n.context.close();
  t.info(`9번(열흘 치, 1/9를 골라 보는 중): 단추 "${before9.join('" · "')}" → 묻는 글 "${ask9[1]}" → "${s9}"`);
  await z.context.close();

  check(consoleErrors.length === 0, `콘솔 오류 0 (${consoleErrors.length}개${consoleErrors.length ? `: ${consoleErrors.slice(0, 3).join(' | ')}` : ''})`);
});
