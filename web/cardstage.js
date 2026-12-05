// 명함을 보여 주는 자리(R75): 앞뒤로 뒤집히는 명함 한 장과, 폰을 눕힌 것처럼 크게 띄우는 "화면 가득".

import { el } from './dom.js';
import { cellPath, face, faceSvg, qrOf } from './cardface.js';
import { contacts, rowText } from './cardcode.js';
import { T } from './tokens.js';

// 명함 모양(card.css)은 명함을 열 때만 받는다(첫 화면이 받는 것에 넣지 않는다).
let css = null;
export function cardCss() {
  css ||= new Promise((ok) => {
    const link = el('link', { rel: 'stylesheet', href: new URL('./card.css', import.meta.url).href });
    link.addEventListener('load', ok);
    link.addEventListener('error', () => { css = null; link.remove(); ok(); });
    document.head.append(link);
  });
  return css;
}

// 화면 읽기 도구에 들려줄 글: 그림 속 글과 같은 내용
export function spoken(card, side, lang) {
  const en = lang === 'en';
  if (side === 'front') return [en ? 'Front' : '앞면', card.nick, card.nameEn, card.line, card.lineEn].filter(Boolean).join(', ');
  return [en ? 'Back' : '뒷면', ...card.path.map((r) => rowText(r, lang)).map((r) => [r.y, r.w, r.r].filter(Boolean).join(' ')), ...contacts(card, lang).map((c) => `${c.label} ${c.shown}`), en ? 'QR code' : 'QR 코드'].join(', ');
}

// 뒤집히는 명함. 앞 오른쪽 모서리가 이쪽으로 돌아 나와 뒤 왼쪽 모서리가 된다: 강조 줄이 모서리를 돈다.
// 두 면을 겹쳐 놓고 뒷면을 가리는 길(backface-visibility)은 사파리 엔진에서 뒤집힌 글이 비쳐서 쓰지 않는다. 모서리만 보일 때 면을 바꿔 낀다.
export function createFlip(first) {
  let now = { side: 'front', ...first };
  const front = el('span', { class: 'nc-face' }), back = el('span', { class: 'nc-face nc-back', hidden: true });
  const turn = el('span', { class: 'nc-turn' }, front, back);
  const node = el('span', { class: 'nc', 'aria-hidden': 'true' }, turn);
  function draw(parts) {
    const { card, lang, qr } = now;
    if (parts.front) front.replaceChildren(faceSvg(face(card, 'front', lang)));
    if (parts.back) back.replaceChildren(faceSvg(face(card, 'back', lang, qr)));
  }
  const swap = () => { front.hidden = now.side === 'back'; back.hidden = !front.hidden; };
  let motion = null;
  async function spin(way) {
    motion?.cancel();
    if (!turn.animate || !turn.isConnected || matchMedia('(prefers-reduced-motion: reduce)').matches) { swap(); return; }
    const step = (from, to, duration, easing) => { motion = turn.animate([{ transform: `rotateY(${from}deg)` }, { transform: `rotateY(${to}deg)` }], { duration, easing, fill: 'forwards' }); return motion.finished; };
    try {
      await step(0, -90 * way, 150, 'cubic-bezier(0.5, 0, 0.9, 0.6)');
      swap();
      await step(90 * way, 0, 240, 'cubic-bezier(0.1, 0.5, 0.2, 1)');
      motion.cancel();
    } catch { swap(); /* 도는 동안 또 눌렀다 */ }
  }
  draw({ front: true, back: true });
  swap();
  return {
    node,
    set(next) { now = { ...now, ...next }; const all = 'card' in next || 'lang' in next; draw({ front: all, back: all || 'qr' in next }); },
    turn(side = now.side === 'back' ? 'front' : 'back') { if (side !== now.side) { now.side = side; spin(side === 'back' ? 1 : -1); } return side; },
    get side() { return now.side; },
  };
}

export function qrPicture(qr, label) {
  const n = qr.cells.length + 8;
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  const make = (tag, attrs) => { const x = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) x.setAttribute(k, v); svg.append(x); };
  for (const [k, v] of Object.entries({ viewBox: `0 0 ${n} ${n}`, role: 'img', 'aria-label': label })) svg.setAttribute(k, v);
  make('rect', { width: n, height: n, fill: T.qrBg });
  make('path', { d: cellPath(qr.cells, 4, 4, 1), fill: T.qrInk });
  return svg;
}

