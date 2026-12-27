// 전시 날의 「다음 갈 곳」 한 곳(R104): 고른 회사 화면(views/find.js)의 맨 위 칸이 보일 것을 고른다. 여기는 셈만 있다(화면과 따로 두어 Node에서도 시험한다).
// 새 셈을 짓지 않는다: 날은 라스베이거스 날짜(alerts.js의 vegasNow), 차례의 다음 곳은 지도의 「차례」와 같은 것(stops.js의 goalOf), 차례가 없거나 다 돌았으면 그 날로 고른 회사(route.js의 nextStop).

import { vegasNow } from './alerts.js';
import { PRE_KEY, dayByKey, dayKeyOf } from './days.js';
import { layout } from './geo.js';
import { shortName } from './hallgroups.js';
import { nextStop, splitBooth } from './route.js';
import { ROUTE_FROM, ROUTE_TO, forWho, goalOf, placed, stopPins } from './stops.js';

export const todayIn = (now) => vegasNow(now).date;
// 일정을 고를 때의 「지금」: { date, min }. 라스베이거스가 전시 기간(1/5 ~ 1/9)이면 폰의 시간대와 상관없이 라스베이거스의 날과 시각이고, 아니면 폰의 것이다.
//   떠나는 날처럼 한국에 있는 동안의 일정은 폰의 날짜로 읽어야 맞아서 기간을 가른다. 첫 화면의 칸 · 지도의 차례 · 일정·준비 · 가기 전 준비가 같이 쓴다. 걸은 길과 기록에 적는 날짜는 이것을 쓰지 않는다.
//   전시 기간의 첫 날(1/5)은 한국의 저녁 17:00에 라스베이거스도 1/5가 된다. 두 곳이 다 1/5인 동안에는 폰의 시각으로 센다(한국의 저녁 일정이 아침으로 돌아가지 않게).
export function fairNow(now = new Date()) {
  const vegas = vegasNow(now);
  const phone = { date: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`, min: now.getHours() * 60 + now.getMinutes() };
  const bothFirst = vegas.date === ROUTE_FROM && phone.date === ROUTE_FROM;
  return mayBeFair(vegas.date) && !bothFirst ? vegas : phone;
}
// 전시 날일 수 있나: 자료를 받기 전에 먼저 거른다. 다른 날에는 아무것도 더 받지 않는다.
export const mayBeFair = (date) => date >= ROUTE_FROM && date <= ROUTE_TO;

// 그 날의 차례(stops.js의 stopPins). 층 지도의 카드(todaynext.js의 todayStops)도 같은 것을 쓴다. 전시 날이 아니면 null.
function dayList({ date, info, places, stops, seen = {}, skip = {} }) {
  const day = dayKeyOf(info, date);
  if (!day || day === PRE_KEY) return null;
  const L = layout(places);
  const placeOf = (k) => L.list.find((p) => p.k === k) || L.city.find((p) => p.k === k);
  return { day, placeOf, list: stopPins(stops, { info, places, spotOf: () => null, placeOf, seen, skip }).filter((p) => p.day === day) };
}
// 그 날 차례 가운데 고른 사람의 것(사람을 안 골랐으면 모두).
export const stopsOn = (o) => (dayList(o)?.list || []).filter((p) => forWho(p.stop, o.who || ''));
// 그 날 차례를 다 돌았으면(또는 차례가 없으면) 그 날로 고른 회사의 id들. 차례가 남아 있으면 비어 있다: 「다음 갈 곳」이 고른 회사로 넘어가는 때(nextToday)와 같다.
export function picksOn(o) {
  const that = dayList(o);
  return !that || goalOf(that.list, o.who || '') ? [] : (o.interests || []).filter((it) => (it.day || 0) === that.day).map((it) => it.id);
}

// { day, ko, kind: 'stop' | 'pick' | 'done', id, name, code, hall, when, no, total, href } 또는 null(전시 날이 아니다 · 그 날 볼 것이 없다: 화면은 다른 날과 같다).
//   seen · skip: 다녀온 곳과 건너뛴 곳(R94). 둘 다 다음 곳에서 빠진다.
//   no · total: 그 날 차례의 번호와 수(지도의 번호와 같다) · rows: 전시사 줄(id → 줄). 고른 회사의 이름과 부스를 안다. 아직 없으면 고른 회사는 보이지 않는다.
export function nextToday({ date, info, places, stops, seen = {}, skip = {}, who = '', interests = [], rows = null }) {
  const that = dayList({ date, info, places, stops, seen, skip });
  if (!that) return null;
  const { day, placeOf, list } = that;
  const ko = dayByKey(info, day).ko;
  const where = (booth, none) => { const { code, place } = splitBooth(booth); const p = placeOf(place); return { code, hall: p ? shortName(p.ko) : code ? '' : none }; };
  const goal = goalOf(list, who);
  if (goal) return { day, ko, kind: 'stop', id: goal.stop.id, name: goal.name, ...where(goal.booth, placed(goal) ? '' : '자리는 지도에 없어요'), when: goal.stop.때 || '', no: goal.no, total: list.length, href: `#/map/day/${day}/${encodeURIComponent(goal.stop.id)}` };
  const pick = nextStop(interests.filter((it) => rows?.has(it.id)), day);
  if (pick) {
    const row = rows.get(pick.id), booth = row[7]?.[0];
    const at = booth ? where(booth, '') : { code: '', hall: '부스 미정' };
    return { day, ko, kind: 'pick', id: pick.id, name: row[1], ...at, when: '', no: 0, total: 0, href: `#/map/at/${encodeURIComponent(pick.id)}${booth ? `/${encodeURIComponent(`${splitBooth(booth).place}|${at.code}`)}` : ''}` };
  }
  const mine = list.filter((p) => forWho(p.stop, who));
  return mine.length ? { day, ko, kind: 'done', total: mine.length, href: `#/map/day/${day}` } : null;
}
