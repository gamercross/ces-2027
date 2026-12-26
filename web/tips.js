// 안내 칸: 글과 "언제 보이나"를 여기 한 곳에 둔다. 지도 탭의 첫 화면(web/views/find.js)이 닫을 수 있는 칸 하나(tipBox)로 붙인다.
// 지금은 "홈 화면에 추가" 하나뿐이다. 다른 안내가 생기면 TIPS에 한 줄을 더한다(칸은 늘 하나만 보인다: 위에서부터 첫 번째).

import { el } from './dom.js';
import { load, save } from './store.js';
import { askInstall, offline } from './offline.js';

// 앱 안의 창(카카오톡 · 네이버 · 인스타그램 · 페이스북 · 라인 · 다음). 안드로이드는 다른 앱이 띄운 창("; wv)")도 같이 본다.
const INAPP = /KAKAOTALK|NAVER|Instagram|FBAN|FBAV|FB_IAB|Line\/|DaumApps/i;
// 안드로이드에서 크롬이 아닌 브라우저(메뉴 자리가 달라 "오른쪽 위 점 셋"이라고 말하지 않는다).
const NOT_CHROME = /SamsungBrowser|EdgA|OPR\/|Whale|Firefox|DuckDuckGo/i;

// 브라우저 탭(또는 앱 안의 창)으로 열렸나. 홈 화면 앱으로 열렸거나 컴퓨터면 null.
//   'safari'        : 아이폰 · 아이패드의 Safari 탭이다. 공유 단추에 "홈 화면에 추가"가 있다.
//   'inapp'         : 아이폰의 앱 안 창(카카오톡 등)이다. 먼저 Safari로 옮겨야 한다.
//   'android'       : 안드로이드의 브라우저 탭이다. 설치 창을 띄울 수 있으면 단추, 없으면 메뉴에서 찾는다.
//   'android-inapp' : 안드로이드의 앱 안 창이다. 먼저 크롬으로 옮겨야 한다.
//   'android-line'  : 안드로이드 라인 안이다. 라인만 바깥 브라우저로 여는 공식 길이 있어 단추를 같이 보인다.
// 왜 알리나: 아이폰은 Safari 탭과 홈 화면 앱의 자료가 따로이고, 탭에만 둔 자료는 오래 안 쓰면 지워질 수 있다.
//   앱 안의 창은 홈 화면에 추가할 수 없고, 거기서 만든 명함은 브라우저로 옮겨 가지 않는다.
export function homeKind(nav = navigator, standalone = nav.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches) {
  if (standalone) return null;
  const ua = nav.userAgent || '';
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && nav.maxTouchPoints > 1);
  if (ios) return INAPP.test(ua) || /CriOS|FxiOS|EdgiOS/.test(ua) ? 'inapp' : 'safari';
  if (!/Android/.test(ua)) return null;
  if (/Line\//i.test(ua)) return 'android-line';
  return INAPP.test(ua) || /; wv\)/.test(ua) ? 'android-inapp' : 'android';
}

// 라인 안에서 바깥 브라우저로 여는 주소. 라인의 공식 글에 있는 길이다(주소 뒤에 openExternalBrowser=1).
//   https://developers.line.biz/en/docs/line-login/using-line-url-scheme/ (2026-12-04에 봄)
// 카카오톡 · 네이버 · 인스타그램 · 페이스북은 공식 글에서 확인되는 길이 없어 단추를 두지 않는다(글로만 알린다).
export function outsideUrl(href = location.href) {
  const url = new URL(href);
  url.searchParams.set('openExternalBrowser', '1');
  return url.href;
}

