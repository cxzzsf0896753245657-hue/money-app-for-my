#!/usr/bin/env python3
"""讀取 symbols.txt，抓最新股價，寫入 prices.json（只用 Python 標準函式庫）。
prices.json 會另外存每檔近半年每日、更早到 5 年每週的收盤價（h），供 app 的定期定額依扣款日換算。
日期一律用「交易日」，不用執行當天：GitHub 排程常延到隔天凌晨才跑，用執行日會記到錯的日期。
symbols.txt 每行一檔：tw:2330（台股，含上櫃）、us:AAPL（美股）、sg:D05（新加坡股，不用加 .SI）或 fund:A36004（基金，鉅亨網代碼），# 開頭是註解。
抓不到的代號會保留 prices.json 裡上一次的價格；已從 symbols.txt 移除的代號會一併刪掉。"""
import datetime, json, os, re, sys, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TZ = datetime.timezone(datetime.timedelta(hours=8))


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0", "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode("utf-8"))


def num(v):
    try:
        return float(str(v).replace(",", "").strip())
    except (TypeError, ValueError):
        return None


def tw_table():
    out = {}
    try:
        for x in get("https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL"):
            code, p, ch = x.get("Code"), num(x.get("ClosingPrice")), num(x.get("Change"))
            if code and p:
                out[code] = {"p": p, "pv": round(p - ch, 4) if ch is not None else None, "d": roc_date(x.get("Date"))}
    except Exception as e:  # noqa: BLE001
        print("證交所抓取失敗：", e)
    try:
        for x in get("https://www.tpex.org.tw/openapi/v1/tpex_mainboard_daily_close_quotes"):
            code = x.get("SecuritiesCompanyCode") or x.get("Code")
            p, ch = num(x.get("Close") or x.get("ClosingPrice")), num(x.get("Change"))
            if code and p and code not in out:
                out[code] = {"p": p, "pv": round(p - ch, 4) if ch is not None else None, "d": roc_date(x.get("Date"))}
    except Exception as e:  # noqa: BLE001
        print("櫃買中心抓取失敗：", e)
    return out


def us_quote(sym):
    j = get(f"https://query1.finance.yahoo.com/v8/finance/chart/{sym}?range=5d&interval=1d")
    r = j["chart"]["result"][0]
    m = r["meta"]
    p = num(m.get("regularMarketPrice"))
    if not p:
        return None
    off = m.get("gmtoffset") or 0
    d = _d(m["regularMarketTime"], off).isoformat() if m.get("regularMarketTime") else None
    # 昨收＝交易日前一天的收盤；meta 的 chartPreviousClose 是整段（5 天）之前的收盤，不能用
    days = [(_d(t, off).isoformat(), c) for t, c in zip(r.get("timestamp") or [], r["indicators"]["quote"][0].get("close") or []) if c]
    prev = [c for x, c in days if d and x < d]
    return {"p": p, "pv": round(prev[-1], 4) if prev else None, "d": d}


def _d(ts, off=0):
    return datetime.datetime.fromtimestamp(ts + off, datetime.timezone.utc).date()


