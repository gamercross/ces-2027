// 폰 안 IndexedDB 한 곳('ces2027'): 녹음(audio) · 일기 사진(photo, 열쇠는 일기 id) · 폰에 넣은 정식 배치도(plan, 열쇠는 now 하나)를 둔다. 폰 밖으로 보내지 않는다.
// 판 번호를 올리고 빠진 칸만 만든다(옛 판의 녹음은 그대로 둔다).

export const STORES = ['audio', 'photo', 'plan'];

// 앱의 다른 창이 자료 칸을 붙든 채 지우기를 기다리면, 여는 일도 끝없이 줄을 서고 브라우저는 아무 말이 없다.
// OPEN_WAIT까지 기다린 뒤 BusyError로 알린다. 늦게 열리면 바로 닫는다: 못 담았다고 말한 뒤에 몰래 담기지 않게.
// 한 번에 6초를 재지 않고 짧게 나누어 센다: 화면이나 폰이 통째로 멈췄다 풀리면 그동안은 한 번으로만 쳐서, 멀쩡한 칸을 "대답하지 않는다"고 하지 않는다.
const OPEN_WAIT = 6000, STEP = 500;
export const isBusy = (e) => e?.name === 'BusyError';

export function open() {
  return new Promise((resolve, reject) => {
    let late = false, left = OPEN_WAIT / STEP;
    const timer = setInterval(() => { if (--left > 0) return; clearInterval(timer); late = true; reject(Object.assign(new Error('자료 칸이 대답하지 않아요'), { name: 'BusyError' })); }, STEP);
    const req = indexedDB.open('ces2027', 3);
    req.onupgradeneeded = () => { for (const name of STORES) if (!req.result.objectStoreNames.contains(name)) req.result.createObjectStore(name); };
    req.onsuccess = () => { clearInterval(timer); if (late) req.result.close(); else resolve(req.result); };
    req.onerror = () => { clearInterval(timer); reject(req.error); };
  });
}

export async function run(store, mode, work) {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(store, mode);
      const req = work(tx.objectStore(store));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
