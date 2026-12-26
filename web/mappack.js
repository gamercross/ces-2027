// 폰에 한 번 넣는 지도 묶음: 공식 플로어플랜을 받아 둔 것(바탕 지도 · 층마다의 부스 · 글꼴 · 그림)이 한 파일에 든다.
// 저작권이 있는 자료라 이 저장소와 공개판에는 없다. 사람이 자기 폰에 넣고, 폰의 담음(Cache)에만 남는다. 밖으로 보내지 않는다.
// 넣는 파일은 두 가지다: 묶음을 품은 지도 HTML 파일(그 안의 묶음만 꺼내고, 파일의 코드는 돌리지 않는다) · 묶음만 든 gzip 파일.
// 묶음의 꼴(풀고 나면): [4바이트: 머리의 길이][머리 JSON][조각들]. 머리의 index가 조각의 자리 { 이름: [어디부터, 몇 바이트] }다.
//   머리: { layers, sources, index, geo?, search?, exh?, viewNames?, viewLevel?, pack?: { v, got(받은 날), credit }, rises?: [[탈것, 경도, 위도, 층, 층, 짐작?]] }
// 배포에 묶음이 같이 실려 있으면(map-pack.json이 그 파일을 가리킨다) 파일을 고르지 않고 같은 주소에서 받아 넣는다.
//   공개판에는 싣지 않는다. 저작권 자료를 둘 수 있는 곳(로그인해야 열리는 확인용 주소)에 배포하는 쪽이 두 파일을 dist에 놓고 나서 판 이름을 찍는다(scripts/stamp.mjs).
//   찍을 때 묶음이 있었는지가 HERE에 적힌다. 없던 배포(공개판)에서는 묻지도 않고 폰에 적지도 않는다.
//   map-pack.json: { "v": 1, "file": "map-pack.gz", "bytes": 묶음의 크기, "id": 묶음의 지문 }. file은 같은 폴더의 파일 이름만 된다.
//   id는 그 파일의 sha256(16진 글자)이고 없어도 된다. 있으면 배포의 지도가 바뀌었는지를 지문으로 견준다(없으면 크기로).
// 여기는 넣기 · 읽기 · 빼기만 있고, 그리는 것은 views/floormap.js가 한다.

import { load, save } from './store.js';

export const KIND = 'mapKind.v1'; // 'pack' = 지도는 층 지도 · 'cant' = 이 폰은 층 지도를 그리지 못한다(앱 지도) · 그 밖 = 지도 묶음이 없다(앱 지도)
const ASKED = 'mapShipAsked.v1'; // 실린 묶음이 있는지 물어본 날
const SHIP = './map-pack.json';
const HERE = '__MAP_PACK__'; // 지을 때 scripts/stamp.mjs가 'yes'(이 배포에 묶음이 실려 있다) · 'no'로 채운다

export const KEEP = 'ces2027keep-map-v1';
export const MAX_PACK_BYTES = 150 * 1024 * 1024;
const KEY = './map-pack';
const INFO = './map-pack-info';
const MARK = 'id="payload"';

// 머리 읽기. buf: 풀어 둔 묶음의 앞쪽(ArrayBuffer). 꼴이 다르면 null.
export function readHead(buf) {
  if (!buf || buf.byteLength < 8) return null;
  const n = new DataView(buf).getUint32(0, true);
  if (!n || 4 + n > buf.byteLength) return null;
  let meta;
  try { meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))); } catch { return null; }
  if (!meta || !Array.isArray(meta.layers) || !meta.layers.length || !meta.sources || typeof meta.sources !== 'object' || !meta.index || typeof meta.index !== 'object') return null;
  return { meta, base: 4 + n };
}
export const headLength = (first4) => new DataView(first4).getUint32(0, true);

// 화면에 보일 것: 받은 날 · 출처. 묶음에 적혀 있지 않으면 받은 날은 빈 글이다(화면은 「받은 날 모름」이라고 한다).
export function packInfo(meta) {
  const p = meta?.pack || {};
  return {
    got: typeof p.got === 'string' && /^\d{4}-\d\d-\d\d$/.test(p.got) ? p.got : '',
    credit: typeof p.credit === 'string' ? p.credit.slice(0, 120) : '',
  };
}

// 지도 HTML 파일에서 묶음만 꺼내는 흐름: <script id="payload" …> 다음의 base64 글자를 바이트로 바꾼다. 다른 것은 읽지 않고 버린다.
// 파일이 한 번에 다 오지 않으므로(조각마다) 표시가 조각 사이에 걸려도 찾고, base64는 네 글자씩 끊어 푼다.
export function payloadOf() {
  const dec = new TextDecoder();
  let state = 'seek', tail = '', rest = '';
  const unb64 = (text) => { const bin = atob(text); const out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; };
  return new TransformStream({
    transform(chunk, ctl) {
      if (state === 'done') return;
      let text = dec.decode(chunk, { stream: true });
      if (state === 'seek') {
        text = tail + text;
        const at = text.indexOf(MARK);
        const open = at < 0 ? -1 : text.indexOf('>', at);
        if (open < 0) { tail = at < 0 ? text.slice(-MARK.length) : text.slice(at); return; }
        text = text.slice(open + 1);
        state = 'take';
      }
      const end = text.indexOf('<');
      if (end >= 0) { text = text.slice(0, end); state = 'done'; }
      text = rest + text.replace(/\s+/g, '');
      const cut = state === 'done' ? text.length : text.length - (text.length % 4);
      rest = text.slice(cut);
      if (cut) ctl.enqueue(unb64(text.slice(0, cut)));
    },
    flush(ctl) { if (state === 'seek') ctl.error(new Error('no-pack')); },
  });
}

