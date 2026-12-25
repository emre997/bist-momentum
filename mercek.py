"""Mercek ekranının verisi (mercek.json): aynı rakama başka açıdan bakmak için. Tanımlar EK 62.

Yalnız bilgi verir; listeyi, kararı ya da boştaki paranın yerini etkilemez. Bir parça alınamazsa eski hâli korunur.
- dunya: BIST100 (dolarla), gelişen ülkeler (EEM) ve dünya (ACWI); hiçbirinde temettü yok. Haftalık çizgi, dönem dönem ve yıl yıl değişim
- hisse: borsadaki hisselerin kaçı kazandırdı, kaçı PPF'yi geçti; son 1 ay, bu yıl, son 1 yıl ve yıl yıl
- para: kişilerin ve şirketlerin altın ve döviz hesapları, bireysel borcun ödenmeyen kısmı (TCMB haftalık, EVDS; anahtar ortamdan okunur)
Oranlar (ev, borsa, altın) ve maaş kartı telefonda kiyas.json'dan hesaplanır.
"""
from datetime import date, timedelta

import numpy as np
import pandas as pd

YIL = 10
# kişilerin ve şirketlerin yabancı para hesaplarındaki haftalık değişim, milyon $, kur ve altın fiyatı etkisinden arındırılmış
AKIS = {"ka": ["TP.HPBITABLO5.6"], "kd": ["TP.HPBITABLO5.3"], "ke": ["TP.HPBITABLO5.4", "TP.HPBITABLO5.5"],
        "sa": ["TP.HPBITABLO5.11"], "sd": ["TP.HPBITABLO5.8", "TP.HPBITABLO5.9", "TP.HPBITABLO5.10"]}
AKIS_BAS = date(2014, 2, 28)
STOK = {"ktl": "TP.HPBITABLO2.4", "stl": "TP.HPBITABLO2.5", "kyp": "TP.HPBITABLO4.3", "kau": "TP.HPBITABLO4.7", "syp": "TP.HPBITABLO4.8", "sau": "TP.HPBITABLO4.12", "yptl": "TP.HPBITABLO2.7"}
BORC = {"top": "TP.HPBITABLO6.2", "kart": "TP.HPBITABLO6.16", "iht": "TP.HPBITABLO6.11", "kmh": "TP.HPBITABLO6.13", "tkp": "TP.HPBITABLO6.50", "tkart": "TP.HPBITABLO6.54", "tiht": "TP.HPBITABLO6.53"}
STOK_BAS = date(2024, 6, 28)
PARA_V = 1                                                                    # para bölümünün biçimi değişirse artırılır, veri yeniden çekilir


def _r(x, n=1):
    if x is None or not np.isfinite(x):
        return None
    return round(float(x), n) + 0.0 if n else int(round(float(x)))


def _asof(s, t):
    """t gününde ya da ondan önceki son değer ve günü."""
    i = s.index.searchsorted(pd.Timestamp(t), side="right") - 1
    return (float(s.iloc[i]), s.index[i]) if i >= 0 else (None, None)


def _gun(t):
    return pd.Timestamp(t).date().isoformat()


def yahoo(ticker, bas):
    """Temettü eklenmemiş, bölünmesi düzeltilmiş kapanış (BIST100 de temettüsüz olduğu için iki taraf eşit)."""
    import yfinance as yf
    d = yf.download(ticker, start=bas.isoformat(), auto_adjust=False, progress=False)["Close"]
    d = (d.iloc[:, 0] if isinstance(d, pd.DataFrame) else d).dropna().astype(float)
    if getattr(d.index, "tz", None) is not None:
        d.index = d.index.tz_localize(None)
    if len(d) < 200:
        raise ValueError(f"{ticker} az geldi ({len(d)})")
    return d


