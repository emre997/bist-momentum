"""Altını neyle alayım? kartının verisi (data.json → gold.arac).

Borsada hisse gibi alınan altın araçlarını karşılaştırır: üç altın fonu ve Darphane altın sertifikası (ALTIN.S1).
Yalnız ARACI seçmeye yardım eder; altın mı PPF mi kararını, listeyi ya da gölge portföyü etkilemez.
- Fiyatlar: Borsa İstanbul'un resmi günlük bülteni (thb).
- Altın: Borsa İstanbul Kıymetli Madenler Piyasası (EVDS TP.ALTINPIYASA.KAP03, $/ons × TCMB dolar satış); alınamazsa dünya fiyatı.
- Geçmiş: altin_arac.json, haftada bir satır (son 40 gün günlük) → [gün, altın gram TL, ZGOLD, GLDTR, ISGLK, ALTIN.S1, aynı sırayla hacim mn TL]
"""
import io
import json
import os
import zipfile
from datetime import timedelta

import pandas as pd

DOSYA = "altin_arac.json"
KOD = [("ZGOLD", "ZGOLD.F"), ("GLDTR", "GLDTR.F"), ("ISGLK", "ISGLK.F"), ("ALTIN.S1", "ALTIN.S1")]
FON = [k for k, _ in KOD[:3]]
ESIK = 4.0        # ALTIN.S1 primi (%) en çok bu kadarsa vergisizliği, prim tamamen erise bile primi karşılar (altın yılda ≈ %25 artarsa)
YAKIN = 2.0       # fonların fazlası arasındaki fark bundan küçükse altını en yakından izleyen seçilir (puan)
PENCERE = 104     # hafta


def _r(x, n=1):
    return None if x is None or pd.isna(x) else round(float(x), n)


def bulten(g, http_al):
    """O günün bülteninden {kod: (kapanış, hacim mn TL)}."""
    z = zipfile.ZipFile(io.BytesIO(http_al(f"https://borsaistanbul.com/data/thb/{g:%Y}/{g:%m}/thb{g:%Y%m%d}1.zip", zaman=40)))
    df = pd.read_csv(io.StringIO(z.read(z.namelist()[0]).decode("latin-1")), sep=";", skiprows=[1], dtype=str)
    df.columns = [" ".join(str(c).split()) for c in df.columns]
    ks = [c for c in df.columns if c.startswith("ISLEM KODU")][0]
    hs = [c for c in df.columns if c.startswith("TOPLAM ISLEM HACMI")][0]
    ad = {b: k for k, b in KOD}
    out = {}
    for _, r in df[df[ks].isin(ad)].iterrows():
        p = pd.to_numeric(r["KAPANIS FIYATI"], errors="coerce")
        if p > 0:
            out[ad[r[ks]]] = (float(p), round(float(pd.to_numeric(r[hs], errors="coerce") or 0) / 1e6, 2))
    if len(out) < 3:
        raise ValueError(f"bültende {len(out)} altın aracı bulundu")
    return out


def seyrelt(R, gun):
    """Son 40 gün günlük kalır, öncesinde haftanın son satırı."""
    sinir, eski, yeni = (gun - timedelta(days=40)).isoformat(), {}, []
    for x in R:
        if x[0] >= sinir:
            yeni.append(x)
        else:
            y, h, _ = pd.Timestamp(x[0]).isocalendar()
            eski[(y, h)] = x
    return (list(eski.values()) + yeni)[-190:]


