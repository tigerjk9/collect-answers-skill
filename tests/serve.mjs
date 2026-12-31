// 저장소를 그대로 여는 작은 서버: node tests/serve.mjs → http://localhost:8790/demo/
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.gif': 'image/gif', '.woff2': 'font/woff2' };
export async function serve(port = 0) {
  const server = createServer(async (req, res) => {
    try {
      let path = join(ROOT, normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)));
      if (!path.startsWith(ROOT)) throw new Error('밖');
      if (path.endsWith(sep)) path = join(path, 'index.html');
      const body = await readFile(path);
      res.writeHead(200, { 'Content-Type': TYPES[extname(path)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' }); res.end(body);
    } catch { res.writeHead(404); res.end('없음'); }
  });
  await new Promise((r) => server.listen(port, '127.0.0.1', r));
  return { base: `http://localhost:${server.address().port}`, close: () => server.close() };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(`${(await serve(8790)).base}/demo/`);
