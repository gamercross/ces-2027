// 가기 전 챙길 것(#/prep): 묶음(제목 + 줄) 한 줄기 공지 목록.
// 줄마다 체크 · 글 · (있으면) 언제 · 작은 글 「더」(120자 넘으면 두 줄만 보이고 눌러 펼침).
// 체크 · 내 목록 · 내가 더한 줄은 모두 이 폰(localStorage)에만 남는다. 글은 모두 글자(textContent)로만 그린다.

import { el } from '../dom.js';
import { getPrepDone, getPrepExtra, getPrepList, setPrepDone, setPrepExtra, setPrepList } from '../store.js';
import { activePrep, MORE_CLAMP, MAX_PREP_BYTES, MAX_PREP_ROWS, parsePrepList, prepCounts } from '../prep.js';

const BLOCKED = '이 폰에 저장하지 못했다. 사생활 보호 창이면 보통 창으로 다시 연다.';
// 짧은 붙임표 낱말(날짜 · e-SIM 등)만 한 칸으로 묶어 붙임표 뒤에서 끊기지 않게 한다. 긴 글은 칸 안에서 줄을 바꾼다.
const tie = (s) => String(s).split(/(\S*-\S*)/).filter(Boolean).map((w) => (w.includes('-') && w.length <= 20 ? el('span', { class: 'fc-tie', text: w }) : w));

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

export async function render() {
  let doneMap = getPrepDone();
  let extra = getPrepExtra();
  let custom = getPrepList();
  const expanded = new Set();

  const title = el('h1');
  const countLine = el('p', { class: 'prep-count', role: 'status', 'aria-live': 'polite' });
  const warnLine = el('p', { class: 'note warn', role: 'alert', hidden: true });
  const sheet = el('section', { class: 'panel prep-sheet' });
  const groupsBox = el('div', { class: 'prep-groups' });

  const sayBlocked = (ok) => {
    warnLine.hidden = ok;
    warnLine.textContent = ok ? '' : BLOCKED;
  };

  function paintHead() {
    const { doc } = activePrep(custom);
    const { total, done } = prepCounts(doc, extra, doneMap);
    title.textContent = doc.이름 || '가기 전 챙길 것';
    countLine.textContent = `${total}개 가운데 ${done}개 했어요`;
  }

  function makeRow(item, { removable = false } = {}) {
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
      whenText ? el('span', { class: 'prep-when' }, tie(whenText)) : null);

    const textCol = el('span', { class: 'prep-text' },
      headLine,
      moreText && !longMore ? el('span', { class: 'prep-more' }, tie(moreText)) : null);

    const label = el('label', { class: 'prep-row' }, box, textCol);

    let moreBtn = null;
    if (longMore) {
      const isOpen = expanded.has(id);
      const body = el('span', { class: isOpen ? 'prep-more' : 'prep-more clamp' }, tie(moreText));
      const cue = el('span', { class: 'prep-more-cue', text: isOpen ? '접기' : '더 보기' });
      moreBtn = el('button', {
        type: 'button',
        class: 'prep-more-btn',
        'aria-expanded': isOpen ? 'true' : 'false',
        onclick: () => {
          const next = !expanded.has(id);
          if (next) expanded.add(id); else expanded.delete(id);
          body.classList.toggle('clamp', !next);
          cue.textContent = next ? '접기' : '더 보기';
          moreBtn.setAttribute('aria-expanded', next ? 'true' : 'false');
        },
      }, body, cue);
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
          paintAll();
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

    cb.addEventListener('change', () => {
      const on = cb.checked;
      const next = { ...doneMap };
      if (on) next[id] = true; else delete next[id];
      doneMap = next;
      li.classList.toggle('done', on);
      sayBlocked(setPrepDone(doneMap));
      paintHead();
    });

    return li;
  }

  // ---- 내 줄 하나 더하기 ----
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
    paintAll();
    addInput.focus();
  });

  // ---- 내 목록 넣기 · 기본 목록으로 ----
  const openBtn = el('button', { class: 'btn ghost prep-open-import', type: 'button', text: '내 목록 넣기', 'aria-expanded': 'false' });
  const resetBtn = el('button', { class: 'btn ghost prep-reset', type: 'button', text: '기본 목록으로', hidden: true });
  const importStatus = el('p', { class: 'note', role: 'status' });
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
    el('p', { class: 'note', text: '넣은 목록은 이 폰에만 남는다. 같은 id의 체크와 내가 더한 줄은 그대로 남는다.' }));

  const showImportError = (msg) => {
    importError.textContent = msg;
    importError.hidden = !msg;
  };
  const toggleImport = (open) => {
    importPanel.hidden = !open;
    openBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (!open) showImportError('');
    else pasteInput.focus();
  };
  openBtn.addEventListener('click', () => toggleImport(importPanel.hidden));
  closeImportBtn.addEventListener('click', () => { toggleImport(false); openBtn.focus(); });

  function applyRaw(raw, bytes) {
    const res = parsePrepList(raw, bytes);
    if (!res.ok) {
      showImportError(res.error);
      return;
    }
    const ok = setPrepList(res.doc);
    sayBlocked(ok);
    if (!ok) {
      showImportError(BLOCKED);
      return;
    }
    custom = res.doc;
    pasteInput.value = '';
    showImportError('');
    toggleImport(false);
    importStatus.textContent = `내 목록(${res.count}개)으로 바꿨다.`;
    paintAll();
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
    const ok = setPrepList(null);
    sayBlocked(ok);
    if (!ok) return;
    custom = null;
    showImportError('');
    importStatus.textContent = '기본 목록으로 되돌렸다.';
    paintAll();
  });

  function paintAll() {
    const { doc, mine } = activePrep(custom);
    resetBtn.hidden = !mine;
    const sections = doc.묶음.map((g) => el('section', { class: 'prep-group', 'aria-labelledby': `prep-g-${g.id}` },
      el('h2', { id: `prep-g-${g.id}` }, tie(g.제목)),
      el('ul', { class: 'prep-list' }, g.줄.map((item) => makeRow(item)))));
    if (extra.length) {
      sections.push(el('section', { class: 'prep-group', 'aria-labelledby': 'prep-g-extra' },
        el('h2', { id: 'prep-g-extra', text: '내가 더한 것' }),
        el('ul', { class: 'prep-list' }, extra.map((item) => makeRow(item, { removable: true })))));
    }
    groupsBox.replaceChildren(...sections);
    paintHead();
  }

  sheet.append(groupsBox, addForm);
  paintAll();

  const foot = el('div', { class: 'prep-foot' },
    el('div', { class: 'prep-foot-acts' }, openBtn, resetBtn),
    importStatus,
    importPanel);

  return el('div', { class: 'page prep-page' },
    el('section', { class: 'head' }, title, countLine, warnLine),
    sheet,
    foot);
}
