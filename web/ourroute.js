// 앱에 든 차례(R93): 파일을 넣지 않은 폰에서도 날을 고르면 그 날 볼 회사가 차례로 선다. 폰에 넣은 동선(R85)이 있으면 그것이 이긴다(store.js의 getStops).
// 이 저장소와 앱은 누구나 본다. 그래서 여기에는 날 · 회사 · 부스 · 차례만 적는다.
//   때 · 모이는 곳 · 식사 · 숙소 · 차 타는 곳 · 사람 이름은 적지 않는다. 그런 줄은 폰에 넣는 파일(docs/내_목록_꼴.md)에만 있다. scripts/smoke.mjs가 칸을 센다.
// 줄: [id, 회사, 부스]. id는 넣는 파일의 줄과 같다: 「다녀왔다」 표시가 파일을 넣거나 빼도 그대로 이어진다. 그래서 id를 바꾸지 않는다.
// 자료에 없는 번호(35335 · 40008l · 54123r)는 자리를 지어 넣지 않는다. 화면이 「자리는 짐작」이라고 말하고, 폰에 정식 배치도를 넣으면 제자리에 선다.

const DAYS = [
  ['2027-01-06', [
    ['d7-nvidia', 'NVIDIA', 'Cobalt Ballroom@FONT'],
    ['d6-uniuni', 'UNIUNI', '50423@VEN_AD'],
    ['d6-shoealls', 'Shoealls', '53407@VEN_AD'],
    ['d6-aarp', 'AARP AgeTech', '53423@VEN_AD'],
    ['d8-naqi', 'Naqi Logix', '54123r@VEN_AD'],
    ['d6-ceragem', 'Ceragem', '54132@VEN_AD'],
    ['d6-tombot', 'Tombot', '54726@VEN_AD'],
  ]],
  ['2027-01-07', [
    ['d7-samsung', '삼성전자', 'Lafite@WYNN'],
    ['d7-qualcomm', '퀄컴', '4901@LVCC_W'],
    ['d7-kia', '기아', '5319@LVCC_W'],
    ['d7-mando', 'HL만도', '4319@LVCC_W'],
    ['d7-uber', 'Uber', '3067@LVCC_W'],
  ]],
  ['2027-01-08', [
    ['d7-zoox', 'Zoox', '3519@LVCC_W'],
    ['d7-waymo', 'Waymo', '3741@LVCC_W'],
    ['d7-thales', 'Thales', '14338@LVCC_N'],
    ['d7-finite', 'Finite State', '14938@LVCC_N'],
    ['d7-unitree', 'Unitree', '13331@LVCC_N'],
    ['d7-deepx', 'DEEPX', '13719@LVCC_N'],
    ['d7-agibot', 'AgiBot', '13322@LVCC_N'],
    ['d7-qci-n', 'Quantum Computing Inc.', '13512@LVCC_N'],
    ['d7-stegai', 'Steg.AI', '12903@LVCC_N'],
    ['d7-sharpa', 'Sharpa', '12123@LVCC_N'],
    ['d7-siemens1', 'Siemens (11512)', '11512@LVCC_N'],
    ['d7-siemens2', 'Siemens (11914)', '11914@LVCC_N'],
    ['d7-abbott', 'Abbott', '11506@LVCC_N'],
    ['d7-agility', 'Agility Robotics', '10502@LVCC_N'],
    ['d6-lg', 'LG전자', '21108@LVCC_C'],
    ['d8-shokz', 'Shokz', '21129@LVCC_C'],
    ['d8-neura', 'Neura Robotics', '11522@LVCC_N'],
    ['d8-nxp1', 'NXP', 'CP136@LVCC_CP'],
    ['d8-bmw', 'BMW', 'Silver 3@LVCC_SILVER3'],
    ['d8-simplexity', 'Simplexity Robotics', '40729@LVCC_S3'],
    ['d8-fanuc', 'FANUC', '40008l@LVCC_S3'],
    ['d8-korea', '고려대학교', '36505@LVCC_S2'],
    ['d8-cnu', '충남대학교', '35335@LVCC_S2'],
  ]],
];

