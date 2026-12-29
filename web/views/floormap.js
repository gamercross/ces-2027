// 층 지도(#/floormap): 폰에 넣은 지도 묶음(web/mappack.js)을 3D로 그린다. 건물의 층을 위아래로 벌려, 어느 층에 무엇이 있고 어디로 오르내리는지 한눈에 본다.
// 지도 묶음은 공식 플로어플랜을 받아 둔 것이라 저장소 · 공개판에는 없다. 안 넣은 폰에서는 「지도 파일 고르기」 한 줄만 보인다.
// 그리는 엔진은 MapLibre GL JS(vendor/maplibre, BSD 3-Clause)다. 이 화면을 열 때만 불러오고, 인터넷으로 아무것도 받지 않는다(묶음의 조각을 off:// 로 준다).
// 층 사이는 보기 쉽게 벌린 것이고 실제 높이가 아니다. 오르내리는 자리(에스컬레이터 · 승강기)는 세로 기둥으로 잇고, 짐작한 자리는 옅게 그린다.
// 동선 · 사람 이름은 그리지 않는다(묶음에 들어 있어도 읽지 않는다).
// 전시 날에는 층 단추 아래에 「다음 갈 곳」 한 줄이 선다(R107). 고른 회사 화면의 칸(R104)과 같은 것을 부른다(todaynext.js).
// 오늘 차례에 든 곳의 카드에는 「다녀왔어요」 · 「건너뛰어요」가 있다(R111). 적는 곳은 앱 지도의 차례 카드와 같다(store.js의 markStopSeen · markStopSkip).
// 차례를 다 돈 날에는 그 날로 고른 회사의 카드에도 「다녀왔어요」가 있다. 앱 지도의 길 안내에서 누르는 것과 같은 표시다(markInterestSeen). 고른 회사에는 「건너뛰어요」가 없다.

import { getCategories, getExhibitors } from '../data.js';
import { watchDayTurn } from '../dayturn.js';
import { cross, el } from '../dom.js';
import { hull, leash, merc } from '../mapfit.js';
import { getInterests, getNav, getStopsSeen, getStopsSkip, load, markInterestSeen, markStopSeen, markStopSkip, save, setNav, toggleInterest, whyNotSaved } from '../store.js';
import { todayIn } from '../nextup.js';
import { NEXT_KO, nextName, todayNext, todayPicks, todayStops } from '../todaynext.js';
import { T } from '../tokens.js';
import { KIND, backToApp, dropPack, noteShipId, openPack, packState, putPack, sameShip, shipped, takeShipped } from '../mappack.js';

const LIB = 'vendor/maplibre/maplibre-gl-csp.js';
const WORKER = 'vendor/maplibre/maplibre-gl-csp-worker.js';
export { KIND };
const GAP = 120; // 벌렸을 때 층 사이(미터). 실제 높이가 아니다.
const BEAR = -15, PITCH = 58;
const SLOW = 12000, WRONG = 3000; // 지도가 이만큼(밀리초) 안 열리면 앱 지도로 갈 길을 얹는다. 엔진이 오류를 알렸으면 더 일찍
const TWIST = (3 * Math.PI) / 180; // 두 손가락을 이만큼(3도) 돌리면 지도가 따라 돈다. 손 떨림만 거른다
const dayOf = (got) => (got ? `${Number(got.slice(5, 7))}/${Number(got.slice(8, 10))}` : '모름');

let libP = null, libAt = 0; // libAt: 엔진 파일을 기다리기 시작한 때(기다리는 중이 아니면 0)
let pieceNow = () => null;
function lib() {
  libP ||= new Promise((ok, no) => {
    libAt = Date.now();
    const done = () => {
      libAt = 0;
      const gl = window.maplibregl;
      gl.setWorkerUrl(new URL(WORKER, document.baseURI).href);
      gl.addProtocol('off', async (req) => {
        let k = req.url.slice(6);
        if (k.startsWith('sprite/')) k = k.replace('@2x', '');
        if (k.startsWith('g/')) { const p = k.split('/'); k = `g/${decodeURIComponent(p[1]).split(',')[0]}/${p[2].replace('.pbf', '')}`; }
        const d = pieceNow(k);
        if (req.type === 'json') return { data: d ? JSON.parse(new TextDecoder().decode(d)) : {} };
        return { data: d || new ArrayBuffer(0) };
      });
      ok(gl);
    };
    if (window.maplibregl) { done(); return; }
    const s = el('script', { src: LIB });
    s.addEventListener('load', done);
    s.addEventListener('error', () => { libP = null; libAt = 0; s.remove(); no(new Error('lib')); });
    document.head.append(s);
  });
  return libP;
}

// 전시사가 아직 정해지지 않은 칸(공식 지도의 on hold). 옅게 그려서 누르기 전에도 빈 칸인 줄 안다.
const EMPTY = ['==', ['coalesce', ['get', 'exhname'], ''], ''];
// 카드에 보일 것. p는 누른 칸의 속성, where는 건물(없으면 층). 묶음에 전시사의 분야 · 소개가 있으면 같이 보인다.
// 이름이 없는 칸은 「배정 전」이고, 더 일찍 받은 공식 목록에 이름이 있던 칸은 그 이름을 「짐작」으로 보인다(pack.listed가 그 목록을 받은 날).
// 묶음에 한국어로 옮긴 이름 · 소개(exh[id].ko)가 있으면 그것을 앞에 두고 원래 이름을 바로 아래에, 원래 소개는 orig로 같이 준다.
export const koNameOf = (meta, id) => String(meta.exh?.[id]?.ko?.name || '');
// 건물 이름: 한국어로 옮긴 것(viewNamesKo)이 있으면 그것, 없으면 받은 이름의 앞 세 마디.
export const hallOf = (meta, i) => String(meta.viewNamesKo?.[i] || '') || String(meta.viewNames?.[i] || '').split(', ').slice(0, 3).join(', ');
export function cardOf(meta, p, where, ko = {}) {
  const code = String(p.booth || p.id || '');
  const at = `${where} · 부스 ${code}`;
  const name = String(p.exhname || '');
  // 앱의 회사 목록에서 골라 왔는데 칸의 이름은 다른 곳일 때(여럿이 함께 쓰는 관): 고른 회사를 제목에, 칸의 이름과 목록을 받은 날을 아래에 둔다.
  const kn = koNameOf(meta, p.exhid);
  if (p.guest) return { title: String(p.guest.name), lines: [at, [kn || name, p.guest.day ? `${p.guest.day} 목록` : ''].filter(Boolean).join(' · ')].filter(Boolean), desc: '' };
  if (!name) {
    const day = /^\d{4}-(\d\d)-(\d\d)/.exec(String(meta.pack?.listed || ''));
    return p.listed ? { title: String(p.listed), lines: [`${at} · 짐작${day ? ` (${Number(day[1])}/${Number(day[2])} 목록)` : ''}`], desc: '' } : { title: `부스 ${code}`, lines: [`${at} · 배정 전`], desc: '' };
  }
  const e = meta.exh?.[p.exhid] || {};
  const cats = (Array.isArray(e.cats) ? e.cats : []).slice(0, 3).map((c) => ko[c] || c).join(' · ');
  const kd = String(e.ko?.desc || '');
  return { title: kn || name, lines: [kn ? name : '', at, cats].filter(Boolean), desc: kd || String(e.desc || ''), orig: kd ? String(e.desc || '') : '' };
}

// 회사 id(와 부스 번호)로 찾기 줄을 고른다. 그 회사의 줄 가운데 부스 번호가 맞는 줄이 먼저이고, 없으면 그 회사의 첫 줄.
// 그 회사의 줄이 없으면 부스 번호가 같은 줄(다른 이름의 칸: 여럿이 함께 쓰는 관)을 준다. 이 지도에 없으면 null.
export function rowOf(meta, { id, code = '' }) {
  const all = meta.search || [];
  const rows = id ? all.filter((r) => r[5] === id) : [];
  return rows.find((r) => String(r[1]) === code) || rows[0] || (code && all.find((r) => String(r[1]) === code)) || null;
}

// 고른 회사(★, 폰의 관심 목록)가 이 지도의 어느 칸인가. 묶음에 그 회사 이름의 칸이 있으면 그 칸들이고,
// 없으면 앱의 회사 목록(ex: id → 줄)에 적힌 부스 번호와 같은 칸 하나(여럿이 함께 쓰는 관)를 손님(guest)으로 준다. 이 지도에 없는 회사는 빠진다.
export function favRows(meta, ids, ex = null, day = '') {
  const by = new Map();
  for (const r of meta.search || []) { if (!r[5]) continue; if (!by.has(r[5])) by.set(r[5], []); by.get(r[5]).push(r); }
  const out = [];
  for (const id of ids) {
    if (by.has(id)) { out.push({ id, rows: by.get(id), guest: null }); continue; }
    const e = ex?.get(id);
    const row = e ? (e[7] || []).map((b) => rowOf(meta, { id: '', code: String(b).slice(0, String(b).lastIndexOf('@')) })).find(Boolean) : null;
    if (row) out.push({ id, rows: [row], guest: { id, name: String(e[1]), day } });
  }
  return out;
}
// 「다음 갈 곳」(R107)의 칸이 어느 회사의 것인가: 회사 id 또는 ''. 차례의 이름은 사람이 적은 것이라(퀄컴 · UNIUNI) 목록의 이름과 다를 수 있다.
// 그 부스를 쓰는 회사(앱 목록 ex의 줄과 묶음의 칸 이름) 가운데 적은 낱말이 다 든 회사가 하나면 그 회사, 없으면 부스를 혼자 쓰는 회사. 다만 적은 이름이 다른 부스의 회사와 맞으면 부스가 바뀐 것이라 비운다. 여럿이 함께 쓰는 관에서 모르면 비운다(관의 주인에게 붙이지 않는다).
export function firmAt(meta, row, name, ex) {
  const at = new Map((ex || []).filter((e) => (e[7] || []).some((b) => String(b).slice(0, String(b).lastIndexOf('@')) === String(row[1]))).map((e) => [e[0], String(e[1])]));
  if (row[5]) at.set(row[5], [at.get(row[5]), row[0], koNameOf(meta, row[5])].filter(Boolean).join(' '));
  const words = (s) => String(s).normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
  // 차례에는 이름 뒤에 부스 번호를 적기도 한다(「이름 (1003)」). 번호는 이름이 아니니 빼고 견준다.
  const want = words(name).filter((w) => w !== String(row[1]).toLowerCase()), fits = (n) => { const has = new Set(words(n)); return want.length > 0 && want.every((x) => has.has(x)); };
  const hits = [...at].filter(([, n]) => fits(n));
  if (hits.length === 1) return hits[0][0];
  if (!ex || at.size !== 1) return '';
  const moved = ex.some((e) => !at.has(e[0]) && fits(e[1])) || (meta.search || []).some((r) => r[5] && !at.has(r[5]) && (fits(r[0]) || fits(koNameOf(meta, r[5]))));
  return moved ? '' : [...at.keys()][0];
}
// ★를 세울 칸: 건물마다 칸이 셋까지는 칸마다, 더 많으면 첫 칸 하나.
export const favSpots = (rows) => placesOf(rows).flatMap((pl) => (pl.rows.length <= 3 ? pl.rows : [pl.rows[0]]));

