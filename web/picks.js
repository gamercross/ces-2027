// 고른 회사(★)와 한 번에 넣기 주소(?pick=), 홀까지 가는 구글맵 길 찾기 주소. 화면과 따로 두어 Node에서도 시험한다(scripts/smoke.mjs).
// 고른 것은 관심 목록(store.js의 interests.v1) 그대로다. 폰에만 남는다.

// 한 번에 넣기: ?pick=<id>,<id>,... — 전시사 목록의 id만 받는다. 꼴이 틀린 것은 버리고, 같은 것은 한 번만, 200개까지.
const ID = /^[A-Za-z0-9]{6,24}$/;
export function parsePick(text) {
  const seen = new Set();
  for (const part of String(text ?? '').split(/[,\s]+/)) {
    const id = part.trim();
    if (ID.test(id)) seen.add(id);
    if (seen.size >= 200) break;
  }
  return [...seen];
}

// 받은 id를 고른 목록에 더한다. 이미 있는 것과 목록에 없는 회사는 그대로 두고 센다. 빼는 일은 하지 않는다.
// list: [{ id, day, ... }] · ids: [id] · known(id): 전시사 목록에 있나
// 돌려주는 것: { list(새 목록), added, had, unknown }
export function mergePicks(list, ids, known) {
  const out = Array.isArray(list) ? [...list] : [];
  const have = new Set(out.map((it) => it?.id));
  let added = 0, had = 0, unknown = 0;
  for (const id of ids) {
    if (!known(id)) { unknown += 1; continue; }
    if (have.has(id)) { had += 1; continue; }
    out.push({ id, day: 0 });
    have.add(id);
    added += 1;
  }
  return { list: out, added, had, unknown };
}

// 길 찾기 칸: 홀 묶음 하나가 구글맵 목적지 하나다. 장소 기호 → 묶음.
// LVCC는 네 홀(웨스트 · 노스 · 센트럴 · 사우스)이 입구가 달라 따로 두고, 베네시안 엑스포는 한 곳으로 본다.
export const GATES = [
  { k: 'LVCC_W', ko: 'LVCC 웨스트 홀', of: /^LVCC_(W|W_MTG|DIAMOND)$/ },
  { k: 'LVCC_N', ko: 'LVCC 노스 홀', of: /^LVCC_(N|N_MTG|GL)$/ },
  { k: 'LVCC_C', ko: 'LVCC 센트럴 홀', of: /^LVCC_(C|C_MTG|CP)$/ },
  { k: 'LVCC_S1', ko: 'LVCC 사우스 홀', of: /^LVCC_(S1|S2|S3|S_MTG|SILVER3)$/ },
  { k: 'VEN_AD', ko: '베네시안 엑스포', of: /^VEN_(AD|G)$/ },
];
// 장소 기호 → { k(목적지로 쓸 장소), ko(묶음 이름) }. 다섯 묶음 밖이면 그 장소 그대로, 장소 자료에 없으면 null.
export function gateOf(placeKey, placeBy) {
  const g = GATES.find((x) => x.of.test(placeKey));
  if (g) return { k: g.k, ko: g.ko };
  const p = placeBy.get(placeKey);
  return p ? { k: p.k, ko: p.ko.replace(/ \(.*\)$/, '') } : null;
}

// 구글맵 길 찾기(Maps URLs, 키 없음). 가는 수단은 사람이 구글맵에서 고른다(호텔에서는 걷기가 아닐 수 있다).
// 목적지 = 장소의 구글맵 이름 + 주소. 이름을 모르는 장소면 null.
export function routeUrl(places, place) {
  if (!place?.maps?.query) return null;
  const venue = places.venues?.[place.maps.venue];
  const query = [place.maps.query, venue?.address].filter(Boolean).join(', ');
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(query)}`;
}
