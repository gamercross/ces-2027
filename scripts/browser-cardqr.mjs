// 명함 QR 찍기 시험(12/8, 항목 137): 앱 안 카메라로 남의 명함 QR을 읽어 "만난 사람"에 남긴다. 크롬과 사파리 엔진(WebKit).
// 쓰는 법: node scripts/browser-cardqr.mjs [지은 dist 폴더] [--shots=폴더]
//   이 스크립트가 dist를 127.0.0.1에 연다(scripts/serve-lan.mjs와 같은 규칙, 인터넷 없이). Playwright는 playwright-cli(전역)의 것을 쓴다.
// 크롬: 가짜 카메라(--use-file-for-fake-video-capture)에 QR이 든 영상(y4m)을 물려 진짜로 찍는다. 영상은 web/qr.js로 이 자리에서 만든다.
//   ① 연락처 명함(vCard) ② MECARD ③ 우리 앱 명함(영어판 · 전화 있음) ④ 허락 거절 ⑤ 카메라 없음 ⑥ QR 없는 화면(어둡거나 멀다) — 모두 인터넷을 끊은 채, 한 번 연 뒤 다시 열어(서비스 워커) 본다.
// WebKit: BarcodeDetector가 없어(아이폰 사파리와 같음) jsQR로 읽는다. 카메라는 QR을 그린 캔버스 영상으로 흉내 내고, 누르기 전에는 jsQR을 받지 않는지 본다.
// 그림 길: 카메라 대신 QR 그림을 읽는 길(scan.js makeReader)에 넣는다 — 크롬은 BarcodeDetector와 jsQR 둘 다.
// 사람 · 회사 · 주소는 모두 지어낸 것이다. 화면 오류 · 콘솔 오류(CSP 포함) · 앱 밖으로 나간 요청이 0이어야 한다.

import { createRequire } from 'node:module';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';

const need = createRequire(process.env.PLAYWRIGHT_CORE ? `${process.env.PLAYWRIGHT_CORE}/package.json` : '/opt/homebrew/lib/node_modules/@playwright/cli/package.json');
const pw = need(process.env.PLAYWRIGHT_CORE ? '.' : 'playwright-core');
const args = process.argv.slice(2);
const DIST = resolve(args.find((a) => !a.startsWith('--')) || 'dist');
const SHOTS = (args.find((a) => a.startsWith('--shots=')) || '').slice(8);
const PORT = 47590 + Math.floor(Math.random() * 300);
const URL0 = `http://127.0.0.1:${PORT}/`;
const TMP = join(tmpdir(), `ces-cardqr-${process.pid}`);
await mkdir(TMP, { recursive: true });
if (SHOTS) await mkdir(SHOTS, { recursive: true });

const { qrCells } = await import('../web/qr.js');
const C = await import('../web/cardcode.js');
const { versionFor } = await import('../web/qr.js');

let bad = 0, good = 0;
const ok = (cond, what, more = '') => { if (cond) good += 1; else bad += 1; console.log(`${cond ? '됨' : '!! 안 됨'} | ${what}${more !== '' ? ` · ${more}` : ''}`); };

// QR 하나를 담은 가짜 카메라 영상(y4m, 640x480, 흰 바탕). text가 비면 QR 없는 회색 화면(어두운 곳).
async function y4m(name, text) {
  const W = 640, H = 480, file = join(TMP, `${name}.y4m`);
  const Y = Buffer.alloc(W * H, text ? 235 : 60);
  if (text) {
    let cells;
    try { cells = qrCells(text); } catch { cells = qrCells(text, undefined, 'L'); }
    const n = cells.length, unit = Math.floor(300 / (n + 8)), size = unit * n, x0 = Math.floor((W - size) / 2), y0 = Math.floor((H - size) / 2);
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (cells[r][c]) for (let dy = 0; dy < unit; dy++) Y.fill(16, (y0 + r * unit + dy) * W + x0 + c * unit, (y0 + r * unit + dy) * W + x0 + (c + 1) * unit);
  }
  const UV = Buffer.alloc((W / 2) * (H / 2), 128);
  const frame = Buffer.concat([Buffer.from('FRAME\n'), Y, UV, UV]);
  await writeFile(file, Buffer.concat([Buffer.from(`YUV4MPEG2 W${W} H${H} F10:1 Ip A1:1 C420jpeg\n`), ...Array(5).fill(frame)]));
  return file;
}

