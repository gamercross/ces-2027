// 지도 손짓(R74): 손가락 입력 → 카메라. 2D(SVG) · 3D(캔버스)가 같이 쓴다. 화면을 그리지 않고 카메라만 바꾼다(그리기는 맡긴 쪽이 한 프레임에 한 번).
//   한 손가락 끌기 = 옮기기(잡은 땅이 손끝을 따라온다) · 떼면 미끄러지다 멈춤(다시 대면 바로 멈춤)
//   두 손가락 = 가운데 점을 붙잡고 벌리기 · 돌리기(8도쯤 돌려야 시작, 북쪽 7도 안에서 떼면 북쪽에 붙음) · 나란히 위아래로 기울이기(3D)
//   두 번 톡 = 한 단계 확대 · 두 번 톡하고 누른 채 위아래 = 한 손 확대 · 축소 · 두 손가락 톡 = 한 단계 축소 · 톡 = 고르기
// 카메라: { x, z, k, rot, tilt }. (x, z)는 화면의 기준점(anchor, 보이는 자리의 가운데)에 오는 땅의 점(미터), k는 1미터가 몇 px인지,
//   rot은 돌린 각(라디안, 0이 북쪽 위), tilt는 기울인 각(0이 위에서 본 모습). 땅은 평면이고 멀고 가까움이 없는 투영이라 셈이 정확하다.
// 셈(groundAt · hold · rubber · flingOf)은 화면 없이 Node에서도 시험한다(scripts/smoke.mjs).

export const TAP_PX = 10;        // 이만큼 움직이기 전에는 끌기가 아니다
export const TAP_MS = 250;       // 이보다 오래 누르고 있었으면 조금만(HOLD_PX) 움직여도 끌기다
const HOLD_PX = 4;
const LONG_MS = 700;             // 이보다 오래 누른 것은 톡이 아니다
const DOUBLE_MS = 300;           // 두 번 톡: 첫 톡을 뗀 뒤 이 안에 다시 댄다
const DOUBLE_PX = 40;
const TWO_TAP_MS = 320;          // 두 손가락 톡: 둘을 대고 이 안에 뗀다
export const ROT_START = (8 * Math.PI) / 180;   // 이만큼 돌려야 돌리기가 시작된다
export const NORTH_SNAP = (7 * Math.PI) / 180;  // 북쪽에서 이 안에 떼면 북쪽에 붙는다
const FLING_MS = 100;            // 떼기 직전 이 동안의 빠르기를 쓴다
const FLING_MIN = 0.18;          // px/ms. 이보다 느리게 떼면 미끄러지지 않는다
const FLING_MAX = 4;
const FLING_IDLE = 60;           // 떼기 전 이만큼(ms) 멈춰 있었으면 미끄러지지 않는다
const TAU = 320;                 // 미끄러짐이 줄어드는 때(ms). 간 거리 = 빠르기 × TAU
const TILT_PER_PX = 0.0065;      // 두 손가락을 1px 올리면 기울어지는 각(라디안)
const DZOOM_PX = 110;            // 한 손 확대: 이만큼 내리면 두 배

export const rotate = (x, z, a) => { const c = Math.cos(a), s = Math.sin(a); return [x * c - z * s, x * s + z * c]; };
const squash = (cam) => Math.max(0.2, Math.cos(cam.tilt || 0)); // 기울이면 화면의 위아래가 이만큼 눌린다
export const normAngle = (a) => { let r = a % (2 * Math.PI); if (r > Math.PI) r -= 2 * Math.PI; if (r <= -Math.PI) r += 2 * Math.PI; return r; };

