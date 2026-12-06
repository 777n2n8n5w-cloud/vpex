// VPEX notifications (Firebase Cloud Functions, 2nd gen).
//  - queueFromOffice / queueFromTeam: every time a lead record is saved, keep the alert queue in step with its follow-ups
//    and send handoff alerts to the closer right away.
//  - sendDue: every minute, send the follow-ups that just came due.
//  - sendTest: the "Send a test" button in the app.
//  - sendFloor: "Message your floor", an admin or manager sends one short message to every rep's phone (or the reps they pick).
//  - morningDigest: weekdays at 8:30 in each rep's time zone, what's waiting today;
//    the day before a federal holiday (Friday: a Monday holiday) it names follow-ups in states that ban sales calls on it; Mondays, admins and managers also get
//    last week on the floor (calls, conversations, interested, change from the week before, top caller).
//  - igDone: the "Done" button on an Instagram hand-off page (marks that post as posted by hand; needs the page's own key).
//  - hit: anonymous funnel counts from vpexdialer.com (page seen, demo opened, trial form, sign-up), by where people came from.
//  - cal: each login's follow-ups and appointments as a calendar feed its phone can subscribe to (a secret address).
//  - consent: proof of each cookie choice made on vpexdialer.com (random id, policy version, choice; no IP, nothing personal).
//  - careers: applications and influencer-link visits from the careers page (its own address); a new application is
//    saved for the owner's Command Center (Hiring) and sent to the owner's phone.
//  - freeLogin: an office admin's request to delete the sign-in account of someone already removed from the team, so their
//    username can be used again with nothing linking the new login to the old one.
// Tokens live in pushTokens/{id} (written by the app, readable only here). The queue lives in pushQueue/{id}.
"use strict";

const { onDocumentWritten, onDocumentCreated } = require("firebase-functions/v2/firestore");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { setGlobalOptions } = require("firebase-functions/v2");
const { onRequest } = require("firebase-functions/v2/https");
const logger = require("firebase-functions/logger");
const admin = require("firebase-admin");
const L = require("./lib");

admin.initializeApp();
const db = admin.firestore();

// The deploy writes FN_REGION (the region next to the database) into functions/.env.
// cpu "gcf_gen1" gives each instance a slice of a CPU sized to its memory (1/6 of one at 256 MiB) instead of a whole one,
// one request at a time. These functions mostly wait on the network, so they run just as well, and the project stays far
// under Cloud Run's regional CPU quota (on Dec 5 the deploy of 25 functions at a full CPU each went over it, and the
// notification test couldn't start).
setGlobalOptions({ region: process.env.FN_REGION || "us-central1", memory: "256MiB", cpu: "gcf_gen1", concurrency: 1, timeoutSeconds: 120, maxInstances: 5 });

function memberRef(office, uid) { return office ? db.doc("offices/" + office + "/members/" + uid) : db.doc("members/" + uid); }

// Is this person still allowed to get alerts for this office? (active login, office open)
async function allowed(office, uid, now, officeCache) {
  try {
    const m = await memberRef(office, uid).get();
    if (!m.exists || m.get("active") !== true) return false;
    if (!office) return true;
    let open = officeCache ? officeCache.get(office) : undefined;
    if (open === undefined) { const o = await db.doc("offices/" + office).get(); open = L.officeOpen(o.exists ? o.data() : null, now); if (officeCache) officeCache.set(office, open); }
    return open;
  } catch (e) { logger.warn("allowed check failed", { office, uid, err: String(e) }); return false; }
}

// Send messages to every phone a person turned notifications on for. Dead tokens are removed.
async function sendTo(uid, msgs, ttlSec) {
  if (!msgs.length) return { sent: 0, phones: 0 };
  const qs = await db.collection("pushTokens").where("uid", "==", uid).limit(20).get();
  if (qs.empty) return { sent: 0, phones: 0 };
  const batch = [], owners = [];
  qs.docs.forEach(function (d) {
    const t = d.get("token");
    if (typeof t !== "string" || !t) return;
    msgs.forEach(function (m) { batch.push(L.fcmMessage(t, m, ttlSec)); owners.push(d.ref); });
  });
  if (!batch.length) return { sent: 0, phones: 0 };
  let sent = 0;
  for (let i = 0; i < batch.length; i += 500) {
    const res = await admin.messaging().sendEach(batch.slice(i, i + 500));
    const dead = new Set();
    res.responses.forEach(function (r, j) {
      if (r.success) { sent++; return; }
      const code = r.error && r.error.code;
      if (L.deadToken(code)) dead.add(owners[i + j]);
      else logger.warn("push failed", { uid, code, msg: r.error && r.error.message });
    });
    await Promise.all(Array.from(dead).map(function (ref) { return ref.delete().catch(function () {}); }));
  }
  return { sent: sent, phones: qs.size };
}

// Token docs carry the phone's time zone so times read right on that phone.
async function tzFor(uid) {
  try { const qs = await db.collection("pushTokens").where("uid", "==", uid).limit(1).get(); return qs.empty ? "" : (qs.docs[0].get("tz") || ""); } catch (e) { return ""; }
}

async function onChunkWrite(office, chunkId, event) {
  if (!chunkId || chunkId.charAt(0) === "_") return;          // _team (settings) and _dnc (Do Not Call) hold no leads
  const before = event.data && event.data.before && event.data.before.exists ? event.data.before.data() : null;
  const after = event.data && event.data.after && event.data.after.exists ? event.data.after.data() : null;
  const now = Date.now();

  const d = L.diffQueue(office, chunkId, before, after, now);
  const writes = d.upserts.map(function (e) {
    const id = e.id; delete e.id; delete e.sig;
    return db.collection("pushQueue").doc(id).set(e);
  });
  // A lead can move to another record; only remove a queued alert if this record still owns it.
  const removes = d.removes.map(function (id) {
    return db.runTransaction(async function (tx) {
      const ref = db.collection("pushQueue").doc(id), s = await tx.get(ref);
      if (s.exists && s.get("ck") === chunkId) tx.delete(ref);
    });
  });
  await Promise.all(writes.concat(removes));

  // Handoffs: tell the closer now. A marker makes sure each handoff is announced once, even if the record moves.
  const evs = L.handoffEvents(office, before, after, now);
  for (const ev of evs) {
    try {
      await db.collection("pushSent").doc(ev.key).create({ at: now, uid: ev.h.to.uid, office: office || "" });
    } catch (e) { continue; }                                   // already announced
    if (!(await allowed(office, ev.h.to.uid, now, null))) continue;
    const tz = await tzFor(ev.h.to.uid);
    const r = await sendTo(ev.h.to.uid, [L.handoffMessage(office, ev, tz, now)], 86400);
    logger.info("handoff alert", { office, lead: ev.leadId, sent: r.sent });
  }
}

exports.queueFromOffice = onDocumentWritten({ document: "offices/{office}/leadChunks/{chunk}", retry: false }, function (event) {
  return onChunkWrite(event.params.office, event.params.chunk, event);
});
exports.queueFromTeam = onDocumentWritten({ document: "leadChunks/{chunk}", retry: false }, function (event) {
  return onChunkWrite("", event.params.chunk, event);
});

// Follow-ups that existed before notifications were turned on get queued once, on the first run.
let backfillSeen = false;   // per server instance: once the flag exists, stop touching it (it used to cost a write attempt a minute)
async function backfillOnce(now) {
  if (backfillSeen) return;
  const flag = db.doc("pushMeta/backfill");
  try { await flag.create({ startedAt: now }); } catch (e) { backfillSeen = true; return; }
  backfillSeen = true;
  let n = 0;
  const scan = async function (office, col) {
    const qs = await col.get();
    for (const doc of qs.docs) {
      if (doc.id.charAt(0) === "_") continue;
      const d = L.diffQueue(office, doc.id, null, doc.data(), now);
      for (const e of d.upserts) { const id = e.id; delete e.id; delete e.sig; await db.collection("pushQueue").doc(id).set(e); n++; }
    }
  };
  await scan("", db.collection("leadChunks"));
  const offices = await db.collection("offices").get();
  for (const o of offices.docs) await scan(o.id, db.collection("offices/" + o.id + "/leadChunks"));
  await flag.set({ startedAt: now, doneAt: Date.now(), queued: n });
  logger.info("backfill done", { queued: n });
}

