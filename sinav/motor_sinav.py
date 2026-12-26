"""Kural sınavının motoru: geçmiş fiyatlar, kuralın ölçüleri ve gerçekçi emirle benzetim.

Canlı motordan (motor.py) ayrı yazılmıştır; canlı listeyi ve kararları değiştirmez. İki işe yarar:
  sinav.py    fikirleri 2010'dan beri mevcut kuralla yan yana sınar (3 ayda bir)
  kontrol.py  canlı listeyi ayrı bir hesapla karşılaştırır (15 günde bir)

Emirler gerçekçidir: karar kapanışta, işlem ertesi gün. Alım kapanıştan yapılır; hisse tavanda kapandıysa alınamaz. Satış önceki
kapanışın %0,5 üstünden limitlidir, dolmazsa kapanıştan satılır; hisse tabanda kapandıysa satılamaz, emir ertesi güne kalır.
Bilinen eksik: Yahoo'da yalnız bugün işlem gören hisseler var, borsadan çıkanlar yok. Bu, bütün kuralları aynı yönde iyi gösterir;
o yüzden yalnız mevcut kuralla farka bakılır."""
import json
import os
import time

import numpy as np
import pandas as pd

BURASI = os.path.dirname(os.path.abspath(__file__))
DEPO = os.path.dirname(BURASI)
BAS = "2007-01-01"
YIL0 = 2010
SICRAMA = 0.28                                                   # bundan büyük günlük hareket: düzeltilmemiş bölünme ya da veri hatası
STOPAJ, FON_GIDER, PPF_GIDER, YER_DEGIS = 0.175, 0.0035, 0.005, 0.001
# 1 aya kadar vadeli TL mevduat faizi, yıl ortalaması (%); 2010 öncesi gecelik faiz + 2 puan
FAIZ = {2005: 16.8, 2006: 17.6, 2007: 19.2, 2008: 18.0, 2009: 11.2, 2010: 7.5, 2011: 7.1, 2012: 8.2, 2013: 6.2, 2014: 8.6, 2015: 9.1, 2016: 9.4,
        2017: 10.2, 2018: 15.9, 2019: 17.6, 2020: 9.4, 2021: 16.6, 2022: 15.5, 2023: 25.7, 2024: 52.5, 2025: 50.7, 2026: 45.0}
# TÜİK aylık TÜFE (%), Ocak 2005 - Ocak 2010; sonrası kiyas.json'dan gelir
TUFE_ESKI = [0.55, 0.02, 0.26, 0.71, 0.92, 0.1, -0.57, 0.85, 1.02, 1.79, 1.4, 0.42, 0.75, 0.22, 0.27, 1.34, 1.88, 0.34, 0.85, -0.44, 1.29, 1.27, 1.29, 0.23, 1, 0.43, 0.92, 1.21, 0.5, -0.24, -0.73, 0.02, 1.03, 1.81, 1.95, 0.22, 0.8, 1.29, 0.96, 1.68, 1.49, -0.36, 0.58, -0.24, 0.45, 2.6, 0.83, -0.41, 0.29, -0.34, 1.1, 0.02, 0.64, 0.11, 0.25, -0.3, 0.39, 2.41, 1.27, 0.53, 1.85]


def oku(ad):
    with open(os.path.join(DEPO, ad), encoding="utf-8") as f:
        return json.load(f)


# ---------------------------------------------------------------- ham fiyat
def indir(kodlar, bas=BAS, son=None):
    """Yahoo'dan günlük fiyat: {'O','H','L','C','V'} tabloları (sütun: hisse kodu)."""
    import yfinance as yf
    parca, T = 40, {k: {} for k in "OHLCV"}
    for i in range(0, len(kodlar), parca):
        sem = [k + ".IS" for k in kodlar[i:i + parca]]
        for dene in range(3):
            try:
                d = yf.download(sem, start=bas, end=son, auto_adjust=True, progress=False, group_by="ticker", threads=True)
                break
            except Exception as e:                                # ağ hatası: bekle, yeniden dene
                print("indirme hatası:", str(e)[:120])
                time.sleep(8 * (dene + 1))
        else:
            continue
        for s in sem:
            try:
                x = d[s].dropna(how="all")
            except KeyError:
                continue
            if len(x):
                x.index = pd.DatetimeIndex(x.index).tz_localize(None)
                for k, ad in zip("OHLCV", ("Open", "High", "Low", "Close", "Volume")):
                    T[k][s[:-3]] = x[ad].astype(float)
        time.sleep(0.5)
    return {k: pd.DataFrame(v).sort_index() for k, v in T.items()}


