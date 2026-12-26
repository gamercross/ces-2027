// 차례에서 이웃한 두 곳 사이의 옮겨 가기 한 줄: 건물이 바뀌나, 같은 건물에서 층이 바뀌나, 옆 홀인가.
// 장소 기호와 이름(data/places.json)만 본다. 길 · 거리 · 시간은 말하지 않는다(그것은 길 안내가 한다).
import { splitBooth } from './route.js';
import { shortName } from './hallgroups.js';

// 한 건물로 보는 묶음: 베네시안 엑스포 · 퐁텐블로 · 윈(앙코르) · LVCC의 홀 넷(회의실과 사우스 1 · 2 · 3은 제 홀에 든다).
export const buildingOf = (k) => (k.startsWith('VEN_') ? 'VEN' : k.startsWith('FONT') ? 'FONT' : k.startsWith('WYNN') ? 'WYNN' : /^LVCC_S\d?(_MTG)?$/.test(k) ? 'LVCC_S' : k.replace(/_MTG$/, ''));
// 이름에 적힌 층. 없으면 빈 글(모른다고 지어내지 않는다).
export const floorWord = (ko) => ko.match(/\d층/)?.[0] || ko.match(/아래층|본층/)?.[0] || '';
// 정류장이 있는 장소 기호: 부스가 있으면 부스의 장소(퐁텐블로 · 윈은 방 이름으로 층까지), 없으면 적어 둔 장소.
export const placeOfStop = (s) => (s.부스 ? splitBooth(s.부스).place : s.장소 || '');

// 앞 곳 → 다음 곳. 같은 장소거나 어느 한쪽을 모르면 null.
export function hopLine(prev, next, placeKo) {
  const a = placeOfStop(prev), b = placeOfStop(next);
  if (!a || !b || a === b || !placeKo.has(a) || !placeKo.has(b)) return null;
  const to = shortName(placeKo.get(b));
  if (buildingOf(a) !== buildingOf(b)) return { kind: 'building', text: `건물 이동 · 다음은 ${to}` };
  const fa = floorWord(placeKo.get(a)), fb = floorWord(placeKo.get(b));
  if (fa && fb && fa !== fb) return { kind: 'floor', text: `층 이동 · ${fa}에서 ${fb}으로` };
  return { kind: 'hall', text: `옆으로 이동 · 다음은 ${to}` };
}
