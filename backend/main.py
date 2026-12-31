"""Office Ledger backend: FastAPI + SQLite. All rules are enforced here, not in the browser."""
import hashlib, json, math, re, secrets, sqlite3, threading, time, datetime as dt
from contextlib import contextmanager
from pathlib import Path
from fastapi import Depends, FastAPI, File, Header, HTTPException, UploadFile
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
import excel_import
from calc import KEYS, SECTIONS, settle

BASE = Path(__file__).parent
DATA = BASE / "data"; BK = DATA / "backups"; BK.mkdir(parents=True, exist_ok=True)
DBF = DATA / "ledger.db"; DIST = BASE.parent / "frontend" / "dist"
SESSION_SECS = 12 * 3600
NAMES = {"entries": "entry", "expenses": "expense", "offices": "office", "users": "user", "others": "settlement item"}

@contextmanager
def db():
    c = sqlite3.connect(DBF, timeout=15); c.row_factory = sqlite3.Row
    try:
        yield c; c.commit()
    finally:
        c.close()

with db() as _c:
    _c.execute("PRAGMA journal_mode=WAL")
    _c.execute("CREATE TABLE IF NOT EXISTS docs(coll TEXT, id TEXT, data TEXT NOT NULL, PRIMARY KEY(coll,id))")
    _c.execute("CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY, uid TEXT, exp REAL)")

now = lambda: int(time.time() * 1000)
nid = lambda: secrets.token_hex(6)
def rows(c, coll): return [{"id": r["id"], **json.loads(r["data"])} for r in c.execute("SELECT id,data FROM docs WHERE coll=?", (coll,))]
def get(c, coll, i):
    r = c.execute("SELECT data FROM docs WHERE coll=? AND id=?", (coll, i)).fetchone()
    return json.loads(r["data"]) if r else None
def put(c, coll, i, d): c.execute("INSERT OR REPLACE INTO docs VALUES(?,?,?)", (coll, i, json.dumps(d)))
def phash(p, salt=None):
    salt = salt or secrets.token_hex(16)
    return salt + "$" + hashlib.pbkdf2_hmac("sha256", p.encode(), bytes.fromhex(salt), 200_000).hex()
def pcheck(p, stored): return secrets.compare_digest(phash(p, stored.split("$")[0]), stored)
def new_code():
    s = "".join(secrets.choice("ABCDEFGHJKLMNPQRSTUVWXYZ23456789") for _ in range(12))
    return "-".join(s[i:i + 4] for i in (0, 4, 8))
pub = lambda x: {k: v for k, v in x.items() if k not in ("pw", "rc")}

def allowed(c, u):
    return {o["id"] for o in rows(c, "offices") if u["role"] == "admin" or (o.get("active") is not False and (u.get("access") is None or o["id"] in u["access"]))}

def log(c, u, act, coll, d):
    if coll == "entries": t = f"{d.get('cust')} · ₹{d['rec'] + d['extra']:,.0f}"
    elif coll == "expenses": t = f"{d['label']} · ₹{d['amt']:,.0f}"
    elif coll == "others": t = f"{d['label']} ({d['section']}) · ₹{d['amt']:,.0f}"
    else: t = d.get("name", "")
    if coll in ("entries", "expenses", "others"): t += " · " + (get(c, "offices", d.get("office")) or {}).get("name", "")
    put(c, "audit", nid(), {"at": now(), "uid": u["id"], "uname": u["name"], "text": f"{act} {NAMES[coll]} · {t}"})

# ---------- auth ----------
def auth(authorization: str = Header(None)):
    if not authorization or not authorization.startswith("Bearer "): raise HTTPException(401, "Not signed in")
    th = hashlib.sha256(authorization[7:].encode()).hexdigest()
    with db() as c:
        s = c.execute("SELECT uid,exp FROM sessions WHERE token_hash=?", (th,)).fetchone()
        u = s and get(c, "users", s["uid"])
    if not s or s["exp"] < time.time() or not u or u.get("active") is False: raise HTTPException(401, "Session expired")
    return {"id": s["uid"], **u}
def admin_only(u=Depends(auth)):
    if u["role"] != "admin": raise HTTPException(403, "Admin only")
    return u
