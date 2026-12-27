// 내 기록 맨 아래의 두 칸: 만난 사람(보기 · 한 사람 지우기)과 "이 폰의 내 자료 지우기"(두 번 눌러야 지워진다). "파일로 받기"에 더 담을 것도 여기서 모은다.
// 모두 이 폰 안에서만 읽고 지운다. 만난 사람은 이 파일에만 들어가고, 일기 보내기 묶음(diary.js의 bundle)에는 넣지 않는다.

import { dropAllAudio } from './audio-store.js';
import { el, TWICE_MS } from './dom.js';
import { isBusy, run } from './idb.js';
import { getPeople } from './people-store.js';
import { personCard, personRow } from './people-ui.js';
import { createCardShell } from './plancard.js';
import { clearMine, getDiary, getEvents, getFuture, getInterests, getLinkedin, getMyStops, getPrepDone, getPrepExtra, getPrepList, getProfile, getStopsPeople, getStopsSeen, getStopsSkip, getTopics, getWhere, hasTrail, isPutting, load, wroteMark, wroteSince } from './store.js';

const FEW = 3; // 만난 사람은 최근 몇 명만 먼저 보인다
const ASK_MS = 5000; // 한 번 누른 뒤 이만큼 안에 한 번 더 눌러야 지운다

// "파일로 받기"에 더 담는 것: 만난 사람 · 고른 회사(다녀온 표시 seen 포함) · 폰에 넣은 동선 · 동선을 같이 쓰는 사람(동선의 「누구」가 이 id를 가리킨다) · 다녀온 정류장 · 링크드인 탭에 적은 내 주소. 폰에 적힌 꼴 그대로이고, 없는 것은 칸도 없다.
export function extras() {
  const all = { people: getPeople(), interests: getInterests(), stops: getMyStops(), stopsPeople: getStopsPeople(), stopsSeen: getStopsSeen(), stopsSkip: getStopsSkip(), linkedin: getLinkedin() };
  return Object.fromEntries(Object.entries(all).filter(([, v]) => Object.keys(v).length));
}
export function extrasText(x) {
  const mates = x.stopsPeople && `같이 다니는 사람 ${x.stopsPeople.length}명`;
  const visited = (x.interests || []).filter((it) => it.seen).length + Object.keys(x.stopsSeen || {}).length;
  return [x.people && `만난 사람 ${x.people.length}명`, x.interests && `고른 회사 ${x.interests.length}곳`, x.stops ? `동선 ${x.stops.length}일 치${mates ? `(${mates})` : ''}` : mates, visited && `다녀온 표시 ${visited}개`, x.stopsSkip && `건너뛴 표시 ${Object.keys(x.stopsSkip).length}개`, x.linkedin && '내 링크드인 주소'].filter(Boolean).map((s) => ` · ${s}`).join('');
}

// 지우기 전에 무엇이 지워지는지 한 줄. 센 것은 0이면 뺀다.
function wipeLine() {
  const diary = getDiary();
  const n = (count, name, unit) => (count ? `${name} ${count}${unit}` : '');
  return `${[n(diary.length, '기록', '개'), n(diary.filter((e) => e.photo).length, '사진', '장'), n(Object.keys(getFuture()).length, '하루 한 줄', '개'), n(getPeople().length, '만난 사람', '명'), n(getInterests().length, '고른 회사', '곳'),
    getProfile() ? '내 명함' : '', getLinkedin() ? '내 링크드인 주소' : '', '걸은 길과 위치', '넣은 일정 · 배치도', '설정'].filter(Boolean).join(' · ')}을 모두 지워요.`;
}

