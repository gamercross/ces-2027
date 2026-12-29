import { OUR_ROUTE } from './ourroute.js';

// 폰에만 남기는 것: 명함 · 관심 · 동선 · 일기. 밖으로 보내지 않는다.
// 판 번호(v1)를 열쇠에 넣어, 꼴이 바뀌면 옛 것을 건드리지 않고 새로 쓴다.

const PREFIX = 'ces2027.';

export function load(name, fallback) {
  try {
    const text = localStorage.getItem(PREFIX + name);
    return text == null ? fallback : JSON.parse(text);
  } catch {
    return fallback;
  }
}

// 저장했으면 true. 저장 공간이 막혀 있으면(사생활 보호 창 등) false.
export function save(name, value) {
  try {
    localStorage.setItem(PREFIX + name, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

// 여러 칸을 한 번에 바꾼다: write()가 거짓을 주면 names의 칸을 모두 앞의 글 그대로 돌려놓고 false. 없던 칸은 없는 채로 둔다.
// 칸을 비워 두는 때가 없다: 칸마다 새 글에서 앞의 글로 바로 덮는다. 되돌리는 중에 앱이 꺼져도 칸에는 새 글이나 앞의 글이 통째로 있다.
// 꽉 찬 폰에서는 긴 앞의 글이 한 번에 안 들어갈 수 있다. 그 칸은 두고 다른 칸을 먼저 되돌린 뒤 다시 적는다: 줄어드는 칸은 늘 적히고, 다 줄고 나면 앞에 들어 있던 만큼이라 나머지도 들어간다.
export function saveAll(names, write) {
  try {
    const was = names.map((n) => [PREFIX + n, localStorage.getItem(PREFIX + n)]);
    if (write()) return true;
    let left = was.filter(([key, text]) => localStorage.getItem(key) !== text);
    for (let n = Infinity; left.length && left.length < n;) {
      n = left.length;
      left = left.filter(([key, text]) => { try { if (text == null) localStorage.removeItem(key); else localStorage.setItem(key, text); return false; } catch { return true; } });
    }
  } catch { /* 저장이 막혔다: 아무것도 적히지 않았다 */ }
  return false;
}

// 저장 공간을 읽을 수 있나. 못 읽으면 막혀 있는 것이다(쿠키를 막은 폰 등). 꽉 찬 것과 다르다: 비워도 적지 못한다.
export const storeOpen = () => { try { return localStorage.length >= 0; } catch { return false; } };
// 남기지 못했을 때 화면에 보이는 말. 할 일이 달라 가른다.
//   읽지도 못한다 = 저장이 막혔다. 앱이 적은 글이 이미 200만 글자를 넘는다 = 앱의 저장 칸이 찼다(칸은 폰마다 260만 ~ 520만 글자쯤이라 폰 공간을 비워도 안 늘어난다).
//   그 밖에는 폰 공간이 모자란 것인지 쓰기만 막힌 것인지 앱이 알 수 없다: 둘 다 말한다.
const APP_FULL = 2e6;
export function whyNotSaved() {
  if (!storeOpen()) return '이 폰에 저장하지 못했어요. 사생활 보호 창이면 보통 창으로 다시 열어요.';
  let used = 0;
  try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); used += k.length + (localStorage.getItem(k) || '').length; } } catch { /* 못 세면 그 밖의 말 */ }
  return used > APP_FULL
    ? '앱의 저장 칸이 꽉 차 남기지 못했어요. 내 기록에서 「파일로 받기」를 한 뒤 옛 기록을 지워요.'
    : '이 폰에 남기지 못했어요. 폰 공간이 모자란지 보고, 사생활 보호 창이면 보통 창으로 다시 열어요.';
}

// 화면 테마: 'auto'(폰 설정 따름) · 'light' · 'dark'. theme.js가 첫 그림 전에 읽는다.
export const getTheme = () => { const v = load('theme.v1', 'auto'); return v === 'light' || v === 'dark' ? v : 'auto'; };
export const setTheme = (v) => save('theme.v1', v);
// 글자 크기 네 단계(1 기본 · 2 크게 · 3 더 크게 · 4 가장 크게). 첫 그림 전에는 theme.js가 같은 열쇠를 읽는다.
export const getTextSize = () => { const n = Number(load('text.v1', 1)); return n >= 1 && n <= 4 && Number.isInteger(n) ? n : 1; };
export const setTextSize = (n) => save('text.v1', n);

