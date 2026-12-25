"""Deneme dalı: TCMB'nin herkese açık mevduat, kredi ve kart serilerini listeler ve indirir. Anahtar ortamdan okunur, hiçbir yere yazılmaz."""
import json, os, re, time, urllib.request, urllib.error
from datetime import date
A = os.environ["EVDS_KEY"]; T = "https://evds3.tcmb.gov.tr/igmevdsms-dis/"
def al(yol, n=3):
    son = ""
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
C = {"liste": {}, "veri": {}, "hata": []}
G = ["bie_hpbitablo1", "bie_hpbitablo2", "bie_hpbitablo3", "bie_hpbitablo4", "bie_hpbitablo5", "bie_hpbitablo6", "bie_hpbitablo7", "bie_krehacbs", "bie_ppblik", "bie_kkm", "bie_ypmevd", "bie_mevduat", "bie_tukkre", "bie_kmmbkre", "bie_kkhartut", "bie_hanebek"]
for gr in G:
    L = al(f"serieList/type=json&code={gr}")
    if isinstance(L, list) and L:
        C["liste"][gr] = [[x.get("SERIE_CODE"), x.get("SERIE_NAME"), x.get("START_DATE"), x.get("END_DATE"), x.get("FREQUENCY_STR")] for x in L]
        print(gr, len(L))
bit = f"{date.today():%d-%m-%Y}"
def indir(kodlar, bas, ad=""):
    for i in range(0, len(kodlar), 5):
        p = kodlar[i:i + 5]; js = al(f"series={'-'.join(p)}&startDate={bas}&endDate={bit}&type=json")
        if not js or "items" not in js: C["hata"].append([p, ad]); continue
        for k in p:
            kol = k.replace(".", "_"); C["veri"][ad + k] = [[x.get("Tarih"), float(x[kol])] for x in js["items"] if x.get(kol) not in (None, "")]
for gr, bas in (("bie_hpbitablo5", "01-01-2014"), ("bie_hpbitablo6", "01-06-2024"), ("bie_hpbitablo2", "01-06-2024"), ("bie_hpbitablo3", "01-06-2024"), ("bie_hpbitablo4", "01-06-2024"), ("bie_hpbitablo1", "01-01-2010")):
    indir([x[0] for x in C["liste"].get(gr, [])][:80], bas)
ara = re.compile(r"takip|gecik|tasfiye|bireysel|t[üu]ketici|kart|ihtiya[çc]|konut|ta[şs][ıi]t|toplam", re.I)
indir([x[0] for x in C["liste"].get("bie_krehacbs", []) if ara.search(x[1] or "")][:60], "01-01-2007")
indir([x[0] for x in C["liste"].get("bie_ppblik", [])][:25], "01-01-2010")
indir([x[0] for x in C["liste"].get("bie_ypmevd", [])][:30], "01-12-2012")
json.dump(C, open("probe.json", "w"), ensure_ascii=False); print("seri", len(C["veri"]), "hata", C["hata"][:10])
