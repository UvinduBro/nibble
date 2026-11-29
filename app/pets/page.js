import { SitePage, PageHero, CrewSection, FinalSection } from '../../components/landing/HomeParts';
import { pageMetadata } from '../../lib/seo';
import { crumbsLd, SITE } from '../../lib/facts';
import { SPECIES } from '../../lib/shop';
import { CHARACTERS } from '../../lib/characters';
import '../landing.css';

export function generateMetadata() {
  return pageMetadata('pets', '/pets');
}

const animals = SPECIES.filter((s) => s.key);
const anime = CHARACTERS.filter((c) => c.group === 'anime');
const classic = CHARACTERS.filter((c) => c.group === 'classic');

export default function Pets() {
  return (
    <SitePage ld={crumbsLd([['Pets and characters', SITE + '/pets']])}>
      <PageHero crumb="Pets and characters" title="Desktop pet characters: animals, anime crew and outfits"
        intro={`Nibble has ${animals.length} animals, the original Nibble in ${classic.length} classic colours and an anime crew of ${anime.length} special characters. Each one walks, talks and has a special move of its own, and you can dress any of them in outfits, hats and colours.`} />
      <CrewSection />
      <section className="lp-sec">
        <div className="lp-wrap lp-roster">
          <div>
            <h2 className="lp-panel-h">{animals.length} animals</h2>
            <p>The cat, puppy and bunny are free from day one. The rest unlock with points you earn by playing games.</p>
            <ul>{animals.map((a) => <li key={a.key}>{a.emoji} {a.label}{a.price ? '' : ' (free)'}</li>)}</ul>
          </div>
          <div>
            <h2 className="lp-panel-h">The anime crew ({anime.length})</h2>
            <p>Special characters with their own costume, lines and special move.</p>
            <ul>{anime.map((c) => <li key={c.key}><b>{c.name}</b>, {c.role.toLowerCase()}: {c.special}</li>)}</ul>
          </div>
          <div>
            <h2 className="lp-panel-h">Classic Nibble colours ({classic.length})</h2>
            <p>The original Nibble with a personality for each colour.</p>
            <ul>{classic.map((c) => <li key={c.key}><b>{c.name}</b>, {c.role.toLowerCase()}</li>)}</ul>
          </div>
        </div>
      </section>
      <FinalSection />
    </SitePage>
  );
}
