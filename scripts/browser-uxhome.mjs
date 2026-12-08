// R77 시험(2026-12-06, 장부 252): 홈과 설정의 줄 한 꼴 · 홈에서 설정 · 일기 쓰기 두 칸 · 지도 길(얇게 · 흰 테 · 핀과 글자 아래) · 깨진 글자 0.
// 크롬과 사파리 엔진(WebKit) 둘 다, 390px 폰 크기, 밝게 · 어둡게. 두 번째로 열 때 · 탭을 오갈 때 · 인터넷을 끊었을 때도 본다.
// 마지막에 같은 와이파이 주소(http://192.168…)로 직접 열어 본다: 그 주소에서는 serviceWorker · navigator.share · crypto.randomUUID · navigator.storage가 없다.
// 쓰는 법: node scripts/browser-uxhome.mjs <지은 dist 폴더> [--no-lan]
//   dist는 자료가 든 것(scripts/stamp.mjs까지 돈 것). 이 시험이 그 폴더를 127.0.0.1(과 이 컴퓨터의 와이파이 주소)에서 잠깐 연다. 끝나면 닫는다.
//   Playwright는 playwright-cli(전역)의 것을 쓴다. 다른 곳의 것을 쓰려면 PLAYWRIGHT_CORE=<playwright-core 폴더>.
// 사람 · 일기는 모두 지어낸 것이다(물개 · octocat).

import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { extname, join } from 'node:path';

const need = createRequire(process.env.PLAYWRIGHT_CORE ? `${process.env.PLAYWRIGHT_CORE}/package.json` : '/opt/homebrew/lib/node_modules/@playwright/cli/package.json');
const pw = need(process.env.PLAYWRIGHT_CORE ? '.' : 'playwright-core');
const args = process.argv.slice(2);
const dist = args.find((a) => !a.startsWith('--'));
const NO_LAN = args.includes('--no-lan');
if (!dist) { console.error('쓰는 법: node scripts/browser-uxhome.mjs <지은 dist 폴더> [--no-lan]'); process.exit(2); }

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8', '.gz': 'application/gzip' };
const serve = (host) => new Promise((ok, no) => {
  const s = createServer(async (req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); res.end(); return; }
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const file = join(dist, p);
    try { if (p.includes('..') || !(await stat(file)).isFile()) throw 0; res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' }); res.end(await readFile(file)); } catch { res.writeHead(404); res.end(); }
  });
  s.once('error', no);
  s.listen(0, host, () => ok(s));
});
const server = await serve('127.0.0.1');
const URL0 = `http://127.0.0.1:${server.address().port}/`;

const ex = JSON.parse(await readFile(join(dist, 'data/exhibitors.json'), 'utf8')).ex;
const byName = new Map(ex.map((r) => [r[1], r]));
const rows = ['LG Electronics', 'Waymo', 'Qualcomm', 'Agility Robotics', 'Red Hat'].map((n) => byName.get(n)).filter((r) => r && r[7]?.[0]);
if (rows.length < 3) { console.error('시험에 쓸 회사(부스가 있는 곳)를 자료에서 못 찾았다.'); process.exit(2); }
const INTERESTS = rows.map((r) => ({ id: r[0], day: 1 }));
// 옛 꼴 일기(R77 전): 회사 · 푸는 문제 · 느낀 점 · 누구에게가 든 것. 쓰는 화면에서 칸이 사라져도 이 글은 남아 있어야 한다.
const OLD = { id: 'old-ux', date: '2027-01-06', exId: '', company: '물개 로봇', booth: '', saw: '물건을 집어 옮기는 팔을 봤다.', felt: '창고 일에 바로 쓰일 것 같다.', problem: '물류 창고 직원 · 무거운 짐 나르기', for: ['stu'], sent: null };
const PEOPLE = [{ id: 'p1', met: '2027-01-06', metAt: Date.now() - 3600e3, name: 'octocat', links: [{ kind: 'github', url: 'https://github.com/octocat' }], memo: '로봇 팔 이야기' }];

let bad = 0, good = 0;
const ok = (cond, what, more = '') => { if (cond) good += 1; else bad += 1; console.log(`${cond ? '됨' : '!! 안 됨'} | ${what}${more !== '' ? ` · ${more}` : ''}`); };
const skip = (what, why) => console.log(`건너뜀 | ${what} · ${why}`);
const launch = (engine) => (engine === 'chromium' ? pw.chromium.launch({ channel: 'chromium' }).catch(() => pw.chromium.launch({ channel: 'chrome' })) : pw.webkit.launch());

// 화면에 "null" · "undefined" · "NaN"이 글자로 새어 나온 곳. 보이는 글과 읽개가 읽는 이름, 그림의 자리 값(NaN이면 그림이 사라진다)을 본다.
const BROKEN = () => {
  const bad = [];
  const re = /(^|[^A-Za-z])(null|undefined|NaN)([^A-Za-z]|$)/;
  const root = document.body;
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) { if (n.parentElement?.closest('script, style')) continue; if (re.test(n.nodeValue)) bad.push(`글 "${n.nodeValue.trim().slice(0, 40)}"`); }
  const ATTRS = ['aria-label', 'title', 'alt', 'placeholder', 'href', 'value', 'points', 'd', 'transform', 'cx', 'cy', 'x', 'y', 'r', 'width', 'height', 'stroke-width', 'stroke-dasharray', 'viewBox'];
  for (const node of root.querySelectorAll('*')) for (const a of ATTRS) { const v = node.getAttribute(a); if (v && re.test(v)) bad.push(`${node.tagName.toLowerCase()}[${a}="${v.slice(0, 40)}"]`); }
  return bad;
};