def tek(sembol, bas, son=None):
    import yfinance as yf
    for dene in range(3):
        try:
            d = yf.download(sembol, start=bas, end=son, auto_adjust=True, progress=False)["Close"]
            s = (d.iloc[:, 0] if isinstance(d, pd.DataFrame) else d).dropna().astype(float)
            s.index = pd.DatetimeIndex(s.index).tz_localize(None)
            if len(s):
                return s
        except Exception as e:
            print(sembol, "hatası:", str(e)[:120])
        time.sleep(6 * (dene + 1))
    raise RuntimeError(f"{sembol} indirilemedi")


def ham_indir(bas=BAS, son=None, kodlar=None):
    kodlar = kodlar or sorted({s.replace(".IS", "") for s in oku("semboller.json")})
    H = indir(kodlar, bas, son)
    H["xu"], H["usd"], H["ons"] = tek("XU100.IS", bas, son), tek("TRY=X", "2005-01-03" if bas == BAS else bas, son), tek("GC=F", "2004-01-02" if bas == BAS else bas, son)
    return H


# ---------------------------------------------------------------- ölçüler
def temizle(H, en_az=260):
    """Bölünme sıçramalarını geriye doğru düzeltir; işlem tutarını ham fiyatla hesaplar."""
    O, Hi, L, C, T, ham = {}, {}, {}, {}, {}, {}
    for k in H["C"].columns:
        d = pd.DataFrame({a: H[a][k] for a in "OHLCV"}).dropna(how="all")
        d = d[d.C > 0]
        if len(d) < en_az:
            continue
        ham[k], T[k] = d.C, d.C * d.V
        x, c = d[["O", "H", "L", "C"]].values.copy(), d.C.values
        r = np.r_[np.nan, c[1:] / c[:-1]]
        for i in np.flatnonzero(np.abs(r - 1) > SICRAMA):
            x[:i] *= r[i]
        O[k], Hi[k], L[k], C[k] = (pd.Series(x[:, q], d.index) for q in range(4))
    return {"O": pd.DataFrame(O), "H": pd.DataFrame(Hi), "L": pd.DataFrame(L), "C": pd.DataFrame(C), "T": pd.DataFrame(T), "ham": pd.DataFrame(ham)}


def pay_adedi(cal, kodlar):
    """sinav/pay.json: {kod: [[YYYYAAGG, adet (milyon)], …]}, yalnız değiştiği günler; sonrası motorun hisse_adet.json kaydından."""
    with open(os.path.join(BURASI, "pay.json"), encoding="utf-8") as f:
        P = json.load(f)
    for k, x in oku("hisse_adet.json").items():
        g, v = int((x.get("t") or x["f"]).replace("-", "")), x["n"] / 1e6
        if not P.get(k) or (g > P[k][-1][0] and abs(v / P[k][-1][1] - 1) > 0.02):
            P.setdefault(k, []).append([g, v])
    out = {}
    for k in kodlar:
        if P.get(k):
            s = pd.Series({pd.Timestamp(str(g)): v * 1e6 for g, v in P[k]})
            out[k] = s.reindex(s.index.union(cal)).ffill().reindex(cal)
    return pd.DataFrame(out, cal).reindex(columns=kodlar)


def tufe_aylik():
    """Aylık TÜFE endeksi (dönem → düzey). 2010'dan beri kiyas.json (motor her ay yeniler), öncesi TUFE_ESKI."""
    K = oku("kiyas.json")
    s = pd.Series(K["s"]["tufe"], [pd.Period(a, "M") for a in K["ay"]]).astype(float).dropna()
    v, p = [s.iloc[0]], s.index[0]
    for x in reversed(TUFE_ESKI):                                  # Ocak 2010'dan geriye
        v.append(v[-1] / (1 + x / 100))
    once = pd.Series(v[1:], [p - i for i in range(1, len(v))])
    return pd.concat([once[::-1], s])


