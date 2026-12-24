// 폰에 한 번 넣는 정식 배치도: 층마다 부스 칸 · 벽 · 문 · 화장실 · 오르내리는 곳 · 입구의 진짜 자리가 든 파일 하나.
// 배치도는 저작권이 있는 자료라 이 저장소와 공개판에는 없다. 사람이 자기 폰에 넣고, 폰의 IndexedDB(web/idb.js의 plan)에만 남는다.
// 안 넣은 폰은 지금까지의 지도(짐작 자리) 그대로다. 여기는 읽기 · 셈만 있고 그리는 것은 지도(views/map.js · planview.js · map3d.js)가 한다.
//
// 파일의 꼴(v 1): { kind: 'ces-floorplan', v: 1, edition, got(받은 날), credit, buildings: { 건물: 이름 }, links: [[탈것, 층, x, z, 층, x, z, 짐작?]], floors: [층] }
//   층: { id, b(건물), lv(몇 층. 0 · 2.5도 된다), ko('2층'), places: [장소 기호], note(쉬운 말 한 줄), box, bg: [고리], lines: { wall · glass · air · door · step · esc · lift · rail: [줄] },
//         cols: [x, z, 반지름 …], booths: [[번호, 이름, 고리]], spots: [[무엇, x, z, 글?, 갈 층들?, 짐작?]], tags: [['room' | 'zone' | 'spot', 글, x, z]], walk?: 걸을 수 있는 자리 }
//   자리는 앱의 미터(x 동쪽 · z 남쪽)를 0.1m 정수로 적고, 고리와 줄은 첫 점 뒤로 앞 점과의 차이를 적는다.
//   층 잇기의 짐작: 'land' = 그 층에 짝 표시가 없어 내리는 자리를 같은 자리로 봄 · 'link' = 글 없이 같은 자리의 승강기라서 이음 · 'kind' = 계단인지 에스컬레이터인지 모름. 없으면 배치도의 글과 짝 표시에서 읽은 것이다.
//   표시의 짐작 1 = 갈 층들이 글이 아니라 같은 자리의 승강기에서 온 것이다.
//   walk: { x, z(왼쪽 위 귀, 미터), w, h(칸 수), cell(칸의 한 변, 미터), how: 'guess', bits } — 바닥에서 부스 칸과 벽을 빼고 문은 연 것. 칸 i = 줄 × w + 자리, bits의 i번째 비트(바이트마다 낮은 자리부터, base64)가 1이면 걸을 수 있다.
//     배치도에는 통로가 따로 그려져 있지 않아서 늘 짐작이다(직원만 다니는 곳 · 잠긴 문은 모른다). walk가 없는 층은 바닥 모양을 모르는 층이다.

import { floorOf, splitPlaces } from './floors.js';
import { run } from './idb.js';

export const MAX_PLAN_BYTES = 12 * 1024 * 1024;
const STORE = 'plan';

// 표시의 이름. 갈래(GROUPS)는 「화장실」 같은 찾기 칩 하나가 모으는 것이다.
export const SPOT_KO = { wcw: '여자 화장실', wcm: '남자 화장실', wca: '모두의 화장실', wcf: '가족 화장실', wc: '화장실', esc: '에스컬레이터', lift: '승강기', stair: '계단', step: '다른 층으로 가는 곳', bridge: '건너가는 길', door: '입구', food: '먹을 곳', info: '안내', aid: '구급', baby: '수유실', bag: '짐 맡기는 곳', bus: '버스 타는 곳', taxi: '택시 타는 곳' };
export const GROUPS = [
  { k: 'wc', ko: '화장실', kinds: ['wcw', 'wcm', 'wca', 'wcf', 'wc'] },
  { k: 'up', ko: '오르내리기', kinds: ['esc', 'lift', 'stair', 'step', 'bridge'] },
  { k: 'door', ko: '입구', kinds: ['door'] },
  { k: 'food', ko: '먹을 곳', kinds: ['food'] },
  { k: 'help', ko: '안내 · 구급', kinds: ['info', 'aid', 'baby', 'bag'] },
  { k: 'ride', ko: '타는 곳', kinds: ['bus', 'taxi'] },
];
export const VERTICAL = ['esc', 'lift', 'stair', 'step'];
const KINDS = new Set(Object.keys(SPOT_KO));

