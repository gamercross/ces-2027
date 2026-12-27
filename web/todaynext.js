// 전시 날의 「다음 갈 곳」을 폰에 남은 것으로 고른다(R104). 고른 회사 화면(views/find.js)의 칸과 층 지도(views/floormap.js)의 한 줄(R107)이 같이 쓴다.
// 셈은 nextup.js에 있다. 여기는 폰의 저장소와 자료를 읽어 그 셈에 넘기기만 한다.

import { getExhibitors, getInfo, getPlaces } from './data.js';
import { mayBeFair, nextToday, picksOn, stopsOn } from './nextup.js';
import { getInterests, getStops, getStopsPeople, getStopsSeen, getStopsSkip, getStopsWho } from './store.js';

export async function todayNext(date) {
  if (!mayBeFair(date)) return null;
  const [info, places] = await Promise.all([getInfo(), getPlaces()]);
  const who = getStopsPeople().find((p) => p.id === getStopsWho()) || null;
  const given = { date, info, places, stops: getStops(), seen: getStopsSeen(), skip: getStopsSkip(), who: who?.id || '', interests: getInterests() };
  let next = nextToday(given);
  // 차례가 없거나 다 돈 날에만 고른 회사를 본다: 그때만 전시사 자료를 기다린다.
  if (next?.kind !== 'stop' && given.interests.some((it) => it.day && !it.seen)) {
    const data = await getExhibitors().catch(() => null);
    if (data) next = nextToday({ ...given, rows: new Map(data.ex.map((r) => [r[0], r])) });
  }
  return next && { ...next, who: who?.이름 || '' };
}

// 오늘 차례의 줄들(층 지도의 카드에 「다녀왔어요」를 둘 곳, R111). 「다음 갈 곳」과 같은 날 · 같은 사람의 차례다. 전시 날이 아니면 비어 있고 아무것도 받지 않는다.
export async function todayStops(date) {
  if (!mayBeFair(date)) return [];
  const [info, places] = await Promise.all([getInfo(), getPlaces()]);
  const who = getStopsPeople().find((p) => p.id === getStopsWho());
  return stopsOn({ date, info, places, stops: getStops(), who: who?.id || '' });
}
// 차례를 다 돈 날에 그 날로 고른 회사의 id들: 그 회사의 카드에도 「다녀왔어요」가 있다.
export async function todayPicks(date) {
  if (!mayBeFair(date)) return [];
  const [info, places] = await Promise.all([getInfo(), getPlaces()]);
  const who = getStopsPeople().find((p) => p.id === getStopsWho());
  return picksOn({ date, info, places, stops: getStops(), seen: getStopsSeen(), skip: getStopsSkip(), who: who?.id || '', interests: getInterests() });
}

// 두 화면이 같은 글로 말한다: 제목과, 때 · 이름 한 줄.
export const NEXT_KO = '다음 갈 곳';
export const nextName = (n) => [n.when, n.name].filter(Boolean).join(' · ');
