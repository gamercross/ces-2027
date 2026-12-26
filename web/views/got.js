// 받은 명함(#card=…, R75): 폰 카메라로 QR을 찍으면 앱이 없어도 열린다. 같은 디자인의 명함과 단추 셋(연락처에 저장 · 그림으로 저장 · 링크드인 열기).
// 남이 만든 주소라고 본다: 숫자 글만 읽고(cardcode.js), 글은 글자로만 그리고, 정해 둔 꼴의 주소만 누를 때 연다. 저절로 어디로도 가지 않는다.
// 앱을 쓰는 사람(명함이 있는 폰)이면 "만난 사람"에 남는다(R34). 앱이 없는 사람의 폰에는 아무것도 남기지 않는다.

import { el, out } from '../dom.js';
import { getProfile } from '../store.js';
import { cleanCard, contacts, decodeCard, edition, personOf } from '../cardcode.js';
import { qrOf } from '../cardface.js';
import { cardCss, createFlip, spoken } from '../cardstage.js';

const WORDS = {
  ko: { of: (n) => `${n} 님의 명함`, save: '연락처에 저장', image: '그림으로 저장', linkedin: '링크드인 열기', flip: '뒤집기', other: 'English', tap: '누르면 뒤집혀요', contacts: '연락처', bad: '명함을 읽지 못했어요', badWhy: '주소가 잘렸거나 바뀌었어요. QR을 다시 찍어요.', saved: '받은 파일을 열면 연락처에 들어가요.', savedImage: '받았어요. 폰의 "다운로드"에 있어요.', shared: '건넸어요.', inapp: '파일이 안 보이면 크롬이나 사파리로 열어 다시 눌러요.', fail: '만들지 못했어요. 다시 눌러 봐요.', made: '명함 내용은 이 주소 안에만 있어요. 서버로 가지 않아요.', app: '글로벌 어학연수 · CES 2027 준비 지도 (비공식)', me: '나도 명함 만들기', home: '앱 열기' },
  en: { of: (n) => `${n}'s card`, save: 'Save contact', image: 'Save images', linkedin: 'Open LinkedIn', flip: 'Flip', other: '한국어', tap: 'Tap to flip', contacts: 'Contact', bad: 'This card could not be read', badWhy: 'The link is cut off or changed. Scan the QR again.', saved: 'Open the downloaded file to add the contact.', savedImage: 'Saved to your downloads.', shared: 'Done.', inapp: 'If no file appears, open this page in Chrome or Safari and try again.', fail: 'Something went wrong. Try again.', made: 'The card lives only in this link. Nothing is sent to a server.', app: 'CES 2027 prep map (unofficial)', me: 'Make your own card', home: 'Open the app' },
};

