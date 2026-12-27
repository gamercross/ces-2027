// 뼈대: 주소(#/…)에 맞는 화면을 그때 불러와 그린다. 첫 화면은 가볍게 둔다.
// 아래 탭은 넷이다: 지도 탭(고른 회사 → 홀 지도의 부스 자리) · 일정·준비 탭(날짜별 일정과 챙길 것, 12/20) · 내 기록 탭(한 줄 기록 · 파일로 받기) · 명함 탭(내 명함 QR).
// 갈 곳 · 설정 화면은 뺐다. 폰에 이미 남긴 일기(내 기록에 그대로 보인다) · 후기 · 만난 사람 자료는 그대로 둔다.

import { getDiary, getFuture, getInterests, getPrepDone, getPrepExtra, getPrepList, getProfile, getMyStops, getNav, load } from './store.js';
import { getSettings } from './data.js';
import { closeBand, healOnce, keepData, offline, reopen, startOffline } from './offline.js';
import { failed, frame, loading, missing } from './frame.js';

const VIEWS = {
  find: () => import('./views/find.js'),
  prep: () => import('./views/prep.js'),
  map: () => import('./views/map.js'),
  floormap: () => import('./views/floormap.js'),
  card: () => import('./views/card.js'),
  in: () => import('./views/in.js'),
  got: () => import('./views/got.js'),
  record: () => import('./views/record.js'),
  interpret: () => import('./views/interpret.js'),
  trip: () => import('./views/trip.js'),
};
// 어느 탭 아래의 화면인가: 지도 탭(고른 회사 · 가기 전 준비 · 홀 지도) · 일정·준비 탭 · 내 기록 탭(통역) · 명함 탭(내 명함 · 받은 명함).
const TAB_OF = { find: 'map', prep: 'map', map: 'map', floormap: 'map', record: 'record', interpret: 'record', trip: 'trip', card: 'card', got: 'card', in: 'card' };

// 아래 탭은 넷(지도 · 일정·준비 · 내 기록 · 명함). 앱을 열면 지도 탭의 첫 화면(고른 회사).
// 전체 지도(#/map)도 뒤로 없이 지도를 화면 가득 쓴다(고른 회사로는 지도 위 "목록" 칩 · 아래 탭으로 돌아간다).
// 그 아래 화면(회사 부스 자리 · 명함 크게 보기)은 위에 "뒤로"가 생기고, 돌아갈 곳은 TAB_OF의 탭이다.
const ROOTS = new Set(['find', 'map', 'floormap', 'trip', 'record', 'card', 'in']);
for (const k of Object.keys(VIEWS)) frame.views.add(k);

// 한 번에 넣기(?pick=<id>,<id>): 받은 것을 이 탭에 맡겨 두고 주소에서 지운다(새로 고침해도 다시 넣지 않게). 넣는 일은 고른 회사 화면(views/find.js)이 한다.
{
  const pick = new URLSearchParams(location.search).get('pick');
  if (pick != null) {
    try { sessionStorage.setItem('ces2027.pickIn', pick); } catch { /* 막힌 폰이면 넣지 못한다 */ }
    const q = new URLSearchParams(location.search);
    q.delete('pick');
    const rest = q.toString();
    history.replaceState(history.state, '', `${location.pathname}${rest ? `?${rest}` : ''}${location.hash && !location.hash.startsWith('#/card') ? location.hash : '#/find'}`);
  }
}

// 지운 번역 기능이 폰에 남긴 설정(받아 둔 모델 표시 · 번역 앱 고름)을 치운다. 일기 · 명함 같은 내 자료는 건드리지 않는다.
for (const k of ['translationModel.v1', 'translatorApp.v1', 'translatorPrep.v1']) { try { localStorage.removeItem(`ces2027.${k}`); } catch { /* 막힌 폰이면 그대로 둔다 */ } }

// 줄이기 전에 있던 화면 이름. 저장해 둔 홈 화면 바로가기 · 옛 링크가 "없는 화면"으로 빠지지 않게 한다.
const GONE = new Set(['home', 'list', 'plan', 'rec', 'days', 'sessions', 'people', 'settings', 'collect', 'transit', 'listen', 'talk']);
const view = document.getElementById('view');
let turn = 0;

