// Video format authority (CEO order 2026-12-06 §2): every video is Long, Short or Mix, from PRODUCTION RECORDS first, and a Mix is never counted as a Long song.
// PURE: no network, database or clock. One business at a time: the ids it is given are that business's own (the caller reads that business's own documents).
// Sources, strongest first: (1) the Mix upload records and ledgers (a video the Mix builder uploaded is a Mix, whatever its runtime), (2) the linked production package (the content document's `f.format`),
// (3) otherwise nothing: the caller falls back to the runtime estimate and says it is an estimate.
const VID = /^[A-Za-z0-9_-]{11}$/;
const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const ok = (x) => typeof x === 'string' && VID.test(x);
const LIVE = new Set(['uploaded', 'public', 'scheduled', 'private', 'unlisted']);

// Mix video ids of ONE business. studio: { mixes, ledger, removed } (the three SRV Studio Mix documents); farsi: { ledger } (the Silk Road Mix ledger). Unreadable input yields nothing, never a guess.
export function mixIdsOf(business, docs) {
  const out = new Set(); const d = isObj(docs) ? docs : {};
  if (business === 'srv_studio') {
    if (isObj(d.mixes) && isObj(d.mixes.mixes)) for (const m of Object.values(d.mixes.mixes)) { const v = m && m.upload && m.upload.youtubeVideoId; if (ok(v)) out.add(v); }
    if (isObj(d.ledger) && Array.isArray(d.ledger.entries)) for (const e of d.ledger.entries) if (e && ok(e.youtubeVideoId)) out.add(e.youtubeVideoId);
    if (isObj(d.removed) && isObj(d.removed.removed)) for (const r of Object.values(d.removed.removed)) { const v = (r && r.removal && r.removal.youtubeVideoId) || (r && r.record && r.record.upload && r.record.upload.youtubeVideoId); if (ok(v)) out.add(v); }
  } else if (business === 'silk_road_voices') {
    if (isObj(d.ledger) && Array.isArray(d.ledger.entries)) for (const e of d.ledger.entries) if (e && ok(e.youtubeVideoId) && (!e.status || LIVE.has(String(e.status)))) out.add(e.youtubeVideoId);
  }
  return out;
}
// id → 'long' | 'short' | 'mix'. contentDoc = the business's growth_content document ({ videos: { id: { f: { format } } } }).
export function buildFormatMap({ contentDoc, mixIds }) {
  const map = new Map();
  const vids = isObj(contentDoc) && isObj(contentDoc.videos) ? contentDoc.videos : {};
  for (const [id, v] of Object.entries(vids)) { const f = v && v.f && v.f.format; if (ok(id) && (f === 'long' || f === 'short' || f === 'mix')) map.set(id, f); }
  for (const id of mixIds || []) if (ok(id)) map.set(id, 'mix');   // the Mix record wins: a Mix is a Mix even when a package says Long
  return map;
}
// How many of the given videos each source classified: shown in the Analytics department so the CEO's team can see what is authoritative and what is only estimated.
export function formatCoverage(videoIds, map) {
  const ids = [...new Set((videoIds || []).filter(ok))]; const c = { total: ids.length, long: 0, short: 0, mix: 0, unclassified: 0 };
  for (const id of ids) { const f = map.get(id); if (f) c[f]++; else c.unclassified++; }
  return c;
}
