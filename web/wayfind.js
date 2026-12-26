// 걸어가는 길 찾기(R89, 2026-12-21). 곧은 줄로 잇지 않고 통로 · 문 · 오르내리는 곳으로 간다.
// 여기에는 셈만 있다(그리지 않는다). 2D(views/map.js)와 3D(map3d.js)가 같은 길을 그린다. 자료만 보고 돈다: 부스 자리 · 문 · 층 자료가 좋아지면 이 파일을 안 고쳐도 길이 좋아진다.
//
// 세상을 이렇게 본다:
//   바닥(surface)  장소 하나(또는 폰에 넣은 정식 배치도의 층 하나)의 걸을 수 있는 곳 = 둘레에서 부스 · 방 · 벽을 뺀 것. 1m 칸의 그물로 만들어 두고 쓴다(처음 쓸 때 한 번).
//   문(portal)     바닥과 바닥, 바닥과 바깥을 잇는 자리: 문 · 에스컬레이터 · 승강기 · 계단. 자료에 있으면 known, 없어서 어림한 것이면 known: false.
//   바깥 길        받아 둔 오픈스트리트맵 길 · 실내 통로에서 건물 속을 지나는 토막을 잘라 낸 그물(routepath.js의 roadGraph).
// 먼저 문과 바깥 길로 큰 차례를 다익스트라로 정하고, 바닥마다 1m 그물 위를 다익스트라로 걷는다. 벽 가까이는 비싸게 세서 통로 가운데로 간다.
// 모르는 것은 지어내지 않는다: 어림한 토막은 known: false로 돌려주고, 이을 수 없는 곳은 gap으로 남긴다(그리는 쪽이 「대략」이라고 보인다).

import { bbox, centroid, inside, layout } from './geo.js';
import { roomPoly } from './floors.js';
import { roadGraph } from './routepath.js';

const KEEP = 0.75;     // 부스 · 벽에서 떼는 거리(m)
const TIGHT = 0.45;    // 정식 배치도에서만: 이만큼 좁은 틈도 비싸게 지나간다(짐작 칸 사이의 틈은 틈이 아니다)
const BOOTH_NO = /^([A-Z]{0,3}-?\d{2,}[a-z]?|[A-Z]{2}\d+[a-z]?)$/i; // 전시 부스의 번호 꼴
const POCKET = 150;    // 이보다 작은(m²) 막힌 주머니는 버린다
const BIG = 700000;    // 1m 칸이 이보다 많으면 2m 칸으로
const FLOOR_GAP = 6;   // 바닥 높이가 이만큼 다르면 다른 층이다(장소 자료의 floorY)
const ROOM_GAP = 4;    // 홀 없이 방만 그린 건물의 회의장끼리는 이만큼만 달라도 다른 층이다
const DOOR_NEAR = 6;   // 문 자료가 둘레에서 이만큼 안에 있으면 그 둘레의 문이다
const DOOR_FAR = 40;   // 홀 없이 방만 그린 건물에서 이만큼 안에 적힌 문이 있으면 그 문으로 나간다. 방 둘레에서 문까지는 모르는 사이로 둔다
const AJAR = 0.9;      // 문짝 줄에서 이만큼 안이면 그 문으로 지나는 것이다
const CROWD = 1.25;    // 바닥 안의 큰 차례를 어림할 때: 부스를 돌아가는 몫
const HOP = 5;         // 길이 없어 곧게 건너뛴 줄이 이보다 길면 아는 길이 아니다(점선)
const NEAR_GUESS = 12; // 짐작 문 앞뒤의 바깥 길은 적어도 이만큼 점선이다: 문이 조금 옆일 수 있다
const COST = { door: 3, rough: 800, esc: 25, lift: 40, stair: 35, step: 35, bridge: 5 }; // 지나는 값(걷는 m로)
const WEIGHT = [0, 20, 13, 10, 50]; // 벽에서 먼 정도(1 ~ 3)마다 한 칸의 값, 4는 좁은 틈

const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const pairs = (f) => { const o = []; for (let i = 0; i + 1 < f.length; i += 2) o.push([f[i], f[i + 1]]); return o; };
const footOn = (p, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1))); return [a[0] + t * dx, a[1] + t * dz]; };
// 둘레에서 p에 가장 가까운 자리와 그 거리
export function edgeOf(p, poly) {
  let best = null;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) { const at = footOn(p, poly[j], poly[i]), d = gap(p, at); if (!best || d < best.d) best = { at, d }; }
  return best;
}
// 선분 a-b가 c-d를 넘는 자리의 비율(a에서부터 0 ~ 1). 안 넘으면 -1.
function hitAt(a, b, c, d) {
  const rx = b[0] - a[0], rz = b[1] - a[1], sx = d[0] - c[0], sz = d[1] - c[1], den = rx * sz - rz * sx;
  if (Math.abs(den) < 1e-9) return -1;
  const t = ((c[0] - a[0]) * sz - (c[1] - a[1]) * sx) / den, u = ((c[0] - a[0]) * rz - (c[1] - a[1]) * rx) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : -1;
}
const boxRing = (b) => b.ring || [[b.x - b.w / 2, b.z - b.d / 2], [b.x + b.w / 2, b.z - b.d / 2], [b.x + b.w / 2, b.z + b.d / 2], [b.x - b.w / 2, b.z + b.d / 2]];
export const metersOf = (pts) => pts.reduce((s, p, i) => (i ? s + gap(p, pts[i - 1]) : 0), 0);

