// 브라우저 시험: 가기 전 챙길 것(#/prep) — 첫 화면 진입 · 뒤로 · 체크 제자리 · 내 줄 · 내 목록 JSON(지어낸 값) · 틀린 꼴 다섯 · XSS 방어 · 저장 막힘 경고 · 오프라인 · 화면 읽기/키보드 · 너비(320 · 390 · 1280) × 가장 큰 글자 × 밝게/어둡게 대비·줄바꿈·넘침.
// 쓰는 법: node scripts/browser-prep.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<폴더>]

import { run, SPLIT_WORDS } from './lib-browser.mjs';

await run({ title: 'prep', timeout: 45000 }, async (t) => {
  const check = t.check;
  let { context, page } = await t.phone({ width: 390, height: 844 });
  const settle = (ms = 200) => page.waitForTimeout(ms);
  const cold = async (hash) => { await page.goto('about:blank'); await page.goto(`${t.url}${hash}`); };

  // 지어낸 시험용 목록(실제 개인 일정·날짜 없음)
  const LONG_MORE = '시험용 긴 보조 설명입니다. 백이십 자가 넘으면 처음에는 두 줄까지만 보이고 누르면 전체 글이 펼쳐져야 합니다. 전시장 안에서 한 손으로 빠르게 훑어볼 때 목록이 지나치게 길어지지 않도록 두 줄로 줄여 두고 필요할 때만 눌러서 끝까지 읽습니다.';
  const FAKE_V1 = {
    이름: '연습용 챙길 목록',
    판: 'v1',
    비공개: '화면에 안 보임',
    만든_이: '숨은_만든이_표시',
    묶음: [
      {
        id: 'g-before',
        제목: '출발 전에 해 둘 일',
        줄: [
          { id: 'linkedin', 글: '가짜 프로필 정리하기', 언제: '출발 사흘 전', 더: '짧은 보조 설명 한 줄.', 출처: '무시될 출처 칸' },
          { id: 'long-row', 글: '긴 설명이 달린 연습 항목', 언제: '출발 전날', 더: LONG_MORE, 출처: '무시됨' },
        ],
      },
      {
        id: 'g-bag',
        제목: '가방에 챙길 연습 물건',
        줄: [
          { id: 'passport', 글: '연습용 신분증 챙기기', 더: '지갑 안쪽 주머니에 넣는다.' },
          { id: 'cable', 글: '충전 선 두 개', 더: '' },
        ],
      },
    ],
  };
  const FAKE_V2 = {
    이름: '연습용 챙길 목록 두 번째 판',
    판: 'v2',
    묶음: [
      {
        id: 'g-before',
        제목: '출발 전에 해 둘 일',
        줄: [
          { id: 'linkedin', 글: '가짜 프로필 정리하기 (새 판)' },
          { id: 'passport', 글: '연습용 신분증 챙기기 (새 판)' },
          { id: 'extra-item', 글: '새 판에서 더해진 연습 항목', 더: '새로 생긴 줄.' },
        ],
      },
    ],
  };

  // 1. 첫 화면 진입 줄 · 탭 수 · 한 번 눌러 열리고 뒤로 가면 첫 화면, 기존 자료 보존
  await page.goto(t.url);
  await page.locator('.fc-page .fc-prep').waitFor();
  await page.evaluate(() => {
    localStorage.setItem('ces2027.profile.v1', JSON.stringify({ nick: '시험', tag: 'stu' }));
    localStorage.setItem('ces2027.diary.v1', JSON.stringify([{ id: 'd1', company: '가짜회사', saw: '옛 일기 그대로' }]));
    localStorage.setItem('ces2027.interests.v1', JSON.stringify([{ id: 'keep-ex', day: 0 }]));
  });
  await cold('#/find');
  await page.locator('.fc-page .fc-prep').waitFor();

  const entry0 = await page.evaluate(() => {
    const a = document.querySelector('.fc-prep');
    const r = a.getBoundingClientRect();
    return {
      text: a.querySelector('.fc-prep-text')?.textContent,
      w: r.width,
      h: r.height,
      size: parseFloat(getComputedStyle(a).fontSize),
      tabs: [...document.querySelectorAll('.tabs a')].map((x) => x.textContent.trim()).join(' '),
    };
  });
  check(entry0.text === '가기 전 챙길 것 · 22개 남음' && entry0.w >= 44 && entry0.h >= 44 && entry0.tabs === '지도 명함',
    `첫 화면 맨 위: "${entry0.text}" (${Math.round(entry0.w)}x${Math.round(entry0.h)}px), 아래 탭은 "${entry0.tabs}" 둘 그대로`);

  await page.locator('.fc-prep').click();
  await page.locator('.prep-page .prep-item').first().waitFor();
  const opened = await page.evaluate(() => ({
    hash: location.hash,
    back: !document.getElementById('back').hidden,
    h1: document.querySelector('.prep-page h1')?.textContent,
    count: document.querySelector('.prep-count')?.textContent,
    groups: [...document.querySelectorAll('.prep-group h2')].map((h) => h.textContent),
    items: document.querySelectorAll('.prep-item').length,
  }));
  check(opened.hash === '#/prep' && opened.back && opened.h1 === '가기 전 챙길 것' && opened.count === '22개 가운데 0개 했어요'
    && opened.groups.join('|') === '해 두고 가기|가방에 넣기|빠뜨리기 쉬운 것' && opened.items === 22,
    `한 번 눌러 목록 열림(#/prep): 3묶음(${opened.groups.join(' · ')}) 22줄 · "${opened.count}" · 뒤로 단추 있음`);

  await page.locator('#back').click();
  await page.waitForFunction(() => location.hash === '#/find' && !!document.querySelector('.fc-page'), null, { timeout: 8000 });
  check((await page.evaluate(() => location.hash)) === '#/find', '뒤로 가기를 누르면 첫 화면(#/find)으로 돌아온다');

  // 2. 줄 전체 눌러 체크 · 글이 옅어지고 위아래로 튀지 않음 · 상태 알림(role=status) · 다 체크하면 "다 챙겼어요"로 작게
  await page.locator('.fc-prep').click();
  await page.locator('.prep-page .prep-item').first().waitFor();
  await page.evaluate(() => {
    window.__prepLive = [];
    const n = document.querySelector('.prep-count');
    new MutationObserver(() => window.__prepLive.push(n.textContent)).observe(n, { childList: true, characterData: true, subtree: true });
  });
  const beforeRects = await page.evaluate(() => [...document.querySelectorAll('.prep-item')].slice(0, 4).map((li) => {
    const r = li.getBoundingClientRect();
    return { top: Math.round(r.top * 10) / 10, h: Math.round(r.height * 10) / 10, color: getComputedStyle(li.querySelector('.prep-title')).color };
  }));
  // 체크 칸이 아닌 글자 부분을 눌러도 체크된다
  await page.locator('.prep-item .prep-title').first().click();
  await settle(100);
  const afterRects = await page.evaluate(() => [...document.querySelectorAll('.prep-item')].slice(0, 4).map((li) => {
    const r = li.getBoundingClientRect();
    return { top: Math.round(r.top * 10) / 10, h: Math.round(r.height * 10) / 10, color: getComputedStyle(li.querySelector('.prep-title')).color, checked: li.querySelector('input.prep-cb').checked };
  }));
  const liveLogs = await page.evaluate(() => window.__prepLive);
  const stayedStill = beforeRects.every((b, i) => Math.abs(b.top - afterRects[i].top) < 0.5 && Math.abs(b.h - afterRects[i].h) < 0.5);
  check(afterRects[0].checked && beforeRects[0].color !== afterRects[0].color && stayedStill && liveLogs.includes('22개 가운데 1개 했어요'),
    `줄 전체를 눌러 체크하면 글이 옅어지고 자리는 그대로이며(높이·위치 변화 0), 상태 줄이 "${liveLogs.at(-1)}"로 알린다`);

  // 모두 체크했을 때 첫 화면 줄이 "다 챙겼어요"로 작아진다(누르는 자리는 44px 이상)
  await page.evaluate(() => { for (const cb of document.querySelectorAll('input.prep-cb')) if (!cb.checked) cb.click(); });
  await page.locator('#back').click();
  await page.locator('.fc-prep.done').waitFor();
  const entryDone = await page.evaluate(() => {
    const a = document.querySelector('.fc-prep');
    const r = a.getBoundingClientRect();
    return { text: a.querySelector('.fc-prep-text')?.textContent, w: r.width, h: r.height, size: parseFloat(getComputedStyle(a).fontSize) };
  });
  check(entryDone.text === '다 챙겼어요' && entryDone.size < entry0.size && entryDone.w >= 44 && entryDone.h >= 44,
    `모두 체크하면 첫 화면 줄이 "${entryDone.text}"로 작아지고(${entry0.size}px → ${entryDone.size}px) 누르는 자리는 ${Math.round(entryDone.h)}px이다`);

  // 3. 내 줄 더하기 · 지우기 · 내 목록 넣기(붙여 넣기 + 파일 고르기) · 긴 "더" 펼치기 · 두 번째 열기 보존 · 같은 id 체크 보존 · 기본 목록으로
  await page.evaluate(() => localStorage.removeItem('ces2027.prepDone.v1'));
  await cold('#/prep');
  await page.locator('.prep-item').first().waitFor();
  // linkedin · passport 두 개 체크
  await page.locator('.prep-item[data-id="linkedin"] .prep-row').click();
  await page.locator('.prep-item[data-id="passport"] .prep-row').click();
  // 내 줄 둘 더하고 하나는 체크, 하나는 지우기
  await page.locator('.prep-add-input').fill('연습용 개인 준비물');
  await page.locator('.prep-add button[type="submit"]').click();
  await page.locator('.prep-add-input').fill('곧 지울 연습 줄');
  await page.locator('.prep-add button[type="submit"]').click();
  check((await page.locator('#prep-g-extra').count()) === 1 && (await page.locator('.prep-del').count()) === 2, '내 줄을 더하면 목록 끝에 생기고 지우기 단추가 붙는다');
  await page.locator('.prep-del').last().click();
  check((await page.locator('.prep-del').count()) === 1, '내가 더한 줄은 지울 수 있다');
  await page.locator('.prep-removable .prep-row').first().click();
  check((await page.locator('.prep-count').textContent()) === '23개 가운데 3개 했어요', '기본 22개 + 내 줄 1개 = 23개 가운데 3개 했어요');

  // 내 목록 넣기(붙여 넣기)
  await page.locator('.prep-open-import').click();
  await page.locator('.prep-paste').fill(JSON.stringify(FAKE_V1));
  await page.getByRole('button', { name: '목록 넣기', exact: true }).click();
  const imported = await page.evaluate(() => {
    const viewText = document.querySelector('#view').innerText;
    const longItem = document.querySelector('.prep-item[data-id="long-row"]');
    const moreSpan = longItem.querySelector('.prep-more');
    const moreBtn = longItem.querySelector('.prep-more-btn');
    const lh = parseFloat(getComputedStyle(moreSpan).lineHeight);
    return {
      h1: document.querySelector('.prep-page h1').textContent,
      count: document.querySelector('.prep-count').textContent,
      when: document.querySelector('.prep-item[data-id="linkedin"] .prep-when')?.textContent,
      shortShown: !document.querySelector('.prep-item[data-id="linkedin"] .prep-more').classList.contains('clamp'),
      longClamped: moreSpan.classList.contains('clamp') && moreSpan.clientHeight <= lh * 2.4 && moreBtn.getAttribute('aria-expanded') === 'false',
      longH0: moreSpan.clientHeight,
      hasSecret: /화면에 안 보임|무시될 출처 칸|숨은_만든이_표시/.test(viewText),
      checkedIds: [...document.querySelectorAll('.prep-item')].filter((li) => li.querySelector('input.prep-cb').checked).map((li) => li.dataset.id),
      extraText: document.querySelector('.prep-removable .prep-title')?.textContent,
    };
  });
  check(imported.h1 === '연습용 챙길 목록' && imported.count === '5개 가운데 3개 했어요' && imported.when === '출발 사흘 전'
    && imported.shortShown && imported.longClamped && !imported.hasSecret
    && imported.checkedIds.includes('linkedin') && imported.checkedIds.includes('passport') && imported.extraText === '연습용 개인 준비물',
    `내 목록 넣기: 제목·언제 표시, 모르는 칸(출처·비공개·만든_이) 무시, 짧은 "더"는 바로 보이고 120자 넘는 "더"는 두 줄로 접힘, 같은 id 체크와 내 줄 유지("${imported.count}")`);

  // 긴 "더"를 누르면 체크는 바뀌지 않고 펼쳐진다
  await page.locator('.prep-item[data-id="long-row"] .prep-more-btn').click();
  const expanded = await page.evaluate(() => {
    const li = document.querySelector('.prep-item[data-id="long-row"]');
    const moreSpan = li.querySelector('.prep-more');
    return {
      open: li.querySelector('.prep-more-btn').getAttribute('aria-expanded') === 'true' && !moreSpan.classList.contains('clamp'),
      h1: moreSpan.clientHeight,
      checked: li.querySelector('input.prep-cb').checked,
    };
  });
  check(expanded.open && expanded.h1 > imported.longH0 && !expanded.checked, `120자 넘는 "더"를 누르면 펼쳐지고(${imported.longH0}px → ${expanded.h1}px) 체크는 바뀌지 않는다`);

  // 두 번째 열기(새로 열기): 체크 · 내 줄 · 내 목록이 그대로 남는다
  await cold('#/prep');
  await page.locator('.prep-item').first().waitFor();
  const reopened = await page.evaluate(() => ({
    h1: document.querySelector('.prep-page h1').textContent,
    count: document.querySelector('.prep-count').textContent,
    extra: document.querySelector('.prep-removable .prep-title')?.textContent,
  }));
  check(reopened.h1 === '연습용 챙길 목록' && reopened.count === '5개 가운데 3개 했어요' && reopened.extra === '연습용 개인 준비물',
    `두 번째 열기에도 체크 · 내 줄 · 내 목록이 그대로 남는다 ("${reopened.h1}" · "${reopened.count}")`);

  // 파일 고르기로 새 판(v2)을 넣어도 같은 id 체크와 내 줄이 남는다
  await page.locator('.prep-open-import').click();
  await page.locator('.prep-import input[type="file"]').setInputFiles({
    name: 'fake-v2.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(FAKE_V2), 'utf8'),
  });
  await settle(150);
  const afterV2 = await page.evaluate(() => ({
    h1: document.querySelector('.prep-page h1').textContent,
    count: document.querySelector('.prep-count').textContent,
    extra: document.querySelector('.prep-removable .prep-title')?.textContent,
  }));
  check(afterV2.h1 === '연습용 챙길 목록 두 번째 판' && afterV2.count === '4개 가운데 3개 했어요' && afterV2.extra === '연습용 개인 준비물',
    `파일 고르기로 새 판을 넣어도 같은 id(linkedin · passport) 체크와 내 줄이 그대로 남는다 ("${afterV2.count}")`);

  // 4. 틀린 꼴 다섯(빈 칸 · JSON 아님 · 묶음 없음 · 글 없음 · 100KB 넘음) + <img onerror> 글자 처리
  await page.locator('.prep-open-import').click();
  const badCases = [
    ['빈 칸', '   '],
    ['JSON 아님', '{깨진 JSON'],
    ['묶음 없음', '{"이름":"빈묶음"}'],
    ['글 없음', '{"이름":"글없음","묶음":[{"id":"g","제목":"묶음","줄":[{"id":"a","글":"   "}]}]}'],
    ['100KB 넘음', JSON.stringify({ 이름: '큼', 묶음: [{ id: 'g', 제목: '묶음', 줄: [{ id: 'a', 글: '가'.repeat(40000) }] }] })],
  ];
  for (const [label, raw] of badCases) {
    await page.locator('.prep-paste').fill(raw);
    await page.getByRole('button', { name: '목록 넣기', exact: true }).click();
    const err = await page.evaluate(() => {
      const e = document.querySelector('.prep-import .field-error');
      return { shown: e && !e.hidden, text: e?.textContent || '', h1: document.querySelector('.prep-page h1').textContent, count: document.querySelector('.prep-count').textContent };
    });
    check(err.shown && err.text.length > 0 && !err.text.includes('\n') && err.h1 === '연습용 챙길 목록 두 번째 판' && err.count === '4개 가운데 3개 했어요',
      `틀린 꼴(${label}): 한 줄 설명("${err.text}")이 나오고 지금 목록은 그대로다`);
  }
  // 파일로 100KB 넘는 것을 골랐을 때도 한 줄 설명
  await page.locator('.prep-import input[type="file"]').setInputFiles({
    name: 'huge.json',
    mimeType: 'application/json',
    buffer: Buffer.alloc(105 * 1024, 0x61),
  });
  await settle(100);
  check(await page.locator('.prep-import .field-error').isVisible(), '100KB 넘는 파일 고르기도 한 줄 설명으로 거절한다');

  // <img onerror> 같은 태그 글자가 HTML로 실행되지 않고 글자로만 보인다
  const XSS_TAG = '<img src=x onerror="window.__xss=1">';
  await page.locator('.prep-paste').fill(JSON.stringify({
    이름: `제목 ${XSS_TAG}`,
    묶음: [{ id: 'xss-g', 제목: `묶음 ${XSS_TAG}`, 줄: [{ id: 'linkedin', 글: `줄 ${XSS_TAG}`, 언제: XSS_TAG, 더: `더 ${XSS_TAG}` }] }],
  }));
  await page.getByRole('button', { name: '목록 넣기', exact: true }).click();
  const xssSafe = await page.evaluate((tag) => ({
    ran: window.__xss,
    imgs: document.querySelectorAll('#view img').length,
    shown: document.querySelector('.prep-item .prep-title')?.textContent === `줄 ${tag}`,
  }), XSS_TAG);
  check(xssSafe.ran === undefined && xssSafe.imgs === 0 && xssSafe.shown, '`<img onerror>` 글자가 HTML로 들어가지 않고 글자로만 보인다');

  // "기본 목록으로"로 되돌리기 + 폰에 있던 다른 자료(★ · 명함 · 옛 일기) 보존 확인
  await page.locator('.prep-reset').click();
  const resetState = await page.evaluate(() => ({
    h1: document.querySelector('.prep-page h1').textContent,
    count: document.querySelector('.prep-count').textContent,
    profile: JSON.parse(localStorage.getItem('ces2027.profile.v1') || 'null')?.nick,
    diary: JSON.parse(localStorage.getItem('ces2027.diary.v1') || '[]')?.[0]?.saw,
    interests: JSON.parse(localStorage.getItem('ces2027.interests.v1') || '[]')?.[0]?.id,
  }));
  check(resetState.h1 === '가기 전 챙길 것' && resetState.count === '23개 가운데 3개 했어요'
    && resetState.profile === '시험' && resetState.diary === '옛 일기 그대로' && resetState.interests === 'keep-ex',
    `기본 목록으로 되돌리면 22개(+내 줄 1개)로 돌아오고 같은 id 체크가 남으며, 명함·일기·★ 자료는 그대로다`);

  // 5. 화면 읽기(진짜 체크 상자 · 상태 알림)와 키보드만으로 체크 · 내 줄 더하기 · 내 목록 넣기
  await page.evaluate(() => { localStorage.removeItem('ces2027.prepDone.v1'); localStorage.removeItem('ces2027.prepExtra.v1'); localStorage.removeItem('ces2027.prepList.v1'); });
  await cold('#/prep');
  await page.locator('.prep-item').first().waitFor();
  const a11yRole = await page.evaluate(() => {
    const cbs = [...document.querySelectorAll('.prep-item input[type="checkbox"]')];
    const status = document.querySelector('.prep-count');
    return { count: cbs.length, firstLabel: cbs[0]?.labels?.[0]?.innerText.split('\n')[0] || '', role: status?.getAttribute('role'), live: status?.getAttribute('aria-live') };
  });
  check(a11yRole.count === 22 && a11yRole.firstLabel.includes('링크드인 다듬기') && a11yRole.role === 'status',
    `화면 읽기: 22개 모두 진짜 체크 상자(input[type=checkbox])이고 라벨("${a11yRole.firstLabel}")과 상태 줄(role="${a11yRole.role}")이 연결되어 있다`);

  // 키보드만으로 체크(Space) · 내 줄 더하기(Enter) · 내 목록 넣기(Enter)
  await page.locator('.prep-item input[type="checkbox"]').first().focus();
  await page.keyboard.press('Space');
  await settle(80);
  check((await page.locator('.prep-item input[type="checkbox"]').first().isChecked()) && (await page.locator('.prep-count').textContent()) === '22개 가운데 1개 했어요',
    '키보드 Space만으로 체크되고 남은 수가 바뀐다');

  await page.locator('.prep-add-input').focus();
  await page.keyboard.type('키보드로 더한 줄');
  await page.keyboard.press('Enter');
  await settle(80);
  check((await page.locator('.prep-count').textContent()) === '23개 가운데 1개 했어요', '키보드만으로 내 줄을 더한다');

  await page.locator('.prep-open-import').focus();
  await page.keyboard.press('Enter');
  await settle(80);
  const focusedPaste = await page.evaluate(() => document.activeElement?.classList.contains('prep-paste'));
  await page.keyboard.insertText(JSON.stringify(FAKE_V1));
  await page.keyboard.press(t.engine === 'webkit' ? 'Alt+Tab' : 'Tab');
  await page.keyboard.press('Enter');
  await settle(100);
  check(focusedPaste && (await page.locator('.prep-page h1').textContent()) === '연습용 챙길 목록', '키보드만으로 내 목록 넣기 칸을 열고 붙여 넣어 적용한다');

  // 6. 저장이 막히면 지금 앱의 경고 꼴(.note.warn, 굵은 경고색 · 대비 4.5 이상)로 알린다
  await page.evaluate(() => {
    window.__origSet = Storage.prototype.setItem;
    Storage.prototype.setItem = () => { throw new DOMException('막힘', 'QuotaExceededError'); };
  });
  await page.locator('.prep-item .prep-row').nth(1).click();
  const warnStyle = await page.evaluate(() => {
    Storage.prototype.setItem = window.__origSet;
    const w = document.querySelector('.prep-page .note.warn');
    const i = document.createElement('i'); i.style.color = 'var(--warn)'; document.body.append(i); const want = getComputedStyle(i).color; i.remove();
    return { shown: w && !w.hidden, text: w?.textContent || '', color: getComputedStyle(w).color, want, weight: Number(getComputedStyle(w).fontWeight) };
  });
  check(warnStyle.shown && warnStyle.color === warnStyle.want && warnStyle.weight >= 700,
    `저장이 막히면 경고 꼴(.note.warn, 굵기 ${warnStyle.weight})로 알린다: "${warnStyle.text}"`);

  // 7. 인터넷을 끊고 다시 열어도 목록이 열리고 체크된다(서비스 워커 오프라인)
  await context.close();
  ({ context, page } = await t.phone({ width: 390, height: 844 }));
  await page.goto(`${t.url}#/find`);
  await page.waitForFunction(() => document.querySelector('.fc-saved')?.dataset.saved === 'ready', null, { timeout: 60000 });
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker?.controller, null, { timeout: 15000 });
  await context.setOffline(true);
  t.net.up = false;
  await cold('#/find');
  await page.locator('.fc-prep').waitFor({ timeout: 10000 });
  await page.locator('.fc-prep').click();
  await page.locator('.prep-page .prep-item').first().waitFor({ timeout: 10000 });
  await page.locator('.prep-item .prep-row').first().click();
  await cold('#/prep');
  await page.locator('.prep-page .prep-item').first().waitFor({ timeout: 10000 });
  const offState = await page.evaluate(() => ({
    checked: document.querySelector('.prep-item input.prep-cb')?.checked,
    count: document.querySelector('.prep-count')?.textContent,
  }));
  check(offState.checked === true && offState.count === '22개 가운데 1개 했어요', `인터넷을 끊고 다시 열어도 목록이 열리고 체크가 남는다 ("${offState.count}")`);
  t.net.up = true;
  await context.setOffline(false);

  // 8. 너비 320 · 390 · 1280 × 가장 큰 글자 단계(4) × 밝게 · 어둡게: 가로 넘침 0 · 낱말 가운데 줄바꿈 0 · 대비 4.5 이상 · 누르는 곳 44px 이상
  const layoutIssues = [];
  await page.evaluate((doc) => {
    localStorage.setItem('ces2027.text.v1', JSON.stringify(4));
    localStorage.setItem('ces2027.prepList.v1', JSON.stringify(doc));
    localStorage.setItem('ces2027.prepDone.v1', JSON.stringify({ linkedin: true }));
    localStorage.setItem('ces2027.prepExtra.v1', JSON.stringify([{ id: 'e1', 글: '내가 더한 연습 항목' }]));
  }, FAKE_V1);

  for (const W of [320, 390, 1280]) {
    await page.setViewportSize({ width: W, height: 800 });
    for (const theme of ['light', 'dark']) {
      await page.evaluate((th) => localStorage.setItem('ces2027.theme.v1', JSON.stringify(th)), theme);
      // 첫 화면 진입 줄 검사
      await cold('#/find');
      await page.locator('.fc-prep').waitFor();
      await settle(120);
      const cutFind = await page.evaluate(SPLIT_WORDS, '.fc-prep');
      const overFind = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if (cutFind.bad.length || overFind > 0) layoutIssues.push(`첫화면 ${W}px ${theme}: 쪼개짐(${cutFind.bad.join(',')}) 넘침(${overFind})`);

      // 챙길 것 화면(체크됨 + 안 됨 + 언제 + 긴 더 + 내 줄 + 내 목록 넣기 펼침) 검사
      await cold('#/prep');
      await page.locator('.prep-item').first().waitFor();
      await page.locator('.prep-open-import').click();
      await settle(120);
      const cutPrep = await page.evaluate(SPLIT_WORDS, '.prep-page');
      const audit = await page.evaluate(() => {
        const over = document.documentElement.scrollWidth - document.documentElement.clientWidth;
        const vis = (n) => { const r = n.getBoundingClientRect(); const s = getComputedStyle(n); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && n.checkVisibility(); };
        const small = [...document.querySelectorAll('.prep-page button, .prep-page a, .prep-page input.prep-cb, .prep-page label.prep-row')].filter((n) => {
          if (!vis(n)) return false;
          const r = n.getBoundingClientRect();
          return r.width < 43.5 || r.height < 43.5;
        }).map((n) => `${n.tagName}.${n.className}:${Math.round(n.getBoundingClientRect().width)}x${Math.round(n.getBoundingClientRect().height)}`);
        const lum = (c) => {
          const [x, y, z] = c.match(/[\d.]+/g).slice(0, 3).map((v) => { const u = v / 255; return u <= 0.04045 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4; });
          return 0.2126 * x + 0.7152 * y + 0.0722 * z;
        };
        const lowContrast = [];
        for (const el of document.querySelectorAll('.prep-page h1, .prep-page h2, .prep-count, .prep-title, .prep-when, .prep-more, .prep-more-cue, .prep-page button, .prep-page .label, .prep-page .note, .prep-page input:not(.file-hidden):not(.prep-cb), .prep-page textarea')) {
          if (!vis(el)) continue;
          let bgEl = el;
          while (bgEl.parentElement && /, 0\)$|transparent/.test(getComputedStyle(bgEl).backgroundColor)) bgEl = bgEl.parentElement;
          const fg = lum(getComputedStyle(el).color);
          const bg = lum(getComputedStyle(bgEl).backgroundColor);
          const [hi, lo] = fg > bg ? [fg, bg] : [bg, fg];
          const ratio = Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
          if (ratio < 4.5) lowContrast.push(`${el.tagName}.${el.className}(${ratio})`);
        }
        return { over, small, lowContrast };
      });
      if (cutPrep.bad.length || audit.over > 0 || audit.small.length || audit.lowContrast.length) {
        layoutIssues.push(`목록 ${W}px ${theme}: 쪼개짐(${cutPrep.bad.join(',')}) 넘침(${audit.over}) 작은칸(${audit.small.join(',')}) 대비(${audit.lowContrast.join(',')})`);
      }
    }
  }
  check(layoutIssues.length === 0,
    `320 · 390 · 1280px × 가장 큰 글자 × 밝게 · 어둡게: 가로 넘침 0 · 낱말 쪼개짐 0 · 대비 4.5 이상 · 누르는 곳 44px 이상${layoutIssues.length ? ` — ${layoutIssues.join(' | ')}` : ''}`);
});
