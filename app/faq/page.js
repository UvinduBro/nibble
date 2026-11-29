import { SitePage, PageHero, FaqSection, FinalSection, FAQ } from '../../components/landing/HomeParts';
import { pageMetadata } from '../../lib/seo';
import { crumbsLd, faqLd, SITE } from '../../lib/facts';
import '../landing.css';

export function generateMetadata() {
  return pageMetadata('faq', '/faq');
}

export default function Faq() {
  return (
    <SitePage ld={[crumbsLd([['FAQ', SITE + '/faq']]), faqLd(FAQ)]}>
      <PageHero crumb="FAQ" title="Desktop pet FAQ: Nibble questions answered"
        intro="Yes, Nibble is free, with no ads. It runs on Windows 10 and 11 and on macOS 12 or newer, uses about as much as a browser tab, and never reads what you type. Here are the answers to the questions people ask most." />
      <FaqSection />
      <FinalSection />
    </SitePage>
  );
}