// 찾기: 두 글자부터. 회사 이름(원래 이름 · 한국어로 옮긴 이름)에 그 글자가 들었거나 부스 번호가 같은 줄. s는 소문자로 다듬은 것.
export function findRows(meta, s) {
  if (String(s).length < 2) return [];
  return (meta.search || []).filter((r) => String(r[0]).toLowerCase().includes(s) || koNameOf(meta, r[5]).toLowerCase().includes(s) || String(r[1]).toLowerCase() === s);
}

// 찾은 줄을 회사마다 하나로 묶는다(칸이 여럿인 회사가 줄줄이 나오지 않게). 부스 번호로 찾은 줄은 그 칸 하나로 둔다.
export function hitsOf(meta, s) {
  const out = [], by = new Map();
  for (const r of findRows(meta, s)) {
    const key = r[5] && String(r[1]).toLowerCase() !== s ? r[5] : '';
    if (key && by.has(key)) { by.get(key).push(r); continue; }
    const rows = [r];
    if (key) by.set(key, rows);
    out.push(rows);
  }
  return out;
}
// 한 회사의 칸들을 건물마다 나눈다. 전시장의 번호 부스가 있는 건물이 먼저이고, 그다음은 칸이 많은 건물.
export function placesOf(rows) {
  const by = new Map();
  for (const r of rows) { if (!by.has(r[2])) by.set(r[2], []); by.get(r[2]).push(r); }
  const num = (rs) => Number(rs.some((r) => /^\d+$/.test(String(r[1]))));
  return [...by].map(([view, rs]) => ({ view, rows: rs })).sort((a, b) => num(b.rows) - num(a.rows) || b.rows.length - a.rows.length);
}
// 건물 한 곳의 줄: 칸이 셋까지는 번호를 적고, 더 많으면 몇 곳인지만.
export const placeLine = (meta, place) => `${hallOf(meta, place.view)} · 부스 ${place.rows.length <= 3 ? place.rows.map((r) => r[1]).join(' · ') : `${place.rows.length}곳`}`;
// 여러 칸이 한 화면에 들어오는 확대 정도. span은 칸들이 퍼진 길이(미터), px는 지도 칸의 짧은 변.
export const zoomFor = (span, px) => Math.max(15, Math.min(17.6, Math.log2((63200 * px * 0.5) / Math.max(span, 1))));

// 누른 자리에 걸린 것들에서 눈에 보이는 부스를 고른다. levels는 위층부터.
// 위층부터 그 층의 부스가 걸렸으면 그것이고, 부스 없이 그 층의 바닥판만 걸렸으면 아래층은 가려진 것이라 고르지 않는다(null).
export function topHit(feats, levels) {
  for (const lv of levels) {
    const booth = feats.find((f) => f.layer.id === `x-b${lv}`);
    if (booth) return booth;
    if (feats.some((f) => f.layer.id === `slab${lv}`)) return null;
  }
  return null;
}

// 묶음의 그림 규칙을 이 화면의 것으로 다듬는다: 동선 층(stops · route)은 빼고, 동선에 든 부스를 빼던 거름도 걷는다(모든 부스를 같은 꼴로). 장소 이름표는 누를 때만.
// 식사 자리의 점은 그리지 않는다: 공식 배치도의 식당 아이콘이 이미 있다. 자리 자료는 묶음(geo.ko)에 그대로 있다.
const NO_DOTS = ['4 식사'];
// 장소 자료(geo.ko)의 갈래. 숙소와 오가는 길은 이름을 달아 그린다: 'home' 숙소 · 'bus' 셔틀(타는 곳과 길) · 'rail' 모노레일 · 루프 · 트램 · 'walk' 걷는 길 · 'ride' 택시 타는 곳.
// 'off'는 그리지 않는다(식사 자리 · 공항 · 다른 호텔의 셔틀). 자료는 묶음에 그대로 있다. 묶음이 kind를 적었으면 그것을 쓰고, 없으면 이름과 묶음 이름으로 가른다.
// 어느 호텔이 숙소인지는 묶음에만 있다(저장소에 적지 않는다).
export function placeKind(p = {}) {
  if (p.kind) return String(p.kind);
  const n = String(p.name || ''), l = String(p.layer || '');
  if (NO_DOTS.includes(l) || /공항/.test(n) || /공항/.test(l)) return 'off';
  if (/^숙소/.test(n)) return 'home';
  if (/^도보/.test(n)) return 'walk';
  if (/모노레일|루프|트램/.test(n)) return 'rail';
  if (/셔틀|익스프레스/.test(n)) return 'bus';
  if (/택시|라이드셰어/.test(n)) return 'ride';
  return '';
}
// 숙소와 거기서 타는 것. home은 숙소의 점, stops는 숙소에서 700m 안의 셔틀 타는 곳, box는 숙소와 셔틀 길 · 타는 곳을 모두 담는 네모([서, 남, 동, 북]).
export function stayOf(features = []) {
  const kind = (f) => placeKind(f.properties), pt = (f) => f.geometry?.type === 'Point';
  const home = features.find((f) => pt(f) && kind(f) === 'home');
  if (!home) return null;
  const h = home.geometry.coordinates, far = (c) => Math.hypot((c[0] - h[0]) * 89900, (c[1] - h[1]) * 110574);
  const bus = features.filter((f) => kind(f) === 'bus');
  const all = [h, ...bus.flatMap((f) => (pt(f) ? [f.geometry.coordinates] : f.geometry?.type === 'LineString' ? f.geometry.coordinates : []))];
  const xs = all.map((c) => c[0]), ys = all.map((c) => c[1]);
  return { home, stops: bus.filter((f) => pt(f) && far(f.geometry.coordinates) < 700), box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
}
const K = ['coalesce', ['get', 'k'], ''];
const isPoint = ['==', ['geometry-type'], 'Point'];
const kindIn = (...ks) => ['in', K, ['literal', ks]];
const dataOf = (meta, s) => (typeof s?.data === 'string' && s.data[0] === '@' ? meta.geo?.[s.data.slice(1)] || { type: 'FeatureCollection', features: [] } : s?.data);
export function styleOf(meta) {
  const layers = meta.layers.filter((l) => !/^(stops|route)/.test(l.id) && (l.type === 'background' || meta.sources[l.source])).map((l) => {
    const c = { ...l };
    if (/^x-b\d+$/.test(c.id)) { delete c.filter; c.paint = { ...c.paint, 'fill-extrusion-color': ['case', EMPTY, T.none, c.paint?.['fill-extrusion-color'] ?? T.plain] }; }
    if (c.id === 'ko-lbl') c.layout = { ...c.layout, visibility: 'none' };
    // 숙소는 점 대신 이름표(「숙소」)로 세운다. 셔틀은 강조색, 모노레일 · 루프는 회색 하나, 그 밖의 점 · 선은 묶음의 색 그대로.
    if (c.id === 'ko-pts') { c.filter = ['all', c.filter || true, ['!', kindIn('off', 'home')]]; c.paint = { ...c.paint, 'circle-color': ['match', K, 'bus', T.accent, 'rail', T.transit, 'ride', T.shuttle, c.paint?.['circle-color'] ?? T.plain] }; }
    if (c.id === 'ko-lines') { c.filter = ['all', c.filter || true, ['!', kindIn('off', 'walk')]]; c.paint = { ...c.paint, 'line-color': ['match', K, 'bus', T.accent, 'rail', T.transit, c.paint?.['line-color'] ?? T.plain] }; }
    return c;
  });
  // 걷는 길은 점선으로, 타는 곳의 이름은 가까이 보면 뜬다(셔틀이 먼저, 역과 택시는 더 가까이에서). 장소 이름표(ko-lbl)는 그대로 숨긴다.
  // 이름은 맨 위에 그린다(층 판에 가리지 않게). 자리가 겹치면 셔틀 타는 곳의 이름이 남는다.
  const lbl = layers.find((l) => l.id === 'ko-lbl');
  if (lbl) {
    const at = layers.findIndex((l) => l.id === 'ko-pts'), src = lbl.source;
    const name = (id, minzoom, ...ks) => ({ id, type: 'symbol', source: src, minzoom, filter: ['all', isPoint, kindIn(...ks)],
      layout: { 'text-field': ['get', 'name'], 'text-font': lbl.layout?.['text-font'] || ['Open Sans Bold'], 'text-size': 12, 'text-offset': [0, 0.9], 'text-anchor': 'top', 'text-max-width': 9, 'text-optional': true },
      paint: { 'text-color': T.ink, 'text-halo-color': T.panel, 'text-halo-width': 1.6 } });
    layers.splice(at < 0 ? layers.length : at, 0, { id: 'fm-walk', type: 'line', source: src, filter: ['all', ['==', ['geometry-type'], 'LineString'], kindIn('walk')], layout: { 'line-cap': 'butt', 'line-join': 'round' }, paint: { 'line-color': T.transit, 'line-width': 3, 'line-dasharray': [1.2, 1.2] } });
    layers.push(name('fm-rail-lbl', 15, 'rail', 'ride'), name('fm-bus-lbl', 13.2, 'bus'));
  }
  const used = new Set(layers.map((l) => l.source));
  const sources = {};
  for (const [k, s] of Object.entries(meta.sources)) if (used.has(k)) sources[k] = s.type === 'geojson' ? { ...s, data: dataOf(meta, s) } : { ...s };
  // 범위 밖은 그리지 않는다(R113). 바탕 지도(자리를 적지 않은 조각 자료: 도시 전체가 들어 있다)의 층 바로 위를 바탕색으로 덮고, 전시장의 층은 그 위에 그대로 그린다.
  // 맨 위에 덮지 않는 까닭: 벌려 올린 위층은 기울여 보면 범위 밖의 땅 위에 겹쳐 보인다. 범위 밖에만 있는 장소(다른 행사 자리 등)는 자료에서 건너뛴다.
  const box = boundsOf(meta);
  if (box) {
    const base = layers.reduce((at, l, i) => (meta.sources[l.source]?.type === 'vector' && !meta.sources[l.source].bounds ? i : at), -1);
    const [w, s, e, n] = box;
    if (base >= 0) {
      sources['fm-out'] = { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]], [[w, s], [w, n], [e, n], [e, s], [w, s]]] } } };
      layers.splice(base + 1, 0, { id: 'fm-out', type: 'fill', source: 'fm-out', paint: { 'fill-color': layers.find((l) => l.type === 'background')?.paint?.['background-color'] ?? T.none, 'fill-antialias': false } });
    }
    const inside = (c) => (typeof c[0] === 'number' ? c[0] >= w && c[0] <= e && c[1] >= s && c[1] <= n : c.some(inside));
    if (lbl && sources[lbl.source]?.data?.features) sources[lbl.source] = { ...sources[lbl.source], data: { ...sources[lbl.source].data, features: sources[lbl.source].data.features.filter((f) => inside(f.geometry?.coordinates || [])) } };
  }
  // 장소 자료에 갈래(k)를 적어 준다. 묶음의 자료는 고치지 않는다.
  if (lbl && sources[lbl.source]?.data?.features) sources[lbl.source] = { ...sources[lbl.source], data: { ...sources[lbl.source].data, features: sources[lbl.source].data.features.map((f) => ({ ...f, properties: { ...f.properties, k: placeKind(f.properties) } })) } };
  const style = { version: 8, sources, layers };
  if (meta.index['sprite/sprite.json']) style.sprite = 'off://sprite/sprite';
  if (Object.keys(meta.index).some((k) => k.startsWith('g/'))) style.glyphs = 'off://g/{fontstack}/{range}.pbf';
  if (meta.light) style.light = meta.light;
  return style;
}
// 지도의 범위(R113): 전시장의 칸(모든 층)을 담는 네모에 여유(400m쯤)를 둔 것. 숙소가 든 묶음이면 숙소와 거기서 타는 셔틀 타는 곳까지 담는다.
// [서, 남, 동, 북]. 칸이 하나도 없는 묶음은 null(범위를 두지 않는다). 지도는 이 밖으로 옮겨지지 않고, 이 밖의 바탕 지도는 그리지 않는다.
const EDGE_M = 400;
export function boundsOf(meta) {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  const take = (c) => { if (typeof c?.[0] === 'number') { if (c[0] < w) w = c[0]; if (c[0] > e) e = c[0]; if (c[1] < s) s = c[1]; if (c[1] > n) n = c[1]; } else if (Array.isArray(c)) c.forEach(take); };
  for (const l of meta.layers) if (/^x-b\d+$/.test(l.id)) for (const f of dataOf(meta, meta.sources[l.source])?.features || []) take(f.geometry?.coordinates);
  if (!(w < e && s < n)) return null;
  const stay = stayOf(dataOf(meta, meta.sources.ko)?.features);
  if (stay) for (const f of [stay.home, ...stay.stops]) take(f.geometry.coordinates);
  const dy = EDGE_M / 110574, dx = EDGE_M / (111320 * Math.cos(((s + n) / 2) * Math.PI / 180));
  return [w - dx, s - dy, e + dx, n + dy];
}
// 층: 부스 층(x-b1 · x-b2 …)이 있는 층 번호와 그 층의 실제 높이.
export function floorsOf(meta) {
  return meta.layers.map((l) => /^x-b(\d+)$/.exec(l.id)).filter(Boolean).map((m) => Number(m[1])).sort((a, b) => a - b)
    .map((lv, i) => ({ lv, i, real: Number(meta.floor?.[lv]) || 0 }));
}
// 층의 바닥 높이: g가 0이면 실제 높이, 1이면 벌린 높이.
export const liftOf = (f, g) => f.real + (f.i * GAP - f.real) * g;

