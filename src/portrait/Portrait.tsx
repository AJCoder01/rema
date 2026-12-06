import { useEffect, useRef } from 'react';

export default function Portrait() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const node = canvas.current!;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let controller: AbortController | undefined;
    const update = () => {
      controller?.abort();
      delete node.dataset.ready;
      if (motion.matches) return;
      const context = node.getContext('webgl2', {
        alpha: false,
        antialias: false,
        powerPreference: 'low-power',
      });
      if (!context) return;
      const current = new AbortController();
      controller = current;
      const { signal } = current;
      void import('./scene')
        .then(({ mountPortrait }) => {
          if (!signal.aborted) return mountPortrait(node, context, current);
        })
        .catch(() => {
          // The still is a frame from this same scene and remains usable without WebGL.
          current.abort();
        });
    };
    // A page can leave while the renderer module is still loading. Cancel that
    // work before it can start a fetch against an inactive document.
    const stop = () => controller?.abort();
    const resume = (event: PageTransitionEvent) => {
      if (event.persisted) update();
    };
    const lost = (event: Event) => {
      event.preventDefault();
      stop();
    };
    window.addEventListener('pagehide', stop);
    window.addEventListener('pageshow', resume);
    node.addEventListener('webglcontextlost', lost);
    node.addEventListener('webglcontextrestored', update);
    motion.addEventListener('change', update);
    update();
    return () => {
      stop();
      window.removeEventListener('pagehide', stop);
      window.removeEventListener('pageshow', resume);
      motion.removeEventListener('change', update);
      node.removeEventListener('webglcontextlost', lost);
      node.removeEventListener('webglcontextrestored', update);
    };
  }, []);
  return (
    <div className="portrait" aria-hidden="true">
      <picture>
        <source media="(max-width: 820px), (max-aspect-ratio: 11/10)" srcSet="/images/david-mobile.webp" />
        <img src="/images/david.webp" alt="" fetchPriority="high" />
      </picture>
      <canvas ref={canvas} />
    </div>
  );
}
