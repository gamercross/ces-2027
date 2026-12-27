// 녹음한 소리를 폰 안(IndexedDB)에 둔다. 일기 id가 열쇠다. 폰 밖으로 보내지 않는다.
import { run } from './idb.js';

export const saveAudio = (id, blob) => run('audio', 'readwrite', (s) => s.put(blob, id));
export const loadAudio = (id) => run('audio', 'readonly', (s) => s.get(id));
export const dropAudio = (id) => run('audio', 'readwrite', (s) => s.delete(id));
// 녹음 전부(이 폰의 내 자료 지우기). 데이터베이스째 지운다 — 같은 데이터베이스('ces2027')에 둔 일기 사진(photo 칸)도 같이 지워진다. 없으면 그냥 끝난다.
// 다 지웠으면 true. 다른 창이 붙들고 있거나(3초 기다린다) 저장소가 아무 대답이 없거나(10초) 오류가 나면 false. 붙들고 있던 창이 나중에 닫히면 그때 마저 지워지고 late를 부른다.
export const dropAllAudio = (late) => new Promise((resolve) => {
  try {
    let over = false;
    const give = () => { over = true; resolve(false); };
    const timer = setTimeout(give, 10000);
    const req = indexedDB.deleteDatabase('ces2027');
    req.onsuccess = () => { clearTimeout(timer); if (over) late?.(); else resolve(true); };
    req.onerror = () => { clearTimeout(timer); resolve(false); };
    req.onblocked = () => setTimeout(give, 3000);
  } catch { resolve(true); /* 사진 칸이 아예 없는 브라우저 */ }
});
