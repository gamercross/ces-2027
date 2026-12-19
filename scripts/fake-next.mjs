// 시험용 "새 판" (scripts/browser-update.mjs · scripts/browser-mix.mjs · scripts/serve-update.mjs가 쓴다).
//   store.js에 새 이름(export) 하나가 생기고, 화면 조각(views/*.js)이 그 이름을 가져다 쓰고, sw.js · version.json의 판 이름이 바뀐다.
//   옛 store.js와 새 화면 조각이 섞이면 "이름을 못 찾는다"로 화면이 안 열린다. 실제 배포에서 생기는 일과 같다.
// sw.js에 찍힌 지문도 고친 파일에 맞게 바꾼다(안 바꾸면 서비스 워커가 "이 판의 파일이 아니다"로 보고 담지 않는다).
// 쓰는 법: const next = await fakeNext(dist, 1); next.body('/store.js', 옛 내용) → 새 판의 내용. turn마다 새 이름이 다르다.
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { resum } from './sums.mjs';

export async function fakeNext(dist, turn) {
  const base = JSON.parse(await readFile(join(dist, 'version.json'), 'utf8')).v;
  const name = `__next${turn}`;
  const version = `${base}-next${turn}`;
  const change = (path, body) => {
    if (path === '/store.js') return `${body}\nexport const ${name} = true;\n`;
    if (/^\/views\/[^/]+\.js$/.test(path)) return `import { ${name} } from '../store.js';\n${body}`;
    if (path === '/version.json') return String(body).split(base).join(version);
    return body;
  };
  const views = (await readdir(join(dist, 'views'))).filter((f) => f.endsWith('.js')).map((f) => `views/${f}`);
  const changed = {};
  for (const rel of ['store.js', 'version.json', ...views]) changed[rel] = change(`/${rel}`, await readFile(join(dist, rel), 'utf8'));
  const sw = resum((await readFile(join(dist, 'sw.js'), 'utf8')).split(base).join(version), changed);
  return { version, name, body: (path, body) => (path === '/sw.js' ? sw : body == null ? body : change(path, body)) };
}