// 서버: dist만, 127.0.0.1에서만
const server = spawn(process.execPath, ['scripts/serve-lan.mjs', DIST, String(PORT), '--local'], { stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((res) => server.stdout.on('data', res));

const B = '\x5c';
const VCARD = ['BEGIN:VCARD', 'VERSION:3.0', 'N:Kim;Robo;;;', 'FN:Robo Kim', 'ORG:Fake Robotics', 'TITLE:Head of Sensors', 'TEL:+1 555 0100', 'EMAIL:robo@example.com', 'URL:https://www.linkedin.com/in/robo-kim-sample', 'END:VCARD'].join('\r\n');
const MECARD = `MECARD:N:Park,Lidar;ORG:Fake Optics;TITLE:CTO;EMAIL:lidar@example.com;URL:https://github.com/octocat;NOTE:booth 9999${B};LVCC;;`;
const ME = { nick: '물개', tag: 'stu', nameEn: 'Seal Kim', line: '바다와 로봇을 잇는 사람', lineEn: 'Connecting sea and robots', path: [], linkedin: 'seal-kim-sample', github: 'octocat', discord: '', site: '', mail: 'seal.kim@example.com', phone: '010-0000-0000', lang: 'en' };
const enCard = C.cleanCard(ME);
const ENURL = C.cardUrl(C.encodeCard(C.edition(enCard), versionFor).code);

const PROFILE = { nick: '시험', tag: 'stu', line: '', github: '', discord: '' };
const errorsOf = (page, list, outside) => {
  page.on('pageerror', (e) => list.push(e.message));
  // version.json을 열 때 브라우저가 스스로 찾는 favicon.ico(앱은 쓰지 않음)는 뺀다.
  page.on('console', (m) => { if (m.type() === 'error' && !/\/favicon\.ico$/.test(m.location()?.url || '')) list.push(`${m.text()} ${m.location()?.url || ''}`); });
  page.on('request', (r) => { if (!/^(data|blob|about):/.test(r.url()) && !r.url().startsWith(URL0)) outside.push(r.url()); });
  page.on('response', (r) => { if (r.status() >= 400 && !r.url().endsWith('/favicon.ico')) list.push(`${r.status()} ${r.url()}`); });
};
const people = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('ces2027.people.v1') || '[]'));
const shot = async (page, file) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, `${file}.png`) }); };

// 한 번 온라인으로 열어 서비스 워커에 담고, 인터넷을 끊은 뒤 다시 연다(다시 열기).
async function openOffline(browser, ctxOpt = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: browser.browserType().name() !== 'firefox', hasTouch: true, locale: 'ko-KR', ...ctxOpt });
  const page = await ctx.newPage();
  const errors = [], outside = [];
  errorsOf(page, errors, outside);
  await page.goto(`${URL0}version.json`);
  await page.evaluate((p) => { localStorage.clear(); localStorage.setItem('ces2027.profile.v1', JSON.stringify(p)); localStorage.setItem('ces2027.theme.v1', '"light"'); }, PROFILE);
  await page.goto(`${URL0}#/people`);
  await page.waitForFunction(async () => (await navigator.serviceWorker.getRegistration())?.active && (await caches.keys()).length > 0, null, { timeout: 30000 });
  await page.waitForTimeout(2500);
  await ctx.setOffline(true);
  await page.goto('about:blank');
  await page.goto(`${URL0}#/people/new`);
  await page.locator('h1', { hasText: '남의 명함 받기' }).waitFor({ timeout: 15000 });
  return { ctx, page, errors, outside };
}

async function chromeWith(video, perm = true) {
  const a = ['--use-fake-device-for-media-stream'];
  if (video) a.push(`--use-file-for-fake-video-capture=${video}`);
  const browser = await pw.chromium.launch({ channel: 'chrome', args: a });
  const opt = perm ? { permissions: ['camera'] } : {};
  return { browser, ...(await openOffline(browser, opt)) };
}

const sheetOpen = (page) => page.evaluate(() => !document.querySelector('.scan-sheet').hidden);
const camOff = (page) => page.evaluate(() => !document.querySelector('.scan-sheet video').srcObject);
const reviewValues = (page) => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.pcard-back:not([hidden]) .pcard input, .pcard-back:not([hidden]) .pcard textarea')].map((n) => [n.name, n.value])));

