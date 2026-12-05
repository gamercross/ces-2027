// 진행표 명함을 그린다(R75). 90 × 50mm를 한 번 짜서(face) 화면(SVG)과 그림 · 인쇄(캔버스)가 같은 것을 쓴다.
// 단위는 0.1mm(900 × 500). 글은 늘 글자로만 넣는다(textContent · fillText). 글 크기는 재어서 줄이고, 5.5pt에 맞먹는 19.4 아래로는 내려가지 않는다.
// 앞 오른쪽 끝의 강조 줄과 뒤 왼쪽의 강조 줄은 높이(NOW_Y)가 같다: 뒤집으면 줄이 모서리를 돌아 이어진다.

import { T } from './tokens.js';
import { cardBase, cardUrl, contacts, encodeCard, encodeSmall, rowText } from './cardcode.js';
import { qrCells, versionFor } from './qr.js';

export const W = 900, H = 500;
export const MIN_PT = 5.5;
const MIN = 19.41; // 5.5pt = 1.941mm
const Y0 = 54, RH = 49, NOW_Y = Y0 + 6 * RH; // 강조 줄의 위
const QY = 67; // QR의 위
const CELL = 3.25; // 작은 QR의 한 칸은 적어도 0.325mm: 화면 가득(390 폭 폰)에서 2.3px가 넘어 카메라가 한 뼘 밖에서 읽는다
const L = 60, R = 846, XN = 154; // 왼쪽 글 · 오른쪽 글 · 줄표에서 "무엇"이 서는 자리
export const FONT = '-apple-system, system-ui, "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif';
const WORDS = {
  ko: { now: '지금', talking: '당신과 이야기하는 중', next: '다음', tag: { stu: '학생', job: '취준생', ret: '정년', mid: '장년' } },
  en: { now: 'Now', talking: 'Talking with you', next: 'Next', tag: { stu: 'Student', job: 'Job seeker', ret: 'Retired', mid: 'Mid-career' } },
};
const accentOf = (card) => T[{ mint: 'ncMint', sky: 'ncSky', coral: 'ncCoral' }[card.accent] || 'ncSun'];

// ---- 글 재기 ----
let pen = null;
const widths = new Map();
function wide(text, size, weight) {
  const key = `${weight}|${text}`;
  let w = widths.get(key);
  if (w === undefined) {
    if (!pen) pen = document.createElement('canvas').getContext('2d');
    pen.font = `${weight} 100px ${FONT}`;
    w = pen.measureText(text).width / 100;
    if (widths.size > 3000) widths.clear();
    widths.set(key, w);
  }
  return w * size;
}
// 폭에 들게 줄인 크기. 아무리 줄여도 min 아래로는 안 간다(그때는 부르는 쪽이 줄을 바꾸거나 끝을 줄인다).
const fit = (text, w, size, weight, min = MIN) => Math.max(min, Math.min(size, (size * w) / Math.max(1, wide(text, size, weight))));
const fits = (text, w, size, weight) => wide(text, size, weight) <= w + 0.5;
function cut(text, w, size, weight) {
  if (fits(text, w, size, weight)) return text;
  const chars = [...text];
  while (chars.length > 1 && !fits(`${chars.join('')}…`, w, size, weight)) chars.pop();
  return `${chars.join('').trimEnd()}…`;
}
// 줄 바꾸기: 띄어쓰기에서, 안 되면 글자 사이에서. 마지막 줄이 넘치면 끝을 …로.
function wrap(text, w, size, weight, max) {
  const lines = [];
  let rest = text;
  while (rest && lines.length < max - 1 && !fits(rest, w, size, weight)) {
    const chars = [...rest];
    let n = chars.length;
    while (n > 1 && !fits(chars.slice(0, n).join('').trimEnd(), w, size, weight)) n -= 1;
    const space = chars.slice(0, n + 1).lastIndexOf(' ');
    const at = space > n * 0.25 ? space : n;
    lines.push(chars.slice(0, at).join('').trim());
    rest = chars.slice(at).join('').trim();
  }
  if (rest) lines.push(cut(rest, w, size, weight));
  return lines;
}

// ---- 짜기: 그릴 것의 목록 ----
const hangul = (s) => /^[가-힣]+$/.test(s);
// sx: 글자의 폭만 줄인 비율(긴 주소를 자르지 않고 다 보이려고)
function text(x, y, s, t, { w = 400, c, a = 'start', turn = false, sx = 1 } = {}) { return { t: 'text', x, y, s, text: t, w, c, a, turn, sx }; }
const rect = (x, y, w, h, c) => ({ t: 'rect', x, y, w, h, c });

