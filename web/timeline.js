// 날짜별 일정 한 줄기: 흩어져 있던 것을 날마다 때 차례로 모은다. 셈만 있다(화면은 views/trip.js, Node 시험은 scripts/smoke.mjs).
//   동선(R85, stops.v1) · 내 목록의 「일정」 묶음(prepList.v1) · 전에 폰에 넣어 둔 내 일정(events.v1. 그 화면은 12/18에 뺐지만 자료는 폰에 있다) · CES 공식 전시 시간(data/info.json).
// 자료를 따로 쌓지 않는다: 열 때마다 원래 자리에서 읽는다.

import { eventsOn, toMin } from './days.js';
import { forWho } from './stops.js';

// 보일 날들, 이른 차례로: [{ 날, show(공식 날짜 줄), rows, notes, title, line, stops }]
//   rows: 때 차례로 선 줄 [{ id, kind: 'stop' | 'event' | 'note', 때, min, 글, 더, … }]. 때가 없는 줄은 제 앞 줄을 따라간다.
//   order: 때가 하나도 없는 동선(앱에 든 차례, R93). 때 차례에 섞을 수 없으니 따로 준다. 그 날 적어 둔 「일정」은 겹치는 일이 아니라서 rows에 그대로 선다.
//   notes: 동선이 있는 날의 「일정」 묶음 줄. 같은 일이 두 번 서지 않게 줄기에 섞지 않고 따로 준다.
export function tripDays({ info, stops = [], folds = [], events = [] }) {
  const show = [...(info?.show?.pre || []), ...(info?.show?.days || [])];
  const dated = folds.filter((f) => f.날);
  const dates = [...new Set([...show.map((d) => d.date), ...stops.map((d) => d.날), ...dated.map((f) => f.날), ...events.map((e) => e.date)])].filter(Boolean).sort();
  return dates.map((date) => {
    const route = (stops.find((d) => d.날 === date)?.줄 || []).map((s, i) => ({ ...s, kind: 'stop', no: i + 1 }));
    const timed = route.some((s) => toMin(s.때) != null);
    const own = dated.filter((f) => f.날 === date);
    const mine = eventsOn(events, date).map((e) => ({ id: e.id, kind: 'event', 때: e.from, 끝: e.to, 글: e.name, 곳: e.place || '' }));
    const notes = own.flatMap((f) => (f.줄 || []).map((r, i) => ({ ...r, id: `${f.id}-${i}`, kind: 'note' })));
    return {
      날: date,
      show: show.find((d) => d.date === date) || null,
      title: own.map((f) => f.제목).join(' · '),
      line: own.map((f) => f.한줄).filter(Boolean).join(' · '),
      stops: route.length,
      rows: inOrder([...(timed ? route : []), ...mine, ...(timed ? [] : notes)]),
      order: timed ? [] : route,
      notes: timed ? notes : [],
    };
  });
}

function inOrder(rows) {
  let last = -1;
  return rows.map((r, at) => {
    const min = toMin(r.때);
    if (at && rows[at - 1].kind !== r.kind) last = -1; // 다른 데서 온 줄의 때를 물려받지 않는다
    if (min != null) last = min;
    return { ...r, min, sort: last, at };
  }).sort((a, b) => a.sort - b.sort || a.at - b.at).map(({ sort, at, ...r }) => r);
}

// 지금 하는 것(때가 된 줄 가운데 마지막)과 다음 것. 때가 없는 줄은 세지 않는다. 고른 사람(who, R92)이 있으면 다른 사람만의 정류장도 세지 않는다.
export function nowNext(rows, minute, who = '') {
  const timed = (rows || []).filter((r) => r.min != null && forWho(r, who));
  return { now: timed.filter((r) => r.min <= minute).at(-1) || null, next: timed.find((r) => r.min > minute) || null };
}

// 처음 펴 줄 날: 오늘 → 오늘 뒤로 넣은 것이 있는 첫 날 → 오늘 뒤의 첫 날 → 마지막 날.
export function firstDay(days, today) {
  const ahead = days.filter((d) => d.날 >= today);
  return (ahead.find((d) => d.날 === today) || ahead.find((d) => d.rows.length || d.order.length || d.title) || ahead[0] || days.at(-1))?.날 || '';
}
