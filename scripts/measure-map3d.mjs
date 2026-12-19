// 3D 지도를 잰다: 지도를 열어 3D가 처음 그려질 때까지 걸린 시간 · 받은 양 · 움직일 때 초당 장수 · 인터넷을 끊고 다시 열기.
// 쓰는 법: node scripts/measure-map3d.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<그림 폴더>] [--cpu=4] [--runs=3]
//   폰 크기 390 x 844(손가락 폰) · 처음 여는 폰(담아 둔 것 없음)과 담아 둔 폰(서비스 워커) · 크롬은 CPU를 --cpu배 느리게(WebKit에는 그 길이 없어 그대로 잰다).
//   받은 양은 이 시험 서버가 내준 파일을 gzip으로 줄인 크기의 합이다(배포한 곳도 gzip으로 내준다).
//   지도가 2D로 먼저 열리는 판이면 "3D" 단추를 눌러 잰다(그 누름까지가 걸린 시간에 든다). 3D로 먼저 열리는 판이면 누르지 않는다.
//   초당 장수는 한 손가락으로 끄는 동안(장면마다 한 번 움직임, 90장면)의 장면 사이 시간으로 센다. 혼자 돌린다(다른 시험과 같이 돌리면 값이 흔들린다).
// 검사가 아니라 재는 도구다: 값을 적어 줄 뿐 실패로 끝나지 않는다(지도가 안 열리면 멈춘다).

import { createServer } from 'node:http';
import { mkdir, readFile, stat } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { pw } from './lib-browser.mjs';

