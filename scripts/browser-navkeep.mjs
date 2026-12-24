// 브라우저 시험: 길 안내가 끊기지 않는다(R45).
//   1. 안내 중에 다른 탭(내 기록 · 일정 · 명함 · 통역)에 갔다 와도 이어진다. 폰에는 가던 곳만 남는다.   2. 「끝내기」 뒤에는 안 살아난다.   3. 오래된 것은 안 살아난다(다음 날 아침).
//   4. 차례 카드의 「다녀왔다」는 안내 띠의 「다녀왔다」와 같은 일을 한다. 다른 곳을 다녀왔다고 하면 안내는 그대로다.
//   3-1 ~ 3-3. 창 둘 · 띠의 말(단추와 같은 그림 · 껐다 · 거절했다) · 끈 위치 따라가기는 저절로 켜지지 않고 누르지 않았는데 허락 창이 뜨지 않는다(R83, 지켜보기 수를 센다) · 막힌 저장 · 뒤로 간 시계.
//   5. 작은 폰 · 가장 큰 글자에서도 안내 단추와 카드의 「길 안내 시작」이 처음 선 높이에서 눌린다. 눕힌 폰은 안내 단추만 본다: 카드의 단추는 눌리는지 보지 않고, 하나이고 차례가 맞는지만 본다.
// 쓰는 법: node scripts/browser-navkeep.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<폴더>]  (틀: scripts/lib-browser.mjs)

import { run } from './lib-browser.mjs';
import { OUR_ROUTE } from '../web/ourroute.js';

const GEO = { geolocation: { latitude: 36.1316, longitude: -115.1517, accuracy: 12 }, permissions: ['geolocation'], timezoneId: 'America/Los_Angeles',
  init: (text) => { try { localStorage.setItem('ces2027.text.v1', String(text || 1)); localStorage.setItem('ces2027.profile.v1', JSON.stringify({ nick: '시험', tag: 'stu', line: '', github: '', discord: '' })); } catch { /* 빈 쪽에서는 저장소가 없다 */ } } };
const KEY = 'ces2027.nav.v1';

