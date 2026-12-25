"""Araştır ekranının verisi: BIST 100 hisseleri, BIST100, ons ve gram altın için gösterge sayımı ve uzun fiyat serileri. Yalnız bilgi;
hiçbir karara, listeye ve emre girmez, hata ana akışı bozmaz.

arastir.json      kartlar: kaç gösterge «yukarı» diyor, son 26 hafta, fiyatı ne oynatıyor, İvme'nin alım şartları
seri/000.json     BIST işlem takvimi, BIST100 ve boştaki TL'nin (PPF) getirisi
seri/001.json     ons (1970'ten beri), dolar/TL (2004'ten beri) ve boştaki doların (ABD 13 haftalık bono) getirisi
seri/002…130.json her dosyada bir hisse (2008 sonundan beri); hangisi hangi dosyada, arastir.json yazar
seri/son.json     dosyaların son gününden sonraki günler; 130 günü bulunca dosyalara işlenir

Fiyatlar düzeltilmiş kapanıştır ve son güne göre yazılır (sonraki temettü ve bölünme eskisini bozmaz). Sıkıştırma: gün başına 5 harf.
BIST 30 ve BIST 100 listesi Borsa İstanbul'un günlük bülteninden okunur; listeye giren hissenin geçmişi o akşam indirilir."""
import io
import json
import math
import os
import re
import zipfile

import numpy as np
import pandas as pd

KLASOR, CIKTI = "seri", "arastir.json"
BAS = pd.Timestamp("2008-12-01")                                             # hisselerde ölçüm 2010'dan başlar, öncesi ortalamalar ısınsın diye
YUVA = 131                                                                   # dosya sayısı; iş akışı yalnız depodaki dosyaları kaydeder, o yüzden baştan açık durur
ISLE = 130                                                                   # son.json bu kadar iş gününü bulunca dosyalara işlenir
SICRAMA = 0.25                                                               # bir günde bundan büyük fark bölünmedir (günlük fiyat sınırı %10–20)
IPTAL = pd.DatetimeIndex(["2023-02-08"])                                      # borsanın bütün işlemleri iptal ettiği gün; Yahoo'da gerçekmiş gibi durur

# ---------------------------------------------------------------- sıkıştırma: 90 harf, JSON'da kaçış istemeyenler
AL = [chr(i) for i in range(35, 127) if i != 92][:90]
YER = {c: i for i, c in enumerate(AL)}


def _yaz(x, n):
    o = ""
    for _ in range(n):
        o = AL[x % 90] + o
        x //= 90
    return o


def _oku(s, n):
    a = np.array([YER[c] for c in s], dtype=np.int64).reshape(-1, n)
    return a @ np.array([90 ** (n - 1 - i) for i in range(n)], dtype=np.int64)


def duzey(c):
    """Kapanışlar → son güne göre logaritmik düzey, on binde bir adımla tam sayı (son gün 0)."""
    x = np.log(np.asarray(c, dtype=float))
    return np.round((x - x[-1]) * 1e4).astype(np.int64)


def kapanis_yaz(L):
    d = np.diff(L)
    if len(d) and np.abs(d).max() > 4000:
        raise ValueError(f"bir günde %{(math.exp(np.abs(d).max() / 1e4) - 1) * 100:.0f} fark: fiyat bozuk")
    return "".join(_yaz(int(v) + 4000, 2) for v in d)


def kapanis_oku(l0, s):
    return np.concatenate([[l0], l0 + np.cumsum(_oku(s, 2) - 4000)]) if s else np.array([l0], dtype=np.int64)


def aralik_yaz(h, l, c):
    """Gün içi en yüksek ve en düşüğün kapanışa uzaklığı, on binde 2,5 adımla."""
    a = np.clip(np.round(np.log(np.fmax(h, c) / c) * 4000), 0, 852).astype(int)
    b = np.clip(np.round(np.log(c / np.fmin(l, c)) * 4000), 0, 852).astype(int)
    return "".join(_yaz(int(p) * 853 + int(q), 3) for p, q in zip(a, b))


def takvim_yaz(ix):
    return "".join(AL[int(x)] for x in np.diff(ix.values.astype("datetime64[D]").astype(np.int64)))


def takvim_oku(t0, s):
    return pd.DatetimeIndex(pd.Timestamp(t0) + pd.to_timedelta(np.concatenate([[0], np.cumsum([YER[c] for c in s])]), unit="D"))


def yol(n):
    return os.path.join(KLASOR, f"{n:03d}.json")


