// 설정에는 기본 설정만(2026-12-08, 항목 137 · 장부 308) 시험.
// 크롬과 사파리 엔진(WebKit) × 390 · 360px, 밝게. 두 번째로 열 때도 본다.
//   1. 설정에는 기본 설정 줄만 있고 명함 · 모은 일기 · 후기 줄은 없다
//   2. 홈 → 내 명함 → 내려받기 · 명함 고치기가 닿고 그동안 아래 탭은 "홈"
//   3. 일기 탭 → 모은 일기 열기 · 후기가 닿고 그동안 아래 탭은 "일기", 두 사람 일기 파일로 한 장이 나온다
//   4. 처음 연 폰(명함 없음): 홈 "명함 만들기" → 첫 실행 명함 화면(탭 표시 없음)
//   5. 옛 주소 #/card · #/card/show · #/card/edit · #/collect가 그대로 열린다
//   6. 화면에 null · undefined · NaN 글자가 없다(두 번째로 열 때도)
// 쓰는 법: node scripts/browser-settings.mjs <지은 dist 폴더> [--shots=<그림 폴더>] [--card=<명함 json>] [--before]
//   --before: 고치기 전 판(main)을 찍기만 한다(확인은 하지 않는다).
//   --card: 명함 내용을 이 파일로 넣는다(없으면 지어낸 명함). 연락처가 든 명함의 그림은 공개 저장소에 올리지 않는다.
//   Playwright는 playwright-cli(전역)의 것을 쓴다. 다른 곳의 것을 쓰려면 PLAYWRIGHT_CORE=<playwright-core 폴더>.

import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { mkdir, readFile, stat } from 'node:fs/promises';
import { extname, join } from 'node:path';

const need = createRequire(process.env.PLAYWRIGHT_CORE ? `${process.env.PLAYWRIGHT_CORE}/package.json` : '/opt/homebrew/lib/node_modules/@playwright/cli/package.json');
const pw = need(process.env.PLAYWRIGHT_CORE ? '.' : 'playwright-core');
const args = process.argv.slice(2);
const dist = args.find((a) => !a.startsWith('--'));
const opt = (k) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) || '';
const BEFORE = args.includes('--before');
const SHOTS = opt('shots');
if (!dist) { console.error('쓰는 법: node scripts/browser-settings.mjs <지은 dist 폴더> [--shots=폴더] [--card=명함.json] [--before]'); process.exit(2); }
const CARD = opt('card') ? JSON.parse(await readFile(opt('card'), 'utf8')) : { nick: '물개', name: '시험 물개', tag: 'stu', line: '로봇을 보러 간다', github: 'octocat', lang: 'ko' };
if (SHOTS) await mkdir(SHOTS, { recursive: true });

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8', '.gz': 'application/gzip' };
const server = await new Promise((ok, no) => {
  const s = createServer(async (req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const file = join(dist, p);
    try { if (p.includes('..') || !(await stat(file)).isFile()) throw 0; res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' }); res.end(await readFile(file)); } catch { res.writeHead(404); res.end(); }
  });
  s.once('error', no);
  s.listen(0, '127.0.0.1', () => ok(s));
});
const URL0 = `http://127.0.0.1:${server.address().port}/`;

let bad = 0, good = 0;
const ok = (cond, what, more = '') => { if (BEFORE) return; if (cond) good += 1; else bad += 1; console.log(`${cond ? '됨' : '!! 안 됨'} | ${what}${more !== '' ? ` · ${more}` : ''}`); };
const launch = (engine) => (engine === 'chromium' ? pw.chromium.launch({ channel: 'chromium' }).catch(() => pw.chromium.launch({ channel: 'chrome' })) : pw.webkit.launch());

const BROKEN = () => {
  const out = [];
  const re = /(^|[^A-Za-z])(null|undefined|NaN)([^A-Za-z]|$)/;
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) { if (n.parentElement?.closest('script, style')) continue; if (re.test(n.nodeValue)) out.push(n.nodeValue.trim().slice(0, 40)); }
  for (const node of document.body.querySelectorAll('[aria-label], [href]')) for (const a of ['aria-label', 'href']) { const v = node.getAttribute(a); if (v && re.test(v)) out.push(`${a}=${v.slice(0, 40)}`); }
  return out;
};
const DIARY = (who) => [
  { id: `${who}-1`, date: '2027-01-06', exId: '', company: '물개 로봇', booth: '', saw: `${who}: 물건을 집어 옮기는 팔을 봤다 (시험 글)`, felt: '', for: ['stu'], sent: null },
  { id: `${who}-2`, date: '2027-01-07', exId: '', company: '배터리 회사', booth: '', saw: `${who}: 데모 영상만 있었다 (시험 글)`, felt: '', for: ['dev'], sent: null },
];

