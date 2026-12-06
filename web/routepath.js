// 지도의 길을 실제 길 위로 잇는다(R77, 2026-12-06 이재엽 "길이 이상하게 찍혀서 불편해").
// 받아 둔 오픈스트리트맵 길(data/osm-map.json의 roads)과 실내 통로(corridors)로 그물을 만들고, 두 점 사이의 가장 짧은 길을 찾는다.
// 여기에는 셈만 있다(그리지 않는다). 2D(views/map.js)와 3D(map3d.js)가 같은 결과를 그린다.
//
// 길 자료는 "차가 다니는 길과 걷는 길"의 가운데 줄이다. 홀 안의 통로는 거의 없다. 그래서 돌려주는 길은 세 토막이다:
//   lead  시작점 → 길에 올라서는 점   (길 자료 밖, 짐작)
//   road  길을 따라가는 토막           (실제 길 자료)
//   tail  길에서 내려서는 점 → 끝점   (길 자료 밖, 짐작)
// 짐작인 토막은 그리는 쪽이 점선으로 그린다.

const JOIN = 2.5;      // 이 거리(m) 안의 꼭짓점은 같은 점으로 본다
const OFF_COST = 1.6;  // 길 밖을 걷는 거리는 이만큼 비싸게 센다(길에서 가까운 곳에 올라서게)

const hyp = (ax, az, bx, bz) => Math.hypot(bx - ax, bz - az);

// 점 p를 선분 a-b에 내린 자리와 그 비율(0 ~ 1)
function foot(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const len2 = dx * dx + dz * dz;
  const t = len2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / len2)) : 0;
  return [ax + t * dx, az + t * dz, t];
}

// 두 선분이 만나는 자리의 비율 [t, u]. 안 만나면 null.
function cross(a, b) {
  const d1x = a[2] - a[0], d1z = a[3] - a[1], d2x = b[2] - b[0], d2z = b[3] - b[1];
  const den = d1x * d2z - d1z * d2x;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((b[0] - a[0]) * d2z - (b[1] - a[1]) * d2x) / den;
  const u = ((b[0] - a[0]) * d1z - (b[1] - a[1]) * d1x) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [t, u] : null;
}

