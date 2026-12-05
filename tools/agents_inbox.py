#!/usr/bin/env python3
"""Adds prospects from the daily Claude research run to VPEX Lead Gen (agents/prospects/items), and applies what the
inbox-and-calendar watch saw: a prospect who replied (their follow-ups stop), an email that bounced (the address is
removed), a demo booked on your calendar (the prospect moves to "Demo booked", with call prep on it).

Runs inside the "VPEX agents inbox" workflow, after the run's message has been decrypted there; the research session
never holds a database key. Checks every field, keeps business contact details only, skips anyone already on the list
(same website, phone, email or company and name), and logs what it added under VPEX Lead Gen. Prints counts only.

  python3 tools/agents_inbox.py in.json            (env: TOKEN = a Google access token, PROJECT)
  python3 tools/agents_inbox.py --check in.json    (validate only, no database)
  python3 tools/agents_inbox.py --key-setup        (first time: make the key pair in the database, print the public half)
  python3 tools/agents_inbox.py --key-get out.pem  (the workflow's copy of the private key, for this run only)
"""
import json, os, re, sys, time, urllib.error, urllib.request

AGENT_IDS = {"sec", "brief", "mkt", "ai", "fin", "dir", "rep", "hire", "lg_v", "lg_d", "fu_v", "fu_d", "msg_v", "msg_d", "cl_v", "cl_d", "in_v", "in_d"}
CONF = {"Low", "Medium", "High"}


def clean_strategy(x):
    """The morning strategy review: notes for named agents (what to lead with today) and forecasts, which Wall Street shows
    apart from verified data as opinion. Text only: no links, numbers or names are taken on trust from it anywhere else."""
    if not isinstance(x, dict):
        return None
    txt = lambda v, n: re.sub(r"\s+", " ", str(v or "")).strip()[:n]
    notes, fc = [], []
    for n in (x.get("notes") or [])[:20] if isinstance(x.get("notes"), list) else []:
        if isinstance(n, dict) and n.get("dept") in AGENT_IDS and txt(n.get("t"), 200):
            notes.append({"dept": n["dept"], "t": txt(n.get("t"), 200), "d": txt(n.get("d"), 300)})
    for f in (x.get("forecast") or [])[:6] if isinstance(x.get("forecast"), list) else []:
        if isinstance(f, dict) and txt(f.get("t"), 200):
            fc.append({"t": txt(f.get("t"), 200), "d": txt(f.get("d"), 300), "horizon": txt(f.get("horizon"), 40), "conf": f.get("conf") if f.get("conf") in CONF else ""})
    if not notes and not fc:
        return None
    return {"date": txt(x.get("date"), 40), "notes": notes, "forecast": fc}


FIELDS = {"co": 120, "name": 80, "title": 80, "email": 120, "phone": 30, "web": 200, "seg": 80, "src": 300, "notes": 400}
MAX = 60


def clean(p):
    if not isinstance(p, dict):
        return None
    o = {k: str(p.get(k) or "").strip()[:n] for k, n in FIELDS.items()}
    if not o["co"]:
        return None
    if o["email"] and not re.match(r"^[^@\s]+@[^@\s]+\.[a-z]{2,}$", o["email"], re.I):
        o["email"] = ""
    o["email"] = o["email"].lower()
    if o["web"] and not re.match(r"^https?://", o["web"], re.I):
        o["web"] = "https://" + o["web"].lstrip("/")
    if o["web"] and not re.match(r"^https?://[a-z0-9.-]+\.[a-z]{2,}", o["web"], re.I):
        o["web"] = ""
    if not re.match(r"^https://", o["src"]):
        return None                      # every prospect links to where it was found
    d = re.sub(r"\D", "", o["phone"])
    if len(d) == 11 and d[0] == "1":
        d = d[1:]
    o["phone"] = "(%s) %s-%s" % (d[:3], d[3:6], d[6:]) if len(d) == 10 else ""
    if not (o["email"] or o["phone"] or o["web"]):
        return None
    return o


