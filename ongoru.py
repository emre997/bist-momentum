"""Nabız kartlarının «Önümüzdeki dönem» bölümü: borsa, altın ve konut (data.json → nabiz.on).

Yalnız bilgi kartıdır; alım satım kararını, listeyi ya da boştaki para kuralını etkilemez.
Yöntemler 23 Aralık 2026'da geçmiş verilerle sınandı (araştırma notu EK 28); yalnız sınamayı geçenler burada:
- aralık: günlük getiri oynaklığı (EWMA, 0,97) × geçmişteki standart hareketlerin %10–%90'ı. 10 aralığın yaklaşık 8'i tuttu.
- borsa şartı: BIST100'ün 200 günlük ortalamasını geçme (güçlüyken altına inme) ihtimali, benzetimle; yanında benzer uzaklıktaki geçmiş sıklık.
- altına geçiş: gram altının 12 aylık net getirisinin PPF'yi kural payı kadar geçme ihtimali, benzetimle (örnek az).
- konut: kredi faizi, satış ve kira serileri; yorum uygulamada yapılır.
- dolar: aralık sınamayı geçemedi (EK 29), bu yüzden yalnız göstergeler ve sıçrama geçmişi.
Ayrıca: geçen haftanın aynı hesabı («ne değişti»), «şöyle olursa» tabloları ve öngörü karnesi (karne.json).
"""
import io
import urllib.request

import math
import numpy as np
import pandas as pd

GRAM, LAM = 31.1035, 0.97
FRED = "https://fred.stlouisfed.org/graph/fredgraph.csv?id="


def _r(x, n=1):
    return None if x is None or not np.isfinite(x) else (int(round(float(x))) if n == 0 else round(float(x), n))


HAZINE = ("https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/{y}/all"
          "?type=daily_treasury_real_yield_curve&field_tdr_date_value={y}&_format=csv")


def _csv(url):
    with urllib.request.urlopen(url, timeout=30) as r:                        # FRED tarayıcı kimliğini reddeder; Python'un kendi kimliği kullanılır
        return pd.read_csv(io.StringIO(r.read().decode()))


def fred(kod):
    d = _csv(FRED + kod)
    d.columns = ["t", "v"]
    return pd.to_numeric(d.set_index(pd.to_datetime(d["t"]))["v"], errors="coerce").dropna()


def abd_reel(gun):
    """ABD 10 yıllık reel tahvil faizi, günlük. Önce FRED; olmazsa ABD Hazinesi'nin son iki yıllık dosyası (aynı seri)."""
    try:
        return fred("DFII10")
    except Exception:
        d = pd.concat([_csv(HAZINE.format(y=y)) for y in (gun.year - 1, gun.year)])
        return pd.to_numeric(d.set_index(pd.to_datetime(d["Date"], format="%m/%d/%Y"))["10 YR"], errors="coerce").dropna().sort_index()


# ---------------------------------------------------------------- oynaklık, aralık, benzetim
def hazirla(P):
    """(günlük log getiri, EWMA oynaklık, bir önceki günün oynaklığına bölünmüş getiri)"""
    r = np.log(P).diff()
    r[r.abs() > .25] = np.nan
    r = r.fillna(0)
    s = np.sqrt((r ** 2).ewm(alpha=1 - LAM, min_periods=60).mean())
    return r.values, s.values, (r / s.shift(1)).values


def aralik(P, h):
    L = np.log(P)
    _, s, _ = hazirla(P)
    z = ((L.shift(-h) - L).values / (s * np.sqrt(h)))[60:len(P) - h]
    q = np.nanquantile(z, [.1, .9]) * s[-1] * np.sqrt(h)
    return [float(P.iloc[-1] * np.exp(x)) for x in q]


def yollar(P, H, n=4000, tohum=28):
    rng = np.random.default_rng(tohum)
    r, s, z = hazirla(P)
    zz = z[61:]
    zz = zz[np.isfinite(zz)]
    Z = rng.choice(zz, (n, H)) - zz.mean()
    mu, v, o = r[1:].mean(), np.full(n, s[-1] ** 2), np.empty((n, H))
    for h in range(H):
        g = np.sqrt(v) * Z[:, h]
        o[:, h] = mu + g
        v = LAM * v + (1 - LAM) * g * g
    return float(P.iloc[-1]) * np.exp(o.cumsum(1))