def history(mk, sym, today):
    """用 Yahoo 抓近 5 年每日資料（含還原股價與配息），算出：
    h     近 6 個月每日、更早到 5 年每週收盤價（定期定額依扣款日換算股數用）
    perf  近 1／3／5 年年化報酬（%，已含配息再投入）
    div   最近一次除息、近 12 個月配息與殖利率、預估下次除息日
    抓不到回傳 None。"""
    cands = {"tw": [sym + ".TW", sym + ".TWO"], "us": [sym], "sg": [sym if "." in sym else sym + ".SI"]}.get(mk, [])
    for y in cands:
        try:
            j = get(f"https://query1.finance.yahoo.com/v8/finance/chart/{y}?range=5y&interval=1d&events=div")
            r = j["chart"]["result"][0]
            off = (r.get("meta") or {}).get("gmtoffset") or 0
            ts = r["timestamp"]
            close = r["indicators"]["quote"][0]["close"]
            adj = ((r["indicators"].get("adjclose") or [{}])[0] or {}).get("adjclose") or close
            rows = [(_d(t, off), c, a) for t, c, a in zip(ts, close, adj) if c and a]
            if not rows:
                continue
            td = datetime.date.fromisoformat(today)
            # 近 190 天每日；更早（最多 5 年）每週留最後一個交易日，讓 app 補記過去的定期定額也找得到價格
            h, wk = {}, {}
            for d, c, _ in rows:
                if (td - d).days <= 190:
                    h[d.isoformat()] = round(c, 4)
                else:
                    wk[d.isocalendar()[:2]] = (d, c)
            for d, c in wk.values():
                h[d.isoformat()] = round(c, 4)
            perf = {}
            last_d, _, last_a = rows[-1]
            for n in (1, 3, 5):
                cut = td - datetime.timedelta(days=round(365.25 * n))
                first = next(((d, a) for d, _, a in rows if d >= cut), None)
                if first and (first[0] - cut).days <= 10 and first[1] > 0 and last_d > first[0]:
                    perf[str(n)] = round(((last_a / first[1]) ** (1 / n) - 1) * 100, 2)
            divs = sorted(
                ((_d(v["date"], off), float(v["amount"])) for v in ((r.get("events") or {}).get("dividends") or {}).values() if v.get("amount")),
            )
            dv = None
            if divs:
                ttm = sum(a for d, a in divs if (td - d).days <= 365)
                price = rows[-1][1]
                dv = {"last": {"d": divs[-1][0].isoformat(), "a": round(divs[-1][1], 4)}, "ttm": round(ttm, 4),
                      "yld": round(ttm / price * 100, 2) if price else None}
                # 每次除息（近 5 年）：app 依當時持股數自動推算配息明細
                dv["hist"] = [[d.isoformat(), round(a, 6)] for d, a in divs]
                # 預估下次：把一年內的除息日各加一年，取最近的未來日期
                fut = sorted(d.replace(year=d.year + 1) if not (d.month == 2 and d.day == 29) else d.replace(year=d.year + 1, day=28)
                             for d, _ in divs if 0 <= (td - d).days <= 365)
                fut = [d for d in fut if d > td]
                if fut:
                    dv["next"] = {"d": fut[0].isoformat(), "est": True}
            return {"h": h, "perf": perf or None, "div": dv}
        except Exception as e:  # noqa: BLE001
            print(f"{mk}:{sym} 歷史資料失敗（{y}）：", e)
    return None


def drop_bad(old, new, today):
    """清掉以前用執行日誤記的價格：近 190 天內的週末，以及不在歷史裡、又跟前一個交易日同價的日期。"""
    lim = (datetime.date.fromisoformat(today) - datetime.timedelta(days=190)).isoformat()
    both, out, prev = {**old, **new}, {}, None
    for d in sorted(both):
        bad = d >= lim and d not in new and (datetime.date.fromisoformat(d).weekday() > 4 or both[d] == prev)
        if bad:
            continue
        prev = both[d]
        if d in old:
            out[d] = old[d]
    return out


def fx_hist(cur):
    """近 5 年每週一筆的匯率（1 外幣 = ? 台幣），app 用來把外幣持股成本依買入當時匯率換成台幣。"""
    j = get(f"https://query1.finance.yahoo.com/v8/finance/chart/{cur}TWD=X?range=5y&interval=1wk")
    r = j["chart"]["result"][0]
    off = r["meta"].get("gmtoffset", 0)
    out = {}
    for t, c in zip(r["timestamp"], r["indicators"]["quote"][0]["close"]):
        if c:
            out[_d(t, off).isoformat()] = round(c, 4)
    return out


