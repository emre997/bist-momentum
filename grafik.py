"""Grafik verisi (yalnız gösterim): BIST100 ve gram altının 1/3/10 yılı, geçmiş düşüşlerin çizgileri, sektör haritası,
yanına eklenen çizgiler (dolar/TL, TL faizi, ABD reel faizi, dolar endeksi) ve olaylardan sonraki hareketler (olaylar.json).
grafik.json ve data.json → harita. Hiçbir alım satım kararına girmez."""
import json
import time

import numpy as np
import pandas as pd

SEKTOR_AD = {"Financial Services": "F", "Industrials": "I", "Basic Materials": "B", "Consumer Defensive": "G", "Consumer Cyclical": "O", "Real Estate": "E",
             "Utilities": "U", "Technology": "T", "Energy": "P", "Communication Services": "C", "Healthcare": "S"}
HARITA_DISI = {"ISATR", "ISBTR", "ISKUR"}      # İş Bankası'nın kurucu/imtiyazlı payları: pay adedi şirketin toplamıyla karışıyor


def _y(x):
    """Dört anlamlı rakam: 780,4 · 10930."""
    return None if x is None or not np.isfinite(x) else (int(round(float(x))) if abs(x) >= 1000 else round(float(x), 1))


def _dizi(s, o):
    t = s.index
    return {"d0": t[0].date().isoformat(), "a": [0] + [int(x) for x in np.diff(t.values).astype("timedelta64[D]").astype(int)],
            "v": [_y(x) for x in s.values], "o": [_y(x) for x in o.values]}


def seri_ozet(s):
    """Son 1 yıl günlük, son 10 yıl haftalık; yanında 200 günlük ortalama."""
    s = s.dropna()
    o = s.rolling(200).mean()
    son = s.index[-1]
    g = s[s.index > son - pd.DateOffset(years=1)]
    u = s[s.index > son - pd.DateOffset(years=10)]
    h = u.groupby(u.index.to_period("W")).tail(1)
    return {"g": _dizi(g, o.reindex(g.index)), "h": _dizi(h, o.reindex(h.index))}


def acik_gunler(s, yil=10):
    """BIST100'ün 200 günlük ortalamanın üstünde kapandığı kesintisiz dönemler: [başlangıç, bitiş]."""
    o = s.rolling(200).mean()
    k = (s > o)[o.notna()]
    k = k[k.index > s.index[-1] - pd.DateOffset(years=yil)]
    out, i, t = [], 0, [x.date().isoformat() for x in k.index]
    v = k.values
    while i < len(v):
        j = i
        while j + 1 < len(v) and v[j + 1] == v[i]:
            j += 1
        if v[i]:
            out.append([t[i], t[j]])
        i = j + 1
    return out


def cizgiler(s, L, eski, ileri=None):
    """Dönem çizgileri: ilk günden itibaren yüzde değişim. ileri: bitişe değil, ilk günden bu kadar iş günü sonrasına kadar."""
    es = {x["s"]: x for x in eski or []}
    out = []
    for q in L:
        b, e = q["s"], q["e"]
        if b in es and es[b]["e"] == e and (ileri is None or len(es[b]["v"]) == ileri + 1):      # biten dönem değişmez
            out.append(es[b])
            continue
        i = s.index.searchsorted(pd.Timestamp(b))
        j = len(s) - 1 if e is None else s.index.searchsorted(pd.Timestamp(e))
        if ileri is not None:
            j = min(len(s) - 1, i + ileri)
        if i >= len(s) or j <= i or abs((s.index[i] - pd.Timestamp(b)).days) > 6:
            continue
        v = (s.iloc[i:min(j, len(s) - 1) + 1] / s.iloc[i] - 1) * 100
        out.append({"s": b, "e": e, "gun": int((v.index[-1] - v.index[0]).days), "v": [round(float(x), 1) for x in v.values]})
    return out


def _hafta(s, gun, bas, d=2):
    """Yan çizgi: haftanın son değeri, 10 yıl."""
    s = s.dropna()
    s = s[(s.index <= gun) & (s.index >= bas)]
    h = s.groupby(s.index.to_period("W")).tail(1)
    return {"d0": h.index[0].date().isoformat(), "a": [0] + [int(x) for x in np.diff(h.index.values).astype("timedelta64[D]").astype(int)],
            "v": [round(float(x), d) for x in h.values]}


