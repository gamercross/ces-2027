// 가기 전 챙길 것: 기본 목록(공개판 22줄)과 내 목록(JSON) 검사 · 남은 수 셈.
// 화면과 따로 두어 첫 화면(남은 수 한 줄)과 Node 시험(scripts/smoke.mjs)이 함께 쓴다.

export const MAX_PREP_BYTES = 100 * 1024;
export const MAX_PREP_ROWS = 200;
export const MORE_CLAMP = 120;

export const DEFAULT_PREP = {
  "이름": "가기 전 챙길 것",
  "묶음": [
    {
      "id": "hae",
      "제목": "해 두고 가기",
      "줄": [
        { "id": "linkedin", "글": "링크드인 다듬기", "더": "하는 일을 한 줄로. 만난 사람이 가장 먼저 봐요." },
        { "id": "qr-wall", "글": "폰 배경화면을 링크드인 QR로", "더": "다른 폰으로 한 번 찍어 봐요." },
        { "id": "goal", "글": "목표 숫자 둘 정하기", "더": "링크드인 친구 몇 명, 대화 몇 명." },
        { "id": "intro", "글": "영어 자기소개 30초, 소리 내어 연습", "더": "배경과 목표를 짧게. 물어볼 말도 몇 줄 골라 둬요." },
        { "id": "pick", "글": "볼 회사 고르기", "더": "이 앱 지도에서 ★를 눌러요. 혁신상 받은 곳과 작년에 없던 것부터." },
        { "id": "trans", "글": "번역 앱 받아 두기 (와이파이에서)", "더": "아이폰 「번역」에 한국어와 영어를 받고 기기 내 모드를 켜요. 구글 번역은 예비로." },
        { "id": "gmap", "글": "구글맵에 라스베이거스 지도 받아 두기", "더": "전시장은 인터넷이 잘 안 돼요." },
        { "id": "airplane", "글": "비행기 모드로 5분 시험", "더": "이 앱 지도와 명함 · 번역 앱 · 구글맵이 열리는지 봐요." }
      ]
    },
    {
      "id": "gabang",
      "제목": "가방에 넣기",
      "줄": [
        { "id": "passport", "글": "여권", "더": "배지를 받을 때도 있어야 해요." },
        { "id": "confirm", "글": "CES 등록 확인서 (폰에 저장)", "더": "인터넷이 안 될 수 있어 화면을 사진으로도 남겨요." },
        { "id": "phone-card", "글": "앱 명함과 링크드인 QR 켜 보기", "더": "인터넷 없이도 열려요." },
        { "id": "gift", "글": "선물용 과자 · 사탕 · 초콜릿", "더": "고기가 든 것은 빼고, 세관에 먹을 것이 있다고 적어요." }
      ]
    },
    {
      "id": "deo",
      "제목": "빠뜨리기 쉬운 것",
      "줄": [
        { "id": "roaming", "글": "로밍이나 eSIM", "더": "" },
        { "id": "adapter", "글": "미국 콘센트 어댑터 (110V, 납작한 두 발)", "더": "한국 충전기는 그대로 안 꽂혀요." },
        { "id": "battery", "글": "보조배터리", "더": "부치는 짐 말고 들고 타는 가방에 넣어요." },
        { "id": "small-bag", "글": "전시장에 멜 작은 가방", "더": "하나가 30 × 43 × 15cm 안. 바퀴 달린 가방은 못 들어가요." },
        { "id": "shoes", "글": "오래 걸어도 편한 신발", "더": "" },
        { "id": "clothes", "글": "겹쳐 입을 겉옷 · 단정한 옷 한 벌", "더": "1월 라스베이거스는 아침저녁이 쌀쌀해요." },
        { "id": "insurance", "글": "여행자 보험", "더": "" },
        { "id": "money", "글": "해외에서 되는 카드와 달러 조금", "더": "" },
        { "id": "medicine", "글": "먹는 약 · 밴드", "더": "감기약, 소화제, 물집 밴드." },
        { "id": "copy", "글": "여권 사본 한 장", "더": "여권과 다른 가방에 넣어요." }
      ]
    }
  ]
};

