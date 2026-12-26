// 브라우저 시험(R77, 2026-12-06, 장부 252에서 시작): 지도 길(얇게 · 흰 테 · 핀과 글자 아래 · 실제 길 · 시작과 끝) · 깨진 글자 0.
// 밝게 · 어둡게. 두 번째로 열 때 · 탭을 오갈 때 · 인터넷을 끊었을 때도 본다.
// 마지막에 안전하지 않은 주소(http://192.168…)로 연 폰처럼 serviceWorker · navigator.share · crypto.randomUUID · navigator.storage를 없애고 같은 화면을 본다.
// #129(앱 줄이기) 뒤: 홈 · 설정의 줄, 일기 쓰기는 없어져 그 부분은 뺐다. 지금의 화면(첫 화면 · 지도 · 명함)에서 본다.
// 쓰는 법: node scripts/browser-uxhome.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<폴더>]  (틀: scripts/lib-browser.mjs)
// 사람은 모두 지어낸 것이다(물개).

import { run } from './lib-browser.mjs';

// 화면에 "null" · "undefined" · "NaN"이 글자로 새어 나온 곳. 보이는 글과 읽개가 읽는 이름, 그림의 자리 값(NaN이면 그림이 사라진다)을 본다.
const BROKEN = () => {
  const bad = [];
  const re = /(^|[^A-Za-z])(null|undefined|NaN)([^A-Za-z]|$)/;
  const root = document.body;
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) { if (n.parentElement?.closest('script, style')) continue; if (re.test(n.nodeValue)) bad.push(`글 "${n.nodeValue.trim().slice(0, 40)}"`); }
  const ATTRS = ['aria-label', 'title', 'alt', 'placeholder', 'href', 'value', 'points', 'd', 'transform', 'cx', 'cy', 'x', 'y', 'r', 'width', 'height', 'stroke-width', 'stroke-dasharray', 'viewBox'];
  for (const node of root.querySelectorAll('*')) for (const a of ATTRS) { const v = node.getAttribute(a); if (v && re.test(v)) bad.push(`${node.tagName.toLowerCase()}[${a}="${v.slice(0, 40)}"]`); }
  return bad;
};

