// 가기 전 준비(#/prep): 출발 전에 볼 것을 한 쪽에 모은다. 위의 칩 한 줄로 갈래를 넘긴다(한 번에 한 갈래만 보인다).
//   지금(#/prep) · 일정(#/prep/sched) · 챙길 것(#/prep/list) · 말하기(#/prep/say) · 참관(#/prep/plan) · 정해진 것(#/prep/ot)
// 챙길 것은 줄마다 체크 · 글 · (있으면) 언제 · 작은 글 「더」(120자 넘으면 두 줄만 보이고 눌러 펼침).
// 일정 · 말하기 · 참관 · 정해진 것은 접는 묶음이다: 한 줄로 보이고 누르면 그 안의 줄이 펼쳐진다.
// 공개판에는 공식 전시 날짜와 기본 챙길 것만 있다. 내 일정 · 말하기 · 참관 계획 · 정해진 것은 「내 목록 넣기」로 폰에 한 번 넣는다.
// 체크 · 내 목록 · 내가 더한 줄은 모두 이 폰(localStorage)에만 남는다. 글은 모두 글자(textContent)로만 그린다.

import { chevron, el, out } from '../dom.js';
import { getInfo } from '../data.js';
import { getInterests, getPrepDone, getPrepExtra, getPrepList, getStops, setPrepDone, setPrepExtra, setPrepList, setStops } from '../store.js';
import { watchDayTurn } from '../dayturn.js';
import { dayKeyOf } from '../days.js';
import { activePrep, dayLabel, MORE_CLAMP, MAX_PREP_BYTES, MAX_PREP_ROWS, nextFold, officialSchedule, parsePrepList, prepCounts, prepDday, prepNext, todayKey } from '../prep.js';

const BLOCKED = '이 폰에 저장하지 못했다. 사생활 보호 창이면 보통 창으로 다시 연다.';
// 갈래: k는 주소의 끝, key는 내 목록의 열쇠(접는 갈래만).
const TABS = [
  { k: 'now', ko: '지금' },
  { k: 'sched', ko: '일정', key: '일정' },
  { k: 'list', ko: '챙길 것' },
  { k: 'say', ko: '말하기', key: '말하기' },
  { k: 'plan', ko: '참관', key: '참관' },
  { k: 'ot', ko: '정해진 것', key: '정해진것' },
];
// 짧은 붙임표 낱말(날짜 · e-SIM 등)만 한 칸으로 묶어 붙임표 뒤에서 끊기지 않게 한다. 긴 글은 칸 안에서 줄을 바꾼다.
const tie = (s) => String(s).split(/(\S*-\S*)/).filter(Boolean).map((w) => (w.includes('-') && w.length <= 20 ? el('span', { class: 'fc-tie', text: w }) : w));
// 영어로만 된 줄은 화면 읽기 도구가 영어로 읽게 알린다.
const isEnglish = (s) => /[A-Za-z]/.test(s) && !/[^\x20-\x7E‘’“”…—–]/.test(s);

function checkSvg() {
  const NS = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', 'm5 12.5 4.5 4.5L19 7.5');
  s.append(p);
  return s;
}

