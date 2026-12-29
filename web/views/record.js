// 내 기록: 한 줄 기록(날짜 · 본 것과 사진 · 배운 것 · 영어 말)과 하루 한 번 "내 미래에 뭐가 달라지나". 모두 이 폰에만 남고 인터넷 없이 써진다.
// 빨리 적는 것이 먼저다(R114): 탭을 열면 맨 위가 쓰는 칸이고(본 것 · 사진 · 「폰에 남기기」, 배운 것 · 영어 말은 「더 적기」 안), 남기면 화면을 옮기지 않고 아래 날 묶음에 선다.
// 그 아래는 날 묶음과 「기록 옮기기」, 맨 아래 「더 보기」 안에 하루 한 줄 · 만난 사람(보기 · 지우기) · "이 폰의 내 자료 지우기"가 있다(web/record-mine.js).
// 폰 밖으로 나가는 길은 "파일로 받기" 하나다: 기록 전부(사진 · 하루 한 줄 · 대화 글 · 만난 사람 · 고른 회사 · 동선 · 다녀온 표시, 녹음은 빼고)를 파일 하나로 만들어 공유 창이나 내려받기로 건넨다.
// 앱은 어디로도 보내지 않고, 번역도 하지 않는다(번역은 폰의 번역 앱에서 하고 결과를 "영어 말"에 붙인다).
// 옛 일기와 같은 자리(diary.v1)를 쓴다: 옛 기록이 여기 그대로 보이고, 옛 칸(회사 · 느낀 점 · 푸는 문제 …)은 고쳐도 남는다. 옛 "이게 뭐였나"가 "본 것"(saw) 칸이다.

import { watchDayTurn } from '../dayturn.js';
import { chevron, el, sure } from '../dom.js';
import { bundle, fileName, talksFor } from '../diary.js';
import { extras, extrasText, mineSections } from '../record-mine.js';
import { handFile } from '../handoff.js';
import { keepData } from '../offline.js';
import { isBusy, isFull, dropPhoto, loadPhoto, photosFor, savePhoto } from '../photo-store.js';
import { putBack } from '../restore-put.js';
import { getDiary, getFuture, getProfile, getTalks, load, save, setDiary, setFuture, whyNotSaved } from '../store.js';

const DRAFT = 'recordDraft.v1';
const NOTE = 'ces2027.recordNote';
// 저장 공간이 꽉 차 적던 글(DRAFT)을 폰에 못 남길 때만 여기에 맡긴다. 앱을 끄기 전까지는 남는다.
const SPARE = 'ces2027.recordDraft';
const spare = (key = SPARE) => { try { return JSON.parse(sessionStorage.getItem(key)); } catch { return null; } };
const setDraft = (texts, name = DRAFT, key = SPARE) => {
  const ok = save(name, texts);
  if (name === DRAFT) wrote = JSON.stringify(texts);
  try { if (ok) sessionStorage.removeItem(key); else sessionStorage.setItem(key, JSON.stringify(texts)); return true; } catch { return ok; /* 여기도 막혔으면 칸에만 있다 */ }
};
// 새 기록의 쓰던 글: { saw · learned · phrase, about?: { exId, company, booth }, left?: [같은 꼴 …] }. about은 어느 회사의 카드에서 쓰던 글인가(없으면 회사 없이 쓰던 글).
//   다른 회사로 열면 칸에 넣지 않고 "안 남긴 글이 있다"로 보인다(그 회사의 기록으로 남지 않게). 그 회사로 다시 열면 칸으로 돌아온다.
const firmOf = (about) => about?.exId || about?.company || '';
const hasText = (d) => FIELDS.some(({ k }) => d?.[k]);
const same = (a, b) => FIELDS.every(({ k }) => (a?.[k] || '') === (b?.[k] || ''));
const sameDraft = (a, b) => same(a, b) && firmOf(a?.about) === firmOf(b?.about);
const has = (drafts, d) => drafts.some((x) => sameDraft(x, d));
const inPhone = () => { const { left, ...main } = spare() || load(DRAFT, null) || {}; return [...(Array.isArray(left) ? left : []), main].filter(hasText); }; // 폰에 있는 쓰던 글 모두
let wrote = ''; // 이 창이 폰에 마지막으로 적은 쓰던 글. 폰의 것이 이와 다르면 앱의 다른 창이 적었다
const leaving = new Set(); // 지금 남기는 중인 새 기록의 글(칸마다 하나). 폰에는 아직 쓰던 글로 있지만 다른 칸에 되살리지 않는다(또 남겨 기록이 둘이 되지 않게)
const isLeaving = (d) => [...leaving].some((texts) => sameDraft(texts(), d));
// 남긴 기록을 고치다 만 글: { 기록 id: { of, now, left } }. 남긴 기록(diary.v1)은 "폰에 남기기"를 눌러야만 바뀐다.
//   now는 칸의 글, of는 고치기 전 글의 짧은 지문이다(글을 통째로 또 적으면 거의 찬 폰에서 자리를 먹는다).
//   다시 열 때 지문이 다르면 그 사이 다른 곳에서 기록이 바뀐 것이다: 칸에 넣지 않고 left로 옮겨 "안 남긴 글이 있다"로 보인다. left는 사람이 칸에 붙이거나 버릴 때까지 남는다.
const EDITS = 'recordEdit.v1';
const SPARE_EDITS = 'ces2027.recordEdit';
const getEdits = () => { const v = spare(SPARE_EDITS) || load(EDITS, null); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };
const setEdit = (id, edit) => {
  const all = getEdits();
  if (!edit && !(id in all)) return;
  if (edit) all[id] = edit; else delete all[id];
  setDraft(Object.keys(all).length ? all : null, EDITS, SPARE_EDITS);
};
const markOf = (texts) => {
  const s = JSON.stringify(texts);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return `${(h >>> 0).toString(36)}.${s.length}`;
};
// 사진을 담는 동안(기록 id → 이번 담기의 표). 글은 먼저 목록에 남아 있어, 그 사이 다른 화면으로 가거나 다른 기록을 남길 수 있다.
const storing = new Map();
const lastPut = new Map(); // 그 기록에 사진을 담은 마지막 표. 앞의 담기가 늦게 실패해도 뒤에 담은 사진의 자리를 건드리지 않는다
// 맨 위의 쓰는 칸(R114)은 한 창에 하나뿐이다: 다른 탭에 다녀와도 새로 만들지 않고 같은 칸을 다시 놓는다. 글 · 고른 사진 · 줄이는 중 · 남기는 중이 모두 이 칸에 있다. 남기거나 자료를 지우면 새 칸이 된다.
let quickForm = null;
const putQuick = (box) => {
  if (quickForm) quickForm.again();
  else {
    const mine = form(null, (told) => {
      if (quickForm === mine) { quickForm = null; putQuick(mine.parentElement); }
      tellList(told || '');
    }, null, true);
    quickForm = mine;
  }
  if (quickForm.parentElement !== box) box.replaceChildren(quickForm);
};
// 그 칸에 골라 둔 사진은 앱이 꺼져도 돌아오게 폰에도 둔다: 사진은 사진 칸의 한 자리(SHOT_ID)에, 표시는 SHOT { at, w, h, bytes }에. 남기거나 빼면 지운다. 표시만 있고 사진이 없으면 담지 못한 것이다.
//   자리는 앱의 창이 몇이든 하나다. 다른 창이 골라 둔 사진이 있으면 덮지 않고, 이 창의 사진은 칸에만 둔 채 그렇다고 말한다.
const SHOT = 'recordPhoto.v1';
const SHOT_ID = '.quick';
const dropShot = (at) => { if (at && load(SHOT, null)?.at === at) { save(SHOT, null); dropPhoto(SHOT_ID).catch(() => {}); } };
let wipes = 0; // 「이 폰의 내 자료 지우기」를 한 번 할 때마다 는다. 그 전에 누른 일은 지운 폰에 적지 않는다
const wiped = () => { wipes += 1; quickForm = null; leaving.clear(); };
globalThis.window?.addEventListener('ces-wiped', wiped);
// 다른 창에서 지웠다: 이 두 열쇠는 지울 때만 없어진다(비울 때는 null을 적는다).
globalThis.window?.addEventListener('storage', (ev) => { if (ev.newValue === null && [`ces2027.${DRAFT}`, `ces2027.${SHOT}`].includes(ev.key)) { wiped(); tellList(''); } });
// 쓰던 화면을 이미 떠났을 때 끝난 일을 목록에 알린다: 목록이 보이면 바로, 아니면 다음에 "내 기록"을 열 때 한 줄로.
const noteLater = (message) => { try { sessionStorage.setItem(NOTE, [sessionStorage.getItem(NOTE), message].filter(Boolean).join(' ')); } catch { /* 막혔으면 목록의 줄로만 안다 */ } };
const tellList = (message) => { if (message) noteLater(message); window.dispatchEvent(new Event('ces-record')); };
// 사진을 못 담았다. 누르기 전 목록으로 덮지 않는다: 지금 목록을 새로 읽고 이 기록 하나만 고친다(그 사이 남긴 다른 기록이 지워지지 않게).
//   그 사이 지웠으면 그대로 둔다. 그 사이 다시 고쳤으면 새 글은 두고 못 담은 사진 표시만 뺀다.
//   그대로이고 쓰던 화면에 있으면(open) 앞의 것으로 돌린다. 글은 칸과 초안에 있다.
//   그대로인데 화면을 떠났으면 글은 목록에 남기고 사진 표시만 뺀다. 이번에 새로 만든 기록이 사진뿐이었으면 이 기록만 뺀다(전부터 있던 기록은 어떤 칸만 있든 빼지 않는다).
// 돌려주는 값: 'back' 앞의 것으로 돌렸다 · 'text' 글은 목록에 있다 · 'none' 사진뿐이던 새 기록이라 뺐다 · 'gone' 그 사이 지운 기록이다.
function undoPhoto(next, was, tag, open) {
  const list = getDiary();
  const now = list.find((x) => x.id === next.id);
  if (!now) return 'gone';
  const same = JSON.stringify(now) === JSON.stringify(next);
  let put = now;
  if (same && open) put = was || null;
  else if (lastPut.get(next.id) === tag && JSON.stringify(now.photo) === JSON.stringify(next.photo)) {
    const { photo: _photo, ...text } = now;
    put = was?.photo ? { ...text, photo: was.photo } : text;
    // 날짜 같은 저절로 붙는 칸 말고 하나라도 있으면(글 · 회사 · 부스 · 녹음 · 누구에게 …) 남긴다.
    if (!was && !Object.entries(text).some(([k, v]) => !['id', 'date', 'sent', 'draft'].includes(k) && (Array.isArray(v) ? v.length : v))) put = null;
  }
  if (put !== now) setDiary(list.flatMap((x) => (x.id !== next.id ? [x] : put ? [put] : [])));
  return same && open ? 'back' : put ? 'text' : 'none';
}
// 받은 파일을 넣는 중인가. 화면을 떠났다 돌아와도 알게 화면 밖에 둔다.
let putting = false;
const PUTTING = '받은 파일을 넣고 있어요. 끝날 때까지 앱을 닫지 마세요.';
const FUTURE_ASK = '내 미래에 뭐가 달라지나';
const WRITING = 10 * 60 * 1000; // 하루 한 줄을 치다가 이만큼 쉬면 그 글은 다 쓴 것으로 본다
const FIELDS = [
  { k: 'saw', label: '본 것', rows: 2, max: 600 },
  { k: 'learned', label: '배운 것', rows: 2, max: 600 },
  { k: 'phrase', label: '영어 말', rows: 3, max: 2000, hint: '들은 말이나 할 말. 번역은 폰의 번역 앱에서 하고 뜻도 여기에 붙여 두세요.' },
];

