// 명함 시험(R1 · R34 · R56 · R75): 만들기 · 보여 주기 · 받은 사람 · 내려받기 · 남이 꾸민 주소. 크롬과 사파리 엔진(WebKit) 둘 다.
// 쓰는 법: node scripts/browser-card.mjs <주소> [--shots=폴더] [--lan=http://192.168.x.x:포트/]
//   주소는 지은 dist를 연 것(예: http://127.0.0.1:47582/). --lan을 주면 안전하지 않은 주소(http)에서 나누기 · 복사 · 꺼짐 막기가 없을 때도 본다.
// 사람 · 주소는 모두 지어낸 것이다. QR은 크롬의 BarcodeDetector로 화면 그림과 내려받은 그림에서 되읽는다.

import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const need = createRequire(process.env.PLAYWRIGHT_CORE ? `${process.env.PLAYWRIGHT_CORE}/package.json` : '/opt/homebrew/lib/node_modules/@playwright/cli/package.json');
const pw = need(process.env.PLAYWRIGHT_CORE ? '.' : 'playwright-core');
const args = process.argv.slice(2);
const URL0 = args.find((a) => !a.startsWith('--')) || 'http://127.0.0.1:47582/';
const opt = (k) => (args.find((a) => a.startsWith(`--${k}=`)) || '').split('=').slice(1).join('=');
const SHOTS = opt('shots');
const LAN = opt('lan');
const OFFICIAL = 'https://gamercross.github.io/ces-2027/';
if (SHOTS) await mkdir(SHOTS, { recursive: true });

const { cardUrl, cleanCard, decodeCard, encodeCard, encodeSmall, moveUrl } = await import('../web/cardcode.js');
const { versionFor } = await import('../web/qr.js');
const FULL = { nick: '물개', tag: 'stu', nameEn: 'Seal Kim', line: '바다와 로봇을 잇는 사람', lineEn: 'Connecting sea and robots', path: [
  { y: '2020', w: '바다 방송부', r: '부장', we: 'Ocean radio club', re: 'Head' }, { y: '2022', w: '얼음 배구 대회', r: '총괄', we: 'Ice volleyball cup', re: 'Producer' }, { y: '2024', w: '물고기 배달', r: '', we: 'Fish delivery', re: '' },
  { y: '2026', w: '조개 영상 편집', r: '80만 회', we: 'Clam video editing', re: '800K views' }, { y: '2026', w: 'octo-board', r: '혼자 만들고 공개', we: 'octo-board', re: 'Solo, open source' }, { y: '2027', w: 'CES', r: '라스베이거스', we: 'CES', re: 'Las Vegas' }],
linkedin: 'seal-kim-sample', github: 'octocat', discord: '', site: 'octocat.github.io', mail: 'seal.kim@example.com', phone: '010-0000-0000' };
const LONG = { ...FULL, nick: '아주아주긴별명을가진바다표범과물개의친구', nameEn: 'Alexandra Konstantinopoulos-Smithson Jr', line: '바다와 로봇과 사람과 지식과 문서와 설계를 모두 하나로 이어 보려고 애쓰는 아주 긴 한 줄 소개글이다', lineEn: 'Connecting the sea, robots, people, knowledge, docs and design in one',
  path: FULL.path.map((r, i) => ({ ...r, y: '2020–22', w: i % 2 ? '한국 해양 로봇 연구 동아리 연합회 대표단' : r.w, r: i % 2 ? '총괄 기획과 운영과 발표와 정리' : r.r, we: i % 2 ? 'Korea Ocean Robot Union' : r.we })),
  linkedin: 'a-very-long-linkedin-identifier-for-seal', mail: 'a.very.long.mail.address.for.seal@example-university.ac.kr', phone: '+82 10-0000-0000', discord: 'seal.bot_the_long_one' };
// 진짜 사람이 적을 만한 길이(지어낸 것): 사이트 20자 · 메일 24자 · 걸어온 길 여섯 줄을 두 말로
const REAL = { nick: '김물개', tag: 'stu', nameEn: 'Seal Gae Kim', line: '바다 · 로봇 · 사람을 잇는 물개', lineEn: 'Connecting oceans, seals and people', path: [
  { y: '2020', w: '고래 방송부', r: '부장', we: 'Whale broadcasting', re: 'Head' }, { y: '2022', w: '바다 배구컵', r: '총괄 PD', we: 'Ocean Ball Cup', re: 'Producer' }, { y: '2024', w: '얼음나라 구조대', r: '', we: 'Iceland Rescue Corps 3', re: '' },
  { y: '2026', w: '조개 유튜브 편집', r: '80만 회', we: 'YouTube editing', re: '800K views' }, { y: '2026', w: 'octo-boards', r: '혼자 만들고 공개', we: 'octo-boards', re: 'Solo, open source' }, { y: '2027', w: 'CES', r: '라스베이거스', we: 'CES', re: 'Las Vegas' }],
  linkedin: 'sealgaekim', github: 'sealocean1', discord: '', site: 'sealocean1.github.io', mail: 'sealocean123@example.com', phone: '010-0000-0000' };
const COMMON = { '꽉 찬 것': REAL, '사이트 17자': { ...REAL, site: 'octocat.github.io' }, '사이트 26자': { ...REAL, site: 'portfolio.example-name.com' }, '노션 주소': { ...REAL, site: 'example.notion.site' }, '전화 없이': { ...REAL, phone: '' }, '깃허브 없이': { ...REAL, github: '' }, '링크드인 20자': { ...REAL, linkedin: 'sealgae-kim-12345678' }, '메일 33자': { ...REAL, mail: 'firstname.lastname2027@example.com' } };
const BARE = { nick: '물개', tag: 'job' };
const OLD = { nick: '옛물개', tag: 'mid', line: '', github: 'octocat', discord: 'seal.bot' }; // 링크드인 칸도 새 칸도 없던 때의 명함

let bad = 0, good = 0;
const note = [];
const ok = (cond, what, more = '') => { if (cond) good += 1; else bad += 1; const line = `${cond ? '됨' : '!! 안 됨'} | ${what}${more !== '' ? ` · ${more}` : ''}`; note.push(line); console.log(line); };

const chrome = await pw.chromium.launch({ channel: 'chrome' });
// QR 되읽기: 그림(PNG 바이트)을 크롬에서 읽는다.
const reader = await (await chrome.newContext()).newPage();
await reader.goto(`${URL0}version.json`);
const canRead = await reader.evaluate(async () => 'BarcodeDetector' in window && (await BarcodeDetector.getSupportedFormats()).includes('qr_code'));
const readQr = (buf) => reader.evaluate(async (b64) => {
  const bmp = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
  return (await new BarcodeDetector({ formats: ['qr_code'] }).detect(bmp)).map((x) => x.rawValue);
}, Buffer.from(buf).toString('base64'));
if (!canRead) console.log('주의 | 이 크롬에는 QR 읽기가 없다. 되읽는 시험은 건너뛴다.');

