"""Öğren ekranındaki bilgileri her ay yeni veriyle yeniden sayar (ogren_say.json): neden zinciri halkaları ve seriyle ölçülebilen sözler.

Yalnız öğretir; hiçbir alım satım kararına girmez. Tanımlar ve eşikler sonuçlardan önce sabitlendi (araştırma notları EK 18, 18b, 22).
Ayda bir kez çalışır: kiyas.json'a yeni bir ayın enflasyonu gelince. Etiketi değişen bilgi "gec" listesine yazılır; ekran o soruyu geri getirir.
Hisse hisse ölçülen sözler (çok düşen hisse, kâr al, temettü...) burada yoktur; onların sayıları ogren_veri.js içinde sabittir.
"""
import json
import re

import numpy as np
import pandas as pd

SURUM = 2  # 2: PPF geçmişi gerçek fon getirisiyle düzeltildi, sayımlar yenilendi
UZUN = "kiyas_uzun.js"  # 2000-08 ... 2009-12 ay sonu serileri, Ocak 2010 = 1
GUNLUK = dict(tnx="^TNX", irx="^IRX", dxy="DX-Y.NYB", ons="GC=F", spx="^GSPC", wti="CL=F", xu="XU100.IS")


def son_ay(K):
    """Enflasyonu ve diğer dört serisi belli olan son ay."""
    s = K["s"]
    v = [i for i in range(len(K["ay"])) if all(s[k][i] is not None for k in ("tufe", "ppf", "altin", "usd", "bist"))]
    return K["ay"][v[-1]] if v else None


def seriler(K, uzun_js, G, ay):
    U = {m[1]: [float(x) for x in m[2].split(",")] for m in re.finditer(r'"(\w+)":\s*\[([^\]]+)\]', uzun_js)}
    I = [str(p) for p in pd.period_range("2000-08", ay, freq="M")]
    tum = [str(p) for p in pd.period_range("2000-08", K["ay"][-1], freq="M")]
    bos = tum.index(K["ay"][0])

    def tl(a):
        s = K["s"][a]
        eski = [x * s[0] for x in U[a]] if a in U else [np.nan] * bos
        if len(eski) != bos:
            raise ValueError(f"{a}: eski seri {len(eski)} ay, beklenen {bos}")
        return pd.Series(eski + [np.nan if x is None else x for x in s], tum, dtype=float).reindex(I)

    def am(k):
        s = G[k].dropna().astype(float)
        m = s.groupby(s.index.to_period("M")).last()
        m.index = m.index.astype(str)
        return m.reindex(I)
    S = {"us10": am("tnx"), "us3": am("irx"), "dxy": am("dxy"), "ons": am("ons"), "spx": am("spx"), "pet": am("wti"), "kon": tl("tr")}
    S.update({k: tl(k) for k in ("usd", "altin", "bist", "ppf", "tufe")})
    S["faiz"] = ((S["ppf"] / S["ppf"].shift(1)) ** 12 - 1) * 100  # TL faizi, net yıllık
    S["enf12"] = (S["tufe"] / S["tufe"].shift(12) - 1) * 100
    S["reelf"] = S["faiz"] - S["enf12"].shift(1)  # o gün bilinen son enflasyonla
    return I, S


def olaylar(t):
    """Tetik ayları: aynı durum en az 3 ay kapandıktan ya da 12 ay geçtikten sonra yeni olay sayılır."""
    ix, kap, son = [], 99, None
    for i, x in enumerate(t):
        if x == 1:
            if son is None or kap >= 3 or i - son >= 12:
                ix.append(i)
                son = i
            kap = 0
        else:
            kap += 1
    return ix


DONEM = (("0000-00", "2017-12"), ("2018-01", "2023-05"), ("2023-06", "9999-12"))  # serbest kur · kur krizleri · yüksek faiz, sakin kur (EK 44)


def donemler(ay, ok, t, s, ev):
    """Üç dönemde ayrı ayrı: [tetikli ay, o ayların yüzde kaçında beklenen oldu, dönemin normali %, ayrı olay]. Örnek yoksa yüzde None."""
    out, ay = [], np.array(ay)
    for a, b in DONEM:
        m = (ay >= a) & (ay <= b) & ok
        tt = m & (t == 1)
        out.append([int(tt.sum()), int(round(s[tt].mean() * 100)) if tt.sum() else None, int(round(s[m].mean() * 100)) if m.sum() else None, sum(1 for i in ev if m[i])])
    return out


