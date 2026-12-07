import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useTheme } from './Theme';

export type AuroraMood = 'ok' | 'tight' | 'over';

const MoodContext = createContext<{ mood: AuroraMood; setMood: (next: AuroraMood) => void }>({
  mood: 'ok',
  setMood: () => {},
});

export function AuroraProvider({ children }: { children: ReactNode }) {
  const [mood, setMood] = useState<AuroraMood>('ok');
  return (
    <MoodContext.Provider value={{ mood, setMood }}>
      <AuroraCanvas mood={mood} />
      <div className="app-foreground">{children}</div>
    </MoodContext.Provider>
  );
}

export function useAuroraMood() {
  return useContext(MoodContext);
}

type OrbSpec = readonly [color: string, bx: number, by: number, radius: number];

const LIGHT_ORBS: Record<AuroraMood, readonly OrbSpec[]> = {
  ok: [
    ['rgba(16, 185, 129, 0.28)', 0.18, 0.24, 0.58],
    ['rgba(56, 189, 248, 0.24)', 0.84, 0.2, 0.55],
    ['rgba(167, 243, 208, 0.42)', 0.5, 0.86, 0.64],
    ['rgba(196, 181, 253, 0.1)', 0.7, 0.56, 0.42],
    ['rgba(255, 255, 255, 0.82)', 0.5, 0.42, 0.4],
  ],
  tight: [
    ['rgba(245, 158, 11, 0.26)', 0.2, 0.26, 0.58],
    ['rgba(251, 146, 60, 0.24)', 0.82, 0.24, 0.54],
    ['rgba(167, 243, 208, 0.26)', 0.5, 0.86, 0.62],
    ['rgba(255, 255, 255, 0.78)', 0.5, 0.42, 0.4],
  ],
  over: [
    ['rgba(244, 63, 94, 0.24)', 0.22, 0.28, 0.58],
    ['rgba(251, 113, 133, 0.22)', 0.8, 0.24, 0.56],
    ['rgba(253, 186, 116, 0.28)', 0.5, 0.86, 0.62],
    ['rgba(255, 255, 255, 0.72)', 0.5, 0.42, 0.4],
  ],
};

// Cool Midnight Slate — rich twilight teal/indigo depth, never flat #000 black.
const DARK_ORBS: Record<AuroraMood, readonly OrbSpec[]> = {
  ok: [
    ['rgba(20, 184, 166, 0.24)', 0.18, 0.22, 0.62],
    ['rgba(56, 189, 248, 0.18)', 0.84, 0.2, 0.58],
    ['rgba(52, 211, 153, 0.16)', 0.52, 0.88, 0.65],
    ['rgba(99, 102, 241, 0.15)', 0.74, 0.58, 0.48],
  ],
  tight: [
    ['rgba(245, 158, 11, 0.22)', 0.2, 0.24, 0.6],
    ['rgba(56, 189, 248, 0.14)', 0.82, 0.22, 0.55],
    ['rgba(251, 146, 60, 0.16)', 0.52, 0.86, 0.62],
    ['rgba(99, 102, 241, 0.13)', 0.74, 0.56, 0.46],
  ],
  over: [
    ['rgba(244, 63, 94, 0.24)', 0.22, 0.26, 0.6],
    ['rgba(251, 113, 133, 0.16)', 0.82, 0.22, 0.56],
    ['rgba(129, 140, 248, 0.14)', 0.5, 0.86, 0.62],
  ],
};

