// 브라우저 시험: 떠나기 전에 막은 고장(2026-12-29). 크롬 · WebKit 둘 다. 묶음 · 동선 · 사람 · 글은 모두 지어낸 것이다.
//   1. 층 지도: 「뒤로」 머리 줄이나 「인터넷 없음」 띠가 서도 찾기 칸 44px이 다 눌린다(R97 · R112).
//   2. 가기 전 준비의 「기본 목록으로」: 한 번 누르면 무엇이 지워지는지만 말하고 그대로 있다. 두 번 눌러야 지운다.
//   3. 「이 폰의 내 자료 지우기」: 두 번 누르는 사이 다른 창에서 적은 준비 체크 · 목록 · 일정 · 명함 · 주제 · 동선 · 「다녀왔어요」도 새 글로 안다. 앱을 열어 둘러보기만 한 창 때문에는 막히지 않는다.
//   4. 받은 파일 넣기(R110): 지운 폰에 동선 · 같이 다니는 사람 · 다녀온 · 건너뛴 표시가 돌아온다. 폰에 있는 동선과 표시는 그대로다.
//   5. 맨 위의 쓰는 칸(R114): 못 읽은 사진 · 못 꺼낸 사진 · 끝나지 않는 줄이기를 말없이 넘기지 않는다.
// 쓰는 법: node scripts/browser-beforetrip.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<그림 폴더>]  (틀: scripts/lib-browser.mjs)

import { readFile } from 'node:fs/promises';
import { run } from './lib-browser.mjs';
import { fakePack } from './fake-mappack.mjs';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const PEOPLE = [{ id: 'ga', 이름: '연습 가' }, { id: 'na', 이름: '연습 나' }];
const ROUTE = [
  { 날: '2027-01-06', 줄: [{ id: 'a1', 글: '연습 회사 가', 때: '10:00', 부스: '50001@VEN_AD', 누구: ['ga'] }, { id: '2027-01-06-2', 글: '연습 정류장', 위치: [36.12, -115.165] }] },
  { 날: '2027-01-07', 줄: [{ id: 'b1', 글: '연습 발표', 때: '14:30', 장소: 'LVCC_S1' }] },
];
const LIST = { 이름: '연습 목록', 묶음: [{ id: 'g', 제목: '연습 묶음', 줄: [{ id: 'l1', 글: '연습 줄' }] }] };

// __off: 인터넷이 끊긴 폰 흉내 · __hold: 사진 줄이기가 멈춘다('bad'로 풀면 못 읽는 사진) · 탭에 deaf를 적어 두면 사진 칸이 대답하지 않는다
const HOOK = () => {
  try { window.__boot = [!!navigator.serviceWorker?.controller, localStorage.getItem('ces2027.boot.v1')]; } catch { /* 빈 쪽 */ }
  Object.defineProperty(Navigator.prototype, 'onLine', { configurable: true, get: () => !window.__off });
  Object.defineProperty(navigator, 'canShare', { configurable: true, value: undefined });
  const size = window.createImageBitmap.bind(window);
  window.createImageBitmap = async (...x) => { while (window.__hold === true) await new Promise((ok) => setTimeout(ok, 20)); if (window.__hold === 'bad') throw new Error('못 읽는 사진'); return size(...x); };
  const { open } = IDBFactory.prototype;
  IDBFactory.prototype.open = function (...x) { return sessionStorage.getItem('deaf') ? {} : open.apply(this, x); };
};

