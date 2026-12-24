"""Beklenti ekranı: piyasa tahminlerinin ortalaması, geçmişteki yanılma payı ve güven puanı. Yalnız bilgi; hiçbir alım satım kararına girmez.
Kaynak: Merkez Bankası Piyasa Katılımcıları Anketi (EVDS, 2001'den beri) + kurumların tarihli tahminleri (kurum_tahmin.json, elle).
Yöntem ve eşikler sonuçlar görülmeden yazıldı (EK 32 ve EK 33):
- ortalama: her kaynak tek oy, son TAZE gün içindeki tahminler;
- güven puanı: geçmişteki tahminlerin kaçı «yakın» çıktı × 10; tüm geçmiş ile son 5 yılın küçüğü;
- yanılma payı: geçmişteki olan/tahmin oranlarının (faizde farkın) %10–%90'ı; fiyatlarda kendi geçmiş hareketi."""
import re
from datetime import date

import numpy as np

GRAM = 31.1035
TAZE = 120                                                                       # kurum tahmini bu kadar günden eskiyse ortalamaya girmez
YAKIN = {"enf": 5.0, "faiz": 5.0, "dolar": 10.0, "altin": 10.0, "bist": 10.0, "zam": 1.0, "kira": 2.0}
SERI = {"E12": "TP.PKAUO.S01.E.U", "YS": "TP.PKAUO.S01.D.U", "A0": "TP.PKAUO.S01.A.U", "A1": "TP.PKAUO.S01.B.U", "A2": "TP.PKAUO.S01.C.U",
        "U12": "TP.PKAUO.S05.C.U", "UYS": "TP.PKAUO.S05.B.U", "F0": "TP.PKAUO.S04.C.U", "F12": "TP.PKAUO.S04.D.U", "IX": "TP.GENENDEKS.T1"}
_q = lambda v, p: float(np.quantile(v, p))
_r = lambda x, n=2: None if x is None else round(float(x), n)


def ek(a, n):
    y, m = int(a[:4]), int(a[5:])
    t = y * 12 + m - 1 + n
    return f"{t // 12}-{t % 12 + 1:02d}"


def fark(a, b):
    """a'dan b'ye kaç ay."""
    return (int(b[:4]) - int(a[:4])) * 12 + int(b[5:]) - int(a[5:])


def guncelle(S, evds, bugun, tufe_aylik, fiyat):
    """Saklanan aylık serilere yeni ayları ekler. Dönen: hata metni ya da None."""
    hata = None
    bas = date(bugun.year - (bugun.month <= 4), (bugun.month - 5) % 12 + 1, 1)
    x, h = evds(list(SERI.values()), bas, bugun)
    if h:
        hata = h
    else:
        for k, kod in SERI.items():
            for t, v in x[kod].items():
                S[k][f"{t:%Y-%m}"] = round(float(v), 4)
    son = max(S["IX"])                                                            # EVDS gelmediyse açıklanan aylık TÜFE ile endeks yürür
    while ek(son, 1) in tufe_aylik:
        S["IX"][ek(son, 1)] = round(S["IX"][son] * (1 + float(tufe_aylik[ek(son, 1)]) / 100), 4)
        son = ek(son, 1)
    bu = f"{bugun:%Y-%m}"
    for k, s in fiyat.items():                                                    # biten ayların son fiyatı
        if s is None or not len(s):
            continue
        g = s[-400:]
        for ay, v in g.groupby(g.index.strftime("%Y-%m")).last().items():
            if ay < bu and ay > max(S[k]):
                S[k][ay] = round(float(v), 4)
    return hata


def yillik(S):
    IX = S["IX"]
    return {a: (IX[a] / IX[ek(a, -12)] - 1) * 100 for a in IX if ek(a, -12) in IX}


