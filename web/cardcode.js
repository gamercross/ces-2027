// 명함의 셈(R75): 적은 것을 다듬고, QR 주소(#card=…)에 담고 되읽고, 연락처 파일(vCard)을 만든다. 화면과 따로 두어 Node에서도 시험한다.
// 명함 내용은 주소의 # 뒤에만 있다. 브라우저는 # 뒤를 서버로 보내지 않는다. 남이 만든 주소라고 보고, 읽은 것은 모두 cleanCard를 거친다.

export const OFFICIAL = 'https://gamercross.github.io/ces-2027/';
export const ACCENTS = [{ k: 'sun', ko: '노랑', en: 'Yellow' }, { k: 'mint', ko: '연두', en: 'Mint' }, { k: 'sky', ko: '하늘', en: 'Sky' }, { k: 'coral', ko: '살구', en: 'Coral' }];
export const ROWS = 6;
// 글자 수 한도. 적는 칸과 남의 주소를 읽을 때가 같은 값을 쓴다.
export const MAX = { nick: 20, nameEn: 40, line: 60, lineEn: 70, y: 7, w: 24, r: 18, mail: 64, phone: 24, site: 100 };
const TAG_KEYS = ['', 'stu', 'job', 'ret', 'mid'];

// ---- 주소 칸 ----
// 링크드인: 프로필 주소(linkedin.com/in/아이디, 앞에 www. · kr. 같은 것이 붙거나 뒤에 ?… 가 붙어도 된다)나 그 끝의 아이디를 받아 프로필 주소로.
// 비어 있으면 '', 틀리면 null. 회사 쪽(linkedin.com/company/…)이나 줄인 주소(lnkd.in)는 받지 않는다.
// 한글 같은 글자가 든 아이디는 QR에 담을 수 있게 % 꼴로 바꾼다. QR 한 장(213바이트)에 못 담게 길면 틀린 것으로 본다.
export const LINKEDIN_MAX = 213;
export function linkedinUrl(input) {
  const s = (input || '').trim();
  if (!s) return '';
  const m = s.match(/^(?:https?:\/\/)?(?:[a-z0-9-]+\.)?linkedin\.com\/(?:mwlite\/)?in\/([^/?#\s]+)(?:[/?#].*)?$/i);
  let id = m ? m[1] : s.replace(/^@/, '');
  try { id = decodeURIComponent(id); } catch { return null; }
  if (!/^[\p{L}\p{N}_-]{3,100}$/u.test(id)) return null;
  const url = `https://www.linkedin.com/in/${encodeURIComponent(id)}`;
  return url.length <= LINKEDIN_MAX ? url : null;
}

// 깃허브: 아이디나 주소를 받아 프로필 주소로.
export function githubUrl(input) {
  const s = (input || '').trim();
  if (!s) return '';
  const m = s.match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([A-Za-z0-9-]{1,39})\/?$/i) || s.match(/^@?([A-Za-z0-9-]{1,39})$/);
  return m ? `https://github.com/${m[1]}` : null;
}

// 디스코드: 주소(discord.gg · discord.com)면 그대로, 아니면 아이디 글자 그대로.
export function discordText(input) {
  const s = (input || '').trim();
  if (!s) return '';
  if (/^https:\/\/(discord\.gg|discord\.com|discordapp\.com)\/[\w\-./?=&%]+$/i.test(s)) return s;
  if (/^https?:\/\//i.test(s)) return null;
  const id = s.replace(/^@/, '');
  return /^[\w.]{2,32}$/.test(id) ? id : null;
}

// 내 사이트: https 주소만. 앞을 빼고 적어도 된다. 아이디 · 비밀번호가 든 주소, 숫자 주소, 점이 없는 이름은 받지 않는다.
export function siteUrl(input) {
  const s = (input || '').trim();
  if (!s) return '';
  if (/\s/.test(s) || /^(?!https:\/\/)[a-z][a-z0-9+.-]*:/i.test(s)) return null;
  let u;
  try { u = new URL(/^https:\/\//i.test(s) ? s : `https://${s}`); } catch { return null; }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return null;
  if (!/^(?:[a-z0-9-]+\.)+[a-z][a-z0-9-]+$/i.test(u.hostname)) return null;
  const url = `https://${u.hostname}${u.pathname === '/' ? '' : u.pathname.replace(/\/$/, '')}${u.search}`;
  return url.length <= MAX.site + 8 ? url : null;
}

export function mailText(input) {
  const s = (input || '').trim();
  if (!s) return '';
  return s.length <= MAX.mail && /^[A-Za-z0-9._%+-]+@(?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,}$/.test(s) ? s : null;
}

export function phoneText(input) {
  const s = (input || '').trim().replace(/\s+/g, ' ');
  if (!s) return '';
  const digits = s.replace(/\D/g, '').length;
  return s.length <= MAX.phone && /^\+?[0-9 ().-]+$/.test(s) && digits >= 7 && digits <= 15 ? s : null;
}

// ---- 다듬기 ----
// 눈에 안 보이는 글자(제어 글자 · 글 방향을 뒤집는 글자 · 폭 없는 글자)를 빼고, 띄어쓰기를 하나로, 길이를 자른다.
const HIDDEN = /[\p{Cc}\p{Cs}\u00ad\u061c\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff\ufff9-\uffff]/gu;
export function tidy(v, n) {
  if (typeof v !== 'string') return '';
  return [...v.slice(0, 4000).replace(HIDDEN, ' ').replace(/\s+/g, ' ').trim()].slice(0, n).join('').trim();
}

// 폰에 남은 명함(옛 꼴 포함)이나 남의 주소에서 읽은 명함을 한 꼴로. 틀린 칸은 빈 칸이 된다.
export function cleanCard(p) {
  const o = p && typeof p === 'object' ? p : {};
  const str = (v) => (typeof v === 'string' ? v.slice(0, 400) : '');
  const path = (Array.isArray(o.path) ? o.path : []).slice(0, ROWS).map((r) => ({
    y: tidy(r?.y, MAX.y), w: tidy(r?.w, MAX.w), r: tidy(r?.r, MAX.r), we: tidy(r?.we, MAX.w), re: tidy(r?.re, MAX.r),
  })).filter((r) => r.w || r.we || r.r || r.re);
  return {
    nick: tidy(o.nick, MAX.nick), tag: TAG_KEYS.includes(o.tag) ? o.tag : '',
    nameEn: tidy(o.nameEn, MAX.nameEn), line: tidy(o.line, MAX.line), lineEn: tidy(o.lineEn, MAX.lineEn), path,
    linkedin: linkedinUrl(str(o.linkedin)) || '', github: githubUrl(str(o.github)) || '', discord: discordText(str(o.discord)) || '',
    site: siteUrl(str(o.site)) || '', mail: mailText(str(o.mail)) || '', phone: phoneText(str(o.phone)) || '', phoneEn: o.phoneEn === true,
    accent: ACCENTS.some((a) => a.k === o.accent) ? o.accent : 'sun', lang: o.lang === 'en' ? 'en' : 'ko',
  };
}

// 영어판에는 전화를 넣지 않는다(처음 보는 사람에게 번호가 가지 않게). 예전의 "영어판에도 넣기"를 켜 둔 명함도 영어판에는 넣지 않는다. 전화는 한국어판에만.
// 화면 · QR · 링크 · 연락처 파일 · 그림이 모두 이 하나를 거친다.
export const edition = (card, lang = card.lang) => (lang === 'en' && card.phone ? { ...card, phone: '' } : card);

// 화면과 파일에 쓰는 연락처. 보이는 글은 늘 주소에서 만든다(글과 주소가 다를 수 없다).
// lang은 이름표의 말, of는 어느 판의 명함인가(받은 명함은 보는 사람의 말과 보여 준 사람의 판이 다를 수 있다).
const last = (url) => { const id = url.split('/').pop(); try { return decodeURIComponent(id); } catch { return id; } };
const LABELS = { linkedin: ['링크드인', 'LinkedIn'], github: ['깃허브', 'GitHub'], discord: ['디스코드', 'Discord'], site: ['사이트', 'Site'], mail: ['메일', 'Email'], phone: ['전화', 'Phone'] };
export function contacts(whole, lang = whole.lang, of = lang) {
  const card = edition(whole, of);
  const at = lang === 'en' ? 1 : 0;
  const one = (kind, shown, href) => ({ kind, label: LABELS[kind][at], shown, href });
  return [
    card.phone && one('phone', card.phone, `tel:${card.phone.replace(/[^\d+]/g, '')}`),
    card.mail && one('mail', card.mail, `mailto:${card.mail}`),
    card.linkedin && one('linkedin', last(card.linkedin), card.linkedin),
    card.github && one('github', last(card.github), card.github),
    card.discord && one('discord', card.discord.replace(/^https:\/\//, ''), /^https:/.test(card.discord) ? card.discord : ''),
    card.site && one('site', card.site.replace(/^https:\/\//, ''), card.site),
  ].filter(Boolean);
}

// ---- 주소에 담기 ----
// 글자: 영문 · 숫자 1바이트, 한글 2바이트(UTF-8은 3바이트), 자주 쓰는 가운뎃점 · 줄표 1바이트, 나머지 3바이트. 칸의 끝은 0.
// 바이트 일곱을 숫자 열일곱으로 적는다: QR은 숫자를 가장 촘촘히 담아서 같은 내용이 영문 꼴보다 작은 QR이 된다.
const SMALL = ['·', '–', '—', '…', '’'];
function putText(out, s) {
  for (let i = 0; i < s.length; i += 1) {
    const c = s.charCodeAt(i);
    const small = SMALL.indexOf(s[i]);
    if (c >= 0x20 && c < 0x7f) out.push(c);
    else if (c >= 0xac00 && c <= 0xd7a3) out.push(0x80 + ((c - 0xac00) >> 8), (c - 0xac00) & 255);
    else if (small >= 0) out.push(0xb0 + small);
    else out.push(0xfe, c >> 8, c & 255);
  }
  out.push(0);
}
function checksum(bytes) {
  let a = 1, b = 0;
  for (const v of bytes) { a = (a + v) % 251; b = (b + a) % 251; }
  return [a, b];
}
const DIGITS = [0, 3, 5, 8, 10, 13, 15, 17]; // 바이트 n개를 적는 숫자 자리 수
function toDigits(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 7) {
    const part = bytes.slice(i, i + 7);
    let v = 0n;
    for (const b of part) v = (v << 8n) | BigInt(b);
    s += v.toString().padStart(DIGITS[part.length], '0');
  }
  return s;
}
function fromDigits(s) {
  const out = [];
  for (let i = 0; i < s.length; i += 17) {
    const part = s.slice(i, i + 17);
    const n = DIGITS.indexOf(part.length);
    if (n < 1) return null;
    let v = BigInt(part);
    if (v >> BigInt(n * 8)) return null;
    const bytes = new Array(n);
    for (let k = n - 1; k >= 0; k -= 1) { bytes[k] = Number(v & 255n); v >>= 8n; }
    out.push(...bytes);
  }
  return out;
}

const CODE_MAX = 16000; // 이보다 긴 글은 읽지도 않는다. 칸을 다 채운 "다른 폰으로 옮기기" 링크가 이 안이다
const SITES = [['linkedin', 'https://www.linkedin.com/in/'], ['github', 'https://github.com/'], ['discord', ''], ['site', 'https://'], ['mail', ''], ['phone', '']];
const short = (card, [k, head]) => { const v = card[k].slice(head && card[k] ? head.length : 0); if (k !== 'linkedin') return v; try { return decodeURIComponent(v); } catch { return v; } };

// 명함 → 숫자 글. both면 걸어온 길을 두 말로, 아니면 지금 고른 말로만 담는다.
function pack(card, rows, both) {
  const out = [1, TAG_KEYS.indexOf(card.tag) | (card.lang === 'en' ? 8 : 0) | (ACCENTS.findIndex((a) => a.k === card.accent) << 4) | (both ? 64 : 0) | (card.phoneEn ? 128 : 0)];
  for (const k of ['nick', 'nameEn', 'line', 'lineEn']) putText(out, card[k]);
  for (const s of SITES) putText(out, short(card, s));
  out.push(rows.length);
  for (const r of rows) {
    putText(out, r.y);
    if (both) { putText(out, r.w); putText(out, r.r); putText(out, r.we); putText(out, r.re); } else { const t = rowText(r, card.lang); putText(out, t.w); putText(out, t.r); }
  }
  return toDigits([...out, ...checksum(out)]);
}

// 걸어온 길 한 줄을 그 말로. 그 말로 적은 것이 없으면 다른 말의 것을 쓴다.
export const rowText = (r, lang) => (lang === 'en' ? { y: r.y, w: r.we || r.w, r: r.re || r.r } : { y: r.y, w: r.w || r.we, r: r.r || r.re });

// 담을 수 있는 만큼 담는다: 두 말 다 → 고른 말만 → (칸이 촘촘해져도) 다 → 뒤 줄부터 뺀다. 이름과 연락처는 늘 들어간다.
// QR의 크기는 qr.js의 versionFor가 셈한다. EASY(69칸)까지는 명함 뒤에 작게 있어도 잘 읽히고, MOST(77칸)까지는 화면 가득에서 읽힌다.
// 돌려주는 것: { code, rows: 담은 줄 수, both }
const EASY = 13, MOST = 15;
export function encodeCard(profile, versionFor = () => 1, base = OFFICIAL) {
  const card = edition(cleanCard(profile));
  const head = base.length + 6; // "#card="
  const ok = (code, max) => { const v = versionFor(head, code.length); return v > 0 && v <= max; };
  const all = card.path.length;
  if (card.path.some((r) => (r.we && r.w) || (r.re && r.r))) { const code = pack(card, card.path, true); if (ok(code, EASY)) return { code, rows: all, both: true }; }
  for (let n = all; ; n -= 1) {
    const code = pack(card, card.path.slice(0, n), false);
    if (ok(code, MOST) || n === 0) return { code, rows: n, both: false };
  }
}

// 명함 뒷면의 작은 QR: cells칸 안에 드는 것 가운데 가장 많이 담은 것. 걸어온 길은 다 담거나 다 뺀다(몇 줄만 담지 않는다).
// 그래도 크면 다른 말의 한 줄 → 한 줄 차례로 뺀다. 이름과 연락처는 늘 들어간다(아주 길면 칸이 그만큼 는다).
export function encodeSmall(profile, versionFor, cells, base = OFFICIAL) {
  const card = edition(cleanCard(profile));
  const all = card.path.length;
  const [mine, other] = card.lang === 'en' ? ['lineEn', 'line'] : ['line', 'lineEn'];
  const tries = [
    all && (() => ({ code: pack(card, card.path, true), rows: all, both: true })),
    all && (() => ({ code: pack(card, card.path, false), rows: all, both: false })),
    () => ({ code: pack(card, [], false), rows: 0, both: false }),
    () => ({ code: pack({ ...card, [other]: '' }, [], false), rows: 0, both: false }),
    () => ({ code: pack({ ...card, [other]: '', [mine]: '' }, [], false), rows: 0, both: false }),
  ].filter(Boolean);
  let got = null;
  for (const t of tries) { got = t(); const v = versionFor(base.length + 6, got.code.length); if (v > 0 && v <= EASY && v * 4 + 17 <= cells) break; }
  return got;
}

// 다른 폰으로 옮기는 링크: 두 말 · 전화 · "영어판에도 넣기" · 강조색까지 다 담는다. QR로 만들지 않으므로 길이를 재지 않는다.
export function moveUrl(profile, base = OFFICIAL) {
  const card = cleanCard(profile);
  return cardUrl(pack(card, card.path, true), base);
}

// 숫자 글 → 명함. 한 글자라도 다르거나 잘렸거나 너무 길면 null.
export function decodeCard(code) {
  if (typeof code !== 'string' || code.length > CODE_MAX || !/^\d{20,}$/.test(code)) return null;
  const bytes = fromDigits(code);
  if (!bytes || bytes.length < 16) return null;
  const body = bytes.slice(0, -2);
  const sum = checksum(body);
  if (sum[0] !== bytes[bytes.length - 2] || sum[1] !== bytes[bytes.length - 1] || body[0] !== 1) return null;
  let at = 2;
  const text = () => {
    let s = '';
    for (;;) {
      const b = body[at++];
      if (b === undefined) throw new Error('잘렸어요');
      if (b === 0) return s;
      if (b < 0x7f) s += String.fromCharCode(b);
      else if (b >= 0x80 && b < 0xac) s += String.fromCharCode(0xac00 + ((b - 0x80) << 8) + body[at++]);
      else if (b >= 0xb0 && b < 0xb0 + SMALL.length) s += SMALL[b - 0xb0];
      else if (b === 0xfe) { s += String.fromCharCode((body[at] << 8) | body[at + 1]); at += 2; } else throw new Error('모르는 글자');
    }
  };
  try {
    const flag = body[1];
    const both = !!(flag & 64);
    const raw = { tag: TAG_KEYS[flag & 7] || '', lang: flag & 8 ? 'en' : 'ko', phoneEn: !!(flag & 128), accent: ACCENTS[(flag >> 4) & 3].k };
    for (const k of ['nick', 'nameEn', 'line', 'lineEn']) raw[k] = text();
    for (const [k, head] of SITES) { const v = text(); raw[k] = v ? head + (k === 'linkedin' ? encodeURIComponent(v) : v) : ''; }
    const n = body[at++];
    if (!(n <= ROWS)) return null;
    raw.path = Array.from({ length: n }, () => {
      const r = { y: text(), w: text(), r: text() };
      if (both) { r.we = text(); r.re = text(); }
      return r;
    });
    if (at !== body.length) return null;
    const card = cleanCard(raw);
    return card.nick ? card : null;
  } catch { return null; }
}

// 글 속의 명함 주소(#card=숫자)에서 숫자 글만. 어느 사이트의 주소인지는 보지 않는다: 내용은 # 뒤에만 있고 그 사이트로 가지 않는다.
export const codeIn = (text) => String(text ?? '').slice(0, CODE_MAX + 4000).match(/#card=(\d{20,})\s*$/)?.[1] || '';
export const cardUrl = (code, base = OFFICIAL) => `${base}#card=${code}`;

// 같은 와이파이에서 시험하는 주소(192.168 · 10 · 172.16~31)면 QR도 그 주소로 만든다(공개된 앱이 아직 명함 주소를 모를 때 폰 둘로 시험하려고). 그 밖에는 늘 공개 주소.
export function cardBase(loc = globalThis.location) {
  const h = loc?.hostname || '';
  return /^(192\.168|10\.\d+|172\.(1[6-9]|2\d|3[01]))\.\d+(\.\d+)?$/.test(h) ? `${loc.origin}${loc.pathname.replace(/[^/]*$/, '')}` : OFFICIAL;
}

// ---- 만난 사람에 남길 꼴 (people.js의 링크) ----
export function personOf(card, code) {
  const key = { linkedin: (v) => `linkedin:${v.split('/').pop().toLowerCase()}`, github: (v) => `github:${v.split('/').pop().toLowerCase()}`, discord: (v) => (/^https:/.test(v) ? `discord:${v.replace(/^https:\/\/(discord\.gg\/)?/, '').toLowerCase()}` : `discord:${v.toLowerCase()}`), site: (v) => `web:${v.replace(/^https:\/\//, '').toLowerCase()}` };
  const links = ['linkedin', 'github', 'discord', 'site'].filter((k) => card[k]).map((k) => ({
    kind: k === 'site' ? 'web' : k, url: /^https:/.test(card[k]) ? card[k] : '', key: key[k](card[k]),
    label: k === 'linkedin' ? `linkedin.com/in/${last(card[k])}` : card[k].replace(/^https:\/\//, ''),
  }));
  // 명함 통째: 인터넷 없이 다시 열어 볼 수 있게 숫자 글을 함께 남긴다. 주소를 하나도 안 적은 사람은 이름으로 같은 사람인지 본다(전화는 영어판에 없을 수 있어 맨 뒤에 본다).
  links.push({ kind: 'card', url: cardUrl(code), label: '명함', key: `card:${[card.nick, card.mail || card.nameEn || card.phone].join('|').toLowerCase()}` });
  return { nick: card.nick, links };
}

// ---- 연락처 파일 (vCard 3.0: 아이폰 · 안드로이드가 다 읽는다) ----
const vesc = (s) => String(s).replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
// 한 줄은 75바이트까지. 글자 가운데서 자르지 않는다.
function fold(line) {
  const enc = new TextEncoder();
  let out = '', n = 0;
  for (const ch of line) {
    const w = enc.encode(ch).length;
    if (n + w > 74) { out += '\r\n '; n = 1; }
    out += ch; n += w;
  }
  return out;
}
export function vcard(whole, code = '', base = OFFICIAL) {
  const card = edition(whole);
  const lang = card.lang;
  const path = card.path.map((r) => rowText(r, lang)).map((r) => [r.y, r.w, r.r].filter(Boolean).join(' ')).join('\n');
  const note = [card.line, card.lineEn, path].filter(Boolean).join('\n');
  const lines = ['BEGIN:VCARD', 'VERSION:3.0', `N:;${vesc(card.nick)};;;`, `FN:${vesc(card.nick)}${card.nameEn ? ` (${vesc(card.nameEn)})` : ''}`,
    // 애플 연락처는 FN의 괄호를 안 보여 준다. 다른 이름은 별명 칸에도 넣는다.
    card.nameEn && `NICKNAME:${vesc(card.nameEn)}`,
    card.phone && `TEL;TYPE=CELL:${card.phone.replace(/[^\d+]/g, '')}`, card.mail && `EMAIL;TYPE=INTERNET:${card.mail}`,
    card.linkedin && `URL;TYPE=LinkedIn:${card.linkedin}`, card.github && `URL;TYPE=GitHub:${card.github}`, card.site && `URL:${card.site}`,
    card.discord && (/^https:/.test(card.discord) ? `URL;TYPE=Discord:${card.discord}` : `X-DISCORD:${vesc(card.discord)}`),
    note && `NOTE:${vesc(card.discord && !/^https:/.test(card.discord) ? `${note}\nDiscord ${card.discord}` : note)}`,
    code && `URL;TYPE=Card:${cardUrl(code, base)}`, 'END:VCARD'];
  return `${lines.filter(Boolean).map(fold).join('\r\n')}\r\n`;
}
// 파일 이름에 못 쓰는 글자를 뺀다.
export const fileBase = (card) => `명함-${card.nick.replace(/[\\/:*?"<>|.\s]+/g, '_') || '나'}`;