def session(c, uid):
    t = secrets.token_urlsafe(32)
    c.execute("DELETE FROM sessions WHERE exp<?", (time.time(),))
    c.execute("INSERT INTO sessions VALUES(?,?,?)", (hashlib.sha256(t.encode()).hexdigest(), uid, time.time() + SESSION_SECS))
    return t
fails = {}
def throttle(un):
    fails[un] = [x for x in fails.get(un, []) if x > time.time() - 300]
    if len(fails[un]) >= 5: raise HTTPException(429, "Too many attempts. Try again in 5 minutes.")
def sign_in(c, uid, x):
    put(c, "logins", nid(), {"uid": uid, "name": x["name"], "role": x["role"], "at": now()})
    return session(c, uid)

app = FastAPI(title="Office Ledger")
class SetupIn(BaseModel): name: str = ""; username: str; password: str
class LoginIn(BaseModel): username: str; password: str
class RecoverIn(BaseModel): username: str; code: str; password: str
class UserIn(BaseModel): name: str; username: str; password: str; role: str = "user"
class PwIn(BaseModel): password: str

def check_new(un, pw):
    if not re.fullmatch(r"[a-z0-9._-]{3,30}", un): raise HTTPException(400, "Username: 3-30 letters, numbers, . _ -")
    if len(pw) < 6: raise HTTPException(400, "Password must be at least 6 characters")

@app.get("/api/status")
def status():
    with db() as c: return {"need_setup": not rows(c, "users")}

@app.post("/api/setup")
def setup(b: SetupIn):
    un = b.username.strip().lower(); check_new(un, b.password)
    with db() as c:
        if rows(c, "users"): raise HTTPException(400, "Already set up")
        rc = new_code(); i = nid()
        d = {"name": b.name.strip() or un, "username": un, "pw": phash(b.password), "rc": phash(rc), "role": "admin", "active": True, "access": None, "createdAt": now()}
        put(c, "users", i, d)
        return {"token": sign_in(c, i, d), "id": i, "recovery": rc}

@app.post("/api/login")
def login(b: LoginIn):
    un = b.username.strip().lower(); throttle(un)
    with db() as c:
        x = next((x for x in rows(c, "users") if x["username"] == un), None)
        if not x or not pcheck(b.password, x["pw"]):
            fails.setdefault(un, []).append(time.time()); raise HTTPException(401, "Invalid username or password")
        if x.get("active") is False: raise HTTPException(403, "This account is disabled. Contact admin.")
        fails.pop(un, None)
        return {"token": sign_in(c, x["id"], x), "id": x["id"]}

@app.post("/api/recover")
def recover(b: RecoverIn):
    un = b.username.strip().lower(); throttle(un)
    if len(b.password) < 6: raise HTTPException(400, "New password must be at least 6 characters")
    with db() as c:
        x = next((x for x in rows(c, "users") if x["username"] == un and x["role"] == "admin" and x.get("rc")), None)
        if not x or not pcheck(b.code.strip().upper(), x["rc"]):
            fails.setdefault(un, []).append(time.time()); raise HTTPException(400, "Username or recovery code is incorrect")
        rc = new_code(); i = x["id"]; d = {k: v for k, v in x.items() if k != "id"}
        d["pw"] = phash(b.password); d["rc"] = phash(rc); put(c, "users", i, d)
        c.execute("DELETE FROM sessions WHERE uid=?", (i,)); fails.pop(un, None)
        return {"token": sign_in(c, i, d), "id": i, "recovery": rc}

@app.post("/api/logout")
def logout(authorization: str = Header(None)):
    if authorization:
        with db() as c: c.execute("DELETE FROM sessions WHERE token_hash=?", (hashlib.sha256(authorization[7:].encode()).hexdigest(),))
    return {"ok": True}

@app.post("/api/me/recovery")
def my_recovery(u=Depends(admin_only)):
    rc = new_code()
    with db() as c:
        d = get(c, "users", u["id"]); d["rc"] = phash(rc); put(c, "users", u["id"], d)
    return {"recovery": rc}