// 이 글이 배치도 파일인가(내 목록 JSON과 같은 「파일 고르기」로 들어온다). 처음 몇 글자만 본다.
export const looksLikePlan = (text) => /^\s*\{\s*"kind"\s*:\s*"ces-floorplan"/.test(String(text).slice(0, 200));

const isNum = Number.isFinite;
const LINK_GUESS = new Set(['land', 'link', 'kind']);
const nums = (a, min = 2) => Array.isArray(a) && a.length >= min && a.every(isNum);
const word = (s, max) => typeof s === 'string' && s.length <= max;

// 파일을 살핀다. { ok: true, doc } 또는 { ok: false, error(한 줄) }. 하나라도 꼴이 다르면 통째로 받지 않는다(반쯤 맞는 지도로 걷지 않게).
export function parsePlan(text) {
  const no = (error) => ({ ok: false, error });
  let doc;
  try { doc = typeof text === 'string' ? JSON.parse(text) : text; } catch { return no('배치도 파일이 끝까지 오지 않았어요. 다시 보내서 넣어요.'); }
  if (!doc || doc.kind !== 'ces-floorplan') return no('배치도 파일이 아니에요.');
  if (doc.v !== 1) return no('이 앱이 모르는 판의 배치도예요. 앱을 새로 고친 뒤 다시 넣어요.');
  if (!word(doc.got, 10) || !/^\d{4}-\d\d-\d\d$/.test(doc.got)) return no('배치도에 받은 날이 없어요.');
  if (!Array.isArray(doc.floors) || !doc.floors.length || doc.floors.length > 80) return no('배치도에 층이 없어요.');
  if (!doc.buildings || typeof doc.buildings !== 'object') return no('배치도에 건물 이름이 없어요.');
  const ids = new Set();
  for (const f of doc.floors) {
    const bad = (what) => no(`배치도의 ${word(f?.ko, 20) ? `${doc.buildings[f.b] || ''} ${f.ko}` : '어느 층'}에서 ${what}의 꼴이 달라요.`);
    if (!f || !word(f.id, 12) || ids.has(f.id) || !word(f.ko, 20) || !isNum(f.lv) || !word(doc.buildings[f.b], 60)) return bad('층 이름');
    ids.add(f.id);
    if (!Array.isArray(f.places) || !f.places.every((k) => /^[A-Z0-9_]{1,20}$/.test(k))) return bad('장소');
    if (!nums(f.box, 4)) return bad('둘레');
    if (!Array.isArray(f.bg) || !f.bg.every((r) => nums(r, 6))) return bad('바닥');
    if (!f.lines || !Object.values(f.lines).every((l) => Array.isArray(l) && l.every((r) => nums(r, 4)))) return bad('벽');
    if (!Array.isArray(f.booths) || !f.booths.every((b) => Array.isArray(b) && word(b[0], 60) && word(b[1], 400) && nums(b[2], 6))) return bad('부스');
    if (!Array.isArray(f.spots) || !f.spots.every((s) => Array.isArray(s) && word(s[0], 12) && isNum(s[1]) && isNum(s[2]) && (s[3] == null || word(s[3], 80)) && (s[4] == null || (Array.isArray(s[4]) && s[4].every(isNum))) && (s[5] == null || s[5] === 1))) return bad('표시');
    if (f.tags != null && !(Array.isArray(f.tags) && f.tags.every((t) => Array.isArray(t) && word(t[1], 120) && isNum(t[2]) && isNum(t[3])))) return bad('이름표');
    if (f.walk != null && !(typeof f.walk === 'object' && [f.walk.x, f.walk.z].every(isNum) && [f.walk.w, f.walk.h].every((n) => Number.isInteger(n) && n > 0 && n <= 4000) && f.walk.cell > 0 && typeof f.walk.bits === 'string' && f.walk.bits.length === Math.ceil(Math.ceil((f.walk.w * f.walk.h) / 8) / 3) * 4)) return bad('걷는 자리');
  }
  if (!Array.isArray(doc.links) || !doc.links.every((l) => Array.isArray(l) && KINDS.has(l[0]) && ids.has(l[1]) && ids.has(l[4]) && [l[2], l[3], l[5], l[6]].every(isNum) && (l[7] == null || LINK_GUESS.has(l[7])))) return no('배치도의 층 잇기가 맞지 않아요.');
  return { ok: true, doc };
}

// 앞 점과의 차이로 적은 0.1m 정수 → [[x, z], …] 미터
export function points(flat) {
  const out = [];
  let x = 0, z = 0;
  for (let i = 0; i + 1 < flat.length; i += 2) { x += flat[i]; z += flat[i + 1]; out.push([x / 10, z / 10]); }
  return out;
}
export const inRing = (x, z, ring) => {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, zi] = ring[i], [xj, zj] = ring[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) hit = !hit;
  }
  return hit;
};
const boxOf = (ring) => { const b = [Infinity, Infinity, -Infinity, -Infinity]; for (const [x, z] of ring) { if (x < b[0]) b[0] = x; if (z < b[1]) b[1] = z; if (x > b[2]) b[2] = x; if (z > b[3]) b[3] = z; } return b; };