// 화면 하나를 살핀다: 옆으로 넘침 · 48px · null 글자 · 명함 속 글(넘침 · 겹침 · 가장 작은 크기)
const probe = (page) => page.evaluate(() => {
  const W = innerWidth, out = [];
  if (document.documentElement.scrollWidth > W) out.push(`옆으로 ${document.documentElement.scrollWidth - W}px`);
  const root = document.querySelector('#view');
  const seen = (n) => { const r = n.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(n).visibility !== 'hidden'; };
  for (const n of root.querySelectorAll('button, a, input:not([type=radio]):not([type=checkbox]), .choice, .nc-accent, .nc-check')) {
    if (!seen(n) || n.closest('.foot a, [aria-hidden]')) continue;
    const r = n.getBoundingClientRect();
    if (r.height < 47.5 || r.width < 47.5) out.push(`작다 ${n.textContent.trim() || n.name || n.className} ${Math.round(r.width)}x${Math.round(r.height)}`);
    if (r.left < -0.5 || r.right > W + 0.5) out.push(`밖으로 ${n.textContent.trim() || n.name}`);
    if (n.tagName !== 'INPUT' && n.scrollWidth > n.clientWidth + 1 && !n.querySelector('.nc')) out.push(`글이 넘친다 ${n.textContent.trim()}`);
  }
  for (const n of root.querySelectorAll('h1, h2, p, b')) { const r = n.getBoundingClientRect(); if (seen(n) && (r.right > W + 0.5 || n.scrollWidth > n.clientWidth + 1 && getComputedStyle(n).display !== 'inline')) out.push(`글 ${n.textContent.slice(0, 20)}`); }
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) if (/^(null|undefined|NaN|\[object Object\])$/.test(walk.currentNode.data.trim())) out.push(`글자 ${walk.currentNode.data}`);
  for (const svg of root.querySelectorAll('.nc-svg')) {
    if (!seen(svg)) continue;
    const s = svg.getBoundingClientRect(), turned = !!svg.closest('.show-card') && W < innerHeight;
    const boxes = [...svg.querySelectorAll('text')].filter((t) => t.textContent.trim()).map((t) => {
      if (Number(t.getAttribute('font-size')) < 19.4) out.push(`5.5pt보다 작다 ${t.textContent}`);
      const b = t.getBBox(), m = t.transform.baseVal.numberOfItems ? t.transform.baseVal.consolidate().matrix : null;
      // 글 상자는 위아래 여백이 넓다. 글자가 차지하는 만큼만 본다.
      const size = Number(t.getAttribute('font-size')), y = Number(t.getAttribute('y')), x0 = b.x, x1 = b.x + b.width, y0 = y - size * 0.72, y1 = y + size * 0.1;
      if (!m) return { t: t.textContent, x0, x1, y0, y1 };
      const p = [[x0, y0], [x1, y1]].map(([a, c]) => [m.a * a + m.c * c + m.e, m.b * a + m.d * c + m.f]);
      return { t: t.textContent, x0: Math.min(p[0][0], p[1][0]), x1: Math.max(p[0][0], p[1][0]), y0: Math.min(p[0][1], p[1][1]), y1: Math.max(p[0][1], p[1][1]) };
    });
    const qr = svg.querySelector('.nc-qr');
    if (qr) { const b = qr.getBBox(); boxes.push({ t: 'QR', x0: b.x, x1: b.x + b.width, y0: b.y, y1: b.y + b.height }); }
    for (const b of boxes) if (b.x0 < 45 || b.x1 > 856 || b.y0 < 30 || b.y1 > 470) out.push(`명함 가장자리 ${b.t} ${[b.x0, b.x1, b.y0, b.y1].map(Math.round)}`);
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => { if (Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 1.5 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 1.5) out.push(`겹친다 ${a.t} / ${b.t}`); }));
    if (s.left < -0.5 || s.right > W + 0.5 || (turned && (s.top < -0.5 || s.bottom > innerHeight + 0.5))) out.push('명함이 화면 밖');
  }
  return out;
});

