// 시험용 지어낸 배치도 묶음(장부 797): 폰에 넣는 정식 배치도 파일(web/floorplan.js의 꼴)과 같은 꼴을 지어낸 자리로 만든다.
// 진짜 배치도에서 옮긴 것은 하나도 없다: 부스 번호는 지은 폴더의 전시사 자료(이미 공개된 것)에서 읽어 바둑판으로 놓고, 벽 · 화장실 · 문은 홀의 네모 안에 아무렇게나 놓는다.
// 쓰는 법: import { fakePlan } from './fake-planfile.mjs'  또는  node scripts/fake-planfile.mjs <지은 폴더> <나올 파일>

import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const q = (v) => Math.round(v * 10);
const flat = (pts) => { const o = []; let px = 0, pz = 0; for (const [x, z] of pts) { const a = q(x), b = q(z); o.push(a - px, b - pz); px = a; pz = b; } return o; };
const rect = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

// ex: 전시사 줄들 · places: 장소 자료. 돌려주는 것: { doc, at(장소|번호 → [x, z]), lost(배치도에서 일부러 뺀 번호) }
export function fakePlan(ex, places) {
  const codesOf = (k) => [...new Set(ex.flatMap((r) => r[7] || []).filter((b) => b.endsWith(`@${k}`)).map((b) => b.slice(0, b.lastIndexOf('@'))))].sort();
  const boxOf = (k) => { const p = places.places.find((v) => v.k === k).poly; return [Math.min(...p.map((v) => v[0])), Math.min(...p.map((v) => v[1])), Math.max(...p.map((v) => v[0])), Math.max(...p.map((v) => v[1]))]; };
  const at = new Map(), lost = [];
  // 홀의 네모 안에 바둑판으로: 칸의 60%가 부스, 나머지는 통로. 부스 하나는 네모가 아닌 꼴(ㄱ 자)로 둔다.
  const grid = (k, list, [x0, z0, x1, z1], key = (c) => `${k}|${c}`) => {
    const cols = Math.ceil(Math.sqrt((list.length * (x1 - x0)) / (z1 - z0))), rows = Math.ceil(list.length / cols), cw = (x1 - x0) / cols, ch = (z1 - z0) / rows;
    return list.map((code, i) => {
      const a = x0 + (i % cols) * cw, b = z0 + Math.floor(i / cols) * ch, w = cw * 0.6, d = ch * 0.6;
      const ring = i === 0 ? [[a, b], [a + w, b], [a + w, b + d / 2], [a + w / 2, b + d / 2], [a + w / 2, b + d], [a, b + d]] : rect(a, b, a + w, b + d);
      at.set(key(code), [a + w / 2, b + d / 2]);
      return [code, '지어낸 회사', flat(ring)];
    });
  };
  // 걸을 수 있는 자리: 바닥 네모에서 부스 칸을 뺀 것(1m 칸)
  const walk = ([x0, z0, x1, z1], booths) => {
    const X = Math.floor(x0), Z = Math.floor(z0), w = Math.ceil(x1) - X, h = Math.ceil(z1) - Z, bits = Buffer.alloc(Math.ceil((w * h) / 8));
    const cells = booths.map(([, , f]) => { let x = 0, z = 0; const b = [Infinity, Infinity, -Infinity, -Infinity]; for (let i = 0; i < f.length; i += 2) { x += f[i]; z += f[i + 1]; b[0] = Math.min(b[0], x / 10); b[1] = Math.min(b[1], z / 10); b[2] = Math.max(b[2], x / 10); b[3] = Math.max(b[3], z / 10); } return b; });
    for (let r = 0; r < h; r += 1) for (let c = 0; c < w; c += 1) { const x = X + c + 0.5, z = Z + r + 0.5; if (!cells.some((b) => x > b[0] && x < b[2] && z > b[1] && z < b[3])) bits[(r * w + c) >> 3] |= 1 << ((r * w + c) & 7); }
    return { x: X, z: Z, w, h, cell: 1, how: 'guess', bits: bits.toString('base64') };
  };
  const floor = (id, b, lv, ko, ks, box, booths, spots, more = {}) => ({ id, b, lv, ko, places: ks, note: more.note || '', box: box.map(Math.round), bg: [flat(rect(...box))], lines: { wall: [flat([...rect(...box), [box[0], box[1]]])], door: [flat([[box[0] + 20, box[3]], [box[0] + 24, box[3]]])], esc: [flat(rect(box[0] + 30, box[3] - 20, box[0] + 34, box[3] - 10))] }, cols: [q(box[0] + 10), q(box[1] + 10), 5], booths, spots: spots.map(([k, x, z, ...rest]) => [k, q(x), q(z), ...rest]), tags: more.tags || [], ...(more.walk === false ? {} : { walk: walk(box, booths) }) });

  const W = boxOf('LVCC_W'), N = boxOf('LVCC_N'), F4 = boxOf('FONT');
  const inner = ([x0, z0, x1, z1], m) => [x0 + m, z0 + m, x1 - m, z1 - m];
  const west = codesOf('LVCC_W'), gone = west.pop(); // 마지막 번호 하나는 배치도에 없는 것으로 둔다
  lost.push(`LVCC_W|${gone}`);
  const north = codesOf('LVCC_N'), rooms = codesOf('LVCC_W_MTG'), font = codesOf('FONT').filter((c) => !/Moonstone|Opal|Hospitality/.test(c));
  const wc = [W[0] + 60, W[3] - 40], up = [W[0] + 90, W[3] - 30], low = [W[0] + 40, W[1] + 60];
  const second = [W[0], W[3] - 120, W[0] + 160, W[3]];
  const floors = [
    floor('T1', 'west', 1, '1층', ['LVCC_W'], W, grid('LVCC_W', west, inner(W, 24)), [
      ['wcw', wc[0], wc[1]], ['wcm', wc[0], wc[1]], ['wca', wc[0], wc[1]], // 같은 자리의 셋
      ['esc', ...up, '', [2]], ['lift', low[0], low[1], '', [2], 1], // 승강기가 가는 층은 짐작
      ['door', W[0] + 22, W[3], 'W9'], ['door', W[0] + 140, W[3], 'W8'], ['food', W[0] + 120, W[3] - 60], ['info', W[0] + 100, W[3] - 80],
    ], { note: '지어낸 전시장과 입구 W8 · W9', tags: [['spot', '지어낸 쉼터', q(W[0] + 50), q(W[3] - 90)]] }),
    floor('T2', 'west', 2, '2층', ['LVCC_W_MTG'], second, grid('LVCC_W_MTG', rooms, inner(second, 30)), [['wcw', W[0] + 30, W[3] - 50], ['esc', ...up, '', [1]], ['lift', low[0], low[1], '', [1], 1]], { note: '지어낸 회의실' }),
    // 화장실이 적혀 있지 않은 홀: 「모름」이어야 한다
    floor('T3', 'north', 1, '1층', ['LVCC_N'], N, grid('LVCC_N', north, inner(N, 20)), [['door', N[0] + 22, N[3], 'N9']], { note: '지어낸 전시장' }),
    floor('T4', 'font', 4, '4층', ['FONT'], F4, grid('FONT', font, inner(F4, 12)), [['lift', F4[0] + 8, F4[3] - 8]], { walk: false }), // 걷는 자리를 모르는 층
  ];
  const doc = { kind: 'ces-floorplan', v: 1, edition: '시험', got: '2026-12-01', credit: '지어낸 배치도', buildings: { west: '지어낸 서쪽 홀', north: '지어낸 북쪽 홀', font: '지어낸 호텔' }, links: [['esc', 'T1', q(up[0]), q(up[1]), 'T2', q(up[0]), q(up[1])], ['lift', 'T1', q(low[0]), q(low[1]), 'T2', q(low[0]), q(low[1]), 'link']], floors };
  return { doc, at, lost };
}

export async function fakePlanOf(dist) {
  const read = async (f) => JSON.parse(await readFile(join(dist, 'data', f), 'utf8'));
  return fakePlan((await read('exhibitors.json')).ex, await read('places.json'));
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const [dist, out] = process.argv.slice(2);
  if (!dist || !out) { console.error('쓰는 법: node scripts/fake-planfile.mjs <지은 폴더> <나올 파일>'); process.exit(1); }
  const { doc } = await fakePlanOf(dist);
  await writeFile(out, JSON.stringify(doc));
  console.log(`지어낸 배치도: 층 ${doc.floors.length}개 · 부스 ${doc.floors.reduce((n, f) => n + f.booths.length, 0)}개 → ${out}`);
}
