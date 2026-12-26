// 가기 전 준비: 기본 목록(공개판 24줄)과 내 목록(JSON) 검사 · 남은 수 셈 · 남은 날 · 다음 할 것.
// 내 목록에는 챙길 것(묶음) 말고도 접는 갈래 넷(일정 · 말하기 · 참관 · 정해진것)과 떠나는 날을 넣을 수 있다. 모두 폰에만 남는다.
// 화면과 따로 두어 첫 화면(남은 수 한 줄)과 Node 시험(scripts/smoke.mjs)이 함께 쓴다.

import { fairNow } from './nextup.js';
import { parsePeople, parseStops } from './stops.js';

export const MAX_PREP_BYTES = 100 * 1024;
export const MAX_PREP_ROWS = 200;
export const MORE_CLAMP = 120;
// 접는 갈래: 내 목록의 열쇠 이름. 갈래마다 접는 묶음 60개까지, 갈래 넷의 줄은 모두 합쳐 600줄까지.
export const FOLD_KEYS = ['일정', '말하기', '참관', '정해진것'];
export const MAX_FOLDS = 60;
export const MAX_FOLD_ROWS = 600;
// CES 2027 공식 전시 날짜(data/info.json의 show.from · show.to와 같다 — scripts/smoke.mjs가 맞춰 본다). 떠나는 날이 없을 때 남은 날을 이것으로 센다.
export const CES_FROM = '2027-01-06';
export const CES_TO = '2027-01-09';

export const DEFAULT_PREP = {
  "이름": "가기 전 챙길 것",
  "묶음": [
    {
      "id": "hae",
      "제목": "해 두고 가기",
      "줄": [
        { "id": "linkedin", "글": "링크드인 다듬기", "더": "하는 일을 한 줄로. 만난 사람이 가장 먼저 봐요." },
        { "id": "qr-wall", "글": "폰 배경화면을 링크드인 QR로", "더": "다른 폰으로 한 번 찍어 봐요." },
        { "id": "goal", "글": "목표 숫자 둘 정하기", "더": "링크드인 친구 몇 명, 대화 몇 명." },
        { "id": "intro", "글": "영어 자기소개 30초, 소리 내어 연습", "더": "배경과 목표를 짧게. 물어볼 말도 몇 줄 골라 둬요." },
        { "id": "pick", "글": "볼 회사 고르기", "더": "이 앱 지도에서 ★를 눌러요. 혁신상 받은 곳과 작년에 없던 것부터." },
        { "id": "trans", "글": "번역 앱 받아 두기 (와이파이에서)", "더": "아이폰 「번역」에 한국어와 영어를 받고 기기 내 모드를 켜요. 구글 번역은 예비로." },
        { "id": "gmap", "글": "구글맵에 라스베이거스 지도 받아 두기", "더": "전시장은 인터넷이 잘 안 돼요." },
        { "id": "amap", "글": "애플 지도에 라스베이거스 받아 두기", "더": "걷는 길은 애플 지도로 받아 둬요." },
        { "id": "homeapp", "글": "이 앱을 홈 화면에 추가하기", "더": "홈 화면 앱과 사파리는 저장하는 곳이 달라요. 쓸 쪽 하나로만 써요." },
        { "id": "airplane", "글": "비행기 모드로 5분 시험", "더": "이 앱 지도와 명함 · 번역 앱 · 구글맵이 열리는지 봐요." }
      ]
    },
    {
      "id": "gabang",
      "제목": "가방에 넣기",
      "줄": [
        { "id": "passport", "글": "여권", "더": "배지를 받을 때도 있어야 해요." },
        { "id": "confirm", "글": "CES 등록 확인서 (폰에 저장)", "더": "인터넷이 안 될 수 있어 화면을 사진으로도 남겨요." },
        { "id": "phone-card", "글": "앱 명함과 링크드인 QR 켜 보기", "더": "인터넷 없이도 열려요." },
        { "id": "gift", "글": "선물용 과자 · 사탕 · 초콜릿", "더": "고기가 든 것은 빼고, 세관에 먹을 것이 있다고 적어요." }
      ]
    },
    {
      "id": "deo",
      "제목": "빠뜨리기 쉬운 것",
      "줄": [
        { "id": "roaming", "글": "로밍이나 eSIM", "더": "" },
        { "id": "adapter", "글": "미국 콘센트 어댑터 (120V, 납작한 두 발)", "더": "한국 충전기는 그대로 안 꽂혀요." },
        { "id": "battery", "글": "보조배터리", "더": "부치는 짐 말고 들고 타는 가방에 넣어요." },
        { "id": "small-bag", "글": "전시장에 멜 작은 가방", "더": "하나가 30 × 43 × 15cm 안. 바퀴 달린 가방은 못 들어가요." },
        { "id": "shoes", "글": "오래 걸어도 편한 신발", "더": "" },
        { "id": "clothes", "글": "겹쳐 입을 겉옷 · 단정한 옷 한 벌", "더": "1월 라스베이거스는 아침저녁이 쌀쌀해요." },
        { "id": "insurance", "글": "여행자 보험", "더": "" },
        { "id": "money", "글": "해외에서 되는 카드와 달러 조금", "더": "" },
        { "id": "medicine", "글": "먹는 약 · 밴드", "더": "감기약, 소화제, 물집 밴드." },
        { "id": "copy", "글": "여권 사본 한 장", "더": "여권과 다른 가방에 넣어요." }
      ]
    }
  ]
};

