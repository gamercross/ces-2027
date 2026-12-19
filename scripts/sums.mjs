// 파일 지문: 내용의 sha256 앞 16글자. 지을 때 scripts/stamp.mjs가 sw.js에 찍고, 서비스 워커(web/sw.js)가 담을 때 같은 셈으로 확인한다.
// 배포 직후에는 서버가 옛 파일과 새 파일을 섞어 줄 수 있다. 지문이 다른 파일은 그 판의 것이 아니다.
import { createHash } from 'node:crypto';

export const sumOf = (body) => createHash('sha256').update(body).digest('hex').slice(0, 16);

// 시험이 "새 판"을 흉내 내며 파일을 고쳐 줄 때 쓴다: sw.js에 찍힌 그 파일들의 지문을 고친 내용의 것으로 바꾼 sw.js 글을 돌려준다.
//   changed = { 'store.js': 고친 내용, 'version.json': 고친 내용, … } (첫 화면 './'는 'index.html'과 같은 내용이라 같이 바뀐다)
export function resum(sw, changed) {
  const files = JSON.parse(`[${(String(sw).match(/const FILES = \[(.*)\];/) || [])[1] || ''}]`);
  const found = String(sw).match(/const SUMS = \[(.*)\];/);
  if (!found) return String(sw);
  const sums = JSON.parse(`[${found[1]}]`);
  for (const [path, body] of Object.entries(changed)) {
    files.forEach((f, i) => { if (f === path || (f === './' && path === 'index.html')) sums[i] = sumOf(body); });
  }
  return String(sw).replace(found[0], () => `const SUMS = [${sums.map((x) => JSON.stringify(x)).join(', ')}];`);
}
