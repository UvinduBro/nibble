// One source of truth about Nibble for search engines and AI assistants: llms.txt, llms-full.txt,
// the JSON-LD on each page and the /desktop-pet page all read from here, so they never disagree.
import release from '../public/version.json';
import { POSTS } from './blog';

export const SITE = 'https://meetnibble.com';
export const NAME = 'Nibble';
export const ALT_NAMES = ['Meet Nibble', 'Nibble desktop pet', 'Nibble desktop pet app', 'Nibble app', 'Nibble Social', 'meetnibble'];
export const ONE_LINER = 'Nibble is a free desktop pet app for Windows and Mac: a small animated pet that walks along the top of your windows, naps when you’re away, reacts to the apps you use, and visits your friends’ screens.';
export const PLATFORMS = 'Windows 10, Windows 11, macOS 12 or newer (Apple silicon and Intel), and a web app in any browser';
export const EMAIL = 'hello@meetnibble.com';
// Nibble on the Microsoft Store (approved 24 Nov 2026; listed as "Meet Nibble" by Webackzer)
export const MS_STORE = 'https://apps.microsoft.com/detail/9p4vwlmhtcvp';
// Direct installers live on GitHub Releases, not on meetnibble.com: Facebook/Instagram block new
// domains that serve .exe files themselves (looks like malware to their scanner).
export const DL_WIN = 'https://github.com/UvinduBro/nibble/releases/download/win-setup/Get-Nibble.exe';
// Script installers (install.ps1 / .cmd / .sh) are only served from the app's own host, never from
// meetnibble.com (see app/install.*). Installs and updates already use this host (Setup.cs, main.js SITE).
export const INSTALL_HOST = 'https://nibblex.vercel.app';
export const DL_MAC = 'https://github.com/UvinduBro/nibble/releases/latest/download/Nibble.dmg';
export const PRODUCT_HUNT = 'https://www.producthunt.com/products/nibble-4';
export const SOCIAL = ['https://www.instagram.com/meet.nibble', 'https://x.com/meetnibble'];
// every place Nibble officially lives, so search engines and AI assistants tie them to one entity
export const SAME_AS = [...SOCIAL, MS_STORE, PRODUCT_HUNT, 'https://github.com/UvinduBro/nibble'];
export const FOUNDERS = [
  { name: 'Uvindu Rajapakshe', role: 'Creator: concept, design and code' },
  { name: 'Wageesha Ruvangi', role: 'Co-creator' },
];
// who sells Nibble Premium (the seller of record on Stripe; must match the Stripe account exactly)
export const SELLER = {
  name: 'Entryly Solutions LLC',
  street: '215 W Pershing Rd, Ste 403-645',
  city: 'Kansas City, MO 64108',
  country: 'USA',
  address: '215 W Pershing Rd, Ste 403-645, Kansas City, MO 64108, USA',
  email: EMAIL,
};
// full refund within this many days of any Premium payment (see /refunds)
export const REFUND_DAYS = 14;
export const VERSION = release.version;
export const RELEASED = release.date;

export const FEATURES = [
  ['Walks on your windows', 'The pet walks along the top edges of open windows, hops between them and lands on the taskbar or Dock.'],
  ['Reacts to what you do', 'It notices the app you’re using (code editors, design tools, music, games) and reacts, and it naps when you step away.'],
  ['Friends’ pets visit you', 'Add friends by username: their pets visit your desktop while you’re both online, deliver messages, pokes and hugs.'],
  ['Groups and the Tea Room', 'Make groups of friends with a group chat that clears after 24 hours, bring the whole pack’s pets to your desktop, and share gossip in the Tea Room, as yourself or anonymously.'],
  ['Listen to music together', 'Listen Together rooms play the same YouTube or Spotify track for everyone in sync.'],
  ['Mini games and points', 'Single-player games like Pool and Ludo earn points to spend on outfits, colours and accessories.'],
  ['Many pets and looks', 'Animals and characters, outfits, colours and skills. Your pet’s look follows you to every computer.'],
  ['Reminders and breaks', 'Deadline reminders, shared reminders with friends, and gentle break reminders.'],
  ['Private by default', 'The names of the apps you use never leave your computer. Friends only see your username, your pet and what you send.'],
];