# ---------------------------------------------------------------- bizden mi, dünyadan mı?
def dunya(gun, bist_usd, eem, acwi):
    """Üç seri: b (BIST100, dolarla), e (gelişen ülkeler), w (dünya). don: dönem → [taban günü, b %, e %, w %]."""
    S = {"b": bist_usd[bist_usd.index <= gun], "e": eem[eem.index <= gun], "w": acwi[acwi.index <= gun]}
    son = {k: float(v.iloc[-1]) for k, v in S.items()}
    don = {}
    for ad, t0 in [("a1", gun - pd.DateOffset(months=1)), ("yb", pd.Timestamp(gun.year - 1, 12, 31))] + [(str(y), gun - pd.DateOffset(years=y)) for y in (1, 3, 5, YIL)]:
        q = {k: _asof(v, t0) for k, v in S.items()}
        if all(x[0] for x in q.values()):
            don[ad] = [_gun(q["b"][1])] + [_r((son[k] / q[k][0] - 1) * 100, 2) for k in "bew"]
    H = pd.DataFrame({k: v.resample("W-FRI").last() for k, v in S.items()}).ffill()
    H = H[(H.index <= gun) & (H.index > gun - pd.DateOffset(years=YIL, days=8))].dropna()
    t0 = H.index[0]
    out = {"t": _gun(gun), "te": _gun(S["e"].index[-1]), "d0": _gun(t0), "don": don}
    for k in "bew":
        out[k] = [_r(x / H[k].iloc[0] * 100, 2) for x in H[k]]
    out["son"] = [_r(son[k] / H[k].iloc[0] * 100, 2) for k in "bew"]
    yb = {k: _asof(v, pd.Timestamp(gun.year - 1, 12, 31))[0] for k, v in S.items()}
    out["yb"] = [_r(yb[k] / H[k].iloc[0] * 100, 2) for k in "bew"]
    yil = []
    for y in range(gun.year - YIL + 1, gun.year + 1):
        a, b = ({k: _asof(v, pd.Timestamp(q, 12, 31))[0] for k, v in S.items()} for q in (y - 1, y))
        yil.append([y] + [_r((b[k] / a[k] - 1) * 100, 2) for k in "bew"])
    out["yil"] = yil
    r = np.log(H).diff().dropna().iloc[-52:]
    sert = r[r["b"] < np.log(0.97)]
    out["sert"] = {"n": int(len(sert)), "ile": int((sert["e"] < np.log(0.995)).sum())}
    out["h1"] = _r((np.exp(np.log(H["b"]).diff().iloc[-1]) - 1) * 100)          # biten son haftanın hareketi
    return out


# ---------------------------------------------------------------- hisselerin kaçı kazandırdı?
def _hisse_donem(c, xu, adet, t0, t1, ppf):
    """t0 → t1 arasında fiyatı olan bütün hisseler. ppf: aynı sürede vergi sonrası PPF getirisi (oran) ya da None."""
    a, b = c.index.searchsorted(pd.Timestamp(t0), side="right") - 1, c.index.searchsorted(pd.Timestamp(t1), side="right") - 1
    if a < 0 or b <= a:
        return None
    r = (c.iloc[b] / c.iloc[a] - 1).replace([np.inf, -np.inf], np.nan).dropna()
    if len(r) < 50 or ppf is None:
        return None
    ta, tb = c.index[a], c.index[b]
    buyuk = (c.iloc[a] * adet).reindex(r.index).dropna().sort_values(ascending=False).index[:30] if adet is not None else []
    return {"b": _gun(ta), "n": int(len(r)), "gec": int((r > ppf).sum()), "art": int((r > 0).sum()), "med": _r(r.median() * 100, 2), "buy": _r(r.reindex(buyuk).median() * 100, 2) if len(buyuk) == 30 else None,
            "xu": _r((_asof(xu, tb)[0] / _asof(xu, ta)[0] - 1) * 100, 2), "ppf": _r(ppf * 100, 2)}


