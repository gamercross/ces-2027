// 브라우저 시험: 내 기록 맨 위의 쓰는 칸(R114). 빨리 적는 것이 먼저다.
//   1. 탭을 열면 첫 화면에 쓰는 칸(본 것 · 사진 · 「폰에 남기기」)이 다 보인다. 배운 것 · 영어 말은 「더 적기」 안에 있다.
//   2. 남기면 화면을 옮기지 않고 아래 날 묶음에 서고, 칸은 비고, 쓰던 글(초안)은 없다. 사진도 같이 남는다. 인터넷이 없어도 된다.
//   3. 쓰다가 다른 탭에 다녀오거나 새로 고쳐도 글이 칸에 돌아온다. 글이 든 칸은 접힌 채 남지 않는다.
//   4. 다른 회사의 카드에서 쓰던 글은 이 칸에 넣지 않고 「안 남긴 글이 있어요」로 보인다(그 회사의 기록으로 남게).
//   5. 전부터 폰에 있던 기록 · 사진은 한 글자도 바뀌지 않는다.
//   6. 날마다 쓰지 않는 것(하루 한 줄 · 만난 사람 · 자료 지우기)은 「더 보기」 안에 있다. 「파일로 받기」는 펴지 않아도 보이고, 통역은 한 번에 닿는다.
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

await run({ title: 'quick', timeout: 8000 }, async (t) => {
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
});