async function run(name, browser) {
  console.log(`\n# ${name}`);
  const errors = [], outside = [];
  const open = async (o = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: 'ko-KR', serviceWorkers: 'block', acceptDownloads: true, ...o });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('request', (r) => { if (!/^(data|blob|about):/.test(r.url()) && !r.url().startsWith(new URL(URL0).origin) && !(LAN && r.url().startsWith(new URL(LAN).origin))) outside.push(r.url()); });
    page.on('dialog', (d) => { errors.push(`창이 떴다: ${d.message()}`); d.dismiss(); });
    return page;
  };
  const go = async (page, hash, base = URL0) => { await page.goto('about:blank'); await page.goto(`${base}${hash}`); await page.waitForFunction(() => document.querySelector('#view')?.children.length && !document.querySelector('#view .wait') && document.documentElement.dataset.theme); await page.waitForTimeout(60); };
  const put = async (page, profile, theme = 'light', text = 1, base = URL0) => { if (!page.url().startsWith(base)) await page.goto(`${base}version.json`); await page.evaluate(([p, t, x]) => { localStorage.clear(); sessionStorage.clear(); if (p) localStorage.setItem('ces2027.profile.v1', JSON.stringify(p)); localStorage.setItem('ces2027.theme.v1', JSON.stringify(t)); localStorage.setItem('ces2027.text.v1', JSON.stringify(x)); }, [profile, theme, text]); };
  const shot = async (page, file, o) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name === '크롬' ? '' : '사파리엔진-'}${file}.png`, ...o }); };
  const codeOf = (url) => url.split('#card=')[1];

  // 0. 진짜 같은 내용에서(12/5 바로잡기): 영어판의 전화 · 잘린 글 · 작은 QR의 칸 · 영어 뒷면 · 옮기기
  const c1 = await open();
  await put(c1, REAL);
  const cuts = await c1.evaluate(async ([cases, far]) => {
    const C = await import('./cardcode.js'), F = await import('./cardface.js');
    const texts = (v, lang) => { const c = C.cleanCard({ ...v, lang }); return [...F.face(c, 'front', lang), ...F.face(c, 'back', lang, F.qrOf(c, 'card'))].filter((o) => o.t === 'text').map((o) => o.text); };
    const out = [];
    for (const [k, v] of Object.entries(cases)) for (const lang of ['ko', 'en']) {
      const t = texts(v, lang), all = t.join('|');
      const need = [v.nick, v.nameEn, v.site, v.linkedin, v.github, v.mail].filter((x) => x && !all.includes(x));
      if (t.some((x) => x.includes('…')) || need.length) out.push(`${k} ${lang}: ${t.filter((x) => x.includes('…')).join(' ')} ${need.join(' ')}`);
    }
    // 아주 긴 주소: 길은 잘려도 도메인은 다 보인다(줄을 바꾼 것을 이어 본다).
    for (const lang of ['ko', 'en']) if (!texts({ ...cases['꽉 찬 것'], site: `${far}/people/seals/2027/a-very-long-page-name` }, lang).join('').includes(far)) out.push(`긴 도메인 ${lang}`);
    return out;
  }, [COMMON, 'my-really-long-project.department.example-university.ac.kr']);
  ok(cuts.length === 0, '흔한 내용 여덟 가지 × 두 말: 이름 · 주소 · 메일 · 링크드인 · 깃허브가 …로 잘리지 않고, 아주 긴 주소도 도메인은 다 보인다', cuts.slice(0, 4).join(' / '));
  const dense = [];
  for (const [kind, prof] of Object.entries(COMMON)) for (const lang of ['ko', 'en']) {
    await put(c1, { ...prof, lang });
    await go(c1, '#/card/show');
    await c1.locator('.show-card').tap();
    await c1.waitForTimeout(430);
    const m = await c1.evaluate(async () => {
      const C = await import('./cardcode.js'), F = await import('./cardface.js');
      const c = C.cleanCard(JSON.parse(localStorage.getItem('ces2027.profile.v1'))), q = F.qrOf(c, 'card');
      const op = F.face(c, 'back', c.lang, q).find((o) => o.t === 'qr');
      const got = C.decodeCard(C.codeIn((q.small || q).url)), r = document.querySelector('.show-card .nc-back .nc-qr').getBoundingClientRect();
      return { n: op.cells.length, px: Math.min(r.width, r.height) / op.cells.length, mm: op.size / 10 / op.cells.length, big: q.cells.length, bigRows: q.rows, rows: got.path.length, all: c.path.length, who: got.nick === c.nick && ['linkedin', 'github', 'site', 'mail'].every((k) => got[k] === c[k]) };
    });
    if (m.px < 2.3 || m.mm < 0.32 || (m.rows && m.rows !== m.all) || m.bigRows !== m.all || !m.who || 366 / (m.big + 8) < 4) dense.push(`${kind} ${lang} ${m.n}칸 ${m.px.toFixed(2)}px ${m.mm.toFixed(2)}mm ${m.rows}/${m.all}줄`);
    if (kind === '꽉 찬 것') note.push(`잼 | ${lang} 작은 QR ${m.n}칸 ${m.px.toFixed(2)}px ${m.mm.toFixed(3)}mm · 큰 QR ${m.big}칸 ${(366 / (m.big + 8)).toFixed(2)}px`);
  }
  ok(dense.length === 0, '명함 뒷면의 작은 QR: 한 칸이 화면 가득(390)에서 2.3px, 종이에서 0.32mm 이상. 걸어온 길은 다 담거나 다 빼고 이름과 연락처는 늘 있다. 큰 QR에는 걸어온 길까지 담긴다', dense.slice(0, 4).join(' / '));
  console.log(note.filter((x) => x.startsWith('잼')).slice(-2).join('\n'));
  const PHONE = /010-?0000-?0000/;
  const leak = async (prof) => {
    await put(c1, prof);
    await go(c1, '#/card');
    return c1.evaluate(async () => {
      const C = await import('./cardcode.js'), F = await import('./cardface.js'), X = await import('./cardfile.js'), S = await import('./cardstage.js');
      const c = C.cleanCard(JSON.parse(localStorage.getItem('ces2027.profile.v1'))), q = F.qrOf(c, 'card');
      const read = (u) => JSON.stringify(C.decodeCard(C.codeIn(u)));
      return { 화면: document.querySelector('.nc-page').textContent, 그림: F.face(c, 'back', c.lang, q).map((o) => o.text || '').join('|'), 작은QR: read((q.small || q).url), 큰QR과링크: read(q.url), 연락처파일: await X.vcfFile(c, c.lang, q).text(), 읽어주는글: S.spoken(c, 'back', c.lang) };
    });
  };
  const spots = (o) => Object.entries(o).filter(([, t]) => PHONE.test(t)).map(([k]) => k).join(' ');
  const [enOff, koOff, enOn] = [spots(await leak({ ...REAL, lang: 'en' })), spots(await leak({ ...REAL, lang: 'ko' })), spots(await leak({ ...REAL, lang: 'en', phoneEn: true }))];
  ok(enOff === '' && koOff.split(' ').length === 6 && enOn.split(' ').length === 6, '영어판에는 전화가 없다: 화면 · 그림 · 작은 QR · 큰 QR과 링크 · 연락처 파일 · 읽어 주는 글(이미 저장된 명함도). 한국어판과 "영어판에도 넣기"를 켠 영어판에는 있다', `영어판에 나온 곳: ${enOff || '없음'}`);
  const eb = await c1.evaluate(async (r) => { const C = await import('./cardcode.js'), F = await import('./cardface.js'); const c = C.cleanCard({ ...r, lang: 'en' }); return F.face(c, 'back', 'en', F.qrOf(c, 'card')).filter((o) => o.t === 'qr' || /github\.io|^sealgaekim$|^sealocean1$|@/.test(o.text || '')).map((o) => ({ t: o.text || 'QR', y: o.y, size: o.size })); }, REAL);
  const yOf = (t) => eb.find((o) => o.t === t)?.y || 0;
  ok(eb.find((o) => o.t === 'QR').size >= 199 && yOf('sealocean1.github.io') > 267 && yOf('sealgaekim') > yOf('sealocean1.github.io') && yOf('sealocean1') > yOf('sealgaekim') && !eb.some((o) => o.t.includes('@')), '영어판 뒷면: QR 20mm, 그 아래 사이트 주소, 그 아래 링크드인과 깃허브. 메일은 앞면에 있다', eb.map((o) => `${o.t} ${Math.round(o.y)}`).join(' · '));
  // 화면 가득에서 QR을 누르면 크게, 다른 곳은 뒤집기, 키보드는 뒤집기
  for (const [w, hh] of [[390, 844], [844, 390]]) {
    const t = await open({ viewport: { width: w, height: hh } });
    await put(t, REAL);
    await go(t, '#/card/show');
    await t.waitForTimeout(100);
    await t.locator('.show-card').tap();
    await t.waitForTimeout(430);
    const at = await t.evaluate(() => { const r = document.querySelector('.nc-back .nc-qr').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await t.touchscreen.tap(at.x, at.y);
    const bigNow = await t.evaluate(() => !document.querySelector('.show-qr').hidden && document.querySelector('.show-card').hidden);
    await t.getByRole('button', { name: '명함 보기' }).tap();
    await t.locator('.show-card').focus();
    await t.keyboard.press('Enter');
    await t.waitForTimeout(430);
    const keyed = await t.evaluate(() => document.querySelector('.show-qr').hidden && !document.querySelector('.show-card .nc-face').hidden);
    ok(bigNow && keyed, `화면 가득 ${w} × ${hh}: 뒷면의 QR을 누르면 "QR만 크게", 다른 곳과 키보드는 뒤집기`);
    await t.context().close();
  }
  await put(c1, REAL);
  await go(c1, '#/card');
  ok((await c1.locator('.nc-page').innerText()).includes('작은 QR에는 이름과 연락처가, 크게 띄운 QR에는 걸어온 길까지 담긴다.'), '"내 명함"의 한 줄이 두 QR에 담긴 것을 말한다');

  // 옮기기: 다 담은 링크를 만들어 새 폰에서 붙인다. 바로 저장하지 않는다.
  const FULLER = { ...REAL, discord: 'seal.bot', accent: 'coral', lang: 'en', phoneEn: true };
  await c1.addInitScript(() => { Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.__copied = t; } }, configurable: true }); });
  await put(c1, FULLER);
  await go(c1, '#/card');
  await c1.getByRole('button', { name: '내려받기' }).tap();
  const moveBtn = c1.getByRole('button', { name: '다른 폰으로 옮기기 보내기' });
  await c1.waitForFunction(() => [...document.querySelectorAll('.pcard .pick')].every((b) => !b.disabled), null, { timeout: 20000 });
  const warned = (await c1.locator('.pcard').innerText()).includes('전화번호까지 다 들어 있다. 내 폰에만 보낸다');
  await moveBtn.tap();
  await c1.waitForTimeout(100);
  const moved = await c1.evaluate(() => window.__copied);
  ok(warned && moved === moveUrl(FULLER) && JSON.stringify(decodeCard(codeOf(moved))) === JSON.stringify(cleanCard(FULLER)), '다른 폰으로 옮기기: 두 말 · 전화 · "영어판에도 넣기" · 강조색까지 다 담은 링크를 건네고, 내 폰에만 보내라고 알린다. Node에서 만든 링크와 글자 하나 다르지 않다', `${moved?.length}자`);
  const n1 = await open();
  const stored = () => n1.evaluate(() => JSON.parse(localStorage.getItem('ces2027.profile.v1')));
  const paste = async (text) => { if (await n1.getByRole('button', { name: '만든 명함 가져오기' }).count()) await n1.getByRole('button', { name: '만든 명함 가져오기' }).tap(); await n1.getByLabel('만든 명함 가져오기').fill(text); };
  await put(n1, null);
  await go(n1, '#/card');
  const bads = { 글: '안녕하세요', 잘림: moved.slice(0, -4), '한 자리': `${moved.slice(0, 90)}${(Number(moved[90]) + 1) % 10}${moved.slice(91)}`, 태그: '<img src=x onerror=window.__hit=1>#card=12', '10만 자': `#card=${'7'.repeat(100000)}`, '남의 주소': 'https://evil.example/#card=javascript:alert(1)' };
  const told1 = [];
  for (const [k, t] of Object.entries(bads)) { await paste(t); if (!(await n1.locator('#bring-error').isVisible()) || (await n1.locator('input[name=nick]').inputValue()) !== '') told1.push(k); }
  ok(told1.length === 0 && (await stored()) === null && !(await n1.evaluate(() => window.__hit)), '깨진 링크 · 아주 긴 글 · 꾸민 글을 붙이면 한 줄로 알리고 칸은 그대로다', told1.join(' '));
  await paste('');
  ok(await n1.locator('#bring-error').isHidden(), '붙인 것을 지우면 알림도 사라진다');
  await paste(`내 명함 옮기기 ${moved}\n`);
  await n1.locator('.nc-bring [role=status]', { hasText: '눌러야 저장된다' }).waitFor();
  const filled = await n1.evaluate(() => ({ nick: document.querySelector('[name=nick]').value, tag: document.querySelector('[name=tag]:checked')?.value, phone: document.querySelector('[name=phone]').value, en: document.querySelector('[name=phoneEn]').checked, rows: document.querySelectorAll('.nc-row').length, accent: document.querySelector('[name=accent]:checked').value, card: document.querySelector('.nc-live').textContent }));
  ok((await stored()) === null && filled.nick === '김물개' && filled.tag === 'stu' && filled.phone === REAL.phone && filled.en && filled.rows === 6 && filled.accent === 'coral' && filled.card.includes('Whale broadcasting'), '가져오기: 링크를 붙이면 칸이 다 채워지고 위의 명함이 바뀌지만 아직 저장하지 않는다');
  const clear = await n1.evaluate(() => { const r = document.querySelector('.nc-bring [role=status]').getBoundingClientRect(); return r.bottom <= document.querySelector('.tabs').getBoundingClientRect().top && r.top >= document.querySelector('.nc-live').getBoundingClientRect().bottom; });
  ok(clear, '가져온 뒤의 한 줄이 위의 명함과 아래 탭에 가리지 않는다');
  ok((await probe(n1)).length === 0, '가져온 화면: 넘침 0 · 48px', (await probe(n1)).join(' / '));
  await shot(n1, '9-가져오기');
  await n1.getByRole('button', { name: '명함 만들기' }).tap();
  await n1.getByRole('heading', { name: '명함이 만들어졌다' }).waitFor();
  ok(JSON.stringify(cleanCard(await stored())) === JSON.stringify(cleanCard(FULLER)), '"명함 만들기"를 누르면 옮기기 전과 똑같은 명함이 저장된다');
  await go(n1, '#/card/edit');
  await paste(cardUrl(encodeSmall({ ...REAL, nick: '다른물개' }, versionFor, 53).code));
  await n1.locator('.nc-bring [role=status]', { hasText: '명함 고치기 끝' }).waitFor();
  ok((await n1.locator('input[name=nick]').inputValue()) === '다른물개' && (await n1.locator('.nc-row').count()) === 0 && (await stored()).nick === '김물개', '보통 명함 링크를 붙여도 담긴 만큼 채워지고, 저장된 명함은 그대로다');
  await n1.getByRole('button', { name: '그만두기' }).tap();
  await n1.getByRole('heading', { name: '내 명함' }).waitFor();
  ok((await n1.locator('.nc-page').innerText()).length > 0 && (await stored()).nick === '김물개' && (await n1.evaluate(() => sessionStorage.getItem('ces2027.cardDraft'))) === null, '그만두면 가져온 것은 남지 않는다');
  // 내 영어판(전화 없음)을 내 폰에서 열어도 나를 만난 사람으로 남기지 않는다.
  const SOLO = { nick: '혼자물개', tag: 'stu', phone: REAL.phone };
  await put(n1, SOLO);
  await go(n1, `#card=${encodeCard({ ...SOLO, lang: 'en' }, versionFor).code}`);
  await n1.locator('.nc-got').waitFor();
  ok((await n1.locator('.nc-got').innerText()).includes('내 명함이다') && !(await n1.evaluate(() => localStorage.getItem('ces2027.people.v1'))), '내 영어판을 내 폰에서 열어도 내 명함인 줄 안다');
  await n1.context().close();
  await c1.context().close();

  // 1. 처음 만들기: 별명과 나만, 한 화면, 적는 대로 바뀌는 명함
  const p = await open({ viewport: { width: 360, height: 740 } });
  await put(p, null);
  await go(p, '#/card');
  await p.locator('.nc-svg').first().waitFor();
  const firstView = await p.evaluate(() => ({ btn: Math.round(document.querySelector('.nc-form button[type=submit]').getBoundingClientRect().bottom), tabs: Math.round(document.querySelector('.tabs').getBoundingClientRect().top), req: document.querySelectorAll('.nc-form [required]').length, back: document.querySelector('#back').hidden, names: [...document.querySelectorAll('.nc-form input:not([type=radio])')].map((n) => n.name).join(' ') }));
  ok(firstView.btn <= firstView.tabs && firstView.req === 1 && firstView.back && firstView.names === 'nick line nameEn lineEn linkedin github discord site mail phone phoneEn', '처음 만들기: 이름 · 나 · 만들기 단추가 360 × 740 한 화면에 들고, 나머지는 그 아래 선택 칸이다', `단추 아래 끝 ${firstView.btn} · 탭 ${firstView.tabs}`);
  await p.getByRole('button', { name: '명함 만들기' }).tap();
  ok((await p.locator('.error').innerText()) === '이름이나 별명을 적는다.' && (await p.getByLabel('이름이나 별명', { exact: true }).count()) === 1, '이름을 비우면 막힌다(칸의 이름은 "이름이나 별명")');
  await p.locator('input[name=nick]').fill('물개');
  ok((await p.locator('.nc-live .nc-face:not([hidden])').textContent()).includes('물개'), '적는 대로 위의 명함이 바뀐다');
  await p.getByRole('button', { name: '명함 만들기' }).tap();
  ok((await p.locator('.error').innerText()).startsWith('나를 하나 고른다'), '나를 안 고르면 막힌다');
  await p.locator('.choice', { hasText: '학생' }).tap();
  await p.getByRole('button', { name: '명함 만들기' }).tap();
  await p.getByRole('heading', { name: '명함이 만들어졌다' }).waitFor();
  ok((await p.getByRole('link', { name: '지도로' }).count()) === 1 && (await p.getByRole('button', { name: '보여 주기', exact: true }).count()) === 1, '둘만 적어도 명함이 되고 "보여 주기"와 "지도로"가 있다');

  // 2. 더 적기: 걸어온 길 · 틀린 주소 · 메일 한 줄 · 두 말
  await p.getByRole('button', { name: '명함 고치기' }).tap();
  for (let i = 0; i < 6; i += 1) await p.locator('.nc-more').tap();
  ok((await p.locator('.nc-row').count()) === 6 && (await p.locator('.nc-more').isHidden()), '걸어온 길은 여섯 줄까지다');
  await p.locator('.nc-row input.nc-y').first().fill('2026');
  await p.locator('.nc-row input.nc-w').first().fill('조개 영상 편집');
  await p.waitForTimeout(500);
  ok((await p.locator('.nc-live .nc-face:not([hidden])').textContent()).includes('조개 영상 편집'), '걸어온 길을 적으면 명함이 뒷면으로 돌아 그 줄이 보인다');
  await p.locator('input[name=phone]').tap();
  await p.waitForTimeout(150);
  const stuck = await p.evaluate(() => { const r = document.querySelector('.nc-live .nc').getBoundingClientRect(); const at = (y) => !!document.elementFromPoint(r.left + 20, y)?.closest('.nc-live'); const f = document.activeElement.getBoundingClientRect(); return { y: scrollY, top: Math.round(r.top), seen: r.top >= 0 && at(r.top + 4) && at(r.bottom - 4), field: f.top >= r.bottom }; });
  ok(stuck.y > 300 && stuck.seen && stuck.field, '아래 칸을 적을 때도 명함이 위에 통째로 보이고 적는 칸을 가리지 않는다', `굴린 만큼 ${stuck.y} · 명함 위 ${stuck.top}`);
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.locator('.nc-lang button', { hasText: 'English' }).tap();
  await p.locator('.nc-row input.nc-w').first().fill('Clam video');
  const enBack = await p.locator('.nc-live .nc-back').textContent();
  ok(enBack.includes('Clam video') && enBack.includes('Talking with you') && enBack.includes('Next'), 'English를 누르면 줄을 영어로 적고 명함도 영어판이 된다');
  await p.locator('.nc-lang button', { hasText: '한국어' }).tap();
  ok((await p.locator('.nc-row input.nc-w').first().inputValue()) === '조개 영상 편집' && (await p.locator('.nc-live .nc-back').textContent()).includes('당신과 이야기하는 중'), '한국어로 돌아오면 한국어로 적은 것이 그대로다');
  await p.locator('input[name=linkedin]').fill('https://www.linkedin.com/company/acme');
  await p.locator('input[name=github]').focus();
  ok(await p.locator('#linkedin-error').isVisible() && (await p.locator('input[name=linkedin]').getAttribute('aria-invalid')) === 'true', '틀린 링크드인 주소는 그 칸 아래에 알린다');
  await p.getByRole('button', { name: '명함 고치기 끝' }).tap();
  ok((await p.getByRole('heading', { name: '명함 고치기' }).count()) === 1 && (await p.evaluate(() => document.activeElement?.name)) === 'linkedin', '틀린 채로는 저장하지 않고 그 칸으로 간다');
  await p.locator('input[name=linkedin]').fill('https://kr.linkedin.com/in/seal-kim-sample/?utm_source=share');
  ok((await p.locator('.nc-seen').innerText()) === '', '메일 · 전화를 적기 전에는 안내가 없다');
  await p.locator('input[name=mail]').fill('seal@example.com');
  ok((await p.locator('.nc-seen').innerText()) === 'QR을 찍은 사람은 여기 적은 것을 본다.', '메일을 처음 적을 때 한 줄만 알린다');
  await p.locator('.nc-accent[data-k=sky]').tap();
  ok((await p.locator('.nc-live .nc-front, .nc-live .nc-face').first().locator('rect').nth(1).getAttribute('fill')) === '#9ccbff', '강조색을 고르면 줄의 색이 바뀐다');
  await go(p, '#/home');
  await go(p, '#/card/edit');
  ok((await p.locator('input[name=mail]').inputValue()) === 'seal@example.com', '적다가 다른 탭에 다녀와도 적던 것이 남아 있다');
  await p.getByRole('button', { name: '명함 고치기 끝' }).tap();
  await p.getByRole('heading', { name: '내 명함' }).waitFor();
  const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('ces2027.profile.v1')));
  ok(saved.path.length === 1 && saved.path[0].we === 'Clam video' && saved.mail === 'seal@example.com' && saved.accent === 'sky', '저장하면 빈 줄은 빠지고 적은 것만 이 폰에 남는다');

  // 3. 보여 주기
  const s = await open();
  await put(s, FULL);
  await go(s, '#/home');
  // R77(12/6): 한눈에 보기 줄은 줄 전체가 눌린다(줄 가운데를 누른다).
  await s.locator('.glance .setrow.go', { hasText: '내 명함' }).tap();
  // 12/8(항목 137): 홈 "내 명함"은 명함 화면(#/card)으로 가고, 화면 가득은 "보여 주기"로 연다.
  await s.getByRole('button', { name: '보여 주기', exact: true }).tap();
  await s.locator('.show').waitFor();
  await s.waitForTimeout(200);
  const big = await s.evaluate(() => { const r = document.querySelector('.show-card').getBoundingClientRect(); const cover = document.elementFromPoint(40, innerHeight - 10)?.closest('.show'); return { w: Math.round(r.width), h: Math.round(r.height), cover: !!cover, inert: document.querySelector('.tabs').inert, focus: !!document.activeElement.closest('.show') }; });
  ok(big.w >= 366 && big.h >= 655 && big.cover && big.inert && big.focus, '홈에서 한 번에 화면 가득 열린다(390 × 844, 명함을 눕혀서)', `${big.w} × ${big.h}`);
  await shot(s, '3-화면가득-앞');
  const bar = () => s.evaluate(() => { const v = document.querySelector('.show-card .nc-face:not([hidden]) .nc-svg'); const r = [...v.querySelectorAll('rect')].find((x) => x.getAttribute('fill') === '#f0dc48'); return { y: r.getAttribute('y'), h: r.getAttribute('height'), x: Number(r.getAttribute('x')), w: Number(r.getAttribute('width')), back: !!v.closest('.nc-back') }; });
  const f = await bar();
  await s.locator('.show-card').tap();
  await s.waitForTimeout(600);
  const k = await bar();
  ok(!f.back && k.back && f.y === k.y && f.h === k.h && f.x + f.w >= 900 && k.x <= 0, '누르면 뒤집히고, 앞 오른쪽 끝의 줄과 뒤 왼쪽 끝의 줄이 같은 높이로 이어진다');
  await shot(s, '4-화면가득-뒤');
  const wantUrl = cardUrl(encodeCard(FULL, versionFor).code);
  const smallUrl = cardUrl(encodeSmall(FULL, versionFor, 53).code);
  const sameSmall = (url) => JSON.stringify(decodeCard(codeOf(url || '') || '')) === JSON.stringify({ ...cleanCard(FULL), path: [] });
  const same = (url) => JSON.stringify(decodeCard(codeOf(url || '') || '')) === JSON.stringify({ ...cleanCard(FULL), path: cleanCard(FULL).path.map((r) => ({ ...r, we: '', re: '' })) });
  if (canRead) { const got = await readQr(await s.screenshot()); ok(got[0] === smallUrl && sameSmall(got[0]), '화면 가득 뒷면 그림에서 작은 QR을 되읽으면 이름과 연락처가 그대로다(걸어온 길은 큰 QR에)', `${smallUrl.length}자`); }
  await s.getByRole('button', { name: 'QR만 크게' }).tap();
  const qrW = await s.evaluate(() => Math.round(document.querySelector('.show-qr svg').getBoundingClientRect().width));
  if (canRead) { const got = await readQr(await s.screenshot()); ok(got[0] === wantUrl && same(got[0]) && qrW >= 360, '"QR만 크게"에서 되읽으면 걸어온 길까지 그대로다', `${qrW}px`); }
  await shot(s, '5-QR만크게');
  await s.getByRole('button', { name: 'English' }).tap();
  ok((await s.locator('.show-name').innerText()) === 'Seal Kim', '보여 주는 중에 단추 하나로 영어판이 된다');
  await s.getByRole('button', { name: 'Close' }).tap();
  await s.waitForTimeout(400);
  ok((await s.evaluate(() => location.hash)) === '#/card' && (await s.evaluate(() => document.querySelector('.tabs a[aria-current="page"]')?.dataset.tab)) === 'home' && !(await s.evaluate(() => document.querySelector('.tabs').inert || document.body.classList.contains('nc-open'))), '닫으면 온 곳(명함 화면, 아래 탭 홈)으로 돌아가고 탭이 다시 눌린다');
  // 12/8(항목 137): 설정에는 명함 줄이 없다. 명함 화면에서 다시 연다.
  await s.getByRole('button', { name: '보여 주기', exact: true }).tap();
  await s.locator('.show').waitFor();
  await s.waitForTimeout(200);
  ok((await s.locator('.show .nc-btn-on').innerText()) === 'Big QR', '두 번째로 열어도 지난번에 고른 말로 열린다');
  await s.keyboard.press('Escape');
  await s.waitForTimeout(300);
  ok((await s.evaluate(() => location.hash)) === '#/card', 'Esc로도 닫힌다');
  const still = await open({ reducedMotion: 'reduce' });
  await put(still, FULL);
  await go(still, '#/card/show');
  await still.waitForTimeout(200);
  await still.locator('.show-card').tap();
  ok(await still.evaluate(() => !document.querySelector('.show-card .nc-back').hidden && document.querySelector('.show-card .nc-turn').getAnimations().length === 0), '움직임 줄이기면 돌지 않고 바로 바뀐다');
  const awake = await open();
  await awake.addInitScript(() => { window.__lock = { on: 0, off: 0 }; Object.defineProperty(navigator, 'wakeLock', { value: { request: async () => { window.__lock.on += 1; return { release: async () => { window.__lock.off += 1; } }; } } }); });
  await put(awake, FULL);
  await go(awake, '#/card/show');
  await awake.waitForTimeout(250);
  const l1 = await awake.evaluate(() => ({ ...window.__lock }));
  await awake.getByRole('button', { name: '닫기' }).tap();
  await awake.waitForTimeout(300);
  const l2 = await awake.evaluate(() => ({ ...window.__lock }));
  ok(l1.on === 1 && l1.off === 0 && l2.off === 1, '보여 주는 동안 화면이 꺼지지 않게 부탁하고, 닫으면 거둔다(되는 폰에서)');

  // 4. QR 고르기: 링크드인만
  await put(s, FULL);
  await go(s, '#/card');
  await s.locator('.seg', { hasText: '링크드인만' }).tap();
  await s.getByRole('button', { name: '보여 주기', exact: true }).tap();
  await s.getByRole('button', { name: 'QR만 크게' }).tap();
  if (canRead) { const got = await readQr(await s.screenshot()); ok(got[0] === 'https://www.linkedin.com/in/seal-kim-sample', '"링크드인만"을 고르면 QR이 링크드인 주소다'); }

  // 5. 받은 사람: 앱이 없는 새 폰
  const g = await open();
  await go(g, `#card=${codeOf(wantUrl)}`);
  await g.locator('.nc-got').waitFor();
  const guest = await g.evaluate(() => ({ h1: document.querySelector('h1').textContent, tabs: getComputedStyle(document.querySelector('.tabs')).display, btns: [...document.querySelectorAll('.nc-acts .btn')].map((b) => b.textContent).join(' · '), hash: location.hash.length, keys: Object.keys(localStorage).filter((x) => x.startsWith('ces2027.') && !/theme|text|boot|homeMode/.test(x)).join(' ') }));
  ok(guest.h1 === '물개 님의 명함' && guest.tabs === 'none' && guest.btns === '연락처에 저장 · 그림으로 저장 · 링크드인 열기' && guest.hash > 100 && guest.keys === '', '앱이 없는 사람이 열면 같은 명함과 단추 셋이 보이고 이 폰에 아무것도 남지 않는다');
  const frontText = (pg, sel) => pg.evaluate((q) => [...document.querySelectorAll(`${q} .nc-face`)].map((x) => x.textContent).join('|'), sel);
  await put(s, FULL);
  await go(s, '#/card');
  ok((await frontText(g, '.nc-got')) === (await frontText(s, '.nc-page')), '받은 명함의 앞뒤 글이 내 명함과 글자 하나 다르지 않다');
  await shot(g, '6-받은사람', { fullPage: true });
  await g.locator('.nc-open').tap();
  await g.waitForTimeout(500);
  if (canRead) { const got = await readQr(await g.screenshot()); ok(got[0] === smallUrl, '받은 명함의 뒷면 QR도 같은 주소다(또 건넬 수 있다)'); }
  const links = await g.evaluate(() => [...document.querySelectorAll('#view a[href]')].map((a) => a.getAttribute('href')));
  ok(links.every((h) => /^(#\/|https:\/\/(www\.linkedin\.com\/in\/|github\.com\/|octocat\.github\.io)|mailto:seal|tel:0)/.test(h)) && (await g.evaluate(() => [...document.querySelectorAll('#view a[href^="https"]')].every((a) => a.target === '_blank' && a.rel.includes('noopener')))), '링크는 정해 둔 꼴뿐이고 누를 때만 열린다', links.length);
  const en = await open({ locale: 'en-US' });
  await go(en, `#card=${codeOf(wantUrl)}`);
  await en.locator('.nc-got').waitFor();
  ok((await en.locator('h1').innerText()) === "Seal Kim's card" && (await en.getByRole('button', { name: 'Save contact' }).count()) === 1, '영어 폰에서 열면 단추와 안내가 영어다');
  await shot(en, '6-받은사람-영어폰', { fullPage: true });

  // 6. 앱을 쓰는 사람이 찍으면 만난 사람에 남는다 (R34)
  const u = await open();
  await put(u, { nick: '펭귄', tag: 'job' });
  await go(u, `#card=${codeOf(wantUrl)}`);
  await u.locator('.nc-kept').waitFor();
  await u.locator('.nc-open').tap();
  await u.waitForTimeout(500);
  await u.locator('.nc-next').tap();
  ok((await u.evaluate(() => document.activeElement?.name)) === 'next', '뒷면의 "다음 ____"을 누르면 적는 칸으로 간다');
  await u.locator('input[name=next]').fill('7일 3시에 다시 만나기');
  await u.getByRole('button', { name: '적기', exact: true }).tap();
  const people = () => u.evaluate(() => JSON.parse(localStorage.getItem('ces2027.people.v1') || '[]'));
  let who = await people();
  ok(who.length === 1 && who[0].nick === '물개' && who[0].links.map((l) => l.kind).join(' ') === 'linkedin github web card' && /^\d\d\/\d\d 다음: 7일 3시에 다시 만나기$/.test(who[0].note), '앱을 쓰는 사람의 폰에는 만난 사람으로 남고, "다음"은 날짜와 함께 메모가 된다');
  await go(u, `#card=${codeOf(wantUrl)}`);
  await u.locator('.nc-kept').waitFor();
  ok((await people()).length === 1 && (await u.locator('.nc-kept').innerText()).includes('이미 있다'), '두 번 열어도 한 사람이다');
  await go(u, '#/people');
  await u.getByRole('link', { name: '명함', exact: true }).tap();
  await u.locator('.nc-got').waitFor();
  ok((await u.locator('h1').innerText()) === '물개 님의 명함' && await u.locator('#back').isVisible(), '만난 사람에서 받은 명함을 다시 열고 뒤로 올 수 있다');
  await put(u, { nick: '펭귄', tag: 'job' });
  await go(u, '#/people/new');
  if (await u.locator('form.paste').isHidden()) await u.getByRole('button', { name: '주소 붙여넣기' }).tap();
  await u.locator('input[name=addr]').fill(wantUrl);
  await u.getByRole('button', { name: '남기기' }).tap();
  await u.locator('input[name=talk]').waitFor();
  who = await people();
  ok(who.length === 1 && who[0].nick === '물개' && who[0].links.some((l) => l.kind === 'card'), '"명함 받기"에 주소를 붙여 넣어도(카메라로 읽은 것과 같은 길) 이름 · 연락처 · 명함이 남는다');
  await go(u, '#/people/new');
  if (await u.locator('form.paste').isHidden()) await u.getByRole('button', { name: '주소 붙여넣기' }).tap();
  await u.locator('input[name=addr]').fill(wantUrl.slice(0, -9));
  await u.getByRole('button', { name: '남기기' }).tap();
  ok((await u.locator('.panel [role=status]').allInnerTexts()).join(' ').includes('명함 주소를 읽지 못했다') && (await people()).length === 1, '잘린 명함 주소는 받지 않고 한 줄로 알린다');

  // 7. 내려받기: 파일 넷을 실제로 받아 되읽는다
  const d = await open();
  await d.addInitScript(() => { Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true }); Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); });
  await put(d, FULL);
  await go(d, '#/card');
  await d.getByRole('button', { name: '내려받기' }).tap();
  const sheet = d.locator('.pcard');
  const pdfBtn = d.getByRole('button', { name: '인쇄용 PDF 받기' });
  await d.waitForFunction(() => [...document.querySelectorAll('.pcard .pick')].every((b) => !b.disabled), null, { timeout: 20000 });
  ok((await sheet.locator('.setrow').count()) === 5, '내려받기 한 판에 그림 · 인쇄용 PDF · 연락처 파일 · 보내기 · 다른 폰으로 옮기기가 있다');
  ok((await probe(d)).length === 0, '내려받기 판: 넘침 0 · 48px', (await probe(d)).join(' / '));
  await shot(d, '7-내려받기');
  const take = async (act, n = 1) => { const got = []; d.on('download', (x) => got.push(x)); await act(); for (let i = 0; i < 60 && got.length < n; i += 1) await d.waitForTimeout(100); d.removeAllListeners('download'); return Promise.all(got.map(async (x) => ({ name: x.suggestedFilename(), data: await readFile(await x.path()) }))); };
  const iosLike = await d.evaluate(() => /iP(hone|ad|od)/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1));
  const size = (b) => `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`;
  let pngs;
  if (iosLike) {
    await d.getByRole('button', { name: '그림 받기' }).tap();
    await d.locator('.nc-hold img').nth(1).waitFor();
    ok((await d.locator('.nc-hold-say').innerText()) === '그림을 길게 눌러 저장한다', '나누기 판이 없는 아이폰 꼴에서는 그림을 크게 띄우고 "길게 눌러 저장"을 알린다');
    pngs = await d.evaluate(() => Promise.all([...document.querySelectorAll('.nc-hold img')].map(async (i) => Array.from(new Uint8Array(await (await fetch(i.src)).arrayBuffer())))));
    pngs = pngs.map((x, i) => ({ name: ['앞.png', '뒤.png'][i], data: Buffer.from(x) }));
    await d.locator('.nc-hold').getByRole('button', { name: '닫기' }).tap();
  } else pngs = await take(() => d.getByRole('button', { name: '그림 받기' }).tap(), 2);
  ok(pngs.length === 2 && pngs.every((x) => size(x.data) === '1800x1000') && pngs[0].name.normalize('NFC').endsWith('앞.png') && pngs[1].name.normalize('NFC').endsWith('뒤.png'), '그림: 앞 · 뒤 PNG 두 장, 1800 × 1000', pngs.map((x) => `${x.name} ${size(x.data)}`).join(' · '));
  if (canRead) { const got = await readQr(pngs[1].data); ok(got[0] === smallUrl, '내려받은 뒷면 PNG에서 QR을 되읽으면 명함 주소가 그대로다'); }
  const [pdf] = await take(() => pdfBtn.tap());
  const pdfText = pdf.data.toString('latin1');
  const media = [...pdfText.matchAll(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/g)].map((m) => [m[1], m[2]].map((v) => (Number(v) * 25.4 / 72).toFixed(1)).join(' × '));
  const px = [...pdfText.matchAll(/\/Width (\d+) \/Height (\d+)/g)].map((m) => `${m[1]}x${m[2]}`);
  const xref = Number(pdfText.match(/startxref\n(\d+)/)[1]);
  ok(media.join(' | ') === '96.0 × 56.0 | 96.0 × 56.0' && px.join(' ') === '2268x1323 2268x1323' && pdfText.slice(xref, xref + 4) === 'xref', '인쇄용 PDF: 두 쪽, 96 × 56mm(90 × 50 + 바깥 3mm), 600dpi', `${media.join(' | ')} · ${px[0]} · ${Math.round(pdf.data.length / 1024)}KB`);
  const [vcf] = await take(() => d.getByRole('button', { name: '연락처 파일 받기' }).tap());
  const raw = vcf.data.toString('utf8');
  const v = raw.replace(/\r\n /g, '');
  ok(raw.startsWith('BEGIN:VCARD\r\nVERSION:3.0\r\n') && raw.endsWith('END:VCARD\r\n') && v.includes('FN:물개 (Seal Kim)') && v.includes('EMAIL;TYPE=INTERNET:seal.kim@example.com') && v.includes('TEL;TYPE=CELL:01000000000') && raw.split('\r\n').every((x) => Buffer.byteLength(x) <= 75) && !raw.includes('�'), '연락처 파일: 한글이 깨지지 않고 줄이 75바이트 안이다');
  if (SHOTS && name === '크롬') { for (const x of [...pngs, pdf, vcf]) await writeFile(`${SHOTS}/받은-${x.name}`, x.data); }
  await d.evaluate(() => { window.__copied = ''; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.__copied = t; } }, configurable: true }); });
  await d.getByRole('button', { name: '보내기 보내기' }).tap();
  await d.waitForTimeout(100);
  ok((await d.evaluate(() => window.__copied)) === wantUrl, '보내기: 나누기 판이 없으면 명함 링크를 복사한다');
  const sh = await open();
  await sh.addInitScript(() => { window.__shared = []; Object.defineProperty(navigator, 'canShare', { value: () => true }); Object.defineProperty(navigator, 'share', { value: async (x) => { window.__shared.push({ files: (x.files || []).map((q) => `${q.name} ${q.type} ${navigator.userActivation?.isActive}`), url: x.url }); } }); Object.defineProperty(navigator, 'userAgent', { value: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1' }); });
  await put(sh, FULL);
  await go(sh, '#/card');
  await sh.getByRole('button', { name: '내려받기' }).tap();
  await sh.waitForFunction(() => [...document.querySelectorAll('.pcard .pick')].every((b) => !b.disabled), null, { timeout: 20000 });
  for (const n of ['그림 받기', '인쇄용 PDF 받기', '연락처 파일 받기', '보내기 보내기', '다른 폰으로 옮기기 보내기']) { await sh.getByRole('button', { name: n }).tap(); await sh.waitForTimeout(80); }
  const shared = await sh.evaluate(() => window.__shared);
  ok(shared.length === 5 && shared[0].files.length === 2 && shared[0].files[0].includes('image/png') && shared[1].files[0].includes('application/pdf') && shared[2].files[0].includes('text/vcard') && shared[3].url === wantUrl && shared[4].url === moveUrl(FULL) && !JSON.stringify(shared).includes('false'), '아이폰에서는 다섯 가지 모두 폰의 나누기 판으로 간다(누른 손길 안에서)');

  // 8. 남이 꾸민 주소
  const x = await open();
  await x.addInitScript(() => { window.__hit = 0; });
  const evil = { nick: '<img src=x onerror=window.__hit=1>', tag: 'stu', nameEn: '"><script>window.__hit=1</script>', line: '<svg onload=window.__hit=1>‮거꾸로', lineEn: '<a href=javascript:window.__hit=1>x</a>', path: [{ y: '<b>1', w: '<iframe src=//evil>', r: '&lt;' }], github: 'octocat' };
  // 다듬지 않은 채로 담는다(한도와 주소 꼴을 지키지 않는 남의 프로그램처럼)
  const rawCode = await x.goto(`${URL0}version.json`).then(() => x.evaluate(async ([e]) => {
    const src = await (await fetch('/cardcode.js')).text();
    const url = URL.createObjectURL(new Blob([src.replace('const card = edition(cleanCard(profile));', 'const card = profile;')], { type: 'text/javascript' }));
    const M = await import(url);
    const base = { nick: '', nameEn: '', line: '', lineEn: '', linkedin: '', github: '', discord: '', site: '', mail: '', phone: '', accent: 'sun', lang: 'ko', tag: 'stu', path: [] };
    const make = (o) => M.encodeCard({ ...base, ...o, path: (o.path || []).map((r) => ({ y: '', w: '', r: '', we: '', re: '', ...r })) }).code;
    return {
      html: make({ ...e, github: 'https://github.com/octocat' }),
      long: make({ nick: '가'.repeat(200), line: 'A'.repeat(200) }),
      js: make({ nick: '나쁜링크', linkedin: 'https://www.linkedin.com/in/../../evil', github: 'https://github.com/octocat/evil?x=1', discord: 'javascript:alert(1)', site: 'https://user:pw@evil.example', mail: 'a@b.c?bcc=x@evil.example', phone: '+1;javascript' }),
      site: make({ nick: '사이트', site: 'https://evil.example:8080/x', discord: 'https://discord.gg.evil.example/a' }),
      empty: make({ nick: '​‮' }),
    };
  }, [evil]));
  // 꾸민 링크를 "만든 명함 가져오기"에 붙여도 글자로만 들어간다.
  await put(x, null);
  for (const [k, c] of Object.entries(rawCode)) {
    await go(x, '#/card');
    await x.evaluate(() => sessionStorage.removeItem('ces2027.cardDraft'));
    await go(x, '#/card');
    await x.getByRole('button', { name: '만든 명함 가져오기' }).tap();
    await x.getByLabel('만든 명함 가져오기').fill(`https://evil.example/#card=${c}`);
    await x.waitForTimeout(350);
    const r = await x.evaluate(() => ({ hit: window.__hit, bad: document.querySelectorAll('#view img, #view script, #view iframe, #view [onerror], #view [onload], #view foreignObject').length, v: [...document.querySelectorAll('.nc-form input:not([type=radio]):not([type=checkbox])')].map((n) => n.value).join('|'), saved: localStorage.getItem('ces2027.profile.v1'), err: document.querySelector('#bring-error')?.hidden }));
    ok(r.hit === 0 && r.bad === 0 && r.saved === null && !/javascript:|user:pw|bcc=|8080|discord\.gg\.evil/.test(r.v.replace(/<a href=javascript:[^|]*/, '')) && (k !== 'empty' || r.err === false), `꾸민 링크를 가져오기에 붙여도 실행 0 · 이상한 주소 0 · 저장 0 (${k})`);
  }
  await go(x, `#card=${rawCode.html}`);
  await x.locator('.nc-got').waitFor();
  await x.waitForTimeout(400);
  const h = await x.evaluate(() => ({ hit: window.__hit, bad: document.querySelectorAll('#view img, #view script, #view iframe, #view [onerror], #view [onload], #view foreignObject').length, h1: document.querySelector('h1').textContent, links: [...document.querySelectorAll('#view a[href]')].map((a) => a.href).filter((u) => !u.startsWith(location.origin)) }));
  ok(h.hit === 0 && h.bad === 0 && h.h1.startsWith('<img src=x') && h.links.join() === 'https://github.com/octocat', '이름 · 한 줄 · 걸어온 길에 <img onerror> · <script> · <svg onload> · <iframe>을 넣어도 글자로만 보인다(실행 0)', h.h1);
  ok((await probe(x)).length === 0, '꾸민 글로도 넘침이 없다', (await probe(x)).join(' / '));
  const nameCut = decodeCard(rawCode.long);
  ok(nameCut === null || ([...nameCut.nick].length <= 20 && nameCut.line.length <= 60), '아주 긴 글은 한도에서 자른다', nameCut ? `${[...nameCut.nick].length}자 · ${nameCut.line.length}자` : '읽지 않음');
  await go(x, `#card=${rawCode.js}`);
  await x.locator('.nc-got').waitFor();
  const jl = await x.evaluate(() => [...document.querySelectorAll('#view a[href]')].map((a) => a.getAttribute('href')));
  ok(jl.every((u2) => u2.startsWith('#/')), '이상한 링크(javascript: · 아이디가 든 주소 · 위로 가는 길 · 덧붙인 메일)는 하나도 링크가 되지 않는다', jl.join(' '));
  const st = decodeCard(rawCode.site);
  ok(st && st.site === '' && st.discord === '' && decodeCard(rawCode.empty) === null, '포트가 붙은 사이트 · 닮은 디스코드 주소는 버리고, 안 보이는 글자뿐인 이름은 읽지 않는다');
  const c0 = codeOf(wantUrl);
  const broken = { '잘린 것': c0.slice(0, -5), '한 자리 바꾼 것': `${c0.slice(0, 40)}${(Number(c0[40]) + 1) % 10}${c0.slice(41)}`, 글자: '<img src=x onerror=window.__hit=1>', 빈것: '', '10만 자': '1'.repeat(100000), 퍼센트: '%E0%A4%A%3Cscript%3E', 경로: '../../home' };
  const res = [];
  for (const [n, c] of Object.entries(broken)) { await go(x, `#card=${c}`); const t = await x.locator('h1').innerText(); res.push(`${n}:${t === '명함을 읽지 못했다' && (await x.evaluate(() => window.__hit)) === 0}`); }
  ok(res.every((r) => r.endsWith('true')), '깨진 주소 일곱 가지는 "명함을 읽지 못했다" 한 줄로 끝난다', res.join(' '));
  await shot(x, '8-깨진주소');

  // 9. 옛 명함
  await put(s, OLD);
  await go(s, '#/card');
  const oldText = await frontText(s, '.nc-page');
  ok(oldText.includes('옛물개') && oldText.includes('octocat') && oldText.includes('seal.bot') && oldText.includes('장년'), '옛 꼴의 명함(profile.v1)이 그대로 새 디자인으로 열린다');
  ok(JSON.stringify(await s.evaluate(() => JSON.parse(localStorage.getItem('ces2027.profile.v1')))) === JSON.stringify(OLD), '열어 보기만 해서는 옛 명함의 값이 바뀌지 않는다');

  // 10. 크기 · 테마 · 글자 · 긴 것 · 빈 것
  const wrong = [];
  let looked = 0;
  // 사파리 엔진은 느려서 폭 셋 · 글자 양 끝만 본다.
  const wkOnly = name !== '크롬';
  // 크기마다 창 하나씩 나란히 돈다.
  await Promise.all((wkOnly ? [[360, 740], [390, 844], [844, 390]] : [[360, 740], [390, 844], [430, 932], [844, 390], [667, 375]]).map(async ([w, hh]) => {
    const m = await open({ deviceScaleFactor: 1, viewport: { width: w, height: hh } });
    for (const theme of ['light', 'dark']) for (const text of wkOnly ? [1, 4] : [1, 2, 3, 4]) for (const [pn, prof] of [['꽉', FULL], ['긴', LONG], ['긴영어', { ...LONG, lang: 'en' }], ['빈', BARE]]) {
      // 어둡게는 크기를 바꾸지 않으므로 양 끝 글자만 본다.
      if (theme === 'dark' && (pn === '긴영어' || text === 2 || text === 3)) continue;
      await put(m, prof, theme, text);
      const at = async (where, act) => { await act?.(); const r = await probe(m); looked += 1; if (r.length) wrong.push(`${w} ${theme} 글자${text} ${pn} ${where}: ${r.slice(0, 3).join(', ')}`); };
      await go(m, '#/card'); await at('내 명함');
      await go(m, '#/card/edit'); await at('고치기', () => m.waitForTimeout(30));
      await go(m, '#/card/show'); await m.waitForTimeout(60); await at('가득 앞');
      await at('가득 뒤', async () => { await m.locator('.show-card').tap(); await m.waitForTimeout(430); });
      await at('QR', () => m.locator('.nc-btn-on').tap());
      const code = encodeCard(prof, versionFor).code;
      await go(m, `#card=${code}`); await at('받은 것');
    }
  }));
  ok(wrong.length === 0, `360 · 390 · 430 · 가로 둘 × 밝게 · 어둡게 × 글자 네 단계 × 꽉 찬 · 긴 · 빈 명함: 화면 ${looked}개에서 넘침 0 · 누르는 곳 48px 이상 · 명함 속 글이 겹치거나 5.5pt보다 작은 것 0 · "null" 글자 0`, wrong.length ? `\n   ${wrong.slice(0, 14).join('\n   ')}\n   모두 ${wrong.length}` : '');

  // 11. 안전하지 않은 주소(같은 와이파이): 나누기 · 복사 · 꺼짐 막기가 없어도 된다
  if (LAN) {
    const n = await open();
    await put(n, FULL, 'light', 1, LAN);
    const env = await n.evaluate(() => ({ secure: isSecureContext, share: !!navigator.share, lock: !!navigator.wakeLock, clip: !!navigator.clipboard }));
    await go(n, '#/card/show', LAN);
    await n.waitForTimeout(200);
    await n.locator('.show-card').tap();
    await n.waitForTimeout(500);
    let lanUrl = '';
    if (canRead) { [lanUrl] = await readQr(await n.screenshot()); ok(lanUrl?.startsWith(`${LAN}#card=`) && sameSmall(lanUrl), '같은 와이파이 주소에서는 QR도 그 주소다(폰 둘로 시험하려고)', LAN); }
    await n.getByRole('button', { name: '닫기' }).tap();
    await n.waitForTimeout(300);
    await n.getByRole('button', { name: '내려받기' }).tap();
    await n.waitForFunction(() => [...document.querySelectorAll('.pcard .pick')].every((b) => !b.disabled), null, { timeout: 20000 });
    await n.getByRole('button', { name: '보내기 보내기' }).tap();
    await n.waitForTimeout(200);
    const said = await n.evaluate(() => document.querySelector('.pcard [role=status]').textContent);
    ok(!env.secure && /복사/.test(said), '안전하지 않은 주소에서도 오류 없이 보내기가 다른 길(복사)로 간다', `${JSON.stringify(env)} · ${said}`);
    if (lanUrl) { const q = await open(); await go(q, lanUrl.slice(LAN.length), LAN); ok((await q.locator('h1').innerText()) === '물개 님의 명함', '그 주소를 새 폰에서 열면 명함이 열린다'); }
  }

  ok(errors.length === 0, '화면 오류 0', errors.slice(0, 3).join(' / '));
  ok(outside.length === 0, '앱 밖으로 나간 요청 0', [...new Set(outside)].slice(0, 3).join(' '));
  for (const ctx of browser.contexts()) if (ctx !== reader.context()) await ctx.close();
}

await run('크롬', chrome);
const wk = await pw.webkit.launch().catch(() => null);
if (wk) { await run('사파리 엔진', wk); await wk.close(); } else console.log('주의 | WebKit이 없어 크롬만 봤다.');
await chrome.close();
console.log(`\n됨 ${good} · 안 됨 ${bad}`);
if (bad) process.exitCode = 1;
