"""Sistem geçmişini yeniler (gecmis.json) ve yanlış çıkan kararları nedenleriyle yazar (yanilgi.json). Kuralı, listeyi ve kararları değiştirmez.

  python3 sinav/gecmis_yenile.py                   yenile: fiyatlar yeniden indirilir, kural 2010'dan bugüne çalıştırılır (2-3 dakika)
  python3 sinav/gecmis_yenile.py --kabul "neden"   geçmiş farklı çıktı ve nedeni bulundu: yeni rakamlar yazılır, fark ve nedeni düzeltmelere eklenir
  python3 sinav/gecmis_yenile.py --kural "neden"   al sat kuralı kullanıcının onayıyla değişti: bütün geçmiş yeni kuralla baştan yazılır, eskisi eskiKural'da kalır
  python3 sinav/gecmis_yenile.py --denetle         gecmis.json ve yanilgi.json yayımlanabilir mi?
  --ham dosya                                      indirilen fiyatları bu dosyada saklar, varsa oradan okur

Kapanmış aylar sessizce değişmez: her yenilemede geçmiş baştan hesaplanır ve yayımlananla karşılaştırılır. Tutuyorsa yalnız yeni günler eklenir.
Tutmuyorsa eski rakam yine korunur, değişen işlemler ekrana yazılır; nedeni bulunmadan --kabul kullanılmaz.
31 Aralık 2026'ya kadarı kuralın geçmişe uygulanması, sonrası motorun her akşam kâğıt üstünde yürüttüğü canlı denemedir (golge_durum.json)."""
import csv
import json
import os
import pickle
import re
import subprocess
import sys
import time
import warnings
from datetime import date

import numpy as np
import pandas as pd

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import motor_sinav as M  # noqa: E402
from kontrol import son_gun_tamamla  # noqa: E402

warnings.filterwarnings("ignore")
GECMIS, YANILGI, ISLEM = (os.path.join(M.DEPO, "gecmis.json"), os.path.join(M.DEPO, "yanilgi.json"), os.path.join(M.BURASI, "gecmis_islem.csv"))
KURAL_GUNU = "2026-12-26"                                         # kâr şartının kurala girdiği gün
ANA = 0.002                                                       # yanılgılar ve karşılaştırma bu masrafla
YIL_PAY, REEL_PAY = 1.0, 0.3                                      # yayımlananla fark (puan): bir yılın TL getirisi, bütün dönemin yıllık reeli
KILIT_GUN = 3                                                     # satış bu kadar iş günü beklediyse «kilitlendi»
KAT, YUKSELEN, DUZGUN = 3.0, 0.65, 0.95                           # kilit uyarısının üç işareti (uyari.py ile aynı)
AYLAR = "Ocak Şubat Mart Nisan Mayıs Haziran Temmuz Ağustos Eylül Ekim Kasım Aralık".split()
VARSAYIM = [
    "Ay sonu kapanışında karar, ertesi iş günü işlem (kural sürümü: v4, reel faiz kuralı ve kâr şartı).",
    "Kâr şartı KAP'taki raporun yayımlandığı günden sonra uygulanır. Raporu bulunamayan ya da geçen yılı olmayan hisse şarttan etkilenmemiş sayılır.",
    "Boştaki para PPF ya da altın fonunda (12 ay getiri karşılaştırması + reel faiz kuralı), TL net getirisi.",
    "İşlem maliyeti her alış ve satışta ayrı uygulanır (komisyon + fiyat farkı).",
    "Tavanda kapanan hisse alınamaz, tabanda kilitlenen hisse satılamaz sayılır; satış emri ertesi güne kalır (23 Aralık 2026 düzeltmesi).",
    "Evren: işlem hacmi ve piyasa değeri filtreli, tedbirli hisseler yeni alınmaz; geçmiş tedbir ve borsadan çıkan hisseler tam modellenmedi.",
    "BIST100 endeksi temettüsüzdür; reel getiri açıklanan TÜFE ile arındırılmıştır, açıklanmayan ay son ayın hızıyla sayılır.",
]


def tr(g):
    g = date.fromisoformat(str(g)[:10])
    return f"{g.day} {AYLAR[g.month - 1]} {g.year}"


def git(*a):
    return subprocess.run(["git", "-C", M.DEPO, *a], capture_output=True, text=True).stdout


def y(x, n=1):
    return round(float(x), n) + 0.0


# ---------------------------------------------------------------- benzetim
def kosu(V, k=0, masraf=ANA, izle=False, kural=M.Kural):
    """Günlük getiriler; izle ise işlemler ve her akşam eldekiler: gün → {hisse: (tutar, alıştan beri kat, satılamadı mı)}."""
    K, iz, el = kural(V), [], {}
    if izle:
        def aksam(i, P):
            el[i] = {j: (p[0], p[5], p[4]) for j, p in P.items()}
            return ()
        K.aksam = aksam
    r = M.benzet(V, K, k, masraf, None, iz if izle else None)[0]
    return (r, iz, el) if izle else r