await run({ title: 'beforetrip', timeout: 8000, lasting: true }, async (t) => {
  const { check, url } = t;
  const part = async (name, body) => { const p = await t.phone({ width: 390, height: 844, init: HOOK, acceptDownloads: true }); try { await body(p.page, p.context); } catch (e) { check(false, `${name}: 하다가 멈췄다 (${String(e.message).split('\n')[0].slice(0, 160)})`); } finally { await p.context.close(); } };
  const until = async (page, ok, ms = 15000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await ok().catch(() => false)) return true; await page.waitForTimeout(100); } return false; };
  // 앱 지도의 바깥 칸(.mappage)은 높이가 늘 0이라 지도가 떠 있어도 「숨음」으로 친다. 속 칸(.mapx)을 본다.
  const open = async (page, hash) => { await page.goto('about:blank'); await page.goto(`${url}${hash}`); await page.locator('#view > :not(.wait):not(.mappage), .mapx').first().waitFor(); await page.waitForTimeout(300); };
  const get = (page, k) => page.evaluate((x) => JSON.parse(localStorage.getItem(`ces2027.${x}`)), k);
  const put = (page, values) => page.evaluate((v) => { for (const [k, x] of Object.entries(v)) localStorage.setItem(`ces2027.${k}`, JSON.stringify(x)); }, values);
  const unfold = async (page) => { for (const s of ['#record-more', '#mine-box details']) { const n = page.locator(`${s} > summary`); await n.evaluate((x) => x.scrollIntoView({ block: 'center' })); if (!(await page.locator(s).evaluate((d) => d.open))) await n.click(); } };
  const wipe = page => page.locator('#mine-wipe').evaluate((n) => { n.scrollIntoView({ block: 'center' }); n.click(); });
  // 지운 뒤 앱은 스스로 다시 열리고, 서비스 워커가 있으면 파일을 새로 받아 한 번 더 열린다(index.html). 그것까지 끝나기를 기다린다: 그 사이에 옮겨 가면 서로 끊는다.
  const reopened = (page) => until(page, () => page.evaluate(() => location.hash !== '#/record' && !document.querySelector('.wiping') && !!document.querySelector('#view > :not(.wait)') && (!window.__boot[0] || (!!window.__boot[1] && window.__boot[1] === localStorage.getItem('ces2027.boot.v1')))));
  const mineSaid = (page) => page.evaluate(() => document.querySelector('#mine-box [role="status"]')?.textContent || '');

  // ---- 1. 층 지도의 찾기 칸
  await part('층 지도의 찾기 칸', async (page) => {
    await open(page, '#/floormap');
    await page.locator('.fmap input[type="file"]').setInputFiles({ name: '지도.gz', mimeType: 'application/gzip', buffer: fakePack().gz });
    const ready = () => until(page, () => page.evaluate(() => document.querySelector('.fmap')?.dataset.state === 'ready'), 20000);
    await ready();
    // 찾기 칸을 위에서 아래까지 1px씩, 가운데와 왼쪽에서 눌러 본다. 층 단추도 가운데를 본다.
    const free = () => page.evaluate(() => {
      const q = document.querySelector('.fmap-q'), r = q.getBoundingClientRect(), rows = [];
      for (let y = Math.ceil(r.top); y < Math.floor(r.bottom); y++) rows.push([0.1, 0.5].every((x) => document.elementFromPoint(r.left + r.width * x, y + 0.5) === q));
      const seg = document.querySelector('.fmap-floors .seg'), s = seg.getBoundingClientRect();
      return { h: Math.round(r.height), open: rows.filter(Boolean).length, all: rows.every(Boolean), seg: document.elementFromPoint(s.left + s.width / 2, s.top + s.height / 2) === seg, bar: Math.round(document.querySelector('.bar').getBoundingClientRect().height), gap: Math.round(r.top - document.querySelector('.bar').getBoundingClientRect().bottom) };
    });
    const net = async (on) => { t.net.up = on; await page.evaluate((v) => { window.__off = !v; window.dispatchEvent(new Event(v ? 'online' : 'offline')); }, on); await page.waitForTimeout(300); };
    for (const [width, height] of [[360, 640], [390, 844]]) for (const [name, hash] of [['지도 탭', '#/floormap'], ['회사를 골라 온 길', '#/floormap/at/x10/1001']]) {
      await page.setViewportSize({ width, height });
      await open(page, hash);
      await ready();
      await page.waitForTimeout(300);
      const on = await free();
      await net(false);
      const off = await free();
      await t.shot(page, `bar-${width}-${hash.includes('at') ? 'at' : 'tab'}-off`);
      await net(true);
      const back = await free();
      const fine = (f) => f.h >= 44 && f.all && f.seg && f.gap >= 0 && f.gap <= 12;
      check(fine(on) && fine(off) && off.bar > on.bar && fine(back) && back.bar === on.bar, `${width}x${height} 층 지도 · ${name}: 인터넷이 있을 때도 끊겼을 때도 찾기 칸이 다 눌리고, 머리 줄 바로 아래에 붙어 있다 (있음 ${on.open}/${on.h}px · 끊김 ${off.open}/${off.h}px · 머리 줄 ${on.bar} → ${off.bar})`);
    }
  });

  // ---- 2. 「기본 목록으로」
  await part('기본 목록으로', async (page) => {
    await open(page, '#/find');
    const mine = { 'prepList.v1': LIST, 'stops.v1': ROUTE, 'stopsPeople.v1': PEOPLE, 'prepDone.v1': { l1: true }, 'stopsSeen.v1': { a1: true } };
    await put(page, mine);
    await page.setViewportSize({ width: 360, height: 640 });
    await open(page, '#/prep/list');
    const all = () => page.evaluate((keys) => JSON.stringify(keys.map((k) => localStorage.getItem(`ces2027.${k}`))), Object.keys(mine));
    const button = page.locator('.prep-reset'), was = await all(), box = await button.boundingBox();
    await button.click();
    const one = await all(), said = await page.evaluate(() => document.querySelector('.prep-foot [role="status"]').textContent);
    const box2 = await button.boundingBox();
    await button.click(); // 손가락이 튄 두 번째
    const jump = await all();
    await t.shot(page, 'reset-asks');
    check(was === one && one === jump && /내 목록/.test(said) && /동선 2일 치/.test(said) && /사람 2명/.test(said), `한 번 누르거나 손가락이 튀면 목록과 동선이 그대로이고, 무엇이 지워지는지 말한다 ("${said}")`);
    check(Math.abs(box.y - box2.y) < 2 && Math.abs(box.x - box2.x) < 2, `첫 누름에 단추가 자리를 옮기지 않는다 (${Math.round(box.y)} → ${Math.round(box2.y)})`);
    await page.waitForTimeout(4300);
    const calm = await button.innerText();
    await button.click();
    await page.waitForTimeout(700);
    await button.click();
    const gone = [await get(page, 'prepList.v1'), await get(page, 'stops.v1'), await get(page, 'stopsPeople.v1'), await get(page, 'prepDone.v1'), await get(page, 'stopsSeen.v1')];
    check(calm === '기본 목록으로' && JSON.stringify(gone) === '[null,null,[],{"l1":true},{"a1":true}]', `가만두면 단추가 돌아오고, 두 번 누르면 전처럼 목록과 동선만 지워진다 (${calm} · ${JSON.stringify(gone)})`);
  });

  // ---- 3. 지우기가 아는 새 글
  await part('다른 창에서 적은 것', async (page, context) => {
    await open(page, '#/find');
    await put(page, { 'diary.v1': [{ id: 'm1', date: '2027-01-06', exId: '', company: '', booth: '', saw: '폰의 글', felt: '', for: [], sent: null }], 'profile.v1': { nick: '시험 사람', tag: 'stu' }, 'prepDone.v1': { x1: true, x2: true }, 'stopsSeen.v1': { a1: true }, 'stopsSkip.v1': { a2: true } });
    await open(page, '#/record');
    await unfold(page);
    const two = await context.newPage();
    // 둘러보기만 한 창: 앱이 스스로 적는 것은 새 글이 아니다
    await page.evaluate(async () => { const s = await import(`${location.origin}/store.js`); window.__mark = s.wroteMark(); window.__keys = JSON.stringify(Object.entries(localStorage).sort()); });
    for (const hash of ['', '#/trip', '#/card', '#/in', '#/record', '#/record/new', '#/interpret', '#/prep', '#/prep/list', '#/prep/sched', '#/map', '#/floormap', '#/find']) await open(two, hash);
    const quiet = await page.evaluate(async () => { const s = await import(`${location.origin}/store.js`); const old = new Map(JSON.parse(window.__keys)); return { since: s.wroteSince(window.__mark), auto: Object.keys(localStorage).filter((k) => old.get(k) !== localStorage.getItem(k)).map((k) => k.replace('ces2027.', '')) }; });
    check(!quiet.since, `다른 창에서 화면을 다 열어 보기만 한 것은 새 글로 치지 않는다 (그 사이 앱이 스스로 적은 칸: ${quiet.auto.join(' · ') || '없음'})`);
    // 사람이 누르는 그대로: 일정과 챙길 것에서 하나를 챙긴다
    await open(two, '#/trip');
    const set = (name, value) => () => two.evaluate(([n, v]) => import(`${location.origin}/store.js`).then((s) => s[n](...v)), [name, value]);
    const writes = [
      ['준비 체크(화면에서 누름)', () => two.locator('.prep-cb').first().evaluate((n) => n.click())],
      ['다녀왔어요', set('markStopSeen', ['z1'])], ['건너뛰어요', set('markStopSkip', ['z2'])],
      ['더한 줄', set('setPrepExtra', [[{ id: 'e1', 글: '연습으로 더한 줄' }]])], ['내 목록', set('setPrepList', [LIST])], ['동선', set('setStops', [ROUTE])], ['같이 다니는 사람', set('setStopsPeople', [PEOPLE])],
      ['내 일정', set('setEvents', [[{ id: 'v1', date: '2027-01-06', from: '10:00', to: '11:00', name: '연습 일정', place: '' }]])],
      ['명함', set('setProfile', [{ nick: '고친 이름', tag: 'stu' }])], ['주제', set('setTopics', [[{ id: 'p1', name: '연습 주제', cats: [], notes: {}, ex: [] }]])],
    ];
    const lost = [];
    for (const [name, write] of writes) {
      await wipe(page);
      await page.waitForTimeout(650);
      await write();
      await two.waitForTimeout(50);
      await wipe(page);
      await page.waitForTimeout(150);
      if (!/새 글이 생겨서 지우지 않았어요/.test(await mineSaid(page)) || await page.locator('.wiping').count() || !(await get(two, 'diary.v1'))) { lost.push(name); break; }
    }
    check(!lost.length, `두 번 누르는 사이 다른 창에서 적으면 지우지 않고 말한다: ${writes.map(([n]) => n).join(' · ')} (못 알아본 것: ${lost.join() || '없음'})`);
    if (lost.length) return;
    // 체크를 풀거나 표시를 거둔 것은 새로 쓴 것이 아니다. 앱의 다른 창을 여는 것도 막지 않는다
    await wipe(page);
    await two.evaluate(async () => { const s = await import(`${location.origin}/store.js`); s.setPrepDone({ x1: true }); s.markStopSeen('a1', false); s.markStopSkip('a2', false); });
    await two.goto(`${url}#/record`);
    await page.waitForTimeout(700);
    await wipe(page);
    const cover = await page.locator('.wiping').waitFor({ timeout: 3000 }).then(() => true, () => false);
    await two.close();
    await reopened(page);
    check(cover && !(await get(page, 'diary.v1')) && !(await get(page, 'profile.v1')) && !(await get(page, 'prepDone.v1')), `그 사이 거두기만 했거나 앱을 열기만 했으면 전처럼 지워진다 (덮개 ${cover})`);
  });

  // ---- 4. 받은 파일로 동선 되살리기
  const back = async (page, file) => {
    await page.locator('.record-page input[type="file"][accept*="json"]').setInputFiles(file);
    const line = () => page.evaluate(() => document.querySelector('#record-back').closest('section').querySelector('[role="status"]').textContent);
    await until(page, async () => { const s = await line(); return s && !/넣고 있어요/.test(s); });
    return (await line()).trim();
  };
  const route = (page) => page.evaluate(() => JSON.stringify(['stops', 'stopsPeople', 'stopsSeen', 'stopsSkip'].map((k) => JSON.parse(localStorage.getItem(`ces2027.${k}.v1`)))));
  await part('동선 되살리기', async (page) => {
    await open(page, '#/find');
    // 처음 넣을 때도 앱의 길로 넣는다: 폰에 남는 꼴이 진짜와 같게
    await page.evaluate(async ([stops, people]) => { const { parsePrepList } = await import(`${location.origin}/prep.js`); const { savePrepImport } = await import(`${location.origin}/prepsave.js`); const r = parsePrepList(JSON.stringify({ 이름: '연습 동선', 사람: people, 동선: stops })); if (!r.ok || !savePrepImport(r)) throw new Error(r.error || '못 넣었다'); }, [ROUTE, PEOPLE]);
    await put(page, { 'diary.v1': [{ id: 'm1', date: '2027-01-06', exId: '', company: '', booth: '', saw: '폰의 글', felt: '', for: [], sent: null }], 'stopsSeen.v1': { a1: true, 'd7-kia': true }, 'stopsSkip.v1': { '2027-01-06-2': true } });
    const was = await route(page);
    await open(page, '#/record');
    const take = page.getByRole('button', { name: '파일로 받기' });
    await until(page, () => take.isEnabled());
    const [down] = await Promise.all([page.waitForEvent('download'), take.click()]);
    const kept = { name: '받은.json', mimeType: 'application/json', buffer: await readFile(await down.path()) };
    await unfold(page);
    await wipe(page);
    await page.waitForTimeout(700);
    await wipe(page);
    if (!(await reopened(page))) throw new Error('지운 뒤 앱이 다시 열리지 않는다');
    await page.waitForTimeout(500);
    const empty = await route(page);
    await open(page, '#/record');
    const said = await back(page, kept), now = await route(page);
    check(empty === '[null,null,null,null]' && now === was && /^넣었어요: 기록 1개 · 동선 2일 치 · 같이 다니는 사람 2명 · 다녀온 정류장 2곳 · 건너뛴 정류장 1곳\.$/.test(said), `파일로 받기 → 자료 지우기 → 받은 파일 넣기: 동선 · 사람 · 표시가 글자 그대로 돌아온다 (${said || now})`);
    const again = await back(page, kept);
    check(again === '이 폰에 이미 다 있어요.' && await route(page) === was, `같은 파일을 또 넣으면 이미 다 있다고 말하고 바뀌지 않는다 (${again})`);
    await open(page, '#/map/day/1');
    check(await until(page, () => page.evaluate(() => /연습 회사 가/.test(document.querySelector('#view').textContent)), 8000), '되살린 동선이 지도의 그 날 차례에 선다');
    // 폰에 다른 동선이 있으면 그대로 둔다. 앱이 날과 차례로 지은 id의 표시는 다른 곳을 가리키니 넣지 않는다
    const own = { 'stops.v1': [{ 날: '2027-01-06', 줄: [{ id: 'q1', 글: '폰의 연습 회사' }, { id: '2027-01-06-2', 글: '폰의 둘째 줄' }] }], 'stopsPeople.v1': [{ id: 'da', 이름: '연습 다' }], 'stopsSeen.v1': { q1: true }, 'stopsSkip.v1': { a1: true } };
    await put(page, own);
    await open(page, '#/record');
    const mix = await back(page, kept), after = JSON.parse(await route(page));
    check(JSON.stringify(after.slice(0, 2)) === JSON.stringify([own['stops.v1'], own['stopsPeople.v1']]) && JSON.stringify(after[2]) === '{"q1":true,"d7-kia":true}' && JSON.stringify(after[3]) === '{"a1":true}' && /동선은 이 폰의 것을 그대로 두었어요/.test(mix), `폰에 이미 동선이 있으면 그대로 두고 그렇게 말한다. 폰의 표시도 뒤집히지 않는다 (${mix} · ${JSON.stringify(after.slice(2))})`);
    // 비워 둔 것도 폰의 것이다 · 꼴이 틀린 동선은 넣지 않고 말한다(다른 것은 넣는다)
    await put(page, { 'stops.v1': { 비움: true }, 'stopsPeople.v1': [], 'stopsSeen.v1': {}, 'stopsSkip.v1': {} });
    await open(page, '#/record');
    await back(page, kept);
    const none = await get(page, 'stops.v1');
    await put(page, { 'stops.v1': null, 'diary.v1': [] });
    await open(page, '#/record');
    const doc = JSON.parse(kept.buffer);
    const bad = await back(page, { ...kept, buffer: Buffer.from(JSON.stringify({ ...doc, stops: [{ 날: '2030-01-01', 줄: [{ 글: 'x' }] }] })) });
    check(none?.비움 === true && await get(page, 'stops.v1') === null && (await get(page, 'diary.v1')).length === 1 && /동선은 읽지 못해/.test(bad), `비워 둔 동선은 비운 채로 두고, 꼴이 틀린 동선은 빼고 말한다 (${bad})`);
  });

  // ---- 5. 맨 위의 쓰는 칸
  const saw = (page) => page.locator('.quick-form textarea[name="saw"]');
  const keep = (page) => page.locator('.quick-form button[type="submit"]');
  const pick = (page) => page.locator('.quick-form input[type="file"]').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG });
  const err = (page) => page.evaluate(() => { const n = document.querySelector('.quick-form .error'); return n && !n.hidden ? n.textContent : ''; });
  const top = (page) => page.evaluate(() => document.querySelector('.record-page .head [role="status"]')?.textContent || '');
  const count = async (page) => ((await get(page, 'diary.v1')) || []).length;
  await Promise.all([
    part('못 읽는 사진', async (page) => {
      await open(page, '#/record');
      await saw(page).fill('사진이 깨진 글');
      await page.evaluate(() => { window.__hold = true; });
      await pick(page);
      await keep(page).click();
      await page.evaluate(() => { window.__hold = 'bad'; });
      await until(page, async () => await count(page) === 1 && !!(await top(page)), 5000);
      const said = await top(page), [e] = await get(page, 'diary.v1');
      check(e.saw === '사진이 깨진 글' && !e.photo && /사진은 읽지 못해/.test(said), `남기는 중에 사진을 못 읽으면 글은 남기고 사진이 빠졌다고 말한다 ("${said}")`);
      await page.evaluate(() => { window.__hold = false; });
      await saw(page).fill('성한 사진의 글');
      await pick(page);
      await keep(page).click();
      await until(page, async () => await count(page) === 2 && await top(page) === '기록을 폰에 남겼어요.', 8000); // 글을 적은 다음 사진을 담고 나서야 말한다
      const fine = (await get(page, 'diary.v1')).find((x) => x.saw === '성한 사진의 글')?.photo?.bytes, told = await top(page);
      check(fine > 0 && told === '기록을 폰에 남겼어요.', `그다음 성한 사진은 전처럼 말끔히 남는다 (사진 ${fine} · "${told}")`);
    }),
    part('못 꺼낸 사진', async (page) => {
      await open(page, '#/record');
      await saw(page).fill('사진을 골라 둔 글');
      await pick(page);
      await page.locator('.quick-form .photo-pick.filled').waitFor();
      await page.waitForTimeout(400);
      await page.evaluate(() => sessionStorage.setItem('deaf', '1'));
      await open(page, '#/record'); // 새로 고침(reload)으로 열면 앱이 파일을 새로 받고 한 번 더 열 수 있다(index.html): 그 사이에 누르면 헛누름이다
      await keep(page).click();
      await until(page, async () => !!(await err(page)) || await count(page) > 0, 12000);
      const said = await err(page), n = await count(page), mark = !!(await get(page, 'recordPhoto.v1'));
      await keep(page).click();
      await until(page, async () => await count(page) === 1, 5000);
      const two = await count(page);
      await page.evaluate(() => sessionStorage.removeItem('deaf'));
      await open(page, '#/record');
      const shot = await page.locator('.quick-form .photo-pick.filled').waitFor({ timeout: 4000 }).then(() => true, () => false);
      check(n === 0 && mark && /꺼내지 못해/.test(said) && two === 1 && shot, `골라 둔 사진을 못 꺼내면 말하고 멈추며, 글만 남겨도 사진은 지워지지 않고 돌아온다 ("${said}" · 처음 ${n} · 다시 누름 ${two} · 사진 ${shot})`);
    }),
    part('끝나지 않는 줄이기', async (page) => {
      await open(page, '#/record');
      await saw(page).fill('기다리던 글');
      await page.evaluate(() => { window.__hold = true; });
      await pick(page);
      await keep(page).click();
      await until(page, async () => !!(await err(page)), 32000);
      const said = await err(page), free = await keep(page).isEnabled(), kept = await saw(page).inputValue();
      if (!free) { check(false, `줄이기가 끝나지 않으면 칸이 다시 풀린다 (잠긴 채 · "${said}")`); return; }
      await keep(page).click();
      await until(page, async () => await count(page) === 1, 5000);
      await page.evaluate(() => { window.__hold = false; });
      await page.waitForTimeout(500);
      const list = await get(page, 'diary.v1');
      check(/끝나지 않아/.test(said) && kept === '기다리던 글' && list.length === 1 && !list[0].photo && !(await page.locator('.quick-form .photo-pick.filled').count()), `줄이기가 끝나지 않으면 까닭을 말하고 칸을 풀어 준다. 다시 누르면 글이 남고, 늦게 끝난 사진이 새 칸에 끼어들지 않는다 ("${said}")`);
    }),
  ]);
});
