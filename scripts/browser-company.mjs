// 회사 이름이 드는 기능 시험(2026-12-05, 장부 224): 목록의 "관심 · 다녀옴" 거르기 · 자주 찾는 회사 · 회사 카드의 "보내기"와 비공식 한 줄 · 설정의 "달력으로"(.ics).
// 크롬과 사파리 엔진(WebKit) 둘 다, 390px 폰 크기, 밝게 · 어둡게. 마지막에 인터넷을 끊고 같은 길이 열리는지 본다.
// 쓰는 법: node scripts/browser-company.mjs <지은 dist 폴더> [--shots=폴더]
//   dist는 자료가 든 것(scripts/stamp.mjs까지 돈 것). 이 시험이 그 폴더를 127.0.0.1에서 연다.
//   Playwright는 playwright-cli(전역)의 것을 쓴다. 다른 곳의 것을 쓰려면 PLAYWRIGHT_CORE=<playwright-core 폴더>.

import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { mkdir, readFile, stat } from 'node:fs/promises';
import { extname, join } from 'node:path';

const need = createRequire(process.env.PLAYWRIGHT_CORE ? `${process.env.PLAYWRIGHT_CORE}/package.json` : '/opt/homebrew/lib/node_modules/@playwright/cli/package.json');
const pw = need(process.env.PLAYWRIGHT_CORE ? '.' : 'playwright-core');
const args = process.argv.slice(2);
const dist = args.find((a) => !a.startsWith('--'));
const SHOTS = (args.find((a) => a.startsWith('--shots=')) || '').slice(8);
if (!dist) { console.error('쓰는 법: node scripts/browser-company.mjs <지은 dist 폴더> [--shots=폴더]'); process.exit(2); }
if (SHOTS) await mkdir(SHOTS, { recursive: true });

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8', '.gz': 'application/gzip' };
const server = createServer(async (req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const file = join(dist, p);
  try { if (!(await stat(file)).isFile()) throw 0; res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' }); res.end(await readFile(file)); } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const URL0 = `http://127.0.0.1:${server.address().port}/`;

const ex = JSON.parse(await readFile(join(dist, 'data/exhibitors.json'), 'utf8')).ex;
const byName = new Map(ex.map((r) => [r[1], r]));
const LG = byName.get('LG Electronics');
const WAYMO = byName.get('Waymo');
const ITZAL = byName.get('ITZAL AI');
// 관심 셋: 1/6에 둘(하나는 다녀옴), 날짜 없음 하나.
const INTERESTS = [{ id: LG[0], day: 1, seen: true }, { id: WAYMO[0], day: 1 }, { id: ITZAL[0], day: 0 }];

let bad = 0, good = 0;
const ok = (cond, what, more = '') => { if (cond) good += 1; else bad += 1; console.log(`${cond ? '됨' : '!! 안 됨'} | ${what}${more !== '' ? ` · ${more}` : ''}`); };

async function run(engine, theme, offlineToo) {
  const browser = await (engine === 'chromium' ? pw.chromium.launch({ channel: 'chromium' }).catch(() => pw.chromium.launch({ channel: 'chrome' })) : pw.webkit.launch());
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: engine === 'chromium', acceptDownloads: true, colorScheme: theme });
  if (engine === 'chromium') await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: URL0 });
  // 크롬의 공유 창은 시험에서 열 수 없다. 공유 창이 거절된 폰처럼 두고(NotAllowedError) 복사로 넘어가는지 본다.
  if (engine === 'chromium') await ctx.addInitScript(() => { Object.defineProperty(navigator, 'share', { configurable: true, value: () => Promise.reject(new DOMException('시험', 'NotAllowedError')) }); });
  await ctx.addInitScript(([items, th]) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('ces2027.theme.v1', JSON.stringify(th));
    localStorage.setItem('ces2027.profile.v1', JSON.stringify({ nick: '시험', tag: 'stu', line: '' }));
    localStorage.setItem('ces2027.interests.v1', JSON.stringify(items));
    // 탭 위 띠 · 안내 칸이 그림을 가리지 않게 닫아 둔다.
    localStorage.setItem('ces2027.hometip.v1', JSON.stringify({ closed: true }));
  }, [INTERESTS, theme]);
  const page = await ctx.newPage();
  const tag = `${engine === 'chromium' ? '크롬' : '사파리 엔진'} · ${theme === 'light' ? '밝게' : '어둡게'}`;
  const shot = async (name) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, `${name}-${engine === 'chromium' ? 'chrome' : 'webkit'}-${theme === 'light' ? '밝게' : '어둡게'}.png`) }); };

  async function listPart(label) {
    await page.goto(`${URL0}#/list`);
    await page.locator('.exlist .ex-row').first().waitFor({ timeout: 15000 });
    const chips = await page.locator('.list-filters .chip-go').allInnerTexts();
    const quick = await page.locator('.list-quick .chip-go').allInnerTexts();
    ok(chips.includes('관심 3') && chips.includes('다녀옴 1') && quick.length === 10 && quick[0] === 'Overcut', `${label} · 목록: "관심 3 · 다녀옴 1" 칩과 자주 찾는 회사 10곳`, `${chips.join(' / ')} | ${quick.slice(0, 3).join(' · ')} …`);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth);
    ok(wide <= 390, `${label} · 목록이 390px 밖으로 넘치지 않는다`, `${wide}px`);
    if (label === '켜짐') await shot('99a-회사-목록');
    await page.locator('.list-filters .chip-go', { hasText: '다녀옴 1' }).click();
    await page.waitForFunction(() => document.querySelectorAll('.exlist .ex-row').length === 1);
    const only = await page.evaluate(() => [...document.querySelectorAll('.exlist .ex-row .name')].map((x) => x.textContent));
    const quickHidden = await page.locator('.list-quick').isHidden();
    ok(only.length === 1 && only[0] === 'LG Electronics' && quickHidden, `${label} · "다녀옴"을 누르면 다녀온 회사만 남고 자주 찾는 줄은 숨는다`, `${only.join(', ')} · 자주 찾는 줄 숨음 ${quickHidden}`);
    await page.locator('.list-filters .chip-go', { hasText: '다녀옴 1' }).click();
    await page.locator('.list-filters .chip-go', { hasText: '관심 3' }).click();
    await page.waitForFunction(() => document.querySelectorAll('.exlist .ex-row').length === 3);
    ok(true, `${label} · "관심"을 누르면 관심 3곳만 남는다`);
    if (label === '켜짐') await shot('99b-회사-관심만');
    await page.locator('.list-count button', { hasText: '풀기' }).click();
    await page.locator('.list-quick .chip-go', { hasText: 'ITZAL AI' }).click();
    await page.waitForFunction(() => location.hash.startsWith('#/map/at/'));
    await page.locator('.sheet .card h2', { hasText: 'ITZAL AI' }).waitFor({ timeout: 15000 });
    const src = await page.locator('.sheet .card .card-src').innerText();
    ok(/비공식 앱 · 공식 정보는 CES에서 확인/.test(src) && /2026-11-30/.test(src), `${label} · 자주 찾는 "ITZAL AI"를 누르면 지도 카드가 열리고 맨 아래에 비공식 한 줄`, src);
    const share = page.locator('.sheet .card button', { hasText: '보내기' });
    ok(await share.count() === 1, `${label} · 회사 카드에 "보내기"가 있다`);
    await page.locator('.sheet-grip').click();
    await page.waitForTimeout(400);
    if (label === '켜짐') await shot('99c-회사-카드');
    if (engine === 'chromium') {
      await share.click();
      await page.locator('.sheet .card p[role="status"]', { hasText: '복사했다' }).waitFor({ timeout: 5000 });
      const text = await page.evaluate(() => navigator.clipboard.readText());
      ok(text.startsWith('ITZAL AI\n부스 61247') && /exhid=/.test(text) && /비공식/.test(text), `${label} · "보내기"는 공유 창이 없으면 복사한다(이름 · 부스 · 공식 주소 · 비공식)`, text.split('\n').slice(0, 2).join(' / '));
    }
  }
  async function icsPart(label) {
    await page.goto(`${URL0}#/settings`);
    const btn = page.locator('button', { hasText: '달력으로' });
    await btn.waitFor({ timeout: 10000 });
    if (label === '켜짐') { await btn.scrollIntoViewIfNeeded(); await shot('99d-설정-달력으로'); }
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), btn.click()]);
    const text = await readFile(await dl.path(), 'utf8');
    const n = (text.match(/BEGIN:VEVENT/g) || []).length;
    ok(dl.suggestedFilename().endsWith('.ics') && n === 2 && text.includes('SUMMARY:LG Electronics') && text.includes('SUMMARY:Waymo') && /DTSTART:20270106T18\d{4}Z/.test(text),
      `${label} · 설정 "달력으로": 날짜를 정한 2곳이 일정 둘(1/6 10시부터 · 라스베이거스 시각)인 .ics로 내려온다`, `${dl.suggestedFilename()} · 일정 ${n}`);
  }

  console.log(`\n## ${tag}`);
  await listPart('켜짐');
  await icsPart('켜짐');
  if (offlineToo) {
    // 앱이 다 담길 때까지 기다린 뒤 인터넷을 끊는다.
    await page.goto(`${URL0}#/home`);
    await page.waitForFunction(() => /다 담았다/.test(document.body.innerText), null, { timeout: 60000 });
    await ctx.setOffline(true);
    await listPart('끊김');
    await icsPart('끊김');
    await ctx.setOffline(false);
  }
  await browser.close();
}

try {
  for (const engine of ['chromium', 'webkit']) for (const theme of ['light', 'dark']) await run(engine, theme, theme === 'light' && engine === 'chromium');
} finally { server.close(); }
console.log(`\n됨 ${good} · 안 됨 ${bad}`);
process.exit(bad ? 1 : 0);