// 화면의 한 점(sx, sy) 아래에 있는 땅의 점.
export function groundAt(cam, anchor, sx, sy) {
  const [dx, dz] = rotate((sx - anchor[0]) / cam.k, (sy - anchor[1]) / (cam.k * squash(cam)), -cam.rot);
  return [cam.x + dx, cam.z + dz];
}
// 땅의 한 점이 화면에 놓이는 자리.
export function screenOf(cam, anchor, wx, wz) {
  const [rx, rz] = rotate(wx - cam.x, wz - cam.z, cam.rot);
  return [anchor[0] + rx * cam.k, anchor[1] + rz * cam.k * squash(cam)];
}
// 땅의 점 (wx, wz)가 화면의 (sx, sy)에 오게 카메라를 옮긴다(크기 · 방향 · 기울기는 그대로).
export function hold(cam, anchor, wx, wz, sx, sy) {
  const [dx, dz] = rotate((sx - anchor[0]) / cam.k, (sy - anchor[1]) / (cam.k * squash(cam)), -cam.rot);
  return { ...cam, x: wx - dx, z: wz - dz };
}
// 끝(lo ~ hi)을 넘으면 덜 따라온다: 넘은 만큼의 절반쯤으로 시작해 give에서 멈춘다(당겨졌다가 되돌아오는 느낌).
export function rubber(v, lo, hi, give) {
  if (v < lo) { const d = (lo - v) * 0.55; return lo - (give * d) / (d + give); }
  if (v > hi) { const d = (v - hi) * 0.55; return hi + (give * d) / (d + give); }
  return v;
}
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
// 떼는 순간의 빠르기(px/ms). samples: [{ t, x, y }] (오래된 것부터). 느리거나, 떼기 전에 멈춰 있었으면 [0, 0].
export function flingOf(samples, now) {
  const last = samples[samples.length - 1];
  if (!last || now - last.t > FLING_IDLE) return [0, 0];
  let first = last;
  for (let i = samples.length - 1; i >= 0 && now - samples[i].t <= FLING_MS; i -= 1) first = samples[i];
  const dt = last.t - first.t;
  if (dt < 12) return [0, 0];
  let vx = (last.x - first.x) / dt, vy = (last.y - first.y) / dt;
  const v = Math.hypot(vx, vy);
  if (v < FLING_MIN) return [0, 0];
  if (v > FLING_MAX) { vx *= FLING_MAX / v; vy *= FLING_MAX / v; }
  return [vx, vy];
}
// 카메라를 한계 안으로: 가운데는 지도 상자 안, 크기 · 기울기는 범위 안.
export function inside(cam, L) {
  return { ...cam, x: clamp(cam.x, L.box[0], L.box[2]), z: clamp(cam.z, L.box[1], L.box[3]), k: clamp(cam.k, L.kMin, L.kMax), tilt: clamp(cam.tilt || 0, 0, L.tiltMax || 0) };
}
const easeOut = (t) => 1 - (1 - t) ** 3;
const same = (a, b) => Math.abs(a.x - b.x) * a.k < 0.5 && Math.abs(a.z - b.z) * a.k < 0.5 && Math.abs(a.k / b.k - 1) < 0.002 && Math.abs(normAngle(a.rot - b.rot)) < 0.002 && Math.abs((a.tilt || 0) - (b.tilt || 0)) < 0.002;

