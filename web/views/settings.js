// 설정: 맨 위에 글자 크기(네 단계) · 화면 색, 아래는 "이름 왼쪽 · 상태나 단추 오른쪽" 한 줄 목록. 설명 문단은 상태가 문제일 때만 한 줄.
// 명함 · 알림 · 인터넷 없이 · 저장 공간 · 내보내기 · 자료. 폰 안에서만 일어나고 밖으로 보내지 않는다.

import { el, num, out } from '../dom.js';
import { getExhibitors, getInfo, getMeta, getPlaces } from '../data.js';
import { clearMine, getDiary, getInterests, getProfile, getTalks, getTextSize, getTheme, setTextSize, setTheme, tagKo } from '../store.js';
import { getGoal, getPeople, setGoal } from '../people-store.js';
import { readGoal } from '../people.js';
import { dropAllAudio } from '../audio-store.js';
import { bundle, fileName, talksFor } from '../diary.js';
import { officialLinks } from '../share.js';
import { handFile } from '../handoff.js';
import { askInstall, offline, reopen, savedState } from '../offline.js';
import { alerts, askPermission, checkAlerts, getPaper, getReview, setReviewDay } from '../notify.js';
import { readReviewDay, reviewWindow, shortDay } from '../alerts.js';
import { paperPanel } from './card.js';
import { fileRows } from './settings-files.js';
import { createCardShell } from '../plancard.js';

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

// 한 줄: 왼쪽에 이름(+ 상태 한 줄), 오른쪽에 글자 단추 하나. 줄 높이 56px 이상.
function row(label, state, action) {
  return el('li', { class: 'setrow' },
    el('div', { class: 'setrow-main' }, el('b', { text: label }), state ? el('span', { class: 'setrow-state', text: state }) : null),
    action || null);
}
const rowState = (label) => { const s = el('span', { class: 'setrow-state' }); return { s, main: el('div', { class: 'setrow-main' }, el('b', { text: label }), s) }; };

// ---- 맨 위: 글자 크기 + 화면 색
function sizeBox() {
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
  return el('section', { class: 'panel' },
    el('h2', { text: '글자 크기' }),
    el('div', { class: 'segs textsegs', role: 'group', 'aria-label': '글자 크기' }, buttons),
    // 고르면 바로 바뀌는 보기: 줄 하나와 같은 꼴
    el('div', { class: 'stop preview', 'aria-label': '글자 크기 보기' },
      el('div', { class: 'stop-open' },
        el('span', { class: 'no', text: '1' }),
        el('span', { class: 'stop-main' },
          el('span', { class: 'name', text: '1NCE' }),
          el('span', { class: 'where', text: 'LVCC 노스 홀 · 부스 14731' })))));
}

function themeBox() {
  const buttons = THEMES.map((t) => el('button', { class: 'seg', type: 'button', 'data-theme-pick': t.k, text: t.ko, onclick: () => {
    setTheme(t.k);
    window.cesTheme?.apply();
    paint();
    // 지도 색은 불러올 때 읽는다. 다시 열어 같은 색으로 맞춘다.
    location.reload();
  } }));
  function paint() {
    const now = getTheme();
    for (const b of buttons) b.setAttribute('aria-pressed', b.dataset.themePick === now ? 'true' : 'false');
  }
  paint();
  return el('div', { class: 'setgroup' },
    el('p', { class: 'label', text: '화면 색' }),
    el('div', { class: 'segs', role: 'group', 'aria-label': '화면 색' }, buttons));
}

// ---- 줄들
function cardRow() {
  const profile = getProfile();
  if (!profile) return [row('명함', '아직 없다', el('a', { class: 'pick', href: '#/card', text: '명함 만들기' }))];
  return [
    row('명함', `${profile.nick} · ${tagKo(profile.tag)}`, el('a', { class: 'pick', href: '#/card/show', text: '보여 주기' })),
    row('명함 내용', '이름 · 한 줄 · 걸어온 길 · 연락처', el('a', { class: 'pick', href: '#/card/edit', text: '명함 고치기' })),
    row('명함 파일', '그림 · 인쇄용 PDF · 연락처 파일', el('a', { class: 'pick', href: '#/card', text: '내려받기' })),
  ];
}