def _gecme(F, V, alt, N):
    """F: olası yollar; V: bilinen son 199 kapanış. Her gün için 200 günlük ortalamayı geçmiş mi?"""
    H = F.shape[1]
    kum, gec = np.cumsum(F, 1), np.zeros((N, H), bool)
    son = np.concatenate([[0.], np.cumsum(V[::-1])])                          # son k günün toplamı
    for h in range(H):
        ort = (son[199 - h] + kum[:, h]) / 200 if h < 199 else kum[:, h - 199:h + 1].sum() / 200
        gec[:, h] = F[:, h] > ort if alt else F[:, h] < ort
    return gec


def _sikliklar(V, S, ilk, hs):
    """u uzaklığındayken (ortalama fiyatın yüzde kaç üstünde) geçmişte h gün içinde ortalamanın üstüne çıkma sıklığı.
    Yakın uzaklıktaki günler ağır basar (çan eğrisi, 3 puan); keskin dilim sınırı yoktur."""
    n, uz = len(V), S / V - 1
    ust = np.concatenate([[0], np.cumsum(V > S)])                             # NaN karşılaştırması False verir
    i0 = np.array([t for t in range(max(ilk, 199), n) if V[t] < S[t]], int)

    def bul(u):
        sik, ayri = [], 0
        for h in hs:
            i = i0[i0 < n - h]
            w = np.exp(-.5 * ((uz[i] - u) / .03) ** 2)
            if w.sum() < 20:
                return None, 0
            sik.append(_r(float((w * (ust[i + h + 1] - ust[i + 1] > 0)).sum() / w.sum()) * 100, 0))
            y = i[w > .5]
            ayri = 1 + int((np.diff(y) > 21).sum()) if len(y) else 0
        return sik, ayri
    return bul


def ortalama_gecme(P, hs=(21, 63, 126), senaryo=False):
    """200 günlük ortalamanın altındaysa üstüne çıkma, üstündeyse altına inme ihtimali (en az bir kapanış)."""
    V, S = P.values, P.rolling(200).mean().values
    alt, H, N = bool(V[-1] < S[-1]), max(hs), 4000
    F, g = yollar(P, H, N), V[-199:]
    gec = _gecme(F, g, alt, N)
    out = {"alt": alt, "sma": _r(S[-1], 0), "sim": [_r(gec[:, :h].any(1).mean() * 100, 0) for h in hs]}
    ilk = int(np.argmax(P.index >= "2003-01-01"))
    if alt:                                                                   # endeks yerinde sayarsa ortalama kaç iş günü sonra altına iner?
        son = np.concatenate([[0.], np.cumsum(g[::-1])])
        for h in range(1, 200):
            if (son[199 - h] + h * V[-1]) / 199 < V[-1]:
                out["duz"] = h
                break
    if alt:
        T = _sikliklar(V, S, ilk, hs)
    if alt:                                                                   # benzer uzaklıktaki geçmiş günler (2003'ten beri)
        sik, ayri = T(S[-1] / V[-1] - 1)
        if sik:
            out.update({"sik": sik, "ayri": ayri})
    if senaryo:                                                               # «BIST100 şu seviyede olsaydı»: aynı yollar, başka başlangıç
        X, tab = [], []
        for y in range(-20, 41, 5):
            x = V[-1] * (1 + y / 100)
            g2 = np.append(g[:-1], x)
            sma = S[-1] + (x - V[-1]) / 200
            X.append(_r(x, 0))
            if x >= sma:
                tab.append(None)
                continue
            q = _gecme(F * (x / V[-1]), g2, True, N)
            tab.append([_r(q[:, :h].any(1).mean() * 100, 0) for h in hs])
        out["sen"] = {"x": X, "t": tab}
    return out


def altina_gecis(gram, ppf_ay, gun, gid, stp, pay, aylar=(3, 6, 12), kat=1.0, F=None):
    """PPF'deyken: önümüzdeki 3/6/12 ay sonunun birinde altına geçme ihtimali (12 aylık net getiri kuralı).
    kat: gram altın bugün bu katta olsaydı («şöyle olursa»); F: hazır yollar."""
    k = max(ppf_ay)
    son = sorted(ppf_ay)
    hiz = ppf_ay[k] / ppf_ay[son[-2]]
    F = (yollar(gram, 21 * max(aylar) + 25) if F is None else F) * kat
    gec = np.zeros((F.shape[0], max(aylar)), bool)
    for j in range(1, max(aylar) + 1):
        m = pd.Period(k, "M") + j
        gn = int(np.busday_count(gun.date(), m.end_time.date() + pd.Timedelta(days=1).to_pytimedelta())) - 1
        once = m - 12
        if gn < 1:
            continue
        x = F[:, min(gn, F.shape[1]) - 1]
        tb = float(gram.asof(once.end_time.normalize())) if once.end_time.normalize() <= gun else float(gram.iloc[-1])
        p0 = ppf_ay.get(str(once))
        p12 = (ppf_ay[k] * hiz ** j / p0 if p0 else hiz ** 12) - 1
        b = x / tb - 1 - gid
        gec[:, j - 1] = np.where(b > 0, b * (1 - stp), b) > p12 + pay
    return [_r(gec[:, :a].any(1).mean() * 100, 0) for a in aylar]