def hesapla(R):
    """Geçmişten bugünün özeti; saf hesap, ağ kullanmaz."""
    df = pd.DataFrame([x[:6] for x in R], columns=["t", "au"] + [k for k, _ in KOD]).set_index("t").astype(float)
    hac = pd.DataFrame([x[6:10] for x in R], columns=[k for k, _ in KOD], index=df.index).astype(float)
    df.index = hac.index = pd.to_datetime(df.index)
    oran = df[[k for k, _ in KOD]].div(df["au"], axis=0)
    for k in FON:  # pay bölünmesi: oran bir anda katlanırsa öncesi yeni ölçeğe çekilir
        d = oran[k].dropna()
        for a, b in zip(d.index[:-1], d.index[1:]):
            c = d[b] / d[a]
            if c > 1.8 or c < 0.55:
                oran.loc[oran.index <= a, k] *= c
    hf = oran.resample("W").last().dropna(how="all").tail(PENCERE + 1)
    son, au = df.index[-1], float(df["au"].iloc[-1])

    def once(k, gun):  # şu an, o güne göre altının kaç puan önünde ya da gerisinde?
        d = oran[k].dropna()
        d0 = d[d.index <= son - pd.Timedelta(days=gun)]
        return None if not len(d0) or (son - d0.index[-1]).days > gun + 10 else _r((d.iloc[-1] / d0.iloc[-1] - 1) * 100)

    F = []
    for k in FON:
        s = hf[k].dropna()
        if pd.isna(df[k].iloc[-1]) or len(s) < 26:
            continue
        taban = s.quantile(.10)  # fonun kendi içindeki altına en yakın işlem gördüğü seviye (yaklaşık)
        F.append({"k": k, "p": _r(df[k].iloc[-1], 2), "gr": _r(oran[k].iloc[-1], 5), "faz": _r(max(0.0, (oran[k].iloc[-1] / taban - 1) * 100)),
                  "oyn": _r((s.quantile(.90) / taban - 1) * 100), "d3": once(k, 91), "d12": once(k, 365), "h": _r(hac[k].tail(20).median(), 0)})
    if not F:
        raise ValueError("fon verisi yetersiz")
    en = min(f["faz"] for f in F)
    fon = min([f for f in F if f["faz"] <= en + YAKIN], key=lambda f: f["oyn"])["k"]
    S = None
    s = (hf["ALTIN.S1"] * 100 - 1).dropna() * 100
    if not pd.isna(df["ALTIN.S1"].iloc[-1]) and len(s) >= 26:
        prim = (oran["ALTIN.S1"].iloc[-1] * 100 - 1) * 100
        S = {"p": _r(df["ALTIN.S1"].iloc[-1], 2), "prim": _r(prim), "min": _r(s.min()), "med": _r(s.median()), "max": _r(s.max()),
             "limit": _r(au * (1 + ESIK / 100) / 100, 2), "esik": ESIK, "d3": once("ALTIN.S1", 91), "d12": once("ALTIN.S1", 365),
             "h": _r(hac["ALTIN.S1"].tail(20).median(), 0)}
    return {"date": son.date().isoformat(), "au": _r(au, 0), "f": F, "s1": S, "fon": fon,
            "sec": "ALTIN.S1" if S and S["prim"] <= ESIK else fon, "from": hf.index[0].date().isoformat(), "n": len(hf)}


def uret(gun, evds, http_al, gram, eski=None, is_gunu=lambda d: d.weekday() < 5):
    """(çıktı, durum). Eksik günleri bültenden tamamlar; bülten henüz çıkmadıysa eldeki son günle hesaplar."""
    R = json.load(open(DOSYA, encoding="utf-8")).get("r", []) if os.path.exists(DOSYA) else []
    var, g = {x[0] for x in R}, pd.Timestamp(gun).date()
    son = pd.Timestamp(max(var)).date() if var else g - timedelta(days=7)
    eksik, d = [], max(son + timedelta(days=1), g - timedelta(days=14))
    while d <= g:
        if is_gunu(d) and d.isoformat() not in var:
            eksik.append(d)
        d += timedelta(days=1)
    msg = None
    if eksik:
        v, hata = evds(["TP.ALTINPIYASA.KAP03", "TP.DK.USD.S.YTL"], eksik[0] - timedelta(days=15), g)
        yi = None
        try:
            ons, usd = v["TP.ALTINPIYASA.KAP03"].dropna(), v["TP.DK.USD.S.YTL"].dropna()
            yi = (ons * usd.reindex(ons.index, method="ffill") / 31.1034768).dropna()
        except Exception:  # noqa: BLE001
            msg = f"yurt içi altın alınamadı: {hata}"[:100]
        for d in eksik:
            try:
                b = bulten(d, http_al)
            except Exception as e:  # noqa: BLE001
                msg = f"{d} bülteni yok ({type(e).__name__})"
                continue
            t = pd.Timestamp(d)
            au = float(yi.asof(t)) if yi is not None and len(yi) and yi.index[0] <= t and (t - yi[:t].index[-1]).days <= 4 else float(gram.asof(t))
            R.append([d.isoformat(), round(au, 2)] + [b.get(k, (None, None))[0] for k, _ in KOD] + [b.get(k, (None, None))[1] for k, _ in KOD])
        R = seyrelt(sorted(R), g)
        with open(DOSYA, "w", encoding="utf-8") as f:
            f.write('{"r":[\n' + ",\n".join(json.dumps(x, separators=(",", ":")) for x in R) + "\n]}\n")
    if not R:
        return eski, {"ok": False, "msg": msg or "geçmiş yok"}
    c = hesapla(R)
    return c, {"ok": (g - pd.Timestamp(c["date"]).date()).days <= 5, "msg": msg}
