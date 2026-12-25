"""Altın açık mı, kapalı mı? Ons ve gram için iki kural, ABD faiziyle ve faizsiz: dört hâl. Parasız denenir, Altın ekranında gösterilir.
Boştaki paranın yerini belirleyen canlı kurala (motor.py, ay sonu kararı) hiçbir etkisi yoktur; hesap hatası ana akışı bozmaz.

Kural (2026 taramasından, ayarlar baştan yazılı ve değişmez):
  ons   açık kalma şartı: 75 günlük ortalama 250 günlüğün üstünde
  gram  aynı şart YA DA dolar son 189 iş gününde PPF'den çok kazandırdı
  faizli hâlde ikisine de «YA DA ABD 10 yıllık faizi 126 iş günü öncekinden düşük» eklenir
  açılış  şart varken ve ons 75 günlük ortalamasının altındayken; kapanış  şartların hepsi bozulunca
  gramda ek: altın 10 iş gününde %20'den çok artmışsa sıçrama sönene kadar kapalı
İşaret bitmiş günün kapanışında verilir (ABD piyasası akşam açıktır, yarım gün kullanılmaz), kâğıt üstündeki işlem ertesi kapanışta yapılır.
altin_kural.json her iş günü için bir satır tutar: son 3 gün her akşam yeniden hesaplanır, daha eskisi değişmez."""
import json
import os

import numpy as np
import pandas as pd

DOSYA = "altin_kural.json"
KISA, UZUN, FAIZ, DOLAR = 75, 250, 126, 189
SICRA_GUN, SICRA = 10, 0.20
YENIDEN = 3
MASRAF, TASIMA = {"gram": 0.002, "ons": 0.001}, {"gram": 0.0035, "ons": 0.0025}        # her alış ve satışta; altını taşımanın yıllık gideri
HAL = {"g": ("gram", False), "gf": ("gram", True), "o": ("ons", False), "of": ("ons", True)}
SUTUN = ["ons", "usd", "tnx", "irx", "ppf", "g", "gf", "o", "of", "sic", "canli"]       # günlük satırın sırası; g…of: sıçramasız durum


def _r(x, n=2):
    return None if x is None or not np.isfinite(x) else round(float(x), n)


# ---------------------------------------------------------------- ölçüler
def tablo(ons, usd, tnx, irx, ppf_net):
    """Ons'un işlem günlerinde bütün ölçüler ve şartlar."""
    ons = ons[ons.index.dayofweek < 5].astype(float)
    ix = ons.index

    def son(s):
        s = s[~s.index.duplicated(keep="last")].astype(float)
        return s.reindex(s.index.union(ix)).ffill().reindex(ix)
    T = pd.DataFrame({"ons": ons, "usd": son(usd), "tnx": son(tnx), "irx": son(irx)})
    T["gram"] = T.ons * T.usd / 31.1035
    T["kisa"], T["uzun"] = ons.rolling(KISA).mean(), ons.rolling(UZUN).mean()
    T["ppf"] = son((1 + ppf_net).cumprod())
    oran = T.usd / T.ppf
    T["tr"], T["dl"], T["fz"] = T.kisa > T.uzun, oran > oran.shift(DOLAR), T.tnx < T.tnx.shift(FAIZ)
    T["al"] = T.ons < T.kisa
    T["s10"] = T.gram / T.gram.shift(SICRA_GUN) - 1
    T["sic"] = T.s10 > SICRA
    return T


def sart(T, hal):
    tur, faizli = HAL[hal]
    s = T.tr | T.dl if tur == "gram" else T.tr
    return s | T.fz if faizli else s


def sicrama(gram, gunler):
    """Bugün ekranının uyarısı: son kapanış 10 iş günü öncesinin %20'den çok üstünde mi? gunler: BIST işlem günleri. Kararı değiştirmez."""
    s = gram.reindex(gram.index.union(gunler)).ffill().reindex(gunler).dropna()
    x = s / s.shift(SICRA_GUN) - 1
    v = (x > SICRA).values
    i = len(v) - 1
    out = {"t": s.index[-1].date().isoformat(), "x": _r(x.iloc[-1] * 100, 1), "on": bool(v[-1]), "once": _r(s.iloc[-1 - SICRA_GUN], 0), "sinir": _r(s.iloc[-1 - SICRA_GUN] * (1 + SICRA), 0)}
    if v[-1]:                                                     # süren sıçrama ne zaman başladı
        while i and v[i - 1]:
            i -= 1
        return {**out, "bas": s.index[i].date().isoformat(), "bit": None}
    while i and not v[i - 1] and len(v) - i < 30:                 # son 30 iş gününde sönen varsa söndüğü gün
        i -= 1
    return {**out, "bas": None, "bit": s.index[i].date().isoformat() if i and v[i - 1] else None}