function AuroraCanvas({ mood }: { mood: AuroraMood }) {
  const { theme } = useTheme();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const moodRef = useRef<AuroraMood>(mood);
  const themeRef = useRef(theme);
  const drawRef = useRef<(() => void) | null>(null);
  moodRef.current = mood;
  themeRef.current = theme;

  // Redraw synchronously inside React commit so View Transitions capture the new theme canvas instantly.
  useLayoutEffect(() => {
    drawRef.current?.();
  }, [theme, mood]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let raf = 0;
    let time = 0;
    let targetMx = 0.5;
    let targetMy = 0.45;
    let mx = 0.5;
    let my = 0.45;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      const w = Math.max(1, Math.round(window.innerWidth * dpr));
      const h = Math.max(1, Math.round(window.innerHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = () => {
      const cw = window.innerWidth;
      const ch = window.innerHeight;
      const isDark = themeRef.current === 'dark';
      const activeMood = moodRef.current;

      ctx.fillStyle = isDark
        ? activeMood === 'over'
          ? '#16141e'
          : activeMood === 'tight'
            ? '#13171f'
            : '#0f1720'
        : activeMood === 'over'
          ? '#f8efef'
          : activeMood === 'tight'
            ? '#f7f3ea'
            : '#ebf4f0';
      ctx.fillRect(0, 0, cw, ch);

      const scrollShift = Math.min(0.22, (window.scrollY || 0) / 3600);
      const orbs = (isDark ? DARK_ORBS : LIGHT_ORBS)[activeMood];
      for (let i = 0; i < orbs.length; i++) {
        const [color, bx, by, radius] = orbs[i];
        const ox = (bx + Math.sin(time * 0.62 + i * 1.7) * 0.12 + (mx - 0.5) * 0.08) * cw;
        const oy = (by + Math.cos(time * 0.5 + i * 1.35) * 0.1 - scrollShift) * ch;
        const r = Math.max(cw, ch) * radius;
        const g = ctx.createRadialGradient(ox, oy, 0, ox, oy, r);
        g.addColorStop(0, color);
        g.addColorStop(1, isDark ? 'rgba(15, 23, 32, 0)' : 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, cw, ch);
      }

      ctx.save();
      ctx.globalCompositeOperation = isDark ? 'lighter' : 'screen';
      const rx = cw * (0.34 + mx * 0.32);
      const ry = ch * (0.44 - scrollShift * 0.8);
      const beam = ctx.createLinearGradient(rx - 280, ry - 200, rx + 280, ry + 200);
      beam.addColorStop(0, 'rgba(255, 255, 255, 0)');
      beam.addColorStop(0.45, isDark ? 'rgba(148, 210, 235, 0.05)' : 'rgba(255, 255, 255, 0.24)');
      beam.addColorStop(0.55, isDark ? 'rgba(52, 211, 153, 0.04)' : 'rgba(167, 243, 208, 0.18)');
      beam.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = beam;
      ctx.fillRect(0, 0, cw, ch);
      ctx.restore();
    };

    drawRef.current = draw;

    const tick = () => {
      if (document.hidden || motion.matches) {
        raf = 0;
        return;
      }
      time += 0.012;
      mx += (targetMx - mx) * 0.06;
      my += (targetMy - my) * 0.06;
      draw();
      raf = requestAnimationFrame(tick);
    };

    const onPointer = (e: PointerEvent) => {
      if (window.innerWidth > 0 && window.innerHeight > 0) {
        targetMx = e.clientX / window.innerWidth;
        targetMy = e.clientY / window.innerHeight;
      }
    };

    const onVisibility = () => {
      if (!document.hidden && !motion.matches && !raf) {
        raf = requestAnimationFrame(tick);
      }
    };

    const onResize = () => {
      resize();
      draw();
    };

    resize();
    draw();
    if (!motion.matches && !document.hidden) raf = requestAnimationFrame(tick);

    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('pointermove', onPointer, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    motion.addEventListener('change', onResize);

    return () => {
      drawRef.current = null;
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onPointer);
      document.removeEventListener('visibilitychange', onVisibility);
      motion.removeEventListener('change', onResize);
    };
  }, []);

  return (
    <div className="aurora-backdrop" aria-hidden="true">
      <canvas ref={canvasRef} className="aurora-canvas" />
      <div className="aurora-grain" />
    </div>
  );
}
