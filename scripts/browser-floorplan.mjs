// 브라우저 시험: 정식 배치도가 열리면 부스 칸이 그 자리 · 크기로 바뀌는가 (R68, 시험용 가짜 배치도).
// 가짜 배치도는 시험이 스스로 만든다(scripts/fake-floorplan.mjs로 LVCC_W를 넣은 임시 사본).
// 쓰는 법: node scripts/browser-floorplan.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<폴더>]  (틀: scripts/lib-browser.mjs)

import { spawnSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { run } from './lib-browser.mjs';

async function prepare(dist) {
  const base = await mkdtemp(join(tmpdir(), 'ces-plan-'));
  const out = join(base, 'dist');
  const made = spawnSync(process.execPath, [fileURLToPath(new URL('./fake-floorplan.mjs', import.meta.url)), dist, 'LVCC_W', out], { encoding: 'utf8' });
  if (made.status !== 0) throw new Error(`가짜 배치도를 못 만들었다: ${made.stderr || made.stdout}`);
  return { dist: out, cleanup: () => rm(base, { recursive: true, force: true }) };
}

await run({ title: 'floorplan', prepare }, async (t) => {
  const { page } = await t.phone();
  const URL = t.url;
  const check = t.check;
  const shot = (name) => t.shot(page, name.replace(/\.png$/, ''));
  const settle = (ms = 700) => page.waitForTimeout(ms);
  const errors = [];
  await page.context().setOffline(false);
  await page.setViewportSize({ width: 390, height: 780 });
  await page.goto(URL);
  await page.evaluate(async () => {
    for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
    for (const k of await caches.keys()) await caches.delete(k);
    localStorage.clear();
    localStorage.setItem('ces2027.theme.v1', JSON.stringify('light'));
    localStorage.setItem('ces2027.profile.v1', JSON.stringify({ nick: '시험', tag: 'stu', line: '', github: '', discord: '' }));
  });
  await page.goto('about:blank');
  // 빈 쪽(about:blank)에서 나는 오류는 앱 것이 아니라서 세지 않는다.
  page.on('pageerror', (e) => { if (page.url().startsWith(URL) && !t.left(String(e))) errors.push(String(e)); });
  await page.goto(`${URL}#/map`);
  await page.locator('svg.map').waitFor();
  await settle(1200);
  const plan = await page.evaluate(async () => (await fetch('test-fake-plan.json')).json());
  check(plan.boothSpots === 'official' && plan.n > 100, `가짜 배치도: 받는 도구가 ${plan.place}에 부스 ${plan.n}개를 넣고 그 장소를 official로 바꿨다`);
  const K = plan.place;
  const near = (a, b) => Math.abs(a - b) <= 0.06;
  const roughShown = () => page.evaluate(() => { const r = document.querySelector('.map-rough'); return !!r && getComputedStyle(r).display !== 'none'; });

  // ---- 1. 2D: 그 홀의 네모가 배치도의 자리 · 크기다
  await page.locator('.chip-go', { hasText: /^웨스트$/ }).click();
  await settle(1500);
  await page.evaluate((k) => { const m = document.querySelector('#view > .page').mapApi; const p = m.L.list.find((x) => x.k === k); const xs = p.world.map((q) => q[0]), zs = p.world.map((q) => q[1]); m.fit([Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)]); }, K);
  await settle(1500);
  const rects = await page.evaluate((k) => [...document.querySelectorAll(`svg.map rect[data-key^="${k}|"]`)].map((r) => ({ code: r.dataset.key.slice(k.length + 1), x: Number(r.getAttribute('x')), y: Number(r.getAttribute('y')), w: Number(r.getAttribute('width')), d: Number(r.getAttribute('height')) })), K);
  const off2d = rects.filter((r) => { const s = plan.spots[r.code]; return !s || !near(r.x + r.w / 2, s[0]) || !near(r.y + r.d / 2, s[1]) || !near(r.w, s[2]) || !near(r.d, s[3]); });
  check(rects.length === plan.n && off2d.length === 0, `2D: ${K}의 네모 ${rects.length}개가 모두 배치도의 자리 · 크기다 (어긋난 것 ${off2d.length}개, 한 칸 ${rects[0]?.w} × ${rects[0]?.d}m)`);
  check(!(await roughShown()), '2D: 정식 자리가 들어온 홀을 볼 때는 "부스 자리는 대략" 줄이 없다');
  await shot('2d-fake-floorplan-390.png');
  // 그 홀의 부스 카드에는 "자리는 짐작"이 없다
  const code0 = rects[Math.floor(rects.length / 2)].code;
  const cardTags = await page.evaluate(([k, code]) => { const m = document.querySelector('#view > .page').mapApi; const row = (m.boothEx.get(`${k}|${code}`) || [])[0]; m.openCompany(row); return new Promise((res) => setTimeout(() => res(document.querySelector('.sheet').innerText), 700)); }, [K, code0]);
  check(!/자리는 짐작/.test(cardTags), `2D: 그 홀의 부스 ${code0} 카드에 "자리는 짐작"이 없다`);
  await page.locator('.sheet').getByRole('button', { name: '닫기' }).click();
  await settle(500);
  // 다른 홀(짐작)로 가면 다시 보인다
  await page.locator('.chip-go', { hasText: /^노스$/ }).click();
  await settle(1500);
  check(await roughShown(), '2D: 짐작인 홀(노스)로 가면 "부스 자리는 대략" 줄이 다시 보인다');

  // ---- 2. 3D: 그 홀의 상자가 배치도의 자리 · 크기다
  await page.locator('.chip-go', { hasText: /^웨스트$/ }).click();
  await settle(1200);
  await page.getByRole('button', { name: /3D 지도/ }).click();
  await page.locator('canvas.map').waitFor();
  await settle(1500);
  // R74(2026-12-05): 지도가 화면을 채워 같은 홀이 전보다 크게(가까이, 620m 안) 보인다. 그만큼 가까우면 위층 회의실(짐작 자리)의 지붕도 벗겨져 "부스 자리는 대략"이 보이는 것이 맞다.
  // 여기서는 정식 자리가 들어온 홀만 벗겨지는 거리(약 800m)에서 본다(전: 3D로 바꿀 때 오른쪽 단추 칸을 뺀 좁은 칸에 다시 맞춰 그 거리였다).
  await page.evaluate((k) => { const m = document.querySelector('#view > .page').mapApi; const p = m.L.list.find((x) => x.k === k); const xs = p.world.map((q) => q[0]), zs = p.world.map((q) => q[1]); m.goBox(m.pad([Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)], 190)); }, K);
  await settle(1200);
  const three = await page.evaluate((k) => { const t = document.querySelector('#view > .page').three; return { open: t.node.dataset.open, boxes: t.boothsOnScreen().filter((b) => b.key.startsWith(`${k}|`)).map((b) => ({ code: b.key.slice(k.length + 1), x: b.x, z: b.z, w: b.w, d: b.d, official: b.official })) }; }, K);
  const off3d = three.boxes.filter((b) => { const s = plan.spots[b.code]; return !s || !b.official || !near(b.x, s[0]) || !near(b.z, s[1]) || !near(b.w, s[2]) || !near(b.d, s[3]); });
  check(three.open.split(',').includes(K) && three.boxes.length >= plan.n * 0.9 && off3d.length === 0, `3D: ${K}의 상자 ${three.boxes.length}개가 모두 배치도의 자리 · 크기다 (어긋난 것 ${off3d.length}개)`);
  check(!(await roughShown()), '3D: 정식 자리가 들어온 홀만 지붕을 벗겼을 때는 "부스 자리는 대략" 줄이 없다');
  await shot('3d-fake-floorplan-390.png');
  await page.locator('.chip-go', { hasText: /^노스$/ }).click();
  await settle(1500);
  check(await roughShown(), '3D: 짐작인 홀(노스)로 가면 "부스 자리는 대략" 줄이 다시 보인다');

  check(errors.length === 0, `화면 오류 없음 (${errors.length}건${errors.length ? `: ${errors[0]}` : ''})`);
});
