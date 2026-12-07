import { isValidToken, openStore, sessionSeconds, setupSeconds } from './store.mjs';
import { currentDay, previewDecision, problem, viewWorkspace } from './planner.mjs';

const cookieName = 'rema_workspace';
const maxBytes = 32 * 1024;
const validHost = /^(?:[a-z0-9.-]+|\[[0-9a-f:]+\])(?::\d{1,5})?$/i;
const forbiddenKeys = new Set(['__proto__', 'constructor', 'prototype']);

function createRateLimiter({ windowMs, max, maxKeys = 10_000 }) {
  const buckets = new Map();
  let lastSweep = 0;

  return {
    consume(key, now) {
      if (now - lastSweep > windowMs) {
        for (const [k, entry] of buckets) {
          if (entry.resetAt <= now) buckets.delete(k);
        }
        lastSweep = now;
      }
      let entry = buckets.get(key);
      if (!entry || entry.resetAt <= now) {
        if (buckets.size >= maxKeys) {
          const oldest = buckets.keys().next().value;
          if (oldest !== undefined) buckets.delete(oldest);
        }
        entry = { count: 1, resetAt: now + windowMs };
        buckets.set(key, entry);
        return { allowed: true, retryAfter: 0 };
      }
      if (entry.count >= max) {
        return {
          allowed: false,
          retryAfter: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
        };
      }
      entry.count++;
      return { allowed: true, retryAfter: 0 };
    },
  };
}

function clientIp(req, trustProxy) {
  if (trustProxy) {
    const flyIp = String(req.headers['fly-client-ip'] || '').trim();
    if (flyIp) return flyIp.slice(0, 64);
    const forwarded = String(req.headers['x-forwarded-for'] || '')
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
    if (forwarded.length) return forwarded.at(-1).slice(0, 64);
  }
  return String(req.socket?.remoteAddress || 'unknown').slice(0, 64);
}

async function body(req) {
  if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw problem(415, 'Send a JSON request.');
  }
  const chunks = [];
  let bytes = 0;
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > maxBytes) throw problem(413, 'This change is too large. Save fewer items together.');
    chunks.push(chunk);
  }
  let parsed;
  try {
    let blockedKey = false;
    parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'), (key, value) => {
      if (forbiddenKeys.has(key)) blockedKey = true;
      return value;
    });
    if (blockedKey) throw problem(400, 'The request contains unsupported property names.');
  } catch (error) {
    if (error?.status) throw error;
    throw problem(400, 'The request contains invalid JSON.');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
    throw problem(400, 'Send a JSON object.');
  return parsed;
}

export function createApi({
  databasePath,
  clock = Date.now,
  publicOrigin,
  trustProxy = false,
  rateLimits = {},
  maxWorkspaces,
}) {
  const store = openStore(databasePath, { maxWorkspaces });
  const readLimiter = createRateLimiter({
    windowMs: rateLimits.readWindowMs ?? 60_000,
    max: rateLimits.readMax ?? 240,
  });
  const writeLimiter = createRateLimiter({
    windowMs: rateLimits.writeWindowMs ?? 60_000,
    max: rateLimits.writeMax ?? 120,
  });
  const sessionLimiter = createRateLimiter({
    windowMs: rateLimits.sessionWindowMs ?? 10 * 60_000,
    max: rateLimits.sessionMax ?? 30,
  });

  function enforceLimit(limiter, ip, now, res) {
    const verdict = limiter.consume(ip, now);
    if (!verdict.allowed) {
      res.setHeader('Retry-After', String(verdict.retryAfter));
      throw problem(429, 'Too many requests. Wait a moment and try again.');
    }
  }

  return {
    close: () => store.close(),
    async handle(req, res) {
      const path = (req.url || '/').split('?')[0];
      if (!path.startsWith('/api/')) return false;
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Vary', 'Origin, Cookie');

      const forwardedProto = trustProxy
        ? String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase()
        : '';
      const proto = forwardedProto === 'https' || req.socket?.encrypted ? 'https://' : 'http://';
      const rawHost = String(req.headers.host || '').trim();
      if (!publicOrigin && (!rawHost || !validHost.test(rawHost))) {
        res.writeHead(400).end(JSON.stringify({ error: { message: 'Invalid host header.' } }));
        return true;
      }
      const origin = publicOrigin || proto + rawHost;
      const rawToken = (req.headers.cookie || '')
        .split(';')
        .map((v) => v.trim())
        .find((v) => v.startsWith(cookieName + '='))
        ?.slice(cookieName.length + 1);
      const token = isValidToken(rawToken) ? rawToken : undefined;
      const setCookie = (key, age) =>
        res.setHeader(
          'Set-Cookie',
          cookieName +
            '=' +
            key +
            '; HttpOnly; SameSite=Strict; Path=/; Max-Age=' +
            age +
            (origin.startsWith('https:') ? '; Secure' : ''),
        );

      try {
        const now = Number(clock());
        const today = currentDay(now);
        const ip = clientIp(req, trustProxy);
        const source = req.headers.origin;

        if (req.method === 'GET' && path === '/api/state') {
          if ((source && source !== origin) || req.headers['sec-fetch-site'] === 'cross-site') {
            throw problem(403, 'Reopen Rema and try again.');
          }
          enforceLimit(readLimiter, ip, now, res);
          const state = store.read(token, now);
          let session;
          if (state) {
            session = { state, token };
          } else {
            enforceLimit(sessionLimiter, ip, now, res);
            session = store.start(now);
          }
          setCookie(
            session.token,
            session.state.mode === 'personal' ? sessionSeconds : setupSeconds,
          );
          res.end(JSON.stringify(viewWorkspace(session.state, today)));
          return true;
        }

        if (source ? source !== origin : req.headers['sec-fetch-site'] !== 'same-origin') {
          throw problem(403, 'Reopen Rema and try again.');
        }

        enforceLimit(writeLimiter, ip, now, res);

        if (req.method === 'DELETE' && path === '/api/workspace') {
          store.erase(token, await body(req));
          setCookie('', 0);
          res.writeHead(204).end();
          return true;
        }
        if (req.method !== 'POST') throw problem(405, 'Unsupported request method.');
        const payload = await body(req);
        if (path === '/api/preview/decision') {
          const state = store.read(token, now);
          if (!state) throw problem(401, 'Open your workspace first.');
          const preview = previewDecision(state, payload, today);
          res.end(JSON.stringify({ ...preview, version: state.version }));
        } else {
          const match = /^\/api\/actions\/([a-z.]+)$/.exec(path);
          if (!match) throw problem(404, 'Unknown request.');
          const next = store.change(token, match[1], payload, today, now);
          setCookie(token, next.mode === 'personal' ? sessionSeconds : setupSeconds);
          res.end(JSON.stringify(next));
        }
      } catch (error) {
        const status =
          Number.isInteger(error.status) && ((error.status >= 400 && error.status < 500) || error.status === 503)
            ? error.status
            : 500;
        const message =
          status === 500 ? 'Rema could not save this change. Please try again.' : error.message;
        res.writeHead(status).end(JSON.stringify({ error: { message } }));
      }
      return true;
    },
  };
}
