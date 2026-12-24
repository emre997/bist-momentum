"""Kriz nöbeti (data.json → kriz, kriz_gecmis.json): on iki kriz türünün ihtimali, ikaz seviyesi, süren krizler ve ikaz karnesi.

Yalnız bilgi verir; listeyi, alım satım kararını ve boştaki para kuralını etkilemez. Tanımlar ve sınavlar araştırma notu EK 48-51'de:
- Seviye (s): 0 sakin, 1 izle, 2 dikkat, 3 alarm ya da sürüyor. Dikkat (A) ve Alarm (B) kısa sürede sert harekete bakar (KURAL).
- Alarm başlar: B eşiği ya da kriz koşulu (K) sağlandı. Geçti: SESSIZ gün boyunca ne A, ne B, ne K. O zamana kadar «sürüyor».
- Kırmızı kod: son 30 günde en az 4 türde Dikkat. Genel seviye yalnız YENİ alarmla yükselir; süren kriz onu yüksek tutmaz.
- Yüzdeler, krizlerin geçmişte ne sıklıkta başladığıdır (kriz_gecmis.json → T). Sınavı geçen bir işaret yanınca o durumdaki sıklık kullanılır (ISARET).
- Savaş, salgın, fon krizi, siyasi şok ve deprem fiyattan anlaşılmaz: kriz_haber.json'dan gelir (ayda iki kez haberlerden yenilenir);
  savaş için ayrıca gazetelerdeki savaş haberlerini sayan endeks (GPR; Caldara ve Iacoviello) kullanılır.
- Bu on ikisinin dışındaki riskleri de aynı haber taraması bulur (kriz_haber.json → Y). Tarama her birine üç not verir (etki, yakınlık, kanıt);
  önem puanını ve seviyeyi buradaki kural hesaplar (yeni_riskler). Geçmiş örnekleri sayılamadığı için yüzde verilmez.
"""
import io
import json

import numpy as np
import pandas as pd

SURUM = 1
SESSIZ, YENI, KOD_TUR = 30, 30, 4                                                 # gün, gün, tür
GPR_URL = "https://www.matteoiacoviello.com/gpr_files/data_gpr_daily_recent.xls"
# n iş gününde değişim: a = Dikkat, b = Alarm eşiği (%), y = yön; k = kriz koşulu (deg: g iş gününde değişim, tepe: son 12 ayın zirvesine uzaklık)
KURAL = {"kur": dict(n=10, a=4, b=8, y=1, k=("deg", 63, 15)), "borsa": dict(n=10, a=10, b=15, y=-1, k=("deg", 63, 20)),
         "dunya": dict(n=20, a=8, b=12, y=-1, k=("tepe", 252, 20)), "yz": dict(n=20, a=10, b=15, y=-1, k=("tepe", 252, 25)),
         "petrol": dict(n=20, a=20, b=35, y=1, k=("deg", 63, 30))}
SAVAS = dict(a=2.0, b=3.0, k=1.75)                                                # 7 gün ÷ son 1 yıl; son 30 gün ÷ önceki 5 yıl
ISARET = {"yz": (45, 2), "petrol": (50, 10), "dunya": (30, 2), "kur": (80, 15)}   # işaret yanınca (1 yıl %, 1 ay %)
TURLER = ("yz", "kur", "borsa", "petrol", "siyasi", "savas", "enf", "dunya", "konut", "fon", "salgin", "deprem")
OLCULEN = ("kur", "borsa", "dunya", "yz", "petrol", "savas")
EN_AZ, TAZE = 5, 45                                                               # taramada bulunan risk: listeye girme puanı (10 üzerinden), kaç gün doğrulanmazsa düşer


def _r(x, n=1):
    return None if x is None or not np.isfinite(x) else (int(round(float(x))) if n == 0 else round(float(x), n))


def _g(t):
    return t.date().isoformat()


def ay_fark(a, b):
    """b − a, ay olarak («2026-11» biçimi)."""
    return (int(b[:4]) - int(a[:4])) * 12 + int(b[5:7]) - int(a[5:7])