function notifyRow() {
  const { s, main } = rowState('알림');
  const hint = el('p', { class: 'setrow-hint', role: 'status' });
  const button = el('button', { class: 'pick', type: 'button', text: '켜기', hidden: true, onclick: async () => { await askPermission(); checkAlerts(); } });
  function paint() {
    s.textContent = { granted: '켜져 있다', default: '꺼져 있다', denied: '막혀 있다', unsupported: '쓸 수 없다' }[alerts.state] || '';
    // 상태가 문제일 때만 한 줄: 왜 안 되고 어디서 켜는가
    hint.textContent = alerts.state === 'denied' ? '알림이 막혀 있다. 브라우저 주소창 옆 사이트 설정에서 알림을 허용한다. 막혀 있어도 갈 곳 탭 위에 띠로 보인다.'
      : alerts.state === 'unsupported' ? '이 브라우저는 알림을 못 쓴다(아이폰은 홈 화면에 추가한 뒤에 켤 수 있다). 대신 갈 곳 탭 위에 띠로 보인다.'
      : alerts.error || '';
    hint.hidden = !hint.textContent;
    button.hidden = alerts.state !== 'default';
  }
  paint();
  window.addEventListener('ces-alerts', paint);
  return [el('li', { class: 'setrow' }, main, button), el('li', { class: 'setrow-more' }, hint)];
}

function offlineRow() {
  const { s, main } = rowState('인터넷 없이');
  const button = el('button', { class: 'pick', type: 'button', text: '홈 화면에 추가', hidden: true, onclick: askInstall });
  // 받아 둔 새 판이 있으면 여기서 늘 볼 수 있다(탭 위의 띠를 닫았어도). 누르면 새 판으로 다시 연다.
  const again = el('button', { class: 'pick', type: 'button', id: 'set-reopen', text: '다시 열기', hidden: true, onclick: (ev) => { ev.currentTarget.disabled = true; reopen(); } });
  function paint() {
    const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    // 담겼나를 말하는 낱말은 홈의 담김 줄과 같은 함수에서 온다(web/offline.js의 savedState).
    const ready = savedState().word;
    const now = offline.version ? `판 ${offline.version}${standalone ? " · 홈 화면" : ""}` : "";
    s.textContent = offline.update ? `새 판이 있다${now ? ` · 지금 ${now}` : ""}` : `${ready}${now ? ` · ${now}` : ""}`;
    again.hidden = !offline.update;
    button.hidden = !offline.install || offline.update;
  }
  paint();
  window.addEventListener('ces-offline', paint);
  return el('li', { class: 'setrow' }, main, again, button);
}

// 받아 둔 모델: 이 폰에서 앱이 쓰는 크기와 "비우기"(받아 둔 받아쓰기 모델 · 옛 번역 모델 찌꺼기). 내 자료는 지우지 않는다.
// 내 자료를 지우는 것은 바로 아래 "이 폰의 내 자료 지우기" 줄이다(둘을 헷갈리지 않게 이름을 나눴다).
function storageRow() {
  const { s, main } = rowState('받아 둔 모델');
  const note = el('p', { class: 'setrow-hint', role: 'status', hidden: true });
  const button = el('button', { class: 'pick', type: 'button', text: '비우기', hidden: true });
  async function paint() {
    try {
      const est = await navigator.storage?.estimate?.();
      if (!est || typeof est.usage !== 'number') { s.textContent = '이 브라우저는 크기를 알려 주지 않는다'; return; }
      const mb = est.usage / 1048576;
      s.textContent = `약 ${mb >= 10 ? Math.round(mb) : mb.toFixed(1)}MB 쓴다`;
      button.hidden = false;
    } catch { s.textContent = '크기를 알 수 없다'; }
  }
  button.addEventListener('click', async () => {
    if (!button.dataset.ask) {
      button.dataset.ask = '1';
      button.textContent = '정말 비우기';
      note.hidden = false;
      note.textContent = '받아 둔 받아쓰기 모델과 옛 번역 모델만 지운다. 내 일기 · 명함 · 갈 곳은 그대로다.';
      setTimeout(() => { if (button.isConnected) { delete button.dataset.ask; button.textContent = '비우기'; } }, 5000);
      return;
    }
    delete button.dataset.ask;
    button.textContent = '비우기';
    try {
      for (const name of ['ces2027keep-speech-v1', 'transformers-cache']) { if (await caches.has(name)) await caches.delete(name); }
      note.textContent = '비웠다. 받아쓰기 모델은 필요할 때 다시 받는다.';
    } catch { note.textContent = '비우지 못했다.'; }
    note.hidden = false;
    paint();
  });
  paint();
  return [el('li', { class: 'setrow' }, main, button), el('li', { class: 'setrow-more', hidden: false }, note)];
}

