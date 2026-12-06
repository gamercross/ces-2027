// Playwright CLI test for R64: 일기의 "누구의 어떤 문제를 푸나"(푸는 문제). 360 · 390px 폰 크기, 밝게 · 어둡게, 글자 네 단계.
// R77(12/6)부터 일기 쓰기는 사진 + "이게 뭐였나" 두 칸이라 이 칸을 새로 적는 곳은 없다. 옛 일기에 적힌 것이 고쳐도 남고, 카드 · 내보낸 파일 · 모은 일기 한 장에 그대로 나오는지를 본다(옛 꼴 일기는 폰 저장소에 심는다).
// Run with: playwright-cli open about:blank
//           playwright-cli run-code "$(cat scripts/browser-problem.mjs)"
// The app must be served from a stamped dist at http://127.0.0.1:47571/ (자료가 있는 지은 것. diary.wasm은 이 가지의 것).
// SHOTS를 채우면(절대 경로, 끝에 /) 일기 쓰기 · 일기 카드 · 모은 일기 한 장 그림을 그 폴더에 남긴다.
// 일기는 지어낸 것이다(가짜 별명 · 지어낸 회사). 진짜 일기를 넣지 않는다.
async (page) => {
  const URL = 'http://127.0.0.1:47571/';
  const SHOTS = '';
  const checks = [];
  const check = (ok, what) => { checks.push({ ok, what }); if (!ok) throw new Error(`안 됨: ${what}`); };
  const settle = (ms = 400) => page.waitForTimeout(ms);
  const shot = async (name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}${name}` }); };
  // 긴 화면은 화면을 그 길이만큼 늘려 찍는다(탭이 가운데에 끼지 않게).
  const tallShot = async (name, W) => { if (!SHOTS) return; const h = await page.evaluate(() => document.documentElement.scrollHeight); await page.setViewportSize({ width: W, height: Math.max(h, 600) }); await settle(400); await page.screenshot({ path: `${SHOTS}${name}` }); };
  const PROBLEM = '물류 창고 직원 · 무거운 짐 나르기';
  const CO = 'Alpha Robotics (지어낸 회사)';
  const seedLook = (theme, text) => page.evaluate(([th, t]) => {
    localStorage.setItem('ces2027.theme.v1', JSON.stringify(th));
    localStorage.setItem('ces2027.text.v1', JSON.stringify(t));
    localStorage.setItem('ces2027.profile.v1', JSON.stringify({ nick: '가짜 가', tag: 'stu', line: '', github: '', discord: '' }));
    localStorage.setItem('ces2027.paper.v1', JSON.stringify({ has: true, asked: '2026-11-22', remindOn: '2027-01-01' }));
  }, [theme, text]);
  const diary = () => page.evaluate(() => JSON.parse(localStorage.getItem('ces2027.diary.v1') || '[]'));
  const open = async (hash, wait) => { await page.goto('about:blank'); await page.goto(`${URL}${hash}`); await page.locator(wait).waitFor(); await settle(); };
  const readAll = async (dl) => { const s = await dl.createReadStream(); const chunks = []; for await (const c of s) chunks.push(c); return Buffer.concat(chunks).toString('utf8'); };
  const seen = () => page.evaluate(() => {
    const ok = (x) => x.checkVisibility() && x.getBoundingClientRect().width > 0;
    const f = document.querySelector('form.form');
    // R77(12/6): "더 적기"가 없다. more는 접는 칸 수(0이어야 한다), old는 폼에 남은 옛 칸(푸는 문제 · 느낀 점 · 회사 · 날짜 · 누구에게 · 링크)
    return { more: f.querySelectorAll('details').length, old: [...f.querySelectorAll('select, a, input:not(.file-hidden), textarea:not([name=saw])')].map((x) => x.name || x.textContent.trim()),
      taps: [...f.querySelectorAll('textarea, input:not(.file-hidden), select, button, a, summary')].filter(ok).map((x) => (x.matches('textarea, input, select') ? x.name : x.getAttribute('aria-label') || x.textContent.trim())),
      small: [...f.querySelectorAll('textarea, input:not(.file-hidden), select, button, a, summary, label.choice')].filter((x) => ok(x) && x.getBoundingClientRect().height < 43.5).length,
      blacks: [...document.querySelectorAll('.btn:not(.ghost)')].filter(ok).length, side: document.documentElement.scrollWidth > innerWidth };
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(URL);
  await page.evaluate(async () => { for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister(); for (const k of await caches.keys()) await caches.delete(k); localStorage.clear(); sessionStorage.clear(); });
  await seedLook('light', 1);

  // 1. R77(12/6): 일기 쓰기는 사진 + "이게 뭐였나" 두 칸. 누르는 곳은 사진 넣기 · 이게 뭐였나 · 폰에 남기기 · 그만두기 넷이다
  await open('#/diary/new', 'textarea[name=saw]');
  let f = await seen();
  check(f.taps.join(' · ') === '사진 넣기 · saw · 폰에 남기기 · 그만두기' && f.blacks === 1 && f.small === 0 && !f.side, `일기 쓰기는 사진 + "이게 뭐였나" 두 칸이다(${f.taps.join(' · ')}) · 44px 이상 · 옆으로 안 밀림 · 검정 단추 하나`);

  // 2. R77(12/6): "더 적기"가 없고 "누구의 어떤 문제를 푸나" 칸도 없다(전에는 "더 적기" 안 날짜와 느낀 점 사이). 남은 글 칸의 이름은 "이게 뭐였나"
  await page.locator('textarea[name=saw]').fill('로봇 팔이 상자를 들어 선반에 올린다');
  check(f.more === 0 && f.old.length === 0 && (await page.locator('textarea[name=problem]').count()) === 0 && (await page.locator('form.form').textContent()).includes('누구의 어떤 문제를 푸나') === false, `쓰는 화면에 "더 적기"와 "누구의 어떤 문제를 푸나" 칸이 없다(남은 옛 칸 ${f.old.length}개)`);
  const field = await page.locator('textarea[name=saw]').evaluate((t) => ({ label: t.closest('label').querySelector('.label').textContent, ph: t.placeholder, max: t.maxLength, labelled: t.labels.length === 1 }));
  check(field.label === '이게 뭐였나' && field.ph === '' && field.max === 600 && field.labelled, `칸 이름 "${field.label}"이 칸 위에 보이고(예시 글로 이름을 대신하지 않는다) 600자까지`);
  await tallShot('1-후-일기쓰기-두칸-390.png', 390);
  await page.setViewportSize({ width: 390, height: 844 });

  // 3. 적다 만 글은 돌아온다. R77(12/6): 초안에는 글만 남는다(푸는 문제 · 느낀 점 없음). 옛 판이 남긴 초안의 푸는 문제는 돌아올 칸이 없다
  await open('#/diary/new', 'textarea[name=saw]');
  const draft = await page.evaluate(() => JSON.parse(localStorage.getItem('ces2027.diaryDraft.v1')));
  check((await page.locator('textarea[name=saw]').inputValue()) === '로봇 팔이 상자를 들어 선반에 올린다' && Object.keys(draft).sort().join(',') === 'byName,exId,saw', `앱을 닫았다 열어도 적던 글이 돌아오고 초안은 exId · byName · saw만 담는다(${Object.keys(draft).sort().join(',')})`);
  await page.evaluate(() => localStorage.setItem('ces2027.diaryDraft.v1', JSON.stringify({ exId: '', byName: '', saw: '', felt: '', problem: '옛 판에서 적다 만 문제' })));
  await open('#/diary/new', 'textarea[name=saw]');
  f = await seen();
  check(f.old.length === 0 && (await page.locator('textarea[name=saw]').inputValue()) === '' && !(await page.locator('form.form').textContent()).includes('옛 판에서 적다 만 문제'), '옛 판의 초안에 푸는 문제만 있으면 돌아오는 글이 없고 칸도 생기지 않는다');

  // 4. R77(12/6): 새로 남긴 일기에는 problem 칸이 없다(R64 전의 일기와 같은 꼴). 푸는 문제가 적힌 옛 일기는 폰 저장소에 심는다
  await page.locator('textarea[name=saw]').fill('본 것만 적은 일기');
  await page.locator('button[type=submit]').click();
  await page.locator('.met').waitFor();
  let list = await diary();
  const bare = list.find((e) => e.saw === '본 것만 적은 일기');
  check(list.length === 1 && bare && !('problem' in bare) && bare.felt === '' && bare.company === '' && bare.for.join(',') === 'stu', '새로 남긴 일기에는 problem 칸이 없다(R64 전의 일기와 같은 꼴) · 누구에게는 내 명함의 "나"로 채워진다');
  check((await page.evaluate(() => localStorage.getItem('ces2027.diaryDraft.v1'))) === 'null', '남긴 뒤에는 적다 만 글이 지워진다');
  const OLD_ID = 'old-problem';
  const OLD_ENTRY = { id: OLD_ID, date: '2027-01-06', exId: '', company: CO, booth: '', saw: '로봇 팔이 상자를 들어 선반에 올린다', felt: '', problem: PROBLEM, for: ['stu'], sent: null };
  await page.evaluate((old) => { const l = JSON.parse(localStorage.getItem('ces2027.diary.v1')); l.push(old); localStorage.setItem('ces2027.diary.v1', JSON.stringify(l)); }, OLD_ENTRY);
  await open('#/diary', '.met');
  list = await diary();
  check(list.length === 2 && list.find((e) => e.id === OLD_ID).problem === PROBLEM, `푸는 문제가 적힌 옛 일기를 심었다("${PROBLEM}")`);

  // 5. 일기 카드: 회사 이름 아래에 "푸는 문제" 한 줄. 적지 않은 일기의 카드에는 없다
  await page.locator(`.stop-open[aria-label="${CO} 일기 카드 열기"]`).click();
  await page.locator('.pcard').waitFor();
  await settle(500);
  const card = await page.evaluate(() => { const p = document.querySelector('.pcard .diary-problem'); const kids = [...document.querySelector('.pcard-body, .pcard').querySelectorAll('.pcard-name, .diary-problem, .label')].map((n) => (n.matches('.pcard-name') ? 'name' : n.closest('.diary-problem') || n.matches('.diary-problem') ? 'problem' : n.textContent)); return { text: p?.textContent, order: [...new Set(kids)], side: document.documentElement.scrollWidth > innerWidth }; });
  check(card.text === `푸는 문제 ${PROBLEM}` && card.order.indexOf('problem') === card.order.indexOf('name') + 1 && card.order.indexOf('본 것') > card.order.indexOf('problem') && !card.side, `일기 카드: 회사 이름 아래 한 줄 "${card.text}", 그 아래 본 것`);
  await shot('2-후-일기카드-한줄-390.png');
  await page.locator('.pcard-close').click();
  // R77(12/6): 회사가 없는 일기는 적은 글의 앞머리가 제목이다(전에는 "회사 미정")
  await page.locator('.stop-open[aria-label="본 것만 적은 일기 일기 카드 열기"]').click();
  await page.locator('.pcard').waitFor();
  check((await page.locator('.pcard .diary-problem').count()) === 0 && (await page.locator('.pcard-name').textContent()) === '본 것만 적은 일기', '적지 않은 일기의 카드에는 "푸는 문제" 줄이 없고 적은 글이 제목이다');
  await page.locator('.pcard-close').click();

  // 6. R77(12/6): 고치기에도 푸는 문제 칸은 없다. 글을 고쳐 남겨도 옛 칸(푸는 문제 · 회사 · 날짜 · 누구에게)은 그대로 남는다
  const id = list.find((e) => e.problem).id;
  await open(`#/diary/edit/${id}`, 'textarea[name=saw]');
  f = await seen();
  check(f.more === 0 && f.old.length === 0 && (await page.locator('.diary-who').textContent()) === CO && (await page.locator('textarea[name=saw]').inputValue()) === OLD_ENTRY.saw, '고치기: 푸는 문제가 적힌 옛 일기도 쓰는 칸은 사진 + "이게 뭐였나"뿐이고 회사는 제목 아래 한 줄로 보인다');
  check((await page.locator('form.form .entry').count()) === 0, '들은 글 · 녹음이 없는 일기를 고칠 때 빈 띠가 없다');
  await page.locator('textarea[name=saw]').fill(`${OLD_ENTRY.saw} (고침)`);
  await page.locator('button[type=submit]').click();
  await page.locator('.met').waitFor();
  const kept = (await diary()).find((e) => e.id === id);
  check(kept.saw === `${OLD_ENTRY.saw} (고침)` && kept.problem === PROBLEM && kept.company === CO && kept.date === OLD_ENTRY.date && kept.for.join(',') === 'stu', `고쳐도 옛 칸이 남는다: 푸는 문제 "${kept.problem}" · 회사 · 날짜 · 누구에게는 그대로이고 글만 바뀐다`);

  // 7. 내보내기 파일: 보내기 → 파일에 problem 칸이 같이 들어가고 판 번호는 1 그대로
  await open('#/diary', '.met');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '보내기', exact: true }).click()]);
  const fileText = await readAll(dl);
  const sent = JSON.parse(fileText);
  const sentP = sent.entries.find((e) => e.company === CO);
  const sentBare = sent.entries.find((e) => e.saw === '본 것만 적은 일기');
  check(sent.app === 'ces-2027-diary' && sent.v === 1 && sentP.problem === PROBLEM && !('problem' in sentBare), `보내기 파일(${dl.suggestedFilename()})에 problem 칸이 같이 들어간다 · 판 번호 ${sent.v} 그대로 · 적지 않은 일기에는 칸이 없다`);
  // 설정의 내보내기(전부 파일로)도 같다
  await open('#/settings', '.setlist');
  const [dl2] = await Promise.all([page.waitForEvent('download'), page.locator('.setrow', { hasText: '내보내기' }).first().getByRole('button', { name: /전부 파일로/ }).click()]);
  const all = JSON.parse(await readAll(dl2));
  check(all.v === 1 && all.entries.find((e) => e.company === CO)?.problem === PROBLEM, '설정의 내보내기 파일에도 problem 칸이 들어간다');

  // 8. 모은 일기 열기: 방금 내보낸 파일 + 칸 없는 옛 파일(R64 전의 꼴)을 같이 고른다 → 회사 줄 아래 "푸는 문제", 옛 파일도 그대로 읽힌다
  const OLD = JSON.stringify({ app: 'ces-2027-diary', v: 1, exportedAt: '2027-01-08T03:00:00Z', author: { nick: '가짜 나', tag: 'stu' }, entries: [
    { id: 'o1', date: '2027-01-06', company: 'alpha robotics (지어낸 회사)', exhibitorId: '', booth: '14731@LVCC_N', saw: '같은 팔을 공장 줄에 세 대 세워 두었다', felt: '', for: ['stu'] },
    { id: 'o2', date: '2027-01-07', company: 'Zeta Home (지어낸 회사)', exhibitorId: '', booth: '', saw: '조용한 주방 도우미', felt: '부모님 집에 좋겠다', for: ['stu'] }] });
  await open('#/collect', '.collectpage');
  await page.locator('.file-hidden').setInputFiles([{ name: dl.suggestedFilename(), mimeType: 'application/json', buffer: Buffer.from(fileText) }, { name: 'ces2027-일기-가짜나-20270108.json', mimeType: 'application/json', buffer: Buffer.from(OLD) }]);
  await page.locator('.coll-summary:not([hidden])').waitFor();
  await settle();
  const status = await page.locator('.collectpage [role=status]').first().textContent();
  check(/파일 2개를 읽었다/.test(status) && !/건너뛰었다/.test(status) && (await page.locator('.coll-skipped li').count()) === 0, `칸 없는 옛 파일도 그대로 읽힌다 (${status})`);
  check((await page.locator('.seg[aria-pressed="true"]').textContent()) === '학생 4', '학생 칸에 일기 넷(새 파일 둘 + 옛 파일 둘)');
  const cos = await page.locator('.coll-co').evaluateAll((ns) => ns.map((n) => ({ name: n.querySelector('h3').textContent, parts: [...n.querySelectorAll('.coll-part')].map((p) => `${p.querySelector('.label')?.textContent}: ${[...p.querySelectorAll('li')].map((l) => l.textContent).join(' / ')}`) })));
  const alpha = cos.find((c) => c.name === CO);
  check(alpha && alpha.parts[0] === `푸는 문제: ${PROBLEM} (가짜 가, ${sentP.date})` && alpha.parts[1].startsWith('본 것: ') && alpha.parts[1].includes('(가짜 나, 2027-01-06)'), `모은 일기 한 장: 회사 줄 바로 아래 "${alpha?.parts[0]}", 옛 파일의 같은 회사 일기와 한 칸으로 묶인다`);
  check(cos.filter((c) => c.parts.some((p) => p.startsWith('푸는 문제'))).length === 1 && cos.find((c) => c.name.startsWith('Zeta'))?.parts.join('|') === '본 것: 조용한 주방 도우미 (가짜 나, 2027-01-07)|느낀 점: 부모님 집에 좋겠다 (가짜 나, 2027-01-07)', '칸 없는 일기의 회사에는 "푸는 문제"가 없고 본 것 · 느낀 점은 전과 같다');
  const [dl3] = await Promise.all([page.waitForEvent('download'), page.locator('.btn', { hasText: '한장.md 내려받기' }).click()]);
  const md = await readAll(dl3);
  check(md.includes(`### ${CO} (부스 14731) · 일기 2개\n\n푸는 문제\n\n- ${PROBLEM} (가짜 가, ${sentP.date})\n\n본 것\n\n`) && md.split('\n푸는 문제\n').length === 2, '내려받은 한장.md에도 회사 줄 아래 "푸는 문제"가 한 번 나온다');
  await page.evaluate(() => window.scrollTo(0, 0));
  await tallShot('3-후-모은일기-한장-390.png', 390);
  await page.setViewportSize({ width: 390, height: 844 });

  // 9. 360 · 390px × 밝게 · 어둡게 × 글자 네 단계: 일기 고치기 · 일기 카드 · 모은 일기 한 장이 옆으로 밀리지 않고 누르는 곳이 44px 이상
  const LONG = '혼자 사는 어르신과 멀리 사는 가족 · 밤에 넘어져도 아무도 모르는 것, 약 먹을 때를 잊는 것';
  await page.evaluate(([id2, long]) => { const l = JSON.parse(localStorage.getItem('ces2027.diary.v1')); localStorage.setItem('ces2027.diary.v1', JSON.stringify(l.map((e) => (e.id === id2 ? { ...e, problem: long } : e)))); }, [id, LONG]);
  const LONGFILE = JSON.stringify({ ...sent, entries: sent.entries.map((e) => (e.company === CO ? { ...e, problem: LONG } : e)) });
  for (const W of [360, 390]) for (const theme of ['light', 'dark']) for (const size of [1, 2, 3, 4]) {
    const look = `${W}px ${theme === 'dark' ? '어둡게' : '밝게'} 글자 ${size}`;
    const big = W === 360 && size === 4;
    await page.setViewportSize({ width: W, height: 740 });
    await page.evaluate(([th, t]) => { localStorage.setItem('ces2027.theme.v1', JSON.stringify(th)); localStorage.setItem('ces2027.text.v1', JSON.stringify(t)); }, [theme, size]);
    await open(`#/diary/edit/${id}`, 'textarea[name=saw]');
    const a = await seen();
    // R77(12/6): 푸는 문제 칸이 없다. 남은 글 칸("이게 뭐였나")의 이름과 제목 아래 회사 줄이 잘리지 않는지 본다
    const box = await page.evaluate(() => { const fits = (n) => n.scrollWidth <= n.clientWidth + 1; const w = document.querySelector('.diary-who'); const r = w.getBoundingClientRect(); return { label: fits(document.querySelector('textarea[name=saw]').closest('label').querySelector('.label')), who: fits(w) && r.left >= 0 && r.right <= innerWidth }; });
    check(a.more === 0 && a.old.length === 0 && !a.side && a.small === 0 && a.blacks === 1 && box.label && box.who, `${look}: 일기 고치기(두 칸)가 옆으로 안 밀리고 44px 이상 · 검정 단추 하나 · 칸 이름과 회사 줄이 잘리지 않는다`);
    if (big) { if (theme === 'light') await tallShot('4-후-360-가장큰글자-일기쓰기.png', 360); else await tallShot('6-후-360-가장큰글자-일기쓰기-어둡게.png', 360); await page.setViewportSize({ width: W, height: 740 }); }
    await open('#/diary', '.met');
    await page.locator(`.stop-open[aria-label="${CO} 일기 카드 열기"]`).click();
    await page.locator('.pcard').waitFor();
    await settle(450);
    const c = await page.evaluate(() => { const p = document.querySelector('.pcard .diary-problem'); const r = p.getBoundingClientRect(); const host = p.closest('.pcard').getBoundingClientRect(); return { side: document.documentElement.scrollWidth > innerWidth, inside: r.left >= host.left - 0.5 && r.right <= host.right + 0.5, text: p.textContent, small: [...document.querySelectorAll('.pcard button, .pcard a.btn')].filter((n) => n.checkVisibility() && n.getBoundingClientRect().height < 43.5).length }; });
    check(!c.side && c.inside && c.text === `푸는 문제 ${LONG}` && c.small === 0, `${look}: 일기 카드의 긴 "푸는 문제"가 카드 안에서 줄을 바꾸고 옆으로 안 밀린다`);
    if (big && theme === 'light') await shot('5-후-360-가장큰글자-일기카드.png');
    await open('#/collect', '.collectpage');
    await page.locator('.file-hidden').setInputFiles([{ name: 'a.json', mimeType: 'application/json', buffer: Buffer.from(LONGFILE) }]);
    await page.locator('.coll-summary:not([hidden])').waitFor();
    await settle(250);
    const k = await page.evaluate(() => { const li = [...document.querySelectorAll('.coll-part')].find((p) => p.querySelector('.label')?.textContent === '푸는 문제'); const r = li.getBoundingClientRect(); return { side: document.documentElement.scrollWidth > innerWidth, inside: r.right <= innerWidth && r.left >= 0, small: [...document.querySelectorAll('.collectpage button')].filter((n) => n.checkVisibility() && n.getBoundingClientRect().height < 43.5).length }; });
    check(!k.side && k.inside && k.small === 0, `${look}: 모은 일기 한 장의 "푸는 문제"가 옆으로 안 밀린다`);
    if (big && theme === 'light') { await page.evaluate(() => window.scrollTo(0, 0)); await tallShot('7-후-360-가장큰글자-모은일기.png', 360); }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => { localStorage.setItem('ces2027.theme.v1', JSON.stringify('light')); localStorage.setItem('ces2027.text.v1', JSON.stringify(1)); });

  // 10. R77(12/6): 고치기에서 푸는 문제를 비울 칸이 없다(전에는 비우고 남기면 칸이 사라졌다). 글을 비우면 막히고, 푸는 문제는 저장소에 그대로다
  await open(`#/diary/edit/${id}`, 'textarea[name=saw]');
  await page.locator('textarea[name=saw]').fill('   ');
  await page.locator('button[type=submit]').click();
  check((await page.locator('.error:not([hidden])').textContent()) === '사진을 넣거나 한 줄 적는다.' && (await diary()).find((e) => e.id === id).problem === LONG, '고치기에서 글을 비우고 남기면 "사진을 넣거나 한 줄 적는다."로 막히고 푸는 문제는 그대로다');
  await page.locator('textarea[name=saw]').fill('다시 적은 글');
  await page.locator('button[type=submit]').click();
  await page.locator('.met').waitFor();
  check((await diary()).find((e) => e.id === id).problem === LONG && (await diary()).find((e) => e.id === id).saw === '다시 적은 글', '다시 적어 남기면 글만 바뀌고 긴 푸는 문제는 그대로 남는다');

  // 11. "이 폰의 내 자료 지우기": 일기(푸는 문제 포함)와 적다 만 글이 같이 지워진다
  await page.evaluate(([id2, p]) => { const l = JSON.parse(localStorage.getItem('ces2027.diary.v1')); localStorage.setItem('ces2027.diary.v1', JSON.stringify(l.map((e) => (e.id === id2 ? { ...e, problem: p } : e)))); localStorage.setItem('ces2027.diaryDraft.v1', JSON.stringify({ exId: '', byName: '', saw: '', felt: '', problem: '적다 만 문제' })); }, [id, PROBLEM]);
  await open('#/settings', '.setlist');
  await page.locator('#mine-open').click();
  await page.locator('#mine-next').click();
  await page.locator('#mine-wipe').click();
  await settle(900);
  const left = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('ces2027.')).map((k) => `${k}=${localStorage.getItem(k)}`).join(' ').includes('문제'));
  check(!left && (await page.evaluate(() => localStorage.getItem('ces2027.diary.v1'))) === null && (await page.evaluate(() => localStorage.getItem('ces2027.diaryDraft.v1'))) === null, '"이 폰의 내 자료 지우기"에 일기의 푸는 문제와 적다 만 글이 같이 지워진다');

  console.log(JSON.stringify(checks.map((c) => `${c.ok ? '됨' : '안 됨'} | ${c.what}`), null, 1));
  return `${checks.length}개 통과`;
}
