// 브라우저 시험: 전시 날에 열면 「다음 갈 곳」이 먼저 보인다(R104). 크롬 · WebKit 둘 다.
//   1. 전시 날 사흘: 주소 뒤에 아무것도 없이 열면 이름 · 부스 · 홀 · 지도 단추가 스크롤 없이 보이고, 회사 목록은 한 번에 닿는다. 폭 320 · 360 · 390, 기본 글자와 가장 큰 글자.
//   2. 폰의 시계가 한국 시간이어도 라스베이거스의 날이다.
//   3. 지도로 갔다가 뒤로 · 다녀왔다 · 건너뛴다(R94) · 새로 고침 · 다 돌았을 때 · 보던 화면의 주소.
//   4. 넣은 차례 · 고른 사람 · 비운 차례 · 링크로 회사 넣기(?pick=).
//   5. 전시 날이 아니면 이 칸이 없고 아무것도 더 받지 않는다.
//   6. 켜 둔 채 날이 바뀐다: 다른 화면으로 옮기지 않고, 보던 글은 그 자리다.
//   7. 첫 실행에 전시사 자료가 늦거나 안 와도 다음 갈 곳은 보인다. 인터넷을 끊고 새로 열어도 같다.
//   8. 지도 묶음을 넣은 폰(R107): 열면 바로 층 지도이고, 다음 갈 곳 한 줄이 목록 화면의 칸과 같은 곳 · 같은 글이다. 누르면 그 칸이 열리고, 지도에 없는 곳은 목록 화면에서 누를 때와 같은 주소다. 찾기 · 층 단추 · 카드 · 숙소를 가리지 않는다.
// 넣는 파일의 이름과 때는 지어낸 것이다(이 저장소는 공개다).
// 쓰는 법: node scripts/browser-fairday.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<폴더>]

import { run, SPLIT_WORDS } from './lib-browser.mjs';
import { fakePack } from './fake-mappack.mjs';
import { OUR_ROUTE } from '../web/ourroute.js';

const LA = 'America/Los_Angeles', KR = 'Asia/Seoul';
const OWN = [{ 날: '2027-01-06', 줄: [{ id: 'z1', 때: '09:40', 글: '연습 회사 하나', 부스: '12345@LVCC_N', 누구: ['A'] }, { id: 'z2', 때: '10:50', 글: '연습 회사 둘', 부스: '4901@LVCC_W', 누구: ['B'] }] }];

