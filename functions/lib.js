// VPEX notifications: the plain logic (no Firebase calls), so it can be tested on its own.
"use strict";

const APP_URL = "https://vpexdialer.com/";
const STALE_MS = 2 * 60 * 1000;          // a follow-up that came due more than 2 minutes ago is never queued
const DROP_MS = 6 * 60 * 60 * 1000;      // a queued alert more than 6 hours late is dropped instead of sent
const APPT_LEAD_MS = 10 * 60 * 1000;     // appointment reminders go out 10 minutes early

function str(v, max) { v = v == null ? "" : String(v); return max && v.length > max ? v.slice(0, max - 1) + "…" : v; }
function firstName(n) { return str(n).trim().split(/\s+/)[0] || ""; }
function isUid(u) { return typeof u === "string" && u.length >= 6 && u !== "me"; }

// Doc ids can't hold "/"; office "" means VPEX's original team (top-level collections).
function queueId(office, taskId) { return ((office || "_") + "__" + str(taskId)).replace(/[\/#\[\]\.\s]/g, "_").slice(0, 300); }

function isAppt(t) { return /^Appointment/.test(str(t && t.note)); }

// When (if ever) a task should ping the person it's assigned to.
function notifyAt(t, lead) {
  if (!t || t.done || typeof t.dueAt !== "number" || !isFinite(t.dueAt)) return null;
  if (lead && (lead.retired || lead.badNumber)) return null;
  // Routine "try again" calls after a no answer or voicemail stay in the dialer's queue; they don't buzz the phone.
  if (t.auto && t.type === "Call" && /^Try \d+/.test(str(t.note))) return null;
  return isAppt(t) ? t.dueAt - APPT_LEAD_MS : t.dueAt;
}

function assigneeOf(t, lead) {
  var u = t && t.assignee && t.assignee.uid;
  if (!isUid(u)) u = lead && lead.owner && lead.owner.uid;
  return isUid(u) ? u : null;
}

// Everything in one lead record that should become a queued alert, keyed by queue doc id.
function taskEntries(office, chunkId, data, now) {
  var out = new Map();
  var leads = (data && data.leads) || {};
  Object.keys(leads).forEach(function (leadId) {
    var lead = leads[leadId] || {};
    (Array.isArray(lead.tasks) ? lead.tasks : []).forEach(function (t) {
      if (!t || !t.id) return;
      var at = notifyAt(t, lead), uid = assigneeOf(t, lead);
      if (at == null || !uid) return;
      var e = {
        office: office || "", ck: chunkId, leadId: leadId, taskId: str(t.id, 120), uid: uid, at: at, dueAt: t.dueAt,
        leadName: str(lead.name || t.leadName || "a lead", 80), type: str(t.type || "Follow-up", 30), note: str(t.note, 200), appt: isAppt(t)
      };
      e.sig = [e.at, e.uid, e.note, e.leadName, e.type].join("|");
      out.set(queueId(office, t.id), e);
    });
  });
  return out;
}

// What one write to a lead record changes in the queue. Only tasks that are new or changed are (re)queued,
// so saving a record never re-sends an alert that already went out.
function diffQueue(office, chunkId, before, after, now) {
  var was = taskEntries(office, chunkId, before, now), will = taskEntries(office, chunkId, after, now);
  var upserts = [], removes = [];
  will.forEach(function (e, k) {
    var o = was.get(k);
    if (o && o.sig === e.sig) return;
    if (e.at < now - STALE_MS) { if (o) removes.push(k); return; }      // already past: the app shows it, no late buzz
    upserts.push(Object.assign({ id: k }, e));
  });
  was.forEach(function (e, k) { if (!will.has(k)) removes.push(k); });
  return { upserts: upserts, removes: removes };
}

// Handoffs that just landed on a closer (sent right away, once).
function handoffEvents(office, before, after, now) {
  var out = [], bl = (before && before.leads) || {}, al = (after && after.leads) || {};
  Object.keys(al).forEach(function (id) {
    var lead = al[id] || {}, h = lead.handoff;
    if (!h || h.seen || !h.to || !isUid(h.to.uid) || typeof h.at !== "number") return;
    if (now - h.at > DROP_MS || h.at - now > 5 * 60 * 1000) return;
    var p = (bl[id] || {}).handoff;
    if (p && p.at === h.at && p.to && p.to.uid === h.to.uid) return;
    out.push({ leadId: id, lead: lead, h: h, key: ((office || "_") + "__h_" + id + "_" + h.at).replace(/[\/#\[\]\.\s]/g, "_").slice(0, 300) });
  });
  return out;
}

// Open = not paused, and on a trial, paid (plus 7 days' grace) or free. Same test as the security rules.
function officeOpen(d, now) {
  if (!d) return false;
  if (d.locked === true) return false;
  if (d.plan === "comp") return true;
  if (d.plan === "paid") return now < (typeof d.paidThrough === "number" ? d.paidThrough : 99999999999999) + 7 * 86400000;
  if (d.plan === "trial") return typeof d.trialEnds === "number" && now < d.trialEnds;
  return false;
}

function safeTz(tz) {
  try { if (tz) { new Intl.DateTimeFormat("en-US", { timeZone: tz }); return tz; } } catch (e) {}
  return "America/New_York";
}
function fmtWhen(ts, tz, now) {
  tz = safeTz(tz);
  var day = function (t) { return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(t)); };
  var time = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(new Date(ts));
  var d = day(ts), n = day(now || Date.now()), tm = day((now || Date.now()) + 86400000);
  if (d === n) return "today " + time;
  if (d === tm) return "tomorrow " + time;
  return new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", month: "short", day: "numeric" }).format(new Date(ts)) + ", " + time;
}

function leadLink(office, leadId) {
  var q = [];
  if (office) q.push("o=" + encodeURIComponent(office));
  if (leadId) q.push("open=" + encodeURIComponent(leadId));
  return APP_URL + (q.length ? "?" + q.join("&") : "");
}

// The first part of a task note, the way the app shows it ("Interested — follow up while it's warm" -> that line).
function why(note) {
  var w = str(note).split(" · ")[0].trim();
  return w.length > 90 ? w.slice(0, 89) + "…" : w;
}

// One person's alerts from one run of the clock, turned into notifications. Appointments stay separate;
// three or more follow-ups due at once become one summary instead of a stack of buzzes.
function dueMessages(items) {
  var appts = items.filter(function (i) { return i.appt; }), rest = items.filter(function (i) { return !i.appt; });
  var out = appts.map(function (i) {
    var n = str(i.note).replace(/^Appointment\s*[—-]\s*/, "");
    return { kind: "appt", title: "Appointment in 10 min: " + i.leadName, body: n ? n.charAt(0).toUpperCase() + n.slice(1) : "Tap to open their file.", link: leadLink(i.office, i.leadId), tag: "vpex-lead-" + i.leadId, leadId: i.leadId, office: i.office };
  });
  if (rest.length >= 3) {
    var names = rest.slice(0, 3).map(function (i) { return i.leadName; });
    out.push({ kind: "due", title: rest.length + " follow-ups due now", body: names.join(", ") + (rest.length > 3 ? " and " + (rest.length - 3) + " more" : "") + ". Tap to start.",
      link: leadLink(rest[0].office, ""), tag: "vpex-due", leadId: "", office: rest[0].office });
  } else {
    rest.forEach(function (i) {
      var cb = /callback/i.test(i.note), fu = i.type === "Follow-up";
      var w = why(i.note);
      var title = (cb ? "Callback due: " : fu ? "Follow-up due: " : (i.type && i.type !== "Call" ? i.type + " due: " : "Call due: ")) + i.leadName;
      var body = cb ? "They asked you to call back now." : (w && !/^interested$/i.test(w) ? w : "Tap to open and call.");
      out.push({ kind: "due", title: title, body: body, link: leadLink(i.office, i.leadId), tag: "vpex-lead-" + i.leadId, leadId: i.leadId, office: i.office });
    });
  }
  return out;
}

function handoffMessage(office, ev, tz, now) {
  var h = ev.h, from = firstName(h.from && h.from.name) || "Your team";
  // "Call now": the setter just qualified them on the phone and they're waiting for the closer's call.
  var body = (h.now === true ? "Call now. They're expecting you." : typeof h.apptAt === "number" ? "Appointment " + fmtWhen(h.apptAt, tz, now) : "Tap to open their file.") + (h.note ? " · " + str(h.note, 120) : "");
  return { kind: "handoff", title: "New handoff from " + from + ": " + str(ev.lead.name || "a lead", 60), body: body, link: leadLink(office, ev.leadId), tag: "vpex-lead-" + ev.leadId, leadId: ev.leadId, office: office || "" };
}

function testMessage(office) {
  return { kind: "test", title: "Notifications are on", body: "Follow-ups and handoffs will show up here, even when VPEX is closed.", link: leadLink(office, ""), tag: "vpex-test", leadId: "", office: office || "" };
}

// The message Firebase Cloud Messaging sends to one phone.
function fcmMessage(token, m, ttlSec) {
  return {
    token: token,
    data: { kind: m.kind, leadId: m.leadId || "", office: m.office || "", link: m.link },
    webpush: {
      headers: { Urgency: "high", TTL: String(ttlSec || 3600) },
      notification: { title: m.title, body: m.body, icon: APP_URL + "vpex-icon-192.png", badge: APP_URL + "vpex-icon-96.png", tag: m.tag, renotify: true },
      fcmOptions: { link: m.link }
    }
  };
}

// Tokens that will never work again (app removed, notifications turned off): delete them.
function deadToken(code) {
  return code === "messaging/registration-token-not-registered" || code === "messaging/invalid-registration-token" || code === "messaging/invalid-argument";
}

// Office slug from a login email (name@office.vpex.app); "" for VPEX's original team.
function officeFromEmail(email) {
  var m = /@([a-z0-9-]{3,32})\.vpex\.app$/.exec(String(email || "").toLowerCase());
  return m ? m[1] : "";
}

// ---------- freeing a removed person's username ----------
// A login is username@<office>.vpex.app (VPEX's original team: username@<project>.firebaseapp.com). Removing someone used to
// leave that sign-in account behind, so the username stayed taken. freeLogin deletes it once the person is off the team.
function loginEmail(username, office, project) {
  const u = str(username).trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,30}$/.test(u)) return "";
  return u + "@" + (office ? office + ".vpex.app" : str(project) + ".firebaseapp.com");
}
// The account belongs to this office (and only this office): its email's domain is the office's own.
function loginInOffice(email, office, project) {
  const e = str(email).toLowerCase();
  if (office) return officeFromEmail(e) === office;
  return !!project && e.slice(-(project.length + 17)) === "@" + project + ".firebaseapp.com";
}

// ---------- morning summary ----------
var DIGEST_HOUR = 8;       // weekdays, in the 8 o'clock hour of the rep's own time zone (the clock runs at half past)
function localParts(ts, tz) {
  var p = new Intl.DateTimeFormat("en-US", { timeZone: safeTz(tz), hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", weekday: "short" }).formatToParts(new Date(ts));
  var g = function (k) { var x = p.filter(function (y) { return y.type === k; })[0]; return x ? x.value : ""; };
  return { date: g("year") + "-" + g("month") + "-" + g("day"), hour: Number(g("hour")) % 24, weekday: g("weekday") };
}
function digestDue(lp) { return lp.hour === DIGEST_HOUR && lp.weekday !== "Sat" && lp.weekday !== "Sun"; }
// First and last moments of the rep's local day, found to the minute (safe across clock changes).
function localDayBounds(now, tz) {
  var today = localParts(now, tz).date, lo, hi, mid;
  lo = now; hi = now + 26 * 3600000;
  while (hi - lo > 60000) { mid = Math.floor((lo + hi) / 2); if (localParts(mid, tz).date === today) lo = mid; else hi = mid; }
  var end = Math.floor(lo / 60000) * 60000 + 60000;        // midnight always falls on a whole minute
  lo = now - 26 * 3600000; hi = now;
  while (hi - lo > 60000) { mid = Math.floor((lo + hi) / 2); if (localParts(mid, tz).date === today) hi = mid; else lo = mid; }
  return { start: Math.floor(lo / 60000) * 60000 + 60000, end: end };
}
// What one rep has waiting today: open follow-ups due by the end of their day, and today's appointments.
function digestCounts(chunks, uid, now, tz) {
  var b = localDayBounds(now, tz), c = { waiting: 0, today: 0, appts: 0, firstAppt: null };
  (chunks || []).forEach(function (data) {
    var leads = (data && data.leads) || {};
    Object.keys(leads).forEach(function (id) {
      var lead = leads[id] || {};
      if (lead.retired || lead.badNumber || lead.dnc) return;
      (Array.isArray(lead.tasks) ? lead.tasks : []).forEach(function (t) {
        if (!t || t.done || typeof t.dueAt !== "number" || !isFinite(t.dueAt)) return;
        if (assigneeOf(t, lead) !== uid) return;
        if (isAppt(t)) {
          if (t.dueAt >= b.start && t.dueAt < b.end) { c.appts++; if (c.firstAppt == null || t.dueAt < c.firstAppt) c.firstAppt = t.dueAt; }
          return;
        }
        if (t.dueAt < b.end) { c.waiting++; if (t.dueAt >= b.start) c.today++; }
      });
    });
  });
  return c;
}
// ---------- holiday heads-up in the morning summary ----------
// Same federal holiday list (with names, observed weekdays included) as holidayNames()/usHolidays() in index.html, and the
// states whose STATE_HOURS entry has hol: true (no sales calls on legal holidays). tests/holiday_digest.js keeps both in step.
var HOL_STATES = { AL: 1, LA: 1, PA: 1, RI: 1 };
var ZONE_STATES = {};
("CT DE DC FL GA IN KY ME MD MA MI NH NJ NY NC OH PA RI SC VT VA WV ON QC NS NB PR VI AL AR IL IA KS LA MN MS MO NE ND OK SD TN TX WI MB " +
  "SK CO ID MT NM UT WY AB AZ CA NV OR WA BC AK HI").split(" ").forEach(function (st) { ZONE_STATES[st] = 1; });
function holidayNames(y) {
  var s = {};
  function key(t) { return t.getUTCFullYear() + "-" + ("0" + (t.getUTCMonth() + 1)).slice(-2) + "-" + ("0" + t.getUTCDate()).slice(-2); }
  function day(m, d) { return new Date(Date.UTC(y, m - 1, d)); }
  function nth(m, wd, n) { var f = day(m, 1).getUTCDay(); return day(m, 1 + ((wd - f + 7) % 7) + (n - 1) * 7); }
  function last(m, wd) { var e = new Date(Date.UTC(y, m, 0)); return new Date(e.getTime() - ((e.getUTCDay() - wd + 7) % 7) * 864e5); }
  function fixed(m, d, n) { var t = day(m, d), w = t.getUTCDay(); s[key(t)] = n; if (w === 6) s[key(day(m, d - 1))] = n + " (observed)"; if (w === 0) s[key(day(m, d + 1))] = n + " (observed)"; }
  fixed(1, 1, "New Year\u2019s Day"); fixed(6, 19, "Juneteenth"); fixed(7, 4, "Independence Day"); fixed(11, 11, "Veterans Day"); fixed(12, 25, "Christmas Day");
  if (new Date(Date.UTC(y + 1, 0, 1)).getUTCDay() === 6) s[y + "-12-31"] = "New Year\u2019s Day (observed)";
  [[nth(1, 1, 3), "Martin Luther King Jr. Day"], [nth(2, 1, 3), "Presidents Day"], [last(5, 1), "Memorial Day"], [nth(9, 1, 1), "Labor Day"],
    [nth(10, 1, 2), "Columbus Day"], [nth(11, 4, 4), "Thanksgiving"]].forEach(function (x) { s[key(x[0])] = x[1]; });
  return s;
}
function holidayOn(ymd) { return holidayNames(Number(String(ymd).slice(0, 4)))[ymd] || ""; }
// The lead's state the way the app reads it (leadState in index.html): the saved st, else the last 2-letter code in the notes.
function leadSt(l) {
  if (!l) return "";
  if (typeof l.st === "string") return l.st;
  var segs = String(l.notes || "").split("|");
  for (var i = segs.length - 1; i >= 0; i--) {
    var seg = segs[i].trim();
    if (!seg || /^p\.\d+$/i.test(seg) || /^alt:/i.test(seg) || seg.indexOf("@") !== -1) continue;
    var toks = seg.split(/\s+/);
    for (var j = toks.length - 1; j >= 0; j--) {
      var raw = toks[j].replace(/[^A-Za-z0-9]/g, "");
      if (!raw || /^\d+$/.test(raw)) continue;
      var up = raw.toUpperCase();
      if (up.length === 2 && ZONE_STATES[up] && (raw === up || toks.length <= 2)) return up;
      break;
    }
  }
  return "";
}
// Today, tomorrow or (on a Friday) Monday is a federal holiday: the rep's open follow-ups due by the end of that day for
// leads in a state that bans sales calls on it. { when: "today"|"tomorrow"|"Monday", name, n, states } or null.
function holidayHeads(chunks, uid, now, tz) {
  var today = localParts(now, tz), b = localDayBounds(now, tz), ymd = "", when = "", end = b.end;
  if (holidayOn(today.date)) { ymd = today.date; when = "today"; }
  else {
    var ahead = today.weekday === "Fri" ? [1, 3] : [1];
    for (var k = 0; k < ahead.length && !ymd; k++) {
      var t = b.end + (ahead[k] - 1) * 86400000 + 3 * 3600000, d = localParts(t, tz).date;
      if (holidayOn(d)) { ymd = d; when = ahead[k] === 1 ? "tomorrow" : "Monday"; end = localDayBounds(t, tz).end; }
    }
  }
  if (!ymd) return null;
  var n = 0, by = {};
  (chunks || []).forEach(function (data) {
    var leads = (data && data.leads) || {};
    Object.keys(leads).forEach(function (id) {
      var lead = leads[id] || {};
      if (lead.retired || lead.badNumber || lead.dnc) return;
      var st = leadSt(lead);
      if (!HOL_STATES[st]) return;
      var hit = (Array.isArray(lead.tasks) ? lead.tasks : []).some(function (t) {
        return t && !t.done && typeof t.dueAt === "number" && isFinite(t.dueAt) && !isAppt(t) && t.dueAt < end && assigneeOf(t, lead) === uid;
      });
      if (hit) { n++; by[st] = (by[st] || 0) + 1; }
    });
  });
  if (!n) return null;
  var states = Object.keys(by).sort(function (a, c) { return by[c] - by[a] || (a < c ? -1 : 1); });
  return { when: when, ymd: ymd, name: holidayOn(ymd).replace(" (observed)", ""), n: n, states: states };
}
function stList(a) { return a.length <= 1 ? a.join("") : a.length === 2 ? a[0] + " and " + a[1] : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]; }
function holidayLine(h) {
  if (!h || !h.n) return "";
  var who = h.n === 1 ? "1 lead" : h.n + " leads", st = stList(h.states);
  if (h.when === "today") return h.name + ": no sales calls in " + st + " today, so leave your " + who + " there for tomorrow.";
  return h.name + " is " + h.when + ": no sales calls in " + st + " then. Call your " + who + " there today.";
}
function digestMessage(name, c, office, tz) {
  var hl = holidayLine(c && c.hol);
  if (hl && c.hol.when !== "today") {   // a reason to call today even when nothing else is waiting
    var fn0 = firstName(name), b0 = digestMessage(name, Object.assign({}, c, { hol: null }), office, tz);
    var body0 = b0 ? b0.body.replace(/ Tap to start dialing\.$/, "") + " " + hl : hl;
    return { kind: "digest", title: "Good morning" + (fn0 ? ", " + fn0 : ""), body: body0 + " Tap to start dialing.",
      link: leadLink(office, ""), tag: "vpex-digest", leadId: "", office: office || "" };
  }
  if (!c || (!c.waiting && !c.appts)) return null;
  var n = function (x) { return Number(x).toLocaleString("en-US"); }, bits = [];
  if (c.waiting) bits.push(n(c.waiting) + " follow-up" + (c.waiting === 1 ? "" : "s") + " waiting" + (c.today && c.today < c.waiting ? " (" + n(c.today) + " new today)" : ""));
  if (c.appts) bits.push(c.appts + " appointment" + (c.appts === 1 ? "" : "s") + " today, first at " +
    new Intl.DateTimeFormat("en-US", { timeZone: safeTz(tz), hour: "numeric", minute: "2-digit" }).format(new Date(c.firstAppt)));
  var fn = firstName(name);
  return { kind: "digest", title: "Good morning" + (fn ? ", " + fn : ""), body: bits.join(" · ") + (hl ? ". " + hl : "") + (c.waiting ? (hl ? " " : ". ") + "Tap to start dialing." : hl ? "" : "."),
    link: leadLink(office, ""), tag: "vpex-digest", leadId: "", office: office || "" };
}

// ---------- Save check: are reps' calls and changes reaching the server? (hourly, office admins) ----------
// Logging a call (logOutcome in the app) sets the lead's calledAt and saves a call record with exactly that timestamp.
// So a lead called in the last day whose call record isn't on the server is a call that never arrived: from Nov 15 to
// Nov 24 every rep's call was refused and nobody knew for 9 days. This finds it within the hour. A call is given
// SAVE_GRACE to arrive (a phone on a weak signal sends it a little later). Each phone also reports how many calls and
// lead changes it's still holding (live.<uid>.h in the day's activity record, from the app's healthPush).
var SAVE_WINDOW = 24 * 3600000, SAVE_GRACE = 20 * 60000, SAVE_HOLD = 30 * 60000;
// UTC dates of the call records to read (the window, an hour either side)
function saveDates(now) {
  var out = [];
  for (var t = now - SAVE_WINDOW - 3600000; t <= now + 3600000; t += 3600000) { var d = utcDate(t); if (out.indexOf(d) < 0) out.push(d); }
  return out;
}
// chunks: lead records ({leads}); callDocs: call records ({calls}); acts: the days' activity records ({live});
// members: {uid: {name, role, active}}. Returns what didn't arrive, per person.
function saveAudit(chunks, callDocs, acts, members, now) {
  var have = {}, people = {}, missing = [], holding = [];
  (callDocs || []).forEach(function (d) { var c = (d && d.calls) || {}; Object.keys(c).forEach(function (k) { var x = c[k]; if (x && x.leadId && x.timestamp) have[x.leadId + "|" + x.timestamp] = 1; }); });
  var who = function (uid, name) { var m = (members || {})[uid] || {}; return str(m.name || name || "A rep"); };
  (chunks || []).forEach(function (ch) {
    var leads = (ch && ch.leads) || {};
    Object.keys(leads).forEach(function (id) {
      var l = leads[id]; if (!l || typeof l.calledAt !== "string") return;
      var t = Date.parse(l.calledAt); if (!(t >= now - SAVE_WINDOW && t <= now - SAVE_GRACE)) return;
      if (have[id + "|" + l.calledAt]) return;
      var o = l.owner || {}, uid = str(o.uid);
      missing.push({ leadId: id, at: l.calledAt, uid: uid });
      var p = people[uid] || (people[uid] = { uid: uid, name: who(uid, o.name), missing: 0, holding: 0 }); p.missing++;
    });
  });
  var latest = {};   // a key "`login`" is how the app saved a login starting with a digit before Dec 1: the same person
  (acts || []).forEach(function (a) { var lv = (a && a.live) || {}; Object.keys(lv).forEach(function (k) { var uid = k.replace(/`/g, ""), h = lv[k] && lv[k].h; if (h && typeof h.at === "number" && (!latest[uid] || h.at > latest[uid].at)) latest[uid] = h; }); });
  Object.keys(latest).forEach(function (uid) {
    var h = latest[uid], n = (Number(h.w) || 0) + (Number(h.u) || 0);
    if (!n || now - h.at > SAVE_WINDOW || now - h.at < 0) return;   // a report from the last day saying work is waiting
    var m = (members || {})[uid]; if (m && m.active === false) return;
    holding.push({ uid: uid, calls: Number(h.w) || 0, changes: Number(h.u) || 0, at: h.at });
    var p = people[uid] || (people[uid] = { uid: uid, name: who(uid), missing: 0, holding: 0 }); p.holding = n;
  });
  var list = Object.keys(people).map(function (k) { return people[k]; }).sort(function (a, b) { return (b.missing + b.holding) - (a.missing + a.holding) || (a.name < b.name ? -1 : 1); });
  return { missing: missing, holding: holding, people: list, sig: missing.map(function (x) { return x.leadId + "|" + x.at; }).sort().join(",") + "#" + holding.map(function (x) { return x.uid + ":" + (x.calls + x.changes); }).sort().join(",") };
}
// What to tell the office's admins. prev: what was last sent ({sig, at, open}). Alert when something new is missing or
// waiting, again every 4 hours while it lasts, and once more when it's all saved.
function saveDecision(r, prev, now) {
  prev = prev || {};
  if (!r.missing.length && !r.holding.length) return prev.open ? "clear" : null;
  if (!prev.open) return "alert";
  var parts = String(prev.sig || "").split("#"), seen = {};
  (parts[0] || "").split(",").concat((parts[1] || "").split(",").map(function (x) { return "h:" + x.split(":")[0]; })).forEach(function (k) { if (k) seen[k] = 1; });
  var fresh = r.missing.some(function (x) { return !seen[x.leadId + "|" + x.at]; }) || r.holding.some(function (x) { return !seen["h:" + x.uid]; });
  return fresh || now - (prev.at || 0) >= 4 * 3600000 ? "alert" : null;
}
function saveMessage(kind, r, office) {
  var link = leadLink(office, "");
  if (kind === "clear") return { kind: "savecheck", title: "Calls are saving again", body: "Every rep's calls from the last day have reached VPEX.", link: link, tag: "vpex-savecheck", leadId: "", office: office || "" };
  var bits = r.people.slice(0, 3).map(function (p) {
    var x = [];
    if (p.missing) x.push(p.missing + (p.missing === 1 ? " call" : " calls") + " didn't reach VPEX");
    if (p.holding) x.push(p.holding + (p.holding === 1 ? " save" : " saves") + " waiting on their phone");
    return firstName(p.name) + ": " + x.join(", ");
  });
  var more = r.people.length > 3 ? " (+" + (r.people.length - 3) + " more)" : "";
  return { kind: "savecheck", title: "Calls not saving", body: bits.join(" · ") + more + ". Ask them to open VPEX with signal so it can send them. Details in Live rep tracker.",
    link: link, tag: "vpex-savecheck", leadId: "", office: office || "" };
}

// ---------- Monday: last week on the floor (admins and managers) ----------
// Mondays in the same 8 o'clock hour as the morning summary: calls, conversations and interested for the whole floor
// last week (Monday to Sunday in the reader's time zone), the change from the week before and the top caller.
var DAY_MS = 86400000;
var CONTACT = { interested: 1, notinterested: 1, callback: 1 };   // same as the app's CONTACT_OUTCOMES ("talked")
function weekDue(lp) { return lp.hour === DIGEST_HOUR && lp.weekday === "Mon"; }
function weekLead(role) { return role === "admin" || role === "manager"; }
// Last week's local Monday 00:00 up to this Monday 00:00 (found the same way as the day bounds, so clock changes are safe).
function lastWeekBounds(now, tz) {
  var today = localDayBounds(now, tz);
  return { start: localDayBounds(today.start - 7 * DAY_MS + 12 * 3600000, tz).start, end: today.start };
}
function utcDate(ms) { return new Date(ms).toISOString().slice(0, 10); }
// The UTC dates whose call records can hold calls between start and end (records are named {UTC date}_{uid}_{UTC hour}).
function weekDates(b) { var out = [], d = utcDate(b.start), last = utcDate(b.end - 1); while (d <= last) { out.push(d); d = utcDate(Date.parse(d + "T12:00:00Z") + DAY_MS); } return out; }
// Add one call record's calls into the week's totals (only calls inside the week; each call id once).
function weekAdd(w, data, b) {
  var calls = (data && data.calls) || {};
  Object.keys(calls).forEach(function (id) {
    var c = calls[id] || {}, t = Date.parse(c.timestamp);
    if (!isFinite(t) || t < b.start || t >= b.end || w.seen[id]) return;
    w.seen[id] = 1; w.calls++;
    if (CONTACT[c.outcomeKey]) w.talk++;
    if (c.outcomeKey === "interested") w.interested++;
    var u = c.by && typeof c.by.uid === "string" ? c.by.uid : "";
    if (u) { var r = w.reps[u] || (w.reps[u] = { name: "", calls: 0 }); r.calls++; if (c.by.name) r.name = str(c.by.name, 40); }
  });
  return w;
}
function weekNew() { return { calls: 0, talk: 0, interested: 0, reps: {}, seen: {}, prev: 0 }; }
function weekMessage(name, w, office) {
  if (!w || (!w.calls && !w.prev)) return null;
  var n = function (x) { return Number(x).toLocaleString("en-US"); }, bits = [];
  var head = n(w.calls) + " call" + (w.calls === 1 ? "" : "s");
  if (w.prev > 0) {
    var pct = Math.round((w.calls - w.prev) / w.prev * 100);
    head += pct > 0 ? " (up " + n(pct) + "% from the week before)" : pct < 0 ? " (down " + n(-pct) + "% from the week before)" : " (same as the week before)";
  }
  bits.push(head);
  if (w.calls) {
    bits.push(n(w.talk) + " conversation" + (w.talk === 1 ? "" : "s"));
    bits.push(n(w.interested) + " interested");
    var ids = Object.keys(w.reps).filter(function (u) { return w.reps[u].calls > 0; });
    if (ids.length >= 2) {
      ids.sort(function (a, b) { return w.reps[b].calls - w.reps[a].calls; });
      var top = w.reps[ids[0]], tn = firstName(top.name);
      if (tn && top.calls > w.reps[ids[1]].calls) bits.push("Top caller: " + tn + ", " + n(top.calls));
    }
  }
  var fn = firstName(name);
  return { kind: "week", title: "Your floor last week" + (fn ? ", " + fn : ""), body: bits.join(" · ") + ".",
    link: leadLink(office, ""), tag: "vpex-week", leadId: "", office: office || "" };
}

// ---------- growth: anonymous funnel counts from vpexdialer.com (no cookies, no names, no numbers, no addresses) ----------
// The site sends one small beacon per step: the sales page seen, a demo opened, a first call in the demo, the trial form
// opened, an office created, VPEX opened from the Home Screen, the Instagram link page seen or a post on it tapped, and an
// address that does not exist (404.html, "lost": the address tried in c, medium "moved" when it was sent on, "404" when not).
// Each carries where the visitor came from (utm source, medium, campaign, post id), the industry and phone/computer.
var HIT_EVENTS = ["visit", "demo", "demo_call", "trial_view", "signup", "home_screen", "bio_view", "bio_tap", "lost"];
var HIT_INDS = ["insurance", "realestate", "mca", "auto", "solar", "investments"];
var HIT_ORIGINS = ["https://vpexdialer.com", "https://www.vpexdialer.com"];
function hitTok(v, max) { return String(v == null ? "" : v).toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, max).replace(/-+$/, ""); }
function parseHit(body) {
  var o;
  try { o = typeof body === "string" ? JSON.parse(body) : body; } catch (e) { return null; }
  if (!o || typeof o !== "object" || Array.isArray(o)) return null;
  var e = String(o.e || "");
  if (HIT_EVENTS.indexOf(e) < 0) return null;
  var h = { e: e, s: hitTok(o.s, 24) || "direct", m: hitTok(o.m, 24), c: hitTok(o.c, 40), n: hitTok(o.n, 60),
    i: HIT_INDS.indexOf(o.i) >= 0 ? o.i : "", d: o.d === "m" || o.d === "d" ? o.d : "" };
  if (e === "signup") { var sl = String(o.o || ""); if (!/^[a-z0-9-]{3,40}$/.test(sl)) return null; h.o = sl; }
  return h;
}
// Only the site's own pages may count. A browser always sends Origin on these POSTs; a request without one is a script.
function hitOriginOk(origin) { return HIT_ORIGINS.indexOf(String(origin || "")) >= 0; }
// A day's counters live in one document (1 MiB cap, about 8,000 counters). Past HIT_DAY_KEYS different combinations in a
// day, a new combination is counted as source "other" with no medium, campaign or post (step, industry and phone/computer
// kept), so junk tags can't fill the document and stop the real counts. Combinations already seen that day still count.
var HIT_DAY_KEYS = 2000;
function capHit(h, seen) {
  if (!h || !seen || seen.has(hitKey(h)) || seen.size < HIT_DAY_KEYS) return h;
  var f = { e: h.e, s: "other", m: "", c: "", n: "", i: h.i, d: h.d }; if (h.o) f.o = h.o; return f;
}
// One counter per combination, in one document per New York day.
function hitKey(h) { return [h.e, h.s, h.m || "-", h.c || "-", h.n || "-", h.i || "-", h.d || "-"].join("~"); }
function unHitKey(k) { var p = String(k).split("~"), f = function (x) { return x === "-" || x == null ? "" : x; };
  return { e: p[0], s: p[1], m: f(p[2]), c: f(p[3]), n: f(p[4]), i: f(p[5]), d: f(p[6]) }; }
function nyDate(ms) { return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms)); }
// A sign-up is credited to where the visitor came from only if that office was really just created.
function freshOffice(d, now) { return !!(d && typeof d.createdAt === "number" && now - d.createdAt >= -60000 && now - d.createdAt < 3 * 3600000); }

// ---------- consent records (the cookie banner on vpexdialer.com) ----------
// Proof of each choice a visitor makes about optional cookies: a random id the browser made for itself, the policy
// version shown, what was chosen and how. No IP address, no name, nothing that points to a person.
var CONSENT_METHODS = ["accept_all", "reject_all", "save", "withdraw", "gpc"];
var CONSENT_REGIONS = ["optin", "optout"];
function parseConsent(body) {
  var o;
  try { o = typeof body === "string" ? JSON.parse(body) : body; } catch (e) { return null; }
  if (!o || typeof o !== "object" || Array.isArray(o)) return null;
  if (typeof o.id !== "string" || !/^[A-Za-z0-9_-]{16,40}$/.test(o.id)) return null;
  if (typeof o.v !== "string" || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(o.v)) return null;
  if (CONSENT_METHODS.indexOf(o.m) < 0 || typeof o.s !== "boolean" || typeof o.t !== "boolean" || typeof o.f !== "boolean") return null;
  // s: visit statistics, t: campaign attribution, f: external fonts (true = allowed)
  return { id: o.id, v: o.v, s: o.s, t: o.t, f: o.f, m: o.m, r: CONSENT_REGIONS.indexOf(o.r) >= 0 ? o.r : "", g: o.g === true, d: o.d === "m" || o.d === "d" ? o.d : "" };
}
// How long things are kept (the Privacy Policy says the same): consent proof 3 years; delivery markers 30 days.
var RETAIN = { consent: 3 * 365 * DAY_MS, pushSent: 30 * DAY_MS, pushMeta: 14 * DAY_MS };

// ---------- "Message your floor": an admin or manager sends one short message to the reps' phones ----------
var FLOOR_MAX = 180, FLOOR_GAP_MS = 20000, FLOOR_DAY_MAX = 60;
// The request the app writes (pushFloor/{uid_time}); null when anything is off.
function floorRequest(d, id, now) {
  if (!d || typeof d.uid !== "string" || !d.uid || typeof d.at !== "number" || Math.abs(now - d.at) > 5 * 60000) return null;
  if (typeof id !== "string" || id.indexOf(d.uid + "_") !== 0) return null;
  var body = typeof d.body === "string" ? d.body.replace(/\s+/g, " ").trim() : "";
  if (!body || body.length > FLOOR_MAX) return null;
  var to = Array.isArray(d.to) ? d.to.filter(function (u) { return typeof u === "string" && u && u.length <= 128; }).slice(0, 200) : [];
  return { uid: d.uid, office: typeof d.office === "string" ? d.office : "", body: body, to: to };
}
// One message every 20 seconds per office, 60 a day, so a slip of the thumb never floods anyone's phone.
function floorGate(g, now) {
  g = g || {};
  var day = utcDate(now), n = g.day === day ? (g.n || 0) : 0;
  if (typeof g.last === "number" && now - g.last < FLOOR_GAP_MS) return { ok: false, why: "wait" };
  if (n >= FLOOR_DAY_MAX) return { ok: false, why: "daily" };
  return { ok: true, next: { last: now, day: day, n: n + 1 } };
}
// Everyone active on the floor except the sender; a picked list narrows it.
function floorRecipients(members, sender, to) {
  var pick = to && to.length ? new Set(to) : null;
  return members.filter(function (m) { return m && m.uid && m.uid !== sender && (!pick || pick.has(m.uid)); });
}
function floorMessage(office, senderName, body) {
  var who = firstName(senderName);
  return { kind: "floor", title: who ? "From " + who : "From your manager", body: str(body, FLOOR_MAX), link: leadLink(office, ""), tag: "vpex-floor", leadId: "", office: office || "" };
}

// ---------- secrets: only a SHA-256 is ever stored ----------
function sha256hex(s) { return require("crypto").createHash("sha256").update(String(s)).digest("hex"); }
function sameHash(a, b) {
  a = String(a || ""); b = String(b || "");
  if (a.length !== 64 || b.length !== 64) return false;
  return require("crypto").timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

// ---------- calendar feed (cal) ----------
// Each login can subscribe its phone's calendar to its own follow-ups and appointments: a secret address
// "vc_<office>_<uid>_<64 hex>" (the original team: "vc__<uid>_<64 hex>"). Only its SHA-256 is kept, in that login's own
// record (leadChunks/r_<uid>, calFeed.h).
function calKey(k) {
  const m = /^vc_([a-z0-9][a-z0-9-]{0,62})?_([A-Za-z0-9]{2,128})_([0-9a-f]{64})$/.exec(String(k || "").trim());
  return m ? { office: m[1] || "", uid: m[2], secret: m[3] } : null;
}
function icsText(s) { return String(s == null ? "" : s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n"); }
function icsTime(ms) { return new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, ""); }
function icsFold(line) {   // lines of at most 75 bytes, continued with a space
  const b = Buffer.from(line, "utf8"); if (b.length <= 75) return line;
  const out = []; let cur = "", n = 0;
  for (const ch of line) { const w = Buffer.byteLength(ch); if (n + w > (out.length ? 74 : 75)) { out.push(cur); cur = ""; n = 0; } cur += ch; n += w; }
  out.push(cur); return out.join("\r\n ");
}
function fmtPhone(p) { const d = String(p || "").replace(/\D/g, "").replace(/^1(?=\d{10}$)/, ""); return d.length === 10 ? "(" + d.slice(0, 3) + ") " + d.slice(3, 6) + "-" + d.slice(6) : String(p || ""); }
// The login's open follow-ups and appointments, yesterday to 60 days ahead (routine "Try 2" redials stay out, like the alerts).
function calEvents(office, chunks, uid, now) {
  const out = [], from = now - 86400000, to = now + 60 * 86400000;
  chunks.forEach(function (data) {
    const leads = (data && data.leads) || {};
    Object.keys(leads).forEach(function (leadId) {
      const lead = leads[leadId] || {};
      if (lead.retired || lead.badNumber || lead.dnc) return;
      (Array.isArray(lead.tasks) ? lead.tasks : []).forEach(function (t) {
        if (!t || !t.id || t.done || typeof t.dueAt !== "number" || t.dueAt < from || t.dueAt > to) return;
        if (t.auto && t.type === "Call" && /^Try \d+/.test(str(t.note))) return;
        if (assigneeOf(t, lead) !== uid) return;
        const appt = isAppt(t), name = str(lead.name || "a lead", 80), step = str(t.what || "", 60);
        out.push({ id: str(t.id, 120), at: t.dueAt, appt: appt, title: appt ? "Appointment: " + name : (step && !/^Follow-up call$/i.test(step) ? step + ": " + name : "Call " + name),
          phone: fmtPhone(lead.phoneRaw || lead.phone), note: str(t.note, 300), link: leadLink(office, leadId) });
      });
    });
  });
  return out.sort(function (a, b) { return a.at - b.at; }).slice(0, 500);
}
function calIcs(events, now) {
  const L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//VPEX//Follow-ups//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "X-WR-CALNAME:VPEX follow-ups",
    "X-WR-CALDESC:Your follow-ups and appointments from VPEX", "X-PUBLISHED-TTL:PT15M", "REFRESH-INTERVAL;VALUE=DURATION:PT15M"];
  events.forEach(function (e) {
    L.push("BEGIN:VEVENT", "UID:" + icsText(e.id) + "@vpexdialer.com", "DTSTAMP:" + icsTime(now), "DTSTART:" + icsTime(e.at), "DTEND:" + icsTime(e.at + (e.appt ? 30 : 15) * 60000),
      "SUMMARY:" + icsText(e.title), "DESCRIPTION:" + icsText([e.phone, e.note, "Open in VPEX: " + e.link].filter(Boolean).join("\n")), "URL:" + e.link);
    if (e.appt) L.push("BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + icsText(e.title), "TRIGGER:-PT10M", "END:VALARM");
    L.push("END:VEVENT");
  });
  L.push("END:VCALENDAR");
  return L.map(icsFold).join("\r\n") + "\r\n";
}

// ---------- booking links ----------
// A rep texts a lead vb_<office>_<leadId>_<secret>. The lead's record keeps only the secret's SHA-256 (lead.book.h)
// and what the app worked out when the link was made: the lead's time zone (lz) and calling window for each day
// (win: { "YYYY-MM-DD": [openMin, closeMin] }, from the same state rules the dialer uses), and the rep's time zone,
// hours and days (rtz, hrs, days). Offered times sit inside both; the one the lead picks becomes the rep's follow-up.
const BOOK_STEP = 30 * 60000, BOOK_DAYS = 7, BOOK_NOTICE = 2 * 3600000, BOOK_TTL = 14 * 86400000, BOOK_GAP = 30 * 60000, BOOK_PICKS = 6;
// A follow-up the rep and the lead agreed on (picked from a link, booked or moved in the app, set by hand) or an appointment:
// it holds its half hour, so a booking link never offers it to anyone else. Automatic retries don't hold time.
function arranged(t) { return !!(t && (t.booked || t.pinned || t.auto === false || isAppt(t))); }
function bookTag(book) { return /^[a-z0-9]{6,32}$/.test(str(book && book.tag)) ? book.tag : str(book && book.h).slice(0, 16); }
function bookKey(k) {
  const m = /^vb_([a-z0-9][a-z0-9-]{0,62})?_([A-Za-z0-9_-]{2,64})_([0-9a-f]{64})$/.exec(String(k || "").trim());   // office has no "_", the secret is fixed-length, so a lead id may hold "_"
  return m ? { office: m[1] || "", leadId: m[2], secret: m[3] } : null;
}
const zfmt = {};
function okTz(tz) { tz = str(tz, 64); if (!tz) return ""; try { zParts(0, tz); return tz; } catch (e) { return ""; } }
function zParts(ms, tz) {
  const f = zfmt[tz] || (zfmt[tz] = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short" }));
  const p = {}; f.formatToParts(new Date(ms)).forEach(function (x) { p[x.type] = x.value; });
  return { ymd: p.year + "-" + p.month + "-" + p.day, wd: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday), min: Number(p.hour) * 60 + Number(p.minute) };
}
function bookLive(book, now) {
  return !!(book && typeof book === "object" && typeof book.h === "string" && book.h.length === 64 && !book.off &&
    typeof book.exp === "number" && book.exp > now && book.by && typeof book.by.uid === "string" && /^[A-Za-z0-9]{2,128}$/.test(book.by.uid));
}
function bookRange(v) { return Array.isArray(v) && v.length === 2 && v.every(function (x) { return typeof x === "number" && x >= 0 && x <= 1440; }) && v[0] < v[1] ? v : null; }
// Times the lead can pick: every half hour from 2 hours out to 7 days out, inside the lead's calling window that day,
// inside the rep's hours and days, and at least 30 minutes from the rep's other booked calls and appointments.
function bookSlots(book, now, busy) {
  const lz = okTz(book && book.lz), rz = okTz(book && book.rtz) || lz, hrs = bookRange(book && book.hrs) || [540, 1080];
  const days = Array.isArray(book && book.days) && book.days.length ? book.days : [1, 2, 3, 4, 5], win = (book && book.win) || {};
  if (!lz) return [];
  const out = [], end = Math.min(now + BOOK_DAYS * 86400000, (book.exp || 0) + 86400000);
  busy = (busy || []).filter(function (b) { return typeof b === "number"; });
  for (let t = Math.ceil((now + BOOK_NOTICE) / BOOK_STEP) * BOOK_STEP; t <= end && out.length < 200; t += BOOK_STEP) {
    const l = zParts(t, lz), w = bookRange(win[l.ymd]);
    if (!w || l.min < w[0] || l.min + 30 > w[1]) continue;
    const r = zParts(t, rz);
    if (days.indexOf(r.wd) < 0 || r.min < hrs[0] || r.min + 30 > hrs[1]) continue;
    if (busy.some(function (b) { return Math.abs(b - t) < BOOK_GAP; })) continue;
    out.push(t);
  }
  return out;
}
// The rep's other booked calls and appointments (open, still ahead), from every record in the office.
function bookBusy(chunks, uid, now, skipLeadId) {
  const out = [];
  chunks.forEach(function (data) {
    const leads = (data && data.leads) || {};
    Object.keys(leads).forEach(function (id) {
      const lead = leads[id] || {};
      if (id === skipLeadId) return;
      (Array.isArray(lead.tasks) ? lead.tasks : []).forEach(function (t) {
        if (!t || t.done || typeof t.dueAt !== "number" || t.dueAt < now - BOOK_GAP || !arranged(t)) return;
        if (assigneeOf(t, lead) === uid) out.push(t.dueAt);
      });
    });
  });
  return out;
}
// The booking ledger (leadChunks/_book): one entry per lead, { t: the booked follow-up, u: rep uid, at, h: tag, ts }.
// It's written in the same transaction as the lead's record, so it holds every booking even if a phone later saves an
// older copy of that lead (the app puts a missing booking back from here), and it's how two leads can't take one slot.
const BOOK_KEEP = 45 * 86400000;
function bookPrune(led, now) {
  const out = {};
  Object.keys(led || {}).forEach(function (id) { const r = led[id]; if (r && typeof r.at === "number" && r.at > now - BOOK_KEEP && Object.keys(out).length < 4000) out[id] = r; });
  return out;
}
function bookLedgerBusy(led, uid, now, skipLeadId) {
  const out = [];
  Object.keys(led || {}).forEach(function (id) { const r = led[id]; if (id !== skipLeadId && r && r.u === uid && typeof r.at === "number" && r.at > now - BOOK_GAP) out.push(r.at); });
  return out;
}
function bookClash(led, leadId, uid, at, now) {
  return bookLedgerBusy(led, uid, now, leadId).some(function (b) { return Math.abs(b - at) < BOOK_GAP; });
}
function bookView(lead, book, co, slots, now) {
  const tag = bookTag(book), own = (Array.isArray(lead.tasks) ? lead.tasks : []).filter(function (t) { return t && t.bookH === tag; });
  const open = own.filter(function (t) { return !t.done && typeof t.dueAt === "number"; })[0];
  // The booked call as it stands on the rep's side: moved there, the new time; done or replaced, nothing to show.
  const picked = own.length ? (open && open.dueAt > now ? open.dueAt : null) : (typeof book.picked === "number" && book.picked > now ? book.picked : null);
  return { first: firstName(lead.name) || "there", rep: firstName(book.by && book.by.name) || "", co: str(co || book.co || "", 80),
    slots: slots, picked: picked, exp: book.exp, left: Math.max(0, BOOK_PICKS - (Number(book.n) || 0)) };
}
// The lead's record with the booked call in it. Picking again moves the same call rather than adding another.
function bookApply(lead, leadId, at, now) {
  const book = lead.book, tag = bookTag(book), rz = okTz(book.rtz) || okTz(book.lz) || "America/New_York";
  // One follow-up per lead: the time they just picked replaces their earlier pick and any other open call or follow-up
  // (closed as superseded, so the rep's list never shows two). Appointments stay.
  const keep = (Array.isArray(lead.tasks) ? lead.tasks : []).filter(function (t) { return !(t && t.bookH === tag && !t.done); }).map(function (t) {
    return t && !t.done && !isAppt(t) ? Object.assign({}, t, { done: true, doneAt: now, superseded: now }) : t;
  });
  const task = { id: "bk" + now.toString(36) + Math.random().toString(36).slice(2, 6), leadId: leadId, leadName: str(lead.name, 120), type: "Call", priority: "high",
    assignee: { uid: book.by.uid, name: str(book.by.name, 80) }, due: zParts(at, rz).ymd, dueAt: at, what: "Booked call",
    note: "They picked this time from your booking link", pinned: true, done: false, auto: false, booked: now, bookH: tag, createdAt: now };
  return Object.assign({}, lead, { tasks: keep.concat([task]), book: Object.assign({}, book, { picked: at, pickedAt: now, n: (Number(book.n) || 0) + 1 }) });
}
function bookWhen(at, tz) {
  try { return new Date(at).toLocaleString("en-US", { timeZone: tz || "America/New_York", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); }
  catch (e) { return new Date(at).toISOString(); }
}
function bookMessage(office, leadId, lead, at, tz, moved) {
  const who = firstName(lead.name) || "A lead";
  return { kind: "book", title: who + (moved ? " moved their call" : " booked a call"), body: bookWhen(at, tz) + " your time. It’s in your Tasks.",
    link: leadLink(office, leadId), tag: "vpex-book-" + str(leadId, 60), leadId: str(leadId, 80), office: office || "" };
}

// ---------- hiring (the careers page → Command Center) ----------
// The careers page (its own address on Firebase Hosting) posts each application to the careers function, which checks it
// here and saves it in hiring/apps/items/{id}. Only VPEX's owner can read hiring/ (database rules); applicants never read anything.
var CAREERS_ORIGINS = ["https://dovetail-f863c.web.app", "https://dovetail-f863c.firebaseapp.com"];
var OWNER_EMAIL = "vincent@dovetail-f863c.firebaseapp.com";
// The deploy's live check (tools/careers_live_check.py) applies with this address; it is saved like any application,
// checked, then deleted, and never alerts the owner's phone.
var CHECK_EMAIL = "careers-check@vpexdialer.com";
var HIRE_STATUSES = ["New", "Reviewing", "Interview requested", "Interview scheduled", "Approved", "Rejected"];
var HIRE_PICK = {
  workSetting: ["", "In-office", "Remote", "Either"],
  schedule: ["", "Full-time", "Part-time"],
  startDate: ["", "Immediately", "Within 2 weeks", "Within 30 days", "More than 30 days"],
  contactTime: ["", "Morning", "Afternoon", "Evening"],
  experience: ["", "New to sales", "Under 1 year", "1–2 years", "3–5 years", "5+ years"],
  education: ["", "High school / GED", "Some college", "Associate degree", "Bachelor's degree", "Master's or higher"],
  heardFrom: ["", "Instagram", "TikTok", "Facebook", "LinkedIn", "YouTube", "X / Twitter", "Friend or referral", "Job board", "Other"]
};
var HIRE_BG = ["Phone / inside sales", "Cold calling", "Financial services", "Investments / securities", "Insurance", "Real estate", "B2B / SaaS", "Retail / consumer", "Other"];
var HIRE_LIC = ["SIE", "Series 7", "Series 63", "Series 65 / 66", "Series 82", "Life & Health", "None yet"];
// Only what we need to reach someone is required; everything else is optional, so applying stays quick and friendly.
var HIRE_REQUIRED = ["firstName", "lastName", "email", "phone"];
// An attached resume: the careers page sends {name, data (base64)}. The type comes from the file's own first bytes and
// its extension (never from the browser), and the file is saved with a content type from this list, as an attachment.
var RESUME_MAX = 5 * 1024 * 1024;
var RESUME_TYPES = {
  pdf: "application/pdf", doc: "application/msword", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  odt: "application/vnd.oasis.opendocument.text", pages: "application/vnd.apple.pages", rtf: "application/rtf", txt: "text/plain",
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", heic: "image/heic"
};
function resumeKind(buf, ext) {
  var b = buf, starts = function (arr) { return arr.every(function (v, i) { return b[i] === v; }); };
  if (ext === "pdf") return starts([0x25, 0x50, 0x44, 0x46]);                                    // %PDF
  if (ext === "docx" || ext === "odt" || ext === "pages") return starts([0x50, 0x4b, 0x03, 0x04]);  // zip
  if (ext === "doc") return starts([0xd0, 0xcf, 0x11, 0xe0]);                                    // OLE
  if (ext === "png") return starts([0x89, 0x50, 0x4e, 0x47]);
  if (ext === "jpg" || ext === "jpeg") return starts([0xff, 0xd8, 0xff]);
  if (ext === "heic") return b.length > 12 && b.toString("latin1", 4, 8) === "ftyp";
  if (ext === "rtf") return b.toString("latin1", 0, 5) === "{\\rtf";
  if (ext === "txt") return b.indexOf(0) < 0;
  return false;
}
// Returns {name, ext, type, buf} for a good file, null for no file, or {bad: "why"}.
function parseResume(f) {
  if (!f || typeof f !== "object" || !f.data) return null;
  var name = hStr(f.name, 120).replace(/[\\/:*?"<>|#%{}^~\[\]`]+/g, "-") || "resume";
  var m = /\.([a-z0-9]{2,5})$/i.exec(name), ext = m ? m[1].toLowerCase() : "";
  if (!RESUME_TYPES[ext]) return { bad: "type" };
  var data = String(f.data).replace(/^data:[^,]*,/, "");
  if (data.length > Math.ceil(RESUME_MAX / 3) * 4 + 8 || !/^[A-Za-z0-9+/=\s]+$/.test(data)) return { bad: "size" };
  var buf = Buffer.from(data, "base64");
  if (!buf.length || buf.length > RESUME_MAX) return { bad: "size" };
  if (!resumeKind(buf, ext)) return { bad: "type" };
  return { name: name, ext: ext, type: RESUME_TYPES[ext], buf: buf };
}
function careersOriginOk(origin) { return CAREERS_ORIGINS.indexOf(String(origin || "")) >= 0; }
function hireCode(v) { return String(v == null ? "" : v).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 16); }
function hStr(v, max) { return String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max); }
function hText(v, max) { return String(v == null ? "" : v).replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, " ").trim().slice(0, max); }
function hUrl(v) {
  var s = hStr(v, 300); if (!s) return "";
  if (!/^https:\/\//i.test(s)) s = "https://" + s.replace(/^[a-z][a-z0-9+.-]*:\/*/i, "");
  return /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+([/?#][^\s<>"']*)?$/i.test(s) ? s : "";
}
function hPick(v, list) { var s = hStr(v, 60); return list.indexOf(s) >= 0 ? s : null; }
function hList(v, list) { if (!Array.isArray(v)) return []; var out = []; v.slice(0, 20).forEach(function (x) { var s = hStr(x, 40); if (list.indexOf(s) >= 0 && out.indexOf(s) < 0) out.push(s); }); return out; }
// Returns the cleaned application, {spam: true} for a filled-in hidden field, or null when something required is missing.
function parseApplication(body) {
  var o;
  try { o = typeof body === "string" ? JSON.parse(body) : body; } catch (e) { return null; }
  if (!o || typeof o !== "object" || Array.isArray(o)) return null;
  if (o.website) return { spam: true };
  if (o.consent !== true) return null;
  var a = {
    firstName: hStr(o.firstName, 60), lastName: hStr(o.lastName, 60), email: hStr(o.email, 120).toLowerCase(), phone: hStr(o.phone, 25),
    city: hStr(o.city, 60), state: hStr(o.state, 30), linkedin: hUrl(o.linkedin), officeLocation: hStr(o.officeLocation, 60),
    background: hList(o.background, HIRE_BG), recentRole: hStr(o.recentRole, 120), licenses: hList(o.licenses, HIRE_LIC),
    fitNote: hText(o.fitNote, 800), resumeUrl: hUrl(o.resumeUrl), refCode: hireCode(o.refCode),
    campaign: hitTok(o.campaign, 40), utmSource: hitTok(o.utmSource, 40), utmMedium: hitTok(o.utmMedium, 40),
    referrerHost: String(o.referrerHost || "").toLowerCase().replace(/[^a-z0-9.-]/g, "").slice(0, 80), consent: true
  };
  for (var k in HIRE_PICK) { var p = hPick(o[k] == null ? "" : o[k], HIRE_PICK[k]); if (p === null) return null; a[k] = p; }
  if (a.workSetting === "Either") a.officeLocation = "";
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(a.email)) return null;
  if (a.phone.replace(/\D/g, "").length < 10) return null;
  for (var i = 0; i < HIRE_REQUIRED.length; i++) if (!a[HIRE_REQUIRED[i]]) return null;
  return a;
}
// A visit to an influencer's link: {t:"visit", ref}. Returns the code, or "" when there is none.
function parseVisit(body) {
  var o; try { o = typeof body === "string" ? JSON.parse(body) : body; } catch (e) { return ""; }
  return o && typeof o === "object" && o.t === "visit" ? hireCode(o.ref) : "";
}
function hiringMessage(id, a, inf) {
  var who = a.firstName + (a.lastName ? " " + a.lastName.charAt(0) + "." : "");
  var src = a.refCode ? (inf && inf.name ? "via " + inf.name : "code " + a.refCode) : (a.campaign ? "campaign " + a.campaign : "direct");
  return { kind: "hiring", title: "New applicant: " + who, body: [src, a.workSetting, a.officeLocation, a.experience].filter(function (x) { return x; }).join(" · "),
    link: APP_URL + "#command", tag: "vpex-hiring-" + String(id).slice(0, 40), leadId: "", office: "" };
}

// ---------- interview links (Command Center → Hiring → Message) ----------
// The owner texts an applicant a link to the careers site (#iv=<applicationId>.<secret>) where they pick a time for their
// intro call. It's its own link, separate from the dialer's booking links: it lives on the application (hiring/apps/items),
// offers the owner's interview hours, and a pick sets the application to "Interview scheduled" with the time.
// The secret sits on the application, which only the owner's login can read; the server compares hashes in constant time.
const IV_TTL = 14 * 86400000, IV_PICKS = 3, IV_DAYS = 7, IV_NOTICE = 2 * 3600000, IV_STEP = 30 * 60000;
function ivKey(v) { const m = /^([A-Za-z0-9]{6,40})\.([a-f0-9]{32})$/.exec(str(v, 80)); return m ? { id: m[1], secret: m[2] } : null; }
function ivLen(iv) { const n = Number(iv && iv.len); return [15, 30, 45, 60].indexOf(n) >= 0 ? n : 30; }
function ivLive(iv, app, now) {
  return !!(iv && typeof iv === "object" && /^[a-f0-9]{32}$/.test(str(iv.s)) && !iv.off && typeof iv.exp === "number" && iv.exp > now && okTz(iv.tz)
    && !(app && (app.status === "Rejected" || app.status === "Approved")));
}
function ivMatch(iv, secret) { return sameHash(sha256hex(str(iv && iv.s)), sha256hex(str(secret))); }
// Times the applicant can pick: every half hour from 2 hours out to 7 days out, inside the owner's interview hours and days
// (the owner's time zone), never within the call length of another interview or a call the owner has booked in VPEX.
function ivSlots(iv, now, busy) {
  const tz = okTz(iv && iv.tz), hrs = bookRange(iv && iv.hrs) || [600, 1080], len = ivLen(iv);
  const days = Array.isArray(iv && iv.days) && iv.days.length ? iv.days : [1, 2, 3, 4, 5];
  if (!tz) return [];
  const out = [], end = Math.min(now + IV_DAYS * 86400000, (iv.exp || 0) + 86400000), gap = Math.max(len, 30) * 60000;
  busy = (busy || []).filter(function (b) { return typeof b === "number" && isFinite(b); });
  for (let t = Math.ceil((now + IV_NOTICE) / IV_STEP) * IV_STEP; t <= end && out.length < 200; t += IV_STEP) {
    const r = zParts(t, tz);
    if (days.indexOf(r.wd) < 0 || r.min < hrs[0] || r.min + len > hrs[1]) continue;
    if (busy.some(function (b) { return Math.abs(b - t) < gap; })) continue;
    out.push(t);
  }
  return out;
}
// "2026-12-05T14:30" in the owner's time zone: the form the Command Center's interview field uses.
function ivLocal(ms, tz) { const p = zParts(ms, tz); return p.ymd + "T" + String(Math.floor(p.min / 60)).padStart(2, "0") + ":" + String(p.min % 60).padStart(2, "0"); }
function ivView(app, iv, slots, now) {
  const picked = typeof app.ivAt === "number" && app.ivAt > now ? app.ivAt : 0;
  return { first: firstName(app.firstName), me: str(iv.me, 40), co: str(iv.co, 80), role: str(iv.role, 60), len: ivLen(iv), slots: slots,
    picked: picked, left: Math.max(0, IV_PICKS - (Number(iv.n) || 0)) };
}
function ivApply(app, at, now) {
  const moved = typeof app.ivAt === "number" && app.ivAt > now, iv = app.iv || {};
  const hist = (Array.isArray(app.statusHistory) ? app.statusHistory : []).concat([{ status: moved ? "Moved their interview" : "Interview scheduled", at: now, by: "applicant" }]).slice(-50);
  return { status: "Interview scheduled", interviewAt: ivLocal(at, iv.tz), ivAt: at, statusHistory: hist, "iv.n": (Number(iv.n) || 0) + 1, "iv.pickedAt": now, updatedAt: now };
}
function ivMessage(id, app, at, tz, moved) {
  const who = str(app.firstName).trim() + (app.lastName ? " " + str(app.lastName).charAt(0) + "." : "");
  return { kind: "hiring", title: (moved ? "Interview moved: " : "Interview booked: ") + who, body: bookWhen(at, tz) + " your time. It’s on their application in Hiring.",
    link: APP_URL + "#command", tag: "vpex-hiring-iv-" + str(id, 40), leadId: "", office: "" };
}

// ---------- Agent City: the intelligence desk (agents/intel, owner only) ----------
// Every morning (and after the close) the server reads free public sources and keeps what it found, each fact with the
// link it came from: index and Treasury-yield levels (Yahoo Finance), the effective fed funds rate (NY Fed), new IPO
// registrations (SEC EDGAR's latest S-1 and F-1 filings) and headlines (Google News). The Daily Brief is built only from
// those facts: numbers are stated as the source gives them and headlines are quoted, never rewritten.
const INTEL_INDEXES = [["^GSPC", "S&P 500"], ["^IXIC", "Nasdaq"], ["^DJI", "Dow"], ["^RUT", "Russell 2000"], ["^VIX", "VIX"]];
const INTEL_YIELDS = [["^TNX", "10-year Treasury yield"], ["^FVX", "5-year Treasury yield"], ["^IRX", "3-month T-bill yield"]];
const INTEL_NEWS = {
  markets: "stock market today when:1d",
  ipo: "(IPO OR \"pre-IPO\" OR \"files to go public\" OR \"IPO filing\") when:2d",
  ai: "(AI startup raises OR \"AI funding round\" OR \"AI valuation\") when:2d",
  aiipo: "(AI IPO OR \"AI company\" \"go public\") when:4d",
  macro: "(Federal Reserve OR inflation OR \"Treasury yields\" OR jobs report) when:1d",
  private: "(\"private markets\" OR \"private equity\" OR \"private credit\" OR \"secondary market\" OR \"pre-IPO shares\") when:3d"
};
const INTEL_UA = "VPEX Command Center intel@vpexdialer.com";
function yahooUrl(sym) { return "https://query1.finance.yahoo.com/v8/finance/chart/" + encodeURIComponent(sym) + "?range=5d&interval=1d"; }
function yahooPage(sym) { return "https://finance.yahoo.com/quote/" + encodeURIComponent(sym) + "/"; }
function newsUrl(q) { return "https://news.google.com/rss/search?q=" + encodeURIComponent(q) + "&hl=en-US&gl=US&ceid=US:en"; }
function secUrl(form) { return "https://www.sec.gov/cgi-bin/browse-edgar?action=getcurrent&type=" + encodeURIComponent(form) + "&company=&dateb=&owner=include&start=0&count=100&output=atom"; }
const EFFR_URL = "https://markets.newyorkfed.org/api/rates/unsecured/effr/last/1.json", EFFR_PAGE = "https://www.newyorkfed.org/markets/reference-rates/effr";
function rnd(n, d) { const m = Math.pow(10, d); return Math.round(n * m) / m; }
// One quote: the latest level, the session before it, and when. Yahoo's chartPreviousClose is the close before the whole
// range, so the day's change is worked out from the last two daily closes.
function parseYahoo(j, sym, name) {
  try {
    const r = j && j.chart && j.chart.result && j.chart.result[0], m = r && r.meta;
    if (!m || typeof m.regularMarketPrice !== "number") return null;
    const closes = ((((r.indicators || {}).quote || [])[0] || {}).close || []).filter(function (x) { return typeof x === "number" && isFinite(x); });
    const last = m.regularMarketPrice, prev = closes.length >= 2 ? closes[closes.length - 2] : null;
    const out = { sym: sym, name: name || m.shortName || sym, last: rnd(last, 2), at: (Number(m.regularMarketTime) || 0) * 1000, u: yahooPage(sym) };
    if (prev) { out.prev = rnd(prev, 2); out.chg = rnd(last - prev, 2); out.pct = rnd((last - prev) / prev * 100, 2); }
    return out;
  } catch (e) { return null; }
}
function parseEffr(j) {
  try {
    const r = j && j.refRates && j.refRates[0];
    if (!r || typeof r.percentRate !== "number") return null;
    return { rate: r.percentRate, date: str(r.effectiveDate, 12), lo: typeof r.targetRateFrom === "number" ? r.targetRateFrom : null, hi: typeof r.targetRateTo === "number" ? r.targetRateTo : null, u: EFFR_PAGE };
  } catch (e) { return null; }
}
function xmlText(s) {
  return String(s == null ? "" : s).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&#39;|&apos;/g, "'").replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, function (m, n) { return String.fromCharCode(Number(n)); }).replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
}
function xmlTag(block, tag) { const m = new RegExp("<" + tag + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + tag + ">").exec(block); return m ? m[1] : ""; }
function okLink(u) { u = String(u || "").trim(); return /^https:\/\/[^\s"<>]+$/.test(u) ? u : ""; }
// Google News search results: the headline (without its " - Source" tail), the outlet, the link and when.
function parseNews(xml, max) {
  const out = [], seen = new Set(), items = String(xml || "").split("<item>").slice(1);
  for (const it of items) {
    const raw = xmlText(xmlTag(it, "title")), src = xmlText(xmlTag(it, "source")), u = okLink(xmlText(xmlTag(it, "link")));
    let t = raw; if (src && t.endsWith(" - " + src)) t = t.slice(0, -(src.length + 3)).trim();
    const at = Date.parse(xmlText(xmlTag(it, "pubDate"))) || 0, key = t.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 60);
    if (!t || !u || seen.has(key)) continue;
    seen.add(key); out.push({ t: str(t, 240), src: str(src || "News", 60), u: u, at: at });
    if (out.length >= (max || 8)) break;
  }
  return out;
}
// SEC EDGAR's latest filings: "S-1 - Company (CIK) (Filer)". New registrations (S-1, F-1) and amendments (S-1/A, F-1/A)
// are kept apart; one line per company.
function parseSec(xml) {
  const out = [], entries = String(xml || "").split("<entry>").slice(1);
  for (const e of entries) {
    const title = xmlText(xmlTag(e, "title")), m = /^([A-Z0-9\-\/]+) - (.+?) \((\d{6,10})\)/.exec(title);
    const link = /<link[^>]*href="([^"]+)"/.exec(e), filed = /Filed:\s*(?:<\/b>|&lt;\/b&gt;)?\s*(\d{4}-\d{2}-\d{2})/.exec(e);
    if (!m || !link) continue;
    const form = m[1], u = okLink(link[1].replace(/&amp;/g, "&"));
    if (!u) continue;
    out.push({ form: form, co: str(m[2], 120), cik: m[3], u: u, filed: filed ? filed[1] : "", at: Date.parse(xmlText(xmlTag(e, "updated"))) || 0 });
  }
  return out;
}
function secNew(list, now, days) {
  const cut = new Date(now - (days || 7) * 86400000).toISOString().slice(0, 10), seen = new Set(), out = [];
  (list || []).forEach(function (f) {
    if (!/^(S-1|F-1)$/.test(f.form) || (f.filed && f.filed < cut) || seen.has(f.cik)) return;
    seen.add(f.cik); out.push(f);
  });
  return out;
}
function secAmended(list, now, days) {
  const cut = new Date(now - (days || 7) * 86400000).toISOString().slice(0, 10), seen = new Set();
  (list || []).forEach(function (f) { if (/^(S-1|F-1)\/A$/.test(f.form) && (!f.filed || f.filed >= cut)) seen.add(f.cik); });
  return seen.size;
}
function moveWord(q) { return Math.abs(q.pct) < 0.005 ? "was flat" : (q.pct > 0 ? "rose " : "fell ") + Math.abs(q.pct).toFixed(2) + "%"; }
function fmtLevel(n) { return Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function closeDay(at, now) {
  const d = nyDate(at), t = nyDate(now), y = nyDate(now - 86400000);
  if (d === t) return "today";
  if (d === y) return "yesterday";
  return "on " + new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "long" }).format(new Date(at));
}
function joinNames(a) { return a.length <= 1 ? a.join("") : a.length === 2 ? a[0] + " and " + a[1] : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]; }
// 3 to 5 talking points, each built from facts the server just read, each with the links those facts came from.
// An agent's news worth a notification on every phone and computer the owner turned them on for (agents/log items with n: 1)
function agentMessage(x, id) {
  const who = { lg_v: "VPEX Lead Gen", fu_v: "VPEX Follow-Up", cl_v: "VPEX Closing", msg_v: "VPEX Email & Text" }[x && x.agent] || "Your agents";
  return { kind: "agent", title: str(who + ": " + (x && x.t || ""), 90), body: str(x && x.d || "", 170), link: APP_URL + "#command/" + agentLink(x && x.agent), tag: "vpex-agent-" + str(id, 40), leadId: "", office: "" };
}
function briefMessage(d) {
  const b = d.brief || [];
  return { kind: "brief", title: "Your morning brief: " + b.length + " talking point" + (b.length === 1 ? "" : "s"), body: str(b[0] ? b[0].t : "", 170),
    link: APP_URL + "#command/brief", tag: "vpex-brief-" + str(d.date, 12), leadId: "", office: "" };
}
function intelBrief(d, now) {
  const pts = [], by = {}; (d.markets || []).forEach(function (q) { by[q.sym] = q; });
  const sp = by["^GSPC"], nq = by["^IXIC"], dj = by["^DJI"];
  if (sp && typeof sp.pct === "number") {
    const parts = ["the S&P 500 " + moveWord(sp) + " to " + fmtLevel(sp.last)], src = [{ l: "S&P 500 · Yahoo Finance", u: sp.u }];
    if (nq && typeof nq.pct === "number") { parts.push("the Nasdaq " + moveWord(nq)); src.push({ l: "Nasdaq · Yahoo Finance", u: nq.u }); }
    if (dj && typeof dj.pct === "number") { parts.push("the Dow " + moveWord(dj)); src.push({ l: "Dow · Yahoo Finance", u: dj.u }); }
    pts.push({ k: "markets", t: "Stocks: " + joinNames(parts) + " " + closeDay(sp.at, now) + ".", src: src });
  }
  const y10 = (d.yields || []).filter(function (q) { return q.sym === "^TNX"; })[0], ef = d.effr;
  if (y10 || ef) {
    const bits = [], src = [];
    if (y10) { bits.push("the 10-year Treasury yield is " + y10.last.toFixed(2) + "%" + (typeof y10.chg === "number" && Math.round(Math.abs(y10.chg) * 100) >= 1 ? " (" + (y10.chg > 0 ? "up " : "down ") + Math.round(Math.abs(y10.chg) * 100) + " basis points on the day)" : "")); src.push({ l: "10-year yield · Yahoo Finance", u: y10.u }); }
    if (ef) { bits.push("the effective fed funds rate is " + ef.rate.toFixed(2) + "%" + (typeof ef.lo === "number" && typeof ef.hi === "number" ? " (target range " + ef.lo.toFixed(2) + "–" + ef.hi.toFixed(2) + "%)" : "")); src.push({ l: "Effective fed funds rate · NY Fed", u: ef.u }); }
    pts.push({ k: "rates", t: "Rates: " + joinNames(bits) + ".", src: src });
  }
  const fl = d.filings || [];
  if (fl.length) {
    const names = fl.slice(0, 3).map(function (f) { return f.co; });
    pts.push({ k: "ipo", t: "IPO pipeline: " + fl.length + " compan" + (fl.length === 1 ? "y" : "ies") + " filed new S-1 or F-1 registration statements with the SEC in the past week (the forms used for IPOs and other share offerings), including " + joinNames(names) + ".",
      src: [{ l: "SEC EDGAR latest filings", u: secUrl("S-1") }].concat(fl.slice(0, 3).map(function (f) { return { l: f.co + " · " + f.form, u: f.u }; })) });
  }
  const N = d.news || {}, quote = function (k, label) { const a = (N[k] || [])[0]; if (!a) return false; pts.push({ k: k, t: label + ": “" + a.t + "” (" + a.src + ").", src: [{ l: a.src, u: a.u }] }); return true; };
  quote("ai", "AI");
  if (!fl.length) quote("ipo", "IPO news");
  if (pts.length < 5 && !quote("private", "Private markets")) quote("macro", "Macro");
  if (pts.length < 3) quote("macro", "Macro");
  return pts.slice(0, 5).map(function (p) { p.t = p.t.replace(/\.\.$/, "."); return p; });
}

// ---------- Agent City: VPEX Lead Gen finds prospects on its own ----------
// Sales floors that dial: insurance agencies, real estate offices, mortgage lenders, financial advisors, solar companies.
// From OpenStreetMap's public business listings (free; each prospect links to its listing), plus a business email when
// the company's own website shows one. Business contact details only: no personal data is looked for.
const LG_SEGS = {
  insurance: { label: "Insurance agency", pl: "insurance agencies", q: 'nwr["office"="insurance"]["name"]' },
  realestate: { label: "Real estate office", pl: "real estate offices", q: 'nwr["office"="estate_agent"]["name"]' },
  mortgage: { label: "Mortgage lender", pl: "mortgage lenders", q: 'nwr["name"~"mortgage|lending|home loans",i]["office"]' },
  advisors: { label: "Financial advisor", pl: "financial advisors", q: 'nwr["office"="financial_advisor"]["name"]' },
  solar: { label: "Solar company", pl: "solar companies", q: 'nwr["name"~"solar",i]["office"]' }
};
const LG_STATES = ["NJ", "NY", "PA", "CT", "FL", "TX", "CA", "GA", "NC", "IL", "OH", "AZ", "MA", "MD", "VA"];
const LG_DEF = { states: ["NJ", "NY", "PA", "CT", "FL"], segs: Object.keys(LG_SEGS), perDay: 25 };
const OVERPASS_URL = "https://overpass-api.de/api/interpreter";
// the main listings server is often busy (502); these copies of it answer the same question
const OVERPASS_URLS = [OVERPASS_URL, "https://overpass.private.coffee/api/interpreter", "https://overpass.kumi.systems/api/interpreter"];
function lgCfg(plan) {
  const g = (plan && plan.lg) || {};
  const states = (Array.isArray(g.states) ? g.states : []).map(function (x) { return String(x).toUpperCase(); }).filter(function (x) { return LG_STATES.indexOf(x) >= 0; });
  const segs = (Array.isArray(g.segs) ? g.segs : []).filter(function (x) { return LG_SEGS[x]; });
  const per = Number(g.perDay);
  return { states: states.length ? states : LG_DEF.states, segs: segs.length ? segs : LG_DEF.segs, perDay: isFinite(per) && per >= 1 && per <= 100 ? Math.round(per) : LG_DEF.perDay, on: g.on !== false };
}
// which segment and state to search today: walks every pair over the days, so the same one isn't asked twice in a row
function lgCombos(cfg, dayN, n) {
  const all = [];
  cfg.segs.forEach(function (sg) { cfg.states.forEach(function (st) { all.push([sg, st]); }); });
  const out = [];
  for (let i = 0; i < Math.min(n, all.length); i++) out.push(all[(dayN * n + i) % all.length]);
  return out;
}
function overpassQuery(seg, st) {
  return '[out:json][timeout:40];area["ISO3166-2"="US-' + st + '"]["admin_level"="4"]->.a;(' + LG_SEGS[seg].q + '(area.a););out tags center 400;';
}
function lgDigits(p) { const d = String(p || "").replace(/\D/g, ""); return d.length === 11 && d[0] === "1" ? d.slice(1) : d.length === 10 ? d : ""; }
function lgDomain(u) { return String(u || "").toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split(/[/?#]/)[0]; }
function lgPhone(d) { return d ? "(" + d.slice(0, 3) + ") " + d.slice(3, 6) + "-" + d.slice(6) : ""; }
function parseOverpass(j, seg, st) {
  const out = [];
  ((j && j.elements) || []).forEach(function (e) {
    const t = e.tags || {}, name = String(t.name || "").trim().slice(0, 120);
    if (!name || !e.id || !e.type) return;
    let web = String(t.website || t["contact:website"] || t.url || "").trim();
    if (web && !/^https?:\/\//i.test(web)) web = "https://" + web.replace(/^\/+/, "");
    if (web && !/^https?:\/\/[a-z0-9.-]+\.[a-z]{2,}/i.test(web)) web = "";
    const ph = lgDigits(t.phone || t["contact:phone"] || "");
    let em = String(t.email || t["contact:email"] || "").trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(em)) em = "";
    if (!ph && !web) return;   // nothing to reach them by
    out.push({ osm: e.type + "/" + e.id, co: name, phone: lgPhone(ph), web: web.slice(0, 200), email: em.slice(0, 120),
      city: String(t["addr:city"] || "").slice(0, 60), state: st, seg: LG_SEGS[seg].label, src: "https://www.openstreetmap.org/" + e.type + "/" + e.id });
  });
  return out;
}
// a business email the company shows on its own website (the same domain first; never an image name or a tracking address)
function emailFromHtml(html, web) {
  const dom = lgDomain(web).replace(/^[^.]+\.(?=[^.]+\.[^.]+$)/, "");
  const found = [], seen = {};
  const re = /(?:mailto:)?([a-z0-9._%+-]{1,64}@[a-z0-9.-]{1,120}\.[a-z]{2,10})/gi;
  let m; const h = String(html || "").slice(0, 400000);
  while ((m = re.exec(h)) && found.length < 40) {
    const e = m[1].toLowerCase();
    if (seen[e] || /\.(png|jpe?g|gif|svg|webp|css|js)$/.test(e) || /(sentry|wixpress|example\.|domain\.com|email\.com|yourcompany|godaddy|squarespace|@2x)/.test(e)) continue;
    seen[e] = 1; found.push(e);
  }
  const same = found.filter(function (e) { return dom && e.split("@")[1].endsWith(dom); });
  return same[0] || found.filter(function (e) { return !/^(noreply|no-reply|donotreply)@/.test(e); })[0] || "";
}
// new ones only: not seen before by listing, phone or website
function lgFresh(list, known) {
  const out = [], k = { osm: Object.assign({}, known.osm), ph: Object.assign({}, known.ph), dom: Object.assign({}, known.dom) };
  list.forEach(function (p) {
    const d = lgDigits(p.phone), dm = lgDomain(p.web);
    if (k.osm[p.osm] || (d && k.ph[d]) || (dm && k.dom[dm])) return;
    k.osm[p.osm] = 1; if (d) k.ph[d] = 1; if (dm) k.dom[dm] = 1;
    out.push(p);
  });
  return out;
}
function lgKnown(docs) {
  const k = { osm: {}, ph: {}, dom: {} };
  docs.forEach(function (p) { if (p.osm) k.osm[p.osm] = 1; const d = lgDigits(p.phone); if (d) k.ph[d] = 1; const dm = lgDomain(p.web); if (dm && !/^(facebook|instagram|linkedin|yelp|google)\./.test(dm)) k.dom[dm] = 1; });
  return k;
}
function lgRecord(p, now, i) {
  return { co: p.co, name: "", title: "", email: p.email || "", phone: p.phone || "", web: p.web || "", seg: p.seg + (p.city ? " · " + p.city + ", " + p.state : " · " + p.state),
    src: p.src, osm: p.osm, notes: "", st: "new", at: now + i, by: "lg_v", hist: [{ st: "new", at: now, n: "found by VPEX Lead Gen" }] };
}


// ---------- Wall Street: quotes every 5 minutes while the market is open, hourly otherwise ----------
// Free public sources only: Yahoo Finance's chart data (with 3 months of daily closes for the trend), and Stooq's quote CSV
// when Yahoo doesn't answer for a symbol. Every number carries its source link and the time it is from.
const INTEL_WATCH = [["NVDA", "Nvidia"], ["MSFT", "Microsoft"], ["GOOGL", "Alphabet"], ["META", "Meta"], ["AMZN", "Amazon"], ["AAPL", "Apple"],
  ["AVGO", "Broadcom"], ["AMD", "AMD"], ["TSM", "TSMC"], ["PLTR", "Palantir"], ["ORCL", "Oracle"], ["ARM", "Arm"]];
function yahooHistUrl(sym) { return "https://query1.finance.yahoo.com/v8/finance/chart/" + encodeURIComponent(sym) + "?range=3mo&interval=1d"; }
const STOOQ_SYM = { "^GSPC": "^spx", "^IXIC": "^ndq", "^DJI": "^dji" };
function stooqSym(sym) { return STOOQ_SYM[sym] || (/^[A-Z.]{1,6}$/.test(sym) ? sym.toLowerCase() + ".us" : ""); }
function stooqUrl(sym) { const s = stooqSym(sym); return s ? "https://stooq.com/q/l/?s=" + encodeURIComponent(s) + "&f=sd2t2ohlcv&h&e=csv" : ""; }
function stooqPage(sym) { return "https://stooq.com/q/?s=" + encodeURIComponent(stooqSym(sym)); }
// The quote with its trend: a sparkline of daily closes, the 20-day average, the 1- and 3-month change and the range's high and low
function parseYahooHist(j, sym, name) {
  const q = parseYahoo(j, sym, name); if (!q) return null;
  try {
    const r = j.chart.result[0], ts = r.timestamp || [], cl = ((((r.indicators || {}).quote || [])[0] || {}).close || []);
    const pts = []; for (let i = 0; i < cl.length; i++) if (typeof cl[i] === "number" && isFinite(cl[i])) pts.push([Number(ts[i]) || 0, cl[i]]);
    const c = pts.map(function (p) { return p[1]; });
    if (c.length >= 2) {
      q.spark = c.slice(-64).map(function (x) { return rnd(x, 2); });
      q.hi = rnd(Math.max.apply(null, c.concat([q.last])), 2); q.lo = rnd(Math.min.apply(null, c.concat([q.last])), 2);
      const back = function (n) { return c.length > n ? c[c.length - 1 - n] : null; };
      const m1 = back(21), m3 = c[0];
      if (m1) q.m1 = rnd((q.last - m1) / m1 * 100, 2);
      if (m3) q.m3 = rnd((q.last - m3) / m3 * 100, 2);
      if (c.length >= 20) { const a = c.slice(-20); q.ma20 = rnd(a.reduce(function (x, y) { return x + y; }, 0) / 20, 2); }
    }
  } catch (e) { /* the quote alone still stands */ }
  return q;
}
// Stooq's CSV: Symbol,Date,Time,Open,High,Low,Close,Volume. No prior close in it, so no day change is claimed from it.
function parseStooq(csv, sym, name) {
  try {
    const lines = String(csv || "").trim().split(/\r?\n/); if (lines.length < 2) return null;
    const h = lines[0].toLowerCase().split(","), v = lines[1].split(","), get = function (k) { const i = h.indexOf(k); return i < 0 ? "" : v[i]; };
    const last = Number(get("close")); if (!isFinite(last) || last <= 0 || get("close") === "N/D") return null;
    const at = Date.parse(get("date") + "T" + (get("time") || "00:00:00") + "Z");
    return { sym: sym, name: name || sym, last: rnd(last, 2), at: isFinite(at) ? at : 0, u: stooqPage(sym), src: "Stooq" };
  } catch (e) { return null; }
}
function nyParts(ms) {
  const p = {}; new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", hour: "numeric", minute: "numeric", hourCycle: "h23" }).formatToParts(new Date(ms)).forEach(function (x) { p[x.type] = x.value; });
  return { wd: p.weekday, min: (Number(p.hour) % 24) * 60 + Number(p.minute) };
}
// The regular session, 9:30 AM to 4 PM in New York on a weekday (exchange holidays aren't modeled: the quotes just don't move)
function marketOpen(ms) { const p = nyParts(ms); return p.wd !== "Sat" && p.wd !== "Sun" && p.min >= 570 && p.min < 960; }
// Analysis: worked out only from the verified quotes above, each line with how it was worked out. No predictions here.
function marketRead(d) {
  const out = [], idx = d.idx || [], w = (d.watch || []).filter(function (q) { return typeof q.pct === "number"; });
  const pc = function (n) { return (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(n).toFixed(2) + "%"; };
  if (w.length) {
    const up = w.filter(function (q) { return q.pct > 0; }).length, s = w.slice().sort(function (a, b) { return b.pct - a.pct; });
    out.push({ k: "breadth", t: up + " of " + w.length + " AI & tech names are up on the day", basis: "Count of the watchlist above its prior close" });
    out.push({ k: "movers", t: "Strongest: " + s[0].name + " " + pc(s[0].pct) + ". Weakest: " + s[s.length - 1].name + " " + pc(s[s.length - 1].pct) + ".", basis: "Day change from the last two closes" });
  }
  idx.filter(function (q) { return (q.sym === "^GSPC" || q.sym === "^IXIC") && q.ma20; }).forEach(function (q) {
    const gap = (q.last - q.ma20) / q.ma20 * 100;
    out.push({ k: "trend", t: q.name + " is " + Math.abs(gap).toFixed(1) + "% " + (gap >= 0 ? "above" : "below") + " its 20-day average" + (typeof q.m1 === "number" ? ", " + pc(q.m1) + " over a month" : ""), basis: "Last level against the mean of the last 20 daily closes" });
  });
  const vix = idx.filter(function (q) { return q.sym === "^VIX"; })[0];
  if (vix) out.push({ k: "vix", t: "VIX " + vix.last.toFixed(2) + ": " + (vix.last < 15 ? "a calm market" : vix.last <= 25 ? "normal nerves" : "a stressed market") + " by the usual rule of thumb", basis: "Below 15 calm, 15–25 normal, above 25 stressed" });
  const ty = (d.yields || []).filter(function (q) { return q.sym === "^TNX"; })[0];
  if (ty && ty.spark && ty.spark.length > 21) { const bp = Math.round((ty.last - ty.spark[ty.spark.length - 22]) * 100); out.push({ k: "rates", t: "10-year yield " + ty.last.toFixed(2) + "%, " + (bp > 0 ? "up " : bp < 0 ? "down " : "flat ") + (bp ? Math.abs(bp) + " basis points" : "") + " over a month", basis: "Last level against the close 21 sessions back" }); }
  return out;
}

// ---------- Ops Center: the hourly self-audit ----------
// Looks at what the agents depend on and says plainly what's healthy, what's slipping and what's broken, with a link to fix it.
const GH_REPO = "777n2n8n5w-cloud/vpex";
function ghRunsUrl() { return "https://api.github.com/repos/" + GH_REPO + "/actions/runs?branch=main&per_page=40"; }
function auditChecks(s, now) {
  const out = [], age = function (t) { return t ? now - t : Infinity; }, hrs = function (ms) { const h = Math.round(ms / 36e5); return h < 48 ? h + " hours" : Math.round(h / 24) + " days"; };
  const add = function (k, st, t, d, u) { out.push(u ? { k: k, st: st, t: t, d: d, u: u } : { k: k, st: st, t: t, d: d }); };
  const I = s.intel, Q = s.quotes, open = marketOpen(now);
  if (!I) add("intel", "warn", "No intelligence brief yet", "The first one comes at 6:15 AM, or tap Refresh now in Research Row.");
  else if (age(I.at) > 30 * 36e5) add("intel", "bad", "The brief is " + hrs(age(I.at)) + " old", "The 6:15 AM run didn't save. Check the Deploy VPEX notifications workflow.");
  else add("intel", "ok", "Brief is current", "From " + hrs(age(I.at)) + " ago.");
  if (I && (I.errs || []).length) add("sources", "warn", (I.errs.length === 1 ? "1 source" : I.errs.length + " sources") + " didn't answer at the last brief", I.errs.join(", ") + ". The rest went out; the next run tries again.");
  else if (I) add("sources", "ok", "Every news and data source answered", "");
  const qMax = open ? 20 * 60000 : 3 * 36e5;
  if (!Q) add("quotes", "warn", "No market quotes yet", "The quotes job runs every 5 minutes in market hours and hourly otherwise.");
  else if (age(Q.at) > qMax) add("quotes", "bad", "Market quotes are " + Math.round(age(Q.at) / 60000) + " minutes old", open ? "They should refresh every 5 minutes while the market is open." : "They should refresh every hour.");
  else add("quotes", "ok", "Market quotes are current", (Q.n || 0) + " symbols" + (Q.fb ? ", " + Q.fb + " from the backup source" : ""));
  if (Q && (Q.miss || []).length) add("symbols", "warn", Q.miss.length + " symbol" + (Q.miss.length === 1 ? "" : "s") + " had no quote", Q.miss.join(", "));
  if (s.runsErr) add("ci", "info", "Couldn't check GitHub just now", s.runsErr);
  else if (s.runs) {
    const latest = {}; s.runs.forEach(function (r) { if (!latest[r.name] || r.created_at > latest[r.name].created_at) latest[r.name] = r; });
    const bad = Object.keys(latest).map(function (k) { return latest[k]; }).filter(function (r) { return r.status === "completed" && r.conclusion === "failure"; });
    if (bad.length) bad.forEach(function (r) { add("ci:" + r.name, "bad", r.name + " failed", "Its latest run on main failed.", r.html_url); });
    else add("ci", "ok", "Every workflow's latest run on main passed", Object.keys(latest).length + " workflows");
  }
  const pend = (s.queue || []).filter(function (x) { return x.status === "pending"; }), old = pend.filter(function (x) { return age(x.at) > 2 * 864e5; });
  if (old.length) add("approvals", "warn", old.length + " approval" + (old.length === 1 ? "" : "s") + " waiting over 2 days", "They hold up the agents that proposed them. Agent HQ has them.");
  else add("approvals", "ok", pend.length ? pend.length + " waiting for you, none stuck" : "Nothing waiting for your OK", "");
  if (s.strategy && age(s.strategy.at) > 50 * 36e5) add("strategy", "warn", "The daily strategy review is " + hrs(age(s.strategy.at)) + " old", "It runs each morning from the scheduled task.");
  const errs = (s.logs || []).filter(function (x) { return x.err && age(x.at) < 36e5 * 24; });
  if (errs.length) add("agents", "warn", errs.length + " agent error" + (errs.length === 1 ? "" : "s") + " in the last day", errs.slice(0, 3).map(function (x) { return x.t; }).join(" · "));
  const n = { ok: 0, warn: 0, bad: 0 }; out.forEach(function (c) { if (n[c.st] !== undefined) n[c.st]++; });
  return { at: now, checks: out, ok: n.ok, warn: n.warn, bad: n.bad, st: n.bad ? "bad" : n.warn ? "warn" : "ok" };
}


// A notification opens Command flown to where it happened: the agent's own panel (its id), else the agent's district
const AGENT_IDS = ["sec", "brief", "mkt", "ai", "fin", "dir", "rep", "hire", "lg_v", "lg_d", "fu_v", "fu_d", "msg_v", "msg_d", "cl_v", "cl_d", "in_v", "in_d", "audit"];
function agentLink(a) { return a === "audit" ? "ops" : AGENT_IDS.indexOf(a) >= 0 ? a : ""; }

// ---------- Competitor Watch: rival dialers' pricing pages and news ----------
// Each rival's public pricing page, read once a morning: the dollar amounts on it, and a fingerprint of them, so a change in
// their prices is noticed the day it happens (the page itself is the source; nothing is guessed when a page doesn't answer).
const RIVALS = [["PhoneBurner", "https://www.phoneburner.com/pricing"], ["Mojo Dialer", "https://www.mojosells.com/pricing/"], ["BatchDialer", "https://batchdialer.com/pricing"]];
const RIVAL_NEWS = "PhoneBurner OR \"Mojo Dialer\" OR BatchDialer OR \"power dialer\"";
function pageText(html) {
  return xmlText(String(html || "").replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, " ").replace(/<br\s*\/?>|<\/(p|div|li|h\d|td|tr)>/gi, " "));
}
function rivalPrices(text) {
  const out = [], seen = new Set(), re = /\$\s?(\d{1,4}(?:[.,]\d{2})?)(?:\s*(?:\/|per|a)\s*(month|mo|user|seat|agent|license|year|yr))?/gi;
  let m; while ((m = re.exec(String(text || ""))) && out.length < 10) {
    const v = "$" + m[1].replace(",", ".") + (m[2] ? "/" + ({ month: "mo", seat: "user", agent: "user", license: "user", year: "yr" }[m[2].toLowerCase()] || m[2].toLowerCase()) : "");
    if (Number(m[1].replace(",", ".")) > 0 && !seen.has(v)) { seen.add(v); out.push(v); }
  }
  return out;
}
// Companies the owner is placing (plan.placing): names only, at most 8, for a news search each
function placingList(plan) {
  const raw = plan && Array.isArray(plan.placing) ? plan.placing : [];
  const out = []; raw.forEach(function (n) { n = str(n, 80).replace(/<[^>]*>/g, "").replace(/[^\w &.'-]/g, "").trim().slice(0, 60); if (n.length >= 2 && out.indexOf(n) < 0 && out.length < 8) out.push(n); });
  return out;
}


// The golden hour: when the call plan's best window opens, each rep hears "dial now", with the numbers behind it
function goldenMessage(w, base, calls) {
  const h = Number(w.lh), hr = (h % 12 || 12) + (h < 12 ? " AM" : " PM");
  return { kind: "golden", title: str("Golden hour: call " + w.zone + " leads now", 90),
    body: str("It's " + hr + " there. " + w.rate + "% pick up at that hour vs " + base + "% on average (from " + Number(calls || 0).toLocaleString("en-US") + " of your calls). " + Number(w.n || 0).toLocaleString("en-US") + " leads ready.", 170),
    link: APP_URL, tag: "vpex-golden", leadId: "", office: "" };
}
function goldenDue(plan, now) {
  if (!plan || !Array.isArray(plan.windows)) return [];
  const sent = plan.sent || {};
  return plan.windows.filter(function (w) { return w && typeof w.at === "number" && w.at <= now + 5 * 60000 && w.at > now - 10 * 60000 && !sent[w.id]; });
}

module.exports = {
  loginEmail, loginInOffice, APP_URL, STALE_MS, DROP_MS, APPT_LEAD_MS, queueId, notifyAt, assigneeOf, taskEntries, diffQueue, handoffEvents, officeOpen,
  fmtWhen, leadLink, dueMessages, handoffMessage, testMessage, fcmMessage, deadToken, officeFromEmail, safeTz, firstName,
  localParts, digestDue, localDayBounds, digestCounts, digestMessage, holidayNames, holidayOn, leadSt, holidayHeads, holidayLine, HOL_STATES, ZONE_STATES,
  weekDue, weekLead, lastWeekBounds, weekDates, weekAdd, weekNew, weekMessage, utcDate,
  FLOOR_MAX, floorRequest, floorGate, floorRecipients, floorMessage,
  HIT_EVENTS, HIT_INDS, HIT_ORIGINS, HIT_DAY_KEYS, hitOriginOk, capHit, hitTok, parseHit, hitKey, unHitKey, nyDate, freshOffice,
  sha256hex, sameHash,
  SAVE_WINDOW, SAVE_GRACE, saveDates, saveAudit, saveDecision, saveMessage,
  CAREERS_ORIGINS, OWNER_EMAIL, HIRE_STATUSES, HIRE_PICK, HIRE_BG, HIRE_LIC, CHECK_EMAIL, careersOriginOk, hireCode, parseApplication, parseVisit, hiringMessage, parseResume, RESUME_MAX, RESUME_TYPES,
  calKey, calEvents, calIcs, icsFold, bookKey, zParts, bookLive, bookSlots, bookBusy, bookPrune, bookLedgerBusy, bookClash, bookView, bookApply, bookWhen, bookMessage, BOOK_TTL, BOOK_PICKS, arranged,
  INTEL_INDEXES, INTEL_YIELDS, INTEL_NEWS, INTEL_UA, EFFR_URL, yahooUrl, yahooPage, newsUrl, secUrl, parseYahoo, parseEffr, parseNews, parseSec, secNew, secAmended, intelBrief, briefMessage, xmlText,
  goldenMessage, goldenDue, AGENT_IDS, agentLink, RIVALS, RIVAL_NEWS, pageText, rivalPrices, placingList,
  INTEL_WATCH, yahooHistUrl, stooqUrl, stooqSym, parseYahooHist, parseStooq, nyParts, marketOpen, marketRead, GH_REPO, ghRunsUrl, auditChecks,
  IV_TTL, IV_PICKS, ivKey, ivLen, ivLive, ivMatch, ivSlots, ivLocal, ivView, ivApply, ivMessage, CONSENT_METHODS, parseConsent, RETAIN,
  agentMessage, LG_SEGS, LG_STATES, LG_DEF, OVERPASS_URL, OVERPASS_URLS, lgCfg, lgCombos, overpassQuery, parseOverpass, emailFromHtml, lgFresh, lgKnown, lgRecord, lgDigits, lgDomain };