def yol(S, a, bit, bilinen=None):
    """a ayının anketine göre beklenen TÜFE endeksi. bilinen: açıklanmış son ay (yoksa a-1). Bilinen aylar gerçek, sonrası anket."""
    IX = S["IX"]
    t = bilinen or ek(a, -1)
    o = {k: v for k, v in IX.items() if k <= t}
    x, y = o[t], int(a[:4])
    hedef = o[f"{y - 1}-12"] * (1 + S["YS"][a] / 100) if f"{y - 1}-12" in o else None
    m = ek(t, 1)
    while m <= bit:
        i = fark(a, m)
        yakin = S[("A0", "A1", "A2")[i]].get(a) if 0 <= i < 3 else None
        if yakin is not None:
            x *= 1 + yakin / 100
        elif hedef and m <= f"{y}-12":
            x *= (hedef / x) ** (1 / (fark(m, f"{y}-12") + 1))
        elif a in o and m <= ek(a, 12):
            x *= (o[a] * (1 + S["E12"][a] / 100) / x) ** (1 / (fark(m, ek(a, 12)) + 1))
        else:
            x *= (1 + S["E12"][a] / 100) ** (1 / 12)
        o[m] = x
        m = ek(m, 1)
    return o


def puan(L, son):
    """L: [yakın mı]; son: son 5 yıla düşen kayıt sayısı. Dönen (puan 0–10, tüm %, son %, n)."""
    if not L:
        return None
    a, b = float(np.mean(L)), float(np.mean(L[-son:]))
    return {"p": int(np.floor(min(a, b) * 10 + 0.5)), "a": _r(a * 100, 0), "s": _r(b * 100, 0), "n": len(L)}


def tutma(T, mod, mn=36):
    """T: [(ay, tahmin, olan, sonucun ayı)]. Aralık yalnız o gün sonucu bilinenlerle kurulsaydı kaç kez tutardı (%)."""
    ok = []
    for a, e, o, _ in T:
        G = [(z[2] / z[1] if mod == "oran" else z[2] - z[1]) for z in T if ek(z[3], 1) <= a]
        if len(G) >= mn:
            l, h = _q(G, .1), _q(G, .9)
            ok.append(e * l <= o <= e * h if mod == "oran" else e + l <= o <= e + h)
    return _r(np.mean(ok) * 100, 0) if len(ok) >= 24 else None


def hareket(s, h):
    """Aylık fiyat serisinde h aylık değişim oranları {ay: oran}."""
    return {a: s[ek(a, h)] / s[a] for a in sorted(s) if ek(a, h) in s}


def hareket_tutma(s, h, mn=60):
    d, ok = hareket(s, h), []
    A = list(d)
    for i, a in enumerate(A):
        G = [d[b] for b in A[:i] if ek(b, h) <= a]
        if len(G) >= mn:
            ok.append(_q(G, .1) <= d[a] <= _q(G, .9))
    return _r(np.mean(ok) * 100, 0) if len(ok) >= 24 else None


def _kurum(K, id_, hedef, bugun):
    """Hedef ayı tutan (en çok 1 ay fark) ve taze kurum tahminleri: [[ad, değer, tarih, bağlantı]]."""
    L = []
    for x in (K.get("L") or {}).get(id_, []):
        if abs(fark(x["h"], hedef)) <= 1 and 0 <= (bugun - date.fromisoformat(x["t"])).days <= TAZE:
            L.append([x["ad"], x["v"], x["t"], x.get("u")])
    return sorted(L, key=lambda x: x[1])


def _ozet(anket, L, n=2):
    v = ([anket] if anket is not None else []) + [x[1] for x in L]
    return {"o": _r(np.mean(v), n), "u": [_r(min(v), n), _r(max(v), n)], "n": len(v), "ank": _r(anket, n), "k": L} if v else None


