// 내 목록(관심 · 동선)을 나누고 내보낸다. reference/미리보기판의 "목록 코드 · 링크 · 글 · 마크다운 · CSV"에서 옮겼다.
// 화면과 따로 두어 Node에서도 시험한다.
//
// 목록 코드: 회사 id의 뒤 일곱 글자와 날짜를 "abc1234.1,def5678" 꼴로 잇는다 (날짜 미정은 점 없이).
// 링크는 주소 뒤에 "#plan=<코드>"를 붙인 것이다. 받은 사람이 열면 자기 목록에 더할지 묻는다.

const SHORT = 7;
export const shortId = (id) => (id.length > SHORT ? id.slice(-SHORT) : id);
const clampDay = (d) => Math.max(0, Math.min(5, parseInt(d || '0', 10) || 0));

export function planCode(items) {
  return items.map((it) => shortId(it.id) + (it.day ? `.${it.day}` : '')).join(',');
}

export function shareLink(base, items) {
  return `${base.split('#')[0]}#plan=${planCode(items)}`;
}

// 코드나 링크를 읽어 [{ id, day }]로 돌려준다. 받은 자료에 없는 회사와 겹친 것은 뺀다.
// ids는 지금 자료의 회사 id 전부다.
export function readCode(text, ids) {
  let s = String(text || '').trim();
  const m = s.match(/plan=([^&\s]+)/);
  if (m) { try { s = decodeURIComponent(m[1]); } catch { s = m[1]; } }
  const byShort = new Map();
  for (const id of ids) if (!byShort.has(shortId(id))) byShort.set(shortId(id), id);
  const seen = new Set();
  const out = [];
  for (const part of s.split(',')) {
    const [short, day] = part.trim().split('.');
    const id = byShort.get(short);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, day: clampDay(day) });
  }
  return out;
}

// 받은 목록에서 내게 없는 것만 뒤에 더한다. { items, added }
export function mergeItems(mine, incoming) {
  const have = new Set(mine.map((it) => it.id));
  const fresh = incoming.filter((it) => !have.has(it.id));
  return { items: [...mine, ...fresh], added: fresh.length };
}

// 날짜마다 묶어 차례를 붙인다. days는 [{ key, ko, short }] (미정 포함), byId는 id → 전시사 줄.
function grouped(items, days, byId) {
  return days
    .map((d) => ({ d, rows: items.filter((it) => (it.day || 0) === d.key).map((it) => byId.get(it.id)).filter(Boolean) }))
    .filter((g) => g.rows.length);
}
const codesOf = (row) => row[7].map((b) => b.slice(0, b.lastIndexOf('@')));
const placesOf = (row, placeKo) => [...new Set(row[7].map((b) => placeKo.get(b.slice(b.lastIndexOf('@') + 1)) || '장소 모름'))];

// 단톡방에 붙여 넣을 글.
export function planText(items, days, byId, placeKo) {
  let t = '[CES 2027 갈 곳]\n';
  for (const { d, rows } of grouped(items, days, byId)) {
    t += `\n■ ${d.ko}\n`;
    rows.forEach((r, j) => { t += `${j + 1}. ${r[1]} · ${`${placesOf(r, placeKo)[0] || '부스 미정'} ${codesOf(r)[0] || ''}`.trim()}\n`; });
  }
  t += `\n목록 코드: ${planCode(items)}\n(갈 곳 탭의 "목록 고치기 → 받은 목록 넣기"에 이 글을 붙여 넣으면 같은 목록을 더할 수 있다. 부스 자리는 짐작이다.)`;
  return t;
}

// 내 노트에 둘 마크다운.
export function planMd(items, days, byId, placeKo, dataDate, today) {
  let t = `---\n제목: "CES 2027 갈 곳"\n종류: 연수기록\n날짜: ${today}\n출처: CES 2027 준비 지도 (전시사 자료 ${dataDate}에 받음)\n---\n\n# CES 2027 갈 곳\n\n자리와 걷는 차례는 부스 번호로 짐작한 것이다. 공식 배치도로 다시 확인한다.\n`;
  for (const { d, rows } of grouped(items, days, byId)) {
    t += `\n## ${d.ko}\n\n| # | 회사 | 부스 | 장소 |\n|---|---|---|---|\n`;
    rows.forEach((r, j) => { t += `| ${j + 1} | ${r[1].replace(/\|/g, '/')} | ${codesOf(r).join(', ')} | ${placesOf(r, placeKo).join(', ')} |\n`; });
  }
  return t;
}

// 표 프로그램에서 열 CSV (엑셀이 한글을 읽도록 앞에 BOM을 둔다).
export function planCsv(items, days, byId, placeKo, data) {
  const q = (s) => `"${String(s == null ? '' : s).replace(/"/g, '""')}"`;
  let t = '﻿날짜,순서,회사,부스,장소,나라,분야,공식 페이지\n';
  for (const { d, rows } of grouped(items, days, byId)) {
    rows.forEach((r, j) => {
      const cats = r[4] ? r[4].split('.').map((c) => data.catsKo[c] || data.cats[c]).join(' / ') : '';
      t += [d.short, j + 1, r[1], codesOf(r).join(' / '), placesOf(r, placeKo).join(' / '), r[3] >= 0 ? data.countries[r[3]] : '', cats, data.link.replace('{id}', encodeURIComponent(r[0]))].map(q).join(',') + '\n';
    });
  }
  return t;
}

