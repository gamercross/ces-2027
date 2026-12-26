// 설정: 맨 위에 글자 크기(네 단계) · 화면 색, 아래는 줄 목록. 줄은 홈과 같은 꼴이다(web/rows.js): ›는 열린다(줄 전체가 눌린다), 밑줄 글자는 그 자리에서 한다.
// 글자 크기 · 화면 색 · 알림은 홈에도 있고 코드는 한 벌이다(web/setrows.js). 이름만으로 아는 줄에는 설명을 붙이지 않는다(R77). 지금 값과 누른 결과만 보인다.
// 알림 · 인터넷 없이 · 받아 둔 모델 · 내보내기 · 내 자료 지우기 · 자료 출처. 폰 안에서만 일어나고 밖으로 보내지 않는다.
// 설정은 기본 설정만 둔다(12/8 항목 137 "설정은 기본적인 설정을 하는곳"): 앱이 어떻게 보이고 움직이는가 · 자료 백업 · 앱 정보.
// 옮긴 것(지우지 않았다): 명함 · 명함 고치기 · 내려받기 → 홈 "내 명함"(#/card 화면 안에 보여 주기 · 내려받기 · 고치기),
// 모은 일기 열기 · 후기(마지막 날) → 일기 탭 아래 줄(web/views/diary.js). 옛 주소(#/card · #/card/show · #/card/edit · #/collect)는 그대로 열린다.

import { el, num, out } from '../dom.js';
import { getInfo, getMeta, getPlaces, getPlan } from '../data.js';
import { clearMine, getDiary, getInterests, getProfile, getTalks } from '../store.js';
import { getPeople } from '../people-store.js';
import { dropAllAudio } from '../audio-store.js';
import { bundle, fileName, talksFor } from '../diary.js';
import { handFile } from '../handoff.js';
import { askInstall, offline, reopen, savedState } from '../offline.js';
import { fileRows } from './settings-files.js';
import { createCardShell } from '../plancard.js';
import { goRow, row, rowState } from '../rows.js';
import { notifyRow, sizeGroup, themeGroup } from '../setrows.js';

// ---- 줄들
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
    s.textContent = offline.update ? `새 판이 있어요${now ? ` · 지금 ${now}` : ""}` : `${ready}${now ? ` · ${now}` : ""}`;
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
      if (!est || typeof est.usage !== 'number') { s.textContent = '이 브라우저는 크기를 알려 주지 않아요'; return; }
      const mb = est.usage / 1048576;
      s.textContent = `약 ${mb >= 10 ? Math.round(mb) : mb.toFixed(1)}MB 써요`;
      button.hidden = false;
    } catch { s.textContent = '크기를 알 수 없어요'; }
  }
  button.addEventListener('click', async () => {
    if (!button.dataset.ask) {
      button.dataset.ask = '1';
      button.textContent = '정말 비우기';
      note.hidden = false;
      note.textContent = '받아 둔 받아쓰기 모델과 옛 번역 모델만 지워요. 내 일기 · 명함 · 갈 곳은 그대로예요.';
      setTimeout(() => { if (button.isConnected) { delete button.dataset.ask; button.textContent = '비우기'; } }, 5000);
      return;
    }
    delete button.dataset.ask;
    button.textContent = '비우기';
    try {
      for (const name of ['ces2027keep-speech-v1', 'transformers-cache']) { if (await caches.has(name)) await caches.delete(name); }
      note.textContent = '비웠어요. 받아쓰기 모델은 필요할 때 다시 받아요.';
    } catch { note.textContent = '비우지 못했어요.'; }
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
    status.textContent = how === 'cancel' ? '내보내지 않았어요.' : `일기 ${count}개와 폰에 있는 대화${photos ? ` · 사진 ${photos}장` : ''}를 ${how === 'shared' ? '건넸어요' : '파일로 내보냈어요'}. 녹음은 안 가요.`;
    status.hidden = false;
  } });
  return [row('내보내기', ready.length ? `일기 ${ready.length}개 · 대화 ${getTalks().length}개${ready.some((e) => e.photo) ? ` · 사진 ${ready.filter((e) => e.photo).length}장` : ''}` : '내보낼 일기가 아직 없어요', button), el('li', { class: 'setrow-more' }, status)];
}

