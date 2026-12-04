// 시험용 가짜 배치도: 정식 배치도가 열렸을 때 2D 네모와 3D 상자가 그 자리 · 크기로 바뀌는지 미리 본다(R68).
// 진짜 자료가 아니다. 저장소의 data/는 건드리지 않고, 지은 것(dist)의 사본에만 넣는다.
// 쓰는 법: node scripts/fake-floorplan.mjs <지은 폴더> <장소 기호> <사본 폴더>
//   예: node scripts/fake-floorplan.mjs dist LVCC_W /tmp/dist-fake
// 하는 일: ① 그 장소의 부스 번호를 모아 배치도 그림 좌표(px)로 바둑판처럼 놓은 가짜 입력을 만든다([x, y, 너비, 깊이])
//          ② 받는 도구(scripts/import-booth-spots.mjs --write --official)를 그대로 돌려 사본의 booth-spots.json · places.json에 넣는다
//          ③ 사본에 test-fake-plan.json(넣은 자리 · 크기)을 남긴다. scripts/browser-floorplan.mjs가 화면과 견준다.

import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const [dist, placeKey, out] = process.argv.slice(2);
if (!dist || !placeKey || !out) { console.error('쓰는 법: node scripts/fake-floorplan.mjs <지은 폴더> <장소 기호> <사본 폴더>'); process.exit(1); }
const tool = fileURLToPath(new URL('./import-booth-spots.mjs', import.meta.url));

const ex = JSON.parse(await readFile(join(dist, 'data/exhibitors.json'), 'utf8'));
const codes = [...new Set(ex.ex.flatMap((r) => r[7]).filter((b) => b.endsWith(`@${placeKey}`)).map((b) => b.slice(0, b.lastIndexOf('@'))))].sort();
if (!codes.length) { console.error(`${placeKey}에 부스가 없다.`); process.exit(1); }

// 가짜 배치도 그림: 한 칸 40 × 24px 바둑판, 부스는 그 안의 30 × 16px 네모.
const cols = Math.ceil(Math.sqrt(codes.length * 3));
const rows = Math.ceil(codes.length / cols);
const booths = {};
codes.forEach((code, i) => { booths[code] = [(i % cols) * 40 + 20, Math.floor(i / cols) * 24 + 12, 30, 16]; });
const input = { place: placeKey, source: '시험용 가짜 배치도 (진짜 아님)', edition: '시험', plan: { bbox: [0, 0, cols * 40, rows * 24] }, booths };

await rm(out, { recursive: true, force: true });
await cp(dist, out, { recursive: true });
const work = join(out, '.fake-work');
await mkdir(join(work, 'data'), { recursive: true });
for (const f of ['places.json', 'booth-spots.json']) await cp(join(dist, 'data', f), join(work, 'data', f));
await writeFile(join(work, 'input.json'), JSON.stringify(input));
const run = spawnSync(process.execPath, [tool, 'input.json', '--write', '--official', '--exhibitors', resolve(dist, 'data/exhibitors.json')], { cwd: work, encoding: 'utf8' });
process.stdout.write(run.stdout);
process.stderr.write(run.stderr);
if (run.status !== 0) { console.error(`받는 도구가 멈췄다 (${run.status}).`); process.exit(run.status || 1); }
for (const f of ['places.json', 'booth-spots.json']) await cp(join(work, 'data', f), join(out, 'data', f));
const spots = JSON.parse(await readFile(join(out, 'data/booth-spots.json'), 'utf8')).places[placeKey];
const marked = JSON.parse(await readFile(join(out, 'data/places.json'), 'utf8')).places.find((p) => p.k === placeKey).boothSpots;
await writeFile(join(out, 'test-fake-plan.json'), JSON.stringify({ place: placeKey, boothSpots: marked, n: Object.keys(spots).length, spots }));
await rm(work, { recursive: true, force: true });
console.log(`가짜 배치도: ${placeKey} 부스 ${codes.length}개 → ${out} (places.json의 boothSpots: ${marked}).`);