// 막힌 때에만 보이는, 앱 지도로 가는 길. 끝이 app인 주소는 다시 층 지도로 돌려지지 않는다. 폰에 묶음이 없으면 지도도 앱 지도로 되돌려 둔다.
const wayOut = (href) => el('a', { class: 'btn ghost fmap-out', href, text: '앱 지도 보기', onclick: () => { packState().then((kept) => { if (!kept) backToApp(); }); } });

// 실린 묶음을 받는다. 받는 중에 앱 지도에 다녀와도 처음부터 다시 받지 않고, 받던 것을 이어 본다. 드나드는 사이에 이미 다 받아 넣었으면 그것을 쓴다.
let taking = null;
async function takeOnce(ship, said) {
  if (!taking && sameShip(await packState(), ship) !== 'differ') return { ok: true };
  if (!taking) {
    const mine = taking = { on: new Set() };
    mine.done = takeShipped(ship, (got) => { for (const f of mine.on) f(got); }).finally(() => { taking = null; });
  }
  taking.on.add(said);
  return taking.done;
}

// 넣는 곳. ship(이 배포에 실린 묶음)이 있으면 「지도 받기」가 먼저 온다. 받기를 시작하는 함수를 돌려준다(없으면 null).
// out: 앱 지도로 가는 주소. 지도 탭이 층 지도인데 보일 지도가 없는 때(받는 동안 · 못 받은 때)에만 준다.
function intake(root, { said = '', ship = null, open = () => viewer(root), out = '' } = {}) {
  const status = el('p', { class: 'note', role: 'status', text: said });
  const file = el('input', { type: 'file', accept: '.html,.htm,.gz,text/html,application/gzip', class: 'file-hidden', tabindex: '-1', 'aria-label': '지도 파일 고르기' });
  const pick = el('button', { class: ship ? 'btn ghost' : 'btn', type: 'button', text: '지도 파일 고르기', onclick: () => file.click() });
  const mb = (n) => Math.max(1, Math.round(n / 1e6));
  const get = ship ? el('button', { class: 'btn fmap-get', type: 'button', text: `지도 받기 (${mb(ship.bytes)}MB)` }) : null;
  const busy = (on) => { pick.disabled = on; if (get) get.disabled = on; root.dataset.state = on ? 'busy' : 'empty'; };
  const done = (res) => {
    // 받는 사이에 이 화면을 떠났다: 보던 화면은 그대로 두고, 다음에 지도를 열 때부터 층 지도다.
    if (!root.isConnected) { if (res.ok && load(KIND, '') !== 'cant') save(KIND, 'pack'); return; }
    if (!res.ok) { busy(false); status.textContent = res.error; return; }
    open();
  };
  file.addEventListener('change', async () => {
    const f = file.files?.[0];
    file.value = '';
    if (!f) return;
    busy(true);
    status.textContent = '넣는 중이에요. 30초쯤 걸려요.';
    done(await putPack(f));
  });
  const take = get ? async () => {
    if (root.dataset.state === 'busy') return;
    busy(true);
    status.textContent = '지도를 받는 중이에요';
    done(await takeOnce(ship, (got) => { status.textContent = `지도를 받는 중이에요 · ${mb(got)} / ${mb(ship.bytes)}MB`; }));
  } : null;
  if (get) get.addEventListener('click', take);
  root.dataset.state = 'empty';
  root.replaceChildren(el('div', { class: 'fmap-empty stack' },
    el('h1', { text: '층 지도' }),
    el('p', { class: 'note', text: ship ? '지도를 한 번 받으면 층마다의 부스를 인터넷 없이 봐요. 받은 것은 이 폰에만 남아요.' : '지도 파일을 한 번 넣으면 층마다의 부스를 인터넷 없이 봐요. 파일은 이 폰에만 남아요.' }),
    el('div', { class: 'actions' }, get, pick, out ? wayOut(out) : null),
    file, status));
  return take;
}

// 화면에 붙을 때까지 기다린다(200장면까지). size를 주면 그 칸에 너비가 생길 때까지.
async function attached(root, size = null) {
  for (let i = 0; i < 200 && !(root.isConnected && (!size || size.clientWidth)); i++) await new Promise((r) => requestAnimationFrame(r));
}

// 지도를 연다. 겉은 맞는데 속이 깨진 묶음이면 말없이 멈추지 않고, 한 줄로 알리고 앱 지도로 갈 길을 둔다.
const BROKEN = '지도 파일의 속이 깨져 그리지 못했어요. 앱 지도로 보거나 지도 파일을 다시 넣어요.';
const viewer = (root, opts = {}) => {
  const wait = waiting(root, opts.out || '#/map/app');
  return draw(root, opts, wait).then((on) => { if (!on) wait.stop(); }, (e) => { wait.stop(); return broken(root, opts, e); });
};
// 여는 동안을 지켜본다. 엔진 파일을 기다릴 때부터 센다. 오래 안 열리면 한 줄과 앱 지도로 갈 길을 얹고, 늦게라도 열리면 걷는다. 느린 폰일 수도 있으니 여는 일은 멈추지 않는다.
// 엔진 파일을 기다리다 나갔다 오면 처음부터 다시 세지 않는다. 화면을 떠나면 그친다(onGone).
function waiting(root, out) {
  const from = Date.now();
  let due = (libAt || from) + SLOW, text = '지도가 아직 열리지 않아요. 기다리거나 앱 지도로 봐요.', told = false, seen = false, stuck = null;
  const gone = () => { seen ||= root.isConnected; return seen && !root.isConnected; };
  const w = {
    onGone: () => {}, gone,
    stuck: () => !!stuck,
    stop: () => clearInterval(tick),
    // 엔진이 오류를 알렸다. 묶음 탓인지 느린 탓인지는 모르니 조금만 더 기다린다.
    trouble: () => { if (told || root.dataset.state === 'ready') return; told = true; due = Math.min(due, Date.now() + WRONG); text = '지도를 여는 데 문제가 있어요. 기다려도 안 열리면 앱 지도로 봐요.'; },
    opened: () => { due = Infinity; if (stuck) { stuck.remove(); stuck = null; save(KIND, 'pack'); } },
  };
  const tick = setInterval(() => {
    if (gone() || (!seen && Date.now() - from > SLOW)) { w.stop(); w.onGone(); return; }
    if (!seen || stuck || Date.now() < due) return;
    save(KIND, '');
    stuck = el('div', { class: 'fmap-stuck panel stack' }, el('p', { class: 'note', role: 'status', text }), wayOut(out));
    root.append(stuck);
  }, 700);
  return w;
}
async function broken(root, opts, e) {
  console.error(e);
  root.fmap?.close();
  await attached(root);
  if (!root.isConnected) return; // 여는 사이에 이 화면을 떠났다: 묶음 탓이 아닐 수 있다
  save(KIND, ''); // 지도 탭의 지도는 앱 지도로. 새 묶음을 넣어 열리면 다시 층 지도가 된다
  intake(root, { said: BROKEN, open: () => viewer(root, opts), out: opts.out || '#/map/app' });
}