// 지우면 사라지는데 "파일로 받기"에는 안 드는 것. 이 폰에 있는 것만 말하고, 없으면 빈 줄이다.
// 사진 칸이 대답하지 않아 세지 못한 것은 0개로 치지 않고 「(있으면)」을 붙여 말한다(이음 글자로 붙여 두 줄로 갈리지 않는다).
async function notInFile() {
  const count = (store) => run(store, 'readonly', (s) => s.count()).catch((e) => (isBusy(e) ? null : 0));
  const say = (n, name) => (n === null ? `${name}\u2060(있으면)` : n && name);
  const [audio, plan] = await Promise.all([count('audio'), count('plan')]);
  const names = [getProfile() && '내 명함', getEvents().length && '내 일정', (getPrepList() || getPrepExtra().length || Object.keys(getPrepDone()).length) && '준비 목록', getTopics().length && '주제',
    (getWhere() || hasTrail()) && '걸은 길과 위치', say(plan, '배치도'), say(audio, '녹음'), (load('recordDraft.v1', null) || load('recordEdit.v1', null)) && '쓰던 글', load('recordPhoto.v1', null) && '골라 둔 사진'].filter(Boolean);
  return names.length ? `이것들은 파일에 안 들어가요: ${names.join(' · ')}.` : '';
}

// 화면 전체를 덮는다: 밑의 글 칸 · 단추 · 탭을 누르거나 키보드로 갈 수 없다. 뒤로 가기는 밑의 화면만 바꾸고 덮개는 그대로다.
function coverAll(text) {
  const behind = [...document.body.children].filter((n) => !n.inert && n.tagName !== 'SCRIPT');
  const line = el('p', { role: 'status', text });
  const box = el('div', { class: 'wiping', role: 'dialog', 'aria-modal': 'true', 'aria-label': '이 폰의 내 자료 지우기', tabindex: '-1' }, line);
  behind.forEach((n) => { n.inert = true; });
  document.body.append(box);
  box.focus({ preventScroll: true });
  return { say: (t, id) => { line.textContent = t; line.id = id; }, lift: () => { box.remove(); behind.forEach((n) => { n.inert = false; }); } };
}