// ---- 날짜 ----
// 날짜는 "2027-01-05" 꼴 글자로 다룬다(폰의 시간대와 상관없이 같은 날).
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
const dayStamp = (s) => { const m = DAY.exec(String(s ?? '')); return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : NaN; };
// 진짜 있는 날짜인가 (2027-02-30 같은 것은 아니다).
export function validDay(s) {
  const t = dayStamp(s);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === s;
}
// 일정과 챙길 것의 오늘: 전시 기간에는 라스베이거스의 날, 아니면 이 폰의 날(nextup.js의 fairNow).
export function todayKey(now = new Date()) {
  return fairNow(now).date;
}
// a에서 b까지 며칠 (b가 뒤면 +).
export const daysBetween = (a, b) => Math.round((dayStamp(b) - dayStamp(a)) / 86400000);
// "1/5 (화)"
export function dayLabel(s) {
  const t = dayStamp(s);
  if (!Number.isFinite(t)) return '';
  const d = new Date(t);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()} (${WEEK[d.getUTCDay()]})`;
}
// 줄의 날짜: "날"이 있으면 그것, 없으면 "언제"의 첫 "12/31" 꼴을 읽는다(7 ~ 12월은 2026년, 1 ~ 6월은 2027년). 없으면 ''.
export function rowDay(row) {
  if (typeof row?.날 === 'string' && validDay(row.날)) return row.날;
  const m = /(\d{1,2})\/(\d{1,2})/.exec(typeof row?.언제 === 'string' ? row.언제 : '');
  if (!m) return '';
  const month = Number(m[1]);
  const day = `${month >= 7 ? 2026 : 2027}-${String(month).padStart(2, '0')}-${String(Number(m[2])).padStart(2, '0')}`;
  return validDay(day) ? day : '';
}

// 접는 갈래 하나(일정 · 말하기 · 참관 · 정해진것)를 살핀다. 접는 묶음 = { id, 제목, 날?, 한줄?, 줄: [{ 때?, 글, 더? }] }.
function parseFolds(key, list, budget) {
  if (list == null) return { ok: true, folds: [] };
  if (!Array.isArray(list)) return { ok: false, error: `"${key}"는 배열([...])이어야 해요.` };
  if (list.length > MAX_FOLDS) return { ok: false, error: `"${key}"의 묶음이 ${MAX_FOLDS}개를 넘어요.` };
  const seen = new Set();
  const folds = [];
  for (let i = 0; i < list.length; i += 1) {
    const f = list[i];
    if (!f || typeof f !== 'object' || Array.isArray(f)) return { ok: false, error: `"${key}" ${i + 1}번째 묶음의 꼴이 맞지 않아요.` };
    if (typeof f.id !== 'string' || !f.id.trim()) return { ok: false, error: `"${key}" ${i + 1}번째 묶음에 "id"가 없어요.` };
    const id = f.id.trim();
    if (seen.has(id)) return { ok: false, error: `"${key}"의 묶음 id "${id}"가 두 번 들어 있어요.` };
    seen.add(id);
    if (typeof f.제목 !== 'string' || !f.제목.trim()) return { ok: false, error: `"${key}"의 "${id}" 묶음에 "제목"이 없어요.` };
    if (f.날 != null && !validDay(f.날)) return { ok: false, error: `"${key}"의 "${id}" 묶음의 "날"은 2027-01-05 꼴이어야 해요.` };
    if (f.한줄 != null && typeof f.한줄 !== 'string') return { ok: false, error: `"${key}"의 "${id}" 묶음의 "한줄"은 글자여야 해요.` };
    if (f.줄 != null && !Array.isArray(f.줄)) return { ok: false, error: `"${key}"의 "${id}" 묶음의 "줄"은 배열이어야 해요.` };
    const rows = [];
    for (let r = 0; r < (f.줄 || []).length; r += 1) {
      const row = f.줄[r];
      if (!row || typeof row !== 'object' || Array.isArray(row)) return { ok: false, error: `"${key}"의 "${id}" 묶음 ${r + 1}번째 줄의 꼴이 맞지 않아요.` };
      if (typeof row.글 !== 'string' || !row.글.trim()) return { ok: false, error: `"${key}"의 "${id}" 묶음 ${r + 1}번째 줄에 "글"이 없어요.` };
      if (row.때 != null && typeof row.때 !== 'string') return { ok: false, error: `"${key}"의 "${id}" 묶음 ${r + 1}번째 줄의 "때"는 글자여야 해요.` };
      if (row.더 != null && typeof row.더 !== 'string') return { ok: false, error: `"${key}"의 "${id}" 묶음 ${r + 1}번째 줄의 "더"는 글자여야 해요.` };
      budget.rows += 1;
      if (budget.rows > MAX_FOLD_ROWS) return { ok: false, error: `일정 · 말하기 · 참관 · 정해진것의 줄이 모두 ${MAX_FOLD_ROWS}개를 넘어요.` };
      const clean = { 글: row.글.trim() };
      if (typeof row.때 === 'string' && row.때.trim()) clean.때 = row.때.trim();
      if (typeof row.더 === 'string' && row.더.trim()) clean.더 = row.더.trim();
      rows.push(clean);
    }
    const fold = { id, 제목: f.제목.trim(), 줄: rows };
    if (typeof f.날 === 'string') fold.날 = f.날;
    if (typeof f.한줄 === 'string' && f.한줄.trim()) fold.한줄 = f.한줄.trim();
    folds.push(fold);
  }
  return { ok: true, folds };
}

// 붙여 넣거나 파일로 고른 내 목록 JSON을 살핀다. 모르는 칸(출처 · 비공개 · 만든_이 등)은 버리고 필요한 칸만 남긴다.
export function parsePrepList(raw, byteLength) {
  const text = typeof raw === 'string' ? raw : String(raw ?? '');
  const bytes = typeof byteLength === 'number' ? byteLength : new TextEncoder().encode(text).length;
  if (bytes > MAX_PREP_BYTES) return { ok: false, error: '파일 크기가 100KB를 넘어요. 100KB 안으로 줄여 넣어요.' };
  if (!text.trim()) return { ok: false, error: '붙여 넣은 글이 없어요. JSON 목록을 붙여 넣거나 파일을 골라요.' };
  let doc;
  try { doc = JSON.parse(text); } catch { return { ok: false, error: 'JSON 꼴이 아니에요. 중괄호와 따옴표를 다시 봐요.' }; }
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return { ok: false, error: '목록은 JSON 객체({...})여야 해요.' };
  if ('이름' in doc && doc.이름 != null && (typeof doc.이름 !== 'string' || !doc.이름.trim())) {
    return { ok: false, error: '목록의 "이름"이 비어 있거나 글자가 아니에요.' };
  }
  if ('판' in doc && doc.판 != null && typeof doc.판 !== 'string') {
    return { ok: false, error: '"판" 칸은 글자여야 해요.' };
  }
  // 「동선」(R85)은 따로 돌려준다. 동선만 든 파일(묶음 없음)이면 doc이 null이다: 넣어도 지금 목록을 바꾸지 않는다.
  // 「사람」(R92)은 동선과 한 몸이다: 동선을 넣을 때 같이 바뀌고, 동선이 없는 파일의 「사람」은 읽지 않는다.
  let stops = null, people = null;
  if (doc.동선 != null) {
    const who = doc.사람 != null ? parsePeople(doc.사람) : { ok: true, people: [] };
    if (!who.ok) return who;
    const res = parseStops(doc.동선, who.people);
    if (!res.ok) return res;
    stops = res.days;
    people = who.people;
  }
  // 일정만 든 파일(묶음 없음, 접는 갈래가 하나라도 있음)도 받는다. keepList: 챙길 것은 폰의 것을 그대로 둔다(joinPrepList). 내 목록이 없는 폰이면 기본 목록이다.
  const bad = FOLD_KEYS.find((k) => doc[k] != null && !Array.isArray(doc[k]));
  if (bad) return parseFolds(bad, doc[bad]); // 꼴이 틀린 갈래를 말없이 빼지 않는다
  const keepList = doc.묶음 == null && FOLD_KEYS.some((k) => Array.isArray(doc[k]) && doc[k].length);
  if (stops && doc.묶음 == null && !keepList) return { ok: true, doc: null, count: 0, stops, people };
  if (keepList) doc = { ...doc, 묶음: DEFAULT_PREP.묶음 };
  if (!Array.isArray(doc.묶음) || doc.묶음.length === 0) {
    return { ok: false, error: '"묶음"이 없어요. 한 묶음 이상 들어 있어야 해요.' };
  }
  const name = typeof doc.이름 === 'string' && doc.이름.trim() ? doc.이름.trim() : DEFAULT_PREP.이름;
  const edition = typeof doc.판 === 'string' ? doc.판.trim() : '';
  const seenGroups = new Set();
  const seenRows = new Set();
  const groups = [];
  let count = 0;
  for (let gi = 0; gi < doc.묶음.length; gi += 1) {
    const g = doc.묶음[gi];
    if (!g || typeof g !== 'object' || Array.isArray(g)) return { ok: false, error: `${gi + 1}번째 묶음의 꼴이 맞지 않아요.` };
    if (typeof g.id !== 'string' || !g.id.trim()) return { ok: false, error: `${gi + 1}번째 묶음에 "id"가 없어요.` };
    if (typeof g.제목 !== 'string' || !g.제목.trim()) return { ok: false, error: `${gi + 1}번째 묶음에 "제목"이 없어요.` };
    const gid = g.id.trim();
    const gtitle = g.제목.trim();
    if (seenGroups.has(gid)) return { ok: false, error: `묶음 id "${gid}"가 두 번 들어 있어요.` };
    seenGroups.add(gid);
    if (!Array.isArray(g.줄)) return { ok: false, error: `"${gtitle}" 묶음에 "줄" 배열이 없어요.` };
    const rows = [];
    for (let ri = 0; ri < g.줄.length; ri += 1) {
      const r = g.줄[ri];
      if (!r || typeof r !== 'object' || Array.isArray(r)) return { ok: false, error: `"${gtitle}" 묶음 ${ri + 1}번째 줄의 꼴이 맞지 않아요.` };
      if (typeof r.id !== 'string' || !r.id.trim()) return { ok: false, error: `"${gtitle}" 묶음 ${ri + 1}번째 줄에 "id"가 없어요.` };
      const rid = r.id.trim();
      if (seenRows.has(rid)) return { ok: false, error: `줄 id "${rid}"가 두 번 들어 있어요.` };
      seenRows.add(rid);
      if (typeof r.글 !== 'string' || !r.글.trim()) return { ok: false, error: `"${gtitle}" 묶음 "${rid}" 줄에 "글"이 없어요.` };
      if (r.더 != null && typeof r.더 !== 'string') return { ok: false, error: `"${rid}" 줄의 "더"는 글자여야 해요.` };
      if (r.언제 != null && typeof r.언제 !== 'string') return { ok: false, error: `"${rid}" 줄의 "언제"는 글자여야 해요.` };
      if (r.날 != null && !validDay(r.날)) return { ok: false, error: `"${rid}" 줄의 "날"은 2027-01-05 꼴이어야 해요.` };
      count += 1;
      if (count > MAX_PREP_ROWS) return { ok: false, error: `줄이 ${MAX_PREP_ROWS}개를 넘어요. ${MAX_PREP_ROWS}개까지만 넣을 수 있어요.` };
      const clean = { id: rid, 글: r.글.trim() };
      if (typeof r.더 === 'string') clean.더 = r.더.trim();
      if (typeof r.언제 === 'string' && r.언제.trim()) clean.언제 = r.언제.trim();
      if (typeof r.날 === 'string') clean.날 = r.날;
      rows.push(clean);
    }
    groups.push({ id: gid, 제목: gtitle, 줄: rows });
  }
  if (count === 0) return { ok: false, error: '챙길 줄이 하나도 없어요.' };
  const out = { 이름: name, 묶음: groups };
  if (edition) out.판 = edition;
  // 떠나는 날 · 돌아오는 날(남은 날을 센다)과 그 아래 한 줄.
  for (const k of ['떠나는_날', '돌아오는_날']) {
    if (doc[k] == null) continue;
    if (!validDay(doc[k])) return { ok: false, error: `"${k}"은 2027-01-05 꼴이어야 해요.` };
    out[k] = doc[k];
  }
  if (doc.떠나는_글 != null) {
    if (typeof doc.떠나는_글 !== 'string') return { ok: false, error: '"떠나는_글"은 글자여야 해요.' };
    if (doc.떠나는_글.trim()) out.떠나는_글 = doc.떠나는_글.trim();
  }
  // 접는 갈래 넷. 없으면 넣지 않는다(그 갈래는 기본 꼴로 보인다).
  const budget = { rows: 0 };
  for (const key of FOLD_KEYS) {
    const res = parseFolds(key, doc[key], budget);
    if (!res.ok) return res;
    if (res.folds.length) out[key] = res.folds;
  }
  return { ok: true, doc: out, count, stops, people, keepList };
}

// 읽은 파일(res)을 폰의 내 목록(now, 없으면 null)에 맞춘 새 목록. 「묶음」이 없는 파일이면 파일에 든 갈래와 날짜만 바꾸고, 챙길 것 · 이름 · 판 · 파일에 없는 갈래는 폰의 것 그대로다.
export function joinPrepList(now, res) {
  if (!res.doc || !res.keepList || !now) return res.doc;
  const { 이름, 판, 묶음, ...given } = res.doc;
  return { ...now, ...given };
}

// 남은 날 한 줄. 내 목록에 떠나는 날이 있으면 그날까지, 없으면 CES 공식 개막(CES_FROM)까지 센다.
// { text(큰 한 줄), sub(그 아래 한 줄) }
export function prepDday(doc, today) {
  const go = validDay(doc?.떠나는_날) ? doc.떠나는_날 : '';
  if (go) {
    const back = validDay(doc?.돌아오는_날) && doc.돌아오는_날 >= go ? doc.돌아오는_날 : '';
    const left = daysBetween(today, go);
    const sub = typeof doc.떠나는_글 === 'string' && doc.떠나는_글.trim() ? doc.떠나는_글.trim() : `${dayLabel(go)} 출발`;
    if (left > 0) return { text: `출발까지 ${left}일`, sub };
    if (left === 0) return { text: '오늘 출발', sub };
    if (back && today <= back) return { text: `떠난 지 ${1 - left}일째`, sub: `${dayLabel(back)} 돌아옴` };
    return { text: '다녀왔어요', sub: back ? `${dayLabel(back)} 돌아옴` : sub };
  }
  const left = daysBetween(today, CES_FROM);
  const sub = `${dayLabel(CES_FROM)} ~ ${dayLabel(CES_TO)} · 라스베이거스`;
  if (left > 0) return { text: `CES 개막까지 ${left}일`, sub };
  if (left === 0) return { text: '오늘 CES 개막', sub };
  if (today <= CES_TO) return { text: `CES ${1 - left}일째`, sub };
  return { text: 'CES가 끝났어요', sub };
}

// 다음 할 것: 안 한 줄 가운데 날짜가 이른 것부터 n개. 날짜 없는 줄은 목록 차례대로 그 뒤에 선다.
// [{ row, day('' 또는 2026-12-31), late(날짜가 지났나) }]
export function prepNext(doc, extra = [], doneMap = {}, today = todayKey(), n = 3) {
  const open = [];
  let at = 0;
  for (const g of doc?.묶음 || []) for (const row of g.줄 || []) { if (!doneMap?.[row.id]) open.push({ row, day: rowDay(row), at }); at += 1; }
  for (const row of extra || []) { if (row?.id && row?.글 && !doneMap?.[row.id]) open.push({ row, day: '', at }); at += 1; }
  open.sort((a, b) => (a.day && b.day ? (a.day < b.day ? -1 : a.day > b.day ? 1 : a.at - b.at) : a.day ? -1 : b.day ? 1 : a.at - b.at));
  return open.slice(0, n).map(({ row, day }) => ({ row, day, late: !!day && day < today }));
}

// 다음 일정: 접는 묶음 가운데 오늘이거나 오늘 뒤인 첫 날. 없으면 null.
export function nextFold(folds, today = todayKey()) {
  let best = null;
  for (const f of folds || []) if (f?.날 && f.날 >= today && (!best || f.날 < best.날)) best = f;
  return best;
}

// 공식 전시 날짜로 만든 기본 일정(내 목록에 "일정"이 없을 때). info는 data/info.json.
export function officialSchedule(info) {
  const show = info?.show;
  if (!show || !Array.isArray(show.days)) return [];
  const pre = (show.pre || []).filter((d) => validDay(d?.date)).map((d) => ({ id: `ces-${d.date}`, 날: d.date, 제목: String(d.hours || '사전 일정'), 줄: d.note ? [{ 글: String(d.note) }] : [] }));
  const days = show.days.filter((d) => validDay(d?.date)).map((d) => ({ id: `ces-${d.date}`, 날: d.date, 제목: 'CES 전시', 한줄: String(d.hours || ''), 줄: [] }));
  return [...pre, ...days];
}

// 저장된 내 목록이 바른 꼴이면 그것을, 아니면 기본 목록을 돌려준다.
export function activePrep(saved) {
  if (!saved || typeof saved !== 'object' || !Array.isArray(saved.묶음) || !saved.묶음.length) return { doc: DEFAULT_PREP, mine: false };
  return { doc: saved, mine: true };
}

// 지금 보이는 줄(목록 + 내가 더한 줄) 가운데 전체 수 · 한 수 · 남은 수를 센다.
export function prepCounts(doc, extra = [], doneMap = {}) {
  let total = 0;
  let done = 0;
  for (const g of doc?.묶음 || []) {
    for (const r of g.줄 || []) {
      total += 1;
      if (doneMap?.[r.id]) done += 1;
    }
  }
  for (const r of extra || []) {
    if (!r?.id || !r?.글) continue;
    total += 1;
    if (doneMap?.[r.id]) done += 1;
  }
  return { total, done, left: Math.max(0, total - done) };
}
