// 브라우저 시험: 적다 만 글이 있는 화면에서는 새 판 띠가 뜨지 않는다(띠가 「폰에 남기기」를 덮고, 「다시 열기」를 누르면 적던 것이 사라진다).
//   1. 있던 기록을 고치는 도중에 새 판이 온다: 띠가 없고, 단추 둘이 그대로 눌리고, 글 · 고른 사진 · 커서가 그대로다. 나오면 띠가 뜬다.
//   2. 띠가 떠 있는 채로 기록 쓰기에 들어가면 띠가 숨고, 나오면 다시 뜬다.
//   3. 적는 칸이 있는 다른 화면(명함 · 받은 명함의 「다음」 · 챙길 것 더하기 · 목록 붙여 넣기 · 저장이 막힌 하루 한 줄)도 같다.
// 사람과 글은 지어낸 것이다.
// 쓰는 법: node scripts/browser-draft.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<그림 폴더>]  (틀: scripts/lib-browser.mjs)

import { fakeNext } from './fake-next.mjs';
import { run } from './lib-browser.mjs';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const SEED = (size) => {
  try {
    if (localStorage.getItem('ces2027.diary.v1')) return;
    const put = (k, v) => localStorage.setItem(`ces2027.${k}`, JSON.stringify(v));
    put('text.v1', size);
    put('profile.v1', { nick: '시험 사람', tag: 'stu' });
    put('diary.v1', [{ id: 'old-1', date: '2027-01-06', exId: '', company: '', booth: '', saw: '있던 기록', learned: '', phrase: '', felt: '', for: [], sent: null }]);
  } catch { /* 빈 쪽에는 저장소가 없다 */ }
};