def temiz(s, ref=None):
    """Hatalı günleri ayıklar: 5 günlük ortancadan %12'den çok sapan gün silinir (gerçekse ertesi gün komşusu doğrular ve geri gelir).

    ref: resmî seri; son günlerdeki sert hareketi en çok %10 farkla doğruluyorsa o gün hemen sayılır."""
    s = s.dropna()
    s = s[~s.index.duplicated()].sort_index()
    kotu = (s / s.rolling(5, center=True, min_periods=3).median() - 1).abs() >= .12
    if ref is not None and len(ref):
        r = ref.reindex(s.index, method="ffill", tolerance=pd.Timedelta(days=4))
        kotu &= ~((s / r - 1).abs() <= .10)
    return s[~kotu]


def uzat(spot, vade):
    """Spot petrol birkaç gün geç gelir; eksik günler vadeli fiyatın değişimiyle tamamlanır."""
    if spot is None or vade is None:
        return spot if vade is None else vade
    b = vade.asof(spot.index[-1])
    y = vade[vade.index > spot.index[-1]]
    return pd.concat([spot, spot.iloc[-1] * y / b]) if len(y) and np.isfinite(b) else spot


def isaretle(s, r):
    """(kısa değişim %, A, B, K, K ölçüsü %, eşiğin kaç katı) günlük seriler."""
    x = 100 * (s / s.shift(r["n"]) - 1)
    tip, g, e = r["k"]
    m = 100 * (s / s.shift(g) - 1) if tip == "deg" else 100 * (s / s.rolling(g, min_periods=60).max() - 1)
    return x, x * r["y"] >= r["a"], x * r["y"] >= r["b"], m * r["y"] >= e, m, np.maximum(x * r["y"] / r["b"], m * r["y"] / e)


def reel(xu, tufe):
    """BIST100'ü enflasyondan arındırır; son açıklanan aydan sonrası için son üç ayın ortalaması kullanılır. tufe: {ay: endeks}"""
    t = pd.Series({pd.Period(a, "M").to_timestamp("M").normalize(): float(v) for a, v in tufe.items() if v}).sort_index()
    hiz = (t.iloc[-1] / t.iloc[-4]) ** (1 / 3)
    while t.index[-1] < xu.index[-1]:
        t.loc[t.index[-1] + pd.offsets.MonthEnd(1)] = t.iloc[-1] * hiz
    g = np.exp(np.log(t).reindex(t.index.union(xu.index)).interpolate("time")).reindex(xu.index)
    return (xu / g)[xu.index >= t.index[0]].dropna()


def savas(g):
    """(7 gün ÷ 1 yıl, A, B, K, 30 gün ÷ önceki 5 yıl, eşiğin kaç katı, 7 gün ort., 1 yıl ort.)"""
    r7, r365 = g.rolling(7).mean(), g.shift(7).rolling(365, min_periods=300).mean()
    m30, y5 = g.rolling(30).mean(), g.shift(30).rolling(1826, min_periods=1400).mean()
    x, m = r7 / r365, m30 / y5
    return x, x >= SAVAS["a"], x >= SAVAS["b"], m >= SAVAS["k"], m, np.maximum(x / SAVAS["b"], m / SAVAS["k"]), r7, r365


def gpr_oku(b):
    d = pd.read_excel(io.BytesIO(b))
    ad = {str(c).lower(): c for c in d.columns}
    t = pd.to_datetime(d[ad["date"]]) if "date" in ad else pd.to_datetime(d[ad["day"]].astype(str))
    s = pd.Series(pd.to_numeric(d[ad["gprd"]], errors="coerce").values, index=t).dropna().sort_index()
    if len(s) < 3000:
        raise ValueError("GPR kısa")
    return s


def gunluk(s, gun):
    return s.reindex(gun, method="ffill").fillna(False).astype(bool)