def canli(V):
    """Canlı denemenin günlük getirisi, başladıktan sonraki günler için: {gün sırası: getiri}. Başlamadıysa boş."""
    try:
        d = M.oku("golge_durum.json")["kural"]["sistem"]["deger"]
    except (OSError, KeyError, TypeError):
        return {}
    G = sorted(d)
    sira = {g.date().isoformat(): i for i, g in enumerate(V.cal)}
    return {sira[b]: d[b] / d[a] - 1 for a, b in zip(G, G[1:]) if a in sira and b in sira and sira[b] == sira[a] + 1}


def ppf_gunluk(V):
    """PPF'nin günlük neti; 2027'den sonrası motorun günlük kaydından."""
    p = pd.Series(np.asarray(V.b["ppf"], float).copy(), V.cal)
    try:
        X = M.oku("data.json")["ppf"]["idx"]
        s = pd.Series(np.array(X["v"], float), pd.date_range(X["from"], periods=len(X["v"])))
    except (OSError, KeyError, TypeError):
        return p.values
    for a, b in zip(V.cal, V.cal[1:]):
        if b.year >= 2027 and a in s.index and b in s.index:
            p[b] = s[b] / s[a] - 1
    return p.values


def ay_sonlari(V):
    """[(ay, gün sırası)]: 2009-12 başlangıç, sonra her ayın son işlem günü (süren ayda son veri günü)."""
    ay = V.cal.to_period("M")
    return [("2009-12", V.s0 - 1)] + [(str(p), int(np.flatnonzero(ay == p)[-1])) for p in sorted(set(ay[V.s0:]))]


def tufe_endeks(A, son):
    """2009-12 = 1; açıklanan aylar gerçek rakamla, sonrası son ayın hızıyla (süren ayda geçen gün kadar)."""
    e = M.tufe_aylik()
    t0, sonay, hiz = e[pd.Period("2009-12", "M")], e.index[-1], e.iloc[-1] / e.iloc[-2]
    out = []
    for a, _ in A:
        p = pd.Period(a, "M")
        if p <= sonay:
            out.append(e[p] / t0)
        else:
            n = (p - sonay).n - (1 - son.day / son.days_in_month if a == A[-1][0] else 0)
            out.append(e.iloc[-1] * hiz ** n / t0)
    return [round(float(x), 5) for x in out]


def dususler(V, r):
    """%10 ve daha derin düşüşler: dibin ayı, derinlik, dibe ve toparlanmaya kadar geçen ay."""
    e = np.cumprod(1 + r[V.s0:])
    tepe, c, i, L = np.maximum.accumulate(e), V.cal[V.s0 - 1:], 0, []
    ay = lambda a, b: round((c[b] - c[a]).days / 30.44, 1)
    alt = e < tepe * (1 - 1e-12)
    while i < len(e):
        if alt[i]:
            j = i
            while j < len(e) and alt[j]:
                j += 1
            d = i + int(np.argmin(e[i:j] / tepe[i:j]))
            x = float(e[d] / tepe[d] - 1)
            if x <= -0.10:
                b = None if j == len(e) else j
                L.append({"t": c[d + 1].strftime("%Y-%m"), "d": y(x * 100), "ay_dip": ay(i, d + 1), "ay_toparlanma": None if b is None else ay(d + 1, b + 1),
                          "ay_toplam": None if b is None else ay(i, b + 1)})
            i = j
        i += 1
    orta = lambda k: y(np.median([x[k] for x in L if x[k] is not None]))
    yil = (V.cal[-1] - V.cal[V.s0]).days / 365.25
    return L, {"adet": len(L), "yilda": round(len(L) / yil, 2), "medyan_derinlik": orta("d"), "en_derin": min(x["d"] for x in L), "medyan_toparlanma": orta("ay_toparlanma"),
               "medyan_toplam": orta("ay_toplam"), "devam": sum(x["ay_toparlanma"] is None for x in L)}


def zayif_donemler(V):
    """BIST100'ün 200 günlük ortalamasının altında kaldığı bitmiş dönemler (en az 21 iş günü; 10 iş gününe kadar ara aynı dönem): sayı ve ortanca süre."""
    kap = ~V.MK
    kap[:V.s0] = False
    L, i = [], V.s0
    while i < V.n:
        if kap[i]:
            j = son = i
            while j < V.n and j - son <= 10:
                if kap[j]:
                    son = j
                j += 1
            if son - i + 1 >= 21 and V.n - 1 - son > 10:
                L.append((V.cal[son + 1] - V.cal[i]).days / 30.44)
            i = son + 1
        i += 1
    return {"n": len(L), "ayMed": y(np.median(L)), "ayMin": y(min(L)), "ayMax": y(max(L))}


