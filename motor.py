"""Geçici deneme: otomobil fiyat endeksi kaynakları. Yalnız deneme dalında; hiçbir veri dosyasını değiştirmez."""
import json, os, urllib.request
UA = {"User-Agent": "Mozilla/5.0"}
def al(url, h=None, t=40):
    with urllib.request.urlopen(urllib.request.Request(url, headers={**UA, **(h or {})}), timeout=t) as r:
        return r.status, r.read().decode("utf-8", "replace")
E = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/"
for ad, q in (("prc_hicp_minr", "geo=TR&coicop18=CP0711&freq=M&unit=I25"), ("prc_hicp_minr", "geo=TR&coicop18=CP0711"), ("prc_hicp_midx", "geo=TR&coicop=CP0711&unit=I15")):
    try:
        s, x = al(f"{E}{ad}?format=JSON&lang=EN&{q}"); j = json.loads(x); z = j["dimension"]["time"]["category"]["index"]; v = j["value"]
        ters = {i: a for a, i in z.items()}
        print("EUROSTAT", ad, q, s, j.get("label"), j.get("updated"), "size", j.get("size"), "n", len(v)); d = {ters.get(int(i), i): b for i, b in v.items()} if len(v) <= len(z) else {}
        print(" son", list(d.items())[-6:]); print(" boyut", {k: list(j["dimension"][k]["category"]["index"])[:6] for k in j["id"] if k != "time"})
        if d: print("EURO_DATA", json.dumps({k: b for k, b in d.items() if k >= "2009-12"}))
    except Exception as e: print("EUROSTAT", ad, q, "HATA", type(e).__name__, str(e)[:200])
try:
    s, x = al("https://fred.stlouisfed.org/graph/fredgraph.csv?id=CP0711TRM086NEST&cosd=2009-12-01"); L = x.strip().split("\n"); print("FRED", s, len(L), L[:2], L[-3:]); print("FRED_DATA", json.dumps({l[:7]: float(l.split(",")[1]) for l in L[1:] if l.split(",")[1] not in ("", ".")}))
except Exception as e: print("FRED HATA", type(e).__name__, str(e)[:200])
key = os.environ.get("EVDS_KEY", ""); T = "https://evds3.tcmb.gov.tr/igmevdsms-dis/"
def ev(y):
    return json.loads(al(T + y, {"key": key})[1])
if key:
    try:
        G = ev("datagroups/mode=0&type=json"); G = [g for g in G if any(w in (str(g.get("DATAGROUP_NAME")) + str(g.get("DATAGROUP_CODE"))).lower() for w in ("tüketici", "tufe", "tüfe", "tukfiy"))]
        for g in G: print("GRUP", g.get("DATAGROUP_CODE"), g.get("DATAGROUP_NAME"), g.get("END_DATE"))
        for g in G[:14]:
            try:
                for x in ev(f"serieList/type=json&code={g['DATAGROUP_CODE']}"):
                    if any(w in str(x.get("SERIE_NAME")).lower() for w in ("otomobil", "motorlu", "araç satın", "araçların satın")): print("  SERI", g["DATAGROUP_CODE"], x.get("SERIE_CODE"), x.get("SERIE_NAME"), x.get("START_DATE"), x.get("END_DATE"))
            except Exception as e: print("  liste hata", g.get("DATAGROUP_CODE"), type(e).__name__)
    except Exception as e: print("EVDS HATA", type(e).__name__, str(e)[:200].replace(key, "***"))