def yuzdelik(s):
    s = s.dropna()
    return float((s <= s.iloc[-1]).mean() * 100)


def haftalik(s, n=53):
    return s.resample("W").last().ffill().tail(n)


def ay_once(s, ay):
    return float(s.asof(s.index[-1] - pd.DateOffset(months=ay)))


# ---------------------------------------------------------------- üç bölüm
def borsa(xu, ppf_ay, senaryo=True):
    a21, a63 = aralik(xu, 21), aralik(xu, 63)
    r, _, _ = hazirla(xu)
    vol = pd.Series(r, xu.index).rolling(60).std().dropna() * np.sqrt(252) * 100
    vy = vol[vol.index >= "2000-08-01"]
    ay = pd.concat([vy.groupby(vy.index.to_period("M")).last().iloc[:-1], pd.Series([vy.iloc[-1]])])
    f = pd.Series({k: ((ppf_ay[k] / ppf_ay[o]) ** 12 - 1) * 100 for o, k in zip(sorted(ppf_ay), sorted(ppf_ay)[1:])}).rolling(2).mean().dropna()
    return {"p": _r(xu.iloc[-1], 0), "ar": [[_r(x, 0) for x in a21], [_r(x, 0) for x in a63]], "ih": ortalama_gecme(xu, senaryo=senaryo),
            "oyn": {"v": _r(vol.iloc[-1], 0), "yz": _r(yuzdelik(ay), 0), "seri": [_r(x, 0) for x in haftalik(vol)]},
            "faiz": {"v": _r(f.iloc[-1]), "once": _r(f.iloc[-7]), "ay": f.index[-1], "seri": [_r(x) for x in f.tail(25)]}}


def altin(gram, ons, dxy, reel, cpi, ppf_ay, gun, gid, stp, pay, ppfde, senaryo=True):
    out = {"p": _r(gram.iloc[-1], 0), "ar": [_r(x, 0) for x in aralik(gram[gram.index >= "2005-01-03"], 21)]}
    if ppfde:
        F = yollar(gram, 21 * 12 + 25)
        out["ih"] = altina_gecis(gram, ppf_ay, gun, gid, stp, pay, F=F)
        if senaryo:
            K = [1 + y / 100 for y in range(-20, 81, 10)]
            out["sen"] = {"x": [_r(gram.iloc[-1] * k, 0) for k in K], "t": [altina_gecis(gram, ppf_ay, gun, gid, stp, pay, kat=k, F=F) for k in K]}
    if reel is not None:
        out["us"] = {"v": _r(reel.iloc[-1], 2), "once": _r(ay_once(reel, 6), 2), "seri": [_r(x, 2) for x in haftalik(reel)]}
    if dxy is not None:
        out["dxy"] = {"v": _r(dxy.iloc[-1]), "once": _r(ay_once(dxy, 6)), "seri": [_r(x) for x in haftalik(dxy)]}
    if cpi is not None:
        c = cpi.copy()
        c.index = c.index.to_period("M")
        o = ons.groupby(ons.index.to_period("M")).last()
        s = (o / c.reindex(o.index).shift(1).ffill()).dropna()
        out["ons"] = {"p": _r(ons.iloc[-1], 0), "yz": _r(yuzdelik(s), 0), "dus": _r((s.iloc[-1] / s.max() - 1) * 100, 0),
                      "bas": str(s.index[0]), "seri": [_r(x / s.iloc[-1] * 100, 0) for x in s.iloc[::-3][::-1]]}
    return out


