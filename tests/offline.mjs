// 오프라인 점검: 한 번 온라인으로 연 뒤 네트워크를 끊고(context.setOffline + 시험용 서버가 연결을 끊음) 화면마다 열어 보고 써 본다.
// 화면 · 기능 코드는 건드리지 않는다. 결과는 표(기능 × 됨 · 일부 · 안 됨)로 찍고, 마크다운으로도 남길 수 있다.
//
// 쓰는 법:  node tests/offline.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--out=표.md]
//   dist는 CI의 "짓기"가 만든 것과 같은 꼴이다(scripts/stamp.mjs까지 돌린 것). 자료가 없는 dist면 자료 쪽 시험은 "안 됨"으로 나온다.
//   Playwright는 npm 설치 없이 playwright-cli(전역)의 것을 쓴다. 다른 곳의 것을 쓰려면 PLAYWRIGHT_CORE=<playwright-core 폴더>.
//   브라우저 실행 파일이 Playwright 판과 어긋나면 PW_CHROMIUM=<실행 파일> · PW_WEBKIT=<실행 파일>로 알려 준다.
//   CI(.github/workflows/pages.yml의 "인터넷을 끊고 써 보기")는 playwright-core를 따로 받아 PLAYWRIGHT_CORE로 알려 주고 Chromium으로 돈다.
// 끝낼 때: 예상과 다른 것이 있으면 1, 없으면 0. "예상"은 아래 step()의 expect(기본 '됨')다.
//   알려진 한계(밖의 지도 · 공식 사이트 · 아이폰에 없는 기능)는 expect를 '안 됨' · '일부'로 적어 두어 시험이 실패하지 않는다.

import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, extname } from 'node:path';
import { resum } from '../scripts/sums.mjs';

const args = process.argv.slice(2);
const dist = args.find((a) => !a.startsWith('--')) || 'dist';
const opt = (k, d) => (args.find((a) => a.startsWith(`--${k}=`)) || '').slice(k.length + 3) || d;
const browserName = opt('browser', 'chromium');
const outFile = opt('out', '');
const PORT = Number(opt('port', '47610'));
const ORIGIN = `http://127.0.0.1:${PORT}`;

const need = createRequire(process.env.PLAYWRIGHT_CORE ? `${process.env.PLAYWRIGHT_CORE}/package.json` : '/opt/homebrew/lib/node_modules/@playwright/cli/package.json');
const pw = need(process.env.PLAYWRIGHT_CORE ? '.' : 'playwright-core');

// ---------- 시험용 서버: 끊으면 연결을 그냥 끊는다(비행기 모드처럼) ----------
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8' };
const net = { up: true, served: [], variant: 0, failPrefix: null, failed: [] };
const baseVersion = async () => JSON.parse(await readFile(join(dist, 'version.json'), 'utf8')).v;
const server = createServer(async (req, res) => {
  if (!net.up) { req.socket.destroy(); return; }
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (net.failPrefix && path !== '/sw.js' && path !== '/version.json' && net.failPrefix(path)) { net.failed.push(path); req.socket.destroy(); return; }
  try {
    let file = join(dist, path);
    if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
    let body = await readFile(file);
    // 새 판 흉내: 판 이름만 바꾼다(담는 목록은 그대로). 현장에서 새 판이 올라온 것과 같은 모양이다.
    // version.json의 내용이 바뀌므로 sw.js에 찍힌 그 파일의 지문도 맞춘다(안 맞추면 서비스 워커가 "이 판의 파일이 아니에요"로 보고 담지 않는다).
    if (net.variant && (path === '/sw.js' || path === '/version.json')) {
      const base = await baseVersion(), renamed = (text) => String(text).split(base).join(`${base}-new${net.variant}`);
      body = Buffer.from(path === '/sw.js' ? resum(renamed(body), { 'version.json': renamed(await readFile(join(dist, 'version.json'), 'utf8')) }) : renamed(body));
    }
    net.served.push(path);
    res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' });
    res.end(body);
  } catch { res.writeHead(404); res.end('없다'); }
}).listen(PORT, '127.0.0.1');

// ---------- 결과 모으기 ----------
const rows = [];
let unexpected = 0;
const mark = { '됨': '됨', '일부': '일부', '안 됨': '안 됨', '모름': '모름' };
// run: () => status 또는 { status, note }. 던지면 "안 됨"으로 센다. expect: 예상한 결과(기본 '됨').
async function step(area, item, run, expect = '됨') {
  let status = '안 됨', note = '';
  try {
    const r = await run();
    if (typeof r === 'string') status = r; else if (r === true) status = '됨'; else if (r === false) status = '안 됨'; else if (r) { status = r.status; note = r.note || ''; }
  } catch (e) { status = '안 됨'; note = `오류: ${String(e.message || e).split('\n')[0].slice(0, 140)}`; }
  const same = status === expect;
  if (!same) unexpected += 1;
  rows.push({ area, item, status, note, expect, same });
  console.log(`${same ? ' ' : '!'} ${status.padEnd(4)} | ${area} | ${item}${note ? ` — ${note}` : ''}${same ? '' : `   (예상 ${expect})`}`);
}
const facts = [];
const fact = (what, value) => { facts.push({ what, value }); console.log(`  사실 | ${what}: ${value}`); };

// ---------- 브라우저 ----------
const launchOptions = {};
// Playwright 판과 받아 둔 브라우저 판이 어긋나면 받아 둔 Chrome for Testing을 직접 가리킨다(헤드리스 쉘은 듣기 화면에서 죽어서 쓰지 않는다).
if (browserName === 'chromium') { launchOptions.executablePath = process.env.PW_CHROMIUM || `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1243/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`; launchOptions.args = ['--headless=new']; }
if (browserName === 'webkit' && process.env.PW_WEBKIT) launchOptions.executablePath = process.env.PW_WEBKIT;
// 받아 둔 실행 파일이 없는 곳(CI의 리눅스)에서는 Playwright가 받은 Chromium을 새 헤드리스로 띄운다(channel: 'chromium'). 그것도 없으면 기본으로.
let picked = launchOptions;
let browser = await pw[browserName].launch(picked)
  .catch(() => (browserName === 'chromium' ? pw.chromium.launch(picked = { channel: 'chromium' }) : Promise.reject(new Error('없다'))))
  .catch(() => pw[browserName].launch(picked = {}));
const openLasting = async (options) => { await browser.close(); return pw[browserName].launchPersistentContext(home, { ...picked, ...options }); };
// 폰의 보통 창처럼 오래 가는 창(persistent context)으로 연다: WebKit의 임시 창은 사진(Blob)을 못 담는다. 켜지는 것은 위에서 고른 그 브라우저다.
const home = await mkdtemp(join(tmpdir(), 'ces-phone-'));
let ctx = await openLasting({ viewport: { width: 390, height: 780 }, acceptDownloads: true, permissions: browserName === 'chromium' ? ['geolocation', 'clipboard-read', 'clipboard-write'] : ['geolocation'], geolocation: { latitude: 36.1338, longitude: -115.1577, accuracy: 20 } });
// 복사한 글을 시험이 읽을 수 있게 writeText를 한 겹 싼다(WebKit은 클립보드 읽기를 막아 둔다). 원래 복사도 그대로 부른다.
await ctx.addInitScript(() => {
  try {
    const c = navigator.clipboard, orig = c?.writeText?.bind(c);
    if (c && orig) c.writeText = async (t) => { try { sessionStorage.setItem('__clip', String(t)); } catch { /* 막힌 곳이면 그대로 */ } return orig(t).catch(() => {}); };
  } catch { /* 클립보드가 없는 곳 */ }
  // 책상 Safari(WebKit)에는 파일 공유 창이 있지만 창 없는 시험에서는 고를 사람이 없어 끝나지 않는다.
  // 그래서 여기서는 "공유 창이 없는 폰"으로 두어 내려받기 길을 보고, 공유 창 길은 아래 "일기 파일을 폰의 공유 창으로 건넨다"에서 흉내로 따로 본다.
  try { Object.defineProperty(Navigator.prototype, 'canShare', { value: undefined, configurable: true, writable: true }); } catch { /* 못 바꾸는 곳이면 그대로 */ }
});
let page = await ctx.newPage();
const external = new Set();      // 앱이 스스로 부른 바깥 주소
const failedOffline = new Map(); // 끊은 뒤 못 받은 것 → 어느 화면에서
let where = '처음 열기';
let offlineNow = false;
page.on('request', (r) => { const u = r.url(); if (!u.startsWith(ORIGIN) && !/^(data|blob|about|chrome-error):/.test(u)) external.add(u.slice(0, 120)); });
// 다른 화면으로 떠나면서 브라우저가 스스로 그만둔 받기(ERR_ABORTED)는 못 받은 것이 아니다. 인터넷이 없어 못 받은 것은 다른 이름으로 온다.
page.on('requestfailed', (r) => { if (offlineNow && r.url().startsWith(ORIGIN) && r.failure()?.errorText !== 'net::ERR_ABORTED') if (!r.url().includes('__nope')) failedOffline.set(new URL(r.url()).pathname, where); });
const errors = [];
page.on('pageerror', (e) => errors.push(`${where}: ${String(e.message).slice(0, 120)}`));