// 네 태그. 명함의 "나"와 일기의 "누구에게"에 쓴다.
export const TAGS = [
  { k: 'stu', ko: '학생' },
  { k: 'job', ko: '취준생' },
  { k: 'ret', ko: '정년' },
  { k: 'mid', ko: '장년' },
];
export const tagKo = (k) => TAGS.find((t) => t.k === k)?.ko || '';

export const getProfile = () => load('profile.v1', null);
export const setProfile = (profile) => save('profile.v1', profile);
// 링크드인 화면(#/in)에 적어 둔 내 프로필 주소. 폰에만 남는다.
export const getLinkedin = () => { const v = load('linkedin.v1', ''); return typeof v === 'string' ? v : ''; };
export const setLinkedin = (url) => save('linkedin.v1', url);

// 관심 회사: [{ id, day }] — day는 0(날짜 없음) 또는 1 ~ 4(전시 첫날 ~ 넷째 날). 이 차례가 걷는 차례다.
// 1/5(전시 전날, 번호 5)에는 회사를 넣지 않는다(2026-11-23, 내 일정만). 예전에 1/5로 넣었거나 받은 목록의 1/5는 읽을 때 "날짜 없음"으로 본다.
export const getInterests = () => { const list = load('interests.v1', []); return Array.isArray(list) ? list.map((it) => (it?.day === 5 ? { ...it, day: 0 } : it)) : []; };
export const setInterests = (list) => save('interests.v1', list);
// 고른 회사 하나에 다녀온 표시를 하거나 지운다. 앱 지도의 길 안내(views/map.js)와 층 지도의 카드(views/floormap.js)가 같이 쓴다.
export const markInterestSeen = (id, on = true) => setInterests(getInterests().map((x) => (x.id === id ? { ...x, seen: on } : x)));
export const hasInterest = (id) => getInterests().some((it) => it.id === id);
// 넣거나 뺀다. 넣었으면 true, 뺐으면 false, 폰에 남기지 못했으면 null(고른 것은 그대로다).
// shown: 누른 단추가 보이던 상태. 그 사이 다른 곳(받은 파일 넣기 · 다른 창)에서 이미 바뀌었으면 거꾸로 뒤집지 않고 지금 상태를 준다: ☆를 눌렀는데 막 들어온 ★가 빠지지 않는다.
export function toggleInterest(id, shown = null) {
  const list = getInterests();
  const at = list.findIndex((it) => it.id === id);
  if (shown !== null && shown !== at >= 0) return at >= 0;
  if (at >= 0) list.splice(at, 1); else list.push({ id, day: 0 });
  return setInterests(list) ? at < 0 : null;
}

// 내 위치: { by: 'gps' | 'booth', campus, place?, code?, x?, z?, meters?, at } — 폰에만 남는다.
export const getWhere = () => load('where.v1', null);
export function setWhere(where) {
  const ok = save('where.v1', where);
  // 내 자리가 바뀌면 알린다 (가까운 명함 이벤트 부스를 확인하려고).
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('ces-where'));
  return ok;
}
// 걸은 길이 폰에 있나. 있는지 없는지만 답한다(길을 읽는 것은 지도뿐이다).
export const hasTrail = () => Object.keys(load('trail.v1', null)?.days || {}).length > 0;
// 마지막 위치를 지운다(「걸은 길 지우기」와 같이). 지웠으면 true.
export function dropWhere() {
  try { localStorage.removeItem(`${PREFIX}where.v1`); } catch { return false; }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('ces-where'));
  return true;
}

// 회사 일기: [{ id, date, exId, company, booth, saw, felt, problem?, for: [태그], sent }] — 폰에만 남는다. problem은 "누구의 어떤 문제를 푸나"(R64, 적었을 때만 있다).
// sent는 보내기(또는 내보내기)를 누른 때다. 보내기를 누른 일기만 폰 밖으로 나간다.
export const getDiary = () => load('diary.v1', []);
export const setDiary = (list) => save('diary.v1', list);

// 하루 한 줄 "내 미래에 뭐가 달라지나": { 'YYYY-MM-DD': 글 } — 폰에만 남는다.
export const getFuture = () => { const v = load('future.v1', {}); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };
export const setFuture = (map) => save('future.v1', map);

// 하루에 볼 곳: 사람마다 정한다. 0이면 정하지 않음. "날짜 채우기"가 이 수를 넘기지 않게 날을 나눈다.
export const getDayLimit = () => { const n = Number(load('dayLimit.v1', 0)); return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0; };
export const setDayLimit = (n) => save('dayLimit.v1', n);

