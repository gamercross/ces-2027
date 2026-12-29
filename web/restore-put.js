// 받아 둔 파일을 폰에 적는다(R110). 무엇을 더할지는 web/restore.js가 고르고(폰에 없는 것만), 여기서는 폰의 저장 칸에 적는 일만 한다.
// 사진을 담는 데 몇 초가 걸릴 수 있고, 그 사이 폰에는 새 글이 적힌다. 그래서 적기 바로 전에 폰을 다시 보고 고른다: 그 사이 폰에 적은 것 · 지운 것이 파일보다 먼저다.
// 하루 한 줄은 폰에 없는 날의 줄만 더한다: 폰에 있는 날의 줄은 지우지도 옮기지도 않는다.

import { keepData } from './offline.js';
import { getPeople, setPeople } from './people-store.js';
import { addPhoto, dropPhoto, isBusy, isFull, loadPhoto, photoIds, savePhoto } from './photo-store.js';
import { anyNew, newText, photoBlob, pickNew, readBackup, routeSays } from './restore.js';
import { getDiary, getFuture, getInterests, getLinkedin, getMyStops, getStopsPeople, getStopsSeen, getStopsSkip, getTalks, keepStops, saveAll, setDiary, setFuture, setInterests, setLinkedin, setStops, setStopsPeople, setStopsSeen, setStopsSkip, setTalks, watchWipe, whyNotSaved } from './store.js';

const BACKUP_MAX = 80e6; // 이보다 큰 파일은 읽지 않는다(사진이 든 파일도 보통 수 MB다)

// 받아 둔 파일에서 폰에 없는 것만 더한다. 돌려주는 것: { ok, text }(ok는 폰에 더한 것이 있나, text는 화면에 보일 한 줄).
export async function putBack(file) {
  if (file.size > BACKUP_MAX) return { ok: false, text: '파일이 너무 커서 읽지 않았어요.' };
  const watch = watchWipe();
  try {
    const got = readBackup(await file.text().catch(() => ''));
    if (!got.ok) return { ok: false, text: got.why };
    return await alone(() => putDoc(got.doc, watch.wiped));
  } finally { watch.done(); }
}

// 넣기는 한 번에 하나만 한다. 다른 창이나 앞서 누른 넣기가 끝난 뒤에 폰을 보고 고르므로, 같은 기록이 둘이 되거나 서로의 사진을 빼지 않는다.
// 창 사이의 차례(navigator.locks)가 없는 옛 브라우저에서는 이 창 안에서만 줄을 선다.
// 「이 폰의 내 자료 지우기」는 기다리지 않고 바로 지운다(web/record-mine.js). 넣기가 사진을 담기 앞과 글을 적기 앞에서 「그 사이 지웠나」를 보고 그만둔다: 지운 폰에 파일의 것이 되돌아오지 않는다.
let last = Promise.resolve();
function alone(work) {
  if (navigator.locks) return navigator.locks.request('ces2027-restore', work);
  const now = last.then(work);
  last = now.catch(() => {});
  return now;
}
const WIPED = { ok: false, text: '그 사이 이 폰의 내 자료를 지워서 파일 넣기를 그만뒀어요.' };

const look = () => ({ diary: getDiary(), future: getFuture(), talks: getTalks(), people: getPeople(), interests: getInterests(), linkedin: getLinkedin(),
  stops: getMyStops(), stopsPeople: getStopsPeople(), stopsSeen: getStopsSeen(), stopsSkip: getStopsSkip(), routed: getMyStops().length > 0 || keepStops()?.비움 === true });