def hisse(gun, C, xu, adet, ppf_fn, eski=None):
    c = C.ffill(limit=10)                                                    # iki haftadan uzun işlem görmeyen hisse sayılmaz
    eski = eski or {}
    out = {"t": _gun(gun), "d": {}, "yil": [list(x) for x in eski.get("yil") or []]}
    for ad, t0 in (("a1", gun - pd.DateOffset(months=1)), ("yb", pd.Timestamp(gun.year - 1, 12, 31)), ("y1", gun - pd.DateOffset(years=1))):
        i = c.index.searchsorted(t0, side="right") - 1
        x = _hisse_donem(c, xu, adet, t0, gun, ppf_fn(c.index[i], gun)) if i >= 0 else None
        if x:
            out["d"][ad] = x
    if "y1" not in out["d"]:                                                 # PPF ya da fiyat o an alınamadı: kart boşalmasın, eski sayım kalsın
        raise RuntimeError("PPF getirisi ya da fiyat eksik")
    g = gun.year - 1                                                         # biten yıl bir kez yazılır, sonra değişmez
    if g not in [x[0] for x in out["yil"]]:
        a, b = pd.Timestamp(g - 1, 12, 31), pd.Timestamp(g, 12, 31)
        i, j = c.index.searchsorted(a, side="right") - 1, c.index.searchsorted(b, side="right") - 1
        x = _hisse_donem(c, xu, None, a, b, ppf_fn(c.index[i], c.index[j])) if i >= 0 else None
        if x:
            out["yil"].append([g, x["n"], _r(x["gec"] / x["n"] * 100, 0), _r(x["art"] / x["n"] * 100, 0), _r(x["med"], 0), _r(x["xu"], 0), _r(x["ppf"], 0)])
    out["yil"].sort()
    return out


# ---------------------------------------------------------------- herkesin parası nereye gidiyor?
def _cek(evds, kodlar, bas, son):
    """EVDS'ten beşerli gruplar hâlinde çeker; biri bile gelmezse hata verir."""
    out = {}
    for i in range(0, len(kodlar), 5):
        p = kodlar[i:i + 5]
        v, h = evds(p, bas, son)
        if h or not v:
            raise RuntimeError(h or "boş yanıt")
        out.update(v)
    return pd.DataFrame(out).sort_index()


def para(gun, bugun, evds, eski=None):
    eski = eski or {}
    son = bugun if isinstance(bugun, date) else pd.Timestamp(bugun).date()
    if eski.get("v") == PARA_V and son < date.fromisoformat(eski["t"]) + timedelta(days=13):      # cuma biten haftanın verisi izleyen perşembe gelir: o güne kadar sormaya gerek yok
        return eski
    yil_var = {x[0] for x in eski.get("yil") or []}
    bas = min(date(son.year - 2, 12, 20), son - timedelta(days=490)) if len(yil_var) >= son.year - 1 - 2014 else AKIS_BAS     # yılın ilk haftalarında da en az 60 hafta gelsin
    A = _cek(evds, [k for v in AKIS.values() for k in v], bas, son)
    F = pd.DataFrame({ad: A[k].sum(axis=1, min_count=len(k)) for ad, k in AKIS.items()}).dropna()
    B = _cek(evds, list(dict.fromkeys(list(STOK.values()) + list(BORC.values()))), STOK_BAS, son).dropna()
    if len(F) < 60 or len(B) < 60:
        raise RuntimeError(f"veri az ({len(F)}, {len(B)})")
    t = min(F.index[-1], B.index[-1])
    F, B = F[F.index <= t], B[B.index <= t].iloc[-160:]

    def stok(q):
        kur = q[STOK["yptl"]] / 1e3 / q[STOK["kyp"]]                        # bin TL ÷ milyon $ → bankaların o haftaki değerleme kuru
        return {"ktl": _r(q[STOK["ktl"]] / 1e6, 0), "kau": _r(q[STOK["kau"]] / 1e3), "kdv": _r((q[STOK["kyp"]] - q[STOK["kau"]]) / 1e3),
                "stl": _r(q[STOK["stl"]] / 1e6, 0), "sau": _r(q[STOK["sau"]] / 1e3), "sdv": _r((q[STOK["syp"]] - q[STOK["sau"]]) / 1e3), "kur": _r(kur, 2)}

    def borc(q):
        v = {k: float(q[kod]) for k, kod in BORC.items()}
        pay = lambda t_, k: _r(v[t_] / (v[t_] + v[k]) * 100, 2)
        return {"top": _r(v["top"] / 1e6, 0), "kart": _r(v["kart"] / 1e6, 0), "kmh": _r(v["kmh"] / 1e6, 0), "tkp": _r(v["tkp"] / 1e6, 1), "o": pay("tkp", "top"), "ok": pay("tkart", "kart"), "oi": pay("tiht", "iht")}

    once = B[B.index <= t - pd.Timedelta(days=364)]
    n, ilk = min(len(F), 60), F.index[0].year + 1                            # 2014'ün ilk iki ayı yok, bu yüzden 2015'ten başlar
    yil = [list(x) for x in eski.get("yil") or [] if x[0] < ilk]
    for y in range(ilk, t.year + 1):                                         # baştan sona elde olan yıllar yeniden toplanır
        q = F[F.index.year == y].sum() / 1e3
        yil.append([y] + [_r(q[k]) for k in ("ka", "kd", "ke", "sa", "sd")])
    return {"v": PARA_V, "t": _gun(t), "at": _gun(son) if eski.get("t") != _gun(t) else eski.get("at") or _gun(son), "stok": stok(B.iloc[-1]), "once": stok(once.iloc[-1]) if len(once) else None,
            "f0": _gun(F.index[-n]), "akis": {k: [_r(x, 0) for x in F[k].iloc[-n:]] for k in F}, "yil": yil,
            "borc": {"son": borc(B.iloc[-1]), "once": borc(once.iloc[-1]) if len(once) else None, "tonce": _gun(once.index[-1]) if len(once) else None, "d0": _gun(B.index[0]),
                     "ok": [_r(x, 2) for x in B[BORC["tkart"]] / (B[BORC["tkart"]] + B[BORC["kart"]]) * 100], "oi": [_r(x, 2) for x in B[BORC["tiht"]] / (B[BORC["tiht"]] + B[BORC["iht"]]) * 100]}}


