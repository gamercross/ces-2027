// 걷기 · 타기 가르기와 지나온 길(R83). 여기에는 셈만 있다: 위치를 받지도 그리지도 않는다(views/map.js가 위치를 넣고, map3d.js가 그린다).
// 자리는 세계 좌표(미터, x 동쪽 · z 남쪽), 때는 ms다. 위치 하나 = { x, z, acc(정확도 m), t }.
// 한 번 튄 값으로는 아무것도 바꾸지 않는다. 정확도가 나쁜 위치로는 움직이는 척하지 않는다.

// 가르는 숫자는 모두 여기에 있다.
export const MOTION = {
  ACC_OK: 40, // 정확도가 이보다 나쁘면(m) 자리를 옮기지 않고 빠르기 셈에도 쓰지 않는다(실내는 대개 이보다 나쁘다)
  WINDOW_S: 30, // 빠르기를 볼 때 쓰는 최근 위치의 길이(초)
  MIN_FIXES: 3, // 이어진 위치가 이만큼 있어야 가른다
  MIN_SPAN_S: 8, // 그 위치들이 이만큼(초)은 걸쳐 있어야 가른다
  MAX_GAP_S: 45, // 위치 사이가 이보다 벌어지면 이어진 것으로 보지 않는다(처음부터 다시 모은다)
  NOISE: 0.8, // 움직인 거리에서 빼는 흔들림: 정확도 평균의 이 배(앞 절반 · 뒤 절반을 평균 내면 그 수만큼 준다)
  STILL: 0.4, // 이 빠르기(m/s) 아래면 서 있다
  WALK_MAX: 2.6, // 이 빠르기까지는 걷는다(빠른 걸음 2 m/s). 이 위 ~ RIDE_MIN 아래는 애매해서 판정을 바꾸지 않는다
  RIDE_MIN: 3.2, // 이 빠르기(시속 11.5km) 위면 탄다
  SPIKE: 45, // 한 걸음이 이 빠르기(시속 162km)를 넘으면 튄 값이다
  HOLD_S: 6, // 다른 판정이 이만큼(초) 이어져야 바꾼다
  RIDE_LEAVE_S: 45, // 타다가 멈춘 것(신호 · 정류장)은 이만큼 이어져야 내린 것으로 본다
  RIDE_TO_WALK_S: 75, // 타다가 걷는 빠르기가 된 것(막히는 길)은 이만큼 이어져야 걷는 것으로 본다
  AFTER_RIDE_S: 150, // 탄 뒤 이만큼(초) 동안은
  WALK_AFTER_RIDE_S: 30, // 걷기로 바꾸는 데 이만큼 이어져야 한다(다시 떠나는 차가 걷는 빠르기를 지나간다)
  ROUGH_MAX: 150, // 정확도가 ACC_OK보다 나빠도 이 안이면 어디쯤인지는 안다: 걷는 모습 없이 흐린 모습으로 한 번에 옮겨 세울 수 있다
  ROUGH_HOP: 50, // 그렇게 옮겨 세우는 것은 지금 선 자리에서 (정확도의 두 배 + 이만큼, m) 넘게 떨어졌을 때만이다
  RAIL_NEAR: 35, // 모노레일 줄에서 이 거리(m) 안에서 타고 있으면 모노레일이다
  TRAIL_STEP: 10, // 지나온 길은 이만큼(m) 움직였을 때 한 점을 남긴다
  TRAIL_MAX: 1500, // 하루에 남기는 점 수(넘으면 오래된 점을 하나 걸러 하나 솎는다)
  TRAIL_DAYS: 30, // 남겨 두는 날: 오늘을 넣어 지난 30일(열흘 연수의 첫날 길이 다녀와서 후기를 쓸 때까지 남는다). 그보다 오래된 날은 새 점을 적을 때 지운다(걸은 날 30개가 아니다)
  TRAIL_GAP_M: 50, // 지나온 길의 두 점이 MAX_GAP_S 넘게 끊기고 이만큼(m) 넘게 떨어졌으면 잇지 않는다(그 사이는 모르는 길이다)
};

const hyp = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const good = (f, M) => [f?.x, f?.z, f?.acc, f?.t].every(Number.isFinite) && f.acc <= M.ACC_OK;