async function open(engine, theme, base = URL0, seedTheme = true) {
  const browser = await launch(engine);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: engine === 'chromium', acceptDownloads: true, colorScheme: theme, locale: 'ko-KR' });
  // 시험 브라우저는 공유 창을 열 수 없다. 공유 창이 거절된 폰처럼 두고(NotAllowedError) 파일로 내려받는 길을 본다.
  await ctx.addInitScript(() => { if (navigator.share) Object.defineProperty(navigator, 'share', { configurable: true, value: () => Promise.reject(new DOMException('시험', 'NotAllowedError')) }); });
  await ctx.addInitScript(([items, old, people, th]) => {
    if (location.protocol === 'about:') return; // 빈 쪽에는 저장소가 없다
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    const put = (k, v) => localStorage.setItem(`ces2027.${k}`, JSON.stringify(v));
    if (th) put('theme.v1', th);
    put('profile.v1', { nick: '물개', tag: 'stu', line: '바다에서 온 개발자' });
    put('interests.v1', items);
    put('diary.v1', [old]);
    put('people.v1', people);
    put('hometip.v1', { closed: true });
    put('mapHint.v1', 1); put('mapRough.v1', 1);
  }, [INTERESTS, OLD, PEOPLE, seedTheme ? theme : null]);
  const page = await ctx.newPage();
  const errs = [], outside = [];
  // 앱의 오류가 아닌 것은 뺀다: 쪽을 다시 열 때 끊긴 요청(사파리 엔진이 "due to access control checks"로 적는다) · 인터넷을 끊었을 때의 요청 실패 · http 주소에서 브라우저가 막은 위치 요청(앱은 "내 위치 모름"으로 받는다).
  const NOISE = /Failed to load resource|net::ERR_INTERNET_DISCONNECTED|due to access control checks|Access to geolocation was blocked|서비스 워커/;
  page.on('pageerror', (e) => { if (!NOISE.test(e.message)) errs.push(e.message); });
  page.on('console', (m) => { if (m.type() === 'error' && !NOISE.test(m.text())) errs.push(`console: ${m.text()}`); });
  page.on('request', (r) => { if (!/^(data|blob|about):/.test(r.url()) && !r.url().startsWith(new URL(base).origin)) outside.push(r.url()); });
  // 화면 옮기기: 앱이 열려 있으면 사람이 링크를 누를 때처럼 주소 끝(#)만 바꾼다. 사파리 엔진의 page.goto는 #만 바뀌어도 쪽을 통째로 다시 열어, 기다린 화면이 한 번 사라진다.
  const go = async (hash, wait) => {
    if (page.url().startsWith(base)) await page.evaluate((h) => { if (location.hash === h) dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = h; }, hash);
    else await page.goto(`${base}${hash}`);
    if (wait) await page.locator(wait).first().waitFor({ timeout: 20000 });
    await page.waitForTimeout(250);
  };
  // 처음부터 새로 열기(앱을 껐다 켠 것처럼).
  const cold = async (hash, wait) => { await page.goto('about:blank').catch(() => {}); await page.goto(`${base}${hash}`); if (wait) await page.locator(wait).first().waitFor({ timeout: 20000 }); await page.waitForTimeout(250); };
  const store = (k) => page.evaluate((key) => JSON.parse(localStorage.getItem(`ces2027.${key}`) || 'null'), k);
  const broken = [];
  const scan = async (where) => { for (const b of await page.evaluate(BROKEN)) broken.push(`${where}: ${b}`); };
  const press = async (loc) => { await loc.scrollIntoViewIfNeeded(); await loc.tap().catch(() => loc.click()); };
  return { browser, ctx, page, errs, outside, go, cold, store, scan, broken, press };
}

