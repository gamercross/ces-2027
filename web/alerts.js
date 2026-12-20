// 명함 이벤트 알림: 종이 명함이 있는지, 어느 부스에 "명함 넣는 이벤트"가 있는지, 오늘 몇 장이 필요한지.
// 이벤트 부스는 공식 자료에 없다. 사람이 표시한 것만 보이고("내가 표시" · "팀이 표시"), 짐작하지 않는다.
// 서버가 없다. 앱을 열 때와 내 자리가 바뀔 때 확인해서 알린다. 앱이 닫혀 있을 때 정해진 시각에 알리지는 못한다.
// 계산은 화면과 따로 두어 Node에서도 시험한다.

import { splitBooth } from './route.js';

const pad = (n) => String(n).padStart(2, '0');
export const dateOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// 종이 명함을 다시 물을 때인가. paper: { has: true | false | null, asked: 'YYYY-MM-DD', remindOn: 'YYYY-MM-DD' }
// 처음(답이 없을 때) 한 번, 그리고 정해 둔 날(remindOn)이 되었을 때 그날 뒤로 묻지 않았으면 한 번 더.
export function shouldAskPaper(paper, today) {
  if (!paper || paper.has == null) return 'first';
  if (paper.remindOn && today >= paper.remindOn && (!paper.asked || paper.asked < paper.remindOn)) return 'again';
  return null;
}

// 출발 전에 다시 물을 날의 기본값: 전시 첫날의 8일 전 (인쇄에 걸리는 날을 남긴다).
export function defaultRemind(showFrom) {
  const [y, m, d] = showFrom.split('-').map(Number);
  return dateOf(new Date(y, m - 1, d - 8));
}

// 오늘(그 날짜)의 동선에서 명함 이벤트 부스가 있는 회사들. marks: { '장소|부스 글': { by } }
// interests: [{ id, day, seen }], dayOfDate(date) → 날짜 번호(1 ~ 5) 또는 null, boothsOf(id) → ['글@장소', …]
export function cardsNeeded(interests, marks, date, dayOfDate, boothsOf) {
  const day = dayOfDate(date);
  if (!day) return [];
  const out = [];
  for (const it of interests) {
    if ((it.day || 0) !== day || it.seen) continue;
    const hit = (boothsOf(it.id) || []).map((b) => { const { code, place } = splitBooth(b); return `${place}|${code}`; }).find((key) => marks[key]);
    if (hit) out.push({ id: it.id, key: hit, by: marks[hit].by });
  }
  return out;
}

// 내 자리 가까이에 있는 이벤트 부스. 부스 번호로 맞춘 자리면 같은 장소에서 통로가 가까운 것(짐작),
// GPS로 본 자리면 그 홀 · 건물 안의 것 전부(짐작). 캠퍼스만 아는 자리로는 알리지 않는다.
export function nearMarks(where, marks) {
  if (!where) return [];
  const keys = Object.keys(marks);
  const num = (code) => { const m = /^(\d+)[a-zA-Z]?$/.exec(code || ''); return m ? parseInt(m[1], 10) : null; };
  if (where.by === 'booth') {
    const mine = num(where.code);
    return keys.filter((key) => {
      const bar = key.indexOf('|');
      if (key.slice(0, bar) !== where.place) return false;
      const n = num(key.slice(bar + 1));
      // 숫자 부스끼리는 통로 다섯 개 안, 글자 부스는 같은 장소면 가깝다고 본다.
      return mine == null || n == null ? true : Math.abs(Math.floor(n / 100) - Math.floor(mine / 100)) <= 5;
    });
  }
  const places = where.area?.places || [];
  return keys.filter((key) => places.includes(key.slice(0, key.indexOf('|'))));
}

// 같은 알림을 하루에 한 번만: sent는 { 열쇠: 'YYYY-MM-DD' }.
export function fresh(sent, key, today) {
  return (sent || {})[key] !== today;
}

// 라스베이거스의 지금: { date: 'YYYY-MM-DD', min: 0 ~ 1439 }. 일정 시각은 라스베이거스 시각이라 폰의 시간대와 상관없이 이 시각으로 견준다.
export function vegasNow(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  const get = (type) => parts.find((p) => p.type === type)?.value;
  return { date: `${get('year')}-${get('month')}-${get('day')}`, min: Number(get('hour')) * 60 + Number(get('minute')) };
}

// 하루 끝에 일기 보내기를 챙긴다: 전시 날(자료의 show.days)이고 그 날 전시가 끝난 뒤(close)이면, 아직 보내지 않은 일기 수를 돌려준다. 아니면 0.
// 초안은 세지 않는다(다듬어 남겨야 보낼 수 있다). now는 vegasNow()의 꼴({ date, min }), show는 info.show.
export function unsentTonight(diary, now, show) {
  const day = (show?.days || []).find((d) => d.date === now?.date);
  const m = /^(\d\d):(\d\d)$/.exec(day?.close || '');
  if (!m || now.min < Number(m[1]) * 60 + Number(m[2])) return 0;
  return (diary || []).filter((e) => !e.draft && !e.sent).length;
}

