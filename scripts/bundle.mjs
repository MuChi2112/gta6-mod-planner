// 用 esbuild-wasm 打包（不需要原生執行檔，任何平台都能跑）
// npm run build → dist/；npm run dev → 建置後在 http://localhost:5173 提供靜態檔
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import * as esbuild from 'esbuild-wasm';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DIST = path.join(ROOT, 'dist');
fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(path.join(DIST, 'assets'), { recursive: true });

await esbuild.build({
  entryPoints: [path.join(ROOT, 'src/main.jsx')],
  bundle: true, minify: true, format: 'esm', target: 'es2020',
  outdir: path.join(DIST, 'assets'), entryNames: 'app', jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' }, loader: { '.js': 'jsx' }, logLevel: 'info',
});
// 檔名加上內容雜湊當版本號，避免瀏覽器／GitHub Pages 快取到舊版
const ver = (f) => crypto.createHash('sha256').update(fs.readFileSync(path.join(DIST, 'assets', f))).digest('hex').slice(0, 10);
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')
  .replace('<script type="module" src="/src/main.jsx"></script>', `<link rel="stylesheet" href="./assets/app.css?v=${ver('app.css')}" />\n    <script type="module" src="./assets/app.js?v=${ver('app.js')}"></script>`);
fs.writeFileSync(path.join(DIST, 'index.html'), html);
fs.cpSync(path.join(ROOT, 'public'), DIST, { recursive: true });
console.log('dist/ 完成');

if (process.argv.includes('--serve')) {
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
  http.createServer((req, res) => {
    let p = path.join(DIST, decodeURIComponent(req.url.split('?')[0]));
    if (p.endsWith('/')) p += 'index.html';
    if (!p.startsWith(DIST) || !fs.existsSync(p)) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
  }).listen(5173, () => console.log('http://localhost:5173'));
}