// 이어진 위치들의 빠르기(m/s): 앞 절반과 뒤 절반의 가운데 자리 사이 곧은 거리에서 흔들림을 빼고, 두 가운데 때의 차로 나눈다.
// 위치 하나하나는 정확도만큼 흔들리므로 여럿을 평균 내어 본다. 가를 만큼 모이지 않았으면 null.
export function speedOf(fixes, M = MOTION) {
  const n = fixes.length;
  if (n < M.MIN_FIXES || (fixes[n - 1].t - fixes[0].t) / 1000 < M.MIN_SPAN_S) return null;
  const half = Math.floor(n / 2);
  const mid = (list) => { const k = list.length; return { x: list.reduce((a, f) => a + f.x, 0) / k, z: list.reduce((a, f) => a + f.z, 0) / k, t: list.reduce((a, f) => a + f.t, 0) / k, k }; };
  const a = mid(fixes.slice(0, half)), b = mid(fixes.slice(n - half));
  const acc = fixes.reduce((sum, f) => sum + f.acc, 0) / n;
  const span = (b.t - a.t) / 1000;
  return span > 0 ? Math.max(0, hyp(a, b) - M.NOISE * acc * Math.sqrt(1 / a.k + 1 / b.k)) / span : null;
}

// 빠르기 → 'still' | 'walk' | 'ride'. 걷기와 타기 사이의 애매한 빠르기는 null(판정을 바꾸지 않는다).
export function verdict(speed, M = MOTION) {
  if (speed == null) return null;
  if (speed < M.STILL) return 'still';
  if (speed <= M.WALK_MAX) return 'walk';
  if (speed >= M.RIDE_MIN) return 'ride';
  return null;
}

// 위치를 하나씩 넣으면 지금 무엇을 하는지 돌려준다.
// push(fix) → { mode: 'unknown' | 'still' | 'walk' | 'ride', speed, moved, why }
//   why: 'ok'(자리를 옮긴다) · 'gap'(오래 끊겼다 이어짐: 자리는 옮기되 다시 모은다) · 'accuracy'(정확도가 나빠 옮기지 않는다) · 'spike'(튄 값이라 옮기지 않는다)
//   moved가 true일 때만 내 자리를 옮긴다.
export function createTracker(M = MOTION) {
  let win = []; // 최근의 좋은 위치들
  let mode = 'unknown';
  let pending = null; // { mode, since }
  let suspect = null; // 튄 것으로 보고 미뤄 둔 위치
  let rough = 0; // 정확도가 나쁜 위치가 이어진 수
  let rodeAt = -Infinity; // 마지막으로 타고 있던 때
  const out = (why, moved, speed = null) => ({ mode, speed, moved, why, rough });
  const judge = (t) => {
    const speed = speedOf(win, M);
    const v = verdict(speed, M);
    if (mode === 'ride') rodeAt = t;
    if (!v || v === mode) { pending = null; return speed; }
    if (mode === 'unknown') { mode = v; pending = null; return speed; }
    if (!pending || pending.mode !== v) pending = { mode: v, since: t };
    const hold = mode === 'ride' ? (v === 'walk' ? M.RIDE_TO_WALK_S : M.RIDE_LEAVE_S)
      : v === 'walk' && (t - rodeAt) / 1000 < M.AFTER_RIDE_S ? M.WALK_AFTER_RIDE_S : M.HOLD_S;
    if ((t - pending.since) / 1000 >= hold) { mode = v; pending = null; }
    return speed;
  };
  return {
    get mode() { return mode; },
    get last() { return win[win.length - 1] || null; },
    reset() { win = []; mode = 'unknown'; pending = null; suspect = null; rough = 0; rodeAt = -Infinity; },
    push(fix) {
      if (!good(fix, M)) { rough += 1; return out('accuracy', false); }
      rough = 0;
      const last = win[win.length - 1];
      if (last && fix.t <= last.t) return out('ok', false);
      if (last) {
        const dt = (fix.t - last.t) / 1000;
        if (dt > M.MAX_GAP_S) {
          // 오래 끊겼다(화면을 껐거나 실내를 지났다): 그 사이의 빠르기는 모른다. 자리는 새 곳으로 옮기고 처음부터 다시 모은다.
          win = [fix]; pending = null; suspect = null;
          if (mode === 'walk' || mode === 'ride') mode = 'unknown';
          return out('gap', true);
        }
        if (hyp(fix, last) - (fix.acc + last.acc) > M.SPIKE * dt) {
          // 한 번 튄 값: 자리를 옮기지 않는다. 다음 위치도 그 근처면(정말 옮겨 간 것) 그때 옮긴다.
          if (suspect && hyp(fix, suspect) - (fix.acc + suspect.acc) <= M.SPIKE * Math.max(1, (fix.t - suspect.t) / 1000)) {
            win = [suspect, fix]; suspect = null; pending = null;
            if (mode === 'walk' || mode === 'ride') mode = 'unknown';
            return out('gap', true);
          }
          suspect = fix;
          return out('spike', false);
        }
      }
      suspect = null;
      win.push(fix);
      while (win.length > M.MIN_FIXES && (fix.t - win[0].t) / 1000 > M.WINDOW_S) win.shift();
      return out('ok', true, judge(fix.t));
    },
  };
}