// 곧 시작하는 내 일정: 지금부터 ahead분 안에 시작하는 것(이미 시작한 것은 뺀다). 때가 이른 것부터. [{ ...일정, inMin }]
export function soonEvents(events, now, ahead = 30) {
  const at = (hhmm) => { const m = /^(\d\d):(\d\d)$/.exec(hhmm || ''); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
  return (events || [])
    .filter((e) => e.date === now.date && at(e.from) != null)
    .map((e) => ({ ...e, inMin: at(e.from) - now.min }))
    .filter((e) => e.inMin >= 0 && e.inMin <= ahead)
    .sort((x, y) => x.inMin - y.inMin);
}

// 이 폰에서 알림(Notification)을 쓸 수 있는 상태. 서버 없이 쓰는 길만 본다.
// 'granted' 쓸 수 있다 · 'default' 물어볼 수 있다 · 'denied' 막아 두었다 · 'unsupported' 이 브라우저는 안 된다
export function notifyState(env) {
  const g = env || globalThis;
  if (!('Notification' in g) || !g.navigator || !('serviceWorker' in g.navigator)) return 'unsupported';
  return g.Notification.permission;
}

// 이벤트 부스 표시를 고친다. 새 객체를 돌려준다.
export function toggleMark(marks, key, by = 'me') {
  const next = { ...marks };
  if (next[key]) delete next[key]; else next[key] = { by };
  return next;
}

// 팀 파일에서 받은 표시를 더한다. 내가 이미 표시한 것은 그대로 둔다. { marks, added }
export function mergeMarks(marks, keys) {
  const next = { ...marks };
  let added = 0;
  for (const key of keys || []) {
    if (typeof key !== 'string' || !/^[A-Z0-9_]+\|.{1,60}$/.test(key) || next[key]) continue;
    next[key] = { by: 'team' };
    added += 1;
  }
  return { marks: next, added };
}

export const markLabel = (mark) => (mark?.by === 'team' ? '팀이 표시' : '내가 표시');

// 링크드인 이틀(R62): 만난 지 이틀(48시간)이 지났는데 "링크드인 팔로우함"이 없는 사람들의 id.
// 만난 때는 받은 순간(metAt, ms)으로 재고, 옛 사람처럼 그 값이 없으면 만난 날(met)의 0시로 잰다. 만난 때를 모르면 세지 않는다.
export const FOLLOW_MS = 48 * 60 * 60 * 1000;
export function followOverdue(people, nowMs) {
  const metMs = (p) => {
    if (Number.isFinite(p?.metAt) && p.metAt > 0) return p.metAt;
    const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(p?.met || '');
    return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime() : null;
  };
  return (Array.isArray(people) ? people : []).filter((p) => p && typeof p.id === 'string' && !p.followed && metMs(p) != null && nowMs - metMs(p) >= FOLLOW_MS).map((p) => p.id);
}

// 띠에 보일 사람 수. closed: { date: 'YYYY-MM-DD', ids: [...] } — "닫기"를 누른 날과 그때 센 사람들.
// 닫은 날에는 다시 안 뜨고, 그 뒤에는 그때 없던 사람이 새로 이틀을 넘겼을 때만 다시 뜬다(같은 사람들로 날마다 조르지 않는다).
export function followBand(ids, closed, today) {
  if (!ids?.length) return 0;
  if (closed && typeof closed.date === 'string') {
    if (closed.date >= today) return 0;
    const seen = new Set(Array.isArray(closed.ids) ? closed.ids : []);
    if (ids.every((id) => seen.has(id))) return 0;
  }
  return ids.length;
}

// 후기 1주일(R65): 마지막 날 다음 날부터 7일 동안 "후기를 쓸 때"를 챙긴다(선배 메모 "1주일 내에 후기").
// 마지막 날의 기본값은 CES 마지막 전시일(자료의 show.to)이고, 설정의 "후기"에서 바꾼 날이 있으면 그 날이다. 우리 연수 일정은 어디에도 적어 두지 않는다.
// 날짜는 폰의 날짜로 센다(다녀온 뒤 한국에서 쓰는 것이라 라스베이거스 시각으로 바꾸지 않는다).
export const REVIEW_DAYS = 7;
const isDay = (v) => {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(typeof v === 'string' ? v : '');
  if (!m) return false;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return dateOf(d) === v;
};
const addDays = (day, n) => { const [y, m, d] = day.split('-').map(Number); return dateOf(new Date(y, m - 1, d + n)); };

// 폰에 남긴 것을 읽는다: { last: 바꾼 마지막 날 | null(기본값을 쓴다), closed: 띠를 닫은 날 | null }. 날짜 꼴이 아니면 버린다.
export function cleanReview(v) {
  return { last: isDay(v?.last) ? v.last : null, closed: isDay(v?.closed) ? v.closed : null };
}

// 후기를 챙기는 7일: { from: 마지막 날 다음 날, to: 그 날부터 일곱째 날 }. 마지막 날이 날짜 꼴이 아니면 null.
export function reviewWindow(last) {
  return isDay(last) ? { from: addDays(last, 1), to: addDays(last, REVIEW_DAYS) } : null;
}

// 설정 창에 적은 날을 읽는다: 비우면 기본값(null), 날짜면 그 날, 아니면 bad.
export function readReviewDay(text) {
  const t = String(text ?? '').trim();
  if (!t) return { value: null, bad: false };
  return isDay(t) ? { value: t, bad: false } : { value: null, bad: true };
}

// 오늘 띠를 보일까: 7일 안이고 오늘 닫지 않았으면 그 7일의 끝 날('YYYY-MM-DD')을, 아니면 ''.
export function reviewBand(last, closed, today) {
  const w = reviewWindow(last);
  if (!w || !isDay(today) || today < w.from || today > w.to) return '';
  if (isDay(closed) && closed >= today) return '';
  return w.to;
}

// 화면에 보이는 짧은 날짜: '2027-01-16' → '1/16'.
export const shortDay = (day) => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(day || ''); return m ? `${Number(m[2])}/${Number(m[3])}` : ''; };