console.log('# 크롬 (가짜 카메라 · 인터넷 끊음)');
{
  // ① vCard: 단추 → 카메라 → 읽으면 닫히고 "읽은 명함" 칸 → 고쳐서 저장
  const s = await chromeWith(await y4m('vcard', VCARD));
  const { page } = s;
  const btn = page.getByRole('button', { name: 'QR 찍기', exact: true });
  ok(await btn.isVisible() && await btn.isEnabled(), '인터넷을 끊고 다시 연 앱(서비스 워커)에서 "QR 찍기" 단추가 보이고 눌린다');
  await shot(page, '1-QR찍기-단추');
  // 카메라 화면을 그림으로 남기려고 읽기를 잠깐 늦춘다.
  await page.evaluate(() => { const D = window.BarcodeDetector; window.BarcodeDetector = class extends D { async detect(s) { if (!window.__go) return []; return super.detect(s); } }; });
  await btn.click();
  await page.locator('.scan-sheet:not([hidden])').waitFor();
  await page.waitForFunction(() => document.querySelector('.scan-sheet video').readyState >= 2, null, { timeout: 10000 });
  await page.waitForTimeout(500);
  const say = await page.locator('.scan-say').innerText();
  ok(await sheetOpen(page) && /네모/.test(say) && await page.getByRole('button', { name: '닫기', exact: true }).isVisible(), '누르면 화면 가득 뒤 카메라와 "닫기"', say);
  await shot(page, '2-카메라');
  await page.evaluate(() => { window.__go = true; });
  await page.locator('.pcard-back:not([hidden]) .pcard-tools-title', { hasText: '읽은 명함' }).waitFor({ timeout: 10000 });
  await page.waitForTimeout(300);
  const v = await reviewValues(page);
  ok(!(await sheetOpen(page)) && await camOff(page), 'QR이 잡히면 카메라가 꺼지고 창이 저절로 닫힌다');
  ok(v.nick === 'Robo Kim' && v.company === 'Fake Robotics' && v.title === 'Head of Sensors' && v.email === 'robo@example.com' && (await page.locator('.pcard .contacts').innerText()).includes('linkedin.com/in/robo-kim-sample'),
    'vCard: 이름 · 회사 · 직함 · 메일 · 링크 칸이 찬다', JSON.stringify(v));
  ok((await page.locator('.pcard').innerText()).includes('넣지 않은 것: 전화') && (await people(page)).length === 0, '전화는 넣지 않았다고 알리고, 저장 전에는 폰에 남지 않는다');
  await shot(page, '3-읽은뒤-칸');
  await page.locator('.pcard textarea[name=note]').fill('라이다 데모 · 채용 물어봄');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await page.locator('.pcard-name').waitFor();
  const got = await people(page);
  ok(got.length === 1 && got[0].nick === 'Robo Kim' && got[0].title === 'Head of Sensors' && got[0].email === 'robo@example.com' && got[0].note === '라이다 데모 · 채용 물어봄' && !JSON.stringify(got).includes('555'),
    '저장하면 이 폰에만 남고(전화 없음) 그 사람 카드가 열린다');
  ok((await page.locator('.pcard').innerText()).includes('Head of Sensors') && (await page.locator('.pcard').innerText()).includes('robo@example.com'), '카드에 직함 · 메일이 보인다');
  await shot(page, '4-저장한-카드');
  ok(s.errors.length === 0, '콘솔 · 화면 오류 0 (CSP 포함)', s.errors.join(' / '));
  ok(s.outside.length === 0, '앱 밖으로 나간 요청 0', s.outside.slice(0, 3).join(' '));
  await s.browser.close();
}
{
  // ② MECARD
  const s = await chromeWith(await y4m('mecard', MECARD));
  await s.page.getByRole('button', { name: 'QR 찍기', exact: true }).click();
  await s.page.locator('.pcard-back:not([hidden]) .pcard-tools-title', { hasText: '읽은 명함' }).waitFor({ timeout: 10000 });
  const v = await reviewValues(s.page);
  ok(v.nick === 'Lidar Park' && v.company === 'Fake Optics' && v.title === 'CTO' && v.email === 'lidar@example.com' && v.note === 'booth 9999;LVCC', 'MECARD도 같은 칸으로', JSON.stringify(v));
  await s.page.getByRole('button', { name: '다시 찍기', exact: true }).click();
  await s.page.locator('.scan-sheet:not([hidden])').waitFor();
  ok(await sheetOpen(s.page), '"다시 찍기"를 누르면 카메라가 다시 열린다');
  await s.page.getByRole('button', { name: '닫기', exact: true }).first().click().catch(() => {});
  ok(s.errors.length === 0 && s.outside.length === 0, 'MECARD: 오류 0 · 밖 요청 0', s.errors.concat(s.outside).slice(0, 3).join(' / '));
  await s.browser.close();
}
{
  // ③ 우리 앱 명함(영어판, 전화 칸이 있어도 영어판 QR에는 없다)
  const s = await chromeWith(await y4m('appcard', ENURL));
  await s.page.getByRole('button', { name: 'QR 찍기', exact: true }).click();
  await s.page.locator('input[name=talk]').waitFor({ timeout: 10000 }).catch(async () => console.log('  (앱 명함) 화면:', await s.page.locator('#view').innerText(), JSON.stringify(await people(s.page))));
  const got = await people(s.page);
  ok(got.length === 1 && got[0].nick === '물개' && got[0].links.some((l) => l.kind === 'card') && C.decodeCard(C.codeIn(got[0].links.find((l) => l.kind === 'card').url))?.phone === '' && !JSON.stringify(got).includes('010-'), '우리 앱 명함 QR: 통째로 남고 "무슨 대화를 했나"가 뜬다 · 영어판이라 전화가 없다', JSON.stringify(got));
  ok(s.errors.length === 0 && s.outside.length === 0, '앱 명함: 오류 0 · 밖 요청 0', s.errors.concat(s.outside).slice(0, 3).join(' / '));
  await s.browser.close();
}
{
  // ④ 허락 거절: 카메라 허락을 주지 않은 크롬
  const s = await chromeWith(await y4m('deny', VCARD), false);
  await s.page.getByRole('button', { name: 'QR 찍기', exact: true }).click();
  await s.page.locator('.scan-sheet.failed').waitFor({ timeout: 10000 });
  const say = await s.page.locator('.scan-say').innerText();
  ok(/거부/.test(say) && /허용/.test(say), '허락 거절: 까닭과 허용하는 법을 말한다', say);
  await shot(s.page, '5-허락-거절');
  await s.page.getByRole('button', { name: '닫기', exact: true }).click();
  ok(!(await sheetOpen(s.page)) && (await people(s.page)).length === 0, '"닫기"로 닫히고 아무것도 남지 않는다');
  ok(s.errors.length === 0, '거절: 오류 0', s.errors.join(' / '));
  await s.browser.close();
}
{
  // ⑤ 카메라 없음 ⑥ QR 없는 화면
  const s = await chromeWith(await y4m('dark', ''));
  await s.page.getByRole('button', { name: 'QR 찍기', exact: true }).click();
  await s.page.waitForFunction(() => /못 읽고 있다/.test(document.querySelector('.scan-say').textContent), null, { timeout: 12000 });
  ok(true, 'QR이 안 보이는 어두운 화면: 7초 뒤 "못 읽고 있다. 밝은 곳에서 QR에 더 가까이."');
  await s.page.keyboard.press('Escape');
  ok(!(await sheetOpen(s.page)) && await camOff(s.page), 'Esc로도 닫히고 카메라가 꺼진다');
  await s.page.evaluate(() => { navigator.mediaDevices.getUserMedia = async () => { const e = new Error('none'); e.name = 'NotFoundError'; throw e; }; });
  await s.page.getByRole('button', { name: 'QR 찍기', exact: true }).click();
  await s.page.locator('.scan-sheet.failed').waitFor();
  ok(/찾지 못/.test(await s.page.locator('.scan-say').innerText()), '카메라가 없는 폰: "쓸 수 있는 카메라를 찾지 못했다"');
  await s.page.getByRole('button', { name: '닫기', exact: true }).click();
  ok(s.errors.length === 0 && s.outside.length === 0, '어두움 · 카메라 없음: 오류 0 · 밖 요청 0', s.errors.concat(s.outside).slice(0, 3).join(' / '));
  await s.browser.close();
}