def fund_nav(code, pages=13):
    """鉅亨網基金淨值（非官方公開介面，可能改版失效）。回傳 {p, pv, d, h}，抓不到回傳 None。
    每頁 10 個交易日，預設抓 13 頁約半年，供定期定額換算。"""
    rows = []
    for pg in range(1, pages + 1):
        try:
            j = get(f"https://fund.api.cnyes.com/fund/api/v1/funds/{code}/nav?format=table&page={pg}")
        except Exception as e:  # noqa: BLE001
            if pg == 1:
                raise
            print(f"fund:{code} 第 {pg} 頁失敗：", e)
            break
        data = (j.get("items") or {}).get("data") or []
        for x in data:
            nav = num(x.get("nav"))
            if nav:
                d = datetime.datetime.fromtimestamp(int(x["tradeDate"]), TZ).date().isoformat()
                rows.append((d, nav))
        if len(data) < 10:
            break
    if not rows:
        return None
    rows.sort()
    d, p = rows[-1]
    pv = rows[-2][1] if len(rows) > 1 else None
    return {"p": p, "pv": pv, "d": d, "h": {a: b for a, b in rows}}


def roc_date(s):
    """民國日期 '1150120' 或 '115/01/20' → '2026-01-20'"""
    m = re.match(r"^(\d{2,3})\D?(\d{2})\D?(\d{2})$", str(s).strip())
    if not m:
        return None
    return f"{int(m.group(1)) + 1911:04d}-{m.group(2)}-{m.group(3)}"


def twt48u():
    """證交所除權除息預告表：回傳 {股票代號: (日期, 每股現金股利)}。抓不到回傳空。
    原本的 TWT48U 網址已改為回傳網頁，2026-11 起改用 TWT48U_ALL。"""
    out = {}
    try:
        for x in get("https://openapi.twse.com.tw/v1/exchangeReport/TWT48U_ALL"):
            code = x.get("Code") or x.get("股票代號")
            d = roc_date(x.get("Date") or x.get("資料日期") or "")
            amt = num(x.get("CashDividend") or x.get("權值+息值"))
            kind = str(x.get("Exdividend") or x.get("權/息") or x.get("Exrights/Exdividend") or "")
            if code and d and (not kind or "息" in kind):
                out[code] = (d, amt)
    except Exception as e:  # noqa: BLE001
        print("證交所除權息預告表抓取失敗：", e)
    return out


# 主計總處公布的全年 CPI 年增率（%）。IMF 會擋 GitHub 的自動抓取，抓不到時用這裡最新一年的數字。
# 每年 1 月主計總處公布前一年數字後，在這裡加一行即可。
MANUAL_CPI = {
    2025: 1.66,  # 114 年全年平均，主計總處 2026-01 公布
}


def cpi():
    """台灣通膨率（近一年平均）。IMF DataMapper 公開 API，數據來源是主計總處，只有年度值。
    取已經結束的最近一年（今年以前）的年平均 CPI 年增率。"""
    j = get("https://www.imf.org/external/datamapper/api/v1/PCPIPCH/TWN")
    vals = j["values"]["PCPIPCH"]["TWN"]
    this_year = datetime.datetime.now(TZ).year
    years = sorted(int(y) for y in vals if int(y) < this_year and vals[y] is not None)
    y = years[-1]
    return {"v": round(float(vals[str(y)]), 2), "y": y, "src": "IMF／主計總處數據"}


