// 브라우저 시험: 차례의 「건물 이동」 한 줄은 그 사람이 정말 옮겨 가는 자리에만 선다(지도의 차례 · 「일정 · 준비」의 볼 곳).
//   1. 고른 사람: 그 사람이 가는 곳끼리만 견준다.  2. 모두 보기: 같은 사람이 거쳐 온 앞 곳과 견준다.
//   3. 건너뛴 곳(R94)은 빼고 센다: 앞 곳에서 그다음 갈 곳까지가 맞다.
//   4. 다녀온 곳도 센다: 사람마다 갈라진 날 · 뒤의 것을 먼저 다녀온 날에도 두 화면이 같은 말을 한다.
// 동선과 사람은 지어낸 것이다(이 저장소는 공개다).
// 쓰는 법: node scripts/browser-hops.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<폴더>]

import { run } from './lib-browser.mjs';

const PEOPLE = [{ id: 'A', 이름: '연습 가' }, { id: 'B', 이름: '연습 나' }];
const stop = (id, 장소, 누구) => ({ id, 글: `연습 ${id}`, 장소, ...(누구 ? { 누구 } : {}) });
const ROUTE = [{ 날: '2027-01-06', 줄: [stop('s1', 'LVCC_W'), stop('s2', 'LVCC_N', ['A']), stop('s3', 'LVCC_S1', ['B']), stop('s4', 'LVCC_N', ['A']), stop('s5', 'LVCC_W')] }];
// 사람마다 갈라진 날: 연습 나는 s3에서 이미 사우스 1에 있다.
const SPLIT = [{ 날: '2027-01-06', 줄: [stop('s1', 'LVCC_W'), stop('s2', 'LVCC_N', ['A']), stop('s3', 'LVCC_S1', ['B']), stop('s4', 'LVCC_S1', ['B'])] }];
// [이름, 고른 사람, 건너뛴 곳, 다녀온 곳, 지도에서 앞에 「건물 이동」이 서는 줄, 일정 화면에서 서는 줄, 동선(없으면 ROUTE)]
const CASES = [
  ['연습 가를 골랐다', 'A', [], [], 's2 s5', 's2 s5'],
  ['연습 나를 골랐다', 'B', [], [], 's3 s5', 's3 s5'],
  ['모두 본다', '', [], [], 's2 s3 s5', 's2 s3 s5'],
  ['연습 가 · s2를 건너뛰었다', 'A', ['s2'], [], 's4 s5', 's4 s5'],
  ['연습 가 · s1을 다녀왔고 s2를 건너뛰었다', 'A', ['s2'], ['s1'], 's4 s5', 's4 s5'],
  ['연습 가 · s1을 다녀왔다', 'A', [], ['s1'], 's2 s5', 's2 s5'],
  ['모두 본다 · s1과 s2를 다녀왔다', '', [], ['s1', 's2'], 's3 s5', 's2 s3 s5'],
  ['연습 가 · s2와 s4를 건너뛰었다(다시 같은 홀)', 'A', ['s2', 's4'], [], '', ''],
  ['갈라진 날 · 연습 나 · s1과 s3을 다녀왔다', 'B', [], ['s1', 's3'], '', 's3', SPLIT],
  ['갈라진 날 · 모두 본다 · s1과 s3을 다녀왔다', '', [], ['s1', 's3'], 's2', 's2 s3', SPLIT],
  ['뒤의 것을 먼저 · 연습 나 · s3만 다녀왔다', 'B', [], ['s3'], '', 's3', SPLIT],
  ['뒤의 것을 먼저 · 모두 본다 · s3만 다녀왔다', '', [], ['s3'], 's2', 's2 s3', SPLIT],
];

await run({ title: 'hops', timeout: 15000 }, async (t) => {
  const { check } = t;
  const { page, context } = await t.phone({ hasTouch: true });
  await page.goto(t.url);
  // 이동 줄마다 바로 뒤에 선 정류장의 id
  const hops = (box, hop, id) => page.evaluate(([b, h, k]) => [...document.querySelectorAll(`${b} ${h}`)].map((n) => n.nextElementSibling?.dataset[k]).join(' '), [box, hop, id]);
  for (const [name, who, skip, seen, onMap, onTrip, route = ROUTE] of CASES) {
    const flags = (ids) => Object.fromEntries(ids.map((id) => [id, true]));
    await page.evaluate((v) => { for (const [k, x] of Object.entries(v)) localStorage.setItem(`ces2027.${k}.v1`, JSON.stringify(x)); }, { stops: route, stopsPeople: PEOPLE, stopsWho: who, stopsSkip: flags(skip), stopsSeen: flags(seen) });
    await page.goto('about:blank');
    await page.goto(`${t.url}#/map/day/1`);
    await page.locator('.stops-part .stop-row').first().waitFor({ state: 'attached' });
    await page.waitForTimeout(300);
    const m = await hops('.stops-part', '.stop-hop', 'stop');
    await page.goto('about:blank');
    await page.goto(`${t.url}#/trip`);
    await page.locator('.trip-days [data-day="2027-01-06"]').click();
    const r = await hops('.trip-order', '.trip-hop', 'row');
    check(m === onMap, `지도 · ${name}: 「건물 이동」은 ${onMap || '없음'} 앞에 선다 (${m || '없음'})`);
    check(r === onTrip, `일정 · ${name}: 「건물 이동」은 ${onTrip || '없음'} 앞에 선다 (${r || '없음'})`);
    const left = r.split(' ').filter((id) => !seen.includes(id)).join(' ');
    check(m === left, `두 화면 · ${name}: 안 간 곳 앞의 말이 같다 (지도 ${m || '없음'} · 일정 ${left || '없음'})`);
  }
  await context.close();
});