// ---- 1. 홈과 설정: 같은 일은 같은 꼴 ----
async function rowsPart(t, tag) {
  const { page, go, store, scan, press } = t;
  // 줄 한 꼴을 잰다: 열리는 줄(›)은 줄 가운데를 눌러도 그 줄의 링크 · 단추가 받고, 그 자리에서 하는 줄은 밑줄 글자만 눌린다.
  const measure = () => page.evaluate(() => {
    const px = (n, k) => getComputedStyle(n)[k];
    const seg = document.querySelector('#view .seg');
    const groups = [...document.querySelectorAll('#view .setgroup')].map((g) => ({ label: g.querySelector('.label').textContent, picks: [...g.querySelectorAll('.seg')].map((b) => b.textContent), pressed: g.querySelector('.seg[aria-pressed="true"]')?.textContent || '', cls: g.querySelector('.seg').className }));
    const go = [...document.querySelectorAll('#view .setrow.go')];
    const hits = go.map((li) => { li.scrollIntoView({ block: 'center' }); const r = li.getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { name: li.querySelector('b').textContent, h: Math.round(r.height), whole: !!top && (top === li.querySelector('.rowgo') || li.querySelector('.rowgo').contains(top)), chev: !!li.querySelector('.rowgo svg'), named: !!li.querySelector('.rowgo').getAttribute('aria-label') }; });
    const picks = [...document.querySelectorAll('#view .setrow:not(.go) .pick')].filter((b) => b.offsetHeight > 0).map((b) => ({ text: b.textContent, h: Math.round(b.getBoundingClientRect().height), line: px(b, 'textDecorationLine') }));
    const first = go[0];
    const alarm = [...document.querySelectorAll('#view .setrow')].find((li) => li.querySelector('b')?.textContent === '알림');
    const ids = [...document.querySelectorAll('[id]')].map((n) => n.id);
    return {
      groups, hits, picks,
      seg: seg ? { h: Math.round(seg.getBoundingClientRect().height), font: px(seg, 'fontSize'), radius: px(seg, 'borderRadius'), weight: px(seg, 'fontWeight') } : null,
      row: first ? { name: `${px(first.querySelector('b'), 'fontSize')}/${px(first.querySelector('b'), 'fontWeight')}`, state: px(first.querySelector('.setrow-state'), 'fontSize'), min: px(first, 'minHeight'), padding: px(first, 'paddingLeft') } : null,
      alarm: alarm?.querySelector('.setrow-state')?.textContent || '',
      small: [...document.querySelectorAll('#view .seg, #view .pick, #view .btn')].filter((b) => b.offsetHeight > 0 && b.getBoundingClientRect().height < 44).map((b) => b.textContent),
      wide: document.documentElement.scrollWidth,
      dup: ids.filter((id, i) => ids.indexOf(id) !== i),
    };
  });
  await go('#/home', '.home-set .seg');
  const home = await measure();
  await scan(`${tag} 첫 화면`);
  await go('#/settings', '.setpanel .seg');
  const set = await measure();
  await scan(`${tag} 설정`);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  ok(home.groups.length === 2 && same(home.groups, set.groups) && home.groups[0].label === '글자 크기' && home.groups[1].label === '화면 색', `${tag} · 홈과 설정에 같은 칸 단추 둘(글자 크기 · 화면 색)이 같은 차례 · 같은 글자 · 같은 고른 값으로 있다`, home.groups.map((g) => `${g.label}: ${g.picks.join('/')} → ${g.pressed}`).join(' | '));
  ok(same(home.seg, set.seg) && home.seg.h >= 44, `${tag} · 칸 단추의 크기 · 글자 · 모서리가 홈과 설정에서 같다`, `홈 ${JSON.stringify(home.seg)} · 설정 ${JSON.stringify(set.seg)}`);
  ok(same(home.row, set.row), `${tag} · 줄의 이름 · 값 글자 크기와 높이 · 안쪽 여백이 홈과 설정에서 같다`, `홈 ${JSON.stringify(home.row)} · 설정 ${JSON.stringify(set.row)}`);
  const allGo = [...home.hits, ...set.hits];
  ok(allGo.length >= 7 && allGo.every((h) => h.whole && h.chev && h.named && h.h >= 56), `${tag} · 열리는 줄(›) ${allGo.length}개는 홈에서도 설정에서도 줄 가운데를 누르면 눌리고, 끝에 ›가 있고, 56px 이상이다`, allGo.filter((h) => !(h.whole && h.chev && h.named && h.h >= 56)).map((h) => `${h.name} ${h.h}px 줄 전체 ${h.whole}`).join(', ') || `홈 ${home.hits.length}줄 · 설정 ${set.hits.length}줄`);
  const allPick = [...home.picks, ...set.picks];
  ok(allPick.length >= 3 && allPick.every((p) => /underline/.test(p.line) && p.h >= 44), `${tag} · 그 자리에서 하는 일(${allPick.length}개)은 홈에서도 설정에서도 밑줄 글자 단추이고 44px 이상이다`, allPick.filter((p) => !/underline/.test(p.line) || p.h < 44).map((p) => `${p.text} ${p.h}px ${p.line}`).join(', ') || [...new Set(allPick.map((p) => p.text))].join(' · '));
  ok(home.alarm !== '' && home.alarm === set.alarm, `${tag} · 알림 줄이 홈과 설정에서 같은 값을 보인다`, `"${home.alarm}"`);
  ok(!home.small.length && !set.small.length && home.wide <= 390 && set.wide <= 390, `${tag} · 누르는 것 가운데 44px보다 작은 것 0, 옆으로 넘침 0`, `작은 것 ${[...home.small, ...set.small].join(', ') || '없음'} · 너비 ${home.wide}/${set.wide}px`);
  ok(!home.dup.length && !set.dup.length, `${tag} · 같은 id가 둘인 곳이 없다(줄 이름표가 엇갈리지 않는다)`, [...home.dup, ...set.dup].join(', '));

  // 홈에서 바꾸면 설정에도 바뀌어 있다(한 벌). "저장" 단추 없이 누르면 바로 남는다.
  await go('#/home', '.home-set .seg');
  const sizeNow = async () => { await page.locator('#view .setrow b').first().waitFor({ timeout: 10000 }); return page.evaluate(() => { const b = document.querySelector('#view .setrow b'); return `${document.documentElement.dataset.text}단계 ${b ? getComputedStyle(b).fontSize : '?'}`; }); };
  const size0 = await sizeNow();
  await press(page.locator('.home-set .seg', { hasText: /^크게$/ }));
  const size1 = await sizeNow();
  await go('#/settings', '.setpanel .seg');
  const inSet = await page.locator('.setpanel .seg[aria-pressed="true"]').allInnerTexts();
  await press(page.locator('.setpanel .seg', { hasText: /^기본$/ }));
  await go('#/home', '.home-set .seg');
  const back = await page.locator('.home-set .seg[aria-pressed="true"]').allInnerTexts();
  ok(size1 !== size0 && inSet.includes('크게') && back.includes('기본') && (await page.locator('#view button', { hasText: /^저장/ }).count()) === 0, `${tag} · 홈에서 글자 크기를 "크게"로 바꾸면 바로 커지고 설정에도 "크게"다. 설정에서 "기본"으로 돌리면 홈도 돌아온다(저장 단추 없음)`, `${size0} → ${size1} · 설정 ${inSet.join('/')} · 홈 ${back.join('/')}`);

  // 화면 색: 쪽을 다시 열지 않고 그 자리에서 바뀐다(보던 자리 그대로).
  const other = (await store('theme.v1')) === 'dark' ? '밝게' : '어둡게';
  const mine = other === '밝게' ? '어둡게' : '밝게';
  await page.evaluate(() => { window.__kept = 1; });
  await page.locator('.home-set').scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => ({ bg: getComputedStyle(document.body).backgroundColor, y: Math.round(scrollY) }));
  await press(page.locator('.home-set .seg', { hasText: new RegExp(`^${other}$`) }));
  await page.waitForTimeout(350);
  const after = await page.evaluate(() => ({ bg: getComputedStyle(document.body).backgroundColor, y: Math.round(scrollY), kept: window.__kept === 1 }));
  ok(after.bg !== before.bg && after.kept && Math.abs(after.y - before.y) <= 2, `${tag} · 홈에서 화면 색을 "${other}"로 바꾸면 쪽을 다시 열지 않고 색만 바뀐다(보던 자리 그대로)`, `${before.bg} → ${after.bg} · 다시 열림 ${!after.kept} · 자리 ${before.y} → ${after.y}`);
  await press(page.locator('.home-set .seg', { hasText: new RegExp(`^${mine}$`) }));
  await page.waitForTimeout(200);

  // 창: 아래에서 올라오고(0.26초), Esc로 닫히면 누른 줄로 초점이 돌아온다.
  await go('#/diary', '#view .setrow.go'); // 12/8: "후기" 줄은 일기 탭 아래로 옮겼다(항목 137)
  const goal = page.locator('.setrow.go', { has: page.locator('b', { hasText: /^후기$/ }) }).locator('.rowgo'); // 12/6: "목표" 줄을 빼서 "후기" 줄의 창으로 본다
  await goal.scrollIntoViewIfNeeded();
  await goal.click();
  await page.locator('.pcard').waitFor();
  const sheet = await page.evaluate(() => { const c = getComputedStyle(document.querySelector('.pcard')); return { name: c.animationName, ms: c.animationDuration, inside: document.querySelector('.pcard').contains(document.activeElement) || document.activeElement === document.querySelector('.pcard') }; });
  await scan(`${tag} 후기 창`);
  await page.keyboard.press('Escape');
  await page.locator('.pcard').waitFor({ state: 'hidden', timeout: 3000 }).catch(() => {});
  const focusBack = await page.evaluate(() => document.activeElement?.classList.contains('rowgo') && document.activeElement.closest('.setrow').querySelector('b').textContent === '후기');
  ok(sheet.name === 'pcard-up' && sheet.ms === '0.26s' && sheet.inside && !(await page.locator('.pcard').isVisible()) && focusBack, `${tag} · 창은 아래에서 올라오고(0.26초) Esc로 닫히면 누른 줄로 초점이 돌아온다`, `${sheet.name} ${sheet.ms} · 창 안 초점 ${sheet.inside} · 돌아옴 ${focusBack}`);
}

