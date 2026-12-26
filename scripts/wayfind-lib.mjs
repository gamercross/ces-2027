// 길이 부스 · 방 · 벽을 뚫는지 세는 잣대(R89). 지도 코드(web/wayfind.js)와 따로 짰다: 같은 잘못을 두 곳이 같이 하지 않게.
// 화면에 그려진 줄의 점들만 받아 센다. 그래서 앞 판의 지도에도 똑같이 댈 수 있다.
//
//   부스: 줄이 부스 칸(둘레에서 0.15m 안쪽)으로 들어간 칸의 수. 떠난 부스와 가는 부스의 칸은 빼고 센다.
//   방:   회의실(장소 자료의 kind room · places.indoor.rooms)로 들어간 수. 떠난 방과 가는 방은 뺀다.
//   벽을 넘은 자리는 셋으로 나눈다. 셋을 따로 적고, 뒤의 둘이 있으면 「0」이라고 말하지 않는다.
//     known 아는 문: 문이라고 적힌 자리(오픈스트리트맵의 출입구 · 장소 자료의 출입구 · 배치도의 입구)에서 DOOR_M 안. 배치도의 층 안에서는 벽 줄을 넘은 점이 문짝 줄에서 LEAF_M 안.
//     guess 짐작 문: 문이라고 적힌 곳은 없지만 길 · 통로가 둘레를 넘거나(차가 다니는 길일 수도 있다) 홀 입구를 어림해 둔 자리에서 DOOR_M 안.
//     walls 벽 뚫음: 그 밖의 모든 자리.
//   루프의 길(osm.loop)은 어느 근거에도 넣지 않는다: 테슬라가 다니는 굴이 벽 밑을 지난다고 문이 있는 것이 아니다.

import { roomPoly } from '../web/floors.js';
import { inside, layout } from '../web/geo.js';

export const DOOR_M = 9; // 문 자리의 어림(오픈스트리트맵의 문 · 길과 홀 윤곽이 서로 몇 미터 어긋난다)
export const LEAF_M = 1; // 배치도의 문짝 줄에서 이만큼 안을 지나면 그 문이다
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

// 문의 근거: { known: 문이라고 적힌 자리들, guess: 길 · 통로가 둘레를 넘는 자리와 홀마다 어림해 둔 입구 }
export function doorsOf(places, osm, guess, plan = null, L = layout(places)) {
  const known = (osm?.entrances || []).map((e) => [e[0], e[1]]), out = [];
  for (const [k, x, z, how] of places.indoor?.entrances || []) { const p = L.list.find((q) => q.k === k); if (p) (how === 'guess' ? out : known).push(L.W(p.c, x, z)); }
  for (const f of plan?.floors.values() || []) for (const s of f.spots) if (s.k === 'door') known.push([s.x, s.z]);
  for (const [k, h] of Object.entries(guess?.halls || {})) { const p = L.list.find((q) => q.k === k); if (p && h.entrance) out.push(L.W(p.c, ...h.entrance)); }
  const ways = [...(osm?.corridors || []).map((c) => pairs(c[1])), ...(osm?.roads || []).map((r) => pairs(r[2])), ...(osm?.steps || []).map((s) => pairs(s[2])),
    ...(places.indoor?.corridors || []).map(([k, flat]) => { const p = L.list.find((q) => q.k === k); return p ? pairs(flat).map(([x, z]) => L.W(p.c, x, z)) : []; })];
  for (const p of L.list) for (const way of ways) for (let i = 0; i + 1 < way.length; i += 1) for (const [c, d] of edges(p.world)) { const hit = cross(way[i], way[i + 1], c, d); if (hit) out.push(hit); }
  return { known, guess: out };
}
const gapTo = (p, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz); };

