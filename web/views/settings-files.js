// 설정의 내보내기 줄: "갈 곳 목록"(문서 · 표 · 달력 파일).
// "시간 · 일정 파일"(불러오기 · 내보내기) 줄은 2026-12-06에 뺐다(항목 137). 파일을 읽고 쓰는 셈(days.js readFile · makeFile)은 그대로 둔다.
// 2026-11-23에 갈 곳 탭의 "마크다운 · CSV"와 시간과 일정의 "파일" 칩에서 옮겼다(파일 꼴을 고르는 일은 설정 한 곳에서).
// 폰 안에서만 만든다. 전시사 자료는 첫 화면에 싣지 않으므로 단추를 누를 때 받는다.

import { el } from '../dom.js';
import { row } from '../rows.js';
import { getExhibitors, getInfo, getMeta, getPlaces } from '../data.js';
import { getEvents, getHours, getInterests, getPace } from '../store.js';
import { placeTable, splitBooth } from '../route.js';
import { hopSlot } from '../nav.js';
import { dayList, eventsOn, hoursFor, timeline } from '../days.js';
import { planCsv, planIcs, planMd } from '../share.js';

const pad = (n) => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = el('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// 줄은 홈 · 설정과 같은 꼴이다(web/rows.js). 그 자리에서 하는 일이라 끝은 글자 단추다.
const line = (label, state, ...buttons) => row(label, state, el('span', { class: 'setrow-btns' }, buttons));

// 갈 곳 목록: 날마다 회사 · 부스 · 장소를 문서(마크다운)나 표(CSV) 파일로.
function planRows() {
  const n = getInterests().length;
  const status = el('p', { class: 'setrow-hint', role: 'status', hidden: true });
  const say = (t) => { status.textContent = t; status.hidden = false; };
  const make = async (kind) => {
    try {
      const [data, places, info, meta] = await Promise.all([getExhibitors(), getPlaces(), getInfo(), getMeta().catch(() => null)]);
      const days = [...dayList(info).filter((d) => !d.pre).map((d) => ({ key: d.key, ko: `${d.ko} ${d.hours}`, short: d.ko.split(' ')[0] })), { key: 0, ko: '날짜 없음', short: '날짜 없음' }];
      const byId = new Map(data.ex.map((r) => [r[0], r]));
      const placeKo = new Map(places.places.map((p) => [p.k, p.ko]));
      const list = getInterests();
      if (kind === 'ics') {
        // 날짜가 있는 회사만 일정이 된다. 때는 갈 곳 탭과 같은 어림(쓸 시간 · 내 일정 · 한 곳에 쓰는 시간 · 캠퍼스 사이 걷는 시간).
        const table = placeTable(places);
        const campusBy = new Map(places.campuses.map((c) => [c.k, c]));
        const campusOf = (id) => { const b = byId.get(id)?.[7]?.[0]; return b ? campusBy.get(table.get(splitBooth(b).place)?.campus) || null : null; };
        const hours = getHours(), events = getEvents(), pace = getPace();
        const icsDays = dayList(info).filter((d) => !d.pre).map((d) => {
          const items = list.filter((it) => (it.day || 0) === d.key && byId.has(it.id));
          const travel = items.map((it, i) => (i ? hopSlot(campusOf(items[i - 1].id), campusOf(it.id)) : 0));
          const when = timeline(items.length, hoursFor(d.date, hours, info), eventsOn(events, d.date), pace, travel);
          return { date: d.date, rows: items.map((it, i) => ({ row: byId.get(it.id), start: when[i] ?? null })) };
        });
        const ics = planIcs(icsDays, placeKo, data.link, pace);
        if (!ics.count) { say('날짜를 정한 회사가 없어요. 갈 곳 탭에서 날짜를 정한 뒤 다시 눌러요.'); return; }
        download(`ces2027-갈곳-${today()}.ics`, ics.text, 'text/calendar;charset=utf-8');
        say(`날짜를 정한 ${ics.count}곳을 달력 파일로 내보냈어요. 파일을 열면 폰 달력에 들어가요.`);
        return;
      }
      if (kind === 'md') download(`ces2027-갈곳-${today()}.md`, planMd(list, days, byId, placeKo, meta?.v || data.v, today()), 'text/markdown;charset=utf-8');
      else download(`ces2027-갈곳-${today()}.csv`, planCsv(list, days, byId, placeKo, data), 'text/csv;charset=utf-8');
      say(`갈 곳 ${list.length}곳을 ${kind === 'md' ? '문서' : '표'} 파일로 내보냈어요.`);
    } catch { say('목록을 만들지 못했어요. 전시사 자료가 폰에 없을 수 있어요.'); }
  };
  return [
    line('갈 곳 목록', n ? `${n}곳` : '관심 회사가 아직 없어요',
      el('button', { class: 'pick', type: 'button', text: '문서로', 'aria-label': '갈 곳 목록을 문서 파일(마크다운)로', disabled: n === 0, onclick: () => make('md') }),
      el('button', { class: 'pick', type: 'button', text: '표로', 'aria-label': '갈 곳 목록을 표 파일(CSV)로', disabled: n === 0, onclick: () => make('csv') }),
      el('button', { class: 'pick', type: 'button', text: '달력으로', 'aria-label': '갈 곳을 달력 파일(ics)로', disabled: n === 0, onclick: () => make('ics') })),
    el('li', { class: 'setrow-more' }, status),
  ];
}

export const fileRows = () => planRows();