exports.sendDue = onSchedule({ schedule: "every 1 minutes", timeZone: "Etc/UTC", retryCount: 0 }, async function () {
  const now = Date.now();
  await backfillOnce(now);
  const qs = await db.collection("pushQueue").where("at", "<=", now + 20000).orderBy("at").limit(400).get();
  if (qs.empty) return;
  // Claim each alert by deleting it as it was read; if it was rescheduled meanwhile (or another run took it), skip it.
  const claimed = [];
  await Promise.all(qs.docs.map(async function (doc) {
    try { await doc.ref.delete({ lastUpdateTime: doc.updateTime }); claimed.push(doc.data()); } catch (e) { /* changed or taken */ }
  }));
  const groups = new Map();
  claimed.forEach(function (e) {
    if (!e || !e.uid || now - e.at > L.DROP_MS) return;          // hours late (outage): don't buzz about it now
    const k = (e.office || "") + "|" + e.uid;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(e);
  });
  let sent = 0;
  const offices = new Map();
  for (const [k, items] of groups) {
    const office = items[0].office || "", uid = items[0].uid;
    if (!(await allowed(office, uid, now, offices))) continue;
    items.sort(function (a, b) { return a.at - b.at; });
    const r = await sendTo(uid, L.dueMessages(items), 3600);
    sent += r.sent;
  }
  logger.info("due alerts", { claimed: claimed.length, people: groups.size, sent: sent });

  // Once a day: forget phones that haven't opened VPEX in 4 months.
  const t = new Date(now);
  if (t.getUTCHours() === 8 && t.getUTCMinutes() === 0) {
    const old = await db.collection("pushTokens").where("at", "<", now - 120 * 86400000).limit(300).get();
    await Promise.all(old.docs.map(function (d) { return d.ref.delete().catch(function () {}); }));
    await retention(now);
  }
});

// Keep only what's needed (the Privacy Policy's retention section): handoff markers 30 days, once-a-day send marks and
// rate-limit gates 14 days, cookie-consent proof 3 years. A few hundred at a time, once a day, so it never runs long.
async function retention(now) {
  const sweep = async function (col, field, before) {
    try {
      const qs = await db.collection(col).where(field, "<", before).limit(300).get();
      await Promise.all(qs.docs.map(function (d) { return d.ref.delete().catch(function () {}); }));
      return qs.size;
    } catch (e) { logger.warn("retention sweep failed", { col, err: String(e).slice(0, 200) }); return 0; }
  };
  const n = { pushSent: await sweep("pushSent", "at", now - L.RETAIN.pushSent), pushMeta: await sweep("pushMeta", "at", now - L.RETAIN.pushMeta),
    consent: await sweep("consentLog", "at", now - L.RETAIN.consent) };
  logger.info("retention", n);
}

// "Send a test" in the app writes pushTests/{id}; this sends it to that person's phones and removes the request.
const TEST_DELAY_MS = Number(process.env.TEST_DELAY_MS || 5000);
exports.sendTest = onDocumentCreated({ document: "pushTests/{id}", retry: false }, async function (event) {
  const snap = event.data;
  if (!snap) return;
  const d = snap.data() || {}, now = Date.now();
  await snap.ref.delete().catch(function () {});
  if (typeof d.uid !== "string" || typeof d.at !== "number" || Math.abs(now - d.at) > 5 * 60000) return;
  const gate = db.doc("pushMeta/test_" + d.uid);
  const last = await gate.get();
  if (last.exists && now - (last.get("at") || 0) < 15000) return;   // one test every 15 seconds is plenty
  await gate.set({ at: now });
  await new Promise(function (res) { setTimeout(res, TEST_DELAY_MS); });   // time to lock the phone and see it on the lock screen
  const r = await sendTo(d.uid, [L.testMessage(typeof d.office === "string" ? d.office : "")], 600);
  logger.info("test alert", { uid: d.uid, sent: r.sent, phones: r.phones });
});

// ---------- "Message your floor" ----------
// The app writes pushFloor/{uid_time} {uid, office, at, body, to}. Only an active admin or manager of an open office can send.
// The message goes to the reps' phones, is kept in floor/{id} so reps with VPEX open (or without notifications on) see it
// as a banner, and the sender gets a receipt in pushFloorDone/{id}: how many reps it reached and who doesn't have notifications on.
exports.sendFloor = onDocumentCreated({ document: "pushFloor/{id}", retry: false }, async function (event) {
  const snap = event.data;
  if (!snap) return;
  const id = event.params.id, now = Date.now();
  await snap.ref.delete().catch(function () {});
  const req = L.floorRequest(snap.data(), id, now);
  if (!req) return;
  const done = db.doc("pushFloorDone/" + id);
  const finish = function (x) { return done.set(Object.assign({ uid: req.uid, at: now }, x)).catch(function (e) { logger.warn("floor receipt failed", { err: String(e) }); }); };
  const office = req.office;
  const me = await memberRef(office, req.uid).get().catch(function () { return null; });
  if (!me || !me.exists || me.get("active") !== true || !L.weekLead(me.get("role"))) return finish({ status: "not-allowed" });
  if (office) {
    const o = await db.doc("offices/" + office).get();
    if (!L.officeOpen(o.exists ? o.data() : null, now)) return finish({ status: "closed" });
  }
  const gate = db.doc("pushMeta/floor_" + (office || "_team"));
  const lim = await db.runTransaction(async function (tx) {
    const g = await tx.get(gate);
    const r = L.floorGate(g.exists ? g.data() : null, now);
    if (r.ok) tx.set(gate, r.next);
    return r;
  });
  if (!lim.ok) return finish({ status: lim.why });
  const ms = await (office ? db.collection("offices/" + office + "/members") : db.collection("members")).where("active", "==", true).get();
  const people = L.floorRecipients(ms.docs.map(function (d) { return { uid: d.id, name: d.get("name") || d.get("username") || "" }; }), req.uid, req.to);
  const byName = me.get("name") || me.get("username") || "";
  await db.doc((office ? "offices/" + office + "/" : "") + "floor/" + id).set({ by: req.uid, byName: byName, body: req.body, to: req.to, at: now });
  const msg = L.floorMessage(office, byName, req.body);
  const res = await Promise.all(people.map(function (p) {
    return sendTo(p.uid, [msg], 3600).catch(function () { return { sent: 0, phones: 0 }; }).then(function (r) { return { p: p, r: r }; });
  }));
  const reached = res.filter(function (x) { return x.r.sent > 0; }), off = res.filter(function (x) { return !x.r.sent; });
  await finish({ status: "sent", people: people.length, reached: reached.length, phones: reached.reduce(function (n, x) { return n + x.r.sent; }, 0),
    off: off.slice(0, 40).map(function (x) { return x.p.name || "A rep"; }) });
  logger.info("floor message", { office: office ? "office" : "team", people: people.length, reached: reached.length });
  // keep two days of messages
  const old = await db.collection((office ? "offices/" + office + "/" : "") + "floor").where("at", "<", now - 2 * 86400000).limit(50).get().catch(function () { return null; });
  if (old) await Promise.all(old.docs.map(function (d) { return d.ref.delete().catch(function () {}); }));
  // and a day of receipts
  const oldR = await db.collection("pushFloorDone").where("at", "<", now - 86400000).limit(50).get().catch(function () { return null; });
  if (oldR) await Promise.all(oldR.docs.map(function (d) { return d.ref.delete().catch(function () {}); }));
});

// ---------- morning summary ----------
// Weekdays in the 8 o'clock hour of each rep's own time zone: one notification with what's waiting today.
exports.morningDigest = onSchedule({ schedule: "30 * * * *", timeZone: "Etc/UTC", retryCount: 0, timeoutSeconds: 300 }, async function () {
  const now = Date.now();
  const toks = await db.collection("pushTokens").get();
  const people = new Map();
  toks.docs.forEach(function (d) {
    const uid = d.get("uid");
    if (typeof uid !== "string" || people.has(uid)) return;
    people.set(uid, { office: typeof d.get("office") === "string" ? d.get("office") : "", tz: L.safeTz(d.get("tz")) });
  });
  const officeCache = new Map(), chunkCache = new Map(), weekCache = new Map();
  let sent = 0, due = 0, weekSent = 0;
  for (const [uid, p] of people) {
    const lp = L.localParts(now, p.tz);
    if (!L.digestDue(lp)) continue;
    due++;
    if (!(await allowed(p.office, uid, now, officeCache))) continue;
    let name = "", role = "";
    try { const m = await memberRef(p.office, uid).get(); name = (m.exists && m.get("name")) || ""; role = (m.exists && m.get("role")) || ""; } catch (e) {}
    // Mondays, admins and managers: last week on the floor (its own once-a-week mark; never stops the morning summary).
    if (L.weekDue(lp) && L.weekLead(role)) {
      try {
        await db.doc("pushMeta/week_" + uid + "_" + lp.date).create({ at: now });
        const msg = L.weekMessage(name, await floorWeek(p.office, now, p.tz, weekCache), p.office);
        if (msg) weekSent += (await sendTo(uid, [msg], 6 * 3600)).sent;
      } catch (e) { if (!/exists/i.test(String(e && e.message)) && !(e && (e.code === 6 || e.code === "already-exists"))) logger.warn("week summary failed", { err: String(e) }); }
    }
    try { await db.doc("pushMeta/digest_" + uid + "_" + lp.date).create({ at: now }); } catch (e) { continue; }   // already sent today
    let chunks = chunkCache.get(p.office);
    if (!chunks) {
      const qs = await db.collection(p.office ? "offices/" + p.office + "/leadChunks" : "leadChunks").get();
      chunks = qs.docs.filter(function (d) { return d.id.charAt(0) !== "_"; }).map(function (d) { return d.data(); });
      chunkCache.set(p.office, chunks);
    }
    const counts = L.digestCounts(chunks, uid, now, p.tz);
    try { counts.hol = L.holidayHeads(chunks, uid, now, p.tz); } catch (e) { logger.warn("holiday heads-up failed", { err: String(e) }); }
    const msg = L.digestMessage(name, counts, p.office, p.tz);
    if (!msg) continue;
    const r = await sendTo(uid, [msg], 4 * 3600);
    sent += r.sent;
  }
  logger.info("morning summary", { people: people.size, due, sent, weekSent });
});