// 걸을 수 있는 자리의 칸. { x, z, w, h, cell, how, at(x, z) → 걸을 수 있나 } 또는 null(모름)
function walkOf(g) {
  if (!g) return null;
  const raw = atob(g.bits);
  const bit = (i) => (raw.charCodeAt(i >> 3) >> (i & 7)) & 1;
  return { x: g.x, z: g.z, w: g.w, h: g.h, cell: g.cell, how: g.how || 'guess', bit, at: (x, z) => { const c = Math.floor((x - g.x) / g.cell), r = Math.floor((z - g.z) / g.cell); return c >= 0 && r >= 0 && c < g.w && r < g.h && bit(r * g.w + c) === 1; } };
}

// 살핀 파일 → 지도가 쓰는 꼴. 벽처럼 큰 줄은 처음 그릴 때 푼다(열 때 폰이 멈칫하지 않게).
export function openPlan(doc) {
  const floors = new Map();
  const booths = new Map(); // "장소|번호" → { x, z(칸 둘레의 가운데), w, d, ring, floor, official: true }
  const places = new Map(); // 장소 기호 → 층 기호들
  for (const f of doc.floors) {
    const lazy = new Map();
    const open = (k, make) => { if (!lazy.has(k)) lazy.set(k, make()); return lazy.get(k); };
    const floor = {
      id: f.id, b: f.b, lv: f.lv, ko: f.ko, places: f.places, note: f.note || '', box: f.box,
      get bg() { return open('bg', () => f.bg.map(points)); },
      lines: (k) => open(`l:${k}`, () => (f.lines[k] || []).map(points)),
      get cols() { return open('cols', () => { const o = []; const c = f.cols || []; for (let i = 0; i + 2 < c.length; i += 3) o.push([c[i] / 10, c[i + 1] / 10, c[i + 2] / 10]); return o; }); },
      booths: f.booths.map(([code, name, flat]) => { const ring = points(flat), b = boxOf(ring); return { code, name, ring, x: (b[0] + b[2]) / 2, z: (b[1] + b[3]) / 2, w: b[2] - b[0], d: b[3] - b[1], floor: f.id, official: true }; }),
      spots: f.spots.filter((s) => KINDS.has(s[0])).map((s, i) => ({ id: `${f.id}:${i}`, k: s[0], x: s[1] / 10, z: s[2] / 10, text: s[3] || '', to: s[4] || [], ...(s[5] ? { guess: true } : {}), floor: f.id })),
      get walk() { return open('walk', () => walkOf(f.walk)); },
      tags: (f.tags || []).map(([k, text, x, z]) => ({ k, text, x: x / 10, z: z / 10 })),
    };
    floors.set(f.id, floor);
    for (const p of f.places) {
      // 파일은 호텔을 옛 기호 하나(FONT · WYNN)로 적는다. 앱은 층마다 장소를 나눴으니(floors.js) 부스 글로 어느 장소인지 본다.
      const here = new Set();
      for (const b of floor.booths) { const k = floorOf(b.code, p); here.add(k); if (!booths.has(`${k}|${b.code}`)) booths.set(`${k}|${b.code}`, b); }
      for (const k of splitPlaces(p, here)) places.set(k, [...(places.get(k) || []), f.id]);
    }
  }
  // 퐁텐블로의 FONT는 4층 CES Foundry다. 이름 있는 부스가 가장 많은 층을 앞에 둔다(그 장소를 고르면 그 층이 켜진다).
  const count = (id, k) => floors.get(id).booths.filter((b) => b.name && booths.get(`${k}|${b.code}`) === b).length;
  if (places.has('FONT')) places.get('FONT').sort((a, b) => count(b, 'FONT') - count(a, 'FONT'));
  const buildings = Object.entries(doc.buildings).map(([k, ko]) => {
    const mine = [...floors.values()].filter((f) => f.b === k);
    const levels = [...new Set(mine.map((f) => f.lv))].sort((a, b) => a - b).map((lv) => { const list = mine.filter((f) => f.lv === lv); return { lv, ko: list[0].ko, floors: list.map((f) => f.id), note: [...new Set(list.map((f) => f.note).filter(Boolean))].join(' / ') }; });
    return { k, ko, levels, box: boxOf(mine.flatMap((f) => [[f.box[0], f.box[1]], [f.box[2], f.box[3]]])) };
  }).filter((b) => b.levels.length);
  const links = doc.links.map(([k, a, ax, az, b, bx, bz, guess]) => ({ k, a, at: [ax / 10, az / 10], b, to: [bx / 10, bz / 10], guess: guess || '' }));
  return { got: doc.got, edition: doc.edition || '', credit: doc.credit || '', floors, booths, places, links, buildings, buildingOf: new Map(buildings.map((b) => [b.k, b])) };
}

