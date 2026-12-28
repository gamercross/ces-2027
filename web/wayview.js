// 찾은 길(web/wayfind.js)을 보이는 꼴로 바꾼다(R89): 그을 줄들 · 꺾는 곳마다의 짧은 안내 · 어디까지 왔나. 그리지는 않는다(2D는 views/map.js, 3D는 map3d.js).
//   실선 = 자료에 있는 길 · 정식 배치도의 통로   점선 = 대략(부스 자리나 문 자리를 어림한 곳)   줄 없음 = 모르는 사이(글로만 말한다)

import { bearingWord, fmtDistance } from './nav.js';
import { metersOf, roundWay } from './wayfind.js';

export const RISE_KO = { esc: '에스컬레이터', lift: '승강기', stair: '계단', step: '위아래로 가는 곳', bridge: '건너가는 길' };
const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
// 「…으로 / 로」: 받침이 없거나 ㄹ이면 「로」. 한글로 끝나지 않으면(홀 A-D) 「로」.
export const toward = (word) => { const c = word.charCodeAt(word.length - 1) - 0xac00, tail = c >= 0 && c < 11172 ? c % 28 : 0; return `${word}${tail && tail !== 8 ? '으로' : '로'}`; };
const bare = (ko) => String(ko || '').replace(/ \(.*\)$/, '').replace(/ ·.*$/, '');

// 들어선 뒤에 곧 층을 바꾸면 건물 이름까지만 말한다(1층 문에서 「4층으로」라고 하지 않게)
const indoors = (ko, next) => (next.some((l) => l.kind === 'rise') ? bare(ko).replace(/ \d+층.*$/, '') : bare(ko));

// 그을 줄: [{ pts(둥글린 점), style: 'solid' | 'dots', surface(장소나 층, 바깥이면 null) }]. 모르는 사이(gap)와 오르내리는 사이는 줄이 없다.
export const linesOf = (way) => (way?.legs || []).filter((l) => (l.kind === 'walk' || l.kind === 'road') && l.pts.length > 1)
  // 정식 배치도의 층은 벽 끝을 바짝 돌아가므로 점을 깎지 않는다(선의 이음새만 둥글다)
  .map((l) => ({ pts: roundWay(l.pts, l.surface?.startsWith('f:') ? 0 : 2.4), style: l.known ? 'solid' : 'dots', surface: l.surface || null }));

// 잔 굽이를 편다(더글러스-포이커): 안내는 크게 꺾는 곳에서만 말한다
function calm(pts, tol) {
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts[pts.length - 1]], len = gap(a, b) || 1;
  let far = 0, at = 0;
  for (let i = 1; i < pts.length - 1; i += 1) { const d = gap(a, b) < 0.1 ? gap(a, pts[i]) : Math.abs((b[0] - a[0]) * (a[1] - pts[i][1]) - (a[0] - pts[i][0]) * (b[1] - a[1])) / len; if (d > far) { far = d; at = i; } }
  return far <= tol ? [a, b] : [...calm(pts.slice(0, at + 1), tol).slice(0, -1), ...calm(pts.slice(at), tol)];
}
// 꺾인 각도(도). 오른쪽이 +. 지도는 위가 북쪽이고 z가 아래로 는다.
const bend = (a, b, c) => { const u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - b[0], c[1] - b[1]]; return (Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]) * 180) / Math.PI; };

// 길의 안내 차례: [{ s(시작에서 몇 m), at: [x, z], k: 'go' | 'turn' | 'door' | 'rise' | 'rough' | 'gap' | 'end', text, tag(지도에 붙일 아주 짧은 글), surface(그 자리의 바닥) }]
//   nameOf(바닥 기호) → 장소 이름 · goal: 가는 곳의 글(「부스 12345」)
export function stepsOf(way, { nameOf = () => '', goal = '' } = {}) {
  const out = [];
  let s = 0, told = false, last = null, surface = null;
  const put = (k, at, text, tag = '') => out.push({ k, s, at, text, tag, surface });
  const legs = way?.legs || [];
  legs.forEach((l, i) => {
    surface = (l.kind === 'rise' ? l.from : l.surface) || null;
    if (l.kind === 'rise') {
      const how = RISE_KO[l.how] || RISE_KO.step, name = bare(nameOf(l.into));
      const to = `${toward(how)} ${l.how === 'bridge' ? name : l.ko || (l.up > 0 ? '위층' : '아래층')}`.trim();
      put('rise', l.pts[0], to + (l.known ? '' : ' (자리는 몰라요)'), l.how === 'bridge' ? how : `${l.up > 0 ? '↑' : '↓'} ${l.ko || '다른 층'}`);
      last = null;
      return;
    }
    if (l.kind === 'door') { if (l.lobby) put('door', l.pts[0], '로비를 지나요 (자리는 대략)'); else if (l.into !== l.from && !l.seam) put('door', l.pts[0], `문을 지나 ${toward(l.into ? indoors(nameOf(l.into), legs.slice(i + 1)) || '안' : '밖')}${l.known ? '' : ' (문 자리는 대략)'}`); return; }
    if (l.kind === 'gap') { put('gap', l.pts[0], '여기부터는 길을 몰라요. 안내판을 봐요', '여기부터 모름'); s += metersOf(l.pts); last = null; return; }
    // 바깥에서 잠깐 건너뛰는 점선은 문의 「대략」이 말한다
    if (!l.known && !told && l.kind === 'walk') { told = true; put('rough', l.pts[0], '여기부터는 대략이에요. 부스 번호 표지판을 같이 봐요', out.length ? '여기부터 대략' : ''); }
    const pts = calm(l.pts, l.kind === 'road' ? 7 : l.known ? 2.5 : 5);
    if (!out.some((o) => o.k === 'go') && gap(pts[0], pts[1]) > 1) put('go', pts[0], `${bearingWord(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1])}으로 출발`);
    for (let j = 0; j + 1 < pts.length; j += 1) {
      const a = j ? pts[j - 1] : last;
      if (a && gap(a, pts[j]) > 3 && gap(pts[j], pts[j + 1]) > 3) {
        const deg = bend(a, pts[j], pts[j + 1]);
        if (Math.abs(deg) >= 40) put('turn', pts[j], Math.abs(deg) > 150 ? '뒤로 돌아' : deg > 0 ? '오른쪽으로' : '왼쪽으로', Math.abs(deg) > 150 ? '↶' : deg > 0 ? '↱' : '↰');
      }
      s += gap(pts[j], pts[j + 1]);
    }
    last = pts.length > 1 ? pts[pts.length - 2] : null;
    if (legs[i + 1]?.kind === 'rise') last = null;
  });
  const tail = legs[legs.length - 1]?.pts;
  if (tail) put('end', tail[tail.length - 1], `도착${goal ? ` · ${goal}` : ''}`);
  // 서로 8m 안에서 왼쪽 · 오른쪽이 되돌려지는 잔걸음은 말하지 않는다
  const kept = [];
  for (const o of out) { const p = kept[kept.length - 1]; if (o.k === 'turn' && p?.k === 'turn' && o.s - p.s < 8 && o.text !== p.text) { kept.pop(); continue; } kept.push(o); }
  // 앞 안내에서 몇 m 가서
  return kept.map((o, i) => { const m = i ? o.s - kept[i - 1].s : 0; return { ...o, ahead: m, line: m >= 5 && o.k !== 'go' ? `${fmtDistance(m)} 가서 ${o.text}` : o.text }; });
}

