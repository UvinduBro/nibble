import { buildCmd } from '../../lib/installer';
import { offDomain } from '../../lib/offDomain';

export function GET(req) {
  const away = offDomain(req);
  if (away) return away;
  const origin = new URL(req.url).origin;
  return new Response(buildCmd(origin), {
    headers: {
      'content-type': 'application/octet-stream',
      'content-disposition': 'attachment; filename="Install Nibble.cmd"',
      'cache-control': 'no-store',
    },
  });
}