const sleep = (ms) => page.waitForTimeout(ms);
const go = async (hash, label = hash) => { where = label; await page.goto('about:blank'); await page.goto(`${ORIGIN}/${hash}`); await sleep(400); };
const view = () => page.evaluate(() => document.querySelector('#view')?.innerText || '');
const failedView = async () => /불러오지 못했/.test(await view());
// 밖으로 나가는 링크 가까이의 한 줄(끊겼을 때만 CSS가 그린다): 카드의 단추 줄 아래, 목록은 맨 위에 한 번. 없으면 'none'.
const netNote = (link) => link.evaluate((a) => {
  const group = a.closest('.actions, .pcard-links, .navbar, .row-actions'), list = a.closest('ul, ol');
  const under = group ? getComputedStyle(group, '::after').content : 'none';
  return under !== 'none' ? under : list ? getComputedStyle(list, '::before').content : 'none';
});
const store = (key) => page.evaluate((k) => { try { return JSON.parse(localStorage.getItem(`ces2027.${k}`)); } catch { return null; } }, key);

// 담아 둘 목록(sw.js의 FILES)을 읽는다.
const swText = await readFile(join(dist, 'sw.js'), 'utf8');
const listed = JSON.parse(`[${swText.match(/const FILES = \[(.*)\];/)[1]}]`);
async function walk(dir, base = '') { const out = []; for (const e of await readdir(join(dir, base), { withFileTypes: true })) { const rel = base ? `${base}/${e.name}` : e.name; if (e.isDirectory()) out.push(...await walk(dir, rel)); else out.push(rel); } return out; }
const allFiles = (await walk(dist)).filter((f) => !f.startsWith('.'));
const notListed = allFiles.filter((f) => f !== 'sw.js' && !listed.includes(f));
let bytesListed = 0;
for (const f of listed) bytesListed += await stat(join(dist, f === './' ? 'index.html' : f)).then((s) => s.size, () => 0);

// ================= 1. 처음 열기(온라인) =================
const t0 = Date.now();
await page.goto(`${ORIGIN}/`);
await page.waitForFunction(() => location.hash === '#/find' && !!document.querySelector('.fc-page'), null, { timeout: 15000 });
const firstShown = Date.now() - t0;
// 서비스 워커가 다 담을 때까지(담는 일이 첫 화면과 다투지 않게 첫 화면 뒤에 건다)
const version = JSON.parse(await readFile(join(dist, 'version.json'), 'utf8')).v;
let cached = 0, cachedAt = null;
for (let i = 0; i < 120; i++) {
  cached = await page.evaluate(async (v) => (await caches.has(`ces2027-${v}`)) ? (await (await caches.open(`ces2027-${v}`)).keys()).length : 0, version);
  if (cached >= listed.length) { cachedAt = Date.now() - t0; break; }
  await sleep(250);
}
fact('담아 둘 파일', `${listed.length}개 · ${(bytesListed / 1048576).toFixed(2)}MB (압축 전)`);
fact('담아 두지 않는 파일', notListed.join(', ') || '없음');
fact('처음 열어 지도 탭이 뜨기까지(이 컴퓨터, 회선 제한 없음)', `${firstShown}ms`);
fact('다 담기기까지(이 컴퓨터, 회선 제한 없음)', cachedAt == null ? `못 담음(${cached}/${listed.length})` : `${cachedAt}ms`);
await step('처음 열기', `서비스 워커가 목록 ${listed.length}개를 모두 담는다(한 번 열었을 뿐, 다른 화면은 안 열었다)`, () => ({ status: cached >= listed.length ? '됨' : '안 됨', note: `${cached}/${listed.length}` }));
await step('처음 열기', '지도 탭 첫 화면 제목 아래 한 줄이 "인터넷 없이도 열려요 · 다 담았다"로 바뀐다', async () => {
  await page.waitForFunction(() => document.querySelector('.fc-saved')?.textContent === '인터넷 없이도 열려요 · 다 담았어요', null, { timeout: 8000 });
  return true;
});
await step('처음 열기', '바깥 주소를 스스로 부르지 않는다(글꼴 · 라이브러리 · 분석)', () => ({ status: external.size === 0 ? '됨' : '안 됨', note: [...external].join(' ') }));
await step('처음 열기', '새로 고침하면 서비스 워커가 화면을 맡는다(controller)', async () => {
  await page.reload();
  // 서비스 워커가 처음 맡으면 앱이 저절로 한 번 더 열린다(index.html 맨 위의 작은 글). 그것까지 끝난 뒤에 끊는다: 도중에 끊으면 받다 만 것이 "못 받은 주소"로 잡힌다.
  await page.evaluate(() => { window.__first = true; }).catch(() => {});
  await page.waitForFunction(() => !window.__first && document.readyState === 'complete' && !!document.querySelector('.fc-page'), null, { timeout: 8000 }).catch(() => {});
  await sleep(500);
  return page.evaluate(() => !!navigator.serviceWorker.controller);
});

// ================= 2. 네트워크를 끊는다 =================
await ctx.setOffline(true);
net.up = false;
offlineNow = true;
await step('끊기', '브라우저가 끊긴 것으로 안다(navigator.onLine=false)와 "인터넷 없음" 띠가 보인다', async () => {
  await sleep(300);
  const r = await page.evaluate(() => ({ on: navigator.onLine, band: !document.getElementById('net').hidden }));
  return r.on === false && r.band;
});
// 서버가 끊긴 것도 확인(이제 주소를 직접 부르면 실패해야 시험이 맞다)
await step('끊기', '시험이 맞는지: 서버로 직접 묻는 것은 실패한다(캐시를 안 거치면 못 받는다)', async () => {
  const ok = await page.evaluate(async () => { try { const r = await fetch('/data/__nope.json?x=' + Date.now(), { cache: 'no-store' }); return r.ok; } catch { return false; } });
  errors.length = 0; // 이 시험이 일부러 낸 실패는 오류로 세지 않는다
  return !ok;
});
// 이 아래는 모두 끊긴 채다(16절에서 잠깐 다시 잇는다).
const someIds = (re, n) => page.evaluate(async ({ src, n }) => { const d = await (await fetch('data/exhibitors.json')).json(); const r = new RegExp(src); return d.ex.filter((x) => (x[7] || []).length && r.test(x[7][0])).slice(0, n).map((x) => x[0]); }, { src: re.source, n });