def keys(p):
    dom = re.sub(r"^www\.", "", re.sub(r"^https?://", "", (p.get("web") or "").lower())).split("/")[0]
    d = re.sub(r"\D", "", p.get("phone") or "")[-10:]
    out = set()
    if dom and not re.match(r"^(facebook|instagram|linkedin|yelp|google)\.", dom):
        out.add("w:" + dom)
    if len(d) == 10:
        out.add("p:" + d)
    if p.get("email"):
        out.add("e:" + p["email"].lower())
    if p.get("co"):
        out.add("n:" + re.sub(r"[^a-z0-9]", "", (p["co"] + "|" + (p.get("name") or "")).lower()))
    return out


def fs_val(v):
    if isinstance(v, bool):
        return {"booleanValue": v}
    if isinstance(v, int):
        return {"integerValue": str(v)}
    if isinstance(v, list):
        return {"arrayValue": {"values": [fs_val(x) for x in v]}}
    if isinstance(v, dict):
        return {"mapValue": {"fields": {k: fs_val(x) for k, x in v.items()}}}
    return {"stringValue": str(v)}


def un_val(v):
    if "stringValue" in v:
        return v["stringValue"]
    if "integerValue" in v:
        return int(v["integerValue"])
    if "doubleValue" in v:
        return float(v["doubleValue"])
    if "booleanValue" in v:
        return v["booleanValue"]
    if "arrayValue" in v:
        return [un_val(x) for x in v["arrayValue"].get("values", [])]
    if "mapValue" in v:
        return {k: un_val(x) for k, x in v["mapValue"].get("fields", {}).items()}
    return None


EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[a-z]{2,}$", re.I)
FREE = re.compile(r"^(gmail|yahoo|hotmail|outlook|icloud|aol|me|live|msn|comcast|verizon)\.")


def ts(v):
    """milliseconds from a number or an ISO time; 0 if neither"""
    if isinstance(v, (int, float)) and v > 1e11:
        return int(v)
    try:
        from datetime import datetime
        return int(datetime.fromisoformat(str(v).replace("Z", "+00:00")).timestamp() * 1000)
    except Exception:
        return 0


def find_pros(pros, email):
    """the prospect an address belongs to: the same address first, else the same company domain (not a free mailbox)"""
    e = email.strip().lower() if isinstance(email, str) else ""
    if not EMAIL.match(e):
        return None
    same = [p for p in pros if (p.get("email") or "").lower() == e]
    if same:
        return same[0]
    dom = e.split("@")[1]
    if FREE.match(dom):
        return None
    for p in pros:
        pd = (p.get("email") or "").lower().split("@")[-1] if p.get("email") else ""
        wd = re.sub(r"^www\.", "", re.sub(r"^https?://", "", (p.get("web") or "").lower())).split("/")[0]
        if dom and (pd == dom or wd == dom):
            return p
    return None


