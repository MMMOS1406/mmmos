// SRV Studio publishing and presentation standard (CEO order 2026-11-30). PURE: no network, database or clock.
// ONE definition for titles, descriptions, hashtags and the presentation version, used by the page (through the byte-identical copy in
// public/srv-studio-v2/lib/) and by the server. SRV Studio only: nothing here is used by Silk Road Voices.

// A video built with this stamp (pkg.srvRender.standard) has the clean cinematic presentation: no text, wordmark or end card on the picture.
export const SRV_STUDIO_STANDARD = 'studio-clean-1';

export const SRV_STUDIO_TITLE_SUFFIX = Object.freeze({
  long: ' — Emotional Deep House | Night Drive',
  short: ' — Night Drive Deep House #Shorts',
  mix: ' — Emotional Deep House Mix | Night Drive',
});

export const SRV_STUDIO_AI_DISCLOSURE = 'Music, vocals and visuals are AI-generated and creatively produced by SRV Studio.';

export const SRV_STUDIO_HASHTAGS = Object.freeze({
  long: Object.freeze(['#deephouse', '#nightdrive', '#emotional', '#srvstudio']),
  short: Object.freeze(['#deephouse', '#nightdrive', '#emotional', '#srvstudio', '#shorts']),
  mix: Object.freeze(['#deephouse', '#nightdrive', '#deephousemix', '#srvstudio']),
});

const BODY = Object.freeze({
  long: [
    'Welcome to SRV Studio — music for the moments when words are not enough.',
    'Discover emotional deep house created for late-night drives, quiet evenings and the feelings that stay with us long after the music ends.',
    'Our sound brings together atmospheric melodies, deep rhythms and expressive vocals, creating a space to escape, reflect and feel.',
    '🎧 Subscribe for more emotional deep house and night-drive music.\n🔔 Turn on notifications for new releases.\n💬 Tell us what this music makes you feel.',
  ],
  short: [
    'Emotional deep house for late-night drives and quiet moments.',
    '🎧 Full song on the SRV Studio channel. Subscribe for more.',
  ],
  mix: [
    'Welcome to SRV Studio — an extended mix of emotional deep house for late-night drives and quiet evenings.',
    '🎧 Subscribe for more emotional deep house and night-drive music.\n💬 Tell us which song stays with you.',
  ],
});

const fmt = (f) => (f === 'short' || f === 'mix' ? f : 'long');
export const srvStudioHashtags = (format) => SRV_STUDIO_HASHTAGS[fmt(format)].slice();
export const srvStudioBodyParagraphs = (format) => BODY[fmt(format)].slice();

// The approved permanent description of a format (Long: the CEO's text of 2026-11-30, verbatim).
export function srvStudioDescription(format) {
  const f = fmt(format);
  return [...BODY[f], SRV_STUDIO_AI_DISCLOSURE, SRV_STUDIO_HASHTAGS[f].join(' ')].join('\n\n');
}

// A description typed by an authorized editor is used as written; the AI disclosure and at least the standard hashtags are never lost.
export function srvStudioFinalDescription(format, edited) {
  let t = String(edited || '').replace(/[<>]/g, '').replace(/\r\n/g, '\n').trim();
  if (!t) return srvStudioDescription(format);
  const tail = [];
  if (!/AI[- ]generated/i.test(t)) tail.push(SRV_STUDIO_AI_DISCLOSURE);
  if (!/(^|\s)#[\p{L}\p{N}_]+/u.test(t)) tail.push(SRV_STUDIO_HASHTAGS[fmt(format)].join(' '));
  const end = tail.length ? '\n\n' + tail.join('\n\n') : '';
  return t.slice(0, 5000 - end.length).trim() + end;
}

// The hashtags actually present in a description (what YouTube shows), in order, without duplicates.
export function srvStudioHashtagsIn(text) {
  const seen = new Set(), out = [];
  for (const m of String(text || '').match(/#[\p{L}\p{N}_]+/gu) || []) { const k = m.toLowerCase(); if (!seen.has(k)) { seen.add(k); out.push(m); } }
  return out;
}

// The song name alone: a title already written with a suffix (by hand or an older package) is not suffixed twice.
export function srvStudioSongName(title) {
  return String(title || '')
    .replace(/\s*(—|–|-)\s*(Emotional Deep House( Mix)?|Night Drive Deep House)\b.*$/i, '')
    .replace(/\s+/g, ' ').trim();
}

// "{Song Name} — Emotional Deep House | Night Drive". Over 100 characters the descriptor is shortened before the song name ever is.
export function srvStudioTitle(format, name, { test = false, max = 100 } = {}) {
  const f = fmt(format);
  const T = srvStudioSongName(name) || 'Untitled';
  const pre = test ? '[TEST] ' : '';
  const variants = f === 'short' ? [T + SRV_STUDIO_TITLE_SUFFIX.short, T + ' #Shorts', T]
    : f === 'mix' ? [T + SRV_STUDIO_TITLE_SUFFIX.mix, T + ' — Emotional Deep House Mix', T]
      : [T + SRV_STUDIO_TITLE_SUFFIX.long, T + ' — Emotional Deep House', T];
  for (const v of variants) if ((pre + v).length <= max) return pre + v;
  const room = max - pre.length - 1;
  let cut = T.slice(0, room); const sp = cut.lastIndexOf(' '); if (sp > room * 0.6) cut = cut.slice(0, sp);
  return pre + cut.trim() + '…';
}

// Which presentation a production gets. A production task that carries a running test keeps the presentation the test was started with
// (nothing about a test changes silently), and a video that was already published keeps what it was published with.
export function srvStudioPresentation(task, pkg) {
  if (task && task.experiment) return 'legacy';
  if (pkg && pkg.srvPublish && !(pkg.srvRender && pkg.srvRender.standard === SRV_STUDIO_STANDARD)) return 'legacy';
  return 'clean';
}
