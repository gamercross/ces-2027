// 브라우저 시험: 1/8의 새 차례와 「시간 남으면」(R116). 크롬 · WebKit 둘 다.
//   1. 파일을 넣지 않은 폰: 사흘이 7 · 5 · 23곳. 「시간 남으면」은 번호 없이 따로 서고, 갈 곳의 수 · 지도의 번호 · 다음 갈 곳에 들지 않는다. 누르면 그 회사의 카드와 부스가 열린다.
//   2. 다 돌았으면 「시간 남으면」이 남아 있어도 다 돈 것이다.
//   3. 옛 동선을 넣어 둔 폰: 넣은 동선이 그대로 보이고, 앱의 차례에만 있는 곳을 한 줄로 알린다. 폰에 적힌 것은 바뀌지 않는다. 동선을 비운 폰 · 다른 동선을 넣은 폰에는 아무것도 나오지 않는다.
//   4. 인터넷을 끊고 새로 열어도 같다.
// 쓰는 법: node scripts/browser-extras.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<폴더>]

import { run, SPLIT_WORDS } from './lib-browser.mjs';
import { OUR_ROUTE } from '../web/ourroute.js';

const LAST = ['LG전자', 'Shokz', 'Neura Robotics', 'NXP', 'BMW', 'Simplexity Robotics', 'FANUC', '고려대학교', '충남대학교'];
const EXTRA = { 1: ['노아온 (NOAON)|63401', '이지스리프트 (AegisLift)|63401', 'Myant|53417', 'Withings|53423'], 2: [], 3: ['WIRobotics|40708', 'Hesai|40032', 'Sensura|35306'] };
const COUNT = { 1: 7, 2: 5, 3: 23 };

