// 지도 아래에서 올라오는 판 하나(R74): 높이 셋 — 살짝(한 줄) · 반 · 거의 다. 늘 지도 아래에 있고, 지도는 판이 덮지 않는 곳에서 그대로 눌리고 끌린다.
// 담는 것은 둘이다: 바탕(지도 보기 · 다음 갈 곳 · 길 안내)과 카드(회사 · 홀 · 찾은 결과). 카드를 닫으면(×) 바탕의 한 줄로 돌아간다.
// 상태 이름: closed = 바탕의 한 줄(카드 없음) · peek = 카드의 한 줄 · half = 반 · full = 거의 다.
// 판은 손끝을 따라 움직이고(손잡이 · 머리 줄, 반 높이에서는 속 글도), 놓은 빠르기로 설 높이를 정한다. 거의 다 올렸을 때만 속 글이 굴러가고, 맨 위에서 아래로 끌면 판이 내려간다.
// 높이를 바꾸지 않고 transform으로만 움직인다(가장 큰 높이로 한 번 놓고 아래로 밀어 둔다).

import { cross, el } from './dom.js';

const FLICK = 0.45; // px/ms. 이보다 빠르게 놓으면 그 쪽의 다음 높이로 간다
const SLOP = 6;

// 놓은 높이 h와 빠르기 v(위로 +)에서 설 높이를 고른다. stops: [[이름, px]] 낮은 것부터. 화면과 따로 두어 Node에서도 시험한다.
export function restAt(h, v, stops) {
  if (Math.abs(v) > FLICK) {
    const next = v > 0 ? stops.find(([, px]) => px > h + 1) : [...stops].reverse().find(([, px]) => px < h - 1);
    return (next || (v > 0 ? stops[stops.length - 1] : stops[0]))[0];
  }
  return stops.reduce((best, s) => (Math.abs(s[1] - h) < Math.abs(best[1] - h) ? s : best))[0];
}