// Every hour: did every call a rep logged in the last day reach the server, and is any phone holding saves it can't
// send? If not, the office's admins get a push (once, again every 4 hours while it lasts, and "saving again" when it's
// fixed). Checks the original team and every open office. Reads only; the one write is its own note of what it sent.
exports.saveCheck = onSchedule({ schedule: "10 * * * *", timeZone: "Etc/UTC", retryCount: 0, timeoutSeconds: 300 }, async function () {
  const now = Date.now(), ID = admin.firestore.FieldPath.documentId();
  const toks = await db.collection("pushTokens").get(), tzOf = new Map();
  toks.docs.forEach(function (d) { const u = d.get("uid"); if (typeof u === "string" && !tzOf.has(u)) tzOf.set(u, L.safeTz(d.get("tz"))); });
  const scopes = [""];
  (await db.collection("offices").get()).docs.forEach(function (d) { if (L.officeOpen(d.data(), now)) scopes.push(d.id); });
  let checked = 0, alerts = 0, clears = 0, missing = 0;
  for (const office of scopes) {
    try {
      const base = office ? "offices/" + office + "/" : "";
      const members = {}, admins = [];
      (await db.collection(base + "members").get()).docs.forEach(function (d) { const m = d.data() || {}; members[d.id] = m; if (m.role === "admin" && m.active === true && tzOf.has(d.id)) admins.push(d.id); });
      if (!admins.length) continue;   // nobody here turned notifications on
      const chunks = (await db.collection(base + "leadChunks").get()).docs.filter(function (d) { return d.id.charAt(0) !== "_"; }).map(function (d) { return d.data(); });
      const callDocs = [], acts = [], days = L.saveDates(now);
      for (const d of days) {
        const qs = await db.collection(base + "callDays").where(ID, ">=", d).where(ID, "<=", d + "~").get();
        qs.docs.forEach(function (x) { callDocs.push(x.data()); });
      }
      // each day's activity: the shared act_{date} (older app versions) and everyone's own act_{date}_{uid}
      for (const d of [L.utcDate(now - 2 * 86400000)].concat(days)) {
        const qa = await db.collection(base + "callDays").where(ID, ">=", "act_" + d).where(ID, "<=", "act_" + d + "~").get();
        qa.docs.forEach(function (x) { acts.push(x.data()); });
      }
      const r = L.saveAudit(chunks, callDocs, acts, members, now);
      checked++; missing += r.missing.length;
      const noteRef = db.doc("pushMeta/save_" + (office || "_team")), note = await noteRef.get();
      const kind = L.saveDecision(r, note.exists ? note.data() : null, now);
      if (!kind) continue;
      const msg = L.saveMessage(kind, r, office);
      let sent = 0;
      for (const uid of admins) {
        const h = L.localParts(now, tzOf.get(uid)).hour;
        if (h >= 8 && h < 21) sent += (await sendTo(uid, [msg], 4 * 3600)).sent;   // 8 AM to 9 PM their time; overnight finds go out at 8
      }
      if (!sent) continue;   // not sent (quiet hours, no working phone): try again next hour
      if (kind === "alert") alerts++; else clears++;
      await noteRef.set({ open: kind === "alert", sig: r.sig, at: now, people: r.people.length, missing: r.missing.length });
    } catch (e) { logger.warn("save check failed", { office: office ? "office" : "team", err: String(e) }); }
  }
  logger.info("save check", { scopes: scopes.length, checked, missing, alerts, clears });
});

// Last week's calls for one office (and the week before, for the change), read one UTC day at a time so a big floor
// never holds two weeks of calls at once. Cached per office and time zone for the run.
async function floorWeek(office, now, tz, cache) {
  const key = office + "|" + tz;
  if (cache.has(key)) return cache.get(key);
  const col = db.collection(office ? "offices/" + office + "/callDays" : "callDays"), ID = admin.firestore.FieldPath.documentId();
  const b = L.lastWeekBounds(now, tz), pb = L.lastWeekBounds(b.start + 12 * 3600000, tz);
  const read = async function (bounds, w) {
    for (const d of L.weekDates(bounds)) {
      const qs = await col.where(ID, ">=", d).where(ID, "<=", d + "~").get();   // {date}, {date}_{uid}, {date}_{uid}_{HH}; not n_ / act_
      qs.docs.forEach(function (x) { L.weekAdd(w, x.data(), bounds); });
    }
    return w;
  };
  const w = await read(b, L.weekNew());
  w.prev = (await read(pb, L.weekNew())).calls;
  w.seen = {};
  cache.set(key, w);
  return w;
}

// The Instagram bot's hand-off page: Vincent taps Done after posting by hand. Each page carries a one-time key that the bot
// saved with that post, so only that page can mark that post. Nothing else can be read or changed through this.
exports.igDone = onRequest({ invoker: "public", cors: true, maxInstances: 2, timeoutSeconds: 20 }, async function (req, res) {
  const id = String(req.query.id || ""), k = String(req.query.k || "");
  if (req.method !== "POST" || !/^[A-Za-z0-9._-]{1,120}$/.test(id) || k.length < 16) { res.status(400).json({ ok: false }); return; }
  const ref = db.doc("igBot/posted/items/" + id);
  try {
    const out = await db.runTransaction(async function (t) {
      const s = await t.get(ref);
      if (!s.exists || !s.get("doneKey") || s.get("doneKey") !== k) return "denied";
      if (s.get("by") === "hand" && s.get("status") === "posted") return "already";
      t.update(ref, { status: "posted", by: "hand", doneAt: Date.now() / 1000 });
      return "ok";
    });
    if (out === "denied") { res.status(403).json({ ok: false }); return; }
    res.json({ ok: true, already: out === "already" });
  } catch (e) {
    logger.error("igDone failed", { id: id, err: String(e) });
    res.status(500).json({ ok: false });
  }
});

// ---------- growth counts ----------
// Beacons from vpexdialer.com: one counter per (step, source, medium, campaign, post, industry, phone/computer) per day in
// growth/days/items/{YYYY-MM-DD}. Nothing that identifies a person is sent or kept. For a sign-up, the office's name is
// stored once with where it came from (growth/offices/items/{office}), only if that office was created in the last 3 hours.
// No app user can read growth/ (the database rules have no rule for it); the Instagram bot reads it for the weekly scorecard.
let hitWindow = 0, hitCount = 0;
function hitBudget(now) { if (now - hitWindow > 60000) { hitWindow = now; hitCount = 0; } return ++hitCount <= 1200; }
// The counter names already in today's document, read once per server instance per day (to cap new ones; see L.capHit).
let hitDay = "", hitSeen = null;
async function hitKeysToday(day) {
  if (hitDay !== day || !hitSeen) {
    const snap = await db.doc("growth/days/items/" + day).get();
    const c = snap.exists ? snap.get("c") : null;
    hitSeen = new Set(c && typeof c === "object" ? Object.keys(c) : []); hitDay = day;
  }
  return hitSeen;
}
exports.hit = onRequest({ invoker: "public", cors: L.HIT_ORIGINS, maxInstances: 10, timeoutSeconds: 10 }, async function (req, res) {
  const now = Date.now();
  if (req.method !== "POST") { res.status(405).end(); return; }
  const origin = req.get("origin") || "";
  if (!L.hitOriginOk(origin)) { res.status(403).end(); return; }
  if (!hitBudget(now)) { res.status(429).end(); return; }
  const raw = req.rawBody ? req.rawBody.toString("utf8") : (typeof req.body === "string" ? req.body : JSON.stringify(req.body || {}));
  const parsed = raw.length <= 2000 ? L.parseHit(raw) : null;
  if (!parsed) { res.status(400).end(); return; }
  const day = L.nyDate(now), inc = admin.firestore.FieldValue.increment(1);
  try {
    const seen = await hitKeysToday(day), h = L.capHit(parsed, seen), key = L.hitKey(h);
    seen.add(key);
    const writes = [db.doc("growth/days/items/" + day).set({ day: day, t: inc, c: { [key]: inc } }, { merge: true })];
    if (h.e === "signup") writes.push((async function () {
      const o = await db.doc("offices/" + h.o).get();
      if (!o.exists || !L.freshOffice(o.data(), now)) return;
      try { await db.doc("growth/offices/items/" + h.o).create({ at: now, s: h.s, m: h.m, c: h.c, n: h.n, i: h.i || o.get("industry") || "", d: h.d }); } catch (e) {}   // first one wins
    })());
    await Promise.all(writes);
    res.status(204).end();
  } catch (e) {
    logger.warn("hit failed", { err: String(e) });
    res.status(500).end();
  }
});

