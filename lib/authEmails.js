// Admin → Users: the sign-in email of every account. Emails live in Firebase Auth, not Firestore, so the
// server lists Auth accounts with the service account (Identity Toolkit accounts:batchGet, 1000 per page).
// The service account needs the "Firebase Authentication Viewer" role (or Firebase Admin) for this.
// Only uid → { e: email, v: verified, p: sign-in method } goes back to the (admin-only) browser.
import { googleToken } from './gcp';
import { firebaseConfig } from './social/config';

const SCOPE = 'https://www.googleapis.com/auth/cloud-platform';
const PROVIDER = { 'google.com': 'google', 'apple.com': 'apple', password: 'email', phone: 'phone' };
let cache = { at: 0, data: null };

export async function authEmails(fresh) {
  if (!fresh && cache.data && Date.now() - cache.at < 300_000) return cache.data;
  const token = await googleToken(SCOPE);
  // By default Google bills the call to the service account's own project (which may not be nibblex and
  // may have the Identity Toolkit API off). x-goog-user-project bills nibblex instead, where Firebase Auth
  // already has it on; that needs serviceusage.services.use there (Editor / Service Usage Consumer).
  // Try nibblex first, then the plain way.
  let userProject = firebaseConfig.projectId;
  const out = {};
  let page = '';
  for (let i = 0; i < 50; i++) { // up to 50,000 accounts
    const url = `https://identitytoolkit.googleapis.com/v1/projects/${firebaseConfig.projectId}/accounts:batchGet?maxResults=1000` + (page ? '&nextPageToken=' + encodeURIComponent(page) : '');
    const headers = { authorization: 'Bearer ' + token };
    if (userProject) headers['x-goog-user-project'] = userProject;
    const r = await fetch(url, { headers, cache: 'no-store' });
    const j = await r.json().catch(() => ({}));
    if (!r.ok && userProject && !page && (r.status === 403 || r.status === 400)) { userProject = ''; i--; continue; }
    if (!r.ok) {
      const err = new Error((j.error && j.error.message) || 'HTTP ' + r.status);
      err.status = r.status;
      throw err;
    }
    for (const u of j.users || []) {
      const provs = (u.providerUserInfo || []).map((p) => PROVIDER[p.providerId] || p.providerId);
      const email = u.email || ((u.providerUserInfo || []).find((p) => p.email) || {}).email || '';
      out[u.localId] = { e: email, v: !!u.emailVerified, p: provs.join(' ') || (email ? 'email' : '') };
    }
    page = j.nextPageToken || '';
    if (!page) break;
  }
  cache = { at: Date.now(), data: out };
  return out;
}
