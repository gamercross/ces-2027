// 브라우저 시험: 퐁텐블로 · 윈 · 앙코르의 층 나누기(장부 794). 430 · 375px 폰, 2D · 3D.
//   0) 방 이름은 갈 곳이 든 방만 나온다(R86의 규칙).
//   1) 지어낸 정류장 여섯을 퐁텐블로 두 층에 놓으면 번호가 서로 겹치지 않는다.
//   2) 한 층을 고르면 같은 건물의 다른 층은 방 칸(2D) · 열린 층(3D)에서 빠진다. 카드에 층과 출처가 있다.
//   3) 방을 확인한 부스와 짐작 부스의 말이 다르다.
//   4) 인터넷을 끊고 다시 열어도 층이 그대로 보인다.
// 회사 여섯은 지어낸 것이다. 시험 서버가 전시사 자료에 끼워 준다(저장소 · 판에는 쓰지 않는다).
// 쓰는 법: node scripts/browser-floors.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<폴더>]  (틀: scripts/lib-browser.mjs)

import { execFileSync } from 'node:child_process';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { run } from './lib-browser.mjs';

const STOPS = ['Cobalt Ballroom', 'Capri 8', 'Cyan 1', 'FT-12', 'Moonstone 1', 'Opal 1'].map((code, i) => ({ id: `floortest000${i + 1}`, name: `지어낸 회사 ${i + 1}`, booth: `${code}@FONT` }));
const row = (s) => [s.id, s.name, '', 0, '', 0, 0, [s.booth]];

// 지어낸 회사를 넣은 사본. 자료가 바뀌었으니 홀 나누기와 판 지문(오프라인에 담을 때 본다)을 사본에서 다시 만든다.
async function prepare(dist) {
  const dir = await mkdtemp(join(tmpdir(), 'ces-floors-'));
  await cp(dist, dir, { recursive: true });
  const file = join(dir, 'data/exhibitors.json');
  const doc = JSON.parse(await readFile(file, 'utf8'));
  doc.ex.push(...STOPS.map(row));
  doc.n = doc.ex.length;
  await writeFile(file, JSON.stringify(doc));
  await cp(fileURLToPath(new URL('../web/sw.js', import.meta.url)), join(dir, 'sw.js')); // 이미 찍힌 것은 다시 못 찍는다
  await cp(fileURLToPath(new URL('../web/mappack.js', import.meta.url)), join(dir, 'mappack.js'));
  for (const s of ['split-halls', 'stamp']) execFileSync(process.execPath, [fileURLToPath(new URL(`./${s}.mjs`, import.meta.url)), dir]);
  return { dist: dir, cleanup: () => rm(dir, { recursive: true, force: true }) };
}

