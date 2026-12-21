// Nibble Social: accounts, usernames, friends, presence, "thinking…" + short messages, pokes.
// Pure JS over an adapter (firebaseAdapter / fakeAdapter). Used by the web app (/app) and the
// desktop Hub (/hub, which relays everything to the pets on your real desktop).
//
// Firestore layout (see firestore.rules):
//   usernames/{name}                 { uid }                          one doc per claimed name
//   users/{uid}                      { username, petName, skin, createdAt, updatedAt }
//   users/{uid}/friends/{fid}        { username, since }              both sides written on accept
//   requests/{from}_{to}             { from, to, fromName, toName, at }
//   presence/{uid}                   { online, lastSeen, username, petName, skin, status, dnd,
//                                      typing, typingAt, say: { id, text, at } }   friends-only read
//   inbox/{uid}/items/{id}           { from, fromName, kind, text, at, re?, to?, ref? }  pokes / whispers / emotes.
//                                    Whispers stay for 30 min so every device of both people shows the chat;
//                                    the sender also files a copy in their own inbox (to = friend, ref = their doc).
//   rooms/{hostUid}                  Listen Together room (see music.js)   host + invited only
//   wallets/{uid}, gifts/{id}        points, owned shop items, gifts (see wallet.js)
//   matches/{id}                     live friend games (see games.js)
//   groups/{gid}, groups/{gid}/msgs  groups of friends + 24 h group chat (see groups.js)
//   teaRooms/{feed}/posts/…          Tea Room posts + comments, written by the server (see tea.js, lib/teaCore.js)

import { cleanAbout } from '../about';
import { createMusic } from './music';
import { createWallet } from './wallet';
import { createGames } from './games';
import { createLan } from './lan';
import { createGroups } from './groups';
import { cleanReply, isDenied } from './reply';
import { cleanVoice } from '../voice';
import { cleanGif } from '../tea';
import { prepImage } from '../imagePrep';
import { createTea } from './tea';
import { cleanReport, reportId, REPORT_STATUS } from '../reports';
import { cleanSignup } from '../signup';
import { cleanPlan, premiumActive, perkOn } from '../premium';
import { cleanReview, MIN_REVIEW, MAX_REVIEW } from '../reviews';
import { REACTION_KEYS } from '../reactions';

export const MAX_TEXT = 80;
// deadline reminders: your pet reminds you 1 day before and again 3 hours before
export const REMIND_DAY = 24 * 3600_000;
export const REMIND_SOON = 3 * 3600_000;
export const MAX_DEADLINES = 40;
export const NAME_RE = /^[a-z0-9_]{3,20}$/;
export const EMOTES = { wave: '👋', hug: '🤗', kiss: '😘', heart: '❤️', poke: '👉', highfive: '🙌', tickle: '🤭', cheer: '🎉', dance: '🎶', snack: '🍪', annoy: '😜', icecream: '🍦', listen: '🎧', visit: '🏠', boop: '👆', flower: '🌷', cake: '🎂', fistbump: '👊', pillow: '🛏', serenade: '🎸', gift: '🎁', bubbles: '🫧', game: '🎮' };
// what the receiver's pet says: "@wagee <verb>"
export const EMOTE_TEXT = { wave: 'waves at you', hug: 'gave you a big cuddle', kiss: 'sent you a smooch', heart: 'sent you a heart', poke: 'poked you!', highfive: 'wants a high five', tickle: 'is tickling you', cheer: 'is cheering you on', dance: 'wants to dance', snack: 'shared a snack', annoy: 'is teasing you 😜', icecream: 'shared ice cream with you 🍦', listen: 'invited you to listen together 🎧', visit: 'came to visit you!', boop: 'booped you 👆', flower: 'gave you a flower 🌷', cake: 'baked you a cake 🎂', fistbump: 'wants a fist bump 👊', pillow: 'started a pillow fight! 🛏', serenade: 'is singing to you 🎸', gift: 'sent you a present 🎁', bubbles: 'is blowing bubbles at you 🫧', game: 'challenged you to a game 🎮' };
// what the SENDER's pet says when it delivers an action on your desktop
export const EMOTE_SAY = { wave: 'hi there! 👋', hug: 'cuddle time! 🤗', kiss: 'mwah! 😘', heart: '❤️ ❤️ ❤️', poke: 'poke! 👉', highfive: 'high five! 🙌', tickle: 'tickle tickle 🤭', cheer: 'you got this! 🎉', dance: "let's dance! 🎶", snack: 'brought you a cookie 🍪', annoy: 'boop! 😜', icecream: 'ice cream for you! 🍦', listen: 'come listen with me! 🎧', visit: 'hi! just visiting 👋', boop: 'boop! 👆', flower: 'a flower for you 🌷', cake: 'surprise! 🎂', fistbump: 'bump it! 👊', pillow: 'pillow fight!! 🛏', serenade: '♪ la la laaa ♪', gift: 'I got you something 🎁', bubbles: 'bubbles! 🫧', game: 'wanna play? 🎮' };
export const MSG_TTL = 30 * 60_000; // chat history disappears after 30 minutes
const ONLINE_MS = 330_000; // ~3 missed heartbeats
const SAVER_ONLINE_MS = 660_000;
const SAVER_BEAT_MS = 200_000;
// Saver mode (admin switch in config/app): slower heartbeats so Nibble uses less of the Firebase quota
export const saverOn = (state) => !!(state && state.config && state.config.saver);
const TYPING_MS = 12_000;
const BEAT_MS = 100_000; // presence heartbeat (was 45 s: too many writes for the free Firestore quota)

export const ms = (t) => (t == null ? 0 : typeof t === 'number' ? t : t.toMillis ? t.toMillis() : t.seconds ? t.seconds * 1000 : 0);
const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const cleanText = (t) => String(t || '').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);
// like cleanText but with its own limit (announcements and notices are longer than chat lines)
const long = (t, n) => String(t || '').replace(/\s+/g, ' ').trim().slice(0, n);
export const LEVELS = ['info', 'update', 'warn', 'party'];
// only well-formed deadline items survive, newest-due first doesn't matter (UI sorts)
export const cleanDeadlines = (list) => (Array.isArray(list) ? list : [])
  .filter((d) => d && typeof d.id === 'string' && Number(d.due) > 0)
  .map((d) => ({ id: d.id.slice(0, 20), title: String(d.title || '').slice(0, 60), due: Number(d.due), done: !!d.done, r1: !!d.r1, r2: !!d.r2, createdAt: Number(d.createdAt) || 0 }))
  .slice(0, 60);
// '2.0.5' < '2.0.6' → true
export const verLess = (a, b) => {
  const pa = String(a || '').split('.').map(Number), pb = String(b || '').split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) < (pb[i] || 0);
  return false;
};