// 일기 전부와 폰에 있는 대화를(일기 사진과 함께) 파일 하나로 내려받는다. 녹음은 어느 때도 들어가지 않는다. { count: 내려받은 일기 수(없으면 0), photos: 든 사진 수 }.
async function downloadExport() {
  const ready = getDiary().filter((e) => !e.draft);
  if (!ready.length) return { count: 0, photos: 0, how: 'saved' };
  const photos = ready.some((e) => e.photo) ? await (await import('../photo-store.js')).photosFor(ready) : null;
  const text = JSON.stringify(bundle(ready, getProfile(), new Date(), talksFor(ready, getTalks(), true), photos), null, 2);
  // 폰의 공유 창을 쓸 수 있으면 그것으로 건넨다(AirDrop · 파일에 저장이 한 번에 보인다). 아니면 내려받는다. how: 'shared' · 'cancel' · 'saved'.
  const how = await handFile(fileName(getProfile()), text);
  return { count: ready.length, photos: Object.keys(photos || {}).length, how };
}

// 내보내기: 일기 전부와 폰에 있는 대화를 파일 하나로. 녹음은 어느 때도 들어가지 않는다.
function exportRow() {
  const ready = getDiary().filter((e) => !e.draft);
  const status = el('p', { class: 'setrow-hint', role: 'status', hidden: true });
  const button = el('button', { class: 'pick', type: 'button', text: '파일로', 'aria-label': '일기 · 대화 · 사진 전부 파일로', disabled: ready.length === 0, onclick: async () => {
    const { count, photos, how } = await downloadExport();
    status.textContent = how === 'cancel' ? '내보내지 않았다.' : `일기 ${count}개와 폰에 있는 대화${photos ? ` · 사진 ${photos}장` : ''}를 ${how === 'shared' ? '건넸다' : '파일로 내보냈다'}. 녹음은 안 간다.`;
    status.hidden = false;
  } });
  const collect = row('모은 일기 열기', '받은 일기 파일 여러 개를 한 장으로', el('a', { class: 'pick', href: '#/collect', text: '열기' }));
  return [row('내보내기', ready.length ? `일기 ${ready.length}개 · 대화 ${getTalks().length}개${ready.some((e) => e.photo) ? ` · 사진 ${ready.filter((e) => e.photo).length}장` : ''}` : '내보낼 일기가 아직 없다', button), el('li', { class: 'setrow-more' }, status), collect];
}

