"""BIST Momentum motoru (sürüm 3).

Her iş günü akşamı GitHub Actions tarafından çalıştırılır. Yahoo Finance'ten gün sonu verilerini,
TCMB EVDS'ten mevduat faizi ve sağlama verilerini alır, sistem kurallarını uygular ve sonucu
uygulamanın okuduğu data.json dosyasına yazar.

Kurallar
- Evren: son 60 günlük ortalama TL işlem hacmine göre ilk 150 hisse, en az 1 yıllık geçmiş
- Piyasa şartı: ay sonunda XU100 > SMA200
- Erken giriş: ay sonunda şart yoksa ve XU100 ay içinde SMA200 üstünde kapanırsa, o günün listesiyle alım
- Hisse şartları: kapanış > SMA200, EMA9 > EMA21, son 60 günde ±%9,5 hareketli gün <= 1,
  12-1 aylık getiri > aynı dönemde PPF'nin net getirisi
- Sıralama: 12-1 momentum = kapanış[t-21] / kapanış[t-252] - 1, ilk 10 hisse
- Günlük çıkış: EMA9 < EMA21
- Boştaki para: ay sonunda gram altının 12 aylık getirisi PPF'nin 12 aylık net getirisinden yüksekse altın fonu, değilse PPF

Bu bir hesaplama aracıdır, yatırım tavsiyesi değildir.
"""
import json
import math
import os
import sys
import time
import urllib.request
from datetime import date, datetime, timedelta, timezone

import numpy as np
import pandas as pd
import yfinance as yf
from yfinance import EquityQuery

EVREN = 150
HISSE_SAYISI = 10
YEDEK_SAYISI = 5
SIRALI_LISTE = 40          # uygulamaya gönderilen sıralı aday sayısı (PPF eşiği uygulamada da uygulanabilsin diye)
TAVAN_ESIK = 0.095
TAVAN_PENCERE = 60
TAVAN_EN_FAZLA = 1
BOLUNME_ESIK = 0.11        # ±%10 fiyat limiti varken bundan büyük günlük fark bedelsiz/bölünme demektir
CIKTI = "data.json"
TR = timezone(timedelta(hours=3))
VARSAYILAN_AYAR = {"ppfCode": "ZP8", "goldCodes": ["ZGOLD", "GLDTR"], "ppfFeePct": 1.0, "ppfSpreadPct": 7.0, "stopajPct": 17.5,
                   "costPct": 0.2, "shadowStart": "2026-12-31"}

# Borsa İstanbul'un tam gün kapalı olduğu günler (hafta içi). 2027 bayramları resmi takvim çıkınca kontrol edilmeli.
TATILLER = {
    "2026-01-01", "2026-03-20", "2026-04-23", "2026-05-01", "2026-05-19",
    "2026-05-27", "2026-05-28", "2026-05-29", "2026-07-15", "2026-10-29",
    "2027-01-01", "2027-03-09", "2027-03-10", "2027-03-11", "2027-04-23",
    "2027-05-17", "2027-05-18", "2027-05-19", "2027-07-15", "2027-08-30",
    "2027-10-29",
}


# ---------------------------------------------------------------- takvim
def is_gunu(d: date) -> bool:
    return d.weekday() < 5 and d.isoformat() not in TATILLER


def sonraki_is_gunu(d: date) -> date:
    d = d + timedelta(days=1)
    while not is_gunu(d):
        d += timedelta(days=1)
    return d


def ayin_son_is_gunu_mu(d: date) -> bool:
    return sonraki_is_gunu(d).month != d.month


def ayin_son_is_gunu(yil: int, ay: int) -> date:
    d = date(yil + (ay == 12), ay % 12 + 1, 1) - timedelta(days=1)
    while not is_gunu(d):
        d -= timedelta(days=1)
    return d


def r2(x, n=2):
    if x is None:
        return None
    try:
        x = float(x)
    except (TypeError, ValueError):
        return None
    if math.isnan(x) or math.isinf(x):
        return None
    return round(x, n)