await run({ title: 'extras', timeout: 15000 }, async (t) => {
  const { check } = t;
  const until = async (ok, ms = 9000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await ok()) return true; await new Promise((r) => setTimeout(r, 80)); } return false; };
  const cold = async (page, hash) => { await page.goto('about:blank'); await page.goto(`${t.url}${hash}`); };
  const look = (page) => page.evaluate(() => ({
    stops: [...document.querySelectorAll('.stops-part .stop-row b')].map((b) => b.textContent),
    extra: [...document.querySelectorAll('.stops-part .extra-row')].map((b) => `${b.querySelector('b').textContent}|${b.textContent.match(/부스 (\d+)/)?.[1]}`),
    pins: document.querySelectorAll('[data-pin]').length, head: document.querySelector('.stops-part h2')?.textContent || '', bar: document.querySelector('.daybar-text')?.textContent || '',
    behind: document.querySelector('.stops-behind')?.textContent || '', next: document.querySelector('.stop-row[aria-current="true"]')?.dataset.stop || '',
  }));
  const openDay = async (page, n) => { await cold(page, `#/map/day/${n}`); await until(async () => { const s = await look(page); return s.stops.length > 0 && s.pins > 0; }); await page.waitForTimeout(400); return look(page); };
  const right = (s, n) => s.stops.length === COUNT[n] && s.pins === COUNT[n] && s.head.endsWith(`동선 ${COUNT[n]}곳`) && s.bar.includes(`${COUNT[n]}곳만`) && s.extra.join() === EXTRA[n].join();

  const plain = async () => {
    const { page, context } = await t.phone({ hasTouch: true, timezoneId: 'America/Los_Angeles' });
    for (const n of [1, 2, 3]) {
      const s = await openDay(page, n);
      check(right(s, n), `빈 폰 ${n}째 날: 갈 곳 ${s.stops.length}곳 · 지도 번호 ${s.pins}개 · 「시간 남으면」 ${s.extra.length}곳 (${s.bar})`);
      if (n === 3) check(s.stops.slice(-9).join() === LAST.map((x, i) => `${i + 15} · ${x}`).join(), `1/8 뒤쪽 차례: ${s.stops.slice(-9).join(' / ')}`);
    }
    await page.locator('.daybar').getByRole('button', { name: '차례 보기' }).click();
    await page.locator('.extra-row').first().scrollIntoViewIfNeeded({ timeout: 2000 }).catch(() => {});
    await page.waitForTimeout(500);
    const small = await page.evaluate(() => [...document.querySelectorAll('.extra-row')].filter((b) => b.getBoundingClientRect().height < 44).length);
    const split = (await page.evaluate(SPLIT_WORDS, '.stops-part')).bad, wide = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    check(!small && !split.length && wide, `390px: 줄은 44px 이상이고 낱말이 갈리거나 옆으로 넘치지 않는다 (${split.join(', ') || '없음'})`);
    await t.shot(page, '시간남으면-1월8일');
    // 일곱 곳을 하나씩: 지도의 줄을 눌러 그 회사의 카드 · 부스 · 길 찾기가 열리나
    const opened = [];
    for (const n of [1, 3]) for (const [i, want] of EXTRA[n].entries()) {
      await openDay(page, n);
      const got = await page.locator('.extra-row').nth(i).evaluate((b) => b.click(), null, { timeout: 2000 }).then(() => page.locator('.card .card-head h2').first().textContent({ timeout: 5000 })).catch(() => '');
      const where = got ? await page.locator('.card').first().innerText() : '';
      const marked = await until(() => page.evaluate(() => document.querySelector('#view > .page')?.mapApi?.view?.[2] < 1300).catch(() => false), 5000);
      opened.push(got && where.includes(want.split('|')[1]) && marked ? '' : want);
    }
    check(!opened.filter(Boolean).length && opened.length === 7, `일곱 곳을 누르면 그 회사의 카드에 부스 번호가 있고 지도가 그리로 간다 (안 된 것: ${opened.filter(Boolean).join(', ') || '없음'})`);
    await t.shot(page, '누른카드');
    await cold(page, '#/trip');
    await page.locator('.trip-days [data-day="2027-01-08"]').click();
    const trip = await page.evaluate(() => ({ order: document.querySelectorAll('.trip-order .trip-row').length, extra: [...document.querySelectorAll('.trip-extra a')].map((a) => a.getAttribute('href')), h: document.querySelector('.trip-order-h')?.textContent }));
    check(trip.order === 23 && trip.extra.length === 3 && trip.h.includes('23곳'), `일정·준비: 「${trip.h}」 아래에 「시간 남으면」 ${trip.extra.length}곳이 따로 선다`);
    await page.locator('.trip-extra a').first().click({ timeout: 2000 }).catch(() => {});
    check(await until(async () => (await page.locator('.card .card-head h2').allTextContents()).join().includes('WIRobotics'), 6000), '일정·준비의 줄을 누르면 지도에서 그 회사의 카드가 열린다');
    // 다 돌았다
    await page.evaluate((ids) => localStorage.setItem('ces2027.stopsSeen.v1', JSON.stringify(Object.fromEntries(ids.map((id) => [id, true])))), OUR_ROUTE[2].줄.map((s) => s.id));
    const s = await openDay(page, 3);
    check(s.next === '' && s.extra.length === 3 && (await page.locator('.stops-part').innerText()).includes('모두 돌았어요'), '차례를 다 돌면 「시간 남으면」이 남아도 모두 돈 것이다');
    // 인터넷을 끊고 새로 연다
    await until(() => page.evaluate(async () => !!navigator.serviceWorker.controller && (await caches.keys()).some((k) => k.startsWith('ces2027-2'))), 20000);
    await page.waitForTimeout(1500);
    t.net.up = false; await context.setOffline(true);
    const off = [];
    for (const n of [1, 2, 3]) off.push(right(await openDay(page, n), n));
    await page.locator('.extra-row').first().evaluate((b) => b.click()).catch(() => {});
    check(off.every(Boolean) && await until(async () => (await page.locator('.card .card-head h2').allTextContents()).join().includes('WIRobotics')), `인터넷 없이 새로 열어도 사흘의 차례와 「시간 남으면」이 같고 카드가 열린다 (${off.join()})`);
    await context.setOffline(false); t.net.up = true;
    await context.close();
  };

  const filed = async () => {
    const { page, context } = await t.phone({ hasTouch: true, timezoneId: 'America/Los_Angeles' });
    const keep = (p) => p.evaluate(() => JSON.stringify(Object.keys(localStorage).filter((k) => /stops|diary|interests|prep/.test(k)).sort().map((k) => [k, localStorage.getItem(k)])));
    const old = [{ 날: '2027-01-08', 줄: [{ id: 'z0', 글: '연습 모임' }, ...OUR_ROUTE[2].줄.filter((s) => s.id !== 'd8-neura')] }];
    const seed = async (stops) => { await cold(page, '#/prep/list'); await page.evaluate((v) => { localStorage.setItem('ces2027.stops.v1', JSON.stringify(v)); localStorage.setItem('ces2027.stopsSeen.v1', '{"d7-zoox":true}'); localStorage.setItem('ces2027.diary.v1', '[{"id":"d1","text":"연습 기록"}]'); }, stops); return keep(page); };
    const k0 = await seed(old), s = await openDay(page, 3);
    check(s.stops.length === 23 && s.stops.some((x) => x.includes('연습 모임')) && !s.stops.some((x) => x.includes('Neura')) && /앱의 차례에만 있는 곳: Neura Robotics\./.test(s.behind) && s.extra.length === 3, `옛 동선을 넣어 둔 폰: 넣은 동선이 그대로 보이고 빠진 곳을 알린다 ("${s.behind}")`);
    await t.shot(page, '옛동선폰');
    check(await keep(page) === k0, '옛 동선 · 다녀온 표시 · 기록이 글자까지 그대로다');
    await cold(page, '#/trip');
    await page.locator('.trip-days [data-day="2027-01-08"]').click();
    check(/Neura Robotics/.test(await page.locator('.trip-day .stops-behind').textContent({ timeout: 2000 }).catch(() => '')), '일정·준비에서도 같은 줄로 알린다');
    await seed([{ 날: '2027-01-08', 줄: [{ id: 'z1', 글: '다른 사람의 동선', 부스: '13331@LVCC_N' }] }]);
    const o = await openDay(page, 3);
    await seed({ 비움: true });
    await cold(page, '#/map'); await page.locator('.map-frame .map').first().waitFor(); await page.waitForTimeout(600);
    const e = await look(page);
    check(o.stops.length === 1 && !o.extra.length && !o.behind && !e.stops.length && !e.extra.length, '다른 동선을 넣은 폰과 동선을 비운 폰에는 「시간 남으면」도 알림도 없다');
    await context.close();
  };
  await filed();
  await plain();
});