def dolar(usd, cpi, tufe, ppf_ay):
    """Dolar/TL: son 6 ve 12 ayda PPF ile yarış, enflasyondan arındırılmış seviye, geçmiş sıçramalar (1 ayda %10+)."""
    v = float(usd.iloc[-1])
    out = {"p": _r(v, 2), "y12": _r((v / ay_once(usd, 12) - 1) * 100), "y6": _r((v / ay_once(usd, 6) - 1) * 100), "seri": [_r(x, 2) for x in haftalik(usd)]}
    a = sorted(ppf_ay)
    out["ppf6"] = _r((ppf_ay[a[-1]] / ppf_ay[a[-7]] - 1) * 100)
    if cpi is not None and tufe:
        c = cpi.copy()
        c.index = c.index.to_period("M").astype(str)
        t = pd.Series(tufe)
        u = usd.groupby(usd.index.to_period("M").astype(str)).last().reindex(t.index)
        s = (u / t * c.reindex(t.index).ffill()).dropna()
        out["reel"] = {"yz": _r(yuzdelik(s), 0), "dus": _r((s.iloc[-1] / s.max() - 1) * 100, 0), "zirve": s.idxmax(), "bas": s.index[0], "seri": [_r(x / s.iloc[-1] * 100, 0) for x in s.iloc[::-2][::-1]]}
    r = (usd.shift(-21) / usd - 1).values
    g = []
    for j in np.where(r > .10)[0]:
        if g and j - g[-1][1] <= 42:
            g[-1][1] = j
        else:
            g.append([j, j])
    out["sic"] = [[usd.index[i].strftime("%Y-%m"), _r(np.nanmax(r[i:k + 1]) * 100, 0)] for i, k in g]
    bas = usd.index.year
    out["sicYil"] = int(bas[-1] - bas[0])
    return out


def konut(kn):
    S = kn.get("s") or {}
    if not S.get("kredi"):
        return None
    ay = [str(x) for x in pd.period_range(kn["bas"], periods=len(S["kredi"]), freq="M")]
    Q = pd.DataFrame(S, index=ay).astype(float)
    son = Q["satis_tr"].last_valid_index()
    kr = Q["kredi"].dropna()
    out = {"son": son, "kredi": {"bas": kr.index[0], "seri": [_r(x) for x in kr[kr.index <= son]], "hafta": kn.get("hafta")}}
    for y in ("ist", "tr"):
        a, i = Q[f"satis_{y}"].rolling(3).sum(), Q[f"ipotek_{y}"].rolling(3).sum()
        k = Q[f"kira_{y}"]
        m = Q[f"m2_{y}"].dropna()
        g = lambda s, n, d=0: [_r(x, d) for x in s[:son].tail(n)]
        out[y] = {"satis": g((a / a.shift(12) - 1) * 100, 60), "pay": g(i / a * 100, 60, 1), "son3": _r(a[son] / 3, 0), "kira": g((k / k.shift(12) - 1) * 100, 48, 1),
                  "m2": [m.index[-1], _r(m.iloc[-1], 0)] if len(m) else None}
    return out


def _veri(gun, tek_seri, xu_son, gram_son, duzelt, hata):
    def al(ad, f):
        try:
            x = f()
            if x is None or not len(x):
                raise ValueError("boş")
            return x[x.index <= gun]
        except Exception as e:
            hata.append(f"{ad}: {type(e).__name__}")
            return None

    def ekle(x, y):                                                           # son yıllarda motorun kendi serisi (ekrandaki fiyatla aynı)
        y = y.dropna()
        x = pd.concat([x[x.index < y.index[0]], y]) if len(y) > 250 else x
        return x[x.index <= gun]
    S = {"dxy": al("dolar endeksi", lambda: tek_seri("DX-Y.NYB", period="max", zorunlu=False)), "ons": al("ons", lambda: tek_seri("GC=F", period="max", zorunlu=False)),
         "usd": al("dolar/TL", lambda: tek_seri("TRY=X", period="max", zorunlu=False)), "reel": al("ABD reel faizi", lambda: abd_reel(gun)), "cpi": al("ABD TÜFE", lambda: fred("CPIAUCSL"))}
    x = al("BIST100", lambda: duzelt(tek_seri("XU100.IS", period="max", zorunlu=False)))
    if x is not None:
        x = ekle(x, xu_son)
        S["xu"] = x[x.index >= "1998-01-01"]
    if S["ons"] is not None and S["usd"] is not None:
        g = S["ons"].index.union(S["usd"].index)
        gram = (S["ons"].reindex(g).ffill() * S["usd"].reindex(g).ffill() / GRAM).dropna()
        S["gram"] = ekle(gram, gram_son)
    if S["usd"] is not None:
        u = S["usd"][S["usd"].index >= "2005-01-03"]
        S["usd"] = u[(u / u.shift(1) - 1).abs().fillna(0) < .35]
    return S


def kes(S, t):
    return {k: (None if v is None else v[v.index <= t]) for k, v in S.items()}