// ---------- cookie consent records ----------
// The banner on vpexdialer.com posts each choice here (accept all, reject all, saved preferences, withdrawn, or the
// browser's Global Privacy Control). Stored as consentLog/{id}_{time}: the proof a regulator can ask for. Nobody reads
// it from the app (the database rules have no rule for it); deleted after 3 years by the daily retention sweep.
let consentWindow = 0, consentCount = 0;
exports.consent = onRequest({ invoker: "public", cors: L.HIT_ORIGINS, maxInstances: 2, timeoutSeconds: 10 }, async function (req, res) {
  const now = Date.now();
  if (req.method !== "POST") { res.status(405).end(); return; }
  if (!L.hitOriginOk(req.get("origin") || "")) { res.status(403).end(); return; }
  if (now - consentWindow > 60000) { consentWindow = now; consentCount = 0; }
  if (++consentCount > 600) { res.status(429).end(); return; }
  const raw = req.rawBody ? req.rawBody.toString("utf8") : (typeof req.body === "string" ? req.body : JSON.stringify(req.body || {}));
  const c = raw.length <= 600 ? L.parseConsent(raw) : null;
  if (!c) { res.status(400).end(); return; }
  try {
    await db.doc("consentLog/" + c.id + "_" + now).set(Object.assign({ at: now }, c));
    res.status(204).end();
  } catch (e) {
    logger.warn("consent failed", { err: String(e).slice(0, 200) });
    res.status(500).end();
  }
});

// ---------- calendar feed ----------
// GET https://<region>-<project>.cloudfunctions.net/cal?k=vc_<office>_<uid>_<secret> (webcal:// on an iPhone): that login's
// open follow-ups and appointments as an iCalendar feed. The login keeps only the secret's SHA-256 in its own record
// (leadChunks/r_<uid>, calFeed.h); a turned-off login, a removed key or a paused office gets nothing.
exports.cal = onRequest({ invoker: "public", cors: false, maxInstances: 3, timeoutSeconds: 30 }, async function (req, res) {
  const now = Date.now(), no = function (code, msg) { res.status(code).set("Content-Type", "text/plain; charset=utf-8").send(msg); };
  if (req.method !== "GET" && req.method !== "HEAD") return no(405, "Use GET.");
  const k = L.calKey(String((req.query && req.query.k) || "").replace(/\.ics$/, ""));
  if (!k) return no(404, "Not found.");
  const pre = k.office ? "offices/" + k.office + "/" : "";
  try {
    const mine = await db.doc(pre + "leadChunks/r_" + k.uid).get();
    const cf = mine.exists ? mine.get("calFeed") : null;
    if (!cf || !L.sameHash(cf.h, L.sha256hex(k.secret))) return no(404, "Not found.");
    if (!(await allowed(k.office, k.uid, now, null))) return no(403, "This calendar is turned off.");
    const qs = await db.collection(pre + "leadChunks").get();
    const ev = L.calEvents(k.office, qs.docs.filter(function (d) { return d.id.charAt(0) !== "_"; }).map(function (d) { return d.data(); }), k.uid, now);
    res.status(200).set("Content-Type", "text/calendar; charset=utf-8").set("Cache-Control", "private, max-age=300").send(L.calIcs(ev, now));
  } catch (e) {
    logger.error("cal failed", { err: String(e) });
    no(500, "Try again later.");
  }
});

// ---------- booking links ----------
// GET  .../book?k=vb_<office>_<leadId>_<secret>  → the times the lead can pick (JSON), for vpexdialer.com/book/
// POST .../book {k, at}                           → books that time: a follow-up for the rep in the lead's record, and a push.
// Wrong, expired or turned-off links all answer 404, so a link says nothing about whether a lead exists.
let bookWindow = 0, bookCount = 0;
const bookPer = new Map();
exports.book = onRequest({ invoker: "public", cors: L.HIT_ORIGINS, maxInstances: 3, timeoutSeconds: 30 }, async function (req, res) {
  const now = Date.now();
  res.set("Cache-Control", "no-store");
  if (req.method !== "GET" && req.method !== "POST") { res.status(405).json({ error: "method" }); return; }
  if (now - bookWindow > 60000) { bookWindow = now; bookCount = 0; bookPer.clear(); }
  if (++bookCount > 600) { res.status(429).json({ error: "busy" }); return; }
  let body = {};
  if (req.method === "POST") {
    const raw = req.rawBody ? req.rawBody.toString("utf8") : (typeof req.body === "string" ? req.body : JSON.stringify(req.body || {}));
    if (raw.length > 500) { res.status(400).json({ error: "bad" }); return; }
    try { body = JSON.parse(raw) || {}; } catch (e) { res.status(400).json({ error: "bad" }); return; }
  }
  const k = L.bookKey(req.method === "POST" ? body.k : (req.query && req.query.k));
  const gone = function () { res.status(404).json({ error: "gone" }); };
  if (!k) return gone();
  const n = (bookPer.get(k.leadId) || 0) + 1; bookPer.set(k.leadId, n);
  if (n > 30) { res.status(429).json({ error: "busy" }); return; }
  const pre = k.office ? "offices/" + k.office + "/" : "";
  try {
    const qs = await db.collection(pre + "leadChunks").get();
    const docs = qs.docs.filter(function (d) { return d.id.charAt(0) !== "_"; });
    const home = docs.find(function (d) { const ls = d.get("leads"); return ls && Object.prototype.hasOwnProperty.call(ls, k.leadId); });
    if (!home) return gone();
    const lead = home.get("leads")[k.leadId] || {}, book = lead.book;
    if (!L.bookLive(book, now) || !L.sameHash(book.h, L.sha256hex(k.secret))) return gone();
    if (lead.dnc || lead.retired || lead.badNumber) return gone();
    if (!(await allowed(k.office, book.by.uid, now, null))) return gone();
    let co = "";
    if (k.office) { const o = await db.doc("offices/" + k.office).get(); co = o.exists ? (o.get("name") || "") : ""; }
    const ledDoc = qs.docs.find(function (d) { return d.id === "_book"; }), led = (ledDoc && ledDoc.get("b")) || {};
    const busy = L.bookBusy(docs.map(function (d) { return d.data(); }), book.by.uid, now, k.leadId).concat(L.bookLedgerBusy(led, book.by.uid, now, k.leadId));
    const slots = L.bookSlots(book, now, busy);
    // The page asks for its times by POST with no "at", so the key travels in the body, never in a URL that request logs keep.
    if (req.method === "GET" || body.at === undefined) { res.status(200).json(L.bookView(lead, book, co, slots, now)); return; }

    if ((Number(book.n) || 0) >= L.BOOK_PICKS) { res.status(429).json({ error: "limit", view: L.bookView(lead, book, co, slots, now) }); return; }
    const at = Number(body.at);
    if (slots.indexOf(at) < 0) { res.status(409).json({ error: "taken", view: L.bookView(lead, book, co, slots, now) }); return; }
    const ref = home.ref, field = new admin.firestore.FieldPath("leads", k.leadId), ledRef = db.doc(pre + "leadChunks/_book");
    let moved = false;
    const out = await db.runTransaction(async function (tx) {
      const snap = await tx.get(ref), lsnap = await tx.get(ledRef), cur = snap.exists ? (snap.get("leads") || {})[k.leadId] : null;
      if (!cur || !L.bookLive(cur.book, now) || cur.book.h !== book.h) return "gone";
      if ((Number(cur.book.n) || 0) >= L.BOOK_PICKS) return "limit";                 // changed enough times: the rep takes it from here
      const b = (lsnap.exists && lsnap.get("b")) || {};
      if (L.bookClash(b, k.leadId, book.by.uid, at, now)) return "taken";          // another lead took this time a moment ago
      moved = typeof cur.book.picked === "number" && cur.book.picked > now;
      const next = L.bookApply(cur, k.leadId, at, now), task = next.tasks[next.tasks.length - 1];
      const nb = L.bookPrune(b, now); nb[k.leadId] = { t: task, u: book.by.uid, at: at, h: task.bookH, ts: now };
      tx.update(ref, field, next);
      tx.set(ledRef, { b: nb });
      return "ok";
    });
    if (out === "gone") return gone();
    if (out === "limit") { res.status(429).json({ error: "limit", view: L.bookView(lead, book, co, slots, now) }); return; }
    if (out === "taken") { res.status(409).json({ error: "taken", view: L.bookView(lead, book, co, slots.filter(function (t) { return t !== at; }), now) }); return; }
    const tz = (await tzFor(book.by.uid)) || book.rtz;
    const r = await sendTo(book.by.uid, [L.bookMessage(k.office, k.leadId, lead, at, tz, moved)], 86400).catch(function () { return { sent: 0 }; });
    logger.info("booking", { office: k.office ? "office" : "team", moved: moved, sent: r.sent });
    const nb2 = Object.assign({}, book, { picked: at, n: (Number(book.n) || 0) + 1 });
    res.status(200).json(Object.assign(L.bookView({ name: lead.name, tasks: [] }, nb2, co, slots, now), { ok: true }));
  } catch (e) {
    logger.error("book failed", { err: String(e).slice(0, 200) });
    res.status(500).json({ error: "later" });
  }
});

