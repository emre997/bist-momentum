"""Grafik verisi (yalnız gösterim): BIST100 ve gram altının 1/3/10 yılı, geçmiş düşüşlerin çizgileri, sektör haritası.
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


def uret(gun, tek_seri, endeks_duzelt, xu, don, eski):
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
