// 층 지도에서 가장 멀리 물러난 자리(R115). 전시장의 칸 전부와 숙소가, 위아래의 단추에 가리지 않는 자리(room)에 다 들어오는 가장 큰 줌과 그때의 가운데를 셈한다.
// 엔진(MapLibre)의 maxBounds는 「화면 전체」를 범위 안에 묶어서, 좁은 화면에서는 끝까지 멀어져도 숙소가 화면 밖에 남는다. 그래서 가운데만 범위 안에 묶고, 줌의 끝은 여기서 정한다.
// 셈은 엔진과 같은 원근이다: 카메라는 화면 높이의 1.5배 앞에 있고(보는 각 0.6435 라디안), 방향만큼 돌린 뒤 기울인다.

const WORLD = 512, AROUND = 40075016.7, RAD = Math.PI / 180;
export const merc = ([lng, lat]) => [(lng + 180) / 360, (1 - Math.log(Math.tan(Math.PI / 4 + (lat * RAD) / 2)) / Math.PI) / 2];
export const unmerc = ([x, y]) => [x * 360 - 180, (Math.atan(Math.exp((1 - 2 * y) * Math.PI)) * 2) / RAD - 90];
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// 점들을 두르는 볼록한 테두리. 칸이 3천 개여도 셈은 테두리의 점 몇십 개로 한다.
export function hull(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 4) return p;
  const turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => { const out = []; for (const q of list) { while (out.length > 1 && turn(out.at(-2), out.at(-1), q) <= 0) out.pop(); out.push(q); } out.pop(); return out; };
  return [...half(p), ...half(p.reverse())];
}

// 점들이 화면에서 차지하는 네모 [왼, 위, 오른, 아래]. 카메라 곁이나 뒤로 가는 점이 있으면 null(너무 가까운 줌이다).
// pts: { m: 지도 자리(merc), up: 보는 가운데보다 높은 만큼(미터), pad: 그 점에 붙는 이름표의 [왼, 위, 오른, 아래] 크기 }. view: { w, h, bearing, pitch }.
export function spread(pts, c, zoom, { w, h, bearing, pitch }) {
  const size = WORLD * 2 ** zoom, far = 1.5 * h, up = size / (AROUND * Math.cos(unmerc(c)[1] * RAD));
  const cb = Math.cos(bearing * RAD), sb = Math.sin(bearing * RAD), cp = Math.cos(pitch * RAD), sp = Math.sin(pitch * RAD);
  const out = [Infinity, Infinity, -Infinity, -Infinity];
  for (const q of pts) {
    const dx = (q.m[0] - c[0]) * size, dy = (q.m[1] - c[1]) * size, e = q.up * up;
    const y = dy * cb - dx * sb, deep = far - y * sp - e * cp;
    if (deep < far * 0.1) return null;
    const k = far / deep, X = w / 2 + (dx * cb + dy * sb) * k, Y = h / 2 + (y * cp - e * sp) * k, pad = q.pad || [0, 0, 0, 0];
    out[0] = Math.min(out[0], X - pad[0]); out[1] = Math.min(out[1], Y - pad[1]); out[2] = Math.max(out[2], X + pad[2]); out[3] = Math.max(out[3], Y + pad[3]);
  }
  return out;
}