// onChange: 사람을 지운 뒤 "파일로 받기" 칸을 다시 그리게 알린다.
export function mineSections({ onChange }) {
  // ---- 만난 사람: 앱에 있던 줄과 카드 그대로(people-ui.js). 여기서는 보기와 지우기만 한다.
  const shell = createCardShell();
  window.addEventListener('hashchange', () => shell.close(), { once: true });
  const head = el('h2');
  const listBox = el('ul', { class: 'stops' });
  const said = el('p', { class: 'note', role: 'status' });
  const more = el('button', { class: 'btn ghost', type: 'button', onclick: () => { all = true; paint(); } });
  let all = false;
  const ctx = { shell, look: true, after: (message) => { said.textContent = message || ''; paint(); onChange?.(); } };
  const what = el('p', { class: 'note', id: 'mine-what' });
  const left = el('p', { class: 'note', id: 'mine-left', hidden: true });
  const paintLeft = () => notInFile().then((text) => { left.textContent = text; left.hidden = !text; });
  function paint() {
    const people = getPeople().sort((a, b) => (b.met || '').localeCompare(a.met || '') || b.metAt - a.metAt);
    head.textContent = people.length ? `만난 사람 ${people.length}명` : '만난 사람';
    listBox.replaceChildren(...(all ? people : people.slice(0, FEW)).map((p) => personRow(p, (q, from) => shell.open(personCard(q, ctx), from))));
    if (!people.length) listBox.replaceChildren(el('li', { class: 'note', text: '명함 QR을 찍어 열면 여기 남아요.' }));
    more.hidden = all || people.length <= FEW;
    more.textContent = `${people.length}명 모두 보기`;
    what.textContent = wipeLine();
    paintLeft();
  }

  // ---- 이 폰의 내 자료 지우기
  const status = el('p', { class: 'note', role: 'status' });
  const wipe = el('button', { class: 'btn ghost warn-btn', type: 'button', id: 'mine-wipe', text: '이 폰의 내 자료 지우기', 'aria-describedby': 'mine-what mine-left' });
  let asked = 0;
  let timer = 0;
  let mark = null; // 처음 눌렀을 때 적혀 있던 것
  const calm = () => { clearTimeout(timer); asked = 0; wipe.textContent = '이 폰의 내 자료 지우기'; };
  // 한 번 쓸까 말까 한 칸이라 접어 둔다. 펴면 무엇이 지워지는지부터 보인다.
  const wipeBox = el('section', { class: 'panel', id: 'mine-box' }, el('details', { class: 'more' }, el('summary', { text: '이 폰의 내 자료' }),
    what,
    el('p', { class: 'note', text: '되돌릴 수 없어요. 먼저 위의 "파일로 받기"를 해 주세요. 앱은 그대로 남아요.' }),
    left,
    el('div', { class: 'actions' }, wipe),
    status));
  wipe.addEventListener('click', async () => {
    if (!asked) {
      asked = Date.now();
      status.textContent = '';
      mark = wroteMark();
      paint(); // 다른 창에서 바뀐 것이 있어도 지금 있는 것을 말한다
      wipe.textContent = '한 번 더 누르면 모두 지워요';
      timer = setTimeout(calm, ASK_MS);
      return;
    }
    if (Date.now() - asked < TWICE_MS) return;
    calm();
    if (wroteSince(mark)) {
      paint();
      status.textContent = '그 사이 새 글이 생겨서 지우지 않았어요. 그래도 지우려면 다시 두 번 눌러 주세요.';
      return;
    }
    // 글은 누른 그때 바로 지운다. 넣던 파일을 기다리지 않는다: 기다리는 동안 쓴 새 글까지 지워진다. 넣기는 지운 것을 보고 그만둔다(web/restore-put.js).
    const putting = isPutting();
    if (clearMine() === null) {
      paint();
      status.textContent = '이 폰의 저장 공간이 막혀 있어 지우지 못했어요.';
      return;
    }
    const page = wipeBox.closest('.page');
    const cover = coverAll('지우는 중이에요. 잠시만 기다려 주세요.');
    page.replaceChildren(); // 이미 지운 줄과 쓰던 칸은 화면에서도 뺀다(남은 칸이 다시 적지 않게)
    // 처음 들어온 것처럼 다시 연다. 덮개는 그때까지 둔다.
    const restart = (over) => {
      over.say(`지웠어요. ${putting ? '넣던 파일도 그만뒀어요. ' : ''}처음부터 시작해요.`, 'mine-gone');
      setTimeout(() => { history.replaceState(null, '', `${location.pathname}${location.search}#/`); location.reload(); }, 900);
    };
    const half = el('section', { class: 'panel', id: 'mine-half' },
      el('h2', { text: '이 폰의 내 자료' }),
      el('p', { role: 'status', text: '글은 이미 지웠어요. 사진 · 녹음 · 배치도는 아직 남아 있어요. 앱의 다른 창을 닫으면 마저 지워지고 처음부터 시작해요. 그래도 이 글이 그대로면 앱을 다시 열어 한 번 더 지워요.' }));
    // 다른 창이 사진 칸을 붙들고 있었으면 그 창이 닫혀 마저 지워진 뒤에 다시 연다(그 사이 다른 화면으로 갔으면 그대로 둔다).
    const photosGone = await dropAllAudio(() => { if (half.isConnected) restart(coverAll('')); });
    if (photosGone) { restart(cover); return; }
    // 글은 지워졌는데 사진 칸이 남았다. 덮개 밑에서 뒤로 갔으면 지금 있는 화면에 말한다.
    (page.isConnected ? page : document.querySelector('#view > .page') || document.querySelector('#view')).replaceChildren(half);
    // 글자 크기와 화면 색의 설정도 지워졌다. 덮개가 있는 동안에는 쓰던 대로 두고(큰 글자로 보던 사람이 읽게) 여기서 맞춘다. 다시 열 때는 저절로 맞는다.
    window.cesTheme?.apply();
    window.cesText?.apply();
    cover.lift();
  });

  paint();
  // 받은 파일을 넣었거나 떠나온 화면의 일이 끝났다(views/record.js): 사람 줄과 지울 것의 수를 다시 적는다. 열어 둔 카드는 그대로다.
  const again = () => { if (wipeBox.isConnected) paint(); else window.removeEventListener('ces-record', again); };
  window.addEventListener('ces-record', again);
  return [
    el('section', { class: 'panel', id: 'mine-people' }, head, listBox, el('div', { class: 'actions' }, more), said, shell.node),
    wipeBox,
  ];
}