// 길 위의 어디까지 왔나. { s(온 거리), left(남은 거리), off(길에서 벗어난 거리) }. 오르내리는 곳 · 모르는 사이도 길이로 센다.
export function progress(way, at) {
  let s = 0, best = null;
  const total = way.meters;
  for (const l of way.legs) {
    if (l.kind === 'rise' || l.kind === 'door') continue;
    for (let i = 0; i + 1 < l.pts.length; i += 1) {
      const a = l.pts[i], b = l.pts[i + 1], len = gap(a, b), t = len ? Math.max(0, Math.min(1, ((at[0] - a[0]) * (b[0] - a[0]) + (at[1] - a[1]) * (b[1] - a[1])) / (len * len))) : 0;
      const off = gap(at, [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
      if (!best || off < best.off - 0.5) best = { off, s: s + t * len };
      s += len;
    }
  }
  return best ? { ...best, left: Math.max(0, total - best.s) } : null;
}
// 온 만큼(s)에서 서 있는 바닥. 바깥을 걷는 중이면 다음에 들어설 바닥(건물에 막 들어선 사람은 거기에 있다). 없으면 null.
export function floorOn(way, s) {
  let run = 0;
  for (const l of way?.legs || []) { if (l.kind === 'rise' || l.kind === 'door') continue; run += metersOf(l.pts); if (l.surface && run > s) return l.surface; }
  return [...(way?.legs || [])].reverse().find((l) => l.surface)?.surface || null;
}
// 남은 길에 그을 줄이 하나도 없고 모르는 사이만 남았나: 그러면 거리도 「도착」도 말할 것이 없다(R89). 다 온 끝(10m 안)은 뺀다.
export const noLine = (way, gone = 0) => !!way && way.legs.some((l) => l.kind === 'gap') && way.meters - gone >= 10 && !cutAt(way, gone).rest.length;
// 온 만큼(s)에서 줄을 둘로: { past: [줄], rest: [줄] }
export function cutAt(way, s) {
  const past = [], rest = [];
  let run = 0;
  for (const l of way.legs) {
    if (l.kind !== 'walk' && l.kind !== 'road') { if (l.kind === 'gap') run += metersOf(l.pts); continue; }
    const len = metersOf(l.pts);
    if (run + len <= s) past.push(l); else if (run >= s) rest.push(l);
    else {
      let m = s - run, i = 0;
      while (m > gap(l.pts[i], l.pts[i + 1])) { m -= gap(l.pts[i], l.pts[i + 1]); i += 1; }
      const a = l.pts[i], b = l.pts[i + 1], t = m / (gap(a, b) || 1), p = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
      past.push({ ...l, pts: [...l.pts.slice(0, i + 1), p] });
      rest.push({ ...l, pts: [p, ...l.pts.slice(i + 1)] });
    }
    run += len;
  }
  return { past: linesOf({ legs: past }), rest: linesOf({ legs: rest }) };
}
// 탈것 글이 걸음이 아니라 타는 것인가: 'under'(땅속 루프) · 'ride'(셔틀 · 차 · 모노레일) · ''(걷는다)
export const rideOf = (text) => (/루프/.test(text || '') ? 'under' : /셔틀|버스|모노레일|택시|우버|리프트|(^|[^가-힣])차(로| |$)/.test(text || '') ? 'ride' : '');
// 걸리는 시간(분): 사람 많은 전시장 걸음(분당 70m) + 오르내릴 때마다 1분
export const minutesOf = (meters, floors = 0) => Math.max(1, Math.round(meters / 70 + floors));