def gecmis_kur(V, eski, zincir=True):
    """gecmis.json'ın yeni hâli. zincir: kapanmış aylar yayımlandığı gibi kalır, yenileri büyümeyle eklenir."""
    A, C, son = ay_sonlari(V), eski["maliyetler"], V.cal[-1]
    R = {c: kosu(V, 0, c) for c in C}
    L, ana = canli(V), R[ANA].copy()
    for i, x in L.items():                                         # canlı deneme %0,2 masrafla yürür; öbür masraf düzeyleri benzetimdeki farkla
        for c in C:
            R[c][i] = (1 + x) * (1 + R[c][i]) / (1 + ana[i]) - 1
    ppf = ppf_gunluk(V)
    kum = lambda r: np.r_[1.0, np.cumprod(1 + np.asarray(r)[V.s0:])]
    al = lambda e: [float(e[i - V.s0 + 1]) for _, i in A]
    S, xu, pp = [al(kum(R[c])) for c in C], [float(V.xu.iloc[i] / V.xu.iloc[V.s0 - 1]) for _, i in A], al(kum(ppf))
    ay = [a for a, _ in A]
    ham = {"ay": ay, "sistem": S, "xu100": xu, "ppf": pp}
    if zincir:                                                     # yayımlanan son ay her zaman yeniden hesaplanır (son günü geçici olabilir), öncekiler sabit
        kapali = len(eski["ay"]) - 2
        bag = lambda e, x: [round(v, 4) for v in e[:kapali + 1]] + [round(e[kapali] * v / x[kapali], 4) for v in x[kapali + 1:]]
        S, xu, pp = [bag(e, x) for e, x in zip(eski["sistem"], S)], bag(eski["xu100"], xu), bag(eski["ppf"], pp)
    else:
        S, xu, pp = [[round(v, 4) for v in s] for s in S], [round(v, 4) for v in xu], [round(v, 4) for v in pp]
    tu = tufe_endeks(A, son)
    Y = range(2010, son.year + 1)
    sonu = lambda s, z: s[ay.index(f"{z}-12")] if f"{z}-12" in ay else s[-1]
    yil = lambda s: [sonu(s, z) / sonu(s, z - 1) - 1 for z in Y]
    enf, sure = yil(tu), (son - pd.Timestamp("2009-12-31")).days / 365.25
    yillik = []
    for c, s in zip(C, S):
        nom = yil(s)
        reel, e = [(1 + a) / (1 + b) - 1 for a, b in zip(nom, enf)], np.cumprod(1 + R[c][V.s0:])
        yillik.append({"reel": [y(x * 100) for x in reel], "nom": [y(x * 100) for x in nom], "reel_cagr": y(((s[-1] / tu[-1]) ** (1 / sure) - 1) * 100),
                       "nom_cagr": y((s[-1] ** (1 / sure) - 1) * 100), "mdd": y((e / np.maximum.accumulate(e) - 1).min() * 100), "enk": y(min(reel) * 100)})
    e0, z0 = kosu(V, kural=M.eski_kural), {}                       # kâr şartından önceki kural: yeni kuralın farkı hep görünsün (canlı deneme karışmaz)
    s0 = al(kum(e0))
    for ad, s, r in (("eski", s0, e0), ("yeni", al(kum(ana)), ana)):
        e = np.cumprod(1 + r[V.s0:])
        z0[ad] = {"reel": [y(((1 + a) / (1 + b) - 1) * 100) for a, b in zip(yil(s), enf)], "reel_cagr": y(((s[-1] / tu[-1]) ** (1 / sure) - 1) * 100), "mdd": y((e / np.maximum.accumulate(e) - 1).min() * 100)}
    b = [M.olc(V, R[ANA] if k == 0 else kosu(V, k)) for k in range(22)]
    kr, kd = np.array([float(M.yillik(V, x["yil"])) for x in b]), np.array([x["dusus"] for x in b])
    dus, ozet = dususler(V, R[ANA])
    G = {"uretim": date.today().isoformat(), "veri_sonu": son.date().isoformat(), "ay": ay, "maliyetler": C, "sistem": S, "yillik": yillik, "xu100": xu, "ppf": pp,
         "yillik_xu100": [y(x * 100) for x in yil(xu)], "yillik_ppf": [y(x * 100) for x in yil(pp)], "tufe_yillik": [y(x * 100) for x in enf], "tufe_endeks": tu,
         "karar_gunu_reel": {"min": y(kr.min()), "max": y(kr.max()), "ort": y(kr.mean()), "ay_sonu": y(kr[0])}, "mdd_k": {"ort": y(kd.mean()), "en_kotu": y(kd.min())},
         "dususler": dus, "dusus_ozet": ozet, "varsayim": VARSAYIM, "rejim": {**eski["rejim"], "veri_sonu": son.date().isoformat(), "sum": {**eski["rejim"]["sum"], **zayif_donemler(V)}}}
    G["eskiKural"] = {"t": KURAL_GUNU, "sistem": [round(v, 4) for v in s0], **z0}
    if eski.get("kural"):
        G["kural"] = eski["kural"]
    if L:
        G["canli"] = V.cal[min(L) - 1].date().isoformat()
    return G, ham


