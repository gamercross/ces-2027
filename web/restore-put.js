// 받아 둔 파일을 폰에 적는다(R110). 무엇을 더할지는 web/restore.js가 고르고(폰에 없는 것만), 여기서는 폰의 저장 칸에 적는 일만 한다.
// 하루 한 줄은 폰에 없는 날의 줄만 더한다: 폰에 있는 날의 줄은 지우지도 옮기지도 않는다.

import { keepData } from './offline.js';
import { getPeople, setPeople } from './people-store.js';
import { dropPhoto, isBusy, isFull, savePhoto } from './photo-store.js';
import { anyNew, newText, photoBlob, pickNew, readBackup } from './restore.js';
import { getDiary, getFuture, getInterests, getLinkedin, getTalks, saveAll, setDiary, setFuture, setInterests, setLinkedin, setTalks, whyNotSaved } from './store.js';

// 받아 둔 파일에서 폰에 없는 것만 더한다. 돌려주는 것: { ok, text }(화면에 보일 한 줄).
// 사진을 먼저 담고 글을 한 번에 적는다. 글을 못 적으면 담은 사진을 도로 빼서, 넣다 만 것이 남지 않는다.
const BACKUP_MAX = 80e6; // 이보다 큰 파일은 읽지 않는다(사진이 든 파일도 보통 수 MB다)
export async function putBack(file) {
  if (file.size > BACKUP_MAX) return { ok: false, text: '파일이 너무 커서 읽지 않았어요.' };
  const got = readBackup(await file.text().catch(() => ''));
  if (!got.ok) return { ok: false, text: got.why };
  const x = pickNew(got.doc, { diary: getDiary(), future: getFuture(), talks: getTalks(), people: getPeople(), interests: getInterests(), linkedin: getLinkedin() });
  if (!anyNew(x)) return { ok: false, text: '이 폰에 이미 다 있어요.' };
  const metas = {};
  for (const [id, url] of Object.entries(x.photos)) {
    const blob = photoBlob(url);
    if (!blob) continue;
    try {
      const size = await createImageBitmap(blob).then((b) => { const wh = { w: b.width, h: b.height }; b.close?.(); return wh; }).catch(() => ({ w: 0, h: 0 }));
      await savePhoto(id, blob);
      metas[id] = { bytes: blob.size, ...size };
    } catch (e) { if (isFull(e) || isBusy(e)) break; /* 공간이 없거나 사진 칸이 대답하지 않으면 남은 사진은 두고 글을 넣는다 */ }
  }
  const diary = x.diary.map((e) => (metas[e.id] ? { ...e, photo: metas[e.id] } : e));
  const more = (list, set, now) => !list.length || set([...now(), ...list]);
  const ok = saveAll(['diary.v1', 'future.v1', 'talks.v1', 'people.v1', 'interests.v1', 'linkedin.v1'], () => more(diary, setDiary, getDiary) && (!Object.keys(x.future).length || setFuture({ ...getFuture(), ...x.future }))
    && more(x.talks, setTalks, getTalks) && more(x.people, setPeople, getPeople) && more(x.interests, setInterests, getInterests) && (!x.linkedin || setLinkedin(x.linkedin)));
  if (!ok) {
    for (const id of Object.keys(metas)) await dropPhoto(id).catch(() => {});
    return { ok: false, text: `${whyNotSaved()} 파일의 것은 넣지 않았어요.` };
  }
  keepData();
  const lost = Object.keys(x.photos).length - Object.keys(metas).length;
  return { ok: true, text: `넣었어요: ${newText(x, Object.keys(metas).length)}.${lost ? ` 사진 ${lost}장은 담지 못했어요.` : ''}` };
}
