// 시험 쪽(lab/)의 번역 일꾼. 2026-11-22에 지운 web/translate-model.worker.js를 되살려 줄였다.
// 일꾼은 바깥에서 받지 않는다: 쪽이 받아 둔 담음(KEEP)에서만 읽는다. 그래서 비행기 모드에서 잰 값이 그대로다.
// fake를 켜면 모델 없이 정해 둔 답을 돌려준다 (길이 도는지만 본다).

const KEEP = 'ces2027keep-lab-v1';
const ROOT = new URL('../', self.location.href);
const PAD = 32000;
const EOS = 2;
const V = 32001;
const TOKENIZER_CONFIG = { tokenizer_class: 'MarianTokenizer', model_max_length: 512, unk_token: '<unk>', eos_token: '</s>', pad_token: '<pad>', clean_up_tokenization_spaces: false };

let fake = null;
let T = null;
let enc = null;
let dec = null;
let src = null;
let tgt = null;

async function cached(url) {
  return (await caches.open(KEEP)).match(url);
}

async function load(m) {
  if (m.fake) { fake = m.fake; return; }
  const base = new URL(m.runtime.dir, ROOT);
  T = await import(new URL(m.runtime.entry, base).href);
  const { env, AutoModelForSeq2SeqLM, PreTrainedTokenizer } = T;
  const repo = `${m.model.host}${m.model.id}/resolve/${m.model.revision}/`;
  env.allowLocalModels = false;
  env.useBrowserCache = false;
  env.useWasmCache = false;
  env.remoteHost = m.model.host;
  env.remotePathTemplate = `{model}/resolve/${m.model.revision}/`;
  env.backends.onnx.wasm.wasmPaths = { mjs: new URL(m.runtime.mjs, base).href, wasm: new URL(m.runtime.wasm, base).href };
  env.backends.onnx.wasm.numThreads = 1;
  env.fetch = async (input) => {
    const url = String(input?.url || input);
    const file = m.model.files.find((f) => url === `${repo}${f.as || f.name}`);
    return (file && await cached(`${repo}${file.name}`)) || new Response('받아 둔 파일이 아니다', { status: 404 });
  };
  const dict = async (name) => {
    const res = await cached(new URL(m.model.tokenizer.dir + name, ROOT).href);
    if (!res) throw new Error(`단어 사전이 폰에 없다 (${name})`);
    return new PreTrainedTokenizer(await res.json(), TOKENIZER_CONFIG);
  };
  src = await dict('source-tokenizer.json');
  tgt = await dict('target-tokenizer.json');
  const model = await AutoModelForSeq2SeqLM.from_pretrained(m.model.id, { subfolder: 'int8', dtype: 'fp32', device: 'wasm' });
  enc = model.sessions.model;
  dec = model.sessions.decoder_model_merged;
  if (!enc || !dec) throw new Error('인코더나 디코더를 열지 못했다');
}

async function translate(text) {
  const { Tensor } = T;
  const ids = src(text).input_ids;
  const n = ids.dims[1];
  const mask = new Tensor('int64', BigInt64Array.from({ length: n }, () => 1n), [1, n]);
  const hidden = (await enc.run({ input_ids: ids, attention_mask: mask })).last_hidden_state;
  const made = [PAD];
  const most = Math.min(120, n * 2 + 10);
  try {
    for (let i = 0; i < most; i++) {
      const o = await dec.run({ encoder_attention_mask: mask, input_ids: new Tensor('int64', BigInt64Array.from(made, BigInt), [1, made.length]), encoder_hidden_states: hidden }, ['logits']);
      const row = o.logits.data;
      const off = (made.length - 1) * V;
      let best = -1;
      let top = -Infinity;
      for (let k = 0; k < V; k++) {
        if (k !== PAD && row[off + k] > top) { top = row[off + k]; best = k; }
      }
      o.logits.dispose?.();
      if (best === EOS) break;
      made.push(best);
    }
  } finally {
    hidden.dispose?.();
  }
  return tgt.decode(made.slice(1), { skip_special_tokens: true }).trim();
}

self.onmessage = async (ev) => {
  const m = ev.data;
  try {
    if (m.type === 'load') {
      await load(m);
      self.postMessage({ type: 'ready' });
    } else if (m.type === 'run') {
      const began = performance.now();
      let ko;
      if (fake) {
        await new Promise((r) => setTimeout(r, 20));
        ko = fake[m.id];
      } else ko = await translate(m.text);
      self.postMessage({ type: 'text', id: m.id, text: ko, ms: Math.round(performance.now() - began) });
    }
  } catch (e) {
    self.postMessage({ type: 'error', id: m.id, message: String(e?.message || e) });
  }
};