// ---- 2. 일기: 쓰는 칸은 사진 + "이게 뭐였나" 둘, 옛 일기는 그대로 ----
async function diaryPart(t, tag, { download = true } = {}) {
  const { page, go, store, scan, press } = t;
  await go('#/diary/new', 'form.diary-form');
  const blobOk = await page.evaluate(async () => {
    try {
      const db = await new Promise((res, rej) => { const r = indexedDB.open('ces2027-probe', 1); r.onupgradeneeded = () => r.result.createObjectStore('a'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
      await new Promise((res, rej) => { const tx = db.transaction('a', 'readwrite'); tx.objectStore('a').put(new Blob(['x'], { type: 'image/jpeg' }), 'k'); tx.oncomplete = res; tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error); });
      db.close(); indexedDB.deleteDatabase('ces2027-probe');
      return true;
    } catch { return false; }
  });
  const f = await page.evaluate(() => { const form = document.querySelector('form.diary-form'); return { inputs: [...form.querySelectorAll('textarea, select, input:not([type=file])')].map((n) => n.name), photo: form.querySelectorAll('button.photo-pick').length, file: form.querySelectorAll('input[type=file]').length, more: form.querySelectorAll('details, select').length, label: form.querySelector('label.field .label')?.textContent, submit: [...form.querySelectorAll('button[type=submit]')].map((b) => b.textContent) }; });
  await scan(`${tag} 일기 쓰기`);
  ok(f.inputs.join() === 'saw' && f.photo === 1 && f.file === 1 && f.more === 0 && f.label === '이게 뭐였나' && f.submit.length === 1, `${tag} · 일기 쓰기: 칸이 둘뿐이다(사진 · "이게 뭐였나"). 더 적기 · 고르는 칸이 없다`, `글 칸 [${f.inputs.join()}] · 사진 칸 ${f.photo} · 단추 ${f.submit.join()}`);
  // 둘 다 비면 막는다.
  await press(page.locator('form.diary-form button[type=submit]'));
  await page.waitForTimeout(250);
  const blocked = await page.locator('form.diary-form .error:not([hidden])').allInnerTexts();
  ok(blocked.join().includes('사진을 넣거나 한 줄 적는다') && (await store('diary.v1')).length === 1, `${tag} · 사진도 글도 없으면 남기지 않고 칸 아래에 한 줄로 알린다`, blocked.join());
  // 글만 있어도 남는다.
  await page.locator('textarea[name=saw]').fill('투명 화면 시연. 가전이 서로 말을 건넨다.');
  await press(page.locator('form.diary-form button[type=submit]'));
  await page.waitForFunction(() => location.hash === '#/diary', null, { timeout: 8000 });
  let list = await store('diary.v1');
  const textOnly = list.find((e) => e.saw.startsWith('투명 화면'));
  ok(list.length === 2 && !!textOnly && !textOnly.photo && !!textOnly.id && !/undefined|null/.test(textOnly.id), `${tag} · 글만 적어도 남는다(일기 2개)`, `번호 ${String(textOnly?.id).slice(0, 12)}…`);
  // 사진만 있어도 남는다.
  await go('#/diary/new', 'form.diary-form');
  const png = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 1600; c.height = 1200; const x = c.getContext('2d'); x.fillStyle = '#8a9bb5'; x.fillRect(0, 0, 1600, 1200); x.fillStyle = '#2f3b52'; x.fillRect(240, 260, 700, 420); return c.toDataURL('image/png').split(',')[1]; });
  await page.locator('form.diary-form input[type=file]').setInputFiles({ name: 'p.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  const shrunk = await page.waitForFunction(() => /로 줄였다/.test(document.querySelector('form.diary-form')?.innerText || ''), null, { timeout: 15000 }).then(() => true, () => false);
  const note = await page.locator('form.diary-form [role=status]').first().innerText().catch(() => '');
  await scan(`${tag} 일기 쓰기(사진)`);
  await press(page.locator('form.diary-form button[type=submit]'));
  await page.waitForFunction(() => location.hash === '#/diary', null, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(400);
  list = await store('diary.v1');
  const photoOnly = list.find((e) => e.photo);
  const thumb = await page.locator('.av-photo').count();
  if (blobOk) ok(shrunk && list.length === 3 && !!photoOnly && photoOnly.saw === '' && thumb >= 1, `${tag} · 사진만 넣어도 남고, 목록 줄에 작은 사진이 보인다(일기 3개)`, `${note} · 목록 사진 ${thumb}`);
  else {
    // 이 시험 브라우저(임시 창)는 IndexedDB에 사진(Blob)을 못 담는다. 그때 앱은 반쪽 일기를 남기지 않고 까닭을 말해야 한다.
    const why = await page.locator('form.diary-form .error:not([hidden])').allInnerTexts();
    ok(shrunk && list.length === 2 && why.join().includes('사진을 이 폰에 담지 못했다'), `${tag} · (이 시험 창은 사진을 못 담는다) 사진을 못 담으면 반쪽 일기를 남기지 않고 까닭과 "사진 빼기"를 알린다`, why.join().slice(0, 60));
    await go('#/diary', '#view h1');
  }
  const total = list.length;
  await scan(`${tag} 일기 목록`);
  // 옛 일기: 카드에 옛 칸이 그대로 보인다.
  await press(page.getByRole('button', { name: /물개 로봇 일기 카드 열기/ }));
  await page.locator('.pcard').waitFor();
  const card = await page.locator('.pcard').innerText();
  await scan(`${tag} 옛 일기 카드`);
  ok(card.includes('푸는 문제') && card.includes(OLD.problem) && card.includes(OLD.felt) && card.includes(OLD.saw), `${tag} · 옛 일기 카드가 열리고 옛 칸(푸는 문제 · 느낀 점)이 그대로 보인다`, card.replace(/\s+/g, ' ').slice(0, 90));
  // 옛 일기를 고쳐도 옛 칸은 지워지지 않는다.
  await go(`#/diary/edit/${OLD.id}`, 'form.diary-form');
  const editFields = await page.evaluate(() => [...document.querySelectorAll('form.diary-form textarea, form.diary-form select, form.diary-form input:not([type=file])')].map((n) => n.name));
  await page.locator('textarea[name=saw]').fill('고쳐 적었다: 물건을 집는 팔.');
  await press(page.locator('form.diary-form button[type=submit]'));
  await page.waitForFunction(() => location.hash === '#/diary', null, { timeout: 8000 });
  const kept = (await store('diary.v1')).find((e) => e.id === OLD.id);
  ok(editFields.join() === 'saw' && kept.saw.startsWith('고쳐 적었다') && kept.problem === OLD.problem && kept.felt === OLD.felt && kept.company === OLD.company && kept.date === OLD.date && kept.for?.[0] === 'stu', `${tag} · 옛 일기를 고쳐도(칸은 그대로 둘) 회사 · 날짜 · 푸는 문제 · 느낀 점 · 누구에게가 남는다`, `${kept.company} ${kept.date} · "${kept.problem}" · "${kept.felt}"`);
  // 내보내기 파일에 옛 칸이 든다.
  if (!download) return;
  await go('#/settings', '.setpanel .seg');
  const btn = page.getByRole('button', { name: '일기 · 대화 · 사진 전부 파일로' });
  await btn.scrollIntoViewIfNeeded();
  const dl = await Promise.all([page.waitForEvent('download', { timeout: 10000 }), btn.click()]).then(([d]) => d, () => null);
  const file = dl ? JSON.parse(await readFile(await dl.path(), 'utf8')) : null;
  const out = file?.entries?.find((e) => e.id === OLD.id);
  ok(!!file && file.entries.length === total && out?.problem === OLD.problem && out?.felt === OLD.felt && out?.company === OLD.company, `${tag} · 내보내기 파일에 일기가 다 들고 옛 일기의 옛 칸도 그대로 든다`, file ? `${dl.suggestedFilename()} · 일기 ${file.entries.length}개 · "${out?.problem}"` : '파일이 안 내려왔다');
}

// ---- 3. 지도 길: 얇게 · 흰 테 · 핀과 글자 아래 · 실제 길 · 시작과 끝 ----
async function mapPart(t, tag, { three = true } = {}) {
  const { page, go, scan, press } = t;
  await go('#/map/day/1', 'svg.map .route-order polyline');
  await page.waitForFunction(() => document.querySelector('.mapx')?.dataset.roadnet, null, { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(900);
  const read = () => page.evaluate(() => {
    const svg = document.querySelector('svg.map');
    const world = svg.querySelector('.world');
    const kids = [...world.children];
    const at = (sel) => kids.indexOf(world.querySelector(sel));
    const label = kids.findIndex((g) => g.getAttribute('font-weight') === '700');
    const lines = [...world.querySelectorAll('.route-order polyline')].map((n) => ({ w: Number(n.getAttribute('stroke-width')), rk: Number(n.dataset.rk), add: Number(n.dataset.radd || 0), style: n.dataset.rstyle, fixed: n.getAttribute('vector-effect'), n: n.points.numberOfItems, cap: n.getAttribute('stroke-linecap') }));
    const layer = world.querySelector('.route-order');
    const mapx = document.querySelector('.mapx');
    return { routeW: Number(mapx.dataset.routeW), roadnet: Number(mapx.dataset.roadnet || 0), order: at('.route-order'), nav: at('.route-nav'), pins: label - 1, label, me: at('#me-layer'), pinCount: kids[label - 1]?.querySelectorAll('circle').length || 0, labelCount: kids[label]?.children.length || 0, lines, hidden: layer.getAttribute('aria-hidden'), events: layer.getAttribute('pointer-events') };
  });
  const far = await read();
  await scan(`${tag} 지도`);
  const core = far.lines.find((l) => !l.add && l.rk === 1);
  const casing = far.lines.find((l) => l.add === 2);
  ok(far.order >= 0 && far.order < far.nav && far.nav < far.pins && far.pins < far.label && far.label < far.me && far.pinCount >= 3, `${tag} · 길 선은 번호 핀과 글자 아래 층이다(차례 선 ${far.order} < 안내 선 ${far.nav} < 핀 ${far.pins} < 글자 ${far.label} < 내 자리 ${far.me})`, `핀 ${far.pinCount}개 · 글자 ${far.labelCount}개`);
  ok(far.routeW >= 2 && far.routeW <= 4.5 && !!core && Math.abs(core.w - far.routeW) < 0.011 && !!casing && Math.abs(casing.w - far.routeW - 2) < 0.011 && far.lines.every((l) => l.fixed === 'non-scaling-stroke' && l.cap === 'round') && far.hidden === 'true' && far.events === 'none', `${tag} · 길의 굵기는 정해 둔 대로다: 2 ~ 4.5px(지금 ${far.routeW}px) + 흰 테 2px(${casing?.w}px), 끝이 둥글고 누르는 것을 막지 않는다`);
  ok(far.roadnet > 500 && core.n > INTERESTS.length, `${tag} · 길은 곧은 줄이 아니라 받아 둔 실제 길을 따라 꺾인다`, `길 그물 선분 ${far.roadnet}개 · 회사 ${INTERESTS.length}곳을 점 ${core?.n}개로 이음`);
  // 가까이 보면 조금 굵어지고, 멀리 보면 가늘어진다(정해 둔 범위 안에서).
  await page.evaluate(() => { const g = document.querySelector('#view > .page').mapApi; const b = g.bounds; g.fit([b[0], b[1], b[2], b[3]]); });
  await page.waitForTimeout(700);
  const wide = await read();
  await page.evaluate(() => { const g = document.querySelector('#view > .page').mapApi; const p = [...g.spots.values()][0]; g.fit([p.x - 12, p.z - 12, p.x + 12, p.z + 12]); });
  await page.waitForTimeout(700);
  const near = await read();
  const nearCore = near.lines.find((l) => !l.add && l.rk === 1);
  ok(wide.routeW === 2 && near.routeW === 4.5 && Math.abs(nearCore.w - 4.5) < 0.011, `${tag} · 캠퍼스 전체를 보면 2px, 부스까지 다가가면 4.5px로 같이 굵어진다(더 굵어지지 않는다)`, `멀리 ${wide.routeW}px · 가까이 ${near.routeW}px`);

  // 길 안내: 내 자리(부스로 맞춤)에서 다른 홀의 회사까지.
  const from = rows[0], to = rows[1];
  await page.evaluate(([key]) => { const g = document.querySelector('#view > .page').mapApi; const s = g.spots.get(key); const [place, code] = key.split('|'); localStorage.setItem('ces2027.where.v1', JSON.stringify({ by: 'booth', campus: 'LVCC', place, code, x: s.x, z: s.z, at: Date.now() })); }, [from[7][0].split('@').reverse().join('|')]);
  await go('#/home', '.home-set');
  await go(`#/map/go/${encodeURIComponent(to[0])}`, 'svg.map .route-nav polyline');
  await page.waitForFunction(() => document.querySelector('.mapx')?.dataset.roadnet, null, { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(1600);
  const nav = await page.evaluate(() => {
    const svg = document.querySelector('svg.map');
    const world = svg.querySelector('.world');
    const box = svg.getBoundingClientRect();
    const lines = [...world.querySelectorAll('.route-nav polyline')];
    const r = world.querySelector('.route-nav').getBoundingClientRect();
    const bar = document.querySelector('.navbar')?.getBoundingClientRect();
    return {
      n: lines.length, styles: [...new Set(lines.map((l) => l.dataset.rstyle || 'solid'))], ws: [...new Set(lines.map((l) => Number(l.getAttribute('stroke-width'))))].sort((a, b) => a - b), routeW: Number(document.querySelector('.mapx').dataset.routeW),
      start: world.querySelectorAll('.route-nav [data-start]').length, pin: world.querySelectorAll('#me-layer [data-endpin]').length, top: world.querySelectorAll('#me-layer polyline').length,
      dim: world.querySelector('.route-order').getAttribute('opacity'),
      inside: r.left >= box.left - 1 && r.right <= box.right + 1 && r.top >= box.top - 1 && r.bottom <= (bar ? bar.top : box.bottom) + 1, size: `${Math.round(r.width)}×${Math.round(r.height)}`,
      bar: document.querySelector('.navbar')?.innerText.replace(/\s+/g, ' ') || '',
    };
  });
  await scan(`${tag} 길 안내`);
  ok(nav.n >= 2 && nav.styles.includes('solid') && nav.ws[0] >= 2 && nav.ws[nav.ws.length - 1] <= 6.5 && nav.ws.includes(nav.routeW) && nav.ws.includes(nav.routeW + 2) && nav.top === 0, `${tag} · 길 안내 선도 같은 굵기(${nav.routeW}px + 흰 테)이고 핀 · 글자 아래 층에 있다. 실제 길은 실선, 짐작은 점선이다`, `줄 ${nav.n}개 · 꼴 ${nav.styles.join('/')} · 굵기 ${nav.ws.join('/')}`);
  ok(nav.start === 1 && nav.pin === 1 && nav.dim === '0.28', `${tag} · 시작(흰 점)과 끝(핀)이 하나씩 있고, 안내하는 동안 차례 선은 흐려진다`, `시작 ${nav.start} · 끝 ${nav.pin} · 차례 선 ${nav.dim}`);
  ok(nav.inside && /\d+(m|km)/.test(nav.bar) && !/NaN|undefined|null/.test(nav.bar), `${tag} · 길 전체가 한 화면에 들어오고(아래 띠에 가리지 않는다) 띠에 남은 거리가 나온다`, `길 ${nav.size}px · ${nav.bar.slice(0, 60)}`);
  if (three) {
    const b3 = page.locator('.ctls button', { hasText: /^3D$/ });
    await press(b3.first());
    const up = await page.waitForFunction(() => document.querySelector('canvas.map')?.dataset.routeW, null, { timeout: 20000 }).then(() => true, () => false);
    await page.waitForTimeout(600);
    const w3 = up ? Number(await page.evaluate(() => document.querySelector('canvas.map').dataset.routeW)) : NaN;
    await scan(`${tag} 3D 길 안내`);
    ok(up && w3 >= 2 && w3 <= 4.5, `${tag} · 3D에서도 같은 셈으로 굵기를 정한다(2 ~ 4.5px)`, `${w3}px`);
  }
  await page.evaluate(() => localStorage.removeItem('ces2027.where.v1'));
}

// ---- 4. 두 번째로 열 때 · 탭을 오갈 때 ----
async function againPart(t, tag) {
  const { page, go, scan } = t;
  await go('#/home', '.home-set .seg');
  const count = () => page.evaluate(() => ({ lists: document.querySelectorAll('#view .setlist').length, sets: document.querySelectorAll('#view .home-set').length, rows: document.querySelectorAll('#view .setrow').length, groups: document.querySelectorAll('#view .setgroup').length }));
  const first = await count();
  for (let round = 0; round < 2; round += 1) {
    for (const [name, wait] of [['지도', 'svg.map'], ['갈 곳', '#view h1'], ['일기', '#view h1'], ['설정', '.setpanel .seg'], ['홈', '.home-set .seg']]) {
      const tab = page.locator('nav a', { hasText: new RegExp(`^${name}$`) }).first();
      await tab.tap().catch(() => tab.click());
      await page.locator(wait).first().waitFor({ timeout: 20000 });
      await page.waitForTimeout(200);
      if (round === 1) await scan(`${tag} 탭 ${name}`);
    }
  }
  const afterTabs = await count();
  await page.reload();
  await page.locator('.home-set .seg').first().waitFor({ timeout: 20000 });
  const afterReload = await count();
  const same = JSON.stringify(first) === JSON.stringify(afterTabs) && JSON.stringify(first) === JSON.stringify(afterReload);
  ok(same && first.sets === 1 && first.groups === 2, `${tag} · 탭을 두 바퀴 오가고 다시 열어도 홈의 줄 · 설정 묶음이 겹쳐 생기지 않는다`, `처음 ${JSON.stringify(first)} · 탭 뒤 ${JSON.stringify(afterTabs)} · 다시 연 뒤 ${JSON.stringify(afterReload)}`);
}

// ---- 5. 인터넷을 끊은 채 ----
async function offlinePart(t, tag) {
  const { page, ctx, cold: go, store } = t;
  await go('#/home', '.home-set .seg');
  const ready = await page.waitForFunction(() => /다 담았다/.test(document.body.innerText) && !!navigator.serviceWorker?.controller, null, { timeout: 90000 }).then(() => true, () => false);
  if (!ready) { skip(`${tag} · 인터넷을 끊은 채 열기`, '이 엔진에서는 앱이 폰에 다 담기지 않았다(서비스 워커)'); return; }
  // 끊은 뒤에는 화면마다 처음부터 새로 연다(앱을 껐다 켠 것처럼).
  await ctx.setOffline(true);
  const seen = {};
  await go('#/home', '.home-set .seg').then(() => { seen.home = true; }, () => { seen.home = false; });
  await go('#/settings', '.setpanel .seg').then(() => { seen.settings = true; }, () => { seen.settings = false; });
  await go('#/diary/new', 'form.diary-form').then(() => { seen.diary = true; }, () => { seen.diary = false; });
  const n0 = (await store('diary.v1')).length;
  await page.locator('textarea[name=saw]').fill('인터넷 없이 적었다.').catch(() => {});
  await page.locator('form.diary-form button[type=submit]').click().catch(() => {});
  await page.waitForFunction(() => location.hash === '#/diary', null, { timeout: 8000 }).catch(() => {});
  const n1 = (await store('diary.v1')).length;
  await go('#/map/day/1', 'svg.map .route-order polyline').then(() => { seen.map = true; }, () => { seen.map = false; });
  const net = await page.waitForFunction(() => document.querySelector('.mapx')?.dataset.roadnet, null, { timeout: 15000 }).then(() => true, () => false);
  await ctx.setOffline(false);
  ok(seen.home && seen.settings && seen.diary && seen.map && n1 === n0 + 1 && net, `${tag} · 인터넷을 끊어도 첫 화면 · 설정 · 일기 쓰기 · 지도(길 선)가 열리고, 일기가 남는다`, `${JSON.stringify(seen)} · 일기 ${n0} → ${n1} · 길 그물 ${net}`);
}

// ---- 6. 같은 와이파이 주소(http://192.168…)로 직접 열기 ----
async function lanPart(engine) {
  const tag = `${engine === 'chromium' ? '크롬' : '사파리 엔진'} · 와이파이 주소`;
  const ip = Object.values(networkInterfaces()).flat().find((n) => n && n.family === 'IPv4' && !n.internal && /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(n.address))?.address;
  if (!ip) { skip(tag, '이 컴퓨터에 와이파이(사설) 주소가 없다'); return; }
  let lan;
  try { lan = await serve(ip); } catch (e) { skip(tag, `그 주소로 열 수 없다(${e.code})`); return; }
  const base = `http://${ip}:${lan.address().port}/`;
  const t = await open(engine, 'light', base);
  try {
    await t.go('#/home', '.home-set .seg');
    const has = await t.page.evaluate(() => ({ secure: isSecureContext, sw: 'serviceWorker' in navigator, share: typeof navigator.share === 'function', uuid: typeof crypto?.randomUUID === 'function', storage: !!navigator.storage }));
    console.log(`     ${tag}: 안전한 주소 ${has.secure} · serviceWorker ${has.sw} · share ${has.share} · randomUUID ${has.uuid} · storage ${has.storage}`);
    ok(!has.secure, `${tag} · 안전하지 않은 주소(http)로 열렸다(폰에서 여는 것과 같은 조건)`, base.replace(/\d+\.\d+\.\d+\.\d+/, '192.168.x.x'));
    await rowsPart(t, tag);
    await diaryPart(t, tag);
    await mapPart(t, tag, { three: false });
    ok(!t.broken.length, `${tag} · 글자 마디에 null · undefined · NaN이 없다`, t.broken.slice(0, 4).join(' | '));
    ok(!t.errs.length, `${tag} · 화면 오류 0(없는 기능을 불러 터지는 곳이 없다)`, t.errs.slice(0, 3).join(' | ').slice(0, 300));
  } finally { await t.browser.close(); await new Promise((r) => lan.close(r)); }
}

try {
  for (const engine of ['chromium', 'webkit']) {
    for (const theme of ['light', 'dark']) {
      const tag = `${engine === 'chromium' ? '크롬' : '사파리 엔진'} · ${theme === 'light' ? '밝게' : '어둡게'}`;
      console.log(`\n## ${tag}`);
      const t = await open(engine, theme);
      try {
        await rowsPart(t, tag);
        await diaryPart(t, tag);
        await mapPart(t, tag);
        await againPart(t, tag);
        if (theme === 'light') await offlinePart(t, tag);
        ok(!t.broken.length, `${tag} · 글자 마디에 null · undefined · NaN이 없다(첫 화면 · 설정 · 창 · 일기 · 지도 · 길 안내 · 3D · 탭 다섯)`, t.broken.slice(0, 4).join(' | '));
        ok(!t.errs.length, `${tag} · 화면 오류 0`, t.errs.slice(0, 3).join(' | ').slice(0, 300));
        ok(!t.outside.length, `${tag} · 앱 밖으로 나간 요청 0`, t.outside.slice(0, 3).join(' '));
      } finally { await t.browser.close(); }
    }
  }
  if (!NO_LAN) { console.log('\n## 같은 와이파이 주소'); for (const engine of ['chromium', 'webkit']) await lanPart(engine); }
} catch (e) {
  bad += 1;
  console.log(`!! 시험이 멈췄다 | ${String(e.stack || e).slice(0, 900)}`);
} finally {
  await new Promise((r) => server.close(r));
  server.closeAllConnections?.();
}
console.log(`\n됨 ${good} · 안 됨 ${bad}`);
process.exit(bad ? 1 : 0);