// opts: { onClose(), onChange(state), top() → 판이 거의 다 올라왔을 때 위에 남길 px, onPlace(px) → 판 위를 타는 것(단추 · 출처 줄)을 같은 만큼 옮기게 알린다 }
export function createSheet(host, { onClose, onChange, top, onPlace } = {}) {
  const head = el('div', { class: 'sheet-head' });
  const body = el('div', { class: 'sheet-body', id: 'map-sheet-body' });
  const grip = el('button', { class: 'sheet-grip', type: 'button', 'aria-label': '판 높이 바꾸기', 'aria-expanded': 'false', 'aria-controls': 'map-sheet-body' }, el('span', { class: 'sheet-bar', 'aria-hidden': 'true' }));
  // 화면 읽개에게: 카드가 올라오면 그 이름을 한 번 읽어 준다(초점은 옮기지 않는다. 지도를 보던 손을 뺏지 않게).
  const said = el('p', { class: 'sr-only', role: 'status' });
  // 닫기(×)는 카드만 닫는다. 길 안내를 끝내는 것은 판의 "끝내기"다.
  const shut = el('button', { class: 'sheet-close', type: 'button', 'aria-label': '카드 닫기', hidden: true, onclick: () => close() }, cross());
  const node = el('section', { class: 'sheet', role: 'region', 'aria-label': '지도 아래 판' }, grip, shut, head, body, said);
  let state = 'closed';
  let kind = 'menu';
  let menuBody = [];
  let now = 0; // 지금 보이는 높이(px)

  const still = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
  const hostH = () => host.clientHeight || 600;
  // 한 줄 높이: 손잡이 + 머리 줄(바탕) 또는 카드의 이름 줄. 글자 크기를 따라가게 재서 정한다.
  function peekOf() {
    const g = grip.offsetHeight || 28;
    if (kind === 'menu') return Math.max(64, g + (head.offsetHeight || 36));
    const title = body.querySelector('.card-head h2, .card h2');
    const where = body.querySelector('.card-where');
    return Math.max(72, g + (title ? title.offsetHeight + (where ? where.offsetHeight + 4 : 0) + 14 : 44));
  }
  function sizes() {
    const H = hostH();
    const full = Math.max(240, H - (top ? top() : 76));
    // 바탕의 한 줄(다음 갈 곳 · 길 안내)은 단추까지 다 보이게 선다(눕힌 폰은 낮아서 120px를 남기면 「다음 · 끝내기」가 탭 줄 밑으로 들어간다). 카드의 한 줄은 이름만이라 120px를 남긴다.
    const peek = Math.min(peekOf(), kind === 'menu' ? full : Math.max(64, full - 120));
    const half = Math.round(Math.max(Math.min(peek + 80, (peek + full) / 2), Math.min(Math.max(H * 0.5, 280), 440, full - 40)));
    return { closed: peek, peek, half, full };
  }
  const heightOf = (s) => sizes()[s];
  // 판을 px만큼 보이게 놓는다. 끄는 동안에는 처음에 잰 높이(full)를 받아 쓰고 다시 재지 않는다(장면마다 재고 쓰기를 섞지 않는다).
  let fullSet = 0;
  function place(px, full = sizes().full) {
    now = px;
    if (full !== fullSet) { fullSet = full; node.style.height = `${full}px`; }
    node.style.transform = `translate3d(0, ${Math.max(0, full - px).toFixed(1)}px, 0)`;
    onPlace?.(px);
  }
  function setState(next, { quiet = false } = {}) {
    const was = state;
    state = kind === 'menu' && next === 'peek' ? 'closed' : kind !== 'menu' && next === 'closed' ? 'peek' : next;
    node.dataset.state = state;
    node.dataset.kind = kind;
    host.dataset.sheet = state;
    grip.setAttribute('aria-expanded', state === 'half' || state === 'full' ? 'true' : 'false');
    node.classList.toggle('still', still());
    // 내려갈 때는 올라올 때보다 짧게.
    node.classList.toggle('down', heightOf(state) < now);
    place(heightOf(state));
    if (state !== 'full') body.scrollTop = 0;
    // 한 줄만 보일 때 바탕의 속(지도 보기 · 내 위치)은 화면 밖이다. 자판 초점과 화면 읽개가 안 보이는 단추로 들어가지 않게 잠근다(손잡이를 누르면 열린다).
    body.inert = kind === 'menu' && state === 'closed';
    if (!quiet) onChange?.(state, was);
  }
  // 바탕(지도 보기)의 머리 줄과 속.
  function setMenu(headKids, bodyKids) {
    head.replaceChildren(...[].concat(headKids).filter(Boolean));
    menuBody = [].concat(bodyKids).filter(Boolean);
    if (kind === 'menu') body.replaceChildren(...menuBody);
  }
  // 카드를 올린다. 아직 안 보이던 카드는 맨 위부터 보인다. as: 'card'(회사 · 홀) | 'find'(찾은 결과)
  function open(children, next = 'half', as = 'card') {
    kind = as;
    head.hidden = true;
    shut.hidden = false;
    body.replaceChildren(...[].concat(children).filter(Boolean));
    setState(next === 'closed' ? 'half' : next);
    body.scrollTop = 0;
    const title = body.querySelector('h2');
    said.textContent = as === 'find' ? '찾은 결과가 판에 올라왔어요.' : title ? `${title.textContent} 카드가 열렸어요.` : '';
  }
  // 카드를 닫고 바탕의 한 줄로 돌아간다.
  function close() {
    const had = kind !== 'menu';
    // 닫히는 카드 안에 초점이 있었으면 손잡이로 옮긴다(초점이 사라지지 않게).
    const held = had && node.contains(document.activeElement) && document.activeElement !== grip;
    kind = 'menu';
    head.hidden = false;
    shut.hidden = true;
    if (had) body.replaceChildren(...menuBody);
    setState('closed');
    if (had) said.textContent = '';
    if (held) grip.focus({ preventScroll: true });
    if (had) onClose?.();
  }
  // 손잡이를 누르면 한 단계: 한 줄 → 반 → 거의 다 → 반.
  grip.addEventListener('click', () => { if (dragged) return; setState(state === 'half' ? 'full' : 'half'); });

  // ---- 끌기: 판이 손끝을 따라온다.
  let drag = null;
  let dragged = false;
  const stopsNow = () => { const s = sizes(); return kind === 'menu' ? [['closed', s.closed], ['half', s.half], ['full', s.full]] : [['peek', s.peek], ['half', s.half], ['full', s.full]]; };
  function begin(y, src = 'pointer') { drag = { y0: y, h0: now, moved: false, src, size: sizes(), samples: [{ t: performance.now(), y }] }; dragged = false; }
  function move(y) {
    if (!drag) return false;
    const dy = y - drag.y0;
    if (!drag.moved) { if (Math.abs(dy) < SLOP) return false; drag.moved = true; dragged = true; node.classList.add('drag'); }
    const { peek, full } = drag.size;
    let h = drag.h0 - dy;
    // 끝을 넘으면 덜 따라온다.
    if (h > full) h = full + (h - full) * 0.25;
    if (h < peek) h = peek - (peek - h) * 0.35;
    place(Math.max(40, h), full);
    drag.samples.push({ t: performance.now(), y });
    if (drag.samples.length > 12) drag.samples.shift();
    return true;
  }
  function end() {
    if (!drag) return;
    const d = drag;
    drag = null;
    node.classList.remove('drag');
    if (!d.moved) return;
    const t = performance.now();
    const last = d.samples[d.samples.length - 1];
    let first = last;
    for (let i = d.samples.length - 1; i >= 0 && t - d.samples[i].t <= 100; i -= 1) first = d.samples[i];
    const v = t - last.t > 60 || last.t === first.t ? 0 : -(last.y - first.y) / (last.t - first.t);
    setState(restAt(now, v, stopsNow()));
    setTimeout(() => { dragged = false; }, 0);
  }
  // 손잡이 · 머리 줄은 늘, 속 글은 판이 거의 다 올라오기 전까지 판을 끈다(그때는 속 글이 굴러가지 않는다).
  const grabs = (ev) => !ev.target.closest('input, textarea, select') && (grip.contains(ev.target) || head.contains(ev.target) || (body.contains(ev.target) && state !== 'full'));
  node.addEventListener('pointerdown', (ev) => { if (ev.pointerType === 'mouse' && ev.button !== 0) return; if (grabs(ev)) begin(ev.clientY); });
  node.addEventListener('pointermove', (ev) => {
    if (!drag || (ev.pointerType === 'mouse' && ev.buttons === 0)) return;
    const was = drag.moved;
    if (move(ev.clientY) && !was) { try { node.setPointerCapture(ev.pointerId); } catch { /* 만든 이벤트는 붙잡지 못한다 */ } }
  });
  // 속 글에서 시작한 당겨 내리기(아래 touch)는 브라우저가 pointer를 거둬 가도(pointercancel) 끊기지 않게 따로 끝낸다.
  const lift = () => { if (drag?.src === 'pointer') end(); };
  node.addEventListener('pointerup', lift);
  node.addEventListener('pointercancel', lift);
  // 끌고 난 뒤의 click은 판 속 단추에 닿지 않게 막는다.
  node.addEventListener('click', (ev) => { if (dragged && !grip.contains(ev.target)) { ev.stopPropagation(); ev.preventDefault(); } }, true);
  // 거의 다 올린 판: 속 글이 맨 위일 때 아래로 끌면 판이 내려간다(그 밖에는 속 글이 굴러간다).
  let pull = null;
  body.addEventListener('touchstart', (ev) => { pull = state === 'full' && body.scrollTop <= 0 && ev.touches.length === 1 ? { y: ev.touches[0].clientY, on: false } : null; }, { passive: true });
  body.addEventListener('touchmove', (ev) => {
    if (!pull) return;
    const y = ev.touches[0].clientY;
    // 위로 가면 속 글이 굴러가게 손을 뗀다. 아래로 가면 첫 움직임부터 브라우저의 굴리기를 막고(뒤에는 못 막는다) 판을 끈다.
    if (!pull.on && y - pull.y < -2) { pull = null; return; }
    if (ev.cancelable) ev.preventDefault();
    if (!pull.on) { if (y - pull.y < SLOP) return; pull.on = true; begin(pull.y, 'touch'); }
    move(y);
  }, { passive: false });
  const drop = () => { if (pull?.on) end(); pull = null; };
  body.addEventListener('touchend', drop);
  body.addEventListener('touchcancel', drop);

  // 바퀴 · 트랙패드 · 아이폰 미러링의 쓸기는 손가락(pointer)이 아니라 바퀴 스크롤로 온다(touch-action으로 못 막는다).
  // 판 속 글이 더 굴러갈 수 있으면 그대로 두고, 아니면 페이지로 넘기지 않는다(화면 전체가 밀리지 않게).
  // 손잡이 · 머리 줄 위에서는 쓴 쪽으로 판을 한 단계 옮긴다(아래로: 거의 다 → 반 → 한 줄, 위로: 한 단계 위).
  let wheel = { sum: 0, at: 0, done: false };
  node.addEventListener('wheel', (ev) => {
    if (ev.ctrlKey || Math.abs(ev.deltaX) > Math.abs(ev.deltaY)) return;
    const inBody = body.contains(ev.target) && state === 'full';
    if (inBody && (ev.deltaY < 0 ? body.scrollTop > 0 : body.scrollTop + body.clientHeight < body.scrollHeight - 1)) return;
    ev.preventDefault();
    if (inBody) return;
    const t = performance.now();
    if (t - wheel.at > 250) wheel = { sum: 0, at: t, done: false };
    wheel.at = t;
    if (wheel.done) return;
    wheel.sum += ev.deltaMode === 1 ? ev.deltaY * 16 : ev.deltaY;
    if (Math.abs(wheel.sum) < 80) return;
    wheel.done = true;
    if (wheel.sum > 0) setState(state === 'half' ? 'full' : state === 'full' ? 'full' : 'half'); else setState(state === 'full' ? 'half' : 'closed');
  }, { passive: false });
  node.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') { if (kind !== 'menu') close(); else if (state !== 'closed') setState('closed'); } });
  // 판 속 적는 칸에 들어가면 자판에 가리지 않게, 자판(Tab)으로 판 속 단추에 들어가면 그 단추가 보이게 거의 다 올린다. 손가락으로 누른 단추는 올리지 않는다.
  body.addEventListener('focusin', (ev) => { if (state !== 'full' && (ev.target.matches?.('input, textarea') || ev.target.matches?.(':focus-visible'))) setState('full'); });
  // 화면 크기 · 머리 줄의 글이 바뀌면 지금 상태의 높이를 다시 잰다.
  const refit = () => { if (!drag) { node.classList.add('drag'); place(heightOf(state)); requestAnimationFrame(() => node.classList.remove('drag')); } };
  host.addEventListener('resize-sheet', refit);

  node.dataset.state = state;
  node.dataset.kind = kind;
  host.dataset.sheet = state;
  return {
    node, head, open, close, setState, setMenu, refit,
    state: () => state,
    kind: () => kind,
    // 지금 서 있는(설) 높이 · 카드가 반쯤 올라왔을 때의 높이 · 높이 셋.
    height: () => heightOf(state),
    expectedHeight: () => sizes().half,
    sizes,
  };
}
