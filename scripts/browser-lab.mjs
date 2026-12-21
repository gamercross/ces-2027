// 번역 시험 쪽(lab/)을 처음부터 끝까지 돌린다. 진짜 모델은 받지 않는다.
//  ① 가짜 모델로 스무 줄 → 표 · 요약 · 베낄 글
//  ② 받기 길: 시험이 만든 작은 가짜 파일 · 가짜 실행기로 받기 → 인터넷 끊기 → 진짜 길(일꾼의 읽기 · 해독)이 도는지
//  ③ 못 박은 것과 다른 파일은 쓰지 않는다
// 쓰는 법: node scripts/browser-lab.mjs <지은 dist 폴더> [--browser=…] [--shots=…]

import { createHash } from 'node:crypto';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { run } from './lib-browser.mjs';
import { resum } from './sums.mjs';

// 가짜 실행기: 일꾼이 부르는 것만 흉내 낸다. 첫 걸음에 낱말 하나, 다음 걸음에 끝(2)을 고른다.
const STUB = `
export const env = { backends: { onnx: { wasm: {} } } };
export class Tensor { constructor(type, data, dims) { this.data = data; this.dims = dims; } }
export class PreTrainedTokenizer {
  constructor(json) { const f = (text) => ({ input_ids: { dims: [1, text.split(' ').length] } }); f.decode = () => json.word; return f; }
}
export const AutoModelForSeq2SeqLM = { async from_pretrained(id) {
  const base = env.remoteHost + id + '/' + env.remotePathTemplate.replace('{model}/', '');
  for (const name of ['config.json', 'int8/encoder_model.onnx', 'int8/decoder_model_merged.onnx']) {
    if (!(await env.fetch(base + name)).ok) throw new Error('읽지 못했다 ' + name);
  }
  return { sessions: {
    model: { run: async () => ({ last_hidden_state: {} }) },
    decoder_model_merged: { run: async (feed) => { const at = feed.input_ids.dims[1]; const data = new Float32Array(at * 32001); data[(at - 1) * 32001 + (at === 1 ? 5 : 2)] = 1; return { logits: { data } }; } },
  } };
} };
`;

const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
let temp = null;
const kept = {};

async function prepare(dist) {
  temp = await mkdtemp(join(tmpdir(), 'lab-'));
  await cp(dist, temp, { recursive: true });
  for (const p of ['lab/model.json', 'data/speech-model.json', 'sw.js']) kept[p] = await readFile(join(temp, p));
  return temp;
}

