import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { DaybookState, WorkspaceState } from './types';
import { Brand } from './components/DaybookCover';
import LegalPage, { readLegalSlug, type LegalSlug } from './components/LegalPage';
import Setup from './components/Setup';
import useOpening from './components/useOpening';

export class RequestError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function api<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, { credentials: 'same-origin', ...options });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new RequestError(
      body.error?.message ||
        body.message ||
        (typeof body.error === 'string' ? body.error : 'Rema could not complete that change. Try again.'),
      response.status,
    );
  }
  return response.status === 204 ? (undefined as T) : (response.json() as Promise<T>);
}

interface WorkspaceContext {
  state: WorkspaceState;
  run: (action: string, payload: object) => Promise<WorkspaceState>;
  refresh: () => Promise<DaybookState>;
  erase: () => Promise<void>;
}

const Context = createContext<WorkspaceContext | null>(null);

export function useWorkspace(): WorkspaceContext {
  const value = useContext(Context);
  if (!value) throw new Error('The daybook has not loaded.');
  return value;
}

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<DaybookState | null>(null);
  const [error, setError] = useState('');
  const [legalSlug, setLegalSlug] = useState<LegalSlug | null>(() => readLegalSlug());
  useOpening(Boolean(state) || Boolean(legalSlug), Boolean(error));
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState('');
  const current = useRef<DaybookState | null>(null);
  const generation = useRef(0);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  useEffect(() => {
    const onHash = () => setLegalSlug(readLegalSlug());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const install = useCallback((next: DaybookState) => {
    if (current.current?.mode === 'setup' && next.mode === 'personal') {
      history.replaceState(null, '', '#/today');
    }
    current.current = next;
    setState(next);
    setError('');
    return next;
  }, []);

  const refresh = useCallback(async () => {
    const ticket = ++generation.current;
    const latest = await api<DaybookState>('/api/state');
    if (ticket === generation.current) {
      const previous = current.current;
      if (
        previous &&
        (previous.workspaceId !== latest.workspaceId ||
          previous.version !== latest.version ||
          previous.today !== latest.today)
      ) {
        setRevision((value) => value + 1);
        setNotice(
          previous.workspaceId !== latest.workspaceId
            ? 'A new workspace is open.'
            : 'Your daybook changed. Review the updated figures before making another change.',
        );
      }
      install(latest);
    }
    return current.current ?? latest;
  }, [install]);

  useEffect(() => {
    void refresh().catch(() =>
      setError('Your daybook could not be loaded. Check the connection and try again.'),
    );
  }, [refresh]);

  useEffect(() => {
    if (!state?.today) return;
    const update = () => {
      if (document.visibilityState === 'visible')
        void refresh().catch(() => setNotice('Reconnect and reload for the latest figures.'));
    };
    const midnight = Date.parse(state.today + 'T00:00:00+05:30') + 86_400_000;
    const timer = window.setTimeout(update, Math.max(1000, midnight - Date.now() + 500));
    document.addEventListener('visibilitychange', update);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, [refresh, state?.today]);

  const run = useCallback(
    (action: string, payload: object) => {
      const reviewed = current.current;
      const write = async () => {
        if (!reviewed) throw new Error('Reload your daybook and try again.');
        const body = JSON.stringify({
          version: reviewed.version,
          workspaceId: reviewed.workspaceId,
          asOf: reviewed.today,
          requestId: crypto.randomUUID(),
          payload,
        });
        const send = () =>
          api<WorkspaceState>('/api/actions/' + encodeURIComponent(action), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body,
          });
        try {
          let next: WorkspaceState;
          try {
            next = await send();
          } catch (cause) {
            if (!(cause instanceof TypeError)) throw cause;
            // A lost response can follow a successful write. Reuse the same operation ID.
            next = await send();
          }
          generation.current++;
          install(next);
          return next;
        } catch (cause) {
          if (cause instanceof RequestError && (cause.status === 409 || cause.status === 401))
            await refresh();
          throw cause;
        }
      };
      const next = queue.current.then(write, write);
      queue.current = next.catch(() => undefined);
      return next;
    },
    [install, refresh],
  );

  async function erase() {
    if (!state) return;
    await api('/api/workspace', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ version: state.version, workspaceId: state.workspaceId }),
    });
    // The deletion is final even if opening the next workspace fails.
    generation.current++;
    current.current = null;
    setState(null);
    setNotice('Your workspace was erased.');
    history.replaceState(null, '', location.pathname + location.search);
    try {
      await refresh();
    } catch {
      setError('Your workspace was erased. Reconnect to start a new plan.');
    }
  }

  if (legalSlug) {
    return <LegalPage slug={legalSlug} hasPlan={state?.mode === 'personal'} />;
  }

  if (!state)
    return (
      <main className="boot">
        <Brand />
        {error ? (
          <>
            <p role="alert">{error}</p>
            <button
              className="button primary"
              onClick={() => void refresh().catch(() => setError('Rema is still unreachable. Try again.'))}
            >
              Try again
            </button>
          </>
        ) : (
          <div className="boot-loading" role="status">
            <span className="loading-track" aria-hidden="true">
              <span />
            </span>
            <p>Opening your daybook…</p>
          </div>
        )}
      </main>
    );

  return (
    <>
      {notice && (
        <div className="workspace-notice" role="status">
          {notice}{' '}
          <button className="text-button" onClick={() => setNotice('')}>
            Dismiss
          </button>
        </div>
      )}
      {state.mode === 'setup' ? (
        <Setup
          key={revision}
          state={state}
          start={async (plan) => {
            await run('plan.start', plan);
            setNotice('');
          }}
        />
      ) : (
        <Context.Provider value={{ state, run, refresh, erase }} key={revision}>
          {children}
        </Context.Provider>
      )}
    </>
  );
}
