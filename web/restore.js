// 「파일로 받기」로 받아 둔 파일을 폰에 다시 넣는다(R110). 폰을 바꿨거나 폰의 자료가 지워졌을 때 쓴다.
// 폰에 있는 것은 건드리지 않는다: 폰에 없는 것만 더한다(같은 id의 기록 · 대화 · 사람 · 회사, 같은 날의 하루 한 줄은 폰의 것이 남는다).
// 그래서 같은 파일을 두 번 넣어도 둘이 되지 않고, 넣은 뒤에 잃는 것도 없다.
// 넣지 않는 것: 동선(일정 · 준비 탭에서 파일로 다시 넣는다)과 다녀온 표시, 녹음(파일에 없다).
// 화면과 따로 두어 Node에서도 시험한다. 폰에 적는 일은 부르는 쪽(views/record.js)이 한다.

import { linkedinUrl } from './cardcode.js';
import { FORMAT, VERSION } from './diary.js';
import { cleanPeople } from './people.js';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const PHOTO = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const MANY = 5000; // 한 파일에서 읽는 기록 · 대화의 끝
const text = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
const idOf = (v) => (typeof v === 'string' && v && v.length <= 64 ? v : '');
const isMap = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

// 파일의 글을 읽는다. { ok: true, doc } 또는 { ok: false, why }.
export function readBackup(raw) {
  let doc;
  try { doc = JSON.parse(raw); } catch { return { ok: false, why: '이 앱에서 받은 파일이 아니에요.' }; }
  if (!isMap(doc) || doc.app !== FORMAT || !Array.isArray(doc.entries)) return { ok: false, why: '이 앱에서 받은 파일이 아니에요.' };
  if (doc.v !== VERSION) return { ok: false, why: '더 새 앱에서 받은 파일이에요. 앱을 새 판으로 바꾼 뒤 넣어 주세요.' };
  return { ok: true, doc };
}

// 파일의 기록 하나를 폰에 적는 꼴로. 파일에 없는 것(보냄 표시)은 "아직"으로 둔다. 사진은 따로 담는다(photosIn).
function entryIn(e) {
  if (!isMap(e) || !idOf(e.id) || !DAY.test(e.date)) return null;
  const out = { id: e.id, date: e.date, exId: text(e.exhibitorId, 80), company: text(e.company, 160), booth: text(e.booth, 80), saw: text(e.saw, 2000), felt: text(e.felt, 2000) };
  for (const k of ['learned', 'phrase', 'problem']) if (text(e[k], 2000)) out[k] = text(e[k], 2000);
  return { ...out, for: Array.isArray(e.for) ? e.for.filter((x) => typeof x === 'string').slice(0, 8).map((x) => x.slice(0, 40)) : [], sent: null };
}

// 파일의 대화 하나를 폰에 적는 꼴로(talk.js의 talkOut을 거꾸로).
function talkIn(t) {
  if (!isMap(t) || !idOf(t.id) || !DAY.test(t.date)) return null;
  const base = { id: t.id, exId: text(t.exhibitorId, 80), company: text(t.company, 160), booth: text(t.booth, 80), date: t.date, src: text(t.source, 20), app: '' };
  if (t.kind === 'block') {
    const lines = (Array.isArray(t.lines) ? t.lines : []).filter(isMap).slice(0, 400).map((l) => ({ lang: text(l.lang, 8), text: text(l.text, 2000) }));
    return lines.length ? { ...base, kind: 'block', lines, text: lines.map((l) => l.text).join('\n') } : null;
  }
  if (t.kind !== 'pairs') return null;
  const pairs = (Array.isArray(t.pairs) ? t.pairs : []).filter(isMap).slice(0, 200).map((p) => ({ who: p.who === 'me' ? 'me' : 'them', en: text(p.en, 500), ko: text(p.ko, 500) }));
  return pairs.length ? { ...base, kind: 'pairs', pairs } : null;
}

// 폰에 없는 것만 고른다. phone: { diary, future, talks, people, interests, linkedin } (폰에 지금 있는 것).
// 돌려주는 것: 더할 것만 든 { diary, photos, future, talks, people, interests, linkedin }. photos는 { 기록 id: 사진 데이터 주소 }.
export function pickNew(doc, phone) {
  const fresh = (list, have, make) => {
    const seen = new Set((have || []).map((x) => x?.id));
    const out = [];
    for (const x of (Array.isArray(list) ? list : []).slice(0, MANY)) {
      const made = make(x);
      if (made && !seen.has(made.id)) { seen.add(made.id); out.push(made); }
    }
    return out;
  };
  const diary = fresh(doc.entries, phone.diary, entryIn);
  const added = new Set(diary.map((e) => e.id));
  const photos = Object.fromEntries(doc.entries.filter((e) => isMap(e) && added.has(e.id) && typeof e.photo === 'string' && PHOTO.test(e.photo)).map((e) => [e.id, e.photo]));
  const future = Object.fromEntries(Object.entries(isMap(doc.future) ? doc.future : {}).filter(([d, v]) => DAY.test(d) && typeof v === 'string' && v.trim() && !(phone.future || {})[d]).map(([d, v]) => [d, v.slice(0, 600)]));
  const people = fresh(cleanPeople(doc.people), phone.people, (p) => p);
  const interests = fresh(doc.interests, phone.interests, (it) => (isMap(it) && idOf(it.id) ? { id: it.id, day: Number.isInteger(it.day) && it.day >= 0 && it.day <= 5 ? it.day : 0, ...(it.seen === true ? { seen: true } : {}) } : null));
  const linkedin = phone.linkedin ? '' : linkedinUrl(text(doc.linkedin, 300)) || '';
  return { diary, photos, future, talks: fresh(doc.talks, phone.talks, talkIn), people, interests, linkedin };
}

// 넣을 것이 하나라도 있나.
export const anyNew = (x) => x.diary.length + x.talks.length + x.people.length + x.interests.length + Object.keys(x.future).length > 0 || !!x.linkedin;

// 넣은 것을 말하는 한 줄. photos는 실제로 담은 장 수.
export function newText(x, photos = Object.keys(x.photos).length) {
  return [x.diary.length && `기록 ${x.diary.length}개`, photos && `사진 ${photos}장`, Object.keys(x.future).length && `하루 한 줄 ${Object.keys(x.future).length}개`, x.talks.length && `대화 ${x.talks.length}개`,
    x.people.length && `만난 사람 ${x.people.length}명`, x.interests.length && `고른 회사 ${x.interests.length}곳`, x.linkedin && '내 링크드인 주소'].filter(Boolean).join(' · ');
}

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