await run({ title: '번역 시험 쪽', prepare: async (d) => ({ dist: await prepare(d), cleanup: () => rm(temp, { recursive: true, force: true }) }) }, async (t) => {
  const sumText = (page) => page.locator('#sum').innerText();
  const finished = (page) => page.waitForFunction(() => ['끝', '멈췄다'].includes(document.getElementById('state').textContent));

  // 앞 엔진이 고쳐 둔 것을 되돌린다 (두 엔진이 같은 사본을 쓴다).
  for (const [p, body] of Object.entries(kept)) await writeFile(join(temp, p), body);

  // ① 가짜 모델. 저장소의 값과 상관없이, 정하기 전(approved: false)의 꼴을 만들어 본다.
  await writeFile(join(temp, 'lab/model.json'), JSON.stringify({ ...JSON.parse(kept['lab/model.json']), approved: false }));
  const a = await t.phone();
  await a.page.goto(`${t.url}lab/`);
  await a.page.waitForFunction(() => !document.getElementById('run').disabled);
  t.check(await a.page.isDisabled('#get') && await a.page.isDisabled('#real'), '정하기 전(approved: false)에는 받기 · 진짜 모델을 누를 수 없다');
  await a.page.click('#run');
  await finished(a.page);
  const sum = await sumText(a.page);
  t.check(await a.page.locator('#rows tr').count() === 20, '표에 스무 줄이 있다');
  t.check(/가짜 모델/.test(sum) && /처음 여는 시간 \d/.test(sum) && /20\/20줄/.test(sum) && /받은 크기 0\.0MB · 폰에 있는 것/.test(sum) && /선과 견주지 않는다/.test(sum), '요약: 처음 여는 시간 · 가운데값 · 받은 크기, 가짜 값은 선과 견주지 않는다');
  const text = await a.page.inputValue('#text');
  t.check(text.split('\n').filter((l) => /^\d+\t/.test(l)).length === 20, '베낄 글에 스무 줄이 있다');
  t.check(await a.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '390 폭에서 옆으로 넘치지 않는다');
  await t.shot(a.page, 'lab-fake');
  await a.page.click('#copy');
  await a.page.reload();
  await a.page.waitForFunction(() => document.getElementById('rows').children.length === 20);
  t.check(true, '쪽을 다시 열어도 지난 결과가 남는다');
  await a.page.evaluate(() => { const r = JSON.parse(localStorage.getItem('ces2027.labRun.v1')); r.done = false; r.rows.length = 7; localStorage.setItem('ces2027.labRun.v1', JSON.stringify(r)); });
  await a.page.reload();
  await a.page.waitForFunction(() => /꺼졌다 \(7줄까지\)/.test(document.getElementById('sum').textContent));
  t.check(true, '돌리다 쪽이 꺼지면 다음에 몇 줄까지였는지 보인다');

  // ② 받기 길: 작은 가짜 파일로 approved를 켠다.
  const model = JSON.parse(await readFile(join(temp, 'lab/model.json'), 'utf8'));
  const speech = JSON.parse(await readFile(join(temp, 'data/speech-model.json'), 'utf8'));
  model.approved = true;
  model.host = `${t.url}hf/`;
  const put = async (path, body) => {
    await mkdir(dirname(join(temp, path)), { recursive: true });
    await writeFile(join(temp, path), body);
    return { bytes: Buffer.byteLength(body), sha256: sha(body) };
  };
  for (const f of model.files) Object.assign(f, await put(`hf/${model.id}/resolve/${model.revision}/${f.name}`, `가짜 ${f.name}`));
  for (const f of model.tokenizer.files) Object.assign(f, await put(model.tokenizer.dir + f.name, JSON.stringify({ word: '가짜답' })));
  for (const f of speech.runtime.files) if (!f.notice) Object.assign(f, await put(speech.runtime.dir + f.name, f.name === speech.runtime.entry ? STUB : 'x'));
  await put('lab/model.json', JSON.stringify(model));
  await put('data/speech-model.json', JSON.stringify(speech));
  // 지은 뒤에 고친 파일은 sw.js의 지문도 같이 바꿔야 서비스 워커가 담는다 (scripts/sums.mjs).
  await writeFile(join(temp, 'sw.js'), resum(await readFile(join(temp, 'sw.js'), 'utf8'), { 'data/speech-model.json': JSON.stringify(speech) }));

  const b = await t.phone();
  await b.page.goto(`${t.url}lab/`);
  await b.page.waitForFunction(() => !document.getElementById('get').disabled);
  await b.page.click('#get');
  await b.page.waitForFunction(() => !document.getElementById('real').disabled || /멈췄다/.test(document.getElementById('state').textContent));
  t.check(await b.page.isChecked('#real'), `받기가 끝나면 진짜 모델 칸이 켜진다 (${await b.page.textContent('#state')})`);
  // 인터넷을 끊고 쪽을 다시 연다 (서비스 워커가 담음에서 준다).
  await b.page.waitForFunction(() => navigator.serviceWorker.controller);
  t.net.up = false;
  await b.page.reload();
  await b.page.waitForFunction(() => document.getElementById('real')?.checked, null, { timeout: 15000 }).catch(() => {});
  t.check(await b.page.locator('#real').isChecked().catch(() => false), '인터넷을 끊고 다시 열어도 시험 쪽이 열리고 진짜 모델이 켜져 있다');
  await b.page.click('#run');
  await finished(b.page);
  const off = await sumText(b.page);
  t.check(/진짜 모델/.test(off) && /받는 데 \d/.test(off) && /20\/20줄/.test(off) && /숫자 선: 통과/.test(off) && (await b.page.locator('#rows tr').first().innerText()).includes('가짜답'), `끊은 채로 일꾼이 담음만 읽고 스무 줄을 푼다 (${off.replace(/\n/g, ' / ').slice(0, 200)})`);
  await t.shot(b.page, 'lab-real-stub');
  t.net.up = true;
  await b.page.click('#drop');
  await b.page.waitForFunction(() => document.getElementById('state').textContent === '지웠다');
  t.check(await b.page.isDisabled('#real') && !(await b.page.evaluate(() => caches.has('ces2027keep-lab-v1'))), '지우면 담음이 없어진다');

  // ③ 못 박은 것과 다른 파일
  await writeFile(join(temp, `hf/${model.id}/resolve/${model.revision}/config.json`), `다른 것 ${model.files[0].name}`.slice(0, model.files[0].name.length + 3));
  await b.page.click('#get');
  await b.page.waitForFunction(() => /받다 멈췄다/.test(document.getElementById('state').textContent));
  t.check(await b.page.isDisabled('#real'), `못 박은 것과 다르면 담지 않고 진짜 모델을 켜지 않는다 (${await b.page.textContent('#state')})`);
});
