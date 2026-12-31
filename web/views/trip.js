// 일정과 챙길 것(#/trip, 아래 줄의 「일정·준비」): 지도를 거치지 않고 한 쪽에서 날짜별 일정과 챙길 것을 본다(R87).
//   위 = 일정: 날 칩 하나를 고르면 그 날의 줄이 때 차례로 선다(동선 · 내 일정 · 공식 전시 시간). 동선 줄을 누르면 지도의 그 자리로 간다. 전시 날이면 「지금 · 다음」이 맨 위에 선다.
//   아래 = 챙길 것: 남은 것이 위, 챙긴 것은 접힌다. 목록과 체크는 「가기 전 준비」와 같은 자리(prepList.v1 · prepDone.v1 · prepExtra.v1)에서 읽고 적는다. 따로 쌓지 않는다.
// 목록 고치기 · 파일 넣기 · 말하기 · 참관은 「가기 전 준비」에 그대로 있고, 여기서 한 번에 간다.

import { chevron, el } from '../dom.js';
import { getInfo, getPlaces } from '../data.js';
import { behindText, extrasOn, onlyInOurs } from '../ourroute.js';
import { getEvents, getMyStops, getPrepDone, getPrepExtra, getPrepList, getStops, getStopsPeople, getStopsSeen, getStopsSkip, getStopsWho, setPrepDone } from '../store.js';
import { watchDayTurn } from '../dayturn.js';
import { dayKeyOf } from '../days.js';
import { hopsOf } from '../hops.js';
import { shortName } from '../hallgroups.js';
import { activePrep, dayLabel, MAX_PREP_BYTES, parsePrepList, prepCounts, rowDay, todayKey } from '../prep.js';
import { importSays, savePrepImport } from '../prepsave.js';
import { fairNow } from '../nextup.js';
import { splitBooth } from '../route.js';
import { forWho, whoText } from '../stops.js';
import { firstDay, nowNext, tripDays } from '../timeline.js';
import { prepRow, tie } from './prep-rows.js';

const BLOCKED = '이 폰에 저장하지 못했어요. 사생활 보호 창이면 보통 창으로 다시 열어 주세요.';
const minuteNow = () => fairNow().min;

let fileSaid = ''; // 방금 넣은 파일로 바뀐 것 한 줄. 다시 그린 화면이 한 번 보이고 비운다