def hesapla(S, K, bugun, simdi, ppf=None):
    """simdi: {'ons','usd','bist'} bugünkü fiyatlar; ppf: (bugünkü brüt TLREF %, stopaj %). Dönen: uygulamanın okuyacağı sözlük."""
    Y, a, tb = yillik(S), max(S["E12"]), max(S["IX"])                             # a: son anket ayı, tb: açıklanmış son TÜFE ayı
    bu, y = f"{bugun:%Y-%m}", int(a[:4])
    C = {"t": bugun.isoformat(), "ank": a, "tufe": tb, "L": {}}

    # 1) enflasyon
    T12 = [(k, S["E12"][k], Y[ek(k, 12)], ek(k, 12)) for k in sorted(S["E12"]) if ek(k, 12) in Y]
    H = []
    if f"{y}-12" > tb:
        T = [(f"{z}-{a[5:]}", S["YS"][f"{z}-{a[5:]}"], Y[f"{z}-12"]) for z in range(2001, y) if f"{z}-{a[5:]}" in S["YS"] and f"{z}-12" in Y]
        z = _ozet(S["YS"][a], _kurum(K, "enf", f"{y}-12", bugun))
        r = [o / e for _, e, o in T]
        z.update(h=f"{y}-12", ad="yil", r=[_r(z["o"] * _q(r, .1)), _r(z["o"] * _q(r, .9))], m=_r(z["o"] * st_med(r)), tut=None,
                 dus=_r(100 * np.mean([o > e for _, e, o in T]), 0), g=puan([abs(o - e) <= YAKIN["enf"] for _, e, o in T], 5))
        H.append(z)
    h12, r = ek(a, 12), [o / e for _, e, o, _ in T12]
    z = _ozet(S["E12"][a], _kurum(K, "enf", h12, bugun))
    z.update(h=h12, ad="12", r=[_r(z["o"] * _q(r, .1)), _r(z["o"] * _q(r, .9))], m=_r(z["o"] * st_med(r)), tut=tutma(T12, "oran"),
             dus=_r(100 * np.mean([x[2] > x[1] for x in T12]), 0), d5=_r(100 * np.mean([x[2] > x[1] for x in T12[-60:]]), 0), g=puan([abs(x[2] - x[1]) <= YAKIN["enf"] for x in T12], 60))
    H.append(z)
    enf = z
    C["L"]["enf"] = {"x": _r(Y[tb]), "H": H, "gec": [[z, _r(S["YS"][f"{z}-01"]), _r(Y[f"{z}-12"])] for z in range(y - 6, y + 1) if f"{z}-12" in Y and f"{z}-01" in S["YS"]]}

    # 2) politika faizi: sonucu, 12 ay sonraki anketin ilk toplantı beklentisi
    TF = [(k, S["F12"][k], S["F0"][ek(k, 12)], ek(k, 12)) for k in sorted(S["F12"]) if ek(k, 12) in S["F0"]]
    d = [x[2] - x[1] for x in TF]
    z = _ozet(S["F12"][a], _kurum(K, "faiz", h12, bugun))
    z.update(h=h12, ad="12", r=[_r(max(0, z["o"] + _q(d, .1))), _r(z["o"] + _q(d, .9))], m=_r(z["o"] + st_med(d)), tut=tutma(TF, "puan"),
             dus=_r(100 * np.mean([x > 0 for x in d]), 0), d5=_r(100 * np.mean([x > 0 for x in d[-60:]]), 0), g=puan([abs(x) <= YAKIN["faiz"] for x in d], 60))
    C["L"]["faiz"] = {"x": _r(S["F0"][a]), "H": [z], "gec": [[int(k[:4]) + 1, _r(e), _r(o)] for k, e, o, _ in TF if k[5:] == "12"][-6:]}

    # 3) dolar: anketin yanılması ile kurun kendi hareketinin en geniş zarfı
    U, H = S["usd"], []
    TU = [(k, S["U12"][k], U[ek(k, 12)], ek(k, 12)) for k in sorted(S["U12"]) if ek(k, 12) in U]
    hy = fark(bu, f"{y}-12")

    def zarf(o, r, h):
        c = list(hareket(U, h).values())
        return [_r(min(o * _q(r, .1), simdi["usd"] * _q(c, .1))), _r(max(o * _q(r, .9), simdi["usd"] * _q(c, .9)))]
    if hy >= 1:
        T = [(S["UYS"][f"{z}-{a[5:]}"], U[f"{z}-12"]) for z in range(2001, y) if f"{z}-{a[5:]}" in S["UYS"] and f"{z}-12" in U]
        r = [o / e for e, o in T]
        z = _ozet(S["UYS"][a], _kurum(K, "dolar", f"{y}-12", bugun))
        z.update(h=f"{y}-12", ad="yil", r=zarf(z["o"], r, hy), m=_r(z["o"] * st_med(r)), tut=None, dus=_r(100 * np.mean([x > 1 for x in r]), 0),
                 g=puan([abs(x - 1) * 100 <= YAKIN["dolar"] for x in r], 5))
        H.append(z)
    r = [x[2] / x[1] for x in TU]
    z = _ozet(S["U12"][a], _kurum(K, "dolar", h12, bugun))
    z.update(h=h12, ad="12", r=zarf(z["o"], r, max(1, fark(bu, h12))), m=_r(z["o"] * st_med(r)), tut=_dolar_tutma(S, TU), dus=_r(100 * np.mean([x > 1 for x in r]), 0), d5=_r(100 * np.mean([x > 1 for x in r[-60:]]), 0),
             g=puan([abs(x - 1) * 100 <= YAKIN["dolar"] for x in r], 60))
    H.append(z)
    dolar = z
    C["L"]["dolar"] = {"x": _r(simdi["usd"]), "H": H, "gec": [[z, _r(S["UYS"][f"{z}-01"]), _r(U[f"{z}-12"])] for z in range(y - 6, y + 1) if f"{z}-12" in U and f"{z}-01" in S["UYS"]]}

    # 4) altın ve BIST100: kurum hedefleri; aralık fiyatın kendi geçmiş hareketinden
    for id_, seri in (("altin", "ons"), ("bist", "bist")):
        G = [(int(x[0]), float(x[1]), S[seri].get(f"{x[0]}-12") or (simdi[seri] if f"{x[0]}-12" == bu else None)) for x in K["gec"][id_]]
        G = [x for x in G if x[2]]
        hd = sorted({x["h"] for x in K["L"].get(id_, []) if x["h"] > bu})
        if not hd:
            continue
        z = _ozet(None, _kurum(K, id_, hd[0], bugun), 0)
        eski = z is None
        if eski:                                                                 # taze tahmin kalmadı: eskisi «eski» notuyla durur, puan 0
            z = _ozet(None, sorted([[x["ad"], x["v"], x["t"], x.get("u")] for x in K["L"][id_] if x["h"] == hd[0]], key=lambda x: x[1]), 0)
        h = max(1, fark(bu, hd[0]))
        c = list(hareket(S[seri], h).values())
        g = puan([abs(o / e - 1) * 100 <= YAKIN[id_] for _, e, o in G], 5)
        if eski:
            g["p"] = 0
        z.update(h=hd[0], ad="hedef", r=[_r(simdi[seri] * _q(c, .1), 0), _r(simdi[seri] * _q(c, .9), 0)], m=_r(simdi[seri] * st_med(c), 0), tut=hareket_tutma(S[seri], h),
                 dus=_r(100 * np.mean([o > e for _, e, o in G]), 0), g=g, sik=_r(100 * np.mean([x >= z["o"] / simdi[seri] for x in c]), 0), eski=eski)
        X = {"x": _r(simdi[seri], 0), "H": [z], "gec": [[a_, _r(e, 0), _r(o, 0)] for a_, e, o in G][-6:]}
        if id_ == "altin":
            gr = {k: S["ons"][k] * U[k] / GRAM for k in S["ons"] if k in U}
            c, p = list(hareket(gr, h).values()), simdi["ons"] * simdi["usd"] / GRAM
            kur = dolar["o"] if abs(fark(hd[0], dolar["h"])) <= 1 else (H[0]["o"] if abs(fark(hd[0], H[0]["h"])) <= 1 else None)
            o = z["o"] * kur / GRAM if kur else None
            X["gram"] = {"x": _r(p, 0), "o": _r(o, 0), "kur": kur, "r": [_r(p * _q(c, .1), 0), _r(p * _q(c, .9), 0)], "tut": hareket_tutma(gr, h),
                         "sik": _r(100 * np.mean([x >= o / p for x in c]), 0) if o else None, "m": _r(p * st_med(c), 0)}
        C["L"][id_] = X

    # 5) memur zammı: toplu sözleşme + (6 aylık enflasyonun önceki zammı aşan kısmı)
    M, H = K.get("memur") or {}, []
    zam = lambda e, z: ((1 + max(0.0, (1 + e / 100) / (1 + M[ek(z, -6)] / 100) - 1)) * (1 + M[z] / 100) - 1) * 100
    alti = lambda o, z: (o[ek(z, -1)] / o[ek(z, -7)] - 1) * 100
    P = yol(S, a, ek(bu, 14), tb)
    donem = [z for z in sorted(M) if ek(z, -6) in M and ek(z, -1) > tb][:2]
    for z in donem:
        k = fark(tb, ek(z, -1))                                                  # daha açıklanmamış ay sayısı
        D = []
        for w in range(2013, y + 1):
            for m in ("01", "07"):
                g, an = f"{w}-{m}", ek(f"{w}-{m}", -k)
                if ek(g, -1) in S["IX"] and an >= "2013-01" and an in S["YS"]:
                    D.append((g, alti(yol(S, an, ek(g, -1)), g), alti(S["IX"], g)))
        d = [o - e for _, e, o in D]
        e = alti(P, z)
        kes = zam((S["IX"][tb] / S["IX"][ek(z, -7)] - 1) * 100, z) if ek(z, -7) <= tb else None
        o6 = {"h": z, "ad": "zam", "k6": _r(e), "o": _r(zam(e, z)), "r": [_r(max(zam(e + _q(d, .1), z), kes or M[z])), _r(zam(e + _q(d, .9), z))], "soz": M[z],
              "far": _r(((1 + zam(e, z) / 100) / (1 + M[z] / 100) - 1) * 100), "once": M[ek(z, -6)], "kes": _r(kes), "kal": k, "g": puan([abs(x) <= YAKIN["zam"] for x in d], 10), "tut": None}
        if not H:
            gec = [[g, _r(e_), _r(o_)] for g, e_, o_ in D][-6:]
        H.append(o6)
    if H:
        C["L"]["zam"] = {"x": None, "H": H, "gec": gec, "bir": H[0]["kal"]}
        s = donem[0]
        if ek(s, -6) in M and ek(s, -12) in M:
            C["L"]["zam"]["x"] = _r(zam(alti(S["IX"], ek(s, -6)), ek(s, -6)))

    # 6) kira artış tavanı: 12 aylık ortalama TÜFE
    ort = lambda o, m: (sum(o[ek(m, -i)] for i in range(1, 13)) / sum(o[ek(m, -i)] for i in range(13, 25)) - 1) * 100
    H = []
    for k in (1, 7):
        m, D = ek(tb, k + 1), []
        for an in sorted(S["YS"]):
            if an >= "2013-01" and ek(an, k - 1) in S["IX"]:
                D.append((ek(an, k), ort(yol(S, an, ek(an, k - 1)), ek(an, k)), ort(S["IX"], ek(an, k))))
        d = [o - e for _, e, o in D]
        e = ort(P, m)
        H.append({"h": m, "ad": "kira", "o": _r(e), "r": [_r(e + _q(d, .1)), _r(e + _q(d, .9))], "g": puan([abs(x) <= YAKIN["kira"] for x in d], 60), "kal": k, "tut": None})
    C["L"]["kira"] = {"x": _r(ort(S["IX"], ek(tb, 1))), "ay": ek(tb, 1), "H": H, "gec": []}
    C["yuz"] = _yuz(C, P, bu, ppf)
    if (K.get("diger") or {}).get("L"):                                       # TÜİK dışındaki yıllık enflasyon ölçüleri (İTO, ENAG); yalnız gösterilir
        C["diger"] = K["diger"]
    return C


