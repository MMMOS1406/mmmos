// SRV Studio V2 — cinematic video renderer (Checkpoint D2, order SRV-STUDIO-V2-007).
//
// Used ONLY by the SRV English V2 build/publish paths in public/index.html, and only while the SRV Studio
// V2 flag is on. It is loaded on demand with import(), so nothing here runs for SRV Farsi, for SRV Studio
// V1, or while the flag is off. The shared _srvRenderVideo is not called, copied or changed.
//
// Contents:
//  • config ............ output targets (Long 1920x1080/30/8 Mbps, Short 1080x1920/30/6 Mbps, thumb 1280x720)
//  • metadata .......... YouTube title / description / tags templates (pure; also used for the dry run)
//  • audio analysis .... chorus window, vocal onset and lyric line timing (pure; no shared code)
//  • grade ............. luminance-only black-and-white grade, halation map, blur, vignette, grain
//  • timelines ......... Long shots (wide / medium / close on the face), hook moments, Short lyric lines
//  • painters .......... Long frame, Short frame, 1280x720 thumbnail, Short cover
//  • recorder .......... canvas.captureStream + WebAudio + MediaRecorder, MP4 (H.264) first, then WebM (VP9)
//  • frame monitor ..... dropped-frame accounting with a 2% warning threshold
//
// Painters are plain canvas-2D code, so they run in the browser and in Node (@napi-rs/canvas) for tests
// and report samples. Browser-only parts (fonts, image loading, recording) are guarded.

import { SRV_STUDIO_STANDARD, srvStudioTitle, srvStudioFinalDescription, srvStudioDescription, srvStudioHashtags, srvStudioHashtagsIn, srvStudioSongName, srvStudioPresentation } from './lib/srvStudioStandard.mjs';
export { SRV_STUDIO_STANDARD, srvStudioTitle, srvStudioFinalDescription, srvStudioDescription, srvStudioHashtags, srvStudioHashtagsIn, srvStudioSongName, srvStudioPresentation };

export const SRV2_RENDER_VERSION = 'srv2-render-3';

// ═══ Cinematic motion layers (Checkpoint D5, order SRV-STUDIO-V2-010) ═══════
// Each layer is an add-on over the D2/D4 presentation; with every layer off a frame is pixel-identical to
// the D4 renderer (test-enforced), which is the "A · current" side of the Render Studio comparison.
//   camera ....... slow continuous breathing zoom + horizontal/vertical sway, eased, always inside the image
//   atmosphere ... drifting monochrome bokeh (kept off the face), soft city-light reflections, a slow light sweep
//   film ......... soft luminance variation, breathing vignette, depth falloff (grain is part of the base look)
//   reactive ..... restrained music response: smoothed bass lifts the atmosphere and adds ≤0.5% zoom; text never moves
//   rain ......... optional fine rain texture (off by default)
//   snow ......... optional fine snowfall / light particles (off by default; only the compilation video turns it on, Long and Short never do — CEO 2026-11-17)
export const SRV2_FX_KEYS = ['camera', 'atmosphere', 'film', 'reactive', 'rain', 'snow'];
export const SRV2_FX_DEFAULTS = Object.freeze({ camera: true, atmosphere: true, film: true, reactive: true, rain: false, snow: false }); // production (Long and Short)
export const SRV2_FX_SNOWFALL = Object.freeze({ ...SRV2_FX_DEFAULTS, snow: true }); // the compilation video (everything as production plus the snowfall)
export const SRV2_FX_STATIC = Object.freeze({ camera: false, atmosphere: false, film: false, reactive: false, rain: false, snow: false }); // = D4
export function srv2NormalizeFx(fx) { const o = {}; for (const k of SRV2_FX_KEYS) o[k] = !!(fx && fx[k]); return o; }
export const SRV2_MOTION = { overscan: 1.06, breathe: 0.035, breatheSec: 16, breathe2: 0.02, breathe2Sec: 41, swaySec: 23, sway2Sec: 37, liftSec: 29, swayAmt: 0.8, reactZoom: 0.005,
  shortZoomShare: 0.45 }; // the Short card breathes less and has no overscan, so the master is never enlarged (≤ ×1.0)

export const SRV2_RENDER_CONFIG = {
  long:  { W: 1920, H: 1080, fps: 30, videoBitsPerSecond: 8_000_000, audioBitsPerSecond: 192_000, maxSec: 360 },
  short: { W: 1080, H: 1920, fps: 30, videoBitsPerSecond: 6_000_000, audioBitsPerSecond: 160_000, maxSec: 60, targetSec: 30 },
  thumb: { W: 1280, H: 720, type: 'image/jpeg', quality: 0.9, maxBytes: 2 * 1024 * 1024 },
  dropWarnPct: 2,
  // Kept clear of text in the Short (YouTube Shorts overlays: header, title/description/buttons, actions).
  shortSafe: { top: 220, bottom: 480, right: 140 },
};

// Codec preference: H.264 MP4 first (YouTube's recommended upload codec), then VP9 / VP8 WebM.
export const SRV2_MIME_CANDIDATES = [
  'video/mp4;codecs=avc1.640028,mp4a.40.2', // H.264 High@4.0 + AAC-LC (covers 1920x1080 and 1080x1920 at 30 fps)
  'video/mp4;codecs=avc1.4d0028,mp4a.40.2', // H.264 Main@4.0 + AAC-LC
  'video/mp4;codecs=avc1,mp4a.40.2',
  'video/mp4',
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
];
export function srv2PickMime(isTypeSupported) {
  for (const m of SRV2_MIME_CANDIDATES) { try { if (isTypeSupported(m)) return m; } catch (_) {} }
  return null;
}
export function srv2MimeInfo(mime) {
  const m = String(mime || '');
  const container = m.startsWith('video/mp4') ? 'mp4' : 'webm';
  const video = /avc1/.test(m) || (container === 'mp4') ? 'h264' : /vp9/.test(m) ? 'vp9' : /vp8/.test(m) ? 'vp8' : 'vp9';
  const audio = container === 'mp4' ? 'aac' : 'opus';
  return { container, ext: container, type: 'video/' + container, video, audio };
}

// Branding: an original "SRV STUDIO" wordmark (no logo file exists yet). When the CEO supplies the logo,
// set logoUrl (or pass opts.logoUrl) and every Long, Short and thumbnail uses it in the wordmark's place.
export const SRV2_BRAND = {
  word: 'SRV STUDIO',
  genre: 'Emotional Deep House · Night Drive',
  logoUrl: null, // e.g. '/srv-studio-v2/brand/srv-studio-logo.png' (transparent PNG, white on transparent)
  ink: '#f0f0f0',
};
export const SRV2_FONTS = { display: "'SRV2 Display', 'Playfair Display', Georgia, serif", sans: "'SRV2 Sans', 'Inter', system-ui, sans-serif" };
export const SRV2_FONT_FILES = [
  { family: 'SRV2 Display', file: 'PlayfairDisplay-Variable.ttf', weight: '400 900' },
  { family: 'SRV2 Sans', file: 'Inter-Variable.ttf', weight: '100 900' },
];

