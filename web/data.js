// 자료를 읽는 곳. 한 번 읽은 것은 다시 읽지 않는다. 큰 것(전시사 · 색인 · 코어)은 쓸 때만 읽는다.

const once = new Map();
function cached(key, make) {
  if (!once.has(key)) {
    once.set(key, make().catch((e) => { once.delete(key); throw e; }));
  }
  return once.get(key);
}

async function getJson(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`${path} ${res.status}`);
  return res.json();
}

const SETTINGS_DEFAULT = { companyIntro: 'link-only', companyImage: true, collector: 'file', collectorUrl: '', codysseyIcon: false, privateOn: null, speech: 'on-device', home: 'on', halfDay: true, topicLinks: true };

export const getSettings = () => cached('settings', () => getJson('data/settings.json').catch(() => SETTINGS_DEFAULT));
export const getInfo = () => cached('info', () => getJson('data/info.json'));
// 첫 화면(홈)의 안내 칸들. 파일이 없거나 못 읽으면 칸이 없는 것으로 본다.
export const getHome = () => cached('home', () => getJson('data/home.json').catch(() => ({ cards: [] })));
// 전시사 자료 요약. 받지 못한 날은 null.
export const getMeta = () => cached('meta', () => getJson('data/meta.json').catch(() => null));
export const getPlaces = () => cached('places', () => getJson('data/places.json'));
// 오픈스트리트맵의 건물 · 길 모양(ODbL). 지도 탭을 열 때만 받고, 못 받으면 장소 모양만으로 그린다.
export const getOsm = () => cached('osm', () => getJson('data/osm-map.json').catch(() => null));
export const getExhibitors = () => cached('exhibitors', () => getJson('data/exhibitors.json'));
// 홀 하나의 전시사 줄(지도가 가까이 갈 때 받는다). 없으면 null — 그때는 전체를 쓴다.
const hallDocs = new Map();
export const getHall = (k) => { if (!hallDocs.has(k)) hallDocs.set(k, getJson(`data/halls/${k}.json`).catch(() => null)); return hallDocs.get(k); };
export const getCategories = () => cached('categories', () => getJson('data/categories.json'));
// 정식 배치도에서 옮긴 부스 자리. 없거나 비어 있으면 모든 자리가 짐작이다.
// 사람이 폰에 넣은 정식 배치도(web/floorplan.js)가 있으면 그 부스 자리(plan)가 먼저다.
export const getOfficialSpots = () => cached('officialSpots', async () => {
  const [doc, plan] = await Promise.all([getJson('data/booth-spots.json').catch(() => ({ places: {} })), getPlan()]);
  return plan ? { ...doc, plan } : doc;
});
// 폰에 넣은 정식 배치도. 안 넣었거나 못 읽으면 null(지도는 짐작 자리로 그린다).
// 폰의 저장소가 대답하지 않으면 PLAN_WAIT만 기다리고 배치도 없이 연다(planLate가 참). 지도를 다시 열 때 또 읽는다(views/map.js).
const PLAN_WAIT = 4000;
let late = false;
export const planLate = () => late;
export const getPlan = () => cached('plan', async () => {
  try {
    const { loadPlanDoc, openPlan, parsePlan } = await import('./floorplan.js');
    const none = Symbol('늦음');
    const doc = await Promise.race([loadPlanDoc(), new Promise((done) => { setTimeout(() => done(none), PLAN_WAIT); })]);
    late = doc === none;
    if (late) return null;
    const got = doc ? parsePlan(doc) : null;
    return got?.ok ? openPlan(got.doc) : null;
  } catch { return null; }
});
// 배치도를 넣거나 뺀 뒤: 다음에 읽을 때 폰에서 다시 읽는다.
export const forgetPlan = () => { once.delete('plan'); once.delete('officialSpots'); };
export const getIndoorPaths = () => cached('indoorPaths', () => getJson('data/indoor-paths-guess.json'));
export const getTransit = () => cached('transit', () => getJson('data/transit.json'));

// 찾기: 코어(WASM) + 색인 + 전시사 + 장소 이름.
export const getFinder = () => cached('finder', async () => {
  const { loadCore } = await import('./core.js');
  const [core, index, data, places] = await Promise.all([
    loadCore(fetch('core.wasm')),
    fetch('data/search-index.txt').then((r) => { if (!r.ok) throw new Error('색인'); return r.arrayBuffer(); }),
    getExhibitors(),
    getPlaces(),
  ]);
  core.loadIndex(new Uint8Array(index));
  return { core, data, placeKo: new Map(places.places.map((p) => [p.k, p.ko])) };
});
// 세션 일정(공식 일정에서 받아 둔 것). 쓸 수 없는 꼴이면 읽지 못한 것으로 친다.
export const getSessions = () => cached('sessions', async () => {
  const { clean } = await import('./sessions.js');
  const doc = clean(await getJson('data/sessions.json'));
  if (!doc) throw new Error('data/sessions.json을 쓸 수 없어요');
  return doc;
});
