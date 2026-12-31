"""Reads the monthly office sheet (entries table, kharcha block, settlement block) from an .xlsx file."""
import ast, datetime as dt, io, operator, re, calendar
from openpyxl import load_workbook

OPS = {ast.Add: operator.add, ast.Sub: operator.sub, ast.Mult: operator.mul, ast.Div: operator.truediv}
MONTHS = {m: i for i, m in enumerate("JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split(), 1)}
HM = {"ID": "cid", "CUSTOMER NAME": "cust", "VEHICLE NO": "veh", "ASSET": "asset", "COMPANY": "comp", "STM/OOY": "type", "RECIPT AMT": "rec",
      "RECEIPT AMT": "rec", "TOTAL AMT": "total", "EXTRA": "extra", "LTP OFFICE DEPOSITED": "ltp", "DEPOSITOR NAME": "dep",
      "RECIPIENT NAME": "rcp", "PENDING/CLOSED": "closed", "REMARK": "remark"}

def _ev(n):
    if isinstance(n, ast.Expression): return _ev(n.body)
    if isinstance(n, ast.Constant) and isinstance(n.value, (int, float)): return n.value
    if isinstance(n, ast.UnaryOp) and isinstance(n.op, (ast.UAdd, ast.USub)): return _ev(n.operand) * (-1 if isinstance(n.op, ast.USub) else 1)
    if isinstance(n, ast.BinOp) and type(n.op) in OPS: return OPS[type(n.op)](_ev(n.left), _ev(n.right))
    raise ValueError("unsafe")

def num(v):
    """number, or an arithmetic-only formula like =18000+32000 -> float; anything else -> None"""
    if isinstance(v, bool): return None
    if isinstance(v, (int, float)): return float(v)
    if isinstance(v, str):
        t = v.strip().lstrip("=").replace(",", "")
        if t and re.fullmatch(r"[0-9+\-*/(). ]+", t):
            try: return float(_ev(ast.parse(t, mode="eval")))
            except Exception: return None
    return None

norm = lambda v: re.sub(r"\s+", " ", str(v or "")).strip().upper()
def txt(v):
    if isinstance(v, float) and v.is_integer(): return str(int(v))
    return str(v if v is not None else "").strip()
def dstr(v):
    if isinstance(v, dt.datetime): return v.date().isoformat()
    if isinstance(v, dt.date): return v.isoformat()
    if isinstance(v, str):
        for f in ("%d-%m-%Y", "%d/%m/%Y", "%Y-%m-%d", "%d-%b-%Y", "%d %b %Y"):
            try: return dt.datetime.strptime(v.strip(), f).date().isoformat()
            except ValueError: pass
    return ""

def parse(data):
    wv = load_workbook(io.BytesIO(data), data_only=True); wf = load_workbook(io.BytesIO(data))
    sv, sf = wv.worksheets[0], wf.worksheets[0]; warn = []
    if len(wv.worksheets) > 1: warn.append(f'Only the first sheet ("{sv.title}") was read.')
    def raw(r, c):
        v = sv.cell(r, c).value
        if v is None:
            f = sf.cell(r, c).value
            if isinstance(f, str) and f.startswith("="): v = num(f)
        return v
    # ----- period (month) from the title, e.g. "GHUWARA OFFICE NOV-2026"
    period = None
    for m in re.finditer(r"\b([A-Z]{3})[A-Z]*[\s-]+(\d{4})\b", norm(sv["A1"].value)):
        if m.group(1) in MONTHS: period = f"{m.group(2)}-{MONTHS[m.group(1)]:02d}"; break
    # ----- entries table
    entries, hr, cm = [], None, {}
    for r in range(1, min(sv.max_row, 20) + 1):
        if "CUSTOMER NAME" in [norm(sv.cell(r, c).value) for c in range(1, sv.max_column + 1)]: hr = r; break
    if not hr: raise ValueError("Could not find the entries table (a header row with CUSTOMER NAME)")
    dates = 0
    for c in range(1, sv.max_column + 1):
        h = norm(sv.cell(hr, c).value)
        if h == "DATE": cm["date" if dates == 0 else "depDate"] = c; dates += 1
        elif h in HM: cm[HM[h]] = c
    for r in range(hr + 1, sv.max_row + 1):
        cust = txt(raw(r, cm["cust"]))
        if norm(cust).startswith("TOTAL"): break
        if not cust: continue
        g = lambda k: raw(r, cm[k]) if k in cm else None
        rec = num(g("rec")) or 0.0; tot = num(g("total"))
        if tot is None: tot = rec + (num(g("extra")) or 0.0)
        extra = round(tot - rec, 2)
        if extra < 0: warn.append(f"Row {r} ({cust}): total is less than receipt, extra set to 0"); extra = 0.0
        d = dstr(g("date"))
        if not d: warn.append(f"Row {r} ({cust}): date missing or unreadable")
        entries.append({"cid": txt(g("cid")), "cust": cust, "veh": txt(g("veh")), "asset": txt(g("asset")), "comp": txt(g("comp")), "type": txt(g("type")),
                        "date": d, "rec": rec, "extra": extra, "ltp": num(g("ltp")) or 0.0, "depDate": dstr(g("depDate")), "dep": txt(g("dep")),
                        "rcp": txt(g("rcp")), "remark": " · ".join(x for x in (txt(g("remark")), txt(g("closed"))) if x)})
    if not period:
        ms = [e["date"][:7] for e in entries if e["date"]]
        period = max(set(ms), key=ms.count) if ms else dt.date.today().strftime("%Y-%m")
        warn.append(f"Month not found in the title; using {period}")
    y, mo = map(int, period.split("-")); pend = dt.date(y, mo, calendar.monthrange(y, mo)[1]).isoformat()
    # ----- kharcha (expenses) block: date | amount | (gap) | name
    expenses, anchors = [], {}
    for row in sv.iter_rows():
        for c in row:
            t = norm(c.value)
            if t == "KHARCHA": anchors["K"] = c
            elif t == "TOTAL (A)": anchors["A"] = c
            elif t == "TOTAL (B)": anchors["B"] = c
            elif t.startswith("PROFIT") and "%" in t: anchors["P"] = c
            elif t.startswith("TOTAL C"): anchors["C"] = c
            elif t == "BANKING PENDING": anchors["BANK"] = c
            elif t == "TOTAL ADVANCE": anchors["ADV"] = c
            elif t.startswith("FINAL BIL"): anchors["F"] = c
    if "K" in anchors:
        k = anchors["K"]; last = pend
        for r in range(k.row + 1, sv.max_row + 1):
            d = dstr(raw(r, k.column))
            if d: last = d
            amt, lab = num(raw(r, k.column + 1)), txt(raw(r, k.column + 3))
            if amt and amt > 0 and lab: expenses.append({"label": lab, "amt": amt, "date": last})
    else: warn.append("No kharcha (expenses) block found")
    # ----- settlement block
    others, share, sheet_final = [], None, None
    def item(sec, lab, r, ac):
        f = sf.cell(r, ac).value; amt = num(raw(r, ac))
        rem = "Sheet formula " + f if isinstance(f, str) and f.startswith("=") and num(f) is not None and not re.fullmatch(r"=?\s*[\d.]+\s*", f) else ""
        return {"section": sec, "label": lab, "amt": amt, "period": period, "remark": rem}
    def up(sec):
        a = anchors[sec]; r = a.row - 1; out = []
        while r >= 1 and txt(sv.cell(r, a.column).value):
            amt = num(raw(r, a.column - 1))
            if amt and amt > 0: out.append(item(sec, txt(sv.cell(r, a.column).value), r, a.column - 1))
            r -= 1
        return out[::-1]
    for sec in ("A", "B"):
        if sec in anchors: others += up(sec)
        else: warn.append(f"Settlement: TOTAL ({sec}) not found")
    if "P" in anchors:
        p = anchors["P"]; m = re.search(r"(\d+(?:\.\d+)?)\s*%", str(p.value)); share = float(m.group(1)) if m else None
        end = anchors["C"].row if "C" in anchors else p.row + 1
        for r in range(p.row + 1, end):
            lab, amt = txt(sv.cell(r, p.column).value), num(raw(r, p.column - 1))
            if lab and amt and amt > 0: others.append(item("C", lab, r, p.column - 1))
    for sec in ("BANK", "ADV"):
        if sec in anchors:
            a = anchors[sec]; amt = num(raw(a.row, a.column - 1))
            if amt and amt > 0: others.append(item(sec, txt(a.value), a.row, a.column - 1))
    if "F" in anchors: sheet_final = num(raw(anchors["F"].row, anchors["F"].column - 1))
    return {"period": period, "entries": entries, "expenses": expenses, "others": others, "share": share, "sheet_final": sheet_final, "warnings": warn}
