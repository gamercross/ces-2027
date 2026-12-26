// 3D 지도: 지도 화면이 열릴 때 불러온다(첫 화면에는 싣지 않는다). 바깥 3D 엔진 없이 캔버스에 직접 그린다.
// 꼴은 길 지도다(R82): 밝은 땅 · 테를 두른 흰 길(큰길은 옅은 노랑)과 길 이름 · 옅은 회색 건물 · CES 장소만 옅은 남색. 멀리 볼 때는 높이를 조금 키워 건물이 서 보이게 한다.
// 장소를 실제 윤곽으로 세우고(홀은 낮게, 호텔은 높게), 2D와 같은 손짓으로 움직인다(한 손가락 = 옮기기, 두 손가락 = 벌리기 · 돌리기 · 기울이기. web/mapfeel.js). 둘레의 건물 · 길 · 모노레일 · 정거장 · 출입구는 오픈스트리트맵 손질본(data/osm-map.json)이다.
// 건물 높이: 높이를 아는 건물은 그 높이, 층 수만 알면 층 수 × 3.5m, 모르면 낮은 기본 높이(어림). 먼 건물 · 돌리는 동안은 지붕만 그린다(그리는 수를 줄여 폰이 덜 뜨겁게).
// 홀을 가까이 보거나 고르면 그 홀의 지붕을 벗기고 안의 부스 칸(web/boothgrid.js, 2D와 같은 자리 · 크기)을 낮은 상자로 세운다. 자리는 대략이다.
// 2D와 같은 것을 같은 차례로 그린다: 그 날 차례 선 · 갈 곳 번호 · 길 안내 선 · 내 자리(views/map.js가 `set`으로 넘긴다).
// 글자는 2D 규칙대로 놓되 14px 아래로 줄이지 않는다(R82): 겹치면 숨기고, 다음에 갈 곳 → 갈 곳 → 홀 차례로 남긴다. 돌려도 글자는 화면을 향한다.
// 누르면 손가락 아래에 있는 것이 열린다: 갈 곳 번호 · 부스 점 → 회사, 홀 → 홀, (멀리 볼 때만) 캠퍼스 바닥 → 캠퍼스. 애매하면 아무것도 열지 않는다.

import { T, DAY_COLORS, rgbOf, withAlpha } from './tokens.js';
import { onlyFloor, otherFloors, roomPoly, towerClear } from './floors.js';
import { MIN_FONT, clip, layoutLabels, levelOf, nearPlaces, zoneBands } from './mapmath.js';
import { routeWidth } from './routepath.js';
import { shortName } from './hallgroups.js';
import { attachFeel } from './mapfeel.js';
import { paintLeader, paintMark, placeMarks, rideLabel } from './planmarks.js';
import { partDash, partWidth, partsOf, wayNames } from './ways.js';

const FILL = { hall: rgbOf(T.m3Hall), room: rgbOf(T.m3Room), out: rgbOf(T.m3Out), hotel: rgbOf(T.m3Hotel) };
// 3D 글자의 가장 작은 크기(px). 2D의 13px보다 한 단계 크다(R82).
export const LABEL_MIN = 14;
// 멀리 볼 때 높이를 키우는 셈: 화면 짧은 변에 드는 미터(span)가 600을 넘으면 낮은 쪽 40m만 최대 2.5배까지 키운다(탑은 그만큼만 더 높아진다). 가까이(홀 안)에서는 실제 높이다.
export const liftOf = (span) => Math.min(1.5, Math.max(0, (span - 600) / 900));
// 멀리 볼 때(1m가 이 px보다 작을 때)는 큰 이름만 놓는다: 캠퍼스 이름 · 가장 큰 길 이름 · 고른 곳 · 갈 곳. 홀 · 호텔 이름은 가까이 가면 나온다(폰 폭에서 이름이 서로 붙어 보이지 않게).
export const FAR_K = 0.15;
// 이름 둘레에 비워 두는 칸(px): 멀리 10 · 캠퍼스 단계 6 · 가까이 3.
export const FAR_PAD = 10, CAMPUS_PAD = 6;
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
// 옅은 글자(길 · 역 · 구역 이름)의 색: 글자색과 둘째 글자색의 가운데. 둘째 글자색 그대로는 홀 색 위에서 대비가 4.5:1에 못 미친다.
export const SOFT_INK = `rgb(${mix(rgbOf(T.ink2), rgbOf(T.ink), 0.5).map(Math.round).join(',')})`;
const DAY = DAY_COLORS;
const FONT = 'system-ui, -apple-system, "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif';
const shade = ([r, g, b], k) => `rgb(${Math.round(r * k)},${Math.round(g * k)},${Math.round(b * k)})`;
// 손가락 크기: 점 가운데에서 이만큼 안이면 그 점을 누른 것으로 본다. 둘이 이만큼도 차이 나지 않으면 애매하다.
const REACH = 16;
const PIN_REACH = 11; // 번호 원의 테두리 밖으로 이만큼까지(원 반지름 11과 더해 누르는 칸이 44px)
const TIE = 3;
const EDGE = 10;

// 장소 하나의 바닥 높이와 꼭대기 높이. 공개 자료(오픈스트리트맵 높이 · 층 수)로 확인된 높이가 있으면 그 값을 쓰고, 없으면 어림(홀 16m · 회의실 8m).
// 넓은 건물(바닥 12,000㎡ 넘음)은 60m까지만 세운다(R82): 윤곽이 건물 전체(낮은 단까지)라, 탑의 높이로 통째 세우면 둘레를 다 가리는 덩어리가 된다. 탑만 따로 세울 자료는 없다.
export const WIDE_AREA = 12000, WIDE_MAX = 60;
export const capHeight = (h, area) => (area > WIDE_AREA ? Math.min(h, WIDE_MAX) : h);
function heights(p) {
  if (p.kind === 'hotel') return [0, capHeight(p.height || 40, Math.abs(signedArea(p.world || [])))];
  if (p.kind === 'room') return [p.floorY || 0, (p.floorY || 0) + (p.height || 8)];
  if (p.kind === 'hall') return [p.floorY || 0, (p.floorY || 0) + (p.height || 16)];
  return [0, p.height || 2];
}
// 오픈스트리트맵 건물의 높이(미터): 아는 높이 → 층 수 × 3.5 → 어림(넓으면 12m, 작으면 7m).
export function osmHeight(h, levels, area) {
  if (Number.isFinite(h) && h > 0) return h;
  if (Number.isFinite(levels) && levels > 0) return levels * 3.5;
  return area > 6000 ? 12 : 7;
}
// 부스 칸 상자의 높이(미터)와 실내 벽 높이(미터).
export const BOOTH_H = 3;
export const WALL_H = 2.6;
// 카메라의 한계: 화면 짧은 변에 드는 미터(span), 기울기(0 = 위에서 본 모습 ~ 60도), 처음 3D로 들어올 때의 기울기.
const SPAN_MIN = 150, SPAN_MAX = 7000;
export const TILT_MAX = Math.PI / 3;
// 처음 기울기는 42도다(R82: 비스듬히 내려다본 판이 먼저 보이게. 전에는 약 36도였다). 손으로 더 눕힐 몫(60도까지 18도)은 남긴다.
export const TILT_HOME = (42 * Math.PI) / 180;
// 길 · 모노레일: 등급별 너비(미터)와 모노레일이 뜬 높이.
const ROAD_W = [0, 18, 13, 9, 6, 3];
const RAIL_Y = 9;
const PILLAR_M = 60;  // 모노레일 기둥 사이(그림이다. 실제 기둥 자리가 아니다)
const DIG = 14;       // 루프의 굴을 그리는 깊이(m). 멀리 볼 때는 화면에서 DIG_PX만큼은 내려가 보이게 더 깊이 둔다(실제 깊이가 아니다)
const DIG_PX = 11;
const pairs = (f) => { const o = []; for (let i = 0; i + 1 < f.length; i += 2) o.push([f[i], f[i + 1]]); return o; };
const signedArea = (poly) => poly.reduce((a, p, i) => { const q = poly[(i + 1) % poly.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;

// 갈 곳 번호 원이 서로 덮지 않게 위로(안 되면 옆으로) 비킨다. 원의 아랫점(꽂힌 자리)은 그대로 두고 줄기만 길어진다.
// heads: [{ sx, ty, r }] (뒤 → 앞 차례). minY를 주면 그보다 위로 밀려 글자 놓을 자리가 사라지지 않게 옆 자리를 먼저 쓴다.
export function spreadHeads(heads, gap = 4, minY = -Infinity) {
  const placed = [];
  return heads.map((h) => {
    const tries = [[0, 0]];
    for (let k = 1; k <= 4; k += 1) tries.push([0, -k], [k * 0.9, -k * 0.5], [-k * 0.9, -k * 0.5], [k * 1.05, 0], [-k * 1.05, 0], [k * 0.9, k * 0.4], [-k * 0.9, k * 0.4]);
    let fallback = null;
    for (const [ox, oy] of tries) {
      const x = h.sx + ox * (2 * h.r + gap), y = h.ty + oy * (2 * h.r + gap);
      if (placed.every((p) => Math.hypot(p.x - x, p.y - y) >= p.r + h.r + gap)) {
        if (y >= minY) { placed.push({ x, y, r: h.r }); return { sx: x, ty: y }; }
        fallback ||= { x, y };
      }
    }
    const pick = fallback || { x: h.sx, y: h.ty };
    placed.push({ x: pick.x, y: pick.y, r: h.r });
    return { sx: pick.x, ty: pick.y };
  });
}

const inPoly = (x, y, poly) => {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
};
// 점에서 다각형 테두리까지의 거리(px).
function edgeGap(x, y, poly) {
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[j], [bx, by] = poly[i];
    const dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, y - ay - dy * t));
  }
  return best;
}

// 눌린 자리(x, y)에서 무엇을 열지 고른다. 화면과 따로 두어 Node에서도 시험한다 (scripts/smoke.mjs).
// hits: { pins: [{ id, sx, sy, r }], marks: [{ id, rect: [x0, y0, x1, y1] }](배치도의 장소 표시), booths: [{ key, sx, sy }], shapes: [{ p, polys }](뒤에 있는 것이 앞), campuses: [{ c, poly }], far(멀리 보는 중인가) }
// 돌려주는 것: { kind: 'pin' | 'booth' | 'place' | 'campus', … } 또는 null(빈 곳이거나 애매하다).
export function pickAt(x, y, hits) {
  // 1. 작은 것 먼저: 갈 곳 번호와 부스 점 가운데 손가락에 가장 가까운 것.
  const near = [];
  (hits.pins || []).forEach((p, at) => { const d = Math.max(0, Math.hypot(p.sx - x, p.sy - y) - p.r); if (d <= PIN_REACH) near.push({ kind: 'pin', id: p.id, d, at }); });
  for (const b of hits.booths || []) { const d = Math.hypot(b.sx - x, b.sy - y); if (d <= REACH) near.push({ kind: 'booth', key: b.key, d, at: -1 }); }
  // 장소 표시(화장실 · 에스컬레이터 …)는 그린 칸 둘레 6px까지 그 표시다. 번호 원 안을 누른 것이 아니면 부스보다 먼저다.
  const mark = (hits.marks || []).find((m) => x >= m.rect[0] - 6 && x <= m.rect[2] + 6 && y >= m.rect[1] - 6 && y <= m.rect[3] + 6);
  if (mark && !near.some((n) => n.kind === 'pin' && n.d === 0)) return { kind: 'spot', id: mark.id };
  if (near.length) {
    // 번호 원 안을 눌렀으면 그 번호다(원이 겹쳤으면 위에 그린 것). 원 밖이면 둘째보다 뚜렷이 가까워야 한다.
    near.sort((a, b) => a.d - b.d || b.at - a.at);
    const [first, second] = near;
    if (first.d > 0 && second && second.d - first.d < TIE) return null;
    return first.kind === 'pin' ? { kind: 'pin', id: first.id } : { kind: 'booth', key: first.key };
  }
  // 2. 홀 · 건물: 앞에 그린 것부터.
  const shapes = hits.shapes || [];
  for (let i = shapes.length - 1; i >= 0; i--) if (shapes[i].polys.some((poly) => inPoly(x, y, poly))) return { kind: 'place', p: shapes[i].p };
  // 3. 캠퍼스 바닥: 캠퍼스 이름이 보일 만큼 멀리 볼 때만, 홀 테두리에서 떨어진 곳만.
  if (!hits.far) return null;
  const campus = (hits.campuses || []).filter((h) => inPoly(x, y, h.poly));
  if (campus.length !== 1) return null;
  for (const s of shapes) for (const poly of s.polys) if (edgeGap(x, y, poly) < EDGE) return null;
  return { kind: 'campus', c: campus[0].c };
}

// box(세계 좌표)가 화면의 보이는 칸(위 top · 아래 bottom · 오른쪽 right를 뺀 곳)에 다 들어오는 span.
export function spanFor(box, w, h, { yaw, pitch, top = 0, bottom = 0, right = 0, left = 0, side = 16 }) {
  const cos = Math.cos(yaw), sin = Math.sin(yaw), sp = Math.sin(pitch);
  const hx = (box[2] - box[0]) / 2, hz = (box[3] - box[1]) / 2;
  let ex = 1, ey = 1;
  for (const [dx, dz] of [[hx, hz], [hx, -hz]]) { ex = Math.max(ex, Math.abs(dx * cos - dz * sin)); ey = Math.max(ey, Math.abs((dx * sin + dz * cos) * sp)); }
  const k = Math.min(Math.max(60, w - right - left - 2 * side) / (2 * ex), Math.max(60, h - top - bottom) / (2 * ey));
  return Math.min(7000, Math.max(150, Math.min(w, h) / k));
}

