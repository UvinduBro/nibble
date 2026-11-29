import { SitePage, PageHero, DemoSection, FeaturesSection, ReachSection, FinalSection } from '../../components/landing/HomeParts';
import { pageMetadata } from '../../lib/seo';
import { crumbsLd, SITE } from '../../lib/facts';
import '../landing.css';

export function generateMetadata() {
  return pageMetadata('features', '/features');
}

export default function Features() {
  return (
    <SitePage ld={crumbsLd([['Features', SITE + '/features']])}>
      <PageHero crumb="Features" title="Desktop pet features: everything Nibble does"
        intro="Nibble is a free desktop pet app for Windows and Mac. Your pet walks along the tops of your windows, reacts to the apps you use, naps when you step away and reminds you to take breaks. Add friends and their pets visit your screen, you can chat through your pets, listen to music in sync and play 14 mini games for points.">
        <ul className="lp-ph-facts"><li>Free, no ads</li><li>Windows 10 & 11</li><li>macOS 12+</li><li>Friends, music and games built in</li></ul>
      </PageHero>
      <DemoSection />
      <FeaturesSection />
      <ReachSection />
      <FinalSection />
    </SitePage>
  );
}