// ---- 바닥 하나의 그물 ----
const DX = [1, 1, 0, -1, -1, -1, 0, 1], DZ = [0, 1, 1, 1, 0, -1, -1, -1];
export function gridOf(s) {
  if (s.grid) return s.grid;
  const fields = [s.rings, ...(s.more || []).map((r) => [r])]; // 배치도의 바닥 그림은 건물을 다 덮지 않는다: 장소의 윤곽도 바닥으로 본다
  const b = bbox(fields.flat(2));
  const cell = (b[2] - b[0]) * (b[3] - b[1]) > BIG ? 2 : 1;
  const x0 = b[0] - cell, z0 = b[1] - cell, w = Math.ceil((b[2] - b[0]) / cell) + 3, h = Math.ceil((b[3] - b[1]) / cell) + 3;
  const shut = new Uint8Array(w * h).fill(1); // 1 막힘 · 0 걸을 수 있음 · 2 좁은 틈
  const X = (i) => x0 + (i + 0.5) * cell, Z = (j) => z0 + (j + 0.5) * cell;
  // 둘레 안 채우기(가로줄마다 짝홀)
  for (let j = 0; j < h; j += 1) {
    const z = Z(j);
    for (const rings of fields) {
    const cuts = [];
    for (const r of rings) for (let i = 0, k = r.length - 1; i < r.length; k = i, i += 1) if ((r[i][1] > z) !== (r[k][1] > z)) cuts.push(r[k][0] + ((z - r[k][1]) / (r[i][1] - r[k][1])) * (r[i][0] - r[k][0]));
    cuts.sort((p, q) => p - q);
    for (let c = 0; c + 1 < cuts.length; c += 2) for (let i = Math.max(0, Math.ceil((cuts[c] - x0) / cell - 0.5)); i < w && X(i) <= cuts[c + 1]; i += 1) shut[j * w + i] = 0;
    }
  }
  // 막힌 것 찍기: 다각형 속과 그 둘레 KEEP 안
  const stamp = (poly, solid, soft = false) => {
    const q = bbox(poly), pad = KEEP;
    const i0 = Math.max(0, Math.floor((q[0] - pad - x0) / cell)), i1 = Math.min(w - 1, Math.ceil((q[2] + pad - x0) / cell)), j0 = Math.max(0, Math.floor((q[1] - pad - z0) / cell)), j1 = Math.min(h - 1, Math.ceil((q[3] + pad - z0) / cell));
    const flat = solid && poly.length === 4 && poly.every((p) => (p[0] === q[0] || p[0] === q[2]) && (p[1] === q[1] || p[1] === q[3]));
    for (let j = j0; j <= j1; j += 1) for (let i = i0; i <= i1; i += 1) {
      const c = j * w + i;
      if (shut[c] === 1) continue;
      const x = X(i), z = Z(j);
      const d = flat ? Math.hypot(Math.max(q[0] - x, 0, x - q[2]), Math.max(q[1] - z, 0, z - q[3])) : solid && inside([x, z], poly) ? 0 : edgeOf([x, z], poly).d;
      if (soft) { if (!d) shut[c] = 2; continue; }
      if (d < (s.exact ? TIGHT : KEEP)) shut[c] = 1; else if (d < KEEP) shut[c] = 2;
    }
  };
  for (const o of s.blocks) stamp(o.poly, true, o.soft);
  if (!s.exact) for (const r of s.rings) for (let i = 0, k = r.length - 1; i < r.length; k = i, i += 1) stamp([r[k], r[i]], false);
  // 벽(줄): 칸이 아니라 걸음을 막는다. 1m 남짓한 문틈이 살아 있게. bar[칸]의 비트 = 그 칸에서 나가면 안 되는 방향
  const bar = new Uint8Array(s.walls.length ? w * h : 0);
  // 문 줄(문짝)이 그려진 자리는 벽 줄이 이어져 있어도 지나갈 수 있다: 벽을 건너는 바로 그 점이 문 줄에서 AJAR 안일 때만.
  const doors = new Map();
  for (const line of s.gates || []) for (let k = 1; k < line.length; k += 1) {
    const a = line[k - 1], e = line[k];
    for (let j = Math.floor((Math.min(a[1], e[1]) - AJAR) / 4); j <= Math.floor((Math.max(a[1], e[1]) + AJAR) / 4); j += 1) for (let i = Math.floor((Math.min(a[0], e[0]) - AJAR) / 4); i <= Math.floor((Math.max(a[0], e[0]) + AJAR) / 4); i += 1) { const id = `${i},${j}`; if (!doors.has(id)) doors.set(id, []); doors.get(id).push([a, e]); }
  }
  const ajar = (p) => (doors.get(`${Math.floor(p[0] / 4)},${Math.floor(p[1] / 4)}`) || []).some(([a, e]) => gap(p, footOn(p, a, e)) <= AJAR);
  for (const line of s.walls) for (let k = 1; k < line.length; k += 1) {
    const a = line[k - 1], e = line[k], n = Math.max(1, Math.ceil(gap(a, e) / (cell * 0.7)));
    let last = -1;
    for (let t = 0; t <= n; t += 1) {
      const ci = Math.floor((a[0] + ((e[0] - a[0]) * t) / n - x0) / cell), cj = Math.floor((a[1] + ((e[1] - a[1]) * t) / n - z0) / cell);
      if (cj * w + ci === last) continue;
      last = cj * w + ci;
      for (let j = Math.max(1, cj - 1); j <= Math.min(h - 2, cj + 1); j += 1) for (let i = Math.max(1, ci - 1); i <= Math.min(w - 2, ci + 1); i += 1) {
        const c = j * w + i;
        for (let d = 0; d < 4; d += 1) {
          if (bar[c] & (1 << d)) continue;
          const u = hitAt([X(i), Z(j)], [X(i + DX[d]), Z(j + DZ[d])], a, e);
          if (u >= 0 && !ajar([X(i) + u * DX[d] * cell, Z(j) + u * DZ[d] * cell])) { bar[c] |= 1 << d; bar[c + DZ[d] * w + DX[d]] |= 1 << (d + 4); }
        }
      }
    }
  }
  // 벽에서 먼 정도 1 ~ 3 (4는 좁은 틈)
  const room = new Uint8Array(w * h);
  for (let j = 1; j < h - 1; j += 1) for (let i = 1; i < w - 1; i += 1) {
    const c = j * w + i;
    if (shut[c] === 1) continue;
    if (shut[c] === 2) { room[c] = 4; continue; }
    let r = bar.length && bar[c] ? 1 : 3;
    for (let d = 0; d < 8 && r > 1; d += 1) if (shut[c + DZ[d] * w + DX[d]]) r = 1;
    room[c] = r;
  }
  for (let c = w; c < w * h - w; c += 1) if (room[c] === 3) for (let d = 0; d < 8; d += 1) if (room[c + DZ[d] * w + DX[d]] === 1) { room[c] = 2; break; }
  // 이어진 덩이마다 번호(label). 벽 속의 작은 주머니는 -1이고, 길의 끝을 거기에 두지 않는다: 문이나 부스가 거기에 붙어 길이 끊기지 않게.
  const label = new Int32Array(w * h), stack = new Int32Array(w * h);
  let parts = 0;
  for (let c = 0; c < label.length; c += 1) {
    if (!room[c] || label[c]) continue;
    parts += 1;
    let n = 0, at = 0;
    label[c] = parts; stack[n] = c; n += 1;
    while (at < n) {
      const u = stack[at]; at += 1;
      for (let d = 0; d < 8; d += 1) { const v = u + DZ[d] * w + DX[d]; if (!room[v] || label[v] || (bar.length && bar[u] & (1 << d)) || (d & 1 && (!room[u + DX[d]] || !room[u + DZ[d] * w]))) continue; label[v] = parts; stack[n] = v; n += 1; }
    }
    if (n * cell * cell < POCKET) for (let q = 0; q < n; q += 1) label[stack[q]] = -1;
  }
  // 곧게 편 줄이 벽을 넘나: 칸 사이의 걸음은 bar가 막지만, 곧은 줄은 벽 끝을 스칠 수 있어 줄끼리 다시 본다. 문은 곧게 펴지 않고 칸의 걸음 그대로 지난다(문설주를 깎지 않게). 벽은 8m 네모마다 모아 두고 찾는다.
  const PATCH = 8, patches = new Map();
  for (const line of s.walls) for (let k = 1; k < line.length; k += 1) {
    const a = line[k - 1], e = line[k];
    for (let j = Math.floor(Math.min(a[1], e[1]) / PATCH); j <= Math.floor(Math.max(a[1], e[1]) / PATCH); j += 1) for (let i = Math.floor(Math.min(a[0], e[0]) / PATCH); i <= Math.floor(Math.max(a[0], e[0]) / PATCH); i += 1) {
      const id = `${i},${j}`;
      if (!patches.has(id)) patches.set(id, []);
      patches.get(id).push([a, e]);
    }
  }
  const clips = (a, b) => {
    if (!patches.size) return false;
    const n = Math.ceil(gap(a, b) / (PATCH / 2)) || 1, seen = new Set();
    for (let t = 0; t <= n; t += 1) {
      const ci = Math.floor((a[0] + ((b[0] - a[0]) * t) / n) / PATCH), cj = Math.floor((a[1] + ((b[1] - a[1]) * t) / n) / PATCH);
      for (let j = cj - 1; j <= cj + 1; j += 1) for (let i = ci - 1; i <= ci + 1; i += 1) {
        const id = `${i},${j}`;
        if (seen.has(id)) continue;
        seen.add(id);
        for (const [p, q] of patches.get(id) || []) if (hitAt(a, b, p, q) >= 0) return true;
      }
    }
    return false;
  };
  const g = { x0, z0, w, h, cell, room, bar, label, clips, X, Z, at: (c) => [X(c % w), Z(Math.floor(c / w))], cellOf: (x, z) => { const i = Math.floor((x - x0) / cell), j = Math.floor((z - z0) / cell); return i > 0 && j > 0 && i < w - 1 && j < h - 1 ? j * w + i : -1; } };
  s.grid = g;
  return g;
}
// 가장 가까운 걸을 수 있는 칸(없으면 -1)
function cellNear(g, p, far = 16) {
  const i0 = Math.floor((p[0] - g.x0) / g.cell), j0 = Math.floor((p[1] - g.z0) / g.cell);
  let best = -1, bd = Infinity;
  for (let r = 0; r * g.cell <= far && (r - 1) * g.cell <= bd; r += 1) {
    for (let j = j0 - r; j <= j0 + r; j += 1) for (let i = i0 - r; i <= i0 + r; i += (j === j0 - r || j === j0 + r ? 1 : 2 * r || 1)) {
      if (i < 1 || j < 1 || i >= g.w - 1 || j >= g.h - 1) continue;
      const c = j * g.w + i;
      if (!(g.label[c] > 0)) continue;
      const d = gap(p, [g.X(i), g.Z(j)]) + (g.room[c] === 4 ? 2 : 0);
      if (d < bd) { bd = d; best = c; }
    }
  }
  return best;
}
// 다익스트라: 값이 작은 정수라 통(bucket) 줄 세우기를 쓴다. want의 칸에 다 닿으면 멈춘다.
function flood(g, seeds, want) {
  const { w, room, bar } = g;
  const dist = new Int32Array(room.length).fill(-1), prev = new Int32Array(room.length).fill(-1), done = new Uint8Array(room.length);
  const MASK = 255, buckets = Array.from({ length: MASK + 1 }, () => []);
  let left = 0, waiting = want ? want.size : Infinity;
  const base = seeds.reduce((m, s) => Math.min(m, s[1]), Infinity);
  for (const [c, d] of seeds) if (c >= 0 && (dist[c] < 0 || d < dist[c])) { dist[c] = d; buckets[(d - base) & MASK].push(c); left += 1; }
  for (let d = base; left > 0; d += 1) {
    const list = buckets[(d - base) & MASK];
    for (let q = 0; q < list.length; q += 1) {
      const c = list[q];
      left -= 1;
      if (done[c] || dist[c] !== d) continue;
      done[c] = 1;
      if (want?.has(c) && (waiting -= 1) <= 0) return { dist, prev, g };
      for (let k = 0; k < 8; k += 1) {
        const n = c + DZ[k] * w + DX[k], r = room[n];
        if (!r || done[n] || (bar.length && bar[c] & (1 << k))) continue;
        if (k & 1 && (!room[c + DX[k]] || !room[c + DZ[k] * w])) continue; // 모서리를 비스듬히 깎지 않는다
        const e = d + (k & 1 ? Math.round(WEIGHT[r] * 1.414) : WEIGHT[r]);
        if (dist[n] < 0 || e < dist[n]) { dist[n] = e; prev[n] = c; buckets[(e - base) & MASK].push(n); left += 1; }
      }
    }
    list.length = 0;
  }
  return { dist, prev, g };
}
// 두 칸 사이를 곧게 걸을 때의 값(막히면 Infinity)
function straight(g, a, b) {
  const { w, room, bar } = g, ax = a % w, az = Math.floor(a / w), dx = (b % w) - ax, dz = Math.floor(b / w) - az;
  const len = Math.hypot(dx, dz), n = Math.max(1, Math.ceil(len * 3));
  let last = a, sum = 0;
  for (let t = 1; t <= n; t += 1) {
    const i = Math.round(ax + (dx * t) / n), j = Math.round(az + (dz * t) / n), c = j * w + i;
    if (!room[c]) return Infinity;
    if (c !== last) {
      const di = i - (last % w), dj = j - Math.floor(last / w);
      if (bar.length) { let k = 0; while (DX[k] !== di || DZ[k] !== dj) k += 1; if (bar[last] & (1 << k)) return Infinity; }
      if (di && dj && (!room[last + di] || !room[last + dj * w])) return Infinity;
      last = c;
    }
    sum += WEIGHT[room[c]];
  }
  return (sum / n) * len;
}
// 물결(flood)을 거슬러 칸의 차례를 얻고, 곧게 갈 수 있는 곳은 곧게 편다(벽에 붙어 질러가지는 않는다: 값이 늘면 펴지 않는다).
function trace(f, end) {
  const cells = [];
  for (let c = end; c >= 0; c = f.prev[c]) cells.push(c);
  const g = f.g, out = [cells[0]];
  for (let i = 0; i < cells.length - 1;) {
    let best = i + 1, miss = 0;
    for (let j = i + 2; j < cells.length && miss < 14; j += 1) {
      if (straight(g, cells[i], cells[j]) <= (f.dist[cells[i]] - f.dist[cells[j]]) * 1.03 + 6 && !g.clips(g.at(cells[i]), g.at(cells[j]))) { best = j; miss = 0; } else miss += 1;
    }
    out.push(cells[best]);
    i = best;
  }
  return out.map(g.at); // 끝 → 시작 차례
}

