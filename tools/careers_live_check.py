#!/usr/bin/env python3
"""End-to-end check of the live careers page and its function, done the way the page does it.

Loads https://dovetail-f863c.web.app (the page, its fonts), then sends a real application with a
small PDF resume to the careers function from the page's own origin, using the reserved check
address (no phone alert is sent for it). Confirms the application landed in hiring/apps/items with the
referral code and the resume's record, that the resume is in the private file store as an attachment,
that the file store refuses it to someone signed out, and that a web page renamed .pdf is refused. Then opens an
interview link on that application (as Command Center → Message does) and books a time through it.
Everything it made is deleted at the end, even if a step fails. Prints no keys, tokens or personal data.

Needs a Google access token for the project (`gcloud auth print-access-token`). Exits 1 on failure.
"""
import base64, json, os, subprocess, sys, time, urllib.error, urllib.parse, urllib.request

PROJECT = os.environ.get("PROJECT", "dovetail-f863c")
SITE = "https://%s.web.app/" % PROJECT
FN = "https://us-central1-%s.cloudfunctions.net/careers" % PROJECT
BUCKET = os.environ.get("BUCKET", PROJECT + ".firebasestorage.app")
FS = "https://firestore.googleapis.com/v1/projects/%s/databases/(default)/documents" % PROJECT
CHECK_EMAIL = "careers-check@vpexdialer.com"
GT = subprocess.check_output(["gcloud", "auth", "print-access-token"], text=True).strip()
results = []


def http(method, url, body=None, headers=None):
    h = dict(headers or {})
    if isinstance(body, (dict, list)):
        body = json.dumps(body).encode(); h.setdefault("Content-Type", "application/json")
    req = urllib.request.Request(url, data=body, method=method, headers=h)
    try:
        with urllib.request.urlopen(req, timeout=90) as r:
            return r.status, r.read(), {k.lower(): v for k, v in r.headers.items()}
    except urllib.error.HTTPError as e:
        return e.code, e.read(), {k.lower(): v for k, v in e.headers.items()}


def check(name, ok, info=""):
    results.append(ok)
    print(("ok    " if ok else "FAIL  ") + name + ("" if ok or not info else "  (" + str(info)[:200] + ")"))


def find_apps():
    q = {"structuredQuery": {"from": [{"collectionId": "items"}], "where": {"fieldFilter": {"field": {"fieldPath": "email"}, "op": "EQUAL", "value": {"stringValue": CHECK_EMAIL}}}, "limit": 20}}
    s, b, _ = http("POST", FS + "/hiring/apps:runQuery", q, {"Authorization": "Bearer " + GT})
    out = []
    if s == 200:
        for row in json.loads(b or b"[]"):
            d = row.get("document")
            if d: out.append(d)
    return out


def cleanup():
    for d in find_apps():
        f = d.get("fields", {}).get("resumeFile", {}).get("mapValue", {}).get("fields", {})
        path = f.get("path", {}).get("stringValue")
        if path:
            http("DELETE", "https://storage.googleapis.com/storage/v1/b/%s/o/%s" % (BUCKET, urllib.parse.quote(path, safe="")), None, {"Authorization": "Bearer " + GT})
        http("DELETE", "https://firestore.googleapis.com/v1/" + d["name"], None, {"Authorization": "Bearer " + GT})


def post(body):
    last = None
    for i in range(4):                       # a freshly deployed function can answer 503 for a minute
        last = http("POST", FN, body, {"Origin": SITE.rstrip("/"), "Content-Type": "application/json"})
        if last[0] < 500: return last
        time.sleep(15 * (i + 1))
    return last


def fsval(v):
    if isinstance(v, bool): return {"booleanValue": v}
    if isinstance(v, int): return {"integerValue": str(v)}
    if isinstance(v, str): return {"stringValue": v}
    if isinstance(v, list): return {"arrayValue": {"values": [fsval(x) for x in v]}}
    if isinstance(v, dict): return {"mapValue": {"fields": {k: fsval(x) for k, x in v.items()}}}
    raise ValueError(type(v))


def iv_check(doc):
    """The interview link Command Center texts (#iv=<application>.<secret>): times, a wrong key, a booking."""
    app_id = doc["name"].rsplit("/", 1)[1]
    secret = os.urandom(16).hex()
    now = int(time.time() * 1000)
    iv = {"s": secret, "at": now, "exp": now + 3 * 86400000, "tz": "America/New_York", "hrs": [0, 1440], "days": [0, 1, 2, 3, 4, 5, 6], "len": 30,
          "me": "Check", "co": "Check", "role": "Check", "n": 0}
    s, _, _ = http("PATCH", "https://firestore.googleapis.com/v1/" + doc["name"] + "?updateMask.fieldPaths=iv", {"fields": {"iv": fsval(iv)}}, {"Authorization": "Bearer " + GT})
    check("an interview link can be opened on the application", s == 200, s)
    s, b, _ = post({"t": "iv", "k": app_id + "." + secret})
    v = json.loads(b or b"{}") if s == 200 else {}
    slots = v.get("slots") or []
    check("the interview link offers times", s == 200 and len(slots) > 10 and v.get("first") == "Careers", (s, len(slots)))
    check("and tells the page nothing private", CHECK_EMAIL.encode() not in b and b"lastName" not in b and secret.encode() not in b)
    s, _, _ = post({"t": "iv", "k": app_id + "." + "0" * 32})
    check("a wrong interview key gets nothing", s == 404, s)
    s, _, _ = post({"t": "iv", "k": app_id + "." + secret, "at": 123})
    check("a time it didn't offer is refused", s == 409, s)
    if not slots: return
    at = slots[0]
    s, b, _ = post({"t": "iv", "k": app_id + "." + secret, "at": at})
    v = json.loads(b or b"{}") if s == 200 else {}
    check("picking a time books it", s == 200 and v.get("ok") and v.get("picked") == at, (s, b[:120]))
    s, b, _ = http("GET", "https://firestore.googleapis.com/v1/" + doc["name"], None, {"Authorization": "Bearer " + GT})
    f = json.loads(b or b"{}").get("fields", {}) if s == 200 else {}
    st = f.get("status", {}).get("stringValue")
    iv_at = int(f.get("ivAt", {}).get("integerValue", 0) or 0)
    when = f.get("interviewAt", {}).get("stringValue", "")
    check("the application shows Interview scheduled with that time", st == "Interview scheduled" and iv_at == at and len(when) == 16, (st, iv_at == at, when))