const ERRORS = {
  'auth/invalid-credential': 'Email or password is wrong.',
  'auth/wrong-password': 'Email or password is wrong.',
  'auth/user-not-found': 'No account with that email yet. Create one?',
  'auth/email-already-in-use': 'That email already has an account. Sign in instead.',
  'auth/weak-password': 'Use at least 6 characters for the password.',
  'auth/invalid-email': 'That email doesn\'t look right.',
  'auth/popup-closed-by-user': 'Google sign-in was closed before finishing.',
  'auth/popup-blocked': 'Your browser blocked the Google pop-up. Allow pop-ups and try again.',
  'auth/too-many-requests': 'Too many tries. Wait a minute and try again.',
  'auth/network-request-failed': 'Can\'t reach the server. Check your internet.',
  'auth/unauthorized-domain': 'This site isn\'t on the Firebase authorized domains list yet.',
  'auth/operation-not-allowed': 'This sign-in method isn\'t switched on in Firebase yet.',
  'auth/operation-not-supported-in-this-environment': 'Google sign-in doesn\'t work inside this app\'s built-in browser. Open meetnibble.com in Safari or Chrome, or sign in with email.',
  'auth/web-storage-unsupported': 'This browser blocks the storage sign-in needs (private mode or an in-app browser). Open meetnibble.com in Safari or Chrome.',
  'auth/cancelled-popup-request': 'Google sign-in was already open. Try again.',
  'auth/internal-error': 'Sign-in hit a snag. Try again, or open meetnibble.com in Safari or Chrome.',
  'permission-denied': 'The server said no. If this keeps happening, tell the Nibble team.',
  'permission-denied': 'Not allowed (check the Firestore rules are published).',
  unavailable: 'Can\'t reach the server. Check your internet.',
  'resource-exhausted': 'Firebase’s free daily limit is used up. It resets at midnight Pacific time (about 1:30 PM in Sri Lanka).',
};
// fill in fields that very old wallets may lack, so admin writes pass the rules' shape check
function walletFill(w) {
  const int = (x) => Math.max(0, Math.floor(Number(x) || 0));
  return {
    points: int(w.points), owned: Array.isArray(w.owned) ? w.owned.filter((x) => typeof x === 'string') : [],
    day: int(w.day), earned: int(w.earned), streak: int(w.streak), daily: int(w.daily),
    gin: String(w.gin || ''), gout: String(w.gout || ''), best: w.best && typeof w.best === 'object' ? w.best : {},
    total: int(w.total),
  };
}
export const niceError = (e) => (e && (ERRORS[e.code] || e.friendly || e.message)) || 'Something went wrong.';
// { sp: species, of: outfit, oc: outfit colour, sk: skill } — the wardrobe look (see lib/shop.js)
export const cleanStyleMap = (st) => {
  const o = st && typeof st === 'object' ? st : {};
  const w = (v, n) => String(v || '').replace(/[^a-z]/g, '').slice(0, n);
  return { sp: w(o.sp, 12), of: w(o.of, 12), oc: /^#[0-9a-fA-F]{6}$/.test(o.oc || '') ? o.oc : '', sk: w(o.sk, 12) };
};
const fail = (friendly) => Object.assign(new Error(friendly), { friendly });

export function createSocial(db, { storage = typeof localStorage !== 'undefined' ? localStorage : null } = {}) {
  const subs = new Set();
  const msgSubs = new Set();
  const remSubs = new Set(); // reminder listeners (desktop pets, web desk, banner)
  const sentSubs = new Set(); // actions you just sent (so your own pets can act them out too)
  const state = {
    ready: false, user: null, profile: undefined, friends: [], incoming: [], outgoing: [],
    messages: [], prefs: { invisible: false, dnd: false, status: '' }, me: null, broadcast: null,
    // site config set by admins (min desktop version, site notice) and whether this account is suspended
    config: null, banned: false,
    // private "About me" (nick, role, interests, focus) — shapes what your own pet thinks about
    about: null,
    // private deadlines: [{ id, title, due (ms), done, r1, r2, createdAt }]
    deadlines: [],
    // shared reminders: [{ id, owner, ownerName, title, at (ms), people: [uid], names: { uid: username } }]
    reminders: [],
    remAlerts: [], // reminders that rang but you haven't opened Reminders since (this device): your pet keeps a bell up
    // connection check, shown in Settings: last presence write + each friend's status feed
    diag: { write: '', writeAt: 0, skew: 0, feeds: {} },
    // points (⭐), owned shop items, daily bonus — see wallet.js
    wallet: null,
    // live friend games — see games.js
    matches: [],
    // Nibble Premium: the plan (price, features, on/off) and this account's status
    premiumPlan: null, premium: null,
    // your review of Nibble (reviews/{uid}), see reviews.js
    myReview: undefined,
  };
  let myReviewRaw = null;
  let unsubs = [];
  const friendWatch = new Map(); // uid -> { unsub, presence, lastSay, cached }
  let beat = null, typingOn = 'off', typingSentAt = 0;
  // Friends' timestamps come from Firebase's clock, not this PC's. If this PC's clock is off by a few
  // minutes everyone would look offline, so we measure the offset from our own presence writes.
  let skew = 0, lastWriteAt = 0, wseq = 0, leaving = false, healT = null;
  // this session's id: write numbers are per session, so the web app and the desktop Hub signed in
  // at the same time can't mix up each other's numbers (that made the clock estimate wrong by minutes)
  const sid = Math.random().toString(36).slice(2, 8);
  const writeTimes = new Map(); // presence write # -> when we sent it (matches each server timestamp to its own write)
  const serverNow = () => Date.now() + skew;
  // is this account Premium right now, and is a perk switched on in the plan
  const isPremium = () => premiumActive(state.premium, serverNow());
  const hasPerk = (key) => isPremium() && perkOn(state.premiumPlan, key);
  // which app this session runs in, reported in presence so admins can see platform + version
  let client = { client: 'web', ver: '' };

  const emit = () => { for (const f of subs) f(state); };
  const store = {
    get: (k, d) => { try { return JSON.parse(storage.getItem(k)) ?? d; } catch { return d; } },
    set: (k, v) => { try { storage.setItem(k, JSON.stringify(v)); } catch {} },
  };
  const msgKey = () => 'nibble-msgs-' + (state.user ? state.user.uid : 'anon');
  // Listen Together rooms + "Now playing" (lib/social/music.js)
  const music = createMusic({ db, state, hasPerk: (k) => hasPerk(k), emit: () => emit(), serverNow: () => serverNow(), requireMe: () => requireMe(), store, writePresence: () => writePresence(),
    sendInvite: (uid) => api.send(uid, 'listen', '') });
  const wallet = createWallet({ db, state, hasPerk: (k) => hasPerk(k), emit: () => emit(), serverNow: () => serverNow(), requireMe: () => requireMe(), store, pushMessage: (m) => pushMessage(m), fail });
  const lan = createLan({ db, state, emit: () => emit(), serverNow: () => serverNow(), store });
  // push notifications for people who turned them on (the server checks who may be notified)
  const pushSend = (body) => { if (db.auth.idToken) apiCall('/api/push/send', body).catch(() => {}); };
  const groups = createGroups({ db, state, emit: () => emit(), requireMe: () => requireMe(), fail, serverNow: () => serverNow(), store, pushSend });
  const tea = createTea({ db, state, emit: () => emit(), apiCall: (u, b) => apiCall(u, b), requireMe: () => requireMe(), store });
  const games = createGames({ db, state, emit: () => emit(), serverNow: () => serverNow(), requireMe: () => requireMe(), store, fail, wallet, send: (to, k, t) => api.send(to, k, t) });

  const fresh = (list) => list.filter((m) => Date.now() - (m.at || 0) < MSG_TTL);
  function pruneMessages() {
    const kept = fresh(state.messages);
    if (kept.length !== state.messages.length) { state.messages = kept; store.set(msgKey(), kept); emit(); }
  }
  function pushMessage(m, deliver = true) {
    if (state.messages.some((x) => x.id === m.id)) return;
    state.messages = fresh([...state.messages, m]).slice(-300);
    store.set(msgKey(), state.messages);
    if (deliver) for (const f of msgSubs) f(m.voice && !m.text ? { ...m, text: 'sent you a voice note 🎤' } : m.gif && !m.text ? { ...m, text: 'sent you a GIF 🎞️' } : m);
    emit();
  }

  // ---------- friends + presence ----------
  function friendView(uid) {
    const w = friendWatch.get(uid);
    const p = (w && w.presence) || {};
    // look: their saved profile is the source of truth (presence only fills in what it lacks)
    const lk = (w && w.profile) || p;
    const now = serverNow();
    // online = their last check-in is recent by the server clock, or we just watched them update live
    // (that second check doesn't depend on this PC's clock estimate at all)
    const om = saverOn(state) ? SAVER_ONLINE_MS : ONLINE_MS;
    const online = !!p.online && (now - ms(p.lastSeen) < om || (w && w.heardAt > 0 && Date.now() - w.heardAt < om));
    return {
      uid,
      username: p.username || (w && w.cached.username) || 'friend',
      since: w && ms(w.cached.since),
      petName: lk.petName || p.petName || '',
      skin: lk.skin || p.skin || 'mint',
      acc: Array.isArray(lk.acc) ? lk.acc : (Array.isArray(p.acc) ? p.acc : []),
      tint: lk.tint != null ? lk.tint : (p.tint || ''),
      makeup: lk.makeup != null ? lk.makeup : (p.makeup || ''),
      style: cleanStyleMap(lk.style || p.style),
      status: p.status || '',
      dnd: !!p.dnd,
      online,
      lastSeen: ms(p.lastSeen),
      // typingTo: '' = typing to everyone, otherwise only that friend sees the thinking cloud
      typing: online && !!p.typing && now - ms(p.typingAt) < TYPING_MS && (!p.typingTo || (state.user && p.typingTo === state.user.uid)),
      say: p.say && p.say.text ? { id: p.say.id, text: p.say.text, at: ms(p.say.at) } : null,
      // what they're listening to (a Nibble room song, or Spotify/YouTube… if they share it)
      np: online ? music.friendNp(p) : null,
      room: online ? String(p.room || '') : '',
      // gold star for Premium friends (read once per friend, not live, to save reads)
      premium: !!(w && w.premium) && perkOn(state.premiumPlan, 'badge'),
    };
  }
  function rebuildFriends() {
    state.friends = [...friendWatch.keys()].map(friendView).sort((a, b) => (b.online - a.online) || a.username.localeCompare(b.username));
    emit();
  }

  function watchFriend(uid, cached) {
    if (friendWatch.has(uid)) { friendWatch.get(uid).cached = cached; return; }
    const w = { cached, presence: null, profile: null, lastSay: undefined, tries: 0 };
    friendWatch.set(uid, w);
    // their saved look (public profile): the source of truth for how their pet looks, so a look
    // shows even when a presence write lost it (old rules, a too-long song title…)
    w.unprof = db.watchDoc('users/' + uid, (pf) => { w.profile = pf || null; rebuildFriends(); }, () => { w.profile = null; });
    db.get('premium/' + uid).then((d) => { w.premium = premiumActive(d, serverNow()); rebuildFriends(); }, () => {});
    // A brand-new friendship can be checked by the server a moment before it is saved, which
    // refuses the first read and would kill the listener for good. So on any error: retry.
    const attach = () => {
      w.unsub = db.watchDoc('presence/' + uid, (p) => onPresence(p), (e) => {
        w.presence = null;
        state.diag.feeds[uid] = (e && e.code) || 'error';
        rebuildFriends();
        w.unsub = null;
        clearTimeout(w.retry);
        w.retry = setTimeout(() => { if (friendWatch.get(uid) === w) attach(); }, Math.min(30_000, 2000 * ++w.tries));
      });
    };
    const onPresence = (p) => {
      // a live change (not the first snapshot) while they're online = they're here right now
      if (w.seen && p && p.online) w.heardAt = Date.now();
      else if (p && p.online === false) w.heardAt = 0;
      w.seen = true;
      w.tries = 0;
      state.diag.feeds[uid] = p ? 'ok' : 'no status yet';
      w.presence = p;
      const say = p && p.say;
      if (say && say.id) {
        if (w.lastSay === undefined) {
          // first snapshot: only deliver if it was said in the last 20s
          if (serverNow() - ms(say.at) < 20_000) deliverSay(uid, p);
        } else if (say.id !== w.lastSay) deliverSay(uid, p);
        w.lastSay = say.id;
      } else if (w.lastSay === undefined) w.lastSay = null;
      rebuildFriends();
    };
    attach();
  }
  function deliverSay(uid, p) {
    pushMessage({ id: 's_' + p.say.id, kind: 'say', from: uid, fromName: p.username || 'friend', text: p.say.text, at: ms(p.say.at) || Date.now() });
  }
  function unwatchFriend(uid) {
    const w = friendWatch.get(uid);
    if (w) { clearTimeout(w.retry); w.unsub && w.unsub(); w.unprof && w.unprof(); friendWatch.delete(uid); delete state.diag.feeds[uid]; }
  }

  // level 3 = everything; 2 = without np/room (rules before 2.0.12); 1 = without client/ver (rules from v2.0.4); 0 = legacy.
  // Each permission-denied steps down one level, so an un-republished rules file never costs us the look.
  // signed-in calls to the site's own API (admin email + marketing, newsletter opt-in)
  async function apiCall(url, body, method) {
    requireMe();
    const token = db.auth.idToken ? await db.auth.idToken() : '';
    if (!token) throw fail('This needs the real backend (not local test mode).');
    const r = await fetch(url, {
      method: method || (body ? 'POST' : 'GET'), cache: 'no-store',
      headers: { authorization: 'Bearer ' + token, ...(body ? { 'content-type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw fail(j.error || 'Couldn’t reach the server.');
    return j;
  }
  const adminCall = (url, body) => apiCall(url, body);

  // Admin → Users shows each person's IP address + rough location. The browser can't see its own public
  // IP, so we ping the server, which reads it from the request (lib/seen.js). At most once an hour per
  // device, a few seconds after sign-in so setClient() has said which app this is. Never in test mode.
  function reportSeen(uid) {
    if (db.kind === 'fake' || !db.auth.idToken || typeof window === 'undefined') return;
    const key = 'nibble-seen-' + uid;
    if (Date.now() - (Number(store.get(key, 0)) || 0) < 3600_000) return;
    setTimeout(() => {
      if (!state.user || state.user.uid !== uid) return;
      store.set(key, Date.now());
      apiCall('/api/seen', { client: client.client, ver: client.ver }).catch(() => {});
    }, 6000);
  }

  async function writePresence(extra = {}, level = 4) {
    if (!state.user || !state.profile) return;
    const { invisible, dnd, status } = state.prefs;
    const pr = state.profile;
    lastWriteAt = Date.now();
    const data = {
      online: !invisible, lastSeen: db.now(), username: pr.username, petName: pr.petName || '', skin: pr.skin || 'mint',
      status: cleanText(status).slice(0, 40), dnd: !!dnd, ...extra,
    };
    delete data.__bare;
    if (level >= 1) { data.acc = Array.isArray(pr.acc) ? pr.acc : []; data.tint = pr.tint || ''; data.makeup = pr.makeup || ''; }
    if (level >= 2) { data.client = client.client; data.ver = client.ver || ''; }
    if (level >= 3) {
      const mp = music.presence(); data.np = extra.__bare ? null : mp.np; data.room = mp.room;
      data.wseq = sid + ':' + (++wseq); writeTimes.set(data.wseq, lastWriteAt);
      if (writeTimes.size > 12) writeTimes.delete(writeTimes.keys().next().value);
    }
    if (level >= 4) data.style = cleanStyleMap(pr.style);
    for (const k of Object.keys(data)) if (data[k] === undefined) delete data[k];
    await db.set('presence/' + state.user.uid, data, true)
      .then(() => { state.diag.write = 'ok'; state.diag.writeAt = Date.now(); }, (e) => {
        // refused with the song / say attached? try again without them first (keeps your look + online dot)
        if (level >= 3 && e && e.code === 'permission-denied' && !state.banned && !extra.__bare) {
          const { say, ...rest } = extra;
          return writePresence({ ...rest, np: null, __bare: true }, level);
        }
        if (level > 0 && e && e.code === 'permission-denied' && !state.banned) {
          const rest = { ...extra };
          if (level === 1) delete rest.typingTo;
          return writePresence(rest, level - 1);
        }
        state.diag.write = (e && e.code) || 'error';
        emit();
      });
  }
  function startPresence() {
    stopPresence();
    writePresence({ typing: false });
    const loop = () => { beat = setTimeout(() => { writePresence(); rebuildFriends(); loop(); }, saverOn(state) ? SAVER_BEAT_MS : BEAT_MS); };
    loop();
  }
  function stopPresence() { clearTimeout(beat); beat = null; }

  // ---------- deadlines + reminders ----------
  const dlKey = () => 'nibble-dl-' + (state.user ? state.user.uid : 'anon');
  async function saveDeadlines(items) {
    const uid = requireMe();
    // keep it small: finished items older than 14 days fall off
    const keep = cleanDeadlines(items).filter((d) => !(d.done && Date.now() - d.due > 14 * 86400_000)).slice(0, MAX_DEADLINES);
    state.deadlines = keep;
    store.set(dlKey(), keep);
    emit();
    try { await db.set('users/' + uid + '/private/deadlines', { items: keep, updatedAt: db.now() }); return 'synced'; }
    catch (e) { if (e && e.code === 'permission-denied') return 'local'; throw e; }
  }
  const timeOf = (t) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  function dayWord(t) {
    const d = new Date(t), n = new Date();
    const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const diff = Math.round((day(d) - day(n)) / 86400_000);
    return diff === 0 ? 'today' : diff === 1 ? 'tomorrow' : 'on ' + d.toLocaleDateString([], { weekday: 'long' });
  }
  function reminderText(d, stage) {
    const nick = state.about && state.about.nick;
    const left = d.due - Date.now();
    if (stage === 1) return `⏰ Heads up${nick ? ', ' + nick : ''}! “${d.title}” is due ${dayWord(d.due)} at ${timeOf(d.due)}.`;
    const inT = left > 90 * 60_000 ? Math.round(left / 3600_000) + ' hours' : Math.max(1, Math.round(left / 60_000)) + ' minutes';
    return `⏰ ${nick ? nick + ', ' : ''}“${d.title}” is due in ${inT} (${timeOf(d.due)}). You've got this 💪`;
  }
  // every reminder goes through here: it rings (pets, banner, notification) and stays "unseen" until
  // you open Reminders, so your pet keeps a bell up (kept on this device, newest 10)
  const alertKey = () => 'nibble-rem-unseen-' + (state.user ? state.user.uid : '');
  function ring(ev) {
    if (state.user) {
      const a = { id: ev.id, title: String(ev.title || '').slice(0, 60), text: String(ev.text || '').slice(0, 200), at: Date.now(), ...(ev.test ? { test: true } : {}) };
      state.remAlerts = [a, ...state.remAlerts.filter((x) => x.id !== a.id)].slice(0, 10);
      store.set(alertKey(), state.remAlerts);
      emit();
    }
    for (const f of remSubs) { try { f(ev); } catch {} }
  }
  function fireReminder(d, stage) {
    ring({ kind: 'reminder', id: d.id + ':' + stage, stage, title: d.title, due: d.due, text: reminderText(d, stage) });
  }
  // stage 1 = within a day, stage 2 = within 3 hours. Each fires once (flags sync across devices).
  function checkDeadlines() {
    if (!state.user || !state.profile || !state.deadlines.length) return;
    const now = Date.now();
    let changed = false;
    const next = state.deadlines.map((d) => {
      if (d.done) return d;
      const left = d.due - now;
      if (left <= 0) return d; // past due: shown as overdue, no late alarms
      if (left <= REMIND_SOON && !d.r2) { fireReminder(d, 2); changed = true; return { ...d, r2: true }; }
      if (left <= REMIND_DAY && left > REMIND_SOON && !d.r1) { fireReminder(d, 1); changed = true; return { ...d, r1: true }; }
      return d;
    });
    if (changed) saveDeadlines(next).catch(() => {});
  }

  // ---------- shared reminders (reminders/{id}) ----------
  // A reminder rings once at its time for everyone on it (and up to 30 min late if you were away).
  const firedKey = () => 'nibble-rem-fired-' + (state.user ? state.user.uid : '');
  function checkReminders() {
    if (!state.user || !state.profile || !state.reminders.length) return;
    const now = Date.now();
    const fired = new Set(store.get(firedKey(), []));
    let changed = false;
    for (const r of state.reminders) {
      if (fired.has(r.id) || r.at > now || now - r.at > 30 * 60_000) continue;
      if (r.owner !== state.user.uid && !state.friends.some((f) => f.uid === r.owner)) continue; // friends only
      fired.add(r.id); changed = true;
      const from = r.owner === state.user.uid ? '' : ` (from @${r.ownerName || 'a friend'})`;
      const others = r.people.filter((u) => u !== state.user.uid).length;
      const ev = { kind: 'reminder', id: 'rem:' + r.id, stage: 3, title: r.title, due: r.at,
        text: `🔔 ${r.title}, now!${from}${others ? ` ${others === 1 ? '1 friend is' : others + ' friends are'} getting this too.` : ''}` };
      ring(ev);
    }
    if (changed) store.set(firedKey(), [...fired].slice(-60));
    // tidy up: the person who made it deletes it a day after it rang
    for (const r of state.reminders) if (r.owner === state.user.uid && now - r.at > 86400_000) db.del('reminders/' + r.id).catch(() => {});
  }
  const cleanReminder = (id, d) => (d && typeof d.title === 'string' && Number.isFinite(Number(d.at)) && Array.isArray(d.people) ? {
    id, owner: String(d.owner || ''), ownerName: String(d.ownerName || ''), title: d.title.slice(0, 60), at: Number(d.at),
    people: d.people.filter((u) => typeof u === 'string'), names: d.names && typeof d.names === 'object' ? d.names : {},
  } : null);

  // ---------- session lifecycle ----------
  function teardown() {
    unsubs.forEach((u) => u && u());
    unsubs = [];
    for (const uid of [...friendWatch.keys()]) unwatchFriend(uid);
    stopPresence();
    music._stop(); wallet._stop(); games._stop(); lan._stop(); groups._stop(); tea._stop();
    Object.assign(state, { myReview: undefined, premium: null, wallet: null, matches: [], profile: undefined, friends: [], incoming: [], outgoing: [], messages: [], me: null, broadcast: null, admin: false, config: null, banned: false, about: null, deadlines: [], reminders: [], remAlerts: [], diag: { write: '', writeAt: 0, skew: 0, feeds: {} } });
  }

  // a listener that re-subscribes itself after errors (network blips, rules propagating, etc.)
  function live(make) {
    let unsub = null, timer = null, tries = 0, dead = false;
    const go = () => {
      unsub = make(() => { tries = 0; if (state.diag.listen) { state.diag.listen = ''; } }, (e) => {
        if (dead) return;
        unsub = null;
        timer = setTimeout(go, Math.min(30_000, 2000 * ++tries));
        state.diag.listen = (e && e.code) || 'error';
        emit();
      });
    };
    go();
    return () => { dead = true; clearTimeout(timer); unsub && unsub(); };
  }

  function startSession(user) {
    const tick = setInterval(() => { rebuildFriends(); pruneMessages(); }, 4000); // expire stale "typing…", online flags, old messages
    unsubs.push(() => clearInterval(tick));
    state.messages = fresh(store.get(msgKey(), []));
    state.prefs = { ...state.prefs, ...store.get('nibble-social-prefs-' + user.uid, {}) };
    state.loadError = '';
    unsubs.push(live((ok, err) => db.watchDoc('users/' + user.uid, (p) => {
      ok();
      state.loadError = '';
      const had = !!state.profile;
      state.profile = p;
      // a look saved before the rules allowed `style` lives on this device until it can sync
      if (p && !p.style) { const ls = store.get('nibble-style-' + user.uid, null); if (ls) { p = { ...p, style: ls }; state.profile = p; } }
      state.me = p ? { uid: user.uid, username: p.username, petName: p.petName, skin: p.skin, acc: Array.isArray(p.acc) ? p.acc : [], tint: p.tint || '', makeup: p.makeup || '', style: cleanStyleMap(p.style) } : null;
      emit();
      if (p && !had) { startPresence(); lan._start(); reportSeen(user.uid); }
      else if (p) writePresence();
    }, (e) => { state.loadError = (e && e.code) || 'error'; emit(); err(e); })));
    unsubs.push(live((ok, err) => db.watchDoc('presence/' + user.uid, (p) => {
      ok();
      const t = p && ms(p.lastSeen);
      // server clock offset. With write numbers (rules 2.0.12+) each timestamp is matched to the write that
      // made it, so overlapping writes can't skew the estimate; the server-confirmed snapshot wins.
      const sent = p && p.wseq && writeTimes.get(String(p.wseq));
      if (t && sent) state.diag.skew = skew = t - sent;
      // older rules (no write numbers): only trust a snapshot of a write we made a moment ago
      else if (t && lastWriteAt && p && !('wseq' in p) && Date.now() - lastWriteAt < 5000) state.diag.skew = skew = t - lastWriteAt;
      // another session of yours (e.g. a closed browser tab) marked you offline while this one is open: fix it
      if (p && p.online === false && state.profile && !state.prefs.invisible && !leaving && !state.banned) {
        clearTimeout(healT);
        healT = setTimeout(() => { if (!leaving) writePresence(); }, 1500);
      }
    }, err)));
    unsubs.push(live((ok, err) => db.watchCol('users/' + user.uid + '/friends', null, (list) => {
      ok();
      const ids = new Set(list.map((d) => d.id));
      for (const uid of [...friendWatch.keys()]) if (!ids.has(uid)) unwatchFriend(uid);
      for (const d of list) watchFriend(d.id, d.data);
      rebuildFriends();
    }, err)));
    unsubs.push(live((ok, err) => db.watchCol('requests', [['to', '==', user.uid]], (list) => {
      ok();
      state.incoming = list.map((d) => ({ id: d.id, ...d.data, at: ms(d.data.at) }));
      emit();
    }, err)));
    unsubs.push(live((ok, err) => db.watchCol('requests', [['from', '==', user.uid]], (list) => {
      ok();
      state.outgoing = list.map((d) => ({ id: d.id, ...d.data, at: ms(d.data.at) }));
      emit();
    }, err)));
    unsubs.push(live((ok, err) => db.watchCol('inbox/' + user.uid + '/items', null, (list) => {
      ok();
      list.sort((a, b) => ms(a.data.at) - ms(b.data.at));
      for (const d of list) {
        const m = d.data;
        if (!m || !m.kind) { db.del('inbox/' + user.uid + '/items/' + d.id).catch(() => {}); continue; }
        // a friend reacted to one of my messages: "<reaction>:<inbox doc id of my message>"
        if (m.kind === 'react') {
          const [rk, target] = String(m.text || '').split(':');
          const msg = state.messages.find((x) => x.mine && x.docId && x.docId === target);
          if (msg && (rk === '' || REACTION_KEYS.includes(rk))) { state.messages = state.messages.map((x) => (x === msg ? { ...x, theirRx: rk } : x)); store.set(msgKey(), state.messages); emit(); }
          db.del('inbox/' + user.uid + '/items/' + d.id).catch(() => {});
          continue;
        }
        // Inbox items are one-shot: we delete each one right after reading it, so anything
        // still sitting here is something we haven't delivered yet. Deliver it regardless of
        // the clock — comparing a server timestamp against a wrong local clock was silently
        // dropping real pokes/waves on a PC whose clock is off. pushMessage dedups by id, so
        // seeing the same item across snapshots can never double-fire.
        // private messages are kept for 30 minutes (not deleted on read) so your phone, computer and
        // the web app all show the same chat; the oldest are tidied up here
        if (m.kind === 'whisper') {
          const at = ms(m.at) || Date.now();
          if (Date.now() - at > MSG_TTL) { db.del('inbox/' + user.uid + '/items/' + d.id).catch(() => {}); continue; }
          const re = cleanReply(m.re);
          const gif = cleanGif(m.gif);
          const voice = cleanVoice(m.voice);
          if (m.from === user.uid) {
            // a copy of something I sent from another device
            const f = state.friends.find((x) => x.uid === m.to);
            pushMessage({ id: 'm_' + d.id, docId: String(m.ref || ''), kind: 'whisper', from: user.uid, fromName: m.fromName, to: String(m.to || ''), toName: f ? f.username : '', text: m.text || '', at, mine: true, ...(re ? { re } : {}), ...(gif ? { gif } : {}), ...(voice ? { voice } : {}) }, false);
          } else {
            // only fresh ones pop up / make the pet talk; older ones just fill in the chat
            pushMessage({ id: 'i_' + d.id, kind: m.kind, from: m.from, fromName: m.fromName, text: m.text || '', at, direct: true, ...(re ? { re } : {}), ...(gif ? { gif } : {}), ...(voice ? { voice } : {}) }, Date.now() - at < 120_000);
          }
          continue;
        }
        pushMessage({ id: 'i_' + d.id, kind: m.kind, from: m.from, fromName: m.fromName, text: m.text || '', at: ms(m.at) || Date.now(), direct: true, ...(cleanReply(m.re) ? { re: cleanReply(m.re) } : {}) });
        if (m.kind === 'listen') music.gotInvite({ from: m.from, fromName: m.fromName, at: ms(m.at) || Date.now() });
        db.del('inbox/' + user.uid + '/items/' + d.id).catch(() => {});
      }
    }, err)));
    // admin broadcasts: a single announcement everyone sees
    unsubs.push(db.watchDoc('broadcast/latest', (b) => { state.broadcast = b && b.text ? b : null; emit(); }, () => {}));
    // site config (min desktop version, site notice) and whether an admin suspended this account.
    // Both fail quietly on older rules — the app simply behaves as before.
    unsubs.push(db.watchDoc('config/app', (c) => { state.config = c || null; emit(); }, () => {}));
    unsubs.push(db.watchDoc('banned/' + user.uid, (b) => { state.banned = !!b; emit(); }, () => {}));
    // Nibble Premium: this account's status (written by the server after Stripe confirms payment)
    unsubs.push(db.watchDoc('premium/' + user.uid, (d) => { state.premium = d || null; emit(); }, () => {}));
    // your review of Nibble (pending until an admin approves it)
    unsubs.push(db.watchDoc('reviews/' + user.uid, (d) => { myReviewRaw = d || null; state.myReview = d ? cleanReview(user.uid, { ...d, at: ms(d.at), updatedAt: ms(d.updatedAt) }) : null; emit(); }, () => { state.myReview = null; emit(); }));
    // About me: private to you (users/{uid}/private/about). Cached on this device so it still
    // works before the rules are published, and loads instantly next time.
    state.about = store.get('nibble-about-' + user.uid, null);
    unsubs.push(db.watchDoc('users/' + user.uid + '/private/about', (a) => {
      if (a) { state.about = cleanAbout(a); store.set('nibble-about-' + user.uid, state.about); }
      emit();
    }, () => {}));
    state.remAlerts = (store.get('nibble-rem-unseen-' + user.uid, []) || []).filter((a) => a && a.id && Date.now() - a.at < 7 * 86400_000);
    // Deadlines: private doc, cached on this device. Remote wins whenever it exists.
    state.deadlines = cleanDeadlines(store.get('nibble-dl-' + user.uid, []));
    unsubs.push(db.watchDoc('users/' + user.uid + '/private/deadlines', (d) => {
      if (d && Array.isArray(d.items)) { state.deadlines = cleanDeadlines(d.items); store.set('nibble-dl-' + user.uid, state.deadlines); }
      emit();
    }, () => {}));
    // reminder clock: first check shortly after start (so the pets are ready), then every 20s
    unsubs.push(db.watchCol('reminders', [['people', 'array-contains', user.uid]], (list) => {
      const friends = new Set(state.friends.map((f) => f.uid));
      // only show reminders from yourself or your friends
      state.reminders = list.map((d) => cleanReminder(d.id, d.data)).filter(Boolean)
        .filter((r) => r.owner === user.uid || friends.has(r.owner) || !state.friends.length)
        .sort((a, b) => a.at - b.at);
      emit();
      checkReminders();
    }, () => { state.reminders = []; emit(); }));
    const first = setTimeout(checkDeadlines, 8000);
    const every = setInterval(() => { checkDeadlines(); checkReminders(); }, 20_000);
    unsubs.push(() => { clearTimeout(first); clearInterval(every); });
    // games are single-player only (friend games used too much of the Firebase quota): no matches listener
    music._start(); wallet._start(); groups._start(user.uid); tea._start();
    // am I an admin? (admins/{uid} doc exists). null = still checking, so pages don't flash "not an admin"
    state.admin = null;
    const checkAdmin = (tries) => db.get('admins/' + user.uid).then((d) => { state.admin = !!d; emit(); }, (e) => {
      if (tries > 0 && (!e || e.code !== 'permission-denied')) setTimeout(() => checkAdmin(tries - 1), 2500);
      else { state.admin = false; emit(); }
    });
    checkAdmin(2);
  }

  // the Premium plan is public (price + features show before signing in too)
  const offPlan = db.watchDoc('config/premium', (c) => { state.premiumPlan = cleanPlan(c); emit(); }, () => { state.premiumPlan = null; });
  void offPlan;

  const offAuth = db.auth.onChange((u) => {
    teardown();
    state.user = u;
    state.ready = true;
    if (u) startSession(u);
    else state.profile = null;
    emit();
  });

  const onLeave = () => { leaving = true; if (state.user && state.profile) db.set('presence/' + state.user.uid, { online: false, typing: false, lastSeen: db.now() }, true).catch(() => {}); };
  if (typeof window !== 'undefined') window.addEventListener('pagehide', onLeave);
  // coming back (tab shown again, network back, page restored from cache): check in right away
  const onBack = () => { leaving = false; if (state.user && state.profile && beat) { writePresence(); rebuildFriends(); } };
  if (typeof window !== 'undefined') {
    window.addEventListener('online', onBack);
    window.addEventListener('pageshow', onBack);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) onBack(); });
  }

  const requireMe = () => { if (!state.user || !state.profile) throw fail('Pick a username first.'); return state.user.uid; };

  // ---------- public API ----------
  const api = {
    state,
    subscribe(f) { subs.add(f); f(state); return () => subs.delete(f); },
    onMessage(f) { msgSubs.add(f); return () => msgSubs.delete(f); },
    destroy() { offAuth && offAuth(); teardown(); if (typeof window !== 'undefined') window.removeEventListener('pagehide', onLeave); },

    // auth
    signUp: (email, pw) => db.auth.signUp(email.trim(), pw),
    signIn: (email, pw) => db.auth.signIn(email.trim(), pw),
    resetPassword: (email) => db.auth.reset(email.trim()),
    google: () => db.auth.google(),
    googleIdToken: () => db.auth.googleIdToken(),
    googleWithToken: (t) => db.auth.googleWithToken(t),
    appleWithToken: (t, n) => (db.auth.appleWithToken ? db.auth.appleWithToken(t, n) : Promise.reject(fail('Apple sign-in needs the real backend.'))),
    async signOut() { onLeave(); await db.auth.signOut(); },

    // profile
    async claimUsername(raw, { petName = '', skin = 'mint' } = {}) {
      const name = String(raw || '').trim().toLowerCase().replace(/^@/, '');
      if (!NAME_RE.test(name)) throw fail('Usernames are 3–20 letters, numbers or _.');
      const uid = state.user && state.user.uid;
      if (!uid) throw fail('Sign in first.');
      await db.tx(async (t) => {
        const taken = await t.get('usernames/' + name);
        if (taken && taken.uid !== uid) throw fail('@' + name + ' is taken. Try another one.');
        const old = await t.get('users/' + uid);
        if (old && old.username && old.username !== name) t.del('usernames/' + old.username);
        t.set('usernames/' + name, { uid });
        t.set('users/' + uid, {
          username: name, petName: cleanText(petName || (old && old.petName) || '').slice(0, 20), skin: skin || (old && old.skin) || 'mint',
          createdAt: (old && old.createdAt) || db.now(), updatedAt: db.now(),
        });
      });
      return name;
    },
    // "how did you find Nibble" + country, saved once (signup/{uid}); admins see totals
    async saveSignup(info) {
      const uid = requireMe();
      const data = cleanSignup(info);
      await db.set('signup/' + uid, { ...data, at: db.now() });
      try { localStorage.setItem('nibble-signup-' + uid, '1'); } catch {}
    },
    // tell the team someone new joined (an email to hello@meetnibble.com; the server checks it's really a new
    // account and sends it once). Fire-and-forget: never in the way of signing up, skipped in test mode.
    async announceJoined(info) {
      if (!db.auth.idToken) return;
      await apiCall('/api/notify/joined', { answers: cleanSignup(info || {}), client: client.client });
    },
    async updateProfile({ petName, skin, acc, tint, makeup, style }) {
      const uid = requireMe();
      const patch = { updatedAt: db.now() };
      if (petName != null) patch.petName = cleanText(petName).slice(0, 20);
      if (skin) patch.skin = String(skin).slice(0, 20);
      if (acc != null) patch.acc = (Array.isArray(acc) ? acc : []).filter((a) => typeof a === 'string').slice(0, 6);
      if (tint != null) patch.tint = String(tint).slice(0, 7);
      if (makeup != null) patch.makeup = String(makeup).slice(0, 12);
      if (style != null) patch.style = cleanStyleMap(style);
      let where = 'synced';
      try { await db.set('users/' + uid, patch, true); }
      catch (e) {
        // rules from before 2.0.13 don't know `style`: save the rest, keep the look on this device
        if (!(e && e.code === 'permission-denied' && patch.style)) throw e;
        const { style: st, ...rest } = patch;
        await db.set('users/' + uid, rest, true);
        store.set('nibble-style-' + uid, st);
        where = 'local';
      }
      if (patch.style) store.set('nibble-style-' + uid, patch.style);
      if (state.profile) { state.profile = { ...state.profile, ...patch }; if (state.me) state.me = { ...state.me, ...patch }; writePresence(); emit(); }
      return where;
    },
    setPrefs(p) {
      state.prefs = { ...state.prefs, ...p };
      if (state.user) store.set('nibble-social-prefs-' + state.user.uid, state.prefs);
      emit();
      writePresence(state.prefs.invisible ? { typing: false } : {});
    },

    // friends
    async addFriend(raw) {
      const uid = requireMe();
      const name = String(raw || '').trim().toLowerCase().replace(/^@/, '');
      if (!NAME_RE.test(name)) throw fail('Type their exact username (3–20 letters, numbers or _).');
      if (name === state.profile.username) throw fail('That\'s you! Add someone else 🙂');
      const hit = await db.get('usernames/' + name);
      if (!hit) throw fail('No one called @' + name + ' yet. Check the spelling?');
      if (friendWatch.has(hit.uid)) throw fail('You and @' + name + ' are already friends.');
      const inc = state.incoming.find((r) => r.from === hit.uid);
      if (inc) { await api.accept(inc); return 'accepted'; }
      if (state.outgoing.some((r) => r.to === hit.uid)) throw fail('Request already sent. Waiting for @' + name + '.');
      await db.set('requests/' + uid + '_' + hit.uid, { from: uid, to: hit.uid, fromName: state.profile.username, toName: name, at: db.now() });
      return 'sent';
    },
    async accept(r) {
      const uid = requireMe();
      // their current username (the rules check it, and they may have renamed since asking)
      const pf = await db.get('users/' + r.from).catch(() => null);
      const theirName = (pf && pf.username) || r.fromName;
      await db.batch([
        { op: 'set', path: `users/${uid}/friends/${r.from}`, data: { username: theirName, since: db.now() } },
        { op: 'set', path: `users/${r.from}/friends/${uid}`, data: { username: state.profile.username, since: db.now() } },
        { op: 'del', path: 'requests/' + r.id },
      ]);
    },
    decline: (r) => db.del('requests/' + r.id),
    cancel: (r) => db.del('requests/' + r.id),
    async unfriend(fid) {
      const uid = requireMe();
      await db.batch([{ op: 'del', path: `users/${uid}/friends/${fid}` }, { op: 'del', path: `users/${fid}/friends/${uid}` }]);
    },

    // talking
    // to: a friend's uid (private chat) or '' for everyone
    async setTyping(on, to = '') {
      if (!state.user || !state.profile || state.prefs.invisible) return;
      const now = Date.now();
      const key = on ? 'on:' + (to || '') : 'off';
      if (key === typingOn && (!on || now - typingSentAt < 8000)) return;
      typingOn = key; typingSentAt = now;
      await writePresence({ typing: !!on, typingAt: db.now(), typingTo: on ? String(to || '') : '' });
    },
    async say(raw) {
      const uid = requireMe();
      const text = cleanText(raw);
      if (!text) return null;
      const id = rid();
      typingOn = 'off';
      await writePresence({ typing: false, typingTo: '', say: { id, text, at: db.now() } });
      pushMessage({ id: 's_' + id, kind: 'say', from: uid, fromName: state.profile.username, text, at: Date.now(), mine: true }, false);
      return text;
    },
    async send(toUid, kind, raw = '', reply = null, gifIn = null, voiceIn = null) {
      requireMe();
      if (!EMOTES[kind] && kind !== 'whisper') throw fail('Unknown action.');
      const voice = kind === 'whisper' ? cleanVoice(voiceIn) : null;
      const text = voice ? '' : cleanText(raw);
      const gif = kind === 'whisper' && !voice ? cleanGif(gifIn) : null;
      if (kind === 'whisper' && !text && !gif && !voice) return null;
      const re = kind === 'whisper' ? cleanReply(reply) : null;
      const doc = { from: state.user.uid, fromName: state.profile.username, kind, text, at: db.now(), ...(gif ? { gif } : {}), ...(voice ? { voice } : {}) };
      let ref;
      try { ref = await db.add(`inbox/${toUid}/items`, re ? { ...doc, re } : doc); }
      catch (e) {
        if (!re || !isDenied(e) || voice) throw ((gif || voice) && isDenied(e) ? fail((voice ? 'Voice notes' : 'GIFs') + ' need the latest Firestore rules (ask the Nibble team).') : e);
        ref = await db.add(`inbox/${toUid}/items`, doc);
      }
      // a copy in my own inbox, so my other devices show what I sent (older rules refuse it: then only this device has it)
      let mirror = '';
      if (kind === 'whisper' && ref && ref.id) {
        mirror = await db.add(`inbox/${state.user.uid}/items`, { from: state.user.uid, fromName: state.profile.username, kind, text, at: db.now(), to: toUid, ref: ref.id, ...(re ? { re } : {}), ...(gif ? { gif } : {}), ...(voice ? { voice } : {}) })
          .then((r) => (r && r.id) || '', () => '');
      }
      if (kind === 'whisper' && typingOn !== 'off') api.setTyping(false).catch(() => {});
      if (kind === 'whisper') pushSend({ kind: 'dm', to: toUid, text: text || (voice ? '🎤 sent you a voice note' : 'sent you a GIF 🎞️') });
      const f = state.friends.find((x) => x.uid === toUid);
      const sent = { id: mirror ? 'm_' + mirror : 'o_' + rid(), docId: (ref && ref.id) || '', kind, from: state.user.uid, fromName: state.profile.username, to: toUid, toName: f ? f.username : '', text, at: Date.now(), mine: true, ...(re ? { re } : {}), ...(gif ? { gif } : {}), ...(voice ? { voice } : {}) };
      pushMessage(sent, false);
      for (const cb of sentSubs) { try { cb(sent); } catch {} }
      if (kind !== 'whisper' && kind !== 'game' && kind !== 'listen') wallet.earnSocial();
      return text || kind;
    },
    // react to a message a friend sent me (Like, Love, Haha, Wow, Sad, Angry; '' takes it back).
    // It travels to them as a tiny inbox item, so it costs one write and no new listeners.
    async reactMsg(id, k) {
      requireMe();
      const msg = state.messages.find((x) => x.id === id);
      if (!msg || msg.mine || !msg.direct || !String(id).startsWith('i_')) return;
      if (k && !REACTION_KEYS.includes(k)) throw fail('Unknown reaction.');
      state.messages = state.messages.map((x) => (x === msg ? { ...x, myRx: k || '' } : x));
      store.set(msgKey(), state.messages); emit();
      await db.add(`inbox/${msg.from}/items`, { from: state.user.uid, fromName: state.profile.username, kind: 'react', text: `${k || ''}:${id.slice(2)}`, at: db.now() });
    },
    clearHistory() { state.messages = []; store.set(msgKey(), []); emit(); },
    refresh: rebuildFriends,
    // GIF picker search (server proxy, key stays on the server)
    gifs: {
      search: (q, page = 1) => {
        const url = '/api/gif/search?' + new URLSearchParams({ q: String(q || '').slice(0, 60), page: String(page) });
        // test mode has no real sign-in token: ask without one (tests answer this request themselves)
        if (db.kind === 'fake') return fetch(url).then((r) => r.json().then((j) => { if (!r.ok) throw fail(j.error || 'GIFs aren’t available.'); return j; }));
        return apiCall(url);
      },
    },
    // a voice note (from lib/voice.js startRecording): upload to Firebase Storage voice/<uid>/<random>.<ext>,
    // return the `voice` object to pass to send() / groups.send()
    async uploadVoice(clip, fx = 'n') {
      const uid = requireMe();
      if (!db.upload) throw fail('Voice notes aren’t available here.');
      if (!clip || !clip.blob || !clip.blob.size) throw fail('That recording was empty. Try again.');
      if (clip.blob.size > 1024 * 1024) throw fail('That voice note is too big. Keep it under a minute.');
      const name = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => (b % 36).toString(36)).join('') + rid().replace(/[^a-z0-9]/gi, '').slice(0, 8);
      try {
        const u = await db.upload(`voice/${uid}/${name}.${clip.ext}`, clip.blob, clip.blob.type || 'audio/webm');
        const v = cleanVoice({ u, d: clip.d, w: clip.w, fx });
        if (!v) throw new Error('bad link');
        return v;
      } catch (e) {
        throw fail(/402|403|unauthorized|billing|bucket/i.test(String(e && (e.code || e.message))) ? 'Voice notes need the latest Storage rules (ask the Nibble team).' : 'Couldn’t send that voice note. Try again.');
      }
    },
    // a Tea Room picture: shrink it here, upload to Firebase Storage (tea/<random>.webp), return { u, w, h }
    async uploadTeaImage(file) {
      requireMe();
      if (!db.upload) throw fail('Pictures aren’t available here.');
      const img = await prepImage(file).catch((e) => { throw fail(e.message); });
      const name = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('').slice(0, 28);
      try {
        const u = await db.upload(`tea/${name}.${img.ext}`, img.blob, img.type);
        return { u, w: img.w, h: img.h };
      } catch (e) {
        throw fail(/402|403|unauthorized|billing|bucket/i.test(String(e && (e.code || e.message))) ? 'Picture uploads aren’t switched on yet (Firebase Storage).' : 'Couldn’t upload that picture. Try again.');
      }
    },
    // this device's push subscription (web app): saved on the server, never in a readable doc
    push: {
      key: async () => { const r = await fetch('/api/push/key', { cache: 'no-store' }); const j = await r.json().catch(() => ({})); if (!r.ok || !j.key) throw fail(j.error || 'Notifications aren’t available right now.'); return j.key; },
      subscribe: (sub) => apiCall('/api/push/subscribe', { sub }),
      unsubscribe: (endpoint) => apiCall('/api/push/subscribe', { endpoint }, 'DELETE'),
    },
    // a small profile card for anyone you see in a chat: friends come from what's already loaded,
    // anyone else costs one profile read (plus one wallet read for their points)
    async profileOf(uid) {
      requireMe();
      if (uid === state.user.uid) return { uid, me: true, username: state.profile.username, petName: state.profile.petName || '', skin: state.profile.skin, acc: state.profile.acc, tint: state.profile.tint, makeup: state.profile.makeup, style: state.profile.style, online: true };
      const f = state.friends.find((x) => x.uid === uid);
      const [pf, w] = await Promise.all([f ? null : db.get('users/' + uid).catch(() => null), db.get('wallets/' + uid).catch(() => null)]);
      const total = w ? Math.max(0, Number(w.total != null ? w.total : w.points) || 0) : null;
      if (f) return { ...f, friend: true, total };
      if (!pf) return null;
      return { uid, username: pf.username, petName: pf.petName || '', skin: pf.skin, acc: pf.acc, tint: pf.tint, makeup: pf.makeup, style: pf.style, friend: false,
        requested: state.outgoing.some((r) => r.to === uid), total };
    },
    clockSkew: () => skew,
    // deadlines (private). Each returns 'synced' or 'local' (saved on this device only).
    // bug report / feedback from the Hub (reports/{id}); admins read them in the dashboard
    async report(r) {
      const uid = requireMe();
      const data = cleanReport({ ver: client.ver, client: client.client, ...r }, { uid, username: state.profile ? state.profile.username : '' });
      if (data.kind === 'bug' ? data.what.length < 4 : data.text.length < 4) throw fail('Tell us a little more first.');
      const id = reportId(uid);
      await db.set('reports/' + id, { ...data, at: db.now() });
      return id;
    },
    deadlines: {
      async add(title, due) {
        const t = String(title || '').replace(/\s+/g, ' ').trim().slice(0, 60);
        const when = Number(due);
        if (!t) throw fail('What\'s due? Give it a name.');
        if (!when || when < Date.now() + 60_000) throw fail('Pick a time in the future.');
        if (state.deadlines.filter((d) => !d.done).length >= MAX_DEADLINES) throw fail('That\'s a lot of deadlines! Finish or delete a few first.');
        const left = when - Date.now();
        // adding one that's already inside a window shouldn't instantly fire the earlier reminder
        // added less than a day ahead? you just typed it in — skip the 1-day reminder, keep the 3-hour one
        const item = { id: rid(), title: t, due: when, done: false, r1: left <= REMIND_DAY, r2: false, createdAt: Date.now() };
        const r = await saveDeadlines([...state.deadlines, item]);
        setTimeout(checkDeadlines, 1500); // e.g. something due in 2 hours gets its reminder right away
        return r;
      },
      toggle(id) { return saveDeadlines(state.deadlines.map((d) => (d.id === id ? { ...d, done: !d.done } : d))); },
      remove(id) { return saveDeadlines(state.deadlines.filter((d) => d.id !== id)); },
      clearDone() { return saveDeadlines(state.deadlines.filter((d) => !d.done)); },
      // "show me how it looks": fires a sample reminder through the same path
      test() {
        const nick = state.about && state.about.nick;
        const r = { kind: 'reminder', id: 'test:' + rid(), stage: 1, title: 'Test', due: Date.now() + REMIND_DAY, test: true,
          text: `⏰ This is how I'll remind you${nick ? ', ' + nick : ''}: “Final project” is due tomorrow at 5:00 PM.` };
        ring(r);
      },
    },
    onReminder(f) { remSubs.add(f); return () => remSubs.delete(f); },
    // you opened Reminders: the bell goes away
    remindersSeen() {
      if (!state.remAlerts.length) return;
      state.remAlerts = [];
      store.set(alertKey(), []);
      emit();
    },
    // shared reminders: rings for you (and any friends you add) at that time
    reminders: {
      async add(title, at, friendUids = []) {
        const uid = requireMe();
        const t = cleanText(title).slice(0, 60);
        if (!t) throw fail('What’s the reminder for?');
        at = Math.floor(Number(at));
        if (!Number.isFinite(at) || at < Date.now() + 30_000) throw fail('Pick a time in the future.');
        if (at > Date.now() + 366 * 86400_000) throw fail('Pick a time within a year.');
        if (state.reminders.filter((r) => r.owner === uid && r.at > Date.now()).length >= 30) throw fail('That’s a lot of reminders! Delete a few first.');
        const picked = [...new Set(friendUids)].filter((f) => state.friends.some((x) => x.uid === f)).slice(0, 10);
        const names = { [uid]: state.profile.username };
        for (const f of picked) names[f] = state.friends.find((x) => x.uid === f).username;
        const id = uid.slice(0, 6) + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
        await db.set('reminders/' + id, { owner: uid, ownerName: state.profile.username, title: t, at, people: [uid, ...picked], names, created: db.now() });
        return id;
      },
      // the person who made it deletes it for everyone; anyone else just leaves it
      async remove(id) {
        const uid = requireMe();
        const r = state.reminders.find((x) => x.id === id);
        if (!r) return;
        if (r.owner === uid) await db.del('reminders/' + id);
        else await db.set('reminders/' + id, { people: r.people.filter((u) => u !== uid) }, true);
        state.reminders = state.reminders.filter((x) => x.id !== id); emit();
      },
    },
    onSent(f) { sentSubs.add(f); return () => sentSubs.delete(f); },
    music,
    wallet,
    games,
    lan,
    groups,
    tea,
    // save your About me. Returns 'synced', or 'local' when the rules don't allow it yet.
    async setAbout(a) {
      const uid = requireMe();
      const about = cleanAbout(a);
      state.about = about;
      store.set('nibble-about-' + uid, about);
      emit();
      try {
        await db.set('users/' + uid + '/private/about', { ...about, updatedAt: db.now() });
        return 'synced';
      } catch (e) {
        if (e && e.code === 'permission-denied') return 'local';
        throw e;
      }
    },
    // tell admins which app this is ('desktop' + version, or 'web'); re-sends presence when it changes
    setClient(c) {
      const next = { client: c && c.client === 'desktop' ? 'desktop' : 'web', ver: String((c && c.ver) || '').slice(0, 12) };
      if (next.client === client.client && next.ver === client.ver) return;
      client = next;
      writePresence();
    },

    // ---------- admin (gated by an admins/{uid} doc) ----------
    // Reviews: rate Nibble (1-5) with a short note. Shown on meetnibble.com after an admin approves it.
    reviews: {
      async save({ rating, text, show = true }, client = 'web') {
        const uid = requireMe();
        if (!state.profile) throw fail('Finish setting up your account first.');
        const r = Math.round(Number(rating));
        const t = String(text || '').replace(/\s+/g, ' ').trim();
        if (!(r >= 1 && r <= 5)) throw fail('Pick 1 to 5 stars.');
        if (t.length < MIN_REVIEW) throw fail(`Write at least ${MIN_REVIEW} characters.`);
        if (t.length > MAX_REVIEW) throw fail(`Keep it under ${MAX_REVIEW} characters.`);
        await db.set('reviews/' + uid, {
          uid, username: state.profile.username, skin: String(state.profile.skin || 'mint').slice(0, 20), rating: r, text: t, show: !!show,
          client: String(client).slice(0, 16), status: 'pending', featured: false, reply: (myReviewRaw && myReviewRaw.reply) || '',
          at: myReviewRaw ? myReviewRaw.at : db.now(), updatedAt: db.now(),
        });
      },
      remove: () => db.del('reviews/' + requireMe()),
    },

    // Nibble Premium: pay with Stripe (opens Stripe's own page), manage the subscription, re-check status
    premium: {
      active: () => isPremium(),
      perk: (key) => hasPerk(key),
      // `info` = what the browser knows about itself (time zone, language, screen, app version); the server
      // treats it as untrusted extra context for fraud checks
      checkout: async (packageId, info) => (await apiCall('/api/billing/checkout', { packageId: packageId || '', client: { ...(info || {}), client: client.client, ver: client.ver } })).url,
      portal: async () => (await apiCall('/api/billing/portal', {})).url,
      // sessionId = the checkout session from Stripe's return link (checked server-side to belong to you)
      refresh: (sessionId) => apiCall('/api/billing/status', sessionId ? { sessionId } : {}),
    },

    // "Email me Nibble news" (opt-in marketing list, uses your account's verified email)
    // delete the account and its Nibble data for good (app/api/account/delete), then sign out here
    deleteAccount: async () => {
      if (db.kind === 'fake') { await db.auth.signOut(); return; }
      await apiCall('/api/account/delete', { confirm: 'DELETE' });
      await db.auth.signOut().catch(() => {});
    },
    newsletter: {
      status: () => apiCall('/api/subscribe'),
      set: (on) => apiCall('/api/subscribe', { on: !!on, name: (state.profile && state.profile.username) || '' }),
    },

    admin: {
      // Firebase usage (reads / writes / deletes today vs the free limits), from /api/admin/usage
      // sign-up answers (up to 1000), loaded on demand
      async signups() {
        requireMe();
        const list = await db.top('signup', 'at', 1000);
        return list.map((d) => ({ uid: d.id, ...d.data }));
      },
      // Admin → Team: who's an admin. The server writes admins/{uid} (browsers can't); test mode writes directly.
      async team(action, arg) {
        requireMe();
        if (db.kind === 'fake') {
          if (action === 'add') {
            const name = String(arg || '').trim().toLowerCase().replace(/^@/, '');
            const hit = await db.get('usernames/' + name);
            if (!hit) throw fail(`No one called @${name}.`);
            if (await db.get('admins/' + hit.uid)) throw fail(`@${name} is already an admin.`);
            await db.set('admins/' + hit.uid, { username: name, addedBy: state.profile.username, at: Date.now() });
          } else if (action === 'remove') {
            if (arg === state.user.uid) throw fail('You can’t remove yourself. Ask another admin.');
            await db.del('admins/' + arg);
          }
          const list = await db.list('admins');
          return Promise.all(list.map(async (d) => { const u = await db.get('users/' + d.id); return { uid: d.id, username: (u && u.username) || d.data.username || '', skin: (u && u.skin) || 'mint', addedBy: d.data.addedBy || '', at: d.data.at || 0 }; }));
        }
        const r = action ? await apiCall('/api/admin/team', action === 'add' ? { action, username: arg } : { action, uid: arg }) : await apiCall('/api/admin/team');
        return r.admins || [];
      },
      // Admin → Users: friends + IP/location (server reads them with the service account; friends lists are
      // owner-only in the rules and ipSeen has no rule). people() → { seen: { uid: {...} } } for the table,
      // people(uid) → { friends, seen } for one person. Test mode reads the fake DB.
      async people(uid, fresh) {
        requireMe();
        if (db.kind === 'fake') {
          if (!uid) {
            const l = await db.list('ipSeen').catch(() => []);
            let acc = {}; try { acc = JSON.parse(localStorage.getItem('nibble-fakeauth')) || {}; } catch {}
            const emails = Object.fromEntries(Object.entries(acc).map(([e, a]) => [a.uid, { e, v: false, p: 'email' }]));
            return { seen: Object.fromEntries(l.map((d) => [d.id, d.data])), emails };
          }
          const friends = await db.list('users/' + uid + '/friends').catch(() => []);
          return { friends: friends.map((f) => ({ uid: f.id, username: f.data.username || '', since: ms(f.data.since) })), seen: await db.get('ipSeen/' + uid).catch(() => null) };
        }
        return apiCall('/api/admin/people' + (uid ? '?uid=' + encodeURIComponent(uid) : fresh ? '?fresh=1' : ''));
      },
      // email the founders (Cc hello@) the 3 newest members (Admin → Users button)
      async emailRecent() {
        requireMe();
        if (db.kind === 'fake') throw fail('This needs the real backend (not local test mode).');
        return apiCall('/api/admin/people', { action: 'digest' });
      },
      // Remove keeps a copy for 30 days (server); restore puts it back; recover rebuilds an older removal
      async removeProfile(uid, username) {
        requireMe();
        if (db.kind === 'fake') { await this.removeUser(uid, username); return { username }; }
        return apiCall('/api/admin/people', { action: 'remove', uid });
      },
      async removedProfiles() {
        requireMe();
        if (db.kind === 'fake') return { removed: [] };
        return apiCall('/api/admin/people?removed=1');
      },
      async restoreProfile(uid) {
        requireMe();
        if (db.kind === 'fake') throw fail('This needs the real backend (not local test mode).');
        return apiCall('/api/admin/people', { action: 'restore', uid });
      },
      async recoverProfile(username, uid = '') {
        requireMe();
        if (db.kind === 'fake') throw fail('This needs the real backend (not local test mode).');
        return apiCall('/api/admin/people', { action: 'recover', username, uid });
      },
      async forgetSeen(uid) {
        requireMe();
        if (db.kind === 'fake') return;
        await apiCall('/api/admin/people', { action: 'forget', uid });
      },
      // newest 50 reports (bugs + feedback); loaded on demand, not live, to save reads
      async reports() {
        requireMe();
        const list = await db.top('reports', 'at', 50);
        return list.map((d) => ({ id: d.id, ...d.data, at: ms(d.data.at) }));
      },
      async setReport(id, status) {
        requireMe();
        if (!REPORT_STATUS.includes(status)) throw fail('Unknown status.');
        await db.set('reports/' + id, { status }, true);
      },
      async deleteReport(id) { requireMe(); await db.del('reports/' + id); },
      async analytics(days = 28) {
        requireMe();
        const token = db.auth.idToken ? await db.auth.idToken() : '';
        if (!token) return { configured: false, local: true };
        const r = await fetch('/api/admin/analytics?days=' + days, { headers: { authorization: 'Bearer ' + token }, cache: 'no-store' });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw fail(j.error || 'Couldn’t load Google Analytics.');
        return j;
      },
      async usage() {
        requireMe();
        const token = db.auth.idToken ? await db.auth.idToken() : '';
        if (!token) return { configured: false, local: true, limits: { reads: 50000, writes: 20000, deletes: 20000 } };
        const r = await fetch('/api/admin/usage', { headers: { authorization: 'Bearer ' + token }, cache: 'no-store' });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw fail(j.error || 'Couldn’t load usage.');
        return j;
      },
      // Email (Resend): set-up status + recent emails, and sending a message from the team
      email: (body) => adminCall('/api/admin/email', body),
      // Marketing: subscriber count + past campaigns (GET), test / send a campaign (POST)
      marketing: (body) => adminCall('/api/admin/marketing', body),
      // Premium: Stripe connection, price, subscribers, gifts (server) + plan on/off and features (Firestore)
      premium: (body) => adminCall('/api/admin/premium', body),
      // Admin → Stripe: stripe('overview', { q, f, cursor, id }) reads a view; stripe(null, { action, reason, … }) acts
      stripe: (view, opts) => (view
        ? adminCall('/api/admin/stripe?' + new URLSearchParams(Object.entries({ view, ...(opts || {}) }).filter(([, v]) => v != null && v !== '')).toString())
        : adminCall('/api/admin/stripe', opts)),
      // reviews: newest 200 (pending first in the admin page); approve / hide / feature / reply
      async reviews() {
        requireMe();
        const list = await db.top('reviews', 'at', 200);
        return list.map((d) => cleanReview(d.id, { ...d.data, at: ms(d.data.at), updatedAt: ms(d.data.updatedAt) })).filter(Boolean);
      },
      async setReview(id, patch) {
        requireMe();
        const p = {};
        if ('status' in patch) p.status = ['pending', 'approved', 'hidden'].includes(patch.status) ? patch.status : 'pending';
        if ('featured' in patch) p.featured = !!patch.featured;
        if ('reply' in patch) p.reply = String(patch.reply || '').trim().slice(0, 300);
        await db.set('reviews/' + id, p, true);
        adminCall('/api/admin/seo', {}).catch(() => {}); // the website shows the change right away
      },
      async deleteReview(id) { requireMe(); await db.del('reviews/' + id); adminCall('/api/admin/seo', {}).catch(() => {}); },
      // Founder profiles (/team/<slug>): read + save through the server (lib/team.js, seo/team)
      async founders() {
        requireMe();
        if (db.kind === 'fake') { const { DEFAULT_TEAM } = await import('../team'); return { people: DEFAULT_TEAM, defaults: DEFAULT_TEAM }; }
        return adminCall('/api/admin/founders');
      },
      async saveFounders(people, reset = '') {
        requireMe();
        if (db.kind === 'fake') throw fail('This needs the real backend (not local test mode).');
        return adminCall('/api/admin/founders', { people, reset });
      },
      // IndexNow: ask Bing & co. to re-crawl every public page now
      indexNow: () => adminCall('/api/admin/indexnow', {}),
      async savePremiumPlan(plan) {
        requireMe();
        // only the switches, name and features; packages + Stripe ids are written by the server
        const clean = cleanPlan({ ...(state.premiumPlan || {}), ...plan });
        const out = { enabled: clean.enabled, name: clean.name, promoCodes: clean.promoCodes, defaultPackage: clean.defaultPackage, features: clean.features };
        // saved by the server (service account); test mode has no server, so it writes directly
        if (db.kind === 'fake') { await db.set('config/premium', { ...out, updatedAt: db.now(), by: (state.profile && state.profile.username) || '' }, true); return; }
        await adminCall('/api/admin/premium', { action: 'plan', plan: out, by: (state.profile && state.profile.username) || '' });
      },
      // SEO settings (seo/site): read, save, then tell the site to use them right away
      seo: {
        get: () => db.get('seo/site'),
        async save(data) {
          requireMe();
          await db.set('seo/site', { ...data, updatedAt: db.now(), by: (state.profile && state.profile.username) || '' });
          return adminCall('/api/admin/seo', {}).catch(() => ({ ok: false }));
        },
      },
      // live list of every user, merged with presence. Re-merges every 30s so "online" ages out on its own.
      watchUsers(cb) {
        let users = [], pres = {}, wal = {}, ok = false;
        const merge = () => {
          if (!ok) return;
          cb(users.map((u) => {
            const d = u.data || {}, p = pres[u.id] || {};
            const lastSeen = ms(p.lastSeen);
            const online = !!p.online && serverNow() - lastSeen < (saverOn(state) ? SAVER_ONLINE_MS : ONLINE_MS);
            return {
              uid: u.id, username: d.username || u.id, petName: d.petName || '', skin: d.skin || 'mint',
              acc: Array.isArray(d.acc) ? d.acc : [], tint: d.tint || '', makeup: d.makeup || '',
              style: cleanStyleMap(d.style || p.style),
              wallet: wal[u.id] ? { points: Number(wal[u.id].points) || 0, owned: Array.isArray(wal[u.id].owned) ? wal[u.id].owned : [], best: wal[u.id].best || {}, streak: Number(wal[u.id].streak) || 0, earned: Number(wal[u.id].earned) || 0, day: Number(wal[u.id].day) || 0, at: ms(wal[u.id].at) } : null,
              createdAt: ms(d.createdAt), updatedAt: ms(d.updatedAt),
              status: p.status || '', dnd: !!p.dnd, online, lastSeen, hasPresence: !!pres[u.id],
              client: p.client || '', ver: p.ver || '', room: typeof p.room === 'string' ? p.room : '',
            };
          }).sort((a, b) => (b.online - a.online) || a.username.localeCompare(b.username)));
        };
        const u1 = db.watchCol('users', null, (list) => { users = list; ok = true; merge(); }, () => cb(null));
        const u2 = db.watchCol('presence', null, (list) => { pres = {}; for (const d of list) pres[d.id] = d.data; merge(); }, () => {});
        const u3 = db.watchCol('wallets', null, (list) => { wal = {}; for (const d of list) wal[d.id] = d.data; merge(); }, () => {});
        const t = setInterval(merge, 30_000);
        return () => { u1 && u1(); u2 && u2(); u3 && u3(); clearInterval(t); };
      },
      // { title, text, level: info|update|warn|party, link, hours } — hours 0 = until cleared
      async broadcast({ title = '', text = '', level = 'info', link = '', hours = 0 } = {}) {
        requireMe();
        const body = long(text, 200);
        if (!body) throw fail('Write a message to send.');
        const url = String(link || '').trim();
        if (url && !/^(https:\/\/|\/)/.test(url)) throw fail('Links must start with https:// or /');
        const data = {
          title: long(title, 60), text: body, level: LEVELS.includes(level) ? level : 'info', link: url.slice(0, 200),
          expiresAt: hours > 0 ? Date.now() + hours * 3600_000 : 0, at: db.now(), by: state.profile.username, id: rid(),
        };
        await db.set('broadcast/latest', data);
        db.add('broadcasts', data).catch(() => {}); // history log (needs latest rules; harmless if missing)
        return true;
      },
      async clearBroadcast() { requireMe(); await db.del('broadcast/latest').catch(() => {}); },
      watchHistory(cb) {
        return db.watchCol('broadcasts', null, (list) => cb(list.map((d) => ({ hid: d.id, ...d.data, at: ms(d.data.at) })).sort((a, b) => b.at - a.at).slice(0, 30)), () => cb(null));
      },
      async removeUser(uid, username) {
        requireMe();
        const ops = [{ op: 'del', path: 'users/' + uid }, { op: 'del', path: 'presence/' + uid }];
        if (username) ops.push({ op: 'del', path: 'usernames/' + username });
        await db.batch(ops);
        db.del('users/' + uid + '/private/about').catch(() => {}); // best effort (needs latest rules)
        db.del('users/' + uid + '/private/deadlines').catch(() => {});
      },
      // suspend: the rules then refuse their presence, messages, requests and profile edits
      async ban(uid, username, reason = '') {
        requireMe();
        if (uid === state.user.uid) throw fail('You can\'t suspend yourself.');
        await db.set('banned/' + uid, { username: String(username || ''), reason: long(reason, 120), by: state.profile.username, at: db.now() });
        await db.del('presence/' + uid).catch(() => {}); // vanish from friends' desktops right away
      },
      async unban(uid) { requireMe(); await db.del('banned/' + uid); },
      watchBanned(cb) {
        return db.watchCol('banned', null, (list) => cb(list.map((d) => ({ uid: d.id, ...d.data, at: ms(d.data.at) }))), () => cb(null));
      },
      // set someone's points (or add to them with mode 'add'); keeps everything else in their wallet
      async setPoints(uid, n, mode = 'set') {
        requireMe();
        const v = Math.floor(Number(n));
        if (!Number.isFinite(v)) throw fail('Type a number.');
        await db.tx(async (t) => {
          const w = await t.get('wallets/' + uid);
          if (!w) throw fail('They haven’t opened Nibble since points arrived, so there’s no wallet yet.');
          const was = Number(w.points) || 0;
          const points = Math.max(0, Math.min(1_000_000, mode === 'add' ? was + v : v));
          // points you give count on the leaderboard too (taking points away doesn't lower it)
          const total = Math.max(0, Math.floor(Number(w.total) || 0)) + Math.max(0, points - was);
          t.set('wallets/' + uid, { ...walletFill(w), points, total, at: db.now() });
        });
      },
      // give an item for free (e.g. a prize), or take everything back
      async grantItem(uid, id) {
        requireMe();
        await db.tx(async (t) => {
          const w = await t.get('wallets/' + uid);
          if (!w) throw fail('No wallet yet.');
          const owned = Array.isArray(w.owned) ? w.owned : [];
          if (!owned.includes(id)) t.set('wallets/' + uid, { ...walletFill(w), owned: [...owned, id], at: db.now() });
        });
      },
      async resetWallet(uid) {
        requireMe();
        await db.tx(async (t) => {
          const w = await t.get('wallets/' + uid);
          if (!w) return;
          t.set('wallets/' + uid, { ...walletFill(w), points: 100, owned: [], best: {}, streak: 0, at: db.now() });
        });
      },
      watchMatches(cb) {
        return db.watchCol('matches', null, (list) => cb(list.map((d) => ({ id: d.id, ...d.data, at: ms(d.data.at) }))), () => cb(null));
      },
      async endMatch(id) { requireMe(); await db.del('matches/' + id); },
      async resetLook(uid) {
        requireMe();
        try { await db.set('users/' + uid, { acc: [], tint: '', makeup: '', style: { sp: '', of: '', oc: '', sk: '' }, updatedAt: db.now() }, true); }
        catch (e) { if (e && e.code === 'permission-denied') await db.set('users/' + uid, { acc: [], tint: '', makeup: '', updatedAt: db.now() }, true); else throw e; }
      },
      // config/app: { minVersion, updateMsg, notice, noticeLevel }
      async setConfig(patch) {
        requireMe();
        const clean = {};
        if ('minVersion' in patch) {
          const v = String(patch.minVersion || '').trim();
          if (v && !/^\d+\.\d+\.\d+$/.test(v)) throw fail('Version looks like 2.0.6');
          clean.minVersion = v;
        }
        if ('updateMsg' in patch) clean.updateMsg = long(patch.updateMsg, 160);
        if ('notice' in patch) clean.notice = long(patch.notice, 200);
        if ('noticeLevel' in patch) clean.noticeLevel = LEVELS.includes(patch.noticeLevel) ? patch.noticeLevel : 'info';
        if ('games' in patch) clean.games = patch.games !== false;
        if ('gamesOff' in patch) clean.gamesOff = (Array.isArray(patch.gamesOff) ? patch.gamesOff : []).filter((k) => /^[a-z0-9]{1,12}$/.test(k)).slice(0, 30);
        if ('shop' in patch) clean.shop = patch.shop !== false;
        if ('saver' in patch) clean.saver = !!patch.saver;
        if ('limits' in patch) {
          const l = patch.limits || {}, n = (x) => Math.max(0, Math.min(500, Math.floor(Number(x) || 0)));
          clean.limits = { matches: n(l.matches), solo: n(l.solo), music: l.music !== false };
        }
        if ('tea' in patch) {
          const t = patch.tea || {};
          clean.tea = { on: t.on !== false, everyone: t.everyone !== false, anon: t.anon !== false, anonAll: t.anonAll === true, ios: t.ios === true };
        }
        if ('teaWords' in patch) clean.teaWords = [...new Set((Array.isArray(patch.teaWords) ? patch.teaWords : []).map((w) => String(w || '').toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 30)).filter(Boolean))].slice(0, 100);
        await db.set('config/app', { ...clean, updatedAt: db.now(), by: state.profile.username }, true);
      },
    },
  };
  return api;
}