def yan(gun, S, tek_seri, reel_fn, kiyas, eski):
    """Grafiğin yanına eklenebilen çizgiler. Alınamayan, bir önceki günkü haliyle kalır."""
    e, bas, out = eski or {}, gun - pd.DateOffset(years=10), {}

    def faiz():                                                               # PPF'nin aylık net getirisinin yıllık karşılığı, son 2 ayın ortalaması (nabızdaki sayı)
        p = pd.Series(kiyas["s"]["ppf"], pd.PeriodIndex(kiyas["ay"], freq="M").to_timestamp("M").normalize(), dtype=float).dropna()
        f = (((p / p.shift(1)) ** 12 - 1) * 100).rolling(2).mean().dropna()
        f = f[f.index >= bas]
        return {"d0": f.index[0].date().isoformat(), "a": [0] + [int(x) for x in np.diff(f.index.values).astype("timedelta64[D]").astype(int)], "v": [round(float(x), 1) for x in f.values]}
    for ad, f in (("usd", lambda: _hafta(S["usd"], gun, bas)), ("faiz", faiz), ("dxy", lambda: _hafta(tek_seri("DX-Y.NYB", period="max", zorunlu=False), gun, bas, 1)),
                  ("reel", lambda: _hafta(reel_fn(gun), gun, bas))):
        try:
            y = f()
            if ad in e and len(y["v"]) < len(e[ad]["v"]) - 10:                # yedek kaynak yalnız son iki yılı verir: eskisi uzatılır
                g0, t = pd.Timestamp(e[ad]["d0"]), pd.Timestamp(y["d0"])
                E = pd.Series(e[ad]["v"], [g0 + pd.Timedelta(days=int(x)) for x in np.cumsum(e[ad]["a"])])
                Y = pd.Series(y["v"], [t + pd.Timedelta(days=int(x)) for x in np.cumsum(y["a"])])
                y = _hafta(pd.concat([E[E.index < t], Y]), gun, bas)
            out[ad] = y
        except Exception as x:
            print("Yan çizgi alınamadı:", ad, type(x).__name__, x)
            if ad in e:
                out[ad] = e[ad]
    return out


def olay_etki(L, U, gram, usd):
    """Olaydan önceki kapanışa göre ilk iş günü, 1 hafta (5 iş günü) ve 1 ay (21 iş günü) sonra yüzde değişim. g: haber kapanıştan sonra geldi."""
    out = {}
    for o in L:
        t, r = pd.Timestamp(o["t"]), {}
        for ad, s in (("xu", U), ("gram", gram), ("usd", usd)):
            i = s.index.searchsorted(t + pd.Timedelta(days=1 if o.get("g") else 0))
            if i < 1 or i >= len(s) or (s.index[i] - t).days > 12:
                continue
            r[ad] = [round((float(s.iloc[i + k]) / float(s.iloc[i - 1]) - 1) * 100, 1) if i + k < len(s) else None for k in (0, 4, 20)]
        out[o["t"] + ("g" if o.get("g") else "")] = r
    return out


