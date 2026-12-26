// 챙길 줄 하나: 체크 · 글 · (있으면) 언제 · 작은 글 「더」(120자 넘으면 두 줄만 보이고 눌러 펼침).
// 「가기 전 준비」(views/prep.js)와 「일정과 챙길 것」(views/trip.js)이 같이 쓴다. 체크를 어디에 적는지는 부르는 쪽이 정한다(둘 다 prepDone.v1 한 곳).

import { el } from '../dom.js';
import { MORE_CLAMP } from '../prep.js';

// 짧은 붙임표 낱말(날짜 · e-SIM 등)만 한 칸으로 묶어 붙임표 뒤에서 끊기지 않게 한다. 긴 글은 칸 안에서 줄을 바꾼다.
export const tie = (s) => String(s).split(/(\S*-\S*)/).filter(Boolean).map((w) => (w.includes('-') && w.length <= 20 ? el('span', { class: 'fc-tie', text: w }) : w));

function checkSvg() {
  const NS = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', 'm5 12.5 4.5 4.5L19 7.5');
  s.append(p);
  return s;
}

// expanded: 펼쳐 둔 긴 「더」의 id들 · onCheck(켰나, 줄): 체크를 적는다 · onRemove: 있으면 「지우기」가 붙는다.
export function prepRow(item, { checked = false, late = false, expanded = new Set(), onCheck, onRemove = null, brief = false } = {}) {
  const id = item.id;
  const moreText = !brief && typeof item.더 === 'string' ? item.더.trim() : ''; // brief: 제목만(설명은 「가기 전 준비」의 챙길 것에 있다)
  const whenText = typeof item.언제 === 'string' ? item.언제.trim() : '';
  const longMore = moreText.length > MORE_CLAMP;

  const cb = el('input', { type: 'checkbox', class: 'prep-cb' });
  cb.checked = checked;
  const mark = el('span', { class: 'prep-mark', 'aria-hidden': 'true' }, checkSvg());
  const box = el('span', { class: 'prep-box' }, cb, mark);

  const headLine = el('span', { class: 'prep-line' },
    el('span', { class: 'prep-title' }, tie(item.글)),
    whenText ? el('span', { class: 'prep-when' }, tie(whenText)) : null,
    late ? el('span', { class: 'prep-late', text: '지남' }) : null);

  const textCol = el('span', { class: 'prep-text' },
    headLine,
    moreText && !longMore ? el('span', { class: 'prep-more' }, tie(moreText)) : null);

  const label = el('label', { class: 'prep-row' }, box, textCol);

  let moreBtn = null;
  if (longMore) {
    const isOpen = expanded.has(id);
    const more = el('span', { class: isOpen ? 'prep-more' : 'prep-more clamp' }, tie(moreText));
    const cue = el('span', { class: 'prep-more-cue', text: isOpen ? '접기' : '더 보기' });
    moreBtn = el('button', {
      type: 'button',
      class: 'prep-more-btn',
      'aria-expanded': isOpen ? 'true' : 'false',
      onclick: () => {
        const next = !expanded.has(id);
        if (next) expanded.add(id); else expanded.delete(id);
        more.classList.toggle('clamp', !next);
        cue.textContent = next ? '접기' : '더 보기';
        moreBtn.setAttribute('aria-expanded', next ? 'true' : 'false');
      },
    }, more, cue);
  }

  let delBtn = null;
  if (onRemove) {
    delBtn = el('button', {
      type: 'button',
      class: 'btn ghost prep-del',
      onclick: onRemove,
    }, '지우기', el('span', { class: 'sr-only', text: ` ${item.글}` }));
  }

  const li = el('li', { class: checked ? 'prep-item done' : 'prep-item', 'data-id': id },
    onRemove ? el('div', { class: 'prep-removable' }, label, delBtn) : label,
    moreBtn);

  // 긴 「더」가 있는 줄도 왼쪽 여백을 누르면 체크되게 한다(펼치기 · 지우기 단추는 제외).
  li.addEventListener('click', (ev) => {
    if (ev.target.closest('label, button, input, a')) return;
    cb.click();
  });

  cb.addEventListener('change', () => { li.classList.toggle('done', cb.checked); onCheck?.(cb.checked, li); });

  return li;
}
