import { useLayoutEffect } from 'react';
import gsap from 'gsap';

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
    let tl: gsap.core.Timeline | null = null;

    const finish = () => {
      if (done) return;
      done = true;
      tl?.kill();
      opening.remove();
      signalReveal();
      listeners.abort();
    };

    for (const event of ['pointerdown', 'keydown', 'wheel', 'touchstart', 'hashchange', 'pagehide']) {
      window.addEventListener(event, finish, { capture: true, passive: true, signal });
    }
    motion.addEventListener('change', finish, { signal });

    const ring = document.getElementById('opening-arc');
    const counter = document.getElementById('opening-count');
    const inner = opening.querySelector('.opening-inner');
    const word = opening.querySelector('.opening-word');
    const fill = document.getElementById('opening-fill');
    const state = { pct: 18 };

    // Smooth initial pre-load sweep before API settles
    if (!ready) {
      tl = gsap.timeline();
      tl.to(state, {
        pct: 72,
        duration: 0.7,
        ease: 'power2.out',
        onUpdate: () => {
          if (counter) counter.textContent = String(Math.round(state.pct)).padStart(2, '0');
          if (ring) ring.style.strokeDashoffset = String(289 * (1 - state.pct / 100));
          if (fill) fill.style.transform = `scaleX(${state.pct / 100})`;
        },
      });
    }

    const safety = window.setTimeout(finish, 2400);
    signal.addEventListener('abort', () => {
      clearTimeout(safety);
      tl?.kill();
    });

    if (ready) {
      const fonts = Promise.race([
        document.fonts?.ready ?? Promise.resolve(),
        new Promise((resolve) => window.setTimeout(resolve, 180)),
      ]);
      void fonts.then(() => {
        if (signal.aborted || done) return;
        tl?.kill();
        const startPct = Number(counter?.textContent || 35);
        state.pct = Number.isFinite(startPct) ? startPct : 35;

        tl = gsap.timeline({ onComplete: finish });
        tl.to(state, {
          pct: 100,
          duration: 0.48,
          ease: 'power3.out',
          onUpdate: () => {
            if (counter) counter.textContent = String(Math.round(state.pct)).padStart(2, '0');
            if (ring) ring.style.strokeDashoffset = String(289 * (1 - state.pct / 100));
            if (fill) fill.style.transform = `scaleX(${state.pct / 100})`;
          },
        });
        if (word) {
          tl.to(word, { opacity: 1, y: 0, duration: 0.28, ease: 'power3.out' }, 0.05);
        }
        if (inner) {
          tl.to(
            inner,
            { scale: 1.07, opacity: 0, duration: 0.36, ease: 'power3.inOut' },
            '+=0.08',
          );
        }
        tl.to(
          opening,
          { opacity: 0, duration: 0.36, ease: 'power2.inOut' },
          '<0.06',
        );
      });
    }

    return () => {
      clearTimeout(safety);
      tl?.kill();
      listeners.abort();
    };
  }, [ready, failed]);
}
