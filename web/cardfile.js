// 명함을 파일로(R75): 그림 PNG(앞 · 뒤 1800 × 1000) · 인쇄용 PDF(두 쪽, 90 × 50에 바깥 3mm, 600dpi) · 연락처 파일 · 링크 보내기.
// 모두 폰 안에서 만든다. 어디로도 올리지 않는다.
// 폰마다 파일을 건네는 길이 다르다: ① 폰의 나누기 판 ② 내려받기 ③ 그림을 크게 띄우고 길게 눌러 저장.
// http 주소(같은 와이파이 시험)에는 나누기 판 · 복사가 없다. 없으면 다음 길로 간다.

import { el } from './dom.js';
import { face, faceCanvas, qrOf } from './cardface.js';
import { cardBase, codeIn, fileBase, vcard } from './cardcode.js';

const PNG = 20; // 1mm에 20점 = 1800 × 1000
const DPI = 600 / 25.4;
const BLEED = 3;

const toBlob = (cv, type, q) => new Promise((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error('그림을 만들지 못했어요'))), type, q));
const asFile = (blob, name, type) => { try { return new File([blob], name, { type }); } catch { blob.name = name; return blob; } };

export async function pngFiles(card, lang, qr = qrOf(card)) {
  const name = fileBase(card);
  const out = [];
  for (const [side, ko] of [['front', '앞'], ['back', '뒤']]) out.push(asFile(await toBlob(faceCanvas(face(card, side, lang, qr), PNG), 'image/png'), `${name}-${ko}.png`, 'image/png'));
  return out;
}

