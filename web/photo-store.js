// 일기 사진 한 장을 폰 안(IndexedDB)에 둔다. 일기 id가 열쇠다. 일기 글(localStorage)과 따로 둬서 글이 사진 때문에 못 남는 일이 없게 한다.
// 사진은 폰 밖으로 가지 않는다 — 일기를 "파일로" 내려받을 때만 그 파일 안에 들어간다(web/diary.js).
import { isBusy, run } from './idb.js';
export { isBusy };

export const savePhoto = (id, blob) => run('photo', 'readwrite', (s) => s.put(blob, id));
export const loadPhoto = (id) => run('photo', 'readonly', (s) => s.get(id));
// 그 기록의 사진이 없을 때만 담는다(있는 사진을 덮지 않는다). 담았으면 undefined, 이미 있었으면 그 열쇠를 준다. 보고 담는 일이 한 묶음이라 그 사이에 다른 창이 끼어들지 못한다.
export const addPhoto = (id, blob) => run('photo', 'readwrite', (s) => { const had = s.getKey(id); had.onsuccess = () => { if (had.result === undefined) try { s.put(blob, id); } catch { s.transaction.abort(); } }; return had; });
export const photoIds = () => run('photo', 'readonly', (s) => s.getAllKeys());
export const dropPhoto = (id) => run('photo', 'readwrite', (s) => s.delete(id));
// "이 폰의 내 자료 지우기"는 데이터베이스('ces2027')째 지우는 dropAllAudio(web/audio-store.js)를 불러, 같은 데이터베이스에 둔 사진도 함께 지워진다.

// 저장 공간이 모자라서 못 담은 것인가(브라우저마다 이름이 다르다).
export const isFull = (e) => e?.name === 'QuotaExceededError' || e?.code === 22 || /quota/i.test(String(e?.message || ''));

// 파일로 내보낼 사진: { 일기 id: 데이터 주소 }. 사진이 없거나 못 꺼내면 그 일기는 뺀다.
export async function photosFor(entries) {
  const out = {};
  for (const e of entries) {
    if (!e.photo) continue;
    try {
      const blob = await loadPhoto(e.id);
      if (blob) out[e.id] = await toDataUrl(blob);
    } catch (e) { if (isBusy(e)) break; /* 칸이 대답하지 않으면 한 장마다 또 기다리지 않는다 · 못 꺼내면 글만 간다 */ }
  }
  return out;
}

function toDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}
