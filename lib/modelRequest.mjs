// How the music businesses talk to the text model (2026-12-01). Technical plumbing only: each business keeps its own model
// setting, prompts and standards. Written after claude-sonnet-4-5 was retired on 2026-11-30.
//
// claude-sonnet-5-5 thinks by default and rejects several older settings. These songs and descriptions were written without
// thinking before, so thinking is kept at its lowest setting ('between_tools'), which keeps max_tokens for the reply itself.
export function modelRequest({ model, system, user, maxTokens }) {
  return {
    model,
    max_tokens: maxTokens,
    ...(model === 'claude-sonnet-5-5' ? { thinking: { type: 'between_tools' }, output_config: { effort: 'high' } } : {}),
    ...(system ? { system } : {}),
    messages: [{ role: 'user', content: user }],
  };
}

// The reply is read by block type, never by position. `problem` names a reply that must not be treated as a finished answer.
export function modelReply(data) {
  const blocks = (data && Array.isArray(data.content)) ? data.content : [];
  const text = blocks.filter((b) => b && (b.type === undefined || b.type === 'text')).map((b) => b.text || '').join('');
  const stop = data && data.stop_reason;
  const problem = stop === 'refusal' ? 'declined' : stop === 'max_tokens' ? 'cut_off' : !text.trim() ? 'empty' : null;
  return { text, problem };
}

// 'temporary' may succeed if tried again. 'system' will fail the same way until the configuration or code is changed
// (retired or unknown model, rejected request, bad credential): production holds and the failure goes to Engineering.
export function providerFailureKind(status) {
  return !status || status === 408 || status === 409 || status === 429 || status >= 500 ? 'temporary' : 'system';
}
export const providerFailureCode = (status) => (providerFailureKind(status) === 'system' ? 'model_system_failure' : 'model_temporary_failure');
// The sentence the operator reads on screen: what the provider said, and whether trying again can help.
export function providerFailureMessage(status, detail) {
  let said = String(detail || '');
  try { const j = JSON.parse(said); said = (j && j.error && j.error.message) || said; } catch (_) {}
  return 'The songwriter did not answer: ' + (said.slice(0, 300) || 'no reply') + (providerFailureKind(status) === 'system'
    ? ' — System problem: stop here and hand it to Engineering.' : ' — Temporary problem: try again in a few minutes.');
}