# ---------- data ----------
@app.get("/api/data")
def data(u=Depends(auth)):
    adm = u["role"] == "admin"
    with db() as c:
        ids = allowed(c, u)
        top = lambda coll, n: sorted(rows(c, coll), key=lambda x: -x["at"])[:n] if adm else []
        return {"offices": [o for o in rows(c, "offices") if o["id"] in ids],
                "entries": [e for e in rows(c, "entries") if e["office"] in ids],
                "expenses": [e for e in rows(c, "expenses") if e["office"] in ids],
                "others": [e for e in rows(c, "others") if e["office"] in ids],
                "users": [pub(x) for x in rows(c, "users")] if adm else [pub({"id": u["id"], **get(c, "users", u["id"])})],
                "logins": top("logins", 300), "audit": top("audit", 200)}

def clean_office(b, new):
    d = {}
    if new or "name" in b:
        n = str(b.get("name") or "").strip()[:80]
        if not n: raise HTTPException(400, "Office name is required")
        d["name"] = n
    if "share" in b:
        try: sh = float(b["share"])
        except (TypeError, ValueError): raise HTTPException(400, "Profit share must be a number")
        if not 0 <= sh <= 100: raise HTTPException(400, "Profit share must be between 0 and 100")
        d["share"] = round(sh, 2)
    if new: d["active"] = True
    elif "active" in b: d["active"] = bool(b["active"])
    return d
def money(v):
    try: x = float(v or 0)
    except (TypeError, ValueError): raise HTTPException(400, "Invalid amount")
    if not math.isfinite(x) or x < 0 or x > 1e9: raise HTTPException(400, "Amounts must be zero or more")
    return round(x, 2)
def dte(v):
    v = str(v or "")
    if v and not re.fullmatch(r"\d{4}-\d{2}-\d{2}", v): raise HTTPException(400, "Invalid date")
    return v
TXT = ["cid", "cust", "veh", "asset", "comp", "type", "date", "status", "depDate", "dep", "rcp", "remark"]
def clean(coll, b):
    s = lambda k: str(b.get(k) or "").strip()[:200]
    if coll == "entries":
        d = {k: s(k) for k in TXT}
        if not d["cust"]: raise HTTPException(400, "Customer name is required")
        if d["status"] not in ("DONE", "PENDING"): d["status"] = "PENDING"
        d["date"], d["depDate"] = dte(d["date"]), dte(d["depDate"])
        for k in ("rec", "extra", "ltp"): d[k] = money(b.get(k))
        d["status"] = "DONE" if round(d["rec"] + d["extra"] - d["ltp"], 2) == 0 else "PENDING"  # same rule as the sheet
        return d
    if coll == "others":
        d = {"section": s("section"), "label": s("label"), "amt": money(b.get("amt")), "period": s("period"), "remark": s("remark")}
        if d["section"] not in SECTIONS: raise HTTPException(400, "Choose a valid section")
        if not re.fullmatch(r"\d{4}-(0[1-9]|1[0-2])", d["period"]): raise HTTPException(400, "Choose a valid month")
        if not d["label"] or d["amt"] <= 0: raise HTTPException(400, "A name and an amount above 0 are required")
        return d
    d = {"label": s("label"), "amt": money(b.get("amt")), "date": dte(s("date"))}
    if not d["label"] or d["amt"] <= 0: raise HTTPException(400, "Expense name and an amount above 0 are required")
    return d
def chk(coll):
    if coll not in ("entries", "expenses", "offices", "others"): raise HTTPException(404, "Unknown")
def guard(c, u, old):
    if old["office"] not in allowed(c, u) or (u["role"] != "admin" and old.get("uid") != u["id"]): raise HTTPException(403, "Not allowed")

@app.post("/api/c/{coll}")
def add(coll: str, body: dict, u=Depends(auth)):
    chk(coll)
    with db() as c:
        if coll == "offices":
            if u["role"] != "admin": raise HTTPException(403, "Admin only")
            d = clean_office(body, True)
        else:
            oid = body.get("office")
            if oid not in allowed(c, u): raise HTTPException(403, "No access to this office")
            d = {**clean(coll, body), "office": oid, "uid": u["id"], "uname": u["name"]}
        d["createdAt"] = d["updatedAt"] = now(); i = nid()
        put(c, coll, i, d); log(c, u, "Added", coll, d); return {"id": i}

