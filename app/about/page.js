import { Story, Team } from '../../components/About';
import { pageMetadata } from '../../lib/seo';
import { orgLd, crumbsLd, ldJson, SITE, ONE_LINER } from '../../lib/facts';
import { getTeam } from '../../lib/team';
import '../landing.css';
import { SiteHeader, SiteFooter } from '../../components/landing/HomeParts';

export function generateMetadata() {
  return pageMetadata('about', '/about');
}

// /about: the story of Nibble and the two people who make it (moved off the home page)
export const revalidate = 600;
export default async function AboutPage() {
  const team = await getTeam();
  return (
    <div className="lp" data-theme="dark">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson([
        { '@context': 'https://schema.org', '@type': 'AboutPage', name: 'About Nibble', url: SITE + '/about', description: ONE_LINER, about: { '@id': SITE + '/#org' } },
        orgLd(),
        crumbsLd([['About', SITE + '/about']]),
      ]) }} />
      <SiteHeader />

      <main className="lp-aboutpage">
        <section className="lp-sec">
          <div className="lp-wrap">
            <header className="lp-head center">
              <span className="lp-kicker">About</span>
              <h1 className="lp-about-title">A tiny friend for your desktop, and your friends’ too.</h1>
            </header>
            <div className="lp-about"><Story /></div>
          </div>
        </section>

        <section className="lp-sec">
          <div className="lp-wrap">
            <header className="lp-head center">
              <span className="lp-kicker">The team</span>
              <h2>Made by two people in Colombo.</h2>
              <p>Nibble is a small, independent project. We design it, build it, test it and answer every message ourselves.</p>
            </header>
            <Team people={team} />
          </div>
        </section>

        <section className="lp-sec">
          <div className="lp-wrap">
            <div className="lp-values">
              {[
                ['🆓', 'Free, no ads', 'Every pet, game and social feature is free. No ads, ever. Premium is optional and only adds extras.'],
                ['🔒', 'Private by default', 'The apps you use never leave your computer. Friends only see your username, your pet and what you send them.'],
                ['🇱🇰', 'Made in Sri Lanka', 'Designed and built in Colombo, for desktops everywhere: Windows 10 and 11, and macOS.'],
              ].map(([i, t, d]) => (
                <article key={t} className="lp-value"><span>{i}</span><b>{t}</b><p>{d}</p></article>
              ))}
            </div>
          </div>
        </section>

        <section className="lp-final">
          <div className="lp-wrap">
            <h2>Say hi to Nibble.</h2>
            <p>Free for Windows and Mac. A pet lands on your desktop about a minute after you download it.</p>
            <div className="lp-cta center">
              <a href="/download" className="lp-btn">Download Nibble</a>
              <a href="/contact" className="lp-btn ghost">Contact us</a>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
