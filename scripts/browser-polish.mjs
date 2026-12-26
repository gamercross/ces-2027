// 브라우저 시험: 디자인 마감(다시 짓기 8단계). 지금 있는 화면마다 "처음 보이는 한 화면"의 글자 수 · 머리 · 제목 · 단추 · 작은 글자를 재고, 밝게 · 어둡게 폰 사진을 남긴다(--shots).
// 지켜야 하는 것: 옆으로 밀리지 않는다 · 13px보다 작은 글자가 없다 · 검정 단추는 한 화면에 하나까지 · 위에 고정되는 도크가 겹치지 않는다 · "null" 같은 빈 값 글자가 없다.
// #129(앱 줄이기) 뒤: 갈 곳 · 일기 · 만난 사람 · 설정 화면은 없어져 지금의 화면(첫 화면 · 지도 · 명함)을 잰다.
// 쓰는 법: node scripts/browser-polish.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<폴더>]  (틀: scripts/lib-browser.mjs)

import { run } from './lib-browser.mjs';

await run({ title: 'polish' }, async (t) => {
  const { page } = await t.phone({ width: 360, height: 740 });
  const URL = t.url;
  const check = t.check;
  const THEMES = ['light', 'dark'];
  const W = 360, H = 740, TABS = 68;

  // 처음 보이는 한 화면의 글자 수(공백 뺀 글자): 제목 · 단추 · 줄 · 설명으로 나눈다. 12px보다 작은 글자 · 회색 면 링크 단추 · 도크도 센다.
  const measure = () => page.evaluate(([vh, tabs]) => {
    const limit = vh - tabs;
    const kindOf = (n) => {
      if (n.closest('h1, h2, h3, .pcard-name, p.big')) return 'title';
      if (n.closest('button, a.btn, a.pick, a.seg, .seg, .chip-go, .pick, .linkish, .tabs, label.choice, input, select, textarea')) return 'button';
      if (n.closest('li, .stop, .entry, .setrow, .stops, .hits, .results')) return 'row';
      return 'note';
    };
    const count = { title: 0, button: 0, row: 0, note: 0 };
    const small = new Set();
    const walker = document.createTreeWalker(document.querySelector('#view'), NodeFilter.SHOW_TEXT);
    for (let t = walker.nextNode(); t; t = walker.nextNode()) {
      const text = t.textContent.replace(/\s+/g, '');
      if (!text) continue;
      const el = t.parentElement;
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      if (r.width === 0 || r.height === 0 || s.visibility === 'hidden' || s.display === 'none' || el.closest('.sr-only, [hidden], svg, .mapx')) continue;
      if (r.top >= limit || r.bottom <= 0) continue;
      count[kindOf(el)] += text.length;
      if (parseFloat(s.fontSize) < 12.99) small.add(`${el.tagName}.${el.className}:${s.fontSize}`.slice(0, 50));
    }
    const bar = document.querySelector('.bar').getBoundingClientRect();
    const h1 = document.querySelector('#view h1');
    const h1s = h1 ? getComputedStyle(h1) : null;
    const prim = [...document.querySelectorAll('#view .btn:not(.ghost)')].filter((n) => { const r = n.getBoundingClientRect(); return r.top < limit && r.bottom > 0 && r.width > 0; }).length;
    const grayLinkChips = [...document.querySelectorAll('#view a.seg, #view a.chip-go')].filter((n) => n.getBoundingClientRect().width > 0).length;
    const docks = [...document.querySelectorAll('#view .dock')].filter((n) => getComputedStyle(n).position === 'sticky').length;
    const brand = getComputedStyle(document.querySelector('.brand')).display !== 'none';
    return { chars: count, total: count.title + count.button + count.row + count.note, small: [...small], barH: Math.round(bar.height), brand, h1: h1 ? { text: h1.textContent.trim().slice(0, 14), px: parseFloat(h1s.fontSize), lines: Math.round(h1.getBoundingClientRect().height / parseFloat(h1s.lineHeight)) } : null, primary: prim, grayLinkChips, stickyDocks: docks };
  }, [H, TABS]);

  await page.goto(URL);
  const picks = await page.evaluate(async () => {
    const d = await (await fetch('data/exhibitors.json')).json();
    const pick = (hall, n) => d.ex.filter((r) => r[7]?.some((b) => b.endsWith(`@${hall}`))).slice(0, n);
    return [...pick('LVCC_N', 3), ...pick('LVCC_C', 2), ...pick('VEN_G', 2)].map((r) => ({ id: r[0], day: 0 }));
  });
  const profile = { nick: '시험', tag: 'stu', line: '로봇과 AI를 보러 가요', github: 'https://github.com/example', discord: 'example' };
  const prepare = ({ theme, state, profile: pf, picks: pk }) => {
    localStorage.clear(); sessionStorage.clear();
    localStorage.setItem('ces2027.theme.v1', JSON.stringify(theme));
    if (state.profile) localStorage.setItem('ces2027.profile.v1', JSON.stringify(pf));
    if (state.picks) localStorage.setItem('ces2027.interests.v1', JSON.stringify(pk));
    if (state.text) localStorage.setItem('ces2027.text.v1', JSON.stringify(state.text));
  };
  // [번호, 이름, 해시, 상태, 지도에서 할 일, 보일 것]
  const SCREENS = [
    ['01', '처음명함', '#/card', {}, null, 'form.nc-form'],
    ['02', '명함QR', '#/card', { profile: true }, null, '.nc-page'],
    ['03', '명함고치기', '#/card/edit', { profile: true }, null, 'form.nc-form'],
    ['04', '첫화면빈', '#/find', { profile: true }, null, '.fc-row'],
    ['05', '첫화면고른회사', '#/find', { profile: true, picks: true }, null, '.fc-group'],
    ['06', '지도캠퍼스', '#/map', { profile: true, picks: true }, null, 'svg.map'],
    ['07', '지도홀', '#/map', { profile: true, picks: true }, 'hall', 'svg.map'],
    ['08', '지도부스', '#/map', { profile: true, picks: true }, 'booth', 'svg.map'],
    ['09', '회사카드', '#/map', { profile: true, picks: true }, 'mapcard', '.sheet .card h2'],
    ['10', '글자가장큼첫화면', '#/find', { profile: true, picks: true, text: 4 }, null, '.fc-group'],
    ['11', '글자가장큼명함', '#/card', { profile: true, text: 4 }, null, '.nc-page'],
  ];
  for (const theme of THEMES) {
    for (const [no, name, hash, state, act, want] of SCREENS) {
      const ko = theme === 'light' ? '밝게' : '어둡게';
      const tag = `${ko} ${no} ${name}`;
      await page.goto('about:blank');
      await page.goto(`${URL}#/card`);
      await page.evaluate(prepare, { theme, state, profile, picks });
      await page.goto('about:blank');
      await page.goto(`${URL}${hash}`);
      await page.waitForTimeout(hash === '#/map' ? 2200 : 900);
      if (act) {
        await page.getByRole('button', { name: '노스', exact: true }).click();
        await page.waitForTimeout(1500);
        if (act === 'booth') await page.evaluate(() => { const m = document.querySelector('#view > .page').mapApi; const c = [...m.spots.values()][0]; m.flyTo(c.x, c.z, 200); });
        if (act === 'mapcard') await page.evaluate(async () => { const m = document.querySelector('#view > .page').mapApi; await m.ensureFull(); const row = [...m.rows.values()].find((r) => r[7]?.[0]?.endsWith('@LVCC_N')); await m.openCompany(row); });
        await page.waitForTimeout(1200);
      }
      await page.locator(want).first().waitFor({ timeout: 15000 });
      await t.shot(page, `8x-${ko}-${no}-${name}`);
      const m = await measure();
      const seen = await page.evaluate(() => ({ wide: document.documentElement.scrollWidth, blank: /(^|\s)(null|undefined|NaN|\[object)(\s|$)/.test(document.querySelector('#view').innerText) }));
      check(seen.wide <= W && !seen.blank, `${tag}: 옆으로 밀리지 않고 "null" 같은 빈 값 글자가 없다 (폭 ${seen.wide})`);
      check(m.small.length === 0, `${tag}: 13px보다 작은 글자가 없다${m.small.length ? ` — ${m.small.slice(0, 4).join(' , ')}` : ''}`);
      check(m.primary <= 1 && m.stickyDocks <= 1, `${tag}: 검정 단추 ${m.primary}개 · 고정 도크 ${m.stickyDocks}개 (하나까지)`);
      if (theme === 'light') t.info(`${no} ${name}: 첫 화면 글자 ${m.total}자 (제목 ${m.chars.title} · 단추 ${m.chars.button} · 줄 ${m.chars.row} · 설명 ${m.chars.note}) · 머리 ${m.barH}px · 제목 ${m.h1 ? `"${m.h1.text}" ${m.h1.px}px ${m.h1.lines}줄` : '없음'}`);
    }
  }
});