// ================= 3. 지도 탭 첫 화면: 고른 회사 =================
await step('고른 회사', '앱을 열면(주소만) 지도 탭 첫 화면이다. 고른 회사가 없으면 "갈 회사 고르기" · 찾기 칸 · 전체 목록(이름순 40곳씩) · 홀까지 길 다섯이 보이고, 아래 탭은 지도 · 일정·준비 · 내 기록 · 링크드인 넷이다', async () => {
  await go('', '첫 화면');
  await page.waitForFunction(() => location.hash === '#/find' && !!document.querySelector('.fc-page .fc-choose .fc-item'), null, { timeout: 10000 });
  const r = await page.evaluate(() => ({
    h1: document.querySelector('.fc-page h1')?.textContent,
    input: !!document.querySelector('.fc-input'),
    items: document.querySelectorAll('.fc-choose .fc-item').length,
    gates: document.querySelectorAll('.fc-routes .fc-gate').length,
    tabs: [...document.querySelectorAll('.tabs a')].map((a) => a.textContent.trim()).join(' '),
    cur: document.querySelector('.tabs a[aria-current=page]')?.dataset.tab,
  }));
  const ok = r.h1 === '갈 회사 고르기' && r.input && r.items === 40 && r.gates === 5 && r.tabs === '지도 일정·준비 내 기록 링크드인' && r.cur === 'map';
  return { status: ok ? '됨' : '안 됨', note: `제목 "${r.h1}" · 줄 ${r.items} · 홀까지 길 ${r.gates} · 탭 "${r.tabs}"` };
});
await step('고른 회사', '찾기: 회사 이름(samsung) · 부스 번호(14731) · 한글(삼성)로 찾는다', async () => {
  const count = async (q) => { await page.locator('.fc-input').fill(q); await sleep(600); return page.locator('.fc-choose .fc-item').count(); };
  const a = await count('samsung'), b = await count('14731'), c = await count('삼성');
  await page.locator('.fc-input').fill('');
  await sleep(300);
  return { status: a > 0 && b > 0 && c > 0 ? '됨' : '안 됨', note: `samsung ${a} · 14731 ${b} · 삼성 ${c}` };
});
await step('고른 회사', '☆를 누르면 ★가 되고 폰에 남는다. 맨 위에 "내가 고른 회사 1곳"과 그 홀 묶음(구글맵 길 찾기 단추)이 생긴다', async () => {
  await page.locator('.fc-choose .fc-star').first().click();
  await sleep(300);
  const r = await page.evaluate(() => ({ h1: document.querySelector('.fc-page h1')?.textContent, groups: document.querySelectorAll('.fc-picks .fc-group').length, star: document.querySelector('.fc-choose .fc-star')?.getAttribute('aria-pressed'), route: !!document.querySelector('.fc-picks .fc-group .fc-route-btn, .fc-picks .fc-group .note') }));
  const saved = await store('interests.v1');
  return { status: r.h1 === '내가 고른 회사 1곳' && r.groups === 1 && r.star === 'true' && r.route && saved?.length === 1 ? '됨' : '안 됨', note: `${r.h1} · 묶음 ${r.groups}` };
});
await step('고른 회사', '?pick=<id>,<id>로 열면 그 회사들이 ★로 들어간다. 목록에 없는 id는 빼고 몇 곳을 넣었는지 한 줄로 말한다. 주소에서 pick은 지운다', async () => {
  const ids = [...await someIds(/@LVCC_C$/, 1), ...await someIds(/@VEN_/, 1), ...await someIds(/@LVCC_W$/, 1)];
  await go(`?pick=${ids.join(',')},NOPE0000000000`, '?pick');
  await page.locator('.fc-said').waitFor({ timeout: 10000 });
  const r = await page.evaluate(() => ({ said: document.querySelector('.fc-said').textContent, url: location.search + location.hash, groups: [...document.querySelectorAll('.fc-picks .fc-group')].map((g) => g.getAttribute('aria-label')).join(', ') }));
  const saved = (await store('interests.v1')).map((it) => it.id);
  const ok = ids.length === 3 && ids.every((id) => saved.includes(id)) && saved.length === 4 && /★ 3곳을 넣었어요/.test(r.said) && /목록에 없는 1곳/.test(r.said) && r.url === '#/find';
  return { status: ok ? '됨' : '안 됨', note: `"${r.said}" · 주소 ${r.url} · 묶음 ${r.groups}` };
});
await step('고른 회사', '고른 회사 줄의 글자: 회사 이름 18px 넘게, 부스 번호는 이름보다 크고, 줄은 44px 넘게 눌린다', async () => {
  const r = await page.evaluate(() => {
    const px = (s) => parseFloat(getComputedStyle(document.querySelector(s)).fontSize);
    const go = document.querySelector('.fc-picks .fc-go').getBoundingClientRect();
    const star = document.querySelector('.fc-picks .fc-star').getBoundingClientRect();
    return { name: px('.fc-picks .fc-name'), booth: px('.fc-picks .fc-booth'), hall: px('.fc-picks .fc-hall'), go: Math.round(go.height), star: Math.round(Math.min(star.width, star.height)) };
  });
  const ok = r.name >= 18 && r.booth > r.name && r.hall >= 18 && r.go >= 44 && r.star >= 44;
  return { status: ok ? '됨' : '안 됨', note: `이름 ${r.name}px · 부스 ${r.booth}px · 홀 ${r.hall}px · 줄 높이 ${r.go} · ★ ${r.star}` };
});
await step('고른 회사', '구글맵 길 찾기 단추: 홀 다섯(웨스트 · 노스 · 센트럴 · 사우스 · 베네시안 엑스포)마다 하나씩, 주소는 https://www.google.com/maps/dir/?api=1&destination=<홀 이름, 주소>다', async () => {
  const links = await page.evaluate(() => [...document.querySelectorAll('.fc-route-btn')].map((a) => ({ label: a.getAttribute('aria-label'), href: a.href, blank: a.target === '_blank' })));
  const bad = links.filter((l) => !l.href.startsWith('https://www.google.com/maps/dir/?api=1&destination=') || !/Las Vegas/.test(decodeURIComponent(new URL(l.href).searchParams.get('destination') || '')));
  fact('구글맵 길 찾기 주소', links.map((l) => `${l.label.replace('까지 구글맵으로 길 찾기', '')} → ${decodeURIComponent(new URL(l.href).searchParams.get('destination'))}`).join(' / '));
  return { status: links.length === 5 && !bad.length ? '됨' : '안 됨', note: `단추 ${links.length}개 · 틀린 주소 ${bad.length}` };
});
await step('고른 회사', '끊겼을 때 길 찾기 단추 옆에 "구글맵 오프라인 지도를 미리 받아 두세요" 한 줄이 보인다(구글맵은 밖의 앱이라 우리가 담아 둘 수 없다)', async () => {
  const r = await page.evaluate(() => [...document.querySelectorAll('.fc-offline')].filter((p) => getComputedStyle(p).display !== 'none').map((p) => p.textContent));
  return { status: r.length === 5 && r.every((t) => t === '구글맵 오프라인 지도를 미리 받아 두세요') ? '됨' : '안 됨', note: `${r.length}줄` };
});
await step('고른 회사', '고른 회사 줄을 누르면 그 홀 지도에서 부스 자리가 열리고(회사 카드), "뒤로"는 고른 회사로 돌아온다', async () => {
  await page.locator('.fc-picks .fc-go').first().click();
  await page.locator('.sheet .card h2').waitFor({ timeout: 12000 });
  const at = await page.evaluate(() => ({ hash: decodeURIComponent(location.hash), svg: !!document.querySelector('.map-frame .map'), card: document.querySelector('.sheet .card h2')?.textContent }));
  await page.locator('#back').click();
  await page.waitForFunction(() => location.hash === '#/find' && !!document.querySelector('.fc-picks .fc-group'), null, { timeout: 8000 });
  return { status: /^#\/map\/at\/[^/]+\/[A-Z0-9_]+\|/.test(at.hash) && at.svg && at.card ? '됨' : '안 됨', note: `${at.hash} · ${at.card}` };
});
await step('가기 전 준비', '끊은 채 첫 화면 맨 위 "가기 전 준비 · 24개 남음"을 누르면 준비 쪽(#/prep)이 열려 남은 날과 다음 할 것이 보이고, 체크하면 폰에 남으며, 일정 갈래도 열리고, 뒤로 가면 "23개 남음"으로 보인다', async () => {
  const before = await page.locator('.fc-prep-text').textContent();
  await page.locator('.fc-prep').click();
  await page.locator('.prep-page .prep-item').first().waitFor({ timeout: 8000 });
  await page.locator('.prep-page .prep-row').first().click();
  await sleep(200);
  const count = await page.locator('.prep-count').textContent();
  const dday = (await page.locator('.prep-dday-big').textContent()) || '';
  await page.locator('.prep-tabs .seg[data-tab="sched"]').click();
  await page.locator('.prep-page .prep-fold').first().waitFor({ timeout: 8000 });
  const days = await page.locator('.prep-page .prep-fold').count();
  await page.locator('#back').click();
  await page.waitForFunction(() => location.hash === '#/find' && !!document.querySelector('.fc-prep'), null, { timeout: 8000 });
  const after = await page.locator('.fc-prep-text').textContent();
  const ok = before === '가기 전 준비 · 24개 남음' && count === '24개 가운데 1개 했어요' && after === '가기 전 준비 · 23개 남음' && dday.trim().length > 0 && days >= 4;
  return { status: ok ? '됨' : '안 됨', note: `"${before}" → "${dday}" · "${count}" · 일정 ${days}날 → "${after}"` };
});

// ================= 4. 지도 =================
// 캠퍼스 이름 글자는 고른 회사의 번호 점에 밀려 숨을 수 있다(점이 글자보다 앞선다). 그래서 홀 칩으로 본다.
await step('지도', '고른 회사 화면의 "전체 지도 보기"로 지도(3D가 먼저, 2D를 골랐으면 2D) · 홀 칩(LVCC 넷 · 베네시안)이 열린다. 전체 지도는 뒤로 줄 없이 화면 가득이다', async () => {
  await go('#/find', '전체 지도로');
  await page.locator('.fc-all-map').click();
  await page.locator('.map-frame .map').waitFor({ timeout: 12000 });
  await sleep(600);
  const r = await page.evaluate(() => ({ hash: location.hash, back: !document.getElementById('back').hidden, top: document.querySelector('#view > .page').mapApi.cover().top, chips: [...document.querySelectorAll('.chip-go')].map((b) => b.textContent.trim()) }));
  const want = ['웨스트', '센트럴', '노스', '사우스', '베네시안 A-D'];
  const ok = r.hash === '#/map' && want.every((w) => r.chips.includes(w)) && !r.back && !(await failedView());
  return { status: ok ? '됨' : '안 됨', note: `칩 ${r.chips.length}개 · 뒤로 ${r.back ? '있음' : '없음'} · 지도 위 가림 ${r.top}px(인터넷 없음 줄 포함)` };
});
// 지금 지도의 크기(1m가 몇 px인가). 3D로 열렸든 2D로 열렸든 같은 값으로 잰다.
const zoomOf = () => page.evaluate(() => document.querySelector('#view > .page')?.mapApi?.camera?.().k ?? null);
await step('지도', '확대 · 축소 단추로 크기가 바뀐다', async () => {
  const a = await zoomOf();
  await page.evaluate(() => document.querySelector('.mapx button[aria-label="크게"]').click()); await sleep(700);
  const b = await zoomOf();
  await page.evaluate(() => document.querySelector('.mapx button[aria-label="작게"]').click()); await sleep(700);
  const c = await zoomOf();
  return { status: a && b > a * 1.05 && c < b * 0.95 ? '됨' : '안 됨', note: `1m = ${a?.toFixed(3)} → ${b?.toFixed(3)} → ${c?.toFixed(3)}px` };
});
await step('지도', '홀 칩(노스)을 누르면 그 홀로 간다', async () => {
  const a = await zoomOf();
  await page.getByRole('button', { name: '노스', exact: true }).click(); await sleep(1100);
  const b = await zoomOf();
  return { status: a && b > a * 1.05 ? '됨' : '안 됨', note: `1m = ${a?.toFixed(3)} → ${b?.toFixed(3)}px` };
});
await step('지도', '지도 안 찾기: 회사 이름을 적으면 결과가 나오고, 누르면 그 부스로 가고 회사 카드(이름 · 부스 · 고르기)가 올라온다', async () => {
  await page.locator('.find-field input').fill('samsung');
  await page.locator('.results .result').first().waitFor({ timeout: 8000 });
  await sleep(400);
  await page.locator('.results .result').first().click();
  await page.locator('.sheet .card h2').waitFor({ timeout: 8000 });
  await sleep(500);
  const t = await page.locator('.sheet').innerText();
  return { status: /고르기|고름/.test(t) ? '됨' : '안 됨', note: t.replace(/\n+/g, ' · ').slice(0, 90) };
});
await page.locator('.find-field input').fill('').catch(() => {});
await step('지도', '회사 카드의 "☆ 고르기"를 누르면 고른 회사에 더해진다', async () => {
  const have = new Set(((await store('interests.v1')) || []).map((it) => it.id));
  const id = (await someIds(/@LVCC_N$/, 20)).find((x) => !have.has(x));
  const before = (await store('interests.v1'))?.length || 0;
  await go('#/map/at/' + encodeURIComponent(id), '지도 카드');
  await page.locator('.sheet .card h2').waitFor({ timeout: 12000 });
  await page.getByRole('button', { name: '☆ 고르기' }).click();
  await sleep(400);
  const after = (await store('interests.v1'))?.length || 0;
  return { status: after === before + 1 ? '됨' : '안 됨', note: `${before} → ${after}` };
});
await step('지도', '길 안내: 내 위치(GPS)를 잡으면 선 · 남은 거리 · 걷는 시간이 나온다(GPS는 폰 안에서 잡힌다)', async () => {
  await page.getByRole('button', { name: '길 안내 시작' }).click();
  await page.waitForFunction(() => /걸어서/.test(document.querySelector('.navbar')?.innerText || ''), null, { timeout: 15000 });
  const t = await page.locator('.navbar').innerText();
  return { status: /\d+m|km/.test(t) && /걸어서 \d+분/.test(t) ? '됨' : '일부', note: t.replace(/\n/g, ' · ').slice(0, 80) };
});
await page.getByRole('button', { name: '끝내기' }).click().catch(() => {});
await step('지도', '지도는 3D로 먼저 열린다(지도 화면에서 불러오는 조각 map3d.js, R82). "2D" 단추로 2D가 되고 "3D" 단추로 돌아온다', async () => {
  await go('#/map', '지도 3D');
  await page.locator('.map-frame canvas.map').waitFor({ timeout: 12000 });
  const drawn = await page.evaluate(() => Number(document.querySelector('.map-frame canvas.map').dataset.faces));
  await page.getByRole('button', { name: '2D 지도로 보기' }).click();
  await page.locator('.map-frame svg.map').waitFor({ timeout: 10000 });
  await page.getByRole('button', { name: '3D 지도로 보기' }).click();
  await page.locator('.map-frame canvas.map').waitFor({ timeout: 10000 });
  return { status: drawn > 100 ? '됨' : '안 됨', note: `그린 면 ${drawn}` };
});
await step('지도', '지도 위의 내 위치 · 부스 번호로 맞추기', async () => {
  await go('#/map', '지도 내 위치');
  await page.locator('.map-frame .map').waitFor();
  await page.evaluate(() => document.querySelector('#view > .page').mapApi.menu('full')); await sleep(500);
  const fit = page.locator('form.inline:not(.nav-form)', { has: page.locator('input[placeholder^="가까운 부스 번호"]') });
  await fit.locator('input').fill('14731');
  await fit.getByRole('button', { name: '맞추기' }).click();
  await sleep(500);
  return !!(await store('where.v1'));
});

// ================= 5. 명함 =================
await step('명함', '명함 탭: 명함이 없으면 "명함부터 만들어요" 칸이 열린다. 글자 크기는 명함 화면 구석에만 남는다', async () => {
  await page.evaluate(() => { location.hash = '#/card'; });
  await page.locator('form.nc-form').waitFor({ timeout: 8000 });
  return /명함부터 만들어요/.test(await view());
});
await step('명함', '별명 · 나 · 깃허브 · 전화를 적고 "명함 만들기" → 명함과 QR이 폰 안에서 그려진다. 명함은 이 폰에 남는다', async () => {
  await page.getByLabel('별명').fill('시험');
  await page.getByRole('radio', { name: '학생' }).check({ force: true });
  await page.getByText('더 적기').click().catch(() => {});
  await page.getByLabel('깃허브', { exact: true }).fill('https://github.com/octocat');
  await page.getByLabel('전화', { exact: true }).fill('+82 10-1234-5678');
  await page.getByRole('button', { name: '명함 만들기' }).click();
  await page.locator('.nc-page .nc-qr').waitFor({ state: 'attached', timeout: 8000 });
  const face = await page.evaluate(() => [...document.querySelectorAll('.nc-page .nc-face')].map((n) => n.textContent).join(' '));
  const p = await store('profile.v1');
  const size = await page.locator('.nc-text [data-text-pick]').count();
  return { status: /시험/.test(face) && /octocat/.test(face) && p?.nick === '시험' && size > 0 ? '됨' : '일부', note: `${face.slice(0, 60)} · 글자 크기 단추 ${size}` };
});
await step('명함', '전화번호는 한국어판에만 들어가요(영어판 화면 · QR · 연락처 파일에는 없다)', async () => {
  const { edition, encodeCard } = await import('../web/cardcode.js');
  const p = await store('profile.v1');
  const ko = edition(p, 'ko'), en = edition(p, 'en');
  const qrKo = encodeCard(ko).code, qrEn = encodeCard(en).code;
  return { status: ko.phone && !en.phone && qrKo !== qrEn ? '됨' : '안 됨', note: `한국어판 ${ko.phone ? '있음' : '없음'} · 영어판 ${en.phone ? '있음' : '없음'}` };
});
await step('명함', '끊은 채 화면 가득 보여 주고 뒤집는다 · "QR만 크게"', async () => {
  await go('#/card/show', '명함 보여 주기');
  await page.locator('.show-card').click();
  await page.locator('.show-card .nc-back .nc-qr').waitFor({ timeout: 8000 });
  await page.locator('.nc-btn-on').click();
  return page.locator('.show-qr svg').isVisible();
});
await step('명함', '끊은 채 그림 · 인쇄용 PDF · 연락처 파일이 이 폰 안에서 만들어진다', async () => {
  await go('#/card', '명함 내려받기');
  await page.getByRole('button', { name: '내려받기' }).click();
  await page.waitForFunction(() => { const b = [...document.querySelectorAll('.pcard .pick')]; return b.length === 5 && b.every((x) => !x.disabled); }, null, { timeout: 20000 });
  return true;
});
await step('명함', '끊은 채 받은 명함 주소(#card=…)를 열면 같은 명함이 보이고 폰에 남는다', async () => {
  const { encodeCard } = await import('../web/cardcode.js');
  await go(`#card=${encodeCard({ nick: '물개', tag: 'stu', github: 'octocat' }).code}`, '받은 명함');
  await page.locator('.nc-got').waitFor({ timeout: 8000 });
  const people = await store('people.v1');
  return /물개 님의 명함/.test(await view()) && people?.some((p) => p.nick === '물개');
});

// ================= 5-2. 내 기록 =================
// 시험에 적는 글은 모두 지어낸 것이다.
const recToday = await page.evaluate(() => { const d = new Date(); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; });
const idbPhotos = () => page.evaluate(() => new Promise((resolve) => { const req = indexedDB.open('ces2027'); req.onsuccess = () => { const db = req.result; if (!db.objectStoreNames.contains('photo')) { db.close(); resolve(0); return; } const c = db.transaction('photo').objectStore('photo').count(); c.onsuccess = () => { db.close(); resolve(c.result); }; }; req.onerror = () => resolve(-1); }));
const recList = () => page.locator('.record-page').waitFor({ timeout: 8000 });
// WebKit의 임시 창(사생활 보호 창)은 IndexedDB에 사진(Blob)을 못 담는다. 이 시험은 오래 가는 창이라 담지만, 그래도 못 담는 곳에서는 "까닭을 말한다"만 보고 사진 없이 이어 간다. 아이폰의 보통 창은 담는다.
const canPhoto = await page.evaluate(() => new Promise((resolve) => { const req = indexedDB.open('ces-probe', 1); req.onupgradeneeded = () => req.result.createObjectStore('b'); req.onsuccess = () => { const db = req.result; try { const tx = db.transaction('b', 'readwrite'); tx.objectStore('b').put(new Blob(['x']), 1); tx.oncomplete = () => { db.close(); resolve(true); }; tx.onerror = tx.onabort = () => { db.close(); resolve(false); }; } catch { db.close(); resolve(false); } }; req.onerror = () => resolve(false); }));
fact('이 시험 브라우저가 사진(Blob)을 폰 저장소에 담는가', canPhoto ? '담는다' : '못 담는다');
await step('내 기록', '끊은 채 아래 탭 한 번으로 "내 기록"에 들어간다', async () => {
  await go('#/find', '내 기록 탭');
  await page.locator('.tabs a[data-tab="record"]').click();
  await recList();
  const r = await page.evaluate(() => ({ hash: location.hash, h1: document.querySelector('#view h1')?.textContent, cur: document.querySelector('.tabs a[aria-current=page]')?.dataset.tab, back: !document.getElementById('back').hidden }));
  return { status: r.hash === '#/record' && r.h1 === '내 기록' && r.cur === 'record' && !r.back ? '됨' : '안 됨', note: `${r.hash} · ${r.h1}` };
});
// 맨 위의 쓰는 칸(R114): 탭을 열면 바로 적고, 남기면 화면을 옮기지 않고 아래 목록에 선다. 배운 것 · 영어 말은 「더 적기」 안에 있다.
const quick = page.locator('.record-page .quick-form');
await step('내 기록', '끊은 채 맨 위 칸에 사진 · 본 것 · 배운 것 · 영어 말을 적어 남기면 화면을 옮기지 않고 오늘 날짜로 목록에 서고 폰에 남는다(사진은 줄여 IndexedDB에)', async () => {
  await quick.locator('input[type="file"]').setInputFiles(join(dist, 'icon/icon-512.png'));
  await quick.locator('.photo-pick.filled').waitFor({ timeout: 8000 });
  await quick.getByLabel('본 것').fill('시험 로봇 팔');
  await quick.locator('.record-add summary').click();
  await quick.getByLabel('배운 것').fill('시험으로 배운 한 줄');
  await quick.getByLabel('영어 말').fill('How does it work? (어떻게 움직이나요)');
  // 사진을 다시 고르고 줄이기가 끝나기를 기다리지 않고 바로 남긴다: 그래도 새 사진이 든다
  await quick.getByRole('button', { name: '사진 빼기' }).click();
  await page.evaluate(() => { const real = window.createImageBitmap.bind(window); window.createImageBitmap = (...a) => new Promise((done) => setTimeout(done, 700)).then(() => real(...a)); });
  await quick.locator('input[type="file"]').setInputFiles(join(dist, 'icon/icon-512.png'));
  await quick.getByRole('button', { name: '폰에 남기기' }).click();
  let told = true;
  if (!canPhoto) {
    await page.waitForFunction(() => /사진을 이 폰에 담지 못했어요/.test(document.querySelector('.quick-form .error')?.textContent || ''), null, { timeout: 8000 });
    told = !((await store('diary.v1')) || []).length;
    await quick.getByRole('button', { name: '사진 빼기' }).click();
    await quick.getByRole('button', { name: '폰에 남기기' }).click();
  }
  await page.locator('.record-page .stop-open', { hasText: '시험 로봇 팔' }).waitFor({ timeout: 8000 });
  await page.waitForFunction(() => document.querySelector('.quick-form textarea[name="saw"]')?.value === '', null, { timeout: 8000 });
  const stayed = await page.evaluate(() => location.hash === '#/record' && !document.querySelector('.quick-form .photo-pick.filled'));
  const list = (await store('diary.v1')) || [];
  const e = list.find((x) => x.saw === '시험 로봇 팔');
  const photos = await idbPhotos();
  const shown = /시험 로봇 팔/.test(await view()) && /시험으로 배운 한 줄/.test(await view());
  const ok = stayed && list.length === 1 && e?.date === recToday && e.learned === '시험으로 배운 한 줄' && e.phrase.startsWith('How does it work?') && (canPhoto ? e.photo?.bytes > 0 && photos === 1 : !e.photo && told) && shown;
  return { status: ok ? '됨' : '안 됨', note: `기록 ${list.length} · 날짜 ${e?.date} · 사진 ${photos}장` };
});
await step('내 기록', '아무것도 안 적고 "폰에 남기기"를 누르면 까닭을 말하고 남기지 않는다. 적던 글은 새로 열어도 돌아온다', async () => {
  await quick.getByRole('button', { name: '폰에 남기기' }).click();
  const said = await quick.locator('.error').textContent();
  await quick.locator('.record-add summary').click();
  await quick.getByLabel('배운 것').fill('적다 만 글');
  // 같은 글이 「기록 쓰기」 화면(지도의 카드가 여는 화면)에서도 이어진다
  await go('#/record/new', '적다 만 글');
  await page.locator('form.diary-form').waitFor({ timeout: 8000 });
  const back = await page.getByLabel('배운 것').inputValue();
  await page.getByRole('button', { name: '그만두기' }).click();
  await sleep(700); // 쓰던 것이 있으면 두 번 눌러야 버린다. 0.6초 안의 둘째 누름은 치지 않는다
  await page.getByRole('button', { name: '쓰던 것 버리기' }).click();
  await recList();
  const n = (await store('diary.v1')).length;
  return { status: said === '사진을 넣거나 한 칸은 적어 주세요.' && back === '적다 만 글' && n === 1 ? '됨' : '안 됨', note: `"${said}" · "${back}" · 기록 ${n}` };
});
await step('내 기록', '"내 미래에 뭐가 달라지나" 하루 한 줄은 적는 대로 폰에 남고, 끊은 채 새로 열어도 있다', async () => {
  // 하루 한 줄은 맨 아래 「더 보기」 안에 있다(R114)
  const mine = page.locator('.record-page textarea[aria-labelledby="record-future-h"]');
  await page.locator('#record-more > summary').click();
  await mine.fill('시험: 만드는 순서가 바뀐다');
  await page.locator('.record-page h1').click();
  await go('#/record', '하루 한 줄');
  await recList();
  await page.locator('#record-more > summary').click();
  const v = await mine.inputValue();
  const saved = (await store('future.v1'))?.[recToday];
  return { status: v === '시험: 만드는 순서가 바뀐다' && saved === v ? '됨' : '안 됨', note: v };
});
await step('내 기록', '기록을 눌러 고치면 고친 것이 남고, 옛 일기의 다른 칸(회사 · 느낀 점)은 그대로다', async () => {
  await page.evaluate(() => { const list = JSON.parse(localStorage.getItem('ces2027.diary.v1')); list.push({ id: 'old-rec', date: '2027-01-06', company: '시험 회사', exId: '', booth: '', saw: '옛 본 것', felt: '옛 느낀 점', for: ['stu'], sent: null }); localStorage.setItem('ces2027.diary.v1', JSON.stringify(list)); });
  await go('#/record', '옛 일기 고치기');
  await recList();
  await page.locator('.stop-open', { hasText: '옛 본 것' }).click();
  await page.locator('form.diary-form').waitFor({ timeout: 8000 });
  const kept = await page.locator('.diary-form').innerText();
  await page.getByLabel('배운 것').fill('나중에 더한 줄');
  await page.getByRole('button', { name: '폰에 남기기' }).click();
  await recList();
  const e = (await store('diary.v1')).find((x) => x.id === 'old-rec');
  const ok = /시험 회사/.test(kept) && /옛 느낀 점/.test(kept) && e.learned === '나중에 더한 줄' && e.felt === '옛 느낀 점' && e.company === '시험 회사' && e.date === '2027-01-06' && e.for.join() === 'stu';
  return { status: ok ? '됨' : '안 됨', note: `${e.date} · ${e.learned}` };
});
await step('내 기록', '끊은 채 "파일로 받기": 기록 전부(사진 · 배운 것 · 영어 말 · 하루 한 줄)가 파일 하나에 든다', async () => {
  const take = page.getByRole('button', { name: '파일로 받기' });
  await page.waitForFunction(() => [...document.querySelectorAll('.record-page button')].some((b) => b.textContent === '파일로 받기' && !b.disabled), null, { timeout: 8000 });
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 10000 }), take.click()]);
  const data = JSON.parse(await readFile(await dl.path(), 'utf8'));
  const e = data.entries.find((x) => x.saw === '시험 로봇 팔');
  const ok = data.app === 'ces-2027-diary' && data.v === 1 && data.entries.length === 2 && e?.learned === '시험으로 배운 한 줄' && e.phrase.startsWith('How does it work?') && (canPhoto ? /^data:image\/jpeg;base64,/.test(e?.photo || '') : !e?.photo) && data.future?.[recToday] === '시험: 만드는 순서가 바뀐다' && !JSON.stringify(data).includes('10-1234-5678');
  return { status: ok ? '됨' : '안 됨', note: `${dl.suggestedFilename()} · 기록 ${data.entries.length} · 사진 ${e?.photo ? '있음' : '없음'} · 하루 한 줄 ${Object.keys(data.future || {}).length}` };
});
await step('내 기록', '"이 기록 지우기"는 두 번 눌러야 지우고, 그 기록의 사진도 같이 지운다', async () => {
  await page.locator('.stop-open', { hasText: '시험 로봇 팔' }).click();
  await page.locator('form.diary-form').waitFor({ timeout: 8000 });
  await page.getByRole('button', { name: '이 기록 지우기' }).click();
  const still = (await store('diary.v1')).length;
  await sleep(700); // 0.6초 안의 둘째 누름은 치지 않는다
  await page.getByRole('button', { name: '정말 지우기' }).click();
  await recList();
  const n = (await store('diary.v1')).length, photos = await idbPhotos();
  return { status: still === 2 && n === 1 && photos === 0 ? '됨' : '안 됨', note: `한 번 뒤 ${still} · 두 번 뒤 ${n} · 사진 ${photos}` };
});

