// 브라우저 시험: 가기 전 준비(#/prep) — 첫 화면 진입 · 갈래 칩(지금 · 일정 · 챙길 것 · 말하기 · 참관 · 정해진 것) · 남은 날 · 다음 할 것 셋 · 접는 묶음 · 뒤로 · 체크 제자리 · 내 줄 · 내 목록 JSON(지어낸 값) · 틀린 꼴 · XSS 방어 · 저장 막힘 경고 · 오프라인 · 화면 읽기/키보드 · 글자 16px 이상 · 너비(320 · 390 · 1280) × 가장 큰 글자 × 밝게/어둡게 대비·줄바꿈·넘침.
// 쓰는 법: node scripts/browser-prep.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<폴더>]
// 남은 날을 재는 화면이라 시계를 2026-12-17 낮(한국 · UTC 모두 같은 날)에 세워 두고 본다.

import { run, SPLIT_WORDS } from './lib-browser.mjs';

const NOW = new Date('2026-12-17T03:00:00Z');

// 쪽 안에서 보이는 글자 가운데 16px보다 작은 것(화면 읽기 전용 글은 뺀다).
const SMALL_TEXT = (root) => {
  const bad = new Set();
  const top = document.querySelector(root);
  const w = document.createTreeWalker(top, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (!n.nodeValue.trim()) continue;
    const p = n.parentElement;
    if (p.closest('.sr-only') || !p.checkVisibility()) continue;
    const fs = parseFloat(getComputedStyle(p).fontSize);
    if (fs < 16) bad.add(`${p.className || p.tagName}:${fs}`);
  }
  return [...bad];
};

