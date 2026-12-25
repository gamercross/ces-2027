// 오프라인: 서비스 워커가 화면 · 코어 · 자료를 폰에 담아 둔다. 담겼는지와 판 이름을 여기서 안다.

// late: 담기를 시작한 지 30초가 넘었거나 담다가 실패했는데 아직 못 담았다. 설정의 "인터넷 없이" 줄이 "아직 담지 못했다"고 말한다.
// slow: 30초가 넘었지만 아직 받는 중이다(느린 인터넷). paused: 받다가 오래 멈췄지만 담는 일은 끝나지 않았다(late와 같이 켜진다). full: 폰 저장 공간이 모자라 못 담았다.
// update: 받아 둔 새 판이 있다(설정에 늘 보인다). band: 탭 위의 띠로도 보일까(그 판의 띠를 닫았으면 아니다). latest: 받아 둔 새 판의 이름.
// checked: 담겼는지 한 번은 알아봤다(그 전에는 홈의 담김 줄이 비어 있다: 이미 담은 폰에서 "담는 중이다"가 잠깐 비치지 않게).
export const offline = { ready: false, version: null, install: null, update: false, band: false, latest: null, late: false, slow: false, paused: false, full: false, checked: false };
const changed = () => window.dispatchEvent(new Event('ces-offline'));
const LATE_MS = 30000;
function late() { if (!offline.ready && !offline.late) { offline.late = true; changed(); } }
// 30초가 지났다: 받고 있으면 "느려서 아직 담는 중", 하나도 못 받았으면(와이파이는 잡혔는데 답이 없다) "아직 담지 못했다 · 와이파이에서 다시 연다".
// 받다가 쉬는 와이파이가 있다: 40초까지는 받는 중으로 본다. 넘으면 "아직 담지 못했다"고 하되, 담는 일은 살아 있으니 다시 열라고 하지 않는다(닫으면 받던 것을 처음부터 받는다).
// 담는 일이 끝날 때까지 5초마다 다시 본다: 멈췄다가 다시 받기 시작하면 말도 돌아온다. 받다가 실패하면 아래 register의 redundant가 late로 바꾼다.
const STALL_MS = 40000;
let gotAt = 0; // 서비스 워커가 마지막으로 "받고 있어요"고 알린 때(web/sw.js의 read)
let stalled = false; // late가 실패가 아니라 답이 없어서인가
async function overdue() {
  const reg = await navigator.serviceWorker.getRegistration().catch(() => null);
  if (offline.ready || (offline.late && !stalled)) return;
  const going = !!reg?.waiting || (!!reg?.installing && Date.now() - gotAt < STALL_MS);
  stalled = !going && !!reg?.installing;
  offline.paused = stalled && gotAt > 0;
  if (going) { if (offline.late || !offline.slow) { offline.late = false; offline.slow = true; changed(); } } else late();
  if (reg?.installing) setTimeout(overdue, 5000);
}

if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  // 새 판: 서비스 워커는 새 판을 받아만 두고, 화면에는 쓰던 판을 그대로 준다(web/sw.js의 "쓰는 판").
  // 받아 둔 판이 쓰는 판과 다르면 "새 판이 있다 · 다시 열기"를 보인다. 누르기 전에는 앱을 껐다 켜도 쓰던 판 그대로다.
  // 서비스 워커가 바뀔 때(새 판을 다 받았을 때)와 앱을 열 때 본다.
  navigator.serviceWorker.addEventListener('controllerchange', look);
  navigator.serviceWorker.addEventListener('message', (ev) => {
    if (ev.data?.ces === 'got') gotAt = Date.now();
    if (ev.data?.ces === 'full') { offline.full = true; changed(); }
  });
  // 현장에서 낡은 판에 갇히지 않게: 화면으로 돌아올 때와 켜 둔 동안 새 판이 있는지 묻는다 (10분에 한 번까지). 안 보이는 동안에는 묻지 않는다.
  let asked = Date.now();
  const askNew = () => {
    if (document.hidden || Date.now() - asked < 10 * 60 * 1000) return;
    asked = Date.now();
    navigator.serviceWorker.getRegistration().then((reg) => reg?.update()).catch(() => {});
  };
  document.addEventListener('visibilitychange', askNew);
  setInterval(askNew, 60 * 1000);
  navigator.serviceWorker.ready.then(async () => {
    try {
      const res = await fetch('version.json');
      if (res.ok) {
        offline.version = (await res.json()).v;
        offline.ready = await caches.has(`ces2027-${offline.version}`);
      }
    } catch { /* 판 이름이 없으면 그대로 둔다 */ }
    if (offline.ready) offline.late = offline.full = false;
    offline.checked = true;
    changed();
    look();
  });
  // 인터넷이 돌아오면 못 담은 것을 다시 담아 본다 (앱을 껐다 켜지 않아도).
  window.addEventListener('online', () => { if (started && !offline.ready) register(); });
}

