import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { access, mkdir, stat } from 'node:fs/promises';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApi } from '../server/http.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = join(root, 'dist');
const dev = process.argv.includes('--dev');
const host = process.env.HOST || '127.0.0.1';
const port = Number(process.env.PORT || 4173);
const trustProxy = process.env.REMA_TRUST_PROXY === '1';
const publicOrigin = process.env.REMA_PUBLIC_ORIGIN || undefined;
const databasePath = process.env.REMA_DB_PATH || join(root, '.rema', 'daybook.sqlite');

if (databasePath !== ':memory:')
  await mkdir(dirname(resolve(databasePath)), { recursive: true, mode: 0o700 });
if (!dev)
  await access(join(dist, 'index.html')).catch(() => {
    throw new Error('Run npm run build before npm start.');
  });

const api = createApi({
  databasePath,
  publicOrigin,
  trustProxy,
});

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.png': 'image/png',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.gz': 'application/octet-stream',
};

const baseCsp =
  "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; img-src 'self' blob: data:; media-src 'self'; font-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'";

function fail(res, status, message) {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(message);
}

async function sendFile(req, res, file, cache) {
  const info = await stat(file).catch(() => null);
  if (!info?.isFile()) return fail(res, 404, 'File not found');
  const type = mime[extname(file)] || 'application/octet-stream';
  const headers = { 'Content-Type': type, 'Content-Length': info.size, 'Cache-Control': cache };
  let range;
  // Media players use single byte ranges to start playback and seek.
  if (type === 'video/mp4' || type === 'audio/mpeg') {
    headers['Accept-Ranges'] = 'bytes';
    const match = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (req.method === 'GET' && match && (match[1] || match[2])) {
      const start = match[1] ? Number(match[1]) : Math.max(0, info.size - Number(match[2]));
      const end = match[1] && match[2] ? Math.min(Number(match[2]), info.size - 1) : info.size - 1;
      if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start > end || end >= info.size) {
        res.writeHead(416, { 'Content-Range': 'bytes */' + info.size });
        return res.end();
      }
      range = { start, end };
      headers['Content-Length'] = end - start + 1;
      headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + info.size;
    }
  }
  res.writeHead(range ? 206 : 200, headers);
  if (req.method === 'HEAD') return res.end();
  const stream = createReadStream(file, range);
  stream.on('error', () => res.destroy());
  res.on('close', () => stream.destroy());
  stream.pipe(res);
}

function ocrFile(path) {
  const modules = join(root, 'node_modules');
  if (path === '/ocr/worker.min.js') return join(modules, 'tesseract.js/dist/worker.min.js');
  if (path === '/ocr/eng.traineddata.gz')
    return join(modules, '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz');
  if (/^\/ocr\/tesseract-core(?:-simd|-relaxedsimd)?-lstm\.wasm(?:\.js)?$/.test(path))
    return join(modules, 'tesseract.js-core', path.slice(5));
  return null;
}

let vite;
const server = createServer(async (req, res) => {
  try {
    const rawUrl = req.url || '/';
    if (rawUrl.length > 2048) return fail(res, 414, 'URI too long');

    const forwardedProto = trustProxy
      ? String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase()
      : '';
    const isHttps =
      forwardedProto === 'https' ||
      Boolean(req.socket?.encrypted) ||
      Boolean(publicOrigin?.startsWith('https:'));

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
    res.setHeader(
      'Permissions-Policy',
      'accelerometer=(), autoplay=(self), camera=(), display-capture=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=()',
    );
    if (isHttps) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    if (!dev) {
      res.setHeader(
        'Content-Security-Policy',
        isHttps ? baseCsp + '; upgrade-insecure-requests' : baseCsp,
      );
    }

    if (rawUrl === '/healthz' && (req.method === 'GET' || req.method === 'HEAD')) {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(req.method === 'HEAD' ? undefined : '{"ok":true}');
    }
    if (await api.handle(req, res)) return;
    if (req.method !== 'GET' && req.method !== 'HEAD') return fail(res, 405, 'Method not allowed');

    let path;
    try {
      path = decodeURIComponent(new URL(rawUrl, 'http://localhost').pathname);
    } catch {
      return fail(res, 400, 'Invalid path');
    }
    if (path.includes('\0') || path.includes('\\')) return fail(res, 400, 'Invalid path');
    const segments = path.split('/').filter(Boolean);
    if (segments.some((seg) => seg === '..' || seg.startsWith('.'))) {
      return fail(res, 404, 'File not found');
    }

    if (path.startsWith('/ocr/')) {
      const file = ocrFile(path);
      return file
        ? await sendFile(req, res, file, 'public, max-age=86400')
        : fail(res, 404, 'File not found');
    }
    if (vite) return vite.middlewares(req, res, () => fail(res, 404, 'Page not found'));
    const file = resolve(dist, '.' + (path === '/' ? '/index.html' : path));
    if (!file.startsWith(dist + sep)) return fail(res, 404, 'File not found');
    await sendFile(
      req,
      res,
      file,
      path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
    );
  } catch (error) {
    if (res.headersSent) res.destroy();
    else fail(res, 500, 'Rema could not complete the request');
    console.error('Request failed', error?.name || 'Error');
  }
});

server.requestTimeout = 20_000;
server.headersTimeout = 15_000;
server.keepAliveTimeout = 10_000;
server.maxHeadersCount = 64;
server.maxRequestsPerSocket = 200;
server.maxConnections = 256;

if (dev) {
  const { createServer: createVite } = await import('vite');
  vite = await createVite({
    root,
    server: {
      middlewareMode: true,
      hmr: { server },
      fs: {
        deny: [
          '.env',
          '.env.*',
          '**/.git/**',
          '**/.rema/**',
          '**/*.sqlite*',
          '**/server/**',
          '**/test/**',
          '**/scripts/**',
        ],
      },
    },
  });
}

server.listen(port, host, () => console.log('Rema is ready at http://' + host + ':' + server.address().port));

let closing = false;
async function close() {
  if (closing) return;
  closing = true;
  await vite?.close();
  server.close(() => {
    api.close();
    process.exit(0);
  });
  server.closeIdleConnections();
}
process.on('SIGTERM', close);
process.on('SIGINT', close);