# ---------------------------------------------------------------- günlük kayıt
def _acik(satir, hal):
    s = dict(zip(SUTUN, satir))
    return bool(s[hal] and not (hal[0] == "g" and s["sic"]))


def kaydet(D, T, canli):
    """Yeni günleri ekler, son 3 günü yeniler. D: altin_kural.json; canli(gün): İvme'nin o gün geçerli kararı («ALTIN»/«PPF»)."""
    L = D["gun"]
    eski = sorted(L)
    kalan = [g for g in eski if g <= eski[-1 - YENIDEN]] if len(eski) > YENIDEN else eski[:1]
    son = kalan[-1]
    D["gun"] = L = {g: L[g] for g in kalan}
    durum = {h: bool(dict(zip(SUTUN, L[son]))[h]) for h in HAL}
    S = {h: sart(T, h) for h in HAL}
    onceki = pd.Timestamp(son)
    for h in HAL:
        D["gec"][h] = [x for x in D["gec"][h] if x[0] <= son]
    for t in T.index[T.index > onceki]:
        q = T.loc[t]
        p0, p1 = T.ppf.asof(onceki), q.ppf
        for h in HAL:
            if durum[h] and not S[h].at[t]:
                durum[h] = False
            elif not durum[h] and S[h].at[t] and q.al:
                durum[h] = True
        g = t.date().isoformat()
        L[g] = [_r(q.ons, 2), _r(q.usd, 4), _r(q.tnx, 3), _r(q.irx, 3), _r(p1 / p0 - 1, 6), *(int(durum[h]) for h in HAL), int(bool(q.sic)), int(canli(t) == "ALTIN")]
        for h in HAL:
            a = _acik(L[g], h)
            if a != bool(D["gec"][h][-1][1]):
                D["gec"][h].append([g, int(a), _r(q.gram if HAL[h][0] == "gram" else q.ons, 0)])
        onceki = t
    return D


# ---------------------------------------------------------------- parasız deneme
def yurut(L, bas, tur, istek, vergi=0.0):
    """100 ile başlar. istek[i]: i. günün kapanışında istenen (altında mı). İşlem ertesi kapanışta. (bugün satılsa, en derin düşüş, işlem sayısı)"""
    gun = sorted(L)
    X = {k: np.array([L[g][j] for g in gun], float) for j, k in enumerate(SUTUN[:5])}
    f = X["ons"] * X["usd"] if tur == "gram" else X["ons"]
    bosta = X["ppf"] if tur == "gram" else np.r_[0.0, (1 + X["irx"][:-1] / 100) ** (1 / 252) - 1]
    i0 = next(i for i, g in enumerate(gun) if g >= bas)
    m, tasi = MASRAF[tur], (1 - TASIMA[tur]) ** (1 / 252)
    para, altin, mal, tepe, dus, n = 100.0, False, 0.0, 100.0, 0.0, 0
    for i in range(i0 + 1, len(gun)):
        ist = bool(istek[max(0, i - 2)])
        if ist != altin:
            para *= 1 - m
            n += 1
            if ist:
                mal = para
            else:
                para -= max(0.0, para - mal) * vergi
            altin = ist
        para *= f[i] / f[i - 1] * tasi if altin else 1 + bosta[i]
        tepe = max(tepe, para)
        dus = min(dus, para / tepe - 1)
    if altin:                                                     # açık duran: bugün satılsa ele geçecek para
        para *= 1 - m
        para -= max(0.0, para - mal) * vergi
    return para, dus * 100, n


def deneme(D, vergi):
    L, bas = D["gun"], D["start"]
    gun = sorted(L)
    if gun[-1] < bas:
        return {"bas": bas, "ok": False}
    j = {k: i for i, k in enumerate(SUTUN)}
    al = lambda f: [f(L[g]) for g in gun]
    K = {"g": ("gram", al(lambda s: _acik(s, "g"))), "gf": ("gram", al(lambda s: _acik(s, "gf"))), "ivme": ("gram", al(lambda s: bool(s[j["canli"]]))), "ha": ("gram", al(lambda s: True)), "ppf": ("gram", al(lambda s: False)),
         "o": ("ons", al(lambda s: _acik(s, "o"))), "of": ("ons", al(lambda s: _acik(s, "of"))), "ho": ("ons", al(lambda s: True)), "bono": ("ons", al(lambda s: False))}
    V = {}
    for k, (tur, istek) in K.items():
        p, d, n = yurut(L, bas, tur, istek, vergi if tur == "gram" else 0.0)
        V[k] = [_r(p, 2), _r(d, 1), n]
    ic = [g for g in gun if g > bas]
    ayri = lambda a, b: sum(_acik(L[g], a) != _acik(L[g], b) for g in ic)
    return {"bas": bas, "ok": True, "gun": len(ic), "V": V, "ayri": {"g": ayri("g", "gf"), "o": ayri("o", "of")}}


