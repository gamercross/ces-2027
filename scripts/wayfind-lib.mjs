// 길이 부스 · 방 · 벽을 뚫는지 세는 잣대(R89). 지도 코드(web/wayfind.js)와 따로 짰다: 같은 잘못을 두 곳이 같이 하지 않게.
// 화면에 그려진 줄의 점들만 받아 센다. 그래서 앞 판의 지도에도 똑같이 댈 수 있다.
//
//   부스: 줄이 부스 칸(둘레에서 0.15m 안쪽)으로 들어간 칸의 수. 떠난 부스와 가는 부스의 칸은 빼고 센다.
//   방:   회의실(장소 자료의 kind room · places.indoor.rooms)로 들어간 수. 떠난 방과 가는 방은 뺀다.
//   벽:   홀 · 호텔의 둘레를 넘은 자리 가운데, 아는 문(아래 doorsOf)에서 DOOR_M 안이 아닌 것의 수. 둘레 밖에서 안의 다른 장소로 바로 이어진 곳도 벽이다.

import { roomPoly } from '../web/floors.js';
import { inside, layout } from '../web/geo.js';

export const DOOR_M = 9; // 문 자리의 어림(오픈스트리트맵의 문 · 길과 홀 윤곽이 서로 몇 미터 어긋난다)
const SKIN = 0.15;

const pairs = (f) => { const o = []; for (let i = 0; i + 1 < f.length; i += 2) o.push([f[i], f[i + 1]]); return o; };
const edges = (poly) => poly.map((p, i) => [p, poly[(i + 1) % poly.length]]);
const boxOf = (poly) => [Math.min(...poly.map((p) => p[0])), Math.min(...poly.map((p) => p[1])), Math.max(...poly.map((p) => p[0])), Math.max(...poly.map((p) => p[1]))];
const apart = (a, b, box) => Math.max(a[0], b[0]) < box[0] || Math.min(a[0], b[0]) > box[2] || Math.max(a[1], b[1]) < box[1] || Math.min(a[1], b[1]) > box[3];
// 선분 a-b가 c-d를 넘는 자리 [x, z] 또는 null
export function cross(a, b, c, d) {
  const rx = b[0] - a[0], rz = b[1] - a[1], sx = d[0] - c[0], sz = d[1] - c[1];
  const den = rx * sz - rz * sx;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c[0] - a[0]) * sz - (c[1] - a[1]) * sx) / den, u = ((c[0] - a[0]) * rz - (c[1] - a[1]) * rx) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [a[0] + t * rx, a[1] + t * rz] : null;
}
// 둘레를 안으로 조금 줄인 꼴(스치는 것은 뚫은 것이 아니다)
const shrink = (poly) => { const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length, cz = poly.reduce((s, p) => s + p[1], 0) / poly.length; return poly.map(([x, z]) => { const d = Math.hypot(x - cx, z - cz) || 1; return [x - ((x - cx) / d) * SKIN, z - ((z - cz) / d) * SKIN]; }); };
const enters = (a, b, poly) => inside(a, poly) || inside(b, poly) || edges(poly).some(([c, d]) => cross(a, b, c, d));

// 자료에 적힌 문: 오픈스트리트맵의 문 · 통로(와 길)가 둘레를 넘는 자리, 장소 자료의 출입구, 홀마다 적어 둔 입구(짐작).
export function doorsOf(places, osm, guess, L = layout(places)) {
  const out = (osm?.entrances || []).map((e) => [e[0], e[1]]);
  for (const [k, x, z] of places.indoor?.entrances || []) { const p = L.list.find((q) => q.k === k); if (p) out.push(L.W(p.c, x, z)); }
  for (const [k, h] of Object.entries(guess?.halls || {})) { const p = L.list.find((q) => q.k === k); if (p && h.entrance) out.push(L.W(p.c, ...h.entrance)); }
  const ways = [...(osm?.corridors || []).map((c) => pairs(c[1])), ...(osm?.roads || []).map((r) => pairs(r[2])), ...(osm?.steps || []).map((s) => pairs(s[2])),
    ...(places.indoor?.corridors || []).map(([k, flat]) => { const p = L.list.find((q) => q.k === k); return p ? pairs(flat).map(([x, z]) => L.W(p.c, x, z)) : []; })];
  for (const p of L.list) for (const way of ways) for (let i = 0; i + 1 < way.length; i += 1) for (const [c, d] of edges(p.world)) { const hit = cross(way[i], way[i + 1], c, d); if (hit) out.push(hit); }
  return out;
}

// boxes: Map "장소|번호" → { x, z, w, d, ring? }
export function judgeOf({ places, boxes, osm, guess }) {
  const L = layout(places);
  const booths = [...boxes].map(([key, b]) => { const poly = b.ring || [[b.x - b.w / 2, b.z - b.d / 2], [b.x + b.w / 2, b.z - b.d / 2], [b.x + b.w / 2, b.z + b.d / 2], [b.x - b.w / 2, b.z + b.d / 2]]; return { key, k: key.slice(0, key.indexOf('|')), poly, thin: shrink(poly), box: boxOf(poly) }; });
  const rooms = [...L.list.filter((p) => p.kind === 'room').map((p) => ({ key: p.k, poly: p.world })),
    ...(places.indoor?.rooms || []).map(([k, name, room]) => { const p = L.list.find((q) => q.k === k); return { key: `${k}|${name}`, poly: roomPoly(room).map(([x, z]) => L.W(p.c, x, z)) }; })]
    .map((r) => ({ ...r, thin: shrink(r.poly), box: boxOf(r.poly) }));
  const halls = L.list.filter((p) => p.kind === 'hall' || p.kind === 'hotel').map((p) => ({ key: p.k, poly: p.world, box: boxOf(p.world) }));
  const doors = doorsOf(places, osm, guess, L);
  const near = (p) => doors.some((d) => Math.hypot(d[0] - p[0], d[1] - p[1]) <= DOOR_M);
  // 줄 하나(점들)를 센다. from · to: 이 걸음의 두 끝 [x, z](그 점이 든 부스 · 방은 빼고 센다).
  return (line, from = line[0], to = line[line.length - 1]) => {
    const own = (poly) => [from, to].some((p) => p && (inside(p, poly) || edges(poly).some(([a, b]) => Math.hypot((a[0] + b[0]) / 2 - p[0], (a[1] + b[1]) / 2 - p[1]) < 0.05)));
    const hit = { booths: new Set(), rooms: new Set(), walls: [] };
    for (let i = 0; i + 1 < line.length; i += 1) {
      const a = line[i], b = line[i + 1];
      for (const o of booths) if (!apart(a, b, o.box) && enters(a, b, o.thin) && !own(o.poly)) hit.booths.add(o.key);
      for (const o of rooms) if (!apart(a, b, o.box) && enters(a, b, o.thin) && !own(o.poly)) hit.rooms.add(o.key);
      for (const o of halls) if (!apart(a, b, o.box)) for (const [c, d] of edges(o.poly)) { const at = cross(a, b, c, d); if (at && !near(at)) hit.walls.push([o.key, ...at.map(Math.round)]); }
    }
    return hit;
  };
}
export const sum = (hit) => hit.booths.size + hit.rooms.size + hit.walls.length;
