"""Nabız kartlarının «Önümüzdeki dönem» bölümü: borsa, altın ve konut (data.json → nabiz.on).

Yalnız bilgi kartıdır; alım satım kararını, listeyi ya da boştaki para kuralını etkilemez.
Yöntemler 23 Aralık 2026'da geçmiş verilerle sınandı (araştırma notu EK 28); yalnız sınamayı geçenler burada:
- aralık: günlük getiri oynaklığı (EWMA, 0,97) × geçmişteki standart hareketlerin %10–%90'ı. 10 aralığın yaklaşık 8'i tuttu.
- borsa şartı: BIST100'ün 200 günlük ortalamasını geçme (güçlüyken altına inme) ihtimali, benzetimle; yanında benzer uzaklıktaki geçmiş sıklık.
- altına geçiş: gram altının 12 aylık net getirisinin PPF'yi kural payı kadar geçme ihtimali, benzetimle (örnek az).
- konut: kredi faizi, satış ve kira serileri; yorum uygulamada yapılır.
"""
import io
import urllib.request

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


def ortalama_gecme(P, hs=(21, 63, 126)):
    """200 günlük ortalamanın altındaysa üstüne çıkma, üstündeyse altına inme ihtimali (en az bir kapanış)."""
    V, S = P.values, P.rolling(200).mean().values
    alt, H = bool(V[-1] < S[-1]), max(hs)
    F, g = yollar(P, H), V[-199:]
    kum, gec = np.cumsum(F, 1), np.zeros((4000, H), bool)
    son = np.concatenate([[0.], np.cumsum(g[::-1])])                          # son k günün toplamı
    for h in range(H):
        ort = (son[199 - h] + kum[:, h]) / 200 if h < 199 else kum[:, h - 199:h + 1].sum() / 200
        gec[:, h] = F[:, h] > ort if alt else F[:, h] < ort
    out = {"alt": alt, "sma": _r(S[-1], 0), "sim": [_r(gec[:, :h].any(1).mean() * 100, 0) for h in hs]}
    if alt:                                                                   # endeks yerinde sayarsa ortalama kaç iş günü sonra altına iner?
        for h in range(1, 200):
            if (son[199 - h] + h * V[-1]) / 199 < V[-1]:
                out["duz"] = h
                break
    if alt:                                                                   # benzer uzaklıktaki geçmiş günler (2003'ten beri)
        uz = S / V - 1
        dilim = np.digitize(uz, [.05, .1, .2])
        ilk = int(np.argmax(P.index >= "2003-01-01"))
        sik, ayri = [], None
        for h in hs:
            i = np.array([t for t in range(max(ilk, 199), len(V) - h) if V[t] < S[t] and dilim[t] == dilim[-1]])
            if len(i) < 60:
                return out
            sik.append(_r(np.mean([(V[t + 1:t + h + 1] > S[t + 1:t + h + 1]).any() for t in i]) * 100, 0))
            ayri = 1 + int((np.diff(i) > 21).sum())
        out.update({"sik": sik, "ayri": ayri})
    return out


def altina_gecis(gram, ppf_ay, gun, gid, stp, pay, aylar=(3, 6, 12)):
    """PPF'deyken: önümüzdeki 3/6/12 ay sonunun birinde altına geçme ihtimali (12 aylık net getiri kuralı)."""
    k = max(ppf_ay)
    son = sorted(ppf_ay)
    hiz = ppf_ay[k] / ppf_ay[son[-2]]
    F = yollar(gram, 21 * max(aylar) + 25)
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
def borsa(xu, ppf_ay):
    a21, a63 = aralik(xu, 21), aralik(xu, 63)
    r, _, _ = hazirla(xu)
    vol = pd.Series(r, xu.index).rolling(60).std().dropna() * np.sqrt(252) * 100
    vy = vol[vol.index >= "2000-08-01"]
    ay = pd.concat([vy.groupby(vy.index.to_period("M")).last().iloc[:-1], pd.Series([vy.iloc[-1]])])
    f = pd.Series({k: ((ppf_ay[k] / ppf_ay[o]) ** 12 - 1) * 100 for o, k in zip(sorted(ppf_ay), sorted(ppf_ay)[1:])}).rolling(2).mean().dropna()
    return {"p": _r(xu.iloc[-1], 0), "ar": [[_r(x, 0) for x in a21], [_r(x, 0) for x in a63]], "ih": ortalama_gecme(xu),
            "oyn": {"v": _r(vol.iloc[-1], 0), "yz": _r(yuzdelik(ay), 0), "seri": [_r(x, 0) for x in haftalik(vol)]},
            "faiz": {"v": _r(f.iloc[-1]), "once": _r(f.iloc[-7]), "ay": f.index[-1], "seri": [_r(x) for x in f.tail(25)]}}


