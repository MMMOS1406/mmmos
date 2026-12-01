// Silk Road Voices songwriter (CEO order 2026-11-30): the ONE place that writes a Silk Road Voices song package.
// It replaces every earlier Persian prompt and its gates; there is no fallback generator.
// Built from the benchmark study of 2026-11-30 (research only: no benchmark line, title or melody is used).
// Silk Road Voices only: nothing here is shared with SRV Studio.
import { SRVF_ARTIST, SRVF_EXCLUDE_STYLES, SRVF_TARGETS, srvfCheckPackage, srvfSongName, srvfFinglish, srvfNormFa } from './srvFarsiStandard.mjs';
import { modelRequest, modelReply, providerFailureCode, providerFailureMessage } from './modelRequest.mjs';

export const SRVF_SONGWRITER_VERSION = 'silk-road-songwriter-1';
export const SRVF_SONGWRITER_MODEL = 'claude-sonnet-5-5';

export const SRVF_SYSTEM = `You are the songwriter and music director of Silk Road Voices, a Persian Deep House channel with one female singer.
You write ONE original song package and return it as ONE JSON object. Nothing else.

THE SONG
- Persian (Farsi), sung by one woman to one person. Almost always a love relationship: longing, distance, waiting, a goodbye, a memory,
  devotion, a second chance, the joy of being close. Choose what this song needs; there is no fixed mood list.
- Conversational Persian, the way people actually speak and sing today (محاوره): می‌دونم، نمی‌تونم، می‌خوام، چشات، دوسِت دارم، دیگه، مثه.
  Not formal written Persian, not translated English, not imitation classical poetry.
- One clear emotional situation that moves: verse 1 sets it, verse 2 goes one step further, the chorus says the feeling.
- Concrete images where they serve the feeling (night, rain, eyes, hands, a photo, a road, a voice). Never a list of images,
  never a scene that replaces the two people.
- Natural rhyme: lines 2 and 4 of a stanza usually rhyme, often with a repeated closing word. Keep one singable rhythm through the song.
- Short lines, about 4 to 7 words, easy to breathe and to pronounce when sung. Never more than 10 words.
- Stanzas of 4 lines. The chorus is simpler than the verses, built around ONE memorable hook phrase that contains or equals the title,
  with open vowels that can be held. Repetition is welcome where a singer would repeat.
- Original. Never reuse a line, title or melody from any existing song, and never name an artist.

STRUCTURE (write these headers exactly, in this order, each on its own line)
[Intro]
[Verse 1]
[Chorus]
[Verse 2]
[Chorus]
[Bridge]
[Final Chorus]
[Outro]
- [Intro] and [Outro] carry no lyrics. [Bridge] is 2 to 4 lines. Write every chorus out in full each time.
- Between 20 and 32 sung lines in total. No other tags, no stage directions, no Latin letters inside the lyrics.

SUNO STYLE PROMPT (field "sunoPrompt", English, 450 to 850 characters)
It must say, in natural producer language: Persian Deep House; the tempo as a number between ${SRVF_TARGETS.bpm.min} and ${SRVF_TARGETS.bpm.max} BPM;
one soft, expressive female vocal in Persian with clear natural pronunciation, close and warm; the singing starts within about 15 seconds;
warm or melancholic piano; santur (or another Persian string) answering the voice between lines when it suits the song;
deep rolling bass that stays controlled so the voice is clear; a soft steady four-beat pulse with light percussion; airy pads and a wide stereo image;
a chorus melody that opens up and is easy to remember; a short instrumental break; a natural ending; length 3:10 to 3:50.
Vary instruments and wording to fit THIS song. Say what to play, never what to avoid. Never name a person, a band or a channel.

OUTPUT - one JSON object, no markdown:
{
  "title": "short Persian title (1 to 4 words), the phrase that is sung. No emoji, no punctuation",
  "titleFinglish": "Latin spelling of the title as pronounced (not a translation)",
  "hook": "the chorus hook line in Persian, exactly as written in the chorus",
  "lyrics": "the full lyrics with the headers above, lines separated by \\n",
  "sunoPrompt": "the style prompt",
  "intro": "2 to 3 English sentences for the video description: what the song is about, the voice and instruments, when to listen. Plain and specific",
  "concept": "one English sentence: the emotional premise of this song"
}`;

export function srvfUserPrompt({ memory, feedback = [], theme = '' } = {}) {
  const m = memory || {};
  const list = (a, n) => (a || []).slice(0, n).map((x) => '- ' + String(x).slice(0, 120)).join('\n');
  const out = ['Write one new Silk Road Voices song.'];
  if (theme) out.push('Direction requested for this song: ' + String(theme).slice(0, 600));
  if (m.title && m.title.length) out.push('Titles already used (never reuse or closely vary):\n' + list(m.title, 60));
  if (m.hook && m.hook.length) out.push('Hook lines already used (never reuse):\n' + list(m.hook, 40));
  if (m.concept && m.concept.length) out.push('Premises already used (choose a different situation):\n' + list(m.concept, 30));
  if (feedback && feedback.length) out.push('Your previous attempt was rejected. Fix every point:\n' + list(feedback, 10));
  return out.join('\n\n');
}