def olc(I, tv, op, esik, sv, yon, bas="2003-01"):
    """tv: tetiğin değeri, op ve esik: ne zaman tetiklenir; sv: sonucun değeri, yon: beklenen işaret (1 artı, -1 eksi)."""
    b = I.index(bas)
    tv, sv, ay = tv.values[b:], sv.values[b:], I[b:]
    tok, sok = ~np.isnan(tv), ~np.isnan(sv)
    ok = tok & sok
    with np.errstate(invalid="ignore"):
        t = np.where(tok, (tv >= esik) if op == ">=" else (tv <= esik), 0).astype(float)
        s = np.where(sok, sv * yon > 0, 0).astype(float)
    ev = [i for i in olaylar(t) if ok[i]]
    n, k, baz = len(ev), int(sum(s[i] for i in ev)), float(s[ok].mean())
    tt = t * ok
    gm = s[tt == 1].mean() if tt.sum() else np.nan
    N, say = len(tt), []
    for q in range(6, N - 6):  # şans payı: tetik aylarını zamanda kaydırınca bu kadar iyi sonuç ne sıklıkta çıkıyor
        r = np.roll(tt, q) * ok
        say.append(s[r == 1].mean() if r.sum() else 0)
    p = (np.sum(np.array(say) >= gm - 1e-12) + 1) / (len(say) + 1)
    o = k / n * 100 if n else np.nan
    f = o - baz * 100
    et = "g" if n >= 8 and o >= 70 and f >= 20 and p <= .05 else "m" if n >= 5 and o >= 60 and f >= 10 and p <= .20 else "t" if o <= 40 else "b"
    return [n, k, int(round(baz * 100)), et, [[ay[i], round(float(tv[i]), 1), round(float(sv[i]), 1), int(s[i])] for i in ev], donemler(ay, ok, t, s, ev)]


def halkalar(I, S):
    yz = lambda a, k: (S[a] / S[a].shift(k) - 1) * 100
    fk = lambda a, k: S[a] - S[a].shift(k)
    ileri = lambda s, k: s.shift(-k)
    reel = lambda a, k: (S[a] / S[a].shift(k) / (S["tufe"] / S["tufe"].shift(k)) - 1) * 100
    e6, u6, ap = yz("tufe", 6), yz("usd", 6), yz("altin", 12) - yz("ppf", 12)
    usd3, spx3, pet6, f6 = yz("usd", 3), yz("spx", 3), yz("pet", 6), fk("faiz", 6)
    us10, dxy, ons = fk("us10", 12), yz("dxy", 12), yz("ons", 12)
    T = {
        "1a": (us10, ">=", .5, dxy, 1), "1b": (dxy, ">=", 5, ons, -1), "1c": (ons, "<=", -5, yz("altin", 12), -1),
        "1at": (us10, "<=", -.5, dxy, -1), "1bt": (dxy, "<=", -5, ons, 1), "1ct": (ons, ">=", 10, yz("altin", 12), 1),
        "2a": (usd3, ">=", 8, ileri(e6, 6) - e6, 1), "2b": (fk("enf12", 6), ">=", 3, ileri(f6, 6), 1), "2c": (f6, ">=", 1, ileri(u6, 6) - u6, -1),
        "2d": (usd3, ">=", 8, yz("altin", 3), 1), "2e": (usd3, ">=", 8, yz("bist", 3), -1), "2f": (usd3, ">=", 8, ileri(reel("bist", 12), 12), 1),
        "3a": (f6, "<=", -1, ileri(reel("bist", 12), 12), 1), "3b": (f6, "<=", -1, ileri(reel("kon", 12), 12), 1, "2010-01"),
        "3c": (S["reelf"], "<=", -1e-9, ileri(ap, 12), 1), "3d": (S["reelf"], ">=", 0, ileri(ap, 12), -1), "3e": (f6, ">=", 1, ileri(reel("bist", 12), 12), -1),
        "4a": (spx3, "<=", -5, yz("bist", 3), -1), "4b": (spx3, "<=", -5, yz("ons", 3), 1), "4c": (spx3, "<=", -5, usd3, 1),
        "5a": (pet6, ">=", 25, ileri(e6, 6) - e6, 1), "5b": (pet6, ">=", 25, fk("us10", 6), 1), "5c": (pet6, ">=", 25, ileri(reel("bist", 6), 6), -1),
    }
    return {k: olc(I, *v) for k, v in T.items()}


def _hukum(k, n, baz=None):
    """d doğru, y yanlış, n net değil."""
    o = k / n * 100
    if baz is None:
        return "d" if o >= 60 else "y" if o <= 40 else "n"
    return "n" if n < 8 else "d" if o >= 60 and o - baz >= 10 else "y" if o <= 40 or baz - o >= 10 else "n"