def surec(A, B, K, kat, gun, sessiz=SESSIZ):
    """Alarm dönemleri: [{bas, bit (sürüyorsa None), b (son yeniden ikaz), bos (sessiz geçen gün)}].

    Süren krizde yeniden ikaz iki durumda: bir ay aradan sonra Alarm eşiği yine aşıldı ya da hareket son ikazdakinin iki katına çıktı."""
    a, b, k, v = A.values, B.values, K.values, np.nan_to_num(kat.reindex(gun, method="ffill").values)
    hep, acik, bos, son_b, ref, out = a | b | k, False, 0, -999, 1.0, []
    for i in range(len(gun)):
        ara = b[i] and i - son_b > sessiz
        if b[i]:
            son_b = i
        if not acik and (b[i] or k[i]):
            acik, bos, ref = True, 0, max(1.0, v[i])
            out.append({"bas": gun[i], "bit": None, "b": None, "bos": 0})
        elif acik and ((ara and (gun[i] - out[-1]["bas"]).days > sessiz) or v[i] >= 2 * ref):
            out[-1]["b"], ref = gun[i], max(1.0, v[i])
        if acik:
            bos = 0 if hep[i] else bos + 1
            out[-1]["bos"] = bos
            if bos >= sessiz:
                acik = False
                out[-1]["bit"] = gun[i]
    return out


def kumeler(h, ara):
    """Yanan günlerden ayrı ikazların ilk günleri (sıra numarası); aradaki boşluk «ara» günü aşmıyorsa tek ikaz sayılır."""
    o, son = [], None
    for i in np.flatnonzero(h):
        if son is None or i - son > ara:
            o.append(int(i))
        son = i
    return o


def ikazlar(AA, BB, KK, gun, bas):
    """Birleşik ikaz karnesi: [[gün, [türler], seviye, sonuç]]; sonuç 1 üç ayda fiyatlarda krize döndü (kur, borsa, dünya, teknoloji, petrol), 0 boşa çıktı, None 95 gün dolmadı."""
    H, k, o = pd.DataFrame(AA).any(axis=1).values, pd.DataFrame({t: v for t, v in KK.items() if t != "savas"}).any(axis=1).values, []
    for i in kumeler(H, 45):
        if gun[i] < pd.Timestamp(bas):
            continue
        s = slice(i, i + 46)
        o.append([_g(gun[i]), [t for t in OLCULEN if t in AA and AA[t].values[s].any()], 3 if any(BB[t].values[s].any() for t in BB) else 2,
                  1 if k[i:i + 96].any() else 0 if i + 95 < len(gun) else None])
    return o


def ayni_ay_kod(AA):
    """Son 30 günde kaç ayrı türde Dikkat oldu."""
    return sum(AA[a].astype(int).rolling(30, min_periods=1).max() for a in AA).values


# ---------------------------------------------------------------- geçmiş dönemler ve ihtimal
def aylik_kos(S, kiyas, xsur=None):
    """Kriz koşulu ay ay, yalnız biten aylar; EK 48'in tanımları. {tür: bool seri}"""
    z = lambda s: pd.Series(s, index=kiyas["ay"], dtype=float)
    K, o = kiyas["s"], {}
    tu, us, bi = z(K["tufe"]), z(K["usd"]), z(K["bist"])
    ay = lambda s: s.set_axis(s.index.strftime("%Y-%m"))
    o["kur"] = (100 * (us / us.shift(3) - 1) >= 15)[us.shift(3).notna() & us.notna()]
    r = (bi / tu).dropna()
    o["borsa"] = (100 * (r / r.shift(3) - 1) <= -20)[r.shift(3).notna()]
    e12 = (100 * (tu / tu.shift(12) - 1)).dropna()
    o["enf"] = (e12 - e12.shift(6) >= 10)[e12.shift(6).notna()]
    k = (z(K["ist"]) / tu).dropna()
    o["konut"] = (100 * (k / k.shift(12) - 1) <= -10)[k.shift(12).notna()]
    for ad, e in (("dunya", 20), ("yz", 25)):
        if S.get(ad) is not None:
            t = 100 * (S[ad] / S[ad].rolling(252, min_periods=60).max() - 1)
            o[ad] = ay(t.resample("ME").min()).dropna() <= -e
    if S.get("petrol") is not None:
        p = ay(S["petrol"].resample("ME").mean()).dropna()
        o["petrol"] = (100 * (p / p.shift(3) - 1) >= 30)[p.shift(3).notna()]
    if S.get("gpr") is not None:
        g = ay(S["gpr"].resample("ME").mean()).dropna()
        b = g.shift(1).rolling(60).mean()
        o["savas"] = (g >= SAVAS["k"] * b)[b.notna()]
    return o