// ================= 6. 끊은 채 모든 화면 한 바퀴 =================
const ROUTES = ['#/interpret', '#/find', '#/prep', '#/prep/sched', '#/prep/list', '#/prep/plan', '#/map', '#/record', '#/record/new', '#/card', '#/card/edit', '#/card/show'];
await step('끊은 채 한 바퀴', `화면 ${ROUTES.length}곳을 차례로 열어도 "화면을 불러오지 못했어요"가 없다`, async () => {
  const bad = [];
  for (const h of ROUTES) { await go(h, `한 바퀴 ${h}`); await sleep(600); if (await failedView()) bad.push(h); }
  return { status: bad.length ? '안 됨' : '됨', note: bad.join(' ') };
});
await step('끊은 채 한 바퀴', '뺀 화면의 옛 주소(#/home · #/settings)로 열면 지도 탭 첫 화면, 옛 일기 주소(#/diary)는 내 기록이 열린다', async () => {
  const bad = [];
  for (const h of ['#/home', '#/settings']) { await go(h, `옛 주소 ${h}`); await page.waitForFunction(() => location.hash === '#/find' && !!document.querySelector('.fc-page'), null, { timeout: 8000 }).catch(() => bad.push(h)); }
  await go('#/diary', '옛 주소 #/diary');
  await page.waitForFunction(() => location.hash === '#/record' && !!document.querySelector('.record-page'), null, { timeout: 8000 }).catch(() => bad.push('#/diary'));
  return { status: bad.length ? '안 됨' : '됨', note: bad.join(' ') };
});
await step('끊은 채 한 바퀴', '통역 판은 "클로드 열기" 대신 아이폰 「번역」 → 대화 안내를 보인다', async () => {
  await go('#/interpret', '통역 판');
  await page.locator('.interpret-page').waitFor({ timeout: 8000 });
  const guide = await page.locator('.it-off').isVisible();
  const claude = await page.getByRole('link', { name: '클로드 열기' }).isVisible();
  return { status: guide && !claude ? '됨' : '안 됨', note: `안내 ${guide} · 클로드 열기 ${claude}` };
});
await step('끊은 채 한 바퀴', '화면을 여는 동안 받지 못한 주소가 없다(받아 둔 것만으로 모두 열린다)', async () => {
  const miss = [...failedOffline.entries()].map(([p, w]) => `${p}(${w})`);
  return { status: miss.length ? '일부' : '됨', note: miss.join(' / ') };
});
await step('끊은 채 한 바퀴', '자바스크립트 오류가 없다', () => ({ status: errors.length ? '일부' : '됨', note: errors.slice(0, 3).join(' / ') }));