# ---------------------------------------------------------------- uygulamaya giden özet
def ozet(D, T, vergi):
    t, q = T.index[-1], T.iloc[-1]
    n = len(T) - 1
    e = lambda s, k: s.iloc[n - k]
    c = T.ons.values
    kal = 63                                                      # ortalamaların 3 ay içinde kesişmesi için o sürede gereken ortalama ons fiyatı
    gerek = (c[-(UZUN - kal):].sum() / UZUN - c[-(KISA - kal):].sum() / KISA) / (kal / KISA - kal / UZUN)
    oran = T.usd / T.ppf
    fz_tar = None
    if not q.fz:                                                  # faiz bugünkü yerinde kalırsa, 6 ay önceki değer onu ne zaman geçer
        ileri = T.tnx.values[n - FAIZ + 1:]
        k = np.flatnonzero(ileri > q.tnx)
        if len(k):
            fz_tar = pd.Timestamp(np.busday_offset(t.date(), int(k[0]) + 1, roll="forward")).date().isoformat()
    H = {}
    for h in HAL:
        g = D["gec"][h][-1]
        H[h] = {"a": g[1], "t": g[0], "f": g[2], "s": int(bool(sart(T, h).iloc[-1]))}
    yil10 = (t - pd.DateOffset(years=10)).date().isoformat()

    def acik(h):                                                  # son 10 yılın açık dönemleri: [başlangıç, bitiş]; bitiş yoksa sürüyor
        out, b = [], None
        for g, a, _ in D["gec"][h]:
            if a:
                b = g
            elif b:
                out.append([b, g])
                b = None
        return [x for x in out + ([[b, None]] if b else []) if x[1] is None or x[1] > yil10]
    return {"t": t.date().isoformat(), "ons": _r(q.ons, 0), "gram": _r(q.gram, 0), "usd": _r(q.usd, 2),
            "tr": {"ok": int(q.tr), "k": _r(q.kisa, 0), "u": _r(q.uzun, 0), "ger": _r(gerek, 0)},
            "dl": {"ok": int(q.dl), "d": _r((q.usd / e(T.usd, DOLAR) - 1) * 100, 1), "p": _r((q.ppf / e(T.ppf, DOLAR) - 1) * 100, 1), "kur": _r(e(oran, DOLAR) * q.ppf, 2), "g0": T.index[n - DOLAR].date().isoformat()},
            "fz": {"ok": int(q.fz), "s": _r(q.tnx, 2), "e": _r(e(T.tnx, FAIZ), 2), "g0": T.index[n - FAIZ].date().isoformat(), "tar": fz_tar},
            "al": int(q.al), "s10": _r(q.s10 * 100, 1), "sic": int(q.sic), "H": H, "acik": {"g": acik("g"), "o": acik("o")}, "den": deneme(D, vergi)}


def uret(bugun, ons, usd, tnx, irx, ppf_net, canli, ayar, dosya=DOSYA):
    """(data.json → gold.kural, sağlık satırı). bugun: takvim günü; yalnız ondan önceki, bitmiş günler kullanılır."""
    if ppf_net is None:
        raise ValueError("PPF getirisi yok")
    with open(dosya, encoding="utf-8") as f:
        D = json.load(f)
    ons = ons[ons.index < pd.Timestamp(bugun)].dropna()
    T = tablo(ons, usd, tnx, irx, ppf_net)
    if len(T) < UZUN + 20 or not np.isfinite(T.iloc[-1][["kisa", "uzun", "tnx", "irx", "ppf"]].astype(float)).all() or not 0 < T.tnx.iloc[-1] < 25:
        raise ValueError("ons, ABD faizi ya da PPF serisi eksik")
    if not np.isfinite(T.ppf.iloc[-1 - DOLAR]) or not np.isfinite(T.tnx.iloc[-1 - FAIZ]):
        raise ValueError("ABD faizi ya da PPF serisi kısa")
    D["start"] = ayar["shadowStart"]
    D = kaydet(D, T, canli)
    out = ozet(D, T, ayar["goldStopajPct"] / 100)
    gecici = dosya + ".yeni"
    with open(gecici, "w", encoding="utf-8") as f:
        json.dump(D, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(gecici, dosya)
    gec = (pd.Timestamp(bugun) - T.index[-1]).days
    return out, {"ok": gec <= 5, "msg": None if gec <= 5 else f"ons {gec} gündür yenilenmedi", "date": out["t"]}
