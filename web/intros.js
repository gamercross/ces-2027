// 한 줄 소개(R93): 무엇을 하는 곳인지 한 줄. 우리가 쓴 글이고 회사나 CES의 공식 소개가 아니다(공식 소개 글은 싣지 않는다 — config/settings.json의 companyIntro).
// 여기에 없는 회사는 지어내지 않는다: 화면이 CES 자료의 분야만 보인다. 열쇠는 공식 전시사 자료의 회사 id다. 전시하는 물건 · 상처럼 바뀌는 것은 적지 않는다.

const INTROS = {
  '00130000008Rr46AAC': 'TV · 냉장고 · 세탁기를 만드는 한국의 큰 가전 회사', // LG Electronics
  '0013000001KaMXYAA3': '휴대폰 · TV · 가전 · 반도체(전자기기의 두뇌 부품)를 만드는 한국 회사', // Samsung Electronics, Inc.
  '00130000008RqIoAAK': 'AI를 돌리는 컴퓨터 칩(반도체)을 만드는 미국 회사', // NVIDIA Corporation
  '00130000008Rq1wAAC': '휴대폰 속 두뇌 칩으로 알려진 미국 회사', // Qualcomm
  '0013000001MeUUaAAN': '현대차 · 기아에 들어가는 부품을 만드는 한국 회사', // Hyundai Mobis
  '0014V00001zn9ohQAA': '공장에서 쓰는 장비와 프로그램을 만드는 독일 회사', // Siemens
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
  // 아래는 12/23에 회사 공식 누리집을 열어 읽고 쓴 줄이다(35자 안쪽. NXP만 누리집이 열리지 않아 미국 증권거래위원회 회사 등록 정보로 썼다). 읽지 못했거나 어느 회사인지 헷갈린 곳은 넣지 않았다.
  '001Pp00001TRnBZIA1': '빛을 써서 상온에서 도는 양자 장비를 만드는 회사', // Quantum Computing Inc.
  '001Pp00002ImyGIIAZ': '빛으로 계산하는 양자컴퓨터를 개발하는 일본 회사', // OptQC Corp.
  '001Pp00002REbYfIAL': '양자 기술을 산업에 쓰이게 하려는 일본의 단체', // Q-STAR
  '001Pp00001Y28QTIAZ': '양자 · 슈퍼컴퓨터로 어려운 문제를 푸는 서비스 회사', // Super Q Quantum Computing Inc.
  '001Pp00000fAaSWIA0': 'AI 모델을 작게 줄여 가볍게 돌리게 하는 회사', // Multiverse Computing SL
  '0013A00001W6MhyQAF': '과학 인재를 키우고 연구하는 대전의 국립 대학교', // KAIST
  '0013A00001VKk79QAD': '삼성전자가 새 아이디어와 스타트업을 키우는 프로그램', // Samsung Electronics Co., Ltd. (C-Lab)
  '0014V00001zm927QAA': '나이 든 사람을 돕는 기술 스타트업과 투자자를 잇는 곳', // AgeTech Collaborative from AARP
  '0013A00001ZWmiIQAT': '전자제품을 설계하고 시험할 때 쓰는 측정 장비 회사', // Keysight Technologies
  '0013A00001egyetQAA': '건물 · 자동차 유리와 화학 제품을 만드는 일본 회사', // AGC Inc.
  '0013A00001a1xpVQAQ': '자동차의 브레이크 · 핸들 쪽 부품을 만드는 한국 회사', // HL Mando
  '001Pp00000TCCXnIAP': '리눅스 같은 공개 소프트웨어를 다루는 IBM 계열 회사', // Red Hat, LLC
  '0013A00001eh4zMQAQ': '자동차를 해킹에서 지키는 보안 기술을 만드는 한국 회사', // Autocrypt
  '0013000001KaMX9AAN': '시험 · 측정 장비와 사이버 보안 제품을 만드는 회사', // Rohde & Schwarz USA, Inc.
  '0013A00001Uat3AQAR': '스스로 달리는 개인용 자동차를 개발하는 미국 회사', // Tensor
  '0013A00001eZORvQAO': '말을 알아듣고 대답하는 음성 AI를 만드는 회사', // SoundHound AI
  '0014V000046OAeSQAW': '기기끼리 주고받는 정보를 암호로 지키는 프로그램 회사', // wolfSSL
  '0014V00003Q4fMKQAZ': 'AI 계산을 맡는 전용 칩을 만드는 한국 회사', // Mobilint, Inc.
  '001Pp00001TsDyNIAV': '공장 · 창고에서 일하는 사람 모양 로봇을 만드는 회사', // Agility
  '0014V000036qWHHQA2': '보고 듣고 느끼며 배우는 로봇을 만드는 독일 회사', // Neura Robotics GmbH (12/31에 회사 누리집을 읽고 쓴 줄)
  '0014V00003spzKMQAY': '기기 안에서 바로 도는 가벼운 AI를 만드는 회사', // Aizip
  '001Pp00001FYrLkIAL': '사람 손을 닮은 로봇 손과 사람 모양 로봇을 만드는 회사', // Sharpa
  '0013A00001aJRYBQA4': '기기 안에서 AI를 돌리는 칩을 만드는 회사', // Kneron, Inc.
  '001Pp00000f7N0QIAU': '사진 · 영상에 눈에 안 보이는 표시를 넣는 기술 회사', // Steg.AI
  '001Pp00001Mgyp6IAB': '사람 모양 로봇을 만드는 중국 회사', // AgiBot Innovation (Shanghai) Technology Co., Ltd.
  '0013A00001eYtNpQAK': '네 발 로봇 개와 사람 모양 로봇을 만드는 중국 회사', // YuShu Technology Co., Ltd. (Unitree)
  '0014V00003wZCxsQAG': '로봇 같은 기기 안에서 AI를 돌리는 칩을 만드는 한국 회사', // DEEPX
  '0014V00003pRZRAQA4': '데이터와 클라우드를 지키는 보안 제품도 만드는 회사', // Thales
  '0014V00002JIoW4QAL': '인터넷에 연결된 기기의 보안 구멍을 찾아 주는 회사', // Finite State
  '0013000001KYVV1AAP': '귀를 막지 않는 이어폰 · 헤드폰을 만드는 회사', // Shokz
  '0013000001KaMQIAA3': '스마트폰 · 집 안 기기 · 자동차용 칩을 만드는 회사', // MediaTek
  '0013000000I9Hc8AAF': 'BMW · 미니 · 롤스로이스를 거느린 자동차 회사', // BMW of North America, LLC
  '0013000001KaM7tAAF': '컴퓨터의 두뇌 칩과 그래픽 칩을 만드는 미국 회사', // Advanced Micro Devices, Inc.
  '001Pp00000gSqMrIAK': '서울과 세종에 캠퍼스가 있는 대학교', // Korea University
  '001Pp00002JbT3wIAF': '로봇과 로봇을 움직이는 AI를 만드는 중국 회사', // Simplexity Robotics
  '00130000008RshUAAS': '블루투스 같은 무선 통신 칩을 만드는 노르웨이 회사', // Nordic Semiconductor
  '001Pp00000It00EIAR': '커튼 · 문 잠금 · 스위치를 움직이는 집 안 기기 회사', // SwitchBot. Inc.
  '0013000000FTWxJAAX': '반도체 칩을 만드는 네덜란드 회사', // NXP Semiconductors. 누리집이 열리지 않아 미국 증권거래위원회에 올라온 회사 등록 정보로 확인했다
};