export const OUR_ROUTE = DAYS.map(([날, 줄]) => ({ 날, 줄: 줄.map(([id, 글, 부스]) => ({ id, 글, 부스 })) }));

// 「시간 남으면」(R116): 틈이 나면 볼 곳. 가는 길 옆의 다섯과 한 층 아래의 둘이다. 갈 곳이 아니다: 차례(OUR_ROUTE)에 넣지 않아 수 · 번호 · 길 · 다음 갈 곳이 모른다. 안 가도 빠뜨린 곳이 되지 않게 「다녀왔다」 표시도 없다.
// 줄: [회사 id(공식 전시사 자료), 이름, 부스, 어디인가(그 날 차례에 있는 곳의 옆이나 층)]. 회사 id를 적는 까닭: 한 부스를 수십 곳이 같이 써서 부스 번호로는 그 회사를 못 연다. 때는 적지 않는다(위와 같다).
const EXTRAS = {
  '2027-01-06': [
    ['001Pp00002XX5TEIA1', '노아온 (NOAON)', '63401@VEN_G', '베네시안 1층'],
    ['001Pp00002XYHNQIA5', '이지스리프트 (AegisLift)', '63401@VEN_G', '베네시안 1층'],
    ['0013A00001Uad3fQAB', 'Myant', '53417@VEN_AD', 'Shoealls · AARP AgeTech 옆'],
    ['0013000001KYVUxAAP', 'Withings', '53423@VEN_AD', 'AARP AgeTech 부스 · 따로 53818'],
  ],
  '2027-01-08': [
    ['0014V00002uhRZNQA2', 'WIRobotics', '40708@LVCC_S3', 'Simplexity Robotics 옆'],
    ['0013A00001SOdswQAD', 'Hesai', '40032@LVCC_S3', 'FANUC 옆'],
    ['001Pp00001Pg0zHIAR', 'Sensura', '35306@LVCC_S2', '충남대학교 옆'],
  ],
};
const lineOf = (days, date) => days.find((d) => d.날 === date)?.줄 || [];
// 그 날의 「시간 남으면」. days는 지금 보이는 동선(앱의 것이나 폰에 넣은 것)이다. 그 날 앱의 차례와 겹치는 곳이 하나도 없으면(남이 만든 다른 동선 · 비운 동선) 보이지 않는다.
const meets = (date, days) => { const ours = new Set(lineOf(OUR_ROUTE, date).map((s) => s.id)); return lineOf(days, date).some((s) => ours.has(s.id)); };
export const extrasOn = (date, days) => (meets(date, days) ? (EXTRAS[date] || []).map(([id, 글, 부스, 옆]) => ({ id, 글, 부스, 옆 })) : []);
// 폰에 넣은 동선이 앱의 차례보다 옛것일 때(R116): 그 날 앱의 차례에는 있고 넣은 동선에는 어느 날에도 없는 곳들. 줄의 id가 달라도 부스가 같으면 있는 것으로 본다. 넣은 동선은 그대로 두고 화면이 한 줄로 알리기만 한다.
export function onlyInOurs(date, mine) {
  const all = mine.flatMap((d) => d.줄), ids = new Set(all.map((s) => s.id)), booths = new Set(all.map((s) => s.부스).filter(Boolean));
  return meets(date, mine) ? lineOf(OUR_ROUTE, date).filter((s) => !ids.has(s.id) && !booths.has(s.부스)) : [];
}
export const behindText = (missing) => `폰에 넣은 동선이에요. 앱의 차례에만 있는 곳: ${missing.slice(0, 3).map((s) => s.글).join(' · ')}${missing.length > 3 ? ` 밖 ${missing.length - 3}곳` : ''}. 바꾸려면 `;