export async function render({ rest = [] }) {
  await cardCss();
  // 화면의 말은 보는 사람의 폰을 따른다. 명함의 말은 보여 준 사람이 고른 것이다.
  const ui = /^ko/i.test(navigator.language || '') || getProfile() ? 'ko' : 'en';
  const w = WORDS[ui];
  const code = rest.join('/');
  const card = decodeCard(code); // 보여 준 판에 든 것만 쓴다(영어판이면 전화가 없다)
  if (!card) {
    return el('div', { class: 'page', lang: ui },
      el('section', { class: 'panel empty' }, el('h1', { text: w.bad }), el('p', { text: w.badWhy }), el('div', { class: 'actions' }, el('a', { class: 'btn', href: '#/find', text: w.home }))));
  }
  let lang = card.lang;
  // 받은 명함을 다시 남에게 줄 수 있게 뒷면에 QR을 그린다.
  const qr = qrOf(card, 'card');
  const qrIn = (l) => (l === card.lang ? qr : qrOf({ ...card, lang: l }, 'card'));
  const flip = createFlip({ card, lang, qr });
  const open = el('button', { class: 'nc-open', type: 'button', onclick: () => turn() }, flip.node);
  const say = () => open.setAttribute('aria-label', `${spoken(card, flip.side, lang)}. ${w.tap}`);
  const turn = () => { flip.turn(); say(); nextTap.hidden = flip.side !== 'back' || !person; };
  const langBtn = el('button', { class: 'nc-btn', type: 'button', text: lang === 'ko' ? 'English' : '한국어', onclick: () => { lang = lang === 'en' ? 'ko' : 'en'; langBtn.textContent = lang === 'ko' ? 'English' : '한국어'; flip.set({ lang, qr: qrIn(lang) }); say(); } });
  const status = el('p', { class: 'note', role: 'status' });

  // 파일은 열자마자 미리 만든다: 누른 손길 안에서 바로 건네야 하는 폰이 있다.
  const files = import('../cardfile.js').then(async (F) => ({ F, vcf: F.vcfFile(card, lang, qr), png: await F.pngFiles(card, lang, qr) }));
  files.catch(() => {});
  let ready = null;
  files.then((r) => { ready = r; }, () => {});
  const act = (run) => async (ev) => {
    const b = ev.currentTarget;
    b.disabled = true;
    try { status.textContent = await run(ready || await files); } catch { status.textContent = w.fail; }
    b.disabled = false;
  };
  const said = (how, saved) => ({ shared: w.shared, saved, inapp: w.inapp })[how] || '';
  const list = contacts(card, ui, card.lang);
  const li = list.find((c) => c.kind === 'linkedin');
  const acts = el('section', { class: 'panel nc-acts' },
    el('button', { class: 'btn', type: 'button', text: w.save, onclick: act(async ({ F, vcf }) => said(await F.give([vcf]), w.saved)) }),
    el('div', { class: 'nc-pair' },
      el('button', { class: 'btn ghost', type: 'button', text: w.image, onclick: act(async ({ F, png }) => said(await F.give(lang === card.lang ? png : await F.pngFiles(card, lang, qrIn(lang)), { image: true, words: F.HOLD[ui] }), w.savedImage)) }),
      li ? out(li.href, w.linkedin, 'btn ghost') : null),
    status);

  // 앱을 쓰는 사람이면 만난 사람에 남긴다. 내 명함을 내가 열었을 때는 남기지 않는다.
  let person = null;
  let keepBox = null;
  const nextTap = el('button', { class: 'nc-next', type: 'button', hidden: true, 'aria-label': '다음에 할 것 적기', onclick: () => keepBox?.querySelector('input')?.focus() });
  const me = getProfile();
  if (me) keepBox = await keep();
  async function keep() {
    const keyOf = (c) => personOf(c, '1').links.at(-1).key;
    const mine = cleanCard(me);
    // 영어판에는 전화가 없다. 두 판 가운데 하나와 같으면 내 명함이다.
    if ([mine, edition(mine, 'en')].some((c) => keyOf(c) === keyOf(card))) return el('section', { class: 'panel' }, el('p', { class: 'note', text: '내 명함이에요. 상대에게는 이렇게 보여요.' }));
    const K = await import('../cardkeep.js');
    const skip = `ces2027.cardSkip.${code.slice(-24)}`;
    const box = el('section', { class: 'panel nc-kept' });
    const line = el('p', { role: 'status' });
    const put = () => {
      const r = K.keepCard(card, code);
      if (!r.ok) { box.replaceChildren(el('p', { class: 'note', text: '이 폰에 저장하지 못했어요. 사생활 보호 창이면 보통 창으로 다시 열어요.' })); return; }
      person = r.person;
      line.textContent = r.had ? '만난 사람에 이미 있어요.' : '만난 사람에 남겼어요.';
      const next = el('input', { name: 'next', maxlength: 80, autocomplete: 'off', enterkeyhint: 'done', placeholder: '예: 7일 3시에 다시 만나기' });
      const form = el('form', { class: 'nc-nextform' }, el('label', { class: 'field' }, el('span', { class: 'label', text: '다음' }), next), el('button', { class: 'btn ghost', type: 'submit', text: '적기' }));
      form.addEventListener('submit', (ev) => { ev.preventDefault(); if (!next.value.trim()) { next.focus(); return; } if (K.addNext(person.id, next.value)) { undo.hidden = true; line.textContent = '만난 사람의 메모에 날짜와 함께 적었어요.'; next.value = ''; next.blur(); } });
      // 열면 바로 남기는 것은 정한 것이다(R75). 되돌리기 하나를 둔다. 이미 있던 사람은 이번에 바뀐 것이 있을 때만 보인다. 「다음」을 적은 뒤에는 새 사람이든 있던 사람이든 뺀다(적은 글이 같이 사라지지 않게).
      const undo = el('button', { class: 'btn ghost', type: 'button', text: '되돌리기', hidden: !K.changedBy(r), onclick: () => {
        const back = K.undoKeep(r);
        if (back === null) { undo.hidden = true; line.textContent = '그 사이에 이 사람에게 적은 것이 있어 되돌리지 않았어요. 적은 글은 그대로 있어요.'; return; }
        if (!back) { line.textContent = '이 폰에 저장하지 못해 되돌리지 못했어요.'; return; }
        person = null;
        nextTap.hidden = true;
        try { sessionStorage.setItem(skip, '1'); } catch { /* 막힌 폰 */ }
        again(r.had ? '되돌렸어요. 만난 사람은 전의 것 그대로예요.' : '되돌렸어요. 만난 사람에 남기지 않았어요.');
      } });
      box.replaceChildren(line, form, el('div', { class: 'nc-pair' }, undo));
      nextTap.hidden = flip.side !== 'back';
    };
    const again = (said = '남기지 않았어요.') => box.replaceChildren(el('p', { class: 'note', role: 'status', text: said }), el('button', { class: 'btn ghost', type: 'button', text: '만난 사람에 남기기', onclick: () => { try { sessionStorage.removeItem(skip); } catch { /* 막힌 폰 */ } put(); } }));
    let skipped = false;
    try { skipped = !!sessionStorage.getItem(skip); } catch { /* 막힌 폰 */ }
    if (skipped) again(); else put();
    return box;
  }

  say();
  const others = list.filter((c) => c.kind !== 'linkedin');
  return el('div', { class: 'page nc-page nc-got', lang: ui },
    el('section', { class: 'head' }, el('h1', { text: w.of(ui === 'en' ? card.nameEn || card.nick : card.nick) })),
    el('section', { class: 'nc-stage' }, el('div', { class: 'nc-hold-next' }, open, nextTap), el('div', { class: 'nc-under' }, langBtn, el('button', { class: 'nc-btn', type: 'button', text: w.flip, onclick: turn }))),
    acts,
    keepBox,
    others.length ? el('section', { class: 'panel' }, el('h2', { text: w.contacts }), el('ul', { class: 'contacts' }, others.map((c) => el('li', { class: 'contact' }, el('b', { text: c.label }),
      !c.href ? el('span', { class: 'link-text', text: ` ${c.shown}` }) : /^https:/.test(c.href) ? out(c.href, ` ${c.shown}`, 'link-text') : el('a', { class: 'link-text', href: c.href, text: ` ${c.shown}` }))))) : null,
    el('section', { class: 'foot nc-foot' }, el('p', { text: w.made }), el('p', {}, `${w.app} · `, el('a', { href: me ? '#/find' : '#/card', text: me ? w.home : w.me }))));
}