const args = process.argv.slice(2);
const opt = (k, d = '') => (args.find((a) => a.startsWith(`--${k}=`)) || '').split('=').slice(1).join('=') || d;
const dist = resolve(args.find((a) => !a.startsWith('--')) || 'dist');
const shots = opt('shots') ? resolve(opt('shots')) : '';
const engines = opt('browser') ? [opt('browser')] : ['chromium', 'webkit'];
const CPU = Number(opt('cpu', '4'));
const RUNS = Number(opt('runs', '3'));
if (shots) await mkdir(shots, { recursive: true });

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8' };
const sizes = new Map();
async function serve() {
  const net = { up: true, got: [] };
  const server = createServer(async (req, res) => {
    if (!net.up) { req.socket.destroy(); return; }
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    try {
      if (path === '/favicon.ico') { res.writeHead(204); res.end(); return; }
      let file = join(dist, path);
      const kind = await stat(file).catch(() => null);
      if (kind?.isDirectory()) file = join(file, 'index.html');
      const body = kind ? await readFile(file) : null;
      if (body == null) { res.writeHead(404); res.end('없다'); return; }
      if (!sizes.has(path)) sizes.set(path, /\.(png|wasm)$/.test(file) ? body.length : gzipSync(body).length);
      net.got.push(path);
      res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' });
      res.end(body);
    } catch { res.writeHead(404); res.end('없다'); }
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  return { net, url: `http://127.0.0.1:${server.address().port}/`, close: () => { server.closeAllConnections?.(); server.close(); } };
}
const kb = (paths) => Math.round([...new Set(paths)].reduce((sum, p) => sum + (sizes.get(p) || 0), 0) / 102.4) / 10;
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const r1 = (n) => Math.round(n * 10) / 10;

// 화면 안에서 도는 시계: 지도(2D의 svg나 3D의 canvas)가 처음 그려진 때를 적는다.
const CLOCK = () => {
  window.__t = {};
  const seen = () => {
    const t = window.__t;
    if (!t.flat && document.querySelector('#view svg.map')) t.flat = performance.now();
    const c = document.querySelector('#view canvas.map');
    if (!t.solid && c && c.dataset.ms) t.solid = performance.now();
  };
  new MutationObserver(seen).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-ms'] });
};

for (const engine of engines) {
  const label = engine === 'chromium' ? '크롬' : 'WebKit';
  const site = await serve();
  const browser = await pw[engine].launch(engine === 'chromium' ? { channel: 'chrome' } : {});
  const errors = [];
  const say = (what) => console.log(`${label} | ${what}`);
  const phone = async ({ width = 390, height = 844, touch = true, sw = true } = {}) => {
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: width < 800 ? 3 : 1, hasTouch: touch, locale: 'ko-KR', serviceWorkers: sw ? 'allow' : 'block' });
    context.setDefaultTimeout(30000);
    await context.addInitScript(CLOCK);
    context.on('weberror', (e) => { if (!e.page()?.url().startsWith('about:')) errors.push(e.error().message); });
    context.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    const page = await context.newPage();
    if (engine === 'chromium' && CPU > 1) { const cdp = await context.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU }); }
    return { context, page };
  };
  // 지도를 연다. 3D가 저절로 뜨지 않는 판이면 "3D" 단추를 누른다. 돌려주는 것: 처음 그림까지의 시간(ms) · 받은 양(KB) · 3D를 누른 판인가.
  const open = async (page, hash = '#/map') => {
    site.net.got.length = 0;
    await page.goto('about:blank');
    await page.goto(`${site.url}${hash}`);
    await page.waitForFunction(() => window.__t && (window.__t.flat || window.__t.solid));
    // 2D가 먼저 뜨는 판: 3D가 저절로 따라오는지 잠깐 본 뒤, 안 오면 단추를 누른다.
    let pressed = false;
    const auto = await page.waitForFunction(() => window.__t.solid, null, { timeout: 2500 }).then(() => true, () => false);
    if (!auto) {
      pressed = true;
      await page.getByRole('button', { name: /3D 지도/ }).click();
      await page.waitForFunction(() => window.__t.solid);
    }
    const t = await page.evaluate(() => ({ ...window.__t, fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime || null }));
    // 2D가 먼저인 판은 사람이 2D를 본 뒤 누른다: 2D까지의 시간 + 누른 뒤 3D까지의 시간(기다린 2.5초는 뺀다).
    const solid = pressed ? t.flat + (t.solid - t.flat - 2500 > 0 ? t.solid - t.flat - 2500 : t.solid - t.flat) : t.solid;
    return { flat: t.flat ? r1(t.flat) : null, solid: r1(solid), fcp: t.fcp ? r1(t.fcp) : null, pressed, kb: kb(site.net.got), files: new Set(site.net.got).size };
  };
  const three = (page, fn, arg) => page.evaluate(([src, a]) => { const p = document.querySelector('#view > .page'); return new Function('t', 'm', 'a', `return (${src})(t, m, a)`)(p.three, p.mapApi, a); }, [fn.toString(), arg]);
  // LVCC 캠퍼스를 본다(서관 · 북관 · 중앙관 · 남관과 둘레).
  const lookLvcc = async (page) => { await three(page, (t, m) => { const c = m.L.campuses.find((x) => x.k === 'lvcc'); m.goBox(m.pad(c.box, 60), { ms: 0 }); }); await page.waitForTimeout(700); };
  // 한 손가락으로 끈다(장면마다 한 번, 90장면). 돌려주는 것: 초당 장수 · 한 장을 그리는 시간(ms)의 가운데 값과 가장 긴 값.
  const drag = (page) => page.evaluate(async () => {
    const c = document.querySelector('#view canvas.map');
    const r = c.getBoundingClientRect();
    const x0 = r.left + r.width / 2, y0 = r.top + r.height * 0.55;
    const send = (name, x, y) => c.dispatchEvent(new PointerEvent(name, { pointerId: 77, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true, composed: true, button: 0, buttons: name === 'pointerup' ? 0 : 1 }));
    const frame = () => new Promise((done) => requestAnimationFrame(done));
    send('pointerdown', x0, y0);
    await frame();
    const stamps = [], draws = [];
    for (let i = 1; i <= 90; i += 1) {
      const a = (i / 90) * Math.PI * 2;
      send('pointermove', x0 + Math.sin(a) * 70 + i * 0.6, y0 + (1 - Math.cos(a)) * 45);
      stamps.push(await frame());
      draws.push(Number(c.dataset.ms));
    }
    send('pointerup', x0, y0);
    const gaps = stamps.slice(1).map((t, i) => t - stamps[i]).sort((a, b) => a - b);
    const sorted = [...draws].sort((a, b) => a - b);
    return { fps: 1000 / (gaps.reduce((a, b) => a + b, 0) / gaps.length), slow: 1000 / gaps[Math.floor(gaps.length * 0.95)], drawMid: sorted[45], drawMax: sorted[89], faces: Number(c.dataset.faces) };
  });

  try {
    // 1. 처음 여는 폰(담아 둔 것 없음): 서비스 워커 없이.
    const cold = [];
    for (let i = 0; i < RUNS; i += 1) {
      const { context, page } = await phone({ sw: false });
      cold.push(await open(page));
      await context.close();
    }
    const c0 = cold[0];
    say(`처음 여는 폰 · 390 x 844${engine === 'chromium' ? ` · CPU ${CPU}배 느리게` : ''}: 3D 첫 그림 ${median(cold.map((c) => c.solid))}ms (${cold.map((c) => c.solid).join(' · ')})${c0.pressed ? ` · 2D 먼저(${median(cold.map((c) => c.flat))}ms) 뒤 3D를 눌렀다` : ' · 3D가 먼저 열린다'} · 받은 양 ${c0.kb} KB(gzip) · 파일 ${c0.files}개`);

    // 2. 담아 둔 폰: 한 번 열어 서비스 워커가 다 담은 뒤 다시 연다. 그다음 인터넷을 끊고 다시 연다.
    const { context, page } = await phone();
    await open(page);
    await page.evaluate(async () => { await navigator.serviceWorker.ready; for (let i = 0; i < 100; i += 1) { const names = await caches.keys(); if (names.some((n) => n.startsWith('ces2027-'))) { const size = (await (await caches.open(names.find((n) => n.startsWith('ces2027-')))).keys()).length; if (size > 100) return; } await new Promise((d) => setTimeout(d, 200)); } });
    await page.waitForTimeout(800);
    const stored = await page.evaluate(async () => { const e = await navigator.storage?.estimate?.(); return e?.usage || null; });
    const warm = [];
    for (let i = 0; i < RUNS; i += 1) warm.push(await open(page));
    say(`담아 둔 폰: 3D 첫 그림 ${median(warm.map((c) => c.solid))}ms (${warm.map((c) => c.solid).join(' · ')}) · 새로 받은 양 ${warm[RUNS - 1].kb} KB${stored ? ` · 폰 저장 칸 ${r1(stored / 1048576)} MB` : ''}`);
    await lookLvcc(page);
    if (shots) await page.screenshot({ path: join(shots, `${engine}-390-lvcc.png`) });
    const online = await three(page, (t) => ({ faces: Number(t.node.dataset.faces), labels: Number(t.node.dataset.labels), open: t.node.dataset.open }));
    // 홀 하나를 가까이: 웨스트 홀(지붕이 걷히고 안이 보인다).
    await three(page, (t, m) => { const p = m.L.list.find((x) => x.k === 'LVCC_W'); m.pickPlace(p); });
    await page.waitForTimeout(1400);
    if (shots) await page.screenshot({ path: join(shots, `${engine}-390-hall.png`) });
    const hall = await three(page, (t) => ({ faces: Number(t.node.dataset.faces), open: t.node.dataset.open, booths: t.boothsOnScreen().length }));
    say(`LVCC 캠퍼스: 그린 면 ${online.faces} · 글자 ${online.labels} / 웨스트 홀을 고르면: 지붕을 걷은 곳 ${hall.open || '없음'} · 보이는 부스 ${hall.booths} · 그린 면 ${hall.faces}`);

    // 3. 움직일 때 초당 장수(혼자 잰다): LVCC 캠퍼스 전체 · 홀 안.
    await page.locator('.sheet').getByRole('button', { name: '닫기' }).click().catch(() => {});
    await lookLvcc(page);
    const moveFar = await drag(page);
    await page.waitForTimeout(400);
    await three(page, (t, m) => { const p = m.L.list.find((x) => x.k === 'LVCC_W'); m.goBox(m.pad([...p.world.reduce((b, [x, z]) => [Math.min(b[0], x), Math.min(b[1], z), Math.max(b[2], x), Math.max(b[3], z)], [Infinity, Infinity, -Infinity, -Infinity])], 20), { ms: 0 }); });
    await page.waitForTimeout(900);
    const moveNear = await drag(page);
    say(`끄는 동안${engine === 'chromium' ? ` (CPU ${CPU}배 느리게)` : ''}: LVCC 캠퍼스 초당 ${r1(moveFar.fps)}장(느린 5% ${r1(moveFar.slow)}장) · 한 장 ${r1(moveFar.drawMid)}ms(가장 긴 것 ${r1(moveFar.drawMax)}ms) / 홀 안 초당 ${r1(moveNear.fps)}장(느린 5% ${r1(moveNear.slow)}장) · 한 장 ${r1(moveNear.drawMid)}ms(가장 긴 것 ${r1(moveNear.drawMax)}ms)`);

    // 4. 인터넷을 끊고 다시 연다.
    site.net.up = false;
    const off = await open(page).catch((e) => ({ fail: String(e.message || e).split('\n')[0] }));
    if (off.fail) say(`인터넷을 끊고: 열리지 않았다 (${off.fail})`);
    else {
      await lookLvcc(page);
      const offline = await three(page, (t) => ({ faces: Number(t.node.dataset.faces), labels: Number(t.node.dataset.labels) }));
      if (shots) await page.screenshot({ path: join(shots, `${engine}-390-offline.png`) });
      say(`인터넷을 끊고 다시 열기: 3D 첫 그림 ${off.solid}ms · LVCC 캠퍼스 그린 면 ${offline.faces}(이어져 있을 때 ${online.faces}) · 글자 ${offline.labels}`);
    }
    site.net.up = true;
    await context.close();

    // 5. 넓은 화면(1440 x 900, 마우스) 그림.
    const wide = await phone({ width: 1440, height: 900, touch: false });
    const w = await open(wide.page);
    await lookLvcc(wide.page);
    if (shots) await wide.page.screenshot({ path: join(shots, `${engine}-1440-lvcc.png`) });
    say(`1440 x 900: 3D 첫 그림 ${w.solid}ms${w.pressed ? ' (2D 먼저 뒤 3D를 눌렀다)' : ''}`);
    await wide.context.close();
  } catch (e) { say(`멈춤: ${String(e.message || e).split('\n').slice(0, 2).join(' / ')}`); }
  await browser.close();
  site.close();
  const uniq = [...new Set(errors)].filter((m) => !/net::ERR_|Failed to load resource|access control checks/.test(m));
  say(`콘솔 오류 ${uniq.length}${uniq.length ? `: ${uniq.slice(0, 3).join(' / ').slice(0, 300)}` : ''}`);
}
