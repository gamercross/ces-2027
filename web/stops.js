// 날마다의 동선(R85): 내 목록 파일의 「동선」 칸. 때 · 곳 · 탈것을 차례로 적은 정류장이고, 회사가 아닌 곳(셔틀 타는 곳 · 점심 · 호텔)도 든다.
// 여기는 셈만 있다: 파일 살피기 · 차례 세우기 · 지도의 번호 점으로 바꾸기. 그리는 것은 지도(views/map.js)가 이미 있는 번호 · 차례 선 · 다음 갈 곳으로 한다.
// 넣은 정류장은 폰에만 남는다. 이 저장소는 공개라 때 · 모이는 곳이 든 진짜 동선을 코드 · 시험 · 문서에 적지 않는다(꼴은 docs/내_목록_꼴.md). 앱에 든 차례(날 · 회사 · 부스)는 web/ourroute.js에 따로 있다.

import { dayKeyOf, toHHMM, toMin } from './days.js';
import { xzOf } from './geo.js';
import { splitBooth } from './route.js';

// 지도의 날 칩이 있는 날: 사전 일정(1/5)부터 전시 마지막 날까지 (data/info.json의 show.pre · show.days와 같다 — scripts/smoke.mjs가 맞춰 본다).
export const ROUTE_FROM = '2027-01-05';
export const ROUTE_TO = '2027-01-09';
export const MAX_STOPS = 60; // 하루에

const str = (v) => (typeof v === 'string' ? v.trim() : '');
const BOOTH = /^[^@|]{1,40}@[A-Z0-9_]{1,20}$/;
const PLACE = /^[A-Z0-9_]{1,20}$/;

// 동선을 같이 쓰는 사람들(R92): 내 목록 파일의 「사람」 칸. [{ id, 이름 }]. 정류장의 「누구」가 이 id를 가리킨다.
// 이름은 파일을 만든 사람이 적은 글자 그대로이고 폰에만 남는다. 이 저장소에는 진짜 이름을 적지 않는다.
export const MAX_PEOPLE = 12;
const WHO_ID = /^[A-Za-z0-9_-]{1,12}$/;
export function parsePeople(list) {
  const no = (error) => ({ ok: false, error });
  if (!Array.isArray(list)) return no('"사람"은 배열([...])이어야 해요.');
  if (list.length > MAX_PEOPLE) return no(`"사람"이 ${MAX_PEOPLE}명을 넘어요.`);
  const people = [];
  for (const [i, p] of list.entries()) {
    const id = str(p?.id), name = str(p?.이름);
    if (!WHO_ID.test(id)) return no(`"사람" ${i + 1}번째의 "id"는 영문 · 숫자 12자까지여야 해요.`);
    if (!name) return no(`"사람" ${i + 1}번째의 "이름"을 적어요.`);
    if (name.length > 20) return no(`"사람" ${i + 1}번째의 "이름"은 20자까지 적어요.`);
    if (people.some((x) => x.id === id)) return no(`"사람"의 id "${id}"가 두 번 들어 있어요.`);
    people.push({ id, 이름: name });
  }
  return { ok: true, people };
}
// 이 정류장이 그 사람의 것인가. 「누구」가 없는 줄은 모두의 것이다. 고른 사람이 없으면 모두 본다.
export const forWho = (stop, who) => !who || !stop?.누구?.length || stop.누구.includes(who);
// 차례(list)에서 p의 바로 앞 곳: 고른 사람이 있으면 다른 사람만의 정류장은 건너뛴다(그 사람은 거기에 없었다). 없으면 null. 지도의 번호({ stop })도 정류장도 받는다.
export const beforeFor = (list, p, who) => list.slice(0, Math.max(0, list.indexOf(p))).filter((q) => forWho(q.stop || q, who)).at(-1) || null;
// 그 정류장이 누구의 것인지 글로: 「연습 가 · 연습 나」. 모두의 것이면 빈 글.
export const whoText = (stop, people) => (stop?.누구 || []).map((id) => people.find((p) => p.id === id)?.이름).filter(Boolean).join(' · ');
// 넣어 둔 사람 가운데 동선에 실제로 나오는 사람만(칩으로 보일 사람).
export const peopleIn = (days, people) => { const used = new Set((days || []).flatMap((d) => d.줄.flatMap((s) => s.누구 || []))); return (people || []).filter((p) => used.has(p.id)); };