def hesapla(S, ppf_ay, tufe, gun, ayar, ppfde, senaryo, hata):
    """Bir günün bütün hesabı; yalnız o güne kadarki veriyle."""
    pa = {a: v for a, v in ppf_ay.items() if a < f"{gun:%Y-%m}"}
    gid, stp, pay = ayar["goldFeePct"] / 100, ayar["goldStopajPct"] / 100, ayar["idleMarginPts"] / 100
    out = {}
    for ad, f in (("borsa", lambda: borsa(S["xu"], pa, senaryo)), ("altin", lambda: altin(S["gram"], S["ons"], S["dxy"], S["reel"], S["cpi"], pa, gun, gid, stp, pay, ppfde, senaryo)),
                  ("dolar", lambda: dolar(S["usd"], S["cpi"], {a: v for a, v in tufe.items() if a in pa}, pa))):
        try:
            out[ad] = f()
        except Exception as e:
            hata.append(f"{ad}: {type(e).__name__} {e}"[:60])
            out[ad] = None
    return out


def _seri_yok(x):
    return {k: _seri_yok(v) for k, v in x.items() if k not in ("seri", "sen", "sic")} if isinstance(x, dict) else x


# ---------------------------------------------------------------- öngörü karnesi
def hafta_ad(t):
    y, w, _ = t.isocalendar()
    return f"{y}-{w:02d}"


def _ort(ih, i):
    return round((ih["sim"][i] + ih["sik"][i]) / 2) if ih.get("sik") else ih["sim"][i]


def kayit(o, t):
    """Bir haftanın tahminleri: aralıklar ve borsa ihtimali (söylenen = iki hesabın ortası)."""
    b, a = o["borsa"], o["altin"]
    n = 3 if b["ih"]["alt"] else 2                                            # borsa güçlüyken 6 aylık hesap sınamayı geçmedi
    return {"t": t.date().isoformat(), "b1": b["ar"][0], "b3": b["ar"][1], "a1": a["ar"], "alt": b["ih"]["alt"], "ih": [_ort(b["ih"], i) for i in range(n)]}


def karne_islet(K, S, simdi, gun, kiyas, kn, reel_fn, geri, hesap):
    """karne.json: haftalık (aralık, borsa) ve aylık (altın, konut, dolar) tahmin kayıtları. geri: ilk kurulumda geriye dönük hafta sayısı."""
    K = K or {}
    H = K.get("hafta") or {}
    hb = hafta_ad(gun)
    if not H and geri:                                                        # her hafta yalnız o güne kadarki veriyle; canlı kayıttan ayrı tutulur
        g = S["xu"].index
        son = pd.Series(g, index=[hafta_ad(t) for t in g]).groupby(level=0).last().sort_values()
        for w, t in son.items():
            if w != hb and t > gun - pd.Timedelta(weeks=geri + 1):
                H[w] = {**kayit(hesap(t), t), "g": 1}
    if simdi.get("borsa") and simdi.get("altin"):
        H[hb] = kayit(simdi, gun)                                             # hafta içinde yenilenir, hafta bitince değişmez
    A = K.get("ay") or {}
    m = max(a for a, v in zip(kiyas["ay"], kiyas["s"]["tufe"]) if v is not None)
    if m not in A and simdi.get("altin"):
        A[m] = {"t": gun.date().isoformat(), **aylik_durum(m, kiyas, kn, reel_fn), "aIh": simdi["altin"].get("ih")}
    return {"bas": K.get("bas") or gun.date().isoformat(), "hafta": H, "ay": A}


# sonraki 3/6/12 ayda PPF'yi (konutta 6/12 ayda enflasyonu) geçme oranları; nabiz.js'teki tablolarla aynı (EK 47: gerçek fon getirileriyle yeniden sayıldı).
# Faiz düzenine göre ayrı: arti = PPF'nin 12 aylık net getirisi enflasyonun üstünde, eksi = altında. Değer: (oranlar, ayrı dönem); "n": o düzenin normali.
ORAN = {
    "altin": {"arti": {1: ([58, 63, 75], 10), -1: ([49, 44, 42], 6), "n": [55, 55, 61]}, "eksi": {1: ([64, 80, 85], 8), -1: ([50, 57, 53], 4), "n": [61, 76, 79]}},
    "ist": {"arti": {"iyi": ([78, 65], 8), "geri": ([37, 23], 3), "n": [60, 50]}, "eksi": {"iyi": ([88, 89], 8), "orta": ([25, 40], 7), "kotu": ([15, 23], 5), "n": [60, 65]}},
    "tr": {"arti": {"iyi": ([69, 50], 8), "geri": ([19, 30], 4), "n": [50, 44]}, "eksi": {"iyi": ([84, 87], 9), "orta": ([41, 50], 9), "kotu": ([22, 30], 5), "n": [62, 67]}},
}
ORAN_D = {1: [52, 60, 67], -1: [35, 39, 44]}                                 # dolar: faiz enflasyonun altında (1), üstünde (-1); 2001'den ve 2010'dan beri sayımların ortası