def _json(y, v=None):
    try:
        with open(y, encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return v


def _kaydet(y, v):
    with open(y + ".gec", "w", encoding="utf-8") as f:
        json.dump(v, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(y + ".gec", y)


# ---------------------------------------------------------------- uzun geçmiş
def temizle(d):
    """Yahoo tablosu (Open, High, Low, Close, Volume) → bölünme sıçraması düzeltilmiş O, H, L, C, V."""
    d = d.dropna(subset=["Close"])
    d = d[(d.Close > 0) & ~d.index.isin(IPTAL)]
    x, c = d[["Open", "High", "Low", "Close"]].values.astype(float).copy(), d.Close.values.astype(float)
    r = np.r_[1.0, c[1:] / c[:-1]]
    for i in np.flatnonzero(np.abs(r - 1) > SICRAMA):
        x[:i] *= r[i]
    o = pd.DataFrame(x, index=d.index, columns=list("OHLC"))
    o["V"] = d["Volume"].astype(float).values if "Volume" in d.columns else np.nan
    return o


def seri_yaz(kod, d, ix):
    """d: temiz tablo; ix: takvim. Hissenin ilk gününden takvimin sonuna, işlem görmediği günler önceki kapanışla."""
    d = d[(d.index >= ix[0]) & (d.index <= ix[-1])]
    if len(d) < 60:
        raise ValueError(f"{kod}: {len(d)} gün, kısa")
    g = ix[ix >= d.index[0]]
    c = d.C.reindex(d.index.union(g)).ffill().reindex(g)
    h, l = d.H.reindex(g).fillna(c), d.L.reindex(g).fillna(c)
    L = duzey(c.values)
    return {"k": kod, "i": int(ix.get_loc(g[0])), "l0": int(L[0]), "c": kapanis_yaz(L), "h": aralik_yaz(h.values, l.values, c.values)}


# ---------------------------------------------------------------- göstergeler (0/1; 1 = yukarı)
_s = pd.Series
_ort = lambda a, n: _s(a).rolling(n).mean().values
_ema = lambda a, n: _s(a).ewm(span=n, adjust=False, min_periods=n).mean().values
_wil = lambda a, n: _s(a).ewm(alpha=1 / n, adjust=False, min_periods=n).mean().values
_en = lambda a, n: _s(a).rolling(n).max().values
_dip = lambda a, n: _s(a).rolling(n).min().values
_once = lambda a, n: np.r_[np.full(n, np.nan), a[:-n]] if len(a) > n else np.full(len(a), np.nan)


def rsi(c, n):
    d = np.diff(c, prepend=c[0])
    u, w = _wil(np.maximum(d, 0), n), _wil(np.maximum(-d, 0), n)
    return 100 - 100 / (1 + u / np.where(w == 0, 1e-12, w))


def atr(h, l, c, n):
    p = np.r_[c[0], c[:-1]]
    return _wil(np.maximum(h - l, np.maximum(abs(h - p), abs(l - p))), n)


def _gircik(g, c):
    o, h = np.zeros(len(g), bool), False
    for i, (a, b) in enumerate(zip(g.tolist(), c.tolist())):
        h = False if h and b else True if not h and a else h
        o[i] = h
    return o


def supertrend(h, l, c, a, k):
    o, u, d, t = np.zeros(len(c), bool), math.nan, math.nan, True
    for i in range(len(c)):
        if a[i] != a[i]:
            continue
        m = (h[i] + l[i]) / 2
        bu, bd = m + k * a[i], m - k * a[i]
        if u != u:
            u, d = bu, bd
        else:
            u = bu if bu < u or c[i - 1] > u else u
            d = bd if bd > d or c[i - 1] < d else d
        if t and c[i] < d:
            t, u = False, bu
        elif not t and c[i] > u:
            t, d = True, bd
        o[i] = t
    return o


def sar(h, l, a0, am):
    n = len(h)
    o, t, af, ep, p = np.zeros(n, bool), True, a0, h[0], l[0]
    for i in range(1, n):
        p += af * (ep - p)
        if t:
            p = min(p, l[i - 1], l[max(i - 2, 0)])
            if l[i] < p:
                t, p, ep, af = False, ep, l[i], a0
            elif h[i] > ep:
                ep, af = h[i], min(af + a0, am)
        else:
            p = max(p, h[i - 1], h[max(i - 2, 0)])
            if h[i] > p:
                t, p, ep, af = True, ep, h[i], a0
            elif l[i] < ep:
                ep, af = l[i], min(af + a0, am)
        o[i] = t
    return o


def gostergeler(H, L, C, V, X=None, P=None):
    """[(ad, vade 0 kısa / 1 orta / 2 uzun, yalnız hissede mi, durum dizisi)]; sıra değişmez, yenisi sona eklenir. X: BIST100, P: PPF'nin birikimli getirisi."""
    G = []
    b = lambda a: np.nan_to_num(a, nan=0).astype(bool)

    def ek(vade, ad, d, hisse=False):
        G.append((ad, vade, hisse, d))
    X_ = C if X is None else X
    P_ = np.ones(len(C)) if P is None else P
    with np.errstate(all="ignore"):
        for n in (10, 20, 50, 75, 100, 150, 200, 250):
            ek(0 if n < 50 else 1 if n < 150 else 2, f"Fiyat, SMA {n} üstünde", b(C > _ort(C, n)))
        for n in (20, 50, 100, 200):
            ek(0 if n < 50 else 1 if n < 150 else 2, f"Fiyat, EMA {n} üstünde", b(C > _ema(C, n)))
        for a, c, v in ((5, 20, 0), (10, 50, 1), (20, 50, 1), (20, 100, 2), (50, 100, 2), (50, 200, 2), (75, 250, 2), (100, 200, 2)):
            ek(v, f"SMA {a}, {c} üstünde", b(_ort(C, a) > _ort(C, c)))
        for a, c, v in ((5, 20, 0), (9, 21, 0), (12, 26, 1), (20, 50, 1), (20, 100, 2), (50, 200, 2)):
            ek(v, f"EMA {a}, {c} üstünde", b(_ema(C, a) > _ema(C, c)))
        for a, c, d, v in ((12, 26, 9, 1), (5, 35, 5, 0), (8, 17, 9, 0), (24, 52, 18, 1)):
            m = _ema(C, a) - _ema(C, c)
            ek(v, f"MACD {a}-{c}-{d}, sinyal üstünde", b(m > _s(m).ewm(span=d, adjust=False).mean().values))
        for n in (7, 14, 21, 28):
            ek(0 if n < 14 else 1, f"RSI {n}, 50 üstünde", b(rsi(C, n) > 50))
        r14 = rsi(C, 14)
        ek(1, "RSI 14, 55 üstünde", b(r14 > 55))
        ek(1, "RSI 14, 60'ı geçti, 40'a inmedi", _gircik(r14 > 60, r14 < 40))
        for n, k in ((20, 2), (20, 2.5), (50, 2), (50, 1)):
            m, s = _ort(C, n), _s(C).rolling(n).std(ddof=0).values
            ek(0 if n == 20 else 1, f"Bollinger {n}-{str(k).replace('.', ',')}, üst bandı kırdı", _gircik(C > m + k * s, C < m))
        for a, c, v in ((20, 10, 0), (55, 20, 1), (100, 50, 2), (200, 100, 2), (250, 60, 2)):
            ek(v, f"{a} günün zirvesini geçti, {c} günün dibine inmedi", _gircik(C >= _en(C, a), C <= _dip(C, c)))
        for n, k, v in ((10, 3, 1), (7, 3, 0), (10, 2, 0), (14, 2, 0), (10, 4, 1), (20, 5, 1), (22, 3, 1)):
            ek(v, f"Supertrend {n}-{k}", supertrend(H, L, C, atr(H, L, C, n), k))
        ek(0, "Parabolik SAR 0,02", sar(H, L, .02, .2))
        ek(1, "Parabolik SAR 0,01", sar(H, L, .01, .1))
        t, k = (_en(H, 9) + _dip(L, 9)) / 2, (_en(H, 26) + _dip(L, 26)) / 2
        ek(1, "Ichimoku, bulutun üstünde", b(C > np.fmax(_once((t + k) / 2, 26), _once((_en(H, 52) + _dip(L, 52)) / 2, 26))))
        ek(0, "Ichimoku, Tenkan Kijun üstünde", b(t > k))
        for n in (14, 21):
            ek(0, f"Stokastik {n}, 50 üstünde", b(_ort((C - _dip(L, n)) / (_en(H, n) - _dip(L, n)) * 100, 3) > 50))
        up, dn, a14 = np.diff(H, prepend=H[0]), -np.diff(L, prepend=L[0]), atr(H, L, C, 14)
        pi = _wil(np.where((up > dn) & (up > 0), up, 0), 14) / a14 * 100
        mi = _wil(np.where((dn > up) & (dn > 0), dn, 0), 14) / a14 * 100
        adx = _wil(np.nan_to_num(abs(pi - mi) / (pi + mi) * 100), 14)
        ek(0, "DI+, DI− üstünde", b(pi > mi))
        ek(1, "DI+ üstte ve ADX 20'yi geçti", b((pi > mi) & (adx > 20)))
        ek(1, "ADX 25'i geçti, yön dönmedi", _gircik((pi > mi) & (adx > 25), pi < mi))
        tp = (H + L + C) / 3
        m = _ort(tp, 20)
        w = np.lib.stride_tricks.sliding_window_view(tp, 20) if len(tp) >= 20 else np.empty((0, 20))
        cci = (tp - m) / (.015 * np.r_[np.full(min(19, len(tp)), np.nan), np.abs(w - w.mean(1, keepdims=True)).mean(1)])
        ek(0, "CCI 20, sıfırın üstünde", b(cci > 0))
        ek(0, "CCI 20, 100'ü geçti, sıfıra inmedi", _gircik(cci > 100, cci < 0))
        for n in (21, 63, 126, 189, 252):
            ek(0 if n == 21 else 1 if n == 63 else 2, f"{n} günlük getirisi artı", b(C > _once(C, n)))
        for n in (126, 252):
            ek(2, f"{n} günde PPF'yi geçti", b(C / _once(C, n) > P_ / _once(P_, n)))
        obv = np.cumsum(np.sign(np.diff(C, prepend=C[0])) * np.nan_to_num(V))
        for n in (20, 50, 200):
            ek(0 if n == 20 else 1 if n == 50 else 2, f"OBV, {n} günlük ortalamasının üstünde", b(obv > _ort(obv, n)))
        for n, k in ((22, 3), (22, 5), (50, 6)):
            ek(1, f"Chandelier {n}-{k}", _gircik(C >= _en(C, n), C < _en(H, n) - k * atr(H, L, C, n)))
        r = C / X_
        for n in (50, 100, 200):
            ek(1 if n == 50 else 2, f"BIST100'e göre gücü, {n} günlük ortalamasının üstünde", b(r > _ort(r, n)), True)
        ek(2, "BIST100'ü 126 günde geçti", b(r > _once(r, 126)), True)
        ek(2, "BIST100 de kendisi de SMA 200 üstünde", b((X_ > _ort(X_, 200)) & (C > _ort(C, 200))), True)
        ek(2, "SMA 200 üstünde ve EMA 9, 21 üstünde", b((C > _ort(C, 200)) & (_ema(C, 9) > _ema(C, 21))))
        ek(2, "SMA 200 üstünde ve RSI 14, 50 üstünde", b((C > _ort(C, 200)) & (r14 > 50)))
        ek(2, "52 haftanın zirvesine %10'dan yakın", b(C > .9 * _en(C, 250)))
    return G


def maske(bitler):
    """0/1 dizisi → onaltılık yazı; ilk gösterge en sağdaki bit."""
    return format(sum(1 << i for i, x in enumerate(bitler) if x), "x")


# ---------------------------------------------------------------- BIST 30 ve BIST 100 listesi
AD = {"AEFES": "Anadolu Efes", "AKBNK": "Akbank", "ASELS": "Aselsan", "ASTOR": "Astor Enerji", "BIMAS": "BİM", "EKGYO": "Emlak Konut", "ENKAI": "Enka İnşaat", "EREGL": "Ereğli Demir Çelik", "FROTO": "Ford Otosan",
      "GARAN": "Garanti BBVA", "GUBRF": "Gübre Fabrikaları", "ISCTR": "İş Bankası", "KCHOL": "Koç Holding", "KRDMD": "Kardemir", "MGROS": "Migros", "PETKM": "Petkim", "PGSUS": "Pegasus", "SAHOL": "Sabancı Holding",
      "SASA": "Sasa Polyester", "SISE": "Şişecam", "TAVHL": "TAV Havalimanları", "TCELL": "Turkcell", "THYAO": "Türk Hava Yolları", "TOASO": "Tofaş", "TRALT": "Türk Altın İşletmeleri", "TRMET": "TR Anadolu Metal", "TTKOM": "Türk Telekom",
      "TUPRS": "Tüpraş", "VAKBN": "Vakıfbank", "YKBNK": "Yapı Kredi", "AGHOL": "Anadolu Grubu Holding", "AHGAZ": "Ahlatcı Doğal Gaz", "AKCNS": "Akçansa", "AKFYE": "Akfen Yenilenebilir Enerji", "AKSA": "Aksa Akrilik", "AKSEN": "Aksa Enerji",
      "ALARK": "Alarko Holding", "ALBRK": "Albaraka Türk", "ALTNY": "Altınay Savunma", "ANHYT": "Anadolu Hayat Emeklilik", "ANSGR": "Anadolu Sigorta", "ARCLK": "Arçelik", "AYGAZ": "Aygaz", "BERA": "Bera Holding", "BINHO": "1000 Yatırımlar Holding",
      "BRSAN": "Borusan Boru", "BRYAT": "Borusan Yatırım", "BTCIM": "Batıçim", "CANTE": "Çan2 Termik", "CCOLA": "Coca-Cola İçecek", "CIMSA": "Çimsa", "CVKMD": "CVK Maden", "CWENE": "CW Enerji", "DOAS": "Doğuş Otomotiv", "DOHOL": "Doğan Holding",
      "ECILC": "Eczacıbaşı İlaç", "ECZYT": "Eczacıbaşı Yatırım", "EGEEN": "Ege Endüstri", "EGGUB": "Ege Gübre", "ENERY": "Enerya Enerji", "ENJSA": "Enerjisa", "ENTRA": "IC Enterra", "EUREN": "Europen Endüstri", "FENER": "Fenerbahçe",
      "GLRMK": "Gülermak", "GLYHO": "Global Yatırım Holding", "GRSEL": "Gür-Sel Turizm", "GWIND": "Galata Wind", "HALKB": "Halkbank", "HEKTS": "Hektaş", "ISDMR": "İskenderun Demir Çelik", "ISMEN": "İş Yatırım", "KARSN": "Karsan",
      "KATMR": "Katmerciler", "KCAER": "Kocaer Çelik", "KORDS": "Kordsa", "LMKDC": "Limak Doğu Anadolu Çimento", "MAVI": "Mavi", "MPARK": "MLP Sağlık", "ODAS": "Odaş Elektrik", "OTKAR": "Otokar", "OYAKC": "OYAK Çimento", "PAHOL": "Pasifik Holding",
      "RGYAS": "Rönesans Gayrimenkul", "RYSAS": "Reysaş Lojistik", "SNGYO": "Sinpaş GYO", "SOKM": "Şok Marketler", "TABGD": "TAB Gıda", "TCKRC": "Kıraç Galvaniz", "TKFEN": "Tekfen Holding", "TRENJ": "TR Doğal Enerji", "TRGYO": "Torunlar GYO",
      "TSKB": "TSKB", "TTRAK": "Türk Traktör", "TUKAS": "Tukaş", "TURSG": "Türkiye Sigorta", "ULKER": "Ülker", "VESTL": "Vestel", "ZOREN": "Zorlu Enerji", "KONTR": "Kontrolmatik", "SOKE": "Söke Değirmencilik", 
      "MIATK": "Mia Teknoloji", "REEDR": "Reeder Teknoloji", "SMRTG": "Smart Güneş", "GESAN": "Girişim Elektrik", "YEOTK": "Yeo Teknoloji", "SKBNK": "Şekerbank", "SELEC": "Selçuk Ecza", "TMSN": "Tümosan", "BJKAS": "Beşiktaş", "GSRAY": "Galatasaray",
      "TSPOR": "Trabzonspor", "LOGO": "Logo Yazılım", "BFREN": "Bosch Fren", "KLSER": "Kaleseramik", "QUAGR": "Qua Granite", "PEKGY": "Peker GYO", "KMPUR": "Kimteks", "PSGYO": "Pasifik GYO",
      "ALFAS": "Alfa Solar", "EUPWR": "Europower Enerji", "TKNSA": "Teknosa", "ISGYO": "İş GYO", "VAKKO": "Vakko", "AVPGY": "Avrupakent GYO", "DAPGM": "DAP Gayrimenkul", "DSTKF": "Destek Finans", "GRTHO": "Grainturk Holding", "EFOR": "Efor Yatırım",
      "IEYHO": "Işıklar Enerji", "KUYAS": "Kuyaş Yatırım", "MAGEN": "Margün Enerji", "OBAMS": "Oba Makarna", "RALYH": "Ral Yatırım Holding", "SARKY": "Sarkuysan", "ZERGY": "Zeray GYO", "KTLEV": "Katılımevim", "BALSU": "Balsu Gıda", "GENIL": "Gen İlaç",
      "IZENR": "İzdemir Enerji", "TEKTU": "Tek-Art Turizm", "TUREX": "Tureks Turizm", "VSNMD": "Vişne Madencilik", "BULGS": "Bulls Girişim", "ESEN": "Esenboğa Elektrik", "MARTI": "Martı Otel", "KLRHO": "Kiler Holding", "ENDAE": "Enda Enerji"}


def uyelik(g, al):
    """Borsa İstanbul'un günlük bülteni: {kod: 30 / 100}, {kod: bültendeki ad}."""
    z = zipfile.ZipFile(io.BytesIO(al(f"https://borsaistanbul.com/data/thb/{g:%Y}/{g:%m}/thb{g:%Y%m%d}1.zip", zaman=40)))
    d = pd.read_csv(io.StringIO(z.read(z.namelist()[0]).decode("latin-1")), sep=";", skiprows=[1], dtype=str)
    d.columns = [" ".join(str(c).split()) for c in d.columns]
    d = d[d["ISLEM KODU"].astype(str).str.endswith(".E")]
    k = d["ISLEM KODU"].str[:-2]
    u = {a: 30 if x == "1" else 100 for a, x, y in zip(k, d["BIST 30 ENDEKS"], d["BIST 100 ENDEKS"]) if x == "1" or y == "1"}
    if not 28 <= sum(v == 30 for v in u.values()) <= 31 or not 95 <= len(u) <= 101:
        raise ValueError(f"beklenmeyen üyelik: {len(u)}")
    return u, dict(zip(k, d["BULTEN ADI"].fillna("")))


def _ad(kod, bulten=""):
    if kod in AD:
        return AD[kod]
    return re.sub(r"\s+", " ", " ".join(w.capitalize() for w in str(bulten).split())) or kod


# ---------------------------------------------------------------- günlük
def _getir(indir, kodlar, uzun=False):
    """{kod: temiz tablo}. indir(liste, period) → {kod: Yahoo tablosu}."""
    o = {}
    for k, d in indir(kodlar, "max" if uzun else "2y").items():
        try:
            o[k] = temizle(d)
        except Exception as e:
            print("Araştır, fiyat okunamadı:", k, type(e).__name__, e)
    return o


def yahoo(kodlar, sure):
    import yfinance as yf
    o = {}
    for i in range(0, len(kodlar), 60):
        p = kodlar[i:i + 60]
        d = yf.download(p, period=sure, auto_adjust=True, progress=False, group_by="ticker", threads=True)
        for k in p:
            try:
                x = d[k].dropna(subset=["Close"])
                if len(x):
                    x.index = pd.DatetimeIndex(x.index).tz_localize(None).normalize()
                    o[k] = x[~x.index.duplicated(keep="last")]
            except Exception:
                pass
    return o


def _hafta(s):
    return s.resample("W-FRI").last()


def oynatan(R, k, xk="XU"):
    """Son iki yılın haftalık getirileriyle: BIST100'ün payı (%), beta, BIST100 dışında kalan kısımda en çok benzeyen iki hisse, dolar ve altınla ilişki."""
    x = R[[k, xk]].dropna()
    if len(x) < 40:
        return None
    c, b = float(x.corr().iloc[0, 1]), float(np.polyfit(x[xk], x[k], 1)[0])
    return {"r2": round(max(0.0, c) ** 2 * 100), "b": round(b, 2)}


def uret(gun, bugun, C, xu, usd, ppf, uye, sartlar, eski, idx=None, indir=yahoo, klasor=None):
    """gun: veri günü; C: motorun düzeltilmiş kapanışları (gün × hisse, 2 yıl); xu, usd: BIST100 ve dolar/TL; ppf(a, b): iki gün arası net PPF getirisi
    (o akşam yoksa idx: data.json'daki son endeks); uye(gun): uyelik() sonucu ya da hata; sartlar(kod): İvme'nin alım şartları.
    Döner: (arastir.json içeriği, kaynak durumu)."""
    global KLASOR
    KLASOR = klasor or KLASOR
    eski, notlar, ppf_ = eski or {}, [], ppf

    def ppf(a, b):
        x = ppf_(a, b)
        if x is None and idx:                                                # EVDS o akşam yanıt vermediyse son bilinen endeks, son günün faiziyle uzatılır
            v, t0 = idx["v"], pd.Timestamp(idx["from"])
            al = lambda t: v[max(0, min((t - t0).days, len(v) - 1))] * (v[-1] / v[-31]) ** (max(0, (t - t0).days - len(v) + 1) / 30)
            x = (al(pd.Timestamp(b)) / al(pd.Timestamp(a)) - 1) * .825
        return x
    T = _json(yol(0))
    if not T:
        raise RuntimeError("seri/000.json yok")
    ix, E = takvim_oku(T["t0"], T["g"]), pd.Timestamp(T["e"])
    # ---- liste: bülten her akşam okunur; okunamazsa eskisi
    yer = dict(eski.get("yer") or {})                                        # {kod: dosya numarası}
    U, liste_gun = {k: v["b"] for k, v in (eski.get("v") or {}).items() if v.get("b")}, eski.get("liste")
    adlar = {k: v["ad"] for k, v in (eski.get("v") or {}).items()}
    if liste_gun != gun.date().isoformat():
        try:
            U, bad = uye(gun.date())
            liste_gun = gun.date().isoformat()
            adlar.update({k: _ad(k, bad.get(k, "")) for k in U})
        except Exception as e:
            notlar.append(f"liste: {type(e).__name__}: {e}"[:80])
    if not U:
        raise RuntimeError("BIST 100 listesi yok; " + "; ".join(notlar))
    # ---- listeye yeni giren hisse: geçmişi indir, boş dosyaya yaz; boş yoksa listeden en erken çıkanın yerine
    yeni = [k for k in U if k not in yer]
    if yeni:
        G = _getir(indir, [k + ".IS" for k in yeni[:20]], uzun=True)
        cikan = dict(eski.get("cikan") or {})
        for k in yeni[:20]:
            try:
                s = seri_yaz(k, G[k + ".IS"], ix)
                bos = [n for n in range(2, YUVA) if n not in yer.values()]
                if not bos:
                    at = min((x for x in yer if x not in U), key=lambda x: cikan.get(x, "9"))                    # tarihi yoksa bugün çıkmıştır
                    bos = [yer.pop(at)]
                _kaydet(yol(bos[0]), s)
                yer[k] = bos[0]
                notlar.append(f"{k} eklendi")
            except Exception as e:
                notlar.append(f"{k}: {type(e).__name__}: {e}"[:80])
    kodlar = [k for k in dict.fromkeys([*U, *yer]) if k in C.columns]
    # ---- dosyaların son gününden sonraki günler
    gunler = C.index[C.index > E]
    D = _getir(indir, [k + ".IS" for k in kodlar] + ["XU100.IS", "GC=F"])
    son = {"e": T["e"], "g": [g.date().isoformat() for g in gunler], "n": [round(math.log(1 + (ppf(E, g) or 0)) * 1e5) for g in gunler], "s": {}}

    def ekle(ad, c, d, gs, e):
        """c: kapanış serisi; d: en yüksek ve en düşük için Yahoo tablosu."""
        c0 = float(c.asof(e))
        if not c0 > 0:
            raise ValueError("son günün kapanışı yok")
        v = c.reindex(c.index.union(gs)).ffill().reindex(gs)
        L = np.round(np.log(v.values / c0) * 1e4).astype(int)
        h, l = (d[a].reindex(gs) / d.C.reindex(gs) for a in "HL") if d is not None and len(d) else (pd.Series(np.nan, gs), pd.Series(np.nan, gs))
        return [[int(x) for x in L], aralik_yaz(np.fmax(h.fillna(1).values, 1), np.fmin(l.fillna(1).values, 1), np.ones(len(gs))) if len(gs) else ""]
    for k in kodlar:
        try:
            son["s"][k] = ekle(k, C[k].dropna(), D.get(k + ".IS"), gunler, E)
        except Exception as e:
            notlar.append(f"{k}: {e}"[:60])
    son["s"]["XU"] = ekle("XU", xu.dropna(), D.get("XU100.IS"), gunler, E)
    A = _json(yol(1))
    EO = pd.Timestamp(A["e"])
    o = D.get("GC=F")
    if o is not None and len(o):
        o = o[(o.index.dayofweek < 5) & (o.index < pd.Timestamp(bugun))]                       # ABD piyasası akşam açık: yalnız bitmiş günler
        og = o.index[o.index > EO]
        son["og"], son["s"]["ONS"] = [g.date().isoformat() for g in og], ekle("ONS", o.C, o, og, EO)
        u = usd.dropna()
        u0 = float(u.asof(EO))
        son["s"]["USD"] = [[int(round(math.log(float(u.asof(g)) / u0) * 1e4)) for g in og], ""]
        on = _json("altin_kural.json", {}).get("gun") or {}
        faiz = [on[g][3] for g in sorted(on) if on[g][3] is not None] if on else []
        yillik = (faiz[-1] if faiz else A.get("son_faiz", 4.0)) / 100
        son["on"] = [round(math.log(1 + yillik) * (g - EO).days / 365.25 * 1e5) for g in og]
    else:
        es = _json(os.path.join(KLASOR, "son.json"), {})
        if es.get("og") is not None and es.get("e") == T["e"]:
            son.update({"og": es["og"], "on": es["on"]})
            son["s"].update({k: es["s"][k] for k in ("ONS", "USD") if k in es["s"]})
        notlar.append("ons fiyatı gelmedi")
    _kaydet(os.path.join(KLASOR, "son.json"), son)
    # ---- göstergeler
    adg, V, R = None, {}, {}
    hz = [gun - pd.Timedelta(days=7 * i) for i in range(25, -1, -1)]
    pp = pd.Series({g: 1 + (ppf(C.index[0], g) or 0) for g in C.index})

    def say(kod, c, d, X=None, P=None):
        nonlocal adg
        i = c.index
        h, l = (d[a].reindex(i) / d.C.reindex(i) * c for a in "HL") if d is not None and len(d) else (c, c)
        v = d.V.reindex(i) if d is not None and len(d) else pd.Series(0.0, i)
        G = gostergeler(np.fmax(h.fillna(c).values, c.values), np.fmin(l.fillna(c).values, c.values), c.values, v.fillna(0).values, X, P)
        if adg is None:
            adg = [[a, vd, int(hs)] for a, vd, hs, _ in G]
        S = np.array([g[3] for g in G])
        kul = np.array([X is not None or not g[2] for g in G])
        y = [int(i.searchsorted(g, side="right")) - 1 for g in hz]
        return maske(S[:, -1] & kul), [int(round(S[kul, j].mean() * 100)) if j >= 0 else None for j in y]
    xc = xu.reindex(C.index).ffill()
    for k in kodlar:
        c = C[k].dropna()
        if len(c) < 60 or c.index[-1] < C.index[-10]:
            continue
        m, w = say(k, c, D.get(k + ".IS"), xc.reindex(c.index).values, pp.reindex(c.index).values)
        R[k] = np.log(_hafta(c)).diff()
        V[k] = {"ad": adlar.get(k) or _ad(k), "b": U.get(k, 0), "p": round(float(c.iloc[-1]), 4 if c.iloc[-1] < 1 else 2), "d": round(float(c.iloc[-1] / c.iloc[-2] - 1) * 100, 2), "n": len(c), "m": m, "w": w}
        try:
            s = sartlar(k)
            if s:
                V[k]["iv"] = s
        except Exception:
            pass
    xd = D.get("XU100.IS")
    c = xu.dropna()
    m, w = say("XU", c, xd, None, pp.reindex(c.index).ffill().bfill().values)
    V["XU"] = {"ad": "BIST100", "p": round(float(c.iloc[-1]), 2), "d": round(float(c.iloc[-1] / c.iloc[-2] - 1) * 100, 2), "n": len(c), "m": m, "w": w}
    if o is not None and len(o) > 260:
        us = _s(1.0, o.index)
        m, w = say("ONS", o.C, o, None, us.values)
        V["ONS"] = {"ad": "Ons altın", "p": round(float(o.C.iloc[-1]), 1), "d": round(float(o.C.iloc[-1] / o.C.iloc[-2] - 1) * 100, 2), "n": len(o), "m": m, "w": w, "t": o.index[-1].date().isoformat()}
        u = usd.dropna().reindex(usd.dropna().index.union(o.index)).ffill().reindex(o.index)
        g = o.copy()
        for a in "OHLC":
            g[a] = o[a] * u / 31.1035
        g = g.dropna(subset=["C"])
        m, w = say("GRAM", g.C, g, None, pp.reindex(pp.index.union(g.index)).ffill().bfill().reindex(g.index).values)
        V["GRAM"] = {"ad": "Gram altın", "p": round(float(g.C.iloc[-1]), 1), "d": round(float(g.C.iloc[-1] / g.C.iloc[-2] - 1) * 100, 2), "n": len(g), "m": m, "w": w, "t": g.index[-1].date().isoformat()}
    else:
        V.update({k: (eski.get("v") or {})[k] for k in ("ONS", "GRAM") if k in (eski.get("v") or {})})
    # ---- fiyatı ne oynatıyor: son iki yılın haftalık getirileri
    R["XU"], R["USD"] = np.log(_hafta(xc.dropna())).diff(), np.log(_hafta(usd.dropna())).diff()
    if o is not None and len(o):
        R["ONS"] = np.log(_hafta(o.C)).diff()
    R = pd.DataFrame(R).iloc[-104:]
    kalan = {}
    for k in V:
        if k in R.columns and k not in ("XU", "ONS"):
            x = oynatan(R, k)
            if x:
                V[k]["x"] = x
                kalan[k] = R[k] - x["b"] * R["XU"]
    K = pd.DataFrame(kalan).corr(min_periods=40)
    for k in kalan:
        z = K[k].drop(k).dropna().sort_values(ascending=False)
        V[k]["x"]["es"] = [[a, round(float(q), 2)] for a, q in z.head(3).items() if q >= 0.25]
        for a, b in (("USD", "usd"), ("ONS", "ons")):
            if a in R.columns:
                q = kalan[k].corr(R[a], min_periods=40)
                V[k]["x"][b] = None if q != q else round(float(q), 2)
    # ---- 130 günü bulunca dosyalara işle
    if len(gunler) >= ISLE:
        try:
            isle(T, ix, A, son, yer)
            notlar.append(f"seriler {gun.date()} gününe kadar işlendi")
        except Exception as e:
            notlar.append(f"işleme: {type(e).__name__}: {e}"[:80])
    ck = {**{k: v for k, v in (eski.get("cikan") or {}).items() if k not in U}, **{k: gun.date().isoformat() for k in yer if k not in U and k not in (eski.get("cikan") or {})}}
    durum = {"ok": len(V) > 90 and "ONS" in V, "msg": "; ".join(notlar)[:160] or None, "date": gun.date().isoformat(), "n": len(V)}
    return {"t": gun.date().isoformat(), "liste": liste_gun, "g": adg, "yer": yer, "cikan": ck, "v": V}, durum


def isle(T, ix, A, son, yer):
    """son.json'daki günleri uzun dosyalara ekler; dosyaların son günü bugün olur."""
    yeni = pd.DatetimeIndex(son["g"])
    tak = ix.append(yeni)
    dosya = {}                                                               # önce hepsi hazırlanır, sonra birlikte yazılır
    for k, n in [("XU", 0)] + sorted(yer.items(), key=lambda x: x[1]):
        s, ek = T["xu"] if n == 0 else _json(yol(n)), son["s"].get(k)
        if not ek or (n and s.get("k") != k):
            if n:
                yer.pop(k)                                                   # bu dönemde fiyatı yoktu: yarın geçmişi baştan indirilir
                continue
            raise ValueError("BIST100 günleri eksik")
        L = np.concatenate([kapanis_oku(s["l0"], s["c"]), np.array(ek[0], dtype=np.int64)])
        L = L - L[-1]
        s.update({"l0": int(L[0]), "c": kapanis_yaz(L), "h": s["h"] + ek[1]})
        if n:
            dosya[yol(n)] = s
    T["n"]["g"] = (T["n"].get("g") or []) + [[(g - pd.Timestamp(T["n"]["t0"])).days, T["n"]["son"] + x] for g, x in zip(yeni, son["n"])][::21] + [[(yeni[-1] - pd.Timestamp(T["n"]["t0"])).days, T["n"]["son"] + son["n"][-1]]]
    T["n"]["son"] += son["n"][-1]
    T.update({"e": son["g"][-1], "g": takvim_yaz(tak)})
    if son.get("og"):
        oy = pd.DatetimeIndex(son["og"])
        for a, k in (("ons", "ONS"), ("usd", "USD")):
            L = np.concatenate([kapanis_oku(A[a]["l0"], A[a]["c"]), np.array(son["s"][k][0], dtype=np.int64)])
            L = L - L[-1]
            A[a].update({"l0": int(L[0]), "c": kapanis_yaz(L)})
            if "h" in A[a]:
                A[a]["h"] += son["s"][k][1]
        A["n"]["g"] = A["n"]["g"] + [[(oy[-1] - pd.Timestamp(A["n"]["t0"])).days, A["n"]["son"] + son["on"][-1]]]
        A["n"]["son"] += son["on"][-1]
        A.update({"g": A["g"] + takvim_yaz(pd.DatetimeIndex([pd.Timestamp(A["e"])]).append(oy)), "e": son["og"][-1]})
        dosya[yol(1)] = A
    dosya[yol(0)] = T
    dosya[os.path.join(KLASOR, "son.json")] = {"e": T["e"], "g": [], "n": [], "og": [], "on": [], "s": {k: [[], ""] for k in son["s"]}}
    for y, v in dosya.items():
        _kaydet(y, v)
