import '../../app/landing.css';
import '../../app/blog/blog.css';
import { SiteHeader, SiteFooter } from '../landing/HomeParts';

// Site header + footer around the blog pages (same look as the home and legal pages).
export default function BlogFrame({ children }) {
  return (
    <div className="lp bl" data-theme="dark">
      <SiteHeader />
      {children}
      <SiteFooter />
    </div>
  );
}