def altin(gram, ons, dxy, reel, cpi, ppf_ay, gun, gid, stp, pay, ppfde):
    out = {"p": _r(gram.iloc[-1], 0), "ar": [_r(x, 0) for x in aralik(gram[gram.index >= "2005-01-03"], 21)]}
    if ppfde:
        out["ih"] = altina_gecis(gram, ppf_ay, gun, gid, stp, pay)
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


def uret(gun, tek_seri, xu_son, gram_son, kiyas, kn, ayar, ppfde, duzelt, eski=None):
    """(nabiz.on, kaynak durumu). Bir bölüm hesaplanamazsa eski kaydı korunur."""
    eski, out, hata = eski or {}, {"at": gun.date().isoformat()}, []

    def al(ad, f, zorunlu=True):
        try:
            x = f()
            if x is None or not len(x):
                raise ValueError("boş")
            return x[x.index <= gun]
        except Exception as e:
            hata.append(f"{ad}: {type(e).__name__}")
            return None
    ppf_ay = {a: v for a, v in zip(kiyas.get("ay") or [], (kiyas.get("s") or {}).get("ppf") or []) if v is not None}
    try:
        xu = duzelt(tek_seri("XU100.IS", period="max", zorunlu=False))
        y = xu_son.dropna()
        xu = pd.concat([xu[xu.index < y.index[0]], y]) if len(y) > 250 else xu
        xu = xu[(xu.index >= "1998-01-01") & (xu.index <= gun)]
        out["borsa"] = borsa(xu, ppf_ay)
    except Exception as e:
        hata.append(f"borsa: {type(e).__name__} {e}"[:60])
        out["borsa"] = eski.get("borsa")
    try:
        ons, usd = al("ons", lambda: tek_seri("GC=F", period="max", zorunlu=False)), al("usd", lambda: tek_seri("TRY=X", period="max", zorunlu=False))
        g = ons.index.union(usd.index)
        gram = (ons.reindex(g).ffill() * usd.reindex(g).ffill() / GRAM).dropna()
        y = gram_son.dropna()                                                 # son yıllarda motorun kendi serisi (ekrandaki fiyatla aynı)
        gram = pd.concat([gram[gram.index < y.index[0]], y]) if len(y) > 250 else gram
        gram = gram[gram.index <= gun]
        out["altin"] = altin(gram, ons, al("dolar endeksi", lambda: tek_seri("DX-Y.NYB", period="max", zorunlu=False)), al("ABD reel faizi", lambda: abd_reel(gun)), al("ABD TÜFE", lambda: fred("CPIAUCSL")),
                             ppf_ay, gun, ayar["goldFeePct"] / 100, ayar["goldStopajPct"] / 100, ayar["idleMarginPts"] / 100, ppfde)
        for k in ("us", "dxy", "ons"):
            if k not in out["altin"] and (eski.get("altin") or {}).get(k):
                out["altin"][k] = eski["altin"][k]
    except Exception as e:
        hata.append(f"altın: {type(e).__name__} {e}"[:60])
        out["altin"] = eski.get("altin")
    try:
        out["konut"] = konut(kn or {}) or eski.get("konut")
    except Exception as e:
        hata.append(f"konut: {type(e).__name__} {e}"[:60])
        out["konut"] = eski.get("konut")
    return out, {"ok": not hata, "msg": "; ".join(hata)[:160] or None}