// PDF: 쪽마다 그림 한 장. 종이 크기 96 × 56mm, 자르는 선(TrimBox) 90 × 50mm.
export async function pdfFile(card, lang, qr = qrOf(card)) {
  const jpgs = [];
  for (const side of ['front', 'back']) {
    const cv = faceCanvas(face(card, side, lang, qr), DPI, BLEED);
    jpgs.push({ w: cv.width, h: cv.height, data: new Uint8Array(await (await toBlob(cv, 'image/jpeg', 0.96)).arrayBuffer()) });
  }
  return asFile(new Blob([pdfBytes(jpgs)], { type: 'application/pdf' }), `${fileBase(card)}-인쇄.pdf`, 'application/pdf');
}
export function pdfBytes(jpgs) {
  const enc = new TextEncoder();
  const pt = (mm) => ((mm * 72) / 25.4).toFixed(3);
  const [w, h] = [pt(90 + BLEED * 2), pt(50 + BLEED * 2)];
  const trim = `${pt(BLEED)} ${pt(BLEED)} ${pt(90 + BLEED)} ${pt(50 + BLEED)}`;
  const parts = [], at = [];
  let size = 0;
  const put = (v) => { const b = typeof v === 'string' ? enc.encode(v) : v; parts.push(b); size += b.length; };
  const obj = (n, ...body) => { at[n] = size; put(`${n} 0 obj\n`); for (const b of body) put(b); put('\nendobj\n'); };
  put('%PDF-1.4\n');
  put(new Uint8Array([37, 226, 227, 207, 211, 10]));
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, `<< /Type /Pages /Count ${jpgs.length} /Kids [${jpgs.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`);
  jpgs.forEach((j, i) => {
    const n = 3 + i * 3;
    const draw = `q ${w} 0 0 ${h} 0 0 cm /I Do Q`;
    obj(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /BleedBox [0 0 ${w} ${h}] /TrimBox [${trim}] /Resources << /XObject << /I ${n + 2} 0 R >> >> /Contents ${n + 1} 0 R >>`);
    obj(n + 1, `<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`);
    obj(n + 2, `<< /Type /XObject /Subtype /Image /Width ${j.w} /Height ${j.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${j.data.length} >>\nstream\n`, j.data, '\nendstream');
  });
  const start = size, count = 3 + jpgs.length * 3;
  put(`xref\n0 ${count}\n0000000000 65535 f \n${at.slice(1).map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`);
  const out = new Uint8Array(size);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

export function vcfFile(card, lang, qr = null) {
  return asFile(new Blob([vcard({ ...card, lang }, codeIn(qr?.url), cardBase())], { type: 'text/vcard;charset=utf-8' }), `${fileBase(card)}.vcf`, 'text/vcard');
}

// ---- 건네기 ----
const ua = () => navigator.userAgent || '';
const iphone = () => /iP(hone|ad|od)/.test(ua()) || (/Macintosh/.test(ua()) && navigator.maxTouchPoints > 1);
const inApp = () => /KAKAOTALK|Line\/|Instagram|FBA[NV]|NAVER\(/i.test(ua());
const canShare = (files) => { try { return !!navigator.share && !!navigator.canShare?.({ files }); } catch { return false; } };

function down(file) {
  const url = URL.createObjectURL(file);
  const a = el('a', { href: url, download: file.name, hidden: true });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// 그림을 크게 띄운다: 나누기 판도 내려받기도 없는 폰에서 길게 눌러 사진에 저장한다.
export function showImages(files, words) {
  const urls = files.map((f) => URL.createObjectURL(f));
  const back = document.activeElement;
  // 뒤의 화면은 눌리지도 읽히지도 않게 한다.
  const behind = [...document.body.children].filter((n) => !n.inert && n.tagName !== 'SCRIPT');
  const shut = () => { box.remove(); behind.forEach((n) => { n.inert = false; }); document.removeEventListener('keydown', key, true); urls.forEach((u) => URL.revokeObjectURL(u)); if (back?.isConnected) back.focus({ preventScroll: true }); };
  const key = (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); shut(); } };
  const box = el('div', { class: 'nc-hold', role: 'dialog', 'aria-modal': 'true', 'aria-label': words.hold, tabindex: '-1' },
    el('p', { class: 'nc-hold-say', text: words.hold }),
    urls.map((u, i) => el('img', { src: u, alt: i ? words.back : words.front, width: 1800, height: 1000 })),
    el('button', { class: 'nc-btn', type: 'button', text: words.close, onclick: shut }));
  document.addEventListener('keydown', key, true);
  behind.forEach((n) => { n.inert = true; });
  document.body.append(box);
  box.focus({ preventScroll: true });
}
export const HOLD = {
  ko: { hold: '그림을 길게 눌러 저장해요', front: '명함 앞면', back: '명함 뒷면', close: '닫기' },
  en: { hold: 'Press and hold an image to save it', front: 'Front of the card', back: 'Back of the card', close: 'Close' },
};

// 돌려주는 것: 'shared' · 'cancel' · 'saved' · 'inapp'(앱 안의 창이라 확실하지 않다) · 'hold'(길게 눌러 저장)
export async function give(files, { image = false, words = HOLD.ko } = {}) {
  // 아이폰은 내려받으면 "파일"에 들어가 사진 · 연락처에서 안 보인다. 나누기 판이 먼저다.
  if (iphone() && canShare(files)) {
    try { await navigator.share({ files }); return 'shared'; } catch (e) { if (e?.name === 'AbortError') return 'cancel'; }
  }
  if (image && (iphone() || inApp())) { showImages(files, words); return 'hold'; }
  for (const f of files) { down(f); if (files.length > 1) await new Promise((r) => { setTimeout(r, 350); }); }
  // 카카오톡 같은 앱 안의 창은 파일을 못 받는 때가 있다. 받았다고 말하지 않는다.
  return inApp() ? 'inapp' : 'saved';
}

// 명함 링크를 보낸다. 돌려주는 것: 'shared' · 'cancel' · 'copied' · 'show'(직접 복사하게 보인다)
export async function sendLink(url, title) {
  if (navigator.share) {
    try { await navigator.share({ title, url }); return 'shared'; } catch (e) { if (e?.name === 'AbortError') return 'cancel'; }
  }
  try { await navigator.clipboard.writeText(url); return 'copied'; } catch { /* http 주소에는 없다 */ }
  const box = el('textarea', { readonly: true, style: 'position:fixed;top:0;opacity:0' });
  box.value = url;
  document.body.append(box);
  box.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  box.remove();
  return ok ? 'copied' : 'show';
}