def apply_updates(pros, upd, now):
    """what to change on which prospect (id, patch) and what each agent logs; pure, so it can be tested"""
    out, logs, seen = [], [], set()
    name = lambda p: p.get("co") or p.get("name") or "A prospect"
    hist = lambda p, st, n, at: (p.get("hist") or [])[-39:] + [{"st": st, "at": at, "n": n}]
    for r in (upd.get("replies") or [])[:100]:
        p = find_pros(pros, r.get("email") if isinstance(r, dict) else "")
        if not p or ("r", p["id"]) in seen:
            continue
        seen.add(("r", p["id"]))
        at = ts(r.get("at")) or now
        if p.get("lastReplyAt") and abs(int(p["lastReplyAt"]) - at) < 60000:
            continue                                    # this reply was already applied
        patch = {"lastReplyAt": at, "upd": now}
        if p.get("st") in ("new", "contacted", "lost"):
            patch.update(st="replied", hist=hist(p, "replied", "replied by email", at))
            logs.append(("fu_v", name(p) + " replied by email", "Its follow-ups stopped. Reply from your inbox; move it to Demo booked when you set one.", 1))
        out.append((p["id"], patch)); p.update(patch)
    for b in (upd.get("bounces") or [])[:100]:
        e = b.get("email") if isinstance(b, dict) else b
        e = e.strip().lower() if isinstance(e, str) else ""
        p = next((x for x in pros if (x.get("email") or "").lower() == e and e), None)
        if not p or ("b", p["id"]) in seen:
            continue
        seen.add(("b", p["id"]))
        patch = {"email": "", "badEmail": e, "upd": now}
        logs.append(("msg_v", "An email to " + name(p) + " bounced", "The address was removed so no more emails go to it." + (" Its phone is still on file." if p.get("phone") else " Add a new contact for it."), 0))
        out.append((p["id"], patch)); p.update(patch)
    for ev in (upd.get("events") or [])[:50]:
        if not isinstance(ev, dict):
            continue
        start = ts(ev.get("start"))
        if not start or start < now - 3600000:
            continue
        p = None
        for e in (ev.get("emails") or [])[:20]:
            p = find_pros(pros, e)
            if p:
                break
        if not p or ("e", p["id"]) in seen:
            continue
        seen.add(("e", p["id"]))
        prep = str(ev.get("prep") or "").strip()[:700]
        if p.get("demoAt") == start and (p.get("prep") or "") == prep:
            continue                                    # nothing new
        patch = {"demoAt": start, "demoTitle": str(ev.get("title") or "")[:120], "upd": now}
        if prep:
            patch["prep"] = prep
        if p.get("st") not in ("demo", "trial", "won"):
            patch.update(st="demo", hist=hist(p, "demo", "on your calendar", now))
        logs.append(("cl_v", "Demo with " + name(p) + " is on your calendar", ("Call prep is on the prospect. " if prep else "") + "Open VPEX Closing to see it.", 1))
        out.append((p["id"], patch)); p.update(patch)
    return out, logs


