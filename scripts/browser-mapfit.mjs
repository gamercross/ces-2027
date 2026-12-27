// 브라우저 시험: 층 지도에서 끝까지 멀어지기(R115). 크롬 · WebKit 둘 다.
//   1. 어디에서 물러나든 끝에서는 전시장의 칸(모든 층)과 숙소 이름표가 한 화면에 다 들어오고, 위의 단추와 정보 단추에 가리지 않고, 숙소 이름표가 눌린다.
//      세운 폰 · 눕힌 폰 · 작은 폰, 숙소가 든 묶음 · 안 든 묶음 · 옆으로 넓은 전시장. 기울이고 돌린 뒤, 폰을 눕힌 뒤에도 같다.
//   2. 처음 화면은 묶음이 적은 그대로다(줌 · 가운데 · 방향). 스스로 다가가지 않는다.
//   3. 가운데는 어느 줌에서도 전시장과 숙소 둘레(400m) 안이다.
//   4. 펼친 정보(ⓘ)는 작은 화면 · 가장 큰 글자에서도 화면을 넘지 않고, 굴린 뒤에도 닫힌다.
//   5. 전시 날의 「다음 갈 곳」 줄이 서 있을 때도 1과 같고, 카드를 닫을 때 줌이 튀지 않는다.
// 지도 묶음은 지어낸 것이다(scripts/fake-mappack.mjs). 쓰는 법: node scripts/browser-mapfit.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<폴더>]

import { run } from './lib-browser.mjs';
import { fakePack } from './fake-mappack.mjs';

const M = [1 / 89900, 1 / 110574];
// 옆으로 넓은 전시장: 숙소 반대쪽 멀리에 칸 하나를 더 둔다.
const wide = (meta) => { const f = structuredClone(meta.geo.b1.features[0]); Object.assign(f.properties, { id: '1099', booth: '1099', exhid: 'x19', exhname: 'Far Away Hall' }); f.geometry.coordinates = f.geometry.coordinates.map((r) => r.map((c) => [c[0] + 1500 * M[0], c[1] + 900 * M[1]])); meta.geo.b1.features.push(f); };

