// The two music songwriters against a stand-in that behaves like the real text provider (2026-12-01).
// Earlier tests used a stand-in that accepted any model and any setting, so a retired model went unnoticed.
// This one refuses retired/unknown models and the settings claude-sonnet-5-5 rejects, and answers with a thinking
// block before the text. No network, no database, no cost. Run: node tests/srv/test_music_text_models.mjs
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

let pass = 0, fail = 0;
const ok = (name, cond, detail) => { if (cond) { pass++; console.log('PASS  ' + name); } else { fail++; console.log('FAIL  ' + name + (detail ? '  — ' + JSON.stringify(detail).slice(0, 600) : '')); } };
const J = (b, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });

// Active on the Claude API on 2026-12-01 (platform.claude.com model deprecations page).
const ACTIVE = new Set(['claude-sonnet-5-5', 'claude-sonnet-5', 'claude-sonnet-4-6', 'claude-haiku-4-5-20251001', 'claude-haiku-4-5', 'claude-haiku-5-5', 'claude-opus-5-5']);
function providerRules(b) {
  if (!ACTIVE.has(b.model)) return [404, 'not_found_error', 'model: ' + b.model + ' was not found.'];
  if (b.model === 'claude-sonnet-5-5') {
    if (['temperature', 'top_p', 'top_k'].some((k) => k in b)) return [400, 'invalid_request_error', 'sampling parameters are not supported'];
    if (b.thinking && !['adaptive', 'between_tools'].includes(b.thinking.type)) return [400, 'invalid_request_error', 'thinking.type not supported'];
    if (b.thinking && b.thinking.type === 'between_tools' && (Object.keys(b.thinking).length !== 1 || ['xhigh', 'max'].includes(b.output_config?.effort))) return [400, 'invalid_request_error', 'between_tools limits'];
    if (b.tool_choice && ['any', 'tool'].includes(b.tool_choice.type)) return [400, 'invalid_request_error', 'tool_choice not supported'];
    if (b.messages.at(-1).role !== 'user') return [400, 'invalid_request_error', 'assistant prefill is not supported'];
  }
  if (!Number.isInteger(b.max_tokens) || !Array.isArray(b.messages) || !b.messages.length) return [400, 'invalid_request_error', 'malformed request'];
  return null;
}

const SESSION_SECRET = 'stand-in-session-secret'; const { createHmac: _hm } = await import('node:crypto');
const CEO_PASS = (() => { const p = Buffer.from(JSON.stringify({ sub: 'ceo', exp: Date.now() + 36e5 })).toString('base64url'); return p + '.' + _hm('sha256', SESSION_SECRET).update(p).digest('base64url'); })();   // synthetic
const calls = [];
let nextReply = '', nextStop = 'end_turn', nextStatus = 0;
globalThis.fetch = async (u, o = {}) => {
  const s = String(u && u.url ? u.url : u);
  if (s.startsWith('https://api.anthropic.com/v1/messages')) {
    const b = JSON.parse(o.body); calls.push(b);
    if (nextStatus) return J({ type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } }, nextStatus);
    const bad = providerRules(b);
    if (bad) return J({ type: 'error', error: { type: bad[1], message: bad[2] } }, bad[0]);
    return J({ type: 'message', model: b.model, stop_reason: nextStop, content: nextStop === 'refusal' ? [] : [{ type: 'thinking', thinking: '', signature: 'x' }, { type: 'text', text: nextReply }] });
  }
  if (s.includes('/rest/v1/ceo_auth_config')) return J([{ key: 'ceo_session_secret_production', value: SESSION_SECRET }, { key: 'ceo_pin_hash_production', value: 'x' }]);
  if (s.includes('/rest/v1/app_settings?key=eq.srv_studio_v2_enabled')) return J([{ value: 'true' }]);
  if (s.includes('/rest/v1/app_settings')) return J([]);
  if (s.includes('/rest/v1/generation_memory')) return J([]);
  throw new Error('unexpected outbound call ' + s.slice(0, 80));
};
process.env.ANTHROPIC_API_KEY = 'stand-in';
process.env.SUPABASE_SERVICE_KEY = 'stand-in';
process.env.SUPABASE_URL = 'https://stand-in.supabase.test';

const handler = (await import(repo + '/api/generate.js')).default;
const M = await import(repo + '/lib/modelRequest.mjs');
const call = async (body) => {
  const res = { code: 200, body: null, setHeader() {}, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; }, end() { return this; } };
  await handler({ method: 'POST', body, headers: { 'x-mmm-ceo-session': CEO_PASS } }, res);
  return res;
};
const reset = () => { calls.length = 0; nextStop = 'end_turn'; nextStatus = 0; };

const verse = ['می‌دونم امشب بارون میاد', 'پشت پنجره منتظرم', 'صدای تو توی خونه‌ست', 'من هنوزم دوسِت دارم'];
const lines = ['[Intro]', '[Verse 1]', ...verse, '[Chorus]', 'بمون کنارم امشب', 'بمون کنارم باز', 'چشات که می‌خنده', 'می‌شه یه آواز',
  '[Verse 2]', 'عکست هنوز روی میزه', 'دستام سرده بی تو', 'خیابونا خیسن امشب', 'من موندم و اسم تو',
  '[Chorus]', 'بمون کنارم امشب', 'بمون کنارم باز', 'چشات که می‌خنده', 'می‌شه یه آواز', '[Bridge]', 'اگه بری از این خونه', 'کی می‌مونه با من',
  '[Final Chorus]', 'بمون کنارم امشب', 'بمون کنارم باز', 'چشات که می‌خنده', 'می‌شه یه آواز', '[Outro]'].join('\n');
