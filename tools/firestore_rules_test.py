#!/usr/bin/env python3
"""Tests firestore-rules.txt (who can read and write the database) with Google's own rules engine,
before anything is published. Nothing changes in the project: the rules are only evaluated.

Covers "Message your floor" (pushFloor, pushFloorDone, floor), plus rules that were already live as
known-good controls (notification tokens, test alerts, lead records, members).

Needs a Google access token for the VPEX project, from `gcloud auth print-access-token` (the
GitHub workflows sign in with the FIREBASE_SERVICE_ACCOUNT key first). Exits 1 if any case fails.
"""
import json, os, subprocess, sys, urllib.request, urllib.error

PROJECT = os.environ.get("PROJECT", "dovetail-f863c")
HERE = os.path.dirname(os.path.abspath(__file__))
RULES = os.path.join(HERE, "..", "firestore-rules.txt")
NOW = "2026-11-05T15:00:00Z"
NOW_MS = 1793890800000   # = NOW
DB = "/databases/(default)/documents/"

# The database the rules look things up in: office "acme" on a trial, office "shut" locked.
DOCS = {
    "offices/acme/members/rep1": {"active": True, "role": "rep"},
    "offices/acme/members/mgr1": {"active": True, "role": "manager"},
    "offices/acme/members/adm1": {"active": True, "role": "admin"},
    "offices/acme/members/gone": {"active": False, "role": "rep"},
    "members/team1": {"active": True, "role": "rep"},
    "members/tadm": {"active": True, "role": "admin"},
    "members/tgone": {"active": False, "role": "rep"},
    "offices/acme": {"plan": "trial", "trialEnds": NOW_MS + 5 * 86400000, "locked": False, "ownerUid": "adm1", "invite": "abc123xyz"},
    "offices/shut": {"plan": "trial", "trialEnds": NOW_MS + 5 * 86400000, "locked": True, "ownerUid": "x"},
}


def mocks():
    out = []
    for path, data in DOCS.items():
        # the rules engine passes some paths with "(default)" written as %28default%29; answer both spellings
        for full in (DB + path, DB.replace("(default)", "%28default%29") + path):
            out.append({"function": "exists", "args": [{"exactValue": full}], "result": {"value": True}})
            out.append({"function": "get", "args": [{"exactValue": full}], "result": {"value": {"data": data}}})
    out.append({"function": "exists", "args": [{"anyValue": {}}], "result": {"value": False}})
    out.append({"function": "get", "args": [{"anyValue": {}}], "result": {"undefined": {}}})
    return out


def who(uid, email):
    return {"uid": uid, "token": {"email": email, "email_verified": False, "firebase": {"sign_in_provider": "password"}}}


REP1 = who("rep1", "jo@acme.vpex.app")
MGR1 = who("mgr1", "lee@acme.vpex.app")
ADM1 = who("adm1", "boss@acme.vpex.app")
GONE = who("gone", "old@acme.vpex.app")
OTHER = who("rep1", "jo@other.vpex.app")          # right person id, wrong office login
TEAM1 = who("team1", "pat@dovetail-f863c.firebaseapp.com")
TGONE = who("tgone", "ex@dovetail-f863c.firebaseapp.com")
STRANGER = who("nobody", "x@dovetail-f863c.firebaseapp.com")


def case(name, expect, method, path, auth=None, new=None, old=None):
    req = {"method": method, "path": DB + path, "time": NOW}
    if auth is not None:
        req["auth"] = auth
    if new is not None:
        req["resource"] = {"data": new}
    c = {"request": req, "expectation": expect, "functionMocks": mocks()}
    if old is not None:
        c["resource"] = {"data": old}
    return name, c


def floor_req(uid="adm1", **kw):
    d = {"uid": uid, "office": "acme", "at": NOW_MS, "body": "Back on the phones!", "to": []}
    d.update(kw)
    return d


