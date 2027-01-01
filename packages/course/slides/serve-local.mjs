// Lecture-day static server for a `--keep-videos` build: serves the course's `dist/` (or --dir) with
// HTTP Range support (Chrome/Safari need 206 responses to play mp4 without downloading the whole
// file first; python's http.server ignores Range).
// Usage: course slides serve [port] [--dir dist]   (default 8123)
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { ROOT } from './root.mjs';

const argv = process.argv.slice(2);
const at = argv.indexOf('--dir');
const dir = resolve(ROOT, at > -1 ? argv[at + 1] : 'dist');
const port = Number(argv.find((a, i) => /^\d+$/.test(a) && argv[i - 1] !== '--dir') || 8123);
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.avif': 'image/avif', '.gif': 'image/gif', '.woff2': 'font/woff2', '.woff': 'font/woff',
  '.wasm': 'application/wasm', '.mp4': 'video/mp4', '.webm': 'video/webm', '.m4a': 'audio/mp4', '.mp3': 'audio/mpeg',
  '.vtt': 'text/vtt', '.txt': 'text/plain',
};

// an address that is no address (/%zz) is answered 400: the lecture-day server stays up
const pathOf = (url) => { try { return decodeURIComponent(new URL(url, 'http://x').pathname); } catch { return null; } };
const send = (res, stream) => stream.on('error', () => res.destroy()).pipe(res);

createServer((req, res) => {
  const path = pathOf(req.url);
  if (path == null || path.includes('\0')) { res.writeHead(400); return res.end('bad address'); }
  let f = join(dir, normalize(path).replace(/^(\.\.[/\\])+/, ''));
  if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html');
  if (!existsSync(f) || !statSync(f).isFile()) { res.writeHead(404); return res.end('not found'); }
  const size = statSync(f).size, type = MIME[extname(f).toLowerCase()] || 'application/octet-stream';
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (range && (range[1] || range[2])) {
    const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start > end || start >= size) { res.writeHead(416, { 'content-range': `bytes */${size}` }); return res.end(); }
    res.writeHead(206, { 'content-type': type, 'content-length': end - start + 1, 'content-range': `bytes ${start}-${end}/${size}`, 'accept-ranges': 'bytes', 'cache-control': 'no-cache' });
    return send(res, createReadStream(f, { start, end }));
  }
  res.writeHead(200, { 'content-type': type, 'content-length': size, 'accept-ranges': 'bytes', 'cache-control': 'no-cache' });
  if (req.method === 'HEAD') return res.end();
  send(res, createReadStream(f));
}).listen(port, () => console.log(`serving ${dir} on http://localhost:${port}/`));