const farsiReply = JSON.stringify({ title: 'بمون کنارم', titleFinglish: 'Bemoon Kenaram', hook: 'بمون کنارم امشب', lyrics: lines,
  sunoPrompt: 'Persian Deep House at 120 BPM, one soft expressive female vocal in Persian with clear natural pronunciation, close and warm, singing starts within about 15 seconds, warm melancholic piano, santur answering the voice between lines, deep rolling bass kept controlled, soft steady four-beat pulse with light percussion, airy pads and a wide stereo image, a chorus melody that opens up, a short instrumental break, a natural ending, length 3:10 to 3:50.',
  intro: 'A song about asking someone to stay. A soft female voice over warm piano and rolling bass. For night drives.', concept: 'Asking someone to stay one more night.' });
const studioReply = JSON.stringify({ title: 'Stay Until Morning', concept: 'one more night', hook: 'stay until morning', lyrics: '[Verse 1]\nYou left the door half open\n[Chorus]\nStay until morning', sunoPrompt: 'Emotional deep house, 123 BPM, female vocal', bpm: 123, thumbnailText: 'Stay' });

// ── Silk Road Voices ──
reset(); nextReply = farsiReply;
let r = await call({ engine: 'SRV Farsi', contentFormat: 'long', taskName: 'test' });
ok('Silk Road: the provider accepts the request and a package comes back', r.code === 200 && r.body.success === true && r.body.package.title === 'بمون کنارم' && r.body.package.artist === 'Female', r.body);
ok('Silk Road: current model, thinking kept low, room for the whole reply, no rejected settings', calls.length === 1 && calls[0].model === 'claude-sonnet-5-5' && calls[0].thinking?.type === 'between_tools' && calls[0].max_tokens >= 6000 && !('temperature' in calls[0]), calls[0] && { m: calls[0].model, t: calls[0].thinking, mt: calls[0].max_tokens });

// ── SRV Studio ──
reset(); nextReply = studioReply;
r = await call({ engine: 'SRV English', contentFormat: 'long', contentType: 'Long', mood: 'Female — Emotional', taskName: 'test', srvStudioV2: true });
ok('SRV Studio: the provider accepts the request and a package comes back', r.code === 200 && r.body.success === true && r.body.package.title === 'Stay Until Morning', r.body);
ok('SRV Studio: current model and the Studio standard prompt, not the Silk Road one', calls.length === 1 && calls[0].model === 'claude-sonnet-5-5' && !/Silk Road/.test(calls[0].system) && calls[0].max_tokens >= 6000, calls[0] && calls[0].model);
reset(); nextReply = '{"title":"Fallback","lyrics":"a","sunoPrompt":"b"}';
r = await call({ engine: 'SRV English', contentFormat: 'long', contentType: 'Long', mood: 'Female — Emotional', taskName: 'test' });
ok('SRV Studio fallback route (V2 not requested) also uses a current model', calls.length === 1 && calls[0].model === 'claude-sonnet-5-5' && r.code === 200, [r.code, r.body && r.body.error, calls[0] && calls[0].model]);

// ── what the operator sees when the provider fails ──
for (const [engine, extra] of [['SRV Farsi', {}], ['SRV English', { srvStudioV2: true, contentType: 'Long', mood: 'Female — Emotional' }]]) {
  const req = { engine, contentFormat: 'long', taskName: 'test', ...extra };
  reset(); nextStatus = 529; r = await call(req);
  ok(engine + ': an overloaded provider is reported as temporary', r.code === 502 && r.body.code === 'model_temporary_failure' && /Temporary problem/.test(r.body.error), r.body);
  reset(); nextStop = 'refusal'; nextReply = ''; r = await call(req);
  ok(engine + ': a declined request is reported, never saved as a song', r.body.success !== true && r.body.code === 'model_declined', r.body);
  reset(); nextStop = 'max_tokens'; nextReply = '{"title":"cut'; r = await call(req);
  ok(engine + ': a cut-off reply is reported, never saved as a song', r.body.success !== true && r.body.code === 'model_temporary_failure' && /cut off/.test(r.body.error), r.body);
}
ok('a retired model or rejected request is reported as a system problem for Engineering', M.providerFailureCode(404) === 'model_system_failure' && M.providerFailureCode(400) === 'model_system_failure' && M.providerFailureCode(401) === 'model_system_failure' && M.providerFailureCode(429) === 'model_temporary_failure' && /System problem/.test(M.providerFailureMessage(404, '{"error":{"message":"model: x was not found."}}')));
ok('the stand-in itself refuses the retired model', providerRules({ model: 'claude-sonnet-4-5', max_tokens: 1, messages: [{ role: 'user', content: 'x' }] })?.[0] === 404);

// ── no music path may name a retired model ──
const fs = await import('node:fs');
const read = (f) => fs.readFileSync(path.join(repo, f), 'utf8');
const retired = /claude-(sonnet-4-5|sonnet-4-2|opus-4-1|3)/;
ok('Silk Road songwriter names no retired model', !retired.test(read('lib/srvFarsiSongwriter.mjs')));
const gen = read('api/generate.js');
ok('SRV Studio generator names no retired model', !retired.test(gen.slice(gen.indexOf('async function srvStudioV2Generate'))) && /SRV_STUDIO_MODEL = 'claude-sonnet-5-5'/.test(gen));
const ops = read('api/ops.js');
const body = (name) => { const i = ops.indexOf('async function ' + name); return ops.slice(i, ops.indexOf('\nasync function ', i + 10)); };
ok('SRV automation metadata and caption helper name no retired model', !retired.test(body('srvBuildPackage')) && !retired.test(body('srvEnglishRegenCaption')));
ok('package route: SRV Studio never gets the retired model', /engineId === 'srv_english' \? 'claude-sonnet-5-5'/.test(body('generatePackage')));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