const cacheOk = () => typeof caches !== 'undefined';
export async function packState() {
  if (!cacheOk()) return null;
  try {
    const hit = await (await caches.open(KEEP)).match(INFO);
    return hit ? await hit.json() : null;
  } catch { return null; }
}

// 파일을 넣는다. { ok: true, info } 또는 { ok: false, error(한 줄) }. 하나라도 꼴이 다르면 받지 않고, 넣어 둔 것은 그대로다.
export async function putPack(file, { ship = 0, id = '' } = {}) {
  const no = (error) => ({ ok: false, error });
  if (!cacheOk() || typeof DecompressionStream === 'undefined') return no('이 폰의 브라우저는 지도 파일을 넣지 못해요.');
  if (!file || !file.size) return no('빈 파일이에요.');
  if (file.size > MAX_PACK_BYTES) return no('지도 파일이 너무 커요.');
  let blob;
  try {
    const head = new Uint8Array(await file.slice(0, 2).arrayBuffer());
    const zipped = head[0] === 0x1f && head[1] === 0x8b ? file.stream() : file.stream().pipeThrough(payloadOf());
    blob = await new Response(zipped.pipeThrough(new DecompressionStream('gzip'))).blob();
  } catch { return no('지도 파일이 아니거나 끝까지 오지 않았어요. 다시 보내서 넣어요.'); }
  if (blob.size < 8 || blob.size > MAX_PACK_BYTES * 2) return no('지도 파일이 아니에요.');
  const n = headLength(await blob.slice(0, 4).arrayBuffer());
  const read = n > 0 && n < blob.size ? readHead(await blob.slice(0, 4 + n).arrayBuffer()) : null;
  if (!read) return no('지도 파일이 아니에요.');
  // bytes는 푼 뒤의 크기다. ship은 이 배포에 실린 파일(풀기 전)의 크기, shipId는 그 파일의 지문: 배포의 지도가 바뀌었는지 볼 때 견준다(sameShip).
  const info = { ...packInfo(read.meta), bytes: blob.size, name: String(file.name || '').slice(0, 80), ...(ship ? { ship } : {}), ...(id ? { shipId: id } : {}) };
  try {
    const cache = await caches.open(KEEP);
    await cache.put(KEY, new Response(blob, { headers: { 'content-type': 'application/octet-stream' } }));
    await cache.put(INFO, new Response(JSON.stringify(info), { headers: { 'content-type': 'application/json' } }));
  } catch { return no('이 폰에 남기지 못했어요. 폰 공간이 모자란지 봐요.'); }
  return { ok: true, info };
}