await run({ title: 'floors', timeout: 30000, prepare }, async (t) => {
  const { check } = t;
  const api = (page, fn, arg) => page.evaluate(([src, a]) => { const p = document.querySelector('#view > .page'); return new Function('m', 't', 'a', `return (${src})(m, t, a)`)(p.mapApi, p.three, a); }, [fn.toString(), arg]);
  const settle = (page, ms = 900) => page.waitForTimeout(ms);
  const open = async (width, map, interests = []) => {
    const phone = await t.phone({ width, height: width === 375 ? 812 : 932, map: map === '3d' ? 'auto' : '2d', route: false, hasTouch: true, deviceScaleFactor: 2,
      init: (list) => { try { localStorage.setItem('ces2027.interests.v1', JSON.stringify(list)); localStorage.setItem('ces2027.mapRough.v1', '1'); localStorage.setItem('ces2027.mapHint.v1', '1'); } catch { /* 빈 쪽 */ } }, initArg: interests });
    await phone.page.goto(`${t.url}#/map`);
    await phone.page.locator(map === '3d' ? '.map-frame canvas.map' : '.map-frame svg.map').waitFor();
    await phone.page.waitForFunction(() => document.querySelector('#view > .page')?.mapApi);
    await api(phone.page, (m) => m.ensureFull());
    await settle(phone.page, 600);
    return phone;
  };
  // 장소 몇 곳이 다 보이게 바로 옮긴다.
  const look = async (page, keys) => { await api(page, (m, _, ks) => { const list = m.L.list.filter((p) => ks.includes(p.k)); const xs = list.flatMap((p) => p.world.map((q) => q[0])), zs = list.flatMap((p) => p.world.map((q) => q[1])); m.goBox([Math.min(...xs) - 20, Math.min(...zs) - 20, Math.max(...xs) + 20, Math.max(...zs) + 20], { ms: 0 }); }, keys); await settle(page); };
  const pick = async (page, k) => { await api(page, (m, _, key) => m.pickPlace(m.L.list.find((p) => p.k === key)), k); await settle(page, 1300); };
  const card = (page) => page.evaluate(() => document.querySelector('.sheet .card')?.innerText || '');
  const pinGap = (list) => { let worst = Infinity; for (let i = 0; i < list.length; i += 1) for (let j = i + 1; j < list.length; j += 1) worst = Math.min(worst, Math.hypot(list[i].x - list[j].x, list[i].y - list[j].y) - list[i].r - list[j].r); return Math.round(worst * 10) / 10; };

  // 지도에 놓인 글자 가운데 이 두 호텔의 방 이름(짧게 줄인 것도). 동선 밖의 방 이름은 나오지 않아야 한다(R86의 규칙).
  const places = await t.json('data/places.json');
  const ours = (places.indoor?.rooms || []).filter(([k]) => /^(FONT|WYNN)/.test(k)).map(([, ko]) => ko);
  const short = new Set(ours.flatMap((ko) => [ko, ko.replace(/ [\dA-Z(].*$/, ''), ko.replace(/ \d.*$/, '')]));
  const roomWords = async (page, kind) => (await page.evaluate((k) => { const p = document.querySelector('#view > .page'); return k === '3d' ? p.three.labelsOnScreen().labels.map((l) => l.text) : [...p.mapApi.board.querySelectorAll('g[pointer-events="none"] text')].map((n) => n.textContent); }, kind)).filter((s) => short.has(s));
  const ROOMS_OF_STOPS = /^(코발트 볼룸|카프리|시안|문스톤|오팔)/; // 애저 볼룸은 아니다: FT-12는 방을 모른다

  const interests = STOPS.map((s) => ({ id: s.id, day: 1 }));
  for (const width of [430, 375]) {
    // ---- 2D
    const flat = await open(width, '2d');
    const { page } = flat;
    const has = await api(page, (m) => m.L.list.map((p) => p.k));
    const font = ['FONT', 'FONT_2'].filter((k) => has.includes(k)), conv = ['WYNN_C', 'WYNN_L'].filter((k) => has.includes(k)), enc = ['WYNN_E', 'WYNN_E2'].filter((k) => has.includes(k));
    check(font.length === 2 && conv.length === 2 && enc.length === 2, `${width} 2D: 퐁텐블로 · 윈 · 앙코르가 층으로 나뉘어 있다 (${[...font, ...conv, ...enc].join(' ')})`);
    await look(page, has.filter((k) => /^FONT/.test(k)));
    await t.shot(page, `${width}-2d-퐁텐블로`);
    await look(page, has.filter((k) => /^WYNN/.test(k)));
    await t.shot(page, `${width}-2d-윈`);
    const loose = [];
    for (const [ks, name] of [[font, ''], [conv, '윈-회의장'], [enc, '앙코르-회의장']]) if (ks.length) { await look(page, ks); loose.push(...await roomWords(page, '2d')); if (name) await t.shot(page, `${width}-2d-${name}`); }
    check(loose.length === 0, `${width} 2D: 갈 곳을 넣지 않은 폰에서는 가까이 봐도 방 이름이 나오지 않는다 (나온 것 ${loose.length}개 ${loose.slice(0, 4).join(' · ')})`);
    const rooms = () => page.evaluate(() => { const seen = {}; for (const g of document.querySelectorAll('svg.map g.indoor [data-floor]')) if (getComputedStyle(g).display !== 'none') seen[g.dataset.floor] = (seen[g.dataset.floor] || 0) + 1; return seen; });
    await pick(page, 'FONT');
    const four = await rooms();
    const said = await card(page);
    check(four.FONT >= 20 && !four.FONT_2 && four.VEN_L1 > 0 && /4층/.test(said) && /남쪽 입구/.test(said) && /에서 읽었어요/.test(said), `${width} 2D: 퐁텐블로 4층을 고르면 그 층의 방 ${four.FONT || 0}칸만 남고 2층 방은 ${four.FONT_2 || 0}칸이다 (베네시안 방은 그대로 ${four.VEN_L1 || 0}칸). 카드에 층 · 들어가는 길 · 출처가 있다`);
    await t.shot(page, `${width}-2d-퐁텐블로-4층-고름`);
    await page.locator('.sheet-close').click();
    await settle(page, 500);
    const back = await rooms();
    check(back.FONT >= 20 && back.FONT_2 >= 7, `${width} 2D: 카드를 닫으면 덮었던 층이 돌아온다 (4층 ${back.FONT || 0}칸 · 2층 ${back.FONT_2 || 0}칸)`);
    if (font.length === 2) {
      await pick(page, 'FONT');
      await api(page, (m) => { const r = [...m.rows.values()].find((x) => x[7].includes('Opal 1@FONT')); m.openCompany(r, undefined); });
      await settle(page);
      const cell = await page.evaluate(() => !!document.querySelector('svg.map rect[data-key="FONT_2|Opal 1"]'));
      check(cell && (await rooms()).FONT_2 >= 7, `${width} 2D: 4층을 고른 채 2층 회사를 열면 2층이 다시 보이고 그 부스 칸이 있다`);
    }
    if (conv.length) {
      await pick(page, 'WYNN_L');
      const low = await rooms();
      check(low.WYNN_L >= 10 && !low.WYNN_C && !low.WYNN_E, `${width} 2D: 윈 아래층을 고르면 아래층 방 ${low.WYNN_L || 0}칸만 남는다 (본층 ${low.WYNN_C || 0} · 앙코르 ${low.WYNN_E || 0})`);
      const tagOf = async (key) => { await api(page, (m, _, k) => { const r = [...m.rows.values()].find((x) => x[7].some((b) => b === k)); m.openCompany(r, undefined); }, key); await settle(page, 700); return page.evaluate(() => [...document.querySelectorAll('.sheet .card .tag')].map((x) => x.textContent).join(' / ')); };
      const sure = await page.evaluate(() => !!document.querySelector('#view > .page').mapApi.rows);
      if (sure) {
        const a = await tagOf('Cyan 1@FONT'), b = await tagOf('FT-12@FONT');
        check(/방 자리는 대략/.test(a) && /자리는 짐작/.test(b) && !/자리는 짐작/.test(a), `${width} 2D: 방을 아는 부스는 "${a}", 층만 아는 부스는 "${b}"로 다르게 보인다`);
      }
    }
    await flat.context.close();

    // ---- 3D
    const solid = await open(width, '3d');
    await look(solid.page, has.filter((k) => /^FONT/.test(k)));
    await t.shot(solid.page, `${width}-3d-퐁텐블로`);
    await look(solid.page, has.filter((k) => /^WYNN/.test(k)));
    await t.shot(solid.page, `${width}-3d-윈`);
    const loose3 = [];
    for (const ks of [font, conv, enc]) if (ks.length) { await look(solid.page, ks); loose3.push(...await roomWords(solid.page, '3d')); }
    check(loose3.length === 0, `${width} 3D: 갈 곳을 넣지 않은 폰에서는 가까이 봐도 방 이름이 나오지 않는다 (나온 것 ${loose3.length}개 ${loose3.slice(0, 4).join(' · ')})`);
    const openNow = () => solid.page.evaluate(() => (document.querySelector('canvas.map').dataset.open || '').split(','));
    await pick(solid.page, 'FONT');
    let up = await openNow();
    check(up.includes('FONT') && !up.includes('FONT_2'), `${width} 3D: 퐁텐블로 4층을 고르면 4층만 지붕이 열린다 (${up.join(' ')})`);
    await t.shot(solid.page, `${width}-3d-퐁텐블로-4층-고름`);
    await solid.page.locator('.sheet-close').click();
    await look(solid.page, has.filter((k) => /^FONT/.test(k)));
    up = await openNow();
    check(up.includes('FONT') && up.includes('FONT_2'), `${width} 3D: 카드를 닫고 가까이 보면 두 층이 다 열린다 (${up.join(' ')})`);
    if (conv.length) {
      await pick(solid.page, 'WYNN_C');
      up = await openNow();
      check(up.includes('WYNN_C') && !up.includes('WYNN_L') && !up.some((k) => k.startsWith('WYNN_E')), `${width} 3D: 윈 본층을 고르면 본층만 지붕이 열린다 (${up.join(' ')})`);
      await t.shot(solid.page, `${width}-3d-윈-본층-고름`);
    }
    await solid.context.close();

    // ---- 지어낸 정류장 여섯: 4층에 넷, 2층에 둘
    for (const kind of ['2d', '3d']) {
      const ph = await open(width, kind, interests);
      await look(ph.page, font.length ? font : ['FONT']);
      const pins = kind === '2d'
        ? await ph.page.evaluate((ids) => [...document.querySelectorAll('svg.map [data-pin]')].filter((g) => ids.includes(g.dataset.pin)).map((g) => { const r = g.querySelector('circle').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, r: r.width / 2 }; }), interests.map((i) => i.id))
        : await api(ph.page, (_, th) => th.pinsOnScreen().map((p) => ({ x: p.sx ?? p.x, y: p.sy ?? p.y, r: p.r })));
      const gap = pinGap(pins);
      check(pins.length === 6 && gap >= 0, `${width} ${kind === '2d' ? '2D' : '3D'}: 퐁텐블로 두 층의 정류장 여섯, 번호 ${pins.length}개가 서로 겹치지 않는다 (가장 가까운 둘의 사이 ${gap}px)`);
      const words = await roomWords(ph.page, kind);
      check(words.every((s) => ROOMS_OF_STOPS.test(s)) && !words.some((s) => /카프리 (?!8)|시안 (?!1)|오팔 (?!1)/.test(s)), `${width} ${kind === '2d' ? '2D' : '3D'}: 방 이름은 갈 곳이 든 방만 나온다 (${words.join(' · ') || '자리가 좁아 없음'})`);
      await t.shot(ph.page, `${width}-${kind}-정류장여섯`);
      await ph.context.close();
    }
  }

  // ---- 인터넷을 끊고 다시 열기
  const { page, context } = await open(375, '2d');
  await page.waitForFunction(() => navigator.serviceWorker?.controller, null, { timeout: 30000 }).catch(() => {});
  await settle(page, 2500);
  t.net.up = false;
  await page.reload().catch(() => {});
  await page.locator('.map-frame svg.map').waitFor();
  await page.waitForFunction(() => document.querySelector('#view > .page')?.mapApi && document.querySelectorAll('svg.map g.indoor [data-floor]').length > 0).catch(() => {});
  const off = await page.evaluate(() => ({ rooms: document.querySelectorAll('svg.map g.indoor [data-floor^="WYNN"], svg.map g.indoor [data-floor^="FONT"]').length, floors: [...document.querySelectorAll('svg.map polygon[data-k]')].filter((p) => /^(FONT|WYNN)/.test(p.dataset.k)).length }));
  check(off.rooms >= 60 && off.floors === 8, `인터넷을 끊고 다시 열어도 층 ${off.floors}곳 · 방 ${off.rooms}칸이 그대로 보인다`);
  t.net.up = true;
  await context.close();
});
