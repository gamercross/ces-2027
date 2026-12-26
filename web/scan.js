// 카메라로 QR 읽기: 브라우저가 가진 BarcodeDetector가 있으면 그것을, 없으면(아이폰 사파리) 같은 주소의 jsQR(vendor/jsqr/)을 쓴다.
// jsQR은 "QR 찍기"를 누를 때만 불러온다(첫 화면 무게 그대로). 그림은 폰 안에서만 읽고 어디에도 보내지 않는다.
// 권한을 거부한 때는 까닭을 말해 주고 손으로 넣는 쪽으로 보낸다.
// 카메라는 사람이 단추를 눌렀을 때만 켜고, 그만 읽기 · 화면을 떠남 · 앱이 가려짐에서 끈다.

// env: { hasDetector, hasCamera, secure } → { ok, why }
export function cameraSupport(env) {
  // 그림을 읽을 길(BarcodeDetector도 캔버스도)이 없다. 화면에는 쉬운 말로 알리고 폰의 기본 카메라를 쓰게 한다(views/people.js).
  if (!env.hasDetector) return { ok: false, kind: 'no-reader', why: '이 폰은 여기서 QR을 못 읽어요.' };
  if (!env.secure) return { ok: false, why: '카메라는 https 주소에서만 켜져요. 이 주소에서는 켤 수 없어요.' };
  if (!env.hasCamera) return { ok: false, why: '이 브라우저에서는 카메라를 켤 수 없어요.' };
  return { ok: true, why: '' };
}

// hasDetector: 읽을 길이 있나 — BarcodeDetector가 있거나, 캔버스로 그림을 떠서 jsQR로 읽을 수 있나.
export const envOf = (w = globalThis) => ({
  hasDetector: typeof w.BarcodeDetector === 'function' || typeof w.document?.createElement === 'function',
  hasCamera: !!w.navigator?.mediaDevices?.getUserMedia,
  secure: w.isSecureContext !== false,
});

// 카메라를 켜다 난 오류를 쉬운 말로.
export function explainCameraError(err) {
  const name = err?.name || '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return '카메라 권한을 거부했어요. 브라우저 주소창 옆의 설정에서 카메라를 허용하면 다시 켤 수 있어요.';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return '이 폰에서 쓸 수 있는 카메라를 찾지 못했어요.';
  if (name === 'NotReadableError' || name === 'AbortError') return '카메라를 다른 앱이 쓰고 있어요. 그 앱을 닫고 다시 눌러요.';
  return '카메라를 켜지 못했어요.';
}

// jsQR(UMD 한 파일)을 한 번만 불러온다. 불러오면 self.jsQR이 생긴다.
export const JSQR_PATH = './vendor/jsqr/jsQR.js';
let jsqrOnce = null;
function loadJsQR(w) {
  if (typeof w.jsQR === 'function') return Promise.resolve(w.jsQR);
  jsqrOnce ||= import(new URL(JSQR_PATH, import.meta.url).href).then(() => w.jsQR || globalThis.jsQR || null).catch(() => { jsqrOnce = null; return null; });
  return jsqrOnce;
}

// 그림 한 장(video · canvas · img · ImageBitmap)을 긴 변 640px 안으로 줄여 픽셀로 뜬다.
function pixelsOf(w, source, canvas) {
  const sw = source.videoWidth || source.naturalWidth || source.width || 0;
  const sh = source.videoHeight || source.naturalHeight || source.height || 0;
  if (!sw || !sh) return null;
  const k = Math.min(1, 640 / Math.max(sw, sh));
  canvas.width = Math.round(sw * k); canvas.height = Math.round(sh * k);
  const g = canvas.getContext('2d', { willReadFrequently: true });
  if (!g) return null;
  g.drawImage(source, 0, 0, canvas.width, canvas.height);
  return g.getImageData(0, 0, canvas.width, canvas.height);
}