// 이 폰의 내 자료 지우기: 두 번 확인한다. 첫 확인에서 먼저 내보내기를 권하고, 둘째 확인 뒤에 지운다.
// 지우는 것: 명함 · 관심 · 갈 곳 · 일기 · 만난 사람 · 대화 · 일정 · 설정 · 녹음. 남기는 것: 인터넷 없이 열리게 담아 둔 앱 껍데기.
// 다 지우면 처음 들어온 것처럼 첫 실행 명함부터 시작한다.
function mineCounts() {
  const diary = getDiary().length, people = getPeople().length, plan = getInterests().length;
  const profile = !!getProfile();
  return { diary, people, plan, profile, any: diary + people + plan > 0 || profile };
}
function mineRow(shell) {
  const c = mineCounts();
  const parts = [c.diary ? `일기 ${c.diary}` : '', c.people ? `만난 사람 ${c.people}` : '', c.plan ? `갈 곳 ${c.plan}곳` : ''].filter(Boolean);
  const header = (title) => el('div', { class: 'pcard-top' }, el('h2', { class: 'pcard-tools-title', text: title }), el('button', { class: 'btn ghost pcard-close', type: 'button', text: '닫기', onclick: () => shell.close() }));
  const list = () => {
    const n = mineCounts();
    return el('ul', { class: 'dots', 'aria-label': '지워지는 것' },
      el('li', { text: `일기 ${n.diary}개(넣은 사진 포함) · 만난 사람 ${n.people}명 · 갈 곳 ${n.plan}곳` }),
      el('li', { text: '내 명함과 설정(글자 크기 · 화면 색 · 표시한 것)' }));
  };
  // 첫 확인: 먼저 내보내기를 권한다.
  const first = () => {
    const status = el('p', { class: 'note', role: 'status' });
    const ready = getDiary().filter((e) => !e.draft).length;
    shell.update([
      header('이 폰의 내 자료 지우기'),
      el('p', { class: 'pcard-where', text: '지우기 전에 일기를 내보내 두는 것을 권한다.' }),
      list(),
      el('p', { class: 'note', text: '내보내기 파일에는 일기와 대화와 일기 사진이 들어간다. 지우면 되돌릴 수 없다. 앱 파일(인터넷 없이 열리는 것)은 그대로다.' }),
      status,
      el('div', { class: 'actions' },
        el('button', { class: 'btn', type: 'button', id: 'mine-export', text: ready ? '일기 내보내기' : '내보낼 일기가 없다', disabled: !ready, onclick: async () => { const { count, photos, how } = await downloadExport(); status.textContent = how === 'cancel' ? '내보내지 않았다.' : `일기 ${count}개${photos ? ` · 사진 ${photos}장` : ''}를 ${how === 'shared' ? '건넸다' : '파일로 내보냈다'}.`; } }),
        el('button', { class: 'btn ghost', type: 'button', id: 'mine-next', text: '지우기로 넘어가기', onclick: second })),
      el('button', { class: 'linkish', type: 'button', text: '그만두기', onclick: () => shell.close() }),
    ]);
  };
  // 둘째 확인: 정말 지울지 한 번 더.
  const second = () => {
    const status = el('p', { class: 'note', role: 'status' });
    const go = el('button', { class: 'btn warn-btn', type: 'button', id: 'mine-wipe', text: '지금 지운다', onclick: async () => {
      go.disabled = true;
      const n = clearMine();
      await dropAllAudio();
      if (n === null) { status.textContent = '이 폰의 저장 공간이 막혀 있어 지우지 못했다.'; go.disabled = false; return; }
      window.cesTheme?.apply();
      window.cesText?.apply();
      shell.update([el('p', { class: 'pcard-where', role: 'status', text: '지웠다. 처음부터 시작한다.' })]);
      // 처음 들어온 것처럼 열린다: 명함이 없으니 첫 실행 명함부터.
      setTimeout(() => { history.replaceState(null, '', location.pathname + location.search + '#/'); location.reload(); }, 900);
    } });
    shell.update([
      header('정말 지울까?'),
      el('p', { class: 'pcard-where', text: '이 폰의 내 자료를 지운다. 되돌릴 수 없다.' }),
      list(),
      status,
      el('div', { class: 'actions' }, go, el('button', { class: 'btn ghost', type: 'button', text: '그만두기', onclick: () => shell.close() })),
    ]);
  };
  return row('이 폰의 내 자료', parts.length ? parts.join(' · ') : c.profile ? '명함만 있다' : '아직 없다',
    el('button', { class: 'pick', type: 'button', id: 'mine-open', text: '지우기', 'aria-label': '이 폰의 내 자료 지우기', onclick: (ev) => { shell.open([], ev.currentTarget); first(); } }));
}