// 「2 · 3층으로」: 갈 층들의 이름. 그 건물에 있는 층은 그 이름(플라자층 · 2M층)으로, 배치도에 없는 층은 숫자로.
export function levelsText(plan, b, list) {
  if (!list?.length) return '';
  const names = list.map((lv) => plan.buildingOf.get(b)?.levels.find((l) => l.lv === lv)?.ko || `${lv}층`);
  return `${names.every((n) => /^\d+층$/.test(n)) ? `${names.map((n) => n.slice(0, -1)).join(' · ')}층` : names.join(' · ')}으로`;
}
// 표시 하나의 글: 「에스컬레이터 · 2층으로」 「입구 W1」 「여자 화장실」
export function spotText(plan, s) {
  const f = plan.floors.get(s.floor);
  if (s.k === 'door') return s.text ? `입구 ${s.text}` : '입구';
  if (s.k === 'bridge') return `${s.text}로 건너가는 길`;
  if (s.k === 'bus') return s.text || SPOT_KO.bus;
  const way = VERTICAL.includes(s.k) ? levelsText(plan, f?.b, s.to) : '';
  const to = way && s.guess ? `${way}(짐작)` : way;
  const name = s.k === 'step' ? '' : SPOT_KO[s.k];
  if (VERTICAL.includes(s.k) && !to) return [name || SPOT_KO.step, s.text || '어느 층으로 가는지는 모름'].join(' · ');
  return [name, to, s.text].filter(Boolean).join(' · ');
}

// 층 하나(건물 × 층 수)에 있는 것. 0이면 「없다」가 아니라 배치도에 적혀 있지 않은 것이다: 화면은 「모름」이라고 쓴다.
export function levelSpots(plan, b, lv, group) {
  const kinds = GROUPS.find((g) => g.k === group)?.kinds || [];
  const level = plan.buildingOf.get(b)?.levels.find((l) => l.lv === lv);
  return (level?.floors || []).flatMap((id) => plan.floors.get(id).spots.filter((s) => kinds.includes(s.k)));
}

// 층을 벌려 쌓을 때의 높이: 층 기호 → 고른 층(lv)에서 위아래로 몇 미터(고른 층은 0). 진짜 층 높이가 아니라, 위층이 아래층을 거의 가리지 않을 만큼(뒤쪽 3할까지만) 벌린 것이다.
// slope: 화면에서 높이 1m가 땅 몇 미터만큼 위로 보이나(보는 기울기의 cos ÷ sin).
export const STACK_MIN = 55;
export function stackOf(plan, b, lv, slope) {
  const levels = plan.buildingOf.get(b)?.levels || [];
  const span = levels.map((l) => { const list = l.floors.map((id) => plan.floors.get(id).box); return [Math.min(...list.map((q) => q[1])), Math.max(...list.map((q) => q[3]))]; });
  const at = [0];
  for (let i = 1; i < levels.length; i += 1) {
    const [z0, z1] = span[i - 1];
    at.push(at[i - 1] + Math.max(STACK_MIN, (span[i][1] - (z0 + (z1 - z0) * 0.3)) / slope));
  }
  const base = at[levels.findIndex((l) => l.lv === lv)] || 0;
  return new Map(levels.flatMap((l, i) => l.floors.map((id) => [id, at[i] - base])));
}

