// Silk Road Voices production standard (CEO order 2026-11-30). PURE: no network, database or clock.
// ONE definition for the business configuration, titles, descriptions, hashtags, tags, release days and the objective package
// checks; used by the page (through the byte-identical copy in public/srv-farsi/lib/) and by the server.
// Silk Road Voices only: nothing here is used by SRV Studio, and nothing here imports SRV Studio.
// The numbers come from the benchmark study of 2026-11-30 (research only; nothing is copied).

// A video built with this stamp (pkg.srvRender.standard) uses the current Silk Road Voices presentation.
export const SRVF_STANDARD = 'silk-road-2';
export const SRVF_CHANNEL_ID = 'UCCUa5BLzGh2eRBoqqWBCK_g';
export const SRVF_CHANNEL_NAME = 'Silk Road Voices';
export const SRVF_ARTIST = 'Female';
export const SRVF_GENRE = 'Persian Deep House';
export const SRVF_LANGUAGE = 'Persian (Farsi)';
export const SRVF_AI_DISCLOSURE = 'Music, vocals and visuals in this video are AI-generated and edited by Silk Road Voices.';

export const SRVF_TARGETS = Object.freeze({
  bpm: Object.freeze({ min: 118, max: 122, preferred: 120 }),
  durationSec: Object.freeze({ min: 180, max: 270 }),
  vocalEntryMaxSec: 20,
  sunoStyleMax: 1000,
  sungLines: Object.freeze({ min: 16, max: 40 }),
  wordsPerLineMax: 12,
});

export const SRVF_EXCLUDE_STYLES = 'male vocal, duet, rap, spoken word, EDM drop, festival, techno, trance, harsh synths, autotune, robotic vocal';

