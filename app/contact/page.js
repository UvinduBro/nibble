import { SitePage, PageHero, ContactSection, FeedbackSection } from '../../components/landing/HomeParts';
import { pageMetadata } from '../../lib/seo';
import { crumbsLd, contactLd, SITE } from '../../lib/facts';
import '../landing.css';

export function generateMetadata() {
  return pageMetadata('contact', '/contact');
}

export default function Contact() {
  return (
    <SitePage ld={[crumbsLd([['Contact', SITE + '/contact']]), contactLd()]}>
      <PageHero crumb="Contact" title="Contact the Nibble team"
        intro="Email hello@meetnibble.com or use the form below. We're a small team in Colombo, Sri Lanka, and we read every message: questions, press, partnerships, bug reports and feature ideas." />
      <ContactSection />
      <FeedbackSection />
    </SitePage>
  );
}
