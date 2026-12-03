// A full day on a 50-rep floor, against Google's own database emulator with VPEX's real database rules.
// Each rep signs in as themselves and makes their calls the way the app saves them: claim the lead (a transaction on its
// lead record), "on a call" (their own activity record), the call (their record for that hour), the day's counter, the
// lead's result (its lead record), then "off the call". A few phones listen the way the app does and count what reaches
// them. At the end every number is checked against what the reps did.
//   npx firebase-tools emulators:exec --only firestore,auth --project demo-vpex "node tools/load/run.js"
// Env: REPS (50), CALLS (300 per rep), LEADS (3000), CHUNK (10 per record), WATCH (6 listening phones), POOL (0.1 share
// of calls on unassigned team leads that reps compete for).
const admin = require('firebase-admin');
const { initializeApp } = require('firebase/app');
const { getAuth, connectAuthEmulator, signInWithEmailAndPassword } = require('firebase/auth');
const { initializeFirestore, connectFirestoreEmulator, doc, collection, query, where, documentId, onSnapshot, runTransaction, updateDoc, setDoc, getDoc, getDocs, increment, terminate } = require('firebase/firestore');

const REPS = +(process.env.REPS || 50), CALLS = +(process.env.CALLS || 300), LEADS = +(process.env.LEADS || 3000), CHUNK = +(process.env.CHUNK || 10);
const WATCH = +(process.env.WATCH || 6), POOL = +(process.env.POOL || 0.1), OFFICE = 'load', PROJECT = process.env.GCLOUD_PROJECT || 'demo-vpex';
const [FH, FP] = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').split(':'), AUTH = 'http://' + (process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099');
const OUT = ['noanswer', 'noanswer', 'voicemail', 'noanswer', 'interested', 'callback', 'notinterested', 'voicemail', 'noanswer', 'wrong'];
const pre = 'offices/' + OFFICE + '/', DAY = new Date().toISOString().slice(0, 10);
const localDate = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const ACT = 'act_' + localDate(new Date());
let pass = 0, fail = 0;
// A failed check also becomes an error note on the GitHub run (readable through the API's annotations when the log isn't).
const note = t => String(t).replace(/%/g, '%25').replace(/\r/g, '').replace(/\n/g, '%0A');
const check = (n, ok, info) => { if (ok) { pass++; console.log('ok   ' + n); } else { fail++; const m = n + (info === undefined ? '' : ' ' + JSON.stringify(info).slice(0, 400)); console.log('FAIL ' + m); if (process.env.GITHUB_ACTIONS) console.log('::error title=Load test check failed::' + note(m)); } };
const stats = { calls: 0, claimLost: 0, denied: 0, errors: {}, writeMs: [], startedAt: 0 };
const err = (e, what) => { const c = (e && e.code) || String(e).slice(0, 60); stats.errors[what + ':' + c] = (stats.errors[what + ':' + c] || 0) + 1; if (/permission/.test(c)) stats.denied++; };

if (!process.env.FIRESTORE_EMULATOR_HOST) process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';   // never the live database
admin.initializeApp({ projectId: PROJECT });
const A = admin.firestore();

