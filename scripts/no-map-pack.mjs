// 지도 묶음(공식 플로어플랜, 저작권 자료)이 git에 들어 있으면 멈춘다. 공개 레포이고 web/의 파일은 그대로 공개판이 된다.
// CI(.github/workflows/pages.yml)가 맨 먼저 돌린다. .gitignore를 넘겨 억지로 넣은 것(git add -f)도 잡는다.
// 쓰는 법: node scripts/no-map-pack.mjs [저장소 폴더]
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// 파일 이름들 가운데 지도 묶음. 어느 폴더에 있든, 큰 글자로 적었든 같다.
export const packsIn = (files) => files.filter((f) => /(^|\/)map-pack\.(json|gz)$/i.test(f));

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const files = execFileSync('git', ['ls-files', '-z'], { cwd: process.argv[2] || '.', encoding: 'utf8', maxBuffer: 1 << 26 }).split('\0').filter(Boolean);
  const found = packsIn(files);
  if (found.length) {
    console.error(`지도 묶음이 git에 들어 있다. 저작권 자료라 공개 레포에 두지 않는다: ${found.join(' · ')}`);
    process.exit(1);
  }
  console.log(`git에 지도 묶음이 없다 (파일 ${files.length}개를 봤다)`);
}