// 날마다 쓸 시간: { '2027-01-06': { from: '10:00', to: '17:00' } | { off: true } } — 고친 날만 들어 있다. 없으면 공식 전시 시간.
export const getHours = () => load('hours.v1', {});
export const setHours = (hours) => save('hours.v1', hours);
// 내 일정(전시 밖): [{ id, date, from, to, name, place }]. 우리 일정은 폰에만 둔다.
export const getEvents = () => load('events.v1', []);
export const setEvents = (events) => save('events.v1', events);
// 한 곳에 쓰는 시간(분). 동선을 시간 안에 넣을 때 쓴다.
export const getPace = () => { const n = Number(load('pace.v1', 30)); return [15, 20, 30, 45, 60].includes(n) ? n : 30; };
export const setPace = (n) => save('pace.v1', n);

// 주제 판: [{ id, name, cats: [공식 분야 이름], notes: { stu, job, ret, mid }, ex: [회사 id] }] — 폰에만 남는다.
export const getTopics = () => load('topics.v1', []);
export const setTopics = (list) => save('topics.v1', list);

// 회사 대화: [{ id, exId, company, booth, date, src: 'listen' | 'paste' | 'hand', app, kind: 'pairs' | 'block', pairs | lines · text }] — 폰에만 남는다.
// 파일로 내보낼 때만 그 파일에 든 일기와 이어진 대화가 들어간다(녹음은 어느 때도 가지 않는다). 모양은 talk.js.
export const getTalks = () => load('talks.v1', []);
export const setTalks = (list) => save('talks.v1', list);

// 가기 전 준비: 체크한 줄({ [id]: true }) · 내 목록 JSON(없으면 null = 기본 목록. 챙길 것 묶음 + 일정 · 말하기 · 참관 · 정해진것) · 내가 더한 줄([{ id, 글 }]) — 모두 이 폰에만 남는다.
export const getPrepDone = () => {
  const v = load('prepDone.v1', {});
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  return Object.fromEntries(Object.entries(v).filter(([k, on]) => k && on === true));
};
export const setPrepDone = (done) => save('prepDone.v1', done);
export const getPrepList = () => {
  const v = load('prepList.v1', null);
  return v && typeof v === 'object' && Array.isArray(v.묶음) && v.묶음.length ? v : null;
};
export const setPrepList = (doc) => save('prepList.v1', doc);
export const getPrepExtra = () => {
  const list = load('prepExtra.v1', []);
  return Array.isArray(list) ? list.filter((x) => x && typeof x.id === 'string' && typeof x.글 === 'string' && x.글.trim()) : [];
};
export const setPrepExtra = (list) => save('prepExtra.v1', list);

// 날마다의 동선(R85): 내 목록 파일의 「동선」([{ 날, 줄: [정류장] }], web/stops.js) · 다녀온 정류장({ [id]: true }). 챙길 것 목록과 따로 적어, 동선만 든 파일을 넣어도 목록이 그대로다. 이 폰에만 남는다.
// 폰에 넣은 것이 없으면 앱에 든 차례(web/ourroute.js, R93)가 나온다. 넣은 것이 있으면 언제나 그것이 이긴다.
// 비운 것({ 비움: true }, "동선": []만 든 파일)은 아무 차례도 보이지 않는다. 앞 판의 "기본 목록으로"가 남긴 빈 배열은 넣은 적 없는 것으로 본다.
const savedStops = () => load('stops.v1', null);
export const getMyStops = () => { const v = savedStops(); return Array.isArray(v) ? v.filter((d) => d && typeof d.날 === 'string' && Array.isArray(d.줄)) : []; };
export const getStops = () => { const mine = getMyStops(); return mine.length || savedStops()?.비움 === true ? mine : OUR_ROUTE; };
// null이면 넣은 것을 뺀다(앱에 든 차례로 돌아간다). 빈 배열이면 비운다. keepStops()가 준 것을 그대로 넣으면 앞의 꼴로 돌아간다.
export const setStops = (days) => save('stops.v1', Array.isArray(days) && !days.length ? { 비움: true } : days);
export const keepStops = savedStops;
export const getStopsSeen = () => { const v = load('stopsSeen.v1', {}); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };
export const setStopsSeen = (map) => save('stopsSeen.v1', map);
// 건너뛴 정류장(R94): { 정류장 id: true }. 현장에서 계획이 바뀌어 안 가기로 한 곳이다. 다녀온 것과 섞지 않는다(다녀온 표시는 기록이다).
export const getStopsSkip = () => { const v = load('stopsSkip.v1', {}); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };
export const setStopsSkip = (map) => save('stopsSkip.v1', map);
// 정류장 하나를 다녀온 곳 · 건너뛴 곳으로 적거나(on) 지운다. 앱 지도의 차례 카드(views/map.js)와 층 지도의 카드(views/floormap.js)가 같이 쓴다. 폰에 남기지 못하면 false.
export function markStopSkip(id, on = true) {
  const next = { ...getStopsSkip() };
  if (on) next[id] = true; else delete next[id];
  return setStopsSkip(next);
}
export function markStopSeen(id, on = true) {
  const next = { ...getStopsSeen() };
  if (on) next[id] = true; else delete next[id];
  if (on && getStopsSkip()[id]) markStopSkip(id, false); // 건너뛰기로 했다가 결국 간 곳: 다녀온 것만 남긴다
  return setStopsSeen(next);
}
// 동선을 같이 쓰는 사람들(R92, [{ id, 이름 }])과 지도에서 고른 한 사람(id, 없으면 ''). 동선과 같이 들어오고 같이 지워진다.
export const getStopsPeople = () => { const v = load('stopsPeople.v1', []); return Array.isArray(v) ? v.filter((p) => p && typeof p.id === 'string' && typeof p.이름 === 'string') : []; };
export const setStopsPeople = (people) => save('stopsPeople.v1', people);
export const getStopsWho = () => { const v = load('stopsWho.v1', ''); return typeof v === 'string' ? v : ''; };
export const setStopsWho = (id) => save('stopsWho.v1', id || '');

