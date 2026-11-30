// Google Analytics 4 numbers for the admin dashboard, read with the GA4 Data API.
// Uses the same service account as Firebase usage (GCP_USAGE_KEY). One-time set-up (shown in the
// dashboard): turn on the "Google Analytics Data API" in that Google Cloud project, add the service
// account's email as a Viewer on the GA4 property, and set GA_PROPERTY_ID (the numeric property id).
import { accessToken, readKey } from './usage';

const SCOPE = 'https://www.googleapis.com/auth/analytics.readonly';
export const gaProperty = () => String(process.env.GA_PROPERTY_ID || '').replace(/^properties\//, '').trim();
export const gaReady = () => !!(readKey() && /^\d{5,15}$/.test(gaProperty()));

async function call(path, body) {
  const key = readKey();
  const token = await accessToken(key, SCOPE);
  const r = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${gaProperty()}:${path}`, {
    method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store',
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const msg = (j.error && j.error.message) || String(r.status);
    if (/has not been used|is disabled|SERVICE_DISABLED/i.test(msg)) throw Object.assign(new Error('Turn on the Google Analytics Data API for the project (see the set-up steps).'), { setup: 'api' });
    if (r.status === 403) throw Object.assign(new Error(`Add ${key.client_email} as a Viewer on the GA4 property (see the set-up steps).`), { setup: 'access' });
    if (r.status === 404 || /property/i.test(msg) && r.status === 400) throw Object.assign(new Error('GA_PROPERTY_ID doesn’t match a GA4 property. Use the numeric Property ID.'), { setup: 'property' });
    throw new Error('Google Analytics: ' + msg);
  }
  return j;
}

// a report → [{ dims: [...], vals: [...] }]
const rows = (rep) => (rep.rows || []).map((r) => ({ dims: (r.dimensionValues || []).map((d) => d.value), vals: (r.metricValues || []).map((m) => Number(m.value) || 0) }));
const totals = (rep) => ((rep.totals && rep.totals[0] && rep.totals[0].metricValues) || []).map((m) => Number(m.value) || 0);

const KPIS = ['activeUsers', 'newUsers', 'sessions', 'screenPageViews', 'engagementRate', 'averageSessionDuration'];

let cache = new Map();
export async function getAnalytics(days = 28) {
  if (!gaReady()) return { configured: false, hasKey: !!readKey(), email: (readKey() || {}).client_email || '', property: gaProperty() };
  const d = [7, 28, 90].includes(days) ? days : 28;
  const hit = cache.get(d);
  if (hit && Date.now() - hit.at < 5 * 60_000) return hit.data;
  const cur = { startDate: `${d}daysAgo`, endDate: 'today' };
  const prev = { startDate: `${2 * d}daysAgo`, endDate: `${d + 1}daysAgo` };
  const top = (dim, metrics, limit = 10, extra = {}) => ({ dateRanges: [cur], dimensions: [{ name: dim }], metrics: metrics.map((name) => ({ name })), orderBys: [{ metric: { metricName: metrics[0] }, desc: true }], limit, ...extra });
  const [a, b, rt] = await Promise.all([
    call('batchRunReports', { requests: [
      { dateRanges: [cur, prev], metrics: KPIS.map((name) => ({ name })) },
      { dateRanges: [cur], dimensions: [{ name: 'date' }], metrics: [{ name: 'activeUsers' }, { name: 'sessions' }, { name: 'screenPageViews' }], orderBys: [{ dimension: { dimensionName: 'date' } }], limit: 100 },
      top('pagePath', ['screenPageViews', 'activeUsers'], 12),
      top('sessionDefaultChannelGroup', ['sessions'], 10),
      top('sessionSource', ['sessions'], 10),
    ] }),
    call('batchRunReports', { requests: [
      top('country', ['activeUsers'], 10),
      top('deviceCategory', ['activeUsers'], 5),
      top('eventName', ['eventCount'], 15),
      top('landingPage', ['sessions'], 10),
      top('browser', ['activeUsers'], 6),
    ] }),
    call('runRealtimeReport', { metrics: [{ name: 'activeUsers' }], dimensions: [{ name: 'unifiedScreenName' }], limit: 8 }).catch(() => null),
  ]);
  const [kp, daily, pages, channels, sources] = a.reports || [];
  const [countries, devices, events, landing, browsers] = b.reports || [];
  // the KPI report with two ranges: rows split by the dateRange dimension
  const kpi = {};
  for (const r of rows(kp)) {
    const which = r.dims[0] === 'date_range_1' ? 'prev' : 'cur';
    KPIS.forEach((k, i) => { kpi[k] = kpi[k] || { cur: 0, prev: 0 }; kpi[k][which] = r.vals[i]; });
  }
  const data = {
    configured: true, at: Date.now(), days: d, property: gaProperty(),
    kpi,
    daily: rows(daily).map((r) => ({ day: `${r.dims[0].slice(0, 4)}-${r.dims[0].slice(4, 6)}-${r.dims[0].slice(6, 8)}`, users: r.vals[0], sessions: r.vals[1], views: r.vals[2] })),
    pages: rows(pages).map((r) => ({ label: r.dims[0], value: r.vals[0], users: r.vals[1] })),
    channels: rows(channels).map((r) => ({ label: r.dims[0], value: r.vals[0] })),
    sources: rows(sources).map((r) => ({ label: r.dims[0], value: r.vals[0] })),
    countries: rows(countries).map((r) => ({ label: r.dims[0], value: r.vals[0] })),
    devices: rows(devices).map((r) => ({ label: r.dims[0], value: r.vals[0] })),
    events: rows(events).map((r) => ({ label: r.dims[0], value: r.vals[0] })),
    landing: rows(landing).map((r) => ({ label: r.dims[0], value: r.vals[0] })),
    browsers: rows(browsers).map((r) => ({ label: r.dims[0], value: r.vals[0] })),
    realtime: rt ? { users: totals(rt)[0] || rows(rt).reduce((t, r) => t + r.vals[0], 0), screens: rows(rt).map((r) => ({ label: r.dims[0], value: r.vals[0] })) } : null,
  };
  cache.set(d, { at: Date.now(), data });
  return data;
}