// 길 그물: 꼭짓점(xs · zs)과 이웃(adj[i] = [j, 거리, …]), 선분(edges = [i, j, …]).
// 길이 꼭짓점을 나누지 않고 엇갈리는 곳(자료를 줄이면서 만나는 점이 빠진 곳)은 만나는 자리에서 잘라 잇는다.
export function roadGraph(osm) {
  const lines = [...(osm?.roads || []).map((r) => r[2]), ...(osm?.corridors || []).map((c) => c[1])].filter((f) => Array.isArray(f) && f.length >= 4);
  const segs = [];
  for (const f of lines) for (let i = 0; i + 3 < f.length; i += 2) if (f[i] !== f[i + 2] || f[i + 1] !== f[i + 3]) segs.push([f[i], f[i + 1], f[i + 2], f[i + 3]]);
  // 선분마다 자를 자리(비율)
  const cuts = segs.map(() => [0, 1]);
  const box = segs.map((s) => [Math.min(s[0], s[2]) - JOIN, Math.min(s[1], s[3]) - JOIN, Math.max(s[0], s[2]) + JOIN, Math.max(s[1], s[3]) + JOIN]);
  for (let i = 0; i < segs.length; i += 1) {
    for (let j = i + 1; j < segs.length; j += 1) {
      if (box[i][2] < box[j][0] || box[j][2] < box[i][0] || box[i][3] < box[j][1] || box[j][3] < box[i][1]) continue;
      const hit = cross(segs[i], segs[j]);
      if (hit) { cuts[i].push(hit[0]); cuts[j].push(hit[1]); continue; }
      // 끝점이 다른 선분에 닿을락 말락 한 곳(세 갈래 길)
      for (const [a, b] of [[i, j], [j, i]]) {
        for (const e of [0, 2]) {
          const f = foot(segs[a][e], segs[a][e + 1], ...segs[b]);
          if (hyp(segs[a][e], segs[a][e + 1], f[0], f[1]) <= JOIN) cuts[b].push(f[2]);
        }
      }
    }
  }
  // 꼭짓점: 가까운 것끼리 하나로(칸 나눠 찾기)
  const xs = [], zs = [], cell = new Map();
  const key = (cx, cz) => cx * 100003 + cz;
  const nodeAt = (x, z) => {
    const cx = Math.floor(x / JOIN), cz = Math.floor(z / JOIN);
    for (let dx = -1; dx <= 1; dx += 1) for (let dz = -1; dz <= 1; dz += 1) {
      for (const n of cell.get(key(cx + dx, cz + dz)) || []) if (hyp(xs[n], zs[n], x, z) <= JOIN) return n;
    }
    const n = xs.length;
    xs.push(x); zs.push(z);
    const k = key(cx, cz);
    if (!cell.has(k)) cell.set(k, []);
    cell.get(k).push(n);
    return n;
  };
  const adj = [], edges = [];
  const seen = new Set();
  segs.forEach((s, i) => {
    const ts = [...new Set(cuts[i])].sort((a, b) => a - b);
    let prev = -1;
    for (const t of ts) {
      const n = nodeAt(s[0] + t * (s[2] - s[0]), s[1] + t * (s[3] - s[1]));
      if (prev >= 0 && prev !== n) {
        const k = prev < n ? prev * 1e6 + n : n * 1e6 + prev;
        if (!seen.has(k)) {
          seen.add(k);
          const d = hyp(xs[prev], zs[prev], xs[n], zs[n]);
          (adj[prev] ||= []).push(n, d);
          (adj[n] ||= []).push(prev, d);
          edges.push(prev, n);
        }
      }
      prev = n;
    }
  });
  for (let i = 0; i < xs.length; i += 1) adj[i] ||= [];
  return { xs, zs, adj, edges };
}

// 한 점에서 길에 올라설 수 있는 자리들: 반지름 안의 선분마다 가장 가까운 자리.
function snaps(g, p, radius) {
  const out = [];
  for (let e = 0; e < g.edges.length; e += 2) {
    const i = g.edges[e], j = g.edges[e + 1];
    const f = foot(p[0], p[1], g.xs[i], g.zs[i], g.xs[j], g.zs[j]);
    const off = hyp(p[0], p[1], f[0], f[1]);
    if (off <= radius) out.push({ i, j, x: f[0], z: f[1], off });
  }
  return out;
}

