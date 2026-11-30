// Google Analytics 4 numbers for the admin dashboard (admins only, see lib/adminAuth.js).
import { getAnalytics } from '../../../../lib/ga';
import { readKey } from '../../../../lib/usage';
import { adminUid, bearer } from '../../../../lib/adminAuth';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req) {
  const h = { 'cache-control': 'no-store' };
  const token = bearer(req);
  if (!token) return Response.json({ error: 'Sign in as an admin.' }, { status: 401, headers: h });
  try {
    if (!(await adminUid(token))) return Response.json({ error: 'Admins only.' }, { status: 403, headers: h });
  } catch {
    return Response.json({ error: 'Couldn’t check your admin access. Try again.' }, { status: 502, headers: h });
  }
  const days = Number(new URL(req.url).searchParams.get('days')) || 28;
  try {
    return Response.json(await getAnalytics(days), { headers: h });
  } catch (e) {
    console.error('analytics failed:', e && e.message);
    return Response.json({ configured: true, error: (e && e.message) || 'Couldn’t read Google Analytics right now.', setup: e && e.setup, email: (readKey() || {}).client_email || '' }, { headers: h });
  }
}
