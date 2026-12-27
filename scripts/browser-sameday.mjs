// 브라우저 시험: 폰의 시간대가 서울이든 라스베이거스든 첫 화면의 칸 · 지도의 차례 · 「일정·준비」 · 「가기 전 준비」가 같은 날을 보인다(R104). 크롬 · WebKit 둘 다.
//   1. 1/5 낮부터 1/9까지와 자정 앞뒤.  2. 때가 있는 차례의 「지금 · 다음」.  3. 켜 둔 채 라스베이거스의 자정을 넘긴다.
//   4. 한국의 1/4 아침과 1/5 하루는 폰의 날과 시각이다(한국 1/5 17:00에 라스베이거스도 1/5가 된다). 한국이 1/6이 되면 라스베이거스 시각이다.  5. 내 기록과 걸은 길의 날짜는 폰의 날짜 그대로다.
// 넣는 일정은 지어낸 것이다(이 저장소는 공개다).
// 쓰는 법: node scripts/browser-sameday.mjs <지은 dist 폴더> [--browser=chromium|webkit] [--shots=<폴더>]

import { run } from './lib-browser.mjs';
import { OUR_ROUTE } from '../web/ourroute.js';

const ZONES = [['서울', 'Asia/Seoul'], ['라스베이거스', 'America/Los_Angeles']];
const TIMES = ['05T12:00', '05T23:50', '06T00:10', '06T10:00', '06T23:50', '07T00:10', '07T12:00', '07T23:50', '08T00:10', '08T12:00', '08T23:50', '09T00:10', '09T12:00', '09T23:50', '10T00:10'];
const OWN = [{ 날: '2027-01-06', 줄: [{ id: 'z1', 때: '09:40', 글: '연습 회사 하나', 부스: '12345@LVCC_N' }, { id: 'z2', 때: '10:50', 글: '연습 회사 둘', 부스: '4901@LVCC_W' }] }];

