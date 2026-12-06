// SRV Farsi Mix — pure rules (no network, no database, no DOM): eligibility, filters, timeline, validation, title, YouTube chapters/description, lineage, mix key.
// CEO order 2026-11-12 (PREVIEW ONLY — nothing here is wired into production). Isomorphic: the page, the preview and the tests import this file (the page copy under
// public/srv-farsi-mix/lib/ is byte-identical; a test enforces it).
//
// A Mix is a 1920×1080 video of any length the VA chooses (at least two valid songs), made from EXISTING published SRV Farsi Long songs: the songs' original audio and source records are only ever READ, nothing is regenerated.
// CEO order 2026-11-30: one female voice, Persian Deep House. A Mix has no artist category and no mood; one Mix a month.

export const SRVF_MIX_CONFIG = Object.freeze({
  // CEO correction 2026-11-12: NO fixed minimum runtime. The runtime is whatever the selected songs and transitions add up to (a valid 25–28 minute Mix is accepted, so is any other length the VA chooses).
  // The only ceiling is YouTube's own documented limit of a 12-hour video; there is no artificial maximum.
  platformMaxSec: 12 * 3600,
  longBuildWarnSec: 60 * 60,       // information only: the video is rendered in real time, so a long Mix needs the tab open that long
  minTracks: 2,                    // at least two valid source songs (a chapter list needs at least two entries here)
  crossfadeSec: 6, introFadeSec: 2, outroFadeSec: 6,
  minSongSec: 120,                 // same bar as a Short's source Long (a test-length "Long" is never a Mix song)
  width: 1920, height: 1080, fps: 30,
  minChapterSec: 10,
  titlePrefix: 'Top Persian',      // presentation only: the underlying channel (Silk Road Voices), metadata ownership and business stay SRV Farsi
  monthlyReleases: 1,              // one Mix a month
});
export const SRVF_MIX_CATEGORIES = Object.freeze([{ id: 'female', label: 'Female voice', artists: ['female'], fa: '' }]);
// Labels of Mixes published under the earlier rules, so their records still read correctly. Not selectable.
const LEGACY_CATEGORIES = Object.freeze({ male: { id: 'male', label: 'Male', artists: ['male'] }, duet: { id: 'duet', label: 'Duet', artists: ['duet'] }, all: { id: 'all', label: 'All Artists', artists: ['female', 'male', 'duet'] } });
const LEGACY_MOODS = Object.freeze({ romantic: { id: 'romantic', label: 'Love Romantic' }, happy: { id: 'happy', label: 'Love Happy' }, emotional: { id: 'emotional', label: 'Love Emotional' } });
export const SRVF_MIX_CHANNEL_NAME = 'Silk Road Voices';
export const SRVF_AI_DISCLOSURE = 'Music, vocals and visuals in this video are AI-generated and edited by Silk Road Voices.';
const VID = /^[A-Za-z0-9_-]{11}$/;
export const srvfCategory = (id) => SRVF_MIX_CATEGORIES.find((c) => c.id === id) || LEGACY_CATEGORIES[id] || null;
export const srvfMood = (id) => LEGACY_MOODS[id] || null;

// "Duet — Romantic" → { artist:'duet', mood:'romantic' } (either part may be absent)
export function srvfParseMood(s) {
  const t = String(s || '').toLowerCase();
  const artist = /\bduet\b/.test(t) ? 'duet' : /\bfemale\b/.test(t) ? 'female' : /\bmale\b/.test(t) ? 'male' : '';
  const mood = /romantic/.test(t) ? 'romantic' : /happy/.test(t) ? 'happy' : /emotional/.test(t) ? 'emotional' : '';
  return { artist, mood };
}

