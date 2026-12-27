// 브라우저 시험: 내 기록 맨 위의 쓰는 칸(R114). 빨리 적는 것이 먼저다.
//   1. 탭을 열면 첫 화면에 쓰는 칸(본 것 · 사진 · 「폰에 남기기」)이 다 보인다. 배운 것 · 영어 말은 「더 적기」 안에 있다.
//   2. 남기면 화면을 옮기지 않고 아래 날 묶음에 서고, 칸은 비고, 쓰던 글(초안)은 없다. 사진도 같이 남는다. 인터넷이 없어도 된다.
//   3. 쓰다가 다른 탭에 다녀오거나 새로 고쳐도 글이 칸에 돌아온다. 글이 든 칸은 접힌 채 남지 않는다.
//   4. 다른 회사의 카드에서 쓰던 글은 이 칸에 넣지 않고 「안 남긴 글이 있어요」로 보인다(그 회사의 기록으로 남게).
//   5. 전부터 폰에 있던 기록 · 사진은 한 글자도 바뀌지 않는다.
//   6. 날마다 쓰지 않는 것(하루 한 줄 · 만난 사람 · 자료 지우기)은 「더 보기」 안에 있다. 「파일로 받기」는 펴지 않아도 보이고, 통역은 한 번에 닿는다.
//   7. 골라 둔 사진도 글처럼 남는다: 다른 탭 · 새로 고침 · 줄이는 중에 떠나기 · 받은 파일 넣기 · 자정. 남기거나 빼면 다시 나오지 않는다.
//   8. 두 번 누르거나 떠난 채 남겨도 기록은 하나다. 남기는 중에 「이 폰의 내 자료 지우기」를 하면 지운 폰에 되살아나지 않고, 쓰던 글이 있어도 지울 수 있다.
//   9. 자판이 올라온 높이와 가장 큰 글자에서도 「폰에 남기기」를 누를 수 있다.
// 사람과 글은 지어낸 것이다.
// 쓰는 법: node scripts/browser-quick.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<그림 폴더>]  (틀: scripts/lib-browser.mjs)

import { run } from './lib-browser.mjs';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const OLD = [
  { id: 'old-1', date: '2027-01-06', company: '지어낸 회사', exId: '', booth: '12345', saw: ' 앞뒤에 빈칸이 있는 옛 기록 ', felt: '옛 느낀 점', problem: '옛 문제', for: ['stu'], sent: 1767700000000, draft: false },
  { id: 'old-2', date: '2027-01-07', exId: '', company: '', booth: '', saw: '둘째 기록', learned: '배운 줄', phrase: 'Hello (안녕)', felt: '', for: [], sent: null, photo: { bytes: 3000, w: 40, h: 30 } },
];
const SEED = (diary) => {
  try {
    if (localStorage.getItem('ces2027.seeded')) return;
    localStorage.setItem('ces2027.seeded', '1');
    if (diary) localStorage.setItem('ces2027.diary.v1', JSON.stringify(diary));
  } catch { /* 빈 쪽에는 저장소가 없다 */ }
};

