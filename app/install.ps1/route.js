import { buildPs1 } from '../../lib/installer';
import { offDomain } from '../../lib/offDomain';

export function GET(req) {
  const away = offDomain(req);
  if (away) return away;
  const origin = new URL(req.url).origin;
  return new Response(buildPs1(origin), {
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  });
}