def main():
    cleanup()                                 # anything left from an earlier run that stopped halfway
    s, b, h = http("GET", SITE)
    check("careers page is live", s == 200 and b"Careers" in b and b"Staten Island" in b, s)
    s, _, h = http("GET", SITE + "fonts/rhd-900.woff2")
    check("its fonts are served", s == 200 and "font" in h.get("content-type", "") + "woff2", (s, h.get("content-type")))
    s, b, _ = http("GET", SITE + "interview/")
    check("the texted interview link shows its own card", s == 200 and b'og:title" content="Pick a time for your intro call"' in b and b"interview-card.jpg" in b, s)
    s, b, h = http("GET", SITE + "interview-card.jpg")
    s2, b2, h2 = http("GET", SITE + "interview-icon-180.png")
    check("with its picture and icon", s == 200 and "image/jpeg" in h.get("content-type", "") and len(b) > 20000 and s2 == 200 and "image/png" in h2.get("content-type", ""), (s, s2))
    s, _, h = http("OPTIONS", FN, None, {"Origin": SITE.rstrip("/"), "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "content-type"})
    check("the function lets the careers page call it", s in (200, 204) and h.get("access-control-allow-origin") == SITE.rstrip("/"), (s, h.get("access-control-allow-origin")))
    s, _, h = http("OPTIONS", FN, None, {"Origin": "https://example.com", "Access-Control-Request-Method": "POST"})
    check("and nobody else", h.get("access-control-allow-origin") != "https://example.com")
    pdf = b"%PDF-1.4\n% VPEX careers check\n" + b" " * 2000
    d = {"firstName": "Careers", "lastName": "Check", "email": CHECK_EMAIL, "phone": "(555) 010-0000", "city": "", "state": "", "linkedin": "",
         "workSetting": "Remote", "officeLocation": "Anywhere in the U.S.", "schedule": "", "startDate": "", "contactTime": "", "experience": "New to sales",
         "background": [], "recentRole": "", "licenses": [], "education": "", "fitNote": "Automatic check after a deploy. Deleted right away.", "resumeUrl": "",
         "heardFrom": "", "refCode": "CHECK", "campaign": "deploy-check", "utmSource": "", "utmMedium": "", "referrerHost": "", "consent": True}
    s, b, _ = post({"t": "apply", "d": d, "f": {"name": "Check Resume.pdf", "data": base64.b64encode(pdf).decode()}})
    check("an application with a resume is accepted", s == 200, (s, b[:120]))
    s2, _, _ = post({"t": "apply", "d": dict(d, email="x" + CHECK_EMAIL), "f": {"name": "fake.pdf", "data": base64.b64encode(b"<html><script>").decode()}})
    check("a web page renamed .pdf is refused", s2 == 415, s2)
    time.sleep(2)
    apps = find_apps()
    check("it landed in Command Center's applicants", len(apps) == 1, len(apps))
    if apps:
        f = apps[0].get("fields", {})
        sv = lambda k: f.get(k, {}).get("stringValue")
        check("with status New, the code and campaign", sv("status") == "New" and sv("refCode") == "CHECK" and sv("campaign") == "deploy-check", (sv("status"), sv("refCode")))
        rf = f.get("resumeFile", {}).get("mapValue", {}).get("fields", {})
        path = rf.get("path", {}).get("stringValue", "")
        check("with the resume's record", path.startswith("hiring/resumes/") and rf.get("type", {}).get("stringValue") == "application/pdf", path)
        if path:
            s, b, _ = http("GET", "https://storage.googleapis.com/storage/v1/b/%s/o/%s" % (BUCKET, urllib.parse.quote(path, safe="")), None, {"Authorization": "Bearer " + GT})
            meta = json.loads(b or b"{}") if s == 200 else {}
            check("the resume is in the file store, saved as an attachment", s == 200 and int(meta.get("size", 0)) == len(pdf) and "attachment" in meta.get("contentDisposition", ""), s)
            check("it has a private link token for Command Center", bool((meta.get("metadata") or {}).get("firebaseStorageDownloadTokens")))
            s, _, _ = http("GET", "https://firebasestorage.googleapis.com/v0/b/%s/o/%s?alt=media" % (BUCKET, urllib.parse.quote(path, safe="")))
            check("someone signed out can't open it", s in (401, 403), s)
        iv_check(apps[0])
    s, _, _ = post({"t": "visit", "ref": "NOSUCHCODE"})
    check("a link visit answers quietly", s == 204, s)


try:
    main()
except Exception as e:
    check("check ran to the end", False, repr(e))
finally:
    cleanup()
    check("everything it made is deleted", len(find_apps()) == 0)
print("%d of %d checks passed" % (sum(results), len(results)))
sys.exit(0 if all(results) else 1)