await run({ title: 'quick', timeout: 8000, lasting: true }, async (t) => {
  const { check, url } = t;
  const part = async (name, body) => { try { await body(); } catch (e) { check(false, `${name}: 하다가 멈췄다 (${String(e.message).split('\n')[0].slice(0, 160)})`); } finally { t.net.up = true; } };
  const open = async (page, hash = '#/record') => { await page.goto('about:blank'); await page.goto(`${url}${hash}`); await page.locator(hash === '#/record' ? '.record-page .quick-form' : '#view > :not(.wait)').first().waitFor(); await page.waitForTimeout(300); };
  const diary = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('ces2027.diary.v1') || '[]'));
  const draft = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('ces2027.recordDraft.v1') || 'null'));
  const box = (page, name) => page.locator(`.quick-form textarea[name="${name}"]`);
  const keep = (page) => page.locator('.quick-form button[type="submit"]');
  // 오늘 묶음의 줄(위에서부터)
  const rows = (page) => page.evaluate(() => { const d = new Date(); const p = (n) => String(n).padStart(2, '0'); const day = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; const sec = [...document.querySelectorAll('.record-page section.panel')].find((x) => x.querySelector('h2')?.textContent === day); return sec ? [...sec.querySelectorAll('.stop-open .name')].map((n) => n.textContent) : []; });

  // ---- 1. 첫 화면
  for (const [width, height] of [[360, 640], [320, 568], [390, 844]]) {
    await part(`첫 화면 ${width}x${height}`, async () => {
      const { page, context } = await t.phone({ width, height, init: SEED, initArg: null });
      await open(page);
      const seen = await page.evaluate(() => {
        const tabs = document.querySelector('.tabs').getBoundingClientRect().top;
        const inView = (n) => { const r = n.getBoundingClientRect(); return r.width > 0 && r.top >= 0 && r.bottom <= tabs; };
        const form = document.querySelector('.quick-form');
        const btn = form.querySelector('button[type="submit"]').getBoundingClientRect();
        return {
          saw: inView(form.querySelector('textarea[name="saw"]')), photo: inView(form.querySelector('.photo-pick')), keep: inView(form.querySelector('button[type="submit"]')),
          folded: !form.querySelector('details.record-add').open && !form.querySelector('textarea[name="learned"]').checkVisibility(),
          tap: Math.round(Math.min(btn.height, form.querySelector('.photo-pick').getBoundingClientRect().height, form.querySelector('.record-add summary').getBoundingClientRect().height)),
          wide: document.documentElement.scrollWidth - innerWidth,
          dock: [...document.querySelectorAll('.record-page button')].filter((b) => b.textContent === '기록 쓰기').length,
          top: Math.round(form.getBoundingClientRect().top),
        };
      });
      await t.shot(page, `first-${width}x${height}`);
      check(seen.saw && seen.photo && seen.keep && seen.folded && seen.tap >= 44 && seen.wide <= 0 && !seen.dock,
        `${width}x${height}: 탭을 열면 첫 화면에 본 것 · 사진 · 「폰에 남기기」가 다 보이고(누를 자리 ${seen.tap}px 이상), 배운 것 · 영어 말은 접혀 있다 (${JSON.stringify(seen)})`);
      await context.close();
    });
  }

  // ---- 2 · 3 · 5. 남기기, 쓰던 글, 옛 기록
  const a = await t.phone({ width: 360, height: 740, init: SEED, initArg: OLD });
  await part('남기기', async () => {
    const { page } = a;
    await open(page);
    await page.evaluate(async () => {
      const { savePhoto } = await import(`${location.origin}/photo-store.js`);
      await savePhoto('old-2', new Blob([new Uint8Array(3000).map((_, i) => i % 251)], { type: 'image/jpeg' }));
    });
    const oldPhoto = () => page.evaluate(async () => {
      const { loadPhoto } = await import(`${location.origin}/photo-store.js`);
      const blob = await loadPhoto('old-2');
      return blob ? [...new Uint8Array(await blob.arrayBuffer())].join() : '';
    });
    const photoWas = await oldPhoto();
    const olds = async () => JSON.stringify((await diary(page)).filter((e) => e.id.startsWith('old-')).sort((x, y) => x.id.localeCompare(y.id)));
    const was = await olds();

    // 빈 채로 누르면 남기지 않는다
    await keep(page).click();
    await page.locator('#record-error').waitFor();
    check((await diary(page)).length === OLD.length && /사진을 넣거나 한 칸은 적어 주세요/.test(await page.locator('#record-error').innerText()), '빈 채로 「폰에 남기기」를 누르면 남기지 않고 까닭을 말한다');

    // 인터넷 없이 글 한 줄
    t.net.up = false;
    await box(page, 'saw').fill('지어낸 로봇 팔이 컵을 옮긴다');
    check((await draft(page))?.saw === '지어낸 로봇 팔이 컵을 옮긴다', '적는 대로 쓰던 글이 폰에 남는다');
    await keep(page).click();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('ces2027.diary.v1')).length === 3);
    await page.waitForFunction(() => document.querySelector('.quick-form textarea[name="saw"]')?.value === '');
    const one = (await diary(page)).find((e) => !e.id.startsWith('old-'));
    const today = await page.evaluate(() => { const d = new Date(); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; });
    const head = await page.locator('.record-page .head').innerText();
    check(await page.evaluate(() => location.hash) === '#/record' && one.saw === '지어낸 로봇 팔이 컵을 옮긴다' && one.date === today && one.sent === null && !one.photo && (await draft(page)) === null
      && (await rows(page))[0] === '지어낸 로봇 팔이 컵을 옮긴다' && /기록을 폰에 남겼어요/.test(head),
    `인터넷 없이 한 줄을 남기면 화면을 옮기지 않고 오늘 묶음 맨 위에 서고, 칸은 비고 초안은 없다 (${JSON.stringify(await rows(page))} · "${head.split('\n').pop()}")`);

    t.net.up = true;

    // 사진과 더 적기
    await page.locator('.quick-form input[type="file"]').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG });
    await page.locator('.quick-form .photo-pick.filled').waitFor();
    await page.locator('.quick-form .record-add summary').click();
    await box(page, 'learned').fill('지어낸 배운 것');
    await box(page, 'phrase').fill('How heavy can it lift? (얼마나 드나)');
    await t.shot(page, 'filled');
    await keep(page).click();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('ces2027.diary.v1')).length === 4);
    await page.locator('.record-page .stop .av-photo').first().waitFor();
    const two = (await diary(page)).find((e) => e.learned === '지어낸 배운 것');
    const stored = await page.evaluate(async (id) => { const { loadPhoto } = await import(`${location.origin}/photo-store.js`); return (await loadPhoto(id))?.size || 0; }, two.id);
    check(two.saw === '' && two.phrase.startsWith('How heavy') && two.photo?.bytes === stored && stored > 0 && await page.evaluate(() => !document.querySelector('.quick-form .photo-pick.filled') && !document.querySelector('.quick-form details.record-add').open),
      `사진과 「더 적기」의 글도 같이 남고(사진 ${stored}바이트), 남긴 뒤 칸은 처음 모습으로 돌아온다`);
    check((await rows(page)).join('|') === '지어낸 배운 것|지어낸 로봇 팔이 컵을 옮긴다', `나중에 남긴 것이 오늘 묶음의 위에 선다 (${JSON.stringify(await rows(page))})`);

    check((await olds()) === was && (await oldPhoto()) === photoWas && photoWas.length > 0, '전부터 있던 기록과 사진은 한 글자도 바뀌지 않았다');
  });

  await part('쓰던 글', async () => {
    const { page } = a;
    await box(page, 'saw').fill('쓰다 만 글');
    await page.locator('.tabs a[data-tab="trip"]').click();
    await page.waitForFunction(() => !document.querySelector('.record-page'));
    await page.locator('.tabs a[data-tab="record"]').click();
    await page.locator('.quick-form').waitFor();
    const back = await box(page, 'saw').inputValue();
    await page.locator('.quick-form .record-add summary').click();
    await box(page, 'phrase').fill('쓰다 만 영어 말');
    await page.reload();
    await page.locator('.quick-form').waitFor();
    const again = await page.evaluate(() => ({ saw: document.querySelector('.quick-form textarea[name="saw"]').value, phrase: document.querySelector('.quick-form textarea[name="phrase"]').value, open: document.querySelector('.quick-form details.record-add').open, said: document.querySelector('#record-revived')?.textContent || '' }));
    check(back === '쓰다 만 글' && again.saw === '쓰다 만 글' && again.phrase === '쓰다 만 영어 말' && again.open && /쓰던 글을 되살렸어요/.test(again.said),
      `쓰다가 다른 탭에 다녀오거나 새로 고쳐도 글이 칸에 돌아오고, 글이 든 「더 적기」는 펴져 있다 (${JSON.stringify(again)})`);
    // 같은 글은 「기록 쓰기」 화면(지도의 카드가 여는 화면)에서도 이어진다
    await open(page, '#/record/new');
    await page.locator('.diary-form').waitFor();
    const full = await page.locator('.diary-form textarea[name="saw"]').inputValue();
    await open(page);
    await box(page, 'saw').fill('');
    await box(page, 'phrase').fill('');
    check(full === '쓰다 만 글' && (await draft(page)) === null && (await diary(page)).length === 4, '쓰던 글은 「기록 쓰기」 화면과 같은 것이고, 칸을 비우면 초안도 없다. 남기지 않은 글은 기록이 되지 않았다');
  });
  await a.context.close();

  // ---- 4. 다른 회사에서 쓰던 글
  const b = await t.phone({ width: 360, height: 740, init: SEED, initArg: null });
  await part('회사에서 쓰던 글', async () => {
    const { page } = b;
    await open(page, '#/record/new/at/ex-made-up/9999/%EC%A7%80%EC%96%B4%EB%82%B8%20%ED%9A%8C%EC%82%AC');
    await page.locator('.diary-form textarea[name="saw"]').fill('회사 카드에서 쓰던 글');
    await open(page);
    const first = await page.evaluate(() => ({ saw: document.querySelector('.quick-form textarea[name="saw"]').value, left: document.querySelector('.quick-form .record-left')?.innerText || '' }));
    await page.locator('.quick-form .record-left').getByRole('button', { name: '칸에 붙이기' }).click();
    await keep(page).click();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('ces2027.diary.v1') || '[]').length === 1);
    const kept = (await diary(page))[0];
    check(first.saw === '' && /지어낸 회사 · 부스 9999에서 쓰던 글/.test(first.left) && kept.saw === '회사 카드에서 쓰던 글' && kept.company === '지어낸 회사' && kept.booth === '9999' && kept.exId === 'ex-made-up' && (await draft(page)) === null,
      `회사 카드에서 쓰던 글은 칸에 넣지 않고 「안 남긴 글이 있어요」로 보이며, 칸에 붙여 남기면 그 회사의 기록이 된다 (${JSON.stringify({ first, company: kept.company, booth: kept.booth })})`);
  });

  // ---- 6. 접어 둔 것
  await part('더 보기', async () => {
    const { page } = b;
    await open(page);
    const shut = await page.evaluate(() => {
      const more = document.querySelector('#record-more');
      const shown = (sel) => !!document.querySelector(sel)?.checkVisibility();
      return { open: more.open, inside: ['#record-future-h', '#mine-people', '#mine-box'].every((s) => more.contains(document.querySelector(s))), hidden: !shown('#record-future-h') && !shown('#mine-people') && !shown('#mine-box'),
        take: [...document.querySelectorAll('.record-page button')].some((x) => x.textContent === '파일로 받기' && x.checkVisibility() && !more.contains(x)), back: shown('#record-back') };
    });
    await page.locator('#record-more > summary').click();
    const mine = page.locator('textarea[aria-labelledby="record-future-h"]');
    await mine.fill('지어낸 하루 한 줄');
    await mine.blur();
    await t.shot(page, 'more');
    const line = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('ces2027.future.v1') || '{}')).join());
    check(!shut.open && shut.inside && shut.hidden && shut.take && shut.back && line === '지어낸 하루 한 줄' && await page.locator('#mine-people').isVisible() && await page.locator('#mine-box summary').isVisible(),
      `하루 한 줄 · 만난 사람 · 자료 지우기는 「더 보기」 안에 접혀 있고 펴면 그대로 쓴다. 「파일로 받기」 · 「받은 파일 넣기」는 펴지 않아도 보인다 (${JSON.stringify(shut)})`);
    await page.locator('.record-page .head').getByRole('link', { name: '통역 · 말로 이야기하기' }).click();
    await page.waitForFunction(() => location.hash === '#/interpret');
    check(true, '통역은 내 기록 머리에서 한 번에 닿는다');
  });
  await b.context.close();

  // ---- 7 · 8. 골라 둔 사진과 남기는 도중
  //   __hold면 사진을 줄이는 일이 멈춰 「줄이는 중」이 되고, __ahead는 폰의 시계를 그만큼 앞으로 옮긴다.
  const HOOK = () => {
    const size = window.createImageBitmap.bind(window), Real = Date;
    window.createImageBitmap = async (...x) => { window.__asked = true; while (window.__hold) await new Promise((ok) => setTimeout(ok, 20)); return size(...x); };
    window.__ahead = 0;
    window.Date = class extends Real { constructor(...x) { if (x.length) super(...x); else super(Real.now() + window.__ahead); } static now() { return Real.now() + window.__ahead; } };
  };
  const c = await t.phone({ width: 390, height: 844, init: HOOK });
  {
    const { page } = c;
    const shot = { name: 'a.png', mimeType: 'image/png', buffer: PNG };
    const pickShot = (f = shot) => page.locator('.quick-form input[type="file"]').setInputFiles(f);
    const filled = () => page.locator('.quick-form .photo-pick.filled').waitFor({ timeout: 2500 }).then(() => true, () => false);
    const tab = async (name) => { await page.locator(`.tabs a[data-tab="${name}"]`).click(); await page.waitForFunction((n) => !!document.querySelector('.record-page') === (n === 'record'), name); };
    const hold = (on) => page.evaluate((v) => { window.__hold = v; window.__asked = false; }, on);
    const asked = () => page.waitForFunction(() => window.__asked);
    const photosOf = (ids) => page.evaluate(async (list) => { const { loadPhoto } = await import(`${location.origin}/photo-store.js`); return Promise.all(list.map(async (id) => (await loadPhoto(id))?.size || 0)); }, ids);
    const clean = async () => {
      await open(page);
      await page.evaluate(async () => { localStorage.clear(); sessionStorage.clear(); await new Promise((ok) => { const q = indexedDB.deleteDatabase('ces2027'); q.onsuccess = q.onerror = q.onblocked = ok; }); });
      await open(page);
    };
    const count = async (n) => page.waitForFunction((k) => JSON.parse(localStorage.getItem('ces2027.diary.v1') || '[]').length === k, n, { timeout: 4000 }).then(() => true, () => false);
    const whole = async (n) => { const list = await diary(page); return list.length === n && (await photosOf(list.map((e) => e.id))).every((b, i) => b > 0 && b === list[i].photo?.bytes); };

    await part('골라 둔 사진', async () => {
      await clean();
      await box(page, 'saw').fill('사진과 쓰던 글');
      await pickShot();
      await filled();
      await tab('trip');
      await tab('record');
      const back = await filled();
      await page.waitForTimeout(300);
      await page.reload();
      await page.locator('.quick-form').waitFor();
      const again = await filled();
      const said = await page.evaluate(() => document.querySelector('#record-revived')?.textContent || '');
      check(back && again && await box(page, 'saw').inputValue() === '사진과 쓰던 글' && !/돌아오지 않아요/.test(said), `골라 둔 사진이 글과 함께 다른 탭에 다녀와도, 새로 고쳐도 칸에 있다 (다른 탭 ${back} · 새로 고침 ${again} · "${said}")`);
      await keep(page).click();
      const one = await count(1);
      await page.locator('.quick-form .photo-pick:not(.filled)').waitFor().catch(() => {});
      await page.waitForTimeout(300);
      const right = await whole(1);
      await page.reload();
      await page.locator('.quick-form').waitFor();
      await page.waitForTimeout(600);
      const empty = await page.evaluate(() => !document.querySelector('.quick-form .photo-pick.filled') && !JSON.parse(localStorage.getItem('ces2027.recordPhoto.v1') || 'null'));
      check(one && right && empty, `돌아온 사진을 남기면 그 기록에 담기고, 쓰는 칸에는 다시 나오지 않는다 (${JSON.stringify({ one, right, empty })})`);
      await pickShot();
      await filled();
      await page.locator('.quick-form').getByRole('button', { name: '사진 빼기' }).click();
      await page.reload();
      await page.locator('.quick-form').waitFor();
      await page.waitForTimeout(600);
      check(!(await page.locator('.quick-form .photo-pick.filled').count()), '「사진 빼기」로 뺀 사진은 다시 나오지 않는다');
    });
    await part('줄이는 중에 떠나기', async () => {
      await clean();
      await hold(true);
      await pickShot();
      await asked();
      await tab('trip');
      await tab('record');
      await hold(false);
      check(await filled(), '사진을 줄이는 중에 다른 탭에 다녀와도 그 사진이 칸에 있다');
    });
    await part('두 번 누르기', async () => {
      await clean();
      await box(page, 'saw').fill('두 번 누른 글');
      await keep(page).dblclick();
      await count(1);
      await page.waitForTimeout(300);
      const text = (await diary(page)).length;
      await clean();
      await box(page, 'saw').fill('줄이는 중에 누른 글');
      await hold(true);
      await pickShot();
      await asked();
      await keep(page).dblclick({ force: true });
      await page.waitForTimeout(100);
      await keep(page).click({ force: true, timeout: 500 }).catch(() => {});
      await hold(false);
      await count(1);
      await page.waitForTimeout(500);
      check(text === 1 && await whole(1) && (await diary(page))[0].saw === '줄이는 중에 누른 글', `「폰에 남기기」를 빠르게 두 번 누르거나 사진을 줄이는 중에 또 눌러도 기록은 하나이고 글과 사진이 다 있다 (${text} · ${(await diary(page)).length})`);
    });
    await part('떠난 채 남기기', async () => {
      await clean();
      await box(page, 'saw').fill('떠난 채 남긴 글');
      await hold(true);
      await pickShot();
      await asked();
      await keep(page).click();
      await tab('trip');
      await tab('record');
      await hold(false);
      await count(1);
      await page.waitForTimeout(700);
      check(await whole(1) && !(await page.locator('.quick-form .photo-pick.filled').count()) && await box(page, 'saw').inputValue() === '', '남기고 바로 다른 탭에 다녀와도 기록은 하나이고, 남긴 글과 사진이 새 칸에 또 나오지 않는다');
    });
    await part('넣기와 자정', async () => {
      await clean();
      await box(page, 'saw').fill('밤늦게 쓰던 글');
      await pickShot();
      await filled();
      const doc = { app: 'ces-2027-diary', v: 1, exportedAt: '2027-01-06T00:00:00Z', author: { nick: '', tag: '' }, entries: [{ id: 'f1', date: '2027-01-06', saw: '파일의 글', for: [] }] };
      await page.locator('input[aria-label="받아 둔 파일 고르기"]').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(doc)) });
      await count(1);
      await page.waitForTimeout(300);
      const said = await page.evaluate(() => { const n = document.querySelector('#record-back').closest('section').querySelector('[role="status"]'); return { text: n.textContent, seen: n.checkVisibility() && !document.querySelector('#record-more').open }; });
      const kept = await box(page, 'saw').inputValue() === '밤늦게 쓰던 글' && await filled();
      const day = () => page.evaluate(() => { const d = new Date(); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; });
      const was = await day();
      await page.evaluate(() => { window.__ahead = 86400000; window.dispatchEvent(new Event('focus')); });
      await page.waitForTimeout(200);
      const over = await box(page, 'saw').inputValue() === '밤늦게 쓰던 글' && await filled();
      await keep(page).click();
      await count(2);
      await page.waitForTimeout(300);
      const mine = (await diary(page)).find((e) => e.id !== 'f1');
      check(kept && /넣었어요: 기록 1개/.test(said.text) && said.seen, `받은 파일을 넣어도 쓰던 글과 사진이 칸에 있고, 넣었다는 말은 「더 보기」가 접혀 있어도 보인다 (${JSON.stringify(said)})`);
      check(over && mine?.saw === '밤늦게 쓰던 글' && mine.date === await day() && mine.date !== was && mine.photo?.bytes > 0, `자정을 넘겨도 쓰던 글과 사진이 칸에 있고, 남긴 날의 기록이 된다 (${was} → ${mine?.date})`);
    });
    const wipe = page.locator('#mine-wipe');
    const unfold = async () => { await page.locator('#record-more > summary').click(); await page.locator('#mine-box summary').click(); };
    await part('지우는 사이 고른 사진', async () => {
      await clean();
      await box(page, 'saw').fill('지우기 전에 쓰던 글');
      await unfold();
      await wipe.click();
      await page.waitForTimeout(700);
      await pickShot();
      await filled();
      await wipe.click();
      await page.waitForTimeout(200);
      const asks = await page.evaluate(() => document.querySelector('#mine-box [role="status"]')?.textContent || '');
      check(/새 글이 생겨서 지우지 않았어요/.test(asks) && await page.locator('.quick-form .photo-pick.filled').count() === 1, `두 번 누르는 사이 고른 사진도 새로 생긴 것으로 치고 지우지 않는다 ("${asks}")`);
      const left = await page.locator('#mine-left').innerText({ timeout: 2000 });
      check(/쓰던 글/.test(left) && /골라 둔 사진/.test(left), `파일에 안 드는 것에 쓰던 글과 골라 둔 사진을 말한다 ("${left}")`);
    });
    await part('남기는 중에 지우기', async () => {
      await page.waitForTimeout(1500);
      await clean();
      await box(page, 'saw').fill('지우기 전에 쓰던 글');
      await unfold();
      await hold(true);
      await pickShot({ ...shot, name: 'b.png' });
      await asked();
      await keep(page).click();
      await wipe.click();
      await page.waitForTimeout(700);
      await wipe.click();
      const cover = await page.locator('.wiping').waitFor({ timeout: 3000 }).then(() => true, () => false);
      await hold(false);
      await page.waitForFunction(() => location.hash !== '#/record', null, { timeout: 8000 }).catch(() => {});
      await page.waitForTimeout(1200);
      await open(page);
      await page.waitForTimeout(500);
      const now = await page.evaluate(() => ({ diary: localStorage.getItem('ces2027.diary.v1'), draft: localStorage.getItem('ces2027.recordDraft.v1'), photo: localStorage.getItem('ces2027.recordPhoto.v1'), saw: document.querySelector('.quick-form textarea[name="saw"]').value, filled: !!document.querySelector('.quick-form .photo-pick.filled') }));
      check(cover && !JSON.parse(now.diary || '[]').length && !JSON.parse(now.draft || 'null') && !JSON.parse(now.photo || 'null') && !now.saw && !now.filled, `쓰던 글이 있어도 지울 수 있고, 남기는 중이던 글과 사진이 지운 폰에 되살아나지 않는다 (${JSON.stringify({ cover, ...now })})`);
    });
    await part('창 둘', async () => {
      await clean();
      const two = await c.context.newPage();
      await open(two);
      const shown = (w) => w.evaluate(() => [...document.querySelectorAll('.quick-form textarea')].map((n) => n.value).filter(Boolean).concat([...document.querySelectorAll('.quick-form .record-left .note')].map((n) => n.textContent)).join(' | '));
      await box(page, 'saw').fill('첫 창에서 쓰던 글');
      await box(two, 'saw').fill('둘째 창의 글');
      await box(two, 'saw').press('End');
      await two.keyboard.type(' 이어서');
      const both = JSON.stringify(await draft(two));
      await keep(two).click();
      await count(1);
      await two.waitForTimeout(300);
      await two.close();
      await page.reload();
      await page.locator('.quick-form').waitFor();
      const back = await shown(page);
      check(/첫 창에서 쓰던 글/.test(both) && /첫 창에서 쓰던 글/.test(back) && !/둘째 창/.test(back) && (await diary(page))[0].saw === '둘째 창의 글 이어서', `앱의 다른 창에서 쓰거나 남겨도 이 창에서 쓰던 글이 폰에서 지워지지 않는다 (${back || '없음'})`);
    });
  }
  await c.context.close();

  // ---- 9. 자판이 올라온 높이 · 가장 큰 글자
  for (const [width, height, text] of [[390, 420, 1], [320, 568, 4], [320, 300, 4]]) {
    await part(`누를 수 있나 ${width}x${height}`, async () => {
      const { page, context } = await t.phone({ width, height, init: (v) => { try { localStorage.setItem('ces2027.text.v1', JSON.stringify(v)); } catch { /* 빈 쪽 */ } }, initArg: text });
      await open(page);
      await t.shot(page, `low-${width}x${height}`);
      await box(page, 'saw').fill('낮은 화면에서 쓴 글');
      await page.locator('.quick-form input[type="file"]').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG });
      await page.locator('.quick-form .photo-pick.filled').waitFor();
      const on = await page.evaluate(async () => { const b = document.querySelector('.quick-form button[type="submit"]'); b.scrollIntoView({ block: 'center' }); await new Promise((ok) => requestAnimationFrame(ok)); const r = b.getBoundingClientRect(); return [0.15, 0.5, 0.85].every((y) => document.elementFromPoint(r.left + r.width / 2, r.top + r.height * y) === b) && document.documentElement.scrollWidth <= innerWidth; });
      await t.shot(page, `low-${width}x${height}-full`);
      await keep(page).click();
      const n = await page.waitForFunction(() => JSON.parse(localStorage.getItem('ces2027.diary.v1') || '[]').length === 1, null, { timeout: 4000 }).then(() => 1, () => 0);
      check(on && n === 1, `${width}x${height}${text > 1 ? ' 가장 큰 글자' : ''}: 글과 사진이 든 칸에서 「폰에 남기기」까지 내려가 누를 수 있다 (${JSON.stringify(on)} · ${n})`);
      await context.close();
    });
  }
});
