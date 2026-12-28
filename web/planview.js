// 정식 배치도를 넣은 폰의 지도: 층 고르기 · 장소 표시(화장실 · 에스컬레이터 · 입구 …) · 가까운 곳 찾기 · 2D의 벽과 바닥.
// 회사보다 장소가 먼저다: 홀을 고르면 층 단추와 그 층에 무엇이 있는지가 위에 보이고, 부스는 옅게 뒤에 깔린다.
// 층은 건물마다 하나만 켠다. 고른 층의 것만 보인다. 배치도에 적혀 있지 않은 것은 「모름」이라고 쓴다(「없다」가 아니다).
// 3D는 같은 층 상태와 같은 표시(planmarks.js)를 받아 map3d.js가 그린다.

import { el } from './dom.js';
import { GROUPS, SPOT_KO, climbText, inRing, levelSpots, nearest, spotText, stackOf, stepsBetween } from './floorplan.js';
import { fmtDistance } from './nav.js';
import { familyOf, rideLabel } from './planmarks.js';

export const PLAN_W = 900;    // 이보다 가까이 보면(칸 너비, 미터) 배치도의 바닥 · 벽 · 부스를 그린다
const FINE_W = 420;           // 이보다 가까이 보면 계단 무늬 · 기둥 · 난간까지
const MORE_W = 620;           // 이보다 가까이 보면 먹을 곳 · 안내 · 타는 곳 표시까지(멀리서는 화장실 · 오르내리는 곳 · 입구만)
// 고른 층. 지도가 주소가 바뀔 때마다 다시 그려지니 지도 밖에 둔다(앱을 닫으면 사라진다).
const KEEP = { got: '', level: new Map(), pick: new Map(), stack: false }; // pick: 사람이 층 단추를 눌러 고른 층

// 층 상태: 어느 건물의 몇 층을 보고 있나.
export function floorState(plan) {
  if (KEEP.got !== plan.got) { KEEP.got = plan.got; KEEP.level.clear(); KEEP.pick.clear(); }
  // 처음 층: 1층이 있으면 1층, 없으면 이름 있는 부스가 가장 많은 층.
  const first = (b) => (b.levels.find((l) => l.lv === 1) || [...b.levels].sort((p, q) => named(q) - named(p))[0]).lv;
  const named = (l) => l.floors.reduce((n, id) => n + plan.floors.get(id).booths.filter((v) => v.name).length, 0);
  // 골라 둔 층이 이 배치도에 없으면(다른 배치도로 바꿔 넣음) 처음 층으로 돌아간다.
  const lv = (k) => { const b = plan.buildingOf.get(k), kept = KEEP.level.get(k); return !b ? null : b.levels.some((l) => l.lv === kept) ? kept : first(b); };
  const on = (id) => { const f = plan.floors.get(id); return !!f && lv(f.b) === f.lv; };
  const set = (b, level) => { const was = lv(b); KEEP.level.set(b, level); return was !== level; };
  return {
    lv, on, set,
    // 사람이 층 단추로 고른 층인가 · 지도에 한 번이라도 켜 둔 층인가(처음 층 그대로면 아니다). 층을 모르는 GPS 자리에 쓴다.
    pick: (b, level) => { KEEP.pick.set(b, level); return set(b, level); },
    // 3D에서 보고 있는 건물의 층을 위아래로 벌려 보나(앱을 닫으면 사라진다)
    stack: () => KEEP.stack, setStack: (yes) => { KEEP.stack = yes; },
    unpick: () => KEEP.pick.clear(), // 다음 곳으로 넘어가면 앞 걸음에서 누른 층은 지난 일이다(켜 둔 층은 그대로)
    picked: (id) => { const f = plan.floors.get(id); return !!f && KEEP.pick.get(f.b) === f.lv; },
    kept: (id) => { const f = plan.floors.get(id); return !!f && KEEP.level.get(f.b) === f.lv; },
    visible: () => [...plan.floors.values()].filter((f) => on(f.id)),
    // 이 장소(홀)의 층이 켜져 있나 · 켠다. 장소가 배치도에 없으면 늘 켜진 것으로 본다.
    placeOn: (k) => !plan.places.has(k) || plan.places.get(k).some(on),
    showPlace: (k) => { const ids = plan.places.get(k); if (!ids || ids.some(on)) return false; const f = plan.floors.get(ids[0]); return set(f.b, f.lv); },
    showFloor: (id) => { const f = plan.floors.get(id); return f ? set(f.b, f.lv) : false; },
  };
}