// ── text helpers ────────────────────────────────────────────────────────────
const EMOJI_RX = /[\p{Extended_Pictographic}\p{Emoji_Presentation}️‍⃣]/gu;
const FA_RX = /[ء-ۿ]/;
const LATIN_RX = /[A-Za-z]/;
export const srvfHasPersian = (s) => FA_RX.test(String(s || ''));
// The song name alone: no emoji, no decoration, no suffix written by hand. ZWNJ (U+200C) is part of Persian spelling and stays.
export function srvfSongName(title) {
  return String(title || '')
    .replace(EMOJI_RX, '')
    .replace(/\s*[|·—–].*$/, '')
    .replace(/[<>«»"“”'*#_~]+/g, ' ')
    .replace(/^[\s\-:.،]+|[\s\-:.،]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
// Latin transliteration: plain words only.
export function srvfFinglish(s) {
  return String(s || '').replace(EMOJI_RX, '').replace(/[^A-Za-z0-9' -]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
}
export function srvfNormFa(s) {
  return String(s || '')
    .replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/[ۀة]/g, 'ه').replace(/[أإآ]/g, 'ا')
    .replace(/[ً-ٰٟ]/g, '')
    .replace(/‌/g, ' ')
    .replace(/[^ء-ۿA-Za-z0-9\s]/g, ' ')
    .replace(/[،؛؟۔]/g, ' ')
    .replace(/\s+/g, ' ').trim().toLowerCase();
}
const clean = (s) => String(s || '').replace(/[<>]/g, '').replace(/\r\n/g, '\n').trim();

// Sections of a lyric sheet: [{ tag, lines }]. Lines before the first tag are kept under tag ''.
export function srvfSections(lyrics) {
  const out = [];
  let cur = { tag: '', lines: [] };
  for (const raw of clean(lyrics).split('\n')) {
    const l = raw.trim();
    const m = l.match(/^[[(]\s*([^\])]+?)\s*[\])]$/);
    if (m) { if (cur.tag || cur.lines.length) out.push(cur); cur = { tag: m[1].toLowerCase(), lines: [] }; continue; }
    if (l) cur.lines.push(l);
  }
  if (cur.tag || cur.lines.length) out.push(cur);
  return out;
}
export const srvfSungLines = (lyrics) => srvfSections(lyrics).flatMap((s) => s.lines).filter((l) => srvfHasPersian(l));
// The lyric sheet as printed in a description: stanzas without section tags.
export function srvfLyricsForDescription(lyrics) {
  return srvfSections(lyrics).map((s) => s.lines.filter((l) => srvfHasPersian(l)).join('\n')).filter(Boolean).join('\n\n');
}

// ── titles ──────────────────────────────────────────────────────────────────
// Long:  "Silk Road Voices - {Finglish} | Persian Deep House | {فارسی}"
// Short: "{فارسی} | تیزر آهنگ جدید | Silk Road Voices #Shorts"
export function srvfTitle(format, { name, finglish, test = false, max = 100 } = {}) {
  const fa = srvfSongName(name) || 'آهنگ تازه';
  const fg = srvfFinglish(finglish);
  const pre = test ? '[TEST] ' : '';
  const variants = format === 'short'
    ? [fa + ' | تیزر آهنگ جدید | Silk Road Voices #Shorts', fa + ' | Silk Road Voices #Shorts', fa + ' #Shorts']
    : [fg ? 'Silk Road Voices - ' + fg + ' | Persian Deep House | ' + fa : 'Silk Road Voices | Persian Deep House | ' + fa,
      fg ? fg + ' | Persian Deep House | ' + fa : 'Persian Deep House | ' + fa,
      fa + ' | Persian Deep House', fa];
  for (const v of variants) if ((pre + v).length <= max) return pre + v;
  return (pre + fa).slice(0, max);
}

// ── hashtags and tags ───────────────────────────────────────────────────────
const hashWord = (s) => { const w = String(s || '').replace(EMOJI_RX, '').replace(/[‌\s\-]+/g, '_').replace(/[^\p{L}\p{N}_]/gu, '').replace(/^_+|_+$/g, ''); return w ? '#' + w : ''; };
export function srvfHashtags(format, { name, finglish } = {}) {
  const roman = srvfFinglish(finglish).split(/[\s-]+/).map((w) => w.replace(/[^A-Za-z0-9]/g, '')).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join('');
  const base = [roman ? '#' + roman : '', hashWord(srvfSongName(name)), '#SilkRoadVoices', '#PersianDeepHouse'];
  const out = base.concat(format === 'short' ? ['#Shorts'] : []).filter(Boolean);
  return out.filter((t, i) => out.findIndex((x) => x.toLowerCase() === t.toLowerCase()) === i);
}
const TAG_BASE = Object.freeze(['Persian Deep House', 'Farsi Deep House', 'Silk Road Voices', 'دیپ هاوس فارسی', 'آهنگ فارسی', 'آهنگ جدید فارسی', 'موزیک دیپ هاوس',
  'Persian music', 'Iranian deep house', 'Farsi song', 'Persian love song', 'female Persian vocal', 'night drive music']);
// YouTube allows 500 characters of tags in total; a tag with a space counts two extra (it is quoted).
export function srvfTags({ name, finglish } = {}) {
  const fa = srvfSongName(name), fg = srvfFinglish(finglish);
  const list = [fg, fa, fg && fg + ' Silk Road Voices', fa && 'آهنگ ' + fa, ...TAG_BASE].filter(Boolean);
  const out = []; let used = 0;
  for (const t of list) {
    const cost = t.length + (/\s/.test(t) ? 2 : 0) + 1;
    if (t.length > 60 || used + cost > 480 || out.some((x) => x.toLowerCase() === t.toLowerCase())) continue;
    out.push(t); used += cost;
  }
  return out;
}

// ── descriptions ────────────────────────────────────────────────────────────
const CHANNEL_LINK = 'https://www.youtube.com/channel/' + SRVF_CHANNEL_ID;
export const SRVF_DEFAULT_INTRO = 'An original Persian Deep House song by Silk Road Voices: a soft female vocal in Farsi over warm piano and rolling bass, for night drives and quiet hours.';

export function srvfDescription(format, { name, finglish, intro, lyrics, longVideoId } = {}) {
  const fa = srvfSongName(name), fg = srvfFinglish(finglish);
  const head = [fg, fa].filter(Boolean).join(' | ') + ' - ' + SRVF_GENRE;
  const tags = srvfHashtags(format, { name, finglish }).join(' ');
  if (format === 'short') {
    const full = /^[A-Za-z0-9_-]{11}$/.test(String(longVideoId || '')) ? 'https://youtu.be/' + longVideoId : CHANNEL_LINK;
    return [head, 'آهنگ کامل در کانال Silk Road Voices\nThe full song: ' + full, SRVF_AI_DISCLOSURE, tags].join('\n\n');
  }
  const body = srvfLyricsForDescription(lyrics);
  const parts = [head, clean(intro) || SRVF_DEFAULT_INTRO, 'Subscribe for a new Persian song:\n' + CHANNEL_LINK];
  const tail = [SRVF_AI_DISCLOSURE, tags];
  if (body) {
    const room = 4900 - [...parts, ...tail].join('\n\n').length - 40;
    parts.push('متن آهنگ | Lyrics\n\n' + (body.length > room ? body.slice(0, Math.max(0, body.lastIndexOf('\n', room))) : body));
  }
  return [...parts, ...tail].join('\n\n');
}
// A description typed by an authorized editor is used as written; the AI disclosure and the standard hashtags are never lost.
export function srvfFinalDescription(format, edited, fields) {
  const t = clean(edited);
  if (!t) return srvfDescription(format, fields);
  const tail = [];
  if (!/AI[- ]generated/i.test(t)) tail.push(SRVF_AI_DISCLOSURE);
  if (!/(^|\s)#[\p{L}\p{N}_]+/u.test(t)) tail.push(srvfHashtags(format, fields).join(' '));
  const end = tail.length ? '\n\n' + tail.join('\n\n') : '';
  return t.slice(0, 5000 - end.length).trim() + end;
}
// Everything YouTube receives for one song, built from the saved package fields only (so a changed song can never keep old text).
export function srvfPublishMeta(format, pkg, { test = false, longVideoId = null } = {}) {
  const f = format === 'short' ? 'short' : 'long';
  const fields = { name: pkg && pkg.title, finglish: pkg && pkg.titleFinglish, intro: pkg && pkg.srvIntro, lyrics: pkg && pkg.lyrics, longVideoId };
  return {
    title: srvfTitle(f, { ...fields, test }),
    description: srvfFinalDescription(f, pkg && pkg.srvDescriptionEdit, fields),
    tags: srvfTags(fields),
    categoryId: '10',
    privacyStatus: 'private',
    madeForKids: false,
    containsSyntheticMedia: true,
  };
}

// ── objective package checks ────────────────────────────────────────────────
// Only things that can be measured on text. Whether the song is good is decided by the VA's review and a listening human.
const ARTIST_IMITATE_RX = /\b(in the style of|sounds like|similar to|inspired by|cover of|reminiscent of|farsi lyrics)\b/i;
const FORMAL_FORMS = ['می دانم', 'نمی دانم', 'می دانی', 'می خواهم', 'نمی خواهم', 'می خواهی', 'می توانم', 'نمی توانم', 'می توانی', 'می شوم', 'نمی شود', 'می دانستم', 'ایستاده است', 'گشته است', 'می باشد'];

export function srvfCheckPackage(pkg, { memory = null } = {}) {
  const errors = [], warnings = [];
  const p = pkg || {};
  const rawTitle = String(p.title || '').trim(), name = srvfSongName(rawTitle);
  if (!name || !srvfHasPersian(name)) errors.push('The song title must be Persian.');
  if (rawTitle !== name) errors.push('The title may not carry emoji, symbols or a suffix: write the song name alone.');
  if (LATIN_RX.test(name)) errors.push('The Persian title may not contain Latin letters.');
  if (name && name.split(/\s+/).length > 6) errors.push('The title is longer than 6 words.');
  if (!srvfFinglish(p.titleFinglish)) errors.push('The Latin spelling of the title is missing.');

  const secs = srvfSections(p.lyrics), sung = srvfSungLines(p.lyrics);
  const tags = secs.map((s) => s.tag);
  const verses = secs.filter((s) => /^verse/.test(s.tag) && s.lines.length);
  const choruses = secs.filter((s) => /chorus/.test(s.tag) && !/pre/.test(s.tag));
  if (verses.length < 2) errors.push('The lyrics need at least two verses, tagged [Verse 1] and [Verse 2].');
  if (choruses.length < 2) errors.push('The chorus must be written out at least twice, tagged [Chorus] / [Final Chorus].');
  if (tags.some((t) => /\b(male|duet|both|rap)\b/.test(t))) errors.push('Silk Road Voices is a female solo voice: remove male, duet or rap tags.');
  if (sung.length < SRVF_TARGETS.sungLines.min) errors.push('Too few sung lines (' + sung.length + ', at least ' + SRVF_TARGETS.sungLines.min + ').');
  if (sung.length > SRVF_TARGETS.sungLines.max) errors.push('Too many sung lines (' + sung.length + ', at most ' + SRVF_TARGETS.sungLines.max + ').');
  const long = sung.filter((l) => l.split(/\s+/).length > SRVF_TARGETS.wordsPerLineMax);
  if (long.length) errors.push(long.length + ' line(s) are too long to sing (more than ' + SRVF_TARGETS.wordsPerLineMax + ' words).');
  if (secs.some((s) => s.lines.some((l) => LATIN_RX.test(l)))) errors.push('Lyric lines must be in Persian script only.');
  if (EMOJI_RX.test(String(p.lyrics || ''))) errors.push('The lyrics may not contain emoji.');
  EMOJI_RX.lastIndex = 0;

  const hook = srvfNormFa(p.hook);
  if (!hook) errors.push('The hook line is missing.');
  else if (!choruses.some((c) => srvfNormFa(c.lines.join(' ')).includes(hook))) errors.push('The hook line is not sung in the chorus.');

  const style = String(p.sunoPrompt || '');
  if (!style) errors.push('The Suno style prompt is missing.');
  if (style.length > SRVF_TARGETS.sunoStyleMax) errors.push('The Suno style prompt is ' + style.length + ' characters (limit ' + SRVF_TARGETS.sunoStyleMax + ').');
  if (style && !/\bfemale\b/i.test(style)) errors.push('The Suno style prompt must name a female vocal.');
  if (/(^|[^a-z])(male|duet)([^a-z]|$)/i.test(style)) errors.push('The Suno style prompt may not mention a male voice or a duet.');
  if (style && !/persian|farsi/i.test(style)) errors.push('The Suno style prompt must say Persian.');
  if (style && !/deep house/i.test(style)) errors.push('The Suno style prompt must say deep house.');
  const bpm = style.match(/(\d{2,3})\s*bpm/i);
  if (style && !bpm) errors.push('The Suno style prompt must give the tempo in BPM.');
  else if (bpm && (Number(bpm[1]) < SRVF_TARGETS.bpm.min || Number(bpm[1]) > SRVF_TARGETS.bpm.max)) errors.push('The tempo must be ' + SRVF_TARGETS.bpm.min + '-' + SRVF_TARGETS.bpm.max + ' BPM.');
  if (ARTIST_IMITATE_RX.test(style)) errors.push('The Suno style prompt may not ask to imitate an artist or a channel.');

  const short = sung.filter((l) => l.split(/\s+/).length > 9).length;
  if (short > Math.ceil(sung.length * 0.3)) warnings.push('Many lines are long; recent benchmark songs use short lines (about 4-7 words).');
  const norm = ' ' + srvfNormFa(sung.join(' ')) + ' ';
  const formal = FORMAL_FORMS.filter((f) => norm.includes(' ' + f + ' ') || norm.includes(' ' + f.replace(/\s/g, '') + ' '));
  if (formal.length >= 3) warnings.push('The language reads formal (' + formal.slice(0, 3).join('، ') + '). Songs here are written as people speak.');
  const lines = sung.map(srvfNormFa);
  if (lines.length && new Set(lines).size === lines.length) warnings.push('No line repeats. A chorus normally repeats.');

  if (memory) {
    const titles = (memory.title || []).map((t) => srvfNormFa(srvfSongName(t))).filter(Boolean);
    if (name && titles.includes(srvfNormFa(name))) errors.push('This title has already been used.');
    const hooks = (memory.hook || []).map(srvfNormFa).filter(Boolean);
    if (hook && hooks.includes(hook)) errors.push('This hook line has already been used.');
  }
  return { ok: errors.length === 0, errors, warnings };
}

// ── release days (planning only: uploads stay private, nothing is scheduled on YouTube) ──
export const SRVF_RELEASE_DAYS = Object.freeze({
  long: Object.freeze({ weekday: 5, time: '09:00', status: 'existing' }),      // Friday
  short: Object.freeze({ weekday: 6, time: '09:00', status: 'existing' }),     // Saturday, after its Long
  mix: Object.freeze({ weekOfMonth: 1, weekday: 0, time: '12:00', tz: 'America/New_York', status: 'approved' }), // first Sunday of the month (CEO 2026-11-30)
});

// A published video keeps the presentation it was published with; everything else is built to the current standard.
export function srvfPresentation(task, pkg) {
  if (pkg && (pkg.srvPublish || pkg._srvYtLongId || pkg._srvYtShortId) && !(pkg.srvRender && pkg.srvRender.standard === SRVF_STANDARD)) return 'legacy';
  return 'current';
}

// ── playlists ──
// Shorts go to the channel's existing Shorts playlist. Longs go to one Persian Deep House playlist, whose id is configuration
// (app_settings.srv_farsi_publishing.longPlaylistId): without it a Long is uploaded and the missing playlist is reported.
export const SRVF_PLAYLISTS = Object.freeze({
  long: Object.freeze({ title: 'Silk Road Voices | Persian Deep House' }),
  short: Object.freeze({ id: 'PL64rNOGmVdtIM7hfzvb6U9yNPZncyf7Bh', title: 'Silk Road Voices |Shorts' }),
});
export function srvfPlaylistTargets(keys, config) {
  const out = [], seen = new Set();
  for (const k of Array.isArray(keys) ? keys : []) {
    if (k !== 'long' && k !== 'short') continue;
    const id = k === 'short' ? SRVF_PLAYLISTS.short.id : String((config && config.longPlaylistId) || '');
    const t = { key: k, title: SRVF_PLAYLISTS[k].title, id: /^PL[A-Za-z0-9_-]{10,}$/.test(id) ? id : null };
    if (!seen.has(k)) { seen.add(k); out.push(t); }
  }
  return out;
}

// What YouTube reports for the uploaded video, against what was sent. `video` = a videos.list item (snippet, status).
export function srvfCompareUpload(video, expected) {
  if (!video || !video.snippet || !video.status) return { checked: false, error: 'video_not_readable' };
  const s = video.snippet, st = video.status;
  const text = (x) => String(x || '').replace(/\r\n/g, '\n').trim();
  const tags = (x) => (Array.isArray(x) ? x : []).map((v) => String(v).toLowerCase()).sort().join('|');
  const checks = {
    channel: s.channelId === SRVF_CHANNEL_ID,
    title: s.title === expected.title,
    description: text(s.description) === text(expected.description),
    tags: tags(s.tags) === tags(expected.tags),
    category: String(s.categoryId) === String(expected.categoryId),
    privacy: st.privacyStatus === 'private' && !st.publishAt,
    audience: st.selfDeclaredMadeForKids === undefined ? null : st.selfDeclaredMadeForKids === false,
    syntheticMedia: st.containsSyntheticMedia === undefined ? null : st.containsSyntheticMedia === true,
  };
  const failed = Object.keys(checks).filter((k) => checks[k] === false), unreported = Object.keys(checks).filter((k) => checks[k] === null);
  return { checked: true, ok: !failed.length && !unreported.length, failed, unreported };
}
