"""Piyasa nabzı: Liste sekmesindeki bilgi kartının verisi (data.json → nabiz).

Yalnız durumu anlatır; alım satım kararını, listeyi ya da boştaki para kuralını etkilemez.
- gen: hisselerin yüzde kaçı yükselişte (kısa: 9 günlük ortalama 21 günlüğün üstünde; uzun: fiyat 200 günlük ortalamanın üstünde)
- faiz: PPF'nin izlediği brüt faiz ile son 12 aylık enflasyon farkı; bugün, 3 ay ve 1 yıl önce
- yab: yurt dışı yerleşiklerin haftalık net hisse alımı, milyon dolar (TCMB EVDS, TP.MKNETHAR.M7; stok M1)
"""
import pandas as pd

YAB_AKIS, YAB_STOK = "TP.MKNETHAR.M7", "TP.MKNETHAR.M1"


def _r(x, n=1):
    return None if x is None or pd.isna(x) else round(float(x), n)


def genislik(C, e9, e21, s200):
    """Her gün için iki oran (%): kısa vadeli trendi yukarı olanlar, 200 günlük ortalamanın üstünde olanlar."""
    var = C.notna() & (C.notna().cumsum() > 60)
    kisa = (((e9 > e21) & var).sum(axis=1) / var.sum(axis=1).where(lambda x: x >= 100) * 100).dropna()
    uz = C.notna() & s200.notna()
    uzun = (((C > s200) & uz).sum(axis=1) / uz.sum(axis=1).where(lambda x: x >= 100) * 100).dropna()
    return kisa, uzun


def gen_ozet(kisa, uzun, gun):
    kisa, uzun = kisa[kisa.index <= gun], uzun[uzun.index <= gun]
    if len(kisa) < 30 or len(uzun) < 30:
        return None
    hk = kisa.resample("W").last().dropna().tail(53)
    hu = uzun.resample("W").last().reindex(hk.index)
    return {"kisa": _r(kisa.iloc[-1]), "uzun": _r(uzun.iloc[-1]), "kisaOnce": _r(kisa.iloc[-22]), "uzunOnce": _r(uzun.iloc[-22]),
            "seriK": [_r(x, 0) for x in hk], "seriU": [_r(x, 0) for x in hu],
            "from": hk.index[0].date().isoformat(), "to": min(hk.index[-1], pd.Timestamp(gun)).date().isoformat()}


def yab_ozet(akis, stok):
    akis = akis.dropna().sort_index()
    if len(akis) < 9:
        return None
    return {"t": akis.index[-1].date().isoformat(), "son": _r(akis.iloc[-1]), "d4": _r(akis.iloc[-4:].sum()), "d4Once": _r(akis.iloc[-8:-4].sum()),
            "stok": _r(stok.dropna().iloc[-1], 0) if stok is not None and len(stok.dropna()) else None,
            "seri": [_r(x, 0) for x in akis.tail(26)], "from": akis.tail(26).index[0].date().isoformat()}


def uret(gun, C, e9, e21, s200, faiz_fn, evds_fn, eski=None):
    """(nabiz, kaynak durumu) döndürür. Bir parça alınamazsa o parça boş kalır; yabancı verisinde eski kayıt korunur."""
    eski, out, hata = eski or {}, {}, []
    try:
        out["gen"] = gen_ozet(*genislik(C, e9, e21, s200), gun)
    except Exception as e:
        hata.append(f"genişlik: {type(e).__name__}")
    try:
        f = {"simdi": faiz_fn(gun), "ay3": faiz_fn(gun - pd.DateOffset(months=3)), "yil1": faiz_fn(gun - pd.DateOffset(years=1))}
        out["faiz"] = {k: ({"rate": v["rate"], "infl12": v["infl12"], "real": v["real"]} if v else None) for k, v in f.items()} if f["simdi"] else None
        if out["faiz"]:                                                      # satırdaki küçük çizgi: son 12 ayın reel faizi
            out["faiz"]["seri"] = [v["real"] for v in (faiz_fn(gun - pd.DateOffset(months=i)) for i in range(12, -1, -1)) if v]
    except Exception as e:
        hata.append(f"faiz: {type(e).__name__}")
    try:
        veri, h = evds_fn([YAB_AKIS, YAB_STOK], (gun - pd.Timedelta(days=400)).date(), gun.date())
        y = yab_ozet(veri[YAB_AKIS], veri[YAB_STOK]) if veri and not h else None
        if y is None:
            hata.append(f"yabancı: {h or 'veri az'}")
        out["yab"] = y or eski.get("yab")
    except Exception as e:
        hata.append(f"yabancı: {type(e).__name__}")
        out["yab"] = eski.get("yab")
    return out, {"ok": not hata, "msg": "; ".join(hata)[:160] or None}