// ================= 7. 저장 · 자료가 사라질 위험 =================
const storageInfo = await page.evaluate(async () => {
  const est = await navigator.storage?.estimate?.().catch(() => null);
  const persisted = await navigator.storage?.persisted?.().catch(() => null);
  return { usage: est?.usage, quota: est?.quota, persisted };
});
fact('이 브라우저의 저장 한도(quota) · 쓰는 양(usage)', `${storageInfo.quota ? `${(storageInfo.quota / 1048576).toFixed(0)}MB` : '모름'} · ${storageInfo.usage ? `${(storageInfo.usage / 1048576).toFixed(1)}MB` : '모름'}`);
fact('storage.persisted()', String(storageInfo.persisted));
await step('저장', '앱이 "지우지 마라"를 부탁한다(navigator.storage.persist())', async () => {
  const text = (await Promise.all(allFiles.filter((f) => f.endsWith('.js') || f === 'index.html').map((f) => readFile(join(dist, f), 'utf8')))).join('\n');
  const called = /storage\.persist\s*\(/.test(text);
  return { status: called ? '됨' : '안 됨', note: called ? '' : '코드 어디에도 persist() 호출이 없다' };
});
await step('저장', '줄이기 전에 남긴 일기 · 후기는 폰에 그대로 있고, 일기는 "내 기록"에 보인다', async () => {
  const OLD = [{ id: 'old-offline', date: '2027-01-06', company: '시험 회사', saw: '옛 일기', felt: '', for: ['stu'], sent: null }];
  await page.evaluate((o) => { localStorage.setItem('ces2027.diary.v1', JSON.stringify(o)); localStorage.setItem('ces2027.review.v1', JSON.stringify({ closed: '2027-01-12' })); }, OLD);
  for (const h of ['', '#/find', '#/map', '#/card']) { await go(h, `일기 남음 ${h || '첫 화면'}`); await sleep(500); }
  await go('#/record', '옛 일기 보임');
  await page.locator('.record-page').waitFor({ timeout: 8000 });
  const seen = /옛 일기/.test(await view());
  const d = await store('diary.v1'), r = await store('review.v1'), keys = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('ces2027.')));
  fact('localStorage 열쇠', keys.join(', '));
  return { status: seen && d?.[0]?.saw === '옛 일기' && r?.closed === '2027-01-12' && keys.includes('ces2027.profile.v1') && keys.includes('ces2027.interests.v1') ? '됨' : '안 됨' };
});