// 안내들. when: 'before'(명함을 만들기 전) · 'after'(명함이 있다).
// text: 보일 글(두 줄 안). act(있으면): 글 옆의 단추 하나 { label, href | run }.
export const TIPS = [
  {
    id: 'home',
    when: () => homeKind(),
    text: (kind, when, ua = navigator.userAgent || '') => {
      if (kind === 'inapp') return 'Safari로 연 뒤 공유 단추에서 "홈 화면에 추가"를 눌러요.';
      if (kind === 'safari') return when === 'before'
        ? '먼저 아래 공유 단추에서 "홈 화면에 추가"를 눌러요. 그 아이콘으로 열어 명함을 만들어요.'
        : '아래 공유 단추에서 "홈 화면에 추가"를 눌러요. 인터넷 없이도 열려요.';
      if (kind === 'android-inapp' || kind === 'android-line') return `${when === 'before' ? '먼저 ' : ''}메뉴에서 "다른 브라우저로 열기"를 눌러 크롬으로 열어요.`;
      if (offline.install) return '홈 화면에 두면 전시장에서 바로 열어요.';
      return `${NOT_CHROME.test(ua) ? '브라우저 메뉴' : '오른쪽 위 점 셋 메뉴'}에서 "홈 화면에 추가"를 눌러요.`;
    },
    act: (kind) => (kind === 'android-line' ? { label: '바깥 브라우저로 열기', href: outsideUrl() }
      : kind === 'android' && offline.install ? { label: '홈 화면에 추가', run: askInstall }
        : null),
  },
];

const CLOSED = 'tipsClosed.v1';
const closedIds = () => load(CLOSED, []);
const close = (id) => save(CLOSED, [...new Set([...closedIds(), id])]);

// 지금 보일 안내 하나. 닫은 것은 건너뛴다. 없으면 null. { id, text, act }
export function currentTip(when) {
  const closed = closedIds();
  for (const tip of TIPS) {
    if (closed.includes(tip.id)) continue;
    const kind = tip.when();
    if (kind) return { id: tip.id, text: tip.text(kind, when), act: tip.act?.(kind) || null };
  }
  return null;
}

// 홈 화면에 추가를 마쳤으면 그 안내는 이 폰에서 다시 띄우지 않는다(닫은 것과 같다).
// 칸이 떠 있으면 그 자리에서 사라지게 한 번 더 알린다(web/offline.js도 같은 일을 듣지만 차례를 믿지 않는다).
if (typeof window !== 'undefined') window.addEventListener('appinstalled', () => { close('home'); window.dispatchEvent(new Event('ces-offline')); });

// 닫을 수 있는 칸 하나. 닫으면 이 폰에서는 다시 안 뜬다. 보일 것이 없으면 null.
// 설치 창을 띄울 수 있게 되면(또는 설치를 마치면) 칸이 그 자리에서 바뀐다. 화면에서 떨어진 칸은 더 듣지 않는다.
export function tipBox(when) {
  const first = currentTip(when);
  if (!first) return null;
  const text = el('p');
  const acts = el('span', { class: 'tip-acts' });
  const box = el('aside', { class: 'tip-box', 'data-tip': first.id, role: 'note' }, text, acts);
  const shut = () => el('button', { class: 'pick', type: 'button', text: '닫기', 'aria-label': '안내 닫기', onclick: () => { close(first.id); box.remove(); } });
  function paint() {
    const tip = currentTip(when);
    if (!tip || tip.id !== first.id) { box.remove(); return; }
    text.textContent = tip.text;
    const go = !tip.act ? null
      : tip.act.href ? el('a', { class: 'pick tip-go', href: tip.act.href, text: tip.act.label })
        : el('button', { class: 'pick tip-go', type: 'button', text: tip.act.label, onclick: tip.act.run });
    box.classList.toggle('roomy', !!go);
    acts.replaceChildren(...(go ? [go, shut()] : [shut()]));
  }
  paint();
  let seen = false;
  const repaint = () => {
    if (box.isConnected) { seen = true; paint(); } else if (seen) window.removeEventListener('ces-offline', repaint);
  };
  window.addEventListener('ces-offline', repaint);
  return box;
}
