// Admin → Founder profiles: read and save the /team/<slug> profiles (lib/team.js). The server writes
// seo/team with the service account (no client rule needed), then refreshes the pages that show them.
import { revalidateTag, revalidatePath } from 'next/cache';
import { adminUid, bearer } from '../../../../lib/adminAuth';
import { fsGet, fsSet, serviceKey } from '../../../../lib/gcp';
import { DEFAULT_TEAM, cleanPerson, mergeTeam, TEAM_TAG } from '../../../../lib/team';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
const h = { 'cache-control': 'no-store' };
const bad = (error, status = 400) => Response.json({ error }, { status, headers: h });

async function gate(req) {
  const token = bearer(req);
  if (!token) return { no: bad('Sign in as an admin.', 401) };
  let uid = '';
  try { uid = await adminUid(token); } catch { return { no: bad('Couldn’t check your admin access. Try again.', 502) }; }
  if (!uid) return { no: bad('Admins only.', 403) };
  if (!serviceKey()) return { no: bad('The server has no service account key yet.', 503) };
  return { uid };
}

export async function GET(req) {
  const g = await gate(req); if (g.no) return g.no;
  const saved = await fsGet('seo/team').catch(() => null);
  return Response.json({ people: mergeTeam(saved && saved.people), defaults: DEFAULT_TEAM, updatedAt: (saved && saved.updatedAt) || 0, by: (saved && saved.by) || '' }, { headers: h });
}

export async function POST(req) {
  const g = await gate(req); if (g.no) return g.no;
  const body = await req.json().catch(() => ({}));
  const people = {};
  for (const d of DEFAULT_TEAM) {
    const p = body.people && body.people[d.slug];
    if (body.reset === d.slug) continue; // back to the defaults in lib/team.js
    if (p) people[d.slug] = cleanPerson(p, d);
  }
  const me = await fsGet('users/' + g.uid).catch(() => null);
  try {
    await fsSet('seo/team', { people, updatedAt: new Date(), by: (me && me.username) || '' });
  } catch (e) {
    console.error('founders save:', e && e.message);
    return bad('Couldn’t save (does the service account have the Cloud Datastore User role?)', 502);
  }
  try { revalidateTag(TEAM_TAG, 'max'); } catch { try { revalidateTag(TEAM_TAG); } catch {} }
  for (const path of ['/about', '/llms.txt', '/llms-full.txt', ...DEFAULT_TEAM.map((d) => '/team/' + d.slug)]) { try { revalidatePath(path); } catch {} }
  return Response.json({ ok: true, people: mergeTeam(people) }, { headers: h });
}
