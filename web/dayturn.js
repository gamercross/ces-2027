import { vegasNow } from './alerts.js';

// 날이 바뀐 것을 알아채는 길(앱에 하나). 「오늘」이라는 글과 「오늘」에 적는 칸은 그린 때의 날짜로 서 있어서, 앱을 켠 채 밤을 넘기면 어제 것으로 남는다.
//   화면으로 돌아올 때 · 쪽이 통째로 되살아날 때 · 창이 다시 앞에 올 때 날짜를 다시 본다(잠근 폰의 시계는 멈추거나 늦게 울린다).
//   화면을 켜 둔 채로는 다음 자정에 한 번 울리는 시계 하나가 맡는다(폰의 자정과 라스베이거스의 자정 가운데 먼저 오는 것). 되풀이해 묻지 않는다: 하루에 많아야 두 번이고, 화면이 뒤에 있거나 지켜볼 화면이 없으면 걸지 않는다.
//   화면마다 자리 하나(이름): look은 그 화면의 「날짜를 다시 보고, 바뀌었으면 제 것을 다시 적기」다. 그 화면이 지금 붙어 있지 않으면 false를 돌려준다.
//   같은 화면이 새로 그려지면 그 자리만 갈아 끼운다(듣는 것은 앱에 한 번만 건다). 무엇을 다시 적을지는 화면이 정한다: 여기서는 지도도 쪽도 글도 건드리지 않는다.
const DAY_TURN = { looks: new Map(), timer: 0, on: false };

function armDayTurn() {
  clearTimeout(DAY_TURN.timer);
  const now = new Date();
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime(); // 폰의 시간대로 다음 자정
  const vegas = now.getTime() + 86400000 - vegasNow(now).min * 60000 - (now.getTime() % 60000); // 라스베이거스의 다음 자정
  DAY_TURN.timer = setTimeout(dayTurn, Math.max(1000, Math.min(next, vegas) - now.getTime()) + 500, true);
}

// 시계가 울렸거나(rang) 화면이 돌아왔다. 지켜보는 화면이 붙어 있고 앞에 있을 때만 다음 자정의 시계를 다시 건다.
// 돌아온 것만으로는 걸려 있는 시계를 풀지 않는다(화면이 붙기 전에 불릴 수 있다).
function dayTurn(rang) {
  if (rang === true) DAY_TURN.timer = 0;
  let shown = false;
  for (const look of DAY_TURN.looks.values()) {
    try { if (look()) shown = true; } catch (err) { console.error(err); } // 한 화면이 넘어져도 다른 화면은 날짜를 다시 본다
  }
  if (shown && !document.hidden) armDayTurn();
}

export function watchDayTurn(name, look) {
  DAY_TURN.looks.set(name, look);
  if (!DAY_TURN.on) {
    DAY_TURN.on = true;
    document.addEventListener('visibilitychange', () => { if (!document.hidden) dayTurn(); });
    window.addEventListener('pageshow', dayTurn);
    window.addEventListener('focus', dayTurn);
  }
  armDayTurn(); // 화면은 이 뒤에 붙는다: 처음에는 묻지 않고 건다
}