// ═══ Metadata (pure) ═════════════════════════════════════════════════════════
const EMOJI_RE = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}‍️⃣]/gu;
export function srv2StripEmoji(s) { return String(s || '').replace(EMOJI_RE, ''); }
// A clean song title: no emoji wrappers, no [TEST] prefix, no "| ..." suffixes, no quotes or angle brackets.
export function srv2CleanTitle(t) {
  let s = srv2StripEmoji(t).replace(/^\s*\[test\]\s*/i, '');
  s = s.split('|')[0];
  s = s.replace(/[<>]/g, '').replace(/#\S+/g, '').replace(/\s+/g, ' ').trim();
  s = s.replace(/^["'“”‘’]+|["'“”‘’]+$/g, '').trim();
  return s;
}
export function srv2MoodKey(mode) {
  const m = String(mode || '').toLowerCase();
  if (m.includes('romantic')) return 'romantic';
  if (m.includes('happy') || m.includes('hopeful')) return 'hopeful';
  return 'emotional';
}
const MOOD_WORD = { romantic: 'Romantic', emotional: 'Melancholic', hopeful: 'Hopeful' };
const MOOD_TAG = { romantic: '#RomanticHouse', emotional: '#MelancholicHouse', hopeful: '#HopefulHouse' };
export const SRV2_TITLE_MAX = 100;
// Long: "{Title} | Emotional Deep House | Night Drive | SRV Studio"
// Short: "{Title} | Night Drive Deep House | SRV Studio #Shorts"
// Over 100 characters, descriptor segments are dropped (never the song title, never "SRV Studio" while it fits).
// SRV-STUDIO-V2-023 (CEO convention): "<saved song title> - Emotional Deep House | Night Drive SRV Studio" for Long
// and Short alike, built only from the saved title. Shorter fallbacks keep the song title whole within 100 chars.
export const SRV2_TITLE_SUFFIX = ' - Emotional Deep House | Night Drive SRV Studio';
export function srv2YouTubeTitle(kind, title, { test = false } = {}) {
  const T = srv2CleanTitle(title) || 'Untitled';
  const pre = test ? '[TEST] ' : '';
  const variants = [`${T}${SRV2_TITLE_SUFFIX}`, `${T} - Emotional Deep House | SRV Studio`, `${T} | SRV Studio`, T];
  for (const v of variants) if ((pre + v).length <= SRV2_TITLE_MAX) return pre + v;
  // Only a title that is itself over the limit is shortened (at a word boundary).
  const room = SRV2_TITLE_MAX - pre.length - 1;
  let cut = T.slice(0, room); const sp = cut.lastIndexOf(' '); if (sp > room * 0.6) cut = cut.slice(0, sp);
  return pre + cut.trim() + '…';
}
export function srv2Hashtags(kind, moodKey) {
  const tags = ['#SRVStudio', '#DeepHouse', '#NightDrive', '#EmotionalHouse', MOOD_TAG[moodKey] || MOOD_TAG.emotional];
  if (kind === 'short') tags.push('#Shorts');
  return tags;
}
export function srv2Tags(kind, moodKey, title) {
  const mood = (MOOD_WORD[moodKey] || 'Melancholic').toLowerCase();
  const out = ['SRV Studio', 'emotional deep house', 'deep house', 'night drive', 'night drive music', 'melodic deep house',
    'female vocal deep house', mood + ' deep house', 'late night music'];
  const T = srv2CleanTitle(title); if (T) out.push(T);
  if (kind === 'short') out.push('shorts');
  let total = 0; return out.filter((t) => (total += t.length + 1) <= 450);
}
// Lyric lines without [Section] tags, blank lines or performance notes.
export function srv2LyricLines(text) {
  return String(text || '').split(/\r?\n/).map((l) => l.trim())
    .filter((l) => l && !/^\[.*\]$/.test(l) && !/^\(.*\)$/.test(l))
    .map((l) => srv2StripEmoji(l).replace(/\s+/g, ' ').trim()).filter(Boolean);
}
// The hook: the package's hook field, else the first line of the first [Chorus], else the first lyric line.
export function srv2HookLine(pkg) {
  if (pkg && pkg.hook && String(pkg.hook).trim()) return srv2StripEmoji(pkg.hook).trim();
  const txt = String((pkg && pkg.lyrics) || '');
  const m = txt.match(/\[(?:pre-)?chorus[^\]]*\]\s*\r?\n([^\n\[]+)/i);
  if (m && m[1].trim()) return srv2StripEmoji(m[1]).trim();
  return srv2LyricLines(txt)[0] || '';
}
function cleanCaption(s) {
  let t = srv2StripEmoji(s).replace(/#[\p{L}\p{N}_]+/gu, '').replace(/[<>]/g, '').replace(/[ \t]+/g, ' ');
  t = t.split(/\n\s*\n/)[0].replace(/\s*\n\s*/g, ' ').trim();
  if (t.length > 420) { const cut = t.slice(0, 420); const dot = cut.lastIndexOf('. '); t = (dot > 160 ? cut.slice(0, dot + 1) : cut.trim() + '…'); }
  return t;
}
export const SRV2_AI_DISCLOSURE = 'Music, vocals and visuals in this video are AI-generated and edited by SRV Studio.';
export function srv2Description(kind, pkg, { moodKey = 'emotional' } = {}) {
  const T = srv2CleanTitle(pkg && pkg.title) || 'Untitled';
  const mood = MOOD_WORD[moodKey] || 'Melancholic';
  const parts = [`${T} — ${mood.toLowerCase()}, emotional deep house for the night drive, from SRV Studio.`];
  const cap = cleanCaption((pkg && (pkg.captionYT || pkg.captionYouTube)) || '');
  if (cap) parts.push(cap);
  if (kind === 'long') {
    const ly = srv2LyricLines(pkg && pkg.lyrics);
    if (ly.length) parts.push('Lyrics\n' + ly.join('\n'));
    parts.push('Subscribe to SRV Studio for more emotional deep house and night-drive music.');
  } else {
    parts.push('Full song on the SRV Studio channel.');
  }
  parts.push(SRV2_AI_DISCLOSURE);
  parts.push(srv2Hashtags(kind, moodKey).join(' '));
  return parts.join('\n\n').replace(/[<>]/g, '').slice(0, 5000);
}
// The description the current standard publishes: the permanent channel text, or the text an authorized editor saved by hand.
export function srv2StandardDescription(kind, pkg) {
  const manual = !!(pkg && pkg._srvV2Meta && pkg._srvV2Meta.manual && pkg._srvV2Meta.manual.captionYT);
  return srvStudioFinalDescription(kind, manual ? pkg.captionYT : '');
}
// The exact body the V2 publish step sends to youtube_upload_video (also shown at Approve as the dry run).
export function srv2YouTubeMetadata(kind, pkg, { test = false, moodKey, publishAt = null, presentation = 'clean' } = {}) {
  const mk = moodKey || srv2MoodKey(pkg && (pkg.mood || pkg.mode));
  const legacy = presentation === 'legacy';
  const name = legacy ? (pkg && pkg.title) : srvStudioSongName(pkg && pkg.title);
  return {
    title: legacy ? srv2YouTubeTitle(kind, pkg && pkg.title, { test }) : srvStudioTitle(kind, srv2CleanTitle(pkg && pkg.title), { test }),
    description: legacy ? srv2Description(kind, pkg, { moodKey: mk }) : srv2StandardDescription(kind, pkg),
    tags: srv2Tags(kind, mk, name),
    categoryId: '10',
    privacyStatus: 'private',
    madeForKids: false,
    publishAt: test ? null : (publishAt || null),
    containsSyntheticMedia: true,
  };
}

// ═══ Audio analysis (pure) ═══════════════════════════════════════════════════
// Energy envelope (50 ms RMS windows) → chorus window (highest sustained energy, skipping intro/outro),
// vocal onset, and phrase breaks mapped to lyric lines. Falls back to even spacing.
export function srv2Envelope(ch, sr, winSec = 0.05, maxSec = 600) {
  const w = Math.max(1, Math.floor(sr * winSec)); const n = Math.min(ch.length, Math.floor(sr * maxSec));
  const env = []; for (let i = 0; i < n; i += w) { let s = 0; const e = Math.min(i + w, n); for (let j = i; j < e; j++) s += ch[j] * ch[j]; env.push(Math.sqrt(s / (e - i))); }
  return env;
}
export function srv2AnalyzeAudio(ch, sr, { lineCount = 0, windowSec = 30, fromStart = false } = {}) {
  const wSec = 0.05; const env = srv2Envelope(ch, sr, wSec); const dur = ch.length / sr;
  const even = (from, span) => Array.from({ length: lineCount }, (_, i) => from + i * (span / Math.max(1, lineCount)));
  const maxE = env.reduce((m, v) => Math.max(m, v), 0);
  if (!maxE) return { chorusStart: Math.min(15, dur / 3), vocalOnset: 0, lineTimings: even(0, windowSec), method: 'fallback-silent', duration: dur };
  const win = Math.round(windowSec / wSec);
  let chorusIdx = 0;
  if (!fromStart) {
    const skipA = Math.round(15 / wSec), skipB = Math.max(skipA + 1, env.length - win - Math.round(20 / wSec));
    let best = -1; for (let i = skipA; i < skipB; i += 10) { let s = 0; const e = Math.min(i + win, env.length); for (let j = i; j < e; j++) s += env[j]; const a = s / Math.max(1, e - i); if (a > best) { best = a; chorusIdx = i; } }
    if (best < 0) chorusIdx = Math.min(env.length - 1, skipA);
  }
  const seg = env.slice(chorusIdx, Math.min(env.length, chorusIdx + win));
  const segMax = seg.reduce((m, v) => Math.max(m, v), 0) || maxE;
  const onI = seg.findIndex((v) => v > segMax * 0.2);
  const onset = onI >= 0 ? Math.max(0, onI * wSec - 0.2) : 0;
  const sm = seg.map((v, i) => ((seg[i - 1] ?? v) + v + (seg[i + 1] ?? v)) / 3);
  const breaks = []; let dip = -1;
  for (let i = 0; i < sm.length; i++) {
    if (sm[i] < segMax * 0.32 && dip < 0) dip = i * wSec;
    else if (sm[i] >= segMax * 0.32 && dip >= 0) { breaks.push((dip + i * wSec) / 2); dip = -1; }
  }
  const valid = []; for (const b of breaks) if (b >= onset + 0.3 && (!valid.length || b - valid[valid.length - 1] >= 1.2)) valid.push(b);
  let timings = [onset]; let method = 'phrase-breaks';
  const need = lineCount - 1;
  if (lineCount <= 0) timings = [];
  else if (valid.length >= need) {
    // lines are sung in order, so line k starts at the k-th phrase break
    for (let k = 0; k < need; k++) timings.push(Math.max(timings[k] + 0.8, valid[k]));
  } else {
    method = valid.length ? 'phrase-breaks+even' : 'even-after-onset';
    timings = even(onset, windowSec - onset);
    valid.forEach((b, i) => { if (i + 1 < timings.length) timings[i + 1] = Math.max(timings[i] + 0.8, b); });
  }
  return { chorusStart: +(chorusIdx * wSec).toFixed(2), vocalOnset: +onset.toFixed(2), lineTimings: timings.map((t) => +t.toFixed(2)), method, duration: +dur.toFixed(2) };
}

// ═══ Deterministic PRNG ═════════════════════════════════════════════════════
export function srv2Rng(seed) {
  let h = 2166136261 >>> 0; for (const c of String(seed)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return function () { h += 0x6D2B79F5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (p) => { p = clamp(p, 0, 1); return p * p * (3 - 2 * p); };
const fade = (t, a, b) => ease((t - a) / Math.max(1e-6, b - a)); // 0→1 between a and b
const win = (t, a, b, fi = 0.8, fo = 0.8) => Math.min(fade(t, a, a + fi), 1 - fade(t, b - fo, b)); // in-hold-out

// ═══ Long timeline (pure) ═══════════════════════════════════════════════════
// Framings are scale factors relative to the cover fit of the frame: wide = whole image, medium and close
// are centred on the face focus point with headroom. Absolute source enlargement at 1920x1080 is
// 1.15 (wide), 1.30 (medium), 1.45 (close); the slow push-in adds up to 6%.
export const SRV2_FRAMINGS = {
  wide:   { z: 1.0,   dy: 0.0,  pull: 0.25 },
  medium: { z: 1.13,  dy: 0.10, pull: 1.0 },
  close:  { z: 1.26,  dy: 0.06, pull: 1.0 },
};
export const SRV2_LONG_TIMING = { titleEnd: 8, outro: 10, shotMin: 20, shotMax: 28, xfade: 1.5, push: 0.06, drift: 0.025, hookSec: 6 };
export function srv2LongTimeline({ duration, chorusStart = null, hook = '', seed = 'srv2' }) {
  const T = SRV2_LONG_TIMING; const rnd = srv2Rng(seed);
  const shots = []; let t = 0; let prev = null;
  while (t < duration - 0.01) {
    let len = T.shotMin + rnd() * (T.shotMax - T.shotMin);
    if (duration - (t + len) < T.shotMin * 0.6) len = duration - t; // absorb a short tail into this shot
    let framing;
    if (!prev) framing = 'wide';
    else { const opts = Object.keys(SRV2_FRAMINGS).filter((f) => f !== prev); framing = opts[Math.floor(rnd() * opts.length)]; }
    shots.push({ start: +t.toFixed(3), end: +Math.min(duration, t + len).toFixed(3), framing, dir: shots.length % 2 ? -1 : 1 });
    prev = framing; t += len;
  }
  const hooks = [];
  if (hook && chorusStart != null && chorusStart > T.titleEnd + 1 && chorusStart + T.hookSec < duration - T.outro) hooks.push({ start: chorusStart, end: chorusStart + T.hookSec, text: hook });
  return { duration, titleEnd: T.titleEnd, outroStart: Math.max(T.titleEnd + 2, duration - T.outro), shots, hooks, xfade: T.xfade };
}
// Short lyric lines on a timeline: each line holds until the next line starts (min 1.8 s, max 7 s).
export const SRV2_MIN_LINE_SEC = 1.8;
export function srv2ShortTimeline({ duration, lines, lineTimings }) {
  const L = (lines || []).slice(0, 24);
  const raw = (lineTimings && lineTimings.length >= L.length) ? lineTimings.slice(0, L.length)
    : L.map((_, i) => (duration / Math.max(1, L.length)) * i);
  // every line stays readable: at least SRV2_MIN_LINE_SEC on screen before the next one
  const starts = []; raw.forEach((t, i) => starts.push(i ? Math.max(t, starts[i - 1] + SRV2_MIN_LINE_SEC) : t));
  const out = [];
  for (let i = 0; i < L.length; i++) {
    const s = starts[i]; if (s >= duration - 1) break;
    const next = i + 1 < L.length ? starts[i + 1] : duration;
    const e = Math.min(duration - 0.2, Math.max(s + SRV2_MIN_LINE_SEC, Math.min(next, s + 7)));
    out.push({ start: +s.toFixed(2), end: +e.toFixed(2), text: L[i] });
  }
  return { duration, lines: out };
}

// ═══ Canvas environment ═════════════════════════════════════════════════════
let _createCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
export function srv2SetCanvasFactory(fn) { _createCanvas = fn; }
const mk = (w, h) => _createCanvas(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));

// ═══ Grade (luminance-only black and white) ═════════════════════════════════
// Rec.709 luminance → S-curve (+18% midtone contrast) → lifted blacks (1.5%) → soft highlight roll-off.
// Every output pixel is neutral (R = G = B), which also neutralises the warm split-tone on some masters.
export const SRV2_GRADE = { contrast: 0.36, lift: 0.015, gain: 0.975 };
const GRADE_LUT = (() => {
  const lut = new Uint8ClampedArray(256);
  for (let i = 0; i < 256; i++) {
    let y = i / 255; const s = y * y * (3 - 2 * y); y = y + (s - y) * SRV2_GRADE.contrast;
    y = SRV2_GRADE.lift + y * (SRV2_GRADE.gain - SRV2_GRADE.lift);
    lut[i] = Math.round(y * 255);
  }
  return lut;
})();
export function srv2GradePixels(data) {
  for (let i = 0; i < data.length; i += 4) {
    const v = GRADE_LUT[(0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) | 0];
    data[i] = data[i + 1] = data[i + 2] = v; data[i + 3] = 255;
  }
  return data;
}
// Prepares the graded source, a halation map (highlights only, quarter size) and a blurred backdrop.
export function srv2PrepareSource(img, crop) {
  const c = crop || { x: 0, y: 0, w: img.width, h: img.height };
  const g = mk(c.w, c.h); const gx = g.getContext('2d');
  gx.drawImage(img, c.x, c.y, c.w, c.h, 0, 0, c.w, c.h);
  const id = gx.getImageData(0, 0, c.w, c.h); srv2GradePixels(id.data); gx.putImageData(id, 0, 0);
  // halation: luminance above 70% → soft glow map at quarter size
  const qw = Math.round(c.w / 4), qh = Math.round(c.h / 4);
  const q = mk(qw, qh); const qx = q.getContext('2d'); qx.imageSmoothingQuality = 'high';
  qx.drawImage(g, 0, 0, qw, qh);
  const hd = qx.getImageData(0, 0, qw, qh); const d = hd.data;
  for (let i = 0; i < d.length; i += 4) { const y = d[i] / 255; const h = Math.pow(clamp((y - 0.7) / 0.3, 0, 1), 1.5) * 255; d[i] = d[i + 1] = d[i + 2] = h; d[i + 3] = 255; }
  qx.putImageData(hd, 0, 0);
  const halo = blurBy(q, 3);
  const blurred = blurBy(g, 24);
  return { graded: g, halo, blurred, w: c.w, h: c.h };
}
// Blur by down- then up-sampling (portable: no ctx.filter needed).
function blurBy(src, factor) {
  const w1 = Math.max(4, Math.round(src.width / factor)), h1 = Math.max(4, Math.round(src.height / factor));
  const a = mk(w1, h1); const ax = a.getContext('2d'); ax.imageSmoothingQuality = 'high'; ax.drawImage(src, 0, 0, w1, h1);
  const b = mk(Math.round(w1 / 2), Math.round(h1 / 2)); const bx = b.getContext('2d'); bx.imageSmoothingQuality = 'high'; bx.drawImage(a, 0, 0, b.width, b.height);
  const out = mk(src.width / 2, src.height / 2); const ox = out.getContext('2d'); ox.imageSmoothingQuality = 'high';
  ox.drawImage(b, 0, 0, out.width, out.height);
  return out;
}
function makeVignette(W, H, strength = 0.55) {
  const v = mk(W, H); const x = v.getContext('2d');
  const g = x.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.32, W / 2, H / 2, Math.hypot(W, H) * 0.58);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${strength})`);
  x.fillStyle = g; x.fillRect(0, 0, W, H); return v;
}
function makeGrain(n = 4, size = 256, seed = 'grain') {
  const rnd = srv2Rng(seed); const tiles = [];
  for (let k = 0; k < n; k++) {
    const t = mk(size, size); const x = t.getContext('2d'); const id = x.createImageData(size, size); const d = id.data;
    for (let i = 0; i < d.length; i += 4) { const v = (rnd() * 255) | 0; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
    x.putImageData(id, 0, 0); tiles.push(t);
  }
  return tiles;
}

// Source rect for a framing: scale s relative to the cover fit, centred on (cx, cy) in source-normalised
// coordinates and clamped inside the image.
export function srv2FrameRect(srcW, srcH, W, H, s, cx, cy) {
  const base = Math.max(W / srcW, H / srcH); const k = base * s;
  const w = W / k, h = H / k;
  const x = clamp(cx * srcW - w / 2, 0, srcW - w), y = clamp(cy * srcH - h / 2, 0, srcH - h);
  return { x, y, w, h, scale: k };
}
function shotRect(src, W, H, shot, t, focus) {
  const F = SRV2_FRAMINGS[shot.framing]; const T = SRV2_LONG_TIMING;
  const p = clamp((t - shot.start) / Math.max(1, shot.end - shot.start), -0.1, 1.1);
  const z = F.z * (1 + T.push * ease(p));
  const fx = 0.5 + (focus.fx - 0.5) * F.pull, fy = 0.5 + (focus.fy + F.dy - 0.5) * F.pull;
  const cx = fx + shot.dir * T.drift * (p - 0.5);
  return srv2FrameRect(src.w, src.h, W, H, z, cx, fy);
}
function drawGradedRect(ctx, src, r, dx, dy, dw, dh, haloAlpha) {
  ctx.drawImage(src.graded, r.x, r.y, r.w, r.h, dx, dy, dw, dh);
  if (haloAlpha > 0) {
    const sx = src.halo.width / src.w, sy = src.halo.height / src.h;
    ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = haloAlpha;
    ctx.drawImage(src.halo, r.x * sx, r.y * sy, r.w * sx, r.h * sy, dx, dy, dw, dh); ctx.restore();
  }
}
function drawGrain(ctx, scene, W, H, frame, alpha) {
  const tile = scene.grain[frame % scene.grain.length];
  const pat = ctx.createPattern(tile, 'repeat'); if (!pat) return;
  const r = srv2Rng('g' + frame); const ox = (r() * 256) | 0, oy = (r() * 256) | 0;
  ctx.save(); ctx.globalAlpha = alpha; ctx.globalCompositeOperation = 'overlay';
  ctx.translate(-ox, -oy); ctx.fillStyle = pat; ctx.fillRect(0, 0, W + 256, H + 256); ctx.restore();
}
function spaced(ctx, text, x, y, spacing) {
  let w = 0; for (const ch of text) w += ctx.measureText(ch).width + spacing; w -= spacing;
  let cx = ctx.textAlign === 'center' ? x - w / 2 : ctx.textAlign === 'right' ? x - w : x;
  const al = ctx.textAlign; ctx.textAlign = 'left';
  for (const ch of text) { ctx.fillText(ch, cx, y); cx += ctx.measureText(ch).width + spacing; }
  ctx.textAlign = al; return w;
}
function wrap(ctx, text, maxW) {
  const words = String(text || '').split(/\s+/).filter(Boolean); const lines = []; let cur = '';
  for (const w of words) { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; }
  if (cur) lines.push(cur); return lines;
}
// Wordmark (or the configured logo) — returns its box.
function drawBrand(ctx, scene, x, y, size, align, alpha) {
  ctx.save(); ctx.globalAlpha *= alpha;
  if (scene.logo) {
    const h = size * 1.6, w = h * (scene.logo.width / scene.logo.height);
    const lx = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    ctx.drawImage(scene.logo, lx, y - h * 0.8, w, h); ctx.restore(); return { x: lx, y: y - h * 0.8, w, h };
  }
  ctx.fillStyle = SRV2_BRAND.ink; ctx.font = `600 ${size}px ${SRV2_FONTS.sans}`; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  const w = spaced(ctx, SRV2_BRAND.word, x, y, size * 0.42);
  const lx = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  ctx.globalAlpha *= 0.55; ctx.fillRect(align === 'center' ? x - size : lx, y + size * 0.55, size * 2, Math.max(1, size * 0.07));
  ctx.restore(); return { x: lx, y: y - size, w, h: size * 1.7 };
}

// ═══ Scene ══════════════════════════════════════════════════════════════════
// opts: { kind:'long'|'short', img, avatar, title, hook, lines (short), timeline, logo, reactive }
export function srv2CreateScene(opts) {
  const kind = opts.kind === 'short' ? 'short' : 'long';
  const cfg = SRV2_RENDER_CONFIG[kind]; const W = cfg.W, H = cfg.H;
  const avatar = opts.avatar || {}; const crop = avatar.crop || { x: 0, y: 0, w: opts.img.width, h: opts.img.height };
  const focus = avatar.focus || { fx: 0.5, fy: 0.4 };
  const src = opts.prepared || srv2PrepareSource(opts.img, crop);
  return {
    kind, W, H, src, focus, logo: opts.logo || null, reactive: opts.reactive !== false,
    title: srv2CleanTitle(opts.title), hook: opts.hook || '', timeline: opts.timeline,
    vignette: makeVignette(W, H, kind === 'short' ? 0.5 : 0.55), grain: makeGrain(4, 256, 'grain-' + kind),
    textSide: focus.fx >= 0.5 ? 'left' : 'right',
    clean: opts.clean === true,   // current standard: no title card, caption, wordmark, subscribe line or end card on a Long or a compilation
    stats: { maxUpscale: 0 },
    fx: srv2NormalizeFx(opts.fx), state: { lvSlow: 0 }, cam: { zoom: 1, mx: 0, my: 0 }, seed: seedOf((avatar.id || '') + '|' + (opts.title || '')),
  };
}
// Draws one frame at time t (seconds). level = bass energy 0..1 from the analyser (0 when not reactive).
export function srv2DrawFrame(ctx, scene, t, level = 0, frame = 0) {
  return scene.kind === 'short' ? drawShort(ctx, scene, t, level, frame) : drawLong(ctx, scene, t, level, frame);
}

function drawLong(ctx, s, t, level, frame) {
  const { W, H, src, timeline: tl } = s; const lv = s.reactive ? level : 0;
  ctx.save(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#050505'; ctx.fillRect(0, 0, W, H);
  // shots + cross-dissolves
  const halo = 0.10 + 0.22 * lv; const hx = tl.xfade / 2;
  let i = tl.shots.findIndex((sh) => t < sh.end); if (i < 0) i = tl.shots.length - 1;
  const cur = tl.shots[i]; const next = tl.shots[i + 1]; const prev = tl.shots[i - 1];
  const moving = fxPrepare(s, t, level);
  const rectOf = (sh) => (moving && s.fx.camera ? cameraShotRect(s, src, W, H, sh, t) : shotRect(src, W, H, sh, t, s.focus));
  const r = rectOf(cur); s.stats.maxUpscale = Math.max(s.stats.maxUpscale, r.scale); s.lastRect = r;
  drawGradedRect(ctx, src, r, 0, 0, W, H, halo);
  if (prev && t < cur.start + hx) { // finish dissolving in from the previous shot
    ctx.save(); ctx.globalAlpha = 1 - fade(t, cur.start - hx, cur.start + hx);
    drawGradedRect(ctx, src, rectOf(prev), 0, 0, W, H, halo); ctx.restore();
  }
  if (next && t > cur.end - hx) {
    ctx.save(); ctx.globalAlpha = fade(t, next.start - hx, next.start + hx);
    drawGradedRect(ctx, src, rectOf(next), 0, 0, W, H, halo); ctx.restore();
  }
  if (moving && s.fx.atmosphere) drawAtmosphere(ctx, s, t, (s.focus.fx * src.w - r.x) / r.w * W, (s.focus.fy * src.h - r.y) / r.h * H, null);
  if (moving && s.fx.rain) drawRain(ctx, s, t, null);
  if (moving && s.fx.snow) drawSnow(ctx, s, t, (s.focus.fx * src.w - r.x) / r.w * W, (s.focus.fy * src.h - r.y) / r.h * H);
  ctx.drawImage(s.vignette, 0, 0);
  if (moving && s.fx.film) drawFilm(ctx, s, t);
  drawGrain(ctx, s, W, H, frame, 0.055);
  // title card (0–8 s) and outro card
  const titleA = Math.min(fade(t, 1.2, 2.6), 1 - fade(t, 6.6, tl.titleEnd));
  const outroA = fade(t, tl.outroStart + 1, tl.outroStart + 2.6);
  const cardA = Math.max(titleA, outroA);
  if (!s.clean && cardA > 0 && s.title) drawTitleCard(ctx, s, cardA, t < tl.titleEnd ? (1 - fade(t, 1.2, 2.6)) * 24 : 0);
  if (!s.clean && outroA > 0) {
    ctx.save(); ctx.globalAlpha = fade(t, tl.outroStart + 2.5, tl.outroStart + 3.8);
    ctx.fillStyle = 'rgba(240,240,240,0.82)'; ctx.font = `500 ${Math.round(H * 0.026)}px ${SRV2_FONTS.sans}`;
    ctx.textAlign = s.textSide === 'left' ? 'left' : 'right';
    ctx.fillText('Subscribe for more SRV Studio', s.textSide === 'left' ? W * 0.07 : W * 0.93, H * 0.80); ctx.restore();
  }
  // quiet lower third between the cards
  const lowA = 0.6 * Math.min(fade(t, tl.titleEnd + 1, tl.titleEnd + 2.5), 1 - fade(t, tl.outroStart - 0.5, tl.outroStart + 1));
  if (!s.clean && lowA > 0) {
    ctx.save(); ctx.globalAlpha = lowA; ctx.textAlign = 'left'; ctx.fillStyle = SRV2_BRAND.ink;
    if (s.title) { ctx.font = `600 ${Math.round(H * 0.026)}px ${SRV2_FONTS.display}`; ctx.fillText(s.title, W * 0.045, H * 0.915); }
    ctx.restore(); drawBrand(ctx, s, W * 0.045, s.title ? H * 0.952 : H * 0.93, Math.round(H * 0.014), 'left', lowA);
  }
  // hook at the chorus
  for (const hk of (s.clean ? [] : tl.hooks)) {
    const a = win(t, hk.start, hk.end, 0.8, 0.8); if (a <= 0) continue;
    ctx.save(); ctx.globalAlpha = a; ctx.textAlign = 'center'; ctx.fillStyle = SRV2_BRAND.ink;
    const fs = Math.round(H * 0.052); ctx.font = `italic 500 ${fs}px ${SRV2_FONTS.display}`;
    ctx.shadowColor = 'rgba(0,0,0,0.65)'; ctx.shadowBlur = 24;
    const lines = wrap(ctx, hk.text, W * 0.62).slice(0, 2);
    lines.forEach((l, k) => ctx.fillText(l, W / 2, H * 0.80 + (k - (lines.length - 1)) * fs * 1.2 + (1 - a) * 12));
    ctx.restore();
  }
  // fade from black at the start, to black at the end
  const black = Math.max(1 - fade(t, 0, 1.5), fade(t, tl.duration - 1.5, tl.duration));
  if (black > 0) { ctx.globalAlpha = black; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); }
  ctx.restore();
}
function drawTitleCard(ctx, s, a, slide) {
  const { W, H } = s; const left = s.textSide === 'left';
  ctx.save();
  const g = ctx.createLinearGradient(left ? 0 : W, 0, left ? W * 0.62 : W * 0.38, 0);
  g.addColorStop(0, `rgba(5,5,5,${0.78 * a})`); g.addColorStop(1, 'rgba(5,5,5,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const x = left ? W * 0.07 : W * 0.93; const align = left ? 'left' : 'right';
  drawBrand(ctx, s, x, H * 0.13, Math.round(H * 0.022), align, a);
  ctx.globalAlpha = a; ctx.fillStyle = SRV2_BRAND.ink; ctx.textAlign = align;
  let fs = Math.round(H * 0.092); ctx.font = `700 ${fs}px ${SRV2_FONTS.display}`;
  let lines = wrap(ctx, s.title, W * 0.40);
  if (lines.length > 3) { fs = Math.round(fs * 0.78); ctx.font = `700 ${fs}px ${SRV2_FONTS.display}`; lines = wrap(ctx, s.title, W * 0.40).slice(0, 3); }
  const y0 = H * 0.5 - (lines.length - 1) * fs * 0.55 + slide;
  lines.forEach((l, i) => ctx.fillText(l, x, y0 + i * fs * 1.08));
  ctx.fillStyle = 'rgba(240,240,240,0.72)'; ctx.font = `500 ${Math.round(H * 0.028)}px ${SRV2_FONTS.sans}`;
  ctx.fillText(SRV2_BRAND.genre, x, y0 + lines.length * fs * 1.08 + H * 0.02);
  ctx.restore();
}

// ── D5 motion helpers ──
// Camera offsets: zoom ≥ 1 and sway as a FRACTION of the free margin around the framing (|m| ≤ 0.8), so the
// moving frame never reaches an image edge; pure sums of sines, so position and speed are continuous.
export function srv2Camera(t, seed = 0) {
  const M = SRV2_MOTION; const ph = (seed % 1000) / 1000 * Math.PI * 2; const TAU = Math.PI * 2;
  const zoom = 1 + M.breathe * (0.5 - 0.5 * Math.cos(TAU * t / M.breatheSec)) + M.breathe2 * (0.5 - 0.5 * Math.cos(TAU * t / M.breathe2Sec + ph));
  const mx = M.swayAmt * (0.68 * Math.sin(TAU * t / M.swaySec + ph) + 0.32 * Math.sin(TAU * t / M.sway2Sec + ph * 1.7));
  const my = M.swayAmt * 0.5 * Math.sin(TAU * t / M.liftSec + ph * 0.6);
  return { zoom, mx, my };
}
// Like srv2FrameRect, but the camera offset is applied inside the free margin, never against an edge.
// The centre and the margin are measured once at the widest framing (scale sRef ≤ s), so they do not change
// while the camera breathes: the motion stays a pure sum of sines, and any tighter frame fits inside.
export function srv2CameraRect(srcW, srcH, W, H, s, cx, cy, mx, my, sRef = s) {
  const base = Math.max(W / srcW, H / srcH); const k = base * s, k0 = base * Math.min(sRef, s);
  const w = W / k, h = H / k, w0 = W / k0, h0 = H / k0;
  let x = clamp(cx * srcW, w0 / 2, srcW - w0 / 2), y = clamp(cy * srcH, h0 / 2, srcH - h0 / 2);
  x += mx * Math.min(x - w0 / 2, srcW - w0 / 2 - x); y += my * Math.min(y - h0 / 2, srcH - h0 / 2 - y);
  return { x: x - w / 2, y: y - h / 2, w, h, scale: k };
}
// Long shot camera (exported for the tests): framing push-in × overscan × breathing × restrained music zoom.
export function srv2ShotCameraRect(srcW, srcH, W, H, framing, focus, p, cam, react = 0) {
  const F = SRV2_FRAMINGS[framing]; const M = SRV2_MOTION;
  const z = F.z * (1 + SRV2_LONG_TIMING.push * ease(p)) * M.overscan * cam.zoom * (1 + M.reactZoom * react);
  const fx = 0.5 + (focus.fx - 0.5) * F.pull, fy = 0.5 + (focus.fy + F.dy - 0.5) * F.pull;
  return srv2CameraRect(srcW, srcH, W, H, z, fx, fy, cam.mx, cam.my, F.z * M.overscan);
}
// Short face-card camera (square source window inside the master; never enlarged on the 860 px card).
export function srv2CardCameraRect(srcW, srcH, focus, p, cam, react = 0) {
  const M = SRV2_MOTION; const side = Math.min(srcW, srcH);
  const z = (1 + SRV2_LONG_TIMING.push * ease(p)) * (1 + (cam.zoom - 1) * M.shortZoomShare) * (1 + M.reactZoom * react);
  const r = srv2CameraRect(srcW, srcH, side, side, z, focus.fx, focus.fy + 0.12, cam.mx, cam.my, 1);
  return { x: r.x, y: r.y, w: r.w, h: r.h };
}
function seedOf(str) { let h = 0; for (const c of String(str || '')) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }
function cameraShotRect(s, src, W, H, shot, t) {
  const p = clamp((t - shot.start) / Math.max(1, shot.end - shot.start), -0.1, 1.1);
  return srv2ShotCameraRect(src.w, src.h, W, H, shot.framing, s.focus, p, s.cam, s.fx.reactive ? s.state.lvSlow : 0);
}
function fxAssets(s) {
  if (s.fxa) return s.fxa;
  const rnd = srv2Rng('bokeh|' + s.seed); const W = s.W, H = s.H; const sprites = [];
  for (const r of [24, 40, 64, 96, 140]) {
    const c = mk(r * 2, r * 2); const x = c.getContext('2d'); const g = x.createRadialGradient(r, r, 0, r, r, r);
    g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.55, 'rgba(255,255,255,0.45)'); g.addColorStop(0.8, 'rgba(255,255,255,0.12)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, r * 2, r * 2); sprites.push(c);
  }
  const n = s.kind === 'short' ? 12 : 16; const bokeh = [];
  for (let i = 0; i < n; i++) bokeh.push({ x: rnd(), y: s.kind === 'short' ? rnd() : 0.08 + rnd() * 0.84, s: (rnd() * sprites.length) | 0, vx: (rnd() - 0.5) * 14, vy: (rnd() - 0.6) * 5, a: 0.035 + rnd() * 0.075, tw: 5 + rnd() * 9, ph: rnd() * 6.28, depth: 0.4 + rnd() * 1.2 });
  const streaks = []; for (let i = 0; i < 6; i++) streaks.push({ x: rnd(), y: 0.76 + rnd() * 0.2, w: 0.08 + rnd() * 0.16, a: 0.03 + rnd() * 0.04, sp: 6 + rnd() * 10, ph: rnd() * 6.28 });
  const sweep = mk(Math.round(W * 0.45), 8); { const x = sweep.getContext('2d'); const g = x.createLinearGradient(0, 0, sweep.width, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, sweep.width, 8); }
  const depth = mk(W, H); { const x = depth.getContext('2d'); const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(0,0,0,0.32)'); g.addColorStop(0.18, 'rgba(0,0,0,0)'); g.addColorStop(0.78, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.36)'); x.fillStyle = g; x.fillRect(0, 0, W, H); }
  const rain = mk(256, 256); { const x = rain.getContext('2d'); const rr = srv2Rng('rain|' + s.seed); x.strokeStyle = 'rgba(255,255,255,0.55)'; x.lineWidth = 1; for (let i = 0; i < 70; i++) { const px = rr() * 256, py = rr() * 256, l = 10 + rr() * 22; x.beginPath(); x.moveTo(px, py); x.lineTo(px - l * 0.18, py + l); x.stroke(); } }
  s.fxa = { sprites, bokeh, streaks, sweep, depth, rain };
  return s.fxa;
}
// Night atmosphere in screen space. (faceX, faceY) = face position on screen; bokeh fade out near it.
function drawAtmosphere(ctx, s, t, faceX, faceY, region) {
  const A = fxAssets(s); const { W, H } = s; const R = region || { x: 0, y: 0, w: W, h: H };
  const lift = s.fx.reactive ? s.state.lvSlow : 0; const cam = s.cam;
  ctx.save(); ctx.globalCompositeOperation = 'screen';
  for (const b of A.bokeh) {
    const sp = A.sprites[b.s]; const size = sp.width * (s.kind === 'short' ? 1.25 : 1);
    const span = R.w + size * 2, spanY = R.h + size * 2;
    const x = R.x - size + ((((b.x * span + b.vx * t + cam.mx * 18 * b.depth) % span) + span) % span);
    const y = R.y - size + ((((b.y * spanY + b.vy * t + cam.my * 10 * b.depth) % spanY) + spanY) % spanY);
    const d = Math.hypot(x + size / 2 - faceX, y + size / 2 - faceY) / (Math.min(W, H) * 0.32);
    const away = clamp((d - 0.55) / 0.6, 0, 1);
    const a = b.a * (0.75 + 0.25 * Math.sin(t * 6.283 / b.tw + b.ph)) * (1 + 0.6 * lift) * away;
    if (a <= 0.002) continue;
    ctx.globalAlpha = a; ctx.drawImage(sp, x, y, size, size);
  }
  if (!region) { // city-light reflections along the lower edge (Long only)
    for (const st of A.streaks) {
      const w = st.w * W * (0.85 + 0.15 * Math.sin(t / st.sp * 6.283 + st.ph)); const x = ((st.x * W + t * st.sp) % (W + w)) - w / 2;
      ctx.globalAlpha = st.a * (0.7 + 0.3 * Math.sin(t * 0.9 + st.ph)) * (1 + 0.5 * lift);
      ctx.drawImage(A.sprites[2], x, st.y * H, w, H * 0.012);
    }
  }
  // slow diagonal light sweep, once every ~26 s
  const ph = ((t + s.seed % 13) % 26) / 26; const sx = R.x - A.sweep.width + ph * (R.w + A.sweep.width * 2);
  ctx.globalAlpha = 0.045 * Math.sin(ph * Math.PI) * (1 + 0.5 * lift);
  ctx.translate(sx, R.y); ctx.rotate(-0.21); ctx.drawImage(A.sweep, 0, -R.h * 0.2, A.sweep.width, R.h * 1.5);
  ctx.restore();
}
// Fine, slow snowfall: ~70 small soft flakes, deterministic from the scene seed (the same frame is always the same), drifting down with a gentle sideways sway. Restrained on purpose: tiny flakes, low opacity, and
// they fade out over the artist's face so she stays clearly visible. Drawn under all text and under the vignette/film, so it never competes with the picture. (CEO 2026-11-17, compilation video only.)
const SNOW_N = 150;
function snowField(seed) { let a = (seed >>> 0) || 1; const r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; const f = []; for (let i = 0; i < SNOW_N; i++) { const big = r() < 0.16; f.push(big ? { x: r(), y: r(), v: 9 + r() * 12, rad: 3.4 + r() * 2.6, sway: 14 + r() * 26, ph: r() * 6.283, al: 0.16 + r() * 0.16, big: true } : { x: r(), y: r(), v: 16 + r() * 26, rad: 1.1 + r() * 2.1, sway: 10 + r() * 22, ph: r() * 6.283, al: 0.4 + r() * 0.45, big: false }); } return f; }
function snowSprite(mk) { const c = mk(64, 64); const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return c; }
function drawSnow(ctx, s, t, faceX, faceY) {
  const { W, H } = s; if (!s._snow) { s._snow = snowField(s.seed ^ 0x5bd1e995); s._snowSprite = snowSprite(mk); } const k = H / 1080; const fr = H * 0.2;
  ctx.save(); ctx.fillStyle = '#ffffff';
  for (const f of s._snow) {
    const y = ((f.y * (H + 40) + t * f.v * k) % (H + 40)) - 20, x = ((f.x * W + Math.sin(t * 0.45 + f.ph) * f.sway * k + t * 3 * k) % (W + 20) + (W + 20)) % (W + 20) - 10;
    const d = Math.hypot(x - faceX, (y - faceY) * 0.9); const fade = d < fr ? 0.12 + 0.88 * (d / fr) * (d / fr) : 1;   // a clear area around the face
    ctx.globalAlpha = f.al * fade; const rr = f.rad * k;
    if (f.big) ctx.drawImage(s._snowSprite, x - rr, y - rr, rr * 2, rr * 2); else { ctx.beginPath(); ctx.arc(x, y, rr, 0, 6.2832); ctx.fill(); }
  }
  ctx.restore();
}
function drawRain(ctx, s, t, region) {
  const A = fxAssets(s); const R = region || { x: 0, y: 0, w: s.W, h: s.H };
  const pat = ctx.createPattern(A.rain, 'repeat'); if (!pat) return;
  ctx.save(); ctx.beginPath(); ctx.rect(R.x, R.y, R.w, R.h); ctx.clip(); ctx.globalAlpha = 0.06; ctx.globalCompositeOperation = 'screen';
  ctx.translate(R.x - ((t * 40) % 256), R.y + ((t * 420) % 256) - 256); ctx.fillStyle = pat; ctx.fillRect(0, 0, R.w + 512, R.h + 512); ctx.restore();
}
// Film treatment over the picture (below all text): depth falloff, breathing vignette, soft luminance drift.
function drawFilm(ctx, s, t) {
  const A = fxAssets(s); const { W, H } = s;
  ctx.save(); ctx.globalAlpha = 1; ctx.drawImage(A.depth, 0, 0);
  ctx.globalAlpha = 0.18 + 0.12 * (0.5 + 0.5 * Math.sin(t * 6.283 / 11)); ctx.drawImage(s.vignette, 0, 0);
  const n = 0.5 * Math.sin(t * 2.1) + 0.3 * Math.sin(t * 5.3 + 1.3) + 0.2 * Math.sin(t * 11.7 + 0.4); // −1..1, smooth
  ctx.globalAlpha = 0.016 * Math.abs(n); ctx.fillStyle = n > 0 ? '#ffffff' : '#000000'; ctx.fillRect(0, 0, W, H);
  ctx.restore();
}
function fxPrepare(s, t, level) {
  if (!s.fx.camera && !s.fx.atmosphere && !s.fx.film && !s.fx.reactive && !s.fx.rain && !s.fx.snow) return false;
  s.state.lvSlow += ((s.fx.reactive ? level : 0) - s.state.lvSlow) * 0.06; // slow, restrained response
  s.cam = s.fx.camera ? srv2Camera(t, s.seed) : { zoom: 1, mx: 0, my: 0 };
  return true;
}

// Short layout (1080x1920). All text sits outside the Shorts safe zones (top 220, bottom 480, right 140).
export const SRV2_SHORT_LAYOUT = {
  brandY: 262, brandSize: 26, titleY: 330, titleSize: 50, genreY: 372, genreSize: 26,
  card: { x: 110, y: 410, size: 860 }, lyricY: 1340, lyricSize: 50, lyricLine: 62, lyricMaxW: 780, lyricMaxLines: 2,
  centerX: 540, textMaxW: 800,
};
function drawShort(ctx, s, t, level, frame) {
  const { W, H, src } = s; const L = SRV2_SHORT_LAYOUT; const lv = s.reactive ? level : 0; const dur = s.timeline.duration;
  ctx.save(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#050505'; ctx.fillRect(0, 0, W, H);
  const moving = fxPrepare(s, t, level); const cam = s.cam;
  // blurred backdrop, slow zoom (D5: drifts with the camera, more than the card, for depth)
  const bz = 1.08 + 0.04 * (t / Math.max(1, dur));
  const br = moving && s.fx.camera
    ? srv2CameraRect(src.blurred.width, src.blurred.height, W, H, bz * 1.04 * cam.zoom, s.focus.fx, s.focus.fy + 0.05, cam.mx, cam.my, 1.08 * 1.04)
    : srv2FrameRect(src.blurred.width, src.blurred.height, W, H, bz, s.focus.fx, s.focus.fy + 0.05);
  ctx.drawImage(src.blurred, br.x, br.y, br.w, br.h, 0, 0, W, H);
  ctx.fillStyle = 'rgba(5,5,5,0.56)'; ctx.fillRect(0, 0, W, H);
  const C = L.card;
  if (moving && s.fx.atmosphere) drawAtmosphere(ctx, s, t, C.x + C.size / 2, C.y + C.size * 0.4, { x: 0, y: 0, w: W, h: H });
  // face card: square around the face, push-in 1.00→1.06 over the Short
  const side = Math.min(src.w, src.h); const p = t / Math.max(1, dur); const z = 1 + SRV2_LONG_TIMING.push * ease(p);
  let sw, sx, sy;
  if (moving && s.fx.camera) {
    const q = srv2CardCameraRect(src.w, src.h, s.focus, p, cam, s.fx.reactive ? s.state.lvSlow : 0);
    sw = q.w; sx = q.x; sy = q.y;
  } else {
    sw = side / z; sx = clamp(s.focus.fx * src.w - sw / 2 + (p - 0.5) * sw * 0.02, 0, src.w - sw);
    sy = clamp((s.focus.fy + 0.12) * src.h - sw / 2, 0, src.h - sw);
  }
  s.lastRect = { x: sx, y: sy, w: sw, h: sw }; s.stats.maxUpscale = Math.max(s.stats.maxUpscale, C.size / sw);
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 40; ctx.fillStyle = '#000'; ctx.fillRect(C.x, C.y, C.size, C.size); ctx.restore();
  drawGradedRect(ctx, src, { x: sx, y: sy, w: sw, h: sw }, C.x, C.y, C.size, C.size, 0.10 + 0.22 * lv);
  if (moving && s.fx.rain) drawRain(ctx, s, t, { x: C.x, y: C.y, w: C.size, h: C.size });
  ctx.strokeStyle = 'rgba(240,240,240,0.10)'; ctx.lineWidth = 2; ctx.strokeRect(C.x + 1, C.y + 1, C.size - 2, C.size - 2);
  ctx.drawImage(s.vignette, 0, 0);
  if (moving && s.fx.film) drawFilm(ctx, s, t);
  drawGrain(ctx, s, W, H, frame, 0.05);
  // header: wordmark, title, genre
  drawBrand(ctx, s, L.centerX, L.brandY, L.brandSize, 'center', 1);
  ctx.textAlign = 'center'; ctx.fillStyle = SRV2_BRAND.ink;
  let ts = L.titleSize; ctx.font = `700 ${ts}px ${SRV2_FONTS.display}`;
  while (ctx.measureText(s.title).width > L.textMaxW && ts > 30) { ts -= 2; ctx.font = `700 ${ts}px ${SRV2_FONTS.display}`; }
  ctx.fillText(s.title, L.centerX, L.titleY);
  ctx.fillStyle = 'rgba(240,240,240,0.62)'; ctx.font = `500 ${L.genreSize}px ${SRV2_FONTS.sans}`;
  ctx.fillText(SRV2_BRAND.genre, L.centerX, L.genreY);
  // current lyric line: fades and lifts in
  const ln = s.timeline.lines.find((x) => t >= x.start - 0.05 && t < x.end);
  if (ln) {
    const a = win(t, ln.start, ln.end, 0.45, 0.35);
    let fs = L.lyricSize; ctx.font = `italic 500 ${fs}px ${SRV2_FONTS.display}`;
    let lines = wrap(ctx, ln.text, L.lyricMaxW);
    while (lines.length > L.lyricMaxLines && fs > 34) { fs -= 4; ctx.font = `italic 500 ${fs}px ${SRV2_FONTS.display}`; lines = wrap(ctx, ln.text, L.lyricMaxW); }
    lines = lines.slice(0, L.lyricMaxLines);
    ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = SRV2_BRAND.ink; ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = 18;
    const lift = (1 - fade(t, ln.start, ln.start + 0.45)) * 18;
    lines.forEach((l, k) => ctx.fillText(l, L.centerX, L.lyricY + k * L.lyricLine + lift));
    ctx.restore();
  }
  const black = Math.max(1 - fade(t, 0, 0.6), fade(t, dur - 0.8, dur));
  if (black > 0) { ctx.globalAlpha = black; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); }
  ctx.restore();
}
// Text boxes of the Short layout (for the safe-zone check).
export function srv2ShortTextBoxes() {
  const L = SRV2_SHORT_LAYOUT; const half = L.textMaxW / 2;
  return [
    { name: 'brand', x: L.centerX - half, y: L.brandY - L.brandSize, w: L.textMaxW, h: L.brandSize * 1.7 },
    { name: 'title', x: L.centerX - half, y: L.titleY - L.titleSize, w: L.textMaxW, h: L.titleSize * 1.25 },
    { name: 'genre', x: L.centerX - half, y: L.genreY - L.genreSize, w: L.textMaxW, h: L.genreSize * 1.3 },
    { name: 'lyrics', x: L.centerX - L.lyricMaxW / 2, y: L.lyricY - L.lyricSize, w: L.lyricMaxW, h: L.lyricLine * (L.lyricMaxLines - 1) + L.lyricSize * 1.3 + 18 },
  ];
}

// ═══ Thumbnail (1280x720) and covers ════════════════════════════════════════
// CEO correction 2026-11-16 (Phase 4): a NEW SRV Studio thumbnail is clean, cinematic female-artist photography — NO song title, no genre line, no lyric text.
// The face sits on a third of the frame (face-aware crop), the photograph keeps the approved library grade, and only a small "SRV STUDIO" wordmark sits low in the opposite corner
// (set `wordmark: false` to drop even that). Source is downscaled (never enlarged) at 1280x720. Existing published thumbnails are never re-generated by this change.
export function srv2PaintThumbnail(ctx, prepared, avatar, { W = 1280, H = 720, logo = null, wordmark = true, close = false } = {}) {
  const focus = (avatar && avatar.focus) || { fx: 0.5, fy: 0.4 };
  const faceRight = focus.fx >= 0.5;                                      // face right of centre → negative space (and the wordmark) on the left
  const base = Math.max(W / prepared.w, H / prepared.h);
  const z = close ? Math.max(1.18, Math.min(1.3, 1 / base)) : 1.18;   // closer crop for small sizes, as far as the source allows without enlarging
  const k = base * z;
  const sw = W / k, sh = H / k; const target = faceRight ? 0.64 : 0.36;
  const sx = clamp(focus.fx * prepared.w - target * sw, 0, prepared.w - sw);
  const sy = clamp((focus.fy + 0.08) * prepared.h - sh * 0.42, 0, prepared.h - sh);
  ctx.save(); ctx.fillStyle = '#050505'; ctx.fillRect(0, 0, W, H);
  drawGradedRect(ctx, prepared, { x: sx, y: sy, w: sw, h: sh }, 0, 0, W, H, 0.14);
  const g = ctx.createLinearGradient(faceRight ? 0 : W, 0, faceRight ? W * 0.55 : W * 0.45, 0);   // a soft shadow on the empty side only — no text sits on it
  g.addColorStop(0, 'rgba(5,5,5,0.42)'); g.addColorStop(1, 'rgba(5,5,5,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const gb = ctx.createLinearGradient(0, H * 0.72, 0, H); gb.addColorStop(0, 'rgba(5,5,5,0)'); gb.addColorStop(1, 'rgba(5,5,5,0.40)'); ctx.fillStyle = gb; ctx.fillRect(0, H * 0.72, W, H * 0.28);
  ctx.drawImage(makeVignette(W, H, 0.5), 0, 0);
  const s = { logo, grain: makeGrain(1, 256, 'thumb') }; drawGrain(ctx, s, W, H, 0, 0.04);
  if (wordmark) { const x = faceRight ? W * 0.055 : W * 0.945; drawBrand(ctx, s, x, H * 0.925, Math.round(H * 0.026), faceRight ? 'left' : 'right', 0.9); }
  ctx.restore();
  return { layout: faceRight ? 'face-right' : 'face-left', titleText: null, wordmark: !!wordmark, sourceScale: +k.toFixed(3), sourcePx: `${Math.round(sw)}×${Math.round(sh)}`, lines: 0 };
}

// ═══ Frame-drop monitor (pure) ══════════════════════════════════════════════
export class Srv2FrameMonitor {
  constructor(fps) { this.fps = fps; this.interval = 1 / fps; this.last = null; this.drawn = 0; this.dropped = 0; this.maxGap = 0; this.paintMs = []; }
  tick(nowSec, paintMs) {
    if (this.last != null) {
      const gap = nowSec - this.last; this.maxGap = Math.max(this.maxGap, gap);
      if (gap > this.interval * 1.5) this.dropped += Math.max(0, Math.round(gap / this.interval) - 1);
    }
    this.last = nowSec; this.drawn++; if (paintMs != null) this.paintMs.push(paintMs);
  }
  summary(durationSec) {
    const expected = Math.round(durationSec * this.fps);
    const missing = Math.max(this.dropped, expected - this.drawn);
    const pct = expected ? +((missing / expected) * 100).toFixed(2) : 0;
    const pm = this.paintMs.slice().sort((a, b) => a - b);
    const p = (q) => (pm.length ? +pm[Math.min(pm.length - 1, Math.floor(q * pm.length))].toFixed(2) : null);
    return { expected, drawn: this.drawn, dropped: missing, droppedPct: pct, maxGapMs: +(this.maxGap * 1000).toFixed(1),
      paintMsP50: p(0.5), paintMsP95: p(0.95), warn: pct > SRV2_RENDER_CONFIG.dropWarnPct };
  }
}
// Bass level 0..1 from analyser bins (≈ 30–150 Hz), with adaptive normalisation and attack/release.
export function srv2BassFollower() {
  let env = 0, peak = 0.25;
  return function (bins, binHz) {
    const a = Math.max(1, Math.floor(30 / binHz)), b = Math.max(a + 1, Math.ceil(150 / binHz));
    let s = 0; for (let i = a; i < b && i < bins.length; i++) s += bins[i]; const v = s / Math.max(1, b - a) / 255;
    peak = Math.max(v, peak * 0.999); const n = clamp(v / Math.max(0.05, peak), 0, 1);
    const x = n * n; env = x > env ? env + (x - env) * 0.5 : env + (x - env) * 0.08; return env;
  };
}

// ═══ Browser: fonts, images, recording ══════════════════════════════════════
const MODULE_BASE = (() => { try { return new URL('.', import.meta.url).href; } catch (_) { return '/srv-studio-v2/'; } })();
let _fontsP = null;
export function srv2LoadFonts() {
  if (typeof FontFace === 'undefined' || typeof document === 'undefined') return Promise.resolve(false);
  if (!_fontsP) _fontsP = Promise.all(SRV2_FONT_FILES.map(async (f) => {
    const ff = new FontFace(f.family, `url(${MODULE_BASE}fonts/${f.file})`, { weight: f.weight, style: 'normal' });
    await ff.load(); document.fonts.add(ff);
  })).then(() => true).catch(() => false);
  return _fontsP;
}
export function srv2LoadImage(url) {
  return new Promise((resolve, reject) => {
    const im = new Image(); im.crossOrigin = 'anonymous'; im.decoding = 'async';
    im.onload = () => resolve(im); im.onerror = () => reject(new Error('Image could not be loaded: ' + url)); im.src = url;
  });
}
function canvasToBlob(c, type, q) { return new Promise((res) => c.toBlob((b) => res(b), type, q)); }
// A timer in a worker keeps ticking when the tab is in the background (main-thread timers are throttled).
function makeTicker(fps, onTick) {
  let w = null, id = null; const ms = 1000 / fps;
  try {
    const code = `let t=null,n=0,s=0;onmessage=e=>{if(e.data==='stop'){clearTimeout(t);return;}s=performance.now();n=0;const k=()=>{n++;postMessage(0);t=setTimeout(k,Math.max(0,s+n*${ms}-performance.now()));};k();};`;
    w = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
    w.onmessage = onTick; w.postMessage('start');
    return () => { w.postMessage('stop'); w.terminate(); };
  } catch (_) {
    const s = performance.now(); let n = 0; const k = () => { n++; onTick(); id = setTimeout(k, Math.max(0, s + n * ms - performance.now())); }; k();
    return () => clearTimeout(id);
  }
}
async function readAudio(input) {
  if (input instanceof ArrayBuffer) return input;
  if (input && typeof input.arrayBuffer === 'function') return input.arrayBuffer();
  if (typeof input === 'string') { const r = await fetch(input); if (!r.ok) throw new Error('Audio could not be loaded'); return r.arrayBuffer(); }
  throw new Error('No audio');
}

export function srv2AvatarProductionReady(a) {
  return !!a && !a.archived && a.collection === 'final' && !!(a.quality && a.quality.hdReady === true);
}

// Renders a Long or a Short in real time and returns the video, the thumbnail and measurements.
// SRV-STUDIO-V2-023 — on-screen lyrics are shown ONLY from a verified, time-coded source passed explicitly as
// opts.syncedLyrics = [{ text, start, end }] (seconds, as actually sung). Lyric timing is never estimated from the
// audio and lyric text is never taken from the package (the saved lyrics may differ from what Suno sang), so
// without a verified source the video renders with NO lyric lines and NO hook overlay — motion, avatar, title and
// brand are unchanged. Returns the validated lines, or [] when the source is missing or not trustworthy.
export function srv2VerifiedLyrics(synced, duration) {
  if (!Array.isArray(synced) || !synced.length) return [];
  const out = [];
  for (const x of synced) {
    const text = srv2StripEmoji(String((x && x.text) || '')).replace(/\s+/g, ' ').trim();
    const st = Number(x && x.start), en = Number(x && x.end);
    if (!text || !isFinite(st) || !isFinite(en) || st < 0 || en <= st || en > duration + 0.05) return [];
    if (out.length && st < out[out.length - 1].start) return []; // out of order → not trustworthy
    out.push({ start: +st.toFixed(2), end: +Math.min(en, duration - 0.2).toFixed(2), text });
  }
  return out;
}
// opts: { kind, audio (File|Blob|ArrayBuffer|url), avatar, imageUrl, title, syncedLyrics (verified only, see
//         srv2VerifiedLyrics), maxDuration, logoUrl, reactive, onProgress(msg, fraction), canvas (optional preview) }
export async function srv2RenderVideo(opts) {
  const kind = opts.kind === 'short' ? 'short' : 'long'; const cfg = SRV2_RENDER_CONFIG[kind];
  const say = (m, f) => { try { opts.onProgress && opts.onProgress(m, f); } catch (_) {} };
  // D4 (F-1): only final masters may enter production video (archived concept crops are refused here too).
  if (!srv2AvatarProductionReady(opts.avatar)) throw new Error('Only a final-master avatar can be used for production video (archived or unknown avatar refused)');
  if (typeof MediaRecorder === 'undefined') throw new Error('This browser cannot record video (MediaRecorder missing)');
  const mime = srv2PickMime((m) => MediaRecorder.isTypeSupported(m));
  if (!mime) throw new Error('This browser supports neither MP4 (H.264) nor WebM recording');
  const info = srv2MimeInfo(mime);
  say('Loading fonts, avatar and audio…', 0);
  const [fontsOk, img, ab, logo] = await Promise.all([
    srv2LoadFonts(), srv2LoadImage(opts.imageUrl || opts.avatar.src), readAudio(opts.audio),
    (opts.logoUrl || SRV2_BRAND.logoUrl) ? srv2LoadImage(opts.logoUrl || SRV2_BRAND.logoUrl).catch(() => null) : Promise.resolve(null),
  ]);
  const actx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 48000 });
  const buf = await actx.decodeAudioData(ab.slice(0));
  const ch = buf.getChannelData(0);
  // SRV-STUDIO-V2-029: a Short made from a Long plays a chosen section of the Long's song (opts.startSec, seconds).
  const startSec = Math.max(0, Math.min(Number(opts.startSec) || 0, Math.max(0, buf.duration - 1)));
  const duration = Math.min(buf.duration - startSec, kind === 'short' ? (opts.maxDuration || cfg.targetSec) : (opts.maxDuration || cfg.maxSec), cfg.maxSec);
  const verified = srv2VerifiedLyrics(opts.syncedLyrics, duration);
  const analysis = kind === 'short'
    ? srv2AnalyzeAudio(ch.subarray(Math.floor(startSec * buf.sampleRate)), buf.sampleRate, { lineCount: 0, windowSec: duration, fromStart: true })
    : srv2AnalyzeAudio(ch, buf.sampleRate, { lineCount: 0, windowSec: 30 });
  const timeline = kind === 'short'
    ? { duration, lines: verified }
    : srv2LongTimeline({ duration, chorusStart: analysis.chorusStart + analysis.vocalOnset, hook: '', seed: (opts.avatar && opts.avatar.id) + '|' + opts.title });
  say('Preparing the black-and-white grade…', 0);
  const prepared = srv2PrepareSource(img, opts.avatar && opts.avatar.crop);
  const fx = srv2NormalizeFx(opts.fx === undefined ? SRV2_FX_DEFAULTS : opts.fx); // production entry: D5 motion on by default
  const clean = opts.presentation !== 'legacy';
  const scene = srv2CreateScene({ kind, img, avatar: opts.avatar, title: opts.title, hook: '', timeline, logo, reactive: opts.reactive, prepared, fx, clean });

  const canvas = opts.canvas || mk(cfg.W, cfg.H); canvas.width = cfg.W; canvas.height = cfg.H;
  const ctx = canvas.getContext('2d', { alpha: false });
  srv2DrawFrame(ctx, scene, 0, 0, 0);

  // thumbnail now (independent of the recording)
  const th = SRV2_RENDER_CONFIG.thumb; const tc = mk(th.W, th.H);
  // The thumbnail may use a different approved image than the video (opts.thumbAvatar), chosen for this song.
  const thumbAvatar = opts.thumbAvatar && opts.thumbAvatar.id !== (opts.avatar && opts.avatar.id) ? opts.thumbAvatar : null;
  if (thumbAvatar && !srv2AvatarProductionReady(thumbAvatar)) throw new Error('Only a final-master image can be used for the thumbnail');
  const thumbPrepared = thumbAvatar ? srv2PrepareSource(await srv2LoadImage(thumbAvatar.src), thumbAvatar.crop) : prepared;
  const thumbInfo = Object.assign(srv2PaintThumbnail(tc.getContext('2d'), thumbPrepared, thumbAvatar || opts.avatar, { W: th.W, H: th.H, logo, wordmark: !clean || kind === 'short', close: clean && kind === 'long' }), { avatarId: (thumbAvatar || opts.avatar || {}).id || null });
  const thumbBlob = await canvasToBlob(tc, th.type, th.quality);

  // captureStream(0) + requestFrame(): every painted frame becomes exactly one video frame (captureStream(fps)
  // samples the canvas on its own clock and silently skips frames when paints jitter).
  let stream = canvas.captureStream(0); let vtrack = stream.getVideoTracks()[0];
  if (!vtrack || typeof vtrack.requestFrame !== 'function') { stream = canvas.captureStream(cfg.fps); vtrack = null; }
  const src = actx.createBufferSource(); src.buffer = buf;
  const gain = actx.createGain(); const an = actx.createAnalyser(); an.fftSize = 2048; an.smoothingTimeConstant = 0.6;
  const dest = actx.createMediaStreamDestination();
  src.connect(gain); gain.connect(dest); gain.connect(an);
  const tracks = stream.getVideoTracks().concat(dest.stream.getAudioTracks());
  const rec = new MediaRecorder(new MediaStream(tracks), { mimeType: mime, videoBitsPerSecond: cfg.videoBitsPerSecond, audioBitsPerSecond: cfg.audioBitsPerSecond });
  const chunks = []; rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  const stopped = new Promise((res) => { rec.onstop = res; });
  const bins = new Uint8Array(an.frequencyBinCount); const binHz = actx.sampleRate / an.fftSize; const bass = srv2BassFollower();
  const mon = new Srv2FrameMonitor(cfg.fps); let hidden = 0;
  const onVis = () => { if (document.hidden) hidden++; }; document.addEventListener('visibilitychange', onVis);

  await actx.resume();
  // Wait for the audio clock to actually run (it can stall after resume), so the video has no black lead-in.
  for (let c0 = actx.currentTime, i = 0; actx.currentTime === c0 && i < 300; i++) await new Promise((r) => setTimeout(r, 10));
  const t0 = actx.currentTime + 0.1; const fadeSec = kind === 'short' ? 1.5 : 3;
  if (startSec > 0) { gain.gain.setValueAtTime(0, t0); gain.gain.linearRampToValueAtTime(1, t0 + 0.4); } // no click at a mid-song cut
  gain.gain.setValueAtTime(1, t0 + Math.max(0, duration - fadeSec)); gain.gain.linearRampToValueAtTime(0, t0 + duration);
  rec.start(1000); src.start(t0, startSec, duration);
  const started = performance.now(); let frame = 0; let lastSay = -1;
  await new Promise((resolve) => {
    const stop = makeTicker(cfg.fps, () => {
      const t = actx.currentTime - t0;
      if (t >= duration) { stop(); resolve(); return; }
      an.getByteFrequencyData(bins); const lv = bass(bins, binHz);
      const p0 = performance.now(); srv2DrawFrame(ctx, scene, Math.max(0, t), lv, frame++); if (vtrack) vtrack.requestFrame(); mon.tick(performance.now() / 1000, performance.now() - p0);
      const sec = Math.floor(t); if (sec !== lastSay && sec % 2 === 0) { lastSay = sec; say(`Rendering ${kind.toUpperCase()} ${cfg.W}×${cfg.H} · ${Math.max(0, sec)}s / ${Math.round(duration)}s — keep this tab open`, Math.max(0, t) / duration); }
    });
  });
  srv2DrawFrame(ctx, scene, duration, 0, frame++); if (vtrack) vtrack.requestFrame();
  await new Promise((r) => setTimeout(r, 300));
  rec.stop(); try { src.stop(); } catch (_) {} await stopped;
  document.removeEventListener('visibilitychange', onVis);
  try { await actx.close(); } catch (_) {}
  stream.getTracks().forEach((tr) => tr.stop());
  const blob = new Blob(chunks, { type: info.type });
  const m = mon.summary(duration);
  const stats = {
    version: SRV2_RENDER_VERSION, kind, mime, container: info.container, videoCodec: info.video, audioCodec: info.audio,
    width: cfg.W, height: cfg.H, fps: cfg.fps, videoBitsPerSecondTarget: cfg.videoBitsPerSecond, audioBitsPerSecondTarget: cfg.audioBitsPerSecond,
    durationSec: +duration.toFixed(2), audioDurationSec: +buf.duration.toFixed(2), startSec: +startSec.toFixed(2), sizeBytes: blob.size,
    measuredKbps: Math.round((blob.size * 8) / duration / 1000), renderSec: +((performance.now() - started) / 1000).toFixed(1),
    captureMode: vtrack ? 'requestFrame' : 'captureStream(fps)', frames: m, hiddenDuringRender: hidden > 0, fontsLoaded: !!fontsOk, maxSourceUpscale: +scene.stats.maxUpscale.toFixed(2),
    analysis, hooks: timeline.hooks || [], lyricLines: (timeline.lines || []).length,
    lyrics: verified.length ? 'verified-sync' : 'off (no verified lyric timing)',
    avatarId: opts.avatar && opts.avatar.id, logo: !!logo, fx, standard: clean ? SRV_STUDIO_STANDARD : 'legacy',
    thumb: Object.assign({ width: th.W, height: th.H, type: th.type, bytes: thumbBlob ? thumbBlob.size : 0 }, thumbInfo),
  };
  return { blob, mime, ext: info.ext, stats, thumbBlob };
}
