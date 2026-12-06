// VA TASK CENTER — CEO-approved instructions, shown above Operator Mode (VA and Admin) and on the matching production task card.
// The server decides who may read or change what (CEO session for create/edit/approve/cancel; the VA reads approved tasks and reports a status).
// This file only draws it. All task text is escaped.
(function () {
  if (window.MMMTasks) return;
  var API = '/api/ops?action=';
  var BIZ = [['silk_road_voices', 'SRV Farsi'], ['srv_studio', 'SRV Studio']];
  var ENGINE = { 'SRV Farsi': 'silk_road_voices', 'SRV English': 'srv_studio' };
  var LABEL = { pending: 'Pending', in_progress: 'In Progress', completed: 'Completed', blocked: 'Blocked' };
  var COLOR = { pending: '#c9a84c', in_progress: '#60a5fa', completed: '#22c55e', blocked: '#ef4444' };
  var AREA = { general: 'Instructions', research: 'Study first', lyrics: 'Songwriting and lyrics', music: 'Music and Suno prompt', garageband: 'GarageBand and MP3 approval', image: 'Artist image and avatar', visual: 'Visualization', publishing: 'Title, description, thumbnail', quality: 'Final quality gate' };
  var ui = { biz: 'srv_studio', form: null, msg: '', openIds: {}, notes: {} };   // survives the app re-drawing the screen
  try { var b0 = sessionStorage.getItem('mmm_tc_biz'); if (b0 === 'silk_road_voices' || b0 === 'srv_studio') ui.biz = b0; } catch (e) { /* private window */ }
  var data = {};   // key: role|business -> { at, value, error }
  var lastWorkspace = '';
  // inside a business workspace (Admin) the matching tab is selected when the workspace changes; a manual tab choice is kept
  function followWorkspace() {
    var c = document.querySelector('#h2Ws .h2-crumb'); var t = c ? c.textContent : '';
    var w = /Silk Road Voices/.test(t) ? 'silk_road_voices' : (/SRV Studio/.test(t) ? 'srv_studio' : '');
    if (w && w !== lastWorkspace) { lastWorkspace = w; ui.biz = w; ui.form = null; ui.msg = ''; return true; }
    if (!w) lastWorkspace = '';
    return false;
  }

  function esc(s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function isCeo() { try { return typeof currentUser !== 'undefined' && !!currentUser && currentUser.id === 'admin'; } catch (e) { return false; } }
  function req(action, body) {
    var opt = body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {};
    return fetch(API + action, opt).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok && j.ok === true, status: r.status, j: j }; }); });
  }
  function load(business, ceo, force) {
    var key = (ceo ? 'ceo|' : 'va|') + business, d = data[key] = data[key] || { at: 0, value: null, error: null, pending: null };
    if (!force && d.value && Date.now() - d.at < 5000) return Promise.resolve(d);
    if (d.pending) return d.pending;
    d.pending = req((ceo ? 'creative_brief_list' : 'creative_brief_active') + '&business=' + business).then(function (x) {
      d.pending = null; d.at = Date.now();
      // anything that is not a real list (an older server, a stub, an error page) is a load failure — never "no tasks"
      if (x.ok && Array.isArray(x.j.briefs) && (!ceo || Array.isArray(x.j.tasks))) { d.value = x.j; d.error = null; } else { d.value = null; d.error = x.j.error || ('HTTP ' + x.status); } return d;
    }, function () { d.pending = null; d.at = Date.now(); d.value = null; d.error = 'network error'; return d; });
    return d.pending;
  }
  function css() {
    if (document.getElementById('tc-css')) return;
    var s = document.createElement('style'); s.id = 'tc-css';
    s.textContent = '.tc{margin:0 0 18px;padding:12px;border:1px solid rgba(201,168,76,.45);border-radius:12px;background:rgba(201,168,76,.06);font-size:13px;line-height:1.5;color:#e9e6dc;text-align:left}.tc-h{font-size:13px;font-weight:800;letter-spacing:2px;color:#c9a84c;margin-bottom:8px}' +
      '.tc-tabs{display:flex;gap:6px;margin-bottom:10px}.tc-tabs button{flex:1}.tc button{min-height:40px;padding:7px 12px;border-radius:8px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.06);color:#e5e7eb;font-size:12px;font-weight:700;cursor:pointer;margin:4px 6px 0 0}.tc button[aria-pressed="true"]{border-color:#c9a84c;background:rgba(201,168,76,.22);color:#fff}.tc button.g{border-color:rgba(34,197,94,.55);background:rgba(34,197,94,.16)}.tc button.r{border-color:rgba(239,68,68,.5);background:rgba(239,68,68,.12)}' +
      '.tc-i{border-top:1px solid rgba(255,255,255,.10);padding:10px 0 4px}.tc-t{font-weight:800;overflow-wrap:anywhere}.tc-m{font-size:11px;color:#a8a29e}.tc-s{display:inline-block;font-size:11px;font-weight:800;border:1px solid currentColor;border-radius:999px;padding:0 8px;margin-right:6px}.tc-pre{white-space:pre-wrap;overflow-wrap:anywhere;margin:6px 0}.tc summary{cursor:pointer;min-height:28px;font-weight:700}' +
      '.tc textarea,.tc input[type=text],.tc select{width:100%;box-sizing:border-box;background:#0d0d13;color:#e5e7eb;border:1px solid rgba(255,255,255,.18);border-radius:8px;padding:9px;font:13px/1.5 inherit;margin:4px 0}.tc-msg{color:#fbbf24;font-size:12px;margin-top:6px}';
    document.head.appendChild(s);
  }
  var pill = function (st) { return '<span class="tc-s" style="color:' + (COLOR[st] || '#9ca3af') + '">' + esc(LABEL[st] || st) + '</span>'; };
  var bodyHtml = function (instructions) { return Object.keys(instructions || {}).map(function (k) { return (k === 'general' ? '' : '<div class="tc-m">' + esc(AREA[k] || k) + '</div>') + '<div class="tc-pre" dir="auto">' + esc(instructions[k]) + '</div>'; }).join(''); };
  var scopeText = function (scope, ids, business) { return scope === 'task' ? 'Production task ' + (ids.join(', ') || '—') : 'All ' + (business === 'srv_studio' ? 'SRV Studio' : 'SRV Farsi') + ' production'; };
  var detail = function (id, inner) { return '<details data-tc-open="' + esc(id) + '"' + (ui.openIds[id] ? ' open' : '') + '><summary>Read the instructions</summary>' + inner + '</details>'; };

  /* ───── VA view: approved tasks only ───── */
  // A completed instruction is permanent knowledge, not outstanding work: it is kept in a closed section, never drawn as active.
  function vaItem(x) {
    var st = x.status.state;
    return '<div class="tc-i" data-tc-item="' + esc(x.brief_id) + '" data-tc-state="' + esc(st) + '">' + pill(st) + '<span class="tc-t" dir="auto">' + esc(x.title) + '</span><div class="tc-m">' + esc(scopeText(x.scope, x.task_ids, x.business)) + ' · approved version ' + x.version + (x.withheld.length ? ' · not for task ' + esc(x.withheld.join(', ')) + ' (running test)' : '') + (x.status.note ? ' · ' + esc(x.status.note) : '') + '</div>' +
      detail(x.brief_id, bodyHtml(x.instructions)) +
      '<input type="text" data-tc-note="' + esc(x.brief_id) + '" maxlength="600" placeholder="Note (required for Blocked)" value="' + esc(ui.notes[x.brief_id] || '') + '">' +
      ['in_progress', 'completed', 'blocked'].map(function (s) { return '<button type="button" data-tc="status" data-id="' + esc(x.brief_id) + '" data-version="' + x.version + '" data-state="' + s + '"' + (s === st ? ' aria-pressed="true"' : '') + '>' + LABEL[s] + '</button>'; }).join('') + '</div>';
  }
  var doneBox = function (html, n, key) { return n ? '<details data-tc-done-box' + (ui.openIds[key] ? ' open' : '') + '><summary data-tc-open-key="' + esc(key) + '">Completed instructions (' + n + ') — permanent history</summary>' + html + '</details>' : ''; };
  function vaList(d) {
    if (d.error) return '<div class="tc-msg">VA tasks could not be loaded (' + esc(d.error) + '). Reload before starting any production.</div>';
    if (!d.value) return '<div>Loading…</div>';
    var items = d.value.briefs; if (!items.length) return '<div>No approved tasks.</div>';
    var active = items.filter(function (x) { return x.status.state !== 'completed'; }), done = items.filter(function (x) { return x.status.state === 'completed'; });
    return (active.length ? active.map(vaItem).join('') : '<div data-tc-none style="font-weight:700;color:#22c55e">No outstanding instructions.</div>') + doneBox(done.map(vaItem).join(''), done.length, 'va|' + ui.biz);
  }
  /* ───── CEO view: every task, drafts included ───── */
  function ceoList(d) {
    if (d.error) return '<div class="tc-msg">VA tasks could not be loaded (' + esc(d.error) + ').</div>';
    if (!d.value) return '<div>Loading…</div>';
    var items = d.value.briefs;
    var rowOf = function (b) {
      var last = b.versions[b.versions.length - 1], pending = last && !last.decision ? last : null;
      var live = !b.withdrawn && b.approved_version !== null ? b.versions.filter(function (v) { return v.n === b.approved_version; })[0] : null;
      var shown = pending || live || last, c = shown.content;
      var reports = live ? b.reports.filter(function (r) { return r.version === live.n; }) : [], st = reports.length ? reports[reports.length - 1] : { state: 'pending', note: '' };
      var state = b.withdrawn ? '<span class="tc-s" style="color:#9ca3af">Cancelled</span>' : (live ? pill(st.state) : '<span class="tc-s" style="color:#f59e0b">Draft — not visible to the VA</span>');
      return '<div class="tc-i" data-tc-item="' + esc(b.id) + '">' + state + '<span class="tc-t" dir="auto">' + esc(c.title) + '</span><div class="tc-m">' + esc(scopeText(c.production_task_id ? 'task' : 'business', c.production_task_id ? [c.production_task_id] : [], ui.biz)) +
        (live ? ' · version ' + live.n + ' visible to the VA' : '') + (pending && live ? ' · your edit (version ' + pending.n + ') is waiting for approval' : '') + (st.note ? ' · VA note: ' + esc(st.note) : '') + '</div>' +
        detail(b.id, bodyHtml(c.instructions)) +
        (pending ? '<button type="button" class="g" data-tc="approve" data-id="' + esc(b.id) + '" data-version="' + pending.n + '">Approve</button>' : '') +
        '<button type="button" data-tc="edit" data-id="' + esc(b.id) + '">Edit</button>' +
        (live && st.state !== 'pending' ? '<button type="button" data-tc="status" data-id="' + esc(b.id) + '" data-version="' + live.n + '" data-state="pending">Set back to Pending</button>' : '') +
        (!b.withdrawn ? '<button type="button" class="r" data-tc="cancel" data-id="' + esc(b.id) + '">Cancel task</button>' : '') + '</div>';
    };
    var isDone = function (b) { var live = !b.withdrawn && b.approved_version !== null ? b.versions.filter(function (v) { return v.n === b.approved_version; })[0] : null; var last = b.versions[b.versions.length - 1]; if (!live || (last && !last.decision)) return false; var rs = b.reports.filter(function (r) { return r.version === live.n; }); return rs.length > 0 && rs[rs.length - 1].state === 'completed'; };
    var activeRows = items.filter(function (b) { return !isDone(b); }).map(rowOf).join(''), doneRows = items.filter(isDone).map(rowOf).join(''), nDone = items.filter(isDone).length;
    return (ui.form ? form(d) : '<button type="button" class="g" data-tc="new">+ New task</button>') + (activeRows || (items.length ? '<div data-tc-none style="font-weight:700;color:#22c55e">No outstanding instructions.</div>' : '<div>No tasks yet.</div>')) + doneBox(doneRows, nDone, 'ceo|' + ui.biz);
  }
  function form(d) {
    var f = ui.form;
    var opts = '<option value="">All production for this business</option>' + d.value.tasks.map(function (t) {
      var why = t.blocked === 'experiment_task_protected' ? ' — running test, protected' : (t.blocked ? ' — not available' : '');
      return '<option value="' + esc(t.id) + '"' + (why ? ' disabled' : '') + (f.production_task_id === t.id ? ' selected' : '') + '>Task ' + esc(t.id) + (t.test ? ' [test]' : '') + ' · ' + esc(t.name || 'Long') + why + '</option>';
    }).join('');
    return '<div class="tc-i"><div class="tc-t">' + (f.id ? 'Edit task' : 'New task') + '</div><input type="text" data-tc-f="title" maxlength="140" placeholder="Title" value="' + esc(f.title) + '">' +
      '<textarea data-tc-f="instructions" rows="10" maxlength="4000" placeholder="Write the instructions for the VA">' + esc(f.instructions) + '</textarea><div class="tc-m">' + f.instructions.length + ' / 4000</div>' +
      '<label class="tc-m">Production task (optional)<select data-tc-f="production_task_id">' + opts + '</select></label>' +
      '<button type="button" class="g" data-tc="save">Save</button><button type="button" data-tc="close-form">Close without saving</button><div class="tc-m">Saving keeps a draft. The VA sees it only after you approve it.</div></div>';
  }
  function draw(root) {
    var ceo = isCeo(), d = data[(ceo ? 'ceo|' : 'va|') + ui.biz] || { value: null, error: null };
    root.innerHTML = '<div class="tc"><div class="tc-h">📌 VA TASK CENTER</div><div class="tc-tabs">' + BIZ.map(function (b) { return '<button type="button" data-tc="biz" data-biz="' + b[0] + '" aria-pressed="' + (ui.biz === b[0]) + '">' + b[1] + '</button>'; }).join('') + '</div>' +
      (ceo ? ceoList(d) : vaList(d)) + (ui.msg ? '<div class="tc-msg" role="status">' + esc(ui.msg) + '</div>' : '') + '</div>';
    root.setAttribute('data-tc-state', d.value ? 'ready' : (d.error ? 'error' : 'loading'));
  }
  function redraw() { var r = document.querySelector('[data-tc-center]'); if (r) { css(); draw(r); } }
  function refresh(force) { return load(ui.biz, isCeo(), force).then(redraw); }

  function act(t) {
    var what = t.getAttribute('data-tc'), id = t.getAttribute('data-id'), ceo = isCeo();
    var d = data[(ceo ? 'ceo|' : 'va|') + ui.biz];
    if (what === 'biz') { ui.biz = t.getAttribute('data-biz'); ui.form = null; ui.msg = ''; try { sessionStorage.setItem('mmm_tc_biz', ui.biz); } catch (e) { /* ignore */ } redraw(); return refresh(true); }   // opening a view always reads the latest status
    if (!d || !d.value) return;
    if (what === 'new') { ui.form = { id: null, title: '', instructions: '', production_task_id: '' }; ui.msg = ''; return redraw(); }
    if (what === 'close-form') { ui.form = null; ui.msg = ''; return redraw(); }
    if (what === 'edit') { var b = d.value.briefs.filter(function (x) { return x.id === id; })[0]; var c = b.versions[b.versions.length - 1].content; ui.form = { id: id, title: c.title, instructions: Object.keys(c.instructions).map(function (k) { return (k === 'general' ? '' : (AREA[k] || k) + ':\n') + c.instructions[k]; }).join('\n\n'), production_task_id: c.production_task_id || '' }; ui.msg = ''; return redraw(); }
    var action, body;
    if (what === 'save') { var f = ui.form; if (!f.title.trim() || !f.instructions.trim()) { ui.msg = 'A title and instructions are required.'; return redraw(); } action = 'creative_brief_save'; body = { business: ui.biz, base_rev: d.value.rev, content: { title: f.title, instructions: f.instructions, production_task_id: f.production_task_id } }; if (f.id) body.brief_id = f.id; }
    else if (what === 'approve' || what === 'cancel') { if (what === 'cancel' && !window.confirm('Cancel this task? The VA will no longer see it.')) return; action = 'creative_brief_decide'; body = { business: ui.biz, base_rev: d.value.rev, brief_id: id, version: Number(t.getAttribute('data-version')), decision: what === 'approve' ? 'approve' : 'withdraw' }; }
    else if (what === 'status') { action = 'creative_brief_report'; body = { business: ui.biz, brief_id: id, version: Number(t.getAttribute('data-version')), state: t.getAttribute('data-state'), note: ui.notes[id] || '' }; }
    else return;
    t.disabled = true; ui.msg = 'Saving…'; redraw();
    // approve / cancel name an exact version: if only the list moved on (e.g. the VA reported a status), read it again and retry once
    var send = function () { return req(action, body).then(function (x) {
      if (x.ok || x.j.error !== 'conflict' || action !== 'creative_brief_decide') return x;
      return load(ui.biz, ceo, true).then(function (d2) { if (!d2.value) return x; body.base_rev = d2.value.rev; return req(action, body); });
    }); };
    send().then(function (x) {
      if (!x.ok) { ui.msg = 'Not saved: ' + (x.j.error === 'experiment_task_protected' ? 'that production task belongs to a running test.' : (x.j.detail || x.j.error || x.status)); }
      else { ui.msg = what === 'save' ? 'Saved as a draft — approve it to send it to the VA.' : what === 'approve' ? 'Approved — the VA can see it now.' : what === 'cancel' ? 'Cancelled.' : 'Status saved.'; if (what === 'save') ui.form = null; if (what === 'status') delete ui.notes[id]; }
      return refresh(true);
    }, function () { ui.msg = 'Not saved: network error.'; redraw(); });
  }
  document.addEventListener('click', function (e) { var t = e.target && e.target.closest ? e.target.closest('[data-tc]') : null; if (t) { e.preventDefault(); act(t); } });
  document.addEventListener('input', function (e) {
    var t = e.target; if (!t || !t.getAttribute) return;
    var f = t.getAttribute('data-tc-f'); if (f && ui.form) ui.form[f] = t.value;
    var n = t.getAttribute('data-tc-note'); if (n) ui.notes[n] = t.value;
  });
  document.addEventListener('toggle', function (e) {
    var k = e.target && e.target.getAttribute && e.target.getAttribute('data-tc-open'); if (k) ui.openIds[k] = e.target.open;
    var s = e.target && e.target.hasAttribute && e.target.hasAttribute('data-tc-done-box') && e.target.querySelector('summary[data-tc-open-key]'); if (s) ui.openIds[s.getAttribute('data-tc-open-key')] = e.target.open;
  }, true);

  /* ───── production task card ───── */
  function cardHtml(d, task) {
    if (d.error) return '<div class="tc"><div class="tc-msg">VA tasks could not be read. Reload before you continue — do not assume there are none.</div></div>';
    var id = String(task.id), items = d.value.briefs;
    var mine = task.experiment ? [] : items.filter(function (x) { return x.scope === 'task' ? x.task_ids.indexOf(id) >= 0 : true; });
    if (task.experiment) return items.some(function (x) { return x.scope === 'business' || x.withheld.indexOf(id) >= 0; }) ? '<div class="tc">This task belongs to a running test: follow the test instruction only. VA Task Center instructions do not apply here.</div>' : '';
    if (!mine.length) return '';
    var one = function (x) { return '<div class="tc-i" data-tc-item="' + esc(x.brief_id) + '" data-tc-state="' + esc(x.status.state) + '">' + pill(x.status.state) + '<span class="tc-t" dir="auto">' + esc(x.title) + '</span><div class="tc-m">' + esc(scopeText(x.scope, x.task_ids, x.business)) + ' · version ' + x.version + '</div>' + bodyHtml(x.instructions) + '</div>'; };
    var act = mine.filter(function (x) { return x.status.state !== 'completed'; }), fin = mine.filter(function (x) { return x.status.state === 'completed'; });
    return '<div class="tc"><div class="tc-h">📌 CEO-APPROVED VA TASKS FOR THIS PRODUCTION</div>' + (act.length ? act.map(one).join('') : '<div data-tc-none style="font-weight:700;color:#22c55e">No outstanding instructions for this production.</div>') +
      (fin.length ? '<details data-tc-done-box><summary>Completed instructions (' + fin.length + ') — permanent history</summary>' + fin.map(one).join('') + '</details>' : '') +
      '<div class="tc-m">Policies, publishing rules and any test instruction come first.</div></div>';
  }
  function fill() {
    var moved = followWorkspace();
    var c = document.querySelector('[data-tc-center]:not([data-tc-done])');
    if (c) { c.setAttribute('data-tc-done', '1'); css(); draw(c); refresh(false); }
    else if (moved && document.querySelector('[data-tc-center]')) { redraw(); refresh(true); }
    var cards = document.querySelectorAll('[data-tc-card]:not([data-tc-done])');
    Array.prototype.forEach.call(cards, function (el) {
      el.setAttribute('data-tc-done', '1'); css();
      var task = (typeof D !== 'undefined' && D.tasks || []).filter(function (t) { return String(t.id) === el.getAttribute('data-tc-card'); })[0]; if (!task) return;
      load(ENGINE[task.engine], false, false).then(function (d) { el.innerHTML = cardHtml(d, task); el.setAttribute('data-tc-state', d.error ? 'error' : 'ready'); });
    });
  }
  if (window.MutationObserver) new MutationObserver(fill).observe(document.documentElement, { childList: true, subtree: true });

  window.MMMTasks = {
    center: function () { return '<div data-tc-center></div>'; },
    taskCard: function (task) { return task && ENGINE[task.engine] ? '<div data-tc-card="' + esc(task.id) + '"></div>' : ''; },
  };
})();