// ── eligibility ──
// A published SRV Farsi Long: SRV Farsi only, a built Long video on YouTube, full-length (>= minSongSec, measured not labelled), production (never [TEST]), not a Short,
// not set aside, with a title, a usable audio source and a known cover. `publicVideoIds` (optional) comes from YouTube; without it the package's own privacy marker is used.
// `youtubeDurations` ({ videoId: seconds }, optional) is YouTube's own length of the uploaded Long — the authoritative metadata for a song whose length MMMOS never recorded (older Longs) or recorded implausibly
// (shorter than a song while YouTube holds a full-length video). A length MMMOS did measure and that is plausible is never replaced.
// `taskArtists` ({ srvTaskUid: 'female'|'male'|'duet' }, optional) comes from the SRV Farsi TASK that produced the package (explicit operator / rotation record) — the only other reliable place an artist category is recorded.
// An artist is NEVER guessed: package field, then the mood text, then the linked task; otherwise it stays unknown (reason unknown_artist) and `artistSuggestion` shows what the generation prompt hints at, for a person to confirm.
export function srvfMixCandidates(pkgs, { publicVideoIds = null, unreachable = null, youtubeDurations = null, taskArtists = null } = {}) {
  const pub = publicVideoIds ? new Set(publicVideoIds) : null; const bad = unreachable ? new Set(unreachable) : null; const out = []; const ytd = youtubeDurations || null;
  for (const p of pkgs || []) {
    if (!p || p.engine !== 'SRV Farsi') continue;
    if (p.srvShortOf && p.srvShortOf.longPkgId) continue;                                   // a Short is never a source
    if (p.contentType === 'Short' || p.contentFormat === 'short' || p.farsiMix) continue;   // nor a Short-format package, nor another Mix
    if (!p._srvLongVideoUrl && !p._srvAudioUrl) {                                              // not a built Long: CEO correction 2026-11-16 — it is still LISTED (state "Not built"), never silently dropped, and can never be selected
      const nbTitle = srvfCleanText(p.title); if (p.isTest || String(p.srvTaskUid || '').startsWith('set-aside:') || !nbTitle || /short|mix/i.test(String(p.contentType || '') + ' ' + String(p.contentFormat || ''))) continue;
      out.push({ pkgId: String(p.id), taskUid: p.srvTaskUid || null, title: nbTitle, finglish: '', finglishAuto: true, artist: srvfParseMood(p.mood || '').artist || (String(p.artist || '').toLowerCase().match(/^(female|male|duet)$/) || [''])[0], artistSource: '', mood: srvfParseMood(p.mood || '').mood || '', durationSec: 0, durationSource: 'unknown', youtubeVideoId: null, privacy: 'unknown', audioSource: null, sourceUrl: null, cover: null, generatedAt: p.generatedAt || '', eligible: false, reason: 'not_built', published: false });
      continue;
    }
    const yt = p._srvYtLongId || p.youtubeVideoId || p.youtube_video_id || (p.srvPublish && p.srvPublish.videoId) || null;
    const pkgSec = Number(p._srvLongDurationSec || (p.srvRender && (p.srvRender.audioDurationSec || p.srvRender.durationSec)) || 0); const ySec = ytd && yt && Number.isFinite(Number(ytd[yt])) && Number(ytd[yt]) > 0 ? Number(ytd[yt]) : 0;
    const useYt = ySec > 0 && (!(pkgSec > 0) || (pkgSec < SRVF_MIX_CONFIG.minSongSec && ySec >= SRVF_MIX_CONFIG.minSongSec)); const sec = useYt ? ySec : pkgSec;
    const pm = srvfParseMood(p.mood || p.moodLabel || ''); const pa = (String(p.artist || '').toLowerCase().match(/^(female|male|duet)$/) || [''])[0]; const ta = taskArtists && p.srvTaskUid && /^(female|male|duet)$/.test(String(taskArtists[p.srvTaskUid] || '')) ? taskArtists[p.srvTaskUid] : '';
    const artist = pa || pm.artist || ta || ''; const artistSource = pa ? 'package' : pm.artist ? 'mood' : ta ? 'task' : '';
    let artistSuggestion = '', artistEvidence = ''; if (!artist) { const sp = String(p.sunoPrompt || '').toLowerCase(); const hasF = /\bfemale\b/.test(sp), hasM = /\bmale\b/.test(sp), hasD = /\bduet\b/.test(sp); const ev = (re) => (re.exec(sp) || [''])[0]; if (hasD || (hasF && hasM)) { artistSuggestion = 'duet'; artistEvidence = ev(/[^.,;]{0,25}\b(duet|female and male|male and female)\b[^.,;]{0,25}/); } else if (hasF) { artistSuggestion = 'female'; artistEvidence = ev(/[^.,;]{0,25}\bfemale\b[^.,;]{0,25}/); } else if (hasM) { artistSuggestion = 'male'; artistEvidence = ev(/[^.,;]{0,25}\bmale\b[^.,;]{0,25}/); } artistEvidence = artistEvidence.trim().slice(0, 70); }
    const privacy = (p.srvPublish && p.srvPublish.privacyStatus) || null;
    const srcUrl = p._srvAudioUrl || p._srvLongVideoUrl || null; const title = srvfCleanText(p.title);
    const reason = String(p.srvTaskUid || '').startsWith('set-aside:') ? 'set_aside' : p.isTest ? 'test' : !title ? 'no_title' : !VID.test(String(yt || '')) ? 'not_uploaded'
      : (pub ? !pub.has(yt) : privacy === 'private') ? 'not_public' : !(sec > 0) ? 'unknown_duration' : sec < SRVF_MIX_CONFIG.minSongSec ? 'too_short' : !artist ? 'unknown_artist' : bad && bad.has(String(srcUrl)) ? 'media_unreachable' : null;
    const fgPkg = srvfCleanText(p.titleFinglish); const fgOk = fgPkg && !srvfFinglishCheck(fgPkg);
    out.push({
      pkgId: String(p.id), taskUid: p.srvTaskUid || null, title, finglish: fgOk ? fgPkg : srvfTransliterate(title), finglishAuto: !fgOk, artist, artistSource, ...(artistSuggestion ? { artistSuggestion, artistEvidence } : {}), mood: pm.mood || '',
      durationSec: sec, durationSource: useYt ? 'youtube' : (sec > 0 ? 'package' : 'unknown'), youtubeVideoId: yt, privacy: privacy || (pub ? 'public' : 'unknown'),
      audioSource: p._srvAudioUrl ? 'original-mp3' : 'long-video-aac', sourceUrl: srcUrl,
      cover: (p._srvAvatarChoice && p._srvAvatarChoice.id) ? { id: p._srvAvatarChoice.id, artist: p._srvAvatarChoice.artist || artist } : null,
      generatedAt: p.generatedAt || '', eligible: !reason, reason,
    });
  }
  return out.sort((a, b) => String(b.generatedAt).localeCompare(String(a.generatedAt)));
}
// Catalog summary per artist category (what the Mix builder shows and what the server records): published Long packages, how many are eligible, and why the rest are not.
export function srvfCatalogSummary(cands) {
  cands = (cands || []).filter((c) => c.reason !== 'not_built');                                   // a song that was never built is not a published song
  const mk = () => ({ published: 0, eligible: 0, reasons: {} }); const out = { female: mk(), male: mk(), duet: mk(), unknown: mk(), all: mk() };
  for (const c of cands || []) { if (c.reason === 'test' || c.reason === 'set_aside') continue; const k = out[c.artist] ? c.artist : 'unknown';
    for (const t of (k === 'unknown' ? [k] : [k, 'all'])) { out[t].published++; if (c.eligible) out[t].eligible++; else out[t].reasons[c.reason] = (out[t].reasons[c.reason] || 0) + 1; } }
  return out;
}
// ── source attachment (published YouTube songs that have no MMMOS package/source) ──
// A published song whose original audio MMMOS never kept is "Published — Source Required". An operator can LINK an audio file that already lives in MMMOS storage (or a newly uploaded original) to the YouTube video id — nothing is
// created in the packages table and the published video is never touched. The link is only valid when: the video is on the pinned channel and Public (production), the audio's real decoded length matches YouTube's (±3 s),
// and an artist category is verified (explicit package record, or confirmed by the operator with the evidence shown). A song is never matched to audio by title alone.
export const SRVF_ATTACH_TOLERANCE_SEC = 3;
export function srvfNormTitle(t) { return String(t || '').toLowerCase().replace(/[\u200c\u200d]/g, '').replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/[^\p{L}]/gu, ''); }
// The song's own title from a YouTube video title ("Silk Road Voices - X | Persian Deep House | دیدار تو" -> "دیدار تو"; "🌙 آسمان نیمه شب 🌙 آهنگ جدید" -> "آسمان نیمه شب").
export function srvfSongTitleFromYoutube(t) {
  const parts = String(t || '').split('|').map((x) => x.trim()).filter(Boolean); const fa = parts.filter((x) => /[\u0600-\u06FF]/.test(x)); let pick = (fa.length ? fa[fa.length - 1] : parts[0]) || '';
  pick = pick.replace(/[\p{Extended_Pictographic}\u200d\ufe0f]/gu, ' ').replace(/(^|\s)(آهنگ|ریمکس|ویدیو|عاشقانه|احساسی|شاد|جدید|دوئت|تک‌?خوان|Persian|Deep House|Love Song|SRV|Silk Road Voices)(?=[\s,،.]|$).*$/u, '').replace(/[^\p{L}\p{M}\p{N}\u200c\s'’-]/gu, ' ').replace(/\s+/g, ' ').trim();
  return pick || String(t || '').replace(/\s+/g, ' ').trim().slice(0, 80);
}
// Candidate MMMOS packages for a YouTube-only song, WITH the evidence shown to the operator. Title equality AND a generation→publication window; ambiguity (more than one package, or a package that fits another song as well) is reported, never resolved silently.
export function srvfSourceSuggestions(song, packages, { taskArtists = null, liveIds = null, claimedBy = null } = {}) {
  const nt = srvfNormTitle(srvfSongTitleFromYoutube(song.title)); if (!nt) return [];
  const out = []; for (const p of packages || []) {
    if (!p || p.engine !== 'SRV Farsi' || p.farsiMix || (p.srvShortOf && p.srvShortOf.longPkgId) || p.contentType === 'Short' || p.contentFormat === 'short' || /^Short/.test(String(p.contentType || ''))) continue;
    const yt = p._srvYtLongId || p.youtubeVideoId || p.youtube_video_id || (p.srvPublish && p.srvPublish.videoId) || null; if (yt && liveIds && liveIds.has(yt)) continue;               // already tied to a live channel video
    const pt = srvfNormTitle(String(p.title || '').split('|')[0].replace(/آهنگ.*$/, '')); if (!pt || !(pt === nt || nt.includes(pt) || pt.includes(nt))) continue;
    const lag = Math.round((Date.parse(song.publishedAt) - Date.parse(p.generatedAt)) / 864e5); if (!Number.isFinite(lag) || lag < -1 || lag > 30) continue;
    const pm = srvfParseMood(p.mood || ''); const pa = (String(p.artist || '').toLowerCase().match(/^(female|male|duet)$/) || [''])[0]; const ta = taskArtists && p.srvTaskUid && /^(female|male|duet)$/.test(String(taskArtists[p.srvTaskUid] || '')) ? taskArtists[p.srvTaskUid] : '';
    const artist = pa || pm.artist || ta || ''; const sp = String(p.sunoPrompt || '').toLowerCase(); const hasF = /\bfemale\b/.test(sp), hasM = /\bmale\b/.test(sp), hasD = /\bduet\b/.test(sp);
    out.push({ pkgId: String(p.id), title: srvfCleanText(p.title), generatedAt: p.generatedAt || '', lagDays: lag, deadYoutubeId: yt || null, artist, artistSource: pa ? 'package' : pm.artist ? 'mood' : ta ? 'task' : '', artistSuggestion: artist ? '' : (hasD || (hasF && hasM) ? 'duet' : hasF ? 'female' : hasM ? 'male' : ''), exact: pt === nt, sourceUrl: p._srvLongVideoUrl || p._srvAudioUrl || null, storedLong: p.hasStoredLong ? p.storedLongPath || null : null, recordedSec: Number(p._srvLongDurationSec || 0) || null, markedTest: !!p.isTest });
  }
  // exact title equality wins: containment ("X" inside "X and Y") is only used when nothing is exactly equal, and those suggestions are flagged fuzzy (never automatic, never marked unique)
  const exact = out.filter((x) => x.exact); return exact.length ? exact : out.map((x) => ({ ...x, fuzzy: true }));
}
export function srvfAttachmentCandidate(att, u, { channelId, accepts = ['public'], minSongSec = 120, pkg = null } = {}) {
  const title = srvfCleanText((att && att.title) || (pkg && pkg.title) || srvfSongTitleFromYoutube(u && u.title)) || (u && u.title) || att.youtubeVideoId; const fgPkg = pkg ? srvfCleanText(pkg.titleFinglish) : ''; const fgOk = fgPkg && !srvfFinglishCheck(fgPkg);
  const sec = u && u.durationSec ? Number(u.durationSec) : 0; const artist = /^(female|male|duet)$/.test(String(att && att.artist)) ? att.artist : '';
  const reason = !u ? 'not_found_on_youtube' : u.channelId !== channelId ? 'other_channel' : accepts.indexOf(u.privacyStatus) < 0 ? 'not_public_on_youtube' : !(sec >= minSongSec) ? 'too_short' : !att.sourceUrl ? 'source_required'
    : !(Number(att.measuredSec) > 0) || Math.abs(Number(att.measuredSec) - sec) > SRVF_ATTACH_TOLERANCE_SEC ? 'source_duration_mismatch' : !artist ? 'unknown_artist' : null;
  return { pkgId: 'src_' + att.youtubeVideoId, taskUid: null, title, finglish: fgOk ? fgPkg : srvfTransliterate(title), finglishAuto: !fgOk, artist, artistSource: 'attachment', mood: pkg ? (srvfParseMood(pkg.mood || '').mood || '') : '', durationSec: sec, durationSource: 'youtube', youtubeVideoId: att.youtubeVideoId, privacy: u ? u.privacyStatus : 'unknown',
    audioSource: 'attached-file', sourceUrl: att.sourceUrl || null, cover: pkg && pkg._srvAvatarChoice && pkg._srvAvatarChoice.id ? { id: pkg._srvAvatarChoice.id, artist: pkg._srvAvatarChoice.artist || artist } : null, generatedAt: (u && u.publishedAt) || att.attachedAt || '', eligible: !reason, reason, inMmmos: true, attached: true, attachedBy: att.attachedBy || null, attachedAt: att.attachedAt || null, attachedPackageId: att.packageId || null, attachKind: att.kind || 'attached', ...(u && u.publishedAt ? { publishedAt: u.publishedAt } : {}) };
}
// ── catalog states (CEO correction 2026-11-16) ──
// ready · source_unavailable (published, original audio cannot be used) · private (private / unlisted / unpublished / not on the channel) · not_built (never built into a Long) · needs_info (published with usable audio, but a detail such as the artist category is not recorded — never guessed)
export const SRVF_STATE_LABEL = Object.freeze({ ready: 'Published — ready to use', source_unavailable: 'Published — source audio unavailable', private: 'Private or unpublished', not_built: 'Not built', needs_info: 'Published — detail missing' });
export const SRVF_STATE_ORDER = Object.freeze(['ready', 'needs_info', 'source_unavailable', 'private', 'not_built']);
const SRVF_REASON_STATE = Object.freeze({ not_in_mmmos: 'source_unavailable', source_required: 'source_unavailable', media_unreachable: 'source_unavailable', source_duration_mismatch: 'source_unavailable', unknown_duration: 'source_unavailable',
  not_public: 'private', not_public_on_youtube: 'private', not_found_on_youtube: 'private', other_channel: 'private', not_uploaded: 'not_built', not_built: 'not_built', unknown_artist: 'needs_info', too_short: 'needs_info', no_title: 'needs_info' });
export function srvfCatalogState(c) { if (!c) return null; if (c.eligible && !c.reason) return 'ready'; return SRVF_REASON_STATE[c.reason] || 'source_unavailable'; }
export function srvfCatalogStateCounts(cands) { const out = { total: 0, ready: 0, source_unavailable: 0, private: 0, not_built: 0, needs_info: 0 }; for (const c of cands || []) { if (c.reason === 'test' || c.reason === 'set_aside') continue; out.total++; out[srvfCatalogState(c)]++; } return out; }
// Human text for every reason a published Long cannot be a Mix source (shown in the page; the server uses the same codes).
export const SRVF_REASON_TEXT = Object.freeze({ not_built: 'no finished Long video yet', set_aside: 'set aside', test: 'a test package', no_title: 'has no title', not_uploaded: 'not uploaded to YouTube', not_public: 'marked private in MMMOS', unknown_duration: 'its length is not recorded in MMMOS and YouTube could not provide it', too_short: 'too short to be a full song (under 2 minutes)', unknown_artist: 'its artist category (Female / Male / Duet) is not recorded', media_unreachable: 'its audio file cannot be read', not_public_on_youtube: 'not Public on YouTube (it is Private or Unlisted) — make it public in YouTube Studio first', not_found_on_youtube: 'not found on the SRV Farsi YouTube channel', other_channel: 'belongs to a different YouTube channel', not_in_mmmos: 'Published — Source Required: no original audio file is linked in MMMOS yet, so it cannot be mixed', source_required: 'Published — Source Required', source_duration_mismatch: 'the linked audio is not the same length as the YouTube video (it is a different recording)' });
// Filter by artist category and mood (only eligible songs unless includeIneligible).
export function srvfMixFilter(cands, { category = 'female', mood = '', includeIneligible = false } = {}) {
  const c = srvfCategory(category) || srvfCategory('female');
  return (cands || []).filter((x) => (includeIneligible || x.eligible) && c.artists.includes(x.artist) && (!mood || x.mood === mood));
}

// ── timeline ──
// Track i starts at sum(d_0..d_{i-1}) − i·crossfade. The active song (and the on-screen title/cover) changes at the MIDDLE of each crossfade — where the new song becomes the louder
// one — and that same second is the YouTube chapter timestamp (rounded down), so the video and the description always agree. The first chapter is 0:00 (YouTube requires it).
export function srvfClock(sec) {
  const s = Math.max(0, Math.floor(sec)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
}
// Unintended overlap (CEO order 2026-12-06 §8): the old fixed 6 s overlap let the next song start while the previous one still had music or a voice in its last seconds.
// The overlap now lasts only as long as the outgoing song's own measured fade-out; a song that simply stops gets a short, clean join.
export const SRVF_MIN_JOIN_SEC = 1.5;
// channels = decoded channel data, fs = sample rate, outSec = where the used part of the song ends. Returns how many seconds before outSec the song is already fading out (0 = it does not fade).
export function srvfTailFadeSec(channels, fs, outSec) {
  const w = Math.round(0.5 * fs), end = Math.min(channels[0].length, Math.round(outSec * fs)), rms = (s) => { let e = 0, c = 0; for (const ch of channels) for (let i = Math.max(0, s); i < Math.min(end, s + w); i++) { e += ch[i] * ch[i]; c++; } return Math.sqrt(e / Math.max(1, c)); };
  const ref = []; for (let s = end - 30 * fs; s + w <= end - 10 * fs; s += w) if (s >= 0) ref.push(rms(s));
  if (ref.length < 4) return 0; const refLvl = ref.sort((a, b) => a - b)[ref.length >> 1]; if (!(refLvl > 0)) return 0;
  const lim = refLvl * 0.5;                                                   // 6 dB under the song's own level
  let fadeStart = null; for (let s = end - 10 * fs; s + w <= end; s += w) { let all = true; for (let q = s; q + w <= end; q += w) if (rms(q) >= lim) { all = false; break; } if (all) { fadeStart = s; break; } }
  return fadeStart === null ? 0 : +Math.min(10, (end - fadeStart) / fs).toFixed(2);
}
// The join into the NEXT song: the whole natural fade up to the Mix's crossfade, never below the minimum; no fade = the minimum.
export function srvfJoinFromFade(fadeSec, crossfadeSec = SRVF_MIX_CONFIG.crossfadeSec) { return +Math.min(crossfadeSec, Math.max(SRVF_MIN_JOIN_SEC, fadeSec >= crossfadeSec * 0.8 ? crossfadeSec : Math.floor(fadeSec * 2) / 2)).toFixed(2); }
export function srvfMixTimeline(tracks, { crossfadeSec = SRVF_MIX_CONFIG.crossfadeSec } = {}) {
  const t = (tracks || []).map((x) => ({ ...x, durationSec: Number(x.durationSec) }));
  if (t.some((x) => !(x.durationSec > crossfadeSec * 2))) throw new Error('every track must be longer than two crossfades');
  let at = 0; const items = [];
  t.forEach((x, i) => {
    // a join is as long as the OUTGOING song's own ending allows (x.joinSec, measured: srvfJoinFromFade); without a measurement it is the Mix's crossfade
    const join = i === 0 ? 0 : Math.min(crossfadeSec, Math.max(SRVF_MIN_JOIN_SEC, Number.isFinite(x.joinSec) ? x.joinSec : crossfadeSec));
    const start = i === 0 ? 0 : at - join;
    const switchAt = i === 0 ? 0 : start + join / 2;                          // exact moment the highlighted title and the cover change
    const chapterSec = i === 0 ? 0 : Math.floor(switchAt);
    items.push({ index: i, joinSec: +join.toFixed(3), pkgId: x.pkgId, title: x.title, finglish: x.finglish || '', youtubeVideoId: x.youtubeVideoId || null, artist: x.artist || '', durationSec: x.durationSec, startSec: +start.toFixed(3), endSec: +(start + x.durationSec).toFixed(3),
      switchAtSec: +switchAt.toFixed(3), chapterSec, timestamp: srvfClock(chapterSec) });
    at = start + x.durationSec;
  });
  const totalSec = +at.toFixed(3);
  return { items, totalSec, totalLabel: srvfClock(Math.round(totalSec)), crossfadeSec };
}
// Which song is active at time t (video and chapters share this rule).
export function srvfActiveIndex(tl, t) { let a = 0; for (const it of tl.items) if (t >= it.switchAtSec) a = it.index; return a; }

// ── validation ──
// Blockers stop the Mix reaching final approval or publishing; warnings are shown but do not stop it.
export function srvfMixValidate(tl, { category = 'female', songs = [] } = {}, cfg = SRVF_MIX_CONFIG) {
  const problems = [], warnings = []; const items = tl.items, n = items.length; const c = srvfCategory(category);
  if (!c || c.id !== 'female') problems.push('Mixes are made from female-voice songs only');
  if (n < cfg.minTracks) problems.push(`at least ${cfg.minTracks} valid songs are needed (now ${n})`);
  if (n === 2) warnings.push('YouTube shows chapter markers only for videos with at least 3 timestamps — with two songs the tracklist is still listed in the description, but no chapter bar appears');
  const ids = items.map((x) => x.pkgId); if (new Set(ids).size !== ids.length) problems.push('a song is in the mix twice');
  const titles = items.map((x) => x.title.toLowerCase()); if (new Set(titles).size !== titles.length) problems.push('two songs have the same title');
  if (tl.totalSec > cfg.platformMaxSec) problems.push(`runtime ${tl.totalLabel} is above YouTube's ${srvfClock(cfg.platformMaxSec)} limit for one video`);
  else if (tl.totalSec > cfg.longBuildWarnSec) warnings.push(`runtime ${tl.totalLabel}: the video is rendered in real time, so the build needs this browser tab open for about ${tl.totalLabel}`);
  if (n && items[0].chapterSec !== 0) problems.push('the first chapter must start at 0:00');
  for (let i = 1; i < n; i++) if (items[i].chapterSec - items[i - 1].chapterSec < cfg.minChapterSec) problems.push(`chapter ${i + 1} is shorter than ${cfg.minChapterSec} s`);
  for (const s of songs) if (s.artist && s.artist !== 'female') problems.push(`"${s.title}" is a ${s.artist} song — Mixes are made from female-voice songs only`);
  for (const s of songs) { const fe = srvfFinglishCheck(s.finglish); if (fe) problems.push(`"${s.title}": ${fe}`); else if (s.finglishAuto && !s.finglishConfirmed) problems.push(`confirm the Finglish spelling of "${s.title}" (it is only an automatic draft)`); }
  return { ok: !problems.length, problems, warnings, totalSec: tl.totalSec };
}

// ── Finglish (Latin spelling of the Persian title; the video's tracklist shows ONLY this, never Persian script) ──
const EMOJI = /[\p{Extended_Pictographic}\uFE0F\u200D\u20E3]/gu;
export const srvfCleanText = (s) => String(s || '').replace(EMOJI, '').replace(/[\u200c\u200b]+/g, (m) => (m.includes('\u200c') ? '\u200c' : '')).replace(/\s+/g, ' ').trim();
const ARABIC_SCRIPT = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/;
// A usable Finglish spelling: not empty, no Persian/Arabic script, only Latin letters (diacritics allowed), digits, spaces and light punctuation.
export function srvfFinglishCheck(f) {
  const t = srvfCleanText(f); if (!t) return 'a Finglish (Latin) spelling of the title is required';
  if (ARABIC_SCRIPT.test(t)) return 'the Finglish spelling must not contain Persian script';
  if (!/^[\p{Script=Latin}0-9 '’\-–,.!?&()]+$/u.test(t)) return 'the Finglish spelling may only use Latin letters, digits and simple punctuation';
  return null;
}
// A DRAFT only (Persian omits short vowels, so no program can spell a title exactly): used when a package has no stored Finglish. It is always flagged for the VA to confirm or correct.
const FA = { 'ا': 'a', 'آ': 'â', 'ب': 'b', 'پ': 'p', 'ت': 't', 'ث': 's', 'ج': 'j', 'چ': 'ch', 'ح': 'h', 'خ': 'kh', 'د': 'd', 'ذ': 'z', 'ر': 'r', 'ز': 'z', 'ژ': 'zh', 'س': 's', 'ش': 'sh', 'ص': 's', 'ض': 'z', 'ط': 't', 'ظ': 'z', 'ع': '', 'غ': 'gh', 'ف': 'f', 'ق': 'gh', 'ک': 'k', 'ك': 'k', 'گ': 'g', 'ل': 'l', 'م': 'm', 'ن': 'n', 'ه': 'h', 'ۀ': 'e', 'ئ': '', 'ء': '', 'ً': '', 'ٔ': '' };
export function srvfTransliterate(fa) {
  const words = srvfCleanText(fa).split(' ').filter(Boolean); const out = [];
  for (const w of words) {
    const ch = [...w].filter((c) => c !== '\u200c' && !/[\u064B-\u0652]/.test(c)); let r = ''; const cons = (c) => c && c !== 'ا' && c !== 'و' && c !== 'ی' && c !== 'ي' && c !== 'آ' && FA[c] !== undefined;
    for (let i = 0; i < ch.length; i++) {
      const c = ch[i], prev = ch[i - 1], next = ch[i + 1];
      if (c === 'و') r += (i > 0 && cons(prev) && i < ch.length - 1) || (i > 0 && cons(prev) && i === ch.length - 1) ? 'u' : 'v';
      else if (c === 'ی' || c === 'ي') r += i > 0 && (cons(prev) || prev === 'ا') ? 'i' : 'y';
      else if (c === 'ه' && i === ch.length - 1 && i > 0 && cons(prev)) r += 'e';
      else if (c in FA) r += FA[c]; else if (/[A-Za-z0-9]/.test(c)) r += c;
      if (cons(c) && cons(next) && i < ch.length - 1 && c !== 'ه') r += 'e';
    }
    out.push(r);
  }
  return out.join(' ').replace(/\s+/g, ' ').trim().replace(/(^|\s)([a-zâ])/g, (m, a, b) => a + b.toUpperCase());
}

// ── title and metadata ──
// "Persian Deep House Mix December 2026 | گلچین دیپ هاوس فارسی" (Latin | Persian, as the video header reads it). The VA can still edit the title (≤ 100 characters).
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export function srvfMixTitle(category, mood, monthKey) {
  const m = /^(\d{4})-(\d\d)/.exec(String(monthKey || new Date().toISOString().slice(0, 7)));
  const when = m ? ' ' + MONTHS[Number(m[2]) - 1] + ' ' + m[1] : '';
  const variants = [`Persian Deep House Mix${when} | گلچین دیپ هاوس فارسی`, `Persian Deep House Mix${when}`, 'Persian Deep House Mix'];
  return variants.find((v) => v.length <= 100) || variants[variants.length - 1];
}
// Artist-category words never appear on the artwork: strip them from any title that is drawn on a cover/thumbnail (older saved titles may still contain them).
export const srvfStripCategoryWords = (t) => String(t || '').replace(/\b(All Artists|Female|Male|Duet)\b[\s:·-]*/gi, '').replace(/\s{2,}/g, ' ').trim();
export function srvfTitleCheck(title) { const t = String(title || '').trim(); return !t ? 'a title is required' : t.length > 100 ? `the title is ${t.length} characters (YouTube allows 100)` : /[<>]/.test(t) ? 'the title cannot contain < or >' : null; }
export function srvfMixDescription({ title }, tl) {
  const mins = Math.round(tl.totalSec / 60); const lines = [];
  lines.push(`گلچین دیپ هاوس فارسی — ${tl.items.length} آهنگ، ${mins} دقیقه موسیقی`);
  lines.push(`${tl.items.length} Persian Deep House songs from Silk Road Voices in one ${mins}-minute mix, for night drives and quiet hours.`);
  lines.push(''); lines.push('Tracklist');
  // CEO correction 2026-11-17: each chapter line starts with the timestamp followed by the LATIN title (Finglish), then the Persian title. A line that begins with Latin text stays left-to-right, so the timestamp is the first
  // thing on every line in YouTube Studio and on the watch page (a Persian-first line was displayed right-to-left with the timestamp pushed to the far end).
  for (const x of tl.items) lines.push(`${x.timestamp} ${x.finglish ? x.finglish + ' — ' + x.title : x.title}`);
  lines.push(''); lines.push('Full songs');
  for (const x of tl.items) if (x.youtubeVideoId) lines.push(`${x.finglish || x.title} — https://youtu.be/${x.youtubeVideoId}`);
  lines.push(''); lines.push('Subscribe to Silk Road Voices for a new Persian song every week.'); lines.push(SRVF_AI_DISCLOSURE);
  lines.push('#PersianDeepHouse #SilkRoadVoices #DeepHouseMix #دیپ_هاوس_فارسی');
  return lines.join('\n');
}
// YouTube's own chapter rules, checked against the description that is about to be uploaded: the first timestamp is 0:00 and sits at the START of its line, timestamps ascend, every chapter lasts at least 10 s, and
// there are at least three (YouTube draws the chapter bar from three). `items` is the timeline of the file that was actually built; each chapter must be the item's own timestamp, in order.
export function srvfChapterCheck(description, items) {
  const problems = [], warnings = []; const rows = []; const re = /^((?:\d{1,2}:)?\d{1,2}:\d{2})\s+(\S.*)$/;
  for (const raw of String(description || '').split('\n')) { const m = re.exec(raw); if (m) { const p = m[1].split(':').map(Number); rows.push({ at: p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1], ts: m[1], title: m[2] }); } }
  if (!rows.length) problems.push('no chapter lines (a timestamp at the start of a line) in the description');
  if (rows.length && rows[0].at !== 0) problems.push('the first chapter must be 0:00');
  for (let i = 1; i < rows.length; i++) { if (!(rows[i].at > rows[i - 1].at)) problems.push(`chapter ${i + 1} does not come after chapter ${i}`); else if (rows[i].at - rows[i - 1].at < 10) problems.push(`chapter ${i + 1} is shorter than 10 s`); }
  if (items) { if (rows.length !== items.length) problems.push(`${rows.length} chapter lines for ${items.length} songs`); else items.forEach((x, i) => { if (rows[i].ts !== x.timestamp) problems.push(`chapter ${i + 1} says ${rows[i].ts} but the song starts at ${x.timestamp}`); }); }
  if (rows.length === 2) warnings.push('YouTube draws the chapter bar only from three timestamps'); else if (rows.length < 2 && rows.length) warnings.push('YouTube draws the chapter bar only from three timestamps');
  return { ok: !problems.length, problems, warnings, chapters: rows };
}
export function srvfMixTags(_choice, tl) {
  const base = ['Silk Road Voices', 'Persian Deep House', 'Persian Deep House mix', 'Farsi deep house', 'Persian music', 'Farsi songs', 'دیپ هاوس فارسی', 'گلچین آهنگ فارسی'];
  const all = base.concat(tl.items.flatMap((x) => [x.title, x.finglish].filter(Boolean))).filter((v, i, a) => a.indexOf(v) === i);
  const out = []; let len = 0; for (const t of all) { if (len + t.length + 1 > 450) break; out.push(t); len += t.length + 1; } return out;
}
// Every source song with its package, task, YouTube id and audio source — kept on the Mix package forever; the source records themselves are never modified.
export function srvfMixLineage(tl, cands) {
  const by = new Map((cands || []).map((e) => [e.pkgId, e]));
  return tl.items.map((x) => { const e = by.get(x.pkgId) || {}; return { order: x.index + 1, pkgId: x.pkgId, taskUid: e.taskUid || null, title: x.title, youtubeVideoId: e.youtubeVideoId || null, audioSource: e.audioSource || null, artist: x.artist, startSec: x.startSec, switchAtSec: x.switchAtSec }; });
}
// Duplicate protection: month + category + mood + the ordered source packages. The same Mix always gives the same key.
export function srvfMixKey(monthKey, category, mood, tl) {
  const s = 'srvfmix|' + monthKey + '|' + category + '|' + mood + '|' + tl.items.map((x) => x.pkgId).join(','); let h1 = 0x811c9dc5, h2 = 5381;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619) >>> 0; h2 = ((h2 << 5) + h2 + c) >>> 0; }
  return 'fmix_' + String(monthKey).replace('-', '') + '_' + h1.toString(36) + h2.toString(36);
}

// ── a song's own published thumbnail as its cover (older songs without a library cover) ──
// Those 16:9 thumbnails carry the Persian title, the Latin title and the brand on ONE side and the portrait on the other. A centred square crop shows half of the title text on the cover. The portrait side is the side
// with the photograph's texture (the other side is a smooth gradient with a few thin text strokes); the cover is the square taken from the middle of that half. `gray` is a w×h array of 0-255 luminance values.
export function srvfPortraitSide(gray, w, h) {
  let l = 0, r = 0, nl = 0, nr = 0; for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) { const i = y * w + x, g = Math.abs(gray[i + 1] - gray[i]) + Math.abs(gray[i + w] - gray[i]); if (x < w / 2) { l += g; nl++; } else { r += g; nr++; } }
  const L = l / Math.max(1, nl), R = r / Math.max(1, nr); return { side: L > R ? 'left' : 'right', left: +L.toFixed(2), right: +R.toFixed(2), ratio: +(Math.max(L, R) / Math.max(0.01, Math.min(L, R))).toFixed(2) };
}
export function srvfPortraitCrop(iw, ih, side) { const s = Math.min(iw / 2, ih); const sx = side === 'left' ? 0 : iw - s; const sy = Math.min(ih - s, Math.max(0, ih * 0.04)); return { sx, sy, sw: s, sh: s }; }

// ── backgrounds and cover ──
// Approved procedural backgrounds (no external assets) plus any image from the SRV Farsi cover libraries ("cover:<avatarId>", blurred and darkened). Saved with the Mix package.
export const SRVF_BACKGROUND_IDS = Object.freeze(['ice', 'night-gold', 'teal-dusk', 'rose-dusk', 'midnight', 'emerald']);
export const srvfBackgroundValid = (id) => SRVF_BACKGROUND_IDS.includes(id) || /^cover:[a-z]+_\d{2}$|^cover:up_f_[a-z0-9_]+$/.test(String(id || ''));
// The package record stored with the Mix (everything needed to rebuild it exactly).
export function srvfMixRecord({ category, mood, title, tracks, tl, background = 'ice', thumbCover = null, monthKey, at = new Date().toISOString() }, cands = []) {
  const validation = srvfMixValidate(tl, { category, mood, songs: tracks });
  return { version: 'srvf-mix-1', category, mood, title: String(title || '').trim() || srvfMixTitle(category, mood, monthKey || at.slice(0, 7)), background: srvfBackgroundValid(background) ? background : 'ice',
    thumbCover: thumbCover || (tracks[0] && tracks[0].cover) || null, tracks: tracks.map((x) => ({ pkgId: x.pkgId, title: x.title, finglish: x.finglish || '', finglishAuto: !!x.finglishAuto, finglishConfirmed: !!x.finglishConfirmed, artist: x.artist, durationSec: x.durationSec, youtubeVideoId: x.youtubeVideoId || null, cover: x.cover || null, audioSource: x.audioSource, sourceUrl: x.sourceUrl })),
    runtimeSec: tl.totalSec, validation: { ok: validation.ok, problems: validation.problems, warnings: validation.warnings }, lineage: srvfMixLineage(tl, cands), key: srvfMixKey(monthKey || at.slice(0, 7), category, mood, tl), savedAt: at };
}
