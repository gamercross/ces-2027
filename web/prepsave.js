// 읽은 내 목록 파일(parsePrepList의 결과)을 폰에 적는다. 「가기 전 준비」와 「일정과 챙길 것」의 파일 넣기가 같이 쓴다.
// 「묶음」이 없는 파일(동선만 · 일정만 · 둘 다)은 챙길 것 목록을 건드리지 않는다. 동선이 없는 파일은 넣어 둔 동선을 건드리지 않는다. 같은 파일을 또 넣으면 같은 것으로 바뀔 뿐 늘지 않는다.
// 돌려주는 것: 적었으면 true. 저장이 꽉 차 목록을 못 적었으면 동선도 앞의 것으로 되돌리고 false.

import { joinPrepList } from './prep.js';
import { getPrepList, getStopsPeople, getStopsWho, keepStops, setPrepList, setStops, setStopsPeople, setStopsWho } from './store.js';

export function savePrepImport(res) {
  const before = keepStops();
  const who = getStopsPeople();
  const ok = (!res.stops || (setStops(res.stops) && setStopsPeople(res.people || []))) && (!res.doc || setPrepList(joinPrepList(getPrepList(), res)));
  if (!ok && res.stops) { setStops(before); setStopsPeople(who); }
  else if (res.stops && !(res.people || []).some((p) => p.id === getStopsWho())) setStopsWho(''); // 새 판에 없는 사람을 골라 두었으면 모두 보기로
  return ok;
}