// 보여 주는 동안 화면이 꺼지지 않게 한다. 없는 폰 · http 주소에서는 조용히 넘어간다.
function stayAwake() {
  let lock = null, on = true;
  const ask = async () => {
    if (!on || document.hidden || !navigator.wakeLock) return;
    try { const got = await navigator.wakeLock.request('screen'); if (on) lock = got; else got.release(); } catch { /* 배터리 절약 중이면 안 된다 */ }
  };
  document.addEventListener('visibilitychange', ask);
  ask();
  return () => { on = false; document.removeEventListener('visibilitychange', ask); lock?.release?.().catch?.(() => {}); lock = null; };
}

const WORDS = {
  ko: { title: '명함 보여 주기', close: '닫기', qr: 'QR만 크게', card: '명함 보기', other: 'English', flip: '누르면 뒤집힌다', whole: '카메라로 찍으면 이 명함이 열린다', linkedin: '카메라로 찍으면 링크드인이 열린다' },
  en: { title: 'Show the card', close: 'Close', qr: 'Big QR', card: 'Card', other: '한국어', flip: 'Tap to flip', whole: 'Scan to open this card', linkedin: 'Scan to open LinkedIn' },
};

// 화면 가득. done: 닫을 때 부른다. onLang: 말을 바꿨을 때(다음에도 그 말로 열리게).
export function createShow({ card, lang, mode, done, onLang }) {
  let big = false;
  const qr = () => qrOf({ ...card, lang }, mode);
  const flip = createFlip({ card, lang, qr: qr() });
  const tap = el('button', { class: 'show-card', type: 'button' }, flip.node);
  const qrBox = el('div', { class: 'show-qr', hidden: true });
  const close = el('button', { class: 'nc-btn', type: 'button', onclick: () => done() });
  const qrBtn = el('button', { class: 'nc-btn nc-btn-on', type: 'button', onclick: () => { big = !big; paint(); } });
  const langBtn = el('button', { class: 'nc-btn', type: 'button', onclick: () => { lang = lang === 'en' ? 'ko' : 'en'; flip.set({ lang, qr: qr() }); onLang?.(lang); paint(); } });
  const node = el('section', { class: 'show', role: 'dialog', 'aria-modal': 'true', tabindex: '-1' }, el('div', { class: 'show-stage' }, tap, qrBox), el('div', { class: 'show-bar' }, close, qrBtn, langBtn));
  function label() { tap.setAttribute('aria-label', `${spoken(card, flip.side, lang)}. ${WORDS[lang].flip}`); }
  function paint() {
    const w = WORDS[lang];
    node.setAttribute('aria-label', w.title);
    node.lang = lang;
    close.textContent = w.close;
    qrBtn.textContent = big ? w.card : w.qr;
    langBtn.textContent = w.other;
    langBtn.lang = lang === 'en' ? 'ko' : 'en';
    tap.hidden = big;
    qrBox.hidden = !big;
    if (big) { const q = qr(); qrBox.replaceChildren(qrPicture(q, w[q.kind === 'card' ? 'whole' : 'linkedin']), el('p', { class: 'show-name', text: lang === 'en' ? card.nameEn || card.nick : card.nick }), el('p', { class: 'show-say', text: w[q.kind === 'card' ? 'whole' : 'linkedin'] })); }
    label();
  }
  // 뒷면의 QR을 누르면 "QR만 크게", 다른 곳을 누르면 뒤집힌다. 키보드와 화면 읽기는 아래 단추로 한다(좌표가 없는 누름은 늘 뒤집기).
  const onQr = (ev) => {
    if (flip.side !== 'back' || !ev.detail) return false;
    const r = tap.querySelector('.nc-back .nc-qr')?.getBoundingClientRect();
    return !!r && r.width > 0 && ev.clientX >= r.left - 8 && ev.clientX <= r.right + 8 && ev.clientY >= r.top - 8 && ev.clientY <= r.bottom + 8;
  };
  tap.addEventListener('click', (ev) => {
    if (onQr(ev)) { big = true; paint(); qrBtn.focus({ preventScroll: true }); return; }
    flip.turn();
    label();
  });
  paint();

  // 화면 가득인 동안 뒤의 머리 · 탭은 눌리지도 읽히지도 않는다.
  const behind = [...document.querySelectorAll('header.bar, nav.tabs, #notice, #update')];
  let sleep = null;
  const key = (ev) => { if (ev.key === 'Escape') done(); };
  return {
    node,
    start() { for (const n of behind) n.inert = true; document.body.classList.add('nc-open'); document.addEventListener('keydown', key); sleep = stayAwake(); node.focus({ preventScroll: true }); },
    stop() { for (const n of behind) n.inert = false; document.body.classList.remove('nc-open'); document.removeEventListener('keydown', key); sleep?.(); sleep = null; },
  };
}
