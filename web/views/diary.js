// 일기: 쓰는 화면은 사진 + "이게 뭐였나" 두 칸이다(R77, 12/6). 폰에만 남는다.
// 옛 일기에는 날짜 · 본 것 · 느낀 점 · 누구에게(네 태그) · "누구의 어떤 문제를 푸나"(R64)가 있다. 쓰는 칸은 없앴지만 자료는 그대로이고 일기 카드 · 내보낸 파일 · 모은 일기 한 장에 그대로 나온다.
// 일기 탭 맨 위에는 "만난 사람"이 있어 누구를 만났는지 바로 보인다(6단계).
// 보내기를 누른 일기만 폰 밖으로 나간다. 모으는 곳은 아직 정하지 않아, 지금은 파일로 내보낸다.
// 일기마다 사진 한 장(R49)을 넣을 수 있다: 폰에서 줄여(긴 변 1024px · 150KB 안, web/photo.js) 이 폰(IndexedDB, web/photo-store.js)에만 둔다. 파일로 내려받을 때만 그 파일에 들어가고 모으는 곳 주소로는 가지 않는다.
// 듣기에서 만든 초안(draft)은 사람이 다듬어 남긴 뒤에만 보낸다. 들은 글(원문 · 번역)과 녹음은 모으는 곳 주소로는 보내지 않는다. 파일로 내려받을 때만 일기와 이어진 대화(들은 글)가 그 파일에 들어가고, 녹음은 어느 때도 가지 않는다.

import { chevron, el } from '../dom.js';
import { goRow } from '../rows.js';
import { getExhibitors, getInfo, getSettings } from '../data.js';
import { getReview, setReviewDay } from '../notify.js';
import { readReviewDay, reviewWindow, shortDay } from '../alerts.js';
import { getDiary, getInterests, getProfile, getTalks, load, save, setDiary, tagKo } from '../store.js';
import { asText, bundle, collectorUrl, fileName, talksFor } from '../diary.js';
import { handFile } from '../handoff.js';
import { countAt } from '../people.js';
import { getPeople } from '../people-store.js';
import { createCardShell } from '../plancard.js';
import { personCard, personRow } from '../people-ui.js';