export async function render() {
  const [info, places] = await Promise.all([getInfo().catch(() => null), getPlaces().catch(() => null)]);
  const placeKo = new Map([...(places?.places || []), ...(places?.cityPlaces || [])].map((p) => [p.k, p.ko]));
  const { doc } = activePrep(getPrepList());
  const folds = Array.isArray(doc.일정) ? doc.일정 : [];
  const stops = getStops(), seen = getStopsSeen(), skip = getStopsSkip(), extra = getPrepExtra(); // skip: 현장에서 건너뛰기로 한 정류장(R94). 지도에서 정한다
  // 지도에서 고른 한 사람(R92): 「지금 · 다음」도 그 사람과 모두의 줄에서 고른다. 두 화면이 서로 다른 곳을 가리키지 않게. 사람은 지도에서 바꾼다.
  const people = getStopsPeople();
  const chosen = people.find((p) => p.id === getStopsWho()) || null, who = chosen?.id || '';
  const days = tripDays({ info, stops, folds, events: getEvents() });
  const filled = days.some((d) => d.rows.length || d.title);
  let today = todayKey();
  let day = firstDay(days, today);
  let picked = false; // 사람이 날을 골랐나: 골랐으면 자정을 넘겨도 그대로 둔다

  const warnLine = el('p', { class: 'note warn', role: 'alert', hidden: true });

  // ---- 일정
  const whereOf = (s) => {
    if (s.부스) { const b = splitBooth(s.부스); return [`부스 ${b.code}`, placeKo.has(b.place) ? shortName(placeKo.get(b.place)) : ''].filter(Boolean).join(' · '); }
    return s.장소 && placeKo.has(s.장소) ? shortName(placeKo.get(s.장소)) : s.곳 || '';
  };
  // 차례에서 이웃한 두 곳 사이에 건물 · 층이 바뀌면 한 줄로 말한다(web/hops.js).
  const hopRow = (h) => (h ? el('li', { class: 'trip-hop', 'data-hop': h.kind, text: h.text }) : null);
  function rowNode(r, d, mark) {
    const sub = [r.끝 ? `${r.끝}까지` : '', whoText(r, people), whereOf(r), r.탈것].filter(Boolean).join(' · ');
    const tags = [
      mark ? el('span', { class: 'tag trip-mark', text: mark }) : null,
      r.공식 ? el('span', { class: 'tag mint', text: '공식 일정' }) : null,
      r.kind === 'event' ? el('span', { class: 'tag', text: '내 일정' }) : null,
      r.kind === 'stop' && (seen[r.id] || skip[r.id]) ? el('span', { class: 'tag', text: seen[r.id] ? '다녀옴' : '건너뜀' }) : null,
    ].filter(Boolean);
    const inside = [
      el('span', { class: 'prep-ftime', text: r.때 || (d.order?.length && r.no ? String(r.no) : '') }),
      el('span', { class: 'prep-ftext' },
        el('span', { class: 'prep-fmain' }, tie(r.글)),
        sub ? el('span', { class: 'prep-more' }, tie(sub)) : null,
        r.더 ? el('span', { class: 'prep-more' }, tie(r.더)) : null,
        tags.length ? el('span', { class: 'trip-tags' }, tags) : null),
    ];
    const key = r.kind === 'stop' && info ? dayKeyOf(info, d.날) : null;
    const cls = `trip-row${r.공식 ? ' official' : ''}${mark === '지금' ? ' on' : ''}`;
    return el('li', { class: cls, 'data-kind': r.kind, 'data-row': r.id, 'data-mark': mark || null, 'data-other': forWho(r, who) && !(r.kind === 'stop' && skip[r.id] && !seen[r.id]) ? null : '1' }, // 다른 사람만의 줄과 건너뛴 줄은 옅다
      key ? el('a', { class: 'trip-go', href: `#/map/day/${key}/${encodeURIComponent(r.id)}` }, inside, chevron()) : el('div', { class: 'trip-go' }, inside));
  }
  // 「시간 남으면」(R116): 번호 없이 따로 서고, 누르면 지도에서 그 회사의 카드가 열린다.
  const extraRow = (x) => { const b = splitBooth(x.부스); return el('li', { class: 'trip-row', 'data-extra': x.id }, el('a', { class: 'trip-go', href: `#/map/at/${encodeURIComponent(x.id)}/${encodeURIComponent(`${b.place}|${b.code}`)}` },
    el('span', { class: 'prep-ftime' }),
    el('span', { class: 'prep-ftext' }, el('span', { class: 'prep-fmain' }, tie(x.글)), el('span', { class: 'prep-more' }, tie(`${x.옆} · ${whereOf(x)}`))),
    chevron())); };
  const chips = el('div', { class: 'segs prep-tabs trip-days', role: 'group', 'aria-label': '날짜' });
  const dayBox = el('div', { class: 'trip-day' });
  const chipText = (date) => (date === today ? '오늘' : dayLabel(date).split(' ')[0]);
  let said = '';
  const marksNow = (d) => (d && d.날 === today ? nowNext(d.rows.filter((r) => !(r.kind === 'stop' && skip[r.id] && !seen[r.id])), minuteNow(), who) : { now: null, next: null });
  const signature = () => { const d = days.find((x) => x.날 === day), m = marksNow(d); return [today, day, m.now?.id, m.next?.id].join('|'); };
  function paintDay() {
    said = signature();
    const d = days.find((x) => x.날 === day);
    chips.replaceChildren(...days.map((x) => el('button', { class: 'seg', type: 'button', 'data-day': x.날, 'aria-pressed': x.날 === day ? 'true' : 'false', 'aria-label': `${dayLabel(x.날)}${x.날 === today ? ' 오늘' : ''}${x.rows.length + x.order.length ? ` ${x.rows.length + x.order.length}줄` : x.title ? '' : ' 비었어요'}`, text: chipText(x.날), onclick: () => { day = x.날; picked = true; paintDay(); chips.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true }); } })));
    showChip();
    dayBox.dataset.day = day;
    if (!d) { dayBox.replaceChildren(el('p', { class: 'note', text: '일정을 읽지 못했어요.' })); return; }
    const { now, next } = marksNow(d);
    const goal = d.order.find((r) => !seen[r.id] && !skip[r.id] && forWho(r, who)) || null; // 때가 없는 차례(앱에 든 것, R93): 다녀오지 않은 첫 곳이 다음이다
    const key = info ? dayKeyOf(info, d.날) : null;
    const hops = hopsOf(d.order, placeKo, who, Object.fromEntries(Object.keys(skip).filter((id) => !seen[id]).map((id) => [id, true]))); // 건너뛴 곳(R94)은 세지 않는다
    const extras = extrasOn(d.날, stops), missing = getMyStops().length ? onlyInOurs(d.날, stops) : [];
    const route = [...d.rows, ...d.order].filter((r) => r.kind === 'stop');
    // 공식 전시 날짜 줄: 전시 시간은 CES 공식 자료다. 내가 넣은 것과 섞이지 않게 머리에만 적는다.
    const official = d.show ? (d.show.open ? `CES 전시 ${d.show.hours}` : d.show.hours) : '';
    const bit = (word, r) => el('p', { class: 'trip-now-line', 'data-now': word }, el('span', { class: 'tag trip-mark', text: word }), el('span', {}, tie([[r.때, r.글].filter(Boolean).join(' '), whoText(r, people)].filter(Boolean).join(' · '))));
    dayBox.replaceChildren(...[
      el('div', { class: 'trip-head' },
        el('h3', {}, tie([dayLabel(d.날), d.title].filter(Boolean).join(' · '))),
        d.line ? el('p', { class: 'prep-fold-line' }, tie(d.line)) : null,
        official ? el('p', { class: 'trip-official' }, el('span', { class: 'tag mint', text: '공식' }), el('span', {}, tie(official))) : null),
      chosen && route.some((r) => r.누구?.length) ? el('p', { class: 'note trip-who' }, tie(`고른 사람: ${chosen.이름} · ${route.filter((r) => forWho(r, who)).length}곳 (모두 ${route.length}곳)`)) : null,
      missing.length ? el('p', { class: 'note stops-behind' }, behindText(missing), el('a', { href: '#/prep/list', text: '내 목록' }), '에 새 파일을 넣어요.') : null,
      now || next ? el('div', { class: 'trip-now', role: 'status' }, now ? bit('지금', now) : null, next ? bit('다음', next) : null) : null,
      d.rows.length ? el('ol', { class: 'trip-rows' }, d.rows.map((r) => rowNode(r, d, r === now ? '지금' : r === next ? '다음' : ''))) : d.title || d.order.length ? null : el('p', { class: 'note trip-empty', text: '이 날은 넣은 일정이 없어요.' }),
      d.order.length ? el('h4', { class: 'trip-order-h', text: `볼 곳 ${d.order.length}곳 · 차례대로` }) : null,
      d.order.length ? el('ol', { class: 'trip-rows trip-order' }, d.order.flatMap((r, i) => [hopRow(hops[i]), rowNode(r, d, r === goal ? '다음 갈 곳' : '')]).filter(Boolean)) : null,
      extras.length ? el('h4', { class: 'trip-order-h', text: '시간 남으면' }) : null,
      extras.length ? el('ul', { class: 'trip-rows trip-extra' }, extras.map(extraRow)) : null,
      d.notes.length ? el('details', { class: 'more trip-notes' }, el('summary', { text: `적어 둔 일정 ${d.notes.length}줄` }), el('ol', { class: 'trip-rows' }, d.notes.map((r) => rowNode(r, d, '')))) : null,
      d.stops && key ? el('a', { class: 'prep-picks trip-map', href: `#/map/day/${key}` }, el('span', { text: '이 날 동선을 지도에서 보기' }), chevron()) : null,
    ].filter(Boolean));
  }
  // 고른 칩이 칩 줄 안에서 보이게 옆으로만 민다(쪽은 밀지 않는다).
  function showChip() {
    const on = chips.querySelector('[aria-pressed="true"]');
    if (on && chips.scrollWidth > chips.clientWidth) chips.scrollLeft = Math.max(0, on.offsetLeft - (chips.clientWidth - on.offsetWidth) / 2);
  }
  // 일정 파일 넣기: 여기서 바로 파일을 고른다(가기 전 준비까지 가지 않는다). 넣으면 이 화면을 다시 그린다. 파일은 폰 안에서만 읽는다.
  // 넣은 뒤 다시 그린 화면은 맨 위에서 시작한다: 무엇이 바뀌었는지 제목 아래에 한 번 말한다.
  const saidLine = el('p', { class: 'note trip-said', role: 'status', hidden: !fileSaid, text: fileSaid });
  fileSaid = '';
  const fileError = el('p', { class: 'field-error', role: 'alert', hidden: true });
  const fileInput = el('input', { type: 'file', accept: '.json,application/json', class: 'file-hidden', tabindex: '-1', 'aria-label': '일정 JSON 파일 고르기' });
  const fileBtn = el('button', { class: filled ? 'btn ghost trip-file' : 'btn trip-file', type: 'button', text: filled ? '일정 파일 다시 넣기' : '일정 파일 넣기', onclick: () => fileInput.click() });
  const fileFail = (msg) => { fileError.textContent = msg; fileError.hidden = false; };
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) return;
    if (file.size > MAX_PREP_BYTES) { fileFail('파일 크기가 100KB를 넘어요. 100KB 안으로 줄여 넣어요.'); return; }
    let raw = '';
    try { raw = await file.text(); } catch { fileFail('파일을 읽지 못했어요. 다시 골라 봐요.'); return; }
    const res = parsePrepList(raw, file.size);
    if (!res.ok) { fileFail(res.error); return; }
    if (!savePrepImport(res)) { fileFail(BLOCKED); return; }
    fileSaid = importSays(res);
    window.dispatchEvent(new Event('hashchange'));
  });
  const loose = folds.filter((f) => !f.날).flatMap((f) => (f.줄?.length ? f.줄 : [{ 글: f.한줄 || f.제목 }]).map((r, i) => ({ ...r, kind: 'note', id: `${f.id}-${i}` })));
  const schedule = el('section', { class: 'panel prep-sheet', 'aria-labelledby': 'trip-sched-h' },
    el('h2', { id: 'trip-sched-h', text: '일정' }),
    chips,
    dayBox,
    loose.length ? el('details', { class: 'more trip-notes' }, el('summary', { text: `날짜를 적지 않은 일정 ${loose.length}줄` }), el('ol', { class: 'trip-rows' }, loose.map((r) => rowNode(r, {}, '')))) : null,
    el('div', { class: 'prep-hint trip-import' },
      filled ? null : el('p', { class: 'note', text: '내 일정과 동선은 파일로 한 번 넣으면 여기에 날짜별로 보여요. 이 폰에만 남아요.' }),
      fileBtn, fileInput, fileError));

  // ---- 챙길 것
  const expanded = new Set();
  let openDone = false; // 「챙긴 것」을 펴 두었나
  const jumpText = el('span', {});
  const packBox = el('div', { class: 'prep-groups' });
  const groups = () => [...doc.묶음.map((g) => ({ id: g.id, ko: g.제목, rows: g.줄 })), { id: 'extra', ko: '내가 더한 것', rows: extra.filter((r) => r?.id && r?.글) }];
  function check(id, on) {
    const next = { ...getPrepDone() };
    if (on) next[id] = true; else delete next[id];
    const ok = setPrepDone(next);
    warnLine.hidden = ok;
    warnLine.textContent = ok ? '' : BLOCKED;
    // 체크한 줄은 바로 「챙긴 것」으로 내려간다. 초점은 그 자리에 온 다음 줄로 옮긴다(자판 · 화면 읽기 도구가 길을 잃지 않게).
    const list = [...packBox.querySelectorAll('.prep-cb')];
    const at = list.findIndex((n) => n === document.activeElement);
    paintPack();
    if (at >= 0) { const after = [...packBox.querySelectorAll('.prep-cb')].filter((n) => n.getClientRects().length); after[Math.min(at, after.length - 1)]?.focus({ preventScroll: true }); }
  }
  function paintPack() {
    const done = getPrepDone();
    const { left } = prepCounts(doc, extra, done);
    const text = left ? `챙길 것 ${left}개 남음` : '다 챙겼어요';
    jumpText.textContent = text;
    countLine.textContent = left ? `${left}개 남음` : '다 챙겼어요';
    const row = (item) => { const on = !!done[item.id], d = rowDay(item); return prepRow(item, { checked: on, late: !on && !!d && d < today, expanded, brief: true, onCheck: (v) => check(item.id, v) }); };
    const open = groups().map((g) => ({ ...g, rows: g.rows.filter((r) => !done[r.id]) })).filter((g) => g.rows.length);
    const kept = groups().flatMap((g) => g.rows.filter((r) => done[r.id]));
    const fold = kept.length ? el('details', { class: 'more trip-done' }, el('summary', { text: `챙긴 것 ${kept.length}개` }), el('ul', { class: 'prep-list' }, kept.map(row))) : null;
    if (fold) { fold.open = openDone; fold.addEventListener('toggle', () => { openDone = fold.open; }); }
    packBox.replaceChildren(...[
      ...open.map((g) => el('section', { class: 'prep-group', 'aria-labelledby': `trip-g-${g.id}` }, el('h3', { id: `trip-g-${g.id}` }, tie(g.ko)), el('ul', { class: 'prep-list' }, g.rows.map(row)))),
      fold,
    ].filter(Boolean));
  }
  const countLine = el('p', { class: 'prep-count', role: 'status', 'aria-live': 'polite' });
  const pack = el('section', { class: 'panel prep-sheet trip-pack', 'aria-labelledby': 'trip-pack-h' },
    el('div', { class: 'prep-list-head' }, el('h2', { id: 'trip-pack-h', tabindex: '-1', text: '챙길 것' }), countLine),
    packBox,
    el('a', { class: 'prep-picks trip-edit', href: '#/prep/list' }, el('span', { text: '설명 보기 · 목록 고치기' }), chevron()));

  // 맨 위 한 줄: 남은 수를 바로 보고, 누르면 챙길 것으로 내려간다(누른 때만 움직인다).
  const jump = el('button', { class: 'panel prep-next-day trip-jump', type: 'button', onclick: () => { const h = pack.querySelector('h2'); pack.scrollIntoView({ block: 'start' }); h.focus({ preventScroll: true }); } }, el('span', { class: 'prep-next-what' }, jumpText), chevron());

  paintDay();
  paintPack();

  const page = el('div', { class: 'page prep-page trip-page' },
    el('section', { class: 'head' }, el('h1', { text: '일정과 챙길 것' }), saidLine, warnLine),
    jump, schedule, pack,
    el('a', { class: 'panel prep-next-day', href: '#/prep' }, el('span', { class: 'prep-next-what', text: '가기 전 준비 모두 보기' }), chevron()));
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(showChip);

  // 켜 둔 채로 때가 되거나(지금 · 다음) 날이 바뀌면 일정만 다시 적는다. 쪽 자리는 그대로다.
  const look = () => {
    if (!page.isConnected) return false;
    const t = todayKey();
    if (t !== today) { today = t; if (!picked) day = firstDay(days, today); }
    if (signature() !== said) { const y = window.scrollY; paintDay(); if (window.scrollY !== y) window.scrollTo(0, y); }
    return true;
  };
  watchDayTurn('trip', look);
  let shown = false;
  const tick = setInterval(() => { if (page.isConnected) { shown = true; if (!document.hidden) look(); } else if (shown) clearInterval(tick); }, 20000);
  return page;
}
