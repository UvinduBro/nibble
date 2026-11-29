import { INSTALL_HOST } from './facts';

// meetnibble.com must not serve installers or install scripts (Facebook/Instagram block domains that
// do). On that domain, send these requests to the app host, which builds the same script for itself.
// Read the Host header (Vercel sets x-forwarded-host); req.url can carry the internal host.
export function offDomain(req) {
  const host = (req.headers.get('x-forwarded-host') || req.headers.get('host') || '').split(',')[0].trim().replace(/:\d+$/, '');
  if (!/(^|\.)meetnibble\.com$/i.test(host)) return null;
  const url = new URL(req.url);
  return Response.redirect(INSTALL_HOST + url.pathname + url.search, 302);
}