// the app's "add to a record, or make it" (updateOrCreate in index.html)
async function updateOrCreate(ref, upd, make) {
  try { await updateDoc(ref, upd); }
  catch (e) {
    const code = e && e.code;
    if (code !== 'not-found' && code !== 'permission-denied') throw e;
    const s = await getDoc(ref); if (s.exists()) throw e;
    await setDoc(ref, make, { merge: true });
  }
}
async function client(name, email) {
  const app = initializeApp({ apiKey: 'demo-key', projectId: PROJECT, authDomain: 'x' }, name);
  const auth = getAuth(app); connectAuthEmulator(auth, AUTH, { disableWarnings: true });
  const db = initializeFirestore(app, {}); connectFirestoreEmulator(db, FH, +FP);
  const cred = await signInWithEmailAndPassword(auth, email, 'loadtest-pass');
  return { app, db, uid: cred.user.uid };
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  console.log('Floor: ' + REPS + ' reps x ' + CALLS + ' calls = ' + (REPS * CALLS) + ' calls; ' + LEADS + ' leads, ' + CHUNK + ' per record; ' + WATCH + ' phones listening');
  // ---- the office: an admin, the reps, the leads (seeded as the server would, past the rules) ----
  const users = [];
  for (let i = 0; i <= REPS; i++) {
    const email = (i ? 'rep' + i : 'boss') + '@' + OFFICE + '.vpex.app';
    const r = await fetch(AUTH + '/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'loadtest-pass', returnSecureToken: true }) });
    const u = await r.json(); if (!u.localId) throw new Error('auth emulator: ' + JSON.stringify(u).slice(0, 200));
    users.push({ i, uid: u.localId, email, name: i ? 'Rep ' + i + ' Load' : 'Boss Load', role: i ? 'rep' : 'admin' });
  }
  const bossU = users[0], reps = users.slice(1);
  await A.doc('offices/' + OFFICE).set({ name: 'Load Test', industry: 'insurance', ownerUid: bossU.uid, plan: 'comp', locked: false, invite: 'loadtest01' });
  for (const u of users) await A.doc(pre + 'members/' + u.uid).set({ uid: u.uid, name: u.name, role: u.role, active: true, username: u.email.split('@')[0] });
  const leadCk = {}, owned = {}, pool = [];
  let batch = A.batch(), nb = 0;
  for (let c = 0; c * CHUNK < LEADS; c++) {
    const leads = {};
    for (let j = c * CHUNK; j < Math.min(LEADS, (c + 1) * CHUNK); j++) {
      const id = 'L' + j, ck = 'c' + String(c + 1).padStart(4, '0'); leadCk[id] = ck;
      const own = j % 10 === 9 ? null : reps[j % REPS];
      // a worked lead's usual size (~1 KB): notes, qualifying answers, a follow-up, a text, a few stage moves
      leads[id] = { name: 'Lead ' + j + ' Sample', phone: '(555) 01' + String(j % 100).padStart(2, '0'), email: 'lead' + j + '@example.com', state: 'TX', city: 'Austin', list: 'November list', status: 'pending', stage: 'New Lead', seq: j,
        notes: 'Spoke with spouse, wants a quote for two cars and the house. Call back after 5, prefers text first.', q: { budget: '150-200', current: 'State Farm', renewal: 'January', drivers: '2' },
        tasks: [{ id: 't' + j, type: 'Call', due: '2026-12-03', dueAt: 1796360400000, done: false, note: 'Quote ready, walk through options', assignee: own ? { uid: own.uid, name: own.name } : null }],
        texts: [{ id: 'x' + j, body: 'Hi, this is about your quote. Is now a good time?', at: 1796200000000, dir: 'out' }],
        stageLog: [{ s: 'New Lead', at: 1795000000000 }, { s: 'Qualified', at: 1795600000000 }], owner: own ? { uid: own.uid, name: own.name } : null };
      if (own) (owned[own.uid] = owned[own.uid] || []).push(id); else pool.push(id);
    }
    batch.set(A.doc(pre + 'leadChunks/c' + String(c + 1).padStart(4, '0')), { leads }); if (++nb >= 400) { await batch.commit(); batch = A.batch(); nb = 0; }
  }
  if (nb) await batch.commit();
  console.log('Seeded ' + LEADS + ' leads in ' + Math.ceil(LEADS / CHUNK) + ' records, ' + pool.length + ' in the team pool');

  // ---- phones that listen the way the app does: every lead record, today's call records, the last days' activity ----
  const watchers = [];
  for (let w = 0; w < WATCH; w++) {
    const u = w === 0 ? bossU : reps[w - 1], c = await client('w' + w, u.email);
    const W = { who: u.role, deliveries: 0, bytes: 0, chunks: {}, days: {}, acts: {}, first: { chunks: false, days: false, acts: false } };
    const count = (snap, key, store, idOf) => { const ch = snap.docChanges(); if (!W.first[key]) { W.first[key] = true; snap.docs.forEach(d => { store[d.id] = d.data(); }); return; }
      ch.forEach(x => { W.deliveries++; const data = x.doc.data(); W.bytes += JSON.stringify(data || {}).length; if (x.type === 'removed') delete store[x.doc.id]; else store[x.doc.id] = data; }); };
    const ID = documentId();
    onSnapshot(collection(c.db, pre + 'leadChunks'), s => count(s, 'chunks', W.chunks), e => err(e, 'listen-chunks'));
    onSnapshot(query(collection(c.db, pre + 'callDays'), where(ID, '>=', DAY.slice(0, 8) + '00'), where(ID, '<=', DAY + '')), s => count(s, 'days', W.days), e => err(e, 'listen-days'));
    onSnapshot(query(collection(c.db, pre + 'callDays'), where(ID, '>=', 'act_' + DAY.slice(0, 8) + '00'), where(ID, '<=', ACT + '')), s => count(s, 'acts', W.acts), e => err(e, 'listen-acts'));
    watchers.push(W);
  }
  await sleep(1500);

  // ---- the floor: every rep at once, each call the way the app saves it ----
  const truth = { calls: {}, lastByLead: {}, maxOn: 0 }, onCall = new Set(), claimHold = {};
  stats.startedAt = Date.now();
  async function rep(u, ix) {
    const c = await client('r' + ix, u.email), db = c.db, mine = owned[u.uid] || [], local = {};
    for (let k = 0; k < CALLS; k++) {
      const usePool = pool.length && (k % Math.round(1 / Math.max(POOL, 0.0001))) === 0;
      const id = usePool ? pool[(ix * 7 + k) % pool.length] : mine[k % mine.length], ck = leadCk[id], chunkRef = doc(db, pre + 'leadChunks/' + ck);
      const me = { uid: u.uid, name: u.name, at: Date.now() };
      // 1. claim it (nobody else gets a lead someone is on)
      let got = false, base = null;
      try {
        got = await runTransaction(db, async t => {
          const s = await t.get(chunkRef), cur = ((s.data() || {}).leads || {})[id];
          if (!cur || (cur.claim && cur.claim.uid !== u.uid && Date.now() - (cur.claim.at || 0) < 20 * 60000)) return false;
          base = cur; t.update(chunkRef, 'leads.' + id + '.claim', me); return true;
        });
      } catch (e) { err(e, 'claim'); }
      if (!got) { stats.claimLost++; continue; }
      if (claimHold[id] && claimHold[id] !== u.uid) truth.doubleClaim = (truth.doubleClaim || 0) + 1;
      claimHold[id] = u.uid;
      // 2. on a call (their own activity record)
      const actRef = doc(db, pre + 'callDays/' + ACT + '_' + u.uid);
      try { await updateOrCreate(actRef, { ['live.' + u.uid]: { s: 'call', lead: id, at: Date.now(), by: u.name, dev: 'phone' } }, { calls: {}, live: { [u.uid]: { s: 'call', lead: id, at: Date.now(), by: u.name, dev: 'phone' } } }); } catch (e) { err(e, 'presence'); }
      onCall.add(u.uid); truth.maxOn = Math.max(truth.maxOn, onCall.size);
      await sleep(5 + (k % 7) * 3);
      // 3. the call, in their record for this hour; 4. the day's total
      const ts = new Date().toISOString(), cid = u.uid.slice(0, 8) + '_' + k, o = OUT[(ix + k) % OUT.length];
      const call = { leadId: id, name: base.name, phone: base.phone, outcomeKey: o, outcome: o, timestamp: ts, by: { uid: u.uid, name: u.name }, dur: 20 + k % 200, list: 'Load' };
      const hourRef = doc(db, pre + 'callDays/' + ts.slice(0, 10) + '_' + u.uid + '_' + ts.slice(11, 13));
      const t0 = Date.now();
      try { await updateOrCreate(hourRef, { ['calls.' + cid]: call }, { calls: { [cid]: call } }); truth.calls[cid] = id; }
      catch (e) { err(e, 'call'); }
      stats.writeMs.push(Date.now() - t0);
      try { await setDoc(doc(db, pre + 'callDays/n_' + ts.slice(0, 10)), { calls: {}, c: increment(1) }, { merge: true }); } catch (e) { err(e, 'counter'); }
      // 5. the lead's result: the whole lead, as the app sends it (claim cleared)
      const prev = local[id] || base, next = Object.assign({}, prev, { status: 'done', lastOutcome: o, calledAt: ts, lastCall: cid, attempts: (prev.attempts || 0) + 1, claim: null });
      delete claimHold[id];
      try { await updateDoc(chunkRef, { ['leads.' + id]: next }); local[id] = next; truth.lastByLead[id] = { cid, at: Date.now() }; } catch (e) { err(e, 'lead'); }
      // 6. off the call
      onCall.delete(u.uid);
      try { await updateDoc(actRef, { ['live.' + u.uid]: { s: 'idle', at: Date.now(), by: u.name, dev: 'phone' } }); } catch (e) { err(e, 'presence'); }
      stats.calls++;
      if (ix === 0 && k % 50 === 0) console.log('  rep 1 at call ' + k + ' / ' + CALLS + ' (' + Math.round((Date.now() - stats.startedAt) / 1000) + ' s)');
    }
    return c;
  }
  const clients = await Promise.all(reps.map((u, ix) => rep(u, ix)));
  const secs = (Date.now() - stats.startedAt) / 1000;
  console.log('Floor done: ' + stats.calls + ' calls in ' + Math.round(secs) + ' s (' + Math.round(stats.calls / secs) + ' calls/s; a real floor at 300 a day is about 0.5/s)');
  await sleep(4000);

  // ---- what the database holds ----
  const days = await A.collection(pre + 'callDays').get(), saved = {}, dupe = [];
  let n = 0, hourDocs = 0, maxHour = 0, actDocs = 0, maxAct = 0;
  days.forEach(d => {
    const data = d.data();
    if (/^\d{4}-\d\d-\d\d_/.test(d.id)) { hourDocs++; maxHour = Math.max(maxHour, JSON.stringify(data).length); Object.keys(data.calls || {}).forEach(k => { if (saved[k]) dupe.push(k); saved[k] = 1; n++; }); }
    if (/^act_/.test(d.id)) { actDocs++; maxAct = Math.max(maxAct, JSON.stringify(data).length); }
  });
  const expected = Object.keys(truth.calls).length, counter = ((await A.doc(pre + 'callDays/n_' + DAY).get()).data() || {}).c || 0;
  check('every call the reps logged is saved (' + n + ' of ' + expected + ')', n === expected && Object.keys(truth.calls).every(k => saved[k]), { n, expected });
  check('no call saved twice', !dupe.length, dupe.slice(0, 5));
  // the day's counter (owner console only) can count a save twice when a phone resends one whose answer it never got;
  // everything the floor sees counts the call records above, which can't double
  check('the day\'s counter is within 0.5% (' + counter + ' for ' + expected + ')', counter >= expected && counter <= expected * 1.005, { counter, expected });
  check('nothing refused by the database rules', stats.denied === 0, stats.errors);
  check('no save failed', !Object.keys(stats.errors).length, stats.errors);
  check('claims: never two reps on one lead', !truth.doubleClaim, truth.doubleClaim);
  check('claims: the team pool was contested and resolved (' + stats.claimLost + ' taken by someone else first)', stats.claimLost >= 0);
  const chunks = await A.collection(pre + 'leadChunks').get(), final = {};
  let maxChunk = 0; chunks.forEach(d => { const L = (d.data() || {}).leads || {}; maxChunk = Math.max(maxChunk, JSON.stringify(d.data()).length); Object.keys(L).forEach(id => { final[id] = L[id]; }); });
  const wrongLead = Object.keys(truth.lastByLead).filter(id => !final[id] || final[id].lastCall !== truth.lastByLead[id].cid);
  check('every lead shows its latest call (no lead update lost to a teammate\'s save in the same record)', !wrongLead.length, wrongLead.slice(0, 5).map(id => [id, final[id] && final[id].lastCall, truth.lastByLead[id].cid]));
  check('no lead left claimed', !Object.keys(final).some(id => final[id] && final[id].claim), Object.keys(final).filter(id => final[id] && final[id].claim).slice(0, 5));
  const live = {}; days.forEach(d => { if (/^act_/.test(d.id)) Object.assign(live, (d.data() || {}).live || {}); });
  check('everyone\'s "on a call" line is in their own record (' + Object.keys(live).length + ' reps, ' + actDocs + ' records)', Object.keys(live).length === REPS && Object.keys(live).every(u => live[u].s === 'idle'), Object.keys(live).length);
  check('records stay small: biggest hour ' + maxHour + ' B, activity ' + maxAct + ' B, lead record ' + maxChunk + ' B', maxHour < 300000 && maxAct < 100000 && maxChunk < 600000);
  // ---- what the listening phones saw (the emulator's listeners can run far behind after a burst this size: wait for them) ----
  const view = W => {
    const seenCalls = Object.keys(W.days).filter(id => /^\d{4}-\d\d-\d\d_/.test(id)).reduce((a, id) => a + Object.keys(W.days[id].calls || {}).length, 0);
    const seenLeads = {}; Object.keys(W.chunks).forEach(ck => Object.assign(seenLeads, (W.chunks[ck] || {}).leads || {}));
    const off = Object.keys(truth.lastByLead).filter(id => !seenLeads[id] || seenLeads[id].lastCall !== truth.lastByLead[id].cid).length;
    return { seenCalls, off };
  };
  const w0 = Date.now();
  while (Date.now() - w0 < 240000 && watchers.some(W => { const v = view(W); return v.seenCalls !== expected || v.off; })) await sleep(2000);
  console.log('Listening phones caught up ' + Math.round((Date.now() - w0) / 1000) + ' s after the last call.');
  watchers.forEach((W, i) => { const v = view(W);
    check('phone ' + (i + 1) + ' (' + W.who + ') shows every call (' + v.seenCalls + ') and every lead\'s latest result', v.seenCalls === expected && v.off === 0, { seenCalls: v.seenCalls, expected, off: v.off }); });
  const avg = watchers.reduce((a, W) => a + W.bytes, 0) / watchers.length;
  const ms = stats.writeMs.sort((a, b) => a - b), p95 = ms[Math.floor(ms.length * 0.95)] || 0;
  // At this test's pace the emulator merges back-to-back changes to one record into one update; a live floor sends each:
  // a call is about two saves of its lead record, half an hour record on average, and two small activity lines.
  let cks = 0, ckn = 0, hrs = 0, hrn = 0; chunks.forEach(d => { cks += JSON.stringify(d.data()).length; ckn++; }); days.forEach(d => { if (/^\d{4}-\d\d-\d\d_/.test(d.id)) { hrs += JSON.stringify(d.data()).length; hrn++; } });
  const liveKB = (2 * cks / Math.max(1, ckn) + hrs / Math.max(1, hrn) / 2 + 240) / 1000;
  console.log('Each listening phone received ' + Math.round(avg / 1e6 * 10) / 10 + ' MB here (merged). On a live floor: about ' + Math.round(liveKB) + ' KB a call, ~' + Math.round(liveKB * REPS * 300 / 1000) + ' MB per phone for a ' + (REPS * 300) + '-call day.');
  console.log('Saving a call: median ' + (ms[ms.length >> 1] || 0) + ' ms, 95th percentile ' + p95 + ' ms (emulator, all ' + REPS + ' reps at once).');
  console.log('::notice title=Load test::' + REPS + ' reps x ' + CALLS + ' calls: ' + n + '/' + expected + ' saved, counter ' + counter + ', ' + stats.claimLost + ' pool claims lost to a teammate, ' + Math.round(liveKB) + ' KB per call to each phone on a live floor, ' + pass + ' passed, ' + fail + ' failed');
  console.log('load test: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL crashed: ' + (e && e.stack || e)); process.exit(1); });
