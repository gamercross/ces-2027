// 브라우저 시험(scripts/browser-*.mjs)이 같이 쓰는 틀. 지은 dist를 127.0.0.1에서 열고 크롬과 사파리 엔진(WebKit)에서 차례로 돌린다.
// 쓰는 법: node scripts/browser-<이름>.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<그림 폴더>]
//   dist는 자료가 든 것(전시사 자료 · core.wasm, scripts/stamp.mjs까지 돈 것). Playwright는 playwright-cli(전역)의 것을 쓰고, 다른 곳의 것은 PLAYWRIGHT_CORE=<폴더>.
// WebKit이 이 컴퓨터에 없으면 멈추지 않고 "건너뜀"이라고 말하고 크롬 결과로 끝난다. WebKit만 보라고 했는데(--browser=webkit) 없으면 본 것이 없으니 실패다.
// 실패로 끝나는 것: 검사 하나라도 안 됨 · 시험이 중간에 멈춤 · 검사가 하나도 없음 · 자바스크립트 오류 · 보안 머리글(CSP) 위반.
// t.known(ok, what)은 앱에 남아 있는 것으로 확인한 흠이다: 안 되면 "알려진 것"으로 알리되 실패로 치지 않는다(고쳐지면 check로 바꾼다).
// 그림은 --shots를 줄 때만 남긴다(레포에 저절로 쓰지 않는다). 시험에 나오는 사람 · 주소는 지어낸 것이다.