// 지도를 띄웠으면 true. 넣는 곳이나 다른 화면으로 넘겼으면 아무것도 주지 않는다.
async function draw(root, opts, wait) {
  const { at = null, miss = () => {}, giveUp = () => {}, out = '#/map/app' } = opts;
  const again = () => viewer(root, opts);
  root.dataset.state = 'opening';
  root.replaceChildren(el('p', { class: 'note fmap-wait', role: 'status', text: '지도를 여는 중이에요' }));
  let gl, pack;
  try { [gl, pack] = await Promise.all([lib(), openPack()]); } catch { gl = null; }
  if (wait.gone()) return; // 기다리는 사이에 이 화면을 떠났다
  if (!gl) { intake(root, { said: '지도 그리는 조각을 받지 못했어요. 인터넷이 될 때 한 번 다시 열어요.', open: again, out }); return; }
  if (!pack) { const had = await packState(); save(KIND, ''); intake(root, { said: had ? '넣어 둔 지도 파일을 읽지 못했어요. 다시 넣어요.' : '넣어 둔 지도가 폰에 남아 있지 않아요. 다시 넣어요.', open: again, out }); return; }
  const { meta, piece, info } = pack;
  // 회사를 골라 지도로 온 길(#/floormap/at/…): 이 지도에 그 회사의 칸이 없으면(호텔 방 등) 그리지 않고 넘긴다.
  let atRow = at ? rowOf(meta, at) : null;
  let guest = null;
  if (at && atRow?.[5] !== at.id) {
    // 묶음에 그 회사 이름의 칸이 없다: 여럿이 함께 쓰는 관 안일 수 있다. 앱의 회사 목록에 적힌 부스 번호로 그 칸을 찾는다.
    const doc = await getExhibitors().catch(() => null);
    const ex = doc?.ex?.find((r) => r[0] === at.id);
    if (ex) {
      atRow ||= (ex[7] || []).map((b) => rowOf(meta, { id: '', code: String(b).slice(0, String(b).lastIndexOf('@')) })).find(Boolean) || null;
      if (atRow) guest = { id: at.id, name: String(ex[1]), day: doc.fetchedAt ? dayOf(doc.fetchedAt) : '' };
    }
  }
  if (at && !atRow) { miss(); return; }
  const fromFile = !!(await packState())?.name; // 사람이 파일로 넣은 지도인가(이 배포에서 받은 지도는 이름이 없다)
  if (!wait.stuck()) save(KIND, 'pack'); // 나갈 길을 얹은 뒤면 다 열렸을 때 적는다
  pieceNow = piece;
  const floors = floorsOf(meta);
  const st = { lv: 0, gap: 1, g: 1, find: null };
  const zOf = (lv) => { const f = floors.find((x) => x.lv === lv); return f ? liftOf(f, st.g) : 0; };

  const mapBox = el('div', { class: 'fmap-map', role: 'group', 'aria-roledescription': '지도', 'aria-label': `층 지도. 공식 배치도, 받은 날 ${dayOf(info.got)}` });
  const tags = el('div', { class: 'fmap-tags' });
  const q = el('input', { class: 'fmap-q', type: 'search', placeholder: '회사 · 부스 번호', 'aria-label': '회사나 부스 번호로 찾기', autocomplete: 'off', enterkeyhint: 'search' });
  const hits = el('div', { class: 'fmap-hits', hidden: true });
  const segs = el('div', { class: 'segs fmap-floors', role: 'group', 'aria-label': '층 고르기' });
  const gapBtn = el('button', { class: 'seg fmap-gap', type: 'button', text: '벌리기', 'aria-pressed': 'true', 'aria-label': '층 벌려 보기' });
  const card = el('div', { class: 'fmap-card panel', hidden: true });
  const nextLine = el('a', { class: 'fmap-next', hidden: true });
  // 숙소가 든 묶음이면 지도 위에 「숙소」 이름표가 선다(아래 buildTags). 누르면 숙소와 거기서 타는 셔틀이 카드에 뜬다.
  const stay = stayOf(dataOf(meta, meta.sources.ko)?.features);
  // 지도의 얼굴에는 지도와 찾기 · 층만 둔다(R112): 이 지도가 앱의 지도라서 다른 지도로 건너가는 단추가 없고, 출처와 받은 날은 작은 정보 단추 안에 있다.
  const drop = el('button', { class: 'btn ghost', type: 'button', text: '지도 파일 빼기' });
  const more = el('details', { class: 'more fmap-more' },
    el('summary', { 'aria-label': '지도 정보' }, el('span', { class: 'fmap-i', 'aria-hidden': 'true', text: 'i' }), el('span', { class: 'fmap-new' })),
    el('p', { class: 'note fmap-got', text: `공식 배치도 · 받은 날 ${dayOf(info.got)}` }),
    el('p', { class: 'note', text: `${info.credit || 'CES 공식 플로어플랜'} · © OpenStreetMap 기여자. 층 사이는 보기 쉽게 벌린 것이고 실제 높이가 아니에요. 세로 기둥은 오르내리는 곳이고, 옅은 기둥은 짐작한 자리예요.${stay ? ' 색이 있는 선은 CES 셔틀, 회색 선은 모노레일과 루프, 점선은 걷는 길이에요. 셔틀 길과 걷는 길은 도로를 따라 그린 짐작이에요.' : ''}${meta.pack?.ko ? ` 한국어 이름과 소개는 기계가 옮긴 것이라(${dayOf(String(meta.pack.ko))}) 원래 글과 다를 수 있어요.` : ''}` }),
    // 여는 지도는 늘 이것이다(앱 지도를 골라 두지는 않는다). 사람이 파일로 넣은 지도만 뺄 수 있다: 빼면 지도를 넣기 전으로 돌아간다.
    fromFile ? el('div', { class: 'actions' }, drop) : null);
  root.replaceChildren(mapBox, tags, el('div', { class: 'fmap-top' }, q, hits, el('div', { class: 'fmap-bar' }, segs, gapBtn), nextLine), card, more, ...root.querySelectorAll('.fmap-stuck'));
  drop.addEventListener('click', async () => { await dropPack().catch(() => {}); save(KIND, ''); root.fmap?.close(); intake(root, { said: '지도 파일을 뺐어요.' }); });

  // 지도 칸이 화면에 붙은 뒤에 만든다(크기를 알아야 한다).
  await attached(root, mapBox);
  if (!root.isConnected) return;
  const cam = (() => { try { return JSON.parse(sessionStorage.getItem('ces2027.fmapCam') || 'null'); } catch { return null; } })();
  const start = cam || meta.pack?.start || { center: [-115.1518, 36.1325], zoom: 15.6 };
  let map;
  // 가장 멀리 물러났을 때 들어와야 하는 것(R115): 보이는 층의 칸 전부, 숙소의 이름표, 숙소에서 타는 셔틀 타는 곳.
  const box = boundsOf(meta);
  const edges = floors.map((f) => { const out = []; const take = (c) => { if (typeof c?.[0] === 'number') out.push(merc(c)); else if (Array.isArray(c)) c.forEach(take); }; for (const b of dataOf(meta, meta.sources[meta.layers.find((l) => l.id === `x-b${f.lv}`)?.source])?.features || []) take(b.geometry?.coordinates); return { f, pts: hull(out) }; });
  // 가리지 않는 자리: 찾기 · 층 단추 · 「다음 갈 곳」 줄의 아래. 정보 단추(ⓘ)는 세운 화면에서는 그 위까지, 눕힌 화면에서는 그 오른쪽부터 쓴다(높이가 모자라다).
  // 「다음 갈 곳」 줄은 카드가 열리면 비키지만 닫으면 돌아오므로, 섰던 높이(nextH, paintNext가 잰다)를 비워 둔다.
  let nextH = 0;
  const roomOf = (w, h) => {
    const gap = 8, tops = [q, gapBtn].map((n) => n.offsetHeight);
    if (nextH) tops.push(nextH);
    const top = q.getBoundingClientRect().top - mapBox.getBoundingClientRect().top + tops.reduce((a, b) => a + b + gap, 0), i = 44 + 2 * gap;
    return w > h ? [i, top, w - gap, h - gap] : [gap, top, w - gap, h - i];
  };
  const scene = () => {
    const w = mapBox.clientWidth, h = mapBox.clientHeight, at = map?.getCenterElevation() || 0;
    const pts = edges.filter((x) => !st.lv || x.f.lv === st.lv).flatMap((x) => x.pts.map((m) => ({ m, up: liftOf(x.f, st.g) + 4 - at })));
    if (stay) { const t = tags.querySelector('.fmap-home'), tw = t?.offsetWidth || 48, th = t?.offsetHeight || 28; pts.push({ m: merc(stay.home.geometry.coordinates), up: -at, side: true, pad: [18, 14, tw - 18, th - 14] }, ...stay.stops.map((f) => ({ m: merc(f.geometry.coordinates), up: -at, side: true }))); }
    return { pts, view: { w, h, bearing: map?.getBearing() ?? start.bearing ?? BEAR, pitch: map?.getPitch() ?? start.pitch ?? PITCH }, room: roomOf(w, h), most: (meta.pack?.start?.zoom ?? 15.6) - 1 };
  };
  const held = box ? leash({ box, scene, zoomNow: () => map?.getZoom() ?? start.zoom, again: () => map.setTransformConstrain(tie()) }) : null;
  const tie = () => (c, z) => { const t = held.hold(c, z); return { center: new gl.LngLat(t.lng, t.lat), zoom: t.zoom }; };
  const hold = held && tie();
  try {
    map = new gl.Map({ container: mapBox, style: styleOf(meta), center: start.center, zoom: start.zoom, bearing: start.bearing ?? BEAR, pitch: start.pitch ?? PITCH, maxPitch: 72, maxZoom: 21, minZoom: 9, attributionControl: false,
      ...(held ? { transformConstrain: hold } : {}), // 가운데는 전시장(과 숙소) 둘레 밖으로 옮겨지지 않고(R113), 끝까지 멀어지면 다 들어온다(R115)
      localIdeographFontFamily: "'Apple SD Gothic Neo','Malgun Gothic','Noto Sans KR',sans-serif" });
  } catch (e) {
    if (!/webgl/i.test(String(e?.message))) throw e; // 폰이 아니라 묶음 탓이다(시작 자리가 숫자가 아니다 …)
    save(KIND, 'cant'); if (at) miss(); else giveUp(); return; // 이 폰은 층 지도를 그리지 못한다: 적어 두고 앱 지도로 보낸다
  }
  map.setCenterClampedToGround(false); // 위층의 부스로 갈 때 그 높이를 가운데에 둔다
  // 두 손가락으로 벌리면서 돌리면 키우기와 돌리기가 함께 된다. 지도 엔진은 손가락이 원둘레로 25px(160px 벌렸을 때 18도쯤) 돌 때까지
  // 돌리기를 버려서, 키우는 동안에는 방향이 거의 안 바뀌었다. 그 문턱만 낮춘다. 엔진의 안쪽 이름이 바뀌면 엔진의 문턱 그대로 돈다.
  const twist = map.touchZoomRotate?._touchRotate;
  if (twist && typeof twist._isBelowThreshold === 'function') {
    twist._isBelowThreshold = function (v) { const s = this._startVector; return !!s && Math.abs(Math.atan2(v.x * s.y - v.y * s.x, v.x * s.x + v.y * s.y)) < TWIST; };
  }
  // 그리던 지도를 내린다. 보던 자리는 적어 두어 다시 열 때 이어 본다.
  const close = () => {
    wait.stop();
    if (root.fmap?.map === map) root.fmap = null;
    try { const c = map.getCenter(); sessionStorage.setItem('ces2027.fmapCam', JSON.stringify({ center: [c.lng, c.lat], zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch() })); } catch { /* 못 남겨도 된다 */ }
    map.remove();
  };
  if (held) map.on('move', held.moved);
  root.fmap = { map, close, far: held?.end, fit: held?.moved };
  wait.onGone = close;
  map.on('error', (e) => { console.error(e.error || e); wait.trouble(); });

  // 묶음의 작은 그림(화장실 · 에스컬레이터 표시 …)
  const imgs = {};
  await Promise.all(Object.entries(meta.imgs || {}).map(async ([id, o]) => { const d = piece(`ri/${id}`); if (!d) return; try { imgs[id] = { bmp: await createImageBitmap(new Blob([d], { type: 'image/png' })), o }; } catch { /* 그림 하나는 없어도 된다 */ } }));
  const addImgs = () => { for (const [id, r] of Object.entries(imgs)) if (!map.hasImage(id)) { try { map.addImage(id, r.bmp, r.o); } catch { /* 이미 있다 */ } } };
  map.on('styleimagemissing', (e) => { if (map.hasImage(e.id)) return; const r = imgs[e.id]; if (r) map.addImage(e.id, r.bmp, r.o); else map.addImage(e.id, { width: 1, height: 1, data: new Uint8Array(4) }); });

  // 높이가 있는 점을 화면 자리로(층 이름표 · 찾은 곳 표시)
  let M = null;
  const cap = { id: 'fm-cap', type: 'custom', renderingMode: '3d', onAdd() {}, render(_, args) { M = args?.defaultProjectionData?.mainMatrix || args?.modelViewProjectionMatrix || null; } };
  const project = (lng, lat, alt) => {
    if (!M) { const p = map.project([lng, lat]); return [p.x, p.y, 1]; }
    const mc = gl.MercatorCoordinate.fromLngLat([lng, lat], alt || 0), v = [mc.x, mc.y, mc.z, 1], c = [0, 0, 0, 0];
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) c[i] += M[j * 4 + i] * v[j];
    return [(c[0] / c[3] + 1) / 2 * tags.clientWidth, (1 - c[1] / c[3]) / 2 * tags.clientHeight, c[3]];
  };

  // 층 판의 네 귀: 가는 기둥을 세우고 층 이름표를 단다.
  const plates = [];
  const slabs = dataOf(meta, meta.sources.slabs);
  for (const f of slabs?.features || []) {
    const lv = Number(f.properties.featureLevel);
    if (lv < 2 || !floors.some((x) => x.lv === lv)) continue;
    for (const poly of f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates) {
      const a = (-BEAR * Math.PI) / 180, kx = Math.cos((36.13 * Math.PI) / 180);
      const uv = poly[0].map((p) => { const x = p[0] * kx, y = p[1]; return [x * Math.cos(a) + y * Math.sin(a), -x * Math.sin(a) + y * Math.cos(a), p]; });
      const pick = (g) => uv.reduce((m, p) => (g(p) > g(m) ? p : m))[2];
      const w = (Math.max(...uv.map((p) => p[0])) - Math.min(...uv.map((p) => p[0]))) * 110574;
      if (w > 45) plates.push({ lv, w, at: [pick((p) => p[0] + p[1]), pick((p) => p[0] - p[1]), pick((p) => -p[0] + p[1]), pick((p) => -p[0] - p[1])] });
    }
  }
  const sq = (c, r) => { const x = r / 89900, y = r / 110574; return [[[c[0] - x, c[1] - y], [c[0] + x, c[1] - y], [c[0] + x, c[1] + y], [c[0] - x, c[1] + y], [c[0] - x, c[1] - y]]]; };
  const near = (a, b) => Math.hypot((a[0] - b[0]) * 89900, (a[1] - b[1]) * 110574);
  const fc = (features) => ({ type: 'FeatureCollection', features });
  const rises = (Array.isArray(meta.rises) ? meta.rises : []).filter((r) => Array.isArray(r) && floors.some((x) => x.lv === r[3]) && floors.some((x) => x.lv === r[4]));
  const byLv = (key, add = 0) => ['match', ['get', key], ...floors.flatMap((f) => [f.lv, liftOf(f, st.g) + add]), 0];

  let pins = [];
  // 고른 회사(★): 폰의 관심 목록(목록 화면의 ★와 같은 것). 묶음에 이름이 없는 회사를 골라 둔 폰에서만 앱의 회사 목록을 읽는다.
  let favList = [], exDoc = null;
  const loadFavs = async () => {
    const ids = getInterests().map((it) => it.id);
    const named = new Set((meta.search || []).map((r) => r[5]));
    if (!exDoc && ids.some((id) => !named.has(id))) exDoc = await getExhibitors().catch(() => null);
    favList = favRows(meta, ids, exDoc ? new Map(exDoc.ex.map((r) => [r[0], r])) : null, exDoc?.fetchedAt ? dayOf(exDoc.fetchedAt) : '');
    if (root.dataset.state === 'ready') { buildTags(); paintSame(); }
  };
  const place = () => {
    for (const p of pins) {
      const [x, y, w] = project(p.c[0], p.c[1], p.lv ? zOf(p.lv) + (p.up || 0) : 0);
      const hide = !(w > 0) || (p.tag && map.getZoom() < 14.6);
      p.el.hidden = hide;
      if (!hide) p.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
    }
  };
  const buildTags = () => {
    tags.replaceChildren(); pins = [];
    const seen = Object.fromEntries(floors.map((f) => [f.lv, []]));
    const tag = (lv, at) => {
      if (!seen[lv] || seen[lv].some((p) => near(p, at) < 260)) return;
      seen[lv].push(at);
      const b = el('button', { class: `fmap-tag${st.lv && st.lv !== lv ? ' dim' : ''}`, type: 'button', text: `${lv}층`, onclick: () => setLv(st.lv === lv ? 0 : lv) });
      tags.append(b); pins.push({ el: b, c: at, lv, tag: true });
    };
    if (st.gap && !st.lv) for (const p of [...plates].sort((a, b) => b.w - a.w)) { tag(p.lv, p.at[3]); tag(floors[0].lv, p.at[3]); }
    // 숙소의 이름표. 멀리서도 보이고, 누르면 숙소와 거기서 타는 셔틀이 카드에 뜬다.
    if (stay) { const b = el('button', { class: 'fmap-tag fmap-home', type: 'button', text: '숙소', onclick: () => showStay() }); tags.append(b); pins.push({ el: b, c: stay.home.geometry.coordinates }); }
    // 찾은 곳. 칸이 여럿인 회사는 칸마다 하나씩(넷부터는 번호 없이 점으로), 고른 층이 있으면 그 층의 것만.
    if (st.find) {
      const all = st.find.many || [st.find], dot = all.length > 3;
      for (const f of all) { if (st.find.many && st.lv && f.lv !== st.lv) continue; const b = el('div', { class: `fmap-pin${dot ? ' dot' : ''}`, text: dot ? '' : f.n }); tags.append(b); pins.push({ el: b, c: f.c, lv: f.lv, up: 5 }); }
    }
    // 고른 회사의 ★(R106). 찾아서 표시가 선 칸에는 겹쳐 세우지 않는다. 누르면 그 회사가 열린다.
    const found = st.find ? st.find.many || [st.find] : [];
    // 여럿이 함께 쓰는 관에서 여럿을 골랐으면 ★ 하나에 수를 적는다(겹쳐 서면 맨 위 하나만 눌린다). 누르면 첫 회사가 열리고, 나머지는 그 카드의 아래에 있다(paintSame).
    const spots = new Map();
    for (const f of favList) for (const r of favSpots(f.rows)) { const k = `${r[3]},${r[4]}`; spots.set(k, [...(spots.get(k) || []), { f, r }]); }
    for (const at of spots.values()) {
      const { f, r } = at[0], lv = lvOfView(r[2]);
      if ((st.lv && lv !== st.lv) || found.some((x) => x.c[0] === r[3] && x.c[1] === r[4])) continue;
      const many = at.length > 1;
      const b = el('button', { class: `fmap-fav-pin${many ? ' many' : ''}`, type: 'button', text: many ? `★${at.length}` : '★', 'aria-label': `고른 회사 ${many ? `${at.length}곳: ` : ''}${at.map((x) => favName(x.f, x.r)).join(', ')}`, onclick: () => goFav(f, r) });
      tags.append(b); pins.push({ el: b, c: [r[3], r[4]], lv, up: 5 });
    }
    place();
  };
  const paint = () => {
    for (const f of floors) {
      const z = liftOf(f, st.g), on = !st.lv || st.lv === f.lv;
      if (f.i > 0) {
        if (map.getLayer(`slab${f.lv}`)) { map.setPaintProperty(`slab${f.lv}`, 'fill-extrusion-base', z - 0.8); map.setPaintProperty(`slab${f.lv}`, 'fill-extrusion-height', z); map.setPaintProperty(`slab${f.lv}`, 'fill-extrusion-opacity', 0.88); map.setLayoutProperty(`slab${f.lv}`, 'visibility', on ? 'visible' : 'none'); }
        map.setPaintProperty(`x-b${f.lv}`, 'fill-extrusion-base', z); map.setPaintProperty(`x-b${f.lv}`, 'fill-extrusion-height', z + 4);
      }
      map.setLayoutProperty(`x-b${f.lv}`, 'visibility', on ? 'visible' : 'none');
    }
    const ground = !st.lv || st.lv === floors[0].lv;
    for (const id of ['icon_Points', 'label_Points', 'boothLabel_Points']) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', ground ? 'visible' : 'none');
    const stack = !st.lv && st.g > 0.05;
    map.setLayoutProperty('fm-posts', 'visibility', stack ? 'visible' : 'none');
    map.setPaintProperty('fm-posts', 'fill-extrusion-height', byLv('lv'));
    for (const id of ['fm-rises', 'fm-rises-guess']) {
      map.setLayoutProperty(id, 'visibility', st.lv ? 'none' : 'visible');
      map.setPaintProperty(id, 'fill-extrusion-base', byLv('a'));
      map.setPaintProperty(id, 'fill-extrusion-height', byLv('b', 5));
    }
    root.dataset.lv = String(st.lv); root.dataset.gap = st.gap ? '1' : '0';
    root.dataset.z = floors.map((f) => Math.round(liftOf(f, st.g))).join(',');
  };
  let anim = 0;
  const glide = (to) => {
    cancelAnimationFrame(anim);
    const from = st.g, t0 = performance.now(), ms = still() ? 0 : 450;
    if (st.lv) fly({ elev: liftOf(floors.find((f) => f.lv === st.lv), to) });
    const step = (now) => { const k = ms ? Math.min(1, (now - t0) / ms) : 1; st.g = from + (to - from) * (1 - (1 - k) ** 3); paint(); held?.moved(); place(); if (k < 1) anim = requestAnimationFrame(step); else buildTags(); };
    anim = requestAnimationFrame(step);
  };
  // 보는 가운데를 층의 높이에 맞춰 옮긴다(위층을 고르면 그 층이 화면 가운데에 온다). 엔진의 움직임은 높이를 같이 옮기지 못해 여기서 한 장씩 옮긴다.
  let camAnim = 0;
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fly = ({ center, zoom, elev }) => {
    cancelAnimationFrame(camAnim);
    const c0 = map.getCenter(), z0 = map.getZoom(), e0 = map.getCenterElevation(), t0 = performance.now(), ms = still() ? 0 : 700;
    const to = center || [c0.lng, c0.lat], z1 = zoom ?? z0;
    const step = (now) => {
      const k = ms ? Math.min(1, (now - t0) / ms) : 1, e = 1 - (1 - k) ** 3;
      // 높이만 옮길 때는 가운데와 줌을 적지 않는다: 그 사이 지도가 따라 물러났으면(R115) 앞의 줌으로 되돌려 튄다.
      map.jumpTo({ ...(center || zoom != null ? { center: [c0.lng + (to[0] - c0.lng) * e, c0.lat + (to[1] - c0.lat) * e], zoom: z0 + (z1 - z0) * e } : {}), elevation: e0 + (elev - e0) * e });
      if (k < 1) camAnim = requestAnimationFrame(step);
    };
    camAnim = requestAnimationFrame(step);
  };
  function setLv(lv) { st.lv = lv; fly({ elev: lv ? liftOf(floors.find((f) => f.lv === lv), st.gap) : 0 }); for (const b of segs.children) b.setAttribute('aria-pressed', String(Number(b.dataset.lv) === lv)); paint(); buildTags(); }
  segs.append(el('button', { class: 'seg', type: 'button', text: '모두', 'data-lv': '0', 'aria-pressed': 'true', onclick: () => setLv(0) }),
    ...floors.map((f) => el('button', { class: 'seg', type: 'button', text: `${f.lv}층`, 'data-lv': String(f.lv), 'aria-pressed': 'false', onclick: () => setLv(f.lv) })));
  gapBtn.addEventListener('click', () => { st.gap = st.gap ? 0 : 1; gapBtn.setAttribute('aria-pressed', String(!!st.gap)); glide(st.gap); });

  // 누른 곳 · 찾은 곳의 카드
  const levelKo = (lv) => (lv ? `${lv}층` : '');
  // 카드의 별표: 목록 화면의 ★와 같은 관심 목록에 넣고 뺀다. 이름은 늘 "<회사> 고르기"이고 골랐는지는 aria-pressed가 알린다. 폰에 남기지 못하면 까닭을 말한다.
  const favBtn = (id, name) => {
    const b = el('button', { class: 'fmap-fav', type: 'button', 'aria-label': `${name} 고르기` });
    const show = () => { const on = getInterests().some((it) => it.id === id); b.textContent = on ? '★' : '☆'; b.setAttribute('aria-pressed', String(on)); };
    show();
    b.addEventListener('click', () => {
      const ok = toggleInterest(id, b.getAttribute('aria-pressed') === 'true') !== null;
      card.querySelector('.fmap-fail')?.remove();
      if (ok) { show(); loadFavs(); paintNext(); } else card.append(el('p', { class: 'note warn fmap-fail', role: 'alert', text: whyNotSaved() }));
    });
    return b;
  };
  // who: 카드가 회사의 것일 때 { id, name, booth }. 별표와 「메모 쓰기」는 회사의 카드에만 있다.
  // 「메모 쓰기」(R109)는 그 회사와 부스가 적힌 채로 기록 쓰기를 연다. 남기고 뒤로 오면 이 부스가 다시 열리게, 떠나기 전에 주소를 이 부스로 바꿔 둔다.
  const memoLink = (who) => el('a', { class: 'btn ghost fmap-memo', href: `#/record/new/at/${encodeURIComponent(who.id)}/${encodeURIComponent(who.booth || '-')}/${encodeURIComponent(who.name)}`, text: '메모 쓰기',
    onclick: () => { try { history.replaceState(history.state, '', `#/floormap/at/${encodeURIComponent(who.id)}/${encodeURIComponent(who.booth || '')}`); } catch { /* 주소를 못 바꾸면 뒤로 왔을 때 지도의 처음 모습이다 */ } } });
  // 카드를 닫는다: 찾은 표시도 걷고 층의 높이도 되돌린다.
  const shut = () => { card.hidden = true; st.find = null; buildTags(); if (!st.lv) fly({ elev: 0 }); };
  const favName = (f, r) => f.guest?.name || koNameOf(meta, f.id) || r[0];
  const goFav = (f, r) => (f.guest ? goRow(r, f.guest) : goGroup(f.rows));

  // 오늘 차례에 든 곳(R111): 그 부스의 줄(row)과 회사(firm). 함께 쓰는 관에서 누구인지 모르면 firm이 비어 있다.
  let todays = [], picks = [], here = null; // here: 열린 카드가 어디의 것인가 { who, codes, stop }
  const loadStops = async (day) => {
    const list = await todayStops(day).catch(() => []);
    const put = (out) => {
      if (day !== nextDay) return; // 그 사이 날이 또 바뀌었다
      todays = out;
      if (!card.hidden && here) { here.stop = out.find((s) => s.id === here.stop?.id) || stopOf(here); paintActs(); paintSame(); }
    };
    const rows = list.flatMap((pin) => {
      const code = String(pin.stop.부스 || '').split('@')[0], row = code && rowOf(meta, { id: '', code });
      if (!row) return [];
      const its = same(row[0], pin.name) || same(koNameOf(meta, row[5]), pin.name);
      return [{ id: pin.stop.id, navId: pin.id, name: pin.name, code, row, its, firm: its ? String(row[5] || '') : null }];
    });
    put(rows);
    // 칸의 이름과 다른 줄만 회사의 목록에서 찾는다. 목록은 폰에 담겨 있어 바로 온다. 못 읽으면 이름으로만 찾는다.
    if (rows.every((s) => s.its)) return;
    const ex = (await getExhibitors().catch(() => null))?.ex;
    put(rows.map((s) => (s.its ? s : { ...s, firm: firmAt(meta, s.row, s.name, ex) })));
  };
  const stateOf = (s) => (getStopsSeen()[s.id] ? 'seen' : getStopsSkip()[s.id] ? 'skip' : '');
  // 이 카드에 맞는 오늘 차례의 줄: 부스와 회사가 다 맞아야 한다. 부스마다 하나다(한 부스를 두 번 가는 날이면 아직 안 간 줄이 먼저다).
  const stopsOf = ({ who, codes }) => { const fit = who ? todays.filter((s) => s.firm && s.firm === who.id && codes.includes(s.code)) : []; return [...new Set(fit.map((s) => s.code))].map((c) => { const at = fit.filter((s) => s.code === c); return at.find((s) => !stateOf(s)) || at[0]; }); };
  // 칸이 여럿인 회사가 오늘 차례에 부스 둘로 들었으면 어느 줄인지 모른다: 짐작해 적지 않고 비운다(회사를 아직 찾는 중인 줄이 있을 때도). 카드 아래에 줄을 세워 고르게 한다(paintSame).
  const stopOf = (at) => { const fit = stopsOf(at); return fit.length === 1 && !todays.some((s) => s.firm === null && at.codes.includes(s.code)) ? fit[0] : null; };
  const goStop = (s) => goRow(s.row, s.its ? null : { id: s.firm, name: s.name, day: '' }, s);
  // 누르면 앱 지도의 차례 카드처럼 카드가 닫힌다. 지도는 그대로이고 「다음 갈 곳」 줄이 바뀐다. 잘못 눌렀으면 그 카드를 다시 열어 되돌린다.
  // spot: { id, navId, code, pick }. 차례의 줄이거나(pick 아님) 고른 회사다.
  const markStop = async (s, mark, on) => {
    card.querySelector('.fmap-fail')?.remove();
    if (mark(s.id, on) === false) {
      const line = el('p', { class: 'note warn fmap-fail', role: 'alert', text: whyNotSaved() });
      card.querySelector('.fmap-acts').append(line);
      return;
    }
    // 앱 지도에서 이곳으로 안내하던 중이면 안내도 끝낸다(앱 지도에서 누를 때와 같다).
    const nav = on ? getNav() : null;
    if (nav && (nav.id === s.navId || ((s.pick || !nav.id.startsWith('stop:')) && nav.key.endsWith(`|${s.code}`)))) setNav(null);
    nextLine.hidden = true; // 앞의 곳이 잠깐 비치지 않게
    shut();
    await paintNext();
    if (root.isConnected) (nextLine.checkVisibility() ? nextLine : map.getCanvas()).focus({ preventScroll: true }); // 누른 단추가 없어졌으니 초점을 다음 곳으로 옮긴다
  };
  const acts = el('div', { class: 'actions fmap-acts' }), sames = el('div', { class: 'fmap-same' });
  const paintActs = () => {
    const { who, codes, stop } = here, was = stop && stateOf(stop);
    const btn = (text, cls, mark, on, s = stop) => el('button', { class: cls, type: 'button', text, onclick: () => markStop(s, mark, on) });
    // 차례를 다 돈 날의 고른 회사: 차례에도 들었던 회사면 차례를 되돌리는 단추도 둔다.
    const pick = who && picks.includes(who.id) ? { id: who.id, navId: who.id, code: codes[0], pick: true } : null;
    const been = !!pick && !!getInterests().find((it) => it.id === pick.id)?.seen;
    acts.classList.toggle('on', !!stop || !!pick);
    acts.replaceChildren(
      ...(been ? [el('span', { class: 'tag', text: '다녀옴' }), btn('안 간 곳으로', 'btn ghost', markInterestSeen, false, pick)]
        : pick ? [btn('다녀왔어요', 'btn', markInterestSeen, true, pick), ...(stop ? [btn(was === 'skip' ? '다시 넣어요' : '안 간 곳으로', 'btn ghost', was === 'skip' ? markStopSkip : markStopSeen, false)] : [])]
        : !stop ? [] : was === 'seen' ? [el('span', { class: 'tag', text: '다녀옴' }), btn('안 간 곳으로', 'btn ghost', markStopSeen, false)]
        : was === 'skip' ? [el('span', { class: 'tag', text: '건너뜀' }), btn('다시 넣어요', 'btn ghost', markStopSkip, false)]
          : [btn('다녀왔어요', 'btn', markStopSeen, true), btn('건너뛰어요', 'btn ghost', markStopSkip, true)]),
      ...(who?.id ? [memoLink(who)] : []));
    acts.hidden = !acts.childElementCount;
  };
  // 카드 아래의 줄: 오늘 차례에 부스 둘로 든 회사의 줄들과, 같은 부스에 있는 다른 곳(오늘 차례에 든 곳 · 고른 회사 ★). 함께 쓰는 관의 칸을 누르면 관의 주인만 열려서, 나머지로 가는 길을 여기에 둔다.
  const paintSame = () => {
    if (!here) return;
    const { who, codes, stop } = here;
    const go = (text, open) => el('button', { class: 'fmap-at', type: 'button', text, onclick: () => { open(); card.querySelector('.fmap-close').focus({ preventScroll: true }); } });
    const mine = stop ? [] : stopsOf(here);
    const plan = [...mine, ...todays.filter((s) => s !== stop && codes.includes(s.code) && !(s.firm && s.firm === who?.id))];
    const label = (s) => (mine.includes(s) && !s.name.includes(s.code) ? `${s.name} (${s.code})` : s.name); // 같은 회사의 줄끼리는 부스 번호로 가른다
    const favs = favList.filter((f) => f.id !== who?.id && !plan.some((s) => s.firm === f.id)).flatMap((f) => { const r = f.rows.find((x) => codes.includes(String(x[1]))); return r ? [{ f, r }] : []; });
    sames.replaceChildren(...plan.map((s) => go(['오늘 차례', label(s), { seen: '다녀옴', skip: '건너뜀' }[stateOf(s)]].filter(Boolean).join(' · '), () => goStop(s))),
      ...favs.map(({ f, r }) => go(`★ ${favName(f, r)}`, () => goFav(f, r))));
    sames.hidden = !sames.childElementCount;
  };
  // codes: 이 카드가 가리키는 부스 번호들 · stop: 오늘 차례의 줄에서 바로 열었으면 그 줄.
  const showCard = (title, lines, desc = '', orig = '', who = null, codes = [], stop = null) => {
    here = { who, codes, stop };
    here.stop ||= stopOf(here);
    paintActs();
    paintSame();
    card.scrollTop = 0;
    const fav = who?.id ? favBtn(who.id, title) : null;
    card.classList.toggle('has-fav', !!fav);
    card.replaceChildren(el('button', { class: 'icon-btn fmap-close', type: 'button', 'aria-label': '닫기', onclick: shut }, cross()), ...(fav ? [fav] : []),
      // 줄은 글이거나, 건물을 고르는 단추({ text, on, go }: 여러 건물에 칸이 있는 회사).
      el('h2', { text: title }), ...lines.filter(Boolean).map((t) => (typeof t === 'string' ? el('p', { class: 'note', text: t }) : el('button', { class: 'fmap-at', type: 'button', text: t.text, 'aria-pressed': String(!!t.on), onclick: t.go }))),
      // 소개는 석 줄로 접어 두고 누르면 편다. 한국어로 옮긴 소개는 폈을 때 원래 글을 아래에 같이 보인다.
      ...(desc ? [el('button', { class: 'fmap-desc', type: 'button', 'aria-expanded': 'false', onclick: (e) => { const b = e.currentTarget; b.setAttribute('aria-expanded', String(b.getAttribute('aria-expanded') !== 'true')); } },
        el('span', { class: 'fmap-text', text: desc }), orig ? el('span', { class: 'fmap-orig', lang: 'en', text: orig }) : null)] : []),
      acts, sames);
    card.hidden = false;
  };
  const showPlace = (p) => showCard(String(p.name || ''), [String(p.description || '')]);
  function showStay() { showCard(String(stay.home.properties.name || '숙소'), [String(stay.home.properties.description || ''), ...stay.stops.map((f) => [f.properties.name, f.properties.description].filter(Boolean).join(' · '))]); }
  let ko = {};
  getCategories().then((d) => { ko = d?.ko || {}; }).catch(() => { /* 분야의 한글 이름이 없으면 받은 이름 그대로 */ });
  // 별표와 메모는 회사가 있는 칸에만 있다(배정 전 · 짐작인 칸에는 없다). 함께 쓰는 관에서 골라 온 회사는 그 회사의 것이고, 누구인지 모르면(id가 없다) 관의 주인에게 붙이지 않고 비운다.
  const whoOf = (p) => { const id = String((p.guest ? p.guest.id : p.exhname && p.exhid) || ''); return id ? { id, name: String(p.guest?.name || p.exhname), booth: String(p.booth || p.id || '') } : null; };
  const showBooth = (p, where, stop = null) => { const c = cardOf(meta, p, where, ko); showCard(c.title, c.lines, c.desc, c.orig, whoOf(p), [String(p.booth || p.id || '')], stop); };
  const goRow = (row, guest = null, stop = null) => {
    const lv = Number(meta.viewLevel?.[row[2]]) || floors[0].lv;
    st.find = { n: String(row[1]), c: [row[3], row[4]], lv: floors.some((f) => f.lv === lv) ? lv : floors[0].lv };
    if (st.lv && st.lv !== st.find.lv) setLv(st.find.lv); else buildTags();
    fly({ center: st.find.c, elev: zOf(st.find.lv), zoom: Math.max(map.getZoom(), 17.6) });
    showBooth({ booth: row[1], exhname: row[0], exhid: row[5], guest }, hallOf(meta, row[2]), stop);
  };
  // 칸이 여럿인 회사를 고르면 한 번에 고른다: 칸마다 표시를 세우고 그 건물의 칸들이 한 화면에 들어오게 간다. 여러 건물에 있으면 카드에서 건물을 고른다.
  const lvOfView = (view) => { const lv = Number(meta.viewLevel?.[view]) || floors[0].lv; return floors.some((f) => f.lv === lv) ? lv : floors[0].lv; };
  const goGroup = (rows, pick = 0) => {
    if (rows.length === 1) { goRow(rows[0]); return; }
    const places = placesOf(rows), here = places[pick] || places[0], lv = lvOfView(here.view);
    st.find = { many: rows.map((r) => ({ n: String(r[1]), c: [r[3], r[4]], lv: lvOfView(r[2]) })), lv };
    if (st.lv && st.lv !== lv) setLv(lv); else buildTags();
    const xs = here.rows.map((r) => r[3]), ys = here.rows.map((r) => r[4]);
    const span = Math.hypot((Math.max(...xs) - Math.min(...xs)) * 89900, (Math.max(...ys) - Math.min(...ys)) * 110574);
    fly({ center: [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2], elev: zOf(lv), zoom: zoomFor(span, Math.min(mapBox.clientWidth, mapBox.clientHeight)) });
    const at = `${hallOf(meta, here.view)} · 부스 ${here.rows[0][1]}`;
    const c = cardOf(meta, { booth: here.rows[0][1], exhname: rows[0][0], exhid: rows[0][5] }, hallOf(meta, here.view), ko);
    const where = places.length > 1 ? places.map((pl, i) => ({ text: placeLine(meta, pl), on: pl === here, go: () => goGroup(rows, i) })) : [placeLine(meta, here)];
    showCard(c.title, c.lines.flatMap((l) => (l === at ? where : [l])), c.desc, c.orig, rows[0][5] ? { id: String(rows[0][5]), name: String(rows[0][0]), booth: here.rows.length === 1 ? String(here.rows[0][1]) : '' } : null, rows.map((r) => String(r[1])));
  };
  // 전시 날의 「다음 갈 곳」(R107). 이 지도에 그 칸이 있으면 여기서 열고, 없으면(호텔 방 등) 고른 회사 화면에서 누를 때와 같은 주소로 간다.
  // 갈 곳이 없거나 다 돌았거나 전시 날이 아니면 줄이 없다. 카드 · 찾은 줄 · 펼친 설명이 열려 있는 동안에는 비킨다(app.css).
  let nextDay = '', next = null, nextRow = null, asked = 0, stopsP = Promise.resolve();
  const same = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
  const paintNext = async () => {
    const day = todayIn(), turn = ++asked;
    if (day !== nextDay) { nextDay = day; todays = []; stopsP = loadStops(day); } // 오늘 차례의 줄들은 날이 바뀔 때만 다시 읽는다
    const [n, ids] = await Promise.all([todayNext(day).catch(() => null), todayPicks(day).catch(() => [])]);
    if (turn !== asked) return; // 그 사이 날이 또 바뀌었거나 다녀온 곳이 늘었다
    picks = ids;
    if (!card.hidden && here) paintActs();
    next = n && n.kind !== 'done' ? n : null;
    nextRow = next && rowOf(meta, { id: next.kind === 'pick' ? next.id : '', code: next.code });
    nextLine.hidden = !next;
    if (!next) return;
    nextLine.href = next.href;
    nextLine.dataset.next = next.id;
    nextLine.replaceChildren(el('b', { text: `${NEXT_KO} · ${nextName(next)}` }), el('span', { class: 'note', text: [next.code && `부스 ${next.code}`, next.hall].filter(Boolean).join(' · ') }));
    // 카드가 열려 있거나 지도가 아직 안 떠서 줄이 비켜 있어도 높이를 안다: 잠깐 세워 잰다(그리기 전이라 비치지 않는다).
    nextLine.style.display = 'grid'; nextH = Math.max(nextH, nextLine.offsetHeight); nextLine.style.display = '';
    held?.moved(); // 끝까지 물러나 있었으면 이 줄 아래로 다 들어오게
  };
  nextLine.addEventListener('click', async (e) => {
    if (!nextRow) return;
    e.preventDefault();
    const to = next, row = nextRow;
    // 칸의 이름이 가려던 곳과 다르면(여럿이 함께 쓰는 관) 가려던 곳을 제목에 두고, 별표 · 메모 · 다녀온 표시가 붙을 곳도 그곳으로 넘긴다.
    const mine = () => (to.kind === 'stop' ? todays.find((s) => s.id === to.id) : null);
    if (to.kind === 'stop' && mine()?.firm == null) await stopsP;
    if (!root.isConnected) return;
    const stop = mine();
    if (stop) goStop(stop);
    else { const its = row[5] === to.id || same(row[0], to.name) || same(koNameOf(meta, row[5]), to.name); goRow(row, its ? null : { id: to.kind === 'pick' ? to.id : '', name: to.name, day: '' }); }
    card.querySelector('.fmap-close')?.focus({ preventScroll: true }); // 누른 줄이 비키니 초점을 카드로 옮긴다
  });
  paintNext();
  watchDayTurn('floormap', () => {
    if (!root.isConnected || root.fmap?.map !== map) return false;
    if (todayIn() !== nextDay) paintNext();
    return true;
  });
  map.on('click', (e) => {
    const tops = [...floors].reverse().map((f) => f.lv);
    const ids = tops.flatMap((lv) => [`x-b${lv}`, `slab${lv}`]).concat('ko-pts').filter((id) => map.getLayer(id) && map.getLayoutProperty(id, 'visibility') !== 'none');
    const feats = map.queryRenderedFeatures(e.point, { layers: ids });
    const f = feats[0]?.layer.id === 'ko-pts' ? feats[0] : topHit(feats, tops);
    if (!f) {
      // 부스가 아닌 자리: 오가는 길(셔틀 · 모노레일 · 걷는 길)을 눌렀으면 그 길의 이름과 설명(짐작인지도 거기 있다).
      // 길이 겹친 자리에서는 셔틀이 먼저, 그다음 모노레일 · 루프, 걷는 길은 마지막이다.
      const roads = map.queryRenderedFeatures([[e.point.x - 8, e.point.y - 8], [e.point.x + 8, e.point.y + 8]], { layers: ['ko-lines', 'fm-walk'].filter((id) => map.getLayer(id)) });
      const road = ['bus', 'rail'].map((k) => roads.find((r) => r.properties.k === k)).find(Boolean) || roads[0];
      if (road) showPlace(road.properties);
      return;
    }
    const p = f.properties;
    if (f.layer.id === 'ko-pts') { showPlace(p); return; }
    const code = String(p.booth || p.id || '');
    const row = (meta.search || []).find((r) => String(r[1]) === code && (!p.exhname || r[0] === p.exhname));
    showBooth(p, row ? hallOf(meta, row[2]) : levelKo(Number(p.featureLevel)));
  });
  q.addEventListener('input', () => {
    const s = q.value.trim().toLowerCase();
    hits.replaceChildren();
    const found = hitsOf(meta, s).slice(0, 30);
    for (const rows of found) {
      const r = rows[0], kn = koNameOf(meta, r[5]);
      hits.append(el('button', { class: 'fmap-hit', type: 'button', onclick: () => { hits.hidden = true; q.blur(); goGroup(rows); } }, el('b', { text: kn || r[0] }),
        el('span', { class: 'note', text: [kn ? r[0] : '', rows.length > 1 ? `부스 ${rows.length}곳` : `부스 ${r[1]}`, rows.length > 1 ? '' : levelKo(Number(meta.viewLevel?.[r[2]]))].filter(Boolean).join(' · ') })));
    }
    hits.hidden = !found.length;
  });

  const ready = () => {
    addImgs();
    const before = floors[1] && map.getLayer(`slab${floors[1].lv}`) ? `slab${floors[1].lv}` : undefined;
    map.addSource('fm-posts', { type: 'geojson', data: fc(plates.flatMap((p) => p.at.map((c) => ({ type: 'Feature', properties: { lv: p.lv }, geometry: { type: 'Polygon', coordinates: sq(c, 0.7) } })))) });
    map.addLayer({ id: 'fm-posts', type: 'fill-extrusion', source: 'fm-posts', paint: { 'fill-extrusion-color': T.link, 'fill-extrusion-base': 0, 'fill-extrusion-height': 0 } }, before);
    map.addSource('fm-rises', { type: 'geojson', data: fc(rises.map((r) => ({ type: 'Feature', properties: { kind: r[0], a: Math.min(r[3], r[4]), b: Math.max(r[3], r[4]), guess: r[5] ? 1 : 0 }, geometry: { type: 'Polygon', coordinates: sq([r[1], r[2]], 2.2) } }))) });
    map.addLayer({ id: 'fm-rises', type: 'fill-extrusion', source: 'fm-rises', filter: ['==', ['get', 'guess'], 0], paint: { 'fill-extrusion-color': T.accent, 'fill-extrusion-base': 0, 'fill-extrusion-height': 0 } });
    map.addLayer({ id: 'fm-rises-guess', type: 'fill-extrusion', source: 'fm-rises', filter: ['==', ['get', 'guess'], 1], paint: { 'fill-extrusion-color': T.accent, 'fill-extrusion-base': 0, 'fill-extrusion-height': 0, 'fill-extrusion-opacity': 0.45 } });
    map.addLayer(cap);
    map.on('render', place);
    paint(); buildTags();
    root.dataset.state = 'ready';
    loadFavs();
    wait.opened();
    if (atRow) goRow(atRow, guest);
  };
  if (map.isStyleLoaded()) ready(); else map.once('load', () => { try { ready(); } catch (e) { broken(root, opts, e); } });
  return true;
}

