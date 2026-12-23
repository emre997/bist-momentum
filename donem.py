"""Geçmişte benzer dönemler (data.json → donem): borsanın zayıf dönemleri ve altının derin düşüş dönemleri.

Yalnız anlatır; hiçbir alım satım kararına girmez. Tanımlar baştan sabitlendi (araştırma notları EK 9, 11, 13):
- Borsa: BIST100'ün 200 günlük ortalamasının altında geçen, en az 21 iş günlük dönemler (10 iş gününe kadar ara birleşir), 2010'dan beri.
- Altın: ons, 5 yıllık zirvesinden en az %25 düşük ve 200 günlük ortalamasının en az %8 altında (motor.altin_benzer).
Her dönemin ilk gününde ölçülen koşullar -1 / 0 / +1 olarak yazılır; bugünle aynı sınıfa düşenler sayılır.
Biten eski dönemler donemler.json içinde sabittir (Yahoo'nun eski BIST100 verisinde eksik günler var); motor yalnız sonrakileri ekler.
Dönemlerin nedeni burada değil, donem.js içindedir (elle, kaynaktan yazılır).
"""
import json
import os

import numpy as np
import pandas as pd


DOSYA = "donemler.json"


def _r(x, n=0):
    return None if x is None or not np.isfinite(x) else (int(round(float(x))) if n == 0 else round(float(x), n))


def sinif(x, alt, ust):
    return None if x is None or not np.isfinite(x) else (1 if x >= ust else -1 if x <= alt else 0)


def degisim(s, t, k, oran=True):
    """t gününde bilinen değer ile k iş günü öncesinin farkı (oran: yüzde, değilse puan)."""
    s = s[s.index <= t]
    if len(s) <= k or (t - s.index[-1]).days > 10:
        return None
    a, b = float(s.iloc[-1 - k]), float(s.iloc[-1])
    return (b / a - 1) * 100 if oran else b - a


def endeks_duzelt(x):
    """BIST100'den 2020'de iki sıfır atıldı; kaynak eski günleri düzeltmediyse burada düzeltilir."""
    x = x.dropna().astype(float).copy()
    r = (x / x.shift(1)).values
    for i in np.where((r < 0.05) | (r > 20))[0]:
        x.iloc[:i] *= x.iloc[i] / x.iloc[i - 1]
    return x


def zayif(x, bas="2010-01-01", bosluk=10, enaz=21):
    """Borsanın zayıf dönemleri: (biten dönemler, süren dönem ya da None)."""
    s = x.rolling(200).mean()
    al = ((x < s) & s.notna()).values
    E = []
    for j in np.where(al)[0]:
        if E and j - E[-1][1] <= bosluk:
            E[-1][1] = int(j)
        else:
            E.append([int(j), int(j)])
    n, out, suren = len(x), [], None
    for a, b in E:
        if x.index[a] < pd.Timestamp(bas):
            continue
        acik = b == n - 1
        if not acik and b - a + 1 < enaz:
            continue
        e = min(b + 1, n - 1)
        g = lambda k: _r((x.iloc[e + k] / x.iloc[e] - 1) * 100) if not acik and e + k < n else None
        o = {"s": x.index[a].date().isoformat(), "e": x.index[e].date().isoformat(), "ay": _r((x.index[e] - x.index[a]).days / 30.44, 1),
             "dd": _r((x.iloc[a:b + 1].min() / x.iloc[a] - 1) * 100), "r6": g(126), "r12": g(252)}
        if acik:
            suren = o
        else:
            out.append(o)
    return out, suren


def ay_ekle(ay, k):
    return (pd.Period(ay, "M") + k).strftime("%Y-%m")


def tl_faiz(K, t):
    """(TL faizi % net, 6 ay öncesine göre fark, reel faiz) — PPF'nin aylık net getirisinden ve TÜFE'den; t'den önceki son bilinen aylarla."""
    ix, p, c = {a: i for i, a in enumerate(K["ay"])}, K["s"]["ppf"], K["s"]["tufe"]
    m = ay_ekle(t.strftime("%Y-%m"), -1)

    def oran(a):
        i = ix.get(a)
        return None if not i or p[i] is None or p[i - 1] is None else ((p[i] / p[i - 1]) ** 12 - 1) * 100
    if m not in ix and oran(ay_ekle(m, -1)) is not None:
        m = ay_ekle(m, -1)
    f, f6 = oran(m), oran(ay_ekle(m, -6))
    enf = None
    for a in ([m] if t.day >= 5 else []) + [ay_ekle(m, -1), ay_ekle(m, -2)]:
        i = ix.get(a)
        if i is not None and i >= 12 and c[i] is not None and c[i - 12] is not None:
            enf = (c[i] / c[i - 12] - 1) * 100
            break
    return f, None if f is None or f6 is None else f - f6, None if f is None or enf is None else f - enf


def benzer(eps, k, enaz):
    """Bugünkü sınıflarla en çok eşleşen dönemlerin başlangıçları ve eşleşme sayısı."""
    say = [sum(a is not None and a == b for a, b in zip(e["k"], k)) for e in eps]
    en = max(say) if say else 0
    return {"say": en, "kac": len(k), "s": [e["s"] for e, n in zip(eps, say) if n == en] if en >= enaz else []}


