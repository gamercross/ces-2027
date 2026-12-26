// 지도: 3D로 먼저 열린다(R82). 3D를 못 그리는 폰 · 느린 폰 · "2D"를 골라 둔 폰은 2D로 열리고, 단추 하나로 오간다. 3D 조각(map3d.js)은 이 화면이 열릴 때 불러온다.
// 손짓은 2D · 3D가 같다(web/mapfeel.js, R74): 한 손가락 끌기 = 옮기기(떼면 미끄러짐), 두 손가락 = 벌리기 · 돌리기(3D는 기울이기도), 두 번 톡 = 확대, 두 손가락 톡 = 축소. 확대 단계 셋: 캠퍼스 셋 → 홀 → 부스.
// 2D를 돌리면 그림 묶음(world)을 통째로 돌리고, 글자 · 번호 · 작은 표시는 그만큼 되돌려 늘 바로 선다. 보는 칸(view)은 돌린 뒤의 좌표로 적는다.
// 좌표는 실제 미터다(data/places.json의 geoRef). 홀 · 길 · 건물은 오픈스트리트맵 윤곽(ODbL, data/osm-map.json)이고, 지도 아래에 "© OpenStreetMap 기여자"를 보인다.
// 확대할수록 더 보인다: 캠퍼스에는 홀 이름, 홀에는 큰 회사 · 관심 회사 이름, 부스에는 부스 번호와 회사 이름(겹치면 숨기고, 글자는 13px 아래로 줄지 않는다).
// 위에 찾기 칸과 홀 바로 가기, 회사를 누르면 아래에서 올라오는 큰 카드. 관심 회사는 갈 곳 번호로 찍히고 차례대로 선이 이어진다.
// 전시사 자료는 첫 화면에 다 받지 않는다: 홀로 가까이 갈 때 그 홀의 것만 받는다(찾기 · 관심 회사가 있으면 전체). 홀 안 부스 자리는 짐작이다.

import { el, out } from '../dom.js';
import { getCategories, getExhibitors, getHall, getIndoorPaths, getInfo, getOfficialSpots, getOsm, getPlaces, getPlan, forgetPlan, planLate } from '../data.js';
import { boothColorer, boothGrouper, groupColor, groupName, legend, MODES } from '../colors.js';
import { getInterests, getMyStops, getStops, getStopsPeople, getStopsSeen, getStopsSkip, getStopsWho, getWhere, hasInterest, load, save, setInterests, setStopsSeen, setStopsSkip, setStopsWho, setWhere, storeOpen, toggleInterest } from '../store.js';
import { bbox, inside, layout, xzOf } from '../geo.js';
import { boothSpots, spotOf } from '../spots.js';
import { mapsLink } from '../maps.js';
import { findBooth, fixProblem, nearBooth, nearestArea, nearestCampus } from '../locate.js';
import { nextStop, splitBooth } from '../route.js';
import { fairNow } from '../nextup.js';
import { dayByKey, dayKeyOf, dayList, dayRank } from '../days.js';
import { beforeFor, forWho, goalOf, peopleIn, placed, stopPins, whoText } from '../stops.js';
import { companyAt, introOf, stopIntro } from '../intros.js';
import { boardText, partDash, partWidth, partsOf, rideNear, rideSpots, WAYS, wayLine, wayNames, wayOf, waySample } from '../ways.js';
import { markLayer, placeMarks, rideLabel } from '../planmarks.js';
import { attachImage } from '../company-image.js';
import { whyNotSaved } from '../store.js';
import { boothLines } from '../company-extra.js';
import { farText, guideTo } from '../guide.js';
import { HALL_GROUPS, shortName } from '../hallgroups.js';
import { insideNote, otherFloors, placeTag, roomPoly, spotTag } from '../floors.js';
import { getMarks } from '../notify.js';
import { dropWhere, getEvents } from '../store.js';
import { entranceOf, findWay, floorAt, makeWorld } from '../wayfind.js';
import { cutAt, floorOn, minutesOf, noLine, progress, rideOf, stepsOf, toward } from '../wayview.js';
import { ROUTE_CASE, roadGraph, roadPath, routeWidth } from '../routepath.js';
import { T, mapScale, withAlpha } from '../tokens.js';
import { findBox } from '../mapfind.js';
import { createSheet } from '../mapsheet.js';
import { attachFeel, groundAt } from '../mapfeel.js';
import { estimate, fmtDistance } from '../nav.js';
import { MOTION, along, createTracker, dayKey, modeText, readTrail, rideName, trailAdd, trailRuns as runsOf, trailSummary } from '../motion.js';
import { watchDayTurn } from '../dayturn.js';
import { hopsOf } from '../hops.js';
import { getNav, getWhereNow, navOld, passWhere, setNav, whereOld } from '../store.js';
import { textWidth, BOOTH_BOXES, BOOTH_DOTS, MAX_W, MIN_FONT, MIN_W, clip, layoutLabels, levelOf, nearPlaces, widthOf } from '../mapmath.js';

const NS = 'http://www.w3.org/2000/svg';
const FILL = { hall: T.hall, room: T.room, out: T.out, hotel: T.hotel };
// 안내 중에 지도를 떠날 때 위치 따라가기가 켜져 있었나('on') · 사람이 껐나('off'). 앱을 새로 열면 빈다: 탭만 옮긴 것과 새로 연 것을 가른다.
let navHeld = '';
// 위치를 거절했나 · 브라우저가 마지막으로 알려 준 허락 상태. 탭을 옮겨 지도가 다시 서도 띠가 맞는 말을 하게 앱에 하나만 둔다.
let gpsRefused = false;
let gpsLast = '';

function svg(tag, attrs, ...kids) {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) if (v != null) node.setAttribute(k, v);
  node.append(...kids);
  return node;
}
const pts = (poly) => poly.map(([x, z]) => `${x.toFixed(1)},${z.toFixed(1)}`).join(' ');
const boothKey = (booth) => { const { code, place } = splitBooth(booth); return `${place}|${code}`; };
// 붙임표가 든 낱말(날짜 · "A-D")은 붙임표 뒤에서 줄이 바뀌지 않게 한 칸으로 묶는다(app.css의 .fc-tie). 글자는 그대로다.
const tie = (s) => s.split(/(\S*-\S*)/).filter(Boolean).map((w) => (w.includes('-') ? el('span', { class: 'fc-tie', text: w }) : w));

// 걸은 길에서 지도가 다시 그려져도 남아야 하는 것. 앱은 주소가 바뀔 때마다(`#/map/at/…`) 지도를 새로 그리니 지도 하나의 변수에 두면 그때 사라진다.
//   points: 폰에 아직 적지 못한 점 [x, z, 위치의 때(ms), 걸음, 끊김, 받은 때(ms)]. 못 적으면(저장 공간이 꽉 참) 버리지 않고 들고 있는다. 앱을 닫으면 사라진다.
//   held: 그 가운데 적다가 못 적어 들고 있는 점 수(0이 아니면 걸은 길 칸에 알린다) · why: 못 적은 까닭('full' 옛 길이 있다 · 'empty' 적힌 길이 없다 · 'blocked' 저장이 막혀 있다)
//   day: 사람이 날 칩을 눌러 고른 지난 날. 비어 있으면 오늘을 따라간다. 지도를 떠나면 비운다(다시 열면 오늘, 없으면 가장 최근 날부터).
const TRAIL_KEEP = { points: [], held: 0, why: '', day: '' };
// 「이 폰의 내 자료 지우기」를 눌렀다(store.js의 clearMine): 들고 있던 점도 버린다.
window.addEventListener('ces-wiped', () => { TRAIL_KEEP.points.length = 0; TRAIL_KEEP.held = 0; });
const TRAIL_FULL = {
  full: '폰 저장 공간이 꽉 차 새로 걸은 길을 폰에 적지 못하고 있어요. 못 적은 길은 앱을 닫으면 사라져요. "내 기록"에서 안 쓰는 기록을 지워 자리를 내면 못 적은 길까지 적어요. "걸은 길 지우기"를 누르면 옛 길과 못 적은 길을 지우고 그 뒤의 길부터 다시 적어요.',
  empty: '폰 저장 공간이 꽉 차 걸은 길을 폰에 적지 못하고 있어요. 폰에 적힌 걸은 길이 없어서 "걸은 길 지우기"로는 자리가 나지 않아요. "내 기록"에서 안 쓰는 기록을 지워 자리를 내면 못 적은 길까지 적어요. 못 적은 길은 앱을 닫으면 사라져요.',
  blocked: '이 폰의 저장이 막혀 있어 걸은 길을 폰에 적지 못해요. 쿠키를 막아 두었거나 사생활 보호 창이면 그래요. 지금 보이는 길은 앱을 닫으면 사라져요. 막은 것을 풀거나 보통 창으로 다시 열면 그 뒤의 길부터 적어요.',
};

// 홀 바로 가기 칩: 눌러서 그 홀로 날아간다. 묶음은 전시사 목록의 "위치" 거르기와 같다(`hallgroups.js`).
const HALL_CHIPS = HALL_GROUPS;

// 관심 회사를 동선 차례대로, 날짜마다 번호를 붙여 돌려준다. rows는 id → 전시사 줄(받은 것만).
export function interestPins(rows, spots) {
  const counter = new Map();
  const pins = [];
  for (const it of getInterests()) {
    const row = rows.get(it.id);
    const booth = row?.[7]?.[0];
    const spot = spotOf(spots, booth);
    const day = it.day || 0;
    const no = (counter.get(day) || 0) + 1;
    counter.set(day, no);
    if (spot) pins.push({ ...spot, id: it.id, seen: !!it.seen, no, day, name: row[1], booth });
  }
  return pins;
}