// QR 글을 읽는 길은 이 함수 한 곳이다. 그림(video · canvas · img) 한 장을 받아 글 하나나 null을 돌려주는 함수를 만든다.
// ① 브라우저가 가진 BarcodeDetector(크롬 · 안드로이드). ② 없으면 jsQR — 아이폰 사파리는 BarcodeDetector가 기본으로 꺼져 있다
// (MDN browser-compat-data: Safari 17부터 "Shape Detection API" 설정 뒤에만, iOS도 같음 — 12/8 확인).
// opts.prefer: 'jsqr'이면 BarcodeDetector가 있어도 jsQR을 쓴다(시험용).
export async function makeReader(w = globalThis, opts = {}) {
  if (typeof w.BarcodeDetector === 'function' && opts.prefer !== 'jsqr') {
    try {
      const detector = new w.BarcodeDetector({ formats: ['qr_code'] });
      return async (source) => {
        const found = await detector.detect(source);
        const text = found?.[0]?.rawValue;
        return typeof text === 'string' && text ? text : null;
      };
    } catch { /* 있다고 하지만 못 쓰면 jsQR로 */ }
  }
  if (typeof w.document?.createElement !== 'function') return null;
  const jsQR = await loadJsQR(w);
  if (typeof jsQR !== 'function') return null;
  const canvas = w.document.createElement('canvas');
  return async (source) => {
    const img = pixelsOf(w, source, canvas);
    if (!img) return null;
    const code = jsQR(img.data, img.width, img.height, { inversionAttempts: 'attemptBoth' });
    return typeof code?.data === 'string' && code.data ? code.data : null;
  };
}

// video 위에 카메라를 켜고 QR을 찾는다. onText(글)가 읽을 때마다 불린다(같은 QR은 2초 안에 다시 부르지 않는다).
// 돌려주는 것: { ok: true, stop } 또는 { ok: false, why }
export async function startScan(video, onText, w = globalThis) {
  const env = envOf(w);
  const can = cameraSupport(env);
  if (!can.ok) return { ok: false, why: can.why };
  // 카메라 허락을 먼저 묻고(누른 손길 안에서), 읽는 길(jsQR 불러오기)은 그동안 같이 준비한다.
  const reading = makeReader(w);
  let stream;
  try {
    stream = await w.navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
  } catch (err) {
    return { ok: false, why: explainCameraError(err) };
  }
  const read = await reading;
  if (!read) { for (const track of stream.getTracks?.() || []) track.stop(); return { ok: false, why: 'QR을 읽는 길을 불러오지 못했어요. 앱을 다시 열고 눌러요.' }; }
  let alive = true;
  let timer = 0;
  const stop = () => {
    alive = false;
    clearTimeout(timer);
    for (const track of stream.getTracks()) track.stop();
    video.srcObject = null;
    w.document?.removeEventListener('visibilitychange', onHide);
    w.removeEventListener?.('hashchange', stop);
    w.removeEventListener?.('pagehide', stop);
  };
  const onHide = () => { if (w.document.hidden) stop(); };
  video.srcObject = stream;
  video.setAttribute('playsinline', '');
  video.muted = true;
  // 재생이 시작되길 기다리지 않는다(첫 화면이 올 때까지 멈추는 폰이 있다). 막혀도 읽기는 이어 간다.
  Promise.resolve(video.play?.()).catch(() => {});
  w.document?.addEventListener('visibilitychange', onHide);
  w.addEventListener?.('hashchange', stop);
  w.addEventListener?.('pagehide', stop);
  const last = { text: '', at: 0 };
  const tick = async () => {
    if (!alive) return;
    // 화면에서 사라졌으면(다른 화면으로 바뀜) 끈다.
    if (!video.isConnected) { stop(); return; }
    try {
      const text = await read(video);
      if (text && alive) {
        const now = Date.now();
        if (text !== last.text || now - last.at > 2000) { last.text = text; last.at = now; onText(text); }
      }
    } catch { /* 한 장을 못 읽어도 다음 장으로 */ }
    if (alive) timer = setTimeout(tick, 250);
  };
  timer = setTimeout(tick, 250);
  return { ok: true, stop };
}