// 파일의 「동선」을 살핀다. { ok, days: [{ 날, 줄: [{ id, 글, 때?, 부스?, 장소?, 위치?, 탈것?, 더?, 공식?, 누구? }] }] } 또는 { ok: false, error(한 줄) }.
// 줄은 때가 이른 차례로 선다. 때가 없는 줄은 파일에서 바로 앞 줄을 따라간다. people은 같은 파일의 「사람」(parsePeople)이다.
export function parseStops(list, people = []) {
  const no = (error) => ({ ok: false, error });
  if (!Array.isArray(list)) return no('"동선"은 배열([...])이어야 해요.');
  const days = [];
  const ids = new Set();
  for (const d of list) {
    const date = str(d?.날);
    if (!/^\d{4}-\d\d-\d\d$/.test(date) || date < ROUTE_FROM || date > ROUTE_TO) return no(`"동선"의 "날"은 ${ROUTE_FROM} ~ ${ROUTE_TO} 가운데 하나여야 해요.`);
    if (days.some((x) => x.날 === date)) return no(`"동선"에 ${date}이 두 번 들어 있어요.`);
    if (!Array.isArray(d.줄) || !d.줄.length) return no(`"동선" ${date}에 "줄"이 없어요.`);
    if (d.줄.length > MAX_STOPS) return no(`"동선" ${date}의 줄이 ${MAX_STOPS}개를 넘어요.`);
    const rows = [];
    let last = -1;
    for (const [i, r] of d.줄.entries()) {
      const where = `"동선" ${date}의 ${i + 1}번째 줄`;
      if (!str(r?.글)) return no(`${where}에 "글"이 없어요.`);
      const id = str(r.id) || `${date}-${i + 1}`;
      if (ids.has(id)) return no(`"동선"의 줄 id "${id}"가 두 번 들어 있어요.`);
      ids.add(id);
      const row = { id, 글: str(r.글) };
      if (r.때 != null) {
        const min = toMin(r.때);
        if (min == null) return no(`${where}의 "때"는 10:30 꼴이어야 해요.`);
        row.때 = toHHMM(min);
        last = min;
      }
      if (r.부스 != null) { if (!BOOTH.test(str(r.부스))) return no(`${where}의 "부스"는 12345@LVCC_N 꼴이어야 해요.`); row.부스 = str(r.부스); }
      if (r.장소 != null) { if (!PLACE.test(str(r.장소))) return no(`${where}의 "장소"는 LVCC_N 같은 장소 기호여야 해요.`); row.장소 = str(r.장소); }
      if (r.위치 != null) {
        const [lat, lng] = Array.isArray(r.위치) ? r.위치 : [];
        // 라스베이거스 둘레만 받는다(위도와 경도를 바꿔 적은 것도 여기서 걸린다).
        if (!(lat > 35.5 && lat < 36.8 && lng > -116 && lng < -114.5)) return no(`${where}의 "위치"는 [위도, 경도]여야 해요(라스베이거스 안).`);
        row.위치 = [lat, lng];
      }
      for (const k of ['탈것', '더']) if (r[k] != null) { if (typeof r[k] !== 'string') return no(`${where}의 "${k}"은 글자여야 해요.`); if (str(r[k])) row[k] = str(r[k]); }
      if (r.공식 === true) row.공식 = true;
      if (r.누구 != null) {
        if (!Array.isArray(r.누구) || r.누구.some((w) => typeof w !== 'string')) return no(`${where}의 "누구"는 ["id", …] 꼴이어야 해요.`);
        const who = [...new Set(r.누구.map(str))];
        const lost = who.find((w) => !people.some((p) => p.id === w));
        if (lost != null) return no(`${where}의 "누구"에 "사람"에 없는 id "${lost}"가 있어요.`);
        if (who.length) row.누구 = who;
      }
      rows.push([last, row]);
    }
    days.push({ 날: date, 줄: rows.sort((a, b) => a[0] - b[0]).map(([, row]) => row) });
  }
  days.sort((a, b) => a.날.localeCompare(b.날));
  return { ok: true, days };
}

// 저장해 둔 동선 → 지도의 점. 번호는 그 날의 차례다. 자리를 모르는 줄(부스 · 장소 · 위치가 없다)도 번호를 받지만 x · z가 없다(목록에만 보인다).
//   spotOf(부스) → { x, z, w, d } | null(아직 자료를 못 받았다) · placeOf(장소 기호) → { center: [x, z] } | undefined
//   skip: 건너뛰기로 한 곳(R94). 다음 갈 곳을 고를 때 다녀온 곳처럼 넘어가도록 seen도 참이다. 거기에 있었던 것은 아니니, 길이 떠나는 곳을 고를 때는 skip을 본다.
//   rough: 부스를 못 찾아 홀 가운데에 찍었다 · given: 부스를 못 찾았지만 파일이 준 위치에 찍었다
export function stopPins(days, { info, places, spotOf, placeOf, seen = {}, skip = {} }) {
  if (!info) return [];
  return (days || []).flatMap((d) => {
    const day = dayKeyOf(info, d.날);
    if (!day) return [];
    return d.줄.map((s, i) => {
      const k = s.부스 ? splitBooth(s.부스).place : s.장소 || '';
      const spot = s.부스 ? spotOf(s.부스) : null;
      const at = spot ? [spot.x, spot.z] : s.위치 ? xzOf(places, ...s.위치) : placeOf(k)?.center;
      return { ...(spot || {}), x: at?.[0], z: at?.[1], id: `stop:${s.id}`, stop: s, no: i + 1, day, name: s.글, booth: s.부스 || (k ? `@${k}` : ''), seen: !!seen[s.id] || !!skip[s.id], skip: !seen[s.id] && !!skip[s.id], rough: !!s.부스 && !spot && !s.위치, given: !!s.부스 && !spot && !!s.위치 };
    });
  });
}
export const placed = (pin) => Number.isFinite(pin.x) && Number.isFinite(pin.z);
// 하루치 차례(stopPins의 점들)에서 다음 갈 곳: 아직 안 간 첫 곳. 지도에 자리가 있는 곳이 먼저이고, 한 사람을 골랐으면 그 사람 것에서(R92). 지도의 「차례」와 첫 화면(nextup.js)이 같이 쓴다.
export const goalOf = (list, who) => list.find((p) => !p.seen && placed(p) && forWho(p.stop, who)) || list.find((p) => !p.seen && forWho(p.stop, who)) || null;

// 루프는 땅속 길이라 길 자료에 없다: 지도에 선을 긋지 않는다(R89).
export const underground = (stop) => /루프/.test(stop?.탈것 || '');