await run({ title: 'mapfit', timeout: 20000 }, async (t) => {
  const { check } = t;
  const until = async (page, ok, ms = 15000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await ok().catch(() => false)) return true; await page.waitForTimeout(60); } return false; };
  const open = async (size, pack, text = 1) => {
    const c = await t.phone({ ...size, hasTouch: true });
    await c.page.goto(`${t.url}#/floormap`);
    if (text !== 1) { await c.page.evaluate((v) => localStorage.setItem('ces2027.text.v1', JSON.stringify(v)), text); await c.page.goto('about:blank'); await c.page.goto(`${t.url}#/floormap`); }
    await c.page.locator('.fmap input[type="file"]').setInputFiles({ name: '지도.gz', mimeType: 'application/gzip', buffer: pack.gz });
    await until(c.page, () => c.page.evaluate(() => document.querySelector('.fmap').dataset.state === 'ready'));
    await c.page.evaluate(() => { const m = document.querySelector('.fmap').fmap.map; m.addLayer({ id: 't-cap', type: 'custom', renderingMode: '3d', onAdd() {}, render(_, a) { window.__M = a.defaultProjectionData.mainMatrix; } }); });
    await calm(c.page);
    return c;
  };
  const calm = async (page) => { await page.evaluate(async () => { const m = document.querySelector('.fmap').fmap.map; m.triggerRepaint(); for (let i = 0; i < 3; i++) await new Promise((ok) => requestAnimationFrame(ok)); }); };
  const cam = (page) => page.evaluate(() => { const m = document.querySelector('.fmap').fmap.map, c = m.getCenter(); return { lng: c.lng, lat: c.lat, zoom: m.getZoom(), bearing: m.getBearing(), pitch: m.getPitch() }; });
  const jump = async (page, o) => { await page.evaluate((x) => document.querySelector('.fmap').fmap.map.jumpTo(x), o); await calm(page); };
  // 지금 화면에서 칸의 네 귀(바닥 높이와 벌린 층)와 숙소 이름표가 어디에 있나. 밖이거나 단추 아래이면 센다.
  const seen = async (page, meta) => { await calm(page); return page.evaluate(({ cells, home }) => {
    const root = document.querySelector('.fmap'), box = root.querySelector('.fmap-map').getBoundingClientRect(), z = root.dataset.z.split(',').map(Number), lvs = [...root.querySelectorAll('.fmap-floors .seg')].map((b) => Number(b.dataset.lv)).filter(Boolean);
    const at = (c, up) => { const q = window.maplibregl.MercatorCoordinate.fromLngLat(c, up), v = [q.x, q.y, q.z, 1], o = [0, 0, 0, 0]; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) o[i] += window.__M[j * 4 + i] * v[j]; return [box.left + ((o[0] / o[3] + 1) / 2) * box.width, box.top + ((1 - o[1] / o[3]) / 2) * box.height, o[3]]; };
    const over = ['.fmap-q', '.fmap-bar', '.fmap-next', '.fmap-more', '.tabs'].map((s) => document.querySelector(s)).filter((n) => n?.checkVisibility()).map((n) => n.getBoundingClientRect());
    const bad = ([x, y, w]) => !(w > 0) || x < box.left || x > box.right || y < box.top || y > box.bottom || over.some((r) => x > r.left && x < r.right && y > r.top && y < r.bottom);
    const pts = cells.map(([lv, c]) => at(c, z[lvs.indexOf(lv)]));
    const tag = root.querySelector('.fmap-home'), r = tag && !tag.hidden ? tag.getBoundingClientRect() : null;
    const hit = r && [[r.left + 2, (r.top + r.bottom) / 2], [r.right - 2, (r.top + r.bottom) / 2], [(r.left + r.right) / 2, r.top + 2], [(r.left + r.right) / 2, r.bottom - 2]].every(([x, y]) => document.elementFromPoint(x, y) === tag);
    return { out: pts.filter(bad).length, all: pts.length, tag: !home || !!hit };
  }, { cells: meta.layers.filter((l) => /^x-b\d$/.test(l.id)).flatMap((l) => meta.geo[meta.sources[l.source].data.slice(1)].features.flatMap((f) => f.geometry.coordinates[0].map((c) => [Number(l.id.slice(3)), c]))), home: meta.geo.ko.features.some((f) => /^숙소/.test(f.properties.name)) }); };
  const good = (s) => s.out === 0 && s.tag;
  const say = (s) => `밖 ${s.out}/${s.all}${s.tag ? '' : ' · 숙소 안 눌림'}`;
  const from = [[-115.15, 36.13], [-115.1445, 36.1345], [-115.1548, 36.1157], [-115.05, 36.25]]; // 가운데 · 북동 · 남서 · 아주 먼 곳

  const packs = { '숙소 없음': fakePack(), '숙소 있음': fakePack({ stay: true }), '넓은 전시장과 숙소': fakePack({ stay: true, edit: wide }) };
  const sizes = [[390, 844], [844, 390], [320, 568], [667, 375]];
  await Promise.all(sizes.map(async ([width, height]) => {
    for (const [name, pack] of Object.entries(packs)) {
      const c = await open({ width, height }, pack), { page } = c;
      const first = await cam(page), start = pack.meta.pack.start;
      check(Math.abs(first.zoom - start.zoom) < 1e-6 && Math.abs(first.lng - start.center[0]) < 1e-7 && Math.abs(first.lat - start.center[1]) < 1e-7 && Math.abs(first.bearing + 15) < 1e-6 && Math.abs(first.pitch - 58) < 1e-6, `${width}x${height} · ${name}: 처음 화면은 묶음이 적은 그대로다 (줌 ${first.zoom.toFixed(2)} · 가운데 ${first.lng.toFixed(5)} ${first.lat.toFixed(5)})`);
      const bad = [];
      let n = 0;
      for (const [bearing, pitch] of [[-15, 58], [-15, 0], [75, 58], [170, 72], [-100, 30]]) for (const center of from) {
        await jump(page, { center, zoom: 17, bearing, pitch }); await jump(page, { zoom: 9 });
        const s = await seen(page, pack.meta); n += 1;
        if (!good(s)) bad.push(`방향 ${bearing} 기울기 ${pitch} ${say(s)}`);
        if (n === 1) await t.shot(page, `mapfit-${width}x${height}-${name.replace(/ /g, '')}`);
      }
      check(!bad.length, `${width}x${height} · ${name}: 어디서 어느 방향으로 물러나도 끝에서는 칸 전부${name === '숙소 없음' ? '가' : '와 숙소 이름표가'} 가리지 않고 들어온다 (${n}번 가운데 안 된 것 ${bad.length} ${bad.slice(0, 3).join(' / ')})`);
      // 끝까지 물러난 채로 돌리고 기울인다. 다시 물러나지 않아도 다 보이고, 스스로 다가가지 않는다.
      await jump(page, { center: from[0], zoom: 17, bearing: -15, pitch: 58 }); await jump(page, { zoom: 9 });
      const turned = []; let last = (await cam(page)).zoom, near = 0;
      for (let b = -15; b < 345; b += 15) { await jump(page, { bearing: b, pitch: 58 - (Math.abs(b) % 60) }); const s = await seen(page, pack.meta), z = (await cam(page)).zoom; if (!good(s)) turned.push(`${b}: ${say(s)}`); if (z > last + 1e-6) near += 1; last = z; }
      check(!turned.length && !near, `${width}x${height} · ${name}: 끝까지 물러난 채로 돌리고 기울여도 다 보이고, 지도가 스스로 다가가지 않는다 (안 된 것 ${turned.length} ${turned.slice(0, 2).join(' / ')} · 다가감 ${near})`);
      // 폰을 눕힌다
      await jump(page, { center: from[0], zoom: 17, bearing: -15, pitch: 58 }); await jump(page, { zoom: 9 });
      await page.setViewportSize({ width: height, height: width });
      await until(page, () => page.evaluate((w) => document.querySelector('.fmap canvas').clientWidth === w, height));
      await page.waitForTimeout(150);
      const laid = await seen(page, pack.meta);
      await page.setViewportSize({ width, height }); await until(page, () => page.evaluate((w) => document.querySelector('.fmap canvas').clientWidth === w, width)); await page.waitForTimeout(150);
      const back = await seen(page, pack.meta);
      check(good(laid) && good(back), `${width}x${height} · ${name}: 끝까지 물러난 채로 폰을 눕히고 다시 세워도 다 보인다 (눕힘 ${say(laid)} · 세움 ${say(back)})`);
      // 가운데는 어느 줌에서도 범위 안이다
      const m = pack.meta, xs = [], ys = [];
      for (const k of ['b1', 'b2', 'b4']) for (const f of m.geo[k].features) for (const p of f.geometry.coordinates[0]) { xs.push(p[0]); ys.push(p[1]); }
      for (const f of m.geo.ko.features) if (/^숙소|99번 탑승/.test(f.properties.name)) { xs.push(f.geometry.coordinates[0]); ys.push(f.geometry.coordinates[1]); }
      let gone = 0;
      for (const zoom of [9, 13, 14, 15, 16, 18]) for (const center of [[-115.05, 36.25], [-115.3, 36]]) { await jump(page, { center, zoom, bearing: 30, pitch: 40 }); const p = await cam(page); if (p.lng < Math.min(...xs) - 410 * M[0] || p.lng > Math.max(...xs) + 410 * M[0] || p.lat < Math.min(...ys) - 410 * M[1] || p.lat > Math.max(...ys) + 410 * M[1]) gone += 1; }
      check(!gone, `${width}x${height} · ${name}: 어느 줌에서 멀리 보내도 가운데는 전시장${name === '숙소 없음' ? '' : '과 숙소'} 둘레 400m 안이다 (벗어남 ${gone})`);
      // 층을 고르고 벌리기를 끈 채로도
      if (name === '숙소 있음') {
        await jump(page, { center: from[0], zoom: 17, bearing: -15, pitch: 58 }); await jump(page, { zoom: 9 });
        await page.locator('.fmap-gap').click(); await page.waitForTimeout(600); const flat = await seen(page, m);
        await page.locator('.fmap-gap').click(); await page.waitForTimeout(600); const wideAgain = await seen(page, m);
        check(good(flat) && good(wideAgain), `${width}x${height}: 끝까지 물러난 채로 벌리기를 끄고 켜도 다 보인다 (${say(flat)} · ${say(wideAgain)})`);
        await page.locator('.fmap-home').click();
        check(await page.evaluate(() => /지어낸 호텔/.test(document.querySelector('.fmap-card:not([hidden]) h2')?.textContent || '')), `${width}x${height}: 끝까지 물러난 화면에서 숙소 이름표를 누르면 숙소 카드가 열린다`);
      }
      await c.context.close();
    }
  }));

  // 전시 날: 「다음 갈 곳」 줄이 서 있어도(눕힌 폰 · 가장 큰 글자까지) 끝에서 다 보인다. 지도를 열자마자 그 줄로 카드를 열고 끝까지 멀어진 뒤 닫아도(다녀왔어요 · ✕) 줌과 숙소의 자리가 그대로다.
  await Promise.all([[844, 390, 1], [667, 375, 1], [667, 375, 4], [320, 568, 4], [390, 844, 1]].map(async ([width, height, text]) => {
    const pack = packs['숙소 있음'], stops = [1, 2, 3].map((n) => ({ id: `f${n}`, 때: '09:40', 글: pack.meta.search[n - 1][0], 부스: `100${n}@LVCC_N` }));
    const c = await open({ width, height, timezoneId: 'America/Los_Angeles', initArg: { at: Date.parse('2027-01-06T09:30:00-08:00'), stops: [{ 날: '2027-01-06', 줄: stops }] }, init: ({ at, stops: s }) => { const D = Date, off = at - D.now(); window.Date = class extends D { constructor(...a) { super(...(a.length ? a : [D.now() + off])); } static now() { return D.now() + off; } }; try { localStorage.setItem('ces2027.stops.v1', JSON.stringify(s)); } catch { /* 빈 쪽 */ } } }, pack, text), { page } = c;
    const lineIs = (id) => until(page, () => page.evaluate((v) => { const n = document.querySelector('.fmap-next'); return n.checkVisibility() && n.dataset.next === v; }, id));
    const came = await lineIs('f1'), closes = [];
    for (const [i, how] of ['다녀왔어요', '✕', '다녀왔어요'].entries()) {
      await page.locator('.fmap-next').click(); await page.waitForTimeout(800);
      await jump(page, { zoom: 9 });
      await page.evaluate(() => { const root = document.querySelector('.fmap'), m = root.fmap.map; window.__w = []; const step = () => { const r = root.querySelector('.fmap-home').getBoundingClientRect(); window.__w.push([r.left, r.top, m.getZoom()]); window.__raf = requestAnimationFrame(step); }; step(); });
      if (how === '✕') await page.locator('.fmap-close').click(); else await page.locator('.fmap-acts').getByText(how, { exact: true }).click();
      const next = await lineIs(['f2', 'f2', 'f3'][i]);
      await page.waitForTimeout(900);
      const w = await page.evaluate(() => { cancelAnimationFrame(window.__raf); return window.__w; }), wide = [0, 1, 2].map((k) => Math.max(...w.map((f) => f[k])) - Math.min(...w.map((f) => f[k])));
      const s = await seen(page, pack.meta);
      closes.push({ how, ok: next && good(s) && wide[0] < 3 && wide[1] < 3 && wide[2] < 0.01 /* 3px: 큰 글자에서 숙소 이름표의 폭을 다시 재며 2px 옮겨진다 */, say: `${say(s)} · 흔들림 ${wide.map((v) => v.toFixed(2)).join(' ')}` });
    }
    check(came && closes.every((x) => x.ok), `${width}x${height} · 글자 ${text}단계: 끝까지 멀어진 채 카드를 닫아도 줌이 튀지 않고 줄 뒤에 남는 칸이 없다 (${closes.map((x) => `${x.how} ${x.say}`).join(' / ')})`);
    const bad = [];
    for (const [bearing, pitch] of [[-15, 58], [-15, 0], [75, 58], [170, 72], [-100, 30]]) for (const center of from) { await jump(page, { center, zoom: 17, bearing, pitch }); await jump(page, { zoom: 9 }); const s = await seen(page, pack.meta), z = (await cam(page)).zoom; if (!good(s) || z < 11) bad.push(`방향 ${bearing} 기울기 ${pitch} ${say(s)} 줌 ${z.toFixed(1)}`); }
    await jump(page, { center: from[0], zoom: 17, bearing: -15, pitch: 58 }); await jump(page, { zoom: 9 });
    await t.shot(page, `mapfit-next-${width}x${height}-${text}`);
    check(!bad.length, `${width}x${height} · 글자 ${text}단계: 「다음 갈 곳」 줄이 서 있어도 어느 방향의 끝에서나 칸 전부와 숙소 이름표가 다 보인다 (안 된 것 ${bad.length} ${bad.slice(0, 3).join(' / ')})`);
    await c.context.close();
  }));

  // 손가락으로(크롬): 오므려 끝까지 물러나고, 끝에서 돌리면서 벌리면 다시 가까워진다
  {
    const pack = packs['숙소 있음'], c = await open({ width: 390, height: 844 }, pack), { page } = c, cdp = await page.context().newCDPSession(page).catch(() => null);
    if (cdp) {
      const pinch = async (d0, d1, deg = 0) => {
        const at = (k) => { const d = (d0 + (d1 - d0) * k) / 2, a = ((deg * k + 20) * Math.PI) / 180; return [[-1, 0], [1, 1]].map(([s, id]) => ({ x: 195 + s * d * Math.cos(a), y: 430 + s * d * Math.sin(a), id })); };
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
        for (let i = 1; i <= 16; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(i / 16) }); await page.waitForTimeout(16); }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await until(page, () => page.evaluate(() => !document.querySelector('.fmap').fmap.map.isMoving())); await calm(page);
      };
      await jump(page, { center: from[2], zoom: 16 });
      for (let i = 0; i < 4; i++) await pinch(300, 60);
      const s = await seen(page, pack.meta), z0 = (await cam(page)).zoom;
      await pinch(200, 200, 70); const s2 = await seen(page, pack.meta), z1 = await cam(page);
      await pinch(80, 300, 40); const z2 = (await cam(page)).zoom;
      check(good(s) && good(s2), `두 손가락으로 끝까지 오므리면 다 들어오고, 거기서 돌려도 다 보인다 (${say(s)} · 돌린 뒤 ${say(s2)}, 방향 ${z1.bearing.toFixed(0)})`);
      check(z2 > z1.zoom + 1, `끝에서 돌리면서 벌려도 가까워진다 (줌 ${z0.toFixed(2)} → ${z1.zoom.toFixed(2)} → ${z2.toFixed(2)})`);
    }
    await c.context.close();
  }

  // 정보 단추: 파일로 넣은 지도(「지도 파일 빼기」가 있어 가장 길다)를 가장 작은 화면 · 가장 큰 글자에서 편다
  await Promise.all([[320, 568, 4], [844, 390, 4], [390, 844, 1]].map(async ([width, height, text]) => {
    const c = await open({ width, height }, fakePack({ stay: true, ko: true }), text), { page } = c;
    await page.locator('.fmap-more summary').click();
    const fit = await page.evaluate(() => { const n = document.querySelector('.fmap-more'), r = n.getBoundingClientRect(), box = document.querySelector('.fmap').getBoundingClientRect(); n.scrollTop = 9999; const s = n.querySelector('summary').getBoundingClientRect(), d = n.querySelector('.actions .btn').getBoundingClientRect(); return { top: r.top - box.top, end: box.bottom - r.bottom, rolled: n.scrollTop, close: document.elementFromPoint(s.left + 16, s.top + 20)?.closest('summary') != null, drop: d.bottom <= r.bottom + 1 && d.top >= s.bottom - 1 }; });
    await t.shot(page, `mapfit-info-${width}x${height}`);
    await page.locator('.fmap-more summary').click();
    const shut = await page.evaluate(() => !document.querySelector('.fmap-more').open);
    check(fit.top >= 0 && fit.end >= 0 && fit.close && fit.drop && shut, `${width}x${height} · 글자 ${text}단계: 펼친 정보가 화면 안에 있고, 끝까지 굴린 뒤에도 닫는 자리가 눌린다 (${JSON.stringify(fit)})`);
    await c.context.close();
  }));
});