// 길 안내 중인 곳(R45): { id, key, at } — 가던 곳 하나와 마지막으로 본 때(ms)만. 안내 중에 위치 따라가기를 껐으면 off: true가 붙는다(이을 때 다시 켜지 않는다). 다른 화면에 갔다 와도 안내가 이어지게 이 폰에만 남긴다.
// 마지막으로 본 지 NAV_KEEP이 지났으면 없는 것으로 본다: 끝내기를 잊고 잔 다음 날 아침에 어제 안내가 뜨지 않는다. 「끝내기」 · 「다녀왔다」는 칸을 지운다(setNav(null)).
export const NAV_KEEP = 3 * 60 * 60 * 1000;
const NAV_SLIP = 5 * 60 * 1000; // 폰의 시계가 뒤로 맞춰져 본 때가 앞날이 된 것은 이만큼 봐준다
export const navOld = (at) => !(Date.now() - at >= -NAV_SLIP && Date.now() - at < NAV_KEEP);
// 부스 번호로 맞춘 자리는 걸어도 따라오지 않는다. 그래서 길 안내의 「다음」으로 그곳을 떠났거나(passed) 맞춘 지 WHERE_KEEP이 지났으면 「지금 자리」로 치지 않는다:
// 어제 맞춘 자리에서 잰 거리와 분을 오늘 말하지 않고, 번호 칸을 다시 연다. 적어 둔 것은 지우지 않는다(다시 맞추거나 GPS가 잡히면 새로 적힌다). 맞춘 때가 안 적힌 것은 그대로 믿는다.
export const WHERE_KEEP = 60 * 60 * 1000;
export const whereOld = (w) => w?.by === 'booth' && (w.passed === true || (w.at > 0 && !(Date.now() - w.at >= -NAV_SLIP && Date.now() - w.at < WHERE_KEEP)));
export const getWhereNow = () => { const w = getWhere(); return whereOld(w) ? null : w; };
// 「다음」: 번호로 맞춘 자리를 떠났다고 표시한다. 자리가 바뀐 것이 아니라서 알리지 않는다(ces-where 없음).
export const passWhere = () => { const w = getWhere(); if (w?.by === 'booth' && !w.passed) save('where.v1', { ...w, passed: true }); };
export const getNav = () => { const v = load('nav.v1', null); return v && typeof v.id === 'string' && typeof v.key === 'string' && !navOld(v.at) ? v : null; };
// 못 적었으면 옛 칸을 지운다: 앞에 가던 곳이 되살아나지 않는다.
export function setNav(v) {
  if (v && save('nav.v1', { id: v.id, key: v.key, at: Date.now(), ...(v.off ? { off: true } : {}) })) return true;
  try { localStorage.removeItem(`${PREFIX}nav.v1`); return !v; } catch { return false; }
}