def rejim(kiyas, i):
    """PPF'nin 12 aylık net getirisi enflasyonu geçmiş mi? (kiyas ayının sırası)"""
    s = kiyas["s"]
    return "arti" if s["ppf"][i] / s["ppf"][i - 12] > s["tufe"][i] / s["tufe"][i - 12] else "eksi"


def durum(ad, kiyas, kn, i):
    """(faiz düzeni, varlığın o ayki durumu). Faiz enflasyonun üstündeyken «kredi faizi yükselmiş, fiyat geride» ayı hiç yaşanmadı: fiyatın geride olduğu aylar birlikte sayılır."""
    s, r = kiyas["s"], rejim(kiyas, i)
    if ad == "altin":
        return r, 1 if s["altin"][i] / s["altin"][i - 12] > s["ppf"][i] / s["ppf"][i - 12] else -1
    h = konut_hal(kiyas, kn, ad, kiyas["ay"][i])
    return r, h if r == "eksi" or h == "iyi" else "geri"


def mevsim_payi(T, i):
    """O ayın enflasyonunun, yılın o ayına özgü fazlası (log). Ocak zamları enflasyonu her yıl sıçratır; son 7 yılın ortancası, yalnız geçmişle. nabiz.js nbMevsim ile aynı."""
    m = lambda q: math.log(T[q] / T[q - 1])
    g = [m(j) - sum(m(q) for q in range(j - 6, j + 6)) / 12 for j in (i - 12 * y for y in range(1, 8)) if j - 7 >= 0 and j + 6 <= i]
    return float(np.median(g)) if len(g) >= 2 else 0.0


def konut_hal(kiyas, kn, y, m):
    i, j = kiyas["ay"].index(m), None
    P, T, kr = kiyas["s"][y], kiyas["s"]["tufe"], (kn.get("s") or {}).get("kredi") or []
    j = (int(m[:4]) - int(kn["bas"][:4])) * 12 + int(m[5:]) - int(kn["bas"][5:])
    if math.log(P[i] / P[i - 3]) > math.log(T[i] / T[i - 3]) - sum(mevsim_payi(T, q) for q in (i - 2, i - 1, i)):  # ocak etkisi ayıklanmış enflasyon (EK 44 D)
        return "iyi"
    return "kotu" if kr[j] - kr[j - 6] >= 1 else "orta"


def aylik_durum(m, kiyas, kn, reel_fn):
    i = kiyas["ay"].index(m)
    r, h = durum("altin", kiyas, kn, i)
    out = {"altin": ORAN["altin"][r][h][0]}
    rf = reel_fn(m)
    if rf is not None:
        out["dolar"] = ORAN_D[1 if rf < 0 else -1]
    for y in ("ist", "tr"):
        try:
            r, h = durum(y, kiyas, kn, i)
            out[y] = ORAN[y][r][h][0]
        except Exception:
            pass
    return out


def karne_ozet(K, S, kiyas):
    """Uygulamanın gösterdiği özet: geriye dönük (g) ve canlı (c) ayrı. [tutan, sonucu belli] ve ihtimalde [söylenen ort., gerçekleşen %, sayı]."""
    xu, gram = S["xu"], S["gram"]
    sma = xu.rolling(200).mean()
    ix = {"b": xu, "a": gram[gram.index.isin(xu.index)]}
    H = [K["hafta"][w] for w in sorted(K["hafta"])]
    out = {"bas": K["bas"], "say": {"c": sum(1 for h in H if not h.get("g")), "g": sum(1 for h in H if h.get("g"))}}

    def sonuc(P, t, h):
        i = P.index.searchsorted(pd.Timestamp(t), side="right") - 1
        return (float(P.iloc[i + h]) if i + h < len(P) else None), i

    for ad, P, h in (("b1", ix["b"], 21), ("b3", ix["b"], 63), ("a1", ix["a"], 21)):
        say = {"g": [0, 0], "c": [0, 0]}
        dizi = []
        for k in H:
            v, _ = sonuc(P, k["t"], h)
            lo, hi = k[ad]
            ok = None if v is None else int(lo <= v <= hi)
            if ok is not None:
                q = say["g" if k.get("g") else "c"]
                q[0] += ok
                q[1] += 1
            dizi.append([k["t"], lo, hi, _r(v, 0), ok])
        d = dizi[-56:]
        out[ad] = {**say, "t": [x[0] for x in (d[0], d[-1])], "lo": [x[1] for x in d], "hi": [x[2] for x in d], "v": [x[3] for x in d], "ok": [x[4] for x in d]}
    ih = {}
    for yon in (True, False):
        for j, h in enumerate((21, 63, 126)):
            R = {"g": [], "c": []}
            for k in H:
                if k["alt"] != yon or j >= len(k["ih"]):
                    continue
                i = xu.index.searchsorted(pd.Timestamp(k["t"]), side="right") - 1
                if i + h >= len(xu):                                          # süre dolmadan sayılmaz (yalnız gerçekleşenleri saymak oranı şişirir)
                    continue
                a, b = xu.values[i + 1:i + h + 1], sma.values[i + 1:i + h + 1]
                R["g" if k.get("g") else "c"].append((k["ih"][j], bool((a > b).any() if yon else (a < b).any())))
            ih[("alt" if yon else "ust") + str(h)] = {z: [_r(np.mean([x[0] for x in v]), 0), _r(np.mean([x[1] for x in v]) * 100, 0), len(v)] for z, v in R.items() if v}
    out["ih"] = ih
    ay, s = kiyas["ay"], kiyas["s"]                                           # aylık kayıtlar: altın ve dolar PPF'yi, konut enflasyonu geçti mi
    A = {}
    for ad, seri, olcu, hs in (("altin", "altin", "ppf", (3, 6, 12)), ("dolar", "usd", "ppf", (3, 6, 12)), ("ist", "ist", "tufe", (6, 12)), ("tr", "tr", "tufe", (6, 12))):
        R = []
        for m, k in sorted((K.get("ay") or {}).items()):
            if ad not in k or m not in ay:
                continue
            i = ay.index(m)
            for j, h in enumerate(hs):
                ok = None
                if i + h < len(ay) and s[seri][i + h] is not None and s[olcu][i + h] is not None:
                    ok = int(s[seri][i + h] / s[seri][i] > s[olcu][i + h] / s[olcu][i])
                R.append([m, h, k[ad][j], ok])
        A[ad] = R[-24:]
    out["ay"] = A
    return out