def main():
    today = datetime.datetime.now(TZ).date().isoformat()
    sym_file = os.path.join(ROOT, "symbols.txt")
    out_file = os.path.join(ROOT, "prices.json")
    prices = {}
    if os.path.exists(out_file):
        try:
            prices = json.load(open(out_file, encoding="utf-8")).get("prices", {})
        except Exception:  # noqa: BLE001
            prices = {}
    wants = []
    for line in open(sym_file, encoding="utf-8"):
        line = line.strip()
        if not line or line.startswith("#") or ":" not in line:
            continue
        mk, sym = line.split(":", 1)
        mk, sym = mk.strip().lower(), sym.strip().upper()
        if mk == "sg" and sym.endswith(".SI"):
            sym = sym[:-3]
        elif mk == "tw" and (sym.endswith(".TW") or sym.endswith(".TWO")):
            sym = sym.rsplit(".", 1)[0]
        wants.append((mk, sym))
    tw = tw_table() if any(m == "tw" for m, _ in wants) else {}
    tw_ex = twt48u() if any(m == "tw" for m, _ in wants) else {}
    got = 0
    for mk, sym in wants:
        q = None
        try:
            if mk == "tw":
                q = tw.get(sym)
            elif mk == "us":
                q = us_quote(sym)
            elif mk == "sg":
                q = us_quote(sym if "." in sym else sym + ".SI")
            elif mk == "fund":
                q = fund_nav(sym)
        except Exception as e:  # noqa: BLE001
            print(f"{mk}:{sym} 失敗：", e)
        if q and q.get("p"):
            old = prices.get(sym) or {}
            old_h = old.get("h") or {}
            info = (history(mk, sym, today) if mk != "fund" else {"h": q.pop("h", None)}) or {}
            new_h = info.get("h") or {}
            if new_h and mk != "fund":
                if q.get("d"):
                    new_h.setdefault(q["d"], q["p"])  # Yahoo 偶爾會缺一天，用證交所的補上
                old_h = drop_bad(old_h, new_h, today)
                # 證交所資料有時慢一天：歷史裡有更新的交易日就用它
                last = max(new_h)
                if not q.get("d") or last > q["d"]:
                    q = {"p": new_h[last], "d": last}
                    ds = sorted({**old_h, **new_h})
                    if len(ds) > 1:
                        q["pv"] = {**old_h, **new_h}[ds[-2]]
            old_h.update(new_h)
            old_h[q.get("d") or today] = q["p"]
            # 近 190 天每日、更早每週一筆，最多約 5.5 年
            td0, wk, keep = datetime.date.fromisoformat(today), {}, []
            for d in sorted(old_h):
                age = (td0 - datetime.date.fromisoformat(d)).days
                if age <= 190:
                    keep.append(d)
                elif age <= 2000:
                    wk[datetime.date.fromisoformat(d).isocalendar()[:2]] = d
            keep = sorted(set(keep) | set(wk.values()))
            prices[sym] = {k: v for k, v in {**q, "d": q.get("d") or today}.items() if v is not None}
            prices[sym]["h"] = {d: old_h[d] for d in keep}
            perf = info.get("perf") or old.get("perf")
            dv = info.get("div") or old.get("div")
            if mk == "tw" and sym in tw_ex:
                d, amt = tw_ex[sym]
                dv = dict(dv or {})
                dv["next"] = {k: v for k, v in {"d": d, "a": amt, "est": False}.items() if v is not None}
            if perf:
                prices[sym]["perf"] = perf
            if dv:
                prices[sym]["div"] = dv
            got += 1
        else:
            print(f"{mk}:{sym} 沒有抓到，保留舊價格")
    # 只保留 symbols.txt 目前有的代號，移除的代號不再留在 prices.json
    keep_syms = {sym for _, sym in wants}
    gone = sorted(k for k in prices if k not in keep_syms)
    if gone:
        print("移除已不在 symbols.txt 的代號：", ", ".join(gone))
    prices = {k: v for k, v in prices.items() if k in keep_syms}
    out = {"updated": today, "prices": prices}
    fx = {}
    for cur in ("SGD", "USD"):
        try:
            fx[cur] = fx_hist(cur)
        except Exception as e:  # noqa: BLE001
            print(f"{cur} 匯率歷史抓取失敗：{e}")
    if fx:
        out["fx"] = fx
    y = max(MANUAL_CPI)
    try:
        c = cpi()
        if c["y"] < y:  # IMF 還沒更新到最新年度時，用主計總處已公布的數字
            raise ValueError(f"IMF 只到 {c['y']} 年")
        out["cpi"] = {**c, "d": today}
        print("通膨率：", out["cpi"])
    except Exception as e:  # noqa: BLE001
        print(f"通膨率自動抓取失敗（{e}），改用主計總處 {y} 年全年 {MANUAL_CPI[y]}%")
        out["cpi"] = {"v": MANUAL_CPI[y], "y": y, "src": "主計總處", "d": today}
    json.dump(out, open(out_file, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"完成：更新 {got}/{len(wants)} 檔")
    return 0


if __name__ == "__main__":
    sys.exit(main())