await run({ title: 'prep', timeout: 45000 }, async (t) => {
  const check = t.check;
  const open = async (size) => {
    const made = await t.phone({ route: false, ...size });
    await made.page.clock.setFixedTime(NOW);
    return made;
  };
  let { context, page } = await open({ width: 390, height: 844 });
  const settle = (ms = 200) => page.waitForTimeout(ms);
  const cold = async (hash) => { await page.goto('about:blank'); await page.goto(`${t.url}${hash}`); };
  const chips = () => page.evaluate(() => [...document.querySelectorAll('.prep-tabs .seg')].map((b) => b.textContent).join('|'));
  const tabNow = () => page.evaluate(() => document.querySelector('.prep-body')?.dataset.tab);
  const toList = async () => { await cold('#/prep/list'); await page.locator('.prep-page .prep-item').first().waitFor(); };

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
  // 갈래를 다 채운 연습 목록: 떠나는 날 · 날짜가 든 줄 · 접는 갈래 넷. 날짜는 세워 둔 시계(12/17)에 맞춘 지어낸 값이다.
  const FAKE_FULL = {
    이름: '연습용 준비 목록',
    판: 'v3',
    떠나는_날: '2027-01-05',
    떠나는_글: '연습용 모이는 곳 글',
    돌아오는_날: '2027-01-12',
    묶음: [
      {
        id: 'g-a',
        제목: '연습 묶음',
        줄: [
          { id: 'r-far', 글: '나중 연습 줄', 날: '2027-01-03' },
          { id: 'r-none', 글: '날짜 없는 연습 줄' },
          { id: 'r-late', 글: '지난 연습 줄', 날: '2026-12-10', 언제: '12/10까지' },
          { id: 'r-mid', 글: '가운데 연습 줄', 언제: '12/25' },
          { id: 'r-soon', 글: '곧 할 연습 줄', 날: '2026-12-20' },
        ],
      },
    ],
    일정: [
      { id: 's-past', 날: '2026-12-10', 제목: '지난 연습 날', 한줄: '지난 한 줄', 줄: [{ 때: '09:00', 글: '지난 일' }] },
      { id: 's-today', 날: '2026-12-17', 제목: '오늘 연습 날', 한줄: '오늘 한 줄', 줄: [{ 때: '10:30', 글: '연습 집결', 더: '연습 보조 설명' }, { 때: '14:30', 글: '연습 출발' }] },
      { id: 's-flat', 날: '2026-12-20', 제목: '줄 없는 연습 날', 한줄: '접히지 않는 한 줄' },
      { id: 's-later', 날: '2027-01-05', 제목: '나중 연습 날', 줄: [{ 글: '때 없는 줄' }] },
    ],
    말하기: [
      { id: 't-1', 제목: '연습 소개', 한줄: '연습용 한 줄', 줄: [{ 글: 'Hello, this is a practice line.', 더: '안녕하세요, 연습 줄입니다.' }, { 글: '우리말 연습 줄' }] },
    ],
    참관: [
      { id: 'p-1', 날: '2027-01-06', 제목: '연습 홀', 한줄: '연습 세 곳', 줄: [{ 때: '10:00', 글: '가짜회사 · 연습 홀 0000', 더: 'Practice question? (연습 물음)' }] },
    ],
    정해진것: [
      { id: 'o-1', 제목: '연습으로 정해진 것', 한줄: '연습 한 줄', 줄: [{ 글: '연습 규칙 하나', 더: '연습 설명' }] },
    ],
  };

  // 1. 첫 화면 진입 줄 · 탭 수 · 한 번 눌러 「지금」이 열리고(남은 날 · 다음 할 것 셋 · 다음 일정) 뒤로 가면 첫 화면, 기존 자료 보존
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
  check(entry0.text === '가기 전 준비 · 24개 남음' && entry0.w >= 44 && entry0.h >= 44 && entry0.tabs === '지도 일정·준비 내 기록 링크드인',
    `첫 화면 맨 위: "${entry0.text}" (${Math.round(entry0.w)}x${Math.round(entry0.h)}px), 아래 탭은 "${entry0.tabs}"`);

  await page.locator('.fc-prep').click();
  await page.locator('.prep-page .prep-item').first().waitFor();
  const opened = await page.evaluate(() => ({
    hash: location.hash,
    back: !document.getElementById('back').hidden,
    h1: document.querySelector('.prep-page h1')?.textContent,
    tab: document.querySelector('.prep-body')?.dataset.tab,
    dday: document.querySelector('.prep-dday-big')?.textContent,
    sub: document.querySelector('.prep-dday-sub')?.textContent,
    count: document.querySelector('.prep-count')?.textContent,
    next: [...document.querySelectorAll('.prep-item')].map((li) => li.dataset.id),
    day: document.querySelector('.prep-next-what')?.textContent,
    hint: !!document.querySelector('.prep-hint .prep-go-import'),
  }));
  const chips0 = await chips();
  check(opened.hash === '#/prep' && opened.back && opened.h1 === '가기 전 준비' && opened.tab === 'now' && chips0 === '지금|일정|챙길 것|참관',
    `한 번 눌러 준비 쪽이 열림(#/prep): 제목 "${opened.h1}" · 갈래 칩 "${chips0}"(말하기 · 정해진 것은 내 목록에 있을 때만) · 뒤로 단추 있음`);
  check(opened.dday === 'CES 개막까지 20일' && /1\/6 \(수\) ~ 1\/9 \(토\)/.test(opened.sub || '') && opened.next.length === 3
    && opened.count === '24개 가운데 0개 했어요' && /^1\/5 \(화\)/.test(opened.day || '') && opened.hint,
    `지금: "${opened.dday}"(${opened.sub}) · 다음 할 것 ${opened.next.length}줄(${opened.next.join(' · ')}) · "${opened.count}" · 다음 일정 "${opened.day}" · 내 목록 넣기 안내`);

  await page.locator('#back').click();
  await page.waitForFunction(() => location.hash === '#/find' && !!document.querySelector('.fc-page'), null, { timeout: 8000 });
  check((await page.evaluate(() => location.hash)) === '#/find', '뒤로 가기를 누르면 첫 화면(#/find)으로 돌아온다');

  // 1-2. 갈래를 넘겨도 주소만 바뀌고(뒤로 한 번이면 첫 화면), 「모두 보기」는 챙길 것 24줄을 연다
  await page.locator('.fc-prep').click();
  await page.locator('.prep-go-list').click();
  await page.locator('.prep-group').first().waitFor();
  const listOpen = await page.evaluate(() => ({
    hash: location.hash,
    name: document.querySelector('.prep-list-name')?.textContent,
    groups: [...document.querySelectorAll('.prep-group h3')].map((h) => h.textContent),
    items: document.querySelectorAll('.prep-item').length,
    pressed: document.querySelector('.prep-tabs [aria-pressed="true"]')?.textContent,
    top: window.scrollY,
  }));
  check(listOpen.hash === '#/prep/list' && listOpen.name === '가기 전 챙길 것' && listOpen.pressed === '챙길 것' && listOpen.top === 0
    && listOpen.groups.join('|') === '해 두고 가기|가방에 넣기|빠뜨리기 쉬운 것' && listOpen.items === 24,
    `「모두 보기」로 챙길 것(#/prep/list): 3묶음(${listOpen.groups.join(' · ')}) 24줄 · 고른 칩 "${listOpen.pressed}" · 쪽 맨 위에서 시작`);

  await page.locator('.prep-tabs .seg[data-tab="sched"]').click();
  await page.locator('.prep-fold').first().waitFor();
  const sched0 = await page.evaluate(() => ({
    hash: location.hash,
    days: [...document.querySelectorAll('.prep-fold .prep-fold-day')].map((d) => d.textContent),
    open: [...document.querySelectorAll('.prep-fold details')].filter((d) => d.open).length,
    src: document.querySelector('.prep-src')?.textContent,
    link: document.querySelector('.prep-src a')?.getAttribute('href') || '',
  }));
  check(sched0.hash === '#/prep/sched' && sched0.days.join('|') === '1/5 (화)|1/6 (수)|1/7 (목)|1/8 (금)|1/9 (토)' && sched0.open === 1
    && /^\d{4}-\d{2}-\d{2} 확인 · CES 공식/.test(sched0.src || '') && /^https:\/\/www\.ces\.tech\//.test(sched0.link),
    `일정(#/prep/sched) 기본: CES 공식 날짜 ${sched0.days.join(' · ')} · 다음 날 하나만 열림 · 출처 줄 "${sched0.src}"`);

  await page.locator('.prep-tabs .seg[data-tab="plan"]').click();
  await page.locator('.prep-picks').waitFor();
  const plan0 = await page.evaluate(() => ({ hash: location.hash, picks: document.querySelector('.prep-picks')?.textContent, href: document.querySelector('.prep-picks')?.getAttribute('href') }));
  check(plan0.hash === '#/prep/plan' && plan0.picks === '고른 회사 1곳 · 부스 자리 보기' && plan0.href === '#/find',
    `참관(#/prep/plan) 기본: "${plan0.picks}"가 첫 화면(고른 회사)으로 잇는다`);
  await page.locator('#back').click();
  await page.waitForFunction(() => location.hash === '#/find' && !!document.querySelector('.fc-page'), null, { timeout: 8000 });
  check(true, '갈래를 세 번 넘긴 뒤에도 뒤로 한 번이면 첫 화면이다');

  // 주소로 바로 열기 · 모르는 갈래 · 내 목록에 없는 갈래는 「지금」으로
  await cold('#/prep/sched');
  await page.locator('.prep-fold').first().waitFor();
  const direct = await tabNow();
  await cold('#/prep/say');
  await page.locator('.prep-dday-big').waitFor();
  const noSay = await tabNow();
  await cold('#/prep/zzz');
  await page.locator('.prep-dday-big').waitFor();
  const unknown = await tabNow();
  check(direct === 'sched' && noSay === 'now' && unknown === 'now', '주소로 바로 열린다(#/prep/sched) · 내 목록에 없는 갈래(#/prep/say)와 모르는 갈래는 「지금」을 보인다');

  // 2. 줄 전체 눌러 체크 · 글이 옅어지고 위아래로 튀지 않음 · 상태 알림(role=status) · 다 체크하면 "다 챙겼어요"로 작게
  await cold('#/find');
  await page.locator('.fc-prep').click();
  await page.locator('.prep-go-list').click();
  await page.locator('.prep-group').first().waitFor();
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
  check(afterRects[0].checked && beforeRects[0].color !== afterRects[0].color && stayedStill && liveLogs.includes('24개 가운데 1개 했어요'),
    `줄 전체를 눌러 체크하면 글이 옅어지고 자리는 그대로이며(높이·위치 변화 0), 상태 줄이 "${liveLogs.at(-1)}"로 알린다`);

  // 「지금」의 다음 할 것은 안 한 줄만 세어 셋을 보인다(방금 체크한 첫 줄은 빠진다). 거기서 체크해도 줄은 제자리, 셈은 바뀐다.
  await page.locator('.prep-tabs .seg[data-tab="now"]').click();
  await page.locator('.prep-dday-big').waitFor();
  const nowAfter = await page.evaluate(() => [...document.querySelectorAll('.prep-item')].map((li) => li.dataset.id));
  await page.locator('.prep-item .prep-row').first().click();
  await settle(100);
  const nowChecked = await page.evaluate(() => ({ ids: [...document.querySelectorAll('.prep-item')].map((li) => li.dataset.id), count: document.querySelector('.prep-count').textContent, done: document.querySelector('.prep-item').classList.contains('done') }));
  check(nowAfter.length === 3 && !nowAfter.includes(opened.next[0]) && nowChecked.ids.join() === nowAfter.join() && nowChecked.done && nowChecked.count === '24개 가운데 2개 했어요',
    `지금: 체크한 줄은 다음 할 것에서 빠지고(${nowAfter.join(' · ')}), 여기서 체크해도 줄은 제자리 · "${nowChecked.count}"`);

  // 모두 체크했을 때 「지금」은 "다 챙겼어요", 첫 화면 줄도 "다 챙겼어요"로 작아진다(누르는 자리는 44px 이상)
  await page.locator('.prep-tabs .seg[data-tab="list"]').click();
  await page.locator('.prep-group').first().waitFor();
  await page.evaluate(() => { for (const cb of document.querySelectorAll('input.prep-cb')) if (!cb.checked) cb.click(); });
  await page.locator('.prep-tabs .seg[data-tab="now"]').click();
  await page.locator('.prep-alldone').waitFor();
  check((await page.locator('.prep-alldone').textContent()) === '다 챙겼어요' && (await page.locator('.prep-item').count()) === 0, '모두 체크하면 「지금」의 다음 할 것이 "다 챙겼어요" 한 줄이 된다');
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
  await toList();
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
  check((await page.locator('.prep-count').textContent()) === '25개 가운데 3개 했어요', '기본 24개 + 내 줄 1개 = 25개 가운데 3개 했어요');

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
      name: document.querySelector('.prep-list-name').textContent,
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
  check(imported.name === '연습용 챙길 목록' && imported.count === '5개 가운데 3개 했어요' && imported.when === '출발 사흘 전'
    && imported.shortShown && imported.longClamped && !imported.hasSecret
    && imported.checkedIds.includes('linkedin') && imported.checkedIds.includes('passport') && imported.extraText === '연습용 개인 준비물',
    `내 목록 넣기: 목록 이름·언제 표시, 모르는 칸(출처·비공개·만든_이) 무시, 짧은 "더"는 바로 보이고 120자 넘는 "더"는 두 줄로 접힘, 같은 id 체크와 내 줄 유지("${imported.count}")`);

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
  await toList();
  const reopened = await page.evaluate(() => ({
    name: document.querySelector('.prep-list-name').textContent,
    count: document.querySelector('.prep-count').textContent,
    extra: document.querySelector('.prep-removable .prep-title')?.textContent,
  }));
  check(reopened.name === '연습용 챙길 목록' && reopened.count === '5개 가운데 3개 했어요' && reopened.extra === '연습용 개인 준비물',
    `두 번째 열기에도 체크 · 내 줄 · 내 목록이 그대로 남는다 ("${reopened.name}" · "${reopened.count}")`);

  // 파일 고르기로 새 판(v2)을 넣어도 같은 id 체크와 내 줄이 남는다
  await page.locator('.prep-open-import').click();
  await page.locator('.prep-import input[type="file"]').setInputFiles({
    name: 'fake-v2.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(FAKE_V2), 'utf8'),
  });
  await settle(150);
  const afterV2 = await page.evaluate(() => ({
    name: document.querySelector('.prep-list-name').textContent,
    count: document.querySelector('.prep-count').textContent,
    extra: document.querySelector('.prep-removable .prep-title')?.textContent,
  }));
  check(afterV2.name === '연습용 챙길 목록 두 번째 판' && afterV2.count === '4개 가운데 3개 했어요' && afterV2.extra === '연습용 개인 준비물',
    `파일 고르기로 새 판을 넣어도 같은 id(linkedin · passport) 체크와 내 줄이 그대로 남는다 ("${afterV2.count}")`);

  // 4. 틀린 꼴(빈 칸 · JSON 아님 · 묶음 없음 · 글 없음 · 100KB 넘음 · 접는 갈래의 틀린 꼴 넷) + <img onerror> 글자 처리
  await page.locator('.prep-open-import').click();
  const okGroups = [{ id: 'g', 제목: '묶음', 줄: [{ id: 'a', 글: '연습' }] }];
  const badCases = [
    ['빈 칸', '   '],
    ['JSON 아님', '{깨진 JSON'],
    ['묶음 없음', '{"이름":"빈묶음"}'],
    ['글 없음', '{"이름":"글없음","묶음":[{"id":"g","제목":"묶음","줄":[{"id":"a","글":"   "}]}]}'],
    ['100KB 넘음', JSON.stringify({ 이름: '큼', 묶음: [{ id: 'g', 제목: '묶음', 줄: [{ id: 'a', 글: '가'.repeat(40000) }] }] })],
    ['떠나는 날이 날짜가 아님', JSON.stringify({ 묶음: okGroups, 떠나는_날: '1월 5일' })],
    ['줄의 날이 없는 날짜', JSON.stringify({ 묶음: [{ id: 'g', 제목: '묶음', 줄: [{ id: 'a', 글: '연습', 날: '2027-02-30' }] }] })],
    ['일정이 목록이 아님', JSON.stringify({ 묶음: okGroups, 일정: { id: 'x' } })],
    ['접는 묶음에 제목 없음', JSON.stringify({ 묶음: okGroups, 말하기: [{ id: 'x', 줄: [{ 글: '연습' }] }] })],
    ['접는 줄에 글 없음', JSON.stringify({ 묶음: okGroups, 참관: [{ id: 'x', 제목: '연습', 줄: [{ 때: '10:00' }] }] })],
  ];
  for (const [label, raw] of badCases) {
    await page.locator('.prep-paste').fill(raw);
    await page.getByRole('button', { name: '목록 넣기', exact: true }).click();
    const err = await page.evaluate(() => {
      const e = document.querySelector('.prep-import .field-error');
      return { shown: e && !e.hidden, text: e?.textContent || '', name: document.querySelector('.prep-list-name').textContent, count: document.querySelector('.prep-count').textContent };
    });
    check(err.shown && err.text.length > 0 && !err.text.includes('\n') && err.name === '연습용 챙길 목록 두 번째 판' && err.count === '4개 가운데 3개 했어요',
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

  // <img onerror> 같은 태그 글자가 HTML로 실행되지 않고 글자로만 보인다(챙길 줄 · 접는 갈래 모두)
  const XSS_TAG = '<img src=x onerror="window.__xss=1">';
  await page.locator('.prep-paste').fill(JSON.stringify({
    이름: `제목 ${XSS_TAG}`,
    떠나는_날: '2027-01-05',
    떠나는_글: `글 ${XSS_TAG}`,
    묶음: [{ id: 'xss-g', 제목: `묶음 ${XSS_TAG}`, 줄: [{ id: 'linkedin', 글: `줄 ${XSS_TAG}`, 언제: XSS_TAG, 더: `더 ${XSS_TAG}` }] }],
    일정: [{ id: 'xss-s', 날: '2026-12-17', 제목: `날 ${XSS_TAG}`, 한줄: XSS_TAG, 줄: [{ 때: XSS_TAG, 글: `일 ${XSS_TAG}`, 더: XSS_TAG }] }],
    말하기: [{ id: 'xss-t', 제목: XSS_TAG, 줄: [{ 글: XSS_TAG }] }],
  }));
  await page.getByRole('button', { name: '목록 넣기', exact: true }).click();
  const xssList = await page.evaluate((tag) => ({ imgs: document.querySelectorAll('#view img').length, shown: document.querySelector('.prep-item .prep-title')?.textContent === `줄 ${tag}` }), XSS_TAG);
  let xssImgs = xssList.imgs;
  for (const k of ['now', 'sched', 'say']) {
    await page.locator(`.prep-tabs .seg[data-tab="${k}"]`).click();
    await settle(80);
    xssImgs += await page.evaluate(() => { for (const d of document.querySelectorAll('.prep-page details')) d.open = true; return document.querySelectorAll('#view img').length; });
  }
  const xssSafe = await page.evaluate((tag) => ({ ran: window.__xss, fold: document.querySelector('.prep-fmain')?.textContent === tag }), XSS_TAG);
  check(xssSafe.ran === undefined && xssImgs === 0 && xssList.shown && xssSafe.fold, '`<img onerror>` 글자가 HTML로 들어가지 않고 글자로만 보인다(챙길 줄 · 남은 날 · 일정 · 말하기)');

  // "기본 목록으로"로 되돌리기 + 폰에 있던 다른 자료(★ · 명함 · 옛 일기) 보존 확인. 내 목록의 갈래(말하기)도 같이 사라진다.
  await page.locator('.prep-tabs .seg[data-tab="list"]').click();
  await page.locator('.prep-reset').click();
  await page.clock.setFixedTime(new Date(+NOW + 1000)); // 두 번 눌러야 지운다(2026-12-29). 이 폰의 시계는 멈춰 있어 손으로 옮긴다
  await page.locator('.prep-reset').click();
  const resetState = await page.evaluate(() => ({
    name: document.querySelector('.prep-list-name').textContent,
    count: document.querySelector('.prep-count').textContent,
    profile: JSON.parse(localStorage.getItem('ces2027.profile.v1') || 'null')?.nick,
    diary: JSON.parse(localStorage.getItem('ces2027.diary.v1') || '[]')?.[0]?.saw,
    interests: JSON.parse(localStorage.getItem('ces2027.interests.v1') || '[]')?.[0]?.id,
  }));
  const chipsReset = await chips();
  check(resetState.name === '가기 전 챙길 것' && resetState.count === '25개 가운데 3개 했어요' && chipsReset === '지금|일정|챙길 것|참관'
    && resetState.profile === '시험' && resetState.diary === '옛 일기 그대로' && resetState.interests === 'keep-ex',
    `기본 목록으로 되돌리면 24개(+내 줄 1개)로 돌아오고 같은 id 체크가 남으며, 갈래 칩도 기본 넷으로 돌아오고, 명함·일기·★ 자료는 그대로다`);

  // 4-2. 갈래를 다 채운 내 목록(지어낸 값): 칩 여섯 · 남은 날 · 다음 할 것 차례(지남 먼저) · 오늘 일정 · 접는 묶음
  await page.evaluate((doc) => {
    localStorage.removeItem('ces2027.prepDone.v1');
    localStorage.removeItem('ces2027.prepExtra.v1');
    localStorage.setItem('ces2027.prepList.v1', JSON.stringify(doc));
  }, FAKE_FULL);
  await cold('#/prep');
  await page.locator('.prep-dday-big').waitFor();
  const full = await page.evaluate(() => ({
    dday: document.querySelector('.prep-dday-big').textContent,
    sub: document.querySelector('.prep-dday-sub').textContent,
    next: [...document.querySelectorAll('.prep-item')].map((li) => `${li.dataset.id}${li.querySelector('.prep-late') ? '(지남)' : ''}`),
    label: document.querySelector('.prep-next-label')?.textContent,
    what: document.querySelector('.prep-next-what')?.textContent,
    hint: !!document.querySelector('.prep-hint'),
  }));
  const chipsFull = await chips();
  check(chipsFull === '지금|일정|챙길 것|말하기|참관|정해진 것' && full.dday === '출발까지 19일' && full.sub === '연습용 모이는 곳 글'
    && full.next.join('|') === 'r-late(지남)|r-soon|r-mid' && full.label === '오늘 일정' && /오늘 연습 날/.test(full.what || '') && !full.hint,
    `내 목록(갈래 다 채움): 칩 "${chipsFull}" · "${full.dday}"(${full.sub}) · 다음 할 것은 날짜 이른 차례 ${full.next.join(' → ')} · ${full.label} "${full.what}"`);

  // 오늘 일정 카드를 누르면 일정 갈래: 오늘 묶음만 열려 있고 "오늘" 표시, 지난 날은 옅게, 줄 없는 묶음은 접히지 않는 한 줄
  await page.locator('.prep-next-day').click();
  await page.locator('.prep-fold').first().waitFor();
  const sched = await page.evaluate(() => {
    const f = (id) => document.querySelector(`.prep-fold[data-id="${id}"]`);
    return {
      hash: location.hash,
      openIds: [...document.querySelectorAll('.prep-fold')].filter((li) => li.querySelector('details')?.open).map((li) => li.dataset.id).join(),
      todayTag: f('s-today').querySelector('.tag')?.textContent,
      past: f('s-past').classList.contains('past'),
      flat: f('s-flat').classList.contains('flat') && !f('s-flat').querySelector('details'),
      times: [...f('s-today').querySelectorAll('.prep-ftime')].map((x) => x.textContent).join(),
      more: f('s-today').querySelector('.prep-more')?.textContent,
      laterTimed: f('s-later').querySelector('.prep-frows').classList.contains('timed'),
    };
  });
  check(sched.hash === '#/prep/sched' && sched.openIds === 's-today' && sched.todayTag === '오늘' && sched.past && sched.flat
    && sched.times === '10:30,14:30' && sched.more === '연습 보조 설명' && !sched.laterTimed,
    `일정: 오늘 묶음만 열려 있고 "오늘" 표시 · 지난 날은 옅게 · 줄 없는 날은 접히지 않는 한 줄 · 때(${sched.times})와 보조 글이 보인다`);

  // 접힌 묶음은 누르면 펼쳐지고, 다른 갈래에 다녀와도 펼친 채로 남는다. 키보드(Enter)로도 펼친다.
  await page.locator('.prep-fold[data-id="s-later"] summary').click();
  await page.locator('.prep-tabs .seg[data-tab="say"]').click();
  await page.locator('.prep-fold[data-id="t-1"] summary').focus();
  await page.keyboard.press('Enter');
  await settle(80);
  const say = await page.evaluate(() => {
    const li = document.querySelector('.prep-fold[data-id="t-1"]');
    const mains = [...li.querySelectorAll('.prep-fmain')];
    return { open: li.querySelector('details').open, en: mains[0].getAttribute('lang'), ko: mains[1].getAttribute('lang'), text: mains[0].textContent, more: li.querySelector('.prep-more')?.textContent };
  });
  await page.locator('.prep-tabs .seg[data-tab="sched"]').click();
  const keptOpen = await page.evaluate(() => document.querySelector('.prep-fold[data-id="s-later"] details').open);
  check(say.open && say.en === 'en' && say.ko === null && say.text === 'Hello, this is a practice line.' && say.more === '안녕하세요, 연습 줄입니다.' && keptOpen,
    '말하기: 키보드 Enter로 묶음이 펼쳐지고 영어 줄은 lang="en"(화면 읽기가 영어로 읽음) · 뜻이 아래에 보인다 · 펼친 묶음은 갈래를 다녀와도 펼친 채다');

  // 참관 · 정해진 것: 날이 든 참관 묶음은 다음 날이 열려 있고, 맨 끝 칩을 골라도 칩이 화면 안에 보인다
  await page.locator('.prep-tabs .seg[data-tab="plan"]').click();
  const plan = await page.evaluate(() => ({ open: document.querySelector('.prep-fold[data-id="p-1"] details').open, main: document.querySelector('.prep-fold[data-id="p-1"] .prep-fmain').textContent, picks: document.querySelector('.prep-picks:not(.prep-stops)').textContent, hint: !!document.querySelector('.prep-hint') }));
  await cold('#/prep/ot');
  await page.locator('.prep-fold[data-id="o-1"]').waitFor();
  await settle(150);
  const ot = await page.evaluate(() => {
    const on = document.querySelector('.prep-tabs [aria-pressed="true"]');
    const r = on.getBoundingClientRect();
    return { tab: document.querySelector('.prep-body').dataset.tab, pressed: on.textContent, inView: r.left >= 0 && r.right <= innerWidth + 0.5, title: document.querySelector('.prep-fold-title').textContent };
  });
  check(plan.open && plan.main === '가짜회사 · 연습 홀 0000' && plan.picks === '고른 회사 1곳 · 부스 자리 보기' && !plan.hint
    && ot.tab === 'ot' && ot.pressed === '정해진 것' && ot.inView && ot.title === '연습으로 정해진 것',
    `참관: 다음 날 묶음이 열려 있고 고른 회사 링크가 같이 있다 · 정해진 것(#/prep/ot): 주소로 바로 열리고 고른 칩 "${ot.pressed}"이 화면 안에 보인다`);

  // 폰 너비(390px) · 보통 글자에서 쪽 안의 보이는 글자는 모두 16px 이상이다(갈래마다, 묶음을 다 펼치고)
  const smallText = [];
  for (const k of ['now', 'sched', 'list', 'say', 'plan', 'ot']) {
    await page.locator(`.prep-tabs .seg[data-tab="${k}"]`).click();
    await settle(80);
    if (k === 'list') await page.locator('.prep-open-import').click();
    await page.evaluate(() => { for (const d of document.querySelectorAll('.prep-page details')) d.open = true; });
    const bad = await page.evaluate(SMALL_TEXT, '.prep-page');
    if (bad.length) smallText.push(`${k}: ${bad.join(', ')}`);
  }
  check(smallText.length === 0, `390px에서 준비 쪽의 보이는 글자는 갈래 여섯 모두 16px 이상이다${smallText.length ? ` — ${smallText.join(' | ')}` : ''}`);

  // 5. 화면 읽기(진짜 체크 상자 · 상태 알림 · 고른 칩)와 키보드만으로 갈래 넘기기 · 체크 · 내 줄 더하기 · 내 목록 넣기
  await page.evaluate(() => { localStorage.removeItem('ces2027.prepDone.v1'); localStorage.removeItem('ces2027.prepExtra.v1'); localStorage.removeItem('ces2027.prepList.v1'); });
  await cold('#/prep');
  await page.locator('.prep-dday-big').waitFor();
  const group = await page.evaluate(() => {
    const g = document.querySelector('.prep-tabs');
    return { role: g.getAttribute('role'), label: g.getAttribute('aria-label'), pressed: [...g.querySelectorAll('.seg')].map((b) => b.getAttribute('aria-pressed')).join() };
  });
  await page.locator('.prep-tabs .seg[data-tab="list"]').focus();
  await page.keyboard.press('Enter');
  await page.locator('.prep-group').first().waitFor();
  const afterKey = await page.evaluate(() => ({ tab: document.querySelector('.prep-body').dataset.tab, focus: document.activeElement?.dataset.tab, pressed: document.activeElement?.getAttribute('aria-pressed') }));
  check(group.role === 'group' && group.label === '준비 갈래' && group.pressed === 'true,false,false,false' && afterKey.tab === 'list' && afterKey.focus === 'list' && afterKey.pressed === 'true',
    `화면 읽기 · 키보드: 갈래 칩은 이름 있는 묶음("${group.label}")의 누름 단추이고, Enter로 넘기면 고른 칩에 초점이 남는다`);

  const a11yRole = await page.evaluate(() => {
    const cbs = [...document.querySelectorAll('.prep-item input[type="checkbox"]')];
    const status = document.querySelector('.prep-count');
    return { count: cbs.length, firstLabel: cbs[0]?.labels?.[0]?.innerText.split('\n')[0] || '', role: status?.getAttribute('role'), live: status?.getAttribute('aria-live') };
  });
  check(a11yRole.count === 24 && a11yRole.firstLabel.includes('링크드인 다듬기') && a11yRole.role === 'status',
    `화면 읽기: 24개 모두 진짜 체크 상자(input[type=checkbox])이고 라벨("${a11yRole.firstLabel}")과 상태 줄(role="${a11yRole.role}")이 연결되어 있다`);

  // 키보드만으로 체크(Space) · 내 줄 더하기(Enter) · 내 목록 넣기(Enter)
  await page.locator('.prep-item input[type="checkbox"]').first().focus();
  await page.keyboard.press('Space');
  await settle(80);
  check((await page.locator('.prep-item input[type="checkbox"]').first().isChecked()) && (await page.locator('.prep-count').textContent()) === '24개 가운데 1개 했어요',
    '키보드 Space만으로 체크되고 남은 수가 바뀐다');

  await page.locator('.prep-add-input').focus();
  await page.keyboard.type('키보드로 더한 줄');
  await page.keyboard.press('Enter');
  await settle(80);
  check((await page.locator('.prep-count').textContent()) === '25개 가운데 1개 했어요', '키보드만으로 내 줄을 더한다');

  await page.locator('.prep-open-import').focus();
  await page.keyboard.press('Enter');
  await settle(80);
  const focusedPaste = await page.evaluate(() => document.activeElement?.classList.contains('prep-paste'));
  await page.keyboard.insertText(JSON.stringify(FAKE_V1));
  await page.keyboard.press(t.engine === 'webkit' ? 'Alt+Tab' : 'Tab');
  await page.keyboard.press('Enter');
  await settle(100);
  check(focusedPaste && (await page.locator('.prep-list-name').textContent()) === '연습용 챙길 목록', '키보드만으로 내 목록 넣기 칸을 열고 붙여 넣어 적용한다');

  // 「지금」의 "내 목록 넣기"는 챙길 것 갈래로 옮겨 넣는 칸을 연다(기본 목록일 때만 보인다)
  await page.evaluate(() => localStorage.removeItem('ces2027.prepList.v1'));
  await cold('#/prep');
  await page.locator('.prep-go-import').click();
  await page.locator('.prep-paste').waitFor();
  const jump = await page.evaluate(() => ({ hash: location.hash, focus: document.activeElement?.classList.contains('prep-paste'), shown: document.querySelector('.prep-paste').checkVisibility() }));
  check(jump.hash === '#/prep/list' && jump.shown && jump.focus, '「지금」의 "내 목록 넣기"를 누르면 챙길 것 갈래의 넣는 칸이 열리고 초점이 간다');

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

  // 7. 인터넷을 끊고 다시 열어도 준비 쪽이 갈래마다 열리고 체크된다(서비스 워커 오프라인)
  await context.close();
  ({ context, page } = await open({ width: 390, height: 844 }));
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
  const offNow = await page.evaluate(() => ({ dday: document.querySelector('.prep-dday-big')?.textContent, first: document.querySelector('.prep-item')?.dataset.id }));
  await page.locator('.prep-item .prep-row').first().click();
  await cold('#/prep/sched');
  await page.locator('.prep-fold').first().waitFor({ timeout: 10000 });
  const offSched = await page.evaluate(() => ({ days: document.querySelectorAll('.prep-fold').length, src: !!document.querySelector('.prep-src') }));
  await cold('#/prep/plan');
  await page.locator('.prep-picks').waitFor({ timeout: 10000 });
  await cold('#/prep/list');
  await page.locator('.prep-page .prep-item').first().waitFor({ timeout: 10000 });
  const offState = await page.evaluate((id) => ({
    checked: document.querySelector(`.prep-item[data-id="${id}"] input.prep-cb`)?.checked,
    count: document.querySelector('.prep-count')?.textContent,
  }), offNow.first);
  check(offNow.dday === 'CES 개막까지 20일' && offSched.days === 5 && offSched.src && offState.checked === true && offState.count === '24개 가운데 1개 했어요',
    `인터넷을 끊고 다시 열어도 지금("${offNow.dday}") · 일정(${offSched.days}날) · 참관 · 챙길 것이 열리고 체크가 남는다 ("${offState.count}")`);
  t.net.up = true;
  await context.setOffline(false);

  // 8. 너비 320 · 390 · 1280 × 가장 큰 글자 단계(4) × 밝게 · 어둡게: 가로 넘침 0 · 낱말 가운데 줄바꿈 0 · 대비 4.5 이상 · 누르는 곳 44px 이상 (갈래 여섯, 묶음을 다 펼치고)
  const layoutIssues = [];
  await page.evaluate((doc) => {
    localStorage.setItem('ces2027.text.v1', JSON.stringify(4));
    localStorage.setItem('ces2027.prepList.v1', JSON.stringify(doc));
    localStorage.setItem('ces2027.prepDone.v1', JSON.stringify({ linkedin: true }));
    localStorage.setItem('ces2027.prepExtra.v1', JSON.stringify([{ id: 'e1', 글: '내가 더한 연습 항목' }]));
  }, { ...FAKE_FULL, 묶음: [...FAKE_V1.묶음, ...FAKE_FULL.묶음] });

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

      // 준비 쪽 갈래마다(체크됨 + 안 됨 + 언제 + 지남 + 긴 더 + 내 줄 + 내 목록 넣기 펼침 + 접는 묶음 다 펼침) 검사
      await cold('#/prep');
      await page.locator('.prep-dday-big').waitFor();
      for (const k of ['now', 'sched', 'list', 'say', 'plan', 'ot']) {
        if (k !== 'now') await page.locator(`.prep-tabs .seg[data-tab="${k}"]`).click();
        if (k === 'list') await page.locator('.prep-open-import').click();
        await page.evaluate(() => { for (const d of document.querySelectorAll('.prep-page details')) d.open = true; });
        await settle(100);
        const cutPrep = await page.evaluate(SPLIT_WORDS, '.prep-page');
        const audit = await page.evaluate(() => {
          const over = document.documentElement.scrollWidth - document.documentElement.clientWidth;
          const vis = (n) => { const r = n.getBoundingClientRect(); const s = getComputedStyle(n); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && n.checkVisibility(); };
          const small = [...document.querySelectorAll('.prep-page button, .prep-page a, .prep-page summary, .prep-page input.prep-cb, .prep-page label.prep-row')].filter((n) => {
            if (!vis(n)) return false;
            const r = n.getBoundingClientRect();
            return r.width < 43.5 || r.height < 43.5;
          }).map((n) => `${n.tagName}.${n.className}:${Math.round(n.getBoundingClientRect().width)}x${Math.round(n.getBoundingClientRect().height)}`);
          const lum = (c) => {
            const [x, y, z] = c.match(/[\d.]+/g).slice(0, 3).map((v) => { const u = v / 255; return u <= 0.04045 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4; });
            return 0.2126 * x + 0.7152 * y + 0.0722 * z;
          };
          const lowContrast = [];
          const sel = ['h1', 'h2', 'h3', '.prep-count', '.prep-title', '.prep-when', '.prep-late', '.prep-more', '.prep-more-cue', 'button', '.label', '.note', 'a', '.tag',
            '.prep-dday-big', '.prep-dday-sub', '.prep-alldone', '.prep-next-label', '.prep-next-what', '.prep-fold-day', '.prep-fold-title', '.prep-fold-line', '.prep-ftime', '.prep-fmain',
            'input:not(.file-hidden):not(.prep-cb)', 'textarea'].map((s) => `.prep-page ${s}`).join(', ');
          for (const el of document.querySelectorAll(sel)) {
            if (!vis(el)) continue;
            let bgEl = el;
            while (bgEl.parentElement && /, 0\)$|transparent/.test(getComputedStyle(bgEl).backgroundColor)) bgEl = bgEl.parentElement;
            const fg = lum(getComputedStyle(el).color);
            const bg = lum(getComputedStyle(bgEl).backgroundColor);
            const [hi, lo] = fg > bg ? [fg, bg] : [bg, fg];
            const ratio = Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
            if (ratio < 4.5) lowContrast.push(`${el.tagName}.${el.className}(${ratio})`);
          }
          return { over, small, lowContrast: [...new Set(lowContrast)] };
        });
        if (cutPrep.bad.length || audit.over > 0 || audit.small.length || audit.lowContrast.length) {
          layoutIssues.push(`${k} ${W}px ${theme}: 쪼개짐(${cutPrep.bad.join(',')}) 넘침(${audit.over}) 작은칸(${audit.small.join(',')}) 대비(${audit.lowContrast.join(',')})`);
        }
      }
    }
  }
  check(layoutIssues.length === 0,
    `320 · 390 · 1280px × 가장 큰 글자 × 밝게 · 어둡게 × 갈래 여섯: 가로 넘침 0 · 낱말 쪼개짐 0 · 대비 4.5 이상 · 누르는 곳 44px 이상${layoutIssues.length ? ` — ${layoutIssues.join(' | ')}` : ''}`);
});