# ---------------------------------------------------------------- güven işareti (EK 31): sınav + en az 8 ayrı dönem + son iki yıl
# [ölçütü geçti mi, ayrı dönem sayısı]; ayrı dönem: üst üste binen aylar tek sayılır
# Altın ve konutta sınav bugünkü faiz düzeni içinde yapılır: oran o düzenin normalinden en az 10 puan ayrılıyor mu? (r: 1)
GV_SABIT = {"b1": [1, 250], "b3": [1, 80], "a1": [1, 200], "dolar": [0, 9]}


def _gv(q1, n, yakin):
    q = [int(bool(q1)), int(n >= 8), int(bool(yakin and yakin[-1]))]
    return {"q": q, "n": n, "y": yakin, "lv": max(1, sum(q))}


def _yakin_ay(kiyas, seri, olcu, h, durum_fn, simdi, soylenen):
    """Son 24 sonucu belli ayın bugünkü gibi olanlarında: [dendi, oldu, ay, tuttu mu]"""
    ay, s = kiyas["ay"], kiyas["s"]
    son = max(i for i, v in enumerate(s[olcu]) if v is not None and s[seri][i] is not None)
    R = []
    for i in range(max(12, son - h - 23), son - h + 1):
        try:
            if durum_fn(ay[i], i) == simdi:
                R.append(s[seri][i + h] / s[seri][i] > s[olcu][i + h] / s[olcu][i])
        except Exception:
            pass
    if len(R) < 6:
        return [soylenen, None, len(R), 0]
    o = round(sum(R) / len(R) * 100)
    return [soylenen, o, len(R), int(abs(o - soylenen) <= 15)]


