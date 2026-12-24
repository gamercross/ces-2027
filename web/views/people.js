// 만난 사람: 남의 QR을 카메라로 읽거나 주소를 붙여 넣으면 읽자마자 "만난 사람"으로 폰에만 남고, "무슨 대화를 했나" 한 줄 칸이 뜬다(R61, 넘겨도 된다. 이름은 나중에 적어도 된다).
// 같은 사람(같은 연락처)을 다시 읽으면 새 줄을 만들지 않고 "이미 있다"고 알린다.
// 카메라는 단추를 눌렀을 때만 켠다. 화면을 떠나면 꺼진다(scan.js). 밖으로 보내지 않고, 일기 보내기 묶음에도 들어가지 않는다.
//   #/people      전체 목록(찾기 칸 하나) + "명함 받기"
//   #/people/new  남의 명함 받기: "QR 찍기"(화면 가득 카메라, 읽으면 닫힘) + "주소 붙여넣기". 연락처 명함(vCard · MECARD)은 "읽은 명함" 칸에서 보고 고친 뒤 저장
//   #/people/follow  링크드인 이틀 띠(R62)에서 온 목록: 만난 지 이틀이 지났는데 팔로우함이 없는 사람만

import { el } from '../dom.js';
import { getExhibitors } from '../data.js';
import { getInterests } from '../store.js';
import { cameraSupport, envOf, startScan } from '../scan.js';
import { parseScan, upsert } from '../people.js';
import { codeIn, decodeCard } from '../cardcode.js';
import { keepCard } from '../cardkeep.js';
import { getPeople, setPeople } from '../people-store.js';
import { followOverdue } from '../alerts.js';
import { createCardShell } from '../plancard.js';
import { nameOf, personCard, personReview, personRow, talkLine } from '../people-ui.js';
import { hasAny, readCardText } from '../cardread.js';

const today = () => { const d = new Date(); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };

