// 걷기 · 타기 가르기(web/motion.js)를 지어낸 길로 잰다(R83). 실제 위치가 아니라 셈으로 만든 길이다: 정해진 씨앗의 흔들림을 얹는다.
// 걷기를 타기로, 타기를 걷기로 잘못 가른 수를 센다. 길마다 200번, 위치를 1 · 3 · 5초마다 받는 세 경우.
// 쓰는 법: node scripts/measure-motion.mjs [--md]   (--md면 표를 마크다운으로)
import { pathToFileURL } from 'node:url';
import { createTracker } from '../web/motion.js';

const SEED = 20261220;
let seed = SEED;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(2 * Math.PI * rnd());

// 1초씩 걸어 길을 만들고 every초마다 위치 하나를 낸다. 위치는 정확도(acc)의 절반쯤 흔들린다.
function track({ secs, every, acc, speedAt }) {
  const fixes = [];
  let at = [0, 0], dir = rnd() * Math.PI * 2;
  for (let t = 0; t <= secs; t += 1) {
    const s = speedAt(t);
    if (t % 60 === 0) dir += (rnd() - 0.5) * 1.2;
    at = [at[0] + Math.cos(dir) * s, at[1] + Math.sin(dir) * s];
    if (t % every === 0) { const a = acc(); fixes.push({ x: at[0] + gauss() * a * 0.5, z: at[1] + gauss() * a * 0.5, acc: a, t: t * 1000 }); }
  }
  return fixes;
}

// 길의 꼴: 이름 · 참(걷기인가 타기인가) · 잘못 가른 것으로 세는 판정 · 길 만들기.
export const CASES = [
  { name: '걷기 (초속 0.9 ~ 1.8m, 가끔 25초 섬)', truth: 'walk', wrong: 'ride', make: (every) => { const v = 0.9 + rnd() * 0.9; const stop = 40 + Math.floor(rnd() * 100); return track({ secs: 300, every, acc: () => 5 + rnd() * 15, speedAt: (t) => (t > stop && t < stop + 25 ? 0 : v + (rnd() - 0.5) * 0.4) }); } },
  { name: '빠른 걸음 · 뜀 (초속 2.0 ~ 2.6m)', truth: 'walk', wrong: 'ride', make: (every) => { const v = 2.0 + rnd() * 0.6; return track({ secs: 300, every, acc: () => 5 + rnd() * 15, speedAt: () => v }); } },
  { name: '버스 (가다 서다, 초속 6 ~ 12m, 정류장 30초)', truth: 'ride', wrong: 'walk', make: (every) => { const top = 6 + rnd() * 6; return track({ secs: 420, every, acc: () => 5 + rnd() * 20, speedAt: (t) => { const p = t % 120; return p < 30 ? 0 : p < 45 ? top * (p - 30) / 15 : p < 105 ? top : top * (120 - p) / 15; } }); } },
  { name: '모노레일 (초속 10 ~ 20m, 역마다 25초)', truth: 'ride', wrong: 'walk', make: (every) => { const top = 10 + rnd() * 10; return track({ secs: 300, every, acc: () => 8 + rnd() * 20, speedAt: (t) => { const p = t % 100; return p < 25 ? 0 : p < 37 ? top * (p - 25) / 12 : p < 88 ? top : top * (100 - p) / 12; } }); } },
  { name: '막히는 길의 버스 (1분 달린 뒤 초속 1 ~ 2.5m로 기어감)', truth: 'ride', wrong: 'walk', make: (every) => { const v = 1 + rnd() * 1.5; return track({ secs: 300, every, acc: () => 5 + rnd() * 20, speedAt: (t) => (t < 60 ? 8 : v) }); } },
  { name: '서 있음 (흔들림만, 정확도 8 ~ 33m)', truth: 'still', wrong: 'walk', make: (every) => track({ secs: 300, every, acc: () => 8 + rnd() * 25, speedAt: () => 0 }) },
];

// 한 꼴을 n번 돌려 센다: 위치 수 · 잘못 가른 위치 수 · 한 번이라도 잘못 가른 길 수.
export function tally(one, every, n = 200) {
  seed = SEED + every; // 꼴마다 같은 씨앗에서 시작한다(어느 차례로 돌려도 같은 수가 나오게)
  let all = 0, bad = 0, tracks = 0;
  for (let i = 0; i < n; i += 1) {
    const tr = createTracker();
    const modes = one.make(every).map((f) => tr.push(f).mode);
    const wrong = modes.filter((m) => m === one.wrong).length;
    all += modes.length; bad += wrong; if (wrong) tracks += 1;
  }
  return { all, bad, tracks, n, rate: bad / all };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const md = process.argv.includes('--md');
  if (md) console.log('길 (200번씩) | 잘못 가른 꼴 | 위치 1초마다 | 3초마다 | 5초마다\n--- | --- | --- | --- | ---');
  for (const one of CASES) {
    const cells = [1, 3, 5].map((every) => { const r = tally(one, every); return `${r.bad} / ${r.all} (${(100 * r.rate).toFixed(2)}%, 길 ${r.tracks}번)`; });
    const what = `${one.truth === 'walk' ? '걷기를' : one.truth === 'ride' ? '타기를' : '서 있음을'} ${one.wrong === 'ride' ? '타기' : '걷기'}로`;
    console.log(md ? `${one.name} | ${what} | ${cells.join(' | ')}` : `${one.name}: ${what} — 1초 ${cells[0]} · 3초 ${cells[1]} · 5초 ${cells[2]}`);
  }
}
