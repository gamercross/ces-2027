// 한 줄 소개(R93): 무엇을 하는 곳인지 한 줄. 우리가 쓴 글이고 회사나 CES의 공식 소개가 아니다(공식 소개 글은 싣지 않는다 — config/settings.json의 companyIntro).
// 여기에 없는 회사는 지어내지 않는다: 화면이 CES 자료의 분야만 보인다. 열쇠는 공식 전시사 자료의 회사 id다. 전시하는 물건 · 상처럼 바뀌는 것은 적지 않는다.

const INTROS = {
  '00130000008Rr46AAC': 'TV · 냉장고 · 세탁기를 만드는 한국의 큰 가전 회사', // LG Electronics
  '0013000001KaMXYAA3': '휴대폰 · TV · 가전 · 반도체(전자기기의 두뇌 부품)를 만드는 한국 회사', // Samsung Electronics, Inc.
  '00130000008RqIoAAK': 'AI를 돌리는 컴퓨터 칩(반도체)을 만드는 미국 회사', // NVIDIA Corporation
  '00130000008Rq1wAAC': '휴대폰 속 두뇌 칩으로 알려진 미국 회사', // Qualcomm
  '0013000001MeUUaAAN': '현대차 · 기아에 들어가는 부품을 만드는 한국 회사', // Hyundai Mobis
  '0014V00001zn9ohQAA': '공장 · 산업 현장에 쓰는 장비와 프로그램을 만드는 독일 회사', // Siemens
  '0013A00001Xq9PGQAZ': '사람 없이 스스로 가는 택시(로보택시)를 운영하는 구글 계열 회사', // Waymo
  '0013A00001UKLJsQAP': '운전석이 아예 없는 무인 택시 전용 차를 만드는 회사', // Zoox
  '0013000001Mf9qLAAR': '휴대폰으로 차를 부르는 서비스를 하는 미국 회사', // Uber Technologies, Inc.
  '0013000001KYV91AAH': '현대차그룹의 한국 자동차 회사', // Kia Corporation
  '0014V00001zm9roQAA': '오래된 미국 컴퓨터 회사. 양자컴퓨터도 만듦', // IBM Corporation
  '001Pp00002TA9bXIAT': '전자 · 전력 장비로 알려진 일본 회사', // TOSHIBA
  '001Pp00002XZ6OHIA1': '다이아몬드로 「양자 감지기」를 만드는 한국 회사 (컴퓨터가 아니라 감지기)', // xDots Inc.
  '001Pp00001B11g3IAB': '양자컴퓨터를 전문으로 만드는 회사', // D-Wave Quantum
  '0013A00001eZMptQAG': '혈당 측정기 같은 의료기기를 만드는 미국 회사', // Abbott
  '001Pp00001NY3PpIAL': '신발에 감지 장치를 넣는 한국 회사', // Shoealls Co., Ltd
  '0014V00003Tg90QQAR': '누워서 쓰는 온열 · 마사지 기기로 알려진 한국 회사', // Ceragem
  '001Pp00000R9bglIAB': '강아지 모양 돌봄 로봇을 만드는 미국 회사', // Tombot, Inc.
};

// 낱말에 붙은 괄호 앞에서 줄이 갈리지 않게 한다: 좁은 화면 · 큰 글자에서 「칩 / (반도체)을」이 되지 않는다(보이지 않는 이음 글자).
export const introOf = (id) => (INTROS[id] || '').replace(/(\S)\(/g, '$1\u2060(');
export const introIds = () => Object.keys(INTROS);

// 정류장(동선의 한 줄)이 어느 회사인가: 그 부스에 회사가 하나면 그 회사, 여럿이 같이 쓰면 이름의 첫 낱말이 든 회사가 딱 하나일 때만. 아니면 null(짐작하지 않는다).
// list는 그 부스의 전시사 줄들([id, 이름, …]).
export function companyAt(name, list) {
  if ((list || []).length < 2) return list?.[0] || null;
  const word = String(name || '').trim().split(/\s+/)[0].toLowerCase();
  const hit = word.length > 1 ? list.filter((r) => String(r[1]).toLowerCase().includes(word)) : [];
  return hit.length === 1 ? hit[0] : null;
}
