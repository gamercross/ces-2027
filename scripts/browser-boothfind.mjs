// 브라우저 시험: 부스가 여럿인 회사를 부스 번호로 찾으면 그 번호의 부스로 간다(첫 부스가 아니다).
//   지도 찾기 칸: 줄에 적힌 부스 · 카드 · 길 안내가 모두 친 번호다. 앞자리만 쳐도 그 앞자리의 부스다. 첫 화면 목록도 같고, 셋이 넘으면 「외 n곳」이라고 말한다.
//   이름으로 찾기와 부스가 하나인 회사는 전과 같다.
// 회사는 받은 자료에서 고른다: 첫 부스와 다른 건물에 부스가 하나 더 있는 회사.
// 쓰는 법: node scripts/browser-boothfind.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<폴더>]  (틀: scripts/lib-browser.mjs)

import { run } from './lib-browser.mjs';
import { boothFor, splitBooth } from '../web/route.js';

await run({ title: 'boothfind', timeout: 15000 }, async (t) => {
  const { check, url } = t;
  const { ex } = await t.json('data/exhibitors.json');
  const code = (b) => splitBooth(b).code, place = (b) => splitBooth(b).place;
  const owners = new Map();
  for (const r of ex) for (const b of r[7] || []) owners.set(code(b), (owners.get(code(b)) || 0) + 1);
  // 번호 하나를 그 회사만 쓰고, 첫 부스와 다른 건물에 있는 것
  const two = ex.filter((r) => (r[7] || []).length > 1).map((r) => ({ r, b: r[7].slice(1).find((b) => place(b) !== place(r[7][0]) && /\d/.test(code(b)) && !/\s/.test(code(b)) && owners.get(code(b)) === 1) })).filter((x) => x.b);
  const word = two.find((x) => /^[A-Z]+-\d+$/.test(code(x.b))), tail = two.find((x) => /^\d+[a-z]$/.test(code(x.b))), digits = two.find((x) => /^\d{4,5}$/.test(code(x.b)));
  const most = ex.filter((r) => (r[7] || []).length > 9 && r[7].every((b) => /^\d+$/.test(code(b)))).sort((a, b) => b[7].length - a[7].length)[0], last = most[7].at(-1);
  if (!word || !tail || !digits) throw new Error('시험에 쓸 회사를 자료에서 못 찾았다.');

  // 고르는 차례만 따로
  const row = (name, ...booths) => ['x', name, 0, 0, 0, 0, 0, booths], own = row('지어낸 회사 360', '11506@LVCC_N', '54123a@VEN_AD', '54123@VEN_AD', '36012@LVCC_S2');
  const got = ['54123a', '54123A ', '54123', '541', '360', '36012', '지어낸', '', '99999'].map((q) => code(boothFor(own, q)));
  check(got.join() === '54123a,54123a,54123,54123a,11506,36012,11506,11506,11506' && boothFor(row('빈 곳'), '123') === undefined, `같은 번호 → 앞자리 → 첫 부스 차례로 고른다. 이름에 든 말이면 첫 부스다 (${got.join(' · ')})`);

  const { page, context } = await t.phone({ width: 360, height: 740 });
  const map = async () => { await page.goto('about:blank'); await page.goto(`${url}#/map`); await page.locator('.find input').waitFor(); await page.waitForFunction(() => document.querySelector('#view > .page')?.mapApi); };
  const look = async (q, name) => { await map(); await page.locator('.find input').fill(q); const hit = page.locator('.find-results .result', { hasText: name }).first(); await hit.waitFor(); return hit; };
  const cardOf = async (name) => { await page.locator('.sheet .card h2', { hasText: name }).waitFor(); await page.waitForTimeout(500); };
  for (const [kind, { r, b }] of Object.entries({ '글자 번호': word, '끝에 글자가 붙은 번호': tail, '숫자 번호': digits })) {
    const hit = await look(code(b), r[1]), sub = await hit.locator('span').innerText();
    await hit.click();
    await cardOf(r[1]);
    await page.locator('.sheet .card button', { hasText: '길 안내 시작' }).click();
    await page.waitForFunction(() => document.querySelector('#view > .page').mapApi.nav);
    const nav = await page.evaluate(() => document.querySelector('#view > .page').mapApi.nav.key);
    check(sub.endsWith(`부스 ${code(b)}`) && nav === `${place(b)}|${code(b)}`, `지도에서 ${kind} "${code(b)}"를 치면 줄도 길 안내도 그 부스다 ("${sub}" · 안내 ${nav} · 첫 부스는 ${r[7][0]})`);
    if (kind === '글자 번호') await t.shot(page, 'boothfind-nav');
  }
  // 엔터로 골라도 같다
  await look(code(tail.b), tail.r[1]);
  await page.locator('.find input').press('Enter');
  await cardOf(tail.r[1]);
  await page.locator('.sheet .card button', { hasText: '길 안내 시작' }).click();
  await page.waitForFunction(() => document.querySelector('#view > .page').mapApi.nav);
  check((await page.evaluate(() => document.querySelector('#view > .page').mapApi.nav.code)) === code(tail.b), '줄을 누르지 않고 엔터를 눌러도 그 부스다');
  // 이름으로 찾기는 그대로
  const byName = await look(tail.r[1], tail.r[1]);
  check((await byName.locator('span').innerText()).endsWith(`부스 ${code(tail.r[7][0])}`), `이름으로 찾으면 전처럼 첫 부스다 (${tail.r[1]} · ${code(tail.r[7][0])})`);

  // 첫 화면의 목록
  await page.evaluate(() => { for (const k of ['nav.v1', 'where.v1']) localStorage.removeItem(`ces2027.${k}`); });
  const find = async (q) => { await page.goto('about:blank'); await page.goto(`${url}#/find`); await page.locator('.fc-input').fill(q); await page.waitForTimeout(300); };
  await find(code(last));
  const item = page.locator('.fc-choose .fc-item', { hasText: most[1] }).first();
  const big = await item.locator('.fc-booth').innerText(), more = await item.locator('.fc-more').allInnerTexts(), wide = await page.evaluate(() => document.documentElement.scrollWidth);
  check(big === code(last) && more.length === 3 && more[2].startsWith(`외 ${most[7].length - 3}곳`) && wide <= 360, `첫 화면에서 "${code(last)}"를 치면 그 번호가 앞에 서고, 부스 ${most[7].length}곳 가운데 셋만 적고 나머지는 몇 곳인지 말한다 (${big} · ${more.map((x) => x.replace(/\s+/g, ' ')).join(' · ')} · ${wide}px)`);
  await t.shot(page, 'boothfind-list');
  await item.locator('.fc-go').click();
  await cardOf(most[1]);
  check(decodeURIComponent(await page.evaluate(() => location.hash)).endsWith(`|${code(last)}`), '그 줄을 누르면 그 부스의 카드가 열린다');
  await find(most[1]);
  check((await page.locator('.fc-choose .fc-item', { hasText: most[1] }).first().locator('.fc-booth').innerText()) === code(most[7][0]), '첫 화면도 이름으로 찾으면 첫 부스다');
  await context.close();
});