// wiped: 그 사이 폰의 자료를 지웠나.
async function putDoc(doc, wiped) {
  if (wiped()) return WIPED;
  const all = pickNew(doc, {});
  if (!anyNew(all)) return { ok: false, text: `파일에 넣을 것이 없어요.${routeSays(all)}` };
  const was = look();
  // 사진은 사진 칸에 있고 기록에 표시도 있을 때만 있는 것으로 친다. 칸에만 있고 표시가 없으면(넣다가 앱이 꺼졌다) 화면에도 받은 파일에도 안 나온다.
  const held = new Set(await photoIds().catch(() => []));
  const first = pickNew(doc, { ...was, photos: was.diary.filter((e) => e.photo && held.has(e.id)).map((e) => e.id) });
  if (!anyNew(first)) return { ok: false, text: first.routeOut ? `새로 넣을 것이 없어요.${routeSays(first)}` : '이 폰에 이미 다 있어요.' };

  // 사진을 먼저 담는다. 못 담은 사진도 크기는 적어 둔다: 목록에 「사진이 빠졌어요」로 보이고, 같은 파일을 다시 넣으면 채워진다.
  const sizeOf = async (blob) => ({ bytes: blob.size, ...await createImageBitmap(blob).then((b) => { const wh = { w: b.width, h: b.height }; b.close?.(); return wh; }).catch(() => ({ w: 0, h: 0 })) });
  const metas = {}, stored = [], linked = [], fresh = new Set(first.diary.map((e) => e.id));
  let stop = null, lost = 0, broken = 0;
  for (const [id, url] of Object.entries(first.photos)) {
    // 폰에 있던 기록의 사진이 칸에 있다: 그 사진을 그대로 두고 표시만 단다.
    const own = !fresh.has(id) && held.has(id) ? await loadPhoto(id).catch(() => null) : null;
    if (own) { metas[id] = await sizeOf(own); linked.push(id); continue; }
    const blob = photoBlob(url);
    if (!blob) { broken += 1; continue; }
    metas[id] = await sizeOf(blob);
    if (stop) { lost += 1; continue; }
    if (wiped()) break;
    // 폰에 있던 기록에는 그 사이 사진이 생겼으면 담지 않는다(폰의 사진을 덮지 않는다).
    try { if (fresh.has(id)) await savePhoto(id, blob); else if (await addPhoto(id, blob) !== undefined) continue; stored.push(id); } catch (e) { lost += 1; if (isFull(e) || isBusy(e)) stop = e; /* 공간이 없거나 사진 칸이 대답하지 않으면 남은 사진은 두고 글을 넣는다 */ }
  }

  if (wiped()) { for (const id of stored) await dropPhoto(id).catch(() => {}); return WIPED; }

  // 글을 한 번에 적는다. 위에서 지웠나를 본 때부터 적을 때까지는 기다리는 곳이 없어 다른 일이 끼어들지 않는다.
  const now = look();
  const x = pickNew(doc, { diary: [...was.diary, ...now.diary], future: { ...was.future, ...now.future }, talks: [...was.talks, ...now.talks], people: [...was.people, ...now.people], interests: [...was.interests, ...now.interests], linkedin: was.linkedin || now.linkedin,
    stops: now.stops, stopsPeople: now.stopsPeople, routed: was.routed || now.routed, stopsSeen: { ...was.stopsSeen, ...now.stopsSeen }, stopsSkip: { ...was.stopsSkip, ...now.stopsSkip } });
  const route = routeSays(x);
  const marked = (e) => (metas[e.id] && !e.photo ? { ...e, photo: metas[e.id] } : e); // 폰에 적힌 사진 표시는 바꾸지 않는다
  const diary = [...now.diary.map(marked), ...x.diary.map(marked)];
  const more = (list, set, have) => !list.length || set([...have, ...list]);
  const ok = saveAll(['diary.v1', 'future.v1', 'talks.v1', 'people.v1', 'interests.v1', 'linkedin.v1', 'stops.v1', 'stopsPeople.v1', 'stopsSeen.v1', 'stopsSkip.v1'], () => (JSON.stringify(diary) === JSON.stringify(now.diary) || setDiary(diary)) && (!Object.keys(x.future).length || setFuture({ ...now.future, ...x.future }))
    && more(x.talks, setTalks, now.talks) && more(x.people, setPeople, now.people) && more(x.interests, setInterests, now.interests) && (!x.linkedin || setLinkedin(x.linkedin))
    && (!x.route?.stops.length || setStops(x.route.stops)) && (!x.route || setStopsPeople(x.route.people))
    && (!Object.keys(x.seen).length || setStopsSeen({ ...now.stopsSeen, ...x.seen })) && (!Object.keys(x.skip).length || setStopsSkip({ ...now.stopsSkip, ...x.skip })));

  // 주인이 없는 사진은 도로 뺀다(글을 못 적었거나, 그 사이 폰에서 지운 기록이다). 넣다 만 것이 남지 않는다.
  const owned = new Set(getDiary().filter((e) => e.photo).map((e) => e.id));
  for (const id of stored) if (!owned.has(id)) await dropPhoto(id).catch(() => {});
  if (wiped()) return WIPED; // 적자마자 지웠다
  const photos = [...stored, ...linked].filter((id) => owned.has(id)).length;
  if (photos || ok) keepData();
  const tail = [lost && (isBusy(stop) ? ` 사진 ${lost}장은 담지 못했어요. 앱의 다른 창을 닫고 같은 파일을 다시 넣어 주세요.` : ` 사진 ${lost}장은 담지 못했어요. 폰의 자리를 비우고 같은 파일을 다시 넣어 주세요.`),
    broken && ` 사진 ${broken}장은 파일에서 읽지 못했어요.`, x.cut && ` 너무 긴 글 ${x.cut}개는 앞부분만 넣었어요.`, route].filter(Boolean).join('');
  if (!ok) return { ok: photos > 0, text: `${whyNotSaved()} 파일의 글은 넣지 않았어요.${photos ? ` 사진 ${photos}장은 담았어요.` : ''}` };
  const added = newText(x, photos);
  return { ok: !!added, text: (added ? `넣었어요: ${added}.${tail}` : tail === route ? `새로 넣을 것이 없어요.${route}` : tail).trim() };
}
