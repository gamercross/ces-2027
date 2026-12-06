// 줄 한 꼴(R77): 홈의 "한눈에 보기"와 설정의 목록이 같이 쓴다. 이름(굵게) 위 · 지금 값(보조 글자) 아래, 높이 56px 이상.
// 끝의 표시가 누르면 생기는 일을 알린다:
//   › (goRow)      = 열린다(다른 화면이나 아래 창). 줄 전체가 눌린다.
//   밑줄 글자 (row) = 그 자리에서 한다(켜기 · 비우기 · 파일로). 글자만 눌린다.
// 줄을 따로 만들지 않는다. 새 줄은 이 둘 가운데 하나로 만든다.

import { chevron, el } from './dom.js';

// 그 자리에서 하는 줄: 왼쪽에 이름(+ 값 한 줄), 오른쪽에 글자 단추(들).
export function row(label, state, action) {
  return el('li', { class: 'setrow' },
    el('div', { class: 'setrow-main' }, el('b', { text: label }), state ? el('span', { class: 'setrow-state', text: state }) : null),
    action || null);
}

// 값이 나중에 바뀌는 줄의 왼쪽: { s: 값 글자, main: 왼쪽 묶음 }.
export const rowState = (label) => { const s = el('span', { class: 'setrow-state' }); return { s, main: el('div', { class: 'setrow-main' }, el('b', { text: label }), s) }; };

// 열리는 줄: 줄 전체가 눌리고 끝에 ›. href면 링크(다른 화면), onclick이면 단추(아래 창).
// say는 화면 읽개가 읽는 일 이름("바꾸기" · "보여 주기")이다. 눈에는 ›만 보인다.
// 돌려주는 것은 <li>이고, 값 글자는 li.state(바뀌는 줄은 state.textContent를 고친다).
let rowNo = 0;
export function goRow(label, state, { href, onclick, say = '열기', id, name } = {}) {
  // 지금 값(아래 줄)은 화면 읽개가 이름 다음에 읽는다: "갈 곳 열기, 남은 6곳 · 다음 …"
  const sid = `rowstate-${rowNo += 1}`;
  const s = el('span', { class: 'setrow-state', id: sid, text: state || '' });
  const inner = [el('span', { class: 'sr-only', text: say }), chevron()];
  const hit = href
    ? el('a', { class: 'rowgo', href, id, 'aria-label': name || `${label} ${say}`, 'aria-describedby': sid }, inner)
    : el('button', { class: 'rowgo', type: 'button', id, 'aria-label': name || `${label} ${say}`, 'aria-describedby': sid, onclick }, inner);
  const li = el('li', { class: 'setrow go' }, el('div', { class: 'setrow-main' }, el('b', { text: label }), s), hit);
  li.state = s;
  li.hit = hit;
  return li;
}