await run({ title: 'sameday', timeout: 15000 }, async (t) => {
  const { check } = t;
  const until = async (ok, ms = 6000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await ok().catch(() => false)) return true; await new Promise((r) => setTimeout(r, 60)); } return false; };
  // 시계는 주소의 ?at=에서 읽는다(앱은 이 칸을 모른다). 쪽을 열 때마다 그 때에서 다시 흐른다.
  const phone = (tz, o = {}) => t.phone({ width: 390, height: 844, timezoneId: tz, hasTouch: true, ...o, init: () => {
    const at = Number(new URLSearchParams(location.search).get('at'));
    if (!at) return;
    const Real = Date, t0 = Real.now(), now = () => at + Real.now() - t0;
    window.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(now()); } static now() { return now(); } };
  } });
  const open = async (page, iso, hash) => { await page.goto('about:blank'); await page.goto(`${t.url}?at=${Date.parse(iso)}${hash}`); await page.locator('#view .page').first().waitFor({ state: 'attached' }); };
  const set = (page, k, v) => page.evaluate(([key, val]) => localStorage.setItem(`ces2027.${key}`, JSON.stringify(val)), [k, v]);
  const mapSays = (page) => page.evaluate(() => { const p = document.querySelector('.stops-part'); return p && !p.hidden ? `${p.querySelector('h2').textContent} / ${p.querySelector('.stop-row[aria-current="true"]')?.dataset.stop || ''}` : ''; });
  const tripSays = (page) => page.evaluate(() => { const c = document.querySelector('.trip-days [aria-pressed="true"]'); return c ? `${c.dataset.day}${c.textContent === '오늘' ? ' 오늘' : ''}` : ''; });

  // ---- 1. 네 화면이 같은 날이다
  for (const [ko, tz] of ZONES) {
    const { page, context } = await phone(tz);
    // 그냥 연 지도는 앱에 든 차례를 보이지 않는다(R95). 같은 차례를 이 폰에 넣은 것으로 두고 지도의 날을 본다.
    await page.goto(t.url);
    await set(page, 'stops.v1', OUR_ROUTE);
    for (const time of TIMES) {
      const date = `2027-01-${time.slice(0, 2)}`, iso = `2027-01-${time}:00-08:00`;
      const today = OUR_ROUTE.find((d) => d.날 === date), shown = today || (date < '2027-01-06' ? OUR_ROUTE[0] : OUR_ROUTE.at(-1));
      const want = { 칸: today ? today.줄[0].id : '', 지도: `${today ? '오늘' : `1/${Number(shown.날.slice(8))}`} 동선 ${shown.줄.length}곳 / ${shown.줄[0].id}`, 일정: date <= '2027-01-09' ? `${date} 오늘` : '2027-01-09', 준비: date >= '2027-01-06' && date <= '2027-01-09' };
      const got = {};
      await open(page, iso, '');
      got.칸 = await page.evaluate(() => document.querySelector('.nextup')?.dataset.next || '');
      await open(page, iso, '#/map');
      await until(async () => (await mapSays(page)) === want.지도, 4000);
      got.지도 = await mapSays(page);
      await open(page, iso, '#/trip');
      got.일정 = await tripSays(page);
      await open(page, iso, '#/prep');
      const day = await page.evaluate(() => (/오늘 CES 개막/.test(document.querySelector('#view').innerText) ? '1' : /CES (\d)일째/.exec(document.querySelector('#view').innerText)?.[1] || ''));
      got.준비 = day === (want.준비 ? String(Number(date.slice(8)) - 5) : '');
      check(got.칸 === want.칸 && got.지도 === want.지도 && got.일정 === want.일정 && got.준비, `${ko} 폰 · 라스베이거스 1/${Number(time.slice(0, 2))} ${time.slice(3)}: 칸 "${got.칸 || '없음'}" · 지도 "${got.지도}" · 일정 "${got.일정}" · 가기 전 준비 "${day ? `${day}일째` : '-'}"`);
    }
    // ---- 2. 때가 있는 차례
    await set(page, 'stops.v1', OWN);
    await open(page, '2027-01-06T10:00:00-08:00', '#/trip');
    const marks = await page.evaluate(() => [...document.querySelectorAll('.trip-row[data-mark]')].map((r) => `${r.dataset.mark}:${r.dataset.row}`).join());
    check(marks === '지금:z1,다음:z2', `${ko} 폰: 때가 있는 차례의 지금 · 다음이 라스베이거스 시각이다 (${marks || '없음'})`);
    await set(page, 'stops.v1', OUR_ROUTE);
    // ---- 3. 켜 둔 채 라스베이거스의 자정을 넘긴다(시계가 스스로 울린다)
    for (const [name, hash, says, a, b] of [
      ['지도', '#/map', mapSays, `오늘 동선 ${OUR_ROUTE[0].줄.length}곳 / ${OUR_ROUTE[0].줄[0].id}`, `오늘 동선 ${OUR_ROUTE[1].줄.length}곳 / ${OUR_ROUTE[1].줄[0].id}`],
      ['일정·준비', '#/trip', tripSays, '2027-01-06 오늘', '2027-01-07 오늘'],
      ['첫 화면', '', (p) => p.evaluate(() => document.querySelector('.nextup')?.dataset.next || ''), OUR_ROUTE[0].줄[0].id, OUR_ROUTE[1].줄[0].id]]) {
      await open(page, '2027-01-06T23:59:54-08:00', hash);
      const before = await until(async () => (await says(page)) === a, 4500), after = await until(async () => (await says(page)) === b, 9000);
      check(before && after, `${ko} 폰 · ${name}: 켜 둔 채 라스베이거스의 자정을 넘기면 저절로 다음 날이다 (${await says(page)})`);
    }
    await context.close();
  }

  // ---- 4. 전시 기간 밖: 떠나는 날 한국 아침(라스베이거스는 아직 전날이다)
  {
    const { page, context } = await phone('Asia/Seoul');
    await page.goto(t.url);
    await set(page, 'events.v1', ['2027-01-03', '2027-01-04'].map((date, i) => ({ id: `e${i}`, date, from: '09:00', to: '10:00', name: '지어낸 일정', place: '' })));
    await open(page, '2027-01-04T09:30:00+09:00', '#/trip');
    const says = await tripSays(page);
    check(says === '2027-01-04 오늘', `서울 폰 · 한국 1/4 아침: 떠나는 날의 일정은 한국 날짜다 (${says})`);
    // 한국 1/5 저녁: 라스베이거스도 1/5가 되었지만 아직 한국 시각으로 센다
    const five = ['09:00', '19:00'].map((from, i) => ({ id: `f${i}`, date: '2027-01-05', from, to: '', name: '지어낸 일정', place: '' }));
    await set(page, 'events.v1', five);
    const marks = (p) => p.evaluate(() => [...document.querySelectorAll('.trip-now-line')].map((x) => x.textContent.match(/^(지금|다음).*?(\d\d:\d\d)/)?.slice(1).join(' ')).join(' · '));
    const both = '지금 09:00 · 다음 19:00';
    for (const time of ['16:50', '17:10', '18:00', '18:59']) {
      await open(page, `2027-01-05T${time}:00+09:00`, '#/trip');
      const got = await marks(page), day = await tripSays(page);
      check(got === both && day === '2027-01-05 오늘', `서울 폰 · 한국 1/5 ${time}: 지금 · 다음이 한국 시각이다 (${day} · ${got || '없음'})`);
    }
    await open(page, '2027-01-05T16:59:55+09:00', '#/trip');
    const was = await marks(page);
    await page.waitForTimeout(8000); // 17:00의 시계(web/dayturn.js)가 울리고도 남는다
    check(was === both && (await marks(page)) === both, `서울 폰: 켜 둔 채 한국 1/5 17:00을 넘겨도 그대로다 (${was} → ${await marks(page)})`);
    // 한국이 1/6이 되면(라스베이거스 1/5 07:00) 라스베이거스 시각으로 넘어간다: 날은 1/5 그대로다
    await open(page, '2027-01-05T23:59:55+09:00', '#/trip');
    const late = await marks(page);
    const turned = await until(async () => (await marks(page)) === '다음 09:00', 8000);
    check(late === '지금 19:00' && turned && (await tripSays(page)) === '2027-01-05 오늘', `서울 폰: 켜 둔 채 한국 1/6 00:00을 넘기면 라스베이거스 1/5 07:00으로 센다 (${late} → ${await marks(page)} · ${await tripSays(page)})`);
    await context.close();
    // 라스베이거스 폰의 1/5: 때가 앞으로만 간다
    const v = await phone('America/Los_Angeles');
    await v.page.goto(t.url);
    await set(v.page, 'events.v1', five);
    for (const [time, want] of [['00:10', '다음 09:00'], ['07:00', '다음 09:00'], ['09:00', both], ['19:00', '지금 19:00'], ['23:50', '지금 19:00']]) {
      await open(v.page, `2027-01-05T${time}:00-08:00`, '#/trip');
      const got = await marks(v.page), day = await tripSays(v.page);
      check(got === want && day === '2027-01-05 오늘', `라스베이거스 폰 · 1/5 ${time}: 라스베이거스 시각이다 (${day} · ${got || '없음'})`);
    }
    await v.context.close();
  }

  // ---- 5. 적는 날짜는 폰의 날짜 그대로다
  for (const [ko, tz, want] of [['서울', 'Asia/Seoul', '2027-01-07'], ['라스베이거스', 'America/Los_Angeles', '2027-01-06']]) {
    const { page, context } = await phone(tz, { geolocation: { latitude: 36.1312, longitude: -115.1518, accuracy: 8 }, permissions: ['geolocation'] });
    const iso = '2027-01-06T10:00:00-08:00';
    await open(page, iso, '#/record');
    await page.locator('#record-more > summary').click(); // 하루 한 줄은 「더 보기」 안에 있다(R114)
    const mine = page.locator('.record-page textarea[aria-labelledby="record-future-h"]');
    await mine.fill('지어낸 한 줄');
    await mine.blur();
    await until(() => page.evaluate(() => !!localStorage.getItem('ces2027.future.v1')), 4000);
    const line = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('ces2027.future.v1') || '{}')).join());
    await open(page, iso, '#/map');
    const kept = { v: 1, days: { '2027-01-05': [[0, 0, 1799175600, 'walk'], [30, 0, 1799175660, 'walk']] } };
    await page.evaluate((v) => localStorage.setItem('ces2027.trail.v1', JSON.stringify(v)), kept);
    const old = await page.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem('ces2027.trail.v1')).days['2027-01-05']));
    await open(page, iso, '#/map');
    const same = await page.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem('ces2027.trail.v1')).days['2027-01-05']));
    check(line === want && same === old, `${ko} 폰: 내 기록은 폰의 날짜(${line})로 적히고, 남겨 둔 걸은 길은 그대로다`);
    await context.close();
  }
});
