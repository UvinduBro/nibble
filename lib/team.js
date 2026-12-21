// Founder profiles: /team/<slug> pages (not in the nav or footer, but in the sitemap, llms.txt and the
// Organization JSON-LD), the cards on /about, and Admin → Grow → Founder profiles.
// Defaults live here; admins save changes to seo/team (written by the server with the service account,
// readable by anyone like seo/site), cached under TEAM_TAG.
import { firebaseConfig } from './social/config';

export const TEAM_TAG = 'team';
// when the default profiles below last changed (full date and time: Google rejects a bare date)
export const TEAM_UPDATED = '2026-12-16T16:46:03+05:30';
export const SOCIALS = [
  ['linkedin', 'LinkedIn'], ['x', 'X'], ['instagram', 'Instagram'], ['facebook', 'Facebook'],
  ['github', 'GitHub'], ['youtube', 'YouTube'], ['tiktok', 'TikTok'], ['website', 'Website'],
];
export const LIMITS = { name: 60, role: 60, title: 160, photo: 300, bio: 2400, skill: 40, skills: 12, aka: 40, akas: 6, location: 60, social: 300, tag: 20 };

export const DEFAULT_TEAM = [
  {
    slug: 'uvindu-rajapakshe',
    name: 'Uvindu Rajapakshe',
    tag: 'founder',
    role: 'Founder',
    title: 'Founder of Nibble. Senior creative designer, developer and founder of Devs.lk.',
    photo: '/team/uvindu.jpg',
    location: 'Colombo, Sri Lanka',
    aka: ['Uvi', 'UvinduBro'],
    bio: 'Uvindu Rajapakshe is a senior creative designer, digital content creator and developer from Colombo, Sri Lanka. He founded Nibble, the free desktop pet app for Windows and Mac, and designs and builds it: the pets, the website and the apps.\n\nHe is also the founder of Devs.lk, a community that brings Sri Lankan developers together to learn, connect and grow, and a tech enthusiast who shares new technology in ways that educate and inspire.',
    skills: ['Creative design', 'Product design', 'Web development', 'Digital content creation', 'Developer communities', 'Innovation'],
    social: { linkedin: 'https://www.linkedin.com/in/uvindubro/', x: 'https://x.com/UvinduBro', instagram: 'https://www.instagram.com/uvindubro/', facebook: 'https://www.facebook.com/uvindubropage', website: 'https://technews.lk/author/uvindubro/' },
  },
  {
    slug: 'wageesha-ruvangi',
    name: 'Wageesha Ruvangi',
    tag: 'co-founder',
    role: 'Co-founder',
    title: 'Co-founder of Nibble, the free desktop pet app for Windows and Mac.',
    photo: '/team/wageesha.jpg',
    location: 'Colombo, Sri Lanka',
    aka: ['Wagee'],
    bio: 'Wageesha Ruvangi is the co-founder of Nibble, the free desktop pet app for Windows and Mac, made in Colombo, Sri Lanka. She helped shape Nibble’s social side, where friends’ pets visit each other, and tests every release before it reaches people.',
    skills: ['Product ideas', 'Testing', 'Community'],
    social: {},
  },
];

const str = (v, n) => (typeof v === 'string' ? v.replace(/\s+$/g, '').slice(0, n) : '');
const line = (v, n) => str(v, n).replace(/\s+/g, ' ').trim();
const okUrl = (u) => /^https:\/\/[^\s"'<>]{3,}$/.test(u) || /^\/[A-Za-z0-9/_.-]+$/.test(u);
const list = (v, max, n) => (Array.isArray(v) ? v : String(v || '').split(',')).map((x) => line(String(x), n)).filter(Boolean).slice(0, max);

// one person, cleaned (also used by the admin route before saving)
export function cleanPerson(p, d) {
  const src = p || {};
  const social = {};
  for (const [k] of SOCIALS) { const u = line((src.social || {})[k], LIMITS.social); if (u && /^https:\/\//.test(u)) social[k] = u; }
  const photo = line(src.photo, LIMITS.photo);
  return {
    slug: d.slug,
    name: line(src.name, LIMITS.name) || d.name,
    tag: line(src.tag, LIMITS.tag) || d.tag,
    role: line(src.role, LIMITS.role) || d.role,
    title: line(src.title, LIMITS.title) || d.title,
    photo: photo && okUrl(photo) ? photo : d.photo,
    location: line(src.location, LIMITS.location) || d.location,
    aka: src.aka != null ? list(src.aka, LIMITS.akas, LIMITS.aka) : d.aka,
    bio: str(src.bio, LIMITS.bio).trim() || d.bio,
    skills: src.skills != null ? list(src.skills, LIMITS.skills, LIMITS.skill) : d.skills,
    social: src.social != null ? social : d.social,
  };
}
export const mergeTeam = (saved) => DEFAULT_TEAM.map((d) => cleanPerson(saved && saved[d.slug] ? saved[d.slug] : null, d));

const fsValue = (v) => {
  if (!v || typeof v !== 'object') return null;
  if ('stringValue' in v) return v.stringValue;
  if ('mapValue' in v) return Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, fsValue(x)]));
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(fsValue);
  if ('integerValue' in v) return Number(v.integerValue);
  if ('booleanValue' in v) return v.booleanValue;
  if ('timestampValue' in v) return v.timestampValue;
  return null;
};
export async function getTeam() {
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/(default)/documents/seo/team?key=${firebaseConfig.apiKey}`;
    const r = await fetch(url, { next: { revalidate: 600, tags: [TEAM_TAG] } });
    if (!r.ok) return mergeTeam(null);
    const j = await r.json();
    const all = fsValue({ mapValue: { fields: j.fields || {} } }) || {};
    const saved = all.updatedAt ? { updated: all.updatedAt } : {}; // set by Admin → Founder profiles
    return mergeTeam(all.people || null).map((p) => ({ ...p, ...saved }));
  } catch {
    return mergeTeam(null);
  }
}
export const personUrl = (site, p) => `${site}/team/${p.slug}`;
export const bioParas = (bio) => String(bio || '').split(/\n\s*\n/).map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