// 큰 이름: 한 줄로 줄이다가 70(7mm)에서도 넘치면 두 줄로. 밑줄의 y를 맞추고 위로 쌓는다.
function bigName(name, x, base, w, size, min, color) {
  let s = fit(name, w, size, 700, min);
  let lines = [name];
  // 한 줄에 안 들면 두 줄. 두 줄에 다 들 때까지 줄인다(끝이 …로 잘리지 않게).
  if (!fits(name, w, s, 700)) for (s = min; ; s *= 0.94) { lines = wrap(name, w, s, 700, 2); if (!lines[1]?.endsWith('…') || s < min * 0.45) break; }
  // 획이 굵은 큰 글자는 왼쪽 여백이 있어 작은 글과 나란해 보이게 조금 당긴다.
  const out = lines.map((t, i) => ({ ...text(x - s * 0.055, base - (lines.length - 1 - i) * s * 1.12, s, t, { w: 700, c: color }), track: hangul(t) ? -0.02 : 0 }));
  return { ops: out, top: base - (lines.length - 1) * s * 1.12 - s * 0.8, size: s };
}

// 두 이름: 그 말의 이름이 크고 다른 말의 이름이 작다. 영어 이름이 없으면 작은 이름도 없다.
function names(card, lang) {
  if (lang === 'en' && card.nameEn) return [card.nameEn, card.nick === card.nameEn ? '' : card.nick];
  return [card.nick || ' ', card.nameEn === card.nick ? '' : card.nameEn];
}
// 한 줄: 그 말의 것이 먼저. 하나도 없으면 "나"(학생 …)가 그 자리를 채운다.
function lines2(card, lang) {
  const [a, b] = lang === 'en' ? [card.lineEn, card.line] : [card.line, card.lineEn];
  const got = [a, b].filter(Boolean);
  return got.length ? got : [WORDS[lang].tag[card.tag]].filter(Boolean);
}