// ---- 세상 짓기 ----
// input: { places(장소 자료), osm(오픈스트리트맵 손질본), guess(홀 입구 어림), boxes(Map "장소|번호" → 부스 칸), plan(폰에 넣은 정식 배치도, 없으면 null) }
export function makeWorld({ places, osm = null, guess = null, boxes = new Map(), plan = null }) {
  const L = layout(places);
  const indoor = places.indoor || {};
  const placeBy = new Map(L.list.map((p) => [p.k, p]));
  const groupOf = new Map((places.gpsAreas || []).flatMap((a) => a.places.map((k) => [k, a.ko])));
  const surfaces = new Map(), floorsOf = new Map(); // 장소 기호 → 바닥들(낮은 층부터)
  const add = (s) => { surfaces.set(s.id, { blocks: [], walls: [], doors: [], grid: null, ...s }); for (const k of s.places) { if (!floorsOf.has(k)) floorsOf.set(k, []); floorsOf.get(k).push(s.id); } };
  // 바닥 그림이 없는 층은 벽과 부스가 든 네모를 바닥으로 본다
  const ringsOf = (f) => { if (f.bg.length) return f.bg; const b = bbox([...f.lines('wall').flat(), ...f.booths.flatMap((q) => q.ring), ...f.spots.map((q) => [q.x, q.z])]); return [[[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]]]; };
  const local = (k, x, z) => { const p = placeBy.get(k); return p ? L.W(p.c, x, z) : null; };
  for (const f of [...(plan?.floors?.values() || [])].sort((a, b) => a.lv - b.lv)) {
    add({ id: `f:${f.id}`, places: f.places.filter((k) => placeBy.has(k)), group: f.b, lv: f.lv * 100, ko: f.ko, rings: ringsOf(f), more: f.places.map((k) => placeBy.get(k)?.world).filter(Boolean), exact: true, floor: f });
  }
  for (const p of L.list) {
    if (floorsOf.has(p.k)) continue;
    const lv = p.floorY ?? 0, group = groupOf.get(p.k) || p.k, num = /(\d+)층/.exec(p.ko);
    const low = L.list.filter((q) => (groupOf.get(q.k) || q.k) === group).every((q) => lv - (q.floorY ?? 0) < FLOOR_GAP);
    add({ id: p.k, places: [p.k], group, lv, ko: num ? `${num[1]}층` : low ? '1층' : '위층', rings: [p.world], exact: false, place: p });
  }
  // 막힌 것: 부스 칸 · 방 · 벽. 부스 자료는 나중에 들어오므로 쓸 때 넣는다(setBoxes).
  function fill(s) {
    if (s.filled) return s;
    s.filled = true;
    s.blocks = [];
    if (s.floor) {
      // 배치도의 「부스」에는 방 · 복도 이름(볼룸 · 라운지)도 있다. 그 둘레는 벽 줄이 막으니 속은 걸을 수 있다(비싸게 세서 지름길로 쓰지는 않는다).
      for (const b of s.floor.booths) s.blocks.push({ key: b.code, poly: b.ring, soft: !BOOTH_NO.test(b.code) });
      s.walls = ['wall', 'glass', 'air', 'rail'].flatMap((k) => s.floor.lines(k));
      s.gates = s.floor.lines('door');
      return s;
    }
    const p = s.place, mine = boxesOf.get(p.k) || [];
    for (const [code, b] of mine) if (!b.lost) s.blocks.push({ key: code, poly: boxRing(b), official: !!b.official });
    for (const [k, name, box] of indoor.rooms || []) if (k === p.k) s.blocks.push({ key: name, poly: roomPoly(box).map(([x, z]) => L.W(p.c, x, z)) });
    if (p.kind !== 'room') for (const q of L.list) if (q.kind === 'room' && q !== p && inside(q.center, p.world)) s.blocks.push({ key: q.k, poly: q.world });
    for (const line of indoor.walls || []) { const [k, flat] = line; if (k === p.k && Array.isArray(flat)) s.walls.push(pairs(flat).map(([x, z]) => L.W(p.c, x, z))); }
    s.sure = mine.length > 0 && mine.every(([, b]) => b.official); // 부스 자리가 모두 정식이면 이 바닥의 길은 어림이 아니다
    return s;
  }
  let boxesOf = new Map();
  function setBoxes(map) {
    boxesOf = new Map();
    for (const [key, b] of map) { const i = key.indexOf('|'), k = key.slice(0, i); if (!boxesOf.has(k)) boxesOf.set(k, []); boxesOf.get(k).push([key.slice(i + 1), b]); }
    for (const s of surfaces.values()) { s.filled = false; s.grid = null; s.inner = null; s.walls = []; }
    ways.clear();
  }
  const ways = new Map();

  // 그 자리의 바닥: 홀 · 야외가 먼저, 방은 그 다음. 층을 모르면 가장 낮은 층.
  const groundAt = (p) => {
    const hit = L.list.filter((q) => inside(p, q.world)).sort((a, b) => (a.kind === 'room') - (b.kind === 'room') || (a.floorY ?? 0) - (b.floorY ?? 0))[0];
    return hit ? floorsOf.get(hit.k)[0] : null;
  };

  // ---- 문
  const portals = []; // { a, at, b(바닥 또는 null = 바깥), to, k, known }
  const link = (o) => {
    if (o.a === o.b) return;
    const same = portals.find((q) => q.k === o.k && ((q.a === o.a && q.b === o.b) || (q.a === o.b && q.b === o.a)) && gap(q.at, o.at) < 5);
    if (same) { same.known ||= o.known; same.seen ||= o.seen; same.porch ||= o.porch; return; }
    portals.push(o);
  };
  const doorAt = (s, at, out, known, seen = false) => { const other = groundAt(out); link({ a: s, at, b: other === s ? null : other, to: at, k: 'door', known, ...(seen ? { seen } : {}) }); };
  // 밖으로 1.5m 나간 자리(둘레의 at에서)
  const outward = (at, poly) => { for (const r of [1.5, 3]) for (let i = 0; i < 16; i += 1) { const a = (i * Math.PI) / 8, p = [at[0] + Math.cos(a) * r, at[1] + Math.sin(a) * r]; if (!inside(p, poly) && Math.abs(edgeOf(p, poly).d - r) < 0.3) return p; } return at; };
  // ① 길 · 통로가 둘레를 넘는 자리는 짐작 문이다: 문이라고 적힌 것이 아니다(②의 문 자료가 5m 안에 있으면 아는 문이 된다).
  //    사람만 다니는 길이 넘는 자리(seen)는 적힌 문처럼 먼저 쓴다. 찻길이 넘는 자리(차가 건물 밑을 지날 수도 있다)와 장소 자료에 대략 그린 통로가 넘는 자리는 다른 문이 없을 때 쓴다.
  //    대략 그린 통로가 둘레 앞에서 적힌 문을 지나면 그 문(porch)으로 들어가 로비를 지나는 것이다. 건물 속을 지나는 토막은 바깥 길에서 잘라 낸다.
  //    루프의 길(osm.loop)은 테슬라가 다니는 굴이라 걷는 길에도 문의 근거에도 넣지 않는다.
  const raw = [...(osm?.roads || []).map((r) => [pairs(r[2]), false, r[0] === 5]), ...(osm?.corridors || []).map((c) => [pairs(c[1]), true, true]), ...(osm?.steps || []).map((s) => [pairs(s[2]), true, true]),
    ...(indoor.corridors || []).map(([k, flat]) => [pairs(flat).map(([x, z]) => local(k, x, z)).filter(Boolean), true, false])];
  const shapes = L.list.map((p) => ({ p, box: bbox(p.world) }));
  const kept = [];
  const listed = [...(osm?.entrances || []).map((e) => [e[0], e[1]]), ...(indoor.entrances || []).filter((e) => e[3] !== 'guess').map(([k, x, z]) => local(k, x, z)).filter(Boolean)];
  // 그린 통로(line)의 i번째 토막이 둘레를 넘는 at에서, 통로를 따라 바깥쪽으로 60m 안에 있는 적힌 문
  const porchOf = (line, i, at) => {
    for (const dir of [-1, 1]) {
      let p = at, left = 60;
      for (let j = dir < 0 ? i : i + 1; line[j] && left > 0; j += dir) {
        const q = line[j], a = p, hit = listed.filter((e) => !groundAt(e) && gap(e, footOn(e, a, q)) < 1.5).sort((u, v) => gap(u, a) - gap(v, a))[0];
        if (groundAt([(a[0] + q[0]) / 2, (a[1] + q[1]) / 2])) break;
        if (hit) return hit;
        left -= gap(a, q); p = q;
      }
    }
    return null;
  };
  for (const [line, corridor, foot] of raw) for (let i = 0; i + 1 < line.length; i += 1) {
    const a = line[i], b = line[i + 1], cuts = [0, 1];
    const near = shapes.filter(({ p, box }) => !(corridor && p.kind === 'room') && Math.max(a[0], b[0]) >= box[0] && Math.min(a[0], b[0]) <= box[2] && Math.max(a[1], b[1]) >= box[1] && Math.min(a[1], b[1]) <= box[3]);
    for (const { p } of near) for (let k = 0, j = p.world.length - 1; k < p.world.length; j = k, k += 1) { const t = hitAt(a, b, p.world[j], p.world[k]); if (t >= 0) cuts.push(t); }
    cuts.sort((p, q) => p - q);
    const on = (t) => [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
    const step = 1.5 / (gap(a, b) || 1);
    for (let c = 0; c + 1 < cuts.length; c += 1) {
      const mid = on((cuts[c] + cuts[c + 1]) / 2);
      if (!near.some(({ p }) => inside(mid, p.world))) kept.push([...on(cuts[c]), ...on(cuts[c + 1])]);
      if (c && !(near.length && near.every(({ p }) => p.kind === 'room'))) {
        const from = groundAt(on(Math.max(0, cuts[c] - step))), to = groundAt(on(Math.min(1, cuts[c] + step)));
        if (from !== to) link({ a: from || to, at: on(cuts[c]), b: from ? to : null, to: on(cuts[c]), k: 'door', known: [from, to].every((id) => !id || surfaces.get(id).place?.kind === 'out'), seen: foot, porch: corridor && !foot ? porchOf(line, i, on(cuts[c])) : null });
      }
    }
  }
  // ② 문 자료: 오픈스트리트맵의 문, 장소 자료의 출입구, 배치도의 입구
  for (const p of L.list) if (p.kind !== 'room') for (const [x, z] of osm?.entrances || []) { const e = edgeOf([x, z], p.world); if (e.d <= DOOR_NEAR) doorAt(floorsOf.get(p.k)[0], e.at, outward(e.at, p.world), true); }
  //    guess라고 적힌 것은 이어진다는 것만 아는 곳이다: 먼저 쓰되(seen) 아는 문은 아니라서 「문 자리는 대략」이 남는다.
  for (const [k, x, z, how] of indoor.entrances || []) { const p = placeBy.get(k), at = p && L.W(p.c, x, z), e = p && edgeOf(at, p.world); if (p && p.kind !== 'room' && e.d <= 25) doorAt(floorsOf.get(k)[0], e.at, outward(e.at, p.world), how !== 'guess' && e.d <= 2 * DOOR_NEAR, how === 'guess'); }
  for (const s of surfaces.values()) for (const q of s.floor?.spots || []) if (q.k === 'door') link({ a: s.id, at: [q.x, q.z], b: null, to: [q.x, q.z], k: 'door', known: true });
  // ③ 오르내리는 곳: 배치도의 층 잇기, 장소 자료의 에스컬레이터 · 승강기(같은 건물의 다른 층으로), 이름에 ↔가 든 안내 표시
  for (const l of plan?.links || []) if (surfaces.has(`f:${l.a}`) && surfaces.has(`f:${l.b}`)) link({ a: `f:${l.a}`, at: l.at, b: `f:${l.b}`, to: l.to, k: l.k, known: true });
  const risers = [...(indoor.steps || []).map(([k, , [x0, z0, x1, z1]]) => ({ k, how: 'esc', at: local(k, (x0 + x1) / 2, (z0 + z1) / 2) })), ...(indoor.elevators || []).map(([k, x, z]) => ({ k, how: 'lift', at: local(k, x, z) }))].filter((r) => r.at && surfaces.has(r.k));
  const landing = (r, q) => { // 다른 층의 어디에 내리나: 그 층에 같은 탈것이 있으면 거기, 그 층의 둘레 안이면 바로 위, 아니면 모른다(가장 가까운 둘레)
    const twin = risers.filter((o) => o.k === q.k && o.how === r.how).sort((a, b) => gap(a.at, r.at) - gap(b.at, r.at))[0];
    if (twin) return { to: twin.at, known: true };
    return inside(r.at, q.world) ? { to: r.at, known: true } : { to: edgeOf(r.at, q.world).at, known: false };
  };
  // 홀 없이 회의장 방만 그린 건물의 방. 회의장 층은 홀보다 낮아서 높이가 조금만 달라도 다른 층이다.
  const loners = new Set(L.list.filter((p) => p.kind === 'room' && L.list.every((o) => o.kind === 'room' || ((groupOf.get(o.k) || o.k) !== (groupOf.get(p.k) || p.k) && !inside(p.center, o.world)))));
  const alone = (p) => loners.has(p);
  const storeys = (p, q) => Math.abs((p.floorY ?? 0) - (q.floorY ?? 0)) >= (alone(p) && alone(q) ? ROOM_GAP : FLOOR_GAP);
  for (const r of risers) for (const q of L.list) if (surfaces.has(q.k) && q.k !== r.k && surfaces.get(q.k).group === surfaces.get(r.k).group && storeys(q, placeBy.get(r.k))) { const d = landing(r, q); link({ a: r.k, at: r.at, b: q.k, to: d.to, k: r.how, known: d.known }); }
  for (const m of places.landmarks || []) {
    if (m.kind !== 'stairs' || !m.at) continue;
    const at = L.W(m.c, ...m.at), p = L.list.find((q) => surfaces.has(q.k) && q.kind === 'hall' && inside(at, q.world));
    if (!p) continue;
    const q = L.list.filter((o) => surfaces.has(o.k) && o.c === p.c && o.kind === 'hall' && storeys(o, p)).map((o) => ({ o, e: edgeOf(at, o.world) })).sort((a, b) => a.e.d - b.e.d)[0];
    if (q && q.e.d < 80) link({ a: p.k, at, b: q.o.k, to: q.e.at, k: 'esc', known: true });
  }
  // ④ 모르는 이음은 어림으로: 맞닿은 두 바닥 · 홀 입구 어림 · 홀 위의 방 · 아무 문도 없는 곳
  const own = [...surfaces.values()].filter((s) => s.place);
  // 배치도의 같은 층끼리 바닥이 겹치는 곳(노스 1층과 센트럴 1층이 그랜드 로비를 나눠 그린다)은 이어진 바닥이다. 세 곳쯤에서 잇는다.
  const exact = [...surfaces.values()].filter((s) => s.exact);
  for (const s of exact) for (const o of exact) {
    if (s === o || s.lv !== o.lv) continue;
    const on = s.rings.flatMap((r) => r.flatMap((a, i) => { const b = r[(i + 1) % r.length], n = Math.ceil(gap(a, b) / 8); return Array.from({ length: n }, (_, t) => [a[0] + ((b[0] - a[0]) * (t + 0.5)) / n, a[1] + ((b[1] - a[1]) * (t + 0.5)) / n]); })).filter((p) => o.rings.some((r) => inside(p, r)));
    for (const t of [0.15, 0.5, 0.85]) if (on.length > 2) { const p = on[Math.floor(on.length * t)]; link({ a: s.id, at: p, b: o.id, to: p, k: 'door', known: true, seam: true }); }
  }
  const joined = (a, b) => portals.some((q) => (q.a === a && q.b === b) || (q.a === b && q.b === a));
  const level = (s, o) => s.place.kind !== 'room' && o.place.kind !== 'room' && s.place.c === o.place.c && !storeys(s.place, o.place);
  // 적어 둔 홀 입구(어림)가 맞닿은 홀 쪽으로 나 있으면 그 자리가 문이다(땅속 루프의 굴은 길이 아니라서, 굴이 벽 밑을 지나는 자리를 문으로 세지 않는다).
  for (const s of own) {
    const h = guess?.halls?.[s.place.k]?.entrance, e = h && edgeOf(L.W(s.place.c, ...h), s.place.world);
    if (e) for (const o of own) if (o !== s && level(s, o) && !joined(s.id, o.id) && edgeOf(e.at, o.place.world).d < 2) link({ a: s.id, at: e.at, b: o.id, to: e.at, k: 'door', known: false });
  }
  for (const s of own) for (const o of own) {
    if (s.id >= o.id || !level(s, o) || joined(s.id, o.id)) continue;
    if (own.some((m) => m !== s && m !== o && level(s, m) && joined(s.id, m.id) && joined(m.id, o.id))) continue; // 사이의 로비로 이어지면 벽 가운데에 문을 어림하지 않는다
    const touch = [];
    for (let i = 0, j = s.place.world.length - 1; i < s.place.world.length; j = i, i += 1) { const a = s.place.world[j], b = s.place.world[i], n = Math.ceil(gap(a, b) / 4); for (let t = 0; t < n; t += 1) { const p = [a[0] + ((b[0] - a[0]) * (t + 0.5)) / n, a[1] + ((b[1] - a[1]) * (t + 0.5)) / n], e = edgeOf(p, o.place.world); if (e.d < 2) touch.push([p, e.at]); } }
    if (touch.length >= 3) { const [at, to] = touch[touch.length >> 1]; link({ a: s.id, at, b: o.id, to, k: 'door', known: false }); }
  }
  for (const s of own) {
    const p = s.place;
    if (p.kind === 'room') {
      const below = own.find((o) => o.place.kind !== 'room' && inside(p.center, o.place.world));
      if (below && !joined(s.id, below.id)) { const at = p.world.map((q, i) => { const r = p.world[(i + 1) % p.world.length]; return [(q[0] + r[0]) / 2, (q[1] + r[1]) / 2]; }).sort((a, b) => edgeOf(b, below.place.world).d - edgeOf(a, below.place.world).d)[0]; link({ a: below.id, at: outward(at, p.world), b: s.id, to: at, k: 'step', known: false }); }
    } else if (!portals.some((q) => (q.a === s.id && !q.b) || (q.b === s.id && !q.a))) {
      const h = guess?.halls?.[p.k];
      if (h?.entrance) { const e = edgeOf(L.W(p.c, ...h.entrance), p.world); doorAt(s.id, e.at, outward(e.at, p.world), false); }
    }
  }

  // 방만 그린 건물은 둘레에 문이 적혀 있지 않아 바깥으로 이어지지 않았다. 가까운 적힌 문으로 나가되, 둘레와 문이 떨어진 만큼은 finish가 모르는 사이(gap)로 남긴다.
  for (const s of own) {
    if (!alone(s.place)) continue;
    for (const e of listed) { const at = edgeOf(e, s.place.world); if (at.d <= DOOR_FAR && [null, s.id].includes(groundAt(e))) link({ a: s.id, at: at.at, b: null, to: e, k: 'door', known: false, far: true }); }
  }

  // ---- 바깥 길
  const roads = roadGraph({ roads: kept.map((f) => [4, null, f]) });
  const walls = L.list.filter((p) => p.kind !== 'room').map((p) => ({ p, box: bbox(p.world) }));
  const builds = (osm?.buildings || []).map((b) => pairs(b[4])).filter((poly) => poly.length > 2 && !groundAt(centroid(poly))).map((poly) => ({ poly, box: bbox(poly) }));
  // 바깥에서 곧게 가도 되나: 건물을 지나지 않나(끝점이 붙은 둘레는 2m까지 봐준다)
  const open = (a, b, skin = 2) => { // a: 사람이나 문이 있는 자리(그 자리가 든 건물은 막지 않는다)
    const clear = (poly, box, skin) => {
      if (Math.max(a[0], b[0]) < box[0] || Math.min(a[0], b[0]) > box[2] || Math.max(a[1], b[1]) < box[1] || Math.min(a[1], b[1]) > box[3]) return true;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) { const t = hitAt(a, b, poly[j], poly[i]); if (t >= 0) { const d = t * gap(a, b); if (d > skin && gap(a, b) - d > 2) return false; } }
      const m = Math.min(0.9, (skin + 1) / (gap(a, b) || 1) + 0.1);
      return !inside([a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m], poly);
    };
    return walls.every(({ p, box }) => clear(p.world, box, skin)) && builds.every(({ poly, box }) => clear(poly, box, skin) || inside(a, poly));
  };
  // 한 자리에서 올라설 수 있는 길(가까운 것 셋). 곧게 가서 건물에 막히지 않는 곳만.
  function boards(p, radius = 220, most = 3, skin = 2) {
    const list = [];
    for (let e = 0; e < roads.edges.length; e += 2) {
      const i = roads.edges[e], j = roads.edges[e + 1], at = footOn(p, [roads.xs[i], roads.zs[i]], [roads.xs[j], roads.zs[j]]), d = gap(p, at);
      if (d <= radius) list.push({ i, j, at, d });
    }
    list.sort((a, b) => a.d - b.d);
    const out = [];
    for (const s of list.slice(0, 60)) { if (out.length >= most) break; if (!out.some((o) => gap(o.at, s.at) < 3) && (s.d < 1 || open(p, s.at, skin))) out.push(s); }
    return out;
  }
  // 방 둘레에서 떨어진 문(far)은 문 자리에서 찾고 넷까지 본다: 문 앞의 막힌 찻길만 잡으면 바로 옆 큰길을 두고 멀리 돈다
  for (const q of portals) if (!q.b) q.boards = q.far ? boards(q.to, 120, 4) : boards(q.at, 120, 2, surfaces.get(q.a).exact ? 14 : 2); // 배치도의 입구는 어림 윤곽보다 몇 미터 안쪽에 있다
  // 바깥으로도 다른 바닥으로도 나갈 수 없는 곳: 가장 가까운 길이나 같은 캠퍼스의 바닥으로 어림해 잇는다
  for (const s of own) {
    if (portals.some((q) => (q.a === s.id || q.b === s.id) && (q.b || q.boards?.length))) continue;
    const near = boardsOf(s.place.world);
    const sib = own.filter((o) => o !== s && o.place.c === s.place.c && !storeys(o.place, s.place)).map((o) => ({ o, ...nearest(s.place.world, o.place.world) })).sort((a, b) => a.d - b.d)[0];
    if (sib && (!near || sib.d < near.d)) link({ a: s.id, at: sib.p, b: sib.o.id, to: sib.q, k: 'door', known: false });
    else if (near) portals.push({ a: s.id, at: near.p, b: null, to: near.p, k: 'door', known: false, boards: [near] });
  }
  function nearest(a, b) { let best = null; for (const p of a) { const e = edgeOf(p, b); if (!best || e.d < best.d) best = { p, q: e.at, d: e.d }; } for (const q of b) { const e = edgeOf(q, a); if (e.d < best.d) best = { p: e.at, q, d: e.d }; } return best; }
  function boardsOf(poly) { let best = null; for (let i = 0; i < roads.xs.length; i += 1) { const n = [roads.xs[i], roads.zs[i]], e = edgeOf(n, poly); if (e.d < 250 && (!best || e.d < best.d) && roads.adj[i].length) best = { p: e.at, i, j: roads.adj[i][0], at: n, d: e.d }; } return best; }
  // ⑤ 위층 바닥에 바깥에서 바로 들어가는 문은 없다: 1층의 문으로 들어가 올라간다. 그 층의 에스컬레이터 · 승강기 자리를 알면 거기로, 문에서 거기까지는 모르는 사이로 둔다.
  for (const q of portals) {
    const s = !q.b && q.k === 'door' && surfaces.get(q.a);
    if (!s || !s.place) continue;
    const floor = Number(/(\d+)층/.exec(s.place.ko)?.[1] || 1), low = Math.min(...own.filter((o) => o.group === s.group).map((o) => o.lv));
    if (floor < 2 && s.lv - low < FLOOR_GAP) continue;
    const r = risers.filter((o) => o.k === s.place.k).sort((a, b) => gap(a.at, q.at) - gap(b.at, q.at) || (a.how === 'lift') - (b.how === 'lift'))[0];
    Object.assign(q, { at: r ? r.at : q.at, to: q.at, k: r ? r.how : 'step', up: true, sure: !!r });
  }
  setBoxes(boxes);
  // 그물 하나를 미리 짠다(first: 먼저 짤 장소 기호들). 짤 것이 없으면 false. 폰이 쉴 때 하나씩 불러 두면 길을 누를 때 기다리지 않는다.
  const warm = (first = []) => {
    const id = first.flatMap((k) => floorsOf.get(k) || []).find((q) => !surfaces.get(q).grid) || [...surfaces.values()].find((s) => !s.grid)?.id;
    if (id) gridOf(fill(surfaces.get(id)));
    return !!id;
  };
  return { L, places, surfaces, floorsOf, portals, roads, ways, setBoxes, fill, groundAt, boards, warm };
}