import { createServer } from 'node:http';
import { mkdir, mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';

const need = createRequire(process.env.PLAYWRIGHT_CORE ? `${process.env.PLAYWRIGHT_CORE}/package.json` : '/opt/homebrew/lib/node_modules/@playwright/cli/package.json');
export const pw = need(process.env.PLAYWRIGHT_CORE ? '.' : 'playwright-core');

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8' };
const ENGINES = { chromium: '크롬', webkit: 'WebKit' };

// WebKit 켜기. 이 컴퓨터에 깔려 있지 않을 때만 null(부르는 쪽이 "건너뜀"이라고 말한다). 깔려 있는데 못 켜는 것은 그대로 오류다.
export const launchWebkit = () => pw.webkit.launch().catch((e) => { if (/Executable doesn't exist/.test(String(e.message))) return null; throw e; });
export const NO_WEBKIT = '이 컴퓨터에 WebKit이 없어 사파리 엔진에서는 보지 않았다';

// 낱말 가운데서 줄이 바뀐 곳(화면 안에서 도는 함수: page.evaluate(SPLIT_WORDS, '.fc-page')). 글자마다 Range 사각형을 재서, 아래 줄로 내려간 글자의 앞이 띄어쓰기가 아니면 센다.
// 칸보다 긴 낱말 하나(긴 영어 이름 · 주소)는 끊기는 것이 맞아서 세지 않는다. 안 보이는 글(sr-only) · 그림 안의 글은 뺀다. n은 본 글 덩이 수다(0이면 아무것도 못 본 것).
export const SPLIT_WORDS = (sel) => {
  const bad = new Set();
  let n = 0;
  const range = document.createRange();
  for (const root of document.querySelectorAll(sel)) {
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const node = walk.currentNode, box = node.parentElement, str = node.nodeValue;
      if (!str.trim() || !box.checkVisibility() || box.closest('.sr-only, svg, canvas')) continue;
      n++;
      let block = box;
      while (getComputedStyle(block).display === 'inline') block = block.parentElement;
      const cs = getComputedStyle(block);
      const room = block.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      let last = null;
      for (let i = 0; i < str.length; i++) {
        range.setStart(node, i); range.setEnd(node, i + 1);
        const q = range.getClientRects()[0];
        if (!q || !q.width) continue;
        if (last && q.top > last.top + last.height / 2 && !/\s/.test(str[i - 1]) && !/\s/.test(str[i])) {
          let a = i, b = i;
          while (a > 0 && !/\s/.test(str[a - 1])) a--;
          while (b < str.length && !/\s/.test(str[b])) b++;
          range.setStart(node, a); range.setEnd(node, b);
          const wide = [...range.getClientRects()].reduce((w, r) => w + r.width, 0);
          if (wide <= room) bad.add(`${str.slice(a, i)}/${str.slice(i, b)}`);
        }
        last = q;
      }
    }
  }
  return { bad: [...bad], n };
};

// WebKit은 쪽을 떠날 때 폰 저장(Cache)을 읽던 일이 끊기면, 앱이 그 실패를 받아 냈어도 「Context is stopped」를 자바스크립트 오류로 알린다. 앱이 없는 빈 쪽에서도 난다.
// 오류를 못 본 척하지 않고 떠나는 때를 바로잡는다: 앱을 연 바로 뒤에 떠나면(goto · reload · close) 화면이 서고 Cache를 읽는 일이 끝날 때까지 기다린다. 이미 다 열린 앱에서는 기다리지 않는다.
// 일부러 붙들어 둔 쪽(받기를 멈춘 시험)은 OPEN_MS가 지나면 그대로 떠난다.
const OPEN_MS = 4000;
const COUNT_CACHE = () => {
  if (!globalThis.caches) return;
  const now = window.__cache = { busy: 0, at: performance.now() };
  for (const [proto, names] of [[CacheStorage.prototype, ['has', 'open', 'match', 'keys', 'delete']], [Cache.prototype, ['match', 'matchAll', 'keys', 'add', 'addAll', 'put', 'delete']]]) for (const name of names) {
    const real = proto[name];
    proto[name] = function (...args) {
      const work = real.apply(this, args), done = () => { now.busy -= 1; now.at = performance.now(); };
      now.busy += 1;
      work.then(done, done);
      return work;
    };
  }
};
const OPENED = async (ms) => {
  const end = performance.now() + ms, view = document.querySelector('#view');
  if (!view || !window.__cache) return;
  // 서비스 워커가 주는 쪽은 담겼는지 한 번 알아본다(offline.checked). 그 일이 Cache를 읽는다.
  const { offline } = navigator.serviceWorker?.controller ? await Promise.race([import(`${location.origin}/offline.js`), new Promise((ok) => setTimeout(ok, ms, {}))]).catch(() => ({})) : {};
  while (performance.now() < end && !(document.readyState === 'complete' && view.querySelector(':scope > :not(.wait)') && offline?.checked !== false && !window.__cache.busy && performance.now() - window.__cache.at > 150)) await new Promise((ok) => setTimeout(ok, 20));
};

// 시험용 서버. net.up = false면 연결을 그냥 끊는다(비행기 모드처럼). net.swap(path, body)로 내용을 바꿔 줄 수 있고, net.cache로 담는 머리글을 바꾸며, net.served에 받은 길이 남는다.
export async function serve(dist) {
  const net = { up: true, served: [], swap: null, cache: 'no-cache' };
  const server = createServer(async (req, res) => {
    if (!net.up) { req.socket.destroy(); return; }
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    try {
      if (path === '/favicon.ico') { res.writeHead(204); res.end(); return; }
      let file = join(dist, path);
      const kind = await stat(file).catch(() => null);
      if (kind?.isDirectory()) file = join(file, 'index.html');
      let body = kind ? await readFile(file) : null;
      if (net.swap) body = await net.swap(path, body);
      if (body == null) { res.writeHead(404); res.end('없다'); return; }
      net.served.push(path);
      res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': net.cache });
      res.end(body);
    } catch { res.writeHead(404); res.end('없다'); }
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  return { net, url: `http://127.0.0.1:${server.address().port}/`, close: () => { server.closeAllConnections?.(); server.close(); } };
}

// prepare(dist)를 주면 그것이 돌려주는 폴더를 연다(시험용으로 고친 사본). 시험이 끝나면 cleanup()을 부른다.
// lasting: true면 폰마다 오래 가는 창(persistent context, 폰의 보통 창과 같다)으로 연다. 따로 말하지 않으면 임시 창(사생활 보호 창과 같다)이다.
// WebKit의 임시 창은 IndexedDB에 사진(Blob)을 못 담으므로, 사진을 담는 시험은 lasting으로 연다. 이때 폰은 한 번에 하나씩 열고 닫는다.
export async function run({ title, timeout = 20000, prepare, lasting = false }, body) {
  const args = process.argv.slice(2);
  const opt = (k) => (args.find((a) => a.startsWith(`--${k}=`)) || '').split('=').slice(1).join('=');
  const dist = resolve(args.find((a) => !a.startsWith('--')) || 'dist');
  const shots = opt('shots') ? resolve(opt('shots')) : '';
  const engines = opt('browser') ? [opt('browser')] : Object.keys(ENGINES);
  await readFile(join(dist, 'version.json')).catch(() => { console.error(`지은 dist가 아니다: ${dist} (scripts/stamp.mjs까지 돈 폴더를 준다)`); process.exit(2); });
  if (shots) await mkdir(shots, { recursive: true });
  const made = prepare ? await prepare(dist) : null;
  const root = made?.dist || dist;
  let failed = 0, seen = 0;

  for (const engine of engines) {
    const label = ENGINES[engine];
    const browser = engine === 'chromium' ? await pw.chromium.launch({ channel: 'chrome' }) : await launchWebkit();
    if (!browser) { console.log(`건너뜀 | ${label} | ${NO_WEBKIT}`); continue; }
    if (lasting) await browser.close(); // 켜지는지만 보았다. 폰마다 제 창을 따로 켠다
    seen += 1;
    const homes = [];
    const site = await serve(root);
    const results = [];
    const errors = [];
    const outside = [];
    const knownBad = [];
    const contexts = [];
    const check = (ok, what) => {
      results.push({ ok: !!ok, what });
      if (!ok) console.log(`안 됨 | ${label} | ${what}`);
      return !!ok;
    };
    const known = (ok, what) => {
      results.push({ ok: true, what });
      if (!ok) { knownBad.push(what); console.log(`  알려진 것 | ${label} | ${what}`); }
      return !!ok;
    };
    // 폰 하나(폰 크기의 창). 손가락만 있는 폰처럼 보려면 hasTouch: true를 준다(그러면 지도의 + · − 단추가 지도 밖 '지도 크기' 줄로 간다).
    // WebKit은 받는 중에 쪽을 떠나면 같은 곳(127.0.0.1)의 파일도 "access control checks" 오류로 알린다. 시험이 쪽을 옮겨서 생기는 것이라 세지 않는다.
    // 자기 오류 듣기를 따로 두는 시험도 t.left로 같은 것을 거른다.
    const left = (m) => engine === 'webkit' && m.includes(new URL(site.url).host) && m.includes('due to access control checks');
    // WebKit은 서비스 워커를 지나는 받기가 끊긴 채 실패하면, 앱이 그 실패를 받아 냈어도(try) 오류 둘로 알린다: 이름이 「FetchEvent.respondWith received an error」 · 「Fetch API cannot load http」다.
    // 시험이 인터넷을 끊어 둔 동안의 이 둘만 세지 않는다. 앱이 받아 내지 못한 실패는 이름이 TypeError라 그대로 센다.
    const cut = (e) => engine === 'webkit' && !site.net.up && /^(FetchEvent\.respondWith received an error|Fetch API cannot load https?)$/.test(e.name);
    // 폰 하나. 자바스크립트 오류 · CSP 위반 · 밖으로 나간 요청을 모두 모은다. 폰마다 저장소가 따로다.
    // 지도는 3D로 먼저 열린다(R82). 2D 지도를 보는 시험이 많아, 따로 말하지 않으면 "2D를 골라 둔 폰"으로 연다(map: '2d' — 사람이 2D 단추를 누른 것과 같은 저장값). 3D로 먼저 열리는 것을 보는 시험은 map: 'auto'.
    // 앱에는 날마다 볼 차례가 들어 있어(R93) 지도에 번호가 선다. 번호와 상관없는 손짓 · 자리만 재는 시험은 route: false — 동선을 비운 폰(사람이 "동선": [] 파일을 넣은 것과 같은 저장값)으로 연다.
    const phone = async ({ width = 390, height = 844, init, initArg, map = '2d', route = true, ...rest } = {}) => {
      const options = { viewport: { width, height }, locale: 'ko-KR', ...rest };
      const home = lasting ? await mkdtemp(join(tmpdir(), 'ces-phone-')) : '';
      if (home) homes.push(home);
      const context = home ? await pw[engine].launchPersistentContext(home, { ...(engine === 'chromium' ? { channel: 'chrome' } : {}), ...options }) : await browser.newContext(options);
      contexts.push(context);
      context.setDefaultTimeout(timeout);
      await context.exposeBinding('__violation', (_, v) => errors.push(`CSP 위반 ${v}`));
      await context.addInitScript(() => document.addEventListener('securitypolicyviolation', (e) => window.__violation(`${e.violatedDirective} ${e.blockedURI}`)));
      if (map === '2d') await context.addInitScript(() => { try { localStorage.setItem('ces2027.mapMode.v1', JSON.stringify('2d')); } catch { /* 빈 쪽에서는 저장소가 없다 */ } });
      if (!route) await context.addInitScript(() => { try { if (localStorage.getItem('ces2027.stops.v1') == null) localStorage.setItem('ces2027.stops.v1', JSON.stringify({ 비움: true })); } catch { /* 빈 쪽에서는 저장소가 없다 */ } });
      if (engine === 'webkit') {
        await context.addInitScript(COUNT_CACHE);
        const opened = (p) => (p.url().startsWith(site.url) ? p.evaluate(OPENED, OPEN_MS).catch(() => {}) : null); // 그 사이 앱이 스스로 다시 열었으면 이미 떠난 것이다
        const careful = (p) => { for (const name of ['goto', 'reload', 'close']) { const real = p[name].bind(p); p[name] = async (...args) => { await opened(p); return real(...args); }; } };
        context.pages().forEach(careful);
        context.on('page', careful);
        const close = context.close.bind(context);
        context.close = async (...args) => { await Promise.all(context.pages().map(opened)); return close(...args); };
      }
      if (init) await context.addInitScript(init, initArg);
      context.on('request', (r) => { const u = r.url(); if (!u.startsWith(site.url) && !/^(data|blob|about):/.test(u)) outside.push(u); });
      // 빈 쪽(about:blank)에서 시험이 넣은 글이 낸 오류는 앱 것이 아니라서 세지 않는다.
      context.on('weberror', (e) => { if (!e.page()?.url().startsWith('about:') && !left(e.error().message) && !cut(e.error())) errors.push(`자바스크립트 오류 ${e.error().message}`); });
      context.on('console', (m) => { if (/Content.Security.Policy|Refused to (load|connect|execute)/i.test(m.text())) errors.push(`CSP 위반 ${m.text()}`); });
      const page = await context.newPage();
      return { context, page };
    };
    // 손가락. touch('touchStart'|'touchMove'|'touchEnd', [[x, y, id], …]). touchEnd에 점을 주면 그 손가락만 뗀다(비우면 모두).
    // 크롬은 CDP의 진짜 터치다. WebKit에는 그 길이 없어 손가락 아래 요소에 포인터 · 터치 이벤트를 만들어 보낸다(움직이지 않고 짧게 떼면 click도).
    const fingers = async (page) => {
      if (engine === 'chromium') {
        const cdp = await page.context().newCDPSession(page);
        await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
        return (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id], i) => ({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, id: id || i + 1, radiusX: 8, radiusY: 8, force: 1 })) });
      }
      // 이벤트를 보낸 뒤 한 장면을 기다린다: 크롬의 진짜 터치처럼, 다음 손짓 전에 화면이 따라와 있게.
      return (type, pts) => page.evaluate(async ([kind, list]) => {
        const down = (window.__fingers ||= new Map());
        const points = list.map(([x, y, id], i) => ({ x, y, id: id || i + 1 }));
        const send = (f, name) => f.target.dispatchEvent(new PointerEvent(name, { pointerId: 100 + f.id, pointerType: 'touch', isPrimary: f.primary, clientX: f.x, clientY: f.y, bubbles: true, cancelable: true, composed: true, button: 0, buttons: name === 'pointerup' ? 0 : 1 }));
        const old = (f, name) => {
          const e = new Event(name, { bubbles: true, cancelable: true });
          const of = (g) => ({ identifier: g.id, clientX: g.x, clientY: g.y, target: g.target });
          Object.defineProperty(e, 'touches', { value: [...down.values()].map(of) });
          Object.defineProperty(e, 'changedTouches', { value: [of(f)] });
          f.target.dispatchEvent(e);
        };
        if (kind === 'touchStart') {
          for (const p of points) {
            if (down.has(p.id)) continue;
            const f = { ...p, target: document.elementFromPoint(p.x, p.y) || document.body, x0: p.x, y0: p.y, at: performance.now(), primary: !down.size, alone: !down.size };
            for (const g of down.values()) g.alone = false;
            down.set(p.id, f);
            send(f, 'pointerdown');
            old(f, 'touchstart');
          }
        } else if (kind === 'touchMove') {
          for (const p of points) { const f = down.get(p.id); if (!f) continue; f.x = p.x; f.y = p.y; send(f, 'pointermove'); old(f, 'touchmove'); }
        } else {
          for (const id of points.length ? points.map((p) => p.id) : [...down.keys()]) {
            const f = down.get(id);
            if (!f) continue;
            send(f, 'pointerup');
            down.delete(id);
            old(f, 'touchend');
            if (f.alone && Math.hypot(f.x - f.x0, f.y - f.y0) < 10 && performance.now() - f.at < 500) f.target.dispatchEvent(new MouseEvent('click', { clientX: f.x, clientY: f.y, bubbles: true, cancelable: true, composed: true }));
          }
        }
        await new Promise((done) => requestAnimationFrame(() => done()));
      }, [type, pts]);
    };
    const t = {
      engine, label, dist: root, url: site.url, net: site.net, browser, check, known, phone, fingers, outside, left,
      info: (what) => console.log(`  사실 | ${label} | ${what}`),
      shot: async (page, name) => { if (shots) await page.screenshot({ path: join(shots, `${engine}-${name}.png`) }); },
      json: async (path) => JSON.parse(await readFile(join(root, path), 'utf8')),
    };
    let stopped = '';
    try { await body(t); } catch (e) { stopped = String(e.message || e).split('\n').slice(0, 3).join(' / ').slice(0, 400); }
    for (const c of contexts) await c.close().catch(() => {});
    await browser.close();
    for (const home of homes) await rm(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
    site.close();
    for (const e of [...new Set(errors)]) console.log(`안 됨 | ${label} | ${e.slice(0, 300)}`);
    if (stopped) console.log(`멈춤 | ${label} | ${stopped}`);
    const bad = results.filter((r) => !r.ok).length + new Set(errors).size + (stopped ? 1 : 0) + (results.length ? 0 : 1);
    console.log(`${title} · ${label}: 검사 ${results.length} · 안 됨 ${bad}${knownBad.length ? ` · 알려진 것 ${knownBad.length}` : ''}${results.length ? '' : ' (검사가 하나도 없다)'}`);
    failed += bad;
  }
  await made?.cleanup?.();
  if (!seen) console.log(`${title}: 본 엔진이 하나도 없다`);
  process.exit(failed || !seen ? 1 : 0);
}
