// The signed-in app reports in once in a while so admins can see each person's IP address and rough
// location (Admin → Users). The Firebase token proves who it is; the address and location come from the
// request itself (Vercel headers), never from the browser. Stored server-only in ipSeen/{uid} (lib/seen.js).
import { accountOf } from '../../../lib/billing';
import { bearer } from '../../../lib/adminAuth';
import { serviceKey } from '../../../lib/gcp';
import { recordSeen } from '../../../lib/seen';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 15;

export async function POST(req) {
  const h = { 'cache-control': 'no-store' };
  if (!serviceKey()) return Response.json({ ok: true, skipped: 'no key' }, { headers: h });
  const acct = await accountOf(bearer(req)).catch(() => null);
  if (!acct) return Response.json({ error: 'Sign in first.' }, { status: 401, headers: h });
  const body = await req.json().catch(() => ({}));
  const client = ['web', 'desktop', 'mobile'].includes(body.client) ? body.client : '';
  const ver = String(body.ver || '').replace(/[^0-9A-Za-z.+-]/g, '').slice(0, 12);
  try {
    const r = await recordSeen(acct.uid, req, { client, ver });
    return Response.json({ ok: true, r }, { headers: h });
  } catch (e) {
    console.error('seen:', e && e.message);
    return Response.json({ ok: false }, { status: 502, headers: h });
  }
}
