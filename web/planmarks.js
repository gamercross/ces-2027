// 배치도의 장소 표시(화장실 · 에스컬레이터 · 입구 …): 그림과 자리 정하기. 2D(SVG)와 3D(캔버스)가 같은 그림 · 같은 셈을 쓴다.
// 크기는 화면 px이고 가운데가 0,0이다. 색만으로 가르지 않는다: 화장실은 짙은 바탕의 사람(치마 = 여자, 바지 = 남자, 사이에 줄 = 모두), 입구는 이름 글자다.

export const MARK = 20; // 표시 한 칸의 크기(px)
const HEAD = 'M0-8a2 2 0 1 1 0 4a2 2 0 1 1 0-4Z';
const WOMAN = `${HEAD}M-1.4-3.2H1.4L4.2 3.4H1.7V8H-1.7V3.4H-4.2Z`;
const MAN = `${HEAD}M-2.9-3.2H2.9V2.6H1.7V8H-1.7V2.6H-2.9Z`;
// 그림 하나: fill(채우는 꼴) · line(긋는 꼴) · text(글자). at은 옆으로 옮길 px, s는 배율.
export const GLYPH = {
  wcw: [{ fill: WOMAN }],
  wcm: [{ fill: MAN }],
  wca: [{ fill: MAN, at: -4.8, s: 0.8 }, { line: 'M0-7V7', w: 1 }, { fill: WOMAN, at: 4.8, s: 0.8 }],
  wcf: [{ fill: WOMAN, at: -3.6, s: 0.85 }, { fill: MAN, at: 4.4, s: 0.6 }],
  wc: [{ text: 'WC', size: 10 }],
  esc: [{ line: 'M-7.5 5H-4L4-4.5H7.5M-4.5 0.5 0.5-5.5', w: 2 }, { fill: 'M-6.6-1.2-2.2-1.6-4.6-5.2Z' }],
  lift: [{ line: 'M-5.5-7.5H5.5V7.5H-5.5Z', w: 1.4 }, { fill: 'M0-5.4 3-1.2H-3ZM0 5.4 3 1.2H-3Z' }],
  stair: [{ line: 'M-7.5 6H-3.8V2.5H0V-1H3.8V-4.5H7.5', w: 2 }],
  step: [{ line: 'M0 7V-6M-5-1.5 0-6.5 5-1.5', w: 2.2 }],
  bridge: [{ line: 'M-7.5 0H7.5M-4-4-7.8 0-4 4M4-4 7.8 0 4 4', w: 2 }],
  food: [{ line: 'M-4.5-7V-2.5M-2-7V-2.5M-4.5-2.5H-2M-3.2-2.5V7.5M3.5 7.5V-7C6-5.5 6-1 3.5 0', w: 1.6 }],
  info: [{ text: 'i', size: 15 }],
  aid: [{ fill: 'M-2.2-7H2.2V-2.2H7V2.2H2.2V7H-2.2V2.2H-7V-2.2H-2.2Z' }],
  baby: [{ line: 'M-3.2-1.5H3.2V7.5H-3.2ZM-2-4H2V-1.5M0-4V-7.5', w: 1.6 }],
  bag: [{ line: 'M-6.5-2.5H6.5V6.5H-6.5ZM-2.5-2.5V-6H2.5V-2.5', w: 1.6 }],
  bus: [{ line: 'M-6.5-6.5H6.5V4.5H-6.5ZM-6.5-0.5H6.5', w: 1.6 }, { fill: 'M-4.5 5H-2V7.5H-4.5ZM2 5H4.5V7.5H2Z' }],
  taxi: [{ line: 'M-7 4.5V0.5L-4.5-0.5-3-4H3L4.5-0.5 7 0.5V4.5Z', w: 1.6 }, { fill: 'M-5 5H-2.5V7H-5ZM2.5 5H5V7H2.5ZM-1.5-6.5H1.5V-4.5H-1.5Z' }],
  loop: [{ line: 'M-7 6V0A7 7 0 0 1 7 0V6', w: 2 }, { fill: 'M-3.5 6V2.5L-2.4-0.5H2.4L3.5 2.5V6Z' }],
  // 타는 곳의 높이가 글자로 든 알약: 루프의 지하역 「지하」 · 모노레일역 「고가」. 지상역(loop)은 그림만이다.
  loopd: [{ line: 'M-7 6V0A7 7 0 0 1 7 0V6', w: 2 }, { fill: 'M-3.5 6V2.5L-2.4-0.5H2.4L3.5 2.5V6Z' }],
  rail: [{ line: 'M-5-6.5H5V2H-5ZM-7.5 5.5H7.5M0 2V8', w: 1.6 }],
};
// 무리: 같은 무리는 화면에서 가까우면 한 표시로 합친다(종류는 모두 남긴다). 앞에 있는 무리일수록 먼저 놓는다. must면 자리가 없어도 숨기지 않는다.
const FAMILY = { wcw: 'wc', wcm: 'wc', wca: 'wc', wcf: 'wc', wc: 'wc', esc: 'esc', lift: 'lift', stair: 'stair', step: 'stair' };
const ORDER = ['wc', 'esc', 'lift', 'stair', 'door', 'aid', 'loopd', 'rail', 'loop', 'bridge', 'info', 'food', 'bus', 'taxi', 'bag', 'baby'];
const MUST = new Set(['wc', 'esc', 'lift', 'stair', 'door']);
const PILL = { loopd: '지하', rail: '고가' };
const PILL_W = 50;
const WC_ORDER = ['wcw', 'wcm', 'wca', 'wcf', 'wc'];
export const familyOf = (k) => FAMILY[k] || k;
export const isDark = (k) => familyOf(k) === 'wc' || k === 'door' || k === 'loopd'; // 짙은 바탕에 흰 그림

