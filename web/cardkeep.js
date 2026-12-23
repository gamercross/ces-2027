// 통째로 받은 명함(#card=…, R75)을 "만난 사람"에 남긴다. 같은 연락처나 같은 명함이면 한 사람으로 합친다. 이 폰에만 남는다.

import { getPeople, setPeople } from './people-store.js';
import { NOTE_MAX, cleanPeople, upsert } from './people.js';
import { encodeCard, personOf } from './cardcode.js';
import { versionFor } from './qr.js';
import { dateOf } from './alerts.js';

export function keepCard(card, code) {
  const list = getPeople();
  // "다른 폰으로 옮기기" 링크처럼 아주 긴 것은 QR에 드는 만큼만 남긴다.
  const got = personOf(card, code.length > 2000 ? encodeCard(card, versionFor).code : code);
  const keys = new Set(got.links.map((l) => l.key));
  const had = list.find((p) => p.links.some((l) => keys.has(l.key)));
  // 전에 내가 적어 둔 이름은 바꾸지 않는다.
  const result = upsert(list, { ...got, nick: had?.nick || got.nick, met: dateOf(new Date()), metAt: Date.now() });
  return { ...result, had: !!had, ok: setPeople(result.list), before: list };
}
// 방금 남긴 것(keepCard가 준 것)을 되돌린다: 새 사람이면 빼고, 있던 사람에게 합쳐졌으면 합치기 전으로. 그 사이에 바뀐 다른 사람은 그대로 둔다.
// 남긴 뒤에 그 사람에게 적은 것이 있으면(다른 창에서 「다음」을 적었다 등) 손대지 않고 null을 준다: 되돌리면 그 글이 같이 사라진다. 만난 때는 명함을 다시 열기만 해도 바뀌니 견주지 않는다.
const wrote = (p) => JSON.stringify({ ...p, met: '', metAt: 0 });
export function undoKeep({ before, list, person }) {
  const mine = cleanPeople(list).find((p) => p.id === person.id), now = getPeople().find((p) => p.id === person.id);
  if (mine && now && wrote(mine) !== wrote(now)) return null;
  const kept = new Set(list.map((p) => p.id));
  const back = before.filter((p) => p.id === person.id || !kept.has(p.id));
  return setPeople(getPeople().flatMap((p) => (p.id === person.id ? back : [p])));
}
// 있던 사람이 이번에 바뀌었나(되돌릴 것이 있나).
export const changedBy = ({ before, list }) => JSON.stringify(before) !== JSON.stringify(list);

// "다음 ____"에 적은 한 줄을 그 사람의 메모 맨 위에 날짜와 함께.
export function addNext(id, text, now = new Date()) {
  const list = getPeople();
  const p = list.find((x) => x.id === id);
  const line = String(text || '').replace(/\s+/g, ' ').trim();
  if (!p || !line) return false;
  const day = dateOf(now).slice(5).replace('-', '/');
  return setPeople(upsert(list, { ...p, note: `${day} 다음: ${line}${p.note ? `\n${p.note}` : ''}`.slice(0, NOTE_MAX) }).list);
}