// 그림 길: 카메라 대신 QR 그림(캔버스)을 읽는 길(scan.js makeReader)에 넣는다. prefer: 'jsqr'이면 BarcodeDetector가 있어도 jsQR로.
const PICS = { vCard: VCARD, MECARD, 링크: 'https://www.linkedin.com/in/robo-kim-sample' };
async function readPictures(page, prefer) {
  return page.evaluate(async ([pics, prefer]) => {
    const { qrCells } = await import('./qr.js');
    const { makeReader } = await import('./scan.js');
    const { readCardText } = await import('./cardread.js');
    const read = await makeReader(window, { prefer });
    const out = {};
    for (const [k, text] of Object.entries(pics)) {
      let cells; try { cells = qrCells(text); } catch { cells = qrCells(text, undefined, 'L'); }
      const n = cells.length, u = 6, q = 4, c = document.createElement('canvas');
      c.width = c.height = (n + 2 * q) * u;
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000';
      for (let r = 0; r < n; r++) for (let x = 0; x < n; x++) if (cells[r][x]) g.fillRect((x + q) * u, (r + q) * u, u, u);
      const got = await read(c);
      const f = readCardText(got || '').fields;
      out[k] = { same: got === text, nick: f.nick, company: f.company, link: f.links[0]?.key || '' };
    }
    return out;
  }, [PICS, prefer]);
}
const picsOk = (r) => r.vCard?.same && r.vCard.company === 'Fake Robotics' && r.MECARD?.same && r.MECARD.nick === 'Lidar Park' && r.링크?.same && r.링크.link === 'linkedin:robo-kim-sample';