FL = "offices/acme/floor/adm1_abc"
MSG = {"by": "adm1", "byName": "Dana Cruz", "body": "Back on the phones!", "to": [], "at": NOW_MS}
OWNER = who("own1", "vincent@dovetail-f863c.firebaseapp.com")
CALL = {"id": "c1", "leadId": "L1", "outcomeKey": "noanswer", "timestamp": "2026-11-05T15:00:00.000Z", "by": {"uid": "rep1", "name": "Jo"}}
LIVE = {"s": "call", "lead": "L1", "at": NOW_MS, "dev": "d1", "by": "x"}
ACME = DOCS["offices/acme"]
CASES = [
    # ---- Command Center: the owner reads the funnel and the bot's results, never its keys ----
    case("command: owner reads a day of funnel counts", "ALLOW", "get", "growth/days/items/2026-11-05", OWNER, old={"day": "2026-11-05", "t": 3}),
    case("command: owner reads where a signup came from", "ALLOW", "get", "growth/offices/items/acme", OWNER, old={"at": NOW_MS, "s": "ig"}),
    case("command: an admin can't read the funnel", "DENY", "get", "growth/days/items/2026-11-05", ADM1, old={"t": 3}),
    case("command: original-team admin can't either", "DENY", "get", "growth/days/items/2026-11-05", who("tadm", "lee@dovetail-f863c.firebaseapp.com"), old={"t": 3}),
    case("command: nobody writes funnel counts", "DENY", "create", "growth/days/items/2026-11-06", OWNER, new={"t": 1}),
    case("command: owner reads what posted", "ALLOW", "get", "igBot/posted/items/w7-trial", OWNER, old={"status": "posted"}),
    case("command: owner reads the bot's learnings", "ALLOW", "get", "igBot/meta/items/learnings", OWNER, old={"recs": {}}),
    case("command: the Instagram key stays server-only, even for the owner", "DENY", "get", "igBot/meta/items/token", OWNER, old={"token": "x"}),
    case("command: anything not listed stays server-only", "DENY", "get", "igBot/meta/items/secret", OWNER, old={"x": 1}),
    case("command: owner can't change the bot's records", "DENY", "update", "igBot/posted/items/w7-trial", OWNER, new={"status": "x"}, old={"status": "posted"}),
    case("command: a rep can't read the bot", "DENY", "get", "igBot/posted/items/w7-trial", REP1, old={"status": "posted"}),
    # ---- Hiring: only the owner sees or manages applicants; nobody else can read, write or add one ----
    case("hiring: owner reads an application", "ALLOW", "get", "hiring/apps/items/a1", OWNER, old={"firstName": "Ava", "status": "New"}),
    case("hiring: owner lists applications", "ALLOW", "list", "hiring/apps/items", OWNER),
    case("hiring: owner moves an applicant along", "ALLOW", "update", "hiring/apps/items/a1", OWNER, new={"firstName": "Ava", "status": "Reviewing"}, old={"firstName": "Ava", "status": "New"}),
    case("hiring: owner adds an influencer", "ALLOW", "create", "hiring/inf/items/MAYA", OWNER, new={"name": "Maya"}),
    case("hiring: owner reads link visits", "ALLOW", "get", "hiring/stats/items/MAYA", OWNER, old={"v": 3}),
    case("hiring: an office admin can't read applicants", "DENY", "get", "hiring/apps/items/a1", ADM1, old={"firstName": "Ava"}),
    case("hiring: an original-team admin can't read applicants", "DENY", "get", "hiring/apps/items/a1", who("tadm", "lee@dovetail-f863c.firebaseapp.com"), old={"firstName": "Ava"}),
    case("hiring: a rep can't list applicants", "DENY", "list", "hiring/apps/items", TEAM1),
    case("hiring: nobody signed out reads anything", "DENY", "get", "hiring/apps/items/a1", None, old={"firstName": "Ava"}),
    case("hiring: nobody adds an application directly", "DENY", "create", "hiring/apps/items/a2", None, new={"firstName": "X", "status": "Approved"}),
    case("agents: owner reads the morning brief", "ALLOW", "get", "agents/intel/items/latest", OWNER, old={"brief": []}),
    case("agents: owner approves a proposal", "ALLOW", "update", "agents/queue/items/q1", OWNER, new={"status": "approved"}, old={"status": "pending"}),
    case("agents: owner reads the activity log", "ALLOW", "list", "agents/log/items", OWNER),
    case("agents: an office admin can't read the queue", "DENY", "list", "agents/queue/items", ADM1),
    case("agents: an original-team admin can't approve anything", "DENY", "update", "agents/queue/items/q1", who("tadm", "lee@dovetail-f863c.firebaseapp.com"), new={"status": "approved"}, old={"status": "pending"}),
    case("agents: a rep can't read the brief", "DENY", "get", "agents/intel/items/latest", TEAM1, old={"brief": []}),
    case("agents: nobody signed out writes intel", "DENY", "create", "agents/intel/items/latest", None, new={"brief": []}),
    case("server keys: not even the owner's login can read them", "DENY", "get", "serverKeys/agentsInbox", OWNER, old={"pem": "x"}),
    case("server keys: nobody can write one", "DENY", "create", "serverKeys/agentsInbox", OWNER, new={"pem": "x"}),
    case("hiring: a signed-in rep can't add or change one", "DENY", "update", "hiring/apps/items/a1", TEAM1, new={"status": "Approved"}, old={"status": "New"}),
    case("hiring: a rep can't edit the influencer roster", "DENY", "create", "hiring/inf/items/ME", TEAM1, new={"name": "Me"}),
    # ---- known-good controls (rules already live) ----
    case("control: a phone saves its own notification token", "ALLOW", "create", "pushTokens/t1", REP1,
         new={"uid": "rep1", "office": "acme", "token": "tok", "ua": "iPhone", "tz": "America/New_York", "at": NOW_MS}),
    case("tokens: a phone refreshes its own token", "ALLOW", "update", "pushTokens/t1", REP1,
         new={"uid": "rep1", "office": "acme", "token": "tok2", "ua": "iPhone", "tz": "America/New_York", "at": NOW_MS},
         old={"uid": "rep1", "office": "acme", "token": "tok", "ua": "iPhone", "tz": "America/New_York", "at": NOW_MS}),
    case("tokens: a shared phone moves to whoever signs in on it (same token)", "ALLOW", "update", "pushTokens/t1", MGR1,
         new={"uid": "mgr1", "office": "acme", "token": "tok", "ua": "iPhone", "tz": "America/New_York", "at": NOW_MS},
         old={"uid": "rep1", "office": "acme", "token": "tok", "ua": "iPhone", "tz": "America/New_York", "at": NOW_MS}),
    case("tokens: can't take over someone else's record without their token", "DENY", "update", "pushTokens/t1", MGR1,
         new={"uid": "mgr1", "office": "acme", "token": "attacker", "ua": "iPhone", "tz": "America/New_York", "at": NOW_MS},
         old={"uid": "rep1", "office": "acme", "token": "tok", "ua": "iPhone", "tz": "America/New_York", "at": NOW_MS}),
    case("tokens: can't save a token for someone else", "DENY", "create", "pushTokens/t2", REP1,
         new={"uid": "mgr1", "office": "acme", "token": "tok", "ua": "iPhone", "tz": "America/New_York", "at": NOW_MS}),
    case("tokens: can't delete someone else's", "DENY", "delete", "pushTokens/t1", MGR1, old={"uid": "rep1", "token": "tok"}),
    case("consent: nobody reads the cookie consent records", "DENY", "get", "consentLog/abc_1", OWNER, old={"a": True}),
    case("consent: nobody writes them from the app", "DENY", "create", "consentLog/abc_2", REP1, new={"a": True}),
    case("control: Send a test request", "ALLOW", "create", "pushTests/rep1_x", REP1, new={"uid": "rep1", "office": "acme", "at": NOW_MS}),
    case("control: nobody reads tokens", "DENY", "get", "pushTokens/t1", ADM1, old={"uid": "adm1", "token": "tok"}),
    case("control: a rep reads their office's leads", "ALLOW", "get", "offices/acme/leadChunks/c001", REP1, old={"leads": {}}),
    case("control: another office can't", "DENY", "get", "offices/acme/leadChunks/c001", OTHER, old={"leads": {}}),
    # ---- Message your floor: the request ----
    case("floor: an admin asks to send", "ALLOW", "create", "pushFloor/adm1_abc", ADM1, new=floor_req()),
    case("floor: a picked list of reps", "ALLOW", "create", "pushFloor/adm1_abd", ADM1, new=floor_req(to=["rep1", "mgr1"])),
    case("floor: the original team (no office)", "ALLOW", "create", "pushFloor/tadm_abc", who("tadm", "lee@dovetail-f863c.firebaseapp.com"), new=floor_req("tadm", office="")),
    case("floor: 180 characters is fine", "ALLOW", "create", "pushFloor/adm1_abe", ADM1, new=floor_req(body="x" * 180)),
    case("floor: 181 characters is refused", "DENY", "create", "pushFloor/adm1_abf", ADM1, new=floor_req(body="x" * 181)),
    case("floor: an empty message is refused", "DENY", "create", "pushFloor/adm1_abg", ADM1, new=floor_req(body="")),
    case("floor: signed out can't ask", "DENY", "create", "pushFloor/adm1_abh", None, new=floor_req()),
    case("floor: can't ask as someone else", "DENY", "create", "pushFloor/rep1_abi", REP1, new=floor_req("adm1")),
    case("floor: no extra fields (like a title or a role)", "DENY", "create", "pushFloor/adm1_abj", ADM1, new=dict(floor_req(), title="Hi")),
    case("floor: the list must be a list", "DENY", "create", "pushFloor/adm1_abk", ADM1, new=floor_req(to="rep1")),
    case("floor: at most 200 people", "DENY", "create", "pushFloor/adm1_abl", ADM1, new=floor_req(to=["r%d" % i for i in range(201)])),
    case("floor: the time must be a number", "DENY", "create", "pushFloor/adm1_abm", ADM1, new=floor_req(at="now")),
    case("floor: nobody reads requests", "DENY", "get", "pushFloor/adm1_abc", ADM1, old=floor_req()),
    case("floor: nobody changes a request", "DENY", "update", "pushFloor/adm1_abc", ADM1, new=floor_req(body="Changed"), old=floor_req()),
    # ---- the sender's receipt ----
    case("receipt: the sender reads their own", "ALLOW", "get", "pushFloorDone/adm1_abc", ADM1, old={"uid": "adm1", "status": "sent"}),
    case("receipt: before the server writes it (listening for it)", "ALLOW", "get", "pushFloorDone/adm1_abz", ADM1),
    case("receipt: nobody else reads it", "DENY", "get", "pushFloorDone/adm1_abc", REP1, old={"uid": "adm1", "status": "sent"}),
    case("receipt: an id that only starts like yours doesn't count", "DENY", "get", "pushFloorDone/adm1x_abc", ADM1, old={"uid": "adm1x", "status": "sent"}),
    case("receipt: a shorter id inside yours doesn't count", "DENY", "get", "pushFloorDone/adm1_abc", who("adm", "z@acme.vpex.app"), old={"uid": "adm1", "status": "sent"}),
    case("receipt: nobody writes one but the server", "DENY", "create", "pushFloorDone/adm1_abc", ADM1, new={"uid": "adm1", "status": "sent"}),
    # ---- the kept messages reps see in the app ----
    case("message: a rep in the office reads it", "ALLOW", "get", FL, REP1, old=MSG),
    case("message: a manager reads it", "ALLOW", "get", FL, MGR1, old=MSG),
    case("message: a turned-off login can't", "DENY", "get", FL, GONE, old=MSG),
    case("message: another office can't", "DENY", "get", FL, OTHER, old=MSG),
    case("message: even an admin can't write one (only the server)", "DENY", "create", FL, ADM1, new=MSG),
    case("message: nobody deletes one", "DENY", "delete", FL, ADM1, old=MSG),
    case("message: original team member reads", "ALLOW", "get", "floor/tadm_abc", TEAM1, old=MSG),
    case("message: original team, turned off", "DENY", "get", "floor/tadm_abc", TGONE, old=MSG),
    case("message: original team, not a member", "DENY", "get", "floor/tadm_abc", STRANGER, old=MSG),
    case("message: an office login isn't on the original team", "DENY", "get", "floor/tadm_abc", REP1, old=MSG),
    # ---- security audit (2026-11-14): call records can only be added to, by their own rep ----
    case("calls: a rep starts their own hour of calls", "ALLOW", "create", "offices/acme/callDays/2026-11-05_rep1_10", REP1, new={"calls": {"c1": CALL}}),
    # Nov 15-24: the app saved a call with "update" and made the hour's record only on "not found". For a rep, an update
    # of a record that isn't there is refused (the rule reads the old record), so no rep's call was saved. The app now
    # makes the record when it's missing (updateOrCreate); these keep that behavior pinned down.
    case("calls: a rep's update of an hour record that doesn't exist yet is refused (the app must create it)", "DENY", "update", "offices/acme/callDays/2026-11-05_rep1_12", REP1, new={"calls": {"c1": CALL}}),
    case("calls: a rep adds a call to their own hour", "ALLOW", "update", "offices/acme/callDays/2026-11-05_rep1_10", REP1, new={"calls": {"c1": CALL, "c2": CALL}}, old={"calls": {"c1": CALL}}),
    case("calls: saving the same call again (a retry) is fine", "ALLOW", "update", "offices/acme/callDays/2026-11-05_rep1_10", REP1, new={"calls": {"c1": CALL}}, old={"calls": {"c1": CALL}}),
    case("calls: a rep can't add calls to a teammate's record", "DENY", "update", "offices/acme/callDays/2026-11-05_mgr1_10", REP1, new={"calls": {"m1": CALL, "fake": CALL}}, old={"calls": {"m1": CALL}}),
    case("calls: a rep can't start a record in a teammate's name", "DENY", "create", "offices/acme/callDays/2026-11-05_mgr1_11", REP1, new={"calls": {"fake": CALL}}),
    case("calls: a rep can't change a call already saved", "DENY", "update", "offices/acme/callDays/2026-11-05_rep1_10", REP1, new={"calls": {"c1": dict(CALL, outcomeKey="interested")}}, old={"calls": {"c1": CALL}}),
    case("calls: a rep can't remove a call", "DENY", "update", "offices/acme/callDays/2026-11-05_rep1_10", REP1, new={"calls": {}}, old={"calls": {"c1": CALL}}),
    case("calls: no other fields on a call record", "DENY", "update", "offices/acme/callDays/2026-11-05_rep1_10", REP1, new={"calls": {"c1": CALL}, "x": 1}, old={"calls": {"c1": CALL}}),
    case("calls: a record shaped like someone's id inside yours doesn't count", "DENY", "create", "offices/acme/callDays/2026-11-05_rep1x_10", REP1, new={"calls": {"c1": CALL}}),
    case("calls: the day's total starts at one", "ALLOW", "create", "offices/acme/callDays/n_2026-11-05", REP1, new={"calls": {}, "c": 1}),
    case("calls: the day's total goes up by one", "ALLOW", "update", "offices/acme/callDays/n_2026-11-05", REP1, new={"calls": {}, "c": 8}, old={"calls": {}, "c": 7}),
    case("calls: the day's total can't jump", "DENY", "update", "offices/acme/callDays/n_2026-11-05", REP1, new={"calls": {}, "c": 70}, old={"calls": {}, "c": 7}),
    case("calls: the day's total can't go down", "DENY", "update", "offices/acme/callDays/n_2026-11-05", REP1, new={"calls": {}, "c": 0}, old={"calls": {}, "c": 7}),
    case("activity: a rep marks themselves on a call", "ALLOW", "update", "offices/acme/callDays/act_2026-11-05", REP1, new={"calls": {}, "live": {"rep1": LIVE, "mgr1": LIVE}}, old={"calls": {}, "live": {"mgr1": LIVE}}),
    case("activity: a rep starts the day's activity record", "ALLOW", "create", "offices/acme/callDays/act_2026-11-05", REP1, new={"calls": {}, "live": {"rep1": LIVE}}),
    case("activity: a rep can't change a teammate's line", "DENY", "update", "offices/acme/callDays/act_2026-11-05", REP1, new={"calls": {}, "live": {"mgr1": dict(LIVE, s="idle")}}, old={"calls": {}, "live": {"mgr1": LIVE}}),
    case("activity: a rep can't erase a teammate's line", "DENY", "update", "offices/acme/callDays/act_2026-11-05", REP1, new={"calls": {}, "live": {}}, old={"calls": {}, "live": {"mgr1": LIVE}}),
    case("activity: a rep adds a note mark", "ALLOW", "update", "offices/acme/callDays/act_2026-11-05", REP1, new={"calls": {}, "notes": {"rep1_L1": {"by": "rep1"}}}, old={"calls": {}}),
    case("activity: a rep can't erase note marks", "DENY", "update", "offices/acme/callDays/act_2026-11-05", REP1, new={"calls": {}, "notes": {}}, old={"calls": {}, "notes": {"mgr1_L1": {"by": "mgr1"}}}),
    case("own activity: a rep starts their own record", "ALLOW", "create", "offices/acme/callDays/act_2026-11-05_rep1", REP1, new={"calls": {}, "live": {"rep1": LIVE}}),
    case("own activity: a rep updates their own line and notes", "ALLOW", "update", "offices/acme/callDays/act_2026-11-05_rep1", REP1, new={"calls": {}, "live": {"rep1": dict(LIVE, s="idle")}, "notes": {"rep1_L1": {"by": "rep1"}}}, old={"calls": {}, "live": {"rep1": LIVE}}),
    case("own activity: a rep can't write a teammate's record", "DENY", "create", "offices/acme/callDays/act_2026-11-05_mgr1", REP1, new={"calls": {}, "live": {"rep1": LIVE}}),
    case("own activity: a rep can't put a teammate's line in theirs", "DENY", "create", "offices/acme/callDays/act_2026-11-05_rep1", REP1, new={"calls": {}, "live": {"mgr1": LIVE}}),
    case("own activity: nothing else goes in it", "DENY", "update", "offices/acme/callDays/act_2026-11-05_rep1", REP1, new={"calls": {}, "live": {"rep1": LIVE}, "role": "admin"}, old={"calls": {}, "live": {"rep1": LIVE}}),
    case("own activity: a locked office can't write it", "DENY", "create", "offices/shut/callDays/act_2026-11-05_rep1", REP1, new={"calls": {}, "live": {"rep1": LIVE}}),
    case("own activity: the original team too", "ALLOW", "create", "callDays/act_2026-11-05_team1", TEAM1, new={"calls": {}, "live": {"team1": LIVE}}),
    case("calls: an admin can still correct any record", "ALLOW", "update", "offices/acme/callDays/2026-11-05_rep1_10", ADM1, new={"calls": {}}, old={"calls": {"c1": CALL}}),
    case("calls: a turned-off login can't add calls", "DENY", "update", "offices/acme/callDays/2026-11-05_gone_10", GONE, new={"calls": {"c1": CALL}}, old={"calls": {}}),
    case("calls: original team, own record", "ALLOW", "update", "callDays/2026-11-05_team1_10", TEAM1, new={"calls": {"c1": CALL, "c2": CALL}}, old={"calls": {"c1": CALL}}),
    case("calls: original team, a teammate's record", "DENY", "update", "callDays/2026-11-05_tadm_10", TEAM1, new={"calls": {"x": CALL}}, old={"calls": {}}),
    # ---- security audit: things that must already hold ----
    case("audit: a rep can't make themselves an admin", "DENY", "update", "offices/acme/members/rep1", REP1, new={"active": True, "role": "admin"}, old={"active": True, "role": "rep"}),
    case("audit: a turned-off rep can't turn themselves back on", "DENY", "update", "offices/acme/members/gone", GONE, new={"active": True, "role": "rep"}, old={"active": False, "role": "rep"}),
    case("audit: a rep can't mark the office paid", "DENY", "update", "offices/acme", REP1, new=dict(ACME, plan="paid", paidThrough=NOW_MS + 9e11), old=ACME),
    case("audit: an admin can't mark their own office paid", "DENY", "update", "offices/acme", ADM1, new=dict(ACME, plan="paid", paidThrough=NOW_MS + 9e11), old=ACME),
    case("audit: an admin can't unlock a paused office", "DENY", "update", "offices/shut", who("x", "boss@shut.vpex.app"), new={"plan": "trial", "locked": False, "ownerUid": "x"}, old={"plan": "trial", "locked": True, "ownerUid": "x"}),
    case("audit: a new office can't start out paid", "DENY", "create", "offices/newco", who("n1", "me@newco.vpex.app"), new={"name": "N", "industry": "x", "ownerUid": "n1", "plan": "paid", "trialEnds": NOW_MS, "createdAt": NOW_MS, "invite": "abcdefgh", "locked": False}),
    case("audit: a new office can't give itself a long trial", "DENY", "create", "offices/newco", who("n1", "me@newco.vpex.app"), new={"name": "N", "industry": "x", "ownerUid": "n1", "plan": "trial", "trialEnds": NOW_MS + 30 * 86400000, "createdAt": NOW_MS, "invite": "abcdefgh", "locked": False}),
    case("audit: joining with the wrong invite code", "DENY", "create", "offices/acme/members/new1", who("new1", "kim@acme.vpex.app"), new={"active": True, "role": "rep", "invite": "wrongcode1"}),
    case("audit: joining as an admin with the invite code", "DENY", "create", "offices/acme/members/new1", who("new1", "kim@acme.vpex.app"), new={"active": True, "role": "admin", "invite": "abc123xyz"}),
    case("audit: joining as a rep with the invite code", "ALLOW", "create", "offices/acme/members/new1", who("new1", "kim@acme.vpex.app"), new={"active": True, "role": "rep", "invite": "abc123xyz"}),
    case("audit: another office's login can't join with the code", "DENY", "create", "offices/acme/members/new2", who("new2", "kim@other.vpex.app"), new={"active": True, "role": "rep", "invite": "abc123xyz"}),
    case("audit: a rep can't read a teammate's Vault investor", "DENY", "get", "offices/acme/vault/v1", REP1, old={"ownerUid": "mgr1", "investments": []}),
    case("audit: a rep can't delete leads from a record", "DENY", "update", "offices/acme/leadChunks/c001", REP1, new={"leads": {"a": {}}}, old={"leads": {"a": {}, "b": {}}}),
    case("audit: a turned-off rep can't read leads", "DENY", "get", "offices/acme/leadChunks/c001", GONE, old={"leads": {}}),
    case("audit: signed out can't read leads", "DENY", "get", "offices/acme/leadChunks/c001", None, old={"leads": {}}),
    case("audit: an admin can't read another office's team", "DENY", "get", "offices/acme/members/rep1", who("adm1", "boss@other.vpex.app"), old={"active": True, "role": "rep"}),
    case("audit: nobody but VPEX changes the price or payment links", "DENY", "update", "config/billing", ADM1, new={"price": 1}, old={"price": 49}),
    case("audit: an admin can't list every office", "DENY", "list", "offices/acme", ADM1, old=ACME),
]


