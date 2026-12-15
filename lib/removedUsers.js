// Admin → Users → Remove keeps a copy for 30 days so a mistake can be undone (Admin → Users → Removed).
// removedUsers/{uid} (server only, no Firestore rule = no browser access) holds exact copies of the
// profile, private notes (about, deadlines) and ipSeen, as Firestore's typed JSON in strings.
// Friends, points, Premium, groups and Tea Room posts are never touched by Remove (they're keyed by the
// uid), so putting these docs back brings the whole account back.
import { fsGet, fsGetRaw, fsSetRaw, fsSet, fsDelete, fsQuery } from './gcp';
import { SEEN_COL } from './seen';

export const KEEP_DAYS = 30;
const COL = 'removedUsers';
const NAME_RE = /^[a-z0-9_]{3,20}$/;
const DOCS = (uid) => ({ user: `users/${uid}`, about: `users/${uid}/private/about`, deadlines: `users/${uid}/private/deadlines`, seen: `${SEEN_COL}/${uid}` });
const fail = (msg, status = 400) => Object.assign(new Error(msg), { status });

export async function removeProfile(uid, by) {
  const paths = DOCS(uid);
  const copies = {};
  for (const [k, path] of Object.entries(paths)) copies[k] = await fsGetRaw(path).catch(() => null);
  const user = copies.user;
  if (!user) throw fail('That profile is already gone.', 404);
  const username = (user.username && user.username.stringValue) || '';
  const at = Date.now();
  // the copy first: if it can't be saved, nothing is deleted
  await fsSet(`${COL}/${uid}`, {
    uid, username, by: String(by || ''), at: new Date(at), until: new Date(at + KEEP_DAYS * 86400_000),
    docs: Object.fromEntries(Object.entries(copies).filter(([, v]) => v).map(([k, v]) => [k, JSON.stringify(v)])),
  });
  for (const path of Object.values(paths)) await fsDelete(path).catch(() => {});
  await fsDelete(`presence/${uid}`).catch(() => {});
  if (username) {
    const owner = await fsGet(`usernames/${username}`).catch(() => null);
    if (!owner || owner.uid === uid) await fsDelete(`usernames/${username}`).catch(() => {});
  }
  return { username };
}

export async function listRemoved() {
  const docs = await fsQuery(COL, { order: ['at', 'desc'], limit: 50 });
  const now = Date.now();
  const out = [];
  for (const d of docs) {
    if (d.data.until && d.data.until < now) { fsDelete(`${COL}/${d.id}`).catch(() => {}); continue; } // past 30 days
    out.push({ uid: d.id, username: d.data.username || '', by: d.data.by || '', at: d.data.at || 0, until: d.data.until || 0 });
  }
  return out;
}

// is @name free for this uid? → '' when fine, else who has it
async function nameFree(name, uid) {
  const owner = await fsGet(`usernames/${name}`).catch(() => null);
  return !owner || owner.uid === uid ? '' : owner.uid;
}

export async function restoreProfile(uid) {
  const snap = await fsGet(`${COL}/${uid}`);
  if (!snap || !snap.docs || !snap.docs.user) throw fail('There’s no saved copy of that profile.', 404);
  const now = await fsGet(`users/${uid}`).catch(() => null);
  if (now && now.username) throw fail(`They already made a new profile as @${now.username}. Nothing to restore.`, 409);
  const name = snap.username;
  if (name && (await nameFree(name, uid))) throw fail(`Someone else took @${name} after the removal, so it can’t be restored with that name.`, 409);
  const paths = DOCS(uid);
  for (const [k, raw] of Object.entries(snap.docs)) if (paths[k]) await fsSetRaw(paths[k], JSON.parse(raw));
  if (name) await fsSet(`usernames/${name}`, { uid });
  await fsDelete(`${COL}/${uid}`).catch(() => {});
  return { username: name };
}

// For a profile removed before copies were kept: find the account by its old username in a friend's list
// (friend entries keep the username) or by uid, and make a fresh profile with that username. Friends,
// points, Premium, groups and Tea Room posts come back; pet name, look and bio have to be set again.
export async function recoverByName({ username, uid: givenUid, adminUid }) {
  const name = String(username || '').trim().toLowerCase().replace(/^@/, '');
  if (!NAME_RE.test(name)) throw fail('Type their old username (3–20 letters, numbers or _).');
  let uid = String(givenUid || '').trim();
  if (uid && !/^[A-Za-z0-9]{10,40}$/.test(uid)) throw fail('That UID doesn’t look right.');
  if (!uid) {
    // look in the admins' own friends lists (the owner is friends with the team)
    const admins = await fsQuery('admins', {}).catch(() => []);
    const lists = [adminUid, ...admins.map((a) => a.id).filter((x) => x !== adminUid)];
    for (const a of lists) {
      const hit = await fsQuery(`users/${a}/friends`, { where: [['username', '==', name]], limit: 1 }).catch(() => []);
      if (hit.length) { uid = hit[0].id; break; }
    }
    if (!uid) throw fail(`Couldn’t find @${name} in an admin’s friends list. Paste their UID instead (Firebase console → Authentication → Users → User UID).`, 404);
  }
  const now = await fsGet(`users/${uid}`).catch(() => null);
  if (now && now.username) throw fail(`That account already has a profile: @${now.username}.`, 409);
  if (await nameFree(name, uid)) throw fail(`@${name} has been taken by someone else since.`, 409);
  const signup = await fsGet(`signup/${uid}`).catch(() => null);
  const created = signup && signup.at ? new Date(signup.at) : new Date();
  await fsSet(`usernames/${name}`, { uid });
  await fsSet(`users/${uid}`, { username: name, petName: '', skin: 'mint', createdAt: created, updatedAt: new Date() });
  return { uid, username: name };
}