await run({ title: 'uxhome' }, async (t) => {
  const check = t.check;
  const ex = (await t.json('data/exhibitors.json')).ex;
  const byName = new Map(ex.map((r) => [r[1], r]));
  const rows = ['LG Electronics', 'Waymo', 'Qualcomm', 'Agility Robotics', 'Red Hat'].map((n) => byName.get(n)).filter((r) => r && r[7]?.[0]);
  if (rows.length < 3) throw new Error('시험에 쓸 회사(부스가 있는 곳)를 자료에서 못 찾았다.');
  // 차례 선은 날짜가 정해진 고름에만 그려진다. #129 뒤에는 날짜를 정하는 화면이 없어, 전에 정해 둔 폰의 자료(day 1)로 본다.
  const INTERESTS = rows.map((r) => ({ id: r[0], day: 1 }));

  // 폰 하나를 열고 명함 · 고른 회사를 넣는다. bare: 안전하지 않은 주소에서 없는 것들을 없앤다.
  async function open(theme, { bare = false } = {}) {
    const { page, context } = await t.phone({ hasTouch: true, colorScheme: theme, route: false });
    if (bare) {
      await context.addInitScript(() => {
        delete Navigator.prototype.serviceWorker;
        delete Navigator.prototype.storage;
        delete Navigator.prototype.share;
        Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
        if (window.Crypto) delete Crypto.prototype.randomUUID;
      });
    }
    await context.addInitScript(([items, th]) => {
      if (location.protocol === 'about:' || sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      const put = (k, v) => localStorage.setItem(`ces2027.${k}`, JSON.stringify(v));
      put('theme.v1', th);
      put('profile.v1', { nick: '물개', tag: 'stu', line: '바다에서 온 개발자' });
      put('interests.v1', items);
      put('mapHint.v1', 1); put('mapRough.v1', 1);
    }, [INTERESTS, theme]);
    // 화면 옮기기: 앱이 열려 있으면 사람이 링크를 누를 때처럼 주소 끝(#)만 바꾼다.
    const go = async (hash, wait) => {
      if (page.url().startsWith(t.url)) await page.evaluate((h) => { if (location.hash === h) dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = h; }, hash);
      else await page.goto(`${t.url}${hash}`);
      if (wait) await page.locator(wait).first().waitFor();
      await page.waitForTimeout(250);
    };
    // 처음부터 새로 열기(앱을 껐다 켠 것처럼).
    const cold = async (hash, wait) => { await page.goto('about:blank'); await page.goto(`${t.url}${hash}`); if (wait) await page.locator(wait).first().waitFor(); await page.waitForTimeout(250); };
    const broken = [];
    const scan = async (where) => { for (const b of await page.evaluate(BROKEN)) broken.push(`${where}: ${b}`); };
    const press = async (loc) => { await loc.scrollIntoViewIfNeeded(); await loc.tap().catch(() => loc.click()); };
    return { page, context, go, cold, scan, press, broken };
  }

  const say = (cond, what, more = '') => check(cond, `${what}${more !== '' ? ` · ${more}` : ''}`);

  // ---- 1. 지도 길 ----
  async function mapPart(p, tag, { three = true } = {}) {
    const { page, go, scan, press } = p;
    await go('#/map/day/1', 'svg.map .route-order polyline');
    await page.waitForFunction(() => document.querySelector('.mapx')?.dataset.roadnet, null, { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(900);
  const read = () => page.evaluate(() => {
    const svg = document.querySelector('svg.map');
    const world = svg.querySelector('.world');
    const kids = [...world.children];
    const at = (sel) => kids.indexOf(world.querySelector(sel));
    const label = kids.findIndex((g) => g.getAttribute('font-weight') === '700');
    const lines = [...world.querySelectorAll('.route-order polyline')].map((n) => ({ w: Number(n.getAttribute('stroke-width')), rk: Number(n.dataset.rk), add: Number(n.dataset.radd || 0), style: n.dataset.rstyle, fixed: n.getAttribute('vector-effect'), n: n.points.numberOfItems, cap: n.getAttribute('stroke-linecap') }));
    const layer = world.querySelector('.route-order');
    const mapx = document.querySelector('.mapx');
    return { routeW: Number(mapx.dataset.routeW), roadnet: Number(mapx.dataset.roadnet || 0), order: at('.route-order'), nav: at('.route-nav'), pins: label - 1, label, me: at('#me-layer'), pinCount: kids[label - 1]?.querySelectorAll('circle').length || 0, labelCount: kids[label]?.children.length || 0, lines, hidden: layer.getAttribute('aria-hidden'), events: layer.getAttribute('pointer-events') };
  });
  const far = await read();
  await scan(`${tag} 지도`);
  const core = far.lines.find((l) => !l.add && l.rk === 1);
  const casing = far.lines.find((l) => l.add === 2);
  say(far.order >= 0 && far.order < far.nav && far.nav < far.pins && far.pins < far.label && far.label < far.me && far.pinCount >= 3, `${tag} · 길 선은 번호 핀과 글자 아래 층이다(차례 선 ${far.order} < 안내 선 ${far.nav} < 핀 ${far.pins} < 글자 ${far.label} < 내 자리 ${far.me})`, `핀 ${far.pinCount}개 · 글자 ${far.labelCount}개`);
  say(far.routeW >= 2 && far.routeW <= 4.5 && !!core && Math.abs(core.w - far.routeW) < 0.011 && !!casing && Math.abs(casing.w - far.routeW - 2) < 0.011 && far.lines.every((l) => l.fixed === 'non-scaling-stroke' && l.cap === 'round') && far.hidden === 'true' && far.events === 'none', `${tag} · 길의 굵기는 정해 둔 대로다: 2 ~ 4.5px(지금 ${far.routeW}px) + 흰 테 2px(${casing?.w}px), 끝이 둥글고 누르는 것을 막지 않는다`);
  say(far.roadnet > 500 && core.n > 2, `${tag} · 길(지금 → 다음 한 곳, R89)은 곧은 줄이 아니라 통로를 따라 꺾인다`, `길 그물 선분 ${far.roadnet}개 · 다음 한 곳까지 점 ${core?.n}개`);
  // 가까이 보면 조금 굵어지고, 멀리 보면 가늘어진다(정해 둔 범위 안에서).
  await page.evaluate(() => { const g = document.querySelector('#view > .page').mapApi; const b = g.bounds; g.fit([b[0], b[1], b[2], b[3]]); });
  await page.waitForTimeout(700);
  const wide = await read();
  await page.evaluate(() => { const g = document.querySelector('#view > .page').mapApi; const p = [...g.spots.values()][0]; g.fit([p.x - 12, p.z - 12, p.x + 12, p.z + 12]); });
  await page.waitForTimeout(700);
  const near = await read();
  const nearCore = near.lines.find((l) => !l.add && l.rk === 1);
  say(wide.routeW === 2 && near.routeW === 4.5 && Math.abs(nearCore.w - 4.5) < 0.011, `${tag} · 캠퍼스 전체를 보면 2px, 부스까지 다가가면 4.5px로 같이 굵어진다(더 굵어지지 않는다)`, `멀리 ${wide.routeW}px · 가까이 ${near.routeW}px`);

  // 길 안내: 내 자리(부스로 맞춤)에서 다른 홀의 회사까지.
  const from = rows[0], to = rows[1];
  await page.evaluate(([key]) => { const g = document.querySelector('#view > .page').mapApi; const s = g.spots.get(key); const [place, code] = key.split('|'); localStorage.setItem('ces2027.where.v1', JSON.stringify({ by: 'booth', campus: 'LVCC', place, code, x: s.x, z: s.z, at: Date.now() })); }, [from[7][0].split('@').reverse().join('|')]);
  await go('#/find', '.fc-page');
  await go(`#/map/go/${encodeURIComponent(to[0])}`, 'svg.map .route-nav polyline');
  await page.waitForFunction(() => document.querySelector('.mapx')?.dataset.roadnet, null, { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(1600);
  const nav = await page.evaluate(() => {
    const svg = document.querySelector('svg.map');
    const world = svg.querySelector('.world');
    const box = svg.getBoundingClientRect();
    const lines = [...world.querySelectorAll('.route-nav polyline')];
    const r = world.querySelector('.route-nav').getBoundingClientRect();
    const bar = document.querySelector('.navbar')?.getBoundingClientRect();
    return {
      n: lines.length, styles: [...new Set(lines.map((l) => l.dataset.rstyle || 'solid'))], ws: [...new Set(lines.map((l) => Number(l.getAttribute('stroke-width'))))].sort((a, b) => a - b), routeW: Number(document.querySelector('.mapx').dataset.routeW),
      start: world.querySelectorAll('.route-nav [data-start]').length, pin: world.querySelectorAll('#me-layer [data-endpin]').length, top: world.querySelectorAll('#me-layer polyline').length,
      dim: world.querySelectorAll('.route-order polyline').length,
      inside: r.left >= box.left - 1 && r.right <= box.right + 1 && r.top >= box.top - 1 && r.bottom <= (bar ? bar.top : box.bottom) + 1, size: `${Math.round(r.width)}×${Math.round(r.height)}`,
      bar: document.querySelector('.navbar')?.innerText.replace(/\s+/g, ' ') || '',
    };
  });
  await scan(`${tag} 길 안내`);
  say(nav.n >= 2 && nav.styles.includes('solid') && nav.ws[0] >= 3.2 && nav.ws[nav.ws.length - 1] <= 9.2 && nav.ws.some((w) => Math.abs(w - nav.routeW * 1.6) < 0.02) && nav.ws.some((w) => Math.abs(w - nav.routeW * 1.6 - 2) < 0.02) && nav.top === 0, `${tag} · 길 안내 선은 차례 선의 1.6배 굵기(R89, 바탕 ${nav.routeW}px + 흰 테)이고 핀 · 글자 아래 층에 있다. 실제 길은 실선, 짐작은 점선이다`, `줄 ${nav.n}개 · 꼴 ${nav.styles.join('/')} · 굵기 ${nav.ws.join('/')}`);
  say(nav.start === 1 && nav.pin === 1 && nav.dim === 0, `${tag} · 시작(흰 점)과 끝(핀)이 하나씩 있고, 안내하는 동안 차례 선은 없다(길은 하나만, R89)`, `시작 ${nav.start} · 끝 ${nav.pin} · 차례 선 ${nav.dim}`);
  say(nav.inside && /\d+(m|km)/.test(nav.bar) && !/NaN|undefined|null/.test(nav.bar), `${tag} · 길 전체가 한 화면에 들어오고(아래 띠에 가리지 않는다) 띠에 남은 거리가 나온다`, `길 ${nav.size}px · ${nav.bar.slice(0, 60)}`);
  if (three) {
    const b3 = page.locator('.ctls button', { hasText: /^3D$/ });
    await press(b3.first());
    const up = await page.waitForFunction(() => document.querySelector('canvas.map')?.dataset.routeW, null, { timeout: 20000 }).then(() => true, () => false);
    await page.waitForTimeout(600);
    const w3 = up ? Number(await page.evaluate(() => document.querySelector('canvas.map').dataset.routeW)) : NaN;
    await scan(`${tag} 3D 길 안내`);
    say(up && w3 >= 2 && w3 <= 4.5, `${tag} · 3D에서도 같은 셈으로 굵기를 정한다(2 ~ 4.5px)`, `${w3}px`);
  }
  await page.evaluate(() => { document.querySelector('#view > .page').mapApi.endNav(); localStorage.removeItem('ces2027.where.v1'); }); // 안내는 끝낼 때까지 이어진다(R45): 끝내야 다음 시험의 지도에 차례 선이 선다
}

  // ---- 2. 두 번째로 열 때 · 탭을 오갈 때 ----
  async function againPart(p, tag) {
    const { page, go, scan } = p;
    await go('#/find', '.fc-group');
    const count = () => page.evaluate(() => ({ groups: document.querySelectorAll('#view .fc-group').length, rows: document.querySelectorAll('#view .fc-row').length, pages: document.querySelectorAll('#view > .page').length }));
    const first = await count();
    for (let round = 0; round < 2; round += 1) {
      for (const [name, wait] of [['링크드인', '.in-view'], ['지도', '.fc-group']]) {
        const tab = page.locator('.tabs a', { hasText: new RegExp(`^${name}$`) });
        await tab.tap().catch(() => tab.click());
        await page.locator(wait).first().waitFor();
        await page.waitForTimeout(200);
        if (round === 1) await scan(`${tag} 탭 ${name}`);
        if (name !== '링크드인') continue; // 명함은 이 탭의 단추로 간다
        await page.locator('.in-card').click();
        await page.locator('.nc-page').waitFor();
        await page.waitForTimeout(200);
        if (round === 1) await scan(`${tag} 명함`);
      }
    }
    const afterTabs = await count();
    await page.reload();
    await page.locator('.fc-group').first().waitFor();
    await page.waitForTimeout(300);
    const afterReload = await count();
    check(JSON.stringify(first) === JSON.stringify(afterTabs) && JSON.stringify(first) === JSON.stringify(afterReload) && first.pages === 1 && first.groups >= 1,
      `${tag} · 탭을 두 바퀴 오가고 다시 열어도 첫 화면의 홀 묶음 · 회사 줄이 겹쳐 생기지 않는다 (처음 ${JSON.stringify(first)} · 탭 뒤 ${JSON.stringify(afterTabs)} · 다시 연 뒤 ${JSON.stringify(afterReload)})`);
  }

  // ---- 3. 인터넷을 끊은 채 ----
  async function offlinePart(p, tag) {
    const { page, cold } = p;
    await cold('#/find', '.fc-group');
    await page.waitForFunction(() => /다 담았어요/.test(document.body.innerText) && !!navigator.serviceWorker?.controller, null, { timeout: 90000 });
    // 끊은 뒤에는 화면마다 처음부터 새로 연다.
    t.net.up = false;
    const seen = {};
    await cold('#/find', '.fc-group').then(() => { seen.find = true; }, () => { seen.find = false; });
    await cold('#/card', '.nc-page').then(() => { seen.card = true; }, () => { seen.card = false; });
    await cold('#/map/day/1', 'svg.map .route-order polyline').then(() => { seen.map = true; }, () => { seen.map = false; });
    const net = await page.waitForFunction(() => document.querySelector('.mapx')?.dataset.roadnet, null, { timeout: 15000 }).then(() => true, () => false);
    t.net.up = true;
    check(seen.find && seen.card && seen.map && net, `${tag} · 인터넷을 끊어도 첫 화면 · 명함 · 지도(길 선)가 열린다 (${JSON.stringify(seen)} · 길 그물 ${net})`);
  }

  for (const theme of ['light', 'dark']) {
    const tag = theme === 'light' ? '밝게' : '어둡게';
    const p = await open(theme);
    await mapPart(p, tag);
    await againPart(p, tag);
    if (theme === 'light') await offlinePart(p, tag);
    check(!p.broken.length, `${tag} · 글자 마디에 null · undefined · NaN이 없다 (첫 화면 · 명함 · 지도 · 길 안내 · 3D) ${p.broken.slice(0, 4).join(' | ')}`);
    await p.context.close();
  }

  // ---- 4. 안전하지 않은 주소로 연 폰처럼 ----
  const bare = await open('light', { bare: true });
  await bare.go('#/find', '.fc-group');
  const has = await bare.page.evaluate(() => ({ sw: 'serviceWorker' in navigator, share: typeof navigator.share === 'function', uuid: typeof crypto?.randomUUID === 'function', storage: !!navigator.storage }));
  check(!has.sw && !has.share && !has.uuid && !has.storage, `없는 것 흉내: serviceWorker ${has.sw} · share ${has.share} · randomUUID ${has.uuid} · storage ${has.storage}`);
  await mapPart(bare, '없는 폰', { three: false });
  await bare.go('#/card', '.nc-page');
  await bare.scan('없는 폰 명함');
  check(!bare.broken.length, `없는 폰 · 글자 마디에 null · undefined · NaN이 없고 화면이 다 열린다 ${bare.broken.slice(0, 4).join(' | ')}`);
  check(t.outside.length === 0, `앱 밖으로 나간 요청 0 ${t.outside.slice(0, 3).join(' ')}`);
});
