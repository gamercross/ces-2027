// 브라우저 시험: 처음 연 폰 · 명함 화면의 길 · 옛 주소 · 깨진 글자 (2026-12-08, 항목 137 · 장부 308의 "설정에는 기본 설정만" 시험에서 이어 온 것).
// 390 · 360px. 두 번째로 열 때도 본다.
//   1. 처음 연 폰(명함 없음): 첫 화면은 "갈 회사 고르기", 명함 탭은 첫 실행 명함 화면(탭 표시 없음)
//   2. 명함 화면에 내려받기 · 명함 고치기가 닿고 그동안 아래 탭은 "명함"
//   3. 옛 주소(#/home · #/settings …)는 지도 탭의 첫 화면으로, 옛 일기 주소(#/diary)는 내 기록으로 가고, 남긴 자료는 폰에 그대로다
//   4. 명함 주소(#/card · #/card/show · #/card/edit)는 그대로 열린다
//   5. 화면에 null · undefined · NaN 글자가 없다(두 번째로 열 때도)
// #129(앱 줄이기) 뒤: 설정 · 홈 · 일기 · 모은 일기 · 후기 화면은 없어져, 그 화면만 보던 검사는 뺐다.
// 쓰는 법: node scripts/browser-settings.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<폴더>]  (틀: scripts/lib-browser.mjs)

import { run } from './lib-browser.mjs';

const CARD = { nick: '물개', tag: 'stu', line: '로봇을 보러 간다', github: 'octocat', lang: 'ko' };
const DIARY = [{ id: 'old-1', date: '2027-01-06', exId: '', company: '물개 로봇', booth: '', saw: '물건을 집어 옮기는 팔을 봤다 (시험 글)', felt: '', for: ['stu'], sent: null }];
const GONE = ['home', 'list', 'plan', 'rec', 'days', 'sessions', 'people', 'settings', 'collect', 'transit', 'listen', 'talk'];

const BROKEN = () => {
  const out = [];
  const re = /(^|[^A-Za-z])(null|undefined|NaN)([^A-Za-z]|$)/;
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) { if (n.parentElement?.closest('script, style')) continue; if (re.test(n.nodeValue)) out.push(n.nodeValue.trim().slice(0, 40)); }
  for (const node of document.body.querySelectorAll('[aria-label], [href]')) for (const a of ['aria-label', 'href']) { const v = node.getAttribute(a); if (v && re.test(v)) out.push(`${a}=${v.slice(0, 40)}`); }
  return out;
};

await run({ title: 'settings' }, async (t) => {
  const check = t.check;
  for (const width of [390, 360]) {
    const W = `${width}px`;
    const { page, context } = await t.phone({ width, hasTouch: true, colorScheme: 'light' });
    const state = () => page.evaluate(() => ({ tab: document.body.dataset.tab, current: document.querySelector('.tabs a[aria-current="page"]')?.dataset.tab || '', hash: location.hash }));
    const go = async (hash, wait) => { await page.goto('about:blank'); await page.goto(t.url + hash); await page.locator(wait).first().waitFor(); await page.waitForTimeout(300); };
    const broken = async (where) => {
      const a = await page.evaluate(BROKEN);
      await page.reload();
      await page.waitForTimeout(900);
      const b = await page.evaluate(BROKEN);
      check(!a.length && !b.length, `${W} ${where}: null · undefined · NaN 글자가 없다(두 번째로 열 때도) ${[...a, ...b].join(' / ')}`);
    };

    // 1. 처음 연 폰
    await go('', '.fc-row');
    const first = await state();
    check((await page.getByRole('heading', { name: '갈 회사 고르기' }).count()) === 1 && first.current === 'map', `${W} 처음 연 폰: 첫 화면은 "갈 회사 고르기"이고 아래 탭은 지도 (${JSON.stringify(first)})`);
    await t.shot(page, `처음-${width}`);
    await broken('첫 화면');
    await page.evaluate(() => { location.hash = '#/card'; });
    await page.getByRole('heading', { name: '명함부터 만들어요' }).waitFor();
    const intro = await state();
    check(intro.hash === '#/card' && intro.tab === 'intro' && intro.current === '', `${W} 처음 연 폰: 명함 탭 → 첫 실행 명함 화면(탭 표시 없음) (${JSON.stringify(intro)})`);
    await t.shot(page, `명함만들기-${width}`);

    // 명함 · 옛 일기를 넣는다
    await page.evaluate(([card, diary]) => { localStorage.setItem('ces2027.profile.v1', JSON.stringify(card)); localStorage.setItem('ces2027.diary.v1', JSON.stringify(diary)); }, [CARD, DIARY]);

    // 2. 명함 화면 → 내려받기 · 고치기
    await go('#/card', '.nc-page');
    const c1 = await state();
    const acts = { down: await page.getByRole('button', { name: '내려받기', exact: true }).count(), edit: await page.getByRole('button', { name: '명함 고치기', exact: true }).count() };
    check(c1.tab === 'card' && c1.current === 'card' && acts.down === 1 && acts.edit === 1, `${W} 명함 화면에 내려받기 · 명함 고치기, 아래 탭은 명함 (${JSON.stringify({ ...c1, ...acts })})`);
    await t.shot(page, `명함-${width}`);
    await broken('명함');
    await page.getByRole('button', { name: '내려받기', exact: true }).click();
    await page.locator('.pcard .pcard-tools-title', { hasText: '내려받기' }).waitFor();
    check((await state()).current === 'card', `${W} 내려받기 판이 열린다(아래 탭 명함)`);
    await page.locator('.pcard-close').first().click();
    await page.waitForTimeout(500);
    await page.getByRole('button', { name: '명함 고치기', exact: true }).click();
    await page.getByRole('heading', { name: '명함 고치기' }).waitFor();
    check((await state()).current === 'card', `${W} 명함 화면 → 명함 고치기(아래 탭 명함)`);

    // 3. 옛 주소 → 지도 탭의 첫 화면, 자료는 그대로
    const lost = [];
    for (const name of GONE) {
      await go(`#/${name}`, '.fc-page');
      const s = await state();
      if (s.hash !== '#/find' || s.current !== 'map') lost.push(`#/${name} → ${s.hash}`);
    }
    check(lost.length === 0, `${W} 옛 주소 ${GONE.length}개는 모두 지도 탭의 첫 화면으로 간다 ${lost.join(' · ')}`);
    await go('#/diary', '.record-page');
    const rec = await state();
    check(rec.hash === '#/record' && rec.current === 'record' && (await page.locator('.stop-open', { hasText: '물건을 집어' }).count()) === 1, `${W} 옛 일기 주소(#/diary)는 내 기록으로 가고 옛 일기가 보인다 (${JSON.stringify(rec)})`);
    await broken('내 기록');
    const kept = await page.evaluate(() => localStorage.getItem('ces2027.diary.v1'));
    check(kept === JSON.stringify(DIARY), `${W} 없앤 화면에 남긴 일기는 폰에 글자 하나 안 바뀌고 남아 있다`);

    // 4. 명함 주소
    const old = [];
    for (const [h, sel] of [['#/card', '.nc-page'], ['#/card/show', '.show-card'], ['#/card/edit', 'form']]) {
      await go(h, `#view ${sel}`);
      old.push(`${h} ${(await page.locator('#view .failed').count()) ? '안 열림' : '열림'}`);
    }
    check(old.every((s) => s.endsWith(' 열림')), `${W} 명함 주소 셋이 그대로 열린다 (${old.join(' · ')})`);
    await context.close();
  }
});
