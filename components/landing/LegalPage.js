import '../../app/landing.css';
import { SiteHeader, SiteFooter } from './HomeParts';

// Shared frame for /privacy, /terms, /pricing and /refunds: the site's nav look, plain readable text.
export default function LegalPage({ title, updated, children, wide }) {
  return (
    <div className="lp" data-theme="dark">
      <SiteHeader />
      <main className={'lp-legal' + (wide ? ' wide' : '')}>
        <h1>{title}</h1>
        {updated && <p className="lp-updated">Last updated {updated}</p>}
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