def key_doc(call, base):
    try:
        j = call("GET", base + "/serverKeys/agentsInbox")
        return {k: un_val(v) for k, v in j.get("fields", {}).items()}
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return None
        raise


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if "--key-setup" in sys.argv or "--key-get" in sys.argv:
        import subprocess, tempfile
        tok, proj = os.environ["TOKEN"], os.environ.get("PROJECT", "dovetail-f863c")
        base = "https://firestore.googleapis.com/v1/projects/%s/databases/(default)/documents" % proj
        H = {"Authorization": "Bearer " + tok, "Content-Type": "application/json"}

        def call(method, url, body=None):
            r = urllib.request.Request(url, data=json.dumps(body).encode() if body is not None else None, headers=H, method=method)
            with urllib.request.urlopen(r, timeout=30) as f:
                return json.loads(f.read() or b"{}")
        doc = key_doc(call, base)
        if "--key-get" in sys.argv:
            if not doc or not doc.get("pem"):
                print("No inbox key yet: run this workflow once with k=setup"); sys.exit(1)
            fd = os.open(args[0], os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
            os.write(fd, doc["pem"].encode()); os.close(fd)
            return
        if not doc:
            with tempfile.TemporaryDirectory() as td:
                pk = os.path.join(td, "k.pem")
                subprocess.run(["openssl", "genpkey", "-algorithm", "RSA", "-pkeyopt", "rsa_keygen_bits:3072", "-out", pk], check=True, capture_output=True)
                pub = subprocess.run(["openssl", "pkey", "-in", pk, "-pubout"], check=True, capture_output=True).stdout.decode()
                doc = {"pem": open(pk).read(), "pub": pub, "at": int(time.time() * 1000)}
            call("PATCH", base + "/serverKeys/agentsInbox", {"fields": {k: fs_val(v) for k, v in doc.items()}})
            print("Made a new inbox key pair.")
        print("PUBLIC KEY (goes in tools/agents_inbox_pub.pem):")
        print(doc["pub"])
        return
    check = "--check" in sys.argv
    msg = json.load(open(args[0]))
    if not isinstance(msg, dict):
        print("Not a message"); sys.exit(1)
    raw = msg.get("prospects") or []
    upd = msg.get("updates") if isinstance(msg.get("updates"), dict) else {}
    strat = clean_strategy(msg.get("strategy"))
    if "strategy" in msg and not strat:
        print("The strategy review has no usable notes or forecasts"); sys.exit(1)
    if not isinstance(raw, list) or (not raw and not upd and "prospects" not in msg and not strat):
        print("Nothing in the message: send prospects, updates and/or a strategy review"); sys.exit(1)
    if strat:
        print("Strategy review: %d notes, %d forecasts" % (len(strat["notes"]), len(strat["forecast"])))
    got = [c for c in (clean(p) for p in raw[:MAX]) if c]
    print("Message: %d prospects, %d usable; %d replies, %d bounces, %d calendar events" % (len(raw), len(got), len(upd.get("replies") or []), len(upd.get("bounces") or []), len(upd.get("events") or [])))
    if check:
        return
    tok, proj = os.environ["TOKEN"], os.environ.get("PROJECT", "dovetail-f863c")
    base = "https://firestore.googleapis.com/v1/projects/%s/databases/(default)/documents" % proj
    H = {"Authorization": "Bearer " + tok, "Content-Type": "application/json"}

    def call(method, url, body=None):
        r = urllib.request.Request(url, data=json.dumps(body).encode() if body is not None else None, headers=H, method=method)
        with urllib.request.urlopen(r, timeout=30) as f:
            return json.loads(f.read() or b"{}")

    have, page, pros = set(), "", []
    while True:
        q = base + "/agents/prospects/items?pageSize=300" + ("&pageToken=" + page if page else "")
        j = call("GET", q)
        for d in j.get("documents", []):
            f = d.get("fields", {})
            rec = {k: un_val(f[k]) for k in f}
            rec["id"] = d["name"].rsplit("/", 1)[-1]
            pros.append(rec)
            have |= keys({k: rec.get(k) or "" for k in ("co", "name", "web", "phone", "email")})
        page = j.get("nextPageToken", "")
        if not page:
            break
    now, added = int(time.time() * 1000), 0
    changes, logs = apply_updates(pros, upd, now)
    for pid, patch in changes:
        mask = "&".join("updateMask.fieldPaths=" + k for k in patch)
        call("PATCH", base + "/agents/prospects/items/" + pid + "?" + mask, {"fields": {k: fs_val(v) for k, v in patch.items()}})
    for i, (agent, t, d, n) in enumerate(logs):
        call("POST", base + "/agents/log/items", {"fields": {k: fs_val(v) for k, v in {"agent": agent, "w": 1, "n": n, "at": now + i, "t": t[:200], "d": d[:400]}.items()}})
    if strat:
        call("PATCH", base + "/agents/strategy/items/latest", {"fields": {k: fs_val(v) for k, v in dict(strat, at=now).items()}})
        call("POST", base + "/agents/log/items", {"fields": {k: fs_val(v) for k, v in {"agent": "dir", "n": 0, "at": now + 999,
            "t": "Morning strategy review: %d note%s, %d forecast%s" % (len(strat["notes"]), "" if len(strat["notes"]) == 1 else "s", len(strat["forecast"]), "" if len(strat["forecast"]) == 1 else "s"),
            "d": "From the daily Claude review. Notes are in each agent's panel; forecasts are on Wall Street, labeled as opinion."}.items()}})
    if not raw:
        print("Updated %d prospects" % len(changes))
        return
    for i, p in enumerate(got):
        k = keys(p)
        if p.get("email") and any((x.get("badEmail") or "") == p["email"] for x in pros):
            continue
        if k & have:
            continue
        have |= k
        rec = dict(p, st="new", at=now + i, by="research", hist=[{"st": "new", "at": now, "n": "found by the daily Claude research run"}])
        call("POST", base + "/agents/prospects/items", {"fields": {k2: fs_val(v) for k2, v in rec.items()}})
        added += 1
    note = str(msg.get("note") or "")[:300]
    call("POST", base + "/agents/log/items", {"fields": {k: fs_val(v) for k, v in {
        "agent": "lg_v", "w": 1, "at": now, "n": 1 if added else 0,
        "t": ("Research run added %d prospect%s" % (added, "" if added == 1 else "s")) if added else "Research run: nothing new to add",
        "d": ((note + " ") if note else "") + "%d researched, %d already on your list or incomplete." % (len(raw), len(raw) - added)}.items()}})
    print("Added %d, skipped %d; updated %d" % (added, len(raw) - added, len(changes)))


if __name__ == "__main__":
    main()
