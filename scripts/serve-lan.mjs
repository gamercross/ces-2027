// 지은 dist만 같은 와이파이의 폰에 열어 주는 작은 서버(R74). 폰에서 지도를 손으로 만져 볼 때 쓴다.
// 쓰는 법: node scripts/serve-lan.mjs [dist 폴더] [포트] [--local] [--qr=그림.svg]
//   켜면 주소와 QR 그림을 낸다(터미널에 한 번, 파일로 한 장). 끄려면 Ctrl+C. 켠 사람이 끄면 끝이다.
//   --local이면 이 컴퓨터(127.0.0.1)에서만 연다(브라우저 시험이 쓴다).
// 지키는 것: Node에 들어 있는 것만 쓴다 · dist 밖의 파일은 주지 않는다 · 폴더 목록을 보이지 않는다 · 읽기(GET · HEAD)만 받는다 · 아무것도 적어 두지 않는다.
// http라서 폰의 "홈 화면에 담김"(서비스 워커)은 안 되는 것이 맞다. 인터넷 없이 여는 것은 공개된 주소(https)에서 본다.

import { createServer } from 'node:http';
import { mkdir, readFile, realpath, stat, writeFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { qrCells } from '../web/qr.js';

const args = process.argv.slice(2);
const plain = args.filter((a) => !a.startsWith('--'));
const flag = (k) => args.find((a) => a === `--${k}` || a.startsWith(`--${k}=`));
const dir = resolve(plain[0] || 'dist');
const port = Number(plain[1] || 47580);
const local = !!flag('local');
const qrFile = (flag('qr') || '').split('=')[1] || '';

const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8', '.onnx': 'application/octet-stream', '.bin': 'application/octet-stream' };

// 주소의 길을 dist 안의 파일로 바꾼다. dist 밖이면(.. · 이어 놓은 길) null.
export async function fileFor(rootDir, urlPath) {
  const root = resolve(rootDir);
  let path;
  try { path = decodeURIComponent(urlPath); } catch { return null; }
  if (path.includes('\0')) return null;
  let file = resolve(root, `.${path.startsWith('/') ? path : `/${path}`}`);
  if (file !== root && !file.startsWith(root + sep)) return null;
  let info = await stat(file).catch(() => null);
  // 폴더는 그 안의 index.html만 준다(목록은 없다).
  if (info?.isDirectory()) { file = join(file, 'index.html'); info = await stat(file).catch(() => null); }
  if (!info?.isFile()) return null;
  // 이어 놓은 길(심볼릭 링크)이 dist 밖을 가리키면 주지 않는다.
  const real = await realpath(file).catch(() => null);
  const realRoot = await realpath(root).catch(() => root);
  if (!real || (real !== realRoot && !real.startsWith(realRoot + sep))) return null;
  return real;
}

const lanAddresses = () => Object.values(networkInterfaces()).flat().filter((n) => n && n.family === 'IPv4' && !n.internal).map((n) => n.address);

// QR을 터미널 글자로(두 줄을 한 글자로) · SVG 한 장으로. 저장소의 web/qr.js가 만든 칸을 그대로 쓴다.
function qrText(cells) {
  const n = cells.length, q = 2;
  const at = (r, c) => r >= 0 && c >= 0 && r < n && c < n && cells[r][c];
  let out = '';
  for (let r = -q; r < n + q; r += 2) {
    for (let c = -q; c < n + q; c += 1) { const a = at(r, c), b = at(r + 1, c); out += a && b ? '█' : a ? '▀' : b ? '▄' : ' '; }
    out += '\n';
  }
  return out;
}
function qrSvgFile(cells, text) {
  const n = cells.length, q = 4, size = n + 2 * q;
  let d = '';
  for (let r = 0; r < n; r += 1) for (let c = 0; c < n; c += 1) if (cells[r][c]) d += `M${c + q} ${r + q}h1v1h-1z`;
  const safe = text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size + 5}" width="${size * 8}" height="${(size + 5) * 8}" role="img" aria-label="${safe}"><rect width="${size}" height="${size + 5}" fill="#ffffff"/><path d="${d}" fill="#111111"/><text x="${size / 2}" y="${size + 2.2}" font-size="2" text-anchor="middle" font-family="system-ui, sans-serif" fill="#111111">${safe}</text></svg>\n`;
}

async function main() {
  if (!(await stat(join(dir, 'index.html')).catch(() => null))) { console.error(`지은 것이 없다: ${dir}/index.html. 먼저 dist를 짓는다.`); process.exit(2); }
  const server = createServer(async (req, res) => {
    const deny = (code, text) => { res.writeHead(code, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }); res.end(text); };
    if (req.method !== 'GET' && req.method !== 'HEAD') return deny(405, '읽기만 된다');
    let pathname;
    try { pathname = new URL(req.url, 'http://x').pathname; } catch { return deny(400, '주소를 읽지 못했다'); }
    const file = await fileFor(dir, pathname);
    if (!file) return deny(404, '없다');
    const body = await readFile(file).catch(() => null);
    if (!body) return deny(404, '없다');
    // 고친 것이 폰에 바로 보이게 담아 두지 않는다.
    res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream', 'content-length': body.length, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
    res.end(req.method === 'HEAD' ? undefined : body);
  });
  server.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `포트 ${port}를 이미 쓰고 있다. 다른 포트를 준다.` : String(e)); process.exit(1); });
  server.listen(port, local ? '127.0.0.1' : '0.0.0.0', async () => {
    if (local) { console.log(`이 컴퓨터에서만 연다: http://127.0.0.1:${port}/  (${dir})`); return; }
    const ips = lanAddresses();
    if (!ips.length) { console.log(`와이파이 주소를 찾지 못했다. 이 컴퓨터에서는 http://127.0.0.1:${port}/`); return; }
    const url = `http://${ips[0]}:${port}/#/map`;
    const cells = qrCells(url);
    console.log(`${dir} 를 같은 와이파이에 연다. 끄려면 Ctrl+C.\n`);
    for (const ip of ips) console.log(`  http://${ip}:${port}/#/map`);
    console.log(`\n${qrText(cells)}`);
    const out = qrFile || join(dir, '..', '.cache', 'serve-lan-qr.svg');
    await mkdir(join(out, '..'), { recursive: true }).catch(() => {});
    await writeFile(out, qrSvgFile(cells, url)).then(() => console.log(`QR 그림: ${resolve(out)}  (터미널 바탕이 어두우면 위의 QR은 색이 뒤집혀 안 읽힐 수 있다. 이 그림을 연다)`), () => console.log('QR 그림을 파일로 쓰지 못했다(터미널의 것을 쓴다).'));
    console.log('http라서 "홈 화면에 담김"(인터넷 없이 열기)은 안 된다. 손짓과 화면만 본다.');
  });
  const bye = () => { server.close(); process.exit(0); };
  process.on('SIGINT', bye);
  process.on('SIGTERM', bye);
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('serve-lan.mjs')) main();