for (const engine of ['chromium', 'webkit']) {
  const browser = await launch(engine);
  const ko = engine === 'chromium' ? '크롬' : '사파리';
  for (const width of [390, 360]) {
    const W = `${ko} ${width}`;
    const ctx = await browser.newContext({ viewport: { width, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: engine === 'chromium', locale: 'ko-KR', timezoneId: 'America/Los_Angeles', colorScheme: 'light' });
    const page = await ctx.newPage();
    page.setDefaultTimeout(BEFORE ? 2500 : 30000);
    const act = (p) => (BEFORE ? p.catch(() => {}) : p);
    const errors = [];
    // 웹킷은 페이지가 바뀌는 순간 끊긴 fetch를 "…due to access control checks."로 알린다. 그 오류만 거르고 나머지는 실패로 둔다.
    page.on('pageerror', (e) => { if (engine === 'webkit' && /due to access control checks\.?$/.test(e.message)) return; errors.push(e.message.slice(0, 120)); });
    const tab = () => page.evaluate(() => ({ tab: document.body.dataset.tab, current: document.querySelector('.tabs a[aria-current="page"]')?.dataset.tab || '', hash: location.hash }));
    const go = async (hash, wait = 900) => { await page.goto(URL0 + hash); await page.waitForTimeout(wait); };
    const shot = async (name) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, `${name}-${ko}-${width}.png`), fullPage: true }); };
    const labels = () => page.locator('#view .setrow b').allTextContents();
    const broken = async (where) => { const a = await page.evaluate(BROKEN); await page.reload(); await page.waitForTimeout(900); const b = await page.evaluate(BROKEN); ok(!a.length && !b.length, `${W} ${where}: null · undefined · NaN 글자가 없다(두 번째로 열 때도)`, [...a, ...b].join(' / ')); };

    // 4. 처음 연 폰
    await go('#/', 1500);
    await shot('처음홈');
    await page.getByRole('link', { name: '명함 만들기' }).first().click();
    await page.waitForTimeout(900);
    const intro = await tab();
    ok(intro.hash === '#/card' && intro.tab === 'intro' && (await page.getByRole('heading', { name: '명함부터 만든다' }).count()) === 1, `${W} 처음 연 폰: 홈 "명함 만들기" → 첫 실행 명함 화면(탭 표시 없음)`, JSON.stringify(intro));
    await shot('명함만들기');

    // 명함 · 일기를 넣는다
    await page.evaluate(([card, diary]) => { localStorage.setItem('ces2027.profile.v1', JSON.stringify(card)); localStorage.setItem('ces2027.diary.v1', JSON.stringify(diary)); }, [CARD, DIARY('나')]);

    // 1. 설정
    await go('#/settings', 1500);
    const set = await labels();
    await shot('설정');
    const keep = ['알림', '인터넷 없이', '받아 둔 모델', '내보내기', '갈 곳 목록', '이 폰의 내 자료', '자료'];
    const moved = ['명함', '명함 고치기', '명함 내려받기', '모은 일기 열기', '후기'];
    ok(keep.every((k) => set.includes(k)) && !moved.some((k) => set.includes(k)) && (await page.locator('#view .setpanel').count()) === 1, `${W} 설정: 글자 크기 · 화면 색 + 기본 설정 줄만 있다`, set.join(' · '));
    await broken('설정');

    // 2. 홈 → 내 명함 → 내려받기 · 고치기
    await go('#/home', 1200);
    await shot('홈');
    // 고치기 전(main)에는 홈의 내 명함이 화면 가득으로 가므로, 설정에서 들어가던 명함 화면(#/card)을 찍는다.
    if (BEFORE) await go('#/card', 1200); else await page.locator('.glance .setrow', { hasText: '내 명함' }).locator('.rowgo').click();
    await page.waitForTimeout(1200);
    const c1 = await tab();
    const acts = { down: await page.getByRole('button', { name: '내려받기', exact: true }).count(), edit: await page.getByRole('button', { name: '명함 고치기', exact: true }).count() };
    ok(c1.hash === '#/card' && c1.tab === 'home' && c1.current === 'home' && acts.down === 1 && acts.edit === 1, `${W} 홈 → 내 명함: 명함 화면에 내려받기 · 명함 고치기, 아래 탭은 홈`, JSON.stringify({ ...c1, ...acts }));
    await shot('명함');
    await broken('명함');
    await act(page.getByRole('button', { name: '내려받기', exact: true }).click());
    await page.waitForTimeout(800);
    const panel = await page.locator('.pcard .pcard-tools-title', { hasText: '내려받기' }).isVisible().catch(() => false);
    ok(panel && (await tab()).current === 'home', `${W} 내 명함 → 내려받기 판이 열린다(아래 탭 홈)`);
    await shot('명함-내려받기');
    await page.keyboard.press('Escape');
    await page.locator('.pcard-close').first().click().catch(() => {});
    await page.waitForTimeout(500);
    await page.getByRole('button', { name: '명함 고치기', exact: true }).click().catch(() => {});
    await page.waitForTimeout(800);
    const e1 = await tab();
    ok((await page.getByRole('heading', { name: '명함 고치기' }).count()) === 1 && e1.current === 'home', `${W} 내 명함 → 명함 고치기(아래 탭 홈)`, JSON.stringify(e1));

    // 3. 일기 탭 → 모은 일기 · 후기
    await go('#/diary', 1500);
    const dl = await labels();
    await shot('일기');
    // 맨 아래까지 굴린 화면: 마지막 줄이 "일기 쓰기" 단추 · 아래 탭에 가리지 않는다.
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(400);
    if (SHOTS) await page.screenshot({ path: join(SHOTS, `일기-아래-${ko}-${width}.png`) });
    const last = await page.evaluate(() => { const rows = [...document.querySelectorAll('#view .setlist .setrow')]; const r = rows.at(-1)?.getBoundingClientRect(); const dock = document.querySelector('#view .dock')?.getBoundingClientRect(); return { bottom: Math.round(r?.bottom || 0), dock: Math.round(dock?.top || 9999) }; });
    ok(BEFORE || last.bottom <= last.dock, `${W} 일기 탭 맨 아래 줄이 "일기 쓰기" 단추 위에 보인다`, JSON.stringify(last));
    ok(dl.includes('모은 일기 열기') && dl.includes('후기') && dl.indexOf('모은 일기 열기') < dl.indexOf('후기'), `${W} 일기 탭 아래 줄: 듣기 · 대화 붙여넣기 · 모은 일기 열기 · 후기`, dl.join(' · '));
    await page.locator('#view .setrow', { hasText: '후기' }).locator('.rowgo').click().catch(() => {});
    await page.waitForTimeout(600);
    ok(await page.locator('input[name=review-last]').isVisible().catch(() => false), `${W} 일기 탭 → 후기: 마지막 날 칸이 열린다`);
    await page.locator('.pcard-close').first().click().catch(() => {});
    await page.waitForTimeout(500);
    await broken('일기');
    if (BEFORE) await go('#/collect', 1200); else await page.locator('#view .setrow', { hasText: '모은 일기 열기' }).locator('.rowgo').click().catch(() => {});
    await page.waitForTimeout(1200);
    const col = await tab();
    // 두 사람의 일기 파일(앱의 내보내기와 같은 꼴, web/diary.js의 bundle)
    const files = await page.evaluate(async ([a, b]) => {
      const { bundle } = await import('./diary.js');
      return [JSON.stringify(bundle(a.diary, a.card, new Date('2027-01-08T20:00:00Z'))), JSON.stringify(bundle(b.diary, b.card, new Date('2027-01-08T20:00:00Z')))];
    }, [{ diary: DIARY('나'), card: CARD }, { diary: DIARY('팀원'), card: { nick: '팀원', tag: 'dev' } }]);
    await act(page.locator('input[type=file]').setInputFiles(files.map((t, i) => ({ name: `일기${i + 1}.json`, mimeType: 'application/json', buffer: Buffer.from(t) }))));
    await page.waitForTimeout(3000);
    const h2 = await page.locator('.coll-body h2').first().innerText().catch(() => '');
    const sum = await page.locator('.coll-summary').innerText().catch(() => '');
    ok(col.hash === '#/collect' && col.current === 'diary' && !!h2, `${W} 일기 탭 → 모은 일기 열기: 두 사람 파일로 한 장, 아래 탭은 일기`, `${JSON.stringify(col)} · ${sum.slice(0, 50)}`);
    await shot('모은일기');

    // 5. 옛 주소
    const old = [];
    for (const [h, sel] of [['#/card', '.nc-page'], ['#/card/show', '.show-card'], ['#/card/edit', 'form'], ['#/collect', 'input[type=file]']]) {
      await go(h, 1200);
      old.push(`${h} ${(await page.locator(`#view ${sel}`).count()) > 0 && !(await page.locator('#view .failed').count()) ? '열림' : '안 열림'}`);
    }
    ok(old.every((s) => s.endsWith('열림') && !s.endsWith('안 열림')), `${W} 옛 주소 넷이 그대로 열린다`, old.join(' · '));
    ok(!errors.length, `${W} 자바스크립트 오류가 없다`, errors.slice(0, 3).join(' / '));
    await ctx.close();
  }
  await browser.close();
}
server.close();
if (BEFORE) { console.log(`찍음: ${SHOTS}`); process.exit(0); }
console.log(`\n됨 ${good} · 안 됨 ${bad}`);
process.exit(bad ? 1 : 0);
