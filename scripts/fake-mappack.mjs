// 시험에 쓰는 지어낸 지도 묶음(web/mappack.js의 꼴). 진짜 배치도는 저작권 자료라 저장소에 없다: 네모 칸 몇 개로 세 층(1 · 2 · 4층)을 짓는다.
// 동선 층(stops)과 동선에 든 부스를 빼는 거름도 일부러 넣는다: 층 지도가 그것을 걷어 내는지 본다.

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { resum } from './sums.mjs';

// 묶음 없이 지은 dist를 「묶음을 싣고 지은 배포」처럼 준다(시험 서버의 net.swap에 넣는다): scripts/stamp.mjs가 그때 적는 것 둘
// — mappack.js의 HERE와 sw.js의 그 파일 지문 — 만 바꾼다. 묶음의 두 파일은 부르는 쪽이 놓는다.
export async function shipSwap(dist) {
  const js = (await readFile(join(dist, 'mappack.js'), 'utf8')).replace("const HERE = 'no'", "const HERE = 'yes'");
  const sw = resum(await readFile(join(dist, 'sw.js'), 'utf8'), { 'mappack.js': js });
  return async (path, body) => (path === '/mappack.js' ? Buffer.from(js) : path === '/sw.js' ? Buffer.from(sw) : body);
}

const C = [-115.15, 36.13];
const M = [1 / 89900, 1 / 110574]; // 1미터의 경도 · 위도
const box = (x, y, w, h) => [[[C[0] + x * M[0], C[1] + y * M[1]], [C[0] + (x + w) * M[0], C[1] + y * M[1]], [C[0] + (x + w) * M[0], C[1] + (y + h) * M[1]], [C[0] + x * M[0], C[1] + (y + h) * M[1]], [C[0] + x * M[0], C[1] + y * M[1]]]];
const feat = (props, coordinates) => ({ type: 'Feature', properties: props, geometry: { type: 'Polygon', coordinates } });
const fc = (features) => ({ type: 'FeatureCollection', features });

export const NAMES = { 1: ['Practice Alpha', 'Practice Beta', 'Practice Gamma', 'Practice Delta'], 2: ['Upstairs One', 'Upstairs Two'], 4: ['Top Floor Lab'] };

