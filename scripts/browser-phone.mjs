// Playwright CLI test: 실제 아이폰(Safari)에서 찾은 것(11/22 폰 확인 1차 1 · 2 · 4 · 5 · 8 · 9 · 10 · 11번, 2차 B · E · F). 360 x 740 · 390 x 780, 밝게 · 어둡게, 글자 기본 · 가장 크게.
// Run with: playwright-cli open about:blank                                      (Chromium)
//           playwright-cli open --browser=webkit --device="iPhone 15" about:blank  (WebKit, 아이폰 기기 프로필)
//           playwright-cli run-code "$(cat scripts/browser-phone.mjs)"
// The app must be served from a stamped dist at http://127.0.0.1:47571/ (자료가 있는 지은 것, 세션 일정 data/sessions.json 포함).
// 안 된 것을 모두 모은 뒤 한 번에 알린다(고치기 전에 무엇이 실패하는지 보려고).
// R77(12/6): 일기 쓰기는 사진 + "이게 뭐였나" 두 칸이 되어 날짜 칸(1번)과 회사 칸의 입력 안내 글(8번)이 없어졌다.
//       그 자리에서는 "튀어나올 날짜 칸이 없다"와 남은 두 칸(사진 넣기 · 이게 뭐였나)이 카드 안쪽 끝을 넘지 않고 칸 이름이 잘리지 않는지를 본다.
//       (날짜 칸이 튀어나오던 것은 iOS Safari만의 일이었다: iOS가 날짜 칸을 content-box로 바꾼다.)
async (page) => {
  const URL = 'http://127.0.0.1:47571/';
  const SHOTS = '';
  const checks = [];
  const check = (ok, what) => { checks.push({ ok: !!ok, what }); };
  const shot = async (name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}${name}` }); };
  const settle = (ms = 500) => page.waitForTimeout(ms);
  const noSideScroll = async (what) => { const W = page.viewportSize().width; check(await page.evaluate((w) => document.documentElement.scrollWidth <= w, W), `${what}: ${W}px 폭에서 옆으로 밀리지 않는다`); };
  const open = async (hash, { theme = 'light', text = 1 } = {}) => {
    await page.evaluate(([t, n]) => { localStorage.setItem('ces2027.theme.v1', JSON.stringify(t)); localStorage.setItem('ces2027.text.v1', JSON.stringify(n)); }, [theme, text]);
    await page.goto('about:blank');
    await page.goto(`${URL}${hash}`);
  };

  for (const [W, H] of [[360, 740], [390, 780]]) {
    await page.setViewportSize({ width: W, height: H });
    await page.goto(URL);
    await page.evaluate(async () => {
      for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
      for (const k of await caches.keys()) await caches.delete(k);
      localStorage.clear(); sessionStorage.clear();
      localStorage.setItem('ces2027.profile.v1', JSON.stringify({ nick: '시험', tag: 'stu', line: '', github: '', discord: '' }));
    });

    // ---- 일기 쓰기: 칸이 카드 밖으로 튀어나오지 않는다(1번) · 칸 이름이 잘리지 않는다(8번) ----
    // R77(12/6): 일기 쓰기는 사진 + "이게 뭐였나" 두 칸. 날짜 칸 · 회사 칸은 없다(날짜는 오늘로 채운다)
    for (const theme of ['light', 'dark']) for (const text of [1, 4]) {
      const tag = `${W}px ${theme === 'light' ? '밝게' : '어둡게'} 글자 ${text}`;
      await open('#/diary/new', { theme, text });
      await page.locator('textarea[name="saw"]').waitFor();
      await page.locator('button.photo-pick').waitFor();
      await settle(300);
      check((await page.evaluate(() => document.documentElement.dataset.theme)) === theme, `${tag} 일기 쓰기: 화면 색이 고른 대로 걸렸다(시험이 다른 색으로 재지 않게)`);
      const m = await page.evaluate(() => {
        const f = document.querySelector('form.form');
        const saw = f.querySelector('textarea[name="saw"]');
        const pick = f.querySelector('button.photo-pick');
        const panel = saw.closest('.panel');
        const ps = getComputedStyle(panel);
        const inner = panel.getBoundingClientRect().right - parseFloat(ps.paddingRight);
        const innerLeft = panel.getBoundingClientRect().left + parseFloat(ps.paddingLeft);
        const label = saw.closest('label').querySelector('.label');
        return {
          dates: f.querySelectorAll('input[type="date"], input[name="date"], input[name="other"], details').length,
          sawRight: saw.getBoundingClientRect().right, pickRight: pick.getBoundingClientRect().right, inner,
          sawLeft: saw.getBoundingClientRect().left, pickLeft: pick.getBoundingClientRect().left, innerLeft,
          sawW: saw.getBoundingClientRect().width, pickW: pick.getBoundingClientRect().width,
          boxSizing: getComputedStyle(saw).boxSizing, pickBox: getComputedStyle(pick).boxSizing,
          name: label.textContent, nameFits: label.scrollWidth <= label.clientWidth + 1 && label.getBoundingClientRect().height > 0,
          ask: pick.querySelector('.photo-ask').textContent, askFits: pick.scrollWidth <= pick.clientWidth + 1,
        };
      });
      // R77(12/6): 튀어나오던 날짜 칸 자체가 없다. 남은 두 칸은 카드 안쪽 끝을 넘지 않고 폭이 서로 같다
      check(m.dates === 0, `${tag} 일기 쓰기: 날짜 칸 · 회사 칸 · "더 적기"가 없다(남은 것 ${m.dates}개)`);
      check(m.sawRight <= m.inner + 0.5 && m.pickRight <= m.inner + 0.5 && m.sawLeft >= m.innerLeft - 0.5 && m.pickLeft >= m.innerLeft - 0.5 && Math.abs(m.sawW - m.pickW) <= 0.5, `${tag} 일기 쓰기: 사진 칸 · 글 칸의 오른쪽 끝(${m.pickRight.toFixed(1)} · ${m.sawRight.toFixed(1)})이 카드 안쪽 끝(${m.inner.toFixed(1)})을 넘지 않고 폭이 서로 같다(${m.pickW.toFixed(1)} · ${m.sawW.toFixed(1)})`);
      check(m.boxSizing === 'border-box' && m.pickBox === 'border-box', `${tag} 일기 쓰기: 두 칸은 border-box다(안쪽 여백이 폭을 넘기지 않게) — 지금 ${m.pickBox} · ${m.boxSizing}`);
      // R77(12/6): 입력 안내 글(회사 칸의 예시 글)이 없어졌다. 칸 이름 "이게 뭐였나"와 큰 칸의 "사진 넣기"가 잘리지 않는지 본다
      check(m.name === '이게 뭐였나' && m.nameFits && m.ask === '사진 넣기' && m.askFits, `${tag} 일기 쓰기: 칸 이름 "${m.name}"과 "${m.ask}"가 잘리지 않는다`);
      await noSideScroll(`${tag} 일기 쓰기`);
      if (W === 360) await shot(`폰확인-${theme === 'light' ? '밝게' : '어둡게'}-${text}-일기쓰기.png`);
    }

    // ---- 세션 일정: 안내 글 줄바꿈(9번) · 줄의 단추 넷(10번) ----
    for (const text of [1, 4]) {
      const tag = `${W}px 글자 ${text}`;
      await open('#/sessions', { text });
      await page.locator('.session').first().waitFor({ timeout: 15000 });
      await settle(300);
      const s = await page.evaluate(() => {
        // 줄이 바뀌는 자리마다 앞 글자가 띄어쓰기인지 본다
        // R77(12/6): 제목 아래 한 줄 설명(.head .lead)을 뺐다. 시각 안내("라스베이거스 시각 · 바뀔 수 있다 · … 받음")는 맨 아래 줄(.foot p)에만 남아 그 글로 본다
        const lead = document.querySelectorAll('.head .lead').length;
        const p = document.querySelector('.foot p');
        const node = p.firstChild; const str = node.textContent; const r = document.createRange();
        const top = (i) => { r.setStart(node, i); r.setEnd(node, i + 1); const b = r.getClientRects()[0]; return b ? Math.round(b.top) : null; };
        const bad = [];
        let last = top(0);
        for (let i = 1; i < str.length; i++) { const t = top(i); if (t === null) continue; if (last !== null && t > last + 2 && !/\s/.test(str[i - 1]) && !/\s/.test(str[i])) bad.push(`${str.slice(Math.max(0, i - 4), i)} / ${str.slice(i, i + 3)}`); last = t; }
        // 단추 넷이 있는 줄(지도 링크가 있는 세션)을 고른다
        const row = [...document.querySelectorAll('.session .row-actions')].find((x) => x.children.length === 4) || document.querySelector('.session .row-actions');
        const bs = [...row.children].map((b) => { const q = b.getBoundingClientRect(); return { t: b.textContent, x: q.left, r: q.right, y: Math.round(q.top), w: q.width, h: q.height }; });
        const gaps = bs.slice(1).map((b, i) => (b.y === bs[i].y ? b.x - bs[i].r : null)).filter((g) => g !== null);
        return { bad, bs, gaps, lead, str };
      });
      check(s.lead === 0 && s.str.includes('라스베이거스 시각'), `${tag} 세션 일정: 제목 아래 한 줄 설명이 없고 시각 안내는 맨 아래 줄에 있다("${s.str.trim()}")`);
      check(s.bad.length === 0, `${tag} 세션 일정: 맨 아래 안내 글이 낱말 가운데서 줄이 바뀌지 않는다${s.bad.length ? ` — ${s.bad.join(' , ')}` : ''}`);
      check(s.bs.length >= 3 && s.bs.every((b) => b.w >= 44 && b.h >= 44), `${tag} 세션 줄의 단추 ${s.bs.map((b) => `${b.t} ${Math.round(b.w)}×${Math.round(b.h)}`).join(' · ')}: 누르는 곳이 44px 이상이다`);
      check(s.gaps.every((g) => g >= 8), `${tag} 세션 줄의 단추 사이가 8px 이상 떨어진다(${s.gaps.map((g) => Math.round(g)).join(' · ')})`);
      await noSideScroll(`${tag} 세션 일정`);
      if (W === 360) await shot(`폰확인-${text}-세션일정.png`);
    }

    // ---- 지도: + 단추(4번) · 찾기 칸 지우기(5번) · 회사 카드(2 · 11번, 닫기 단추) ----
    for (const text of [1, 4]) {
      const tag = `${W}px 글자 ${text}`;
      await open('#/map', { text });
      await page.locator('svg.map').waitFor();
      await settle(1500);
      const ctl = await page.locator('.ctl').first().evaluate((n) => { const c = getComputedStyle(n); return { sel: c.userSelect || c.webkitUserSelect, wsel: c.webkitUserSelect, ta: c.touchAction }; });
      check((ctl.sel === 'none' || ctl.wsel === 'none') && ctl.ta === 'manipulation', `${tag} 지도 + · − 단추: 두 번 눌러도 글자가 선택되지 않는다(user-select ${ctl.sel} · touch-action ${ctl.ta})`);

      // 3번 가리기: 손가락(pointer · touch)으로 끌고 벌리면 지도가 움직인다. 미러링의 쓸기는 바퀴 스크롤이라 이 길을 타지 않는다.
      if (text === 1) {
        const api = (fn) => page.evaluate((src) => { const m = document.querySelector('#view > .page').mapApi; return new Function('m', `return (${src})(m)`)(m); }, fn.toString());
        const fire = (type, id, x, y) => page.evaluate(([t, i, px, py]) => document.querySelector('svg.map').dispatchEvent(new PointerEvent(t, { pointerId: i, clientX: px, clientY: py, bubbles: true, pointerType: 'touch', isPrimary: i === 1 })), [type, id, x, y]);
        const b = await page.locator('svg.map').boundingBox(); const c = { x: b.x + b.width / 2, y: b.y + b.height * 0.55 };
        const mid = () => api((m) => [(m.view[0] + m.view[2]) / 2, (m.view[1] + m.view[3]) / 2, m.view[2] - m.view[0]]);
        const touch = await page.locator('svg.map').evaluate((n) => [getComputedStyle(n).touchAction, getComputedStyle(n.closest('.mapx')).touchAction]);
        const m0 = await mid(); const y0 = await page.evaluate(() => window.scrollY);
        await fire('pointerdown', 1, c.x, c.y);
        for (let i = 1; i <= 8; i++) await fire('pointermove', 1, c.x - i * 10, c.y + i * 6);
        await fire('pointerup', 1, c.x - 80, c.y + 48);
        await settle(500);
        const m1 = await mid();
        check(touch[0] === 'none' && m1[0] - m0[0] > 20 && m0[1] - m1[1] > 10 && Math.abs(m1[2] - m0[2]) < 1 && (await page.evaluate(() => window.scrollY)) === y0, `${tag} 지도 한 손가락 끌기: 지도가 손가락을 따라 움직이고(가로 ${Math.round(m1[0] - m0[0])} · 세로 ${Math.round(m0[1] - m1[1])}칸) 페이지는 그대로다(지도 touch-action ${touch[0]})`);
        await fire('pointerdown', 1, c.x - 30, c.y); await fire('pointerdown', 2, c.x + 30, c.y);
        for (let i = 1; i <= 6; i++) { await fire('pointermove', 1, c.x - 30 - i * 8, c.y); await fire('pointermove', 2, c.x + 30 + i * 8, c.y); }
        await fire('pointerup', 1, c.x - 80, c.y); await fire('pointerup', 2, c.x + 80, c.y);
        await settle(500);
        const m2 = await mid();
        check(m2[2] < m1[2] * 0.75, `${tag} 지도 두 손가락 벌리기: 칸 너비 ${Math.round(m1[2])} → ${Math.round(m2[2])} (가까이)`);
      }

      // 찾기 칸 지우기: 글자가 있을 때만 보이고, 누르면 칸이 비고 결과 줄이 닫힌다
      const input = page.locator('.find-field input');
      const wipe = page.locator('.find-clear');
      const hasWipe = (await wipe.count()) === 1;
      check(hasWipe && !(await wipe.isVisible()), `${tag} 찾기 칸: 글자가 없으면 지우기 단추가 보이지 않는다`);
      await input.fill('Samsung');
      await page.locator('.results .result').first().waitFor({ timeout: 15000 });
      if (hasWipe) {
        const w = await page.evaluate(() => {
          const b = document.querySelector('.find-clear').getBoundingClientRect(); const f = document.querySelector('.find').getBoundingClientRect();
          const t = document.querySelector('.find-tag'); const tb = t.getBoundingClientRect(); const tv = getComputedStyle(t).visibility !== 'hidden' && getComputedStyle(t).display !== 'none' && tb.width > 0;
          const hit = tv && b.left < tb.right && tb.left < b.right && b.top < tb.bottom && tb.top < b.bottom;
          return { w: b.width, h: b.height, inside: b.left >= f.left - 0.5 && b.right <= f.right + 0.5 && b.top >= f.top - 0.5 && b.bottom <= f.bottom + 0.5, hit, label: document.querySelector('.find-clear').getAttribute('aria-label') };
        });
        check((await wipe.isVisible()) && w.w >= 44 && w.h >= 44 && w.inside && !w.hit && !!w.label, `${tag} 찾기 칸: 글자를 넣으면 지우기 단추가 보인다(${Math.round(w.w)}×${Math.round(w.h)}, 칸 안, "비공식"과 겹치지 않음, 이름 "${w.label}")`);
        if (W === 360) await shot(`폰확인-${text}-찾기칸-지우기.png`);
        await wipe.click();
        await settle(200);
        check((await input.inputValue()) === '' && !(await page.locator('.results').isVisible()) && !(await wipe.isVisible()), `${tag} 찾기 칸: 지우기를 누르면 칸이 비고 결과 줄이 닫히고 단추도 사라진다`);
        await input.fill('Samsung');
        await page.locator('.results .result').first().waitFor({ timeout: 15000 });
      }
      await page.locator('.results .result').first().click();
      await page.locator('.sheet .card h2').waitFor({ timeout: 15000 });
      await settle(900);
      const sheet = page.locator('.sheet');
      check((await sheet.getAttribute('data-state')) === 'half', `${tag} 회사 카드가 반쯤 열린다`);
      check(!/(^|\s)(null|undefined)(\s|$)/.test(await page.locator('.sheet-body').innerText()), `${tag} 회사 카드에 "null" 같은 빈 값 글자가 보이지 않는다`);

      // 2번: 카드가 열려 있는 동안 화면(페이지)이 위아래로 밀리지 않는다
      const ob = await page.evaluate(() => getComputedStyle(document.documentElement).overscrollBehaviorY);
      check(ob === 'none', `${tag} 카드가 열려 있으면 페이지의 overscroll-behavior가 none이다(지금 ${ob})`);
      const wheel = (sel, dy) => page.evaluate(([s, d]) => { const ev = new WheelEvent('wheel', { deltaY: d, bubbles: true, cancelable: true }); document.querySelector(s).dispatchEvent(ev); return ev.defaultPrevented; }, [sel, dy]);
      const bodyInfo = await page.evaluate(() => { const b = document.querySelector('.sheet-body'); b.scrollTop = 0; return { more: b.scrollHeight > b.clientHeight + 1 }; });
      check(await wheel('.sheet-body .card h2', -40), `${tag} 카드 글이 맨 위일 때 아래로 쓸면(바퀴) 페이지로 넘기지 않는다`);
      // R74(2026-12-05): 반 높이에서는 카드 속 글이 굴러가지 않고 판이 움직인다(쓸면 거의 다 올라온다). 속 글은 거의 다 올린 뒤에 굴러간다.
      await page.locator('.sheet-grip').click();
      await settle(400);
      const fullInfo = await page.evaluate(() => { const b = document.querySelector('.sheet-body'); b.scrollTop = 0; return { state: document.querySelector('.sheet').dataset.state, more: b.scrollHeight > b.clientHeight + 1, flow: getComputedStyle(b).overflowY }; });
      check(fullInfo.state === 'full' && fullInfo.flow === 'auto' && (!fullInfo.more || !(await wheel('.sheet-body .card h2', 40))), `${tag} 카드를 거의 다 올리면 카드 안 글이 굴러간다(막지 않는다)`);
      void bodyInfo;
      // 손잡이를 아래로 쓸면(바퀴 · 미러링의 쓸기) 한 단계씩 내려간다: 거의 다 → 반 → 한 줄 (R74: 전에는 닫혔다. 이제 카드는 한 줄로 남고 ×로 닫는다)
      const y0 = await page.evaluate(() => window.scrollY);
      const p1 = await wheel('.sheet-grip', -60); const p2 = await wheel('.sheet-grip', -60);
      await settle(400);
      const afterOne = await sheet.getAttribute('data-state');
      await wheel('.sheet-grip', -60); await wheel('.sheet-grip', -60);
      await settle(400);
      check(p1 && p2 && (await page.evaluate(() => window.scrollY)) === y0, `${tag} 손잡이 위에서 쓸어도(바퀴) 페이지가 움직이지 않는다`);
      check(afterOne === 'half' && (await sheet.getAttribute('data-state')) === 'peek', `${tag} 손잡이를 아래로 쓸면(바퀴) 카드가 반으로, 한 번 더 쓸면 한 줄로 줄어든다`);
      // R74: 지도 탭은 쪽이 밀리지 않는다(지도가 화면을 채운다). 전에는 "카드가 닫히면 페이지는 다시 굴러간다"였다.
      await page.locator('.sheet-close').click();
      await settle(400);
      const fixed = await page.evaluate(() => { window.scrollTo(0, 200); const y = window.scrollY; return { y, flow: getComputedStyle(document.documentElement).overflowY, state: document.querySelector('.sheet').dataset.state }; });
      check(fixed.state === 'closed' && fixed.y === 0 && fixed.flow !== 'visible', `${tag} 카드를 닫아도 지도 탭의 쪽은 밀리지 않는다(지도가 화면을 채운다)`);

      // 다시 열어 손가락 끌기(pointer)로도 닫히는지 본다
      const reopen = async () => { await input.fill('Samsung'); await page.locator('.results .result').first().waitFor({ timeout: 15000 }); await page.locator('.results .result').first().click(); await page.locator('.sheet .card h2').waitFor({ timeout: 15000 }); await settle(900); };
      await settle(400);
      await reopen();
      await page.evaluate(() => { const g = document.querySelector('.sheet-grip'); const r = g.getBoundingClientRect(); const f = (t, y) => g.dispatchEvent(new PointerEvent(t, { pointerId: 5, clientX: r.x + 20, clientY: y, bubbles: true })); f('pointerdown', r.y + 10); f('pointermove', r.y + 120); f('pointermove', r.y + 260); f('pointerup', r.y + 260); });
      await settle(400);
      check((await sheet.getAttribute('data-state')) === 'peek', `${tag} 손잡이를 손가락으로 아래로 끌면 카드가 한 줄로 줄어든다(닫기는 ×)`);

      // 11번: 끝까지 펼치면 홀 칩 줄이 카드 위로 비죽 나오지 않는다
      await reopen();
      await page.locator('.sheet-grip').click();
      await settle(500);
      const full = await page.evaluate(() => {
        const s = document.querySelector('.sheet').getBoundingClientRect(); const c = document.querySelector('.chips'); const cb = c.getBoundingClientRect();
        const hidden = getComputedStyle(c).visibility === 'hidden' || getComputedStyle(c).display === 'none';
        return { state: document.querySelector('.sheet').dataset.state, peek: hidden ? 0 : Math.max(0, Math.min(s.top, cb.bottom) - cb.top) };
      });
      check(full.state === 'full' && full.peek === 0, `${tag} 카드를 끝까지 펼치면 홀 칩 줄이 카드 위로 비죽 나오지 않는다(나온 높이 ${Math.round(full.peek)}px)`);
      if (W === 360) await shot(`폰확인-${text}-지도카드-펼침.png`);
      await page.locator('.sheet-grip').click();
      await settle(500);
      check((await page.locator('.chips').evaluate((n) => getComputedStyle(n).visibility)) === 'visible', `${tag} 카드를 반으로 내리면 홀 칩 줄이 다시 보인다`);

      // 카드 닫기 단추: 44px 이상, 손잡이 줄과 겹치지 않고, 누르면 닫힌다
      const shut = page.locator('.sheet-close');
      const hasShut = (await shut.count()) === 1;
      check(hasShut, `${tag} 회사 카드에 닫기 단추가 있다`);
      if (hasShut) {
        const c = await page.evaluate(() => {
          const b = document.querySelector('.sheet-close'); const q = b.getBoundingClientRect(); const bar = document.querySelector('.sheet-bar').getBoundingClientRect(); const h = document.querySelector('.sheet .card h2').getBoundingClientRect(); const s = document.querySelector('.sheet').getBoundingClientRect();
          const over = (a, z) => a.left < z.right && z.left < a.right && a.top < z.bottom && z.top < a.bottom;
          return { w: q.width, h: q.height, label: b.getAttribute('aria-label'), bar: over(q, bar), title: over(q, h), inside: q.right <= s.right + 0.5 && q.top >= s.top - 0.5 };
        });
        check(c.w >= 44 && c.h >= 44 && !!c.label && !c.bar && !c.title && c.inside, `${tag} 카드 닫기 단추: ${Math.round(c.w)}×${Math.round(c.h)}, 이름 "${c.label}", 손잡이 · 제목과 겹치지 않는다`);
        if (W === 360) await shot(`폰확인-${text}-지도카드-닫기.png`);
        await shut.click();
        await settle(400);
        check((await sheet.getAttribute('data-state')) === 'closed', `${tag} 카드 닫기 단추를 누르면 카드가 닫힌다`);
      }

      // ---- 폰 확인 2차: B(카드 위 입력이 뒤의 지도를 움직임 · 글자 선택) · E(다시 열면 맨 위) · F(찾기 결과가 카드 밑에 숨음) ----
      await reopen();
      const view0 = await page.evaluate(() => { const m = document.querySelector('#view > .page').mapApi; return m.view.map((n) => Math.round(n)).join(); });
      const hit = await page.evaluate(() => {
        const map = document.querySelector('svg.map'); const s = document.querySelector('.sheet').getBoundingClientRect();
        const x = s.left + s.width / 2, y = s.top + s.height / 2; // 카드 한가운데(뒤에는 지도가 깔려 있다)
        const p = (t, id, px, py) => map.dispatchEvent(new PointerEvent(t, { pointerId: id, clientX: px, clientY: py, bubbles: true, pointerType: 'touch', isPrimary: true }));
        p('pointerdown', 7, x, y); for (let i = 1; i <= 8; i++) p('pointermove', 7, x - i * 10, y - i * 8); p('pointerup', 7, x - 80, y - 64);
        const w = new WheelEvent('wheel', { deltaY: 120, clientX: x, clientY: y, bubbles: true, cancelable: true }); map.dispatchEvent(w);
        return { prevented: w.defaultPrevented };
      });
      await settle(500);
      const view1 = await page.evaluate(() => { const m = document.querySelector('#view > .page').mapApi; return m.view.map((n) => Math.round(n)).join(); });
      check(view0 === view1 && !hit.prevented, `${tag} 카드 자리에서 시작한 끌기 · 바퀴는 뒤의 지도를 움직이지 않는다(보는 칸 ${view0} → ${view1})`);
      const sel = await page.evaluate(() => { const g = (q) => { for (let n = document.querySelector(q); n; n = n.parentElement) { const c = getComputedStyle(n); const v = c.userSelect || c.webkitUserSelect; if (v && v !== 'auto') return v; } return 'text'; }; /* auto는 부모 값을 따른다 */ return { title: g('.sheet .card h2'), tab: g('.tabs a'), input: g('.find-field input') }; });
      check(sel.title === 'none' && sel.tab === 'none' && sel.input !== 'none', `${tag} 화면 글자는 길게 눌러도 선택되지 않고(카드 제목 ${sel.title} · 탭 ${sel.tab}) 적는 칸은 선택된다(${sel.input})`);
      // E: 카드를 아래까지 굴린 뒤 닫고 다시 열면 맨 위부터 보인다
      const rolled = await page.evaluate(() => { const b = document.querySelector('.sheet-body'); b.scrollTop = 9999; return b.scrollTop; });
      await page.locator('.sheet-close').click();
      await settle(400);
      await reopen();
      const top2 = await page.evaluate(() => document.querySelector('.sheet-body').scrollTop);
      check(top2 === 0, `${tag} 카드를 굴린 뒤(${Math.round(rolled)}px) 닫고 다시 열면 맨 위부터 보인다(굴린 자리 ${top2})`);
      // F: 카드를 끝까지 펼친 채 찾는 글자를 넣으면 카드가 닫히고 결과 줄이 가려지지 않는다
      await page.locator('.sheet-grip').click();
      await settle(500);
      const wasFull = await sheet.getAttribute('data-state');
      await input.fill('Samsung');
      await page.locator('.results .result').first().waitFor({ timeout: 15000 });
      await settle(500);
      const seen = await page.evaluate(() => [...document.querySelectorAll('.results .result')].slice(0, 3).every((r) => { const b = r.getBoundingClientRect(); const top = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return !!top && r.contains(top); }));
      // R74: 찾은 결과는 아래 판에 담긴다(찾기 칸 바로 아래까지 올라온다). 카드는 닫히고 그 자리에 결과가 선다.
      const found = await page.evaluate(() => ({ kind: document.querySelector('.sheet').dataset.kind, card: !!document.querySelector('.sheet .card') }));
      check(wasFull === 'full' && found.kind === 'find' && !found.card && seen, `${tag} 펼친 카드가 있을 때 찾는 글자를 넣으면 카드가 닫히고 판에 찾은 결과가 가려지지 않고 선다`);
      await page.locator('.find-clear').click();
      await settle(200);
      await noSideScroll(`${tag} 지도`);
    }
  }

  // 다음 시험이 가장 큰 글자 · 어둡게로 시작하지 않게 되돌린다
  await page.evaluate(() => { localStorage.removeItem('ces2027.theme.v1'); localStorage.removeItem('ces2027.text.v1'); });

  const failed = checks.filter((c) => !c.ok);
  if (failed.length) throw new Error(`안 됨 ${failed.length}개 / ${checks.length}개\n${failed.map((c) => `- ${c.what}`).join('\n')}`);
  return { ok: true, count: checks.length, checks: checks.map((c) => c.what) };
}
