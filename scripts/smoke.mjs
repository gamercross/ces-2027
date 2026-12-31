// 지은 것(dist)을 폰이 쓰는 그대로 읽어 본다: 첫 화면, 코어(core.wasm), 자료, 찾기.
// 쓰는 법: node scripts/smoke.mjs dist
// 전시사 자료가 없으면(공식 사이트에서 받지 못한 날) 코어만 지어낸 색인으로 본다.

import { readFile, appendFile, stat , readdir} from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadCore } from '../web/core.js';

const dist = process.argv[2] || 'dist';
const lines = [];
let failed = 0;
function check(ok, what) {
  lines.push(`${ok ? '됨' : '안 됨'} | ${what}`);
  if (!ok) failed += 1;
}
const exists = (p) => stat(join(dist, p)).then(() => true, () => false);
const json = async (p) => JSON.parse(await readFile(join(dist, p), 'utf8'));

const html = await readFile(join(dist, 'index.html'), 'utf8');
check(html.includes('글로벌 어학연수') && html.includes('비공식'), '첫 화면에 이름과 "비공식"이 있다');
check(!/[?&]key=/.test(html), '첫 화면에 API 키 자리가 없다');

const wasm = await readFile(join(dist, 'core.wasm'));
const core = await loadCore(wasm);
check(true, `코어를 읽었다 (core.wasm ${(wasm.length / 1024).toFixed(1)} KB)`);

// 명함 QR: 다른 QR 구현과 칸마다 맞춰 본 값(2026-11-20)에서 바뀌지 않았는지 본다.
const { qrCells } = await import('../web/qr.js');
const print = (text) => {
  const cells = qrCells(text);
  let x = 2166136261;
  for (const row of cells) for (const v of row) { x ^= v; x = Math.imul(x, 16777619) >>> 0; }
  return `${cells.length}:${x.toString(16)}`;
};
const QR = [['https://github.com/octocat', '25:da63c817'], ['seal.bot', '21:a6c1afb1'], ['https://discord.gg/' + 'a'.repeat(150), '53:cd12c59a']];
check(QR.every(([text, want]) => print(text) === want), '명함 QR이 맞춰 본 값과 같다 (판 1 · 2 · 9)');
let tooLong = false;
try { qrCells('a'.repeat(214)); } catch { tooLong = true; }
check(tooLong, 'QR에 담기에 긴 글(214바이트)은 거절한다');
{
  // 명함 통째(R75)의 큰 QR: 오류 정정 L · 판 1 ~ 15의 낱말 수가 표준의 셈과 맞고, 첫 세 판 너비가 그대로다.
  const src = await readFile(new URL('../web/qr.js', import.meta.url), 'utf8');
  const table = JSON.parse(`[${src.match(/const BLOCKS_L = \[([\s\S]*?)\n\];/)[1].replace(/,\s*$/, '')}]`);
  const raw = (v) => { let r = (16 * v + 128) * v + 64; if (v >= 2) { const n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; } return Math.floor(r / 8); };
  const off = table.map((row, v) => (row && row.slice(1).reduce((n, [k, size]) => n + k * (size + row[0]), 0) !== raw(v) ? v : 0)).filter(Boolean);
  const { versionFor } = await import('../web/qr.js');
  const head = 'https://gamercross.github.io/ces-2027/#card=';
  const widths = [60, 400, 900, 1138].map((n) => qrCells(head + '7'.repeat(n), undefined, 'L').length);
  let over = false;
  try { qrCells(head + '7'.repeat(1139), undefined, 'L'); } catch { over = true; }
  check(off.length === 0 && table.length === 16 && widths.join() === '33,53,69,77' && over && versionFor(head.length, 1138) === 15 && versionFor(head.length, 1139) === 0, `명함 통째의 QR: 판 15까지의 낱말 수가 표준과 같고, 숫자 1138자까지 담고 넘치면 거절한다 (칸 ${widths.join(' · ')})`);
}

const info = await json('data/info.json');
check(info.show.days.length === 4 && info.campuses.length === 3 && info.badge.spots.length > 0 && info.moving.length > 0 && /^\d{4}-\d\d-\d\d$/.test(info.read), `알아둘 것: 날짜 4 · 캠퍼스 3 · 오가는 법 ${info.moving.length} · 배지 ${info.badge.spots.length}곳 · 읽은 날짜 ${info.read}`);
const isCes = (s) => s && /^https:\/\/www\.ces\.tech\//.test(s.url) && /^\d{4}-\d\d-\d\d$/.test(s.read);
check(isCes(info.show.source) && isCes(info.movingSource) && isCes(info.badge.source) && info.campuses.every((c) => isCes(c.source)) && info.recheck.includes('다시 확인'), '알아둘 것: 묶음마다 CES 공식 출처와 확인한 날짜가 있고 "가기 전에 다시 확인" 안내가 있다');
const settings = await json('data/settings.json');
{
  const model = await json('data/speech-model.json');
  const { totalBytes, toMB } = await import('../web/speech-model.js');
  const expected = [...model.runtime.files.filter((f) => !f.notice), ...model.dictation.files].reduce((n, f) => n + f.bytes, 0);
  const ui = await readFile(join(dist, 'talk-ui.js'), 'utf8');
  check(model.dictation.revision.length === 40 && model.dictation.license === 'MIT' && model.dictation.licenseSource.startsWith('https://github.com/moonshine-ai/moonshine/')
    && totalBytes(model) === expected && toMB(expected) === 45 && /와이파이에서 받기를 권해요/.test(ui),
  `폰 안 받아쓰기 모델: 판 · MIT 출처가 고정되고 받기 전에 ${toMB(expected)}MB와 와이파이 권장을 보인다 (${(expected / 1048576).toFixed(1)} MiB)`);
}

// 오가는 법(교통): 줄마다 CES 공식 출처와 확인 날짜, 2027 안내가 없거나 어긋나는 줄은 "확인 필요".
{
  const transit = await json('data/transit.json');
  const places = await json('data/places.json');
  const tr = await import('../web/transit.js');
  const isDate = (s) => /^\d{4}-\d\d-\d\d$/.test(s);
  const kinds = new Set(['hotel', 'cspace', 'express', 'airport', 'media', 'monorail', 'loop', 'rideshare', 'hub']);
  const ids = new Set(transit.lines.map((l) => l.id));
  const shapeOk = transit.lines.every((l) => l.id && kinds.has(l.kind) && l.ko && ['confirmed', 'check'].includes(l.status) && Array.isArray(l.stops) && l.stops.every((s) => s.ko && s.board && s.query) && (l.schedule === null || transit.schedules[l.schedule]));
  check(shapeOk && ids.size === transit.lines.length && isDate(transit.read), `교통 자료: ${transit.lines.length}줄의 꼴이 맞다 (종류 · 상태 · 타는 곳 · 시간표)`);
  const srcs = transit.lines.flatMap((l) => l.sources);
  const CES = /^https:\/\/www\.ces\.tech\//;
  check(transit.lines.every((l) => l.sources.length > 0) && srcs.every((s) => CES.test(s.url) && isDate(s.read) && s.ko) && CES.test(transit.guide.url) && CES.test(transit.flyer.url), `교통 자료: 줄마다 출처와 확인 날짜가 있고 출처 ${srcs.length}개가 모두 CES 공식 사이트(ces.tech)다`);
  const parts = Object.values(transit.schedules).flat().flatMap((d) => d.parts);
  check(parts.every((p) => transit.parts[p.part] && /^\d\d:\d\d$/.test(p.from) && /^\d\d:\d\d$/.test(p.to) && p.from < p.to && Number.isInteger(p.every) && p.every > 0), `교통 자료: 시간표 ${parts.length}토막의 시각 · 간격이 맞다`);
  const checks = transit.lines.filter((l) => l.status === 'check');
  check(checks.length > 0 && checks.every((l) => l.todo && l.note), `교통 자료: "확인 필요" 줄은 ${checks.length}개이고 모두 무엇을 확인할지(할 일)를 적었다`);
  const text = JSON.stringify(transit);
  check([...text.matchAll(/작년/g)].every((m) => text.slice(m.index, m.index + 12).startsWith('작년(CES 2026)')) && !/@[a-z]+\.[a-z]/i.test(text), '교통 자료: 작년 것을 적을 때는 "작년(CES 2026)"이라고 밝혔고, 메일 주소는 없다');
  const link = tr.stopLink(places, transit.lines.find((l) => l.id === 'r9').stops[1]);
  const link2 = tr.stopLink(places, transit.lines.find((l) => l.id === 'r2').stops[0]);
  check(link.startsWith('https://www.google.com/maps/search/?api=1&query=') && link.includes(encodeURIComponent('201 Sands Ave')) && link2.includes(encodeURIComponent('Treasure Island Las Vegas, Las Vegas, NV')) && !/[?&]key=/.test(link + link2), '교통 자료: 타는 곳의 구글맵 주소는 Maps URLs(키 없음)이고, 장소 자료의 주소를 쓴다');
  const tt = tr.timetable(transit, transit.lines.find((l) => l.id === 'r9'));
  check(tt.length === 3 && tt[1].parts[0] === '하루 내내 7:30 ~ 18:30 · 10분마다', '교통 자료: Tech Express 시간표가 전단대로 읽힌다 (수 ~ 금 7:30 ~ 18:30, 10분마다)');
  const n = tr.counts(transit);
  const root = (p) => readFile(new URL(`../${p}`, import.meta.url), 'utf8');
  const [app, mapJs, pagesYml, linksYml] = await Promise.all([root('web/app.js'), root('web/views/map.js'), root('.github/workflows/pages.yml'), root('.github/workflows/links.yml')]);
  check(!/transit\.js|#\/transit/.test(app) && !/from '\.\/transit\.js'/.test(mapJs) && !mapJs.includes("#/transit"), '교통(셔틀) 화면은 앱에서 뺐다(바깥 길은 구글맵). 앱 · 지도에 그 화면으로 가는 길이 없다');
  check(pagesYml.includes('data/transit.json') && linksYml.includes('--in data/transit.json'), '교통 자료는 배포에 담기고, 출처 링크 살피기(check-links)가 이 파일도 본다');
  lines.push(`교통 | 줄 ${n.total}개: 2027 확인됨 ${n.confirmed} · 확인 필요 ${n.check} · 읽은 날짜 ${transit.read}`);
}

// 회사 사진 · 로고: 공식 자료에 있는 로고 파일 이름만 싣고, 설정이 꺼져 있으면 그림 주소로 아무것도 묻지 않는다.
{
  const lg = await import('../web/logos.js');
  const fake = { v: '2026-11-21', ex: [['A1'], ['B2'], ['C3'], ['D4'], ['E5']] };
  const logos = { v: '2026-11-21', base: 'https://exhibitors.ces.tech/mys_shared/CES27/logos/', kinds: ['png', '~jpg'], map: '01---', extra: { 4: 'odd-name.PNG' } };
  const open = lg.openLogos(logos, fake);
  check(lg.logoUrl(open, 'A1') === `${logos.base}A1.png` && lg.logoUrl(open, 'B2') === `${logos.base}b2.jpg` && lg.logoUrl(open, 'C3') === null && lg.logoUrl(open, 'E5') === `${logos.base}odd-name.PNG` && lg.logoUrl(open, 'ZZ') === null, '로고 주소: 전시사 id에서 공식 주소를 셈한다 (id.png · 소문자 id.jpg · 따로 적은 이름 · 없음)');
  check(lg.openLogos({ ...logos, v: 'old' }, fake) === null && lg.openLogos({ ...logos, base: 'https://example.com/' }, fake) === null && lg.openLogos({ ...logos, map: '0' }, fake) === null && lg.logoUrl(lg.openLogos({ ...logos, extra: { 4: '../x.png' } }, fake), 'E5') === null, '로고 주소: 판이 다르거나 · 공식 사이트 주소가 아니거나 · 줄 수가 다르거나 · 파일 이름이 이상하면 쓰지 않는다');
  check(typeof settings.companyImage === 'boolean', `설정 companyImage(회사 카드의 로고 단추)가 있다 (지금 ${settings.companyImage ? '켬' : '끔'})`);
  // 꺼져 있으면: 설정 하나만 묻고 로고 자료도 그림 주소도 묻지 않으며, 줄에 아무것도 더하지 않는다.
  const asked = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url) => { asked.push(String(url)); return { ok: true, status: 200, json: async () => ({ companyImage: false }) }; };
  const { attachImage } = await import('../web/company-image.js');
  let touched = 0;
  const li = { querySelector: () => { touched += 1; return null; } };
  attachImage(li, 'A1', '이름', fake);
  await new Promise((r) => setTimeout(r, 30));
  globalThis.fetch = realFetch;
  check(asked.length === 1 && asked[0] === 'data/settings.json' && touched === 0, `로고: 설정이 꺼져 있으면 설정 말고는 아무것도 묻지 않고 줄도 그대로다 (물은 것 ${asked.join() || '없음'})`);
  if (await exists('data/logos.json') && await exists('data/exhibitors.json')) {
    const real = await json('data/logos.json');
    const ex = await json('data/exhibitors.json');
    const opened = lg.openLogos(real, ex);
    const urls = ex.ex.map((row) => lg.logoUrl(opened, row[0]));
    const got = urls.filter(Boolean);
    check(opened && real.base === 'https://exhibitors.ces.tech/mys_shared/CES27/logos/' && got.length === real.n && got.every((u) => /^https:\/\/exhibitors\.ces\.tech\/mys_shared\/CES27\/logos\/[A-Za-z0-9_-]+\.(png|jpe?g)$/i.test(u)), `로고 자료: 전시사 ${ex.ex.length}곳 가운데 ${got.length}곳에 공식 로고 주소가 있고, 모두 exhibitors.ces.tech의 로고 폴더다`);
    const size = (await stat(join(dist, 'data/logos.json'))).size;
    lines.push(`로고 | 공식 자료에 로고 ${got.length}곳 (${((got.length / ex.ex.length) * 100).toFixed(0)}%) · data/logos.json ${(size / 1024).toFixed(1)} KB`);
  }
}
// 듣기 (깊게 6): 두 길의 자리, 폰이 못 하는 것은 안 된다고 돌려주는지, 일기 초안의 꼴.
{
  const speech = await import('../web/speech.js');
  check(!(await exists('data/phrases.json')) && !(await exists('translator.js')) && !(await exists('translator-ui.js')) && !(await exists('translate-model.js')) && !(await exists('translate-model.worker.js')) && !(await exists('views/translate.js')) && !(await exists('views/ask.js')) && !(await exists('views/deep.js')) && ((await json('lab/model.json')).approved === true || !(await exists('vendor/translate/source-tokenizer.json'))), '번역 코드 · 물어볼 말 자료는 앱에 없고(2026-11-22에 지웠다), 단어 사전은 번역 시험 모델을 받기로 정한 뒤에만 있다');
  check(settings.speech === 'on-device' && speech.modeOf({}) === 'on-device' && speech.modeOf({ speech: 'x' }) === 'on-device' && speech.modeOf({ speech: 'device-service' }) === 'device-service' && speech.modeOf(settings, 'device-service') === 'device-service' && speech.modeOf(settings, 'nope') === 'on-device' && speech.modeOf({ speech: 'device-service' }, 'on-device') === 'on-device', '받아쓰기를 어디서 하나: 두 길을 다 두고 쓰는 사람이 고른다. 고르기 전 기본값은 "폰 안에서만"이다');
  check(settings.companyImage === true && !('translationModel' in settings) && !('translation' in (await json('data/speech-model.json'))), '회사 로고는 켬으로 두고, 영한 번역 모델의 설정과 목록은 없다');
  const talkUi = await readFile(join(dist, 'talk-ui.js'), 'utf8');
  check(speech.allowedMode('device-service', null) === 'on-device' && speech.allowedMode('device-service', '2026-11-21') === 'device-service' && speech.allowedMode('on-device', null) === 'on-device' && /인터넷이 필요하고 소리가 구글 · 애플로 가요/.test(speech.SERVICE_NOTE) && talkUi.includes('speechConsent.v1') && talkUi.includes('SERVICE_NOTE'), '폰의 음성 인식 서비스 길: "인터넷이 필요하고 소리가 구글 · 애플로 가요"를 보이고 한 번 확인받은 뒤에만 쓴다 (확인이 없으면 폰 안에서만)');
  const bare = await speech.capabilities('on-device', { navigator: {} });
  check(Object.values(bare).every((c) => c.ok === false && c.why.length > 0), '아무 기능도 없는 폰: 읽어 주기 · 받아쓰기 · 녹음을 "안 됨"과 까닭으로 돌려준다 (숨기지 않는다)');
  class OnlyService {}
  const onlyService = { navigator: {}, webkitSpeechRecognition: OnlyService };
  const a = await speech.capabilities('on-device', onlyService);
  const b = await speech.capabilities('device-service', onlyService);
  check(a.dictate.ok === false && b.dictate.ok === true && /폰 밖/.test(b.dictate.why), '폰 밖 받아쓰기만 있는 폰: 기본 길(폰 안에서만)에서는 안 됨, 폰의 음성 인식 서비스 길에서는 됨이고 소리가 폰 밖으로 간다고 적는다');
  class Local {}
  Local.available = async (o) => (o.processLocally ? 'available' : 'unavailable');
  const full = await speech.capabilities('on-device', { navigator: { mediaDevices: { getUserMedia() {} } }, MediaRecorder: class {}, speechSynthesis: {}, SpeechSynthesisUtterance: class {}, SpeechRecognition: Local });
  check(full.dictate.ok && full.dictate.local === true && full.record.ok && full.speak.ok, '폰 안에서 다 되는 폰: 세 가지가 모두 됨이고 받아쓰기는 폰 안에서 한다');
  let used = null;
  const voices = [{ lang: 'en-US', localService: false }, { lang: 'ko-KR', localService: true }];
  const synth = (list) => ({ speechSynthesis: { getVoices: () => list, cancel() {}, speak(u) { used = u; } }, SpeechSynthesisUtterance: class { constructor(t) { this.text = t; } } });
  const refused = speech.speak('Hi', 'on-device', synth(voices));
  const spoke = speech.speak('Hi', 'device-service', synth(voices));
  check(refused === false && spoke === true && used.lang === 'en-US', '읽어 주기: 폰 안에서만 길에서는 폰 밖 목소리를 쓰지 않는다');
  const draft = speech.makeDraft({ id: 'x1', name: '지어낸 회사', booth: '100@LVCC_N' }, [{ t: 3.4, en: ' Hello there. ', ko: '안녕하세요.' }, { t: 9, en: '', ko: '' }, { t: 12, en: 'Price is nine dollars.', ko: '' }], '2027-01-06', 'd1');
  check(draft.draft === true && draft.felt === '' && draft.for.length === 0 && draft.sent === null && draft.heard.length === 2 && draft.heard[0].t === 3 && draft.heard[0].en === 'Hello there.' && draft.saw.includes('안녕하세요.') && draft.saw.includes('Price is nine dollars.') && draft.exId === 'x1' && draft.date === '2027-01-06', '일기 초안: 날짜 · 회사 · 들은 글(원문 · 번역)이 들어가고 느낀 점과 "누구에게"는 비어 있다');
  const { bundle } = await import('../web/diary.js');
  const sentKeys = Object.keys(bundle([{ ...draft, audio: { bytes: 1 } }], { nick: 'a' }).entries[0]);
  const diaryView = await readFile(join(dist, 'views/diary.js'), 'utf8');
  check(!sentKeys.includes('heard') && !sentKeys.includes('audio') && diaryView.includes('const ready = all.filter((e) => !e.draft)') && diaryView.includes('const unsent = ready.filter'), '보내는 묶음에는 들은 글과 녹음이 없고, 초안은 다듬어 남기기 전에는 보내지 않아요');
  const talkCode = (await Promise.all(['speech.js', 'talk-ui.js', 'audio-store.js', 'views/listen.js'].map((f) => readFile(join(dist, f), 'utf8')))).join('\n');
  check(!/fetch\(|XMLHttpRequest|sendBeacon|WebSocket/.test(talkCode), '말 기능 코드는 스스로 어디로도 보내지 않는다 (fetch · XHR · beacon · 소켓 없음)');
}
check(['companyIntro', 'collector', 'collectorUrl', 'codysseyIcon', 'companyImage', 'privateOn'].every((k) => k in settings), `정한 것과 아직 정하지 않은 항목의 자리가 설정에 있다 (회사 소개 ${settings.companyIntro} · 모으는 곳 ${settings.collector}${settings.collectorUrl ? ' 주소 있음' : ' 주소 비어 있음'} · 아이콘 ${settings.codysseyIcon} · 로고 ${settings.companyImage} · 비공개 날 ${settings.privateOn})`);
check(settings.codysseyIcon === false || (typeof settings.codysseyIcon === 'string' && (await exists(settings.codysseyIcon))), `코디세이 아이콘: ${settings.codysseyIcon ? `그림이 있다 (${settings.codysseyIcon})` : '글자만'}`);
for (const f of ['app.js', 'store.js', 'views/map.js', 'views/settings.js', 'theme.js', 'views/card.js', 'views/plan.js', 'views/rec.js', 'qr.js', 'route.js', 'halfday.js']) check(await exists(f), `${f}가 있어요`);

// 동선: 날짜 채우기와 걷는 차례.
const { placeTable, sortRoute, fillDays } = await import('../web/route.js');
const placesAll = await json('data/places.json');
const walkTable = placeTable(placesAll);
const booth = { a: '4376@LVCC_W', b: '62401@VEN_G', c: '61300@VEN_G', d: 'Aria Hospitality Suites@ARIA', e: null, f: '14731@LVCC_N', g: '14702@LVCC_N', h: '14650@LVCC_N' };
const firstBooth = (id) => booth[id];
const filled = fillDays(['b', 'e', 'f', 'd', 'a', 'c', 'g', 'h'].map((id) => ({ id, day: 0 })), firstBooth, walkTable);
check(filled.filled === 8 && filled.items.map((it) => `${it.id}${it.day}`).join(' ') === 'a1 h1 f1 g1 c2 b2 d3 e3', `동선: 날짜 채우기와 걷는 차례 (${filled.items.map((it) => `${it.id}${it.day}`).join(' ')})`);
const moved = sortRoute(filled.items.map((it) => (it.id === 'a' ? { ...it, day: 0 } : it.id === 'd' ? { ...it, day: 1 } : it)), firstBooth, walkTable);
check(moved.map((it) => `${it.id}${it.day}`).join(' ') === 'h1 f1 g1 d1 c2 b2 e3 a0', '동선: 날짜를 바꾸면 그 날짜로 가고 미정은 맨 뒤');
// 내 위치와 구글맵.
const { nearestCampus, findBooth, nearBooth, fixProblem } = await import('../web/locate.js');
const { mapsLink } = await import('../web/maps.js');
const { nextStop } = await import('../web/route.js');
const atLvcc = nearestCampus(placesAll, 36.1318, -115.1519);
const atAria = nearestCampus(placesAll, 36.1075, -115.1760);
const atSeoul = nearestCampus(placesAll, 37.5665, 126.978);
check(atLvcc.k === 'lvcc' && atLvcc.inside && atAria.k === 'cs' && atAria.inside && !atSeoul.inside && atSeoul.meters > 9000000, `GPS로 캠퍼스를 고른다 (LVCC 안 ${Math.round(atLvcc.meters)}m · 아리아 안 ${Math.round(atAria.meters)}m · 서울은 밖 ${Math.round(atSeoul.meters / 1000)}km)`);
const { nearestArea } = await import('../web/locate.js');
const areaN = nearestArea(placesAll, 36.1324, -115.1523);
const areaKeys = new Set(placesAll.places.map((p) => p.k));
check(areaN?.ko === 'LVCC 노스 홀' && nearestArea(placesAll, 36.2, -115.3) === null && placesAll.gpsAreas.every((a) => a.approx === true && a.places.every((k) => areaKeys.has(k))), `GPS로 홀 · 건물 근처를 짐작한다 (어림 자리 ${placesAll.gpsAreas.length}곳, 모두 짐작 표시)`);
check(fixProblem(null, { lat: 36.1324, lng: -115.1523, accuracy: 80, at: 1000 }) === null
  && fixProblem(null, { lat: 36.1324, lng: -115.1523, accuracy: 300, at: 1000 }) === 'accuracy'
  && fixProblem({ lat: 36.1324, lng: -115.1523, accuracy: 10, at: 1000 }, { lat: 36.14, lng: -115.15, accuracy: 10, at: 2000 }) === 'jump',
'GPS가 튀면 낮은 정확도 · 갑작스러운 점프를 버린다');
{
  const paths = await json('data/indoor-paths-guess.json');
  check(paths.source === 'https://www.ces.tech/media/1kqatmqa/lvcc-map-ces-2027.pdf' && paths.approx === true
    && Object.keys(paths.halls).length >= 8 && Object.values(paths.halls).every((h) => h.entrance.length === 2 && h.aisle.length >= 2),
  `홀 입구 짐작 자료: 공식 지도 출처 ${paths.read}, 홀 ${Object.keys(paths.halls).length}곳`);
  // 걸어가는 길(R89): 지어낸 부스(홀마다 가로 6m · 세로 3m 칸을 통로 3m로 늘어놓은 것)로 본다. 잣대는 따로 짠 scripts/wayfind-lib.mjs.
  const { findWay, floorAt, makeWorld } = await import('../web/wayfind.js');
  const { cutAt, floorOn, linesOf, noLine, progress, rideOf, stepsOf } = await import('../web/wayview.js');
  const { cross, judgeOf, sum } = await import('./wayfind-lib.mjs');
  const { inside, layout } = await import('../web/geo.js');
  const osm = await json('data/osm-map.json'), L = layout(placesAll), boxes = new Map();
  const HALLS = ['LVCC_N', 'LVCC_C', 'LVCC_W', 'LVCC_S1', 'VEN_AD', 'VEN_G'];
  for (const k of HALLS) {
    const p = L.list.find((q) => q.k === k), xs = p.world.map((q) => q[0]), zs = p.world.map((q) => q[1]);
    let n = 1000;
    for (let z = Math.min(...zs) + 8; z < Math.max(...zs) - 8; z += 6) for (let x = Math.min(...xs) + 8; x < Math.max(...xs) - 8; x += 9) {
      if ([[-5, -4], [5, -4], [5, 4], [-5, 4]].every(([dx, dz]) => inside([x + dx, z + dz], p.world))) boxes.set(`${k}|${(n += 1)}`, { x, z, w: 6, d: 3 });
    }
  }
  const at = (k, f) => { const all = [...boxes].filter(([key]) => key.startsWith(`${k}|`)), [key, b] = all[Math.floor((all.length - 1) * f)]; return { at: [b.x, b.z], place: k, code: key.split('|')[1] }; };
  const world = makeWorld({ places: placesAll, osm, guess: paths, boxes });
  const judge = judgeOf({ places: placesAll, osm, guess: paths, boxes });
  const group = (k) => placesAll.gpsAreas.find((g) => g.places.includes(k))?.ko || k, high = (k) => placesAll.places.find((p) => p.k === k).floorY ?? 0;
  // 짐작 문마다: 그 자리를 지나는 줄이 점선이고, 그 자리(12m 안)에 「대략」이라고 말하는 문 안내가 있나. 걸음 어딘가의 「대략」 하나로 넘기지 않는다.
  //   둘레를 스치기만 하고(앞뒤 2m가 같은 쪽) 지나가지 않은 자리는 문을 지난 것이 아니다.
  const passes = (way, k, [x, z]) => {
    const pts = way.legs.filter((l) => l.kind !== 'rise' && l.kind !== 'door').flatMap((l) => l.pts), poly = L.list.find((p) => p.k === k).world, walk = [];
    pts.forEach((q, i) => { const p = pts[i - 1], n = p ? Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.5) : 0; for (let j = 1; j <= n; j += 1) walk.push([p[0] + ((q[0] - p[0]) * j) / n, p[1] + ((q[1] - p[1]) * j) / n]); });
    return walk.some((q, i) => Math.hypot(q[0] - x, q[1] - z) < 1.5 && inside(walk[Math.max(0, i - 4)], poly) !== inside(walk[Math.min(walk.length - 1, i + 4)], poly));
  };
  const bareDoors = (way, from, to) => { const said = stepsOf(way).filter((x) => x.k === 'door' && /대략/.test(x.text)).map((x) => x.at); return linesOf(way).flatMap((l) => judge(l.pts, from.at, to.at).guess.filter(([k, x, z]) => passes(way, k, [x, z])).filter(([, x, z]) => l.style !== 'dots' || !said.some((p) => Math.hypot(p[0] - x, p[1] - z) < 12))); };
  const out = { n: 0, none: 0, cut: 0, floor: 0, door: 0, hidden: 0, known: 0, guess: 0, mute: 0 };
  for (const a of HALLS) for (const b of HALLS) for (const [f, g] of [[0.15, 0.8], [0.6, 0.35]]) {
    const from = at(a, f), to = at(b, g), way = findWay(world, from, to);
    out.n += 1;
    if (!way) { out.none += 1; continue; }
    const hits = linesOf(way).map((l) => judge(l.pts, from.at, to.at)), guess = hits.reduce((n, h) => n + h.guess.length, 0);
    out.cut += hits.reduce((n, h) => n + sum(h), 0);
    out.known += hits.reduce((n, h) => n + h.known.length, 0);
    out.guess += guess;
    out.mute += bareDoors(way, from, to).length;
    if (a !== b && group(a) === group(b) && Math.abs(high(a) - high(b)) >= 6 && !way.legs.some((l) => l.kind === 'rise')) out.floor += 1;
    if (group(a) !== group(b) && !way.legs.some((l) => l.kind === 'door')) out.door += 1;
    if (way.legs.some((l) => l.kind === 'walk' && l.known)) out.hidden += 1; // 부스 자리가 어림인 홀의 길을 아는 길이라고 하면 안 된다
  }
  check(out.n === 72 && !out.none && !out.cut && !out.floor && !out.door && !out.hidden && !out.mute, `길 찾기: 지어낸 부스 ${boxes.size}칸 사이의 걸음 ${out.n}개가 모두 이어지고, 부스 · 방 · 벽을 뚫은 곳 ${out.cut} · 아는 문 ${out.known} · 짐작 문 ${out.guess}(실선이거나 「대략」이 없는 자리 ${out.mute}) · 층이 다른데 오르내리는 곳이 없는 것 ${out.floor} · 건물이 다른데 문이 없는 것 ${out.door} · 어림을 숨긴 것 ${out.hidden}`);
  // 부스가 없는 건물까지도: 모든 홀 · 호텔과 웨스트 홀 사이를 오가며 짐작 문마다 본다. 퐁텐블로는 적힌 문(남쪽 입구)으로 들어가고, 거기서 홀까지는 점선이다.
  {
    const ends = L.list.filter((p) => ['hall', 'hotel'].includes(p.kind) && p.k !== 'LVCC_W').map((p) => ({ at: p.center, place: p.k })), west = at('LVCC_W', 0.5);
    let doors = 0; const bare = [];
    for (const e of ends) for (const [a, b] of [[west, e], [e, west]]) { const way = findWay(world, a, b); doors += linesOf(way).reduce((n, l) => n + judge(l.pts, a.at, b.at).guess.length, 0); bare.push(...bareDoors(way, a, b)); }
    const font = { at: L.list.find((p) => p.k === 'FONT').center, place: 'FONT' }, go = findWay(world, west, font), real = placesAll.indoor.entrances.filter(([k]) => k === 'FONT_TOWER').map(([, x, z]) => [x, z]);
    const gate = go.legs.filter((l) => l.kind === 'door' && l.known && real.some((p) => Math.hypot(p[0] - l.pts[0][0], p[1] - l.pts[0][1]) < 2)), i = go.legs.indexOf(gate[0]);
    check(ends.length > 8 && doors > 4 && bare.length === 0 && gate.length === 1 && go.legs.slice(i + 1).every((l) => l.kind === 'rise' || !l.known) && linesOf(go).some((l) => l.style === 'solid'),
      `짐작 문마다 점선과 「대략」: 홀 · 호텔 ${ends.length}곳을 오가는 길의 짐작 문 ${doors}자리 가운데 실선이거나 말이 없는 자리 ${bare.length}${bare.length ? ` (${bare.map((b) => b.join(' ')).slice(0, 6).join(' · ')})` : ''}. 퐁텐블로는 적힌 문으로 들어가고 그 안은 점선이다(${gate.length})`);
  }
  // 사우스 홀 1 · 2 · 3은 한 건물이다: 어느 두 홀 사이도 건물 밖으로 멀리 돌지 않는다. 홀 1과 2 사이의 문 자리는 모르는 것이라 「대략」이라고 말하고, 지도에 문으로 그리지 않는다.
  {
    const S = ['LVCC_S1', 'LVCC_S2', 'LVCC_S3'], cells = new Map();
    for (const k of S) {
      const p = L.list.find((q) => q.k === k), xs = p.world.map((q) => q[0]), zs = p.world.map((q) => q[1]);
      let n = 1000;
      for (let z = Math.min(...zs) + 8; z < Math.max(...zs) - 8; z += 6) for (let x = Math.min(...xs) + 8; x < Math.max(...xs) - 8; x += 9) if ([[-5, -4], [5, -4], [5, 4], [-5, 4]].every(([dx, dz]) => inside([x + dx, z + dz], p.world))) cells.set(`${k}|${(n += 1)}`, { x, z, w: 6, d: 3 });
    }
    const south = makeWorld({ places: placesAll, osm, guess: paths, boxes: cells }), eye = judgeOf({ places: placesAll, osm, guess: paths, boxes: cells });
    const spot = (k, f) => { const all = [...cells].filter(([key]) => key.startsWith(`${k}|`)).sort((a, b) => a[1].x - b[1].x), [key, b] = all[Math.floor((all.length - 1) * f)]; return { at: [b.x, b.z], place: k, code: key.split('|')[1] }; };
    let n = 0, cut = 0, most = 0; const round = [], silent = [];
    for (const a of S) for (const b of S) if (a !== b) for (const f of [0.1, 0.4, 0.7, 0.95]) for (const g of [0.1, 0.4, 0.7, 0.95]) {
      const from = spot(a, f), to = spot(b, g), way = findWay(south, from, to);
      n += 1;
      if (!way) { round.push(`${a} → ${b} 길 없음`); continue; }
      // 홀 3과 맞닿은 벽에서는 문 자리를 벽 가운데로 어림한다(잣대는 그것을 벽으로 센다): 그 줄은 부스 · 방만 센다
      cut += linesOf(way).reduce((m, l) => { const hit = eye(l.pts, from.at, to.at); return m + hit.booths.size + hit.rooms.size + (a === S[2] || b === S[2] ? 0 : hit.walls.length); }, 0);
      const outside = way.legs.filter((l) => l.kind === 'road').reduce((m, l) => m + l.pts.reduce((q, p, i) => (i ? q + Math.hypot(p[0] - l.pts[i - 1][0], p[1] - l.pts[i - 1][1]) : 0), 0), 0);
      most = Math.max(most, way.meters);
      if (outside > 100) round.push(`${a} → ${b} ${Math.round(way.meters)}m`);
      const seams = way.legs.filter((l) => l.kind === 'door' && Math.hypot(l.pts[0][0] - 915, l.pts[0][1] - 176) < 5);
      if (seams.length && !(seams.every((l) => !l.known) && stepsOf(way).some((x) => x.k === 'door' && /문 자리는 대략/.test(x.text) && Math.hypot(x.at[0] - 915, x.at[1] - 176) < 5))) silent.push(`${a} → ${b}`);
    }
    const guessed = placesAll.indoor.entrances.filter((e) => e[3] === 'guess');
    check(n === 96 && !round.length && !cut && !silent.length, `사우스 홀 1 · 2 · 3 사이의 걸음 ${n}개: 건물 밖으로 100m 넘게 도는 길 ${round.length}${round.length ? ` (${round.slice(0, 4).join(' · ')})` : ''} · 뚫은 곳 ${cut} · 홀 1과 2 사이를 지나며 「대략」을 말하지 않는 길 ${silent.length} · 가장 긴 길 ${Math.round(most)}m`);
    check(guessed.length === 1 && (await Promise.all(['views/map.js', 'map3d.js'].map((f) => readFile(new URL(`../web/${f}`, import.meta.url), 'utf8')))).every((s) => /ind\.entrances \|\| \[\]\)\.filter\(\(e\) => e\[3\] !== 'guess'\)/.test(s)), '이어진다는 것만 아는 곳은 2D에도 3D에도 문으로 그리지 않는다');
  }
  // 방만 그린 건물(윈 회의장)에서도 나가는 길이 있다.
  {
    const far = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]), mid = (k) => ({ at: L.list.find((p) => p.k === k).center, place: k }), long = (l) => l.pts.reduce((m, q, i) => (i ? m + far(q, l.pts[i - 1]) : 0), 0);
    const doors = [...osm.entrances, ...placesAll.indoor.entrances.filter((e) => e[3] !== 'guess').map(([k, x, z]) => L.W(L.list.find((p) => p.k === k).c, x, z))];
    const curb = placesAll.landmarks.find((m) => /^윈 사우스 게이트/.test(m.ko)), trips = [['WYNN_C', { at: L.W(curb.c, ...curb.at) }], ['WYNN_C', at('LVCC_W', 0.5)], ['WYNN_L', at('VEN_AD', 0.5)]].map(([k, to]) => ({ to, way: findWay(world, mid(k), to) }));
    const bad = trips.filter(({ to, way }) => { const holes = way.legs.filter((l) => l.kind === 'gap'); return !way.legs.some((l) => l.kind === 'road' && l.known) || holes.length !== 1 || long(holes[0]) > 40 || !doors.some((d) => far(d, holes[0].pts.at(-1)) < 1) || way.meters > 3 * far(way.legs[0].pts[0], to.at); });
    const climb = findWay(world, mid('WYNN_L'), mid('WYNN_C'));
    check(!bad.length && climb.legs.some((l) => l.kind === 'rise') && climb.legs.every((l) => l.kind !== 'road'), `윈 회의장에서 나가는 길: 적힌 문으로 나가 바깥 길로 이어진다(${trips.map(({ way }) => `${Math.round(way.meters)}m`).join(' · ')}). 방에서 문까지는 모르는 사이로 남기고, 두 층은 건물 안에서 오르내린다`);
  }
  {
    const gapLeg = { kind: 'gap', pts: [[0, 0], [0, 800]], known: false }, walkLeg = { kind: 'walk', pts: [[0, 0], [0, 100]], known: true };
    const only = { legs: [gapLeg], meters: 800 }, tail = { legs: [walkLeg, { ...gapLeg, pts: [[0, 100], [0, 400]] }], meters: 400 };
    check(noLine(only) && !noLine(only, 795) && !noLine(tail) && noLine(tail, 100) && !noLine({ legs: [walkLeg], meters: 100 }, 100) && !noLine(null), '길 안내: 남은 길에 그을 줄이 없고 모르는 사이만 남으면 거리 · 「도착」을 말하지 않는다(끝이 모르는 사이인 길은 그 사이에 들어선 뒤부터)');
  }
  // 루프(테슬라가 다니는 굴)는 걷는 길도 문의 근거도 아니다: 걷는 길 자료에 한 토막도 없고, 굴이 건물 둘레 밑을 지나는 자리에 문이 서지 않는다.
  {
    const two = (flat) => { const o = []; for (let i = 0; i + 1 < flat.length; i += 2) o.push([flat[i], flat[i + 1]]); return o; };
    const bits = (pts) => pts.slice(1).map((q, i) => [pts[i], q]), name = ([a, b]) => [a, b].map((q) => q.map(Math.round).join()).sort().join('|');
    const loops = osm.loop.flatMap((l) => bits(two(l[1]))), named = new Set(loops.map(name));
    const walked = [...osm.roads.map((r) => r[2]), ...osm.corridors.map((c) => c[1]), ...osm.steps.map((s) => s[2])].flatMap((f) => bits(two(f))), on = walked.filter((b) => named.has(name(b))).length;
    const under = loops.flatMap(([a, b]) => L.list.flatMap((p) => p.world.map((q, i) => cross(a, b, q, p.world[(i + 1) % p.world.length])).filter(Boolean)));
    const real = walked.flatMap(([a, b]) => L.list.flatMap((p) => p.world.map((q, i) => cross(a, b, q, p.world[(i + 1) % p.world.length])).filter(Boolean)));
    const near = (list, p, m) => list.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < m);
    const fake = under.filter((p) => !near(real, p, 0.5) && near(world.portals.filter((q) => q.k === 'door' && q.known).map((q) => q.at), p, 0.3)).length;
    check(loops.length > 100 && under.length > 5 && on === 0 && fake === 0, `루프의 굴 ${loops.length}토막은 걷는 길에 ${on}개, 굴이 둘레 밑을 지나는 ${under.length}자리에 선 문 ${fake}개`);
  }
  // 쉴 때 미리 짜 둔 그물(지도가 뜬 뒤 하나씩)로도 같다
  const ready = makeWorld({ places: placesAll, osm, guess: paths, boxes });
  let grids = 0, readyCut = 0;
  while (grids < 999 && ready.warm(['LVCC_N'])) { grids += 1; if (grids === 1 && !ready.surfaces.get('LVCC_N').grid) readyCut += 1; }
  for (const p of HALLS) for (const q of HALLS) { const from = at(p, 0.15), to = at(q, 0.8), way = findWay(ready, from, to); readyCut += way ? linesOf(way).reduce((n, l) => n + sum(judge(l.pts, from.at, to.at)), 0) : 1; }
  check(grids === ready.surfaces.size && !readyCut, `바닥 그물 ${grids}개를 들를 곳부터 미리 짜 두어도 길이 모두 이어지고 뚫은 곳이 없다`);
  const a = at('LVCC_N', 0.15), b = at('LVCC_C', 0.8), way = findWay(world, a, b), steps = stepsOf(way, { goal: '부스 1' });
  const half = cutAt(way, way.meters / 2), p = progress(way, half.rest[0].pts[0]), len = (list) => list.reduce((n, l) => n + l.pts.reduce((m, q, i) => (i ? m + Math.hypot(q[0] - l.pts[i - 1][0], q[1] - l.pts[i - 1][1]) : 0), 0), 0);
  check(steps.at(-1).text === '도착 · 부스 1' && steps.some((x) => x.k === 'turn') && steps.some((x) => x.k === 'door') && steps.some((x) => /대략/.test(x.text)) && steps.every((x, i) => !i || x.s >= steps[i - 1].s)
    && Math.abs(len(half.past) - len(half.rest)) < way.meters * 0.1 && Math.abs(p.s - way.meters / 2) < 5 && p.off < 1 && rideOf('셔틀') === 'ride' && rideOf('루프') === 'under' && rideOf('걸어서') === '',
  `안내 글은 온 차례대로이고(${steps.length}줄: 꺾기 · 문 · 대략 · 도착) 반쯤 걸으면 줄이 반으로 나뉜다`);
  // 폰에 넣은 정식 배치도 꼴(지어낸 두 층): 자료만 바뀌면 실선이 되고 벽 · 닫힌 부스 줄을 돌아가며 적어 둔 에스컬레이터로만 층을 바꾼다.
  const home = L.list.find((q) => q.k === 'FONT').center, at0 = (x, z) => [home[0] + x, home[1] + z], box = (x, z, w, d) => [at0(x, z), at0(x + w, z), at0(x + w, z + d), at0(x, z + d)];
  const level = (id, lv, walls, booths) => ({ id, b: 'FONT', lv, ko: `${lv}층`, places: ['FONT'], bg: [box(-40, -30, 80, 60)], lines: (k) => (k === 'wall' ? walls : []), booths: booths.map(([code, ...r]) => { const ring = box(...r); return { code, ring, x: ring[0][0] + r[2] / 2, z: ring[0][1] + r[3] / 2, w: r[2], d: r[3], floor: id }; }), spots: [] });
  const one = level('t1', 1, [[at0(0, -400), at0(0, 20)]], [['101', -30, -20, 6, 6], ['102', 20, -20, 6, 6]]), two = level('t2', 2, [], [['201', -30, -20, 6, 6], ['202', 20, -20, 6, 6]]);
  const plan = { places: new Map([['FONT', 't1']]), floors: new Map([['t1', one], ['t2', two]]), booths: new Map(), links: [{ k: 'esc', a: 't1', at: at0(30, 20), b: 't2', to: at0(30, 10) }] };
  const inn = makeWorld({ places: placesAll, osm, guess: paths, boxes: new Map(), plan });
  const end = (f, i) => ({ at: [f.booths[i].x, f.booths[i].z], place: 'FONT', code: f.booths[i].code, floor: f.id });
  const round = findWay(inn, end(one, 0), end(one, 1)), rise = findWay(inn, end(one, 0), end(two, 0));
  // GPS는 층을 모른다: 2층에서 2층으로 갈 때 1층에서 떠나 다시 올라가게 하지 않는다. 사람이 고른 층이 먼저, 다음이 가는 곳의 층이다.
  const me = [two.booths[1].x, two.booths[1].z], goal = end(two, 0), onFloor = (id) => (s) => s.id === id;
  const same = findWay(inn, { at: me, ...floorAt(inn, me, goal) }, goal), low = findWay(inn, { at: me, ...floorAt(inn, me, goal, { picked: onFloor('f:t1'), shown: onFloor('f:t2') }) }, goal);
  check(same.legs.every((l) => l.kind !== 'rise') && same.meters < 60 && low.legs.some((l) => l.kind === 'rise') && floorAt(inn, me, { at: [0, 0], place: 'LVCC_N' }, { shown: onFloor('f:t2') }).floor === 't2' && floorAt(inn, me, { at: [0, 0], place: 'LVCC_N' }).floor === 't1' && floorAt(inn, [home[0] + 5000, home[1]], goal) === null,
    `GPS로 2층에서 2층으로: 층을 바꾸지 않고 ${Math.round(same.meters)}m. 사람이 1층을 고르면 1층에서 떠나고, 다른 건물로 갈 때는 지도에 켠 층에서 떠난다`);
  // 앞에 있던 층을 알면 가는 곳의 층보다 먼저다: 1층에 서서 2층으로 가려는 사람에게 「도착」이라고 하지 않는다. 번호 없는 곳(층을 모르는 세션)은 가는 곳의 층을 지어내지 않는다.
  const down = [one.booths[1].x, one.booths[1].z], was = { floor: 't1' }, climb = findWay(inn, { at: down, ...floorAt(inn, down, goal, { was }) }, goal);
  check(climb.legs.some((l) => l.kind === 'rise') && floorAt(inn, down, goal, { was, picked: onFloor('f:t2') }).floor === 't2' && floorAt(inn, me, { at: goal.at, place: 'FONT' }, { was: { surface: 'f:t2' } }).floor === 't2'
    && floorAt(inn, me, goal, { was: { place: 'LVCC_N' } }).floor === 't2' && floorOn(climb, 0) === 'f:t1' && floorOn(climb, climb.meters - 1) === 'f:t2',
  '앞 곳이 1층이면 GPS로도 1층에서 떠나 에스컬레이터를 말한다. 사람이 누른 층이 그보다 먼저이고, 다른 건물의 앞 곳은 보지 않는다');
  // 배치도에 없는 번호로 가는 길은 실선이 아니다
  const blind = findWay(inn, end(one, 0), { ...end(one, 1), lost: true });
  check(linesOf(blind).some((l) => l.style === 'dots') && stepsOf(blind).some((x) => /대략/.test(x.text)), '배치도에 없는 번호로 가는 길은 점선이고 「대략」이라고 말한다');
  const wallX = at0(0, 0)[0], wallZ = at0(0, 20)[1];
  const through = round.legs.flatMap((l) => l.pts.slice(1).map((q, i) => [l.pts[i], q])).filter(([u, v]) => (u[0] - wallX) * (v[0] - wallX) < 0 && u[1] + ((wallX - u[0]) / (v[0] - u[0])) * (v[1] - u[1]) < wallZ).length;
  check(round.rough === 0 && linesOf(round).every((l) => l.style === 'solid') && through === 0 && round.meters > 75 && rise.legs.filter((l) => l.kind === 'rise').length === 1 && rise.rough === 0 && stepsOf(rise).some((x) => x.text === '에스컬레이터로 2층' && x.tag === '↑ 2층'),
  `정식 배치도가 들어오면 코드를 안 고쳐도 실선이 된다: 벽을 돌아 ${Math.round(round.meters)}m(벽을 뚫은 곳 ${through}), 층은 적어 둔 에스컬레이터로만 바뀐다`);
}
const fakeSpots = new Map([['LVCC_N|14731', { x: 1, z: 2 }], ['LVCC_N|14702A', { x: 3, z: 4 }], ['WYNN|Wynn Encore Latour 2', { x: 5, z: 6 }]]);
check(findBooth(fakeSpots, ' 14731 ')[0]?.place === 'LVCC_N' && findBooth(fakeSpots, 'wynn encore latour 2').length === 1 && findBooth(fakeSpots, '99').length === 0 && nearBooth(fakeSpots, '14705')?.code === '14702A' && nearBooth(fakeSpots, '20000') === null, '부스 번호로 맞춰요 (같은 번호 · 가까운 번호 · 없는 번호)');
{
  // 배치도를 넣은 폰: 배치도의 번호 · 자리가 먼저이고, 배치도에 없는 번호로는 맞추지 않는다
  const planned = { booths: new Map([['LVCC_N|99031', { x: 11, z: 12, floor: 'a' }], ['LVCC_N|99040', { x: 13, z: 14, floor: 'a' }]]) };
  const spotsNow = new Map([['LVCC_N|99031', { x: 11, z: 12, floor: 'a', official: true }], ['LVCC_N|99038', { x: 3, z: 4, lost: true }], ['WYNN|Latour 2', { x: 5, z: 6 }]]);
  const a = findBooth(spotsNow, '99040', planned)[0], b = findBooth(spotsNow, '99031', planned), c = findBooth(spotsNow, '99038', planned), d = nearBooth(spotsNow, '99038', planned), e = findBooth(spotsNow, 'latour 2', planned)[0];
  check(a?.x === 13 && a.official && a.floor === 'a' && b.length === 1 && b[0].official && c.length === 0 && d?.code === '99040' && d.official && e?.x === 5 && !e.official, '배치도를 넣은 폰에서 번호로 맞추면 배치도의 자리(전시사 자료에 없는 번호도)로 맞추고, 자리를 모르는 번호에는 서지 않는다');
}
const hall = placesAll.places.find((p) => p.k === 'LVCC_N');
const link = mapsLink(placesAll, hall, 'directions');
check(link.startsWith('https://www.google.com/maps/dir/?api=1&destination=Las%20Vegas%20Convention%20Center%20North%20Hall') && link.includes('travelmode=walking') && !/[?&]key=/.test(link) && mapsLink(placesAll, placesAll.places.find((p) => p.k === 'BEACH')) === null, '구글맵 길찾기 주소는 키 없는 Maps URLs다');
const stops = [{ id: 'x', day: 0 }, { id: 'y', day: 2, seen: true }, { id: 'z', day: 2 }, { id: 'w', day: 1, seen: true }];
check(nextStop(stops)?.id === 'z' && nextStop(stops, 1) === null && nextStop(stops.map((s) => ({ ...s, seen: true }))) === null, '다음 갈 곳: 날짜 차례로 아직 보지 않은 첫 곳');

// 일기: 폰이 내보내는 꼴과, 그 파일을 Rust 자료 도구가 네 태그로 나누는지.
const diary = await import('../web/diary.js');
const who = { nick: '물개', tag: 'stu', github: 'octocat', discord: 'seal.bot' };
const wrote = [
  { id: 'a1', date: '2027-01-06', exId: 'ID01', company: 'Alpha Robotics', booth: '14731@LVCC_N', saw: '로봇 팔 시연', felt: '배워 볼 만하다', for: ['stu', 'job'], sent: null },
  { id: 'a2', date: '2027-01-07', exId: '', company: 'Zeta Home', booth: '', saw: '조용한 주방 도우미', felt: '', for: ['ret'], sent: null },
  { id: 'a3', date: '2027-01-07', exId: '', company: 'Beta Cloud', booth: '', saw: '', felt: '태그 없이 적었다', for: [], sent: null },
];
const pack = diary.bundle(wrote, who, new Date('2027-01-07T03:00:00Z'));
const packText = JSON.stringify(pack);
check(pack.app === 'ces-2027-diary' && pack.v === 1 && pack.entries.length === 3 && pack.author.nick === '물개' && !packText.includes('octocat') && !packText.includes('seal.bot') && !('sent' in pack.entries[0]), '일기 묶음에는 일기와 별명 · 태그만 들어간다 (깃허브 · 디스코드는 없다)');
check(diary.collectorUrl({ collectorUrl: '' }) === '' && diary.collectorUrl({}) === '' && diary.collectorUrl({ collectorUrl: 'http://x.example/a' }) === '' && diary.collectorUrl({ collectorUrl: ' https://x.example/a ' }) === 'https://x.example/a', '모으는 곳 주소가 비어 있으면 보내는 길이 꺼진다 (https만 받는다)');
check(diary.fileName(who, new Date(2027, 0, 7)) === 'ces2027-일기-물개-20270107.json' && diary.asText(wrote, who, (k) => ({ stu: '학생', job: '취준생', ret: '정년', mid: '장년' }[k])).includes('- Alpha Robotics (학생 · 취준생에게)'), '내보내는 파일 이름과 단톡방용 글');
// 받은 파일 넣기(R110): 「파일로 받기」의 묶음을 거꾸로 읽어 폰에 없는 것만 고른다. 폰에 있는 것은 폰의 것이 남는다.
{
  const R = await import('../web/restore.js');
  const file = { ...diary.bundle(wrote, who, new Date('2027-01-07T03:00:00Z'), null, { a1: 'data:image/jpeg;base64,AAAA' }), future: { '2027-01-06': '한 줄', '2027-01-07': '둘째 줄' },
    interests: [{ id: 'ID01', day: 1, seen: true }, { id: 'ID02', day: 0 }], people: [{ id: 'p1', nick: '지어낸 사람', links: [] }], linkedin: 'https://www.linkedin.com/in/made-up',
    talks: [{ id: 't1', date: '2027-01-06', exhibitorId: 'ID01', company: 'Alpha Robotics', booth: '', source: 'paste', kind: 'pairs', pairs: [{ who: 'me', en: 'Hi', ko: '안녕' }] }, { id: 't2', date: '2027-01-06', kind: 'block', lines: [{ lang: 'en', text: 'Hello' }, { lang: 'ko', text: '안녕' }] }, { id: 't3', date: '2027-01-06', kind: 'pairs', pairs: [] }] };
  const read = R.readBackup(JSON.stringify(file));
  const all = R.pickNew(read.doc, { diary: [], future: {}, talks: [], people: [], interests: [], linkedin: '' });
  const some = R.pickNew(read.doc, { diary: [wrote[0]], photos: ['a1'], future: { '2027-01-06': '폰의 줄' }, talks: [], people: [{ id: 'p1' }], interests: [{ id: 'ID01', day: 0 }], linkedin: 'https://www.linkedin.com/in/mine' });
  const odd = R.pickNew({ entries: [{ id: 'z', date: 'bad' }, { id: '', date: '2027-01-06' }, null, { id: 'k', date: '2027-01-06', photo: 'javascript:alert(1)', saw: 'x'.repeat(5000), felt: 'x'.repeat(200000) }, { id: 'k', date: '2027-01-07', saw: '같은 id' }] }, {});
  check(read.ok && all.diary.length === 3 && all.diary[0].exId === 'ID01' && all.diary[0].sent === null && !('photo' in all.diary[0]) && !!all.photos.a1 && Object.keys(all.future).length === 2 && all.interests.length === 2 && all.interests[0].seen === true
    && all.people.length === 1 && all.linkedin.includes('made-up') && R.anyNew(all) && R.newText(all, 1) === '기록 3개 · 사진 1장 · 하루 한 줄 2개 · 대화 2개 · 만난 사람 1명 · 고른 회사 2곳 · 내 링크드인 주소'
    && all.talks[0].exId === 'ID01' && all.talks[0].src === 'paste' && all.talks[0].pairs[0].ko === '안녕' && all.talks[1].text === 'Hello\n안녕' && R.pickNew(read.doc, { talks: [{ id: 't1' }] }).talks.map((t) => t.id).join() === 't2'
    && some.diary.map((e) => e.id).join() === 'a2,a3' && !some.photos.a1 && Object.keys(some.future).join() === '2027-01-07' && some.interests.map((i) => i.id).join() === 'ID02' && some.people.length === 0 && some.linkedin === ''
    && !R.anyNew(R.pickNew(read.doc, { diary: wrote, photos: ['a1'], future: file.future, talks: file.talks, people: [{ id: 'p1' }], interests: file.interests, linkedin: 'x' })),
    '받은 파일 넣기: 빈 폰에는 기록 · 사진 · 하루 한 줄 · 대화 · 만난 사람 · 고른 회사 · 링크드인 주소가 모두 돌아오고, 폰에 있는 것(같은 id · 같은 날 · 적어 둔 주소)은 폰의 것이 남아 없는 것만 더한다');
  check(!R.readBackup('{').ok && !R.readBackup('{"entries":[]}').ok && /새 앱/.test(R.readBackup(JSON.stringify({ ...file, v: 2 })).why) && odd.diary.map((e) => `${e.id}${e.saw.length}`).join() === 'k5000' && odd.diary[0].felt.length === 100000 && odd.cut === 1 && all.cut === 0 && !Object.keys(odd.photos).length,
    '받은 파일 넣기: 이 앱의 파일이 아니거나 더 새 판이면 읽지 않고, 꼴이 틀린 기록 · 사진 아닌 주소 · 파일 안에서 겹친 id는 넣지 않는다. 앱에서 쓸 수 있는 긴 글은 그대로 두고, 터무니없이 긴 글만 자르고 센다');
  const bare = R.pickNew(read.doc, { diary: wrote, photos: [], future: file.future, talks: file.talks, people: [{ id: 'p1' }], interests: file.interests, linkedin: 'x' });
  check(R.anyNew(bare) && Object.keys(bare.photos).join() === 'a1' && !bare.diary.length && R.newText(bare) === '사진 1장' && !/새 앱/.test(R.readBackup(JSON.stringify({ ...file, v: 0 })).why)
    && !bare.routeOut,
    '받은 파일 넣기: 기록은 폰에 있는데 사진이 없으면 그 사진은 넣을 것으로 고르고, 더 옛 판에는 「새 앱」이라고 하지 않는다');
  // 동선은 한 덩어리: 폰에 없을 때만 통째로 넣고, 있거나 비워 두었으면 폰의 것을 둔다. 표시는 폰에 표시가 없는 정류장의 것만.
  const days = [{ 날: '2027-01-06', 줄: [{ id: 'a1', 글: '연습 가', 누구: ['ga'] }, { id: '2027-01-06-2', 글: '연습 나' }] }], mates = [{ id: 'ga', 이름: '연습 사람' }];
  const trip = { entries: [], stops: days, stopsPeople: mates, stopsSeen: { a1: true, x: 'yes' }, stopsSkip: { a1: true, '2027-01-06-2': true } };
  const none = R.pickNew(trip, {}), mine = R.pickNew(trip, { routed: true, stops: [{ 날: '2027-01-06', 줄: [{ id: 'q', 글: '폰의 것' }] }], stopsSkip: { a1: true } }), same = R.pickNew(trip, { routed: true, stops: days, stopsPeople: mates, stopsSeen: { a1: true }, stopsSkip: { '2027-01-06-2': true } });
  const wrong = R.pickNew({ ...trip, stopsPeople: [] }, {});
  check(JSON.stringify(none.route) === JSON.stringify({ stops: days, people: mates }) && JSON.stringify([none.seen, none.skip]) === '[{"a1":true},{"2027-01-06-2":true}]' && R.newText(none) === '동선 1일 치 · 같이 다니는 사람 1명 · 다녀온 정류장 1곳 · 건너뛴 정류장 1곳'
    && !mine.route && mine.routeOut === 'kept' && !R.anyNew(mine) && !R.anyNew(same) && same.routeOut === '' && !wrong.route && wrong.routeOut === 'bad' && Object.keys(wrong.skip).length === 0,
    '받은 파일 넣기: 동선은 폰에 없을 때만 사람 · 표시와 함께 통째로 넣고, 있거나 비워 두었으면 폰의 것을 둔다. 폰의 표시를 뒤집지 않고, 앱이 지은 id의 표시는 다른 동선에 옮기지 않으며, 꼴이 틀리면 넣지 않는다');
}
// 내 기록: "배운 것" · "영어 말"은 적은 기록에만 파일에 들어가고, 화면에는 밖으로 부르는 코드가 없다.
{
  const e = { id: 'r1', date: '2027-01-06', company: '', exId: '', booth: '', saw: '', felt: '', learned: '배운 것', phrase: 'How much? (얼마예요)', for: [] };
  const [got] = diary.bundle([e], null).entries;
  const [plain] = diary.bundle([{ ...e, learned: '', phrase: '' }], null).entries;
  const view = await readFile(join(dist, 'views/record.js'), 'utf8');
  check(got.learned === '배운 것' && got.phrase === e.phrase && !('learned' in plain) && !('phrase' in plain) && !/fetch\(|XMLHttpRequest|sendBeacon|WebSocket|https?:\/\//.test(view),
    '내 기록: "배운 것" · "영어 말"은 적은 기록에만 파일에 들어가고, 화면에는 밖으로 보내는 코드가 없다');
  // 빨리 적는 것이 먼저(R114): 목록 맨 위가 쓰는 칸이고(「기록 쓰기」 화면과 같은 틀), 날마다 쓰지 않는 것은 「더 보기」 안에 있다. 「기록 옮기기」는 그 밖에 있다.
  const listSrc = view.slice(view.indexOf('function list('), view.indexOf('function form('));
  const pageSrc = listSrc.slice(listSrc.indexOf("const page = el('div'"));
  const moreAt = pageSrc.indexOf("id: 'record-more'");
  check(listSrc.includes('putQuick(quickBox)') && view.split(', null, true);').length === 2 && view.includes("class: 'panel form quick-form'") && !listSrc.includes("go('#/record/new')") && !listSrc.includes('dock solo')
    && pageSrc.indexOf('quickBox,') > 0 && pageSrc.indexOf('quickBox,') < pageSrc.indexOf('...dayNodes,') && pageSrc.indexOf('...dayNodes,') < pageSrc.indexOf('moving,') && pageSrc.indexOf('moving,') < moreAt
    && pageSrc.indexOf('mineHead,') > moreAt && pageSrc.indexOf('...mineNodes') > moreAt && pageSrc.indexOf("href: '#/interpret'") < pageSrc.indexOf('quickBox,'),
  '내 기록: 맨 위가 쓰는 칸이고 그 아래 날 묶음 · 기록 옮기기, 하루 한 줄 · 만난 사람 · 자료 지우기는 「더 보기」 안이다. 통역은 머리에 있다');
  const appSrc = await readFile(join(dist, 'app.js'), 'utf8');
  check(/const BOXES = '[^']*\.quick-form textarea'/.test(appSrc) && /const FORMS = '\.diary-form, /.test(appSrc) && view.includes("pick.toggleAttribute('data-unsaved', quick && !!blob)") && appSrc.includes("window.addEventListener('ces-record', () => setTimeout(paintUpdate))"),
    '내 기록의 쓰는 칸은 글이 들었거나 사진을 골랐을 때만 새 판 띠를 숨기고, 남기고 비워지면 띠를 다시 본다');
}
// 누구의 어떤 문제를 푸나(R64): 적은 일기에만 "problem" 칸이 들어가고 판 번호는 그대로 1이다. 칸 없는 일기의 묶음은 전과 글자까지 같다.
const wroteProblem = [{ ...wrote[0], problem: '물류 창고 직원 · 무거운 짐 나르기' }, wrote[1], wrote[2]];
const packProblem = diary.bundle(wroteProblem, who, new Date('2027-01-07T03:00:00Z'));
check(packProblem.v === 1 && packProblem.entries[0].problem === '물류 창고 직원 · 무거운 짐 나르기' && !('problem' in packProblem.entries[1]) && !packText.includes('problem')
  && JSON.stringify({ ...packProblem, entries: packProblem.entries.map(({ problem, ...e }) => e) }) === packText
  && Object.keys(packProblem.entries[0]).join() === 'id,date,company,exhibitorId,booth,saw,felt,problem,for',
  '일기 묶음: "누구의 어떤 문제를 푸나"를 적은 일기에만 problem 칸이 들어간다 · 판 번호는 1 그대로 · 적지 않은 일기의 묶음은 전과 글자까지 같다 (R64)');
{
  const tagKo = (k) => ({ stu: '학생', job: '취준생', ret: '정년', mid: '장년' }[k]);
  const t = diary.asText(wroteProblem, who, tagKo);
  check(t.includes('- Alpha Robotics (학생 · 취준생에게)\n  푸는 문제: 물류 창고 직원 · 무거운 짐 나르기\n  본 것: 로봇 팔 시연') && t.split('푸는 문제').length === 2 && !diary.asText(wrote, who, tagKo).includes('푸는 문제'),
    '단톡방용 글: 적은 일기에만 회사 줄 아래 "푸는 문제" 한 줄이 있다 (R64)');
}
{
  const { mkdtemp, writeFile, rm } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { execFileSync } = await import('node:child_process');
  const bins = [process.env.CES_DATA_BIN, 'target/release/ces-data', 'target/debug/ces-data'].filter(Boolean);
  let bin = null;
  for (const b of bins) if (await stat(b).then(() => true, () => false)) { bin = b; break; }
  if (!bin) {
    lines.push('주의 | 자료 도구를 짓지 않아 일기 정리 도구는 보지 않았다');
  } else {
    const dir = await mkdtemp(join(tmpdir(), 'ces-diary-'));
    await writeFile(join(dir, diary.fileName(who, new Date(2027, 0, 7))), JSON.stringify(pack, null, 2));
    await writeFile(join(dir, 'other.json'), '{"app":"something-else"}');
    const page = execFileSync(bin, ['sort-diary', '--in', dir], { encoding: 'utf8' });
    // 누구의 어떤 문제를 푸나(R64): 같은 일기에 problem을 적어 내보낸 파일로 바꾸면 회사 줄 아래에 "푸는 문제"가 더해질 뿐 나머지는 그대로다.
    await writeFile(join(dir, diary.fileName(who, new Date(2027, 0, 7))), JSON.stringify(packProblem, null, 2));
    const pageProblem = execFileSync(bin, ['sort-diary', '--in', dir, '--made-at', 'x'], { encoding: 'utf8' });
    const pagePlain = pageProblem.split('\n푸는 문제\n\n- 물류 창고 직원 · 무거운 짐 나르기 (물개, 2027-01-06)\n').join('');
    await writeFile(join(dir, diary.fileName(who, new Date(2027, 0, 7))), JSON.stringify(pack, null, 2));
    const pageOld = execFileSync(bin, ['sort-diary', '--in', dir, '--made-at', 'x'], { encoding: 'utf8' });
    check(pageProblem.includes('### Alpha Robotics (부스 14731)\n\n푸는 문제\n\n- 물류 창고 직원 · 무거운 짐 나르기 (물개, 2027-01-06)\n\n본 것\n\n- 로봇 팔 시연 (물개, 2027-01-06)') && pageProblem.split('\n푸는 문제\n').length === 3 && !pageOld.includes('푸는 문제') && pagePlain === pageOld,
      '일기 정리 도구: 폰이 내보낸 problem 칸이 학생 · 취준생의 회사 줄 아래 "푸는 문제"로 나온다 · 칸 없는 파일의 한 장은 그 줄만 빠진 같은 글이다 (R64)');
    await rm(dir, { recursive: true, force: true });
    const part = (title) => page.split('\n## ').find((s) => s.startsWith(title)) || '';
    check(page.includes('- 일기 3개 · 쓴 사람 1명 · 회사 3곳 · 2027-01-06 ~ 2027-01-07') && part('학생 (일기 1개 · 회사 1곳)').includes('### Alpha Robotics (부스 14731)') && part('학생 (일기 1개 · 회사 1곳)').includes('- 로봇 팔 시연 (물개, 2027-01-06)') && part('취준생 (일기 1개 · 회사 1곳)').includes('Alpha Robotics') && part('정년 (일기 1개 · 회사 1곳)').includes('Zeta Home') && part('장년 (일기 0개 · 회사 0곳)').includes('아직 없다') && part('누구에게인지 고르지 않은 것 (일기 1개 · 회사 1곳)').includes('Beta Cloud'), '폰이 내보낸 일기 파일을 Rust 자료 도구가 네 태그로 나누고 회사로 묶은 한 장으로 만든다');
  }
}

// 날마다 쓸 시간 · 내 일정: 쓸 시간에서 일정을 빼고, 그만큼만 동선에 넣는다. (시험 값은 지어낸 것이다.)
{
  const D = await import('../web/days.js');
  const inf = { show: { days: [{ date: '2027-01-06', open: '10:00', close: '18:00' }, { date: '2027-01-07', open: '09:00', close: '18:00' }, { date: '2027-01-08', open: '09:00', close: '18:00' }, { date: '2027-01-09', open: '09:00', close: '16:00' }] } };
  const saved = { '2027-01-07': { from: '10:00', to: '14:00' }, '2027-01-08': { off: true }, '2027-01-09': { from: '15:00', to: '09:00' } };
  const evs = [{ date: '2027-01-07', from: '11:00', to: '12:00', name: '모임' }, { date: '2027-01-07', from: '11:30', to: '12:30', name: '겹침' }, { date: '2027-01-07', from: '19:00', to: '21:00', name: '밤' }];
  const h6 = D.hoursFor('2027-01-06', saved, inf), h7 = D.hoursFor('2027-01-07', saved, inf), h8 = D.hoursFor('2027-01-08', saved, inf), h9 = D.hoursFor('2027-01-09', saved, inf);
  const on7 = D.eventsOn(evs, '2027-01-07');
  check(!h6.mine && h6.from === 600 && h7.mine && h7.to === 840 && h8.off && !h9.mine && h9.to === 960 && D.freeMinutes(h7, on7) === 150 && D.capacity(h7, on7, 30) === 5 && D.capacity(h8, [], 30) === 0 && String(D.dayLimits(inf, saved, evs, 30, 0)) === '0,16,5,0,14' && String(D.dayLimits(inf, saved, evs, 30, 10)) === '0,10,5,0,10', '날마다 쓸 시간: 기본은 공식 전시 시간, 고친 날은 그 시간, 일정(겹친 것은 한 번만)을 빼고 몇 곳인지 센다');
  check(String(D.timeline(6, h7, on7, 30).map((t) => (t == null ? 'x' : D.clock(t)))) === '10:00,10:30,12:30,13:00,13:30,x' && D.timeline(2, h8, [], 30).every((t) => t === null), '몇 시쯤: 일정이 있는 시간은 건너뛰고, 쓸 시간을 넘으면 "시간 밖"');
  // 캠퍼스 사이 이동 시간(R58): 걷는 만큼 그 곳과 그 뒤가 밀린다. 첫 곳 앞은 세지 않고, 걷는 동안이 내 일정과 겹치면 일정 뒤에 떠난다. 하루에 볼 수 있는 수도 그만큼 준다.
  const at = (list) => String(list.map((t) => (t == null ? 'x' : D.clock(t))));
  check(at(D.timeline(4, h6, [], 30, [0, 0, 30, 0])) === '10:00,10:30,11:30,12:00' && at(D.timeline(4, h6, [], 30)) === '10:00,10:30,11:00,11:30' && at(D.timeline(2, h6, [], 30, [30, 0])) === '10:00,10:30'
    && at(D.timeline(5, h7, on7, 30, [0, 0, 30, 0, 0])) === '10:00,10:30,13:00,13:30,x' && at(D.timeline(3, h7, on7, 30, [0, 30, 0])) === '10:00,12:30,13:00'
    && D.capacity(h6, [], 30) === 16 && D.capacity(h6, [], 30, 30) === 15 && D.capacity(h6, [], 30, 10) === 15 && D.capacity(h8, [], 30, 30) === 0
    && String(D.dayLimits(inf, saved, evs, 30, 0, [0, 30])) === '0,15,5,0,14' && String(D.dayLimits(inf, saved, evs, 30, 10, [0, 30, 30])) === '0,10,4,0,10',
  '몇 시쯤 + 이동 시간(R58): 캠퍼스가 바뀌는 곳과 그 뒤가 걷는 만큼 밀리고(10:30 → 11:30), 같은 캠퍼스는 그대로, 걷는 동안이 내 일정과 겹치면 일정 뒤에 떠나고, 하루에 볼 수 있는 수도 그만큼 준다');
  const file = JSON.stringify({ app: 'ces-2027-myplan', v: 1, hours: [{ date: '2027-01-06', from: '9:30', to: '17:00' }, { date: '2027-01-08', off: true }, { date: '나쁜 날', from: '1', to: '2' }, { date: '2027-01-09', from: '12:00', to: '11:00' }], events: [{ date: '2027-01-07', from: '11:00', to: '12:00', name: '모임', place: '스피어' }, { date: '2027-01-07', from: '13:00', to: '12:00', name: '거꾸로' }, { date: '2027-01-10', from: '06:00', to: '08:00', name: '  이동  ' }], perStopMinutes: 20 });
  const got = D.readFile(file);
  const merged = D.mergeIn({ hours: { '2027-01-07': saved['2027-01-07'] }, events: [D.cleanEvent(evs[0])] }, got);
  const back = D.readFile(JSON.stringify(D.makeFile(merged.hours, merged.events, 20)));
  check(got.hours['2027-01-06'].from === '09:30' && got.hours['2027-01-08'].off === true && Object.keys(got.hours).length === 2 && got.events.length === 2 && got.events[1].name === '이동' && got.pace === 20 && got.problems.length === 3 && merged.added === 1 && merged.events.length === 2 && back.events.length === 2 && back.problems.length === 0 && D.readFile('{"app":"x"}').problems.length === 1 && D.readFile('nope').problems.length === 1, '일정 파일: 불러오면 맞는 줄만 넣고 뺀 것을 알린다. 같은 일정은 두 번 넣지 않는다. 내보낸 것을 다시 읽을 수 있다');
  const limited = fillDays(['b', 'c', 'a', 'h', 'f', 'g'].map((id) => ({ id, day: 0 })), firstBooth, walkTable, [0, 2, 1, 0, 9]);
  check(limited.items.map((it) => `${it.id}${it.day}`).join(' ') === 'a1 h1 c2 f4 g4 b4' && limited.moved === 3, '날짜 채우기가 날마다 다른 한도를 지킨다 (보지 않는 날에는 넣지 않는다)');
}

// 추천 즐겨찾기: 공식 자료만 근거로, 까닭과 함께.
{
  const R = await import('../web/recommend.js');
  const tbl = { ko: { Robotics: '로봇', Health: '헬스케어', Audio: '오디오' }, audiences: { stu: ['Robotics'] } };
  const fake = { cats: ['Robotics', 'Health', 'Audio'], countries: ['United States', 'South Korea'], ex: [
    ['A', 'Alpha', '', 1, '0', 2, 0, []],      // 최고 혁신상 · 한국 · 내 분야
    ['B', 'Beta', '', 0, '1', 1, 0, []],       // 혁신상
    ['C', 'Core', '', 1, '2', 0, 0, []],       // 한국
    ['D', 'Delta', '', 0, '0.1', 0, 0, []],    // 내 분야
    ['E', 'Echo', '', 0, '2', 0, 0, []],       // 까닭 없음
    ['F', 'Fox', '', 0, '1', 0, 0, []],        // 주제 판의 분야
  ] };
  const all = R.recommend(fake, tbl, { tag: 'stu', topics: [{ cats: ['Health'] }], have: new Set(['B']) });
  const names = (list) => list.map((r) => r.row[0]).join('');
  check(names(all) === 'ADFC' && all[0].why.join(' · ') === '최고 혁신상 2027 · 한국 기업 · 내 분야: 로봇' && all[1].why[0] === '내 분야: 로봇 · 헬스케어' && names(R.recommend(fake, tbl, { tag: 'stu', filter: 'award' })) === 'AB' && names(R.recommend(fake, tbl, { filter: 'korea' })) === 'AC' && names(R.recommend(fake, tbl, { filter: 'mine' })) === '' && all.every((r) => r.why.length > 0), '추천: 혁신상 · 한국 기업 · 내 분야(태그와 주제 판)로만 뽑고, 까닭을 붙이고, 관심에 있는 곳과 까닭 없는 곳은 뺀다');
}

// 반나절에 캠퍼스 하나(R69) · 공식 토픽 기사(R71). 2026-11-26 이재엽이 넣기로 정함(올해 처음 R70은 뺌). 지어낸 작은 자료로 셈만 본다.
{
  const H = await import('../web/halfday.js');
  const camp = { a: 'L', b: 'V', c: 'L', d: 'V', e: 'L', x: null, z: 'C' };
  const of = (id) => camp[id] ?? null;
  const day = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, day: 1 }));
  const list = [{ id: 'q', day: 2 }, ...day.slice(0, 2), { id: 'x', day: 1 }, ...day.slice(2)];
  const half = H.halves(day, of);
  const split = H.splitDay(list, 1, of, ['L', 'V']);
  const swapped = H.splitDay(split, 1, of, ['V', 'L']);
  const ids = (l) => l.filter((it) => it.day === 1).map((it) => it.id).join('');
  check(H.hops(day, of) === 4 && half && !half.grouped && half.am.campus === 'L' && half.am.n === 3 && half.pm.campus === 'V' && half.pm.n === 2, '반나절: 섞인 날은 곳이 많은 캠퍼스를 오전으로 나눈 안을 낸다');
  check(ids(split) === 'acebdx' && split[0].id === 'q' && H.halves(split.filter((it) => it.day === 1), of).grouped, '반나절: 나누면 그 날만 캠퍼스끼리 모이고(모르는 곳은 맨 뒤) 다른 날은 그대로다');
  check(ids(swapped) === 'bdacex', '반나절: 바꾸면 오전 · 오후 캠퍼스가 바뀌고 캠퍼스 안 차례는 그대로다');
  check(H.halves([{ id: 'a' }, { id: 'c' }, { id: 'x' }], of) === null, '반나절: 캠퍼스가 하나뿐인 날은 칸이 없다');
  const three = H.halves([...day, { id: 'z' }], of);
  check(three.extra.length === 1 && three.extra[0].campus === 'C', '반나절: 셋째 캠퍼스는 반나절에 안 들어간다고 따로 센다');
  const cat = await json('data/categories.json');
  const st = await json('data/settings.json');
  check(Object.entries(cat.topics || {}).every(([k, u]) => cat.ko[k] && /^https:\/\/www\.ces\.tech\/topics\/[a-z-]+\/$/.test(u)) && Object.keys(cat.topics).length === 21, '공식 토픽 기사: 분야 21개에 CES 공식 토픽 주소만 짝지었다');
  check(st.halfDay === true && st.topicLinks === true && !('newThisYear' in st), '반나절 · 공식 토픽 기사는 켜고, 올해 처음은 설정에서도 뺐다');
}

// 전시사 목록 (공식 앱의 A–Z 목록 + 거르기): 진짜 자료로 거르기 · 줄 세우기 · 글자 자리 · 위치 묶음을 본다.
{
  const X = await import('../web/exlist.js');
  const { HALL_GROUPS } = await import('../web/hallgroups.js');
  const doc = await json('data/exhibitors.json');
  const pl = await json('data/places.json');
  const ko = new Map(pl.places.map((p) => [p.k, p.ko]));
  const koreaAt = doc.countries.indexOf('South Korea');
  const groups = X.placeGroups(HALL_GROUPS, (k) => ko.get(k) || k, doc.ex);
  const byName = X.sortRows(X.filterRows(doc.ex, {}), 'name');
  const starts = X.letterStarts(byName);
  const inOrder = byName.every((r, i) => i === 0 || X.initialOf(byName[i - 1][1]) <= X.initialOf(r[1]) || X.initialOf(r[1]) === '#');
  const hashLast = byName.slice(starts.get('#') ?? byName.length).every((r) => X.initialOf(r[1]) === '#');
  const award = X.filterRows(doc.ex, { award: true });
  const korea = X.filterRows(doc.ex, { korea: true }, { koreaAt });
  const north = groups.find((g) => g.ko === '노스');
  const inNorth = X.filterRows(doc.ex, { place: north.keys });
  const byBooth = X.sortRows(inNorth, 'booth', { placeOrder: new Map(north.keys.map((k) => [k, 0])), place: north.keys });
  const nums = byBooth.map((r) => Number(/^(\d+)/.exec(r[7].find((b) => north.keys.some((k) => b.endsWith(`@${k}`))).split('@')[0])?.[1] ?? Infinity));
  const named = X.filterRows(doc.ex, { q: 'samsung' });
  const booth = X.filterRows(doc.ex, { q: '14731' });
  const covered = new Set(groups.flatMap((g) => g.keys));
  const allPlaces = new Set(doc.ex.flatMap((r) => r[7].map((b) => b.slice(b.lastIndexOf('@') + 1))));
  check(byName.length === doc.ex.length && inOrder && hashLast && starts.get('A') === 0 && award.length > 0 && award.every((r) => r[5]) && korea.length > 0 && korea.every((r) => r[3] === koreaAt)
    && inNorth.length === north.n && nums.every((n, i) => i === 0 || nums[i - 1] <= n) && named.length > 0 && named.every((r) => /samsung/i.test(r[1])) && booth.some((r) => r[7].includes('14731@LVCC_N'))
    && [...allPlaces].every((p) => covered.has(p)) && groups.slice(0, 3).map((g) => g.ko).join(' ') === '웨스트 센트럴 노스' && X.countryKo('South Korea') === '한국' && X.countryKo('Narnia') === 'Narnia',
    `전시사 목록: ${doc.ex.length}곳 이름순(A ~ Z, 숫자 · 기호는 맨 끝 #), 혁신상 ${award.length} · 한국 ${korea.length} · 노스 ${inNorth.length}곳 부스 번호순, 이름 · 부스 번호로 거르기, 위치 묶음 ${groups.length}개가 모든 장소를 덮는다`);
  // 12/5 회사 이름이 드는 기능(장부 224): 목록의 "관심 · 다녀옴" 거르기와 자주 찾는 회사(빠른 단추). 자주 찾는 열 곳(이재엽의 참관 계획서 회사, 12/5)은 지금 자료에 다 있고, 부스 번호가 적은 차례와 같다.
  {
    const quick = X.quickRows(doc.ex);
    const aliasNames = (await readFile(new URL('../data/aliases.json', import.meta.url), 'utf8').then(JSON.parse)).names;
    const ids = doc.ex.slice(0, 5).map((r) => r[0]);
    const mineRows = X.filterRows(doc.ex, { mine: true }, { mine: new Set(ids) });
    const seenRows = X.filterRows(doc.ex, { mine: true, seen: true }, { mine: new Set(ids), seen: new Set([ids[1]]) });
    const listJs = await readFile(join(dist, 'views/list.js'), 'utf8');
    check(quick.length === X.QUICK.length && X.QUICK.every(([en, ko]) => aliasNames[en] === undefined || aliasNames[en] === ko) && quick.every((q) => q.row[7].some((b) => /^\d/.test(b)))
      && quick.map((q) => q.row[7].find((b) => /^\d/.test(b)).split('@')[0]).join() === '61701,61247,36505,61444,10502,3741,4777,4901,5469,6409'
      && mineRows.length === 5 && seenRows.length === 1 && seenRows[0][0] === ids[1] && X.filterRows(doc.ex, { mine: true }).length === 0
      && listJs.includes("chip(`관심 ${nLike}`") && listJs.includes("chip(`다녀옴 ${nSeen}`") && /show = quickList\.length && !state\.q\.trim\(\) && !active\(\)/.test(listJs),
      `회사 기능(12/5): 목록에 "관심 n · 다녀옴 n" 거르기(폰의 관심 목록으로), 자주 찾는 회사 ${quick.length}곳(${quick.map((q) => q.ko).join(' · ')})은 찾는 말 · 거르기가 없을 때만 보인다`);
  }
  // 12/4부터: 공식 답에 혁신상 표시가 하나도 없는 날에는 앞서 받은 공식 자료의 표시를 이어받는다. 그 날짜(meta.awardsFrom)를 설정의 "자료 출처"가 사실대로 보인다.
  const metaAw = await json('data/meta.json');
  const settingsAw = await readFile(join(dist, 'views/settings.js'), 'utf8');
  check(metaAw.awards === award.length && (metaAw.awardsFrom == null || (/^\d{4}-\d{2}-\d{2}$/.test(metaAw.awardsFrom) && metaAw.awardsFrom <= metaAw.v)) && settingsAw.includes('meta?.awardsFrom') && settingsAw.includes('혁신상 표시는 ${meta.awardsFrom} 공식 자료'),
    `혁신상 표시 ${metaAw.awards}곳${metaAw.awardsFrom ? ` (${metaAw.awardsFrom} 공식 자료에서 이어받음, 전시사 자료는 ${metaAw.v})` : ' (오늘 자료의 표시)'}: 이어받은 날이 있으면 설정의 "자료 출처"에 한 줄로 보인다`);
  // 12/4부터: 짓기는 전시사 자료를 저절로 새로 받지 않는다(공식 사이트의 robots.txt가 /8_0/ajax를 막는다). 손으로 켠 fresh에서만 --ask-official.
  {
    const flow = await readFile(new URL('../.github/workflows/pages.yml', import.meta.url), 'utf8');
    const asks = flow.split('\n').filter((l) => /ces-data|\$tool/.test(l) && /build/.test(l) && !/--from/.test(l) && !/cargo build/.test(l));
    const guarded = flow.indexOf('if [ "$EVENT" = workflow_dispatch ] && [ "$FRESH" = true ]; then') < flow.indexOf('--ask-official') && flow.indexOf('--ask-official') > 0;
    const toolSrc = await readFile(new URL('../crates/ces-data/src/main.rs', import.meta.url), 'utf8');
    const CP = await import('./carry-published.mjs');
    const good = { 'exhibitors.json': JSON.stringify({ fetchedAt: '2026-11-30T23:04:21Z', ex: [['A', 'a']] }), 'meta.json': JSON.stringify({ exhibitors: 1, fetchedAt: '2026-11-30T23:04:21Z' }), 'logos.json': '{}', 'search-index.txt': 'x' };
    check(asks.length === 1 && asks[0].includes('--ask-official') && guarded && flow.includes('node scripts/carry-published.mjs dist/data') && flow.includes('공식 쪽 허락을 받은 뒤에만') && /if !a\.ask_official/.test(toolSrc)
      && CP.checkCarried(good) === '' && CP.checkCarried({ ...good, 'meta.json': JSON.stringify({ exhibitors: 2, fetchedAt: '2026-11-30T23:04:21Z' }) }) !== '' && CP.checkCarried({ ...good, 'exhibitors.json': '<html>' }) !== '' && CP.checkCarried({ ...good, 'meta.json': JSON.stringify({ exhibitors: 1, fetchedAt: '2026-12-04T00:00:00Z' }) }) !== '',
      '전시사 자료를 저절로 새로 받지 않는다: 짓기는 받아 둔 답 → 공개된 앱의 자료 차례로 쓰고, 공식 사이트에 묻는 줄은 손으로 켠 fresh 안의 하나뿐이다. 이어받은 자료는 수와 받은 때가 서로 맞을 때만 쓴다');
  }
}

// 세션 거르기 칩(기조연설 · 생중계 · 내 일정 · 분야 묶음)과 지도 찾기 칸의 세션 줄: 진짜 세션 자료로.
{
  const SS = await import('../web/sessions.js');
  const MF = await import('../web/mapfind.js');
  const doc = SS.clean(await json('data/sessions.json'));
  const cats = await json('data/categories.json');
  const items = doc.items;
  const groups = SS.topicGroups(items, cats.groups);
  const covered = new Set(groups.flatMap((g) => g.topics));
  const allTopics = new Set(items.flatMap((s) => s.topics || []));
  const key = SS.filterSessions(items, { keynote: true });
  const live = SS.filterSessions(items, { live: true });
  const one = items.find((s) => s.topics?.length);
  const mine = SS.filterSessions(items, { mine: true }, [SS.asEvent(one)]);
  const mob = groups.find((g) => g.k === 'mob');
  const inMob = SS.filterSessions(items, { topics: mob.topics });
  const both = SS.filterSessions(items, { keynote: true, topics: mob.topics });
  const hits = MF.sessionHits(items, 'robot', SS.search);
  check(key.length > 0 && key.every(SS.isKeynote) && live.length > 0 && live.every((s) => s.live) && mine.length === 1 && mine[0].id === one.id
    && inMob.length === mob.n && inMob.every((s) => s.topics.some((t) => mob.topics.includes(t))) && both.length <= Math.min(key.length, inMob.length)
    && [...allTopics].every((t) => covered.has(t)) && groups.at(-1).k === 'etc' && groups[0].ko === cats.groups[0].ko
    && hits.length === 2 && hits.every((h) => /robot/i.test(`${h.session.title} ${h.session.topics.join(' ')} ${h.session.track}`) && /^강연 · \d+\/\d+ \d\d:\d\d · /.test(h.sub)) && hits[0].session.date <= hits[1].session.date
    && MF.sessionHits(items, '로봇', SS.search).length === 0 && MF.sessionHits(items, 'ai', SS.search).length === 0,
    `세션 거르기: 기조연설 ${key.length} · 생중계 ${live.length} · 내 일정 · 분야 묶음 ${groups.length}개(${groups.map((g) => `${g.ko} ${g.n}`).join(' · ')})가 모든 주제를 덮고, 지도 찾기 칸은 영어 낱말이면 세션을 두 줄까지 이른 차례로 보인다`);
}

// 부스까지 길 안내.
{
  const G = await import('../web/guide.js');
  const P = { LVCC_N: { ko: '노스 홀', c: 'lvcc' }, LVCC_C: { ko: '센트럴 홀', c: 'lvcc' }, VEN_G: { ko: '홀 G', c: 'ven' } };
  const placeOf = (k) => P[k];
  const me = { by: 'booth', campus: 'lvcc', place: 'LVCC_N', code: '14731' };
  const kinds = [
    G.guideTo(null, { place: 'LVCC_N', code: '11835' }, placeOf),
    G.guideTo(me, { place: 'LVCC_N', code: '11835' }, placeOf),
    G.guideTo(me, { place: 'LVCC_N', code: '14702A' }, placeOf),
    G.guideTo(me, { place: 'LVCC_C', code: '20145' }, placeOf),
    G.guideTo(me, { place: 'VEN_G', code: '60101' }, placeOf),
    G.guideTo({ by: 'gps', campus: 'lvcc', area: { places: ['LVCC_N'] } }, { place: 'LVCC_N', code: 'N253' }, placeOf),
  ];
  check(kinds.map((g) => g.kind).join(' ') === 'unknown same-place same-place same-campus other-campus same-place' && kinds[1].lines[1].includes('작아지는') && kinds[1].lines[1].includes('147번대') && kinds[2].lines[1].includes('같은 통로') && !kinds[1].maps && kinds[3].maps && kinds[4].maps && kinds[5].lines[0].includes('짐작'), '부스까지 길 안내: 같은 곳이면 부스 번호 쪽으로, 같은 캠퍼스의 다른 곳 · 다른 캠퍼스면 구글맵, 내 자리를 모르면 묻는다');
  const far = G.guideTo({ by: 'gps', campus: 'lvcc', inside: false, meters: 9612345 }, { place: 'LVCC_N', code: '11835' }, placeOf);
  check(far.kind === 'outside' && far.maps && far.lines[0] === '전시장 밖이에요 (가장 가까운 전시장까지 약 9,612km).' && !far.lines.join(' ').includes('다른 캠퍼스') && G.farText(420) === '420m' && G.farText(4560) === '4.6km' && kinds[4].lines[0].startsWith('가는 곳이 다른 캠퍼스예요'), '전시장 밖(GPS로 어느 캠퍼스 안도 아님)이면 "다른 캠퍼스"가 아니라 "전시장 밖 · 거리"라고 말한다 (폰 확인 2차 D)');
  check((placesAll.cityPlaces || []).length >= 3 && placesAll.cityPlaces.every((p) => p.shapeGuess === true && p.maps.query && p.maps.address && (p.maps.addressChecked === null || /^\d{4}-\d\d-\d\d$/.test(p.maps.addressChecked))), `전시장 밖 공개 장소 ${(placesAll.cityPlaces || []).length}곳: 자리는 어림으로 표시, 주소는 확인한 날 또는 미확인`);
}

// 종이 명함 · 명함 이벤트 부스 · 알림.
{
  const A = await import('../web/alerts.js');
  check(A.shouldAskPaper(null, '2026-11-21') === 'first' && A.shouldAskPaper({ has: null }, '2026-11-21') === 'first' && A.shouldAskPaper({ has: false, asked: '2026-11-21', remindOn: '2026-12-29' }, '2026-12-28') === null && A.shouldAskPaper({ has: false, asked: '2026-11-21', remindOn: '2026-12-29' }, '2026-12-29') === 'again' && A.shouldAskPaper({ has: true, asked: '2026-12-30', remindOn: '2026-12-29' }, '2027-01-02') === null && A.defaultRemind('2027-01-06') === '2026-12-29', '종이 명함 묻기: 처음 한 번, 정해 둔 날(기본은 전시 8일 전)에 한 번 더, 그 뒤에는 묻지 않는다');
  let marks = A.toggleMark({}, 'LVCC_N|14731');
  marks = A.mergeMarks(marks, ['VEN_G|61300', 'LVCC_N|14731', 'nope', 7, 'LVCC_C|20145']).marks;
  const boothsOf = (id) => ({ a: ['14731@LVCC_N'], b: ['9@LVCC_W', '61300@VEN_G'], c: ['20145@LVCC_C'], d: ['11111@LVCC_N'] }[id]);
  const mine = [{ id: 'a', day: 1 }, { id: 'b', day: 1 }, { id: 'c', day: 2 }, { id: 'd', day: 1 }, { id: 'a2', day: 1 }];
  const dayOf = (date) => ({ '2027-01-06': 1, '2027-01-07': 2 }[date] || null);
  const day1 = A.cardsNeeded(mine, marks, '2027-01-06', dayOf, boothsOf);
  check(Object.keys(marks).length === 3 && A.markLabel(marks['LVCC_N|14731']) === '내가 표시' && A.markLabel(marks['VEN_G|61300']) === '팀이 표시' && day1.map((n) => n.id + ':' + n.by).join(' ') === 'a:me b:team' && A.cardsNeeded(mine.map((it) => ({ ...it, seen: true })), marks, '2027-01-06', dayOf, boothsOf).length === 0 && A.cardsNeeded(mine, marks, '2026-12-01', dayOf, boothsOf).length === 0 && Object.keys(A.toggleMark(marks, 'LVCC_N|14731')).length === 2, '명함 이벤트 부스: 사람이 표시한 것만(내가 · 팀이), 그날 동선에서 아직 안 본 곳만 센다');
  check(String(A.nearMarks({ by: 'booth', place: 'LVCC_N', code: '14706' }, marks)) === 'LVCC_N|14731' && A.nearMarks({ by: 'booth', place: 'LVCC_N', code: '10100' }, marks).length === 0 && String(A.nearMarks({ by: 'gps', campus: 'ven', area: { places: ['VEN_AD', 'VEN_G'] } }, marks)) === 'VEN_G|61300' && A.nearMarks({ by: 'gps', campus: 'lvcc', inside: true }, marks).length === 0 && A.nearMarks(null, marks).length === 0, '가까운 이벤트 부스: 부스 번호로 맞춘 자리면 통로가 가까운 것, GPS면 그 홀 안의 것, 캠퍼스만 알면 알리지 않는다');
  check(A.fresh({}, 'morning', '2027-01-06') && !A.fresh({ morning: '2027-01-06' }, 'morning', '2027-01-06') && A.fresh({ morning: '2027-01-06' }, 'morning', '2027-01-07') && A.notifyState({}) === 'unsupported' && A.notifyState({ Notification: { permission: 'denied' }, navigator: { serviceWorker: {} } }) === 'denied', '알림: 같은 알림은 하루에 한 번, 알림을 못 쓰는 브라우저를 가려낸다');
  const swText = await readFile(join(dist, 'sw.js'), 'utf8');
  check(swText.includes('notificationclick') && !/PushManager|pushManager|subscribe\(/.test(swText + (await readFile(join(dist, 'app.js'), 'utf8')) + (await readFile(join(dist, 'notify.js'), 'utf8'))), '알림은 서버 없이: 서비스 워커가 알림 누르기를 받고, 푸시 구독은 쓰지 않는다');
}

// 지도 색칠: 분야 묶음 · 한국 · 혁신상.
// 일정 한 줄기(R87, web/timeline.js): 동선 · 적어 둔 일정 · 옛 내 일정을 날마다 때 차례로. 모두 지어낸 것이다.
{
  const TL = await import('../web/timeline.js');
  const info = { show: { pre: [{ date: '2027-01-05' }], days: [{ date: '2027-01-06' }, { date: '2027-01-07' }] } };
  const days = TL.tripDays({ info, stops: [{ 날: '2027-01-06', 줄: [{ id: 'a', 때: '09:30', 글: '가' }, { id: 'b', 글: '나' }, { id: 'c', 때: '14:00', 글: '다' }] }], folds: [{ id: 'f', 날: '2027-01-06', 제목: '제목', 줄: [{ 때: '08:00', 글: '라' }] }, { id: 'g', 날: '2027-01-10', 제목: '뒤', 줄: [{ 때: '12:00', 글: '마' }, { 때: '9:00', 글: '바' }] }], events: [{ id: 'e', date: '2027-01-06', from: '11:00', to: '12:00', name: '사' }] });
  const of = (d) => days.find((x) => x.날 === d), line = (d) => of(d).rows.map((r) => r.글).join('');
  const at = (min) => { const { now, next } = TL.nowNext(of('2027-01-06').rows, min); return `${now?.글 || '-'}${next?.글 || '-'}`; };
  check(days.map((d) => d.날.slice(8)).join() === '05,06,07,10' && line('2027-01-06') === '가나사다' && of('2027-01-06').notes.length === 1 && line('2027-01-10') === '바마' && of('2027-01-07').rows.length === 0
    && [0, 570, 665, 900].map(at).join() === '-가,가사,사다,다-' && TL.firstDay(days, '2026-12-20') === '2027-01-06' && TL.firstDay(days, '2027-01-07') === '2027-01-07' && TL.firstDay(days, '2027-02-01') === '2027-01-10' && TL.firstDay([], '2027-01-07') === '',
    `일정 한 줄기: 때 차례(때 없는 줄은 앞 줄을 따른다) · 지금과 다음 · 처음 펴 줄 날 (${line('2027-01-06')} · ${[0, 570, 665, 900].map(at).join(' ')})`);
}

{
  const C = await import('../web/colors.js');
  const tbl = { boothGroups: [{ k: 'ai', ko: 'AI·컴퓨팅', cats: ['Artificial Intelligence', 'Computing'] }, { k: 'rob', ko: '로봇·제조', cats: ['Robotics'] }, { k: 'hea', ko: '건강', cats: ['Health'] }] };
  const fake = { cats: ['Artificial Intelligence', 'Computing', 'Robotics', 'Health', 'Unknown'], countries: ['United States', 'South Korea'], ex: [
    ['A', 'a', '', 1, '0.1.2', 0, 0, []],   // AI 둘 · 로봇 하나 → AI
    ['B', 'b', '', 0, '2', 2, 0, []],       // 로봇, 최고 혁신상
    ['C', 'c', '', 0, '0.2', 1, 0, []],     // AI 하나 · 로봇 하나 → 차례가 앞선 AI, 혁신상
    ['D', 'd', '', 0, '4', 0, 0, []],       // 묶음에 없는 분야
    ['E', 'e', '', -1, '', 0, 0, []],       // 분야 없음
  ] };
  const byId = new Map(fake.ex.map((r) => [r[0], r]));
  const at = { one: ['A'], mix: ['B', 'C', 'B'], none: ['D', 'E'], empty: [] };
  const rowsAt = (key) => at[key].map((id) => byId.get(id));
  const groups = C.rowGroups(fake, tbl);
  const paint = (mode) => Object.keys(at).map((k) => C.boothColorer(mode, fake, tbl, rowsAt)(k));
  const g = paint('group'), k = paint('korea'), a = paint('award'), p = paint('plain');
  check([...groups.values()].join(',') === 'ai,rob,ai,etc,etc' && g[0] === C.GROUP_COLORS.soft && g[1] === C.GROUP_COLORS.move && g[2] === g[3] && g[2] !== g[0] && k[0] !== k[1] && k[1] === k[2] && a[1] !== a[0] && a[0] === a[2] && new Set(p).size === 1 && p[0] === C.PLAIN, '지도 색칠: 분야 묶음(회사가 여럿이면 많은 쪽) · 한국 · 혁신상 · 한 색');
  const colors = [...Object.values(C.GROUP_COLORS), ...C.legend('korea', tbl).map((l) => l.color), ...C.legend('award', tbl).map((l) => l.color), C.PLAIN];
  const muted = (hex) => { const n = parseInt(hex.slice(1), 16); const [r, gg, b] = [n >> 16, (n >> 8) & 255, n & 255]; return (Math.max(r, gg, b) - Math.min(r, gg, b)) / Math.max(r, gg, b, 1) <= 0.45; };
  check(colors.every(muted) && C.legend('group').length === 4 && C.legend('plain').length === 0 && new Set(Object.values(C.GROUP_COLORS)).size === 4, `지도 색은 모두 채도를 낮춘 색이고(${colors.length}가지) 범례가 칠하기마다 있다`);
  const realTable = await json('data/categories.json');
  const bg = realTable.boothGroups, bgCats = bg.flatMap((gr) => gr.cats);
  check(bg.length === 7 && C.COLOR_SETS.flatMap((s) => s.of).sort().join() === bg.map((gr) => gr.k).sort().join() && bgCats.every((c) => c in realTable.ko) && new Set(bgCats).size === bgCats.length, `부스의 분야 일곱 + 그 밖(R86): 저마다 색 묶음 하나에만 들고, 공식 갈래 ${bgCats.length}개가 저마다 한 분야에만 든다`);
  // 고르는 차례: 양자 · 보안 → 모빌리티 · 로봇 · 헬스 · 가전(많이 걸친 것) → AI. AI를 함께 골랐다고 자동차 회사가 AI가 되지 않는다.
  const cats = ['Artificial Intelligence', 'Computing', 'IoT/Sensors', 'Vehicle Tech & Advanced Mobility', 'Quantum', 'Robotics', 'Health', 'Fitness', 'Fintech'];
  const pickOf = (c) => C.rowGroups({ cats, ex: [['X', 'x', '', 0, c, 0, 0, []]] }, realTable).get('X');
  const got = ['0.1.2.3', '0.1.4', '3.6.7', '3.5', '0.8', '8', ''].map(pickOf);
  check(got.join(',') === 'mob,qua,hea,mob,ai,etc,etc', `부스 분야를 고르는 차례: 좁은 분야가 먼저, 없으면 그 밖 (${got.join(' · ')})`);
  // 색약: 밝게 · 어둡게 두 벌에서 네 색이 둘씩 모두 밝기(L*)로 갈리고, 범례에서 이웃한 둘은 더 크게 갈린다. 3D는 바닥 쪽으로 32% 풀어 칠한다.
  const tokenCss = await readFile(join(dist, 'tokens.css'), 'utf8');
  const lum = (hex, mixTo, t) => { const a = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)), b = [1, 3, 5].map((i) => parseInt(mixTo.slice(i, i + 2), 16)); const y = a.map((v, i) => v + (b[i] - v) * t).map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); const Y = 0.2126 * y[0] + 0.7152 * y[1] + 0.0722 * y[2]; return Y > 0.008856 ? 116 * Math.cbrt(Y) - 16 : 903.3 * Y; };
  const all = (name) => [...tokenCss.matchAll(new RegExp(`--${name}: (#[0-9a-f]{6})`, 'g'))].map((m) => m[1]);
  const orderK = [...C.COLOR_SETS.map((s) => s.k), 'etc'];
  const gaps = [0, 1].flatMap((theme) => [0, 0.32].map((t) => { const L = orderK.map((k) => lum(all(`group-${k}`)[theme], all('panel')[theme], t)); const pair = []; for (let i = 0; i < L.length; i += 1) for (let j = 0; j < i; j += 1) pair.push(Math.abs(L[i] - L[j])); return { all: Math.min(...pair), next: Math.min(...L.slice(1).map((v, i) => Math.abs(v - L[i]))) }; }));
  check(gaps.length === 4 && gaps.every((x) => x.all >= 3.5 && x.next >= 7), `부스의 네 색은 색을 빼고 봐도 밝기로 갈린다: 가장 가까운 둘 ${gaps.map((x) => x.all.toFixed(1)).join(' · ')} · 범례에서 이웃한 둘 ${gaps.map((x) => x.next.toFixed(1)).join(' · ')} (밝게 2D · 3D · 어둡게 2D · 3D)`);
}

// 나누기와 내보내기: 목록 코드 · 링크 · 글 · 마크다운 · CSV.
{
  const Sh = await import('../web/share.js');
  const ids = ['0013000001MeUUaAAN', '0013A00001a1LD1QAM', 'MYS_Bellagio', 'short'];
  const mine = [{ id: ids[0], day: 2 }, { id: ids[2], day: 0 }];
  const code = Sh.planCode(mine);
  const link = Sh.shareLink('https://example.test/ces-2027/#/plan', mine);
  const back = Sh.readCode(link, ids);
  const odd = Sh.readCode(' 1LD1QAM.9 , zzzzzzz.1,short.-3,1LD1QAM.1,, ', ids);
  const merged = Sh.mergeItems(mine, [{ id: ids[1], day: 1 }, { id: ids[0], day: 4 }]);
  check(code === 'eUUaAAN.2,ellagio' && link === 'https://example.test/ces-2027/#plan=eUUaAAN.2,ellagio' && JSON.stringify(back) === JSON.stringify(mine) && JSON.stringify(odd) === JSON.stringify([{ id: ids[1], day: 5 }, { id: 'short', day: 0 }]) && merged.added === 1 && merged.items.length === 3 && merged.items[0].day === 2, '목록 코드 · 링크: 만들고 다시 읽으면 같다. 없는 회사 · 겹친 것은 빼고, 받은 것은 내게 없는 것만 더한다');
  const byId = new Map([[ids[0], [ids[0], 'Alpha | Mobility', '', 0, '0', 2, 0, ['W317@LVCC_W_MTG', '5131@LVCC_W']]], [ids[2], [ids[2], 'Bellagio "Suites"', '', -1, '', 0, 0, []]]]);
  const days = [{ key: 1, ko: '1/6 (수)', short: '1/6' }, { key: 2, ko: '1/7 (목)', short: '1/7' }, { key: 0, ko: '날짜 미정', short: '미정' }];
  const pk = new Map([['LVCC_W_MTG', '웨스트 홀 회의실'], ['LVCC_W', '웨스트 홀']]);
  const fakeData = { cats: ['Robotics'], catsKo: ['로봇'], countries: ['South Korea'], link: 'https://exhibitors.ces.tech/x?exhid={id}' };
  const text = Sh.planText(mine, days, byId, pk);
  const md = Sh.planMd(mine, days, byId, pk, '2026-11-20', '2026-12-20');
  const csv = Sh.planCsv(mine, days, byId, pk, fakeData);
  check(text.includes('■ 1/7 (목)\n1. Alpha | Mobility · 웨스트 홀 회의실 W317') && text.includes('목록 코드: eUUaAAN.2,ellagio') && md.includes('| 1 | Alpha / Mobility | W317, 5131 | 웨스트 홀 회의실, 웨스트 홀 |') && md.includes('## 날짜 미정') && csv.startsWith('\ufeff날짜,순서,회사') && csv.includes('"1/7","1","Alpha | Mobility","W317 / 5131","웨스트 홀 회의실 / 웨스트 홀","South Korea","로봇","https://exhibitors.ces.tech/x?exhid=0013000001MeUUaAAN"') && csv.includes('"Bellagio ""Suites"""'), '동선 내보내기: 단톡방 글 · 마크다운 표 · CSV');
}

// 지도와 오프라인.
const appJs = await readFile(join(dist, 'app.js'), 'utf8');
check(!html.includes('map3d') && !appJs.includes('map3d') && (await exists('map3d.js')), '3D 지도는 첫 화면에 싣지 않고 지도 화면에서 그때 불러온다');
// 첫 화면: 미리 받는 조각이 모두 있고, 3D · 코어 · 큰 자료는 미리 받지 않는다.
const preloads = [...html.matchAll(/<link rel="(?:modulepreload|preload)" href="([^"]+)"/g)].map((m) => m[1]);
let preloadOk = preloads.length > 0;
for (const f of preloads) preloadOk = preloadOk && (await exists(f)) && !/map3d|core\.|exhibitors|search-index|views\/(plan|diary)/.test(f);
check(preloadOk, `첫 화면이 미리 받는 조각 ${preloads.length}개가 모두 있고, 3D · 코어 · 전시사 자료는 거기에 없다`);
// 말 기능(듣기)은 누를 때 불러온다: 첫 화면이 싣는 조각 어디에도 고정으로 물려 있지 않다.
{
  const firstScreen = (await Promise.all(['app.js', 'store.js', 'data.js', 'offline.js', 'notify.js', 'alerts.js', 'dom.js', 'views/map.js', 'views/card.js'].map((f) => readFile(join(dist, f), 'utf8')))).join('\n');
  const fixed = [...firstScreen.matchAll(/^import [^;]*from '([^']+)';/gm)].map((m) => m[1]);
  const lazy = /speech|talk-ui|audio-store|talk\.js|views\/(listen|talk)/;
  check(!fixed.some((f) => lazy.test(f)) && !preloads.some((f) => lazy.test(f)) && !appJs.includes('views/listen.js'), '듣기는 첫 화면에 싣지 않는다(듣기 화면은 앱에서 뺐다)');
}
check(html.includes('id="update"') && html.includes('id="update-close"') && appJs.includes('offline.band') && appJs.includes('closeBand') && appJs.includes('startOffline'), '새 판 안내 자리(다시 열기 · 닫기)가 있고, 서비스 워커는 첫 화면 뒤에 건다');
const sw = await readFile(join(dist, 'sw.js'), 'utf8');
const version = await json('version.json').catch(() => null);
const swFiles = JSON.parse(`[${(sw.match(/const FILES = \[(.*)\];/) || [])[1] || ''}]`);
check(!!version && sw.includes(JSON.stringify(version.v)) && !sw.includes('__VERSION__'), `판 이름이 찍혔다 (${version?.v})`);
// 파일 지문: 담아 둘 파일마다 하나씩 찍혀 있고 지은 파일과 맞다. 서비스 워커는 받은 파일의 지문이 다르면 담지 않는다(배포 직후에 섞여 온 옛 파일).
{
  const { sumOf, resum } = await import('./sums.mjs');
  const swSums = JSON.parse(`[${(sw.match(/const SUMS = \[(.*)\];/) || [])[1] || ''}]`);
  const off = [];
  for (const [i, f] of swFiles.entries()) if (sumOf(await readFile(join(dist, f === './' ? 'index.html' : f))) !== swSums[i]) off.push(f);
  const again = JSON.parse(`[${resum(sw, { 'store.js': 'x', 'index.html': 'y' }).match(/const SUMS = \[(.*)\];/)[1]}]`);
  const moved = swFiles.filter((f, i) => again[i] !== swSums[i]).sort().join();
  check(swFiles.length > 0 && swSums.length === swFiles.length && off.length === 0 && !sw.includes('__SUMS__') && !/cache\.addAll\(/.test(sw) && moved === './,index.html,store.js',
    `파일 지문이 담아 둘 파일마다 찍혔고 지은 파일과 맞다 (${swSums.length}개 · 어긋난 것 ${off.slice(0, 3).join(' ') || '없음'})`);
  // 담기(install)를 꾸민 서버로 돌려 본다: 모두 맞으면 담고, 하나라도 그 판의 것이 아니면 하나도 담지 않고 실패로 끝낸다. 쓰고 있는 담음은 건드리지 않는다.
  const vm = await import('node:vm');
  const { webcrypto } = await import('node:crypto');
  const fresh = { 'a.js': 'aaa', 'b.js': 'bbb' };
  const trial = async (served, { using = '' } = {}) => {
    const store = new Map();
    if (using) { store.set('ces2027use', new Map([['use', { text: async () => using }]])); store.set(using, new Map([['old', 1]])); }
    const fakeCaches = { keys: async () => [...store.keys()], has: async (n) => store.has(n), delete: async (n) => store.delete(n), open: async (n) => { if (!store.has(n)) store.set(n, new Map()); const m = store.get(n); return { keys: async () => [...m.keys()].map((url) => ({ url })), match: async (k) => m.get(k), put: async (req, res) => { m.set(req.url, res); } }; } };
    const handlers = {};
    const res = (body) => ({ ok: body != null, status: body == null ? 404 : 200, clone() { return res(body); }, arrayBuffer: async () => new TextEncoder().encode(body).buffer });
    const ctx = { self: { addEventListener: (k, f) => { handlers[k] = f; }, skipWaiting: async () => {}, crypto: webcrypto, clients: { claim: async () => {} }, registration: { scope: 'https://x/' }, location: { origin: 'https://x' } }, crypto: webcrypto, caches: fakeCaches, Request: class { constructor(url) { this.url = url; } }, Response: class {}, URL, Uint8Array,
      fetch: async (req) => res(served[req.url]) };
    const text = sw.replace(/const VERSION = [^;\n]+;/, "const VERSION = 'v';").replace(/const FILES = \[[^\n]*\];/, `const FILES = ${JSON.stringify(Object.keys(fresh))};`).replace(/const SUMS = \[[^\n]*\];/, `const SUMS = ${JSON.stringify(Object.values(fresh).map((b) => sumOf(b)))};`);
    vm.runInNewContext(text, ctx);
    let pending;
    handlers.install({ waitUntil: (p) => { pending = p; } });
    const failed = await pending.then(() => '', (e) => String(e.message || e));
    return { failed, held: store.has('ces2027-v') ? [...store.get('ces2027-v').keys()].sort().join() : null };
  };
  const good = await trial(fresh), mixed = await trial({ ...fresh, 'b.js': '옛 bbb' }), missing = await trial({ 'a.js': 'aaa' }), inUse = await trial({ ...fresh, 'b.js': '옛 bbb' }, { using: 'ces2027-v' });
  check(good.failed === '' && good.held === 'a.js,b.js' && /이 판의 파일이 아니다: b\.js/.test(mixed.failed) && mixed.held === null && /못 받았다: b\.js/.test(missing.failed) && missing.held === null && inUse.failed !== '' && inUse.held === 'old',
    `서비스 워커: 받은 파일이 모두 이 판의 것일 때만 담는다. 하나라도 옛 파일이 섞였거나 못 받았으면 하나도 담지 않고 실패로 끝내고(다음에 다시 담는다), 쓰고 있는 담음은 건드리지 않는다 (섞임 "${mixed.failed}")`);
}
const mustCache = ['./', 'index.html', 'app.js', 'app.css', 'tokens.css', 'tokens.js', 'frame.js', 'core.js', 'core.wasm', 'qr.js', 'route.js', 'prep.js', 'views/prep.js', 'map3d.js', 'views/card.js', 'views/got.js', 'views/record.js', 'record-mine.js', 'photo.js', 'photo-store.js', 'idb.js', 'handoff.js', 'views/interpret.js', 'cardcode.js', 'cardface.js', 'cardfile.js', 'cardstage.js', 'cardkeep.js', 'card.css', 'views/plan.js', 'plancard.js', 'people-ui.js', 'views/rec.js', 'views/map.js', 'mapfind.js', 'views/list.js', 'exlist.js', 'halfday.js', 'hallgroups.js', 'bands.js', 'views/settings.js', 'views/diary.js', 'views/days.js', 'views/listen.js', 'views/talk.js', 'talk.js', 'speech.js', 'talk-ui.js', 'audio-store.js', 'share.js', 'colors.js', 'days.js', 'recommend.js', 'guide.js', 'alerts.js', 'notify.js', 'diary.js', 'locate.js', 'maps.js', 'data/places.json', 'data/booth-spots.json', 'data/info.json', 'version.json', 'manifest.webmanifest', 'icon/icon-192.png'];
// 디자인 토큰: tokens.css가 값의 원본이고, 지도 코드가 쓰는 tokens.js의 기본값이 한 글자도 다르지 않아야 한다.
// 화면 파일(app.css · views · 지도 코드)이 색을 직접 적지 않는 것도 본다 (design.md).
{
  const css = await readFile(join(dist, 'tokens.css'), 'utf8');
  const { DEFAULTS } = await import('../web/tokens.js');
  const bad = Object.entries(DEFAULTS).filter(([, [name, value]]) => !new RegExp(`${name}:\\s*${value};`, 'i').test(css)).map(([k]) => k);
  check(bad.length === 0, `디자인 토큰: tokens.js의 기본값 ${Object.keys(DEFAULTS).length}개가 tokens.css와 같다 (다른 것 ${bad.join(' ') || '없음'})`);
  const hexIn = async (f) => (await readFile(join(dist, f), 'utf8')).match(/#[0-9a-fA-F]{6}\b/g) || [];
  const strays = [];
  for (const f of ['app.css', 'colors.js', 'map3d.js', 'views/map.js', 'qr.js']) if ((await hexIn(f)).length) strays.push(f);
  check(strays.length === 0, `색 값을 화면 파일에 직접 적지 않는다 (tokens.css 한 곳): 어긴 파일 ${strays.join(' ') || '없음'}`);
  const shadow = [];
  for (const f of ['app.css']) if (/box-shadow|text-shadow|filter:\s*drop-shadow|gradient\(/.test(await readFile(join(dist, f), 'utf8'))) shadow.push(f);
  check(shadow.length === 0, '그림자 · 그라데이션이 없다 (design.md: 하지 않는 것)');
  // 메인 틀 (design.md "메인 틀"): 아래 탭 다섯, 뒤로 · 인터넷 없음 자리, 불러오는 중 · 오류 · 없는 화면은 frame.js 한 곳.
  const html = await readFile(join(dist, 'index.html'), 'utf8');
  const app = await readFile(join(dist, 'app.js'), 'utf8');
  const tabs = (html.match(/data-tab="/g) || []).length;
  check(tabs === 4 && html.includes('id="back"') && html.includes('id="net"') && html.includes('href="frame.js"'), `메인 틀: 아래 탭 ${tabs}개(지도 · 일정·준비 · 내 기록 · 명함) · 뒤로 · 인터넷 없음 줄이 있고 frame.js를 첫 화면과 같이 받는다`);
  // 2단계(11/22): 탭 넷 틀. 첫 화면 · 회사 탭이 없고, 열면 지도, 합친 화면은 알맞은 탭 아래에 선다. 지운 화면의 파일은 지은 것에 없다.
  {
    const views = [...app.matchAll(/^  (\w+): \(\) => import\('\.\/views\/(\w+)\.js'\),$/gm)].map((m) => m[1]);
    const tabOf = Object.fromEntries([...(app.match(/const TAB_OF = \{([^}]*)\}/)?.[1] || '').matchAll(/(\w+): '(\w+)'/g)].map((m) => [m[1], m[2]]));
    {
      const tripV = await readFile(join(dist, 'views/trip.js'), 'utf8');
      const prepV = await readFile(join(dist, 'views/prep.js'), 'utf8');
      const { parsePrepList, DEFAULT_PREP } = await import('../web/prep.js');
      const only = parsePrepList(JSON.stringify({ 일정: [{ id: 'a', 날: '2027-01-06', 제목: '연습', 줄: [{ 글: '연습 줄' }] }] }));
      check(only.ok && only.doc.일정.length === 1 && only.doc.묶음.length === DEFAULT_PREP.묶음.length && !parsePrepList('{"이름":"빈"}').ok
        && tripV.includes("text: filled ? '일정 파일 다시 넣기' : '일정 파일 넣기'") && tripV.includes('savePrepImport(res)') && prepV.includes('savePrepImport(res)') && !/fetch\(/.test(tripV),
        '일정 파일 넣기: 일정·준비 탭에서 바로 파일을 골라 넣는다. 일정만 든 파일도 받고(챙길 것은 기본 목록 그대로) 아무 갈래도 없는 파일은 받지 않는다. 적는 길은 가기 전 준비와 같다(prepsave.js)');
      const bad = parsePrepList(JSON.stringify({ 일정: { id: 'a' }, 동선: [{ 날: '2027-01-06', 줄: [{ id: 'a1', 때: '10:00', 글: '연습', 부스: '1@LVCC_N' }] }] }));
      check(tripV.includes('fileSaid = importSays(res)') && prepV.includes('importSays(res)') && !bad.ok && bad.error.includes('"일정"'),
        '파일을 넣으면 두 화면이 같은 말로 무엇이 바뀌었는지 알리고(importSays), 동선과 같이 든 일정의 꼴이 틀리면 말없이 빼지 않고 틀렸다고 한다');
      const { joinPrepList } = await import('../web/prep.js');
      const now = { 이름: '내 것', 판: 'v1', 묶음: [{ id: 'g', 제목: '묶음', 줄: [{ id: 'i', 글: '줄' }] }], 일정: [{ id: 'z', 제목: '앞', 줄: [] }], 말하기: [{ id: 's', 제목: '말', 줄: [] }] };
      const joined = joinPrepList(now, only), full = parsePrepList(JSON.stringify({ 이름: '새것', 묶음: now.묶음 }));
      const both = parsePrepList(JSON.stringify({ 일정: [{ id: 'a', 제목: '연습' }], 동선: [{ 날: '2027-01-06', 줄: [{ 글: '연습' }] }] }));
      check(joined.묶음 === now.묶음 && joined.이름 === '내 것' && joined.판 === 'v1' && joined.말하기 === now.말하기 && joined.일정[0].id === 'a' && joinPrepList(null, only) === only.doc && joinPrepList(now, full) === full.doc && both.doc.일정.length === 1 && both.stops.length === 1,
        '「묶음」이 없는 파일은 폰의 챙길 것 · 이름 · 다른 갈래를 그대로 두고 든 것만 바꾼다. 일정과 동선이 같이 들었으면 둘 다 읽는다. 「묶음」이 든 파일은 전처럼 목록을 바꾼다');
    }
    const want = { find: 'map', prep: 'map', map: 'map', floormap: 'map', record: 'record', interpret: 'record', trip: 'trip', card: 'card', got: 'card' };
    const gone = ['views/topics.js', 'views/askall.js', 'views/apply.js', 'views/onsite.js', 'views/info.js', 'askall.js', 'onsite.js', 'separate.js', 'topics.js', 'data/separate.json', 'data/onsite.json', 'data/topics.json', 'data/faq.json'];
    const stillThere = [];
    for (const f of gone) if (await exists(f)) stillThere.push(f);
    want.in = 'card'; // 링크드인 탭
    {
      const inV = await readFile(join(dist, 'views/in.js'), 'utf8');
      check(inV.includes("qrSvg(url, '내 링크드인 QR')") && inV.includes('linkedinUrl(input.value)') && /show\(url, setLinkedin\(url\)\)/.test(inV) && inV.includes('whyNotSaved()') && inV.split('toCard(),').length === 3 && inV.includes("href: '#/card'") && !/fetch\(/.test(inV) && html.includes('<span>링크드인</span>'),
        '링크드인 탭: 명함 탭 자리에 링크드인 QR 화면(#/in)이 온다. 주소를 한 번 적으면 폰에서 QR을 만들어 보이고(인터넷을 쓰지 않는다) 주소는 폰에만 남는다. 못 적으면 알리고, 두 화면 모두에 명함으로 가는 단추가 있다');
    }
    check(Object.entries(want).every(([k, v]) => tabOf[k] === v) && views.length === Object.keys(want).length && /replaceTo\(home\(\)\)/.test(app) && app.includes("const home = () => (packMap() ? '#/floormap' : '#/find');") && /new Set\(\['find', 'map', 'floormap', 'trip', 'record', 'card', 'in'\]\)/.test(app) && html.includes('<a class="brand" href="#/find">') && /<a href="#\/find" data-tab="map">[\s\S]*?<a href="#\/record" data-tab="record">[\s\S]*?<a href="#\/in" data-tab="card">/.test(html)
      && !/views\/(home|plan|diary|settings|listen|talk|people|collect|rec|days|sessions|list|transit)\.js/.test(app) && stillThere.length === 0,
      `탭 틀(앱 줄이기): 아래 탭은 지도 · 일정·준비 · 내 기록 · 명함 넷(일정·준비는 12/20, R87). 앱을 열면 지도 탭의 "내가 고른 회사"이고(지도 묶음이 있는 폰은 바로 층 지도, R105) 머리의 앱 이름도 그리로 간다. 화면은 ${views.length}개(고른 회사 · 가기 전 준비 · 홀 지도 · 일정과 챙길 것 · 내 기록 · 통역 · 명함 · 받은 명함)뿐이고 홈 · 갈 곳 · 옛 일기 화면 · 설정으로 가는 길이 없다. 옛 회사 · 주제 판 · 알아둘 것 · 따로 신청 · 현장 안내 · 물어보기의 코드와 자료는 지은 것에 없다 (남은 것 ${stillThere.join(' ') || '없음'})`);
    const planV = await readFile(join(dist, 'views/plan.js'), 'utf8');
    const diaryV = await readFile(join(dist, 'views/diary.js'), 'utf8');
    const transitV = await readFile(join(dist, 'views/transit.js'), 'utf8');
    const mapfindV = await readFile(join(dist, 'mapfind.js'), 'utf8');
    const mapV3 = await readFile(join(dist, 'views/map.js'), 'utf8');
    check(mapV3.includes('findBox(') && mapV3.includes("href: '#/find'") && !mapV3.includes('#/transit') && !mapV3.includes("'#/plan'") && !mapV3.includes("'#/list'") && !mapV3.includes('#/talk/') && mapfindV.includes('getFinder') && !mapfindV.includes('getSessions'),
      '지도 탭: 홀 지도 위에 찾기 칸, "목록" 칩은 고른 회사로 간다. 셔틀 · 갈 곳 · 전시사 목록 · 대화 · 강연으로 가는 길은 없다(뺀 화면)');
    // 갈 곳(2026-11-23, 안 1): 날짜 한 줄(‹ 1월 6일 (수) · 남은 n곳 ›) → 다음에 갈 곳 한 곳 크게 → 그다음 곳들 → 다녀온 곳 접기 → "목록 고치기 · 지도에서 보기".
    // 줄에는 줄 전체 단추 하나(다녀온 곳의 줄에만 "다녀옴" 칸), 고치기는 회사 카드, 지도와 같은 번호, 도크 없음. "안 본 곳" 칩(R47)은 다녀온 곳 접기가 대신한다.
    const pcardV = await readFile(join(dist, 'plancard.js'), 'utf8');
    const rowFn = planV.slice(planV.indexOf('function item('), planV.indexOf('// ---- 회사 카드(큰 창)'));
    const rowButtons = (rowFn.match(/el\('button'/g) || []).length;
    const cardFn = planV.slice(planV.indexOf('function card('), planV.indexOf('function draw('));
    const toolsFn = planV.slice(planV.indexOf('// ---- 목록 고치기(큰 창)'), planV.indexOf('const toolsBtn ='));
    const storeV = await readFile(join(dist, 'store.js'), 'utf8');
    check(rowFn.includes('stop-open') && rowButtons === 2 && rowFn.includes("it.seen ? el('button', { class: 'check on'") && !rowFn.includes('select') && !rowFn.includes("'빼기'")
      && ['daynav', 'daynav-left', '남은 ${todo.length}곳', "'다 다녀옴'", '다음에 갈 곳', '그다음 ${rest.length}곳', '다녀온 곳 ${done.length}', '목록 고치기', '지도에서 보기', '날짜 없는 곳 ${noDate}곳 보기', "class: 'fold nodate'", '!it.day && !it.seen', '일기 쓰기', '#/diary/new/', '#/map/at/', '#/map/go/', '#/map/day/'].every((t) => planV.includes(t))
      && !['차례 정리', '날짜 채우기', '걷는 차례로', '날짜 미정', "'아직'", "'봤다'", '안 본 곳', 'daychip', "'마크다운'", "'CSV'", "'코드'"].some((t) => planV.includes(t))
      // 회사 카드: 검정 단추는 "길 안내" 하나, 1/5는 날짜 고르기에 없다, 위로 · 아래로 · 대화 · 명함 이벤트 · 로고는 없다
      && (cardFn.match(/class: 'btn( wide)?'/g) || []).length === 1 && cardFn.includes("text: '길 안내'") && cardFn.includes('days.filter((d) => !d.pre)') && cardFn.includes('갈 곳에서 빼기') && cardFn.includes('공식 쪽') && cardFn.includes('자리는 짐작')
      && !["'위로'", "'아래로'", '#/talk/', '명함 이벤트', 'attachImage', 'mapsLink('].some((t) => planV.includes(t))
      // 목록 고치기: 말 바꾸기 다섯, 검정 단추 없음
      && ['날짜 없는 곳을 날마다 나누기', '가까운 곳끼리 줄 세우기', '하루에 볼 곳', '다른 사람에게 보내기', '받은 목록 넣기', 'navigator.share'].every((t) => toolsFn.includes(t)) && !/class: 'btn'/.test(toolsFn.slice(toolsFn.indexOf('const codeInput')))
      && planV.includes("showToast(`${nameOf(id)} 다녀왔어요.`, diaryLink(id), true)") && /setTimeout\(hideToast, 6000\)/.test(planV) && planV.includes("setProperty('--toast-h'")
      && /it\?\.day === 5 \? \{ \.\.\.it, day: 0 \}/.test(storeV)
      && pcardV.includes('Escape') && pcardV.includes("role: 'dialog'") && !/class: 'dock'/.test(planV) && !planV.includes('<select')
      && /rest\[0\] === 'day'/.test(mapV3) && mapV3.includes('dayFocus') && mapV3.includes('function nextOfDay()') && mapV3.includes('곳만 보는 중') && mapV3.includes("text: '모두 보기'") && !mapV3.includes('nextStop(getInterests())'),
      '갈 곳(안 1): 날짜 한 줄에 그 날 남은 곳 수(칩 없음) · 다음에 갈 곳 한 곳 크게 · 그다음 곳들 · 다녀온 곳 접기(다녀옴 칸으로 되돌림) · 날짜 없는 곳 n곳 보기(빈 날은 검정 단추, 아니면 작은 한 줄) · 목록 고치기 · 지도에서 보기 · 회사 카드의 검정 단추는 길 안내 하나 · 1/5에는 회사를 넣지 못한다(카드 · 지도 · 저장 읽기) · "다녀왔다" 뒤 일기 쓰기 띠는 다음 누름까지(뺐다 · 되돌리기는 6초), 띠가 있는 동안 아래 여백 · 지도의 다음 갈 곳은 고른 날의 회사만 · 아래 도크 없음');
    // 다시 짓기 6단계 일기 + 만난 사람: 일기 첫 묶음이 만난 사람(최근 세 명 + 명함 받기), 맨 위 회색 단추 셋 없음, 읽자마자 저장, 일기는 본 것 한 칸이면 된다.
    // 일기 쓰기 줄이기(편의성 점검 6절 3번): 첫 화면은 본 것 + 폰에 남기기, 나머지 칸은 "더 적기"(details) 안에 있다. 다녀옴 띠가 있는 동안 아래 여백을 늘린다.
    {
      // R77(12/6 이재엽 "일기도 간단하게 사진이랑 이게 뭐였는지만"): 쓰는 칸은 사진 + "이게 뭐였나" 둘뿐이고 "더 적기"가 없다.
      // 옛 칸(회사 · 날짜 · 푸는 문제 · 느낀 점 · 누구에게 · 들은 글 · 대화)은 쓰는 화면에 없지만 고칠 때 그대로 남긴다(...keep).
      const formFn = diaryV.slice(diaryV.indexOf('function form('), diaryV.indexOf('// 일기 탭: 맨 위가 "만난 사람"'));
      const css = await readFile(join(dist, 'app.css'), 'utf8');
      const inputs = (formFn.match(/el\('(textarea|select)'|el\('input', \{ type: '(?!file)/g) || []).length;
      check(formFn.includes("class: 'field photo-field'") && formFn.includes("text: '이게 뭐였나'") && inputs === 1 && !formFn.includes("el('details'") && !/field\('(회사|날짜|느낀 점|본 것)'/.test(formFn) && !formFn.includes('누구에게 (여럿 가능)')
        && formFn.includes("const { draft, photo, sent, ...keep } = entry") && formFn.includes("!what.value.trim() && !hasPhoto") && formFn.includes("text: '폰에 남기기'") && diaryV.includes("class: 'note diary-who'")
        && /\.planpage \{ padding-bottom: var\(--toast-h, 0px\); \}/.test(css) && /\.photo-pick \{[^}]*min-height: 168px/.test(css),
        '일기 쓰기(R77): 쓰는 칸은 사진 + "이게 뭐였나" 둘과 "폰에 남기기"뿐이고 "더 적기"가 없다 · 사진만 있어도 글만 있어도 남는다 · 고칠 때 옛 칸(회사 · 날짜 · 푸는 문제 · 느낀 점 · 누구에게 · 들은 글 · 대화)은 그대로 남긴다 · 어느 회사 일기인지 제목 아래 한 줄 · 다녀옴 띠가 있는 동안 아래 여백을 띠 높이만큼 늘린다');
    }
    const peopleV = await readFile(join(dist, 'views/people.js'), 'utf8');
    const peopleUiV = await readFile(join(dist, 'people-ui.js'), 'utf8');
    check(diaryV.includes("class: 'panel met'") && diaryV.includes('slice(0, 3)') && diaryV.includes('#/people/new') && !diaryV.includes("class: 'segs'")
      && diaryV.includes("class: 'dock solo'") && diaryV.includes('사진을 넣거나 한 줄 적어요') && diaryV.includes('diaryDraft.v1') && diaryV.includes('#/listen') && diaryV.includes('#/talk')
      && peopleV.includes("rest[0] === 'new'") && peopleV.includes('result.merged > 0') && peopleV.includes('talkLine(result.person') && peopleUiV.includes("name: 'talk'") && peopleUiV.includes('withTalk(') && peopleUiV.includes('maxlength: NICK_MAX') && peopleUiV.includes('maxlength: NOTE_MAX') && peopleUiV.includes("text: '넘기기'") && /camBtn\.disabled = !can\.ok|disabled: !can\.ok/.test(peopleV) && !peopleV.includes("el('h2', { text: '카메라로 읽기' })")
      && peopleUiV.includes('safeHref') && peopleUiV.includes('removePerson'),
      '일기 + 만난 사람: 일기 첫 묶음이 "만난 사람"(최근 세 명 · 명함 받기 · 전체), 맨 위 회색 단추 셋이 없고, 검정 단추는 "일기 쓰기" 하나 · 명함을 읽으면(또는 붙여 넣으면) 바로 저장하고 같은 사람은 새 줄을 만들지 않는다 · 새 사람은 받자마자 "무슨 대화를 했나" 두 칸(대화 한 줄 · 이름, 넘기기 · 적으면 저장, 고치기와 같은 한도)이 뜬다(R61) · 일기는 사진이나 글 하나면 저장되고 적던 글이 남는다 · 듣기 · 대화는 일기 탭 아래 줄에 있다(R77)');
    // 서비스 워커: 지운 영한 번역 모델이 폰에 남긴 것만 비우고 받아쓰기 모델 파일은 건드리지 않는다.
    const { default: vm } = await import('node:vm');
    const handlers = {};
    const store = new Map([
      ['ces2027-old', new Map()],
      ['ces2027keep-speech-v1', new Map([['https://x/vendor/speech/a.js', 1], ['https://x/vendor/translate/source-tokenizer.json', 1]])],
      ['transformers-cache', new Map([['https://huggingface.co/TigreGotico/opus-mt-en-ko-onnx/resolve/3f/int8/encoder_model.onnx', 1], ['https://huggingface.co/onnx-community/moonshine-tiny-ONNX/resolve/a6/x.onnx', 1]])],
    ]);
    const fakeCaches = { keys: async () => [...store.keys()], has: async (n) => store.has(n), delete: async (n) => store.delete(n), open: async (n) => { if (!store.has(n)) store.set(n, new Map()); return { keys: async () => [...store.get(n).keys()].map((url) => ({ url })), delete: async (r) => store.get(n).delete(r.url), match: async (k) => store.get(n).get(k), put: async (k, v) => { store.get(n).set(k, v); } }; } };
    const ctx = { self: { addEventListener: (k, f) => { handlers[k] = f; }, clients: { claim: async () => {} }, registration: { scope: 'https://x/' }, location: { origin: 'https://x' } }, caches: fakeCaches, Request: class {}, Response: class { constructor(body) { this.body = body; } async text() { return this.body; } }, URL };
    vm.runInNewContext(sw.replace("'__VERSION__'", "'t'"), ctx);
    let pending;
    handlers.activate({ waitUntil: (p) => { pending = p; } });
    await pending;
    check(!store.has('ces2027-old') && !store.get('ces2027keep-speech-v1').has('https://x/vendor/translate/source-tokenizer.json') && store.get('ces2027keep-speech-v1').has('https://x/vendor/speech/a.js') && [...store.get('transformers-cache').keys()].length === 1 && [...store.get('transformers-cache').keys()][0].includes('moonshine') && /translationModel\.v1/.test(app),
      '서비스 워커: 켜질 때 이미 받아 둔 영한 번역 모델과 단어 사전만 폰에서 비우고(받아쓰기 모델 파일은 그대로), 번역 설정 열쇠도 치운다');
    // 쓰는 판(안 8): 새 판은 받아만 두고, "다시 열기"를 누를 때만 쓰는 판을 바꾼다.
    {
      const usedNow = async () => (await store.get('ces2027use')?.get('use')?.text()) || '';
      const offJs0 = await readFile(join(dist, 'offline.js'), 'utf8');
      // 판 이름과 목록을 시험용으로 바꿔 끼운 서비스 워커를 켠다(지은 것에는 이미 진짜 판 이름이 찍혀 있다).
      const swAs = (v) => sw.replace(/const VERSION = [^;\n]+;/, `const VERSION = '${v}';`).replace(/const FILES = \[[^\n]*\];/, 'const FILES = [];');
      const boot = async (v) => { const h = {}; vm.runInNewContext(swAs(v), { ...ctx, self: { ...ctx.self, addEventListener: (k, f) => { h[k] = f; } } }); h.activate({ waitUntil: (p) => { pending = p; } }); await pending; return h; };
      // 처음: 판 t가 켜진다.
      store.delete('ces2027use');
      store.set('ces2027-t', new Map());
      await boot('t');
      const firstUse = await usedNow();
      // 새 서비스 워커(판 n)가 켜진다: 폰은 판 t를 쓰고 있고, 판 n을 다 받아 두었다. 담다 끊긴 빈 껍데기도 하나 있다.
      store.set('ces2027-n', new Map());
      store.set('ces2027-broken', new Map());
      const h2 = await boot('n');
      const kept = store.has('ces2027-t') && store.has('ces2027-n') && !store.has('ces2027-broken') && (await usedNow()) === 'ces2027-t';
      const say = async (what) => { let answer; h2.message({ data: { ces: what }, ports: [{ postMessage: (m) => { answer = m; } }], waitUntil: (p) => { pending = p; } }); await pending; return answer; };
      const before = await say('state');
      const after = await say('use-latest');
      check(firstUse === 'ces2027-t' && kept && before.latest === 'n' && before.using === 't' && after.using === 'n' && (await usedNow()) === 'ces2027-n' && !store.has('ces2027-t') && store.has('ces2027-n')
        && /const cache = await caches\.open\(await inUse\(\)\);/.test(sw) && /await ask\('use-latest'\); await freshen\(\);/.test(offJs0),
        '서비스 워커: 처음 켜지면 그 판을 쓰는 판으로 적고, 새 판이 켜져도 쓰던 판을 그대로 주며(새 판은 받아만 두고 빈 껍데기는 지운다), "다시 열기"를 누를 때만 쓰는 판을 바꾸고 옛 판을 지운다');
      // 새 판 둘이 바로 이어 올라온다: 앞 판(p)이 켜지며 치우는 동안 뒤 판(q)이 들어오고 있다. 뒤 판의 담음은 지우지 않고, 못 치운 것은 뒤 판이 켜질 때 치운다.
      const reg = ctx.self.registration, mineOf = () => [...store.keys()].filter((k) => k.startsWith('ces2027-')).sort().join();
      const seen = [];
      for (const how of ['들어오는 중', '이름을 읽는 사이에', '다 담고 기다리는 중']) {
        store.set('ces2027use', new Map());
        await fakeCaches.open('ces2027use').then((c) => c.put('use', { text: async () => 'ces2027-n' }));
        for (const k of ['ces2027-n', 'ces2027-p', 'ces2027-gone']) store.set(k, new Map());
        const keys = fakeCaches.keys;
        if (how === '들어오는 중') { reg.installing = {}; store.set('ces2027-q', new Map()); }
        if (how === '다 담고 기다리는 중') { reg.waiting = {}; store.set('ces2027-q', new Map()); }
        if (how === '이름을 읽는 사이에') fakeCaches.keys = async () => { reg.installing = {}; store.set('ces2027-q', new Map()); return keys(); };
        await boot('p');
        const held = store.has('ces2027-q') && store.has('ces2027-n');
        fakeCaches.keys = keys;
        reg.installing = reg.waiting = null;
        await boot('q');
        seen.push(`${how} ${held ? '남음' : '지워짐'} → ${mineOf()}`);
      }
      check(seen.every((s) => / 남음 → ces2027-n,ces2027-q$/.test(s)), `서비스 워커: 새 판 둘이 바로 이어 올라와도 앞 판이 뒤 판의 담음을 지우지 않고, 뒤 판이 켜지면 쓰는 판과 뒤 판만 남는다 (${seen.join(' · ')})`);
    }
    // 3단계(11/22): 처음 들어오면 명함. 환영 한 줄 → 한 화면(별명 · 나만 필수) → 만든 명함 → "지도로". 홈 · 설정에서 보여 주기 · 고치기 (R75, 12/5에 진행표 명함으로).
    const cardV = await readFile(join(dist, 'views/card.js'), 'utf8');
    const settingsV = await readFile(join(dist, 'views/settings.js'), 'utf8');
    const cssV = await readFile(join(dist, 'card.css'), 'utf8'); // 명함 만들기의 모양(R75에 app.css에서 옮겼다)
    const required = (cardV.match(/return fail\('[^']*'/g) || []).filter((m) => /별명을 적어요|나를 하나 골라요/.test(m)).length;
    check(/class: 'welcome'/.test(cardV) && cardV.includes('환영해요') && required === 2 && cardV.includes("text: '더 적기 (선택)'") && ["field('한 줄', line)", "linkField('링크드인'", "linkField('깃허브'", "linkField('디스코드'"].every((w) => cardV.includes(w)) && !/\(선택\)', (line|github|discord|linkedin)/.test(cardV) && cardV.includes("href: '#/find', text: '지도로'") && /rest\[0\] === 'edit'/.test(cardV) && !settingsV.includes("'#/card") && html.includes('<a href="#/in" data-tab="card">') && cardV.includes('sizeGroup()') && cardV.includes("text: '명함 고치기', onclick: edit") && cardV.includes("text: '내려받기', onclick: (ev) => openFiles") && /const intro = name === 'card' && !getProfile\(\)/.test(app) && /\.form\.big \.choices \{ grid-template-columns: 1fr 1fr/.test(cssV) && /\.form\.big \.field input \{ font-size: calc\(18px \* var\(--scale\)\)/.test(cssV),
      '처음 들어오면 명함: 환영 한 줄과 한 화면(이름 · 나만 꼭 필요하고 한 줄 · 링크드인 · 깃허브 · 디스코드는 "더 적기 (선택)" 아래), 만든 뒤 "보여 주기"와 "지도로", 아래 탭 "명함"이 명함 화면(보여 주기 · 내려받기 · 명함 고치기)으로 가고 그 아래 글자 크기(설정 탭은 뺐다), 큰 글씨(18px, 글자 크기 단계를 따른다)와 2 × 2 고르기');
    // 링크드인 칸(11/24, R56 안): 주소 전체 · 아이디 둘 다 받고, 적으면 QR이 맨 앞에 서고, 옛 꼴의 명함 · QR · 일기 파일은 그대로 읽힌다.
    {
      const C = await import('../web/cardcode.js');
      const P = await import('../web/people.js');
      const li = 'https://www.linkedin.com/in/jaeyeup-lee';
      const same = ['jaeyeup-lee', '@jaeyeup-lee', 'linkedin.com/in/jaeyeup-lee', 'https://www.linkedin.com/in/jaeyeup-lee/', 'https://kr.linkedin.com/in/jaeyeup-lee?utm_source=share&utm_medium=ios_app', 'https://www.linkedin.com/in/jaeyeup-lee/details/experience/', 'https://www.linkedin.com/mwlite/in/jaeyeup-lee'];
      const ko = 'https://www.linkedin.com/in/%EC%9E%AC%EC%97%BD-%EC%9D%B4-123';
      check(same.every((t) => C.linkedinUrl(t) === li) && C.linkedinUrl('') === '' && C.linkedinUrl('  ') === '' && C.linkedinUrl('재엽-이-123') === ko && C.linkedinUrl(`${ko}/`) === ko,
        `링크드인 칸: 주소 전체(www. · kr. · 뒤에 ?… 가 붙은 것 포함)와 아이디만 적은 것 ${same.length}가지가 같은 프로필 주소가 되고, 비우면 건너뛰고, 한글 아이디는 QR에 담을 수 있는 꼴이 된다`);
      const wrong = ['https://www.linkedin.com/company/acme', 'https://lnkd.in/abc', 'Jaeyeup Lee', 'ab', 'https://linkedin.com.evil.example/in/abc', 'https://evil.example/linkedin.com/in/abc', 'javascript:alert(1)', 'a'.repeat(101), '가'.repeat(21), '%E0%A4%A'];
      const longest = [C.linkedinUrl('a'.repeat(100)), C.linkedinUrl('가'.repeat(20))];
      let qrOk = true;
      try { for (const t of [li, ko, ...longest]) qrCells(t); } catch { qrOk = false; }
      check(wrong.every((t) => C.linkedinUrl(t) === null) && longest.every((t) => t && t.length <= C.LINKEDIN_MAX) && qrOk && cardV.includes("class: 'field-error'") && /\.field-error \{/.test(await readFile(join(dist, 'app.css'), 'utf8')) && /addEventListener\('change', ok\)/.test(cardV),
        `링크드인 칸: 회사 쪽 · 줄인 주소 · 이름 · 남의 사이트 같은 틀린 글 ${wrong.length}가지는 받지 않고 그 칸 아래에 한 줄로 알린다. 받은 주소는 가장 긴 것도 인터넷 없이 QR이 된다`);
      const oldCard = { nick: '물개', tag: 'stu', line: '', github: 'octocat', discord: 'seal.bot' }; // 옛 꼴: 링크드인 칸이 없다
      const newCard = { ...oldCard, linkedin: 'linkedin.com/in/jaeyeup-lee' };
      // 진행표 명함(R75): 적은 것만 연락처가 되고, 주소에 담아 되읽으면 같은 명함이며, 남이 꾸민 것은 걸러진다.
      const Q = await import('../web/qr.js');
      const K = await import('../web/cardkeep.js').catch(() => null);
      const kinds = (p) => C.contacts(C.cleanCard(p)).map((l) => l.kind).join(' ');
      check(kinds(newCard) === 'linkedin github discord' && C.contacts(C.cleanCard(newCard))[0].href === li && kinds(oldCard) === 'github discord' && kinds({ nick: '물개', tag: 'stu' }) === '' && kinds(null) === '' && kinds({ ...oldCard, linkedin: 'https://lnkd.in/abc' }) === 'github discord',
        '명함의 연락처는 적은 것만이다. 옛 꼴의 명함(링크드인 · 걸어온 길 칸이 없다) · 주소가 하나도 없는 명함 · 폰에 남은 틀린 값에도 깨지지 않는다');
      const fullCard = { ...newCard, nameEn: 'Seal Kim', line: '바다와 로봇, 그리고 😀 🦭', lineEn: 'Sea · robots – “and” more', path: Array.from({ length: 6 }, (_, k) => ({ y: String(2020 + k), w: '얼음 배구 대회', r: '총괄', we: 'Ice volleyball', re: 'Lead' })), site: 'octocat.github.io/about', mail: 'seal@example.com', phone: '+82 10-0000-0000', accent: 'coral', lang: 'en' };
      const enc = C.encodeCard(fullCard, Q.versionFor), back = C.decodeCard(enc.code), clean = C.edition(C.cleanCard(fullCard)); // 영어판: 전화가 빠진다
      const noLang = (c) => JSON.stringify({ ...c, path: c.path.map((r) => C.rowText(r, 'en')) });
      const thin = C.encodeCard({ ...fullCard, path: fullCard.path.map(() => ({ y: '2020–22', w: '한국해양로봇연구동아리연합회대표단모임', r: '총괄기획과운영과발표와정리' })), line: '가'.repeat(60), lineEn: 'a'.repeat(70) }, Q.versionFor);
      check(/^\d+$/.test(enc.code) && noLang(back) === noLang(clean) && qrCells(C.cardUrl(enc.code), undefined, 'L').length <= 77 && thin.rows > 0 && thin.rows < 6 && C.decodeCard(thin.code).path.length === thin.rows && C.decodeCard(thin.code).mail === 'seal@example.com',
        `명함 통째 주소: 한글 · 영문 · 그림 글자까지 담아 되읽으면 같은 명함이다(숫자 ${enc.code.length}자). 글이 많으면 걸어온 길의 뒤 줄부터 빼고(${thin.rows}줄) 이름과 연락처는 남는다`);
      // 작은 QR(53칸 안): 걸어온 길은 다 담거나 다 빼고, 그래도 크면 다른 말의 한 줄부터. 이름과 연락처는 늘 있다.
      const small = (p, n) => { const e = C.encodeSmall(p, Q.versionFor, n); return { ...e, cells: qrCells(C.cardUrl(e.code), undefined, 'L').length, card: C.decodeCard(e.code) }; };
      const s53 = small({ ...fullCard, lang: 'ko' }, 53), s69 = small({ ...fullCard, lang: 'ko' }, 69), s49 = small({ ...fullCard, phone: '', lang: 'ko' }, 45), s33 = small(fullCard, 21);
      check(s53.cells <= 53 && s53.rows === 0 && s53.card.line && s53.card.mail && s69.rows === 6 && s69.cells <= 69 && s49.card.lineEn === '' && [s53, s69, s49, s33].every((x) => x.card.nick === '물개' && x.card.linkedin === li && x.card.mail === 'seal@example.com'),
        `명함 뒷면의 작은 QR: 정한 칸 안에서 가장 많이 담고(${s53.cells}칸), 걸어온 길은 다 담거나 다 뺀다. 이름과 연락처는 늘 있다`);
      // 영어판의 전화와 다른 폰으로 옮기기
      const back2 = (p) => C.decodeCard(C.encodeCard(p, Q.versionFor).code), all = C.cleanCard({ ...fullCard, phoneEn: true, path: fullCard.path.map((x) => ({ ...x, r: '가'.repeat(18), w: '나'.repeat(24), we: 'W'.repeat(24), re: 'R'.repeat(18) })) });
      check(back2(fullCard).phone === '' && back2({ ...fullCard, lang: 'ko' }).phone === fullCard.phone && back2({ ...fullCard, phoneEn: true }).phone === '' && !/TEL/.test(C.vcard(C.cleanCard(fullCard))) && !/TEL/.test(C.vcard(all)) && /TEL/.test(C.vcard({ ...all, lang: 'ko' })) && C.edition({ ...all, lang: 'en' }).phone === '' && C.contacts(C.cleanCard({ ...fullCard, lang: 'ko' }), 'en', 'ko').some((x) => x.kind === 'phone')
        && JSON.stringify(C.decodeCard(C.codeIn(`내 명함 ${C.moveUrl(all)}\n`))) === JSON.stringify(all) && C.decodeCard(C.codeIn(C.moveUrl(fullCard))).phone === fullCard.phone,
        `전화는 한국어판에만: 영어판의 QR · 링크 · 연락처 파일에는 전화가 없다(예전에 "영어판에도 넣기"를 켠 명함도 없다). 옮기는 링크에는 전화와 두 말이 다 들어 있다(칸을 채운 것 ${C.moveUrl(all).length}자)`);
      const twist = (at) => enc.code.slice(0, at) + ((Number(enc.code[at]) + 1) % 10) + enc.code.slice(at + 1);
      const noise = Array.from({ length: 400 }, (_, k) => String((k * 7919 + 13) ** 3).padStart(17, '3').repeat(3 + (k % 9)));
      check([0, 30, 99, 200, enc.code.length - 1].every((k) => C.decodeCard(twist(k)) === null) && [enc.code.slice(0, -1), enc.code.slice(17), '', '123', '<img src=x>', '1'.repeat(100000), null, 7].every((t) => C.decodeCard(t) === null) && noise.every((t) => { const c = C.decodeCard(t); return c === null || c.nick.length <= 40; }),
        '명함 주소가 한 자리라도 바뀌었거나 잘렸거나 아주 길거나 숫자가 아니면 읽지 않는다(제멋대로 지은 숫자 400가지에도 멈추지 않는다)');
      const evil = C.cleanCard({ nick: 'a‮b\u0000c​', path: [{ w: 'x'.repeat(999) }, 5, null], site: 'javascript:alert(1)', mail: 'a@b.co?bcc=x@y.zz', phone: '1;2', discord: 'https://discord.gg.evil.example/a', github: 'https://github.com/a/b', linkedin: 'https://linkedin.com.evil.example/in/abc', accent: 'url(x)', lang: 'zz', tag: 'admin' });
      check(evil.nick === 'a b c' && evil.path.length === 1 && evil.path[0].w.length === C.MAX.w && ['site', 'mail', 'phone', 'discord', 'github', 'linkedin', 'tag'].every((k) => evil[k] === '') && evil.accent === 'sun' && evil.lang === 'ko' && ['https://user:pw@a.example', 'http://a.example', 'https://a.example:8080', '127.0.0.1', 'localhost', 'data:text/html,x'].every((t) => C.siteUrl(t) === null) && C.siteUrl('octocat.github.io/') === 'https://octocat.github.io',
        '남이 꾸민 명함: 안 보이는 글자를 빼고, 길이를 자르고, 정해 둔 꼴이 아닌 주소 · 메일 · 전화는 버린다');
      const v = C.vcard(C.cleanCard({ ...fullCard, line: '쉼표, 세미콜론; 역사선\\ 끝', nick: '김;물개', lang: 'ko' }), enc.code), flat = v.replace(/\r\n /g, '');
      check(v.split('\r\n').every((l) => Buffer.byteLength(l) <= 75) && flat.includes('NOTE:쉼표\\, 세미콜론\\; 역사선\\\\ 끝\\n') && flat.includes('\r\nN:;김\\;물개;;;\r\nFN:김\\;물개 (') && flat.includes('TEL;TYPE=CELL:+821000000000') && flat.includes(`URL;TYPE=Card:${C.OFFICIAL}#card=${enc.code}`) && !/\n(?![A-Z ]|$)/.test(v.replace(/\r/g, '')),
        '연락처 파일(vCard): 한글 · 쉼표 · 쌍반점 · 역사선 · 줄바꿈이 깨지지 않고 줄마다 75바이트 안이다');
      const man = C.personOf(back, enc.code), made = P.makePerson(man), merged = P.upsert([P.makePerson({ id: 'p1', nick: '내가 적은 이름', links: [P.parseScan(li, 'auto').link] })], { ...man, nick: '내가 적은 이름' });
      check(K && made.links.map((l) => l.kind).join(' ') === 'linkedin github discord web card' && P.cardHref(made.links.at(-1)) === `#card=${enc.code}` && merged.list.length === 1 && merged.person.nick === '내가 적은 이름' && P.cardHref({ kind: 'card', url: 'javascript:alert(1)#card=1x' }) === '' && C.codeIn(`받은 주소 ${C.cardUrl(enc.code)} `) === enc.code,
        '만난 사람: 통째로 받은 명함은 이름 · 연락처 · 명함이 함께 남고, 전에 링크드인만 받은 같은 사람과 한 사람으로 합쳐진다');
      check(C.cardBase({ hostname: 'gamercross.github.io', origin: 'https://gamercross.github.io', pathname: '/ces-2027/' }) === C.OFFICIAL && C.cardBase({ hostname: '127.0.0.1', origin: 'x', pathname: '/' }) === C.OFFICIAL && C.cardBase({ hostname: '192.168.0.7', origin: 'http://192.168.0.7:47580', pathname: '/index.html' }) === 'http://192.168.0.7:47580/' && C.cardBase({ hostname: '10.evil.example', origin: 'x', pathname: '/' }) === C.OFFICIAL,
        'QR의 주소는 늘 공개 주소이고, 같은 와이파이에서 시험할 때만 그 주소다');
      const appJs = await readFile(join(dist, 'app.js'), 'utf8'), cardCssText = await readFile(join(dist, 'card.css'), 'utf8');
      const cardFiles = await Promise.all(['cardcode.js', 'cardface.js', 'cardfile.js', 'cardstage.js', 'cardkeep.js', 'views/card.js', 'views/got.js'].map((n) => readFile(join(dist, n), 'utf8')));
      check(cardFiles.every((t) => !/innerHTML|insertAdjacentHTML|outerHTML|document\.write|fetch\(|XMLHttpRequest|sendBeacon|(?<!["'])\beval\(/.test(t)) && !/#[0-9a-fA-F]{6}\b|gradient\(|box-shadow/.test(cardCssText) && cardFiles.every((t) => !/#[0-9a-fA-F]{6}\b/.test(t)),
        '명함 코드: 글은 글자로만 넣고(innerHTML 없음) 어디로도 보내지 않으며, 색은 tokens.css에서만 온다');
      check(!/modulepreload" href="(card|views\/card|views\/got|qr)/.test(await readFile(join(dist, 'index.html'), 'utf8')) && !/from '\.\/(card|qr)/.test(appJs) && !/card\.css/.test(await readFile(join(dist, 'index.html'), 'utf8')) && !/from '\.\.?\/card/.test(await readFile(join(dist, 'views/home.js'), 'utf8')) && /name === 'got' && !getProfile\(\)\) return;[^\n]*\n\s*startOffline/.test(appJs),
        '명함 화면의 코드와 모양은 명함을 열 때만 받는다(첫 화면은 그대로). 앱 없이 명함만 보러 온 폰에는 앱을 담지 않는다');
      const got = P.parseScan(li, 'auto'), pasted = P.parseScan('linkedin.com/in/jaeyeup-lee'), gotKo = P.parseScan(ko, 'auto');
      check(got.ok && got.link.kind === 'linkedin' && got.link.url === li && pasted.ok && pasted.link.key === got.link.key && gotKo.ok && gotKo.link.kind === 'linkedin' && P.kindKo(got.link.kind) === '링크드인'
        && P.parseScan(QR[0][0], 'auto').link?.kind === 'github' && P.parseScan(QR[1][0], 'auto').link?.kind === 'discord' && P.safeHref(li) === li,
        '명함을 받는 쪽: 링크드인 QR과 붙여 넣은 링크드인 주소가 같은 사람(링크드인)으로 읽히고, 옛 QR(깃허브 주소 · 디스코드 아이디)도 전과 같이 읽힌다');
      const when = new Date('2027-01-07T03:00:00Z');
      const outNew = JSON.stringify(diary.bundle(wrote, newCard, when)), outOld = JSON.stringify(diary.bundle(wrote, oldCard, when));
      check(outNew === outOld && !/linkedin|jaeyeup-lee/.test(outNew + diary.asText(wrote, newCard, () => '') + diary.fileName(newCard)) && diary.bundle(wrote, newCard, when).v === 1,
        '일기 파일 · 내보내기: 링크드인을 적은 명함으로 내보내도 옛 명함과 글자 하나 다르지 않다(판 1 그대로, 명함에서는 별명과 태그만 간다)');
    }
    // 4단계(11/22): 지도 자세히. 확대 단계 셋 · 글자 13px · 겹치면 숨김 · 홀마다 나눠 받기 · 손짓 · 카드.
    {
      const mm = await import('../web/mapmath.js');
      const ratio = 1.5;
      const box = [0, 0, 400, 100];
      const fit = mm.fitBox(box, ratio);
      const z = mm.zoomBox([0, 0, 360, 540], 0.5, 90, 135);
      const tiny = mm.zoomBox([0, 0, 100, 150], 0.1, 50, 75);
      const huge = mm.zoomBox([0, 0, 3000, 4500], 5, 0, 0);
      const vf = mm.viewFor([100, 100, 300, 160], 360, 600, { top: 120, bottom: 300 });
      check(mm.levelOf(3000) === 'campus' && mm.levelOf(1300) === 'campus' && mm.levelOf(900) === 'hall' && mm.levelOf(329) === 'booth' && mm.levelOf(400) === 'hall' && mm.levelOf(100) === 'booth' && mm.MIN_FONT === 13, '확대 단계 셋: 칸 너비 1300 이상은 캠퍼스, 520 ~ 1300은 홀, 520 아래는 부스이고 글자는 13px 아래로 줄지 않는다');
      check(Math.abs((fit[3] - fit[1]) / (fit[2] - fit[0]) - ratio) < 1e-9 && fit[0] <= 0 && fit[2] >= 400 && fit[1] <= 0 && fit[3] >= 100, '보는 칸 맞추기: 상자가 다 보이고 화면 비율과 같다');
      check(Math.abs(z[0] - 45) < 1e-9 && Math.abs(z[2] - 225) < 1e-9 && Math.abs(z[1] - 67.5) < 1e-9 && mm.widthOf(tiny) >= mm.MIN_W - 1e-9 && mm.widthOf(huge) <= mm.MAX_W + 1e-9, '확대 · 축소는 누른 점을 그대로 두고, 너비는 한계(90 ~ 3800) 안이다');
      const sx = (x) => (x - vf[0]) / ((vf[2] - vf[0]) / 360);
      const sy = (z2) => (z2 - vf[1]) / ((vf[2] - vf[0]) / 360);
      check(sx(100) >= 11.9 && sx(300) <= 348.1 && sy(100) >= 119.9 && sy(160) <= 300.1, '찾기 칸(위)과 카드(아래)를 피해 보이는 칸 가운데에 놓는다');
      const cands = [
        { id: 'a', x: 100, y: 100, text: '노스 홀', size: 13, prio: 60, anchor: 'middle' },
        { id: 'b', x: 105, y: 102, text: '센트럴 홀', size: 13, prio: 50, anchor: 'middle' },
        { id: 'c', x: 200, y: 200, text: '11735 Union bio', alts: ['11735 Uni', '11735'], size: 13, prio: 30, anchor: 'start', dx: 9 },
        { id: 'd', x: 205, y: 203, text: '11736 Other', alts: ['11736 Oth'], size: 13, prio: 20, anchor: 'start', dx: 9 },
        { id: 'e', x: 355, y: 300, text: '밖으로 나감', size: 13, prio: 99, anchor: 'start' },
      ];
      const placed = mm.layoutLabels(cands, { width: 360, height: 600 });
      let over = 0;
      for (let i2 = 0; i2 < placed.length; i2++) for (let j = i2 + 1; j < placed.length; j++) { const a = placed[i2].rect, b = placed[j].rect; if (a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]) over++; }
      check(placed.some((p) => p.id === 'a') && !placed.some((p) => p.id === 'b') && !placed.some((p) => p.id === 'e') && over === 0 && placed.every((p) => p.size >= 13) && placed.find((p) => p.id === 'c')?.text === '11735 Union bio', '글자 놓기: 중요한 것부터 놓고 겹치거나 화면 밖으로 나가는 것은 숨기며 글자는 13px 이상이다');
      const crowded = mm.layoutLabels([{ id: 'x', x: 50, y: 50, text: '11735 Union bio', alts: ['11735 U', '11735'], size: 13, prio: 90, anchor: 'start' }, { id: 'y', x: 50, y: 52, text: '높은 것', size: 13, prio: 99, anchor: 'start' }], { width: 360, height: 600 });
      check(crowded.length === 1 && crowded[0].id === 'y', '좁은 곳에서는 높은 순위 하나만 남고 나머지는 숨는다');
      // 3D 지도(11/24): 차례 선 · 다음 곳 이름 · 누른 곳 = 열리는 카드. 글자 놓기의 막힌 칸 · 왼쪽 놓기, 누른 곳 고르기, 보이는 칸에 맞추기.
      {
        const name = { id: 'n', x: 100, y: 100, text: '3M', size: 13, prio: 95, anchor: 'start', dx: 19 };
        const stuck = mm.layoutLabels([name], { width: 360, height: 300 }, { blocked: [[110, 90, 200, 110]] });
        const left = mm.layoutLabels([{ ...name, flip: true }], { width: 360, height: 300 }, { blocked: [[110, 90, 200, 110]] });
        check(stuck.length === 0 && left.length === 1 && left[0].side === 'left' && left[0].rect[2] <= 100 && mm.layoutLabels([{ ...name, flip: true }], { width: 360, height: 300 })[0].side === undefined,
          '글자 놓기: 막힌 칸(갈 곳 번호 · 화면 단추)은 피하고, 오른쪽에 못 놓는 갈 곳 이름은 왼쪽에 놓는다');
        const m3 = await import('../web/map3d.js');
        const sq = (x, y, r) => [[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r]];
        const hits = {
          far: true,
          pins: [{ id: 'p1', sx: 100, sy: 100, r: 11 }, { id: 'p2', sx: 104, sy: 100, r: 13 }, { id: 'p3', sx: 300, sy: 70, r: 11 }],
          booths: [{ key: 'N|1', sx: 200, sy: 200 }, { key: 'N|2', sx: 210, sy: 200 }],
          shapes: [{ p: { k: 'HALL' }, polys: [sq(200, 200, 60)] }],
          campuses: [{ c: { k: 'lvcc' }, poly: sq(200, 200, 150) }, { c: { k: 'ven' }, poly: sq(600, 200, 100) }],
        };
        const at = (x, y, h = hits) => m3.pickAt(x, y, h);
        check(at(102, 100)?.id === 'p2' && at(315, 70)?.id === 'p3' && at(325, 70)?.kind !== 'pin' && at(201, 200)?.key === 'N|1' && at(205, 200) === null,
          '3D 누름: 갈 곳 번호 · 부스 점은 손가락에 가장 가까운 것(겹친 번호는 위의 것)이고, 두 점 한가운데처럼 애매하면 아무것도 고르지 않는다');
        check(at(230, 240)?.kind === 'place' && at(230, 240).p.k === 'HALL' && at(320, 320)?.kind === 'campus' && at(320, 320).c.k === 'lvcc' && at(600, 200)?.c.k === 'ven',
          '3D 누름: 홀 지붕은 그 홀, 홀에서 떨어진 캠퍼스 바닥은 그 캠퍼스다');
        check(at(265, 240) === null && at(320, 320, { ...hits, far: false }) === null && at(900, 900) === null && at(230, 240, { ...hits, far: false })?.kind === 'place',
          '3D 누름: 홀 테두리 바로 밖 · 가까이 볼 때의 바닥 · 빈 곳은 아무것도 열지 않는다(다른 캠퍼스 카드가 뜨지 않는다)');
        const flat = { yaw: 0, pitch: Math.PI / 2 };
        const plain = m3.spanFor([0, 0, 400, 200], 360, 544, flat);
        const tight = m3.spanFor([0, 0, 400, 200], 360, 544, { ...flat, top: 184, bottom: 154, right: 62 });
        const turned = m3.spanFor([0, 0, 400, 200], 360, 544, { yaw: -0.5, pitch: 0.95, top: 184, bottom: 154, right: 62 });
        // 맞춘 span에서 상자의 네 귀가 보이는 칸(360 - 62 - 양옆 16, 544 - 184 - 154) 안에 든다
        const fitsIn = (span, cam) => { const k = 360 / span; return [[200, 100], [200, -100], [-200, 100], [-200, -100]].every(([dx, dz]) => Math.abs(dx * Math.cos(cam.yaw) - dz * Math.sin(cam.yaw)) * k <= (360 - 62 - 32) / 2 + 1e-6 && Math.abs((dx * Math.sin(cam.yaw) + dz * Math.cos(cam.yaw)) * Math.sin(cam.pitch)) * k <= (544 - 184 - 154) / 2 + 1e-6); };
        check(Math.abs(plain - 360 / (328 / 400)) < 1e-6 && tight > plain && fitsIn(tight, flat) && fitsIn(turned, { yaw: -0.5, pitch: 0.95 }) && m3.spanFor([0, 0, 1, 1], 360, 544, flat) === 150 && m3.spanFor([0, 0, 90000, 90000], 360, 544, flat) === 7000,
          '3D 보기: 위 찾기 칸 · 아래 띠 · 오른쪽 단추를 뺀 보이는 칸에 상자가 다 들어오게 맞추고(돌려 놓아도), 한계(150 ~ 7000) 안이다');
        const m3Src = await readFile(join(dist, 'map3d.js'), 'utf8');
        const mapSrc3 = await readFile(join(dist, 'views/map.js'), 'utf8');
        // R77: 길의 굵기 셈(routepath.js)을 2D와 3D가 같이 쓴다. 길 안내 선은 흰 테 + 색 줄(way3)로 넘긴다.
        const rp = await import('../web/routepath.js');
        const grid = rp.roadGraph({ roads: [[3, null, [0, 0, 100, 0]], [3, null, [50, -50, 50, 50]], [3, null, [100, 0, 100, 80]]], corridors: [] });
        const way = rp.roadPath(grid, [0, 5], [100, 85]);
        const far = rp.roadPath(grid, [0, 5], [900, 900]);
        check(/^import [^;]*from '\.\/(tokens|mapmath|hallgroups|mapfeel|routepath|floors|planmarks|ways)\.js';$/gm.test(m3Src) && (m3Src.match(/^import /gm) || []).length === 8 && !/https?:\/\//.test(m3Src) && mapSrc3.includes('three.set(') && mapSrc3.includes('over.routes = lines') && mapSrc3.includes('const drawWay = (list, full = 1)') && m3Src.includes('routeWidth(1 / k)')
          && rp.routeWidth(12) === 2 && rp.routeWidth(6) === 2 && rp.routeWidth(0.5) === 4.5 && rp.routeWidth(0.1) === 4.5 && rp.routeWidth(2) > 2 && rp.routeWidth(2) < rp.routeWidth(1) && rp.ROUTE_CASE === 2
          && grid.xs.length === 6 && !!way && Math.abs(way.roadMeters - 180) < 1 && way.road.length === 4 && far === null && rp.roadPath(null, [0, 0], [1, 1]) === null,
          '3D 지도는 바깥 엔진 없이 이미 받은 조각 여덟(색 · 지도 셈 · 홀 이름 · 2D와 같이 쓰는 손짓 · 길 셈 — R77에 더함 · 층 나누기 · 장소 표시 · 지하/고가 줄 꼴)만 쓰고, 2D가 그리는 차례 선 · 길 안내 선을 그대로 넘겨받아 그린다 · 길의 굵기는 멀리 2px → 가까이 4.5px + 흰 테 2px(2D · 3D 같은 셈) · 길 그물은 엇갈리는 곳에서 이어지고 가장 짧은 길을 찾으며, 길이 없으면 null(곧은 점선으로)');
      }
      // 길 안내의 셈 (web/nav.js)
      const nv = await import('../web/nav.js');
      const lvcc = { k: 'lvcc', toWorld: { scale: 1 }, geo: { lat: 36.1313, lng: -115.1525 } };
      const ven = { k: 'ven', toWorld: { scale: 0.5 }, geo: { lat: 36.1216, lng: -115.1658 } };
      const near = nv.estimate([0, 0], [300, -300], { campusFrom: lvcc, campusTo: lvcc });
      const scaled = nv.estimate([0, 0], [100, 0], { campusFrom: ven, campusTo: ven });
      // 좌표가 실제 미터라 다른 캠퍼스도 두 점 사이 거리다. 캠퍼스 사이 한 줄(R57)은 두 캠퍼스 가운데(geo)의 실제 거리.
      const far = nv.estimate([0, 0], [-1200, 1100], { campusFrom: lvcc, campusTo: { ...ven, toWorld: { scale: 1 } } });
      const hopMin = Math.round((nv.geoMeters(lvcc.geo.lat, lvcc.geo.lng, ven.geo.lat, ven.geo.lng) * 1.25) / 70);
      const here = nv.estimate([0, 0], [10, 10], { campusFrom: lvcc, campusTo: lvcc });
      const coarse = nv.estimate([0, 0], [10, 10], { campusFrom: lvcc, campusTo: lvcc, coarse: true });
      check(nv.bearingWord(10, -10) === '북동쪽' && nv.bearingWord(0, 50) === '남쪽' && nv.bearingWord(-30, 0) === '서쪽' && nv.fmtDistance(42) === '40m' && nv.fmtDistance(433) === '450m' && nv.fmtDistance(1530) === '1.5km'
        && near.sameCampus && Math.abs(near.meters - 530.33) < 0.5 && near.minutes === 8 && near.word === '북동쪽' && Math.abs(scaled.meters - 250) < 0.01 && !far.sameCampus && Math.abs(far.meters - Math.hypot(1200, 1100) * 1.25) < 0.5 && here.arrived && !coarse.arrived,
      '길 안내 셈: 방향(북동쪽 · 남쪽 …) · 거리(40m · 450m · 1.5km) · 걷는 시간(분당 70m) · 줄여 그린 캠퍼스는 그만큼 더 멀다 · 좌표가 실제 미터라 다른 캠퍼스도 두 점 사이 거리 · 30m 안이면 도착이고 GPS가 캠퍼스까지만 맞았으면 도착으로 치지 않는다');
      // 갈 곳 탭의 캠퍼스 사이 한 줄 (R57): 길 안내 띠와 같은 분, 같은 캠퍼스이거나 캠퍼스를 모르면 없다
      const planHop = await readFile(join(dist, 'views/plan.js'), 'utf8');
      check(nv.campusHop(lvcc, ven) === hopMin && nv.campusHop(ven, lvcc) === hopMin && nv.campusHop(lvcc, lvcc) === null && nv.campusHop(null, ven) === null && nv.campusHop(lvcc, { k: 'x' }) === null
        && planHop.includes("import { campusHop, hopSlot } from '../nav.js';") && planHop.includes('까지 걸어서 약 ${min}분 또는 셔틀') && (planHop.match(/class: 'hop'/g) || []).length === 2 && planHop.includes("const hopOf = d.key ? hopText : () => '';"),
      '갈 곳: 캠퍼스가 바뀌는 자리(다음에 갈 곳 카드 · 줄 사이)에만 "걸어서 약 n분 또는 셔틀" 한 줄. 분은 두 캠퍼스 가운데의 실제 거리를 길 안내 띠와 같은 셈(1.25배 · 분당 70m)으로 센 것이고, 같은 캠퍼스 안 · 캠퍼스를 모르는 곳 · 날짜 없는 곳에는 없다');
      // 때 어림에 더하는 이동 시간 (R58): 같은 어림을 5분 단위로 올린 것. 갈 곳 탭이 때 · 하루에 볼 수 있는 수 · 날마다 나누기에 같이 쓴다
      const slot = nv.hopSlot(lvcc, ven);
      check(slot % 5 === 0 && slot >= hopMin && slot - hopMin < 5 && nv.hopSlot(ven, lvcc) === slot && nv.hopSlot(lvcc, lvcc) === 0 && nv.hopSlot(null, ven) === 0 && nv.hopSlot(lvcc, { k: 'x' }) === 0
        && planHop.includes('timeline(items.length, hours, evs, pace, travelOf(items))') && (planHop.match(/travelByDay\(/g) || []).length === 3,
      '갈 곳: 때 어림이 캠퍼스 사이 이동 시간을 셈한다(R58). 분은 한 줄의 어림을 5분 단위로 올린 것이고, 같은 캠퍼스 · 캠퍼스를 모르는 곳은 0이다. 때 · 하루에 볼 수 있는 수 · 날마다 나누기가 같은 셈을 쓴다');
      // 홀마다 나눈 자료
      const idx = await json('data/halls/index.json').catch(() => null);
      if (idx && (await exists('data/exhibitors.json'))) {
        const full = await json('data/exhibitors.json');
        const bad = [];
        const { splitBooth } = await import('../web/route.js');
        const idsAt = new Map();
        for (const [k, n] of Object.entries(idx.halls)) {
          const doc = await json(`data/halls/${k}.json`);
          if (doc.ex.length !== n || doc.hall !== k || !doc.cats || !doc.catsKo || !doc.countries || !doc.link) bad.push(k);
          for (const r of doc.ex) { if (!r[7].some((b) => splitBooth(b).place === k)) bad.push(`${k}:${r[0]}`); idsAt.set(r[0], (idsAt.get(r[0]) || 0) + 1); }
        }
        const missing = full.ex.filter((r) => r[7].length && !idsAt.has(r[0]) && r[7].some((b) => /^[A-Za-z0-9_]+$/.test(b.slice(b.lastIndexOf('@') + 1)))).length;
        const sizes = await Promise.all(Object.keys(idx.halls).map(async (k) => (await readFile(join(dist, `data/halls/${k}.json`))).length));
        const biggest = Math.max(...sizes);
        const fullSize = (await readFile(join(dist, 'data/exhibitors.json'))).length;
        check(bad.length === 0 && missing === 0 && biggest < fullSize * 0.4 && swFiles.includes('data/halls/index.json') && (await readFile(new URL('../.github/workflows/pages.yml', import.meta.url), 'utf8')).includes('scripts/split-halls.mjs dist'), `전시사 자료는 홀 ${Object.keys(idx.halls).length}곳으로 나뉜다: 홀 자료마다 그 홀에 부스가 있는 회사만(${bad.length ? bad.slice(0, 3).join(' ') : '어긋남 없음'}), 빠진 회사 ${missing}곳, 가장 큰 홀 ${(biggest / 1024).toFixed(0)} KB(전체 ${(fullSize / 1024).toFixed(0)} KB), 오프라인에도 담긴다`);
      } else {
        lines.push('주의 | 전시사 자료가 없어 홀 나누기는 보지 않았다');
      }
      // 지도 코드: 첫 열기에 전시사 자료를 받지 않고, 손짓 · 카드 · 칩 · 3D를 갖췄는지
      const mapSrc = await readFile(join(dist, 'views/map.js'), 'utf8');
      const gestSrc = await readFile(join(dist, 'mapfeel.js'), 'utf8'); // R74: 손짓은 2D · 3D가 같이 쓰는 모듈로 옮겼다(전: mapgesture.js)
      const sheetSrc = await readFile(join(dist, 'mapsheet.js'), 'utf8');
      const appJs2 = await readFile(join(dist, 'app.js'), 'utf8');
      const hallSrc = await readFile(join(dist, 'hallgroups.js'), 'utf8');
      const htmlNow = await readFile(join(dist, 'index.html'), 'utf8');
      check((mapSrc.match(/getExhibitors\(/g) || []).length === 1 && !/getExhibitors\(/.test(appJs2) && !/^import .*map3d/m.test(mapSrc) && mapSrc.includes("import('../map3d.js')") && mapSrc.includes('HALL_GROUPS') && ['웨스트', '센트럴', '노스', '사우스', '베네시안'].every((w) => hallSrc.includes(w)) && /ensureHall\(/.test(mapSrc) && !htmlNow.includes('map3d'),
        '지도 첫 열기: 전시사 전체 자료는 찾기 · 3D 단추 · 관심 회사가 있을 때만 받고(홀로 가까이 가면 그 홀 것만), 3D 조각은 첫 화면이 아니라 지도 화면에서 불러오며(R82: 지도는 3D로 먼저 열린다), 홀 바로 가기 칩이 있다');
      // 실제 좌표(R66): 장소 · 오픈스트리트맵 손질본이 같은 자(geoRef)를 쓰고, 홀 윤곽이 손질본과 같고, 출처 한 줄이 지도 · 설정에 있다
      {
        const pl0 = await json('data/places.json');
        const osm = await json('data/osm-map.json').catch(() => null);
        const geoSrc = await readFile(join(dist, 'geo.js'), 'utf8');
        const setSrc = await readFile(join(dist, 'views/settings.js'), 'utf8');
        const appSrc = await readFile(join(dist, 'app.js'), 'utf8');
        const mapSrcR = await readFile(join(dist, 'views/map.js'), 'utf8');
        const same = osm && ['lat', 'lng', 'mx', 'mz'].every((k) => osm.geoRef[k] === pl0.geoRef[k]);
        const flat = (p) => p.flat().join(',');
        const west = osm?.buildings.find((b) => b[0] === 19515850);
        const halls = pl0.places.filter((p) => p.kind === 'hall');
        const geoMod = await import('../web/geo.js');
        const lv = pl0.campuses.find((c) => c.k === 'lvcc');
        const back = geoMod.xzOf(pl0, lv.geo.lat, lv.geo.lng), ll = geoMod.latLngOf(pl0, ...back);
        const kb = (await readFile(join(dist, 'data/osm-map.json'))).length / 1024;
        check(same && west && flat(pl0.places.find((p) => p.k === 'LVCC_W').poly) === west[4].join(',') && osm.credit === '© OpenStreetMap 기여자' && /ODbL/.test(osm.license) && osm.fetchedAt && osm.buildings.length > 200 && osm.roads.length > 300
          && pl0.campuses.every((c) => c.toWorld.scale === 1 && c.toWorld.offset.every((v) => v === 0)) && halls.every((h) => h.reg && h.reg[2] - h.reg[0] > 40)
          && Math.abs(ll.lat - lv.geo.lat) < 1e-9 && Math.abs(ll.lng - lv.geo.lng) < 1e-9 && geoSrc.includes('export function xzOf')
          && swFiles.includes('data/osm-map.json') && !/osm-map/.test(appSrc) && mapSrcR.includes('getOsm()') && mapSrcR.includes("'© OpenStreetMap 기여자'") && setSrc.includes('© OpenStreetMap 기여자 (ODbL)')
          && pl0.sources.some((x) => /openstreetmap\.org\/copyright/.test(x.url)) && (await readFile(new URL('../.github/workflows/pages.yml', import.meta.url), 'utf8')).includes('data/osm-map.json'),
        `실제 좌표: 장소와 오픈스트리트맵 손질본(${osm?.buildings.length}채 · 길 ${osm?.roads.length}줄 · ${kb.toFixed(0)} KB)이 같은 자(geoRef)를 쓰고, 웨스트 홀 윤곽이 손질본과 같고, 손질본은 지도를 열 때만 받으며 인터넷 없이 담기고, "© OpenStreetMap 기여자"가 지도 · 설정 · 출처에 있다`);
      }
      const pl = await json('data/places.json');
      const mf = await import('../web/mapfind.js');
      const named = new Set(pl.roads.filter((r) => r.name).map((r) => r.name));
      check(['라스베이거스 대로', '패러다이스 길', '데저트 인 길', '컨벤션 센터 길', '시에라 비스타 길', '엘비스 프레슬리 길', '노스 길', '조 브라운 길', '샌즈 길'].every((n) => named.has(n)) && [...named].every((n) => !/[A-Za-z]/.test(n)) && mapSrc.includes('roadLabels') && mapSrc.includes('boothRange(')
        && mf.hallOfNumber('14731', pl.boothRules.numbers)?.place === 'LVCC_N' && mf.hallOfNumber('30001', pl.boothRules.numbers)?.place === 'LVCC_S1' && mf.hallOfNumber('5000A', pl.boothRules.numbers)?.place === 'LVCC_W' && mf.hallOfNumber('2999', pl.boothRules.numbers) === null && mf.hallOfNumber('삼성', pl.boothRules.numbers) === null,
      'LVCC · 베네시안의 큰길 아홉이 우리 말 이름으로(실제 모양은 오픈스트리트맵) 지도에 글자로 나오고, 홀 카드에 부스 번호 범위가 있으며, 회사 자료에 없는 부스 번호도 번호 범위로 어느 홀인지 알려 준다');
      // 정식 배치도 자동 반영의 셈 (scripts/floorplan-lib.mjs · check-floorplan.mjs · import-booth-spots.mjs)
      const fp = await import('../scripts/floorplan-lib.mjs');
      const place = { k: 'T', poly: [[100, 200], [300, 200], [300, 260], [100, 260]] };
      const got = fp.convert({ plan: { bbox: [0, 0, 1000, 300] }, booths: { A1: [0, 0], A2: [1000, 300], A3: [500, 150], B1: [2000, 150], bad: ['x', 1] } }, place);
      const swapped = fp.convert({ booths: { A1: [0, 0], A2: [300, 1000] } }, place, { swap: true });
      const sized = fp.convert({ plan: { bbox: [0, 0, 1000, 300] }, booths: { A1: [500, 150, 50, 30], A2: [100, 100, 0, 5] } }, place);
      const merged = fp.merge({ about: 'x', edition: null, source: null, places: { OLD: { 1: [1, 2] }, T: { A1: [9, 9], Z: [5, 5] } } }, 'T', { A1: [1, 1] }, { edition: '2026-12-01', source: 'u' });
      const cov = fp.coverage(['A1', 'A2', 'A2', 'A9'], { A1: [1, 1], A2: [2, 2] });
      const text = '{ "k": "T", "c": "x", "boothSpots": "guess", "maps": {} },\n{ "k": "U", "boothSpots": "guess" }';
      const marked = fp.markOfficial(text, 'T');
      check(fp.parseValidHalls('var validHalls = [];') !== null && fp.parseValidHalls('validHalls = []').length === 0 && fp.parseValidHalls("validHalls = ['a', 'b']").join() === 'a,b' && fp.parseValidHalls('<p>없음</p>') === null && !fp.isOpen([]) && fp.isOpen(['LVCC_N']) && !fp.isOpen(null)
        && got.spots.A1.join() === '100,200' && got.spots.A2.join() === '300,260' && got.spots.A3.join() === '200,230' && got.outside.join() === 'B1' && !('bad' in got.spots) && swapped.spots.A2.join() === '300,260' && merged.places.OLD[1].join() === '1,2' && merged.places.T.A1.join() === '1,1' && merged.places.T.Z.join() === '5,5' && merged.edition === '2026-12-01'
        && cov.total === 3 && cov.have === 2 && cov.missing.join() === 'A9' && marked.includes('"boothSpots": "official"') && marked.split('official').length === 2 && fp.markOfficial(text, 'Q') === null,
      '정식 배치도 자동 반영의 셈: validHalls 읽기 · 배치도 좌표를 장소 상자에 맞춰 옮기기(방향 바꿈 포함) · 벗어난 것 거르기 · booth-spots.json에 합치기 · 모자라는 부스 세기 · 한 장소만 official로 바꾸기');
      check(sized.spots.A1.join() === '200,230,10,6' && !('A2' in sized.spots), '정식 배치도의 부스 네모 크기([x, y, 너비, 높이])도 같은 배율로 미터로 옮긴다(크기 0은 버린다) — 지도의 부스 칸이 실제 크기로 바뀐다');
      const wf = await readFile(new URL('../.github/workflows/floorplan-watch.yml', import.meta.url), 'utf8');
      check(wf.includes('cron:') && wf.includes('check-floorplan.mjs') && wf.includes("steps.plan.outputs.state == 'open'") && wf.includes('gh issue create') && wf.includes('issues: write') && wf.includes('gh issue list --label floorplan --state open'), '정식 배치도 감시: 매일 한 번 공식 사이트를 보고, 열렸을 때만 이슈 하나를 만든다(이미 열린 이슈가 있으면 또 만들지 않는다)');
      check(/startNav\(/.test(mapSrc) && /길 안내 시작/.test(mapSrc) && /function endNav/.test(mapSrc) && /navFollow/.test(mapSrc) && /map\/go|rest\[0\] === 'go'/.test(mapSrc) && /estimate\(/.test(mapSrc) && /\/\/ ---- 길 안내/.test(mapSrc),
        '길 안내: 카드의 "길 안내 시작" · 아래 띠(남은 거리 · 걷는 시간 · 방향 · 끝내기) · 걸으면 지도가 따라오고 손으로 끌면 멈춘다 · 다음 갈 곳에서도 시작한다(#/map/go/<회사>)');
      // 길 판 안에 다음에 누를 것 (편의성 점검 6절 2 · 4번): 위치를 못 쓰면 부스 번호 칸 + 맞추기, 다른 캠퍼스면 구글맵으로 가기 + 셔틀 보기. 같은 칸 · 같은 구글맵 단추는 한 곳에만
      check(mapSrc.includes("const NO_GPS = '위치를 못 써요. 부스 번호 적기'") && !mapSrc.includes('위치 권한을 거부했어요') && mapSrc.includes("class: 'inline nav-form'") && mapSrc.includes('function fitBooth(') && mapSrc.includes('boothForm.hidden = needBooth') && mapSrc.includes("'구글맵으로 가기'") && !mapSrc.includes('#/transit') && mapSrc.includes('navMaps !== next.id') && !/api[_-]?key|maps\.googleapis/i.test(mapSrc),
        '길 판: 위치를 못 쓰면 한 줄 말 + 판 안의 "가까운 부스 번호" 칸 · 맞추기, 다른 캠퍼스면 "구글맵으로 가기"(링크만, 키 없음, 셔틀 화면은 뺐다). 아래 묶음의 같은 칸 · 같은 구글맵 단추와 겹치지 않는다');
      // R74(2026-12-05): 손짓 모듈 하나(mapfeel.js)를 2D와 3D가 같이 쓴다. 한 손가락은 옮기기(3D도), 떼면 미끄러지고, 두 손가락은 벌리기 · 돌리기 · 기울이기.
      const m3Feel = await readFile(join(dist, 'map3d.js'), 'utf8');
      check(/pts\.size === 2/.test(gestSrc) && /DOUBLE_MS/.test(gestSrc) && /addEventListener\('wheel'/.test(gestSrc) && /requestAnimationFrame/.test(gestSrc) && /swallow/.test(gestSrc) && /sheet-grip/.test(sheetSrc) && /'half'/.test(sheetSrc) && /'full'/.test(sheetSrc) && /closed/.test(sheetSrc)
        && /export function flingOf/.test(gestSrc) && /ROT_START/.test(gestSrc) && /NORTH_SNAP/.test(gestSrc) && /prefers-reduced-motion/.test(gestSrc) && /twoTap/.test(gestSrc) && /dzoom/.test(gestSrc)
        && /import \{ attachFeel[^}]*\} from '\.\.\/mapfeel\.js'/.test(mapSrc) && /import \{ attachFeel \} from '\.\/mapfeel\.js'/.test(m3Feel) && !/cam\.yaw \+= /.test(m3Feel) && !(await exists('mapgesture.js')),
        '손짓(R74): 2D · 3D가 같은 모듈을 쓴다. 한 손가락 끌기 = 옮기기(3D도 돌지 않는다) · 떼면 미끄러짐("움직임 줄이기"면 없음) · 두 손가락 벌리기 · 돌리기(8도 뒤 · 북쪽 붙기) · 두 번 톡 · 한 손 확대 · 두 손가락 톡 · 휠, 프레임마다 한 번만 그리고 손짓 뒤 click은 막는다. 판의 높이는 한 줄 · 반 · 거의 다 셋이다');
      // 손짓의 셈: 잡은 땅이 손끝에 오는가 · 끝에서 덜 따라오는가 · 떼는 빠르기.
      {
        const fe = await import('../web/mapfeel.js');
        const cam = { x: 100, z: -50, k: 0.8, rot: 0.6, tilt: 0.7 }, anchor = [180, 300];
        const w = fe.groundAt(cam, anchor, 40, 500);
        const back = fe.screenOf(cam, anchor, w[0], w[1]);
        const moved = fe.hold(cam, anchor, w[0], w[1], 222, 111);
        const at = fe.screenOf(moved, anchor, w[0], w[1]);
        const t = 1000;
        const fast = fe.flingOf([{ t: t - 90, x: 0, y: 0 }, { t: t - 60, x: 30, y: 0 }, { t: t - 30, x: 60, y: 0 }, { t: t - 5, x: 85, y: 0 }], t);
        const slow = fe.flingOf([{ t: t - 90, x: 0, y: 0 }, { t: t - 5, x: 6, y: 0 }], t);
        const paused = fe.flingOf([{ t: t - 300, x: 0, y: 0 }, { t: t - 200, x: 90, y: 0 }], t);
        check(Math.hypot(back[0] - 40, back[1] - 500) < 1e-6 && Math.hypot(at[0] - 222, at[1] - 111) < 1e-6 && moved.k === cam.k && moved.rot === cam.rot
          && fe.rubber(5, 0, 10, 50) === 5 && fe.rubber(-100, 0, 10, 50) < 0 && fe.rubber(-100, 0, 10, 50) > -50 && fe.rubber(1e6, 0, 10, 50) < 60
          && fast[0] > 0.8 && fast[0] < 1.2 && fast[1] === 0 && slow[0] === 0 && paused[0] === 0
          && Math.abs(fe.normAngle(Math.PI * 3) - Math.PI) < 1e-9 && fe.TAP_PX === 10 && fe.TAP_MS === 250 && Math.abs(fe.ROT_START - (8 * Math.PI) / 180) < 1e-9 && Math.abs(fe.NORTH_SNAP - (7 * Math.PI) / 180) < 1e-9
          && fe.inside({ x: 999, z: -999, k: 99, rot: 1, tilt: 2 }, { box: [0, 0, 10, 10], kMin: 1, kMax: 2, tiltMax: 1 }).x === 10 && fe.inside({ x: 999, z: -999, k: 99, rot: 1, tilt: 2 }, { box: [0, 0, 10, 10], kMin: 1, kMax: 2, tiltMax: 1 }).tilt === 1,
          '손짓의 셈(R74): 돌리고 기울인 카메라에서도 잡은 땅이 손끝에 오고(0px), 끝을 넘으면 덜 따라오되 정한 만큼만, 빠르게 떼면 빠르기가 남고(약 1px/ms) 느리게 떼거나 멈췄다 떼면 0이다. 톡은 10px · 250ms, 돌리기는 8도, 북쪽 붙기는 7도');
      }
    }
  }
  check(['loading()', 'failed(', 'missing(', 'history.back()'].every((w) => app.includes(w)) && !/p\.textContent = '화면을 불러오지 못했어요/.test(app), '메인 틀: 느린 망엔 "불러오는 중", 못 불러오면 "다시 열기", 없는 주소는 첫 화면으로 말없이 보내지 않고 알린다, 뒤로는 앱 안 기록을 따른다');
  // 테마와 짧은 화면 (design.md "테마" · "글과 길이"): 밝게 · 어둡게 · 자동, 탭마다 강조색, 첫 화면은 지금 할 일만.
  const tokCss = await readFile(join(dist, 'tokens.css'), 'utf8');
  const themeJs = await readFile(join(dist, 'theme.js'), 'utf8');
  const setrowsJs = await readFile(join(dist, 'setrows.js'), 'utf8'); // 홈과 설정이 같이 쓰는 설정 조각(R77)
  const settingsJs = await readFile(join(dist, 'views/settings.js'), 'utf8');
  const mapV2 = await readFile(join(dist, 'views/map.js'), 'utf8');
  const appCss = await readFile(join(dist, 'app.css'), 'utf8');
  const darkBlock = (tokCss.split(':root[data-theme="dark"]')[1] || '').split('/* 탭마다')[0];
  const darkVars = new Set([...darkBlock.matchAll(/--([a-z0-9-]+):/g)].map((m) => m[1]));
  const lightVars = [...tokCss.split(':root[data-theme="dark"]')[0].matchAll(/--((?:bg|panel|panel-2|ink|ink-2|accent|on-accent|mint|peach|lilac|warn|map-[a-z]+|day-\d|group-[a-z]+|tab-[a-z]+(?:-soft)?))\s*:/g)].map((m) => m[1]);
  const lacking = lightVars.filter((v) => !darkVars.has(v));
  check(lacking.length === 0 && /--qr-bg/.test(tokCss) && !darkVars.has('qr-bg') && !darkVars.has('qr-ink'), `어둡게: 밝게의 색 ${lightVars.length}개가 모두 어둡게에도 있다 (빠진 것 ${lacking.join(' ') || '없음'}). QR 색은 어둡게에서도 그대로다`);
  // 다시 짓기 8단계 디자인 마감: 제목 24px 한 줄 · 12px 글자 없음 · 두 겹 도크 없음(solo만 탭 위) · 링크 모양 회색 칩 없음 · 선택된 탭은 굵은 선 · 지도 머리 접기 · 카드가 열리면 아래 묶음 가림 · 종이 명함 질문은 설정에만(2026-11-23, 갈 곳의 띠에서 뺐다) · 첫 명함은 필수 둘 다음에 바로 단추.
  {
    const cardJs = await readFile(join(dist, 'views/card.js'), 'utf8');
    const planJs = await readFile(join(dist, 'views/plan.js'), 'utf8');
    const viewsDir = await readdir(join(dist, 'views'));
    let linkChips = 0;
    for (const f of viewsDir.filter((x) => x.endsWith('.js'))) linkChips += ((await readFile(join(dist, 'views', f), 'utf8')).match(/class: 'seg', href|class: 'chip-go', href/g) || []).length;
    const dockRule = appCss.match(/(?:^|\n)\.dock \{[^}]*\}/)?.[0] || '';
    const formStart = cardJs.indexOf("el('div', { class: 'field' }, el('span', { class: 'label', text: '나' }), tags)");
    check(/--fs-title: calc\(24px \* var\(--scale-head\)\)/.test(tokCss) && /--fs-fine: calc\(1[34]px \* var\(--scale\)\)/.test(tokCss)
      && !/position: sticky/.test(dockRule) && /\.dock\.solo \{[^}]*position: sticky/.test(appCss) && linkChips === 0
      && /\.tabs a\[aria-current="page"\] svg \{[^}]*stroke-width: 2\.[5-9]/.test(appCss)
      && /body\[data-tab="map"\]:not\(\.sub\) \.brand \{ display: none; \}/.test(appCss) && mapV2.includes('find-tag') === false && (await readFile(join(dist, 'mapfind.js'), 'utf8')).includes('find-tag')
      // R74(2026-12-05): 지도가 화면을 채운다. 아래 묶음(지도 보기 · 내 위치)은 쪽이 아니라 판 안에 있고, 찾기 칸 뒤는 바탕색 띠가 아니라 지도다(전: 카드가 열리면 아래 묶음을 숨기고, 찾기 칸 뒤를 바탕색으로 막았다).
      && /\.mapx \{ position: fixed; inset: 0 0 calc\(var\(--tabs\) \+ env\(safe-area-inset-bottom\)\) 0;/.test(appCss) && !/\.mapx-top \{[^}]*background:/.test(appCss) && !mapV2.includes("el('section', { class: 'panel' }")
      && !/paperPanel|종이 명함/.test(cardJs + settingsJs) && !/종이 명함이 있나요|setPaper|class: 'btn'/.test(await readFile(join(dist, 'bands.js'), 'utf8'))
      && formStart > 0 && cardJs.indexOf("class: 'dock'", formStart) > 0 && cardJs.indexOf("class: 'dock'", formStart) < cardJs.indexOf("field('한 줄', line)", formStart)
      && planJs.includes('boothLines(') && (await readFile(join(dist, 'company-extra.js'), 'utf8')).includes('부스 ${booths.length}곳'),
      '디자인 마감: 제목은 24px 한 줄 · 12px 글자가 없다(13px부터) · 아래 도크를 걷고 "일기 쓰기"만 탭 바로 위에 붙는다 · 링크 모양 회색 칩이 없다 · 선택된 탭은 굵은 선 · 지도 탭은 머리를 접고 "비공식"을 찾기 칸에 · 지도가 화면을 채우고 아래 묶음은 판 안에 있다 · 종이 명함 질문은 없다(12/6 설정 줄도 뺐다) · 갈 곳의 띠에는 검정 단추가 없다 · 첫 명함은 필수 둘 다음에 바로 단추 · 부스가 여럿인 회사는 카드에 모두 보인다');
    // 실제 아이폰에서 찾은 것(11/22 폰 확인): 날짜 · 시간 칸의 기본 모양 끄기 · 카드가 열리면 페이지가 당겨지지 않기 · 카드의 바퀴 쓸기 · × 단추 둘 · + 단추 글자 선택 막기 · 세션 안내 글 줄바꿈과 단추 사이.
    const sheetJs = await readFile(join(dist, 'mapsheet.js'), 'utf8');
    const findJs = await readFile(join(dist, 'mapfind.js'), 'utf8');
    check(/input\[type="date"\], input\[type="time"\] \{[^}]*appearance: none/.test(appCss)
      // R74: 지도 탭에서는 늘(카드가 없어도) 쪽이 당겨지지 않는다. 판을 거의 다 올리면 찾기 칸만 남기고 홀 칩 줄을 숨긴다.
      && /html:has\(\.mappage\), body:has\(\.mappage\) \{[^}]*overflow: hidden; overscroll-behavior: none; \}/.test(appCss) && /\.mapx\[data-sheet="full"\] \.mapx-top > :not\(\.find\) \{ visibility: hidden; \}/.test(appCss)
      && /addEventListener\('wheel'/.test(sheetJs) && /passive: false/.test(sheetJs) && sheetJs.includes("'aria-label': '카드 닫기'") && findJs.includes("'aria-label': '찾는 글자 지우기'")
      && /\.find:has\(input:not\(:placeholder-shown\)\) \.find-clear \{ display: flex; \}/.test(appCss) && /\.find-clear, \.sheet-close \{[^}]*width: var\(--tap-min\); height: var\(--tap-min\)/.test(appCss)
      && /\.ctl \{[^}]*user-select: none;[^}]*touch-action: manipulation/.test(appCss) && /\.lead \{[^}]*word-break: keep-all/.test(appCss) && /\.session \.row-actions \{[^}]*gap: var\(--s2\)/.test(appCss)
      && !mapV2.includes("      guide,\n"),
      '폰에서 찾은 것: 날짜 · 시간 칸은 기본 모양을 꺼 카드 밖으로 나가지 않는다 · 지도 탭은 페이지가 당겨지지 않고 판이 바퀴 쓸기를 받는다 · 찾기 칸 지우기와 카드 닫기(×, 44px, 이름 있음) · + 단추 글자가 선택되지 않는다 · 세션 안내 글은 낱말에서 줄을 바꾸고 단추 사이는 8px · 부스 없는 회사 카드에 "null"이 없다');
    // R74(2026-12-05) 지도 짜임: 판 하나(높이 셋) · 엄지 자리 단추 셋 · 처음 한 번 안내 · 찾은 결과는 판에 · 판의 셈 · 폰에 열어 주는 서버.
    {
      const sh = await import('../web/mapsheet.js').catch(() => null);
      const stops = [['closed', 84], ['half', 300], ['full', 520]];
      const lan = await import('./serve-lan.mjs');
      const lanSrc = await readFile(new URL('./serve-lan.mjs', import.meta.url), 'utf8');
      check(!!sh && sh.restAt(120, 0, stops) === 'closed' && sh.restAt(230, 0, stops) === 'half' && sh.restAt(120, 0.8, stops) === 'half' && sh.restAt(330, 0.8, stops) === 'full' && sh.restAt(480, -0.8, stops) === 'half' && sh.restAt(90, -0.8, stops) === 'closed' && sh.restAt(600, 0.9, stops) === 'full'
        && /transform = `translate3d\(0, /.test(sheetJs) && !/transition: height/.test(appCss) && /\.sheet\[data-state="full"\] \.sheet-body \{ overflow-y: auto;/.test(appCss) && /'touchmove'/.test(sheetJs) && /prefers-reduced-motion/.test(sheetJs),
        '판(R74): 놓은 높이와 빠르기로 설 높이를 고른다(느리면 가까운 높이, 빠르면 그 쪽의 다음 높이). 높이를 바꾸지 않고 transform으로만 움직이고, 속 글은 거의 다 올렸을 때만 굴러가며 맨 위에서 아래로 끌면 판이 내려간다');
      check(mapV2.includes("el('div', { class: 'ctls' }, finePointer ? [plus, minus] : null, compass, locate, solid)") && mapV2.includes("finePointer ? null : zoomRow") && /\.ctl \{[^}]*width: 48px; height: 48px;/.test(appCss) && mapV2.includes("'aria-label': '북쪽을 위로', hidden: true")
        && mapV2.includes("load('mapHint.v1', 0)") && mapV2.includes("save('mapHint.v1', 1)") && mapV2.includes("load('mapRough.v1', 0)") && mapV2.includes("'부스 자리는 대략'") && /onShow: \(box\) => \{ if \(sheet\.kind\(\) !== 'find'\) sheet\.open\(box, 'full', 'find'\); \}/.test(mapV2)
        && /ArrowLeft: \[-90, 0\]/.test(mapV2) && /@media \(orientation: landscape\) and \(max-height: 520px\)/.test(appCss) && /\.mapx \{[^}]*overflow: clip;/.test(appCss),
        '지도 짜임(R74): 오른쪽 아래에는 나침반(돌렸을 때만) · 내 위치 · 2D/3D 셋까지(48px)이고 크게 · 작게는 손가락 폰에서는 "지도 보기" 안에 · 마우스 화면에서는 단추 줄에 한 벌만 있다. 손짓 안내와 "부스 자리는 대략"의 긴 글은 한 번만 뜨고, 찾은 결과는 판에 담기며, 자판 화살표로도 옮긴다. 가로 화면은 왼쪽 한 줄');
      check((await lan.fileFor(dist, '/index.html'))?.endsWith('index.html') && (await lan.fileFor(dist, '/')) && (await lan.fileFor(dist, '/../CLAUDE.md')) === null && (await lan.fileFor(dist, '/..%2f..%2fCLAUDE.md')) === null && (await lan.fileFor(dist, '/data/')) === null && (await lan.fileFor(dist, '/%00')) === null && (await lan.fileFor(dist, '/없는것.js')) === null
        && !/from '(?!node:|\.\.\/web\/qr\.js)/.test(lanSrc) && /req\.method !== 'GET' && req\.method !== 'HEAD'/.test(lanSrc) && !/readdir/.test(lanSrc) && /qrCells\(url\)/.test(lanSrc),
        '폰에 열어 주는 서버(scripts/serve-lan.mjs): dist 안의 파일만 주고(.. · 인코딩한 .. · 폴더 · 없는 파일은 404), 폴더 목록이 없고, 읽기만 받고, Node에 든 것과 저장소의 QR 코드만 쓴다');
    }
    // 폰 확인 2차: 새 판으로 다시 열기 전에 새 파일을 받아 둔다(띠 · 새로 고침 · 저절로 한 번) · 카드 자리의 입력은 지도가 받지 않는다 · 화면 글자는 선택되지 않는다 · 카드는 열 때마다 맨 위 · 찾기 시작하면 카드를 닫는다.
    const offJs = await readFile(join(dist, 'offline.js'), 'utf8');
    const appJs2 = await readFile(join(dist, 'app.js'), 'utf8');
    const gestJs2 = await readFile(join(dist, 'mapfeel.js'), 'utf8'); // R74: 카드 자리의 입력을 거르는 것은 지도 화면(onMap)이 정하고 손짓 모듈(accept)이 묻는다
    const htmlBoot = await readFile(join(dist, 'index.html'), 'utf8');
    check(/export async function freshen\(\)/.test(offJs) && /fetch\(request\.url, \{ cache: 'reload' \}\)/.test(offJs) && /export async function healOnce/.test(offJs) && offJs.includes("'ces2027.boot.v1'")
      && /getElementById\('update-go'\)[^\n]*reopen\(\)/.test(appJs2) && /healOnce\(e\)/.test(appJs2)
      && htmlBoot.includes('"ces2027.boot.v1"') && htmlBoot.indexOf('"ces2027.boot.v1"') < htmlBoot.indexOf('<link rel="modulepreload" href="app.js">') && /cache:"reload"/.test(htmlBoot)
      && /const onMap = /.test(mapV2) && /accept: onMap/.test(mapV2) && (gestJs2.match(/if \(!accept\(ev\)\) return;/g) || []).length === 2
      && /body \{ -webkit-user-select: none; user-select: none; \}/.test(appCss) && /input, textarea, select,[^{]*\{ -webkit-user-select: text; user-select: text; \}/.test(appCss)
      && /setState\(next === 'closed' \? 'half' : next\);\n    body\.scrollTop = 0;/.test(sheetJs) && /onType\?\.\(\)/.test(findJs) && /onType: \(\) => \{ if \(sheet\.kind\(\) === 'card'\) sheet\.close\(\); \}/.test(mapV2),
      '폰 확인 2차: 새 판으로 다시 열기 전에 새 파일을 받아 둔다(띠 · 새로 고침 · 화면 조각을 못 불러오면 한 번) · 카드 자리에서 시작한 입력은 지도가 받지 않는다 · 화면 글자는 길게 눌러도 선택되지 않는다(적는 칸은 된다) · 카드는 열 때마다 맨 위부터 · 찾는 글자를 넣으면 카드를 닫는다');
  }
  // 다시 짓기 7단계: 글자 크기 네 단계(기본 100 · 크게 115 · 더 크게 130 · 가장 크게 150%). 첫 그림 전에 걸리고, 제목은 상한, 지도 글자는 130%까지.
  {
    const homeJs = await readFile(join(dist, 'views/home.js'), 'utf8');
    const scales = ['2', '3', '4'].map((n) => tokCss.match(new RegExp(':root\\[data-text="' + n + '"\\] \\{([^}]*)\\}'))?.[1] || '');
    const val = (block, name) => Number((block.match(new RegExp('--' + name + ': ([0-9.]+)')) || [])[1]);
    const body = [1, ...scales.map((b) => val(b, 'scale'))];
    const head = [1, ...scales.map((b) => val(b, 'scale-head'))];
    const mapS = [1, ...scales.map((b) => val(b, 'scale-map'))];
    const fsVars = ['title', 'now', 'h2', 'body', 'small', 'note', 'fine'].every((k) => new RegExp('--fs-' + k + ': calc\\(\\d+px \\* var\\(--scale(-head)?\\)\\)').test(tokCss));
    check(JSON.stringify(body) === '[1,1.15,1.3,1.5]' && head.every((h, k) => h <= body[k] && h <= 1.25) && Math.max(...mapS) === 1.3 && fsVars
      && themeJs.includes("'ces2027.text.v1'") && themeJs.includes('data-text') && themeJs.includes('window.cesText')
      && (await readFile(join(dist, 'index.html'), 'utf8')).indexOf('theme.js') < (await readFile(join(dist, 'index.html'), 'utf8')).indexOf('<body')
      && ['기본', '크게', '더 크게', '가장 크게'].every((k) => setrowsJs.includes("ko: '" + k + "'")) && settingsJs.indexOf('sizeGroup(),') > 0 && settingsJs.indexOf('sizeGroup(),') < settingsJs.lastIndexOf('themeGroup()') && homeJs.includes('sizeGroup()') && homeJs.includes('themeGroup()') && !/const (SIZES|THEMES) =/.test(settingsJs + homeJs)
      && mapV2.includes('mapScale()') && !/\bMIN_FONT\b.*size:/.test(mapV2.replace(/import .*\n/, '')),
      `글자 크기: 네 단계(배율 ${body.join(' · ')}, 제목은 ${head.join(' · ')}까지만, 지도 글자는 ${Math.max(...mapS)}배까지)를 첫 그림 전에 걸고 설정 맨 위와 홈의 "설정"에서 고른다(코드는 setrows.js 한 벌)`);
  }
  // 보안 머리글(CSP, 12/8): index.html의 meta 한 줄. 안의 <script> 줄마다 sha256이 CSP에 있어야 돈다. 바깥은 공식 로고(exhibitors.ces.tech) 그림뿐이고 받기(connect-src)는 이 주소만이다.
  {
    const { createHash } = await import('node:crypto');
    const page = await readFile(join(dist, 'index.html'), 'utf8');
    const csp = (page.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/) || [])[1] || '';
    const inline = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`);
    const dir = (k) => (csp.split(';').map((s) => s.trim()).find((s) => s.startsWith(`${k} `)) || '').split(/\s+/).slice(1);
    const script = dir('script-src');
    const hosts = [...csp.matchAll(/https:\/\/[^\s;]+/g)].map((m) => m[0]);
    check(csp && page.indexOf('Content-Security-Policy') < page.indexOf('<script') && inline.length >= 1 && inline.every((h) => script.includes(h))
      && !script.includes("'unsafe-inline'") && !script.includes("'unsafe-eval'") && script.includes("'wasm-unsafe-eval'") && dir('default-src').join(' ') === "'self'" && dir('object-src').join(' ') === "'none'"
      && hosts.every((h) => h === 'https://exhibitors.ces.tech') && dir('img-src').includes('https://exhibitors.ces.tech') && dir('connect-src').join(' ') === "'self'",
      `보안 머리글(CSP): 스크립트는 이 주소의 파일과 안에 적은 ${inline.length}줄(sha256)만, 바깥은 ${[...new Set(hosts)].join(' · ')}뿐`);
    // 같이 공개되는 다른 쪽(테스터 안내 · 보드 둘)에도 CSP가 첫 스크립트 · 모양보다 앞에 있다.
    const others = ['testers/index.html', 'board/index.html', 'board/board.single.html'];
    const pages = await Promise.all(others.map((f) => readFile(join(dist, f), 'utf8')));
    const first = (p) => Math.min(...['<script', '<style', '<link'].map((t) => p.indexOf(t)).filter((i) => i >= 0));
    const guide = pages[0].match(/<script>([\s\S]*?)<\/script>/);
    check(pages.every((p) => p.indexOf('http-equiv="Content-Security-Policy"') > 0 && p.indexOf('http-equiv="Content-Security-Policy"') < first(p) && p.includes("object-src 'none'"))
      && guide && pages[0].includes(`'sha256-${createHash('sha256').update(guide[1]).digest('base64')}'`),
      `보안 머리글(CSP): 앱 말고 같이 공개되는 ${others.join(' · ')}에도 있다`);
    // 이름 단추: 읽어 주는 이름이 보이는 글로 시작한다. 그림(alt)은 글 뒤에 두고 모양에서만 앞에 보인다.
    const bar = page.slice(page.indexOf('<a class="brand"'), page.indexOf('</a>', page.indexOf('<a class="brand"')));
    check(!bar.includes('aria-label') && bar.indexOf('brand-name') < bar.indexOf('brand-icon') && /\.brand-icon \{[^}]*order: -1;/.test(await readFile(join(dist, 'app.css'), 'utf8')),
      '이름 단추: 읽어 주는 이름이 보이는 글("글로벌 어학연수 비공식")로 시작하고, 그림은 보이는 자리만 맨 앞이다');
  }
  // 무채색 테마(11/22): 회색 단계 + 강조색 하나. 탭마다 다른 강조색 · 파스텔 면이 없다. 회색이 아닌 값은 강조색 계열 · 상태색 · 고를 때만 쓰는 분야 칠하기, 그리고 명함 한 장의 색(nc-, R75. card.css와 명함 그림만 쓴다)뿐이다.
  // R82(12/19): 3D 지도는 길 지도 꼴이라 지도 그림 안에서만 쓰는 색(m3-: 땅 · 길 · 건물 · CES 장소 · 모노레일)이 더 있다. 3D 지도 코드(map3d.js) 말고는 쓰지 않는다.
  const lightCss = tokCss.split(':root[data-theme="dark"]')[0];
  const tokVal = (css, n) => (css.match(new RegExp(`--${n}:\\s*(#[0-9a-fA-F]{6});`)) || [])[1];
  const isGray = (hex) => { const n = parseInt(hex.slice(1), 16); return (n >> 16) === ((n >> 8) & 255) && ((n >> 8) & 255) === (n & 255); };
  const chroma = [...lightCss.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{6});/g)].filter((m) => !isGray(m[2])).map((m) => m[1]);
  const okChroma = new Set(['accent', 'accent-soft', 'mint', 'warn', 'map-korea', 'map-best', 'map-honoree', 'day-1', 'day-2', 'day-3', 'day-4', 'day-5']);
  const strayChroma = chroma.filter((n) => !okChroma.has(n) && !n.startsWith('group-') && !n.startsWith('nc-') && !n.startsWith('m3-'));
  const m3Users = [];
  for (const f of ['app.css', 'card.css', 'views/map.js', 'colors.js', 'qr.js']) if (/--m3-|\bT\.m3[A-Z]/.test(await readFile(join(dist, f), 'utf8'))) m3Users.push(f);
  const accentHue = (hex) => { const n = parseInt(hex.slice(1), 16); const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255]; return b > g && g >= r; };
  check(!/--tab-/.test(tokCss) && !/body\[data-tab=/.test(tokCss) && !/--tab:/.test(appCss) && strayChroma.length === 0 && m3Users.length === 0 && ['accent', 'accent-soft', 'mint', 'map-korea', 'map-best', 'map-honoree', 'day-1', 'day-2', 'day-3', 'day-4', 'day-5'].every((n) => accentHue(tokVal(lightCss, n))) && tokCss.includes('--btn:') && tokCss.includes('--on-btn:') && app.includes('document.body.dataset.tab'),
    `무채색 테마: 탭마다 다른 강조색이 없고, 회색이 아닌 색은 강조색 하나의 계열 · 상태색 · 분야 칠하기(고를 때만) · 3D 지도 그림의 길 지도 색(m3-, map3d.js만 쓴다 — 다른 파일 ${m3Users.join(' ') || '없음'})뿐이다 (그 밖의 색 ${strayChroma.join(' ') || '없음'}), 단추는 검정 칠한 단추 + 글자 단추`);
  // 3D 지도의 핀 숫자는 캔버스 안의 글자라 화면을 훑는 대비 시험이 보지 못한다. 핀 바탕(--day-0 ~ 5) 위의 숫자(--ink)를 여기서 센다: 밝게 · 어둡게 모두 4.5:1 이상.
  {
    const lum = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const ratioOf = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
    const darkCss = tokCss.split(':root[data-theme="dark"]')[1] || '';
    const pins = [['밝게', lightCss], ['어둡게', darkCss]].flatMap(([theme, css]) => [0, 1, 2, 3, 4, 5].map((d) => { const ink = tokVal(css, 'ink'), day = tokVal(css, `day-${d}`); return { say: `${theme} day-${d}`, r: ink && day ? ratioOf(ink, day) : 0 }; }));
    const low = pins.filter((p) => !(p.r >= 4.5)), worst = pins.reduce((a, b) => (b.r < a.r ? b : a));
    check(pins.length === 12 && low.length === 0, `3D 지도 핀의 숫자는 날짜 여섯 · 밝게 어둡게 모두 바탕과 4.5:1 이상이다 (가장 낮은 것 ${worst.say} ${worst.r.toFixed(2)}${low.length ? ` · 모자란 것 ${low.map((p) => `${p.say} ${p.r.toFixed(2)}`).join(', ')}` : ''})`);
  }
  const headPos = (needle) => html.indexOf(needle);
  check(headPos('src="theme.js"') > 0 && headPos('src="theme.js"') < headPos('href="tokens.css"') + 1000 && /prefers-color-scheme: dark/.test(themeJs) && /'light'/.test(themeJs) && /'dark'/.test(themeJs) && ['자동', '밝게', '어둡게'].every((w) => setrowsJs.includes(w)) && /ces2027\.theme\.v1/.test(themeJs) && setrowsJs.includes('setTheme') && !/location\.reload/.test(setrowsJs) && !/settings: \(\) => import/.test(app) && !html.includes('href="#/settings"'), '테마: theme.js가 첫 그림 전에 폰 설정(prefers-color-scheme)을 읽어 정한다. 설정 탭은 뺐고, 예전에 고른 밝게 · 어둡게는 그대로 따른다');
  check(!/askPermission|offline\.install/.test(mapV2) && /askPermission/.test(setrowsJs) && settingsJs.includes('notifyRow()') && ['명함', '인터넷 없이', '내보내기'].every((w) => settingsJs.includes(w)), '옛 설정 화면 파일의 명함 · 알림 · 인터넷 없이 · 내보내기 줄(설정 탭은 앱에서 뺐다, 알림 줄은 setrows.js)');
  const tabN = (html.match(/<a href="#\/[a-z]+" data-tab=/g) || []).length;
  check(tabN === 4 && ['map', 'trip', 'record', 'card'].every((k) => html.includes(`data-tab="${k}"`)) && /\.segs \{[^}]*overflow-x: auto/.test(appCss), `아래 탭은 넷(지도 · 일정·준비 · 내 기록 · 명함, ${tabN}개)이고, 칩 줄은 한 줄 가로 스크롤이다`);
}
// R83(12/20): 걸으면 지도 속의 나도 걷는다. 걷기 · 타기 가르기와 지나온 길의 셈(web/motion.js)은 화면 없이 본다. 브라우저에서 보는 것은 scripts/browser-walk.mjs.
{
  const mo = await import('../web/motion.js');
  const sim = await import('./measure-motion.mjs');
  const moSrc = await readFile(join(dist, 'motion.js'), 'utf8');
  const mapSrc83 = await readFile(join(dist, 'views/map.js'), 'utf8');
  const m3Src83 = await readFile(join(dist, 'map3d.js'), 'utf8');
  {
    // 차례의 옮겨 가기 한 줄(web/hops.js): 건물 · 층 · 옆 홀을 가르고, 모르는 곳은 말하지 않는다.
    const H = await import('../web/hops.js');
    const ko = new Map(JSON.parse(await readFile(new URL('../data/places.json', import.meta.url), 'utf8')).places.map((q) => [q.k, q.ko]));
    const say = (a, b) => H.hopLine(a, b, ko)?.text ?? null, kindOf = (a, b) => H.hopLine(a, b, ko)?.kind ?? null;
    check(kindOf({ 부스: '50017@VEN_AD' }, { 부스: '60310@VEN_G' }) === 'floor' && say({ 부스: '50017@VEN_AD' }, { 부스: '60310@VEN_G' }) === '층 이동 · 2층에서 1층으로'
      && kindOf({ 부스: '3067@LVCC_W' }, { 부스: '14338@LVCC_N' }) === 'building' && /^건물 이동 · 다음은 /.test(say({ 부스: '3067@LVCC_W' }, { 부스: '14338@LVCC_N' }))
      && kindOf({ 장소: 'LVCC_S1' }, { 장소: 'LVCC_S2' }) === 'hall' && say({ 부스: '1@LVCC_W' }, { 부스: '2@LVCC_W' }) === null && say({ 곳: '어딘가' }, { 부스: '2@LVCC_W' }) === null && say({ 장소: 'NOPE' }, { 장소: 'LVCC_W' }) === null
      && /hopsOf\(/.test(await readFile(join(dist, 'views/map.js'), 'utf8')) && /hopsOf\(d\.order, placeKo, who, /.test(await readFile(join(dist, 'views/trip.js'), 'utf8')),
      '차례의 옮겨 가기 한 줄: 층이 바뀌면 「층 이동 · 2층에서 1층으로」, 건물이 바뀌면 「건물 이동」, 같은 건물의 옆 홀은 「옆으로 이동」. 같은 장소 · 모르는 장소에는 줄이 없다. 지도의 차례와 일정 화면이 같은 함수를 쓴다');
    const line = [{ id: 'a', 장소: 'LVCC_W' }, { id: 'b', 장소: 'LVCC_N', 누구: ['A'] }, { id: 'c', 장소: 'LVCC_S1', 누구: ['B'] }, { id: 'd', 장소: 'LVCC_N', 누구: ['A'] }, { id: 'e', 장소: 'LVCC_W' }];
    const at = (who, skip) => H.hopsOf(line, ko, who, skip).map((h, i) => (h ? line[i].id : '')).join('');
    check(at('') === 'bce' && at('A') === 'be' && at('B') === 'ce' && at('A', { b: true }) === 'de' && at('A', { b: true, d: true }) === '', '차례의 옮겨 가기 한 줄: 그 사람이 거쳐 온 앞 곳과 견준다. 다른 사람 둘의 정류장 사이와 건너뛴 곳(R94)은 세지 않는다');
  }
  check(/const calm = scene\.route && !scene\.quiet;/.test(m3Src83) && /if \(calm && item\.b && !item\.b\.covers\.some\(\(k\) => goPlaces\.has\(k\)\)\) continue;/.test(m3Src83) && /calm \? \[\] : rides/.test(m3Src83), '3D 지도: 그 날 차례만 볼 때는 둘레 건물과 타는 곳 표시를 그리지 않는다. 가는 장소가 든 건물과 CES 장소는 남는다');
  const M = mo.MOTION;
  // 곧은 길: 초속 v로 n번, every초마다, 정확도 acc.
  const road = (n, v, { every = 3, acc = 8, x0 = 0, t0 = 0 } = {}) => Array.from({ length: n }, (_, i) => ({ x: x0 + v * every * i, z: 0, acc, t: t0 + 1000 * every * i }));
  const feed = (fixes, tr = mo.createTracker()) => fixes.map((f) => tr.push(f));
  const walk = feed(road(16, 1.4)), bus = feed(road(16, 9)), still = feed(road(16, 0));
  check(walk.at(-1).mode === 'walk' && bus.at(-1).mode === 'ride' && still.at(-1).mode === 'still' && walk[1].mode === 'unknown' && walk.every((r) => r.moved && r.why === 'ok'),
    `걷기 · 타기 가르기: 초속 1.4m는 걷기, 9m는 타기, 0은 서 있음. 위치 ${M.MIN_FIXES}개 · ${M.MIN_SPAN_S}초가 모이기 전에는 가르지 않는다(모름)`);
  // 한 번 튄 값 · 나쁜 정확도 · 오래 끊김.
  const tr = mo.createTracker();
  feed(road(10, 1.4), tr);
  const spike = tr.push({ x: 3000, z: 0, acc: 8, t: 30000 });
  const after = tr.push({ x: 1.4 * 33, z: 0, acc: 8, t: 33000 });
  const bad = tr.push({ x: 90, z: 40, acc: 85, t: 36000 });
  const none = tr.push({ x: NaN, z: 0, acc: 8, t: 37000 });
  const gap = tr.push({ x: 500, z: 0, acc: 8, t: 36000 + 200000 });
  check(spike.why === 'spike' && !spike.moved && spike.mode === 'walk' && after.moved && after.mode === 'walk',
    '한 번 튄 값(3초에 3km)으로는 자리도 판정도 바꾸지 않고, 다음 위치부터 그대로 잇는다');
  const tr2 = mo.createTracker();
  feed(road(10, 1.4), tr2);
  const far1 = tr2.push({ x: 3000, z: 0, acc: 8, t: 30000 }), far2 = tr2.push({ x: 3004, z: 0, acc: 8, t: 33000 });
  check(far1.why === 'spike' && !far1.moved && far2.why === 'gap' && far2.moved && far2.mode === 'unknown', '멀리 간 위치가 두 번 이어지면(정말 옮겨 간 것) 그 자리로 옮기고 가르기는 처음부터 한다');
  check(bad.why === 'accuracy' && !bad.moved && none.why === 'accuracy' && !none.moved && bad.mode === 'walk',
    `정확도가 ${M.ACC_OK}m보다 나쁜 위치 · 값이 빠진 위치로는 자리를 옮기지 않는다(움직이는 척하지 않는다)`);
  check(gap.why === 'gap' && gap.moved && gap.mode === 'unknown', `위치가 ${M.MAX_GAP_S}초 넘게 끊겼다 이어지면 자리는 옮기되 걷기 · 타기는 처음부터 다시 가른다`);
  // 타다가 신호에 선 것 · 타다가 내려 걷는 것.
  const tr3 = mo.createTracker();
  feed(road(16, 9), tr3);
  const light = feed(road(6, 0, { x0: 9 * 45, t0: 48000 }), tr3);
  const off = feed(road(40, 1.4, { x0: 9 * 45, t0: 66000 }), tr3);
  check(light.every((r) => r.mode === 'ride') && off.at(-1).mode === 'walk', `타다가 신호에 18초 서도 타는 중이고(내린 것으로 보려면 ${M.RIDE_LEAVE_S}초), 내려서 걸으면 걷기로 바뀐다`);
  // 타는 것의 이름: 모노레일 줄 위일 때만.
  const rails = [[[0, 0], [1000, 0]]];
  check(mo.rideName(500, M.RAIL_NEAR - 5, rails) === '모노레일' && mo.rideName(500, M.RAIL_NEAR + 5, rails) === '' && mo.rideName(0, 0, []) === ''
    && mo.modeText('ride', '모노레일') === '모노레일 타는 중' && mo.modeText('ride') === '타는 중' && mo.modeText('walk') === '걷는 중' && mo.modeText('still') === '서 있음' && mo.modeText('unknown') === '',
    `타는 것의 이름: 모노레일 줄에서 ${M.RAIL_NEAR}m 안이면 「모노레일 타는 중」, 그 밖에는 이름 없이 「타는 중」(셔틀 · 버스는 노선 모양 자료가 없다)`);
  // 가르는 숫자는 한 곳(MOTION)에: 화면 코드에 같은 숫자를 다시 적지 않는다.
  check(Object.keys(M).length >= 20 && /MOTION\.ROUGH_MAX/.test(mapSrc83) && /MOTION\.ROUGH_HOP/.test(mapSrc83) && !/WALK_MAX\s*=|RIDE_MIN\s*=|ACC_OK\s*=/.test(mapSrc83) && /createTracker\(\)/.test(mapSrc83),
    `가르는 숫자 ${Object.keys(M).length}개는 web/motion.js의 MOTION 한 곳에 있고, 지도 화면은 그것을 불러 쓴다`);
  // 잘못 가른 수(지어낸 길 200번씩, 위치 3초마다): 걷기를 타기로 · 타기를 걷기로.
  const rates = sim.CASES.map((one) => ({ name: one.name, ...sim.tally(one, 3) }));
  const by = (word) => rates.find((r) => r.name.startsWith(word));
  const say = (r) => `${r.bad}/${r.all}`;
  check(by('걷기').bad === 0 && by('빠른 걸음').rate < 0.02 && by('버스').rate < 0.04 && by('모노레일').rate < 0.03 && by('서 있음').rate < 0.04,
    `지어낸 길 200번씩(위치 3초마다)에서 잘못 가른 위치: 걷기를 타기로 ${say(by('걷기'))} · 빠른 걸음을 타기로 ${say(by('빠른 걸음'))} · 버스를 걷기로 ${say(by('버스'))} · 모노레일을 걷기로 ${say(by('모노레일'))} · 서 있음을 걷기로 ${say(by('서 있음'))}`);
  check(by('막히는').rate > 0.2, `빠르기만으로는 못 가르는 것을 숨기지 않는다: 막히는 길에서 기어가는 버스는 걷기로 보인다(${say(by('막히는'))}) — 문서에 적어 둔다`);
  // 지나온 길: 10m마다 한 점 · 끊긴 곳은 잇지 않는다 · 날 수 · 틀린 꼴.
  const trail = { days: {} };
  const T0 = new Date(2027, 0, 6, 10, 0, 0).getTime();
  const added = [mo.trailAdd(trail, 0, 0, T0, 'walk'), mo.trailAdd(trail, 4, 0, T0 + 3000, 'walk'), mo.trailAdd(trail, 12, 0, T0 + 6000, 'walk'), mo.trailAdd(trail, 112, 0, T0 + 16000, 'ride'), mo.trailAdd(trail, 900, 0, T0 + 400000, 'walk'), mo.trailAdd(trail, 915, 0, T0 + 410000, 'walk')];
  const day = trail.days[mo.dayKey(T0)];
  const sum = mo.trailSummary(day), runs = mo.trailRuns(day);
  check(added.join() === 'true,false,true,true,true,true' && day.length === 5 && sum.walk === 27 && sum.ride === 100 && runs.length === 2 && runs[0].length === 3 && runs[1].length === 2,
    `지나온 길: ${M.TRAIL_STEP}m 넘게 움직였을 때만 점을 남기고, 걸은 거리 · 탄 거리를 따로 세며, 오래 끊기고 멀리 떨어진 곳은 잇지 않는다(걸은 ${sum.walk}m · 탄 ${sum.ride}m · 토막 ${runs.length})`);
  for (let d = 1; d <= M.TRAIL_DAYS + 2; d += 1) mo.trailAdd(trail, 0, 0, T0 + d * 86400000, 'walk');
  const junk = mo.readTrail({ days: { '2027-01-06': [[1, 2, 3, 1], 'x', [NaN, 1, 2]], nope: [[1, 2, 3]], '2027-01-07': 5 } });
  check(Object.keys(trail.days).length === M.TRAIL_DAYS && Object.keys(mo.readTrail(null).days).length === 0 && Object.keys(mo.readTrail([1]).days).length === 0 && Object.keys(junk.days).join() === '2027-01-06' && junk.days['2027-01-06'].length === 1,
    `지나온 길은 ${M.TRAIL_DAYS}일 치만 남기고, 꼴이 틀린 저장값은 버린다`);
  // 30일 치는 지난 30일이다(걸은 날 30개가 아니다): 오래 안 걷다가 다시 걸으면(새 점을 적으면) 30일 지난 날은 지워진다.
  // 열흘 연수(1/5 ~ 1/14)의 첫날 길이 다녀와서 후기를 쓸 때(1/21)까지 남아야 한다.
  const D = M.TRAIL_DAYS, DAY = 86400000;
  const lull = { days: {} };
  mo.trailAdd(lull, 0, 0, T0, 'walk');
  mo.trailAdd(lull, 0, 0, T0 + (D - 1) * DAY, 'walk');
  const both = Object.keys(lull.days).length;
  mo.trailAdd(lull, 0, 0, T0 + (2 * D + 13) * DAY, 'walk');
  const stale = { days: { [mo.dayKey(T0)]: [[0, 0, 1, 1]], [mo.dayKey(T0 + (D - 1) * DAY)]: [[0, 0, 2, 1]] } };
  const cutD = mo.trailPrune(stale, T0 + D * DAY), cutLast = mo.trailPrune({ days: { [mo.dayKey(T0)]: [] } }, T0 + (D - 1) * DAY);
  const trip = { days: {} };
  mo.trailAdd(trip, 0, 0, new Date(2027, 0, 5, 15).getTime(), 'walk');
  mo.trailAdd(trip, 0, 0, new Date(2027, 0, 14, 9).getTime(), 'walk');
  mo.trailAdd(trip, 0, 0, new Date(2027, 0, 21, 20).getTime(), 'walk');
  check(D === 30 && both === 2 && Object.keys(lull.days).join() === mo.dayKey(T0 + (2 * D + 13) * DAY) && cutD === 1 && Object.keys(stale.days).join() === mo.dayKey(T0 + (D - 1) * DAY) && cutLast === 0 && mo.trailKeepFrom(T0) === mo.dayKey(T0 - (D - 1) * DAY)
    && Object.keys(trip.days).sort().join() === '2027-01-05,2027-01-14,2027-01-21',
    `지나온 길은 오늘을 넣어 지난 ${D}일만 남긴다: ${D - 1}일 전은 남고 ${D}일 전은 새 점을 적을 때 지워진다(걸은 날 수로 세지 않는다). 1/5에 걸은 길은 1/21에 걸어도 남아 있다`);
  // 읽기만 할 때는 지우지 않는다(날짜가 앞선 폰으로 열기만 해서 길이 사라지지 않게). 지운 때가 지금보다 뒤면 믿지 않는다.
  const far = mo.readTrail({ days: { '2026-01-01': [[1, 2, 3, 1]], '2027-01-05': [[1, 2, 3, 1]] } }, new Date(2027, 5, 1).getTime());
  check(Object.keys(far.days).length === 2 && !('cleared' in mo.readTrail({ days: {}, cleared: 2000 }, 1000)) && mo.readTrail({ days: {}, cleared: 1000 }, 2000).cleared === 1000 && mo.readTrail({ days: {}, cleared: 1000 }, 1000).cleared === 1000,
    '지나온 길: 읽기만 할 때는 오래된 날도 지우지 않고, 지운 때가 지금보다 뒤면 버린다(지금이거나 앞이면 그대로)');
  // 부스 번호로 자리를 맞춘 뒤의 첫 점(끊김 표시)은 앞 점과 잇지 않는다: 떨어진 거리가 걸은 거리에 들어가지 않는다.
  const hop = { days: {} };
  mo.trailAdd(hop, 0, 0, T0, 'walk'); mo.trailAdd(hop, 20, 0, T0 + 3000, 'walk');
  mo.trailAdd(hop, 220, 0, T0 + 9000, 'walk', M, true); mo.trailAdd(hop, 240, 0, T0 + 12000, 'walk');
  const hopDay = hop.days[mo.dayKey(T0)], hopSum = mo.trailSummary(hopDay), hopRuns = mo.trailRuns(hopDay);
  const first = { days: {} }; mo.trailAdd(first, 5, 5, T0, 'walk', M, true);
  check(hopSum.walk === 40 && hopRuns.length === 2 && hopDay[2][4] === 1 && hopDay[3].length === 4 && first.days[mo.dayKey(T0)][0].length === 4 && mo.readTrail(JSON.parse(JSON.stringify(hop))).days[mo.dayKey(T0)][2][4] === 1,
    `부스 번호로 맞춘 뒤의 첫 점은 앞 점과 잇지 않는다(200m 떨어진 두 토막: 걸은 ${hopSum.walk}m · 토막 ${hopRuns.length})`);
  check(mo.readTrail({ days: {}, cleared: 123 }).cleared === 123 && !('cleared' in mo.readTrail({ days: {}, cleared: 'x' })) && /trailCut = true/.test(mapSrc83) && !/addTrail\(to, Date\.now\(\)/.test(mapSrc83) && /got > \(stored\.cleared \|\| 0\)/.test(mapSrc83) && !/trailPrune/.test(mapSrc83) && /if \(save\('trail\.v1', stored\)\) \{/.test(mapSrc83) && /TRAIL_KEEP\.held = trailNew\.length;/.test(mapSrc83) && /trailFull\.hidden = !TRAIL_KEEP\.held;/.test(mapSrc83),
    '지도 화면: 부스 번호로 맞춘 점은 걸은 길에 남기지 않고 · 적기 전에 폰의 것을 다시 읽어 지우기 전의 점은 버리고 · 열 때는 지우지 않고 · 폰에 못 적으면 점을 들고 있다가 알린다');
  // 못 적은 점과 보는 날은 지도 하나가 아니라 앱에 하나로 든다(주소가 바뀌어 지도가 다시 그려져도 남는다). 꽉 찬 폰의 알림은 까닭마다 다르고, 적힌 길이 없을 때는 "걸은 길 지우기"를 권하지 않는다.
  const fullText = (k) => (mapSrc83.match(new RegExp(`\\n  ${k}: '([^']+)'`)) || [])[1] || '';
  check(/^const TRAIL_KEEP = \{ points: \[\], held: 0, why: '', day: '' \};$/m.test(mapSrc83) && /const trailNew = TRAIL_KEEP\.points;/.test(mapSrc83) && /const key = TRAIL_KEEP\.day \|\| \(keys\.includes\(today\) \? today : keys\[keys\.length - 1\] \|\| ''\);/.test(mapSrc83) && /TRAIL_KEEP\.day = !key \|\| key === dayKey\(Date\.now\(\)\) \? '' : key;/.test(mapSrc83) && /\`한 번 더 누르면 \$\{clearDays\}일 치를 모두 지워요\`/.test(mapSrc83)
    && /"걸은 길 지우기"를 누르면/.test(fullText('full')) && /지우기"로는 자리가 나지 않아요/.test(fullText('empty')) && !/누르면|눌러/.test(fullText('empty')) && /"내 기록"에서/.test(fullText('empty')) && /저장이 막혀/.test(fullText('blocked')) && !/꽉 차/.test(fullText('blocked')),
    '지도 화면: 못 적은 점과 보는 날은 앱에 하나로 들고(지도가 다시 그려져도 남는다), 꽉 찬 폰의 알림은 까닭마다 다르다(적힌 길이 없으면 "걸은 길 지우기"를 권하지 않는다)');
  // 위치 · 지나온 길을 밖으로 보내지 않는다: 셈 모듈은 아무것도 불러오지도 보내지도 않고, 지도 화면은 폰 저장소(trail.v1)에만 적는다.
  // 「오늘」은 폰의 지금 날짜다: 앱을 켠 채 자정을 넘기면 걷지 않아도 글을 다시 적는다. 알아채는 길은 앱에 하나이고(화면으로 돌아올 때 · 쪽이 되살아날 때 · 창이 앞에 올 때 · 다음 자정에 한 번 울리는 시계),
  // 되풀이해 묻는 시계는 없다. 「오늘」이라고 적힌 칩을 누른 것은 오늘을 따라가라는 뜻이다(그 칩의 날이 어제가 됐어도). 알아채는 코드는 web/dayturn.js 한 곳이다.
  const turnSrc = await readFile(join(dist, 'dayturn.js'), 'utf8');
  const mapTurn = mapSrc83.slice(mapSrc83.indexOf("watchDayTurn('map', () => {"), mapSrc83.indexOf("watchDayTurn('map', () => {") + 540);
  check(/^const DAY_TURN = \{ looks: new Map\(\), timer: 0, on: false \};$/m.test(turnSrc) && /addEventListener\('visibilitychange'/.test(turnSrc) && /addEventListener\('pageshow', dayTurn\)/.test(turnSrc) && /addEventListener\('focus', dayTurn\)/.test(turnSrc)
    && /setTimeout\(dayTurn, Math\.max\(1000, Math\.min\(next, vegas\) - now\.getTime\(\)\) \+ 500, true\)/.test(turnSrc) && !/setInterval/.test(turnSrc) && !/setInterval/.test(mapSrc83) && (turnSrc.match(/^import .*$/gm) || []).join() === "import { vegasNow } from './alerts.js';" && !/localStorage|fetch\(|scroll/.test(turnSrc)
    && /const now = daysNow\(\);\s+if \(now !== turnedDay\) \{\s+turnedDay = now;/.test(mapTurn) && /holdStill = true;\s+try \{\s+paintTrail\(\);\s+turnStops\(\);\s+drawPins\(\);\s+if \(meMove\) dayHeld = true; else drawMe\(\);\s+\} finally \{ holdStill = false; \}/.test(mapTurn) && (mapSrc83.match(/holdStill = true;/g) || []).length === 4 && (mapSrc83.match(/finally \{ holdStill = false; \}/g) || []).length === 2 && (mapSrc83.match(/holdStill = still;/g) || []).length === 2 /* 날이 바뀔 때 · 층 줄이 설 때 · 길 안내 중 글줄이 늘거나 줄 때(R89) · 걷는 중에 날이 바뀐 뒤 그릴 때 */
    && /onclick: \(\) => pickTrailDay\(dayChips\.get\(k\)\?\.today \? '' : k\)/.test(mapSrc83) && !/goBox|goTo|scroll|recenter|setCam/.test(mapTurn),
    '지도 화면: 켠 채 자정을 넘기면 「오늘」을 다시 센다(화면으로 돌아올 때 · 다음 자정에 한 번 울리는 시계, 되풀이 시계 없음, web/dayturn.js 한 곳). 그때 걸은 길 글과 갈 곳의 오늘 차례를 다시 적고 지도는 옮기지 않으며, 「오늘」이라고 적힌 칩을 누른 것은 오늘을 따라간다');
  // 하루 한 줄 · 가기 전 준비도 같은 길로 날짜를 다시 본다. 하루 한 줄의 칸은 한 날을 맡고, 날이 바뀌면 어제 줄을 건드리지 않고 새 날로 옮긴다(쓰는 중이면 쓰기 시작한 날에 남긴다).
  // 폰에 적는 꼴({ 날짜: 글 })은 그대로다: 지난 날의 줄을 지우거나 옮겨 적는 코드가 없다(적는 곳은 칸이 맡은 날 하나).
  const recSrc = await readFile(join(dist, 'views/record.js'), 'utf8'), prepSrc = await readFile(join(dist, 'views/prep.js'), 'utf8');
  const users = [];
  for (const f of swFiles.filter((x) => x.endsWith('.js') && !x.startsWith('vendor/maplibre/'))) { const src = await readFile(join(dist, f), 'utf8').catch(() => ''); if (/watchDayTurn\(/.test(src) && f !== 'dayturn.js') users.push(f); }
  check(users.sort().join() === 'views/find.js,views/floormap.js,views/map.js,views/prep.js,views/record.js,views/trip.js' && swFiles.includes('dayturn.js')
    && /let day = today\(\);/.test(recSrc) && /for \(const kind of \['focus', 'pointerdown', 'blur'\]\) mine\.addEventListener\(kind, turn\);/.test(recSrc) && !/addEventListener\('(keydown|beforeinput)'/.test(recSrc.slice(0, recSrc.indexOf('function form(')))
    && /if \(unsaved && !keepLine\(\)\) \{ paintMine\(now\); return; \}/.test(recSrc) && /if \(now !== day && Date\.now\(\) - typedAt >= WRITING && !getFuture\(\)\[now\]\) \{/.test(recSrc) && (recSrc.match(/\bday = /g) || []).length === 3 && /day = now;\s+typedAt = 0;\s+known = getFuture\(\)\[day\] \|\| '';\s+mine\.value = known;/.test(recSrc) && (recSrc.match(/setFuture\(/g) || []).length === 1 && (recSrc.match(/delete future\[/g) || []).length === 1 && /else delete future\[day\];/.test(recSrc)
    && /watchDayTurn\('record', \(\) => \{\s+if \(!page\.isConnected\) return false;/.test(recSrc)
    && /let today = todayKey\(\);/.test(prepSrc) && /function paintBody\(\) \{\s+today = todayKey\(\);/.test(prepSrc) && /watchDayTurn\('prep', dayLook\);/.test(prepSrc)
    && !/scrollTo\(0, 0\)|select\(|showChip|tabsBox/.test(prepSrc.slice(prepSrc.indexOf('const dayLook = () => {'), prepSrc.indexOf("watchDayTurn('prep', dayLook);"))),
    `날이 바뀐 것을 알아채는 길은 앱에 하나이고 여섯 화면이 쓴다(${users.join(' ')}): 하루 한 줄은 칸이 맡은 날에만 적고(지난 날의 줄을 지우거나 옮기지 않는다, 글이 들어오는 도중에는 칸을 바꾸지 않는다, 맡은 날을 옮기는 곳은 둘뿐이다: 그 날의 줄을 칸에 읽어 오며 옮기거나, 글이 먼저 들어온 때 빈 날로만 옮긴다), 가기 전 준비는 갈래의 속만 다시 그린다(칩 줄 · 쪽 자리 그대로)`);
  const sends = /fetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|import\(/;
  const trailUse = mapSrc83.split('\n').filter((l) => /trail/i.test(l) && sends.test(l));
  const others = [];
  for (const f of swFiles.filter((x) => x.endsWith('.js') && !['views/map.js', 'motion.js', 'sw.js'].includes(x))) { const src = await readFile(join(dist, f), 'utf8').catch(() => ''); if (/trail\.v1/.test(src)) others.push(f); }
  const storeTrail = (await readFile(join(dist, 'store.js'), 'utf8')).split('\n').filter((x) => /trail\.v1/.test(x)); // 있는지 묻기 · 전부 지운 때 남기기, 두 줄뿐
  check(!/^import /m.test(moSrc) && !sends.test(moSrc) && !/localStorage|navigator\.|document\.|window\./.test(moSrc) && trailUse.length === 0 && mapSrc83.includes("save('trail.v1', trail)") && mapSrc83.includes("load('trail.v1', null)") && others.join() === 'store.js'
    && storeTrail.length === 2 && storeTrail[0] === "export const hasTrail = () => Object.keys(load('trail.v1', null)?.days || {}).length > 0;" && storeTrail[1].trim() === "save('trail.v1', { days: {}, cleared: Date.now() });",
    `위치 · 걸은 길을 밖으로 보내지 않는다: 셈 모듈(motion.js)은 불러오는 것도 보내는 것도 없고, 걸은 길은 폰 저장소(trail.v1)에만 적으며 다른 파일은 그것을 읽지 않는다 (store.js가 있는지 묻기와 전부 지운 때 남기기 두 줄만)`);
  // 누르기 전에는 위치를 묻지 않는다: 지켜보기를 거는 곳은 하나, 그것을 켜는 곳은 따라가기 단추와 길 안내 시작뿐.
  const asks = (mapSrc83.match(/watchPosition\(/g) || []).length, starts = (mapSrc83.match(/startFollow\(\)/g) || []).length;
  let askers = 0;
  for (const f of swFiles.filter((x) => x.endsWith('.js') && !x.startsWith('vendor/maplibre/'))) { const src = await readFile(join(dist, f), 'utf8').catch(() => ''); if (/watchPosition\(/.test(src)) askers += 1; }
  check(asks === 1 && askers === 1 && starts === 3 && /followButton\.addEventListener\('click', \(\) => \(following \? followQuit\(\) : nav \? followNav\(true\) : startFollow\(\)\)\)/.test(mapSrc83) && mapSrc83.includes("followOff.addEventListener('click', () => followQuit())") && /function followQuit\(\) \{\s+stopFollow\(/.test(mapSrc83),
    `위치 지켜보기를 거는 곳은 한 곳(views/map.js)이고, 켜는 것은 따라가기 단추와 길 안내 시작뿐이다. 끄기는 한 번(지도 위 끄기 · 판 속 단추)`);
  check(mapSrc83.includes("const ROUGH_NOTE = '안쪽은 어림 — 가까운 부스 번호를 적으면 맞춰요'") && mapSrc83.includes('화면을 끄거나 다른 앱으로 가면 따라가기가 멈춰요') && mapSrc83.includes("document.addEventListener('visibilitychange'") && /prefers-reduced-motion: reduce/.test(mapSrc83),
    '정확도가 나쁠 때의 말(안쪽은 어림 — 부스 번호) · 화면을 끄면 멈춘다는 말이 화면에 있고, 화면이 뒤로 가면 지켜보기를 풀며, "움직임 줄이기"를 켠 폰에서는 미끄러지지 않는다');
  // 홀 안팎의 사실: CES 공식 안내에서 읽은 것만, 본 날과 함께, 글로만(자리를 모르니 지도에 찍지 않는다).
  const pl83 = JSON.parse(await readFile(join(dist, 'data/places.json'), 'utf8'));
  const keys83 = new Set(pl83.places.map((p) => p.k));
  const facts83 = pl83.inside?.facts || [];
  check(facts83.length >= 15 && facts83.every((f) => Array.isArray(f[0]) && f[0].length && f[0].every((k) => keys83.has(k)) && f[1] && f[2] && (f.length === 3 || (f.length === 4 && f[3]))) && /^\d{4}-\d{2}-\d{2}$/.test(pl83.inside.read)
    && pl83.inside.source.split(' · ').every((u) => u.startsWith('https://www.ces.tech/')) && !/\.inside\b/.test(m3Src83) && mapSrc83.includes('places.inside?.facts') && mapSrc83.includes('insideNote(inside, places.inside.read)') && (await import('../web/floors.js')).insideNote([[[], '갈래', '글']], '날').startsWith('CES 공식 안내에서 읽었어요 (날)'),
    `홀 안팎의 사실 ${facts83.length}줄은 CES 공식 안내(ces.tech)에서 읽은 것이고(제 출처를 단 ${facts83.filter((f) => f[3]).length}줄은 그 출처를 카드에 적는다) 본 날(${pl83.inside?.read})과 함께 장소 카드에 글로만 보인다(자리를 몰라 지도에 찍지 않는다)`);
  check(!/motion\.js/.test(m3Src83) && m3Src83.includes('setMe:') && m3Src83.includes('moveMe:') && m3Src83.includes('const standMe ='), '3D 지도는 「나」를 그리기만 한다(걷는 사람 · 탄 것 · 흐린 어림): 가르기 셈을 불러오지 않는다');
}
const missing = mustCache.filter((f) => !swFiles.includes(f));
const gone = [];
for (const f of swFiles) if (f !== './' && !(await exists(f))) gone.push(f);
check(missing.length === 0 && gone.length === 0, `서비스 워커가 담아 둘 파일 ${swFiles.length}개 (빠진 것 ${missing.join(' ') || '없음'} · 없는 파일 ${gone.join(' ') || '없음'})`);
// 보드와 테스터 안내: 같은 주소 아래에 열리지만 앱이 미리 담지 않고, 서비스 워커가 앱 화면으로 돌려주지도 않는다.
{
  const outside = swFiles.filter((f) => f.startsWith('board/') || f.startsWith('testers/'));
  const boardOk = (await exists('board/index.html')) && (await exists('board/board-data.js')) && (await exists('board/board.single.html'));
  check(boardOk && outside.length === 0 && sw.includes("const OUTSIDE = ['board/', 'testers/']") && sw.includes('if (OUTSIDE.some(') && sw.includes('inside.startsWith(dir))) return;'), `보드가 /board/에 있고, 서비스 워커는 보드 · 테스터 안내를 미리 담지 않으며(${outside.length}개) 앱 화면으로 돌려주지도 않는다`);
  const boardData = await readFile(join(dist, 'board/board-data.js'), 'utf8');
  const win = {};
  new Function('window', boardData)(win);
  const BD = win.BOARD;
  const reqNos = BD.elements.filter((e) => e.t === 'requirement').map((e) => e.no);
  const wantNos = [...Array.from({ length: 14 }, (_, i) => `R${18 + i}`).filter((no) => !['R25', 'R29', 'R30', 'R31'].includes(no)), 'R40', 'R41'];
  const frontText = JSON.stringify(BD.elements.filter((e) => e.f === 'v_big' || e.f === 'v_flow'));
  const frontWords = ['날마다 쓸 시간', '내 일정', '추천', '길 안내', '이벤트 부스', '명함 알림', '듣기', '녹음 알림', '대화 칸'];
  check(wantNos.every((no) => reqNos.includes(no)) && !reqNos.includes('R25') && !reqNos.includes('R39') && frontWords.every((w) => frontText.includes(w)) && Object.keys(BD.objectMap.objects).length >= 20 && BD.usecases.length >= 7 && BD.usecases.every((u) => !u.prop), `보드에 깊게 4 ~ 7이 보인다: 앞면 두 장에 낱말 ${frontWords.length}개, 뒷면에 요구 ${reqNos.length}개(R18 ~ R31(R25 · R29 ~ R31 제외) · R40 · R41, 지운 요구는 없다) · 객체 ${Object.keys(BD.objectMap.objects).length}개 · 순서도 ${BD.usecases.length}개`);
  const guide = await readFile(join(dist, 'testers/index.html'), 'utf8').catch(() => '');
  const guideWords = ['홈 화면에 추가', '비행기 모드', '내 기록', '만난 사람', '이 폰의 내 자료 지우기', '되돌리기', '명함 QR', '기본 카메라', '첫 화면', '안드로이드 크롬', '아이폰 사파리', '이름과 연락처는 적지 않는다', '일정은 바뀔 수 있', 'data-copy'];
  check(guideWords.every((w) => guide.includes(w)) && !/<input|<form|type="email"|type="tel"/.test(guide) && guide.includes('href="../app.css"') && !/설정 탭의|일기 탭|갈 곳 탭|홈의/.test(guide), `테스터 안내가 /testers/에 있다: 확인할 것 열 · 폰 둘 · 복사할 글, 이름과 연락처를 받는 칸이 없고 뺀 화면(설정 · 일기 · 갈 곳 탭 · 홈)을 가리키지 않는다`);
  // 안내에 적은 단추 · 글귀가 앱에 그대로 있는지 (앱의 글이 바뀌면 안내도 고친다).
  const appText = (await Promise.all(['setrows.js', 'views/card.js', 'cardstage.js', 'views/map.js', 'views/find.js', 'views/record.js', 'views/got.js', 'views/interpret.js', 'record-mine.js', 'people-ui.js', 'cardkeep.js', 'offline.js', 'index.html'].map((f) => readFile(join(dist, f), 'utf8')))).join('\n');
  const labels = ['명함 만들기', '명함 고치기 끝', '지도로', '보여 주기', 'QR만 크게', '내려받기', '명함 고치기', '다 담았어요', '새 판이 있어요', '전체 지도 보기', '내가 고른 회사', '갈 회사 고르기', '더 보기', '구글맵으로 길 찾기', '되돌리기', '☆ 고르기', '★ 고름 · 빼기', '길 안내 시작', '차례', '맞추기', '따라가기 켜기', '걸은 길 지우기', '기록 쓰기', '폰에 남기기', '이 기록 지우기', '사진을 넣거나 한 칸은 적어 주세요.', '기록 옮기기', '파일로 받기', '만난 사람', '이 폰의 내 자료 지우기', '한 번 더 누르면 모두 지워요', '연락처에 저장', '글자 크기', '클로드 열기', '통역 · 말로 이야기하기'];
  const missingLabels = labels.filter((l) => !appText.includes(l) || !guide.includes(l.replace(/&/g, '&amp;')));
  // 내 기록 맨 아래(지우기 · 만난 사람): 보내기 묶음에는 만난 사람이 안 들고, "파일로 받기"에만 든다. 지우면 켜 둔 지도도 들고 있던 길을 버린다.
  const mineSrc = await readFile(join(dist, 'record-mine.js'), 'utf8'), storeSrc = await readFile(join(dist, 'store.js'), 'utf8'), mapSrc2 = await readFile(join(dist, 'views/map.js'), 'utf8'), bundleSrc = await readFile(join(dist, 'diary.js'), 'utf8');
  check(/dropAllAudio\(/.test(mineSrc) && /clearMine\(/.test(mineSrc) && /people: getPeople\(\)/.test(mineSrc) && !/people/i.test(bundleSrc) && !/fetch\(|sendBeacon|innerHTML/.test(mineSrc) && /ces-wiped/.test(storeSrc) && /ces-wiped/.test(mapSrc2) && /dropWhere\(\)/.test(mapSrc2),
    '내 기록 맨 아래: 만난 사람은 "파일로 받기"에만 들고 보내기 묶음에는 없다. 지우면 녹음 · 사진 칸과 폰의 내 자료를 같이 비우고 켜 둔 지도에도 알린다');
  check(missingLabels.length === 0, `테스터 안내에 적은 단추와 글귀 ${labels.length}개가 앱과 안내에 그대로 있다 (없는 것: ${missingLabels.join(' / ') || '없음'})`);
  const daysJs = await readFile(join(dist, 'views/days.js'), 'utf8');
  const planJs = await readFile(join(dist, 'views/plan.js'), 'utf8');
  check(daysJs.includes('일정은 바뀔 수 있어요 — 운영팀 안내가 먼저') && planJs.includes('일정은 바뀔 수 있어요 — 운영팀 안내가 먼저'), '시간과 일정 · 동선 화면에 "일정은 바뀔 수 있어요 — 운영팀 안내가 먼저"가 보인다');
}
const manifest = await json('manifest.webmanifest');
let iconsOk = manifest.display === 'standalone' && manifest.icons.length >= 2;
for (const icon of manifest.icons) iconsOk = iconsOk && (await exists(icon.src));
check(iconsOk, '홈 화면에 추가: 매니페스트와 아이콘이 있다');
// 하루에 볼 만큼만: 사람마다 정한 수를 넘으면 다음 날로 넘긴다. 내가 정한 날짜는 옮기지 않는다.
{
  const all0 = ['b', 'e', 'f', 'd', 'a', 'c', 'g', 'h'].map((id) => ({ id, day: 0 }));
  const show = (r) => r.items.map((it) => `${it.id}${it.day}`).join(' ');
  const two = fillDays(all0, firstBooth, walkTable, 2);
  const kept = fillDays([{ id: 'f', day: 1 }, { id: 'g', day: 1 }, { id: 'a', day: 0 }, { id: 'h', day: 0 }], firstBooth, walkTable, 2);
  const none = fillDays(all0, firstBooth, walkTable, 0);
  const roomy = fillDays(all0, firstBooth, walkTable, 10);
  check(show(two) === 'a1 h1 c2 b2 d3 e3 f4 g4' && two.filled === 8 && two.moved === 2 && two.over === 0 && show(kept) === 'f1 g1 a2 h2' && kept.moved === 2 && show(none) === show(roomy) && none.moved === 0 && roomy.moved === 0, `하루에 볼 만큼만: 하루 2곳이면 ${show(two)} (제 날에 먼저 넣고, 넘친 곳만 자리가 있는 날로), 정한 날짜는 그대로`);
}
const cats = await json('data/categories.json');
check(cats.groups.length === 7 && ['stu', 'job', 'ret', 'mid'].every((k) => cats.audiences[k].length > 0), `분야 묶음 ${cats.groups.length}개 · 네 태그마다 먼저 보일 분야가 있다${cats.audiencesDraft ? ' (초안)' : ''}`);

// 세션 일정 (R32): 공식 일정을 날짜별로 보고 · 낱말로 찾고 · 내 일정에 넣고 뺀다. 넣으면 동선이 그 시간을 비운다. 값은 지어낸 것이다.
{
  const ses = await import('../web/sessions.js');
  const { capacity, eventsOn, hoursFor } = await import('../web/days.js');
  const mk = (id, date, from, to, title, place, topics, track, live) => ({ id, date, from, to, title, place, topics, track, live, url: `https://www.ces.tech/schedule/sample-${id}/` });
  const fake = {
    v: '2026-11-21T00:00:00Z', source: { ko: 'CES 공식 일정', url: 'https://www.ces.tech/schedule/' }, zone: '라스베이거스 시각', days: ['2027-01-06', '2027-01-07'], skipped: 0,
    items: [
      mk('a0000001', '2027-01-06', '11:00', '11:40', 'Keynote - Sample Mobility', 'LVCC, West Hall, Level 2, W232', ['Artificial Intelligence', 'Robotics'], 'Research Summit', true),
      mk('a0000002', '2027-01-06', '09:00', '09:40', 'Sample Health Talk', '', ['Health'], 'Health Stage', false),
      mk('a0000003', '2027-01-07', '14:00', '14:40', 'Sample Retail Panel', 'ARIA, Level 2', ['Retail'], 'Retail', false),
      { ...mk('a0000004', '2027-01-07', '15:00', '14:00', 'Backwards', '', [], '', false) },
      { ...mk('a0000005', '2027-01-07', '10:00', '10:30', 'Not official', '', [], '', false), url: 'https://example.com/x' },
    ],
  };
  const cleaned = ses.clean(fake);
  check(cleaned?.items.length === 4 && ses.clean(null) === null && ses.clean({ v: fake.v, items: [] }) === null && ses.clean({ items: fake.items }) === null, '세션 일정: 공식 주소가 아닌 줄은 빼고, 비었거나 꼴이 틀린 자료는 받지 못한 것으로 본다');
  check(ses.daysOf(cleaned.items).join(' ') === '2027-01-06 2027-01-07' && ses.onDay(cleaned.items, '2027-01-06').map((s) => s.id).join(' ') === 'a0000002 a0000001', '세션 일정: 날짜별로 시간 차례로 보인다');
  check(ses.search(cleaned.items, 'robotics').length === 1 && ses.search(cleaned.items, 'robotics research').length === 1 && ses.search(cleaned.items, 'west retail').length === 0 && ses.search(cleaned.items, 'ARIA').length === 1 && ses.search(cleaned.items, '  ').length === 4, '세션 일정: 낱말로 찾는다 (제목 · 곳 · 트랙 · 주제, 낱말이 모두 들어 있는 것)');
  check(ses.recommend(cleaned.items, [{ name: '로봇', cats: ['Robotics'] }]).map((s) => s.id).join('') === 'a0000001' && ses.recommend(cleaned.items, []).length === 0, '세션 일정: 주제 판의 이름과 분야로 공식 세션을 추천한다');
  const a = cleaned.items.find((s) => s.id === 'a0000001');
  const base = capacity(hoursFor('2027-01-06', {}, info), [], 30);
  const put = ses.toggle(a, []);
  const withIt = capacity(hoursFor('2027-01-06', {}, info), eventsOn(put.events, '2027-01-06'), 30);
  const twice = ses.toggle(a, put.events);
  const again = ses.toggle(a, ses.toggle(a, put.events).events);
  const bad = ses.toggle({ ...a, id: 'bad', to: '10:00' }, []);
  check(put.added === true && put.events.length === 1 && put.events[0].id === 'ses-a0000001' && put.events[0].name === a.title && put.events[0].place === a.place && eventsOn(put.events, '2027-01-06').length === 1 && withIt < base && twice.added === false && twice.events.length === 0 && again.events.length === 1 && bad.added === null, `세션 일정: 내 일정에 넣으면 동선이 그 시간을 비우고(들어가는 곳 ${base} → ${withIt}), 다시 누르면 빠지고, 시간이 틀린 줄은 넣지 않는다`);
  const firstScreen = ['app.js', 'store.js', 'data.js', 'offline.js', 'notify.js', 'alerts.js', 'dom.js', 'views/map.js', 'views/card.js'];
  let leaked = [];
  for (const f of firstScreen) if (/^\s*import[^(\n]*sessions/m.test(await readFile(join(dist, f), 'utf8'))) leaked.push(f);
  check(leaked.length === 0 && !/views\/sessions\.js/.test(await readFile(join(dist, 'app.js'), 'utf8')), '세션 일정: 첫 화면 조각에 고정 import가 없다(세션 화면은 앱에서 뺐다)');
  if (await exists('data/sessions.json')) {
    const real = ses.clean(await json('data/sessions.json'));
    const ds = real ? ses.daysOf(real.items) : [];
    check(!!real && real.items.length > 0 && ds.every((d) => /^2027-01-/.test(d)) && real.items.every((s) => /^https:\/\/www\.ces\.tech\/schedule\//.test(s.url) && ses.asEvent(s)) && /^https:\/\/www\.ces\.tech\//.test(real.source.url), `세션 일정 자료: ${real?.items.length}개 · 날짜 ${ds.length}일 · 모두 공식 주소 · 내 일정으로 바꿀 수 있다 (받은 날짜 ${real?.v})`);
  } else {
    check(true, '세션 일정 자료(data/sessions.json)가 이번 판에는 없다: 공식 일정을 받지 못한 날이다. 화면은 "받지 못했다"를 보이고 앱은 그대로 열린다');
  }
  check(/받아 두지 못했어요/.test(await readFile(join(dist, 'views/sessions.js'), 'utf8')), '세션 일정: 받지 못한 날에는 못 받았다고 보인다 (짐작해서 채우지 않는다)');
}

// 마무리 셋(11/22): ① 1/5 사전 일정 날짜 ② 회사 카드의 "이 회사 세션"과 부스 자리마다 한 줄 ③ 설정의 "이 폰의 내 자료 지우기".
{
  const D = await import('../web/days.js');
  const Rt = await import('../web/route.js');
  const Sh = await import('../web/share.js');
  const S = await import('../web/sessions.js');
  const pre = info.show.pre?.[0];
  const list = D.dayList(info);
  check(pre?.date === '2027-01-05' && isCes(pre.source) && /^\d{4}-\d\d-\d\d$/.test(pre.source.read) && list.map((d) => `${d.key}:${d.date.slice(5)}`).join(' ') === '5:01-05 1:01-06 2:01-07 3:01-08 4:01-09' && D.dayKeyOf(info, '2027-01-05') === 5 && D.dayKeyOf(info, '2027-01-06') === 1 && D.dayKeyOf(info, '2027-01-04') === null && D.dayByKey(info, 5)?.pre === true && D.dayByKey(info, 0) === null && info.show.days.length === 4,
    '날짜 칩: 1/5(화) 사전 일정이 맨 앞에 더해진다 (번호는 5, 전시 날 1 ~ 4는 그대로). 1/4는 넣지 않는다');
  const none = () => null;
  const tbl = new Map();
  const sorted = Rt.sortRoute([{ id: 'a', day: 2 }, { id: 'b', day: 5 }, { id: 'c', day: 0 }, { id: 'd', day: 1 }], none, tbl).map((it) => it.id).join('');
  const nx = Rt.nextStop([{ id: 'a', day: 2 }, { id: 'b', day: 5 }, { id: 'c', day: 0 }], undefined)?.id;
  const filled = Rt.fillDays([{ id: 'a', day: 5 }, { id: 'b', day: 0 }, { id: 'c', day: 0 }], none, tbl, [0, 1, 1, 1, 1]);
  const five = Sh.readCode(Sh.planCode([{ id: 'abcdefg1234', day: 5 }]), ['abcdefg1234']);
  check(sorted === 'bdac' && nx === 'b' && filled.items.find((it) => it.id === 'a').day === 5 && filled.items.every((it) => it.day >= 1) && five[0]?.day === 5 && Sh.planCode([{ id: 'abcdefg1234', day: 5 }]).endsWith('.5'),
    '1/5를 쓰는 곳: 동선 차례(1/5가 맨 앞 · 미정이 맨 뒤) · 다음 갈 곳 · 날짜 채우기(1/5에 넣은 곳은 그대로) · 나눈 코드가 5번 날짜를 지킨다');

  // 이 회사 세션: 세션 제목이 스스로 밝힌 이름이 회사 이름과 같을 때만 잇는다. 이름이 제목 속에 들어 있다는 것만으로는 잇지 않는다.
  const ses = (id, title) => ({ id, date: '2027-01-06', from: '09:00', to: '09:40', title, place: 'ARIA, Level 1', url: `https://www.ces.tech/schedule/${id}/` });
  const idx = S.indexByParty([
    ses('s1', 'Tech Trends 2027: Humans x Machines, presented by Deloitte'),
    ses('s2', 'Never Stop the Line: Agentic AI for Factories (Deloitte and SymphonyAI)'),
    ses('s3', 'Physical AI From Concept to Production, presented by NVIDIA'),
    ses('s4', 'Keynote - CTA State of the Industry Address and Stellantis Keynote'),
    ses('s5', 'Keynote - Waymo Keynote'),
    ses('s6', 'The Future of Robot Navigation'),
    ses('s7', 'Event - CTA Women in Tech Brunch, hosted by CTA, The Female Quotient & Black Girl Ventures'),
  ]);
  const ids = (name) => S.forCompany(idx, name).map((s) => s.id).join(' ');
  check(ids('Deloitte') === 's2 s1' && ids('NVIDIA Corporation') === 's3' && ids('Stellantis') === 's4' && ids('Waymo Inc.') === 's5' && ids('The Female Quotient') === 's7'
    && ids('The Future') === '' && ids('Circular') === '' && ids('AI') === '' && ids('SymphonyAI') === 's2' && ids('') === '' && S.nameKey('BXRX Inc.') === 'bxrx' && S.nameKey('DEPT®') === 'dept' && S.whenWhere(ses('x', 't')) === '1/6 (수) 9:00 ~ 9:40 · ARIA, Level 1' && S.whenWhere({ ...ses('x', 't'), place: '' }).endsWith('장소 미정'),
    '이 회사 세션: 제목이 밝힌 이름(presented by · hosted by · 끝의 괄호 · 기조연설)이 회사 이름과 같을 때만 잇는다. 제목 속에 이름이 든 것("The Future"…)이나 짧은 이름은 잇지 않는다');
  const extraJs = await readFile(join(dist, 'company-extra.js'), 'utf8');
  const mapJs = await readFile(join(dist, 'views/map.js'), 'utf8');
  const planJs2 = await readFile(join(dist, 'views/plan.js'), 'utf8');
  check(!/sessionBlock\(/.test(mapJs) && /boothLines\(row\[7\]/.test(mapJs) && /sessionBlock\(nameOf\(id\), \{ compact: true \}\)/.test(planJs2) && extraJs.includes('이 회사 강연 ${list.length}개') && /boothLines\(row\?\.\[7\]/.test(planJs2) && /import\('\.\/sessions\.js'\)/.test(extraJs) && !/^import[^(\n]*sessions\.js/m.test(extraJs) && /hidden: true/.test(extraJs) && /\.length < 2\) return null/.test(extraJs) && /\.pick-row/.test(await readFile(join(dist, 'app.css'), 'utf8')),
    '회사 카드: 부스 자리마다 한 줄(지도 · 갈 곳). "이 회사 강연" 칸은 갈 곳 카드에만(지도 카드에서는 뺐다). 강연 셈은 누를 때 불러오고, 맞는 강연이 없으면 줄을 숨긴다');

  // 이 폰의 내 자료 지우기: ces2027. 열쇠만 지우고(앱 껍데기 캐시는 그대로), 두 번 확인하고, 먼저 내보내기를 권한다.
  const mem = () => { const m = new Map(); return { get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), getItem: (k) => (m.has(k) ? m.get(k) : null) }; };
  const ls = mem(), ss = mem();
  for (const k of ['ces2027.profile.v1', 'ces2027.diary.v1', 'ces2027.people.v1', 'ces2027.interests.v1', 'ces2027.theme.v1', 'other.app']) ls.setItem(k, '1');
  ls.setItem('ces2027.profile.v1', JSON.stringify({ nick: '물개', tag: 'stu', line: '', linkedin: 'jaeyeup-lee', github: 'octocat', discord: 'seal.bot' }));
  const linkedinKept = () => [...Array(ls.length).keys()].some((i) => /jaeyeup-lee/.test(ls.getItem(ls.key(i)) || ''));
  const linkedinBefore = linkedinKept();
  ss.setItem('ces2027.introLater', '1'); ss.setItem('keep', '1');
  Object.defineProperty(globalThis, 'localStorage', { value: ls, configurable: true });
  Object.defineProperty(globalThis, 'sessionStorage', { value: ss, configurable: true });
  const { clearMine, getNav, setNav, NAV_KEEP } = await import('../web/store.js');
  // 길 안내 중인 곳(R45): 같은 꼴의 열쇠에 가던 곳과 본 때만 남고, 오래됐거나 시계가 거꾸로 간 것은 없는 것으로 읽고, 끝내면 칸이 지워진다.
  {
    const key = 'ces2027.nav.v1', put = (at) => ls.setItem(key, JSON.stringify({ id: 'stop:x', key: 'LVCC_N|1', at }));
    setNav({ id: 'stop:x', key: 'LVCC_N|1', name: '회사', spot: { x: 1, z: 2 } });
    const only = Object.keys(JSON.parse(ls.getItem(key))).join(), live = getNav()?.id === 'stop:x';
    put(Date.now() - NAV_KEEP - 1000); const old = getNav();
    put(Date.now() + 3600e3); const ahead = getNav();
    put('어제'); const broken = getNav();
    // 시계가 조금(5분까지) 뒤로 맞춰진 것은 봐준다.
    put(Date.now() + 4 * 60e3); const slip = getNav()?.id; put(Date.now() + 6 * 60e3); const slipFar = getNav();
    check(slip === 'stop:x' && slipFar === null, '길 안내(R45): 시계가 4분 뒤로 맞춰져도 안내가 남고, 6분이면 없는 것으로 읽는다');
    // 못 적었으면 옛 칸을 지운다: 앞에 가던 곳이 되살아나지 않는다.
    put(Date.now());
    const write = Object.getOwnPropertyDescriptor(ls, 'setItem');
    Object.defineProperty(ls, 'setItem', { value: () => { throw new Error('저장이 막혔다'); }, configurable: true, writable: true });
    const saved = setNav({ id: 'stop:y', key: 'LVCC_N|2' }), left = ls.getItem(key);
    if (write) Object.defineProperty(ls, 'setItem', write); else delete ls.setItem;
    check(saved === false && left === null, '길 안내(R45): 저장이 막힌 채 가던 곳을 바꾸면 옛 칸이 지워지고 거짓을 돌려준다');
    // 끈 따라가기: 껐을 때만 칸 하나가 더 붙고, 그 칸이 없는 옛 글도 읽힌다.
    setNav({ id: 'stop:x', key: 'LVCC_N|1', off: true }); const offOn = getNav()?.off === true && Object.keys(JSON.parse(ls.getItem(key))).join() === 'id,key,at,off';
    put(Date.now()); check(offOn && getNav()?.id === 'stop:x' && !getNav().off, '길 안내(R45 · R83): 끈 따라가기가 안내와 같이 남고, 그 칸이 없는 옛 글도 읽힌다');
    setNav(null); const gone = ls.getItem(key);
    check(only === 'id,key,at' && live && old === null && ahead === null && broken === null && gone === null && NAV_KEEP <= 6 * 3600e3,
      '길 안내 이어 가기(R45): 폰에는 가던 곳과 본 때만 남고(nav.v1), 오래된 것 · 깨진 것은 없는 것으로 읽으며, 끝내면 칸이 지워진다');
    setNav({ id: 'stop:x', key: 'LVCC_N|1' }); // 아래에서 "내 자료 지우기"가 같이 지우는지 본다
  }
  const cleared = clearMine();
  // 걸은 길 칸에는 지운 때 하나만 남는다(다른 창이 앞의 점을 다시 적지 못하게). 아래에서는 그 칸을 빼고 센다.
  check(/^\{"days":\{\},"cleared":\d+\}$/.test(ls.getItem('ces2027.trail.v1')), '이 폰의 내 자료 지우기: 걸은 길 칸에 지운 때 하나만 남고 길과 위치는 없다');
  ls.removeItem('ces2027.trail.v1');
  const settingsJs2 = await readFile(join(dist, 'views/settings.js'), 'utf8');
  const mineFn = settingsJs2.slice(settingsJs2.indexOf('function mineRow'), settingsJs2.indexOf('// 후기(R65)'));
  const storageFn = settingsJs2.slice(settingsJs2.indexOf('function storageRow'), settingsJs2.indexOf('// 일기 전부와 폰에 있는 대화를'));
  check(linkedinBefore && !linkedinKept() && ls.getItem('ces2027.profile.v1') === null && /linkedin: linkedin\.input\.value\.trim\(\)/.test(await readFile(join(dist, 'views/card.js'), 'utf8')),
    '이 폰의 내 자료 지우기: 링크드인은 명함과 같은 열쇠(profile.v1) 안에 있어 명함과 함께 지워진다');
  check(cleared === 7 && ls.length === 1 && ls.getItem('other.app') === '1' && ss.length === 1 && ss.getItem('keep') === '1'
    && mineFn.includes("'이 폰의 내 자료'") && mineFn.includes('downloadExport()') && mineFn.indexOf('const first') < mineFn.indexOf('const second') && mineFn.includes('clearMine()') && mineFn.includes("'#/'") && !/caches/.test(mineFn)
    && storageFn.includes("rowState('받아 둔 모델')") && !/저장 공간/.test(storageFn.replace(/이 브라우저는 크기를|저장 공간 비우기/g, '')) && /dropAllAudio/.test(settingsJs2),
    '설정 "이 폰의 내 자료 지우기": 두 번 확인(첫 확인에서 내보내기를 권한다) 뒤 ces2027. 자료만 지우고 처음 명함부터 다시 시작한다. 앱 파일(캐시)은 그대로고, "받아 둔 모델 비우기" 줄과 이름이 나뉘어 있다');
}

if (await exists('data/meta.json')) {
  const meta = await json('data/meta.json');
  const data = await json('data/exhibitors.json');
  const places = await json('data/places.json');
  check(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(meta.fetchedAt), `받은 날짜가 자료에 있다 (${meta.fetchedAt})`);
  check(meta.source === 'https://exhibitors.ces.tech/8_0/', '출처가 CES 공식 전시사 검색이다');
  check(data.n === data.ex.length && data.n === meta.exhibitors && data.n > 0, `전시사 ${data.n}곳`);
  check(places.places.every((p) => p.boothSpots === 'guess' || p.boothSpots === 'official'), `장소 ${places.places.length}곳마다 부스 자리가 짐작인지 적혀 있다`);
  check(!/[?&]key=/.test(JSON.stringify(places.mapsUrls)), '구글맵 주소는 키 없는 Maps URLs다');

  // 부스 자리 짐작: 장소가 정해진 부스는 모두 제 장소 모양 안에 놓여야 한다.
  const { boothSpots, spotOf } = await import('../web/spots.js');
  const { layout, inside } = await import('../web/geo.js');
  const { splitBooth } = await import('../web/route.js');
  const L = layout(places);
  const spots = boothSpots(places, data, await json('data/booth-spots.json'));
  let placed = 0, outside = 0;
  for (const row of data.ex) for (const b of row[7]) {
    const spot = spotOf(spots, b);
    if (!spot) continue;
    placed += 1;
    const p = L.list.find((x) => x.k === splitBooth(b).place);
    if (!inside([spot.x, spot.z], p.world)) outside += 1;
  }
  // 정식 배치도 자리: 적힌 부스는 그 자리를 쓰고, 나머지는 짐작 그대로다.
  const officialFile = await json('data/booth-spots.json');
  const someKey = [...spots.keys()].find((k) => k.startsWith('LVCC_N|'));
  const someCode = someKey.slice(someKey.indexOf('|') + 1);
  const withOfficial = boothSpots(places, data, { places: { LVCC_N: { [someCode]: [600, 700], 'nope': [1, 2], [someCode + 'x']: 'bad' } } });
  const moved = withOfficial.get(someKey);
  const expectAt = L.W('lvcc', 600, 700);
  let same = 0;
  for (const [k, v] of spots) { const w = withOfficial.get(k); if (k !== someKey && w.x === v.x && w.z === v.z && !w.official) same += 1; }
  check(moved.official === true && moved.x === expectAt[0] && moved.z === expectAt[1] && same === spots.size - 1 && withOfficial.size === spots.size, `정식 배치도 자리(data/booth-spots.json): 적힌 부스만 그 자리로 가고 나머지 ${same}개는 짐작 그대로다`);
  // 크기까지 적힌 정식 자리([x, z, 너비, 깊이]): 2D 네모 · 3D 상자가 같이 쓰는 칸이 그 자리 · 크기가 된다(R68).
  const sized = boothSpots(places, data, { places: { LVCC_N: { [someCode]: [600, 700, 9, 6] } } }).get(someKey);
  check(sized.official === true && sized.x === expectAt[0] && sized.z === expectAt[1] && sized.w === 9 && sized.d === 6, '정식 배치도 자리에 크기가 있으면 부스 칸이 그 너비 · 깊이가 된다 (9 × 6m)');
  const officialCount = Object.values(officialFile.places || {}).reduce((a, o) => a + Object.keys(o).length, 0);
  const saysOfficial = places.places.filter((p) => p.boothSpots === 'official').map((p) => p.k);
  check(saysOfficial.every((k) => Object.keys(officialFile.places?.[k] || {}).length > 0), `공식 자리라고 적은 장소 ${saysOfficial.length}곳에는 정식 자리가 들어 있다 (지금 정식 자리 ${officialCount}개)`);
  check(placed === meta.booths - meta.unplacedBooths && outside === 0, `부스 자리 짐작: ${placed}개가 제 장소 모양 안에 있다 (밖 ${outside})`);
  // 부스 칸(대략 네모, web/boothgrid.js): 같은 홀 안에서 겹치지 않고, 큰 홀은 한 변 3m 넘게, 홀 부스는 홀 안에 그린 회의실 자리를 비운다.
  {
    const bg = await import('../web/boothgrid.js');
    const counts = bg.countByPlace(spots);
    const halls = places.places.filter((p) => p.kind === 'hall').map((p) => p.k);
    let overlap = 0, inRoom = 0;
    const rooms = L.list.filter((p) => p.kind === 'room');
    for (const k of halls) {
      const list = [...spots].filter(([key]) => key.startsWith(`${k}|`)).map(([, v]) => v);
      for (let i = 0; i < list.length; i += 1) for (let j = i + 1; j < list.length; j += 1) { const a = list[i], b = list[j]; if (Math.abs(a.x - b.x) < (a.w + b.w) / 2 - 0.01 && Math.abs(a.z - b.z) < (a.d + b.d) / 2 - 0.01) overlap += 1; }
      for (const v of list) if (rooms.some((r) => inside([v.x, v.z], r.world))) inRoom += 1;
    }
    const sizes = Object.fromEntries(halls.map((k) => { const v = [...spots].find(([key]) => key.startsWith(`${k}|`))?.[1]; return [k, v ? Math.round(v.w * 10) / 10 : 0]; }));
    const big = ['LVCC_W', 'LVCC_N', 'LVCC_C', 'LVCC_S3', 'VEN_AD', 'VEN_G'];
    const segs = bg.segmentsOf(['14731', '14702', '14700', '14801', '15000']);
    const off = bg.boothBoxes(places, data, { places: { LVCC_N: { [someCode]: [600, -300], '10002': [610, -310, 12, 9] } } });
    const o1 = off.get(`LVCC_N|${someCode}`), o2 = off.get('LVCC_N|10002'), guessN = spots.get(`LVCC_N|${someCode}`);
    check(overlap === 0 && inRoom === 0 && big.every((k) => sizes[k] >= 3) && segs.map((x) => `${x.aisle}:${x.even.join('/')}|${x.odd.join('/')}`).join(' ') === '147:14700/14702|14731 148:|14801 150:15000|' && segs[2].group === 15
      && o1.official && o1.x === 600 && o1.w === guessN.w && (!o2 || (o2.official && o2.w === 12 && o2.d === 9)),
      `부스 칸(대략 네모): 홀 안 겹침 ${overlap} · 회의실 자리에 든 홀 부스 ${inRoom} · 한 변(m) ${big.map((k) => `${k} ${sizes[k]}`).join(' · ')} · 홀마다 칸 수 ${halls.map((k) => `${k} ${counts[k] || 0}`).join(' · ')}. 번호 → 통로 토막(짝수 한쪽 · 홀수 맞은편), 정식 자리는 그 자리(크기가 있으면 그 크기)로 바뀌어요`);
  }
  // 퐁텐블로 · 윈 · 앙코르의 층(장부 794): 한 호텔에 몰려 있던 부스가 빠짐없이 새 층으로 가고, 이름을 아는 방의 부스는 그 방 칸 안에 놓인다.
  {
    const fl = await import('../web/floors.js').catch(() => null);
    const raw = { FONT: new Set(), WYNN: new Set() };
    for (const row of data.ex) for (const b of row[7]) { const at = b.lastIndexOf('@'); raw[b.slice(at + 1)]?.add(b.slice(0, at)); }
    const floors = fl ? { FONT: fl.BUILDINGS[0], WYNN: fl.BUILDINGS[1] } : { FONT: ['FONT'], WYNN: ['WYNN'] };
    const now = {}, lost = [], stray = [], onTop = [];
    const rooms = places.indoor.rooms || [];
    for (const [old, codes] of Object.entries(raw)) for (const code of codes) {
      const spot = spotOf(spots, `${code}@${old}`);
      const k = splitBooth(`${code}@${old}`).place;
      if (!spot || !floors[old].includes(k)) { lost.push(code); continue; }
      (now[k] ||= []).push([code, spot]);
      if (spot.room && !rooms.some(([pk, , box]) => pk === k && inside([spot.x, spot.z], fl.roomPoly(box)))) stray.push(code);
    }
    // 같은 건물의 부스끼리 한 자리에 겹쳐 서지 않는다(가운데가 3m 넘게 떨어진다). 전에는 60m 높이에 바둑판으로 몰려 있었다.
    for (const list of Object.values(floors)) { const all = list.flatMap((k) => now[k] || []); for (let i = 0; i < all.length; i += 1) for (let j = i + 1; j < all.length; j += 1) if (Math.hypot(all[i][1].x - all[j][1].x, all[i][1].z - all[j][1].z) < 3) onTop.push(`${all[i][0]} / ${all[j][0]}`); }
    const n = (k) => (now[k] || []).length;
    const named = Object.values(now).flat().filter(([, s]) => s.room).length;
    check(fl && lost.length === 0 && stray.length === 0 && onTop.length === 0 && floors.FONT.reduce((a, k) => a + n(k), 0) === raw.FONT.size && floors.WYNN.reduce((a, k) => a + n(k), 0) === raw.WYNN.size && n('FONT') > 0 && n('WYNN_C') > 0 && n('WYNN_L') > 0 && n('WYNN_E') > 0 && n('WYNN_E2') > 0 && named >= 40,
      `퐁텐블로 · 윈의 층: 부스 글 퐁텐블로 ${raw.FONT.size}개 → ${floors.FONT.map((k) => `${k} ${n(k)}`).join(' · ')} / 윈 ${raw.WYNN.size}개 → ${floors.WYNN.map((k) => `${k} ${n(k)}`).join(' · ')}. 빠진 부스 ${lost.length} · 제 방 밖 ${stray.length} · 겹친 자리 ${onTop.length} · 방까지 아는 부스 ${named}`);
    const word = (room, official) => fl?.spotTag({ room, official });
    check(fl && word('sure') !== word() && word('rough') !== word() && word() === '자리는 짐작' && word(null, true) === '' && (places.indoor.booths || []).every(([k, , , , how]) => ['sure', 'rough', 'guess'].includes(how) && (how !== 'sure' || k.startsWith('WYNN')))
      && splitBooth('Wynn Encore Latour 2@WYNN').place === 'WYNN_C' && splitBooth('Fontainebleau Moonstone 1@FONT').place === 'FONT_2' && splitBooth('FT-12@FONT').place === 'FONT' && splitBooth('Wynn Encore Hospitality Suites 3@WYNN').place === 'WYNN' && splitBooth('Bachman@WYNN').place === 'WYNN' && splitBooth('14731@LVCC_N').place === 'LVCC_N' && fl.floorKey('WYNN|Latour') === 'WYNN_C|Latour' && fl.floorKey('LVCC_N|14731') === 'LVCC_N|14731',
      `폰에 남은 옛 기호(@FONT · @WYNN)도 새 층으로 읽히고, 방을 확인한 자리("${word('sure')}") · 사본에서 읽은 방("${word('rough')}") · 짐작("${word()}")을 다른 말로 보인다. "확인"은 호텔 배치도를 읽은 윈 · 앙코르에만 붙는다`);
  }
  const rows = core.loadIndex(await readFile(join(dist, 'data/search-index.txt')));
  check(rows === data.n, `찾기 색인의 줄 수가 전시사 수와 같다 (${rows})`);
  const names = (q) => core.search(q, 5).map((i) => data.ex[i][1]);
  const first = data.ex[0][1];
  check(core.search(first, 50).some((i) => data.ex[i][1] === first), `이름으로 찾는다 ("${first}")`);
  for (const q of ['samsung', '삼성', '로봇', '한국']) {
    const got = names(q);
    check(got.length > 0, `"${q}" → ${got.slice(0, 3).join(' · ') || '없음'}`);
  }
  check(core.search('', 5).length === 0, '빈 말은 0건');
  lines.push(`자료 | 전시사 ${meta.exhibitors} · 분야 ${meta.categories} · 나라 ${meta.countries} · 한국 ${meta.korea} · 부스 ${meta.booths} (장소 못 정함 ${meta.unplacedBooths}) · 색인 낱말 ${meta.indexWords} · 회사 소개 ${meta.companyIntro}`);
} else {
  lines.push('주의 | 전시사 자료가 없다 (공식 사이트에서 받지 못했다). 코어만 본다');
  const rows = core.loadIndex(new TextEncoder().encode('CESIDX 1 2\nalpha\t0\t1\nbeta\t1\t\n'));
  check(rows === 2 && String(core.search('al', 5)) === '0,1', '코어가 지어낸 색인으로 찾는다');
}

// 남의 명함 받기 · 만난 사람: 읽은 글 살피기 · 사람 만들기 · 같은 사람 합치기 · 카메라 읽기(꾸민 폰). 지어낸 값만 쓴다.
{
  const P = await import('../web/people.js');
  const S = await import('../web/scan.js');
  const ok = (t, h) => { const r = P.parseScan(t, h); return r.ok ? r.link : null; };
  const no = (t, h) => !P.parseScan(t, h).ok;
  const gh = ok('https://github.com/octocat/');
  const li = ok('https://kr.linkedin.com/in/jane-doe?trk=x');
  const dc = ok('https://discord.gg/AbC123');
  const web = ok('https://example.com/a/b/');
  check(gh?.kind === 'github' && gh.url === 'https://github.com/octocat' && ok('github.com/octocat')?.key === gh.key && ok('@octocat', 'github')?.key === gh.key && li?.kind === 'linkedin' && li.url === 'https://www.linkedin.com/in/jane-doe' && dc?.kind === 'discord' && web?.kind === 'web' && web.url === 'https://example.com/a/b', '남의 QR 살피기: 깃허브 · 링크드인 · 디스코드 · 웹 주소(https)를 받고, 주소를 가지런히 한다');
  check(ok('seal.bot', 'auto')?.kind === 'discord' && ok('seal.bot', 'discord')?.kind === 'discord' && ok('octocat', 'github')?.kind === 'github' && ok('my-name-1', 'auto')?.kind === 'github', '우리 앱의 QR 꼴(깃허브는 주소, 디스코드는 아이디 글자)을 그대로 받는다');
  check(['http://github.com/octocat', 'javascript:alert(1)', 'mailto:a@example.com', 'BEGIN:VCARD', 'https://user:pw@example.com/', 'https://localhost/', 'https://10.0.0.1/', 'data:text/html,hi', '', '   ', `https://example.com/${'a'.repeat(300)}`, 'a b c'].every((t) => no(t)), '받지 않는 글: http · javascript · mailto · 연락처 카드 · 비밀번호가 든 주소 · 짐작 못 할 주소 · 너무 긴 글 · 빈 글');
  check(ok('https://github.com.evil.example/octocat')?.kind === 'web' && ok('https://evilgithub.com/octocat')?.kind === 'web' && P.safeHref('http://example.com') === '' && P.safeHref('javascript:alert(1)') === '' && P.safeHref('https://example.com/x') === 'https://example.com/x', '이름만 닮은 주소(github.com.evil…)는 깃허브로 보지 않고, 저장된 주소도 열 때 https만 연다');
  const made = P.personFromScan('https://github.com/octocat', { nick: '  시험  ', met: '2027-01-06', company: '가짜회사', hint: 'auto' });
  check(made.ok && made.person.nick === '시험' && made.person.links.length === 1 && made.person.company === '가짜회사' && !P.personFromScan('http://x.example/', {}).ok, '읽은 글에서 사람 만들기');
  // 같은 사람 합치기
  const a = P.upsert([], { id: 'a1', nick: '가', links: [gh], met: '2027-01-07', note: '' });
  const b = P.upsert(a.list, { nick: '', links: [gh, dc], met: '2027-01-06', note: '로봇 이야기', company: '가짜회사', exId: 'x1' });
  const c = P.upsert(b.list, { nick: '다른 사람', links: [web], met: '2027-01-08' });
  check(a.merged === 0 && b.merged === 1 && b.list.length === 1 && b.person.id === 'a1' && b.person.nick === '가' && b.person.links.length === 2 && b.person.met === '2027-01-06' && b.person.note === '로봇 이야기' && b.person.exId === 'x1' && c.list.length === 2 && c.merged === 0, '같은 주소를 다시 읽으면 새 사람을 만들지 않고 먼저 있던 사람에 합친다 (주소는 겹치지 않게 늘고, 빈 칸은 채운다)');
  const edit = P.upsert(c.list, { ...c.list[1], links: [web, gh], nick: '합친 사람' });
  check(edit.list.length === 1 && edit.merged === 1 && edit.person.links.length === 3 && edit.person.nick === '합친 사람' && P.removePerson(edit.list, edit.person.id).length === 0, '고치다가 다른 사람의 주소를 넣으면 한 사람으로 합치고, 지우면 빠진다');
  // R61: 받자마자 적는 두 칸. 한 줄은 그 사람의 메모(note), 이름은 부르는 이름(nick)에 들어간다. 새 칸이 아니고 한도도 같다
  const who = c.list[1];
  const t1 = P.withTalk(c.list, who.id, { note: '  로봇 팔 데모 · 채용 물어봄  ' });
  const t2 = P.withTalk(c.list, who.id, { nick: ' 민수 ' });
  const t3 = P.withTalk(c.list, who.id, { note: '센서', nick: '수아' });
  check(t1 && t1.list.length === 2 && t1.person.note === '로봇 팔 데모 · 채용 물어봄' && t1.person.nick === who.nick && t1.person.id === who.id && Object.keys(t1.person).join() === Object.keys(who).join()
    && t2.person.nick === '민수' && t2.person.note === who.note && t3.person.note === '센서' && t3.person.nick === '수아'
    && P.withTalk(c.list, who.id, { note: '   ', nick: ' ' }) === null && P.withTalk(c.list, who.id) === null && P.withTalk(c.list, 'nobody', { note: '글' }) === null
    && P.withTalk(c.list, who.id, { note: 'x'.repeat(300), nick: 'y'.repeat(30) }).person.note.length === P.NOTE_MAX && P.withTalk(c.list, who.id, { nick: 'y'.repeat(30) }).person.nick.length === P.NICK_MAX && P.NOTE_MAX === 200 && P.NICK_MAX === 20,
  '받자마자 적는 두 칸: "무슨 대화를 했나" 한 줄은 그 사람의 메모, 이름은 부르는 이름에 들어가고(새 칸 없음), 비운 칸은 그대로 두며 둘 다 비었거나 없는 사람은 넣지 않는다. 한도는 고치기와 같은 200자 · 20자다');
  // R62: 링크드인 이틀. 팔로우함을 켜고 끄고, 이틀(48시간)이 지났는데 꺼진 사람만 세고, 닫은 날 · 같은 사람으로는 띠를 다시 띄우지 않는다
  {
    const AL = await import('../web/alerts.js');
    const at = (s) => new Date(s).getTime();
    const on = P.setFollowed(c.list, who.id, true, '2027-01-08');
    const off = P.setFollowed(on.list, who.id, false, '2027-01-09');
    const kept = P.upsert(on.list, { ...on.person, nick: '고친 이름' });
    check(on.person.followed === '2027-01-08' && off.person.followed === '' && P.setFollowed(c.list, 'nobody', true, '2027-01-08') === null && kept.person.followed === '2027-01-08'
      && P.makePerson({ id: 'x', followed: '2027-1-8', metAt: -5 }).followed === '' && P.makePerson({ id: 'x', metAt: -5 }).metAt === 0 && P.makePerson({ id: 'x', metAt: at('2027-01-06T09:00:00') }).metAt === at('2027-01-06T09:00:00')
      && P.upsert([{ ...P.makePerson({ id: 'o', links: [gh], metAt: 100 }) }], { links: [gh], metAt: 900 }).person.metAt === 100,
    '"링크드인 팔로우함"은 켠 날을 남기고 끄면 비운다. 고쳐 저장해도 그대로이고, 같은 사람을 다시 읽으면 처음 받은 때(metAt)가 남는다');
    const ps = [
      { id: 'a', met: '2027-01-06', metAt: at('2027-01-06T09:00:00'), followed: '' },
      { id: 'b', met: '2027-01-06', metAt: at('2027-01-06T09:00:00'), followed: '2027-01-07' },
      { id: 'c', met: '2027-01-07', metAt: at('2027-01-07T15:00:00'), followed: '' },
      { id: 'd', met: '2027-01-06', metAt: 0, followed: '' },
      { id: 'e', met: '', metAt: 0, followed: '' },
    ];
    const ids = (s) => AL.followOverdue(ps, at(s)).join();
    check(ids('2027-01-08T08:59:00') === 'd' && ids('2027-01-08T09:00:00') === 'a,d' && ids('2027-01-09T15:00:00') === 'a,c,d' && AL.followOverdue(null, 0).length === 0 && AL.FOLLOW_MS === 172800000,
      '이틀은 받은 순간부터 48시간이다(옛 사람은 만난 날 0시부터). 팔로우함이 있거나 만난 때를 모르면 세지 않는다');
    check(AL.followBand(['a'], null, '2027-01-08') === 1 && AL.followBand([], null, '2027-01-08') === 0 && AL.followBand(['a'], { date: '2027-01-08', ids: [] }, '2027-01-08') === 0
      && AL.followBand(['a'], { date: '2027-01-08', ids: ['a'] }, '2027-01-09') === 0 && AL.followBand(['a', 'c'], { date: '2027-01-08', ids: ['a'] }, '2027-01-09') === 2,
      '띠: 닫은 날에는 안 뜨고, 그 뒤에는 닫을 때 없던 사람이 새로 이틀을 넘겼을 때만 다시 뜬다(뜨면 모두 센다)');
    const appT = await readFile(join(dist, 'app.js'), 'utf8');
    check(!appT.includes('const near = !newer') && !appT.includes("'#/people/follow'") && !/people-store|people-ui|notify\.js|alerts\.js/.test(appT) && appT.includes("document.getElementById('update').hidden = !offline.band"),
      '탭 위 띠는 새 판 하나뿐이다(명함 이벤트 · 일기 · 링크드인 · 후기 띠는 그 화면과 함께 뺐다). 첫 화면 조각은 만난 사람 · 알림 조각을 읽지 않는다');
    // R65: 후기 1주일. 마지막 날 다음 날부터 7일 동안만, 닫은 날에는 안 뜬다. 날짜는 CES 마지막 전시일(자료의 show.to)이 기본값이고 설정에서 바꾼 날이 있으면 그 날.
    const rb = (last, closed, today) => AL.reviewBand(last, closed, today);
    check(JSON.stringify(AL.reviewWindow('2027-01-09')) === '{"from":"2027-01-10","to":"2027-01-16"}' && AL.REVIEW_DAYS === 7 && JSON.stringify(AL.reviewWindow('2027-01-28')) === '{"from":"2027-01-29","to":"2027-02-04"}' && AL.reviewWindow('2027-02-30') === null && AL.reviewWindow('') === null
      && rb('2027-01-09', null, '2027-01-09') === '' && rb('2027-01-09', null, '2027-01-10') === '2027-01-16' && rb('2027-01-09', null, '2027-01-16') === '2027-01-16' && rb('2027-01-09', null, '2027-01-17') === '' && rb('2027-01-09', null, '2027-01-05') === ''
      && rb('2027-01-12', null, '2027-01-10') === '' && rb('2027-01-12', null, '2027-01-13') === '2027-01-19' && rb('2027-01-12', null, '2027-01-20') === '' && rb(null, null, '2027-01-10') === '' && rb('2027-01-09', null, 'x') === '',
      '후기 1주일: 마지막 날 다음 날부터 일곱째 날까지만 띠를 보인다(1/9면 1/10 ~ 1/16, 1/9 · 1/17에는 없다). 날을 바꾸면 그 다음 날부터 7일이다. 날짜 꼴이 아니면 안 보인다');
    check(rb('2027-01-09', '2027-01-10', '2027-01-10') === '' && rb('2027-01-09', '2027-01-10', '2027-01-11') === '2027-01-16' && rb('2027-01-09', '2027-01-12', '2027-01-11') === '' && rb('2027-01-09', '엉뚱한 값', '2027-01-11') === '2027-01-16'
      && JSON.stringify(AL.cleanReview({ last: '2027-01-12', closed: '2027-01-13' })) === '{"last":"2027-01-12","closed":"2027-01-13"}' && JSON.stringify(AL.cleanReview({ last: '2027-02-30', closed: 3 })) === '{"last":null,"closed":null}' && JSON.stringify(AL.cleanReview(null)) === '{"last":null,"closed":null}'
      && AL.readReviewDay('').value === null && !AL.readReviewDay('  ').bad && AL.readReviewDay('2027-01-12').value === '2027-01-12' && AL.readReviewDay('2027-1-12').bad && AL.readReviewDay('1월 12일').bad && AL.readReviewDay('2027-13-01').bad && AL.shortDay('2027-01-16') === '1/16' && AL.shortDay('x') === '',
      '후기 띠: 닫은 날에는 안 뜨고 다음 날 다시 뜬다. 설정에 적은 날은 비우면 기본값, 날짜 꼴이 아니면 받지 않는다. 폰에 남은 값이 망가져 있어도 걸러 낸다');
    {
      const notifyT = await readFile(join(dist, 'notify.js'), 'utf8');
      const setT = await readFile(join(dist, 'views/diary.js'), 'utf8');
      const setOnly = await readFile(join(dist, 'views/settings.js'), 'utf8');
      const cssT = await readFile(join(dist, 'app.css'), 'utf8');
      const reviewPart = notifyT.slice(notifyT.indexOf('// 후기 1주일(R65): 마지막 날 다음 날부터 7일 동안.'), notifyT.indexOf('for (const e of alerts.soon)'));
      const placesJ = await readFile('data/info.json', 'utf8');
      check(!appT.includes('closeReviewBand') && !appT.includes('#/collect')
        && reviewPart.includes('(await getInfo()).show.to') && reviewPart.includes('getProfile()') && !/notify\(|fetch\(|showNotification/.test(reviewPart) && notifyT.includes("'review.v1'")
        && setT.includes('reviewRow(shell, showTo)') && setT.indexOf("goRow('모은 일기 열기'") < setT.lastIndexOf('reviewRow(shell, showTo)') && setT.includes("type: 'date'") && !setOnly.includes('reviewRow') && /\.notice-bar\.roomy \{ flex-wrap: wrap/.test(cssT)
        && JSON.parse(placesJ).show.to === '2027-01-09' && !/2027-01-/.test(reviewPart + appT) && !/removeItem\([^)]*review/.test(appT),
        '후기 1주일(옛 일기 탭 코드): 앱 줄이기로 후기 띠는 화면에서 뺐고, 폰에 남은 후기 날짜는 지우지 않는다. 기본 날짜는 자료의 CES 마지막 전시일(1/9)에서 읽고 코드에 날짜를 적어 두지 않는다. 알림 · 밖으로 보내는 코드가 없다. 일기 탭의 "모은 일기 열기" 아래에 "후기" 줄(날짜 칸, 12/8 설정에서 옮김), 값은 이 폰(ces2027.review.v1)에만 있다');
    }
    // R63 목표 숫자는 2026-12-06에 뺐다(항목 137): 설정의 "목표" 줄과 일기 탭 맨 위 목표 줄이 없다. 옛 값(ces2027.goal.v1)은 읽지 않고 내 자료 지우기에 같이 지워진다.
    const diaryT = await readFile(join(dist, 'views/diary.js'), 'utf8');
    const settingsT = await readFile(join(dist, 'views/settings.js'), 'utf8');
    const storeT = await readFile(join(dist, 'people-store.js'), 'utf8');
    check(!/goal|목표/i.test(diaryT + settingsT + storeT) && P.goalParts === undefined && P.readGoal === undefined && !/\.goal\b|goal-nums/.test(await readFile(join(dist, 'app.css'), 'utf8')),
      '목표 숫자는 뺐다: 설정 · 일기 · 저장 코드 · 모양 어디에도 목표가 없다');
  }
  check(P.cleanPeople('x').length === 0 && P.cleanPeople([null, 1, { id: 'q', links: [{ kind: 'web', key: 'k', url: 'javascript:alert(1)' }, { kind: 'web', key: 'k2', url: 'https://example.com/' }], met: 'bad' }]).map((p) => p.links.length + p.met).join() === '1', '폰에 남은 값이 망가져 있어도 걸러 낸다 (https가 아닌 주소 · 틀린 날짜)');
  const people = [{ company: '가짜회사', exId: 'x1' }, { company: ' 가짜회사 ', exId: '' }, { company: '다른회사', exId: 'x2' }, { company: '', exId: '' }];
  check(P.countAt(people, { exId: 'x1', company: '가짜회사' }) === 2 && P.countAt(people, { exId: 'x2', company: '이름이 다름' }) === 1 && P.countAt(people, { exId: '', company: '가짜회사' }) === 2 && P.countAt(people, { exId: '', company: '' }) === 0, '일기 목록의 "이 회사에서 만난 사람 수": 양쪽에 회사 번호가 있으면 번호로, 아니면 이름으로 센다');

  // 카메라 읽기: 꾸민 폰 셋 (BarcodeDetector 없음 · 권한 거부 · 있는 폰)
  const track = () => ({ stopped: 0, stop() { this.stopped += 1; } });
  const fakeWin = (extra) => ({ isSecureContext: true, document: { hidden: false, addEventListener() {}, removeEventListener() {} }, addEventListener() {}, removeEventListener() {}, navigator: { mediaDevices: { getUserMedia: async () => { throw new Error('부르면 안 된다'); } } }, ...extra });
  const fakeVideo = () => ({ srcObject: null, isConnected: true, muted: false, setAttribute() {}, play: async () => {} });
  let asked = 0;
  const noDet = fakeWin({ navigator: { mediaDevices: { getUserMedia: async () => { asked += 1; return { getTracks: () => [] }; } } } });
  const r1 = await S.startScan(fakeVideo(), () => {}, noDet);
  check(!r1.ok && /여기서 QR을 못 읽어요/.test(r1.why) && !/BarcodeDetector/.test(r1.why) && S.cameraSupport(S.envOf(noDet)).kind === 'no-reader' && asked === 0 && !S.cameraSupport(S.envOf(noDet)).ok, '카메라 읽기(꾸민 폰 1 · 지원 안 함): 이 폰에서는 안 됨과 까닭을 말하고, 카메라는 켜지 않는다');
  const denied = fakeWin({ BarcodeDetector: class { async detect() { return []; } }, navigator: { mediaDevices: { getUserMedia: async () => { const e = new Error('x'); e.name = 'NotAllowedError'; throw e; } } } });
  const r2 = await S.startScan(fakeVideo(), () => {}, denied);
  check(!r2.ok && /거부/.test(r2.why) && /허용/.test(r2.why) && /찾지 못/.test(S.explainCameraError({ name: 'NotFoundError' })) && /다른 앱/.test(S.explainCameraError({ name: 'NotReadableError' })), '카메라 읽기(꾸민 폰 2 · 권한 거부): 까닭(거부 · 허용하는 법)을 보인다');
  const tr = track();
  const seen = [];
  let calls = 0;
  const has = fakeWin({
    BarcodeDetector: class { constructor(o) { this.o = o; } async detect() { calls += 1; return calls >= 2 ? [{ rawValue: 'https://github.com/octocat' }] : []; } },
    navigator: { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [tr] }) } },
  });
  const v = fakeVideo();
  const r3 = await S.startScan(v, (t) => seen.push(t), has);
  await new Promise((res) => setTimeout(res, 900));
  check(r3.ok && seen.length === 1 && seen[0] === 'https://github.com/octocat' && v.srcObject !== null, '카메라 읽기(꾸민 폰 3 · BarcodeDetector 있음): 읽은 주소가 들어오고, 같은 QR을 계속 비춰도 한 번만 들어온다');
  r3.stop();
  check(tr.stopped === 1 && v.srcObject === null, '그만 읽기: 카메라 트랙을 끄고 화면에서 뗀다');
  const tr2 = track();
  const gone = fakeVideo();
  const r4 = await S.startScan(gone, () => {}, fakeWin({ BarcodeDetector: class { async detect() { return []; } }, navigator: { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [tr2] }) } } }));
  gone.isConnected = false;
  await new Promise((res) => setTimeout(res, 600));
  check(r4.ok && tr2.stopped === 1, '화면을 떠나 카메라 화면이 사라지면 저절로 카메라를 끈다');

  // 명함 QR 글 읽기(12/8, 항목 137): vCard · MECARD · 주소 · 그 밖의 글을 만난 사람 칸으로. 사람 · 회사 · 주소는 모두 지어낸 것이다.
  {
    const R = await import('../web/cardread.js');
    const C = await import('../web/cardcode.js');
    const Q = await import('../web/qr.js');
    const B = '\x5c';
    const v3 = ['BEGIN:VCARD', 'VERSION:3.0', 'N:Kim;Robo;;;', 'FN:Robo Kim', `ORG:Fake Robotics${B}, Inc.;R&D`, 'TITLE:Head of', '  Sensors', 'TEL;TYPE=CELL:+1 555 0100', 'ADR:;;1 Fake St;;;;',
      'EMAIL;TYPE=INTERNET:robo@example.com', 'item1.URL:http://fake-robotics.example/team', 'URL;TYPE=LinkedIn:https://www.linkedin.com/in/robo-kim', `NOTE:Met at booth 1234${B}nLiDAR`, 'END:VCARD'].join('\r\n');
    const a = R.readCardText(v3);
    check(a.kind === 'vcard' && a.fields.nick === 'Robo Kim' && a.fields.company === 'Fake Robotics, Inc.' && a.fields.title === 'Head of Sensors' && a.fields.email === 'robo@example.com'
      && a.fields.links.map((l) => l.kind + ':' + l.url).join(' ') === 'web:https://fake-robotics.example/team linkedin:https://www.linkedin.com/in/robo-kim'
      && a.fields.note === 'Met at booth 1234 LiDAR' && a.dropped.join() === '전화,주소' && !JSON.stringify(a.fields).includes('555'),
      'QR 글 읽기(vCard 3.0): 이름 · 회사 · 직함(접힌 줄) · 메일 · 링크(http는 https로) · 메모로 나누고, 전화 · 주소는 넣지 않고 넣지 않았다고 알린다');
    const qp = R.readCardText('BEGIN:VCARD\nVERSION:2.1\nN;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:=EC=9D=B4;=EB=A1=9C=EB=B4=87\nORG;CHARSET=UTF-8:가짜회사\nEND:VCARD');
    check(qp.kind === 'vcard' && qp.fields.nick === '이로봇' && qp.fields.company === '가짜회사', 'QR 글 읽기(vCard 2.1): quoted-printable 한글 이름을 풀고 성 · 이름을 붙여 쓴다');
    const me = R.readCardText(`MECARD:N:Kim,Robo;ORG:Fake Robotics;TITLE:CTO;TEL:5550100;EMAIL:robo@example.com;URL:https://github.com/robo;NOTE:booth 1234${B};LVCC;;`);
    check(me.kind === 'mecard' && me.fields.nick === 'Robo Kim' && me.fields.company === 'Fake Robotics' && me.fields.title === 'CTO' && me.fields.email === 'robo@example.com'
      && me.fields.links[0]?.key === 'github:robo' && me.fields.note === 'booth 1234;LVCC' && me.dropped.join() === '전화',
      'QR 글 읽기(MECARD): 이름(성,이름) · 회사 · 직함 · 메일 · 링크 · 메모(이스케이프한 쌍반점), 전화는 넣지 않는다');
    // 뒤돌아보기 정규식((?<= · (?<!)은 iOS 16.4 아래의 사파리가 못 읽는다: 그 글이 든 파일과 그것을 부르는 화면(내 기록)이 통째로 안 뜬다. 쌍반점 나누기는 전과 같다.
    const esc = R.readCardText(['BEGIN:VCARD', 'VERSION:3.0', `ORG:Fake${B}; Robotics;R&D`, `N:Kim${B};Lee;Robo;;;`, 'END:VCARD'].join('\n')), esc2 = R.readCardText(`MECARD:N:Kim;NOTE:a${B};${B};b${B}${B};c;ORG:Fake;;`);
    const scripts = (await readdir(dist, { recursive: true })).map((f) => f.replaceAll('\\', '/')).filter((f) => f.endsWith('.js') && !/^(vendor|lab|board)\//.test(f));
    const behind = [];
    for (const f of scripts) if (/\(\?<[=!]/.test(await readFile(join(dist, f), 'utf8'))) behind.push(f);
    check(scripts.length > 60 && !behind.length && esc.fields.company === 'Fake; Robotics' && esc.fields.nick === 'Robo Kim;Lee' && esc2.fields.note === `a;;b${B};c` && esc2.fields.company === 'Fake',
      `옛 아이폰(iOS 16.4 아래)도 읽는 글이다: 앱의 파일 ${scripts.length}개에 뒤돌아보기 정규식이 없다 (${behind.join(' ') || '없음'}). 이스케이프한 쌍반점은 그대로 안 나눈다`);
    const li = R.readCardText('https://www.linkedin.com/in/booth-lee'), txt = R.readCardText('Hello from booth 5'), tel = R.readCardText('tel:+15550100'), wifi = R.readCardText('WIFI:T:WPA;S:fake;P:secret;;'), mail = R.readCardText('mailto:robo@example.com?subject=hi');
    check(li.kind === 'link' && li.fields.links[0].kind === 'linkedin' && txt.kind === 'text' && txt.fields.note === 'Hello from booth 5' && R.hasAny(txt.fields)
      && !R.hasAny(tel.fields) && tel.dropped.join() === '전화' && !R.hasAny(wifi.fields) && !JSON.stringify(wifi).includes('secret') && mail.fields.email === 'robo@example.com' && R.readCardText('  ').kind === 'empty',
      'QR 글 읽기(그 밖): 주소는 링크 칸, 아무 글은 메모, 전화 · 와이파이(비밀번호)는 넣지 않고, mailto는 메일 칸');
    // 우리 앱이 내려 주는 연락처 파일(cardcode.js vcard)도 읽힌다. 명함 주소가 들어 있으면 그 명함으로 통째로 받는다.
    const card = C.cleanCard({ nick: '시험', nameEn: 'Test Kim', tag: 'stu', mail: 'test@example.com', github: 'https://github.com/octocat', lang: 'en', phone: '010-0000-0000' });
    const enc = C.encodeCard(card, Q.versionFor);
    const own = R.readCardText(C.vcard(card)), ownCard = R.readCardText(C.vcard(card, enc.code));
    check(own.kind === 'vcard' && own.fields.email === 'test@example.com' && own.fields.links[0]?.key === 'github:octocat' && /시험/.test(own.fields.nick) && !own.dropped.includes('전화')
      && ownCard.kind === 'app-card' && C.codeIn(ownCard.text) === enc.code && C.decodeCard(enc.code)?.nick === '시험',
      'QR 글 읽기(우리 앱 연락처 파일): 영어판에는 전화가 없어 전화 줄도 없고, 명함 주소가 들어 있으면 그 명함(#card=)으로 받아요');
    const mp = P.makePerson({ nick: 'x', title: '  CTO  ', email: 'robo@example.com' }), bad = P.makePerson({ email: 'not-mail', title: 'a'.repeat(99) });
    const merged = P.upsert([P.makePerson({ id: 'a', links: [li.fields.links[0]] })], { links: [li.fields.links[0]], title: 'CTO', email: 'robo@example.com' });
    check(mp.title === 'CTO' && mp.email === 'robo@example.com' && bad.email === '' && bad.title.length === 60 && merged.list.length === 1 && merged.person.title === 'CTO' && merged.person.email === 'robo@example.com',
      '만난 사람에 직함 · 메일 칸: 꼴이 틀린 메일은 남기지 않고, 같은 사람을 합칠 때 빈 칸을 채운다');
    const sr = (await import('../web/scan.js'));
    const rd = await sr.makeReader(fakeWin({ BarcodeDetector: class { async detect(src) { return src === 'img' ? [{ rawValue: v3 }] : []; } } }));
    check(typeof rd === 'function' && (await rd('img')) === v3 && (await rd('blank')) === null && (await sr.makeReader(fakeWin({}))) === null,
      'QR 읽는 길은 한 곳(scan.js makeReader): 그림 한 장 → 글 하나나 null, 읽는 기능이 없는 브라우저면 null');
    // 아이폰 길(jsQR 1.4.0, 12/8 이재엽 "A 넣어"): 못 박은 한 파일 · 라이선스 · 인터넷 없이 쓰게 미리 담음 · 첫 화면에는 없음 · QR 그림을 실제로 읽는다.
    const { createHash } = await import('node:crypto');
    const { createRequire } = await import('node:module');
    const jsqrSrc = await readFile(join(dist, 'vendor/jsqr/jsQR.js'));
    const jsqrSha = createHash('sha256').update(jsqrSrc).digest('hex');
    const swNow = await readFile(join(dist, 'sw.js'), 'utf8');
    const firstHtml = await readFile(join(dist, 'index.html'), 'utf8');
    const firstJs = (await Promise.all(['app.js', 'store.js', 'data.js', 'offline.js', 'views/home.js', 'views/people.js', 'people-ui.js', 'cardread.js'].map((f) => readFile(join(dist, f), 'utf8')))).join('\n');
    const jsQR = createRequire(import.meta.url)((await import('node:path')).resolve(dist, 'vendor/jsqr/jsQR.js'));
    const pic = (text) => { const cells = Q.qrCells(text); const n = cells.length, u = 4, q = 4, W = (n + 2 * q) * u; const px = new Uint8ClampedArray(W * W * 4).fill(255); for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (cells[r][c]) for (let y = 0; y < u; y++) for (let x = 0; x < u; x++) { const i = (((r + q) * u + y) * W + (c + q) * u + x) * 4; px[i] = px[i + 1] = px[i + 2] = 0; } return { px, W }; };
    const readPic = (text) => { const { px, W } = pic(text); return jsQR(px, W, W)?.data; };
    const short = 'MECARD:N:Kim,Robo;ORG:Fake Robotics;EMAIL:robo@example.com;;';
    check(jsqrSha === 'bc40c8a15196236b2314db0856f72ca0b49980cd5413b8c852a7349f5fee0859' && (await exists('vendor/jsqr/LICENSE')) && /Apache License/.test(await readFile(join(dist, 'vendor/jsqr/LICENSE'), 'utf8'))
      && swNow.includes('"vendor/jsqr/jsQR.js"') && !swNow.includes('"vendor/speech/') && !/jsQR|vendor\/jsqr/.test(firstHtml) && !/jsQR\.js|vendor\/jsqr/.test(firstJs)
      && readPic(short) === short && readPic('https://www.linkedin.com/in/robo-kim') === 'https://www.linkedin.com/in/robo-kim' && R.readCardText(readPic(short)).fields.company === 'Fake Robotics',
      `아이폰 길(jsQR 1.4.0 한 파일, sha256 ${jsqrSha.slice(0, 12)}…, Apache-2.0 전문 함께): 인터넷 없이 쓰게 미리 담고, 첫 화면 · 만난 사람 화면은 불러오지 않으며(누를 때 scan.js가 부른다), QR 그림(MECARD · 링크)을 읽어 칸으로 나뉜다`);
  }

  // 지키는 선: 첫 화면 조각은 새 화면을 미리 읽지 않고, 일기 보내기 묶음에는 만난 사람이 없다.
  const first = ['app.js', 'store.js', 'data.js', 'offline.js', 'notify.js', 'alerts.js', 'dom.js', 'views/map.js', 'views/card.js'];
  const bad = [];
  for (const f of first) if (/^\s*import[^\n]*from\s+'[^']*\/(people|people-store|scan)\.js'/m.test(await readFile(new URL(`../web/${f}`, import.meta.url), 'utf8'))) bad.push(f);
  const appText = await readFile(new URL('../web/app.js', import.meta.url), 'utf8');
  const diaryText = await readFile(new URL('../web/diary.js', import.meta.url), 'utf8');
  const D = await import('../web/diary.js');
  const sent = JSON.stringify(D.bundle([{ id: 'e1', date: '2027-01-06', company: '가짜회사' }], { nick: '나', tag: 'stu' })) + D.asText([{ id: 'e1', date: '2027-01-06', company: '가짜회사' }], { nick: '나' }, () => '');
  check(bad.length === 0 && !/views\/people\.js/.test(appText) && !/people/.test(diaryText) && !/people|links|githubUrl/.test(sent), '첫 화면 조각은 만난 사람 · 카메라 조각을 읽지 않고(만난 사람 화면은 앱에서 뺐다), 일기 보내기 묶음에는 만난 사람이 들어가지 않는다');
}

// 기준표 채우기 (11/21): 일정 고치기 · 날짜와 시간에 맞춘 세션 추천 · 세션 나누기 · 시작 전 알림.
{
  const { updateEvent } = await import('../web/days.js');
  const ses = await import('../web/sessions.js');
  const al = await import('../web/alerts.js');
  const isDate = (v) => /^\d{4}-\d\d-\d\d$/.test(v);
  // 일정 제자리 고치기.
  const evs = [{ id: 'e1', date: '2027-01-06', from: '19:00', to: '21:00', name: '저녁 모임', place: '' }, { id: 'ses-x', date: '2027-01-07', from: '09:00', to: '09:40', name: '세션', place: 'LVCC' }];
  const up = updateEvent(evs, 'e1', { from: '18:30', to: '20:00', name: '저녁 모임 (옮김)' });
  const upBad = updateEvent(evs, 'e1', { from: '22:00', to: '20:00' });
  const upNone = updateEvent(evs, 'nope', { name: 'x' });
  check(up.ok && up.events.length === 2 && up.events[0].id === 'e1' && up.events[0].from === '18:30' && up.events[0].name === '저녁 모임 (옮김)' && up.events[1] === evs[1] && !upBad.ok && upBad.events === evs && !upNone.ok, '내 일정 고치기: 이름표는 그대로 두고 시간 · 이름 · 장소만 바꾼다 (끝이 시작보다 이르거나 없는 일정이면 그대로)');
  const daysT = await readFile(join(dist, 'views/days.js'), 'utf8');
  check(/'고치기'/.test(daysT) && /'그만두기'/.test(daysT), '시간과 일정 화면에 "고치기" 단추가 있다');
  // 날짜와 시간에 맞춘 세션 추천.
  const mk = (id, date, from, to, title, topics) => ({ id, date, from, to, title, place: '', topics, track: '', live: false, url: `https://www.ces.tech/schedule/s-${id}/` });
  const items = [mk('r1', '2027-01-06', '09:00', '10:00', 'Robotics One', ['Robotics']), mk('r2', '2027-01-06', '09:30', '10:30', 'Robotics Two', ['Robotics']), mk('r3', '2027-01-06', '10:00', '11:00', 'Robot Three', []), mk('r4', '2027-01-07', '09:00', '10:00', 'Robotics Four', ['Robotics'])];
  const topics = [{ name: '로봇', cats: ['Robotics', 'Robot'] }];
  const free = ses.recommendWithSkips(items, topics);
  const busy = ses.recommendWithSkips(items, topics, [{ id: 'e1', date: '2027-01-06', from: '10:00', to: '12:00' }]);
  const mine = ses.recommend(items, topics, [{ id: ses.eventId(items[0]), date: '2027-01-06', from: '09:00', to: '10:00' }]);
  check(free.picks.map((s) => s.id).join(' ') === 'r1 r3 r4' && free.skipped === 1 && busy.picks.map((s) => s.id).join(' ') === 'r1 r4' && mine.some((s) => s.id === 'r1') && ses.overlaps(items[0], items[1]) && !ses.overlaps(items[0], mk('z', '2027-01-06', '10:00', '11:00', 'z', [])) && ses.recommend(items, []).length === 0, '세션 추천: 서로 · 내 일정과 때가 겹치는 것은 건너뛰고 날짜 · 시간 차례로 보인다 (맞닿는 것은 겹침이 아니고, 이미 넣은 세션은 자기와 겹치지 않는다)');
  const st = ses.shareText(items[0]);
  check(/^Robotics One\n1\/6 \(수\) 09:00 ~ 10:00 라스베이거스 시각\nhttps:\/\/www\.ces\.tech\/schedule\/s-r1\/$/.test(st), '세션 나누기: 제목 · 날짜와 때 · 공식 쪽 링크만 글로 건넨다 (서버를 거치지 않는다)');
  const sesT = await readFile(join(dist, 'views/sessions.js'), 'utf8');
  check(/navigator\.share/.test(sesT) && /clipboard/.test(sesT), '세션 일정: 나누기 단추가 폰의 나누기 창이나 복사를 쓴다');
  // 곧 시작하는 일정 알림.
  const vegas = al.vegasNow(new Date('2027-01-06T17:25:00Z'));
  // 하루 끝 일기 챙기기(오프라인 점검 안 6): 전시 날이고 그 날 전시가 끝난 뒤일 때만, 보내지 않은 일기(초안 빼고) 수.
  {
    const show = { days: [{ date: '2027-01-06', close: '18:00' }, { date: '2027-01-09', close: '16:00' }] };
    const d = [{ id: '1' }, { id: '2', sent: '2027-01-06T20:00:00Z' }, { id: '3', draft: true }, { id: '4' }];
    const at = (iso) => al.vegasNow(new Date(iso));
    check(al.unsentTonight(d, at('2027-01-07T02:30:00Z'), show) === 2 && al.unsentTonight(d, at('2027-01-07T01:30:00Z'), show) === 0 && al.unsentTonight(d, at('2027-01-06T02:30:00Z'), show) === 0
      && al.unsentTonight(d, at('2027-01-10T00:30:00Z'), show) === 2 && al.unsentTonight([{ id: '2', sent: 'x' }], at('2027-01-07T02:30:00Z'), show) === 0 && al.unsentTonight(d, at('2027-01-07T02:30:00Z'), null) === 0,
      '일기 챙기기: 전시 날 그 날 전시가 끝난 뒤(1/6은 18시, 1/9는 16시, 라스베이거스 시각)에만 보내지 않은 일기 수를 세고, 초안 · 보낸 것 · 전시 날이 아닌 때는 세지 않는다');
    // 홈(안, 11/25): 자료 파일의 안내 칸을 고르는 셈과 "지금 할 일 하나". 칸이 없으면 아무것도 안 그린다. 자료 파일과 화면 조각은 인터넷 없이 담아 둘 목록에 있다.
    {
      const H = await import('../web/views/home.js');
      const cards = H.cleanCards({ cards: [{ title: ' 가 ', text: ['1', '2', '3', '4'], action: { label: '열기', href: '#/map' } }, { title: '나', text: '한 줄', action: { label: '밖', href: 'https://www.ces.tech/' } }, { title: '다', action: { label: '나쁜 주소', href: 'javascript:alert(1)' } }, { title: '', text: ['제목 없음'] }, null] });
      const shipped = await json('data/home.json').catch(() => null);
      const listed = JSON.parse(`[${(await readFile(join(dist, 'sw.js'), 'utf8')).match(/const FILES = \[(.*)\];/)[1]}]`);
      check(cards.length === 3 && cards[0].title === '가' && cards[0].text.length === 3 && cards[0].action.href === '#/map' && cards[1].text[0] === '한 줄' && cards[1].action.href.startsWith('https://') && cards[2].action === null && H.cleanCards(null).length === 0
        && H.oneThing(null, []).href === '#/card' && H.oneThing({ nick: 'a' }, []).href === '#/map' && H.oneThing({ nick: 'a' }, [{ id: '1' }, { id: '2', seen: true }]).title === '갈 곳 1곳' && H.oneThing({ nick: 'a' }, [{ id: '2', seen: true }]).href === '#/map'
        && Array.isArray(shipped?.cards) && shipped.cards.length === 0 && listed.includes('data/home.json') && listed.includes('views/home.js'),
        '홈: 안내 칸은 자료 파일에서 읽고(제목 없는 칸 · 틀린 주소의 단추는 버리고 글은 세 줄까지), 지금 할 일은 명함 → 지도 → 갈 곳 차례로 하나만 고른다. 실은 파일에는 칸이 없고(내용은 지어내지 않는다), 자료 파일과 화면 조각은 미리 담는 목록에 있다');
      // 한눈에 보기(11/26 안): 갈 곳 줄은 오늘이 전시 날이면 오늘, 아니면 남은 곳이 있는 첫 날. 일기 줄은 오늘 수 · 보내지 않은 수(초안 빼고).
      const infoJ = await json('data/info.json');
      const L = [{ id: 'a', day: 1, seen: true }, { id: 'b', day: 1 }, { id: 'c', day: 2 }, { id: 'd', day: 0 }];
      const before = H.planLine(L, infoJ, '2026-12-01'), onDay2 = H.planLine(L, infoJ, '2027-01-07'), onDay3 = H.planLine(L, infoJ, '2027-01-08');
      check(before.text === '1/6 (수) 남은 1곳' && before.nextId === 'b' && onDay2.text === '오늘 남은 1곳' && onDay2.nextId === 'c' && onDay3.text === '오늘 남은 곳 없음' && H.planLine([], infoJ).text === '아직 담은 곳이 없어요' && H.planLine([{ id: 'd', day: 0 }], infoJ, '2026-12-01').text === '날짜 없는 곳 1곳'
        && H.diaryLine([]) === '아직 없어요' && H.diaryLine([{ date: '2027-01-06' }, { date: '2027-01-06', sent: 'x' }, { date: '2027-01-05', draft: true }], '2027-01-06') === '오늘 2개 · 보내지 않은 1개',
        '홈 한눈에 보기: 갈 곳(오늘 · 아니면 남은 곳이 있는 첫 날, 다음 곳) · 일기(오늘 수 · 보내지 않은 수) 줄을 셈한다');
    }
    // 홈 화면에 추가 안내(안 4 · 12/4 안드로이드에도): 폰의 브라우저 탭과 앱 안 창에서만. 홈 화면 앱 · 책상에서는 안 보인다.
    const T = await import('../web/tips.js').catch(() => null);
    const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
    const android = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36';
    const kakaoA = 'Mozilla/5.0 (Linux; Android 14; SM-S918N Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36 KAKAOTALK 10.4.5';
    check(!!T && T.homeKind({ userAgent: iphone }, false) === 'safari' && T.homeKind({ userAgent: iphone }, true) === null && T.homeKind({ userAgent: `${iphone} KAKAOTALK 11.0` }, false) === 'inapp'
      && T.homeKind({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15', maxTouchPoints: 0 }, false) === null
      && T.homeKind({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15', maxTouchPoints: 5 }, false) === 'safari' && T.TIPS.length === 1 && T.TIPS[0].text('safari', 'before').includes('홈 화면에 추가')
      && T.TIPS[0].text('inapp', 'before') === 'Safari로 연 뒤 공유 단추에서 "홈 화면에 추가"를 눌러요.' && T.TIPS[0].text('safari', 'after') === '아래 공유 단추에서 "홈 화면에 추가"를 눌러요. 인터넷 없이도 열려요.',
      '홈 화면에 추가 안내(아이폰): 아이폰 · 아이패드의 Safari 탭이면 보이고(앱 안의 창이면 "Safari로 연 뒤"), 홈 화면 앱 · 책상에서는 안 보인다. 글은 전과 같다');
    check(!!T && T.homeKind({ userAgent: android }, false) === 'android' && T.homeKind({ userAgent: android }, true) === null && T.homeKind({ userAgent: kakaoA }, false) === 'android-inapp'
      && T.homeKind({ userAgent: `${android} NAVER(inapp; search; 2000; 12.9.5)` }, false) === 'android-inapp' && T.homeKind({ userAgent: `${android} Instagram 350.0` }, false) === 'android-inapp' && T.homeKind({ userAgent: `${android} [FB_IAB/FB4A;FBAV/480.0]` }, false) === 'android-inapp'
      && T.homeKind({ userAgent: `${android} Line/14.19.1` }, false) === 'android-line' && T.homeKind({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36' }, false) === null
      && T.TIPS[0].text('android', 'before', android) === '오른쪽 위 점 셋 메뉴에서 "홈 화면에 추가"를 눌러요.' && T.TIPS[0].text('android', 'after', `${android} SamsungBrowser/27.0`) === '브라우저 메뉴에서 "홈 화면에 추가"를 눌러요.'
      && T.TIPS[0].text('android-inapp', 'before') === '먼저 메뉴에서 "다른 브라우저로 열기"를 눌러 크롬으로 열어요.' && T.TIPS[0].text('android-inapp', 'after') === '메뉴에서 "다른 브라우저로 열기"를 눌러 크롬으로 열어요.'
      && T.TIPS[0].act('android-inapp') === null && T.TIPS[0].act('android') === null && T.TIPS[0].act('safari') === null && T.TIPS[0].act('inapp') === null
      && T.outsideUrl('https://example.org/ces-2027/?a=1#/home') === 'https://example.org/ces-2027/?a=1&openExternalBrowser=1#/home',
      '홈 화면에 추가 안내(안드로이드, 12/4): 브라우저 탭이면 메뉴에서 찾는 법, 앱 안의 창(카카오톡 · 네이버 · 인스타그램 · 페이스북)이면 "다른 브라우저로 열기 → 크롬", 홈 화면 앱 · 책상이면 없다. 바깥으로 넘기는 단추는 공식 길이 있는 라인에만 있다');
    // 담김 낱말(12/4): 설정의 "인터넷 없이" 줄과 홈의 한 줄이 같은 함수를 쓴다. "다 담았어요"는 담긴 것을 확인한 뒤에만.
    const O = await import('../web/offline.js').catch(() => null);
    const sw = { serviceWorker: {} };
    const settingsSrc = await readFile(join(dist, 'views/settings.js'), 'utf8');
    const homeSrc = await readFile(join(dist, 'views/home.js'), 'utf8');
    check(!!O && O.savedState(sw, { ready: true }).line === '인터넷 없이도 열려요 · 다 담았어요' && O.savedState(sw, { ready: true }).word === '다 담았어요'
      && O.savedState(sw, { ready: false, late: false }).line === '인터넷 없이 열리게 담는 중이에요' && O.savedState(sw, { ready: false, late: false }).word === '담는 중이에요'
      && O.savedState(sw, { ready: false, late: true }).line === '아직 담지 못했어요 · 와이파이에서 다시 열어요' && O.savedState(sw, { ready: false, late: true }).kind === 'late'
      && O.savedState(sw, { ready: false, slow: true }).kind === 'saving' && O.savedState(sw, { ready: false, slow: true }).line === '느려서 아직 담는 중이에요 · 앱을 켜 둬요'
      && O.savedState(sw, { ready: false, late: true, full: true }).kind === 'late' && O.savedState(sw, { ready: false, late: true, full: true }).line === '저장 공간이 모자라 담지 못했어요 · 폰 공간을 비우고 다시 열어요'
      && O.savedState(sw, { ready: false, late: true, paused: true }).kind === 'late' && O.savedState(sw, { ready: false, late: true, paused: true }).line === '아직 담지 못했어요 · 받다가 멈췄어요 · 앱을 켜 둬요'
      && O.savedState({}, { ready: false }).kind === 'none' && O.savedState({}, { ready: false }).word === '이 브라우저는 안 돼요'
      && ['ready', 'saving', 'late', 'none'].every((k, i) => { const st = O.savedState(i === 3 ? {} : sw, { ready: i === 0, late: i === 2 }); return st.kind === k && st.line.includes(st.word); })
      && /savedState\(\)\.word/.test(settingsSrc) && !/다 담았어요|담는 중이에요|아직 담지 못했어요/.test(settingsSrc) && /savedState\(\)/.test(homeSrc) && !/다 담았어요'|담는 중이에요'/.test(homeSrc)
      && /askInstall/.test(settingsSrc) && /askInstall/.test(await readFile(join(dist, 'tips.js'), 'utf8')),
      '담김 낱말: 다 담았다 · 담는 중이다 · 아직 담지 못했어요 · 이 브라우저는 안 돼요를 한 함수(savedState)가 정하고, 설정 줄과 홈의 한 줄이 그 낱말을 그대로 쓴다(낱말을 화면 파일에 따로 적지 않는다). 설치 창도 한 함수(askInstall)를 같이 쓴다');
  }
  const soon = al.soonEvents([{ id: 'a', date: '2027-01-06', from: '09:40', to: '10:00', name: 'A' }, { id: 'b', date: '2027-01-06', from: '09:00', to: '09:20', name: 'B' }, { id: 'c', date: '2027-01-06', from: '11:00', to: '11:20', name: 'C' }, { id: 'd', date: '2027-01-07', from: '09:30', to: '10:00', name: 'D' }], vegas, 30);
  const notifyT = await readFile(join(dist, 'notify.js'), 'utf8');
  check(vegas.date === '2027-01-06' && vegas.min === 565 && soon.length === 1 && soon[0].id === 'a' && soon[0].inMin === 15 && /soon:/.test(notifyT) && /setInterval/.test(notifyT), '일정 시작 전 알림: 라스베이거스 시각으로 30분 안에 시작하는 것만 고르고(이미 시작했거나 다른 날은 뺀다), 앱이 열려 있을 때 1분마다 본다');
}

// 대화 칸 (R40 · R41): 회사마다 대화 칸, 붙여넣은 대화 기록을 줄마다 나누고 짝짓는다. 번역 앱 열기는 2026-11-22에 지웠다. 예시 글은 지어낸 것이다.
{
  const talk = await import('../web/talk.js');
  const { bundle, talksFor } = await import('../web/diary.js');
  const papago = `Papago\n2027.01.06. 오후 2:31\nHello, welcome to our booth.\n안녕하세요, 저희 부스에 오신 것을 환영합니다.\n\nHow much is the base model?\n기본 모델은 얼마예요?\n\nIt costs $99.\n99달러입니다.`;
  const google = `Hi, are you from Korea?\n안녕하세요, 한국에서 오셨나요?\n네, 서울에서 왔어요.\nYes, I am from Seoul.\nNice to meet you\n만나서 반갑습니다`;
  const mixed = `영어: Thanks for stopping by.\n한국어: 들러 주셔서 감사합니다.\nHello → 안녕하세요\nWhat do you do? | 무슨 일을 하세요?\n저는 학생이에요 / I am a student`;
  const a = talk.splitPaste(papago);
  const b = talk.splitPaste(google);
  const c = talk.splitPaste(mixed);
  const sameLines = (got, want) => got.kind === 'pairs' && got.pairs.length === want.length && want.every(([who, en, ko], i) => got.pairs[i].who === who && got.pairs[i].en === en && got.pairs[i].ko === ko);
  check(sameLines(a, [['them', 'Hello, welcome to our booth.', '안녕하세요, 저희 부스에 오신 것을 환영합니다.'], ['them', 'How much is the base model?', '기본 모델은 얼마예요?'], ['them', 'It costs $99.', '99달러입니다.']]) && a.app === 'papago',
    '붙여넣기 나누기(파파고 꼴): 앱 이름 · 시간 줄을 떼고 빈 줄로 나뉜 원문 · 번역을 세 짝으로 만든다');
  check(sameLines(b, [['them', 'Hi, are you from Korea?', '안녕하세요, 한국에서 오셨나요?'], ['me', 'Yes, I am from Seoul.', '네, 서울에서 왔어요.'], ['them', 'Nice to meet you', '만나서 반갑습니다']]),
    '붙여넣기 나누기(구글 꼴): 영 한 · 한 영이 번갈아 나오면 위 줄을 원문으로 읽고 말한 사람(상대 · 나)을 나눈다');
  check(sameLines(c, [['them', 'Thanks for stopping by.', '들러 주셔서 감사합니다.'], ['them', 'Hello', '안녕하세요'], ['them', 'What do you do?', '무슨 일을 하세요?'], ['me', 'I am a student', '저는 학생이에요']]),
    '붙여넣기 나누기(섞인 꼴): "영어:" 이름표 · 한 줄의 → | / 짝을 함께 읽는다');
  const blockA = talk.splitPaste('We launch next spring.\nWe launch in Korea too.\n다음 봄에 출시합니다.');
  const blockB = talk.splitPaste('Hello\nHow are you');
  const none = talk.splitPaste('\n 2:31 PM \nPapago');
  check(blockA.kind === 'block' && blockA.lines.length === 3 && blockA.lines.map((l) => l.lang).join() === 'en,en,ko' && blockB.kind === 'block' && blockB.lines.every((l) => l.lang === 'en') && none.kind === 'empty',
    '붙여넣기 나누기: 줄 수가 안 맞거나 한쪽 말뿐이면 짝을 만들지 않고 그대로 한 덩어리로 두며(줄마다 영어 / 한국어로는 나눈다), 대화 줄이 없으면 비었다고 한다');
  check(talk.langOf('How much is it?') === 'en' && talk.langOf('얼마예요?') === 'ko' && talk.langOf('삼성 TV 가격은?') === 'ko' && talk.langOf('Where is the Samsung 부스') === 'en' && talk.langOf('2027') === 'none', '줄의 말은 글자로 가린다: 한글이 글자의 4분의 1 이상이면 한국어, 글자가 없으면 앞 줄에 붙인다');
  const company = { id: 'x1', name: '지어낸 회사', booth: '100@LVCC_N' };
  const t1 = talk.makeTalk({ ...c, src: 'paste' }, company, '2027-01-06', 't1');
  const heard = talk.heardOf(t1);
  const d1 = talk.draftFromTalk(t1, '2027-01-06', 'd1');
  check(heard.length === 3 && heard.every((h) => h.en && !/학생/.test(h.en + h.ko)) && d1.draft === true && d1.felt === '' && d1.for.length === 0 && d1.sent === null && d1.talkId === 't1' && d1.exId === 'x1'
    && d1.saw.includes('Thanks for stopping by. / Hello / What do you do?') && !d1.saw.includes('들러 주셔서') && !d1.saw.includes('student'),
  '붙인 대화 → 일기 초안: 들은 것 칸은 상대가 한 영어 원문 줄만 붙이고(번역 · 내가 한 말은 빼고), 느낀 점과 "누구에게"는 비워 둔다');
  const sourceWords = new Set(`${a.pairs.map((p) => p.en).join(' ')} ${b.pairs.map((p) => p.en).join(' ')} ${c.pairs.map((p) => p.en).join(' ')}`.toLowerCase().match(/[a-z$0-9']+/g));
  const sawWords = (talk.draftFromTalk(talk.makeTalk({ ...a, src: 'paste' }, company, '2027-01-06', 't2'), '2027-01-06', 'd2').saw.split(') ').pop().toLowerCase().match(/[a-z$0-9']+/g) || []);
  check(sawWords.length > 0 && sawWords.every((w) => sourceWords.has(w)), '일기 초안의 들은 것에는 붙인 글에 없는 말이 없다 (지어내지 않는다)');
  const tb = talk.makeTalk({ ...blockA, src: 'paste' }, company, '2027-01-06', 't3');
  check(talk.heardOf(tb).length === 2 && talk.heardOf(tb).every((h) => /launch/.test(h.en) && h.ko === ''), '짝을 못 지은 덩어리도 영어 줄만 들은 것이 된다 (한국어 줄은 번역으로 붙이지 않는다)');
  const hp = talk.handPair('How much?', '', '');
  const hq = talk.handPair('얼마예요?', 'How much?', '');
  check(hp.who === 'them' && hp.en === 'How much?' && hp.ko === '' && hq.who === 'me' && hq.ko === '얼마예요?' && hq.en === 'How much?' && talk.handPair('  ', '', '') === null && talk.handPair('Hi', '', 'me').who === 'me', '손으로 넣기: 영어는 상대가 한 말 · 한국어는 내가 한 말로 읽고 번역은 비워도 된다, 누른 쪽이 있으면 그것을 따른다');
  const ready = [{ id: 'e1', date: '2027-01-06', company: '지어낸 회사', saw: 's', felt: 'f', for: ['stu'], talkId: 't1', heard: [{ t: 0, en: 'x' }], audio: { bytes: 5 } }, { id: 'e2', date: '2027-01-06', company: '다른 회사', saw: 's', felt: 'f', for: [] }];
  const talks = [t1, tb];
  const withTalk = bundle(ready, { nick: 'a' }, new Date('2027-01-06T00:00:00Z'), talksFor(ready, talks));
  const plain = bundle(ready, { nick: 'a' });
  const allTalks = bundle(ready, { nick: 'a' }, new Date(), talksFor(ready, talks, true));
  check(withTalk.talks.length === 1 && withTalk.talks[0].id === 't1' && withTalk.talks[0].pairs.length === 4 && !('talks' in plain) && allTalks.talks.length === 2 && !JSON.stringify(withTalk).includes('audio') && !Object.keys(withTalk.entries[0]).some((k) => ['heard', 'audio', 'talkId'].includes(k)),
    '내보내기 파일: 파일로 내려받을 때만 일기와 이어진 대화가 들어가고(전부 파일로는 폰의 대화 전부), 모으는 곳 주소로 보내는 묶음에는 대화가 없고, 녹음은 어느 때도 없다');
  const diaryT = await readFile(join(dist, 'views/diary.js'), 'utf8');
  check(/bundle\(unsent, getProfile\(\)\);\s*\n\s*if \(sendTo\)/.test(diaryT) && diaryT.includes('talksFor(unsent, getTalks())') && diaryT.includes('const { draft, photo, sent, ...keep } = entry'), '일기 화면: 모으는 곳 주소로는 대화 없이 보내고, 파일로 내려받을 때만 대화를 넣고, 다듬어 남겨도 대화 이음이 남는다');

  // 화면과 첫 화면
  const read = (f) => readFile(join(dist, f), 'utf8');
  const [talkV, listenV, companyJs, homeV, appT] = await Promise.all(['views/talk.js', 'views/listen.js', 'company.js', 'views/map.js', 'app.js'].map(read));
  check(['듣기', '붙여넣기', '손으로', '나누기', '초안 만들기', '말한 사람 바꾸기'].every((w) => talkV.includes(w)) && !/번역 앱|copyGuide|translator/.test(talkV + listenV + companyJs + homeV) && !/ask: |translate: |deep: /.test(appT) && !/views\/talk\.js/.test(appT),
    '대화 칸(옛 화면 파일): 듣기 · 붙여넣기 · 손으로 셋이 있고 번역 앱 열기 · 복사하는 법 안내는 없다. 대화 화면은 앱에서 뺐다(번역은 아이폰 기본 번역 앱)');
  check(companyJs.includes("`#/talk/${encodeURIComponent(id)}`") && !homeV.includes("#/ask") && !homeV.includes("#/translate") && !listenV.includes('#/deep') && !listenV.includes('물어볼 말') && !talkV.includes('#/ask'),
    '회사 카드에는 "대화"만 있고, 지도 · 듣기 · 대화 칸에 번역 앱 · 물어볼 말 · 깊은 설정으로 가는 길이 없다');
  const talkCode2 = (await Promise.all(['talk.js', 'views/talk.js'].map(read))).join('\n');
  check(!/fetch\(|XMLHttpRequest|sendBeacon|WebSocket/.test(talkCode2) && !/innerHTML/.test(talkCode2), '대화 코드는 스스로 어디로도 보내지 않고, 붙인 글을 HTML로 넣지 않는다');
  const firstScreen2 = (await Promise.all(['app.js', 'store.js', 'data.js', 'offline.js', 'notify.js', 'alerts.js', 'dom.js', 'views/map.js', 'views/card.js'].map(read))).join('\n');
  const fixed2 = [...firstScreen2.matchAll(/^import [^;]*from '([^']+)';/gm)].map((m) => m[1]);
  check(!fixed2.some((f) => /talk\.js|views\/talk/.test(f)) && !preloads.some((f) => /talk/.test(f)), '대화 칸 코드는 첫 화면에 싣지 않는다');
  lines.push(`대화 칸 | 붙여넣기 예시 셋(파파고 ${a.pairs.length}짝 · 구글 ${b.pairs.length}짝 · 섞인 ${c.pairs.length}짝) · 한 덩어리 둘 · 들은 것은 원문 줄만`);
}


// 모은 일기 열기(R46): diary.wasm은 그 화면을 열 때만 받고, 폰에 남기지 않는다.
{
  const read = (p) => readFile(join(dist, p), 'utf8');
  const [appJs, settingsJs, collectJs, diaryCoreJs, sw, html] = await Promise.all(['app.js', 'views/settings.js', 'views/collect.js', 'diarycore.js', 'sw.js', 'index.html'].map(read));
  const dw = await readFile(join(dist, 'diary.wasm'));
  const { loadDiaryCore } = await import('../web/diarycore.js');
  const dcore = await loadDiaryCore(dw);
  check(dcore.add('{"app":"ces-2027-diary","v":1,"author":{"nick":"가짜"},"entries":[{"id":"1","date":"2027-01-06","company":"Alpha","saw":"본 것","felt":"","for":["stu"]}]}').ok && dcore.count() === 1 && dcore.page('2027-01-15T00:00:00Z').includes('## 학생 (일기 1개 · 회사 1곳)'),
    `모은 일기 코어(diary.wasm ${(dw.length / 1024).toFixed(0)} KB)가 일기 파일을 읽고 네 태그 한 장을 만든다`);
  // 누구의 어떤 문제를 푸나(R64): 폰의 코어가 problem 칸을 회사 줄 아래 "푸는 문제"로 적고, 화면이 그 칸을 읽는다. 칸 없는 옛 파일은 그 줄이 없다.
  {
    const { parseOnePage } = await import('../web/diarycore.js');
    const file = (problem) => JSON.stringify({ app: 'ces-2027-diary', v: 1, author: { nick: '가짜' }, entries: [{ id: '1', date: '2027-01-06', company: 'Alpha', saw: '본 것', felt: '', ...(problem ? { problem } : {}), for: ['stu'] }] });
    dcore.reset();
    dcore.add(file('물류 창고 직원 · 무거운 짐 나르기'));
    const withP = dcore.page('x');
    dcore.reset();
    dcore.add(file(''));
    const without = dcore.page('x');
    const parts = parseOnePage(withP).tags[0].list[0].parts;
    check(withP.includes('### Alpha\n\n푸는 문제\n\n- 물류 창고 직원 · 무거운 짐 나르기 (가짜, 2027-01-06)\n\n본 것\n') && parts[0].label === '푸는 문제' && parts[0].lines[0].startsWith('물류 창고 직원') && parts[1].label === '본 것'
      && !without.includes('푸는 문제') && withP.replace('\n푸는 문제\n\n- 물류 창고 직원 · 무거운 짐 나르기 (가짜, 2027-01-06)\n', '') === without,
      '모은 일기 코어: problem 칸이 회사 줄 아래 "푸는 문제"로 나오고 화면이 그 칸을 읽는다 · 칸 없는 옛 파일의 한 장에는 그 줄이 없다 (R64)');
    dcore.reset();
  }
  check(!appJs.includes('views/collect.js') && !settingsJs.includes("href: '#/collect'") && (await read('views/diary.js')).includes("goRow('모은 일기 열기', '', { href: '#/collect'"),
    '모은 일기 화면은 앱에서 뺐다(옛 일기 탭 코드에 "모은 일기 열기" 줄이 남아 있다). 설정에도 없다');
  const first = (await Promise.all(['app.js', 'store.js', 'data.js', 'offline.js', 'notify.js', 'alerts.js', 'dom.js', 'views/map.js', 'views/card.js'].map(read))).join('\n');
  check(!/diarycore|diary\.wasm|views\/collect/.test(first.replace("collect: () => import('./views/collect.js'),", '')) && !/diarycore|diary\.wasm|collect\.js/.test(html) && !preloads.some((p) => /collect|diarycore|diary\.wasm/.test(p)),
    '모은 일기 코드와 diary.wasm은 첫 화면에 싣지 않는다(그 화면을 열 때만 받는다)');
  check(sw.includes('"diary.wasm"') && sw.includes('"diarycore.js"') && sw.includes('"views/collect.js"'), '모은 일기 화면 · 코어는 인터넷 없이 담아 두는 목록에 있다(비행기 모드에서도 된다)');
  check(!/localStorage|sessionStorage|indexedDB|caches\.|save\(|setItem|sendBeacon|XMLHttpRequest|innerHTML/.test(collectJs + diaryCoreJs) && (collectJs.match(/fetch\(/g) || []).length === 1 && collectJs.includes("fetch('diary.wasm')"),
    '모은 일기 화면은 고른 파일과 한 장을 폰에 남기지 않고, 받는 것은 diary.wasm 하나뿐이다');
}

// 일기 사진 한 장(R49): 폰에서 줄이고, 이 폰에만 두고, 파일로 내보낼 때만 넣는다.
{
  const read = (p) => readFile(join(dist, p), 'utf8');
  const { fitSize, steps, MAX_EDGE, MAX_BYTES, MIN_EDGE } = await import('../web/photo.js');
  const { bundle, asText } = await import('../web/diary.js');
  const { isFull } = await import('../web/photo-store.js');
  const big = fitSize(4032, 3024);
  const tall = fitSize(3024, 4032);
  const small = fitSize(600, 400);
  const ladder = steps();
  check(MAX_EDGE === 1024 && MAX_BYTES === 150 * 1024 && big.w === 1024 && big.h === 768 && tall.w === 768 && tall.h === 1024 && small.w === 600 && small.h === 400 && fitSize(0, 0).w === 0,
    '일기 사진 줄이기: 긴 변 1024px 안으로 비율을 지켜 줄이고(4032x3024 → 1024x768) 작은 사진은 늘리지 않는다');
  check(ladder[0].edge === 1024 && ladder[0].q === 0.72 && ladder.at(-1).edge >= MIN_EDGE && ladder.at(-1).q === 0.4 && ladder.every((s, i) => i === 0 || s.edge < ladder[i - 1].edge || s.q < ladder[i - 1].q),
    `일기 사진 줄이기: 150KB 안에 들 때까지 화질(0.72 → 0.4) 다음 크기(80%, ${MIN_EDGE}px까지) 차례로 줄인다 (${ladder.length}단계)`);
  const entry = { id: 'e1', date: '2027-01-06', company: 'A', saw: '본 것', for: ['stu'], photo: { bytes: 1, w: 1, h: 1 } };
  const plain = bundle([entry], { nick: 'a' });
  const withPhoto = bundle([entry], { nick: 'a' }, new Date(), null, { e1: 'data:image/jpeg;base64,QUJD' });
  check(!('photo' in plain.entries[0]) && withPhoto.entries[0].photo === 'data:image/jpeg;base64,QUJD' && withPhoto.v === 1 && !JSON.stringify(plain).includes('bytes') && asText([entry], { nick: 'a' }, (k) => k).includes('사진 있음'),
    '내보내기 파일: 사진은 주었을 때만 그 일기의 photo 칸으로 들어가고(판 번호는 그대로 1), 글로 복사에는 "사진 있음"만 적힌다');
  check(isFull({ name: 'QuotaExceededError' }) && isFull({ code: 22 }) && !isFull(new Error('다른 오류')), '저장 공간이 모자란 오류를 알아본다');
  const [diaryV, settingsV, idbJs, sw] = await Promise.all(['views/diary.js', 'views/settings.js', 'idb.js', 'sw.js'].map(read));
  check(/bundle\(unsent, getProfile\(\)\);\s*\n\s*if \(sendTo\)/.test(diaryV) && diaryV.includes('talksFor(unsent, getTalks()), photos)') && settingsV.includes('talksFor(ready, getTalks(), true), photos)'),
    '사진은 파일로 내려받을 때만 들어가고, 모으는 곳 주소로 보내는 묶음에는 없다');
  check(diaryV.includes("await savePhoto(id, photoNew.blob)") && diaryV.includes('저장 공간이 모자라 사진을 못 담았어요') && diaryV.includes('dropPhoto(e.id)') && idbJs.includes("indexedDB.open('ces2027', 3)") && idbJs.includes("'photo'"),
    '일기 사진: 이 폰(IndexedDB)에 담고, 저장 공간이 모자라면 한 줄로 알리고, 일기를 지우면 사진도 지운다');
  check(!/fetch\(|sendBeacon|XMLHttpRequest|innerHTML/.test((await Promise.all(['photo.js', 'photo-store.js'].map(read))).join('\n')), '사진 코드는 스스로 어디로도 보내지 않는다');
  check(['"photo.js"', '"photo-store.js"', '"idb.js"'].every((f) => sw.includes(f)), '사진 코드는 인터넷 없이 담아 두는 목록에 있다');
  const firstScreen = (await Promise.all(['app.js', 'store.js', 'data.js', 'offline.js', 'notify.js', 'alerts.js', 'dom.js', 'views/map.js', 'views/card.js'].map(read))).join('\n');
  check(!/photo/.test(firstScreen), '사진 코드는 첫 화면에 싣지 않는다');
}

// 회사 링크(R48)는 2026-12-06에 뺐다(항목 137). 회사 카드의 공식 링크 · 보내기는 남는다.
{
  const read = (p) => readFile(join(dist, p), 'utf8');
  const share = await import('../web/share.js');
  const settingsV = await read('views/settings.js');
  check(share.officialLinks === undefined && !/회사 링크|linksRow|공식링크/.test(settingsV) && typeof share.companyText === 'function',
    '설정의 "회사 링크"는 뺐다(회사 카드의 보내기는 남는다)');
}

// 12/5 회사 이름이 드는 기능(장부 224): 회사 카드의 "보내기"(글 한 덩이)와 갈 곳을 달력 파일(.ics)로. 둘 다 폰 안에서 글만 만들고 어디로도 보내지 않는다.
{
  const read = (p) => readFile(join(dist, p), 'utf8');
  const { companyText, planIcs } = await import('../web/share.js');
  const link = 'https://exhibitors.ces.tech/8_0/exhibitor/exhibitor-details.cfm?exhid={id}';
  const placeKo = new Map([['LVCC_C', '센트럴'], ['VEN_G', '베네시안 G']]);
  const row = ['A/1', 'Alpha, Inc.', '', 0, '', 0, 0, ['21108@LVCC_C', '61300@VEN_G']];
  const t = companyText(row, placeKo, link, '2026-11-30').split('\n');
  const none = companyText(['B', 'Beta', '', 0, '', 0, 0, []], placeKo, link, '2026-11-30').split('\n');
  check(t[0] === 'Alpha, Inc.' && t[1] === '부스 21108 · 센트럴' && t[2] === '부스 61300 · 베네시안 G' && t[3].endsWith('exhid=A%2F1') && /비공식/.test(t[4]) && none[1] === '부스 미정',
    '회사 보내기: 이름 · 부스와 장소(셋까지) · 공식 주소(id 인코딩) · "비공식"과 받은 날 한 줄');
  const ics = planIcs([{ date: '2027-01-06', rows: [{ row, start: 10 * 60 }, { row: ['B', 'Beta; 가나다라마바사아자차카타파하 긴 이름 긴 이름 긴 이름 긴 이름', '', 0, '', 0, 0, []], start: null }] }], placeKo, link, 30, new Date('2026-12-05T00:00:00Z'));
  const lines = ics.text.split('\r\n');
  check(ics.count === 2 && lines[0] === 'BEGIN:VCALENDAR' && ics.text.includes('DTSTART:20270106T180000Z') && ics.text.includes('DTEND:20270106T183000Z')
    && ics.text.includes('DTSTART;VALUE=DATE:20270106') && ics.text.includes('DTEND;VALUE=DATE:20270107') && ics.text.includes('SUMMARY:Alpha\\, Inc.')
    && lines.every((l) => new TextEncoder().encode(l).length <= 75) && ics.text.endsWith('END:VCALENDAR\r\n'),
    '갈 곳 달력 파일: 라스베이거스 10:00은 UTC 18:00, 한 곳 30분, 때를 모르면 하루 종일, 쉼표 · 쌍반점은 풀어 쓰고, 줄은 75바이트에서 접는다');
  const [mapV, filesV] = await Promise.all(['views/map.js', 'views/settings-files.js'].map(read));
  check(!mapV.includes('shareBtn(') && mapV.includes('비공식 앱 · 공식 정보는 CES에서 확인') && filesV.includes("make('ics')") && filesV.includes('ces2027-갈곳-${today()}.ics')
    && !/fetch\(|sendBeacon|XMLHttpRequest/.test(filesV),
    '회사 카드에 "비공식 앱 · 공식 정보는 CES에서 확인" 한 줄(지도 카드의 "보내기"는 뺐다), 옛 설정 화면의 갈 곳 목록에 "달력으로"(폰 안에서 파일만 만든다)');
}

// 앱 줄이기(지도 + 명함 QR): 고른 회사(★) · 한 번에 넣기 주소(?pick=) · 홀까지 구글맵 길 찾기. 폰에 남은 일기 · 후기는 지우지 않는다.
{
  const P = await import('../web/picks.js');
  const places = await json('data/places.json');
  const placeBy = new Map(places.places.map((p) => [p.k, p]));
  const ids = P.parsePick(' A1B2C3D4E5, 00130000008Rr46AAC ,bad!,x, 00130000008Rr46AAC,%20');
  check(ids.join(' ') === 'A1B2C3D4E5 00130000008Rr46AAC' && P.parsePick(null).length === 0 && P.parsePick(Array.from({ length: 300 }, (_, i) => `abcdef${i}`).join(',')).length === 200,
    '한 번에 넣기(?pick=): 쉼표로 나눈 id만 받고(꼴이 틀린 것은 버린다), 같은 것은 한 번, 200개까지');
  const had = [{ id: 'keep01', day: 2, seen: true }];
  const m = P.mergePicks(had, ['keep01', 'new001', 'gone01'], (id) => id !== 'gone01');
  check(m.added === 1 && m.had === 1 && m.unknown === 1 && m.list.length === 2 && m.list[0] === had[0] && m.list[1].id === 'new001' && had.length === 1,
    '한 번에 넣기는 더하기만 한다: 이미 고른 것(날짜 · 다녀옴 표시)은 그대로, 목록에 없는 회사는 넣지 않고 센다');
  const gates = ['LVCC_W', 'LVCC_N', 'LVCC_C', 'LVCC_S2', 'VEN_G', 'ARIA', 'NOPE'].map((k) => P.gateOf(k, placeBy)?.ko || null);
  const urls = P.GATES.map((g) => P.routeUrl(places, placeBy.get(g.k)));
  check(gates.join('|') === 'LVCC 웨스트 홀|LVCC 노스 홀|LVCC 센트럴 홀|LVCC 사우스 홀|베네시안 엑스포|아리아 · C Space|'
    && urls.every((u) => u && u.startsWith('https://www.google.com/maps/dir/?api=1&destination=') && !/[?&]key=|travelmode/.test(u))
    && urls[1].includes(encodeURIComponent('Las Vegas Convention Center North Hall, 3150 Paradise Rd')) && urls[4].includes(encodeURIComponent('Venetian Expo, 201 Sands Ave')) && P.routeUrl(places, placeBy.get('BEACH')) === null,
    '홀까지 길: 다섯 큰 홀(LVCC 웨스트 · 노스 · 센트럴 · 사우스, 베네시안 엑스포)마다 구글맵 길 찾기 주소(Maps URLs, 키 없음, 가는 수단은 구글맵에서 고른다)');
  const [appS, findS, cssS, cardS, storeS, prepS, prepViewS] = await Promise.all(['app.js', 'views/find.js', 'app.css', 'views/card.js', 'store.js', 'prep.js', 'views/prep.js'].map((f) => readFile(join(dist, f), 'utf8')));
  check(appS.includes("get('pick')") && appS.includes("sessionStorage.setItem('ces2027.pickIn', pick)") && appS.includes('history.replaceState') && findS.includes('mergePicks(getInterests(), parsePick(incoming)')
    && findS.includes("'구글맵으로 길 찾기'") && findS.includes('구글맵 오프라인 지도를 미리 받아 두세요') && /\[data-offline\] \.fc-offline \{ display: block; \}/.test(cssS) && /\.fc-offline \{ display: none;/.test(cssS)
    && /\.fc-booth \{ font-size: calc\(30px/.test(cssS) && /\.fc-name \{ font-size: calc\(19px/.test(cssS) && /\.fc-hall \{ font-size: calc\(18px/.test(cssS) && findS.includes('#/map/at/'),
    '고른 회사 화면: 부스 번호 30px · 이름 19px · 홀 18px(글자 크기 단계를 따른다), 줄을 누르면 홀 지도의 부스 자리, 홀마다 "구글맵으로 길 찾기"와 인터넷이 없을 때만 보이는 "오프라인 지도를 미리 받아 두세요"');
  check(/\.fc-page \{[^}]*word-break: keep-all; overflow-wrap: anywhere;/.test(cssS) && /\.mapx \{[^}]*word-break: keep-all; overflow-wrap: anywhere;/.test(cssS) && /\.note\.warn \{ color: var\(--warn\); font-weight: 700; \}/.test(cssS) && /saved\.classList\.toggle\('warn', \['late', 'none'\]/.test(findS),
    '첫 화면과 지도 탭(안내 글 · 회사 카드): 글은 낱말을 지켜 줄을 바꾸고(긴 이름만 안에서 끊는다), 못 담았을 때만 담김 줄에 경고 꾸밈(.note.warn)이 붙는다');
  // 지우는 코드가 없다: 앱 뼈대 · 새 화면은 일기 · 후기 · 만난 사람 · 명함 칸을 비우지 않는다(지운 번역 설정 셋만 치운다).
  const removed = [...appS.matchAll(/removeItem\(([^)]*)\)/g)].map((x) => x[1]);
  check(!/clearMine|localStorage\.clear|indexedDB\.deleteDatabase/.test(appS + findS + cardS + prepS + prepViewS) && removed.every((r) => r.includes('ces2027.${k}')) && !/removeItem/.test(findS.replace("sessionStorage.removeItem(PICK_IN)", '') + prepS + prepViewS) && storeS.includes("load('diary.v1', [])"),
    '폰에 남은 일기 · 후기 · 만난 사람 · 명함은 지우지 않는다(앱 뼈대 · 고른 회사 · 챙길 것 · 명함 화면에 지우는 코드가 없다)');
  // 폰에 넣는 정식 배치도(R90): 읽기 · 거절 · 층 잇기 · 가까운 곳. 배치도는 지어낸 것이다(scripts/fake-planfile.mjs).
  {
    const FP = await import('../web/floorplan.js');
    const { fakePlanOf } = await import('./fake-planfile.mjs');
    const { doc, at, lost } = await fakePlanOf(dist);
    const text = JSON.stringify(doc), res = FP.parsePlan(text), plan = FP.openPlan(res.doc);
    const bad = (make) => { const d = JSON.parse(text); make(d); const r = FP.parsePlan(d); return !r.ok && typeof r.error === 'string' && r.error && !r.error.includes('\n'); };
    const bads = [(d) => { d.kind = 'x'; }, (d) => { d.v = 2; }, (d) => { delete d.got; }, (d) => { d.floors = []; }, (d) => { d.floors[0].id = d.floors[1].id; }, (d) => { d.floors[0].places = ['lvcc w']; }, (d) => { d.floors[0].booths[0][2] = [1]; }, (d) => { d.floors[0].spots[0][1] = '1'; }, (d) => { d.floors[0].walk.bits = 'AA=='; }, (d) => { d.links[0][4] = 'T99'; }, (d) => { d.links[0][7] = 'maybe'; }];
    const worst = Math.max(...[...at].map(([k, [x, z]]) => { const b = plan.booths.get(k); return b ? Math.hypot(b.x - x, b.z - z) : Infinity; }));
    check(res.ok && FP.looksLikePlan(text) && !FP.looksLikePlan('{"이름":"목록"}') && !FP.parsePlan(text.slice(0, 900)).ok && bads.every(bad) && worst < 0.11 && lost.every((k) => !plan.booths.has(k)),
      `정식 배치도(R90): 지어낸 묶음을 읽으면 부스 ${at.size}개가 적은 자리 그대로이고(가장 큰 차이 ${worst.toFixed(2)}m), 틀린 꼴 ${bads.length + 1}가지는 한 줄로 거절한다`);
    const T1 = plan.floors.get('T1'), b1 = T1.booths[0], aisle = [b1.x + b1.w * 0.8, b1.z];
    check(T1.walk.how === 'guess' && !T1.walk.at(b1.x - b1.w / 4, b1.z - b1.d / 4) && T1.walk.at(...aisle) && !T1.walk.at(-99999, 0) && plan.floors.get('T4').walk === null && plan.links.find((l) => l.k === 'lift').guess === 'link' && plan.links.find((l) => l.k === 'esc').guess === '',
      '정식 배치도(R90): 걸을 수 있는 자리는 부스 칸에서 막히고 통로에서 열리며 짐작이라고 적혀 있다. 바닥을 모르는 층은 없다고 한다. 층 잇기도 짐작이면 짐작이라고 적혀 있다');
    const up = FP.climbText(plan, 'T1', 'T2', null), near = FP.nearest(plan, 'wc', 'west', 2, [0, 0]), none = FP.nearest(plan, 'wc', 'north', 1, [0, 0]);
    check(up === '2층으로 · 에스컬레이터' && FP.climbText(plan, 'T1', 'T1') === '' && near.length === 4 && near[0].same && near.slice(1).every((v) => !v.same && v.climb === '1층으로 · 에스컬레이터') && none.length === 0 && FP.spotText(plan, T1.spots.find((s) => s.k === 'lift')) === '승강기 · 2층으로(짐작)',
      '정식 배치도(R90): 다른 층은 오르내리는 곳과 함께 말하고, 가까운 곳은 같은 층부터이며, 글 없이 읽은 승강기의 층은 짐작이라고 말한다');
    const PM = await import('../web/planmarks.js');
    const put = (list) => PM.arrange(list.map(([k, sx, sy, text], i) => ({ id: String(i), k, sx, sy, text })));
    const wc = put([['wcw', 50, 50], ['wcm', 52, 50], ['wca', 50, 53], ['esc', 55, 52], ['door', 50, 50, 'W1']]);
    const apart = wc.every((a, i) => wc.slice(0, i).every((b) => Math.abs(a.sx - b.sx) >= (a.w + b.w) / 2 || Math.abs(a.sy - b.sy) >= (a.h + b.h) / 2));
    check(wc.length === 3 && wc.find((m) => m.fam === 'wc').kinds.join() === 'wcw,wcm,wca' && apart && PM.GLYPH.wcw[0].fill !== PM.GLYPH.wcm[0].fill,
      '장소 표시(R90): 한 자리의 여 · 남 · 모두는 한 표시에 나란히 다 보이고, 다른 표시는 비켜서 겹치지 않는다. 여자와 남자는 그림의 꼴이 달라요');
    // 공개 저장소에 배치도가 없다: 묶음의 꼴을 한 파일이 dist의 자료에 없다
    const files = (await readdir(join(dist, 'data'), { recursive: true })).filter((f) => f.endsWith('.json'));
    const plans = []; for (const f of files) if (FP.looksLikePlan((await readFile(join(dist, 'data', f), 'utf8')).slice(0, 200))) plans.push(f);
    const fpS = await readFile(join(dist, 'floorplan.js'), 'utf8');
    check(files.length > 10 && !plans.length && !/fetch\(|localStorage|innerHTML|sendBeacon/.test(fpS), `정식 배치도(R90): 공개판의 자료 ${files.length}개에 배치도가 없고, 읽는 코드는 밖으로 보내지 않는다`);
  }
  // 지하 · 땅 위 · 고가(R91)
  {
    const WY = await import('../web/ways.js');
    const places = JSON.parse(await readFile(join(dist, 'data/places.json'), 'utf8')), osm = JSON.parse(await readFile(join(dist, 'data/osm-map.json'), 'utf8'));
    const kinds = [['루프', 'under'], ['루프로 센트럴역, 거기서 걸어서', 'under'], ['모노레일', 'high'], ['셔틀', 'ground'], ['Tech Express', 'ground'], ['걸어서', 'ground'], ['', null]];
    check(kinds.every(([t, k]) => WY.wayOf(t) === k) && WY.wayLine('루프') === '지하 · 루프' && WY.wayLine('걸어서') === '걸어서' && new Set(['under', 'ground', 'high'].map((k) => JSON.stringify(WY.partsOf(k)))).size === 3,
      '지하 · 땅 위 · 고가(R91): 탈것의 글에서 갈래를 읽어 글자로 말하고, 줄의 꼴이 셋 다 다르다');
    const list = places.rides.list, mono = list.filter((r) => r.k === 'rail');
    check(list.length === 11 && list.every((r) => (r.board ? ['under', 'ground', 'high'].includes(r.board) && r.src.length && r.src.every((u) => /^https:\/\//.test(u)) : true)) && mono.length === 2 && mono.every((r) => r.board === 'high') && /^\d{4}-\d\d-\d\d$/.test(places.rides.read) && WY.boardText(null).includes('모름'),
      `지하 · 땅 위 · 고가(R91): 역 ${list.length}곳의 타는 높이는 모두 출처 주소가 있고(지하 ${list.filter((r) => r.board === 'under').length} · 지상 ${list.filter((r) => r.board === 'ground').length} · 고가 ${mono.length}), 모르는 역은 모름이라고 말한다`);
    // 루프의 굴은 걷는 길이 아니다: 굴의 점들이 길(roads)에 그대로 들어 있지 않다
    const same = new Set(osm.roads.map((r) => r[2].join()));
    const len = osm.loop.filter((l) => l[0]).reduce((s, [, f]) => { for (let i = 2; i < f.length; i += 2) s += Math.hypot(f[i] - f[i - 2], f[i + 1] - f[i - 1]); return s; }, 0);
    check(osm.loop.length > 60 && len > 5000 && osm.loop.every(([, f]) => !same.has(f.join())) && osm.counts.loop === osm.loop.length, `지하 · 땅 위 · 고가(R91): 루프의 굴 ${(len / 1000).toFixed(1)}km는 걷는 길에 섞여 있지 않다`);
  }
  // 날마다의 동선(R85): 파일 살피기 · 때 차례 · 거절 · 지도의 점. 동선은 지어낸 것이다.
  {
    const PR = await import('../web/prep.js');
    const ST = await import('../web/stops.js');
    const places = JSON.parse(await readFile(join(dist, 'data/places.json'), 'utf8'));
    const osm = JSON.parse(await readFile(join(dist, 'data/osm-map.json'), 'utf8'));
    const plan = { 동선: [{ 날: '2027-01-06', 줄: [{ id: 'c', 때: '13:00', 글: '연습 점심', 위치: [36.13, -115.16] }, { 글: '연습 자유 시간' }, { id: 'a', 때: '9:30', 글: '연습 회사', 부스: '10001@LVCC_N', 모르는칸: 1 }, { id: 'b', 때: '11:00', 글: '연습 발표', 장소: 'FONT', 탈것: '루프', 공식: true }] }] };
    const good = PR.parsePrepList(JSON.stringify(plan));
    const rows = good.stops?.[0]?.줄 || [];
    const withList = PR.parsePrepList(JSON.stringify({ ...plan, 묶음: [{ id: 'g', 제목: '묶음', 줄: [{ id: 'i', 글: '줄' }] }] }));
    const listOnly = PR.parsePrepList(JSON.stringify({ 묶음: [{ id: 'g', 제목: '묶음', 줄: [{ id: 'i', 글: '줄' }] }] }));
    const row = (r) => ({ 동선: [{ 날: '2027-01-06', 줄: [{ 글: '연습', ...r }] }] });
    const bads = [row({ 글: ' ' }), row({ 때: '25:00' }), row({ 부스: '10001' }), row({ 장소: 'lvcc n' }), row({ 위치: [-115.16, 36.13] }), row({ 위치: '36.13' }), row({ 더: 3 }), { 동선: {} }, { 동선: [{ 날: '2027-02-01', 줄: [{ 글: '연습' }] }] }, { 동선: [{ 날: '2027-01-06', 줄: [] }] }, { 동선: [plan.동선[0], plan.동선[0]] }, { 동선: [{ 날: '2027-01-06', 줄: [{ id: 'x', 글: '가' }, { id: 'x', 글: '나' }] }] }, { 동선: [{ 날: '2027-01-06', 줄: Array.from({ length: ST.MAX_STOPS + 1 }, () => ({ 글: '연습' })) }] }]
      .map((d) => PR.parsePrepList(JSON.stringify(d)));
    const pins = ST.stopPins(good.stops, { info, places, spotOf: () => ({ x: 5, z: 6, w: 3, d: 3 }), placeOf: (k) => (k === 'FONT' ? { center: [7, 8] } : null), seen: { b: true } });
    check(good.ok && good.doc == null && rows.map((r) => r.id).join() === 'a,b,c,2027-01-06-2' && rows[0].때 === '09:30' && !('모르는칸' in rows[0]) && withList.ok && withList.doc && withList.stops.length === 1 && listOnly.ok && !listOnly.stops
      && bads.every((r) => !r.ok && typeof r.error === 'string' && r.error && !r.error.includes('\n')),
      `날마다의 동선(R85): 동선만 든 파일도 받고 때 차례로 세우며(때 없는 줄은 앞 줄을 따라간다: ${rows.map((r) => r.id).join(' ')}), 틀린 꼴 ${bads.length}가지는 한 줄로 거절한다. 동선이 없는 파일은 동선을 말하지 않는다`);
    check(pins.length === 4 && pins.map((p) => p.no).join() === '1,2,3,4' && pins.every((p) => p.day === 1) && pins[0].x === 5 && pins[1].x === 7 && pins[1].seen && !pins[0].seen && Math.abs(pins[2].x) < 1 && Math.abs(pins[2].z) < 1 && !ST.placed(pins[3]) && ST.underground(rows[1]) && !ST.underground(rows[0]),
      '날마다의 동선(R85): 부스 · 장소 · 위도 경도가 지도의 점이 되고, 자리를 모르는 줄은 번호만 받는다');
    // 건너뛰기(R94): 건너뛴 곳은 다음 갈 곳에서 빠지되(seen) 다녀온 것과 갈린다(skip). 다녀온 곳을 건너뛴 표시가 덮지 않는다.
    {
      const sk = ST.stopPins(good.stops, { info, places, spotOf: () => ({ x: 5, z: 6, w: 3, d: 3 }), placeOf: () => null, seen: { b: true }, skip: { a: true, b: true } });
      check(sk[0].seen && sk[0].skip && sk[1].seen && !sk[1].skip && !sk[2].seen && !sk[2].skip && pins.every((p) => p.skip === false) && sk.map((p) => p.no).join() === '1,2,3,4',
        '건너뛰기(R94): 건너뛴 정류장은 다음 갈 곳에서 빠지고 다녀온 곳과 갈린다. 다녀온 곳은 그대로 다녀온 곳이고 번호는 바뀌지 않는다');
    }
    // 자료에 없는 부스: 파일이 준 위치가 있으면 거기에 찍고 「홀 가운데」라고 하지 않는다. 위치도 없을 때만 홀 가운데다.
    const lost = ST.stopPins([{ 날: '2027-01-06', 줄: [{ id: 'p', 글: '연습', 부스: '99998@LVCC_N', 위치: [36.13, -115.16] }, { id: 'q', 글: '연습', 부스: '99999@LVCC_N' }] }], { info, places, spotOf: () => null, placeOf: () => ({ center: [7, 8] }) });
    check(Math.abs(lost[0].x) < 1 && lost[0].given && !lost[0].rough && lost[1].x === 7 && lost[1].rough && !lost[1].given && !pins.some((p) => p.given || p.rough), '날마다의 동선(R85): 자료에 없는 부스는 파일의 위치에 찍고, 위치도 없을 때만 홀 가운데에 찍었다고 말한다');
    check(ST.ROUTE_FROM === info.show.pre[0].date && ST.ROUTE_TO === info.show.to, `날마다의 동선(R85): 받는 날(${ST.ROUTE_FROM} ~ ${ST.ROUTE_TO})이 앱의 날 칩과 같다`);
    // 저장소는 공개다: 동선 꼴(날마다의 줄)이 든 자료 파일이 dist에 없다. Tech Express 자리는 공식 지도대로 패러다이스 길(x 460 ~ 477) 동쪽이다.
    const te = places.landmarks.find((m) => m.c === 'lvcc' && /^Tech Express/.test(m.ko)), link = places.links.find((l) => l.ko === 'Tech Express');
    check(te.at[0] > 480 && te.at.join() === link.from.at.join() && osm.stations.some((x) => x[0] === '루프 웨스트 홀역') && osm.counts.stations === osm.stations.length, `타는 곳: LVCC의 Tech Express(${te.at.join(', ')})는 패러다이스 길 동쪽이고 셔틀 선과 같은 자리다. 루프 역이 둘 다 있다`);
    const stopsS = await readFile(join(dist, 'stops.js'), 'utf8');
    check(!/fetch\(|localStorage|innerHTML|sendBeacon/.test(stopsS), '날마다의 동선(R85): 셈 모듈은 보내지도 저장하지도 HTML로 그리지도 않는다');
    // 사람별 동선(R92): 「사람」과 정류장의 「누구」. 이름은 지어낸 것이다.
    {
      const who = { 사람: [{ id: 'A', 이름: '연습 가' }, { id: 'B', 이름: '연습 나' }, { id: 'C', 이름: '연습 다' }], 동선: [{ 날: '2027-01-06', 줄: [{ id: 'w1', 글: '모두', 때: '09:05' }, { id: 'w2', 글: '가', 때: '09:50', 누구: ['A'] }, { id: 'w3', 글: '가와 나', 때: '11:05', 누구: ['A', 'B', 'A'] }, { id: 'w4', 글: '빈 누구', 때: '12:20', 누구: [] }] }] };
      const ok = PR.parsePrepList(JSON.stringify(who));
      const r = ok.stops?.[0]?.줄 || [];
      const person = (p) => ({ ...who, 사람: [p] , 동선: [{ 날: '2027-01-06', 줄: [{ 글: '연습' }] }] });
      const badWho = [{ ...who, 사람: {} }, person({ id: 'a b', 이름: '연습' }), person({ id: 'A' }), person({ id: 'A', 이름: '가'.repeat(21) }), { ...who, 사람: [{ id: 'A', 이름: '가' }, { id: 'A', 이름: '나' }] }, { ...who, 사람: Array.from({ length: ST.MAX_PEOPLE + 1 }, (_, i) => ({ id: `p${i}`, 이름: '연습' })) },
        { ...who, 사람: [{ id: 'A', 이름: '가' }] }, { 동선: [{ 날: '2027-01-06', 줄: [{ 글: '연습', 누구: 'A' }] }] }, { 동선: [{ 날: '2027-01-06', 줄: [{ 글: '연습', 누구: ['A'] }] }] }].map((d) => PR.parsePrepList(JSON.stringify(d)));
      check(ok.ok && ok.people.length === 3 && !('누구' in r[0]) && r[1].누구.join() === 'A' && r[2].누구.join() === 'A,B' && !('누구' in r[3]) && good.ok && good.people.length === 0 && listOnly.people == null
        && badWho.every((x) => !x.ok && typeof x.error === 'string' && x.error && !x.error.includes('\n')),
        `사람별 동선(R92): 「사람」과 「누구」를 받고(같은 id는 한 번, 빈 「누구」는 모두의 것), 틀린 꼴 ${badWho.length}가지는 한 줄로 거절한다. 「사람」이 없는 동선은 그대로 받는다`);
      check(r.map((x) => ST.forWho(x, 'A')).join() === 'true,true,true,true' && r.map((x) => ST.forWho(x, 'B')).join() === 'true,false,true,true' && r.every((x) => ST.forWho(x, '')) && ST.peopleIn(ok.stops, ok.people).map((p) => p.id).join() === 'A,B' && ST.peopleIn(good.stops, []).length === 0,
        '사람별 동선(R92): 한 사람을 고르면 그 사람과 모두의 정류장만 그 사람 것이고, 칩은 동선에 나오는 사람만 선다');
      const { nowNext } = await import('../web/timeline.js');
      const timed = r.map((x, i) => ({ ...x, min: [545, 590, 665, 740][i] })), ids = (m, w) => { const n = nowNext(timed, m, w); return [n.now?.id, n.next?.id].join(); };
      check(ids(560, '') === 'w1,w2' && ids(560, 'B') === 'w1,w3' && ids(600, 'B') === 'w1,w3' && ids(600, 'A') === 'w2,w3' && ST.beforeFor(r, r[2], '')?.id === 'w2' && ST.beforeFor(r, r[2], 'B')?.id === 'w1' && ST.beforeFor(r, r[0], 'B') === null && ST.beforeFor(r, {}, 'B') === null && ST.whoText(r[2], ok.people) === '연습 가 · 연습 나' && ST.whoText(r[0], ok.people) === '',
        '사람별 동선(R92): 지금 · 다음과 바로 앞 곳은 다른 사람만의 정류장을 건너뛴다');
    }
  }
  // 전시 날의 「다음 갈 곳」(R104): 날은 라스베이거스 날짜, 차례는 지도와 같은 셈(stops.js의 goalOf).
  {
    const NX = await import('../web/nextup.js');
    const { OUR_ROUTE } = await import('../web/ourroute.js');
    const info = await json('data/info.json'), places = await json('data/places.json');
    const at = (date, o = {}) => NX.nextToday({ date, info, places, stops: OUR_ROUTE, ...o });
    const all = (d) => Object.fromEntries(OUR_ROUTE[d].줄.map((s) => [s.id, true]));
    check(NX.todayIn(new Date('2027-01-07T16:59:00+09:00')) === '2027-01-06' && NX.todayIn(new Date('2027-01-07T17:01:00+09:00')) === '2027-01-07' && NX.mayBeFair('2027-01-06') && !NX.mayBeFair('2027-01-04') && !NX.mayBeFair('2027-01-10'), '전시 날의 다음 갈 곳(R104): 날은 라스베이거스 자정에 바뀐다(한국 시간 17시)');
    const firsts = OUR_ROUTE.map((d) => at(d.날));
    check(firsts.every((n, i) => n.kind === 'stop' && n.id === OUR_ROUTE[i].줄[0].id && n.code && n.hall && n.no === 1 && n.total === OUR_ROUTE[i].줄.length && n.href === `#/map/day/${i + 1}/${n.id}`) && ['2027-01-04', '2027-01-05', '2027-01-09', '2027-01-10'].every((d) => at(d) === null),
      `전시 날의 다음 갈 곳(R104): 사흘 다 첫 곳 · 부스 · 홀이 나오고(${firsts.map((n) => `${n.name} ${n.code} ${n.hall}`).join(' / ')}), 볼 것이 없는 날은 비운다`);
    const pick = { interests: [{ id: 'x', day: 1 }], rows: new Map([['x', ['x', '연습 회사', '', '', '', '', '', ['12345@LVCC_N']]]]) };
    const two = at('2027-01-06', { seen: { [OUR_ROUTE[0].줄[0].id]: true } }), done = at('2027-01-06', { seen: all(0) }), left = at('2027-01-06', { seen: all(0), ...pick });
    const own = [{ 날: '2027-01-06', 줄: [{ id: 'a', 때: '09:00', 글: '자리 없는 곳' }, { id: 'b', 때: '10:00', 글: '가', 부스: '12345@LVCC_N', 누구: ['A'] }, { id: 'c', 때: '11:00', 글: '나', 장소: 'LVCC_W', 누구: ['B'] }] }];
    check(two.no === 2 && done.kind === 'done' && done.total === OUR_ROUTE[0].줄.length && left.kind === 'pick' && left.href === '#/map/at/x/LVCC_N%7C12345' && at('2027-01-06', { stops: [] }) === null
      && at('2027-01-06', { stops: own }).id === 'b' && at('2027-01-06', { stops: own, who: 'B' }).id === 'c' && at('2027-01-06', { stops: own, seen: { b: true, c: true } }).id === 'a',
      '전시 날의 다음 갈 곳(R104): 다녀온 곳은 건너뛰고, 고른 사람의 것에서 고르며, 자리를 모르는 곳이 남았으면 다 돌았다고 하지 않는다. 다 돌았으면 그 날로 고른 회사, 그것도 없으면 다 돌았다고 말한다');
  }
  // 건너뛴 곳(R94)은 첫 화면의 다음 갈 곳에서도 빠진다: 지도의 「차례」와 같은 곳을 가리킨다.
  {
    const NX = await import('../web/nextup.js');
    const { OUR_ROUTE } = await import('../web/ourroute.js');
    const info = await json('data/info.json'), places = await json('data/places.json');
    const [a, b] = OUR_ROUTE[0].줄, at = (o) => NX.nextToday({ date: OUR_ROUTE[0].날, info, places, stops: OUR_ROUTE, ...o });
    const f = await readFile(join(dist, 'todaynext.js'), 'utf8');
    check(at({ skip: { [a.id]: true } }).id === b.id && at({ skip: { [a.id]: true } }).no === 2 && at({}).id === a.id && at({ seen: { [a.id]: true }, skip: { [b.id]: true } }).id === OUR_ROUTE[0].줄[2].id && /skip: getStopsSkip\(\)/.test(f),
      '전시 날의 다음 갈 곳(R104): 건너뛴 곳(R94)은 넘어가고 번호는 그대로다');
    const both = await Promise.all(['views/find.js', 'views/floormap.js'].map((x) => readFile(join(dist, x), 'utf8')));
    check(both.every((src) => /import \{[^}]*\btodayNext\b[^}]*\} from '\.\.\/todaynext\.js';/.test(src) && !/nextToday|goalOf|getStops\b/.test(src)),
      '고른 회사 화면의 칸(R104)과 층 지도의 한 줄(R107)은 같은 셈(todaynext.js)을 부르고, 따로 세지 않는다');
  }
  // 「오늘」은 한 가지다(R104): 일정을 고르는 화면은 전시 기간에 라스베이거스의 날을 쓰고, 걸은 길 · 기록의 날짜는 폰의 날 그대로다.
  {
    const NX = await import('../web/nextup.js');
    const P = await import('../web/prep.js');
    const src = async (f) => readFile(join(dist, f), 'utf8');
    const at = (s) => NX.fairNow(new Date(s));
    const out = new Date(2027, 0, 4, 9, 30), late = new Date(2027, 0, 12, 9, 30); // 폰의 1/4 · 1/12 아침(라스베이거스는 어디서 돌려도 기간 밖)
    check(at('2027-01-06T10:00:00-08:00').date === '2027-01-06' && at('2027-01-06T10:00:00-08:00').min === 600 && at('2027-01-06T23:59:00-08:00').date === '2027-01-06' && at('2027-01-07T00:00:00-08:00').date === '2027-01-07' && at('2027-01-07T00:00:00-08:00').min === 0
      && NX.fairNow(out).date === '2027-01-04' && NX.fairNow(out).min === 570 && NX.fairNow(late).date === '2027-01-12' && P.todayKey(new Date('2027-01-08T12:00:00-08:00')) === '2027-01-08',
      '오늘(R104): 라스베이거스가 1/5 ~ 1/9이면 그 날과 시각, 아니면 폰의 날과 시각이다');
    // 서울 시간대인 폰(이 시험이 어느 시간대에서 돌든 같다)
    const seoul = (s) => { const d = new Date(s), k = new Date(d.getTime() + 9 * 3600000); d.getFullYear = () => k.getUTCFullYear(); d.getMonth = () => k.getUTCMonth(); d.getDate = () => k.getUTCDate(); d.getHours = () => k.getUTCHours(); d.getMinutes = () => k.getUTCMinutes(); const f = NX.fairNow(d); return `${f.date.slice(5)} ${f.min}`; };
    const says = ['05T16:59', '05T17:00', '05T18:00', '05T23:59', '06T00:00', '06T17:00'].map((x) => seoul(`2027-01-${x}:00+09:00`)).join();
    check(says === '01-05 1019,01-05 1020,01-05 1080,01-05 1439,01-05 420,01-06 0', `오늘(R104): 한국 1/5에는 밤까지 폰의 시각이고, 한국이 1/6이 되면 라스베이거스 시각이다 (${says})`);
    const m = await src('views/map.js'), tr = await src('views/trip.js'), rec = await src('views/record.js'), mo = await src('motion.js');
    check(/const nowDay = \(\) => \(info \? dayKeyOf\(info, fairNow\(\)\.date\) : null\);/.test(m) && !/new Date\(\)/.test(m) && /const minuteNow = \(\) => fairNow\(\)\.min;/.test(tr) && !/new Date\(\)/.test(tr)
      && /const today = dayKey\(Date\.now\(\)\);/.test(m) && !/fairNow|vegasNow/.test(rec + mo), '오늘(R104): 지도의 차례와 일정·준비는 fairNow로 세고, 걸은 길과 내 기록은 폰의 날짜 그대로다');
  }
  // 앱에 든 차례(R93): 저장소와 앱은 누구나 본다. 날 · 회사 · 부스 · 차례 밖의 것(때 · 모이는 곳 · 식사 · 숙소 · 차)은 칸도 낱말도 없다.
  {
    const { OUR_ROUTE } = await import('../web/ourroute.js');
    const ST = await import('../web/stops.js');
    const IN = await import('../web/intros.js');
    const TL = await import('../web/timeline.js');
    const all = OUR_ROUTE.flatMap((d) => d.줄);
    const words = /\d{1,2}:\d\d|\d시|오전|오후|아침|점심|저녁|석식|모임|모이|집결|숙소|호텔|셔틀|택시|우버로|차로|타는 곳|연수|인솔|선생|쌤|님/;
    const odd = all.filter((r) => Object.keys(r).join() !== 'id,글,부스' || words.test(r.글));
    const again = ST.parseStops(OUR_ROUTE);
    check(OUR_ROUTE.map((d) => d.날).join() === '2027-01-06,2027-01-07,2027-01-08' && OUR_ROUTE.every((d) => Object.keys(d).join() === '날,줄' && d.줄.length) && odd.length === 0 && again.ok && JSON.stringify(again.days) === JSON.stringify(OUR_ROUTE),
      `앱에 든 차례(R93): 날마다 ${OUR_ROUTE.map((d) => d.줄.length).join(' · ')}곳, 칸은 id · 글 · 부스뿐이고 때 · 모이는 곳 같은 낱말이 없다 (${odd.map((r) => r.글).join(', ') || '없음'})`);
    const doc = JSON.parse(await readFile(join(dist, 'data/exhibitors.json'), 'utf8').catch(() => 'null'));
    if (doc) {
      const ids = new Set(doc.ex.map((r) => r[0])), booths = new Set(doc.ex.flatMap((r) => r[7]));
      const gone = IN.introIds().filter((id) => !ids.has(id));
      const lost = all.filter((r) => !booths.has(r.부스)).map((r) => r.부스);
      const n = [doc.ex.filter((r) => IN.introOf(r[0])).length, doc.ex.filter((r) => !IN.introOf(r[0]) && r[4]).length, doc.ex.filter((r) => !IN.introOf(r[0]) && !r[4]).length];
      check(gone.length === 0 && IN.introIds().every((id) => IN.introOf(id).length <= 50), `한 줄 소개(R93): 열쇠가 모두 전시사 자료에 있다 (소개 ${n[0]} · 분야만 ${n[1]} · 갈래도 없음 ${n[2]})`);
      // 차례의 한 줄 소개: 부스 번호로 찾는 줄은 모두 자료에 없는 부스이고, 차례에서 자료에 없는 부스는 모두 그 줄이 있다. 여럿이 같이 쓰는 부스에서 어느 회사인지 모르면 비어 있다.
      const at = (b) => doc.ex.filter((r) => r[7].includes(b));
      const told = all.filter((r) => IN.stopIntro(r.글, at(r.부스), r.부스)), extra = IN.introBooths();
      // 폰에 넣은 동선은 같은 부스를 다른 이름으로 적을 수 있다: 이름 뒤에 말을 붙여도 소개 수가 같다.
      const renamed = all.filter((r) => IN.stopIntro(`${r.글} 연습`, at(r.부스), r.부스));
      const guess = all.filter((r) => at(r.부스).length > 1 && !IN.companyAt(r.글, at(r.부스)) && IN.stopIntro(r.글, at(r.부스), r.부스));
      check(lost.every((b) => extra.includes(b)) && extra.every((b) => !booths.has(b) && IN.stopIntro('', [], b).length <= 35 && IN.stopIntro('', [], b).length > 0) && guess.length === 0 && renamed.length === told.length && IN.stopIntro('IonQ', [], '없는 부스') === '' && IN.stopIntro('IonQ', []) === '' && IN.stopIntro('', [], 'constructor') === '',
        `차례의 한 줄 소개(R93): ${all.length}곳 가운데 ${told.length}곳, 이름을 달리 적은 동선도 ${renamed.length}곳. 어느 회사인지 모르는 부스는 비운다`);
      lines.push(`앱에 든 차례 | 자료에 없는 부스 번호 ${lost.length}개: ${lost.join(' · ') || '없음'} (화면이 「자리는 짐작」이라고 말한다)`);
    }
    // 「시간 남으면」(R116): 차례 밖의 덤. 차례의 수에 들지 않고, 때 같은 낱말이 없고, 회사 id와 부스가 자료와 맞다. 남의 동선 · 비운 동선에는 나오지 않는다.
    {
      const OR = await import('../web/ourroute.js');
      const by = OUR_ROUTE.map((d) => OR.extrasOn(d.날, OUR_ROUTE)), extra = by.flat();
      const other = [{ 날: '2027-01-08', 줄: [{ id: 'z1', 글: '연습' }] }], old = [{ 날: '2027-01-08', 줄: OUR_ROUTE[2].줄.filter((s) => s.id !== 'd8-neura') }];
      check(by.map((x) => x.length).join() === '4,0,3' && extra.every((x) => !words.test(x.글 + x.옆) && !all.some((s) => s.글 === x.글)) && !OR.extrasOn('2027-01-08', other).length && !OR.extrasOn('2027-01-08', []).length
        && OR.onlyInOurs('2027-01-08', old).map((s) => s.id).join() === 'd8-neura' && !OR.onlyInOurs('2027-01-08', other).length && !OR.onlyInOurs('2027-01-08', OUR_ROUTE).length,
        `시간 남으면(R116): 날마다 ${by.map((x) => x.length).join(' · ')}곳이 차례 밖에 있고, 다른 동선에는 나오지 않으며, 옛 동선이면 빠진 곳을 안다`);
      // 「○○ 옆」 · 「○○과 같은 부스」의 ○○은 그 날 차례에 있는 곳이다: 차례에 없는 곳을 길잡이로 삼으면 어디인지 알 수 없다.
      const astray = OUR_ROUTE.flatMap((d, i) => by[i].flatMap((x) => { const m = x.옆.match(/^(.+?)(?: 옆|[과와] 같은 부스)$/); return m ? m[1].split(' · ').filter((n) => !d.줄.some((s) => s.글 === n)).map((n) => `${x.글} → ${n}`) : /옆|같은 부스/.test(x.옆) ? [`${x.글} → ?`] : []; }));
      check(!astray.length, `시간 남으면(R116): 길잡이로 적은 곳이 그 날 차례에 있다 (${astray.join(', ') || '없는 곳 없음'})`);
      const renamed = [{ 날: '2027-01-08', 줄: OUR_ROUTE[2].줄.filter((s) => s.id !== 'd7-abbott').map((s) => (s.id === 'd8-neura' ? { ...s, id: 'my-neura', 글: '연습 이름' } : s)) }];
      check(OR.onlyInOurs('2027-01-08', renamed).map((s) => s.id).join() === 'd7-abbott', '옛 동선 알림(R116): id와 이름이 달라도 부스가 같으면 있는 곳으로 보고, 뺀 곳만 알린다');
      if (doc) { const lost = extra.filter((x) => !doc.ex.some((r) => r[0] === x.id && r[7].includes(x.부스))); check(!lost.length, `시간 남으면(R116): 회사와 부스가 전시사 자료와 맞다 (${lost.map((x) => x.글).join(', ') || '틀린 것 없음'})`); }
    }
    const share = [['1', 'Alpha Inc.'], ['2', 'Beta'], ['3', 'Alpha Two']];
    check(IN.companyAt('Beta 한 번 더', share)?.[0] === '2' && IN.companyAt('Alpha', share) === null && IN.companyAt('무엇', [share[0]])?.[0] === '1' && IN.companyAt('Beta', []) === null && IN.introOf('없는 id') === '', '한 줄 소개(R93): 여럿이 같이 쓰는 부스는 이름이 딱 하나 맞을 때만 그 회사로 본다');
    const [d] = TL.tripDays({ info: null, stops: [{ 날: '2027-01-06', 줄: [{ id: 'a', 글: '가' }, { id: 'b', 글: '나' }] }], folds: [{ id: 'f', 날: '2027-01-06', 제목: '제목', 줄: [{ 때: '08:00', 글: '라' }] }] });
    check(d.order.map((r) => r.no + r.id).join() === '1a,2b' && d.rows.map((r) => r.글).join() === '라' && d.notes.length === 0, '일정 한 줄기(R93): 때가 없는 차례는 따로 서고, 그 날 적어 둔 일정은 접히지 않고 때 차례로 선다');
  }
  // 가기 전 준비(#/prep): 기본 목록 24줄 · 내 목록 검사 · HTML 미사용 · 밖으로 보내는 코드 없음.
  {
    const PR = await import('../web/prep.js');
    const c0 = PR.prepCounts(PR.DEFAULT_PREP, [], {});
    const c5 = PR.prepCounts(PR.DEFAULT_PREP, [{ id: 'e1', 글: '내 줄' }], { linkedin: true, passport: true, e1: true });
    const good = PR.parsePrepList(JSON.stringify({ 이름: '시험 목록', 판: 'v1', 비공개: '무시', 만든_이: '무시', 묶음: [{ id: 'g1', 제목: '첫 묶음', 줄: [{ id: 'i1', 글: '여권', 더: '설명', 언제: '출발 전', 출처: '무시' }] }] }));
    const bads = [
      PR.parsePrepList('   '),
      PR.parsePrepList('{깨진 JSON'),
      PR.parsePrepList('{"이름":"시험"}'),
      PR.parsePrepList('{"이름":"시험","묶음":[{"id":"g","제목":"묶음","줄":[{"id":"a","글":""}]}]}'),
      PR.parsePrepList('{"이름":"시험","묶음":[{"id":"g","제목":"묶음","줄":[{"id":"a","글":"' + '가'.repeat(40000) + '"}]}]}'),
      PR.parsePrepList(JSON.stringify({ 이름: '많음', 묶음: [{ id: 'g', 제목: '묶음', 줄: Array.from({ length: 201 }, (_, i) => ({ id: `r${i}`, 글: '줄' })) }] })),
    ];
    check(PR.DEFAULT_PREP.묶음.length === 3 && c0.total === 24 && c0.left === 24 && c5.total === 25 && c5.done === 3 && c5.left === 22
      && good.ok && good.count === 1 && !('비공개' in good.doc) && !('만든_이' in good.doc) && !('출처' in good.doc.묶음[0].줄[0])
      && bads.every((r) => !r.ok && typeof r.error === 'string' && r.error.length > 0 && !r.error.includes('\n'))
      && !/innerHTML|outerHTML|insertAdjacentHTML|fetch\(|XMLHttpRequest|sendBeacon|WebSocket/.test(prepS + prepViewS)
      && swFiles.includes('prep.js') && swFiles.includes('views/prep.js'),
      '가기 전 준비(챙길 것): 기본 목록 3묶음 24줄 · 모르는 칸 무시 · 틀린 꼴(빈 칸 · JSON 아님 · 묶음 없음 · 글 없음 · 100KB 넘음 · 200줄 넘음) 한 줄 거절 · HTML로 그리지 않고 밖으로 보내지 않으며 오프라인 목록에 담긴다');

    // 남은 날 · 다음 할 것 셋 · 접는 갈래(일정 · 말하기 · 참관 · 정해진것) · 공식 날짜로 만든 기본 일정.
    const groups = [{ id: 'g', 제목: '묶음', 줄: [
      { id: 'far', 글: '나중', 날: '2027-01-03' },
      { id: 'none', 글: '날짜 없음' },
      { id: 'late', 글: '지남', 날: '2026-12-10' },
      { id: 'mid', 글: '언제에서 읽음', 언제: '12/25까지' },
      { id: 'soon', 글: '곧', 날: '2026-12-20' },
    ] }];
    const fold = (id, 날) => ({ id, 제목: '제목', ...(날 ? { 날 } : {}), 한줄: '한 줄', 줄: [{ 때: '10:30', 글: '글', 더: '더', 모르는_칸: '무시' }] });
    const full = PR.parsePrepList(JSON.stringify({ 묶음: groups, 떠나는_날: '2027-01-05', 떠나는_글: '모이는 곳', 돌아오는_날: '2027-01-12',
      일정: [fold('a', '2026-12-10'), fold('b', '2026-12-20')], 말하기: [fold('s')], 참관: [fold('p', '2027-01-06')], 정해진것: [{ id: 'o', 제목: '줄 없는 묶음' }] }));
    const day = '2026-12-17';
    const next = full.ok ? PR.prepNext(full.doc, [], {}, day).map((x) => `${x.row.id}${x.late ? '!' : ''}`).join() : '';
    const nextDone = full.ok ? PR.prepNext(full.doc, [{ id: 'e1', 글: '내 줄' }], { late: true, soon: true, mid: true, far: true }, day).map((x) => x.row.id).join() : '';
    const dd = (doc, d) => PR.prepDday(doc, d).text;
    const foldBads = [
      { 묶음: groups, 떠나는_날: '1월 5일' },
      { 묶음: groups, 돌아오는_날: '2027-13-01' },
      { 묶음: [{ id: 'g', 제목: '묶음', 줄: [{ id: 'a', 글: '줄', 날: '2027-02-30' }] }] },
      { 묶음: groups, 일정: { id: 'x' } },
      { 묶음: groups, 말하기: [{ id: 'x', 줄: [{ 글: '글' }] }] },
      { 묶음: groups, 참관: [{ id: 'x', 제목: '제목', 줄: [{ 때: '10:00' }] }] },
      { 묶음: groups, 정해진것: [fold('same'), fold('same')] },
      { 묶음: groups, 일정: [{ id: 'x', 제목: '제목', 날: '12/24' }] },
      { 묶음: groups, 일정: Array.from({ length: PR.MAX_FOLDS + 1 }, (_, i) => ({ id: `f${i}`, 제목: '제목' })) },
    ].map((d) => PR.parsePrepList(JSON.stringify(d)));
    const official = PR.officialSchedule(info);
    check(full.ok && PR.FOLD_KEYS.every((k) => Array.isArray(full.doc[k]) && full.doc[k].length > 0) && !('모르는_칸' in full.doc.일정[0].줄[0])
      && next === 'late!,soon,mid' && nextDone === 'none,e1'
      && dd(full.doc, day) === '출발까지 19일' && dd(full.doc, '2027-01-05') === '오늘 출발' && dd(full.doc, '2027-01-08') === '떠난 지 4일째' && dd(full.doc, '2027-01-15') === '다녀왔어요'
      && dd(PR.DEFAULT_PREP, day) === 'CES 개막까지 20일' && dd(PR.DEFAULT_PREP, PR.CES_FROM) === '오늘 CES 개막' && dd(PR.DEFAULT_PREP, '2027-01-08') === 'CES 3일째' && dd(PR.DEFAULT_PREP, '2027-01-10') === 'CES가 끝났어요'
      && PR.nextFold(full.doc.일정, day)?.id === 'b' && PR.nextFold(full.doc.말하기, day) == null
      && foldBads.every((r) => !r.ok && typeof r.error === 'string' && r.error.length > 0 && !r.error.includes('\n')),
      `가기 전 준비(갈래): 다음 할 것은 날짜 이른 차례(${next}) · 남은 날 "${full.ok ? dd(full.doc, day) : ''}" / 기본 "${dd(PR.DEFAULT_PREP, day)}" · 접는 갈래 넷을 읽고 모르는 칸은 버리며, 틀린 꼴 ${foldBads.length}가지(날짜 아님 · 목록 아님 · 제목 없음 · 글 없음 · 같은 id · 너무 많음)는 한 줄로 거절한다`);
    check(PR.CES_FROM === info.show.from && PR.CES_TO === info.show.to
      && official.length === info.show.pre.length + info.show.days.length && official.every((x) => PR.validDay(x.날) && x.제목 && x.id)
      && official.filter((x) => x.날 >= PR.CES_FROM).map((x) => x.날).join() === info.show.days.map((x) => x.date).join()
      && /getInfo\(\)/.test(prepViewS) && /prep-src/.test(prepViewS),
      `가기 전 준비(기본 일정): 공개판의 일정은 CES 공식 날짜(data/info.json, ${info.show.from} ~ ${info.show.to}) ${official.length}날뿐이고 남은 날 셈도 그 날짜와 같다. 확인한 날짜와 출처 줄을 같이 보인다`);
    // 공개판 코드에 개인 일정이 박혀 있지 않다: 공항 · 편명 · 숙소 · 여권 번호 꼴의 낱말이 준비 쪽 코드에 없다.
    check(!/공항|청사|터미널|카운터|탑승|편명|(?<![A-Za-z])[A-Z]{2} ?\d{3}(?!\d)|호텔|Hotel|Inn\b|Suites|숙소|체크인|로비|ESTA 승인|[A-Z]\d{8}/.test(prepS + prepViewS),
      '가기 전 준비(공개판): 모이는 곳 · 편명 · 숙소 같은 개인 일정은 코드에 없다(폰에서 내 목록으로 넣는다)');
  }
}

// 브라우저 시험(scripts/browser-*.mjs)은 node로 돌리면 실제로 돈다. 전에는 playwright-cli용 조각(async (page) => …)이라 node에서는 아무것도 안 하고 성공으로 끝났다.
{
  const dir = new URL('./', import.meta.url);
  const tests = (await readdir(dir)).filter((f) => /^browser-.*\.mjs$/.test(f));
  const dead = [];
  for (const f of tests) { const src = await readFile(new URL(f, dir), 'utf8'); if (!/^import /m.test(src) || !/await run\(|process\.exit/.test(src)) dead.push(f); }
  check(tests.length > 0 && dead.length === 0, `브라우저 시험 ${tests.length}개는 모두 node로 돌면 실제로 도는 꼴이다 ${dead.join(' ')}`);
}

// 층 지도(R97): 폰에 넣는 지도 묶음을 읽는 셈과 그림 규칙 다듬기. 묶음은 지어낸 것이다(scripts/fake-mappack.mjs).
{
  const MP = await import('../web/mappack.js');
  const FM = await import('../web/views/floormap.js');
  const { fakePack } = await import('./fake-mappack.mjs');
  const pack = fakePack();
  const buf = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
  const head = MP.readHead(buf(pack.raw));
  const broken = [new ArrayBuffer(3), buf(Buffer.concat([Buffer.from([255, 255, 255, 127]), Buffer.from('{}')])), buf(Buffer.concat([Buffer.from([2, 0, 0, 0]), Buffer.from('{}xx')])), buf(Buffer.concat([Buffer.from([9, 0, 0, 0]), Buffer.from('not json!')]))];
  check(head && head.meta.layers.length === pack.meta.layers.length && head.base === 4 + pack.raw.readUInt32LE(0) && broken.every((b) => MP.readHead(b) === null)
    && MP.packInfo(head.meta).got === '2026-12-01' && MP.packInfo({ pack: { got: '12월 1일', credit: 7 } }).got === '' && MP.packInfo({}).credit === '',
    '지도 묶음: 머리를 읽고, 꼴이 다른 것은 받지 않는다. 받은 날이 날짜 꼴이 아니면 모름으로 둔다');
  // 지도 HTML 파일에서 묶음만 꺼내기: 파일이 어디서 끊겨 오든(표시 한가운데 · base64 네 글자 사이) 같은 바이트가 나온다.
  const take = async (bytes, cuts) => {
    const parts = []; let at = 0;
    for (const c of [...cuts, bytes.length]) { if (c > at) parts.push(new Uint8Array(bytes.subarray(at, c))); at = Math.max(at, c); }
    const stream = new ReadableStream({ start(c) { for (const x of parts) c.enqueue(x); c.close(); } });
    try { return Buffer.from(await new Response(stream.pipeThrough(MP.payloadOf())).arrayBuffer()); } catch { return null; }
  };
  const mark = pack.html.indexOf('id="payload"');
  const outs = [];
  for (const cuts of [[], [mark + 5], [mark - 3, mark + 11, mark + 60, mark + 61, mark + 63], Array.from({ length: 40 }, (_, i) => 50 + i * 57)]) outs.push(await take(pack.html, cuts));
  check(outs.every((o) => o && Buffer.compare(o, pack.gz) === 0) && (await take(Buffer.from('<!doctype html><p>지도 아님</p>'), [9])) === null,
    '지도 HTML 파일에서 묶음만 꺼낸다: 파일이 어디서 끊겨 와도 같고, 묶음이 없는 파일은 거절한다');
  const style = FM.styleOf(pack.meta);
  const ids = style.layers.map((l) => l.id);
  const floors = FM.floorsOf(pack.meta);
  check(!ids.some((id) => /^(stops|route)/.test(id)) && !('stops' in style.sources) && ['x-b1', 'x-b2', 'x-b4'].every((id) => !style.layers.find((l) => l.id === id).filter)
    && style.layers.find((l) => l.id === 'ko-lbl').layout.visibility === 'none' && style.sources.booths.data.features.length === pack.meta.geo.b1.features.length && pack.meta.layers.find((l) => l.id === 'x-b1').filter,
    '층 지도의 그림 규칙: 동선 층과 그 자료는 빼고, 모든 부스를 그리며, 장소 이름표는 숨긴다. 묶음의 원래 규칙은 고치지 않는다');
  check(floors.map((f) => f.lv).join() === '1,2,4' && floors.map((f) => FM.liftOf(f, 1)).join() === '0,120,240' && floors.map((f) => FM.liftOf(f, 0)).join() === '0,16,34' && FM.liftOf(floors[1], 0.5) === 68,
    '층 벌리기: 벌리면 층 차례대로 120m씩, 닫으면 실제 높이(0 · 16 · 34m)다');
  const src = (await readFile(join(dist, 'views/floormap.js'), 'utf8')) + (await readFile(join(dist, 'mappack.js'), 'utf8'));
  const first = (await readFile(join(dist, 'index.html'), 'utf8')) + (await readFile(join(dist, 'app.js'), 'utf8')) + (await readFile(join(dist, 'views/map.js'), 'utf8'));
  const { createHash } = await import('node:crypto');
  const shaOf = async (f) => createHash('sha256').update(await readFile(join(dist, f))).digest('hex');
  const libOk = (await shaOf('vendor/maplibre/maplibre-gl-csp.js')) === '14a009703ef66cf393b25ceebec2a2ecaf29d3bca09141b811a94c68bc008ad1' && (await shaOf('vendor/maplibre/maplibre-gl-csp-worker.js')) === '46c0bbcf88ecb561572360061be97f9dead0e97f2f3acb0f5b4d84e90ffb586c' && /Redistribution and use/.test(await readFile(join(dist, 'vendor/maplibre/LICENSE.txt'), 'utf8'));
  // 받는 곳은 같은 주소에 실린 묶음 둘뿐이다(이름표 map-pack.json과 그것이 가리키는 파일). 보내는 것은 없다.
  const fetches = src.match(/fetch\([^)]*\)/g) || [];
  const onlyShip = fetches.length === 3 && fetches.filter((f) => f === "fetch(SHIP, { cache: 'no-store' })").length === 2 && fetches.includes("fetch(`./${ship.file}`, { cache: 'no-store' })") && /const SHIP = '\.\/map-pack\.json';/.test(src);
  check(onlyShip && !/XMLHttpRequest|sendBeacon|WebSocket|geolocation|GeolocateControl|innerHTML|https?:\/\/|method:/.test(src) && !first.includes('vendor/maplibre') && libOk,
    '층 지도는 스스로 어디로도 보내지 않고 위치를 묻지 않는다. 받는 것은 같은 주소에 실린 지도 묶음뿐이다. 지도 엔진(vendor/maplibre 5.24.2, 받은 그대로 · 라이선스 글과 함께)은 그 화면을 열 때만 불러온다');
  // 카드: 전시사의 분야 · 소개, 빈 칸은 빈 칸이라고, 옛 목록의 이름은 짐작이라고.
  const fm = fakePack().meta;
  const b1 = (id) => fm.geo.b1.features.find((f) => f.properties.id === id).properties;
  const cA = FM.cardOf(fm, b1('1001'), 'Practice Hall, Level 1', { Robotics: '로봇', Audio: '오디오' });
  const cE = FM.cardOf(fm, b1('1090'), '1층');
  const cL = FM.cardOf(fm, b1('1091'), '1층');
  const cN = FM.cardOf({ ...fm, exh: undefined }, b1('1002'), '1층');
  check(cA.title === 'Practice Alpha' && cA.lines.join('|') === 'Practice Hall, Level 1 · 부스 1001|로봇 · Made Up Field · 오디오' && cA.desc.startsWith('A made-up company')
    && cE.title === '부스 1090' && cE.lines.join('|') === '1층 · 부스 1090 · 배정 전' && !cE.desc
    && cL.title === 'Old List Co' && cL.lines.join('|') === '1층 · 부스 1091 · 짐작 (11/30 목록)'
    && cN.title === 'Practice Beta' && cN.lines.join('|') === '1층 · 부스 1002' && !cN.desc,
    `층 지도의 카드: 전시사는 건물 · 부스 번호에 분야 셋까지와 소개, 이름 없는 칸은 「배정 전」, 옛 목록에만 이름이 있는 칸은 그 이름과 「짐작」 (${cE.lines[0]} / ${cL.lines[0]})`);
  // 지도는 하나(R98): 회사를 골라 온 길은 층 지도의 그 부스로, 층 지도에 없는 회사는 앱 지도로. 「앱 지도」 단추는 없다(R112): 지도를 앱 지도로 적어 두지 않는다.
  const appSrc = await readFile(join(dist, 'app.js'), 'utf8');
  const fmSrc = await readFile(join(dist, 'views', 'floormap.js'), 'utf8');
  const cG = FM.cardOf(fm, { booth: '1001', exhname: 'Practice Alpha', exhid: 'x10', guest: { name: 'Small Guest Co', day: '11/30' } }, '1층');
  check(FM.rowOf(fm, { id: 'x40', code: '4001' })?.[1] === '4001' && FM.rowOf(fm, { id: 'x40', code: 'no' })?.[5] === 'x40' && FM.rowOf(fm, { id: 'none' }) === null && FM.rowOf({}, { id: 'x40' }) === null
    && FM.rowOf(fm, { id: 'none', code: '1001' })?.[5] === 'x10' && FM.rowOf(fm, { id: '', code: '4001' })?.[5] === 'x40' && FM.rowOf(fm, { id: '', code: '' }) === null
    && cG.title === 'Small Guest Co' && cG.lines.join('|') === '1층 · 부스 1001|Practice Alpha · 11/30 목록' && !cG.desc
    && appSrc.includes("if (rest[0] === 'at' && rest[1] && rest[3] !== 'app') { replaceTo(`#/floormap/at/${rest[1]}${rest[2] ? `/${rest[2]}` : ''}`); return; }")
    && !/fmap-app|fmap-stay|fmap-side|text: '앱 지도'/.test(fmSrc) && fmSrc.includes("el('p', { class: 'note fmap-got', text: `공식 배치도 · 받은 날 ${dayOf(info.got)}` })") && !fmSrc.includes("save(KIND, 'app')") && fmSrc.includes("fromFile ? el('div', { class: 'actions' }, drop) : null"),
    '지도는 하나: 묶음이 있는 폰에서 회사를 골라 지도로 오면 층 지도의 그 부스가 열리고(다른 이름의 칸 안에 있는 회사는 부스 번호로 찾아 그 회사 이름을 제목에 둔다), 층 지도에 없는 회사만 앱 지도로 넘긴다. 층 지도의 얼굴에는 「앱 지도」 · 「숙소」 단추가 없고(R112) 받은 날은 정보 단추 안에 있으며, 빼기는 파일로 넣은 지도에만 있다');
  // 한국어(R99): 묶음에 옮긴 이름 · 소개 · 건물 이름이 있으면 한국어를 앞에 두고 원래 이름을 같이 보인다. 없는 회사는 원래대로.
  const fk = fakePack({ ko: true }).meta;
  const koCats = { Robotics: '로봇', Audio: '오디오' };
  const kA = FM.cardOf(fk, b1('1001'), FM.hallOf(fk, 0), koCats);
  const kB = FM.cardOf(fk, b1('1002'), FM.hallOf(fk, 0), koCats);
  const kG = FM.cardOf(fk, { booth: '1001', exhname: 'Practice Alpha', exhid: 'x10', guest: { name: 'Small Guest Co', day: '11/30' } }, '1층');
  check(kA.title === '연습 알파' && kA.lines.join('|') === 'Practice Alpha|연습 홀 1층 · 부스 1001|로봇 · Made Up Field · 오디오' && kA.desc.startsWith('시험에 쓰는') && kA.orig.startsWith('A made-up company')
    && kB.title === 'Practice Beta' && kB.lines.join('|') === '연습 홀 1층 · 부스 1002' && !kB.orig && !cA.orig && kG.lines[1] === '연습 알파 · 11/30 목록'
    && FM.hallOf(fm, 0) === 'Practice Hall, Level 1' && FM.hallOf(fk, 2) === '연습 타워 4층' && FM.koNameOf(fm, 'x10') === '' && FM.koNameOf(fk, 'x10') === '연습 알파'
    && FM.findRows(fk, '연습 알').map((r) => r[1]).join() === '1001' && FM.findRows(fk, 'practice a').map((r) => r[1]).join() === '1001' && FM.findRows(fk, '4001').map((r) => r[5]).join() === 'x40'
    && FM.findRows(fk, '연').length === 0 && FM.findRows(fm, '연습 알').length === 0
    && fmSrc.includes("class: 'fmap-orig', lang: 'en'") && fmSrc.includes('기계가 옮긴 것이라') && /\.fmap-orig \{ display: none; \}/.test(await readFile(join(dist, 'app.css'), 'utf8')),
    '층 지도의 한국어: 옮긴 이름이 있으면 제목은 한국어, 바로 아래에 원래 이름. 건물 이름과 소개도 한국어이고 원래 소개는 폈을 때 같이 보인다. 한국어 이름으로도 찾는다. 기계가 옮겼다는 말과 옮긴 날을 보인다');
  // 찾기는 회사마다 한 줄(R100): 칸이 여럿인 회사는 한 줄로 묶고, 고르면 건물마다 나눈다. 부스 번호로 찾은 줄은 그 칸 하나.
  const fmany = fakePack({ many: true }).meta;
  const hD = FM.hitsOf(fmany, 'practice');
  const pD = FM.placesOf(hD.find((g) => g[0][5] === 'x13'));
  const rooms = [['Co', 'Room A', 5, 0, 0, 'c'], ['Co', 'Room B', 5, 0, 0, 'c'], ['Co', '777', 3, 0, 0, 'c'], ['Co', 'Room C', 5, 0, 0, 'c'], ['Co', 'Room D', 5, 0, 0, 'c']];
  check(hD.map((g) => `${g[0][0]}:${g.map((r) => r[1]).join('+')}`).join() === 'Practice Alpha:1001,Practice Beta:1002,Practice Delta:1003+1004+2002'
    && FM.hitsOf(fmany, '1003').map((g) => g.map((r) => r[1]).join('+')).join() === '1003' && FM.hitsOf(fm, 'practice').every((g) => g.length === 1) && FM.hitsOf(fm, 'p').length === 0
    && pD.map((p) => `${p.view}:${p.rows.length}`).join() === '0:2,1:1' && FM.placeLine(fmany, pD[0]) === 'Practice Hall, Level 1 · 부스 1003 · 1004'
    && FM.placesOf(rooms).map((p) => p.view).join() === '3,5' && FM.placeLine({ viewNames: [] }, FM.placesOf(rooms)[1]) === ' · 부스 4곳'
    && FM.zoomFor(0, 390) === 17.6 && FM.zoomFor(100, 390) > 16.5 && FM.zoomFor(100, 390) < 17.3 && FM.zoomFor(1e6, 390) === 15
    && fmSrc.includes("class: `fmap-pin${dot ? ' dot' : ''}`") && fmSrc.includes("class: 'fmap-at'"),
    '층 지도의 찾기: 칸이 여럿인 회사는 한 줄로 묶이고(부스 번호로 찾으면 그 칸 하나), 고르면 그 회사의 칸을 건물마다 나눈다. 전시장의 번호 부스가 있는 건물이 먼저다');
  // 고른 회사(★, R106): 묶음에 이름이 있는 회사는 그 칸들, 없는 회사는 앱 목록의 부스 번호와 같은 칸(손님). 이 지도에 없는 회사는 빠진다.
  const fav = FM.favRows(fmany, ['x13', 'guest1', 'nowhere'], new Map([['guest1', ['guest1', 'Guest Co', '', '', '', '', '', ['1002@LVCC_N']]], ['nowhere', ['nowhere', 'No Where', '', '', '', '', '', ['Suite 9@ARIA']]]]), '11/30');
  check(fav.map((f) => `${f.id}:${f.rows.map((r) => r[1]).join('+')}:${f.guest ? `${f.guest.id}/${f.guest.name}/${f.guest.day}` : ''}`).join() === 'x13:1003+1004+2002:,guest1:1002:guest1/Guest Co/11/30'
    && FM.favRows(fmany, ['guest1']).length === 0 && FM.favRows(fmany, []).length === 0
    && FM.favSpots(rooms).map((r) => r[1]).join() === '777,Room A' && FM.favSpots(fav[0].rows).length === 3
    && fmSrc.includes("class: 'fmap-fav'") && fmSrc.includes('class: `fmap-fav-pin${many') && fmSrc.includes("toggleInterest(id, b.getAttribute('aria-pressed') === 'true') !== null") && fmSrc.includes('whyNotSaved()')
    && /\.fmap-fav\[aria-pressed="true"\] \{ color: var\(--accent\); \}/.test(await readFile(join(dist, 'app.css'), 'utf8')),
    '층 지도의 고른 회사(R106): 카드의 별표가 목록 화면과 같은 관심 목록에 넣고 빼며, 고른 회사의 칸에 ★가 선다. 함께 쓰는 관의 회사는 부스 번호가 같은 칸에, 이 지도에 없는 회사는 서지 않는다. 칸이 많은 건물은 첫 칸 하나에만');
  // 「다음 갈 곳」을 눌러 연 칸의 별표와 메모가 붙을 회사(R106 · R107 · R109)
  const firm = (name, ex, row = ['Big Pavilion', '10', 0, 0, 0, 'own']) => FM.firmAt({}, row, name, ex?.map(([id, n]) => [id, n, '', '', '', '', '', ['10@LVCC_N']]));
  const hallOfFirms = [['own', 'Big Pavilion'], ['g1', 'Small Corp.'], ['g2', 'Other Lab']];
  check(firm('SMALL', hallOfFirms) === 'g1' && firm('모르는 곳', hallOfFirms) === '' && firm('퀄컴', [['own', 'Big Pavilion']]) === 'own' && firm('퀄컴', null) === '' && firm('Pavilion', null) === 'own' && firm('Corp', [...hallOfFirms, ['g3', 'Third Corp.']]) === '',
    '층 지도의 다음 갈 곳: 함께 쓰는 관에서는 이름이 맞는 회사에 별표와 메모가 붙고, 모르면 관의 주인에게 붙이지 않는다. 혼자 쓰는 부스는 이름이 달라도(퀄컴) 그 회사다');
  // 부스가 바뀐 회사(R111): 적은 이름이 다른 부스의 회사와 맞으면 지금 그 부스에 있는 회사의 것이 아니다. 이름 뒤에 적은 부스 번호는 견주지 않는다.
  const away = (name) => FM.firmAt({}, ['Big Pavilion', '10', 0, 0, 0, 'own'], name, [['own', 'Big Pavilion', '', '', '', '', '', ['10@LVCC_N']], ['far', 'Moved Robotics Inc', '', '', '', '', '', ['20@LVCC_N']]]);
  check(away('Moved Robotics') === '' && away('Moved Robotics (10)') === '' && away('Pavilion (10)') === 'own' && away('고려대학교') === 'own' && away('퀄컴 (10)') === 'own',
    '층 지도의 오늘 차례: 적은 이름이 다른 부스의 회사와 맞으면(부스가 바뀐 회사) 이 부스의 회사로 보지 않는다. 목록에 안 맞는 한글 이름은 그 부스의 회사다');
  // 누르기: 위층 바닥판에 가린 아래층 부스는 고르지 않는다.
  const hit = (...ids) => ids.map((id) => ({ layer: { id } }));
  check(FM.topHit(hit('x-b1', 'slab2'), [4, 2, 1]) === null && FM.topHit(hit('slab2', 'x-b2', 'x-b1'), [4, 2, 1])?.layer.id === 'x-b2' && FM.topHit(hit('x-b1'), [4, 2, 1])?.layer.id === 'x-b1'
    && FM.topHit(hit('x-b2', 'slab4'), [4, 2, 1]) === null && FM.topHit(hit('x-b1', 'slab2'), [1]) ?.layer.id === 'x-b1' && FM.topHit([], [4, 2, 1]) === null,
    '층 지도의 누르기: 위층부터 보아 그 층의 부스를 고르고, 부스 없이 위층 바닥판만 걸린 자리에서는 아래층 부스를 고르지 않는다');
  // 식사 자리의 점은 그리지 않되 자리 자료는 묶음에 그대로 둔다.
  const koPts = FM.styleOf(fm).layers.find((l) => l.id === 'ko-pts');
  const koData = FM.styleOf(fm).sources.ko.data.features.map((f) => f.properties.layer);
  const koKinds = FM.styleOf(fm).sources.ko.data.features.map((f) => f.properties.k).join();
  check(JSON.stringify(koPts.filter) === JSON.stringify(['all', fm.layers.find((l) => l.id === 'ko-pts').filter || true, ['!', ['in', ['coalesce', ['get', 'k'], ''], ['literal', ['off', 'home']]]]]) && koKinds === ',off' && koData.includes('4 식사') && koData.length === 2
    && !('k' in fm.geo.ko.features[0].properties),
    '층 지도는 식사 자리의 점을 그리지 않는다(공식 배치도의 식당 아이콘이 있다). 자리 자료는 묶음에 그대로 있다');
  // 숙소와 오가는 길(R102): 갈래를 가르고, 공항 · 다른 호텔의 셔틀은 그리지 않고, 숙소에서 타는 셔틀을 고른다.
  {
    const kinds = [['숙소: 지어낸 호텔', '1 숙소·일정·장소', 'home'], ['셔틀 99번 탑승', '1 숙소·일정·장소', 'bus'], ['테크 익스프레스 (99번)', '3 셔틀·도보 경로', 'bus'], ['모노레일 연습역', '2 모노레일·루프', 'rail'], ['루프 연습역', '2 모노레일·루프', 'rail'],
      ['도보 → 연습역 약 9분', '3 셔틀·도보 경로', 'walk'], ['택시·라이드셰어', '3 셔틀·도보 경로', 'ride'], ['공항 셔틀 탑승', '3 셔틀·도보 경로', 'off'], ['셔틀 1번 탑승', '8 기타 호텔 셔틀·공항', 'off'], ['지어낸 식당', '4 식사', 'off'], ['지어낸 행사', '6 외부 행사', '']];
    const sp = FM.styleOf((await import('./fake-mappack.mjs')).fakePack({ stay: true }).meta);
    const by = (id) => sp.layers.find((l) => l.id === id);
    const st = FM.stayOf(sp.sources.ko.data.features);
    check(kinds.every(([name, layer, k]) => FM.placeKind({ name, layer }) === k) && FM.placeKind({ name: '숙소: 어디', kind: 'bus' }) === 'bus'
      && by('fm-walk')?.paint['line-dasharray'] && by('fm-bus-lbl')?.minzoom < by('fm-rail-lbl')?.minzoom && sp.layers.at(-1).id === 'fm-bus-lbl' && by('ko-lbl').layout.visibility === 'none'
      && JSON.stringify(by('ko-lines').filter).includes('"off","walk"') && by('ko-lines').paint['line-color'][0] === 'match'
      && st?.home.properties.name === '숙소: 지어낸 호텔' && st.stops.map((f) => f.properties.name).join() === '셔틀 99번 탑승' && st.box[1] < st.home.geometry.coordinates[1] + 1e-9 && st.box[3] > st.home.geometry.coordinates[1] + 0.002
      && FM.stayOf(FM.styleOf(fm).sources.ko.data.features) === null && !FM.styleOf({ ...fm, layers: fm.layers.filter((l) => l.id !== 'ko-lbl') }).layers.some((l) => l.id.startsWith('fm-')),
      '층 지도의 숙소와 오가는 길: 갈래를 가르고(숙소 · 셔틀 · 모노레일과 루프 · 걷는 길 · 택시), 공항과 다른 호텔의 셔틀은 그리지 않고, 숙소에서 700m 안의 셔틀 타는 곳을 고른다. 숙소가 없는 묶음에서는 아무것도 생기지 않는다');
  }
  // 지도의 범위(R113): 전시장의 칸(과 숙소)에 400m쯤 여유를 둔 네모. 그 밖의 바탕 지도는 바탕색으로 덮고(전시장의 층보다 아래), 그 밖에만 있는 장소는 건너뛴다.
  {
    const { fakePack } = await import('./fake-mappack.mjs');
    const plain = fakePack().meta, st = fakePack({ stay: true }).meta, mx = 89900, my = 110574, C = [-115.15, 36.13];
    const b = FM.boundsOf(plain), bs = FM.boundsOf(st), near = (v, w, d = 3) => Math.abs(v - w) < d;
    const cells = plain.layers.filter((l) => /^x-b/.test(l.id)).flatMap((l) => plain.geo[plain.sources[l.source].data.slice(1)].features.flatMap((f) => f.geometry.coordinates[0]));
    const edge = [Math.min(...cells.map((c) => c[0])), Math.min(...cells.map((c) => c[1])), Math.max(...cells.map((c) => c[0])), Math.max(...cells.map((c) => c[1]))];
    check(!!b && near((edge[0] - b[0]) * mx, 400, 8) && near((b[2] - edge[2]) * mx, 400, 8) && near((edge[1] - b[1]) * my, 400) && near((b[3] - edge[3]) * my, 400)
      && near((C[1] - bs[1]) * my, 1600) && bs[3] === b[3] && near((bs[0] - b[0]) * mx, 0, 1) && near((bs[2] - b[2]) * mx, 8, 2) && FM.boundsOf({ ...plain, layers: plain.layers.filter((l) => !/^x-b/.test(l.id)) }) === null,
      `지도의 범위: 모든 층의 칸을 담는 네모에 400m쯤 여유를 둔다. 숙소가 든 묶음은 숙소까지 담는다(남쪽으로 ${Math.round((C[1] - bs[1]) * my)}m). 칸이 없는 묶음에는 범위가 없다`);
    const far = { type: 'Feature', properties: { layer: '6 외부 행사', name: '먼 곳' }, geometry: { type: 'Point', coordinates: [C[0], C[1] + 5000 / my] } };
    const city = { ...st, geo: { ...st.geo, ko: { ...st.geo.ko, features: [...st.geo.ko.features, far] } }, sources: { ...st.sources, city: { type: 'vector', tiles: ['off://t/0/{z}/{x}/{y}'], minzoom: 10, maxzoom: 14 }, hall: { type: 'vector', tiles: ['off://t/1/{z}/{x}/{y}'], minzoom: 15, maxzoom: 15, bounds: [C[0] - 0.001, C[1] - 0.001, C[0] + 0.001, C[1] + 0.001] } },
      layers: [st.layers[0], { id: 'city-roads', type: 'line', source: 'city', 'source-layer': 'roads' }, { id: 'city-names', type: 'symbol', source: 'city', 'source-layer': 'names' }, { id: 'hall-floor', type: 'fill', source: 'hall', 'source-layer': 'floor' }, ...st.layers.slice(1)] };
    const cs = FM.styleOf(city), ids = cs.layers.map((l) => l.id), hole = cs.sources['fm-out']?.data.geometry.coordinates[1], names = cs.sources.ko.data.features.map((f) => f.properties.name);
    check(ids.indexOf('fm-out') === ids.indexOf('city-names') + 1 && ids.indexOf('fm-out') === ids.indexOf('hall-floor') - 1 && cs.layers.find((l) => l.id === 'fm-out').paint['fill-color'] === '#f7f7f7'
      && hole.length === 5 && Math.min(...hole.map((c) => c[1])) === bs[1] && Math.max(...hole.map((c) => c[0])) === bs[2] && !names.includes('먼 곳') && names.includes('숙소: 지어낸 호텔') && names.includes('셔틀 1번 다른 호텔 → 연습 홀') && city.geo.ko.features.includes(far)
      && !FM.styleOf(st).layers.some((l) => l.id === 'fm-out') && /transformConstrain: hold/.test(fmSrc),
      '지도의 범위 밖: 도시 전체가 든 바탕 지도 층 바로 위(전시장의 층보다 아래)를 바탕색으로 덮고, 범위 밖에만 있는 장소는 그리지 않는다(자료는 그대로). 범위에 걸친 길은 남는다. 바탕 지도가 없는 묶음에는 덮개가 없다. 지도는 범위 밖으로 옮겨지지 않는다');
  }
  // 끝까지 멀어지기(R115): 가운데는 범위 안에, 끝에서는 점이 다 들어온다. 끝까지 물러난 채로 돌리면 따라 물러나고, 스스로 다가가지 않는다.
  {
    const MF = await import('../web/mapfit.js');
    const m = (x, y) => MF.merc([-115.15 + x / 89900, 36.13 + y / 110574]), room = [8, 120, 382, 723];
    const pts = [[-700, 0], [700, 0], [0, 600], [0, -500], [-300, -1500]].flatMap(([x, y]) => [0, 244].map((up) => ({ m: m(x, y), up })));
    const view = { w: 390, h: 783, bearing: -15, pitch: 58 }, box = [-115.17, 36.11, -115.13, 36.14];
    let bad = 0, near = 0, out = 0;
    for (let bearing = 0; bearing < 360; bearing += 30) for (const pitch of [0, 40, 72]) { const v = { ...view, bearing, pitch }, f = MF.farthest(pts, v, room), s = MF.spread(pts, f.at(f.zoom), f.zoom, v), over = MF.spread(pts, f.at(f.zoom), f.zoom + 0.1, v); if (s[0] < 7 || s[1] < 119 || s[2] > 383 || s[3] > 724) bad += 1; if (over && over[2] - over[0] < 374 && over[3] - over[1] < 603) bad += 1; }
    const now = { zoom: 15.6, lng: -115.15, lat: 36.13 }, set = (c) => Object.assign(now, c);
    const rope = MF.leash({ box, scene: () => ({ pts, view, room, most: 14.6 }), zoomNow: () => now.zoom, again: () => set(rope.hold(now, now.zoom)) });
    const still = rope.hold(now, 15.6), first = still.zoom === 15.6 && still.lng === now.lng && still.lat === now.lat;
    const away = rope.hold({ lng: -100, lat: 40 }, 16), kept = away.lng === box[2] && away.lat === box[3];
    set(rope.hold({ lng: -115.131, lat: 36.139 }, 9)); rope.moved();
    for (let b = 0; b <= 360; b += 5) { const was = now.zoom; view.bearing = b; rope.moved(); const s = MF.spread(pts, MF.merc([now.lng, now.lat]), now.zoom, view); if (now.zoom > was + 1e-9) near += 1; if (s[0] < 6 || s[1] < 118 || s[2] > 384 || s[3] > 725) out += 1; }
    const back = rope.hold(now, now.zoom + 0.01).zoom - now.zoom;
    // 눕힌 폰: 위의 단추와 「다음 갈 곳」 줄 아래의 낮은 자리에서도 답을 찾는다(못 찾고 끝없이 물러나면 전시장이 점이 된다). 숙소까지 넣을 수 없게 낮으면 전시장만 넣는다.
    const lying = [[844, 322, 184], [667, 307, 208], [568, 252, 208]].flatMap(([w, h, top]) => [0, 90, 165, 270].flatMap((bearing) => [0, 58, 72].map((pitch) => {
      const low = h - 8 - top < 72, v = { w, h, bearing, pitch }, spots = pts.map((q, i) => ({ ...q, side: i > 7 })), want = low ? spots.filter((q) => !q.side) : spots, g = MF.farthest(spots, v, [60, top, w - 8, h - 8], 14.6), s = MF.spread(want, g.at(g.zoom), g.zoom, v);
      return (g.zoom === 14.6 || s[3] - s[1] > (h - 8 - Math.min(top, h - 40)) * 0.9 || s[2] - s[0] > (w - 68) * 0.9) && s[0] > 59 && s[1] > Math.min(top, h - 40) - 1 && s[2] < w - 7 && s[3] < h - 7;
    }))).filter((ok) => !ok).length;
    const round = MF.unmerc(MF.merc([-115.15, 36.13]));
    check(!bad && !lying && first && kept && !near && !out && Math.abs(back - 0.01) < 1e-9 && MF.hull([[0, 0], [1, 0], [1, 1], [0, 1], [0.5, 0.5], [0.2, 0.7]]).length === 4 && Math.abs(round[1] - 36.13) < 1e-9 && swFiles.includes('mapfit.js'),
      `끝까지 멀어지기: 어느 방향에서도 점이 다 들어오는 가장 큰 줌이고(${bad}), 처음 자리는 그대로고, 가운데는 범위 안이고, 끝에서 돌려도 다 보이며 스스로 다가가지 않는다(밖 ${out} · 다가감 ${near}). 눕힌 폰의 낮은 자리에서도 다 들어온다(안 됨 ${lying})`);
  }
  const noneColor = (await import('../web/tokens.js')).T.none;
  const faint = FM.styleOf(fm).layers.filter((l) => /^x-b\d+$/.test(l.id)).map((l) => l.paint['fill-extrusion-color']);
  check(faint.length === 3 && faint.every((c) => c[0] === 'case' && JSON.stringify(c[1]) === JSON.stringify(['==', ['coalesce', ['get', 'exhname'], ''], '']) && c[2] === noneColor && c[3] === '#8899aa') && fm.layers.find((l) => l.id === 'x-b1').paint['fill-extrusion-color'] === '#8899aa',
    '층 지도의 빈 칸: 전시사 이름이 없는 칸은 옅은 색 하나로 그리고, 이름이 있는 칸은 묶음의 색 그대로다');
  const ship = (o) => MP.readShip(o);
  check(ship({ v: 1, file: 'map-pack.gz', bytes: 30000000 })?.file === 'map-pack.gz' && [{ v: 1, file: '../map-pack.gz', bytes: 9 }, { v: 1, file: 'a/b.gz', bytes: 9 }, { v: 1, file: '//x.test/a.gz', bytes: 9 }, { v: 1, file: 'https://x.test/a.gz', bytes: 9 }, { v: 1, file: '.hidden', bytes: 9 }, { v: 2, file: 'a.gz', bytes: 9 }, { v: 1, file: 'a.gz', bytes: 0 }, { v: 1, file: 'a.gz', bytes: MP.MAX_PACK_BYTES + 1 }, { v: 1, file: 5, bytes: 9 }, null, 'a.gz'].every((o) => ship(o) === null),
    '실린 지도 묶음의 이름표: 같은 폴더의 파일 이름만 받고, 다른 폴더 · 다른 주소 · 너무 큰 것은 받지 않는다');
  // 묶음이 실렸는지는 지을 때 적는다(scripts/stamp.mjs): 두 파일을 놓고 찍은 배포만 'yes'이고, 묶음은 미리 담는 파일에 들지 않는다.
  const { mkdtemp, mkdir, writeFile, rm } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { execFileSync } = await import('node:child_process');
  const room = await mkdtemp(join(tmpdir(), 'ces-stamp-'));
  const stamped = async (name, more) => {
    const d = join(room, name);
    await mkdir(d, { recursive: true });
    for (const f of ['index.html', 'mappack.js', 'sw.js']) await writeFile(join(d, f), await readFile(new URL(`../web/${f}`, import.meta.url)));
    for (const [f, body] of Object.entries(more)) await writeFile(join(d, f), body);
    execFileSync(process.execPath, [fileURLToPath(new URL('./stamp.mjs', import.meta.url)), d], { stdio: 'pipe' });
    return { here: (await readFile(join(d, 'mappack.js'), 'utf8')).match(/const HERE = '(\w+)'/)?.[1], list: (await readFile(join(d, 'sw.js'), 'utf8')).match(/const FILES = \[(.*)\];/)[1] };
  };
  const bare = await stamped('bare', {}), full = await stamped('full', { 'map-pack.json': JSON.stringify({ v: 1, file: 'floor-1.gz', bytes: 3 }), 'floor-1.gz': 'abc' });
  const hereNow = (await readFile(join(dist, 'mappack.js'), 'utf8')).match(/const HERE = '(\w+)'/)?.[1];
  const packHere = await readFile(join(dist, 'map-pack.json')).then(() => true, () => false);
  check(bare.here === 'no' && full.here === 'yes' && !/map-pack|floor-1/.test(full.list) && full.list === bare.list && hereNow === (packHere ? 'yes' : 'no'),
    `지도 묶음이 실렸는지는 판 이름을 찍을 때 적는다(이 배포: ${hereNow}). 안 실린 배포는 묻지 않고, 실린 묶음은 미리 담지 않는다`);
  const { packLike, packsIn } = await import('./no-map-pack.mjs');
  const ignored = (await readFile(new URL('../.gitignore', import.meta.url), 'utf8')).split('\n');
  const flow = await readFile(new URL('../.github/workflows/pages.yml', import.meta.url), 'utf8');
  check(packsIn(['web/map-pack.json', 'map-pack.gz', 'a/b/MAP-PACK.GZ', 'web/mappack.js', 'scripts/no-map-pack.mjs', 'docs/map-pack.json.md']).length === 3 && ['map-pack.json', 'map-pack.gz'].every((f) => ignored.includes(f)) && flow.indexOf('run: node scripts/no-map-pack.mjs') > 0 && flow.indexOf('run: node scripts/no-map-pack.mjs') < flow.indexOf('cp -R web/. dist/'),
    '지도 묶음(저작권 자료)은 git에 넣지 않는다: .gitignore에 있고, 들어 있으면 CI가 짓기 앞에서 멈춘다');
  // 이름을 바꿔도 내용으로 잡는다. 표시만 적힌 코드 · 문서와 다른 작은 압축 파일은 막지 않는다.
  const fp = (await import('./fake-mappack.mjs')).fakePack(), { gzipSync } = await import('node:zlib');
  const big = Buffer.alloc(1200000); big[0] = 0x1f; big[1] = 0x8b;
  const caught = [['web/ces-map.gz', fp.gz], ['web/map-pack.gz.bin', fp.gz], ['docs/그림.png', fp.gz], ['web/floor.html', fp.html], ['web/floor.txt', fp.html], ['web/a.js', Buffer.from(`const s = '<script id="payload">${fp.gz.toString('base64')}';`)], ['web/raw.bin', fp.raw], ['docs/두번.gz', gzipSync(fp.html)], ['web/큰것.gz', big]];
  const fine = [['web/mappack.js', await readFile(new URL('../web/mappack.js', import.meta.url))], ['scripts/fake-mappack.mjs', await readFile(new URL('./fake-mappack.mjs', import.meta.url))], ['web/words.gz', gzipSync(Buffer.from('낱말 '.repeat(500)))], ['docs/글.md', Buffer.from('묶음은 `<script id="payload">`에 든다')], ['web/index.html', await readFile(new URL('../web/index.html', import.meta.url))], ['web/빈.gz', Buffer.alloc(0)]];
  const missed = caught.filter(([n, b]) => !packLike(n, b)).map(([n]) => n), blocked = fine.filter(([n, b]) => packLike(n, b)).map(([n]) => n);
  check(!missed.length && !blocked.length, `이름을 바꾼 지도 묶음도 내용으로 잡고, 멀쩡한 파일은 막지 않는다 (놓친 것 ${missed.join(' ') || '없음'} · 잘못 막은 것 ${blocked.join(' ') || '없음'})`);
  // 지문(R103): 이름표의 지문을 읽고, 받아 둔 지도와 지문으로 견준다. 지문이 없던 때 받은 폰은 크기가 같으면 다시 받지 않는다.
  const idA = 'a'.repeat(64), idB = 'b'.repeat(64);
  check(ship({ v: 1, file: 'a.gz', bytes: 9, id: idA })?.id === idA && ship({ v: 1, file: 'a.gz', bytes: 9, id: 'abcdef12' })?.id === 'abcdef12' && ['ABCDEF12', 'abc', 'z'.repeat(64), 'a'.repeat(65), 5, ''].every((id) => { const r = ship({ v: 1, file: 'a.gz', bytes: 9, id }); return r && !('id' in r); })
    && MP.sameShip({ ship: 9, shipId: idA }, { bytes: 9, id: idA }) === 'same' && MP.sameShip({ ship: 9, shipId: idA }, { bytes: 9, id: idB }) === 'differ' && MP.sameShip({ ship: 8, shipId: idA }, { bytes: 9, id: idA }) === 'same'
    && MP.sameShip({ ship: 9 }, { bytes: 9, id: idA }) === 'adopt' && MP.sameShip({ ship: 8 }, { bytes: 9, id: idA }) === 'differ'
    && MP.sameShip({ ship: 9, shipId: idA }, { bytes: 9 }) === 'same' && MP.sameShip({ ship: 8, shipId: idA }, { bytes: 9 }) === 'differ' && MP.sameShip({ ship: 9 }, { bytes: 9 }) === 'same' && MP.sameShip({}, { bytes: 9 }) === 'differ' && MP.sameShip(null, { bytes: 9 }) === 'differ',
    '실린 지도 묶음의 지문: 지문이 양쪽에 있으면 지문으로 견주고(크기가 같아도 지문이 다르면 다르다), 이름표에 지문이 없으면 크기로 견준다. 지문 없이 받아 둔 폰은 크기가 같으면 다시 받지 않고 지문만 적는다');
  // 받은 파일이 이름표의 것인지: 지문이 있으면 앞자리로, 없으면 크기로. 'abc'의 sha256은 ba7816bf…이다.
  const abc = createHash('sha256').update('abc').digest('hex'), body = new Blob(['abc']);
  const sum = (o) => MP.shipSum(body, { file: 'a.gz', bytes: 3, ...o });
  check((await sum({ id: abc })) === abc && (await sum({ id: abc.slice(0, 8) })) === abc && (await sum({})) === abc && (await sum({ id: idA })) === '' && (await sum({ id: `${abc.slice(0, 7)}0` })) === '' && (await sum({ bytes: 4 })) === ''
    && MP.sameShip({ ship: 3, shipId: abc }, { bytes: 3, id: abc.slice(0, 8) }) === 'same' && MP.sameShip({ ship: 3, shipId: abc.slice(0, 8) }, { bytes: 3, id: abc }) === 'same' && MP.sameShip({ ship: 3, shipId: abc }, { bytes: 3, id: 'ba7816b0' }) === 'differ',
    '실린 지도를 받은 뒤 sha256을 재어 이름표의 지문과 같을 때만 넣는다(지문은 여덟 자부터 앞자리로 견주고, 지문이 없으면 크기로 본다)');
  const wrong = await stamped('wrong', { 'map-pack.json': JSON.stringify({ v: 1, file: 'floor-1.gz', bytes: 3, id: idA }), 'floor-1.gz': 'abc' }).then(() => false, () => true);
  await rm(room, { recursive: true, force: true });
  check(wrong, '이름표의 지문이 실린 파일과 다르면 판 이름을 찍다가 멈춘다');
}

const table = ['무엇 | 본 것', '--- | ---', ...lines].join('\n');
console.log(table);
if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, `### 지은 것 살피기\n\n${table}\n`);
if (failed) {
  console.error(`안 된 것 ${failed}개`);
  process.exit(1);
}