// 표시의 크기(px): 화장실은 종류마다 한 칸, 입구는 이름 길이만큼.
const widthOf = (fam, kinds, text) => (fam === 'wc' ? MARK * kinds.length : fam === 'door' ? Math.max(14, [...text].length * 9 + 8) : PILL[fam] ? PILL_W : MARK);

// 표시들의 자리를 정한다. items: [{ id, k, sx, sy(화면 px), text? }] → [{ ids, kinds, fam, text, ax, ay(진짜 자리), sx, sy(그릴 자리), w, h, moved }]
// ① 같은 무리가 near px 안이면 하나로 합친다(여 · 남 · 모두가 한 자리에 있으면 나란한 칸으로 모두 보인다).
// ② 다른 무리와 겹치면 둘레의 빈 자리로 비킨다(그릴 때 진짜 자리까지 가는 줄을 긋는다). 자리가 없으면 꼭 보일 무리가 아닌 것만 뺀다.
export function arrange(items, { near = 24, gap = 2, scale = 1, blocked = [] } = {}) {
  const groups = [];
  for (const it of items) {
    const fam = familyOf(it.k);
    // 이름 있는 입구는 같은 이름끼리만 합친다(문이 둘인 C3은 멀리서 한 번만 쓴다).
    const named = fam === 'door' && it.text;
    const g = groups.find((v) => v.fam === fam && (!named && fam !== 'door' || v.text === (it.text || '')) && Math.hypot(v.sx - it.sx, v.sy - it.sy) < (named ? 64 : near) * scale);
    if (g) {
      const n = g.ids.length;
      g.sx = (g.sx * n + it.sx) / (n + 1);
      g.sy = (g.sy * n + it.sy) / (n + 1);
      g.ids.push(it.id);
      if (!g.kinds.includes(it.k)) g.kinds.push(it.k);
    } else groups.push({ fam, ids: [it.id], kinds: [it.k], sx: it.sx, sy: it.sy, text: it.text || '' });
  }
  for (const g of groups) if (g.fam === 'wc') g.kinds.sort((a, b) => WC_ORDER.indexOf(a) - WC_ORDER.indexOf(b));
  groups.sort((a, b) => ORDER.indexOf(a.fam) - ORDER.indexOf(b.fam) || a.sy - b.sy || a.sx - b.sx);
  const taken = blocked.map((b) => b.slice());
  const out = [];
  for (const g of groups) {
    const w = widthOf(g.fam, g.kinds, g.text) * scale, h = (g.fam === 'door' ? 16 : MARK) * scale;
    const rect = (x, y) => [x - w / 2 - gap / 2, y - h / 2 - gap / 2, x + w / 2 + gap / 2, y + h / 2 + gap / 2];
    const free = (r) => taken.every((t) => r[0] >= t[2] || t[0] >= r[2] || r[1] >= t[3] || t[1] >= r[3]);
    let spot = null;
    for (let ring = 0; ring <= 4 && !spot; ring += 1) {
      const n = ring ? 8 : 1;
      for (let i = 0; i < n; i += 1) {
        const a = (i / n) * Math.PI * 2, d = ring * 12 * scale;
        const x = g.sx + Math.cos(a) * d * (w > h ? 1.4 : 1), y = g.sy + Math.sin(a) * d;
        if (free(rect(x, y))) { spot = [x, y]; break; }
      }
    }
    if (!spot) { if (!MUST.has(g.fam) || (g.fam === 'door' && !g.text)) continue; spot = [g.sx, g.sy - 60 * scale]; for (let k = 0; k < 12 && !free(rect(...spot)); k += 1) spot = [spot[0], spot[1] - (h + gap)]; }
    taken.push(rect(...spot));
    out.push({ ...g, ax: g.sx, ay: g.sy, sx: spot[0], sy: spot[1], w, h, moved: Math.hypot(spot[0] - g.sx, spot[1] - g.sy) > 3 });
  }
  return out;
}

