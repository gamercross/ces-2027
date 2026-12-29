// 내 자료를 폰 주인이 보고 · 꺼내고 · 지우고 · 되돌리는 길을 본다 (R52 · R75 · R79 · R81 · R83).
//   1. 앞 판이 남긴 자료(일기 · 사진 · 하루 한 줄 · 만난 사람)가 내 기록에 그대로 열리고, 열기만 해서는 한 글자도 바뀌지 않는다.
//   2. 만난 사람: 최근 세 명 먼저, 누르면 전부. 카드에서 두 번 눌러 한 사람만 지운다.
//   3. "파일로 받기"에 만난 사람 · 고른 회사 · 동선 · 다녀온 표시가 폰에 적힌 그대로 든다. 연락처가 든다는 말이 단추 곁에 있다.
//   4. "이 폰의 내 자료 지우기": 무엇이 지워지는지 먼저 보이고, 한 번 · 손가락이 튄 두 번으로는 안 지워지며, 지운 뒤 남는 것은 지운 때 하나다. 파일에 안 드는 것도 있는 것만 말한다. 지도가 들고 있던 걸은 길도 되살아나지 않는다.
//   5. 「걸은 길 지우기」는 마지막 위치도 지워요(위치만 있어도 보인다). 창이 둘이어도 지운 길이 되살아나지 않는다.   6. 링크로 들어온 명함 · ★는 「되돌리기」 한 번으로 앞의 것이 된다.
//   7. 2 ~ 4와 6은 인터넷을 끊고도 된다.   8. 360 · 390px, 글자 가장 크게에서 옆으로 밀리지 않는다.
//   9. 「받은 파일 넣기」(R110): 지운 폰에 받아 둔 파일을 넣으면 돌아온다. 폰에 있는 것은 그대로다. 끊은 채로 된다.
//   10. 넣는 동안 쓴 글 · 겹쳐 넣기 · 못 담은 사진 · 긴 글에서 잃는 것이 없다. 동선은 빠진다고 말한다.
//   12. 지우기는 누른 그때 있던 것만 지운다: 지우는 중에는 화면이 덮이고, 다른 창에서 그 뒤에 쓴 글은 남고, 넣던 파일은 되돌아오지 않는다.
//   11. 넣는 동안 열려 있던 화면(기록 고치기 · 한 줄 · 링크드인 · 별표 · 지우기 · 다른 창)도 넣은 것을 덮지 않는다.
// 사람 · 주소 · 동선은 모두 지어낸 것이다.
// 쓰는 법: node scripts/browser-mydata.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<그림 폴더>]  (틀: scripts/lib-browser.mjs)

import { readFile } from 'node:fs/promises';
import { run } from './lib-browser.mjs';

const GEO = () => {
  window.__geo = { watches: new Map(), next: 0 };
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: {
    getCurrentPosition(_ok, bad) { bad?.({ code: 2 }); },
    watchPosition(ok) { const id = ++window.__geo.next; window.__geo.watches.set(id, ok); return id; },
    clearWatch(id) { window.__geo.watches.delete(id); },
  } });
  // window.__stuck이면 걸은 길만 폰에 못 적는다(꽉 찬 폰 흉내).
  const put = Storage.prototype.setItem;
  Storage.prototype.setItem = function setItem(k, v) { if (window.__stuck && k === 'ces2027.trail.v1') throw new DOMException('full', 'QuotaExceededError'); return put.call(this, k, v); };
};
// 공유 창 대신 내려받기로 받는다(시험이 파일을 읽게).
const NO_SHARE = () => { Object.defineProperty(navigator, 'canShare', { configurable: true, value: undefined }); };

const link = (id) => ({ kind: 'linkedin', url: `https://www.linkedin.com/in/${id}`, label: `linkedin.com/in/${id}`, key: `linkedin:${id}` });
const person = (n, more = {}) => ({ id: `p${n}`, nick: `지어낸 사람 ${n}`, links: [link(`made-up-${n}`)], met: `2027-01-0${n}`, company: '지어낸 회사', title: '', email: '', exId: '', booth: '', note: `메모 ${n}`, followed: '', metAt: 0, ...more });
const PEOPLE = [person(5), person(6), person(7), person(8)];
const DIARY = [
  { id: 'old-1', date: '2027-01-06', exId: 'x', company: '지어낸 회사', booth: '1234', saw: '앞 판의 일기', felt: '앞 판의 느낀 점', for: ['stu'], sent: null, photo: { bytes: 68, w: 1, h: 1 } },
  { id: 'new-1', date: '2027-01-07', exId: '', company: '', booth: '', saw: '본 것', learned: '배운 것', phrase: 'Hello', felt: '', for: [], sent: null },
];
const FUTURE = { '2027-01-06': '앞 판의 하루 한 줄' };
const STOPS = [{ 날: '2027-01-06', 줄: [{ id: 's1', 때: '10:00', 글: '지어낸 정류장', 부스: '1001@LVCC_N' }] }];
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

