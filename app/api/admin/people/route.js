// Admin → Users: things a browser can't read for other people.
//   GET                → { seen: { uid: { ip, city, region, country, at, client } }, emails: { uid: { e, v, p } } }
//                        for the users table (emails from Firebase Auth; emailsErr when the role is missing)
//   GET ?uid=<uid>     → { friends: [{ uid, username, since }], seen: <ipSeen doc or null> } for the drawer
//   POST { action: 'forget', uid } → deletes ipSeen/{uid} (used when an admin removes a profile)
//   POST { action: 'digest' } → emails the founders (Cc hello@) the 3 newest members
//   GET ?removed=1     → profiles removed in the last 30 days (lib/removedUsers.js)
//   POST { action: 'remove', uid } → keep a 30-day copy, then remove the profile
//   POST { action: 'restore', uid } → put a removed profile back
//   POST { action: 'recover', username, uid? } → rebuild a profile removed before copies were kept
// Friends lists are owner-only in the Firestore rules and ipSeen has no rule at all, so this route reads
// them with the service account after checking the caller is an admin.
import { adminUid, bearer } from '../../../../lib/adminAuth';
import { fsGet, fsDelete, fsQuery, serviceKey } from '../../../../lib/gcp';
import { SEEN_COL } from '../../../../lib/seen';
import { sendRecentDigest } from '../../../../lib/teamAlerts';
import { authEmails } from '../../../../lib/authEmails';
import { removeProfile, restoreProfile, recoverByName, listRemoved } from '../../../../lib/removedUsers';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 30;
const h = { 'cache-control': 'no-store' };
const bad = (error, status = 400) => Response.json({ error }, { status, headers: h });
const UID_RE = /^[A-Za-z0-9]{10,40}$/;
const FS_ERR = 'Couldn’t reach Firestore (does the service account have the Cloud Datastore User role?)';

let all = { at: 0, data: null }; // the whole ipSeen list, cached 2 min per server (one read per person)

async function gate(req) {
  const token = bearer(req);
  if (!token) return { no: bad('Sign in as an admin.', 401) };
  let uid = '';
  try { uid = await adminUid(token); } catch { return { no: bad('Couldn’t check your admin access. Try again.', 502) }; }
  if (!uid) return { no: bad('Admins only.', 403) };
  if (!serviceKey()) return { no: bad('The server has no service account key yet.', 503) };
  return { uid };
}

const ms = (v) => (typeof v === 'number' ? v : v instanceof Date ? v.getTime() : Date.parse(v) || 0);

export async function GET(req) {
  const g = await gate(req); if (g.no) return g.no;
  const uid = new URL(req.url).searchParams.get('uid') || '';
  try {
    if (new URL(req.url).searchParams.get('removed') === '1') return Response.json({ removed: await listRemoved() }, { headers: h });
    if (uid) {
      if (!UID_RE.test(uid)) return bad('Unknown user.');
      const [friends, seen] = await Promise.all([
        fsQuery(`users/${uid}/friends`, {}),
        fsGet(`${SEEN_COL}/${uid}`).catch(() => null),
      ]);
      return Response.json({
        friends: friends.map((f) => ({ uid: f.id, username: f.data.username || '', since: ms(f.data.since) })),
        seen,
      }, { headers: h });
    }
    const fresh = new URL(req.url).searchParams.get('fresh') === '1';
    if (fresh || !all.data || Date.now() - all.at > 120_000) {
      const docs = await fsQuery(SEEN_COL, {});
      const seen = {};
      for (const d of docs) seen[d.id] = { ip: d.data.ip || '', city: d.data.city || '', region: d.data.region || '', country: d.data.country || '', at: d.data.at || 0, client: d.data.client || '', n: Array.isArray(d.data.ips) ? d.data.ips.length : 0 };
      all = { at: Date.now(), data: seen };
    }
    // emails come from Firebase Auth; a missing role shouldn't hide the locations, so it's a soft error
    let emails = null, emailsErr = '';
    try { emails = await authEmails(fresh); }
    catch (e) {
      console.error('people emails:', e && e.message);
      const msg = (e && e.message) || 'error';
      const off = msg.match(/has not been used in project (\d+)/);
      emailsErr = off
        ? `turn on the “Identity Toolkit API” for the service account’s project (${off[1]}): console.cloud.google.com/apis/library/identitytoolkit.googleapis.com?project=${off[1]} → Enable, wait a few minutes, then try again. Or, in the nibblex project’s IAM, give the service account the “Service Usage Consumer” role.`
        : e && (e.status === 403 || e.status === 401)
          ? 'the service account can’t read Firebase sign-ins yet. In Google Cloud → IAM, give it the “Firebase Authentication Viewer” role. (Google said: ' + msg.slice(0, 160) + ')'
          : 'couldn’t reach Firebase Auth (' + msg.slice(0, 160) + ').';
    }
    return Response.json({ seen: all.data, at: all.at, emails, emailsErr }, { headers: h });
  } catch (e) {
    console.error('people:', e && e.message);
    return bad(FS_ERR, 502);
  }
}

export async function POST(req) {
  const g = await gate(req); if (g.no) return g.no;
  const body = await req.json().catch(() => ({}));
  if (body.action === 'digest') {
    try {
      const me = await fsGet('users/' + g.uid).catch(() => null);
      const r = await sendRecentDigest({ count: 3, by: (me && me.username) || '' });
      return r.sent ? Response.json({ ok: true, count: r.count, names: r.names }, { headers: h }) : bad(r.reason, 502);
    } catch (e) {
      console.error('people digest:', e && e.message);
      return bad(FS_ERR, 502);
    }
  }
  if (body.action === 'remove' || body.action === 'restore' || body.action === 'recover') {
    const target = String(body.uid || '');
    if (body.action !== 'recover' && !UID_RE.test(target)) return bad('Unknown user.');
    if (body.action === 'remove' && target === g.uid) return bad('You can’t remove your own account.');
    try {
      const me = await fsGet('users/' + g.uid).catch(() => null);
      const r = body.action === 'remove' ? await removeProfile(target, (me && me.username) || g.uid)
        : body.action === 'restore' ? await restoreProfile(target)
        : await recoverByName({ username: body.username, uid: target, adminUid: g.uid });
      if (body.action === 'remove') all = { at: 0, data: null };
      return Response.json({ ok: true, ...r }, { headers: h });
    } catch (e) {
      console.error('people ' + body.action + ':', e && e.message);
      return e && e.status ? bad(e.message, e.status) : bad(FS_ERR, 502);
    }
  }
  const uid = String(body.uid || '');
  if (body.action !== 'forget' || !UID_RE.test(uid)) return bad('Unknown action.');
  try {
    await fsDelete(`${SEEN_COL}/${uid}`);
    if (all.data) delete all.data[uid];
    return Response.json({ ok: true }, { headers: h });
  } catch (e) {
    console.error('people forget:', e && e.message);
    return bad(FS_ERR, 502);
  }
}
