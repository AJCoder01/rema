import { createHash, randomBytes } from 'node:crypto';
import { closeSync, mkdirSync, openSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { applyAction, createWorkspace, problem, viewWorkspace } from './planner.mjs';

export const sessionSeconds = 365 * 24 * 60 * 60;
const sessionMs = sessionSeconds * 1000;
const renewalMargin = 24 * 60 * 60 * 1000;

function digest(text) {
  return createHash('sha256').update(text).digest('hex');
}

function ordered(value, depth = 0) {
  if (depth > 20) throw problem(400, 'The request is nested too deeply.');
  if (Array.isArray(value)) return value.map((entry) => ordered(entry, depth + 1));
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .map((key) => [key, ordered(value[key], depth + 1)]),
  );
}

export function openStore(databasePath) {
  if (databasePath !== ':memory:') {
    mkdirSync(dirname(databasePath), { recursive: true, mode: 0o700 });
    closeSync(openSync(databasePath, 'a', 0o600));
  }
  const db = new DatabaseSync(databasePath, { timeout: 1500, enableForeignKeyConstraints: true });
  db.exec(`
    PRAGMA secure_delete = ON;
    CREATE TABLE IF NOT EXISTS workspaces (
      session_hash TEXT PRIMARY KEY,
      state_json TEXT NOT NULL,
      expires_at INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS workspace_expiry ON workspaces(expires_at);
    UPDATE workspaces SET state_json = json_set(state_json, '$.workspaceId', lower(hex(randomblob(16))))
      WHERE json_extract(state_json, '$.workspaceId') IS NULL;
    -- Every successful edit increments the version. Only untouched examples can be cleared automatically.
    UPDATE workspaces SET state_json = json_object(
      'workspaceId', json_extract(state_json, '$.workspaceId'), 'version', 2, 'mode', 'setup'
    ) WHERE json_extract(state_json, '$.mode') = 'demo' AND json_extract(state_json, '$.version') = 1;
    CREATE TABLE IF NOT EXISTS action_receipts (
      session_hash TEXT NOT NULL REFERENCES workspaces(session_hash) ON DELETE CASCADE,
      request_id TEXT NOT NULL,
      fingerprint TEXT NOT NULL,
      PRIMARY KEY (session_hash, request_id)
    ) STRICT;
  `);
  const find = db.prepare(
    'SELECT state_json, expires_at FROM workspaces WHERE session_hash = ? AND expires_at > ?',
  );
  const insert = db.prepare('INSERT INTO workspaces(session_hash, state_json, expires_at) VALUES (?, ?, ?)');
  const update = db.prepare('UPDATE workspaces SET state_json = ?, expires_at = ? WHERE session_hash = ?');
  const renew = db.prepare('UPDATE workspaces SET expires_at = ? WHERE session_hash = ?');
  const erase = db.prepare(
    "DELETE FROM workspaces WHERE session_hash = ? AND json_extract(state_json,'$.version') = ? AND json_extract(state_json,'$.workspaceId') = ?",
  );
  const purge = db.prepare('DELETE FROM workspaces WHERE expires_at <= ?');
  const receipt = db.prepare(
    'SELECT fingerprint FROM action_receipts WHERE session_hash = ? AND request_id = ?',
  );
  const saveReceipt = db.prepare(
    'INSERT INTO action_receipts(session_hash, request_id, fingerprint) VALUES (?, ?, ?)',
  );

  function load(sessionHash, now) {
    const row = find.get(sessionHash, now);
    if (!row) return null;
    // Renew active workspaces at most once a day for read-only visits.
    if (row.expires_at < now + sessionMs - renewalMargin) renew.run(now + sessionMs, sessionHash);
    return JSON.parse(row.state_json);
  }

  return {
    start(now) {
      const token = randomBytes(32).toString('base64url');
      const state = createWorkspace();
      purge.run(now);
      insert.run(digest(token), JSON.stringify(state), now + sessionMs);
      return { token, state };
    },

    read(token, now) {
      return token ? load(digest(token), now) : null;
    },

    change(token, action, envelope, today, now) {
      const { version, requestId, payload } = envelope;
      if (!Number.isSafeInteger(version) || version < 1)
        throw problem(400, 'A valid workspace version is required.');
      if (typeof requestId !== 'string' || !/^[A-Za-z0-9._:-]{1,128}$/.test(requestId)) {
        throw problem(400, 'A valid request ID is required.');
      }
      if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) {
        throw problem(400, 'The action needs a JSON object as its payload.');
      }
      if (!token) throw problem(401, 'Open your workspace before making changes.');
      const sessionHash = digest(token);
      const fingerprint = digest(JSON.stringify([action, ordered(payload)]));
      db.exec('BEGIN IMMEDIATE');
      try {
        const state = load(sessionHash, now);
        if (!state) throw problem(401, 'This workspace is no longer available. Reload to open a new one.');
        const previous = receipt.get(sessionHash, requestId);
        if (previous && previous.fingerprint !== fingerprint) {
          throw problem(409, 'That request ID has already been used for a different change.');
        }
        if (!previous) {
          if (
            version !== state.version ||
            (envelope.workspaceId && envelope.workspaceId !== state.workspaceId) ||
            (envelope.asOf && envelope.asOf !== today)
          )
            throw problem(409, 'Your workspace changed. Review the latest figures before saving again.');
          applyAction(state, action, payload, today);
          state.version++;
        }
        // Compute the response before committing, so projection or arithmetic errors roll back the action.
        const response = viewWorkspace(state, today);
        if (!previous) {
          update.run(JSON.stringify(state), now + sessionMs, sessionHash);
          saveReceipt.run(sessionHash, requestId, fingerprint);
        }
        db.exec('COMMIT');
        return response;
      } catch (error) {
        if (db.isTransaction) db.exec('ROLLBACK');
        throw error;
      }
    },

    erase(token, expected) {
      if (!token) return;
      const result = erase.run(digest(token), expected.version ?? -1, expected.workspaceId ?? null);
      if (!result.changes) throw problem(409, 'This workspace changed. Reload before erasing it.');
    },

    close() {
      db.close();
    },
  };
}