await run({ title: 'mydata', timeout: 5000, lasting: true }, async (t) => {
  const { check, url } = t;
  const part = async (name, body) => { try { await body(); } catch (e) { check(false, `${name}: ${String(e.message || e).split('\n')[0].slice(0, 160)}`); } };
  const goto = async (page, hash) => { await page.goto('about:blank'); await page.goto(`${url}${hash}`); };
  const seed = (page, over = {}) => page.evaluate(async ([values, png]) => {
    for (const [k, v] of Object.entries(values)) localStorage.setItem(`ces2027.${k}`, JSON.stringify(v));
    // 사진은 앞 판과 같은 데이터베이스(ces2027 · 판 3)에 넣는다.
    const db = await new Promise((ok, no) => { const q = indexedDB.open('ces2027', 3); q.onupgradeneeded = () => { for (const s of ['audio', 'photo', 'plan']) if (!q.result.objectStoreNames.contains(s)) q.result.createObjectStore(s); }; q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
    const blob = new Blob([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))], { type: 'image/png' });
    await new Promise((ok, no) => { const tx = db.transaction('photo', 'readwrite'); tx.objectStore('photo').put(blob, 'old-1'); tx.oncomplete = ok; tx.onerror = () => no(tx.error); });
    db.close();
  }, [{ 'profile.v1': { nick: '시험 사람', tag: 'stu' }, 'people.v1': PEOPLE, 'diary.v1': DIARY, 'future.v1': FUTURE, 'interests.v1': over.interests, 'stops.v1': STOPS, 'stopsSeen.v1': { s1: true }, 'trail.v1': { days: { '2027-01-06': [[0, 0, 1, 1], [20, 0, 9, 1]] } }, 'where.v1': { by: 'booth', campus: 'LVCC', at: 1 }, ...over.values }, PNG]);
  const get = (page, k) => page.evaluate((x) => JSON.parse(localStorage.getItem(`ces2027.${x}`)), k);
  const keys = (page) => page.evaluate(async () => {
    const mine = (s) => Object.keys(s).filter((k) => k.startsWith('ces2027.'));
    return { local: mine(localStorage), session: mine(sessionStorage), db: (await indexedDB.databases()).map((d) => d.name) };
  });
  // 지운 뒤 남는 것은 걸은 길 칸의 지운 때 하나뿐이다(길 · 위치 · 이름은 없다).
  const onlyMark = async (page, k) => { const v = await page.evaluate(() => localStorage.getItem('ces2027.trail.v1')); return k.local.join() === 'ces2027.trail.v1' && k.session.length + k.db.length === 0 && /^\{"days":\{\},"cleared":\d+\}$/.test(v); };
  // 하루 한 줄 · 만난 사람 · 지우기 칸은 「더 보기」 안에 있다(R114): 펴 놓고 본다.
  // 누를 것을 화면 가운데로 옮긴다: 쪽 맨 아래의 것은 아래 탭 밑에 걸려 눌리지 않고, 뒤에 있는 창은 스스로 다시 굴리지 못한다.
  const mid = (page, sel) => page.locator(sel).evaluate((n) => n.scrollIntoView({ block: 'center' }));
  const more = async (page) => { await page.locator('#record-more').waitFor(); if (!(await page.evaluate(() => document.querySelector('#record-more').open))) { await mid(page, '#record-more > summary'); await page.locator('#record-more > summary').click(); await page.evaluate(() => document.activeElement?.blur()); } }; // 편 뒤 그 줄에 손을 두지 않는다(받은 파일 넣기는 다른 데 손이 가 있으면 화면을 옮기지 않는다)
  const record = async (page) => { await goto(page, '#/record'); await page.locator('.record-page').waitFor(); await page.waitForTimeout(300); await more(page); };
  const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

  const ex = (await t.json('data/exhibitors.json')).ex;
  const ids = ex.slice(0, 5).map((r) => r[0]);
  const INTERESTS = [{ id: ids[0], day: 1, seen: true }, { id: ids[1], day: 0 }];

  // ---- 1 · 2 · 3
  const a = await t.phone({ map: 'auto', init: NO_SHARE, acceptDownloads: true });
  await goto(a.page, '#/find');
  await a.page.locator('.fc-page').waitFor();
  await seed(a.page, { interests: INTERESTS });
  const was = await a.page.evaluate(() => JSON.stringify(['people', 'diary', 'future', 'interests', 'stops', 'stopsSeen', 'trail', 'where'].map((k) => localStorage.getItem(`ces2027.${k}.v1`))));
  await record(a.page);
  await part('앞 판의 자료', async () => {
    await a.page.locator('.av-photo').waitFor();
    const text = await a.page.locator('.record-page').innerText();
    const now = await a.page.evaluate(() => JSON.stringify(['people', 'diary', 'future', 'interests', 'stops', 'stopsSeen', 'trail', 'where'].map((k) => localStorage.getItem(`ces2027.${k}.v1`))));
    check(/앞 판의 일기/.test(text) && /앞 판의 하루 한 줄/.test(text) && now === was, '앞 판이 남긴 일기 · 사진 · 하루 한 줄이 그대로 보이고, 열기만 해서는 폰의 글이 한 글자도 바뀌지 않는다');
    check(/만난 사람 4명/.test(text) && /지어낸 사람 8/.test(text), '앞 판이 남긴 만난 사람이 내 기록 아래에 보인다');
  });
  await t.shot(a.page, 'record-top');
  await a.page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await a.page.waitForTimeout(200);
  await t.shot(a.page, 'record-bottom');
  await part('파일로 받기', async () => {
    await a.page.waitForFunction(() => [...document.querySelectorAll('.record-page button')].some((b) => b.textContent === '파일로 받기' && !b.disabled));
    const [dl] = await Promise.all([a.page.waitForEvent('download'), a.page.getByRole('button', { name: '파일로 받기' }).click()]);
    const data = JSON.parse(await readFile(await dl.path(), 'utf8'));
    const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
    check(data.v === 1 && data.entries.length === 2 && data.entries.some((e) => /^data:image/.test(e.photo || '')) && same(data.future, FUTURE), '받은 파일에 전처럼 기록 · 사진 · 하루 한 줄이 들고 판 번호는 1 그대로다');
    check(same(data.people, PEOPLE) && same(data.interests, INTERESTS) && same(data.stops, STOPS) && same(data.stopsSeen, { s1: true }), '받은 파일에 만난 사람 · 고른 회사 · 동선 · 다녀온 표시가 폰에 적힌 그대로 든다');
    check(/만난 사람 4명 · 고른 회사 2곳 · 동선 1일 치 · 다녀온 표시 2개/.test(await a.page.locator('.record-page').innerText()), '무엇이 몇 개 들었는지 말한다');
  });
  await part('동선의 사람 이름', async () => {
    const mates = [{ id: 'ga', 이름: '연습 가' }, { id: 'na', 이름: '연습 나' }];
    await a.page.evaluate((v) => localStorage.setItem('ces2027.stopsPeople.v1', JSON.stringify(v)), mates);
    const [dl] = await Promise.all([a.page.waitForEvent('download'), a.page.getByRole('button', { name: '파일로 받기' }).click()]);
    const data = JSON.parse(await readFile(await dl.path(), 'utf8'));
    await a.page.waitForTimeout(200);
    check(JSON.stringify(data.stopsPeople) === JSON.stringify(mates) && /동선 1일 치\(같이 다니는 사람 2명\)/.test(await a.page.locator('.record-page').innerText()), '동선을 같이 쓰는 사람의 이름도 받은 파일에 들고, 들었다고 말한다');
    // 「동선」이 비고 「사람」만 든 파일을 넣은 폰
    const stops = await a.page.evaluate(() => { const was = localStorage.getItem('ces2027.stops.v1'); localStorage.setItem('ces2027.stops.v1', JSON.stringify({ 비움: true })); return was; });
    await record(a.page);
    await a.page.waitForFunction(() => [...document.querySelectorAll('.record-page button')].some((b) => b.textContent === '파일로 받기' && !b.disabled));
    check(/폰의 자료는 지워질 수 있으니 날마다 받아 두세요/.test(await a.page.locator('.record-page').innerText()), '접지 않아도 「파일로 받기」 곁에 폰의 자료는 지워질 수 있다는 말이 보인다');
    const before = await a.page.locator('#record-contacts').innerText();
    const [only] = await Promise.all([a.page.waitForEvent('download'), a.page.getByRole('button', { name: '파일로 받기' }).click()]);
    const names = JSON.parse(await readFile(await only.path(), 'utf8'));
    await a.page.waitForTimeout(200);
    const after = await a.page.locator('.record-page').innerText();
    check(JSON.stringify(names.stopsPeople) === JSON.stringify(mates) && !names.stops && /같이 다니는 사람 2명/.test(after), '「사람」만 넣은 폰에서도 이름이 파일에 들었다고 말한다');
    check(/[개명곳치)]\. 모두 파일 하나로 (건넸어요|내려받아요)\./.test(after) && !/[명곳]를/.test(after), '끝에 무엇이 오든 토씨가 어긋나지 않는다');
    check(/같이 다니는 사람의 이름/.test(before), `같이 다니는 사람의 이름이 든다는 말이 받기 전에 있다 ("${before}")`);
    await a.page.evaluate((was) => { localStorage.setItem('ces2027.stops.v1', was); localStorage.removeItem('ces2027.stopsPeople.v1'); }, stops);
    await record(a.page);
    await a.page.waitForFunction(() => [...document.querySelectorAll('.record-page button')].some((b) => b.textContent === '파일로 받기' && !b.disabled));
    check(!/같이 다니는 사람/.test(await a.page.locator('#record-contacts').innerText()), '같이 다니는 사람이 없으면 그 말도 없다');
  });
  await part('연락처 알림', async () => check(await a.page.getByText('만난 사람의 연락처도 들어 있어요').isVisible(), '만난 사람의 연락처가 든다는 말이 단추 곁에 있다'));
  await part('만난 사람', async () => {
    const rows = a.page.locator('#mine-people .stop');
    const few = await rows.count();
    await a.page.getByRole('button', { name: '4명 모두 보기' }).click();
    const full = await rows.count();
    await a.page.getByRole('button', { name: '지어낸 사람 7 카드 열기' }).click();
    const card = a.page.locator('.pcard');
    const text = await card.innerText();
    await a.page.waitForTimeout(300);
    await t.shot(a.page, 'person-card');
    check(few === 3 && full === 4 && /linkedin\.com\/in\/made-up-7/.test(text) && /메모 7/.test(text) && !/일기 쓰기/.test(text), `최근 세 명이 먼저 보이고(${few}), 모두 보기로 네 명(${full}), 누르면 연락처와 메모가 보인다. 뺀 화면으로 가는 단추는 없다`);
    await card.getByRole('button', { name: '지우기' }).click();
    const once = (await get(a.page, 'people.v1')).length;
    await a.page.waitForTimeout(700); // 0.6초 안의 둘째 누름은 치지 않는다
    await card.getByRole('button', { name: '정말 지우기' }).click();
    const left = await get(a.page, 'people.v1');
    check(once === 4 && JSON.stringify(left) === JSON.stringify(PEOPLE.filter((p) => p.id !== 'p7')) && /만난 사람 3명/.test(await a.page.locator('#mine-people').innerText()), '한 번으로는 안 지워지고, 두 번 누르면 그 사람만 지워진다');
  });
  await a.context.close();

  // 지우기 칸은 접혀 있다: 줄을 눌러 편다.
  const unfold = async (page) => { await more(page); if (!(await page.evaluate(() => document.querySelector('#mine-box details').open))) await page.locator('#mine-box summary').click(); };
  // ---- 4. 이 폰의 내 자료 지우기. 지도가 못 적고 들고 있던 길이 있는 채로 지운다.
  const b = await t.phone({ map: 'auto', init: GEO });
  await part('내 자료 지우기', async () => {
    await goto(b.page, '#/find');
    await b.page.locator('.fc-page').waitFor();
    await seed(b.page, { interests: INTERESTS, values: { 'mapMode.v1': '2d', 'text.v1': 2 } });
    await goto(b.page, '#/map');
    await b.page.locator('.map-frame .map').waitFor();
    await b.page.waitForTimeout(900);
    await b.page.evaluate(() => { sessionStorage.setItem('ces2027.recordNote', '시험'); window.__stuck = true; document.querySelector('#view > .page').mapApi.menu('full'); });
    await b.page.waitForTimeout(400);
    await b.page.getByRole('button', { name: '따라가기 켜기' }).click();
    for (let i = 0; i < 12; i += 1) {
      await b.page.evaluate((n) => { const g = document.querySelector('#view > .page').mapApi.places.geoRef; for (const ok of window.__geo.watches.values()) ok({ coords: { latitude: g.lat, longitude: g.lng + (n * 5) / g.mx, accuracy: 8 }, timestamp: Date.now() - 60000 + n * 3000 }); }, i);
      await b.page.waitForTimeout(40);
    }
    const held = Number(await b.page.locator('.mapx').getAttribute('data-trail'));
    await b.page.evaluate(() => { location.hash = '#/record'; });
    await b.page.locator('.record-page').waitFor();
    await b.page.evaluate(() => { window.__stuck = false; });
    await unfold(b.page);
    const line = await b.page.locator('#mine-what').innerText();
    check(/기록 2개 · 사진 1장 · 하루 한 줄 1개 · 만난 사람 4명 · 고른 회사 2곳 · 내 명함 · 걸은 길과 위치/.test(line), `무엇이 지워지는지 누르기 전에 한 줄로 보인다 ("${line.slice(0, 60)}…")`);
    const before = await keys(b.page);
    const button = b.page.locator('#mine-wipe');
    await button.dblclick();
    await b.page.waitForTimeout(100);
    const twice = await keys(b.page);
    await t.shot(b.page, 'wipe-asked');
    await b.page.waitForTimeout(5200);
    const calm = await button.innerText();
    await button.click();
    await b.page.waitForTimeout(700);
    const once = await keys(b.page);
    check(before.local.length >= 9 && twice.local.length === before.local.length && once.local.length === before.local.length && once.db.includes('ces2027') && calm === '이 폰의 내 자료 지우기', '한 번 누름 · 손가락이 튄 두 번 누름으로는 안 지워지고, 5초가 지나면 처음으로 돌아간다');
    await button.click();
    await b.page.locator('#mine-gone').waitFor();
    const gone = await keys(b.page);
    check(await onlyMark(b.page, gone), `한 번 더 누르면 지워지고 지운 때 하나만 남는다 (남은 것 ${JSON.stringify(gone)})`);
    await b.page.locator('.fc-page').waitFor();
    await b.page.waitForTimeout(1500);
    const later = await keys(b.page);
    const own = later.local.filter((k) => k !== 'ces2027.boot.v1' && k !== 'ces2027.trail.v1');
    const days = Object.keys((await get(b.page, 'trail.v1'))?.days || {}).length;
    check(held >= 2 && days === 0 && own.length + later.session.length + later.db.filter((n) => n !== 'ces2027').length === 0, `다시 연 뒤에도 내 자료가 되살아나지 않는다: 지도가 들고 있던 길 ${held}점도 없다 (앱의 판 이름과 지운 때 말고 남은 것 ${JSON.stringify(own)})`);
    check(/갈 회사 고르기/.test(await b.page.locator('h1').first().innerText()), '처음 들어온 것처럼 다시 열린다');
  });
  await b.context.close();

  // ---- 5. 걸은 길 지우기
  const c = await t.phone({ init: GEO });
  await part('걸은 길 지우기', async () => {
    await goto(c.page, '#/find');
    await c.page.locator('.fc-page').waitFor();
    await seed(c.page, { interests: INTERESTS, values: { 'where.v1': { by: 'booth', campus: 'LVCC', place: 'LVCC_C', code: '21860', x: 0, z: 0, at: Date.now() } } });
    await goto(c.page, '#/map');
    await c.page.locator('.map-frame .map').waitFor();
    await c.page.waitForTimeout(900);
    await c.page.evaluate(() => document.querySelector('#view > .page').mapApi.menu('full'));
    await c.page.waitForTimeout(400);
    const dots = () => c.page.locator('#me-layer [data-me="dot"]').count();
    const seen = await dots();
    await c.page.getByRole('button', { name: '걸은 길 지우기' }).click();
    const kept = await get(c.page, 'where.v1');
    await c.page.getByRole('button', { name: '한 번 더 누르면 지워요' }).click();
    await c.page.waitForTimeout(300);
    const text = await c.page.locator('.me-part').innerText();
    check(kept && seen === 1 && (await get(c.page, 'where.v1')) === null && (await dots()) === 0 && Object.keys((await get(c.page, 'trail.v1')).days).length === 0 && /아직 내 위치를 몰라요/.test(text), '「걸은 길 지우기」를 두 번 누르면 걸은 길과 마지막 위치가 폰과 지도에서 같이 사라진다');
    check(/마지막 위치도 지웠어요/.test(text), '마지막 위치도 지웠다고 말한다');
  });
  await c.context.close();

  // ---- 5-1. 길 없이 마지막 위치만 있는 폰
  const w = await t.phone({ init: GEO });
  await part('마지막 위치만', async () => {
    await goto(w.page, '#/find');
    await w.page.locator('.fc-page').waitFor();
    await w.page.evaluate(() => localStorage.setItem('ces2027.where.v1', JSON.stringify({ by: 'booth', campus: 'LVCC', place: 'LVCC_C', code: '21860', x: 0, z: 0, at: Date.now() })));
    await goto(w.page, '#/map');
    await w.page.locator('.map-frame .map').waitFor();
    await w.page.waitForTimeout(900);
    await w.page.evaluate(() => document.querySelector('#view > .page').mapApi.menu('full'));
    await w.page.waitForTimeout(400);
    const button = w.page.getByRole('button', { name: '걸은 길 지우기' });
    const shown = await button.isVisible();
    if (shown) { await button.click(); await w.page.getByRole('button', { name: '한 번 더 누르면 지워요' }).click(); await w.page.waitForTimeout(300); }
    const text = await w.page.locator('.me-part').innerText();
    check(shown && (await get(w.page, 'where.v1')) === null && !(await button.isVisible()) && /마지막 위치를 지웠어요/.test(text) && !/걸은 길을 지웠어요/.test(text), '마지막 위치만 있어도 「걸은 길 지우기」가 보이고, 두 번 누르면 위치가 지워지고 단추가 사라진다');
  });
  await w.context.close();

  // ---- 5-2. 창 둘: 다른 창이 들고 있던 길을 다시 적지 못하고, 사진 칸을 붙들고 있으면 사실대로 말한다
  const e = await t.phone({ init: GEO });
  await part('창 둘', async () => {
    await goto(e.page, '#/find');
    await e.page.locator('.fc-page').waitFor();
    await seed(e.page, { interests: INTERESTS, values: { 'events.v1': [{ id: 'e1', date: '2027-01-06', from: '10:00', to: '11:00', name: '지어낸 일정', place: '' }], 'prepDone.v1': { a: true } } });
    await goto(e.page, '#/map');
    await e.page.locator('.map-frame .map').waitFor();
    await e.page.waitForTimeout(900);
    await e.page.evaluate(() => { window.__stuck = true; document.querySelector('#view > .page').mapApi.menu('full'); });
    await e.page.waitForTimeout(400);
    await e.page.getByRole('button', { name: '따라가기 켜기' }).click();
    for (let i = 0; i < 12; i += 1) {
      await e.page.evaluate((n) => { const g = document.querySelector('#view > .page').mapApi.places.geoRef; for (const ok of window.__geo.watches.values()) ok({ coords: { latitude: g.lat, longitude: g.lng + (n * 5) / g.mx, accuracy: 8 }, timestamp: Date.now() - 60000 + n * 3000 }); }, i);
      await e.page.waitForTimeout(40);
    }
    const held = Number(await e.page.locator('.mapx').getAttribute('data-trail'));
    const two = await e.context.newPage();
    await record(two);
    await two.waitForTimeout(300);
    await unfold(two);
    const few = await two.locator('#mine-left').innerText().catch(() => '');
    // 배치도와 녹음을 넣고, 앞 창이 사진 칸을 붙든다.
    await e.page.evaluate(async () => {
      const db = await new Promise((ok, no) => { const q = indexedDB.open('ces2027', 3); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
      await new Promise((ok) => { const tx = db.transaction(['audio', 'plan'], 'readwrite'); tx.objectStore('audio').put('x', 'a'); tx.objectStore('plan').put('x', 'now'); tx.oncomplete = ok; });
      window.__hold = db;
    });
    await record(two);
    await two.waitForTimeout(300);
    await unfold(two);
    const all = await two.locator('#mine-left').innerText().catch(() => '');
    check(few === '이것들은 파일에 안 들어가요: 내 명함 · 내 일정 · 준비 목록 · 걸은 길과 위치.' && all === '이것들은 파일에 안 들어가요: 내 명함 · 내 일정 · 준비 목록 · 걸은 길과 위치 · 배치도 · 녹음.', `지우기 전에 파일에 안 드는 것을, 있는 것만 말한다 ("${all}")`);
    await two.locator('#mine-wipe').click();
    await two.waitForTimeout(700);
    await two.locator('#mine-wipe').click();
    await two.waitForTimeout(3600);
    const half = await two.locator('.page').innerText();
    check(/글은 이미 지웠어요/.test(half) && /다른 창을 닫으면/.test(half) && !/지어낸 사람|앞 판의/.test(half) && (await get(two, 'people.v1')) === null && !(await two.locator('.wiping').count()), '다른 창이 사진 칸을 붙들고 있으면 글은 이미 지웠고 그 창을 닫으면 된다고 말하고, 지운 줄은 화면에서도 사라진다');
    await e.page.evaluate(() => { window.__stuck = false; });
    await e.page.getByRole('button', { name: '따라가기 끄기' }).first().click();
    await e.page.waitForTimeout(300);
    const back = await get(two, 'trail.v1');
    check(held >= 2 && Object.keys(back?.days || {}).length === 0, `다른 창의 지도가 지우기 전에 받아 둔 점 ${held}개를 다시 적지 못한다`);
    const mark = await two.evaluate(() => localStorage.getItem('ces2027.trail.v1'));
    check(/^\{"days":\{\},"cleared":\d+\}$/.test(mark || ''), '지운 뒤 걸은 길 칸에 남는 것은 지운 때 하나다');
    await e.page.close();
    await two.locator('#mine-gone').waitFor();
    check(true, '다른 창을 닫으면 사진 칸까지 마저 지워지고 처음부터 시작해요');
  });
  await e.context.close();

  // ---- 5-2. 다른 창이 자료 칸을 붙들고 지우기가 기다리는 동안 사진을 남긴다
  const h = await t.phone({ map: 'auto' });
  await part('붙들린 사진 칸', async () => {
    await goto(h.page, '#/find');
    await h.page.locator('.fc-page').waitFor();
    await h.page.evaluate(async () => { window.__hold = await new Promise((ok, no) => { const q = indexedDB.open('ces2027', 3); q.onupgradeneeded = () => { for (const s of ['audio', 'photo', 'plan']) q.result.createObjectStore(s); }; q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }); });
    const other = await h.context.newPage();
    await other.goto(url);
    await other.evaluate(() => { indexedDB.deleteDatabase('ces2027'); });
    const w = await h.context.newPage();
    await record(w);
    // 녹음과 배치도를 세지 못했다: 0개로 치지 않고, 있으면 파일에 안 든다고 말한다
    await w.locator('#mine-left').waitFor({ timeout: 9000 }).catch(() => {});
    const left = await w.locator('#mine-left').evaluate((n) => n.textContent); // 접어 둔 칸 안이라 보이는 글(innerText)은 비어 있다
    check(/배치도\u2060?\(있으면\) · 녹음\u2060?\(있으면\)/.test(left), `사진 칸이 붙들려 있어도 녹음과 배치도를 「파일에 안 든다」 줄에서 빼지 않는다 ("${left}")`);
    // 가장 큰 글자에서도 「배치도(있으면)」이 두 줄로 갈리지 않는다
    const cut = [];
    for (const width of [390, 360, 320]) for (const size of [4, 1]) {
      await w.setViewportSize({ width, height: 844 });
      cut.push(...await w.evaluate(([z, px]) => {
        localStorage.setItem('ces2027.text.v1', JSON.stringify(z));
        window.cesText.apply();
        const node = document.querySelector('#mine-left').firstChild, range = document.createRange();
        return ['배치도', '녹음'].filter((name) => {
          const at = node.data.indexOf(name), end = node.data.indexOf(')', at) + 1;
          range.setStart(node, at); range.setEnd(node, end);
          return new Set([...range.getClientRects()].filter((r) => r.width).map((r) => Math.round(r.top))).size !== 1;
        }).map((name) => `${px}px ${z}단계 ${name}`);
      }, [size, width]));
    }
    await w.setViewportSize({ width: 390, height: 844 });
    check(!cut.length, `「배치도(있으면) · 녹음(있으면)」이 폭 390 · 360 · 320, 보통 글자와 가장 큰 글자에서 갈리지 않는다 (${cut.join(' · ') || '갈린 곳 없음'})`);
    await w.evaluate(() => { location.hash = '#/record/new'; });
    await w.locator('.diary-form').waitFor();
    await w.locator('.diary-form input[type="file"]').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(PNG, 'base64') });
    await w.locator('.photo-pick.filled').waitFor();
    await w.locator('.diary-form textarea').first().fill('붙들린 동안 쓴 글');
    await w.getByRole('button', { name: '폰에 남기기' }).click();
    await w.waitForTimeout(8000);
    const said = await w.locator('#record-error').innerText().catch(() => ''), kept = await w.locator('.diary-form textarea').first().inputValue().catch(() => '');
    const free = await w.getByRole('button', { name: '폰에 남기기' }).isEnabled().catch(() => false);
    check(/다른 창이 열려 있으면 닫고/.test(said) && kept === '붙들린 동안 쓴 글' && free, `사진 칸이 대답하지 않으면 까닭을 말하고, 쓴 글은 칸에 그대로 있고 단추가 다시 눌린다 ("${said}")`);
    await h.page.close();
    await w.waitForTimeout(400);
    if (free) await w.getByRole('button', { name: '폰에 남기기' }).click();
    const shown = await w.locator('.record-page .av-photo').waitFor().then(() => true, () => false);
    check(shown && (await get(w, 'diary.v1')).length === 1, '다른 창을 닫고 다시 누르면 기록 하나가 사진과 함께 남는다');
  });
  await h.context.close();

  // ---- 5-2-1. 다른 창 없이 폰이 6초 넘게 멈췄다 풀렸다: 사진 칸은 멀쩡하니 "대답하지 않는다"고 말하지 않고 사진을 담는다
  const z = await t.phone({ map: 'auto', init: () => {
    const open = IDBFactory.prototype.open;
    // 화면과 저장소가 같이 멈췄다 풀린다: 6.5초 뒤에야 저장소에 묻는다
    IDBFactory.prototype.open = function slow(...a) { if (window.__freeze) { window.__freeze = false; const end = performance.now() + 6500; while (performance.now() < end); } return open.apply(this, a); };
  } });
  await part('멈춘 화면', async () => {
    await record(z.page);
    await z.page.evaluate(() => { location.hash = '#/record/new'; });
    await z.page.locator('.diary-form').waitFor();
    await z.page.locator('.diary-form input[type="file"]').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(PNG, 'base64') });
    await z.page.locator('.photo-pick.filled').waitFor();
    await z.page.locator('.diary-form textarea').first().fill('멈춘 동안 남긴 글');
    await z.page.evaluate(() => { window.__freeze = true; });
    await z.page.getByRole('button', { name: '폰에 남기기' }).click({ timeout: 15000 });
    const shown = await z.page.locator('.record-page .av-photo').waitFor({ timeout: 12000 }).then(() => true, () => false);
    const said = await z.page.locator('#record-error').innerText({ timeout: 500 }).catch(() => '');
    const froze = await z.page.evaluate(() => window.__freeze === false);
    check(froze && shown && !said, `다른 창 없이 폰이 6초 넘게 멈췄으면 풀린 뒤 사진을 담는다 ("${said}")`);
  });
  await z.context.close();

  // ---- 5-2-2. 사진 칸이 붙들려 기록의 사진을 못 지웠다
  const k = await t.phone({ map: 'auto' });
  await part('못 지운 사진', async () => {
    await goto(k.page, '#/find');
    await k.page.locator('.fc-page').waitFor();
    await seed(k.page);
    const press = async (page) => {
      await record(page);
      await page.locator('.stop-open', { hasText: '앞 판의 일기' }).click();
      await page.getByRole('button', { name: '이 기록 지우기' }).click();
      await page.waitForTimeout(700);
      await page.getByRole('button', { name: '정말 지우기' }).click();
    };
    await k.page.evaluate(async () => { window.__hold = await new Promise((ok, no) => { const q = indexedDB.open('ces2027', 3); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }); });
    const other = await k.context.newPage();
    await other.goto(url);
    await other.evaluate(() => { indexedDB.deleteDatabase('ces2027'); });
    const page = await k.context.newPage();
    await press(page);
    const shut = await page.locator('.diary-form .dock .btn').evaluateAll((list) => list.map((b) => b.disabled));
    check(shut.length === 2 && shut.every(Boolean), '지우기를 기다리는 동안 「폰에 남기기」와 「그만두기」가 잠긴다');
    await page.locator('.record-page').waitFor({ timeout: 9000 });
    const said = await page.locator('.record-page .head').innerText();
    check(/기록은 지웠어요\. 사진은 지우지 못해 이 폰에 남아 있어요/.test(said) && !(await get(page, 'diary.v1')).some((x) => x.id === 'old-1'), `사진을 못 지웠으면 그렇다고 말한다 ("${said.split('\n').at(-1)}")`);
    // 지우기를 기다리는 동안 다른 화면으로 갔으면 그 화면을 뒤로 넘기지 않는다
    await page.evaluate((list) => localStorage.setItem('ces2027.diary.v1', JSON.stringify(list)), DIARY);
    await press(page);
    await page.evaluate(() => { location.hash = '#/find'; });
    await page.locator('.fc-page').waitFor();
    await page.waitForTimeout(7000);
    check((await page.evaluate(() => location.hash)) === '#/find', '사진 지우기를 기다리다 다른 화면으로 갔으면 그 화면에 그대로 있다');
  });
  await k.context.close();

  // ---- 5-3. 사진(Blob)을 못 담는 브라우저(WebKit의 사생활 보호 창 흉내): 까닭을 말하고, 사진을 빼면 글은 남는다
  const v = await t.phone({ map: 'auto', init: () => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function noBlob(value, ...key) { if (value instanceof Blob) throw new DOMException('Error preparing Blob/File data to be stored in object store', 'UnknownError'); return put.call(this, value, ...key); };
  } });
  await part('사진을 못 담는 창', async () => {
    await record(v.page);
    await v.page.evaluate(() => { location.hash = '#/record/new'; });
    await v.page.locator('.diary-form').waitFor();
    await v.page.locator('.diary-form input[type="file"]').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(PNG, 'base64') });
    await v.page.locator('.photo-pick.filled').waitFor();
    await v.page.locator('.diary-form textarea').first().fill('사진 없이 남는 글');
    await v.page.getByRole('button', { name: '폰에 남기기' }).click();
    await v.page.locator('#record-error').waitFor();
    const said = await v.page.locator('#record-error').innerText(), none = ((await get(v.page, 'diary.v1')) || []).length;
    await v.page.getByRole('button', { name: '사진 빼기' }).click();
    await v.page.getByRole('button', { name: '폰에 남기기' }).click();
    await v.page.locator('.record-page').waitFor();
    const list = await get(v.page, 'diary.v1');
    check(/사진을 이 폰에 담지 못했어요/.test(said) && none === 0 && list.length === 1 && list[0].saw === '사진 없이 남는 글' && !list[0].photo, `사진을 못 담는 창이면 까닭을 말하고, 사진을 빼면 글은 남는다 ("${said}")`);
  });
  await v.context.close();

  // ---- 6 · 7. 인터넷을 끊고: 링크로 들어온 명함과 ★ 되돌리기, 만난 사람 · 파일 · 지우기
  const d = await t.phone({ map: 'auto', init: NO_SHARE, acceptDownloads: true });
  await goto(d.page, '#/find');
  await d.page.locator('.fc-page').waitFor();
  await seed(d.page, { interests: INTERESTS });
  await d.page.waitForFunction(() => /다 담았어요/.test(document.body.innerText) && !!navigator.serviceWorker?.controller, null, { timeout: 60000 });
  t.net.up = false;
  if (t.engine === 'chromium') await d.context.setOffline(true);
  const code = (card) => d.page.evaluate(async (x) => { const [C, Q] = await Promise.all([import(`${location.origin}/cardcode.js`), import(`${location.origin}/qr.js`)]); return C.encodeCard(x, Q.versionFor).code; }, card);
  const fresh = await code({ nick: '새로 만난 이', tag: 'job', linkedin: 'made-up-new', lang: 'ko' });
  const noted = await code({ nick: '적어 둔 이', tag: 'job', linkedin: 'made-up-noted', lang: 'ko' });
  const again = await code({ nick: '같은 사람', tag: 'job', linkedin: 'made-up-5', github: 'made-up-5', lang: 'ko' });
  await part('새 사람 되돌리기', async () => {
    await goto(d.page, `#card=${fresh}`);
    await d.page.locator('.nc-kept').waitFor();
    const put = (await get(d.page, 'people.v1')).length;
    await d.page.waitForTimeout(400);
    await d.page.locator('.nc-kept').evaluate((n) => n.scrollIntoView({ block: 'center' }));
    await t.shot(d.page, 'card-undo');
    await d.page.getByRole('button', { name: '되돌리기' }).click();
    check(put === 5 && JSON.stringify(await get(d.page, 'people.v1')) === JSON.stringify(PEOPLE), '끊은 채 링크로 받은 명함은 바로 남고, 「되돌리기」 한 번으로 만난 사람이 앞과 글자까지 같다');
  });
  await part('적은 뒤 되돌리기', async () => {
    await goto(d.page, `#card=${noted}`);
    await d.page.locator('.nc-kept').waitFor();
    const undo = d.page.locator('.nc-kept').getByRole('button', { name: '되돌리기' });
    const first = await undo.isVisible();
    await d.page.locator('.nc-kept input[name="next"]').fill('지어낸 약속');
    await d.page.locator('.nc-kept').getByRole('button', { name: '적기' }).click();
    await d.page.waitForTimeout(200);
    const kept = (await get(d.page, 'people.v1')).some((p) => /지어낸 약속/.test(p.note));
    check(first && kept && !(await undo.isVisible()), '처음 보는 사람도 「다음」을 적은 뒤에는 「되돌리기」가 숨어, 적은 글이 말없이 사라지지 않는다');
    await d.page.evaluate((v) => localStorage.setItem('ces2027.people.v1', JSON.stringify(v)), PEOPLE);
  });
  await part('창 둘에서 되돌리기', async () => {
    // 앞 창이 명함을 남긴 뒤, 뒤 창이 같은 명함을 연다. 뒤 창이 글을 적었으면 앞 창의 되돌리기는 그 글을 지우지 않는다.
    const both = async (write) => {
      await d.page.evaluate((v) => { localStorage.setItem('ces2027.people.v1', JSON.stringify(v)); sessionStorage.clear(); }, PEOPLE);
      await goto(d.page, `#card=${noted}`);
      await d.page.locator('.nc-kept').waitFor();
      const two = await d.context.newPage();
      await goto(two, `#card=${noted}`);
      await two.locator('.nc-kept').waitFor();
      if (write) { await two.locator('.nc-kept input[name="next"]').fill('둘째 창의 약속'); await two.locator('.nc-kept').getByRole('button', { name: '적기' }).click(); await two.waitForTimeout(200); }
      await two.close();
      await d.page.locator('.nc-kept').getByRole('button', { name: '되돌리기' }).click();
      return { people: await get(d.page, 'people.v1'), text: await d.page.locator('.nc-kept').innerText() };
    };
    const w = await both(true), n = await both(false);
    check(w.people.length === 5 && w.people.some((p) => /둘째 창의 약속/.test(p.note)) && /적은 글은 그대로 있어요/.test(w.text), `다른 창에서 적은 글이 있으면 되돌리지 않고 까닭을 말한다 (${w.people.length}명)`);
    check(JSON.stringify(n.people) === JSON.stringify(PEOPLE), '다른 창에서 열기만 했으면 전처럼 되돌려진다');
    await d.page.evaluate((v) => localStorage.setItem('ces2027.people.v1', JSON.stringify(v)), PEOPLE);
  });
  await part('합쳐진 사람 되돌리기', async () => {
    await goto(d.page, `#card=${again}`);
    await d.page.locator('.nc-kept').waitFor();
    const mixed = await get(d.page, 'people.v1');
    await d.page.getByRole('button', { name: '되돌리기' }).click();
    check(mixed.length === 4 && mixed[0].links.length > 1 && JSON.stringify(await get(d.page, 'people.v1')) === JSON.stringify(PEOPLE), '이미 있던 사람에게 합쳐진 것도 「되돌리기」로 합치기 전 그대로 돌아온다');
  });
  await part('★ 되돌리기', async () => {
    await d.page.goto('about:blank');
    await d.page.goto(`${url}?pick=${[ids[1], ids[2], ids[3]].join(',')}#/find`);
    await d.page.locator('.fc-said').waitFor();
    const put = (await get(d.page, 'interests.v1')).length;
    await t.shot(d.page, 'pick-undo');
    await d.page.locator('#pick-undo').click();
    const text = await d.page.locator('.fc-page .head').innerText();
    check(put === 4 && JSON.stringify(await get(d.page, 'interests.v1')) === JSON.stringify(INTERESTS) && /내가 고른 회사 2곳/.test(text) && /링크로 들어온 2곳을 뺐어요/.test(text), '끊은 채 링크로 들어온 ★만 「되돌리기」로 빠지고, 전부터 있던 ★와 다녀온 표시는 그대로다');
  });
  let kept = null; // 지우기 전에 받아 둔 파일: { path, data }
  await part('끊은 채 보기 · 받기 · 지우기', async () => {
    await record(d.page);
    await d.page.waitForFunction(() => [...document.querySelectorAll('.record-page button')].some((b) => b.textContent === '파일로 받기' && !b.disabled));
    const [dl] = await Promise.all([d.page.waitForEvent('download'), d.page.getByRole('button', { name: '파일로 받기' }).click()]);
    const data = JSON.parse(await readFile(await dl.path(), 'utf8'));
    kept = { path: await dl.path(), data };
    await unfold(d.page);
    await d.page.locator('#mine-wipe').click();
    await d.page.waitForTimeout(700);
    await d.page.locator('#mine-wipe').click();
    await d.page.locator('#mine-gone').waitFor();
    const marked = await onlyMark(d.page, await keys(d.page));
    await d.page.locator('.fc-page').waitFor();
    check(data.people?.length === 4 && marked && /갈 회사 고르기/.test(await d.page.locator('h1').first().innerText()), '끊은 채 파일로 받고 지운 뒤에도 앱은 인터넷 없이 처음부터 다시 열린다');
  });
  // ---- 9. 받은 파일 넣기(R110): 지운 폰에 받아 둔 파일을 넣으면 기록 · 사진 · 하루 한 줄 · 만난 사람 · 고른 회사가 돌아온다. 폰에 있는 것은 그대로 두고 없는 것만 더한다.
  await part('끊은 채 받은 파일 넣기', async () => {
    const pickFile = async (file) => { const [chooser] = await Promise.all([d.page.waitForEvent('filechooser'), d.page.locator('#record-back').click()]); await chooser.setFiles(file); }; // 사람처럼 단추를 눌러 고른다(아이폰의 초점이 다르다)
    const said = () => d.page.locator('.record-page section:has(#record-back) [role="status"]').innerText();
    const photoSize = () => d.page.evaluate(async () => {
      const db = await new Promise((ok, no) => { const q = indexedDB.open('ces2027'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
      const blob = await new Promise((ok, no) => { const r = db.transaction('photo', 'readonly').objectStore('photo').get('old-1'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
      db.close();
      return blob ? `${blob.type} ${blob.size}` : '';
    });
    await record(d.page);
    const empty = await d.page.locator('.record-page').innerText();
    check(/아직 기록이 없어요/.test(empty) && await d.page.locator('#record-back').isEnabled() && await d.page.getByRole('button', { name: '파일로 받기' }).isDisabled(), '지운 폰에서도 「받은 파일 넣기」는 누를 수 있다(받을 것은 없다)');
    // 이 앱의 파일이 아닌 것 · 더 새 판의 파일은 넣지 않는다
    await pickFile({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"entries":[{"id":"z","date":"2027-01-06","saw":"남의 파일"}]}') });
    await d.page.waitForFunction(() => /이 앱에서 받은 파일이 아니에요/.test(document.querySelector('.record-page').innerText));
    await pickFile({ name: 'y.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...kept.data, v: 2 })) });
    await d.page.waitForFunction(() => /더 새 앱에서 받은 파일이에요/.test(document.querySelector('.record-page').innerText));
    check((await get(d.page, 'diary.v1')) === null, '이 앱의 파일이 아니거나 더 새 판의 파일이면 까닭을 말하고 아무것도 넣지 않는다');
    // 받아 둔 파일
    await pickFile(kept.path);
    await d.page.waitForFunction(() => /넣었어요:/.test(document.querySelector('.record-page').innerText));
    await d.page.locator('.av-photo').waitFor();
    const line = await said(), text = await d.page.locator('.record-page').innerText();
    const diary = await get(d.page, 'diary.v1');
    const same = (e, w) => ['id', 'date', 'company', 'booth', 'saw', 'felt'].every((k) => e[k] === w[k]) && e.exId === w.exId && (e.learned || '') === (w.learned || '') && (e.phrase || '') === (w.phrase || '');
    check(diary.length === 2 && same(diary.find((e) => e.id === 'old-1'), DIARY[0]) && same(diary.find((e) => e.id === 'new-1'), DIARY[1]) && /앞 판의 일기/.test(text) && /Hello|본 것/.test(text), `받아 둔 파일을 넣으면 기록이 글자 그대로 돌아오고 목록에 보인다 (${diary.length})`);
    const photo = diary.find((e) => e.id === 'old-1').photo;
    check(photo?.bytes === 70 && photo.w === 1 && photo.h === 1 && await photoSize() === 'image/png 70' && !diary.find((e) => e.id === 'new-1').photo, `사진도 폰에 다시 담긴다 (${JSON.stringify(photo)} · ${await photoSize()})`);
    check(JSON.stringify(await get(d.page, 'future.v1')) === JSON.stringify(kept.data.future) && JSON.stringify(await get(d.page, 'interests.v1')) === JSON.stringify(kept.data.interests) && (await get(d.page, 'people.v1')).map((p) => p.id).join() === kept.data.people.map((p) => p.id).join() && /만난 사람 4명/.test(text) && /앞 판의 하루 한 줄/.test(text),
      '하루 한 줄 · 고른 회사(다녀온 표시째) · 만난 사람도 돌아오고 화면에 바로 보인다');
    check(/^넣었어요: 기록 2개 · 사진 1장 · 하루 한 줄 1개 · 만난 사람 4명 · 고른 회사 \d+곳 · 동선 1일 치 · 다녀온 정류장 1곳\.$/.test(line.trim()), `무엇을 넣었는지 단추 곁에 한 줄로 말한다 (${line.trim()})`);
    const shown = await d.page.evaluate(() => { const n = document.querySelector('#record-back').closest('section').querySelector('[role="status"]'); const r = n.getBoundingClientRect(); return document.elementFromPoint(r.left + 8, r.top + r.height / 2) === n && document.activeElement?.id === 'record-back'; });
    check(shown, '넣은 뒤 그 한 줄이 화면에 보인다(아래 탭에 가리지 않는다)');
    await t.shot(d.page, 'put-back');
    // 같은 파일을 또 넣어도 둘이 되지 않는다
    const before = await d.page.evaluate(() => JSON.stringify(['people', 'diary', 'future', 'interests'].map((k) => localStorage.getItem(`ces2027.${k}.v1`))));
    await pickFile(kept.path);
    await d.page.waitForFunction(() => /이 폰에 이미 다 있어요/.test(document.querySelector('.record-page').innerText));
    check(before === await d.page.evaluate(() => JSON.stringify(['people', 'diary', 'future', 'interests'].map((k) => localStorage.getItem(`ces2027.${k}.v1`)))), '같은 파일을 또 넣으면 이미 다 있다고 말하고 한 글자도 바뀌지 않는다');
    // 폰에 있는 것은 폰의 것이 남는다: 고친 기록 · 고친 하루 한 줄은 그대로, 없는 기록만 돌아온다
    await d.page.evaluate(() => {
      const list = JSON.parse(localStorage.getItem('ces2027.diary.v1')).filter((e) => e.id !== 'new-1').map((e) => ({ ...e, saw: '폰에서 고친 글' }));
      localStorage.setItem('ces2027.diary.v1', JSON.stringify(list));
      localStorage.setItem('ces2027.future.v1', JSON.stringify({ '2027-01-06': '폰에서 고친 한 줄' }));
    });
    await record(d.page);
    await pickFile(kept.path);
    await d.page.waitForFunction(() => /넣었어요: 기록 1개\./.test(document.querySelector('.record-page').innerText));
    const mixed = await get(d.page, 'diary.v1');
    check(mixed.length === 2 && mixed.find((e) => e.id === 'old-1').saw === '폰에서 고친 글' && mixed.find((e) => e.id === 'new-1').phrase === 'Hello' && (await get(d.page, 'future.v1'))['2027-01-06'] === '폰에서 고친 한 줄', '폰에 있는 기록과 하루 한 줄은 폰의 것이 남고, 폰에 없는 기록만 더해진다');
  });
  if (t.engine === 'chromium') await d.context.setOffline(false);
  t.net.up = true;
  await d.context.close();

  // ---- 10. 받은 파일 넣기의 틈(R110): 넣는 동안 쓴 글 · 겹쳐 넣기 · 못 담은 사진 · 긴 글에서 잃는 것이 없다.
  //   __hold면 사진을 재는 일이 멈춰 "넣는 도중"이 되고, __room장을 넘으면 사진을 못 담으며(자리가 모자란 폰), __noText면 기록을 못 적는다.
  const r = await t.phone({ map: 'auto', init: () => {
    const size = window.createImageBitmap.bind(window), put = IDBObjectStore.prototype.put, set = Storage.prototype.setItem;
    window.createImageBitmap = async (...a) => { window.__asked = true; while (window.__hold) await new Promise((ok) => setTimeout(ok, 20)); return size(...a); };
    IDBObjectStore.prototype.put = function (...a) { if (this.name === 'photo' && window.__room !== undefined && window.__room-- <= 0) throw new DOMException('full', 'QuotaExceededError'); return put.apply(this, a); };
    Storage.prototype.setItem = function (k, v) { if ((window.__noText && k === 'ces2027.diary.v1') || (window.__noLine && k === 'ces2027.future.v1')) throw new DOMException('full', 'QuotaExceededError'); return set.call(this, k, v); };
  } });
  {
    const pic = `data:image/png;base64,${PNG}`;
    const one = (id, more = {}) => ({ id, date: '2027-01-06', company: '지어낸 회사', exhibitorId: 'x', booth: '1', saw: `글 ${id}`, felt: '', for: [], photo: pic, ...more });
    const file = (entries, more = {}) => ({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ app: 'ces-2027-diary', v: 1, exportedAt: '2027-01-06T00:00:00Z', author: { nick: '', tag: '' }, entries, ...more })) });
    const put = (page, f) => page.locator('input[aria-label="받아 둔 파일 고르기"]').setInputFiles(f);
    const line = (page) => page.evaluate(() => document.querySelector('#record-back')?.closest('section').querySelector('[role="status"]').textContent || '');
    const ended = async (page) => { await page.waitForFunction(() => { const b = document.querySelector('#record-back'); return b && !b.disabled && b.closest('section').querySelector('[role="status"]').textContent; }); return line(page); };
    const top = (page) => page.evaluate(() => document.querySelector('.record-page .head [role="status"]')?.textContent || '');
    const photos = (page) => page.evaluate(async () => {
      const db = await new Promise((ok, no) => { const q = indexedDB.open('ces2027'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
      const got = db.objectStoreNames.contains('photo') ? await new Promise((ok, no) => { const q = db.transaction('photo').objectStore('photo').getAllKeys(); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }) : [];
      db.close();
      return got.join();
    });
    // 빈 폰에서 시작한다
    const clean = async (values = {}) => {
      await goto(r.page, '#/record');
      await r.page.evaluate(async (v) => {
        localStorage.clear(); sessionStorage.clear();
        await new Promise((ok) => { const q = indexedDB.deleteDatabase('ces2027'); q.onsuccess = q.onerror = q.onblocked = ok; });
        for (const [k, x] of Object.entries(v)) localStorage.setItem(`ces2027.${k}`, JSON.stringify(x));
      }, values);
      await record(r.page);
    };
    const idsOf = async (page) => ((await get(page, 'diary.v1')) || []).map((e) => e.id).sort().join();
    const today = await r.page.evaluate(() => { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; });
    const mine = r.page.locator('.record-page textarea[aria-labelledby="record-future-h"]'); // 「더 보기」 안의 하루 한 줄(clean이 펴 둔다)

    await part('넣는 동안 쓴 글', async () => {
      await clean();
      await r.page.evaluate(() => { window.__hold = true; });
      await put(r.page, file([one('e1'), one('e2')], { future: { [today]: '파일의 옛 줄', '2027-01-05': '어제 줄' }, linkedin: 'https://www.linkedin.com/in/made-up-file' }));
      await r.page.waitForFunction(() => window.__asked);
      await mine.click();
      await r.page.keyboard.type('넣는 동안 쓴 줄');
      await r.page.evaluate(() => { localStorage.setItem('ces2027.linkedin.v1', JSON.stringify('https://www.linkedin.com/in/made-up-phone')); window.__hold = false; });
      const said = await ended(r.page);
      await r.page.keyboard.type(' 이어서');
      const future = await get(r.page, 'future.v1');
      check(future[today] === '넣는 동안 쓴 줄 이어서' && await mine.inputValue() === '넣는 동안 쓴 줄 이어서' && future['2027-01-05'] === '어제 줄' && await idsOf(r.page) === 'e1,e2', `넣는 동안 쓴 오늘의 한 줄이 남고, 이어서 치는 글도 끊기지 않는다 (${future[today]} · ${said})`);
      check(await get(r.page, 'linkedin.v1') === 'https://www.linkedin.com/in/made-up-phone' && !/링크드인/.test(said), '넣는 동안 적은 링크드인 주소도 폰의 것이 남는다');
    });
    await part('넣는 동안 빈 칸에 손', async () => {
      await clean();
      await r.page.evaluate(() => { window.__hold = true; });
      await put(r.page, file([one('e1')], { future: { [today]: '파일의 오늘 줄' } }));
      await r.page.waitForFunction(() => window.__asked);
      await mine.click();
      await r.page.evaluate(() => { window.__hold = false; });
      await ended(r.page);
      check(await mine.inputValue() === '파일의 오늘 줄', '빈 칸에 손만 두었으면 넣은 오늘의 한 줄이 칸에 보인다(모르고 덮어쓰지 않게)');
    });
    await part('넣는 동안 지운 기록', async () => {
      await clean({ 'diary.v1': [{ id: 'e1', date: '2027-01-06', exId: '', company: '', booth: '', saw: '폰의 글', felt: '', for: [], sent: null }] });
      await r.page.evaluate(() => { window.__hold = true; });
      await put(r.page, file([one('e1'), one('e2')]));
      await r.page.waitForFunction(() => window.__asked);
      await r.page.evaluate(() => { localStorage.setItem('ces2027.diary.v1', '[]'); window.__hold = false; });
      await ended(r.page);
      check(await idsOf(r.page) === 'e2' && await photos(r.page) === 'e2', `넣는 동안 지운 기록은 되살아나지 않고, 주인 없는 사진도 안 남는다 (${await idsOf(r.page)} · 사진 ${await photos(r.page)})`);
    });
    await part('넣는 도중에 또 넣기', async () => {
      await clean();
      const f = file([one('e1'), one('e2'), one('e3')]);
      await r.page.evaluate(() => { window.__hold = true; });
      await put(r.page, f);
      await r.page.waitForFunction(() => window.__asked);
      await r.page.evaluate(() => { location.hash = '#/find'; });
      await r.page.locator('.fc-page').waitFor();
      await r.page.evaluate(() => { location.hash = '#/record'; });
      await r.page.locator('#record-back').waitFor();
      await put(r.page, f);
      await r.page.waitForTimeout(200);
      await r.page.evaluate(() => { window.__hold = false; });
      await r.page.waitForFunction(() => /^넣었어요/.test(document.querySelector('.record-page .head [role="status"]')?.textContent));
      const said = await top(r.page);
      await r.page.waitForTimeout(400);
      check(await idsOf(r.page) === 'e1,e2,e3' && await photos(r.page) === 'e1,e2,e3', `넣는 도중에 다른 탭에 갔다 와 또 넣어도 기록이 둘이 되지 않는다 (${await idsOf(r.page)} · ${said})`);
    });
    await part('창 둘에서 함께 넣기', async () => {
      await clean();
      const f = file([one('e1'), one('e2')]);
      const two = await r.context.newPage();
      await record(two);
      // 뒤 창이 넣는 도중에 앞 창도 넣는다
      await two.evaluate(() => { window.__hold = true; });
      await put(two, f);
      await two.waitForFunction(() => window.__asked);
      await put(r.page, f);
      await r.page.waitForTimeout(700);
      await two.evaluate(() => { window.__hold = false; });
      await ended(two); await ended(r.page);
      check(await idsOf(r.page) === 'e1,e2', `창 둘에서 함께 넣어도 기록이 둘이 되지 않는다 (${await idsOf(r.page)})`);
      // 뒤 창은 글을 못 적어 물러난다. 앞 창이 담은 사진은 남는다.
      await clean();
      await record(two);
      await two.evaluate(() => { window.__hold = true; window.__noText = true; window.__asked = false; });
      await put(two, f);
      await two.waitForFunction(() => window.__asked);
      await put(r.page, f);
      await r.page.waitForTimeout(700);
      await two.evaluate(() => { window.__hold = false; });
      const back = await ended(two);
      await ended(r.page);
      await two.waitForTimeout(300);
      check(/넣지 않았어요/.test(back) && await idsOf(r.page) === 'e1,e2' && await photos(r.page) === 'e1,e2', `한 창이 물러나도 다른 창이 담은 사진은 그대로다 (사진 ${await photos(r.page)})`);
      await two.close();
      // 혼자 넣다 글을 못 적으면 아무것도 안 남는다
      await clean();
      await r.page.evaluate(() => { window.__noText = true; });
      await put(r.page, f);
      const none = await ended(r.page);
      check(/넣지 않았어요/.test(none) && await idsOf(r.page) === '' && await photos(r.page) === '', '글을 못 적으면 담은 사진도 도로 빼서 넣다 만 것이 없다');
    });
    await part('못 담은 사진', async () => {
      await clean();
      const f = file([one('e1'), one('e2'), one('e3'), one('e4')]);
      await r.page.evaluate(() => { window.__room = 1; });
      await put(r.page, f);
      const first = await ended(r.page);
      const lost = r.page.getByText('사진이 빠졌어요');
      await lost.first().waitFor().catch(() => {});
      check(/사진 1장/.test(first) && /사진 3장은 담지 못했어요/.test(first) && /같은 파일을 다시 넣/.test(first) && await lost.count() === 3 && await idsOf(r.page) === 'e1,e2,e3,e4', `못 담은 사진이 있으면 몇 장인지와 다시 넣는 길을 말하고, 그 기록에 표시가 남는다 (${first})`);
      await put(r.page, f);
      await r.page.waitForFunction((was) => { const b = document.querySelector('#record-back'); return !b.disabled && b.closest('section').querySelector('[role="status"]').textContent !== was; }, first).catch(() => {});
      const again = await line(r.page);
      check(!/이미 다 있어요/.test(again) && /사진 3장은 담지 못했어요/.test(again), `아직 자리가 없으면 「이미 다 있어요」라고 하지 않는다 (${again})`);
      await r.page.evaluate(() => {
        window.__room = undefined;
        localStorage.setItem('ces2027.diary.v1', JSON.stringify(JSON.parse(localStorage.getItem('ces2027.diary.v1')).map((e) => (e.id === 'e2' ? { ...e, saw: '폰에서 고친 글' } : e))));
      });
      await record(r.page);
      await put(r.page, f);
      const filled = await ended(r.page);
      await r.page.waitForTimeout(400);
      check(/^넣었어요: 사진 3장\.$/.test(filled) && await photos(r.page) === 'e1,e2,e3,e4' && await lost.count() === 0 && (await get(r.page, 'diary.v1')).find((e) => e.id === 'e2').saw === '폰에서 고친 글', `자리를 비우고 같은 파일을 다시 넣으면 빠진 사진만 채워지고 글은 폰의 것이 남는다 (${filled})`);
      await record(r.page);
      await put(r.page, f);
      check(/^이 폰에 이미 다 있어요\.$/.test(await ended(r.page)), '다 채운 뒤에는 이미 다 있다고 말한다');
    });
    await part('사진 표시도 없는 기록', async () => {
      await clean({ 'diary.v1': [{ id: 'e1', date: '2027-01-06', exId: '', company: '', booth: '', saw: '폰의 글', felt: '', for: [], sent: null }] });
      await put(r.page, file([one('e1')]));
      const said = await ended(r.page);
      const [e] = await get(r.page, 'diary.v1');
      check(/사진 1장/.test(said) && e.saw === '폰의 글' && e.photo?.w === 1 && await photos(r.page) === 'e1', `기록은 있는데 사진이 없으면 사진만 담고 글은 그대로 둔다 (${said})`);
    });
    await part('긴 글', async () => {
      await clean();
      await put(r.page, file([one('e1', { photo: undefined, phrase: 'a'.repeat(3001), learned: '가'.repeat(2500), booth: '1234 · '.repeat(20) })], { talks: [{ id: 't1', date: '2027-01-06', kind: 'block', lines: [{ lang: 'en', text: 'b'.repeat(3500) }] }] }));
      const said = await ended(r.page);
      const [e] = await get(r.page, 'diary.v1'), [talk] = await get(r.page, 'talks.v1');
      check(e.phrase.length === 3001 && e.learned.length === 2500 && e.booth.length === 140 && talk.lines[0].text.length === 3500 && !/앞부분만/.test(said), `앱에서 쓴 긴 글은 한 글자도 잘리지 않는다 (${e.phrase.length} · ${e.learned.length} · ${e.booth.length} · ${talk.lines[0].text.length})`);
      await clean();
      await put(r.page, file([one('e1', { photo: undefined, saw: 'a'.repeat(150000) })]));
      check(/너무 긴 글 1개는 앞부분만 넣었어요/.test(await ended(r.page)), '그래도 자른 글이 있으면 화면이 말한다');
    });
    await part('동선 · 판', async () => {
      await clean();
      await put(r.page, file([], { stops: STOPS, stopsSeen: { s1: true } }));
      const only = await ended(r.page);
      check(/^넣었어요: 동선 1일 치 · 다녀온 정류장 1곳\.$/.test(only) && JSON.stringify((await get(r.page, 'stops.v1'))?.[0].줄.map((s) => s.id)) === '["s1"]' && (await get(r.page, 'stopsSeen.v1'))?.s1 === true, `동선만 든 파일도 넣는다 (${only})`);
      await clean();
      await put(r.page, file([one('e1')], { stops: STOPS }));
      const both = await ended(r.page);
      check(/^넣었어요: 기록 1개 · 사진 1장 · 동선 1일 치\.$/.test(both), `다른 것과 함께 동선도 넣고 그렇게 말한다 (${both})`);
      await clean();
      await put(r.page, file([one('e1')], { v: 0 }));
      const old = await ended(r.page);
      check(!/새 앱/.test(old) && /넣지 않았어요/.test(old) && (await get(r.page, 'diary.v1')) === null, `더 옛 판의 파일에는 「더 새 앱」이라고 하지 않는다 (${old})`);
    });
    // ---- 11. 넣는 동안 열려 있던 화면(R110): 옛 상태를 들고 있다가 넣은 것을 덮지 않는다. 넣은 것과 새로 쓴 것이 둘 다 남는다.
    const phoneRow = (id, more = {}) => ({ id, date: '2027-01-06', exId: '', company: '', booth: '', saw: `폰의 ${id}`, felt: '', for: [], sent: null, ...more });
    const LOST = { bytes: Buffer.from(PNG, 'base64').length, w: 1, h: 1 };
    const hold = async (page, f) => { await page.evaluate(() => { window.__hold = true; window.__asked = false; }); await put(page, f); await page.waitForFunction(() => window.__asked); };
    const move = async (page, hash, wait) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.locator(wait).first().waitFor(); if (hash === '#/record') await more(page); };
    const free = async (page) => { await page.evaluate(() => { window.__hold = false; }); await page.waitForFunction(() => navigator.locks.query().then((q) => !q.held.length && !q.pending.length)); await page.waitForTimeout(300); };
    const learned = (page) => page.locator('textarea[name="learned"]');
    const keep = async (page) => { await page.getByRole('button', { name: '폰에 남기기' }).click(); await page.locator('#record-back').waitFor(); await page.waitForTimeout(300); };
    const TODAY = { future: { [today]: '파일의 오늘 줄' } };

    await part('넣는 중이라는 말', async () => {
      await clean();
      await hold(r.page, file([one('e1')]));
      const here = await line(r.page);
      await move(r.page, '#/find', '.fc-page');
      await move(r.page, '#/record', '#record-back');
      check(/넣고 있어요/.test(here) && /넣고 있어요/.test(await top(r.page)) && await r.page.locator('#record-back').isDisabled(), `넣는 동안 그렇다고 말하고, 다른 탭에 다녀와도 말한다 (${here})`);
      await move(r.page, '#/find', '.fc-page');
      await free(r.page);
      await move(r.page, '#/record', '#record-back');
      check(/^넣었어요: 기록 1개 · 사진 1장/.test(await top(r.page)) && await r.page.locator('#record-back').isEnabled(), `다른 화면에 있는 동안 끝나면 다음에 열 때 결과를 말한다 (${await top(r.page)})`);
    });
    await part('사진이 빠진 기록을 열어 둔 채 넣기', async () => {
      const f = file([one('e1'), one('e2'), one('e3')]);
      const seeded = { 'diary.v1': ['e1', 'e2', 'e3'].map((id) => phoneRow(id, { photo: LOST })) };
      await clean(seeded);
      await hold(r.page, f);
      await move(r.page, '#/record/edit/e1', 'textarea[name="learned"]');
      await r.page.getByText('사진이 이 폰에 없어요.').waitFor();
      await learned(r.page).fill('새로 배운 것');
      await free(r.page);
      const shown = await r.page.locator('.photo-field img').isVisible();
      await keep(r.page);
      let e = (await get(r.page, 'diary.v1')).find((x) => x.id === 'e1');
      check(shown && e.photo?.w === 1 && e.learned === '새로 배운 것' && await r.page.locator('.av-photo').count() === 3, `열어 둔 기록에 채운 사진이 보이고, 남겨도 사진과 새 글이 둘 다 남는다 (사진 표시 ${!!e.photo})`);
      // 넣기가 끝나기 전에 남긴다
      await clean(seeded);
      await hold(r.page, f);
      await move(r.page, '#/record/edit/e1', 'textarea[name="learned"]');
      await r.page.getByText('사진이 이 폰에 없어요.').waitFor();
      await learned(r.page).fill('먼저 남긴 것');
      await keep(r.page);
      await free(r.page);
      e = (await get(r.page, 'diary.v1')).find((x) => x.id === 'e1');
      check(e.photo?.w === 1 && e.learned === '먼저 남긴 것' && await photos(r.page) === 'e1,e2,e3', '넣는 도중에 남겨도 사진과 새 글이 둘 다 남는다');
      // 다른 창이 넣었다: 이 창에는 알림이 오지 않는다
      await clean(seeded);
      const two = await r.context.newPage();
      await record(two);
      await move(r.page, '#/record/edit/e1', 'textarea[name="learned"]');
      await r.page.getByText('사진이 이 폰에 없어요.').waitFor();
      await put(two, f);
      await ended(two);
      await learned(r.page).fill('다른 창');
      await keep(r.page);
      e = (await get(r.page, 'diary.v1')).find((x) => x.id === 'e1');
      check(e.photo?.w === 1 && e.learned === '다른 창', `다른 창이 채운 사진도 남길 때 다시 보고 지킨다 (사진 표시 ${!!e.photo})`);
      await two.close();
    });
    await part('사진은 있는데 표시가 없는 기록', async () => {
      await clean();
      const f = file([one('e1'), one('e2')]);
      await put(r.page, f);
      await ended(r.page);
      // 채우다 앱이 꺼진 꼴: 사진은 칸에 있고 기록에는 표시가 없다
      await r.page.evaluate(() => localStorage.setItem('ces2027.diary.v1', JSON.stringify(JSON.parse(localStorage.getItem('ces2027.diary.v1')).map(({ photo, ...e }) => (e.id === 'e1' ? e : { ...e, photo })))));
      await record(r.page);
      await put(r.page, f);
      const said = await ended(r.page);
      const e = (await get(r.page, 'diary.v1')).find((x) => x.id === 'e1');
      check(/^넣었어요: 사진 1장/.test(said) && e.photo?.bytes === LOST.bytes && e.photo.w === 1, `칸에 있는 사진에 표시를 다시 달고, 「이미 다 있어요」라고 하지 않는다 (${said} · ${JSON.stringify(e.photo)})`);
    });
    await part('열어 둔 기록을 지우기', async () => {
      await clean({ 'diary.v1': [phoneRow('e1'), phoneRow('e2')] });
      await hold(r.page, file([one('e1')]));
      await move(r.page, '#/record/edit/e1', 'textarea[name="learned"]');
      await free(r.page);
      const del = r.page.locator('.diary-form .warn-btn', { hasText: '지우기' }).last();
      await del.click(); await r.page.waitForTimeout(700); await del.click();
      await r.page.locator('#record-back').waitFor();
      check(await idsOf(r.page) === 'e2' && await photos(r.page) === '', `그 사이 들어온 사진도 기록과 같이 지워진다 (사진 ${await photos(r.page) || '없음'})`);
    });
    await part('넣는 동안 다른 탭에 다녀온 한 줄', async () => {
      await clean();
      await hold(r.page, file([one('e1')], { ...TODAY, people: [person(1)] }));
      await move(r.page, '#/find', '.fc-page');
      await move(r.page, '#/record', '#record-back');
      await free(r.page);
      await more(r.page);
      const seen = [await mine.inputValue(), await r.page.locator('.record-page .stop-open', { hasText: '글 e1' }).count(), await r.page.locator('#mine-people h2').innerText(), /^넣었어요/.test(await top(r.page))].join(' · ');
      await mine.click(); await r.page.keyboard.press('ControlOrMeta+End'); await r.page.keyboard.type(' 그리고 새 줄');
      const now = (await get(r.page, 'future.v1'))[today];
      check(/^파일의 오늘 줄 · 1 · 만난 사람 1명 · true$/.test(seen) && now.includes('파일의 오늘 줄') && now.includes('새 줄'), `돌아온 화면에도 넣은 줄 · 기록 · 사람 · 결과가 보이고, 이어 쓴 글과 둘 다 남는다 (${seen} → ${now})`);
      // 다른 창이 넣었다
      await clean();
      const two = await r.context.newPage();
      await record(two);
      await put(two, file([one('e1')], TODAY));
      await ended(two);
      await r.page.waitForTimeout(300);
      await mine.click(); await r.page.keyboard.press('ControlOrMeta+End'); await r.page.keyboard.type(' 앞 창의 줄');
      const both = (await get(r.page, 'future.v1'))[today];
      check(both.includes('파일의 오늘 줄') && both.includes('앞 창의 줄'), `다른 창이 넣은 한 줄도 덮지 않는다 (${both})`);
      await two.close();
      // 폰에 못 적은 글이 칸에 있는 채 넣었다
      await clean();
      await r.page.evaluate(() => { window.__noLine = true; });
      await mine.click(); await r.page.keyboard.type('못 적은 글');
      await r.page.evaluate(() => { window.__noLine = false; });
      await put(r.page, file([one('e1')], TODAY));
      await ended(r.page);
      await mine.click(); await r.page.keyboard.press('ControlOrMeta+End'); await r.page.keyboard.type('!');
      const kept = (await get(r.page, 'future.v1'))[today];
      check(kept === '파일의 오늘 줄\n못 적은 글!' && await mine.inputValue() === kept, `못 적은 글이 칸에 있었으면 넣은 줄 아래에 잇는다 (${JSON.stringify(kept)})`);
    });
    await part('목록과 함께 떠 있는 쓰는 칸', async () => {
      // 목록 안에 다른 칸이 떠 있어도 넣기가 그 칸을 새로 만들거나 손을 떼게 하지 않는다. 날 묶음 바로 위에 글 칸과 사진 칸을 하나씩 세워 본다.
      for (const [name, writing] of [['쓰는 중', true], ['손을 뗀 뒤', false]]) {
        await clean();
        await r.page.evaluate(() => {
          const box = document.createElement('form'); box.id = 'beside';
          box.innerHTML = '<textarea></textarea><input type="file">';
          document.querySelector('.record-page > .head').after(box);
          window.__beside = [...box.children];
        });
        await r.page.locator('#beside input').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(PNG, 'base64') });
        await hold(r.page, file([one('e1')], { ...TODAY, people: [person(1)] }));
        await r.page.locator('#beside textarea').click();
        await r.page.keyboard.type('쓰던 글');
        if (!writing) await r.page.evaluate(() => document.activeElement.blur());
        await free(r.page);
        if (writing) await r.page.keyboard.type(' 이어서');
        const [text, picked, held] = await r.page.evaluate(() => [window.__beside[0].value, window.__beside[1].files.length, window.__beside.every((n) => n.isConnected)]);
        check(held && picked === 1 && text === (writing ? '쓰던 글 이어서' : '쓰던 글') && await r.page.locator('.record-page .stop-open', { hasText: '글 e1' }).count() === 1, `목록과 함께 떠 있는 칸의 글과 고른 사진이 넣은 뒤에도 남는다(${name}: ${text} · 사진 ${picked})`);
      }
    });
    await part('넣는 동안 연 링크드인', async () => {
      const address = 'https://www.linkedin.com/in/made-up-file';
      await clean();
      await hold(r.page, file([one('e1')], { linkedin: address }));
      await move(r.page, '#/in', '.in-form');
      await free(r.page);
      check(await r.page.locator('.in-qr').count() === 1 && /made-up-file/.test(await r.page.locator('.in-url').innerText().catch(() => '')), '빈 주소 칸을 열어 두었으면 넣은 주소의 QR이 보인다');
      await clean();
      await hold(r.page, file([one('e1')], { linkedin: address }));
      await move(r.page, '#/in', '.in-form');
      await r.page.locator('.in-form input').fill('linkedin.com/in/made-up-typed');
      await free(r.page);
      const make = r.page.getByRole('button', { name: 'QR 만들기' });
      await make.click();
      const first = await get(r.page, 'linkedin.v1'), asked = await r.page.locator('#in-error').innerText().catch(() => '');
      if (await make.count()) await make.click();
      check(first === address && /made-up-file/.test(asked) && /made-up-typed/.test(await get(r.page, 'linkedin.v1')), `적던 주소로 말없이 덮지 않고 한 번 더 묻는다 (${asked})`);
    });
    await part('넣는 동안 열어 둔 회사의 별표', async () => {
      const ex = (await r.page.evaluate(() => fetch('data/exhibitors.json').then((x) => x.json()))).ex.find((x) => x[7]?.some((b) => b.endsWith('@LVCC_N')));
      const f = file([one('e1')], { interests: [{ id: ex[0], day: 1 }] });
      for (const [name, hash, button] of [['고른 회사 화면', '#/find', `.fc-star[aria-label="${ex[1]} 고르기"]`], ['지도의 카드', `#/map/at/${ex[0]}/${encodeURIComponent(ex[7][0].split('@').reverse().join('|'))}`, '.card button[aria-pressed]']]) {
        await clean();
        await hold(r.page, f);
        await move(r.page, hash, hash === '#/find' ? '.fc-page' : button);
        if (hash === '#/find') { await r.page.locator('.fc-page input[type="search"]').fill(ex[1]); await r.page.locator(button).first().waitFor(); }
        const star = r.page.locator(button).first();
        const was = await star.getAttribute('aria-pressed');
        await free(r.page);
        await star.click();
        await r.page.waitForTimeout(200);
        const list = await get(r.page, 'interests.v1') || [];
        check(was === 'false' && list.some((x) => x.id === ex[0] && x.day === 1) && await star.getAttribute('aria-pressed') === 'true', `${name}: 빈 별을 눌렀는데 막 들어온 회사가 빠지지 않는다 (${JSON.stringify(list)})`);
      }
    });
    // 지우기. 붙들어 두면(grip) 사진 칸을 비우는 일이 풀어 줄 때(loose)까지 끝나지 않아 「지우는 중」이 이어진다.
    const open2 = async (page) => { await more(page); if (!(await page.locator('#mine-wipe').isVisible())) { await mid(page, '#mine-box summary'); await page.locator('#mine-box summary').click(); } await mid(page, '#mine-wipe'); };
    const wipe2 = async (page, between) => { await open2(page); await page.locator('#mine-wipe').click(); await page.waitForTimeout(700); await between?.(); await page.locator('#mine-wipe').click(); };
    const grip = (page) => page.evaluate(async () => { window.__grip = await new Promise((ok, no) => { const q = indexedDB.open('ces2027'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }); });
    const loose = (page) => page.evaluate(() => window.__grip?.close());
    const fresh = async (page) => { await page.waitForFunction(() => !document.querySelector('.wiping'), null, { timeout: 8000 }).catch(() => {}); await page.waitForURL(/#\/(find)?$/, { timeout: 25000 }).catch(() => {}); await page.locator('.fc-page').waitFor({ timeout: 8000 }).catch(() => {}); await page.waitForTimeout(800); };
    const own = (id) => ({ id, date: '2027-01-06', exId: '', company: '', booth: '', saw: '폰의 글', felt: '', for: [], sent: null });
    const add = (page, id) => page.evaluate((e) => { const k = 'ces2027.diary.v1'; localStorage.setItem(k, JSON.stringify([...JSON.parse(localStorage.getItem(k) || '[]'), e])); }, own(id));
    await part('넣는 동안 지우고 바로 새 글', async () => {
      await clean({ 'diary.v1': [own('m1')] });
      await move(r.page, '#/find', '.fc-page'); // 뒤로 갈 화면이 앱 안에 있게
      await move(r.page, '#/record', '#record-back');
      await hold(r.page, file([one('e1')], TODAY));
      await grip(r.page);
      await wipe2(r.page);
      await r.page.waitForTimeout(150);
      // 바로 새 글을 쓰려 한다. 쓸 수 있었으면 그 글은 남아야 한다.
      const quickSaw = r.page.locator('.quick-form textarea[name="saw"]'); // 맨 위의 쓰는 칸(R114)
      const wrote = await quickSaw.click({ timeout: 1000 }).then(async () => { await quickSaw.fill('기다리는 동안 쓴 글'); await keep(r.page); return true; }).catch(() => false);
      const cover = await r.page.evaluate(() => {
        const box = document.querySelector('.wiping'); if (!box) return '덮개 없음';
        const open = [[5, 5], [innerWidth / 2, innerHeight / 2], [innerWidth - 5, innerHeight - 5], [innerWidth / 4, innerHeight - 30]].filter(([x, y]) => !box.contains(document.elementFromPoint(x, y))).length;
        return `${box.textContent} · 뚫린 곳 ${open} · 눌리는 뒤 화면 ${[...document.body.children].filter((n) => n !== box && n.tagName !== 'SCRIPT' && !n.inert).length}`;
      });
      if (!wrote) await r.page.goBack().catch(() => {});
      await r.page.waitForTimeout(200);
      const still = await r.page.locator('.wiping').count();
      await loose(r.page);
      await r.page.evaluate(() => { window.__hold = false; });
      const said = await r.page.locator('#mine-gone').innerText({ timeout: 4000 }).catch(() => '말 없음');
      await fresh(r.page);
      const left = (await get(r.page, 'diary.v1')) || [];
      check(wrote ? left.some((e) => e.saw === '기다리는 동안 쓴 글') : /^지우는 중이에요.* · 뚫린 곳 0 · 눌리는 뒤 화면 0$/.test(cover) && still === 1, `지우기를 누르고 바로 새 글을 쓰려 해도 말없이 잃지 않는다: 끝날 때까지 화면 전체가 덮이고 뒤로 가기로도 안 걷힌다 (${wrote ? '글을 썼다' : '못 썼다'} · ${cover} · 남은 기록 ${left.length})`);
      check(!left.some((e) => e.id === 'e1' || e.id === 'm1') && !(await get(r.page, 'future.v1')) && await photos(r.page) === '' && /넣던 파일도 그만뒀어요/.test(said) && !(await r.page.locator('.wiping').count()), `넣던 파일의 것도 남지 않고, 그만뒀다고 말하고 덮개가 걷힌다 (${said} · 기록 ${left.map((e) => e.id).join() || '없음'} · 사진 ${await photos(r.page) || '없음'} · 덮개 ${await r.page.locator('.wiping').count()})`);
    });
    await part('다른 창의 새 글', async () => {
      await clean({ 'diary.v1': [own('m1')] });
      const two = await r.context.newPage();
      await record(two);
      await wipe2(r.page, () => add(two, 'n1'));
      await r.page.waitForTimeout(500);
      const said = await r.page.locator('#mine-box [role="status"]').last().innerText({ timeout: 2000 }).catch(() => '말 없음');
      check(await idsOf(r.page) === 'm1,n1' && /그 사이 새 글이 생겨서 지우지 않았어요/.test(said) && !(await r.page.locator('.wiping').count()), `두 번 누르는 사이 다른 창에 새 글이 생기면 지우지 않고 그렇게 말한다 (${await idsOf(r.page) || '기록 없음'} · ${said})`);
      // 두 번째로 누른 뒤에 다른 창이 쓴 글은 남는다(사진 칸은 아직 비우는 중이다)
      await clean({ 'diary.v1': [own('m1')] });
      await hold(two, file([one('e1')]));
      await grip(two);
      await wipe2(r.page);
      await r.page.waitForTimeout(300);
      await add(two, 'n2');
      await loose(two);
      await two.evaluate(() => { window.__hold = false; });
      await fresh(r.page);
      check(await idsOf(r.page) === 'n2', `지우기를 누른 뒤에 다른 창에서 쓴 글은 지워지지 않는다 (${await idsOf(r.page) || '기록 없음'})`);
      await two.close();
    });
    await part('15초 넘게 멈춘 넣기', async () => {
      await clean({ 'diary.v1': [own('m1')] });
      const two = await r.context.newPage();
      await record(two);
      await hold(two, file([one('e1'), one('e2')], TODAY));
      const t0 = Date.now();
      await wipe2(r.page);
      await fresh(r.page);
      const took = Date.now() - t0;
      await two.waitForTimeout(Math.max(0, 15500 - took));
      await two.evaluate(() => { window.__hold = false; });
      const said = await ended(two);
      await two.waitForTimeout(300);
      check(await idsOf(two) === '' && !(await get(two, 'future.v1')) && await photos(two) === '' && /지워서 파일 넣기를 그만뒀어요/.test(said) && took < 12000, `멈췄던 넣기가 지운 뒤에 살아나도 파일의 것이 되돌아오지 않고, 그만뒀다고 말한다. 지우기는 기다리지 않는다 (${took}ms · ${await idsOf(two) || '기록 없음'} · ${said})`);
      // 지운 뒤 다시 넣으면 다 들어온다
      await put(two, file([one('e1'), one('e2')], TODAY));
      await two.waitForFunction(() => /^넣었어요/.test(document.querySelector('#record-back').closest('section').querySelector('[role="status"]').textContent)).catch(() => {});
      check(await idsOf(two) === 'e1,e2' && await photos(two) === 'e1,e2' && (await two.evaluate(() => Object.keys(localStorage).filter((k) => /putting/.test(k)).length)) === 0, `지운 뒤 같은 파일을 다시 넣으면 다 들어오고, 넣는 중이라는 표가 남지 않는다 (${await idsOf(two)})`);
      await two.close();
    });
    await part('못 지운 때', async () => {
      await clean({ 'diary.v1': [own('m1')] });
      await r.page.evaluate(() => { const was = Storage.prototype.removeItem; Storage.prototype.removeItem = function (k) { if (k === 'ces2027.diary.v1') throw new Error('막힘'); return was.call(this, k); }; });
      await wipe2(r.page);
      await r.page.waitForTimeout(400);
      const said = await r.page.locator('#mine-box [role="status"]').last().innerText({ timeout: 2000 }).catch(() => '말 없음');
      check(/지우지 못했어요/.test(said) && !(await r.page.locator('.wiping').count()) && await r.page.locator('#mine-wipe').isEnabled(), `저장 칸이 막혀 못 지웠으면 덮개 없이 그렇게 말하고, 다시 누를 수 있다 (${said})`);
      await r.page.reload();
    });
    await part('지우는 중 덮개', async () => {
      const seen = [];
      for (const [w, h, size, theme] of [[390, 844, 1, 'light'], [390, 844, 1, 'dark'], [320, 568, 4, 'light']]) {
        await r.page.setViewportSize({ width: w, height: h });
        await clean({ 'diary.v1': [own('m1')], 'text.v1': size, 'theme.v1': theme });
        await r.page.reload(); await record(r.page);
        const was = await r.page.evaluate(() => ({ size: parseFloat(getComputedStyle(document.querySelector('.record-page')).fontSize), bg: getComputedStyle(document.body).backgroundColor }));
        await grip(r.page);
        await wipe2(r.page);
        await r.page.waitForTimeout(200);
        seen.push(await r.page.evaluate(({ size, bg }) => { const b = document.querySelector('.wiping'), p = b?.querySelector('p').getBoundingClientRect(), q = b?.getBoundingClientRect(); return !!b && q.width === innerWidth && q.height === innerHeight && p.left >= 0 && p.right <= innerWidth && p.top >= 0 && p.bottom <= innerHeight && b.scrollWidth <= b.clientWidth && parseFloat(getComputedStyle(b).fontSize) === size && getComputedStyle(b).backgroundColor === bg; }, was));
        await t.shot(r.page, `wiping-${w}-${size}-${theme}`);
        await loose(r.page);
        await fresh(r.page);
      }
      await r.page.setViewportSize({ width: 390, height: 844 });
      check(seen.join() === 'true,true,true', `덮개가 390x844(밝게 · 어둡게)와 320x568 가장 큰 글자에서 화면을 다 덮고, 쓰던 글자 크기와 화면 색 그대로 글이 다 보인다 (${seen.join()})`);
    });
    await part('작은 폰 · 큰 글자', async () => {
      await r.page.setViewportSize({ width: 320, height: 568 });
      // 결과 한 줄의 처음 · 가운데 · 끝이 모두 보이나(아래 탭에 가리지 않나)
      const seen = () => r.page.evaluate(() => {
        const n = document.querySelector('#record-back').closest('section').querySelector('[role="status"]');
        const range = document.createRange(); range.selectNodeContents(n);
        const q = [...range.getClientRects()], dock = document.querySelector('.tabs').getBoundingClientRect();
        return q.length > 0 && q.every((b) => b.top >= 0 && (b.bottom <= dock.top || b.top >= dock.bottom) && document.elementFromPoint(b.left + 2, b.top + b.height / 2) === n);
      });
      const lines = [];
      for (const [name, f] of [['넣음', file([one('e1'), one('e2', { date: '2027-01-05' })], { future: { '2027-01-05': '지어낸 한 줄' }, people: [person(1)], interests: [{ id: 'x', day: 1 }], linkedin: 'https://www.linkedin.com/in/made-up', stops: STOPS })], ['못 넣음', file([one('e1')], { v: 2 })]]) {
        await clean({ 'text.v1': 4, 'diary.v1': [{ id: 'm1', date: '2027-01-07', exId: '', company: '', booth: '', saw: '폰의 글', felt: '', for: [], sent: null }] });
        const [chooser] = await Promise.all([r.page.waitForEvent('filechooser'), r.page.locator('#record-back').click()]);
        await chooser.setFiles(f);
        await ended(r.page);
        await r.page.waitForTimeout(400);
        lines.push(`${name} ${await seen()}`);
        await t.shot(r.page, `put-back-320-${lines.length}`);
      }
      check(lines.join() === '넣음 true,못 넣음 true', `320x568 · 글자 가장 크게에서 결과 한 줄이 모두 보인다 (${lines.join()})`);
    });
  }
  await r.context.close();

  // ---- 8. 좁은 폰 · 글자 가장 크게
  for (const [width, size] of [[360, 1], [360, 4], [390, 4]]) {
    const e = await t.phone({ width, map: 'auto' });
    await part(`${width}px`, async () => {
      await goto(e.page, '#/find');
      await e.page.locator('.fc-page').waitFor();
      await seed(e.page, { interests: INTERESTS, values: { 'text.v1': size } });
      await record(e.page);
      await unfold(e.page);
      await e.page.locator('#mine-wipe').scrollIntoViewIfNeeded();
      const over = await wide(e.page), box = await e.page.locator('#mine-wipe').boundingBox();
      await e.page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await e.page.waitForTimeout(150);
      const clear = await e.page.evaluate(() => { const r = document.querySelector('#mine-wipe').getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.id === 'mine-wipe'; });
      check(over <= 0 && box.height >= 44 && clear, `${width}px · 글자 ${size}단계: 옆으로 밀리지 않고 지우기 단추가 44px 이상이며 끝까지 굴리면 가리지 않는다`);
    });
    await e.context.close();
  }
  check(t.outside.length === 0, `밖으로 나간 요청이 없다 (${t.outside.length})`);
});
