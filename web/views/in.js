// 링크드인(#/in): 내 링크드인 주소를 한 번 적어 두면 QR을 화면 가득 보인다. 종이 명함 대신 이것을 보여 준다.
// QR은 폰에서 만든다(인터넷 없이 뜬다). 주소는 이 폰에만 남는다. 찍는 쪽 폰은 링크드인을 열 때 인터넷을 쓴다.
// 명함(#/card)에 적어 둔 링크드인 주소가 있으면 그것을 먼저 쓴다.

import { el } from '../dom.js';
import { getLinkedin, getProfile, setLinkedin, whyNotSaved } from '../store.js';
import { linkedinUrl } from '../cardcode.js';
import { qrSvg } from '../qr.js';
import { sizeGroup } from '../setrows.js';

export function render() {
  const root = el('div', { class: 'stack in-view' });

  // 내 명함(#/card)으로 가는 길. 아래 탭의 「명함」 자리에 이 화면이 와서 여기에 둔다: 이름 · 전화가 든 명함 QR을 보일 때 쓴다.
  const toCard = () => el('a', { class: 'btn ghost in-card', href: '#/card', text: getProfile() ? '내 명함 보기' : '명함 만들기' });
  // 글자 크기: 명함 화면 아래에 있던 것을 탭에서 닿는 이 화면에도 둔다.
  const sizes = () => el('section', { class: 'panel nc-text' }, sizeGroup());

  function edit(now) {
    let had = getLinkedin(); // 이 칸을 열 때 폰에 있던 주소
    const input = el('input', { type: 'text', name: 'linkedin', inputmode: 'url', autocapitalize: 'none', autocomplete: 'off', spellcheck: 'false', placeholder: 'linkedin.com/in/아이디', value: now || '', 'aria-describedby': 'in-error' });
    const error = el('p', { class: 'field-error', id: 'in-error', role: 'alert', hidden: true, text: '링크드인 프로필 주소를 적어요. 예: linkedin.com/in/아이디' });
    const form = el('form', { class: 'panel stack in-form' },
      el('label', { class: 'field' }, el('span', { class: 'label', text: '내 링크드인 주소' }), input),
      error,
      el('button', { class: 'btn', type: 'submit', text: 'QR 만들기' }));
    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const url = linkedinUrl(input.value);
      if (!url) { error.hidden = false; input.setAttribute('aria-invalid', 'true'); input.focus(); return; }
      // 칸을 연 뒤에 다른 주소가 들어왔다(받은 파일 넣기 · 다른 창): 말없이 덮지 않고 한 번 더 묻는다.
      const there = getLinkedin();
      if (there && there !== had && there !== url) {
        had = there;
        error.textContent = `그 사이 이 폰에 다른 주소가 들어왔어요: ${there.replace(/^https:\/\/www\./, '')}. 적은 주소로 바꾸려면 한 번 더 눌러요.`;
        error.hidden = false;
        return;
      }
      show(url, setLinkedin(url));
    });
    root.replaceChildren(el('h1', { text: '링크드인' }), el('p', { class: 'note', text: '주소는 이 폰에만 남아요.' }), form, toCard(), sizes());
  }

  // kept: 주소를 폰에 적었나. 못 적었어도 QR은 보이고(지금은 쓸 수 있다), 떠나면 없어진다고 알린다.
  function show(url, kept = true) {
    const box = el('div', { class: 'in-qr' }, qrSvg(url, '내 링크드인 QR'));
    root.replaceChildren(
      el('h1', { text: '링크드인' }),
      ...(kept ? [] : [el('p', { class: 'field-error in-unsaved', role: 'alert', text: `${whyNotSaved()} 이 화면을 떠나면 이 주소는 없어져요.` })]),
      box,
      el('p', { class: 'in-url', text: url.replace(/^https:\/\/www\./, '') }),
      el('button', { class: 'btn ghost in-edit', type: 'button', text: '주소 고치기', onclick: () => edit(url) }),
      toCard(),
      sizes());
  }

  const saved = getLinkedin() || linkedinUrl(getProfile()?.linkedin || '') || '';
  if (saved) show(saved); else edit('');
  // 주소가 없던 화면을 연 채 받은 파일의 주소가 들어왔다: 칸이 아직 비어 있으면 그 QR을 보인다.
  const arrived = () => {
    if (!root.isConnected) { window.removeEventListener('ces-record', arrived); return; }
    const box = root.querySelector('.in-form input');
    if (box && !box.value && getLinkedin()) show(getLinkedin());
  };
  window.addEventListener('ces-record', arrived);
  return root;
}