def karsilastir(eski, ham):
    """Yayımlanan geçmiş ile baştan hesaplanan: yılların TL getirisi ve bütün dönemin yıllık büyümesi, kapanmış aylar üstünden."""
    i, n = eski["maliyetler"].index(ANA), len(eski["ay"]) - 2
    a, b, ay = eski["sistem"][i], ham["sistem"][i], eski["ay"]
    F = []
    for z in range(2010, int(ay[n][:4]) + 1):
        u, v = min(n, ay.index(f"{z}-12") if f"{z}-12" in ay else n), ay.index(f"{z - 1}-12")
        F.append((z, (a[u] / a[v] - 1) * 100, (b[u] / b[v] - 1) * 100))
    buy = lambda s: (s[n] ** (12 / n) - 1) * 100
    return F, buy(b) - buy(a)


# ---------------------------------------------------------------- kararlar ve nedenleri
def isaretler(V):
    """Kilit uyarısının üç işareti, [gün, hisse] ya da (gün, hisse) → değer."""
    xm = (V.xu.shift(21) / V.xu.shift(252)).values
    kat, up = (1 + V.MOM).values / xm[:, None], (V.C.pct_change(fill_method=None) > 0).rolling(60).sum().values / 60
    LC, t = np.log(V.C.values), np.arange(90) - 44.5

    def duz(i, j):
        s = LC[i - 89:i + 1, j]
        if len(s) < 90 or not np.isfinite(s).all() or s.std() == 0:
            return 0.0
        c = float(np.corrcoef(t, s)[0, 1])
        return c * c if c > 0 else 0.0
    return lambda i, j: (kat[i, j] > KAT, up[i, j] > YUKSELEN, duz(i, j) > DUZGUN)


def islemler(V, r, iz, el):
    """Biten her alış satış: masraf düşülmüş getiri, aynı günlerin PPF'si ve BIST100'ü, alıştaki payı, satışın beklediği gün, kilit işaretleri."""
    E, xu, lp, ac, L, isr = np.cumprod(1 + r), V.xu.values, np.cumsum(np.log1p(V.b["ppf"])), {}, [], isaretler(V)
    for i, j, yon in iz:
        if yon == 1:
            ac.setdefault(j, i)
            continue
        a, q = ac.pop(j), V.LIM[i, j]
        bek, d = 0, i - 1
        while d >= a and el[d].get(j, (0, 0, False))[2]:
            bek, d = bek + 1, d - 1
        net = el[i - 1][j][1] * (1 + (q if q == q else 0.0)) * (1 - ANA) / (1 + ANA) - 1
        L.append({"k": V.kod[j], "j": j, "a": a, "s": i, "g": net, "p": float(np.exp(lp[i] - lp[a]) - 1), "x": float(xu[i] / xu[a] - 1), "pay": el[a][j][0] / E[a], "bek": bek, "is": isr(a - 1, j)})
    return L


def kararlar(V, r, el, T):
    """Her karar günü: ne dedi, bir sonraki karara kadar ne oldu, PPF'yle farkın kaynağı (borsa, seçilen hisseler, altın)."""
    E, xu, ppf, rc = np.cumprod(1 + r), V.xu.values, np.asarray(V.b["ppf"]), np.asarray(V.rc)
    rx, gun = np.r_[0.0, xu[1:] / xu[:-1] - 1], lambda i: V.cal[i].date().isoformat()
    P = [i for i in np.flatnonzero(V.karar(0)) if i >= V.s0 - 1]
    son = P + ([V.n - 1] if P[-1] != V.n - 1 else [])
    alis = {}
    for t in T:
        alis.setdefault(t["j"], []).append(t)
    out = []
    for a, b in zip(son, son[1:]):
        B = H = A = 0.0
        kat, kil = {}, {}
        for k in range(a + 1, b + 1):
            top = 0.0
            for j, (v, buy, _) in el.get(k - 1, {}).items():
                q = el[k][j][1] / buy - 1 if j in el[k] else V.LIM[k, j]
                q = q if q == q else 0.0
                top += v
                B += v * (rx[k] - ppf[k]) / E[a]
                H += v * (q - rx[k]) / E[a]
                kat[j] = kat.get(j, 0.0) + v * (q - ppf[k]) / E[a]
                if el[k].get(j, (0, 0, False))[2]:
                    kil[j] = kil.get(j, 0) + 1
            A += (E[k - 1] - top) * (rc[k] - ppf[k]) / E[a]
        s, p = E[b] / E[a] - 1, float(np.prod(1 + ppf[a + 1:b + 1]) - 1)
        x = {"t": gun(a), "s": gun(b), "g": int(V.MK[a]), "al": int(V.b["w0"][a] > 0.5), "sis": y(s * 100), "ppf": y(p * 100), "xu": y((xu[b] / xu[a] - 1) * 100),
             "bos": y((np.prod(1 + rc[a + 1:b + 1]) - 1) * 100), "f": y((s - p) * 100), "b": y(B * 100), "h": y(H * 100), "a": y(A * 100)}
        acil = next((i for i in range(a + 1, b) if V.MK[i]), None) if not V.MK[a] else None
        if acil:
            x["e"] = gun(acil)
        kotu = [(j, v) for j, v in sorted(kat.items(), key=lambda q: q[1])[:3] if v <= -0.003]
        if kotu:
            x["k"], u = [], {}
            for j, v in kotu:                                      # bu hisse alınırken bugünkü uyarılar yanar mıydı; satış kaç gün bekledi?
                t = next((t for t in alis.get(j, []) if t["a"] <= b and t["s"] > a), None)
                bek = max(kil.get(j, 0), t["bek"] if t and t["s"] <= b + 60 else 0) if kil.get(j) else 0
                x["k"].append([V.kod[j], y(v * 100)] + ([bek] if bek >= KILIT_GUN else []))
                if t:
                    u["2"] = u.get("2", []) + ([V.kod[j]] if sum(t["is"]) >= 2 else [])
                    u["3"] = u.get("3", []) + ([V.kod[j]] if t["is"][0] else [])
            x["u"] = {k: v for k, v in u.items() if v}
        out.append(x)
    return out, P[-1] != V.n - 1                                   # ikinci: son karar hâlâ sürüyor mu


