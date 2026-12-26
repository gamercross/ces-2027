// 지도의 부스 점을 칠하는 법 (reference/미리보기판의 exColor · boothColor에서 옮겼다).
// 처음에는 분야로 칠한다(R86). 한 색 · 한국 회사 · 혁신상으로 바꿔 볼 수 있다.
// 화면과 따로 두어 Node에서도 시험한다.

// 색의 원본은 tokens.css(--map-* · --group-*)다. 여기서는 이름만 붙여 쓴다.
import { T, GROUP_COLORS } from './tokens.js';

export { GROUP_COLORS };
export const PLAIN = T.plain;
const NONE = T.none;
const KOREA = T.korea;
const BEST = T.best;
const HONOREE = T.honoree;

export const MODES = [
  { k: 'group', ko: '분야' },
  { k: 'plain', ko: '한 색' },
  { k: 'korea', ko: '한국' },
  { k: 'award', ko: '혁신상' },
];

// 그 밖: 자료에 갈래가 없거나, 일곱에 들지 않는 갈래뿐인 회사. 짐작해 채우지 않는다.
export const ETC = { k: 'etc', ko: '그 밖' };
// 지도의 색은 넷이다(R86, 12/25). 분야 일곱에 저마다 색을 주면 외울 수가 없어서, 가까운 분야끼리 한 색으로 묶는다. 카드의 글은 묶지 않은 분야 이름 그대로다.
// 차례는 이웃한 색이 밝기로도 크게 갈리게(tokens.css의 차례와 같다).
export const COLOR_SETS = [
  { k: 'move', ko: '모빌리티·로봇', of: ['mob', 'rob'] },
  { k: 'life', ko: '가전·헬스', of: ['hom', 'hea'] },
  { k: 'soft', ko: 'AI·보안·양자', of: ['ai', 'sec', 'qua'] },
];
export const groupColor = (k) => GROUP_COLORS[COLOR_SETS.find((s) => s.of.includes(k))?.k] || GROUP_COLORS.etc;

// 전시사 줄마다 분야 하나의 기호(없으면 'etc'). 묶음(data/categories.json의 boothGroups)의 step이 작은 것이 먼저이고,
// step이 같으면 가장 많이 걸친 것, 그것도 같으면 차례가 앞선 것이다.
export function rowGroups(data, table) {
  const list = table?.boothGroups || [];
  const groupOfCat = (Array.isArray(data.cats) ? data.cats : []).map((c) => list.findIndex((g) => g.cats.includes(c)));
  const step = (i) => list[i].step || 1;
  const out = new Map();
  for (const row of data.ex) {
    const count = list.map(() => 0);
    if (row[4]) for (const c of String(row[4]).split('.')) if (groupOfCat[c] >= 0) count[groupOfCat[c]] += 1;
    let best = -1;
    count.forEach((n, i) => { if (n > 0 && (best < 0 || step(i) < step(best) || (step(i) === step(best) && n > count[best]))) best = i; });
    out.set(row[0], best >= 0 ? list[best].k : ETC.k);
  }
  return out;
}
// 부스 하나의 분야 기호를 돌려주는 함수. 한 부스에 회사가 여럿이면 가장 많은 분야(그 밖은 다른 분야가 하나도 없을 때만).
export function boothGrouper(data, table, rowsAt) {
  const groups = rowGroups(data, table);
  const order = (table?.boothGroups || []).map((g) => g.k);
  return (key) => {
    const count = new Map();
    for (const r of rowsAt(key)) { const g = groups.get(r[0]); if (g && g !== ETC.k) count.set(g, (count.get(g) || 0) + 1); }
    let best = null;
    for (const g of order) if (count.has(g) && (best === null || count.get(g) > count.get(best))) best = g;
    return best || ETC.k;
  };
}
export const groupName = (k, table) => (table?.boothGroups || []).find((g) => g.k === k)?.ko || ETC.ko;

// 부스 하나의 색을 돌려주는 함수를 만든다. rowsAt(key)는 그 부스의 전시사 줄들이다.
export function boothColorer(mode, data, table, rowsAt) {
  if (mode === 'korea') {
    const korea = data.countries.indexOf('South Korea');
    return (key) => (rowsAt(key).some((r) => r[3] === korea) ? KOREA : NONE);
  }
  if (mode === 'award') {
    return (key) => {
      const rows = rowsAt(key);
      if (rows.some((r) => r[5] & 2)) return BEST;
      return rows.some((r) => r[5] & 1) ? HONOREE : NONE;
    };
  }
  if (mode === 'group') {
    const groupOf = boothGrouper(data, table, rowsAt);
    return (key) => groupColor(groupOf(key));
  }
  return () => PLAIN;
}

// 그 칠하기의 범례: [{ color, ko }]
export function legend(mode) {
  if (mode === 'korea') return [{ color: KOREA, ko: '한국 회사' }, { color: NONE, ko: '그 밖' }];
  if (mode === 'award') return [{ color: BEST, ko: '최고 혁신상' }, { color: HONOREE, ko: '혁신상' }, { color: NONE, ko: '없음' }];
  if (mode === 'group') return [...COLOR_SETS, ETC].map((s) => ({ color: GROUP_COLORS[s.k], ko: s.ko }));
  return [];
}
