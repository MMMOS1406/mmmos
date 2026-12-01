/* Release cadence of both music businesses (CEO order 2026-11-30): per business one Long a week, one Short a week and one Mix a month.
 * PURE planning only: it receives what exists and answers which production tasks are missing. It never writes, publishes or generates.
 * Rules:
 *  - never more than one OPEN production task of a format per business (a backlog never grows);
 *  - one task per format per week (Mix: per month); a cancelled or finished task still fills its slot;
 *  - a Short needs a published Long that has no Short yet; a Mix needs enough published Longs; otherwise nothing is created and the reason says why;
 *  - test tasks never fill or block a slot. */
(function (root) {
  var CLOSED = ['done', 'uploaded', 'verified', 'cancelled', 'canceled', 'discarded', 'archived', 'complete', 'completed'];
  var MIX_MIN_SONGS = 6;
  var FORMATS = ['long', 'short', 'mix'];

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function isoDay(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  // ISO week of a local date: '2026-W49'
  function weekKey(d) {
    var t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    var day = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - day);
    var y = t.getUTCFullYear();
    return y + '-W' + pad(Math.ceil(((t - Date.UTC(y, 0, 1)) / 86400000 + 1) / 7));
  }
  function monthKey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1); }
  function parseDay(s) { var m = /^(\d{4})-(\d\d)-(\d\d)/.exec(String(s || '')); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; }
  function formatOf(t) {
    if (!t) return '';
    if (t.isMix || t.srvMixTask || t.contentFormat === 'mix') return 'mix';
    var f = t.cadenceFormat || t.contentFormat;
    if (f === 'long' || f === 'short') return f;
    if (t.isLong === true || /^long/i.test(String(t.contentType || ''))) return 'long';
    return 'short';
  }
  function isOpen(t) { return !!t && !t.cancelledAt && !t.srvRetired && CLOSED.indexOf(String(t.status || '').toLowerCase()) < 0; }
  function isTest(t) { return !!t && (t.isTest === true || /\[(TEST|manual-test)\]/i.test(String(t.name || '') + ' ' + String(t.assignmentReason || ''))); }
  function periodOf(t, format) {
    if (t.cadencePeriod) return t.cadencePeriod;
    var d = parseDay(t.isoDate) || (t.createdAt ? new Date(t.createdAt) : null);
    return d ? (format === 'mix' ? monthKey(d) : weekKey(d)) : '';
  }

  // input: { now: Date, business: { name, paused, shortsOn, mixOn }, tasks: [...], publishedLongs: [{ pkgId, taskId, hasShort }], mixedThisMonth: bool, slots: {} }
  // output: { create: [{ format, period, slotKey, source? }], skipped: { long: reason, short: reason, mix: reason } }
  function plan(input) {
    var now = input.now || new Date(), b = input.business || {}, slots = input.slots || {};
    var mine = (input.tasks || []).filter(function (t) { return t && t.engine === b.name && !isTest(t); });
    var longs = input.publishedLongs || [];
    var out = { create: [], skipped: {} };
    FORMATS.forEach(function (format) {
      var period = format === 'mix' ? monthKey(now) : weekKey(now);
      var slotKey = b.name + '|' + format + '|' + period;
      var skip = function (why) { out.skipped[format] = why; };
      if (b.paused) return skip('business_paused');
      if (format === 'short' && b.shortsOn === false) return skip('shorts_not_switched_on');
      if (format === 'mix' && b.mixOn === false) return skip('mix_not_switched_on');
      var same = mine.filter(function (t) { return formatOf(t) === format; });
      if (same.some(isOpen)) return skip('one_already_open');
      if (same.some(function (t) { return periodOf(t, format) === period; })) return skip('slot_already_filled');
      if (slots[slotKey]) return skip('slot_already_used'); // created earlier and removed by hand: not re-created
      if (format === 'short') {
        var src = longs.filter(function (l) { return !l.hasShort; });
        if (!src.length) return skip('no_published_long_without_short');
        out.create.push({ format: format, period: period, slotKey: slotKey, source: src[src.length - 1] });
        return;
      }
      if (format === 'mix') {
        if (input.mixedThisMonth) return skip('mix_already_published_this_month');
        if (longs.length < MIX_MIN_SONGS) return skip('not_enough_published_longs');
      }
      out.create.push({ format: format, period: period, slotKey: slotKey });
    });
    return out;
  }
  // The task that is due next: open production tasks, Long before Short before Mix, oldest first.
  function nextTask(tasks, name) {
    var order = { long: 0, short: 1, mix: 2 };
    return (tasks || []).filter(function (t) { return t && t.engine === name && !isTest(t) && isOpen(t); })
      .sort(function (a, b) { return order[formatOf(a)] - order[formatOf(b)] || String(a.isoDate || '').localeCompare(String(b.isoDate || '')) || (Number(a.id) || 0) - (Number(b.id) || 0); })[0] || null;
  }
  var REASONS = {
    business_paused: 'the business is paused', shorts_not_switched_on: 'Shorts are not switched on yet', mix_not_switched_on: 'the Mix builder is not switched on',
    one_already_open: 'one is already open', slot_already_filled: 'this period already has one', slot_already_used: 'this period was already used',
    no_published_long_without_short: 'no published Long is waiting for a Short', mix_already_published_this_month: 'this month already has a Mix', not_enough_published_longs: 'not enough published Longs yet',
  };
  root.MMMCadence = { plan: plan, nextTask: nextTask, formatOf: formatOf, isOpen: isOpen, isTest: isTest, weekKey: weekKey, monthKey: monthKey, isoDay: isoDay, REASONS: REASONS, MIX_MIN_SONGS: MIX_MIN_SONGS };
})(typeof window !== 'undefined' ? window : globalThis);