def guven(out, kr, kiyas, kn, reel_fn):
    """Her öngörü için üç evet/hayır ve seviye (3 güvenilir, 2 orta, 1 zayıf). «Bu hesap geçmişte tuttu mu» demektir, yön söylemez."""
    G, ay, s = {}, kiyas["ay"], kiyas["s"]
    son = max(i for i, v in enumerate(s["tufe"]) if v is not None)
    for ad in ("b1", "b3", "a1"):                                             # aralık: son iki yılda en az %70 tuttu mu? 12 canlı sonuçtan sonra yalnız canlıya bakar
        k = (kr or {}).get(ad)
        if k:
            c, g = k["c"], k["g"]
            t = c if c[1] >= 12 else [c[0] + g[0], c[1] + g[1]]
            G[ad] = _gv(*GV_SABIT[ad], [t[0], t[1], int(t[1] > 0 and t[0] / t[1] >= .7)])
    ih = (out.get("borsa") or {}).get("ih") or {}
    yon = "alt" if ih.get("alt") else "ust"
    for j, h in enumerate((21, 63, 126) if yon == "alt" else (21, 63)):       # alım açılır mı / ortalamanın altına iner mi
        k = ((kr or {}).get("ih") or {}).get(f"{yon}{h}") or {}
        t = k.get("c") if (k.get("c") or [0, 0, 0])[2] >= 12 else k.get("g")
        G[f"i{h}"] = _gv(h != 126, ih.get("ayri") or 13, [*t, int(abs(t[0] - t[1]) <= 15)] if t else None)
    def do_d(m, i):
        r = reel_fn(m)
        return None if r is None else 1 if r < 0 else -1
    try:
        d = do_d(ay[son], son)
        for j, h in enumerate((3, 6, 12)):
            G[f"dolar{h}"] = _gv(*GV_SABIT["dolar"], _yakin_ay(kiyas, "usd", "ppf", h, do_d, d, ORAN_D[d][j]))
    except Exception:
        pass
    for ad, olcu, hs in (("altin", "ppf", (3, 6, 12)), ("ist", "tufe", (6, 12)), ("tr", "tufe", (6, 12))):
        try:
            f = lambda m, i, ad=ad: durum(ad, kiyas, kn, i)
            r, h0 = f(ay[son], son)
            p, n = ORAN[ad][r][h0]
            for j, h in enumerate(hs):
                G[f"{ad}{h}"] = {**_gv(abs(p[j] - ORAN[ad][r]["n"][j]) >= 10, n, _yakin_ay(kiyas, ad, olcu, h, f, (r, h0), p[j])), "r": 1}
        except Exception:
            pass
    for h in (3, 6, 12):                                                      # boştaki para altına geçer mi: ayarı sınanamadı, PPF'de geçen dönem az
        G[f"gec{h}"] = _gv(0, 4, None)
    return G


def uret(gun, tek_seri, xu_son, gram_son, kiyas, kn, ayar, ppfde, duzelt, eski=None, karne=None, durum_fn=None, reel_fn=None):
    """(nabiz.on, kaynak durumu, karne.json içeriği). Bir bölüm hesaplanamazsa eski kaydı korunur."""
    eski, hata = eski or {}, []
    s, ay = kiyas.get("s") or {}, kiyas.get("ay") or []
    ppf_ay = {a: v for a, v in zip(ay, s.get("ppf") or []) if v is not None}
    tufe = {a: v for a, v in zip(ay, s.get("tufe") or []) if v is not None}
    S = _veri(gun, tek_seri, xu_son, gram_son, duzelt, hata)
    out = {"at": gun.date().isoformat(), **hesapla(S, ppf_ay, tufe, gun, ayar, ppfde, True, hata)}
    for k in ("borsa", "altin", "dolar"):
        out[k] = out[k] or eski.get(k)
    for k in ("us", "dxy", "ons"):
        if out["altin"] and k not in out["altin"] and (eski.get("altin") or {}).get(k):
            out["altin"][k] = eski["altin"][k]
    if out["dolar"] and "reel" not in out["dolar"] and (eski.get("dolar") or {}).get("reel"):
        out["dolar"]["reel"] = eski["dolar"]["reel"]
    try:                                                                      # geçen haftanın son iş günü, aynı hesapla
        g = S["xu"].index
        t = g[[hafta_ad(x) != hafta_ad(gun) for x in g[-15:]].count(True) - 15 - 1 + len(g)] if len(g) > 300 else None
        o = _seri_yok(hesapla(kes(S, t), ppf_ay, tufe, t, ayar, ppfde, False, []))
        out["gecen"] = {"t": t.date().isoformat(), **o, **({"gt": durum_fn(t)} if durum_fn else {})}
    except Exception as e:
        hata.append(f"geçen hafta: {type(e).__name__} {e}"[:60])
        out["gecen"] = eski.get("gecen")
    try:
        karne = karne_islet(karne, S, out, gun, kiyas, kn or {}, reel_fn or (lambda m: None), 104,
                            lambda t: hesapla(kes(S, t), ppf_ay, tufe, t, ayar, False, False, []))
        out["karne"] = karne_ozet(karne, S, kiyas)
    except Exception as e:
        hata.append(f"karne: {type(e).__name__} {e}"[:60])
        out["karne"] = eski.get("karne")
    try:
        out["guven"] = guven(out, out.get("karne"), kiyas, kn or {}, reel_fn or (lambda m: None))
    except Exception as e:
        hata.append(f"güven: {type(e).__name__} {e}"[:60])
        out["guven"] = eski.get("guven")
    try:
        out["konut"] = konut(kn or {}) or eski.get("konut")
    except Exception as e:
        hata.append(f"konut: {type(e).__name__} {e}"[:60])
        out["konut"] = eski.get("konut")
    return out, {"ok": not hata, "msg": "; ".join(hata)[:160] or None}, karne