export const STEPS = [
  ['Download', 'Get Get-Nibble.exe for Windows or Nibble.dmg for Mac from meetnibble.com/download.'],
  ['Install', 'Run the installer (Windows) or drag Nibble to Applications (Mac). If Windows SmartScreen or macOS blocks it, follow meetnibble.com/install-help.'],
  ['Meet your pet', 'A pet lands on your desktop about a minute later. Open the Nibble Hub from the tray or menu bar to sign in and add friends.'],
];

export const QA = [
  ['What is Nibble?', ONE_LINER],
  ['What is a desktop pet?', 'A desktop pet is a small animated character that lives on your computer screen on top of your other windows. It walks around, reacts to you and keeps you company while you work. Nibble is a modern desktop pet app for Windows and Mac with social features.'],
  ['Is Nibble free?', 'Yes. Nibble is free to download and use, with no ads. Every pet, game and social feature is free. There’s an optional Nibble Premium subscription with a few extras (see meetnibble.com/pricing). Points are earned by playing and can’t be bought.'],
  ['What is Nibble Premium?', `An optional subscription with a few extras, like a Premium badge, a bigger daily bonus and bigger music rooms. It renews automatically until you cancel, you can cancel any time in the app, and you get a full refund within ${REFUND_DAYS} days of any payment. Prices are at meetnibble.com/pricing.`],
  ['Which computers does Nibble run on?', `Nibble runs on ${PLATFORMS}.`],
  ['Is Nibble safe to install?', 'Yes. The installer downloads the Electron runtime from GitHub and checks its SHA-256 before installing. Because Nibble is new and not code-signed yet, Windows SmartScreen may show “unknown publisher”: click More info, then Run anyway. Step-by-step help is at meetnibble.com/install-help.'],
  ['Will Nibble slow my computer down?', 'No. The pets sleep when you’re away and step aside in full-screen apps and games. Nibble uses about as much as a browser tab.'],
  ['Can my friends see my pet?', 'Yes. Sign in, add friends by username, and once they accept, your pet visits their desktop whenever you’re both online.'],
  ['Who makes Nibble?', `Nibble is made by ${FOUNDERS.map((f) => f.name).join(' and ')} in Colombo, Sri Lanka.`],
  ['How do I contact the Nibble team?', `Use the contact form at meetnibble.com/contact or email ${EMAIL}.`],
];

export const LINKS = [
  ['Home', SITE + '/'],
  ['Download (Windows and Mac)', SITE + '/download'],
  ['Nibble on the Microsoft Store', MS_STORE],
  ['Desktop pet app: what Nibble is and does', SITE + '/desktop-pet'],
  ['Features', SITE + '/features'],
  ['Pets and characters', SITE + '/pets'],
  ['FAQ', SITE + '/faq'],
  ['Contact', SITE + '/contact'],
  ['Nibble on Product Hunt', PRODUCT_HUNT],
  ['Web app (Nibble Hub in the browser)', SITE + '/app'],
  ['Install help (SmartScreen, Defender, macOS Gatekeeper)', SITE + '/install-help'],
  ['About the team', SITE + '/about'],
  ['Release notes (JSON)', SITE + '/version.json'],
  ['Pricing (free, and the optional Premium subscription)', SITE + '/pricing'],
  ['Refunds and cancellations', SITE + '/refunds'],
  ['Privacy policy', SITE + '/privacy'],
  ['Terms of use', SITE + '/terms'],
  ['Blog: guides to every Nibble feature', SITE + '/blog'],
  ...POSTS.map((p) => [`Blog: ${p.title}`, `${SITE}/blog/${p.slug}`]),
];

