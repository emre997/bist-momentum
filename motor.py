"""Geçici araştırma: TCMB haftalık yurt dışı yerleşik verisi. Yalnız bu dalda çalışır; anahtar yazdırılmaz."""
import json, os, urllib.request, datetime
K = os.environ.get("EVDS_KEY", "").strip(); T = "https://evds3.tcmb.gov.tr/igmevdsms-dis/"
def al(yol):
    try:
        with urllib.request.urlopen(urllib.request.Request(T + yol, headers={"key": K, "User-Agent": "Mozilla/5.0"}), timeout=60) as r:
            return json.load(r)
    except Exception as e:
        return {"hata": type(e).__name__ + " " + str(getattr(e, "code", ""))}
o = {"tarih": datetime.date.today().isoformat(), "anahtar": bool(K)}
o["liste"] = al("serieList/type=json&code=bie_mknethar")
L = [x.get("SERIE_CODE") for x in o["liste"] if isinstance(x, dict)] if isinstance(o["liste"], list) else []
if not L:
    L = [f"TP.MKNETHAR.M{i}" for i in range(1, 25)]
o["veri"] = {}
for s in L[:40]:
    p = []
    for a, b in ((2000, 2008), (2009, 2017), (2018, 2027)):
        d = al(f"series={s}&startDate=01-01-{a}&endDate=31-12-{b}&type=json")
        if "items" in d:
            k = s.replace(".", "_"); p += [[x.get("Tarih"), x.get(k)] for x in d["items"] if x.get(k) not in (None, "")]
        else:
            o.setdefault("hatalar", {})[s + str(a)] = d.get("hata", "?")
    o["veri"][s] = p; print(s, len(p), p[:1], p[-1:])
o["gruplar"] = al("datagroups/mode=0&type=json")
if isinstance(o["gruplar"], list):
    o["gruplar"] = [[g.get("DATAGROUP_CODE"), g.get("DATAGROUP_NAME")] for g in o["gruplar"] if any(w in str(g.get("DATAGROUP_NAME", "")).lower() for w in ("yerleşik", "menkul", "yurt dışı"))]
json.dump(o, open("yabanci.json", "w"), ensure_ascii=False)