// 회사 링크(R48): 관심 회사의 공식 주소: 줄마다 "회사 이름 — 주소"를 글로 복사하거나 파일로 내려받는다. 로그인하지 않고 폰 안에서만 만든다.
// 전시사 자료는 첫 화면에 싣지 않으므로 단추를 누를 때 받는다.
function linksRow() {
  const n = getInterests().length;
  const status = el('p', { class: 'setrow-hint', role: 'status', hidden: true });
  const make = async () => {
    const [data, meta] = await Promise.all([getExhibitors(), getMeta().catch(() => null)]);
    return officialLinks(getInterests(), new Map(data.ex.map((r) => [r[0], r])), data.link, meta?.v || '');
  };
  const say = (t) => { status.textContent = t; status.hidden = false; };
  const copy = el('button', { class: 'pick', type: 'button', text: '복사', 'aria-label': '관심 회사 공식 링크 복사', disabled: n === 0, onclick: async () => {
    try { const r = await make(); await navigator.clipboard.writeText(r.text); say(`${r.count}곳의 링크를 복사했다.`); } catch { say('복사하지 못했다. "파일로"를 쓴다.'); }
  } });
  const file = el('button', { class: 'pick', type: 'button', text: '파일로', 'aria-label': '관심 회사 공식 링크 파일로', disabled: n === 0, onclick: async () => {
    try {
      const r = await make();
      const url = URL.createObjectURL(new Blob([r.text], { type: 'text/plain;charset=utf-8' }));
      const a = el('a', { href: url, download: 'ces2027-관심회사-공식링크.txt' });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      say(`${r.count}곳의 링크를 파일로 내보냈다.`);
    } catch { say('링크를 만들지 못했다. 전시사 자료가 폰에 없을 수 있다.'); }
  } });
  return [row('회사 링크', n ? `관심 회사 ${n}곳의 공식 주소` : '관심 회사가 아직 없다', el('span', { class: 'setrow-btns' }, copy, file)), el('li', { class: 'setrow-more' }, status)];
}

// 종이 명함: 있는지 · 없으면 QR 명함으로 대신. 묻는 곳은 여기 한 곳뿐이다(갈 곳 탭의 띠와 QR 화면에는 두지 않는다).
function paperRow(shell, showFrom) {
  const { s, main } = rowState('종이 명함');
  const paint = () => { const p = getPaper(); s.textContent = p?.has === true ? '있다' : p?.has === false ? '없다 · QR 명함으로 대신' : '아직 안 정했다'; };
  paint();
  window.addEventListener('ces-alerts', paint);
  const open = (ev) => shell.open([
    el('div', { class: 'pcard-top' }, el('h2', { class: 'pcard-tools-title', text: '종이 명함' }), el('button', { class: 'btn ghost pcard-close', type: 'button', text: '닫기', onclick: () => { shell.close(); paint(); } })),
    paperPanel(showFrom),
  ], ev.currentTarget);
  return el('li', { class: 'setrow' }, main, el('button', { class: 'pick', type: 'button', text: '바꾸기', onclick: open }));
}

// 목표(R63): "대화 몇 명 · 링크드인 몇 명". 정하면 일기 탭 맨 위에 지금 / 목표 한 줄이 보인다. 숫자만 0 ~ 99, 비우면 목표 없음.
// 이 폰에만 남고(ces2027.goal.v1) "이 폰의 내 자료 지우기"에 같이 지워진다. 일기 내보내기에는 없다.
function goalRow(shell) {
  const { s, main } = rowState('목표');
  const paint = () => {
    const g = getGoal();
    const parts = [g.talk != null && `대화 ${g.talk}명`, g.linkedin != null && `링크드인 ${g.linkedin}명`].filter(Boolean);
    s.textContent = parts.length ? parts.join(' · ') : '정하지 않았다';
  };
  paint();
  const open = (ev) => {
    const g = getGoal();
    const box = (name, value) => el('input', { name, type: 'text', inputmode: 'numeric', pattern: '[0-9]*', maxlength: 2, autocomplete: 'off', placeholder: '없음', value: value == null ? '' : String(value) });
    const talk = box('goal-talk', g.talk);
    const linkedin = box('goal-linkedin', g.linkedin);
    const bad = () => el('p', { class: 'field-error', role: 'status', hidden: true, text: '0 ~ 99의 숫자만 적는다.' });
    const talkBad = bad();
    const linkedinBad = bad();
    talk.addEventListener('input', () => { talkBad.hidden = true; });
    linkedin.addEventListener('input', () => { linkedinBad.hidden = true; });
    const field = (label, input, err) => el('label', { class: 'field' }, el('span', { class: 'label', text: label }), input, err);
    const save = () => {
      const a = readGoal(talk.value);
      const b = readGoal(linkedin.value);
      talkBad.hidden = !a.bad;
      linkedinBad.hidden = !b.bad;
      if (a.bad || b.bad) return;
      setGoal({ talk: a.value, linkedin: b.value });
      paint();
      shell.close();
    };
    shell.open([
      el('div', { class: 'pcard-top' }, el('h2', { class: 'pcard-tools-title', text: '목표' }), el('button', { class: 'btn ghost pcard-close', type: 'button', text: '닫기', onclick: () => shell.close() })),
      el('p', { class: 'note', text: '정하면 일기 탭 맨 위에 지금 / 목표가 보인다. 비워 두면 목표 없음.' }),
      field('대화 (만난 사람)', talk, talkBad),
      field('링크드인 (팔로우함)', linkedin, linkedinBad),
      el('div', { class: 'actions' }, el('button', { class: 'btn', type: 'button', text: '저장', onclick: save })),
    ], ev.currentTarget);
  };
  return el('li', { class: 'setrow' }, main, el('button', { class: 'pick', type: 'button', text: '정하기', onclick: open }));
}

