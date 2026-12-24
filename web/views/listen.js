// 듣기: 부스에서 상대의 말을 받아 적는다(영어). 멈추면 그 회사의 일기 초안이 되고, 같은 줄이 그 회사의 "대화" 칸에도 남는다.
// 소리와 글은 이 폰에만 남는다. 폰이 못 하는 것은 숨기지 않고 "이 폰에서는 안 됨"으로 보인다. 그때는 손으로 적는다.

import { el } from '../dom.js';
import { getExhibitors, getSettings } from '../data.js';
import { getDiary, getTalks, load, save, setDiary, setTalks } from '../store.js';
import { makeTalk } from '../talk.js';
import { capabilities, installDictation, makeDraft, summarize } from '../speech.js';
import { capRows, currentMode, modelBox, modePicker, showBig, startDictation } from '../talk-ui.js';
import { modelStatus } from '../speech-model.js';

const pad = (n) => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const clock = (secs) => `${Math.floor(secs / 60)}:${pad(Math.floor(secs % 60))}`;
const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
// 녹음해도 되는지 상대에게 알리는 말 (영어로 크게 띄운다).
const NOTICE = { ko: '제 메모를 위해 이 대화를 녹음해도 될까요?', en: 'May I record this conversation for my own notes?' };
const WHY = {
  'not-allowed': '마이크를 허락하지 않았어요',
  'service-not-allowed': '이 폰이 받아쓰기를 막아 두었어요',
  network: '인터넷이 없어요',
  'audio-capture': '마이크를 잡지 못했어요',
  'language-not-supported': '이 폰이 영어 받아쓰기를 돕지 않아요',
  stopped: '폰이 받아쓰기를 멈췄어요',
};

