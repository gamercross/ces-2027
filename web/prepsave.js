// 읽은 내 목록 파일(parsePrepList의 결과)을 폰에 적는다. 「가기 전 준비」와 「일정과 챙길 것」의 파일 넣기가 같이 쓴다.
// 「묶음」이 없는 파일(동선만 · 일정만 · 둘 다)은 챙길 것 목록을 건드리지 않는다. 동선이 없는 파일은 넣어 둔 동선을 건드리지 않는다. 같은 파일을 또 넣으면 같은 것으로 바뀔 뿐 늘지 않는다.
// 돌려주는 것: 다 적었으면 true. 하나라도 못 적었으면(저장이 꽉 참) 동선 · 사람 · 목록이 모두 앞의 것 그대로이고 false.

import { dayLabel, joinPrepList } from './prep.js';
import { getPrepList, getStopsWho, saveAll, setPrepList, setStops, setStopsPeople, setStopsWho } from './store.js';

export function savePrepImport(res) {
  return saveAll(['stops.v1', 'stopsPeople.v1', 'stopsWho.v1', 'prepList.v1'], () => {
    if (res.stops) {
      const people = res.people || [];
      if (!setStops(res.stops) || !setStopsPeople(people)) return false;
      if (getStopsWho() && !people.some((p) => p.id === getStopsWho()) && !setStopsWho('')) return false; // 새 판에 없는 사람을 골라 두었으면 모두 보기로
    }
    return !res.doc || setPrepList(joinPrepList(getPrepList(), res));
  });
}

// 넣은 뒤 무엇이 바뀌었는지 한 줄. 두 화면이 같은 말을 한다.
const FOLDS = [['일정', '일정'], ['말하기', '말하기'], ['참관', '참관'], ['정해진것', '정해진 것']];
export function importSays(res) {
  const list = !res.doc ? '' : res.keepList ? `${FOLDS.filter(([k]) => res.doc[k]).map(([, ko]) => ko).join(' · ')} 갈래를 넣었어요. 챙길 것과 체크는 그대로예요.` : `내 목록(${res.count}개)으로 바꿨어요.`;
  const stops = !res.stops ? '' : res.stops.length ? `동선 ${res.stops.map((d) => `${dayLabel(d.날)} ${d.줄.length}곳`).join(' · ')}을 넣었어요.` : '동선을 비웠어요. 앱에 든 차례도 보이지 않아요.';
  return [list, stops].filter(Boolean).join(' ');
}
