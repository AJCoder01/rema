import { openStore, sessionSeconds } from './store.mjs';
import { currentDay, hasPreviousData, previewOuting, problem, summarize, viewWorkspace } from './planner.mjs';
import { proteinOptions } from './basket.mjs';

const cookieName = 'rema_workspace';
const maxBytes = 32 * 1024;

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
    parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw problem(400, 'The request contains invalid JSON.');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
    throw problem(400, 'Send a JSON object.');
  return parsed;
}

export function createApi({ databasePath, clock = Date.now, publicOrigin }) {
  const store = openStore(databasePath);
  return {
    close: () => store.close(),
    async handle(req, res) {
      const path = req.url.split('?')[0];
      if (!path.startsWith('/api/')) return false;
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      const origin = publicOrigin || (req.socket.encrypted ? 'https://' : 'http://') + req.headers.host;
      const token = (req.headers.cookie || '')
        .split(';')
        .map((v) => v.trim())
        .find((v) => v.startsWith(cookieName + '='))
        ?.slice(cookieName.length + 1);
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
        if (req.method === 'GET' && path === '/api/state') {
          const state = store.read(token, now);
          const session = state ? { state, token } : store.start(now);
          setCookie(session.token, sessionSeconds);
          res.end(JSON.stringify(viewWorkspace(session.state, today)));
          return true;
        }
        if (req.method === 'GET' && path === '/api/previous-workspace') {
          const state = store.read(token, now);
          if (!state || !hasPreviousData(state)) throw problem(404, 'No previous workspace to download.');
          res.setHeader('Content-Disposition', 'attachment; filename="rema-previous-workspace.json"');
          res.end(JSON.stringify(state, null, 2));
          return true;
        }
        const source = req.headers.origin;
        if (source ? source !== origin : req.headers['sec-fetch-site'] !== 'same-origin')
          throw problem(403, 'Reopen Rema and try again.');
        if (req.method === 'DELETE' && path === '/api/workspace') {
          store.erase(token, await body(req));
          setCookie('', 0);
          res.writeHead(204).end();
          return true;
        }
        if (req.method !== 'POST') throw problem(405, 'Unsupported request method.');
        const payload = await body(req);
        if (path === '/api/preview/outing' || path === '/api/preview/protein') {
          const state = store.read(token, now);
          if (!state) throw problem(401, 'Open your workspace first.');
          const preview = path.endsWith('/protein')
            ? proteinOptions(
                state.basket,
                { today, pantry: state.pantry, plan: state.plan, summary: summarize(state, today) },
                payload,
              )
            : previewOuting(state, payload, today);
          res.end(JSON.stringify({ ...preview, version: state.version }));
        } else {
          const match = /^\/api\/actions\/([a-z.]+)$/.exec(path);
          if (!match) throw problem(404, 'Unknown request.');
          const next = store.change(token, match[1], payload, today, now);
          setCookie(token, sessionSeconds);
          res.end(JSON.stringify(next));
        }
      } catch (error) {
        const status =
          Number.isInteger(error.status) && error.status >= 400 && error.status < 500 ? error.status : 500;
        const message =
          status === 500 ? 'The daybook could not save this change. Please try again.' : error.message;
        res.writeHead(status).end(JSON.stringify({ error: { message } }));
      }
      return true;
    },
  };
}
