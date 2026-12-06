import { useLayoutEffect } from 'react';

const REVEAL_EVENT = 'rema:opening-reveal';

export function isOpeningActive() {
  const el = document.getElementById('opening');
  if (!el) return false;
  return !matchMedia('(prefers-reduced-motion: reduce)').matches && ['', '#/about', '#top'].includes(location.hash);
}

export function onOpeningReveal(listener: () => void) {
  window.addEventListener(REVEAL_EVENT, listener, { once: true });
  return () => window.removeEventListener(REVEAL_EVENT, listener);
}

function signalReveal() {
  window.dispatchEvent(new CustomEvent(REVEAL_EVENT));
}

export default function useOpening(ready: boolean, failed: boolean) {
  useLayoutEffect(() => {
    const opening = document.getElementById('opening');
    if (!opening) return;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    if (failed || motion.matches || !['', '#/about', '#top'].includes(location.hash)) {
      opening.remove();
      signalReveal();
      return;
    }

    const listeners = new AbortController();
    const { signal } = listeners;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      opening.remove();
      signalReveal();
      listeners.abort();
    };

    for (const event of ['pointerdown', 'keydown', 'wheel', 'touchstart', 'hashchange', 'pagehide']) {
      window.addEventListener(event, finish, { capture: true, passive: true, signal });
    }
    motion.addEventListener('change', finish, { signal });

    const fill = document.getElementById('opening-fill');
    if (fill) fill.style.transform = ready ? 'scaleX(1)' : 'scaleX(0.65)';

    const safety = window.setTimeout(finish, 1800);
    let fadeTimer = 0;
    let removeTimer = 0;

    signal.addEventListener('abort', () => {
      clearTimeout(safety);
      clearTimeout(fadeTimer);
      clearTimeout(removeTimer);
    });

    if (ready) {
      const fonts = Promise.race([
        document.fonts?.ready ?? Promise.resolve(),
        new Promise((resolve) => window.setTimeout(resolve, 160)),
      ]);
      void fonts.then(() => {
        if (signal.aborted) return;
        if (fill) fill.style.transform = 'scaleX(1)';
        fadeTimer = window.setTimeout(() => {
          if (signal.aborted) return;
          opening.classList.add('revealing');
          removeTimer = window.setTimeout(finish, 260);
        }, 120);
      });
    }

    return () => listeners.abort();
  }, [ready, failed]);
}
