// 「파일로 받기」로 받아 둔 파일을 폰에 다시 넣는다(R110). 폰을 바꿨거나 폰의 자료가 지워졌을 때 쓴다.
// 폰에 있는 것은 건드리지 않는다: 폰에 없는 것만 더한다(같은 id의 기록 · 대화 · 사람 · 회사, 같은 날의 하루 한 줄은 폰의 것이 남는다).
// 그래서 같은 파일을 두 번 넣어도 둘이 되지 않고, 넣은 뒤에 잃는 것도 없다.
// 기록은 폰에 있는데 사진이 폰에 없으면(전에 자리가 모자라 못 담았다) 그 사진은 넣는다.
// 넣지 않는 것: 동선과 정류장의 다녀온 표시(여기서 받은 파일은 「내 목록 넣기」에도 들어가지 않는다. 처음에 넣은 동선 파일이 따로 있어야 한다), 녹음(파일에 없다).
// 화면과 따로 두어 Node에서도 시험한다. 폰에 적는 일은 부르는 쪽(views/record.js)이 한다.

import { linkedinUrl } from './cardcode.js';
import { FORMAT, VERSION } from './diary.js';
import { cleanPeople } from './people.js';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const PHOTO = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
// 글 한 칸의 끝. 앱의 칸은 2000자까지지만 「칸에 붙이기」로 이어 붙인 글은 더 길 수 있어 넉넉히 둔다(망가진 파일이 폰의 저장 칸을 다 채우지 않게만 막는다). 자르면 센다(cut).
const LONG = 100000;
const idOf = (v) => (typeof v === 'string' && v && v.length <= 64 ? v : '');
const isMap = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

// 파일의 글을 읽는다. { ok: true, doc } 또는 { ok: false, why }.
export function readBackup(raw) {
  let doc;
  try { doc = JSON.parse(raw); } catch { return { ok: false, why: '이 앱에서 받은 파일이 아니에요.' }; }
  if (!isMap(doc) || doc.app !== FORMAT || !Array.isArray(doc.entries)) return { ok: false, why: '이 앱에서 받은 파일이 아니에요.' };
  if (doc.v > VERSION) return { ok: false, why: '더 새 앱에서 받은 파일이에요. 앱을 새 판으로 바꾼 뒤 넣어 주세요.' };
  if (doc.v !== VERSION) return { ok: false, why: '이 앱이 모르는 판의 파일이라 넣지 않았어요.' };
  return { ok: true, doc };
}

// 파일의 기록 하나를 폰에 적는 꼴로. 파일에 없는 것(보냄 표시)은 "아직"으로 둔다. 사진은 따로 담는다(photosIn).
function entryIn(e, text) {
  if (!isMap(e) || !idOf(e.id) || !DAY.test(e.date)) return null;
  const out = { id: e.id, date: e.date, exId: text(e.exhibitorId), company: text(e.company), booth: text(e.booth), saw: text(e.saw), felt: text(e.felt) };
  for (const k of ['learned', 'phrase', 'problem']) if (e[k] && typeof e[k] === 'string') out[k] = text(e[k]);
  return { ...out, for: Array.isArray(e.for) ? e.for.filter((x) => typeof x === 'string').slice(0, 8).map((x) => x.slice(0, 40)) : [], sent: null };
}

// 파일의 대화 하나를 폰에 적는 꼴로(talk.js의 talkOut을 거꾸로).
function talkIn(t, text) {
  if (!isMap(t) || !idOf(t.id) || !DAY.test(t.date)) return null;
  const base = { id: t.id, exId: text(t.exhibitorId), company: text(t.company), booth: text(t.booth), date: t.date, src: text(t.source), app: '' };
  if (t.kind === 'block') {
    const lines = (Array.isArray(t.lines) ? t.lines : []).filter(isMap).map((l) => ({ lang: text(l.lang), text: text(l.text) }));
    return lines.length ? { ...base, kind: 'block', lines, text: lines.map((l) => l.text).join('\n') } : null;
  }
  if (t.kind !== 'pairs') return null;
  const pairs = (Array.isArray(t.pairs) ? t.pairs : []).filter(isMap).map((p) => ({ who: p.who === 'me' ? 'me' : 'them', en: text(p.en), ko: text(p.ko) }));
  return pairs.length ? { ...base, kind: 'pairs', pairs } : null;
}

