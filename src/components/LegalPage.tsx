import { useEffect, useRef } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Brand } from './DaybookCover';
import { ThemeButton } from './Theme';
import { MusicButton } from './Music';
import SiteFooter from './SiteFooter';
import './legal.css';

export type LegalSlug = 'privacy' | 'terms' | 'security';

export function readLegalSlug(hash = window.location.hash): LegalSlug | null {
  const page = hash.slice(1).replace(/^\//, '').split('?')[0];
  if (page === 'privacy' || page === 'terms' || page === 'security') return page;
  return null;
}

interface LegalSection {
  heading: string;
  body: string[];
}

const CONTENT: Record<
  LegalSlug,
  { title: string; subtitle: string; updated: string; sections: LegalSection[] }
> = {
  privacy: {
    title: 'Privacy Policy',
    subtitle: 'How Rema handles your cashflow figures, browser session, and payment scans.',
    updated: 'Last updated: December 2026',
    sections: [
      {
        heading: '1. Built for minimal data collection',
        body: [
          'Rema does not require account registration, email addresses, phone numbers, bank credentials, or third-party bank aggregators. You never sign in with a social provider, and we do not run advertising trackers, analytics pixels, or cross-site scripts.',
        ],
      },
      {
        heading: '2. Information you enter',
        body: [
          'When you set up a cashflow cycle, Rema stores only the figures you explicitly enter, including your cycle balance, payday date, savings reserve, recurring bills, planned purchases, and logged expenses, so your workspace remains available across visits from your browser.',
          'Each workspace is isolated behind a randomly generated session identifier. Other visitors cannot view, query, or modify your records.',
        ],
      },
      {
        heading: '3. On-device SMS parsing & screenshot scanning',
        body: [
          'When you paste a UPI alert or upload a payment screenshot, all text extraction and optical character recognition happen exclusively inside your browser.',
          'Your screenshot image and pasted SMS text are never uploaded to Rema’s servers or sent to external OCR or AI providers. Only the expense fields you review and confirm are saved to your workspace.',
        ],
      },
      {
        heading: '4. Cookies and local browser storage',
        body: [
          'Rema sets one strictly necessary session cookie (rema_workspace) configured with HttpOnly, SameSite=Strict, and Secure attributes (over HTTPS) to keep your browser connected to your workspace. Clearing cookies disconnects your browser from that workspace.',
          'Your visual theme choice (light or dark) and ambient sound preference are stored only in your browser’s local storage and are never transmitted to any server.',
        ],
      },
      {
        heading: '5. Data retention, export, and permanent deletion',
        body: [
          'You stay in full control of your data. At any time inside Workspace Settings → Your Data, you can download a complete JSON backup, export your expenses as CSV, or permanently erase your entire workspace immediately.',
          'Unused setup sessions expire automatically within 24 hours, and inactive workspaces are purged after their session expires.',
        ],
      },
    ],
  },
  terms: {
    title: 'Terms of Use',
    subtitle: 'Clear ground rules for using Rema as your personal cashflow companion.',
    updated: 'Last updated: December 2026',
    sections: [
      {
        heading: '1. Informational budgeting tool only',
        body: [
          'Rema is a personal cashflow calculator designed to help you estimate what is comfortable to spend day to day. Rema does not connect to banks, hold or transfer money, or provide licensed financial, legal, tax, or investment advice.',
          'All calculations depend solely on the balances, bills, and expenses you enter. Always verify payment amounts and due dates with your bank or biller directly.',
        ],
      },
      {
        heading: '2. Reviewing scanned receipts and alerts',
        body: [
          'On-device SMS parsing and screenshot scanning are provided for convenience and may occasionally misread stylized fonts, partial crops, or unusual formats. You are responsible for reviewing every pre-filled amount, merchant, and date before saving.',
        ],
      },
      {
        heading: '3. Session access and backups',
        body: [
          'Because Rema operates without passwords or email recovery, your browser session cookie serves as the key to your workspace. Clearing browser site data, switching devices, or using private browsing windows will disconnect access to an unexported workspace.',
          'We recommend exporting a JSON or CSV backup from Workspace Settings whenever you want a permanent archive.',
        ],
      },
      {
        heading: '4. Acceptable use',
        body: [
          'You agree not to misuse Rema, including attempting to disrupt service availability, bypass rate limits or origin checks, probe other users’ sessions, or run automated scraping or denial-of-service traffic against the service.',
        ],
      },
      {
        heading: '5. Availability and limitation of liability',
        body: [
          'Rema is provided on an "as is" and "as available" basis without warranties of any kind, whether express or implied. To the fullest extent permitted by law, Rema and its maintainers are not liable for any indirect, incidental, or consequential financial loss arising from reliance on estimates generated by the app.',
        ],
      },
    ],
  },
  security: {
    title: 'Security & Data',
    subtitle: 'The safeguards protecting your workspace, browser session, and privacy.',
    updated: 'Last updated: December 2026',
    sections: [
      {
        heading: '1. Cryptographic session isolation',
        body: [
          'Every workspace session uses a 256-bit cryptographically random token. The server stores only a one-way SHA-256 hash of that token and delivers the cookie with HttpOnly, SameSite=Strict, and Secure flags so client-side scripts and cross-site pages cannot read it.',
        ],
      },
      {
        heading: '2. Zero third-party network dependencies',
        body: [
          'All fonts, scripts, styles, audio tracks, and OCR recognition models are self-hosted directly from Rema under a strict Content Security Policy. No third-party analytics, ad scripts, or external CDNs run inside your session.',
        ],
      },
      {
        heading: '3. Request integrity and abuse protection',
        body: [
          'Every state change verifies same-origin request headers, bounded JSON payloads, optimistic concurrency versions, and idempotent request IDs so multi-tab edits never silently overwrite each other.',
          'Built-in rate limiting, per-workspace storage bounds, strict input sanitization, and hardened HTTP transport headers protect the application from automated abuse and common web attacks.',
        ],
      },
      {
        heading: '4. Instant erasure and portability',
        body: [
          'Deleted workspaces are removed immediately with secure page clearing enabled at the storage layer. You can export your complete workspace to JSON or CSV anytime with spreadsheet formula sanitization built in.',
        ],
      },
    ],
  },
};

export default function LegalPage({
  slug,
  hasPlan,
}: {
  slug: LegalSlug;
  hasPlan: boolean;
}) {
  const doc = CONTENT[slug];
  const headingRef = useRef<HTMLHeadingElement>(null);
  const backHref = hasPlan ? '#/today' : '#/about';

  useEffect(() => {
    document.title = `${doc.title} · Rema`;
    window.scrollTo(0, 0);
    headingRef.current?.focus({ preventScroll: true });
  }, [doc.title, slug]);

  return (
    <div className="legal-shell" id="legal-top">
      <header className="cover-header">
        <div className="cover-header-inner">
          <a className="brand" href={backHref} aria-label="Rema home">
            <Brand />
          </a>
          <div className="cover-tools">
            <ThemeButton />
            <MusicButton />
            <a href={backHref} className="button ghost cover-start">
              <ArrowLeft size={14} aria-hidden="true" />
              {hasPlan ? 'Back to daybook' : 'Back home'}
            </a>
          </div>
        </div>
      </header>

      <main className="legal-main">
        <article className="legal-sheet">
          <header className="legal-head">
            <nav className="legal-tabs" aria-label="Policy documents">
              <a href="#/privacy" className={slug === 'privacy' ? 'active' : ''}>
                Privacy Policy
              </a>
              <a href="#/terms" className={slug === 'terms' ? 'active' : ''}>
                Terms of Use
              </a>
              <a href="#/security" className={slug === 'security' ? 'active' : ''}>
                Security
              </a>
            </nav>
            <span className="legal-updated">{doc.updated}</span>
            <h1 ref={headingRef} tabIndex={-1}>
              {doc.title}
            </h1>
            <p className="legal-subtitle">{doc.subtitle}</p>
          </header>

          <div className="legal-body">
            {doc.sections.map((section) => (
              <section key={section.heading} className="legal-section">
                <h2>{section.heading}</h2>
                {section.body.map((para, idx) => (
                  <p key={idx}>{para}</p>
                ))}
              </section>
            ))}
          </div>
        </article>
      </main>

      <SiteFooter variant="legal" brandHref={backHref} topHref="#legal-top" />
    </div>
  );
}