// 카메라를 흉내 낸다(WebKit에는 가짜 카메라가 없다): QR을 그린 캔버스의 영상을 getUserMedia 자리에 넣는다.
const fakeCamera = (page, text) => page.evaluate(async (text) => {
  const { qrCells } = await import('./qr.js');
  let cells; try { cells = qrCells(text); } catch { cells = qrCells(text, undefined, 'L'); }
  const n = cells.length, c = document.createElement('canvas'); c.width = 640; c.height = 480;
  const g = c.getContext('2d'), u = Math.floor(400 / (n + 8)), x0 = (640 - u * n) / 2, y0 = (480 - u * n) / 2;
  const draw = () => { g.fillStyle = '#fff'; g.fillRect(0, 0, 640, 480); g.fillStyle = '#000'; for (let r = 0; r < n; r++) for (let x = 0; x < n; x++) if (cells[r][x]) g.fillRect(x0 + x * u, y0 + r * u, u, u); };
  draw(); setInterval(draw, 100);
  // WebKit은 navigator.mediaDevices 쪽에 바로 덮으면 가끔 진짜 카메라를 부른다. 원형(prototype)에 덮는다.
  const cam = c.captureStream(10);
  Object.defineProperty(MediaDevices.prototype, "getUserMedia", { configurable: true, writable: true, value: async () => cam });
}, text);

console.log('\n# 그림 길 (크롬: BarcodeDetector와 jsQR 둘 다)');
{
  const browser = await pw.chromium.launch({ channel: 'chrome' });
  const page = await (await browser.newContext()).newPage();
  await page.goto(`${URL0}version.json`);
  const bd = await readPictures(page), jq = await readPictures(page, 'jsqr');
  ok(picsOk(bd), '크롬 BarcodeDetector: vCard · MECARD · 링크 그림을 읽어 칸으로', JSON.stringify(bd));
  ok(picsOk(jq), '크롬 jsQR: 같은 그림을 jsQR로도 읽는다', JSON.stringify(jq));
  await browser.close();
}