export async function render({ rest = [] } = {}) {
  let doneMap = getPrepDone();
  let extra = getPrepExtra();
  let custom = getPrepList();
  const expanded = new Set(); // 펼쳐 둔 긴 「더」
  const opened = new Map(); // 접는 묶음을 열었나: '갈래:id' → true | false
  let today = todayKey(); // 그릴 때마다 다시 읽는다(paintBody): 앱을 켠 채 밤을 넘겨도 남은 날 · 「오늘」 꼬리표 · 지남이 오늘 것이다
  // 공식 전시 날짜(기본 일정). 못 읽어도 준비 쪽은 열린다.
  const info = await getInfo().catch(() => null);

  const doc = () => activePrep(custom).doc;
  const foldsOf = (key) => {
    const list = doc()[key];
    if (Array.isArray(list) && list.length) return list;
    return key === '일정' ? officialSchedule(info) : [];
  };
  // 보일 갈래: 말하기 · 정해진 것은 내 목록에 있을 때만 칩이 생긴다.
  const tabsNow = () => TABS.filter((t) => !['say', 'ot'].includes(t.k) || foldsOf(t.key).length);
  let tab = tabsNow().some((t) => t.k === rest[0]) ? rest[0] : 'now';

  const warnLine = el('p', { class: 'note warn', role: 'alert', hidden: true });
  const tabsBox = el('div', { class: 'segs prep-tabs', role: 'group', 'aria-label': '준비 갈래' });
  const body = el('div', { class: 'prep-body' });
  let countLine = null; // 지금 보이는 갈래의 "n개 가운데 m개 했어요" 줄(지금 · 챙길 것)

  const sayBlocked = (ok) => {
    warnLine.hidden = ok;
    warnLine.textContent = ok ? '' : BLOCKED;
  };
  const countText = () => {
    const { total, done } = prepCounts(doc(), extra, doneMap);
    return `${total}개 가운데 ${done}개 했어요`;
  };
  const paintCount = () => { if (countLine) countLine.textContent = countText(); };

  // ---- 챙길 줄 하나 (지금 · 챙길 것이 같이 쓴다) ----
  function makeRow(item, { removable = false, late = false } = {}) {
    const id = item.id;
    const moreText = typeof item.더 === 'string' ? item.더.trim() : '';
    const whenText = typeof item.언제 === 'string' ? item.언제.trim() : '';
    const longMore = moreText.length > MORE_CLAMP;
    const checked = !!doneMap[id];

    const cb = el('input', { type: 'checkbox', class: 'prep-cb' });
    cb.checked = checked;
    const mark = el('span', { class: 'prep-mark', 'aria-hidden': 'true' }, checkSvg());
    const box = el('span', { class: 'prep-box' }, cb, mark);

    const headLine = el('span', { class: 'prep-line' },
      el('span', { class: 'prep-title' }, tie(item.글)),
      whenText ? el('span', { class: 'prep-when' }, tie(whenText)) : null,
      late ? el('span', { class: 'prep-late', text: '지남' }) : null);

    const textCol = el('span', { class: 'prep-text' },
      headLine,
      moreText && !longMore ? el('span', { class: 'prep-more' }, tie(moreText)) : null);

    const label = el('label', { class: 'prep-row' }, box, textCol);

    let moreBtn = null;
    if (longMore) {
      const isOpen = expanded.has(id);
      const more = el('span', { class: isOpen ? 'prep-more' : 'prep-more clamp' }, tie(moreText));
      const cue = el('span', { class: 'prep-more-cue', text: isOpen ? '접기' : '더 보기' });
      moreBtn = el('button', {
        type: 'button',
        class: 'prep-more-btn',
        'aria-expanded': isOpen ? 'true' : 'false',
        onclick: () => {
          const next = !expanded.has(id);
          if (next) expanded.add(id); else expanded.delete(id);
          more.classList.toggle('clamp', !next);
          cue.textContent = next ? '접기' : '더 보기';
          moreBtn.setAttribute('aria-expanded', next ? 'true' : 'false');
        },
      }, more, cue);
    }

    let delBtn = null;
    if (removable) {
      delBtn = el('button', {
        type: 'button',
        class: 'btn ghost prep-del',
        onclick: () => {
          extra = extra.filter((x) => x.id !== id);
          const nextDone = { ...doneMap };
          delete nextDone[id];
          doneMap = nextDone;
          const ok1 = setPrepExtra(extra);
          const ok2 = setPrepDone(doneMap);
          sayBlocked(ok1 && ok2);
          paint();
        },
      }, '지우기', el('span', { class: 'sr-only', text: ` ${item.글}` }));
    }

    const li = el('li', { class: checked ? 'prep-item done' : 'prep-item', 'data-id': id },
      removable ? el('div', { class: 'prep-removable' }, label, delBtn) : label,
      moreBtn);

    // 긴 「더」가 있는 줄도 왼쪽 여백을 누르면 체크되게 한다(펼치기 · 지우기 단추는 제외).
    li.addEventListener('click', (ev) => {
      if (ev.target.closest('label, button, input, a')) return;
      cb.click();
    });

    // 체크해도 줄은 제자리에 남는다(지금 갈래의 "다음 할 것"도 다시 들어올 때 바뀐다).
    cb.addEventListener('change', () => {
      const on = cb.checked;
      const next = { ...doneMap };
      if (on) next[id] = true; else delete next[id];
      doneMap = next;
      li.classList.toggle('done', on);
      sayBlocked(setPrepDone(doneMap));
      paintCount();
    });

    return li;
  }

  // ---- 접는 묶음 (일정 · 말하기 · 참관 · 정해진 것) ----
  // 한 줄(날 · 제목 · 한줄)로 보이고, 누르면 안의 줄(때 · 글 · 더)이 펼쳐진다. 줄이 없는 묶음은 접히지 않는 한 줄이다.
  function makeFold(tabKey, fold, openFirst) {
    const key = `${tabKey}:${fold.id}`;
    const day = typeof fold.날 === 'string' ? fold.날 : '';
    const head = el('span', { class: 'prep-fold-head' },
      el('span', { class: 'prep-fold-top' },
        day ? el('span', { class: 'prep-fold-day', text: dayLabel(day) }) : null,
        el('span', { class: 'prep-fold-title' }, tie(fold.제목)),
        day === today ? el('span', { class: 'tag mint', text: '오늘' }) : null),
      fold.한줄 ? el('span', { class: 'prep-fold-line' }, tie(fold.한줄)) : null);
    const cls = `prep-fold${day && day < today ? ' past' : ''}`;
    const rows = Array.isArray(fold.줄) ? fold.줄 : [];
    if (!rows.length) return el('li', { class: `${cls} flat`, 'data-id': fold.id }, head);
    const timed = rows.some((r) => r.때);
    const list = el('ul', { class: timed ? 'prep-frows timed' : 'prep-frows' }, rows.map((r) => el('li', { class: 'prep-frow' },
      timed ? el('span', { class: 'prep-ftime', text: r.때 || '' }) : null,
      el('span', { class: 'prep-ftext' },
        el('span', { class: 'prep-fmain', lang: isEnglish(r.글) ? 'en' : null }, tie(r.글)),
        r.더 ? el('span', { class: 'prep-more', lang: isEnglish(r.더) ? 'en' : null }, tie(r.더)) : null))));
    const box = el('details', { class: 'more' }, el('summary', {}, head), list);
    box.open = opened.has(key) ? opened.get(key) : openFirst;
    box.addEventListener('toggle', () => opened.set(key, box.open));
    return el('li', { class: cls, 'data-id': fold.id }, box);
  }

  function foldList(tabKey, folds) {
    // 날짜가 있는 갈래는 오늘이거나 오늘 뒤인 첫 날을 열어 둔다.
    const first = nextFold(folds, today);
    return el('ul', { class: 'prep-folds' }, folds.map((f) => makeFold(tabKey, f, !!first && f.id === first.id)));
  }

  // 아래쪽의 "내 목록에 넣으면 보여요" 한 줄 + 넣는 곳으로 가는 글자 단추.
  const hintMine = (text) => el('div', { class: 'prep-hint' },
    el('p', { class: 'note', text }),
    el('button', { class: 'btn ghost prep-go-import', type: 'button', text: '내 목록 넣기', onclick: () => { select('list'); toggleImport(true); } }));

  // ---- 갈래: 지금 ----
  function paintNow() {
    const d = doc();
    const { mine } = activePrep(custom);
    const dday = prepDday(d, today);
    const next = prepNext(d, extra, doneMap, today, 3);
    countLine = el('p', { class: 'prep-count', role: 'status', 'aria-live': 'polite', text: countText() });
    const todo = el('section', { class: 'panel prep-sheet', 'aria-labelledby': 'prep-next-h' },
      el('h2', { id: 'prep-next-h', text: '다음 할 것' }),
      next.length
        ? el('ul', { class: 'prep-list' }, next.map(({ row, late }) => makeRow(row, { late })))
        : el('p', { class: 'prep-alldone', text: '다 챙겼어요' }),
      el('div', { class: 'prep-now-foot' },
        countLine,
        el('button', { class: 'btn ghost prep-go-list', type: 'button', text: '모두 보기', onclick: () => select('list') })));
    const coming = nextFold(foldsOf('일정'), today);
    const sched = coming ? el('button', { class: 'panel prep-next-day', type: 'button', onclick: () => select('sched') },
      el('span', { class: 'prep-next-text' },
        el('span', { class: 'prep-next-label', text: coming.날 === today ? '오늘 일정' : '다음 일정' }),
        el('span', { class: 'prep-next-what' }, tie(`${dayLabel(coming.날)} · ${coming.제목}`)),
        coming.한줄 ? el('span', { class: 'prep-fold-line' }, tie(coming.한줄)) : null),
      chevron()) : null;
    return [
      el('section', { class: 'prep-dday', 'aria-label': '남은 날' },
        el('p', { class: 'prep-dday-big', text: dday.text }),
        el('p', { class: 'prep-dday-sub' }, tie(dday.sub))),
      todo,
      sched,
      mine ? null : hintMine('내 일정 · 말하기 · 참관 계획은 내 목록을 넣으면 여기 보여요. 넣은 것은 이 폰에만 남아요.'),
    ];
  }

  // ---- 갈래: 일정 ----
  function paintSched() {
    const mine = Array.isArray(doc().일정) && doc().일정.length;
    const folds = foldsOf('일정');
    const src = info?.show?.source;
    return [
      el('section', { class: 'panel prep-sheet', 'aria-labelledby': 'prep-sched-h' },
        el('h2', { id: 'prep-sched-h', text: '날짜별 일정' }),
        folds.length ? foldList('sched', folds) : el('p', { class: 'note', text: '일정을 읽지 못했다.' }),
        // 기본 일정은 공식 전시 날짜다. 확인한 날짜와 출처를 묶음 끝에 한 줄로 보인다.
        !mine && info?.show?.note ? el('p', { class: 'note', text: info.show.note }) : null,
        !mine && src?.url ? el('p', { class: 'note prep-src' }, `${src.read} 확인 · `, out(src.url, `CES 공식 ${src.ko}`)) : null),
      mine ? null : hintMine('내 일정(모이는 곳 · 비행기 · 날마다 할 일)은 내 목록에 넣으면 여기 보여요.'),
    ];
  }

  // ---- 갈래: 말하기 · 정해진 것 (내 목록에 있을 때만 칩이 있다) ----
  const paintFolds = (k, title) => () => [
    el('section', { class: 'panel prep-sheet', 'aria-labelledby': `prep-${k}-h` },
      el('h2', { id: `prep-${k}-h`, text: title }),
      foldList(k, foldsOf(TABS.find((t) => t.k === k).key))),
  ];

  // 넣은 동선(R85): 날마다 한 줄. 누르면 지도에서 그 날의 번호 · 차례 선이 열린다. 없으면 [].
  const stopLinks = () => getStops().filter((d) => info && dayKeyOf(info, d.날)).map((d) => el('a', { class: 'prep-picks prep-stops', href: `#/map/day/${dayKeyOf(info, d.날)}` },
    el('span', {}, tie(`${dayLabel(d.날)} 동선 ${d.줄.length}곳 · 지도에서 보기`)),
    chevron()));

  // ---- 갈래: 참관 ----
  function paintPlan() {
    const folds = foldsOf('참관');
    const picks = getInterests().length;
    return [
      el('section', { class: 'panel prep-sheet', 'aria-labelledby': 'prep-plan-h' },
        el('h2', { id: 'prep-plan-h', text: '참관 계획' }),
        stopLinks(),
        folds.length ? foldList('plan', folds) : null,
        el('a', { class: 'prep-picks', href: '#/find' },
          el('span', { text: picks ? `고른 회사 ${picks}곳 · 부스 자리 보기` : '볼 회사 고르기' }),
          chevron())),
      folds.length || getStops().length ? null : hintMine('날마다 갈 곳은 내 목록에 넣으면 여기 보여요.'),
    ];
  }

  // ---- 갈래: 챙길 것 — 내 줄 하나 더하기 ----
  const addInput = el('input', {
    type: 'text',
    class: 'prep-add-input',
    maxlength: '200',
    autocomplete: 'off',
    placeholder: '챙길 것 한 줄 더하기',
    'aria-label': '챙길 것 한 줄 더하기',
  });
  const addError = el('p', { class: 'field-error', role: 'alert', hidden: true });
  const addForm = el('form', { class: 'prep-add' },
    el('div', { class: 'inline' },
      el('label', { class: 'field' }, addInput),
      el('button', { class: 'btn ghost', type: 'submit', text: '더하기' })),
    addError);

  addForm.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const text = addInput.value.trim();
    if (!text) { addInput.focus(); return; }
    if (extra.length >= MAX_PREP_ROWS) {
      addError.textContent = `내가 더한 줄은 ${MAX_PREP_ROWS}개까지만 넣을 수 있다.`;
      addError.hidden = false;
      return;
    }
    addError.hidden = true;
    addError.textContent = '';
    const id = `extra-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    extra = [...extra, { id, 글: text }];
    const ok = setPrepExtra(extra);
    sayBlocked(ok);
    addInput.value = '';
    paint();
    addInput.focus();
  });

  // ---- 갈래: 챙길 것 — 내 목록 넣기 · 기본 목록으로 ----
  const openBtn = el('button', { class: 'btn ghost prep-open-import', type: 'button', text: '내 목록 넣기', 'aria-expanded': 'false' });
  const resetBtn = el('button', { class: 'btn ghost prep-reset', type: 'button', text: '기본 목록으로', hidden: true });
  const importStatus = el('p', { class: 'note', role: 'status' });
  const importLinks = el('div', { class: 'prep-stop-links' });
  const importError = el('p', { class: 'field-error', role: 'alert', hidden: true });
  const pasteInput = el('textarea', {
    class: 'prep-paste',
    rows: '5',
    spellcheck: 'false',
    placeholder: '{"이름":"가기 전 챙길 것","묶음":[{"id":"a","제목":"챙길 것","줄":[{"id":"one","글":"여권"}]}]}',
  });
  const fileInput = el('input', {
    type: 'file',
    accept: '.json,application/json',
    class: 'file-hidden',
    tabindex: '-1',
    'aria-label': '내 목록 JSON 파일 고르기',
  });
  const fileBtn = el('button', { class: 'btn ghost', type: 'button', text: '파일 고르기', onclick: () => fileInput.click() });
  const applyBtn = el('button', { class: 'btn', type: 'submit', text: '목록 넣기' });
  const closeImportBtn = el('button', { class: 'btn ghost', type: 'button', text: '닫기' });
  const importPanel = el('form', { class: 'panel prep-import', hidden: true },
    el('label', { class: 'field' },
      el('span', { class: 'label', text: '내 목록 JSON 붙여 넣기' }),
      pasteInput),
    importError,
    el('div', { class: 'actions' }, applyBtn, fileBtn, closeImportBtn),
    fileInput,
    el('p', { class: 'note', text: '넣은 목록은 이 폰에만 남는다. 챙길 것 · 일정 · 말하기 · 참관 · 정해진 것 · 동선이 한 번에 들어간다. 같은 id의 체크와 내가 더한 줄은 그대로 남는다. 동선만 든 파일은 목록을 바꾸지 않는다.' }));

  const showImportError = (msg) => {
    importError.textContent = msg;
    importError.hidden = !msg;
  };
  function toggleImport(open) {
    importPanel.hidden = !open;
    openBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (!open) showImportError('');
    else pasteInput.focus();
  }
  openBtn.addEventListener('click', () => toggleImport(importPanel.hidden));
  closeImportBtn.addEventListener('click', () => { toggleImport(false); openBtn.focus(); });

  function applyRaw(raw, bytes) {
    const res = parsePrepList(raw, bytes);
    if (!res.ok) {
      showImportError(res.error);
      return;
    }
    // 동선만 든 파일은 챙길 것 목록을 건드리지 않는다. 동선이 없는 파일은 넣어 둔 동선을 건드리지 않는다. 같은 파일을 또 넣으면 같은 것으로 바뀔 뿐 늘지 않는다.
    const before = getStops();
    const ok = (!res.stops || setStops(res.stops)) && (!res.doc || setPrepList(res.doc));
    if (!ok && res.stops) setStops(before); // 저장이 꽉 차 목록을 못 적었으면 동선도 앞의 것으로 둔다
    sayBlocked(ok);
    if (!ok) {
      showImportError(BLOCKED);
      return;
    }
    if (res.doc) custom = res.doc;
    pasteInput.value = '';
    showImportError('');
    toggleImport(false);
    importStatus.textContent = [res.doc ? `내 목록(${res.count}개)으로 바꿨다.` : '', res.stops ? (res.stops.length ? `동선 ${res.stops.map((d) => `${dayLabel(d.날)} ${d.줄.length}곳`).join(' · ')}을 넣었다.` : '동선을 비웠다.') : ''].filter(Boolean).join(' ');
    importLinks.replaceChildren(...(res.stops ? stopLinks() : []));
    paint();
  }

  importPanel.addEventListener('submit', (ev) => {
    ev.preventDefault();
    applyRaw(pasteInput.value);
  });
  pasteInput.addEventListener('keydown', (ev) => {
    if ((ev.metaKey || ev.ctrlKey) && ev.key === 'Enter') {
      ev.preventDefault();
      applyRaw(pasteInput.value);
    }
  });
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) return;
    if (file.size > MAX_PREP_BYTES) {
      showImportError('파일 크기가 100KB를 넘는다. 100KB 안으로 줄여 넣는다.');
      return;
    }
    try {
      const text = await file.text();
      applyRaw(text, file.size);
    } catch {
      showImportError('파일을 읽지 못했다. 다시 골라 본다.');
    }
  });

  resetBtn.addEventListener('click', () => {
    const had = getStops().length;
    const ok = setPrepList(null) && (!had || setStops([]));
    sayBlocked(ok);
    if (!ok) return;
    custom = null;
    showImportError('');
    importStatus.textContent = had ? '기본 목록으로 되돌렸다. 넣은 동선도 뺐다.' : '기본 목록으로 되돌렸다.';
    importLinks.replaceChildren();
    paint();
  });

  const listFoot = el('div', { class: 'prep-foot' },
    el('div', { class: 'prep-foot-acts' }, openBtn, resetBtn),
    importStatus,
    importLinks,
    importPanel);

  function paintList() {
    const { doc: d, mine } = activePrep(custom);
    resetBtn.hidden = !mine && !getStops().length;
    countLine = el('p', { class: 'prep-count', role: 'status', 'aria-live': 'polite', text: countText() });
    const sections = d.묶음.map((g) => el('section', { class: 'prep-group', 'aria-labelledby': `prep-g-${g.id}` },
      el('h3', { id: `prep-g-${g.id}` }, tie(g.제목)),
      el('ul', { class: 'prep-list' }, g.줄.map((item) => makeRow(item)))));
    if (extra.length) {
      sections.push(el('section', { class: 'prep-group', 'aria-labelledby': 'prep-g-extra' },
        el('h3', { id: 'prep-g-extra', text: '내가 더한 것' }),
        el('ul', { class: 'prep-list' }, extra.map((item) => makeRow(item, { removable: true })))));
    }
    return [
      el('section', { class: 'panel prep-sheet', 'aria-labelledby': 'prep-list-h' },
        el('div', { class: 'prep-list-head' },
          el('h2', { id: 'prep-list-h', class: 'prep-list-name' }, tie(d.이름 || '가기 전 챙길 것')),
          countLine),
        el('div', { class: 'prep-groups' }, sections),
        addForm),
      listFoot,
    ];
  }

  const PAINT = { now: paintNow, sched: paintSched, list: paintList, say: paintFolds('say', '말하기'), plan: paintPlan, ot: paintFolds('ot', '정해진 것') };

  // 지금 갈래의 속만 다시 그린다. 「오늘」은 이때의 폰 날짜다.
  function paintBody() {
    today = todayKey();
    countLine = null;
    body.replaceChildren(...PAINT[tab]().filter(Boolean));
    body.dataset.tab = tab;
  }

  // 칩 줄과 지금 갈래를 다시 그린다.
  function paint() {
    const tabs = tabsNow();
    if (!tabs.some((t) => t.k === tab)) tab = 'now';
    tabsBox.replaceChildren(...tabs.map((t) => el('button', {
      class: 'seg', type: 'button', 'data-tab': t.k, 'aria-pressed': t.k === tab ? 'true' : 'false', text: t.ko,
      onclick: () => select(t.k),
    })));
    paintBody();
    showChip();
    // 처음 그릴 때는 아직 화면에 붙기 전이라 너비가 0이다. 붙은 뒤에 한 번 더 민다.
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(showChip);
  }

  // 고른 칩이 칩 줄 안에서 보이게 옆으로만 민다(쪽은 밀지 않는다).
  function showChip() {
    const on = tabsBox.querySelector('[aria-pressed="true"]');
    if (on && tabsBox.scrollWidth > tabsBox.clientWidth) tabsBox.scrollLeft = Math.max(0, on.offsetLeft - (tabsBox.clientWidth - on.offsetWidth) / 2);
  }

  // 갈래를 바꾼다. 주소만 바꿔 끼우고(뒤로 한 번이면 앞 화면) 쪽 맨 위에서 다시 읽는다.
  function select(k) {
    if (k === tab) return;
    tab = k;
    try { history.replaceState(history.state, '', k === 'now' ? '#/prep' : `#/prep/${k}`); } catch { /* 주소를 못 바꿔도 화면은 바뀐다 */ }
    paint();
    window.scrollTo(0, 0);
    tabsBox.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
  }

  paint();

  const page = el('div', { class: 'page prep-page' },
    el('section', { class: 'head' }, el('h1', { text: '가기 전 준비' }), warnLine),
    tabsBox,
    body);

  // 날이 바뀌었으면(web/dayturn.js) 갈래의 속만 다시 그린다. 칩 줄 · 고른 갈래 · 펴 둔 묶음 · 쪽 자리는 그대로 둔다.
  // 글을 쓰는 중이면(한 줄 더하기 · 목록 붙여 넣기) 건드리지 않는다: 칸에서 손을 뗀 뒤에 다시 본다(누르던 단추가 발밑에서 옮겨 가지 않게 조금 뒤에).
  let waiting = false;
  const dayLook = () => {
    if (!page.isConnected) return false;
    if (todayKey() === today) return true;
    const at = document.activeElement;
    if (at && page.contains(at) && (at.tagName === 'TEXTAREA' || (at.tagName === 'INPUT' && at.type === 'text'))) {
      if (!waiting) {
        waiting = true;
        at.addEventListener('blur', () => setTimeout(() => { waiting = false; dayLook(); }, 500), { once: true });
      }
      return true;
    }
    const y = window.scrollY;
    paintBody();
    if (window.scrollY !== y) window.scrollTo(0, y);
    return true;
  };
  watchDayTurn('prep', dayLook);

  // 칩 줄은 굴려도 머리 바로 아래에 붙어 있다. 머리 높이(인터넷 없음 줄이 생기면 달라진다)를 재서 그 아래에 세운다.
  const bar = document.querySelector('.bar');
  if (bar && typeof ResizeObserver === 'function') {
    const watch = new ResizeObserver(() => {
      if (!page.isConnected && page.dataset.seen) { watch.disconnect(); return; }
      if (page.isConnected) page.dataset.seen = '1';
      page.style.setProperty('--prep-top', `${Math.round(bar.getBoundingClientRect().height)}px`);
    });
    watch.observe(bar);
  }

  return page;
}