# ---------------------------------------------------------------- hepsi
def uret(gun, bugun, C, xu, usd, adet, uzun, ppf_fn, evds, eski=None, duzelt=lambda x: x, indir=yahoo):
    """(mercek.json içeriği, kaynak durumu). uzun(ticker): uzun geçmişli seri; ppf_fn(t0, t1): vergi sonrası PPF getirisi (oran)."""
    eski, hata = eski or {}, []
    gun = pd.Timestamp(gun)
    out = {"t": _gun(gun)}
    try:
        X, U = duzelt(uzun("XU100.IS")), uzun("TRY=X")
        X, U = (pd.concat([a[a.index < b.index[0]], b]) for a, b in ((X, xu.dropna()), (U, usd.dropna())))    # yakın günler motorun tamamladığı seriden
        bd = (X / U.reindex(X.index.union(U.index)).ffill().reindex(X.index)).dropna()
        bas = pd.Timestamp(bugun)
        dis = lambda t: (lambda s: s[s.index < bas])(indir(t, (gun - pd.DateOffset(years=YIL + 1, days=20)).date()))     # ABD'de bitmemiş gün kullanılmaz
        out["dunya"] = dunya(gun, bd, dis("EEM"), dis("ACWI"))
    except Exception as e:
        hata.append(f"dünya: {type(e).__name__} {e}"[:70])
        out["dunya"] = eski.get("dunya")
    try:
        out["hisse"] = hisse(gun, C, xu, adet, ppf_fn, eski.get("hisse"))
    except Exception as e:
        hata.append(f"hisse: {type(e).__name__} {e}"[:70])
        out["hisse"] = eski.get("hisse")
    try:
        out["para"] = para(gun, bugun, evds, eski.get("para"))
    except Exception as e:
        hata.append(f"para: {type(e).__name__} {e}"[:70])
        out["para"] = eski.get("para")
    return out, {"ok": not hata, "msg": "; ".join(hata)[:160] or None, "date": (out.get("para") or {}).get("t")}