// CES 자료에는 그 부스 번호가 없는 회사. 앱에 든 차례에 없어도 둔다: 폰에 넣은 동선이 들를 수 있다. 회사 id로 찾을 수 없어 부스 번호로 찾는다(위와 같은 날 · 같은 방법으로 쓴 줄).
// 이름으로 찾지 않는다: 폰에 넣은 동선(R85)은 같은 회사를 다른 말로 적을 수 있다(「IonQ」 · 「IonQ 연습」). 부스 번호는 동선에 적는 꼴 그대로다.
const BY_BOOTH = {
  'FT-04@FONT': '양자컴퓨터를 만드는 회사', // IonQ
  'FL-11@FONT': INTROS['001Pp00000fAaSWIA0'], // Multiverse Computing
  'FL-14@FONT': '날씨가 나빠도 앞을 보는 자동차용 감지기를 만드는 회사', // Teradar
  '35335@LVCC_S2': '대전에 있는 종합대학교', // 충남대학교
  '40008l@LVCC_S3': '공장 로봇과 공장 기계의 제어 장치를 만드는 일본 회사', // FANUC
  '54123r@VEN_AD': '얼굴의 작은 움직임으로 기기를 다루는 이어폰 회사', // Naqi Logix
  'CP-1035a@LVCC_CP': INTROS['0013000000FTWxJAAX'], // NXP(CP136과 다른 자리)
};

// 낱말에 붙은 괄호 앞뒤에서 줄이 갈리지 않게 한다: 좁은 화면 · 큰 글자에서 「칩 / (반도체)을」이나 「칩(반도체) / 을」이 되지 않는다(보이지 않는 이음 글자).
const held = (line) => (line || '').replace(/(\S)\(/g, '$1\u2060(').replace(/\)(?=\S)/g, ')\u2060');
export const introOf = (id) => held(INTROS[id]);
export const introIds = () => Object.keys(INTROS);
export const introBooths = () => Object.keys(BY_BOOTH);

// 정류장(동선의 한 줄)이 어느 회사인가: 그 부스에 회사가 하나면 그 회사, 여럿이 같이 쓰면 이름의 첫 낱말이 든 회사가 딱 하나일 때만. 아니면 null(짐작하지 않는다).
// list는 그 부스의 전시사 줄들([id, 이름, …]).
export function companyAt(name, list) {
  if ((list || []).length < 2) return list?.[0] || null;
  const word = String(name || '').trim().split(/\s+/)[0].toLowerCase();
  const hit = word.length > 1 ? list.filter((r) => String(r[1]).toLowerCase().includes(word)) : [];
  return hit.length === 1 ? hit[0] : null;
}

// 정류장의 한 줄 소개. 회사를 알면 그 회사의 줄, 그 부스가 자료에 아예 없으면 부스 번호로 찾은 줄. 여럿이 같이 쓰는 부스라 어느 회사인지 모르면 비운다.
export function stopIntro(name, list, booth) {
  const firm = companyAt(name, list);
  return firm ? introOf(firm[0]) : list?.length ? '' : held(Object.hasOwn(BY_BOOTH, booth) ? BY_BOOTH[booth] : '');
}