// 층을 모르는 자리(GPS)가 어느 바닥인가: 사람이 지도에서 고른 층 → 앞에 있던 층(was: 앞 곳이나 걷던 길의 바닥) → 가는 곳의 층 → 지도에 켜 있는 층 → 가장 낮은 층. 앞의 둘째 · 셋째는 같은 건물에 있을 때만 쓴다.
// 가는 곳의 층은 짐작이다(1층에 서서 2층으로 가려는 사람일 수 있다). 그래서 앞에 있던 층을 알면 그것이 먼저이고, 화면은 어느 층으로 보았는지 말한다.
// was: { surface(바닥 기호) } 또는 { floor } · { place }. picked · shown: (바닥) → 참/거짓. 돌려주는 것은 끝점에 더할 { floor } 또는 { place }. 건물 밖이면 null.
export function floorAt(world, at, to, { picked = () => false, shown = () => false, was = null } = {}) {
  const low = world.groundAt(at);
  const here = [...world.surfaces.values()].filter((s) => (s.place ? s.place.kind !== 'room' && s.place.kind !== 'out' && inside(at, s.place.world) : s.rings.some((r) => inside(at, r)) || (s.more || []).some((r) => inside(at, r))));
  if (!here.length) return null;
  // 층이 안 적힌 곳(번호 없는 세션)은 그 장소의 층이 하나일 때만 안다
  const of = (p) => { const list = world.floorsOf.get(p.place) || []; return world.surfaces.get(p.surface) || world.surfaces.get(`f:${p.floor}`) || (list.length === 1 ? world.surfaces.get(list[0]) : null); };
  const near = (p) => { const q = p && of(p); return q && here.some((o) => o.group === q.group) ? q : null; };
  const s = here.find(picked) || near(was) || near(to) || here.find(shown) || world.surfaces.get(low) || here[0];
  return s.floor ? { floor: s.floor.id } : { place: s.places[0] };
}

