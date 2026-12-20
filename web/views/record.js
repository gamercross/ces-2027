// 내 기록: 한 줄 기록(날짜 · 본 것과 사진 · 배운 것 · 영어 말)과 하루 한 번 "내 미래에 뭐가 달라지나". 모두 이 폰에만 남고 인터넷 없이 써진다.
// 폰 밖으로 나가는 길은 "파일로 받기" 하나다: 기록 전부(사진 · 하루 한 줄 · 대화 글, 녹음은 빼고)를 파일 하나로 만들어 공유 창이나 내려받기로 건넨다.
// 앱은 어디로도 보내지 않고, 번역도 하지 않는다(번역은 폰의 번역 앱에서 하고 결과를 "영어 말"에 붙인다).
// 옛 일기와 같은 자리(diary.v1)를 쓴다: 옛 기록이 여기 그대로 보이고, 옛 칸(회사 · 느낀 점 · 푸는 문제 …)은 고쳐도 남는다. 옛 "이게 뭐였나"가 "본 것"(saw) 칸이다.

import { chevron, el } from '../dom.js';
import { bundle, fileName, talksFor } from '../diary.js';
import { handFile } from '../handoff.js';
import { keepData } from '../offline.js';
import { isFull, dropPhoto, loadPhoto, photosFor, savePhoto } from '../photo-store.js';
import { getDiary, getFuture, getProfile, getTalks, load, save, setDiary, setFuture } from '../store.js';

const DRAFT = 'recordDraft.v1';
const NOTE = 'ces2027.recordNote';
const NO_SAVE = '이 폰에 저장하지 못했다. 사생활 보호 창이면 보통 창으로 다시 연다.';
const FIELDS = [
  { k: 'saw', label: '본 것', rows: 2, max: 600 },
  { k: 'learned', label: '배운 것', rows: 2, max: 600 },
  { k: 'phrase', label: '영어 말', rows: 3, max: 2000, hint: '들은 말이나 할 말. 번역은 폰의 번역 앱에서 하고 뜻도 여기에 붙인다.' },
];

