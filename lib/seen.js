// Admin → Users: where each signed-in person connects from (IP address + Vercel's IP location).
// Browsers can't see their own public IP, so the app pings /api/seen and the server reads it from the
// request. Stored in ipSeen/{uid}, which has no Firestore rule: only the server (service account) can
// read or write it, and admins see it through /api/admin/people. Never sent to friends or to Stripe.
import { fsGet, fsSet } from './gcp';

export const SEEN_COL = 'ipSeen';
const KEEP = 10; // distinct addresses kept per person, newest first
const SKIP_MS = 60 * 60_000; // same person + same address within an hour → no write (saves Firestore writes)
const recent = new Map(); // uid → { ip, at } on this server instance

const decode = (s) => { try { return decodeURIComponent(s || ''); } catch { return ''; } };
const clip = (s, n) => String(s || '').trim().slice(0, n);

// Vercel sets x-real-ip / x-forwarded-for to the visitor's address (it overwrites what the client sends)
export function ipOf(req) {
  const real = clip(req.headers.get('x-real-ip'), 64);
  const fwd = clip((req.headers.get('x-forwarded-for') || '').split(',')[0], 64);
  const ip = real || fwd;
  return /^[0-9a-fA-F:.]{3,64}$/.test(ip) ? ip : '';
}

export function geoOf(req) {
  const num = (h, lo, hi) => { const n = Number(req.headers.get(h)); return Number.isFinite(n) && n >= lo && n <= hi && req.headers.get(h) ? Math.round(n * 1000) / 1000 : null; };
  return {
    country: clip(req.headers.get('x-vercel-ip-country'), 2).toUpperCase(),
    region: clip(decode(req.headers.get('x-vercel-ip-country-region')), 40),
    city: clip(decode(req.headers.get('x-vercel-ip-city')), 60),
    tz: clip(req.headers.get('x-vercel-ip-timezone'), 40),
    lat: num('x-vercel-ip-latitude', -90, 90),
    lon: num('x-vercel-ip-longitude', -180, 180),
  };
}

// → 'saved' | 'skipped' | 'no-ip'
export async function recordSeen(uid, req, { client = '', ver = '' } = {}) {
  const ip = ipOf(req);
  if (!ip) return 'no-ip';
  const now = Date.now();
  const hit = recent.get(uid);
  if (hit && hit.ip === ip && now - hit.at < SKIP_MS) return 'skipped';
  const geo = geoOf(req);
  const prev = (await fsGet(`${SEEN_COL}/${uid}`).catch(() => null)) || {};
  const old = Array.isArray(prev.ips) ? prev.ips.filter((x) => x && x.ip) : [];
  const same = old.find((x) => x.ip === ip);
  const entry = { ip, country: geo.country, region: geo.region, city: geo.city, client, first: (same && same.first) || now, last: now, n: ((same && same.n) || 0) + 1 };
  const ips = [entry, ...old.filter((x) => x.ip !== ip)].slice(0, KEEP);
  await fsSet(`${SEEN_COL}/${uid}`, {
    ip, ...geo, client, ver, at: now, first: prev.first || now, ips,
  });
  recent.set(uid, { ip, at: now });
  if (recent.size > 2000) recent.delete(recent.keys().next().value);
  return 'saved';
}
