// Статический сервер для проверки GitHub Pages base path: dist отдаётся из подкаталога /ROOM404/.
// node qa/phase2/final/serve-sub.mjs <distDir> <port>  — без зависимостей, только localhost.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname, normalize } from 'node:path';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json', '.txt': 'text/plain' };
export function serveSub(dist, port, prefix = '/ROOM404/') {
  const misses = [];
  const srv = createServer(async (req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (url === prefix.slice(0, -1)) { res.writeHead(301, { Location: prefix }); return res.end(); }
    if (!url.startsWith(prefix)) { misses.push(url); res.writeHead(404); return res.end('not found'); }
    let rel = url.slice(prefix.length) || 'index.html';
    const file = normalize(join(dist, rel));
    if (!file.startsWith(normalize(dist))) { res.writeHead(403); return res.end(); }
    try {
      const st = await stat(file);
      const f = st.isDirectory() ? join(file, 'index.html') : file;
      const body = await readFile(f);
      res.writeHead(200, { 'Content-Type': TYPES[extname(f)] ?? 'application/octet-stream' });
      res.end(body);
    } catch { misses.push(url); res.writeHead(404); res.end('not found'); }
  });
  return new Promise((ok) => srv.listen(port, '127.0.0.1', () => ok({ srv, misses })));
}
