"""Beklenen enflasyon ve politika faizi: TCMB Piyasa Katılımcıları Anketi'nin aylık raporundan (anahtar gerekmez).
Yalnız bilgi içindir; boştaki para kuralı açıklanmış enflasyonla çalışmaya devam eder."""
import io
import re
from datetime import date

ADRES = "https://www.tcmb.gov.tr/wps/wcm/connect/085d78c0-9809-4b33-a6b6-21e0a22a6405/PKA_Rapor.pdf?MOD=AJPERES"
AYLAR = ["ocak", "şubat", "mart", "nisan", "mayıs", "haziran", "temmuz", "ağustos", "eylül", "ekim", "kasım", "aralık"]
# Anketin geçmişi (12 ay sonrası yıllık TÜFE beklentisi, %): TCMB raporlarını aktaran haberlerden, 23 Aralık 2026'da derlendi.
GECMIS = {"2022-10": 37.34, "2022-11": 37.47, "2023-08": 42.01, "2023-09": 44.94, "2023-10": 45.28, "2023-11": 43.94,
          "2024-06": 31.79, "2024-07": 30.02, "2024-10": 27.44, "2024-11": 27.20, "2025-10": 23.26, "2025-11": 23.49, "2025-12": 23.35,
          "2026-04": 23.39, "2026-05": 23.82, "2026-08": 23.69, "2026-09": 23.70, "2026-10": 23.89, "2026-11": 24.04, "2026-12": 24.11}
_s = lambda x: float(x.replace(".", "").replace(",", ".")) if "," in x else float(x)


def ayristir(metin):
    """Rapor metni → {ay, enf12, onceki, faiz, faiz12}; okunamayan alan None, enflasyon okunamazsa hata."""
    t = re.sub(r"\s+", " ", metin)
    a = re.search(r"(20\d\d) yılı (\w+) ayı Piyasa Katılımcıları Anketi", t)
    e = re.search(r"12 ay sonrası TÜFE beklentisi (?:ise )?bir önceki anket döneminde yüzde (\d+,\d+) iken, bu anket döneminde yüzde (\d+,\d+)", t)
    if not a or not e or a[2].replace("İ", "i").lower() not in AYLAR:
        raise ValueError("anket raporu okunamadı")
    onceki, enf = _s(e[1]), _s(e[2])
    if not (3 < enf < 150 and 3 < onceki < 150):
        raise ValueError("anket değeri olağan dışı")
    f = re.search(r"24 Ay Sonrası ((?:\d+,\d+ ){7})Önümüzdeki Para Politikası", t)
    n = [_s(x) for x in f[1].split()] if f else []
    if not all(1 < x < 150 for x in n):
        n = []
    return {"ay": f"{a[1]}-{AYLAR.index(a[2].replace('İ', 'i').lower()) + 1:02d}", "enf12": enf, "onceki": onceki,
            "faiz": n[0] if n else None, "faiz12": n[4] if n else None}


def _pdf_metni(b):
    from pypdf import PdfReader
    return " ".join((s.extract_text() or "") for s in PdfReader(io.BytesIO(b)).pages)


def oku(bilgi, bugun, http_al, pdf_metni=_pdf_metni):
    """Bu ayın anketi yoksa (ve son denemeden beri gün değiştiyse) raporu indirir; bilgi['bek'] içinde saklar. Hata metni ya da None döner."""
    b = bilgi.setdefault("bek", {})
    G = b.setdefault("gecmis", {})
    for k, v in GECMIS.items():
        G.setdefault(k, v)
    bu_ay = f"{bugun:%Y-%m}"
    if (b.get("son") or {}).get("ay") == bu_ay or (b.get("son") and bugun.day < 8):      # anket ayın ikinci haftasında çıkar
        return None
    try:
        s = ayristir(pdf_metni(http_al(ADRES, basliklar={"Accept": "application/pdf"}, zaman=60)))
        if s["ay"] > bu_ay or (b.get("son") and s["ay"] < b["son"]["ay"]):
            raise ValueError(f"anket ayı beklenmedik: {s['ay']}")
        b["son"] = s
        G[s["ay"]] = s["enf12"]
        y, m = int(s["ay"][:4]), int(s["ay"][5:])
        G[f"{y - (m == 1)}-{(m - 2) % 12 + 1:02d}"] = s["onceki"]
        return None
    except Exception as ex:
        return f"{type(ex).__name__}: {ex}"[:120]


def cikti(bilgi, tlref, enflasyon_12, aylik, donem):
    """Uygulamanın kartı: beklenen reel faiz ve anketin geçmişte ne kadar şaştığı. donem: 'YYYY-MM' → pd.Period."""
    b = bilgi.get("bek") or {}
    s = b.get("son")
    if not s:
        return None
    sap = []
    for k in sorted(b.get("gecmis", {})):
        h = f"{int(k[:4]) + 1}{k[4:]}"
        g = enflasyon_12(aylik, donem(h)) if h in aylik else None
        if g is not None:
            sap.append([k, b["gecmis"][k], round(float(g), 1), round(float(g) - b["gecmis"][k], 1)])
    ort = None                                               # PPF faizi politika faiziyle birlikte inerse 12 ayın ortalaması
    if tlref is not None and s.get("faiz") and s.get("faiz12"):
        ort = round(float(tlref) + (s["faiz12"] - s["faiz"]) / 2, 2)
    return {"ay": s["ay"], "enf12": s["enf12"], "faiz": s.get("faiz"), "faiz12": s.get("faiz12"), "tlref": None if tlref is None else round(float(tlref), 2), "ort": ort,
            "sap": sap[-4:], "nSap": len(sap), "nUst": sum(x[3] > 0 for x in sap)}