// 담겼나를 말하는 낱말. 설정의 "인터넷 없이" 줄과 홈의 담김 한 줄이 이 함수 하나를 쓴다(두 곳이 다른 말을 하지 않게).
// 사실대로 말한다: 다 담았으면 "다 담았다", 30초가 넘도록 못 담았거나 담다 끊겼으면 "아직 담지 못했다".
//   kind: 'ready' 다 담았다 · 'saving' 담는 중 · 'late' 못 담았다 · 'none' 담지 못하는 브라우저(서비스 워커가 없다).
//   word: 두 곳이 같이 쓰는 낱말. line: 홈에 보이는 한 줄(낱말 앞에 "무엇이"를 붙였다).
export function savedState(nav = navigator, state = offline) {
  if (state.ready) return { kind: 'ready', word: '다 담았어요', line: '인터넷 없이도 열려요 · 다 담았어요' };
  if (!('serviceWorker' in nav)) return { kind: 'none', word: '이 브라우저는 안 돼요', line: '인터넷 없이는 안 열려요 · 이 브라우저는 안 돼요' };
  if (state.late && state.full) return { kind: 'late', word: '저장 공간이 모자라 담지 못했어요 · 폰 공간을 비우고 다시 열어요', line: '저장 공간이 모자라 담지 못했어요 · 폰 공간을 비우고 다시 열어요' };
  if (state.late && state.paused) return { kind: 'late', word: '아직 담지 못했어요 · 받다가 멈췄어요 · 앱을 켜 둬요', line: '아직 담지 못했어요 · 받다가 멈췄어요 · 앱을 켜 둬요' };
  if (state.late) return { kind: 'late', word: '아직 담지 못했어요 · 와이파이에서 다시 열어요', line: '아직 담지 못했어요 · 와이파이에서 다시 열어요' };
  if (state.slow) return { kind: 'saving', word: '느려서 아직 담는 중이에요', line: '느려서 아직 담는 중이에요 · 앱을 켜 둬요' };
  return { kind: 'saving', word: '담는 중이에요', line: '인터넷 없이 열리게 담는 중이에요' };
}

// 서비스 워커에게 묻는다(web/sw.js의 message). 답이 없으면 null.
async function ask(what) {
  const reg = await navigator.serviceWorker.getRegistration();
  const worker = reg?.active;
  if (!worker) return null;
  return new Promise((done) => {
    const pipe = new MessageChannel();
    const timer = setTimeout(() => done(null), 4000);
    pipe.port1.onmessage = (ev) => { clearTimeout(timer); done(ev.data?.error ? null : ev.data); };
    worker.postMessage({ ces: what }, [pipe.port2]);
  });
}
// 받아 둔 새 판이 있는지 본다. 있으면 띠를 보인다(app.js).
// 띠를 닫으면 그 판에 대해서는 다시 띄우지 않는다. 더 새 판을 받으면 다시 뜬다. 닫아도 설정의 "인터넷 없이" 줄에는 새 판과 "다시 열기"가 남는다.
const CLOSED = 'ces2027.updateClosed.v1';
function closedFor() { try { return localStorage.getItem(CLOSED); } catch { return null; } }
// 폰이 바빠 답을 놓쳤으면 5초 뒤에 다시 묻는다(여섯 번까지). 묻는 때가 새 판이 켜지는 순간 한 번뿐이라, 놓치면 앱을 다시 열 때까지 띠가 안 뜬다.
let missed = 0, retry = 0;
async function look() {
  clearTimeout(retry);
  const s = await ask('state').catch(() => null);
  if (!s) { if (missed < 6) { missed += 1; clearTimeout(retry); retry = setTimeout(look, 5000); } return; }
  missed = 0;
  const update = s.latest !== s.using;
  const band = update && closedFor() !== s.latest;
  if (update !== offline.update || band !== offline.band || s.latest !== offline.latest) { offline.update = update; offline.band = band; offline.latest = s.latest; changed(); }
}
export function closeBand() {
  try { if (offline.latest) localStorage.setItem(CLOSED, offline.latest); } catch { /* 막힌 폰이면 이번에만 닫힌다 */ }
  offline.band = false;
  changed();
}

// 서비스 워커를 건다. 첫 화면이 그려진 뒤에 부른다: 폰에 담는 일(파일 서른몇 개)이 첫 화면과 회선을 다투지 않게.
let started = false;
// 담기는 "전부 아니면 하나도 아니다"라서, 받다가 끊기면 서비스 워커가 깔리지 않고 버려진다(redundant). 그때 바로 "아직 담지 못했다"로 바꾼다.
// 멈춰 있다가("받다가 멈췄다") 끝내 실패했으면 말도 "와이파이에서 다시 연다"로 바꾼다.
function failed() { const was = offline.paused; offline.paused = stalled = false; gotAt = 0; if (was) changed(); late(); }
async function register() {
  offline.full = false;
  try {
    const reg = await navigator.serviceWorker.register('sw.js');
    const worker = reg.installing;
    if (worker && !reg.active) worker.addEventListener('statechange', () => { if (worker.state === 'redundant') failed(); });
  } catch { late(); }
}
export function startOffline() {
  if (started || !('serviceWorker' in navigator)) return;
  started = true;
  if ('requestIdleCallback' in window) requestIdleCallback(register, { timeout: 3000 }); else setTimeout(register, 1200);
  setTimeout(overdue, LATE_MS);
}

