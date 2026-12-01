// CEO homepage → VA Task Center (CEO orders 2026-11-30). For each music business on its own: what the data shows per format, an instruction
// the CEO edits and approves, and what happened to it. It uses the existing VA Task Center (no second task list): "Approve and send" saves the text as a task
// and approves exactly that version. Nothing is created or changed without the CEO's click. All text is escaped.
(function () {
  if (window.MMMImprove) return;
  var API = '/api/ops?action=';
  var BUSINESS = { silk_road_voices: { name: 'Silk Road Voices', engine: 'SRV Farsi' }, srv_studio: { name: 'SRV Studio', engine: 'SRV English' } };
  var STORE = {}, repainter = null; // one state per business: nothing of one business is ever shown or sent for the other
  function st(biz) { return STORE[biz] || (STORE[biz] = { list: null, error: null, at: 0, loading: false, open: false, draft: null, title: '', msg: '', busy: false }); }
  var STATE = { pending: 'Pending', in_progress: 'In Progress', completed: 'Completed', blocked: 'Blocked' };
  function esc(s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function num(x) { return x === null || x === undefined || isNaN(x) ? 'not available' : Math.round(x * 10) / 10 + ''; }
  function mmss(s) { return s === null || s === undefined || isNaN(s) ? 'not available' : Math.floor(s / 60) + ':' + ('0' + Math.round(s % 60)).slice(-2); }
  // One line per format, each with the measures that matter for it. A figure YouTube did not report is said to be missing, never guessed.
  function formatLines(formats) {
    var f = formats || {}, out = [];
    var s = f.short, l = f.long, m = f.mix;
    out.push({ label: 'Shorts (discovery)', text: s ? num(s.views) + ' views · average view ' + mmss(s.avd_sec) + ' · subscribers by format are not collected' : 'no figures in this period' });
    out.push({ label: 'Long songs (watch time)', text: l ? num(l.watch_hours) + ' watch hours · average view ' + mmss(l.avd_sec) + ' · ' + num(l.views) + ' views' + (m ? ' (includes Mixes)' : '') : 'no figures in this period' });
    out.push({ label: 'Mixes (watch time)', text: m ? num(m.watch_hours) + ' watch hours · ' + num(m.views) + ' views · ' + num(m.videos) + ' video(s), identified by title' : 'no Mix figures in this period' });
    return out;
  }
  // The proposed instruction. Channel analytics and benchmark research are kept apart, and nothing is stated as a cause.
  function draftText(view) {
    var v = view || {}, lines = [];
    lines.push('What needs to change:');
    var ch = (v.changes || []).map(function (c) { return '- ' + c.verb + ': ' + c.text; });
    lines = lines.concat(ch.length ? ch : ['- (write the change you want)']);
    lines.push('', 'What is working (channel analytics):');
    lines = lines.concat((v.working || []).map(function (t) { return '- ' + t; }));
    lines.push('', 'What is not working (channel analytics):');
    lines = lines.concat((v.not_working || []).map(function (t) { return '- ' + t; }));
    lines.push('', 'Evidence by format' + (v.freshness && v.freshness.data_through ? ' (data through ' + v.freshness.data_through + ')' : '') + ':');
    lines = lines.concat(formatLines(v.formats).map(function (x) { return '- ' + x.label + ': ' + x.text; }));
    lines.push('', 'Benchmark findings (research, not our channel data):', '- (add any, or delete this part)');
    lines.push('', 'These are observations. The data does not show that music, lyrics, thumbnails or visuals caused any result.');
    return lines.join('\n');
  }
  function isCeo() { try { return typeof currentUser !== 'undefined' && !!currentUser && currentUser.id === 'admin'; } catch (e) { return false; } }
  function req(action, body) {
    var opt = body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {};
    return fetch(API + action, opt).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok && j.ok === true, status: r.status, j: j }; }); });
  }
  function repaint() { if (repainter) repainter(); }
  function load(biz, force) {
    var S = st(biz);
    if (!isCeo() || S.loading || (!force && S.at && Date.now() - S.at < 60000)) return Promise.resolve();
    S.loading = true;
    return req('creative_brief_list&business=' + biz).then(function (x) {
      if (x.ok && Array.isArray(x.j.briefs)) { S.list = x.j; S.error = null; } else { S.list = null; S.error = x.j.error || ('HTTP ' + x.status); }
    }, function () { S.list = null; S.error = 'network error'; }).then(function () { S.loading = false; S.at = Date.now(); repaint(); });
  }
  // Videos produced under a task: recorded on the package at publish (pkg.srvPublish.vaTasks).
  function resultsOf(biz, briefId) {
    var pk = (typeof D !== 'undefined' && D && Array.isArray(D.packages)) ? D.packages : [];
    return pk.filter(function (p) { return p && p.engine === BUSINESS[biz].engine && p.srvPublish && (p.srvPublish.vaTasks || []).some(function (t) { return t.briefId === briefId; }); })
      .map(function (p) { return { title: p.srvPublish.title || p.title, videoId: p.srvPublish.videoId || '', kind: p.srvPublish.kind || '', version: p.srvPublish.vaTasks.filter(function (t) { return t.briefId === briefId; })[0].version }; });
  }
  function sentHtml(biz) {
    var S = st(biz);
    if (S.error) return '<div class="h2f-ex">The VA Task Center could not be read (' + esc(S.error) + ').</div>';
    if (!S.list) return '<div class="h2f-ex">Loading the VA tasks…</div>';
    var live = S.list.briefs.filter(function (b) { return !b.withdrawn && b.approved_version !== null; }).slice(0, 4);
    if (!live.length) return '<div class="h2f-ex">No approved instruction is with the VA.</div>';
    return live.map(function (b) {
      var v = b.versions.filter(function (x) { return x.n === b.approved_version; })[0]; if (!v) return '';
      var r = b.reports.filter(function (x) { return x.version === v.n; }).slice(-1)[0] || { state: 'pending', note: '' };
      var res = resultsOf(biz, b.id);
      return '<div class="h2f-r" style="display:block"><b dir="auto">' + esc(v.content.title) + '</b><div class="h2f-ex">version ' + v.n + ' · ' + esc(STATE[r.state] || r.state) + (r.note ? ' · ' + esc(r.note) : '') + '</div>' +
        (res.length ? '<ul class="h2f-ul">' + res.map(function (x) { return '<li dir="auto">' + esc(x.title) + (x.videoId ? ' · <a class="h2f-a" href="https://studio.youtube.com/video/' + esc(x.videoId) + '/edit" target="_blank" rel="noopener">video ' + esc(x.videoId) + '</a>' : '') + (x.version !== v.n ? ' · under version ' + x.version : '') + '</li>'; }).join('') + '</ul>' : '<div class="h2f-ex">No video recorded under this instruction yet.</div>') + '</div>';
    }).join('');
  }
  function block(key, view) {
    if (!BUSINESS[key] || !isCeo()) return '';
    var S = st(key);
    S.view = view; if (!S.at && !S.loading) setTimeout(function () { load(key, false); }, 0);
    var rows = formatLines(view && view.formats).map(function (x) { return '<div class="h2f-r" style="display:block"><b>' + esc(x.label) + '</b><div class="h2f-ex">' + esc(x.text) + '</div></div>'; }).join('');
    var form = S.open
      ? '<input type="text" data-va-f="title" data-va-biz="' + key + '" maxlength="140" value="' + esc(S.title) + '" style="width:100%;box-sizing:border-box;margin:6px 0;padding:8px;background:#0d0d13;color:#e5e7eb;border:1px solid rgba(255,255,255,.18);border-radius:8px">' +
        '<textarea data-va-f="draft" data-va-biz="' + key + '" rows="14" maxlength="4000" style="width:100%;box-sizing:border-box;padding:8px;background:#0d0d13;color:#e5e7eb;border:1px solid rgba(255,255,255,.18);border-radius:8px;font:12px/1.5 inherit">' + esc(S.draft) + '</textarea>' +
        '<button type="button" class="h2f-b" data-va="send" data-va-biz="' + key + '"' + (S.busy ? ' disabled' : '') + '>Approve and send to the VA</button> <button type="button" class="h2f-b" data-va="close" data-va-biz="' + key + '">Close without sending</button>' +
        '<div class="h2f-ex">Applies to all ' + BUSINESS[key].name + ' production. The VA receives exactly this text; tasks inside a running test are not affected.</div>'
      : '<button type="button" class="h2f-b" data-va="prepare" data-va-biz="' + key + '">Prepare VA instruction</button>';
    return '<div data-va-improve="' + key + '"><div class="h2f-s">By format</div>' + rows + '<div class="h2f-s">Instructions with the VA</div>' + sentHtml(key) + form + (S.msg ? '<div class="h2f-msg" role="status">' + esc(S.msg) + '</div>' : '') + '</div>';
  }
  function send(biz) {
    var S = st(biz);
    if (S.busy) return;
    var title = S.title.trim(), text = S.draft.trim();
    if (!title || !text) { S.msg = 'A title and instructions are required.'; return repaint(); }
    if (/\((write the change you want|add any, or delete this part)\)/.test(text)) { S.msg = 'Replace or delete the placeholder lines before sending.'; return repaint(); }
    S.busy = true; S.msg = 'Sending…'; repaint();
    load(biz, true).then(function () {
      if (!S.list) throw new Error(S.error || 'unavailable');
      return req('creative_brief_save', { business: biz, base_rev: S.list.rev, content: { title: title, instructions: text } });
    }).then(function (a) {
      if (!a.ok) throw new Error(a.j.detail || a.j.error || a.status);
      return req('creative_brief_decide', { business: biz, base_rev: a.j.rev, brief_id: a.j.brief.id, version: a.j.brief.versions[a.j.brief.versions.length - 1].n, decision: 'approve' }).then(function (b) {
        if (!b.ok) throw new Error('saved as a draft but not approved (' + (b.j.detail || b.j.error || b.status) + ') — approve it in the VA Task Center');
        S.open = false; S.msg = 'Approved and sent. The VA reads it before the next production.';
      });
    }).catch(function (e) { S.msg = 'Not sent: ' + String(e && e.message || e); }).then(function () { S.busy = false; return load(biz, true); }).then(repaint);
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('[data-va]') : null; if (!t) return;
      var biz = t.getAttribute('data-va-biz'); if (!BUSINESS[biz]) return;
      e.preventDefault(); var a = t.getAttribute('data-va'), S = st(biz);
      if (a === 'prepare') { S.open = true; S.msg = ''; S.title = BUSINESS[biz].name + ' — improvement ' + new Date().toISOString().slice(0, 10); S.draft = draftText(S.view); repaint(); }
      else if (a === 'close') { S.open = false; S.msg = ''; repaint(); }
      else if (a === 'send') send(biz);
    });
    document.addEventListener('input', function (e) {
      var t = e.target, k = t && t.getAttribute && t.getAttribute('data-va-f'); if (!k) return;
      var biz = t.getAttribute('data-va-biz'); if (!BUSINESS[biz]) return;
      if (k === 'title') st(biz).title = t.value; else if (k === 'draft') st(biz).draft = t.value;
    });
  }
  window.MMMImprove = { block: block, setRepaint: function (fn) { repainter = fn; }, formatLines: formatLines, draftText: draftText, reload: function () { return Promise.all(Object.keys(BUSINESS).map(function (k) { return load(k, true); })); } };
})();