def faiz_serisi(cal, ppf_net=None):
    """Günlük brüt TL faizi (yıllık, ondalık). Tablodaki son yıldan sonrası motorun PPF kaydından (net getiri brüte çevrilir)."""
    g = pd.Series([FAIZ.get(d.year, np.nan) for d in cal], cal) / 100
    if g.isna().any() and ppf_net is not None:
        for y in sorted({d.year for d in g.index[g.isna()]}):
            x = ppf_net[ppf_net.index.year == y]
            if len(x) >= 5:
                yil = float(np.prod(1 + x.values)) ** (365 / max(1, (x.index[-1] - x.index[0]).days + 1)) - 1
                g[(g.index.year == y)] = yil / (1 - STOPAJ) + PPF_GIDER
    return g.ffill()


def bosta(cal, ons, usd):
    """Boştaki paranın günlük net getirisi: 12 ayda öndeki fon (5 puan payla), enflasyon faizi geçerse altın. Uygulamadaki kuralın aynısı."""
    uz = pd.DatetimeIndex(usd.index).union(cal)
    uz = uz[(uz >= pd.Timestamp("2005-01-03")) & (uz.dayofweek < 5)]
    ust = lambda s, c: s.reindex(s.index.union(c)).ffill().reindex(c)
    net = None
    try:
        P = oku("data.json")["ppf"]["idx"]
        v = np.array(P["v"], float)
        net = pd.Series(v / np.r_[1.0, v[:-1]] - 1, pd.date_range(P["from"], periods=len(v)))
    except (KeyError, TypeError, OSError):
        pass

    def kur(c):
        gram = ust(ons, c) * ust(usd, c)
        f = faiz_serisi(c, net)
        ppf = (1 + (f - PPF_GIDER) * (1 - STOPAJ)) ** (1 / 252) - 1
        return gram, f, ppf, (gram.pct_change().fillna(0) - FON_GIDER / 252) * (1 - STOPAJ)
    gramU, fU, ppfU, _ = kur(uz)
    gram, _, ppf, altin = kur(cal)
    g12 = ((gramU / gramU.shift(252) - 1 - FON_GIDER) * (1 - STOPAJ)).values
    lp = np.log1p(ppfU).cumsum()
    p12 = (np.exp(lp - lp.shift(252)) - 1).values
    e = tufe_aylik()
    e12 = (e / e.shift(12) - 1) * 100
    ay = uz.to_period("M")
    son = np.r_[ay[1:] != ay[:-1], True]
    w, a, b = np.zeros(len(uz)), 0.0, 0.0
    for i in range(len(uz)):
        if son[i]:
            if np.isfinite(p12[i]) and np.isfinite(g12[i]):
                a = 1.0 if g12[i] - p12[i] > 0.05 else 0.0 if g12[i] - p12[i] < -0.05 else a
            q = e12.get(ay[i] - 1, np.nan)
            if np.isfinite(q):
                b = 1.0 if fU.values[i] * 100 < q else 0.0
        w[i] = max(a, b)
    w0 = pd.Series(w, uz).reindex(cal).ffill().fillna(0.0)           # ay sonu kapanışında verilen karar
    wc = w0.shift(2).fillna(0.0)                                      # iki iş günü sonra yer değişir
    rc = (1 - wc) * ppf + wc * altin - wc.diff().abs().fillna(0) * YER_DEGIS
    lp = np.log1p(ppf).cumsum()
    return {"rc": rc.values, "ppf": ppf.values, "altin": altin.values, "w": wc.values, "w0": w0.values, "pp121": (np.exp(lp.shift(21) - lp.shift(252)) - 1).values}


class Veri:
    """Bütün ölçüler [gün, hisse] dizileridir; o günün kapanışında bilinen veriyle hesaplanır."""