// ko를 켜면 한국어로 옮긴 것도 넣는다: 첫 회사의 이름 · 소개, 건물 이름, 옮긴 날(pack.ko). 다른 회사는 원래 이름뿐이다.
// many를 켜면 한 회사(Practice Delta)가 칸 셋을 쓴다: 1층에 둘(1003 · 1004), 2층에 하나(2002).
// edit(meta)를 주면 싸기 앞에서 머리를 고친다(속이 깨진 묶음을 만들 때).
// stay를 켜면 숙소와 오가는 길도 넣는다: 지어낸 숙소 하나, 거기서 타는 셔틀과 그 길, 걷는 길, 그리고 그리지 않을 공항 셔틀과 다른 호텔의 셔틀.
export function fakePack({ pack = { v: 1, got: '2026-12-01', listed: '2026-11-30', credit: '지어낸 배치도' }, ko = false, many = false, stay = false, edit = null } = {}) {
  const booths = (lv, names, first) => names.map((n, i) => feat({ id: String(first + i), booth: String(first + i), exhid: `x${lv}${i}`, exhname: n, objecttype: 'booth', featureLevel: String(lv) }, box(-60 + i * 30, -20 + (lv - 1) * 4, 22, 22)));
  const geo = {
    // 1층에는 빈 칸 둘도 둔다: 배정 전인 칸(1090)과, 더 일찍 받은 목록에 이름이 있던 칸(1091).
    b1: fc([...booths(1, NAMES[1], 1001), feat({ id: '1090', booth: '1090', exhid: '', exhname: '', objecttype: 'booth', featureLevel: '1' }, box(-60, 20, 22, 22)), feat({ id: '1091', booth: '1091', exhid: '', exhname: '', listed: 'Old List Co', objecttype: 'booth', featureLevel: '1' }, box(-30, 20, 22, 22))]), b2: fc(booths(2, NAMES[2], 2001)), b4: fc(booths(4, NAMES[4], 4001)),
    slabs: fc([feat({ featureLevel: '2' }, box(-80, -40, 160, 80)), feat({ featureLevel: '4' }, box(-70, -35, 120, 70))]),
    stops: fc([feat({ sid: 's1', base: 0, top: 13 }, box(-60, -20, 22, 22))]),
    // 장소 점 둘: 역 하나와 식사 자리 하나(층 지도는 식사 자리의 점을 그리지 않는다).
    ko: fc([{ type: 'Feature', properties: { layer: '2 모노레일·루프', name: '지어낸 역', description: '연습', color: '#555555' }, geometry: { type: 'Point', coordinates: [C[0] + 90 * M[0], C[1]] } },
      { type: 'Feature', properties: { layer: '4 식사', name: '지어낸 식당', description: '연습', color: '#2b8a3e' }, geometry: { type: 'Point', coordinates: [C[0] + 90 * M[0], C[1] + 30 * M[1]] } }]),
  };
  const ext = (id, source, lv, z) => ({ id, type: 'fill-extrusion', source, filter: ['!', ['in', ['get', 'id'], ['literal', [String(lv * 1000 + 1)]]]], paint: { 'fill-extrusion-color': '#8899aa', 'fill-extrusion-base': z, 'fill-extrusion-height': z + 4 } });
  const slab = (lv, z) => ({ id: `slab${lv}`, type: 'fill-extrusion', source: 'slabs', filter: ['==', ['get', 'featureLevel'], String(lv)], paint: { 'fill-extrusion-color': '#f4f1ec', 'fill-extrusion-base': z - 0.8, 'fill-extrusion-height': z, 'fill-extrusion-opacity': 0.55 } });
  const pieces = { 'g/Open Sans Bold/0-255': new Uint8Array(0) };
  const index = {};
  let at = 0;
  for (const [k, v] of Object.entries(pieces)) { index[k] = [at, v.length]; at += v.length; }
  const meta = {
    index, imgs: {}, geo, floor: { 1: 0, 2: 16, 4: 34 }, light: { anchor: 'viewport', color: '#ffffff', intensity: 0.35 },
    sources: Object.fromEntries(Object.keys(geo).map((k) => [k === 'b1' ? 'booths' : k, { type: 'geojson', data: `@${k}` }])),
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': '#f7f7f7' } },
      ext('x-b1', 'booths', 1, 0),
      { id: 'ko-lines', type: 'line', source: 'ko', filter: ['==', ['geometry-type'], 'LineString'], paint: { 'line-color': ['get', 'color'], 'line-width': 4 } },
      { id: 'ko-pts', type: 'circle', source: 'ko', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-color': ['get', 'color'], 'circle-radius': 6 } },
      { id: 'ko-lbl', type: 'symbol', source: 'ko', layout: { 'text-field': ['get', 'name'], 'text-font': ['Open Sans Bold'], 'text-size': 12 } },
      { id: 'stops-lo', type: 'fill-extrusion', source: 'stops', paint: { 'fill-extrusion-color': '#7048e8', 'fill-extrusion-height': ['get', 'top'] } },
      slab(2, 16), ext('x-b2', 'b2', 2, 16), slab(4, 34), ext('x-b4', 'b4', 4, 34),
    ],
    viewNames: ['Practice Hall, Level 1', 'Practice Hall, Level 2', 'Practice Tower, Level 4'], viewLevel: [1, 2, 4],
    search: [1, 2, 4].flatMap((lv, v) => NAMES[lv].map((n, i) => { const c = geo[`b${lv}`].features[i].geometry.coordinates[0]; return [n, String(lv * 1000 + 1 + i), v, (c[0][0] + c[2][0]) / 2, (c[0][1] + c[2][1]) / 2, `x${lv}${i}`]; })),
    exh: { x10: { name: NAMES[1][0], cats: ['Robotics', 'Made Up Field', 'Audio', 'Biotech'], desc: 'A made-up company that builds practice robots for tests. '.repeat(6).trim() }, x40: { name: NAMES[4][0] } }, plan: { people: { A: { name: '지어낸 사람' } }, days: [] },
    rises: [['esc', C[0] - 70 * M[0], C[1] - 30 * M[1], 1, 2, 0], ['lift', C[0] + 40 * M[0], C[1] + 20 * M[1], 2, 4, 1], ['esc', C[0], C[1], 2, 3, 0]],
  };
  if (pack) meta.pack = { ...pack, start: { center: C, zoom: 15.7 } };
  if (stay) {
    const at = (x, y) => [C[0] + x * M[0], C[1] + y * M[1]];
    const pt = (layer, name, description, x, y) => ({ type: 'Feature', properties: { layer, name, description, color: '#f08c00' }, geometry: { type: 'Point', coordinates: at(x, y) } });
    const line = (layer, name, description, ...xy) => ({ type: 'Feature', properties: { layer, name, description, color: '#f08c00' }, geometry: { type: 'LineString', coordinates: xy.map((c) => at(...c)) } });
    geo.ko.features.push(pt('1 숙소·일정·장소', '숙소: 지어낸 호텔', 'Made Up Hotel', 0, -1200), pt('1 숙소·일정·장소', '셔틀 99번 탑승', '지어낸 버스 구역 · 20분마다', 60, -1130),
      line('3 셔틀·도보 경로', '셔틀 99번 → 연습 홀', '셔틀 예상 경로', [60, -1130], [150, -1000], [150, -60]), pt('3 셔틀·도보 경로', '연습 홀 셔틀 승하차장', '셔틀 99번', 150, -60),
      line('3 셔틀·도보 경로', '도보 약 2분', '도보 경로', [0, -1200], [60, -1130]),
      pt('8 기타 호텔 셔틀·공항', '공항 셔틀 탑승', '지어낸 공항행', 150, -90), line('8 기타 호텔 셔틀·공항', '셔틀 1번 다른 호텔 → 연습 홀', '다른 호텔', [400, -900], [150, -60]));
  }
  if (many) {
    const own = { 1003: 1, 2002: 1 };
    for (const k of ['b1', 'b2']) for (const f of geo[k].features) if (own[f.properties.id]) Object.assign(f.properties, { exhid: 'x13', exhname: NAMES[1][3] });
    for (const r of meta.search) if (own[r[1]]) { r[0] = NAMES[1][3]; r[5] = 'x13'; }
  }
  if (ko) {
    meta.exh.x10.ko = { name: '연습 알파', desc: '시험에 쓰는 연습 로봇을 만드는 지어낸 회사다.' };
    meta.viewNamesKo = ['연습 홀 1층', '연습 홀 2층', '연습 타워 4층'];
    if (meta.pack) meta.pack.ko = '2026-12-02';
  }
  edit?.(meta);
  const head = Buffer.from(JSON.stringify(meta));
  const len = Buffer.alloc(4); len.writeUInt32LE(head.length);
  const raw = Buffer.concat([len, head, ...Object.values(pieces).map((v) => Buffer.from(v))]);
  const gz = gzipSync(raw);
  // 지도 HTML 파일의 꼴: 묶음은 <script id="payload">에 base64로 들어 있다. 앞뒤의 코드는 앱이 돌리지 않는다(돌리면 window.__ran이 선다).
  const html = `<!doctype html><meta charset="utf-8"><title>지어낸 지도</title><script>window.__ran = 1; var s = '<script id="nope">';</script>\n<script id="payload" type="application/octet-stream">${gz.toString('base64')}</script>\n<script>window.__ran = 2;</script>`;
  return { meta, raw, gz, html: Buffer.from(html), center: C };
}