// 캔버스에 표시 하나를 그린다. colors: { ink, panel }.
const paths = new Map();
const pathOf = (d) => { if (!paths.has(d)) paths.set(d, new Path2D(d)); return paths.get(d); };
// 비킨 표시에서 진짜 자리까지 가는 줄. 표시들보다 먼저 모두 긋는다(줄이 다른 표시의 글자를 지나가지 않게).
export function paintLeader(ctx, m, ink) { if (m.moved) { ctx.beginPath(); ctx.moveTo(m.sx, m.sy); ctx.lineTo(m.ax, m.ay); ctx.lineWidth = 1.4; ctx.strokeStyle = ink; ctx.stroke(); ctx.beginPath(); ctx.arc(m.ax, m.ay, 2, 0, Math.PI * 2); ctx.fillStyle = ink; ctx.fill(); } }
export function paintMark(ctx, m, { ink, panel, font, scale = 1, strong = false }) {
  const dark = isDark(m.kinds[0]);
  ctx.save();
  ctx.translate(m.sx, m.sy);
  ctx.scale(scale, scale);
  const w = m.w / scale, h = m.h / scale;
  ctx.beginPath();
  const r = 5, x = -w / 2, y = -h / 2;
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  ctx.fillStyle = dark ? ink : panel;
  ctx.fill();
  ctx.lineWidth = strong ? 2.6 : 1.3;
  ctx.strokeStyle = dark ? panel : ink;
  ctx.stroke();
  const fg = dark ? panel : ink;
  if (m.fam === 'door') {
    ctx.fillStyle = fg; ctx.font = `800 12px ${font}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(m.text || '문', 0, 0.5);
  } else m.kinds.slice(0, m.fam === 'wc' ? 5 : 1).forEach((k, i) => {
    ctx.save();
    if (PILL[k]) { ctx.fillStyle = fg; ctx.font = `800 13px ${font}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(PILL[k], 9, 0.5); ctx.translate(-PILL_W / 2 + 11, 0); }
    if (m.fam === 'wc') ctx.translate((i - (m.kinds.length - 1) / 2) * MARK, 0);
    for (const g of GLYPH[k] || []) {
      ctx.save();
      ctx.translate(g.at || 0, 0);
      ctx.scale(g.s || 1, g.s || 1);
      ctx.fillStyle = fg; ctx.strokeStyle = fg;
      if (g.fill) ctx.fill(pathOf(g.fill));
      if (g.line) { ctx.lineWidth = g.w || 1.6; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke(pathOf(g.line)); }
      if (g.text) { ctx.font = `800 ${g.size}px ${font}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(g.text, 0, 0.5); }
      ctx.restore();
    }
    ctx.restore();
  });
  ctx.restore();
}

// SVG로 같은 그림. svg(태그, 속성, …속)는 지도의 만드는 함수다. 가운데가 0,0인 묶음을 돌려준다(줄 · 자리 옮김은 부르는 쪽이 한다).
export function markNode(svg, m, { ink, panel, scale = 1, strong = false }) {
  const dark = isDark(m.kinds[0]), w = m.w / scale, h = m.h / scale, fg = dark ? panel : ink;
  const g = svg('g', scale === 1 ? {} : { transform: `scale(${scale})` }, svg('rect', { x: -w / 2, y: -h / 2, width: w, height: h, rx: 5, fill: dark ? ink : panel, stroke: dark ? panel : ink, 'stroke-width': strong ? 2.6 : 1.3 }));
  const word = (text, size) => { const t = svg('text', { x: 0, y: 0.5, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': size, 'font-weight': 800, fill: fg }); t.textContent = text; return t; };
  if (m.fam === 'door') { g.append(word(m.text || '문', 12)); return g; }
  m.kinds.slice(0, m.fam === 'wc' ? 5 : 1).forEach((k, i) => {
    const dx = m.fam === 'wc' ? (i - (m.kinds.length - 1) / 2) * MARK : PILL[k] ? -PILL_W / 2 + 11 : 0;
    if (PILL[k]) { const t = word(PILL[k], 13); t.setAttribute('x', 9); g.append(t); }
    for (const q of GLYPH[k] || []) {
      const t = `translate(${dx + (q.at || 0)} 0)${q.s ? ` scale(${q.s})` : ''}`;
      const part = svg('g', { transform: t });
      if (q.fill) part.append(svg('path', { d: q.fill, fill: fg }));
      if (q.line) part.append(svg('path', { d: q.line, fill: 'none', stroke: fg, 'stroke-width': q.w || 1.6, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
      if (q.text) part.append(word(q.text, q.size));
      g.append(part);
    }
  });
  return g;
}

// 세계의 표시 → 화면 자리를 정한 표시. at(x, z, 표시) → [px, px] · say(표시) → 읽어 줄 글.
export function placeMarks(spots, at, { say = (s) => s.text, ...opts } = {}) {
  const byId = new Map(spots.map((s) => [s.id, s]));
  return arrange(spots.map((s) => { const [sx, sy] = at(s.x, s.z, s); return { id: s.id, k: s.k, sx, sy, text: s.k === 'door' ? s.text : '' }; }), opts)
    .map((m) => ({ ...m, spots: m.ids.map((id) => byId.get(id)), say: [...new Set(m.ids.map((id) => say(byId.get(id))))].join(', ') }));
}
// 역 표시 옆의 글: 이름(「지하」 「고가」는 알약 안에 이미 있다). 지상역은 글자로 「지상」을 붙인다.
export const rideLabel = (m) => { const s = m.spots[0]; return s.board === 'ground' ? `${s.text} · 지상` : s.board ? s.text : `${s.text} · 높이 모름`; };

// 2D의 표시 층(번호 핀 아래). marks: placeMarks가 자리를 정한 것. back은 돌린 지도에서 바로 세우는 변환, toWorld(화면 → 세계)로 줄의 끝을 적는다.
export function markLayer({ svg, T }) {
  const leads = svg('g', { 'pointer-events': 'none' }), faces = svg('g', {});
  const node = svg('g', { class: 'plan-marks' }, leads, faces);
  return {
    node,
    draw(marks, { toWorld, chosen, scale = 1 }) {
      leads.replaceChildren(...marks.filter((m) => m.moved).map((m) => { const [x, z] = toWorld(m.ax, m.ay); return svg('g', { 'data-at': `${x.toFixed(2)} ${z.toFixed(2)}` }, svg('line', { x1: m.sx - m.ax, y1: m.sy - m.ay, x2: 0, y2: 0, stroke: T.ink, 'stroke-width': 1.4 }), svg('circle', { cx: 0, cy: 0, r: 2, fill: T.ink })); }));
      faces.replaceChildren(...marks.map((m) => {
        const [x, z] = toWorld(m.ax, m.ay);
        const strong = m.ids.includes(chosen);
        const g = svg('g', { 'data-mark': m.ids.join(' '), role: 'button', tabindex: 0, 'aria-label': m.say, style: 'cursor:pointer' });
        const off = [m.sx - m.ax, m.sy - m.ay];
        const face = svg('g', { transform: `translate(${off[0].toFixed(1)} ${off[1].toFixed(1)})` }, svg('rect', { x: -m.w / 2 - 4, y: -m.h / 2 - 4, width: m.w + 8, height: m.h + 8, fill: 'transparent' }), markNode(svg, m, { ink: T.ink, panel: T.panel, scale, strong }));
        if (strong) face.prepend(svg('circle', { r: Math.max(m.w, m.h) / 2 + 6, fill: 'none', stroke: T.accent, 'stroke-width': 3 }));
        g.append(face);
        g.dataset.at = `${x.toFixed(2)} ${z.toFixed(2)}`;
        return g;
      }));
    },
    size(unit, back) { for (const g of [...leads.children, ...faces.children]) g.setAttribute('transform', `translate(${g.dataset.at})${back} scale(${unit.toFixed(4)})`); },
  };
}
