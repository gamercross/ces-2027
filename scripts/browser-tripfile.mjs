// 일정 탭의 「일정 파일 넣기」를 진짜 브라우저로 본다: 파일을 고르면 그 자리에서 날짜별 일정이 선다. 자료는 지어낸 연습 값이다.
// 쓰는 법: PLAYWRIGHT_CORE=<playwright-core 자리> node scripts/browser-tripfile.mjs dist --browser=chromium
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';

const dist = resolve(process.argv[2] || 'dist');
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain' };
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  try { const body = await readFile(join(dist, path.endsWith('/') ? `${path}index.html` : path)); res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'text/html' }); res.end(body); } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;

let bad = 0; let n = 0;
const check = (ok, what) => { n += 1; if (!ok) bad += 1; console.log(`${ok ? '됨' : '안 됨'} | ${what}`); };
const LIST = JSON.stringify({
  이름: '연습용 일정', 판: '2026-12-01', 떠나는_날: '2027-01-05', 돌아오는_날: '2027-01-12',
  일정: [{ id: 'd0106', 날: '2027-01-06', 제목: '연습 첫날', 한줄: '지어낸 날', 줄: [{ 때: '09:30', 글: '연습 모임', 더: '지어낸 줄' }, { 때: '16:30', 글: '연습 행사' }] }],
});
const file = (text) => ({ name: 'list.json', mimeType: 'application/json', buffer: Buffer.from(text) });

const browser = await chromium.launch();
try {
  const page = await (await browser.newContext({ viewport: { width: 360, height: 740 } })).newPage();
  await page.goto(`${base}#/trip`);
  await page.locator('.trip-file').waitFor();
  check((await page.locator('.trip-file').innerText()) === '일정 파일 넣기' && (await page.locator('.trip-import a[href="#/prep/list"]').count()) === 0, '일정 탭에 「일정 파일 넣기」 단추가 있다(가기 전 준비로 보내지 않는다)');

  await page.locator('.trip-import input[type="file"]').setInputFiles(file('{ 깨진 글'));
  await page.locator('.trip-import .field-error').waitFor();
  check(!!(await page.locator('.trip-import .field-error').innerText()).trim() && (await page.evaluate(() => localStorage.getItem('ces2027.prepList.v1'))) === null, '읽을 수 없는 파일이면 까닭을 알리고 아무것도 적지 않는다');

  await page.context().setOffline(true);
  await page.locator('.trip-import input[type="file"]').setInputFiles(file(LIST));
  await page.getByText('연습 모임').first().waitFor();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('ces2027.prepList.v1'))?.일정?.[0]?.줄?.length);
  check(saved === 2 && new URL(page.url()).hash === '#/trip' && (await page.getByText('연습 행사').count()) >= 1, '인터넷을 끊은 채 파일을 고르면 그 자리에서 1/6 일정 두 줄이 선다(폰에만 남는다)');
  check((await page.locator('.trip-file').innerText()) === '일정 파일 다시 넣기', '넣은 뒤에는 단추가 「일정 파일 다시 넣기」로 바뀐다');
  check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), '360px에서 옆으로 넘치지 않는다');
} finally {
  await browser.close();
  server.close();
}
console.log(`tripfile · 크롬: 검사 ${n} · 안 됨 ${bad}`);
process.exit(bad ? 1 : 0);