// 이 폰의 내 자료 지우기: 두 번 확인한다. 첫 확인에서 먼저 내보내기를 권하고, 둘째 확인 뒤에 지운다.
// 지우는 것: 명함 · 관심 · 갈 곳 · 일기 · 만난 사람 · 대화 · 일정 · 설정 · 녹음 · 폰에 넣은 정식 배치도. 남기는 것: 인터넷 없이 열리게 담아 둔 앱 껍데기.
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
    const ul = el('ul', { class: 'dots', 'aria-label': '지워지는 것' },
      el('li', { text: `일기 ${n.diary}개(넣은 사진 포함) · 만난 사람 ${n.people}명 · 갈 곳 ${n.plan}곳` }),
      el('li', { text: '내 명함과 설정(글자 크기 · 화면 색 · 표시한 것)' }));
    getPlan().then((plan) => { if (plan) ul.append(el('li', { text: '폰에 넣은 정식 배치도(파일을 다시 넣으면 돌아와요)' })); }).catch(() => {});
    return ul;
  };
  // 첫 확인: 먼저 내보내기를 권한다.
  const first = () => {
    const status = el('p', { class: 'note', role: 'status' });
    const ready = getDiary().filter((e) => !e.draft).length;
    shell.update([
      header('이 폰의 내 자료 지우기'),
      el('p', { class: 'pcard-where', text: '지우기 전에 일기를 내보내 두는 것을 권해요.' }),
      list(),
      el('p', { class: 'note', text: '내보내기 파일에는 일기와 대화와 일기 사진이 들어가요. 지우면 되돌릴 수 없어요. 앱 파일(인터넷 없이 열리는 것)은 그대로예요.' }),
      status,
      el('div', { class: 'actions' },
        el('button', { class: 'btn', type: 'button', id: 'mine-export', text: ready ? '일기 내보내기' : '내보낼 일기가 없어요', disabled: !ready, onclick: async () => { const { count, photos, how } = await downloadExport(); status.textContent = how === 'cancel' ? '내보내지 않았어요.' : `일기 ${count}개${photos ? ` · 사진 ${photos}장` : ''}를 ${how === 'shared' ? '건넸어요' : '파일로 내보냈어요'}.`; } }),
        el('button', { class: 'btn ghost', type: 'button', id: 'mine-next', text: '지우기로 넘어가기', onclick: second })),
      el('button', { class: 'linkish', type: 'button', text: '그만두기', onclick: () => shell.close() }),
    ]);
  };
  // 둘째 확인: 정말 지울지 한 번 더.
  const second = () => {
    const status = el('p', { class: 'note', role: 'status' });
    const go = el('button', { class: 'btn warn-btn', type: 'button', id: 'mine-wipe', text: '지금 지워요', onclick: async () => {
      go.disabled = true;
      const n = clearMine();
      await dropAllAudio();
      if (n === null) { status.textContent = '이 폰의 저장 공간이 막혀 있어 지우지 못했어요.'; go.disabled = false; return; }
      window.cesTheme?.apply();
      window.cesText?.apply();
      shell.update([el('p', { class: 'pcard-where', role: 'status', text: '지웠어요. 처음부터 시작해요.' })]);
      // 처음 들어온 것처럼 열린다: 명함이 없으니 첫 실행 명함부터.
      setTimeout(() => { history.replaceState(null, '', location.pathname + location.search + '#/'); location.reload(); }, 900);
    } });
    shell.update([
      header('정말 지울까?'),
      el('p', { class: 'pcard-where', text: '이 폰의 내 자료를 지워요. 되돌릴 수 없어요.' }),
      list(),
      status,
      el('div', { class: 'actions' }, go, el('button', { class: 'btn ghost', type: 'button', text: '그만두기', onclick: () => shell.close() })),
    ]);
  };
  return goRow('이 폰의 내 자료', parts.length ? parts.join(' · ') : c.profile ? '명함만 있어요' : '아직 없어요',
    { id: 'mine-open', say: '지우기', name: '이 폰의 내 자료 지우기', onclick: (ev) => { shell.open([], ev.currentTarget); first(); } });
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
    box.replaceChildren(el('p', { class: 'setrow-hint', text: `${blocked.join(' · ')} 권한이 막혀 있어요. 브라우저 주소창 옆 사이트 설정에서 허용해요.` }));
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
    meta ? el('p', {}, `전시사 ${num(meta.exhibitors)}곳 · 받은 날 ${meta.v} · `, out('https://exhibitors.ces.tech/8_0/', 'CES 공식 전시사 검색')) : el('p', { class: 'note', text: '전시사 자료를 아직 받지 못했어요.' }),
    // 공식 답에 혁신상 표시가 하나도 없는 날에는 앞서 받은 공식 자료의 표시를 이어받는다(자료 도구). 그 날짜를 사실대로 보인다.
    meta?.awardsFrom ? el('p', { class: 'note', id: 'awards-from', text: `혁신상 표시는 ${meta.awardsFrom} 공식 자료` }) : null,
    info ? el('p', {}, `날짜와 시간 · 오가는 법: ${md(info.show.source.read)} 확인 · `, out(info.show.source.url, '출처')) : null,
    osm ? el('p', {}, `건물 · 길 모양: © OpenStreetMap 기여자 (ODbL) · ${md(osm.edition)} 받음 · `, out(osm.url, '출처')) : null,
    el('p', { class: 'note', text: '부스 자리는 정식 배치도 전이라 홀 안은 짐작이에요.' }),
    el('p', { class: 'note', text: '이 앱은 사용 기록을 보내지 않아요. 명함 · 일기 · 갈 곳은 이 폰에만 남아요.' }),
  ], ev.currentTarget);
  const when = meta ? `${md(meta.v)} 받음` : '받지 못했어요';
  return goRow('자료', `${when} · CES 공식`, { say: '출처', name: '자료 출처', onclick: open });
}

export async function render() {
  document.body.classList.remove('pcard-open');
  const shell = createCardShell();
  window.addEventListener('hashchange', () => shell.close(), { once: true });
  const list = el('ul', { class: 'setlist' },
    ...notifyRow(), offlineRow(), ...storageRow(), ...exportRow(), ...fileRows(), mineRow(shell), permissionRows(), await dataRow(shell));
  return el('div', { class: 'page listpage settingspage' },
    el('section', { class: 'head' }, el('h1', { text: '설정' })),
    el('section', { class: 'panel setpanel' }, sizeGroup(), themeGroup()),
    el('section', { class: 'panel' }, list),
    shell.node);
}
