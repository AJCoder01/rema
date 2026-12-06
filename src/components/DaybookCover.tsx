import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowUpRight, Menu, Play, X } from 'lucide-react';
import { gsap } from 'gsap';
import Portrait from '../portrait/Portrait';
import Dialog from './Dialog';
import walkthrough from '../../docs/product/walkthrough.mp4?url';

export function isCoverSection(hash: string) {
  return ['#setup-title', '#guide', '#privacy', '#top'].includes(hash);
}

export function Brand() {
  return <span className="wordmark">rema.</span>;
}

export default function DaybookCover({ children }: { children?: ReactNode }) {
  const starting = children != null;
  const daybook = starting ? '#setup-title' : '#/today';
  // Matching the actual fragment lets native links work even when clicked twice.
  const top = starting ? 'top' : '/about';
  const guideId = starting ? 'guide' : '/about?section=guide';
  const privacy = starting ? 'privacy' : '/about?section=privacy';
  const [menu, setMenu] = useState(false);
  const [watching, setWatching] = useState(false);
  const page = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  // Native fragment navigation handles ordinary links. A bookmark can arrive
  // before the cover mounts, and an open modal makes the destination inert.
  const followFragment = useRef(Boolean(window.location.hash));
  useEffect(() => {
    if (watching) {
      const navigate = () => {
        followFragment.current = true;
        setWatching(false);
      };
      window.addEventListener('hashchange', navigate);
      return () => window.removeEventListener('hashchange', navigate);
    }
    if (!followFragment.current) return;
    followFragment.current = false;
    const section = document.getElementById(window.location.hash.slice(1)) ?? document.getElementById(top);
    section?.focus({ preventScroll: true });
    section?.scrollIntoView({ block: 'start' });
  }, [top, watching]);
  useEffect(() => {
    const root = page.current!;
    const media = gsap.matchMedia();
    media.add('(prefers-reduced-motion: no-preference)', () => {
      gsap.from(root.querySelectorAll('.cover-copy > *, .watch'), {
        opacity: 0,
        y: 22,
        stagger: 0.065,
        duration: 0.65,
        ease: 'power3.out',
        clearProps: 'opacity,transform',
      });
    });
    const header = root.querySelector('header')!;
    const update = () => header.toggleAttribute('data-scrolled', window.scrollY > 30);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => {
      media.revert();
      window.removeEventListener('scroll', update);
    };
  }, []);
  useEffect(() => {
    if (!menu) return;
    function close() {
      setMenu(false);
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        close();
        toggle.current?.focus();
      }
    }
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !toggle.current?.closest('header')?.contains(event.target)) close();
    }
    document.addEventListener('pointerdown', outside);
    window.addEventListener('hashchange', close);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      window.removeEventListener('hashchange', close);
      document.removeEventListener('keydown', escape);
    };
  }, [menu]);
  return (
    <main className="setup" ref={page}>
      <header
        className={'cover-header' + (menu ? ' expanded' : '')}
        onBlur={(e) => {
          if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setMenu(false);
        }}
      >
        <a className="brand" href={'#' + top} onClick={() => setMenu(false)} aria-label="Rema home">
          <Brand />
        </a>
        <a href={daybook} className="button primary cover-start" onClick={() => setMenu(false)}>
          {starting ? 'Get started' : 'Open daybook'} <ArrowUpRight aria-hidden="true" />
        </a>
        <button
          ref={toggle}
          className="menu-toggle"
          type="button"
          aria-expanded={menu}
          aria-controls="cover-nav"
          aria-label={menu ? 'Close menu' : 'Open menu'}
          onClick={() => setMenu(!menu)}
        >
          {menu ? <X /> : <Menu />}
        </button>
        <nav id="cover-nav" aria-label="About Rema" onClick={() => setMenu(false)}>
          <a href={daybook}>Daybook</a>
          <a href={'#' + guideId}>How it works</a>
          <a href={'#' + privacy}>Your data</a>
        </nav>
      </header>
      <section className="cover" aria-label="Introduction" id={top} tabIndex={-1}>
        <Portrait />
        <div className="cover-copy">
          <p className="cover-label">Personal spending planner</p>
          <h1>
            Can I afford
            <br />
            dinner out?
            <br />
            <em>Let’s do the maths.</em>
          </h1>
          <p className="cover-description">
            Set aside rent and groceries, check the cost of a night out and see what you can spend each day
            until payday.
          </p>
          <div className="cover-actions">
            <a className="button primary" href={daybook}>
              {starting ? 'Start my daybook' : 'Go to my daybook'} <ArrowUpRight aria-hidden="true" />
            </a>
            <a className="button secondary" href={'#' + guideId}>
              Explore Rema <ArrowUpRight aria-hidden="true" />
            </a>
          </div>
        </div>
        <button className="watch" type="button" onClick={() => setWatching(true)}>
          Watch the walkthrough{' '}
          <span>
            <Play size={13} fill="currentColor" aria-hidden="true" />
          </span>
        </button>
      </section>
      {watching && (
        <Dialog title="A minute with Rema" onClose={() => setWatching(false)}>
          <video
            className="walkthrough"
            controls
            autoPlay
            playsInline
            muted
            aria-label="Setting a budget, recording dinner and comparing groceries"
            src={walkthrough}
          />
          <p className="video-note">
            Follow a dinner bill, a serving of oats and a grocery cart in a separate, temporary daybook.{' '}
            <a href={walkthrough} download="rema-walkthrough.mp4">
              Download the video (MP4)
            </a>
            .
          </p>
        </Dialog>
      )}
      <div className="setup-spread">
        <DaybookGuide id={guideId} />
        {children ?? (
          <aside className="cover-index" aria-label="Daybook sections">
            <h2>
              Open your <em>daybook.</em>
            </h2>
            {sections.map(([id, label]) => (
              <a key={id} className="line-link" href={'#/' + id}>
                {label}
                <ArrowUpRight aria-hidden="true" />
              </a>
            ))}
          </aside>
        )}
      </div>
      <section className="privacy" aria-labelledby={privacy}>
        <h2 id={privacy} tabIndex={-1}>
          Your <em>data.</em>
        </h2>
        <div>
          <p>
            A cookie gives this browser access to your daybook. Anyone using this browser profile can open it.
            Clearing cookies can cut off your access.
          </p>
          <p>
            In workspace settings you can download your records or permanently erase them. Downloaded records
            are for reference and can’t be imported.
          </p>
          <a href={daybook} className="line-link">
            {starting ? 'Go to my plan' : 'Return to my daybook'} <ArrowUpRight aria-hidden="true" />
          </a>
        </div>
      </section>
      <footer className="cover-footer">
        <span className="brand">
          <Brand />
        </span>
        <a className="line-link" href={'#' + top}>
          Back to top <ArrowUpRight aria-hidden="true" />
        </a>
      </footer>
    </main>
  );
}

const sections = [
  ['today', 'Today’s budget'],
  ['outings', 'Outings'],
  ['pantry', 'Pantry'],
  ['basket', 'Shopping basket'],
  ['activity', 'Activity'],
];

const guide = [
  [
    'Set a daily budget',
    'Choose the last day your money needs to cover. Rema subtracts your essentials, reserve and planned outings, then divides what’s left across the remaining days.',
  ],
  [
    'Check a night out',
    'Try the cost of food and travel before you commit. Save an outing to hold that money, then replace the estimate with the final bill.',
  ],
  [
    'Plan the next shop',
    'Track what’s in your pantry and compare whole baskets using prices you enter. Rema accounts for pack sizes, stock and store fees.',
  ],
];

function DaybookGuide({ id }: { id: string }) {
  return (
    <section className="guide" aria-labelledby={id}>
      <h2 id={id} tabIndex={-1}>
        How it <em>works.</em>
      </h2>
      {guide.map(([title, description], i) => (
        <details key={title} name="guide-topic" open={i === 0}>
          <summary>
            <span aria-hidden="true">0{i + 1}</span>
            {title}
            <ArrowUpRight aria-hidden="true" />
          </summary>
          <p>{description}</p>
        </details>
      ))}
    </section>
  );
}