KAR_SURE = 42                                                     # kâr şartı: rapordan sonraki işlem akşamı sayısı (../bilanco.py ile aynı)


def kar_geriledi(cal, kod, sure=KAR_SURE):
    """[gün, hisse]: o akşam, son yayımlanan çeyrek kârı geçen yılın gerisinde mi ve rapor sure akşamdan yeni mi? Eski raporlar kar_gecmis.json'dan,
    sonrakiler motorun her akşam yenilediği bilanco.json'dan. Rapor yayımlandığı günü izleyen ilk işlem akşamı geçerli olur."""
    K, X, ix = oku("sinav/kar_gecmis.json"), np.zeros((len(cal), len(kod)), bool), {k: j for j, k in enumerate(kod)}
    R = {k: list(zip(*v)) for k, v in K["v"].items()}
    try:
        for k, L in oku("bilanco.json")["v"].items():
            R[k] = R.get(k, []) + [(t[:10], "-" if q is None or qg is None else str(int(q < qg))) for _, t, _, q, qg, *_ in L if t[:10] > K["t"]]
    except (OSError, KeyError):
        pass
    for k, L in R.items():
        if k not in ix:
            continue
        L = sorted(L, key=lambda x: x[0])                          # aynı gün iki rapor varsa dosyadaki sıra (yayın saati) korunur
        g = [int(cal.searchsorted(pd.Timestamp(t) + pd.Timedelta(days=1))) for t, _ in L]
        for a, (i, (_, d)) in enumerate(zip(g, L)):
            if d == "1":
                X[i:min(i + sure, g[a + 1] if a + 1 < len(g) else len(cal)), ix[k]] = True
    return X