// boxes: Map "장소|번호" → { x, z, w, d, ring? }. plan: 폰에 넣은 정식 배치도(openPlan). 있으면 배치도의 층에 그린 줄은 그 층의 칸 · 벽 · 문짝으로 잰다.
export function judgeOf({ places, boxes: all, osm, guess, plan = null }) {
  const L = layout(places);
  const boxes = new Map([...all].filter(([, b]) => !b.lost && !b.floor));
  const booths = [...boxes].map(([key, b]) => { const poly = b.ring || [[b.x - b.w / 2, b.z - b.d / 2], [b.x + b.w / 2, b.z - b.d / 2], [b.x + b.w / 2, b.z + b.d / 2], [b.x - b.w / 2, b.z + b.d / 2]]; return { key, k: key.slice(0, key.indexOf('|')), poly, thin: shrink(poly), box: boxOf(poly) }; });
  const rooms = [...L.list.filter((p) => p.kind === 'room').map((p) => ({ key: p.k, poly: p.world })),
    ...(places.indoor?.rooms || []).map(([k, name, room]) => { const p = L.list.find((q) => q.k === k); return { key: `${k}|${name}`, poly: roomPoly(room).map(([x, z]) => L.W(p.c, x, z)) }; })]
    .map((r) => ({ ...r, thin: shrink(r.poly), box: boxOf(r.poly) }));
  const halls = L.list.filter((p) => p.kind === 'hall' || p.kind === 'hotel').map((p) => ({ key: p.k, poly: p.world, box: boxOf(p.world) }));
  const doors = doorsOf(places, osm, guess, plan, L);
  const near = (list, p) => list.some((d) => Math.hypot(d[0] - p[0], d[1] - p[1]) <= DOOR_M);
  const segs = (f, kinds) => kinds.flatMap((k) => f.lines(k)).flatMap((l) => l.slice(1).map((q, i) => [l[i], q]));
  const floors = new Map();
  const floorOf = (id) => { if (!floors.has(id)) { const f = plan?.floors.get(id); floors.set(id, f ? { booths: f.booths.filter((b) => /\d/.test(b.code) && !/\s/.test(b.code)).map((b) => ({ key: `${f.places[0]}|${b.code}`, poly: b.ring, thin: shrink(b.ring), box: boxOf(b.ring) })), walls: segs(f, ['wall', 'glass', 'air', 'rail']).map((s) => ({ s, box: boxOf(s) })), leaves: segs(f, ['door']) } : null); } return floors.get(id); };
  // 줄 하나(점들)를 센다. from · to: 이 걸음의 두 끝 [x, z](그 점이 든 부스 · 방은 빼고 센다). on: 그 줄의 바닥(화면의 data-on, 「f:층」이면 배치도의 층).
  return (line, from = line[0], to = line[line.length - 1], on = null) => {
    const own = (poly) => [from, to].some((p) => p && (inside(p, poly) || edges(poly).some(([a, b]) => Math.hypot((a[0] + b[0]) / 2 - p[0], (a[1] + b[1]) / 2 - p[1]) < 0.05)));
    const hit = { booths: new Set(), rooms: new Set(), walls: [], known: [], guess: [] };
    const f = on?.startsWith('f:') ? floorOf(on.slice(2)) : null;
    if (f) {
      for (let i = 0; i + 1 < line.length; i += 1) {
        const a = line[i], b = line[i + 1];
        for (const o of f.booths) if (!apart(a, b, o.box) && enters(a, b, o.thin) && !own(o.poly)) hit.booths.add(o.key);
        for (const { s: [c, d], box } of f.walls) { const at = !apart(a, b, box) && cross(a, b, c, d); if (at) (f.leaves.some(([p, q]) => gapTo(at, p, q) <= LEAF_M) ? hit.known : hit.walls).push([on, +at[0].toFixed(1), +at[1].toFixed(1)]); }
      }
      return hit;
    }
    for (let i = 0; i + 1 < line.length; i += 1) {
      const a = line[i], b = line[i + 1];
      for (const o of booths) if (!apart(a, b, o.box) && enters(a, b, o.thin) && !own(o.poly)) hit.booths.add(o.key);
      for (const o of rooms) if (!apart(a, b, o.box) && enters(a, b, o.thin) && !own(o.poly)) hit.rooms.add(o.key);
      for (const o of halls) if (!apart(a, b, o.box)) for (const [c, d] of edges(o.poly)) { const at = cross(a, b, c, d); if (at) (near(doors.known, at) ? hit.known : near(doors.guess, at) ? hit.guess : hit.walls).push([o.key, ...at.map(Math.round)]); }
    }
    return hit;
  };
}
export const sum = (hit) => hit.booths.size + hit.rooms.size + hit.walls.length;