// 받은 파일을 넣는 동안 폰에 표를 하나 둔다(web/restore-put.js). clearMine이 ces2027. 열쇠를 다 지우므로, 표가 사라졌으면 그 사이 「이 폰의 내 자료 지우기」를 한 것이다. 다른 창에서 지운 것도 안다.
// 표도 못 적게 꽉 찬 폰에서는, 넣기 시작할 때 있던 기록 칸이 사라졌나로 본다(기록을 하나씩 지우면 칸은 빈 채로 남는다). 넣다가 앱이 꺼지면 몇 글자가 남는데, 적은 때가 있어 오래된 것은 세지 않는다.
const PUT = `${PREFIX}putting.`;
export function watchWipe() {
  const key = `${PUT}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  let on = false, had = [];
  try { had = ['diary.v1', 'future.v1', 'talks.v1', 'people.v1', 'interests.v1'].map((n) => PREFIX + n).filter((k) => localStorage.getItem(k) !== null); localStorage.setItem(key, String(Date.now())); on = true; } catch { /* 꽉 찼다 */ }
  return {
    wiped: () => { try { return on ? localStorage.getItem(key) === null : had.length > 0 && had.every((k) => localStorage.getItem(k) === null); } catch { return false; } },
    done: () => { try { localStorage.removeItem(key); } catch { /* 막힌 폰 */ } },
  };
}
export const isPutting = () => { try { return Object.keys(localStorage).some((k) => k.startsWith(PUT) && Math.abs(Date.now() - Number(localStorage.getItem(k))) < 10 * 60 * 1000); } catch { return false; } };

// 사람이 적은 것의 표. 지우겠다고 한 번 누른 뒤 새로 생기거나 고친 것이 있는지(다른 창 · 막 끝난 파일 넣기) 지우기 바로 앞에서 견준다. 줄어든 것은 치지 않는다.
// 앱이 스스로 적는 칸(걸은 길 · 위치 · 길 안내 · 지도의 꼴 · 띠와 알림의 표시)과 보기 설정(글자 크기 · 화면 색 · 누구의 동선)은 넣지 않는다: 앱을 열어 두기만 해도 지우기가 막힌다.
const WROTE = ['diary.v1', 'future.v1', 'talks.v1', 'people.v1', 'interests.v1', 'linkedin.v1', 'recordDraft.v1', 'recordEdit.v1', 'recordPhoto.v1',
  'profile.v1', 'prepDone.v1', 'prepList.v1', 'prepExtra.v1', 'events.v1', 'topics.v1', 'stops.v1', 'stopsPeople.v1', 'stopsSeen.v1', 'stopsSkip.v1'];
export const wroteMark = () => new Set(WROTE.flatMap((name) => { const v = load(name, null); return (v && typeof v === 'object' ? Object.entries(v).map(([k, x]) => JSON.stringify(Array.isArray(v) ? x : [k, x])) : v ? [JSON.stringify(v)] : []).map((s) => name + s); }));
export const wroteSince = (mark) => [...wroteMark()].some((s) => !mark.has(s));

// 이 폰의 내 자료를 모두 지운다: 명함 · 관심 · 동선 · 일기 · 만난 사람 · 대화 · 주제 · 일정 · 설정 · 표시 · 이 탭에서 적어 둔 것(ces2027.로 시작하는 열쇠 전부).
// 앱 껍데기(인터넷 없이 열리게 담아 둔 파일)는 여기 없다 — 건드리지 않는다. 지운 열쇠 수를 돌려주고, 저장 공간이 막혀 있으면 null.
export function clearMine() {
  try {
    let n = 0;
    for (const store of [localStorage, sessionStorage]) {
      const mine = [];
      for (let i = 0; i < store.length; i++) { const key = store.key(i); if (key && key.startsWith(PREFIX)) mine.push(key); }
      for (const key of mine) { store.removeItem(key); n += 1; }
    }
    // 지운 때 하나만 남긴다(「걸은 길 지우기」와 같은 칸 · 같은 꼴, 길과 위치는 없다): 다른 창의 지도가 그 전에 받아 둔 점을 뒤늦게 적지 못한다.
    save('trail.v1', { days: {}, cleared: Date.now() });
    // 지도가 아직 못 적고 들고 있던 걸은 길도 버리게 알린다(views/map.js): 안 버리면 앱을 다시 열 때 지운 폰에 도로 적힌다.
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('ces-wiped'));
    return n;
  } catch {
    return null;
  }
}