// 점에서 꺾은선(들)까지의 가장 가까운 거리(m). lines: [[[x, z], …], …]
export function nearLines(x, z, lines) {
  let best = Infinity;
  for (const line of lines || []) {
    for (let i = 0; i + 1 < line.length; i += 1) {
      const [ax, az] = line[i], [bx, bz] = line[i + 1];
      const dx = bx - ax, dz = bz - az;
      const len = dx * dx + dz * dz;
      const u = len ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len)) : 0;
      const d = Math.hypot(x - ax - dx * u, z - az - dz * u);
      if (d < best) best = d;
    }
  }
  return best;
}

// 타고 있을 때의 이름. 모노레일 줄 위면 '모노레일', 그 밖에는 모른다('' — 화면은 "타는 중"이라고만 쓴다).
// 셔틀 · 버스는 길 자료에 노선 모양이 없어서 이름을 붙이지 않는다.
export function rideName(x, z, rails, M = MOTION) {
  return nearLines(x, z, rails) <= M.RAIL_NEAR ? '모노레일' : '';
}

// 화면에 쓰는 한 줄.
export function modeText(mode, ride = '') {
  return mode === 'ride' ? (ride ? `${ride} 타는 중` : '타는 중') : mode === 'walk' ? '걷는 중' : mode === 'still' ? '서 있음' : '';
}

// 꺾은선을 따라 처음부터 u(0 ~ 1)만큼 간 점과 그때의 방향. pts: [[x, z], …]
export function along(pts, u) {
  if (pts.length < 2) return { at: pts[0], dir: [0, 0] };
  const lens = [];
  let total = 0;
  for (let i = 1; i < pts.length; i += 1) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); lens.push(l); total += l; }
  let left = Math.max(0, Math.min(1, u)) * total;
  for (let i = 0; i < lens.length; i += 1) {
    if (left <= lens[i] || i === lens.length - 1) {
      const f = lens[i] ? Math.min(1, left / lens[i]) : 0;
      const a = pts[i], b = pts[i + 1];
      return { at: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], dir: [b[0] - a[0], b[1] - a[1]], meters: total };
    }
    left -= lens[i];
  }
  return { at: pts[pts.length - 1], dir: [0, 0], meters: total };
}

// ---- 지나온 길: { days: { 'YYYY-MM-DD': [[x, z, 초, 걸음(0 모름 · 1 걷기 · 2 타기), 끊김(1이면 앞 점과 잇지 않는다)?], …] }, cleared?: 지운 때(ms) }. 폰에만 남긴다.
// 오래된 날은 새 점을 적을 때만 지운다(trailAdd). 읽기만 할 때는 지우지 않는다: 날짜가 앞선 폰으로 지도를 열기만 해서 그동안의 길이 사라지면 안 된다.
export const dayKey = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const MODE_CODE = { walk: 1, ride: 2 };
const cleanTrail = (trail) => (trail && typeof trail === 'object' && trail.days && typeof trail.days === 'object' && !Array.isArray(trail.days) ? trail : { days: {} });

