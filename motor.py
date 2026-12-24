"""EK 32: tek seferlik anket indirme (yalnız deneme dalında koşar). Anahtar ortamdan okunur, hiçbir yere yazılmaz."""
import json, os, re, time, urllib.request, urllib.error
from datetime import date
A = os.environ["EVDS_KEY"]; T = "https://evds3.tcmb.gov.tr/igmevdsms-dis/"
def al(yol, n=3):
    for d in range(n):
        try:
            r = urllib.request.Request(T + yol, headers={"key": A, "User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(r, timeout=60) as f: return json.load(f)
        except urllib.error.HTTPError as e:
            son = f"HTTP {e.code}"
            if e.code in (400, 404): break
        except Exception as e: son = type(e).__name__
        time.sleep(3)
    print("olmadı:", yol[:110], son); return None
C = {"grup": [], "liste": {}, "veri": {}, "hata": []}
g = al("datagroups/mode=0&type=json") or []
kap = [(x.get("DATAGROUP_CODE"), x.get("DATAGROUP_NAME") or "", x.get("START_DATE"), x.get("END_DATE")) for x in g if isinstance(x, dict)]
print("grup sayısı", len(kap))
ara = re.compile(r"kat[ıi]l[ıi]mc|beklenti anket|t[üu]ketici fiyat|beklenti", re.I)
C["grup"] = [k for k in kap if ara.search(k[1])]
for k in C["grup"]: print(k)
ank = [k[0] for k in C["grup"] if re.search(r"kat[ıi]l[ıi]mc|beklenti anket", k[1], re.I)]
for e in ("bie_pkauo", "bie_urbeka", "bie_beklenti", "bie_tukfiy4", "bie_tukfiy2025", "bie_feoktg"):
    if e not in ank: ank.append(e)
for gr in ank:
    L = al(f"serieList/type=json&code={gr}")
    if isinstance(L, list) and L:
        C["liste"][gr] = [[x.get("SERIE_CODE"), x.get("SERIE_NAME"), x.get("START_DATE"), x.get("END_DATE"), x.get("FREQUENCY_STR")] for x in L]
        print(gr, len(L), C["liste"][gr][:2])
bit = f"{date.today():%d-%m-%Y}"
def indir(kodlar, bas="01-01-2001"):
    for i in range(0, len(kodlar), 5):
        p = kodlar[i:i + 5]
        js = al(f"series={'-'.join(p)}&startDate={bas}&endDate={bit}&type=json")
        if not js or "items" not in js:
            for k in p:
                j1 = al(f"series={k}&startDate={bas}&endDate={bit}&type=json", 2)
                if j1 and "items" in j1: yaz(j1["items"], [k])
                else: C["hata"].append(k)
            continue
        yaz(js["items"], p)
def yaz(it, p):
    for k in p:
        kol = k.replace(".", "_"); v = [[x.get("Tarih"), x.get(kol)] for x in it if x.get(kol) not in (None, "")]
        C["veri"][k] = v
        if v: print(k, len(v), v[0], v[-1])
ankser = []
for gr, L in C["liste"].items():
    if re.search("tukfiy|feoktg", gr): ankser += [x[0] for x in L if re.search(r"^\s*(0\.?\s*)?genel|t[üu]fe|oktg|general", x[1] or "", re.I)][:3]
    elif re.search(r"t[üu]ketici|hanehalk", next((k[1] for k in kap if k[0] == gr), ""), re.I): continue
    else: ankser += [x[0] for x in L if not re.search(r"olas[ıi]l[ıi]k|aral[ıi]k tahmin", x[1] or "", re.I)][:140]
indir(list(dict.fromkeys(ankser)))
indir(["TP.FG.J0", "TP.GENENDEKS.T1", "TP.FE.OKTG01", "TP.TUFE1YI.T1"])
u = al(f"series=TP.DK.USD.S.YTL&startDate=01-01-2001&endDate={bit}&type=json&frequency=5&aggregationTypes=avg")
if u and "items" in u: yaz(u["items"], ["TP.DK.USD.S.YTL"])
json.dump(C, open("anket_ham.json", "w"), ensure_ascii=False)
print("seri", len(C["veri"]), "dolu", sum(1 for v in C["veri"].values() if v), "hata", C["hata"][:20])
