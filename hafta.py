"""Haftanın zinciri (hafta.json): bu hafta hangi piyasa hareketi hangisini tetikledi, hangisi tetiklemedi.

Yalnız öğretir; hiçbir alım satım kararına girmez. Tanım sonuçlardan önce sabitlendi (araştırma notu EK 25):
- Haftalık değişim: cuma kapanışından cumaya. Tetik: nedenin haftalık hareketi 2003'ten beri en büyük beşte birde.
- "Çalıştı": sonuç aynı hafta beklenen yönde. Geçmiş oran (k/n) ve kıyas (bütün haftalarda o yönün payı) birlikte yazılır.
Cuma akşamı ABD piyasası açıkken hesaplanan sonuç geçicidir; sonraki iş gününde kesinleşir.
"""
import json

import numpy as np
import pandas as pd

SURUM = 2                                          # 2: her halka için üç dönem sayısı (EK 44: 2018 ve Haziran 2023 öncesi/sonrası)
DONEM = ("2018-01-01", "2023-06-01")
BAS = "2003-01-01"
SERI = dict(faiz="^TNX", dxy="DX-Y.NYB", ons="GC=F", usd="TRY=X", spx="^GSPC", petrol="CL=F")   # xu motordan gelir
PUAN = {"faiz"}                                    # yüzde değil puan farkı
HALKA = [                                          # (kimlik, neden, sonuç, işaret, yönler)
    ("fd", "faiz", "dxy", 1, (1, -1)), ("do", "dxy", "ons", -1, (1, -1)), ("og", "ons", "gram", 1, (1, -1)), ("dt", "dxy", "usd", 1, (1, -1)),
    ("ug", "usd", "gram", 1, (1, -1)), ("ub", "usd", "xu", -1, (1,)), ("sb", "spx", "xu", 1, (1, -1)), ("pf", "petrol", "faiz", 1, (1, -1)),
]


def haftalik(G, son):
    """Haftalık değişim tablosu (satır: cuma)."""
    G = dict(G)
    b = G["ons"].index.union(G["usd"].index)
    G["gram"] = (G["ons"].reindex(b).ffill() * G["usd"].reindex(b).ffill() / 31.1035).dropna()
    T = {}
    for k, s in G.items():
        s = s.dropna().astype(float)
        w = s[s.index <= son].resample("W-FRI").last()
        d = w - w.shift(1) if k in PUAN else (w / w.shift(1) - 1) * 100
        T[k] = d.where(d.abs() < 40)
    T = pd.DataFrame(T)
    return T[(T.index >= BAS) & (T.index <= son)]


def donemler(ix):
    """2003-2017, 2018-Mayıs 2023, Haziran 2023 sonrası: bağlar dönemden döneme değişti."""
    a, b = (pd.Timestamp(x) for x in DONEM)
    return [np.array(ix < a), np.array((ix >= a) & (ix < b)), np.array(ix >= b)]


def esikler(T):
    return {k: (float(T[k].quantile(.8)), float(T[k].quantile(.2))) for k in T.columns}


def tetik(T, E, k, yon):
    return T[k] >= E[k][0] if yon > 0 else T[k] <= E[k][1]


def hesapla(T):
    E, sat, tum = esikler(T), T.iloc[-1], []
    H = []
    for kid, a, b, isaret, yonler in HALKA:
        for y in yonler:
            ok = T[a].notna() & T[b].notna()
            t, s = tetik(T, E, a, y) & ok, (T[b] * isaret * y > 0)
            tum.append((kid, y, t, s))
            if bool(t.iloc[-1]):
                H.append({"id": kid, "y": y, "a": round(float(sat[a]), 2), "b": round(float(sat[b]), 2), "ok": int(s.iloc[-1]),
                          "n": int(t.iloc[:-1].sum()), "k": int((t & s).iloc[:-1].sum()), "baz": int(round(float(s[ok].mean()) * 100)),
                          "d": [[int(t[m].iloc[:-1 if m[-1] else None].sum()), int((t & s)[m].iloc[:-1 if m[-1] else None].sum()), int(round(float(s[ok & m].mean()) * 100))] for m in donemler(T.index)]})
    gec = [[g.date().isoformat(), [[kid, y, int(s.loc[g])] for kid, y, t, s in tum if bool(t.loc[g])]] for g in T.index[-13:-1]]
    # haftanın en sıra dışı hareketi ve ondan sonraki 4 hafta
    sira = {k: float((T[k].abs() <= abs(sat[k])).mean()) for k in SERI if pd.notna(sat[k])}
    sonra, en = None, max(sira, key=sira.get) if sira else None
    if en and (tetik(T, E, en, 1).iloc[-1] or tetik(T, E, en, -1).iloc[-1]):
        y = 1 if sat[en] > 0 else -1
        t = tetik(T, E, en, y)
        sonra = {"k": en, "y": y, "sira": int(round(sira[en] * 100))}
        for hedef in ("xu", "gram"):
            f = ((1 + T[hedef] / 100).rolling(4).apply(np.prod, raw=True).shift(-4) - 1) * 100
            x, h = f[t].dropna(), f.dropna()
            sonra[hedef] = {"n": int(len(x)), "k": int((x > 0).sum()), "baz": int(round(float((h > 0).mean()) * 100)), "med": round(float(x.median()), 1)}
    ne = {k: [round(float(sat[k]), 2), int(round(float((T[k] <= sat[k]).mean()) * 100))] for k in T.columns if pd.notna(sat[k])}
    return {"ne": ne, "H": H, "gec": gec, "sonra": sonra, "nhafta": int(len(T))}


def uret(tek_seri, xu, eski, gun, hafta_bitti, endeks_duzelt):
    """(çıktı ya da None, durum). gun: veri günü; hafta_bitti: gun haftanın son iş günü mü."""
    gun = pd.Timestamp(gun)
    cuma = gun + pd.Timedelta(days=4 - gun.weekday())
    if not hafta_bitti:
        cuma -= pd.Timedelta(days=7)
    kim = cuma.date().isoformat()
    if eski and eski.get("surum") == SURUM and eski.get("hafta") == kim and (not eski.get("gecici") or hafta_bitti and eski.get("gun") == gun.date().isoformat() and eski.get("deneme", 0) >= 2):
        return None, {"ok": True, "msg": f"{kim} haftası hazır"}
    G = {k: tek_seri(t, period="max", zorunlu=False) for k, t in SERI.items()}
    uz = tek_seri("XU100.IS", period="max", zorunlu=False)
    yok = [k for k, s in G.items() if s is None or len(s.dropna()) < 1000] + ([] if uz is not None and len(uz) > 1000 else ["xu"])
    if yok:
        raise ValueError("uzun seri alınamadı: " + ", ".join(yok))
    uz = endeks_duzelt(uz)
    G["xu"] = pd.concat([uz[~uz.index.isin(xu.index)], xu]).sort_index()   # son iki yıl motorun tamamlanmış serisi
    T = haftalik(G, cuma)
    if T.index[-1] != cuma or T.iloc[-1].isna().any():
        raise ValueError(f"{kim} haftasının verisi eksik: " + ", ".join(T.columns[T.iloc[-1].isna()]))
    ayni = eski and eski.get("hafta") == kim and eski.get("gun") == gun.date().isoformat()
    out = {"surum": SURUM, "hafta": kim, "gun": gun.date().isoformat(), "gecici": bool(hafta_bitti), "deneme": (eski.get("deneme", 0) + 1) if ayni else 1, **hesapla(T)}
    json.dumps(out, allow_nan=False)
    return out, {"ok": True, "msg": f"{kim} haftası hesaplandı"}
