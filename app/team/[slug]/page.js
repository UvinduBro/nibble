import { notFound } from 'next/navigation';
import { getTeam, DEFAULT_TEAM, TEAM_UPDATED, SOCIALS, bioParas, personUrl } from '../../../lib/team';
import { SITE, NAME, ldJson, crumbsLd, orgLd } from '../../../lib/facts';
import { SiteHeader, SiteFooter } from '../../../components/landing/HomeParts';
import { SocialIcon } from '../../../components/About';
import '../../landing.css';

// /team/<slug>: a founder's profile card. Not linked from the nav or footer (only from the /about cards),
// but in the sitemap, llms.txt and JSON-LD, so search engines and AI answers about the person find it.
export const dynamicParams = false;
export const revalidate = 600;
export function generateStaticParams() { return DEFAULT_TEAM.map((p) => ({ slug: p.slug })); }

const abs = (u) => (u.startsWith('/') ? SITE + u : u);

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const p = (await getTeam()).find((x) => x.slug === slug);
  if (!p) return {};
  const [first, ...rest] = p.name.split(' ');
  const tag = p.tag ? p.tag[0].toUpperCase() + p.tag.slice(1) : 'Team';
  const title = `${p.name} | ${tag} of ${NAME}`; // e.g. "Uvindu Rajapakshe | Founder of Nibble"
  const description = bioParas(p.bio)[0].slice(0, 158);
  return {
    title: { absolute: title.length > 60 ? `${p.name} | ${NAME}` : title },
    description,
    alternates: { canonical: `/team/${p.slug}` },
    keywords: [p.name, ...p.aka, `${p.name} ${NAME}`, `${NAME} founder`, `${NAME} desktop pet`, ...p.skills.slice(0, 4)],
    openGraph: { type: 'profile', url: `/team/${p.slug}`, title: `${p.name} · ${NAME}`, description, firstName: first, lastName: rest.join(' '), username: p.aka[p.aka.length - 1] || undefined, images: [{ url: abs(p.photo), alt: p.name }] },
    twitter: { card: 'summary', title: `${p.name} · ${NAME}`, description, images: [abs(p.photo)] },
  };
}

export function personLd(p, all) {
  return {
    '@context': 'https://schema.org', '@type': 'ProfilePage', '@id': personUrl(SITE, p) + '#page', url: personUrl(SITE, p),
    name: `${p.name} · ${NAME}`, dateModified: p.updated || TEAM_UPDATED,
    mainEntity: {
      '@type': 'Person', '@id': personUrl(SITE, p) + '#person', name: p.name, ...(p.aka.length ? { alternateName: p.aka } : {}),
      jobTitle: p.role, description: bioParas(p.bio).join(' '), image: abs(p.photo), url: personUrl(SITE, p),
      ...(Object.values(p.social).length ? { sameAs: Object.values(p.social) } : {}),
      knowsAbout: p.skills, worksFor: { '@id': SITE + '/#org' },
      homeLocation: { '@type': 'Place', name: p.location }, nationality: { '@type': 'Country', name: 'Sri Lanka' },
      colleague: all.filter((x) => x.slug !== p.slug).map((x) => ({ '@id': personUrl(SITE, x) + '#person', name: x.name })),
    },
  };
}

export default async function TeamPage({ params }) {
  const { slug } = await params;
  const team = await getTeam();
  const p = team.find((x) => x.slug === slug);
  if (!p) notFound();
  const others = team.filter((x) => x.slug !== slug);
  const links = SOCIALS.filter(([k]) => p.social[k]);
  return (
    <div className="lp" data-theme="dark">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson([personLd(p, team), orgLd(), crumbsLd([['About', SITE + '/about'], [p.name, personUrl(SITE, p)]])]) }} />
      <SiteHeader />
      <main className="tm">
        <div className="lp-wrap">
          <nav className="tm-crumb" aria-label="Breadcrumb"><a href="/about">About</a><span aria-hidden>/</span><span>{p.tag}</span></nav>
          <article className="tm-card">
            <div className="tm-photo"><img src={p.photo} alt={p.name} width="320" height="320" /><span className="about-tag">{p.tag}</span></div>
            <div className="tm-main">
              <h1>{p.name}</h1>
              <p className="tm-title">{p.title}</p>
              <p className="tm-meta"><span>📍 {p.location}</span>{p.aka.length > 0 && <span>Also known as {p.aka.join(', ')}</span>}</p>
              {links.length > 0 && (
                <div className="tm-social">
                  {links.map(([k, label]) => (
                    <a key={k} href={p.social[k]} target="_blank" rel="noopener noreferrer me" aria-label={`${p.name} on ${label}`}><SocialIcon k={k} /><span>{label}</span></a>
                  ))}
                </div>
              )}
            </div>
          </article>
          <div className="tm-grid">
            <section className="tm-box">
              <h2>About {p.name.split(' ')[0]}</h2>
              {bioParas(p.bio).map((t, i) => <p key={i}>{t}</p>)}
            </section>
            {p.skills.length > 0 && (
              <section className="tm-box">
                <h2>What {p.name.split(' ')[0]} does</h2>
                <ul className="tm-skills">{p.skills.map((s) => <li key={s}>{s}</li>)}</ul>
              </section>
            )}
          </div>
          {others.length > 0 && (
            <section className="tm-others">
              <h2>The rest of the team</h2>
              <div className="tm-others-row">
                {others.map((o) => (
                  <a key={o.slug} href={`/team/${o.slug}`} className="tm-mini">
                    <img src={o.photo} alt="" width="56" height="56" loading="lazy" />
                    <span><b>{o.name}</b><small>{o.role}</small></span>
                  </a>
                ))}
                <a href="/about" className="tm-mini tm-about"><span><b>The story of Nibble</b><small>Why we made a desktop pet</small></span></a>
              </div>
            </section>
          )}
        </div>
        <section className="lp-final">
          <div className="lp-wrap">
            <h2>Say hi to Nibble.</h2>
            <p>The free desktop pet for Windows and Mac, made in Colombo.</p>
            <div className="lp-cta center"><a href="/download" className="lp-btn">Download Nibble</a><a href="/contact" className="lp-btn ghost">Contact us</a></div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
