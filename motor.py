"""BIST Momentum motoru.

Her iş günü akşamı GitHub Actions tarafından çalıştırılır.
Yahoo Finance'ten gün sonu verilerini indirir, sistem kurallarını uygular
ve sonucu uygulamanın okuduğu data.json dosyasına yazar.

Kurallar
- Evren: son 60 günlük ortalama TL işlem hacmine göre ilk 150 hisse, en az 1 yıllık geçmiş
- Piyasa şartı: XU100 > SMA200 (ay sonu kapanışında)
- Hisse şartları: kapanış > SMA200, EMA9 > EMA21, son 60 günde ±%9,5 hareketli gün sayısı <= 1
- Sıralama: 12-1 momentum = kapanış[t-21] / kapanış[t-252] - 1, ilk 10 hisse
- Günlük çıkış: EMA9 < EMA21
- Boştaki para: ay sonunda gram altın > SMA200 ise altın BYF, değilse PPF

Bu bir hesaplama aracıdır, yatırım tavsiyesi değildir.
"""
import json
import math
import sys
import time
from datetime import date, datetime, timedelta, timezone

import numpy as np
import pandas as pd
import yfinance as yf
from yfinance import EquityQuery

EVREN = 150
HISSE_SAYISI = 10
YEDEK_SAYISI = 5
TAVAN_ESIK = 0.095
TAVAN_PENCERE = 60
TAVAN_EN_FAZLA = 1
CIKTI = "data.json"
TR = timezone(timedelta(hours=3))

# Borsa İstanbul'un tam gün kapalı olduğu günler (hafta içi). Her yıl başında kontrol edip güncelle.
TATILLER = {
    "2026-01-01", "2026-03-20", "2026-04-23", "2026-05-01", "2026-05-19",
    "2026-05-27", "2026-05-28", "2026-05-29", "2026-07-15", "2026-10-29",
    "2027-01-01", "2027-03-09", "2027-03-10", "2027-03-11", "2027-04-23",
    "2027-05-17", "2027-05-18", "2027-05-19", "2027-07-15", "2027-08-30",
    "2027-10-29",
}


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


def bist_listesi():
    q = EquityQuery("eq", ["exchange", "IST"])
    semboller, off = set(), 0
    for _ in range(10):
        r = yf.screen(q, offset=off, size=250, sortField="intradaymarketcap", sortAsc=False)
        qs = r.get("quotes", [])
        semboller |= {x["symbol"] for x in qs if x.get("quoteType", "EQUITY") == "EQUITY"}
        if len(qs) < 250:
            break
        off += 250
    return sorted(semboller)


def indir(semboller, period="2y"):
    kapanis, hacim = {}, {}
    for i in range(0, len(semboller), 100):
        parca = semboller[i:i + 100]
        for deneme in range(3):
            try:
                d = yf.download(parca, period=period, auto_adjust=True, progress=False,
                                group_by="ticker", threads=True)
                break
            except Exception as e:  # ağ hatasında kısa bekleyip tekrar dene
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


def bolunme_duzelt(seri, esik=0.28):
    s = seri.dropna().copy()
    r = s / s.shift()
    for t in r.index[(r - 1).abs() > esik]:
        i = s.index.get_loc(t)
        s.iloc[:i] = s.iloc[:i] * r.loc[t]
    return s.reindex(seri.index)


def tek_seri(ticker, period="2y"):
    for deneme in range(3):
        try:
            s = yf.download(ticker, period=period, auto_adjust=True, progress=False)["Close"]
            s = s.squeeze().dropna()
            if len(s):
                return s
        except Exception as e:
            print(ticker, "hata:", e)
        time.sleep(5)
    raise RuntimeError(f"{ticker} indirilemedi")


def r2(x, n=2):
    if x is None or (isinstance(x, float) and (math.isnan(x) or math.isinf(x))):
        return None
    return round(float(x), n)


def liste_hesapla(gun, C, IS_HACMI, MOM, SMA200, EMA9, EMA21, TAVAN):
    tablo = pd.DataFrame({
        "fiyat": C.loc[gun],
        "hacim_sira": IS_HACMI.loc[gun].where(C.loc[gun].notna()).rank(ascending=False),
        "mom": MOM.loc[gun], "sma200": SMA200.loc[gun], "ema9": EMA9.loc[gun], "ema21": EMA21.loc[gun],
        "tavan": TAVAN.loc[gun], "hacim_mn": IS_HACMI.loc[gun] / 1e6,
    })
    tablo = tablo[tablo["hacim_sira"] <= EVREN]
    uygun = tablo[(tablo.fiyat > tablo.sma200) & (tablo.ema9 > tablo.ema21)
                  & (tablo.tavan <= TAVAN_EN_FAZLA) & tablo.mom.notna()]
    uygun = uygun.sort_values("mom", ascending=False)
    satirlar = []
    for sira, (kod, x) in enumerate(uygun.head(HISSE_SAYISI + YEDEK_SAYISI).iterrows(), 1):
        satirlar.append({"rank": sira, "code": kod, "mom": r2(x.mom * 100, 1), "price": r2(x.fiyat),
                         "volRank": int(x.hacim_sira), "volMn": r2(x.hacim_mn, 0), "limitDays": int(x.tavan)})
    return {"date": gun.date().isoformat(), "scanned": int(len(tablo)), "eligible": int(len(uygun)),
            "top": satirlar[:HISSE_SAYISI], "reserve": satirlar[HISSE_SAYISI:]}


