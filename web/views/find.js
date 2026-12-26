// 지도 탭의 첫 화면: 내가 고른 회사(★). 현장에서 "다음 회사가 몇 홀 몇 번이지?"를 한눈에 읽게 한다.
// 홀마다 묶고, 묶음 머리에 그 홀까지 가는 구글맵 길 찾기(바깥 길은 구글맵, 홀 안은 우리 지도).
// 줄을 누르면 그 홀 지도에서 부스 자리가 열린다(#/map/at/<id>/<부스>). 고른 것은 폰에만 남는다(store.js의 관심 목록).
// 전시 날에는 맨 위에 「다음 갈 곳」 한 칸이 선다(R104, 셈은 nextup.js). 그 아래는 다른 날과 같다.
// 고른 것이 없으면 찾기 칸 + 전체 목록이 먼저 보인다. ?pick=<id>,<id>로 열면 그 회사들이 ★로 들어간다(app.js가 받아 두고 여기서 넣는다).

import { chevron, el, out } from '../dom.js';
import { getExhibitors, getFinder, getInfo, getMeta, getPlaces } from '../data.js';
import { getInterests, getMyStops, getPrepDone, getPrepExtra, getPrepList, getProfile, getStops, getStopsPeople, getStopsSeen, getStopsSkip, getStopsWho, setInterests, toggleInterest, whyNotSaved } from '../store.js';
import { watchDayTurn } from '../dayturn.js';
import { failed, loading } from '../frame.js';
import { mayBeFair, nextToday, todayIn } from '../nextup.js';
import { boothFor, compareKeys, placeTable, splitBooth, walkKey } from '../route.js';
import { GATES, gateOf, mergePicks, parsePick, routeUrl } from '../picks.js';
import { activePrep, prepCounts } from '../prep.js';
import { offline, reopen, savedState } from '../offline.js';
import { tipBox } from '../tips.js';

const STEP = 40;
// 찾던 글자와 펼친 수는 회사 지도를 보고 "뒤로" 와도 남는다. 폰 저장소에는 두지 않는다.
const state = { q: '', shown: STEP };
const PICK_IN = 'ces2027.pickIn';
// 붙임표가 든 낱말(날짜 · "A-D")은 붙임표 뒤에서 줄이 바뀌지 않게 한 칸으로 묶는다(app.css의 .fc-tie). 글자는 그대로다.
const tie = (s) => s.split(/(\S*-\S*)/).filter(Boolean).map((w) => (w.includes('-') ? el('span', { class: 'fc-tie', text: w }) : w));

// ---- 전시 날의 「다음 갈 곳」 칸(R104)
// 앱이 뒤에 가 있다가 돌아왔나: 켜 둔 채 날이 바뀌었을 때 보던 글을 밀어도 되는지 가른다.
let away = false;
document.addEventListener('visibilitychange', () => { if (document.hidden) away = true; });

async function todayNext(date) {
  if (!mayBeFair(date)) return null;
  const [info, places] = await Promise.all([getInfo(), getPlaces()]);
  const who = getStopsPeople().find((p) => p.id === getStopsWho()) || null;
  const given = { date, info, places, stops: getStops(), seen: getStopsSeen(), skip: getStopsSkip(), who: who?.id || '', interests: getInterests() };
  let next = nextToday(given);
  // 차례가 없거나 다 돈 날에만 고른 회사를 본다: 그때만 전시사 자료를 기다린다.
  if (next?.kind !== 'stop' && given.interests.some((it) => it.day && !it.seen)) {
    const data = await getExhibitors().catch(() => null);
    if (data) next = nextToday({ ...given, rows: new Map(data.ex.map((r) => [r[0], r])) });
  }
  return next && { ...next, who: who?.이름 || '' };
}