// ================= 8. 가는 동안 판이 바뀌면 =================
// 온라인으로 돌려 "새 판"을 올린 뒤, 새 판을 받다 끊긴다. 옛 판이 그대로 남아 열려야 한다.
await ctx.setOffline(false);
net.up = true;
offlineNow = false;
await step('밖으로 나가는 링크', '인터넷이 돌아오면 "구글맵 오프라인 지도를 미리 받아 두세요" 줄이 사라진다', async () => {
  await go('#/find', '돌아온 뒤 고른 회사');
  await page.locator('.fc-route-btn').first().waitFor({ timeout: 8000 });
  const n = await page.evaluate(() => [...document.querySelectorAll('.fc-offline')].filter((p) => getComputedStyle(p).display !== 'none').length);
  return { status: n === 0 ? '됨' : '안 됨', note: `보이는 줄 ${n}` };
});
await step('판 바뀜', '새 판을 받는 도중에 끊기면(담는 파일 중 하나가 안 와도) 옛 판이 그대로 열린다(새 판은 통째로 받거나 아예 안 받는다)', async () => {
  await go('#/find', '판 바뀜');
  const before = await page.evaluate(async () => (await (await fetch('version.json')).json()).v);
  net.variant = 1;
  net.failPrefix = (p) => p.startsWith('/data/halls/'); // 새 판 담는 도중 홀 자료가 끊긴다
  const reg = await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update().catch(() => {}); return !!r; });
  await sleep(2500);
  // 끊긴 새 판의 담음은 빈 껍데기로 남을 수 있다(caches.open이 이름을 먼저 만든다). 빈 것은 해가 없다 — 옛 판이 가득 차 있고 새 판은 비어 있으면 "옛 판 그대로"다.
  const sizes = await page.evaluate(async () => { const out = {}; for (const k of (await caches.keys()).filter((n) => n.startsWith('ces2027-'))) out[k] = (await (await caches.open(k)).keys()).length; return out; });
  const keys = Object.keys(sizes);
  const stillOld = sizes[`ces2027-${before}`] >= listed.length && keys.filter((k) => k !== `ces2027-${before}`).every((k) => sizes[k] === 0);
  fact('새 판이 끊긴 뒤 담음 이름과 파일 수', JSON.stringify(sizes));
  // 이제 완전히 끊고 열어 본다
  await ctx.setOffline(true); net.up = false; offlineNow = true;
  await go('#/map', '판 바뀜 뒤 지도');
  await page.locator('.map-frame .map').waitFor({ timeout: 10000 });
  const bandShown = await page.evaluate(() => !document.getElementById('update').hidden);
    fact('끊긴 새 판 때문에 "새 판이 있다" 띠가 뜨나', String(bandShown));
  return { status: stillOld && reg && !bandShown ? '됨' : '안 됨', note: `담긴 판 ${keys.length}개 · 홀 자료 ${net.failed.length}번 끊음` };
});
const cacheSizes = () => page.evaluate(async () => { const out = {}; for (const k of (await caches.keys()).filter((n) => n.startsWith('ces2027-'))) out[k] = (await (await caches.open(k)).keys()).length; return out; });
const pageVersion = () => page.evaluate(async () => (await (await fetch('version.json')).json()).v).catch(() => '');
await step('판 바뀜', '새 판을 끝까지 받아도 "다시 열기"를 누르기 전에는 쓰던 판 그대로다(끊은 채 앱을 새로 열어도). "새 판이 있다" 띠는 다시 뜬다', async () => {
  await ctx.setOffline(false); net.up = true; offlineNow = false; net.failPrefix = null;
  await go('#/find', '판 바뀜 2');
  const before = await pageVersion();
  await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update().catch(() => {}); });
  await page.locator('#update:not([hidden])').waitFor({ timeout: 20000 });
  await ctx.setOffline(true); net.up = false; offlineNow = true;
  await go('#/map', '판 바뀜 뒤 새로 열기');
  await page.locator('.map-frame .map').waitFor({ timeout: 10000 });
  const band = await page.locator('#update:not([hidden])').waitFor({ timeout: 8000 }).then(() => true, () => false);
  const v = await pageVersion();
  const sizes = await cacheSizes();
  const both = sizes[`ces2027-${before}`] >= listed.length && sizes[`ces2027-${before}-new1`] >= listed.length;
  fact('새 판을 받아 둔 채(누르기 전) 담음 이름과 파일 수', JSON.stringify(sizes));
  return { status: v === before && band && both && !(await failedView()) ? '됨' : '안 됨', note: `쓰는 판 ${v} · 띠 ${band}` };
});
await step('판 바뀜', '띠의 "닫기"를 누르면 띠가 사라지고 새로 열어도 안 뜬다. 고른 회사 화면 제목 아래 줄에는 "새 판이 있어요 · 다시 열기"가 남는다', async () => {
  await page.locator('#update-close').click();
  await sleep(300);
  const gone = await page.evaluate(() => document.getElementById('update').hidden);
  await go('#/find', '띠를 닫은 뒤 고른 회사');
  await page.waitForFunction(() => /새 판이 있어요/.test(document.querySelector('.fc-saved')?.innerText || ''), null, { timeout: 8000 });
  const still = await page.evaluate(() => ({ band: !document.getElementById('update').hidden, button: !!document.getElementById('find-reopen') }));
  return { status: gone && !still.band && still.button && (await pageVersion()) !== '' ? '됨' : '안 됨', note: `닫은 뒤 띠 ${still.band ? '보임' : '없음'} · 제목 아래 다시 열기 ${still.button ? '있음' : '없음'}` };
});
await step('판 바뀜', '끊은 채 제목 아래 "다시 열기"를 누르면 그때 새 판으로 열리고, 옛 판은 지워지고, 띠는 없다', async () => {
  await page.locator('#find-reopen').click();
  await sleep(3500);
  const v = await pageVersion();
  const names = Object.keys(await cacheSizes());
  const band = await page.evaluate(() => !document.getElementById('update').hidden);
  return { status: /-new1$/.test(v) && names.length === 1 && /-new1$/.test(names[0]) && !band && !(await failedView()) ? '됨' : '안 됨', note: `판 ${v} · 담음 ${names.length}개` };
});
await step('판 바뀜', '띠를 닫은 뒤에도 더 새 판을 받으면 띠가 다시 뜬다(닫은 것은 그 판에만 듣는다)', async () => {
  await ctx.setOffline(false); net.up = true; offlineNow = false;
  // 한 번 닫아 둔다(지금 판 다음의 판 -new2에 대해). 그 뒤 -new3이 올라오면 다시 떠야 한다.
  net.variant = 2;
  await go('#/find', '더 새 판');
  await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update().catch(() => {}); });
  await page.locator('#update:not([hidden])').waitFor({ timeout: 20000 });
  await page.locator('#update-close').click();
  net.variant = 3;
  await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update().catch(() => {}); });
  const again = await page.locator('#update:not([hidden])').waitFor({ timeout: 20000 }).then(() => true, () => false);
  const v = await pageVersion();
  await page.locator('#update-go').click();
  await sleep(3500);
  const now = await pageVersion();
  await ctx.setOffline(true); net.up = false; offlineNow = true;
  return { status: again && /-new1$/.test(v) && /-new3$/.test(now) ? '됨' : '안 됨', note: `닫은 뒤 더 새 판에서 띠 ${again ? '다시 뜸' : '안 뜸'} · 누르기 전 ${v} → 누른 뒤 ${now}` };
});
await step('판 바뀜', '새 판으로 바꾼 뒤 끊은 채 화면들이 열린다(고른 회사 · 지도 · 내 기록 · 명함)', async () => {
  const bad = [];
  for (const h of ['#/find', '#/map', '#/record', '#/card']) { await go(h, `새 판 ${h}`); await sleep(500); if (await failedView()) bad.push(h); }
  return { status: bad.length ? '안 됨' : '됨', note: bad.join(' ') };
});