const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
// 한 건물의 이 층에서 저 층으로: 걸음이 가장 적은 차례, 같으면 지금 자리에서 덜 걷는 차례. 못 찾으면 null.
// 돌려주는 것: [{ k(탈것), from(층 기호), at: [x, z], to(층 기호), land: [x, z], guess }] (다른 건물로 건너가는 다리도 센다)
export function stepsBetween(plan, fromId, toId, at) {
  if (fromId === toId) return [];
  const RIDE = { esc: 0, lift: 15, stair: 25, step: 10, bridge: 0 }; // 같은 거리면 에스컬레이터부터
  const best = new Map([[fromId, { cost: 0, here: at, path: [] }]]);
  const queue = [fromId];
  while (queue.length) {
    queue.sort((a, b) => best.get(a).cost - best.get(b).cost);
    const id = queue.shift();
    const { cost, here, path } = best.get(id);
    if (id === toId) return path;
    for (const l of plan.links) {
      const [to, p, q] = l.a === id ? [l.b, l.at, l.to] : l.b === id ? [l.a, l.to, l.at] : [null];
      if (!to) continue;
      const c = cost + 120 + (here ? gap(here, p) : 0) + (RIDE[l.k] ?? 20) + (l.guess === 'link' ? 2000 : 0); // 짐작으로 이은 승강기보다 글에서 읽은 길이 먼저
      if (best.has(to) && best.get(to).cost <= c) continue;
      best.set(to, { cost: c, here: q, path: [...path, { k: l.k, from: id, at: p, to, land: q, guess: l.guess }] });
      if (!queue.includes(to)) queue.push(to);
    }
  }
  return null;
}
// 「2층으로 · 에스컬레이터」. 같은 층이면 ''. 오르내리는 곳을 모르면 「2층으로 · 오르내리는 곳은 모름」.
export function climbText(plan, fromId, toId, at) {
  const a = plan.floors.get(fromId), b = plan.floors.get(toId);
  if (!a || !b || a.b !== b.b || a.lv === b.lv) return '';
  const steps = stepsBetween(plan, fromId, toId, at);
  return `${b.ko}으로 · ${steps?.length ? [...new Set(steps.map((s) => SPOT_KO[s.k]))].join(' · ') + (steps.some((s) => s.guess === 'link') ? '(짐작)' : '') : '오르내리는 곳은 모름'}`;
}

// 가까운 곳 찾기: 지금 보는 층(건물 b · lv)의 것이 먼저(가까운 차례), 그다음 같은 건물의 다른 층(가까운 층 먼저).
// at이 없으면 거리를 세지 않고 적힌 차례로. 돌려주는 것: [{ spot, meters | null, same, climb }]
export function nearest(plan, group, b, lv, at) {
  const here = plan.buildingOf.get(b);
  if (!here) return [];
  const fromId = here.levels.find((l) => l.lv === lv)?.floors[0];
  const far = (s) => (at ? gap(at, [s.x, s.z]) : null);
  const order = [...here.levels].sort((p, q) => (p.lv === lv ? -1 : q.lv === lv ? 1 : Math.abs(p.lv - lv) - Math.abs(q.lv - lv) || p.lv - q.lv));
  return order.flatMap((l) => levelSpots(plan, b, l.lv, group).map((spot) => ({ spot, meters: far(spot), same: l.lv === lv, level: l, climb: l.lv === lv ? '' : climbText(plan, fromId, spot.floor, at) }))
    .sort((p, q) => (p.meters ?? 0) - (q.meters ?? 0)));
}

// ---- 폰에 두기 (IndexedDB ces2027의 plan 칸 하나) ----
export const loadPlanDoc = () => run(STORE, 'readonly', (s) => s.get('now')).then((v) => v || null);
export const savePlanDoc = (doc) => run(STORE, 'readwrite', (s) => s.put(doc, 'now')).then(() => true);
export const dropPlanDoc = () => run(STORE, 'readwrite', (s) => s.delete('now')).then(() => true);