// a에서 b까지 길을 따라가는 가장 짧은 길.
// 돌려주는 것: { lead, road, tail, meters, roadMeters } (점은 [x, z]) 또는 null(길을 못 찾았거나 너무 돌아간다).
//   radius 길에 올라서려고 길 밖을 걸을 수 있는 거리(m)
//   detour 곧은 거리의 몇 배까지 돌아가도 되는가
export function roadPath(g, a, b, { radius = 260, detour = 2.4, slack = 160 } = {}) {
  if (!g?.edges?.length || !a || !b) return null;
  const from = snaps(g, a, radius), to = snaps(g, b, radius);
  if (!from.length || !to.length) return null;
  const n = g.xs.length;
  const dist = new Float64Array(n).fill(Infinity);
  const prev = new Int32Array(n).fill(-1);
  const via = new Array(n).fill(null); // 시작에서 바로 올라선 꼭짓점이면 그 올라선 자리
  for (const s of from) {
    for (const k of [s.i, s.j]) {
      const d = s.off * OFF_COST + hyp(s.x, s.z, g.xs[k], g.zs[k]);
      if (d < dist[k]) { dist[k] = d; via[k] = s; prev[k] = -1; }
    }
  }
  // 다익스트라(꼭짓점이 천 개 남짓이라 줄 세우기 없이 훑는다)
  const done = new Uint8Array(n);
  for (;;) {
    let u = -1, best = Infinity;
    for (let i = 0; i < n; i += 1) if (!done[i] && dist[i] < best) { best = dist[i]; u = i; }
    if (u < 0) break;
    done[u] = 1;
    const list = g.adj[u];
    for (let k = 0; k < list.length; k += 2) {
      const v = list[k], d = best + list[k + 1];
      if (d < dist[v]) { dist[v] = d; prev[v] = u; via[v] = null; }
    }
  }
  // 내려설 자리: 길을 걸은 거리 + 길 밖 거리(비싸게)가 가장 작은 곳
  let end = null;
  for (const s of to) {
    for (const k of [s.i, s.j]) {
      const d = dist[k] + hyp(s.x, s.z, g.xs[k], g.zs[k]) + s.off * OFF_COST;
      if (d < (end?.cost ?? Infinity)) end = { cost: d, node: k, snap: s };
    }
  }
  // 같은 선분 위에서 올라섰다 내려서는 길(꼭짓점을 지나지 않는다)
  for (const s of from) {
    for (const t of to) {
      if (!((s.i === t.i && s.j === t.j) || (s.i === t.j && s.j === t.i))) continue;
      const d = s.off * OFF_COST + hyp(s.x, s.z, t.x, t.z) + t.off * OFF_COST;
      if (d < (end?.cost ?? Infinity)) end = { cost: d, node: -1, snap: t, start: s };
    }
  }
  if (!end || !Number.isFinite(end.cost)) return null;
  const road = [];
  let start = end.start || null;
  if (end.node >= 0) {
    let u = end.node;
    for (let guard = 0; u >= 0 && guard <= n; guard += 1) {
      road.push([g.xs[u], g.zs[u]]);
      if (prev[u] < 0) { start = via[u]; break; }
      u = prev[u];
    }
    road.reverse();
  }
  if (!start) return null;
  road.unshift([start.x, start.z]);
  road.push([end.snap.x, end.snap.z]);
  // 같은 점이 겹치면 하나로
  const tidy = road.filter((p, i) => !i || hyp(p[0], p[1], road[i - 1][0], road[i - 1][1]) > 0.5);
  if (tidy.length < 2) return null;
  let roadMeters = 0;
  for (let i = 1; i < tidy.length; i += 1) roadMeters += hyp(tidy[i - 1][0], tidy[i - 1][1], tidy[i][0], tidy[i][1]);
  const meters = start.off + roadMeters + end.snap.off;
  const straight = hyp(a[0], a[1], b[0], b[1]);
  // 길을 거의 안 타거나(길 밖이 더 길다) 너무 돌아가면 길을 따라가는 뜻이 없다.
  if (roadMeters < start.off + end.snap.off || meters > straight * detour + slack) return null;
  return { lead: [[a[0], a[1]], tidy[0]], road: tidy, tail: [tidy[tidy.length - 1], [b[0], b[1]]], meters, roadMeters };
}

// 길의 굵기(화면 px): 멀리 보면 가늘고 가까이 보면 조금 굵다. unit은 화면 1px이 몇 m인가.
//   멀리(1px = 6m 넘게, 캠퍼스 전체) 2px → 가까이(1px = 0.5m 아래, 부스 단계) 4.5px
// 흰 테는 양쪽 1px씩(굵기 + 2). 2D와 3D가 같이 쓴다.
export const ROUTE_MIN = 2;
export const ROUTE_MAX = 4.5;
export const ROUTE_CASE = 2;
export function routeWidth(unit) {
  if (!Number.isFinite(unit) || unit <= 0) return ROUTE_MAX;
  const t = (Math.log(6) - Math.log(unit)) / (Math.log(6) - Math.log(0.5));
  // 0.25px 걸음으로 끊는다: 손가락으로 확대하는 동안 프레임마다 굵기를 다시 적지 않게(눈에는 같다).
  return Math.round((ROUTE_MIN + (ROUTE_MAX - ROUTE_MIN) * Math.max(0, Math.min(1, t))) * 4) / 4;
}
