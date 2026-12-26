// 명함 QR에서 읽은 글을 "만난 사람" 칸으로 나눈다. 화면과 따로 두어 Node에서도 시험한다(scripts/smoke.mjs).
// 읽는 꼴: vCard(BEGIN:VCARD, 2.1 · 3.0 · 4.0) · MECARD · 주소 하나 · 그 밖의 글.
// 넣는 칸: 이름 · 회사 · 직함 · 메일 · 링크 · 메모. 전화 · 집 주소 · 생일 · 사진은 넣지 않는다(있었다는 것만 dropped로 알린다).
// 폰 밖으로 보내지 않는다. 이 파일은 글자만 다룬다.

import { NICK_MAX, NOTE_MAX, parseScan } from './people.js';

export const TITLE_MAX = 60;
export const EMAIL_MAX = 120;
const COMPANY_MAX = 80;

const clip = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const EMAIL = /^[^\s@<>"(),;:]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/;
export const cleanEmail = (v) => { const s = clip(String(v ?? '').replace(/^mailto:/i, ''), EMAIL_MAX); return EMAIL.test(s) ? s : ''; };

// 이름 두 조각을 잇는다. 한글이면 성 · 이름을 붙여 쓰고(이재엽), 아니면 이름 성(Jaeyeup Lee).
const HANGUL = /[ㄱ-힝]/;
function joinName(family, given) {
  const f = clip(family, 40), g = clip(given, 40);
  if (!f || !g) return f || g;
  return HANGUL.test(f + g) ? `${f}${g}` : `${g} ${f}`;
}

// 주소 하나를 링크로. http는 https로 한 번 바꿔 본다(명함 QR에 http로 적은 것이 많다). 안 되면 null.
function linkOf(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return null;
  let r = parseScan(s, 'github');
  if (!r.ok && /^http:\/\//i.test(s)) r = parseScan(s.replace(/^http:/i, 'https:'), 'github');
  // 아이디만 적힌 것은 어느 쪽 것인지 몰라 링크로 보지 않는다.
  return r.ok && r.link.url && /[./]/.test(s) ? r.link : null;
}

// ---- vCard ----
// 접힌 줄(다음 줄이 빈칸 · 탭으로 시작)을 펴고, 2.1의 quoted-printable 줄 끝(=)도 잇는다.
function vcardLines(text) {
  const raw = text.replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  for (const line of raw) {
    if (/^[ \t]/.test(line) && out.length) out[out.length - 1] += line.slice(1);
    else if (out.length && /QUOTED-PRINTABLE/i.test(out[out.length - 1].split(':')[0]) && out[out.length - 1].endsWith('=')) out[out.length - 1] = out[out.length - 1].slice(0, -1) + line;
    else out.push(line);
  }
  return out.filter(Boolean);
}

function qpDecode(s) {
  const bytes = [];
  for (let i = 0; i < s.length; i += 1) {
    if (s[i] === '=' && /^[0-9A-Fa-f]{2}$/.test(s.slice(i + 1, i + 3))) { bytes.push(parseInt(s.slice(i + 1, i + 3), 16)); i += 2; } else bytes.push(...new TextEncoder().encode(s[i]));
  }
  try { return new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(bytes)); } catch { return s; }
}

// 값 안의 \n \, \; \\ 를 푼다. 쌍반점으로 나눈 조각(N · ORG)은 나눈 뒤에 푼다.
const unescape = (s) => s.replace(/\\([nN,;:\\])/g, (_, c) => (c === 'n' || c === 'N' ? ' ' : c));
// 앞에 \가 없는 쌍반점에서만 나눈다. 뒤돌아보기 정규식은 쓰지 않는다: iOS 16.4 아래의 사파리는 그 글이 든 파일을 통째로 못 읽어 「내 기록」까지 안 뜬다.
const cutSemi = (s) => s.replace(/\\;/g, '\u0001').split(';').map((x) => x.replace(/\u0001/g, '\\;'));
const splitSemi = (s) => cutSemi(s).map(unescape);

function parseVcard(text) {
  const f = { nick: '', company: '', title: '', email: '', links: [], note: '' };
  const dropped = new Set();
  const notes = [];
  let fn = '', n = '', appCard = '';
  for (const line of vcardLines(text)) {
    const at = line.indexOf(':');
    if (at < 0) continue;
    const head = line.slice(0, at);
    let value = line.slice(at + 1);
    const [nameWithGroup, ...params] = head.split(';');
    const name = nameWithGroup.split('.').pop().toUpperCase();
    if (params.some((p) => /QUOTED-PRINTABLE/i.test(p))) value = qpDecode(value);
    if (params.some((p) => /^ENCODING=B$|^ENCODING=BASE64$/i.test(p)) && name !== 'PHOTO' && name !== 'LOGO') continue;
    switch (name) {
      case 'FN': fn ||= unescape(value); break;
      case 'N': n ||= value; break;
      case 'ORG': f.company ||= clip(splitSemi(value).filter(Boolean)[0], COMPANY_MAX); break;
      case 'TITLE': f.title ||= clip(unescape(value), TITLE_MAX); break;
      case 'ROLE': if (!f.title) f.title = clip(unescape(value), TITLE_MAX); break;
      case 'EMAIL': f.email ||= cleanEmail(unescape(value)); break;
      case 'URL': case 'X-SOCIALPROFILE': case 'IMPP': {
        // 우리 앱 명함을 담은 연락처(cardcode.js의 vcard)는 그 명함 주소로 통째로 받는다.
        if (/^https?:\/\/\S*#card=\d{20,}$/.test(unescape(value).trim())) { appCard ||= unescape(value).trim(); break; }
        const link = linkOf(unescape(value));
        if (link) f.links.push(link); else if (name === 'URL' && value.trim()) notes.push(unescape(value).trim());
        break;
      }
      case 'NOTE': notes.push(unescape(value)); break;
      case 'TEL': dropped.add('전화'); break;
      case 'ADR': case 'LABEL': dropped.add('주소'); break;
      case 'BDAY': case 'ANNIVERSARY': dropped.add('생일'); break;
      case 'PHOTO': case 'LOGO': dropped.add('사진'); break;
      default: break;
    }
  }
  if (n) { const [family = '', given = ''] = splitSemi(n); f.nick = clip(joinName(family, given), NICK_MAX); }
  if (!f.nick && fn) f.nick = clip(fn, NICK_MAX);
  // FN이 더 길면(가운데 이름 · 호칭) FN을 쓴다. 다만 이름 칸 길이 안에서.
  if (fn && clip(fn, NICK_MAX).length > f.nick.length) f.nick = clip(fn, NICK_MAX);
  f.note = clip(notes.join(' · '), NOTE_MAX);
  return { f, dropped: [...dropped], appCard };
}

// ---- MECARD (일본 docomo 꼴, QR 명함에 흔함): MECARD:N:Lee,Jaeyeup;ORG:…;EMAIL:…;URL:…;NOTE:…;;
function parseMecard(text) {
  const f = { nick: '', company: '', title: '', email: '', links: [], note: '' };
  const dropped = new Set();
  const notes = [];
  const body = text.replace(/^MECARD:/i, '');
  for (const part of cutSemi(body)) {
    const at = part.indexOf(':');
    if (at < 0) continue;
    const key = part.slice(0, at).trim().toUpperCase();
    const value = part.slice(at + 1).replace(/\\([;:,\\"])/g, '$1');
    if (key === 'N') { const [family = '', given = ''] = value.split(','); f.nick ||= clip(joinName(family, given), NICK_MAX); }
    else if (key === 'NICKNAME' && !f.nick) f.nick = clip(value, NICK_MAX);
    else if (key === 'ORG') f.company ||= clip(value, COMPANY_MAX);
    else if (key === 'TITLE') f.title ||= clip(value, TITLE_MAX);
    else if (key === 'EMAIL') f.email ||= cleanEmail(value);
    else if (key === 'URL') { const link = linkOf(value); if (link) f.links.push(link); else if (value.trim()) notes.push(value.trim()); }
    else if (key === 'NOTE' || key === 'MEMO') notes.push(value);
    else if (key === 'TEL' || key === 'TEL-AV') dropped.add('전화');
    else if (key === 'ADR') dropped.add('주소');
    else if (key === 'BDAY') dropped.add('생일');
  }
  f.note = clip(notes.join(' · '), NOTE_MAX);
  return { f, dropped: [...dropped] };
}

const dedupe = (links) => { const seen = new Set(); return links.filter((l) => !seen.has(l.key) && seen.add(l.key)); };

// 읽은 글 하나를 칸으로 나눈다.
// 돌려주는 것: { text(app-card일 때 명함 주소), kind: 'app-card' | 'vcard' | 'mecard' | 'link' | 'text' | 'empty', fields: { nick, company, title, email, links, note }, dropped: ['전화', …] }
//   app-card(우리 앱 명함 #card=…)는 칸을 나누지 않는다. 받는 쪽(cardkeep.js)이 통째로 남긴다.
export function readCardText(input) {
  const text = String(input ?? '').replace(/^﻿/, '').trim();
  const empty = { nick: '', company: '', title: '', email: '', links: [], note: '' };
  if (!text) return { kind: 'empty', fields: empty, dropped: [] };
  if (/#card=/.test(text) && /^https?:\/\//i.test(text)) return { kind: 'app-card', text, fields: empty, dropped: [] };
  if (/^BEGIN:VCARD/i.test(text)) { const { f, dropped, appCard } = parseVcard(text); if (appCard) return { kind: 'app-card', text: appCard, fields: f, dropped }; return { kind: 'vcard', fields: { ...f, links: dedupe(f.links) }, dropped }; }
  if (/^MECARD:/i.test(text)) { const { f, dropped } = parseMecard(text); return { kind: 'mecard', fields: { ...f, links: dedupe(f.links) }, dropped }; }
  if (/^mailto:/i.test(text)) { const email = cleanEmail(text.split('?')[0]); if (email) return { kind: 'text', fields: { ...empty, email }, dropped: [] }; }
  if (!/\s/.test(text)) {
    const link = linkOf(text);
    if (link) return { kind: 'link', fields: { ...empty, links: [link] }, dropped: [] };
  }
  // 그 밖의 글(전화번호만 · 와이파이 · 아무 글)은 메모로. 전화 · 와이파이 비밀번호는 넣지 않는다.
  if (/^(tel|sms|smsto):/i.test(text)) return { kind: 'text', fields: empty, dropped: ['전화'] };
  if (/^WIFI:/i.test(text)) return { kind: 'text', fields: empty, dropped: ['와이파이'] };
  return { kind: 'text', fields: { ...empty, note: clip(text, NOTE_MAX) }, dropped: [] };
}

// 칸이 하나라도 찼는가(저장할 것이 있나).
export const hasAny = (f) => !!(f && (clip(f.nick, 99) || clip(f.company, 99) || clip(f.title, 99) || cleanEmail(f.email) || f.links?.length || clip(f.note, 999)));
