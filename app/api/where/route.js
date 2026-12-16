// Public: the countries Nibble is used in, for the home page map (lib/where.js). Only country codes.
// Cached at Vercel's edge for an hour so the home page stays static and Firestore isn't hit per visit.
import { whereWeAre } from '../../../lib/where';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  const { countries } = await whereWeAre();
  return Response.json({ countries }, { headers: { 'cache-control': 'public, max-age=600, s-maxage=3600, stale-while-revalidate=86400' } });
}