def main():
    simdi = datetime.now(TR)
    print("Başladı:", simdi.isoformat())

    semboller = bist_listesi()
    print(len(semboller), "hisse bulundu")
    ham_c, v = indir(semboller)
    if ham_c.shape[1] < 300:
        raise RuntimeError(f"Çok az hisse indirildi ({ham_c.shape[1]}), veri kaynağında sorun olabilir")
    C = ham_c.apply(bolunme_duzelt)

    xu = tek_seri("XU100.IS")
    ons = tek_seri("GC=F")
    usdtry = tek_seri("TRY=X")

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

    # Piyasa
    xu_son, xu_ort = float(xu.asof(gun)), float(XU_SMA.asof(gun))
    piyasa = {"xu100": r2(xu_son, 0), "sma200": r2(xu_ort, 0), "diffPct": r2((xu_son / xu_ort - 1) * 100, 1),
              "ok": bool(xu_son > xu_ort)}

    # Altın (gram = ons x USD/TRY / 31,1035)
    gunler = ons.index.union(usdtry.index)
    gram = (ons.reindex(gunler).ffill() * usdtry.reindex(gunler).ffill() / 31.1035).dropna()
    gram = gram[gram.index <= gun]
    gram_sma = gram.rolling(200).mean()

    def altin_durum(t):
        g, s = float(gram.asof(t)), float(gram_sma.asof(t))
        once = float(gram.asof(t - pd.Timedelta(days=365)))
        return {"date": pd.Timestamp(t).date().isoformat(), "gram": r2(g, 0), "sma200": r2(s, 0),
                "diffPct": r2((g / s - 1) * 100, 1), "up": bool(g > s), "ret12m": r2((g / once - 1) * 100, 1)}

    onceki_ay_sonu = C.index[C.index < pd.Timestamp(veri_tarihi.replace(day=1))][-1]
    haftalik = gram.resample("W").last().tail(53)
    haftalik_sma = gram_sma.resample("W").last().tail(53)
    altin = {
        "today": altin_durum(gun),
        "lastMonthEnd": altin_durum(onceki_ay_sonu),
        "altins1Limit": r2(float(gram.asof(gun)) * 1.04 / 100, 2),
        "chart": {"gram": [r2(x, 0) for x in haftalik.values], "sma": [r2(x, 0) for x in haftalik_sma.values],
                  "from": haftalik.index[0].date().isoformat(), "to": haftalik.index[-1].date().isoformat()},
    }

    # Liste (bugünün kapanışına göre) ve son ay sonu listesi
    liste = liste_hesapla(gun, C, IS_HACMI, MOM, SMA200, EMA9, EMA21, TAVAN)
    onceki_liste = liste_hesapla(onceki_ay_sonu, C, IS_HACMI, MOM, SMA200, EMA9, EMA21, TAVAN)
    onceki_liste["marketOk"] = bool(float(xu.asof(onceki_ay_sonu)) > float(XU_SMA.asof(onceki_ay_sonu)))

    # Tüm hisseler: elindeki hisselerin durumu için
    hisseler = {}
    onceki_gun = C.index[-2]
    for kod in C.columns:
        p = C.loc[gun, kod]
        if pd.isna(p):
            continue
        e9, e21 = EMA9.loc[gun, kod], EMA21.loc[gun, kod]
        p0 = C.loc[onceki_gun, kod]
        hisseler[kod] = {"p": r2(p), "d": r2((p / p0 - 1) * 100 if pd.notna(p0) else None, 1),
                         "e9": r2(e9), "e21": r2(e21), "x": bool(e9 < e21) if pd.notna(e9) and pd.notna(e21) else None}

    # Uyarılar
    uyarilar = []
    if is_gunu(bugun) and veri_tarihi < bugun and simdi.hour >= 18:
        uyarilar.append("Bugünün verisi henüz gelmedi. Motor daha sonra tekrar deneyecek; o zamana kadar işlem yapma.")

    sonraki_ay_sonu = ayin_son_is_gunu(bugun.year, bugun.month)
    if sonraki_ay_sonu < bugun or (sonraki_ay_sonu == veri_tarihi and ay_sonu):
        y, a = (bugun.year + (bugun.month == 12), bugun.month % 12 + 1)
        sonraki_ay_sonu = ayin_son_is_gunu(y, a)

    veri = {
        "version": 1,
        "updated": simdi.isoformat(timespec="minutes"),
        "dataDate": veri_tarihi.isoformat(),
        "isMonthEnd": bool(ay_sonu),
        "nextMonthEnd": sonraki_ay_sonu.isoformat(),
        "warnings": uyarilar,
        "market": piyasa,
        "gold": altin,
        "list": liste,
        "lastMonthEndList": onceki_liste,
        "stocks": hisseler,
    }
    with open(CIKTI, "w", encoding="utf-8") as f:
        json.dump(veri, f, ensure_ascii=False, separators=(",", ":"))
    print("Yazıldı:", CIKTI, "| veri tarihi", veri_tarihi, "| ay sonu:", ay_sonu,
          "| piyasa:", piyasa["ok"], "| altın:", altin["today"]["up"], "| uygun:", liste["eligible"])


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        print("HATA:", e)
        sys.exit(1)
