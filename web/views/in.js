// 링크드인(#/in): 내 링크드인 주소를 한 번 적어 두면 QR을 화면 가득 보인다. 종이 명함 대신 이것을 보여 준다.
// QR은 폰에서 만든다(인터넷 없이 뜬다). 주소는 이 폰에만 남는다. 찍는 쪽 폰은 링크드인을 열 때 인터넷을 쓴다.
// 명함(#/card)에 적어 둔 링크드인 주소가 있으면 그것을 먼저 쓴다.

import { el } from '../dom.js';
import { getLinkedin, getProfile, setLinkedin } from '../store.js';
import { linkedinUrl } from '../cardcode.js';
import { qrSvg } from '../qr.js';
import { sizeGroup } from '../setrows.js';

export function render() {
  const root = el('div', { class: 'stack in-view' });

  // 글자 크기: 명함 화면 아래에 있던 것을 탭에서 닿는 이 화면에도 둔다.
  const sizes = () => el('section', { class: 'panel nc-text' }, sizeGroup());

  function edit(now) {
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
      setLinkedin(url);
      show(url);
    });
    root.replaceChildren(el('h1', { text: '링크드인' }), el('p', { class: 'note', text: '주소는 이 폰에만 남아요.' }), form, sizes());
  }

  function show(url) {
    const box = el('div', { class: 'in-qr' }, qrSvg(url, '내 링크드인 QR'));
    root.replaceChildren(
      el('h1', { text: '링크드인' }),
      box,
      el('p', { class: 'in-url', text: url.replace(/^https:\/\/www\./, '') }),
      el('button', { class: 'btn ghost in-edit', type: 'button', text: '주소 고치기', onclick: () => edit(url) }),
      sizes());
  }

  const saved = getLinkedin() || linkedinUrl(getProfile()?.linkedin || '') || '';
  if (saved) show(saved); else edit('');
  return root;
}