console.log('\n# 사파리 엔진 (WebKit, BarcodeDetector 없음 → jsQR)');
{
  const wk = await pw.webkit.launch().catch(() => null);
  if (!wk) ok(false, 'WebKit을 열지 못했다');
  else {
    // ① 누르기 전에는 jsQR을 받지 않는다(서비스 워커를 막아 화면이 직접 받는 것만 센다).
    {
      const ctx = await wk.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', locale: 'ko-KR' });
      const page = await ctx.newPage();
      const asked = [];
      page.on('request', (r) => asked.push(r.url()));
      await page.goto(`${URL0}version.json`);
      await page.evaluate((p) => { localStorage.clear(); localStorage.setItem('ces2027.profile.v1', JSON.stringify(p)); }, PROFILE);
      await page.goto(`${URL0}#/people/new`);
      await page.locator('h1', { hasText: '남의 명함 받기' }).waitFor();
      await page.waitForTimeout(1500);
      const before = asked.filter((u) => /jsQR\.js/.test(u)).length;
      await fakeCamera(page, MECARD);
      await page.getByRole('button', { name: 'QR 찍기', exact: true }).click();
      await page.locator('.pcard-back:not([hidden]) .pcard-tools-title', { hasText: '읽은 명함' }).waitFor({ timeout: 15000 });
      const after = asked.filter((u) => /jsQR\.js/.test(u)).length;
      ok(before === 0 && after === 1, '"QR 찍기"를 누르기 전에는 jsQR.js를 받지 않고, 누르면 한 번 받는다', `누르기 전 ${before} · 뒤 ${after}`);
      await ctx.close();
    }
    // ② 인터넷을 끊고 다시 연 앱(서비스 워커)에서 카메라 → jsQR → 읽은 명함 칸
    const s = await openOffline(wk);
    const { page } = s;
    ok(await page.getByRole('button', { name: 'QR 찍기', exact: true }).isVisible() && !(await page.locator('.paste input[name=addr]').isVisible()), 'WebKit(아이폰 사파리와 같은 엔진)에서도 "QR 찍기"가 보인다');
    await shot(page, '6-사파리엔진-QR찍기-단추');
    await fakeCamera(page, VCARD);
    await page.getByRole('button', { name: 'QR 찍기', exact: true }).click();
    await page.locator('.pcard-back:not([hidden]) .pcard-tools-title', { hasText: '읽은 명함' }).waitFor({ timeout: 15000 }).catch(async (e) => { console.log('  (WebKit 오프라인) ', JSON.stringify(await page.evaluate(async () => ({ say: document.querySelector('.scan-say').textContent, open: !document.querySelector('.scan-sheet').hidden, jsqr: typeof window.jsQR, w: document.querySelector('.scan-sheet video').videoWidth }))), s.errors.join(' / ')); throw e; });
    let v = await reviewValues(page);
    ok(!(await sheetOpen(page)) && v.nick === 'Robo Kim' && v.company === 'Fake Robotics' && v.title === 'Head of Sensors' && v.email === 'robo@example.com', '인터넷을 끊은 채 jsQR로 vCard를 읽어 칸이 차고 카메라 창은 닫힌다', JSON.stringify(v));
    await page.waitForTimeout(500);
    await shot(page, '7-사파리엔진-읽은뒤-칸');
    await page.getByRole('button', { name: '저장', exact: true }).click();
    await page.locator('.pcard-name').waitFor();
    ok((await people(page)).length === 1, 'WebKit: 저장하면 폰에 남는다');
    await page.getByRole('button', { name: '닫기', exact: true }).first().click();
    // 그림 길: vCard · MECARD · 링크
    ok(picsOk(await readPictures(page)), 'WebKit 그림 길(jsQR): vCard · MECARD · 링크 그림을 읽어 칸으로');
    // 붙여넣기 길도 그대로(MECARD)
    await page.getByRole('button', { name: '주소 붙여넣기', exact: true }).click();
    await page.locator('.paste input[name=addr]').fill(MECARD);
    await page.locator('.paste button[type=submit]').click();
    await page.locator('.pcard-back:not([hidden]) .pcard-tools-title', { hasText: '읽은 명함' }).waitFor();
    v = await reviewValues(page);
    ok(v.nick === 'Lidar Park' && v.title === 'CTO', '붙여넣기 길(MECARD)도 같은 칸', JSON.stringify(v));
    ok(s.errors.length === 0 && s.outside.length === 0, 'WebKit: 오류 0 (CSP 포함) · 밖 요청 0', s.errors.concat(s.outside).slice(0, 3).join(' / '));
    await wk.close();
  }
}

server.kill();
await rm(TMP, { recursive: true, force: true });
console.log(`\n됨 ${good} · 안 됨 ${bad}`);
if (bad) process.exitCode = 1;