def ana_neden(x):
    return min((x["b"], "b"), (x["h"], "h"), (x["a"], "a"))[1] if x["f"] < 0 else ""


def yanilgi_kur(V, eski):
    r, iz, el = kosu(V, izle=True)
    T = islemler(V, r, iz, el)
    K, suren = kararlar(V, r, el, T)
    C = canli(V)
    if C:                                                          # canlı deneme başladıktan sonraki kararlar: gerçekte yazılan sonuç da görünsün
        d = M.oku("golge_durum.json")["kural"]["sistem"]["deger"]
        for x in K:
            if x["t"] in d and x["s"] in d:
                x["c"] = y((d[x["s"]] / d[x["t"]] - 1) * 100)
    B = K[:-1] if suren else K                                     # sayılara yalnız sonucu belli kararlar girer
    kay, art = [x for x in B if x["f"] < 0], [x for x in B if x["f"] >= 0]
    N = []
    for k in "bha":
        G = [x for x in kay if ana_neden(x) == k]
        N.append({"k": k, "n": len(G), "ort": y(np.mean([x["f"] for x in G])) if G else 0, "en": min(G, key=lambda x: x["f"])["t"] if G else None})
    Z = [(x, x["xu"] - x["bos"]) for x in B if not x["g"]]
    kac, kor = [q for q in Z if q[1] > 0], [q for q in Z if q[1] <= 0]
    N.append({"k": "z", "n": len(kac), "top": len(Z), "ort": y(np.mean([f for _, f in kac])), "kor": y(np.mean([f for _, f in kor])), "en": max(kac, key=lambda q: q[1])[0]["t"]})
    I = [(x[0], x[1]) for x in M.oku("kriz_gecmis.json")["ikaz"]]
    G = [x for x in B if x["g"]]
    ikazli = [x for x in G if any(0 <= (date.fromisoformat(x["t"]) - date.fromisoformat(t)).days <= 45 for t, _ in I)]
    say = lambda L: [len(L), sum(x["f"] < 0 for x in L)]
    f = lambda t: t["g"] - t["p"]
    is2, is3 = [t for t in T if sum(t["is"]) >= 2], [t for t in T if t["is"][0]]
    ozet = lambda L: {"n": len(L), "y": sum(f(t) < 0 for t in L), "kil": sum(t["bek"] >= KILIT_GUN for t in L), "iyi": sum(t["pay"] * f(t) >= 0.02 for t in L)}
    en = sorted(kay, key=lambda x: x["f"])[:8]                     # süren karar bitmeden bu listeye girmez
    for x in en + K[-6:]:                                          # karar günü ya da dönem içinde kriz ikazı
        q = [t for t, _ in I if t <= x["s"] and (date.fromisoformat(x["t"]) - date.fromisoformat(t)).days <= 45]
        if q:
            x["i"] = q[-1]
    Y = dict(eski)
    Y.update({"t": date.today().isoformat(), "son": V.cal[-1].date().isoformat(), "suren": int(suren),
              "n": [len(B), len(kay)], "ort": [y(np.mean([x["f"] for x in art])), y(np.mean([x["f"] for x in kay]))], "N": N,
              "al": {**ozet(T), "gun": [int(np.median([t["s"] - t["a"] for t in T if f(t) < 0])), int(np.median([t["s"] - t["a"] for t in T if f(t) >= 0]))]},
              "uy": {"kilit": ozet(is2), "kat3": ozet(is3), "kriz": [say(ikazli), say([x for x in G if x not in ikazli])]},
              "S": [[x["t"], x["f"], ana_neden(x)] for x in K], "L": en, "K": K[-6:][::-1],
              "H": [[t["k"], V.cal[t["a"]].date().isoformat(), V.cal[t["s"]].date().isoformat(), y(t["g"] * 100), t["bek"] if t["bek"] >= KILIT_GUN else 0, 2 if sum(t["is"]) >= 2 else int(t["is"][0])]
                    for t in sorted(T, key=lambda t: t["pay"] * f(t))[:8]]})
    Y.setdefault("A", {})
    Y.setdefault("D", [])
    return Y, T


