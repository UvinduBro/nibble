// Firestore usage for the admin dashboard, read from Google Cloud Monitoring.
// Needs a service account key (JSON) in the Vercel env var GCP_USAGE_KEY, with the
// "Monitoring Viewer" role on the Firebase project. No extra npm packages: the OAuth token is
// signed here with node:crypto.
import { createSign } from 'node:crypto';

export const FREE = { reads: 50_000, writes: 20_000, deletes: 20_000 }; // Spark plan, per day
const METRICS = {
  reads: 'firestore.googleapis.com/document/read_count',
  writes: 'firestore.googleapis.com/document/write_count',
  deletes: 'firestore.googleapis.com/document/delete_count',
};
const HOUR = 3600_000;

// The free quota resets at midnight Pacific time. Returns that midnight (ms) for the given instant.
export function pacificMidnight(now = Date.now()) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(now)).reduce((o, p) => ((o[p.type] = p.value), o), {});
  const sinceMidnight = ((Number(parts.hour) * 60 + Number(parts.minute)) * 60 + Number(parts.second)) * 1000 + (now % 1000);
  return now - sinceMidnight;
}
// Pacific calendar day label (YYYY-MM-DD) for an instant
export function pacificDay(t) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t));
}

export function readKey() {
  const raw = process.env.GCP_USAGE_KEY || '';
  if (!raw.trim()) return null;
  try {
    const txt = raw.trim().startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
    const k = JSON.parse(txt);
    if (!k.client_email || !k.private_key) return null;
    return k;
  } catch { return null; }
}

const b64url = (b) => Buffer.from(b).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const tokens = new Map(); // scope → { token, exp }
export async function accessToken(key, scope = 'https://www.googleapis.com/auth/monitoring.read') {
  const hit = tokens.get(scope);
  if (hit && hit.exp - 60_000 > Date.now()) return hit.token;
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const body = b64url(JSON.stringify({ iss: key.client_email, scope, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }));
  const signer = createSign('RSA-SHA256'); signer.update(head + '.' + body);
  const jwt = head + '.' + body + '.' + b64url(signer.sign(key.private_key.replace(/\\n/g, '\n')));
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=' + jwt,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error('Google sign-in for the usage key failed: ' + (j.error_description || j.error || r.status));
  tokens.set(scope, { token: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 });
  return j.access_token;
}