@app.patch("/api/c/{coll}/{i}")
def upd(coll: str, i: str, body: dict, u=Depends(auth)):
    chk(coll)
    with db() as c:
        old = get(c, coll, i)
        if not old: raise HTTPException(404, "Not found")
        if coll == "offices":
            if u["role"] != "admin": raise HTTPException(403, "Admin only")
            new = {**old, **clean_office(body, False)}
        else:
            guard(c, u, old); new = {**old, **clean(coll, body), "updatedAt": now()}
        put(c, coll, i, new); log(c, u, "Edited", coll, new); return {"ok": True}

@app.delete("/api/c/{coll}/{i}")
def rem(coll: str, i: str, u=Depends(auth)):
    chk(coll)
    with db() as c:
        old = get(c, coll, i)
        if not old: raise HTTPException(404, "Not found")
        if coll == "offices": raise HTTPException(403, "Offices cannot be deleted; hide them instead")
        guard(c, u, old); c.execute("DELETE FROM docs WHERE coll=? AND id=?", (coll, i)); log(c, u, "Deleted", coll, old); return {"ok": True}

@app.get("/api/settlement")
def settlement(office: str = "all", period_from: str = "", period_to: str = "", u=Depends(auth)):
    with db() as c:
        ids = allowed(c, u); items = rows(c, "others"); out = []
        for o in rows(c, "offices"):
            if o["id"] not in ids or office not in ("all", o["id"]): continue
            its = [i for i in items if i["office"] == o["id"] and (not period_from or i["period"] >= period_from) and (not period_to or i["period"] <= period_to)]
            if its: out.append({"office": o["id"], "name": o["name"], **settle(its, o.get("share", 50))})
    return {"by_office": out, "total": {k: round(sum(x[k] for x in out), 2) for k in KEYS}}

@app.post("/api/import/excel")
async def import_excel(office: str, commit: bool = False, file: UploadFile = File(...), u=Depends(admin_only)):
    if not (file.filename or "").lower().endswith(".xlsx"): raise HTTPException(400, "Please upload an .xlsx file")
    blob = await file.read()
    if len(blob) > 5_000_000: raise HTTPException(400, "File too large (max 5 MB)")
    try: P = excel_import.parse(blob)
    except Exception as e: raise HTTPException(400, f"Could not read this Excel file: {e}")
    keys = {"entries": lambda d: (d["cid"], d["date"], d["cust"].lower(), d["rec"]), "expenses": lambda d: (d["date"], d["label"].lower(), d["amt"]),
            "others": lambda d: (d["period"], d["section"], d["label"].lower(), d["amt"])}
    with db() as c:
        off = get(c, "offices", office)
        if not off: raise HTTPException(404, "Office not found")
        new = {k: [] for k in keys}; dup = {k: 0 for k in keys}; warn = list(P["warnings"]); cleaned = {k: [] for k in keys}
        for coll, key in keys.items():
            seen = {key(x) for x in rows(c, coll) if x["office"] == office}
            for r in P[coll]:
                try: d = clean(coll, r)
                except HTTPException as e: warn.append(f"Skipped {NAMES[coll]} '{r.get('cust') or r.get('label')}': {e.detail}"); continue
                cleaned[coll].append(d)
                if key(d) in seen: dup[coll] += 1; continue
                seen.add(key(d)); new[coll].append(d)
        share = P["share"] if P["share"] is not None else off.get("share", 50)
        st = settle(cleaned["others"], share) if cleaned["others"] else None
        if st and P["sheet_final"] is not None and abs(st["final_payout"] - P["sheet_final"]) > 0.01:
            warn.append(f"Final payout calculated {st['final_payout']:,.2f} differs from the sheet value {P['sheet_final']:,.2f}")
        E = cleaned["entries"]; tot = lambda k: round(sum(x[k] for x in E), 2)
        totals = {"rec": tot("rec"), "extra": tot("extra"), "total": round(tot("rec") + tot("extra"), 2), "ltp": tot("ltp"),
                  "has": round(tot("rec") + tot("extra") - tot("ltp"), 2), "expenses": round(sum(x["amt"] for x in cleaned["expenses"]), 2)}
        if commit:
            for coll in new:
                for d in new[coll]: put(c, coll, nid(), {**d, "office": office, "uid": u["id"], "uname": u["name"], "createdAt": now(), "updatedAt": now()})
            if P["share"] is not None: off["share"] = P["share"]; put(c, "offices", office, off)
            put(c, "audit", nid(), {"at": now(), "uid": u["id"], "uname": u["name"], "text": f"Imported Excel · {off['name']} · {P['period']} · " + ", ".join(f"{len(v)} {k}" for k, v in new.items())})
    return {"imported": commit, "period": P["period"], "share": share, "new": {k: len(v) for k, v in new.items()}, "dups": dup, "totals": totals,
            "settlement": st, "sheet_final": P["sheet_final"], "warnings": warn}

