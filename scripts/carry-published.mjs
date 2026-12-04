// 받아 둔 전시사 답이 없을 때: 지금 공개된 우리 앱의 전시사 자료를 그대로 이어받는다.
// 2026-12-04부터 짓기(GitHub Actions)는 공식 전시사 사이트에 저절로 묻지 않는다(그 사이트의 robots.txt가 /8_0/ajax를 막는다).
// 그래서 캐시가 비었을 때는 이미 공개해 둔 것을 다시 쓴다. 받은 날짜는 그 자료에 적힌 그대로다(오늘로 바꾸지 않는다).
//
// 쓰는 법: node scripts/carry-published.mjs <쓸 폴더> [공개된 앱의 data 주소]
//   기본 주소는 https://gamercross.github.io/ces-2027/data/ 이고, CES_PUBLISHED로 바꿀 수 있다(시험할 때).
//   넷을 받는다: exhibitors.json · logos.json · search-index.txt · meta.json. 하나라도 못 받거나 꼴이 틀리면 아무것도 쓰지 않고 1로 끝난다.

import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const out = process.argv[2];
const base = (process.argv[3] || process.env.CES_PUBLISHED || 'https://gamercross.github.io/ces-2027/data/').replace(/\/?$/, '/');
if (!out) { console.error('쓰는 법: node scripts/carry-published.mjs <쓸 폴더> [공개된 앱의 data 주소]'); process.exit(2); }

const FILES = ['exhibitors.json', 'logos.json', 'search-index.txt', 'meta.json'];

// 받은 것이 서로 맞는지 본다(다른 판이 섞이거나 잘린 것을 쓰지 않게). 틀리면 까닭을 돌려준다.
export function checkCarried(got) {
  let ex, meta;
  try { ex = JSON.parse(got['exhibitors.json']); meta = JSON.parse(got['meta.json']); JSON.parse(got['logos.json']); } catch { return 'JSON이 아닌 파일이 있다'; }
  if (!Array.isArray(ex.ex) || ex.ex.length === 0) return '전시사가 하나도 없다';
  if (ex.ex.length !== meta.exhibitors) return `전시사 수가 서로 다르다 (exhibitors.json ${ex.ex.length} · meta.json ${meta.exhibitors})`;
  if (typeof meta.fetchedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T/.test(meta.fetchedAt) || ex.fetchedAt !== meta.fetchedAt) return '받은 때가 없거나 서로 다르다';
  if (!got['search-index.txt']) return '찾기 색인이 비었다';
  return '';
}

async function main() {
  const got = {};
  for (const name of FILES) {
    const res = await fetch(base + name, { headers: { 'user-agent': 'ces-2027 build (carry published data)' } });
    if (!res.ok) throw new Error(`${base}${name}: ${res.status}`);
    got[name] = await res.text();
  }
  const wrong = checkCarried(got);
  if (wrong) throw new Error(wrong);
  await mkdir(out, { recursive: true });
  for (const name of FILES) await writeFile(join(out, name), got[name]);
  const meta = JSON.parse(got['meta.json']);
  console.log(`공개된 앱의 자료를 이어받았다: 전시사 ${meta.exhibitors} · 혁신상 표시 ${meta.awards}${meta.awardsFrom ? ` (${meta.awardsFrom} 공식 자료에서 이어받음)` : ''} · 받은 날짜 ${meta.v} · ${base}`);
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  main().catch((e) => { console.error(`공개된 앱의 자료를 이어받지 못했다: ${e.message}`); process.exit(1); });
}