# ---------------------------------------------------------------- yaz, karşılaştır
def islem_yaz(V, T):
    with open(ISLEM, "w", encoding="utf-8", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["hisse", "alis", "satis", "getiri", "ppf", "bist100", "bekledi"])
        for t in T:
            w.writerow([t["k"], V.cal[t["a"]].date(), V.cal[t["s"]].date(), y(t["g"] * 100), y(t["p"] * 100), y(t["x"] * 100), t["bek"]])


def islem_farki(V, T):
    """Yayımlanan işlem dökümüyle fark: hangi hissenin hangi işlemi değişti? Geçmiş farklı çıkınca neden buradan aranır."""
    if not os.path.exists(ISLEM):
        return []
    with open(ISLEM, encoding="utf-8") as f:
        E = {(r["hisse"], r["alis"]): (r["satis"], float(r["getiri"])) for r in csv.DictReader(f)}
    if not E:
        return []
    son = max(s for s, _ in E.values())
    N = {(t["k"], V.cal[t["a"]].date().isoformat()): (V.cal[t["s"]].date().isoformat(), y(t["g"] * 100)) for t in T}
    L = [(k, E.get(k), N.get(k)) for k in sorted(set(E) | set(N), key=lambda k: k[1]) if (E.get(k) or N[k])[0] <= son]
    return [x for x in L if x[1] is None or x[2] is None or x[1][0] != x[2][0] or abs(x[1][1] - x[2][1]) > 1]


def yaz(yol, x, sik):
    js = lambda v: json.dumps(v, ensure_ascii=False, default=lambda o: o.item(), **({"separators": (",", ":")} if sik else {}))
    if sik:
        m = js(x)
    else:                                                          # elle yazılan bölümler okunur kalsın: her kayıt bir satır
        P = []
        for k, q in x.items():
            if isinstance(q, list) and q and isinstance(q[0], dict):
                P.append(f'"{k}": [\n' + ",\n".join(map(js, q)) + "\n]")
            elif k == "A" and q:
                P.append('"A": {\n' + ",\n".join(f'"{t}": {js(v)}' for t, v in sorted(q.items())) + "\n}")
            else:
                P.append(f'"{k}": {js(q)}')
        m = "{\n" + ",\n".join(P) + "\n}\n"
    with open(yol, "w", encoding="utf-8") as f:
        f.write(m)


def veri(ham):
    if ham and os.path.exists(ham):
        with open(ham, "rb") as f:
            H = pickle.load(f)
    else:
        kod = {s.replace(".IS", "") for s in M.oku("semboller.json")}
        if os.path.exists(ISLEM):                                  # sistemin bir zamanlar tuttuğu hisse listeden çıkmış olsa da geçmişte kalsın
            with open(ISLEM, encoding="utf-8") as f:
                kod |= {r["hisse"] for r in csv.DictReader(f)}
        H = M.ham_indir(kodlar=sorted(kod))
        if ham:
            with open(ham, "wb") as f:
                pickle.dump(H, f)
    if H["C"].shape[1] < 0.97 * len(M.oku("semboller.json")) or pd.isna(H["xu"].iloc[-1]):
        sys.exit("DUR: fiyatların hepsi indirilemedi. Hiçbir dosya değişmedi; birkaç dakika sonra yeniden dene.")
    while True:                                                    # gün sürerken gelen ya da hisselerin çoğu eksik olan son gün alınmaz
        dolu, son = H["C"].notna().sum(axis=1), H["C"].index[-1]
        if son.date() < date.today() or time.gmtime().tm_hour >= 16:
            alt = 0.9 * dolu.iloc[-30:].median()
            if dolu[son] < alt and son in H["xu"].index:           # sabah Yahoo'da dünün satırı boş olur
                n = son_gun_tamamla(H, son)
                print(f"{tr(son)} Yahoo'da eksikti; {n} hissenin kapanışı motorun kaydından alındı")
                dolu = H["C"].notna().sum(axis=1)
            if dolu[son] >= alt:
                return H
        H = {k: v[v.index < son] for k, v in H.items()}