def sozler(I, S, H, xu):
    """{söz: {h: hüküm, n, k: söylenenin gerçekleştiği sayı, v: metindeki diğer sayılar}}"""
    yz = lambda a, k: (S[a] / S[a].shift(k) - 1) * 100
    reel = lambda a, k: ((S[a] / S[a].shift(k) / (S["tufe"] / S["tufe"].shift(k)) - 1) * 100).dropna()
    oran = lambda x: int(round(float((x > 0).mean()) * 100))
    O = {}
    for ad, a, bas in (("i7", "altin", None), ("i8", "usd", None), ("i9", "ppf", None), ("i14", "kon", "2011-01")):
        x = reel(a, 12)
        x = x[x.index >= bas] if bas else x
        n, k = len(x), int((x > 0).sum())
        v = {"o": oran(x), "min": round(float(x.min()), 1), "minay": x.idxmin(), "nom": int((yz(a, 12).dropna() < 0).sum())}
        if ad in ("i7", "i8"):
            v.update(y5=oran(reel(a, 60)), y10=oran(reel(a, 120)))
        if ad in ("i9", "i14"):  # "hiç kaybettirmez" sözleri: doğru demek için ayların %95'i gerekir
            O[ad] = {"h": "d" if k / n >= .95 else "y" if k / n <= .80 else "n", "n": n, "k": n - k, "v": v}
        else:
            O[ad] = {"h": _hukum(k, n), "n": n, "k": k, "v": v}
    r12 = lambda a: ((S[a] / S[a].shift(12) / (S["tufe"] / S["tufe"].shift(12)) - 1) * 100).shift(-12)
    dd = (S["bist"] / S["bist"].rolling(12, min_periods=12).max() - 1) * 100
    for ad, x in (("i10", olc(I, dd, "<=", -20, r12("bist"), 1)), ("i12", olc(I, S["us3"] - S["us3"].shift(12), ">=", .5, yz("ons", 12).shift(-12), -1)), ("i16", H["3a"])):
        O[ad] = {"h": _hukum(x[1], x[0], x[2]), "n": x[0], "k": x[1], "v": {"baz": x[2]}}
    n, k, baz = H["2e"][:3]  # "dolar yükselince borsa da yükselir": 2e halkasının tersi
    O["i13"] = {"h": _hukum(n - k, n, 100 - baz), "n": n, "k": n - k, "v": {}}
    g = xu.dropna()
    g = g[(g.index >= "2003-01-01") & (g.index < (pd.Period(I[-1], "M") + 1).to_timestamp())]
    r, f, ev, son = g.pct_change() * 100, (g.shift(-20) / g - 1) * 100, [], -99
    for i, x in enumerate(r.values):
        if x <= -5 and i - son >= 20 and i + 20 < len(g):
            ev.append(float(f.iloc[i]))
            son = i
    n, k = len(ev), sum(x < 0 for x in ev)
    O["i15"] = {"h": _hukum(k, n, float((f.dropna() < 0).mean() * 100)), "n": n, "k": k, "v": {"ort": round(float(np.mean(ev)), 1)}}
    b, yl = S["bist"], []
    for y in range(2003, int(I[-1][:4])):
        if f"{y + 1}-04" in b.index:
            yl.append(b[f"{y}-10"] / b[f"{y}-04"] < b[f"{y + 1}-04"] / b[f"{y}-10"])
    O["i11"] = {"h": _hukum(sum(yl), len(yl)), "n": len(yl), "k": int(sum(yl)), "v": {}}
    return O


def sabitle(eski, yeni):
    """Yeni olay eklenmediyse etiket eski kalır: yalnız kıyas oranı bir iki puan oynadı diye bilgi "değişti" sayılmasın."""
    for k, x in yeni["H"].items():
        o = (eski.get("H") or {}).get(k)
        if o and o[:2] == x[:2]:
            x[3] = o[3]
    for k, x in yeni["D"].items():
        o = (eski.get("D") or {}).get(k)
        if o and (o["n"], o["k"]) == (x["n"], x["k"]):
            x["h"] = o["h"]


def farklar(eski, yeni, ay):
    """Etiketi ya da hükmü değişen bilgiler: {ay, id, e: [n, k, etiket], y: [n, k, etiket]}"""
    out = []
    for g, al in (("H", lambda x: [x[0], x[1], x[3]]), ("D", lambda x: [x["n"], x["k"], x["h"]])):
        for k, x in yeni[g].items():
            o = (eski.get(g) or {}).get(k)
            if o and al(o)[2] != al(x)[2]:
                out.append({"ay": ay, "id": k, "e": al(o), "y": al(x)})
    return out


def uret(tek_seri, K, eski, endeks_duzelt):
    """(çıktı ya da None, durum). Yeni ay yoksa None döner; hata olursa eski sayım kalır."""
    ay = son_ay(K)
    if not ay:
        raise ValueError("kıyas verisi yok")
    if eski and eski.get("ay") == ay and eski.get("surum") == SURUM:
        return None, {"ok": True, "msg": f"{ay} sayıldı"}
    G = {k: tek_seri(t, period="max", zorunlu=False) for k, t in GUNLUK.items()}
    yok = [k for k, s in G.items() if s is None or len(s.dropna()) < 1000]
    if yok:
        raise ValueError("uzun seri alınamadı: " + ", ".join(yok))
    I, S = seriler(K, open(UZUN, encoding="utf-8").read(), G, ay)
    H = halkalar(I, S)
    yeni = {"surum": SURUM, "ay": ay, "H": H, "D": sozler(I, S, H, endeks_duzelt(G["xu"]))}
    sabitle(eski or {}, yeni)
    fark = farklar(eski, yeni, ay) if eski and eski.get("H") and eski.get("surum") == SURUM else []     # yalnız hesap yöntemi değiştiyse "bilgi değişti" sayılmaz
    yeni["gec"] = (fark + ((eski or {}).get("gec") or []))[:24]
    json.dumps(yeni, allow_nan=False)  # boş sayı ekrana gitmesin
    return yeni, {"ok": True, "msg": f"{ay} yeni sayıldı"}