// 관심 회사의 공식 전시사 쪽 링크를 줄마다 글로(R48). 현장에서 공식 앱의 실내 길 안내를 쓰고 싶은 사람이 공식 플래너에 손으로 담을 때 쓴다.
// 우리 앱은 로그인하지 않는다: 이 글은 공식 쪽으로 어디에도 보내지 않고, 복사하거나 파일로 내려받을 뿐이다.
// 한 줄 = "회사 이름 — 주소". 자료에서 빠진 회사는 건너뛴다. items는 관심 목록([{ id }]), byId는 id → 전시사 줄, link는 주소 꼴({id} 자리가 있다).
export function officialLinks(items, byId, link, dataDate) {
  const rows = items.map((it) => byId.get(it.id)).filter(Boolean);
  const lines = rows.map((r) => `${r[1]} — ${link.replace('{id}', encodeURIComponent(r[0]))}`);
  const head = `CES 2027 관심 회사 ${rows.length}곳의 공식 전시사 쪽 링크 (자료 ${dataDate}에 받음)`;
  return { count: rows.length, text: rows.length ? `${head}\n${lines.join('\n')}\n` : '' };
}

// 회사 하나를 글로 건넨다(회사 카드의 "보내기"): 이름 · 부스와 장소(셋까지) · 공식 전시사 쪽 주소 · 비공식 표시.
// 폰의 공유 창이나 복사로만 건넨다. 우리 서버도 공식 쪽도 거치지 않는다. row는 전시사 줄, placeKo는 장소 기호 → 이름.
export function companyText(row, placeKo, link, dataDate) {
  const booths = row[7] || [];
  const where = booths.slice(0, 3).map((b) => `부스 ${b.slice(0, b.lastIndexOf('@'))} · ${placeKo.get(b.slice(b.lastIndexOf('@') + 1)) || '장소 모름'}`);
  if (booths.length > 3) where.push(`그 밖 ${booths.length - 3}곳`);
  return [
    row[1],
    ...(where.length ? where : ['부스 미정']),
    link ? `공식: ${link.replace('{id}', encodeURIComponent(row[0]))}` : '',
    `(CES 2027 준비 지도 · 비공식. 부스는 ${dataDate || '받은 날'}의 공식 목록, 가기 전에 공식 쪽에서 다시 확인)`,
  ].filter(Boolean).join('\n');
}

// 갈 곳을 달력 파일(.ics)로: 날짜가 있는 회사마다 일정 한 건. 이름은 회사 이름, 곳은 부스와 장소, 메모는 공식 주소.
// days: [{ date: '2027-01-06', rows: [{ row, start }] }] — start는 그 날 0시부터의 분(갈 곳 탭의 "몇 시쯤" 어림)이고, 모르면 null(하루 종일 일정).
// 시각은 라스베이거스 시각(1월은 UTC-8)을 UTC로 바꿔 적는다. 폰 달력이 한국에서 열어도 맞는 때로 보인다.
// pace는 한 곳에 쓰는 분, now는 만든 때(Date), placeKo는 장소 기호 → 이름.
const VEGAS_OFFSET_MIN = 8 * 60;
const icsEsc = (s) => String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const utcStamp = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
// 한 줄이 75바이트를 넘으면 접는다(다음 줄은 빈칸 하나로 시작). 한글은 세 바이트라 글자를 쪼개지 않게 센다.
function icsFold(line) {
  const out = [];
  let cur = '', bytes = 0;
  for (const ch of line) {
    const b = new TextEncoder().encode(ch).length;
    if (bytes + b > (out.length ? 74 : 75)) { out.push(cur); cur = ''; bytes = 0; }
    cur += ch; bytes += b;
  }
  out.push(cur);
  return out.join('\r\n ');
}
export function planIcs(days, placeKo, link, pace, now = new Date()) {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ces-2027//갈 곳//KO', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:CES 2027 갈 곳'];
  let count = 0;
  for (const { date, rows } of days) {
    const [y, mo, d] = date.split('-').map(Number);
    for (const { row, start } of rows) {
      const booths = row[7] || [];
      const where = booths.slice(0, 2).map((b) => `${placeKo.get(b.slice(b.lastIndexOf('@') + 1)) || '장소 모름'} 부스 ${b.slice(0, b.lastIndexOf('@'))}`).join(' / ') || '부스 미정';
      lines.push('BEGIN:VEVENT', `UID:${date}-${row[0]}@ces-2027`, `DTSTAMP:${utcStamp(now)}`);
      if (start == null) {
        const next = new Date(Date.UTC(y, mo - 1, d + 1)).toISOString().slice(0, 10).replace(/-/g, '');
        lines.push(`DTSTART;VALUE=DATE:${date.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${next}`);
      } else {
        const from = new Date(Date.UTC(y, mo - 1, d, 0, start + VEGAS_OFFSET_MIN));
        const to = new Date(from.getTime() + pace * 60000);
        lines.push(`DTSTART:${utcStamp(from)}`, `DTEND:${utcStamp(to)}`);
      }
      lines.push(icsFold(`SUMMARY:${icsEsc(row[1])}`), icsFold(`LOCATION:${icsEsc(where)}`),
        icsFold(`DESCRIPTION:${icsEsc(`${link ? `공식: ${link.replace('{id}', encodeURIComponent(row[0]))}\n` : ''}때와 부스 자리는 어림이다. CES 2027 준비 지도(비공식)에서 만듦.`)}`),
        'END:VEVENT');
      count += 1;
    }
  }
  lines.push('END:VCALENDAR');
  return { count, text: `${lines.join('\r\n')}\r\n` };
}
