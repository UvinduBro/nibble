// "From Colombo to everywhere" on the home page: the countries Nibble is used in.
// Built from ipSeen (the country of each signed-in person's latest connection, from Vercel's IP location)
// plus the country people picked when signing up. Only country codes leave the server: no counts, no
// people. Recomputed at most every 12 hours and kept in stats/where (server only, no Firestore rule), so
// the home page costs one read per refresh instead of one per member.
import { fsGet, fsSet, fsQuery, serviceKey } from './gcp';
import { SEEN_COL } from './seen';
import { PTS } from './worldMap';

const DOC = 'stats/where';
const EVERY = 12 * 3600_000;
const HOME = 'LK';
let mem = { at: 0, data: null };

const clean = (list) => [...new Set(list.map((c) => String(c || '').toUpperCase()).filter((c) => /^[A-Z]{2}$/.test(c) && PTS[c] && c !== 'XX'))];

async function rebuild() {
  const [seen, signup] = await Promise.all([fsQuery(SEEN_COL, {}).catch(() => []), fsQuery('signup', {}).catch(() => [])]);
  const countries = clean([HOME, ...seen.map((d) => d.data.country), ...signup.map((d) => d.data.country)]);
  const data = { countries, at: Date.now() };
  await fsSet(DOC, { countries, at: new Date(data.at) }).catch(() => {});
  return data;
}

// → { countries: ['LK', 'US', …] (Sri Lanka first, then A–Z by name), at }
export async function whereWeAre() {
  if (mem.data && Date.now() - mem.at < 3600_000) return mem.data;
  let data = null;
  try {
    if (!serviceKey()) throw new Error('no key');
    const saved = await fsGet(DOC).catch(() => null);
    data = saved && Array.isArray(saved.countries) && Date.now() - (saved.at || 0) < EVERY
      ? { countries: clean(saved.countries), at: saved.at } : await rebuild();
  } catch {
    data = { countries: [HOME], at: Date.now() };
  }
  const dn = (() => { try { return new Intl.DisplayNames(['en'], { type: 'region' }); } catch { return null; } })();
  const name = (c) => (dn && dn.of(c)) || c;
  data = { ...data, countries: [HOME, ...data.countries.filter((c) => c !== HOME).sort((a, b) => name(a).localeCompare(name(b)))] };
  mem = { at: Date.now(), data };
  return data;
}
