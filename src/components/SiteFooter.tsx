import { ArrowUp, ArrowUpRight } from 'lucide-react';
import { Brand } from './DaybookCover';

interface SiteFooterProps {
  variant: 'cover' | 'app' | 'legal';
  brandHref?: string;
  topHref?: string;
  meta?: string;
  onSettings?: () => void;
}

export default function SiteFooter({
  variant,
  brandHref = '#/about',
  topHref = '#top',
  meta,
  onSettings,
}: SiteFooterProps) {
  return (
    <footer className={'site-footer ' + (variant === 'cover' || variant === 'legal' ? 'is-cover' : 'is-app')}>
      <div className="footer-brand-group">
        <a className="brand" href={brandHref} aria-label="Rema home">
          <Brand />
        </a>
        <span className="footer-copy">{meta ?? '© 2026 Rema'}</span>
      </div>

      <nav className="footer-links" aria-label="Legal and trust">
        <a href="#/privacy">Privacy Policy</a>
        <a href="#/terms">Terms of Use</a>
        <a href="#/security">Security</a>
        <a href="/third-party-notices.txt" target="_blank" rel="noopener noreferrer">
          Licenses
        </a>
      </nav>

      <div className="footer-end">
        {variant === 'app' && onSettings ? (
          <button type="button" className="footer-action" onClick={onSettings}>
            Workspace settings <ArrowUpRight size={13} aria-hidden="true" />
          </button>
        ) : (
          <a className="top-link" href={topHref}>
            Top <ArrowUp size={14} aria-hidden="true" />
          </a>
        )}
      </div>
    </footer>
  );
}