await run({ title: 'fairday', timeout: 15000 }, async (t) => {
  const { check } = t;
  const until = async (ok, ms = 8000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await ok().catch(() => false)) return true; await new Promise((r) => setTimeout(r, 60)); } return false; };
  // 시계를 그 때로 맞춘 폰. window.__at을 고치면 앱을 켜 둔 채 때가 흐른 것이 된다.
  const phone = async (iso, { store = {}, tz = LA, ...o } = {}) => t.phone({ width: 390, height: 844, timezoneId: tz, hasTouch: true, ...o, initArg: { at: Date.parse(iso), store }, init: ({ at, store: s }) => {
    const Real = Date, t0 = Real.now();
    window.__at = at;
    const now = () => window.__at + Real.now() - t0;
    window.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(now()); } static now() { return now(); } };
    try { if (!localStorage.getItem('test.set')) { localStorage.setItem('test.set', '1'); for (const [k, v] of Object.entries(s)) localStorage.setItem(`ces2027.${k}`, JSON.stringify(v)); } } catch { /* 빈 쪽 */ }
  } });
  const open = async (page, tail = '') => { await page.goto('about:blank'); await page.goto(`${t.url}${tail}`); await page.locator('#view .page').first().waitFor({ state: 'attached' }); };
  const box = (page) => page.evaluate(() => {
    const b = document.querySelector('.nextup');
    if (!b) return null;
    const bar = document.querySelector('.bar').getBoundingClientRect().bottom, tabs = document.querySelector('.tabs').getBoundingClientRect().top;
    const parts = ['h2', '.big', '.fc-booth', '.fc-hall', '.btn', '.pick'].map((q) => b.querySelector(q)).filter(Boolean);
    return { id: b.dataset.next, text: b.innerText.replace(/\s+/g, ' '), href: b.querySelector('.btn').getAttribute('href'), first: b === b.parentElement.firstElementChild,
      seen: parts.every((n) => { const r = n.getBoundingClientRect(); return r.width > 0 && r.top >= bar - 1 && r.bottom <= tabs + 1; }), y: scrollY,
      small: [...b.querySelectorAll('a, button')].filter((n) => { const r = n.getBoundingClientRect(); return r.height < 44 || r.width < 44; }).length,
      wide: document.documentElement.scrollWidth > innerWidth || parts.some((n) => n.scrollWidth > n.clientWidth + 1 && getComputedStyle(n).display !== 'inline') };
  });
  const hash = (page) => page.evaluate(() => location.hash);
  const listed = (page) => until(() => page.evaluate(() => document.querySelectorAll('.fc-choose .fc-item').length > 0));

  // ---- 1. 사흘 · 폭 · 글자
  for (const [i, d] of OUR_ROUTE.entries()) {
    const { page, context } = await phone(`${d.날}T09:30:00-08:00`);
    await open(page);
    const b = await box(page), s = d.줄[0], code = s.부스.split('@')[0];
    check(b?.seen && b.first && b.y === 0 && b.id === s.id && b.text.includes(s.글) && b.text.includes(code) && b.href === `#/map/day/${i + 1}/${s.id}`, `${d.날.slice(5)}: 주소만 열면 첫 곳 · 부스 · 홀 · 지도 단추가 스크롤 없이 보인다 (${b?.text})`);
    await context.close();
  }
  for (const [width, height] of [[320, 568], [360, 640], [390, 844]]) for (const text of [1, 4]) for (const at of ['2027-01-06', '2027-01-08']) {
    const { page, context } = await phone(`${at}T09:30:00-08:00`, { width, height, store: { 'text.v1': text } });
    await open(page);
    const b = await box(page), split = (await page.evaluate(SPLIT_WORDS, '.nextup')).bad;
    check(b?.seen && !b.wide && !b.small && !split.length, `폭 ${width} · 글자 ${text}단계 · ${at.slice(5)}: 다 보이고 잘리지 않으며 누르는 곳이 44px부터다 (보임 ${b?.seen} · 넘침 ${b?.wide} · 작은 것 ${b?.small} · 끊긴 낱말 ${split.join(', ') || '없음'})`);
    await t.shot(page, `${width}-글자${text}-${at.slice(5)}`);
    if (at === '2027-01-06') {
      await listed(page);
      await page.locator('.nextup .pick').tap();
      const h = await page.evaluate(() => { const r = document.querySelector('.fc-page h1').getBoundingClientRect(); return { top: r.top, bar: document.querySelector('.bar').getBoundingClientRect().bottom, on: document.activeElement.tagName, room: innerHeight }; });
      check(h.top >= h.bar - 1 && h.top < h.room / 2 && h.on === 'H1', `폭 ${width} · 글자 ${text}단계: 「회사 목록」을 한 번 누르면 목록 머리가 위에 선다 (${Math.round(h.top)}px, 머리 줄 ${Math.round(h.bar)}px)`);
      if (text === 4) await t.shot(page, `${width}-목록`);
    }
    await context.close();
  }

  // ---- 2. 폰의 시계가 한국 시간
  for (const [iso, want] of [['2027-01-07T10:00:00+09:00', 0], ['2027-01-08T16:50:00+09:00', 1], ['2027-01-08T17:10:00+09:00', 2]]) {
    const { page, context } = await phone(iso, { tz: KR });
    await open(page);
    const b = await box(page);
    check(b?.id === OUR_ROUTE[want].줄[0].id, `한국 시간 폰 ${iso.slice(5, 16)}: 라스베이거스 ${OUR_ROUTE[want].날.slice(5)}의 첫 곳이 보인다 (${b?.text.slice(0, 40)})`);
    if (!want) {
      await page.locator('.nextup .btn').tap();
      check(await until(async () => (await page.locator('.stop-card h2').textContent()).includes(OUR_ROUTE[0].줄[0].글)), '한국 시간 폰: 지도 단추도 같은 날 같은 곳을 연다');
    }
    await context.close();
  }

  // ---- 3. 지도 · 뒤로 · 다녀왔다 · 새로 고침 · 다 돌았다 · 보던 주소
  {
    const { page, context } = await phone('2027-01-06T10:30:00-08:00');
    const [a, b] = OUR_ROUTE[0].줄;
    await open(page);
    await page.locator('.nextup .btn').tap();
    check(await until(async () => (await page.locator('.stop-card h2').textContent()) === `1 · ${a.글}`), '지도 단추: 그 곳의 카드가 열린다');
    await page.locator('#back').tap();
    check(await until(async () => (await box(page))?.id === a.id) && (await hash(page)) === '#/find', '뒤로: 다음 갈 곳으로 돌아온다');
    await page.locator('.nextup .btn').tap();
    await page.locator('.stop-card').getByRole('button', { name: '다녀왔어요' }).tap();
    await page.locator('#back').tap();
    check(await until(async () => (await box(page))?.id === b.id), `다녀왔다: 돌아오면 다음 곳이 "${b.글}"다`);
    await page.reload();
    check(await until(async () => (await box(page))?.id === b.id) && (await box(page)).y === 0, '새로 고침: 같은 화면 · 같은 곳이다');
    for (const at of ['#/map', '#/trip', '#/record', '#/prep']) { await open(page, at); check((await hash(page)) === at && !(await box(page)), `보던 화면의 주소 ${at}로 열면 그 화면 그대로다`); }
    await page.evaluate((ids) => localStorage.setItem('ces2027.stopsSeen.v1', JSON.stringify(Object.fromEntries(ids.map((id) => [id, true])))), OUR_ROUTE[0].줄.map((s) => s.id));
    await open(page);
    const done = await box(page);
    check(done?.id === 'done' && done.seen && /다 돌았어요/.test(done.text) && done.href === '#/map/day/1', `다 돌았을 때: 그렇게 말하고 그 날 지도와 목록으로 간다 (${done?.text})`);
    await t.shot(page, '다돌았다');
    const ex = (await t.json('data/exhibitors.json')).ex.find((r) => /@LVCC_N$/.test(r[7][0] || ''));
    await page.evaluate((id) => localStorage.setItem('ces2027.interests.v1', JSON.stringify([{ id, day: 1 }])), ex[0]);
    await open(page);
    const pick = await box(page);
    check(pick?.id === ex[0] && pick.text.includes(ex[1]) && pick.seen, `다 돌았고 그 날로 고른 회사가 있으면 그 회사다 (${pick?.text})`);
    await context.close();
  }

  // 건너뛴다(R94): 첫 화면도 지도의 「다음 갈 곳」과 같은 곳으로 넘어가고, 다시 넣으면 돌아온다
  // 지도는 그 날을 골라 연다: 그냥 연 지도는 앱에 든 차례를 보이지 않는다(R95)
  {
    const { page, context } = await phone('2027-01-06T10:30:00-08:00');
    const [a, b] = OUR_ROUTE[0].줄;
    const onMap = async () => { await open(page, '#/map/day/1'); await until(() => page.evaluate(() => !!document.querySelector('.stop-row[aria-current="true"]'))); return page.evaluate(() => document.querySelector('.stop-row[aria-current="true"]')?.dataset.stop); };
    await open(page);
    await page.locator('.nextup .btn').tap();
    await page.locator('.stop-card').getByRole('button', { name: '건너뛰어요' }).tap();
    await page.locator('#back').tap();
    await until(async () => (await box(page))?.id === b.id, 4000);
    const back = await box(page), goal = await onMap();
    await open(page);
    const again = await box(page);
    check(back?.id === b.id && again?.id === b.id && goal === b.id, `건너뛴다: 첫 화면도 지도도 다음 곳이 "${b.글}"다 (돌아온 첫 화면 ${back?.id} · 새로 연 첫 화면 ${again?.id} · 지도 ${goal})`);
    await open(page, `#/map/day/1/${a.id}`);
    await page.locator('.stop-card').getByRole('button', { name: '다시 넣어요' }).tap();
    await open(page);
    check((await box(page))?.id === a.id, `다시 넣는다: 첫 화면의 다음 곳이 "${a.글}"로 돌아온다 (${(await box(page))?.id})`);
    await context.close();
  }

  // ---- 4. 넣은 차례 · 사람 · 비운 차례 · 링크
  {
    const people = [{ id: 'A', 이름: '연습 가' }, { id: 'B', 이름: '연습 나' }];
    const { page, context } = await phone('2027-01-06T10:30:00-08:00', { store: { 'stops.v1': OWN, 'stopsPeople.v1': people } });
    await open(page);
    const a = await box(page);
    check(a?.id === 'z1' && /09:40 · 연습 회사 하나/.test(a.text) && /넣은 차례 2곳 가운데 1번/.test(a.text), `파일을 넣은 폰: 파일의 차례와 때가 보인다 (${a?.text})`);
    await page.evaluate(() => localStorage.setItem('ces2027.stopsWho.v1', '"B"'));
    await open(page);
    const b = await box(page);
    check(b?.id === 'z2' && /고른 사람: 연습 나/.test(b.text), `지도에서 사람을 골랐으면 그 사람 것이고 누구인지 적힌다 (${b?.text})`);
    await page.evaluate(() => localStorage.setItem('ces2027.stops.v1', JSON.stringify({ 비움: true })));
    await open(page);
    check(!(await box(page)) && await listed(page), '차례를 비운 폰: 다른 날과 같다');
    await page.evaluate(() => localStorage.removeItem('ces2027.stops.v1'));
    const id = (await t.json('data/exhibitors.json')).ex[0][0];
    await open(page, `?pick=${id}`);
    check(!(await box(page)) && (await page.locator('#pick-undo').isVisible()), '링크로 회사를 넣으러 오면 넣은 결과와 「되돌리기」가 먼저다');
    await context.close();
  }

  // ---- 5. 전시 날이 아닌 날
  for (const at of ['2026-12-25', '2027-01-05', '2027-01-09', '2027-01-10']) {
    const { page, context } = await phone(`${at}T10:30:00-08:00`);
    const got = [];
    page.on('request', (r) => got.push(new URL(r.url()).pathname));
    await open(page);
    const same = await page.evaluate(() => document.querySelector('.fc-page').firstElementChild.className);
    check(!(await box(page)) && same === 'head' && (/^2027-01-0/.test(at) || !got.some((p) => /info\.json/.test(p))), `${at.slice(2)}: 다음 갈 곳 칸이 없고 화면이 전과 같다`);
    await context.close();
  }

  // ---- 6. 켜 둔 채 날이 바뀐다
  const turn = (page, iso, { hide = false } = {}) => page.evaluate(([ms, h]) => {
    const say = (v) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => v }); document.dispatchEvent(new Event('visibilitychange')); };
    if (h) say(true);
    window.__at = ms;
    if (h) say(false); else window.dispatchEvent(new Event('focus'));
  }, [Date.parse(iso), hide]);
  {
    const { page, context } = await phone('2027-01-05T23:50:00-08:00');
    await open(page);
    await listed(page);
    const seat = () => page.evaluate(() => Math.round(document.querySelector('.fc-page h1').getBoundingClientRect().top));
    const s0 = await seat();
    await turn(page, '2027-01-06T00:10:00-08:00');
    const came = await until(async () => !!(await box(page)));
    await page.waitForTimeout(200);
    check(came && Math.abs((await seat()) - s0) <= 2 && (await hash(page)) === '#/find', `보고 있는 채 전시 날이 되면 칸은 위에 서고 보던 글은 그 자리다 (${s0} → ${await seat()})`);
    await page.evaluate(() => window.scrollTo(0, 1200));
    const s1 = await seat();
    await turn(page, '2027-01-07T08:00:00-08:00', { hide: true });
    const next = await until(async () => (await box(page))?.id === OUR_ROUTE[1].줄[0].id);
    await page.waitForTimeout(200);
    check(next && Math.abs((await seat()) - s1) <= 2, `목록을 내려 보다 날이 바뀌어도 보던 글은 그 자리다 (${s1} → ${await seat()})`);
    await open(page, '#/record');
    await turn(page, '2027-01-08T08:00:00-08:00', { hide: true });
    await page.waitForTimeout(400);
    check((await hash(page)) === '#/record' && !(await box(page)), '다른 화면을 보던 채 날이 바뀌면 그 화면 그대로다');
    await context.close();
  }
  {
    const { page, context } = await phone('2027-01-05T22:00:00-08:00');
    await open(page);
    await listed(page);
    await turn(page, '2027-01-06T09:00:00-08:00', { hide: true });
    check(await until(async () => { const b = await box(page); return b?.seen && b.y === 0 && b.id === OUR_ROUTE[0].줄[0].id; }), '밤새 뒤에 두었다가 아침에 돌아오면 새로 열지 않아도 다음 갈 곳이 보인다');
    await context.close();
  }

  // ---- 7. 첫 실행에 자료가 늦거나 안 온다 · 인터넷 없음
  {
    let let_go = null;
    t.net.swap = async (path, body) => { if (/exhibitors\.json$/.test(path)) await new Promise((r) => { let_go = r; }); return body; };
    const { page, context } = await phone('2027-01-06T09:30:00-08:00', { serviceWorkers: 'block' });
    await open(page);
    const b = await box(page);
    check(b?.seen && (await page.locator('.wait').count()) === 1, '첫 실행 · 전시사 자료가 늦다: 다음 갈 곳이 먼저 보이고 목록 자리는 「불러오는 중」이다');
    await t.shot(page, '늦은자료');
    t.net.swap = null;
    let_go();
    check(await listed(page) && (await box(page))?.first && !(await page.locator('.wait').count()), '자료가 오면 그 아래에 목록이 선다');
    await context.close();
    t.net.swap = (path, body) => (/exhibitors\.json$/.test(path) ? null : body);
    const two = await phone('2027-01-06T09:30:00-08:00', { serviceWorkers: 'block' });
    await open(two.page);
    check(await until(async () => (await box(two.page))?.seen && (await two.page.locator('.notice').count()) === 1), '첫 실행 · 전시사 자료가 안 온다: 다음 갈 곳은 보이고 목록 자리에 「다시 열기」가 선다');
    t.net.swap = null;
    await two.context.close();
  }
  {
    const { page, context } = await phone('2027-01-07T09:30:00-08:00');
    await open(page);
    const kept = await until(() => page.evaluate(async () => { const v = (await (await fetch('version.json')).json()).v; return !!navigator.serviceWorker.controller && await caches.has(`ces2027-${v}`); }), 15000);
    t.net.up = false;
    await context.setOffline(true);
    await open(page);
    const b = await box(page);
    check(kept && b?.seen && b.id === OUR_ROUTE[1].줄[0].id && await listed(page), `인터넷 없이 새로 열어도 다음 갈 곳과 목록이 같다 (${b?.text.slice(0, 40)})`);
    await page.locator('.nextup .btn').tap();
    check(await until(async () => (await page.locator('.stop-card h2').textContent()) === `1 · ${OUR_ROUTE[1].줄[0].글}`), '인터넷 없이도 지도 단추가 그 곳을 연다');
    await context.setOffline(false);
    t.net.up = true;
    await context.close();
  }

  // ---- 8. 지도 묶음을 넣은 폰(R107). 묶음 · 회사 · 때는 지어낸 것이다.
  {
    const gz = fakePack({ stay: true }).gz;
    // 첫 곳은 지도에 있고(1001), 둘째는 지도에 없는 방, 셋째는 칸은 있는데 이름이 다르다(함께 쓰는 관).
    const MINE = [{ 날: '2027-01-06', 줄: [{ id: 'm1', 때: '09:40', 글: 'Practice Alpha', 부스: '1001@LVCC_N' }, { id: 'm2', 때: '10:50', 글: '연습 방', 부스: 'Practice Room@FONT' }, { id: 'm3', 때: '13:00', 글: '연습 손님', 부스: '1003@LVCC_N' }] }];
    const line = (page) => page.evaluate(() => { const n = document.querySelector('.fmap-next'); return n && n.checkVisibility() ? { id: n.dataset.next, text: n.innerText.replace(/\s+/g, ' '), href: n.getAttribute('href') } : null; });
    const mapReady = (page) => until(() => page.evaluate(() => document.querySelector('.fmap')?.dataset.state === 'ready'), 15000);
    const enter = async (page, tail = '') => { await page.goto('about:blank'); await page.goto(`${t.url}${tail}`); await mapReady(page); };
    // 서비스 워커가 앱을 다 담을 때까지 기다린다. WebKit의 임시 창은 그 앞에 쪽을 떠나면 받아 둔 지도도 잃는다(시험 창의 버릇이다).
    const rooted = async (page) => { await until(() => page.evaluate(async () => !!(await navigator.serviceWorker?.getRegistration())?.active && (await caches.keys()).some((k) => k.startsWith('ces2027-'))), 15000); await page.waitForTimeout(2500); };
    const fill = async (page) => { await page.goto(`${t.url}#/floormap`); await page.locator('.fmap input[type="file"]').setInputFiles({ name: '지도.gz', mimeType: 'application/gzip', buffer: gz }); await mapReady(page); await rooted(page); };
    const seen = (page, ids) => page.evaluate((v) => localStorage.setItem('ces2027.stopsSeen.v1', JSON.stringify(v)), Object.fromEntries(ids.map((id) => [id, true])));
    // 줄이 다른 것과 겹치는가, 누르는 곳이 44px부터인가, 화면 안인가.
    const clash = (page) => page.evaluate(() => {
      const box = (n) => n.getBoundingClientRect(), a = box(document.querySelector('.fmap-next')), tabs = box(document.querySelector('.tabs'));
      const bad = ['.fmap-q', '.fmap-bar', '.fmap-card', '.fmap-stay', '.fmap-more', '.fmap-hits'].filter((q) => { const n = document.querySelector(q); if (!n?.checkVisibility()) return false; const b = box(n); return a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5; });
      return { bad, tall: a.height >= 44, inside: a.top >= 0 && a.left >= 0 && a.right <= innerWidth && a.bottom <= Math.min(innerHeight, tabs.top > a.top ? tabs.top : innerHeight), wide: document.documentElement.scrollWidth > innerWidth, h: Math.round(a.height), y: Math.round(a.top) };
    });

    const { page, context } = await phone('2027-01-06T09:30:00-08:00', { store: { 'stops.v1': MINE } });
    await fill(page);
    await enter(page);
    const shown = await until(async () => !!(await line(page))), a = await line(page), at = await hash(page);
    check(shown && at === '#/floormap' && a.id === 'm1' && /다음 갈 곳 · 09:40 · Practice Alpha/.test(a.text) && /부스 1001/.test(a.text), `지도가 있는 폰: 앱을 열면 누르지 않아도 층 지도 위에 다음 갈 곳이 보인다 (${at} · ${a?.text})`);
    if (shown) {
      await page.locator('.fmap-next').tap();
      const card = await page.evaluate(() => ({ title: document.querySelector('.fmap-card:not([hidden]) h2')?.textContent, note: document.querySelector('.fmap-card .note')?.textContent, pin: document.querySelector('.fmap-pin')?.textContent }));
      check(card.title === 'Practice Alpha' && /부스 1001/.test(card.note) && card.pin === '1001' && (await hash(page)) === '#/floormap' && !(await line(page)), `누르면 그 칸이 층 지도에서 열리고 줄은 카드에 자리를 비킨다 (${card.title} · ${card.note})`);
      await page.locator('.fmap-close').tap();
      check((await line(page))?.id === 'm1', '카드를 닫으면 줄이 돌아온다');
      await page.locator('.fmap-q').fill('practice');
      const away = !(await line(page)) && (await page.locator('.fmap-hit').count()) > 1;
      await page.locator('.fmap-q').fill('');
      await page.locator('.fmap-more summary').tap();
      const away2 = !(await line(page));
      await page.locator('.fmap-more summary').tap();
      check(away && away2 && !!(await line(page)), '찾은 줄이나 지도 설명이 펼쳐진 동안에는 비키고, 닫으면 돌아온다');

      // 목록 화면의 칸과 같은 곳 · 같은 글 · 같은 주소
      await open(page, '#/find');
      const list = await page.evaluate(() => { const b = document.querySelector('.nextup'), x = (q) => b.querySelector(q)?.textContent || ''; return { id: b.dataset.next, words: [x('h2'), x('.big'), x('.fc-booth'), x('.fc-hall')], href: b.querySelector('.btn').getAttribute('href') }; });
      check(list.id === a.id && list.href === a.href && list.words.every((v) => v && a.text.includes(v)), `목록 화면의 칸과 같은 곳 · 글 · 주소다 (${list.words.join(' / ')})`);

      // 지도에 없는 곳: 목록 화면에서 누를 때와 같은 주소
      await seen(page, ['m1']);
      await open(page, '#/find');
      const want = (await box(page)).href;
      await enter(page);
      await until(async () => (await line(page))?.id === 'm2');
      await page.locator('.fmap-next').tap();
      check(want === '#/map/day/1/m2' && await until(async () => (await hash(page)) === want && (await page.locator('.stop-card h2').textContent()).includes('연습 방')), `이 지도에 없는 곳은 목록 화면에서 누를 때와 같은 곳으로 간다 (${await hash(page)})`);

      // 칸은 있는데 이름이 다르다: 가려던 곳을 제목에, 칸의 이름을 아래에
      await seen(page, ['m1', 'm2']);
      await enter(page);
      await until(async () => (await line(page))?.id === 'm3');
      await page.locator('.fmap-next').tap();
      await page.locator('.fmap-card:not([hidden])').waitFor();
      const guest = await page.evaluate(() => [...document.querySelectorAll('.fmap-card h2, .fmap-card .note')].map((n) => n.textContent).join(' '));
      check(/^연습 손님/.test(guest.trim()) && /부스 1003/.test(guest) && /Practice Gamma/.test(guest), `칸의 이름이 다르면 가려던 곳을 제목에 두고 칸의 이름도 말한다 (${guest.trim()})`);

      // 다 돌았으면 줄이 없다. 그 날로 고른 회사가 있으면 그 회사다.
      await seen(page, ['m1', 'm2', 'm3']);
      await enter(page);
      await page.waitForTimeout(700);
      check(!(await line(page)), '다 돌아 다음 갈 곳이 없으면 줄이 없다');
      const ex = (await t.json('data/exhibitors.json')).ex.find((r) => /@LVCC_N$/.test(r[7][0] || ''));
      await page.evaluate((id) => localStorage.setItem('ces2027.interests.v1', JSON.stringify([{ id, day: 1 }])), ex[0]);
      await enter(page);
      check(await until(async () => { const v = await line(page); return v?.id === ex[0] && v.text.includes(ex[1]); }), `다 돌았고 그 날로 고른 회사가 있으면 그 회사다 (${(await line(page))?.text})`);
      await page.evaluate(() => localStorage.removeItem('ces2027.interests.v1'));

      // 켜 둔 채 날이 바뀐다
      await seen(page, []);
      await enter(page);
      await until(async () => !!(await line(page)));
      await turn(page, '2027-01-10T09:00:00-08:00', { hide: true });
      const gone = await until(async () => !(await line(page)));
      await turn(page, '2027-01-06T09:00:00-08:00', { hide: true });
      check(gone && await until(async () => (await line(page))?.id === 'm1') && (await hash(page)) === '#/floormap', '층 지도를 켜 둔 채 전시가 끝나면 줄이 없어지고, 전시 날이 되면 선다');

      // 인터넷 없이 새로 연다
      const kept = await until(() => page.evaluate(async () => { const v = (await (await fetch('version.json')).json()).v; return !!navigator.serviceWorker.controller && await caches.has(`ces2027-${v}`); }), 15000);
      t.net.up = false;
      await context.setOffline(true);
      await enter(page);
      check(kept && await until(async () => (await line(page))?.id === 'm1'), '인터넷을 끊고 새로 열어도 줄이 보인다');
      await context.setOffline(false);
      t.net.up = true;
    }
    // 전시 날이 아닌 날
    const off = [];
    for (const d of ['2026-12-27', '2027-01-05', '2027-01-10']) { await page.evaluate((v) => { window.__at = v; }, 0); await turn(page, `${d}T10:30:00-08:00`, { hide: true }); await page.waitForTimeout(400); off.push(!(await line(page))); }
    check(off.every(Boolean) && (await page.evaluate(() => document.querySelector('.fmap').dataset.state)) === 'ready', '전시 날이 아니면 층 지도에 줄이 없다');
    await context.close();

    // 여럿이 함께 쓰는 관: 별표와 메모는 관의 주인이 아니라 가려던 회사에 붙는다. 누구인지 모르면 둘 다 없다.
    {
      const all = (await t.json('data/exhibitors.json')).ex, by = new Map();
      for (const r of all) for (const b of r[7] || []) by.set(b, [...(by.get(b) || []), r]);
      const [booth, firms] = [...by].find(([b, l]) => l.length > 5 && /^\d+@/.test(b)), mine = firms.find((r) => /^[A-Za-z]{5,}$/.test(r[1].split(' ')[0]) && firms.filter((x) => x[1].toLowerCase().includes(r[1].split(' ')[0].toLowerCase())).length === 1);
      const code = booth.split('@')[0], word = mine[1].split(' ')[0];
      const shared = fakePack({ stay: true, edit: (m) => { m.search[2][1] = code; } }).gz;
      const p = await phone('2027-01-06T09:30:00-08:00', { store: { 'stops.v1': [{ 날: '2027-01-06', 줄: [{ id: 's1', 글: word, 부스: booth }, { id: 's2', 글: '지어낸 모르는 곳', 부스: booth }] }] } });
      await p.page.goto(`${t.url}#/floormap`);
      await p.page.locator('.fmap input[type="file"]').setInputFiles({ name: '지도.gz', mimeType: 'application/gzip', buffer: shared });
      await mapReady(p.page); await rooted(p.page);
      await until(async () => (await line(p.page))?.id === 's1');
      await p.page.locator('.fmap-next').tap();
      await p.page.locator('.fmap-card:not([hidden])').waitFor();
      const memo = await p.page.locator('.fmap-memo').getAttribute('href').catch(() => ''), star = p.page.locator('.fmap-fav');
      if (await star.count()) await star.tap();
      const ids = await p.page.evaluate(() => JSON.parse(localStorage.getItem('ces2027.interests.v1') || '[]').map((x) => x.id).join());
      const away = await p.page.evaluate(() => ['.fmap-next', '.fmap-app', '.fmap-stay'].every((q) => !document.querySelector(q).checkVisibility()));
      check(ids === mine[0] && memo === `#/record/new/at/${encodeURIComponent(mine[0])}/${code}/${encodeURIComponent(word)}` && away, `함께 쓰는 관의 다음 갈 곳: 별표와 메모가 가려던 회사에 붙는다 (${word} · ${ids === mine[0] ? '맞음' : `다른 곳 ${ids}`} · ${memo})`);
      // 메모를 남기고 돌아온 카드: 그 회사이고, 다음 갈 곳 · 앱 지도 · 숙소는 비켜 있다. 닫으면 돌아온다.
      await p.page.locator('.fmap-memo').tap();
      await p.page.locator('textarea[name="saw"]').fill('지어낸 메모');
      await p.page.locator('.diary-form button[type="submit"]').tap();
      await p.page.locator('.fmap-card:not([hidden])').waitFor();
      const back = await p.page.evaluate(() => ({ title: document.querySelector('.fmap-card h2').textContent, star: document.querySelector('.fmap-fav')?.getAttribute('aria-pressed'), away: ['.fmap-next', '.fmap-app', '.fmap-stay'].every((q) => !document.querySelector(q).checkVisibility()), row: JSON.parse(localStorage.getItem('ces2027.diary.v1')).map((x) => [x.exId, x.booth].join('|')).join() }));
      await p.page.locator('.fmap-close').tap();
      const again = await until(() => p.page.evaluate(() => ['.fmap-next', '.fmap-app', '.fmap-stay'].every((q) => document.querySelector(q).checkVisibility())));
      check(back.title === mine[1] && back.star === 'true' && back.away && back.row === `${mine[0]}|${code}` && again, `메모를 남기고 돌아오면 그 회사의 카드이고, 줄과 단추는 비켜 있다가 닫으면 돌아온다 (${JSON.stringify(back)} · 돌아옴 ${again})`);
      await seen(p.page, ['s1']);
      await enter(p.page);
      await until(async () => (await line(p.page))?.id === 's2');
      await p.page.locator('.fmap-next').tap();
      await p.page.locator('.fmap-card:not([hidden])').waitFor();
      check((await p.page.locator('.fmap-fav, .fmap-memo').count()) === 0 && (await p.page.locator('.fmap-card h2').textContent()) === '지어낸 모르는 곳', '함께 쓰는 관에서 누구인지 모르면 별표도 메모도 없다(관의 주인에게 붙이지 않는다)');
      await p.context.close();
    }

    // 폭 · 글자 · 밝게와 어둡게: 다른 것을 가리지 않는다
    for (const [width, height, text, colorScheme] of [[390, 844, 1, 'light'], [844, 390, 1, 'light'], [390, 844, 1, 'dark'], [844, 390, 1, 'dark'], [320, 568, 4, 'light'], [844, 390, 4, 'light']]) {
      const p = await phone('2027-01-06T09:30:00-08:00', { width, height, colorScheme, store: { 'text.v1': text } });
      await fill(p.page);
      await enter(p.page);
      await until(async () => !!(await line(p.page)));
      const c = (await line(p.page)) ? await clash(p.page) : null;
      check(c && !c.bad.length && c.tall && c.inside && !c.wide, `${width}x${height} · 글자 ${text}단계 · ${colorScheme}: 줄이 찾기 · 층 단추 · 숙소를 가리지 않고 다 보인다 (${c ? `위에서 ${c.y} · 높이 ${c.h} · 겹침 ${c.bad.join(' ') || '없음'}` : '줄 없음'})`);
      await p.page.waitForTimeout(700);
      await t.shot(p.page, `층지도-${width}x${height}-글자${text}-${colorScheme}`);
      await p.context.close();
    }
  }
  check(t.outside.every((u) => /exhibitors\.ces\.tech/.test(u)), `밖으로 나가는 요청이 없다 (${t.outside.length})`);
});