// 배포에 실린 묶음의 이름표를 읽는다. 꼴이 다르면 null. 다른 폴더나 다른 주소를 가리키는 이름은 받지 않는다.
// id는 실린 파일의 지문(sha256의 16진 글자, 여덟 자부터)이다. 없거나 꼴이 다르면 없는 것으로 친다(크기로 견준다).
export function readShip(o) {
  if (!o || o.v !== 1 || typeof o.file !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,60}$/.test(o.file)) return null;
  const bytes = Number(o.bytes);
  if (!(bytes > 0 && bytes <= MAX_PACK_BYTES)) return null;
  return typeof o.id === 'string' && /^[0-9a-f]{8,64}$/.test(o.id) ? { file: o.file, bytes, id: o.id } : { file: o.file, bytes };
}
// 폰에 받아 둔 지도(kept: packState)가 이 배포에 실린 것(ship)과 같은가. 'same' 같다 · 'differ' 다르다(새로 받는다) · 'adopt' 같다고 보고 지문만 적어 둔다.
// 지문이 양쪽에 있으면 지문으로 견준다: 내용이 바뀌었는데 크기가 우연히 같아도 알아챈다. 이름표에 지문이 없으면 전처럼 크기로 견준다.
// 지문을 적기 전에 받은 폰(kept에 지문이 없다)은 크기가 같으면 같은 것으로 보고 지문만 적는다: 30MB를 다시 받게 하지 않는다.
export function sameShip(kept, ship) {
  if (!kept || !ship) return 'differ';
  if (ship.id && kept.shipId) return ship.id.startsWith(kept.shipId) || kept.shipId.startsWith(ship.id) ? 'same' : 'differ'; // 지문은 앞자리만 적혀 있을 수 있다
  if (ship.bytes !== kept.ship) return 'differ';
  return ship.id ? 'adopt' : 'same';
}
// 받아 둔 지도의 적어 둔 것에 지문을 더한다(지도는 건드리지 않는다).
export async function noteShipId(id) {
  if (!cacheOk() || !id) return false;
  try {
    const cache = await caches.open(KEEP), hit = await cache.match(INFO);
    if (!hit) return false;
    await cache.put(INFO, new Response(JSON.stringify({ ...(await hit.json()), shipId: id }), { headers: { 'content-type': 'application/json' } }));
    return true;
  } catch { return false; }
}
// 이 배포에 묶음이 실려 있는가. { file, bytes } 또는 null(없다 · 인터넷이 없다).
export async function shipped() {
  if (HERE !== 'yes') return null;
  try {
    const res = await fetch(SHIP, { cache: 'no-store' });
    return res.ok ? readShip(await res.json()) : null;
  } catch { return null; }
}
// 받은 파일이 이름표가 말한 그 파일인가. 배포 직후에는 새 이름표에 옛 파일이 섞여 올 수 있다. 맞으면 그 파일의 지문(sha256, 64글자), 아니면 ''.
// 지문이 적혀 있으면 앞자리로 견주고, 없으면 크기로 견준다.
export async function shipSum(blob, ship) {
  if (!ship.id && blob.size !== ship.bytes) return '';
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()));
  const sum = [...hash].map((b) => b.toString(16).padStart(2, '0')).join('');
  return sum.startsWith(ship.id || '') ? sum : '';
}
// 실린 묶음을 받아 넣는다. 이름표의 것과 다른 파일이 오면 넣지 않는다(넣어 둔 것은 그대로다). 다음에 열 때 다시 받는다.
// said(받은 바이트)는 받는 동안 불린다. 돌려주는 것은 putPack과 같다.
export async function takeShipped(ship, said = () => {}) {
  let blob;
  try {
    const res = await fetch(`./${ship.file}`, { cache: 'no-store' });
    if (!res.ok || !res.body) throw new Error('no-pack');
    const parts = [];
    let got = 0;
    for (const reader = res.body.getReader(); ;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      got += value.byteLength;
      if (got > MAX_PACK_BYTES) throw new Error('too-big');
      said(got);
    }
    blob = new Blob(parts);
  } catch { return { ok: false, error: '지도를 받지 못했어요. 인터넷이 될 때 다시 열어요.' }; }
  const sum = await shipSum(blob, ship).catch(() => '');
  if (!sum) return { ok: false, error: '받은 지도가 이 배포의 것이 아니에요. 잠시 뒤에 다시 열어요.' };
  return putPack(blob, { ship: ship.bytes, id: sum });
}
// 앱을 열 때 한 번: 이 배포에 묶음이 실려 있으면 지도 탭의 지도를 층 지도로 둔다(true). 그 배포에서는 지도가 층 지도 하나다.
// 묶음을 실은 배포에서만, 하루에 한 번 묻는다. 인터넷이 없어 못 물은 날은 적지 않는다.
export async function noteShipped() {
  if (HERE !== 'yes') return false;
  if (['pack', 'cant'].includes(load(KIND, ''))) return false;
  const day = new Date().toISOString().slice(0, 10);
  if (load(ASKED, '') === day) return false;
  let res;
  try { res = await fetch(SHIP, { cache: 'no-store' }); } catch { return false; }
  save(ASKED, day);
  const ship = res.ok ? readShip(await res.json().catch(() => null)) : null;
  if (!ship || ['pack', 'cant'].includes(load(KIND, ''))) return false;
  save(KIND, 'pack');
  return true;
}

// 지도 묶음이 폰에 없는데 지금은 받을 수도 없다: 지도를 앱 지도로 되돌린다. 물어본 날도 지워, 다음에 앱을 열 때 인터넷이 되면 다시 묻고 받는다.
export function backToApp() { save(KIND, ''); save(ASKED, ''); }

// 넣어 둔 묶음을 연다. { meta, piece(이름) → ArrayBuffer | null, info } 또는 null(안 넣었거나 읽지 못했다).
export async function openPack() {
  if (!cacheOk()) return null;
  try {
    const hit = await (await caches.open(KEEP)).match(KEY);
    if (!hit) return null;
    const buf = await hit.arrayBuffer();
    const read = readHead(buf);
    if (!read) return null;
    const { meta, base } = read;
    const piece = (k) => { const e = meta.index[k]; return Array.isArray(e) && base + e[0] + e[1] <= buf.byteLength ? buf.slice(base + e[0], base + e[0] + e[1]) : null; };
    return { meta, piece, info: packInfo(meta) };
  } catch { return null; }
}

export async function dropPack() {
  if (!cacheOk()) return false;
  const cache = await caches.open(KEEP);
  await cache.delete(INFO);
  return cache.delete(KEY);
}