export function create(L, places, on = {}) {
  // 누를 수 있게, 그린 모양을 화면 좌표로 기억해 둔다 (뒤에 그린 것이 앞에 있다).
  let hits = { pins: [], booths: [], shapes: [], campuses: [], far: true };
  let chosen = null;
  let chosenBooth = null;
  let moving = false;
  // 2D와 같이 그릴 것: 갈 곳 번호 · 선(차례 · 길 안내) · 점(내 자리 · 가는 곳) · 다음에 갈 곳.
  let scene = { pins: [], lines: [], dots: [], tags: [], next: null, quiet: false };
  const SCALE = on.scale || 1;
  const LABEL = Math.max(LABEL_MIN, MIN_FONT * SCALE);
  // 부스: 가까이 볼 때(또는 홀을 골랐을 때) 그 홀의 지붕을 벗기고 칸을 상자로 세운다. 홀 바닥 높이에 놓는다.
  const BOOTH_SPAN = 620;
  const topOf = new Map(L.list.map((p) => [p.k, heights(p)[1]]));
  const floorOf = new Map(L.list.map((p) => [p.k, heights(p)[0]]));
  const placeOf = new Map(L.list.map((p) => [p.k, p]));
  let booths = [];
  const boothsOf = new Map();
  const zonesOf = new Map();
  const floorBooths = new Map(); // 배치도의 층 → 그 층의 부스
  // 폰에 넣은 정식 배치도: { plan, state(고른 층), view(planview.js), only() }. 안 넣은 폰이면 null.
  const P = on.plan || null;
  const PLAN_SPAN = 1000;
  let planMode = false; // 지금 배치도의 바닥 · 벽 · 표시를 그리는 만큼 가까운가
  const covers = (k) => !!P && P.plan.places.has(k);
  function setBooths(rawList) {
    booths = (rawList || []).map((b) => {
      const k = b.key.slice(0, b.key.indexOf('|'));
      const hall = placeOf.get(k)?.kind === 'hall' || !!b.floor; // 정식 배치도의 칸은 회의실 · 호텔에서도 바닥에 선 상자다
      // 홀 부스는 바닥에 선 상자, 그 밖(회의실 · 호텔 · 야외)은 그 장소 꼭대기 위의 점.
      return { ...b, k, hall, top: hall ? (floorOf.get(k) ?? 0) + BOOTH_H : topOf.get(k) ?? 0, floor0: b.floor ? 0 : hall ? floorOf.get(k) ?? 0 : null, ccw: b.ring ? signedArea(b.ring) > 0 : true };
    });
    floorBooths.clear();
    for (const b of booths) if (b.floor) { if (!floorBooths.has(b.floor)) floorBooths.set(b.floor, []); floorBooths.get(b.floor).push(b); }
    boothsOf.clear();
    for (const b of booths) { if (!boothsOf.has(b.k)) boothsOf.set(b.k, []); boothsOf.get(b.k).push(b); }
    // 홀 안 구역(번호 대): 그 홀의 부스 칸에서 낸다(자리는 부스 칸과 같이 짐작이거나 정식이다).
    zonesOf.clear();
    for (const [k, list] of boothsOf) if (placeOf.get(k)?.kind === 'hall') zonesOf.set(k, zoneBands(list));
  }
  setBooths(on.booths || []);
  // 오픈스트리트맵: 장소로 이미 세운 건물(가운데가 장소 모양 안)은 빼고, 나머지를 실제 윤곽 · 높이로 세운다.
  const osm = on.osm || null;
  const insideSome = (x, z) => L.list.some((p) => inPoly(x, z, p.world));
  const buildings = (osm?.buildings || []).map(([id, ko, h, lv, flat]) => {
    const poly = pairs(flat);
    const A = signedArea(poly);
    const area = Math.abs(A);
    const c = [poly.reduce((a, p) => a + p[0], 0) / poly.length, poly.reduce((a, p) => a + p[1], 0) / poly.length];
    return { id, ko, poly, ccw: A > 0, area, center: c, height: capHeight(osmHeight(h, lv, area), area), known: Number.isFinite(h) || Number.isFinite(lv) };
  }).filter((b) => !L.list.some((p) => p.osm === b.id) && (L.list.some((p) => p.standsOn === b.id) || !insideSome(b.center[0], b.center[1])));
  // 회의실 층(장소)을 품은 둘레 건물: 그 층의 지붕을 벗겼을 때는 세우지 않는다(안의 방 칸을 가리지 않게).
  for (const b of buildings) b.covers = L.list.filter((p) => p.kind === 'room' && inPoly(p.center[0], p.center[1], b.poly)).map((p) => p.k);
  const osmRoads = (osm?.roads || []).map(([rank, name, flat]) => ({ rank, name: name || '', w: ROAD_W[rank] || 4, pts: pairs(flat) }));
  // 길 이름을 놓을 자리: 이름마다 그 길의 점들(큰길 · 가운데 길만).
  const roadNames = new Map();
  const roadRank = new Map();
  for (const r of osmRoads) if (r.name && r.rank <= 3) { roadRank.set(r.name, Math.min(r.rank, roadRank.get(r.name) ?? 9)); if (!roadNames.has(r.name)) roadNames.set(r.name, []); const at = roadNames.get(r.name); for (let i = 0; i + 1 < r.pts.length; i += 1) at.push([(r.pts[i][0] + r.pts[i + 1][0]) / 2, (r.pts[i][1] + r.pts[i + 1][1]) / 2]); }
  // 공식 캠퍼스 지도의 로비 · 콘코스(자리는 대략): 장소 → [{ ko, poly, center }]
  const lobbiesOf = new Map();
  for (const [pk, ko, [x0, z0, x1, z1]] of (places.indoor || {}).zones || []) { if (!lobbiesOf.has(pk)) lobbiesOf.set(pk, []); lobbiesOf.get(pk).push({ ko, poly: [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], center: [(x0 + x1) / 2, (z0 + z1) / 2] }); }
  // 오가는 곳(셔틀 · 배지 · 역): 장소 자료의 landmarks 가운데 자리가 적힌 것.
  const marks = (places.landmarks || []).filter((m) => m.at).map((m) => { const [x, z] = L.W(m.c, m.at[0], m.at[1]); return { x, z, kind: m.kind, ko: String(m.ko).replace(/ \(.*\)$/, '') + (m.board === 'under' ? ' · 지하' : '') }; });
  const rails = (osm?.rail || []).map(pairs);
  const rides = on.rides || []; // 루프 · 모노레일 역(타는 곳의 높이가 적혀 있다, web/ways.js)
  // 루프: 땅속 굴과 땅 위로 나온 앞길. 모노레일 기둥은 줄을 따라 같은 사이로 세운다(고가인 것이 보이게).
  const digs = (osm?.loop || []).filter((l) => l[0]).map((l) => pairs(l[1]));
  const aprons = (osm?.loop || []).filter((l) => !l[0]).map((l) => pairs(l[1]));
  const pillars = rails.flatMap((r) => { const o = []; let left = 0; for (let i = 0; i + 1 < r.length; i += 1) { const d = Math.hypot(r[i + 1][0] - r[i][0], r[i + 1][1] - r[i][1]); for (let at = left; at <= d; at += PILLAR_M) o.push([r[i][0] + ((r[i + 1][0] - r[i][0]) * at) / (d || 1), r[i][1] + ((r[i + 1][1] - r[i][1]) * at) / (d || 1)]); left = (left - d) % PILLAR_M; if (left < 0) left += PILLAR_M; } return o; });
  const named = wayNames(osm);
  // 실내 자료: ① 오픈스트리트맵(LVCC 통로 · 계단 · 승강기)
  //            ② 장소 자료 places.indoor(공식 캠퍼스 지도에서 자리와 이름만 읽은 베네시안 엑스포 · 회의실 층별 방 · 벽 · 문과 LVCC 통로 · 에스컬레이터 · 승강기 · 출입구).
  const ind = places.indoor || {};
  const roomsOf = new Map();
  for (const [pk, ko, box] of ind.rooms || []) {
    if (!roomsOf.has(pk)) roomsOf.set(pk, []);
    const poly = roomPoly(box);
    roomsOf.get(pk).push({ pk, ko, poly, ccw: signedArea(poly) > 0, center: [(poly[0][0] + poly[2][0]) / 2, (poly[0][1] + poly[2][1]) / 2] });
  }
  const wallsOf = new Map();
  for (const [pk, flat] of ind.walls || []) {
    if (!wallsOf.has(pk)) wallsOf.set(pk, []);
    wallsOf.get(pk).push(pairs(flat));
  }
  const doorsOf = new Map();
  for (const [pk, x, z] of ind.doors || []) {
    if (!doorsOf.has(pk)) doorsOf.set(pk, []);
    doorsOf.get(pk).push({ x, z });
  }
  const byPlace = nearPlaces(L.list);
  const corridors = [
    ...(osm?.corridors || []).filter(([, flat]) => pairs(flat).some(([x, z]) => byPlace(x, z))).map(([lv, flat]) => ({ y: lv > 0 ? 6 : 0.4, pts: pairs(flat), bridge: lv > 0 && flat.length === 4 && Math.abs(flat[0] - 253) < 15 })),
    ...(ind.corridors || []).map(([pk, flat]) => ({ pk, y: (floorOf.get(pk) ?? 0) + 0.4, pts: pairs(flat) })),
  ];
  const stepMarks = [
    ...(osm?.steps || []).map(([lv, esc, flat]) => { const pts = pairs(flat); const mid = pts[Math.floor(pts.length / 2)] || [0, 0]; return { y: (lv > 0 ? 6 : 0) + 1.5, esc: !!esc, x: mid[0], z: mid[1], pts }; }).filter((s) => byPlace(s.x, s.z)),
    ...(ind.steps || []).map(([pk, esc, [x0, z0, x1, z1]]) => ({ pk, y: (floorOf.get(pk) ?? 0) + 1.5, esc: !!esc, x: (x0 + x1) / 2, z: (z0 + z1) / 2, pts: [[x0, z0], [x1, z1]] })),
  ];
  const elevMarks = [
    ...(osm?.elevators || []).filter(([, x, z]) => byPlace(x, z)).map(([lv, x, z]) => ({ y: (lv > 0 ? 6 : 0) + 1.5, x, z })),
    ...(ind.elevators || []).map(([pk, x, z]) => ({ pk, y: (floorOf.get(pk) ?? 0) + 1.5, x, z })),
  ];
  // 출입구: 홀 벽 가까이(15m 안) 있는 오픈스트리트맵 출입구 + 공식 지도의 홀 출입구.
  const nearWall = (x, z, poly) => { for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [ax, az] = poly[j], [bx, bz] = poly[i]; const dx = bx - ax, dz = bz - az; const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(x - ax - dx * t, z - az - dz * t) < 15) return true; } return false; };
  const doors = [
    ...(osm?.entrances || []).filter(([x, z]) => L.list.some((p) => (p.kind === 'hall' || p.kind === 'room') && nearWall(x, z, p.world))).map(([x, z]) => ({ x, z, y: 1.5 })),
    ...(ind.entrances || []).filter((e) => e[3] !== 'guess').map(([pk, x, z]) => ({ pk, x, z, y: (floorOf.get(pk) ?? 0) + 1.5 })),
  ];
  // 세계의 한 점이 놓일 높이: 장소를 알면 그 꼭대기, 모르면 그 자리에 선 가장 높은 것의 꼭대기(없으면 바닥).
  const onPlan = (x, z, k) => planMode && (k != null ? covers(k) : L.list.some((p) => covers(p.k) && p.kind !== 'out' && inPoly(x, z, p.world)));
  const topAt = (x, z, k) => (onPlan(x, z, k) ? WALL_H + 0.6 : k != null && topOf.has(k) ? topOf.get(k) : L.list.reduce((top, p) => (inPoly(x, z, p.world) ? Math.max(top, topOf.get(p.k)) : top), 0));
  const canvas = document.createElement('canvas');
  canvas.className = 'map';
  // 자판으로 움직이는 그림이라 role은 application이다(img는 초점을 받는 것이 아니다). 그림 안의 홀 · 회사는 위의 홀 칩 · 찾기 칸 · 목록으로 고른다.
  canvas.setAttribute('role', 'application');
  canvas.setAttribute('aria-roledescription', '3D 지도');
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', 'CES 2027 캠퍼스 3D 지도. 화살표로 옮기고 더하기 빼기로 크기를 바꿔요. 홀과 회사는 위의 홀 칩과 찾기 칸으로 골라요.' + (on.plan ? '' : ' 홀 안 부스 자리는 짐작이에요.'));
  const ctx = canvas.getContext('2d');
  // 배치도 층의 줄들: 둘레 상자를 붙여 한 번만 만든다.
  const drafts = new Map();
  const withBox = (close) => (pts) => ({ pts, close, box: [Math.min(...pts.map((q) => q[0])), Math.min(...pts.map((q) => q[1])), Math.max(...pts.map((q) => q[0])), Math.max(...pts.map((q) => q[1]))] });
  function draftOf(f) {
    if (!drafts.has(f.id)) drafts.set(f.id, { walls: [...f.lines('wall'), ...f.lines('glass'), ...f.lines('air')].map(withBox(false)), doors: f.lines('door').map(withBox(false)), steps: [...f.lines('step'), ...f.lines('esc'), ...f.lines('lift')].map(withBox(false)), cells: f.booths.map((b) => withBox(true)(b.ring)) });
    return drafts.get(f.id);
  }
  // 둘레 건물 안에 든 배치도의 층들(그 건물을 세우면 층이 가린다).
  function floorsIn(b) {
    b.floors ||= [...P.plan.floors.values()].filter((f) => inPoly((f.box[0] + f.box[2]) / 2, (f.box[1] + f.box[3]) / 2, b.poly) || f.bg.some((r) => inPoly(b.center[0], b.center[1], r))).map((f) => f.id);
    return b.floors;
  }
  // 층 벌려 보기: { b(건물), lv(고른 층), y(층 기호 → 높이), floors(낮은 층부터) } 또는 null. 고른 층은 늘 땅 높이에 있어서, 부스 · 표시 · 길 · 누르기는 벌리지 않았을 때와 같다.
  const slope = 1 / Math.tan(Math.PI / 2 - TILT_HOME);
  function stackNow() {
    const b = P?.stacked?.();
    const lv = b ? P.state.lv(b) : null;
    if (!b || P.plan.buildingOf.get(b).levels.length < 2) return null;
    if (stack?.b === b && stack.lv === lv) return stack;
    const y = P.view.stackOf(P.plan, b, lv, slope);
    return { b, lv, y, at: new Map(), floors: [...y.keys()].map((id) => P.plan.floors.get(id)) };
  }
  // 벌려 보는 중에 다른 층을 고르면 그 층이 땅 높이가 된다. 쌓인 층들이 화면에서 그 자리에 있게 보는 곳을 그만큼 옮긴다.
  function holdStack() {
    const now = stack && stackNow();
    if (!now || now.b !== stack.b || now.lv === stack.lv) return;
    const up = stack.y.get(now.floors.find((f) => !now.y.get(f.id)).id);
    const d = (up + Math.min(up, 40) * liftOf(cam.span)) / Math.tan(cam.pitch);
    cam.cx += Math.sin(cam.yaw) * d;
    cam.cz += Math.cos(cam.yaw) * d;
  }
  let stack = null, stackHits = { tags: [], plates: [], box: null };
  let markKept = []; // 멈춰 있을 때 놓은 장소 표시: { m, x, z(진짜 자리의 가운데), dx, dy }
  const cam = { yaw: 0, pitch: Math.PI / 2 - TILT_HOME, cx: 0, cz: 0, span: 3000, top: 0, bottom: 0, right: 0, left: 0 };
  const size = () => [canvas.clientWidth || 328, canvas.clientHeight || 420];

  // box가 보이는 칸(위 찾기 칸 · 아래 카드나 띠 · 오른쪽 단추를 뺀 곳)의 가운데에 오게 본다.
  function look(box, { top = cam.top, bottom = cam.bottom, right = cam.right, left = cam.left } = {}) {
    const b = box || [L.box[0] - 120, L.box[1] - 120, L.box[2] + 120, L.box[3] + 120];
    const [w, h] = size();
    cam.cx = (b[0] + b[2]) / 2;
    cam.cz = (b[1] + b[3]) / 2;
    cam.top = top;
    cam.bottom = Math.min(bottom, Math.max(0, h - top - 120));
    cam.right = Math.min(right, w / 3);
    cam.left = Math.min(left, w * 0.6);
    cam.span = spanFor(b, w, h, cam);
    feel.stop();
    draw();
  }

  function draw() {
    const t0 = performance.now();
    holdStack();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const [w, h] = size();
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.setLineDash([]);
    ctx.fillStyle = T.m3Land;
    ctx.fillRect(0, 0, w, h);
    const k = Math.min(w, h) / cam.span;
    const midX = cam.left + (w - cam.left - cam.right) / 2;
    const midY = cam.top + (h - cam.top - cam.bottom) / 2;
    const cos = Math.cos(cam.yaw), sin = Math.sin(cam.yaw), sp = Math.sin(cam.pitch), cp = Math.cos(cam.pitch);
    // 세계 (x, 높이 y, z) → 화면. depth가 클수록 앞이다. 멀리 볼 때는 낮은 쪽 40m를 키워(liftOf) 건물이 서 보이게 한다. 땅(y = 0)은 그대로다.
    const lift = liftOf(cam.span);
    const project = (x, y, z) => {
      const dx = x - cam.cx, dz = z - cam.cz;
      const rx = dx * cos - dz * sin, rz = dx * sin + dz * cos;
      return [midX + rx * k, midY + (rz * sp - (y + Math.min(y, 40) * lift) * cp) * k, rz];
    };
    const face = (points, color, stroke) => {
      ctx.beginPath();
      points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
    };

    const onScreen = (pts) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of pts) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; } return x1 > -20 && y1 > -20 && x0 < w + 20 && y0 < h + 20 ? Math.max(x1 - x0, y1 - y0) : -1; };

    // 캠퍼스 터: 따로 칠하지 않는다(길 지도처럼 땅은 한 색). 멀리 볼 때 누르면 캠퍼스가 골라지는 칸으로만 쓴다.
    const level = levelOf(cam.span);
    const far = k < FAR_K;
    const campuses = L.campuses.map((c) => {
      const [x0, z0, x1, z1] = [c.box[0] - 40, c.box[1] - 40, c.box[2] + 40, c.box[3] + 40];
      const poly = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]) => project(x, 0, z));
      return { c, poly };
    });
    // 길(오픈스트리트맵, 없으면 장소 자료의 큰길): 길 지도처럼 테를 먼저 긋고 그 위에 속을 긋는다. 큰길(등급 1 · 2)은 옅은 노랑, 나머지는 흰색.
    // 등급마다 한 번에 긋는다(줄마다 긋지 않는다). 걷는 길(등급 5)은 가까이 볼 때만 가는 줄로.
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const roadList = osmRoads.length ? osmRoads : places.roads.map((r) => ({ rank: 2, name: '', w: r.w, pts: r.pts.map(([x, z]) => L.W(r.c, x, z)) }));
    const roadPx = (rank) => (ROAD_W[rank] || 4) * k * 0.8;
    const strokeRank = (rank, color, width) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (const r of roadList) {
        if (r.rank !== rank) continue;
        for (let i = 0; i < r.pts.length; i += 1) { const [sx, sy] = project(r.pts[i][0], 0, r.pts[i][1]); if (i) ctx.lineTo(sx, sy); else ctx.moveTo(sx, sy); }
      }
      ctx.stroke();
    };
    if (roadPx(5) >= 1) strokeRank(5, T.m3RoadEdge, 1);
    for (const rank of [4, 3, 2, 1]) { const px = roadPx(rank); if (px >= 1) strokeRank(rank, rank <= 2 ? T.m3MainEdge : T.m3RoadEdge, Math.max(px, rank <= 2 ? 2.4 : 1.6) + 2); }
    for (const rank of [4, 3, 2, 1]) { const px = roadPx(rank); strokeRank(rank, rank <= 2 ? T.m3Main : T.m3Road, px >= 1 ? Math.max(px, rank <= 2 ? 2.4 : 1.6) : rank <= 2 ? 2 : 1); }
    // 루프의 굴: 땅을 길 따라 베어 그 속을 보인다. 땅 위의 자리(가는 점선) → 벤 면(옅은 짙은 띠) → 바닥의 굴(끊은 겹줄). 건물보다 먼저 그려 건물 밑으로 지나간다.
    const dig = Math.max(DIG, DIG_PX / Math.max(1e-6, cp * k)) / (1 + lift);
    const trace = (list, y) => { ctx.beginPath(); for (const r of list) r.forEach(([x, z], i) => { const [sx, sy] = project(x, y, z); if (i) ctx.lineTo(sx, sy); else ctx.moveTo(sx, sy); }); };
    const wayParts = (way, core, color, path) => { for (const p of partsOf(way)) { ctx.setLineDash(partDash(p, core)); ctx.lineCap = 'butt'; ctx.lineWidth = partWidth(p, core); ctx.strokeStyle = p.paint === 'case' ? T.panel : color; path(); ctx.stroke(); } ctx.setLineDash([]); ctx.lineCap = 'round'; };
    if (digs.length) {
      ctx.globalAlpha = scene.route ? 0.55 : 1;
      ctx.beginPath();
      for (const r of digs) for (let i = 0; i + 1 < r.length; i += 1) { const a = project(r[i][0], 0, r[i][1]), b = project(r[i + 1][0], 0, r[i + 1][1]), c = project(r[i + 1][0], -dig, r[i + 1][1]), d = project(r[i][0], -dig, r[i][1]); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(d[0], d[1]); ctx.closePath(); }
      ctx.fillStyle = withAlpha(T.ink2, 0.16);
      ctx.fill();
      ctx.setLineDash([1.5, 4]); ctx.lineWidth = 1; ctx.strokeStyle = withAlpha(T.ink2, 0.7); trace(digs, 0); ctx.stroke(); ctx.setLineDash([]);
      wayParts('under', 1.6, T.m3Rail, () => trace(digs, -dig));
      ctx.lineWidth = 1.6; ctx.strokeStyle = T.m3Rail; trace(aprons, 0); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    canvas.dataset.dig = digs.length ? dig.toFixed(1) : '';
    // 글자를 놓을 수 있는 칸: 위 찾기 칸 · 아래 카드나 띠를 뺀 곳.
    const inset = on.inset ? on.inset() : null;
    const band = { top: inset?.top ?? cam.top, width: w, height: 0 };
    band.height = Math.max(40, h - band.top - (inset?.bottom ?? cam.bottom));
    const shapes = [];
    const cands = [];
    planMode = !!P && cam.span <= PLAN_SPAN;
    stack = planMode && cp > 0.25 ? stackNow() : null; // 거의 위에서 보면 층이 한 자리에 겹치니 고른 층만 그린다
    const rise = (id) => stack?.y.get(id) || 0;
    stackHits = { tags: [], plates: [], box: null };
    // 화면에 걸친 켜진 층들(세계의 보이는 칸은 넉넉히 잡는다: 기울이면 먼 쪽이 더 보인다)
    const reach = Math.max(w, h) / k;
    const seen = [cam.cx - reach, cam.cz - reach, cam.cx + reach, cam.cz + reach];
    const planFloors = planMode ? P.state.visible().filter((f) => f.box[2] > seen[0] && f.box[0] < seen[2] && f.box[3] > seen[1] && f.box[1] < seen[3]) : [];
    // 지붕을 벗길 홀 · 회의실 층: 가까이 보는 곳(가운데가 화면 안) · 고른 곳.
    const open = new Set();
    for (const p of L.list) {
      // 홀은 부스 자료를 받기 전에도 지붕을 걷는다(3D가 먼저 열리면 그 홀의 자료는 지붕을 걷을 때 받는다, R82). 받으면 칸이 선다.
      const canOpen = p.kind === 'hall' || (p.kind === 'room' && roomsOf.has(p.k));
      if (!canOpen) continue;
      const [sx, sy] = project(p.center[0], heights(p)[0], p.center[1]);
      // 1000m 안으로 볼 때 화면 가운데 쪽(가로 15 ~ 85%)에 든 홀, 620m 안이면 화면 안의 홀 · 회의실 모두.
      const middle = sx > w * 0.15 && sx < w * 0.85 && sy > h * 0.15 && sy < h * 0.9;
      const near = sx > -w * 0.2 && sx < w * 1.2 && sy > -h * 0.2 && sy < h * 1.2;
      // 가까이 볼 때 보는 자리를 품은 홀과 고른 부스의 홀은 홀 가운데가 화면 밖이어도 걷는다(가장자리 부스를 찾으면 지붕에 덮여 안 보였다, R86).
      const here = cam.span <= BOOTH_SPAN && (chosenBooth?.startsWith(`${p.k}|`) || (p.kind === 'hall' && inPoly(cam.cx, cam.cz, p.world)));
      // 층으로 나눈 호텔(퐁텐블로)은 다른 호텔의 회의실 층처럼 780m부터 연다: 길 건너 웨스트 홀만 볼 때 함께 열리지 않게(R88).
      const far = otherFloors(p.k).size ? 780 : 1000;
      if (p.k === chosen || here || (p.kind === 'hall' && cam.span <= far && middle) || (cam.span <= BOOTH_SPAN && near) || (p.kind === 'room' && cam.span <= 780 && middle)) open.add(p.k);
    }
    // 베네시안 홀 A-D(2층)를 보면 같은 2층의 볼룸 · 2층 회의실(과 위 3 · 4층 회의실)도 지붕을 벗겨 실내 방 · 벽을 보인다. 홀 G(1층)를 보면 1층 회의실도 벗긴다.
    if (open.has('VEN_AD')) for (const k of ['VEN_BALL', 'VEN_L2', 'VEN_L3', 'VEN_L4']) open.add(k);
    if (open.has('VEN_G')) open.add('VEN_L1');
    if (['VEN_BALL', 'VEN_L1', 'VEN_L2', 'VEN_L3', 'VEN_L4'].some((k) => k === chosen)) for (const k of ['VEN_BALL', 'VEN_L1', 'VEN_L2', 'VEN_L3', 'VEN_L4']) open.add(k);
    const covered = onlyFloor(open, chosen); // 퐁텐블로 · 윈: 한 층을 고르면 그 층만 열린다
    const toCam = [sin, cos]; // 세계에서 카메라 쪽(앞) 방향
    // 옆면 하나가 보이나: 바깥쪽 법선이 카메라 쪽을 향하면 보인다.
    const facing = (a, b, ccw) => { const ex = b[0] - a[0], ez = b[1] - a[1]; const nx = ccw ? ez : -ez, nz = ccw ? -ex : ex; return nx * toCam[0] + nz * toCam[1] > 0; };
    const wall = (a, b, y0, y1, base) => {
      const light = 0.72 + 0.16 * Math.abs(Math.cos(Math.atan2(b[1] - a[1], b[0] - a[0]) + cam.yaw));
      const quad = [project(a[0], y0, a[1]), project(b[0], y0, b[1]), project(b[0], y1, b[1]), project(a[0], y1, a[1])];
      face(quad, shade(base, light));
      return quad;
    };
    const strokePoly = (pts, color, lw = 1) => {
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      ctx.stroke();
    };
    // 그릴 것 모두(장소 · 둘레 건물)를 뒤 → 앞 차례로.
    const solids = [
      ...L.list.map((p) => ({ p, depth: project(p.center[0], 0, p.center[1])[2] })),
      ...buildings.map((b) => ({ b, depth: project(b.center[0], 0, b.center[1])[2] })),
      ...planFloors.filter((f) => f.b !== stack?.b).map((f) => ({ f, depth: project((f.box[0] + f.box[2]) / 2, 0, (f.box[1] + f.box[3]) / 2)[2] })),
    ].sort((a, b) => a.depth - b.depth);
    const OSM_FILL = rgbOf(T.m3Build);
    const ROOM_FILL = rgbOf(T.m3Room);
    const PANEL = rgbOf(T.panel);
    const edgeOf = (base) => shade(base, 0.74);
    const boxDots = [];
    const mineKeys = new Set(scene.pins.map((p) => p.key));
    const openHalls = [...open].filter((k) => placeOf.get(k)?.kind === 'hall').map((k) => placeOf.get(k).world);
    let drawnLinks = 0, drawnFaces = 0, drawnWalls = 0, drawnRooms = 0, drawnZones = 0;
    // 부스 칸 하나: 바닥에 선 낮은 상자. 배치도의 칸은 진짜 모양(ring)이고, 갈 곳이 아니면 더 옅게 둔다(장소 표시가 먼저 읽히게).
    function drawBooth(bx, up = 0) {
      const y0 = bx.floor0 + up;
      const corners = bx.ring || [[bx.x - bx.w / 2, bx.z - bx.d / 2], [bx.x + bx.w / 2, bx.z - bx.d / 2], [bx.x + bx.w / 2, bx.z + bx.d / 2], [bx.x - bx.w / 2, bx.z + bx.d / 2]];
      const topF = corners.map(([x, z]) => project(x, y0 + BOOTH_H, z));
      if (onScreen(topF) < 0) return;
      const mine = mineKeys.has(bx.key);
      const on1 = bx.key === chosenBooth, marked = on.isMarked ? on.isMarked(bx.key) : false;
      // 칠한 색(분야)을 바닥 쪽으로 조금 풀어 밝게 세운다(길 지도 꼴: 칸이 바닥을 덮어 어둡지 않게). 내 갈 곳은 강조색 테, 한 색으로 볼 때는 강조색으로 채운다.
      const fill = mine && scene.fill ? rgbOf(scene.fill) : mix(rgbOf(on.colorOf ? on.colorOf(bx.key) : T.plain), PANEL, bx.ring && !mine && !on1 && !marked ? 0.6 : 0.32);
      if (!moving) { const n = corners.length, ccw = bx.ring ? bx.ccw : true; for (let i = 0; i < n; i += 1) { const a = corners[i], c = corners[(i + 1) % n]; if (facing(a, c, ccw)) wall(a, c, y0, y0 + BOOTH_H, fill.map((v) => v * 0.82)); } }
      face(topF, shade(fill, 1));
      if (on1 || marked || mine) { ctx.lineWidth = on1 ? 2.5 : 2; ctx.strokeStyle = on1 ? T.ink : marked ? T.warn : T.accent; ctx.stroke(); }
      const [sx, sy] = project(bx.x, y0 + BOOTH_H, bx.z);
      if (!up) boxDots.push({ key: bx.key, sx, sy, b: bx });
      drawnFaces += 3;
    }
    // 배치도의 층 하나: 바닥 → 회사가 없는 칸의 테 → 부스 → 벽(바닥 줄과 2.6m 위의 줄).
    // up이 있으면 벌려 놓은 다른 층이다: 어디에 무엇이 있는지만 읽히게 바닥 · 부스 칸 · 벽을 옅게 깔고, 갈 곳의 칸만 세운다.
    function drawFloor(f, up = 0) {
      const floorPolys = f.bg.map((r) => r.map(([x, z]) => project(x, up, z)));
      const plate = (down) => { ctx.beginPath(); for (const poly of floorPolys) { poly.forEach(([x, y], i) => (i ? ctx.lineTo(x, y + down) : ctx.moveTo(x, y + down))); ctx.closePath(); } };
      if (stack?.y.has(f.id)) { plate(5); ctx.fillStyle = edgeOf(FILL.hall); ctx.fill(); } // 벌린 층은 판처럼 두께가 보이게
      plate(0);
      ctx.fillStyle = up ? shade(mix(FILL.hall, PANEL, stack.floors.indexOf(f) % 2 ? 0.45 : 0.75), 1) : T.panel; // 맞닿은 층끼리 바닥색이 다르게
      ctx.fill();
      ctx.strokeStyle = stack?.y.has(f.id) ? T.ink2 : edgeOf(FILL.hall);
      ctx.lineWidth = 1;
      ctx.stroke();
      const draft = draftOf(f);
      const lines = (set, y, color, width, fill) => {
        ctx.beginPath();
        for (const l of set) {
          const b = l.box;
          // 줄의 둘레 상자가 화면 밖이면 건너뛴다.
          const c0 = project((b[0] + b[2]) / 2, y, (b[1] + b[3]) / 2), r = Math.hypot(b[2] - b[0], b[3] - b[1]) * k * 0.5 + 4;
          if (c0[0] < -r || c0[0] > w + r || c0[1] < -r || c0[1] > h + r) continue;
          for (let i = 0; i < l.pts.length; i += 1) { const q = project(l.pts[i][0], y, l.pts[i][1]); if (i) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); }
          if (l.close) ctx.closePath();
          drawnWalls += 1;
        }
        if (fill) { ctx.fillStyle = fill; ctx.fill(); }
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.stroke();
      };
      if (up) {
        lines(draft.cells, up, withAlpha(T.ink2, 0.3), 0.5, withAlpha(T.plain, 0.45));
        if (!moving) lines(draft.walls, up, withAlpha(T.ink2, 0.4), 0.7);
        for (const bx of floorBooths.get(f.id) || []) if (mineKeys.has(bx.key)) drawBooth(bx, up);
        drawnFaces += 1;
        return floorPolys;
      }
      if (!moving) lines(draft.cells, 0, withAlpha(T.ink2, 0.35), 0.7);
      const list = (floorBooths.get(f.id) || []).map((bx) => ({ bx, d: project(bx.x, 0, bx.z)[2] })).sort((q, r) => q.d - r.d);
      for (const { bx } of list) drawBooth(bx);
      if (!moving) lines(draft.walls, 0, withAlpha(T.ink2, 0.35), 1);
      lines(draft.walls, WALL_H, withAlpha(T.ink, 0.78), cam.span < 420 ? 1.6 : 1);
      if (!moving && cam.span < 420) { lines(draft.doors, 0, T.warn, 1); lines(draft.steps, 0, withAlpha(T.ink2, 0.6), 0.8); }
      const p = placeOf.get(f.places.find((q) => placeOf.has(q)));
      if (p) shapes.push({ p, polys: floorPolys });
      drawnFaces += 1;
      return floorPolys;
    }
    // 층을 벌린 건물: 둘레를 옅게 덮은 뒤 낮은 층부터 쌓는다. 위층의 네 귀에서 아래층으로 내린 가는 줄이 어느 자리의 위인지 말한다.
    function drawStack(s) {
      ctx.fillStyle = withAlpha(T.m3Land, 0.7);
      ctx.fillRect(0, 0, w, h);
      let below = null;
      const all = [];
      for (const f of s.floors) {
        const y = s.y.get(f.id);
        if (below != null && s.y.get(below.id) !== y) {
          const [x0, z0, x1, z1] = f.box;
          ctx.setLineDash([2, 3]); ctx.lineWidth = 1; ctx.strokeStyle = withAlpha(T.ink2, 0.7); ctx.beginPath();
          for (const [x, z] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]) { const a = project(x, s.y.get(below.id), z), b = project(x, y, z); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
          ctx.stroke(); ctx.setLineDash([]);
        }
        const polys = drawFloor(f, y);
        if (y) stackHits.plates.push({ f, polys });
        const pts = polys.flat();
        all.push(...pts);
        // 층 이름표는 그 층의 왼쪽 위 귀에 붙는다(누르면 그 층이 켜진다).
        if (pts.length) { const [x, y] = pts.reduce((m, q) => (q[0] + q[1] < m[0] + m[1] ? q : m)); s.at.set(f.id, { x, y, bottom: Math.max(...pts.map((q) => q[1])) }); }
        below = f;
      }
      stackHits.box = all.length ? [Math.min(...all.map((q) => q[0])), Math.min(...all.map((q) => q[1])), Math.max(...all.map((q) => q[0])), Math.max(...all.map((q) => q[1]))] : null;
      // 층과 층을 잇는 곳: 에스컬레이터는 굵은 줄, 승강기는 끊은 줄. 두 끝의 점이 타는 자리와 내리는 자리다.
      for (const l of P.plan.links) {
        if (!s.y.has(l.a) || !s.y.has(l.b) || s.y.get(l.a) === s.y.get(l.b)) continue;
        const a = project(l.at[0], s.y.get(l.a), l.at[1]), b = project(l.to[0], s.y.get(l.b), l.to[1]);
        for (const [color, width] of [[T.panel, 5], [T.ink, l.k === 'esc' ? 2.6 : 1.8]]) { ctx.setLineDash(l.k === 'esc' || color === T.panel ? [] : [5, 4]); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
        ctx.setLineDash([]);
        for (const [x, y] of [a, b]) { ctx.beginPath(); ctx.arc(x, y, 3.5, 0, Math.PI * 2); ctx.fillStyle = T.panel; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = T.ink; ctx.stroke(); }
        drawnLinks += 1;
        if (l.guess !== 'link') continue; // 무엇인지는 줄의 꼴과 두 끝의 그림이 말한다. 글은 짐작한 줄에만 놓는다.
        // 이름은 줄에서 보이는 칸 안에 든 부분의 가운데에
        const part = a[1] === b[1] ? [0, 1] : [band.top, band.top + band.height].map((y) => Math.min(1, Math.max(0, (y - a[1]) / (b[1] - a[1])))), mid = (part[0] + part[1]) / 2;
        cands.push({ id: `l:${l.a}:${l.b}:${l.at[0] | 0}:${l.k}`, x: a[0] + (b[0] - a[0]) * mid, y: a[1] + (b[1] - a[1]) * mid, text: `${P.view.SPOT_KO[l.k]}(짐작)`, size: LABEL, prio: l.k === 'esc' ? 46 : 45, anchor: 'start', dx: 7, flip: true, around: LABEL });
      }
    }
    // 그 날 차례만 보는 중(R93)에는 갈 곳이 먼저 읽히게 덜어 낸다: 둘레 건물(CES 장소가 아닌 것)과 타는 곳 표시는 그리지 않는다. 가는 장소가 든 건물은 남긴다.
    const calm = scene.route && !scene.quiet;
    const goPlaces = new Set(scene.pins.map((q) => q.k));
    canvas.dataset.calm = calm ? '1' : '';
    for (const item of solids) {
      if (item.f) { drawFloor(item.f); continue; }
      if (calm && item.b && !item.b.covers.some((k) => goPlaces.has(k))) continue;
      if (item.p && planMode && covers(item.p.k) && item.p.kind !== 'out') {
        // 배치도가 덮는 장소: 상자 대신 배치도의 층이 선다. 고른 층의 장소만 이름과 자료 받기에 남는다.
        if (P.state.placeOn(item.p.k)) { const q = item.p; open.add(q.k); if (q.kind !== 'room' && level !== 'campus') { const [nx, ny] = project(q.center[0], 0, q.center[1]); if (nx > 30 && nx < w - 30 && ny > band.top && ny < band.top + band.height) cands.push({ id: `p:${q.k}`, x: nx, y: ny, text: shortName(q.ko), size: LABEL + 1, prio: level === 'hall' ? 41 : 29, anchor: 'middle' }); } } else open.delete(item.p.k);
        continue;
      }
      if (item.b) {
        // 둘레 건물(장소가 아닌 것): 화면에 작으면 · 돌리는 중이면 지붕만.
        const b = item.b;
        if (b.covers.length && b.covers.some((k) => open.has(k))) continue;
        if (planMode && planFloors.length && floorsIn(b).some((id) => P.state.on(id))) continue; // 배치도의 층이 안에 선 건물은 세우지 않는다
        const top = b.poly.map(([x, z]) => project(x, b.height, z));
        const px = onScreen(top);
        if (px < 0) continue;
        if (px > (moving ? 26 : 8)) {
          const n = b.poly.length;
          for (let i = 0; i < n; i += 1) { const a = b.poly[i], c = b.poly[(i + 1) % n]; if (facing(a, c, b.ccw)) { wall(a, c, 0, b.height, OSM_FILL); drawnFaces += 1; } }
        }
        face(top, shade(OSM_FILL, 1.02), edgeOf(OSM_FILL));
        drawnFaces += 1;
        continue;
      }
      const { p } = item;
      const [y0, y1] = heights(p);
      const base = FILL[p.kind] || [221, 227, 238];
      const n = p.world.length;
      const ccw = signedArea(p.world) > 0;
      const polys = [];
      const isOpen = open.has(p.k);
      // 지붕을 벗긴 홀 위의 회의실(위층)은 그 홀을 보고 있을 때만 반쯤 비친다(아래 칸이 보이게). 회의실 자체를 골랐으면 선명하게 보인다.
      const overOpen = p.kind === 'room' && p.k !== chosen && openHalls.some((poly) => inPoly(p.center[0], p.center[1], poly));
      const baseAlpha = overOpen ? 0.55 : towerClear(p, open) ? 0.18 : 1;
      ctx.globalAlpha = baseAlpha;
      if (isOpen) {
        // 지붕 없는 홀 · 회의실 층: 안쪽 벽(먼 쪽) → 바닥 → 실내 방 · 낮은 벽 · 문 → 부스 칸 상자 → 가까운 벽(옅게).
        for (let i = 0; i < n; i += 1) { const a = p.world[i], b = p.world[(i + 1) % n]; if (!facing(a, b, ccw)) polys.push(wall(a, b, y0, y1, base)); }
        const floor = p.world.map(([x, z]) => project(x, y0, z));
        const floorTint = mix(base, PANEL, 0.62);
        face(floor, shade(floorTint, 1), edgeOf(base));
        polys.push(floor);
        // 구역: 공식 지도의 로비 · 콘코스(대략의 자리) → 번호 대(부스 칸에서 낸 띠, 번갈아 두 색). 부스 칸 아래에 깐다.
        for (const lb of lobbiesOf.get(p.k) || []) {
          const tile = lb.poly.map(([x, z]) => project(x, y0 + 0.05, z));
          if (onScreen(tile) < 0) continue;
          face(tile, shade(mix(base, PANEL, 0.25), 1), edgeOf(base));
          const [lx, ly] = project(lb.center[0], y0 + 0.05, lb.center[1]);
          if (cam.span <= 950) cands.push({ id: `iz:${p.k}:${lb.ko}`, x: lx, y: ly, text: lb.ko, size: LABEL, prio: 28, anchor: 'middle', soft: true });
          drawnZones += 1;
        }
        (zonesOf.get(p.k) || []).forEach((zn, zi) => {
          const tint = shade(mix(base, PANEL, zi % 2 ? 0.34 : 0.84), 1);
          for (const [x0, z0, x1, z1] of zn.strips) {
            const tile = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]) => project(x, y0 + 0.05, z));
            if (onScreen(tile) < 0) continue;
            face(tile, tint);
            drawnFaces += 1;
          }
          const [zx, zy] = project(zn.at[0], y0 + BOOTH_H, zn.at[1]);
          if (cam.span <= 1000 && zx > 0 && zy > 0 && zx < w && zy < h) cands.push({ id: `z:${p.k}:${zn.band}`, x: zx, y: zy, text: zn.label, alts: [String(zn.band)], size: LABEL, prio: level === 'booth' ? 12 : 34, anchor: 'middle', soft: true });
          drawnZones += 1;
        });
        // 이 층의 실내 방(낮은 벽 2.6m + 방 바닥 + 방 이름)
        const pRooms = (roomsOf.get(p.k) || []).map((rm) => ({ rm, d: project(rm.center[0], y0, rm.center[1])[2] })).sort((q, r) => q.d - r.d);
        for (const { rm } of pRooms) {
          const rTop = rm.poly.map(([x, z]) => project(x, y0 + WALL_H, z));
          if (onScreen(rTop) < 0) continue;
          const rFloor = rm.poly.map(([x, z]) => project(x, y0, z));
          face(rFloor, shade(ROOM_FILL, 0.98), withAlpha(T.ink2, 0.45));
          if (!moving) {
            for (let i = 0; i < 4; i += 1) { const a = rm.poly[i], c = rm.poly[(i + 1) % 4]; if (facing(a, c, rm.ccw)) wall(a, c, y0, y0 + WALL_H, ROOM_FILL.map((v) => v * 0.9)); }
          }
          strokePoly(rTop, withAlpha(T.ink2, 0.72), 1.2);
          if (rm.ko && cam.span <= 950 && (!on.roomNamed || on.roomNamed(rm.pk, rm.poly))) {
            const [rx, ry] = project(rm.center[0], y0 + WALL_H, rm.center[1]);
            const shortRm = rm.ko.replace(/ \d.*$/, '');
            cands.push({ id: `ir:${p.k}:${rm.ko}`, x: rx, y: ry, text: rm.ko, alts: [shortRm], size: LABEL, prio: p.k === chosen ? 52 : 27, anchor: 'middle' });
          }
          drawnRooms += 1;
          drawnFaces += 3;
        }
        // 이 층의 실내 칸막이 벽과 문
        for (const wPts of wallsOf.get(p.k) || []) {
          const wTop = wPts.map(([x, z]) => project(x, y0 + WALL_H, z));
          if (onScreen(wTop) < 0) continue;
          if (!moving) {
            for (let i = 1; i < wPts.length; i += 1) wall(wPts[i - 1], wPts[i], y0, y0 + WALL_H, ROOM_FILL.map((v) => v * 0.86));
          }
          ctx.beginPath();
          wTop.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
          ctx.strokeStyle = withAlpha(T.ink, 0.65);
          ctx.lineWidth = 1.4;
          ctx.stroke();
          drawnWalls += 1;
          drawnFaces += 1;
        }
        if (!moving) {
          ctx.fillStyle = T.accent;
          for (const d of doorsOf.get(p.k) || []) {
            const [dx, dy] = project(d.x, y0 + 1.1, d.z);
            if (dx > 0 && dy > 0 && dx < w && dy < h) ctx.fillRect(dx - 2, dy - 2, 4, 4);
          }
        }
        const list = (boothsOf.get(p.k) || []).filter((bx) => bx.hall).map((bx) => ({ bx, d: project(bx.x, 0, bx.z)[2] })).sort((q, r) => q.d - r.d);
        for (const { bx } of list) drawBooth(bx);
        ctx.globalAlpha = baseAlpha * 0.22;
        for (let i = 0; i < n; i += 1) { const a = p.world[i], b = p.world[(i + 1) % n]; if (facing(a, b, ccw)) wall(a, b, y0, y1, base); }
        ctx.globalAlpha = baseAlpha;
        const rim = p.world.map(([x, z]) => project(x, y1, z));
        ctx.beginPath(); rim.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.strokeStyle = p.k === chosen ? T.ink : edgeOf(base); ctx.lineWidth = p.k === chosen ? 2.2 : 1; ctx.stroke();
        shapes.push({ p, polys: [floor] });
      } else {
        for (let i = 0; i < n; i += 1) { const a = p.world[i], b = p.world[(i + 1) % n]; if (facing(a, b, ccw)) polys.push(wall(a, b, y0, y1, base)); }
        const top = p.world.map(([x, z]) => project(x, y1, z));
        face(top, p.k === chosen ? T.mint : shade(base, 1), edgeOf(base));
        if (p.k === chosen) { ctx.lineWidth = 3; ctx.strokeStyle = T.ink; ctx.stroke(); }
        polys.push(top);
        shapes.push({ p, polys });
      }
      ctx.globalAlpha = 1;
      drawnFaces += n + 1;
      // 이름: 캠퍼스 단계에는 홀 · 호텔만, 가까이 가면 회의실 · 야외까지 (2D와 같다).
      const big = p.kind === 'hall' || p.kind === 'hotel';
      if ((big && (!far || p.k === chosen)) || (level !== 'campus' && cam.span <= 900)) {
        const name = shortName(p.ko);
        const half = name.length * LABEL * 0.5 + 8;
        const at = project(p.center[0], isOpen ? y0 : y1, p.center[1]);
        const topPoly = polys[polys.length - 1];
        const x = Math.min(Math.max(at[0], half), w - half), y = Math.min(Math.max(at[1], band.top + LABEL), band.top + band.height - LABEL);
        if ((x === at[0] && y === at[1]) || inPoly(x, y, topPoly)) {
          cands.push({ id: `p:${p.k}`, x, y, text: name, size: big ? LABEL + 1 : LABEL, prio: big ? (level === 'hall' ? 60 : level === 'campus' ? 50 : 30) : 20, anchor: 'middle' });
          // 지붕을 걷은 홀에는 이름 아래에 무엇이 있는 홀인지(공식 지도의 제품 분야)를 한 줄 더 놓는다.
          if (isOpen && p.kind === 'hall' && p.theme && level !== 'campus') cands.push({ id: `t:${p.k}`, x, y: y + (LABEL + 1) * 1.35, text: p.theme, alts: [clip(p.theme, 10)], size: LABEL, prio: 33, anchor: 'middle', soft: true });
        }
      }
    }
    if (level === 'campus') {
      for (const { c, poly } of campuses) {
        const xs = poly.map((q) => q[0]), ys = poly.map((q) => q[1]), x = xs.reduce((a, b) => a + b, 0) / 4, size = LABEL + 1;
        const name = { group: `c:${c.k}`, text: c.ko, size, anchor: 'middle' };
        cands.push({ ...name, id: `c:${c.k}`, x, y: Math.min(...ys) - LABEL, prio: 100 });
        // 날마다의 차례(R93)를 보일 때는 번호가 캠퍼스 위를 덮는다: 위가 막히면 이름을 아래 가장자리(가운데 → 오른쪽 → 왼쪽)나 오른쪽에 놓아 어디인지는 남긴다.
        if (scene.route) {
          const x0 = Math.min(...xs), x1 = Math.max(...xs), low = Math.max(...ys) + LABEL;
          [[x, low], [x0 + (x1 - x0) * 0.75, low], [x0 + (x1 - x0) * 0.75, low + LABEL * 1.5], [x0 + (x1 - x0) * 0.25, low], [x1 + c.ko.length * size * 0.5, (Math.min(...ys) + Math.max(...ys)) / 2]].forEach(([px, py], i) => cands.push({ ...name, id: `c:${c.k}:${i}`, x: px, y: py, prio: 99 - i }));
        }
      }
    }
    // 모노레일(점선, 뜬 높이) · 정거장 · 실내 통로 · 계단 · 에스컬레이터 · 승강기 · 화장실 · 출입구(홀 단계부터).
    // 모노레일: 기둥 위의 가로 마디 줄(뜬 높이). 역은 아래의 장소 표시가 맡는다(타는 곳의 높이가 글자로 있다).
    if (scene.route) ctx.globalAlpha = 0.3; // 넣은 동선(R85)을 보는 중: 모노레일 점선이 갈 길처럼 보이지 않게 옅게
    ctx.beginPath();
    for (const [x, z] of pillars) { const [ax, ay] = project(x, 0, z), [bx, by] = project(x, RAIL_Y, z); if (ax < -20 || ax > w + 20 || ay < -20 || ay > h + 40) continue; ctx.moveTo(ax, ay); ctx.lineTo(bx, by); }
    ctx.setLineDash([]);
    ctx.strokeStyle = T.m3Rail;
    ctx.lineWidth = Math.max(1, Math.min(3, k * 1.5));
    ctx.stroke();
    wayParts('high', 2.2, T.m3Rail, () => trace(rails, RAIL_Y));
    ctx.globalAlpha = 1;
    // 줄 옆의 글: 「지하 · 루프」 「고가 · 모노레일」
    if (!far && level !== 'booth') for (const n of named) {
      const y = n.way === 'high' ? RAIL_Y : -dig;
      const spot = n.at.map(([x, z]) => project(x, y, z)).filter(([x, y2]) => x > 50 && x < w - 50 && y2 > band.top + 14 && y2 < band.top + band.height - 14).sort((a, b) => Math.hypot(a[0] - midX, a[1] - midY) - Math.hypot(b[0] - midX, b[1] - midY))[0];
      if (spot) cands.push({ id: `w:${n.way}`, x: spot[0], y: spot[1], text: n.text, size: LABEL, prio: 48, anchor: 'start', dx: 12, flip: true, around: 18 });
    }
    ctx.setLineDash([]);
    // 오가는 곳(셔틀 · 배지 받는 곳): 홀 단계부터 작은 네모 점과 이름. 역은 위의 정거장 점이 맡는다.
    if (level !== 'campus') {
      for (const m of marks) {
        if (m.kind === 'transit') continue;
        const [sx, sy] = project(m.x, 1.5, m.z);
        if (sx < 6 || sy < 6 || sx > w - 6 || sy > h - 6) continue;
        ctx.fillStyle = m.kind === 'badge' ? T.badge : T.shuttle;
        ctx.strokeStyle = T.panel;
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.rect(sx - 4.5, sy - 4.5, 9, 9); ctx.fill(); ctx.stroke();
        cands.push({ id: `m:${m.ko}:${Math.round(m.x)}`, x: sx, y: sy, text: m.ko, alts: [clip(m.ko, 8)], size: LABEL, prio: 24, anchor: 'start', dx: 9, flip: true, soft: true });
      }
    }
    // 길 이름: 이름마다 하나, 화면 가운데에 가까운 자리부터 해 본다(겹치면 숨는다). 부스 단계에서는 놓지 않는다.
    // 움직이는 동안에는 자리를 새로 고르지 않고, 멈춰 있을 때 놓였던 자리(roadAt)를 따라온다.
    if (level !== 'booth' && moving) {
      for (const [name, [x, z]] of roadAt) { const [sx, sy] = project(x, 0, z); cands.push({ id: `r:${name}`, x: sx, y: sy, text: name, size: LABEL, prio: 16, anchor: 'middle', soft: true }); }
    } else if (level !== 'booth') {
      for (const [name, pts] of roadNames) {
        if (far && roadRank.get(name) > 1) continue;
        const seen = [];
        for (const [x, z] of pts) { const [sx, sy] = project(x, 0, z); if (sx > 30 && sx < w - 30 && sy > band.top + 10 && sy < band.top + band.height - 10) seen.push([sx, sy, Math.hypot(sx - midX, sy - midY), x, z]); }
        seen.sort((a, b) => a[2] - b[2]);
        for (const [sx, sy, , x, z] of [seen[0], seen[Math.floor(seen.length / 2)]].filter(Boolean)) cands.push({ id: `r:${name}`, group: `r:${name}`, x: sx, y: sy, text: name, size: LABEL, prio: level === 'campus' ? 18 : 16, anchor: 'middle', soft: true, at: [x, z] });
      }
    }
    let drawnMarks = 0;
    if (cam.span <= 1300 && !planMode) {
      // 실내 통로(복도 · 패러다이스 다리): 흰 테두리 + 진한 점선
      for (const c of corridors) {
        const pts = c.pts.map(([x, z]) => project(x, c.y, z));
        if (onScreen(pts) < 0) continue;
        ctx.strokeStyle = withAlpha(T.panel, 0.85);
        ctx.lineWidth = 3.6;
        ctx.setLineDash([]);
        ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
        ctx.strokeStyle = T.ink2;
        ctx.lineWidth = 1.8;
        ctx.setLineDash([5, 3]);
        ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
        if (c.bridge && cam.span <= 1050) {
          const mid = pts[Math.floor(pts.length / 2)];
          cands.push({ id: 'ic:bridge', x: mid[0], y: mid[1], text: '패러다이스 다리', size: LABEL, prio: 23, anchor: 'middle', dy: -10 });
        }
        drawnMarks += 1;
      }
      ctx.setLineDash([]);
      // 계단 · 에스컬레이터: 작은 계단 무늬 네모
      for (const st of stepMarks) {
        const [sx, sy] = project(st.x, st.y, st.z);
        if (sx < 4 || sy < 4 || sx > w - 4 || sy > h - 4) continue;
        ctx.fillStyle = T.panel;
        ctx.strokeStyle = T.ink2;
        ctx.lineWidth = 1.3;
        ctx.fillRect(sx - 5, sy - 4, 10, 8);
        ctx.strokeRect(sx - 5, sy - 4, 10, 8);
        ctx.beginPath();
        ctx.moveTo(sx - 3, sy + 2); ctx.lineTo(sx - 1, sy + 2); ctx.lineTo(sx - 1, sy); ctx.lineTo(sx + 1, sy); ctx.lineTo(sx + 1, sy - 2); ctx.lineTo(sx + 3, sy - 2);
        ctx.stroke();
        drawnMarks += 1;
      }
      // 승강기: 작은 연한 강조 네모
      for (const elv of elevMarks) {
        const [sx, sy] = project(elv.x, elv.y, elv.z);
        if (sx < 4 || sy < 4 || sx > w - 4 || sy > h - 4) continue;
        ctx.fillStyle = T.mint;
        ctx.strokeStyle = T.accent;
        ctx.lineWidth = 1.3;
        ctx.fillRect(sx - 4, sy - 4, 8, 8);
        ctx.strokeRect(sx - 4, sy - 4, 8, 8);
        ctx.beginPath(); ctx.moveTo(sx, sy - 2.5); ctx.lineTo(sx, sy + 2.5); ctx.stroke();
        drawnMarks += 1;
      }
      // 출입구: 홀 벽의 작은 문 표시
      for (const d of doors) {
        const [sx, sy] = project(d.x, d.y ?? 1.5, d.z);
        if (sx > 2 && sy > 2 && sx < w - 2 && sy < h - 2) {
          ctx.fillStyle = T.ink2;
          ctx.fillRect(sx - 2.5, sy - 3, 5, 6);
          ctx.strokeStyle = T.panel;
          ctx.lineWidth = 1;
          ctx.strokeRect(sx - 2.5, sy - 3, 5, 6);
          drawnMarks += 1;
        }
      }
    }

    // 벌린 건물은 길 · 모노레일 · 둘레 건물에 가리지 않게 여기서(맨 나중에) 그린다. 옅게 덮은 둘레의 이름은 놓지 않는다.
    if (stack) { cands.length = 0; drawStack(stack); }

    // 회의실 · 호텔 · 야외의 부스(이름 부스)는 그 장소 꼭대기(지붕을 벗긴 방은 바닥 위)의 점. 가까이 볼 때만.
    const dots = [...boxDots];
    if (cam.span <= BOOTH_SPAN) {
      const extra = [];
      for (const b of booths) {
        if (b.hall || (covered.has(b.k) && !mineKeys.has(b.key))) continue;
        const y = open.has(b.k) ? (floorOf.get(b.k) ?? 0) + 1.5 : b.top;
        const [sx, sy] = project(b.x, y, b.z);
        if (sx < -6 || sy < -6 || sx > w + 6 || sy > h + 6) continue;
        extra.push({ key: b.key, sx, sy, b });
        if (extra.length >= 400) break;
      }
      for (const b of extra) {
        const on1 = b.key === chosenBooth;
        ctx.beginPath();
        ctx.arc(b.sx, b.sy, on1 ? 6 : 3.5, 0, Math.PI * 2);
        const own = mineKeys.has(b.key);
        ctx.fillStyle = own && scene.fill ? scene.fill : on.colorOf ? on.colorOf(b.key) : T.plain;
        ctx.fill();
        const marked = on.isMarked ? on.isMarked(b.key) : false;
        ctx.lineWidth = on1 || marked ? 3 : own ? 2 : 1;
        ctx.strokeStyle = on1 ? T.ink : marked ? T.warn : own ? T.accent : T.panel;
        ctx.stroke();
      }
      dots.push(...extra);
    }
    const openNow = [...open].join(',');
    const openChanged = openNow !== canvas.dataset.open;
    canvas.dataset.open = openNow;
    if (openChanged) on.onOpen?.([...open]);
    canvas.dataset.faces = String(drawnFaces);
    canvas.dataset.indoorWalls = String(drawnWalls);
    canvas.dataset.indoorRooms = String(drawnRooms);
    canvas.dataset.indoorMarks = String(drawnMarks);
    canvas.dataset.zones = String(drawnZones);
    canvas.dataset.stack = stack ? `${stack.b}:${stack.floors.map((f) => f.lv).join()}:${stack.lv}:${drawnLinks}` : '';

    // 선: 그 날 차례 · 길 안내 (2D와 같은 색 · 굵기 · 점선). 점마다 그 자리의 꼭대기 높이에 놓는다.
    // 길(rk가 있는 줄)의 굵기는 2D와 같은 규칙이다: 멀리 보면 가늘고 가까이 보면 조금 굵다(routeWidth, 1px이 몇 m인가 = 1 / k) + 흰 테(add).
    const lines = [];
    const roadW = routeWidth(1 / k);
    // 지붕을 벗긴 홀에서는 부스 윗면 높이에 놓는다. 지붕 높이에 두면 기울여 볼 때 통로의 길이 옆 부스 위로 밀려 보인다.
    // fl은 배치도의 층: 벌려 볼 때는 그 층의 높이에 놓는다.
    const seatAt = (x, z, pk, fl) => rise(fl) + groundSeat(x, z, pk);
    const groundSeat = (x, z, pk) => {
      if (onPlan(x, z, pk)) return topAt(x, z, pk); // 배치도의 층은 땅 높이에 그린다
      if (pk != null && topOf.has(pk)) return open.has(pk) ? floorOf.get(pk) + BOOTH_H : topOf.get(pk);
      const bare = L.list.filter((p) => open.has(p.k) && inPoly(x, z, p.world)).map((p) => floorOf.get(p.k) + BOOTH_H);
      return bare.length ? Math.min(...bare) : topAt(x, z);
    };
    canvas.dataset.routeW = String(roadW);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const l of scene.lines) {
      if (l.pts.length < 2) continue;
      const at = l.pts.map(([x, z]) => project(x, seatAt(x, z, l.k, l.fl), z));
      const core = l.rk != null ? roadW * l.rk : l.width;
      const width = l.rk != null ? core + (l.add || 0) : l.width;
      const dash = l.style === 'dots' ? [0.01, core * 2.1] : l.style === 'dash' ? [core * 2.6, core * 2.4] : l.dash ? String(l.dash).split(' ').map(Number) : [];
      const alpha = stack?.y.has(l.fl) ? Math.max(l.alpha ?? 1, 0.9) : l.alpha ?? 1; // 벌려 놓으면 다른 층의 길도 제 층 위에 있으니 옅게 두지 않는다
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = l.color;
      ctx.lineWidth = width;
      ctx.setLineDash(dash);
      ctx.beginPath();
      at.forEach(([sx, sy], i) => (i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy)));
      ctx.stroke();
      lines.push({ color: l.color, width, dash: l.style && l.style !== 'solid' ? l.style : l.dash || null, alpha, floor: l.fl || null, today: !!l.today, case: !!l.case, nav: !!l.nav, stopIdx: l.stopIdx || null, pts: at.map(([sx, sy]) => [sx, sy]) });
    }
    // 벌린 층 사이: 길이 층을 바꾸는 자리에서 앞 층의 끝과 다음 층의 처음을 위아래로 잇는다.
    let climbs = 0;
    if (stack) {
      const own = scene.lines.filter((l) => !l.case && stack.y.has(l.fl) && l.pts.length > 1);
      for (let i = 1; i < own.length; i += 1) {
        const a = own[i - 1], b = own[i];
        if (a.fl === b.fl) continue;
        const [ax, az] = a.pts[a.pts.length - 1], [bx, bz] = b.pts[0];
        const p = project(ax, seatAt(ax, az, a.k, a.fl), az), q = project(bx, seatAt(bx, bz, b.k, b.fl), bz);
        ctx.setLineDash([]);
        for (const [color, width] of [[T.panel, roadW + 5], [T.accent, roadW + 1]]) { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke(); }
        climbs += 1;
      }
    }
    canvas.dataset.climbs = String(climbs);
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    // 점: 내 자리 · 가는 곳 (2D와 같은 크기).
    // 점 하나를 세운다(내 자리 · 가는 곳). 「나」를 다른 모습으로 세우려면 이 함수 하나를 고친다: d는 { x, z, k(장소), r, fill, stroke, width, pin(가는 곳 핀) }.
    shownDots = [];
    // 「나」의 모습(R83): 따라가는 동안에는 점 대신 걷는 사람 · 탈것이 선다. 발끝이 내 자리다. 크기는 화면 px로 늘 같다.
    //   서 있음 = 선 사람, 걷는 중 = 다리 · 팔이 걸음(step 0 ~ 1)에 맞춰 벌어진 사람, 타는 중 = 창 셋 달린 탈것. 어림(rough)이면 흐리게 선 사람.
    const standMe = (sx, sy, st) => {
      const round = (x, y, w2, h2, r) => { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w2, y, x + w2, y + h2, r); ctx.arcTo(x + w2, y + h2, x, y + h2, r); ctx.arcTo(x, y + h2, x, y, r); ctx.arcTo(x, y, x + w2, y, r); ctx.closePath(); };
      const stroke2 = (path, width) => { ctx.lineWidth = width + 3; ctx.strokeStyle = T.panel; path(); ctx.stroke(); ctx.lineWidth = width; ctx.strokeStyle = T.accent; path(); ctx.stroke(); };
      ctx.save();
      ctx.translate(sx, sy);
      ctx.scale(SCALE, SCALE);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.ellipse(0, 0, 9, 3.4, 0, 0, Math.PI * 2); ctx.fillStyle = withAlpha(T.ink, 0.2); ctx.fill();
      if (st.rough) ctx.globalAlpha = 0.5;
      if (st.mode === 'ride' && !st.rough) {
        round(-16, -21, 32, 16, 4.5); ctx.fillStyle = T.accent; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = T.panel; ctx.stroke();
        ctx.fillStyle = T.panel;
        for (const x of [-12, -3.5, 5]) { round(x, -17.5, 7, 5.5, 1.2); ctx.fill(); }
        for (const x of [-9, 9]) { ctx.beginPath(); ctx.arc(x, -4, 3, 0, Math.PI * 2); ctx.fillStyle = T.ink; ctx.fill(); ctx.lineWidth = 1.4; ctx.strokeStyle = T.panel; ctx.stroke(); }
      } else {
        const walk = st.mode === 'walk' && !st.rough;
        const swing = walk ? Math.sin((st.step || 0) * Math.PI * 2) * 5 : 0;
        const feet = walk ? [swing, -swing] : [2.4, -2.4];
        stroke2(() => { ctx.beginPath(); for (const fx of feet) { ctx.moveTo(0, -12); ctx.lineTo(fx, -0.5); } }, 3.2);
        if (walk) stroke2(() => { ctx.beginPath(); for (const ax of [-swing * 0.8, swing * 0.8]) { ctx.moveTo(0, -21); ctx.lineTo(ax, -14); } }, 2.4);
        stroke2(() => { ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(0, -22); }, 7.5);
        ctx.beginPath(); ctx.arc(0, -29, 5, 0, Math.PI * 2); ctx.fillStyle = T.accent; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = T.panel; ctx.stroke();
      }
      ctx.restore();
    };
    shownMe = null;
    const standDot = (d) => {
      const mine = d.tag === 'me' || d.tag === 'ring';
      const [wx, wz] = mine && mePos ? mePos : [d.x, d.z];
      const [sx, sy] = project(wx, seatAt(wx, wz, d.k, d.fl), wz);
      shownDots.push({ sx, sy, pin: !!d.pin, r: d.r || 0, tag: d.tag || '' });
      if (d.tag === 'me' && meState) {
        standMe(sx, sy, meState);
        shownMe = { sx, sy, x: wx, z: wz, mode: meState.mode, rough: !!meState.rough, label: meState.label || '', step: meState.step || 0 };
        // 무엇을 하는 중인지 한 줄(걷는 중 · 타는 중 · 어림). 다른 글자보다 먼저 놓는다.
        if (meState.label) cands.push({ id: 'me', x: sx, y: sy - 16 * SCALE, text: meState.label, size: LABEL, prio: 98, anchor: 'start', dx: 20 * SCALE, flip: true, around: 26 * SCALE });
        return;
      }
      if (d.pin) {
        // 길 안내의 끝: 작은 핀 하나(2D와 같은 모양 · 크기). 끝이 부스 자리를 짚는다.
        ctx.save();
        ctx.translate(sx, sy);
        ctx.scale(SCALE, SCALE);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo(-2.4, -5.6, -7.5, -8.8, -7.5, -14.5);
        ctx.arc(0, -14.5, 7.5, Math.PI, 0);
        ctx.bezierCurveTo(7.5, -8.8, 2.4, -5.6, 0, 0);
        ctx.closePath();
        ctx.fillStyle = d.fill;
        ctx.fill();
        ctx.strokeStyle = d.stroke;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, -14.5, 2.8, 0, Math.PI * 2);
        ctx.fillStyle = d.stroke;
        ctx.fill();
        ctx.restore();
        return;
      }
      ctx.beginPath();
      ctx.arc(sx, sy, d.r * SCALE, 0, Math.PI * 2);
      if (d.fill) { ctx.fillStyle = d.fill; ctx.fill(); }
      if (d.stroke) { ctx.strokeStyle = d.stroke; ctx.lineWidth = d.width || 1.5; ctx.stroke(); }
    };
    for (const d of scene.dots) standDot(d);
    // 길 위의 짧은 글(「↑ 2층」 「↰」): 2D와 같은 알약. 그 자리의 점에서 오른쪽 위에 둔다.
    const tagRects = scene.tags.map((t) => {
      const [sx, sy] = project(t.x, seatAt(t.x, t.z, t.k, t.fl), t.z);
      ctx.font = `800 ${LABEL}px ${FONT}`;
      const tw = Math.max(22, ctx.measureText(t.text).width + 12), x0 = sx + 8, y0 = sy - 26;
      ctx.fillStyle = T.accent; ctx.strokeStyle = T.panel; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(sx, sy, 3.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x0, y0, tw, 20, 10) : ctx.rect(x0, y0, tw, 20); ctx.fill(); ctx.stroke();
      ctx.fillStyle = T.panel; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(t.text, x0 + tw / 2, y0 + 10.5);
      return { text: t.text, rect: [x0, y0, x0 + tw, y0 + 20] };
    });
    canvas.dataset.tags = tagRects.map((t) => t.text).join('|');

    // 장소 표시(배치도): 화장실 · 오르내리는 곳 · 입구 …. 2D와 같은 그림 · 같은 규칙이고 크기는 화면 px이다. 움직이는 동안에는 멈춰 있을 때의 자리를 따라온다.
    const markHits = [];
    const wide = w / k;
    const markY = (s) => (s.kind ? (s.board === 'high' ? RAIL_Y : 0.5) : WALL_H);
    {
      if (!moving || !markKept.length) {
        const spots = (planMode ? P.view.spotsFor(P.plan, P.state, { w: wide, box: seen, only: P.only(), extra: calm || stack ? [] : rides }) : calm ? [] : rides).filter((v) => { if (stack && !stack.y.has(v.floor)) return false; const [sx, sy] = project(v.x, markY(v), v.z); return sx > -10 && sy > -10 && sx < w + 10 && sy < h + 10; });
        const pinsAt = scene.pins.map((q) => { const [px, py] = project(q.x, seatAt(q.x, q.z, q.k, q.fl), q.z); return [px - 12, py - 40, px + 12, py - 14]; }).concat(tagRects.map((t) => t.rect)); // 길 위의 짧은 글도 비킨다
        markKept = placeMarks(spots, (x, z, s) => project(x, markY(s), z), { scale: SCALE, blocked: pinsAt, say: (s) => (s.kind ? `${s.text}, ${s.under}` : P.view.sayOf(P.plan, s)) }).map((m) => { const x = m.spots.reduce((n, v) => n + v.x, 0) / m.spots.length, z = m.spots.reduce((n, v) => n + v.z, 0) / m.spots.length; const y = markY(m.spots[0]); const [ax, ay] = project(x, y, z); return { m, x, y, z, dx: m.sx - ax, dy: m.sy - ay, label: planMode ? P.view.markLabel(P.plan, m, wide) : rideLabel(m) }; });
      }
      const pick = on.chosenSpot?.() || '';
      const faces = [];
      for (const q of markKept) {
        const [ax, ay] = project(q.x, q.y, q.z);
        // 지하역은 들어가는 곳에서 굴까지 내려가는 줄, 고가역은 땅에서 승강장까지 올라가는 줄을 세운다.
        const deep = q.m.spots[0].board === 'under' ? -dig : q.m.spots[0].board === 'high' ? 0 : null;
        if (q.m.spots[0].kind && deep != null) { const [bx, by] = project(q.x, deep, q.z); ctx.setLineDash(deep < 0 ? [3, 2] : []); ctx.lineWidth = 2; ctx.strokeStyle = T.ink; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); ctx.setLineDash([]); if (deep < 0) { ctx.beginPath(); ctx.arc(bx, by, 3, 0, Math.PI * 2); ctx.fillStyle = T.ink; ctx.fill(); } }
        const m = { ...q.m, ax, ay, sx: ax + q.dx, sy: ay + q.dy };
        if (m.sx < -40 || m.sy < -40 || m.sx > w + 40 || m.sy > h + 40) continue;
        const strong = m.ids.includes(pick);
        if (strong) { ctx.beginPath(); ctx.arc(m.sx, m.sy, Math.max(m.w, m.h) / 2 + 6, 0, Math.PI * 2); ctx.lineWidth = 3; ctx.strokeStyle = T.accent; ctx.stroke(); }
        faces.push(() => paintMark(ctx, m, { ink: T.ink, panel: T.panel, font: FONT, scale: SCALE, strong }));
        paintLeader(ctx, m, T.ink);
        const rect = [m.sx - m.w / 2, m.sy - m.h / 2, m.sx + m.w / 2, m.sy + m.h / 2];
        markHits.push({ id: m.ids[0], kinds: m.kinds, rect, x: q.x, z: q.z });
        if (q.label && (strong || !(m.spots[0].kind || (stack && ['esc', 'lift', 'stair'].includes(m.fam))))) cands.push({ id: `k:${m.ids[0]}`, x: m.sx, y: m.sy, text: q.label, size: LABEL, prio: strong ? 97 : m.fam === 'wc' ? 43 : planMode ? 44 : level === 'campus' ? 22 : 42, anchor: 'start', dx: m.w / 2 + 6, flip: true, around: m.h / 2 + LABEL * 0.65 + 5 });
      }
      for (const draw of faces) draw();
      for (const f of planFloors) {
        for (const t of f.tags) { if (t.k === 'room' ? wide > 260 : t.k === 'spot' && wide > 520) continue; const [tx, ty] = project(t.x, WALL_H, t.z); if (tx > 0 && ty > 0 && tx < w && ty < h) cands.push({ id: `g:${f.id}:${t.text}:${t.x | 0}`, x: tx, y: ty, text: t.text, alts: P.view.tagAlts(t.text), size: LABEL, prio: t.k === 'zone' ? 26 : 31, anchor: 'middle', soft: true }); }
        if (wide <= 260) for (const b of f.booths) { if (/^\d/.test(b.code)) continue; const [tx, ty] = project(b.x, WALL_H, b.z); if (tx > 0 && ty > 0 && tx < w && ty < h) cands.push({ id: `h:${f.id}:${b.code}`, x: tx, y: ty, text: b.code, alts: [b.code.replace(/^\D+ /, '')], size: LABEL, prio: 22, anchor: 'middle', soft: true }); }
      }
    }
    // 갈 곳 번호: 뒤에 있는 것부터, 다음에 갈 곳은 맨 위에 조금 크게.
    const next = stack && !stack.y.has(scene.next?.fl) ? null : scene.next;
    const seenAlpha = (pin) => Math.min(pin.alpha ?? 1, pin.off && !stack?.y.has(pin.fl) ? 0.5 : 1); // 켜지 않은 층의 번호는 옅다
    const R = 11 * SCALE;
    const pinHits = [];
    const blocked = tagRects.map((t) => t.rect);
    // 벌려 보는 동안에는 그 건물의 번호만 선다. 다른 층의 번호도 제 층 위에 서니 옅게 두지 않는다.
    const drawn = scene.pins.filter((pin) => !stack || stack.y.has(pin.fl)).map((pin) => {
      const top = seatAt(pin.x, pin.z, pin.k, pin.fl);
      const [sx, sy, depth] = project(pin.x, top, pin.z);
      const [, ty] = project(pin.x, top + 26, pin.z);
      // 원은 꽂힌 자리보다 늘 원 지름쯤 위에 둔다(멀리 볼 때 26m 줄기가 몇 px뿐이라 원이 선을 덮지 않게).
      return { pin, sx, bx: sx, sy, ty: Math.min(ty, sy - R * 1.7 - 6), depth, isNext: !!next && pin.id === next.id };
    }).sort((a, b) => a.isNext - b.isNext || a.depth - b.depth);
    // 가까이 꽂힌 번호 원은 서로 비킨다(다음에 갈 곳이 먼저 자리를 잡고, 그다음 앞에 있는 것). 줄기는 꽂힌 자리에서 원까지 이어진다.
    const order = [...drawn].sort((a, b) => b.isNext - a.isNext || b.depth - a.depth);
    spreadHeads(order.map((d) => ({ sx: d.sx, ty: d.ty, r: d.isNext ? R + 2 : R })), 4, band.top + R + 4).forEach((q, i) => { order[i].sx = q.sx; order[i].ty = q.ty; });
    for (const d of drawn) {
      const r = d.isNext ? R + 2 : R;
      ctx.globalAlpha = seenAlpha(d.pin);
      ctx.strokeStyle = T.ink;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(d.bx, d.sy); ctx.lineTo(d.sx, d.ty); ctx.stroke();
      ctx.beginPath(); ctx.arc(d.sx, d.ty, r, 0, Math.PI * 2); ctx.fillStyle = d.pin.lost ? T.panel : DAY[d.pin.day] || DAY[0]; ctx.fill(); // 배치도에 없는 번호: 속이 빈 점선 동그라미
      ctx.lineWidth = d.isNext ? 3 : 1.5;
      if (d.pin.lost) ctx.setLineDash([3, 2.5]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = T.ink;
      ctx.font = `800 ${LABEL}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(d.pin.no), d.sx, d.ty + 0.5);
      pinHits.push({ id: d.pin.id, sx: d.sx, sy: d.ty, r, bx: d.bx, by: d.sy });
      blocked.push([d.sx - r - 2, d.ty - r - 2, d.sx + r + 2, d.ty + r + 2]);
    }
    ctx.globalAlpha = 1;
    // 벌린 층의 이름표: 고른 층은 짙게. 보이는 칸 안에 붙이고, 가까운 층의 것끼리는 아래로 비킨다(위층부터).
    let low = band.top + 2;
    for (const f of [...(stack?.floors || [])].reverse()) {
      const plate = stack.at.get(f.id);
      if (!plate || plate.bottom < band.top + 8 || plate.x > w) continue;
      ctx.font = `800 ${LABEL}px ${FONT}`;
      const tw = ctx.measureText(f.ko).width + 14, th = LABEL * 1.9, x0 = Math.min(Math.max(plate.x - tw / 2, 6), w - tw - 6), y0 = Math.max(plate.y - th / 2, low);
      if (y0 + th > band.top + band.height) continue;
      low = y0 + th + 3;
      const on1 = !stack.y.get(f.id);
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x0, y0, tw, th, th / 2) : ctx.rect(x0, y0, tw, th);
      ctx.fillStyle = on1 ? T.ink : T.panel; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = on1 ? T.panel : T.ink; ctx.stroke();
      ctx.fillStyle = on1 ? T.panel : T.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(f.ko, x0 + tw / 2, y0 + th / 2 + 0.5);
      const rect = [x0, y0, x0 + tw, y0 + th];
      stackHits.tags.push({ f, rect });
      blocked.push(rect);
    }
    for (const m of markHits) blocked.push(m.rect);
    hits = { pins: pinHits, marks: markHits, booths: dots, shapes, campuses, far: level === 'campus' };

    // ---- 글자: 보이는 칸(위 찾기 칸 · 아래 카드 · 오른쪽 단추를 뺀 곳) 안에만 놓는다.
    const bandTop = band.top;
    for (const r of inset?.blocked || []) blocked.push(r);
    // 정거장 점 위에는 다른 이름을 놓지 않는다(역 이름은 점 옆에 놓인다).
    // 차례 선 · 길 안내 선 위에는 글자를 놓지 않는다(선이 이어져 보이게): 선을 따라 18px마다 작은 칸을 막는다.
    for (const l of lines) for (let i = 1; i < l.pts.length; i += 1) {
      const [ax, ay] = l.pts[i - 1], [bx2, by2] = l.pts[i];
      const n = Math.max(1, Math.ceil(Math.hypot(bx2 - ax, by2 - ay) / 18));
      for (let j = 0; j <= n; j += 1) { const x = ax + ((bx2 - ax) * j) / n, y = ay + ((by2 - ay) * j) / n; blocked.push([x - 3, y - 3, x + 3, y + 3]); }
    }
    const shifted = blocked.map(([x0, y0, x1, y1]) => [x0, y0 - bandTop, x1, y1 - bandTop]);
    // 글자: 밝은 테(카드색) 위에 글자색. soft(길 · 역 · 구역 이름)는 조금 옅은 글자색(SOFT_INK) · 덜 굵게.
    const text = (label, x, y, size, anchor, weight, soft) => {
      ctx.font = `${soft ? 600 : weight} ${size}px ${FONT}`;
      ctx.textAlign = anchor === 'start' ? 'left' : 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3.6;
      ctx.strokeStyle = T.panel;
      ctx.strokeText(label, x, y);
      ctx.fillStyle = soft ? SOFT_INK : T.ink;
      ctx.fillText(label, x, y);
    };
    // 다음에 갈 곳의 이름은 늘 읽히게 먼저 놓는다: 오른쪽 → 왼쪽(조금 아래 · 위로도) → 아래 → 위 → 대각선 가운데, 다른 번호를 가리지 않는 첫 자리.
    // 그런 자리가 없으면 다른 번호를 가장 덜 가리는 자리에 놓는다(이름이 빠지는 것보다 낫다).
    let nextRect = null;
    if (next) {
      const here = drawn.find((d) => d.isNext);
      const [nx, ny] = here ? [here.sx, here.ty] : project(next.x, seatAt(next.x, next.z, next.k, next.fl), next.z);
      const r = (here ? R + 2 : 15 * SCALE) + 5;
      const label = clip(next.name, 16);
      const fs = LABEL + 2;
      ctx.font = `800 ${fs}px ${FONT}`;
      const tw = ctx.measureText(label).width, th = fs * 1.25;
      const mid = ny - th / 2;
      const spots = [[nx + r, mid], [nx - r - tw, mid], [nx + r, mid + th / 2], [nx + r, mid - th / 2], [nx - r - tw, mid + th / 2], [nx - r - tw, mid - th / 2],
        [nx - tw / 2, ny + r], [nx - tw / 2, ny - r - th],
        [nx + r * 0.85, ny - r * 0.85 - th], [nx - r * 0.85 - tw, ny - r * 0.85 - th], [nx + r * 0.85, ny + r * 0.85], [nx - r * 0.85 - tw, ny + r * 0.85]];
      // 그 자리가 others를 가리는 넓이. 화면 · 보이는 칸 밖이면 놓지 못한다(Infinity).
      const cover = (x0, y0, others) => (x0 >= 4 && x0 + tw <= w - 4 && y0 >= bandTop + 2 && y0 + th <= bandTop + band.height - 2
        ? others.reduce((sum, o) => sum + Math.max(0, Math.min(x0 + tw, o[2]) - Math.max(x0, o[0])) * Math.max(0, Math.min(y0 + th, o[3]) - Math.max(y0, o[1])), 0) : Infinity);
      const mine = blocked.filter((o) => !(here && Math.abs((o[0] + o[2]) / 2 - nx) < 0.5 && Math.abs((o[1] + o[3]) / 2 - ny) < 0.5));
      const spot = spots.find(([x0, y0]) => cover(x0, y0, mine) === 0)
        || spots.filter(([x0, y0]) => cover(x0, y0, inset?.blocked || []) === 0).sort((a, b) => cover(a[0], a[1], mine) - cover(b[0], b[1], mine))[0];
      if (spot) {
        text(label, spot[0], spot[1] + th / 2, fs, 'start', 800);
        nextRect = [spot[0], spot[1], spot[0] + tw, spot[1] + th];
        shifted.push([spot[0] - 3, spot[1] - 3 - bandTop, spot[0] + tw + 3, spot[1] + th + 3 - bandTop]);
      }
    }
    // 이름은 갈 곳(named, views/map.js의 isNamed)과 고른 부스 하나뿐이다. 나머지 부스는 색만 있고 확대해도 이름이 나오지 않는다(R86). 캠퍼스 단계에서는 번호만 보인다.
    if (level !== 'campus') {
      for (const d of drawn) if (!d.isNext && d.pin.named !== false) cands.push({ id: `n:${d.pin.id}`, x: d.sx, y: d.ty, text: `${clip(d.pin.name, 12)}${d.pin.tag || ''}`, alts: [7, 5, 4].map((n) => `${clip(d.pin.name, n)}${d.pin.tag || ''}`), size: LABEL, prio: seenAlpha(d.pin) < 1 ? 70 : 95, anchor: 'start', dx: R + 6, flip: true, around: R + LABEL * 0.65 + 8 });
    }
    if (!scene.quiet && chosenBooth && on.chosenLabel) {
      const d = dots.find((it) => it.key === chosenBooth), pick = d && on.chosenLabel();
      if (pick) cands.push({ id: `b:${d.key}`, x: d.sx, y: d.sy, text: pick.text, alts: [clip(pick.text, 10), d.b.code], size: LABEL, prio: 96, anchor: 'start', dx: 11, flip: true, around: LABEL * 0.65 + 12 });
    }
    // 움직이는 동안: 자리를 새로 정하지 않고, 멈춰 있을 때 놓았던 글자를 그 점 옆 같은 자리에 다시 그린다(글자가 깜박이지 않고 셈도 줄어든다).
    // 멈추면(120ms 뒤) 다시 자리를 정한다: 겹치면 숨기고 새로 보이는 것을 놓는다.
    let placed;
    if (moving && kept.size) {
      placed = [];
      for (const c of cands) {
        const k = kept.get(c.id);
        if (!k) continue;
        const x = c.x + k.ox, y = c.y + k.oy;
        if (x < -40 || y < bandTop || x > w + 40 || y > bandTop + band.height) continue;
        text(k.text, x, y, c.size, k.anchor, 700, c.soft);
        placed.push({ ...c, text: k.text, rect: [x, y - bandTop - c.size * 0.6, x + 1, y - bandTop + c.size * 0.6] });
      }
    } else {
      placed = layoutLabels(cands.map((c) => ({ ...c, y: c.y - bandTop })), band, { blocked: shifted, pad: far ? FAR_PAD : level === 'campus' ? CAMPUS_PAD : 3 });
      kept = new Map();
      roadAt = new Map(placed.filter((c) => c.at).map((c) => [c.text, c.at]));
      for (const c of placed) {
        const fromRect = c.side === 'left' || c.side === 'above-left' || c.side === 'above-right' || c.side === 'below-left' || c.side === 'below-right';
        const vertical = c.side === 'above' || c.side === 'below';
        const tx = fromRect ? c.rect[0] + 3 : vertical ? c.x : c.x + (c.dx || 0), ty = (c.rect[1] + c.rect[3]) / 2 + bandTop;
        const anchor = fromRect ? 'start' : vertical ? 'middle' : c.anchor;
        text(c.text, tx, ty, c.size, anchor, 700, c.soft);
        kept.set(c.id, { text: c.text, ox: tx - c.x, oy: ty - (c.y + bandTop), anchor });
      }
    }
    canvas.dataset.labels = String(placed.length + (nextRect ? 1 : 0));
    canvas.dataset.ms = (performance.now() - t0).toFixed(1);
    canvas.dataset.level = level;
    canvas.dataset.far = far ? '1' : '0';
    on.onLevel?.(level);
    shown = { lines, band: [bandTop, bandTop + band.height], nextRect, next: nextRect ? clip(next.name, 16) : null, labels: placed.map((c) => ({ id: c.id, text: c.text, size: c.size, soft: !!c.soft, rect: [c.rect[0], c.rect[1] + bandTop, c.rect[2], c.rect[3] + bandTop] })) };
  }
  let shown = { next: null, nextRect: null, band: [0, 0], lines: [], labels: [] };
  let shownDots = [];
  // 「나」의 모습과 옮겨 가는 중의 자리(views/map.js가 넣는다). meState가 없으면 전처럼 점이다.
  let meState = null, mePos = null, shownMe = null;
  let roadAt = new Map(); // 멈춰 있을 때 놓인 길 이름의 자리: 이름 → [x, z]
  let kept = new Map(); // 멈춰 있을 때 놓은 글자: id → { text, ox, oy(그 점에서 글자까지), anchor }

  // 손짓은 2D와 같은 모듈(web/mapfeel.js)이 받는다: 한 손가락 = 옮기기, 두 손가락 = 벌리기 · 돌리기 · 기울이기. 여기서는 카메라를 주고받기만 한다.
  // 카메라: (cx, cz)는 보이는 칸의 가운데에 오는 땅의 점, span은 화면 짧은 변에 드는 미터, yaw는 돌린 각, pitch는 땅에서 올려다본 각(90도 = 위에서 본 모습).
  const LIMITS = { kMin: 0, kMax: 0, box: on.bounds || L.box, tiltMax: TILT_MAX };
  const anchorOf = () => { const [w, h] = size(); return [cam.left + (w - cam.left - cam.right) / 2, cam.top + (h - cam.top - cam.bottom) / 2]; };
  const getCam = () => { const [w, h] = size(); return { x: cam.cx, z: cam.cz, k: Math.min(w, h) / cam.span, rot: cam.yaw, tilt: Math.PI / 2 - cam.pitch }; };
  const setCam = (c) => { const [w, h] = size(); cam.cx = c.x; cam.cz = c.z; cam.span = Math.min(w, h) / c.k; cam.yaw = c.rot; cam.pitch = Math.PI / 2 - Math.min(TILT_MAX, Math.max(0, c.tilt ?? Math.PI / 2 - cam.pitch)); };
  // 벌려 놓은 다른 층을 눌렀나: 이름표가 먼저, 그다음 번호 · 표시가 없는 바닥(위에 그린 층부터).
  function floorAt(x, y) {
    const tag = stackHits.tags.find(({ rect: q }) => x >= q[0] - 6 && x <= q[2] + 6 && y >= q[1] - 6 && y <= q[3] + 6);
    if (tag) return tag.f;
    if (!stackHits.plates.length || ['pin', 'spot'].includes(pickAt(x, y, { pins: hits.pins, marks: hits.marks })?.kind)) return null;
    const own = stack.y.get(stackHits.plates.at(-1).f.id) > 0; // 고른 층보다 위의 층이 있으면 그 층이 먼저다
    const over = [...stackHits.plates].reverse().find(({ polys }) => polys.some((q) => inPoly(x, y, q)));
    if (!over || (!(own && stack.y.get(over.f.id) > 0) && hits.shapes.some((s) => P.state.placeOn(s.p.k) && s.polys.some((q) => inPoly(x, y, q))))) return null;
    return over.f;
  }
  let settleTimer = 0;
  const feel = attachFeel(canvas, {
    get: getCam,
    set: setCam,
    anchor: anchorOf,
    limits: () => { const [w, h] = size(); const m = Math.min(w, h); LIMITS.kMin = m / SPAN_MAX; LIMITS.kMax = m / SPAN_MIN; return LIMITS; },
    draw,
    onStart: () => { clearTimeout(settleTimer); moving = true; on.onMoveStart?.(); },
    // 멈추고 120ms 뒤에 다 그린다(옆면 · 부스 글자). 그 사이에 다시 움직이면 미룬다.
    onSettle: () => { clearTimeout(settleTimer); settleTimer = setTimeout(() => { moving = false; draw(); on.onMoveEnd?.(); }, 120); },
    // 톡: 손가락 아래에 있는 것을 고른다.
    onTap: (cx, cy) => {
      const r = canvas.getBoundingClientRect();
      const x = cx - r.left, y = cy - r.top;
      const floor = floorAt(x, y);
      if (floor) { canvas.dataset.tap = 'floor'; on.onFloor?.(floor.b, floor.lv); return; }
      const hit = pickAt(x, y, hits);
      canvas.dataset.tap = hit ? hit.kind : 'none';
      if (!hit) return;
      if (hit.kind === 'pin') on.onPin?.(hit.id);
      else if (hit.kind === 'spot') on.onSpot?.(hit.id);
      else if (hit.kind === 'booth') { chosenBooth = hit.key; draw(); on.onBooth?.(hit.key); }
      else if (hit.kind === 'place') { chosen = hit.p.k; draw(); on.onPlace?.(hit.p); }
      else { chosen = null; draw(); on.onCampus?.(hit.c); }
    },
  });
  new ResizeObserver(draw).observe(canvas);

  return {
    node: canvas,
    look,
    // f가 1보다 작으면 가까이(span이 f배). 보이는 칸의 가운데를 붙잡고 부드럽게.
    zoom: (f) => feel.zoomBy(1 / f),
    // 2D와 주고받는 카메라({ x, z, k, rot, tilt }). to는 부드럽게 간다.
    getCam, setCam: (c) => { feel.stop(); setCam(c); draw(); }, tiltHome: TILT_HOME,
    // 지도가 가려지는 곳(위 찾기 칸 · 아래 카드나 띠 · 오른쪽 단추)만 알린다. 보는 곳은 그대로다.
    frame: ({ top = cam.top, bottom = cam.bottom, right = cam.right, left = cam.left } = {}) => { const [w, h] = size(); cam.top = top; cam.bottom = Math.min(bottom, Math.max(0, h - top - 120)); cam.right = Math.min(right, w / 3); cam.left = Math.min(left, w * 0.6); }, to: (c, ms) => feel.animateTo(c, ms), anchor: anchorOf,
    // 북쪽을 위로(기울기는 처음 3D의 기울기로).
    north: (ms = 0) => { if (ms) feel.animateTo({ rot: 0, tilt: TILT_HOME }, ms); else { cam.yaw = 0; cam.pitch = Math.PI / 2 - TILT_HOME; draw(); } },
    busy: () => feel.busy(),
    // 2D와 같이 그릴 것을 받는다: { pins, lines, dots, next, quiet(길 안내 중) }.
    set: (next) => { scene = { pins: next.pins || [], lines: next.lines || [], dots: next.dots || [], tags: next.tags || [], next: next.next || null, quiet: !!next.quiet, route: !!next.route, fill: next.fill || null }; draw(); },
    // 고른 장소를 밝게 칠한다 (null이면 지운다).
    choose: (k) => { if (chosen !== k) { chosen = k; draw(); } },
    // 고른 부스를 짙게 칠한다.
    chooseBooth: (key) => { if (chosenBooth !== key) { chosenBooth = key; draw(); } },
    // 부스 자리 · 크기가 바뀌었을 때(홀 자료나 정식 배치도가 들어왔을 때) 다시 넣는다.
    setBooths: (list) => { setBooths(list); draw(); },
    // 배치도의 층을 바꿨을 때: 표시의 자리를 새로 정한다.
    setFloors: () => { markKept = []; draw(); },
    // 벌린 층들이 다 들어오는 세계의 칸(북쪽이 위 · 처음 기울기일 때). 벌리지 않았으면 null.
    stackBox: () => { const s = stackNow(); if (!s) return null; const list = s.floors.map((f) => { const up = s.y.get(f.id) * slope; return [f.box[0], f.box[1] - up, f.box[2], f.box[3] - up]; }); return [Math.min(...list.map((q) => q[0])), Math.min(...list.map((q) => q[1])), Math.max(...list.map((q) => q[2])), Math.max(...list.map((q) => q[3]))]; },
    // 화면 가운데가 아직 벌린 층들 위에 있나(위층을 보는 동안 땅의 가운데는 다른 건물일 수 있다)
    onStack: () => { const q = stackHits.box; if (!q) return false; const [x, y] = anchorOf(); return x > q[0] - 30 && x < q[2] + 30 && y > q[1] - 30 && y < q[3] + 30; },
    // 시험할 때 쓴다: 벌린 층의 이름표
    floorsOnScreen: () => stackHits.tags.map(({ f, rect }) => ({ id: f.id, ko: f.ko, rect: [...rect] })),
    // 시험할 때 쓴다: 지금 화면의 장소 표시.
    marksOnScreen: () => (hits.marks || []).map((m) => ({ ...m })),
    // 칠하기를 바꿨을 때 다시 그린다.
    redraw: () => draw(),
    // 시험할 때 쓴다: 지금 화면에 찍힌 부스 점(자리 · 크기 · 정식 여부 포함) · 갈 곳 번호 · 놓인 글자.
    boothsOnScreen: () => hits.booths.map(({ key, sx, sy, b }) => ({ key, sx, sy, x: b?.x, z: b?.z, w: b?.w, d: b?.d, official: !!b?.official, floor: b?.floor || null })),
    pinsOnScreen: () => hits.pins.map((p) => ({ ...p })),
    labelsOnScreen: () => ({ next: shown.next, nextRect: shown.nextRect, nextSize: LABEL + 2, band: shown.band, labels: shown.labels.map((l) => ({ ...l })) }),
    linesOnScreen: () => shown.lines.map((l) => ({ ...l })),
    // 시험할 때 쓴다: 지금 서 있는 점(내 자리 · 가는 곳 핀)의 화면 자리.
    dotsOnScreen: () => shownDots.map((d) => ({ ...d })),
    // 「나」의 모습을 정한다: { mode: 'still' | 'walk' | 'ride' | 'unknown', label, rough } 또는 null(점으로).
    setMe: (st) => { meState = st ? { step: meState?.step || 0, ...st } : null; if (!st) mePos = null; draw(); },
    // 「나」를 그 자리로 옮겨 그린다(옮겨 가는 동안 장면마다 부른다). step은 걸음(0 ~ 1), center면 보는 곳도 같이 옮긴다(크기 · 방향 · 기울기는 그대로). null이면 받은 자리로 되돌린다.
    moveMe: (at, { step = 0, center = false } = {}) => { mePos = at ? [at[0], at[1]] : null; if (meState) meState.step = step; if (at && center) { feel.stop(); cam.cx = at[0]; cam.cz = at[1]; } draw(); },
    // 시험할 때 쓴다: 지금 서 있는 「나」.
    meOnScreen: () => (shownMe ? { ...shownMe } : null),
    // 시험할 때 쓴다: 그 자리를 누르면 무엇이 열리나(열지는 않는다). floor는 그 자리의 캠퍼스 바닥.
    whatAt: (x, y) => { const hit = pickAt(x, y, hits); const floor = hits.campuses.find((c) => inPoly(x, y, c.poly))?.c.k || null; return { kind: hit?.kind || null, name: hit ? hit.id || hit.key || hit.p?.k || hit.c?.k : null, floor }; },
    // 시험할 때 쓴다: 장소 꼭대기 가운데의 화면 자리.
    screenOf: (k) => { const s = hits.shapes.find((x) => x.p.k === k); if (!s) return null; const top = s.polys[s.polys.length - 1]; return [top.reduce((a, p) => a + p[0], 0) / top.length, top.reduce((a, p) => a + p[1], 0) / top.length]; },
    cam,
  };
}