export async function render({ rest = [], replace = (h) => location.replace(h) } = {}) {
  const root = el('section', { class: 'fmap', 'aria-label': '층 지도' });
  // 위에 뜨는 머리 줄(「뒤로」 · 「인터넷 없음」)의 높이를 재서 찾기 칸을 그 아래에 둔다(앱 지도와 같은 --bar-h). 줄이 드나들면 다시 재고, 끝까지 물러나 있었으면 지도도 다시 맞춘다.
  const bar = document.querySelector('.bar');
  let seen = false;
  const barWatch = bar && typeof ResizeObserver === 'function' ? new ResizeObserver(() => {
    if (seen && !root.isConnected) { barWatch.disconnect(); return; }
    seen ||= root.isConnected;
    root.style.setProperty('--bar-h', `${Math.round(bar.getBoundingClientRect().height)}px`);
    root.fmap?.fit?.();
  }) : null;
  barWatch?.observe(bar, { box: 'border-box' });
  // 회사를 골라 온 길: #/floormap/at/<회사 id>/<장소|부스 번호>. 이 지도에 없는 곳은 앱 지도가 받는다(끝의 app은 다시 이리로 돌리지 말라는 표시).
  const at = rest[0] === 'at' && rest[1] ? { id: rest[1], code: decodeURIComponent(rest[2] || '').split('|').pop().split('@')[0] } : null;
  const out = at ? `#/map/at/${rest[1]}/${rest[2] || '-'}/app` : '#/map/app'; // 앱 지도의 같은 곳
  const miss = () => replace(out);
  const open = () => viewer(root, { at, miss, out, giveUp: () => replace('#/map') });
  const kept = await packState();
  if (kept) {
    const first = open();
    // 이 배포에서 받은 지도인데 배포의 지도가 바뀌었으면(실린 파일의 지문이 받을 때와 다르다. 지문이 없는 배포는 크기) 새것으로 바꾼다. 파일로 넣은 지도(이름이 있다)는 건드리지 않는다.
    // 받는 동안에는 갖고 있던 지도를 그대로 본다. 다 받아 지문이 맞을 때만 바꾸고(보던 자리는 이어진다), 받지 못하거나 다른 파일이 오면 그대로 둔다.
    if (!kept.name) shipped().then(async (ship) => {
      const same = ship ? sameShip(kept, ship) : 'same';
      if (same === 'adopt') await noteShipId(ship.id);
      if (same !== 'differ') return;
      await first;
      if (!root.isConnected || root.dataset.state === 'busy') return;
      const mb = (n) => Math.max(1, Math.round(n / 1e6));
      const say = (text) => { const line = root.querySelector('.fmap-new'); if (line) line.textContent = text; };
      say('새 지도 받는 중');
      // 화면 읽기에는 단추의 이름과 한 마디로 알린다. 받은 만큼은 자주 바뀌어 읽어 주지 않는다. 안내 칸은 받는 동안에만 둔다(빈 칸이 다른 알림보다 앞에 서지 않게).
      const named = root.querySelector('.fmap-more summary'), told = el('p', { class: 'sr-only fmap-say', role: 'status' });
      named?.setAttribute('aria-label', '지도 정보 · 새 지도 받는 중');
      root.append(told);
      setTimeout(() => { told.textContent = '새 지도를 받는 중이에요. 그동안 지금 지도를 볼 수 있어요.'; }, 100); // 칸이 먼저 서야 읽어 준다
      const res = await takeOnce(ship, (got) => say(`새 지도 받는 중 ${mb(got)} / ${mb(ship.bytes)}MB`));
      say('');
      told.remove();
      named?.setAttribute('aria-label', '지도 정보');
      if (!res.ok || !root.isConnected || root.dataset.state === 'busy') return;
      root.fmap?.close(); // 두 지도를 한꺼번에 띄우지 않는다
      open();
    });
    return root;
  }
  // 지도 탭의 지도가 층 지도로 적혀 있는데 묶음이 없다(아직 못 받았거나 폰이 지웠다). 받을 곳이 있는지 묻는 동안에도 앱 지도로 갈 수 있다.
  const lost = load(KIND, '') === 'pack';
  intake(root, { open, out: lost ? out : '' });
  // 이 배포에 지도가 실려 있으면 파일을 고르지 않고 받는다: 그 배포에서는 지도가 층 지도 하나다. 회사를 골라 왔으면 받은 뒤 그 부스를 연다.
  // 폰에도 없고 받을 수도 없으면(인터넷이 없다 · 실려 있지 않다) 앱 지도로 넘긴다. 앱 지도를 쓰는 폰이 「층 지도」를 눌러 온 때에는 파일을 넣는 곳을 그대로 보인다.
  shipped().then((ship) => {
    if (root.dataset.state !== 'empty' || !location.hash.startsWith('#/floormap')) return;
    if (ship) intake(root, { ship, open, out })();
    else if (lost) { backToApp(); replace(at ? out : '#/map'); }
    else if (at) miss();
  });
  return root;
}
