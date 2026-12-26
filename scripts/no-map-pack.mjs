// 지도 묶음(공식 플로어플랜, 저작권 자료)이 git에 들어 있으면 멈춘다. 공개 레포이고 web/의 파일은 그대로 공개판이 된다.
// CI(.github/workflows/pages.yml)가 맨 먼저 돌린다. .gitignore를 넘겨 억지로 넣은 것(git add -f)도 잡는다.
// 이름으로 한 번, 내용으로 한 번 본다: 이름을 바꿔 넣은 묶음도 잡는다.
// 쓰는 법: node scripts/no-map-pack.mjs [저장소 폴더]
import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

// 파일 이름들 가운데 지도 묶음. 어느 폴더에 있든, 큰 글자로 적었든 같다.
export const packsIn = (files) => files.filter((f) => /(^|\/)map-pack\.(json|gz)$/i.test(f));

export const BIG_GZ = 1024 * 1024; // web/에 이보다 큰 압축 파일은 두지 않는다(진짜 묶음은 수십 MB다)
const isGz = (b) => b.length > 2 && b[0] === 0x1f && b[1] === 0x8b;
// 풀어 둔 묶음의 꼴: [4바이트: 머리의 길이][머리 JSON: layers · sources · index …] (web/mappack.js)
const isRaw = (b) => {
  if (b.length < 8 || b[4] !== 0x7b) return false;
  const n = b.readUInt32LE(0);
  if (n < 2 || 4 + n > b.length) return false;
  try { const o = JSON.parse(b.toString('utf8', 4, 4 + n)); return !!(o.layers && o.sources && o.index); } catch { return false; }
};
// 파일 하나의 내용이 지도 묶음인가. 맞으면 까닭 한 줄, 아니면 ''.
export function packLike(name, body) {
  if (isGz(body)) {
    if (/^web\//i.test(name) && body.length > BIG_GZ) return `web/의 큰 압축 파일 ${(body.length / 1e6).toFixed(1)}MB`;
    let open = null;
    try { open = gunzipSync(body, { maxOutputLength: 1 << 30 }); } catch { return ''; }
    return isRaw(open) ? '압축을 풀면 지도 묶음이다' : packLike('', open);
  }
  if (isRaw(body)) return '풀어 둔 지도 묶음이다';
  // 묶음을 품은 지도 HTML: 표시만 적힌 코드 · 문서는 두고, 표시가 든 HTML과 표시 뒤에 압축한 글(base64의 H4sI)이 이어지는 파일만 잡는다.
  const at = body.indexOf('id="payload"');
  if (at < 0) return '';
  const html = /\.html?$/i.test(name) || /^\s*(<!--[\s\S]*?-->\s*)?<(!doctype html|html)\b/i.test(body.toString('utf8', 0, 2000).replace(/^\uFEFF/, ''));
  return html || /id="payload"[^>]*>\s*H4sI/.test(body.toString('latin1')) ? '지도 묶음을 품은 HTML이다' : '';
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = process.argv[2] || '.';
  const files = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 }).split('\0').filter(Boolean);
  const named = new Set(packsIn(files));
  const found = files.flatMap((f) => {
    if (named.has(f)) return [f];
    const at = join(root, f), st = lstatSync(at, { throwIfNoEntry: false });
    const why = st?.isFile() ? packLike(f, readFileSync(at)) : ''; // 지운 파일 · 링크 · 다른 저장소는 볼 내용이 없다
    return why ? [`${f} (${why})`] : [];
  });
  if (found.length) {
    console.error(`지도 묶음이 git에 들어 있다. 저작권 자료라 공개 레포에 두지 않는다: ${found.join(' · ')}`);
    process.exit(1);
  }
  console.log(`git에 지도 묶음이 없다 (파일 ${files.length}개의 이름과 내용을 봤다)`);
}