// 후기(R65): 마지막 날 다음 날부터 7일 동안 탭 위에 "후기를 쓸 때" 띠가 뜬다. 마지막 날은 CES 마지막 전시일(자료의 show.to)이고 여기서 하루를 바꿀 수 있다(비우면 기본값).
// 바꾼 날은 이 폰에만 남고(ces2027.review.v1) "이 폰의 내 자료 지우기"에 같이 지워진다. 우리 연수 일정은 앱 · 레포 어디에도 넣지 않는다.
function reviewRow(shell, showTo) {
  const { s, main } = rowState('후기');
  const span = (last) => { const w = reviewWindow(last || showTo); return w ? `${shortDay(w.from)} ~ ${shortDay(w.to)}에 알린다` : ''; };
  const paint = () => { s.textContent = span(getReview().last); };
  paint();
  const open = (ev) => {
    const day = el('input', { name: 'review-last', type: 'date', value: getReview().last || '' });
    const bad = el('p', { class: 'field-error', role: 'status', hidden: true, text: '날짜를 고른다.' });
    const when = el('p', { class: 'note', role: 'status' });
    const show = () => { const r = readReviewDay(day.value); when.textContent = r.bad ? '' : span(r.value); };
    day.addEventListener('input', () => { bad.hidden = true; show(); });
    show();
    const save = () => {
      const r = readReviewDay(day.value);
      bad.hidden = !r.bad;
      if (r.bad) { day.focus(); return; }
      setReviewDay(r.value);
      paint();
      shell.close();
    };
    shell.open([
      el('div', { class: 'pcard-top' }, el('h2', { class: 'pcard-tools-title', text: '후기' }), el('button', { class: 'btn ghost pcard-close', type: 'button', text: '닫기', onclick: () => shell.close() })),
      el('p', { class: 'note', text: '마지막 날 다음 날부터 7일 동안 "후기를 쓸 때"를 알린다.' }),
      el('label', { class: 'field' }, el('span', { class: 'label', text: '마지막 날' }), day, el('span', { class: 'hint', text: `비우면 CES 마지막 날 ${shortDay(showTo)}` }), bad),
      when,
      el('div', { class: 'actions' },
        el('button', { class: 'btn', type: 'button', text: '저장', onclick: save }),
        el('button', { class: 'btn ghost', type: 'button', text: '비우기', onclick: () => { day.value = ''; bad.hidden = true; show(); } })),
    ], ev.currentTarget);
  };
  return el('li', { class: 'setrow' }, main, el('button', { class: 'pick', type: 'button', text: '바꾸기', 'aria-label': '후기 알리는 날 바꾸기', onclick: open }));
}

