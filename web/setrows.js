// 홈과 설정이 같이 쓰는 설정 조각(R77): 글자 크기 · 화면 색 · 알림. 같은 설정이 두 곳에 따로 살지 않게 여기 한 벌만 둔다.
// 홈(web/views/home.js)은 이 셋 + "설정 모두 보기"를, 설정 탭(web/views/settings.js)은 이 셋 + 나머지 줄을 보인다.
// 고르는 것(칸 단추)은 누르면 바로 남는다. "저장" 단추가 없다.

import { el } from './dom.js';
import { getTextSize, getTheme, setTextSize, setTheme } from './store.js';
import { alerts, askPermission, checkAlerts } from './notify.js';
import { rowState } from './rows.js';

const THEMES = [
  { k: 'auto', ko: '자동' },
  { k: 'light', ko: '밝게' },
  { k: 'dark', ko: '어둡게' },
];
const SIZES = [
  { n: 1, ko: '기본' },
  { n: 2, ko: '크게' },
  { n: 3, ko: '더 크게' },
  { n: 4, ko: '가장 크게' },
];

// 칸 단추 한 묶음: 이름 한 줄 + 고르는 칸들. 고른 칸은 aria-pressed.
function segGroup(label, cls, buttons) {
  return el('div', { class: 'setgroup' },
    el('p', { class: 'label', text: label }),
    el('div', { class: `segs ${cls}`.trim(), role: 'group', 'aria-label': label }, buttons));
}

// 글자 크기(네 단계): 고르면 모든 화면에 바로 적용된다.
export function sizeGroup() {
  const buttons = SIZES.map((s) => el('button', { class: 'seg', type: 'button', 'data-text-pick': String(s.n), text: s.ko, onclick: () => {
    setTextSize(s.n);
    window.cesText?.apply();
    paint();
  } }));
  function paint() {
    const now = getTextSize();
    for (const b of buttons) b.setAttribute('aria-pressed', b.dataset.textPick === String(now) ? 'true' : 'false');
  }
  paint();
  return segGroup('글자 크기', 'textsegs', buttons);
}

// 화면 색(자동 · 밝게 · 어둡게): 고르면 그 자리에서 바뀐다(쪽을 다시 열지 않는다).
// 지도 · QR은 색을 불러올 때 한 번 읽는다(web/tokens.js). 이미 읽은 뒤에 색을 바꿨으면 다음 화면으로 갈 때 뼈대(app.js)가 한 번 다시 연다.
export function themeGroup() {
  const buttons = THEMES.map((t) => el('button', { class: 'seg', type: 'button', 'data-theme-pick': t.k, text: t.ko, onclick: () => {
    if (getTheme() === t.k) return;
    setTheme(t.k);
    window.cesTheme?.apply();
    paint();
    let read = true;
    try { read = performance.getEntriesByType('resource').some((r) => /\/tokens\.js(\?|$)/.test(r.name)); } catch { /* 알 수 없으면 읽은 것으로 본다 */ }
    if (read) window.cesColorsStale = true;
  } }));
  function paint() {
    const now = getTheme();
    for (const b of buttons) b.setAttribute('aria-pressed', b.dataset.themePick === now ? 'true' : 'false');
  }
  paint();
  return segGroup('화면 색', '', buttons);
}

// 알림: 지금 상태 + 켤 수 있을 때만 "켜기". 막혔을 때만 고치는 법 한 줄.
export function notifyRow() {
  const { s, main } = rowState('알림');
  const hint = el('p', { class: 'setrow-hint', role: 'status' });
  const button = el('button', { class: 'pick', type: 'button', text: '켜기', 'aria-label': '알림 켜기', hidden: true, onclick: async () => { await askPermission(); checkAlerts(); } });
  const li = el('li', { class: 'setrow' }, main, button);
  function paint() {
    if (!li.isConnected && paint.seen) { window.removeEventListener('ces-alerts', paint); return; }
    if (li.isConnected) paint.seen = true;
    s.textContent = { granted: '켜져 있어요', default: '꺼져 있어요', denied: '막혀 있어요', unsupported: '쓸 수 없어요' }[alerts.state] || '';
    // 상태가 문제일 때만 한 줄: 왜 안 되고 어디서 켜는가
    hint.textContent = alerts.state === 'denied' ? '브라우저 주소창 옆 사이트 설정에서 알림을 허용해요.'
      : alerts.state === 'unsupported' ? '아이폰은 홈 화면에 추가한 뒤에 켤 수 있어요.'
      : alerts.error || '';
    hint.hidden = !hint.textContent;
    button.hidden = alerts.state !== 'default';
  }
  paint();
  window.addEventListener('ces-alerts', paint);
  return [li, el('li', { class: 'setrow-more' }, hint)];
}
