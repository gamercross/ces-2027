// 브라우저 시험: 쓰던 글과 고치던 글이 말없이 사라지지 않는다.
//   1. 남긴 기록을 고치다가 떠나도(아래 탭 · 브라우저 뒤로 · 위의 「뒤로」 · 새로 고침 · 지금 탭 다시 누르기) 다시 열면 칸에 돌아오고, 되살렸다고 말한다. 남긴 기록은 「폰에 남기기」를 눌러야만 바뀐다.
//      남기기 · 그만두기 · 지우기 뒤에는 초안이 없다. 그 사이 기록이 바뀌었으면 칸에 넣지 않고 「안 남긴 글이 있다」로 보인다. 폰이 꽉 찼거나 사진을 못 담았을 때도 글이 남는다.
//   2. 새 기록의 글이 돌아올 때 사진은 돌아오지 않는다고 말한다. 그 글을 남기면 기록은 하나다.
//   3. 「그만두기」는 쓰던 것이 있으면 두 번 눌러야 버린다. 지우기 단추들은 같은 자리를 빠르게 두 번 눌러도 지우지 않는다.
//   5. 쓰던 글은 다른 회사의 기록이 되지 않는다: 다른 회사로 열면 칸이 비고 「안 남긴 글이 있다」에 앞 회사의 이름과 함께 보인다. 붙이거나 버리기 전에는 어느 길로도 사라지지 않는다.
//   4. 전부터 폰에 있던 기록 · 사진 · 만난 사람은 여는 것만으로 한 글자도 바뀌지 않는다.
// 사람과 글은 지어낸 것이다.
// 쓰는 법: node scripts/browser-keepdraft.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<그림 폴더>]  (틀: scripts/lib-browser.mjs)

import { run } from './lib-browser.mjs';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const DIARY = [
  { id: 'old-1', date: '2027-01-06', company: '지어낸 회사', exId: '', booth: '12345', saw: ' 앞뒤에 빈칸이 있는 옛 기록 ', felt: '옛 느낀 점', problem: '옛 문제', for: ['stu'], sent: 1767700000000, draft: false },
  { id: 'old-2', date: '2027-01-07', exId: '', company: '', booth: '', saw: '둘째 기록\n두 줄이다', learned: '배운 줄', phrase: 'Hello (안녕)', felt: '', for: [], sent: null },
];
const PEOPLE = [{ id: 'p1', nick: '지어낸 사람 1', company: '없는 회사', exId: '', booth: '', met: '2027-01-06', metAt: 1767700000000, note: '메모 1', links: [{ kind: 'linkedin', url: 'https://www.linkedin.com/in/made-up-1', label: 'linkedin.com/in/made-up-1', key: 'linkedin:made-up-1' }] }];
const SEED = ([diary, people, size]) => {
  try {
    if (localStorage.getItem('ces2027.diary.v1')) return;
    const put = (k, v) => localStorage.setItem(`ces2027.${k}`, JSON.stringify(v));
    put('text.v1', size);
    put('diary.v1', diary);
    put('people.v1', people);
    put('future.v1', { '2027-01-06': '옛 한 줄' });
  } catch { /* 빈 쪽에는 저장소가 없다 */ }
};