// ---- 길 찾기 ----
// 끝점 하나: { at: [x, z], place?(장소 기호), code?(부스 번호), floor?(배치도의 층), lost?(배치도에 없는 번호라 자리를 모른다) }
// 그 끝점이 선 바닥과, 걸음을 시작할 수 있는 칸들(부스면 그 둘레, 아니면 가장 가까운 칸)
function anchor(world, p, peer, near = false) {
  if (p.gate) return { out: true, at: p.at, boards: p.gate.boards, gate: p.gate };
  let id = p.floor && world.surfaces.has(`f:${p.floor}`) ? `f:${p.floor}` : null;
  if (!id && p.place) { const list = world.floorsOf.get(p.place) || []; id = list.find((k) => { const s = world.surfaces.get(k); return p.code && world.fill(s).blocks.some((b) => b.key === p.code); }) || list.find((k) => world.surfaces.get(k).rings.some((r) => inside(p.at, r))) || list[0] || null; }
  if (!p.code && !p.floor && peer?.floor && world.floorsOf.get(p.place)?.includes(`f:${peer.floor}`)) id = `f:${peer.floor}`; // 층을 안 적은 곳은 떠나는 곳과 같은 층으로 본다
  if (!id) id = world.groundAt(p.at);
  if (!id) return { out: true, at: p.at, boards: world.boards(p.at) };
  let s = world.fill(world.surfaces.get(id));
  // 떠나는 곳과 가는 곳이 같은 방 안이면 그 방은 막힌 것이 아니라 걷는 곳이다.
  // 다만 양쪽 어느 끝의 부스 칸은 방으로 풀지 않는다: GPS 점이 가려는 부스 칸 안이면 두 끝의 바닥이 달라져 문까지 나갔다 돌아왔다.
  if (near) s = within(s, s.blocks.filter((b) => b.key !== p.code && b.key !== peer.code && inside(p.at, b.poly) && inside(peer.at, b.poly)));
  const g = gridOf(s);
  // 끝점이 든 칸 가운데 가장 큰 것(방 안의 부스면 방): 그 둘레의 걸을 수 있는 칸이 모두 시작 · 끝이다
  const area = (poly) => { const b = bbox(poly); return (b[2] - b[0]) * (b[3] - b[1]); };
  const block = s.blocks.filter((b) => inside(p.at, b.poly) || (p.code && b.key === p.code)).sort((a, b) => area(b.poly) - area(a.poly))[0];
  const seeds = [];
  if (block?.soft) {
    const b = bbox(block.poly);
    for (let z = b[1]; z <= b[3]; z += g.cell) for (let x = b[0]; x <= b[2]; x += g.cell) { const c = g.cellOf(x, z); if (c >= 0 && g.label[c] > 0 && inside(g.at(c), block.poly)) seeds.push([c, 0]); }
  } else if (block) {
    const b = bbox(block.poly);
    for (const far of [2.3, 5]) {
      for (let z = b[1] - far; z <= b[3] + far; z += g.cell) for (let x = b[0] - far; x <= b[2] + far; x += g.cell) {
        const c = g.cellOf(x, z);
        if (c < 0 || !(g.label[c] > 0)) continue;
        const e = edgeOf(g.at(c), block.poly);
        if (e.d <= far && !g.clips(g.at(c), e.at) && !s.blocks.some((o) => o !== block && Math.abs(o.poly[0][0] - e.at[0]) < 60 && crosses(g.at(c), e.at, o.poly))) seeds.push([c, Math.round(e.d * 10)]);
      }
      if (seeds.length) break;
    }
  }
  // 둘레에 설 곳이 없으면(문을 모르는 방 안) 가장 가까운 통로까지만 잇는다
  const short = !!block && !seeds.length;
  if (!seeds.length) { const c = cellNear(g, p.at, 40); if (c >= 0) seeds.push([c, 0]); }
  return seeds.length ? { s, g, at: p.at, block, short, seeds, sure: !p.lost && (s.exact || (!!block?.official && !!s.sure)) } : { lost: s, at: p.at }; // 그 바닥에 설 곳이 없다: 건물 입구까지만 안내한다(partly)
}
function within(s, rooms) {
  if (!rooms.length) return s;
  const key = rooms.map((b) => b.key).join('|');
  s.inner ||= new Map();
  if (!s.inner.has(key)) s.inner.set(key, { ...s, blocks: s.blocks.filter((b) => !rooms.includes(b)), grid: null });
  return s.inner.get(key);
}
const crosses = (a, b, poly) => { for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) { const t = hitAt(a, b, poly[j], poly[i]); if (t > 0.001 && t < 0.999) return true; } return false; };
const cellAt = (g, p) => { p.cells ||= new Map(); if (!p.cells.has(g)) p.cells.set(g, cellNear(g, p.at, 30)); return p.cells.get(g); };