export async function render({ rest = [] } = {}) {
  const places = await getPlaces();
  // 폰에 넣은 정식 배치도(web/floorplan.js). 안 넣은 폰이면 plan은 null이고, 아래의 pv · F · planned가 하는 일은 하나도 돌지 않는다.
  if (planLate()) forgetPlan(); // 지난번에 저장소가 대답하지 않았으면 다시 읽어 본다
  const plan = await getPlan();
  const pv = plan ? await import('../planview.js').catch(() => null) : null;
  const F = pv ? pv.floorState(plan) : null; // 건물마다 고른 층
  const planDay = pv ? pv.day(plan.got) : '';
  const L = layout(places);
  const placeBy = new Map(L.list.map((p) => [p.k, p]));
  const placeKo = new Map(places.places.map((p) => [p.k, p.ko]));
  const pad = (b, m) => [b[0] - m, b[1] - m, b[2] + m, b[3] + m];
  // "전체": 장소(홀 · 호텔)를 다 덮는 칸. 전시장 밖 점(멀리 있는 곳)은 끌어서 본다.
  const all = pad(L.box, 120);
  const LABEL = MIN_FONT * mapScale(); // 글자 크기 단계가 크면 지도 글자도 130%까지 키운다
  // 번호 동그라미의 반지름(화면 px). 부스 칸이 동그라미보다 크게 보이면 동그라미는 칸의 오른쪽 위 모서리로 간다(sizeMarks). 그 가운데(세계 좌표)를 센다.
  const PIN_R = 11 * (LABEL / MIN_FONT);
  const pinCenter = (p, unit) => ((p.w || 0) > unit * PIN_R * 1.2 ? [p.x + p.w / 2, p.z - (p.d || 0) / 2] : [p.x, p.z]);
  let view = [...all];
  // 돌린 각(라디안, 0 = 북쪽이 위). R: 세계 → 돌린 칸(view가 적힌 좌표), Ri: 그 반대. 돌리지 않았으면 둘 다 그대로다.
  let rot = 0, rc = 1, rs = 0;
  const setRot = (a) => { rot = Math.abs(a) < 1e-6 ? 0 : a; rc = Math.cos(rot); rs = Math.sin(rot); };
  const R = (x, z) => (rot ? [x * rc - z * rs, x * rs + z * rc] : [x, z]);
  const Ri = (X, Z) => (rot ? [X * rc + Z * rs, -X * rs + Z * rc] : [X, Z]);
  const boxOf = (pts4) => [Math.min(...pts4.map((p) => p[0])), Math.min(...pts4.map((p) => p[1])), Math.max(...pts4.map((p) => p[0])), Math.max(...pts4.map((p) => p[1]))];
  const corners = (b) => [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]];
  // 세계의 상자를 돌린 칸의 상자로(그 상자가 다 들어오게 볼 때) · 지금 보이는 곳을 세계의 상자로(무엇이 화면에 있는지 고를 때).
  const rbox = (b) => (rot ? boxOf(corners(b).map(([x, z]) => R(x, z))) : b);
  const seenBox = () => (rot ? boxOf(corners(view).map(([X, Z]) => Ri(X, Z))) : view);
  // 손으로 옮길 수 있는 끝: 장소와 전시장 밖 점을 다 덮는 상자(보이는 자리의 가운데가 이 안에 머문다).
  const bounds = pad(bbox([...corners(L.box), ...L.city.map((c) => c.center)]), 120);

  // ---- 늦게 받는 자료: 처음에는 장소(places)만으로 그린다. 홀로 가까이 가면 그 홀의 전시사 줄을 받는다.
  let meta = null;                 // 분야 · 나라 · 링크 (홀 자료에도 같이 있다)
  const rows = new Map();          // id → 줄
  const boothEx = new Map();       // "장소|부스" → 줄들
  let spots = new Map();           // "장소|부스" → { x, z, official? }
  let boothList = [];              // 부스 점 + 글자 자료
  const loaded = new Set();        // 받은 홀
  let fullDone = false;
  let shown = false; // 이 지도가 화면에 붙은 적이 있다
  const gone = () => shown && !mapx.isConnected; // 다른 화면으로 떠났다: 받은 자료를 셈하지 않는다
  let official = { places: {} };
  let three = null;                // 3D 지도(누를 때 불러온다)
  let boothHalls = new Set();      // 부스가 있는 장소
  let realHalls = new Set();       // 그 가운데 자리가 모두 정식인 장소
  let paintRough = null;           // "부스 자리는 대략" 줄을 보이거나 숨긴다(아래 조립에서 채운다)
  let paintCompass = null;         // 나침반 단추(돌렸거나 기울였을 때만 보인다)
  let info = null;
  let table = null;
  let indoorPaths = { halls: {}, read: '' };
  let fullOnce = null;
  const pending = new Map();
  let pins = [];
  const rides = rideSpots(places); // 루프 · 모노레일 역과 타는 곳의 높이(장소 자료의 rides)
  let planMarks = [];              // 지금 화면에 놓인 장소 표시
  let chosenSpot = '';             // 고른 표시(장소 목록 · 표시를 눌렀을 때)
  let stopList = [];               // 넣은 동선의 정류장(R85). 자리를 모르는 줄까지 모두. 지도에 찍는 것은 pins에 든다
  let who = getStopsWho();         // 동선에서 고른 한 사람(R92, 「사람」의 id). ''이면 모두. 다른 사람만의 정류장은 옅어지고 이름 · 다음 갈 곳에서 빠진다
  const mine = (p) => !p.stop || forWho(p.stop, who);
  let focusToday = false;          // 고른 날이 고를 때의 「오늘」이었나: 자정을 넘기면 새 오늘로 넘어간다(turnStops)
  let dayFocus = rest[0] === 'day' && rest[1] != null && Number.isFinite(Number(rest[1])) ? Number(rest[1]) : null; // 갈 곳 탭에서 "지도에서 보기"로 왔을 때 그 날
  let oursOn = rest[0] === 'day' || String(getNav()?.id || '').startsWith('stop:'); // 앱에 든 차례(R93)도 보이나(R95): 날을 골라 왔거나, 그 차례의 한 곳으로 가던 길 안내를 이을 때만
  // 부스의 색은 분야가 처음 값이다(R86). 전에는 한 색이 처음 값이었으므로, 전에 골라 둔 한 색은 새로 고를 때까지 분야로 본다.
  let colorMode = load('mapColor.v2', null) ?? load('mapColor.v1', 'plain');
  if (!MODES.some((m) => m.k === colorMode) || (colorMode === 'plain' && load('mapColor.v2', null) == null)) colorMode = 'group';
  const mapx = el('div', { class: 'mapx', 'data-level': 'campus' });
  const page = el('div', { class: 'page mappage' });
  const navbar = el('div', { class: 'navbar', hidden: true });
  let nav = null;            // 길 안내 중인 곳 { id, name, key, code, place, spot }
  let navFollow = true;      // 걸으면 지도가 따라온다 (손으로 끌면 멈춘다)
  // 따라가기 속의 「나」(R83): 지금 화면에 선 자리 · 옮겨 가는 중인가 · 걸은 길을 보이는 중인가
  let meShown = null;
  let meMove = null;
  let showTrail = false;
  let following = false; // 따라가기를 켰나
  let meLook = null;     // 3D에 넘긴 「나」의 모습 { mode, label, rough }
  let navOwnsFollow = false; // 따라가기를 안내가 켰나

  const addRows = (doc, only) => {
    meta ||= { cats: doc.cats, catsKo: doc.catsKo, countries: doc.countries, link: doc.link, v: doc.v };
    for (const raw of doc.ex) {
      const row = rows.get(raw[0]) || (rows.set(raw[0], raw), raw);
      for (const b of raw[7]) {
        const { code, place } = splitBooth(b);
        if (only && place !== only) continue;
        const key = `${place}|${code}`;
        const list = boothEx.get(key) || [];
        if (!list.includes(row)) list.push(row);
        boothEx.set(key, list);
      }
    }
  };
  function rebuild(only) {
    const got = boothSpots(places, { ex: [...rows.values()] }, official);
    spots = new Map(only ? [...spots, ...[...got].filter(([k]) => k.startsWith(`${only}|`))] : got);
    boothList = [...spots].map(([key, s]) => {
      const bar = key.indexOf('|');
      return { key, x: s.x, z: s.z, w: s.w, d: s.d, official: !!s.official, code: key.slice(bar + 1), ring: s.ring, floor: s.floor, lost: s.lost };
    });
    // 부스 자리가 모두 정식 배치도에서 온 장소: 그 홀을 볼 때는 "부스 자리는 대략" 줄을 숨긴다.
    const tally = new Map();
    for (const [key, s] of spots) { if (s.lost) continue; const k = key.slice(0, key.indexOf('|')); const t = tally.get(k) || [0, 0]; t[0] += 1; if (s.official) t[1] += 1; tally.set(k, t); }
    boothHalls = new Set(tally.keys());
    realHalls = new Set([...tally].filter(([, [n, o]]) => n === o).map(([k]) => k));
    three?.setBooths(F ? boothList.filter((b) => !b.lost) : boothList);
    keyLater();
    paintRough?.();
    colorOf = null;
    wayFresh = false;
    if (osmReady) warmWays();
    afterData();
  }
  async function ensureHall(k) {
    if (fullDone || loaded.has(k)) return;
    if (pending.has(k)) return pending.get(k);
    const job = (async () => {
      const [doc] = await Promise.all([getHall(k), getOfficialSpots().then((o) => { official = o; })]);
      if (!doc) { await ensureFull(); return; }
      if (fullDone || gone()) return;
      addRows(doc, k);
      loaded.add(k);
      rebuild(k);
    })().finally(() => pending.delete(k));
    pending.set(k, job);
    return job;
  }
  // 분야 표(data/categories.json). 못 받으면 부스는 모두 「그 밖」 색이고 카드의 분야 줄은 없다.
  const needTable = async () => { table ||= await getCategories().catch(() => null); };
  function ensureFull() {
    fullOnce ||= (async () => {
      const [doc, o] = await Promise.all([getExhibitors(), getOfficialSpots()]);
      if (gone()) { fullOnce = null; return; }
      official = o;
      addRows(doc);
      fullDone = true;
      rebuild();
    })().catch((e) => { fullOnce = null; missed = true; if (owed) back(); throw e; });
    return fullOnce;
  }
  // 못 받은 전시사 자료는 인터넷이 다시 이어졌다고 폰이 알릴 때 한 번 더 받는다. 끊긴 동안 되풀이해 묻지 않는다. 지도를 다시 열면 처음부터 받는다.
  // 받는 도중에 이어졌다고 알리면 적어 두었다가, 그 받기가 실패했을 때 한 번 더 받는다.
  let missed = false; // 한 번 못 받았다
  let owed = false; // 받는 도중에 이어졌다
  const back = async () => {
    if (fullDone || !mapx.isConnected) { window.removeEventListener('online', back); return; }
    if (!missed) { owed = !!fullOnce; return; }
    missed = owed = false;
    info ||= await getInfo().catch(() => null);
    ensureFull().catch(() => {});
  };
  window.addEventListener('online', back);
  // 날 번호(1/6 → 1)를 알아야 넣은 동선을 찍는다.
  const infoReady = getInfo().then((i) => { info = i; if (mapStops().length) afterData(); }).catch(() => {});

  // ---- 그림 층
  const roads = svg('g', { fill: 'none', stroke: T.road, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
    ...places.roads.map((r) => svg('polyline', { points: pts(r.pts.map(([x, z]) => L.W(r.c, x, z))), 'stroke-width': r.w * (places.campuses.find((c) => c.k === r.c).toWorld.scale) })));
  const decor = svg('g', { fill: T.decor }, ...places.decor.map((d) => svg('polygon', { points: pts(d.poly.map(([x, z]) => L.W(d.c, x, z))) })));
  // 타고 다니는 길의 꼴 셋(web/ways.js): 지하 = 끊은 겹줄, 고가 = 가로 마디가 선 줄, 땅 위(셔틀) = 홑 끊은 줄(두 정류장을 곧게 이었다).
  const links = svg('g', { class: 'way-ground', fill: 'none', stroke: T.link, 'stroke-dasharray': '18 14', 'stroke-width': 5, opacity: 0.8 },
    ...places.links.map((k) => { const a = L.W(k.from.c, ...k.from.at), b = L.W(k.to.c, ...k.to.at); return svg('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1] }); }));
  // 오픈스트리트맵의 건물 · 길 · 모노레일(ODbL). 지도를 열 때 받아 장소 아래에 깐다. 못 받으면 장소 모양과 큰길만으로 그린다.
  const osmLayer = svg('g', { 'pointer-events': 'none' });
  const flatPts = (f) => { let out = ''; for (let i = 0; i + 1 < f.length; i += 2) out += `${f[i]},${f[i + 1]} `; return out; };
  const OSM_ROAD_W = [0, 18, 13, 9, 6, 3];
  // 루프 · 모노레일의 줄: 갈래마다 web/ways.js의 꼴대로 겹쳐 긋는다. 땅 위로 나온 루프 앞길은 가는 이은 줄이다.
  let named = []; // 줄 옆에 놓는 글: 「지하 · 루프」 「고가 · 모노레일」
  const WAY_W = 2;
  const wayGroup = (way, lines) => (partsOf(way) || [{ paint: 'line', mul: 0.7, add: 0 }]).map((p) => svg('g', { class: `way-${way}`, fill: 'none', stroke: p.paint === 'case' ? T.panel : T.transit, 'stroke-width': partWidth(p, WAY_W), 'stroke-dasharray': partDash(p, WAY_W).join(' ') || null, 'stroke-linejoin': 'round' }, ...lines.map((f) => svg('polyline', { points: flatPts(f), 'vector-effect': 'non-scaling-stroke' }))));
  getOsm().then((m) => {
    if (!m?.buildings) return;
    osmLayer.replaceChildren(
      svg('g', { fill: 'none', stroke: T.road, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, ...m.roads.map((r) => svg('polyline', { points: flatPts(r[2]), 'stroke-width': OSM_ROAD_W[r[0]] || 4 }))),
      svg('g', { fill: T.decor, stroke: T.road, 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke' }, ...m.buildings.map((b) => svg('polygon', { points: flatPts(b[4]) }))),
      ...wayGroup('ground', (m.loop || []).filter((l) => !l[0]).map((l) => l[1])), ...wayGroup('under', (m.loop || []).filter((l) => l[0]).map((l) => l[1])), ...wayGroup('high', m.rail));
    named = wayNames(m);
    mapx.dataset.osm = String(m.buildings.length);
  }).catch(() => {});
  // 실내 표시(R68): 회의실 방 칸 · 실내 통로 · 에스컬레이터 · 승강기 · 출입구. 홀 단계부터 보인다(캠퍼스 단계에서는 CSS가 숨긴다).
  // 방 칸과 에스컬레이터 · 승강기 · 출입구는 공식 캠퍼스 지도에서 읽은 대략의 자리(places.indoor), 통로와 일부 계단 · 승강기는 오픈스트리트맵이다.
  const indoorLayer = svg('g', { class: 'indoor', 'pointer-events': 'none' });
  const indoorMarks = [];
  const ind = places.indoor || {};
  const indoorRooms = (ind.rooms || []).map(([k, ko, box]) => { const poly = roomPoly(box); return { k, ko, box, poly, center: [(poly[0][0] + poly[2][0]) / 2, (poly[0][1] + poly[2][1]) / 2] }; });
  // 퐁텐블로 · 윈에서 한 층을 고르면 같은 건물의 다른 층은 방 칸 · 방 이름 · 부스 칸을 감춘다(floors.js).
  let coveredFloors = new Set();
  const choosePlace = (k) => {
    three?.choose(k);
    coveredFloors = otherFloors(k);
    for (const g of indoorLayer.querySelectorAll('[data-floor]')) g.style.display = coveredFloors.has(g.dataset.floor) ? 'none' : '';
    drawBooths();
  };
  // 표시 그림(화면 px 크기, 가운데가 0,0): 에스컬레이터 · 계단 = 계단 무늬 네모, 승강기 = 세로줄 네모, 출입구 = 작은 짙은 네모.
  const glyph = (kind) => (kind === 'steps'
    ? svg('g', {}, svg('rect', { x: -5, y: -4, width: 10, height: 8, fill: T.panel, stroke: T.ink2, 'stroke-width': 1.3 }), svg('polyline', { points: '-3,2 -1,2 -1,0 1,0 1,-2 3,-2', fill: 'none', stroke: T.ink2, 'stroke-width': 1.3 }))
    : kind === 'lift'
      ? svg('g', {}, svg('rect', { x: -4, y: -4, width: 8, height: 8, fill: T.mint, stroke: T.accent, 'stroke-width': 1.3 }), svg('line', { x1: 0, y1: -2.5, x2: 0, y2: 2.5, stroke: T.accent, 'stroke-width': 1.3 }))
      : svg('g', {}, svg('rect', { x: -2.5, y: -3, width: 5, height: 6, fill: T.ink2, stroke: T.panel, 'stroke-width': 1 })));
  function buildIndoor(m) {
    const near = nearPlaces(L.list);
    const mark = (kind, x, z) => { const g = glyph(kind); g.dataset.at = `${x} ${z}`; indoorMarks.push(g); return g; };
    const mid = (f) => { const i = Math.floor(f.length / 4) * 2; return [f[i], f[i + 1]]; };
    const osmLines = (m?.corridors || []).map(([, f]) => f).filter((f) => { for (let i = 0; i + 1 < f.length; i += 2) if (near(f[i], f[i + 1])) return true; return false; });
    indoorMarks.length = 0;
    indoorLayer.replaceChildren(
      svg('g', { fill: 'none', stroke: T.ink2, 'stroke-width': 1, 'stroke-opacity': 0.7, 'vector-effect': 'non-scaling-stroke' }, ...indoorRooms.map((r) => (r.box.length === 4
        ? svg('rect', { x: r.box[0], y: r.box[1], width: r.box[2] - r.box[0], height: r.box[3] - r.box[1], 'data-floor': r.k, 'vector-effect': 'non-scaling-stroke' })
        : svg('polygon', { points: pts(r.poly), 'data-floor': r.k, 'vector-effect': 'non-scaling-stroke' })))),
      svg('g', { fill: 'none', stroke: T.ink2, 'stroke-width': 1.8, 'stroke-dasharray': '5 3', 'vector-effect': 'non-scaling-stroke' }, ...[...osmLines, ...(ind.corridors || []).map(([, f]) => f)].map((f) => svg('polyline', { points: flatPts(f), 'vector-effect': 'non-scaling-stroke' }))),
      ...(m?.steps || []).map(([, , f]) => mid(f)).filter(([x, z]) => near(x, z)).map(([x, z]) => mark('steps', x, z)),
      ...(ind.steps || []).map(([, , [x0, z0, x1, z1]]) => mark('steps', (x0 + x1) / 2, (z0 + z1) / 2)),
      ...(m?.elevators || []).filter(([, x, z]) => near(x, z)).map(([, x, z]) => mark('lift', x, z)),
      ...(ind.elevators || []).map(([, x, z]) => mark('lift', x, z)),
      ...(ind.entrances || []).filter((e) => e[3] !== 'guess').map(([, x, z]) => mark('door', x, z)));
    mapx.dataset.indoor = String(indoorRooms.length + indoorMarks.length);
    lastUnit = 0;
    if (mapx.isConnected) sizeMarks();
  }
  getOsm().then((m) => buildIndoor(m), () => buildIndoor(null));
  const shapes = svg('g', { stroke: T.accent, 'stroke-width': 1.5, 'vector-effect': 'non-scaling-stroke' });
  const boothLayer = svg('g', {});
  // 길 두 가지(R77): 차례 선(routeLayer) · 길 안내 선(navLayer). 둘 다 부스 칸 위, 표시 · 번호 핀 · 글자 **아래**에 그린다(길이 글자를 덮지 않는다).
  // 굵기는 routeWidth(멀리 2px → 가까이 4.5px) + 흰 테(양쪽 1px)이고 sizeMarks가 확대에 맞춰 다시 적는다.
  // 길은 그림이다: 화면 읽개에는 아래 판의 글("→ 회사 · 거리 · 걷는 시간")이 같은 것을 말한다.
  const routeLayer = svg('g', { fill: 'none', 'pointer-events': 'none', class: 'route-order', 'aria-hidden': 'true' });
  const navLayer = svg('g', { fill: 'none', 'pointer-events': 'none', class: 'route-nav', 'aria-hidden': 'true' });
  const marks = svg('g', {});
  const pinLayer = svg('g', {});
  const labelLayer = svg('g', { 'pointer-events': 'none', 'font-weight': 700 });
  const me = svg('g', { id: 'me-layer' });
  const planned = pv ? pv.planLayers({ svg, T, plan, state: F }) : null;
  const signs = markLayer({ svg, T }); // 장소 표시: 루프 · 모노레일 역(모든 폰), 배치도의 화장실 · 에스컬레이터 …(넣은 폰)
  const world = svg('g', { class: 'world' }, osmLayer, roads, decor, links, shapes, indoorLayer, ...(planned ? [planned.ground] : []), boothLayer, routeLayer, navLayer, marks, signs.node, pinLayer, labelLayer, me);
  // role은 group이다(img면 안의 홀 단추가 화면 읽개에 안 보인다). 손짓 대신: 화살표 = 옮기기, + · − = 크기, 0 = 북쪽을 위로, 홀은 Tab으로 골라 Enter.
  const board = svg('svg', { class: 'map', role: 'group', 'aria-roledescription': '지도', 'aria-label': `CES 2027 캠퍼스 지도. 화살표로 옮기고 더하기 빼기로 크기를 바꿔요. ${pv ? `홀 안 자리는 폰에 넣은 정식 배치도다(받은 날 ${planDay})` : '홀 안 부스 자리는 짐작이에요'}.` }, world);
  // 지도가 놓이는 칸(2D의 svg나 3D의 canvas가 들어간다). 크기는 이 칸에서 잰다.
  const frame = el('div', { class: 'map-frame' }, board);

  for (const p of L.list) {
    const shape = svg('polygon', { points: pts(p.world), fill: FILL[p.kind] || T.place, tabindex: 0, role: 'button', 'aria-label': p.ko });
    shape.dataset.k = p.k;
    if (F && plan.places.has(p.k) && (p.kind === 'hall' || p.kind === 'room')) shape.setAttribute('class', 'plan-cover'); // 가까이 보면 배치도의 바닥이 대신 선다
    shape.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); pickPlace(p); } });
    shapes.append(shape);
  }

  // ---- 보는 칸과 그리기
  // 지도 칸의 크기는 한 번 재서 둔다(끄는 동안 장면마다 다시 재면 브라우저가 그때마다 화면을 다시 셈한다). 화면 크기가 바뀌면 measure가 비운다.
  let sizeCache = null;
  const boardSize = () => { if (sizeCache) return sizeCache; const size = { width: frame.clientWidth || 360, height: frame.clientHeight || 520 }; if (frame.isConnected && frame.clientWidth) sizeCache = size; return size; };
  const unitNow = () => widthOf(view) / boardSize().width;
  let lastUnit = 0;
  let lastRot = 0;
  let worldRot = NaN;
  let drawn = null;       // 부스 점을 그려 둔 칸
  let chosenBooth = null;
  let routeTarget = null;
  let colorOf = null;
  let chip = null;

  function sizeMarks() {
    const unit = unitNow();
    lastUnit = unit;
    lastRot = rot;
    const back = rot ? ` rotate(${(-rot * 180 / Math.PI).toFixed(2)})` : '';
    for (const g of marks.children) g.querySelector('circle').setAttribute('r', (unit * (g.dataset.city ? 8 : 5)).toFixed(2));
    for (const g of indoorMarks) g.setAttribute('transform', `translate(${g.dataset.at})${back} scale(${unit.toFixed(4)})`);
    for (const g of pinLayer.children) {
      const r = unit * PIN_R;
      g.querySelector('circle').setAttribute('r', r.toFixed(2));
      const t = g.querySelector('text');
      t.setAttribute('font-size', (unit * LABEL).toFixed(2));
      // 부스 칸이 번호 원보다 크게 보이면 번호를 칸의 오른쪽 위 모서리로 옮겨 강조색 칸이 보이게 한다.
      const bw = Number(g.dataset.bw) || 0, bd = Number(g.dataset.bd) || 0;
      g.setAttribute('transform', bw > r * 1.2 ? `translate(${(bw / 2).toFixed(2)} ${(-bd / 2).toFixed(2)})` : '');
      if (rot || t.hasAttribute('transform')) t.setAttribute('transform', rot ? `rotate(${(-rot * 180 / Math.PI).toFixed(2)} ${t.getAttribute('x')} ${t.getAttribute('y')})` : '');
    }
    // 글자: 놓은 점에 붙은 채, 크기는 화면에서 그대로(확대하는 동안 커지지 않게) · 돌려도 바로 서게.
    for (const t of labelLayer.children) t.setAttribute('transform', `translate(${t.dataset.at})${back} scale(${(unit / Number(t.dataset.unit)).toFixed(4)})`);
    for (const g of navLayer.querySelectorAll('.way-tag')) g.setAttribute('transform', `translate(${g.dataset.at})${back} scale(${unit.toFixed(4)})`);
    signs.size(unit, back);
    sizeRoutes(unit);
    const endPin = me.querySelector('[data-endpin]');
    if (endPin && nav) endPin.setAttribute('transform', endPinAt(unit, back).transform);
  }
  // 끝 핀의 자리: 가는 곳에 번호 동그라미가 있으면 핀 끝이 동그라미 위 가장자리에 닿게 세운다(번호를 가리지 않는다). 없으면 부스 자리를 짚는다.
  // 돌려도 핀은 화면에서 바로 선다(back). 화면 px로 핀의 네모(rect)도 돌려준다(글자가 그 위에 놓이지 않게).
  function endPinAt(unit, back) {
    const p = nav ? pins.find((q) => q.id === nav.id && Math.hypot(q.x - nav.spot.x, q.z - nav.spot.z) < 1) : null;
    const [x, z] = p ? pinCenter(p, unit) : [nav.spot.x, nav.spot.z];
    const lift = p ? PIN_R + 1 : 0;
    return { x, z, lift, transform: `translate(${x} ${z})${back} scale(${unit.toFixed(4)}) translate(0 ${(-lift).toFixed(2)})` };
  }
  // 길의 굵기: 멀리 보면 가늘고 가까이 보면 조금 굵다(routeWidth). 줄마다 배율(rk) · 흰 테(radd) · 꼴(rstyle: dots = 짐작 점선, dash = 다른 날)을 적어 두었다.
  // 굵기 걸음(0.25px)이 바뀌었거나 줄을 새로 그렸을 때만 적는다(확대하는 동안 프레임마다 적지 않는다).
  let routeSized = 0;
  function sizeRoutes(unit, fresh = false) {
    const base = routeWidth(unit);
    if (!fresh && base === routeSized) return;
    routeSized = base;
    mapx.dataset.routeW = String(base);
    for (const layer of [routeLayer, navLayer]) {
      for (const node of layer.children) {
        if (node.dataset.rk == null) continue;
        const w = base * Number(node.dataset.rk) + Number(node.dataset.radd || 0);
        node.setAttribute('stroke-width', w.toFixed(2));
        const core = base * Number(node.dataset.rk);
        if (node.dataset.rstyle === 'dots') node.setAttribute('stroke-dasharray', `0.01 ${(core * 2.1).toFixed(2)}`);
        else if (node.dataset.rstyle === 'dash') node.setAttribute('stroke-dasharray', `${(core * 2.6).toFixed(2)} ${(core * 2.4).toFixed(2)}`);
      }
    }
  }
  // 길 한 줄을 그릴 마디들: 흰 테(있으면) + 색 줄. 3D에도 같은 것을 넘긴다(line3).
  function routeNodes(points, { color = T.accent, k = 1, cased = true, style = 'solid', alpha = 1, today = false, band = false, surface = null } = {}) {
    const mk = (stroke, add, under = false) => {
      const n = svg('polyline', { points: pts(points), stroke, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke', opacity: alpha });
      n.dataset.rk = String(k);
      n.dataset.radd = String(add);
      if (style !== 'solid' && !under) n.dataset.rstyle = style;
      if (surface) n.dataset.on = surface; // 어느 바닥(장소 · 배치도의 층)의 줄인가
      return n;
    };
    const out = cased ? [mk(T.panel, ROUTE_CASE, band), ...(band ? [mk(NAV_BAND, 0, true)] : []), mk(color, 0)] : [mk(color, 0)];
    out.forEach((n, i) => { n.dataset.case = i < out.length - 1 ? '1' : ''; });
    if (today) out[out.length - 1].dataset.today = '1';
    return out;
  }
  // 실제 길 그물(오픈스트리트맵 길 · 실내 통로). 지도가 뜬 뒤 한 번 만들고, 만들어지면 길을 다시 그린다. 없으면 곧게 잇는다.
  let roadNet = null;
  let lookLater = null; // 길 자료가 들어오기 전에 누른 「길 보기」
  let osmDoc = null, osmReady = false; // 길 찾기(web/wayfind.js)가 쓰는 원본. 못 받아도 홀 안의 길은 찾는다
  let railLines = []; // 모노레일 줄(세계 좌표). 타고 있을 때 이름을 붙이는 데만 쓴다
  let navPath = null; // 길 안내 선: { pts: 길의 모든 점, meters: 길을 따라 잰 거리(곧게 이었으면 null) }
  const pathMeters = (list) => list.reduce((sum, p, i) => (i ? sum + Math.hypot(p[0] - list[i - 1][0], p[1] - list[i - 1][1]) : 0), 0);
  const roadCache = new Map();
  const roadBetween = (a, b) => {
    if (!roadNet) return null;
    const key = `${Math.round(a[0])},${Math.round(a[1])}>${Math.round(b[0])},${Math.round(b[1])}`;
    if (!roadCache.has(key)) { if (roadCache.size > 200) roadCache.clear(); roadCache.set(key, roadPath(roadNet, a, b)); }
    return roadCache.get(key);
  };
  const idleDo = (f) => { if ('requestIdleCallback' in window) window.requestIdleCallback(f, { timeout: 1200 }); else setTimeout(f, 200); };
  // 걷는 길의 세상도 쉴 때 짓는다. 지은 뒤 지금 보이는 길을 다시 그린다.
  Promise.all([getOsm().catch(() => null), getIndoorPaths().then((g) => { indoorPaths = g; }).catch(() => {})]).then(([m]) => idleDo(() => {
    osmDoc = m; osmReady = true;
    if (!mapx.isConnected) return;
    if (nav || pins.length) ways();
    warmWays();
    mapx.dataset.waynet = '1'; // 시험이 기다리는 표시
    drawMe?.();
    showWayFloors();
    if (nav && navFollow) navView();
    lookLater?.();
    lookLater = null;
  }));
  getOsm().then((m) => {
    if (!m?.roads?.length) return;
    // 그물 짓기는 한 번에 수십 ms가 든다. 첫 그림 · 첫 손짓과 겹치지 않게 브라우저가 쉴 때 짓는다.
    railLines = (m.rail || []).map((flat) => { const out = []; for (let i = 0; i + 1 < flat.length; i += 2) out.push([flat[i], flat[i + 1]]); return out; });
    const build = () => {
      if (gone()) return;
      roadNet = roadGraph(m);
      mapx.dataset.roadnet = String(roadNet.edges.length / 2);
    };
    idleDo(build);
  }).catch(() => {});
  // 한 프레임에 한 번: 보는 칸만 바꾼다. 점 · 글자는 손을 뗄 때(settle) 다시 놓는다.
  function draw() {
    board.setAttribute('viewBox', `${view[0].toFixed(2)} ${view[1].toFixed(2)} ${widthOf(view).toFixed(2)} ${(view[3] - view[1]).toFixed(2)}`);
    const unit = unitNow();
    if (rot !== worldRot) { worldRot = rot; world.setAttribute('transform', rot ? `rotate(${(rot * 180 / Math.PI).toFixed(3)})` : ''); paintCompass?.(); }
    const zoomed = !lastUnit || Math.abs(unit - lastUnit) / lastUnit > 0.004;
    if (zoomed || rot !== lastRot) { sizeMarks(); if (zoomed) drawMe?.(); }
    const level = levelOf(widthOf(view));
    if (mapx.dataset.level !== level) {
      mapx.dataset.level = level;
      // 처음 한 번 위에 뜨는 "부스 자리는 대략" 줄은 캠퍼스 단계에서 숨는다. 그 줄이 드나들면 찾기 칸 아래 끝을 다시 잰다(멈춘 뒤에).
      if (rough && rough.parentElement === topBar) setTimeout(() => { if (mapx.isConnected && !feel.busy()) { measure(); settle(); } }, 400);
    }
    if (F) mapx.dataset.plan = widthOf(view) < pv.PLAN_W ? '1' : '0';
    paintRough?.();
    needDots();
  }
  function needDots() {
    const w = widthOf(view);
    planned?.drawGround(w, seenBox());
    if (w >= BOOTH_BOXES) { if (drawn) { boothLayer.replaceChildren(); drawn = null; } return; }
    const v = seenBox();
    if (!drawn || v[0] < drawn[0] || v[1] < drawn[1] || v[2] > drawn[2] || v[3] > drawn[3] || w / drawn.w > 1.4 || w / drawn.w < 0.55) drawBooths();
  }
  const setView = (v) => { view = v; };

  // 부스 칸(대략 네모, web/boothgrid.js): 보이는 칸보다 조금 넓게 그려 두어, 끌 때 빈 곳이 보이지 않게 한다.
  // 칸의 색은 분야(R86, 칠하기를 바꾸면 그 색). 관심 · 갈 곳에 넣은 회사의 칸은 강조색 테를 두른다(한 색으로 볼 때는 칸을 강조색으로 채운다). 고른 칸은 검은 테, 명함 넣는 부스는 붉은 테.
  function drawBooths() {
    const w = widthOf(view);
    if (w >= BOOTH_BOXES) { boothLayer.replaceChildren(); drawn = null; return; }
    const v = seenBox();
    const mx = (v[2] - v[0]) * 0.5, mz = (v[3] - v[1]) * 0.5;
    const box = [v[0] - mx, v[1] - mz, v[2] + mx, v[3] + mz];
    box.w = w;
    drawn = box;
    const marksNow = getMarks();
    colorOf ||= makeColorer();
    const mine = new Set(pins.map((p) => boothKey(p.booth)));
    const nodes = [];
    for (const b of boothList) {
      if (b.x < box[0] || b.x > box[2] || b.z < box[1] || b.z > box[3] || !boothOn(b)) continue;
      if (!F && coveredFloors.has(b.key.slice(0, b.key.indexOf('|'))) && !mine.has(b.key)) continue;
      const on1 = b.key === chosenBooth;
      const marked = !!marksNow[b.key];
      const own = mine.has(b.key);
      const edge = on1 ? T.ink : marked ? T.warn : own ? T.accent : null;
      // 정식 배치도의 칸은 진짜 모양이고, 갈 곳이 아닌 칸은 옅게 둔다(장소 표시가 먼저 읽히게). 칸의 색은 그대로 분야다.
      const cell = b.ring ? svg('polygon', { points: pts(b.ring), fill: own && colorMode === 'plain' ? T.accent : colorOf(b.key), 'fill-opacity': edge ? 0.85 : 0.42, stroke: edge || T.ink2, 'stroke-width': edge ? 2.5 : 0.25, ...(edge ? { 'vector-effect': 'non-scaling-stroke' } : {}), 'pointer-events': 'none' }) : svg('rect', { x: (b.x - b.w / 2).toFixed(2), y: (b.z - b.d / 2).toFixed(2), width: b.w.toFixed(2), height: b.d.toFixed(2), fill: own && colorMode === 'plain' ? T.accent : colorOf(b.key), stroke: edge || 'none', 'stroke-width': edge ? 2.5 : 0, 'vector-effect': 'non-scaling-stroke', 'pointer-events': 'none' });
      cell.dataset.key = b.key;
      if (own) cell.dataset.mine = '1';
      nodes.push(cell);
      if (nodes.length >= 2500) break;
    }
    boothLayer.replaceChildren(...nodes);
  }
  // 그릴 부스인가: 배치도에 없는 번호(자리를 모른다)와 고르지 않은 층의 부스는 그리지 않는다.
  const boothOn = (b) => !b.lost && (!b.floor || !F || F.on(b.floor));
  function makeColorer() {
    if (!meta) return () => T.plain;
    return boothColorer(colorMode, { ...meta, ex: [...rows.values()] }, table, (key) => boothEx.get(key) || []);
  }
  // 카드에 적는 분야 한 줄(R86): 색만으로 말하지 않는다. 자료에 갈래가 없으면 없다고 적는다.
  function fieldLine(list, key) {
    if (!meta || !table || !list.length) return null;
    const k = boothGrouper({ ...meta, ex: list }, table, () => list)(key);
    const color = colorMode === 'group' ? groupColor(k) : null;
    const why = k !== 'etc' ? (list.length > 1 ? ' (가장 많은 쪽)' : '') : list.some((r) => r[4]) ? '' : ' (CES 자료에 갈래가 없어요)';
    return el('p', { class: 'note card-field' }, color ? el('i', { style: `background:${color}` }) : null, el('span', { text: `분야: ${groupName(k, table)}${why}` }));
  }

  // 한 줄 소개(R93): 카드에서 이름 바로 아래, 무엇을 하는 곳인지 먼저 읽힌다. 소개가 없는 회사는 분야만 보인다(지어내지 않는다).
  const whatLine = (row, key) => (introOf(row[0]) ? el('p', { class: 'card-what' }, tie(introOf(row[0]))) : fieldLine([row], key));
  // 「길 안내 시작」: 카드의 이름 · 자리 줄 바로 아래에 하나. 작은 폰 · 가장 큰 글자에서도 카드가 처음 선 높이에서 눌린다. 지도에 자리가 없는 곳에는 칸도 없다.
  const goLine = (go) => el('div', { class: 'actions card-go' }, el('button', { class: 'btn', type: 'button', text: '길 안내 시작', onclick: go }));

  // 지도에 이름이 보이는 갈 곳(R86): 동선을 넣었으면 그 날(고른 날, 안 골랐으면 오늘이나 다가오는 날) 동선의 정류장만.
  // 그 날 동선이 비었으면 그 날에 넣은 관심 회사, 동선을 넣지 않은 폰이면 관심 회사 모두. 나머지는 번호와 색만 보이고, 누르면 이름이 나온다.
  function isNamed(p) {
    if (!stopList.length || (!p.stop && !stopsMine)) return true; // 앱에 든 차례(R93)만 있는 폰: 내가 고른 회사의 이름을 가리지 않는다
    const day = dayFocus ?? stopsDay();
    return p.day === day && (p.stop ? mine(p) : !stopList.some((q) => q.day === day));
  }
  // 층으로 나눈 호텔(퐁텐블로 · 윈 · 앙코르)의 방 이름도 같은 규칙이다(R88): 이름이 보이는 갈 곳이나 고른 부스가 든 방만(방을 짐작한 부스는 세지 않는다). 층 · 입구 이름은 길을 찾는 글자라 늘 보인다.
  function roomNamed(k, poly) {
    if (!otherFloors(k).size) return true;
    const has = (key, p) => !!p?.room && key.startsWith(`${k}|`) && inside([p.x, p.z], poly);
    return has(chosenBooth || '', spots.get(chosenBooth)) || shownPins().some((p) => isNamed(p) && has(boothKey(p.booth), p));
  }
  // 누르거나 찾아서 고른 부스의 이름. 여러 회사가 같이 쓰는 부스는 찾은 회사의 이름을 먼저 보인다.
  let chosenName = '';
  const chosenLabel = () => {
    const b = chosenBooth ? spots.get(chosenBooth) : null;
    return b && !pins.some((p) => isNamed(p) && boothKey(p.booth) === chosenBooth) ? { key: chosenBooth, x: b.x, z: b.z, text: `${splitCode(chosenBooth)} ${clip(chosenName || boothEx.get(chosenBooth)?.[0]?.[1] || '', 14)}`.trim() } : null;
  };
  const splitCode = (key) => key.slice(key.indexOf('|') + 1);

  // 놓을 글자 모으기 (확대 단계마다 다르다)
  function candidates(level, W, H) {
    const w = widthOf(view);
    const unit = w / W;
    // 세계의 점 → 화면의 자리(px). 돌렸으면 돌린 뒤의 자리다.
    const at = (x, z) => { const [X, Z] = R(x, z); return [(X - view[0]) / unit, (Z - view[1]) / unit]; };
    const sx = (x, z) => at(x, z)[0], sy = (x, z) => at(x, z)[1];
    const near = (x, z, m = 60) => { const [px, py] = at(x, z); return px > -m && px < W + m && py > -m && py < H + m; };
    const cs = [];
    if (level === 'campus') {
      for (const c of L.campuses) { const x = (c.box[0] + c.box[2]) / 2; cs.push({ id: `c:${c.k}`, x: sx(x, c.box[1] - 55), y: sy(x, c.box[1] - 55), text: c.ko, size: LABEL + 1, prio: 100, anchor: 'middle' }); }
    }
    for (const p of L.list) {
      if (!near(p.center[0], p.center[1], 40)) continue;
      const big = p.kind === 'hall' || p.kind === 'hotel';
      if (level === 'campus' && !big) continue;
      if (level !== 'campus' && !big && w > 900) continue;
      if (F && w < pv.PLAN_W && (!F.placeOn(p.k) || (p.kind === 'room' && plan.places.has(p.k)))) continue; // 고르지 않은 층의 홀 이름은 놓지 않는다
      cs.push({ id: `p:${p.k}`, x: sx(p.center[0], p.center[1]), y: sy(p.center[0], p.center[1]), text: shortName(p.ko), size: LABEL, prio: big ? (level === 'hall' ? 60 : level === 'campus' ? 50 : 30) : 20, anchor: 'middle' });
    }
    for (const n of named) {
      if (level === 'booth') break;
      const mid = cover(), seen = n.at.filter(([x, z]) => !(F && w < pv.PLAN_W && pv.onFloor(F, x, z))).map(([x, z]) => at(x, z)).filter(([x, y]) => x > 50 && x < W - 50 && y > mid.top + 14 && y < H - mid.bottom - 14).sort((a, b) => Math.hypot(a[0] - mid.ax, a[1] - mid.ay) - Math.hypot(b[0] - mid.ax, b[1] - mid.ay));
      if (seen.length) { const [x, y] = seen[0]; cs.push({ id: `w:${n.way}`, x, y, text: n.text, size: LABEL, prio: 48, anchor: 'start', dx: 12, flip: true, around: 18 }); }
    }
    // 역의 이름은 누른 역만 놓는다(R86과 같은 규칙). 지하 · 고가는 표시 안의 글자로 늘 보인다.
    for (const m of planMarks) if (m.spots[0].kind && m.ids.includes(chosenSpot) && !(F && w < pv.PLAN_W)) cs.push({ id: `k:${m.ids[0]}`, x: m.sx, y: m.sy, text: rideLabel(m), size: LABEL, prio: 97, anchor: 'start', dx: m.w / 2 + 7, flip: true, around: m.h / 2 + LABEL * 0.65 + 6 });
    if (F && w < pv.PLAN_W) cs.push(...planLabels(w, at, near));
    if (!F && w <= 620) {
      for (const r of indoorRooms) {
        if (coveredFloors.has(r.k) || !near(r.center[0], r.center[1], 0) || !roomNamed(r.k, r.poly)) continue;
        cs.push({ id: `ir:${r.k}:${r.ko}`, x: sx(r.center[0], r.center[1]), y: sy(r.center[0], r.center[1]), text: r.ko, alts: [r.ko.replace(/ [\dA-Z(].*$/, '')], size: LABEL, prio: 18, anchor: 'middle' });
      }
    }
    for (const r of roadLabels) {
      if (level === 'booth' || !near(r.x, r.z, 20)) continue;
      cs.push({ id: `r:${r.name}:${r.x | 0}`, x: sx(r.x, r.z), y: sy(r.x, r.z), text: r.name, size: LABEL, prio: 12, anchor: 'middle', road: true });
    }
    for (const c of L.city) {
      if (!near(c.center[0], c.center[1], 40)) continue;
      cs.push({ id: `y:${c.k}`, x: sx(c.center[0], c.center[1]), y: sy(c.center[0], c.center[1]), text: c.ko, size: LABEL, prio: 70, anchor: 'start', dx: 12 });
    }
    for (const m of places.landmarks) {
      if (level === 'campus') break;
      const spot = landmarkAt(m);
      if (m.kind === 'transit' || (F && m.kind === 'stairs')) continue; // 역은 높이가 적힌 표시(signs)가 맡는다
      if (!spot || !near(spot[0], spot[1], 40)) continue;
      cs.push({ id: `m:${m.ko}`, x: sx(spot[0], spot[1]), y: sy(spot[0], spot[1]), text: m.board === 'under' ? `${m.ko} · 지하` : m.ko, size: LABEL, prio: 65, anchor: 'start', dx: 9 });
    }
    if (level !== 'campus') {
      // 이름은 갈 곳만(isNamed). 나머지 부스는 색만 있고, 확대해도 이름이 나오지 않는다(R86).
      // 이름은 번호 동그라미의 오른쪽에 붙인다(동그라미가 부스 모서리로 옮겨 갔으면 그 자리에서).
      for (const p of shownPins()) {
        if (!near(p.x, p.z, 60) || !isNamed(p)) continue;
        const [cx, cz] = pinCenter(p, unit);
        cs.push({ id: `n:${p.id}`, x: sx(cx, cz), y: sy(cx, cz), text: `${clip(p.name, 12)}${floorTag(p)}`, alts: [`${clip(p.name, 7)}${floorTag(p)}`], size: LABEL, prio: 95, anchor: 'start', dx: Math.round(PIN_R) + 4, flip: true, around: PIN_R + LABEL * 0.65 + 6, pin: true });
      }
    }
    const pick = chosenLabel();
    if (pick && near(pick.x, pick.z, 20)) cs.push({ id: `b:${pick.key}`, x: sx(pick.x, pick.z), y: sy(pick.x, pick.z), text: pick.text, alts: [clip(pick.text, 10), splitCode(pick.key)], size: LABEL, prio: 96, anchor: 'start', dx: 11, flip: true, around: LABEL * 0.65 + 12 });
    return cs;
  }
  // 길 이름: 이름이 있는 길의 가운데에 놓는다 (공식 LVCC 지도의 길 이름).
  const roadLabels = places.roads.filter((r) => r.name).map((r) => {
    const pts = r.pts.map(([x, z]) => L.W(r.c, x, z));
    let total = 0;
    for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    let left = total / 2;
    for (let i = 1; i < pts.length; i++) {
      const seg = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      if (left <= seg) { const t = left / seg; return { name: r.name, x: pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, z: pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t }; }
      left -= seg;
    }
    return { name: r.name, x: pts[0][0], z: pts[0][1] };
  });
  const landmarkAt = (m) => (m.at ? L.W(m.c, ...m.at) : (() => { const s = spots.get(`${m.place}|${m.booth}`); return s ? [s.x, s.z] : null; })());

  // 지도 위 표시의 화면 네모(px): 번호 동그라미 · 내 자리(점 · 고리) · 길 안내의 끝 핀 · 실내 표시(에스컬레이터 · 승강기 · 출입구).
  // 글자는 이 위에 놓지 않는다. 구글맵처럼 걸리면 그 글자는 비키거나(around · alts) 숨는다. 표시는 늘 글자보다 앞선다.
  function markRects(level, unit) {
    const at = (x, z) => { const [X, Z] = R(x, z); return [(X - view[0]) / unit, (Z - view[1]) / unit]; };
    const box = ([x, y], hw, hh = hw, up = 0) => [x - hw, y - hh - up, x + hw, y + hh - up];
    const out = shownPins().map((p) => box(at(...pinCenter(p, unit)), PIN_R - 2)); // 글자 네모에는 틈(pad)이 붙어 있어 2px 덜 잡는다(제 이름이 막히지 않게)
    const where = getWhereNow();
    const mine = myPoint(where);
    // 내 자리: 부스로 맞췄으면 점 + 작은 고리(16px), GPS면 넓은 고리 안의 가운데 점만(넓은 고리 아래 글자는 그대로 읽힌다).
    if (mine) out.push(box(at(...mine), where.by === 'gps' ? 8 : 17));
    if (nav) {
      const end = endPinAt(unit, '');
      const [x, y] = at(end.x, end.z);
      out.push([x - 8.5, y - end.lift - 23, x + 8.5, y - end.lift + 1]);
    }
    for (const g of navLayer.querySelectorAll('.way-tag')) { const [x, y] = at(...g.dataset.at.split(' ').map(Number)); out.push([x - 4, y - 27, x + 9 + Number(g.dataset.w), y + 4]); }
    if (level !== 'campus' && !F) for (const g of indoorMarks) { const [x, z] = g.dataset.at.split(' ').map(Number); out.push(box(at(x, z), 5, 4)); }
    return out;
  }

  const LABEL_PAD = 5; // 글자 네모 둘레의 틈(px)
  function relayout() {
    const { width: W, height: H } = boardSize();
    const level = levelOf(widthOf(view));
    const unit = widthOf(view) / W;
    // 글자는 보이는 자리에만 놓는다: 위 찾기 칸 · 홀 칩 뒤, 아래 판 뒤, 오른쪽 아래 단추 뒤(가로 화면이면 왼쪽 한 줄 뒤)에는 놓지 않는다.
    const cv = cover();
    const blocked = [[0, 0, W, cv.top - 4], [0, H - cv.bottom + 4, W, H]];
    if (cv.left) blocked.push([0, 0, cv.left, H]);
    if (ctls.offsetHeight && sheet.state() !== 'full') { const f = frame.getBoundingClientRect(), c = ctls.getBoundingClientRect(); blocked.push([c.left - f.left - 6, c.top - f.top - 6, c.right - f.left + 6, c.bottom - f.top + 6]); }
    const pinRects = markRects(level, unit);
    blocked.push(...pinRects);
    blocked.push(...layMarks(W, H, unit, pinRects));
    const placed = layoutLabels(candidates(level, W, H), { width: W, height: H }, { pad: LABEL_PAD, blocked });
    const nodes = [];
    const back = rot ? ` rotate(${(-rot * 180 / Math.PI).toFixed(2)})` : '';
    for (const c of placed) {
      // 글자는 그 점(세계 좌표)에 붙이고, 점에서 글자까지의 틈(dx · dy)과 글자 크기는 놓을 때의 축척으로 적는다. 움직이는 동안 sizeMarks가 축척 · 방향만 고친다.
      const [ax, az] = Ri(view[0] + c.x * unit, view[1] + c.y * unit);
      const where = `${ax.toFixed(2)} ${az.toFixed(2)}`;
      // 오른쪽에 못 놓아 왼쪽 · 위 · 아래로 비킨 글자(side)는 놓인 네모의 왼쪽 끝에서 시작한다.
      const dx = c.side ? c.rect[0] + LABEL_PAD - c.x : c.dx || 0, dy = c.side ? (c.rect[1] + c.rect[3]) / 2 - c.y : c.dy || 0;
      const t = svg('text', { transform: `translate(${where})${back} scale(1)`, x: (dx * unit).toFixed(2), y: (dy * unit).toFixed(2), 'font-size': (c.size * unit).toFixed(2), 'text-anchor': c.side || c.anchor === 'start' ? 'start' : 'middle', 'dominant-baseline': 'central', fill: T.ink, stroke: T.panel, 'stroke-width': (unit * 3.2).toFixed(2), 'stroke-linejoin': 'round', 'paint-order': 'stroke' });
      t.dataset.at = where;
      t.dataset.unit = String(unit);
      t.textContent = c.text;
      nodes.push(t);
    }
    labelLayer.replaceChildren(...nodes);
    paintKey();
    mapx.dataset.labels = String(placed.length);
  }

  // 손을 떼거나 날아가기가 끝났을 때: 점 · 글자를 다시 놓고, 보이는 홀의 자료를 받는다.
  let settleTimer = 0;
  function settle() {
    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => {
      if (!mapx.isConnected) return;
      drawBooths();
      relayout();
      drawMe?.();
      loadVisible();
      paintChips();
      planFocus();
    }, 120);
  }
  // 가까이 보는 홀(셋까지)의 전시사 줄을 받는다. 멀리서는 받지 않는다.
  function loadVisible() {
    const w = widthOf(view);
    if (w >= 1300) return;
    const v = seenBox();
    const near = L.list.filter((p) => { const b = bbox(p.world); return b[2] > v[0] && b[0] < v[2] && b[3] > v[1] && b[1] < v[3]; })
      .sort((a, b) => Math.hypot(a.center[0] - (v[0] + v[2]) / 2, a.center[1] - (v[1] + v[3]) / 2) - Math.hypot(b.center[0] - (v[0] + v[2]) / 2, b.center[1] - (v[1] + v[3]) / 2))
      .slice(0, 3);
    for (const p of near) ensureHall(p.k).catch(() => {});
  }

  // ---- 자료가 들어온 뒤: 관심 회사 번호 점과 선, 랜드마크, 점 · 글자
  // 지도의 번호: 그 날의 동선(R85)이 먼저, 그 날로 정해 둔 관심 회사는 그 뒤 번호로 잇는다. 동선에 든 부스의 관심 회사는 번호를 두 번 찍지 않는다.
  const stopPlaceOf = (k) => placeBy.get(k) || L.city.find((p) => p.k === k); // 전시장 밖 공개 장소(places.json의 cityPlaces)도 장소 기호로 받는다
  const mapStops = () => (oursOn ? getStops() : getMyStops());
  let everyDay = false;            // "모두 보기"를 눌렀다
  let stopsMine = false;           // 폰에 넣은 동선인가(아니면 앱에 든 차례, R93)
  // 그냥 연 지도에는 앱에 든 차례(R93)의 번호를 찍지 않는다(R95): 번호 스무남은 개가 홀과 층을 덮는다. 일정 화면의 「이 날 동선을 지도에서 보기」로 왔을 때만 보이고, 「모두 보기」를 누르면 다시 걷힌다. 폰에 넣은 동선은 늘 보인다.
  function readPins() {
    if (who && !getStopsPeople().some((x) => x.id === who)) who = ''; // 새 동선에 없는 사람을 골라 두었으면 모두 보기로
    stopsMine = getMyStops().length > 0;
    stopList = stopPins(mapStops(), { info, places, spotOf: (b) => spotOf(spots, b), placeOf: stopPlaceOf, seen: getStopsSeen(), skip: getStopsSkip() });
    const here = stopList.filter(placed);
    const taken = new Set(stopList.map((p) => p.stop.부스).filter(Boolean));
    const last = new Map(stopList.map((p) => [p.day, p.no]));
    pins = [...here, ...interestPins(rows, spots).filter((p) => !taken.has(p.booth)).map((p) => {
      if (!last.has(p.day)) return p;
      last.set(p.day, last.get(p.day) + 1);
      return { ...p, no: last.get(p.day) };
    })];
    paintStops();
  }
  function afterData() {
    readPins();
    drawPins();
    drawMarks();
    if (!mapx.isConnected) return;
    drawBooths();
    relayout();
    drawMe?.();
    rebuildChips();
  }
  // 넣은 동선이 있는 날을 골랐으면 그 날 것만 보인다(정류장이 많아 다른 날 번호 · 선이 겹치면 길이 안 읽힌다). 아니면 다른 날은 흐리게 둔다.
  // 앱에 든 차례만 있는 폰(R93)은 날을 안 골랐을 때 하루치 차례(오늘이나 다가오는 날)만 보인다: 누구나 이 화면으로 시작하는데 사흘 번호 70여 개가 겹치면 하나도 못 읽는다. "모두 보기"나 「전체」를 누르면 다 보인다. 내가 고른 회사는 늘 보인다.
  const autoDay = () => (dayFocus != null || stopsMine || everyDay || !stopList.length ? null : stopsDay()); // 고르지 않았는데 하루치만 보이는 그 날
  const shownPins = () => {
    if (stopList.some((p) => p.day === dayFocus)) return pins.filter((p) => p.day === dayFocus);
    const day = autoDay();
    return day == null ? pins : pins.filter((p) => !p.stop || p.day === day);
  };
  function drawPins() {
    pinLayer.replaceChildren(...shownPins().map((pin) => {
      const g = svg('g', { 'data-pin': pin.id, 'data-bw': pin.w || 0, 'data-bd': pin.d || 0, role: 'button', tabindex: 0, 'aria-label': `${pin.no}번 ${pin.name}` },
        svg('circle', { cx: pin.x, cy: pin.z, ...(pin.lost ? { fill: T.panel, stroke: T.accent, 'stroke-dasharray': '3 2.5', 'data-lost': '1' } : { fill: T.accent, stroke: T.panel }), 'stroke-width': 1.5, 'vector-effect': 'non-scaling-stroke', opacity: (dayFocus != null && pin.day !== dayFocus) || !mine(pin) ? 0.25 : pin.seen || (floorTag(pin) && !pin.lost) ? 0.5 : 1 }));
      const text = svg('text', { x: pin.x, y: pin.z, 'text-anchor': 'middle', 'dominant-baseline': 'central', fill: pin.lost ? T.accent : T.panel, 'font-weight': 800, 'pointer-events': 'none' });
      text.textContent = String(pin.no);
      g.append(text);
      g.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); openPin(pin.id); } });
      return g;
    }));
    drawSteps();
    sizeMarks();
    sync3d();
  }
  // ---- 통로를 따라가는 길(R89, web/wayfind.js). 세상은 한 번 짓고, 부스 자료가 들어오면 그물만 다시 짠다.
  const NAV_K = 1.6;   // 길 안내 선은 차례 선보다 굵다
  const NAV_BAND = withAlpha(T.accent, 0.35); // 점선(대략) 아래에 까는 옅은 띠
  const OFF_WAY = 25;  // 길에서 이만큼(m) 벗어나면 다시 찾는다
  let wayNet = null, wayFresh = false, wayPlan = null, wayRev = 0;
  function ways() {
    if (!osmReady) return null;
    const plan = official?.plan || null;
    if (!wayNet || wayPlan !== plan) { wayNet = makeWorld({ places, osm: osmDoc, guess: indoorPaths, boxes: spots, plan }); wayPlan = plan; wayFresh = true; wayRev += 1; }
    if (!wayFresh) { wayNet.setBoxes(spots); wayFresh = true; wayRev += 1; }
    return wayNet;
  }
  // 처음 누를 때 기다리지 않게 세상과 바닥 그물을 쉴 때 하나씩 미리 지어 둔다. 들를 곳이 있는 바닥부터.
  // 그물 하나에 수십 ms가 든다(배치도의 홀은 더). 손가락이 지도를 움직이는 동안과 뗀 뒤 잠깐은 짜지 않는다.
  const HAND_REST = 700;
  let warming = false, handAt = -HAND_REST;
  for (const t of ['pointerdown', 'pointermove', 'pointerup', 'wheel']) mapx.addEventListener(t, () => { handAt = performance.now(); }, { capture: true, passive: true });
  function warmWays() {
    if (warming) return;
    warming = true;
    const go = () => {
      const rest = handAt + HAND_REST - performance.now();
      if (rest > 0 && mapx.isConnected) { setTimeout(() => idleDo(go), rest); return; }
      warming = false;
      if (!mapx.isConnected || !ways()?.warm(pins.map((p) => p.place?.k || (p.booth ? splitBooth(p.booth).place : '')))) return;
      mapx.dataset.warm = String(Number(mapx.dataset.warm || 0) + 1); // 시험이 센다
      warmWays();
    };
    idleDo(go);
  }
  const placeOfFloor = (id) => wayNet?.surfaces.get(id)?.places[0];
  const floorName = (id) => (id?.startsWith('f:') ? plan.buildingOf.get(plan.floors.get(id.slice(2)).b).ko : placeBy.get(placeOfFloor(id))?.ko || '');
  // 정식 배치도를 넣은 폰에서 지금 켜지 않은 층의 길인가. 켠 층의 부스 · 벽 위에 다른 층의 길이 진하게 겹치면 막힌 곳을 지나는 듯 보여서 옅게만 둔다.
  const planFloor = (surface) => (surface?.startsWith('f:') ? surface.slice(2) : null);
  const offFloor = (surface) => !!F && !!surface?.startsWith('f:') && !F.on(surface.slice(2));
  // 길의 끝점: 번호 점 · 안내 목적지(둘 다 x · z나 spot을 가진다) · 내 자리
  const endAt = (place, code, at) => { const b = spots.get(`${place}|${code}`) || plan?.booths.get(`${place}|${code}`); return { at, place: placeBy.has(place) ? place : undefined, code: code || '', floor: b?.floor, lost: !!b?.lost }; };
  const endOf = (p) => (p.spot ? endAt(p.place?.k, p.code, [p.spot.x, p.spot.z]) : endAt(splitBooth(p.booth).place, splitBooth(p.booth).code, [p.x, p.z]));
  // GPS는 층을 모른다: 사람이 고른 층 → 앞에 있던 층(was) → 가는 곳과 같은 건물이면 그 층 → 지도에 켠 층 → 가장 낮은 층(floorAt). gps가 참이면 짐작한 층이다.
  let oldCover = null; // 앞 걸음에서 고른 층(배치도 없는 폰): 다음 곳으로 넘어가면 쓰지 않는다
  const dropPicks = () => { F?.unpick(); oldCover = coveredFloors; };
  // 앞 곳을 떠나는 사람이 있던 바닥: 앞 곳의 층. 앞 곳의 층이 안 적혀 있으면 앞 길이 닿은 바닥.
  // 걸어서 닿을 틈도 없이 「다음」을 눌러 넘겨 보는 중이면(1초에 2.5m보다 빨라야 닿는다) 앞 곳에 간 것이 아니다: 걷던 바닥이다.
  const leftOf = (prev, at) => {
    const e = endOf(prev), end = floorOn(prev.way, Infinity);
    const skipped = prev.kind === 'me' && prev.way && Date.now() - prev.since < prev.way.meters * 400 && Math.hypot(at[0] - prev.spot.x, at[1] - prev.spot.z) > 40;
    if (skipped) return { surface: floorOn(prev.way, prev.gone) };
    return e.floor ? e : end ? { surface: end } : e;
  };
  // 안내를 새로 켰을 때의 앞 곳: 그 날 바로 앞 차례를 다녀왔으면 거기에 있던 것으로 본다. 앞 차례는 고른 사람(R92)의 것에서 찾는다(beforeFor)
  const seenBefore = (id) => { const now = pins.find((p) => p.id === id), list = now ? pins.filter((p) => p.day === now.day && placed(p)) : [], p = beforeFor(list.filter((q) => !q.skip), now, who); return p?.seen ? endOf(p) : null; };
  let lastSeen = null; // 이 화면에서 마지막으로 「다녀왔다」를 누른 곳: 건너뛴 앞 차례로 되돌아갈 때도 떠나는 층은 여기다
  const navWas = (at) => (nav.on ? { surface: nav.on } : nav.prev ? leftOf(nav.prev, at) : lastSeen || seenBefore(nav.id));
  const myEnd = (where, at, to, was = null) => (where?.by === 'booth' ? endAt(where.place, where.code, at)
    : { at, gps: true, ...(ways() ? floorAt(wayNet, at, to, { was, picked: (s) => (F ? !!s.floor && F.picked(s.floor.id) : coveredFloors.size > 0 && coveredFloors !== oldCover && !s.places.some((k) => coveredFloors.has(k))), shown: (s) => !!F && !!s.floor && F.kept(s.floor.id) }) : null) });
  // 날을 보는 동안의 길은 「지금 → 다음 한 곳」 하나다. 지금 = 내 자리, 모르면 바로 앞 차례, 그것도 없으면 그 홀의 입구.
  // 나머지 차례는 줄로 잇지 않는다(번호와 판의 「차례」가 말한다). 타고 가는 걸음은 걷는 길처럼 보이지 않게 얇은 끊은 선, 땅속 루프는 줄이 없다.
  // 찾은 길을 들고 있는 자리: 같은 곳으로 가는 동안에는 처음 찾은 길을 그대로 두고 온 만큼(gone)만 센다(위치가 흔들릴 때마다 길이 바뀌지 않게). 길에서 벗어나면 다시 찾는다.
  let pressed = 0; // 사람이 층 단추를 누른 수: 층을 모르는 GPS 자리에서는 누른 층에서 다시 찾는다
  const held = {};
  function wayTo(slot, at, start, to) {
    const net = ways();
    const from = net && (at || start());
    if (!from) { held[slot] = null; return null; }
    const id = [wayRev, to.at, to.floor, to.code, at ? `me${at.gps ? pressed : ''}` : from.at].join('|');
    let h = held[slot];
    let on = h?.id === id && at && h.way ? progress(h.way, at.at) : null;
    const moved = h?.id === id && at ? Math.hypot(at.at[0] - h.at[0], at.at[1] - h.at[1]) : 0;
    if (h?.id !== id || (moved > 5 && (!on || on.off > OFF_WAY))) {
      h = held[slot] = { id, at: from.at, way: findWay(net, from, to) };
      on = at && h.way ? progress(h.way, at.at) : null;
    }
    return h.way ? { way: h.way, gone: on?.s || 0 } : null;
  }
  const nowEnd = (to, was) => { const where = getWhereNow(), at = meMove && meShown ? meShown : myPoint(where); return at ? myEnd(where, at, to, was) : null; };
  let stepKey = '', stepLost = false; // stepLost: 다음 곳까지 길을 몰라 줄이 하나도 없다
  function drawSteps(hide = !!nav) {
    const next = hide ? null : nextOfDay();
    const pin = next ? pins.find((p) => p.id === next.id && placed(p)) : null;
    let lines = [], lost = false;
    if (pin && ways()) {
      const to = endOf(pin), at = nowEnd(to, lastSeen || seenBefore(pin.id));
      const prev = beforeFor(pins.filter((p) => p.day === pin.day), pin, who);
      const ride = !at && prev ? rideOf(pin.stop?.탈것) : '';
      const got = ride === 'under' ? null : wayTo('step', at, () => (prev ? endOf(prev) : entranceOf(wayNet, to)), to);
      if (got) lines = cutAt(got.way, got.gone).rest.map((l) => ({ ...l, color: T.accent, today: true, rk: ride ? 0.6 : 1, cased: !ride && !offFloor(l.surface), style: ride ? 'dash' : l.style, alpha: offFloor(l.surface) ? 0.3 : ride ? 0.55 : 0.95, k: placeOfFloor(l.surface), fl: planFloor(l.surface) }));
      lost = !lines.length && ride !== 'under' && !(got && got.way.meters - got.gone < 10); // 루프는 타는 것이고, 다 왔으면 그을 줄이 없다
    }
    if (lost !== stepLost) { stepLost = lost; if (!hide) paintNav(); }
    const key = JSON.stringify(lines.map((l) => [l.style, l.alpha, l.pts.length, l.pts[0], l.pts[l.pts.length - 1]]));
    if (key === stepKey) return;
    stepKey = key;
    routeLayer.replaceChildren(...lines.flatMap((r) => routeNodes(r.pts, { color: r.color, k: r.rk, cased: r.cased, style: r.style, alpha: r.alpha, today: r.today, band: r.style === 'dots', surface: r.surface })));
    over.routes = lines.flatMap((r) => {
      const under = { ...r, today: false, case: true, ...(r.style === 'dots' ? { style: 'solid' } : {}) };
      return [...(r.cased ? [{ ...under, color: T.panel, add: ROUTE_CASE }] : []), ...(r.style === 'dots' ? [{ ...under, color: NAV_BAND }] : []), r];
    });
    routeSized = 0;
  }
  // 길 위의 짧은 글(「↑ 2층」 「↰」): 화면에서 늘 같은 크기 · 바로 선 채. 3D에는 글자로 넘긴다.
  function tagWay(list) {
    const back = rot ? ` rotate(${(-rot * 180 / Math.PI).toFixed(2)})` : '';
    for (const x of [...list].sort((a, b) => (a.k === 'gap') - (b.k === 'gap'))) { // 「여기부터 모름」은 맨 위에: 다른 글에 가리면 모르는 길을 아는 길로 읽는다
      over.tags.push({ x: x.at[0], z: x.at[1], text: x.tag, fl: planFloor(x.surface) });
      const w = Math.max(22, textWidth(x.tag, LABEL) + 12);
      const g = svg('g', { class: 'way-tag', transform: `translate(${x.at[0]} ${x.at[1]})${back} scale(${unitNow().toFixed(4)})` },
        svg('rect', { x: 8, y: -26, width: w.toFixed(1), height: 20, rx: 10, fill: T.accent, stroke: T.panel, 'stroke-width': 1.5 }), svg('circle', { r: 3.5, fill: T.accent, stroke: T.panel, 'stroke-width': 1.5 }));
      const t = svg('text', { x: 8 + w / 2, y: -15.5, 'text-anchor': 'middle', 'dominant-baseline': 'central', fill: T.panel, 'font-size': LABEL, 'font-weight': 800 });
      t.textContent = x.tag;
      g.dataset.at = `${x.at[0]} ${x.at[1]}`;
      g.dataset.w = w.toFixed(0);
      g.append(t);
      navLayer.append(g);
    }
  }
  // ---- 3D에도 같은 것을 그린다: 2D에 그리는 길 · 내 자리를 모아 3D에 넘긴다(3D는 그리기만 한다).
  const over = { routes: [], lines: [], dots: [], tags: [] };
  const line3 = (points, color, width, dash) => { over.lines.push({ pts: points, color, width, dash }); };
  // 길 안내 선(굵기는 3D가 제 확대에 맞춰 routeWidth로 센다): 흰 테 + 색 줄
  const drawWay = (list, full = 1) => {
    for (const { pts: points, style, surface } of list) {
      const alpha = offFloor(surface) ? 0.3 : full;
      const l = { pts: points, rk: NAV_K, style, alpha, nav: true, k: placeOfFloor(surface), fl: planFloor(surface) };
      const band = alpha === 1 && style === 'dots'; // 대략(점선)도 어디로 가는지 한눈에 보이게 흰 테와 옅은 띠를 깐다
      if (alpha === 1) over.lines.push({ ...l, color: T.panel, add: ROUTE_CASE, case: true, ...(band ? { style: 'solid' } : {}) });
      if (band) over.lines.push({ ...l, color: NAV_BAND, style: 'solid', case: true });
      over.lines.push({ ...l, color: T.accent });
      navLayer.append(...routeNodes(points, { style, k: NAV_K, alpha, cased: alpha === 1, band, surface }));
    }
  };
  const dot3 = (at, r, fill, stroke, width, tag) => { over.dots.push({ x: at[0], z: at[1], r, fill, stroke, width, tag }); };
  function sync3d() {
    if (!three) return;
    const next = nextOfDay();
    const pin = next ? pins.find((p) => p.id === next.id && !p.seen && isNamed(p)) : null;
    three.set({
      pins: shownPins().map((p) => { const b = splitBooth(p.booth); return { id: p.id, key: `${b.place}|${b.code}`, x: p.x, z: p.z, k: b.place, no: p.no, day: p.day, name: p.name, alpha: (dayFocus != null && p.day !== dayFocus) || !mine(p) ? 0.25 : p.seen ? 0.5 : 1, off: !!floorTag(p) && !p.lost, fl: p.floor, named: isNamed(p), tag: floorTag(p), lost: !!p.lost }; }),
      lines: [...over.routes, ...over.lines],
      dots: over.dots,
      tags: over.tags,
      // 다음에 갈 곳: 길 안내 중이면 가는 곳, 아니면 그 날의 다음 곳.
      next: nav ? { id: nav.id, name: nav.name, x: nav.spot.x, z: nav.spot.z, k: nav.place?.k, fl: endOf(nav).floor } : pin ? { id: pin.id, name: pin.name, x: pin.x, z: pin.z, k: splitBooth(pin.booth).place, fl: pin.floor } : null,
      quiet: !!nav,
      route: shownPins() !== pins,
      fill: colorMode === 'plain' ? T.accent : null, // 한 색으로 볼 때만 내 갈 곳의 칸을 강조색으로 채운다
    });
  }
  // 3D에서 지도가 가려지는 곳: 위 찾기 칸 · 아래 카드나 띠 · 오른쪽 단추. 3D는 그 안쪽(보이는 칸)에 맞춰 보고 글자도 거기에만 놓는다.
  function inset3d() {
    const cv = cover();
    const f = frame.getBoundingClientRect(), c = ctls.getBoundingClientRect();
    // 오른쪽 아래 단추는 지도를 치우치게 하지 않는다(엄지 자리에 셋뿐). 글자만 그 자리를 피한다. 판을 거의 다 올리면 단추가 숨는다.
    const shown = c.height > 0 && getComputedStyle(ctls).visibility !== 'hidden' && sheet.state() !== 'full';
    return { top: cv.top, bottom: cv.bottom, left: cv.left, right: 0, blocked: shown ? [[c.left - f.left - 6, c.top - f.top - 6, c.right - f.left, c.bottom - f.top + 6]] : [] };
  }
  // "다음 갈 곳"이 보는 날: 갈 곳 탭에서 넘겨 온 날 → 그 탭에서 고른 날 → 오늘 → 갈 곳이 남은 첫 날. 그 날의 회사만 보이고, 남은 곳이 없으면 띠를 안 보인다.
  function nextOfDay() {
    const list = getInterests();
    let day = dayFocus;
    if (day == null) { try { const saved = sessionStorage.getItem('ces2027.planDay'); if (saved !== null && Number.isFinite(Number(saved))) day = Number(saved); } catch { /* 저장이 막혀도 지도는 된다 */ } }
    if (day == null) day = nowDay();
    if (day == null) day = [...stopList.filter((p) => placed(p) && mine(p)), ...list].filter((it) => !it.seen).map((it) => it.day || 0).sort((a, b) => dayRank(a) - dayRank(b))[0] ?? null;
    return day == null ? null : stopList.find((p) => p.day === day && !p.seen && placed(p) && mine(p)) || nextStop(list, day);
  }
  const nowDay = () => (info ? dayKeyOf(info, fairNow().date) : null); // 오늘이 전시 날이면 그 번호. 라스베이거스의 날이다(걸은 길의 날은 폰의 날 그대로)
  function todayIndex() {
    if (dayFocus != null) return dayFocus;
    const key = nowDay();
    if (key) return key;
    return pins.filter((p) => p.day).map((p) => p.day).sort((a, b) => dayRank(a) - dayRank(b))[0] ?? 9;
  }
  function drawMarks() {
    const nodes = [];
    for (const m of places.landmarks) {
      const at = landmarkAt(m);
      if (!at || m.kind === 'transit' || (F && m.kind === 'stairs')) continue; // 짐작한 에스컬레이터 자리는 정식 배치도가 있으면 놓지 않는다
      const g = svg('g', {}, svg('circle', { cx: at[0], cy: at[1], fill: m.kind === 'badge' ? T.badge : m.kind === 'shuttle' ? T.shuttle : T.transit, stroke: T.panel, 'stroke-width': 1.5, 'vector-effect': 'non-scaling-stroke' }));
      nodes.push(g);
    }
    for (const c of L.city) {
      const g = svg('g', { tabindex: 0, role: 'button', 'aria-label': `${c.ko} (전시장 밖, 자리는 어림)` }, svg('circle', { cx: c.center[0], cy: c.center[1], fill: T.city, stroke: T.ink, 'stroke-width': 1.5, 'vector-effect': 'non-scaling-stroke' }));
      g.dataset.city = c.k;
      g.style.cursor = 'pointer';
      g.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); pickCity(c); } });
      nodes.push(g);
    }
    marks.replaceChildren(...nodes);
    sizeMarks();
  }
  drawMarks();

  // ---- 카드(아래에서 올라온다)와 날아가기
  // 판 하나(R74): 바탕(다음 갈 곳 · 길 안내 · 지도 보기 · 내 위치)과 카드(회사 · 홀 · 찾은 결과)를 같은 판이 담는다. 거의 다 올려도 찾기 칸은 남긴다.
  const sheet = createSheet(mapx, {
    top: () => Math.round(finder.node.getBoundingClientRect().bottom - mapx.getBoundingClientRect().top) + 8,
    // 판 위 끝을 타는 것(단추 · 출처 줄 · 안내)은 transform으로만 따라온다. 가로 화면에서는 판이 왼쪽에 서니 타지 않는다.
    onPlace: (px) => { tightCtls(px); const t = sideNow ? '' : `translate3d(0, ${(-px).toFixed(1)}px, 0)`; for (const n of riders) if (n) n.style.transform = t; },
    onChange: () => { coverCache = null; paintNav(); recenter(); },
    onClose: () => { finder.clear(); if (coveredFloors.size) { choosePlace(null); relayout(); } if (chosenBooth) { chosenBooth = null; chosenName = ''; routeTarget = null; drawBooths(); three?.chooseBooth(null); drawMe(); settle(); } },
  });
  // 지도 가까이 출처 한 줄(오픈스트리트맵 ODbL의 조건).
  const credit = el('p', { class: 'map-credit', text: '© OpenStreetMap 기여자' });
  // 색 풀이(R86): 지도 아래 왼쪽의 작은 단추. 접혀 있을 때는 지금 화면에 있는 색만 점으로, 누르면 이름까지. 부스가 보일 때만 나온다.
  const keyBtn = el('button', { class: 'map-key', type: 'button', hidden: true, 'aria-expanded': 'false', onclick: () => { keyOpen = !keyOpen; keySaid = ''; paintKey(); if (in3d()) three?.redraw(); else settle(); } });
  let keyOpen = false, keySaid = '', keyTimer = 0;
  function boothsInView() {
    if (in3d()) return (three?.boothsOnScreen() || []).map((b) => b.key);
    if (widthOf(view) >= BOOTH_BOXES) return [];
    const cv = cover();
    const { width, height } = boardSize();
    const unit = widthOf(view) / width;
    return boothList.filter((b) => { const [X, Z] = R(b.x, b.z); const x = (X - view[0]) / unit, y = (Z - view[1]) / unit; return x > (cv.left || 0) && x < width && y > cv.top && y < height - cv.bottom; }).map((b) => b.key);
  }
  function paintKey() {
    const all = legend(colorMode);
    const here = all.length && !nav ? new Set(boothsInView().map((key) => (colorOf ||= makeColorer())(key))) : new Set();
    const list = all.filter((l) => here.has(l.color));
    const said = `${keyOpen}|${list.map((l) => l.color + l.ko).join()}`;
    if (said === keySaid) return;
    keySaid = said;
    keyBtn.hidden = !list.length;
    keyBtn.setAttribute('aria-expanded', String(keyOpen));
    keyBtn.setAttribute('aria-label', `색 풀이: ${list.map((l) => l.ko).join(', ')}`);
    keyBtn.replaceChildren(...(keyOpen ? swatches(list) : [el('span', { class: 'map-key-dots' }, list.map((l) => el('i', { style: `background:${l.color}` }))), el('span', { text: '색 풀이' })]));
  }
  const keyLater = () => { clearTimeout(keyTimer); keyTimer = setTimeout(() => { if (mapx.isConnected) paintKey(); }, 160); };
  const foot = el('div', { class: 'map-foot' }, keyBtn, credit);
  const in3d = () => solid.getAttribute('aria-pressed') === 'true';
  let feel = null;
  // 손짓 모듈과 주고받는 카메라: (x, z)는 보이는 자리(찾기 칸 아래 ~ 카드나 띠 위)의 가운데에 오는 땅의 점, k는 1미터가 몇 px인가.
  const anchor2d = () => { const c = cover(); return [c.ax, c.ay]; };
  // 가장 멀리: "전체"가 다 보이는 데까지(화면이 좁으면 MAX_W보다 넓다).
  const feelLimits = () => { const c = cover(); const b = rbox(all); const fitAll = Math.min(Math.max(60, c.visW - 24) / (b[2] - b[0]), c.visH / (b[3] - b[1])); return { box: bounds, kMin: Math.min(c.width / MAX_W, fitAll / 1.02), kMax: c.width / MIN_W, tiltMax: 0 }; };
  const camOf = (v) => { const unit = widthOf(v) / boardSize().width; const a = anchor2d(); const [x, z] = Ri(v[0] + a[0] * unit, v[1] + a[1] * unit); return { x, z, k: 1 / unit, rot, tilt: 0 }; };
  const viewOf = (c) => { const { width, height } = boardSize(); const unit = 1 / c.k; const a = anchor2d(); if (c.rot !== rot) setRot(c.rot); const [X, Z] = R(c.x, c.z); return [X - a[0] * unit, Z - a[1] * unit, X + (width - a[0]) * unit, Z + (height - a[1]) * unit]; };
  const toWorld = (cx, cy) => { const r = board.getBoundingClientRect(); return groundAt(camOf(view), anchor2d(), cx - r.left, cy - r.top); };

  // 지도가 가려지는 곳: 위 찾기 칸 · 홀 칩(TOP), 아래 판, 가로 화면이면 왼쪽 한 줄. 그 안쪽이 "보이는 자리"이고, 고른 곳 · 길은 그 가운데에 맞춘다.
  let TOP = 118;
  let sideNow = false;   // 가로 화면(왼쪽 한 줄)인가. measure가 고친다
  let coverCache = null; // 가려지는 곳은 판 · 화면 크기가 바뀔 때만 다시 잰다(끄는 동안에는 재지 않는다)
  const riders = [];
  // 판과 위 줄 사이가 좁아(작은 폰 · 큰 글자의 길 안내) 세로로 선 단추의 맨 위가 위 줄 밑으로 들어가면, 있던 단추를 옆으로 세운다(app.css의 data-tight). 4px까지는 그대로 눌려서 둔다.
  let mapH = 0;
  function tightCtls(px) {
    if (!mapH) return; // 아직 화면에 붙지 않았다
    const n = [...ctls.children].filter((b) => !b.hidden).length;
    const tight = !sideNow && n > 1 && mapH - px - 12 - (n * 56 - 8) < TOP - 6 - 4;
    if (tight !== (mapx.dataset.tight === '1')) { if (tight) mapx.dataset.tight = '1'; else delete mapx.dataset.tight; }
  }
  let topBar = null; // 위의 찾기 칸 · 홀 칩 줄(아래 조립에서 채운다)
  const sideLayout = () => { try { return matchMedia('(orientation: landscape) and (max-height: 520px)').matches; } catch { return false; } };
  function cover() {
    if (coverCache) return coverCache;
    const { width, height } = boardSize();
    const side = sideLayout();
    const left = side ? Math.min(width * 0.6, (topBar?.offsetWidth || 344) + 16) : 0;
    const top = side ? 12 : TOP;
    // 판을 거의 다 올렸을 때는 반 높이로 센다(그때는 지도가 거의 안 보여 맞출 곳이 없다).
    const rest = sheet.state() === 'full' ? sheet.expectedHeight() : sheet.height();
    const bottom = side ? 12 : Math.min(rest + 8, Math.max(0, height - top - 120));
    const visW = Math.max(60, width - left), visH = Math.max(60, height - top - bottom);
    const got = { width, height, left, top, bottom, visW, visH, ax: left + visW / 2, ay: top + visH / 2 };
    if (frame.isConnected && topBar) coverCache = got;
    return got;
  }
  // box(세계)가 보이는 자리에 다 들어오게 보는 카메라.
  function fitCam(box, side = 12) {
    const c = cover();
    const b = rbox(box);
    const L2 = feelLimits();
    const k = Math.min(L2.kMax, Math.max(L2.kMin, Math.min(Math.max(60, c.visW - 2 * side) / Math.max(1, b[2] - b[0]), c.visH / Math.max(1, b[3] - b[1]))));
    const [x, z] = Ri((b[0] + b[2]) / 2, (b[1] + b[3]) / 2);
    return { x, z, k, rot, tilt: 0 };
  }
  function goBox(box, { ms = 420, side = 12 } = {}) {
    // 3D의 "전체"는 그려진 장소만 본다(전시장 밖 점은 3D에 없다).
    // 3D는 움직이는 모습 없이 바로 건너뛴다: 「움직임이 끝났다」가 안 울리니 층 줄을 여기서 다시 본다(앞에 보던 건물의 줄이 남지 않게).
    if (in3d()) { if (three) { three.look(box === all ? null : box, inset3d()); planFocus(); } else wanted3d = box; return; }
    feel.animateTo(fitCam(box, side), ms);
  }
  function flyTo(x, z, w = 140) {
    feel.animateTo(fitCam([x - w / 2, z - w * 0.28, x + w / 2, z + w * 0.28]), 460);
  }
  // 판의 높이가 바뀌면 보던 곳이 "보이는 자리의 가운데"에 그대로 오게 부드럽게 옮긴다(판에 가려지지 않게).
  let seenAt = null;
  let holdStill = false; // 날이 바뀌어 아래 띠가 생기거나 사라질 때: 사람이 누른 것이 아니니 지도를 화면에서 옮기지 않는다(보이는 자리의 가운데만 새로 잡는다)
  function recenter(ms = 260) {
    if (!mapx.isConnected || !feel) return;
    if (in3d() && three) {
      const c0 = three.getCam(), a0 = three.anchor();
      three.frame(inset3d());
      const a1 = three.anchor();
      if (sheet.state() === 'full' || three.busy() || Math.hypot(a1[0] - a0[0], a1[1] - a0[1]) < 1) { three.redraw(); return; }
      const p = groundAt(c0, a0, a1[0], a1[1]);
      three.setCam({ ...c0, x: p[0], z: p[1] });
      if (holdStill) { three.redraw(); return; }
      three.to({ x: c0.x, z: c0.z }, ms);
      return;
    }
    const c = cover();
    const a1 = [c.ax, c.ay];
    if (seenAt && !holdStill && sheet.state() !== 'full' && !feel.busy() && Math.hypot(a1[0] - seenAt[0], a1[1] - seenAt[1]) >= 1) {
      const w = groundAt(camOf(view), a1, seenAt[0], seenAt[1]);
      feel.animateTo({ x: w[0], z: w[1] }, ms);
    }
    if (sheet.state() !== 'full') seenAt = a1;
    if (!feel.busy()) settle();
  }
  const wrapBox = (list) => { const b = bbox(list.flatMap((p) => p.world)); return pad(b, 28); };

  // 회사 한 곳의 카드
  async function openCompany(row, key) {
    if (!row) return;
    const id = row[0];
    if (!rows.has(id)) await ensureFull().catch(() => {});
    const bk = key || (row[7][0] ? boothKey(row[7][0]) : null);
    const bar = bk ? bk.indexOf('|') : -1;
    const place = bk ? placeBy.get(bk.slice(0, bar)) : null;
    if (bk && !spots.has(bk)) { if (place) await ensureHall(place.k).catch(() => {}); }
    if (place && coveredFloors.has(place.k)) choosePlace(null); // 덮어 둔 층의 회사를 열면 층을 다시 다 보인다
    chosenBooth = bk && spots.has(bk) ? bk : null;
    chosenName = row[1];
    chosenSpot = '';
    if (chosenBooth) showFloorOf(chosenBooth); else if (place) showPlaceFloor(place.k);
    routeTarget = null;
    three?.chooseBooth(chosenBooth);
    await needTable();
    if (!info) info = await getInfo().catch(() => null);
    sheet.open(companyCard(rows.get(id) || row, bk, place), 'half');
    const spot = bk ? spots.get(bk) : null;
    if (spot) { if (in3d()) goBox([spot.x - 80, spot.z - 80, spot.x + 80, spot.z + 80]); else flyTo(spot.x, spot.z, 140); } else if (place) goBox(wrapBox([place]));
    drawBooths();
    drawMe();
  }
  // 자리가 어디서 온 것인지 한 낱말: 정식 배치도면 받은 날과 층, 배치도에 없는 번호면 모름, 그 밖은 짐작.
  const spotChip = (spot) => (!spot ? null : spot.lost ? el('span', { class: 'tag', text: '배치도에 없는 번호 · 자리는 모름' }) : !spot.official ? el('span', { class: 'tag', text: spotTag(spot) }) : spot.floor ? el('span', { class: 'tag mint', text: `${plan.floors.get(spot.floor).ko} · 정식 배치도 ${planDay}` }) : null);
  // ★ · 「다녀왔다」를 폰에 남기지 못했으면 누른 단추 줄 끝에 까닭을 한 줄로 말한다.
  function saveFail(acts) {
    acts.querySelector('.save-fail')?.remove();
    const line = el('p', { class: 'note warn save-fail', role: 'alert', text: whyNotSaved() });
    acts.append(line);
    // 줄이 늘었으니 판 높이를 다시 잰다(안 재면 까닭이 아래 탭 줄에 가린다). 그래도 넘치면(작은 폰 · 큰 글자 · 반만 올라온 카드) 판을 한 단계 올리고, 남는 만큼은 속을 굴린다.
    sheet.refit(); coverCache = null;
    const over = () => line.getBoundingClientRect().bottom - sheet.node.getBoundingClientRect().top + 8 - sheet.height();
    if (over() > 0) sheet.setState(sheet.kind() === 'menu' ? 'half' : 'full');
    if (over() > 0) line.closest('.sheet-body')?.scrollBy(0, over());
  }
  function companyCard(row, bk, place) {
    const [id, name, , country, cats, award] = row;
    const bar = bk ? bk.indexOf('|') : -1;
    const spot = bk ? spots.get(bk) : null;
    const code = bk ? bk.slice(bar + 1) : '';
    const korea = meta?.countries?.indexOf('South Korea');
    const catKo = cats && meta ? cats.split('.').map((c) => meta.catsKo[c] || meta.cats[c]).filter(Boolean) : [];
    const box = el('div', { class: 'card' });
    const interestBtn = el('button', { class: 'btn', type: 'button' });
    // 고름(★): 지도 탭 첫 화면의 "내가 고른 회사"에 든다. 고른 것은 폰에만 남는다.
    const paint = () => {
      const on = hasInterest(id);
      interestBtn.textContent = on ? '★ 고름 · 빼기' : '☆ 고르기';
      interestBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      interestBtn.classList.toggle('ghost', on);
    };
    interestBtn.addEventListener('click', () => { if (toggleInterest(id) === null) { saveFail(interestBtn.parentElement); return; } afterInterests(); paint(); });
    const guide = bk ? guideBlock(bk, place, spot, row) : null;
    const logoBox = el('div', { class: 'card-logo' });
    attachImage(logoBox, id, name, meta);
    const go = bk && spot ? goLine(() => startNav(row, bk)) : null;
    // 부스가 둘 이상인 회사는 자리마다 한 줄(눌러서 그 자리로), 하나뿐이면 한 줄. 자리마다 한 줄이면 길어서 「길 안내 시작」이 그 위에 선다(맨 윗줄들 가운데 "지금 보는 곳"으로 간다).
    const many = boothLines(row[7], (k) => { const p = placeBy.get(k); return p ? shortName(p.ko) : ''; }, { now: bk ? row[7].find((b) => boothKey(b) === bk) : null, pick: (b) => openCompany(rows.get(id) || row, boothKey(b)) });
    const head = el('div', { class: 'card-head' },
      el('h2', { text: name }),
      whatLine(row, bk || ''),
      many ? go : el('p', { class: 'card-where' }, tie(bk ? `부스 ${code} · ${place ? shortName(place.ko) : '장소 모름'}` : '부스 미정')),
      many || go,
      el('p', { class: 'card-tags' },
        spotChip(spot),
        award ? el('span', { class: 'tag mint', text: award & 2 ? '최고 혁신상' : '혁신상' }) : null,
        country >= 0 && country === korea ? el('span', { class: 'tag mint', text: '한국' }) : null),
      introOf(id) ? fieldLine([row], bk || '') : null, // 소개가 없으면 분야가 이미 맨 위에 있다
      catKo.length ? el('p', { class: 'note' }, '갈래: ', catKo.flatMap((w, i) => [i ? ' · ' : '', w.length <= 20 ? el('span', { class: 'fc-tie', text: w }) : w]).filter(Boolean)) : null);
    paint();
    box.append(head,
      el('div', { class: 'card-actions' }, interestBtn),
      guide || '', // 부스가 없는 회사는 길 안내 칸이 없다 (null을 그대로 붙이면 "null" 글자가 보인다)
      el('div', { class: 'row-actions' }, meta?.link ? out(meta.link.replace('{id}', encodeURIComponent(id)), '공식 링크') : null),
      logoBox,
      el('p', { class: 'note card-src' }, tie(`비공식 앱 · 공식 정보는 CES에서 확인${meta?.v ? ` (전시사 목록 ${meta.v} 받음)` : ''}`)));
    return box;
  }
  const afterInterests = () => { readPins(); drawPins(); drawBooths(); relayout(); drawMe(); };

  // ---- 넣은 동선(R85): 정류장의 글 · 카드 · 판의 차례 · 날 고르기. 번호 · 차례 선 · 다음 갈 곳은 관심 회사와 같은 것을 쓴다.
  const openPin = (id) => { const p = pins.find((x) => x.id === id); return p?.stop ? openStop(p) : openCompany(rows.get(id)); };
  const stopPlace = (p) => stopPlaceOf(splitBooth(p.booth).place);
  function stopWhere(p) {
    const place = stopPlace(p), code = splitBooth(p.booth).code;
    return [code ? `부스 ${code}` : '', place ? shortName(place.ko) : ''].filter(Boolean).join(' · ') || (placed(p) ? '' : '자리는 지도에 없어요');
  }
  // 정류장에 붙는 높이의 글: 어느 층인지와 오르내리는 곳(「2층으로 · 에스컬레이터」, 배치도를 넣은 폰) · 역이면 타는 곳이 지상인지 지하인지.
  function stopExtra(p) {
    const lines = [];
    if (F && p.floor) {
      const f = plan.floors.get(p.floor), list = stopList.filter((q) => q.day === p.day), prev = beforeFor(list, list.find((q) => q.id === p.id), who);
      const before = prev?.floor && plan.floors.get(prev.floor).b === f.b ? prev.floor : null;
      const door = plan.buildingOf.get(f.b).levels.find((l) => l.lv === 1)?.floors[0];
      lines.push((before ? pv.climbText(plan, before, p.floor, [prev.x, prev.z]) : f.lv !== 1 && door ? pv.climbText(plan, door, p.floor, null) : '') || f.ko);
    }
    const kind = /모노레일/.test(`${p.stop.글}${p.stop.탈것}`) ? 'rail' : /루프/.test(`${p.stop.글}${p.stop.탈것}`) ? 'loop' : null;
    const st = kind && placed(p) && !p.stop.부스 ? rideNear(rides, p.x, p.z, kind) : null;
    if (st) lines.push(boardText(st.board));
    return lines;
  }
  // 구글맵 길찾기: 위치를 적은 줄은 그 좌표로, 아니면 그 장소로. 차로 가는 곳이면 걷는 길로 묶지 않는다.
  function stopMaps(p) {
    const url = p.stop.위치 ? places.mapsUrls.directions.replace('{query}', encodeURIComponent(p.stop.위치.join(','))) : mapsLink(places, stopPlace(p), 'directions');
    return url && /차|택시|우버|리프트/.test(p.stop.탈것 || '') ? url.replace('&travelmode=walking', '') : url;
  }
  const targetOf = (p) => { const b = splitBooth(p.booth); return { id: p.id, name: p.name, key: `${b.place}|${b.code}`, code: b.code, place: placeBy.get(b.place), spot: { x: p.x, z: p.z }, pin: p.stop ? p : null }; };
  function markSeen(target, on = true) {
    if (!target.pin) return setInterests(getInterests().map((x) => (x.id === target.id ? { ...x, seen: on } : x)));
    const next = { ...getStopsSeen() };
    if (on) next[target.pin.stop.id] = true; else delete next[target.pin.stop.id];
    if (on && getStopsSkip()[target.pin.stop.id]) markSkip(target, false); // 건너뛰기로 했다가 결국 간 곳: 다녀온 것만 남긴다
    return setStopsSeen(next);
  }
  // 「건너뛴다」(R94): 현장에서 안 가기로 한 정류장. 다음 갈 곳이 그 뒤로 넘어가고, 「다시 넣는다」로 되돌린다. 번호는 그대로다.
  function markSkip(target, on = true) {
    const next = { ...getStopsSkip() };
    if (on) next[target.pin.stop.id] = true; else delete next[target.pin.stop.id];
    return setStopsSkip(next);
  }
  function skipIt(target) {
    if (markSkip(target) === false) return false;
    if (guiding(target)) { dropPicks(); endNav(); } // 가던 곳을 건너뛰면 안내도 끝낸다. 거기에 간 것은 아니라 떠나는 곳(lastSeen)은 바꾸지 않는다
    return true;
  }
  const whoNames = (s) => whoText(s, getStopsPeople());
  function openStop(p) {
    const s = p.stop, t = targetOf(p), has = spots.has(t.key);
    if (t.place && coveredFloors.has(t.place.k)) choosePlace(null); // 덮어 둔 층의 정류장을 열면 층을 다시 다 보인다
    chosenBooth = has ? t.key : null;
    chosenName = p.name;
    if (has) showFloorOf(t.key); else if (t.place) showPlaceFloor(t.place.k);
    routeTarget = null;
    three?.chooseBooth(chosenBooth);
    const maps = stopMaps(p);
    const firm = companyAt(s.글, boothEx.get(t.key)); // 여럿이 같이 쓰는 부스에서 어느 회사인지 모르면 없다
    const what = stopIntro(s.글, boothEx.get(t.key), s.부스);
    sheet.open(el('div', { class: 'card stop-card' },
      el('div', { class: 'card-head' }, el('h2', { text: `${p.no} · ${s.글}` }),
        what ? el('p', { class: 'card-what' }, tie(what)) : firm ? fieldLine([firm], t.key) : null,
        el('p', { class: 'card-where' }, tie([s.때, stopWhere(p)].filter(Boolean).join(' · '))),
        placed(p) ? goLine(() => startNavTo(t)) : null,
        el('p', { class: 'card-tags' },
          s.공식 ? el('span', { class: 'tag mint', text: '공식 일정' }) : null,
          p.seen ? el('span', { class: 'tag', text: p.skip ? '건너뜀' : '다녀옴' }) : null,
          s.부스 ? spotChip(p) || (p.rough ? el('span', { class: 'tag', text: '자리는 짐작' }) : null) : null)),
      s.탈것 ? el('p', { class: 'note stop-way', 'data-way': wayOf(s.탈것) }, tie(`여기까지: ${wayLine(s.탈것)}`)) : null,
      stopExtra(p).map((line) => el('p', { class: 'note stop-level' }, tie(line))),
      s.누구?.length ? el('p', { class: 'note stop-who' }, tie(`누구: ${whoNames(s)}`)) : null,
      s.더 ? el('p', { class: 'note' }, tie(s.더)) : null,
      fullDone && (p.rough || p.given) ? el('p', { class: 'note', text: `이 부스 번호가 자료에 없어 ${p.given ? '파일에 적힌 자리' : '홀 가운데'}에 찍었어요.` }) : null,
      el('div', { class: 'actions' },
        maps ? out(maps, '구글맵 길찾기', 'btn ghost') : null,
        has ? el('button', { class: 'btn ghost', type: 'button', text: '이 부스의 회사', onclick: () => pickBooth(t.key) }) : null,
        el('button', { class: 'btn ghost', type: 'button', text: p.skip ? '다시 넣어요' : p.seen ? '안 간 곳으로' : '다녀왔어요', onclick: (ev) => { if (!(p.skip ? markSkip(t, false) : p.seen ? markSeen(t, false) : beenTo(t))) { saveFail(ev.currentTarget.parentElement); return; } sheet.close(); afterInterests(); } }),
        p.seen ? null : el('button', { class: 'btn ghost', type: 'button', text: '건너뛰어요', onclick: (ev) => { if (!skipIt(t)) { saveFail(ev.currentTarget.parentElement); return; } sheet.close(); afterInterests(); } }))), 'half');
    if (placed(p)) { const r = s.부스 ? 80 : 180; if (in3d()) goBox([p.x - r, p.z - r, p.x + r, p.z + r]); else flyTo(p.x, p.z, r * 1.75); }
    drawBooths();
    drawMe();
  }
  // 「다녀왔다」: 길 안내의 단추와 차례 카드의 단추가 같이 쓴다. 안내하던 곳이면 안내도 끝낸다(남긴 칸도 지운다). 다른 곳이면 안내는 그대로다.
  // 회사 카드에서 켠 안내는 차례의 줄과 id가 달라 부스로도 견준다. 차례의 줄끼리는 한 부스를 같이 써도 다른 곳이다.
  const guiding = (t) => !!nav && (nav.id === t.id || (!(nav.pin && t.pin) && !!t.code && nav.key === t.key));
  function beenTo(target) {
    if (markSeen(target) === false) return false; // 폰에 남기지 못했으면 안내도 그대로 둔다
    if (guiding(target)) { dropPicks(); lastSeen = endOf(target); endNav(); }
    return true;
  }
  // 판의 차례: 고른 날, 안 골랐으면 오늘, 오늘 것이 없으면 다가오는 첫 날(다 지났으면 마지막 날).
  const stopsPart = el('section', { class: 'sheet-part stops-part', hidden: true });
  const stopKeys = () => [...new Set(stopList.map((p) => p.day))];
  const dayName = (day) => (day === nowDay() ? '오늘' : (dayByKey(info, day)?.ko || '').split(' ')[0]);
  function stopsDay() {
    const keys = stopKeys();
    if (keys.includes(dayFocus)) return dayFocus;
    if (keys.includes(nowDay())) return nowDay();
    const iso = fairNow().date;
    return keys.find((k) => dayByKey(info, k).date >= iso) ?? keys[keys.length - 1];
  }
  function paintStops() {
    const day = stopList.length ? stopsDay() : null;
    stopsPart.hidden = day == null;
    if (day == null) { stopsPart.replaceChildren(); return; }
    const list = stopList.filter((p) => p.day === day);
    stopsPart.dataset.day = String(day);
    // 다음 한 곳이 가장 먼저 읽히게(R93): 그 줄만 크게, 한 줄 소개와 함께. 다녀온 곳은 아래에 접는다(번호는 그대로).
    const goal = goalOf(list, who);
    const row = (p) => {
      const what = p === goal ? stopIntro(p.stop.글, boothEx.get(targetOf(p).key), p.stop.부스) : '';
      return el('button', { class: 'pick-row stop-row', type: 'button', 'data-stop': p.stop.id, 'aria-current': p === goal ? 'true' : null, onclick: () => openStop(p) },
        el('b', {}, tie([p.no, p.stop.때, p.stop.글].filter(Boolean).join(' · '))),
        what ? el('span', { class: 'stop-what' }, tie(what)) : null,
        el('span', {}, tie([p === goal ? '다음 갈 곳' : p.skip ? '건너뜀' : p.seen ? '다녀옴' : '', p.stop.공식 ? '공식 일정' : '', whoNames(p.stop), wayLine(p.stop.탈것), stopWhere(p), ...stopExtra(p)].filter(Boolean).join(' · '))));
    };
    // 이웃한 두 곳 사이에 건물 · 층이 바뀌면 한 줄로 말한다(web/hops.js). 누르는 줄이 아니다.
    const hopNode = (h) => (h ? el('p', { class: 'stop-hop', 'data-hop': h.kind, text: h.text }) : null);
    const rowOf = (p) => { const b = row(p); if (!mine(p)) b.dataset.other = '1'; return b; }; // 다른 사람만의 정류장은 옅다(R92)
    const todo = list.filter((p) => !p.seen), done = list.filter((p) => p.seen);
    const skipped = done.filter((p) => p.skip).length, went = done.length - skipped; // 건너뛴 곳(R94)은 다녀온 곳과 같이 접되 따로 센다
    // 「일정 · 준비」와 같은 말이 되게 그 날 전체로 센 뒤 안 간 곳의 줄만 꺼낸다. 다녀온 곳을 빼고 세면 이미 와 있는 건물로 옮기라고 말한다.
    const hops = hopsOf(list.map((p) => p.stop), placeKo, who, Object.fromEntries(list.filter((p) => p.skip).map((p) => [p.stop.id, true])));
    const wasOpen = !!stopsPart.querySelector('.stops-done')?.open;
    // 판을 내려 아래 글을 보는 중에 차례가 길어지거나 짧아져도(자정에 날이 바뀔 때) 보던 글은 화면에서 그 자리다. 브라우저의 맞춤(overflow-anchor)은 바뀌는 줄이 화면에 걸쳐 있으면 듣지 않아, 잠깐 끄고 여기서 맞춘다.
    const box = stopsPart.closest('.sheet-body'), next = stopsPart.nextElementSibling;
    const at = box?.scrollTop > 0 && next && next.getBoundingClientRect().top < box.getBoundingClientRect().bottom ? next.getBoundingClientRect().top : null;
    if (at != null) box.style.overflowAnchor = 'none';
    const name = who ? getStopsPeople().find((x) => x.id === who)?.이름 : '';
    stopsPart.replaceChildren(...[el('h2', { text: name ? `${dayName(day)} 동선 · ${name} ${list.filter(mine).length}곳 (모두 ${list.length}곳)` : `${dayName(day)} 동선 ${list.length}곳` }),
      todo.length ? el('div', { class: 'pick-list' }, todo.flatMap((p) => [hopNode(hops[list.indexOf(p)]), rowOf(p)]).filter(Boolean)) : el('p', { class: 'note', text: '이 날 갈 곳을 모두 돌았어요.' }),
      done.length ? el('details', { class: 'more stops-done', open: wasOpen }, el('summary', { text: skipped ? [went ? `다녀온 곳 ${went}곳` : '', `건너뛴 곳 ${skipped}곳`].filter(Boolean).join(' · ') : `다녀온 곳 ${went}곳` }), el('div', { class: 'pick-list' }, done.map(rowOf))) : null,
      stopsMine ? null : el('p', { class: 'note stops-from' }, '앱에 들어 있는 차례예요. 모이는 때와 곳은 ', el('a', { href: '#/prep/list', text: '내 목록' }), '에 파일을 넣으면 보여요.')].filter(Boolean));
    if (at != null) {
      box.scrollTop += next.getBoundingClientRect().top - at;
      requestAnimationFrame(() => requestAnimationFrame(() => { box.style.overflowAnchor = ''; }));
    }
  }
  // 날을 고른다(위의 날 칩 · 가기 전 준비의 "지도에서 보기"): 그 날의 번호와 선만 진하게, 판에는 그 날의 차례(위 한 줄의 "차례"로 연다). 지도는 그 날 간 곳이 다 들어오게 맞춘다.
  function pickDay(day) {
    everyDay = false;
    dayFocus = day;
    focusToday = day === nowDay();
    sheet.close();
    finder.clear();
    sheet.setState('closed', { quiet: true }); // 지도를 크게 두고, 차례는 위 한 줄의 "차례"나 판을 올려서 본다
    readPins();
    showDayFloors(day);
    paintDayBar();
    drawPins();
    drawMe();
    paintChips();
    const list = pins.filter((p) => p.day === day);
    if (!list.length) return;
    const b = pad(bbox(list.map((p) => [p.x, p.z])), 110);
    if (in3d()) b[1] -= 0.2 * (b[3] - b[1]); // 3D의 번호는 땅에서 떠서 위로 비켜 선다: 위쪽 자리를 더 둔다
    goBox(b);
  }
  // 그 날을 열고, 정류장 하나를 짚어 왔으면(#/map/day/<날 번호>/<줄 id>, 일정 화면의 줄) 그 자리로 가 카드를 연다. 부스 자리는 전시사 자료를 받아야 안다.
  async function openDay(day, stopId) {
    pickDay(day);
    if (!stopId) return;
    let id = stopId;
    try { id = decodeURIComponent(stopId); } catch { /* 깨진 주소면 그대로 찾는다 */ }
    await ensureFull().catch(() => {});
    const p = mapx.isConnected && stopList.find((q) => q.day === day && q.stop.id === id);
    if (p) openStop(p);
  }
  // 자정을 넘겼다(web/dayturn.js): 「오늘」을 고른 채였으면 새 오늘의 동선으로, 새 오늘에 동선이 없으면 고른 것을 푼다. 다른 날을 고른 것은 그대로 둔다.
  function turnStops() {
    if (!stopList.length) return;
    if (focusToday) { dayFocus = stopKeys().includes(nowDay()) ? nowDay() : null; focusToday = dayFocus != null; }
    paintStops();
    paintDayBar();
    buildChips();
  }
  // 여기서 가는 길: 같은 홀이면 짐작 길(홀 입구나 내 자리에서), 다른 캠퍼스면 구글맵.
  function guideBlock(key, place, spot, row) {
    const bar = key.indexOf('|');
    const where = getWhereNow();
    const g = guideTo(where, { place: key.slice(0, bar), code: key.slice(bar + 1) }, (k) => placeBy.get(k));
    const route = mapsLink(places, place, 'directions');
    const at = myPoint(where);
    const sameHall = g.kind === 'same-place' || (g.kind === 'unknown' || g.kind === 'same-campus') && !!indoorPaths.halls[place?.k];
    return el('div', { class: 'card-way' },
      el('p', { class: 'label', text: '여기까지 길' }),
      el('p', { class: 'note' }, tie(g.lines[0])),
      el('div', { class: 'actions' },
        spot && place && (g.kind === 'same-place' || sameHall) && g.kind !== 'other-campus' ? el('button', { class: 'btn', type: 'button', text: at ? '내 자리에서 길 보기' : '홀 입구에서 길 보기', onclick: async () => {
          routeTarget = key;
          drawMe();
          // 길 자료가 아직 안 들어왔으면(막 연 지도) 들어온 뒤에 보인다
          lookLater = () => { const path = routeTarget === key && held.pick?.way?.legs.flatMap((l) => l.pts); if (path?.length) goBox(pad(bbox(path), 40)); return !!path?.length; };
          if (!osmReady) return;
          if (!lookLater() && route) window.open(route, '_blank', 'noopener');
          lookLater = null;
        } }) : null,
        g.kind === 'unknown' ? el('button', { class: 'btn ghost', type: 'button', text: '내 자리 넣기', onclick: () => { sheet.close(); sheet.setState('full'); requestAnimationFrame(() => { boothInput.scrollIntoView({ block: 'center' }); boothInput.focus({ preventScroll: true }); }); } }) : null,
        route && (g.maps || g.kind === 'other-campus') ? out(route, '구글맵 길찾기', g.kind === 'other-campus' || g.kind === 'outside' ? 'btn' : 'btn ghost') : null),
      spot ? el('p', { class: 'note', text: '점선으로 된 길은 대략이에요.' }) : null);
  }

  // 부스(점)를 누르면: 회사가 하나면 그 회사 카드, 여럿이면 목록.
  async function pickBooth(key) {
    const rs = boothEx.get(key) || [];
    if (rs.length === 1) return openCompany(rs[0], key);
    chosenBooth = key;
    chosenName = rs[0] ? `${rs[0][1]} +${rs.length - 1}` : '';
    showFloorOf(key);
    routeTarget = null;
    await needTable();
    const bar = key.indexOf('|');
    const place = placeBy.get(key.slice(0, bar));
    const spot = spots.get(key);
    sheet.open(el('div', { class: 'card' },
      el('div', { class: 'card-head' }, el('h2', { text: `부스 ${key.slice(bar + 1)}` }),
        el('p', { class: 'card-where', text: `${place ? shortName(place.ko) : '장소 모름'} · 회사 ${rs.length}곳` }),
        spot && spotChip(spot) ? el('p', { class: 'card-tags' }, spotChip(spot)) : null,
        fieldLine(rs, key)),
      companyButtons(rs, key)), 'half');
    if (spot) { if (in3d()) goBox([spot.x - 80, spot.z - 80, spot.x + 80, spot.z + 80]); else flyTo(spot.x, spot.z, 140); }
    three?.chooseBooth(key);
    drawBooths();
  }
  function companyButtons(list, key, first = 30) {
    const wrap = el('div', { class: 'pick-list' });
    let shown = 0;
    const more = el('button', { class: 'btn ghost wide', type: 'button' });
    const add = () => {
      wrap.append(...list.slice(shown, shown + first).map((r) => {
        const b = r[7][0] ? splitBooth(r[7][0]) : null;
        return el('button', { class: 'pick-row', type: 'button', onclick: () => openCompany(r, key || (r[7][0] ? boothKey(r[7][0]) : null)) }, el('b', { text: r[1] }), el('span', { text: b ? `부스 ${b.code}` : '부스 미정' }));
      }));
      shown = Math.min(list.length, shown + first);
      more.hidden = shown >= list.length;
      more.textContent = `더 보기 (${list.length - shown}곳 남음)`;
    };
    more.addEventListener('click', add);
    add();
    return el('div', {}, wrap, more);
  }

  // 공식 지도의 홀별 부스 번호 범위 (data/places.json의 boothRules.numbers)
  const boothRange = (k) => (places.boothRules?.numbers || []).filter((r) => r.place === k).map((r) => `${r.from}–${r.to}`).join(' · ');
  // 홀(장소)을 누르면: 그 홀로 날아가 카드가 열린다.
  // 그 장소 안팎에서 쓸모 있는 것(R83): CES 공식 안내에서 읽은 사실만. 자리는 몰라서 글로만 보인다.
  const insideOf = (k) => (places.inside?.facts || []).filter((f) => f[0].includes(k));
  async function pickPlace(p) {
    const inside = insideOf(p.k);
    showPlaceFloor(p.k);
    chosenBooth = null;
    routeTarget = null;
    choosePlace(p.k);
    const link = mapsLink(places, p);
    const route = mapsLink(places, p, 'directions');
    const here = interestPins(rows, spots).filter((pin) => splitBooth(pin.booth).place === p.k);
    const listBox = el('div', { class: 'card-list' }, el('p', { class: 'note', text: '회사를 불러오는 중이에요.' }));
    sheet.open(el('div', { class: 'card' },
      el('div', { class: 'card-head' }, el('h2', { text: shortName(p.ko) }),
        el('p', { class: 'card-where', text: p.theme }),
        boothRange(p.k) ? el('p', { class: 'note', text: `부스 번호 ${boothRange(p.k)}` }) : null,
        el('p', { class: 'card-tags' }, placeTag(p) && !plan?.places.has(p.k) ? el('span', { class: 'tag', text: placeTag(p) }) : null)),
      here.length ? el('p', { class: 'note', text: `내 관심 ${here.length}곳: ${here.map((h) => h.name).slice(0, 3).join(' · ')}${here.length > 3 ? ' …' : ''}` }) : null,
      el('div', { class: 'actions' }, link ? out(link, '구글맵에서 열기', 'btn ghost') : null, route ? out(route, '걸어서 길찾기', 'btn ghost') : null),
      inside.length ? el('div', { class: 'card-inside' }, el('h3', { text: '이 안팎에서' }),
        inside.map((f) => el('p', {}, el('b', { text: f[1] }), el('span', { text: ` ${f[2]}` }))),
        el('p', { class: 'note', text: insideNote(inside, places.inside.read) })) : null,
      listBox), 'half');
    goBox(wrapBox([p]));
    fitStack();
    await ensureHall(p.k).catch(() => {});
    const mineRows = [...rows.values()].filter((r) => r[7].some((b) => splitBooth(b).place === p.k)).sort((a, b) => a[1].localeCompare(b[1], 'en'));
    listBox.replaceChildren(el('h3', { text: `이 홀의 회사 ${mineRows.length}곳` }), mineRows.length ? companyButtons(mineRows, null) : el('p', { class: 'note', text: '받은 자료에는 이 홀의 회사가 없어요.' }));
  }
  // 캠퍼스를 누르면(3D의 바닥): 그 캠퍼스의 홀 단추.
  function pickCampus(c) {
    choosePlace(null);
    const mine = L.list.filter((p) => p.c === c.k && (p.kind === 'hall' || p.kind === 'hotel'));
    sheet.open(el('div', { class: 'card' }, el('div', { class: 'card-head' }, el('h2', { text: c.ko }), el('p', { class: 'card-where', text: c.sub })),
      el('div', { class: 'pick-list' }, mine.map((p) => el('button', { class: 'pick-row', type: 'button', onclick: () => pickPlace(p) }, el('b', { text: shortName(p.ko) }), el('span', { text: p.kind === 'hall' ? '홀' : '호텔' }))))), 'half');
    goBox(pad(c.box, 40));
  }
  // 전시장 밖의 공개 장소를 누르면: 이름 · 내 일정 · 구글맵.
  function pickCity(c) {
    choosePlace(null);
    const mine = getEvents().filter((e) => e.place === c.ko || e.place === c.en);
    const query = encodeURIComponent(`${c.maps.query}, ${c.maps.address}`);
    sheet.open(el('div', { class: 'card' },
      el('div', { class: 'card-head' }, el('h2', { text: c.ko }), el('p', { class: 'card-where', text: `전시장 밖 · 자리는 어림이다${c.maps.addressChecked ? '' : ' (주소는 확인 전)'}` })),
      mine.length ? el('ul', { class: 'stack' }, mine.map((e) => el('li', {}, el('b', { text: e.name }), el('span', { text: `${e.date.slice(5).replace('-', '/')} ${e.from} ~ ${e.to}` })))) : el('p', { class: 'note', text: '여기서 하는 내 일정은 없어요.' }),
      el('div', { class: 'actions' }, out(places.mapsUrls.search.replace('{query}', query), '구글맵에서 열기', 'btn'), out(places.mapsUrls.directions.replace('{query}', query), '구글맵 길찾기', 'btn ghost'))), 'half');
    flyTo(c.center[0], c.center[1], 600);
  }

  // ---- 눌렀을 때: 번호 점 → 부스 점(가장 가까운 것, 손가락 크기) → 홀 → 장소
  // 톡(손짓 모듈이 넘긴다)과 자판 · 화면 읽개의 click이 같은 길로 온다.
  board.addEventListener('click', (ev) => tapAt(ev.clientX, ev.clientY, ev.target));
  function tapAt(clientX, clientY, target) {
    const pin = target?.closest?.('[data-pin]');
    if (pin) { openPin(pin.dataset.pin); return; }
    const city = target?.closest?.('[data-city]');
    if (city) { pickCity(L.city.find((c) => c.k === city.dataset.city)); return; }
    const mark = target?.closest?.('[data-mark]');
    if (mark) { openSpot(mark.dataset.mark.split(' ')[0]); return; }
    const w = widthOf(view);
    if (w < BOOTH_DOTS) {
      const [wx, wz] = toWorld(clientX, clientY);
      const reach = unitNow() * 22;
      let best = null, bestD = reach;
      for (const b of boothList) {
        const dx = b.x - wx, dz = b.z - wz;
        if (!boothOn(b) || (Math.abs(dx) > Math.max(reach, b.w / 2) || Math.abs(dz) > Math.max(reach, b.d / 2))) continue;
        // 진짜 칸 모양을 알면 칸 안을 누른 것이 먼저다.
        const d = b.ring && inside([wx, wz], b.ring) ? 0 : Math.hypot(dx, dz);
        if (d < bestD) { best = b; bestD = d; }
      }
      if (best) { pickBooth(best.key); return; }
    }
    const k = target?.dataset?.k;
    if (k) pickPlace(placeBy.get(k));
  }

  // ---- 2D · 3D
  // 지도는 3D로 먼저 열린다(R82). 2D로 여는 때는 셋: 폰이 3D를 못 그릴 때(캔버스가 없다) · 3D가 느릴 때(다 그리는 데 SLOW_MS 넘게 걸린다) · 사람이 "2D"를 골라 둔 때(mapMode.v1).
  // 느린 폰은 이번에 연 동안만 2D로 둔다(sessionStorage). 한 번 버벅였다고 3D를 영영 끄지 않는다. 단추를 누르면 언제든 3D를 다시 해 본다.
  const SLOW_MS = 90;
  const can3d = () => { try { return typeof ResizeObserver === 'function' && !!document.createElement('canvas').getContext('2d'); } catch { return false; } };
  const wasSlow = () => { try { return sessionStorage.getItem('ces2027.map3dSlow') === '1'; } catch { return false; } };
  const startIn3d = () => load('mapMode.v1', '3d') !== '2d' && can3d() && !wasSlow();
  let lib3d = null;
  const load3d = () => (lib3d ||= import('../map3d.js').catch((e) => { lib3d = null; throw e; }));
  // 3D로 열 폰이면 조각을 지금부터 받는다(화면이 붙기를 기다리지 않는다).
  if (startIn3d()) load3d().catch(() => {});
  // 3D를 불러오는 사이에 "여기를 보라"는 말이 오면 적어 두었다가 3D가 서면 그곳을 본다.
  let wanted3d = null;
  // 3D에서 가까이 보는 홀(셋까지)의 전시사 줄을 받는다(2D의 loadVisible과 같은 규칙). 멀리서는 받지 않는다.
  function loadVisible3d() {
    if (!three || !in3d()) return;
    const c = three.getCam();
    const { width, height } = boardSize();
    if (width / c.k >= 1300) return;
    const hw = width / c.k / 2, hh = height / c.k / 2;
    const near = L.list.filter((p) => { const b = bbox(p.world); return b[2] > c.x - hw && b[0] < c.x + hw && b[3] > c.z - hh && b[1] < c.z + hh; })
      .sort((a, b) => Math.hypot(a.center[0] - c.x, a.center[1] - c.z) - Math.hypot(b.center[0] - c.x, b.center[1] - c.z)).slice(0, 3);
    for (const p of near) ensureHall(p.k).catch(() => {});
  }
  const slowNote = el('p', { class: 'map-slow', role: 'status', text: '3D가 느려 2D로 열었어요', hidden: true });
  credit.before(slowNote);
  const flat = el('button', { class: 'ctl ctl-wide', type: 'button', text: '2D', 'aria-pressed': 'true', 'aria-label': '2D 지도' });
  const solid = el('button', { class: 'ctl ctl-wide', type: 'button', text: '3D', 'aria-pressed': 'false', 'aria-label': '3D 지도로 보기' });
  void flat;
  // first: 화면을 열 때 저절로 3D로 가는 길. 기다리는 글을 띄우지 않고, 전시사 전체를 기다리지 않으며(홀 자료는 지붕을 걷을 때 받는다), 기울이는 움직임 없이 바로 기울어진 채 선다.
  async function mode(is3d, { first = false } = {}) {
    flat.setAttribute('aria-pressed', is3d ? 'false' : 'true');
    solid.setAttribute('aria-pressed', is3d ? 'true' : 'false');
    solid.textContent = is3d ? '2D' : '3D';
    solid.setAttribute('aria-label', is3d ? '2D 지도로 보기' : '3D 지도로 보기');
    mapx.dataset.mode = is3d ? '3d' : '2d';
    panel?.paint();
    if (!first) slowNote.hidden = true;
    if (!is3d) {
      // 3D에서 보던 곳 · 크기 · 방향 그대로 2D로(기울기만 없어진다).
      const c = three?.getCam();
      board.style.visibility = '';
      frame.replaceChildren(board);
      if (c) { const { width } = boardSize(); view = viewOf({ ...c, k: Math.min(width / MIN_W, Math.max(width / MAX_W, c.k)), tilt: 0 }); }
      paintCompass?.();
      requestAnimationFrame(() => { draw(); settle(); });
      return;
    }
    const from = camOf(view);
    coverCache = null;
    if (!first) frame.replaceChildren(el('p', { class: 'note map-wait', role: 'status', text: '3D를 불러오는 중이에요.' }));
    try {
      // 단추로 3D를 켤 때는 부스 점이 바로 서게 전시사 자료를 다 받는다. 저절로 3D로 열릴 때는 기다리지 않는다(가까이 보는 홀 것만 그때 받는다).
      if (!first) await ensureFull().catch(() => {});
      // 둘레 건물 · 길 · 모노레일(오픈스트리트맵). 2D가 이미 받은 것이라 새로 받지 않는다. 못 받았으면 장소만 세운다.
      const osm = await getOsm().catch(() => null);
      if (!can3d()) throw new Error('no canvas');
      three ??= (await load3d()).create(L, places, { osm, rides, onSpot: openSpot, chosenSpot: () => chosenSpot, bounds: pad(L.box, 120), onMoveEnd: () => { paintCompass?.(); loadVisible3d(); keyLater(); planFocus(); }, onFloor: (b, lv) => panel.turn(b, lv), plan: F ? { plan, state: F, view: pv, only: () => panel.only, stacked: stackedNow } : null, onLevel: (lv) => { if (in3d() && mapx.dataset.level !== lv) mapx.dataset.level = lv; }, onOpen: (keys) => { paintRough?.(); keyLater(); for (const k of keys || []) if (placeBy.get(k)?.kind === 'hall') ensureHall(k).catch(() => {}); }, onPlace: (p) => pickPlace(p), onCampus: (c) => pickCampus(c), onBooth: (key) => pickBooth(key), onPin: openPin, booths: F ? boothList.filter((b) => !b.lost) : boothList, colorOf: (key) => (colorOf ||= makeColorer())(key), isMarked: (key) => !!getMarks()[key], chosenLabel: () => chosenLabel(), roomNamed, scale: LABEL / MIN_FONT, inset: () => inset3d() });
      page.three = three;
      three.setMe(following ? meLook : null); // 2D에서 따라가기를 켠 뒤 3D로 바꿔도 「나」가 걷는 사람으로 선다
      // 2D에서 보던 곳 · 크기 · 방향 그대로 3D로 들어가, 위에서 본 모습에서 부드럽게 기울어진다.
      const seen = inset3d();
      // 기다리는 사이에 사람이 2D를 골랐으면 그대로 둔다.
      if (!in3d()) return;
      frame.replaceChildren(three.node);
      drawMe();
      three.frame(seen);
      if (first) {
        // 저절로 열릴 때: 움직임 없이 바로 기울어진 채 선다(움직임은 누른 때만). 그 사이에 2D가 다른 곳으로 갔으면(회사 자리 · 그 날 갈 곳) 그곳을 본다.
        three.setCam({ ...camOf(view), tilt: three.tiltHome });
        if (wanted3d) three.look(wanted3d === all ? null : wanted3d, seen);
        wanted3d = null;
        three.chooseBooth(chosenBooth);
        // 다 그리는 데 걸린 시간을 두 번 재서(처음은 준비가 섞인다) 빠른 쪽이 SLOW_MS를 넘으면 느린 폰이다: 2D로 열고 이번에 연 동안은 2D로 둔다.
        const ms1 = Number(three.node.dataset.ms) || 0;
        three.redraw();
        const ms = Math.min(ms1, Number(three.node.dataset.ms) || 0);
        mapx.dataset.ms3d = String(ms);
        if (ms > SLOW_MS) {
          try { sessionStorage.setItem('ces2027.map3dSlow', '1'); } catch { /* 못 적어도 2D로는 연다 */ }
          await mode(false);
          slowNote.hidden = false;
          return;
        }
      } else {
        three.setCam({ ...from, tilt: 0 });
        three.to({ tilt: three.tiltHome }, 420);
      }
      board.style.visibility = '';
      paintCompass?.();
      paintRough?.();
      loadVisible3d();
      planFocus();
    } catch {
      board.style.visibility = '';
      frame.replaceChildren(board);
      flat.setAttribute('aria-pressed', 'true');
      solid.setAttribute('aria-pressed', 'false');
      solid.textContent = '3D';
      solid.setAttribute('aria-label', '3D 지도로 보기');
      mapx.dataset.mode = '2d';
      panel?.paint();
      // 저절로 3D로 열다 못 열었으면 말없이 2D로 연다(지금의 2D 그대로). 단추로 켜다 못 열었을 때만 알린다.
      if (!first) frame.prepend(el('p', { class: 'note map-wait', role: 'status', text: '3D를 불러오지 못했어요. 2D로 봐요.' }));
      requestAnimationFrame(() => { if (mapx.isConnected) { draw(); settle(); } });
    }
  }
  // 단추로 고른 것은 폰에 남긴다: 다음에 지도를 열 때도 그 꼴로 열린다.
  solid.addEventListener('click', () => { const to3d = !in3d(); save('mapMode.v1', to3d ? '3d' : '2d'); if (to3d) { try { sessionStorage.removeItem('ces2027.map3dSlow'); } catch { /* 없어도 된다 */ } } mode(to3d); });
  const zoomBy = (f) => { if (in3d()) three?.zoom(f); else feel.zoomBy(1 / f); };
  // 단추의 그림은 글자(+ · −)가 아니라 다른 단추와 같은 굵기의 선으로 그린다.
  const lineIcon = (d) => { const i = svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }); i.append(svg('path', { d })); return i; };
  const plus = el('button', { class: 'ctl', type: 'button', 'aria-label': '크게', onclick: () => zoomBy(in3d() ? 0.8 : 0.5) }, lineIcon('M12 5v14M5 12h14'));
  const minus = el('button', { class: 'ctl', type: 'button', 'aria-label': '작게', onclick: () => zoomBy(in3d() ? 1.25 : 2) }, lineIcon('M5 12h14'));
  // 나침반: 돌렸거나(2D · 3D) 기울기를 바꿨을 때(3D)만 보인다. 누르면 북쪽이 위로 온다. 바늘은 지금 북쪽을 가리킨다.
  const needle = svg('g', {}, svg('path', { d: 'M12 3.5 15.5 12h-7z', fill: 'currentColor', stroke: 'none' }), svg('path', { d: 'M8.5 12 12 20.5 15.5 12z' }));
  const compass = el('button', { class: 'ctl ctl-compass', type: 'button', 'aria-label': '북쪽을 위로', hidden: true, onclick: () => north(300) }, (() => { const s = svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }); s.append(needle); return s; })());
  paintCompass = () => {
    const c = in3d() && three ? three.getCam() : { rot, tilt: 0 };
    const turned = Math.abs(c.rot) > 0.017, tilted = in3d() && three ? Math.abs(c.tilt - three.tiltHome) > 0.035 : false;
    const hide = !(turned || tilted);
    if (compass.hidden !== hide) { compass.hidden = hide; if (in3d()) three?.redraw(); }
    needle.setAttribute('transform', `rotate(${(c.rot * 180 / Math.PI).toFixed(1)} 12 12)`);
  };
  const locate = el('button', { class: 'ctl', type: 'button', 'aria-label': '내 위치', onclick: () => { navFollow = true; if (nav) navView(); if (!nav || !following) findMe(); } }, (() => { const s = svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }); s.append(svg('circle', { cx: 12, cy: 12, r: 3.5 }), svg('path', { d: 'M12 3v3M12 18v3M3 12h3M18 12h3' })); return s; })());

  // ---- 위: 찾기 칸 · 홀 바로 가기
  const finder = findBox({
    places: places.places,
    // 찾는 글자를 넣기 시작하면 열려 있던 카드를 닫는다. 찾은 결과는 판이 담는다: 찾기 칸 바로 아래까지 올라와 자판에 가리지 않는다. 길 안내는 그대로 둔다.
    onType: () => { if (sheet.kind() === 'card') sheet.close(); },
    onShow: (box) => { if (sheet.kind() !== 'find') sheet.open(box, 'full', 'find'); },
    onHide: () => { if (sheet.kind() === 'find') sheet.close(); },
    ranges: places.boothRules?.numbers || [],
    onPlace: (p) => pickPlace(placeBy.get(p.k)),
    onCompany: async (row, f, booth) => {
      // 찾은 자료로 지도 자료를 채운다(전체), 그 부스로 날아가 카드를 연다.
      try { await ensureFull(); } catch { /* 전체를 못 받아도 줄은 있다 */ }
      openCompany(rows.get(row[0]) || row, booth ? boothKey(booth) : undefined);
    },
  });
  const chips = el('div', { class: 'chips', role: 'group', 'aria-label': '홀 바로 가기' });
  const chipBoxes = [];
  // 지금 번호가 보이는 날의 칩: 고른 날, 안 골랐어도 하루치만 보이면 그 날(「전체」가 눌린 채면 사흘 다 보이는 것으로 읽힌다).
  const dayOn = (c) => !!c.day && c.day === (dayFocus ?? autoDay());
  function paintChips() {
    // 보이는 칸(위 찾기 칸 아래 ~ 아래 카드 위)의 가운데. 칩 칸이 겹치면 그 점이 장소 모양 안에 드는 칩, 그다음 칸 가운데가 가까운 칩.
    const unit = unitNow();
    const cv = cover();
    const [mx, mz] = Ri(view[0] + cv.ax * unit, view[1] + cv.ay * unit);
    const hits = widthOf(view) < 1300 ? chipBoxes.filter((c) => c.box && mx >= c.box[0] && mx <= c.box[2] && mz >= c.box[1] && mz <= c.box[3]) : [];
    const gap = (c) => Math.hypot((c.box[0] + c.box[2]) / 2 - mx, (c.box[1] + c.box[3]) / 2 - mz);
    const cur = hits.find((c) => c.list?.some((p) => inside([mx, mz], p.world))) || hits.sort((a, b) => gap(a) - gap(b))[0];
    for (const c of chipBoxes) c.node.setAttribute('aria-pressed', (c.day ? dayOn(c) : c === cur || (c.all && widthOf(view) >= 1300 && !cur && !chipBoxes.some(dayOn))) ? 'true' : 'false');
  }
  function buildChips() {
    chipBoxes.length = 0;
    const defs = [{ ko: '전체', all: true, box: null }, ...HALL_CHIPS.map(([ko, keys]) => ({ ko, list: keys.map((k) => placeBy.get(k)).filter(Boolean) })).filter((d) => d.list.length).map((d) => ({ ko: d.ko, list: d.list, box: wrapBox(d.list) }))];
    const mine = interestPins(rows, spots);
    if (mine.length) defs.push({ ko: '내 갈 곳', box: pad(bbox(mine.map((p) => [p.x, p.z])), 90) });
    // 넣은 동선이 있는 날마다 칩 하나(R85). "전체" 바로 뒤에 서서 폰 폭에서 밀지 않아도 보인다.
    defs.splice(1, 0, ...stopKeys().map((day) => ({ ko: `${dayName(day)} 동선`, day })));
    for (const d of defs) {
      d.node = el('button', { class: 'chip-go', type: 'button', text: d.ko, 'aria-pressed': 'false', 'data-day': d.day || null, onclick: () => { if (d.day) { pickDay(d.day); return; } if (d.all && autoDay() != null) { everyDay = true; drawPins(); drawMe(); paintChips(); } if (d.list) showPlaceFloor(d.list[0].k); sheet.close(); finder.clear(); goBox(d.box || all); if (d.list) fitStack(); if (in3d()) for (const c of chipBoxes) c.node.setAttribute('aria-pressed', c === d || dayOn(c) ? 'true' : 'false'); } });
      chipBoxes.push(d);
    }
    // 맨 앞: 전시사 목록(공식 앱의 전시사 A–Z 목록 + 거르기). 홀 칩이 아니라 다른 화면으로 가는 칩이다.
    const listIcon = svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' });
    listIcon.append(svg('path', { d: 'M4 6h16M4 12h16M4 18h10' }));
    const listChip = el('a', { class: 'chip-go chip-list', href: '#/find', 'aria-label': '목록, 고른 회사로 가기' }, listIcon, '목록');
    chips.replaceChildren(listChip, ...chipBoxes.map((d) => d.node));
    paintChips();
  }
  buildChips();
  const rebuildChips = () => { buildChips(); };

  // 내 위치: GPS로는 어느 캠퍼스인지까지, 홀 안은 가까운 부스 번호로 맞춘다. 위치는 폰 밖으로 나가지 않는다.
  const whereText = el('p', { class: 'big' });
  const whereNote = el('p', { class: 'note', role: 'status', id: 'map-where-note' });
  const nextBox = el('div', { class: 'block' });
  function myPoint(where) {
    // 좌표가 빠진 옛 기록은 모르는 것으로 본다("걸어서 NaN분"이 되지 않게).
    if (where?.by === 'booth') return Number.isFinite(where.x) && Number.isFinite(where.z) ? [where.x, where.z] : null;
    // GPS: 좌표가 실제 미터라 받은 위도 · 경도 그대로 찍는다(캠퍼스 둘레 안일 때만). 예전 기록에 위도 · 경도가 없으면 캠퍼스 가운데.
    if (where?.by === 'gps' && where.inside) {
      const p = Number.isFinite(where.lat) ? xzOf(places, where.lat, where.lng) : null;
      if (p) return p;
      const c = L.campuses.find((x) => x.k === where.campus); return c ? [(c.box[0] + c.box[2]) / 2, (c.box[1] + c.box[3]) / 2] : null;
    }
    // 따라가는 중에는 캠퍼스 둘레 밖이어도 지도 안이면 찍는다(캠퍼스 사이를 걷거나 타고 갈 때, R83).
    if (where?.by === 'gps' && where.follow && Number.isFinite(where.lat)) {
      const p = xzOf(places, where.lat, where.lng);
      if (p && p[0] >= bounds[0] && p[0] <= bounds[2] && p[1] >= bounds[1] && p[1] <= bounds[3]) return p;
    }
    return null;
  }
  // 걷는 모습이 도는 중에 날이 바뀌면 내 자리 · 아래 띠는 걷는 모습이 끝난 뒤에 그린다(dayHeld). 그때 띠가 사라지거나 생겨도
  // 사람이 누른 것이 아니니 지도는 화면에서 그 자리다(holdStill). 걷기가 도중에 끊겨도 다음에 그릴 때 같은 몫을 한다.
  let dayHeld = false;
  function drawMe() {
    if (!dayHeld || meMove) { drawMeNow(); return; }
    dayHeld = false;
    const still = holdStill;
    holdStill = true;
    try { drawMeNow(); } finally { holdStill = still; }
  }
  function drawMeNow() {
    const where = getWhereNow();
    const next = nextOfDay();
    const nextPin = next ? pins.find((p) => p.id === next.id) : null;
    const at = meMove && meShown ? meShown : myPoint(where);
    if (!meMove) meShown = at;
    const unit = (view[2] - view[0]) / 360;
    me.replaceChildren();
    navLayer.replaceChildren();
    navPath = null;
    const pickEnd = !nav && chosenBooth && spots.has(chosenBooth) && (at || routeTarget === chosenBooth) ? endAt(...chosenBooth.split('|'), [spots.get(chosenBooth).x, spots.get(chosenBooth).z]) : null;
    drawSteps(!!nav || !!pickEnd); // 길 안내 중에는 비운다(길은 하나만 보인다)
    over.lines = [];
    over.dots = [];
    over.tags = [];
    if (nav) { drawNav(at, where); } else paintWay();
    sizeRoutes(unitNow(), true);
    paintNav();
    if (pickEnd) {
      // 고른 부스까지(내 자리를 알거나 「홀 입구에서 길 보기」를 눌렀을 때): 길 안내와 같은 길 하나. 그동안 차례 선은 비운다.
      const got = wayTo('pick', at ? myEnd(where, at, pickEnd) : null, () => entranceOf(wayNet, pickEnd), pickEnd);
      if (got) drawWay(cutAt(got.way, got.gone).rest);
    }
    if (at) {
      // 부스로 맞췄으면 작은 점, GPS(캠퍼스까지)면 넓은 고리로 보인다.
      const wide = where?.by === 'gps'; // 저장이 막혔거나 꽉 찬 폰은 내 위치를 못 적어 where가 없다(따라가는 자리 at만 있다)
      dot3(at, wide ? (where.area ? 34 : 60) : 16, withAlpha(T.accent, 0.18), T.accent, 1.5, 'ring');
      dot3(at, 6, T.accent, T.panel, 2, 'me');
      me.append(
        svg('circle', { 'data-me': 'ring', cx: at[0], cy: at[1], r: (wide && Number.isFinite(where.accuracy) ? Math.max(unit * 16, Math.min(250, where.accuracy)) : unit * (wide ? (where.area ? 34 : 60) : 16)).toFixed(1), fill: withAlpha(T.accent, 0.18), stroke: T.accent, 'stroke-width': 1.5, 'vector-effect': 'non-scaling-stroke', 'pointer-events': 'none' }),
        svg('circle', { 'data-me': 'dot', cx: at[0], cy: at[1], r: (unit * 6).toFixed(1), fill: T.accent, stroke: T.panel, 'stroke-width': 2, 'vector-effect': 'non-scaling-stroke', 'pointer-events': 'none' }));
    }
    // 걸은 길(보기를 눌렀을 때만): 강조색 점선. 끊긴 곳(오래 위치가 없다가 먼 곳에서 이어진 곳)은 잇지 않는다.
    if (showTrail) {
      for (const run of trailRuns()) {
        line3(run, T.accent, 3, '2 6');
        me.prepend(svg('polyline', { class: 'trail', points: pts(run), fill: 'none', stroke: T.accent, 'stroke-width': 3, 'stroke-dasharray': '2 6', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke', 'pointer-events': 'none', 'aria-label': '걸은 길' }));
      }
    }
    sync3d();
    const old = where ? null : getWhere(); // 번호로 맞췄다가 떠났거나 오래된 자리: 지금 자리로 치지 않고, 어디였는지만 말한다
    if (old) whereText.replaceChildren(...tie(`지금 자리를 몰라요. 앞에 맞춘 곳은 ${placeBy.get(old.place)?.ko || '장소 모름'} · 부스 ${old.code} 근처예요.`));
    else if (!where) whereText.replaceChildren('아직 내 위치를 몰라요.');
    else if (where.by === 'booth') whereText.replaceChildren(...tie(`${placeBy.get(where.place)?.ko || '장소 모름'} · 부스 ${where.code} 근처`));
    else if (where.area) whereText.replaceChildren(...tie(`${where.area.ko} 근처 (GPS, 짐작)`));
    else if (where.inside) whereText.replaceChildren(`${L.campuses.find((c) => c.k === where.campus)?.ko} 안 (GPS)`);
    else whereText.replaceChildren(`가장 가까운 곳은 ${L.campuses.find((c) => c.k === where.campus)?.ko}, 약 ${where.meters >= 1000 ? `${(where.meters / 1000).toFixed(where.meters >= 10000 ? 0 : 1)}km` : `${where.meters}m`} 떨어져 있어요 (GPS)`);
    if (!next) {
      nextBox.replaceChildren(...(pins.length ? [el('p', { class: 'note', text: '이 날 갈 곳이 남아 있지 않아요.' })] : []));
      return;
    }
    const row = next.stop ? null : rows.get(next.id);
    const booth = row?.[7]?.[0];
    const place = booth ? placeBy.get(splitBooth(booth).place) : null;
    const route = next.stop ? stopMaps(next) : mapsLink(places, place, 'directions');
    nextBox.replaceChildren(
      el('h3', { text: `다음 갈 곳: ${next.stop ? next.name : row ? row[1] : '자료에서 빠진 회사'}` }),
      el('p', { class: 'note' }, tie(next.stop ? [next.stop.때, wayLine(next.stop.탈것), stopWhere(next), ...stopExtra(next)].filter(Boolean).join(' · ') : booth ? `${place ? place.ko : '장소 모름'} · 부스 ${splitBooth(booth).code} (${spotOf(spots, booth)?.lost ? '배치도에 없는 번호' : spotTag(spotOf(spots, booth)) || '정식 자리'})` : '부스 미정')),
      el('div', { class: 'actions' },
        route && navMaps !== next.id ? out(route, '구글맵 길찾기', 'btn') : null,
        nextPin ? el('button', { class: 'btn ghost', type: 'button', text: '지도에서 보기', onclick: () => { if (in3d()) mode(false); goBox([nextPin.x - 110, nextPin.z - 110, nextPin.x + 110, nextPin.z + 110]); } }) : null));
  }
  board.addEventListener('viewchange', drawMe);

  // GPS로 받은 자리 하나를 쓴다: 캠퍼스 → (짐작으로) 홀 · 건물. 지도는 그 자리를 가운데로 옮긴다.
  let lastCampus = null;
  let acceptedFix = null;
  // 위치를 받는 일의 지금 상태(받는 중 · 거부 · 못 받음 · 흔들림). 길 안내 띠에도 같은 말을 보인다.
  let gpsNote = '';
  const ASK_GPS = '「내 위치」를 누르면 따라가요'; // 눕힌 폰의 가장 큰 글자에서 한 줄에 서는 길이다. 두 줄이 되면 아래 단추가 탭 줄에 가린다
  const OFF_GPS = '위치를 껐어요. 「내 위치」로 켜요';
  const gpsSay = (text) => { whereNote.textContent = text; gpsNote = text; if (nav) paintNav(); };
  // walk: 따라가기에서 온 위치({ seconds: 옮겨 가는 시간, first: 켜고 처음, road: 길을 따라 }). 튄 값 · 나쁜 정확도는 가르기(tracker)가 이미 걸렀다.
  function useFix(lat, lng, accuracy, following, walk = null) {
    const now = Date.now();
    const issue = walk ? null : fixProblem(acceptedFix, { lat, lng, accuracy, at: now }, 150, 3);
    if (issue === 'accuracy') {
      gpsSay(`위치가 흔들려요 (정확도 약 ${Number.isFinite(accuracy) ? `${Math.round(accuracy)}m` : '모름'}). 자리를 바꾸지 않았어요. 부스 번호로 맞춰요.`);
      return false;
    }
    if (following && issue === 'jump') {
      gpsSay('위치가 갑자기 바뀌어 보여요. 자리를 바꾸지 않았어요. 다음 위치를 기다려요.');
      return false;
    }
    gpsNote = '';
    const near = nearestCampus(places, lat, lng);
    const area = near.inside && accuracy <= 100 ? nearestArea(places, lat, lng) : null;
    const where = { by: 'gps', lat, lng, accuracy: Math.round(accuracy), campus: area ? area.c : near.k, inside: near.inside, meters: Math.round(near.meters), area: area ? { ko: area.ko, places: area.places, meters: Math.round(area.meters) } : null, at: Date.now(), ...(walk ? { follow: true } : {}) };
    const before = meShown;
    setWhere(where);
    paintClear();
    acceptedFix = { lat, lng, accuracy, at: now };
    whereNote.textContent = !near.inside ? '캠퍼스 밖이에요. 현장에 가면 다시 눌러요.'
      : area ? 'GPS로 본 홀 · 건물은 짐작이에요 (자리가 어림값이고 실내에서는 GPS가 흔들려요). 홀 안에서는 가까운 부스 번호를 적어요.'
      : accuracy > 100 ? 'GPS 정확도가 낮아 캠퍼스까지만 맞췄어요. 홀 안에서는 가까운 부스 번호를 적어요.'
        : 'GPS는 캠퍼스까지만 맞췄어요. 홀 안에서는 가까운 부스 번호를 적어요.';
    const at = myPoint(where);
    // 따라가는 중: 앞 자리에서 새 자리까지 옮겨 간다(길 안내 중에는 길 안내가 보는 곳을 맡는다).
    meShown = before;
    const moving = !!(walk && at && before && walkTo(at, walk.seconds, { road: walk.road, center: !nav }));
    if (!moving) meShown = at;
    if (nav) { lastCampus = where.campus; drawMe(); if (navFollow) navView(at); return true; }
    if (!at) { drawMe(); return true; }
    if (in3d()) {
      // 따라가기를 켜고 처음(또는 한 번 찾기)에만 내 자리로 가까이 간다. 그 뒤에는 크기를 바꾸지 않고 보는 곳만 따라온다(손으로 끌면 그것도 멈춘다).
      if (!walk || walk.first) three?.look([at[0] - 260, at[1] - 260, at[0] + 260, at[1] + 260]);
      else if (!moving && navFollow && three) three.setCam({ ...three.getCam(), x: at[0], z: at[1] });
      drawMe();
      lastCampus = where.campus;
      return true;
    }
    if (walk && following && !navFollow) {
      // 손으로 지도를 끈 뒤: 보는 곳은 그대로 두고 내 점만 옮긴다(3D와 같다). "내 위치" 단추를 누르면 다시 따라온다.
      drawMe();
    } else if (following && lastCampus === where.campus) {
      // 따라가기: 보는 크기는 그대로 두고 내 자리를 가운데로.
      const w = view[2] - view[0], h = view[3] - view[1];
      const [ax, az] = R(at[0], at[1]);
      setView([ax - w / 2, az - h / 2, ax + w / 2, az + h / 2]);
      draw();
      settle();
    } else {
      goBox(area ? [at[0] - 260, at[1] - 260, at[0] + 260, at[1] + 260] : pad(L.campuses.find((c) => c.k === where.campus).box, 40));
    }
    lastCampus = where.campus;
    return true;
  }
  // 위치를 못 쓸 때(허락하지 않았거나 브라우저가 위치를 주지 않을 때)의 한 줄. 길 안내 판은 이때 부스 번호 칸을 바로 보인다.
  const NO_GPS = '위치를 못 써요. 부스 번호 적기';
  const noGps = () => { gpsSay(NO_GPS); };
  const gpsError = (error) => {
    if (error?.code === 1) refuseGps();
    gpsSay(error?.code === 1 ? NO_GPS : '위치를 받지 못했어요. 다시 누르거나 부스 번호로 맞춰요.');
  };
  // 내 위치를 한 번 받는다. 판 속의 "GPS로 찾기"와 오른쪽 아래 "내 위치" 단추가 같이 쓴다(판 속 단추는 판이 접혀 있으면 잠겨 있다).
  // 안내 중에 따라가기가 꺼져 있으면 한 번 받는 대신 다시 켠다.
  function findMe() {
    if (!('geolocation' in navigator)) return noGps();
    if (nav && !following) return followNav(true);
    gpsSay('위치를 받는 중이에요. 위치를 묻는 창이 뜨면 허락해요.');
    navigator.geolocation.getCurrentPosition((pos) => { gpsRefused = false; useFix(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy, false); },
      gpsError, { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
  }
  const gpsButton = el('button', { class: 'btn', type: 'button', text: 'GPS로 찾기', onclick: findMe });
  // ---- 따라가기(R83): 누르면 3D 안에 「나」가 서고, 위치를 받을 때마다 길을 따라 옮겨 간다. 걷는지 타는지는 web/motion.js가 가른다.
  // 누르기 전에는 위치를 묻지도 지도를 움직이지도 않는다. 화면이 꺼지거나 지도를 떠나면 멈춘다. 웹앱은 뒤에서 위치를 못 받는다.
  const FOLLOW_EVERY = 3000; // 내 자리를 옮기는 가장 짧은 사이(ms). 가르기는 받은 위치를 모두 본다
  const ROUGH_NOTE = '안쪽은 어림 — 가까운 부스 번호를 적으면 맞춰요';
  const FOLLOW_LIMIT = '화면을 끄거나 다른 앱으로 가면 따라가기가 멈춰요. 돌아오면 다시 이어요.';
  let watchId = null;
  let lastFix = 0; // 마지막으로 자리를 옮긴 위치의 때
  let firstFix = true;
  const tracker = createTracker();
  // 지도를 열 때는 걸은 길을 읽기만 한다. 오래된 날은 새 점을 적을 때 지운다(motion.js의 trailAdd): 날짜가 앞선 폰으로 열기만 해서 길이 사라지지 않는다.
  let trail = readTrail(load('trail.v1', null));
  const trailNew = TRAIL_KEEP.points; // 아직 폰에 적지 않은 점. 앞 지도가 못 적고 넘긴 점이 들어 있을 수 있다: 화면의 길에 보탠다(지운 뒤의 점만)
  for (const [x, z, t, mode, cut, got] of trailNew) if (got > (trail.cleared || 0)) trailAdd(trail, x, z, t, mode, MOTION, cut);
  let trailCut = false; // 부스 번호로 자리를 맞췄다: 다음에 남기는 점은 앞 점과 잇지 않는다
  const calm = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
  const followButton = el('button', { class: 'btn ghost', type: 'button', text: '따라가기 켜기', 'aria-pressed': 'false' });
  const followState = el('p', { class: 'note follow-state', role: 'status', hidden: true });
  const followLimit = el('p', { class: 'note', hidden: true, text: FOLLOW_LIMIT }); // 켜 둔 동안에만 보인다
  // 지도 위의 한 줄(따라가는 동안만): 지금 무엇을 하는 중인지 · 한 번에 끄기 · 어림일 때는 부스 번호 칸으로 가기. 판이 접혀 있어도 보인다.
  const followSay = el('p', { role: 'status' });
  const followOff = el('button', { type: 'button', text: '끄기', 'aria-label': '따라가기 끄기 (지도 위)' });
  const followBooth = el('button', { type: 'button', text: '부스 번호 적기', hidden: true });
  const followBar = el('div', { class: 'map-follow', hidden: true }, followSay, followBooth, followOff);
  credit.before(followBar);
  followOff.addEventListener('click', () => followQuit());
  followBooth.addEventListener('click', () => { if (sheet.kind() !== 'menu') sheet.close(); sheet.setState('full'); boothInput.focus(); });
  // 「나」의 모습을 정한다. rough면 정확도가 나빠 자리를 옮기지 않는 중이다.
  function paintMode(mode, rough, ride = '') {
    const label = rough ? '어림' : modeText(mode, ride);
    mapx.dataset.me = rough ? 'rough' : mode;
    mapx.dataset.ride = ride;
    followState.hidden = !following;
    followLimit.hidden = !following;
    followBar.hidden = !following;
    followSay.textContent = rough ? ROUGH_NOTE : `따라가는 중${label ? ` · ${label}` : ''}`;
    followBooth.hidden = !rough;
    followBar.toggleAttribute('data-rough', rough);
    followState.textContent = rough ? ROUGH_NOTE : label ? `지금: ${label}` : '지금: 위치를 모으는 중이에요. 걷는지 타는지는 위치 셋을 받은 뒤에 갈라요.';
    if (meLook && meLook.mode === mode && meLook.label === label && meLook.rough === rough) return;
    meLook = { mode, label, rough };
    three?.setMe(following ? meLook : null);
  }
  // 「나」를 그 자리에 놓는다(옮겨 가는 동안 장면마다). 2D는 점 둘만 옮긴다.
  function placeMe(at, step, center) {
    meShown = at;
    if (in3d() && three) three.moveMe(at, { step, center });
    else for (const c of me.querySelectorAll('[data-me]')) { c.setAttribute('cx', at[0]); c.setAttribute('cy', at[1]); }
  }
  // 지금 선 자리에서 to까지 seconds 동안 옮겨 간다. road면 실제 길을 따라간다(너무 돌아가면 곧게). 움직였으면 true.
  // "움직임 줄이기"를 켠 폰 · 화면이 뒤에 있을 때 · 너무 먼 곳은 바로 그 자리에 선다.
  function walkTo(to, seconds, { road = false, center = false, as = null } = {}) {
    const from = meShown;
    // 옮겨 가던 중이면 거기서 멈추고 새로 간다(3D에 넘겨 둔 「옮겨 가는 중의 자리」도 푼다 — 안 풀면 바로 서는 경우에 옛 자리에 남는다).
    if (meMove) { cancelAnimationFrame(meMove.raf); meMove = null; three?.moveMe(null); }
    const d = from ? Math.hypot(to[0] - from[0], to[1] - from[1]) : 0;
    if (!from || d < 0.5 || d > 2500 || !(seconds > 0) || calm() || document.hidden) return false;
    let line = [from, to];
    if (road && d > 25 && d < 600) {
      const way = roadBetween(from, to);
      const list = way ? [...way.lead, ...way.road, ...way.tail] : null;
      if (list && list.length > 1 && pathMeters(list) <= d * 1.6 + 30) line = list;
    }
    // 부스 번호로 맞췄을 때: 가는 동안만 걷는 사람으로 세운다(따라가기를 켜지 않았어도).
    if (as) three?.setMe({ mode: as, label: following ? modeText(as) : '', rough: false });
    const move = { t0: performance.now(), raf: 0 };
    const tick = (now) => {
      if (meMove !== move) return;
      if (!frame.isConnected) { meMove = null; return; }
      const u = Math.min(1, (now - move.t0) / (seconds * 1000));
      placeMe(along(line, u).at, (((now - move.t0) / 1000) * 1.7) % 1, center && navFollow && following);
      if (u < 1) { move.raf = requestAnimationFrame(tick); return; }
      meMove = null;
      meShown = to;
      if (three) { three.moveMe(null); if (as) three.setMe(following ? meLook : null); }
      mapx.dataset.walked = String((Number(mapx.dataset.walked) || 0) + 1);
      drawMe();
    };
    meMove = move;
    move.raf = requestAnimationFrame(tick);
    return true;
  }
  // 걸은 길: 폰에만 남긴다. 여섯 점마다, 그리고 멈출 때 적는다.
  // 적기 전에 폰에 있는 것을 다시 읽어 거기에 새 점만 보탠다: 그 사이에 다른 지도(다시 그려진 지도 · 다른 창)가 길을 지웠으면 지운 것이 되살아나지 않는다.
  // 지우기 전에 받은 점은 버린다(받은 때는 이 폰의 시계로 견준다. 지운 때가 지금보다 뒤면 믿지 않는다: readTrail).
  // 폰에 적지 못하면(저장 공간이 꽉 참) 점을 버리지 않고 들고 있다가 다음에 다시 적어 보고, 걸은 길 칸에 까닭과 함께 알린다.
  // 들고 있는 점은 지도마다가 아니라 앱에 하나다(TRAIL_KEEP): 지도가 다시 그려져도, 자리를 내러 다른 탭에 다녀와도 남는다.
  const saveTrail = () => {
    if (trailNew.length) {
      const stored = readTrail(load('trail.v1', null));
      const had = Object.keys(stored.days).length > 0;
      for (const [x, z, t, mode, cut, got] of trailNew) if (got > (stored.cleared || 0)) trailAdd(stored, x, z, t, mode, MOTION, cut);
      if (save('trail.v1', stored)) {
        trail = stored;
        trailNew.length = 0;
      } else {
        if (trailNew.length > MOTION.TRAIL_MAX) trailNew.splice(0, trailNew.length - MOTION.TRAIL_MAX);
        TRAIL_KEEP.why = !storeOpen() ? 'blocked' : had ? 'full' : 'empty';
      }
    }
    TRAIL_KEEP.held = trailNew.length;
    if (frame.isConnected) paintTrail();
  };
  function addTrail(at, t, mode) {
    if (!at || !trailAdd(trail, at[0], at[1], t, mode, MOTION, trailCut)) return;
    trailNew.push([at[0], at[1], t, mode, trailCut, Date.now()]);
    trailCut = false;
    if (trailNew.length - TRAIL_KEEP.held >= 6) saveTrail();
    paintTrail();
    if (showTrail && !meMove) drawMe();
  }
  // 보여 줄 날.
  //   사람이 날 칩을 눌러 고른 지난 날이 있으면 그 날이다. 걸어도(새 점은 오늘에 쌓인다) · 지도가 다시 그려져도(주소가 바뀜) · 자정을 넘겨도 그대로다.
  //   고른 적이 없으면 오늘을 따라간다: 오늘 걸은 길이 있으면 오늘, 없으면 가장 최근 날. 아침에 어제가 보이다가 오늘 길이 생기는 때(점 둘)에 글 · 칩 · 그려진 길이 오늘로 넘어간다.
  //   그때 지도는 옮기거나 키우지 않는다. 「오늘」 칩을 누른 것은 날짜를 고른 것이 아니라 다시 오늘을 따라가게 한 것이다: 자정을 넘기면 새 날의 길이 생길 때 새 날로 넘어간다.
  //   「오늘」은 폰의 지금 날짜다. 앱을 켠 채 자정을 넘기면 걷지 않아도 어제 길은 날짜(「1월 7일」)로 불린다(web/dayturn.js가 알아채고, 그때 글을 다시 적는다).
  // 날의 이름(열쇠)은 걸을 때 폰의 날짜로 적어 둔 것을 그대로 읽는다. 지금 폰의 시간대로 다시 세지 않는다: 현지에서 걸은 날이 돌아와서도 그 날로 나온다.
  function trailDay() {
    const today = dayKey(Date.now());
    const keys = Object.keys(trail.days).filter((k) => trail.days[k].length > 1).sort();
    if (TRAIL_KEEP.day && (TRAIL_KEEP.day === today || !keys.includes(TRAIL_KEEP.day))) TRAIL_KEEP.day = '';
    const key = TRAIL_KEEP.day || (keys.includes(today) ? today : keys[keys.length - 1] || '');
    return { key, keys, now: today, today: key === today, list: key ? trail.days[key] : [] };
  }
  const trailRuns = () => runsOf(trailDay().list);
  const trailText = el('p', { class: 'note', role: 'status' });
  const trailButton = el('button', { class: 'btn ghost', type: 'button', 'aria-pressed': 'false' });
  const trailClear = el('button', { class: 'btn ghost', type: 'button', text: '걸은 길 지우기' });
  const trailFull = el('p', { class: 'note trail-full', role: 'status', hidden: true });
  // 날 고르기: 길이 남은 날이 둘 넘을 때만 보인다. 강연의 날짜 칩과 같은 부품(.segs > .seg.daychip)이고, 칩마다 그 날 걸은 거리가 붙는다. 옛 날이 왼쪽이다.
  const trailDays = el('div', { class: 'segs trail-days', role: 'group', 'aria-label': '걸은 길을 볼 날', hidden: true });
  const dayChips = new Map(); // 날 → { node, name, far, n, today }
  const dayKo = (key) => `${Number(key.slice(5, 7))}월 ${Number(key.slice(8))}일`;
  // 고른 칩이 칩 줄 안에서 보이게 옆으로만 민다(쪽 · 지도는 밀지 않는다).
  const showDayChip = () => {
    const on = trailDays.querySelector('[aria-pressed="true"]');
    if (on && trailDays.scrollWidth > trailDays.clientWidth) trailDays.scrollLeft = Math.max(0, on.offsetLeft - trailDays.offsetLeft - (trailDays.clientWidth - on.offsetWidth) / 2);
  };
  // 칩 줄이 화면에 나올 때(판을 펼 때) 한 번 민다: 그리는 때에는 아직 너비가 0이다. 그 뒤로 사람이 민 자리는 건드리지 않는다.
  let dayChipShown = false;
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => {
    const seen = trailDays.clientWidth > 0;
    if (seen && !dayChipShown) showDayChip();
    dayChipShown = seen;
  }).observe(trailDays);
  function pickTrailDay(key) {
    TRAIL_KEEP.day = !key || key === dayKey(Date.now()) ? '' : key; // 「오늘」을 누르면 다시 오늘을 따라간다
    showTrail = true; // 날을 고르면 그 날의 길이 지도에 나온다
    paintTrail();
    drawMe();
    const all = trailRuns().flat();
    if (all.length > 1) goBox(pad(bbox(all), 60));
  }
  // 걷는 동안 점마다 불린다: 칩은 날이 늘거나 줄 때만 새로 만들고(누르던 자리를 잃지 않게), 거리는 점 수가 바뀐 날만 다시 센다.
  function paintTrailDays(keys, key, now) {
    const many = keys.length > 1;
    const was = trailDays.hidden;
    trailDays.hidden = !many;
    if (!many) { if (dayChips.size) { dayChips.clear(); trailDays.replaceChildren(); } return; }
    let fresh = was;
    if (keys.length !== dayChips.size || keys.some((k) => !dayChips.has(k))) {
      dayChips.clear();
      trailDays.replaceChildren(...keys.map((k) => {
        const name = el('span', { class: 'dc-day' }), far = el('span', { class: 'dc-n' });
        // 누른 때에 칩이 「오늘」이라고 적혀 있었으면 오늘을 따라가라는 뜻이다. 자정을 막 넘겨 그 칩의 날이 어제가 됐어도 어제에 묶지 않는다.
        const node = el('button', { class: 'seg daychip', type: 'button', 'data-day': k, onclick: () => pickTrailDay(dayChips.get(k)?.today ? '' : k) }, name, far);
        dayChips.set(k, { node, name, far, n: -1, today: null });
        return node;
      }));
      fresh = true;
    }
    for (const k of keys) {
      const c = dayChips.get(k), list = trail.days[k];
      if (c.n !== list.length || c.today !== (k === now)) {
        c.n = list.length;
        c.today = k === now;
        const far = fmtDistance(trailSummary(list).walk);
        c.name.textContent = c.today ? '오늘' : `${Number(k.slice(5, 7))}/${Number(k.slice(8))}`;
        c.far.textContent = far;
        c.node.setAttribute('aria-label', `${c.today ? '오늘' : dayKo(k)} 걸은 길 ${far}`);
      }
      const on = k === key ? 'true' : 'false';
      if (c.node.getAttribute('aria-pressed') !== on) { c.node.setAttribute('aria-pressed', on); fresh = true; }
    }
    if (fresh) showDayChip();
  }
  let clearArmed = 0;
  let clearDays = 0; // 길이 남은 날 수(지우기 단추와 묻는 글에 적는다)
  // 길이 없어도 마지막 위치가 남아 있으면 지울 것이 있다.
  function paintClear() { trailClear.hidden = !Object.keys(trail.days).length && !getWhere(); }
  function paintTrail() {
    const { key, keys, now, today, list } = trailDay();
    const sum = trailSummary(list);
    const day = today ? '오늘' : key ? dayKo(key) : '';
    trailText.textContent = sum.n < 2 ? '걸은 길이 아직 없어요. 따라가기를 켜고 다니면 이 폰에만 남아요.'
      : `${day} 걸은 길 ${fmtDistance(sum.walk)}${sum.ride >= 50 ? ` · 타고 간 길 ${fmtDistance(sum.ride)}` : ''}. 이 폰에만 있고 밖으로 보내지 않아요.`;
    paintTrailDays(keys, key, now);
    trailFull.hidden = !TRAIL_KEEP.held;
    if (TRAIL_KEEP.held && trailFull.textContent !== TRAIL_FULL[TRAIL_KEEP.why]) trailFull.textContent = TRAIL_FULL[TRAIL_KEEP.why] || TRAIL_FULL.full;
    if (sum.n < 2) showTrail = false;
    trailButton.hidden = sum.n < 2;
    trailButton.textContent = `${today || !key ? '오늘 걸은 길' : `${day} 걸은 길`} ${showTrail ? '숨기기' : '보기'}`;
    trailButton.setAttribute('aria-pressed', showTrail ? 'true' : 'false');
    paintClear();
    // 지우기는 고른 날만이 아니라 남은 날을 모두 지운다. 날이 둘 넘으면 단추가 며칠 치인지 말한다(날을 골라 보는 중에 그 하루만 지우는 줄 알고 누르지 않게).
    clearDays = keys.length;
    if (!clearArmed) trailClear.textContent = clearDays > 1 ? `걸은 길 지우기 · ${clearDays}일 치 모두` : '걸은 길 지우기';
    mapx.dataset.trail = String(sum.n);
  }
  trailButton.addEventListener('click', () => {
    showTrail = !showTrail;
    paintTrail();
    drawMe();
    if (showTrail) { const all = trailRuns().flat(); if (all.length > 1) goBox(pad(bbox(all), 60)); }
  });
  // 지우기는 두 번 눌러야 한다(잘못 눌러 하루치가 사라지지 않게). 지우면 남겨 둔 날 모두가 지워진다.
  trailClear.addEventListener('click', () => {
    if (!clearArmed) {
      trailClear.textContent = clearDays > 1 ? `한 번 더 누르면 ${clearDays}일 치를 모두 지워요` : '한 번 더 누르면 지워요';
      clearArmed = setTimeout(() => { clearArmed = 0; paintTrail(); }, 5000);
      return;
    }
    clearTimeout(clearArmed);
    clearArmed = 0;
    const walked = clearDays > 0;
    trail = { days: {}, cleared: Date.now() }; // 지운 때를 남긴다: 다른 지도가 그 전에 받아 둔 점을 뒤늦게 적지 못한다
    trailNew.length = 0;
    TRAIL_KEEP.held = 0;
    save('trail.v1', trail);
    showTrail = false;
    paintTrail();
    // 마지막 위치도 같이 지운다. 옮겨 가던 「나」도 멈춘다(안 멈추면 지운 자리가 화면에 남는다).
    if (meMove) { cancelAnimationFrame(meMove.raf); meMove = null; three?.moveMe(null); }
    acceptedFix = null;
    if (dropWhere()) whereNote.textContent = `마지막 위치${walked ? '도' : '를'} 지웠어요.${following ? ' 따라가기가 켜져 있어 새 위치는 다시 남아요.' : ''}`;
    paintClear();
    drawMe();
    if (walked) trailText.textContent = '걸은 길을 지웠어요.';
  });
  function stopFollow(note) {
    if (watchId != null) navigator.geolocation.clearWatch(watchId);
    watchId = null;
    following = false;
    followButton.textContent = '따라가기 켜기';
    followButton.setAttribute('aria-pressed', 'false');
    if (meMove) { cancelAnimationFrame(meMove.raf); meMove = null; three?.moveMe(null); }
    tracker.reset();
    meLook = null;
    three?.setMe(null);
    followState.hidden = true;
    followLimit.hidden = true;
    followBar.hidden = true;
    mapx.dataset.me = '';
    mapx.dataset.follow = '0';
    saveTrail();
    if (note) whereNote.textContent = note;
    if (frame.isConnected) drawMe();
  }
  // 위치 하나를 받았다: 가르고(걷기 · 타기 · 튄 값 · 나쁜 정확도) 옮길 만하면 옮긴다.
  function followFix(pos) {
    const { latitude: lat, longitude: lng, accuracy } = pos.coords;
    // 위치의 때가 없거나 지금과 하루 넘게 어긋나면(시계가 다른 기기) 지금 때로 본다: 걸은 길의 날짜가 틀리지 않게.
    const t = Number.isFinite(pos.timestamp) && Math.abs(pos.timestamp - Date.now()) < 86400000 ? pos.timestamp : Date.now();
    const p = Number.isFinite(lat) && Number.isFinite(lng) ? xzOf(places, lat, lng) : null;
    const r = tracker.push({ x: p?.[0], z: p?.[1], acc: accuracy, t });
    mapx.dataset.fixes = String((Number(mapx.dataset.fixes) || 0) + 1);
    if (r.why === 'accuracy') {
      // 실내처럼 정확도가 나쁜 위치: 움직이는 척하지 않는다. 부스 번호로 맞추게 알린다.
      paintMode(tracker.mode, true);
      // 어디쯤인지는 알 만한 정확도(ROUGH_MAX 안)이고, 아직 선 자리가 없거나 지금 선 자리에서 분명히 멀면: 걷는 모습 없이 흐린 모습으로 한 번에 옮겨 세운다.
      const far = p && Number.isFinite(accuracy) && accuracy <= MOTION.ROUGH_MAX
        && (!meShown || Math.hypot(p[0] - meShown[0], p[1] - meShown[1]) > 2 * accuracy + MOTION.ROUGH_HOP);
      const hopped = far && useFix(lat, lng, accuracy, true, { seconds: 0, first: firstFix, road: false });
      if (hopped) { firstFix = false; lastFix = 0; mapx.dataset.hops = String((Number(mapx.dataset.hops) || 0) + 1); }
      gpsSay(`${ROUGH_NOTE} (위치 정확도 약 ${Number.isFinite(accuracy) ? `${Math.round(accuracy)}m` : '모름'}, ${hopped ? '어림한 자리에 세웠어요' : '자리를 옮기지 않았어요'})`);
      return;
    }
    if (r.why === 'spike') { gpsSay('위치가 한 번 튀었어요. 자리를 바꾸지 않았어요. 다음 위치를 기다려요.'); return; }
    const ride = r.mode === 'ride' ? rideName(p[0], p[1], railLines) : '';
    paintMode(r.mode, false, ride);
    if (!r.moved || (r.why !== 'gap' && lastFix && t - lastFix < FOLLOW_EVERY)) return;
    // 옮겨 가는 시간은 앞 위치와의 사이만큼(0.5 ~ 2.5초). 오래 끊겼다 이어진 것은 걷는 모습 없이 바로 옮긴다.
    const seconds = r.why === 'gap' || !lastFix ? 0 : Math.min(2.5, Math.max(0.5, (t - lastFix) / 1000));
    if (useFix(lat, lng, accuracy, true, { seconds, first: firstFix, road: ride !== '모노레일' })) {
      lastFix = t;
      firstFix = false;
      mapx.dataset.moves = String((Number(mapx.dataset.moves) || 0) + 1);
      addTrail(p, t, r.mode);
    }
  }
  function watchFollow() {
    if (!following || document.hidden || !('geolocation' in navigator)) return;
    watchId = navigator.geolocation.watchPosition((pos) => {
      // 지도를 떠났으면 멈춘다.
      if (!frame.isConnected) { stopFollow(); return; }
      if (document.hidden || !following) return; // 끈 뒤에 늦게 온 위치는 받지 않는다
      gpsRefused = false;
      followFix(pos);
    }, (error) => {
      // 권한을 거부했을 때만 끈다. 잠깐 못 받은 것(실내 · 터널)은 계속 기다린다.
      if (error?.code === 1) { stopFollow(); refuseGps(); gpsSay(NO_GPS); }
      else gpsSay('위치를 잠깐 받지 못했어요. 계속 기다려요. 급하면 부스 번호로 맞춰요.');
    }, { enableHighAccuracy: true, maximumAge: FOLLOW_EVERY, timeout: 60000 });
  }
  function startFollow() {
    if (!('geolocation' in navigator)) return noGps();
    following = true;
    lastFix = 0;
    firstFix = true;
    navFollow = true;
    tracker.reset();
    followButton.textContent = '따라가기 끄기';
    followButton.setAttribute('aria-pressed', 'true');
    mapx.dataset.follow = '1';
    whereNote.textContent = '따라가기를 켰어요. 위치를 받을 때마다 내 자리를 옮겨요. 화면을 끄거나 다른 앱으로 가면 멈춰요.';
    meLook = null;
    paintMode('unknown', false);
    watchFollow();
  }
  followButton.addEventListener('click', () => (following ? followQuit() : nav ? followNav(true) : startFollow()));
  // 사람이 껐다. 안내 중이면 껐다는 것을 안내와 같이 남긴다: 다른 탭에 갔다 오거나 앱을 새로 열어도 저절로 켜지지 않는다(R83).
  function followQuit() {
    stopFollow('따라가기를 껐어요.');
    if (!nav) return;
    nav.off = true;
    gpsNote = OFF_GPS;
    markNav();
    paintNav();
  }
  // 안내가 따라가기를 켠다. pressed: 안내 중에 사람이 위치 단추를 눌렀다(껐던 것을 푼다).
  function followNav(pressed = false) {
    if (!('geolocation' in navigator)) return noGps();
    navOwnsFollow = true;
    startFollow();
    gpsNote = myPoint(getWhereNow()) ? '' : '위치를 받는 중이에요. 위치를 묻는 창이 뜨면 허락해요.';
    if (!pressed) return;
    if (nav.off) { nav.off = false; markNav(); }
    paintNav();
  }
  // 화면이 뒤로 가면 위치 감시를 멈추고, 돌아오면 새 감시를 건다.
  document.addEventListener('visibilitychange', () => {
    if (nav && !navLeft && (navGone() || (!document.hidden && navOld(navAt)))) endNav(); else if (document.hidden) keepNav();
    if (document.hidden) {
      if (watchId != null) navigator.geolocation.clearWatch(watchId);
      watchId = null;
      saveTrail();
    } else if (following) {
      whereNote.textContent = '돌아왔어요. 다시 따라가요. 뒤에 있던 동안의 길은 몰라요.';
      watchFollow();
    } else if (nav && !navLeft) askGps(); // 폰 설정에서 허락을 바꾸고 돌아왔을 수 있다: 띠의 말만 맞춘다
    if (!document.hidden && !navLeft && frame.isConnected && meShown && whereOld(getWhere())) drawMe(); // 주머니에 넣어 둔 사이 번호로 맞춘 자리가 낡았다
  });
  window.addEventListener('pagehide', saveTrail);
  // 주소가 바뀌면 이 지도는 떠나거나 다시 그려진다(앱은 주소가 바뀔 때마다 화면을 새로 그린다). 어느 쪽이든 바로 멈추고 걸은 길을 적는다:
  // 다음 위치가 올 때까지 옛 지켜보기를 살려 두면, 그 사이에 새 지도에서 지운 길을 옛 지도가 다시 적는다.
  // 못 적은 점은 TRAIL_KEEP에 남아 다음 지도가 이어받는다. 지도를 떠나는 것이면 보던 날을 비운다(다시 열면 오늘부터).
  window.addEventListener('hashchange', () => {
    keepNav();
    if (nav && !navLeft) navHeld = following ? 'on' : nav.off ? 'off' : '';
    navLeft = true;
    if (following || watchId != null) stopFollow(); else saveTrail();
    if (!/^#\/map(\/|$)/.test(location.hash)) TRAIL_KEEP.day = '';
  });
  // 손으로 지도를 끌면 보는 곳이 나를 따라오지 않는다(「나」는 계속 옮겨 간다). "내 위치" 단추를 누르면 다시 따라온다.
  frame.addEventListener('pointerdown', () => { navFollow = false; }, true);
  const boothInput = el('input', { type: 'text', inputmode: 'text', autocapitalize: 'off', autocomplete: 'off', spellcheck: 'false', placeholder: '가까운 부스 번호 (예: 14731)', 'aria-label': '가까운 부스 번호', 'aria-describedby': 'map-where-note' });
  const boothForm = el('form', { class: 'inline' }, el('label', { class: 'field' }, boothInput), el('button', { class: 'btn ghost', type: 'submit', text: '맞추기' }));
  // 가까운 부스 번호로 내 자리를 맞춘다. 맞춘 자리(hit)와 알릴 말(note), 앞 자리(from)를 돌려준다. 못 찾으면 hit이 없다.
  function fitBooth(text) {
    const exact = findBooth(spots, text, plan);
    const hit = exact[0] || nearBooth(spots, text, plan);
    if (!hit) return { hit: null, note: '그 부스를 찾지 못했어요. 번호를 다시 봐요.' };
    const from = meShown || myPoint(getWhereNow());
    setWhere({ by: 'booth', campus: placeBy.get(hit.place)?.c, place: hit.place, code: hit.code, x: hit.x, z: hit.z, at: Date.now() });
    paintClear();
    return { hit, from, note: exact.length > 1 ? `같은 이름의 부스가 ${exact.length}곳 있어 첫 곳으로 맞췄어요.` : exact.length ? (hit.official ? '부스 번호로 맞췄어요. 자리는 정식 배치도의 것이에요.' : '부스 번호로 맞췄어요. 자리는 짐작이에요.') : `그 번호는 자료에 없어 가장 가까운 ${hit.code}로 맞췄어요.` };
  }
  // 숫자 부스 번호가 어느 홀의 것인가(공식 번호 범위). 범위 밖이거나 숫자가 아니면 null.
  const hallOfNumber = (text) => { const m = text.match(/^(\d+)[a-zA-Z]?$/); const n = m ? parseInt(m[1], 10) : null; return n == null ? null : (places.boothRules?.numbers || []).find((r) => n >= r.from && n <= r.to)?.place || null; };
  // 맞추기 전에: 그 번호의 홀 자료를 아직 안 받았으면 받고 나서 찾는다(지도를 열자마자 적은 있는 번호를 「찾지 못했다」고 하지 않게). 받는 동안 say로 알린다.
  async function fitBoothLoaded(text, say) {
    const hall = findBooth(spots, text, plan).length ? null : hallOfNumber(text);
    let missed = false;
    if (hall && !fullDone && !loaded.has(hall)) {
      say('그 홀의 부스 자료를 받는 중이에요.');
      await ensureHall(hall).catch(() => { missed = true; });
    }
    if (!frame.isConnected) return { hit: null, note: '' };
    const got = fitBooth(text);
    if (!got.hit && missed) got.note = '그 홀의 부스 자료를 받지 못했어요. 인터넷이 될 때 다시 맞춰요.';
    return got;
  }
  // 부스 번호로 맞췄을 때: 앞 자리를 알고 600m 안이면 거기서 새 자리까지 걸어가는 모습으로 잇는다(홀 안의 길은 모르니 곧게).
  // 걸은 길에는 남기지 않는다: 번호를 적어 자리를 고친 것이지 걸은 것이 아니다. 그 뒤에 다시 걸어서 남기는 첫 점은 앞 점과 잇지 않는다.
  function walkToBooth(hit, from) {
    const to = [hit.x, hit.z];
    tracker.reset();
    lastFix = 0;
    if (meLook?.rough) { meLook = null; paintMode('unknown', false); }
    const d = from ? Math.hypot(to[0] - from[0], to[1] - from[1]) : Infinity;
    if (from && d <= 600) { meShown = from; walkTo(to, Math.min(2.5, Math.max(0.8, d / 40)), { as: 'walk' }); }
    else meShown = to;
    trailCut = true;
  }
  boothForm.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const text = boothInput.value.trim();
    if (!text) return;
    const { hit, note, from } = await fitBoothLoaded(text, (s) => { whereNote.textContent = s; });
    if (!frame.isConnected) return;
    whereNote.textContent = note;
    if (!hit) return;
    gpsNote = '';
    walkToBooth(hit, from);
    goBox([hit.x - 120, hit.z - 120, hit.x + 120, hit.z + 120]);
    drawMe();
  });
  // 길 안내 판 안의 같은 칸: 위치를 못 쓸 때 판에서 바로 맞춘다(아래 묶음까지 굴리지 않게). 맞추면 판이 거리 · 분으로 바뀐다.
  const navInput = el('input', { type: 'text', inputmode: 'text', autocapitalize: 'off', autocomplete: 'off', spellcheck: 'false', placeholder: '가까운 부스 번호', 'aria-label': '가까운 부스 번호' });
  const navForm = el('form', { class: 'inline nav-form', hidden: true }, el('label', { class: 'field' }, navInput), el('button', { class: 'btn', type: 'submit', text: '맞추기' }));
  navForm.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const text = navInput.value.trim();
    if (!text) return;
    const { hit, note, from } = await fitBoothLoaded(text, gpsSay);
    if (!frame.isConnected) return;
    if (!hit) { gpsSay(note); return; }
    navInput.value = '';
    navInput.blur();
    whereNote.textContent = note;
    gpsNote = '';
    navFollow = true;
    walkToBooth(hit, from);
    drawMe();
    navView();
  });
  const navHead = el('div', { class: 'nav-head', role: 'status', 'aria-live': 'polite' }); // 읽어 주는 것은 이름 · 한 줄뿐(칸 · 단추는 읽어 주는 자리 밖)
  const navActs = el('div', { class: 'nav-actions' });
  navbar.append(navHead, navForm, navActs);
  // 앞 지도가 못 적고 넘긴 점이 있으면 한 번 더 적어 본다(그 사이에 자리가 났을 수 있다).
  if (trailNew.length) saveTrail();
  paintTrail();
  // 날이 바뀌었으면 걸은 길의 글 · 칩 · 단추를 다시 적고, 갈 곳의 굵은 선(오늘 차례)과 「다음 갈 곳」도 새 날로 다시 센다. 지도는 옮기지 않는다.
  // 새 날에 갈 곳이 없어 아래 띠가 사라지거나 새로 생겨도 지도는 화면에서 그 자리다(holdStill). 걷는 모습 중에는 내 자리 · 아래 띠를 그 끝에 그린다(끝날 때 drawMe가 dayHeld를 보고 지도를 붙든 채 그린다).
  // 넘긴 날은 여기서만 적는다: 걸은 길의 글(paintTrail)은 위치가 올 때마다 다시 적혀서, 그것을 보면 위치가 먼저 온 날에 골라 둔 「오늘 동선」이 어제에 남는다.
  const daysNow = () => `${dayKey(Date.now())} ${fairNow().date}`; // 폰의 날(걸은 길)과 라스베이거스의 날(차례) 가운데 하나라도 바뀌면
  let turnedDay = daysNow();
  watchDayTurn('map', () => {
    if (!mapx.isConnected) return false;
    const now = daysNow();
    if (now !== turnedDay) {
      turnedDay = now;
      holdStill = true;
      try {
        paintTrail();
        turnStops();
        drawPins();
        if (meMove) dayHeld = true; else drawMe();
      } finally { holdStill = false; }
    }
    return true;
  });
  const mePanel = el('section', { class: 'sheet-part me-part' },
    el('h2', { text: '내 위치' }),
    whereText,
    el('div', { class: 'actions' }, gpsButton, followButton),
    followState,
    followLimit,
    boothForm,
    whereNote,
    nextBox,
    el('h3', { text: '걸은 길' }),
    trailText,
    trailDays,
    trailFull,
    el('div', { class: 'actions' }, trailButton, trailClear),
    el('p', { class: 'note', text: `위치와 걸은 길은 이 폰에만 ${MOTION.TRAIL_DAYS}일 동안 남아요.` }),
    el('details', { class: 'more map-about' }, el('summary', { text: '위치 더 알아보기' }),
      el('p', { class: 'note', text: `${MOTION.TRAIL_DAYS}일이 지난 길은 새로 걸을 때 지워져요. 「걸은 길 지우기」는 마지막 위치도 지워요. 홀 안은 부스 번호로 맞춰요.` })));



  // ---- 길 안내: 목적지까지 선 · 남은 거리 · 걷는 시간 · 방향. 걸으면 지도가 따라온다.
  const placeCampus = (k) => places.campuses.find((c) => c.k === k);
  function navEstimate(target, where, at) {
    const coarse = where?.by === 'gps' && !where.area;
    const campusFrom = placeCampus(where?.campus) || null;
    // 실제 길을 따라 이었으면(길 안내 중) 거리 · 시간도 그 길의 길이로 센다.
    const along = nav && target === nav && navPath?.meters ? navPath.meters : null;
    const rises = along ? (nav.steps || []).filter((x) => x.k === 'rise' && x.s >= nav.gone).length : 0;
    return estimate(at, [target.spot.x, target.spot.z], { campusFrom, campusTo: placeCampus(target.place?.c), coarse, along, rises });
  }
  // 길 안내 선(R77 · R89): 통로 · 문 · 오르내리는 곳을 따라가는 길 하나. 차례 선과 같은 층(핀 · 글자 아래)에 그린다. 맨 위(me)에는 내 자리 점과 도착 핀만 둔다.
  //   실선 = 자료에 있는 길, 점선 = 대략(부스나 문 자리를 어림한 곳), 줄 없음 = 모르는 사이(글로만). 지나온 길은 옅게 남는다.
  // 시작은 작은 흰 점, 끝은 작은 핀 하나다(큰 고리는 없다: 부스 칸을 가렸다).
  function drawNav(at, where) {
    if (ways()) {
      const got = wayTo('nav', at ? myEnd(where, at, endOf(nav), navWas(at)) : null, () => (nav.prev ? endOf(nav.prev) : entranceOf(wayNet, endOf(nav))), endOf(nav));
      if (nav.way !== (got?.way || null)) nav.steps = got ? stepsOf(got.way, { nameOf: floorName, goal: nav.code ? `부스 ${nav.code}` : '' }) : [];
      Object.assign(nav, { kind: at ? 'me' : 'start', way: got?.way || null, gone: got?.gone || 0 });
      nav.on = at && nav.way ? floorOn(nav.way, nav.gone) : null; // 길에서 벗어나 다시 찾을 때는 걷던 바닥에서 찾는다
    }
    const way = nav.way;
    const { past, rest } = way ? cutAt(way, nav.gone) : { past: [], rest: [] };
    drawWay(past, 0.3);
    drawWay(rest);
    const all = rest.flatMap((l) => l.pts);
    navPath = all.length > 1 ? { pts: all, meters: Math.max(0, way.meters - nav.gone) } : null;
    // 시작: 작은 흰 점(내 자리를 알면 그 위에 내 자리 점이 온다)
    if (all.length) {
      const [sx, sz] = all[0];
      dot3(all[0], 4.5, T.panel, T.accent, 2);
      const dot = svg('circle', { cx: sx, cy: sz, r: (unitNow() * 4.5).toFixed(2), fill: T.panel, stroke: T.accent, 'stroke-width': 2, 'vector-effect': 'non-scaling-stroke' });
      dot.dataset.start = '1';
      navLayer.append(dot);
    }
    // 길 위의 짧은 표시: 층이 바뀌는 곳 · 길을 모르기 시작하는 곳 · 바로 다음에 꺾는 곳 하나
    const ahead = (nav.steps || []).filter((x) => x.s >= nav.gone - 2);
    const turn = ahead.find((x) => x.k === 'turn' || x.k === 'rise');
    tagWay(ahead.filter((x) => x.tag && (x.k !== 'turn' || x === turn)));
    // 끝: 작은 핀 하나(끝이 부스 자리를 짚는다). 지도를 돌려도 바로 선다(sizeMarks).
    over.dots.push({ x: nav.spot.x, z: nav.spot.z, pin: true, fill: T.accent, stroke: T.panel, fl: endOf(nav).floor });
    const pin = svg('g', { 'pointer-events': 'none', 'aria-hidden': 'true' },
      svg('path', { d: 'M0 0C-2.4-5.6-7.5-8.8-7.5-14.5a7.5 7.5 0 1 1 15 0C7.5-8.8 2.4-5.6 0 0Z', ...(endOf(nav).lost ? { fill: T.panel, stroke: T.accent, 'stroke-dasharray': '3 2' } : { fill: T.accent, stroke: T.panel }), 'stroke-width': 1.5 }),
      svg('circle', { cx: 0, cy: -14.5, r: 2.8, fill: endOf(nav).lost ? T.accent : T.panel }));
    pin.dataset.endpin = '1';
    const back = rot ? ` rotate(${(-rot * 180 / Math.PI).toFixed(2)})` : '';
    pin.setAttribute('transform', endPinAt(unitNow(), back).transform);
    me.append(pin);
    paintWay();
  }
  // GPS로 떠날 때 어느 층으로 보았는지: 「베네시안 엑스포 2층으로 봤다. 다르면 …」(위 층 줄의 다른 건물과 헷갈리지 않게 건물 이름을 붙인다). 층이 하나뿐인 건물 · 건물 밖이면 빈 글.
  function floorGuess() {
    if (nav?.kind !== 'me' || getWhere()?.by !== 'gps' || !nav.way || nav.way.legs[0].kind === 'road') return '';
    const s = wayNet.surfaces.get(nav.way.legs.find((l) => l.surface)?.surface);
    if (!s) return '';
    if (s.floor) { const b = plan.buildingOf.get(s.floor.b), name = String(b.ko || '').replace(/ [(·].*$/, ''); return b.levels.length > 1 ? `${toward(name ? `${name} ${s.floor.ko}` : s.floor.ko)} 봤어요. 다르면 위의 층 단추를 눌러요` : ''; }
    const ko = placeBy.get(s.places[0])?.ko || '';
    return [...wayNet.surfaces.values()].some((o) => o.group === s.group && Math.abs(o.lv - s.lv) >= 6 && o.place?.kind !== 'room') ? `${toward(ko.replace(/ [(·].*$/, ''))} 봤어요. 다르면 부스 번호로 맞춰요` : '';
  }
  // 판을 올리면 보이는 안내 차례(지나온 안내는 뺀다). 첫 줄은 어디에서 떠나는지다.
  const wayPart = el('section', { class: 'sheet-part way-part', hidden: true });
  function paintWay() {
    const steps = (nav?.steps || []).filter((x) => x.s >= nav.gone - 2 && !(x.k === 'rough' && x.s < 1) && !(x.k === 'end' && nav.way.legs.at(-1).kind === 'gap')); // 처음부터 대략이면 아래 한 줄이 말한다. 모르는 사이로 끝나면 「도착」 줄은 없다
    wayPart.hidden = !nav || !steps.length || noLine(nav.way, nav.gone);
    if (wayPart.hidden) { wayPart.replaceChildren(); return; }
    const guess = floorGuess();
    const start = nav.kind === 'me' ? `내 자리${guess ? `(${guess})` : ''}에서` : nav.prev ? `앞 곳(${nav.prev.name})에서` : '입구에서';
    wayPart.replaceChildren(el('h2', { text: '가는 길' }), el('p', { class: 'note' }, tie(`${start} 약 ${fmtDistance(nav.way.meters - nav.gone)}${nav.way.rough > 1 ? ' · 점선은 대략이에요. 부스 번호 표지판을 같이 봐요' : ''}${endOf(nav).lost ? ' · 이 번호는 배치도에 없어 자리를 몰라요' : ''}`)),
      el('ol', { class: 'way-steps' }, steps.map((x) => el('li', { 'data-k': x.k }, tie(x.line)))));
  }
  async function startNav(row, key, how) {
    const spot = spots.get(key);
    if (!row || !spot) return;
    const bar = key.indexOf('|');
    await startNavTo({ id: row[0], name: row[1], key, code: key.slice(bar + 1), place: placeBy.get(key.slice(0, bar)), spot }, how);
  }
  // 안내를 마지막으로 본 때. 화면을 끄거나 다른 화면으로 갈 때 적고, 돌아왔을 때 오래됐으면(NAV_KEEP) 끝낸다.
  let navAt = 0;
  let navLeft = false; // 이 지도를 떠났다: 떠난 지도는 남긴 칸을 다시 건드리지 않는다
  // 창이 둘일 수 있다: 남긴 칸이 이 창이 적은 것(navMark) 그대로일 때만 다시 적는다. 다른 창에서 끝낸 안내를 되살리거나 새로 가는 곳을 덮지 않는다.
  let navMark = '';
  const navSlot = () => { const v = load('nav.v1', null); return v ? JSON.stringify(v) : ''; };
  const navSame = () => { const v = load('nav.v1', null); return !!v && v.id === nav.id && v.key === nav.key; };
  const writeNav = () => { navAt = Date.now(); navMark = setNav(nav) ? navSlot() : ''; };
  const keepNav = () => { if (nav && !navLeft) { navAt = Date.now(); if (navSlot() === navMark) writeNav(); } };
  const markNav = () => { if (navSlot() === navMark || navSame()) writeNav(); }; // 따라가기를 끄거나 켰다: 같은 곳이면 다른 창이 적은 칸에도 남긴다
  // 다른 창에서 안내를 끝냈거나 이 폰의 내 자료를 지웠다: 적어 둔 칸이 없어졌다. 그러면 이 창의 안내도 끝낸다. 걸은 길만 지운 것이면 칸이 그대로라 이어진다. 처음부터 못 적은 폰에서는 끝내지 않는다.
  const navGone = () => !!navMark && !navSlot();
  // 따라가지 않는 동안 띠가 할 말: 거절했으면 못 쓴다는 말, 껐으면 껐다는 말, 아니면 단추를 누르라는 말.
  const gpsWord = () => (gpsRefused ? NO_GPS : nav.off ? OFF_GPS : ASK_GPS);
  // 위치 허락의 상태('granted' · 'prompt' · 'denied', 알 수 없으면 '')를 묻고, 바뀌면 띠의 말을 맞춘다. 여기서 따라가기를 켜지는 않는다.
  let gpsPermit = null;
  async function askGps() {
    try {
      const status = await navigator.permissions.query({ name: 'geolocation' });
      if (!gpsPermit) { gpsPermit = status; status.addEventListener?.('change', () => hearGps(status.state)); }
      return hearGps(status.state);
    } catch { return ''; }
  }
  // 거절이 풀렸다고 보는 것은 상태가 달라졌을 때뿐이다: 폰 전체의 위치가 꺼져 있으면 허락한 채로도 거절이 온다.
  function hearGps(state) {
    if (state === 'denied') gpsRefused = true; else if (gpsLast && state !== gpsLast) gpsRefused = false;
    gpsLast = state;
    if (nav && !navLeft && !following && [ASK_GPS, OFF_GPS, NO_GPS].includes(gpsNote) && gpsNote !== gpsWord()) { gpsNote = gpsWord(); paintNav(); }
    return state;
  }
  const refuseGps = () => { gpsRefused = true; askGps(); };
  // 다른 화면에 갔다 왔다: 남겨 둔 곳으로 안내를 잇는다. 다른 카드나 날을 짚어 온 주소면 그것을 덮지 않고 아래 띠에서만 잇는다(quiet).
  function resumeNav() {
    const kept = getNav();
    if (!kept || nav || !mapx.isConnected) return;
    const quiet = sheet.kind() !== 'menu' || rest.length > 0;
    const p = pins.find((q) => q.id === kept.id), t = p && placed(p) ? targetOf(p) : null;
    if (t && (t.pin || t.key === kept.key)) startNavTo(t, { back: true, quiet, off: kept.off === true }); else startNav(rows.get(kept.id), kept.key, { back: true, quiet, off: kept.off === true });
  }
  // 안내하는 곳 다음 차례(같은 날, 아직 안 간 곳, 고른 사람이 있으면 그 사람의 것에서). 없으면 null.
  function afterNav() {
    const now = nav && pins.find((p) => p.id === nav.id);
    if (!now) return null;
    const list = pins.filter((p) => p.day === now.day && placed(p));
    return list.slice(list.indexOf(now) + 1).find((p) => !p.seen && mine(p)) || null;
  }
  async function startNavTo(target, { back = false, quiet = false, off = false, cold = false } = {}) {
    if (navLeft) return; // 자료를 받는 사이에 이 지도를 떠났다
    if (!back) {
      sheet.close();
      // 카드나 길 안내 주소(#/map/at/… · #/map/go/…)로 와서 안내를 켰으면 주소를 지도로 바꿔 둔다: 다른 탭에 갔다가 「뒤로」 오면 그 카드가 다시 덮거나 처음 곳으로 안내가 새로 켜지지 않고, 하던 안내가 보인다.
      if (rest.length) history.replaceState(history.state, '', `${location.pathname}${location.search}#/map`);
    }
    // 사람이 끈 따라가기는 이을 때도 「다음」으로 넘어갈 때도 끈 채로 둔다. 새로 누른 「길 안내 시작」은 다시 켠다.
    const quit = back ? !following && (off || navHeld === 'off') : !!(target.prev && nav?.off);
    const goOn = back ? navHeld === 'on' : !cold;
    if (target.prev) passWhere(); // 「다음」: 번호로 맞춘 자리는 떠났다. 이제 앞 곳에서 잰다
    nav = { ...target, prev: target.prev || null, on: null, since: Date.now(), off: quit };
    writeNav();
    if (nav.prev) dropPicks();
    if (!quiet) {
      chosenBooth = spots.has(target.key) ? target.key : null;
      if (chosenBooth) showFloorOf(chosenBooth);
      nav.floors = !!F; // 길을 찾으면 걷기 시작하는 층부터 켠다(showWayFloors)
      routeTarget = null;
    }
    navFollow = !quiet;
    if (F) { mapx.dataset.nav = '1'; measure(); } // 안내 중에는 층 줄 아래의 설명과 날 띠를 접어 길이 보일 자리를 남긴다(app.css)
    three?.chooseBooth(chosenBooth);
    // 걸을 때 따라오게 위치를 받는다 (안내를 끝내면 같이 끈다).
    // 내 자리를 아직 모르면 띠가 "받는 중"부터 말한다(첫 위치가 오면 바뀐다).
    // 앱을 새로 열어 잇는 때는 누른 것이 없다: 위치 허락이 이미 난 것이 확실할 때만 켜고, 아니면 띠가 위치 단추를 누르라고 말한다.
    if (!('geolocation' in navigator)) { if (!myPoint(getWhereNow())) gpsNote = NO_GPS; }
    else if (quit) { gpsNote = gpsWord(); askGps(); }
    else if (!following && goOn) followNav();
    else if (!following) {
      gpsNote = gpsWord();
      const mine = nav;
      askGps().then((state) => { if (state === 'granted' && nav === mine && !navLeft && !following && !nav.off && mapx.isConnected) { followNav(); paintNav(); } });
    } else if (!myPoint(getWhereNow())) gpsNote = '위치를 받는 중이에요. 위치를 묻는 창이 뜨면 허락해요.';
    navKey = '';
    drawMe();
    showWayFloors();
    drawBooths();
    if (!quiet) navView();
  }
  // 안내를 시작할 때 한 번: 길이 지나는 건물마다 처음 들어서는 층을 켠다. 걷는 동안에는 저절로 바꾸지 않는다(「↑ 2층」에서 사람이 층을 누른다).
  function showWayFloors() {
    if (!nav?.floors || !nav.way) return;
    nav.floors = false;
    const done = new Set();
    let turned = false;
    for (const l of nav.way.legs) { const f = l.surface?.startsWith('f:') ? plan.floors.get(l.surface.slice(2)) : null; if (f && !done.has(f.b)) { done.add(f.b); turned = F.showFloor(f.id) || turned; } }
    if (turned) afterFloor();
  }
  function endNav() {
    if (nav && (!navSlot() || navSame())) setNav(null); // 다른 창이 새로 가는 곳은 지우지 않는다
    nav = null;
    navHeld = '';
    routeTarget = null;
    chosenBooth = null;
    navKey = '';
    if (navOwnsFollow) { navOwnsFollow = false; stopFollow('길 안내를 끝냈어요. 따라가기도 껐어요.'); }
    if (mapx.dataset.nav) { delete mapx.dataset.nav; restack(); }
    drawBooths();
    drawMe();
  }
  // 목적지와 내 자리가 한 화면에 들어오게. 내 자리를 모르면 목적지로.
  function navView(atArg) {
    if (!nav) return;
    const where = getWhereNow();
    const at = atArg || myPoint(where);
    const t = [nav.spot.x, nav.spot.z];
    const same = at && (!where?.campus || where.campus === nav.place?.c);
    // 길의 모든 꺾인 점이 보이는 자리(찾기 칸 아래 · 판 위)에 들어오게 맞춘다. 길을 따라가지 못했고 캠퍼스가 다르면 가는 곳만.
    const whole = navPath && (same || navPath.meters != null) ? navPath.pts : null;
    const box = bbox(whole || (same ? [at, t] : [t, t]));
    const room = pad(box, whole || same ? Math.max(36, (box[2] - box[0] + box[3] - box[1]) * 0.06) : 110);
    if (panel?.focus(planAt(fitCam(room, 40)))) measure(); // 그 자리에서 설 층 줄을 먼저 세우고 남은 자리에 맞춘다(길의 끝이 층 줄 뒤로 가지 않게)
    goBox(room, { ms: 520, side: 40 });
  }
  // 아래 띠: 안내 중이면 목적지 · 남은 거리 · 걷는 시간 · 방향, 아니면 "다음 갈 곳"에서 안내를 시작한다.
  let navKey = '';
  let navShown = null; // 아래 띠가 이미 말하고 있는 것: 「갈래:곳」(안내 중 · 다음 갈 곳)
  let navMaps = null; // 판에 구글맵 단추가 서 있는 회사(없으면 null)
  // 띠의 글 줄. 「내 위치」 앞에 지도 위 단추의 그림을 그대로 세운다: 그 단추에는 글자가 없다. 그림은 읽어 주지 않는다(aria-hidden).
  function subLine(text) {
    const name = '「내 위치」', [before, after] = text.split(name);
    if (after == null) return el('span', { class: 'nav-sub', text });
    return el('span', { class: 'nav-sub' }, before, el('span', { class: 'nav-aim' }, locate.querySelector('svg').cloneNode(true), name), after);
  }
  function paintNav() {
    // 카드가 올라와 있으면 판의 머리 줄(다음 갈 곳 · 길 안내)은 쉰다.
    if (sheet.kind() !== 'menu') { navKey = ''; navMaps = null; boothForm.hidden = false; return; }
    const where = getWhereNow();
    const at = myPoint(where);
    let target = nav;
    let kind = 'nav';
    if (!target) {
      const nx = nextOfDay();
      const pin = nx ? pins.find((p) => p.id === nx.id && !p.seen) : null;
      if (pin) { target = targetOf(pin); kind = 'next'; }
    }
    if (!target) { if (!navbar.hidden || menuTitle.hidden) { navbar.hidden = true; navShown = null; menuTitle.hidden = false; viewTitle.hidden = true; sheet.refit(); coverCache = null; recenter(0); } navKey = ''; navMaps = null; boothForm.hidden = false; return; }
    const est = at ? navEstimate(target, where, at) : null;
    // 전시장 밖(라스베이거스 밖이거나 전시장 사이)이면 지도에 내 자리를 찍지 못한다. 그 까닭을 띠에 말한다.
    const outside = !est && where?.by === 'gps' && where.inside === false;
    let sub;
    if (!est && kind === 'nav') sub = gpsNote || (outside ? `전시장 밖이에요 · 가장 가까운 전시장까지 약 ${farText(where.meters)}. 전시장에 들어가면 거리 · 분이 나와요` : '가까운 부스 번호를 적어요.');
    else if (!est && target.pin) sub = [wayLine(target.pin.stop.탈것), stopWhere(target.pin), ...stopExtra(target.pin)].filter(Boolean).join(' · ');
    else if (!est) sub = `${target.place ? target.place.ko.replace(/ \(.*\)$/, '') : '장소 모름'} · 부스 ${target.code}`;
    else if (est.arrived) sub = target.code ? `도착했어요 · 부스 ${target.code}를 찾아요` : '도착했어요';
    else if (!est.sameCampus) sub = `${fmtDistance(est.meters)} · 다른 캠퍼스 · 걸어서 약 ${est.minutes}분 또는 셔틀`;
    else sub = `${fmtDistance(est.meters)} · 걸어서 ${est.minutes}분 · ${est.word}${est.coarse ? ' (대략)' : ' (짐작)'}`;
    // 땅속 루프를 타고 가는 걸음: 걷는 시간만 보면 걸어가라는 말로 읽힌다. 루프가 걸리는 시간은 자료에 없어 적지 않는다. 가는 건물에 들어섰으면 말하지 않는다.
    const loop = target.pin && rideOf(target.pin.stop.탈것) === 'under' && !est?.arrived && !(at && wayNet && target.place && wayNet.floorsOf.get(target.place.k)?.some((id) => wayNet.surfaces.get(id).group === wayNet.surfaces.get(wayNet.groundAt(at))?.group));
    if (loop && est) sub = `루프를 타요. 걸으면 ${est.minutes}분 · ${fmtDistance(est.meters)}${est.sameCampus ? ` · ${est.word}` : ''}`;
    // 길 안내인데 남은 길에 그을 줄이 없다: 곧은 거리나 「도착」을 말하면 아는 길로 읽힌다
    const blind = kind === 'nav' && !!wayNet && !est?.arrived && (!nav.way || noLine(nav.way, nav.gone));
    if (blind && est) sub = loop ? '루프를 타요' : ''; // 곧은 거리 · 분 · 방향을 지운다(루프를 탄다는 말은 남긴다). 까닭은 아래 굵은 한 줄(step)이 말한다
    if (kind === 'next' && stepLost) sub = `길을 몰라요. 안내판을 봐요${sub ? ` · ${sub}` : ''}`; // 줄이 없는 까닭을 말없이 비워 두지 않는다. 좁은 폰에서 줄 끝이 잘리니 앞에 둔다
    if (target.pin?.stop.때) sub = [target.pin.stop.때, sub].filter(Boolean).join(' · ');
    // 바로 다음에 할 걸음 하나: 「120m 앞에서 왼쪽으로」. 내 자리를 모르면 떠나는 곳부터의 첫 걸음.
    const ahead = kind === 'nav' && !est?.arrived ? (nav.steps || []).find((x) => !['go', 'rough'].includes(x.k) && x.s > nav.gone + 4) : null;
    // 끝이 모르는 사이면 「…m 앞 · 도착」이라고 하지 않는다
    const step = blind ? '길을 몰라요. 안내판을 봐요' : !ahead ? '' : ahead.k === 'end' && nav.way.legs.at(-1).kind === 'gap' ? '길을 몰라요. 안내판을 봐요' : nav.kind === 'me' ? `${fmtDistance(ahead.s - nav.gone)} 앞 · ${ahead.text}` : `${nav.prev ? '앞 곳' : '입구'}에서 약 ${fmtDistance(nav.way.meters)} · ${loop ? '루프를 타요. 걸으면' : '걸어서'} ${minutesOf(nav.way.meters, nav.way.floors)}분`;
    const guess = kind === 'nav' && !est?.arrived ? floorGuess() : '';
    // 앞에 받은 자리로 잰 거리다. 이제 따라가지 않는다는 말이 먼저다
    const lead = est && kind === 'nav' ? { [ASK_GPS]: ASK_GPS, [OFF_GPS]: '위치를 껐어요', [NO_GPS]: '위치를 못 써요' }[gpsNote] : '';
    if (lead) sub = `${lead} · ${sub}`;
    const then = kind === 'nav' ? afterNav() : null;
    const key = [kind, target.id, sub, step, guess, then?.id].join('|');
    if (key === navKey && !navbar.hidden) return;
    navKey = key;
    // 판 안에 다음에 누를 것(2026-11-24, 편의성 점검 6절 2 · 4번). 검정 단추는 판에 하나다.
    //   내 자리를 모를 때(위치를 못 쓰거나 아직 못 받았을 때): "가까운 부스 번호" 칸 + 맞추기
    //   다른 캠퍼스: "구글맵으로 가기" + 글자 단추 "셔틀 보기"
    const needBooth = kind === 'nav' && !est && !outside;
    const far = kind === 'nav' && !!est && !est.arrived && !est.sameCampus;
    const farRoute = kind === 'nav' && (outside || far) ? (target.pin ? stopMaps(target.pin) : target.place ? mapsLink(places, target.place, 'directions') : null) : null;
    navHead.replaceChildren(el('b', { text: kind === 'nav' ? `→ ${target.name}` : `다음 갈 곳 · ${target.name}` }), subLine(sub), ...(step ? [el('span', { class: 'nav-step', text: step })] : []), ...(guess ? [el('span', { class: 'nav-floor', text: guess })] : []));
    navForm.hidden = !needBooth;
    // 같은 칸을 두 곳에 두지 않는다: 판에 칸이 있는 동안 아래 "내 위치" 묶음의 칸은 숨긴다. 판의 구글맵도 아래 묶음의 것과 겹치지 않게 한다(drawMe).
    boothForm.hidden = needBooth;
    navMaps = farRoute ? target.id : null;
    navActs.className = far ? 'nav-actions far' : 'nav-actions';
    navActs.replaceChildren(...[
      kind === 'next' ? el('button', { class: 'btn', type: 'button', text: '길 안내', onclick: () => startNavTo(target) }) : null,
      kind === 'nav' && outside ? el('button', { class: 'btn ghost', type: 'button', text: '다시 잡기', onclick: () => findMe() }) : null,
      farRoute ? out(farRoute, far ? '구글맵으로 가기' : '구글맵', 'btn') : null,
      kind === 'nav' && est?.arrived ? el('button', { class: 'btn', type: 'button', text: '다녀왔어요', onclick: () => { if (!beenTo(target)) { saveFail(navActs); return; } afterInterests(); } }) : null,
      then ? el('button', { class: 'btn ghost', type: 'button', text: '다음', 'aria-label': `다음 곳으로: ${then.name}`, onclick: () => startNavTo({ ...targetOf(then), prev: target }) }) : null,
      kind === 'nav' ? el('button', { class: 'btn ghost', type: 'button', text: '끝내기', onclick: endNav }) : null].filter(Boolean));
    navbar.dataset.kind = kind;
    navbar.hidden = false;
    menuTitle.hidden = true;
    viewTitle.hidden = false;
    // 머리 줄의 높이가 바뀌었으면 판의 한 줄 높이를 다시 잰다. 같은 곳을 두고 글이 한 줄 늘거나 줄었다고 지도를 옮기지는 않는다(사람이 누르지 않은 이동): 안내하는 동안에도, 걷는 동안 「다음 갈 곳」의 글이 바뀔 때도.
    const still = holdStill;
    if (navShown === `${kind}:${target.id}`) holdStill = true;
    navShown = `${kind}:${target.id}`;
    sheet.refit(); coverCache = null;
    recenter(0);
    holdStill = still;
  }

  // ---- 색 칠하기 (지도 아래 묶음)
  const swatches = (list) => list.map((l) => el('span', { class: 'swatch' }, el('i', { style: `background:${l.color}` }), l.ko));
  function paintLegend() {
    paintKey();
  }
  const colorButtons = MODES.map((m) => el('button', { class: 'seg', type: 'button', text: m.ko, 'aria-pressed': m.k === colorMode ? 'true' : 'false', onclick: async (ev) => {
    colorMode = m.k;
    save('mapColor.v2', colorMode);
    if (m.k === 'group') await needTable();
    colorOf = null;
    for (const b of colorButtons) b.setAttribute('aria-pressed', b === ev.currentTarget ? 'true' : 'false');
    paintLegend();
    drawBooths();
    sync3d();
    // 점은 가까이 봐야 찍힌다. 멀리 보고 있으면 알려 준다.
    if (!in3d() && widthOf(view) > BOOTH_BOXES) whereNote.textContent = '부스 칸은 지도를 가까이 봐야 보여요. 홀을 누르거나 홀 바로 가기를 눌러요.';
  } }));
  paintLegend();
  needTable().then(() => { if (colorMode === 'group' && table) { colorOf = null; paintLegend(); drawBooths(); three?.redraw(); } });

  // ---- 갈 곳 탭에서 온 날: 그 날의 번호만 진하게 보이고, 위에 한 줄로 알린다("1/6 갈 곳 5곳만 보는 중 · 모두 보기").
  const daybar = el('div', { class: 'daybar', hidden: true });
  // 사람 칩(R92): 고른 날의 동선에 「누구」가 적혀 있으면 날 줄 아래에 선다. 한 사람을 고르면 그 사람과 모두의 정류장만 진하다.
  // 한 사람을 골라 둔 폰은 날을 안 골라도 선다: 번호가 왜 옅은지 보이고 그 자리에서 풀 수 있다. 이 화면에서 「모두」로 풀어도 줄은 그대로 있다(누른 단추가 사라지지 않게).
  let whoOpen = false;
  const whobar = el('div', { class: 'whobar', hidden: true, role: 'group', 'aria-label': '누구의 동선을 볼지' });
  function pickWho(id) {
    who = id;
    setStopsWho(id);
    paintDayBar(); drawPins(); drawBooths(); relayout(); drawMe(); paintStops();
  }
  function paintWho() {
    if (who) whoOpen = true;
    const all = getStopsPeople();
    const used = peopleIn(dayFocus != null ? mapStops().filter((d) => info && dayKeyOf(info, d.날) === dayFocus) : whoOpen ? mapStops() : [], all);
    const people = used.length ? all.filter((x) => used.includes(x) || x.id === who) : used; // 고른 사람은 그 날 맡은 곳이 없어도 선다(눌린 칩이 늘 하나)
    whobar.hidden = !people.length;
    whobar.replaceChildren(...(people.length ? [{ id: '', 이름: '모두' }, ...people] : []).map((x) => el('button', { class: 'chip-go chip-who', type: 'button', text: x.이름, 'data-who': x.id, 'aria-pressed': x.id === who ? 'true' : 'false', onclick: () => pickWho(x.id) })));
  }
  function paintDayBar() {
    const was = whobar.hidden;
    paintWho();
    if (dayFocus == null) { if (!daybar.hidden || was !== whobar.hidden) { daybar.hidden = true; measure(); } return; }
    const n = stopList.filter((p) => p.day === dayFocus && !placed(p) && mine(p)).length + pins.filter((p) => p.day === dayFocus && mine(p)).length;
    const route = stopKeys().includes(dayFocus);
    const ko = dayFocus ? `${((info ? dayByKey(info, dayFocus)?.ko : '') || '').split(' ')[0]} 갈 곳` : '날짜 없는 곳';
    daybar.replaceChildren(
      el('span', { class: 'daybar-text', text: `${ko} ${n}곳만 보는 중` }),
      ...(route ? [el('button', { class: 'pick', type: 'button', text: '차례', 'aria-label': '차례 보기', onclick: () => { if (sheet.kind() !== 'menu') sheet.close(); sheet.setState('half'); } })] : []),
      el('button', { class: 'pick', type: 'button', text: '모두 보기', onclick: () => { dayFocus = null; focusToday = false; everyDay = true; const ours = oursOn && !stopsMine; if (ours) { oursOn = false; readPins(); } paintDayBar(); drawPins(); drawMe(); paintStops(); if (ours) rebuildChips(); else paintChips(); } }));
    daybar.hidden = false;
    measure();
  }
  // ---- 폰에 넣은 정식 배치도: 층 고르기 · 장소 표시 · 가까운 곳. 안 넣은 폰에서는 F가 null이라 아무것도 하지 않는다.
  let nearFrom = null;     // 「여기서 가까운 화장실」로 온 자리
  const spotById = (id) => rides.find((r) => r.id === id) || plan?.floors.get(id.split(':')[0])?.spots.find((v) => v.id === id) || null;
  const floorTag = (p) => (p.lost ? ' · 자리 모름' : F && p.floor && !F.on(p.floor) ? ` · ${plan.floors.get(p.floor).ko}` : '');
  const nowCam = () => (in3d() ? three?.getCam() : camOf(view));
  function afterFloor() {
    panel.paint();
    drawn = null;
    planned.drawGround(widthOf(view), seenBox());
    drawPins();
    drawBooths();
    relayout();
    drawMe();
    three?.setFloors();
    if (in3d()) loadVisible3d(); else loadVisible();
    keyLater();
    paintRough?.();
  }
  // 그 부스 · 그 홀이 있는 층을 켠다(사람이 그곳을 고른 때만 부른다).
  const showFloorOf = (key) => { const id = F && spots.get(key)?.floor; if (id && F.showFloor(id)) afterFloor(); };
  // 홀을 골라 날아가기 전에 위의 층 줄을 먼저 세운다: 홀이 그 줄에 가리지 않고 보이는 자리의 가운데에 온다.
  const showPlaceFloor = (k) => {
    if (!F || !plan.places.has(k)) return;
    const turned = F.showPlace(k);
    const b = plan.floors.get(plan.places.get(k).find((id) => F.on(id))).b;
    if (panel.focus(b)) measure();
    if (turned) afterFloor();
  };
  // 그 날의 동선을 고르면 건물마다 그 날 먼저 갈 곳의 층을 켠다.
  function showDayFloors(day) {
    if (!F) return;
    let turned = false;
    const done = new Set();
    for (const p of pins.filter((q) => q.day === day && q.floor && !q.seen && mine(q))) { const f = plan.floors.get(p.floor); if (done.has(f.b)) continue; done.add(f.b); turned = F.showFloor(p.floor) || turned; }
    if (turned) afterFloor();
  }
  // 3D에서 층을 위아래로 벌려 보는 건물(층 줄이 말하는 그 건물). 2D이거나 벌리지 않았으면 null.
  const stackedNow = () => (F?.stack() && in3d() ? panel?.cur || null : null);
  // 벌린 층이 다 들어오게 본다(벌리지 않았으면 그대로). 거의 위에서 보고 있었으면 기울인다
  const fitStack = () => { const box = stackedNow() && three?.stackBox(); if (box) { const c = three.getCam(); if (c.tilt < 0.6) three.setCam({ ...c, tilt: three.tiltHome }); three.look(box, inset3d()); planFocus(); } };
  // 「층 벌려 보기」: 3D에서만 된다. 2D에서 누르면 3D로 바꾸고 벌린다. 켜면 그 건물의 층이 다 보이게 맞춘다.
  async function turnStack() {
    const yes = !stackedNow();
    F.setStack(yes);
    if (yes && !in3d()) { await mode(true); if (!in3d()) { F.setStack(false); panel.paint(); return; } }
    panel.paint();
    if (yes) { sheet.close(); measure(); fitStack(); }
    drawPins();
    three?.setFloors();
    keyLater();
  }
  const panel = pv ? pv.planPanel({ plan, state: F, hooks: {
    stacked: () => !!F.stack() && in3d(),
    onStack: () => turnStack(),
    onFloor: () => { pressed += 1; afterFloor(); if (sheet.node.querySelector('.plan-near') && panel.only) panel.openNear(panel.only); },
    onOnly: () => { nearFrom = null; relayout(); three?.redraw(); },
    openCard: (card) => { sheet.open(card, 'half'); },
    closeCard: () => { sheet.close(); },
    extra: (b) => { const box = plan.buildingOf.get(b).box; return rides.filter((r) => Math.hypot(Math.max(box[0] - r.x, 0, r.x - box[2]), Math.max(box[1] - r.z, 0, r.z - box[3])) < 160); },
    // 어디서부터 가까운가: 짚은 곳 → 내 자리(그 건물 안팎) → 고른 부스 → 화면 가운데
    from: (b) => {
      if (nearFrom) return nearFrom;
      const box = pad(plan.buildingOf.get(b).box, 60), has = (x, z) => x > box[0] && x < box[2] && z > box[1] && z < box[3];
      const mine = myPoint(getWhereNow());
      if (mine && has(...mine)) return { at: mine, ko: '내 자리' };
      const c = chosenBooth && spots.get(chosenBooth);
      if (c && has(c.x, c.z)) return { at: [c.x, c.z], ko: '고른 부스' };
      const cam = nowCam();
      return { at: cam ? [cam.x, cam.z] : null, ko: '화면 가운데' };
    },
    goSpot: (spot) => openSpot(spot.id),
  } }) : null;
  function openSpot(id) {
    const spot = spotById(id);
    if (!spot) return;
    chosenSpot = id;
    if (spot.floor && F.showFloor(spot.floor)) afterFloor();
    if (spot.kind) sheet.open(rideCard(spot), 'half');
    else sheet.open(pv.spotCard(plan, spot, {
      go: (b, lv, from) => { if (F.set(b, lv)) afterFloor(); flyNear(from.x, from.z); },
      near: (g, at) => { panel.pick(g); nearFrom = { at, ko: '이 표시' }; panel.openNear(g); },
    }), 'half');
    flyNear(spot.x, spot.z);
    relayout();
    three?.redraw();
  }
  // 역의 카드(모든 폰): 타는 곳의 높이와 다니는 길의 갈래를 글자로 말한다. 높이의 출처와 읽은 날을 같이 보인다.
  function rideCard(s) {
    const rail = s.kind === 'rail';
    const [, mm, dd] = (places.rides?.read || '').split('-');
    const g = places.geoRef, maps = g ? places.mapsUrls.directions.replace('{query}', encodeURIComponent([(g.lat - s.z / g.mz).toFixed(5), (g.lng + s.x / g.mx).toFixed(5)].join(','))) : null;
    return el('div', { class: 'card ride-card', 'data-board': s.board || '' },
      el('div', { class: 'card-head' }, el('h2', { text: s.text }),
        el('p', { class: 'card-where', text: s.under }),
        el('p', { class: 'card-tags' }, el('span', { class: 'tag', text: rail ? '길은 고가' : '길은 지하' }))),
      s.how ? el('p', { class: 'note', text: s.how }) : null,
      el('p', { class: 'note', text: rail ? '모노레일은 기둥 위의 길로 다녀요.' : '루프는 땅속 굴로 다니는 차요. 지상역에서 타도 굴로 들어가요.' }),
      maps ? el('div', { class: 'actions' }, out(maps, '구글맵 길찾기', 'btn ghost')) : null,
      el('p', { class: 'note', text: s.src.length ? `높이의 출처 (${Number(mm)}/${Number(dd)}에 읽음)` : '높이의 출처를 찾지 못했어요.' }),
      s.src.length ? el('div', { class: 'row-actions' }, s.src.map((u) => out(u, /openstreetmap/.test(u) ? '오픈스트리트맵' : new URL(u).hostname.replace(/^www\./, '')))) : null);
  }
  const flyNear = (x, z) => { if (in3d()) goBox([x - 70, z - 70, x + 70, z + 70]); else flyTo(x, z, 130); };
  // 2D의 표시를 놓는다(글자를 놓기 바로 앞). 돌려주는 것: 글자를 놓지 않을 칸들.
  function layMarks(W, H, unit, taken) {
    const w = widthOf(view);
    const at = (x, z) => { const [X, Z] = R(x, z); return [(X - view[0]) / unit, (Z - view[1]) / unit]; };
    const size = LABEL / MIN_FONT;
    const v = seenBox();
    const inBox = (s) => s.x > v[0] && s.x < v[2] && s.z > v[1] && s.z < v[3];
    planMarks = placeMarks(F && w < pv.PLAN_W ? pv.spotsFor(plan, F, { w, box: v, only: panel.only, extra: rides }) : rides.filter(inBox), at, { scale: size, blocked: taken, say: (s) => (s.kind ? `${s.text}, ${s.under}` : pv.sayOf(plan, s)) });
    signs.draw(planMarks, { toWorld: (x, y) => Ri(view[0] + x * unit, view[1] + y * unit), chosen: chosenSpot, scale: size });
    signs.size(unit, rot ? ` rotate(${(-rot * 180 / Math.PI).toFixed(2)})` : '');
    mapx.dataset.marks = String(planMarks.length);
    return planMarks.map((m) => [m.sx - m.w / 2, m.sy - m.h / 2, m.sx + m.w / 2, m.sy + m.h / 2]);
  }
  // 표시 옆의 글(「2층으로」)과 이름표 · 방 번호. 회사 이름은 여기에 없다(R86).
  function planLabels(w, at, near) {
    const out = [];
    for (const m of planMarks) { const text = pv.markLabel(plan, m, w); if (text && (!m.spots[0].kind || m.ids.includes(chosenSpot))) out.push({ id: `k:${m.ids[0]}`, x: m.sx, y: m.sy, text, size: LABEL, prio: m.ids.includes(chosenSpot) ? 97 : m.fam === 'wc' ? 43 : 44, anchor: 'start', dx: m.w / 2 + 7, flip: true, around: m.h / 2 + LABEL * 0.65 + 6 }); }
    for (const f of F.visible()) {
      for (const t of f.tags) {
        if (t.k === 'room' ? w > 260 : t.k === 'spot' && w > 520) continue;
        if (near(t.x, t.z, 0)) { const [x, y] = at(t.x, t.z); out.push({ id: `g:${f.id}:${t.text}:${t.x | 0}`, x, y, text: t.text, alts: pv.tagAlts(t.text), size: LABEL, prio: t.k === 'zone' ? 26 : 31, anchor: 'middle' }); }
      }
      if (w > 260) continue;
      for (const b of f.booths) if (!/^\d/.test(b.code) && near(b.x, b.z, 0)) { const [x, y] = at(b.x, b.z); out.push({ id: `h:${f.id}:${b.code}`, x, y, text: b.code, alts: [b.code.replace(/^\D+ /, '')], size: LABEL, prio: 22, anchor: 'middle' }); }
    }
    return out;
  }
  // 위의 층 줄: 보이는 자리의 가운데에 있는 건물의 것. 배치도를 그리는 거리(PLAN_W)에서만 보인다: 하루 동선처럼 넓게 볼 때 엉뚱한 건물의 층을 말하지 않게. 줄이 생기거나 사라져도 지도는 화면에서 그 자리다(사람이 누르지 않은 움직임을 만들지 않는다).
  const planAt = (c) => {
    if (panel.cur && F.stack() && in3d() && boardSize().width / c.k < pv.PLAN_W && three?.onStack()) return panel.cur; // 벌린 위층을 보는 동안에는 그 건물 그대로다
    // 배치도의 층이 앱이 아는 건물 자리와 떨어져 있으면(아리아) 보고 있는 장소로 찾는다.
    const inPlace = () => { const p = L.list.find((q) => plan.places.has(q.k) && pv.inRing(c.x, c.z, q.world)); return p ? plan.floors.get(plan.places.get(p.k)[0]).b : null; };
    return boardSize().width / c.k < pv.PLAN_W ? pv.buildingAt(plan, F, c.x, c.z) || inPlace() : null;
  };
  function planFocus() {
    const c = panel && mapx.isConnected ? nowCam() : null;
    if (c && panel.focus(planAt(c))) restack();
  }
  // 위의 줄이 생기거나 사라졌다: 지도는 화면에서 그 자리에 두고 보이는 자리만 새로 잡는다
  function restack() {
    holdStill = true;
    try { measure(); recenter(0); } finally { holdStill = false; }
  }

  // ---- 조립
  const keyIcon = (kind) => { const g = glyph(kind); return svg('svg', { class: 'key-icon', viewBox: '-7 -6 14 12', width: 14, height: 12, 'aria-hidden': 'true' }, g); };
  const osmDay = () => { const d = (places.sources || []).find((x) => /openstreetmap/.test(x.url))?.edition || ''; const [, m, dd] = d.split('-'); return m ? `${Number(m)}/${Number(dd)}` : '날짜 모름'; };
  // 홀 · 부스 단계에서만 보이는 한 줄: 부스 칸은 대략이다(정식 배치도가 열린 장소만 있으면 안 보인다).
  // 처음 한 번은 위에 긴 글로, 한 번 본 뒤로는 지도 아래 왼쪽 출처 옆에 짧게("부스 자리는 대략") 남는다. 짐작은 늘 짐작이라고 보인다.
  const ROUGH_LONG = planLate() ? '넣어 둔 배치도를 읽지 못했어요 · 지도를 다시 열면 또 읽어요' : '부스 자리는 대략 · 정식 배치도가 열리면 바뀌어요';
  const PLAN_LINE = `정식 배치도 · 받은 날 ${planDay}`;
  let roughSeen = !!plan || (!planLate() && !!load('mapRough.v1', 0));
  const rough = places.places.some((p) => p.boothSpots === 'guess') ? el('p', { class: 'map-rough', text: roughSeen ? '부스 자리는 대략' : ROUGH_LONG }) : null;
  let roughTimer = 0;
  // 긴 글이 보이기 시작하고 6초 뒤 짧은 글로 바꾼다(그 뒤로는 다시 길게 뜨지 않는다).
  const roughOnce = () => {
    if (roughSeen || roughTimer || !rough || rough.hidden || mapx.dataset.level === 'campus') return;
    roughTimer = setTimeout(() => { roughSeen = true; save('mapRough.v1', 1); rough.textContent = '부스 자리는 대략'; credit.before(rough); measure(); }, 6000);
  };
  // 지금 보는 홀(2D는 가운데가 보는 칸 안에 든 홀, 3D는 지붕을 벗긴 홀)이 모두 정식 자리면 숨긴다.
  paintRough = () => {
    if (!rough) return;
    const cov = cover(), perPx = widthOf(view) / Math.max(1, cov.width); // 위 찾기 칸에 가려진 홀(웨스트 홀을 볼 때의 퐁텐블로)은 보는 홀로 세지 않는다
    const seen = in3d()
      ? String(three?.node.dataset.open || '').split(',').filter((k) => boothHalls.has(k))
      : L.list.filter((p) => { if (p.kind !== 'hall' || !boothHalls.has(p.k)) return false; const [X, Z] = R(p.center[0], p.center[1]); return X > view[0] + cov.left * perPx && X < view[2] && Z > view[1] + cov.top * perPx && Z < view[3]; }).map((p) => p.k);
    const real = seen.length > 0 && seen.every((k) => realHalls.has(k));
    const line = real && plan ? PLAN_LINE : '부스 자리는 대략';
    if (plan && rough.textContent !== line) rough.textContent = line;
    const hide = real && !plan;
    if (rough.hidden !== hide) { rough.hidden = hide; if (rough.parentElement === topBar) requestAnimationFrame(() => { if (mapx.isConnected) measure(); }); }
    roughOnce();
  };
  if (dayFocus == null) paintWho(); // 사람을 골라 둔 폰: 처음부터 칩이 선다(날을 골라 왔으면 그 날을 열 때 선다)
  topBar = el('div', { class: 'mapx-top' }, finder.node, chips, panel?.node, daybar, whobar, roughSeen ? null : rough);
  // 처음 한 번만: 숨은 손짓을 알려 준다. 지도를 한 번 만지거나 8초가 지나면 사라지고 다시 뜨지 않는다.
  const hint = load('mapHint.v1', 0) ? null : el('p', { class: 'map-hint', role: 'status', text: '두 손가락으로 돌려요 · 3D는 기울여요' });
  const hintDone = () => { if (!hint?.isConnected) return; hint.remove(); save('mapHint.v1', 1); };
  if (hint) { setTimeout(hintDone, 8000); frame.addEventListener('pointerdown', () => setTimeout(hintDone, 1200), { once: true }); }
  // 판의 바탕: 머리 줄은 "다음 갈 곳 · 길 안내"(없으면 "지도 보기" 한 줄), 속은 지도 보기 → 내 위치.
  const menuTitle = el('h2', { class: 'sheet-title', text: '지도 보기' });
  const viewTitle = el('h2', { text: '지도 보기', hidden: true });
  // 오른쪽 아래 엄지 자리에는 셋까지: 나침반 · 내 위치 · 2D/3D. 크게 · 작게는 손가락 폰에서는 "지도 보기" 안에, 마우스를 쓰는 화면에서는 이 줄에 둔다(화면마다 한 곳).
  const finePointer = (() => { try { return matchMedia('(hover: hover) and (pointer: fine)').matches; } catch { return false; } })();
  const zoomRow = el('div', { class: 'zoom-row', role: 'group', 'aria-label': '지도 크기' }, el('span', { class: 'label', 'aria-hidden': 'true', text: '지도 크기' }), plus, minus);
  const ctls = el('div', { class: 'ctls' }, finePointer ? [plus, minus] : null, compass, locate, solid);
  if (roughSeen && rough) credit.before(rough);
  mapx.append(el('h1', { class: 'sr-only', text: '지도' }), frame,
    topBar,
    foot,
    ...(hint ? [hint] : []),
    ctls,
    sheet.node);
  riders.push(foot, hint, ctls);
  // 지도 칸의 크기는 CSS가 정한다(화면 끝 ~ 탭 줄). 여기서는 가려지는 곳만 다시 잰다: 머리 줄(노치 · 인터넷 없음 줄)의 높이, 찾기 칸 · 홀 칩의 아래 끝.
  const measure = () => {
    const bar = document.querySelector('.bar');
    // 먼저 재고, 그다음에 쓴다.
    const barH = bar ? Math.round(bar.getBoundingClientRect().height) : 0;
    sizeCache = null;
    coverCache = null;
    sideNow = sideLayout();
    mapx.style.setProperty('--bar-h', `${barH}px`);
    TOP = topBar.offsetTop + topBar.offsetHeight + 6;
    mapH = mapx.clientHeight;
    mapx.dispatchEvent(new Event('resize-sheet'));
    coverCache = null;
  };
  sheet.setMenu([navbar, menuTitle], [
    wayPart,
    stopsPart,
    el('section', { class: 'sheet-part' },
      viewTitle,
      el('div', { class: 'segs', role: 'group', 'aria-label': '부스 점 칠하기' }, colorButtons),
      finePointer ? null : zoomRow,
      // 층 지도(#/floormap): 폰에 넣은 지도 묶음으로 층을 벌려 본다. 안 넣은 폰에서는 넣는 곳이 열린다.
      el('a', { class: 'btn ghost floormap-link', href: '#/floormap', text: '층 지도' }),
      // 표시의 뜻과 자료의 출처: 날마다 볼 글이 아니라서 접어 둔다. 출처와 받은 날짜는 여기 다 있다.
      el('details', { class: 'more map-about' }, el('summary', { text: '표시 뜻과 자료 출처' }),
        // 다니는 길의 세 꼴(지하 · 땅 위 · 고가): 지도의 줄과 같은 꼴로 그린 본보기
        el('p', { class: 'note way-key' }, ['under', 'ground', 'high'].map((k) => el('span', { class: 'swatch', 'data-way': k }, waySample(svg, k, T), `${WAYS[k].ko} (${WAYS[k].who})`))),
        el('p', { class: 'note' }, tie(plan ? `부스 · 벽 · 화장실 자리: 이 폰에 넣은 정식 배치도 · 받은 날 ${planDay} (${plan.credit}). 붉은 테두리는 명함 넣는 부스.` : `부스 자리는 짐작이에요 (${places.edition}판, 정식 배치도 전). 붉은 테두리는 명함 넣는 부스.`)),
        el('p', { class: 'note', text: `건물 · 길 모양: © OpenStreetMap 기여자 (ODbL, ${osmDay()} 받음). 홀 이름 · 번호는 CES 공식 지도를 우리 말로.` }),
        ind.rooms?.length && !plan ? el('p', { class: 'note indoor-key' },
          el('span', { class: 'swatch' }, keyIcon('steps'), '에스컬레이터'), el('span', { class: 'swatch' }, keyIcon('lift'), '승강기'), el('span', { class: 'swatch' }, keyIcon('door'), '출입구'),
          el('span', {}, tie(` · 회의실 방과 이 표시의 자리는 대략이에요 (CES 공식 지도 ${ind.edition}판에서 읽음. 퐁텐블로 · 윈 · 앙코르는 호텔 배치도와 오픈스트리트맵).`))) : null)),
    mePanel]);
  page.append(mapx);
  // 지도 칸은 밀리지 않는다: 판 속(아직 안 보이는 곳)의 단추에 초점이 가도 브라우저가 지도 칸을 굴려 올리지 못하게 한다(overflow: clip을 모르는 브라우저를 위해).
  mapx.addEventListener('scroll', () => { if (mapx.scrollTop || mapx.scrollLeft) mapx.scrollTo(0, 0); });
  // 자판으로도 움직인다(두 손가락을 못 쓰는 사람 · 자판): 화살표 = 옮기기, + · − = 크게 · 작게, 0 = 북쪽을 위로.
  frame.addEventListener('keydown', (ev) => {
    if (ev.target.closest?.('input, textarea, select') || ev.altKey || ev.ctrlKey || ev.metaKey) return;
    const step = { ArrowLeft: [-90, 0], ArrowRight: [90, 0], ArrowUp: [0, -90], ArrowDown: [0, 90] }[ev.key];
    if (step) {
      ev.preventDefault();
      if (in3d() && three) { const p = groundAt(three.getCam(), three.anchor(), three.anchor()[0] + step[0], three.anchor()[1] + step[1]); three.to({ x: p[0], z: p[1] }, 180); }
      else { const a = anchor2d(); const p = groundAt(camOf(view), a, a[0] + step[0], a[1] + step[1]); feel.animateTo({ x: p[0], z: p[1] }, 180); }
    } else if (ev.key === '+' || ev.key === '=') { ev.preventDefault(); zoomBy(0.5); } else if (ev.key === '-' || ev.key === '_') { ev.preventDefault(); zoomBy(2); } else if (ev.key === '0') { ev.preventDefault(); north(300); }
  });

  board.addEventListener('pointerdown', () => { navFollow = false; }, true);
  // 지도 위에 얹힌 것(아래 카드 · 찾기 칸 · 단추)의 자리에서 시작한 입력은 받지 않는다. 그 자리에 보이는 것이 지도일 때만 받는다.
  const onMap = (ev) => { const top = document.elementFromPoint(ev.clientX, ev.clientY); return !top || board.contains(top); };
  feel = attachFeel(board, {
    get: () => camOf(view),
    set: (c) => { view = viewOf(c); },
    anchor: anchor2d,
    limits: feelLimits,
    draw,
    onSettle: settle,
    onTap: tapAt,
    accept: onMap,
  });
  // 북쪽을 위로(보던 곳은 그대로).
  const north = (ms = 0) => { if (in3d()) { three?.north(ms); return; } if (!rot) return; if (ms) feel.animateTo({ rot: 0 }, ms); else { const c = camOf(view); view = viewOf({ ...c, rot: 0 }); draw(); settle(); } };
  const onResize = () => { if (!mapx.isConnected) { window.removeEventListener('resize', onResize); barWatch?.disconnect(); return; } measure(); recenter(0); if (in3d()) three?.frame(inset3d()); settle(); };
  window.addEventListener('resize', onResize);
  // 머리 줄(인터넷 없음 줄이 드나든다)의 높이가 바뀌면 찾기 칸 자리를 다시 잰다.
  const barWatch = typeof ResizeObserver === 'function' && document.querySelector('.bar') ? new ResizeObserver(() => onResize()) : null;
  barWatch?.observe(document.querySelector('.bar'));

  // 화면에 붙은 뒤에야 크기를 알 수 있다.
  requestAnimationFrame(() => {
    shown = true;
    measure();
    sheet.setState('closed', { quiet: true });
    paintNav();
    view = viewOf(fitCam(all));
    { const c = cover(); seenAt = [c.ax, c.ay]; }
    draw();
    settle();
    // 3D로 열 폰이면 2D 그림을 보이지 않게 둔 채 3D를 불러 바꾼다(2D가 잠깐 비쳤다 바뀌지 않게). 못 열면 2D가 그대로 보인다.
    if (startIn3d()) { board.style.visibility = 'hidden'; mode(true, { first: true }); } else mapx.dataset.mode = '2d';
    // 관심 회사가 있으면 번호 점을 그리려고 전체 자료를 첫 그림 뒤에 받는다. 브라우저가 빈 틈을 알려 주지 않아도 기한(idleDo)이 되면 받는다.
    if (getInterests().length || mapStops().length) idleDo(() => { if (!gone()) ensureFull().catch(() => {}); });
    // 다른 화면의 "지도" 단추로 왔으면 그 회사로 간다.
    if (rest[0] === 'at' && rest[1]) ensureFull().then(() => { const row = rows.get(rest[1]); const want = rest[2] ? decodeURIComponent(rest[2]) : null; openCompany(row, row && want && row[7].some((b) => boothKey(b) === want) ? want : undefined); }).catch(() => {});
    if (dayFocus != null) infoReady.then(() => (stopKeys().includes(dayFocus) ? openDay(dayFocus, rest[2]) : ensureFull().then(async () => { info ||= await getInfo().catch(() => null); const list = pins.filter((p) => p.day === dayFocus); paintDayBar(); drawPins(); if (list.length) goBox(pad(bbox(list.map((p) => [p.x, p.z])), 110)); }))).catch(() => {});
    if (rest[0] === 'go' && rest[1]) ensureFull().then(() => { const row = rows.get(rest[1]); const b = row?.[7]?.[0]; if (row && b) startNav(row, boothKey(b), { cold: navigator.userActivation?.hasBeenActive === false }); }).catch(() => {}); // cold: 아무것도 누르지 않고 주소로 바로 열었다
    else if (getNav()) ensureFull().catch(() => {}).then(resumeNav);
  });
  page.mapApi = {
    board, mapx, sheet, L, places, pad, bounds,
    get view() { return view; },
    get spots() { return spots; },
    get plan() { return plan; }, floors: F, get marks() { return planMarks; }, openSpot, panel,
    get rows() { return rows; },
    get boothEx() { return boothEx; },
    get level() { return levelOf(widthOf(view)); },
    fit: (box) => { feel.stop(); view = viewOf(fitCam(box)); draw(); settle(); },
    // 시험할 때 쓴다: 판의 바탕(지도 보기 · 내 위치)을 그 높이로 올린다 · 지금 보이는 자리.
    menu: (size = 'full') => { if (sheet.kind() !== 'menu') sheet.close(); sheet.setState(size); }, cover,
    north, camera: () => (in3d() && three ? three.getCam() : camOf(view)),
    goBox, flyTo, drawMe, openCompany, startNav, endNav, get nav() { return nav; }, pickPlace, ensureHall, ensureFull, relayout, settle,
  };
  return page;
}