// 남겨 두는 가장 오래된 날: now(ms)의 날을 넣어 TRAIL_DAYS일.
export const trailKeepFrom = (now, M = MOTION) => { const d = new Date(now); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - (M.TRAIL_DAYS - 1)); return dayKey(d.getTime()); };
// 그보다 오래된 날을 지운다. 지운 날 수를 돌려준다. trail을 고쳐 쓴다.
export function trailPrune(trail, now, M = MOTION) {
  const from = trailKeepFrom(now, M);
  let n = 0;
  for (const k of Object.keys(trail.days)) if (k < from) { delete trail.days[k]; n += 1; }
  return n;
}

// 점 하나를 더한다(앞 점에서 TRAIL_STEP 넘게 움직였을 때만). 더했으면 true. trail을 고쳐 쓴다.
// cut이면 앞 점과 잇지 않는다(부스 번호로 자리를 맞춘 뒤의 첫 점: 그 사이는 걸은 길이 아니다).
export function trailAdd(trail, x, z, t, mode, M = MOTION, cut = false) {
  const days = trail.days;
  const key = dayKey(t);
  const list = (days[key] ||= []);
  const last = list[list.length - 1];
  if (last && Math.hypot(x - last[0], z - last[1]) < M.TRAIL_STEP) return false;
  list.push([Math.round(x * 10) / 10, Math.round(z * 10) / 10, Math.round(t / 1000), MODE_CODE[mode] || 0, ...(cut && last ? [1] : [])]);
  if (list.length > M.TRAIL_MAX) days[key] = list.filter((_, i) => i % 2 === 0 || i >= list.length - 200);
  trailPrune(trail, t, M);
  return true;
}

// 두 점 사이가 끊겼나: 오래 끊기고(MAX_GAP_S) 멀리 떨어졌으면(TRAIL_GAP_M) 그 사이는 모르는 길이라 잇지 않는다. 한자리에 오래 서 있던 것은 끊긴 것이 아니다.
// 끊김 표시가 달린 점(부스 번호로 맞춘 뒤의 첫 점)도 앞 점과 잇지 않는다.
const broken = (a, b, M) => b[4] === 1 || (b[2] - a[2] > M.MAX_GAP_S && Math.hypot(b[0] - a[0], b[1] - a[1]) > M.TRAIL_GAP_M);

// 그 날 길을 이어진 토막들로 나눈다(그릴 때 쓴다). [[[x, z], …], …] — 점이 둘 이상인 토막만.
export function trailRuns(list, M = MOTION) {
  const runs = [];
  let run = [];
  for (let i = 0; i < (list?.length || 0); i += 1) {
    if (i && broken(list[i - 1], list[i], M)) { if (run.length > 1) runs.push(run); run = []; }
    run.push([list[i][0], list[i][1]]);
  }
  if (run.length > 1) runs.push(run);
  return runs;
}

// 그 날 길의 요약: 점 · 걸은 거리 · 탄 거리(m) · 처음과 끝 때. 끊긴 곳은 거리에 넣지 않는다.
export function trailSummary(list, M = MOTION) {
  let walk = 0, ride = 0;
  for (let i = 1; i < (list?.length || 0); i += 1) {
    const a = list[i - 1], b = list[i];
    if (broken(a, b, M)) continue;
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (b[3] === 2) ride += d; else walk += d;
  }
  return { n: list?.length || 0, walk: Math.round(walk), ride: Math.round(ride), from: list?.[0]?.[2] || 0, to: list?.[list.length - 1]?.[2] || 0 };
}

// 저장된 것을 읽을 때: 꼴이 틀린 것은 빈 길로 본다.
// 지운 때(cleared)가 지금(now)보다 뒤면 믿지 않고 버린다: 폰 날짜를 앞으로 돌린 채 지우고 되돌린 폰에서, 그 날짜가 올 때까지 새 길이 "지우기 전의 점"으로 버려지지 않게.
export function readTrail(raw, now = Date.now()) {
  const t = cleanTrail(raw);
  for (const [k, list] of Object.entries(t.days)) if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || !Array.isArray(list)) delete t.days[k]; else t.days[k] = list.filter((p) => Array.isArray(p) && p.slice(0, 3).every(Number.isFinite));
  if (!Number.isFinite(t.cleared) || t.cleared > now) delete t.cleared;
  return t;
}