// 폰에 없는 것만 고른다. phone: { diary, photos, future, talks, people, interests, linkedin } (폰에 지금 있는 것. photos는 사진이 폰에 담겨 있는 기록의 id들).
// 돌려주는 것: 더할 것만 든 { diary, photos, future, talks, people, interests, linkedin, cut }. photos는 { 기록 id: 사진 데이터 주소 }, cut은 너무 길어 자른 글의 수.
export function pickNew(doc, phone) {
  let cut = 0;
  const text = (v, max = LONG) => { if (typeof v !== 'string') return ''; if (v.length > max) cut += 1; return v.slice(0, max); };
  const fresh = (list, have, make) => {
    const seen = new Set((have || []).map((x) => x?.id));
    const out = [];
    for (const x of (Array.isArray(list) ? list : [])) {
      const made = seen.has(x?.id) ? null : make(x, text);
      if (made) { seen.add(made.id); out.push(made); }
    }
    return out;
  };
  const diary = fresh(doc.entries, phone.diary, entryIn);
  // 사진: 새로 넣는 기록의 것과, 폰에 있는 기록 가운데 사진이 폰에 없는 것.
  const want = new Set([...diary, ...(phone.diary || []).filter((e) => !(phone.photos || []).includes(e?.id))].map((e) => e?.id));
  const photos = {};
  for (const e of doc.entries) if (isMap(e) && want.delete(e.id) && typeof e.photo === 'string' && PHOTO.test(e.photo)) photos[e.id] = e.photo;
  const future = Object.fromEntries(Object.entries(isMap(doc.future) ? doc.future : {}).filter(([d, v]) => DAY.test(d) && typeof v === 'string' && v.trim() && !(phone.future || {})[d]).map(([d, v]) => [d, text(v)]));
  const people = fresh(cleanPeople(doc.people), phone.people, (p) => p);
  const interests = fresh(doc.interests, phone.interests, (it) => (isMap(it) && idOf(it.id) ? { id: it.id, day: Number.isInteger(it.day) && it.day >= 0 && it.day <= 5 ? it.day : 0, ...(it.seen === true ? { seen: true } : {}) } : null));
  const linkedin = phone.linkedin ? '' : linkedinUrl(typeof doc.linkedin === 'string' ? doc.linkedin.slice(0, 300) : '') || '';
  return { diary, photos, future, talks: fresh(doc.talks, phone.talks, talkIn), people, interests, linkedin, cut };
}

// 넣을 것이 하나라도 있나.
export const anyNew = (x) => x.diary.length + x.talks.length + x.people.length + x.interests.length + Object.keys(x.future).length + Object.keys(x.photos).length > 0 || !!x.linkedin;

// 넣은 것을 말하는 한 줄. photos는 실제로 담은 장 수.
export function newText(x, photos = Object.keys(x.photos).length) {
  return [x.diary.length && `기록 ${x.diary.length}개`, photos && `사진 ${photos}장`, Object.keys(x.future).length && `하루 한 줄 ${Object.keys(x.future).length}개`, x.talks.length && `대화 ${x.talks.length}개`,
    x.people.length && `만난 사람 ${x.people.length}명`, x.interests.length && `고른 회사 ${x.interests.length}곳`, x.linkedin && '내 링크드인 주소'].filter(Boolean).join(' · ');
}

// 파일에는 있지만 넣지 않는 동선(정류장 · 같이 다니는 사람 · 다녀온 표시 · 건너뛴 표시). phone을 주면 폰에 똑같이 있는 것은 치지 않는다.
const ROUTE = ['stops', 'stopsPeople', 'stopsSeen', 'stopsSkip'];
export const hasRoute = (doc, phone = {}) => ROUTE.some((k) => doc[k] && typeof doc[k] === 'object' && Object.keys(doc[k]).length && JSON.stringify(doc[k]) !== JSON.stringify(phone[k]));

// 사진 데이터 주소를 폰에 담을 꼴(Blob)로. 주소가 망가졌으면 null.
export function photoBlob(url) {
  try {
    const at = url.indexOf(',');
    const bin = atob(url.slice(at + 1));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: url.slice(5, url.indexOf(';')) });
  } catch { return null; }
}
