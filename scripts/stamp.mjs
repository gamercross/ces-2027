// 지은 것(dist)에 판 이름을 찍고, 서비스 워커가 담아 둘 파일 목록을 채운다.
// 쓰는 법: node scripts/stamp.mjs dist
// 판 이름 = 자료 받은 날짜 + 커밋 앞 일곱 글자. 자료나 코드가 바뀌면 판 이름이 바뀌고 폰이 새로 담는다.
// 담아 둘 파일마다 지문(scripts/sums.mjs)도 찍는다. 서비스 워커는 받은 파일의 지문이 다르면 그 판의 것이 아니라고 보고 담지 않는다.
// 이 배포에 지도 묶음(map-pack.json)이 실려 있는지도 여기서 적는다(web/mappack.js의 HERE). 그래서 묶음의 두 파일은 찍기 앞에 놓는다.
// 이 뒤에 dist의 파일을 고치면 지문이 어긋나 폰이 담지 못한다: 찍기는 맨 끝에 한다.

import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { sumOf } from './sums.mjs';

const dist = process.argv[2] || 'dist';

async function walk(dir, base = '') {
  const out = [];
  for (const entry of await readdir(join(dir, base), { withFileTypes: true })) {
    const rel = base ? `${base}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...await walk(dir, rel));
    else out.push(rel);
  }
  return out;
}

const meta = await readFile(join(dist, 'data/meta.json'), 'utf8').then(JSON.parse, () => null);
const sha = (process.env.GITHUB_SHA || '').slice(0, 7) || `local${Date.now().toString(36)}`;
const version = `${meta?.v || 'nodata'}-${sha}`;
await writeFile(join(dist, 'version.json'), JSON.stringify({ v: version, data: meta?.v || null, built: new Date().toISOString().replace(/\.\d+Z$/, 'Z') }));

// 보드와 테스터 안내는 앱이 아니다. 첫 화면을 가볍게 두려고 미리 담지 않는다 (web/sw.js의 OUTSIDE와 같은 곳).
const OUTSIDE = ['board/', 'testers/'];
// 누를 때만 받는 것(폰 안 받아쓰기 모델의 실행기, 15MB쯤)은 미리 담지 않는다 (web/sw.js의 LAZY와 같은 곳). QR 읽기(vendor/jsqr/, 260KB)는 인터넷 없이 현장에서 쓰도록 미리 담는다(12/8).
// 번역 시험 쪽(lab/)과 그 단어 사전도 미리 담지 않는다: 그 쪽에서 "받기"를 눌러야 담는다.
const LAZY = ['vendor/speech/', 'data/logos.json', 'lab/', 'vendor/translate/'];
// 지도 묶음(수십 MB)과 그 이름표도 미리 담지 않는다: 층 지도를 열 때 받아 다른 담음에 둔다(web/mappack.js).
const pack = await readFile(join(dist, 'map-pack.json'), 'utf8').then(JSON.parse, () => null);
const PACK = pack ? ['map-pack.json', pack.file] : [];
// 이름표와 파일이 어긋난 채 나가면 폰이 열 때마다 받고 버린다(web/mappack.js의 shipSum). 여기서 멈춘다.
if (pack) {
  const body = await readFile(join(dist, pack.file));
  if (body.length !== pack.bytes || (pack.id && !createHash('sha256').update(body).digest('hex').startsWith(pack.id))) throw new Error(`map-pack.json의 크기나 지문이 ${pack.file}와 다르다`);
}
const packJs = join(dist, 'mappack.js');
const packSrc = await readFile(packJs, 'utf8');
if (!packSrc.includes("'__MAP_PACK__'")) throw new Error('mappack.js에 채울 자리가 없다 (이미 찍었거나 꼴이 바뀌었다)');
await writeFile(packJs, packSrc.replace("'__MAP_PACK__'", pack ? "'yes'" : "'no'"));
const files = (await walk(dist))
  .filter((f) => f !== 'sw.js' && !f.startsWith('.') && !PACK.includes(f) && !OUTSIDE.some((dir) => f.startsWith(dir)) && !LAZY.some((dir) => f.startsWith(dir)))
  .sort();
const list = ['./', ...files];
const swPath = join(dist, 'sw.js');
const sw = await readFile(swPath, 'utf8');
if (!sw.includes("'__VERSION__'") || !sw.includes('/*__FILES__*/') || !sw.includes('/*__SUMS__*/')) throw new Error('sw.js에 채울 자리가 없다 (이미 찍었거나 꼴이 바뀌었다)');
const sums = await Promise.all(list.map(async (f) => sumOf(await readFile(join(dist, f === './' ? 'index.html' : f)))));
await writeFile(swPath, sw.replace("'__VERSION__'", JSON.stringify(version)).replace('/*__FILES__*/', list.map((f) => JSON.stringify(f)).join(', ')).replace('/*__SUMS__*/', sums.map((x) => JSON.stringify(x)).join(', ')));
console.log(`판 이름 ${version} · 담아 둘 파일 ${list.length}개 · 지문 ${sums.length}개${pack ? ' · 지도 묶음이 실린 배포' : ''}`);
