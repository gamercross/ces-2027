// Playwright CLI test for 다시 짓기 6단계: 일기 + 만난 사람. 360 x 740 폰 크기, 밝게.
// Run with: playwright-cli open about:blank
//           playwright-cli run-code "$(cat scripts/browser-diary.mjs)"
// The app must be served from a stamped dist at http://127.0.0.1:47571/ (자료가 있는 지은 것).
// SHOTS를 채우면(레포 바탕의 상대 경로) 일기 · 만난 사람 카드 · 명함 받기 · 일기 쓰기 · 빈 화면 그림을 그 폴더에 남긴다.
async (page) => {
  const URL = 'http://127.0.0.1:47571/';
  const SHOTS = '';
  const checks = [];
  const check = (ok, what) => {
    checks.push({ ok, what });
    if (!ok) throw new Error(`안 됨: ${what}`);
  };
  const shot = async (name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}${name}` }); };
  const settle = (ms = 500) => page.waitForTimeout(ms);
  const noSideScroll = async (what) => { const W = page.viewportSize().width; check(await page.evaluate((w) => document.documentElement.scrollWidth <= w, W), `${what}: ${W}px 폭에서 옆으로 밀리지 않는다`); };
  const gh = (id) => ({ kind: 'github', url: `https://github.com/${id}`, label: `github.com/${id}`, key: `github:${id}` });

  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(URL);
  await page.evaluate(async () => { for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister(); for (const k of await caches.keys()) await caches.delete(k); localStorage.clear(); sessionStorage.clear(); });
  // 비어 있을 때 먼저
  await page.evaluate(() => { localStorage.setItem('ces2027.theme.v1', JSON.stringify('light')); localStorage.setItem('ces2027.profile.v1', JSON.stringify({ nick: '시험', tag: 'stu', line: '', github: '', discord: '' })); localStorage.setItem('ces2027.paper.v1', JSON.stringify({ has: true, asked: '2026-11-22', remindOn: '2027-01-01' })); });
  await page.goto('about:blank');
  await page.goto(`${URL}#/diary`);
  await page.locator('.met').waitFor();
  await settle();
  check((await page.locator('.met h2').textContent()).includes('0명') && (await page.locator('.met .note').first().textContent()).includes('아직 없다'), '비었을 때: "만난 사람 0명"과 한 줄 안내가 있다');
  // R77(12/6): 일기가 0개일 때의 시작 안내 글은 뺐다. 검정 "일기 쓰기" 단추와 아래의 듣기 · 대화 붙여넣기 줄만 남는다
  check((await page.getByText('일기 0개', { exact: false }).count()) === 0 && (await page.locator('.listpage .stops').count()) === 0 && (await page.locator('.dock .btn').textContent()).trim() === '일기 쓰기', '비었을 때: 시작 안내 글과 날짜 묶음 없이 검정 "일기 쓰기" 단추가 있다');
  // R77(12/6): 듣기 · 대화 붙여넣기는 일기 쓰기 폼에서 일기 탭 맨 아래 줄(›)로 옮겼다
  const goRows = await page.locator('.listpage li.setrow.go').evaluateAll((ns) => ns.map((n) => ({ name: n.querySelector('.setrow-main b').textContent, href: n.querySelector('a.rowgo')?.getAttribute('href'), label: n.querySelector('a.rowgo')?.getAttribute('aria-label'), h: Math.round(n.querySelector('a.rowgo')?.getBoundingClientRect().height || 0) })));
  check(goRows.map((r) => `${r.name}>${r.href}>${r.label}`).join(' | ') === '듣기>#/listen>듣기 열기 | 대화 붙여넣기>#/talk>대화 붙여넣기 열기' && goRows.every((r) => r.h >= 44), `일기 탭 맨 아래에 "듣기" · "대화 붙여넣기" 줄이 있고 누르는 곳이 44px 이상이다(${goRows.map((r) => `${r.name} ${r.h}px`).join(' · ')})`);
  await shot('110-diary-empty.png');

  // 만난 사람 넷 · 일기 셋을 넣는다
  await page.evaluate(async () => {
    const d = await (await fetch('data/exhibitors.json')).json();
    const r = d.ex.find((x) => x[7]?.[0]?.endsWith('@LVCC_N'));
    const g = (id) => ({ kind: 'github', url: `https://github.com/${id}`, label: `github.com/${id}`, key: `github:${id}` });
    localStorage.setItem('ces2027.people.v1', JSON.stringify([
      { id: 'p1', nick: '민수', links: [g('minsu')], met: '2027-01-06', company: r[1], exId: r[0], booth: r[7][0], note: '로봇 팔 이야기' },
      { id: 'p2', nick: '', links: [g('suah')], met: '2027-01-07', company: '', exId: '', booth: '', note: '' },
      { id: 'p3', nick: '재엽', links: [{ kind: 'discord', url: '', label: 'jy#1', key: 'discord:jy#1' }], met: '2027-01-06', company: '', exId: '', booth: '', note: '' },
      { id: 'p4', nick: '하나', links: [g('hana')], met: '2027-01-05', company: '', exId: '', booth: '', note: '' },
    ]));
    localStorage.setItem('ces2027.diary.v1', JSON.stringify([
      { id: 'e1', date: '2027-01-06', exId: r[0], company: r[1], booth: r[7][0], saw: '로봇 팔이 컵을 집는 시연을 봤다', felt: '', for: ['stu'], sent: null },
      { id: 'e2', date: '2027-01-06', exId: '', company: '', booth: '', saw: '이름 모를 부스의 센서', felt: '해 볼 것 하나', for: [], sent: null },
      { id: 'e3', date: '2027-01-07', exId: '', company: '삼성', booth: '', saw: '냉장고', felt: '', for: ['job'], sent: '2027-01-07T01:00:00Z' },
    ]));
  });
  await page.reload();
  await page.locator('.met .stops .stop').first().waitFor();
  await settle();

  // 1. 첫 묶음 = 만난 사람
  const heading = (await page.locator('.met h2').textContent()).trim();
  check(heading === '만난 사람 4명', `첫 묶음은 "${heading}"`);
  const names = await page.locator('.met .stops .stop .name').allTextContents();
  check(names.length === 3 && names.includes('하나') === false, `최근 세 명이 보인다(가장 오래된 한 명은 전체 목록에서)(${names.join(' · ')})`);
  check((await page.locator('.met a[href="#/people"]').textContent()).includes('전체 4명'), '"전체 4명"이 있다');
  check((await page.locator('.met a[href="#/people/new"]').count()) === 1, '"명함 받기"가 묶음 머리에 있다');
  check((await page.locator('.segs').count()) === 0, '맨 위 회색 단추 셋(듣기 · 대화 칸 · 만난 사람)이 없다');
  const metBottom = await page.locator('.met').evaluate((n) => Math.round(n.getBoundingClientRect().bottom));
  check(metBottom < 740 - 68, `첫 화면(스크롤 전)에 만난 사람 묶음이 다 보인다(묶음 아래 ${metBottom}px, 탭 위 ${740 - 68}px)`);
  check((await page.locator('.dock .btn').count()) === 1 && (await page.locator('.dock .btn').textContent()).trim() === '일기 쓰기', '검정 단추는 "일기 쓰기" 하나');
  const small = await page.locator('.stops .stop button, .stops .stop a, .met .pick').evaluateAll((ns) => ns.filter((n) => { const r = n.getBoundingClientRect(); return r.height < 43.5 || r.width < 43.5; }).length);
  check(small === 0, '줄과 묶음의 누르는 곳은 모두 44px 이상');
  await noSideScroll('일기');
  await shot('111-diary.png');

  // 2. 만난 사람 카드
  await page.locator('.met .stops .stop-open').first().click();
  await page.locator('.pcard').waitFor();
  await settle(300);
  const pn = (await page.locator('.pcard-name').textContent()).trim();
  check(pn.length > 0 && (await page.locator('.pcard .contact').count()) >= 1, `카드에 이름(${pn})과 연락처가 있다`);
  check((await page.locator('.pcard button', { hasText: '고치기' }).count()) === 1 && (await page.locator('.pcard button', { hasText: '지우기' }).count()) === 1, '카드에 고치기 · 지우기가 있다');
  await noSideScroll('만난 사람 카드');
  await shot('112-person-card.png');
  // 고치기 → 메모를 바꿔 저장
  await page.locator('.pcard button', { hasText: '고치기' }).click();
  await page.locator('.pcard input[name=nick]').fill('민수형');
  await page.locator('.pcard button', { hasText: '저장' }).click();
  await settle(300);
  check((await page.locator('.pcard-name').textContent()).trim() === '민수형', '고치기: 이름이 바뀐다');
  await page.getByRole('button', { name: '닫기', exact: true }).click();
  check((await page.locator('.met .stops .name').allTextContents()).includes('민수형'), '닫으면 목록에도 바뀐 이름이 보인다');

  // 3. 일기 줄 → 일기 카드
  const dayHeads = await page.locator('.listpage section.panel > h2').allTextContents();
  check(dayHeads.includes('2027-01-07') && dayHeads.includes('2027-01-06') && !dayHeads.some((t) => /개/.test(t)), `날짜 묶음 제목은 날짜 하나(${dayHeads.join(' / ')})`);
  await page.locator('.stops .stop-open', { hasText: '로봇 팔이 컵을' }).click();
  await page.locator('.pcard').waitFor();
  check((await page.locator('.pcard').textContent()).includes('로봇 팔이 컵을 집는 시연을 봤다'), '일기 줄을 누르면 본 것 전체가 카드에 보인다');
  await shot('113-entry-card.png');
  await page.getByRole('button', { name: '닫기', exact: true }).click();

  // 4. 보내기는 한 줄 띠
  const band = (await page.locator('.band h2').textContent()).trim();
  check(band === '보내지 않은 일기 2개', `보내기 띠: ${band}`);
  check((await page.locator('.band .pick').count()) === 2, '띠에 보내기 · 글로 복사 둘뿐이다');

  // 5. 명함 받기: 붙여넣으면 바로 저장되고 "무슨 대화를 했나" 한 줄 칸이 뜬다(R61, 11/26. 전에는 "이름 적기" 카드). 같은 사람은 다시 만들지 않는다
  await page.locator('.met a[href="#/people/new"]').click();
  await page.getByRole('button', { name: '주소 붙여넣기', exact: true }).waitFor();
  check((await page.locator('h1').textContent()).trim() === '남의 명함 받기', '남의 명함 받기 화면');
  check((await page.locator('.panel h2').count()) === 0, '구획 제목(카메라 / 손으로 / 읽은 주소 / 이 사람)이 없다');
  await page.getByRole('button', { name: '주소 붙여넣기', exact: true }).click();
  await page.locator('.paste input[name=addr]').fill('https://github.com/newone');
  await page.locator('.paste button[type=submit]').click();
  await page.locator('.pcard').waitFor();
  check((await page.locator('.pcard .pcard-tools-title').first().textContent()).includes('무슨 대화를 했나'), '붙여넣자 바로 저장되고 "무슨 대화를 했나" 한 줄 칸이 뜬다');
  const saved1 = await page.evaluate(() => JSON.parse(localStorage.getItem('ces2027.people.v1')).length);
  check(saved1 === 5, `한 줄을 적기 전에 이미 폰에 남았다(${saved1}명)`);
  await shot('114-people-new.png');
  await page.locator('.pcard button', { hasText: '넘기기' }).click();
  await page.locator('.paste input[name=addr]').fill('github.com/newone');
  await page.locator('.paste button[type=submit]').click();
  await page.locator('.pcard').waitFor();
  const saved2 = await page.evaluate(() => JSON.parse(localStorage.getItem('ces2027.people.v1')).length);
  check(saved2 === 5 && (await page.locator('p[role=status]', { hasText: '이미 있다' }).count()) >= 1, '같은 사람을 다시 읽으면 새 줄 없이 "이미 있다"');
  await page.getByRole('button', { name: '닫기', exact: true }).click();
  await noSideScroll('명함 받기');

  // 6. 전체 목록(찾기 칸은 여섯 명부터)
  await page.goto(`${URL}#/people`);
  await page.locator('.stops .stop').first().waitFor();
  check((await page.locator('.stops .stop').count()) === 5 && (await page.locator('h2').first().textContent()).includes('5명'), '전체 목록 5명');
  await noSideScroll('만난 사람 전체');

  // 7. 일기 쓰기: 사진이나 글 하나면 저장된다
  await page.goto(`${URL}#/diary/new`);
  await page.locator('textarea[name=saw]').waitFor();
  await shot('115-diary-new.png');
  // R77(12/6): 일기 쓰기는 사진 + "이게 뭐였나" 두 칸. "더 적기"와 그 안의 칸(회사 · 날짜 · 푸는 문제 · 느낀 점 · 누구에게 · 듣기 · 대화)은 없앴다
  // (11/24에는 "본 것" 칸 + 접힌 "더 적기"였고, 그 전에는 칸 아홉이 다 보이고 저장은 화면 밖 y 945 ~ 971이었다)
  // 보이는 것을 센다: 숨긴 것(사진이 없을 때의 "사진 빼기")은 checkVisibility()가 거짓이다. 단추는 이름(aria-label)이 있으면 그것으로 적는다
  const formNow = () => page.evaluate(() => {
    const tabs = innerHeight - document.querySelector('.tabs').offsetHeight;
    const seen = (x) => x.checkVisibility() && x.getBoundingClientRect().width > 0;
    const f = document.querySelector('form.form');
    const save = [...f.querySelectorAll('button')].find((b) => b.textContent === '폰에 남기기').getBoundingClientRect();
    const who = f.querySelector('.diary-who');
    return { more: f.querySelectorAll('details').length, who: who && !who.hidden ? who.textContent : '',
      // 옛 칸: 회사 고르기 · 회사 적기 · 날짜 · 푸는 문제 · 느낀 점 · 누구에게 · 폼 안의 링크(듣기 · 대화)
      old: [...f.querySelectorAll('select, a, input:not(.file-hidden), textarea:not([name=saw])')].map((x) => x.name || x.textContent.trim()),
      label: f.querySelector('textarea[name=saw]').labels[0]?.querySelector('.label')?.textContent || '',
      taps: [...f.querySelectorAll('textarea, input:not(.file-hidden), select, button, a, summary')].filter(seen).map((x) => (x.matches('textarea, input, select') ? x.name : x.getAttribute('aria-label') || x.textContent.trim())),
      saveY: Math.round(save.top + save.height / 2 + scrollY), saveOn: save.top >= 0 && save.bottom <= tabs, saveW: Math.round(save.width), saveH: Math.round(save.height),
      small: [...f.querySelectorAll('textarea, input:not(.file-hidden), select, button, a, summary, label.choice')].filter((x) => seen(x) && x.getBoundingClientRect().height < 43.5).length,
      blacks: [...document.querySelectorAll('.btn:not(.ghost)')].filter(seen).length, side: document.documentElement.scrollWidth > innerWidth };
  });
  const FOUR = '사진 넣기 · saw · 폰에 남기기 · 그만두기';
  let f = await formNow();
  // R77(12/6): 첫 화면이 곧 전부다. 누르는 곳은 사진 넣기 · 이게 뭐였나 · 폰에 남기기 · 그만두기 넷
  check(f.taps.join(' · ') === FOUR && f.label === '이게 뭐였나' && f.saveOn && f.blacks === 1 && f.small === 0 && f.who === '', `일기 쓰기: 사진 넣기 · 이게 뭐였나 · 폰에 남기기 · 그만두기뿐이고(${f.taps.length}곳, 전 14곳), 회사 줄은 없고, "폰에 남기기"(${f.saveW} × ${f.saveH}, 가운데 y ${f.saveY})가 굴리지 않고 보인다`);
  await shot('205-diary-short-360.png');
  // R77(12/6): "더 적기"를 펴 보던 자리 — 이제 "더 적기"도, 그 안의 옛 칸도 폼에 없다
  check(f.more === 0 && f.old.length === 0 && !f.side, `쓰는 칸은 사진 + "이게 뭐였나" 둘뿐이고 "더 적기"와 옛 칸(회사 · 날짜 · 누구의 어떤 문제를 푸나 · 느낀 점 · 누구에게 · 듣기 · 대화)이 없다(남은 옛 칸 ${f.old.length}개)`);
  // R77(12/6): 사진도 글도 없을 때만 막는다(전에는 "본 것을 한 줄 적는다")
  await page.locator('button[type=submit]').click();
  check((await page.locator('.error:not([hidden])').count()) === 1 && (await page.locator('.error[role=alert]').textContent()) === '사진을 넣거나 한 줄 적는다.' && (await page.locator('textarea[name=saw]').getAttribute('aria-invalid')) === 'true', '사진도 글도 없이 남기면 "사진을 넣거나 한 줄 적는다."로 막힌다');
  await page.locator('textarea[name=saw]').fill('테스트 한 줄');
  check((await page.locator('.error:not([hidden])').count()) === 0, '글을 적으면 막힌 글이 사라진다');
  // 적던 글은 폰에 남는다
  await page.goto('about:blank');
  await page.goto(`${URL}#/diary/new`);
  await page.locator('textarea[name=saw]').waitFor();
  check((await page.locator('textarea[name=saw]').inputValue()) === '테스트 한 줄', '앱을 닫았다 열어도 적던 글이 돌아온다');
  // R77(12/6): 적던 글 초안에는 회사 번호 · 회사 이름 · 글만 남는다(느낀 점 · 푸는 문제 칸이 없다)
  const draftKeys = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('ces2027.diaryDraft.v1')) || {}).sort().join(','));
  check(draftKeys === 'byName,exId,saw', `적던 글 초안은 exId · byName · saw만 담는다(${draftKeys})`);
  // R77(12/6): 듣기 · 대화 붙여넣기는 일기 쓰기 안에 없다(일기 탭 맨 아래 줄로 옮겼다 — 맨 위 "비었을 때"에서 본다)
  check((await page.locator('form.form a[href^="#/listen"]').count()) === 0 && (await page.locator('form.form a[href^="#/talk"]').count()) === 0, '듣기 · 대화 붙여넣기 링크는 일기 쓰기 안에 없다');
  await noSideScroll('일기 쓰기');
  await page.locator('button[type=submit]').click();
  await page.locator('.met').waitFor();
  const today = await page.evaluate(() => { const d = new Date(); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; });
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('ces2027.diary.v1')).find((e) => e.saw === '테스트 한 줄'));
  // R77(12/6): 묻지 않은 칸은 채워서 남긴다 — 날짜는 오늘, 회사는 비고, 느낀 점은 빈 글, 누구에게는 내 명함의 "나"
  check(stored && stored.company === '' && stored.exId === '' && stored.date === today && stored.felt === '' && !('problem' in stored) && stored.for.join(',') === 'stu', `글 한 칸만으로 저장됐다(회사 없음, 날짜 오늘 ${stored?.date}, 태그 ${stored?.for.join(',')})`);
  check((await page.evaluate(() => localStorage.getItem('ces2027.diaryDraft.v1'))) === 'null', '남긴 뒤에는 적던 글 초안이 지워진다');
  // R77(12/6): 회사가 없는 일기는 적은 글의 앞머리가 제목이다(전에는 "회사 미정")
  check((await page.locator('.stops .stop .name', { hasText: '테스트 한 줄' }).count()) === 1 && (await page.locator('.stops .stop .name', { hasText: '회사 미정' }).count()) === 0 && (await page.locator('.stop-open[aria-label="테스트 한 줄 일기 카드 열기"]').count()) === 1, '목록에 적은 글("테스트 한 줄")이 제목으로 보인다("회사 미정"이 아니다)');
  await page.locator('.stop-open[aria-label="테스트 한 줄 일기 카드 열기"]').click();
  await page.locator('.pcard').waitFor();
  check((await page.locator('.pcard-name').textContent()) === '테스트 한 줄' && (await page.locator('.pcard .pcard-note').count()) === 0, '회사 없는 일기의 카드: 적은 글이 제목이고 같은 글을 아래에 한 번 더 적지 않는다');
  await page.getByRole('button', { name: '닫기', exact: true }).click();

  // 8. 다녀옴에서 연 일기(#/diary/new/<회사>)도 같다: 어느 회사 일기인지 제목 아래 한 줄로 보인다. 누른 수 2(적고 → 폰에 남기기), 굴리기 0
  const co = await page.evaluate(async () => { const d = await (await fetch('data/exhibitors.json')).json(); const r = d.ex.find((x) => x[7]?.[0]?.endsWith('@LVCC_N')); return { id: r[0], name: r[1], booth: r[7][0] }; });
  await page.goto('about:blank');
  await page.goto(`${URL}#/diary/new/${co.id}`);
  await page.locator('textarea[name=saw]').waitFor();
  f = await formNow();
  // R77(12/6): 회사는 묻지 않고 주소로 온 것만 채운다
  check(f.more === 0 && f.who === co.name && f.taps.join(' · ') === FOUR && f.saveOn, `다녀옴에서 열면 묻지 않고 제목 아래에 회사 이름(${f.who})이 보인다. "폰에 남기기" 가운데 y ${f.saveY}`);
  await shot('205-diary-short-company-360.png');
  await page.locator('textarea[name=saw]').fill('다녀온 곳에서 한 줄');
  await page.locator('button[type=submit]').click();
  await page.locator('.met').waitFor();
  const fromVisit = await page.evaluate(() => JSON.parse(localStorage.getItem('ces2027.diary.v1')).find((e) => e.saw === '다녀온 곳에서 한 줄'));
  check(fromVisit && fromVisit.exId === co.id && fromVisit.company === co.name && fromVisit.booth === co.booth && fromVisit.date === today, '묻지 않아도 회사 · 부스 · 날짜(오늘)가 같이 저장된다');
  // 만난 사람에서 온 이름(#/diary/new/n:<이름>, 목록에 없는 회사)도 제목 아래 한 줄로 보이고 그 이름으로 남는다
  const BY_NAME = '지어낸 회사 가나다';
  await page.goto('about:blank');
  await page.goto(`${URL}#/diary/new/n:${encodeURIComponent(BY_NAME)}`);
  await page.locator('textarea[name=saw]').waitFor();
  f = await formNow();
  await page.locator('textarea[name=saw]').fill('이름으로 온 회사에서 한 줄');
  await page.locator('button[type=submit]').click();
  await page.locator('.met').waitFor();
  const fromName = await page.evaluate(() => JSON.parse(localStorage.getItem('ces2027.diary.v1')).find((e) => e.saw === '이름으로 온 회사에서 한 줄'));
  check(f.who === BY_NAME && fromName && fromName.company === BY_NAME && fromName.exId === '', `이름으로 온 회사(#/diary/new/n:…)도 제목 아래 한 줄(${f.who})로 보이고 그 이름으로 남는다`);

  // 9. 고칠 때 — R77(12/6): 쓰는 칸은 새 일기와 같고(글 + 사진), 옛 칸(날짜 · 회사 · 부스 · 느낀 점 · 푸는 문제 · 누구에게)은 건드리지 않고 그대로 남긴다
  // 옛 꼴 일기를 심는다(폼으로는 이제 못 적는 칸이 다 찬 것)
  const OLD = { id: 'old1', date: '2027-01-05', exId: co.id, company: co.name, booth: co.booth, saw: '옛 일기의 본 것', felt: '옛 일기의 느낀 점', problem: '창고 직원 · 무거운 짐 나르기', for: ['stu', 'job'], sent: '2027-01-05T09:00:00Z' };
  await page.evaluate((old) => { const l = JSON.parse(localStorage.getItem('ces2027.diary.v1')); l.push(old, { id: 'bare', date: '2027-01-08', exId: '', company: '', booth: '', saw: '본 것만 적은 일기', felt: '', for: [], sent: null }); localStorage.setItem('ces2027.diary.v1', JSON.stringify(l)); }, OLD);
  await page.goto('about:blank');
  await page.goto(`${URL}#/diary/edit/old1`);
  await page.locator('textarea[name=saw]').waitFor();
  f = await formNow();
  check((await page.locator('form.form h1').textContent()) === '일기 고치기' && f.taps.join(' · ') === FOUR && f.more === 0 && f.old.length === 0 && f.who === co.name && (await page.locator('textarea[name=saw]').inputValue()) === OLD.saw, '고치기: 옛 일기도 쓰는 칸은 사진 + "이게 뭐였나"뿐이고(느낀 점 · 푸는 문제 칸 없음) 회사는 제목 아래 한 줄, 적은 글이 들어 있다');
  await page.locator('textarea[name=saw]').fill('옛 일기의 본 것 (고침)');
  await page.locator('button[type=submit]').click();
  await page.locator('.met').waitFor();
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('ces2027.diary.v1')).find((e) => e.id === 'old1'));
  check(kept.saw === '옛 일기의 본 것 (고침)' && ['date', 'exId', 'company', 'booth', 'felt', 'problem'].every((k) => kept[k] === OLD[k]) && kept.for.join(',') === 'stu,job' && kept.sent === null, `고쳐도 옛 칸(날짜 · 회사 · 부스 · 느낀 점 · 푸는 문제 · 누구에게)이 그대로 남고 글만 바뀐다. 고친 일기는 다시 "아직 보내지 않음"이다`);
  // 옛 칸은 일기 카드에 그대로 보인다
  await page.locator('.stop-open', { hasText: '옛 일기의 본 것 (고침)' }).click();
  await page.locator('.pcard').waitFor();
  const oldCard = await page.locator('.pcard').evaluate((n) => ({ name: n.querySelector('.pcard-name').textContent, problem: n.querySelector('.diary-problem')?.textContent, text: n.textContent, tags: [...n.querySelectorAll('.card-tags .tag')].length }));
  check(oldCard.name === co.name && oldCard.problem === `푸는 문제 ${OLD.problem}` && oldCard.text.includes('옛 일기의 본 것 (고침)') && oldCard.text.includes(OLD.felt) && oldCard.tags === 2, '고친 옛 일기의 카드에 푸는 문제 · 본 것 · 느낀 점 · 누구에게(둘)가 그대로 보인다');
  await page.getByRole('button', { name: '닫기', exact: true }).click();
  // R77(12/6): 날짜 칸이 없으니 "날짜를 고른다"로 막힐 일도 없다. 글만 있는 일기를 고치면 날짜는 적힌 그대로 남는다
  await page.goto('about:blank');
  await page.goto(`${URL}#/diary/edit/bare`);
  await page.locator('textarea[name=saw]').waitFor();
  f = await formNow();
  check(f.taps.join(' · ') === FOUR && f.who === '' && (await page.locator('input[name=date]').count()) === 0, '고치기: 글만 적힌 일기도 같은 두 칸이고 날짜 칸 · 회사 줄이 없다');
  // 글을 비우면(사진도 느낀 점도 없는 일기) 새 일기와 같이 막힌다
  await page.locator('textarea[name=saw]').fill('  ');
  await page.locator('button[type=submit]').click();
  check((await page.locator('.error:not([hidden])').textContent()) === '사진을 넣거나 한 줄 적는다.', '고치기: 글을 비우고 남기면(사진 없음) "사진을 넣거나 한 줄 적는다."로 막힌다');
  await page.locator('textarea[name=saw]').fill('본 것만 적은 일기 (고침)');
  await page.locator('button[type=submit]').click();
  await page.locator('.met').waitFor();
  const bareKept = await page.evaluate(() => JSON.parse(localStorage.getItem('ces2027.diary.v1')).find((e) => e.id === 'bare'));
  check(bareKept.saw === '본 것만 적은 일기 (고침)' && bareKept.date === '2027-01-08' && bareKept.company === '', '고치기: 날짜를 묻지 않아도 적힌 날짜(2027-01-08)가 그대로 남는다');
  // 옛 일기는 느낀 점만 있어도 된다: 글을 비워도 느낀 점이 있으면 남는다
  await page.goto('about:blank');
  await page.goto(`${URL}#/diary/edit/e2`);
  await page.locator('textarea[name=saw]').waitFor();
  check((await page.locator('textarea[name=felt]').count()) === 0, '고치기: 느낀 점이 적힌 옛 일기에도 느낀 점 칸은 없다');
  await page.locator('textarea[name=saw]').fill('');
  await page.locator('button[type=submit]').click();
  await page.locator('.met').waitFor();
  const feltOnly = await page.evaluate(() => JSON.parse(localStorage.getItem('ces2027.diary.v1')).find((e) => e.id === 'e2'));
  check(feltOnly.saw === '' && feltOnly.felt === '해 볼 것 하나', '고치기: 느낀 점이 있는 옛 일기는 글을 비워도 남고 느낀 점은 그대로다');
  // R77(12/6): 옛 판이 남긴 초안(느낀 점이 든 것)이 있어도 글만 돌아온다. 다시 적으면 초안에서 느낀 점이 빠진다
  await page.evaluate(() => localStorage.setItem('ces2027.diaryDraft.v1', JSON.stringify({ exId: '', byName: '', saw: '적다 만 글', felt: '적다 만 느낀 점' })));
  await page.goto('about:blank');
  await page.goto(`${URL}#/diary/new`);
  await page.locator('textarea[name=saw]').waitFor();
  f = await formNow();
  check(f.more === 0 && f.old.length === 0 && (await page.locator('textarea[name=saw]').inputValue()) === '적다 만 글', '옛 초안(느낀 점이 든 것)이 있어도 적다 만 글만 돌아오고 느낀 점 칸은 생기지 않는다');
  await page.locator('textarea[name=saw]').pressSequentially(' 더');
  const redraft = await page.evaluate(() => JSON.parse(localStorage.getItem('ces2027.diaryDraft.v1')));
  check(redraft.saw === '적다 만 글 더' && !('felt' in redraft) && !('problem' in redraft), '다시 적으면 초안은 글만 담는다(느낀 점 · 푸는 문제 없음)');
  // "그만두기"는 적던 글 초안을 지우고 일기 탭으로 돌아간다
  await page.locator('form.form button', { hasText: '그만두기' }).click();
  await page.locator('.met').waitFor();
  check((await page.evaluate(() => localStorage.getItem('ces2027.diaryDraft.v1'))) === 'null', '"그만두기"를 누르면 적던 글 초안이 지워진다');
  await page.evaluate(() => localStorage.removeItem('ces2027.diaryDraft.v1'));

  // 10. 360 · 390px × 밝게 · 어둡게 × 글자 네 단계: "폰에 남기기"가 굴리지 않고 보이고, 옆으로 안 밀리고, 누르는 곳 44px 이상, 검정 단추 하나
  await page.addInitScript(() => { try { const l = JSON.parse(sessionStorage.getItem('__look') || 'null'); if (l) { localStorage.setItem('ces2027.theme.v1', JSON.stringify(l.theme)); localStorage.setItem('ces2027.text.v1', JSON.stringify(l.text)); } } catch { /* 없으면 그대로 */ } });
  const saveYs = [];
  for (const W of [360, 390]) for (const theme of ['light', 'dark']) for (const size of [1, 2, 3, 4]) {
    await page.setViewportSize({ width: W, height: 740 });
    await page.evaluate((l) => sessionStorage.setItem('__look', JSON.stringify(l)), { theme, text: size });
    await page.goto('about:blank');
    await page.goto(`${URL}#/diary/new/${co.id}`);
    await page.locator('textarea[name=saw]').waitFor();
    await settle(250);
    const a = await formNow();
    if (W === 360 && theme === 'light') saveYs.push(a.saveY);
    if (W === 360 && ((theme === 'dark' && size === 1) || (theme === 'light' && size === 4))) await shot(`205-diary-short-${theme === 'dark' ? 'dark' : 'text4'}-360.png`);
    // R77(12/6): 펴 볼 "더 적기"가 없다. 화면 하나(사진 넣기 · 이게 뭐였나 · 폰에 남기기 · 그만두기)만 본다
    check(a.more === 0 && a.old.length === 0 && a.saveOn && !a.side && a.small === 0 && a.blacks === 1 && a.taps.join(' · ') === FOUR, `${W}px ${theme === 'dark' ? '어둡게' : '밝게'} 글자 ${size}: 일기 쓰기에 "폰에 남기기"가 굴리지 않고 보이고(y ${a.saveY}) 44px 이상 · 옆으로 안 밀림 · 검정 단추 하나 · 누르는 곳 넷`);
  }
  await page.evaluate(() => { sessionStorage.removeItem('__look'); localStorage.setItem('ces2027.theme.v1', JSON.stringify('light')); localStorage.setItem('ces2027.text.v1', JSON.stringify(1)); });
  await page.setViewportSize({ width: 360, height: 740 });
  check(true, `"폰에 남기기" 가운데 y(360px 밝게, 글자 1 ~ 4): ${saveYs.join(' · ')} (전 945 · 가장 크게 1091)`);

  console.log(JSON.stringify(checks.map((c) => `${c.ok ? '됨' : '안 됨'} | ${c.what}`), null, 1));
  return `${checks.length}개 통과`;
}