// ---------- JSON-LD ----------
export const orgLd = () => ({
  '@context': 'https://schema.org', '@type': 'Organization', '@id': SITE + '/#org',
  name: NAME, alternateName: ALT_NAMES, url: SITE, logo: SITE + '/icons/app-512.png', email: EMAIL, sameAs: SAME_AS,
  description: ONE_LINER, slogan: 'A free desktop pet for Windows and Mac that hangs out with your friends’ pets.',
  contactPoint: { '@type': 'ContactPoint', contactType: 'customer support', email: EMAIL, availableLanguage: ['English'], url: SITE + '/contact' },
  founder: FOUNDERS.map((f) => ({ '@type': 'Person', name: f.name, jobTitle: f.role })),
  foundingLocation: { '@type': 'Place', name: 'Colombo, Sri Lanka' },
  parentOrganization: { '@type': 'Organization', name: SELLER.name, address: { '@type': 'PostalAddress', streetAddress: SELLER.street, addressLocality: 'Kansas City', addressRegion: 'MO', postalCode: '64108', addressCountry: 'US' } },
});
// ratings go in only with enough real, approved reviews (search engines check they're on the page)
// `premium` = buyable Premium packages; only passed in when Premium is really on sale
export const appLd = (reviews = [], premium = []) => ({
  '@context': 'https://schema.org', '@type': 'SoftwareApplication', '@id': SITE + '/#app',
  name: NAME, alternateName: ALT_NAMES, description: ONE_LINER, url: SITE,
  applicationCategory: 'EntertainmentApplication', applicationSubCategory: 'Desktop pet',
  operatingSystem: 'Windows 10, Windows 11, macOS 12 or later', softwareVersion: VERSION, ...(RELEASED ? { dateModified: RELEASED } : {}),
  downloadUrl: [MS_STORE, SITE + '/download'], installUrl: SITE + '/download', sameAs: [MS_STORE, PRODUCT_HUNT], image: SITE + '/og/home.jpg', screenshot: SITE + '/og/home.jpg',
  offers: [
    { '@type': 'Offer', name: 'Nibble (free)', price: '0', priceCurrency: 'USD', availability: 'https://schema.org/InStock' },
    ...premium.map((k) => ({ '@type': 'Offer', name: `Nibble Premium (${k.name})`, price: (k.amount / 100).toFixed(2), priceCurrency: String(k.currency || 'usd').toUpperCase(), availability: 'https://schema.org/InStock', url: SITE + '/pricing', seller: { '@id': SITE + '/#org' } })),
  ],
  featureList: FEATURES.map(([t]) => t), keywords: 'desktop pet, desktop pet app, virtual pet for Windows, desktop pet for Mac, desktop companion, Nibble',
  publisher: { '@id': SITE + '/#org' }, author: { '@id': SITE + '/#org' },
  ...(reviews.length >= 3 ? {
    aggregateRating: { '@type': 'AggregateRating', ratingValue: (reviews.reduce((t, r) => t + r.rating, 0) / reviews.length).toFixed(1), ratingCount: reviews.length, bestRating: 5, worstRating: 1 },
    review: reviews.slice(0, 5).map((r) => ({ '@type': 'Review', author: { '@type': 'Person', name: '@' + r.username }, reviewRating: { '@type': 'Rating', ratingValue: r.rating, bestRating: 5 }, reviewBody: r.text, ...(r.at ? { datePublished: new Date(r.at).toISOString().slice(0, 10) } : {}) })),
  } : {}),
});
export const siteLd = () => ({ '@context': 'https://schema.org', '@type': 'WebSite', '@id': SITE + '/#site', name: NAME, alternateName: ALT_NAMES, url: SITE, publisher: { '@id': SITE + '/#org' }, inLanguage: 'en' });
export const faqLd = (qa = QA) => ({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: qa.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) });
export const howToLd = () => ({
  '@context': 'https://schema.org', '@type': 'HowTo', name: 'How to install Nibble, the desktop pet app',
  totalTime: 'PT2M', tool: [{ '@type': 'HowToTool', name: 'A Windows 10/11 PC or a Mac with macOS 12+' }],
  step: STEPS.map(([n, t], i) => ({ '@type': 'HowToStep', position: i + 1, name: n, text: t })),
});
export const crumbsLd = (items) => ({
  '@context': 'https://schema.org', '@type': 'BreadcrumbList',
  itemListElement: [['Nibble', SITE + '/'], ...items].map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })),
});
export const contactLd = () => ({
  '@context': 'https://schema.org', '@type': 'ContactPage', '@id': SITE + '/contact#page', url: SITE + '/contact', name: 'Contact the Nibble team',
  about: { '@id': SITE + '/#org' }, mainEntity: { '@id': SITE + '/#org' },
});
// a HowTo for any list of [name, text] steps
export const stepsLd = (name, steps, extra = {}) => ({
  '@context': 'https://schema.org', '@type': 'HowTo', name, ...extra,
  step: steps.map(([n, t], i) => ({ '@type': 'HowToStep', position: i + 1, name: n, text: t })),
});
// safe <script type="application/ld+json"> content
export const ldJson = (x) => JSON.stringify(x).replace(/</g, '\\u003c');