def _ppf(C, ppf, h, f):
    """h ay PPF'de duran paranın net çarpanı: brüt faiz, politika faizi beklentisiyle aynı yönde düzgün iner ya da çıkar."""
    x = C["L"]["faiz"]["x"]
    ort = max(0.0, ppf[0] + (f - x) * min(h, 12) / 12 / 2)
    return (1 + ort * (1 - ppf[1] / 100) / 36500) ** (365 * h / 12)


def _yuz(C, P, bu, ppf):
    """Beklentiler tutarsa bugünkü 100 TL kurumların hedef ayında kaç olur: [ad, tahmin, alt, üst, geçmişin ortası]."""
    hd = next((C["L"][k]["H"][0]["h"] for k in ("altin", "bist") if k in C["L"] and not C["L"][k]["H"][0]["eski"]), None)
    f = C["L"]["faiz"]["H"][0]
    out = {"h": hd, "ay": fark(bu, hd) if hd else None, "L": []}
    if ppf and ppf[0]:
        out["basabas"] = _r((_ppf(C, ppf, 12, f["o"]) - 1) * 100, 1)
        out["sabit"] = _r((_ppf(C, ppf, 12, C["L"]["faiz"]["x"]) - 1) * 100, 1)
    if not hd or out["ay"] < 1:
        return out
    ekle = lambda ad, v: out["L"].append([ad] + [_r(x * 100, 0) for x in v])
    e = next((z for z in C["L"]["enf"]["H"] if z["h"] == hd), None)
    if e and ek(hd, -12) in P and bu in P:
        ekle("enf", [P[ek(hd, -12)] * (1 + v / 100) / P[bu] for v in (e["o"], *e["r"], e["m"])])
    if ppf and ppf[0]:
        ekle("ppf", [_ppf(C, ppf, out["ay"], v) for v in (f["o"], *f["r"], f["m"])])
    z = next((z for z in C["L"]["dolar"]["H"] if z["h"] == hd), None)
    if z:
        ekle("dolar", [v / C["L"]["dolar"]["x"] for v in (z["o"], *z["r"], z["m"])])
    g = (C["L"].get("altin") or {}).get("gram")
    if g and g["o"]:
        ekle("altin", [v / g["x"] for v in (g["o"], *g["r"], g["m"])])
    if "bist" in C["L"]:
        z = C["L"]["bist"]["H"][0]
        ekle("bist", [v / C["L"]["bist"]["x"] for v in (z["o"], *z["r"], z["m"])])
    return out