def json_cevir(x):
    """numpy sayı ve doğru/yanlış değerlerini JSON'a yazılabilir hale getirir."""
    if isinstance(x, np.bool_):
        return bool(x)
    if isinstance(x, np.integer):
        return int(x)
    if isinstance(x, np.floating):
        return None if (np.isnan(x) or np.isinf(x)) else float(x)
    if isinstance(x, (pd.Timestamp, date)):
        return x.isoformat()[:10]
    raise TypeError(f"{type(x).__name__} JSON'a yazılamıyor")


def ayarlari_oku():
    ayar = dict(VARSAYILAN_AYAR)
    try:
        with open("config.json", encoding="utf-8") as f:
            ayar.update(json.load(f))
    except FileNotFoundError:
        pass
    ayar["ppfCode"] = str(ayar["ppfCode"]).upper()
    ayar["goldCodes"] = [str(x).upper() for x in ayar["goldCodes"]]
    return ayar


# ---------------------------------------------------------------- Yahoo
def bist_listesi():
    """Yahoo'daki Borsa İstanbul hisseleri. Yahoo listeyi vermezse depodaki semboller.json kullanılır."""
    q = EquityQuery("eq", ["exchange", "IST"])
    semboller = set()
    for deneme in range(3):
        try:
            off = 0
            for _ in range(10):
                r = yf.screen(q, offset=off, size=250, sortField="intradaymarketcap", sortAsc=False)
                qs = r.get("quotes", [])
                semboller |= {x["symbol"] for x in qs if x.get("quoteType", "EQUITY") == "EQUITY"}
                if len(qs) < 250:
                    break
                off += 250
            if len(semboller) >= 300:
                break
        except Exception as e:
            print(f"Hisse listesi alınamadı (deneme {deneme + 1}):", type(e).__name__, e)
            time.sleep(15)
    if len(semboller) >= 300:
        with open("semboller.json", "w", encoding="utf-8") as f:
            json.dump(sorted(semboller), f)
        return sorted(semboller)
    try:
        with open("semboller.json", encoding="utf-8") as f:
            yedek = json.load(f)
        print("Yahoo listesi yerine kayıtlı liste kullanılıyor:", len(yedek), "hisse")
        return yedek
    except FileNotFoundError:
        raise RuntimeError("Hisse listesi alınamadı ve kayıtlı liste (semboller.json) yok")


def indir(semboller, period="2y"):
    kapanis, hacim = {}, {}
    for i in range(0, len(semboller), 100):
        parca = semboller[i:i + 100]
        for _ in range(3):
            try:
                d = yf.download(parca, period=period, auto_adjust=True, progress=False,
                                group_by="ticker", threads=True)
                break
            except Exception as e:
                print("indirme hatası, tekrar deneniyor:", e)
                time.sleep(10)
        else:
            continue
        for s in parca:
            try:
                x = d[s].dropna(subset=["Close"])
                x = x[x.Close > 0]
                if len(x) > 30:
                    kod = s.replace(".IS", "")
                    kapanis[kod] = x.Close
                    hacim[kod] = x.Volume
            except Exception:
                pass
    return pd.DataFrame(kapanis), pd.DataFrame(hacim)


def bolunme_duzelt(seri, esik=BOLUNME_ESIK):
    s = seri.dropna().copy()
    r = s / s.shift()
    for t in r.index[(r - 1).abs() > esik]:
        i = s.index.get_loc(t)
        s.iloc[:i] = s.iloc[:i] * r.loc[t]
    return s.reindex(seri.index)


def bolunme_olaylari(ham_c, gun_sayisi=60):
    """Son günlerde fiyat limitini aşan günlük farklar: bedelsiz, bölünme ya da birleşme."""
    son = ham_c.iloc[-(gun_sayisi + 1):]
    r = son / son.shift()
    olaylar = []
    for kod in son.columns:
        s = r[kod].dropna()
        for t, v in s[(s - 1).abs() > BOLUNME_ESIK].items():
            olaylar.append({"code": kod, "date": t.date().isoformat(), "ratio": r2(1 / v, 3)})
    return sorted(olaylar, key=lambda x: x["date"], reverse=True)


