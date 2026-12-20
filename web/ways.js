// 다니는 것의 갈래 셋(장부 797): 지하(땅속 굴) · 땅 위(걷기 · 셔틀 · 차) · 고가(기둥 위의 길). 지도 · 차례 줄 · 정류장 카드가 같은 말을 쓴다.
// 색만으로 가르지 않는다: 글자로도 쓰고, 줄의 꼴(지하 = 끊은 겹줄 · 고가 = 가로 마디가 선 줄 · 땅 위 = 가는 한 줄)도 다르다. 흑백으로 봐도 갈린다.
// 다니는 길이 지하여도 타는 곳은 역마다 다르다: 역의 높이는 장소 자료(data/places.json의 rides)에 출처와 함께 적힌 것만 말하고, 없으면 「모름」이다.

export const WAYS = { under: { ko: '지하', who: '루프', long: '땅속 굴로 다닌다' }, ground: { ko: '땅 위', who: '걷기 · 셔틀 · 차', long: '땅 위로 다닌다' }, high: { ko: '고가', who: '모노레일', long: '기둥 위의 길로 다닌다' } };
// 정류장의 「탈것」 글 → 갈래들(적힌 차례). 「루프 타고 내려서 걸어서」는 지하 · 땅 위 둘이다.
const WORDS = [['under', /루프|지하철|땅속|터널|loop/i], ['high', /모노레일|monorail/i], ['ground', /셔틀|버스|걸어|걷|도보|택시|우버|리프트|차 (한|두)|차로|테크 ?익스프레스|tech express/i]];
export function waysOf(text) {
  const s = String(text || '');
  return WORDS.map(([k, re]) => [s.search(re), k]).filter(([at]) => at >= 0).sort((a, b) => a[0] - b[0]).map(([, k]) => k);
}
// 이 걸음의 길이 지나는 갈래: 탈것이 여럿이면 타는 것(지하 · 고가)이 먼저다. 글이 없으면 null.
export function wayOf(text) { const list = waysOf(text); return list.find((k) => k !== 'ground') || list[0] || null; }
// 차례 줄에 붙는 짧은 글: 「지하」 「땅 위」 「고가」. 걷기는 다들 땅 위인 줄 아니 붙이지 않는다.
export function wayTag(text) { const k = wayOf(text); return !k || (k === 'ground' && /^(걸어|걷|도보)/.test(String(text).trim())) ? '' : WAYS[k].ko; }
export const wayLine = (text) => { const tag = wayTag(text); return tag ? `${tag} · ${text}` : String(text || ''); };
// 타는 곳의 높이 → 글
const BOARD = { under: '지하', ground: '지상', high: '고가' };
export const boardWord = (board) => BOARD[board] || '모름';
export const boardText = (board) => (BOARD[board] ? `타는 곳은 ${BOARD[board]}` : '타는 곳이 지상인지 지하인지는 모름');

// 장소 자료의 역(rides.list) → 지도의 표시. k: loopd(타는 곳이 지하) · loop · rail
export const rideSpots = (places) => (places?.rides?.list || []).map((r, i) => ({ id: `ride:${i}`, k: r.k === 'rail' ? 'rail' : r.board === 'under' ? 'loopd' : 'loop', kind: r.k, net: r.net, x: r.at[0], z: r.at[1], text: r.ko, board: r.board || null, how: r.how || '', src: r.src || [], under: boardText(r.board) }));
// 정류장 가까이(80m)의 역: 그 역에서 타라는 정류장의 카드에 높이를 붙인다.
export const rideNear = (spots, x, z, kind) => spots.filter((s) => !kind || s.kind === kind).map((s) => [Math.hypot(s.x - x, s.z - z), s]).filter(([d]) => d < 80).sort((a, b) => a[0] - b[0])[0]?.[1] || null;

// 줄 하나를 긋는 차례(아래부터): paint 'line'은 그 줄의 색, 'case'는 바탕색. 굵기 = 줄 굵기 × mul + add, 마디 dash는 줄 굵기의 몇 배인가. 2D(SVG)와 3D(캔버스)가 같이 쓴다.
const PARTS = {
  under: [{ paint: 'case', mul: 1, add: 5 }, { paint: 'line', mul: 1, add: 3, dash: [3.4, 1.8] }, { paint: 'case', mul: 0.4, add: 0.4 }],
  high: [{ paint: 'case', mul: 1, add: 3 }, { paint: 'line', mul: 0.8, add: 0 }, { paint: 'line', mul: 1, add: 6, dash: [0.7, 4] }],
};
export const partsOf = (way) => PARTS[way] || null;
export const partWidth = (p, core) => core * p.mul + p.add;
export const partDash = (p, core) => (p.dash ? p.dash.map((d) => Math.round(d * core * 10) / 10) : []);
// 지도 보기 판의 본보기 줄: 지도에 긋는 것과 같은 꼴
export function waySample(svg, way, T) {
  const line = (color, width, dash) => svg('line', { x1: 2, y1: 7, x2: 38, y2: 7, stroke: color, 'stroke-width': width, 'stroke-dasharray': dash || null });
  const parts = partsOf(way);
  return svg('svg', { class: 'key-icon', viewBox: '0 0 40 14', width: 40, height: 14, 'aria-hidden': 'true' }, ...(parts ? parts.map((p) => line(p.paint === 'case' ? T.panel : T.ink2, partWidth(p, 3), p.dash ? partDash(p, 3).join(' ') : null)) : [line(T.ink2, 2)]));
}

// 줄 옆에 놓는 글의 자리: 갈래마다 글 하나와 그 줄의 점들(화면에 보이는 가장 가운데 것을 쓴다).
const mids = (f) => { const o = []; for (let i = 0; i + 3 < f.length; i += 2) { const n = Math.max(1, Math.round(Math.hypot(f[i + 2] - f[i], f[i + 3] - f[i + 1]) / 60)); for (let j = 0; j < n; j += 1) { const t = (j + 0.5) / n; o.push([f[i] + (f[i + 2] - f[i]) * t, f[i + 1] + (f[i + 3] - f[i + 1]) * t]); } } return o; };
export const wayNames = (osm) => [
  { way: 'under', text: '지하 · 루프', at: (osm?.loop || []).filter((l) => l[0]).flatMap((l) => mids(l[1])) },
  { way: 'high', text: '고가 · 모노레일', at: (osm?.rail || []).flatMap(mids) },
].filter((n) => n.at.length);
