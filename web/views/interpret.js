// 통역: 클로드 앱의 실시간 통역을 여는 판(#/interpret, R84). 이 앱은 통역하지 않는다.
// 누르면 시킬 말 한 줄을 복사하고 claude.ai/new?q=<그 한 줄>을 연다. 통역은 클로드 앱에서 언어 카드의 "시작"을 눌러야 열린다.
// 소리 · 위치 · 이름을 모으거나 보내지 않는다. 키도 서버도 없다. 밖으로 가는 것은 누른 사람이 연 주소의 시킬 말 한 줄뿐이다.
// 주소에 #을 붙이지 않는다(붙으면 아이폰이 클로드 앱으로 넘기지 않는다).
// 인터넷이 있고 없음은 app.js가 거는 html[data-offline]을 따라 app.css가 가른다.

import { el, out } from '../dom.js';
import { load, save } from '../store.js';
import { showBig } from '../talk-ui.js';

const ask = (lang) => `${lang}로 말하는 사람과 이야기하게 실시간 통역을 열어 줘. 나는 한국어로 말하고, 상대는 ${lang}로 말해.`;
export const LANGS = [
  { k: 'en', ko: '영어', line: ask('영어') },
  { k: 'es', ko: '스페인어', line: ask('스페인어') },
  { k: 'fr', ko: '프랑스어', line: ask('프랑스어') },
  { k: 'other', ko: '다른 말', line: '다른 말을 쓰는 사람과 이야기하게 실시간 통역을 열어 줘. 나는 한국어로 말해. 상대의 말은 카드에서 내가 고를게.' },
];
export const claudeUrl = (line) => `https://claude.ai/new?q=${encodeURIComponent(line)}`;

const NOTICE = { en: 'AI is translating for us, and our conversation is saved as text.', ko: 'AI가 통역하고, 우리 대화가 글로 저장돼요.' };

// 고른 말은 폰에만 남는다(interpretLang.v1). 아이폰이 앱을 닫았다 새로 열어도 그 말이다. 없거나 모르는 값이면 영어다.
const KEY = 'interpretLang.v1';
const HINT = '누르면 시킬 말이 복사돼요. 클로드의 글 칸이 비어 있으면 붙여 넣어요.';

export function render() {
  const saved = load(KEY, 'en');
  let picked = LANGS.some((l) => l.k === saved) ? saved : 'en';
  const line = el('p', { class: 'link-text it-line' });
  const status = el('p', { class: 'note', role: 'status' });
  const open = out('https://claude.ai/new', '클로드 열기', 'btn wide');
  const segs = LANGS.map((l) => el('button', { class: 'seg', type: 'button', text: l.ko, onclick: () => { picked = l.k; save(KEY, picked); paint(); } }));
  function paint() {
    const now = LANGS.find((l) => l.k === picked);
    segs.forEach((b, i) => b.setAttribute('aria-pressed', LANGS[i].k === picked ? 'true' : 'false'));
    line.textContent = now.line;
    open.href = claudeUrl(now.line);
    status.textContent = HINT;
  }
  // 링크는 막지 않는다. 복사가 막힌 폰에서도 클로드는 열린다. 복사는 누른 그 순간에 시작해야 한다(아이폰).
  open.addEventListener('click', () => {
    const text = line.textContent;
    const failed = () => { status.textContent = '복사하지 못했어요. 위의 시킬 말을 길게 눌러 복사해 클로드 앱의 새 채팅에 붙여 넣어요.'; };
    try {
      navigator.clipboard.writeText(text).then(() => { status.textContent = '시킬 말을 복사했어요. 앱이 안 열리거나 글 칸이 비면 클로드 앱을 직접 열어 새 채팅에 붙여 넣어요.'; }, failed);
    } catch { failed(); }
  });
  paint();

  const canSpeak = globalThis.speechSynthesis && globalThis.SpeechSynthesisUtterance ? { ok: true, why: '' } : { ok: false, why: '이 브라우저는 글을 읽어 주지 못해요' };

  return el('div', { class: 'page interpret-page' },
    el('section', { class: 'head' },
      el('h1', { text: '통역' }),
      el('p', { class: 'note', text: '클로드를 열어 실시간 통역을 시작해요. 이 앱은 통역하지 않아요.' }),
      // 와이파이만 잡히고 인터넷이 안 되는 때는 폰도 앱도 모른다. 그래서 끊긴 줄 몰라도 이 줄은 늘 맨 위에 있다(끊긴 것을 알면 아래 큰 안내가 대신한다).
      el('p', { class: 'label it-on', text: '인터넷이 안 되면 아이폰 「번역」 앱 → 대화를 써요.' })),
    el('section', { class: 'panel it-off' },
      el('p', { class: 'big', text: '인터넷이 없어요. 아이폰 「번역」 앱 → 대화를 써요.' }),
      el('p', { class: 'note', text: '인터넷 없이 쓰려면 쓸 말을 번역 앱에 미리 받아 둬야 해요.' })),
    el('section', { class: 'panel it-on' },
      el('h2', { text: '상대의 말' }),
      el('div', { class: 'toggles', role: 'group', 'aria-label': '상대의 말' }, segs),
      // 단추가 시킬 말보다 위다: 작은 폰 · 큰 글자에서도 번역 앱 줄과 「클로드 열기」가 둘 다 첫 화면에 든다.
      el('div', { class: 'actions' }, open),
      el('p', { class: 'label', text: '시킬 말' }),
      line,
      status),
    el('section', { class: 'panel it-on' },
      el('h2', { text: '상대에게 먼저 알리기' }),
      el('p', { class: 'big it-say', lang: 'en', text: NOTICE.en }),
      el('p', { class: 'note', text: NOTICE.ko }),
      el('div', { class: 'actions' }, el('button', { class: 'btn ghost', type: 'button', text: '크게 띄우기 · 읽어 주기', onclick: () => showBig(NOTICE.en, NOTICE.ko, 'on-device', canSpeak) }))),
    el('section', { class: 'panel it-on' },
      el('h2', { text: '클로드에서 할 일' }),
      el('ol', { class: 'it-steps' },
        el('li', { text: '시킬 말을 보내요.' }),
        el('li', { text: '카드의 내 말이 한국어인지 먼저 보고, 상대 말을 확인해요. 다르면 눌러 바꿔요.' }),
        el('li', { text: '「시작」을 눌러요.' })),
      el('p', { class: 'note', text: '통역 중에 앱을 벗어나거나 화면을 잠그면 통역이 끝나요. 틀릴 수 있으니 병원 · 법 · 급한 일에는 기대지 않아요.' }),
      el('p', { class: 'note', text: '실시간 통역은 클로드 폰 앱에서만 돼요(Pro · Max · Ultra, 베타). 웹이 열리면 클로드 앱을 직접 열어 새 채팅에 붙여 넣어요.' })));
}