// ================= 9. 처음 담는 도중에 끊기면 =================
// 새 폰처럼 빈 상태로 처음 연다. 담는 도중(홀 자료가 올 때) 연결이 끊긴다 → 서비스 워커는 "전부 아니면 하나도 아니다"로 담는다.
await ctx.close();
await rm(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
browser = await pw[browserName].launch(picked);
ctx = await browser.newContext({ viewport: { width: 390, height: 780 } });
page = await ctx.newPage();
offlineNow = false; net.up = true; net.variant = 0; net.failed.length = 0;
net.failPrefix = (p) => p.startsWith('/data/halls/');
await step('처음 담다 끊김', '담는 도중 연결이 끊기면 아무것도 담기지 않는다(반쯤 담긴 채로 남지 않는다)', async () => {
  where = '처음 담다 끊김';
  await page.goto(`${ORIGIN}/`);
  await sleep(4000);
  const info = await page.evaluate(async () => ({ keys: await caches.keys(), regs: (await navigator.serviceWorker.getRegistrations()).filter((r) => r.active).length }));
  const cachedNow = info.keys.filter((k) => k.startsWith('ces2027-'));
  fact('담다 끊긴 뒤 담음 · 활성 서비스 워커', `${cachedNow.join(',') || '없음'} · ${info.regs}`);
  return { status: info.regs === 0 ? '됨' : '안 됨', note: '서비스 워커가 깔리지 않았다 = 다음에 다시 시도한다' };
});
await step('처음 담다 끊김', '그 상태에서 앱을 열면 제목 아래에 눈에 띄게 "아직 담지 못했어요 · 와이파이에서 다시 열어요"가 보인다', async () => {
  await page.goto(`${ORIGIN}/`);
  await page.waitForFunction(() => document.querySelector('.fc-saved')?.dataset.saved === 'late', null, { timeout: 40000 }).catch(() => {});
  const t = await page.evaluate(() => document.querySelector('.fc-saved')?.textContent || '');
  return { status: t === '아직 담지 못했어요 · 와이파이에서 다시 열어요' ? '됨' : '안 됨', note: t };
});
await step('처음 담다 끊김', '이 상태로 비행기 모드에 들어가 열면 앱이 안 열린다(캐시가 없다)', async () => {
  await ctx.setOffline(true); net.up = false;
  const ok = await page.goto(`${ORIGIN}/`, { timeout: 5000 }).then((r) => !!r && r.ok(), () => false);
  return { status: ok ? '됨' : '안 됨', note: '처음 열 때 한 번은 끊기지 않는 인터넷이 필요하다' };
}, '안 됨');
await step('처음 담다 끊김', '인터넷이 다시 되면, 앱을 다시 열 때 담기를 다시 시도해 끝까지 담는다', async () => {
  await ctx.setOffline(false); net.up = true; net.failPrefix = null;
  await page.goto(`${ORIGIN}/`);
  let n = 0;
  for (let i = 0; i < 40 && n < listed.length; i++) { await sleep(300); n = await page.evaluate(async (v) => (await caches.has(`ces2027-${v}`)) ? (await (await caches.open(`ces2027-${v}`)).keys()).length : 0, version); }
  return { status: n >= listed.length ? '됨' : '안 됨', note: `${n}/${listed.length}` };
});

// 담다 끊긴 채 앱을 열어 둔 사람: 인터넷이 돌아오면 앱을 껐다 켜지 않아도 다시 담고, 제목 아래 줄이 "다 담았어요"로 바뀐다.
await ctx.close();
ctx = await browser.newContext({ viewport: { width: 390, height: 780 } });
page = await ctx.newPage();
net.failPrefix = (p) => p.startsWith('/data/halls/');
await step('처음 담다 끊김', '앱을 열어 둔 채 인터넷이 돌아오면 저절로 다시 담고 "다 담았어요"로 바뀐다', async () => {
  where = '열어 둔 채 다시 담기';
  await page.goto(`${ORIGIN}/`);
  await page.waitForFunction(() => /아직 담지 못했어요/.test(document.querySelector('.fc-saved')?.textContent || ''), null, { timeout: 40000 });
  await ctx.setOffline(true);
  net.failPrefix = null;
  await sleep(300);
  await ctx.setOffline(false);
  await page.waitForFunction(() => document.querySelector('.fc-saved')?.textContent === '인터넷 없이도 열려요 · 다 담았어요', null, { timeout: 15000 });
  return true;
});


await ctx.close(); await browser.close(); server.close();

const count = (s) => rows.filter((r) => r.status === s).length;
console.log(`\n됨 ${count('됨')} · 일부 ${count('일부')} · 안 됨 ${count('안 됨')} · 모름 ${count('모름')} (합 ${rows.length})`);
console.log(unexpected ? `예상과 다른 것 ${unexpected}개` : '예상과 같다');
if (outFile) {
  const md = ['| 영역 | 확인한 것 | 결과 | 덧붙임 |', '|---|---|---|---|', ...rows.map((r) => `| ${r.area} | ${r.item} | ${r.status} | ${r.note.replace(/\|/g, '/')} |`), '', ...facts.map((f) => `- ${f.what}: ${f.value}`)].join('\n');
  await writeFile(outFile, md);
}
process.exit(unexpected ? 1 : 0);