function nextBox(n) {
  const done = n.kind === 'done';
  const order = n.kind === 'pick' ? '이 날로 고른 회사' : `${getMyStops().length ? '넣은 차례' : '앱에 든 차례'} ${n.total}곳${done ? '을 다 돌았어요' : ` 가운데 ${n.no}번`}`;
  // 누른 때만 움직인다. 목록이 아직 안 왔으면 그 자리의 「불러오는 중」으로 간다.
  const toList = () => { const h = box.parentElement.querySelector('h1') || box.nextElementSibling; h.tabIndex = -1; h.scrollIntoView({ block: 'start' }); h.focus({ preventScroll: true }); };
  const box = el('section', { class: 'panel nextup', 'data-next': n.id || n.kind, 'aria-labelledby': 'nextup-h' },
    el('h2', { id: 'nextup-h', text: done ? '오늘 갈 곳을 다 돌았어요' : '다음 갈 곳' }),
    el('p', { class: 'note' }, tie(`라스베이거스 ${n.ko.replace(' ', '\u00a0')} · 전시 날에만 맨 위에 보여요`)),
    done ? null : el('div', {},
      el('p', { class: 'big' }, tie([n.when, n.name].filter(Boolean).join(' · '))),
      el('p', { class: 'fc-where' },
        n.code ? el('b', { class: /^\d{3,6}[A-Za-z]?$/.test(n.code) ? 'fc-booth' : 'fc-booth long', text: n.code }) : null,
        el('span', { class: 'fc-hall' }, tie(n.hall)))),
    el('div', { class: 'nextup-go' },
      el('a', { class: 'btn', href: n.href, text: '지도에서 보기' }),
      el('button', { class: 'pick', type: 'button', text: '회사 목록', onclick: toList })),
    el('p', { class: 'note' }, tie([n.who ? `고른 사람: ${n.who}` : '', order].filter(Boolean).join(' · '))));
  return box;
}

export async function render() {
  let picking = false;
  try { picking = sessionStorage.getItem(PICK_IN) != null; } catch { /* 막힌 폰 */ }
  let date = todayIn();
  away = false;
  const list = renderList();
  list.catch(() => {}); // 아래에서 기다릴 때 다시 받는다
  // 링크로 회사를 넣으러 온 때(?pick=)는 넣은 결과와 「되돌리기」가 먼저다.
  let box = picking ? null : await todayNext(date).then((n) => n && nextBox(n), () => null);
  // 다음 갈 곳은 목록(전시사 자료, 크다)을 기다리지 않는다. 금방 오면 같이 보인다.
  const got = box ? await Promise.race([list, new Promise((ok) => { setTimeout(ok, 250, null); })]) : await list;
  let page = got;
  if (box && got?.matches('.fc-page')) got.prepend(box);
  else if (box) {
    const slot = got || loading();
    page = el('div', { class: 'page fc-page' }, box, slot);
    if (!got) list.then((node) => slot.replaceWith(...(node.matches('.fc-page') ? [...node.childNodes] : [node])), () => slot.replaceWith(failed({ retry: () => location.reload() })));
  }
  if (!page.matches('.fc-page')) return page;

  // 켜 둔 채 날이 바뀌면 이 칸만 새 날의 것으로 바꾼다. 다른 화면으로 옮기지 않고, 아래에서 보던 글은 화면에서 그 자리다.
  // 뒤에 두었다가 돌아왔고 맨 위를 보고 있었으면 새 칸이 그대로 보인다.
  watchDayTurn('find', () => {
    if (!page.isConnected) return false;
    const back = away;
    if (!document.hidden) away = false;
    const now = todayIn();
    if (now === date) return true;
    date = now;
    todayNext(now).then((n) => n && nextBox(n), () => null).then((fresh) => {
      if (!page.isConnected || date !== now || (!fresh && !box)) return;
      const below = box ? box.nextElementSibling : page.firstElementChild;
      const hold = window.scrollY > 0 || (!box && !back);
      const focused = !!box?.contains(document.activeElement);
      const top = below.getBoundingClientRect().top, root = document.documentElement;
      root.style.overflowAnchor = 'none'; // 브라우저의 맞춤과 겹쳐 두 번 밀리지 않게
      box?.remove();
      if (fresh) page.prepend(fresh);
      box = fresh;
      if (hold) window.scrollBy(0, below.getBoundingClientRect().top - top);
      if (focused) box?.querySelector('.btn').focus({ preventScroll: true });
      requestAnimationFrame(() => requestAnimationFrame(() => { root.style.overflowAnchor = ''; }));
    });
    return true;
  });
  return page;
}

