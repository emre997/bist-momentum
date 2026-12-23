"""Konut nabzı verisi (konut.json): kredi faizi, satışlar, yeni kira ve metrekare fiyatı, 2010'dan beri aylık.

Yalnız bilgi kartıdır, hiçbir kararı etkilemez. Kaynak TCMB EVDS; anahtar EVDS_KEY ortam değişkeninden okunur, kodda durmaz.
- kredi: bankaların o hafta kullandırdığı TL konut kredilerinin ortalama yıllık faizi (TP.KTF12, haftalık; aylık ortalama)
- satis / ipotek: tapuda satılan konut, toplam ve ipotekli (TÜİK; Türkiye ve İstanbul)
- kira: Yeni Kiracı Kira Endeksi (TCMB; Türkiye ve İstanbul)
- m2: değerlemesi yapılan konutların ortanca metrekare fiyatı, TL (üç ayda bir)
Fiyat endeksi kiyas.json'dadır. Bir seri alınamazsa eski değerleri korunur.
"""
import datetime

import kiyas

BAS = "2010-01"
SERI = {
    "satis_tr": "TP.AKONUTSAT1.KTRTOPLAM", "satis_ist": "TP.AKONUTSAT1.KTR100",
    "ipotek_tr": "TP.AKONUTSAT2.KTRTOPLAM", "ipotek_ist": "TP.AKONUTSAT2.KTR100",
    "kira_tr": "TP.YKKE.TR", "kira_ist": "TP.YKKE.TR10",
    "m2_tr": "TP.BIRIMFIYAT.TR", "m2_ist": "TP.BIRIMFIYAT.IST",
}
KREDI = "TP.KTF12"


def _tarih(t):
    try:
        g, a, y = str(t).split("-")
        return datetime.date(int(y), int(a), int(g))
    except ValueError:
        return None


def _ay(t):
    """EVDS tarihi: '2026-11', '2026-3' (ay) ya da '2026-Ç3' / '2026-Q3' (çeyrek; ilk ayına yazılır)."""
    t = str(t).strip()
    a = kiyas.ay_anahtari(t)
    if a:
        return a
    if len(t) == 7 and t[5] in "ÇQç" and t[6].isdigit():
        return f"{t[:4]}-{int(t[6]) * 3 - 2:02d}"
    return None


def seri(kod, bugun, anahtar):
    js = kiyas.evds_ham(f"series={kod}&startDate=01-01-2010&endDate={bugun:%d-%m-%Y}&type=json", anahtar)
    kol = kod.replace(".", "_")
    return [(it.get("Tarih"), float(it[kol])) for it in js.get("items", []) if it.get(kol) not in (None, "")]


def uret(eski, bugun, anahtar):
    """(konut.json içeriği, kaynak durumu) döndürür."""
    eski = eski or {}
    out, hata = {"uretim": bugun.isoformat(), "bas": BAS, "s": dict(eski.get("s") or {}), "hafta": eski.get("hafta")}, []
    if not anahtar:
        return {**eski, **{k: v for k, v in out.items() if k != "uretim"}}, {"ok": False, "msg": "EVDS anahtarı tanımlı değil"}
    aylik = {}
    for ad, kod in SERI.items():
        try:
            v = {_ay(t): x for t, x in seri(kod, bugun, anahtar)}
            v.pop(None, None)
            if len(v) < 12:
                raise ValueError(f"veri az ({len(v)})")
            aylik[ad] = v
        except Exception as e:
            hata.append(f"{ad}: {type(e).__name__} {e}"[:60])
    try:
        h = sorted((d, x) for d, x in ((_tarih(t), x) for t, x in seri(KREDI, bugun, anahtar)) if d)
        if len(h) < 100:
            raise ValueError("veri az")
        top = {}
        for d, x in h:
            top.setdefault(f"{d:%Y-%m}", []).append(x)
        aylik["kredi"] = {a: round(sum(v) / len(v), 2) for a, v in top.items()}
        out["hafta"] = {"t": h[-1][0].isoformat(), "v": round(h[-1][1], 2), "once": round(h[-2][1], 2), "ay3": round(h[-14][1], 2)}
    except Exception as e:
        hata.append(f"kredi: {type(e).__name__} {e}"[:60])
    son = max([a for v in aylik.values() for a in v] + [eski.get("son") or BAS])
    aylar, a = [], BAS
    while a <= son:
        aylar.append(a)
        y, m = int(a[:4]), int(a[5:])
        a = f"{y + (m == 12)}-{m % 12 + 1:02d}"
    for ad, v in aylik.items():
        nd = 2 if ad in ("kredi",) or ad.startswith("kira") else 0
        out["s"][ad] = [None if x not in v else (round(v[x], nd) if nd else int(round(v[x]))) for x in aylar]
    out["son"] = son
    n = len(aylar)
    out["s"] = {k: (x + [None] * n)[:n] for k, x in out["s"].items()}
    return out, {"ok": not hata, "msg": "; ".join(hata)[:160] or None}