def zincir(S, gram, wti, kiyas, t):
    """Öğren ekranındaki neden zincirlerinin bugünkü değerleri. Yalnız gösterilir; eksik olan boş geçilir."""
    d = lambda s, k, oran=True, n=1: None if s is None else _r(degisim(s, t, k, oran), n)
    f, fd, re = tl_faiz(kiyas, t)
    return {"us10_12": d(S["tnx"], 252, False, 2), "us10_6": d(S["tnx"], 126, False, 2), "dxy_12": d(S["dxy"], 252), "ons_12": d(S["ons"], 252), "gram_12": d(gram, 252),
            "usd_3": d(S["usd"], 63), "gram_3": d(gram, 63), "bist_3": d(S["xu"], 63), "spx_3": d(S["spx"], 63), "ons_3": d(S["ons"], 63), "wti_6": d(wti, 126),
            "faiz_6": _r(fd, 1), "reelf": _r(re, 1)}


def uret(gun, tek_seri, altin_benzer, kiyas, eski=None):
    """(çıktı, durum). Günde bir kez hesaplanır; aynı gün için hazırsa olduğu gibi döner."""
    gun = pd.Timestamp(gun)
    if eski and eski.get("at") == gun.date().isoformat() and "zincir" in eski:
        return eski, {"ok": True, "msg": "bugün hesaplandı"}
    al = lambda t: tek_seri(t, period="max", zorunlu=False)
    ham = {k: al(t) for k, t in dict(xu="XU100.IS", usd="TRY=X", spx="^GSPC", irx="^IRX", tnx="^TNX", dxy="DX-Y.NYB", ons="GC=F").items()}
    yok = [k for k, s in ham.items() if s is None or len(s.dropna()) < 1000]
    if yok:
        raise ValueError("uzun seri alınamadı: " + ", ".join(yok))
    S = {k: s.dropna().astype(float)[lambda q: q.index <= gun] for k, s in ham.items()}
    S["xu"] = endeks_duzelt(S["xu"])

    def kb(t):
        t = pd.Timestamp(t)
        u, w = degisim(S["usd"], t, 63), degisim(S["spx"], t, 63)
        f, fd, re = tl_faiz(kiyas, t)
        return {"v": [_r(u, 1), _r(fd, 1), _r(w, 1), _r(re, 1)], "k": [sinif(u, -3, 8), sinif(fd, -1, 1), sinif(w, -5, 5), None if re is None else (1 if re >= 0 else -1)]}

    def ka(t):
        t = pd.Timestamp(t)
        v = [degisim(S["irx"], t, 252, False), degisim(S["tnx"], t, 252, False), degisim(S["dxy"], t, 252)]
        return {"v": [_r(v[0], 2), _r(v[1], 2), _r(v[2], 1)], "k": [sinif(v[0], -.5, .5), sinif(v[1], -.5, .5), sinif(v[2], -5, 5)]}

    sabit = json.load(open(DOSYA, encoding="utf-8")) if os.path.exists(DOSYA) else {"borsa": [], "altin": []}
    B, sb = zayif(S["xu"], sabit["borsa"][-1]["e"] if sabit["borsa"] else "2010-01-01")
    for e in B:
        e.update(kb(e["s"]))
    B = sabit["borsa"] + B
    son = S["xu"].index[-1]
    med = lambda x: _r(np.median(x), 1) if len(x) else None
    r12 = [e["r12"] for e in B if e["r12"] is not None]
    nb = kb(son)
    borsa = {"eps": B[::-1], "now": sb, "bugun": nb, "ben": benzer(B[::-1], nb["k"], 3),
             "sum": {"n": len(B), "ayMed": med([e["ay"] for e in B]), "ayMin": min(e["ay"] for e in B), "ayMax": max(e["ay"] for e in B),
                     "uzun": sum(e["ay"] > 6 for e in B), "r12Med": _r(np.median(r12)), "r12Min": min(r12), "r12Max": max(r12)}}

    G = altin_benzer(S["ons"], gun, en_fazla=40)
    o = S["ons"]
    gram = o * S["usd"].reindex(o.index.union(S["usd"].index)).ffill().reindex(o.index)
    ix = {a: i for i, a in enumerate(kiyas["ay"])}

    def ppf12(t):
        a = t[:7]
        i, j, p = ix.get(a), ix.get(ay_ekle(a, 12)), kiyas["s"]["ppf"]
        return None if i is None or j is None or p[i] is None or p[j] is None else _r((p[j] / p[i] - 1) * 100)
    A, esk = [], sabit["altin"]
    for e in G["eps"]:
        if esk and e["start"] <= esk[0]["e"]:
            continue
        i = o.index.get_loc(pd.Timestamp(e["start"]))
        tl = lambda k: _r((gram.iloc[i + k] / gram.iloc[i] - 1) * 100) if i + k < len(gram) and np.isfinite(gram.iloc[i]) else None
        A.append({"s": e["start"], "e": e["end"], "dd": e["depth"], "rec": e["rec"], "r3": e["r3"], "r6": e["r6"], "r12": e["r12"],
                  "t3": tl(63), "t6": tl(126), "t12": tl(252), "p12": ppf12(e["start"]), **ka(e["start"])})
    A += esk  # en yeni önce
    na = ka(o.index[-1])
    altin = {"eps": A, "now": G["now"], "bugun": na, "ben": benzer(A, na["k"], 2), "sum": G["sum"], "rule": G["rule"]}
    try:
        w = al("CL=F")
        w = None if w is None or len(w.dropna()) < 200 else w.dropna().astype(float)[lambda q: q.index <= gun]
        z = zincir(S, gram.dropna(), w, kiyas, son)
    except Exception:
        z = None  # yalnız Öğren ekranındaki «şu an» satırları boş kalır
    return {"at": gun.date().isoformat(), "borsa": borsa, "altin": altin, "zincir": z}, {"ok": True, "msg": None}