await run({ title: 'draft', timeout: 15000 }, async (t) => {
  const { check, url, net } = t;
  const next = await fakeNext(t.dist, 1);
  let fresh = false;
  net.swap = (path, body) => (fresh ? next.body(path, body) : body);

  // 띠가 바라는 모습(want: 보임 true · 숨음 false)이 될 때까지 BAND_WAIT까지만 기다린 뒤, 지금 모습을 돌려준다. 앱은 누르거나 적은 일이 끝난 한 박자 뒤에 띠를 다시 그린다(app.js의 paintUpdate).
  // 끝내 안 바뀌면 바뀌지 않은 모습이 돌아와 검사가 떨어진다. 바뀐 뒤에 도로 바뀌는 것도 잡게 조금 뒤에 한 번 더 본다.
  const BAND_WAIT = 3000;
  const band = async (page, want) => {
    await page.locator('#update').waitFor({ state: want ? 'visible' : 'hidden', timeout: BAND_WAIT }).catch(() => {});
    await page.waitForTimeout(80);
    return page.locator('#update').isVisible();
  };
  // 옛 판을 다 담은 폰
  const phone = async (width, height, size) => {
    fresh = false;
    const p = await t.phone({ width, height, init: SEED, initArg: size });
    await p.page.clock.install();
    await p.page.goto(`${url}#/record`);
    await p.page.waitForFunction(async () => !!navigator.serviceWorker.controller && (await caches.keys()).some((k) => k.startsWith('ces2027-2')), null, { timeout: 30000 });
    await p.page.waitForTimeout(500);
    return p;
  };
  // 새 판이 올라오고 켜 둔 앱의 10분 물음이 온다. 앱이 새 판을 알 때까지 기다린다(모르는 채로 재면 띠가 없는 것이 당연하다).
  const arrive = async (page) => {
    fresh = true;
    await page.clock.fastForward('11:00');
    await page.waitForFunction(async (v) => { const { offline } = await import(`${location.origin}/offline.js`); return offline.band && offline.latest === v; }, next.version, { timeout: 30000 });
    await page.waitForTimeout(700);
  };

  // ---- 1 · 2
  for (const [width, height] of [[390, 844], [390, 664], [360, 640], [320, 568]]) for (const size of [1, 4]) {
    const tag = `${width}x${height} · 글자 ${size}단계`;
    const { context, page } = await phone(width, height, size);
    await page.locator('.stop-open', { hasText: '있던 기록' }).click();
    await page.locator('.diary-form input[type="file"]').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG });
    await page.locator('.photo-pick.filled').waitFor();
    const box = page.getByLabel('배운 것');
    await box.fill('고치던 글이다');
    await page.evaluate(() => {
      const b = [...document.querySelectorAll('.diary-form .btn')].find((x) => x.textContent === '폰에 남기기');
      window.scrollBy(0, b.getBoundingClientRect().bottom - document.querySelector('.tabs').getBoundingClientRect().top + 8);
      const box = document.querySelector('textarea[name="learned"]');
      box.focus({ preventScroll: true });
      box.setSelectionRange(3, 3);
    });
    const look = () => page.evaluate(() => {
      const box = document.querySelector('textarea[name="learned"]');
      const covered = [...document.querySelectorAll('.diary-form .dock .btn')].filter((b) => {
        const r = b.getBoundingClientRect(), y = r.top + r.height / 2;
        return y > 0 && y < document.querySelector('.tabs').getBoundingClientRect().top && document.elementFromPoint(r.left + r.width / 2, y) !== b;
      }).map((b) => b.textContent);
      return { text: box?.value, at: box === document.activeElement ? box.selectionStart : -1, photo: !!document.querySelector('.photo-pick.filled img:not([hidden])'), scroll: Math.round(scrollY), covered };
    });
    const was = await look();
    await arrive(page);
    const now = await look(), up = await band(page, false);
    await t.shot(page, `edit-${width}x${height}-${size}`);
    check(!up && !now.covered.length && now.text === '고치던 글이다' && now.at === 3 && now.photo && now.scroll === was.scroll, `${tag}: 기록을 고치는 도중에 새 판이 와도 띠가 단추를 덮지 않고 글 · 사진 · 커서 · 자리가 그대로다 (띠 ${up ? '뜸' : '없음'}${now.covered.length ? ` · 덮인 것 ${now.covered.join(', ')}` : ''})`);
    // 나오면 뜨고, 띠가 뜬 채 다시 들어가면 숨고, 나오면 또 뜬다
    const steps = [];
    await page.evaluate(() => { history.back(); });
    await page.locator('.record-page').waitFor();
    steps.push(await page.locator('#update').waitFor({ timeout: 3000 }).then(() => true, () => false));
    await page.evaluate(() => { location.hash = '#/record/new'; });
    await page.locator('.diary-form').waitFor();
    await page.waitForTimeout(200);
    steps.push(!(await band(page, false)));
    await page.getByLabel('본 것').fill('새로 적는 글');
    steps.push(!(await band(page, false)));
    await page.evaluate(() => { [...document.querySelectorAll('.diary-form .btn')].find((x) => x.textContent === '폰에 남기기').click(); });
    await page.locator('.record-page').waitFor();
    steps.push(await page.locator('#update').waitFor({ timeout: 3000 }).then(() => true, () => false));
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('ces2027.diary.v1')).some((e) => e.saw === '새로 적는 글'));
    check(steps.every(Boolean) && saved, `${tag}: 적기를 마치고 나오면 띠가 뜨고, 뜬 채로 기록 쓰기에 들어가면 숨는다 (${steps.map(Number).join('')})`);
    await context.close();
  }

  // ---- 3. 적는 칸이 있는 다른 화면
  const { context, page } = await phone(390, 844, 1);
  await arrive(page);
  const go = async (hash, sel) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.locator(sel).first().waitFor(); await page.waitForTimeout(200); };
  const typing = async (what, sel) => {
    const box = page.locator(sel).first();
    const before = await band(page, true);
    await box.fill('적다 만 글');
    const during = await band(page, false);
    await box.fill('');
    const after = await band(page, true);
    check(before && !during && after, `${what}: 적는 동안에는 띠가 숨고, 비우면 다시 뜬다 (${[before, during, after].map(Number).join('')})`);
  };
  await go('#/prep/list', '.prep-add-input');
  await typing('챙길 것 더하기', '.prep-add-input');
  await page.locator('.prep-add-input').fill('지어낸 준비물');
  await page.locator('.prep-add-input').press('Enter');
  check(await band(page, true), '챙길 것을 더하고 나면 띠가 다시 뜬다');
  await page.locator('.prep-add-input').fill('적다 만 준비물');
  await page.locator('.seg[data-tab="now"]').click();
  const away = await band(page, false);
  await page.locator('.seg[data-tab="list"]').click();
  const held = await page.locator('.prep-add-input').inputValue();
  await page.locator('.prep-add-input').fill('');
  check(!away && held === '적다 만 준비물' && (await band(page, true)), '적다 만 준비물을 두고 다른 갈래로 가도 띠가 숨어 있고, 돌아오면 글이 그대로다');
  await page.locator('.prep-open-import').press('Enter'); // 띠가 떠 있으면 이 단추는 띠 밑에 있어 자판으로 연다
  await typing('내 목록 붙여 넣기', '.prep-paste');
  const code = await page.evaluate(async () => { const [C, Q] = await Promise.all([import(`${location.origin}/cardcode.js`), import(`${location.origin}/qr.js`)]); return C.encodeCard({ nick: '새로 만난 이', tag: 'job', linkedin: 'made-up-new', lang: 'ko' }, Q.versionFor).code; });
  await go(`#card=${code}`, '.nc-nextform input');
  await typing('받은 명함의 「다음」', '.nc-nextform input');
  await go('#/card', '.nc-acts');
  const card = [await band(page, true)];
  await page.getByRole('button', { name: '명함 고치기' }).click();
  await page.locator('.nc-form').waitFor();
  await page.waitForTimeout(200);
  card.push(!(await band(page, false)));
  await page.locator('.nc-form').getByRole('button', { name: '그만두기' }).click();
  await page.locator('.nc-acts').waitFor();
  await page.waitForTimeout(200);
  card.push(await band(page, true));
  check(card.every(Boolean), `명함 고치기: 들어가면 띠가 숨고 나오면 다시 뜬다 (${card.map(Number).join('')})`);
  // 처음 만드는 명함: 빈 칸이면 띠를 보이고, 적거나 고르거나 링크로 채웠으면 숨긴다. 다시 열어도 적던 것이 있으면 숨는다
  await go('#/record', '.record-page');
  await page.evaluate(() => { localStorage.removeItem('ces2027.profile.v1'); });
  await go('#/card', '.nc-first');
  await typing('처음 명함의 이름', '.nc-first input[name="nick"]');
  await typing('명함 링크 붙이기 전의 메일', '.nc-first input[name="mail"]');
  await page.locator('.nc-first .nc-bring button').press('Enter');
  await typing('명함 링크 붙이는 칸(못 읽는 글)', '.nc-bring input');
  await page.locator('.nc-bring input').fill(`${url}#card=${code}`);
  await page.locator('.nc-first input[name="nick"]').waitFor();
  const filled = [await page.locator('.nc-first input[name="nick"]').inputValue() === '새로 만난 이', !(await band(page, false))];
  await go('#/record', '.record-page');
  filled.push(await band(page, true));
  await go('#/card', '.nc-first');
  filled.push(!(await band(page, false)));
  check(filled.every(Boolean), `처음 명함을 링크로 채우면 띠가 숨고, 나가면 뜨고, 돌아오면 숨는다 (${filled.map(Number).join('')})`);
  const tag = page.locator('.nc-first .choice').first();
  await page.evaluate(() => { sessionStorage.clear(); });
  await go('#/record', '.record-page');
  await go('#/card', '.nc-first');
  const chose = [await band(page, true)];
  await tag.click();
  await page.waitForTimeout(100);
  chose.push(!(await band(page, false)));
  check(chose.every(Boolean), `처음 명함에서 「나」만 골라도 띠가 숨는다 (${chose.map(Number).join('')})`);
  await page.evaluate(() => { sessionStorage.clear(); });
  // 하루 한 줄은 적는 대로 남는다: 남았으면 띠를 가리지 않고, 폰이 꽉 차 못 남겼을 때만 가린다
  await go('#/record', '.record-page');
  await page.locator('#record-more > summary').click(); // 하루 한 줄은 「더 보기」 안에 있다(R114)
  const mine = page.locator('.record-page textarea[aria-labelledby="record-future-h"]');
  await mine.fill('남은 글');
  const kept = await band(page, true);
  await page.evaluate(() => { const put = Storage.prototype.setItem; window.__put = put; Storage.prototype.setItem = function full(k, v) { if (k === 'ces2027.future.v1') throw new DOMException('full', 'QuotaExceededError'); return put.call(this, k, v); }; });
  await mine.fill('못 남긴 글');
  const stuck = await band(page, false);
  await page.evaluate(() => { Storage.prototype.setItem = window.__put; });
  await mine.fill('다시 남은 글');
  check(kept && !stuck && (await band(page, true)), `하루 한 줄: 폰에 남기지 못한 글이 칸에 있을 때만 띠가 숨는다 (${[kept, stuck].map(Number).join('')})`);
  await context.close();
});
