// 번역 시험 쪽. 메뉴에 없고 앱이 미리 담지 않는다. 스무 줄을 돌려 줄마다 걸린 시간 · 결과를 재고 글로 베낀다.
// 모델은 model.json의 approved가 true일 때, "받기"를 누를 때만 받는다. 그전에는 가짜 모델(정해 둔 답)만 돈다.
// 내 글은 어디로도 보내지 않는다.

const KEEP = 'ces2027keep-lab-v1';
const RUN_KEY = 'ces2027.labRun.v1';
const GOT_KEY = 'ces2027.labGot.v1'; // 마지막으로 받은 크기 · 시간 (비행기 모드로 다시 열어도 표에 남게)
const ROOT = new URL('../', document.baseURI);
// 선 (물개 안, 재엽 님 확인 전). 초 단위.
const LINE = { median: 3, worst: 8, open: 10, right: 14 };

// [영어, 가짜 답]. 앞 열은 참관계획서의 「물어볼 것」, 뒤 열은 부스에서 들을 법한 짧은 대답(지어낸 것).
const LINES = [
  ['What can this AI do with no internet?', '이 AI는 인터넷이 없을 때 무엇을 할 수 있나요?'],
  ['How do companies control many AI workers?', '회사는 많은 AI 일꾼을 어떻게 관리하나요?'],
  ['How much can the agent do alone?', '에이전트는 어디까지 혼자 하나요?'],
  ['Where must a person say yes?', '사람이 꼭 "예"라고 해야 하는 곳은 어디인가요?'],
  ['How do you turn a class into notes?', '수업을 어떻게 정리된 지식으로 바꾸나요?'],
  ['How do you find a fake face?', '가짜 얼굴을 어떻게 찾아내나요?'],
  ['What happens when the AI hears it wrong?', 'AI가 잘못 알아들으면 어떻게 되나요?'],
  ['Who checks the work of the robot?', '로봇이 한 일은 누가 확인하나요?'],
  ['How many times must you show it?', '몇 번 보여 줘야 배우나요?'],
  ['Where is my data kept?', '제 정보는 어디에 저장되나요?'],
  ['It runs on the device, so you do not need the internet.', '기기 안에서 돌아서 인터넷이 필요 없어요.'],
  ['A person still checks every result.', '결과는 여전히 사람이 모두 확인해요.'],
  ['It always asks you before it sends anything.', '무엇을 보내기 전에는 늘 먼저 물어봐요.'],
  ['Your data stays on your phone.', '당신의 정보는 폰에 남아요.'],
  ['About five or six times is enough.', '대여섯 번이면 충분해요.'],
  ['It is still a prototype.', '아직 시제품이에요.'],
  ['We plan to launch it next spring.', '내년 봄에 내놓을 계획이에요.'],
  ['The price is not decided yet.', '가격은 아직 정하지 않았어요.'],
  ['Sorry, we do not support Korean yet.', '죄송해요, 한국어는 아직 안 돼요.'],
  ['Please scan this code and we will email you.', '이 코드를 찍으면 메일을 보내 드릴게요.'],
];

const $ = (id) => document.getElementById(id);
const mb = (bytes) => `${(bytes / 1e6).toFixed(1)}MB`;
const sec = (ms) => `${(ms / 1000).toFixed(2)}초`;
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const getJson = async (path) => {
  const res = await fetch(new URL(path, ROOT));
  if (!res.ok) throw new Error(`${path}를 읽지 못했다`);
  return res.json();
};

let model = null;
let runtime = null;
let report = '';

// 받을 것: 모델 · 단어 사전 · 실행기 · 이 쪽이 인터넷 없이 열리는 데 쓰는 파일.
function wanted() {
  const repo = `${model.host}${model.id}/resolve/${model.revision}/`;
  const at = (path) => new URL(path, ROOT).href;
  return [
    ...['lab/', 'lab/lab.js', 'lab/translate.worker.js', 'lab/model.json', 'data/speech-model.json', 'tokens.css', 'app.css', 'theme.js'].map((p) => ({ url: at(p) })),
    ...runtime.files.filter((f) => !f.notice).map((f) => ({ url: at(runtime.dir + f.name), bytes: f.bytes, sha256: f.sha256 })),
    ...model.tokenizer.files.map((f) => ({ url: at(model.tokenizer.dir + f.name), bytes: f.bytes, sha256: f.sha256 })),
    ...model.files.map((f) => ({ url: repo + f.name, bytes: f.bytes, sha256: f.sha256 })),
  ];
}

