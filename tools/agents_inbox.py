#!/usr/bin/env python3
"""Adds prospects from the daily Claude research run to VPEX Lead Gen (agents/prospects/items).

Runs inside the "VPEX agents inbox" workflow, after the run's message has been decrypted there; the research session
never holds a database key. Checks every field, keeps business contact details only, skips anyone already on the list
(same website, phone, email or company and name), and logs what it added under VPEX Lead Gen. Prints counts only.

  python3 tools/agents_inbox.py in.json            (env: TOKEN = a Google access token, PROJECT)
  python3 tools/agents_inbox.py --check in.json    (validate only, no database)
  python3 tools/agents_inbox.py --key-setup        (first time: make the key pair in the database, print the public half)
  python3 tools/agents_inbox.py --key-get out.pem  (the workflow's copy of the private key, for this run only)
"""
import json, os, re, sys, time, urllib.error, urllib.request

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
    return None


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
    raw = msg.get("prospects") if isinstance(msg, dict) else None
    if not isinstance(raw, list):
        print("No prospects list in the message"); sys.exit(1)
    got = [c for c in (clean(p) for p in raw[:MAX]) if c]
    print("Message: %d prospects, %d usable" % (len(raw), len(got)))
    if check:
        return
    tok, proj = os.environ["TOKEN"], os.environ.get("PROJECT", "dovetail-f863c")
    base = "https://firestore.googleapis.com/v1/projects/%s/databases/(default)/documents" % proj
    H = {"Authorization": "Bearer " + tok, "Content-Type": "application/json"}

    def call(method, url, body=None):
        r = urllib.request.Request(url, data=json.dumps(body).encode() if body is not None else None, headers=H, method=method)
        with urllib.request.urlopen(r, timeout=30) as f:
            return json.loads(f.read() or b"{}")

    have, page = set(), ""
    while True:
        q = base + "/agents/prospects/items?pageSize=300&mask.fieldPaths=co&mask.fieldPaths=name&mask.fieldPaths=web&mask.fieldPaths=phone&mask.fieldPaths=email" + ("&pageToken=" + page if page else "")
        j = call("GET", q)
        for d in j.get("documents", []):
            f = d.get("fields", {})
            have |= keys({k: un_val(f[k]) or "" for k in f})
        page = j.get("nextPageToken", "")
        if not page:
            break
    now, added = int(time.time() * 1000), 0
    for i, p in enumerate(got):
        k = keys(p)
        if k & have:
            continue
        have |= k
        rec = dict(p, st="new", at=now + i, by="research", hist=[{"st": "new", "at": now, "n": "found by the daily Claude research run"}])
        call("POST", base + "/agents/prospects/items", {"fields": {k2: fs_val(v) for k2, v in rec.items()}})
        added += 1
    note = str(msg.get("note") or "")[:300]
    call("POST", base + "/agents/log/items", {"fields": {k: fs_val(v) for k, v in {
        "agent": "lg_v", "w": 1, "at": now,
        "t": ("Research run added %d prospect%s" % (added, "" if added == 1 else "s")) if added else "Research run: nothing new to add",
        "d": ((note + " ") if note else "") + "%d researched, %d already on your list or incomplete." % (len(raw), len(raw) - added)}.items()}})
    print("Added %d, skipped %d" % (added, len(raw) - added))


if __name__ == "__main__":
    main()