// sums (or maxima, for gauges) for one metric per `step` seconds, as [{ t, n }]
async function series(token, project, metric, start, end, step = 3600, gauge = false) {
  const q = new URLSearchParams({
    filter: `metric.type="${metric}"`,
    'interval.startTime': new Date(start).toISOString(),
    'interval.endTime': new Date(end).toISOString(),
    'aggregation.alignmentPeriod': step + 's',
    'aggregation.perSeriesAligner': gauge ? 'ALIGN_MAX' : 'ALIGN_SUM',
    'aggregation.crossSeriesReducer': 'REDUCE_SUM',
  });
  const r = await fetch(`https://monitoring.googleapis.com/v3/projects/${project}/timeSeries?${q}`, { headers: { authorization: 'Bearer ' + token } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const msg = (j.error && j.error.message) || String(r.status);
    if (/has not been used|is disabled/i.test(msg)) throw new Error('Turn on the Cloud Monitoring API for the project (see the setup steps).');
    if (r.status === 403) throw new Error('The usage key needs the "Monitoring Viewer" role.');
    throw new Error('Cloud Monitoring: ' + msg);
  }
  return parsePoints(j, step * 1000);
}

export function parsePoints(j, bucket = HOUR) {
  const out = new Map();
  for (const ts of j.timeSeries || []) {
    for (const p of ts.points || []) {
      const t = Date.parse(p.interval && (p.interval.startTime || p.interval.endTime));
      const v = p.value || {};
      const n = Number(v.int64Value != null ? v.int64Value : v.doubleValue != null ? v.doubleValue : 0) || 0;
      if (!Number.isFinite(t)) continue;
      const h = t - (t % bucket);
      out.set(h, (out.get(h) || 0) + n);
    }
  }
  return [...out.entries()].map(([t, n]) => ({ t, n })).sort((a, b) => a.t - b.t);
}

// Today (since Pacific midnight), each hour today, and the last 7 Pacific days.
export function summarize(byMetric, now = Date.now()) {
  const mid = pacificMidnight(now);
  const today = {}, hours = new Map(), days = new Map();
  for (const [k, pts] of Object.entries(byMetric)) {
    today[k] = 0;
    for (const { t, n } of pts) {
      const d = pacificDay(t + HOUR / 2);
      const day = days.get(d) || { day: d, reads: 0, writes: 0, deletes: 0 };
      day[k] += n; days.set(d, day);
      if (t + HOUR > mid) {
        today[k] += n;
        const h = hours.get(t) || { t, reads: 0, writes: 0, deletes: 0 };
        h[k] += n; hours.set(t, h);
      }
    }
  }
  return {
    today, limits: FREE,
    hours: [...hours.values()].sort((a, b) => a.t - b.t),
    days: [...days.values()].sort((a, b) => (a.day < b.day ? -1 : 1)).slice(-7),
    resetAt: mid + 24 * HOUR,
  };
}

// Spikes: buckets far above the usual level for that metric (3× the median, and not tiny)
export function findSpikes(byMetric, { floor = 300, top = 10 } = {}) {
  const out = [];
  for (const [k, pts] of Object.entries(byMetric)) {
    const vals = pts.map((p) => p.n).filter((n) => n > 0).sort((a, b) => a - b);
    if (vals.length < 4) continue;
    const median = vals[Math.floor(vals.length / 2)];
    const bar = Math.max(floor, median * 3);
    for (const p of pts) if (p.n >= bar) out.push({ metric: k, t: p.t, n: p.n, x: median ? +(p.n / median).toFixed(1) : null });
  }
  return out.sort((a, b) => b.n - a.n).slice(0, top);
}
const merge = (byMetric) => {
  const m = new Map();
  for (const [k, pts] of Object.entries(byMetric)) for (const { t, n } of pts) { const row = m.get(t) || { t }; row[k] = n; m.set(t, row); }
  return [...m.values()].sort((a, b) => a.t - b.t);
};

// optional extras: a failed one just goes missing instead of breaking the page
const EXTRA = {
  listeners: ['firestore.googleapis.com/network/snapshot_listeners', true],
  connections: ['firestore.googleapis.com/network/active_connections', true],
};

let cache = null;
export async function getUsage(project) {
  const key = readKey();
  if (!key) return { configured: false, limits: FREE, resetAt: pacificMidnight() + 24 * HOUR };
  if (cache && Date.now() - cache.at < 2 * 60_000) return cache.data;
  const token = await accessToken(key);
  const proj = key.project_id || project;
  const end = Date.now(), start = pacificMidnight(end) - 6 * 24 * HOUR;
  const DAY = 24 * HOUR;
  const [week, fine, month, extra] = await Promise.all([
    // 7 days, hourly (today + the week)
    Promise.all(Object.entries(METRICS).map(async ([k, m]) => [k, await series(token, proj, m, start, end)])).then(Object.fromEntries),
    // last 24 hours, every 15 minutes (where spikes show up)
    Promise.all(Object.entries(METRICS).map(async ([k, m]) => [k, await series(token, proj, m, end - DAY, end, 900)])).then(Object.fromEntries),
    // last 30 days, per day
    Promise.all(Object.entries(METRICS).map(async ([k, m]) => [k, await series(token, proj, m, end - 30 * DAY, end, 86400).catch(() => [])])).then(Object.fromEntries),
    // live listeners / connections over the last 24 hours
    Promise.all(Object.entries(EXTRA).map(async ([k, [m, g]]) => [k, await series(token, proj, m, end - DAY, end, 900, g).catch(() => null)])).then(Object.fromEntries),
  ]);
  const live = {};
  for (const [k, pts] of Object.entries(extra)) if (pts) live[k] = { now: pts.length ? pts[pts.length - 1].n : 0, max: Math.max(0, ...pts.map((p) => p.n)), points: pts };
  const data = {
    configured: true, at: end, ...summarize(week, end),
    fine: merge(fine),
    month: merge(month).map((r) => ({ ...r, day: pacificDay(r.t + HOUR) })),
    spikes: findSpikes(fine, { floor: 300 }),
    weekSpikes: findSpikes(week, { floor: 1500 }),
    live,
  };
  cache = { at: Date.now(), data };
  return data;
}
