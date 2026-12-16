// "About": the idea behind Nibble (Story) and the two people behind it (Team, on /about; data in lib/team.js).
const ICONS = {
  linkedin: 'M20.45 20.45h-3.56v-5.57c0-1.33-.03-3.04-1.85-3.04-1.86 0-2.14 1.45-2.14 2.94v5.67H9.34V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12zM7.12 20.45H3.56V9h3.56v11.45z',
  instagram: 'M12 2.16c3.2 0 3.58.01 4.85.07 3.25.15 4.77 1.69 4.92 4.92.06 1.27.07 1.65.07 4.85s-.01 3.58-.07 4.85c-.15 3.23-1.66 4.77-4.92 4.92-1.27.06-1.64.07-4.85.07s-3.58-.01-4.85-.07c-3.26-.15-4.77-1.7-4.92-4.92C2.17 15.58 2.16 15.2 2.16 12s.01-3.58.07-4.85C2.38 3.92 3.9 2.38 7.15 2.23 8.42 2.17 8.8 2.16 12 2.16zM12 0C8.74 0 8.33.01 7.05.07 2.7.27.27 2.69.07 7.05.01 8.33 0 8.74 0 12s.01 3.67.07 4.95c.2 4.36 2.62 6.78 6.98 6.98C8.33 23.99 8.74 24 12 24s3.67-.01 4.95-.07c4.35-.2 6.78-2.62 6.98-6.98.06-1.28.07-1.69.07-4.95s-.01-3.67-.07-4.95c-.2-4.35-2.63-6.78-6.98-6.98C15.67.01 15.26 0 12 0zm0 5.84a6.16 6.16 0 1 0 0 12.32 6.16 6.16 0 0 0 0-12.32zM12 16a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm6.4-11.85a1.44 1.44 0 1 0 0 2.88 1.44 1.44 0 0 0 0-2.88z',
  facebook: 'M24 12.07C24 5.4 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.7 4.53-4.7 1.31 0 2.68.24 2.68.24v2.97h-1.51c-1.49 0-1.96.93-1.96 1.89v2.26h3.33l-.53 3.49h-2.8V24C19.61 23.1 24 18.1 24 12.07z',
  x: 'M18.24 2.25h3.31l-7.23 8.26 8.5 11.24h-6.66l-5.21-6.82-5.97 6.82H1.68l7.73-8.84L1.25 2.25h6.83l4.71 6.23 5.45-6.23zm-1.16 17.52h1.83L7.08 4.13H5.12l11.96 15.64z',
  github: 'M12 .3a12 12 0 0 0-3.8 23.38c.6.12.82-.26.82-.58v-2.02c-3.34.73-4.04-1.61-4.04-1.61-.55-1.39-1.34-1.76-1.34-1.76-1.09-.74.08-.73.08-.73 1.2.09 1.84 1.24 1.84 1.24 1.07 1.84 2.81 1.31 3.5 1 .1-.78.42-1.31.76-1.61-2.67-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.13-.3-.54-1.52.12-3.18 0 0 1-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.28-1.55 3.29-1.23 3.29-1.23.66 1.66.25 2.88.12 3.18.77.84 1.23 1.91 1.23 3.22 0 4.61-2.81 5.62-5.48 5.92.43.37.81 1.1.81 2.22v3.29c0 .32.22.7.82.58A12 12 0 0 0 12 .3',
  youtube: 'M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31 31 0 0 0 0 12a31 31 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31 31 0 0 0 24 12a31 31 0 0 0-.5-5.8zM9.6 15.6V8.4l6.2 3.6-6.2 3.6z',
  tiktok: 'M12.53.02C13.84 0 15.14.01 16.44 0c.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z',
  website: 'M12 0a12 12 0 1 0 0 24 12 12 0 0 0 0-24zm7.9 7h-3.3a18 18 0 0 0-1.5-4.2A10 10 0 0 1 19.9 7zM12 2.1c.9 1.2 1.7 2.9 2.2 4.9H9.8c.5-2 1.3-3.7 2.2-4.9zM2.4 14a10 10 0 0 1 0-4h3.8a20 20 0 0 0 0 4H2.4zm.9 2h3.3c.4 1.5.9 2.9 1.5 4.2A10 10 0 0 1 3.3 16zM6.6 7H3.3a10 10 0 0 1 4.8-4.2C7.5 4.1 7 5.5 6.6 7zM12 21.9c-.9-1.2-1.7-2.9-2.2-4.9h4.4c-.5 2-1.3 3.7-2.2 4.9zm2.6-6.9H9.4a18 18 0 0 1 0-6h5.2a18 18 0 0 1 0 6zm.3 5.2c.6-1.3 1.1-2.7 1.5-4.2h3.3a10 10 0 0 1-4.8 4.2zm2.9-6.2a20 20 0 0 0 0-4h3.8a10 10 0 0 1 0 4h-3.8z',
};
const LABEL = { linkedin: 'LinkedIn', instagram: 'Instagram', facebook: 'Facebook', x: 'X', github: 'GitHub', youtube: 'YouTube', tiktok: 'TikTok', website: 'Website' };
export const SocialIcon = ({ k }) => <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d={ICONS[k] || ICONS.website} /></svg>;

// the idea behind Nibble (home page "About" teaser and the top of /about)
export function Story() {
  return (
    <div className="about-story">
      <p>
        Nibble is a tiny companion that lives on your desktop. It walks along the tops of your windows, hops between them,
        naps on the taskbar and reacts to what you’re doing, so your screen feels a little less lonely while you work.
      </p>
      <p>
        The idea grew from one pet into a small social world: friends’ pets can visit each other, deliver messages, cuddle,
        squabble and make up over ice cream, remind you about deadlines, play games and even listen to music together.
      </p>
      <p className="about-sign">Designed and built in Sri Lanka.</p>
    </div>
  );
}

// the two people behind Nibble (only on /about); each card opens their profile at /team/<slug>
export function Team({ people }) {
  return (
    <div className="about-cards">
      {people.map((p) => (
        <article key={p.slug} className="about-card">
          <a href={`/team/${p.slug}`} className="about-link" aria-label={`${p.name}: ${p.role}. Open profile`}>
            <div className="glitch">
              <img src={p.photo} alt={p.name} loading="lazy" />
              <span className="gl gl-a" style={{ backgroundImage: `url(${p.photo})` }} aria-hidden="true" />
              <span className="gl gl-b" style={{ backgroundImage: `url(${p.photo})` }} aria-hidden="true" />
              <span className="gl-scan" aria-hidden="true" />
              <span className="about-tag">{p.tag}</span>
            </div>
          </a>
          <div className="about-body">
            <h3><a href={`/team/${p.slug}`}>{p.name}</a></h3>
            <span className="about-role">{p.role}</span>
            {Object.keys(p.social).length > 0 && <div className="about-social">
              {Object.keys(p.social).map((k) => (
                <a key={k} href={p.social[k]} target="_blank" rel="noopener noreferrer" aria-label={`${p.name} on ${LABEL[k] || k}`} title={LABEL[k] || k}>
                  <SocialIcon k={k} />
                </a>
              ))}
            </div>}
            <a href={`/team/${p.slug}`} className="about-more">View profile →</a>
          </div>
        </article>
      ))}
    </div>
  );
}
