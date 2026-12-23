"""Bilgi göstergeleri: satış sınırı, kilit riski işaretleri, borsanın dönüşü, birlikte hareket. Hiçbiri alım satım kararını değiştirmez."""
import json
import math

import numpy as np
import pandas as pd

KAT, YUKSELEN, DUZGUN = 3.0, 0.65, 0.95          # EK 15'te denenen sınırlar; ≥2 işaret = kilit riski
A9, A21 = 2 / 10, 2 / 22


def satis_siniri(e9, e21, adim):
    """Yarınki kapanış bu fiyatın altındaysa 9 günlük ortalama 21 günlüğün altına iner (kesin hesap). Fiyat adımına yukarı yuvarlanır:
    kapanış zaten adımlı olduğundan «altında» sözü tam doğru kalır."""
    p = ((1 - A21) * e21 - (1 - A9) * e9) / (A9 - A21)
    if not np.isfinite(p) or p <= 0:
        return None
    a = adim(p)
    return round(math.ceil(round(p / a, 6)) * a, 2)


def isaretler(C, xu):
    """Hisse başına [kat, yükselen gün %, düzgünlük] — son gün için. Kat: 12 ayda (son ay hariç) hissenin katı / BIST100'ün katı."""
    x = xu.reindex(C.index).ffill()
    xm = float(x.iloc[-22] / x.iloc[-253]) if len(C) > 252 else np.nan
    kat = (C.iloc[-22] / C.iloc[-253]) / xm if len(C) > 252 else pd.Series(np.nan, C.columns)
    r = C.pct_change(fill_method=None).iloc[-60:]
    up = (r > 0).sum() / 60
    Y = np.log(C.iloc[-90:].where(C.iloc[-90:] > 0))
    t = np.arange(90) - 44.5
    out = {}
    for k in C.columns:
        y = Y[k].values
        r2 = 0.0
        if np.isfinite(y).all() and y.std() > 0:
            c = float(np.corrcoef(t, y)[0, 1])
            r2 = c * c if c > 0 else 0.0
        a = float(kat[k]) if np.isfinite(kat[k]) else 0.0
        out[k] = (a, float(up[k]), r2)
    return out


def isaret_ozeti(s):
    """≥1 işaret varsa [işaret sayısı, kat, yükselen gün %, düzgünlük %]; yoksa None."""
    n = int(s[0] > KAT) + int(s[1] > YUKSELEN) + int(s[2] > DUZGUN)
    return [n, round(s[0], 1), round(s[1] * 100), round(s[2] * 100)] if n else None


def donus(xu, sma, gun):
    """Borsa en az 20 iş günü zayıf kaldıktan sonra güçlüye döndüyse dönüş günü ve üstünden geçen iş günü (ilk 20 gün)."""
    ok = (xu > sma)[sma.notna()]
    ok = ok[ok.index <= gun].values
    i = len(ok) - 1
    if i < 20 or not ok[i]:
        return None
    n = 0
    while i - n >= 0 and ok[i - n]:
        n += 1
    if n > 20 or i - n - 19 < 0 or ok[i - n - 19:i - n + 1].any():
        return None
    g = (xu > sma)[sma.notna()]
    return {"date": g[g.index <= gun].index[-n].date().isoformat(), "gun": n - 1}


def birlik_yaz(C, gun, yol="birlik.json", en_az_gun=5):
    """Haftada bir: son 60 günün getirileri, hisse başına 60 harf. Telefon elindeki hisselerin birlikte hareketini bununla hesaplar
    (portföy telefondan çıkmaz). Harf = 35 + (z + 3,5) x 8; eksik gün '!'."""
    try:
        with open(yol, encoding="utf-8") as f:
            eski = pd.Timestamp(json.load(f)["t"])
        if (C.index > eski).sum() < en_az_gun and eski <= gun:
            return False
    except Exception:
        pass
    R = np.log(C.where(C > 0)).diff().iloc[-60:]
    s = {}
    for k in R.columns:
        r = R[k].values
        m = np.isfinite(r)
        if m.sum() < 45 or not np.nanstd(r) > 0:
            continue
        z = np.clip((r - np.nanmean(r)) / np.nanstd(r), -3.5, 3.5)
        s[k] = "".join(chr(35 + int(round((q + 3.5) * 8))) if np.isfinite(q) else "!" for q in z)
    if len(s) < 100:
        raise ValueError("birlikte hareket için yeterli hisse yok")
    with open(yol, "w", encoding="utf-8") as f:
        json.dump({"t": pd.Timestamp(gun).date().isoformat(), "n": 60, "s": s}, f, ensure_ascii=False, separators=(",", ":"))
    return True