def main():
    ham = sys.argv[sys.argv.index("--ham") + 1] if "--ham" in sys.argv else None
    kabul = sys.argv[sys.argv.index("--kabul") + 1] if "--kabul" in sys.argv else None
    yeni_kural = sys.argv[sys.argv.index("--kural") + 1] if "--kural" in sys.argv else None
    if any(x is not None and len(x) < 20 for x in (kabul, yeni_kural)):
        sys.exit("DUR: --kabul ya da --kural'dan sonra nedeni bir cümleyle yaz (en az 20 karakter).")
    t0 = time.time()
    eski = M.oku("gecmis.json")
    V = M.kur(veri(ham))
    print(f"Veri: {V.m} hisse, son gün {V.cal[-1].date()} ({time.time() - t0:.0f} sn)")
    if V.cal[-1].date().isoformat() < eski["veri_sonu"]:
        sys.exit("DUR: indirilen veri yayımlanandan eski. Hiçbir dosya değişmedi.")
    G, hesap = gecmis_kur(V, eski, zincir=kabul is None and yeni_kural is None)
    if yeni_kural:
        G["kural"] = {"t": date.today().isoformat(), "m": yeni_kural}
    F, buy = karsilastir(eski, hesap)
    kotu = max(F, key=lambda x: abs(x[2] - x[1]))
    enb, tuttu = abs(kotu[2] - kotu[1]), abs(kotu[2] - kotu[1]) <= YIL_PAY and abs(buy) <= REEL_PAY
    print(f"Baştan hesap: en büyük yıl farkı {kotu[2] - kotu[1]:+.2f} puan ({kotu[0]}), yıllık büyüme farkı {buy:+.3f} puan → {'TUTTU' if tuttu else 'TUTMADI'}")
    Y0 = M.oku("yanilgi.json") if os.path.exists(YANILGI) and os.path.getsize(YANILGI) else {}
    Y, T = yanilgi_kur(V, Y0)
    D = islem_farki(V, T)
    if yeni_kural:
        D = []
    if D:
        print(f"Değişen işlem: {len(D)} (yayımlanan → şimdi)")
        for k, a, b in D[:15]:
            print("  ", *k, "|", a, "→", b)
    if tuttu or kabul or yeni_kural:
        islem_yaz(V, T)
    if kabul and not tuttu:
        Y["D"] = Y["D"] + [{"t": date.today().isoformat(), "k": "veri", "ad": f"Sistemin {kotu[0]} getirisi", "e": f"%{kotu[1]:.1f}".replace(".", ","), "y": f"%{kotu[2]:.1f}".replace(".", ","), "once": f"{kotu[0]} yılında TL olarak %{kotu[1]:.1f} yazıyordu.".replace(".", ",", 1),
                            "dogru": f"Doğrusu %{kotu[2]:.1f}.".replace(".", ",", 1), "neden": kabul, "g": "#gecmis/getiri"}]
    n = len(F)
    G["saglama"] = {"t": date.today().isoformat(), "s": 0 if tuttu or kabul or yeni_kural else 1, "yil": n, "fark": y(0 if yeni_kural else enb, 2),
                    "m": "Al sat kuralı değişti; bütün geçmiş yeni kuralla baştan hesaplandı." if yeni_kural else f"Baştan hesaplandı: {n} yılın hepsi aynı çıktı." if tuttu else f"Baştan hesaplandı ve {kotu[0]} yılı düzeltildi: {kabul}" if kabul
                    else f"Baştan hesaplanınca {kotu[0]} yılı {enb:.1f} puan farklı çıktı; nedeni bulunana kadar eski rakam duruyor.".replace(".", ",", 1)}
    yaz(GECMIS, G, True)
    yaz(YANILGI, Y, False)
    i = G["maliyetler"].index(ANA)
    q = G["yillik"][i]
    print(f"gecmis.json: {G['veri_sonu']} gününe kadar; yılda reel %{q['reel_cagr']}, en derin düşüş %{q['mdd']}; {G['ay'][-1][:4]} yılı TL %{q['nom'][-1]}, PPF %{G['yillik_ppf'][-1]}, BIST100 %{G['yillik_xu100'][-1]}")
    print(f"yanilgi.json: {Y['n'][0]} kararın {Y['n'][1]} tanesi PPF'nin gerisinde")
    print("Son karar:", Y["K"][0]["t"], "sistem", Y["K"][0]["sis"], "PPF", Y["K"][0]["ppf"], "BIST100", Y["K"][0]["xu"], "(sürüyor)" if Y["suren"] else "")
    if len(Y["K"]) > 1:
        print("Sonucu belli son karar:", json.dumps(Y["K"][1 if Y["suren"] else 0], ensure_ascii=False))
    bek = [x for x in Y["L"] + [k for k in Y["K"][Y["suren"]:] if k["f"] <= -2] if x["t"] not in Y["A"]]   # süren kararın nedeni bitince yazılır
    for x in {b["t"]: b for b in bek}.values():
        print("AÇIKLAMA BEKLİYOR:", x["t"], "→", x["s"], "| fark", x["f"], "| borsa", x["b"], "hisse", x["h"], "altın", x["a"], "|", x.get("k", ""))
    print(f"Bitti, {time.time() - t0:.0f} sn")


# ---------------------------------------------------------------- yayımlanabilir mi?
TUR = {"donem": "yanlış dönem", "eksik": "eksik hesap", "veri": "yanlış veri", "emir": "gerçekte yapılamayan işlem", "kayit": "kayıt ve zaman", "tahmin": "tutmayan tahmin"}