async function held() {
  if (!(await caches.has(KEEP))) return { bytes: 0, all: false };
  const keep = await caches.open(KEEP);
  let bytes = 0;
  let all = true;
  for (const f of wanted()) {
    if (await keep.match(f.url)) bytes += f.bytes || 0; else all = false;
  }
  return { bytes, all };
}

// 크기와 sha256이 못 박아 둔 것과 같을 때만 담는다.
async function fetchChecked(f, tell) {
  const res = await fetch(f.url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`받지 못했다 (${res.status}) ${f.url}`);
  if (!f.sha256) return res;
  const bytes = new Uint8Array(f.bytes);
  let at = 0;
  const reader = res.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (at + value.length > f.bytes) throw new Error(`정해 둔 크기보다 크다 ${f.url}`);
    bytes.set(value, at);
    at += value.length;
    tell(value.length);
  }
  if (at !== f.bytes) throw new Error(`크기가 다르다 (${at} / ${f.bytes}) ${f.url}`);
  if (hex(await crypto.subtle.digest('SHA-256', bytes)) !== f.sha256) throw new Error(`못 박아 둔 것과 다르다. 쓰지 않는다 ${f.url}`);
  return new Response(bytes, { headers: { 'content-type': res.headers.get('content-type') || 'application/octet-stream' } });
}

async function download() {
  // 인터넷 없이 이 쪽이 열리려면 앱의 서비스 워커가 있어야 한다.
  await navigator.serviceWorker.register(new URL('sw.js', ROOT));
  await navigator.serviceWorker.ready;
  await navigator.storage?.persist?.().catch(() => {});
  const keep = await caches.open(KEEP);
  const list = wanted();
  const total = list.reduce((a, f) => a + (f.bytes || 0), 0);
  const began = performance.now();
  let done = 0;
  let got = 0;
  for (const f of list) {
    if (f.bytes && await keep.match(f.url)) { done += f.bytes; continue; }
    await keep.put(f.url, await fetchChecked(f, (n) => {
      done += n;
      got += n;
      $('state').textContent = `받는 중 ${mb(done)} / ${mb(total)}`;
    }));
  }
  const last = { bytes: got, ms: Math.round(performance.now() - began) };
  try { localStorage.setItem(GOT_KEY, JSON.stringify(last)); } catch { /* 못 적으면 표에 안 보일 뿐이다 */ }
  $('state').textContent = `받았다. ${mb(last.bytes)} · ${sec(last.ms)}`;
}

// 일꾼 하나를 열고 물음마다 답을 기다린다. 120초 동안 답이 없으면 꺼진 것으로 본다.
function open(fake) {
  const worker = new Worker(new URL('translate.worker.js', import.meta.url), { type: 'module' });
  const ask = (message) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('120초 동안 답이 없다')), 120000);
    worker.onmessage = (ev) => { clearTimeout(timer); if (ev.data.type === 'error') reject(new Error(ev.data.message)); else resolve(ev.data); };
    worker.onerror = (e) => { clearTimeout(timer); reject(new Error(e.message || '일꾼을 열지 못했다')); };
    worker.postMessage(message);
  });
  return { ask, ready: () => ask({ type: 'load', fake: fake ? LINES.map((l) => l[1]) : null, runtime, model }), close: () => worker.terminate() };
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : 0;
};

function paint(run) {
  $('rows').replaceChildren(...run.rows.map((r, i) => {
    const tr = document.createElement('tr');
    for (const [text, sub] of [[String(i + 1)], [LINES[i][0], r.ko], [sec(r.ms)]]) {
      const td = document.createElement('td');
      td.textContent = text;
      if (sub != null) td.append(document.createElement('br'), sub);
      tr.append(td);
    }
    return tr;
  }));
  const times = run.rows.map((r) => r.ms);
  const mid = median(times);
  const worst = Math.max(0, ...times);
  const all = times.length === LINES.length;
  const ok = all && mid <= LINE.median * 1000 && worst <= LINE.worst * 1000 && run.openMs <= LINE.open * 1000;
  const sum = [
    run.fake ? '가짜 모델 (정해 둔 답 · 성능 아님)' : `진짜 모델 · ${model.ko}`,
    `처음 여는 시간 ${run.openMs == null ? '못 열었다' : sec(run.openMs)}`,
    `한 줄 가운데값 ${sec(mid)} · 가장 느린 줄 ${sec(worst)} · ${times.length}/${LINES.length}줄`,
    `받은 크기 ${run.got ? `${mb(run.got.bytes)} (받는 데 ${sec(run.got.ms)})` : mb(0)} · 폰에 있는 것 ${mb(run.held)}`,
    run.error ? `멈춤: ${run.error}` : '',
    run.fake ? '선과 견주지 않는다 (가짜 값)' : `숫자 선(물개 안): ${ok ? '통과 — 뜻이 맞는 줄을 세어 ' + LINE.right + '개 이상이면 Go' : '못 미침 — Hold'}`,
  ].filter(Boolean);
  $('sum').replaceChildren(...sum.map((s) => Object.assign(document.createElement('li'), { textContent: s })));
  report = [`번역 시험 ${run.when}`, `${navigator.userAgent}`, `인터넷 ${run.online ? '있음' : '없음'}`, ...sum, '', ...run.rows.map((r, i) => `${i + 1}\t${sec(r.ms)}\t${LINES[i][0]}\t${r.ko}`)].join('\n');
  $('text').value = report;
  $('out').hidden = false;
}