def tek_seri(ticker, period="2y", zorunlu=True):
    simdi = datetime.now(TR)
    kes = pd.Timestamp(simdi.date()) if simdi.hour * 60 + simdi.minute < 18 * 60 + 10 else None
    for _ in range(3):
        try:
            d = yf.download(ticker, period=period, auto_adjust=True, progress=False)
            s = d["Close"]
            if isinstance(s, pd.DataFrame):
                s = s.iloc[:, 0]
            s = s.dropna()
            if getattr(s.index, "tz", None) is not None:
                s.index = s.index.tz_localize(None)
            if kes is not None:
                s = s[s.index < kes]
            if len(s):
                return s
        except Exception as e:
            print(ticker, "hata:", e)
        time.sleep(5)
    if zorunlu:
        raise RuntimeError(f"{ticker} indirilemedi")
    return None


# ---------------------------------------------------------------- EVDS
def evds(seriler, bas, son):
    """TCMB EVDS'ten seri çeker. Anahtar GitHub'da EVDS_KEY gizli değişkeninde durur."""
    anahtar = os.environ.get("EVDS_KEY", "").strip()
    if not anahtar:
        return None, "EVDS anahtarı tanımlı değil"
    url = ("https://evds3.tcmb.gov.tr/igmevdsms-dis/series=" + "-".join(seriler)
           + f"&startDate={bas:%d-%m-%Y}&endDate={son:%d-%m-%Y}&type=json")
    try:
        req = urllib.request.Request(url, headers={"key": anahtar, "User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=40) as r:
            js = json.load(r)
    except Exception as e:
        return None, f"EVDS'e ulaşılamadı ({type(e).__name__})"
    if "items" not in js:
        return None, "EVDS beklenmeyen yanıt verdi"
    out = {}
    for s in seriler:
        kol = s.replace(".", "_")
        v = {}
        for it in js["items"]:
            x = it.get(kol)
            if x not in (None, ""):
                v[pd.to_datetime(it["Tarih"], format="%d-%m-%Y")] = float(x)
        out[s] = pd.Series(v, dtype=float).sort_index()
    return out, None


def ppf_gunluk_net(gun, ayar):
    """1 aya kadar vadeli mevduat faizinden (TP.TRYTAS.MT01, haftalık) PPF'nin günlük net getirisi."""
    bas = (gun - pd.Timedelta(days=430)).date()
    veri, hata = evds(["TP.TRYTAS.MT01"], bas, gun.date())
    if hata:
        return None, None, hata
    oran = veri["TP.TRYTAS.MT01"]
    if len(oran) < 30:
        return None, None, "EVDS mevduat serisi eksik"
    gunler = pd.date_range(oran.index[0], gun, freq="D")
    brut = oran.reindex(gunler).ffill() / 100
    # ppfSpreadPct: mevduat faizi ile fonun gerçek getirisi arasındaki fark. ZP8'in Aralık 2026'daki
    # 1 yıllık getirisine (%45, stopaj öncesi) göre ayarlandı; tahmin gerçeğin biraz altında kalacak şekilde.
    ucret = (ayar["ppfFeePct"] + ayar.get("ppfSpreadPct", 0.0)) / 100
    stopaj = ayar["stopajPct"] / 100
    net = ((1 + (brut - ucret) / 12) ** 12) ** (1 / 365) - 1
    return net * (1 - stopaj), float(oran.iloc[-1]), None


def ppf_getiri(net, bas, son):
    """(bas, son] takvim günlerindeki birikimli net getiri; veri yetmezse None."""
    if net is None or bas < net.index[0]:
        return None
    pencere = net[(net.index > bas) & (net.index <= son)]
    return float(np.prod(1 + pencere.values) - 1) if len(pencere) else None


# ---------------------------------------------------------------- liste
def liste_hesapla(gun, C, IS_HACMI, MOM, SMA200, EMA9, EMA21, TAVAN, esik):
    """esik: PPF'nin aynı 12-1 aylık penceredeki net getirisi (ondalık). None ise şart uygulanmaz."""
    tablo = pd.DataFrame({
        "fiyat": C.loc[gun],
        "hacim_sira": IS_HACMI.loc[gun].where(C.loc[gun].notna()).rank(ascending=False),
        "mom": MOM.loc[gun], "sma200": SMA200.loc[gun], "ema9": EMA9.loc[gun], "ema21": EMA21.loc[gun],
        "tavan": TAVAN.loc[gun], "hacim_mn": IS_HACMI.loc[gun] / 1e6,
    })
    tablo = tablo[tablo["hacim_sira"] <= EVREN]
    trend = tablo[(tablo.fiyat > tablo.sma200) & (tablo.ema9 > tablo.ema21)
                  & (tablo.tavan <= TAVAN_EN_FAZLA) & tablo.mom.notna()].sort_values("mom", ascending=False)
    sirali = []
    for sira, (kod, x) in enumerate(trend.head(SIRALI_LISTE).iterrows(), 1):
        sirali.append({"rank": sira, "code": kod, "mom": r2(x.mom * 100, 1), "price": r2(x.fiyat),
                       "volRank": int(x.hacim_sira), "volMn": r2(x.hacim_mn, 0), "limitDays": int(x.tavan),
                       "beats": None if esik is None else bool(x.mom > esik)})
    gecen = [s for s in sirali if s["beats"] is not False]
    for i, s in enumerate(gecen, 1):
        s["fRank"] = i
    return {"date": gun.date().isoformat(), "scanned": int(len(tablo)), "trend": int(len(trend)),
            "eligible": int(len(trend) if esik is None else (trend.mom > esik).sum()),
            "ppfThr": r2(esik * 100, 1) if esik is not None else None,
            "ranked": sirali, "top": gecen[:HISSE_SAYISI], "reserve": gecen[HISSE_SAYISI:HISSE_SAYISI + YEDEK_SAYISI]}


# ---------------------------------------------------------------- gölge portföy
def golge_portfoy(ctx, ayar):
    """Kuralları birebir uygulayan sanal portföy. Her çalıştırmada başlangıçtan yeniden hesaplanır (durum tutmaz)."""
    C, gun = ctx["C"], ctx["gun"]
    bas = pd.Timestamp(ayar["shadowStart"])
    gunler = C.index[C.index >= bas]
    if len(gunler) == 0:
        return {"started": False, "start": ayar["shadowStart"]}
    maliyet = ayar["costPct"] / 100
    R = C.pct_change()
    gram_r = ctx["gram"].reindex(C.index).ffill().pct_change()
    ppf_net = ctx["ppf_net"]
    ay_sonlari = set(ctx["ay_sonlari"])
    nakit, poz, bekleyen_s, bekleyen_a = 100.0, {}, set(), set()
    rejim, gw = False, 0.0
    # başlangıç günü bir karar günü değilse, geçerli kararı başlangıçta uygula
    ilk = gunler[0]
    k0 = ctx["karar_tarihi_bul"](ilk)
    degerler, onceki_gun = {}, None
    for i, g in enumerate(gunler):
        if onceki_gun is not None:
            for k in list(poz):
                r = R.at[g, k]
                if pd.notna(r):
                    poz[k] *= 1 + r
            pg = 0.0
            if ppf_net is not None:
                pg = float(np.prod(1 + ppf_net[(ppf_net.index > onceki_gun) & (ppf_net.index <= g)].values) - 1)
            gr = gram_r.get(g, 0.0)
            gr = 0.0 if pd.isna(gr) else gr
            nakit *= 1 + gw * (gr * (1 - ayar["stopajPct"] / 100) - 0.0035 / 252) + (1 - gw) * pg
            # ertesi gün kapanışında işlemler
            for k in list(bekleyen_s):
                if k in poz:
                    nakit += poz.pop(k) * (1 - maliyet)
            bekleyen_s = set()
            if bekleyen_a:
                V = nakit + sum(poz.values())
                adet = len(bekleyen_a)
                her = min(V / HISSE_SAYISI, nakit / (adet * (1 + maliyet)))
                for k in bekleyen_a:
                    if her > 0 and pd.notna(C.at[g, k]):
                        poz[k] = poz.get(k, 0.0) + her
                        nakit -= her * (1 + maliyet)
                bekleyen_a = set()
        degerler[g] = nakit + sum(poz.values())
        # kapanış sinyalleri
        for k in poz:
            if ctx["EMA9"].at[g, k] < ctx["EMA21"].at[g, k]:
                bekleyen_s.add(k)
        karar = None
        if g in ay_sonlari:
            karar = "aysonu"
        elif not rejim and ctx["xu_ust"](g):
            karar = "erken"
        if i == 0 and karar is None and k0 is not None:
            karar = "baslangic"
        if karar:
            kt = g if karar != "baslangic" else k0
            piyasa = ctx["xu_ust"](kt)
            if karar == "aysonu" or karar == "baslangic":
                rejim = piyasa
                secim = ctx["altin_secimi"](kt if karar == "aysonu" else ctx["son_ay_sonu"](kt))
                ng = 1.0 if secim == "ALTIN" else 0.0
                if ng != gw:
                    nakit *= 1 - 0.001
                    gw = ng
            else:
                rejim = True
            if rejim:
                lst = [x["code"] for x in ctx["liste"](kt)["top"]]
                for k in poz:
                    if k not in lst:
                        bekleyen_s.add(k)
                bekleyen_a = {k for k in lst if k not in poz}
            else:
                bekleyen_s |= set(poz)
                bekleyen_a = set()
        onceki_gun = g
    s = pd.Series(degerler)
    aylik = s.groupby(s.index.to_period("M")).last()
    onceki = pd.concat([pd.Series([100.0]), aylik.iloc[:-1]]).values
    aylar = [{"m": str(p), "r": r2((v / o - 1) * 100, 2)} for p, v, o in zip(aylik.index, aylik.values, onceki)]
    yil = s[s.index.year == gun.year]
    yil_bas = s[s.index.year < gun.year].iloc[-1] if (s.index.year < gun.year).any() else 100.0
    return {"started": True, "start": ayar["shadowStart"], "value": r2(s.iloc[-1], 2), "approx": ppf_net is None,
            "ytd": r2((yil.iloc[-1] / yil_bas - 1) * 100, 2) if len(yil) else None,
            "months": aylar, "holdings": sorted(poz), "idle": "ALTIN" if gw else "PPF"}


# ---------------------------------------------------------------- ana akış
def main():
    t0 = time.time()
    simdi = datetime.now(TR)
    print("Başladı:", simdi.isoformat())
    ayar = ayarlari_oku()
    kaynaklar, uyarilar = {}, []

    semboller = bist_listesi()
    print(len(semboller), "hisse bulundu")
    ham_c, v = indir(semboller)
    # Seans içinde elle çalıştırılırsa bugünün yarım mumu kullanılmaz
    if simdi.hour * 60 + simdi.minute < 18 * 60 + 10:
        bugun_ts = pd.Timestamp(simdi.date())
        ham_c, v = ham_c[ham_c.index < bugun_ts], v[v.index < bugun_ts]
    if ham_c.shape[1] < 300:
        raise RuntimeError(f"Çok az hisse indirildi ({ham_c.shape[1]}), veri kaynağında sorun olabilir")
    kaynaklar["yahoo"] = {"ok": True, "n": int(ham_c.shape[1])}
    C = ham_c.apply(bolunme_duzelt)

    xu = tek_seri("XU100.IS")
    ons = tek_seri("GC=F")
    usdtry = tek_seri("TRY=X")
    fon_fiyat = {}
    for kod in ayar["goldCodes"]:
        s = tek_seri(kod + ".IS", period="1mo", zorunlu=False)
        if s is not None and len(s):
            fon_fiyat[kod] = {"p": r2(s.iloc[-1], 3), "date": s.index[-1].date().isoformat()}

    IS_HACMI = (ham_c * v).rolling(60, min_periods=40).mean()
    gozlem = C.notna().cumsum()
    MOM = (C.shift(21) / C.shift(252) - 1).where(gozlem >= 253)
    SMA200 = C.rolling(200, min_periods=200).mean()
    EMA9 = C.ewm(span=9, adjust=False).mean()
    EMA21 = C.ewm(span=21, adjust=False).mean()
    TAVAN = (C.pct_change().abs() >= TAVAN_ESIK).astype(float).rolling(TAVAN_PENCERE, min_periods=40).sum()
    XU_SMA = xu.rolling(200).mean()

    gun = C.index[-1]
    veri_tarihi = gun.date()
    bugun = simdi.date()
    ay_sonu = ayin_son_is_gunu_mu(veri_tarihi)

    # ---- PPF (EVDS mevduat faizi)
    ppf_net, ppf_oran, hata = ppf_gunluk_net(gun, ayar)
    kaynaklar["evdsPpf"] = {"ok": hata is None, "msg": hata}
    if hata:
        uyarilar.append(f"PPF getirisi otomatik alınamadı: {hata}. Uygulama ay sonunda bu rakamı senden isteyecek.")

    def pozisyon(t):
        return int(C.index.get_indexer([pd.Timestamp(t)], method="pad")[0])

    def ppf_12(t):
        t = pd.Timestamp(t)
        return ppf_getiri(ppf_net, t - pd.Timedelta(days=365), t)

    def ppf_esik(t):
        i = pozisyon(t)
        if i < 252:
            return None
        return ppf_getiri(ppf_net, C.index[i - 252], C.index[i - 21])

    # ---- piyasa
    def xu_ust(t):
        t = pd.Timestamp(t)
        a, b = xu.asof(t), XU_SMA.asof(t)
        return bool(pd.notna(a) and pd.notna(b) and a > b)

    xu_son, xu_ort = float(xu.asof(gun)), float(XU_SMA.asof(gun))
    piyasa = {"xu100": r2(xu_son, 0), "sma200": r2(xu_ort, 0), "diffPct": r2((xu_son / xu_ort - 1) * 100, 1),
              "ok": bool(xu_son > xu_ort)}

    # ---- altın (gram = ons x USD/TRY / 31,1035)
    gunler = ons.index.union(usdtry.index)
    gram = (ons.reindex(gunler).ffill() * usdtry.reindex(gunler).ffill() / 31.1035).dropna()
    gram = gram[gram.index <= gun]
    gram_sma = gram.rolling(200).mean()

    def altin_12(t):
        t = pd.Timestamp(t)
        return float(gram.asof(t) / gram.asof(t - pd.Timedelta(days=365)) - 1)

    def altin_secimi(t):
        p = ppf_12(t)
        if p is None:
            return None
        return "ALTIN" if altin_12(t) > p else "PPF"

    def altin_durum(t):
        g, s = float(gram.asof(t)), float(gram_sma.asof(t))
        p = ppf_12(t)
        return {"date": pd.Timestamp(t).date().isoformat(), "gram": r2(g, 0), "sma200": r2(s, 0),
                "diffPct": r2((g / s - 1) * 100, 1), "up": bool(g > s), "ret12m": r2(altin_12(t) * 100, 1),
                "ppf12": r2(p * 100, 1) if p is not None else None, "pick": altin_secimi(t)}

    # ---- karar günleri
    ay_sonlari = [d for d in C.groupby(C.index.to_period("M")).apply(lambda x: x.index[-1])]
    if not ay_sonu:
        ay_sonlari = [d for d in ay_sonlari if d < pd.Timestamp(veri_tarihi.replace(day=1))]

    def son_ay_sonu(t):
        t = pd.Timestamp(t)
        once = [d for d in ay_sonlari if d <= t]
        return once[-1] if once else None

    def karar_tarihi_bul(t):
        """t gününde geçerli olan karar: son ay sonu ya da o ay içindeki erken giriş günü."""
        t = pd.Timestamp(t)
        m = son_ay_sonu(t)
        if m is None:
            return None
        if xu_ust(m):
            return m
        for d in C.index[(C.index > m) & (C.index <= t)]:
            if xu_ust(d):
                return d
        return m

    liste_onbellek = {}

    def liste(t):
        t = pd.Timestamp(t)
        if t not in liste_onbellek:
            liste_onbellek[t] = liste_hesapla(t, C, IS_HACMI, MOM, SMA200, EMA9, EMA21, TAVAN, ppf_esik(t))
        return liste_onbellek[t]

    K = karar_tarihi_bul(gun)
    ay_sonu_karar = son_ay_sonu(gun)
    tur = "aysonu" if K == ay_sonu_karar else "erken"
    karar = dict(liste(K))
    karar.update({"date": K.date().isoformat(), "kind": tur, "marketOk": bool(xu_ust(K)) if tur == "aysonu" else True,
                  "isToday": bool(K == gun), "monthEnd": ay_sonu_karar.date().isoformat()})
    altin_karar = altin_durum(ay_sonu_karar)

    # ---- hisseler
    hisseler = {}
    onceki_gun = C.index[-2]
    for kod in C.columns:
        p = C.loc[gun, kod]
        if pd.isna(p):
            continue
        e9, e21 = EMA9.loc[gun, kod], EMA21.loc[gun, kod]
        p0 = C.loc[onceki_gun, kod]
        p10 = C[kod].iloc[-11] if len(C) > 11 else np.nan
        hisseler[kod] = {"p": r2(p), "d": r2((p / p0 - 1) * 100 if pd.notna(p0) else None, 1),
                         "e9": r2(e9), "e21": r2(e21), "x": bool(e9 < e21) if pd.notna(e9) and pd.notna(e21) else None,
                         "tr": bool(pd.notna(p10) and p / p10 - 1 > 0.40)}

    # ---- EVDS sağlamaları
    kontroller = {}
    d_veri, hata = evds(["TP.MK.F.BILESIK", "TP.ALTINPIYASA.KAP03", "TP.DK.USD.S.YTL"],
                        (gun - pd.Timedelta(days=10)).date(), gun.date())
    kaynaklar["evdsKontrol"] = {"ok": hata is None, "msg": hata}
    if d_veri:
        x_e = d_veri["TP.MK.F.BILESIK"]
        ortak = x_e.index.intersection(xu.index)
        if len(ortak):
            t = ortak[-1]
            fark = (float(xu.loc[t]) / x_e.loc[t] - 1) * 100
            kontroller["xu100"] = {"date": t.date().isoformat(), "evds": r2(x_e.loc[t], 0), "diffPct": r2(fark, 2),
                                   "ok": abs(fark) < 1.5}
            if abs(fark) >= 1.5:
                uyarilar.append(f"BIST100 verisi resmi kapanıştan %{abs(fark):.1f} farklı. Piyasa şartını aracı kurumdan kontrol et.")
        a_e, k_e = d_veri["TP.ALTINPIYASA.KAP03"], d_veri["TP.DK.USD.S.YTL"]
        if len(a_e) and len(k_e):
            t = min(a_e.index[-1], k_e.index[-1])
            g_e = float(a_e.asof(t) * k_e.asof(t) / 31.1035)
            fark = (float(gram.asof(t)) / g_e - 1) * 100
            kontroller["gold"] = {"date": t.date().isoformat(), "evds": r2(g_e, 0), "diffPct": r2(fark, 2), "ok": abs(fark) < 3}
            if abs(fark) >= 3:
                uyarilar.append(f"Gram altın verisi resmi verilerden %{abs(fark):.1f} farklı. Altın/PPF kararını kontrol et.")

    # ---- eksik iş günü (tatil listesi kontrolü)
    eksik = []
    for d in pd.bdate_range(C.index[-15], gun):
        if is_gunu(d.date()) and d not in C.index:
            eksik.append(d.date().isoformat())
    if eksik:
        uyarilar.append("Şu iş günlerinde veri yok: " + ", ".join(eksik)
                        + ". Bu günler resmi tatilse motorun tatil listesine eklenmeli.")
    if is_gunu(bugun) and veri_tarihi < bugun and simdi.hour >= 18:
        uyarilar.append("Bugün iş günü ama bugünün verisi henüz gelmedi. Tatil olabilir ya da veri gecikiyor; "
                        "motor daha sonra tekrar deneyecek, o zamana kadar işlem yapma.")

    # ---- gölge portföy
    ctx = {"C": C, "gun": gun, "gram": gram, "ppf_net": ppf_net, "ay_sonlari": ay_sonlari + ([gun] if ay_sonu else []),
           "EMA9": EMA9, "EMA21": EMA21, "xu_ust": xu_ust, "altin_secimi": altin_secimi, "liste": liste,
           "karar_tarihi_bul": karar_tarihi_bul, "son_ay_sonu": son_ay_sonu}
    try:
        golge = golge_portfoy(ctx, ayar)
    except Exception as e:
        golge = {"started": False, "error": str(e)}

    sonraki_ay_sonu = ayin_son_is_gunu(bugun.year, bugun.month)
    if sonraki_ay_sonu < bugun or (sonraki_ay_sonu == veri_tarihi and ay_sonu):
        y, a = (bugun.year + (bugun.month == 12), bugun.month % 12 + 1)
        sonraki_ay_sonu = ayin_son_is_gunu(y, a)

    # ---- önceki çalıştırmalar (sağlık paneli)
    try:
        with open(CIKTI, encoding="utf-8") as f:
            eski = json.load(f).get("health", {}).get("runs", [])
    except Exception:
        eski = []
    calisma = {"at": simdi.isoformat(timespec="minutes"), "dataDate": veri_tarihi.isoformat(),
               "sec": round(time.time() - t0), "warnings": len(uyarilar)}

    haftalik = gram.resample("W").last().tail(53)
    haftalik_sma = gram_sma.resample("W").last().tail(53)
    veri = {
        "version": 3,
        "updated": simdi.isoformat(timespec="minutes"),
        "dataDate": veri_tarihi.isoformat(),
        "isMonthEnd": bool(ay_sonu),
        "nextMonthEnd": sonraki_ay_sonu.isoformat(),
        "warnings": uyarilar,
        "config": {k: ayar[k] for k in ("ppfCode", "goldCodes", "ppfFeePct", "ppfSpreadPct", "stopajPct", "costPct", "shadowStart")},
        "market": piyasa,
        "ppf": {"source": "evds" if ppf_net is not None else None, "rate1m": r2(ppf_oran, 2),
                "ret12": r2(ppf_12(gun) * 100, 1) if ppf_net is not None else None,
                "ytd": r2(ppf_getiri(ppf_net, pd.Timestamp(veri_tarihi.year - 1, 12, 31), gun) * 100, 2)
                if ppf_net is not None else None},
        "xuYtd": r2((xu_son / float(xu[xu.index.year < veri_tarihi.year].iloc[-1]) - 1) * 100, 2)
        if (xu.index.year < veri_tarihi.year).any() else None,
        "gold": {"today": altin_durum(gun), "decision": altin_karar,
                 "altins1Limit": r2(float(gram.asof(gun)) * 1.04 / 100, 2), "funds": fon_fiyat,
                 "chart": {"gram": [r2(x, 0) for x in haftalik.values], "sma": [r2(x, 0) for x in haftalik_sma.values],
                           "from": haftalik.index[0].date().isoformat(), "to": haftalik.index[-1].date().isoformat()}},
        "decision": karar,
        "list": liste(gun),
        "stocks": hisseler,
        "events": {"splits": bolunme_olaylari(ham_c)},
        "shadow": golge,
        "health": {"sources": kaynaklar, "checks": kontroller, "missingDays": eksik,
                   "runs": (eski + [calisma])[-15:]},
    }
    with open(CIKTI, "w", encoding="utf-8") as f:
        json.dump(veri, f, ensure_ascii=False, separators=(",", ":"), default=json_cevir)
    print("Yazıldı:", CIKTI, "| veri", veri_tarihi, "| karar", karar["date"], tur, "| piyasa", piyasa["ok"],
          "| PPF eşiği", karar["ppfThr"], "| altın seçimi", altin_karar["pick"], "| uygun", karar["eligible"],
          "| süre", calisma["sec"], "sn")


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        import traceback
        traceback.print_exc()
        print("HATA:", type(e).__name__, e, flush=True)
        try:  # hata kaydı depoya yazılır; GitHub kayıt ekranı açılmasa da görülebilsin
            with open("motor_hata.txt", "w", encoding="utf-8") as f:
                f.write(datetime.now(TR).isoformat(timespec="minutes") + "\n" + traceback.format_exc())
        except Exception:
            pass
        sys.exit(1)
    else:
        if os.path.exists("motor_hata.txt"):
            os.remove("motor_hata.txt")