// el: 손짓을 받는 것(svg · canvas).
// api: { get() → cam, set(cam), anchor() → [x, y](el 안의 px), limits() → { box, kMin, kMax, tiltMax, turn },
//        draw(), onStart?(), onSettle?(), onTap?(clientX, clientY, target), accept?(ev) }
export function attachFeel(el, api) {
  const pts = new Map();   // pointerId → { x, y, x0, y0 } (el 안의 px)
  let mode = 'idle';       // idle | wait(한 손가락, 아직 안 움직임) | pan | dzoom(한 손 확대) | two
  let rect = null;
  let start = null;        // 첫 손가락: { x, y, t, target, cx, cy, armed(두 번째 톡인가), kind }
  let grab = null;         // 한 손가락이 잡은 땅의 점
  let two = null;
  let dz = null;           // 한 손 확대: { w, s, k0, y0 }
  let samples = [];
  let lastTap = null;
  let tapTimer = 0;
  let twoTap = null;
  let turned = false;      // 이번 손짓에서 돌렸나(떼면 북쪽에 붙을지 본다)
  let raf = 0, anim = 0, wheelTimer = 0;
  let active = false;
  let swallowUntil = 0;
  let goalK = 0;           // 가고 있는 크기(단추를 이어 누르면 여기서 이어 간다)
  let sliding = false;     // 손을 뗀 뒤 미끄러지는 중인가(이때 댄 손가락은 멈추기만 하고 톡으로 세지 않는다)

  const still = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
  const paint = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; api.draw(); }); };
  const begin = () => { if (!active) { active = true; api.onStart?.(); } };
  const settle = () => { if (active) { active = false; api.onSettle?.(); } };
  const stop = () => { const was = !!anim && sliding; if (anim) { cancelAnimationFrame(anim); anim = 0; } goalK = 0; sliding = false; return was; };
  const local = (ev) => { const r = rect || el.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; };
  const accept = (ev) => (api.accept ? api.accept(ev) : true);
  const soft = (cam) => { const L = api.limits(); const give = 90 / cam.k; return { ...cam, x: rubber(cam.x, L.box[0], L.box[2], give), z: rubber(cam.z, L.box[1], L.box[3], give) }; };

  // 부드럽게 옮긴다. to.pin = { w: [x, z], s: [sx, sy] }가 있으면 그 땅의 점을 그 화면 자리에 붙잡은 채로(확대할 때 그 자리가 안 움직이게).
  function animateTo(to, ms = 320) {
    stop();
    begin();
    const from = api.get();
    const turn = normAngle((to.rot ?? from.rot) - from.rot);
    const goal = { x: to.x ?? from.x, z: to.z ?? from.z, k: to.k ?? from.k, rot: from.rot + turn, tilt: to.tilt ?? (from.tilt || 0) };
    const at = (e) => {
      let cam = { x: from.x + (goal.x - from.x) * e, z: from.z + (goal.z - from.z) * e, k: from.k * (goal.k / from.k) ** e, rot: from.rot + turn * e, tilt: (from.tilt || 0) + (goal.tilt - (from.tilt || 0)) * e };
      if (to.pin) cam = hold(cam, api.anchor(), to.pin.w[0], to.pin.w[1], to.pin.s[0], to.pin.s[1]);
      return cam;
    };
    if (still() || ms <= 0) { api.set(at(1)); api.draw(); settle(); return; }
    goalK = goal.k;
    const t0 = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - t0) / ms);
      api.set(at(easeOut(t)));
      api.draw();
      if (t < 1) anim = requestAnimationFrame(step); else { anim = 0; goalK = 0; settle(); }
    };
    anim = requestAnimationFrame(step);
  }
  // 화면의 한 점을 붙잡고 factor배로(1보다 크면 가까이).
  function zoomBy(factor, sx, sy, ms = 260) {
    const cam = api.get(), a = api.anchor(), L = api.limits();
    // 가운데를 붙잡는 확대(단추)를 이어 누르면 가던 크기에서 이어 간다.
    if (sx == null) { const k1 = clamp((anim && goalK ? goalK : cam.k) * factor, L.kMin, L.kMax); animateTo({ k: k1 }, ms); return; }
    const s = [sx ?? a[0], sy ?? a[1]];
    const w = groundAt(cam, a, s[0], s[1]);
    const k = clamp(cam.k * factor, L.kMin, L.kMax);
    const end = inside(hold({ ...cam, k }, a, w[0], w[1], s[0], s[1]), L);
    // 끝에 걸리지 않으면 그 자리를 붙잡은 채 가고, 걸리면 끝 자리로 곧게 간다.
    if (same(end, hold({ ...cam, k }, a, w[0], w[1], s[0], s[1]))) animateTo({ k, pin: { w, s } }, ms); else animateTo(end, ms);
  }
  // 손을 뗀 뒤: 한계 밖이면 되돌아오고(당겨졌다가 되돌아옴), 북쪽 가까이면 북쪽에 붙고, 빠르게 뗐으면 미끄러진다.
  function finish(vx = 0, vy = 0) {
    const cam = api.get(), L = api.limits();
    const goal = inside(cam, L);
    if (turned && Math.abs(normAngle(cam.rot)) < NORTH_SNAP) goal.rot = 0;
    turned = false;
    if (!same(goal, cam)) { animateTo(goal, 260); return; }
    if ((vx || vy) && !still()) { glide(vx, vy); return; }
    settle();
  }
  function glide(vx, vy) {
    sliding = true;
    let last = performance.now();
    const step = (now) => {
      const dt = Math.min(40, Math.max(1, now - last));
      last = now;
      const f = Math.exp(-dt / TAU);
      const dx = vx * TAU * (1 - f), dy = vy * TAU * (1 - f);
      vx *= f; vy *= f;
      const cam = api.get(), a = api.anchor(), L = api.limits();
      const [wx, wz] = groundAt(cam, a, a[0] - dx, a[1] - dy);
      const next = { ...cam, x: clamp(wx, L.box[0], L.box[2]), z: clamp(wz, L.box[1], L.box[3]) };
      const stuck = Math.abs(next.x - cam.x) * cam.k < 0.05 && Math.abs(next.z - cam.z) * cam.k < 0.05;
      api.set(next);
      api.draw();
      if (Math.hypot(vx, vy) < 0.02 || stuck) { anim = 0; sliding = false; settle(); } else anim = requestAnimationFrame(step);
    };
    anim = requestAnimationFrame(step);
  }

  const startTwo = () => {
    const [a, b] = [...pts.values()];
    const cam = api.get();
    const mid = [(a.x + b.x) / 2, (a.y + b.y) / 2];
    const L = api.limits();
    two = { dist0: Math.hypot(a.x - b.x, a.y - b.y) || 1, ang0: Math.atan2(b.y - a.y, b.x - a.x), w: groundAt(cam, api.anchor(), mid[0], mid[1]), k0: cam.k, rot0: cam.rot, tilt0: cam.tilt || 0, y0: mid[1], a0: [a.x, a.y], b0: [b.x, b.y], kind: L.tiltMax > 0 ? null : 'free', turning: false, base: 0 };
  };
  function moveTwo() {
    const [a, b] = [...pts.values()];
    const L = api.limits();
    const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
    const mid = [(a.x + b.x) / 2, (a.y + b.y) / 2];
    if (two.kind === null) {
      // 3D: 처음 조금 움직인 것으로 가른다. 둘이 나란히 위나 아래로 가면 기울이기, 아니면 벌리기 · 돌리기 · 옮기기.
      const da = [a.x - two.a0[0], a.y - two.a0[1]], db = [b.x - two.b0[0], b.y - two.b0[1]];
      const ta = Math.hypot(...da), tb = Math.hypot(...db);
      if (Math.max(ta, tb) < TAP_PX) return;
      // 손가락마다 따로 알려 오니, 한쪽만 움직인 것처럼 보일 때는 조금 더 기다린다(나란히 가는 것을 벌리기로 잘못 보지 않게).
      if (Math.min(ta, tb) < 4 && Math.max(ta, tb) < 28) return;
      const upright = (d) => Math.abs(d[1]) > 3 && Math.abs(d[1]) > 1.5 * Math.abs(d[0]);
      const tilt = upright(da) && upright(db) && da[1] * db[1] > 0 && Math.abs(dist - two.dist0) < 0.12 * two.dist0 + 6;
      two.kind = tilt ? 'tilt' : 'free';
      // 벌리기 · 돌리기로 갈렸으면 처음 댄 자리부터 센 만큼 한 번에 따라간다(가운데 점이 손가락 사이에 그대로 있게).
    }
    const cam = api.get();
    if (two.kind === 'tilt') { api.set({ ...cam, tilt: clamp(two.tilt0 + (two.y0 - mid[1]) * TILT_PER_PX, 0, L.tiltMax) }); paint(); return; }
    const ratio = dist / two.dist0;
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    const d = normAngle(ang - two.ang0);
    // 벌리는 중이면 돌리기를 더 늦게 시작한다(벌리다가 지도가 도는 것을 막는다).
    if (!two.turning && L.turn !== false && Math.abs(d) > (Math.abs(Math.log(ratio)) > 0.18 ? 2 * ROT_START : ROT_START)) { two.turning = true; two.base = d; turned = true; }
    const k = Math.exp(rubber(Math.log(two.k0 * ratio), Math.log(L.kMin), Math.log(L.kMax), 0.3));
    const next = hold({ ...cam, k, rot: two.turning ? two.rot0 + (d - two.base) : two.rot0 }, api.anchor(), two.w[0], two.w[1], mid[0], mid[1]);
    api.set(soft(next));
    paint();
  }

  el.addEventListener('pointerdown', (ev) => {
    if (!accept(ev)) return;
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    const gliding = stop();
    clearTimeout(wheelTimer);
    if (!pts.size) rect = el.getBoundingClientRect();
    const [x, y] = local(ev);
    pts.set(ev.pointerId, { x, y, x0: x, y0: y });
    try { el.setPointerCapture(ev.pointerId); } catch { /* 만든 이벤트는 붙잡지 못한다. 그래도 된다 */ }
    const now = performance.now();
    if (pts.size === 1) {
      begin();
      const armed = !!lastTap && now - lastTap.t < DOUBLE_MS && Math.hypot(ev.clientX - lastTap.x, ev.clientY - lastTap.y) < DOUBLE_PX;
      if (armed) clearTimeout(tapTimer);
      start = { x, y, t: now, target: ev.target, cx: ev.clientX, cy: ev.clientY, armed, kind: ev.pointerType, gliding };
      grab = groundAt(api.get(), api.anchor(), x, y);
      samples = [{ t: now, x, y }];
      mode = 'wait';
      twoTap = null;
      if (gliding) paint();
    } else if (pts.size === 2) {
      clearTimeout(tapTimer);
      lastTap = null;
      // 두 손가락 톡: 첫 손가락이 아직 안 움직였을 때만 센다.
      twoTap = mode === 'wait' ? { t: now, ok: true, mid: [(start.x + x) / 2, (start.y + y) / 2] } : null;
      mode = 'two';
      startTwo();
    }
  });
  el.addEventListener('pointermove', (ev) => {
    const p = pts.get(ev.pointerId);
    if (!p) return;
    [p.x, p.y] = local(ev);
    const now = performance.now();
    if (twoTap && Math.hypot(p.x - p.x0, p.y - p.y0) > TAP_PX) twoTap.ok = false;
    if (mode === 'two' && pts.size === 2) { moveTwo(); return; }
    if (pts.size !== 1) return;
    if (mode === 'wait') {
      const far = Math.hypot(p.x - start.x, p.y - start.y);
      if (far < (now - start.t > TAP_MS ? HOLD_PX : TAP_PX)) return;
      if (start.armed) {
        // 두 번 톡하고 누른 채 끌기: 처음 댄 자리를 붙잡고 위아래로 확대 · 축소.
        mode = 'dzoom';
        dz = { w: grab, s: [start.x, start.y], k0: api.get().k, y0: start.y };
        lastTap = null;
      } else mode = 'pan';
    }
    if (mode === 'pan') {
      samples.push({ t: now, x: p.x, y: p.y });
      if (samples.length > 24) samples.shift();
      api.set(soft(hold(api.get(), api.anchor(), grab[0], grab[1], p.x, p.y)));
      paint();
    } else if (mode === 'dzoom') {
      const L = api.limits();
      const k = Math.exp(rubber(Math.log(dz.k0 * 2 ** ((p.y - dz.y0) / DZOOM_PX)), Math.log(L.kMin), Math.log(L.kMax), 0.3));
      api.set(soft(hold({ ...api.get(), k }, api.anchor(), dz.w[0], dz.w[1], dz.s[0], dz.s[1])));
      paint();
    }
  });
  const lift = (ev) => {
    const p = pts.get(ev.pointerId);
    if (!p) return;
    pts.delete(ev.pointerId);
    try { el.releasePointerCapture(ev.pointerId); } catch { /* 붙잡지 않았으면 놓을 것도 없다 */ }
    const now = performance.now();
    const cancelled = ev.type === 'pointercancel';
    swallowUntil = now + 400;
    if (pts.size === 1) {
      // 둘 가운데 하나를 뗐다: 남은 손가락이 그 자리의 땅을 다시 잡는다(튀지 않게).
      const [q] = [...pts.values()];
      grab = groundAt(api.get(), api.anchor(), q.x, q.y);
      samples = [{ t: now, x: q.x, y: q.y }];
      mode = 'pan';
      two = null;
      return;
    }
    if (pts.size) return;
    const was = mode;
    mode = 'idle';
    two = null;
    if (twoTap) {
      const { mid } = twoTap;
      const ok = twoTap.ok && !cancelled && now - twoTap.t < TWO_TAP_MS;
      twoTap = null;
      if (ok) { zoomBy(0.5, mid[0], mid[1]); return; }
    }
    if (cancelled) { finish(); return; }
    if (was === 'wait') {
      const held = now - start.t;
      if (start.gliding || held > LONG_MS) { finish(); return; }
      if (start.armed) {
        // 두 번 톡: 그 자리를 붙잡고 한 단계 확대.
        lastTap = null;
        zoomBy(2, start.x, start.y);
        return;
      }
      lastTap = { t: now, x: ev.clientX, y: ev.clientY };
      const { cx, cy, target } = start;
      // 손가락 톡은 두 번째 톡을 잠깐 기다렸다가 고른다(두 번 톡으로 확대하려다 카드가 열리지 않게). 마우스는 바로.
      if (start.kind === 'touch') { clearTimeout(tapTimer); tapTimer = setTimeout(() => { api.onTap?.(cx, cy, target); }, DOUBLE_MS); } else api.onTap?.(cx, cy, target);
      finish();
      return;
    }
    if (was === 'pan') { finish(...flingOf(samples, now)); return; }
    finish();
  };
  el.addEventListener('pointerup', lift);
  el.addEventListener('pointercancel', lift);
  // 손짓 뒤의 click은 막는다(톡은 위에서 onTap으로 넘겼다). 자판 · 화면 읽개가 낸 click은 그대로 지나간다.
  el.addEventListener('click', (ev) => { if (performance.now() < swallowUntil) { ev.stopPropagation(); ev.preventDefault(); } }, true);
  el.addEventListener('wheel', (ev) => {
    if (!accept(ev)) return;
    ev.preventDefault();
    stop();
    begin();
    rect = el.getBoundingClientRect();
    const [x, y] = local(ev);
    const cam = api.get(), a = api.anchor(), L = api.limits();
    const w = groundAt(cam, a, x, y);
    const step = clamp(ev.deltaMode === 1 ? ev.deltaY * 16 : ev.deltaY, -150, 150);
    const k = clamp(cam.k * Math.exp(-step * (ev.ctrlKey ? 0.008 : 0.0016)), L.kMin, L.kMax);
    api.set(inside(hold({ ...cam, k }, a, w[0], w[1], x, y), L));
    paint();
    clearTimeout(wheelTimer);
    wheelTimer = setTimeout(settle, 140);
  }, { passive: false });
  // 아이폰 사파리의 쪽 전체 확대 손짓이 지도 위에서 시작되지 않게.
  el.addEventListener('gesturestart', (ev) => ev.preventDefault());

  return {
    animateTo, zoomBy,
    stop: () => { const moving = !!anim; stop(); if (moving) settle(); },
    busy: () => pts.size > 0 || !!anim,
    touching: () => pts.size > 0,
  };
}