// 붙여 넣거나 파일로 고른 내 목록 JSON을 살핀다. 모르는 칸(출처 · 비공개 · 만든_이 등)은 버리고 필요한 칸만 남긴다.
export function parsePrepList(raw, byteLength) {
  const text = typeof raw === 'string' ? raw : String(raw ?? '');
  const bytes = typeof byteLength === 'number' ? byteLength : new TextEncoder().encode(text).length;
  if (bytes > MAX_PREP_BYTES) return { ok: false, error: '파일 크기가 100KB를 넘는다. 100KB 안으로 줄여 넣는다.' };
  if (!text.trim()) return { ok: false, error: '붙여 넣은 글이 없다. JSON 목록을 붙여 넣거나 파일을 고른다.' };
  let doc;
  try { doc = JSON.parse(text); } catch { return { ok: false, error: 'JSON 꼴이 아니다. 중괄호와 따옴표를 다시 본다.' }; }
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return { ok: false, error: '목록은 JSON 객체({...})여야 한다.' };
  if ('이름' in doc && doc.이름 != null && (typeof doc.이름 !== 'string' || !doc.이름.trim())) {
    return { ok: false, error: '목록의 "이름"이 비어 있거나 글자가 아니다.' };
  }
  if ('판' in doc && doc.판 != null && typeof doc.판 !== 'string') {
    return { ok: false, error: '"판" 칸은 글자여야 한다.' };
  }
  if (!Array.isArray(doc.묶음) || doc.묶음.length === 0) {
    return { ok: false, error: '"묶음"이 없다. 한 묶음 이상 들어 있어야 한다.' };
  }
  const name = typeof doc.이름 === 'string' && doc.이름.trim() ? doc.이름.trim() : DEFAULT_PREP.이름;
  const edition = typeof doc.판 === 'string' ? doc.판.trim() : '';
  const seenGroups = new Set();
  const seenRows = new Set();
  const groups = [];
  let count = 0;
  for (let gi = 0; gi < doc.묶음.length; gi += 1) {
    const g = doc.묶음[gi];
    if (!g || typeof g !== 'object' || Array.isArray(g)) return { ok: false, error: `${gi + 1}번째 묶음의 꼴이 맞지 않는다.` };
    if (typeof g.id !== 'string' || !g.id.trim()) return { ok: false, error: `${gi + 1}번째 묶음에 "id"가 없다.` };
    if (typeof g.제목 !== 'string' || !g.제목.trim()) return { ok: false, error: `${gi + 1}번째 묶음에 "제목"이 없다.` };
    const gid = g.id.trim();
    const gtitle = g.제목.trim();
    if (seenGroups.has(gid)) return { ok: false, error: `묶음 id "${gid}"가 두 번 들어 있다.` };
    seenGroups.add(gid);
    if (!Array.isArray(g.줄)) return { ok: false, error: `"${gtitle}" 묶음에 "줄" 배열이 없다.` };
    const rows = [];
    for (let ri = 0; ri < g.줄.length; ri += 1) {
      const r = g.줄[ri];
      if (!r || typeof r !== 'object' || Array.isArray(r)) return { ok: false, error: `"${gtitle}" 묶음 ${ri + 1}번째 줄의 꼴이 맞지 않는다.` };
      if (typeof r.id !== 'string' || !r.id.trim()) return { ok: false, error: `"${gtitle}" 묶음 ${ri + 1}번째 줄에 "id"가 없다.` };
      const rid = r.id.trim();
      if (seenRows.has(rid)) return { ok: false, error: `줄 id "${rid}"가 두 번 들어 있다.` };
      seenRows.add(rid);
      if (typeof r.글 !== 'string' || !r.글.trim()) return { ok: false, error: `"${gtitle}" 묶음 "${rid}" 줄에 "글"이 없다.` };
      if (r.더 != null && typeof r.더 !== 'string') return { ok: false, error: `"${rid}" 줄의 "더"는 글자여야 한다.` };
      if (r.언제 != null && typeof r.언제 !== 'string') return { ok: false, error: `"${rid}" 줄의 "언제"는 글자여야 한다.` };
      count += 1;
      if (count > MAX_PREP_ROWS) return { ok: false, error: `줄이 ${MAX_PREP_ROWS}개를 넘는다. ${MAX_PREP_ROWS}개까지만 넣을 수 있다.` };
      const clean = { id: rid, 글: r.글.trim() };
      if (typeof r.더 === 'string') clean.더 = r.더.trim();
      if (typeof r.언제 === 'string' && r.언제.trim()) clean.언제 = r.언제.trim();
      rows.push(clean);
    }
    groups.push({ id: gid, 제목: gtitle, 줄: rows });
  }
  if (count === 0) return { ok: false, error: '챙길 줄이 하나도 없다.' };
  const out = { 이름: name, 묶음: groups };
  if (edition) out.판 = edition;
  return { ok: true, doc: out, count };
}

// 저장된 내 목록이 바른 꼴이면 그것을, 아니면 기본 목록을 돌려준다.
export function activePrep(saved) {
  if (!saved || typeof saved !== 'object' || !Array.isArray(saved.묶음) || !saved.묶음.length) return { doc: DEFAULT_PREP, mine: false };
  return { doc: saved, mine: true };
}

// 지금 보이는 줄(목록 + 내가 더한 줄) 가운데 전체 수 · 한 수 · 남은 수를 센다.
export function prepCounts(doc, extra = [], doneMap = {}) {
  let total = 0;
  let done = 0;
  for (const g of doc?.묶음 || []) {
    for (const r of g.줄 || []) {
      total += 1;
      if (doneMap?.[r.id]) done += 1;
    }
  }
  for (const r of extra || []) {
    if (!r?.id || !r?.글) continue;
    total += 1;
    if (doneMap?.[r.id]) done += 1;
  }
  return { total, done, left: Math.max(0, total - done) };
}