# ---------- users (admin) ----------
@app.post("/api/users")
def mk_user(b: UserIn, u=Depends(admin_only)):
    un = b.username.strip().lower(); check_new(un, b.password)
    if not b.name.strip(): raise HTTPException(400, "Name is required")
    with db() as c:
        if any(x["username"] == un for x in rows(c, "users")): raise HTTPException(400, "Username already exists")
        role = "admin" if b.role == "admin" else "user"; rc = new_code() if role == "admin" else None
        d = {"name": b.name.strip(), "username": un, "pw": phash(b.password), "role": role, "active": True, "access": None, "createdAt": now()}
        if rc: d["rc"] = phash(rc)
        i = nid(); put(c, "users", i, d); log(c, u, "Added", "users", d); return {"id": i, "recovery": rc}

@app.patch("/api/users/{i}")
def patch_user(i: str, body: dict, u=Depends(admin_only)):
    with db() as c:
        x = get(c, "users", i)
        if not x: raise HTTPException(404, "Not found")
        if "active" in body:
            if i == u["id"]: raise HTTPException(400, "You cannot disable your own account")
            x["active"] = bool(body["active"])
            if not x["active"]: c.execute("DELETE FROM sessions WHERE uid=?", (i,))
        if "access" in body:
            a = body["access"]; ids = {o["id"] for o in rows(c, "offices")}
            x["access"] = None if a is None else [k for k in a if k in ids]
        if "name" in body and str(body["name"]).strip(): x["name"] = str(body["name"]).strip()
        put(c, "users", i, x); log(c, u, "Edited", "users", x); return {"ok": True}

@app.delete("/api/users/{i}")
def del_user(i: str, u=Depends(admin_only)):
    if i == u["id"]: raise HTTPException(400, "You cannot delete your own account")
    with db() as c:
        x = get(c, "users", i)
        if not x: raise HTTPException(404, "Not found")
        c.execute("DELETE FROM docs WHERE coll='users' AND id=?", (i,)); c.execute("DELETE FROM sessions WHERE uid=?", (i,)); log(c, u, "Deleted", "users", x); return {"ok": True}

@app.post("/api/users/{i}/password")
def reset_pw(i: str, b: PwIn, u=Depends(admin_only)):
    if len(b.password) < 6: raise HTTPException(400, "Password must be at least 6 characters")
    with db() as c:
        x = get(c, "users", i)
        if not x: raise HTTPException(404, "Not found")
        x["pw"] = phash(b.password); put(c, "users", i, x)
        if i != u["id"]: c.execute("DELETE FROM sessions WHERE uid=?", (i,))
        log(c, u, "Reset password of", "users", x); return {"ok": True}

@app.get("/api/export")
def export(u=Depends(admin_only)):
    with db() as c:
        out = {k: rows(c, k) for k in ("offices", "entries", "expenses", "others", "logins", "audit")}
        out["users"] = [pub(x) for x in rows(c, "users")]; out["exported_at"] = dt.datetime.now().isoformat()
    return JSONResponse(out)

# ---------- daily backup of the database file (keeps 30) ----------
def backup_loop():
    while True:
        try:
            f = BK / f"ledger-{dt.date.today()}.db"
            if not f.exists():
                with db() as c: b = sqlite3.connect(f); c.backup(b); b.close()
            for old in sorted(BK.glob("ledger-*.db"))[:-30]: old.unlink()
        except Exception as e: print("backup failed:", e)
        time.sleep(3600)
threading.Thread(target=backup_loop, daemon=True).start()

if DIST.exists(): app.mount("/", StaticFiles(directory=DIST, html=True), name="ui")