def isle(T, kos, simdi):
    """Biten ayları sırayla işler: koşul 3 aydan uzun aradan sonra yeniden sağlanırsa yeni dönem yazılır."""
    for ay, v in kos.items():
        if ay <= T["is"] or ay >= simdi:
            continue
        if v:
            if ay_fark(T["son"], ay) > 3:
                T["E"].append(ay)
            T["son"] = ay
        T["is"] = ay


def ihtimal(T, simdi):
    """(1 yıl %, 1 ay %) içinde başlama ihtimali; yeni kriz eklendikçe ya da yıllar krizsiz geçtikçe kendiliğinden kayar."""
    if not T.get("n0"):
        return T["y"], T["a"]
    k = (len(T["E"]) / ay_fark(T["bas"], simdi)) / (T["n0"] / ay_fark(T["bas"], T["s0"]))
    f = lambda p: 100 * (1 - (1 - p / 100) ** k)
    y, a = f(T["y"]), f(T["a"])
    return int(5 * round(y / 5)) if y >= 7.5 else _r(y, 0), _r(a, 0) if a >= .95 else _r(a, 1)


def kosu_basi(k):
    """Son ayda sağlanan koşulun kesintisiz başladığı ay."""
    i = len(k) - 1
    while i > 0 and k.iloc[i - 1]:
        i -= 1
    return k.index[i]


# ---------------------------------------------------------------- bugün
def onem(p):
    """Taramada bulunan riskin önemi, 10 üzerinden. p = [etki, yakınlık, kanıt], her biri 1-3. Etki küçükse yakın ve kanıtlı olması onu büyütmez."""
    return int(10 * p[0] * (p[1] + p[2]) / 18 + .5)


def yeni_riskler(haber, bugun):
    """kriz_haber.json → Y: on iki türün dışında, taramanın kendi bulduğu riskler. {id: tür kaydı}, önem sırasıyla."""
    L = []
    for h in (haber or {}).get("Y") or []:
        gun = lambda a: (bugun - pd.Timestamp(h[a])).days
        if h["id"] in TURLER or (gun("bit") > 30 if h.get("bit") else not h.get("ol") and (gun("son") > TAZE or onem(h["p"]) < EN_AZ)):
            continue
        q = {"ek": 1, "hb": 1, "puan": onem(h["p"]), **{a: h[a] for a in ("ad", "kisa", "p", "kr", "et", "ilk", "son", "u")},
             "L": {"g": h["g"], "b": h["b"], "k": h["x"]}, "h": {a: h[a] for a in ("k", "m", "e")}}
        if h.get("bit"):
            q.update(s=0, bit=h["bit"], bas=h.get("ol") or h["ilk"])
        elif h.get("ol"):                                                         # Türkiye'de gerçekleşti: Alarm
            q.update(s=3, bas=h["ol"], **({"b": h["b2"]} if h.get("b2") else {}))
        else:
            q["s"] = 2 if h["p"][0] == 3 and h["p"][1] == 3 and h["p"][2] >= 2 else 1
        L.append((-q["s"], -q["puan"], h["id"], q))
    return {i: q for _, _, i, q in sorted(L, key=lambda x: x[:3])}


def yeni_mi(q, bugun):
    return q["s"] == 3 and any(q.get(a) and (bugun - pd.Timestamp(q[a])).days < YENI for a in ("bas", "b"))


def genel(T, kod):
    return 4 if kod else max(3 if q.get("yeni") else min(q["s"], 2) if q["s"] < 3 else 0 for q in T.values())


def risk_yaz(K, haber, bugun):
    """data.json → kriz içindeki taranan riskleri yeniler; öbür türlere dokunmaz. Haber görevi de bunu kullanır, liste motorun akşamını beklemez."""
    Y = yeni_riskler(haber, bugun)
    for q in Y.values():
        if yeni_mi(q, bugun):
            q["yeni"] = 1
    K["T"] = {**{i: q for i, q in K["T"].items() if not q.get("ek")}, **Y}
    K["g"], K["tara"] = genel(K["T"], K.get("kod")), {"t": (haber or {}).get("t"), "el": (haber or {}).get("el") or []}
    return K