async function start() {
  const fake = !$('real').checked;
  for (const b of document.querySelectorAll('button')) b.disabled = true;
  const run = { fake, when: new Date().toLocaleString('ko-KR'), online: navigator.onLine, rows: [], openMs: null, got: fake ? null : JSON.parse(localStorage.getItem(GOT_KEY) || 'null'), held: 0, error: '', done: false };
  // 폰이 쪽을 통째로 다시 열어도(메모리 부족) 어디까지 갔는지 남게 줄마다 적어 둔다.
  const keepRun = () => { try { localStorage.setItem(RUN_KEY, JSON.stringify(run)); } catch { /* 못 적어도 시험은 한다 */ } };
  let w = null;
  try {
    if (!fake) run.held = (await held()).bytes;
    keepRun();
    $('state').textContent = '여는 중';
    const began = performance.now();
    w = open(fake);
    await w.ready();
    run.openMs = Math.round(performance.now() - began);
    for (let i = 0; i < LINES.length; i++) {
      $('state').textContent = `${i + 1} / ${LINES.length}`;
      const m = await w.ask({ type: 'run', id: i, text: LINES[i][0] });
      run.rows.push({ ko: m.text, ms: m.ms });
      keepRun();
    }
    $('state').textContent = '끝';
  } catch (e) {
    run.error = String(e.message || e);
    $('state').textContent = '멈췄다';
  } finally {
    w?.close();
    run.done = true;
    keepRun();
    paint(run);
    await refresh();
  }
}

async function refresh() {
  const have = model.approved ? await held() : { bytes: 0, all: false };
  $('get').disabled = !model.approved || have.all;
  $('real').disabled = !have.all;
  $('run').disabled = false;
  $('drop').disabled = !(await caches.has(KEEP));
  $('copy').disabled = false;
  const size = model.files.concat(model.tokenizer.files, runtime.files.filter((f) => !f.notice)).reduce((a, f) => a + f.bytes, 0);
  $('model').textContent = !model.approved
    ? `진짜 모델은 아직 받지 않는다 (받아도 되는지 정하기 전). 받게 되면 약 ${mb(size)}.`
    : have.all ? `진짜 모델이 폰에 있다 (${mb(have.bytes)}).` : `받을 것 약 ${mb(size - have.bytes)}. 와이파이에서 받는다.`;
}

try {
  [model, runtime] = await Promise.all([getJson('lab/model.json'), getJson('data/speech-model.json').then((j) => j.runtime)]);
  $('run').addEventListener('click', start);
  $('get').addEventListener('click', async () => {
    for (const b of document.querySelectorAll('button')) b.disabled = true;
    try { await download(); } catch (e) { $('state').textContent = `받다 멈췄다: ${e.message || e}`; }
    await refresh();
    $('real').checked = !$('real').disabled;
  });
  $('drop').addEventListener('click', async () => {
    await caches.delete(KEEP);
    localStorage.removeItem(RUN_KEY);
    localStorage.removeItem(GOT_KEY);
    $('real').checked = false;
    $('state').textContent = '지웠다';
    await refresh();
  });
  $('copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(report); $('state').textContent = '베꼈다'; }
    catch { $('text').select(); $('state').textContent = '아래 글을 길게 눌러 베낀다'; }
  });
  await refresh();
  $('real').checked = !$('real').disabled;
  const last = JSON.parse(localStorage.getItem(RUN_KEY) || 'null');
  if (last) {
    if (!last.done) last.error = `지난번에 돌리다 쪽이 꺼졌다 (${last.rows.length}줄까지)`;
    paint(last);
  }
} catch (e) {
  $('state').textContent = String(e.message || e);
}