// 보이는 표시들(화면에 놓기 전): 켜진 층 · 확대 · 찾기 칩에 따라 고른다. box = 세계의 보이는 칸.
export function spotsFor(plan, state, { w, box, only, extra = [] }) {
  const kinds = only ? GROUPS.find((g) => g.k === only)?.kinds || [] : null;
  const far = new Set(['wc', 'esc', 'lift', 'stair', 'door', 'loop', 'loopd', 'rail']);
  const inBox = (s) => s.x > box[0] && s.x < box[2] && s.z > box[1] && s.z < box[3];
  const ok = (s) => (kinds ? kinds.includes(s.k) || (only === 'ride' && !!s.kind) : w <= MORE_W || far.has(familyOf(s.k)));
  return [...state.visible().flatMap((f) => f.spots), ...extra].filter((s) => inBox(s) && ok(s) && (s.k !== 'door' || s.text || w <= MORE_W));
}

// ---- 2D에 그리는 것
export function planLayers({ svg, T, plan, state }) {
  const ground = svg('g', { class: 'plan-ground' });          // 바닥 · 벽 · 문 (부스 칸 아래)
  const made = new Map();
  const d = (list, close) => list.map((p) => `M${p.map(([x, z]) => `${x} ${z}`).join('L')}${close ? 'Z' : ''}`).join('');
  // 줄의 굵기는 미터로 적는다(화면 px로 고정하면 손으로 밀 때 폰이 매번 다시 셈한다).
  const strokes = (list, color, width, extra = {}) => svg('path', { d: d(list), fill: 'none', stroke: color, 'stroke-width': width, 'stroke-linecap': 'round', ...extra });
  function nodeOf(f) {
    if (made.has(f.id)) return made.get(f.id);
    const base = svg('g', {},
      svg('path', { d: d(f.bg, true), fill: T.panel, 'fill-rule': 'nonzero', stroke: T.ink2, 'stroke-width': 0.7, 'data-k': f.places[0] }),
      // 자료에 회사가 없는 칸(빈 부스 · 주최 쪽 방)도 칸은 있다: 테만 그린다.
      svg('path', { class: 'plan-cells', d: d(f.booths.map((b) => b.ring), true), fill: 'none', stroke: T.plain, 'stroke-width': 0.25, 'pointer-events': 'none' }));
    const walls = svg('g', { 'pointer-events': 'none' }, strokes(f.lines('wall'), T.ink, 0.55), strokes(f.lines('glass'), T.accent, 0.4), strokes(f.lines('air'), T.ink2, 0.3, { 'stroke-dasharray': '1.6 1.2' }));
    const fine = svg('g', { 'pointer-events': 'none' },
      strokes(f.lines('door'), T.warn, 0.28), strokes(f.lines('step'), T.ink2, 0.2), strokes(f.lines('esc'), T.ink2, 0.28), strokes(f.lines('lift'), T.ink2, 0.35), strokes(f.lines('rail'), T.ink2, 0.22),
      svg('path', { d: f.cols.map(([x, z, r]) => `M${x - r} ${z - r}h${(2 * r).toFixed(1)}v${(2 * r).toFixed(1)}h${(-2 * r).toFixed(1)}Z`).join(''), fill: T.ink2, 'fill-opacity': 0.5 }));
    const node = svg('g', { 'data-floor': f.id }, base, walls, fine);
    made.set(f.id, { node, walls, fine });
    return made.get(f.id);
  }
  let key = '';
  return {
    ground,
    // 켜진 층 가운데 보이는 것만 붙인다. 멀리 보면 아무것도 붙이지 않는다.
    drawGround(w, box) {
      const list = w >= PLAN_W ? [] : state.visible().filter((f) => f.box[2] > box[0] && f.box[0] < box[2] && f.box[3] > box[1] && f.box[1] < box[3]);
      const fine = w <= FINE_W;
      const now = `${list.map((f) => f.id).join()}|${fine}`;
      if (now === key) return;
      key = now;
      ground.replaceChildren(...list.map((f) => { const m = nodeOf(f); m.fine.setAttribute('display', fine ? 'inline' : 'none'); return m.node; }));
    },
  };
}
// 이름표의 짧은 글: 낱말 가운데서 끊지 않는다. 짧아지지 않으면 빈 목록(자리가 없으면 안 놓는다).
export const tagAlts = (text) => { const cut = [text.replace(/\(.*$/, '').trim(), text.split('/')[0].trim(), text.split(/ [&·] /)[0].trim()].filter((t) => t && t.length < text.length); return [...new Set(cut)].sort((a, b) => b.length - a.length); };
export const sayOf = (plan, s) => (s.kind ? s.text : spotText(plan, s));
// 표시 옆에 붙는 짧은 글: 오르내리는 곳은 가는 층, 가까이서는 화장실의 이름까지.
export function markLabel(plan, m, w) {
  if (['esc', 'lift', 'stair', 'bridge'].includes(m.fam)) { const s = m.spots.find((v) => v.to?.length || v.k === 'bridge'); return s ? spotText(plan, s).replace(/^(에스컬레이터|승강기|계단) · /, '') : ''; }
  if (m.spots[0].kind) return rideLabel(m);
  if (w > 260 || m.fam === 'door') return '';
  return m.fam === 'wc' ? (m.kinds.length === 1 ? SPOT_KO[m.kinds[0]] : `화장실 ${m.kinds.map((k) => ({ wcw: '여', wcm: '남', wca: '모두', wcf: '가족', wc: '' }[k])).filter(Boolean).join(' · ')}`) : spotText(plan, m.spots[0]);
}

// ---- 위의 층 고르기 줄과 찾기 칩, 가까운 곳 목록
// hooks: { onFloor(건물, 층), stacked() → 3D에서 층을 벌려 보는 중인가, onStack(), openCard(node), closeCard(), from(건물) → { at, ko }, goSpot(spot), extra(건물) → 루프 · 모노레일 타는 곳들, calm }
export function planPanel({ plan, state, hooks }) {
  const name = el('b', { class: 'plan-name' });
  const floors = el('div', { class: 'segs plan-floors', role: 'group', 'aria-label': '층 고르기' });
  const note = el('p', { class: 'plan-note', role: 'status' });
  const finds = el('div', { class: 'chips plan-finds', role: 'group', 'aria-label': '가까운 곳 찾기' });
  const node = el('section', { class: 'plan-bar', hidden: true, 'aria-label': '층과 장소' }, el('div', { class: 'plan-top' }, name, floors), note, finds);
  let cur = null, only = null, said = '';
  const rideOf = (b, lv) => [...levelSpots(plan, b, lv, 'ride'), ...(lv === 1 ? hooks.extra(b) : [])];
  const spotsOf = (b, lv, g) => (g === 'ride' ? rideOf(b, lv) : levelSpots(plan, b, lv, g));
  function paint() {
    const b = cur && plan.buildingOf.get(cur);
    node.hidden = !b;
    if (!b) { said = ''; return; }
    const lv = state.lv(b.k), level = b.levels.find((l) => l.lv === lv);
    const stacked = hooks.stacked();
    const key = `${b.k}|${lv}|${only}|${stacked}`;
    if (key === said) return;
    said = key;
    node.dataset.b = b.k;
    node.dataset.lv = String(lv);
    name.textContent = b.ko;
    floors.replaceChildren(...b.levels.map((l) => el('button', { class: 'seg', type: 'button', text: l.ko, 'data-lv': String(l.lv), 'aria-pressed': l.lv === lv ? 'true' : 'false', onclick: () => turn(b.k, l.lv) })));
    note.textContent = level.note || '';
    note.hidden = !level.note;
    // 배치도에 적힌 것이 먼저, 「모름」은 줄의 뒤로 간다.
    const counted = GROUPS.map((g) => ({ g, n: spotsOf(b.k, lv, g.k).length })).sort((p, q) => !p.n - !q.n);
    const stack = b.levels.length > 1 ? el('button', { class: 'chip-go plan-stack', type: 'button', 'aria-pressed': stacked ? 'true' : 'false', text: '층 벌려 보기', onclick: () => hooks.onStack() }) : '';
    finds.replaceChildren(stack, ...counted.map(({ g, n }) => { return el('button', { class: `chip-go plan-find${n ? '' : ' dim'}`, type: 'button', 'data-g': g.k, 'aria-pressed': only === g.k ? 'true' : 'false', text: `${g.ko} ${n ? `${n}곳` : '모름'}`, onclick: () => { if (only === g.k) { pick(null); hooks.closeCard(); } else { pick(g.k); openNear(g.k); } } }); }));
  }
  // 층을 고른다(층 단추 · 3D에서 벌려 놓은 층)
  function turn(b, lv) { const turned = state.pick(b, lv); hooks.onFloor(b, lv, turned); paint(); }
  function pick(g) { if (only === g) return; only = g; paint(); hooks.onOnly(g); }
  // 가까운 곳: 같은 층의 가까운 곳부터. 다른 층의 것은 어느 층인지와 오르내리는 곳을 함께 말한다.
  function openNear(g) {
    const b = plan.buildingOf.get(cur);
    if (!b) return;
    const lv = state.lv(b.k), level = b.levels.find((l) => l.lv === lv), group = GROUPS.find((v) => v.k === g);
    const from = hooks.from(b.k);
    const rides = g === 'ride' && lv === 1 ? hooks.extra(b.k).map((spot) => ({ spot, meters: from.at ? Math.hypot(spot.x - from.at[0], spot.z - from.at[1]) : null, same: true, level, climb: '' })) : [];
    const list = [...nearest(plan, g, b.k, lv, from.at), ...rides].sort((p, q) => (q.same - p.same) || (p.same ? (p.meters ?? 0) - (q.meters ?? 0) : 0));
    const here = list.filter((v) => v.same).length;
    hooks.openCard(el('div', { class: 'card plan-near', 'data-g': g },
      el('div', { class: 'card-head' }, el('h2', { text: `가까운 ${group.ko === '오르내리기' ? '오르내리는 곳' : group.ko}` }),
        el('p', { class: 'card-where', text: `${b.ko} ${level.ko} · ${from.ko}에서 잰 곧은 거리` })),
      here ? null : el('p', { class: 'plan-unknown', text: `${level.ko}의 ${group.ko === '오르내리기' ? '오르내리는 곳' : group.ko}: 모름. 배치도에 적혀 있지 않아요. 없다는 뜻이 아니니 현장 표지판을 봐요.` }),
      el('div', { class: 'pick-list' }, list.slice(0, 24).map((v) => el('button', { class: 'pick-row', type: 'button', 'data-spot': v.spot.id, onclick: () => hooks.goSpot(v.spot) },
        el('b', { text: sayOf(plan, v.spot) }),
        el('span', { text: [v.same ? level.ko : v.climb || v.level.ko, v.meters != null && v.same ? fmtDistance(v.meters) : '', v.spot.under || ''].filter(Boolean).join(' · ') })))),
      el('p', { class: 'note plan-more', text: '배치도에 적힌 것만 보여요. 더 있을 수 있으니 가까운 표지판도 봐요.' }),
      el('p', { class: 'note', text: `자리: 정식 배치도 · 받은 날 ${day(plan.got)}${rides.length ? ' · 루프와 모노레일 역은 오픈스트리트맵' : ''}` })));
  }
  return { node, paint, turn, openNear, pick, get cur() { return cur; }, get only() { return only; }, focus: (b) => { if (cur === b) return false; cur = b; if (!b) only = null; said = ''; paint(); return true; } };
}
export const day = (iso) => { const [, m, d] = iso.split('-'); return `${Number(m)}/${Number(d)}`; };

// 표시 하나의 카드
export function spotCard(plan, s, { go, near, sayPlace }) {
  const f = plan.floors.get(s.floor);
  const b = f && plan.buildingOf.get(f.b);
  const others = f && s.to?.length ? s.to.map((lv) => b.levels.find((l) => l.lv === lv)).filter(Boolean) : [];
  return el('div', { class: 'card plan-spot', 'data-spot': s.id },
    el('div', { class: 'card-head' }, el('h2', { text: sayOf(plan, s) }), el('p', { class: 'card-where', text: [b ? `${b.ko} ${f.ko}` : sayPlace || '', s.under || ''].filter(Boolean).join(' · ') }),
      el('p', { class: 'card-tags' }, el('span', { class: 'tag mint', text: f ? `정식 배치도 · 받은 날 ${day(plan.got)}` : '오픈스트리트맵' }))),
    others.length ? el('div', { class: 'actions' }, others.map((l) => el('button', { class: 'btn ghost', type: 'button', text: `${l.ko} 보기`, onclick: () => go(b.k, l.lv, s) }))) : null,
    near && f ? el('div', { class: 'actions' }, el('button', { class: 'btn ghost', type: 'button', text: '여기서 가까운 화장실', onclick: () => near('wc', [s.x, s.z]) })) : null);
}

// 그려진 바닥 위인가(굴은 바닥 그림 밑을 지나 안 보이니, 그 자리에는 줄의 이름을 놓지 않는다)
export const onFloor = (state, x, z) => state.visible().some((f) => x > f.box[0] && x < f.box[2] && z > f.box[1] && z < f.box[3] && f.bg.some((r) => inRing(x, z, r)));

// 건물 하나를 고른다: 보이는 자리의 가운데를 품은 건물, 없으면 가까운 건물(40m 안). 겹치면 작은 건물이 먼저다.
export function buildingAt(plan, state, x, z) {
  let best = null, gap = 40;
  for (const f of state.visible()) {
    const dx = Math.max(f.box[0] - x, 0, x - f.box[2]), dz = Math.max(f.box[1] - z, 0, z - f.box[3]);
    const inside = f.bg.some((r) => inRing(x, z, r));
    const far = inside ? -1 : Math.hypot(dx, dz);
    if (far < gap) { gap = far; best = f.b; }
  }
  return best;
}
export { SPOT_KO, climbText, inRing, stackOf, stepsBetween };
