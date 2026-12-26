// 링크드인 탭(#/in)을 진짜 브라우저로 본다: 주소를 적으면 QR이 뜨고, 다시 열어도 남고, 인터넷을 끊어도 뜬다.
// 쓰는 법: PLAYWRIGHT_CORE=<playwright-core 자리> node scripts/browser-linkedin.mjs dist --browser=chromium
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

const browser = await chromium.launch();
try {
  const page = await (await browser.newContext({ viewport: { width: 360, height: 740 } })).newPage();
  await page.goto(`${base}#/find`);
  await page.locator('.tabs a[data-tab="card"]').click();
  await page.locator('form.in-form').waitFor();
  check(await page.locator('.tabs a[data-tab="card"]').innerText() === '링크드인' && new URL(page.url()).hash === '#/in', '아래 탭 「링크드인」을 누르면 주소 적는 칸이 열린다');

  await page.fill('input[name="linkedin"]', 'example.com/nobody');
  await page.locator('form.in-form button[type="submit"]').click();
  check(await page.locator('#in-error').isVisible() && (await page.locator('.in-qr svg').count()) === 0, '링크드인 주소가 아니면 QR을 만들지 않고 까닭을 알린다');

  await page.fill('input[name="linkedin"]', 'www.linkedin.com/in/practice-person?utm=1');
  await page.locator('form.in-form button[type="submit"]').click();
  await page.locator('.in-qr svg').waitFor();
  const box = await page.locator('.in-qr svg').boundingBox();
  const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  check(box.width >= 240 && Math.abs(box.width - box.height) < 1 && fits && (await page.locator('.in-url').innerText()) === 'linkedin.com/in/practice-person', `QR이 360px 화면에 크게 뜨고(${Math.round(box.width)}px) 옆으로 넘치지 않으며 주소가 아래에 보인다`);
  check(await page.evaluate(() => JSON.parse(localStorage.getItem('ces2027.linkedin.v1'))) === 'https://www.linkedin.com/in/practice-person', '주소는 폰에만 남는다(다듬은 주소 하나)');

  await page.context().setOffline(true);
  await page.evaluate(() => { location.hash = '#/find'; });
  await page.locator('.fc-row, .fc-choose-title').first().waitFor();
  await page.locator('.tabs a[data-tab="card"]').click();
  await page.locator('.in-qr svg').waitFor();
  check((await page.locator('form.in-form').count()) === 0, '인터넷을 끊고 다시 들어와도 QR이 바로 뜬다');
  await page.context().setOffline(false);

  await page.locator('.in-edit').click();
  check(await page.inputValue('input[name="linkedin"]') === 'https://www.linkedin.com/in/practice-person', '「주소 고치기」를 누르면 적어 둔 주소가 칸에 들어 있다');

  // 명함으로 가는 단추: 아래 탭에서 명함이 빠져도 적는 화면 · QR 화면 둘 다에서 닿는다.
  const toCard = page.locator('#view a[href="#/card"]');
  const onEdit = await toCard.count();
  await page.locator('form.in-form button[type="submit"]').click();
  await page.locator('.in-qr svg').waitFor();
  const onShow = await toCard.count();
  const tall = onShow ? (await toCard.boundingBox()).height : 0;
  if (onShow) { await toCard.click(); await page.waitForTimeout(500); }
  check(onEdit === 1 && onShow === 1 && tall >= 44 && new URL(page.url()).hash === '#/card', `적는 화면 · QR 화면에 명함으로 가는 단추가 있고 누르면 명함 화면이 열린다 (${onEdit} · ${onShow} · 높이 ${Math.round(tall)}px · ${new URL(page.url()).hash})`);

  // 파일로 받기: 이 주소만 있어도 받을 수 있고, 파일과 알림에 든다.
  await page.evaluate(() => { location.hash = '#/record'; });
  const take = page.getByRole('button', { name: '파일로 받기' });
  await take.waitFor();
  await page.waitForTimeout(800);
  const warn = await page.locator('#record-contacts').innerText().catch(() => '');
  let file = {};
  if (await take.isEnabled()) {
    const [down] = await Promise.all([page.waitForEvent('download'), take.click()]);
    file = JSON.parse(await readFile(await down.path(), 'utf8'));
  }
  check(file.linkedin === 'https://www.linkedin.com/in/practice-person', `「파일로 받기」 파일에 링크드인 주소가 든다 (${file.linkedin || '없음'})`);
  check(warn === '내 링크드인 주소도 들어 있어요. 남에게 건넬 때 조심하세요.', `받기 전에 그 주소가 든다고 알린다 (${warn || '알림 없음'})`);
  check((await page.locator('#mine-what').textContent()).includes('내 링크드인 주소'), '지우기 앞의 줄도 그 주소가 지워진다고 말한다');

  // 폰에 적지 못하면: QR은 보이되 남지 않는다고 알린다. 다시 적히면 알림이 없다.
  await page.evaluate(() => { const set = Storage.prototype.setItem; window.unblock = () => { Storage.prototype.setItem = set; }; Storage.prototype.setItem = function (k, v) { if (k === 'ces2027.linkedin.v1') throw new DOMException('full', 'QuotaExceededError'); return set.call(this, k, v); }; location.hash = '#/in'; });
  const again = async (url) => { await page.locator('.in-edit').click(); await page.fill('input[name="linkedin"]', url); await page.locator('form.in-form button[type="submit"]').click(); await page.locator('.in-qr svg').waitFor(); return page.locator('#view [role="alert"]').allInnerTexts(); };
  const failed = await again('linkedin.com/in/other-person');
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('ces2027.linkedin.v1')));
  check(failed.length === 1 && failed[0].includes('남기지 못했어요') && failed[0].includes('없어져요') && kept.endsWith('practice-person'), `폰에 적지 못하면 QR 위에 알린다 (${failed.join(' ') || '알림 없음'})`);
  await page.evaluate(() => window.unblock());
  check((await again('linkedin.com/in/other-person')).length === 0 && (await page.evaluate(() => localStorage.getItem('ces2027.linkedin.v1'))).includes('other-person'), '다시 적히면 알림이 사라지고 새 주소가 남는다');
} finally {
  await browser.close();
  server.close();
}
console.log(`linkedin · 크롬: 검사 ${n} · 안 됨 ${bad}`);
process.exit(bad ? 1 : 0);