def uret(gun, tek_seri, endeks_duzelt, xu, don, eski, olaylar=None, kiyas=None, reel_fn=None):
    gun = pd.Timestamp(gun)
    al = {k: tek_seri(t, period="max", zorunlu=False) for k, t in (("xu", "XU100.IS"), ("ons", "GC=F"), ("usd", "TRY=X"))}
    yok = [k for k, s in al.items() if s is None or len(s.dropna()) < 2600]
    if yok:
        raise ValueError("uzun seri alınamadı: " + ", ".join(yok))
    S = {k: s.dropna().astype(float)[lambda q: q.index <= gun] for k, s in al.items()}
    U = endeks_duzelt(S["xu"])
    U = pd.concat([U[U.index < xu.index[0]], xu[xu.index <= gun].dropna()])           # son 2 yılda motorun tamamladığı kapanışlar
    gx = S["ons"].index.union(S["usd"].index)
    gram = (S["ons"].reindex(gx).ffill() * S["usd"].reindex(gx).ffill() / 31.1035).dropna()
    gram = gram[gram.index.dayofweek < 5]
    out = {"t": gun.date().isoformat(), "xu": seri_ozet(U), "gram": seri_ozet(gram), "acik": acik_gunler(U)}
    out["ons"] = {"h": seri_ozet(S["ons"][S["ons"].index.dayofweek < 5])["h"]}            # Altın ekranındaki açık/kapalı grafiği: yalnız haftalık 10 yıl
    e = (eski or {}).get("dus") or {}
    B, A = (don or {}).get("borsa") or {}, (don or {}).get("altin") or {}
    d = {}
    if B.get("eps"):
        d["borsa"] = cizgiler(U, B["eps"], e.get("borsa"))
        d["borsaSimdi"] = (cizgiler(U, [{"s": B["now"]["s"], "e": None}], None) or [None])[0] if B.get("now") else None
    if A.get("eps"):
        d["altin"] = cizgiler(S["ons"], A["eps"], e.get("altin"), 252)
        n = A.get("now") or {}
        d["altinSimdi"] = (cizgiler(S["ons"], [{"s": n["start"], "e": None}], None) or [None])[0] if n.get("active") and n.get("start") else None
    out["dus"] = d or e
    if kiyas and reel_fn:
        out["yan"] = yan(gun, S, tek_seri, reel_fn, kiyas, (eski or {}).get("yan"))
    try:
        u = S["usd"][S["usd"].index.dayofweek < 5]
        out["ol"] = olay_etki((olaylar or {}).get("L") or [], U, gram, u)
    except Exception as x:
        print("Olay etkileri hesaplanamadı:", type(x).__name__, x)
        out["ol"] = (eski or {}).get("ol") or {}
    return out


def sektorleri_tamamla(kodlar, sek, en_fazla=8, sure=25, bilgi=None):
    """Sektörü bilinmeyen (yeni) hisseler için Yahoo'ya sorar; bulunamayan '?' yazılır, 30 günde bir yeniden denenir."""
    if bilgi is None:
        import yfinance as yf
        bilgi = lambda k: yf.Ticker(k + ".IS").info.get("sector")
    t0, n, bugun = time.time(), 0, pd.Timestamp.now().strftime("%Y-%m-%d")
    for k in kodlar:
        v = sek.get(k)
        if v and (v[0] != "?" or (pd.Timestamp(bugun) - pd.Timestamp(v[1:])).days < 30):
            continue
        if n >= en_fazla or time.time() - t0 > sure:
            break
        n += 1
        try:
            sek[k] = SEKTOR_AD.get(bilgi(k)) or "?" + bugun
        except Exception:
            sek[k] = "?" + bugun
    return n


def harita(C, adet, sek, ilk=300):
    """Sektör başına toplam değer ve 1 hafta / 1 ay / 1 yıl değişimi (piyasa değeriyle ağırlıklı); her sektörün en çok artan ve düşen hisseleri."""
    p = C.iloc[-1]
    mc = pd.Series({k: adet[k] * p[k] for k in C.columns if k in adet and k not in HARITA_DISI and np.isfinite(p[k]) and p[k] > 0}).sort_values(ascending=False).iloc[:ilk]
    out = []
    for kod in sorted(set(SEKTOR_AD.values())):
        L = [k for k in mc.index if sek.get(k) == kod]
        if not L:
            continue
        o = {"k": kod, "mc": round(float(mc[L].sum()) / 1e9, 1), "n": len(L)}
        for ad, w in (("h", 5), ("a", 21), ("y", 252)):
            if len(C) <= w:
                continue
            g = C.iloc[-1 - w][L]
            r = (p[L] / g - 1)[g.notna() & (g > 0)]
            if not len(r):
                continue
            m = mc[r.index]
            o[ad] = round((float(m.sum()) / float((m / (1 + r)).sum()) - 1) * 100, 1)
            o[ad + "u"] = int((r > 0).sum())
            o[ad + "n"] = int(len(r))
            s = r.sort_values(ascending=False)
            o[ad + "e"] = [[k, round(float(s[k]) * 100, 1)] for k in s.index[:3]]
            o[ad + "d"] = [[k, round(float(s[k]) * 100, 1)] for k in s.index[::-1][:3]]
        o["b"] = [[k, round(float(mc[k] / mc[L].sum()) * 100)] for k in L[:3]]
        out.append(o)
    out.sort(key=lambda x: -x["mc"])
    return out