const today = () => { const d = new Date(); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
const oneLine = (s) => String(s || '').split(/\s+/).filter(Boolean).join(' ');
const titleOf = (e) => oneLine(e.saw || e.learned || e.phrase || e.company || e.felt) || (e.photo ? '사진' : '기록');

// 목록의 작은 그림: 사진이 있으면 사진, 없으면 첫 글자.
function thumb(e) {
  const av = el('span', { class: 'no av', 'aria-hidden': 'true', text: [...titleOf(e)][0] });
  if (e.photo) {
    loadPhoto(e.id).then((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const img = el('img', { class: 'av-photo', src: url, alt: '' });
      img.addEventListener('load', () => URL.revokeObjectURL(url), { once: true });
      av.replaceChildren(img);
      av.classList.add('has-photo');
    }).catch(() => {});
  }
  return av;
}

function list(go) {
  const all = getDiary().sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  const day = today();
  const message = sessionStorage.getItem(NOTE) || '';
  sessionStorage.removeItem(NOTE);

  // 하루 한 줄. 적는 대로 폰에 남는다.
  const mine = el('textarea', { rows: 2, maxlength: 600, 'aria-labelledby': 'record-future-h' });
  mine.value = getFuture()[day] || '';
  const mineNote = el('p', { class: 'note', role: 'status' });

  // 파일로 받기. 사진은 화면을 열 때 미리 꺼내 둔다: 누른 뒤에 오래 걸리면 아이폰이 공유 창을 막는다.
  let photos = null;
  const got = el('p', { class: 'note', role: 'status' });
  const take = el('button', { class: 'btn ghost', type: 'button', text: '파일로 받기', disabled: true });
  const paintTake = () => { take.disabled = !photos || (!all.length && !Object.keys(getFuture()).length); };
  photosFor(all).catch(() => ({})).then((p) => { photos = p; paintTake(); });
  take.addEventListener('click', async () => {
    const entries = getDiary();
    const future = getFuture();
    const payload = bundle(entries, getProfile(), new Date(), talksFor(entries, getTalks(), true), photos);
    if (Object.keys(future).length) payload.future = future;
    const how = await handFile(fileName(getProfile()), JSON.stringify(payload, null, 2));
    if (how === 'cancel') { got.textContent = '받지 않았다. 기록은 폰에 그대로 있다.'; return; }
    const lost = entries.filter((e) => e.photo && !photos[e.id]).length;
    got.textContent = `기록 ${entries.length}개 · 하루 한 줄 ${Object.keys(future).length}개를 파일 하나로 ${how === 'shared' ? '건넸다.' : '내려받는다. 파일이 생겼는지 "파일" 앱이나 다운로드에서 확인한다.'}${lost ? ` 사진 ${lost}장은 이 폰에서 꺼내지 못해 빠졌다.` : ''}`;
  });

  mine.addEventListener('input', () => {
    const future = getFuture();
    if (mine.value.trim()) future[day] = mine.value; else delete future[day];
    mineNote.textContent = setFuture(future) ? '' : NO_SAVE;
    paintTake();
  });
  mine.addEventListener('change', () => { if (mine.value.trim() && !mineNote.textContent) { mineNote.textContent = '폰에 남겼다.'; keepData(); } });

  const row = (e) => {
    const title = titleOf(e);
    const sub = [e.learned, e.phrase].map(oneLine).find((s) => s && s !== title);
    return el('li', { class: 'stop' },
      el('button', { class: 'stop-open', type: 'button', onclick: () => go(`#/record/edit/${e.id}`) },
        thumb(e),
        el('span', { class: 'stop-main' },
          el('span', { class: 'name clamp' }, title),
          sub ? el('span', { class: 'where clamp', text: sub }) : null)));
  };

  // 날마다 한 묶음. 지난 날의 하루 한 줄은 그 날 묶음 위에 보인다(기록이 없는 날도). 오늘 한 줄은 맨 위 칸이다.
  const future = getFuture();
  const days = [...new Set([...all.map((e) => e.date), ...Object.keys(future).filter((d) => d !== day)])].sort().reverse();

  return el('div', { class: 'page listpage record-page' },
    el('section', { class: 'head' },
      // 통역 판(#/interpret, R84). 아래 탭 "내 기록"에서 한 번이라 어디서든 두 번 안에 닿는다.
      el('a', { class: 'fc-prep', href: '#/interpret' }, el('span', { text: '통역 · 말로 이야기하기' }), chevron()),
      el('h1', { text: '내 기록' }),
      el('p', { class: 'note', text: '이 폰에만 남는다. 인터넷 없이 써진다.' }),
      message ? el('p', { class: 'note', role: 'status', text: message }) : null),
    el('section', { class: 'panel' },
      el('h2', { id: 'record-future-h', text: '오늘, 내 미래에 뭐가 달라지나' }),
      el('div', { class: 'field' }, mine),
      mineNote),
    days.length ? null : el('section', { class: 'panel' }, el('p', { text: '아직 기록이 없다. "기록 쓰기"로 본 것 하나부터 남긴다.' })),
    ...days.map((d) => {
      const rows = all.filter((e) => e.date === d);
      return el('section', { class: 'panel' },
        el('h2', { text: d }),
        d !== day && future[d] ? el('p', { class: 'record-future' }, el('span', { class: 'label', text: '내 미래에' }), ` ${future[d]}`) : null,
        rows.length ? el('ul', { class: 'stops' }, rows.map(row)) : null);
    }),
    el('section', { class: 'panel' },
      el('h2', { text: '기록 옮기기' }),
      el('p', { class: 'note', text: '사진까지 전부 파일 하나에 담는다(녹음은 빼고). 폰의 자료는 지워질 수 있으니 날마다 받아 둔다.' }),
      all.length || Object.keys(future).length ? null : el('p', { class: 'note', text: '남긴 것이 생기면 받을 수 있다.' }),
      el('div', { class: 'actions' }, take),
      got),
    el('div', { class: 'dock solo' }, el('button', { class: 'btn', type: 'button', text: '기록 쓰기', onclick: () => go('#/record/new') })));
}

function form(entry, done) {
  const draft = entry ? null : load(DRAFT, null);
  const inputs = Object.fromEntries(FIELDS.map(({ k, rows, max }) => {
    const box = el('textarea', { name: k, rows, maxlength: max });
    box.value = (entry || draft)?.[k] || '';
    return [k, box];
  }));
  const texts = () => Object.fromEntries(FIELDS.map(({ k }) => [k, inputs[k].value.trim()]));
  const error = el('p', { class: 'error', id: 'record-error', role: 'alert', hidden: true });
  inputs.saw.setAttribute('aria-describedby', 'record-error');

  // 사진 한 장: 큰 칸을 누르면 고른다(찍기 포함). 폰에서 줄여 보이고, "폰에 남기기"를 누를 때 담는다.
  let photoNew = null; // { blob, w, h }
  let photoGone = false;
  let photoUrl = '';
  let hasPhoto = false;
  const img = el('img', { class: 'photo', alt: '넣을 사진', hidden: true });
  const photoNote = el('p', { class: 'note', role: 'status' });
  const file = el('input', { type: 'file', accept: 'image/*', class: 'file-hidden', 'aria-label': '사진 고르기', tabindex: '-1' });
  const ask = el('span', { class: 'photo-ask', text: '사진 넣기' });
  const pick = el('button', { class: 'photo-pick', type: 'button', onclick: () => file.click() }, img, ask);
  const drop = el('button', { class: 'pick', type: 'button', text: '사진 빼기', hidden: true });
  const showPhoto = (blob) => {
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    photoUrl = blob ? URL.createObjectURL(blob) : '';
    if (blob) img.src = photoUrl;
    hasPhoto = !!blob;
    img.hidden = !blob;
    ask.hidden = !!blob;
    drop.hidden = !blob;
    pick.classList.toggle('filled', !!blob);
    pick.setAttribute('aria-label', blob ? '사진 바꾸기' : '사진 넣기');
  };
  showPhoto(null);
  if (entry?.photo) {
    hasPhoto = true; // 꺼내는 동안에도 사진이 있는 기록이다
    loadPhoto(entry.id).then((blob) => {
      if (photoNew || photoGone) return;
      if (blob) showPhoto(blob); else { hasPhoto = false; photoNote.textContent = '사진이 이 폰에 없다.'; }
    }).catch(() => { photoNote.textContent = '사진을 꺼내지 못했다.'; });
  }
  let shrinking = null; // 줄이는 중에 "폰에 남기기"를 누르면 끝날 때까지 기다린다(사진 없이 남지 않게)
  const take = async (chosen) => {
    photoNote.textContent = '사진을 줄이는 중이다.';
    try {
      const { shrink } = await import('../photo.js');
      photoNew = await shrink(chosen);
      photoGone = false;
      showPhoto(photoNew.blob);
      error.hidden = true;
      photoNote.textContent = '';
    } catch { photoNote.textContent = '이 사진을 읽지 못했다. 다른 사진을 고른다.'; }
  };
  file.addEventListener('change', () => {
    const chosen = file.files?.[0];
    file.value = '';
    if (chosen) shrinking = take(chosen);
  });
  drop.addEventListener('click', () => { photoNew = null; photoGone = true; showPhoto(null); photoNote.textContent = ''; });

  // 새 기록에 적던 글은 앱을 닫아도 돌아온다.
  const keepDraft = () => { if (!entry) save(DRAFT, Object.values(texts()).some(Boolean) ? texts() : null); };
  for (const box of Object.values(inputs)) box.addEventListener('input', () => { error.hidden = true; inputs.saw.removeAttribute('aria-invalid'); keepDraft(); });

  const submit = el('button', { class: 'btn', type: 'submit', text: '폰에 남기기' });
  let saving = false; // 두 번 눌러도 기록이 둘 생기지 않게
  const lock = (on) => { saving = on; submit.disabled = on; };
  const fail = (msg) => { lock(false); error.textContent = msg; error.hidden = false; };

  // 옛 일기에 있던 다른 칸은 읽기만 한다(고쳐도 남는다).
  const old = entry ? [['회사', entry.company], ['느낀 점', entry.felt], ['푸는 문제', entry.problem]].filter(([, v]) => v) : [];

  const del = entry ? el('button', { class: 'btn ghost warn-btn', type: 'button', text: '이 기록 지우기' }) : null;
  del?.addEventListener('click', async () => {
    if (!del.dataset.ask) {
      del.dataset.ask = '1';
      del.textContent = '정말 지우기';
      setTimeout(() => { delete del.dataset.ask; del.textContent = '이 기록 지우기'; }, 4000);
      return;
    }
    if (!setDiary(getDiary().filter((x) => x.id !== entry.id))) return fail(NO_SAVE);
    if (entry.photo) await dropPhoto(entry.id).catch(() => {});
    if (entry.audio) await import('../audio-store.js').then(({ dropAudio }) => dropAudio(entry.id)).catch(() => {});
    done('기록을 지웠다.');
  });

  const node = el('form', { class: 'panel form diary-form', novalidate: true },
    el('h1', { text: entry ? '기록 고치기' : '기록 쓰기' }),
    el('p', { class: 'note', text: `${entry?.date || today()} · 이 폰에만 남는다` }),
    el('div', { class: 'field photo-field', role: 'group', 'aria-label': '사진' }, pick, file, el('div', { class: 'row-actions' }, drop), photoNote),
    ...FIELDS.map(({ k, label, hint }) => el('label', { class: 'field' }, el('span', { class: 'label', text: label }), inputs[k], hint ? el('span', { class: 'hint', text: hint }) : null)),
    old.length ? el('div', {}, old.map(([label, v]) => el('p', { class: 'note' }, el('span', { class: 'label', text: label }), ` ${v}`))) : null,
    error,
    el('div', { class: 'dock' },
      submit,
      el('button', { class: 'btn ghost', type: 'button', text: '그만두기', onclick: () => { if (!entry) save(DRAFT, null); done(); } })),
    del);

  node.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (saving) return;
    lock(true);
    await shrinking;
    const now = texts();
    if (!Object.values(now).some(Boolean) && !hasPhoto && !entry?.felt) { inputs.saw.setAttribute('aria-invalid', 'true'); fail('사진을 넣거나 한 칸은 적는다.'); inputs.saw.focus(); return; }
    const id = entry?.id || newId();
    // 사진을 먼저 담는다. 못 담으면 글도 남기지 않고 까닭을 말한다(사진만 빼고 남길 수 있게).
    let meta = photoGone ? null : entry?.photo || null;
    if (photoNew) {
      try {
        await savePhoto(id, photoNew.blob);
        meta = { bytes: photoNew.blob.size, w: photoNew.w, h: photoNew.h };
      } catch (err) {
        return fail(isFull(err) ? '저장 공간이 모자라 사진을 못 담았다. "사진 빼기"로 글만 남길 수 있다.' : '사진을 이 폰에 담지 못했다. "사진 빼기"로 글만 남길 수 있다.');
      }
    }
    let next;
    if (entry) {
      const { draft: _draft, photo: _photo, sent: _sent, ...keep } = entry;
      next = { ...keep, ...now, sent: null };
    } else {
      next = { id, date: today(), exId: '', company: '', booth: '', ...now, felt: '', for: [], sent: null };
    }
    if (meta) next.photo = meta;
    if (!setDiary([...getDiary().filter((x) => x.id !== id), next])) return fail(NO_SAVE);
    if (photoGone && entry?.photo) await dropPhoto(id).catch(() => {});
    if (!entry) save(DRAFT, null);
    keepData();
    done('기록을 폰에 남겼다.');
  });
  return node;
}

export async function render({ rest, go, replace }) {
  const holder = el('div');
  // 남기거나 그만두면 목록으로. 목록에서 들어왔으면 뒤로 가기와 같게 해서 같은 화면이 두 번 쌓이지 않는다.
  const done = (message) => {
    if (message) sessionStorage.setItem(NOTE, message);
    if (history.state?.d > 0) history.back(); else replace('#/record');
  };
  if (rest[0] === 'new') holder.append(form(null, done));
  else if (rest[0] === 'edit') {
    const entry = getDiary().find((e) => e.id === rest[1]);
    if (entry) holder.append(form(entry, done)); else replace('#/record');
  } else holder.append(list(go));
  return holder;
}