export async function render({ rest = [] } = {}) {
  document.body.classList.remove('pcard-open');
  const data = await getExhibitors().catch(() => null);
  const byId = new Map((data?.ex || []).map((r) => [r[0], r]));
  const companies = getInterests().map((it) => byId.get(it.id)).filter(Boolean).map((r) => ({ id: r[0], name: r[1], booth: r[7][0] || '' }));
  const shell = createCardShell();
  window.addEventListener('hashchange', () => shell.close(), { once: true });
  const holder = el('div', { class: 'page listpage' });
  let scanner = null;
  const stopCam = () => { if (scanner) { scanner.stop(); scanner = null; } };

  // ---- 전체 목록 ----
  const q = el('input', { type: 'search', class: 'people-q', placeholder: '이름 · 회사 찾기', autocomplete: 'off', 'aria-label': '만난 사람 찾기' });
  const listBox = el('ul', { class: 'stops' });
  const note = el('p', { class: 'note', role: 'status' });
  const ctx = { shell, companies, after: (m) => { note.textContent = m || ''; drawList(); } };
  const open = (p, from) => shell.open(personCard(p, ctx), from);
  // #/people/follow: 링크드인 이틀 띠(R62)를 눌러 온 목록. 만난 지 이틀이 지났는데 "팔로우함"이 없는 사람만 모인다. 카드에서 켜면 빠진다.
  const onlyFollow = rest[0] === 'follow';
  function drawList() {
    const all = getPeople().sort((a, b) => (b.met || '').localeCompare(a.met || ''));
    if (onlyFollow) {
      const late = new Set(followOverdue(all, Date.now()));
      const left = all.filter((p) => late.has(p.id));
      countText.textContent = `링크드인 팔로우 안 한 사람 ${left.length}명`;
      q.hidden = true;
      listBox.replaceChildren(...(left.length ? left.map((p) => personRow(p, open)) : [el('li', { class: 'note', text: '다 했어요. 이틀이 지난 사람은 모두 팔로우함이에요.' })]));
      return;
    }
    const k = q.value.trim().toLowerCase();
    const shown = k ? all.filter((p) => `${nameOf(p)} ${p.company} ${p.title} ${p.email} ${p.links.map((l) => l.label).join(' ')}`.toLowerCase().includes(k)) : all;
    countText.textContent = `만난 사람 ${all.length}명`;
    q.hidden = all.length < 6;
    listBox.replaceChildren(...(shown.length ? shown.map((p) => personRow(p, open)) : [el('li', { class: 'note', text: all.length ? '찾는 사람이 없어요.' : '아직 없어요. 남의 명함을 받으면 여기 남아요.' })]));
  }
  const countText = el('h2', { text: '' });

  // ---- 받기 ----
  // 주소 · 우리 앱 명함(R61 · R75): 읽자마자 남기고 "무슨 대화를 했나" 한 줄.
  // 연락처 명함(vCard · MECARD) · 그 밖의 글(12/8, 항목 137): 남기기 전에 "읽은 명함" 칸에서 보고 고친 뒤 "저장".
  const scanNote = el('p', { class: 'note', role: 'status' });
  const after = { shell, companies, after: (m) => { scanNote.textContent = m || ''; } };
  function keep(text, hint, by) {
    // 우리 앱의 명함(#card=…, R75)이면 이름 · 연락처 · 명함이 통째로 남는다.
    const isCard = /#card=/.test(text);
    const card = isCard ? decodeCard(codeIn(text)) : null;
    if (isCard && !card) { scanNote.textContent = `${by}: 명함 주소를 읽지 못했어요. 잘리지 않았는지 봐요.`; return false; }
    const r = isCard ? { ok: true } : parseScan(text, hint);
    if (!r.ok) { scanNote.textContent = `${by}: ${r.why}`; return false; }
    const result = card ? keepCard(card, codeIn(text)) : upsert(getPeople(), { links: [r.link], met: today(), metAt: Date.now() });
    if (card ? !result.ok : !setPeople(result.list)) { scanNote.textContent = '이 폰에 저장하지 못했어요. 사생활 보호 창이면 보통 창으로 다시 열어요.'; return false; }
    const again = result.merged > 0;
    scanNote.textContent = again ? `이미 있어요: ${nameOf(result.person)}` : `폰에 남겼어요: ${nameOf(result.person)}`;
    // 새 사람이면 "무슨 대화를 했나" 한 줄(R61)부터. 이미 있던 사람이면 그 사람 카드.
    shell.open(again ? personCard(result.person, after) : talkLine(result.person, after), camBtn.hidden ? pasteBtn : camBtn);
    // 붙여넣기(아이폰)는 누른 손길 안에서 바로 칸으로 옮겨야 키보드가 그대로 남는다.
    if (!again) shell.node.querySelector('input[name=talk]')?.focus({ preventScroll: true });
    return true;
  }
  // 연락처 명함 · 그 밖의 글: 아직 남기지 않고 "읽은 명함" 칸을 연다.
  function review(read, from) {
    scanNote.textContent = '';
    shell.open(personReview(read, after, { onRetry: camBtn.hidden || camBtn.disabled ? null : () => { shell.close(); openCam(); } }), from);
    shell.node.querySelector('input[name=nick]')?.focus({ preventScroll: true });
  }
  // 읽은 글 하나를 어디로 보낼지: 연락처 명함 · 글이면 보고 고치기, 주소 · 아이디 · 우리 명함이면 바로 남기기.
  function take(text, hint, by, from) {
    const read = readCardText(text);
    if (read.kind === 'empty') { scanNote.textContent = `${by}: 비어 있어요.`; return false; }
    if (read.kind === 'vcard' || read.kind === 'mecard') { review(read, from); return true; }
    if (read.kind === 'app-card') return keep(read.text || text, hint, by);
    if (/#card=/.test(text) || parseScan(text, hint).ok) return keep(text, hint, by);
    // 카메라로 읽은 그 밖의 글은 메모 칸으로. 붙여넣기는 지금처럼 까닭을 말한다(아이디 · 주소를 잘못 적은 것일 수 있다).
    if (by === '카메라' && hasAny(read.fields)) { review(read, from); return true; }
    if (by === '카메라' && read.dropped.length) { scanNote.textContent = `카메라: 넣지 않는 QR이에요 (${read.dropped.join(' · ')}).`; return false; }
    return keep(text, hint, by);
  }

  const can = cameraSupport(envOf(window));
  // 앱 안 카메라가 안 되는 폰(그림을 읽을 길이 없는 브라우저. 아이폰 사파리는 12/8부터 jsQR로 읽어 여기에 들지 않는다): 안 눌리는 단추는 감추고, 폰의 기본 카메라로 읽어 붙여 넣는 길을 한두 줄로 알린다. 붙여 넣는 칸은 펴 둔다.
  const noReader = can.kind === 'no-reader';
  const PHONE_CAMERA = '폰의 기본 카메라로 QR을 비추고, 뜨는 주소를 길게 눌러 복사한 뒤 아래에 붙여 넣어요.';
  const camBtn = el('button', { class: 'btn', type: 'button', text: 'QR 찍기', disabled: !can.ok, hidden: noReader });
  const camNote = el('p', { class: can.ok || noReader ? 'note' : 'note warn', role: 'status', text: can.ok ? '누르면 뒤 카메라가 켜져요. 읽으면 저절로 닫혀요.' : noReader ? `${can.why} ${PHONE_CAMERA}` : `카메라로 읽을 수 없어요. ${can.why} 주소를 붙여 넣어요.` });

  // 카메라 창: 화면 가득, 가운데 네모, 아래 한 줄과 "닫기". 읽으면 저절로 닫힌다. 그림은 이 폰 안에서만 읽고 어디에도 보내거나 남기지 않는다.
  const video = el('video', { class: 'scan-video', playsinline: true, muted: true, 'aria-label': '카메라 화면' });
  const camSay = el('p', { class: 'scan-say', role: 'status' });
  const camClose = el('button', { class: 'btn scan-close', type: 'button', text: '닫기' });
  const camSheet = el('div', { class: 'scan-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': '명함 QR 찍기', hidden: true },
    el('div', { class: 'scan-view' }, video, el('div', { class: 'scan-box', 'aria-hidden': 'true' })),
    el('div', { class: 'scan-foot' }, camSay, camClose));
  let slow = 0;
  function closeCam() {
    clearTimeout(slow);
    stopCam();
    if (camSheet.hidden) return;
    camSheet.hidden = true;
    document.body.classList.remove('scan-open');
    document.removeEventListener('keydown', camKey);
    camBtn.focus({ preventScroll: true });
  }
  const camKey = (ev) => { if (ev.key === 'Escape') closeCam(); else if (ev.key === 'Tab') { ev.preventDefault(); camClose.focus(); } };
  camClose.addEventListener('click', closeCam);
  window.addEventListener('hashchange', closeCam, { once: true });
  async function openCam() {
    if (scanner || camBtn.disabled) return;
    camSheet.hidden = false;
    camSheet.classList.remove('failed');
    document.body.classList.add('scan-open');
    document.addEventListener('keydown', camKey);
    camClose.focus({ preventScroll: true });
    camSay.textContent = '카메라를 켜는 중이에요. 물으면 허용해요.';
    const r = await startScan(video, (text) => {
      // 읽으면 카메라를 끄고 창을 닫은 뒤 칸으로 넘긴다.
      closeCam();
      take(text, 'auto', '카메라', camBtn);
    });
    if (camSheet.hidden) { if (r.ok) r.stop(); return; }
    if (!r.ok) {
      camSheet.classList.add('failed');
      camSay.textContent = `${r.why} 닫고 "주소 붙여넣기"로 이어가요.`;
      camNote.className = 'note warn';
      camNote.textContent = r.why;
      return;
    }
    scanner = r;
    camSay.textContent = 'QR을 네모 안에 맞춰요.';
    // 한참 못 읽으면(어둡거나 멀다) 한 줄을 바꾼다.
    clearTimeout(slow);
    slow = setTimeout(() => { if (scanner) camSay.textContent = '못 읽고 있어요. 밝은 곳에서 QR에 더 가까이.'; }, 7000);
  }
  camBtn.addEventListener('click', openCam);

  const addr = el('input', { name: 'addr', maxlength: 2200, autocapitalize: 'off', autocomplete: 'off', spellcheck: 'false', inputmode: 'url', placeholder: '주소나 아이디', 'aria-label': '주소나 아이디' });
  const hint = el('select', { 'aria-label': '아이디만 적었을 때' }, el('option', { value: 'github', text: '아이디면 깃허브' }), el('option', { value: 'discord', text: '아이디면 디스코드' }));
  const pasteForm = el('form', { class: 'paste', hidden: !noReader },
    el('div', { class: 'inline' }, addr, hint),
    el('button', { class: 'btn ghost', type: 'submit', text: '남기기' }));
  pasteForm.addEventListener('submit', (ev) => { ev.preventDefault(); if (take(addr.value, hint.value, '붙여넣기', pasteBtn)) addr.value = ''; });
  // 여러 줄 연락처 명함(vCard)을 붙여 넣으면 한 줄 칸이 줄바꿈을 지우므로, 붙여 넣는 순간의 글을 그대로 읽는다.
  addr.addEventListener('paste', (ev) => {
    const text = ev.clipboardData?.getData('text') || '';
    if (!/\n/.test(text.trim()) || !/^\s*(BEGIN:VCARD|MECARD:)/i.test(text)) return;
    ev.preventDefault();
    take(text, hint.value, '붙여넣기', pasteBtn);
  });
  const pasteBtn = el('button', { class: 'linkish', type: 'button', text: '주소 붙여넣기', 'aria-expanded': String(noReader), onclick: () => { pasteForm.hidden = !pasteForm.hidden; pasteBtn.setAttribute('aria-expanded', String(!pasteForm.hidden)); if (!pasteForm.hidden) addr.focus(); } });

  if (rest[0] === 'new') {
    holder.append(
      el('section', { class: 'head' }, el('h1', { text: '남의 명함 받기' })),
      el('section', { class: 'panel' }, camNote, el('div', { class: 'scan-acts' }, camBtn, pasteBtn), scanNote, pasteForm),
      camSheet,
      el('div', { class: 'row-actions' }, el('a', { href: '#/people', text: '만난 사람 보기' })),
      shell.node);
  } else if (onlyFollow) {
    drawList();
    holder.append(
      el('section', { class: 'head' }, el('h1', { text: '링크드인 팔로우' })),
      el('section', { class: 'panel' }, countText, note, listBox),
      el('div', { class: 'row-actions' }, el('a', { href: '#/people', text: '만난 사람 전체 보기' })),
      shell.node);
  } else {
    drawList();
    holder.append(
      el('section', { class: 'head head-row' }, el('h1', { text: '만난 사람' }), el('a', { class: 'btn ghost', href: '#/people/new', text: '명함 받기' })),
      el('section', { class: 'panel' }, countText, q, note, listBox, el('p', { class: 'note', text: '이 폰에만 남아요. 일기와 함께 가지 않아요.' })),
      shell.node);
    q.addEventListener('input', drawList);
  }
  return holder;
}