def kur(H, bas=BAS, tam=True):
    """tam=False: yalnız liste ölçüleri (15 günlük kontrol için, kısa geçmişle)."""
    V, Z = Veri(), temizle(H, 260 if tam else 30)
    C = Z["C"]
    cal = C.index[C.index >= bas]
    kod = list(C.columns)
    al = lambda a: Z[a].reindex(index=cal, columns=kod)
    C, O, Hi, L, T = al("C"), al("O"), al("H"), al("L"), al("T")
    V.cal, V.kod, V.n, V.m = cal, kod, len(cal), len(kod)
    V.C, V.O, V.H, V.L = C, O, Hi, L
    V.TUTAR = T.fillna(0)
    V.xu = H["xu"].reindex(cal).ffill()
    V.R = C.ffill().pct_change().where(C.notna())
    V.MOM = (C.shift(21) / C.shift(252) - 1).where(C.notna().cumsum() >= 253)
    V.SMA200 = C.rolling(200, min_periods=200).mean()
    ema = lambda k: C.ewm(span=k, adjust=False).mean()
    V.EMA9, V.EMA21 = ema(9), ema(21)
    V.SINIRDA = (C.pct_change(fill_method=None).abs() >= 0.095).astype(float).rolling(60, min_periods=40).sum()      # 60 günde tavan/taban günü
    V.HACIM = T.fillna(0).rolling(60, min_periods=40).mean().where(C.notna())
    V.HS = V.HACIM.rank(axis=1, ascending=False)                                                      # işlem tutarı sırası
    pd_ = (Z["ham"].reindex(index=cal, columns=kod) * pay_adedi(cal, kod)).rolling(20, min_periods=10).median()
    V.PS = pd_.where(C.notna()).rank(axis=1, ascending=False)                                          # piyasa değeri sırası
    V.PSB = pd_.isna()                                                                                 # piyasa değeri bilinmiyor
    V.XU200 = V.xu.rolling(200).mean()
    V.b = bosta(cal, H["ons"], H["usd"])
    V.rc = V.b["rc"]
    d = lambda x: np.asarray(x.fillna(False) if hasattr(x, "fillna") else x, dtype=bool)
    V.EVREN = d(V.HS <= 200) & (d(V.PS <= 300) | V.PSB.values)
    V.GECERLI = d(V.MOM.notna() & V.R.notna())
    V.PPF_USTU = d(V.MOM.gt(pd.Series(V.b["pp121"], cal), axis=0))
    V.EL = V.EVREN & V.GECERLI & V.PPF_USTU & d(V.SINIRDA < 2) & d(V.EMA9 > V.EMA21) & d(C > V.SMA200)   # alınabilir
    V.EX = d(V.EMA9 < V.EMA21)                                                                           # satış işareti
    V.EL0, V.EX0, V.KAR = V.EL, V.EX, kar_geriledi(cal, kod)                                             # EL0, EX0: kâr şartından önceki kural (26 Aralık 2026'ya kadar)
    V.EL, V.EX = V.EL0 & ~V.KAR, V.EX0 | V.KAR                                                           # son bilançosunda kârı gerileyen alınmaz, elde varsa satılır
    V.MK = d(V.xu > V.XU200)                                                                             # borsa güçlü
    V.karar = _karar_takvimi(cal)                                                                        # karar(k): ay sonundan k iş günü önceki günler
    V.yil = cal.year.values
    V.s0 = int(np.searchsorted(cal.values, np.datetime64(f"{YIL0}-01-01")))
    if not tam:
        return V
    # ---- gerçekçi emir
    eski = np.asarray(cal < "2020-03-13")[:, None]                 # bu tarihe kadar günlük sınır ±%20, sonra ±%10
    sn, es = np.where(eski, 0.205, 0.105), np.where(eski, 0.19, 0.095)
    Cp = C.shift(1)
    acik = d((O > 0) & C.notna() & Cp.notna() & ((O - Cp).abs() > 1e-9))
    hi, op, r = (Hi / Cp - 1).values, (O / Cp - 1).values, V.R.values
    s = np.where(hi >= 0.005, 0.005, r)
    s = np.where(acik & (op >= 0.005), op, s)
    s = np.where(np.isnan(s), r, s)
    kes = lambda x: np.where(np.isnan(x), np.nan, np.clip(x, -sn, sn))
    V.RT, V.LIM = kes(r), kes(s)
    V.ALINAMAZ = np.nan_to_num(r) >= es
    V.SATILAMAZ = np.nan_to_num(s) <= -es
    V.ESIK, V.SINIR = es, sn
    V.ACILIS = np.where(acik, op, np.nan)                          # açılışın önceki kapanışa göre farkı (gerçek açılış varsa)
    e = tufe_aylik()
    yil = sorted({y for y in V.yil if y >= YIL0})
    V.yillar, son = yil, cal[-1]
    V.enf = np.array([_yil_enf(e, y, son) for y in yil])
    V.pay_yil = (son - pd.Timestamp(f"{yil[-1]}-01-01")).days / 365.25   # süren yılın geçen payı
    return V


def _karar_takvimi(cal):
    """Süren ayın sonu henüz veride yoktur: kalan hafta içi günler takvime eklenir ki karar günü yanlış yere düşmesin."""
    kalan = pd.bdate_range(cal[-1] + pd.Timedelta(days=1), cal[-1] + pd.offsets.MonthEnd(0)) if cal[-1].day < cal[-1].days_in_month else cal[:0]
    ay = cal.append(kalan).to_period("M")
    son = np.r_[ay[1:] != ay[:-1], True]
    return lambda k: np.r_[son[k:], np.zeros(k, bool)][:len(cal)]


def _yil_enf(e, y, son):
    a = e.get(pd.Period(f"{y - 1}-12", "M"))
    b = e.get(pd.Period(f"{y}-12", "M"))
    if b is not None:
        return b / a - 1
    p = e.index[-1]                                                # süren yıl: açıklanan aylar + kalan günler son ayın hızıyla
    if p.year < y:
        return (e.iloc[-1] / e.iloc[-2]) ** (12 * (son - pd.Timestamp(f"{y}-01-01")).days / 365.25) - 1
    kalan = max(0.0, (min(son, pd.Timestamp(f"{y}-12-31")) - p.end_time).days / 30.4)
    return e.iloc[-1] / a * (e.iloc[-1] / e.iloc[-2]) ** kalan - 1