function route() {
  // 남의 명함(#card=…, R75). 주소를 그대로 둔다.
  if (location.hash.startsWith('#card=')) return { name: 'got', rest: [location.hash.slice(6)] };
  const [name = '', ...rest] = location.hash.replace(/^#\/?/, '').split('/');
  if (name === '') return { name: '', rest };
  return name in VIEWS ? { name, rest } : { name: '', rest, lost: name };
}

// 뒤로: 앱 안에서 넘어온 화면이면 브라우저의 뒤로와 같고(스크롤 · 적던 것이 그대로), 주소로 바로 들어왔으면 그 탭의 첫 화면으로 간다.
// 몇 번째 화면인지(d)를 기록에 붙여 둔다. 주소를 바꿔 끼운 것(replace)은 같은 자리로 센다.
let depth = 0;
let replacing = false;
function stamp() {
  const d = history.state?.d;
  if (typeof d === 'number') depth = d;
  else { depth = replacing ? depth : depth + (show.ran ? 1 : 0); history.replaceState({ ...(history.state || {}), d: depth }, ''); }
  replacing = false;
  show.ran = true;
}
function replaceTo(hash) { replacing = true; location.replace(hash); }
// 지도 묶음이 있는 폰(mapKind가 pack)의 지도는 층 지도다. 길 안내 중에는 안내하던 앱 지도가 먼저다.
const packMap = () => load('mapKind.v1', '') === 'pack' && !getNav();
// 앱을 열 때의 첫 화면(R105): 층 지도가 있으면 바로 지도, 없으면 고른 회사(가벼운 목록).
const home = () => (packMap() ? '#/floormap' : '#/find');
let landed = false; // 주소 없이 열어 목록에 닿은 채인가: 그 사이에 이 배포의 지도를 알게 되면 지도로 옮긴다
const backButton = document.getElementById('back');
let parent = '#/map';
let fromMap = true; // 지도 탭에서 마지막으로 본 것이 지도인가(목록이 아니라)
backButton.addEventListener('click', () => { if (depth > 0) history.back(); else go(parent); });

function frameFor(name, rest) {
  // 처음 들어와 명함을 만드는 동안(명함이 없을 때의 명함 화면)은 뒤로도 지금 탭 표시도 없다.
  const intro = name === 'card' && !getProfile();
  const guest = name === 'got' && !getProfile();
  document.body.classList.toggle('guest', guest);
  const root = (ROOTS.has(name) && !rest.length) || intro || guest;
  const tab = intro ? 'intro' : TAB_OF[name] || 'map';
  // 길 안내 중에 지도를 보다가 다른 탭에 갔으면 「지도」는 그 지도로 돌아간다. 고른 회사(목록)를 보다 갔으면 목록으로, 지도 탭 안에서는 늘 목록으로.
  if (tab === 'map') fromMap = name === 'map';
  // 층 지도가 있는 폰(R105): 「지도」는 어디서든 층 지도를 열고, 층 지도를 보는 중에는 고른 회사(목록)로 간다.
  const mapTab = packMap() ? (name === 'floormap' ? '#/find' : '#/floormap') : tab !== 'map' && fromMap && getNav() ? '#/map' : '#/find';
  document.querySelector('.tabs a[data-tab="map"]')?.setAttribute('href', mapTab);
  document.querySelector('a.brand')?.setAttribute('href', home());
  parent = document.querySelector(`.tabs a[data-tab="${tab}"]`)?.getAttribute('href') || '#/map';
  backButton.hidden = root;
  document.body.dataset.tab = tab;
  document.body.classList.toggle('sub', !root);
  for (const a of document.querySelectorAll('.tabs a')) {
    if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
}

async function show() {
  const mine = ++turn;
  const { name, rest, lost } = route();
  // 앱을 열면(주소에 화면이 없으면) 지도 탭의 첫 화면: 지도 묶음이 있는 폰은 바로 층 지도(R105), 없는 폰은 고른 회사. 명함은 명함 탭에서 만든다.
  // 뺀 화면(홈 · 갈 곳 · 설정 …)의 옛 주소로 들어와도 지도 탭으로 간다. 그 화면에 남긴 자료는 폰에 그대로 있다.
  // 옛 일기 주소(#/diary)는 내 기록으로 간다.
  if (lost === 'diary') { replaceTo('#/record'); return; }
  if ((name === '' && !lost) || GONE.has(lost)) {
    landed = !packMap();
    replaceTo(home());
    return;
  }
  if (name !== 'find') landed = false;
  // 지도 묶음을 넣은 폰(mapKind가 pack)에서는 지도가 층 지도다. 회사를 골라 온 주소(#/map/at/…)도 층 지도에서 그 부스를 연다.
  // 층 지도에 없는 곳은 층 지도가 끝에 app을 붙여 돌려보낸다(#/map/at/…/app). 날의 동선(#/map/day/…) · 길 안내(#/map/go/… · 안내 중)는 앱 지도 그대로다.
  if (name === 'map' && load('mapKind.v1', '') === 'pack' && !getNav()) {
    if (!rest.length) { replaceTo('#/floormap'); return; }
    if (rest[0] === 'at' && rest[1] && rest[3] !== 'app') { replaceTo(`#/floormap/at/${rest[1]}${rest[2] ? `/${rest[2]}` : ''}`); return; }
  }
  // 글자 크기를 바꾼 뒤 지도 · QR이 읽어 둔 옛 값이 남아 있으면, 다른 화면으로 갈 때 한 번만 다시 연다.
  // 인터넷도 없고 담아 둔 것도 없으면 다시 열지 않는다(열리지 않을 수 있다).
  if (window.cesColorsStale && name !== 'card') {
    window.cesColorsStale = false;
    if (navigator.onLine !== false || navigator.serviceWorker?.controller) { location.reload(); return; }
  }
  stamp();
  frameFor(lost ? 'lost' : name, lost ? [] : rest);
  const first = !view.dataset.shown;
  // 느린 망: 0.25초 넘게 걸리면 "불러오는 중"을 보인다 (앞 화면이 그대로 남아 헷갈리지 않게).
  const wait = setTimeout(() => { if (mine === turn) view.replaceChildren(loading()); }, 250);
  try {
    let mod = null;
    // 화면 조각을 못 불러오면: 새 판과 옛 조각이 섞인 것일 수 있다. 새로 받아 한 번만 저절로 다시 연다.
    if (!lost) { try { mod = await VIEWS[name](); } catch (e) { if (await healOnce(e)) return; throw e; } }
    const node = lost ? missing(lost) : await mod.render({ rest, go, replace: replaceTo, reframe: () => frameFor(name, rest) });
    if (mine !== turn) return;
    view.replaceChildren(node);
    if (name === 'got' && !getProfile()) return; // 명함만 보러 온 폰에는 앱을 담지 않는다
    startOffline();
    // 남길 것(명함 · 고른 회사 · 챙길 것 · 내 기록)이 생긴 뒤에만 폰에 "저절로 지우지 말아 달라"고 부탁한다.
    if (getProfile() || getInterests().length || getPrepList() || getMyStops().length || getPrepExtra().length || Object.keys(getPrepDone()).length || getDiary().length || Object.keys(getFuture()).length) keepData();
  } catch (e) {
    if (mine !== turn) return;
    view.replaceChildren(failed({ retry: show }));
    startOffline();
    console.error(e);
  } finally {
    clearTimeout(wait);
    paintUpdate();
  }
  view.dataset.shown = '1';
  window.scrollTo(0, 0);
  // 화면을 바꾸면 읽는 자리를 본문으로 옮긴다 (화면 읽기 도구). 첫 화면은 그대로 둔다.
  if (!first) view.focus({ preventScroll: true });
}

// 인터넷이 끊기면 위에 한 줄로 알린다. 폰에 담아 둔 화면 · 갈 곳 · 지도는 그대로 열린다.
const net = document.getElementById('net');
function paintNet() {
  const off = navigator.onLine === false;
  net.hidden = !off;
  // 끊겼을 때만 밖으로 나가는 단추(구글맵 · 공식 사이트) 아래에 한 줄이 보인다 (app.css의 [data-offline]).
  document.documentElement.toggleAttribute('data-offline', off);
}
window.addEventListener('online', paintNet);
window.addEventListener('offline', paintNet);
paintNet();

export function go(hash) {
  if (location.hash === hash) show(); else location.hash = hash;
}

// 코디세이 아이콘: 아직 정하지 않은 칸. 설정(codysseyIcon)에 그림 주소가 있을 때만 보인다.
getSettings().then((s) => {
  if (typeof s.codysseyIcon !== 'string' || !s.codysseyIcon) return;
  const img = document.createElement('img');
  img.src = s.codysseyIcon;
  img.alt = '코디세이';
  img.width = 24;
  img.height = 24;
  const slot = document.getElementById('brand-icon');
  img.addEventListener('load', () => { slot.replaceChildren(img); slot.hidden = false; });
});

// 새 판이 있으면 탭 위에 알리고, 누르면 새 파일을 받아 둔 뒤 다시 연다(offline.js의 reopen). 폰에 남긴 것(명함 · 고른 회사 · 일기)은 그대로다.
// 탭 위 띠는 이것 하나다(일기 · 링크드인 · 후기 띠는 그 화면과 함께 뺐다).
// 적다가 아직 폰에 남기지 않은 것이 있는 화면에서는 띠를 숨긴다: 띠가 「폰에 남기기」를 덮고, 「다시 열기」를 누르면 적던 글과 고른 사진이 사라진다. 나오거나 다 적으면 다시 뜬다.
//   FORMS는 있기만 해도 적는 중이다(기록 · 명함 고치기). data-unsaved는 그 화면이 스스로 단다(처음 명함에 적거나 고른 것 · 폰이 꽉 차 못 남긴 하루 한 줄 · 다른 갈래에 두고 온 준비물).
//   BOXES는 늘 있는 칸이라 글이 들었을 때만 친다(챙길 것 더하기 · 목록 붙여 넣기 · 받은 명함의 「다음」 · 명함 링크 붙이기).
//   내 기록 맨 위의 쓰는 칸(.quick-form, R114)도 늘 있는 칸이다: 글이 들었을 때만 친다(고른 그림이 있으면 그 칸이 data-unsaved를 단다).
const FORMS = '.diary-form, .nc-form:not(.nc-first), [data-unsaved]';
const BOXES = '.prep-add-input, .prep-paste, .nc-nextform input, .nc-bring input, .quick-form textarea';
const writing = () => !!view.querySelector(FORMS) || [...view.querySelectorAll(BOXES)].some((box) => box.value.trim());
function paintUpdate() { document.getElementById('update').hidden = !offline.band || writing(); }
window.addEventListener('ces-offline', paintUpdate);
window.addEventListener('ces-record', () => setTimeout(paintUpdate)); // 내 기록의 쓰는 칸이 남기고 비워졌다
for (const kind of ['input', 'change', 'submit', 'click']) view.addEventListener(kind, () => setTimeout(paintUpdate), true); // 그 화면의 일이 끝난 뒤에 본다. 위로 올라오지 않는 것(명함 링크 붙이기)도 듣는다
// "닫기": 이 판의 띠는 다시 안 뜬다(더 새 판을 받으면 다시 뜬다). 다음 판을 받으면 다시 뜬다.
document.getElementById('update-close').addEventListener('click', closeBand);
document.getElementById('update-go').addEventListener('click', (ev) => { ev.currentTarget.disabled = true; reopen(); });

// 알림을 누르고 들어오면 그 화면으로 간다.
navigator.serviceWorker?.addEventListener('message', (ev) => { if (typeof ev.data?.go === 'string' && ev.data.go.startsWith('#/')) go(ev.data.go); });

window.addEventListener('hashchange', show);
show();
// 이 배포에 지도 묶음이 실려 있으면(공개판에는 없다) 처음부터 지도 탭의 지도가 층 지도다. 묻는 사이에 이미 지도 탭에 와 있으면 그리로 옮긴다.
// 명함만 보러 온 손님(명함이 없는 폰의 #/got)에게는 묻지 않는다: 그 폰에는 아무것도 남기지 않는다. 앱으로 넘어오면 그때 한 번 묻는다.
let askedShip = false;
function askShip() {
  if (askedShip || (route().name === 'got' && !getProfile())) return;
  askedShip = true;
  import('./mappack.js').then((m) => m.noteShipped()).then((on) => { if (on && !getNav() && (location.hash === '#/map' || (landed && location.hash === '#/find'))) replaceTo('#/floormap'); }).catch(() => {});
}
window.addEventListener('hashchange', askShip);
askShip();