// ---------- freeLogin ----------
// POST { office, uid } after Remove, or { office, username } when Add a rep finds the username still held by an old account.
// Signed-in office admins only (Authorization: Bearer <ID token>); only accounts of their own office; never anyone still on
// the team, never themselves, never VPEX's owner. Deletes the sign-in account and its phones' notification tokens.
exports.freeLogin = onRequest({ invoker: "public", cors: L.HIT_ORIGINS, maxInstances: 2, timeoutSeconds: 20 }, async function (req, res) {
  if (req.method !== "POST") { res.status(405).json({ error: "method" }); return; }
  const raw = typeof req.body === "string" ? req.body : JSON.stringify(req.body || {});
  if (raw.length > 400) { res.status(413).json({ error: "size" }); return; }
  let body = {}; try { body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {}); } catch (e) { res.status(400).json({ error: "bad" }); return; }
  const project = process.env.GCLOUD_PROJECT || "dovetail-f863c";
  const office = /^[a-z0-9][a-z0-9-]{2,31}$/.test(String(body.office || "")) ? String(body.office) : "";
  if (body.office && !office) { res.status(400).json({ error: "office" }); return; }
  const m = /^Bearer (.{20,4096})$/.exec(String(req.get("Authorization") || ""));
  if (!m) { res.status(401).json({ error: "sign-in" }); return; }
  let caller;
  try { caller = await admin.auth().verifyIdToken(m[1]); } catch (e) { res.status(401).json({ error: "sign-in" }); return; }
  try {
    if (!L.loginInOffice(caller.email, office, project)) { res.status(403).json({ error: "office" }); return; }
    const cm = await memberRef(office, caller.uid).get();
    if (!cm.exists || cm.get("role") !== "admin" || cm.get("active") === false) { res.status(403).json({ error: "admin" }); return; }
    let user = null;
    if (body.uid) {
      if (!/^[A-Za-z0-9]{6,128}$/.test(String(body.uid))) { res.status(400).json({ error: "uid" }); return; }
      try { user = await admin.auth().getUser(String(body.uid)); } catch (e) { res.status(200).json({ ok: true, gone: true }); return; }
    } else {
      const email = L.loginEmail(body.username, office, project);
      if (!email) { res.status(400).json({ error: "username" }); return; }
      try { user = await admin.auth().getUserByEmail(email); } catch (e) { res.status(200).json({ ok: true, gone: true }); return; }
    }
    if (!L.loginInOffice(user.email, office, project)) { res.status(403).json({ error: "office" }); return; }
    if (user.uid === caller.uid || (!office && /^vincent@/.test(String(user.email)))) { res.status(403).json({ error: "self" }); return; }
    if ((await memberRef(office, user.uid).get()).exists) { res.status(409).json({ error: "in-use" }); return; }
    await admin.auth().deleteUser(user.uid);
    try { const tk = await db.collection("pushTokens").where("uid", "==", user.uid).limit(50).get(); await Promise.all(tk.docs.map(function (d) { return d.ref.delete(); })); } catch (e) {}
    logger.info("freeLogin", { office: office ? "office" : "team" });
    res.status(200).json({ ok: true });
  } catch (e) {
    logger.error("freeLogin failed", { err: String(e && e.code || e) });
    res.status(500).json({ error: "server" });
  }
});

