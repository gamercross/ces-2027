// 브라우저 시험: 글자 크기 네 단계(다시 짓기 7단계). 360 · 390px 폰 크기, 밝게.
// #129(앱 줄이기) 뒤: 설정 화면이 없어져 글자 크기는 명함 화면 맨 아래에서 고른다. 화면도 지금 있는 것(첫 화면 · 지도 · 명함)을 본다.
// 쓰는 법: node scripts/browser-text.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<폴더>]  (틀: scripts/lib-browser.mjs)

import { run, SPLIT_WORDS } from './lib-browser.mjs';

const NAMES = ['기본', '크게', '더 크게', '가장 크게'];
const RATIO = [1, 1.15, 1.3, 1.5];

await run({ title: 'text', timeout: 45000 }, async (t) => {
  const check = t.check;
  const { page } = await t.phone({ width: 360, height: 740 });
  // 판이 다 올라와 멈춘 뒤에 잰다: 글자마다 자리를 재는 동안 판이 미끄러지면 같은 줄의 글자도 다른 줄로 보인다.
  const landed = async () => {
    await page.waitForTimeout(150);
    await page.waitForFunction(() => new Promise((done) => { const top = () => document.querySelector('.sheet').getBoundingClientRect().top; const a = top(); setTimeout(() => done(top() === a), 120); }), null, { timeout: 5000 }).catch(() => {});
  };
  const settle = (ms = 600) => page.waitForTimeout(ms);
  const cold = async (hash) => { await page.goto('about:blank'); await page.goto(`${t.url}${hash}`); };

  // 화면 하나를 살핀다: 가로 넘침 · 글자 잘림 · 누르는 곳 · 탭이 안 가림
  const audit = (what, W) => page.evaluate(([label, w]) => {
    const view = document.querySelector('#view');
    const tabs = document.querySelector('.tabs').getBoundingClientRect();
    const scrollers = (n) => { for (let p = n; p && p !== document.body; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll') return true; } return false; };
    const visible = (n) => { const r = n.getBoundingClientRect(); const s = getComputedStyle(n); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && n.checkVisibility(); };
    const side = document.documentElement.scrollWidth > w;
    // 글자 잘림: 글자를 담은 칸이 안의 글보다 좁은데 가로로 밀리지도 않는 것(말줄임 · 숨김)
    const clipped = [...view.querySelectorAll('*')].filter((n) => {
      // 적는 칸(input · textarea)은 긴 글이 칸 안에서 밀리는 것이 정상이라 세지 않는다.
      if (!visible(n) || scrollers(n) || n.closest('svg, canvas, .mapx, input, textarea')) return false;
      const s = getComputedStyle(n);
      if (!(s.overflowX === 'hidden' || s.overflowX === 'clip' || s.textOverflow === 'ellipsis')) return false;
      if (s.display.includes('webkit-box') || n.classList.contains('sr-only')) return false;
      return n.scrollWidth > n.clientWidth + 1;
    }).map((n) => `${n.tagName}.${n.className}`.slice(0, 40));
    const small = [...view.querySelectorAll('button, a.btn, a.pick, a.seg, a.fc-go, a.fc-route-btn')].filter((n) => { if (!visible(n) || n.closest('.mapx, .pcard-back[hidden]')) return false; const r = n.getBoundingClientRect(); return r.height < 43.5 || r.width < 43.5; }).map((n) => `${n.tagName}.${n.className}:${Math.round(n.getBoundingClientRect().width)}x${Math.round(n.getBoundingClientRect().height)}`);
    // 맨 아래까지 내려 마지막 내용이 탭에 가리는지. 지도 칸 안의 것은 칸의 아래 끝까지만 센다(R74: 칸 밖으로 나간 만큼은 잘려 안 보인다).
    window.scrollTo(0, document.documentElement.scrollHeight);
    const last = [...view.querySelectorAll('.page > *, .page > * > *')].filter(visible).map((n) => { const b = n.getBoundingClientRect().bottom; const box = n.closest('.mapx'); return box ? Math.min(b, box.getBoundingClientRect().bottom) : b; }).sort((a, b) => b - a)[0] || 0;
    return { label, side, clipped: [...new Set(clipped)], small: [...new Set(small)], hidden: Math.round(last - tabs.top), docW: document.documentElement.scrollWidth };
  }, [what, W]);

  await page.goto(t.url);
  const interests = await page.evaluate(async () => {
    const d = await (await fetch('data/exhibitors.json')).json();
    const pick = (hall, n) => d.ex.filter((r) => r[7]?.some((b) => b.endsWith(`@${hall}`))).slice(0, n);
    return [...pick('LVCC_N', 3), ...pick('LVCC_C', 2), ...pick('VEN_G', 2)].map((r) => ({ id: r[0], day: 0 }));
  });
  await page.evaluate((it) => {
    localStorage.clear(); sessionStorage.clear();
    localStorage.setItem('ces2027.theme.v1', JSON.stringify('light'));
    localStorage.setItem('ces2027.profile.v1', JSON.stringify({ nick: '시험', tag: 'stu', line: '한 줄 소개가 조금 길어도 괜찮다', github: 'https://github.com/example', discord: 'example' }));
    localStorage.setItem('ces2027.interests.v1', JSON.stringify(it));
  }, interests);

  // 1. 명함 화면 맨 아래: 글자 크기 네 칩, 고르면 바로 바뀌고 폰에 남는다
  await cold('#/card');
  await page.locator('.textsegs .seg').first().waitFor();
  const chipNames = await page.locator('.textsegs .seg').allTextContents();
  check(chipNames.join(',') === NAMES.join(','), `글자 크기 칩 넷(${chipNames.join(' · ')})`);
  const group = await page.locator('.textsegs').evaluate((n) => `${n.getAttribute('role')}:${n.getAttribute('aria-label')}`);
  check(group === 'group:글자 크기', `칩 묶음의 이름은 "글자 크기"다 (${group})`);
  const dataText = () => page.evaluate(() => document.documentElement.getAttribute('data-text'));
  const bodyPx = () => page.evaluate(() => parseFloat(getComputedStyle(document.body).fontSize));
  check((await dataText()) === '1' && Math.round(await bodyPx()) === 16, `처음은 기본(100%, 본문 ${await bodyPx()}px)`);
  for (let n = 2; n <= 4; n++) {
    await page.locator('.textsegs .seg').nth(n - 1).click();
    await settle(200);
    const px = await bodyPx();
    check((await dataText()) === String(n) && Math.abs(px - 16 * RATIO[n - 1]) < 0.6, `"${NAMES[n - 1]}"를 누르면 바로 적용(본문 ${px.toFixed(1)}px = ${RATIO[n - 1] * 100}%)`);
  }
  check((await page.evaluate(() => localStorage.getItem('ces2027.text.v1'))) === '4', '고른 단계는 폰에 남는다(ces2027.text.v1)');
  // 첫 그림 전에 걸린다: 새로 열면 첫 줄이 이미 그 단계다(문서 머리의 스크립트가 정한다)
  await cold('#/card');
  await page.locator('.textsegs .seg').first().waitFor();
  check((await dataText()) === '4' && (await page.locator('.textsegs .seg[aria-pressed="true"]').textContent()) === '가장 크게', '다시 열어도 그대로이고 칩도 맞는다');
  check(await page.evaluate(() => { const s = document.querySelector('script[src="theme.js"]'); return !!s && s.parentElement.tagName === 'HEAD' && !s.async && !s.defer && s.type !== 'module'; }), 'theme.js가 문서 머리에서 막고 돌아 첫 그림 전에 단계를 건다');
  const wrap = await page.locator('.textsegs').evaluate((n) => getComputedStyle(n).flexWrap);
  check(wrap === 'wrap' && (await page.locator('.textsegs .seg').first().evaluate((n) => n.getBoundingClientRect().width)) < 200, '큰 단계에서는 글자 크기 칩이 접힌다');

  // 2. 네 단계 × (360 · 390) × 화면: 가로 넘침 0 · 글자 잘림 0 · 누르는 곳 44px · 탭이 안 가림
  const screens = [['첫 화면', '#/find', '.fc-group', null], ['지도', '#/map', 'svg.map', null], ['지도 회사 카드', '#/map', 'svg.map', 'mapcard'], ['명함 QR', '#/card', '.nc-page', null], ['명함 고치기', '#/card/edit', 'form.nc-form', null]];
  const problems = [];
  let audited = 0;
  for (const [W, H] of [[360, 740], [390, 780]]) {
    await page.setViewportSize({ width: W, height: H });
    for (let n = 1; n <= 4; n++) {
      await page.evaluate((v) => localStorage.setItem('ces2027.text.v1', JSON.stringify(v)), n);
      for (const [ko, hash, want, extra] of screens) {
        await cold(hash);
        await page.locator(want).first().waitFor();
        await settle(extra === 'mapcard' ? 1500 : 500);
        if (extra === 'mapcard') { await page.getByRole('button', { name: '노스', exact: true }).click(); await settle(1500); await page.evaluate(async () => { const m = document.querySelector('#view > .page').mapApi; await m.ensureFull(); const row = [...m.rows.values()].find((r) => r[7]?.[0]?.endsWith('@LVCC_N')); await m.openCompany(row); }); await settle(900); }
        if (W === 360 && n === 4) await t.shot(page, `124-text4-${audited}`);
        const r = await audit(`${W}px ${NAMES[n - 1]} ${ko}`, W);
        audited++;
        const bad = [];
        if (r.side) bad.push(`가로로 밀림(${r.docW}px)`);
        if (r.clipped.length) bad.push(`글자 잘림 ${r.clipped.join(',')}`);
        if (r.small.length) bad.push(`작은 누름 ${r.small.slice(0, 3).join(',')}`);
        if (!extra && r.hidden > 2) bad.push(`탭에 가림 ${r.hidden}px`);
        if (bad.length) problems.push(`${r.label}: ${bad.join(' / ')}`);
      }
    }
  }
  check(problems.length === 0, `네 단계 × 360 · 390px × 화면 다섯(${audited}가지): 가로 넘침 0 · 글자 잘림 0 · 누르는 곳 44px 이상 · 탭이 안 가림${problems.length ? ` — 문제 ${problems.length}: ${problems.slice(0, 6).join(' | ')}` : ''}`);

  // 3. 첫 화면의 글은 낱말 가운데서 줄이 바뀌지 않는다. 다섯 너비 × 네 단계 × (고른 회사 있음 · 인터넷 끊김의 안내까지 · 고른 것 없음 · 못 찾음).
  const split = [];
  let looked = 0, words = 0;
  for (const W of [320, 360, 390, 430, 1280]) {
    await page.setViewportSize({ width: W, height: 780 });
    for (let n = 1; n <= 4; n++) {
      for (const [ko, picks] of [['고른 회사 있음', interests], ['고른 것 없음', []]]) {
        await page.evaluate(([v, it]) => { localStorage.setItem('ces2027.text.v1', JSON.stringify(v)); localStorage.setItem('ces2027.interests.v1', JSON.stringify(it)); }, [n, picks]);
        await cold('#/find');
        await page.locator(picks.length ? '.fc-group' : '.fc-row').first().waitFor();
        // 인터넷이 없을 때만 보이는 줄("구글맵 오프라인 지도를…")도 같이 본다
        await page.evaluate(() => document.documentElement.setAttribute('data-offline', ''));
        if (!picks.length) { await page.locator('.fc-input').fill('zzqq'); await page.locator('.fc-clear').waitFor(); }
        await settle(120);
        const cut = await page.evaluate(SPLIT_WORDS, '.fc-page');
        const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        looked++; words += cut.n;
        if (!cut.n || cut.bad.length || over > 0) split.push(`${W}px ${NAMES[n - 1]} ${ko}: ${cut.bad.slice(0, 3).join(' , ') || (cut.n ? '' : '본 글 없음')}${over > 0 ? ` 넘침 ${over}px` : ''}`);
      }
    }
  }
  check(split.length === 0, `첫 화면 ${looked}가지(너비 다섯 × 글자 네 단계 × 고름 있음 · 없음, 글 ${words}덩이): 낱말 쪼개짐 0 · 가로 넘침 0${split.length ? ` — 문제 ${split.length}: ${split.slice(0, 6).join(' | ')}` : ''}`);

  // 4. 지도 탭의 안내 글과 회사 카드도 낱말 가운데서 줄이 바뀌지 않는다. 다섯 너비 × 네 단계(20화면).
  const mapTargets = await page.evaluate(async () => {
    const d = await (await fetch('data/exhibitors.json')).json();
    const two = d.ex.find((r) => r[1] === 'Abbott') || d.ex.find((r) => r[7]?.length === 2);
    const one = d.ex.find((r) => r[7]?.length === 1 && /@LVCC_N$/.test(r[7][0]));
    const ven = d.ex.find((r) => r[7]?.some((b) => /@VEN_/.test(b)));
    return [one[0], two[0], ven?.[0]].filter(Boolean);
  });
  const mapSplit = [];
  let mapScreens = 0, mapWords = 0;
  for (const W of [320, 360, 390, 430, 1280]) {
    await page.setViewportSize({ width: W, height: 780 });
    for (let n = 1; n <= 4; n++) {
      await page.evaluate((v) => {
        localStorage.removeItem('ces2027.mapHint.v1');
        localStorage.removeItem('ces2027.mapRough.v1');
        localStorage.removeItem('ces2027.where.v1');
        localStorage.setItem('ces2027.text.v1', JSON.stringify(v));
      }, n);
      await cold('#/map');
      await page.locator('svg.map').waitFor();
      await settle(300);
      await page.evaluate(() => {
        document.documentElement.setAttribute('data-offline', '');
        document.querySelector('#view > .page').mapApi.menu('full');
      });
      await landed();
      const cutMenu = await page.evaluate(SPLIT_WORDS, '.mapx');
      let over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      const bad = new Set(cutMenu.bad);
      let cnt = cutMenu.n;
      for (const id of mapTargets) {
        await page.evaluate(async (exId) => {
          const m = document.querySelector('#view > .page').mapApi;
          await m.ensureFull();
          await m.openCompany(m.rows.get(exId));
          m.sheet.setState('full');
        }, id);
        await landed();
        const cutCard = await page.evaluate(SPLIT_WORDS, '.mapx');
        const overCard = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        cutCard.bad.forEach((b) => bad.add(b));
        cnt += cutCard.n;
        if (overCard > over) over = overCard;
      }
      mapScreens++; mapWords += cnt;
      if (!cnt || bad.size || over > 0) mapSplit.push(`${W}px ${NAMES[n - 1]}: ${[...bad].slice(0, 3).join(' , ') || (cnt ? '' : '본 글 없음')}${over > 0 ? ` 넘침 ${over}px` : ''}`);
    }
  }
  check(mapSplit.length === 0, `지도 탭 안내 글 · 회사 카드 ${mapScreens}화면(너비 다섯 × 글자 네 단계, 글 ${mapWords}덩이): 낱말 쪼개짐 0 · 가로 넘침 0${mapSplit.length ? ` — 문제 ${mapSplit.length}: ${mapSplit.slice(0, 6).join(' | ')}` : ''}`);
});
