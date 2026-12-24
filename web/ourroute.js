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
    ['d8-nxp1', 'NXP', 'CP136@LVCC_CP'],
    ['d8-bmw', 'BMW', 'Silver 3@LVCC_SILVER3'],
    ['d8-simplexity', 'Simplexity Robotics', '40729@LVCC_S3'],
    ['d8-fanuc', 'FANUC', '40008l@LVCC_S3'],
    ['d8-korea', '고려대학교', '36505@LVCC_S2'],
    ['d8-cnu', '충남대학교', '35335@LVCC_S2'],
  ]],
];

export const OUR_ROUTE = DAYS.map(([날, 줄]) => ({ 날, 줄: 줄.map(([id, 글, 부스]) => ({ id, 글, 부스 })) }));