export async function render({ rest, go }) {
  const exId = rest[0] ? decodeURIComponent(rest[0]) : '';
  const [settings, data] = await Promise.all([getSettings(), exId ? getExhibitors().catch(() => null) : null]);
  const row = data?.ex.find((r) => r[0] === exId);
  const company = row ? { id: row[0], name: row[1], booth: row[7][0] || '' } : { id: '', name: '', booth: '' };
  const mode = currentMode(settings);
  const getCaps = async () => capabilities(mode, undefined, await modelStatus());
  let caps = await getCaps();

  const lines = [];
  let running = false;
  let startAt = 0;
  let session = null;
  let stream = null;
  let recorder = null;
  let chunks = [];
  let lock = null;
  let timer = 0;
  let saved = false;

  const status = el('p', { class: 'note', role: 'status' });
  const live = el('p', { class: 'live', 'aria-live': 'off' });
  const heard = el('ol', { class: 'heard' });
  const count = el('h2', { text: '받아 적은 글 0줄' });
  const time = el('span', { class: 'tag mint', hidden: true });
  const dock = el('div', { class: 'dock' });
  const capsBox = el('div');
  const nameBox = el('input', { maxlength: 80, placeholder: '회사 이름을 적어요', 'aria-label': '회사 이름' });
  const keep = el('input', { type: 'checkbox', checked: caps.record.ok, disabled: !caps.record.ok });
  const typed = el('input', { maxlength: 300, placeholder: '들은 말을 손으로 적어요 (영어나 한국어)', 'aria-label': '손으로 적기' });

  function addLine(text) {
    const line = { t: startAt ? (Date.now() - startAt) / 1000 : 0, en: text, ko: '' };
    lines.push(line);
    heard.append(el('li', {}, el('span', { lang: 'en', text })));
    count.textContent = `받아 적은 글 ${lines.length}줄`;
    drawDock();
  }

  async function begin() {
    running = true;
    saved = false;
    startAt = Date.now();
    status.textContent = '';
    if (keep.checked && caps.record.ok) {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        recorder = new MediaRecorder(stream, { audioBitsPerSecond: 32000 });
        chunks = [];
        recorder.ondataavailable = (ev) => { if (ev.data.size) chunks.push(ev.data); };
        recorder.start(5000);
      } catch {
        stream = null;
        recorder = null;
        status.textContent = '마이크를 쓰지 못했어요 (허락을 봐요). 녹음 없이 해요.';
      }
    }
    if (caps.dictate.ok) {
      session = await startDictation(mode, caps.dictate, {
        onLine: addLine,
        onInterim: (text) => { live.textContent = text; },
        onEnd: (why) => {
          session = null;
          live.textContent = '';
          if (!running) return;
          status.textContent = `받아쓰기가 멈췄어요: ${WHY[why] || why}.${recorder ? ' 녹음은 계속해요. 녹음과 받아쓰기를 같이 못 하는 폰이면 "소리도 남기기"를 끄고 다시 해요.' : ''} 아래에 손으로 적어도 돼요.`;
        },
      }, stream);
      if (!session) status.textContent = '받아쓰기를 시작하지 못했어요. 아래에 손으로 적어요.';
    }
    if (!recorder && !session) { running = false; startAt = 0; drawDock(); return; }
    try { lock = await navigator.wakeLock?.request('screen'); } catch { lock = null; }
    time.hidden = false;
    timer = setInterval(() => { time.textContent = `듣는 중 ${clock((Date.now() - startAt) / 1000)}`; }, 1000);
    time.textContent = '듣는 중 0:00';
    drawDock();
  }

  // 멈추고 일기 초안을 만든다. stay면 화면을 옮기지 않는다 (다른 화면으로 나갈 때).
  async function finish(stay) {
    if (saved) return;
    saved = true;
    const secs = startAt ? (Date.now() - startAt) / 1000 : 0;
    running = false;
    clearInterval(timer);
    time.hidden = true;
    live.textContent = '';
    // 폰 안 모델은 마지막 토막을 다 받아 적을 때까지 기다린다.
    if (session && caps.dictate.engine === 'model') status.textContent = '마지막 말을 받아 적는 중이에요.';
    await session?.stop();
    session = null;
    let blob = null;
    if (recorder) {
      const rec = recorder;
      recorder = null;
      await new Promise((resolve) => { rec.onstop = resolve; try { rec.stop(); } catch { resolve(); } });
      if (chunks.length) blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
    }
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
    try { await lock?.release(); } catch { /* 이미 풀렸다 */ }
    lock = null;
    if (!lines.length && !blob) { saved = false; status.textContent = '받아 적은 글도 녹음도 없어요. 초안을 만들지 않았어요.'; drawDock(); return; }
    status.textContent = '일기 초안을 만드는 중이에요.';
    const summary = await summarize(lines.map((l) => l.en).join(' '));
    const who = company.id ? company : { id: '', name: nameBox.value.trim() || '회사 이름 없음', booth: '' };
    const entry = makeDraft(who, lines, today(), newId(), summary);
    if (blob) {
      try {
        const { saveAudio } = await import('../audio-store.js');
        await saveAudio(entry.id, blob);
        entry.audio = { bytes: blob.size, type: blob.type, secs: Math.round(secs) };
      } catch { /* 소리는 못 남겼어도 글은 남긴다 */ }
    }
    if (!setDiary([...getDiary(), entry])) { saved = false; status.textContent = '이 폰에 저장하지 못했어요. 사생활 보호 창이면 보통 창으로 다시 열어요.'; drawDock(); return; }
    // 같은 줄이 그 회사의 대화 칸에도 남는다 (폰에만).
    if (lines.length) {
      const talk = makeTalk({ src: 'listen', kind: 'pairs', pairs: lines.filter((l) => (l.en || '').trim()).map((l) => ({ who: 'them', en: l.en, ko: l.ko, t: l.t })) }, who, entry.date, newId());
      talk.draftId = entry.id;
      if (setTalks([...getTalks(), talk])) {
        entry.talkId = talk.id;
        setDiary(getDiary().map((e) => (e.id === entry.id ? { ...e, talkId: talk.id } : e)));
      }
    }
    sessionStorage.setItem('ces2027.diaryNote', '');
    if (!stay) go(`#/diary/edit/${entry.id}`);
  }
  // 듣는 중에 다른 화면으로 가면 그때까지 들은 것을 초안으로 남긴다.
  const leave = () => {
    if (location.hash.startsWith('#/listen')) return;
    window.removeEventListener('hashchange', leave);
    if (running || lines.length) finish(true);
  };
  window.addEventListener('hashchange', leave);

  function askFirst() {
    const box = el('section', { class: 'panel band ask', role: 'alertdialog', 'aria-label': '상대에게 알렸나요' },
      el('h2', { text: '상대에게 알렸나요?' }),
      el('p', { text: '받아 적거나 녹음하기 전에 알려요. 싫다고 하면 손으로 적어요.' }),
      el('div', { class: 'actions' },
        el('button', { class: 'btn', type: 'button', text: '알렸어요 · 듣기 시작', onclick: () => { save('listenAsked.v1', today()); box.remove(); begin(); } }),
        el('button', { class: 'btn ghost', type: 'button', text: '알리는 말', onclick: () => showBig(NOTICE.en, NOTICE.ko, mode, caps.speak) })));
    dock.before(box);
    box.querySelector('button').focus();
  }

  function drawDock() {
    const can = caps.dictate.ok || (caps.record.ok && keep.checked);
    const kids = [];
    if (running) kids.push(el('button', { class: 'btn', type: 'button', text: '멈추고 일기 초안 만들기', onclick: () => finish(false) }));
    else {
      kids.push(el('button', { class: 'btn', type: 'button', disabled: !can, text: can ? '상대에게 알렸어요 · 듣기 시작' : '이 폰에서는 듣기가 안 됨', onclick: () => { if (load('listenAsked.v1', null)) begin(); else if (!document.querySelector('.band.ask[role=alertdialog]')) askFirst(); } }));
      if (lines.length) kids.push(el('button', { class: 'btn ghost', type: 'button', text: '적은 것으로 초안 만들기', onclick: () => finish(false) }));
    }
    dock.replaceChildren(...kids);
  }

  function drawCaps() {
    capsBox.replaceChildren(...[
      capRows([['받아쓰기', caps.dictate], ['녹음', caps.record]]),
      caps.dictate.installable ? el('div', { class: 'actions' }, el('button', { class: 'btn ghost', type: 'button', text: '받아쓰기 말 꾸러미 받기', onclick: async (ev) => {
        ev.target.disabled = true;
        status.textContent = '말 꾸러미를 받는 중이에요. 와이파이에서 받아요.';
        const ok = await installDictation();
        caps = await getCaps();
        status.textContent = ok ? '말 꾸러미를 받았어요.' : '말 꾸러미를 받지 못했어요.';
        drawCaps();
        drawDock();
      } })) : null,
      caps.dictate.engine === 'model' ? modelBox(caps.dictate, async () => {
        if (running) return;
        caps = await getCaps();
        drawCaps();
        drawDock();
      }) : null,
      modePicker(mode, () => { if (running || lines.length) status.textContent = '길을 바꿨어요. 지금 듣는 것을 초안으로 남긴 다음부터 써요.'; else go(location.hash); })].filter(Boolean));
  }
  keep.addEventListener('change', drawDock);
  const addTyped = () => { const t = typed.value.trim(); if (t) { addLine(t); typed.value = ''; } };
  typed.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); addTyped(); } });
  drawCaps();
  drawDock();

  return el('div', { class: 'page' },
    el('section', { class: 'panel' },
      el('h1', {}, '듣기', company.name ? ` · ${company.name}` : ''),
      el('p', { class: 'lead', text: '받아 적고 멈추면 일기 초안이 돼요. 이 폰에만 남아요.' }),
      company.id ? (company.booth ? el('p', { class: 'note', text: `부스 ${company.booth.split('@')[0]}` }) : null) : el('label', { class: 'field' }, el('span', { class: 'label', text: '회사' }), nameBox),
      el('div', { class: 'actions' },
        el('a', { class: 'btn ghost', href: `#/talk${company.id ? `/${encodeURIComponent(company.id)}` : ''}`, text: '대화 칸' }))),
    el('section', { class: 'panel notice' },
      el('h2', { text: '알리는 말' }),
      el('div', { class: 'name', text: NOTICE.ko }),
      el('p', { class: 'en', lang: 'en', text: NOTICE.en }),
      el('div', { class: 'row-actions' }, el('button', { class: 'say', type: 'button', text: '크게 띄우기', onclick: () => showBig(NOTICE.en, NOTICE.ko, mode, caps.speak) }))),
    el('section', { class: 'panel' },
      el('h2', { text: '이 폰에서 되는 것' }),
      capsBox,
      el('label', { class: 'toggle' }, keep, el('span', { text: caps.record.ok ? '소리도 남기기 (1시간 14MB쯤)' : '소리 남기기: 안 됨' }))),
    el('section', { class: 'panel' },
      el('div', { class: 'name' }, count, time),
      live, heard,
      el('div', { class: 'inline' }, el('label', { class: 'field' }, el('span', { class: 'label', text: '손으로 적기' }), typed), el('button', { class: 'btn ghost', type: 'button', text: '줄 넣기', onclick: addTyped })),
      status),
    dock);
}
