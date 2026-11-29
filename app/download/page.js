import { SitePage, PageHero, DownloadSection, StepsSection } from '../../components/landing/HomeParts';
import { pageMetadata } from '../../lib/seo';
import { crumbsLd, howToLd, SITE } from '../../lib/facts';
import '../landing.css';

export function generateMetadata() {
  return pageMetadata('download', '/download');
}

export default function DownloadPage() {
  return (
    <SitePage ld={[crumbsLd([['Download', SITE + '/download']]), howToLd()]}>
      <PageHero crumb="Download" title="Download Nibble, the free desktop pet for Windows and Mac"
        intro="Get Nibble from the Microsoft Store on Windows 10 and 11, or download it directly for Windows and for macOS 12 or newer (Apple silicon and Intel). It's free, has no ads, and your pet lands on your desktop about a minute after you install it." />
      <DownloadSection />
      <StepsSection />
    </SitePage>
  );
}