def st_med(v):
    return float(np.median(v))


def _dolar_tutma(S, TU, mn=36):
    U, ok = S["usd"], []
    d = hareket(U, 12)
    for a, e, o, _ in TU:
        r = [x[2] / x[1] for x in TU if ek(x[3], 1) <= a]
        if len(r) < mn or ek(a, -1) not in U:
            continue
        c, s = [v for b, v in d.items() if ek(b, 13) <= a], U[ek(a, -1)]
        ok.append(min(e * _q(r, .1), s * _q(c, .1)) <= o <= max(e * _q(r, .9), s * _q(c, .9)))
    return _r(np.mean(ok) * 100, 0) if len(ok) >= 24 else None


def kayit(F, C, S, simdi, bugun):
    """Canlı karne: her anket ayının tahmini bir kez yazılır, değiştirilmez; hedef ayı gelince olan eklenir."""
    K, Y, bu = F.setdefault("kay", {}), yillik(S), f"{bugun:%Y-%m}"
    if C["ank"] not in K:
        K[C["ank"]] = {i: [[h["h"], h["o"]] for h in v["H"]] for i, v in C["L"].items()}
    olan = {"enf": lambda h: Y.get(h), "faiz": lambda h: S["F0"].get(h), "dolar": lambda h: S["usd"].get(h), "altin": lambda h: S["ons"].get(h), "bist": lambda h: S["bist"].get(h),
            "zam": lambda h: None, "kira": lambda h: None}
    L = []
    for a, v in sorted(K.items()):
        for i, H in v.items():
            for h, o in H:
                g = olan[i](h) if h < bu else None
                if g is not None and (h > a or i == "enf"):
                    f = abs(g - o) if i in ("enf", "faiz") else abs(g / o - 1) * 100
                    L.append([i, a, h, o, _r(g), int(f <= YAKIN[i])])
    C["canli"] = {"bas": min(K), "L": L[-12:], "n": len(L), "y": sum(x[5] for x in L)}


def uret(F, K, bugun, evds, tufe_aylik, fiyat, ppf=None):
    """F: tahmin_seri.json (güncellenip geri yazılır), K: kurum_tahmin.json. Dönen (F, çıktı, sağlık)."""
    S = F["S"]
    hata = guncelle(S, evds, bugun, tufe_aylik, fiyat)
    simdi = {k: float(s.dropna().iloc[-1]) for k, s in fiyat.items() if s is not None and len(s.dropna())}
    for k in ("ons", "usd", "bist"):
        simdi.setdefault(k, S[k][max(S[k])])
    C = hesapla(S, K, bugun, simdi, ppf)
    kayit(F, C, S, simdi, bugun)
    bekle = ek(f"{bugun:%Y-%m}", 0 if bugun.day >= 25 else -1)                    # anket ayın üçüncü haftasına kadar çıkar
    return F, C, {"ok": C["ank"] >= bekle, "msg": hata, "date": C["ank"]}
