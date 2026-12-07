import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { flushSync } from 'react-dom';
import { Moon, Sun } from 'lucide-react';

export type Theme = 'light' | 'dark';

const STORAGE_KEY = 'rema.theme';

export function readInitialTheme(): Theme {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Ignore storage failures in private contexts.
  }
  return 'light';
}

export function applyThemeDom(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#0f1720' : '#ebf4f0');
}

interface ToggleOrigin {
  x: number;
  y: number;
}

const ThemeContext = createContext<{ theme: Theme; toggle: (origin?: ToggleOrigin) => void }>({
  theme: 'light',
  toggle: () => {},
});

function spawnFallbackRipple(x: number, y: number, nextTheme: Theme) {
  const ripple = document.createElement('span');
  ripple.className = 'theme-ripple-wash ' + (nextTheme === 'dark' ? 'to-dark' : 'to-light');
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  ripple.style.left = `${x}px`;
  ripple.style.top = `${y}px`;
  ripple.style.width = `${radius * 2}px`;
  ripple.style.height = `${radius * 2}px`;
  document.body.appendChild(ripple);
  window.setTimeout(() => ripple.remove(), 560);
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(readInitialTheme);
  const themeRef = useRef(theme);
  themeRef.current = theme;

  useEffect(() => {
    applyThemeDom(theme);
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // Ignore storage failures.
    }
  }, [theme]);

  const toggle = useCallback((origin?: ToggleOrigin) => {
    const next: Theme = themeRef.current === 'light' ? 'dark' : 'light';
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reduced) {
      applyThemeDom(next);
      setTheme(next);
      return;
    }

    const x = origin?.x ?? window.innerWidth - 64;
    const y = origin?.y ?? 36;
    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y),
    );

    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => {
        ready: Promise<void>;
        finished: Promise<void>;
      };
    };

    if (typeof doc.startViewTransition === 'function') {
      document.documentElement.classList.add('is-theme-switching');
      try {
        const transition = doc.startViewTransition(() => {
          applyThemeDom(next);
          flushSync(() => setTheme(next));
        });
        void transition.ready
          .then(() => {
            document.documentElement.animate(
              {
                clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${endRadius}px at ${x}px ${y}px)`],
              },
              {
                duration: 540,
                easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                pseudoElement: '::view-transition-new(root)',
              },
            );
          })
          .catch(() => undefined);
        void transition.finished
          .finally(() => {
            document.documentElement.classList.remove('is-theme-switching');
          })
          .catch(() => undefined);
        return;
      } catch {
        document.documentElement.classList.remove('is-theme-switching');
      }
    }

    // Smooth fallback for browsers without View Transitions API
    document.documentElement.classList.add('theme-fade-fallback');
    spawnFallbackRipple(x, y, next);
    applyThemeDom(next);
    setTheme(next);
    window.setTimeout(() => {
      document.documentElement.classList.remove('theme-fade-fallback');
    }, 420);
  }, []);

  return <ThemeContext.Provider value={{ theme, toggle }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}

export function ThemeButton() {
  const { theme, toggle } = useTheme();
  const isDark = theme === 'dark';

  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    toggle({
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    });
  }

  return (
    <button
      type="button"
      className={'theme-button' + (isDark ? ' is-dark' : '')}
      onClick={handleClick}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      aria-pressed={isDark}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
    >
      <span className="theme-icon-stack" aria-hidden="true">
        <Sun className="theme-icon-sun" size={16} />
        <Moon className="theme-icon-moon" size={16} />
      </span>
    </button>
  );
}