export function srvfParseReply(text) {
  const s = String(text || '');
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try { const o = JSON.parse(s.slice(a, b + 1)); return o && typeof o === 'object' && !Array.isArray(o) ? o : null; } catch (_) { return null; }
}

// The saved package. Artist, format and genre are the business configuration: the reply can never change them.
export function srvfFinalize(raw, { memory } = {}) {
  if (!raw) return { ok: false, errors: ['The songwriter reply could not be read.'], warnings: [] };
  const str = (k) => String(raw[k] || '').replace(/\r\n/g, '\n').trim();
  const pkg = {
    title: srvfSongName(str('title')),
    titleFinglish: srvfFinglish(str('titleFinglish')),
    hook: str('hook'),
    lyrics: str('lyrics'),
    sunoPrompt: str('sunoPrompt').replace(/\s*\n\s*/g, ' '),
    excludeStyles: SRVF_EXCLUDE_STYLES,
    srvIntro: str('intro'),
    concept: str('concept'),
    artist: SRVF_ARTIST,
    vocal: 'female',
    mood: '',
    mode: SRVF_ARTIST,
    contentFormat: 'long',
    srvSongwriter: SRVF_SONGWRITER_VERSION,
  };
  pkg.thumbnailText = pkg.title;
  const check = srvfCheckPackage(pkg, { memory });
  return { ok: check.ok, errors: check.errors, warnings: check.warnings, pkg: { ...pkg, srvChecks: { at: null, errors: check.errors, warnings: check.warnings } } };
}

// Silk Road Voices memory only (engine_id srv_farsi). Historical memory is read, never changed, here.
export async function srvfLoadMemory({ fetchImpl = globalThis.fetch, supabaseUrl, supabaseKey } = {}) {
  const out = { title: [], hook: [], concept: [] };
  if (!supabaseKey) return out;
  await Promise.all(Object.keys(out).map(async (type) => {
    const r = await fetchImpl(`${supabaseUrl}/rest/v1/generation_memory?engine_id=eq.srv_farsi&memory_type=eq.${type}&select=value&order=created_at.desc&limit=${type === 'title' ? 400 : 120}`,
      { headers: { apikey: supabaseKey, Authorization: 'Bearer ' + supabaseKey } });
    if (!r.ok) throw new Error('memory_unavailable_' + r.status);
    out[type] = (await r.json()).map((x) => String(x.value || '').trim()).filter(Boolean);
  }));
  return out;
}

async function callModel({ fetchImpl, apiKey, user, timeoutMs }) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetchImpl('https://api.anthropic.com/v1/messages', {
      method: 'POST', signal: ctl.signal,
      headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify(modelRequest({ model: SRVF_SONGWRITER_MODEL, maxTokens: 6000, system: SRVF_SYSTEM, user })),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error((d && d.error && d.error.message) || 'model_http_' + r.status), { status: r.status });
    return modelReply(d);
  } finally { clearTimeout(timer); }
}

// One request = one attempt. The caller retries (at most 3) with the reasons of the rejected attempt.
export async function srvfHandle(body, { fetchImpl = globalThis.fetch, apiKey, supabaseUrl, supabaseKey } = {}) {
  const b = body || {};
  const format = String(b.contentFormat || b.format || 'long').toLowerCase();
  if (format === 'short') return { status: 400, json: { success: false, code: 'srv_farsi_short_from_long', error: 'Silk Road Voices Shorts are cut from a published Long; no new song is written.' } };
  if (!apiKey) return { status: 500, json: { success: false, error: 'API key not configured.' } };
  let memory;
  try { memory = await srvfLoadMemory({ fetchImpl, supabaseUrl, supabaseKey }); }
  catch (e) { return { status: 503, json: { success: false, error: 'Song memory could not be read, so nothing was written. Try again.', detail: e.message } }; }
  const feedback = Array.isArray(b.feedback) ? b.feedback.map((x) => String(x).slice(0, 200)).slice(0, 10) : [];
  let reply;
  try { reply = await callModel({ fetchImpl, apiKey, user: srvfUserPrompt({ memory, feedback, theme: b.theme }), timeoutMs: 55000 }); }
  catch (e) { return { status: 502, json: { success: false, code: providerFailureCode(e.status), error: providerFailureMessage(e.status, e.message) } }; }
  if (reply.problem === 'declined') return { status: 200, json: { success: false, code: 'model_declined', error: 'The songwriter declined this request. Write a different direction for the song and try again.' } };
  if (reply.problem) return { status: 502, json: { success: false, code: 'model_temporary_failure', error: 'The songwriter reply was ' + (reply.problem === 'cut_off' ? 'cut off' : 'empty') + '. Try again.' } };
  const res = srvfFinalize(srvfParseReply(reply.text), { memory });
  if (!res.ok) return { status: 200, json: { success: false, code: 'srv_farsi_checks_failed', failed: res.errors } };
  return { status: 200, json: { success: true, engineType: 'suno', package: res.pkg, warnings: res.warnings } };
}

export { srvfNormFa };