# ---------------------------------------------------------------- benzetim
class Kural:
    """Mevcut kural. Bir fikir, değiştirdiği alanı yeniden yazar; gerisi aynı kalır."""

    def __init__(s, V):
        s.EL, s.SKOR, s.EX, s.MK = V.EL, V.MOM.values, V.EX, V.MK
        s.N, s.TAMPON, s.KIRP = 10, 1.0, 1.5                       # hisse sayısı, elde tutma sırası (N katı), payı aşınca kırpma eşiği (kat)
        s.PAY = None                                               # [gün, hisse] pay çarpanı (1 = 1/N)
        s.RT, s.LIM, s.SATILAMAZ, s.ALINAMAZ = V.RT, V.LIM, V.SATILAMAZ, V.ALINAMAZ
        s.ALIS = None                                              # [gün, hisse] alış gününde, alış fiyatından kapanışa getiri (kapanıştan alımda 0)
        s.PARCA = 1                                                # alış kaç güne bölünsün
        s.KADEME = None                                            # yarım al, bu kadar iş günü sonra hâlâ alınabilirse öbür yarısını al
        s.DILIM = (0,)                                             # para kaç parçaya bölünsün: parçaların karar günü kaymaları
        s.rc = V.rc
        s.aksam = None                                             # aksam(i, P): her akşam, eldekilere özel satış işareti (yola bağlı fikirler)

    def geciktir(s, g=1):
        """Emirler g gün geç uygulansaydı: karar dizileri g gün kayar, fiyatlar yerinde kalır."""
        kay = lambda a, bos: np.concatenate([np.full((g,) + a.shape[1:], bos, a.dtype), a[:-g]])
        s.EL, s.EX, s.MK, s.SKOR = kay(s.EL, False), kay(s.EX, False), kay(s.MK, False), kay(s.SKOR, np.nan)
        if s.PAY is not None:
            s.PAY = kay(s.PAY, 1.0)
        return s


def eski_kural(V):
    """26 Aralık 2026'ya kadarki kural: kâr şartı yok."""
    K = Kural(V)
    K.EL, K.EX = V.EL0, V.EX0
    return K


def _sira(K, i, bellek):
    if i not in bellek:
        j = np.flatnonzero(K.EL[i] & ~K.EX[i])
        bellek[i] = j[np.argsort(-K.SKOR[i, j], kind="stable")].tolist()
    return bellek[i]


