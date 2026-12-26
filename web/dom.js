// 화면 조각을 만드는 작은 도우미. 글은 늘 textContent로 넣는다(innerHTML을 쓰지 않는다).

export function el(tag, attrs, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    node.append(kid);
  }
  return node;
}

// 되돌릴 수 없는 단추: 첫 누름에는 글을 ask로 바꾸기만 하고, 4초 안에 한 번 더 눌러야 true다. 손가락이 튀어 두 번 눌린 것(TWICE_MS 안)은 둘째로 치지 않는다.
export const TWICE_MS = 600;
export function sure(button, ask) {
  if (button.dataset.ask) return Date.now() - button.dataset.ask >= TWICE_MS;
  const was = button.textContent;
  button.dataset.ask = Date.now();
  button.textContent = ask;
  setTimeout(() => { delete button.dataset.ask; button.textContent = was; }, 4000);
  return false;
}

export const num = (n) => Number(n).toLocaleString('ko-KR');

// 바깥 링크. 새 창으로 열고 연 쪽을 넘기지 않는다.
export function out(href, text, cls) {
  return el('a', { href, target: '_blank', rel: 'noopener noreferrer', class: cls, text });
}

// 닫기 · 지우기에 쓰는 × 그림. 색은 글자색(currentColor)을 따른다. 읽어 주는 이름은 단추에 붙인다.
export function cross() {
  const NS = 'http://www.w3.org/2000/svg';
  const icon = document.createElementNS(NS, 'svg');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', 'M6 6l12 12M18 6L6 18');
  icon.append(path);
  return icon;
}

// 줄 끝의 › 그림(눌러서 다른 화면으로 간다는 표시). 색은 CSS가 정한다. 홈의 한눈에 보기 · 일기 탭의 목표 줄이 쓴다.
export function chevron() {
  const NS = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', 'm9 5 7 7-7 7');
  s.append(p);
  return s;
}