def token():
    t = os.environ.get("ACCESS_TOKEN", "").strip()
    if t:
        return t
    return subprocess.check_output(["gcloud", "auth", "print-access-token"], text=True).strip()


def main():
    src = open(RULES).read()
    body = {"source": {"files": [{"name": "firestore-rules.txt", "content": src}]},
            "testSuite": {"testCases": [c for _, c in CASES]}}
    req = urllib.request.Request("https://firebaserules.googleapis.com/v1/projects/%s:test" % PROJECT,
                                 data=json.dumps(body).encode(), method="POST",
                                 headers={"Authorization": "Bearer " + token(), "Content-Type": "application/json"})
    try:
        res = json.load(urllib.request.urlopen(req, timeout=60))
    except urllib.error.HTTPError as e:
        print("::error::The rules engine refused the test: HTTP %s %s" % (e.code, e.read().decode()[:1500]))
        return 1
    for i in res.get("issues", []):
        p = i.get("sourcePosition", {})
        print("%s line %s:%s %s" % (i.get("severity"), p.get("line"), p.get("column"), i.get("description")))
    if any(i.get("severity") == "ERROR" for i in res.get("issues", [])):
        print("::error::firestore-rules.txt has errors")
        return 1
    results = res.get("testResults", [])
    if len(results) != len(CASES):
        print("::error title=Database rules::The rules engine answered %d of %d cases." % (len(results), len(CASES)))
        return 1
    bad, notes = 0, []
    for (name, c), r in zip(CASES, results):
        ok = r.get("state") == "SUCCESS"
        print(("ok    " if ok else "FAIL  ") + c["expectation"].lower().ljust(5) + " " + name)
        if not ok:
            bad += 1
            for m in r.get("debugMessages", [])[:4]:
                print("        " + m)
            calls = [f.get("function") + "(" + json.dumps(f.get("args"))[:160] + ")" for f in r.get("functionCalls", [])[:4]]
            if calls:
                print("        calls: " + "; ".join(calls))
            if r.get("errorPosition"):
                print("        at line %s" % r["errorPosition"].get("line"))
            notes.append("%s should %s. %s" % (name, c["expectation"].lower(), " ".join(r.get("debugMessages", [])[:2])[:300]))
    total = len(CASES)
    print("\ndatabase rules: %d of %d cases as expected" % (total - bad, total))
    if os.environ.get("GITHUB_ACTIONS"):
        enc = lambda t: t.replace("%", "%25").replace("\r", "").replace("\n", "%0A")
        print("::notice title=Database rules::" + enc("%d of %d cases as expected" % (total - bad, total)))
        for n in notes[:8]:
            print("::error title=Database rules case::" + enc(n))
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