def denetle():
    H, U, bugun = [], [], date.today().isoformat()
    G, N = M.oku("gecmis.json"), M.oku("yanilgi.json")
    onceki = lambda ad: json.loads(git("show", f"origin/main:{ad}") or "null")
    gun = lambda t: isinstance(t, str) and re.fullmatch(r"\d{4}-\d\d-\d\d", t) and t <= bugun

    def yazi(ad, v, lo, hi):
        if not isinstance(v, str) or not lo <= len(v) <= hi:
            H.append(f"{ad}: {lo}-{hi} karakter olmalı ({len(v) if isinstance(v, str) else 'yok'})")
        elif re.search(r"[<>]|\bEVDS\b|@|\b05\d\d", v):
            H.append(f"{ad}: yasak işaret ya da bilgi")

    n = len(G["ay"])
    if any(len(G[k]) != n for k in ("xu100", "ppf", "tufe_endeks")) or any(len(s) != n for s in G["sistem"]) or G["ay"] != [str(p) for p in pd.period_range("2009-12", periods=n, freq="M")]:
        H.append("gecmis.json: ay sayıları tutmuyor")
    if any(len(q[k]) != int(G["ay"][-1][:4]) - 2009 for q in G["yillik"] for k in ("reel", "nom")) or min(min(s) for s in G["sistem"]) <= 0:
        H.append("gecmis.json: yıllar eksik ya da rakam bozuk")
    if not gun(G["veri_sonu"]) or not gun(G["uretim"]) or G["ay"][-1] != G["veri_sonu"][:7]:
        H.append("gecmis.json: tarihler tutmuyor")
    E = onceki("gecmis.json")
    if E:
        if G["veri_sonu"] < E["veri_sonu"]:
            H.append("gecmis.json: veri eskiye dönmüş")
        k = len(E["ay"]) - 1
        if any(abs(a / b - 1) > 1e-9 for s, e in zip(G["sistem"], E["sistem"]) for a, b in zip(s[:k], e[:k])) and (G.get("kural") or {}).get("t") != bugun \
                and not (N["D"] and N["D"][-1]["t"] == bugun and N["D"][-1]["ad"].startswith("Sistemin 20")):
            H.append("gecmis.json: kapanmış bir ay değişmiş; bunu yalnız --kabul \"neden\" ya da onaylı kural değişikliğinde --kural \"neden\" yapabilir")
    if G.get("saglama", {}).get("s"):
        U.append("geçmiş baştan hesaplanınca tutmadı; nedenini ara")
    if N.get("son") != G["veri_sonu"]:
        H.append("yanilgi.json ile gecmis.json aynı günün değil; betiği yeniden çalıştır")
    T = {x[0] for x in N["S"]}
    for t, a in N["A"].items():
        if t not in T:
            H.append(f"A[{t}]: böyle bir karar günü yok")
        yazi(f"A[{t}].m", a.get("m"), 40, 300)
        if a.get("u") and not re.match(r"https://[^\s/]+\.[^\s/]+", a["u"]):
            H.append(f"A[{t}]: kaynak https olmalı")
    for q, d in enumerate(N["D"]):
        ad = f"D[{q}] {d.get('ad', '')[:24]}"
        yazi(ad + ".ad", d.get("ad"), 6, 44)
        for k, lo, hi in (("once", 12, 170), ("dogru", 12, 190), ("neden", 12, 260), ("e", 1, 18), ("y", 1, 18)):
            yazi(f"{ad}.{k}", d.get(k), lo, hi)
        if d.get("k") not in TUR or not gun(d.get("t")):
            H.append(f"{ad}: tür ya da tarih geçersiz")
        if d.get("g") and not re.fullmatch(r"#[a-z]+(/[a-z]+)?", d["g"]):
            H.append(f"{ad}: bağlantı geçersiz")
        if d.get("u") and not re.match(r"https://[^\s/]+\.[^\s/]+", d["u"]):
            H.append(f"{ad}: kaynak https olmalı")
    if [d["t"] for d in N["D"]] != sorted(d["t"] for d in N["D"]):
        H.append("D tarih sırasında değil; yeni düzeltme sona eklenir")
    E = onceki("yanilgi.json")
    if E:
        if N["D"][:len(E["D"])] != E["D"]:
            H.append("D: eski düzeltme değişmiş ya da silinmiş")
        for t in E["A"]:
            if t not in N["A"]:
                U.append(f"A[{t}]: eski açıklama silinmiş")
    for x in N["L"]:
        if x["t"] not in N["A"]:
            U.append(f"{x['t']} kararının açıklaması yok (borsa {x['b']}, hisse {x['h']}, altın {x['a']})")
    for a in H:
        print("HATA", a)
    for a in U:
        print("DİKKAT", a)
    print("TAMAM" if not H else f"{len(H)} hata var, yayımlama")
    return 1 if H else 0


if __name__ == "__main__":
    sys.exit(denetle()) if "--denetle" in sys.argv else main()
