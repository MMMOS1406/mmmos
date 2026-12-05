/* The production queue of both music businesses (CEO orders 2026-11-30 and 2026-12-05).
 * MMMOS owns the production sequence; the VA Agent owns publishing dates and times. Nothing here is a publishing schedule.
 * PURE rules only: they receive what exists and answer which production tasks are missing and in what order they are worked.
 * They never write, publish or generate.
 *  - one weekly cycle, in this order: SRV Studio Long, SRV Studio Short of it, Silk Road Voices Long, Silk Road Voices Short of it;
 *  - one Mix per business per calendar month, assigned with the week of the month's fourth Monday (after four weekly cycles);
 *  - the current week and the next one are available, so production can run ahead; a Short never waits for publication;
 *  - an unfinished queue does not grow: at most two open Longs per business;
 *  - a finished or cancelled task keeps its week or month filled; test tasks neither fill nor block anything. */
(function (root) {
  var CLOSED = ['done', 'uploaded', 'verified', 'cancelled', 'canceled', 'discarded', 'archived', 'complete', 'completed'];
  var CHANNELS = ['SRV English', 'SRV Farsi']; // sequence order
  var POSITION = { 'SRV English': { long: 1, short: 2, mix: 5 }, 'SRV Farsi': { long: 3, short: 4, mix: 6 } };
  var MAX_OPEN_LONGS = 2;
  var PAIRING_FROM = '2026-W50'; // from this week every Long task has its own Short task from the start
  var LAUNCH_WEEK = '2026-W49';  // the CEO's backlog of 2026-12-05 (four Shorts, both December Mixes) is worked in this cycle
  var MIX_FROM = '2026-12';      // first month the Mix is assigned automatically; assigned at once for that month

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
  function addDays(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12); }
  function mondayOf(d) { return addDays(d, -((d.getDay() + 6) % 7)); }
  function fourthWeekOf(month) {
    var y = +month.slice(0, 4), m = +month.slice(5, 7) - 1, first = new Date(y, m, 1, 12);
    return weekKey(addDays(first, (8 - first.getDay()) % 7 + 21));
  }
  function parseDay(s) { var m = /^(\d{4})-(\d\d)-(\d\d)/.exec(String(s || '')); return m ? new Date(+m[1], +m[2] - 1, +m[3], 12) : null; }
  function formatOf(t) {
    if (!t) return '';
    if (t.isMix || t.srvMixTask || t.contentFormat === 'mix') return 'mix';
    var f = t.cadenceFormat || t.contentFormat;
    if (f === 'long' || f === 'short') return f;
    if (t.isLong === true || /^long/i.test(String(t.contentType || ''))) return 'long';
    return 'short';
  }
  function isCancelled(t) { return !!t && (!!t.cancelledAt || !!t.srvRetired || /^(cancelled|canceled|discarded)$/i.test(String(t.status || ''))); }
  function isOpen(t) { return !!t && !isCancelled(t) && CLOSED.indexOf(String(t.status || '').toLowerCase()) < 0; }
  function isTest(t) { return !!t && (t.isTest === true || /\[(TEST|manual-test)\]/i.test(String(t.name || '') + ' ' + String(t.assignmentReason || ''))); }
  function periodOf(t, format) {
    if (t.cadencePeriod) return t.cadencePeriod;
    var d = parseDay(t.isoDate) || (t.createdAt ? new Date(t.createdAt) : null);
    return d ? (format === 'mix' ? monthKey(d) : weekKey(d)) : '';
  }
  // The Long task a Short task belongs to, when it is tied to one.
  function pairedLongId(t) {
    if (!t || formatOf(t) !== 'short') return null;
    if (t.cadenceShortOfTask != null) return t.cadenceShortOfTask;
    return t.srvShortRequestedFrom != null ? t.srvShortRequestedFrom : null;
  }
  // The weekly cycle a task is worked in.
  function cycleOf(t) {
    if (t.queueCycle) return t.queueCycle;
    var f = formatOf(t);
    if (f !== 'mix') return periodOf(t, f);
    var month = periodOf(t, f);
    if (!/^\d{4}-\d\d$/.test(month)) return '';
    return month === MIX_FROM ? LAUNCH_WEEK : fourthWeekOf(month);
  }
  function mine(tasks, name) { return (tasks || []).filter(function (t) { return t && t.engine === name && !isTest(t); }); }

  // The production queue: every open task of the music businesses, in the order it is worked.
  function queue(tasks) {
    var open = [];
    CHANNELS.forEach(function (name) {
      var all = mine(tasks, name);
      all.filter(isOpen).forEach(function (t) {
        var of = pairedLongId(t);
        if (of != null && all.some(function (x) { return formatOf(x) === 'long' && String(x.id) === String(of) && isCancelled(x); })) return; // its Long was cancelled
        open.push(t);
      });
    });
    return open.sort(function (a, b) {
      return String(cycleOf(a)).localeCompare(String(cycleOf(b))) || POSITION[a.engine][formatOf(a)] - POSITION[b.engine][formatOf(b)] || (Number(a.id) || 0) - (Number(b.id) || 0);
    });
  }
  function nextTask(tasks, name) { return queue(tasks).filter(function (t) { return t.engine === name; })[0] || null; }

  // input: { now: Date (company day), tasks: [...], slots: {}, channels: { name: { paused, shortsOn, mixOn } },
  //          published: { name: [{ pkgId, taskId, day: Date, hasShort }] }   finished Longs on YouTube that may still need a Short
  //          shortMade: { name: { longTaskId: true } } }                    Long tasks whose Short package already exists
  // output: { create: [{ engine, format, period, queueCycle, slotKey, pairIndex?, pairTaskId?, source? }], skipped: { name: { format: reason } } }
  function plan(input) {
    var now = input.now || new Date(), slots = input.slots || {}, tasks = input.tasks || [];
    var weeks = [now, addDays(now, 7)];
    var out = { create: [], skipped: {} };
    CHANNELS.forEach(function (name) { out.skipped[name] = {}; });
    var channel = function (name) { return (input.channels || {})[name] || {}; };
    var planned = function (name, format) { return out.create.filter(function (s) { return s.engine === name && s.format === format; }); };
    var add = function (spec) { out.create.push(spec); return out.create.length - 1; };
    var skip = function (name, format, why) { out.skipped[name][format] = why; };

    weeks.forEach(function (day) {
      var week = weekKey(day);
      CHANNELS.forEach(function (name) {
        var c = channel(name), all = mine(tasks, name);
        if (c.paused) return skip(name, 'long', 'business_paused');
        var longKey = name + '|long|' + week;
        if (all.some(function (t) { return formatOf(t) === 'long' && periodOf(t, 'long') === week; }) || slots[longKey]) return;
        if (all.filter(function (t) { return formatOf(t) === 'long' && isOpen(t); }).length + planned(name, 'long').length >= MAX_OPEN_LONGS) return skip(name, 'long', 'queue_full');
        var at = add({ engine: name, format: 'long', period: week, queueCycle: week, slotKey: longKey });
        if (week >= PAIRING_FROM && c.shortsOn !== false) add({ engine: name, format: 'short', period: week, queueCycle: week, pairIndex: at, slotKey: null });
      });
    });

    CHANNELS.forEach(function (name) {
      var c = channel(name), all = mine(tasks, name);
      if (c.paused) { skip(name, 'short', 'business_paused'); return skip(name, 'mix', 'business_paused'); }
      var shorts = all.filter(function (t) { return formatOf(t) === 'short'; });
      var made = ((input.shortMade || {})[name]) || {};
      var hasShortFor = function (longId, pkgId) {
        return !!made[String(longId)] || shorts.some(function (s) { return (longId != null && String(pairedLongId(s)) === String(longId)) || (pkgId && String(s.cadenceShortSource || '') === String(pkgId)); });
      };
      if (c.shortsOn === false) skip(name, 'short', 'shorts_not_switched_on');
      else {
        // a Long task that is still without its Short task
        all.filter(function (t) { return formatOf(t) === 'long' && !isCancelled(t) && periodOf(t, 'long') >= PAIRING_FROM; }).forEach(function (t) {
          var key = name + '|short|of:' + t.id;
          if (hasShortFor(t.id, null) || slots[key]) return;
          add({ engine: name, format: 'short', period: periodOf(t, 'long'), queueCycle: periodOf(t, 'long'), pairTaskId: t.id, slotKey: key });
        });
        // a finished Long on YouTube that has no Short and no Short task
        (((input.published || {})[name]) || []).forEach(function (l) {
          var key = name + '|short|src:' + l.pkgId;
          if (l.hasShort || slots[key] || hasShortFor(l.taskId, l.pkgId)) return;
          if (l.taskId != null && (slots[name + '|short|of:' + l.taskId] || out.create.some(function (s) { return s.engine === name && s.pairTaskId != null && String(s.pairTaskId) === String(l.taskId); }))) return;
          var week = weekKey(l.day || now), cycle = week < LAUNCH_WEEK ? LAUNCH_WEEK : week;
          add({ engine: name, format: 'short', period: cycle, queueCycle: cycle, source: l, slotKey: key });
        });
      }
      // the monthly Mix
      if (c.mixOn === false) return skip(name, 'mix', 'mix_not_switched_on');
      var current = monthKey(now);
      var months = [monthKey(addDays(new Date(now.getFullYear(), now.getMonth(), 1, 12), -1)), current].concat(weeks.map(function (d) { return monthKey(mondayOf(d)); }));
      months.filter(function (m, i) { return months.indexOf(m) === i && m >= MIX_FROM; }).sort().forEach(function (m) {
        var due = m < current || (m === MIX_FROM && current >= MIX_FROM) || weeks.some(function (d) { var mon = mondayOf(d); return monthKey(mon) === m && mon.getDate() >= 22; });
        var key = name + '|mix|' + m;
        if (!due || slots[key] || all.some(function (t) { return formatOf(t) === 'mix' && periodOf(t, 'mix') === m; })) return;
        add({ engine: name, format: 'mix', period: m, queueCycle: m === MIX_FROM ? LAUNCH_WEEK : fourthWeekOf(m), slotKey: key });
      });
    });
    return out;
  }

  var REASONS = { business_paused: 'the business is paused', shorts_not_switched_on: 'Shorts are not switched on', mix_not_switched_on: 'the Mix builder is not switched on', queue_full: 'two Longs are still open' };
  root.MMMCadence = { plan: plan, queue: queue, nextTask: nextTask, formatOf: formatOf, isOpen: isOpen, isTest: isTest, isCancelled: isCancelled, pairedLongId: pairedLongId, cycleOf: cycleOf, periodOf: periodOf, fourthWeekOf: fourthWeekOf, weekKey: weekKey, monthKey: monthKey, isoDay: isoDay, CHANNELS: CHANNELS, REASONS: REASONS };
})(typeof window !== 'undefined' ? window : globalThis);