// ---------- careers (hiring) ----------
// The careers page posts here:  {t:"apply", d:{...}} → saves hiring/apps/items/{id} and alerts the owner's phone;
//                                {t:"visit", ref} → counts a visit to that influencer's link (hiring/stats/items/{CODE}).
// Only the careers page's own addresses may call it. Answers say nothing about what is stored. Duplicate applications
// (same email within a day) are acknowledged but not saved twice.
let careersWindow = 0, careersCount = 0;
const careersPer = new Map();
let ownerUid = "", ownerAt = 0;
async function owner() {
  if (ownerUid && Date.now() - ownerAt < 3600000) return ownerUid;
  try { const u = await admin.auth().getUserByEmail(L.OWNER_EMAIL); ownerUid = u.uid; ownerAt = Date.now(); } catch (e) { logger.warn("owner lookup failed", { err: String(e && e.code || e) }); }
  return ownerUid;
}
exports.careers = onRequest({ invoker: "public", cors: L.CAREERS_ORIGINS, maxInstances: 3, timeoutSeconds: 60, memory: "512MiB" }, async function (req, res) {
  const now = Date.now();
  res.set("Cache-Control", "no-store");
  if (req.method !== "POST") { res.status(405).json({ error: "method" }); return; }
  if (!L.careersOriginOk(req.get("origin"))) { res.status(403).json({ error: "origin" }); return; }
  if (now - careersWindow > 600000) { careersWindow = now; careersCount = 0; careersPer.clear(); }
  if (++careersCount > 3000) { res.status(429).json({ error: "busy" }); return; }
  const ip = String(req.ip || req.get("x-forwarded-for") || "").split(",")[0].trim().slice(0, 64);
  const raw = req.rawBody ? req.rawBody.toString("utf8") : (typeof req.body === "string" ? req.body : JSON.stringify(req.body || {}));
  if (raw.length > 7400000) { res.status(413).json({ error: "big" }); return; }
  let body;
  try { body = JSON.parse(raw) || {}; } catch (e) { res.status(400).json({ error: "bad" }); return; }
  try {
    if (body.t === "visit") {
      const code = L.parseVisit(body);
      const n = (careersPer.get("v" + ip) || 0) + 1; careersPer.set("v" + ip, n);
      if (code && n <= 60) {
        const inf = await db.doc("hiring/inf/items/" + code).get();
        if (inf.exists) await db.doc("hiring/stats/items/" + code).set({ v: admin.firestore.FieldValue.increment(1), at: now }, { merge: true });
      }
      res.status(204).end(); return;
    }
    // Interview links: {t:"iv", k} → the times the applicant can pick; {t:"iv", k, at} → books one. A wrong, expired or
    // closed link answers 404 either way, so a link says nothing about whether an application exists.
    if (body.t === "iv") {
      const n = (careersPer.get("i" + ip) || 0) + 1; careersPer.set("i" + ip, n);
      if (n > 80) { res.status(429).json({ error: "busy" }); return; }
      const k = L.ivKey(body.k), gone = function () { res.status(404).json({ error: "gone" }); };
      if (!k) return gone();
      const ref = db.doc("hiring/apps/items/" + k.id), snap = await ref.get();
      if (!snap.exists) return gone();
      const app = snap.data(), iv = app.iv;
      if (!L.ivLive(iv, app, now) || !L.ivMatch(iv, k.secret)) return gone();
      const uid = await owner();
      const taken = await db.collection("hiring/apps/items").where("ivAt", ">", now - 3600000).limit(300).get();
      let busy = taken.docs.filter(function (d) { return d.id !== k.id; }).map(function (d) { return Number(d.get("ivAt")); });
      try { if (uid) { const led = await db.doc("leadChunks/_book").get(); busy = busy.concat(L.bookLedgerBusy((led.exists && led.get("b")) || {}, uid, now, null)); } } catch (e) {}
      const slots = L.ivSlots(iv, now, busy);
      if (body.at === undefined) { res.status(200).json(L.ivView(app, iv, slots, now)); return; }
      if ((Number(iv.n) || 0) >= L.IV_PICKS) { res.status(429).json({ error: "limit", view: L.ivView(app, iv, slots, now) }); return; }
      const at = Number(body.at);
      if (slots.indexOf(at) < 0) { res.status(409).json({ error: "taken", view: L.ivView(app, iv, slots, now) }); return; }
      let moved = false;
      const out = await db.runTransaction(async function (tx) {
        const s = await tx.get(ref), same = await tx.get(db.collection("hiring/apps/items").where("ivAt", "==", at).limit(5));
        if (!s.exists) return "gone";
        const cur = s.data();
        if (!L.ivLive(cur.iv, cur, now) || cur.iv.s !== iv.s) return "gone";
        if ((Number(cur.iv.n) || 0) >= L.IV_PICKS) return "limit";
        if (same.docs.some(function (d) { return d.id !== k.id; })) return "taken";      // another applicant took it a moment ago
        moved = typeof cur.ivAt === "number" && cur.ivAt > now;
        tx.update(ref, L.ivApply(cur, at, now));
        return "ok";
      });
      if (out === "gone") return gone();
      if (out === "limit") { res.status(429).json({ error: "limit", view: L.ivView(app, iv, slots, now) }); return; }
      if (out === "taken") { res.status(409).json({ error: "taken", view: L.ivView(app, iv, slots.filter(function (t) { return t !== at; }), now) }); return; }
      res.status(200).json(Object.assign(L.ivView(Object.assign({}, app, { ivAt: at }), Object.assign({}, iv, { n: (Number(iv.n) || 0) + 1 }), slots, now), { ok: true }));
      try {
        if (uid && app.email !== L.CHECK_EMAIL) { const r = await sendTo(uid, [L.ivMessage(k.id, app, at, iv.tz, moved)], 86400); logger.info("interview booked", { moved: moved, sent: r.sent }); }
      } catch (e) { logger.warn("interview alert failed", { err: String(e).slice(0, 200) }); }
      return;
    }
    if (body.t !== "apply") { res.status(400).json({ error: "bad" }); return; }
    const n = (careersPer.get("a" + ip) || 0) + 1; careersPer.set("a" + ip, n);
    if (n > 6) { res.status(429).json({ error: "busy" }); return; }
    const a = L.parseApplication(body.d);
    if (!a) { res.status(400).json({ error: "missing" }); return; }
    if (a.spam) { res.status(200).json({ ok: true }); return; }
    const dup = await db.collection("hiring/apps/items").where("email", "==", a.email).limit(10).get();
    if (dup.docs.some(function (d) { return now - (Number(d.get("createdAt")) || 0) < 86400000; })) { res.status(200).json({ ok: true }); return; }
    const rf = L.parseResume(body.f);
    if (rf && rf.bad) { res.status(415).json({ error: rf.bad === "size" ? "file-size" : "file-type" }); return; }
    const ref = db.collection("hiring/apps/items").doc();
    let file = null;
    if (rf) {
      // hiring/resumes/{application}/{name}: only the owner's login can open it (storage rules). Saved as an attachment
      // with a download token, so Command Center opens it the same way it opens lead files.
      const path = "hiring/resumes/" + ref.id + "/" + rf.name;
      try {
        await admin.storage().bucket().file(path).save(rf.buf, { resumable: false, contentType: rf.type,
          metadata: { contentDisposition: "attachment; filename=\"" + rf.name.replace(/"/g, "") + "\"", cacheControl: "private, max-age=0",
            metadata: { firebaseStorageDownloadTokens: require("crypto").randomUUID(), app: ref.id } } });
        file = { path: path, name: rf.name, size: rf.buf.length, type: rf.type };
      } catch (e) { logger.error("resume save failed", { err: String(e).slice(0, 200) }); }
    }
    await ref.set(Object.assign({}, a, { status: "New", createdAt: now, statusHistory: [] }, file ? { resumeFile: file } : {}));
    res.status(200).json({ ok: true });
    try {
      const inf = a.refCode ? await db.doc("hiring/inf/items/" + a.refCode).get() : null;
      const uid = a.email === L.CHECK_EMAIL ? "" : await owner();
      if (uid) { const r = await sendTo(uid, [L.hiringMessage(ref.id, a, inf && inf.exists ? inf.data() : null)], 86400); logger.info("hiring alert", { sent: r.sent }); }
    } catch (e) { logger.warn("hiring alert failed", { err: String(e).slice(0, 200) }); }
  } catch (e) {
    logger.error("careers failed", { err: String(e).slice(0, 200) });
    if (!res.headersSent) res.status(500).json({ error: "later" });
  }
});

// ---------- Agent City: the intelligence desk ----------
// The Market Analyst, AI Sector Scout, Finance Desk and Daily Brief read what this writes: agents/intel/items/latest (and a
// copy per New York day in agents/intel/days/{date}), owner-only by the database rules. Free public sources, every fact
// with its link; a source that doesn't answer is named in errs and the rest still go out.
async function intelGet(url, kind, ms) {
  const r = await fetch(url, { headers: { "User-Agent": L.INTEL_UA, "Accept": kind === "json" ? "application/json" : "application/xml,text/xml,*/*" }, signal: AbortSignal.timeout(ms || 9000) });
  if (!r.ok) throw new Error("HTTP " + r.status);
  const t = await r.text();
  if (t.length > 3000000) throw new Error("too big");
  return kind === "json" ? JSON.parse(t) : t;
}
async function intelRun(why) {
  const now = Date.now(), errs = [];
  const take = function (name, p) { return p.catch(function (e) { errs.push(name); logger.warn("intel source failed", { src: name, err: String(e && e.message || e).slice(0, 120) }); return null; }); };
  const quotes = function (list) { return Promise.all(list.map(function (q) { return take(q[1], intelGet(L.yahooUrl(q[0]), "json").then(function (j) { return L.parseYahoo(j, q[0], q[1]); })); })); };
  // Google News answers 503 to a burst of searches from one server: ask one at a time, a moment apart, and once more on a refusal
  const pause = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  const newsAll = async function () {
    const out = [];
    for (const k of Object.keys(L.INTEL_NEWS)) {
      const url = L.newsUrl(L.INTEL_NEWS[k]);
      out.push(await take("News: " + k, intelGet(url, "xml", 6000).catch(async function () { await pause(1500); return intelGet(url, "xml", 6000); })));
      await pause(400);
    }
    return out;
  };
  const [markets, yields, effrJ, s1, f1, news] = await Promise.all([
    quotes(L.INTEL_INDEXES), quotes(L.INTEL_YIELDS),
    take("NY Fed", intelGet(L.EFFR_URL, "json")),
    take("SEC S-1", intelGet(L.secUrl("S-1"), "xml")), take("SEC F-1", intelGet(L.secUrl("F-1"), "xml")),
    newsAll()
  ]);
  const filingsAll = L.parseSec(s1 || "").concat(L.parseSec(f1 || ""));
  const d = { at: now, date: L.nyDate(now), why: why || "schedule",
    markets: markets.filter(Boolean), yields: yields.filter(Boolean), effr: effrJ ? L.parseEffr(effrJ) : null,
    filings: L.secNew(filingsAll, now, 7).slice(0, 30), amended: L.secAmended(filingsAll, now, 7), news: {} };
  Object.keys(L.INTEL_NEWS).forEach(function (k, i) { d.news[k] = news[i] ? L.parseNews(news[i], 8) : []; });
  // Pre-IPO Row: the news on each company you're placing (agents/cfg/items/plan → placing), one search at a time
  try {
    const planD = await db.doc("agents/cfg/items/plan").get();
    const cos = L.placingList(planD && planD.exists ? planD.data() : {});
    d.placing = [];
    for (const co of cos) {
      const x = await take("News: " + co, intelGet(L.newsUrl("\"" + co + "\""), "xml", 6000));
      d.placing.push({ name: co, news: x ? L.parseNews(x, 6) : [] });
      await pause(400);
    }
  } catch (e) { logger.warn("placing news failed", { err: String(e).slice(0, 120) }); }
  d.brief = L.intelBrief(d, now);
  d.errs = errs;
  await db.doc("agents/intel/items/latest").set(d);
  await db.doc("agents/intel/days/" + d.date).set(d);
  await db.collection("agents/log/items").add({ agent: "brief", t: d.brief.length ? "Brief ready: " + d.brief.length + " talking points" : "No brief: the sources didn't answer", d: errs.length ? "Didn't answer: " + errs.join(", ") : "Every source answered", at: now }).catch(function () {});
  logger.info("intel", { why: why || "schedule", points: d.brief.length, errs: errs.length });
  return d;
}
// Competitor Watch: agents/intel/items/rivals. A rival whose prices changed since yesterday is logged (and pushed) once.
async function rivalsRun() {
  const now = Date.now(), prevD = await db.doc("agents/intel/items/rivals").get().catch(function () { return null; });
  const prev = {}; ((prevD && prevD.exists && prevD.data().list) || []).forEach(function (r) { prev[r.name] = r; });
  const list = [];
  for (const rv of L.RIVALS) {
    const p = prev[rv[0]] || {}, r = { name: rv[0], u: rv[1], at: now, prices: p.prices || [], hash: p.hash || "", seenAt: p.seenAt || 0, changedAt: p.changedAt || 0 };
    try {
      const prices = L.rivalPrices(L.pageText(await intelGet(rv[1], "text", 9000)));
      if (!prices.length) throw new Error("no prices on the page");
      const h = L.sha256hex(prices.slice().sort().join("|"));
      if (r.hash && r.hash !== h) {
        r.changedAt = now; r.before = r.prices;
        await db.collection("agents/log/items").add({ agent: "in_v", n: 1, at: now, t: rv[0] + " changed its prices", d: "Was " + (r.prices.join(", ") || "unknown") + "; now " + prices.join(", ") + ". " + rv[1] });
      }
      r.prices = prices; r.hash = h; r.seenAt = now; delete r.err;
    } catch (e) { r.err = String(e && e.message || e).slice(0, 80); }
    list.push(r);
  }
  let news = [];
  try { news = L.parseNews(await intelGet(L.newsUrl(L.RIVAL_NEWS), "xml", 6000), 8); } catch (e) { /* none today */ }
  const d = { at: now, list: list, news: news };
  await db.doc("agents/intel/items/rivals").set(d);
  return d;
}
// The golden hour: every 15 minutes in calling hours, any golden window the owner's call plan (agents/plan/items/today)
// says is starting now goes to each rep as a "dial now" notification, once.
exports.goldenAlerts = onSchedule({ schedule: "*/15 8-20 * * *", timeZone: "America/New_York", retryCount: 0, timeoutSeconds: 60 }, async function () {
  const ref = db.doc("agents/plan/items/today"), snap = await ref.get().catch(function () { return null; });
  if (!snap || !snap.exists) return;
  const plan = snap.data() || {}, now = Date.now(), due = L.goldenDue(plan, now);
  if (!due.length) return;
  const sent = Object.assign({}, plan.sent || {});
  for (const w of due) {
    sent[w.id] = now;
    const uids = (plan.uids || []).slice(0, 60);
    await Promise.all(uids.map(function (u) { return sendTo(u, [L.goldenMessage(w, plan.base, plan.calls)], 3600).catch(function () { return null; }); }));
  }
  await ref.set({ sent: sent }, { merge: true });
});
exports._rivalsRun = rivalsRun;   // for tests
exports.intelMorning = onSchedule({ schedule: "15 6 * * *", timeZone: "America/New_York", retryCount: 1, timeoutSeconds: 240 }, async function () {
  const d = await intelRun("morning");
  try { await rivalsRun(); } catch (e) { logger.warn("rivals failed", { err: String(e).slice(0, 200) }); }
  // the first talking point on the owner's lock screen, the rest one tap away
  try { const uid = await owner(); if (uid && d.brief.length) await sendTo(uid, [L.briefMessage(d)], 4 * 3600); } catch (e) { logger.warn("brief alert failed", { err: String(e).slice(0, 200) }); }
});
exports.intelClose = onSchedule({ schedule: "35 16 * * 1-5", timeZone: "America/New_York", retryCount: 1, timeoutSeconds: 120 }, async function () { await intelRun("close"); });
// "Refresh" in Command → Agents: the owner's own login only (Authorization: Bearer <ID token>), at most every 2 minutes.
exports.intelNow = onRequest({ invoker: "public", cors: L.HIT_ORIGINS, maxInstances: 1, timeoutSeconds: 120 }, async function (req, res) {
  res.set("Cache-Control", "no-store");
  if (req.method !== "POST") { res.status(405).json({ error: "method" }); return; }
  const m = /^Bearer (.{20,4096})$/.exec(String(req.get("Authorization") || ""));
  if (!m) { res.status(401).json({ error: "sign-in" }); return; }
  let caller; try { caller = await admin.auth().verifyIdToken(m[1]); } catch (e) { res.status(401).json({ error: "sign-in" }); return; }
  if (caller.email !== L.OWNER_EMAIL) { res.status(403).json({ error: "owner" }); return; }
  try {
    const cur = await db.doc("agents/intel/items/latest").get();
    if (cur.exists && Date.now() - (Number(cur.get("at")) || 0) < 120000) { res.status(200).json({ ok: true, cached: true }); return; }
    const d = await intelRun("refresh");
    try { await quotesRun("refresh"); } catch (e) { logger.warn("quotes refresh failed", { err: String(e).slice(0, 200) }); }
    res.status(200).json({ ok: true, points: d.brief.length, errs: d.errs });
  } catch (e) {
    logger.error("intelNow failed", { err: String(e).slice(0, 200) });
    res.status(500).json({ error: "later" });
  }
});

// ---------- Wall Street: the market's numbers through the day ----------
// agents/intel/items/quotes: the indexes, Treasury yields and an AI & tech watchlist, each with 3 months of daily closes.
// Every 5 minutes while the market is open (and once just after the close), hourly otherwise. Yahoo first; a symbol Yahoo
// doesn't answer for is asked of Stooq; one nobody answers for is named in miss, never guessed.
async function quotesRun(why) {
  const now = Date.now(), miss = []; let fb = 0;
  const one = async function (q) {
    try { const j = await intelGet(L.yahooHistUrl(q[0]), "json", 8000); const r = L.parseYahooHist(j, q[0], q[1]); if (r) { r.src = "Yahoo Finance"; return r; } } catch (e) { /* try the backup */ }
    const su = L.stooqUrl(q[0]);
    if (su) { try { const r = L.parseStooq(await intelGet(su, "text", 6000), q[0], q[1]); if (r) { fb++; return r; } } catch (e) { /* named below */ } }
    miss.push(q[1]); return null;
  };
  const all = function (list) { return Promise.all(list.map(one)); };
  const [idx, yields, watch] = await Promise.all([all(L.INTEL_INDEXES), all(L.INTEL_YIELDS), all(L.INTEL_WATCH)]);
  const d = { at: now, why: why || "schedule", open: L.marketOpen(now), idx: idx.filter(Boolean), yields: yields.filter(Boolean), watch: watch.filter(Boolean), miss: miss, fb: fb };
  d.n = d.idx.length + d.yields.length + d.watch.length;
  d.read = L.marketRead(d);
  await db.doc("agents/intel/items/quotes").set(d);
  logger.info("quotes", { why: why || "schedule", n: d.n, miss: miss.length, fb: fb });
  return d;
}
// 9:00–4:55 PM New York on weekdays; it only fetches while the session is open or just closed (the closing prices)
exports.quotesMarket = onSchedule({ schedule: "*/5 9-16 * * 1-5", timeZone: "America/New_York", retryCount: 0, timeoutSeconds: 60 }, async function () {
  const now = Date.now(); if (!L.marketOpen(now) && !L.marketOpen(now - 6 * 60000)) return;
  await quotesRun("market");
});
exports.quotesHourly = onSchedule({ schedule: "3 * * * *", timeZone: "America/New_York", retryCount: 0, timeoutSeconds: 60 }, async function () {
  if (L.marketOpen(Date.now())) return;   // the 5-minute job has it
  await quotesRun("hourly");
});

// ---------- Ops Center: the hourly self-audit ----------
// agents/audit/items/latest: what's healthy, slipping or broken (the brief, the quotes, the sources, the GitHub workflows on
// main, approvals stuck in your queue, agent errors), each with what to do. A change in the overall state is logged once.
async function auditRun(why) {
  const now = Date.now(), get = async function (p) { try { const x = await db.doc(p).get(); return x.exists ? x.data() : null; } catch (e) { return null; } };
  const [intel, quotes, strategy, prev] = await Promise.all([get("agents/intel/items/latest"), get("agents/intel/items/quotes"), get("agents/strategy/items/latest"), get("agents/audit/items/latest")]);
  const s = { intel: intel, quotes: quotes, strategy: strategy, queue: [], logs: [] };
  try { const q = await db.collection("agents/queue/items").where("status", "==", "pending").limit(200).get(); s.queue = q.docs.map(function (x) { return x.data() || {}; }); } catch (e) { /* counted as none */ }
  try { const l = await db.collection("agents/log/items").where("at", ">", now - 864e5).limit(300).get(); s.logs = l.docs.map(function (x) { return x.data() || {}; }); } catch (e) { /* none */ }
  try {
    const r = await fetch(L.ghRunsUrl(), { headers: { "User-Agent": L.INTEL_UA, "Accept": "application/vnd.github+json" }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(r.status === 403 || r.status === 429 ? "GitHub's rate limit; next hour" : "GitHub answered " + r.status);
    const j = await r.json(); s.runs = (j.workflow_runs || []).map(function (x) { return { name: x.name, status: x.status, conclusion: x.conclusion, created_at: x.created_at, html_url: x.html_url }; });
  } catch (e) { s.runsErr = String(e && e.message || e).slice(0, 120); }
  const a = L.auditChecks(s, now); a.why = why || "schedule";
  await db.doc("agents/audit/items/latest").set(a);
  if (!prev || prev.st !== a.st) {
    const bad = a.checks.filter(function (c) { return c.st === "bad" || c.st === "warn"; });
    await db.collection("agents/log/items").add({ agent: "audit", at: now, t: a.st === "ok" ? "Audit: everything checks out" : "Audit: " + (a.bad ? a.bad + " broken" : "") + (a.bad && a.warn ? ", " : "") + (a.warn ? a.warn + " slipping" : ""), d: bad.map(function (c) { return c.t; }).join(" · ").slice(0, 400) });
  }
  return a;
}
exports.auditHourly = onSchedule({ schedule: "11 * * * *", timeZone: "America/New_York", retryCount: 0, timeoutSeconds: 60 }, async function () { await auditRun("hourly"); });

// ---------- Agent City: VPEX Lead Gen finds new prospects every weekday morning, on its own ----------
// Asks OpenStreetMap's public business listings for sales floors (see L.LG_SEGS) in your states, skips any it has seen,
// looks on each new company's own website for a business email, and adds them to agents/prospects/items as "new".
// The Email & Text agent then drafts openers for your OK. Settings: plan.lg in agents/cfg/items/plan.
async function lgFetchText(url, ms, max) {
  const r = await fetch(url, { headers: { "User-Agent": L.INTEL_UA, "Accept": "text/html,*/*" }, redirect: "follow", signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error("HTTP " + r.status);
  const t = await r.text(); return t.slice(0, max || 400000);
}
async function lgRun(why) {
  const now = Date.now(), planD = await db.doc("agents/cfg/items/plan").get().catch(function () { return null; });
  const cfg = L.lgCfg(planD && planD.exists ? planD.data() : {});
  if (!cfg.on) return { added: 0, off: true };
  const prosQ = await db.collection("agents/prospects/items").select("osm", "phone", "web").get();
  const known = L.lgKnown(prosQ.docs.map(function (d) { return d.data() || {}; }));
  const dayN = Math.floor(now / 864e5), combos = L.lgCombos(cfg, dayN, 3), errs = [], picked = [], where = [];
  for (const c of combos) {
    if (picked.length >= cfg.perDay) break;
    try {
      let j = null, why = "";
      for (const url of L.OVERPASS_URLS) {   // a busy server answers 502/504 or an error page: ask the next copy
        try {
          const r = await fetch(url, { method: "POST", headers: { "User-Agent": L.INTEL_UA, "Content-Type": "application/x-www-form-urlencoded" }, body: "data=" + encodeURIComponent(L.overpassQuery(c[0], c[1])), signal: AbortSignal.timeout(65000) });
          if (!r.ok) { why = "HTTP " + r.status; continue; }
          const t = await r.text(); j = JSON.parse(t); if (!Array.isArray(j.elements)) { j = null; why = "no list"; continue; }
          break;
        } catch (e) { why = String(e && e.name || e).slice(0, 40); }
      }
      if (!j) throw new Error(why || "no answer");
      const found = L.lgFresh(L.parseOverpass(j, c[0], c[1]), known);
      const take = found.slice(0, cfg.perDay - picked.length);
      take.forEach(function (p) { known.osm[p.osm] = 1; const d = L.lgDigits(p.phone); if (d) known.ph[d] = 1; const dm = L.lgDomain(p.web); if (dm) known.dom[dm] = 1; });
      if (take.length) { picked.push.apply(picked, take); where.push(take.length + " " + (take.length === 1 ? L.LG_SEGS[c[0]].label.toLowerCase() : L.LG_SEGS[c[0]].pl) + " in " + c[1]); }
    } catch (e) { errs.push(c.join(" ")); logger.warn("leadgen source failed", { combo: c.join(" "), err: String(e && e.message || e).slice(0, 120) }); }
    await new Promise(function (r) { setTimeout(r, 1500); });   // one question at a time: the listings are a shared free service
  }
  // a business email from each company's own site, a few at a time
  const sites = picked.filter(function (p) { return !p.email && p.web && !/facebook|instagram|linkedin|yelp|google\./i.test(p.web); });
  for (let i = 0; i < sites.length; i += 5) {
    await Promise.all(sites.slice(i, i + 5).map(async function (p) {
      try { p.email = L.emailFromHtml(await lgFetchText(p.web, 6000), p.web); } catch (e) {}
      if (!p.email) try { p.email = L.emailFromHtml(await lgFetchText(p.web.replace(/\/+$/, "") + "/contact", 5000), p.web); } catch (e) {}
    }));
  }
  const batch = db.batch();
  picked.forEach(function (p, i) { batch.set(db.collection("agents/prospects/items").doc(), L.lgRecord(p, now, i)); });
  if (picked.length) await batch.commit();
  const withEmail = picked.filter(function (p) { return p.email; }).length;
  await db.collection("agents/log/items").add({ agent: "lg_v", w: 1, at: now, n: picked.length ? 1 : 0,
    t: picked.length ? "Found " + picked.length + " new prospect" + (picked.length === 1 ? "" : "s") : "No new prospects today",
    d: (where.length ? where.join(", ") + ". " : "") + (picked.length ? withEmail + " with a business email, " + (picked.length - withEmail) + " phone only. " : "") + (errs.length ? "Listings didn't answer for: " + errs.join(", ") + "." : "") }).catch(function () {});
  logger.info("leadgen", { why: why || "schedule", added: picked.length, email: withEmail, errs: errs.length });
  return { added: picked.length, email: withEmail, errs: errs };
}
exports.leadGenDaily = onSchedule({ schedule: "20 7 * * 1-5", timeZone: "America/New_York", retryCount: 0, timeoutSeconds: 540, memory: "512MiB" }, async function () { await lgRun("morning"); });
// "Find prospects now" in Command → VPEX Lead Gen: the owner's own login only, at most every 10 minutes
exports.leadGenNow = onRequest({ invoker: "public", cors: L.HIT_ORIGINS, maxInstances: 1, timeoutSeconds: 540, memory: "512MiB" }, async function (req, res) {
  res.set("Cache-Control", "no-store");
  if (req.method !== "POST") { res.status(405).json({ error: "method" }); return; }
  const m = /^Bearer (.{20,4096})$/.exec(String(req.get("Authorization") || ""));
  if (!m) { res.status(401).json({ error: "sign-in" }); return; }
  let caller; try { caller = await admin.auth().verifyIdToken(m[1]); } catch (e) { res.status(401).json({ error: "sign-in" }); return; }
  if (caller.email !== L.OWNER_EMAIL) { res.status(403).json({ error: "owner" }); return; }
  try {
    const last = await db.doc("agents/state/items/leadgen").get();
    if (last.exists && Date.now() - (Number(last.get("at")) || 0) < 600000) { res.status(200).json({ ok: true, wait: true }); return; }
    await db.doc("agents/state/items/leadgen").set({ at: Date.now() });
    const r = await lgRun("button");
    res.status(200).json({ ok: true, added: r.added, email: r.email || 0, errs: r.errs || [] });
  } catch (e) {
    logger.error("leadGenNow failed", { err: String(e).slice(0, 200) });
    res.status(500).json({ error: "later" });
  }
});

// Agents' news reaches every phone and computer the owner turned notifications on for: a prospect replied, a demo is
// booked, new prospects were found (agents/log items marked n: 1, written by VPEX's server and the agents inbox).
// At most 6 an hour, so a big batch can't flood anyone.
let agentPushWin = 0, agentPushN = 0;
exports.agentLogAlert = onDocumentCreated({ document: "agents/log/items/{id}", retry: false }, async function (event) {
  const x = event.data && event.data.data(); if (!x || x.n !== 1) return;
  const now = Date.now(); if (now - agentPushWin > 3600000) { agentPushWin = now; agentPushN = 0; }
  if (++agentPushN > 6) return;
  try { const uid = await owner(); if (uid) await sendTo(uid, [L.agentMessage(x, event.params.id)], 6 * 3600); } catch (e) { logger.warn("agent alert failed", { err: String(e).slice(0, 200) }); }
});
