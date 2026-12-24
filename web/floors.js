// 퐁텐블로 · 윈 · 앙코르의 층 나누기. 한 호텔에 몰려 있던 부스를 제 층으로 보낸다.
// 전시사 자료와 폰에 남은 것(동선 · 명함 부스)은 옛 기호(FONT · WYNN)를 그대로 쓴다. 읽는 자리(route.js의 splitBooth)에서만 바꾼다.
// 층 · 방의 모양과 방 안 부스 자리는 data/places.json(places · indoor.rooms · indoor.booths)에 있다.

// 한 건물에서 같이 보는 장소들. 하나를 고르면 나머지 층은 덮는다.
export const BUILDINGS = [
  ['FONT', 'FONT_2', 'FONT_TOWER'],
  ['WYNN', 'WYNN_C', 'WYNN_L', 'WYNN_E', 'WYNN_E2'],
];

// 부스 글의 앞 낱말 → 층. 맞는 것이 없으면 그대로 둔다(FONT = 4층 CES Foundry, WYNN = 어느 탑 · 몇 층인지 모르는 스위트).
const ROOMS = {
  FONT: {
    FONT_2: ['Moonstone', 'Opal'],
    FONT_TOWER: ['Fontainebleau Hospitality'],
  },
  WYNN: {
    WYNN_C: ['Lafite', 'Latour', 'Margaux', 'Lafleur', 'Mouton', 'Montrachet', 'La Tache', 'Petrus', 'Palmer', 'Alsace', 'Chambertin', 'St. Pierre', 'St. Julien', 'Sunset', 'Conv Lounge', 'Convention Lounge', 'Cristal', 'Bollinger'],
    WYNN_L: ['Pomerol', 'Meursault', 'Bandol', 'Avignon', 'Musigny', 'Hermitage', 'Fleurie', 'Castillon', 'Ruinart', 'Avize', 'Roederer', 'Reims', 'Epernay', 'Épernay', 'Krug', 'Mumm', 'Moet', 'Moët', 'Event Pavilion'],
    WYNN_E: ['Encore Ballroom', 'Chopin', 'Handel', 'Mozart', 'Debussy', 'Brahms', 'Puccini', 'Ravel', 'Schubert', 'Strauss', 'Vivaldi', 'Reg 5', 'Reg 6', 'Business ABC'],
    WYNN_E2: ['Beethoven', 'Bach'],
  },
};
// 앞에 붙는 호텔 이름("Wynn Encore Latour 2", "Fontainebleau Moonstone 1")은 떼고 본다. "Encore Ballroom"의 Encore는 방 이름이라 남긴다.
const bare = (code) => code.replace(/^(Wynn Encore|Wynn|Fontainebleau) (?!Hospitality)/, '');
const starts = (code, name) => code.startsWith(name) && !/[A-Za-z]/.test(code.charAt(name.length));

export function floorOf(code, place) {
  const table = ROOMS[place];
  if (!table) return place;
  const text = bare(code);
  for (const [k, names] of Object.entries(table)) if (names.some((n) => starts(text, n))) return k;
  return place;
}

// 옛 기호로 적힌 한 층(정식 배치도)이 앱의 어느 장소들인가. WYNN은 「층을 모르는 스위트」라 배치도의 층에 걸지 않는다.
export const splitPlaces = (place, found) => (ROOMS[place] ? [...found].filter((k) => k !== 'WYNN') : [place]);

// 폰에 남은 열쇠 "장소|부스 글"도 새 층으로 읽는다.
export function floorKey(key) {
  const bar = key.indexOf('|');
  return bar < 0 ? key : `${floorOf(key.slice(bar + 1), key.slice(0, bar))}|${key.slice(bar + 1)}`;
}
// 층을 나누기 전의 기호 (정식 배치도 자료가 옛 기호로 올 때).
export const baseOf = (k) => BUILDINGS.find((list) => list.includes(k))?.[0] || k;

// 한 층을 골랐을 때 덮을 같은 건물의 다른 층들.
export function otherFloors(k) {
  return new Set((BUILDINGS.find((list) => list.includes(k)) || []).filter((x) => x !== k));
}
// 3D: 고른 층이 있으면 같은 건물의 다른 층은 지붕을 덮는다.
export function onlyFloor(open, chosen) {
  const others = otherFloors(chosen);
  for (const k of others) open.delete(k);
  return others;
}
// 3D: 지붕을 벗긴 층이 있는 호텔의 탑은 비쳐 보인다 (탑이 층을 가리지 않게).
export const towerClear = (p, open) => p.kind === 'hotel' && [...otherFloors(p.k)].some((k) => open.has(k));

// 방 칸의 네 모서리. 네 수 = [x0, z0, x1, z1](반듯한 방), 여덟 수 = 네 점(비스듬한 건물의 방).
export function roomPoly(box) {
  if (box.length === 8) return [0, 2, 4, 6].map((i) => [box[i], box[i + 1]]);
  const [x0, z0, x1, z1] = box;
  return [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
}

// 부스 자리를 얼마나 아는지 한 낱말로. 방까지 아는 것과 짐작을 화면에서 가른다.
// spot.room: 'sure' = 호텔이 낸 배치도에서 읽은 방, 'rough' = 사본에서 읽은 방, 없음 = 짐작.
export function spotTag(spot) {
  if (!spot || spot.official) return '';
  return spot.room === 'sure' ? '방 확인 · 방 안 자리는 대략' : spot.room === 'rough' ? '방 자리는 대략' : '자리는 짐작';
}
// 장소 카드의 낱말. p.rooms는 spot.room과 같은 뜻이다.
export function placeTag(p) {
  if (p.boothSpots !== 'guess') return '';
  return p.rooms === 'sure' ? '방 확인 · 부스 자리는 대략' : p.rooms === 'rough' ? '층 확인 · 방 자리는 대략' : '자리는 짐작';
}
// 장소 카드 글의 출처 한 줄. 글마다 제 출처(넷째 칸)가 있으면 그것을, 없으면 CES 공식 안내를 적는다.
export function insideNote(facts, read) {
  const own = [...new Set(facts.map((f) => f[3]).filter(Boolean))];
  return own.length ? `${own.join(' · ')}에서 읽었어요 (${read}). 현장 표지판을 봐요.` : `CES 공식 안내에서 읽었어요 (${read}). 어느 홀인지만 알고 그 안의 자리는 몰라요. 현장 표지판을 봐요.`;
}