function front(card, lang) {
  const ops = [rect(-50, -50, W + 100, H + 100, T.ncNight), rect(W - 100, NOW_Y, 150, RH, accentOf(card))];
  const say = lines2(card, lang);
  let y = 96;
  say.forEach((t, i) => {
    const size = i ? 25 : 29;
    const s = fit(t, R - L, size, 500, 22);
    for (const part of wrap(t, R - L, s, 500, 2)) { ops.push(text(L, y, s, part, { w: 500, c: i ? T.ncMuted : T.ncInk })); y += s * 1.32; }
    y += 10;
  });
  const [big, small] = names(card, lang);
  // 빈칸이 많으면 이름이 그만큼 커진다.
  const room = !small && say.length < 2 ? 168 : 126;
  ops.push(...bigName(big, L, NOW_Y + RH - 11.5, 716, room, 70, T.ncInk).ops);
  const side = card.mail || card.site.replace(/^https:\/\//, '') || card.linkedin.replace(/^https:\/\/www\./, '') || card.github.replace(/^https:\/\//, '');
  let shown = side;
  try { shown = decodeURIComponent(side); } catch { /* 그대로 */ }
  const smallSize = small ? fit(small, shown ? 420 : R - L, 35, 500, 24) : 0;
  const smallW = small ? Math.min(R - L, wide(small, smallSize, 500)) : 0;
  if (small) ops.push(text(L, 450, smallSize, cut(small, R - L, smallSize, 500), { w: 500, c: T.ncMuted }));
  if (shown) {
    const left = R - L - (smallW ? smallW + 36 : 0);
    const s = fit(shown, left, 26, 500);
    // 자리가 모자라면 앞에는 안 적는다: 뒤와 QR에 있다.
    if (fits(shown, left, s, 500)) ops.push(text(small ? R : L, 450, s, shown, { w: 500, c: T.ncMuted, a: small ? 'end' : 'start' }));
  }
  return ops;
}

// ---- 뒷면 오른쪽: QR과 연락처 ----
const bare = (url) => url.replace(/^https:\/\//, '');
// 주소를 폭 w에: 한 줄 → 폭을 조금(0.8까지) 좁혀 한 줄 → 점 · 빗금에서 두 줄(도메인이 다 안 보이면 세 줄). 그래도 넘치는 것만 끝을 …로.
function addressLines(s, w) {
  const size = fit(s, w, 21, 600);
  if (fits(s, w, size, 600)) return [{ t: s, s: size, sx: 1 }];
  const most = w / 0.8;
  const line = (t) => ({ t, s: MIN, sx: Math.min(1, w / wide(t, MIN, 600)) });
  const host = s.split(/[/?]/)[0].length;
  const out = [];
  for (let from = 0; ;) {
    const rest = s.slice(from);
    if (fits(rest, most, MIN, 600)) return [...out, line(rest)];
    let n = rest.length;
    while (n > 1 && !fits(rest.slice(0, n), most, MIN, 600)) n -= 1;
    if (out.length === 2 || (out.length === 1 && from + n > host)) return [...out, line(cut(rest, most, MIN, 600))];
    const at = Math.max(...['.', '/', '-', '?'].map((ch) => rest.lastIndexOf(ch, n - 1)));
    const k = at > n * 0.4 ? at : n;
    out.push(line(rest.slice(0, k)));
    from += k;
  }
}
const oneRow = (c, w) => wide(c.label, 21.5, 400) + 14 + wide(c.shown, MIN, 600) <= w;
function contactRow(c, base, col, phone = 31) {
  const xs = R - col, ink = { w: 600, c: T.ncNight };
  if (c.kind === 'phone') return [text(xs, base, fit(c.shown, col, phone, 700), c.shown, { w: 700, c: T.ncNight })];
  if (c.kind === 'mail') {
    const s = fit(c.shown, col, 23.5, 600);
    if (fits(c.shown, col, s, 600)) return [text(xs, base, s, c.shown, ink)];
    const [a, b] = c.shown.split('@');
    return [text(xs, base - 13, MIN, cut(a, col, MIN, 600), ink), text(xs, base + 8, MIN, cut(`@${b}`, col, MIN, 600), ink)];
  }
  const label = 21.5, room = col - wide(c.label, label, 400) - 14;
  if (oneRow(c, col)) return [text(xs, base, label, c.label, { c: T.ncGrey }), text(R, base, fit(c.shown, room, 21.5, 600), c.shown, { ...ink, a: 'end' })];
  if (c.kind === 'site') {
    const two = addressLines(c.shown, col);
    if (two.length > 1) return two.map((l, i) => text(xs, base - 13 + i * 21, l.s, l.t, { ...ink, sx: l.sx }));
    return [text(xs, base - 13, MIN, c.label, { c: T.ncGrey }), text(xs, base + 8, MIN, two[0].t, { ...ink, sx: two[0].sx })];
  }
  return [text(xs, base - 13, MIN, c.label, { c: T.ncGrey }), text(xs, base + 8, MIN, cut(c.shown, col, MIN, 600), ink)];
}

// 한국어판: 줄 높이가 줄표와 같은 연락처 네 줄까지. 넘치면 사이트는 QR 옆에 세우고, 메일은 앞면에 있으므로 뺀다(QR에는 다 들어 있다).
function sideKo(card) {
  let list = contacts(card, 'ko');
  let site = '';
  if (list.length > 4 || (list.length === 4 && card.site && card.phone)) { site = bare(card.site); list = list.filter((c) => c.kind !== 'site'); }
  if (list.length > 4) list = list.filter((c) => c.kind !== 'mail');
  const col = card.path.length > 3 && !card.phone && !card.mail && list.every((c) => fits(c.shown, 262, MIN, 600)) ? 262 : 310;
  const from = Y0 + (8 - list.length) * RH;
  const size = Math.min(col, from - QY - (list.length ? 8 : 0));
  const ops = list.flatMap((c, i) => contactRow(c, from + i * RH + 33.2, col));
  if (site) {
    // QR 길이에 맞추고, 길면 위아래 여백까지 쓴다.
    const top = 36, foot = QY + size + 8;
    const s = fit(site, size, 21, 600);
    const lines = fits(site, size / 0.9, s, 600) ? [{ t: site, s, sx: Math.min(1, size / wide(site, s, 600)) }] : addressLines(site, foot - top);
    lines.forEach((l, i) => {
      const long = wide(l.t, l.s, 600) * l.sx;
      ops.push(text(R - size - 12 - (lines.length - 1 - i) * 24, Math.min(foot, Math.max(QY + size, top + long)), l.s, l.t, { w: 600, c: T.ncNight, turn: true, sx: l.sx }));
    });
  }
  return { size, ops, xr: R - col - 46 };
}

// 영어판: 큰 QR(20mm) → 그 아래 사이트 주소 → 링크드인 · 깃허브. 메일은 앞면에 있으므로 뺀다(앞면에 못 들어간 긴 메일만 여기 적는다).
function sideEn(card) {
  const site = bare(card.site);
  const all = contacts(card, 'en').filter((c) => c.kind !== 'site');
  let list = all.filter((c) => c.kind !== 'mail');
  if (card.mail && list.length < 3 && !front(card, 'en').some((o) => o.text === card.mail)) list = all;
  const n = list.length;
  // 적은 것이 거의 없으면 QR이 더 커진다.
  const most = n + (site ? 1 : 0) > 1 ? 200 : Math.min(310, Y0 + (8 - n) * RH - QY - (site ? 50 : n ? 12 : 0));
  // 다 보이는 가장 좁은 폭: 나머지는 줄표가 쓴다.
  const widthsUp = [most, 225, 250, 275, 310].filter((w) => w >= most);
  const siteOk = (w) => !site || fits(site, w / 0.95, MIN, 600);
  const plain = (c) => c.kind === 'phone' || c.kind === 'mail';
  const col = widthsUp.find((w) => siteOk(w) && list.every((c) => (plain(c) ? fits(c.shown, w, MIN, 700) : oneRow(c, w))))
    || widthsUp.find((w) => siteOk(w) && list.every((c) => fits(c.shown, w, MIN, 700))) || 310;
  const pitch = n > 3 ? 38 : RH;
  const rows = list.map((c, i) => contactRow(c, atRow(7) - (n - 1 - i) * pitch, col, n > 3 ? 24 : 31));
  const top = n ? Math.min(...rows[0].map((o) => o.y - o.s * 0.75)) : Y0 + 8 * RH; // 연락처 첫 줄의 위
  const lines = site ? addressLines(site, col) : [];
  const size = Math.min(most, top - QY - (site ? 9 + lines.length * 22 : 12));
  const foot = QY + size;
  const first = Math.min(foot + 43, foot + (top - foot + 15 - (lines.length - 1) * 22) / 2);
  return { size, xr: Math.min(570, R - col - 46), ops: [...rows.flat(), ...lines.map((l, i) => text(R, first + i * 22, l.s, l.t, { w: 600, c: T.ncNight, a: 'end', sx: l.sx }))] };
}
const aside = (card, lang) => (lang === 'en' ? sideEn(card) : sideKo(card));
const atRow = (i) => Y0 + i * RH + 33.2;

function back(card, lang, qr) {
  const word = WORDS[lang];
  const ops = [rect(-50, -50, W + 100, H + 100, T.ncPaper)];
  const rows = card.path.map((r) => rowText(r, lang));
  const side = aside(card, lang), { xr } = side; // 오른쪽 칸 · 줄표의 끝

  // 왼쪽: 줄표. 줄이 적으면 줄이 높아지고, 그래도 남으면 이름이 들어온다.
  const high = NOW_Y - Y0;
  const n = rows.length;
  const rh = n ? Math.min(high / n, n >= 4 ? 74 : 64) : 0;
  const top = NOW_Y - n * rh;
  const grow = rh ? Math.min(1.22, rh / RH) : 1;
  if (top - Y0 > 80) {
    const room = top - Y0 - (n ? 26 : 34);
    const [big, small] = names(card, lang);
    const subs = [small, ...(room > 180 ? lines2(card, lang).slice(0, 1) : [])].filter(Boolean);
    let base = top - (n ? 30 : 40);
    for (const t of subs.reverse()) {
      const s = fit(t, xr - L, 27, 500, 21);
      const parts = wrap(t, xr - L, s, 500, 2);
      parts.reverse().forEach((p) => { ops.push(text(L, base, s, p, { w: 500, c: T.ncGrey })); base -= s * 1.36; });
      base -= 4;
    }
    ops.push(...bigName(big, L, base - 4, xr - L, Math.min(n ? 104 : 150, (base - Y0) * 1.02), 44, T.ncNight).ops);
  }
  // 글 크기는 줄표 전체가 하나: 모두 한 줄에 드는 가장 큰 크기. 작은 크기로도 넘치는 줄만 두 줄이 된다.
  const sizes = [25, 24, 23, 22, 21, 20.2].map((s) => s * grow);
  const roleOf = (s) => Math.max(MIN, s * 0.92);
  const xn = XN + (grow - 1) * 70, inner = xr - xn;
  const oneLine = (r, s) => wide(r.w, s, 600) + (r.r ? wide(r.r, roleOf(s), 400) + 14 : 0) <= inner;
  const size = sizes.find((s) => rows.every((r) => oneLine(r, s))) || Math.max(MIN, 21);
  const yearSize = rows.reduce((s, r) => Math.min(s, fit(r.y, xn - L - 16, size, 500)), size);
  rows.forEach((r, i) => {
    const y = top + i * rh;
    const base = y + rh / 2 + size * 0.355;
    if (oneLine(r, size)) {
      ops.push(text(L, base, yearSize, r.y, { w: 500, c: T.ncGrey }), text(xn, base, size, r.w, { w: 600, c: T.ncNight }));
      if (r.r) ops.push(text(xr, base, roleOf(size), r.r, { c: T.ncGrey, a: 'end' }));
    } else {
      // 두 줄: 첫 줄에 무엇, 둘째 줄에 나머지와 맡은 것
      const s = MIN, gap = Math.min(24, rh * 0.45), b1 = y + rh / 2 - gap / 2 + s * 0.36, b2 = b1 + gap;
      const parts = wrap(r.w, inner, s, 600, 2);
      ops.push(text(L, b1, Math.min(yearSize, s + 2), r.y, { w: 500, c: T.ncGrey }), ...parts.map((p, k) => text(xn, k ? b2 : b1, s, p, { w: 600, c: T.ncNight })));
      const left = inner - (parts[1] ? wide(parts[1], s, 600) + 12 : 0);
      if (r.r && left > 40) ops.push(text(xr, b2, s, cut(r.r, left, s, 400), { c: T.ncGrey, a: 'end' }));
    }
    if (i < n - 1) ops.push(rect(L, y + rh - 0.6, xr - L, 1.2, T.ncRule));
  });
  // 강조 줄 "지금 · 당신과 이야기하는 중"과 "다음 ____"
  ops.push(rect(-50, NOW_Y, xr + 10 + 50, RH, accentOf(card)), text(L, atRow(6), 25, word.now, { w: 700, c: T.ncNight }), text(XN, atRow(6), 25, word.talking, { w: 700, c: T.ncNight }));
  ops.push(text(L, atRow(7), 25, word.next, { w: 500, c: T.ncGrey }), rect(XN, Y0 + 8 * RH - 8, xr - XN, 1.8, T.ncNight));

  // 오른쪽: QR과 연락처. 명함에는 작은 QR(칸이 성긴 것)을 그린다.
  const cells = qr?.small?.cells || qr?.cells;
  if (cells) ops.push({ t: 'qr', x: R - side.size, y: QY, size: side.size, cells, c: T.ncNight });
  ops.push(...side.ops);
  return ops;
}

// QR 둘. 큰 것은 "QR만 크게"와 링크(걸어온 길까지), small은 명함 뒷면(한 칸이 CELL보다 작아지지 않게 담을 것을 줄인다). 앞뒤 크기는 card.lang의 판으로 잰다.
// mode 'linkedin'이면 둘 다 링크드인 주소만, 아니면 명함 통째(#card=…).
// 돌려주는 것: { url, cells, rows: 담은 줄 수, small: { url, cells, rows }, all: 적은 줄 수, kind }
const made = new Map();
function cellsOf(url, level) {
  if (!made.has(url)) { if (made.size > 11) made.clear(); made.set(url, qrCells(url, undefined, level)); }
  return made.get(url);
}
export function qrOf(card, mode, base = cardBase()) {
  if (mode === 'linkedin' && card.linkedin) { const one = { url: card.linkedin, cells: cellsOf(card.linkedin), rows: 0 }; return { ...one, small: one, all: 0, kind: 'linkedin' }; }
  const of = (enc) => { const url = cardUrl(enc.code, base); return { url, cells: cellsOf(url, 'L'), rows: enc.rows }; };
  return { ...of(encodeCard(card, versionFor, base)), small: of(encodeSmall(card, versionFor, Math.floor(aside(card, card.lang).size / CELL), base)), all: card.path.length, kind: 'card' };
}

// side: 'front' | 'back' · lang: 'ko' | 'en' · qr: { cells } (qr.js의 칸. 아직 없으면 자리만)
export const face = (card, side, lang = card.lang, qr = null) => (side === 'back' ? back(card, lang, qr) : front(card, lang));
// "다음 ____" 자리(누르는 곳을 얹을 때): 0.1mm 단위의 [x, y, w, h]
export const NEXT_BOX = [0, NOW_Y + RH, 520, 500 - NOW_Y - RH];

// ---- 화면: SVG ----
const NS = 'http://www.w3.org/2000/svg';
const node = (tag, attrs) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };
// 자간을 좁힌 한글 이름은 글자마다 자리를 준다(캔버스와 똑같이 선다).
function spread(op) {
  let x = op.x;
  return [...op.text].map((ch) => { const at = x; x += wide(ch, op.s, op.w) + op.track * op.s; return [ch, at]; });
}
// 칸은 길 하나로 그리고 shape-rendering을 걸지 않는다: 사파리 엔진의 crispEdges는 작은 칸을 살찌워 QR이 안 읽혔다.
export function cellPath(cells, x = 0, y = 0, u = 1) {
  const f = (v) => Number(v.toFixed(3));
  let d = '';
  cells.forEach((row, r) => {
    for (let c = 0; c < row.length; c += 1) {
      if (!row[c]) continue;
      let run = 1;
      while (c + run < row.length && row[c + run]) run += 1;
      d += `M${f(x + c * u)} ${f(y + r * u)}h${f(run * u)}v${f(u)}h${f(-run * u)}z`;
      c += run - 1;
    }
  });
  return d;
}
export function faceSvg(ops) {
  const svg = node('svg', { viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true', focusable: 'false', class: 'nc-svg' });
  for (const op of ops) {
    if (op.t === 'rect') svg.append(node('rect', { x: op.x, y: op.y, width: op.w, height: op.h, fill: op.c }));
    else if (op.t === 'qr') svg.append(node('path', { d: cellPath(op.cells, op.x, op.y, op.size / op.cells.length), fill: op.c, class: 'nc-qr' }));
    else {
      const t = node('text', { x: op.track ? spread(op).map(([, x]) => x.toFixed(2)).join(' ') : op.x, y: op.y, 'font-size': op.s.toFixed(2), 'font-weight': op.w, fill: op.c, 'text-anchor': op.a, 'font-family': FONT });
      // 사파리는 작은 글자에서 시스템 글꼴의 폭을 넓힌다(잰 것과 달라진다). 잰 폭에 맞춰 그림과 화면이 같게 선다.
      if (!op.track && op.text) { t.setAttribute('textLength', (wide(op.text, op.s, op.w) * op.sx).toFixed(2)); t.setAttribute('lengthAdjust', 'spacingAndGlyphs'); }
      if (op.turn) t.setAttribute('transform', `rotate(-90 ${op.x} ${op.y})`);
      t.textContent = op.text;
      svg.append(t);
    }
  }
  return svg;
}

// ---- 그림 · 인쇄: 캔버스 ---- px: 1mm에 몇 점, bleed: 바깥 여유(mm)
export function faceCanvas(ops, px, bleed = 0) {
  const cv = document.createElement('canvas');
  const k = px / 10, off = bleed * px;
  cv.width = Math.round((90 + bleed * 2) * px);
  cv.height = Math.round((50 + bleed * 2) * px);
  const g = cv.getContext('2d');
  g.textBaseline = 'alphabetic';
  for (const op of ops) {
    g.fillStyle = op.c;
    if (op.t === 'rect') g.fillRect(off + op.x * k, off + op.y * k, op.w * k, op.h * k);
    else if (op.t === 'qr') {
      // 칸의 가장자리를 점에 맞춘다: 흐려지지 않고 전체 크기도 화면과 같다.
      const u = (op.size * k) / op.cells.length, x0 = off + op.x * k, y0 = off + op.y * k, at = (o, i) => Math.round(o + i * u);
      op.cells.forEach((row, r) => row.forEach((on, c) => { if (on) g.fillRect(at(x0, c), at(y0, r), at(x0, c + 1) - at(x0, c), at(y0, r + 1) - at(y0, r)); }));
    } else {
      g.save();
      g.translate(off + op.x * k, off + op.y * k);
      if (op.turn) g.rotate(-Math.PI / 2);
      if (op.sx !== 1) g.scale(op.sx, 1);
      g.font = `${op.w} ${op.s * k}px ${FONT}`;
      g.textAlign = op.a === 'end' ? 'right' : 'left';
      if (op.track) for (const [ch, x] of spread(op)) g.fillText(ch, (x - op.x) * k, 0);
      else g.fillText(op.text, 0, 0);
      g.restore();
    }
  }
  return cv;
}
