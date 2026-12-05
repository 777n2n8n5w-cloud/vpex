"""VPEX regression check (agents_inbox): what the inbox-and-calendar watch changes on prospects (tools/agents_inbox.py).
Run by tests/agents_leadgen.js, or alone: python3 tests/agents_inbox_check.py"""
import copy, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "tools"))
import agents_inbox as A

ok = bad = 0
def check(n, cond, info=""):
    global ok, bad
    if cond: ok += 1
    else: bad += 1; print("FAIL", n, info)

NOW = 1796000000000
BASE = [
    {"id": "a", "co": "Harbor Insurance", "name": "Dana Ruiz", "email": "dana@harbor.example", "st": "contacted", "hist": [{"st": "new", "at": 1}, {"st": "contacted", "at": 2}]},
    {"id": "b", "co": "Peak Solar", "web": "https://www.peak.example/about", "st": "new", "hist": []},
    {"id": "c", "co": "Gmail Co", "email": "owner@gmail.com", "st": "contacted", "phone": "(201) 555-0100"},
    {"id": "d", "co": "Paying Co", "email": "ann@paying.example", "st": "won"},
]
P = copy.deepcopy(BASE)
ch, logs = A.apply_updates(P, {"replies": [{"email": "DANA@harbor.example", "at": NOW - 60000}, {"email": "someone@gmail.com"}, {"email": "not an email"}]}, NOW)
check("a reply moves a contacted prospect to replied, with the step in its history", P[0]["st"] == "replied" and P[0]["hist"][-1]["st"] == "replied" and P[0]["lastReplyAt"] == NOW - 60000, P[0])
check("…and Follow-Up logs it, with a notification", logs == [("fu_v", "Harbor Insurance replied by email", logs[0][2], 1)] if logs else False, logs)
check("a free mailbox (gmail) never matches by domain", len(ch) == 1, ch)
ch2, logs2 = A.apply_updates(P, {"replies": [{"email": "dana@harbor.example", "at": NOW - 60000}]}, NOW)
check("the same reply seen again changes nothing", ch2 == [] and logs2 == [], ch2)
P = copy.deepcopy(BASE)
ch, logs = A.apply_updates(P, {"replies": [{"email": "ops@peak.example", "at": "2026-12-04T15:00:00Z"}]}, NOW)
check("a reply from another address at the company's website domain counts", P[1]["st"] == "replied", P[1])
ch, logs = A.apply_updates(P, {"replies": [{"email": "ann@paying.example"}]}, NOW)
check("a paying customer's reply doesn't move them backwards", P[3]["st"] == "won" and P[3]["lastReplyAt"] == NOW and logs == [], P[3])
P = copy.deepcopy(BASE)
ch, logs = A.apply_updates(P, {"bounces": ["owner@gmail.com", "nobody@x.example"]}, NOW)
check("a bounce removes the address and keeps it as bad", P[2]["email"] == "" and P[2]["badEmail"] == "owner@gmail.com" and len(ch) == 1, P[2])
check("…and says the phone is still on file", "phone is still on file" in logs[0][2], logs)
P = copy.deepcopy(BASE)
ch, logs = A.apply_updates(P, {"events": [{"emails": ["me@gmail.com", "boss@peak.example"], "start": NOW + 86400000, "title": "VPEX demo", "prep": "Peak Solar: 14 reps hiring 6 more. Ask who dials today."}]}, NOW)
check("a demo on the calendar with someone at the company: Demo booked, time and prep saved", P[1]["st"] == "demo" and P[1]["demoAt"] == NOW + 86400000 and P[1]["prep"].startswith("Peak Solar") and P[1]["hist"][-1]["st"] == "demo", P[1])
check("…and VPEX Closing logs it, with a notification", logs[0][0] == "cl_v" and "Demo with Peak Solar" in logs[0][1] and logs[0][3] == 1, logs)
check("a bounce is logged without a notification", A.apply_updates(copy.deepcopy(BASE), {"bounces": ["owner@gmail.com"]}, NOW)[1][0][3] == 0)
ch, logs = A.apply_updates(P, {"events": [{"emails": ["boss@peak.example"], "start": NOW + 86400000, "title": "VPEX demo", "prep": "Peak Solar: 14 reps hiring 6 more. Ask who dials today."}]}, NOW)
check("the same event seen again changes nothing", ch == [] and logs == [], ch)
ch, logs = A.apply_updates(copy.deepcopy(BASE), {"events": [{"emails": ["boss@peak.example"], "start": NOW - 7200000, "title": "old"}]}, NOW)
check("a meeting that already happened is ignored", ch == [], ch)
ch, logs = A.apply_updates(copy.deepcopy(BASE), {"events": [{"emails": ["friend@gmail.com"], "start": NOW + 3600000}]}, NOW)
check("a meeting with nobody on the list is ignored", ch == [], ch)
check("bad input is ignored, not a crash", A.apply_updates(copy.deepcopy(BASE), {"replies": ["x", None, {"email": 5}], "events": ["x", {"start": "soon"}]}, NOW) == ([], []))
# ---- the morning strategy review ----
S = A.clean_strategy({"date": "Friday", "notes": [{"dept": "mkt", "t": "Lead with   the new S-1s", "d": "x" * 500}, {"dept": "nobody", "t": "dropped"}, {"dept": "ai", "t": ""}, "junk"],
    "forecast": [{"t": "Chips stay volatile", "horizon": "Next week", "conf": "Low"}, {"t": "Bad confidence", "conf": "Certain"}, {"d": "no title"}]})
check("strategy: notes only for real agents, text tidied and capped", S and S["notes"] == [{"dept": "mkt", "t": "Lead with the new S-1s", "d": "x" * 300}], S)
check("strategy: forecasts keep horizon, and only Low/Medium/High confidence", S["forecast"][0] == {"t": "Chips stay volatile", "d": "", "horizon": "Next week", "conf": "Low"} and S["forecast"][1]["conf"] == "" and len(S["forecast"]) == 2, S)
check("strategy: nothing usable is nothing", A.clean_strategy({"notes": [{"dept": "x", "t": "y"}]}) is None and A.clean_strategy("x") is None and A.clean_strategy(None) is None)

print("agents_inbox: %d passed, %d failed" % (ok, bad))
sys.exit(1 if bad else 0)
