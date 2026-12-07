// Data capability matrix (CEO order 2026-12-06 §2): for every metric the CEO asked for, say plainly whether it is COLLECTED (and present in this business's stored data right now),
// PENDING VERIFICATION (the YouTube API documents it but no live probe has confirmed it; it is not collected or used), or UNAVAILABLE (the platform does not offer it to MMMOS, with the reason).
// Nothing is estimated, substituted or fabricated. PURE: input is this business's stored collection document, reach document and catalog count.
const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
const newest = (a) => (Array.isArray(a) && a.length ? a.reduce((m, x) => (!m || String(x && x.to) > String(m.to) ? x : m), null) : null);   // the period that ends last (periods are stored newest first, but never rely on the order)
export const GROUPS = Object.freeze({ collected: 'Collected', pending: 'Pending verification', unavailable: 'Unavailable' });
export function capabilityMatrix({ business, data, reach, reachDays: reachDaysIn, catalogCount } = {}) {
  const d = isObj(data) ? data : null, p = d ? newest(d.periods) : null, rows = d && isObj(d.videos) && Array.isArray(d.videos.rows) ? d.videos.rows : [];
  const has = (v) => v !== null && v !== undefined && !(Array.isArray(v) && !v.length) && !(isObj(v) && !Object.keys(v).length);
  const C = (key, label, present, source, whenMissing) => ({ key, label, state: present ? 'collected' : 'pending', source, note: present ? null : whenMissing || 'Collected by the daily job; no value is stored yet for this business.' });
  const P = (key, label, source, note) => ({ key, label, state: 'pending', source, note });
  const U = (key, label, reason) => ({ key, label, state: 'unavailable', source: null, note: reason });
  const retention = d && isObj(d.retention) ? Object.keys(d.retention).length : 0;
  const reachDays = Number.isFinite(reachDaysIn) ? reachDaysIn : (isObj(reach) && isObj(reach.days) ? Object.keys(reach.days).length : 0);
  const items = [
    C('views', 'Views', p && has(p.totals) && p.totals.views !== undefined, 'YouTube Analytics API (channel and per video)'),
    C('engaged_views', 'Engaged views', p && has(p.totals) && p.totals.engaged_views !== undefined, 'YouTube Analytics API'),
    C('organic_paid', 'Organic versus paid views', rows.some((r) => r && r.paid_views !== undefined && r.paid_views !== null), 'Traffic source "advertising" in the Analytics API (views only, never spend)'),
    C('watch_time', 'Watch time, average view duration and percentage viewed', p && has(p.totals) && p.totals.minutes !== undefined && p.totals.avg_view_pct !== undefined, 'YouTube Analytics API'),
    C('retention', 'Retention curves and drop points', retention > 0, `Analytics API, ${retention} sampled videos per business (all viewers and organic only)`, 'Sampled videos only; none stored yet.'),
    C('subscribers', 'Subscribers gained and lost', p && has(p.totals) && p.totals.subs_gained !== undefined && p.totals.subs_lost !== undefined, 'YouTube Analytics API'),
    C('subscribed_status', 'Viewers who are subscribers versus non-subscribers', p && has(p.subscribed), 'Analytics API dimension subscribedStatus'),
    C('traffic', 'Traffic sources (by type)', p && has(p.traffic), 'Analytics API dimension insightTrafficSourceType; includes suggested-video and search as source TYPES'),
    C('geography', 'Geography', p && has(p.geography), 'Analytics API dimension country (top 25)'),
    C('demographics', 'Age and gender', p && has(p.demographics), 'Analytics API dimensions ageGroup and gender (YouTube shows only groups above its privacy threshold)'),
    C('engagement', 'Likes, comments and shares', p && has(p.engagement), 'Analytics API; per-video likes and comments also from the Data API catalog'),
    C('impressions_ctr', 'Thumbnail impressions and click-through rate', reachDays > 0, 'YouTube Reporting API reach reports (daily job, authorized by the CEO); lags the other data by several days'),
    C('publishing', 'Publishing dates and times', (catalogCount || 0) > 0, 'YouTube Data API channel catalog (YouTube\'s own release time)', 'The channel catalog has not been read yet.'),
    C('format', 'Duration and format (Long, Short, Mix)', d && isObj(d.format_check) && Number.isFinite(d.format_check.checked), 'MMMOS production records decide the format; YouTube\'s own content type is a cross-check only (YouTube has no Mix)'),
    C('metadata', 'Video metadata (title, description, thumbnail, tags)', (catalogCount || 0) > 0, 'YouTube Data API channel catalog and MMMOS production records'),
    P('search_terms', 'Search terms that led to videos', 'Analytics API dimension insightTrafficSourceDetail with filter insightTrafficSourceType==YT_SEARCH', 'Documented by YouTube but not yet confirmed by a live probe on these channels; not collected, not used. A probe needs the CEO\'s sign-in.'),
    P('suggested_detail', 'Which videos suggest ours (suggested-traffic detail)', 'Analytics API dimension insightTrafficSourceDetail with filter RELATED_VIDEO', 'Documented, not yet confirmed live; not collected. Only the source TYPE "suggested" is collected today.'),
    P('playlists', 'Playlist performance', 'Analytics API playlist reports (isCurated filter)', 'Documented, not yet confirmed live; not collected.'),
    P('returning_viewers', 'Returning versus new viewers', 'Analytics API (no confirmed field)', 'No API field has been confirmed; today only subscribers versus non-subscribers is available. Never inferred.'),
    U('shorts_swiped', 'Shorts viewed versus swiped away', 'YouTube Studio shows it but the Analytics API does not expose it. MMMOS does not estimate it.'),
    U('end_screens', 'End-screen element performance', 'The Analytics API has no end-screen element report. The VA records which end screens it set; their effect cannot be measured separately.'),
    U('revenue', 'Revenue', 'Needs the monetary Analytics scope, which the CEO has not granted. No revenue figure is shown or estimated.'),
    U('ad_spend', 'Advertising spend, cost per view or subscriber', 'YouTube reports ad VIEWS, never what was paid; spend exists only in Google Ads billing.'),
    U('competitor_private', 'Competitors\' private analytics', 'Not accessible to anyone but the channel owner. Only public benchmark information (titles, public view counts, public metadata) is used.'),
    U('audio_listening', 'Hearing the benchmark songs', 'No verified automatic listening capability exists; findings about benchmark audio come only from what a person confirms.'),
  ];
  const count = (s) => items.filter((i) => i.state === s).length;
  return { business, generated_from: d ? { data_through: d.data_through || null } : null, counts: { collected: count('collected'), pending: count('pending'), unavailable: count('unavailable') }, items };
}