// 권한: 막혀 있는 것만 한 줄(왜 안 되고 어디서 켜는가). 물어볼 수 없는 브라우저에서는 줄이 안 보인다.
function permissionRows() {
  const box = el('li', { class: 'setrow-more', hidden: true });
  const names = [['geolocation', '위치'], ['camera', '카메라']];
  (async () => {
    const blocked = [];
    for (const [name, ko] of names) {
      try { const r = await navigator.permissions?.query({ name }); if (r?.state === 'denied') blocked.push(ko); } catch { /* 이 브라우저는 물어볼 수 없다 */ }
    }
    if (!blocked.length) return;
    box.replaceChildren(el('p', { class: 'setrow-hint', text: `${blocked.join(' · ')} 권한이 막혀 있다. 브라우저 주소창 옆 사이트 설정에서 허용한다.` }));
    box.hidden = false;
  })();
  return box;
}

// 자료: 어디서 언제 받은 것인지. 공식 출처와 받은 날짜는 늘 볼 수 있다(눌러서 카드로).
async function dataRow(shell) {
  const [meta, info, places] = await Promise.all([getMeta().catch(() => null), getInfo().catch(() => null), getPlaces().catch(() => null)]);
  const osm = places?.sources?.find((x) => /openstreetmap/.test(x.url)) || null;
  const md = (read) => { const [, m, d] = String(read || '').split('-'); return m ? `${Number(m)}/${Number(d)}` : ''; };
  const open = (ev) => shell.open([
    el('div', { class: 'pcard-top' }, el('h2', { class: 'pcard-tools-title', text: '자료 출처' }), el('button', { class: 'btn ghost pcard-close', type: 'button', text: '닫기', onclick: () => shell.close() })),
    meta ? el('p', {}, `전시사 ${num(meta.exhibitors)}곳 · 받은 날 ${meta.v} · `, out('https://exhibitors.ces.tech/8_0/', 'CES 공식 전시사 검색')) : el('p', { class: 'note', text: '전시사 자료를 아직 받지 못했다.' }),
    // 공식 답에 혁신상 표시가 하나도 없는 날에는 앞서 받은 공식 자료의 표시를 이어받는다(자료 도구). 그 날짜를 사실대로 보인다.
    meta?.awardsFrom ? el('p', { class: 'note', id: 'awards-from', text: `혁신상 표시는 ${meta.awardsFrom} 공식 자료` }) : null,
    info ? el('p', {}, `날짜와 시간 · 오가는 법: ${md(info.show.source.read)} 확인 · `, out(info.show.source.url, '출처')) : null,
    osm ? el('p', {}, `건물 · 길 모양: © OpenStreetMap 기여자 (ODbL) · ${md(osm.edition)} 받음 · `, out(osm.url, '출처')) : null,
    el('p', { class: 'note', text: '부스 자리는 정식 배치도 전이라 홀 안은 짐작이다.' }),
    el('p', { class: 'note', text: '이 앱은 사용 기록을 보내지 않는다. 명함 · 일기 · 갈 곳은 이 폰에만 남는다.' }),
  ], ev.currentTarget);
  const when = meta ? `${md(meta.v)} 받음` : '받지 못했다';
  return row('자료', `${when} · CES 공식`, el('button', { class: 'pick', type: 'button', text: '출처', onclick: open }));
}

export async function render() {
  document.body.classList.remove('pcard-open');
  const shell = createCardShell();
  window.addEventListener('hashchange', () => shell.close(), { once: true });
  const show = (await getInfo().catch(() => null))?.show;
  const showFrom = show?.from || '2027-01-06';
  const showTo = show?.to || '2027-01-09';
  const list = el('ul', { class: 'setlist' },
    ...cardRow(), paperRow(shell, showFrom), goalRow(shell), ...notifyRow(), offlineRow(), ...storageRow(), ...exportRow(), reviewRow(shell, showTo), ...fileRows(), ...linksRow(), mineRow(shell), permissionRows(), await dataRow(shell));
  return el('div', { class: 'page listpage settingspage' },
    el('section', { class: 'head' }, el('h1', { text: '설정' })),
    sizeBox(),
    el('section', { class: 'panel' }, themeBox(), list),
    shell.node);
}