const today = () => { const d = new Date(); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
const oneLine = (s) => String(s || '').split(/\s+/).filter(Boolean).join(' ');
// 일기의 제목: 회사 이름 → 적은 글의 앞머리 → 사진만 있으면 "사진".
const titleOf = (e) => e.company || oneLine(e.saw || e.felt).slice(0, 24) || (e.photo ? '사진' : '일기');
const clock = (secs) => `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;

// 들은 글: 줄마다 원문(영어)과 번역(한국어). 접어 둔다.
function heardBox(e) {
  if (!e.heard?.length) return null;
  return el('details', {},
    el('summary', { text: `들은 글 ${e.heard.length}줄 (원문 · 번역, 이 폰에만)` }),
    el('ol', { class: 'heard' }, e.heard.map((l) => el('li', {}, el('span', { lang: 'en', text: l.t > 0 ? `${clock(l.t)} ${l.en}` : l.en }), l.ko ? el('small', { text: l.ko }) : null))));
}

// 녹음: 누를 때 폰 안에서 꺼내 온다.
function audioBox(e, onDrop) {
  if (!e.audio) return null;
  const box = el('div', {});
  const note = el('span', { class: 'note', text: `녹음 ${clock(e.audio.secs || 0)} · ${(e.audio.bytes / 1048576).toFixed(1)}MB (이 폰에만)` });
  const play = el('button', { class: 'linkish', type: 'button', text: '녹음 듣기', onclick: async () => {
    try {
      const { loadAudio } = await import('../audio-store.js');
      const blob = await loadAudio(e.id);
      if (!blob) { note.textContent = '녹음이 이 폰에 없어요.'; return; }
      const player = el('audio', { controls: true, src: URL.createObjectURL(blob) });
      play.replaceWith(player);
      player.play().catch(() => {});
    } catch { note.textContent = '녹음을 꺼내지 못했어요.'; }
  } });
  const drop = el('button', { class: 'linkish', type: 'button', text: '녹음 지우기', onclick: async () => {
    try { const { dropAudio } = await import('../audio-store.js'); await dropAudio(e.id); } catch { /* 없으면 지울 것도 없다 */ }
    onDrop();
  } });
  box.append(el('div', { class: 'row-actions' }, note, play, drop));
  return box;
}

// 사진: 카드에서 폰 안에서 꺼내 보인다.
function photoBox(e) {
  if (!e.photo) return null;
  const box = el('div', { class: 'photo-box' });
  const note = el('p', { class: 'note', text: '사진 한 장 · 이 폰에만. 파일로 내보낼 때만 같이 가요.' });
  box.append(note);
  (async () => {
    try {
      const { loadPhoto } = await import('../photo-store.js');
      const blob = await loadPhoto(e.id);
      if (!blob) { note.textContent = '사진이 이 폰에 없어요.'; return; }
      const url = URL.createObjectURL(blob);
      const img = el('img', { class: 'photo', src: url, alt: `${e.company || '회사'} 일기에 넣은 사진`, width: e.photo.w || undefined, height: e.photo.h || undefined });
      img.addEventListener('load', () => URL.revokeObjectURL(url), { once: true });
      box.prepend(img);
    } catch { note.textContent = '사진을 꺼내지 못했어요.'; }
  })();
  return box;
}

// 일기 쓰기(R77, 2026-12-06 이재엽 "일기도 간단하게 사진이랑 이게 뭐였는지만"): 쓰는 화면에는 **사진**과 **"이게 뭐였나"** 한 칸뿐이다.
// 사진만 있어도, 글만 있어도 남는다. 날짜는 오늘, 회사는 갈 곳 · 만난 사람에서 왔으면 그 회사로 묻지 않고 채운다(제목 아래 한 줄로 보인다).
// 옛 일기의 다른 칸(날짜 · 회사 · 푸는 문제 · 느낀 점 · 누구에게 · 들은 글 · 녹음 · 대화)은 건드리지 않는다: 고쳐도 그대로 남고 카드와 내보내기에 그대로 보인다.
// "이게 뭐였나"에 적은 글은 지금까지의 "본 것"(saw) 칸에 들어간다(파일 꼴은 그대로, 판 번호 1).
// 적던 글은 폰에 남겨 앱을 닫아도 돌아온다(남기기 전까지).
const DRAFT = 'diaryDraft.v1';
const LAST_TAGS = 'diaryTags.v1';

function form(entry, preset, companies, done) {
  // 만난 사람에서 온 링크: 회사 번호(관심 목록에 없어도 그 회사)나 "n:이름"(목록에 없는 회사 이름)
  let byName = '';
  try { byName = preset?.startsWith('n:') ? decodeURIComponent(preset.slice(2)) : ''; } catch { /* 깨진 주소면 비워 둔다 */ }
  const fresh = !entry;
  // 새 일기: 적다 만 글이 같은 회사 것이면 돌려 놓는다.
  const saved = fresh ? load(DRAFT, null) : null;
  const want = byName ? '' : preset || '';
  const back = saved && (saved.exId || '') === want && (saved.byName || '') === byName ? saved : null;
  const known = companies.find((c) => c.id === (entry ? entry.exId : want));
  const company = entry ? entry.company || '' : known ? known.name : byName;

  const what = el('textarea', { name: 'saw', rows: 3, maxlength: 600, 'aria-describedby': 'diary-error' });
  what.value = entry ? entry.saw || '' : back?.saw || '';
  const error = el('p', { class: 'error', id: 'diary-error', role: 'alert', hidden: true });

  // 사진 한 장: 큰 칸을 누르면 고른다. 고르면 폰에서 줄여 그 칸에 보인다. "폰에 남기기"를 누를 때 이 폰에 담는다.
  let photoNew = null; // { blob, w, h }
  let photoGone = false;
  let photoUrl = '';
  let hasPhoto = false;
  const photoImg = el('img', { class: 'photo', alt: '넣을 사진', hidden: true });
  const photoNote = el('p', { class: 'note', role: 'status' });
  const photoFile = el('input', { type: 'file', accept: 'image/*', class: 'file-hidden', 'aria-label': '사진 고르기', tabindex: '-1' });
  const photoAsk = el('span', { class: 'photo-ask', text: '사진 넣기' });
  const photoPick = el('button', { class: 'photo-pick', type: 'button', onclick: () => photoFile.click() }, photoImg, photoAsk);
  const photoDrop = el('button', { class: 'pick', type: 'button', text: '사진 빼기', hidden: true });
  const showPhoto = (blob, w, h) => {
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    photoUrl = blob ? URL.createObjectURL(blob) : '';
    if (blob) { photoImg.src = photoUrl; if (w) photoImg.width = w; if (h) photoImg.height = h; }
    hasPhoto = !!blob;
    photoImg.hidden = !blob;
    photoAsk.hidden = !!blob;
    photoDrop.hidden = !blob;
    photoPick.classList.toggle('filled', !!blob);
    photoPick.setAttribute('aria-label', blob ? '사진 바꾸기' : '사진 넣기');
  };
  showPhoto(null);
  if (entry?.photo) {
    hasPhoto = true; // 꺼내는 동안에도 사진이 있는 일기다
    photoNote.textContent = '사진을 꺼내는 중이에요.';
    import('../photo-store.js').then(({ loadPhoto }) => loadPhoto(entry.id)).then((blob) => {
      if (photoNew || photoGone) return;
      if (blob) { showPhoto(blob, entry.photo.w, entry.photo.h); photoNote.textContent = ''; } else { hasPhoto = false; photoNote.textContent = '사진이 이 폰에 없어요.'; }
    }).catch(() => { photoNote.textContent = '사진을 꺼내지 못했어요.'; });
  }
  photoFile.addEventListener('change', async () => {
    const file = photoFile.files?.[0];
    photoFile.value = '';
    if (!file) return;
    photoNote.textContent = '사진을 줄이는 중이에요.';
    try {
      const { shrink } = await import('../photo.js');
      const r = await shrink(file);
      photoNew = r;
      photoGone = false;
      showPhoto(r.blob, r.w, r.h);
      error.hidden = true;
      what.removeAttribute('aria-invalid');
      photoNote.textContent = `${r.w} × ${r.h} · ${Math.max(1, Math.round(r.blob.size / 1024))}KB로 줄였어요. 이 폰에만 남아요.`;
    } catch { photoNote.textContent = '이 사진을 읽지 못했어요. 다른 사진을 골라요.'; }
  });
  photoDrop.addEventListener('click', () => { photoNew = null; photoGone = true; showPhoto(null); photoNote.textContent = ''; });

  const keepDraft = () => { if (fresh) save(DRAFT, what.value ? { exId: want, byName, saw: what.value } : null); };
  what.addEventListener('input', () => { error.hidden = true; what.removeAttribute('aria-invalid'); keepDraft(); });

  // 남기는 동안(사진을 폰에 담는 동안) 단추를 잠가 두 번 눌러도 일기가 둘 생기지 않게 한다.
  const submit = el('button', { class: 'btn', type: 'submit', text: '폰에 남기기' });
  let saving = false;
  const node = el('form', { class: 'panel form diary-form', novalidate: true },
    el('h1', { text: entry?.draft ? '일기 초안 다듬기' : entry ? '일기 고치기' : '일기 쓰기' }),
    // 어느 회사 일기인지: 묻지 않고 채운 것을 제목 아래 한 줄로 보인다(회사가 없으면 줄도 없다).
    company ? el('p', { class: 'note diary-who', text: company }) : null,
    entry?.draft ? el('p', { class: 'note', text: '초안이에요. 다듬어 남기기 전에는 보내지 않아요.' }) : null,
    el('div', { class: 'field photo-field', role: 'group', 'aria-labelledby': 'diary-photo-label' }, el('span', { class: 'sr-only', id: 'diary-photo-label', text: '사진' }), photoPick, photoFile, el('div', { class: 'row-actions' }, photoDrop), photoNote),
    el('label', { class: 'field' }, el('span', { class: 'label', text: '이게 뭐였나' }), what),
    error,
    el('div', { class: 'dock' },
      submit,
      el('button', { class: 'btn ghost', type: 'button', text: '그만두기', onclick: () => { if (fresh) save(DRAFT, null); done(); } })));
  node.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (saving) return;
    const lock = (on) => { saving = on; submit.disabled = on; submit.setAttribute('aria-busy', on ? 'true' : 'false'); };
    const fail = (msg, input) => { lock(false); error.textContent = msg; error.hidden = false; if (input) { input.setAttribute('aria-invalid', 'true'); input.focus(); } };
    lock(true);
    // 사진만 있어도, 글만 있어도 남는다. 둘 다 없을 때만 막는다(옛 일기는 느낀 점만 있어도 된다).
    if (!what.value.trim() && !hasPhoto && !entry?.felt) return fail('사진을 넣거나 한 줄 적어요.', what);
    const id = entry?.id || newId();
    // 사진: 새로 고른 것은 이 폰에 먼저 담는다. 저장 공간이 모자라면 글도 남기지 않고 까닭을 말한다(사진만 빼고 남길 수 있게).
    let photoMeta = photoGone ? null : entry?.photo || null;
    if (photoNew) {
      try {
        const { savePhoto } = await import('../photo-store.js');
        await savePhoto(id, photoNew.blob);
        photoMeta = { bytes: photoNew.blob.size, w: photoNew.w, h: photoNew.h };
      } catch (err) {
        const { isFull } = await import('../photo-store.js');
        return fail(isFull(err) ? '저장 공간이 모자라 사진을 못 담았어요. "사진 빼기"로 글만 남기거나, 설정의 받아 둔 모델을 비우고 다시 눌러요.' : '사진을 이 폰에 담지 못했어요. 사생활 보호 창이면 보통 창으로 다시 열어요. "사진 빼기"로 글만 남길 수 있어요.');
      }
    }
    // 새 일기의 "누구에게"는 묻지 않고 채운다: 마지막에 고른 것(옛 판에서) → 내 명함의 "나". 모은 일기 한 장이 이 칸으로 나눈다.
    const lastTags = load(LAST_TAGS, null);
    const next = entry
      // 고칠 때: 옛 칸(날짜 · 회사 · 부스 · 느낀 점 · 푸는 문제 · 누구에게 · 들은 글 · 녹음 · 대화)은 그대로 두고 글과 사진만 바꾼다.
      ? (() => { const { draft, photo, sent, ...keep } = entry; return { ...keep, saw: what.value.trim(), sent: null, ...(photoMeta ? { photo: photoMeta } : {}) }; })()
      : {
        id,
        date: today(),
        exId: known ? known.id : '',
        company,
        booth: known ? known.booth : '',
        saw: what.value.trim(),
        felt: '',
        for: Array.isArray(lastTags) ? lastTags : getProfile()?.tag ? [getProfile().tag] : [],
        sent: null,
        ...(photoMeta ? { photo: photoMeta } : {}),
      };
    const list = getDiary().filter((x) => x.id !== next.id);
    list.push(next);
    if (!setDiary(list)) return fail('이 폰에 저장하지 못했어요. 사생활 보호 창이면 보통 창으로 다시 열어요.');
    if (photoGone && entry?.photo) { try { const { dropPhoto } = await import('../photo-store.js'); await dropPhoto(id); } catch { /* 없으면 지울 것도 없다 */ } }
    if (fresh) save(DRAFT, null);
    done('일기를 폰에 남겼어요.');
  });
  return node;
}

// 후기(R65): 마지막 날 다음 날부터 7일 동안 탭 위에 "후기를 쓸 때" 띠가 뜨고 띠는 모은 일기로 간다. 마지막 날은 CES 마지막 전시일(자료의 show.to)이고 여기서 하루를 바꿀 수 있다(비우면 기본값).
// 바꾼 날은 이 폰에만 남고(ces2027.review.v1) "이 폰의 내 자료 지우기"에 같이 지워진다. 우리 연수 일정은 앱 · 레포 어디에도 넣지 않는다.
// 12/8(항목 137)에 설정에서 일기 탭 아래 줄로 옮겼다: 연수 날짜를 다루는 것이고, 띠가 여는 "모은 일기"가 바로 위 줄에 있다.
function reviewRow(shell, showTo) {
  let li = null;
  const span = (last) => { const w = reviewWindow(last || showTo); return w ? `${shortDay(w.from)} ~ ${shortDay(w.to)}에 알려요` : ''; };
  const paint = () => { li.state.textContent = span(getReview().last); };
  const open = (ev) => {
    const day = el('input', { name: 'review-last', type: 'date', value: getReview().last || '', 'aria-describedby': 'review-bad' });
    const bad = el('p', { class: 'field-error', id: 'review-bad', role: 'status', hidden: true, text: '날짜를 골라요.' });
    const when = el('p', { class: 'note', role: 'status' });
    const show = () => { const r = readReviewDay(day.value); when.textContent = r.bad ? '' : span(r.value); };
    day.addEventListener('input', () => { bad.hidden = true; day.removeAttribute('aria-invalid'); show(); });
    show();
    const save = () => {
      const r = readReviewDay(day.value);
      bad.hidden = !r.bad;
      if (r.bad) day.setAttribute('aria-invalid', 'true'); else day.removeAttribute('aria-invalid');
      if (r.bad) { day.focus(); return; }
      setReviewDay(r.value);
      paint();
      shell.close();
    };
    shell.open([
      el('div', { class: 'pcard-top' }, el('h2', { class: 'pcard-tools-title', text: '후기' }), el('button', { class: 'btn ghost pcard-close', type: 'button', text: '닫기', onclick: () => shell.close() })),
      el('label', { class: 'field' }, el('span', { class: 'label', text: '마지막 날' }), day, el('span', { class: 'hint', text: `비우면 CES 마지막 날 ${shortDay(showTo)}` }), bad),
      when,
      el('div', { class: 'actions' },
        el('button', { class: 'btn', type: 'button', text: '저장', onclick: save }),
        el('button', { class: 'btn ghost', type: 'button', text: '비우기', onclick: () => { day.value = ''; bad.hidden = true; show(); } })),
    ], ev.currentTarget);
  };
  li = goRow('후기', '', { say: '바꾸기', name: '후기 알리는 날 바꾸기', onclick: open });
  paint();
  return li;
}

// 일기 탭: 맨 위가 "만난 사람"(최근 세 명 + 전체 + 명함 받기), 그 아래 날짜별 회사 일기, 보내기는 한 줄 띠, 검정 단추는 "일기 쓰기" 하나.
export async function render({ rest, go }) {
  document.body.classList.remove('pcard-open');
  const [data, settings, info] = await Promise.all([getExhibitors().catch(() => null), getSettings(), getInfo().catch(() => null)]);
  const showTo = info?.show?.to || '2027-01-09';
  const byId = new Map((data?.ex || []).map((r) => [r[0], r]));
  const companies = getInterests().map((it) => byId.get(it.id)).filter(Boolean).map((r) => ({ id: r[0], name: r[1], booth: r[7][0] || '' }));
  const holder = el('div');
  const sendTo = collectorUrl(settings);
  const shell = createCardShell();
  window.addEventListener('hashchange', () => shell.close(), { once: true });
  let note = '';
  let openId = null;

  // 이 회사에서 만난 사람 수. 만난 사람은 폰에만 남고 일기 파일에는 들어가지 않는다.
  const metCount = (e) => countAt(getPeople(), e);

  // 일기 카드(큰 창): 푸는 문제(적었으면 한 줄) · 본 것 · 느낀 점 · 누구에게 · 들은 글 · 녹음 · 고치기 · 지우기
  function entryCard(e) {
    const n = metCount(e);
    const del = el('button', { class: 'btn ghost warn-btn', type: 'button', text: '지우기' });
    del.addEventListener('click', async () => {
      if (!del.dataset.ask) {
        del.dataset.ask = '1';
        del.textContent = '정말 지우기';
        setTimeout(() => { if (del.isConnected) { delete del.dataset.ask; del.textContent = '지우기'; } }, 4000);
        return;
      }
      setDiary(getDiary().filter((x) => x.id !== e.id));
      if (e.audio) { try { const { dropAudio } = await import('../audio-store.js'); await dropAudio(e.id); } catch { /* 없으면 지울 것도 없다 */ } }
      if (e.photo) { try { const { dropPhoto } = await import('../photo-store.js'); await dropPhoto(e.id); } catch { /* 없으면 지울 것도 없다 */ } }
      shell.close();
      show('일기를 지웠어요.');
    });
    return [
      el('div', { class: 'pcard-top' },
        el('span', { class: 'pcard-sub', text: `${e.date} · ${e.draft ? '초안 · 다듬어야 보내요' : e.sent ? `보냄 ${new Date(e.sent).toLocaleDateString('ko-KR')}` : '아직 보내지 않음'}` }),
        el('button', { class: 'btn ghost pcard-close', type: 'button', text: '닫기', onclick: () => shell.close() })),
      el('h2', { class: 'pcard-name', text: titleOf(e) }),
      (e.for || []).length ? el('p', { class: 'card-tags' }, ...(e.for || []).map((k) => el('span', { class: 'tag mint', text: tagKo(k) }))) : null,
      e.problem ? el('p', { class: 'pcard-note diary-problem' }, el('span', { class: 'label', text: '푸는 문제' }), ` ${e.problem}`) : null,
      // 회사가 없는 일기는 적은 글이 이미 제목이다. 글이 제목보다 길 때만 아래에 다 보인다.
      e.saw && (e.company || e.saw !== titleOf(e)) ? el('div', {}, e.felt || e.problem ? el('p', { class: 'label', text: '본 것' }) : null, el('p', { class: 'pcard-note', text: e.saw })) : null,
      e.felt ? el('div', {}, el('p', { class: 'label', text: '느낀 점' }), el('p', { class: 'pcard-note', text: e.felt })) : null,
      n ? el('p', { class: 'note' }, `이 회사에서 만난 사람 ${n}명 · `, el('a', { href: '#/people', text: '보기' })) : null,
      heardBox(e),
      photoBox(e),
      audioBox(e, () => { setDiary(getDiary().map((x) => { if (x.id !== e.id) return x; const { audio, ...restOf } = x; return restOf; })); shell.close(); show('녹음을 지웠어요. 글은 그대로예요.'); }),
      el('div', { class: 'actions' },
        el('a', { class: 'btn', href: `#/diary/edit/${e.id}`, text: e.draft ? '다듬기' : '고치기' }),
        e.exId ? el('a', { class: 'btn ghost', href: `#/talk/${encodeURIComponent(e.exId)}`, text: '대화' }) : null),
      del,
    ];
  }

  function list(message) {
    const all = getDiary().sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
    const drafts = all.filter((e) => e.draft);
    const ready = all.filter((e) => !e.draft);
    const unsent = ready.filter((e) => !e.sent);
    const status = el('p', { class: 'note', role: 'status', text: message || '' });
    const markSent = (ids) => setDiary(getDiary().map((e) => (ids.includes(e.id) ? { ...e, sent: new Date().toISOString() } : e)));

    const send = el('button', { class: 'pick', type: 'button', text: '보내기', disabled: unsent.length === 0, onclick: async () => {
      const payload = bundle(unsent, getProfile());
      if (sendTo) {
        // 모으는 곳 주소로는 일기 글만 간다 (대화 · 사진은 가지 않는다).
        try {
          // 모으는 곳(설정의 collectorUrl)으로 보낸다. 답은 읽을 수 없어 도착은 모으는 곳에서 확인한다.
          await fetch(sendTo, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) });
          markSent(unsent.map((e) => e.id));
          show(`${unsent.length}개를 모으는 곳으로 보냈어요.`);
        } catch {
          status.textContent = '보내지 못했어요. 인터넷을 확인하고 다시 눌러요. 일기는 폰에 그대로 있어요.';
        }
        return;
      }
      // 파일로 내려받을 때는 그 일기와 이어진 대화와 일기 사진이 같이 들어간다.
      const photos = unsent.some((e) => e.photo) ? await (await import('../photo-store.js')).photosFor(unsent) : null;
      // 폰의 공유 창을 쓸 수 있으면 그것으로 건넨다(AirDrop · 파일에 저장 · 메신저가 한 번에 보인다). 아니면 내려받는다.
      const how = await handFile(fileName(getProfile()), JSON.stringify(bundle(unsent, getProfile(), new Date(), talksFor(unsent, getTalks()), photos), null, 2));
      if (how === 'cancel') { status.textContent = '보내지 않았어요. 일기는 폰에 그대로 있어요.'; return; }
      markSent(unsent.map((e) => e.id));
      const n = Object.keys(photos || {}).length;
      const with_ = n ? ` (사진 ${n}장 포함)` : '';
      show(how === 'shared' ? `${unsent.length}개를 건넸어요${with_}.` : `${unsent.length}개를 파일로 내보냈어요${with_}. 이 파일을 정리하는 사람에게 건네요.`);
    } });
    const copy = el('button', { class: 'pick', type: 'button', text: '글로 복사', disabled: ready.length === 0, onclick: async () => {
      try { await navigator.clipboard.writeText(asText(ready, getProfile(), tagKo)); status.textContent = '글로 복사했어요. 단톡방에 붙여 넣을 수 있어요.'; } catch { status.textContent = '복사하지 못했어요.'; }
    } });

    // 만난 사람: 최근 세 명
    const people = getPeople().sort((a, b) => (b.met || '').localeCompare(a.met || ''));
    const ctx = { shell, companies, after: (m) => show(m) };
    const metPanel = el('section', { class: 'panel met' },
      el('div', { class: 'panel-head' },
        el('h2', { text: `만난 사람 ${people.length}명` }),
        el('a', { class: 'pick', href: '#/people/new', text: '명함 받기' })),
      people.length
        ? el('ul', { class: 'stops' }, people.slice(0, 3).map((p) => personRow(p, (q, from) => shell.open(personCard(q, ctx), from))))
        : el('p', { class: 'note', text: '아직 없어요. 남의 명함을 받으면 여기 맨 위에 남아요.' }),
      people.length > 3 ? el('a', { class: 'pick more', href: '#/people', text: `전체 ${people.length}명 ›` }) : null,
      el('p', { class: 'note', text: '이 폰에만 남아요. 일기와 함께 가지 않아요.' }));

    // 날짜별 일기
    const days = [];
    let day = null;
    for (const e of all) {
      if (!day || day.date !== e.date) { day = { date: e.date, items: [] }; days.push(day); }
      day.items.push(e);
    }
    // 회사가 없는 일기(R77부터는 회사를 묻지 않는다)는 적은 글이 제목이다. 사진이 있으면 번호 자리에 작은 그림.
    const row = (e) => {
      const title = titleOf(e);
      const av = el('span', { class: 'no av', text: [...title][0] || '일' });
      if (e.photo) import('../photo-store.js').then(({ loadPhoto }) => loadPhoto(e.id)).then((blob) => {
        if (!blob || !av.isConnected) return;
        const url = URL.createObjectURL(blob);
        const img = el('img', { class: 'av-photo', src: url, alt: '' });
        img.addEventListener('load', () => URL.revokeObjectURL(url), { once: true });
        av.replaceChildren(img);
        av.classList.add('has-photo');
      }).catch(() => {});
      return el('li', { class: e.sent ? 'stop seen' : 'stop' },
        el('button', { class: 'stop-open', type: 'button', 'aria-label': `${title} 일기 카드 열기`, onclick: (ev) => { openId = e.id; shell.open(entryCard(e), ev.currentTarget); } },
          av,
          el('span', { class: 'stop-main' },
            el('span', { class: 'name' }, title, e.draft ? el('span', { class: 'tag', text: '초안' }) : null),
            e.company && (e.saw || e.felt) ? el('span', { class: 'where clamp', text: e.saw || e.felt }) : null)),
        el('span', { class: 'state', text: e.draft ? '초안' : e.sent ? '보냄' : '' }));
    };

    // 보내기: 한 줄 띠
    const sendBand = all.length ? el('section', { class: 'panel band' },
      el('div', { class: 'band-line' },
        el('h2', { text: unsent.length ? `보내지 않은 일기 ${unsent.length}개` : '보낼 일기가 없어요' }),
        el('div', { class: 'actions' }, send, copy)),
      drafts.length ? el('p', { class: 'note', text: `초안 ${drafts.length}개는 다듬어 남겨야 보낼 수 있어요. 녹음은 안 가요.` }) : null,
      status) : el('section', { class: 'panel', hidden: !message }, status);

    holder.replaceChildren(el('div', { class: 'page listpage' },
      el('section', { class: 'head' }, el('h1', { text: '일기' })),
      metPanel,
      ...(all.length ? days.map((d) => el('section', { class: 'panel' }, el('h2', { text: d.date }), el('ul', { class: 'stops' }, d.items.map(row)))) : []),
      sendBand,
      // 듣기 · 대화 붙여넣기(R77): 쓰는 화면에서 뺀 대신 일기 탭 아래에 줄 한 꼴로 둔다. 만든 초안은 위 목록에 일기로 들어온다.
      // 모은 일기 열기 · 후기(12/8 항목 137): 설정에서 옮겨 왔다. 모은 일기 화면에서도 아래 탭은 "일기"다(app.js TAB_OF).
      el('section', { class: 'panel' }, el('ul', { class: 'setlist' },
        goRow('듣기', '', { href: '#/listen', say: '열기' }),
        goRow('대화 붙여넣기', '', { href: '#/talk', say: '열기' }),
        goRow('모은 일기 열기', '', { href: '#/collect', say: '열기', name: '모은 일기 열기' }),
        reviewRow(shell, showTo))),
      shell.node,
      // 한 손으로 닿게 탭 바로 위에 하나.
      el('div', { class: 'dock solo' }, el('a', { class: 'btn', href: '#/diary/new', text: '일기 쓰기' }))));
    if (shell.isOpen && openId) { const cur = getDiary().find((x) => x.id === openId); if (cur) shell.update(entryCard(cur)); }
  }
  function show(message) {
    if (location.hash !== '#/diary') { sessionStorage.setItem('ces2027.diaryNote', message || ''); go('#/diary'); return; }
    note = message || '';
    list(note);
  }

  if (rest[0] === 'new' || rest[0] === 'edit') {
    const entry = rest[0] === 'edit' ? getDiary().find((e) => e.id === rest[1]) : null;
    if (rest[0] === 'edit' && !entry) { go('#/diary'); return holder; }
    // 만난 사람에서 온 회사가 관심 목록에 없으면 이번 일기에서만 고를 수 있게 더한다.
    const want = rest[0] === 'new' && rest[1] && !rest[1].startsWith('n:') ? rest[1] : '';
    if (want && byId.has(want) && !companies.some((c) => c.id === want)) { const r = byId.get(want); companies.push({ id: r[0], name: r[1], booth: r[7][0] || '' }); }
    holder.replaceChildren(form(entry, rest[0] === 'new' ? rest[1] : null, companies, show));
  } else {
    const msg = sessionStorage.getItem('ces2027.diaryNote');
    sessionStorage.removeItem('ces2027.diaryNote');
    list(msg || '');
  }
  return holder;
}