def benzet(V, K, k, masraf=0.002, bellek=None, iz=None):
    """k: ay sonundan kaç iş günü önce karar verilir. Günlük getiri dizisi döner (başlangıçtan önce 0)."""
    bellek = {} if bellek is None else bellek
    plan = V.karar(k)
    bas = int(np.flatnonzero(plan[:V.s0])[-1])
    n, N, RT, LIM, EX, MK = V.n, K.N, K.RT, K.LIM, K.EX, K.MK
    al_yok, sat_yok, rc = K.ALINAMAZ, K.SATILAMAZ, K.rc.tolist()
    ust = int(np.ceil(K.TAMPON * N - 1e-9))
    P, nakit, deger, acik, var_ = {}, 1.0, 1.0, False, False          # P: hisse → [tutar, hedef pay, sat mı, kırp mı, takılı mı, alıştan beri kat, tepe]
    alim, bekle, out, islem = [], {}, np.zeros(n), 0              # bekle: akşam → [(hisse, pay, alınabilir olma şartı)]
    for i in range(bas, n):
        once = deger
        nakit *= 1 + rc[i]
        for j, p in P.items():
            r = (LIM if (var_ and p[2]) else RT).item(i, j)
            if r == r:
                p[0] *= 1 + r
                p[5] *= 1 + r
                if p[5] > p[6]:
                    p[6] = p[5]
        deger = nakit + sum(p[0] for p in P.values())
        if var_:
            for j in [j for j, p in P.items() if p[2]]:
                if sat_yok[i, j]:
                    P[j][4] = True
                else:
                    nakit += P.pop(j)[0] * (1 - masraf)
                    islem += 1
                    if iz is not None:
                        iz.append((i, j, -1))
            deger = nakit + sum(p[0] for p in P.values())
            for p in P.values():
                if p[3]:
                    d = deger * p[1] - p[0]
                    nakit -= d + abs(d) * masraf
                    p[0] += d
                    islem += 1
            deger = nakit + sum(p[0] for p in P.values())
            L = [(j, w) for j, w in alim if not al_yok[i, j]]
            ge = sum(deger * w for _, w in L)
            if ge > 0:
                olcek = min(1.0, nakit / (ge * (1 + masraf)))
                for j, w in L:
                    a = deger * w * olcek
                    if a > 1e-6 * deger:
                        kat = 1.0 if K.ALIS is None or not K.ALIS[i, j] == K.ALIS[i, j] else 1 + K.ALIS.item(i, j)
                        if j in P:                                 # bölünmüş alımın sonraki parçası
                            P[j][0] += a * kat
                            P[j][1] += w
                        else:
                            P[j] = [a * kat, w, False, False, False, kat, max(1.0, kat)]
                        nakit -= a * (1 + masraf)
                        islem += 1
                        if iz is not None:
                            iz.append((i, j, 1))
            deger, var_, alim = nakit + sum(p[0] for p in P.values()), False, []
        out[i] = deger / once - 1
        # ---- akşam: satış işaretleri
        for j, p in P.items():
            p[3], p[2] = False, bool(EX[i, j] or p[4])
            if p[2]:
                var_ = True
        if K.aksam is not None:
            for j in K.aksam(i, P):
                if j in P and not P[j][2]:
                    P[j][2] = var_ = True
        for j, w, sart in bekle.pop(i, []):                         # bölünmüş ya da kademeli alımın sırası gelen parçası
            if j in P and not P[j][2] and (not sart or K.EL[i, j]):
                alim.append((j, w))
                var_ = True
        karar = False
        if plan[i]:
            acik = bool(MK[i])
            karar = acik
            if not acik:
                for p in P.values():
                    p[2] = True
                var_ = var_ or bool(P)
                alim, bekle = [], {}
        elif not acik and MK[i]:
            acik = karar = True
        if not karar:
            continue
        sira = _sira(K, i, bellek)
        tut, aday = set(), []
        for q, j in enumerate(sira, 1):
            if j in P:
                if q <= ust:
                    tut.add(j)
            elif len(aday) < N:
                aday.append(j)
            if q >= ust and len(aday) >= N:
                break
        kalan = 0
        for j, p in P.items():
            if p[2]:
                continue
            if j not in tut:
                p[2] = var_ = True
                continue
            kalan += 1
            if K.KIRP and p[0] / deger > K.KIRP * p[1]:
                p[3] = var_ = True
        alim = [(j, w) for j, w in alim if j in tut and not P[j][2]]
        bol = 2 if K.KADEME else K.PARCA
        for j in aday[:max(0, N - kalan)]:
            w = 1.0 / N * (1.0 if K.PAY is None else K.PAY.item(i, j)) / bol
            if w > 0:
                alim.append((j, w))
                var_ = True
                for q in range(1, bol):
                    bekle.setdefault(i + 1 + K.KADEME if K.KADEME else i + q, []).append((j, w, bool(K.KADEME)))
    return out, islem


# ---------------------------------------------------------------- ölçü
def olc(V, r):
    """Bir karar gününün getirisinden: yıllık reel getiri (%), en derin düşüş, en kötü reel yıl, yıl yıl reel büyüme."""
    r = r[V.s0:]
    y = V.yil[V.s0:] - YIL0
    b = np.exp(np.bincount(y, np.log1p(r), len(V.yillar))) / (1 + V.enf)
    e = np.cumprod(1 + r)
    return {"dusus": float((e / np.maximum.accumulate(e) - 1).min() * 100), "yil": b}


def yillik(V, b, a=0, z=None):
    """[..., yıl] reel büyümeden yıllık ortalama reel getiri (%)."""
    z = b.shape[-1] if z is None else z
    sure = (z - a) - (1 - V.pay_yil if z == b.shape[-1] else 0)
    return (np.exp(np.log(b[..., a:z]).sum(-1) / sure) - 1) * 100
