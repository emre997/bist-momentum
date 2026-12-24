"""Sektör beklentisi (yalnız bilgi; hisse listesini ve hiçbir kararı etkilemez).

Yöntem 24 Aralık 2026'da sınandı (araştırma notu EK 30): hacimde ilk 200 hisseden, sektörün günlük getirisi üyelerinin eşit
ağırlıklı ortalamasıdır (en az 8 hisse; Sağlık ve Telekom bu yüzden çoğu zaman yok). Son 126 iş gününde piyasa ortalamasını en çok
geçen üç sektör «öne geçmesi beklenen», en çok geride kalan üçü «geride kalması beklenen» olur; bakılan süre sonraki 63 iş günüdür.
2010'dan beri ilk grubun %52'si, ikincinin %44'ü piyasayı geçti (borsa güçlüyken 52'ye 42, zayıfken 52'ye 47). Fark, önceden konan
8 puanlık ölçütün sınırında ve tanım bir kez düzeltildi; bu yüzden geçti sayılmaz: güven işareti borsa zayıfken zayıf, güçlüyken en çok orta.
Sıralama ayda iki kez yenilenir (15'i ve ay sonu kapanışında), sonradan değiştirilmez; sonucu 63 iş günü sonra yazılır.
Nedenleri anlatan metin sektor_neden.json'dadır ve buradan gelmez.
"""
import numpy as np
import pandas as pd

GERI, ILERI, ILK, EN_AZ = 126, 63, 200, 8


def gunluk(C, HACIM, sek, ilk=ILK):
    """(sektör günlük log getirileri, piyasa ortalaması). Evren bir önceki günün hacim sırasıdır."""
    R = (C / C.shift(1) - 1).clip(-.11, .11)
    U = (HACIM.where(C.notna()).rank(axis=1, ascending=False, method="first") <= ilk).shift(1, fill_value=False)
    R = R.where(U)
    E = np.log1p(R.mean(axis=1))
    out = {}
    for g in sorted({v for v in sek.values() if isinstance(v, str) and len(v) == 1 and v != "?"}):
        L = [k for k in C.columns if sek.get(k) == g]
        if L:
            q = R[L]
            out[g] = np.log1p(q.mean(axis=1)).where(q.notna().sum(axis=1) >= EN_AZ)
    return pd.DataFrame(out), E


def fark(L, E, a, b):
    """a..b (dahil) günlerinde sektörün piyasa ortalamasına farkı, %. Eksik günde piyasa getirisi sayılır; günlerin %80'i yoksa boş."""
    x, e = L.iloc[a:b + 1], E.iloc[a:b + 1]
    s = x.apply(lambda c: c.fillna(e)).sum() - e.sum()
    return (np.exp(s.where(x.notna().mean() >= .8)) - 1) * 100


def secim(L, E, i):
    """Son 126 iş gününe göre: (öne geçmesi beklenen, geride kalması beklenen, bütün farklar)."""
    if i < GERI:
        return None
    f = fark(L, E, i - GERI + 1, i).dropna().sort_values(ascending=False)
    if len(f) < 6:
        return None
    return [k for k in f.index[:3] if f[k] > 0], [k for k in f.index[::-1][:3] if f[k] < 0], {k: round(float(v), 1) for k, v in f.items()}


def donem_ad(d):
    return f"{d.year}-{d.month:02d}-{1 if d.day <= 15 else 2}"


def sonuc(L, E, k):
    """63 iş günü dolduysa her sektörün piyasaya farkı."""
    i = L.index.searchsorted(pd.Timestamp(k["t"]), side="right") - 1
    if i < 0 or abs((L.index[i] - pd.Timestamp(k["t"])).days) > 5 or i + ILERI >= len(L):
        return None
    return {a: round(float(v), 1) for a, v in fark(L, E, i + 1, i + ILERI).dropna().items() if a in k["u"] + k["a"]}


def say(K):
    u = [x for k in K for x in (k["r"].get(s) for s in k["u"]) if x is not None]
    a = [x for k in K for x in (k["r"].get(s) for s in k["a"]) if x is not None]
    return [sum(x > 0 for x in u), len(u), sum(x > 0 for x in a), len(a)]


def uret(C, HACIM, sek, xu, veri_tarihi, sonraki_is_gunu, eski):
    """(sektor_beklenti.json, data.json özeti)"""
    B = eski or {}
    K = B.get("K") or {}
    L, E = gunluk(C, HACIM, sek)
    hedef, t = donem_ad(sonraki_is_gunu(veri_tarihi)), veri_tarihi.isoformat()
    if hedef not in K or K[hedef]["t"] == t:                                  # dönemin ilk hesabı; aynı günün düzeltilmiş verisi dışında değişmez
        s = secim(L, E, len(L) - 1)
        if s:
            sma = xu.rolling(200).mean().iloc[-1]
            K[hedef] = {"t": t, "u": s[0], "a": s[1], "s": s[2], "guc": int(xu.iloc[-1] > sma)}
    for k in K.values():
        if not k.get("r"):
            r = sonuc(L, E, k)
            if r:
                k["r"] = r
    B = {"bas": B.get("bas") or t, "K": dict(sorted(K.items()))}
    return B, ozet(B, bool(xu.iloc[-1] > xu.rolling(200).mean().iloc[-1]))


def ozet(B, guclu):
    K = B["K"]
    son = max(K)
    s = K[son]
    A = sorted(K)
    once = K[A[-2]] if len(A) > 1 else None
    biten = [K[a] for a in A if K[a].get("r")]
    g, c = say([k for k in biten if k.get("g")]), say([k for k in biten if not k.get("g")])
    yakin = say(biten[-48:])
    s3 = yakin[1] > 20 and yakin[0] / yakin[1] > yakin[2] / yakin[3]
    q = [0, 1, int(s3)]                                                       # ölçütün sınırında, geçti sayılmadı (EK 30), 60'tan çok ayrı üç ay, son iki yıl
    return {"d": son, "t": s["t"], "u": [[k, s["s"][k]] for k in s["u"]], "a": [[k, s["s"][k]] for k in s["a"]], "guc": int(guclu), "bas": B["bas"],
            "once": {"t": once["t"], "u": once["u"], "a": once["a"]} if once else None, "kar": {"g": g, "c": c, "y": yakin},
            "gec": [[k["t"], [[a, k["r"].get(a)] for a in k["u"]], [[a, k["r"].get(a)] for a in k["a"]]] for k in biten[-6:]],
            "gv": {"q": q, "lv": min(sum(q), 2 if guclu else 1)}}