async function renderList() {
  let data, places;
  try { [data, places] = await Promise.all([getExhibitors(), getPlaces()]); } catch { return failed({ retry: () => location.reload() }); }
  const meta = await getMeta();
  const ex = data.ex;
  const rows = new Map(ex.map((r) => [r[0], r]));
  const placeBy = new Map(places.places.map((p) => [p.k, p]));
  const table = placeTable(places);
  const short = (k) => (placeBy.get(k)?.ko || '장소 모름').replace('LVCC ', '').replace(/ \(.*\)$/, '');
  const boothKey = (b) => { const { code, place } = splitBooth(b); return `${place}|${code}`; };
  const mapHref = (row, b) => `#/map/at/${encodeURIComponent(row[0])}${b ? `/${encodeURIComponent(boothKey(b))}` : ''}`;

  // 한 번에 넣기(?pick=): 받아 둔 것을 여기서 넣는다. 목록에 없는 회사는 넣지 않고 센다.
  const said = el('p', { class: 'fc-said', role: 'status' });
  const before = new Set(getInterests().map((it) => it.id));
  let incoming = null;
  try { incoming = sessionStorage.getItem(PICK_IN); sessionStorage.removeItem(PICK_IN); } catch { /* 막힌 폰 */ }
  if (incoming != null) {
    const r = mergePicks(getInterests(), parsePick(incoming), (id) => rows.has(id));
    const kept = !r.added || setInterests(r.list);
    said.textContent = [kept ? `★ ${r.added}곳을 넣었어요` : `★ ${r.added}곳을 넣지 못했어요. ${whyNotSaved()}`, r.had ? `이미 있던 ${r.had}곳` : '', r.unknown ? `목록에 없는 ${r.unknown}곳은 뺐어요` : ''].filter(Boolean).join(' · ');
  }
  // 링크로 들어온 ★는 바로 남긴다(R79). 이번에 들어온 것만 한 번에 도로 뺀다. 전부터 있던 ★는 그대로다.
  const came = incoming == null ? [] : getInterests().map((it) => it.id).filter((id) => !before.has(id));
  const undo = came.length ? el('button', { class: 'btn ghost', type: 'button', id: 'pick-undo', text: '되돌리기', onclick: () => {
    if (!setInterests(getInterests().filter((it) => !came.includes(it.id)))) { said.textContent = '이 폰에 저장하지 못해 되돌리지 못했어요.'; return; }
    said.textContent = `되돌렸어요. 링크로 들어온 ${came.length}곳을 뺐어요.`;
    undo.remove();
    paintPicks();
    paintList();
  } }) : null;

  const title = el('h1');
  // 담김 한 줄(인터넷 없이 열릴 준비가 됐나, web/offline.js의 savedState). 사실대로만: "다 담았다"는 서비스 워커가 다 담은 것을 확인한 뒤에만.
  // 이미 담아 둔 폰에서는 알아보기 전(몇십 밀리초)에 비워 둔다. 새 판을 받아 두었으면 "새 판이 있다 · 다시 열기"가 여기 남는다(탭 위 띠를 닫아도).
  const saved = el('p', { class: 'note fc-saved', role: 'status' });
  const again = el('button', { class: 'btn ghost fc-reopen', type: 'button', id: 'find-reopen', text: '다시 열기', onclick: (ev) => { ev.currentTarget.disabled = true; reopen(); } });
  let seen = false;
  function paintSaved() {
    if (!saved.isConnected) { if (seen) window.removeEventListener('ces-offline', paintSaved); } else seen = true;
    const st = savedState();
    const waiting = st.kind === 'saving' && !offline.checked && !!navigator.serviceWorker?.controller;
    saved.dataset.saved = offline.update ? 'update' : waiting ? 'checking' : st.kind;
    // 못 담았을 때(못 담았다 · 담지 못하는 브라우저)만 경고 꾸밈. 다시 담기면 빠진다.
    saved.classList.toggle('warn', ['late', 'none'].includes(saved.dataset.saved));
    if (offline.update) saved.replaceChildren('새 판이 있어요 · ', again);
    else saved.textContent = waiting ? '' : st.line;
  }
  paintSaved();
  window.addEventListener('ces-offline', paintSaved);

  // 줄 하나: 왼쪽 큰 칸(이름 · 부스 번호 · 홀, 누르면 지도) + 오른쪽 ★.
  // q: 찾는 말. 부스가 여럿인 회사를 번호로 찾았으면 그 부스가 앞에 선다.
  function line(row, { onToggle, q = '' } = {}) {
    const [id, name] = row;
    const booths = row[7] || [];
    const first = boothFor(row, q);
    const where = first ? splitBooth(first) : null;
    const code = where?.code || '';
    // ★ 단추의 이름은 늘 "<회사> 고르기"이고, 골랐는지는 aria-pressed가 알린다(이름과 눌림을 둘 다 바꾸면 거꾸로 읽힌다).
    const star = el('button', { class: 'fc-star', type: 'button', 'aria-label': `${name} 고르기` });
    const paint = () => {
      const on = getInterests().some((it) => it.id === id);
      star.textContent = on ? '★' : '☆';
      star.setAttribute('aria-pressed', on ? 'true' : 'false');
    };
    paint();
    // 폰에 남기지 못했으면 ★가 안 켜진 까닭을 그 줄 아래에 말한다.
    const fail = el('p', { class: 'fc-mores note warn', role: 'alert', hidden: true });
    star.addEventListener('click', () => {
      const ok = toggleInterest(id) !== null;
      fail.hidden = ok;
      fail.textContent = ok ? '' : whyNotSaved();
      if (ok) { paint(); onToggle?.(); }
    });
    const hallKo = where ? (placeBy.has(where.place) ? short(where.place) : '장소 모름') : '';
    // 읽는 이름은 보이는 글(이름 · 번호 · 홀)에서 저절로 만들어진다(칸마다 블록이라 붙여 읽히지 않는다). aria-label로 덮으면 점검(label-content-name-mismatch)에 걸려서, 하는 일만 안 보이는 글로 뒤에 붙인다.
    const go = el('a', { class: 'fc-go', href: mapHref(row, first) },
      el('span', { class: 'fc-name', text: name }),
      el('span', { class: 'fc-where' },
        code ? el('b', { class: /^\d{3,6}[A-Za-z]?$/.test(code) ? 'fc-booth' : 'fc-booth long', text: code }) : el('b', { class: 'fc-booth long', text: '부스 미정' }),
        hallKo ? el('span', { class: 'fc-hall' }, tie(hallKo)) : null),
      el('span', { class: 'sr-only', text: ', 부스 자리 지도에서 보기' }));
    const others = booths.filter((b) => b !== first);
    const more = others.slice(0, 2).map((b) => { const w = splitBooth(b); return el('a', { class: 'fc-more', href: mapHref(row, b) }, el('span', {}, tie(`또 ${w.code} · ${placeBy.has(w.place) ? short(w.place) : '장소 모름'}`))); });
    // 셋까지만 적는다. 더 있으면 몇 곳인지 말하고, 누르면 모두 적힌 카드로 간다.
    if (others.length > 2) more.push(el('a', { class: 'fc-more', href: mapHref(row, first) }, el('span', { text: `외 ${others.length - 2}곳` }), el('span', { class: 'sr-only', text: `, ${name} 부스 모두 보기` })));
    return el('li', { class: 'fc-item' }, el('div', { class: 'fc-row' }, go, star), fail, more.length ? el('div', { class: 'fc-mores' }, more) : null);
  }

  // 구글맵 길 찾기 단추. 인터넷이 없을 때만 그 아래에 미리 받아 두라는 한 줄(app.css의 [data-offline]).
  const routeBtn = (gateKey, ko) => {
    const url = routeUrl(places, placeBy.get(gateKey));
    if (!url) return null;
    const a = out(url, '구글맵으로 길 찾기', 'fc-route-btn');
    a.setAttribute('aria-label', `${ko}까지 구글맵으로 길 찾기`);
    return el('div', { class: 'fc-route' }, a, el('p', { class: 'fc-offline', text: '구글맵 오프라인 지도를 미리 받아 두세요' }));
  };

  // 고른 회사를 홀 묶음으로. 다섯 큰 홀이 먼저(GATES 차례), 그 밖의 장소는 지도 차례, 장소 모름은 맨 뒤.
  const picksBox = el('div', { class: 'fc-picks' });
  function paintPicks() {
    const mine = getInterests().map((it) => rows.get(it.id)).filter(Boolean);
    title.textContent = mine.length ? `내가 고른 회사 ${mine.length}곳` : '갈 회사 고르기';
    const groups = new Map();
    for (const row of mine) {
      const b = row[7]?.[0];
      const p = b ? splitBooth(b).place : '';
      const g = p ? gateOf(p, placeBy) : null;
      const key = g ? g.k : '?';
      if (!groups.has(key)) groups.set(key, { k: key, ko: g ? g.ko : '장소 모름', rows: [] });
      groups.get(key).rows.push(row);
    }
    const rank = (k) => { const i = GATES.findIndex((g) => g.k === k); return i >= 0 ? i : k === '?' ? 999 : 100 + (table.get(k)?.order ?? 0); };
    const list = [...groups.values()].sort((a, b) => rank(a.k) - rank(b.k));
    for (const g of list) g.rows.sort((a, b) => compareKeys(walkKey(a[7]?.[0], table), walkKey(b[7]?.[0], table)));
    picksBox.replaceChildren(...list.map((g) => el('section', { class: 'panel fc-group', 'aria-label': g.ko },
      el('div', { class: 'fc-group-head' },
        el('h2', {}, g.ko, el('span', { class: 'fc-count', text: ` ${g.rows.length}곳` })),
        g.k === '?' ? el('p', { class: 'note', text: '공식 지도에서 자리를 확인해 주세요.' }) : routeBtn(g.k, g.ko)),
      el('ul', { class: 'fc-list' }, g.rows.map((row) => line(row))))));
    otherRoutes();
  }

  // 다른 홀까지 길: 고른 회사가 없는 큰 홀 다섯. 고른 것이 없을 때는 이것이 길 찾기의 전부다.
  const routesBox = el('section', { class: 'panel fc-routes' });
  function otherRoutes() {
    const used = new Set([...picksBox.querySelectorAll('.fc-group')].map((s) => s.getAttribute('aria-label')));
    const rest = GATES.filter((g) => !used.has(g.ko));
    routesBox.hidden = !rest.length;
    routesBox.replaceChildren(
      el('h2', { text: used.size ? '다른 홀까지 길' : '홀까지 길' }),
      el('div', { class: 'fc-gates', role: 'list' }, rest.map((g) => el('div', { class: 'fc-gate', role: 'listitem' }, el('span', { class: 'fc-gate-name', text: g.ko }), routeBtn(g.k, g.ko)))));
  }

  // 회사 고르기: 찾기 칸 + 목록(이름순, 40곳씩). 한글이면 찾기 코어(별칭 · 분야)를 쓰고, 못 쓰면 이름 · 부스 번호로 찾는다.
  const byName = [...ex].sort((a, b) => a[1].localeCompare(b[1], 'en', { sensitivity: 'base' }));
  const input = el('input', { type: 'search', class: 'fc-input', value: state.q, inputmode: 'search', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'search', placeholder: '회사 이름 · 부스 번호', 'aria-label': '회사 이름이나 부스 번호로 찾기' });
  const found = el('p', { class: 'note', role: 'status' });
  const listBox = el('ul', { class: 'fc-list' });
  const moreBtn = el('button', { class: 'btn ghost fc-more-btn', type: 'button', text: '더 보기' });
  // 찾은 것이 없을 때 할 일 하나: 찾는 말을 지우고 전체 목록으로.
  const clearBtn = el('button', { class: 'btn ghost fc-clear', type: 'button', text: '찾는 말 지우기', hidden: true, onclick: () => { input.value = ''; state.shown = STEP; search(); input.focus(); } });
  let hits = byName;
  let turn = 0;
  const plain = (q) => {
    const t = q.toLowerCase();
    return byName.filter((r) => r[1].toLowerCase().includes(t) || (r[7] || []).some((b) => splitBooth(b).code.toLowerCase().startsWith(t)));
  };
  async function search() {
    const mine = ++turn;
    const q = input.value.trim();
    state.q = q;
    if (!q) hits = byName;
    else if (/[ㄱ-힝]/.test(q)) {
      try { const f = await getFinder(); if (mine !== turn) return; hits = f.core.search(q, 300).map((i) => f.data.ex[i]).filter(Boolean); } catch { hits = plain(q); }
    } else hits = plain(q);
    if (mine !== turn) return;
    paintList();
  }
  function paintList() {
    const show = hits.slice(0, state.shown);
    found.textContent = state.q ? (hits.length ? `${hits.length}곳` : '맞는 회사가 없어요. 영어 이름이나 부스 번호 앞자리로 찾아 보세요.') : `전체 ${ex.length}곳 · 이름순`;
    clearBtn.hidden = !state.q || hits.length > 0;
    listBox.replaceChildren(...show.map((row) => line(row, { onToggle: paintPicks, q: state.q })));
    moreBtn.hidden = hits.length <= show.length;
  }
  input.addEventListener('input', () => { state.shown = STEP; search(); });
  moreBtn.addEventListener('click', () => { state.shown += STEP; paintList(); });
  const chooser = el('section', { class: 'panel fc-choose' },
    el('h2', { class: 'fc-choose-title' }),
    el('label', { class: 'fc-field' }, input),
    found, clearBtn, listBox, moreBtn,
    el('p', { class: 'note' }, tie(`CES 공식 전시사 목록${meta?.v ? ` (${meta.v} 받음)` : ''} · 비공식 앱 · 부스 자리는 짐작`)));

  paintPicks();
  const has = getInterests().some((it) => rows.has(it.id));
  chooser.querySelector('.fc-choose-title').textContent = has ? '회사 더 고르기' : '회사 찾기';
  search();

  const { doc: prepDoc } = activePrep(getPrepList());
  const { left: prepLeft } = prepCounts(prepDoc, getPrepExtra(), getPrepDone());
  const prepLink = el('a', { class: prepLeft === 0 ? 'fc-prep done' : 'fc-prep', href: '#/prep' },
    el('span', { class: 'fc-prep-text', text: prepLeft === 0 ? '다 챙겼어요' : `가기 전 준비 · ${prepLeft}개 남음` }),
    prepLeft === 0 ? el('span', { class: 'sr-only', text: ', 가기 전 준비 쪽 보기' }) : null,
    chevron());

  const head = el('section', { class: 'head' }, prepLink, title, saved, said.textContent ? said : null, undo,
    el('a', { class: 'fc-all-map', href: '#/map', text: '전체 지도 보기' }));
  // 고른 것이 있으면: 고른 회사 → 다른 홀까지 길 → 더 고르기. 없으면: 찾기 → 홀까지 길.
  // 머리 바로 아래: 카카오톡 안의 창이나 브라우저 탭으로 열었을 때만 「Safari로 연다 · 홈 화면에 추가한다」(R72, 닫을 수 있다). 홈 화면 앱 · 컴퓨터에서는 없다.
  return el('div', { class: 'page fc-page' }, head, tipBox(getProfile() ? 'after' : 'before'), ...(has ? [picksBox, routesBox, chooser] : [picksBox, chooser, routesBox]));
}