await run({ title: 'keepdraft', timeout: 6000, lasting: true }, async (t) => {
  const { check, url } = t;
  const part = async (name, body) => { try { await body(); } catch (e) { check(false, `${name}: 하다가 멈췄다 (${String(e.message).split('\n')[0].slice(0, 140)})`); } };
  const phone = (width = 390, height = 844, size = 1) => t.phone({ width, height, init: SEED, initArg: [DIARY, PEOPLE, size] });
  const raw = (page, k) => page.evaluate((x) => localStorage.getItem(`ces2027.${x}`), k);
  const get = async (page, k) => JSON.parse(await raw(page, k));
  // 만난 사람 · 지우기 칸은 내 기록의 「더 보기」 안에 있다(R114): 목록을 열 때마다 펴 놓는다.
  const more = async (page) => { await page.locator('#record-more > summary').waitFor(); if (!(await page.evaluate(() => document.querySelector('#record-more').open))) { await page.locator('#record-more > summary').evaluate((n) => n.scrollIntoView({ block: 'center' })); await page.locator('#record-more > summary').click(); } };
  const open = async (page, hash, sel) => { await page.goto('about:blank'); await page.goto(`${url}${hash}`); await page.locator(sel).first().waitFor(); if (hash === '#/record') await more(page); };
  const edit = (page, id) => open(page, `#/record/edit/${id}`, '.diary-form');
  const box = (page, name) => page.locator(`textarea[name="${name}"]`);
  const button = (page, name) => page.locator('.diary-form').getByRole('button', { name, exact: true });
  const photo = async (page) => { await page.locator('.diary-form input[type="file"]').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG }); await page.locator('.photo-pick.filled').waitFor(); };
  const edits = async (page) => Object.keys((await get(page, 'recordEdit.v1')) || {}).length;
  const list = async (page) => { await page.locator('.record-page').waitFor(); await more(page); };
  // 폰에 있는 사진: 지문 대신 글자로 통째로 견준다.
  const photos = (page) => page.evaluate(async () => {
    const { loadPhoto } = await import(`${location.origin}/photo-store.js`);
    const blob = await loadPhoto('old-2');
    return blob ? [...new Uint8Array(await blob.arrayBuffer())].join() : '';
  });
  const REVIVED = '아직 안 남긴 글을 되살렸어요';

  // ---- 4. 전부터 있던 자료는 여는 것만으로 바뀌지 않는다
  const z = await phone();
  await part('옛 자료', async () => {
    const page = z.page;
    await open(page, '#/record', '.record-page');
    await page.evaluate(async () => {
      const { savePhoto } = await import(`${location.origin}/photo-store.js`);
      await savePhoto('old-2', new Blob([new Uint8Array(3000).map((_, i) => i % 251)], { type: 'image/jpeg' }));
      const l = JSON.parse(localStorage.getItem('ces2027.diary.v1'));
      l[1].photo = { bytes: 3000, w: 40, h: 30 };
      localStorage.setItem('ces2027.diary.v1', JSON.stringify(l));
    });
    const all = () => Promise.all([...['diary.v1', 'people.v1', 'future.v1', 'recordEdit.v1', 'recordDraft.v1'].map((k) => raw(page, k)), photos(page)]);
    const was = await all();
    for (const id of ['old-1', 'old-2']) {
      await edit(page, id);
      await page.waitForTimeout(300);
      await button(page, '그만두기').click();
      await list(page);
    }
    await page.getByRole('button', { name: '지어낸 사람 1 카드 열기' }).click();
    await page.waitForTimeout(300);
    const now = await all();
    check(was[5].length > 3000 && was.every((v, i) => v === now[i]), `옛 기록 둘 · 사진 · 만난 사람 · 하루 한 줄을 열었다 닫아도 폰에 적힌 것이 글자까지 그대로다 (${was.map((v, i) => Number(v === now[i])).join('')})`);
    await edit(page, 'old-1');
    await box(page, 'learned').fill('옛 기록에 새로 배운 것');
    await button(page, '폰에 남기기').click();
    await list(page);
    const e = (await get(page, 'diary.v1')).find((x) => x.id === 'old-1');
    const keep = ['id', 'date', 'company', 'exId', 'booth', 'felt', 'problem'].every((k) => e[k] === DIARY[0][k]) && e.for.join() === 'stu';
    check(keep && e.learned === '옛 기록에 새로 배운 것' && (await photos(page)) === was[5] && (await raw(page, 'people.v1')) === was[1], '옛 기록을 고쳐 남겨도 옛 칸 · 다른 기록의 사진 · 만난 사람은 그대로다');
  });
  await z.context.close();

  // ---- 1. 고치다가 떠나는 길 다섯
  const a = await phone();
  await part('떠나는 길', async () => {
    const page = a.page;
    const ways = {
      '아래 탭': async () => { await page.locator('.tabs a[data-tab="map"]').click(); await page.locator('.fc-page').waitFor(); },
      '브라우저 뒤로': async () => { await page.goBack(); await list(page); },
      '위의 「뒤로」': async () => { await page.locator('#back').click(); await list(page); },
      '새로 고침': async () => { await page.reload(); await page.locator('.diary-form').waitFor(); },
      '지금 탭 다시 누르기': async () => { await page.locator('.tabs a[data-tab="record"]').click(); await list(page); },
    };
    for (const [name, leave] of Object.entries(ways)) await part(name, async () => {
      await open(page, '#/record', '.record-page');
      await page.evaluate(() => { localStorage.removeItem('ces2027.recordEdit.v1'); });
      const was = await raw(page, 'diary.v1');
      await page.locator('.stop-open', { hasText: '둘째 기록' }).click();
      await page.locator('.diary-form').waitFor();
      await box(page, 'learned').fill(`배운 줄 · ${name} 전에 덧붙인 글`);
      await leave();
      const same = (await raw(page, 'diary.v1')) === was;
      await edit(page, 'old-2');
      const text = await box(page, 'learned').inputValue(), saw = await box(page, 'saw').inputValue();
      const said = await page.locator('.diary-form').innerText();
      check(text === `배운 줄 · ${name} 전에 덧붙인 글` && saw === '둘째 기록\n두 줄이다' && said.includes(REVIVED), `고치다가 ${name}: 다시 열면 고치던 글이 칸에 있고 되살렸다고 말한다 ("${text}")`);
      check(same, `고치다가 ${name}: 「폰에 남기기」 전에는 남긴 기록이 그대로다`);
    });
    await t.shot(page, 'edit-revived');
  });
  await part('다른 기록', async () => {
    await edit(a.page, 'old-1');
    check((await box(a.page, 'saw').inputValue()) === ' 앞뒤에 빈칸이 있는 옛 기록 ' && !(await a.page.locator('.diary-form').innerText()).includes(REVIVED), '초안은 그 기록에만 돌아온다. 다른 기록은 남긴 글 그대로다');
  });
  await part('내 자료 줄', async () => {
    await open(a.page, '#/record', '.record-page');
    await a.page.locator('#mine-box summary').click(); // 접어 둔 줄을 편다(R87)
    await a.page.locator('#mine-left').waitFor();
    check(/파일에 안 들어가요: .*쓰던 글/.test(await a.page.locator('#mine-left').innerText()), '「파일에 안 들어가요」 목록에 고치다 만 글도 「쓰던 글」로 든다');
  });
  await part('남기기', async () => {
    await edit(a.page, 'old-2');
    await button(a.page, '폰에 남기기').click();
    await list(a.page);
    const e = (await get(a.page, 'diary.v1')).find((x) => x.id === 'old-2');
    const left = await edits(a.page);
    await edit(a.page, 'old-2');
    check(/덧붙인 글$/.test(e.learned) && e.saw === '둘째 기록\n두 줄이다' && left === 0 && !(await a.page.locator('.diary-form').innerText()).includes(REVIVED), `되살린 글을 남기면 기록이 바뀌고 초안은 비워진다 (남은 초안 ${left})`);
  });
  await part('도로 같은 글', async () => {
    const now = await box(a.page, 'learned').inputValue();
    await box(a.page, 'learned').fill('잠깐 고침');
    const during = await edits(a.page);
    await box(a.page, 'learned').fill(now);
    check(during === 1 && (await edits(a.page)) === 0, '고치기 전 글로 되돌려 놓으면 초안도 없다');
  });
  await part('지우면 초안도', async () => {
    await edit(a.page, 'old-1');
    await box(a.page, 'saw').fill('지울 기록의 고치던 글');
    const during = await edits(a.page);
    await button(a.page, '이 기록 지우기').click();
    await a.page.waitForTimeout(700);
    await button(a.page, '정말 지우기').click();
    await list(a.page);
    check(during === 1 && (await edits(a.page)) === 0 && !(await get(a.page, 'diary.v1')).some((x) => x.id === 'old-1'), '기록을 지우면 고치던 초안도 지워진다');
  });
  // 그 사이 다른 창에서 기록이 바뀌었다
  await part('그 사이 바뀐 기록', async () => {
    const page = a.page;
    await edit(page, 'old-2');
    await box(page, 'learned').fill('안 남기고 떠난 글');
    await page.goto('about:blank');
    await open(page, '#/record', '.record-page');
    await page.evaluate(() => { const l = JSON.parse(localStorage.getItem('ces2027.diary.v1')); l.find((x) => x.id === 'old-2').learned = '다른 창에서 고친 글'; localStorage.setItem('ces2027.diary.v1', JSON.stringify(l)); });
    await edit(page, 'old-2');
    const said = await page.locator('.diary-form').innerText();
    check((await box(page, 'learned').inputValue()) === '다른 창에서 고친 글' && /안 남긴 글이 있어요/.test(said) && said.includes('안 남기고 떠난 글'), '그 사이 바뀐 기록에는 되살리지 않고, 안 남긴 글이 있다고 그 글과 같이 보인다');
    await t.shot(page, 'edit-left');
    await box(page, 'saw').fill('이번에 고친 글');
    await button(page, '폰에 남기기').click();
    await list(page);
    await edit(page, 'old-2');
    const still = /안 남긴 글이 있어요/.test(await page.locator('.diary-form').innerText()) && (await box(page, 'saw').inputValue()) === '이번에 고친 글';
    await button(page, '칸에 붙이기').click();
    const joined = await box(page, 'learned').inputValue();
    await edit(page, 'old-2');
    check(still && joined === '다른 창에서 고친 글\n안 남기고 떠난 글' && (await box(page, 'learned').inputValue()) === joined, `정하지 않은 글은 남긴 뒤에도 보이고, 「칸에 붙이기」는 있던 글 아래에 잇는다 ("${joined}")`);
    await button(page, '폰에 남기기').click();
    await list(page);
    // 버리기
    await edit(page, 'old-2');
    await box(page, 'learned').fill('버릴 글');
    await page.goto('about:blank');
    await open(page, '#/record', '.record-page');
    await page.evaluate(() => { const l = JSON.parse(localStorage.getItem('ces2027.diary.v1')); l.find((x) => x.id === 'old-2').learned = '또 바뀐 글'; localStorage.setItem('ces2027.diary.v1', JSON.stringify(l)); });
    await edit(page, 'old-2');
    await button(page, '버리기').click();
    const once = await edits(page);
    await page.waitForTimeout(700);
    await button(page, '정말 버리기').click();
    check(once === 1 && (await edits(page)) === 0 && (await box(page, 'learned').inputValue()) === '또 바뀐 글', '「버리기」는 두 번 눌러야 버리고, 기록은 그대로다');
  });
  await part('꽉 찬 폰', async () => {
    const page = a.page;
    await edit(page, 'old-2');
    await page.evaluate(() => { const put = Storage.prototype.setItem; window.__put = put; Storage.prototype.setItem = function full(k, v) { if (this === localStorage && k === 'ces2027.recordEdit.v1') throw new DOMException('full', 'QuotaExceededError'); return put.call(this, k, v); }; });
    await box(page, 'learned').fill('꽉 찬 폰에서 고치던 글');
    await page.locator('.tabs a[data-tab="map"]').click();
    await page.locator('.fc-page').waitFor();
    await page.reload();
    await page.evaluate(() => { location.hash = '#/record/edit/old-2'; });
    await page.locator('.diary-form').waitFor();
    check((await box(page, 'learned').inputValue()) === '꽉 찬 폰에서 고치던 글', '폰이 꽉 차 초안을 못 적어도, 앱을 끄기 전까지는 돌아온다');
  });
  await part('못 담은 사진', async () => {
    const page = a.page;
    await edit(page, 'old-2');
    const was = await get(page, 'diary.v1');
    await box(page, 'learned').fill('사진과 같이 남기려던 글');
    await photo(page);
    await page.evaluate(() => { IDBObjectStore.prototype.put = () => { throw new DOMException('full', 'QuotaExceededError'); }; });
    await button(page, '폰에 남기기').click();
    await page.locator('#record-error:not([hidden])').waitFor();
    const back = JSON.stringify(await get(page, 'diary.v1')) === JSON.stringify(was);
    await edit(page, 'old-2');
    check(back && (await box(page, 'learned').inputValue()) === '사진과 같이 남기려던 글', '사진을 못 담아 기록을 되돌렸을 때도 고치던 글은 초안에 다시 있다');
  });
  await part('모두 지우기', async () => {
    await open(a.page, '#/record', '.record-page');
    const during = await edits(a.page);
    await a.page.locator('#mine-box summary').click(); // 접어 둔 줄을 편다(R87)
    await a.page.locator('#mine-wipe').click();
    await a.page.waitForTimeout(700);
    await a.page.locator('#mine-wipe').click();
    await a.page.locator('.fc-page').waitFor();
    check(during === 1 && (await a.page.evaluate(() => [localStorage, sessionStorage].every((s) => !Object.keys(s).some((k) => /recordEdit/.test(k))))), '「이 폰의 내 자료 지우기」가 고치다 만 글도 지운다');
  });
  await a.context.close();

  // ---- 2. 새 기록: 글은 돌아오고 사진은 안 돌아온다고 말한다
  const b = await phone();
  await part('새 기록의 사진', async () => {
    const page = b.page;
    await open(page, '#/record/new', '.diary-form');
    const quiet = await page.locator('#record-revived').count();
    await photo(page);
    await box(page, 'saw').fill('사진과 같이 쓰던 글');
    await page.locator('.tabs a[data-tab="map"]').click();
    await page.locator('.fc-page').waitFor();
    await open(page, '#/record/new', '.diary-form');
    const said = await page.locator('.photo-field').innerText();
    check(!quiet && (await box(page, 'saw').inputValue()) === '사진과 같이 쓰던 글' && /쓰던 글을 되살렸어요\. 고른 사진은 "폰에 남기기" 전이면 돌아오지 않아요/.test(said), `새 기록의 글이 돌아오면 사진 칸 아래에서 사진은 안 돌아온다고 말한다 ("${said.split('\n').at(-1)}")`);
    await t.shot(page, 'new-revived');
    await button(page, '폰에 남기기').click();
    await list(page);
    const n = (await get(page, 'diary.v1')).filter((x) => x.saw === '사진과 같이 쓰던 글').length;
    await open(page, '#/record/new', '.diary-form');
    check(n === 1 && !(await box(page, 'saw').inputValue()) && !(await page.locator('#record-revived').count()), `되살린 글을 남기면 기록은 하나(${n})이고, 다음 새 기록은 빈 칸이다`);
  });
  await b.context.close();

  // ---- 5. 쓰던 글과 회사
  const f = await phone();
  await part('쓰던 글의 회사', async () => {
    let page = f.page;
    const FIRM = { A: ['zz1', '1001', '지어낸 회사 가'], B: ['zz2', '2002', '지어낸 회사 나'], C: ['zz3', '3003', '지어낸 회사 다'] };
    const at = (k) => open(page, k ? `#/record/new/at/${FIRM[k].map(encodeURIComponent).join('/')}` : '#/record/new', '.diary-form');
    // 칸의 글 / 머리의 회사 / 안 남긴 글 칸들
    const see = async () => ({ saw: await box(page, 'saw').inputValue(), firm: (await page.locator('.record-about').allInnerTexts()).join(), left: (await page.locator('.record-left').allInnerTexts()).map((s) => s.replace(/\s+/g, ' ')) });
    const holds = (s, k, text) => s.left.some((x) => x.includes('안 남긴 글이 있어요') && x.includes(k ? FIRM[k][2] : '회사 없이') && x.includes(text));
    const wipe = () => page.evaluate(() => { localStorage.removeItem('ces2027.recordDraft.v1'); sessionStorage.clear(); });
    const saved = async (text) => (await get(page, 'diary.v1')).filter((x) => x.saw.includes(text)).map((x) => x.company || '없음').join();
    const j = (s) => JSON.stringify(s).slice(0, 170);

    await at('A');
    await box(page, 'saw').fill('가에서 쓰던 글');
    await at('B');
    let s = await see();
    check(!s.saw && s.firm.includes(FIRM.B[2]) && holds(s, 'A', '가에서 쓰던 글') && !(await page.locator('#record-revived').count()), `다른 회사로 열면 칸은 비고, 쓰던 글은 앞 회사의 이름과 함께 따로 보인다 (${j(s)})`);
    await t.shot(page, 'other-firm');
    await box(page, 'saw').fill('나에서 쓴 글');
    await button(page, '폰에 남기기').click();
    await list(page);
    check(await saved('나에서 쓴 글') === FIRM.B[2] && !(await saved('가에서')), `새 회사의 기록에는 새로 쓴 글만 남는다 (${await saved('나에서 쓴 글')})`);
    await at('A');
    s = await see();
    check(s.saw === '가에서 쓰던 글' && !s.left.length && (await page.locator('#record-revived').count()) === 1, `다른 회사의 기록을 남긴 뒤에도, 같은 회사로 다시 열면 칸에 돌아온다 (${j(s)})`);

    // 그냥 나가기 · 껐다 켜기
    await at('B');
    await page.locator('.tabs a[data-tab="map"]').click();
    await page.locator('.fc-page').waitFor();
    await at('B');
    await button(page, '그만두기').click();
    await list(page);
    await at('B');
    await page.reload();
    await page.locator('.diary-form').waitFor();
    const again = await see();
    await page.close(); // 앱을 끈다: 이 창에만 있던 것은 사라진다
    page = await f.context.newPage();
    page.setDefaultTimeout(6000);
    await at('B');
    s = await see();
    check(holds(again, 'A', '가에서 쓰던 글') && holds(s, 'A', '가에서 쓰던 글') && !s.saw, `그냥 나가기 · 그만두기 · 새로 고침 · 껐다 켜기 뒤에도 그대로 보인다 (${j(s)})`);

    // 세 회사에서 쓰다 만 글
    await box(page, 'saw').fill('나에서 또 쓰던 글');
    await at('C');
    s = await see();
    const three = !s.saw && holds(s, 'A', '가에서 쓰던 글') && holds(s, 'B', '나에서 또 쓰던 글');
    await box(page, 'saw').fill('다에서 쓰던 글');
    await at('A');
    s = await see();
    check(three && s.saw === '가에서 쓰던 글' && holds(s, 'B', '나에서 또 쓰던 글') && holds(s, 'C', '다에서 쓰던 글') && s.left.length === 2, `세 회사에서 쓰다 만 글이 저마다 제 회사로 돌아온다 (${j(s)})`);

    // 「내 기록」에서 새로 쓰기: 붙이면 회사도 따라온다
    await at('');
    s = await see();
    const apart = !s.saw && !s.firm && s.left.length === 3;
    await page.locator('.record-left', { hasText: '다에서 쓰던 글' }).getByRole('button', { name: '칸에 붙이기' }).click();
    s = await see();
    check(apart && s.saw === '다에서 쓰던 글' && s.firm.includes(FIRM.C[2]) && s.left.length === 2, `「내 기록」에서 새로 쓰면 셋 다 따로 보이고, 칸에 붙이면 그 회사도 머리에 따라온다 (${j(s)})`);
    await button(page, '폰에 남기기').click();
    await list(page);
    check(await saved('다에서 쓰던 글') === FIRM.C[2], `그렇게 남긴 기록에는 쓰던 회사가 적힌다 (${await saved('다에서 쓰던 글')})`);

    // 다른 회사에서 사람이 붙이기 · 버리기
    await at('C');
    await box(page, 'saw').fill('다의 새 글');
    await page.locator('.record-left', { hasText: '가에서 쓰던 글' }).getByRole('button', { name: '칸에 붙이기' }).click();
    s = await see();
    const joined = s.saw === '다의 새 글\n가에서 쓰던 글' && s.firm.includes(FIRM.C[2]) && s.left.length === 1;
    const drop = page.locator('.record-left', { hasText: '나에서 또 쓰던 글' }).locator('.warn-btn');
    await drop.click();
    const asked = (await see()).left.length === 1;
    await page.waitForTimeout(700);
    await drop.click();
    await at('C');
    s = await see();
    check(joined && asked && s.saw === '다의 새 글\n가에서 쓰던 글' && !s.left.length, `칸에 붙이면 있던 글 아래에 이어지고, 버리기는 두 번 눌러야 그 글만 버린다 (${j(s)})`);
    await button(page, '그만두기').click();
    await page.waitForTimeout(700);
    await button(page, '쓰던 것 버리기').click();
    await page.waitForTimeout(300);
    check(!(await get(page, 'recordDraft.v1')), '다 정하고 나면 쓰던 글이 남지 않는다');

    // 회사가 안 적힌 옛 초안
    await wipe();
    await page.evaluate(() => localStorage.setItem('ces2027.recordDraft.v1', JSON.stringify({ saw: '옛 초안', learned: '', phrase: '' })));
    await at('B');
    s = await see();
    const old = !s.saw && holds(s, '', '옛 초안');
    await box(page, 'saw').fill('나의 글');
    await at('');
    s = await see();
    check(old && s.saw === '옛 초안' && holds(s, 'B', '나의 글'), `회사가 안 적힌 옛 초안은 회사의 화면에서는 따로 보이고, 「내 기록」에서 새로 쓰면 칸에 돌아온다 (${j(s)})`);

    // 폰이 꽉 찼을 때도
    await wipe();
    await at('A');
    await page.evaluate(() => { const keep = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (this === localStorage) throw new DOMException('full', 'QuotaExceededError'); keep.call(this, k, v); }; });
    await box(page, 'saw').fill('꽉 찬 폰의 글');
    await page.evaluate((h) => { location.hash = h; }, `#/record/new/at/${FIRM.B.map(encodeURIComponent).join('/')}`);
    await page.locator('.record-about', { hasText: FIRM.B[2] }).waitFor();
    s = await see();
    check(!s.saw && holds(s, 'A', '꽉 찬 폰의 글'), `폰이 꽉 찼을 때 쓰던 글도 다른 회사의 것이 되지 않는다 (${j(s)})`);
  });
  await f.context.close();

  // ---- 3. 그만두기
  const c = await phone();
  // 같은 자리를 빠르게 두 번(손가락이 튄 것). 두 누름 사이는 ms.
  const twice = async (page, where, ms = 150) => {
    const r = await where.evaluate((b) => { b.scrollIntoView({ block: 'center' }); const q = b.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; });
    await page.mouse.click(...r);
    await page.waitForTimeout(ms);
    await page.mouse.click(...r);
  };
  await part('그만두기 · 새 기록', async () => {
    const page = c.page;
    await open(page, '#/record/new', '.diary-form');
    await box(page, 'saw').fill('버리지 않을 글');
    await twice(page, button(page, '그만두기'));
    const held = await page.locator('.diary-form').count() && (await box(page, 'saw').inputValue()) === '버리지 않을 글' && (await get(page, 'recordDraft.v1'))?.saw === '버리지 않을 글';
    check(held && await button(page, '쓰던 것 버리기').count(), '새 기록에 글이 있으면 「그만두기」를 빠르게 두 번 눌러도 버리지 않고, 단추가 「쓰던 것 버리기」로 바뀐다');
    await page.waitForTimeout(4200);
    const calm = await button(page, '그만두기').count();
    await button(page, '그만두기').click();
    await page.waitForTimeout(700);
    await button(page, '쓰던 것 버리기').click();
    await list(page);
    check(calm === 1 && !(await get(page, 'recordDraft.v1')), '가만두면 글이 「그만두기」로 돌아오고, 틈을 두고 두 번 누르면 버린다');
    await open(page, '#/record/new', '.diary-form');
    await photo(page);
    await button(page, '그만두기').click();
    check(await button(page, '쓰던 것 버리기').count() === 1 && await page.locator('.photo-pick.filled').count() === 1, '사진만 고른 새 기록도 한 번에 버리지 않는다');
    await open(page, '#/record', '.record-page');
    await open(page, '#/record/new', '.diary-form');
    await button(page, '그만두기').click();
    await list(page);
    check(true, '빈 새 기록은 한 번에 그만둔다');
  });
  await part('그만두기 · 고치기', async () => {
    const page = c.page;
    await page.locator('.stop-open', { hasText: '둘째 기록' }).click();
    await page.locator('.diary-form').waitFor();
    await button(page, '그만두기').click();
    await list(page);
    const was = await raw(page, 'diary.v1');
    await page.locator('.stop-open', { hasText: '둘째 기록' }).click();
    await page.locator('.diary-form').waitFor();
    await box(page, 'learned').fill('고치다 그만둘 글');
    await button(page, '그만두기').click();
    const asked = await button(page, '쓰던 것 버리기').count();
    await page.waitForTimeout(700);
    if (asked) await button(page, '쓰던 것 버리기').click();
    await list(page);
    check(asked === 1 && (await edits(page)) === 0 && (await raw(page, 'diary.v1')) === was, '고치기는 안 바꿨으면 한 번에, 바꿨으면 두 번에 그만두고, 남긴 기록은 그대로다');
  });
  await part('빠르게 두 번 · 지우기', async () => {
    const page = c.page;
    for (const ms of [80, 300, 500]) {
      await edit(page, 'old-1');
      await twice(page, button(page, '이 기록 지우기'), ms);
      await page.waitForTimeout(300);
      check((await get(page, 'diary.v1')).length === DIARY.length, `「이 기록 지우기」 자리를 ${ms}밀리초 사이로 두 번 눌러도 안 지워진다`);
      await open(page, '#/record', '.record-page');
      await page.getByRole('button', { name: '지어낸 사람 1 카드 열기' }).click();
      await page.waitForTimeout(400);
      await twice(page, page.locator('.pcard').getByRole('button', { name: '지우기' }), ms);
      await page.waitForTimeout(300);
      check((await get(page, 'people.v1')).length === 1, `만난 사람의 「지우기」도 ${ms}밀리초 사이로는 안 지워진다`);
    }
    await page.waitForTimeout(500);
    await page.locator('.pcard').getByRole('button', { name: '정말 지우기' }).click();
    check((await get(page, 'people.v1')).length === 0, '틈을 두고 한 번 더 누르면 지워진다');
  });
  await c.context.close();
  // 좁은 폰 · 큰 글자: 첫 누름에 단추 글이 길어져도 「폰에 남기기」가 손가락 밑으로 오지 않고, 옆으로 밀리지 않는다
  const SIZES = [[390, 844, 1], [360, 640, 1], [320, 568, 2], [320, 568, 3], [320, 568, 4], [360, 640, 3], [360, 640, 4], [375, 667, 4], [390, 844, 4], [393, 852, 4]];
  for (const [w, h, size] of SIZES) await part(`단추 자리 ${w} · ${size}`, async () => {
    const d = await phone(w, h, size);
    await open(d.page, '#/record/new', '.diary-form');
    await box(d.page, 'saw').fill('자리를 보는 글');
    const quit = button(d.page, '그만두기');
    const at = await quit.evaluate((b) => { b.scrollIntoView({ block: 'center' }); const q = b.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; });
    await d.page.mouse.click(...at);
    const under = await d.page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.textContent, at);
    const over = await d.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    await t.shot(d.page, `quit-${w}-${size}`);
    check(under === '쓰던 것 버리기' && over <= 0, `${w}px · 글자 ${size}단계: 누른 자리에 그대로 그 단추가 있고 옆으로 밀리지 않는다 ("${under}" · ${over}px)`);
    await d.context.close();
  });
  // 남긴 기록을 고치다가 같은 자리를 두 번: 묻기 전과 뒤에 단추 줄의 꼴이 같아서, 버리려던 글이 남긴 기록을 덮지 않는다
  for (const [w, h, size] of SIZES) await part(`고치다가 두 번 ${w} · ${size}`, async () => {
    const d = await phone(w, h, size), page = d.page;
    await edit(page, 'old-2');
    const was = await raw(page, 'diary.v1');
    await box(page, 'learned').fill('버리려던 글');
    await button(page, '그만두기').evaluate((b) => b.scrollIntoView({ block: 'center' }));
    const row = () => page.locator('.diary-form .dock .btn').evaluateAll((l) => l.map((b) => { const q = b.getBoundingClientRect(); return [q.left, q.top, q.width, q.height].map(Math.round).join(' '); }).join(' | '));
    const before = await row();
    const at = await button(page, '그만두기').evaluate((b) => { const q = b.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; });
    await page.mouse.click(...at);
    const after = await row();
    await page.waitForTimeout(150);
    await page.mouse.click(...at);
    await page.waitForTimeout(500);
    const quick = (await raw(page, 'diary.v1')) === was && await page.locator('.diary-form').count() === 1 && (await box(page, 'learned').inputValue()) === '버리려던 글';
    check(before === after, `${w}px · 글자 ${size}단계: 묻기 전과 뒤에 단추 줄의 꼴이 같다 (${before} → ${after})`);
    check(quick, `${w}px · 글자 ${size}단계: 「그만두기」 자리를 빠르게 두 번 눌러도 남긴 기록이 그대로고 고치던 글도 칸에 있다`);
    if (quick) { await page.mouse.click(...at); await list(page); }
    check((await raw(page, 'diary.v1')) === was && (await edits(page)) === 0, `${w}px · 글자 ${size}단계: 틈을 두고 같은 자리를 한 번 더 누르면 버리고, 남긴 기록은 글자까지 그대로다`);
    await d.context.close();
  });
});