// 폰에 남긴 것(명함 · 갈 곳 · 일기 · 사진)을 저절로 지우지 말아 달라고 폰에 부탁한다. 들어줄지는 폰이 정한다(화면은 바뀌지 않는다).
// 명함을 만든 뒤에 한 번만 부탁한다: 남길 것이 생기기 전에는 묻지 않는다.
let begged = false;
export async function keepData() {
  if (begged || !navigator.storage?.persist) return;
  begged = true;
  try { if (!(await navigator.storage.persisted())) await navigator.storage.persist(); } catch { /* 못 부탁해도 앱은 그대로 쓴다 */ }
}

// 홈 화면에 추가: 브라우저가 물어볼 수 있게 되면 단추를 보인다(설정의 "인터넷 없이" 줄 · 안드로이드 브라우저 탭에서는 홈의 안내 칸).
// 창이 없는 곳(지을 때 도는 시험)에서도 이 파일을 읽을 수 있게 창이 있을 때만 듣는다.
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (ev) => {
    ev.preventDefault();
    offline.install = ev;
    changed();
  });
  window.addEventListener('appinstalled', () => { offline.install = null; changed(); });
}
// 브라우저의 설치 창을 띄운다. 설정의 "인터넷 없이" 줄과 홈의 안내 칸(web/tips.js)이 같이 쓴다. 띄울 수 없으면 아무 일도 없다.
export async function askInstall() {
  const ask = offline.install;
  if (!ask) return;
  ask.prompt();
  await ask.userChoice.catch(() => {});
  offline.install = null;
  changed();
}

// ---- 새 판으로 다시 열기 ----
// Safari(WebKit)는 화면을 다시 열 때 미리 받는 조각(app.js · store.js …)을 서비스 워커에 묻지 않고 메모리에 든 옛 것으로 쓴다.
// 그러면 새로 부르는 화면 조각(새 판)이 옛 조각을 만나 이름을 못 찾고 "화면을 불러오지 못했다"가 뜬다.
// 그래서 다시 열기 전에, 새 서비스 워커가 담아 둔 파일을 이 화면에서 한 번씩 받아 메모리의 것을 새 것으로 바꾼다(폰 안에서 받는 것이라 금방이다).
// index.html 맨 위의 작은 글도 같은 일을 한다(Safari의 새로 고침으로 열었을 때). 거기와 같은 열쇠(BOOT)를 쓴다.
const BOOT = 'ces2027.boot.v1';
async function controllerVersion() {
  const res = await fetch('version.json', { cache: 'reload' });
  return res.ok ? (await res.json()).v : null;
}
export async function freshen() {
  if (!('caches' in window) || !navigator.serviceWorker?.controller) return null;
  // 새 서비스 워커가 다 켜진 뒤에 받는다 (켜지는 중이면 잠깐 기다린다).
  const reg = await navigator.serviceWorker.getRegistration();
  const worker = reg?.active;
  if (worker && worker.state === 'activating') await new Promise((done) => { worker.addEventListener('statechange', done, { once: true }); setTimeout(done, 3000); });
  const v = await controllerVersion();
  if (!v || !(await caches.has(`ces2027-${v}`))) return null;
  const cache = await caches.open(`ces2027-${v}`);
  await Promise.all((await cache.keys()).map((request) => fetch(request.url, { cache: 'reload' }).catch(() => null)));
  try { localStorage.setItem(BOOT, `ces2027-${v}`); } catch { /* 막힌 폰이면 index.html이 한 번 더 받는다 */ }
  return v;
}
// "다시 열기": 받아 둔 새 판이 있으면 서비스 워커에게 그 판을 쓰라고 한 뒤(이때만 판이 바뀐다), 새 파일을 한 번씩 받아 두고 다시 연다.
export async function reopen() {
  try { await ask('use-latest'); await freshen(); } catch { /* 못 바꿔도 다시 연다 */ }
  location.reload();
}
// 화면 조각을 못 불러왔을 때: 판이 섞인 탓이면(새 판이 깔렸거나 이름을 못 찾는 오류) 새로 받아 한 번만 저절로 다시 연다.
// 같은 판에서 두 번 하지 않는다(진짜 고장이면 "화면을 불러오지 못했다"를 그대로 보인다).
export async function healOnce(error) {
  if (!navigator.serviceWorker?.controller || navigator.onLine === false) return false;
  if (!offline.update && !(error instanceof SyntaxError)) return false;
  try {
    const v = await controllerVersion();
    if (!v || sessionStorage.getItem('ces2027.healed') === v) return false;
    sessionStorage.setItem('ces2027.healed', v);
  } catch { return false; }
  await reopen();
  return true;
}