// 줄이기를 기다린다. 40번(20초쯤) 세도 안 끝나면 false. 폰이 통째로 멈춰 있던 동안은 한 번으로만 친다(web/idb.js와 같은 셈).
const inTime = (work) => new Promise((ok) => {
  let left = 40;
  const timer = setInterval(() => { if (--left <= 0) { clearInterval(timer); ok(false); } }, 500);
  Promise.resolve(work).finally(() => { clearInterval(timer); ok(true); });
});

const today = () => { const d = new Date(); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
const dayName = (k) => `${Number(k.slice(5, 7))}월 ${Number(k.slice(8, 10))}일`;
const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
const oneLine = (s) => String(s || '').split(/\s+/).filter(Boolean).join(' ');
const titleOf = (e) => oneLine(e.saw || e.learned || e.phrase || e.company || e.felt) || (e.photo ? '사진' : '기록');

// 목록의 작은 그림: 사진이 있으면 사진, 없으면 첫 글자.
// 새 사진을 담는 중에 앱이 꺼졌으면 앞의 사진이 남아 있다: 적어 둔 크기와 다르다.
const older = (e, blob) => e.photo.bytes > 0 && blob.size !== e.photo.bytes;
// 사진 표시는 있는데 사진이 없거나 앞의 사진이면 lost로 알린다.
function thumb(e, lost) {
  const av = el('span', { class: 'no av', 'aria-hidden': 'true', text: [...titleOf(e)][0] });
  if (e.photo) {
    loadPhoto(e.id).then((blob) => {
      if (!blob) { lost('사진이 빠졌어요'); return; }
      if (older(e, blob)) lost('새 사진이 빠졌어요');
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
  const read = () => getDiary().sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  let all = read();
  const message = el('p', { class: 'note', role: 'status' });
  let mineToPut = false; // 넣기를 이 화면에서 눌렀다(말은 단추 아래 줄에 한다). 다른 화면에 다녀왔으면 맨 위 줄에 말한다
  const paintMessage = () => { message.textContent = [sessionStorage.getItem(NOTE), putting && !mineToPut && PUTTING].filter(Boolean).join(' '); message.hidden = !message.textContent; sessionStorage.removeItem(NOTE); };
  paintMessage();

  // 하루 한 줄. 적는 대로 폰에 남는다. 맨 위 칸은 한 날(day)을 맡는다: 화면을 그린 날이고, 날이 바뀌면 아래 규칙으로 옮긴다.
  // 앱을 켠 채 자정을 넘기면(전에는 칸이 어제에 묶인 채여서 아침에 쓴 글이 어제 줄을 덮었다):
  //   쓰는 중이 아니면 칸을 새 날 것으로 바꾼다. 어제 줄은 건드리지 않고, 아래 그 날 묶음에 보인다.
  //     칸을 바꾸기 전에 글이 먼저 들어오면 칸은 그대로 두고 맡은 날만 오늘로 옮긴다(어제 줄은 그대로, 칸의 글은 오늘 줄).
  //     다만 오늘에 이미 줄이 있으면 옮기지 않는다(그 줄을 덮지 않게): 칸의 글은 쓰기 시작한 날에 남고, 칸에서 손을 떼면 오늘 줄이 칸에 나온다.
  //   쓰는 중이면(칸에 손이 가 있고 마지막으로 친 지 10분이 안 됐다) 쓰던 글은 쓰기 시작한 날의 줄로 남는다.
  //     한 줄이 두 날로 갈리지 않고, 밤늦게 적는 줄은 막 끝난 그 날의 이야기라서다. 그동안 머리에 「오늘」 대신 그 날짜를 적는다.
  //     다 쓰고 칸 밖을 누르면 칸이 새 날 것으로 바뀐다.
  //   폰에 적지 못한 글이 칸에 있으면 칸을 바꾸지 않는다(그 글이 화면에서 사라지지 않게). 머리에 그 날짜를 적어 둔다.
  // 폰에 적는 꼴은 그대로다: { 날짜: 글 }. 지난 날의 줄을 옮기거나 지우는 일은 없다.
  let day = today();
  let typedAt = 0; // 마지막으로 친 때
  let unsaved = false; // 칸의 글을 폰에 적지 못했다
  let said = ''; // 날이 바뀐 것을 알리는 글(다음에 알릴 것이 생길 때까지 칸 아래에 둔다)
  const mineHead = el('h2', { id: 'record-future-h', text: `오늘, ${FUTURE_ASK}` });
  const mine = el('textarea', { rows: 2, maxlength: 600, 'aria-labelledby': 'record-future-h' });
  let known = getFuture()[day] || ''; // 폰에 있는 것으로 아는 이 날의 줄. 폰의 것이 이와 다르면 다른 곳(받은 파일 넣기 · 다른 창)에서 적은 것이다
  mine.value = known;
  // 비어 있을 때도 한 줄 자리를 지킨다(app.css의 .record-said): 칸에서 손을 떼는 순간 줄이 생기면 아래 "기록 쓰기"가 밀려 첫 누름이 빗나간다.
  const mineNote = el('p', { class: 'note record-said', role: 'status' });

  // 파일로 받기. 사진은 화면을 열 때 미리 꺼내 둔다: 누른 뒤에 오래 걸리면 아이폰이 공유 창을 막는다.
  let photos = null;
  const got = el('p', { class: 'note', role: 'status', });
  const take = el('button', { class: 'btn ghost', type: 'button', text: '파일로 받기', disabled: true });
  // 받은 파일 넣기(R110). 넣기는 몇 초 걸리고 그 사이 다른 화면에 다녀올 수 있다. 그래서 끝나면 지금 떠 있는 화면에 알린다(ces-record): 「내 기록」은 날 묶음 · 한 줄 칸 · 만난 사람을,
  // 기록 고치기는 사진을, 링크드인은 주소를 다시 읽는다. 떠 있는 「내 기록」이 없으면 다음에 열 때 한 줄로 말한다.
  // 화면을 통째로 새로 그리지 않는다: 목록과 함께 떠 있는 칸에 쓰던 글과 고른 사진이 남아야 한다.
  const backFile = el('input', { type: 'file', accept: '.json,application/json', class: 'file-hidden', tabindex: '-1', 'aria-label': '받아 둔 파일 고르기' });
  const back = el('button', { class: 'btn ghost', type: 'button', id: 'record-back', text: '받은 파일 넣기', disabled: putting, onclick: () => { back.focus({ preventScroll: true }); backFile.click(); } }); // 아이폰은 단추를 눌러도 초점이 옮겨 가지 않는다: 옮겨 두어야 아래에서 「쓰는 중」으로 잘못 알지 않고 결과 줄을 보인다
  backFile.addEventListener('change', async () => {
    const f = backFile.files?.[0];
    backFile.value = '';
    if (!f || putting) return;
    putting = mineToPut = back.disabled = true;
    got.textContent = PUTTING;
    const r = await putBack(f).catch(() => ({ ok: false, text: '파일을 읽지 못했어요.' }));
    putting = false;
    if (!page.isConnected) { tellList(r.text); return; }
    got.textContent = r.text;
    tellList('');
    mineToPut = false;
    // 넣은 것을 말하는 줄이 보이게: 위의 날 묶음이 늘어 칸이 아래로 밀렸다(그 줄을 가운데로). 한 줄을 쓰는 중이거나 사람 카드를 열어 두었으면 그대로 둔다.
    if (![document.body, back].includes(document.activeElement)) return;
    back.focus({ preventScroll: true });
    got.scrollIntoView({ block: 'center' });
  });
  const contacts = el('p', { class: 'note', id: 'record-contacts' });
  const nothing = el('p', { class: 'note', text: '남긴 것이 생기면 받을 수 있어요.' });
  const about = el('p', { class: 'note', text: '사진과 동선까지 파일 하나에 담아요(녹음은 빼고). 폰의 자료는 지워질 수 있으니 날마다 받아 두세요.' });
  const paintTake = () => {
    const more = extras();
    const any = all.length || Object.keys(getFuture()).length || Object.keys(more).length;
    take.disabled = !photos || !any;
    nothing.hidden = !!any;
    about.hidden = !any; // 받을 것이 없을 때는 한 줄만
    const names = [more.people && '만난 사람의 연락처', more.stopsPeople && '같이 다니는 사람의 이름'].filter(Boolean);
    if (more.linkedin) names.push('내 링크드인 주소');
    contacts.textContent = `${names.length > 2 ? names.join(' · ') : names.join(names[0]?.endsWith('이름') ? '과 ' : '와 ')}도 들어 있어요. 남에게 건넬 때 조심하세요.`;
    contacts.hidden = !names.length;
  };
  const readPhotos = () => { const mine = all; photosFor(mine).catch(() => ({})).then((p) => { if (mine === all) { photos = p; paintTake(); } }); };
  readPhotos();
  take.addEventListener('click', async () => {
    const entries = getDiary();
    const future = getFuture();
    const payload = bundle(entries, getProfile(), new Date(), talksFor(entries, getTalks(), true), photos);
    if (Object.keys(future).length) payload.future = future;
    const more = extras();
    Object.assign(payload, more);
    const how = await handFile(fileName(getProfile()), JSON.stringify(payload, null, 2));
    if (how === 'cancel') { got.textContent = '받지 않았어요. 기록은 폰에 그대로 있어요.'; return; }
    const lost = entries.filter((e) => e.photo && !photos[e.id]).length;
    got.textContent = `기록 ${entries.length}개 · 하루 한 줄 ${Object.keys(future).length}개${extrasText(more)}. 모두 파일 하나로 ${how === 'shared' ? '건넸어요.' : '내려받아요. 파일이 생겼는지 "파일" 앱이나 다운로드에서 확인해 주세요.'}${lost ? ` 사진 ${lost}장은 이 폰에서 꺼내지 못해 빠졌어요.` : ''}`;
  });

  // 칸의 글을 칸이 맡은 날의 줄로 폰에 적는다.
  const keepLine = () => {
    const future = getFuture();
    const there = future[day] || '';
    // 칸이 모르는 줄이 폰에 있다: 덮지 않고 그 줄 아래에 칸의 글을 잇는다.
    if (there && there !== known && there !== mine.value) {
      mine.value = mine.value.trim() ? `${there}\n${mine.value}` : there;
      known = there;
      said = '그 사이 이 폰에 들어온 한 줄이 있어 그 아래에 이어 두었어요.';
    }
    if (mine.value.trim()) future[day] = mine.value; else delete future[day];
    unsaved = !setFuture(future);
    if (!unsaved) known = future[day] || '';
    mine.toggleAttribute('data-unsaved', unsaved); // 못 남긴 글이 있는 동안 새 판 띠를 숨긴다(app.js)
    return !unsaved;
  };
  // 폰의 줄이 다른 곳에서 바뀌었으면 칸을 다시 채운다. 칸의 글은 치는 대로 적히므로 잃는 글이 없다. 못 적은 글이 있으면 두고, 적을 때 잇는다(keepLine).
  const syncMine = () => {
    const now = getFuture()[day] || '';
    if (unsaved || now === known) return;
    known = now;
    mine.value = now;
  };
  // 머리와 알림: 칸이 맡은 날이 오늘이 아니면 머리에 그 날짜를 적는다.
  const paintMine = (now = today()) => {
    mineHead.textContent = `${day === now ? '오늘' : dayName(day)}, ${FUTURE_ASK}`;
    mineNote.textContent = unsaved ? (day === now ? whyNotSaved() : `${whyNotSaved()} 칸의 글은 ${dayName(day)}의 한 줄이에요.`) : said;
  };
  // 칸을 새 날 것으로 바꾼다. 칸의 글은 이미 제 날의 줄로 적혀 있다(못 적었으면 한 번 더 적어 보고, 그래도 안 되면 바꾸지 않는다).
  const roll = (now) => {
    if (unsaved && !keepLine()) { paintMine(now); return; }
    const was = day;
    day = now;
    typedAt = 0;
    known = getFuture()[day] || '';
    mine.value = known;
    said = getFuture()[was] ? `날이 바뀌었어요. ${dayName(was)}의 한 줄은 아래 그 날 묶음에 그대로 있어요. 이 칸은 오늘(${dayName(day)}) 것이에요.` : '';
    paintMine(now);
    paintDays();
    paintTake();
  };
  const crossed = (now) => `${now > day ? '자정을 넘겼어요' : '폰의 날짜가 바뀌었어요'}. 쓰던 글은 ${dayName(day)}의 한 줄로 남아요. 다 쓰고 칸 밖을 누르면 이 칸이 오늘(${dayName(now)}) 것으로 바뀌어요.`;
  // 날짜를 다시 본다: 화면으로 돌아왔을 때 · 자정의 시계(web/dayturn.js), 칸을 누를 때, 칸에서 손을 뗄 때.
  // 글이 들어오는 도중(키 누름 · 글 들어오기 직전)에는 칸의 글을 바꾸지 않는다: WebKit은 그때 칸을 바꾸면 들어오던 글자를 버린다.
  const turn = () => {
    const now = today();
    if (now === day) return;
    if (document.activeElement === mine && Date.now() - typedAt < WRITING) {
      said = crossed(now);
      paintMine(now);
      return;
    }
    roll(now);
  };
  for (const kind of ['focus', 'pointerdown', 'blur']) mine.addEventListener(kind, turn);

  mine.addEventListener('input', () => {
    const now = today();
    if (now !== day && Date.now() - typedAt >= WRITING && !getFuture()[now]) {
      // 날이 바뀐 것을 알아채기 전에 글이 먼저 들어왔다(칸에 손이 간 채 밤을 넘기고 그대로 이어 침 · 붙여 넣기 · 받아쓰기).
      // 어제 줄은 건드리지 않고, 칸의 글(어제 글 + 새 글)은 한 글자도 버리지 않고 오늘 것으로 적는다. 어제 글과 겹치는 앞머리는 사람이 지운다.
      // 맡은 날은 빈 날로만 옮긴다. 오늘에 이미 줄이 있으면(떠나온 곳의 날짜로 적어 둔 줄 · 시간대가 뒤로 가 다시 만난 날의 줄) 옮기지 않는다:
      // 옮기면 칸의 글이 그 줄을 덮는다. 그때는 아래 갈래처럼 칸의 글을 쓰기 시작한 날의 줄로 적고, 칸에서 손을 떼면 오늘 줄이 칸에 나온다.
      const was = day;
      day = now;
      known = '';
      said = `날이 바뀌었어요. ${dayName(was)}의 한 줄은 아래 그 날 묶음에 그대로 두었어요. 이 칸의 글은 오늘(${dayName(day)}) 것으로 남아요.`;
      paintDays();
    } else if (now !== day) said = crossed(now); // 쓰는 중에 날이 바뀌었거나 오늘에 이미 줄이 있다: 쓰기 시작한 날의 줄로 적는다
    else if (!said.startsWith('날이 바뀌었어요')) said = '';
    typedAt = Date.now();
    keepLine();
    paintMine(now);
    paintTake();
  });
  mine.addEventListener('change', () => {
    if (!mine.value.trim() || unsaved) return;
    if (day === today()) { said = '폰에 남겼어요.'; paintMine(); }
    keepData();
  });

  const row = (e) => {
    const title = titleOf(e);
    const sub = [whereOf(e.company, e.company ? e.booth : ''), e.learned, e.phrase].map(oneLine).find((s) => s && s !== title && s !== e.company);
    const photoLine = el('span', { class: 'where', hidden: true });
    const sayPhoto = (lost) => { photoLine.textContent = storing.has(e.id) ? '사진을 담는 중이에요' : lost; photoLine.hidden = false; };
    if (storing.has(e.id)) sayPhoto('');
    return el('li', { class: 'stop' },
      el('button', { class: 'stop-open', type: 'button', onclick: () => go(`#/record/edit/${e.id}`) },
        thumb(e, sayPhoto),
        el('span', { class: 'stop-main' },
          el('span', { class: 'name clamp' }, title),
          sub ? el('span', { class: 'where clamp', text: sub }) : null,
          photoLine)));
  };

  // 날마다 한 묶음. 지난 날의 하루 한 줄은 그 날 묶음 위에 보인다(기록이 없는 날도). 맨 위 칸이 맡은 날의 한 줄은 그 칸에 있다.
  const daySections = () => {
    const future = getFuture();
    const days = [...new Set([...all.map((e) => e.date), ...Object.keys(future).filter((d) => d !== day)])].sort().reverse();
    if (!days.length) return [el('section', { class: 'panel' }, el('p', { class: 'note', text: '아직 기록이 없어요.' }))];
    return days.map((d) => {
      const rows = all.filter((e) => e.date === d);
      return el('section', { class: 'panel' },
        el('h2', { text: d }),
        d !== day && future[d] ? el('p', { class: 'record-future' }, el('span', { class: 'label', text: '내 미래에' }), ` ${future[d]}`) : null,
        rows.length ? el('ul', { class: 'stops' }, rows.map(row)) : null);
    });
  };
  let dayNodes = daySections();
  // 맨 위의 쓰는 칸(R114): 「기록 쓰기」 화면과 같은 틀(form)이고 쓰던 글(DRAFT)도 같이 쓴다. 남기면 새 칸이 놓이고 날 묶음만 다시 그린다(아래 refresh가 tellList를 듣는다).
  const quickBox = el('div', { class: 'record-quick' });
  putQuick(quickBox);
  const moving = el('section', { class: 'panel' },
    el('h2', { text: '기록 옮기기' }),
    about,
    nothing,
    el('div', { class: 'actions' }, take, back, backFile),
    contacts,
    got);
  paintTake();
  // 칸이 맡은 날이 바뀌면 날 묶음만 다시 놓는다(칸 · 쪽 자리 · 아래 단추는 그대로).
  function paintDays() {
    const fresh = daySections();
    for (const n of dayNodes) n.remove();
    moving.before(...fresh);
    dayNodes = fresh;
  }

  const mineNodes = mineSections({ onChange: paintTake });
  const page = el('div', { class: 'page listpage record-page' },
    el('section', { class: 'head' },
      el('div', { class: 'panel-head' },
        el('h1', { text: '내 기록' }),
        // 통역 판(#/interpret, R84). 아래 탭 "내 기록"에서 한 번이라 어디서든 두 번 안에 닿는다.
        el('a', { class: 'record-talk', href: '#/interpret', 'aria-label': '통역 · 말로 이야기하기' }, el('span', { text: '통역' }), chevron())),
      message),
    quickBox,
    ...dayNodes,
    moving,
    // 날마다 쓰지 않는 것은 접어 둔다. 하루 한 줄 칸은 접혀 있어도 날이 바뀌는 것을 그대로 따라간다.
    el('details', { class: 'more record-more', id: 'record-more' }, el('summary', { text: '더 보기' }),
      el('div', { class: 'record-more-body' },
        el('section', { class: 'panel' },
          mineHead,
          el('div', { class: 'field' }, mine),
          mineNote),
        ...mineNodes)));
  watchDayTurn('record', () => {
    if (!page.isConnected) return false;
    turn();
    return true;
  });
  // 떠나온 "기록 쓰기"의 사진이 이제 담겼거나 못 담겼다(위의 tellList) · 받은 파일을 넣었다 · 다른 창에서 적었다: 날 묶음과 알림을 다시 놓고, 하루 한 줄 칸은 폰의 줄이 바뀌었을 때만 다시 채운다.
  const refresh = () => {
    if (!page.isConnected) { window.removeEventListener('ces-record', refresh); window.removeEventListener('storage', other); return; }
    all = read();
    back.disabled = putting;
    putQuick(quickBox);
    syncMine();
    paintMessage();
    paintDays();
    photos = null; // 앞서 꺼낸 사진으로 파일을 만들지 않게 다 꺼낼 때까지 「파일로 받기」를 쉰다
    paintTake();
    readPhotos();
  };
  const other = (ev) => { if (ev.key === null || /^ces2027\.(diary|future)\.v1$/.test(ev.key)) refresh(); };
  window.addEventListener('ces-record', refresh);
  window.addEventListener('storage', other);
  return page;
}

// about: 지도의 카드에서 「메모 쓰기」로 왔을 때의 회사 { exId, company, booth }(R109). 새 기록에만 쓰고, 남길 때 기록에 같이 적는다.
const whereOf = (company, booth) => [company, booth ? `부스 ${booth}` : ''].filter(Boolean).join(' · ');
// quick: 내 기록 맨 위의 쓰는 칸. 머리 · 「그만두기」가 없고 배운 것 · 영어 말은 「더 적기」 안에 있다(적어 둔 글이 있으면 펴져 있다).
function form(entry, done, about = null, quick = false) {
  const inputs = Object.fromEntries(FIELDS.map(({ k, rows, max }) => {
    const box = el('textarea', { name: k, rows, maxlength: max });
    box.value = entry?.[k] || '';
    return [k, box];
  }));
  const texts = () => Object.fromEntries(FIELDS.map(({ k }) => [k, inputs[k].value.trim()]));
  const base = entry ? texts() : null; // 고치기 전 글
  const kept = entry ? getEdits()[entry.id] : null; // 지난번에 고치다 만 글
  let left = [...(kept?.left || [])]; // 칸에 넣지 않은 「안 남긴 글」
  let known = { main: null, left: [] }; // 폰의 쓰던 글 가운데 이 칸이 아는 것: 칸의 글(main)과 left. 여기 없는 것이 폰에 있으면 다른 칸이나 다른 창에서 쓴 글이다
  // 폰의 쓰던 글 가운데 지금 회사로 쓰던 글만 칸에 넣는다(회사 없이 연 화면에는 회사 없이 쓰던 글만). 나머지는 left다. 칸에 넣은 글이 있으면 참.
  const adopt = () => {
    const all = inPhone();
    const draft = all.findLast((d) => firmOf(d.about) === firmOf(about) && !isLeaving(d)) || null;
    left = all.filter((d) => d !== draft);
    known = { main: draft, left: [...left] };
    for (const { k } of FIELDS) if (inputs[k].value.trim() !== (draft?.[k] || '')) inputs[k].value = draft?.[k] || '';
    return !!draft;
  };
  let revived = !entry && adopt(); // 연 때 되살린 글이 있었나
  if (kept?.now && !same(kept.now, base)) {
    if (kept.of === markOf(base)) { for (const { k } of FIELDS) inputs[k].value = kept.now[k] || ''; revived = true; } else {
      left.push(kept.now);
      setEdit(entry.id, { left });
    }
  }
  const error = el('p', { class: 'error', id: 'record-error', role: 'alert', hidden: true });
  inputs.saw.setAttribute('aria-describedby', 'record-error');

  // 사진 한 장: 큰 칸을 누르면 고른다(찍기 포함). 폰에서 줄여 보이고, "폰에 남기기"를 누를 때 담는다.
  let photoNew = null; // { blob, w, h }
  let photoGone = false;
  let photoLost = false; // 사진 표시는 있는데 사진이 없다. 다시 남기면 표시만 뺀다
  let photoOld = null; // 새 사진이 빠지고 앞의 사진이 남아 있다. 다시 남기면 표시를 이 사진에 맞춘다
  let photoUrl = '';
  let hasPhoto = false;
  const img = el('img', { class: 'photo', alt: '넣을 사진', hidden: true });
  const photoNote = el('p', { class: 'note', role: 'status' });
  const file = el('input', { type: 'file', accept: 'image/*', class: 'file-hidden', 'aria-label': '사진 고르기', tabindex: '-1' });
  const ask = el('span', { class: 'photo-ask', text: '사진 넣기' });
  const pick = el('button', { class: 'photo-pick', type: 'button', onclick: () => file.click() }, img, ask);
  const drop = el('button', { class: 'pick', type: 'button', text: '사진 빼기', hidden: true });
  const REVIVED = '쓰던 글을 되살렸어요.';
  const revivedNote = quick ? el('p', { class: 'note', id: 'record-revived', text: revived ? REVIVED : '' }) : revived ? el('p', { class: 'note', id: 'record-revived', text: `${entry ? '아직 안 남긴 글을 되살렸어요. 새로 고른' : '쓰던 글을 되살렸어요. 고른'} 사진은 "폰에 남기기" 전이면 돌아오지 않아요.` }) : null;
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
    pick.toggleAttribute('data-unsaved', quick && !!blob); // 맨 위의 쓰는 칸: 사진을 골라 둔 동안 새 판 띠를 숨긴다(app.js)
  };
  showPhoto(null);
  // 남긴 기록의 사진을 꺼내 보인다. 화면을 연 뒤에 사진이 들어왔을 수 있어(받은 파일 넣기) 알림이 오면 다시 부른다.
  const readPhoto = () => {
    const now = getDiary().find((x) => x.id === entry.id);
    if (!now?.photo) return;
    hasPhoto = true; // 꺼내는 동안에도 사진이 있는 기록이다
    loadPhoto(entry.id).then((blob) => {
      if (photoNew || photoGone) return;
      if (blob) {
        photoLost = false;
        photoOld = null;
        photoNote.textContent = '';
        showPhoto(blob);
        if (older(now, blob) && !storing.has(entry.id)) { photoOld = blob; photoNote.textContent = '새 사진이 빠졌어요. 앞의 사진이에요.'; }
      } else { hasPhoto = false; photoLost = !storing.has(entry.id); photoNote.textContent = photoLost ? '사진이 이 폰에 없어요.' : '사진을 담는 중이에요.'; }
    }).catch(() => { photoNote.textContent = '사진을 꺼내지 못했어요.'; });
  };
  if (entry) {
    readPhoto();
    const arrived = () => { if (!node.isConnected) window.removeEventListener('ces-record', arrived); else if (!saving && !hasPhoto && !photoNew && !photoGone) readPhoto(); };
    window.addEventListener('ces-record', arrived);
  }
  let shrinking = null; // 줄이는(앱을 다시 켰으면 꺼내는) 중에 "폰에 남기기"를 누르면 끝날 때까지 기다린다(사진 없이 남지 않게)
  let picked = 0; // 몇 번째로 고른 사진인가. 앞에 고른 큰 사진이 늦게 끝나도 뒤에 고른 것을 덮지 않는다
  let unread = 0; // 읽지 못한 사진이 몇 번째로 고른 것인가
  let stuck = false; // 골라 둔 사진이 폰에 있는데 사진 칸이 대답하지 않아 못 꺼냈다. 남겨도 그 사본은 지우지 않는다
  let shotAt = ''; // 폰에 골라 둔 사진(SHOT) 가운데 이 칸의 것
  // 고른 사진을 폰에도 둔다. 못 두면 그때 말한다: 앱을 닫으면 돌아오지 않는다.
  const keepShot = async () => {
    const { blob, w, h } = photoNew, at = newId(), old = load(SHOT, null)?.at;
    const lost = (why) => { photoNote.textContent = `${why} 앱을 닫기 전에 "폰에 남기기"를 눌러 주세요.`; };
    if (old && old !== shotAt) return lost('앱의 다른 창에서 골라 둔 사진이 있어 이 사진은 폰에 담아 두지 않았어요.');
    if (!save(SHOT, { at, w, h, bytes: blob.size })) { dropShot(shotAt); shotAt = ''; return lost('이 사진은 폰에 담아 두지 못했어요.'); }
    shotAt = at;
    await savePhoto(SHOT_ID, blob).catch(() => {
      if (shotAt !== at || load(SHOT, null)?.at !== at) return;
      dropPhoto(SHOT_ID).catch(() => {}); // 앞에 골라 둔 사진이 자리에 남지 않게
      lost('이 사진은 폰에 담아 두지 못했어요.');
    });
  };
  const take = async (chosen) => {
    const nth = picked += 1, from = wipes;
    photoNote.textContent = '사진을 줄이는 중이에요.';
    try {
      const { shrink } = await import('../photo.js');
      const small = await shrink(chosen);
      if (nth !== picked || from !== wipes) return;
      photoNew = small;
      photoGone = stuck = false;
      showPhoto(photoNew.blob);
      error.hidden = true;
      photoNote.textContent = '';
      if (quick) keepShot(); // 기다리지 않는다: 그 사이에도 남길 수 있다
    } catch { if (nth === picked) { unread = nth; photoNote.textContent = '이 사진을 읽지 못했어요. 다른 사진을 골라 주세요.'; } }
  };
  // 앱을 껐다 켰으면 골라 둔 사진을 다시 보인다. 돌아오지 않았으면 그렇다고 말한다.
  const bringShot = async () => {
    const old = load(SHOT, null);
    if (!old?.at) return;
    shotAt = old.at;
    const blob = await loadPhoto(SHOT_ID).catch((e) => { stuck = isBusy(e) && !photoNew; return null; });
    if (picked || shotAt !== old.at) return;
    if (stuck) { photoNote.textContent = '골라 둔 사진을 꺼내지 못했어요. 앱의 다른 창을 닫고 다시 열면 돌아와요.'; return; }
    if (blob?.size !== old.bytes) { photoNote.textContent = '골라 둔 사진은 돌아오지 않았어요. 다시 골라 주세요.'; return; }
    photoNew = { blob, w: old.w, h: old.h };
    showPhoto(blob);
  };
  if (quick) shrinking = bringShot();
  file.addEventListener('change', () => {
    const chosen = file.files?.[0];
    file.value = '';
    if (!chosen) return;
    shrinking = take(chosen);
  });
  drop.addEventListener('click', () => { photoNew = null; photoGone = true; dropShot(shotAt); shotAt = ''; showPhoto(null); photoNote.textContent = ''; });

  // 적던 글은 앱을 닫아도 돌아온다: 새 기록도, 남긴 기록을 고치던 것도.
  // 폰의 쓰던 글을 다시 보고 left를 맞춘다: 다른 칸이나 다른 창에서 새로 쓴 글은 더하고, 거기서 남기거나 버린 글은 뺀다.
  const gather = () => {
    const at = inPhone().filter((d) => !(known.main && sameDraft(d, known.main)));
    left = [...left.filter((d) => has(at, d) || !has(known.left, d)), ...at.filter((d) => !has(left, d) && !has(known.left, d))];
    known.left = at;
  };
  const putDraft = (now) => {
    gather();
    const main = hasText(now) ? { ...now, ...(about ? { about } : {}) } : null;
    if (setDraft(main || left.length ? { ...main, ...(left.length ? { left } : {}) } : null)) known = { main, left: [...left] };
  };
  const keepDraft = () => {
    const now = texts();
    if (!entry) return putDraft(now);
    const edit = { ...(same(now, base) ? {} : { of: markOf(base), now }), ...(left.length ? { left } : {}) };
    setEdit(entry.id, Object.keys(edit).length ? edit : null);
  };
  // 남겼거나 그만뒀다: 칸의 글은 이제 초안이 아니다. 사람이 아직 정하지 않은 left와 그 사이 다른 칸에서 쓴 글은 둔다.
  const dropDraft = () => {
    if (!entry) { putDraft(null); leaving.delete(mineNow); return; }
    const rest = getEdits()[entry.id]?.left;
    setEdit(entry.id, rest ? { left: rest } : null);
  };
  // 그 사이 기록이 바뀌었거나 다른 회사에서 쓰던 글이라 칸에 넣지 않은 글. 칸에 붙이면 있던 글 아래에 이어진다.
  const leftBox = el('div');
  const aboutBox = el('div');
  const paintAbout = () => {
    aboutBox.hidden = !about;
    aboutBox.replaceChildren(...(about ? [
      el('p', { class: 'note record-about' }, el('span', { class: 'label', text: '회사' }), ` ${whereOf(about.company, about.booth)}`),
      ...(quick ? [el('div', { class: 'row-actions' }, el('button', { class: 'pick', type: 'button', text: '회사 빼기', onclick: () => { if (saving) return; about = null; keepDraft(); paintAbout(); inputs.saw.focus({ preventScroll: true }); } }))] : []),
    ] : []));
  };
  paintAbout();
  const paintLeft = () => leftBox.replaceChildren(...left.filter((d) => !isLeaving(d)).map((old) => {
    const settle = () => { left = left.filter((d) => d !== old); keepDraft(); paintLeft(); };
    const away = el('button', { class: 'btn ghost warn-btn', type: 'button', text: '버리기', onclick: () => { if (sure(away, '정말 버리기')) settle(); } });
    return el('div', { class: 'field record-left' },
      el('p', { text: `안 남긴 글이 있어요. ${entry ? '그 뒤에 이 기록이 바뀌어' : old.about ? `${whereOf(old.about.company, old.about.booth)}에서 쓰던 글이라` : '회사 없이 쓰던 글이라'} 칸에 넣지 않았어요.` }),
      ...FIELDS.filter(({ k }) => old[k]).map(({ k, label }) => el('p', { class: 'note' }, el('span', { class: 'label', text: label }), ` ${old[k]}`)),
      el('div', { class: 'actions' },
        el('button', { class: 'btn ghost', type: 'button', text: '칸에 붙이기', onclick: () => {
          if (saving) return;
          for (const { k } of FIELDS) if (old[k] && old[k] !== inputs[k].value.trim()) inputs[k].value = [inputs[k].value.trim(), old[k]].filter(Boolean).join('\n');
          if (!entry && !about && old.about) { about = old.about; paintAbout(); } // 회사 없이 연 새 기록이면 글을 쓰던 회사도 같이 따라온다
          showExtra();
          settle();
        } }),
        away));
  }));
  paintLeft();
  for (const box of Object.values(inputs)) box.addEventListener('input', () => { error.hidden = true; inputs.saw.removeAttribute('aria-invalid'); keepDraft(); });

  const submit = el('button', { class: 'btn', type: 'submit', text: '폰에 남기기' });
  let saving = false; // 두 번 눌러도 기록이 둘 생기지 않게
  // 남기는 동안에는 칸도 잠근다: 그 사이 고친 글이나 사진이 말없이 빠지지 않게.
  const mineNow = () => ({ ...texts(), about });
  const lock = (on) => { saving = on; if (!entry) leaving[on ? 'add' : 'delete'](mineNow); for (const b of [submit, pick, drop, del]) if (b) b.disabled = on; for (const box of Object.values(inputs)) box.readOnly = on; };
  const here = () => quick || node.isConnected; // 말할 칸이 아직 있나. 맨 위의 쓰는 칸은 떠났다 와도 그 칸이다
  const fail = (msg) => { lock(false); error.textContent = msg; error.hidden = false; };

  // 옛 일기에 있던 다른 칸은 읽기만 한다(고쳐도 남는다).
  const old = entry ? [['회사', whereOf(entry.company, entry.company ? entry.booth : '')], ['느낀 점', entry.felt], ['푸는 문제', entry.problem]].filter(([, v]) => v) : [];

  const del = entry ? el('button', { class: 'btn ghost warn-btn', type: 'button', text: '이 기록 지우기' }) : null;
  del?.addEventListener('click', async () => {
    if (!sure(del, '정말 지우기')) return;
    const photo = entry.photo || getDiary().find((x) => x.id === entry.id)?.photo; // 화면을 연 뒤에 들어온 사진도 같이 지운다
    if (!setDiary(getDiary().filter((x) => x.id !== entry.id))) return fail(whyNotSaved());
    setEdit(entry.id, null);
    lock(true); // 사진 칸이 대답하지 않으면 몇 초 걸린다. 그 사이 또 눌리지 않게
    quit.disabled = true; // 끝나는 순간과 겹치면 두 번 뒤로 간다
    const stuck = (await Promise.all([
      photo && dropPhoto(entry.id).then(() => '', () => '사진'),
      entry.audio && import('../audio-store.js').then(({ dropAudio }) => dropAudio(entry.id)).then(() => '', () => '녹음'),
    ])).filter(Boolean);
    const said = stuck.length ? `기록은 지웠어요. ${stuck.join(' · ')}은 지우지 못해 이 폰에 남아 있어요.` : '기록을 지웠어요.';
    // 그 사이 다른 화면으로 갔으면 그 화면을 뒤로 넘기지 않는다.
    if (node.isConnected) done(said); else tellList(said);
  });

  // 머리의 날짜는 저장될 날짜다: 새 기록은 남기는 날로 저장되니, 쓰는 중에 날이 바뀌면 머리만 새 날로 다시 적는다.
  const when = el('p', { class: 'note' });
  const paintWhen = () => { when.textContent = `${entry?.date || today()} · 이 폰에만 남아요`; };
  paintWhen();

  const quit = el('button', { class: 'btn ghost', type: 'button', text: '그만두기', onclick: () => {
    // 남기지 않은 것이 있으면 「폰에 남기기」 바로 옆의 이 단추를 한 번 잘못 눌러 버려지지 않게 두 번 묻는다.
    const now = texts();
    if ((photoNew || photoGone || (entry ? !same(now, base) : Object.values(now).some(Boolean))) && !sure(quit, '쓰던 것 버리기')) return;
    dropDraft();
    done();
  } });
  const fieldOf = ({ k, label, hint }) => el('label', { class: 'field' }, el('span', { class: 'label', text: label }), inputs[k], hint ? el('span', { class: 'hint', text: hint }) : null);
  const photoField = el('div', { class: 'field photo-field', role: 'group', 'aria-label': '사진' }, pick, file, el('div', { class: 'row-actions' }, drop), photoNote, revivedNote);
  const extra = quick ? el('details', { class: 'more record-add' }, el('summary', { text: '더 적기' }), ...FIELDS.slice(1).map(fieldOf)) : null;
  const showExtra = () => { if (extra && FIELDS.slice(1).some(({ k }) => inputs[k].value)) extra.open = true; }; // 글이 든 칸이 접힌 채 남지 않게
  showExtra();
  const node = quick
    ? el('form', { class: 'panel form quick-form', novalidate: true, 'aria-label': '기록 쓰기' },
      leftBox,
      aboutBox,
      fieldOf(FIELDS[0]),
      photoField,
      extra,
      error,
      el('div', { class: 'actions' }, submit))
    : el('form', { class: 'panel form diary-form', novalidate: true },
      el('h1', { text: entry ? '기록 고치기' : '기록 쓰기' }),
      when,
      aboutBox,
      photoField,
      leftBox,
      ...FIELDS.map(fieldOf),
      old.length ? el('div', {}, old.map(([label, v]) => el('p', { class: 'note' }, el('span', { class: 'label', text: label }), ` ${v}`))) : null,
      error,
      // 한 줄에 하나씩 세운다: 「그만두기」의 글이 「쓰던 것 버리기」로 길어져도 줄이 접히지 않아, 누른 자리에 「폰에 남기기」가 오지 않는다.
      el('div', { class: 'dock stack' },
        submit,
        quit),
      del);

  node.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (saving) return;
    lock(true);
    const from = wipes, before = { unread, stuck };
    const settled = await inTime(shrinking);
    if (from !== wipes) return; // 기다리는 사이 이 폰의 내 자료를 지웠다: 지운 폰에 적지 않는다
    if (!settled) { // 줄이기가 끝나지 않는다: 이 사진은 그만두고 칸을 풀어 준다(늦게 끝나도 넣지 않는다)
      picked += 1;
      shrinking = null;
      photoNote.textContent = '';
      fail('사진을 줄이는 일이 끝나지 않아 아직 남기지 않았어요. 다른 사진을 고르거나, 다시 누르면 지금 칸에 보이는 대로 남겨요.');
      if (!here()) tellList('사진을 줄이는 일이 끝나지 않아 기록을 남기지 않았어요. 쓰던 글은 그대로 있어요.');
      return;
    }
    if (stuck && !before.stuck) return fail('골라 둔 사진을 꺼내지 못해 아직 남기지 않았어요. 다시 누르면 사진 없이 남겨요.');
    const missed = unread !== before.unread ? '고른 사진은 읽지 못해 넣지 못했어요.' : ''; // 기다리는 사이에 알게 된 것만 말한다(그 전 것은 칸에서 이미 말했다)
    // 열 때 없던 사진이 그 사이 들어왔을 수 있다: 다시 보고 정말 없을 때만 표시를 뺀다. 사진 칸이 대답하지 않으면 모르는 것이니 표시를 둔다.
    if (photoLost && !photoNew && !photoGone) await loadPhoto(entry.id).then((blob) => { if (blob) { photoLost = false; hasPhoto = true; } }, () => { photoLost = false; });
    const now = texts();
    if (!Object.values(now).some(Boolean) && !hasPhoto && !entry?.felt) { inputs.saw.setAttribute('aria-invalid', 'true'); fail('사진을 넣거나 한 칸은 적어 주세요.'); if (missed && !here()) tellList(`${missed} 사진뿐이던 기록이라 남기지 못했어요.`); inputs.saw.focus(); return; }
    const id = entry?.id || newId();
    const list = getDiary();
    const was = entry ? list.find((x) => x.id === id) || entry : null; // 화면을 연 뒤에 바뀌었을 수 있어 새로 읽는다
    const meta = photoNew ? { bytes: photoNew.blob.size, w: photoNew.w, h: photoNew.h } : photoGone || photoLost ? null : photoOld && was?.photo ? { bytes: photoOld.size, w: img.naturalWidth, h: img.naturalHeight } : was?.photo || null;
    let next;
    if (was) {
      const { draft: _draft, photo: _photo, sent: _sent, ...keep } = was;
      next = { ...keep, ...now, sent: null };
    } else {
      next = { id, date: today(), exId: about?.exId || '', company: about?.company || '', booth: about?.booth || '', ...now, felt: '', for: [], sent: null };
    }
    if (meta) next.photo = meta;
    // 글을 먼저 남긴다. 글을 못 남기면 사진에는 손대지 않는다(주인 없는 사진이 쌓이거나 있던 사진이 바뀌지 않게).
    if (!setDiary([...list.filter((x) => x.id !== id), next])) {
      fail(`${whyNotSaved()} 쓰던 글은 칸에 그대로 있어요.`);
      if (!here()) tellList(error.textContent); // 떠나온 「기록 쓰기」의 글은 맨 위의 쓰는 칸에 돌아온다
      return;
    }
    // 글이 목록에 있으니 초안은 여기서 비운다. 사진을 담는 중에 앱이 꺼져도 같은 글이 초안으로 다시 나와 둘이 되지 않는다(목록에는 "사진이 빠졌다"가 보인다).
    // 사진을 줄이는 사이 화면을 떠나 다른 글을 쓰기 시작했으면 그 초안은 두고 간다.
    if (node.isConnected || !entry || same(getEdits()[id]?.now, now)) dropDraft();
    if (photoNew) {
      const tag = Symbol(id);
      storing.set(id, tag);
      lastPut.set(id, tag);
      const ended = () => { if (storing.get(id) === tag) storing.delete(id); };
      const put = () => savePhoto(id, photoNew.blob);
      let freed = false;
      // 폰이 꽉 찼으면 골라 둔 사본부터 비우고 한 번 더 담는다: 같은 사진이 두 자리를 쓰느라 못 남지 않게.
      try { await put().catch((err) => { if (!shotAt || !isFull(err) || load(SHOT, null)?.at !== shotAt) throw err; freed = true; return dropPhoto(SHOT_ID).then(put); }); ended(); } catch (err) {
        ended();
        if (from !== wipes) return; // 담는 사이 자료를 지웠다
        if (freed) keepShot(); // 그래도 못 담았다: 비운 사본을 도로 둔다
        const why = isFull(err) ? '저장 공간이 모자라 사진을 못 담았어요.' : isBusy(err) ? '사진 칸이 대답하지 않아 사진을 못 담았어요. 앱의 다른 창이 열려 있으면 닫고 다시 해 주세요.' : '사진을 이 폰에 담지 못했어요.';
        const open = here();
        const left = undoPhoto(next, was, tag, open);
        if (quick && left === 'gone') { dropShot(shotAt); return done(''); } // 그 사이 목록에서 지운 기록이다: 칸에 되살리지 않는다
        if (open && left !== 'text') {
          keepDraft();
          return fail(`${why} "사진 빼기"로 글만 남길 수 있어요.`);
        }
        if (left === 'gone') return tellList(''); // 그 사이 지운 기록이다: 할 말이 없다
        const said = left === 'text' ? `${why} 글은 목록에 있어요.` : `${why} 사진뿐이던 기록이라 남기지 못했어요.`;
        if (open) return done(said);
        return tellList(said);
      }
    }
    if (!stuck) dropShot(shotAt);
    if (photoGone && was?.photo) await dropPhoto(id).catch(() => {});
    keepData();
    // 그 사이 다른 화면으로 갔으면 그 화면을 뒤로 넘기지 않는다.
    const tail = missed && `${missed} 글은 목록에 있어요.`;
    if (node.isConnected) done(tail || '기록을 폰에 남겼어요.'); else if (quick) done(tail); else tellList(tail);
  });
  // 맨 위의 쓰는 칸을 다시 놓을 때와 다른 칸에서 남긴 뒤: 그 사이 폰의 쓰던 글이 바뀌었으면 맞춘다.
  //   칸이 비어 있으면 폰의 글을 넣는다. 칸의 글이 이 창의 「기록 쓰기」에서 이어 써졌거나 남겨졌으면 칸도 그대로 따른다. 다른 창이 바꾼 것이면 칸의 글은 둔다.
  node.again = () => {
    if (saving) return;
    const gone = known.main && !has(inPhone(), known.main) && JSON.stringify(spare() || load(DRAFT, null)) === wrote;
    if (gone && about) { about = null; paintAbout(); }
    if (gone || (!known.main && !hasText(texts()))) {
      revivedNote.textContent = adopt() ? REVIVED : '';
      if (gone && extra) extra.open = false;
      showExtra();
    } else gather();
    paintLeft();
  };
  if (!entry) watchDayTurn('record-form', () => {
    if (!node.isConnected) return false;
    paintWhen();
    return true;
  });
  return node;
}

export async function render({ rest, go, replace }) {
  const holder = el('div');
  // 남기거나 그만두면 목록으로. 목록에서 들어왔으면 뒤로 가기와 같게 해서 같은 화면이 두 번 쌓이지 않는다.
  const done = (message) => {
    if (message) noteLater(message);
    if (history.state?.d > 0) history.back(); else replace('#/record');
  };
  // #/record/new/at/<회사 id>/<부스>/<회사 이름>: 층 지도의 카드에서 온 길. 이름이 없으면 그냥 새 기록이다.
  const part = (s) => { try { return decodeURIComponent(s || '').slice(0, 160); } catch { return ''; } };
  const about = rest[0] === 'new' && rest[1] === 'at' && part(rest[4]) ? { exId: part(rest[2]), company: part(rest[4]), booth: part(rest[3]) === '-' ? '' : part(rest[3]) } : null;
  if (rest[0] === 'new') holder.append(form(null, done, about));
  else if (rest[0] === 'edit') {
    const entry = getDiary().find((e) => e.id === rest[1]);
    if (entry) holder.append(form(entry, done)); else replace('#/record');
  } else holder.append(list(go));
  return holder;
}