def uret(bugun, seri, xu, kiyas, duzen, haber, gecmis, eski=None):
    """seri: {ad: işlev() → günlük seri} (usd, dunya, yz, petrol, vade, gpr, egri, baa, nfci). Dönen: (kriz, kriz_gecmis, kaynak durumu)."""
    bugun = pd.Timestamp(bugun).normalize()
    simdi = f"{bugun:%Y-%m}"
    gun = pd.date_range(bugun - pd.Timedelta(days=1100), bugun, freq="D")
    G, hata, S = json.loads(json.dumps(gecmis)), [], {}
    eT = (eski or {}).get("T") or {}
    ref = None
    if "usd_resmi" in seri:
        try:
            ref = seri["usd_resmi"]()
        except Exception as e:
            print("Kriz: resmî kur alınamadı:", type(e).__name__, e)
    for ad, f in seri.items():
        if ad == "usd_resmi":
            continue
        try:
            s = f()
            s = temiz(s, ref if ad == "usd" else None) if ad in ("usd", "dunya", "yz", "vade") else s.dropna().sort_index()
            if len(s) < 260 or (bugun - s.index[-1]).days > (30 if ad in ("gpr", "nfci") else 12):
                raise ValueError(f"{len(s)} gün, son {s.index[-1]:%d.%m}" if len(s) else "boş")
            S[ad] = s
        except Exception as e:
            hata.append(f"{ad}: {type(e).__name__} {e}"[:60])
    if S.get("petrol") is not None or S.get("vade") is not None:
        S["petrol"] = uzat(S.get("petrol"), S.get("vade"))
    xu = temiz(xu)
    fiyat = {"kur": S.get("usd"), "borsa": reel(xu, dict(zip(kiyas["ay"], kiyas["s"]["tufe"]))), "dunya": S.get("dunya"), "yz": S.get("yz"), "petrol": S.get("petrol")}
    T, AA, BB, KK, KT = {}, {}, {}, {}, {}
    for ad, s in fiyat.items():
        if s is None:
            continue
        x, a, b, k, m, KT[ad] = isaretle(s, KURAL[ad])
        AA[ad], BB[ad], KK[ad] = gunluk(a, gun), gunluk(b, gun), gunluk(k, gun)
        w = m[m.index > bugun - pd.Timedelta(days=150)]
        en = w.idxmax() if KURAL[ad]["y"] > 0 else w.idxmin()
        T[ad] = {"x": _r(x.iloc[-1]), "m": _r(m.iloc[-1]), "en": [_r(w[en]), _g(en)], "p": _r((xu if ad == "borsa" else s).iloc[-1], 2), "t": _g(s.index[-1])}
    if S.get("gpr") is not None:
        x, a, b, k, m, KT["savas"], r7, r365 = savas(S["gpr"])
        AA["savas"], BB["savas"], KK["savas"] = gunluk(a, gun), gunluk(b, gun), gunluk(k, gun)
        T["savas"] = {"x": _r(x.iloc[-1], 2), "m": _r(m.iloc[-1], 2), "p": _r(r7.iloc[-1], 0), "o": _r(r365.iloc[-1], 0), "t": _g(S["gpr"].index[-1])}
    for ad in OLCULEN:
        if ad not in AA:                                                          # kaynak alınamadı: son bilinen durum korunur, «geçti» denmez
            e = eT.get(ad) or {"s": 0}
            T[ad] = {**{k: v for k, v in e.items() if k not in ("h", "hb", "is", "yuk", "yeni")}, "esk": 1}
            if e.get("hb"):                                                       # seviyesi haberden gelmişti: haber dosyası yeniden söyler
                T[ad] = {k: v for k, v in T[ad].items() if k not in ("bas", "b", "bos")} | {"s": 0}
            continue
        E, q, g = surec(AA[ad], BB[ad], KK[ad], KT[ad], gun), T[ad], np.flatnonzero(AA[ad].values)
        e, once = E[-1] if E else None, len(gun) - 1 - g[-1] if len(g) else 9999
        q["s"] = 3 if e and e["bit"] is None else 2 if once < 30 else 1 if once < 90 else 0
        if once < 90:
            q["ia"] = _g(gun[g[-1]])                                              # eşiğin en son aşıldığı gün
        if e and (e["bit"] is None or (bugun - e["bit"]).days <= 30):
            q["bas"] = _g(e["bas"])
            if e["b"] is not None:
                q["b"] = _g(e["b"])
            if e["bit"] is not None:
                q["bit"] = _g(e["bit"])
            else:
                q["bos"] = e["bos"]
    # aylık ölçülenler
    kos = aylik_kos(S, kiyas)
    z = lambda s: pd.Series(s, index=kiyas["ay"], dtype=float)
    tu, us = z(kiyas["s"]["tufe"]), z(kiyas["s"]["usd"]).dropna()
    e12 = (100 * (tu / tu.shift(12) - 1)).dropna()
    k3 = T["kur"]["m"] if T.get("kur", {}).get("m") is not None else _r(100 * (us.iloc[-1] / us.iloc[-4] - 1))
    k = kos["enf"]
    T["enf"] = {"x": _r(e12.iloc[-1]), "m": _r(e12.iloc[-1] - e12.iloc[-7]), "k3": k3, "s": 3 if k.iloc[-1] else 1 if k3 >= 8 else 0, "t": e12.index[-1]}
    if k.iloc[-1]:
        T["enf"]["bas"] = kosu_basi(k) + "-01"
    r = {h: (lambda v: (100 * (v / v.shift(12) - 1)).dropna())((z(kiyas["s"][h]) / tu).dropna()) for h in ("ist", "tr")}
    r = {h: v for h, v in r.items() if len(v)}
    if r:
        en = min(r, key=lambda h: r[h].iloc[-1])
        kk = r[en] <= -10
        T["konut"] = {"x": _r(r["ist"].iloc[-1]) if "ist" in r else None, "m": _r(r["tr"].iloc[-1]) if "tr" in r else None, "s": 3 if kk.iloc[-1] else 1 if r[en].iloc[-1] <= -5 else 0, "t": r[en].index[-1]}
        if kk.iloc[-1]:
            T["konut"]["bas"] = kosu_basi(kk) + "-01"
    # bir günlük sert düşüş siyasi şokun habercisi olabilir; nedenini ancak haber söyler
    d1 = 100 * (xu / xu.shift(1) - 1)
    d1 = d1[(d1 <= -5) & (d1.index > bugun - pd.Timedelta(days=30))]
    T["siyasi"] = {"s": 1, "g1": [_r(d1.iloc[-1]), _g(d1.index[-1])]} if len(d1) else {"s": 0}
    # haberden gelenler
    for h in (haber or {}).get("L", []):
        if h.get("id") not in TURLER or (h.get("bit") and (bugun - pd.Timestamp(h["bit"])).days > 30):
            continue
        q = T.setdefault(h["id"], {"s": 0})
        q["h"] = {k: h.get(k) for k in ("k", "m", "e", "u")}
        if h.get("bit"):
            if q["s"] < 3:
                q.update(bas=h["bas"], bit=h["bit"])
        elif h["sev"] >= q["s"]:
            if h["sev"] == 3:
                acik = q["bas"] if q["s"] == 3 and q.get("bas", "") > h["bas"] else ""      # haberdeki kriz sürerken ölçüm yeniden alarma geçtiyse bu yeni bir ikazdır
                b = max(q.get("b", ""), h.get("b") or "", acik)
                q["bas"] = h["bas"]
                if b:
                    q["b"] = b
            q.update(s=h["sev"], hb=1)
            for a in ("bit", "bos"):
                q.pop(a, None)
        if h["sev"] == 3 and h["id"] in ("fon", "siyasi"):                        # yeni olay, sıklık hesabına da girer
            t = G["T"][h["id"]]
            if ay_fark(t["E"][-1], h["bas"][:7]) > 3:
                t["E"].append(h["bas"][:7])
    for ad in TURLER:
        T.setdefault(ad, {"s": 0})
        if ad in kos and "E" in G["T"][ad]:
            isle(G["T"][ad], kos[ad], simdi)
    # sınavı geçen işaretler
    isr = {}
    if S.get("yz") is not None:
        a = S["yz"].resample("ME").last()
        a = a[a.index < bugun.replace(day=1)]
        f = (100 * (a / a.shift(36) - 1)).tail(6)
        T["yz"]["y3"] = _r(100 * (S["yz"].iloc[-1] / S["yz"].asof(S["yz"].index[-1] - pd.DateOffset(years=3)) - 1), 0)
        if (f >= 100).any():
            isr["yz"] = f[f >= 100].index[-1].strftime("%Y-%m")
    elif eT.get("yz", {}).get("is"):
        isr["yz"] = eT["yz"]["is"]
    if (T["savas"].get("m") or 0) >= 1.5:
        isr["petrol"] = T["savas"]["m"]
    say = [x for x, v in (("egri", "egri" in S and S["egri"][S["egri"].index > bugun - pd.Timedelta(days=365)].min() < 0),
                          ("baa", "baa" in S and (lambda o: len(o) > 4 and o.iloc[-1] - o.iloc[-4] >= .5)(S["baa"].resample("ME").mean())),
                          ("nfci", "nfci" in S and S["nfci"].tail(4).mean() > 0)) if v]
    T["dunya"]["say"] = [len(say), sum(a in S for a in ("egri", "baa", "nfci"))]
    if len(say) >= 2:
        isr["dunya"] = len(say)
    if (duzen or {}).get("uyari"):
        isr["kur"] = duzen["uyari"]
    for ad in TURLER:
        q = T[ad]
        n, a = ihtimal(G["T"][ad], simdi)
        i = ISARET.get(ad) if ad in isr else None
        q["i"] = [max(i[0], n) if i else n, max(i[1], a) if i else a, n]          # 1 yıl, 1 ay, normali (1 yıl)
        if i:
            q["is"] = isr[ad]
            q["s"] = max(q["s"], 1)
            if q["i"][0] >= 40 and q["i"][0] >= 2 * n:                            # ihtimali çok yüksek: Bugün ekranında kalır
                q["yuk"], q["s"] = 1, max(q["s"], 2)
    if (duzen or {}).get("hal") == "er":
        T["kur"]["s"], T["kur"]["er"] = max(T["kur"]["s"], 1), 1
    # kırmızı kod, genel seviye, ikaz karnesi
    kod = None
    if len(AA) >= KOD_TUR:
        n = ayni_ay_kod(AA)
        if n[-1] >= KOD_TUR:
            i = len(n) - 1
            while i > 0 and (n[max(0, i - 14):i] >= KOD_TUR).any():
                i -= 1
            kod = {"bas": _g(gun[i]), "tur": [a for a in OLCULEN if a in AA and AA[a].values[-30:].any()]}
            if (pd.Timestamp(kod["bas"]) - pd.Timestamp(G["kod"][-1][0])).days > 60:
                G["kod"].append([kod["bas"], kod["tur"], None])
    r = fiyat["borsa"]
    for x in G["kod"]:                                                            # kırmızı koddan 3 ay sonra borsa (alım gücü)
        i = r.index.searchsorted(pd.Timestamp(x[0]))
        if x[2] is None and i > 0 and i + 63 < len(r):
            x[2] = _r(100 * (r.iloc[i + 63] / r.iloc[i] - 1), 0)
    for q in T.values():
        if yeni_mi(q, bugun):
            q["yeni"] = 1
    if len(AA) == len(OLCULEN):                                                   # eksik kaynakla karne değiştirilmez
        sinir = _g(bugun - pd.Timedelta(days=400))
        L = [x for x in G["ikaz"] if x[0] < sinir]
        for x in ikazlar(AA, BB, KK, gun, sinir):
            if not L or (pd.Timestamp(x[0]) - pd.Timestamp(L[-1][0])).days > 45:
                L.append(x)
        G["ikaz"] = L
    out = {"t": _g(bugun), "g": genel(T, kod), "kod": kod, "hbt": (haber or {}).get("t"), "sinir": (haber or {}).get("sinir"), "T": T}
    try:
        risk_yaz(out, haber, bugun)
    except Exception as e:                                                        # tarama kaydı bozuksa on iki tür yine çalışır
        hata.append(f"taranan riskler: {type(e).__name__} {e}")
    json.dumps([out, G], allow_nan=False)
    return out, G, {"ok": not hata, "msg": "; ".join(hata)[:150] or None, "date": _g(bugun)}