// 다 들어오는 가장 큰 줌(most보다 크지 않게)과, 그보다 물러난 줌에서 room의 한가운데에 오게 하는 가운데(at). room: [왼, 위, 오른, 아래](화면 자리).
// 자리가 TIGHT보다 낮으면 숙소까지 넣다가 전시장이 점이 된다: 그때는 전시장(side가 아닌 점)만, 적어도 LEAST 높이에 넣는다.
const TIGHT = 72, LEAST = 32;
export function farthest(all, view, wide, most = 20) {
  const low = wide[3] - wide[1] < TIGHT, pts = low ? all.filter((q) => !q.side) : all, room = low ? [wide[0], Math.min(wide[1], wide[3] - LEAST), wide[2], wide[3]] : wide;
  const near = 1 + ((((room[1] + room[3]) / 2 - view.h / 2) * Math.tan(view.pitch * RAD)) / (1.5 * view.h)), k = Math.max(0.3, near); // room의 한가운데에서 땅이 얼마나 크게 보이나. 이것으로 나누지 않으면 화면 아래쪽에서는 늘 지나쳐서 답을 못 찾고 끝없이 물러난다.
  const cb = Math.cos(view.bearing * RAD), sb = Math.sin(view.bearing * RAD), flat = Math.cos(view.pitch * RAD);
  const xs = pts.map((q) => q.m[0]), ys = pts.map((q) => q.m[1]);
  const mid = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
  const aim = (zoom) => {
    const size = WORLD * 2 ** zoom;
    let c = mid;
    for (let i = 0; i < 24; i++) {
      const s = spread(pts, c, zoom, view);
      if (!s) return null;
      const ox = (s[0] + s[2] - room[0] - room[2]) / 2, oy = (s[1] + s[3] - room[1] - room[3]) / 2, x = ox / k, y = oy / k ** 2;
      if (Math.abs(ox) < 0.3 && Math.abs(oy) < 0.3) return { c, fits: s[2] - s[0] <= room[2] - room[0] && s[3] - s[1] <= room[3] - room[1] };
      c = [c[0] + (x * cb - (y / flat) * sb) / size, c[1] + (x * sb + (y / flat) * cb) / size];
    }
    return null;
  };
  let lo = 9, hi = most;
  if (aim(hi)?.fits) lo = hi;
  else for (let i = 0; i < 14; i++) { const z = (lo + hi) / 2; if (aim(z)?.fits) lo = z; else hi = z; }
  return { zoom: lo, at: (z) => aim(z)?.c || mid };
}

// 지도를 묶는 법(MapLibre의 transformConstrain). 가운데는 범위(box: [서, 남, 동, 북]) 안이고, 줌의 끝은 farthest가 정한다.
// 끝에서 한 줌 안으로 들어오면 가운데가 다 보이는 자리로 조금씩 모인다: 어디에서 물러나도 끝에서는 다 들어온다. 그 자리는 하나뿐이라 사람이 돌아다닐 수 없고, 위의 줄들이 높으면(눕힌 폰) 범위를 조금 넘을 수 있다: 범위에서 자르면 칸이 줄 뒤로 숨는다. 처음 화면은 끝보다 한 줌 넘게 가까워 달라지지 않는다.
// 끝까지 물러난 채로 돌리거나 기울이거나 폰을 눕히면 그 방향의 끝까지 따라 물러난다(다 보이던 것이 화면 밖으로 나가지 않게). 스스로 다가가는 일은 없다.
// scene(): { pts, view, room, most }(지금의 화면), zoomNow(): 지금의 줌, again(f): 묶는 법을 다시 건다.
export function leash({ box, scene, zoomNow, again }) {
  let key = '', far = null, was = { key: '', zoom: NaN, out: false };
  const look = () => {
    const s = scene(), v = s.view, k = [v.w, v.h, v.bearing.toFixed(2), v.pitch.toFixed(2), s.most, ...s.room, ...s.pts.flatMap((q) => [q.up.toFixed(0), q.pad?.[2] ?? 0])].join();
    if (k !== key) { far = farthest(s.pts, v, s.room, s.most); key = k; }
    return far;
  };
  const hold = (c, zoom) => {
    const f = look(), now = zoomNow();
    let z = clamp(zoom, Math.min(f.zoom, now), 21);
    if (was.out && was.key !== key && Math.abs(z - was.zoom) < 1e-4) z = Math.min(z, f.zoom);
    const free = clamp(z - f.zoom, 0, 1), [x, y] = unmerc(f.at(Math.min(z, f.zoom)));
    const side = (v, lo, hi, mid) => clamp(v, mid + (lo - mid) * free, mid + (hi - mid) * free);
    return { lng: side(c.lng, box[0], box[2], x), lat: side(c.lat, box[1], box[3], y), zoom: z };
  };
  // 지도가 움직일 때마다 부른다: 방향만 바뀌면 엔진이 묶는 법을 다시 묻지 않는다.
  const moved = () => {
    look();
    if (was.key !== key) again();
    const zoom = zoomNow();
    was = { key, zoom, out: zoom <= far.zoom + 0.02 };
  };
  return { hold, moved, end: () => look().zoom };
}