await run({ title: 'navkeep', timeout: 9000 }, async (t) => {
  const { check } = t;
  const [first, second] = OUR_ROUTE[0].줄.map((s) => s.id), date = OUR_ROUTE[0].날;
  // 시험이 도는 날이 언제든 그 날의 차례가 서게 날로 연다.
  const day = await (async () => { const { page, context } = await t.phone(GEO); await page.goto(`${t.url}#/map`); const k = await page.evaluate(async (d) => { const [{ dayKeyOf }, info] = await Promise.all([import('./days.js'), fetch('data/info.json').then((r) => r.json())]); return dayKeyOf(info, d); }, date); await context.close(); return k; })();

  const bar = (page) => page.evaluate(() => document.querySelector('.navbar:not([hidden]) .nav-head b')?.textContent || '');
  const kept = (page) => page.evaluate((k) => localStorage.getItem(k), KEY);
  // 그냥 연 지도는 앱에 든 차례를 찍지 않아(R95) 전체 자료를 스스로 받지 않는다: 시험이 청한다.
  const ready = (page) => page.waitForFunction(() => { const api = document.querySelector('#view > .page')?.mapApi; api?.ensureFull().catch(() => {}); return api?.rows.size > 1000; });
  const guiding = (page) => page.waitForFunction(() => !!document.querySelector('#view > .page')?.mapApi?.nav && /^→/.test(document.querySelector('.navbar:not([hidden]) .nav-head b')?.textContent || ''), null, { timeout: 4000 }).then(() => true, () => false);
  const quiet = async (page) => { await ready(page); await page.waitForTimeout(700); return !(await page.evaluate(() => !!document.querySelector('#view > .page').mapApi.nav)) && !(await bar(page)).startsWith('→'); };
  const card = async (page, id) => { await page.goto('about:blank'); await page.goto(`${t.url}#/map/day/${day}/${id}`); await page.locator('.stop-card h2').waitFor(); await ready(page); };
  const start = async (page, id = first) => { await card(page, id); await page.locator('.stop-card button', { hasText: '길 안내 시작' }).click(); if (!(await guiding(page))) throw new Error('길 안내가 켜지지 않았다'); return bar(page); };
  const tab = async (page, k) => { await page.locator(`.tabs a[data-tab="${k}"]`).click(); await page.waitForFunction((v) => document.body.dataset.tab === v, k); await page.waitForTimeout(250); };
  const toMap = async (page) => { await tab(page, 'map'); if (!(await page.locator('.mapx').count())) await page.goto(`${t.url}#/map`); await page.locator('.mapx').waitFor(); };

  // ---- 1. 다른 탭에 갔다 온다
  {
    const { page, context } = await t.phone(GEO);
    const goal = await start(page);
    for (const k of ['record', 'trip', 'card']) {
      await tab(page, k);
      await toMap(page);
      check(await guiding(page) && (await bar(page)) === goal, `안내 중에 다른 탭(${k})에 갔다가 「지도」를 누르면 안내가 이어진다 (${await bar(page)})`);
    }
    await page.evaluate(() => { location.hash = '#/interpret'; });
    await page.waitForFunction(() => !document.querySelector('.mapx'));
    await page.goBack();
    await page.locator('.mapx').waitFor();
    check(await guiding(page) && (await bar(page)) === goal && (await page.locator('.stop-card').count()) === 0, '「통역」에 갔다가 뒤로 와도 안내가 이어지고, 안내를 켰던 카드가 그 위를 다시 덮지 않는다');
    const v = JSON.parse(await kept(page) || '{}');
    check(Object.keys(v).sort().join() === 'at,id,key' && v.id === `stop:${first}` && !/where|lat|lng/.test(JSON.stringify(v)), `폰에는 가던 곳 하나와 본 때만 남는다 (${KEY}: ${Object.keys(v).join(' · ')})`);
    // 안내 중에 목록을 보다가 다른 탭에 갔으면 「지도」는 보던 목록으로 간다. 안내는 살아 있어 지도를 열면 이어진다.
    await page.evaluate(() => { location.hash = '#/find'; });
    await page.waitForFunction(() => !document.querySelector('.mapx'));
    await tab(page, 'record');
    await tab(page, 'map');
    const list = await page.evaluate(() => location.hash);
    await page.evaluate(() => { location.hash = '#/map'; });
    check(list === '#/find' && await guiding(page), `안내 중에 목록을 보다가 다른 탭에 갔으면 「지도」는 목록으로 가고(${list}), 지도를 열면 안내가 이어진다`);
    // 안내 중에 일정에서 다른 곳을 눌러 왔다: 그 카드가 보이고, 닫으면 안내가 그대로 있다.
    await card(page, second);
    await page.waitForTimeout(600);
    const open = await page.locator('.stop-card').count();
    await page.locator('.sheet-close').click();
    check(open === 1 && await guiding(page) && (await bar(page)) === goal, '안내 중에 다른 곳의 카드를 열어도 카드를 덮지 않고, 닫으면 안내가 그대로다');

    // ---- 2. 끝내기
    const ended = page.locator('.navbar button', { hasText: '끝내기' });
    if (await ended.count()) await ended.click();
    const gone = await kept(page);
    await tab(page, 'record');
    await toMap(page);
    check(gone === null && await quiet(page) && (await kept(page)) === null, '「끝내기」 뒤에는 안 살아난다: 남긴 칸도 지워지고, 다른 탭에 갔다 와도 안내가 없다');
    await context.close();
  }

  // ---- 3. 오래된 것
  {
    const { page, context } = await t.phone(GEO);
    await start(page);
    const age = async (h) => { await tab(page, 'record'); await page.evaluate(([k, ms]) => { const v = JSON.parse(localStorage.getItem(k) || 'null'); if (v) localStorage.setItem(k, JSON.stringify({ ...v, at: Date.now() - ms })); }, [KEY, h * 3600e3]); await toMap(page); };
    await age(2.9);
    const young = await guiding(page);
    await age(3.1);
    const old = await quiet(page);
    check(young && old, '오래된 것은 안 살아난다: 마지막으로 본 지 3시간이 안 됐으면 이어지고, 넘었으면(다음 날 아침) 뜨지 않는다');
    // 지도를 켠 채 폰을 잠그고 잤다: 다시 켰을 때 어제 안내가 서 있지 않다.
    await start(page);
    const wake = async (h) => page.evaluate((ms) => {
      const see = (v) => { Object.defineProperty(document, 'hidden', { value: v, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); };
      see(true); const now = Date.now; Date.now = () => now() + ms; see(false); const on = !!document.querySelector('#view > .page').mapApi.nav; Date.now = now; return on;
    }, h * 3600e3);
    const short = await wake(1), long = await wake(9);
    check(short && !long && (await kept(page)) === null, '지도를 켠 채 잠근 폰: 한 시간 뒤에는 안내가 그대로고, 아침에 켜면 끝나 있다');
    await context.close();
  }

  // ---- 3-1. 창 둘: 다른 창에서 내 자료를 지웠으면 켜 둔 안내가 남긴 칸을 다시 적지 않는다. 걸은 길만 지운 것이면 안내는 이어진다.
  {
    const { page, context } = await t.phone(GEO);
    await start(page);
    const other = await context.newPage();
    await other.goto(`${t.url}#/record`);
    const wipe = (all) => other.evaluate(async (every) => { const { clearMine } = await import('./store.js'); if (every) clearMine(); localStorage.setItem('ces2027.trail.v1', JSON.stringify({ days: {}, cleared: Date.now() })); }, all);
    const leave = async () => { await page.evaluate(() => { location.hash = '#/record'; }); await page.waitForFunction(() => !document.querySelector('.mapx')); await page.waitForTimeout(200); };
    await wipe(false);
    await leave();
    const trailOnly = await kept(page);
    await page.evaluate(() => { location.hash = '#/map'; });
    const goes = await guiding(page);
    await wipe(true);
    await leave();
    const after = await kept(page);
    await page.evaluate(() => { location.hash = '#/map'; });
    check(!!trailOnly && goes && after === null && await quiet(page) && (await kept(page)) === null, '창 둘: 다른 창에서 내 자료를 지운 뒤 지도를 떠나도 남긴 칸이 다시 적히지 않고 안내도 끝난다(걸은 길만 지웠으면 이어진다)');
    await start(page);
    await wipe(true);
    await page.waitForFunction((k) => localStorage.getItem(k) === null, KEY); // 다른 창이 지운 것이 이 창에 닿을 때까지
    const on = await page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); return !!document.querySelector('#view > .page').mapApi.nav; });
    check(!on && (await kept(page)) === null, '창 둘: 지운 뒤 이 창으로 돌아오면 켜져 있던 안내가 끝난다');
    await context.close();
  }

  // ---- 3-2. 위치 지켜보기의 수: 끈 따라가기는 저절로 켜지지 않고(R83), 누르지 않았는데 허락 창이 뜨지 않는다
  {
    // 꾸민 위치 장치. perm: 'granted' · 'prompt' · 'none'(물어볼 수 없는 브라우저) · 'hang'(대답이 안 온다)
    const FAKE = (perm) => {
      const live = new Map(); let n = 0;
      window.__geo = { live, watch: 0, once: 0 };
      Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition() { window.__geo.once += 1; }, watchPosition(ok) { window.__geo.watch += 1; live.set(++n, ok); return n; }, clearWatch(id) { live.delete(id); } } });
      // 시험 틀의 page.evaluate도 사람이 누른 것으로 쳐서, 정말 누른 때만 켜지게 꾸민다.
      let hasBeenActive = false;
      window.addEventListener('pointerdown', (e) => { if (e.isTrusted) hasBeenActive = true; }, true);
      Object.defineProperty(navigator, 'userActivation', { configurable: true, get: () => ({ hasBeenActive, isActive: false }) });
      const query = async () => (perm === 'hang' ? new Promise(() => {}) : { state: perm });
      Object.defineProperty(navigator, 'permissions', { configurable: true, value: perm === 'none' ? undefined : { query } });
      try { localStorage.setItem('ces2027.profile.v1', JSON.stringify({ nick: '시험', tag: 'stu', line: '', github: '', discord: '' })); } catch { /* 빈 쪽에서는 저장소가 없다 */ }
    };
    const phone = (perm) => t.phone({ timezoneId: 'America/Los_Angeles', init: FAKE, initArg: perm });
    const geo = (page) => page.evaluate(() => ({ live: window.__geo.live.size, asked: window.__geo.watch + window.__geo.once }));
    const sub = (page) => page.evaluate(() => document.querySelector('.navbar:not([hidden]) .nav-sub')?.textContent || '');
    const off = (page) => page.locator('.map-follow button', { hasText: '끄기' }).last().click();
    const around = async (page) => { await tab(page, 'record'); await toMap(page); const on = await guiding(page); await page.waitForTimeout(400); return on; };
    const reopen = async (page, hash = '#/map') => { await page.goto('about:blank'); await page.goto(`${t.url}${hash}`); await ready(page); const on = await guiding(page); await page.waitForTimeout(400); return on; };
    const here = (page) => page.locator('.ctls [aria-label="내 위치"]').click();
    {
      const { page, context } = await phone('granted');
      const goal = await start(page), on0 = await geo(page);
      const kept1 = await around(page), on1 = await geo(page);
      check(on0.live === 1 && kept1 && on1.live === 1, `끄지 않고 다른 탭에 갔다 오면 켜 둔 그대로 따라간다 (지켜보기 ${on1.live}개)`);
      await off(page);
      const cut = await geo(page), told = await sub(page);
      const went = await around(page), back = await geo(page), told2 = await sub(page);
      check(cut.live === 0 && went && (await bar(page)) === goal && back.live === 0 && back.asked === cut.asked, `안내 중에 「끄기」를 누르고 다른 탭에 갔다 와도 저절로 켜지지 않는다. 안내는 이어진다 (지켜보기 ${back.live}개)`);
      check(/내 위치/.test(told) && /내 위치/.test(told2), `끈 동안 띠가 다시 켜는 단추를 말한다 (${told2})`);
      const again = await reopen(page), cold = await geo(page);
      check(again && cold.asked === 0, `끈 뒤에 앱을 새로 열어도 켜지지 않는다. 허락이 나 있어도 그렇다 (부른 수 ${cold.asked})`);
      await page.reload(); await ready(page);
      check(await guiding(page) && (await geo(page)).asked === 0, '끈 뒤에 새로 고쳐도 켜지지 않는다');
      await page.locator('.navbar button', { hasText: '다음' }).evaluate((b) => b.click());
      await page.waitForTimeout(300);
      check((await bar(page)) !== goal && (await geo(page)).asked === 0, '끈 채로 「다음」을 눌러 다음 곳으로 넘어가도 끈 채다');
      await here(page);
      const press1 = await geo(page), went2 = await around(page), on2 = await geo(page);
      check(press1.live === 1 && went2 && on2.live === 1, `「내 위치」를 누르면 다시 켜지고, 그 뒤로는 탭을 옮겨도 이어진다 (지켜보기 ${on2.live}개)`);
      await off(page);
      await start(page);
      check((await geo(page)).live === 1 && !JSON.parse(await kept(page)).off, '끈 뒤에 「길 안내 시작」을 새로 누르면 다시 켜진다');
      await context.close();
    }
    for (const [perm, want, name] of [['granted', 1, '이미 허락했으면 이어서 따라간다'], ['prompt', 0, '허락을 물어야 하면 켜지 않는다'], ['none', 0, '물어볼 수 없는 브라우저면 켜지 않는다'], ['hang', 0, '대답이 오지 않으면 켜지 않는다']]) {
      const { page, context } = await phone(perm);
      await start(page);
      const on = await reopen(page), g = await geo(page), text = await sub(page);
      check(on && g.live === want && g.asked === want && (want === 1 || /내 위치/.test(text)), `끄지 않고 앱을 새로 열었다: ${name} (지켜보기 ${g.live}개 · ${text})`);
      if (perm === 'prompt') {
        // 앞에 받은 자리가 남아 있어도 띠가 단추를 말한다.
        await page.evaluate(() => { const m = document.querySelector('#view > .page').mapApi, s = m.nav.spot; localStorage.setItem('ces2027.where.v1', JSON.stringify({ by: 'gps', campus: m.nav.place.c, place: m.nav.place.k, x: s.x + 90, z: s.z + 90, at: Date.now(), inside: true })); });
        await reopen(page);
        const old = await sub(page);
        await here(page);
        const g2 = await geo(page), after = await sub(page);
        check(/내 위치/.test(old) && g2.live === 1 && !/내 위치/.test(after), `앞에 받은 자리가 있어도 띠가 단추를 말하고, 누르면 켜지고 그 말이 사라진다 (${old} / ${after})`);
        const co = await page.evaluate(() => [...document.querySelector('#view > .page').mapApi.rows.values()].find((x) => x[7].length === 1)[0]);
        const byLink = await reopen(page, `#/map/go/${encodeURIComponent(co)}`);
        check(byLink && (await geo(page)).asked === 0, '길 안내 주소로 바로 열어도 누르기 전에는 허락을 묻지 않는다');
      }
      await context.close();
    }
  }

  // ---- 3-2-1. 띠의 말: 단추와 같은 그림 · 껐다는 말 · 거절했다는 말
  {
    // 상태를 바꿀 수 있는 꾸민 폰. perm: 처음 상태. window.__permit(상태)로 바꾸면 브라우저처럼 change를 알린다. blind면 거절해도 'prompt'라고만 답한다.
    const FAKE = ({ perm, text, blind }) => {
      let state = sessionStorage.getItem('perm') || perm; const live = new Map(); let n = 0; const asked = [];
      window.__geo = { live };
      window.__permit = (s) => { state = s; sessionStorage.setItem('perm', s); if (!blind) for (const q of asked) q.dispatchEvent(new Event('change')); };
      const refuse = (bad) => setTimeout(() => bad?.({ code: 1 }), 0);
      Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition(_ok, bad) { if (state === 'denied') refuse(bad); }, watchPosition(ok, bad) { live.set(++n, ok); if (state === 'denied') refuse(bad); return n; }, clearWatch(id) { live.delete(id); } } });
      Object.defineProperty(navigator, 'permissions', { configurable: true, value: { query: async () => { const q = new EventTarget(); Object.defineProperty(q, 'state', { get: () => (blind ? 'prompt' : state) }); asked.push(q); return q; } } });
      try { localStorage.setItem('ces2027.text.v1', String(text || 1)); localStorage.setItem('ces2027.profile.v1', JSON.stringify({ nick: '시험', tag: 'stu', line: '', github: '', discord: '' })); } catch { /* 빈 쪽에서는 저장소가 없다 */ }
    };
    const phone = (arg, rest = {}) => t.phone({ timezoneId: 'America/Los_Angeles', reducedMotion: 'reduce', init: FAKE, initArg: arg, ...rest });
    const sub = (page) => page.evaluate(() => document.querySelector('.navbar:not([hidden]) .nav-sub')?.textContent || '');
    const live = (page) => page.evaluate(() => window.__geo.live.size);
    const reopen = async (page) => { await page.goto('about:blank'); await page.goto(`${t.url}#/map`); await ready(page); await guiding(page); await page.waitForTimeout(500); };
    const around = async (page) => { await tab(page, 'record'); await toMap(page); await guiding(page); await page.waitForTimeout(400); };
    // 앞에 받은 자리를 넣는다(가던 곳에서 100m 남짓).
    const been = (page) => page.evaluate(() => { const m = document.querySelector('#view > .page').mapApi, s = m.nav.spot; localStorage.setItem('ces2027.where.v1', JSON.stringify({ by: 'gps', campus: m.nav.place.c, place: m.nav.place.k, x: s.x + 90, z: s.z + 90, at: Date.now(), inside: true })); });
    const off = (page) => page.locator('.map-follow button', { hasText: '끄기' }).last().click();
    {
      const { page, context } = await phone({ perm: 'prompt' });
      await start(page);
      await reopen(page);
      const icon = await page.evaluate(() => { const a = document.querySelector('.nav-sub svg'), b = document.querySelector('.ctls [aria-label="내 위치"] svg'); return { same: !!a && a.innerHTML === b.innerHTML, next: a?.nextSibling?.textContent || '', hide: a?.getAttribute('aria-hidden'), n: document.querySelectorAll('.nav-sub svg').length, btn: document.querySelectorAll('.nav-sub button').length }; });
      check(icon.same && icon.next === '「내 위치」' && icon.hide === 'true' && icon.n === 1 && icon.btn === 0, `띠의 「내 위치」 바로 앞에 지도 위 단추와 같은 그림이 있고 읽어 주지는 않는다 (${JSON.stringify(icon)})`);
      await start(page);
      await been(page);
      await off(page);
      await page.waitForTimeout(200);
      const now = await sub(page);
      await reopen(page);
      const cold = await sub(page);
      check([now, cold].every((x) => /위치를 껐어요 · .*\d+m/.test(x)) && await live(page) === 0, `끈 뒤에 앞서 받은 자리가 있으면 껐다는 말이 거리 앞에 선다 (${now} / ${cold})`);
      await context.close();
    }
    for (const blind of [false, true]) {
      const { page, context } = await phone({ perm: 'denied', blind });
      await start(page);
      await page.waitForTimeout(300);
      const first1 = await sub(page);
      await around(page);
      const moved = await sub(page);
      check(/위치를 못 써요/.test(first1) && /위치를 못 써요/.test(moved) && !/내 위치/.test(moved) && await live(page) === 0, `위치를 거절한 사람이 탭을 옮겨도 띠가 못 쓴다고 말한다${blind ? '(거절해도 물어야 한다고만 답하는 브라우저)' : ''} (${moved})`);
      if (!blind) {
        await page.evaluate(() => window.__permit('granted'));
        await page.waitForTimeout(200);
        const free = await sub(page), still = await live(page);
        await page.evaluate(() => window.__permit('denied'));
        await page.waitForTimeout(200);
        const again = await sub(page);
        await page.evaluate(() => window.__permit('prompt'));
        await page.waitForTimeout(200);
        const ask = await sub(page);
        check(/「내 위치」를 누르면 따라가요/.test(free) && still === 0 && /못 써요/.test(again) && /「내 위치」를 누르면 따라가요/.test(ask), `허락이 바뀌면 띠의 말도 바뀌고, 저절로 켜지지는 않는다 (${free} / ${again} / ${ask})`);
      }
      await page.evaluate(() => window.__permit('granted'));
      await page.locator('.ctls [aria-label="내 위치"]').click();
      await page.waitForTimeout(200);
      check(await live(page) === 1 && !/못 써요/.test(await sub(page)), `허락한 뒤 단추를 누르면 켜지고 못 쓴다는 말이 사라진다${blind ? '(위와 같은 브라우저)' : ''} (${await sub(page)})`);
      await context.close();
    }
    // 네 크기 · 두 글자에서 누르라는 말과 껐다는 말이 잘리지 않고 단추 셋이 눌린다.
    const hit = (page, sel, name) => page.locator(sel, name ? { hasText: name } : {}).first().evaluate((e) => { const b = e.getBoundingClientRect(); return [b.top + 6, b.top + b.height / 2, b.bottom - 6].every((y) => e.contains(document.elementFromPoint(b.left + b.width / 2, y))); });
    // 말의 글자마다 네모를 재서 줄 안 · 화면 안에 있고 다른 것에 덮이지 않았는지 본다.
    const seen = (page, words) => page.evaluate((w) => {
      const line = document.querySelector('.nav-sub'), box = line.getBoundingClientRect(), walk = document.createTreeWalker(line, NodeFilter.SHOW_TEXT), spots = [];
      while (walk.nextNode()) for (let i = 0; i < walk.currentNode.length; i += 1) { const r = document.createRange(); r.setStart(walk.currentNode, i); r.setEnd(walk.currentNode, i + 1); spots.push([walk.currentNode.data[i], r.getBoundingClientRect()]); }
      const at = line.textContent.indexOf(w);
      return at >= 0 && spots.slice(at, at + w.length).every(([c, r]) => !c.trim() || (r.top >= box.top - 2 && r.bottom <= box.bottom + 2 && r.right <= box.right + 1 && line.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))));
    }, words);
    for (const [width, height] of [[390, 844], [360, 640], [320, 568], [844, 390]]) for (const text of [1, 4]) {
      const { page, context } = await phone({ perm: 'prompt', text }, { width, height, hasTouch: true, isMobile: t.engine !== 'webkit' });
      const bad = [], size = `${width}x${height} 글자 ${text === 4 ? '가장 크게' : '보통'}`;
      const look = async (name, words) => {
        await page.waitForTimeout(300);
        const cut = [];
        for (const w of words) if (!(await seen(page, w))) cut.push(w);
        const press = [];
        for (const [sel, n] of [['.nav-actions button', '다음'], ['.nav-actions button', '끝내기'], ['.ctls [aria-label="내 위치"]', '']]) if (!(await hit(page, sel, n))) press.push(n || '내 위치');
        if (cut.length || press.length) bad.push(`${name}: 잘림 ${cut.join(' · ') || '없음'} · 안 눌림 ${press.join(' · ') || '없음'} (${await sub(page)})`);
        await t.shot(page, `navword-${width}x${height}-${text}-${name}`);
      };
      await card(page, first);
      await page.evaluate(() => [...document.querySelectorAll('.stop-card button')].find((b) => b.textContent === '길 안내 시작').click());
      await guiding(page);
      await reopen(page);
      await look('ask', ['「내 위치」를 누르면 따라가요']);
      await been(page); await reopen(page);
      await look('ask-far', ['「내 위치」를 누르면 따라가요']);
      await page.locator('.ctls [aria-label="내 위치"]').click();
      await off(page);
      await look('off-far', ['위치를 껐어요']);
      await page.evaluate(() => localStorage.removeItem('ces2027.where.v1')); await reopen(page);
      await look('off', ['위치를 껐어요', '「내 위치」로 켜요']);
      // 거절한 뒤 탭을 옮겼다. 눕힌 폰에서는 한 줄이어야 단추가 탭 줄에 가리지 않는다.
      await page.evaluate(() => window.__permit('denied')); await reopen(page); await around(page);
      await look('no', ['위치를 못 써요', '부스 번호 적기']);
      const rows = await page.evaluate(() => { const e = document.querySelector('.nav-sub'), r = document.createRange(); r.selectNodeContents(e); return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size; });
      if (width === 844 && rows !== 1) bad.push(`no: 못 쓴다는 말이 ${rows}줄이다`);
      check(!bad.length, `${size}: 누르라는 말 · 껐다는 말 · 못 쓴다는 말이 잘리지 않고 「다음」 · 「끝내기」 · 「내 위치」가 눌린다 ${bad.join(' / ')}`);
      await context.close();
    }
  }

  // ---- 3-3. 창 둘 · 막힌 저장 · 뒤로 간 시계
  {
    const { page, context } = await t.phone(GEO);
    const leave = async (p) => { await p.evaluate(() => { location.hash = '#/record'; }); await p.waitForFunction(() => !document.querySelector('.mapx')); await p.waitForTimeout(200); };
    const goal = await start(page);
    const other = await context.newPage();
    await other.goto(`${t.url}#/map`); await ready(other);
    if (!(await guiding(other))) throw new Error('둘째 창에서 안내가 이어지지 않았다');
    await other.locator('.navbar button', { hasText: '끝내기' }).evaluate((b) => b.click());
    const cut = await page.waitForFunction((k) => localStorage.getItem(k) === null, KEY).then(() => null, () => '남았다');
    await leave(page);
    check(cut === null && (await kept(page)) === null, '창 둘: 둘째 창에서 끝낸 안내를 첫 창이 떠나며 되살리지 않는다');
    await start(page);
    await start(other, second);
    const want = JSON.parse(await kept(other));
    await page.waitForFunction(([k, v]) => localStorage.getItem(k) === v, [KEY, JSON.stringify(want)]);
    await leave(page);
    const now = JSON.parse(await kept(page) || '{}');
    check(now.id === want.id && now.id === `stop:${second}` && now.at === want.at, '창 둘: 옛 창이 떠나며 둘째 창에서 새로 가는 곳을 덮지 않는다');
    await other.close();

    await start(page);
    // 저장이 막혔다: 새 곳으로 안내를 바꾼 뒤 옛 곳이 되살아나지 않는다.
    await page.evaluate((k) => { const real = Storage.prototype.setItem; window.__open = () => { Storage.prototype.setItem = real; }; Storage.prototype.setItem = function (key, v) { if (key === k) throw new DOMException('막혔다', 'QuotaExceededError'); return real.call(this, key, v); }; }, KEY);
    await page.locator('.navbar button', { hasText: '다음' }).evaluate((b) => b.click());
    await page.waitForTimeout(300);
    const moved = await bar(page), none = await kept(page);
    await leave(page);
    await page.evaluate(() => { location.hash = '#/map'; });
    check(moved !== goal && moved.startsWith('→') && none === null && await quiet(page), '저장이 막힌 채 가던 곳을 바꾸면 그 화면의 안내는 되고, 옛 곳은 되살아나지 않는다');
    await page.evaluate(() => window.__open());

    await start(page);
    await leave(page);
    await page.evaluate((k) => { const v = JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify({ ...v, at: Date.now() + 4 * 60e3 })); }, KEY);
    await page.evaluate(() => { location.hash = '#/map'; });
    check(await guiding(page), '폰의 시계가 4분 뒤로 맞춰져도 안내가 이어진다');
    await context.close();
  }

  // ---- 4. 다녀왔다
  {
    const { page, context } = await t.phone(GEO);
    const state = () => page.evaluate((k) => ({ seen: Object.keys(JSON.parse(localStorage.getItem('ces2027.stopsSeen.v1') || '{}')), nav: !!document.querySelector('#view > .page').mapApi.nav, kept: localStorage.getItem(k), bar: document.querySelector('.navbar:not([hidden]) .nav-head b')?.textContent || '', card: document.querySelectorAll('.stop-card').length }), KEY);
    const open = (id) => page.evaluate((i) => document.querySelector(`[data-stop="${i}"]`).click(), id);
    const cardSeen = () => page.locator('.stop-card button', { hasText: '다녀왔어요' }).evaluate((b) => b.click());
    await start(page);
    await open(second);
    await cardSeen();
    const other = await state();
    check(other.nav && other.bar.startsWith('→') && other.seen.join() === second, `다른 곳을 「다녀왔다」고 하면 안내는 그대로다 (${other.bar})`);
    await open(first);
    await cardSeen();
    await page.waitForTimeout(300);
    const byCard = await state();
    // 같은 폰에서 띠의 단추로: 가는 곳에 서 있는 것으로 하고 누른다.
    await page.evaluate(() => localStorage.removeItem('ces2027.stopsSeen.v1'));
    await start(page);
    await open(second);
    await cardSeen();
    await page.evaluate(() => { const m = document.querySelector('#view > .page').mapApi, s = m.nav.spot; localStorage.setItem('ces2027.where.v1', JSON.stringify({ by: 'booth', campus: m.nav.place.c, place: m.nav.place.k, code: '1', x: s.x + 2, z: s.z + 2, at: Date.now() })); m.drawMe(); });
    await page.locator('.navbar button', { hasText: '다녀왔어요' }).evaluate((b) => b.click());
    await page.waitForTimeout(300);
    const byBar = await state();
    check(!byCard.nav && byCard.kept === null && byCard.card === 0 && byCard.seen.includes(first) && JSON.stringify(byCard) === JSON.stringify(byBar), `안내하던 곳의 카드에서 누른 「다녀왔다」는 띠의 것과 같은 일을 한다: 표시 · 안내 끝 · 남긴 칸 지움 · 다음 갈 곳 (${byCard.bar} / ${byBar.bar})`);
    await context.close();
  }

  // ---- 5. 처음 선 높이에서 눌린다
  const press = (page, sel, text) => page.locator(sel, text ? { hasText: text } : {}).first().evaluate((e) => { const b = e.getBoundingClientRect(), q = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2), low = document.elementFromPoint(b.left + b.width / 2, b.bottom - 6); return { ok: e.contains(q) && e.contains(low), y: `${Math.round(b.top)}~${Math.round(b.bottom)}` }; });
  for (const [width, height] of [[390, 844], [360, 640], [844, 390]]) {
    for (const text of [1, 4]) {
      const { page, context } = await t.phone({ ...GEO, width, height, hasTouch: true, isMobile: t.engine !== 'webkit', reducedMotion: 'reduce', initArg: text });
      const size = `${width}x${height} 글자 ${text === 4 ? '가장 크게' : '보통'}`, side = width > height;
      await card(page, first);
      await page.waitForTimeout(500);
      const stop = await press(page, '.stop-card button', '길 안내 시작');
      const order = await page.evaluate(() => { const c = document.querySelector('.stop-card'), all = [...c.querySelectorAll('button, a')]; const y = all.map((b) => b.getBoundingClientRect().top); return { n: all.filter((b) => b.textContent === '길 안내 시작').length, first: all[0].textContent, down: y.every((v, i) => !i || v >= y[i - 1] - 1) }; });
      if (side) t.info(`${size}: 차례 카드의 단추가 처음 선 높이에서 눌리는지는 보지 않는다`);
      else check(stop.ok, `${size}: 차례 카드의 「길 안내 시작」이 처음 선 높이에서 눌린다 (y ${stop.y})`);
      check(order.n === 1 && order.first === '길 안내 시작' && order.down, `${size}: 「길 안내 시작」은 하나고, 읽는 차례(Tab)가 보이는 차례와 같다`);
      await page.evaluate(() => [...document.querySelectorAll('.stop-card button')].find((b) => b.textContent === '길 안내 시작').click());
      if (!(await guiding(page))) throw new Error('길 안내가 켜지지 않았다');
      await page.waitForTimeout(600);
      const next = await press(page, '.nav-actions button', '다음'), end = await press(page, '.nav-actions button', '끝내기'), me = await press(page, '.ctls [aria-label="내 위치"]');
      check(next.ok && end.ok && me.ok, `${size}: 안내 중 「다음」 ${next.y} · 「끝내기」 ${end.y} · 「내 위치」 ${me.y}가 눌린다`);
      await t.shot(page, `navkeep-${width}x${height}-${text}`);
      // 회사 카드: 부스가 여럿인 회사 · 하나인 회사 · 부스가 없는 회사
      const ids = await page.evaluate(() => { const r = [...document.querySelector('#view > .page').mapApi.rows.values()]; return { many: r.find((x) => x[7].length > 4)[0], one: r.find((x) => x[7].length === 1 && /@LVCC_N$/.test(x[7][0]))[0], none: r.find((x) => !x[7].length)?.[0] || '' }; });
      await page.evaluate(() => document.querySelector('#view > .page').mapApi.endNav());
      for (const [k, id] of Object.entries(ids)) {
        if (!id) continue;
        await page.evaluate((i) => { const m = document.querySelector('#view > .page').mapApi; return m.openCompany(m.rows.get(i)); }, id);
        await page.waitForTimeout(350);
        const n = await page.locator('.card button', { hasText: '길 안내 시작' }).count(), empty = await page.locator('.card .card-go:empty, .card .card-go:not(:has(button))').count();
        if (k === 'none') { check(n === 0 && empty === 0, `${size}: 지도에 자리가 없는 회사에는 단추도 빈 칸도 없다`); continue; }
        const go = await press(page, '.card button', '길 안내 시작');
        check(n === 1 && (go.ok || side), `${size}: 회사 카드(부스 ${k === 'many' ? '여럿' : '하나'})의 「길 안내 시작」이 하나고 ${side ? '카드 안에 있다' : '처음 선 높이에서 눌린다'} (y ${go.y})`);
      }
      await context.close();
    }
  }
});