// from에서 to까지 걸어가는 길. 돌려주는 것: { legs, meters, rough(어림한 m), floors(층을 바꾼 수), doors, unknown(모르는 이음 수) } 또는 null(이을 수 없다).
//   leg: { kind: 'walk'(바닥 위) | 'road'(바깥 길) | 'rise'(오르내림) | 'door' | 'gap'(모르는 사이), pts, known, how?, ko?(닿는 층), surface? }
export function findWay(world, from, to) {
  const key = JSON.stringify([from, to].map((p) => [p.at.map(Math.round), p.place || '', p.code || '', p.floor || '', p.lost ? 1 : 0]));
  if (!world.ways.has(key)) { if (world.ways.size > 120) world.ways.clear(); world.ways.set(key, search(world, from, to) || partly(world, from, to)); }
  return world.ways.get(key);
}
// 어느 층으로 나가는 문 · 오르내리는 곳이 자료에 없을 때: 그 건물의 아는 입구까지만 길을 긋고, 입구와 그 자리 사이는 모르는 사이(gap)로 남긴다.
function partly(world, from, to) {
  const entry = (p, peer) => {
    const X = anchor(world, p, peer);
    if (X.out) return null;
    const group = (X.s || X.lost).group, near = world.L.list.filter((q) => world.floorsOf.get(q.k)?.some((id) => world.surfaces.get(id).group === group));
    const doors = world.portals.filter((q) => !q.b && q.boards?.length && (world.surfaces.get(q.a).group === group || near.some((o) => edgeOf(q.at, o.world).d < DOOR_NEAR)));
    return doors.sort((a, b) => gap(a.at, peer.at) + gap(a.at, p.at) - gap(b.at, peer.at) - gap(b.at, p.at))[0] || null;
  };
  const home = (p) => { const X = anchor(world, p); return (X.s || X.lost)?.group; };
  const same = !!home(from) && home(from) === home(to);
  const a = same ? null : entry(from, to), b = same ? null : entry(to, from);
  for (const [da, db] of [[null, b], [a, null], [a, b]]) {
    if (!da && !db) continue;
    const way = search(world, da ? { at: da.porch || da.to, gate: da } : from, db ? { at: db.porch || db.to, gate: db } : to);
    if (!way) continue;
    if (da) way.legs.unshift({ kind: 'gap', pts: [from.at, da.porch || da.to], known: false });
    if (db) way.legs.push({ kind: 'gap', pts: [db.porch || db.to, to.at], known: false });
    return finish(way.legs);
  }
  return finish([{ kind: 'gap', pts: [from.at, to.at], known: false }]);
}
function search(world, from, to) {
  const near = gap(from.at, to.at) < 80;
  const A = anchor(world, from, to, near), B = anchor(world, to, from, near);
  if (A.lost || B.lost) return null;
  const ends = []; // 문마다 두 쪽: { p(문), at, s(바닥 | null) }
  for (const p of world.portals) { ends.push({ p, at: p.at, s: p.a }, { p, at: p.to, s: p.b }); }
  const gateOf = (X) => (X.gate ? world.roads.xs.length + 2 * world.portals.indexOf(X.gate) + 1 : -1); // 입구에서 떠나거나 입구까지 갈 때는 그 문의 바깥쪽이 끝이다
  const mine = new Map();
  ends.forEach((e, i) => { if (e.s) { if (!mine.has(e.s)) mine.set(e.s, []); mine.get(e.s).push(i); } });
  const cellsOf = (X) => new Map((mine.get(X.s.id) || []).map((i) => [i, cellAt(X.g, ends[i])]));
  // 같은 바닥이면 그 바닥에서 바로
  if (A.s && A.s === B.s) {
    const goal = new Map(B.seeds), f = flood(A.g, A.seeds, null);
    const c = [...goal].filter(([q]) => f.dist[q] >= 0).sort((p, q) => f.dist[p[0]] + p[1] - f.dist[q[0]] - q[1])[0];
    if (c) return finish([walkLeg(A, f, c[0], A, B)]);
  }
  const side = (X) => { if (!X.s) return null; const cells = cellsOf(X), f = flood(X.g, X.seeds, new Set([...cells.values()].filter((c) => c >= 0))); return { f, cells }; };
  const fa = side(A), fb = side(B);
  const R = world.roads, n = R.xs.length, S = n + ends.length, T = S + 1;
  const banned = new Set();
  for (let round = 0; round < 10; round += 1) {
    const dist = new Float64Array(T + 1).fill(Infinity), prev = new Array(T + 1).fill(null), done = new Uint8Array(T + 1), heap = [];
    const push = (d, v) => { heap.push([d, v]); let i = heap.length - 1; while (i) { const q = (i - 1) >> 1; if (heap[q][0] <= heap[i][0]) break; [heap[q], heap[i]] = [heap[i], heap[q]]; i = q; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { let m = i; for (const c of [2 * i + 1, 2 * i + 2]) if (c < heap.length && heap[c][0] < heap[m][0]) m = c; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    const go = (u, v, d, how) => { if (dist[u] + d < dist[v]) { dist[v] = dist[u] + d; prev[v] = { u, ...how }; push(dist[v], v); } };
    const exits = new Map(); // 길의 꼭짓점 → 거기서 들어갈 수 있는 문 · 끝
    const exit = (v, at, list) => { for (const s of list || []) for (const i of [s.i, s.j]) { if (!exits.has(i)) exits.set(i, []); exits.get(i).push({ v, d: s.d * 1.6 + gap(s.at, [R.xs[i], R.zs[i]]), via: [s.at, at], hop: [s.at, at] }); } };
    ends.forEach((e, i) => { if (!e.s) exit(n + i, e.at, e.p.boards); });
    if (B.out) exit(T, B.at, B.boards);
    const board = (u, at, list) => { for (const s of list || []) for (const i of [s.i, s.j]) go(u, i, s.d * 1.6 + gap(s.at, [R.xs[i], R.zs[i]]), { kind: 'road', via: [at, s.at], hop: [at, s.at] }); };
    dist[S] = 0; push(0, S);
    while (heap.length) {
      const [d, u] = pop();
      if (done[u] || d > dist[u]) continue;
      done[u] = 1;
      if (u === T) break;
      if (u === S) {
        if (A.gate) go(S, gateOf(A), 0, { kind: 'road', via: [] });
        if (A.out) { board(S, A.at, A.boards); if (B.out && gap(A.at, B.at) < 60) go(S, T, gap(A.at, B.at) * 1.6, { kind: 'road', via: [], hop: [A.at, B.at] }); } else for (const [i, c] of fa.cells) if (c >= 0 && fa.f.dist[c] >= 0) go(S, n + i, fa.f.dist[c] / 10, { kind: 'first', end: i });
      } else if (u < n) {
        const adj = R.adj[u];
        for (let k = 0; k < adj.length; k += 2) go(u, adj[k], adj[k + 1], { kind: 'road', via: [] });
        for (const x of exits.get(u) || []) go(u, x.v, x.d, { kind: 'road', via: x.via, hop: x.hop });
      } else {
        const i = u - n, e = ends[i], o = i ^ 1;
        if (!banned.has(`p${i >> 1}`)) go(u, n + o, COST[e.p.k] + (e.p.known || e.p.seen || e.p.porch ? 0 : COST.rough), { kind: 'portal', end: i });
        if (u === gateOf(B)) go(u, T, 0, { kind: 'road', via: [] });
        if (!e.s) board(u, e.at, e.p.boards);
        else {
          if (B.s && e.s === B.s.id) { const c = fb.cells.get(i); if (c >= 0 && fb.f.dist[c] >= 0) go(u, T, fb.f.dist[c] / 10, { kind: 'last', end: i }); }
          const g = world.surfaces.get(e.s).grid, from = g ? cellAt(g, e) : -1;
          for (const j of mine.get(e.s)) if (j !== i && (!g || (from >= 0 && cellAt(g, ends[j]) >= 0 && g.label[from] === g.label[cellAt(g, ends[j])])) && !banned.has(`${Math.min(i, j)}-${Math.max(i, j)}`)) go(u, n + j, gap(e.at, ends[j].at) * CROWD, { kind: 'cross', end: i, next: j });
        }
      }
    }
    if (!Number.isFinite(dist[T])) return null;
    const chain = [];
    for (let v = T; prev[v]; v = prev[v].u) chain.push({ ...prev[v], v });
    chain.reverse();
    const legs = [];
    let bad = null, road = null;
    const spot = (v) => (v < n ? [R.xs[v], R.zs[v]] : v === S ? A.at : v === T ? B.at : ends[v - n].at);
    for (const c of chain) {
      if (c.kind === 'road') {
        const pts = [spot(c.u), ...c.via, spot(c.v)];
        for (let i = 0; i + 1 < pts.length; i += 1) {
          const known = !(c.hop && gap(...c.hop) > HOP && pts[i] === c.hop[0] && pts[i + 1] === c.hop[1]);
          if (!road || (road.known !== known && gap(pts[i], pts[i + 1]) > 0.05)) { road = { kind: 'road', pts: [pts[i]], known }; legs.push(road); }
          road.pts.push(pts[i + 1]);
        }
        continue;
      }
      road = null;
      if (c.kind === 'first') legs.push(walkLeg(A, fa.f, fa.cells.get(c.end), A, null, ends[c.end]));
      else if (c.kind === 'last') legs.push(walkLeg(B, fb.f, fb.cells.get(c.end), null, B, ends[c.end]));
      else if (c.kind === 'cross') {
        const s = world.fill(world.surfaces.get(ends[c.end].s)), g = gridOf(s), a = cellAt(g, ends[c.end]), b = cellAt(g, ends[c.next]);
        const f = a >= 0 && b >= 0 ? flood(g, [[a, 0]], new Set([b])) : null;
        if (!f || f.dist[b] < 0) { bad = `${Math.min(c.end, c.next)}-${Math.max(c.end, c.next)}`; break; }
        const on = (i) => (ends[i].p.k === 'door' ? [ends[i].at] : []);
        legs.push({ kind: 'walk', pts: [...on(c.end), ...trace(f, b).reverse(), ...on(c.next)], known: s.exact || !!s.sure, surface: s.id, ko: s.ko });
      } else {
        const e = ends[c.end], o = ends[c.end ^ 1], s = world.surfaces.get(o.s), rise = e.p.k !== 'door';
        if (e.p.up) {
          const into = !e.s, lift = { kind: 'rise', how: e.p.k, pts: [into ? o.at : e.at], known: e.p.sure, ko: into ? s.ko : '1층', into: o.s, from: e.s, up: into ? 1 : -1 };
          const gate = { kind: 'door', how: 'door', pts: [into ? e.at : o.at], known: e.p.known, ko: '', into: into ? o.s : null, from: into ? null : e.s, up: 0, porch: e.p.porch }, lost = { kind: 'gap', pts: [e.at, o.at], known: false };
          legs.push(...(into ? [gate, lost, lift] : [lift, lost, gate]));
        } else legs.push({ kind: rise ? 'rise' : 'door', how: e.p.k, pts: [e.at, o.at], known: e.p.known, seam: !!e.p.seam, porch: e.p.porch, ko: s?.ko || '', into: o.s, from: e.s, up: s && e.s ? Math.sign(s.lv - world.surfaces.get(e.s).lv) : 0 });
      }
    }
    if (!bad) return finish(legs, [A, B].map((X) => !!X.gate && !X.gate.known));
    banned.add(bad);
  }
  return null;
}
// 바닥 위의 한 토막. f는 X(시작 쪽이나 끝 쪽)의 부스에서 퍼진 물결, c는 닿은 칸.
function walkLeg(X, f, c, A, B, end) {
  const pts = trace(f, c); // c → X
  const stub = (Y, at) => (Y.short || Y.block?.soft || (!Y.block && X.g.clips(at, Y.at)) ? at : Y.block ? edgeOf(at, Y.block.poly).at : Y.at);
  let out;
  if (A === X) { out = pts.reverse(); out.unshift(stub(A, out[0])); if (B) out.push(stub(B, out[out.length - 1])); else if (end.p.k === 'door') out.push(end.at); } else { out = pts; if (end.p.k === 'door') out.unshift(end.at); out.push(stub(B, out[out.length - 1])); }
  return { kind: 'walk', pts: out, known: X.sure && (!B || B.sure), surface: X.s.id, ko: X.s.ko, short: !!B?.short };
}
// shy: 두 끝이 짐작 문인가(입구에서 떠나거나 입구까지만 가는 길)
function finish(legs, shy = []) {
  const list = [];
  for (const l of legs) {
    l.pts = l.pts.filter((p, i) => !i || gap(p, l.pts[i - 1]) > 0.05);
    // 문에서 두 자리가 떨어져 있으면(어림한 이음) 그 사이는 모르는 사이다
    if (l.kind === 'door') { if (l.pts.length > 1 && gap(l.pts[0], l.pts[1]) > 3) { l.kind = 'gap'; l.known = false; } } else if (l.kind !== 'rise' && l.pts.length < 2) continue;
    list.push(l);
  }
  nearGuess(list, shy);
  const walk = list.filter((l) => l.kind === 'walk' || l.kind === 'road' || l.kind === 'gap');
  const meters = walk.reduce((s, l) => s + metersOf(l.pts), 0);
  return { legs: list, meters, rough: walk.filter((l) => !l.known).reduce((s, l) => s + metersOf(l.pts), 0), floors: list.filter((l) => l.kind === 'rise').length, doors: list.filter((l) => l.kind === 'door').length, unknown: list.filter((l) => !l.known && l.kind !== 'walk').length };
}

// 짐작 문에 닿는 줄은 점선이다: 안쪽은 그 토막 모두, 바깥 길은 문에서 NEAR_GUESS까지.
function nearGuess(list, [head, tail]) {
  const soft = (i, fromStart) => {
    const l = list[i];
    if (!l?.known || (l.kind !== 'walk' && l.kind !== 'road')) return;
    if (l.kind === 'walk' || metersOf(l.pts) < 2 * NEAR_GUESS) { l.known = false; return; }
    const pts = fromStart ? l.pts : [...l.pts].reverse();
    let i0 = 0, m = NEAR_GUESS;
    while (m > gap(pts[i0], pts[i0 + 1])) { m -= gap(pts[i0], pts[i0 + 1]); i0 += 1; }
    const a = pts[i0], b = pts[i0 + 1], t = m / gap(a, b), cut = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
    const near = [...pts.slice(0, i0 + 1), cut], far = [cut, ...pts.slice(i0 + 1)];
    if (fromStart) list.splice(i, 1, { ...l, pts: near, known: false }, { ...l, pts: far }); else list.splice(i, 1, { ...l, pts: far.reverse() }, { ...l, pts: near.reverse(), known: false });
  };
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const d = list[i];
    if (d.kind !== 'door' || d.known) continue;
    if (!d.porch || !viaPorch(list, i, d)) { soft(i + 1, true); soft(i - 1, false); } else { const at = list.indexOf(d); soft(d.into ? at + 1 : at - 1, !!d.into); }
  }
  if (tail) soft(list.length - 1, false);
  if (head) soft(0, true);
}

// 적힌 문(porch)을 지나 온 길이면 문은 거기에 서고, 거기서 둘레(d)까지는 로비를 지나는 점선이다.
function viaPorch(list, at, d) {
  const dir = d.into ? -1 : 1; // 바깥 길은 들어갈 때 앞, 나올 때 뒤에 있다
  for (let i = at + dir; list[i]?.kind === 'road'; i += dir) {
    const l = list[i];
    for (let j = 0; j + 1 < l.pts.length; j += 1) {
      const foot = footOn(d.porch, l.pts[j], l.pts[j + 1]);
      if (gap(foot, d.porch) > 1.5) continue;
      const one = [...l.pts.slice(0, j + 1), foot], two = [foot, ...l.pts.slice(j + 1)], gate = { ...d, pts: [foot], known: true, porch: null };
      const keep = (pts, known) => (metersOf(pts) > 0.05 ? [{ ...l, pts, known: known && l.known }] : []);
      const lo = Math.min(at, i), hi = Math.max(at, i);
      for (let k = lo + 1; k < hi; k += 1) list[k].known = false;
      d.lobby = true;
      list.splice(i, 1, ...keep(one, dir < 0), gate, ...keep(two, dir > 0));
      return true;
    }
  }
  return false;
}

// 내 자리를 모를 때 떠나는 곳: 그 장소(또는 그 건물)의 입구. 아는 문이 먼저, 그 가운데 가는 곳에 가까운 문. 없으면 null.
export function entranceOf(world, to) {
  const id = to.floor && world.surfaces.has(`f:${to.floor}`) ? `f:${to.floor}` : to.place ? world.floorsOf.get(to.place)?.[0] : world.groundAt(to.at);
  if (!id) return null;
  const group = world.surfaces.get(id).group;
  const doors = world.portals.filter((q) => !q.b && q.boards?.length && (q.a === id || world.surfaces.get(q.a).group === group));
  const q = doors.sort((a, b) => (b.a === id) - (a.a === id) || b.known - a.known || gap(a.at, to.at) - gap(b.at, to.at))[0];
  return q ? { at: q.porch || q.to, gate: q } : null;
}

// 모서리를 둥글게(2D · 3D가 같은 점을 그린다). 부스 모서리를 스치지 않게 조금만 깎는다: r는 깎기 시작하는 거리(m).
export function roundWay(pts, r = 2.4) {
  if (pts.length < 3) return pts;
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i += 1) {
    const a = pts[i - 1], b = pts[i], c = pts[i + 1], ab = gap(a, b), bc = gap(b, c), d = Math.min(r, ab / 2, bc / 2);
    if (d < 0.4) { out.push(b); continue; }
    const p = [b[0] + ((a[0] - b[0]) * d) / ab, b[1] + ((a[1] - b[1]) * d) / ab], q = [b[0] + ((c[0] - b[0]) * d) / bc, b[1] + ((c[1] - b[1]) * d) / bc];
    for (const t of [0, 0.25, 0.5, 0.75, 1]) out.push([(1 - t) ** 2 * p[0] + 2 * t * (1 - t) * b[0] + t * t * q[0], (1 - t) ** 2 * p[1] + 2 * t * (1 - t) * b[1] + t * t * q[1]]);
  }
  out.push(pts[pts.length - 1]);
  return out;
}
