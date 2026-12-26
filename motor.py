"""BIST Momentum motoru (sürüm 4).

Her iş günü akşamı GitHub Actions tarafından çalıştırılır. Yahoo Finance'ten gün sonu verilerini,
TCMB EVDS'ten mevduat faizi ve sağlama verilerini, Borsa İstanbul'dan pazar ve tedbir durumunu,
KAP'tan VBTS tedbir duyurularını, TCMB'den enflasyonu alır; sistem kurallarını uygular ve sonucu
uygulamanın okuduğu data.json dosyasına yazar.

Kurallar
- Evren: son 60 günlük ortalama TL işlem hacminde ilk 200 VE piyasa değerinde ilk 300 hisse,
  en az 1 yıllık geçmiş, sadece Yıldız Pazar ve Ana Pazar (Alt Pazar ve Yakın İzleme Pazarı hariç)
- Tedbir: brüt takas ve üstü (emir paketi, tek fiyat, internet emir yasağı) olan hisse yeni alıma girmez;
  elde varsa zorla satılmaz. Sadece açığa satış/kredili işlem yasağı varsa uyarı verilir.
- Piyasa şartı: ay sonunda XU100 > SMA200
- Erken giriş: ay sonunda şart yoksa ve XU100 ay içinde SMA200 üstünde kapanırsa, o günün listesiyle alım
- Hisse şartları: kapanış > SMA200, EMA9 > EMA21, son 60 günde ±%9,5 hareketli gün <= 1,
  12-1 aylık getiri > aynı dönemde PPF'nin net getirisi
- Kâr şartı (26 Aralık 2026'da eklendi, bilanco.py): son bilançosunda çeyrek kârı, enflasyon düşülünce, geçen yılın aynı
  çeyreğinin altındaysa hisse rapordan sonraki 42 işlem akşamı (yaklaşık 60 gün) alınmaz; elde varsa ertesi gün satılır
- Sıralama: 12-1 momentum = kapanış[t-21] / kapanış[t-252] - 1, ilk 10 hisse
- Günlük çıkış: EMA9 < EMA21 ya da kâr şartının bozulması
- Tavan: ay sonunda listede kalan bir hisse portföyün %15'ini aşarsa %10'a indirilir
- Satış: ertesi gün önceki kapanışın %0,5 üstüne limitli emir; dolmazsa kapanışa yakın piyasa emri
- Boştaki para: altın fonunun 12 aylık net getirisi (ücret ve stopaj sonrası) PPF'nin 12 aylık net
  getirisini en az 5 puan geçerse altına geçilir, 5 puan geride kalırsa PPF'ye dönülür, arada kalırsa yer değişmez
- Gölge: golge.py dört kural takımını (bu kurallar, kâr şartı olmayan eski kural, 3 kat önlemi, en iyi model) parasız yürütür; karara etkisi yoktur

Bu bir hesaplama aracıdır, yatırım tavsiyesi değildir.
"""
import gzip
import html as html_mod
import io
import json
import math
import os
import re
import sys
import time
import urllib.request
import zipfile
from datetime import date, datetime, timedelta, timezone

import numpy as np
import pandas as pd
import yfinance as yf
import kiyas
import konut
import nabiz
import ongoru
import altin_arac
import altin_kural
import donem
import ogren
import fiyat_yedek
import hafta
import golge
import uyari
import grafik
import sektor_beklenti
import beklenti
import tahmin
import mercek
import arastir
import kimlik
import sirket
import bilanco
import duzen
import kriz
from yfinance import EquityQuery

HISSE_SAYISI = 10
YEDEK_SAYISI = 5
KAR_ILK = "2026-12-25"      # kâr şartının uygulandığı ilk akşam; daha eski bilançonun satışı gecikmiş sayılmasın
SIRALI_LISTE = 40          # uygulamaya gönderilen sıralı aday sayısı (PPF eşiği uygulamada da uygulanabilsin diye)
TAVAN_ESIK = 0.095
TAVAN_PENCERE = 60
TAVAN_EN_FAZLA = 1
BOLUNME_ESIK = 0.11        # ±%10 fiyat limiti varken bundan büyük günlük fark bedelsiz/bölünme demektir
CIKTI = "data.json"
ADET_DOSYASI = "hisse_adet.json"
BILGI_DOSYASI = "borsa_bilgi.json"
SONFIYAT_DOSYASI = "sonfiyat.json"
TR = timezone(timedelta(hours=3))
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
VARSAYILAN_AYAR = {
    "ppfCode": "ZP8", "goldCodes": ["ZGOLD", "GLDTR"], "ppfFeePct": 1.0, "ppfSpreadPct": 7.0, "ppfTlrefSpreadPct": 0.0, "stopajPct": 17.5,
    "costPct": 0.2, "shadowStart": "2026-12-31",
    "universeTurnover": 200, "universeMcap": 300, "segments": ["Z", "N"], "tedbirMinLevel": 2,
    "capPct": 15.0, "trimToPct": 10.0, "sellLimitPct": 0.5,
    "goldFeePct": 0.35, "goldStopajPct": 17.5, "idleMarginPts": 5.0,
    "idleStart": {"date": "2026-09-30", "pick": "PPF"},
    "realRateRule": True, "realRateThresholdPct": 0.0,
    "karRule": True,
}
TEDBIR_ADI = {1: "Açığa satış ve kredili işlem yasağı", 2: "Brüt takas", 3: "Emir paketi", 4: "Tek fiyat",
              5: "İnternet emir yasağı"}
PAZAR_ADI = {"Z": "Yıldız Pazar", "N": "Ana Pazar", "T": "Alt Pazar", "W": "Yakın İzleme Pazarı",
             "S": "Piyasa Öncesi İşlem Platformu"}

# Borsa İstanbul'un tam gün kapalı olduğu günler (hafta içi). 2027 listesi, Borsa İstanbul'un 22 Aralık 2026'da duyurduğu
# tabloyla aynı (24 Aralık 2026'da bakıldı). Aynı liste app.js'te de var.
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


def json_oku(yol, varsayilan):
    try:
        with open(yol, encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return varsayilan


def json_yaz(yol, veri):
    with open(yol, "w", encoding="utf-8") as f:
        json.dump(veri, f, ensure_ascii=False, separators=(",", ":"), default=json_cevir)


def ayarlari_oku():
    ayar = json.loads(json.dumps(VARSAYILAN_AYAR))
    ayar.update(json_oku("config.json", {}))
    ayar["ppfCode"] = str(ayar["ppfCode"]).upper()
    ayar["goldCodes"] = [str(x).upper() for x in ayar["goldCodes"]]
    return ayar


# ---------------------------------------------------------------- fiyat adımı ve limit
def fiyat_adimi(p):
    """Borsa İstanbul pay piyasası fiyat adımları (Pay Piyasası Prosedürü, Tablo-7)."""
    for ust, adim in ((20, 0.01), (50, 0.02), (100, 0.05), (250, 0.10), (500, 0.25), (1000, 0.50), (2500, 1.00)):
        if p < ust:
            return adim
    return 2.50


def limit_fiyat(kapanis, pay_pct=0.5):
    """Önceki kapanışın %pay_pct üstü, fiyat adımına yukarı yuvarlanmış."""
    x = kapanis * (1 + pay_pct / 100)
    a = fiyat_adimi(x)
    return round(math.ceil(round(x / a, 6)) * a, 2)


# ---------------------------------------------------------------- internet
def http_al(url, veri=None, basliklar=None, zaman=40):
    h = {"User-Agent": UA, "Accept-Encoding": "gzip", "Accept-Language": "tr-TR,tr;q=0.9"}
    h.update(basliklar or {})
    req = urllib.request.Request(url, data=veri, headers=h, method="POST" if veri is not None else "GET")
    with urllib.request.urlopen(req, timeout=zaman) as r:
        b = r.read()
        if (r.headers.get("Content-Encoding") or "").lower() == "gzip":
            b = gzip.decompress(b)
        return b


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
    yedek = json_oku("semboller.json", None)
    if yedek:
        print("Yahoo listesi yerine kayıtlı liste kullanılıyor:", len(yedek), "hisse")
        return yedek
    raise RuntimeError("Hisse listesi alınamadı ve kayıtlı liste (semboller.json) yok")


TEMETTU = {}               # hisse -> {gün: brüt TL/pay}; indir() doldurur
BOLUNME = {}               # hisse -> {gün: bir pay kaç pay oldu}; Yahoo'nun bölünme kaydı, indir() doldurur


def indir(semboller, period="2y"):
    kapanis, hacim, yuksek, acilis = {}, {}, {}, {}
    for i in range(0, len(semboller), 100):
        parca = semboller[i:i + 100]
        for _ in range(3):
            try:
                d = yf.download(parca, period=period, auto_adjust=True, actions=True, progress=False,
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
                    yuksek[kod] = x.High
                    acilis[kod] = x.Open
                    if "Dividends" in x.columns:
                        t = x.Dividends
                        TEMETTU[kod] = {g.date().isoformat(): round(float(a), 4) for g, a in t[t > 0].items()}
                    if "Stock Splits" in x.columns:
                        b = x["Stock Splits"]
                        BOLUNME[kod] = {g.date().isoformat(): round(float(a), 4) for g, a in b[b > 0].items()}
            except Exception:
                pass
    return pd.DataFrame(kapanis), pd.DataFrame(hacim), pd.DataFrame(yuksek), pd.DataFrame(acilis)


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


OZ_TUR = {"03": "bedelsiz", "01": "bedelli"}     # bültendeki özsermaye işareti; ikisi aynı gün olursa «ikisi». 06 temettüdür, ayrı izlenir


def ozsermaye_kaydi(bilgi, gun, en_fazla=12, sakla=110):
    """Resmi bültendeki bedelsiz (03) ve bedelli (01) işaretleri: bilgi["ozs"] = {bas, son, gun: {gün: {kod: [işaret, ham fiyat oranı, kesin oran]}}}.
    Okunamayan gün sonraki çalışmada yeniden denenir. Kesin oran Yahoo'nun bölünme kaydından gelir ve bir kez bulununca saklanır."""
    oz = bilgi.setdefault("ozs", {"bas": None, "son": None, "gun": {}})
    g, bekleyen = pd.Timestamp(gun).date(), []
    while len(bekleyen) < en_fazla and (oz["son"] is None or g.isoformat() > oz["son"]):
        if is_gunu(g):
            bekleyen.append(g)
        g -= timedelta(days=1)
    for g in reversed(bekleyen):
        try:
            b = bulten_oku(g)
        except Exception:
            if (pd.Timestamp(gun).date() - g).days > 4:                       # eski günün bülteni yoksa bekleme, geç
                continue
            break
        x = {k: [r.oz, r2(r.once / r.c, 3) if r.once and r.once == r.once else None, None]
             for k, r in b[b.oz.isin(["01", "03", "01&03", "03&01"])].iterrows()}
        if x:
            oz["gun"][g.isoformat()] = x
        oz["bas"], oz["son"] = oz["bas"] or g.isoformat(), g.isoformat()
    sinir = (pd.Timestamp(gun).date() - timedelta(days=sakla)).isoformat()
    oz["gun"] = {t: x for t, x in sorted(oz["gun"].items()) if t >= sinir}
    if oz["bas"] and oz["bas"] < sinir:
        oz["bas"] = sinir
    for t, X in oz["gun"].items():
        for k, x in X.items():
            if x[2] is None and "03" in x[0]:
                y = BOLUNME.get(k) or {}
                yakin = sorted((abs((date.fromisoformat(d) - date.fromisoformat(t)).days), r) for d, r in y.items())
                if yakin and yakin[0][0] <= 3:
                    x[2] = yakin[0][1]
    return oz


def bolunme_cikti(ham_c, oz, gun_sayisi=60):
    """Uygulamaya giden bedelsiz ve bedelli olayları. Gün ve tür resmi bültenden, oran Yahoo'nun bölünme kaydından; orada yoksa
    fiyat farkından yaklaşık (yak). Bültenin kapsamadığı günlerde önceki yöntem geçerli: kayıt ya da limiti aşan fiyat farkı."""
    sinir, out = ham_c.index[-min(gun_sayisi, len(ham_c))].date().isoformat(), {}
    bas, son = oz.get("bas") or "9999", oz.get("son") or ""
    for g, X in oz.get("gun", {}).items():
        for k, (hal, fark, kesin) in X.items():
            if g < sinir or k not in ham_c.columns:
                continue
            e = {"code": k, "date": g, "tur": OZ_TUR.get(hal, "ikisi"), "fark": fark}
            if "03" in hal and (kesin or fark):
                e["ratio"] = kesin or fark
                if not kesin:
                    e["yak"] = True
            out[k, g] = e
    for k, X in BOLUNME.items():
        for g, r in X.items():
            if g >= sinir and not bas <= g <= son and k in ham_c.columns:
                out.setdefault((k, g), {"code": k, "date": g, "tur": "bedelsiz", "ratio": r})
    for e in bolunme_olaylari(ham_c, gun_sayisi):
        if not bas <= e["date"] <= son and not any(k == e["code"] and abs((date.fromisoformat(g) - date.fromisoformat(e["date"])).days) <= 4 for k, g in out):
            out[e["code"], e["date"]] = {**e, "tur": "bedelsiz", "yak": True}
    return sorted(out.values(), key=lambda e: (e["date"], e["code"]), reverse=True)


def temettu_olaylari(gun, gun_sayisi=75):
    """Son haftalarda temettü (nakit kâr payı) veren hisseler: hisse başına brüt TL."""
    bas = (pd.Timestamp(gun) - pd.Timedelta(days=gun_sayisi)).date().isoformat()
    return sorted(({"code": k, "date": g, "amount": a} for k, t in TEMETTU.items() for g, a in t.items() if g >= bas), key=lambda x: (x["date"], x["code"]), reverse=True)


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


# ---------------------------------------------------------------- pay adedi ve piyasa değeri
def hisse_adetleri(kodlar, tum_olaylar, bugun, en_fazla=60, sure_siniri=100):
    """Pay adetleri Yahoo'dan alınır ve hisse_adet.json'da saklanır; her çalıştırmada en eski 60 tanesi tazelenir.
    Yahoo'nun adedi bedelsizden önceki tarihli kalmışsa, sonrasındaki fiyat sıçramasının oranıyla düzeltilir."""
    onbellek = json_oku(ADET_DOSYASI, {})
    olay_kod = {}
    for e in tum_olaylar:
        olay_kod.setdefault(e["code"], []).append(e)
    sinir60 = (bugun - timedelta(days=60)).isoformat()
    eksik = [k for k in kodlar if k not in onbellek]
    olayli = [k for k in kodlar if k in onbellek and any(e["date"] > onbellek[k].get("t", "") and e["date"] >= sinir60
                                                          and onbellek[k].get("f", "") < e["date"] for e in olay_kod.get(k, []))]
    eski = sorted([k for k in kodlar if k in onbellek], key=lambda k: onbellek[k].get("f", ""))
    sira = list(dict.fromkeys(eksik + olayli + eski))[:en_fazla]
    t0, yeni, hata = time.time(), 0, 0
    for kod in sira:
        if time.time() - t0 > sure_siniri:
            break
        try:
            tk = yf.Ticker(kod + ".IS")
            s = tk.get_shares_full(start="2020-01-01")
            if s is not None and len(s):
                s = s[~s.index.duplicated(keep="last")].sort_index()
                n, t = float(s.iloc[-1]), s.index[-1].date().isoformat()
            else:
                n = float(tk.fast_info.get("shares") or 0)
                t = bugun.isoformat()
            if n > 0:
                onbellek[kod] = {"n": int(n), "t": t, "f": bugun.isoformat()}
                yeni += 1
            else:
                hata += 1
        except Exception:
            hata += 1
        time.sleep(0.2)
    if yeni:
        json_yaz(ADET_DOSYASI, onbellek)
    etkin = {}
    for k, v in onbellek.items():
        n = float(v["n"])
        for e in olay_kod.get(k, []):
            if e["date"] > v.get("t", "") and e.get("ratio"):
                n *= float(e["ratio"])
        etkin[k] = n
    return etkin, {"refreshed": yeni, "failed": hata, "cached": len(onbellek)}


# ---------------------------------------------------------------- Borsa İstanbul: pazar, brüt takas, tek fiyat
def thm_oku(simdi):
    """Borsa İstanbul'un günlük pay parametre dosyası (thm). Sabah 08:00 civarı o günün değerleriyle yayınlanır."""
    d = simdi.date()
    if simdi.hour * 60 + simdi.minute < 8 * 60 + 15:
        d -= timedelta(days=1)
    son_hata = None
    for _ in range(9):
        if is_gunu(d):
            url = f"https://borsaistanbul.com/data/thm/{d:%Y}/{d:%m}/thm{d:%Y%m%d}1.zip"
            try:
                b = http_al(url, zaman=40)
                z = zipfile.ZipFile(io.BytesIO(b))
                s = z.read(z.namelist()[0]).decode("utf-8-sig", "replace")
                df = pd.read_csv(io.StringIO(s), sep=";", skiprows=[1], dtype=str)
                df.columns = [" ".join(str(c).split()) for c in df.columns]
                kod_s = [c for c in df.columns if c.startswith("ISLEM KODU")][0]
                pazar_s = [c for c in df.columns if c.startswith("PAZAR")][0]
                e = df[df[kod_s].astype(str).str.endswith(".E")]
                seg, bt, tf = {}, [], []
                for _, x in e.iterrows():
                    k = str(x[kod_s])[:-2]
                    seg[k] = str(x[pazar_s]).strip()
                    if str(x.get("BRUT TAKAS", "0")).strip() == "1":
                        bt.append(k)
                    if str(x.get("ISLEM YONTEMI", "")).strip() == "TF":
                        tf.append(k)
                n_z = sum(1 for v in seg.values() if v == "Z")
                n_n = sum(1 for v in seg.values() if v == "N")
                if len(seg) < 400 or n_z < 80 or n_n < 200:
                    raise ValueError(f"beklenmeyen içerik ({len(seg)} pay, Z={n_z}, N={n_n})")
                return {"date": d.isoformat(), "src": "thm", "seg": seg, "bt": sorted(bt), "tf": sorted(tf)}, None
            except Exception as ex:
                son_hata = f"{type(ex).__name__}: {ex}"[:160]
        d -= timedelta(days=1)
    return None, son_hata


def endeks_dosyasi_oku():
    """Yedek: endeks bileşenleri dosyası. BIST Yıldız = Yıldız Pazar, BIST Ana = Ana Pazar."""
    try:
        b = http_al("https://www.borsaistanbul.com/datum/hisse_endeks_ds.csv", zaman=40)
        df = pd.read_csv(io.StringIO(b.decode("utf-8-sig", "replace")), sep=";", skiprows=[1], dtype=str)
        df.columns = ["kod", "ad", "endeks", "endeks_ad", "en", "tarih"][:len(df.columns)]
        seg = {}
        for _, x in df[df.endeks.isin(["XYLDZ", "XBANA"])].iterrows():
            seg[str(x.kod).replace(".E", "")] = "Z" if x.endeks == "XYLDZ" else "N"
        if sum(1 for v in seg.values() if v == "Z") < 80 or len(seg) < 300:
            raise ValueError("beklenmeyen içerik")
        tarih = str(df.tarih.iloc[0]) if "tarih" in df.columns else ""
        try:
            tarih = datetime.strptime(tarih, "%d/%m/%Y").date().isoformat()
        except ValueError:
            tarih = date.today().isoformat()
        return {"date": tarih, "src": "endeks", "seg": seg, "bt": [], "tf": []}, None
    except Exception as ex:
        return None, f"{type(ex).__name__}: {ex}"[:160]


# ---------------------------------------------------------------- KAP: VBTS tedbirleri
KAP_BIST_OID = "4028e4a14bcf2a06014be4d7e6e256b6"   # Borsa İstanbul A.Ş.'nin KAP üye kimliği
KAP_BASLIK = {"Origin": "https://www.kap.org.tr", "Referer": "https://www.kap.org.tr/tr/bildirim-sorgu",
              "Accept": "application/json, text/plain, */*", "Content-Type": "application/json"}


def kap_bildirimleri(bas, son):
    govde = {"fromDate": bas.isoformat(), "toDate": son.isoformat(), "memberType": "", "mkkMemberOidList": [KAP_BIST_OID],
             "inactiveMkkMemberOidList": [], "disclosureClass": "", "subjectList": [], "isLate": "", "mainSector": "",
             "sector": "", "subSector": "", "marketOid": "", "index": "", "bdkReview": "", "bdkMemberOidList": [],
             "year": "", "term": "", "ruleType": "", "period": "", "fromSrc": False, "srcCategory": "",
             "disclosureIndexList": []}
    b = http_al("https://www.kap.org.tr/tr/api/disclosure/members/byCriteria", veri=json.dumps(govde).encode(),
                basliklar=KAP_BASLIK, zaman=60)
    js = json.loads(b.decode("utf-8"))
    if not isinstance(js, list):
        raise ValueError("KAP beklenmeyen yanıt verdi")
    return js


def kap_metin(idx):
    b = http_al(f"https://www.kap.org.tr/tr/Bildirim/{idx}", basliklar={"Accept": "text/html"}, zaman=40)
    t = b.decode("utf-8", "replace")
    t = re.sub(r"<script.*?</script>", " ", t, flags=re.S)
    t = html_mod.unescape(re.sub(r"<[^>]+>", " ", t))
    return re.sub(r"\s+", " ", t)


def vbts_ayristir(metin):
    """VBTS duyurusundaki her tedbir cümlesinden hisse kodlarını, seviyeyi ve tarih aralığını çıkarır."""
    kayitlar = []
    for m in re.finditer(r"\(VBTS\) kapsamında", metin):
        parca = metin[m.end():m.end() + 900]
        son = re.search(r"(görecektir|uygulanacaktır|edilemeyecektir|edilecektir|kaldırılmıştır|kaldırılacaktır|"
                        r"uygulanmayacaktır|getirilmiştir|başlanacaktır)\.", parca)
        cumle = parca[:son.end()] if son else re.split(r" Not: | İlgili payda", parca)[0][:400]
        kodlar = re.findall(r"\b([A-Z0-9]{3,6})\.E\b", cumle)
        tarihler = re.findall(r"(\d{2})/(\d{2})/(\d{4})", cumle)
        if not kodlar or not tarihler:
            continue
        ts = [f"{y}-{a}-{g}" for g, a, y in tarihler]
        k = cumle.lower().replace("İ", "i")
        if "kaldır" in k:
            lv = 0
        elif "emir iletim kanal" in k or "internet" in k:
            lv = 5
        elif "tek fiyat" in k:
            lv = 4
        elif "emir paketi" in k:
            lv = 3
        elif "brüt takas" in k:
            lv = 2
        elif "açığa satış" in k or "kredili" in k:
            lv = 1
        else:
            lv = None
        kayitlar.append({"codes": sorted(set(kodlar)), "lv": lv, "bas": ts[0], "bit": ts[1] if len(ts) > 1 else None,
                         "metin": cumle[:300]})
    return kayitlar


def kap_tedbirleri(bilgi, bugun, sure_siniri=90, en_fazla=60):
    """Son 45 günün VBTS ve Yakın İzleme Pazarı duyurularını KAP'tan okur; okunanları borsa_bilgi.json'da saklar."""
    kap = bilgi.setdefault("kap", {})
    kayit = kap.setdefault("kayit", {})
    yip = kap.setdefault("yip", {})
    try:
        rows = kap_bildirimleri(bugun - timedelta(days=45), bugun)
    except Exception as ex:
        kap["ok"] = False
        kap["hata"] = f"{type(ex).__name__}: {ex}"[:160]
        return
    t0, okunan, hata = time.time(), 0, 0
    for r in rows:
        ozet = r.get("summary") or ""
        idx = str(r.get("disclosureIndex"))
        try:
            tarih = datetime.strptime(str(r.get("publishDate", ""))[:10], "%d.%m.%Y").date().isoformat()
        except ValueError:
            tarih = bugun.isoformat()
        if "Yakın İzleme Pazar" in ozet:
            for k in [x.strip() for x in str(r.get("relatedStocks") or "").split(",") if x.strip()]:
                yip[k] = max(tarih, yip.get(k, ""))
        if "Volatilite Bazlı Tedbir" not in ozet or idx in kayit:
            continue
        if okunan >= en_fazla or time.time() - t0 > sure_siniri:
            continue
        try:
            kayit[idx] = {"t": tarih, "ilgili": r.get("relatedStocks"), "k": vbts_ayristir(kap_metin(idx))}
            okunan += 1
        except Exception:
            hata += 1
        time.sleep(0.5)
    sinir = (bugun - timedelta(days=75)).isoformat()
    for idx in [i for i, v in kayit.items() if v.get("t", "") < sinir]:
        del kayit[idx]
    for k in [k for k, v in yip.items() if v < (bugun - timedelta(days=120)).isoformat()]:
        del yip[k]
    eksik = [i for i, v in kayit.items() if not v.get("k")]
    kap.update({"ok": hata < 3, "hata": f"{hata} duyuru okunamadı" if hata else None,
                "alindi": datetime.now(TR).isoformat(timespec="minutes"), "yeni": okunan, "bos": len(eksik)})


def tedbir_durumu(bilgi, gun):
    """gun (iş günü) için geçerli tedbirler: {kod: {lv, ad, son, kaynak}}"""
    g = gun.isoformat()
    out = {}
    kap = bilgi.get("kap", {})
    for v in kap.get("kayit", {}).values():
        for r in v.get("k", []):
            if not r.get("lv"):
                continue
            bit = r.get("bit") or (date.fromisoformat(r["bas"]) + timedelta(days=31)).isoformat()
            if r["bas"] <= g <= bit:
                for c in r["codes"]:
                    cur = out.get(c)
                    if cur is None or r["lv"] > cur["lv"] or (r["lv"] == cur["lv"] and bit > (cur["son"] or "")):
                        out[c] = {"lv": r["lv"], "son": bit, "kaynak": "KAP"}
    pz = bilgi.get("pazar") or {}
    seg = pz.get("seg", {})
    biten = {}  # KAP'ta bitişi bugünden önce olan tedbirler: parametre dosyasındaki işaret bunlardan geliyorsa sayılmaz
    for v in kap.get("kayit", {}).values():
        for r in v.get("k", []):
            if r.get("lv") and r.get("bit") and r["bit"] < g:
                for c in r["codes"]:
                    biten[c] = max(biten.get(c, 0), r["lv"])
    for c, lv in [(c, 2) for c in pz.get("bt", [])] + [(c, 4) for c in pz.get("tf", []) if seg.get(c) in ("Z", "N")]:
        if kap.get("ok") and biten.get(c, 0) >= lv and out.get(c, {}).get("lv", 0) < lv:
            continue
        if out.get(c, {}).get("lv", 0) < lv:
            out[c] = {"lv": lv, "son": out.get(c, {}).get("son"), "kaynak": "BIST"}
    for c, v in out.items():
        v["ad"] = TEDBIR_ADI.get(v["lv"], "Tedbir")
    return out


TUFE_TAM = {}  # TCMB tablosundaki tüm aylık % değişimler (2005'ten); yalnız bellekte, Kıyas sekmesi için


def tufe_tablo():
    """TCMB sitesindeki TÜFE tablosu: {ay: aylık % değişim}."""
    b = http_al("https://www.tcmb.gov.tr/wps/wcm/connect/TR/TCMB+TR/Main+Menu/Istatistikler/Enflasyon+Verileri/Tuketici+Fiyatlari",
                basliklar={"Accept": "text/html"}, zaman=40)
    t = html_mod.unescape(re.sub(r"<[^>]+>", " ", b.decode("utf-8", "replace")))
    t = re.sub(r"\s+", " ", t)
    m = re.findall(r"(\d{2})-(\d{4})\s+(-?\d+[.,]\d+)\s+(-?\d+[.,]\d+)", t)
    return {f"{y}-{a}": float(ay.replace(",", ".")) for a, y, yil, ay in m}


def tufe_evds(eski):
    """Yedek kaynak: EVDS'teki TÜİK endeksinden aylık değişim. Saklanan aylarla tutmuyorsa kullanılmaz."""
    x, hata = evds(["TP.GENENDEKS.T1"], date(2004, 12, 1), date.today())
    if hata:
        raise ValueError(hata)
    s = x["TP.GENENDEKS.T1"].dropna()
    s.index = s.index.to_period("M")
    d = ((s / s.shift(1) - 1) * 100).dropna()
    if len(d) and len(pd.period_range(d.index[0], d.index[-1], freq="M")) != len(d):
        raise ValueError("EVDS TÜFE serisinde eksik ay var")
    aylik = {str(k): round(float(v), 2) for k, v in d.items()}
    ortak = sorted(set(aylik) & set(eski))[-24:]
    fark = [k for k in ortak if abs(aylik[k] - eski[k]) > 0.05]
    if fark:
        raise ValueError(f"EVDS TÜFE saklanan aylarla tutmuyor: {fark[-1]}")
    return aylik


def tufe_guncel_mi(eski, bugun):
    """Açıklanmış olması gereken son ay elimizde mi? TÜFE ayın 3'ünde açıklanır; hafta sonu ve tatil payıyla 6'sına kadar beklenir."""
    return bool(eski) and max(eski) >= str(pd.Period(bugun, "M") - (1 if bugun.day > 6 else 2))


def tufe_oku(bilgi):
    """Aylık TÜFE (enflasyondan arındırılmış getiri ve reel faiz için): önce TCMB tablosu, olmazsa EVDS, o da olmazsa saklanan aylar."""
    eski, hata = (bilgi.get("tufe") or {}).get("aylik") or {}, []
    for ad, al in (("TCMB sitesi", tufe_tablo), ("EVDS", lambda: tufe_evds(eski))):
        try:
            aylik = al()
            if len(aylik) < 24:
                raise ValueError("tablo okunamadı")
            if eski and max(aylik) < max(eski):
                raise ValueError(f"son ay {max(aylik)}, elimizdeki {max(eski)}")
            TUFE_TAM.clear()
            TUFE_TAM.update(aylik)
            anahtar = sorted(aylik)[-72:]
            bilgi["tufe"] = {"son": anahtar[-1], "aylik": {k: aylik[k] for k in anahtar},
                             "alindi": datetime.now(TR).date().isoformat(), "kaynak": ad}
            print("TÜFE:", ad, anahtar[-1], aylik[anahtar[-1]], "|", "; ".join(hata) or "sorunsuz")
            return True, "; ".join(hata) or None
        except Exception as ex:
            hata.append(f"{ad}: {type(ex).__name__}: {ex}"[:110])
    print("TÜFE alınamadı:", "; ".join(hata))
    return tufe_guncel_mi(eski, datetime.now(TR).date()), "; ".join(hata)      # son açıklanan ay zaten elimizdeyse uyarı gerekmez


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
                t = it["Tarih"]                                               # günlük seri 24-12-2026, aylık seri 2026-12
                v[pd.to_datetime(t, format="%Y-%m" if t.count("-") == 1 else "%d-%m-%Y")] = float(x)
        out[s] = pd.Series(v, dtype=float).sort_index()
    return out, None


def ppf_gunluk_net(gun, ayar):
    """PPF'nin günlük net getirisi. Önce TLREF (Türk Lirası gecelik referans faizi, günlük): para piyasası
    fonları gecelik repo ve mevduatla çalıştığı için ZP8'in getirisi TLREF'i yakından izler (Aralık 2026:
    TLREF'in 12 aylık birikimi %46,9, ZP8'in 1 yıllık getirisi %47). TLREF alınamazsa 1 aya kadar vadeli
    mevduat faizi (haftalık) ve ppfSpreadPct farkı kullanılır. Beşinci değer, reel faiz kuralı için günlük
    brüt yıllık faiz serisidir (%)."""
    bas = (gun - pd.Timedelta(days=800)).date()
    stopaj = ayar["stopajPct"] / 100
    veri, hata = evds(["TP.BISTTLREF.ORAN"], bas, gun.date())
    if not hata and veri and len(veri["TP.BISTTLREF.ORAN"]) >= 200:
        oran = veri["TP.BISTTLREF.ORAN"]
        gunler = pd.date_range(oran.index[0], gun, freq="D")
        oran_g = oran.reindex(gunler).ffill()
        brut = oran_g / 100 - ayar.get("ppfTlrefSpreadPct", 0.0) / 100
        return brut / 365 * (1 - stopaj), float(oran.iloc[-1]), None, "tlref", oran_g
    veri, hata = evds(["TP.TRYTAS.MT01"], bas, gun.date())
    if hata:
        return None, None, hata, None, None
    oran = veri["TP.TRYTAS.MT01"]
    if len(oran) < 30:
        return None, None, "EVDS mevduat serisi eksik", None, None
    gunler = pd.date_range(oran.index[0], gun, freq="D")
    oran_g = oran.reindex(gunler).ffill()
    brut = oran_g / 100
    ucret = (ayar["ppfFeePct"] + ayar.get("ppfSpreadPct", 0.0)) / 100
    net = ((1 + (brut - ucret) / 12) ** 12) ** (1 / 365) - 1
    return net * (1 - stopaj), float(oran.iloc[-1]), None, "mevduat", oran_g


def ppf_getiri(net, bas, son, stopaj=0.175):
    """(bas, son] takvim günlerindeki net getiri; veri yetmezse None. Stopaj fondan çıkışta toplam kazançtan
    kesildiği için önce brüt getiri birikir, stopaj sonda düşülür (fon sayfasındaki getiriyle aynı mantık)."""
    if net is None or bas < net.index[0]:
        return None
    pencere = net[(net.index > bas) & (net.index <= son)]
    if not len(pencere):
        return None
    return float(np.prod(1 + pencere.values / (1 - stopaj)) - 1) * (1 - stopaj)


def ppf_endeksi(net, stopaj):
    """PPF'nin brüt birikim endeksi, takvim günü başına bir değer (başlangıç 1). Uygulama iki tarih arasındaki
    PPF getirisini buradan hesaplar: (son/bas − 1) × (1 − stopaj)."""
    if net is None or not len(net):
        return None
    brut = (1 + net.values / (1 - stopaj)).cumprod()
    return {"from": net.index[0].date().isoformat(), "v": [round(float(x), 6) for x in brut]}


# ---------------------------------------------------------------- altın: geçmişteki benzer dönemler (bilgi amaçlı; kararı etkilemez)
def altin_benzer(s, tarih, esik_dus=0.25, esik_sma=0.08, pencere=1260, birlestir=63, en_fazla=6):
    """USD ons için: zirveden (önceki ~5 yıl) en az %25 düşmüş VE 200 günlük ortalamanın en az %8 altında olan günler.
    Aralarında 63 iş gününden kısa boşluk olan günler tek dönemdir. Eşikler baştan sabitlendi (kriterler EK 9)."""
    s = s.dropna().astype(float)
    zirve = s.rolling(pencere, min_periods=250).max()
    sma = s.rolling(200).mean()
    uygun = ((s <= (1 - esik_dus) * zirve) & (s <= (1 - esik_sma) * sma)).values
    n = len(s)
    eps = []
    for i in np.where(uygun)[0]:
        if eps and i - eps[-1][1] <= birlestir:
            eps[-1][1] = int(i)
        else:
            eps.append([int(i), int(i)])

    def getiri(a, k):
        return round(float((s.iloc[a + k] / s.iloc[a] - 1) * 100)) if a + k <= n - 1 else None

    def kayit(a, b):
        ust = np.where((s.iloc[a:] > sma.iloc[a:]).values)[0]
        return {"start": s.index[a].date().isoformat(), "end": s.index[b].date().isoformat(),
                "depth": round(float((s.iloc[a:b + 1] / zirve.iloc[a:b + 1] - 1).min() * 100)),
                "rec": int((s.index[a + ust[0]] - s.index[a]).days) if len(ust) else None,
                "r3": getiri(a, 63), "r6": getiri(a, 126), "r12": getiri(a, 252)}

    biten = [kayit(a, b) for a, b in eps if b < n - 1 - birlestir]
    suren = [(a, b) for a, b in eps if b >= n - 1 - birlestir]
    simdi = {"active": bool(suren), "today": bool(uygun[-1]),
             "dd": round(float((s.iloc[-1] / zirve.iloc[-1] - 1) * 100), 1),
             "sma": round(float((s.iloc[-1] / sma.iloc[-1] - 1) * 100), 1) if pd.notna(sma.iloc[-1]) else None}
    if suren:
        a, b = suren[-1]
        simdi.update({"start": s.index[a].date().isoformat(),
                      "days": int((s.index[-1] - s.index[a]).days),
                      "depth": round(float((s.iloc[a:] / zirve.iloc[a:] - 1).min() * 100))})
    rec = [e["rec"] for e in biten if e["rec"] is not None]
    r12 = [e["r12"] for e in biten if e["r12"] is not None]
    med = lambda x: round(float(np.median(x))) if x else None
    ozet = {"n": len(biten), "recMed": med(rec), "recMin": min(rec) if rec else None, "recMax": max(rec) if rec else None,
            "r12Med": med(r12), "r12Min": min(r12) if r12 else None, "r12Max": max(r12) if r12 else None}
    return {"at": pd.Timestamp(tarih).date().isoformat(), "asof": s.index[-1].date().isoformat(), "from": s.index[0].date().isoformat(),
            "rule": {"dus": int(esik_dus * 100), "sma": int(esik_sma * 100), "yil": 5},
            "now": simdi, "eps": biten[::-1][:en_fazla], "sum": ozet}


# ---------------------------------------------------------------- boştaki para
def altin_net(brut12, ayar):
    """Altın fonunun 12 aylık net getirisi: yıllık gider düşülür, kazançtan stopaj kesilir."""
    if brut12 is None:
        return None
    x = brut12 - ayar["goldFeePct"] / 100
    return x * (1 - ayar["goldStopajPct"] / 100) if x > 0 else x


def enflasyon_12(aylik, ay):
    """ay (pd.Period) dahil son 12 ayın birikimli TÜFE'si (%); ay eksikse None."""
    if not aylik:
        return None
    anahtar = [str(ay - i) for i in range(12)]
    if not all(k in aylik for k in anahtar):
        return None
    return float(np.prod([1 + aylik[k] / 100 for k in anahtar]) - 1) * 100


def reel_faiz_hesapla(t, oran_seri, aylik, esik_puan=0.0):
    """Karar günü t için reel faiz: PPF'nin izlediği brüt faiz (TLREF) eksi açıklanmış son 12 aylık enflasyon.
    TÜFE ayın 3'ünde açıklandığı için t ayının bir önceki ayı kullanılır; o ay yoksa açıklanmış en son ay."""
    if oran_seri is None or not aylik:
        return None
    t = pd.Timestamp(t)
    ay = t.to_period("M") - 1
    son = pd.Period(max(aylik), "M")
    if son < ay:
        ay = son
    enf = enflasyon_12(aylik, ay)
    oran = oran_seri.asof(t) if len(oran_seri) and t >= oran_seri.index[0] else np.nan
    if enf is None or pd.isna(oran):
        return None
    reel = float(oran) - enf
    return {"rate": r2(float(oran), 2), "infl12": r2(enf, 1), "real": r2(reel, 1), "cpiMonth": str(ay),
            "threshold": esik_puan, "on": bool(reel < esik_puan)}


def bosta_secim(onceki, altin12_net, ppf12_net, pay_puan):
    """Kural: PPF'deyken altının net getirisi PPF'yi en az pay_puan geçerse altına, altındayken
    en az pay_puan geride kalırsa PPF'ye geçilir; arada kalırsa yer değişmez."""
    if altin12_net is None or ppf12_net is None:
        return onceki
    fark = (altin12_net - ppf12_net) * 100
    if onceki == "PPF" and fark > pay_puan:
        return "ALTIN"
    if onceki == "ALTIN" and fark < -pay_puan:
        return "PPF"
    return onceki


# ---------------------------------------------------------------- liste
def liste_hesapla(gun, C, IS_HACMI, MOM, SMA200, EMA9, EMA21, TAVAN, esik, ayar, PD_SIRA, izinli, tedbirler, kar=None):
    """esik: PPF'nin aynı 12-1 aylık penceredeki net getirisi (ondalık). None ise şart uygulanmaz.
    izinli: Yıldız/Ana Pazar'daki kodlar (None ise pazar süzgeci uygulanmaz).
    tedbirler: {kod: {lv, ad, son}}; brüt takas ve üstü yeni alıma girmez (elde ise uygulama/gölge karar verir).
    kar: {kod: {d, g, b, …}} son bilançosunda kârı gerileyenler (bilanco.durum); listeye girmez, karDis'te nedeniyle durur."""
    tablo = pd.DataFrame({
        "fiyat": C.loc[gun],
        "hacim_sira": IS_HACMI.loc[gun].where(C.loc[gun].notna()).rank(ascending=False),
        "mom": MOM.loc[gun], "sma200": SMA200.loc[gun], "ema9": EMA9.loc[gun], "ema21": EMA21.loc[gun],
        "tavan": TAVAN.loc[gun], "hacim_mn": IS_HACMI.loc[gun] / 1e6,
    })
    tablo["pd_sira"] = PD_SIRA.loc[gun] if gun in PD_SIRA.index else np.nan
    tablo = tablo[tablo["hacim_sira"] <= ayar["universeTurnover"]]
    n_hacim = len(tablo)
    pd_disi = tablo.index[tablo["pd_sira"] > ayar["universeMcap"]]
    tablo = tablo[~(tablo["pd_sira"] > ayar["universeMcap"])]
    pazar_disi = []
    if izinli is not None:
        pazar_disi = [k for k in tablo.index if k not in izinli]
        tablo = tablo[tablo.index.isin(izinli)]
    trend = tablo[(tablo.fiyat > tablo.sma200) & (tablo.ema9 > tablo.ema21)
                  & (tablo.tavan <= TAVAN_EN_FAZLA) & tablo.mom.notna()].sort_values("mom", ascending=False)
    gerileyen = trend[trend.index.isin(list(kar or {}))]
    trend = trend[~trend.index.isin(list(kar or {}))]

    def satir(sira, kod, x):
        s = {"rank": sira, "code": kod, "mom": r2(x.mom * 100, 1), "price": r2(x.fiyat),
             "volRank": int(x.hacim_sira), "mcapRank": None if pd.isna(x.pd_sira) else int(x.pd_sira),
             "volMn": r2(x.hacim_mn, 0), "limitDays": int(x.tavan), "beats": None if esik is None else bool(x.mom > esik)}
        t = tedbirler.get(kod)
        if t:
            s.update({"td": t["lv"], "tdAd": t["ad"], "tdSon": t.get("son")})
        return s
    sirali = [satir(sira, kod, x) for sira, (kod, x) in enumerate(trend.head(SIRALI_LISTE).iterrows(), 1)]
    alt = trend.mom.iloc[SIRALI_LISTE - 1] if len(trend) >= SIRALI_LISTE else -np.inf
    kar_disi = [{**satir(None, kod, x), "kg": kar[kod]} for kod, x in gerileyen[gerileyen.mom >= alt].iterrows()]
    gecen = [s for s in sirali if s["beats"] is not False and s.get("td", 0) < ayar["tedbirMinLevel"]]
    for i, s in enumerate(gecen, 1):
        s["fRank"] = i
    return {"date": gun.date().isoformat(), "scanned": int(len(tablo)), "trend": int(len(trend)),
            "eligible": int(len(trend) if esik is None else (trend.mom > esik).sum()),
            "ppfThr": r2(esik * 100, 1) if esik is not None else None,
            "excl": {"turnover": n_hacim, "mcap": [str(k) for k in pd_disi], "segment": [str(k) for k in pazar_disi]},
            "ranked": sirali, "karDis": kar_disi, "top": gecen[:HISSE_SAYISI], "reserve": gecen[HISSE_SAYISI:HISSE_SAYISI + YEDEK_SAYISI]}


def son_fiyatlar(C, H, O, kodlar, pay_pct, n=10):
    """Son n günün kapanışı (c) ve kapanıştan farklıysa limitli satışın gerçekleşme fiyatı (l). Uygulama, plan fiyatıyla kaydedilen
    işlemi akşam bununla düzeltir. Limit: önceki kapanışın %pay_pct üstü; açılış limitin üstündeyse açılıştan, gün içinde değdiyse limitten."""
    gunler = list(C.index[-n:])
    yer = [C.index.get_loc(g) for g in gunler]
    out = {"g": [g.date().isoformat() for g in gunler], "c": {}, "l": {}}
    for k in kodlar:
        c = C[k].values
        h, o = (t[k].values if k in t.columns else np.full(len(c), np.nan) for t in (H, O))
        out["c"][k] = [r2(float(c[i])) if c[i] == c[i] else None for i in yer]
        for j, i in enumerate(yer):
            p0 = c[i - 1] if i else np.nan
            if p0 != p0 or c[i] != c[i]:
                continue
            lim = limit_fiyat(float(p0), pay_pct)
            f = float(o[i]) if o[i] == o[i] and o[i] >= lim and abs(o[i] - p0) > 1e-9 else lim if h[i] == h[i] and h[i] >= lim else None
            if f is not None and abs(f - c[i]) > 0.004:
                out["l"].setdefault(k, {})[str(j)] = r2(f)
    return out


# ---------------------------------------------------------------- ana akış
_BULTEN = {}               # aynı çalışmada bir günün bülteni bir kez indirilir; main() başında boşaltılır


def bulten_oku(g):
    """Borsa İstanbul'un resmi günlük bülteni (thb): her payın kapanış, açılış, en yüksek ve önceki kapanış fiyatı, işlem adedi, özsermaye işareti."""
    if g in _BULTEN:
        return _BULTEN[g]
    url = f"https://borsaistanbul.com/data/thb/{g:%Y}/{g:%m}/thb{g:%Y%m%d}1.zip"
    z = zipfile.ZipFile(io.BytesIO(http_al(url, zaman=40)))
    s = z.read(z.namelist()[0]).decode("latin-1")
    df = pd.read_csv(io.StringIO(s), sep=";", skiprows=[1], dtype=str)
    df.columns = [" ".join(str(c).split()) for c in df.columns]
    kod_s = [c for c in df.columns if c.startswith("ISLEM KODU")][0]
    e = df[df[kod_s].astype(str).str.endswith(".E")]
    sayi = lambda c: pd.to_numeric(e[c], errors="coerce").values
    out = pd.DataFrame({"c": sayi("KAPANIS FIYATI"), "o": sayi("ACILIS FIYATI"), "h": sayi("EN YUKSEK FIYAT"),
                        "v": sayi("TOPLAM ISLEM ADEDI"), "once": sayi("ONCEKI KAPANIS FIYATI") if "ONCEKI KAPANIS FIYATI" in e.columns else np.nan,
                        "oz": e["OZSERMAYE HALI"].fillna("").astype(str).str.strip().values if "OZSERMAYE HALI" in e.columns else ""},
                       index=e[kod_s].astype(str).str[:-2].values)
    out = out[out.c > 0]
    if len(out) < 300:
        raise ValueError(f"beklenmeyen içerik ({len(out)} pay)")
    _BULTEN[g] = out
    return out


def eksik_tamamla(tablolar, onceki, simdi):
    """Yahoo hisselerin bir bölümünü göndermezse liste sessizce değişmesin: eksikler yeniden istenir; yine gelmeyen ve resmi bültende
    işlem görmüş olanlar kendi arşivimizden ve bültenlerden tamamlanır. (tablolar, arşivden gelenler, hâlâ eksik olanlar) döner."""
    c = tablolar[0]
    eksik = [k for k in dict.fromkeys([*onceki, *fiyat_yedek.kodlar()]) if k not in c.columns]
    if not eksik:
        return tablolar, [], []
    ek = indir([k + ".IS" for k in eksik])
    if ek[0].shape[1]:
        tablolar = tuple(pd.concat([t, e], axis=1).sort_index() for t, e in zip(tablolar, ek))
        eksik = [k for k in eksik if k not in ek[0].columns]
    son, bakilan = simdi.date() if simdi.hour * 60 + simdi.minute >= 18 * 60 + 10 else simdi.date() - timedelta(days=1), 0
    b = None
    while b is None and bakilan < 6:                 # işlem görmüş mü? (kottan çıkan ya da durdurulan hisse eksik sayılmaz)
        if is_gunu(son):
            try:
                b = bulten_oku(son)
                break
            except Exception:
                pass
        son -= timedelta(days=1)
        bakilan += 1
    if b is None:
        return tablolar, [], eksik if len(eksik) > 5 else []
    eksik = [k for k in eksik if k in b.index]
    a = fiyat_yedek.oku() if eksik else None
    if a is None:
        return tablolar, [], eksik
    var = [k for k in eksik if k in a["c"].columns and a["c"][k].notna().sum() > 30]
    gunler = [g.date() for g in pd.bdate_range(a["c"].index[-1] + pd.Timedelta(days=1), pd.Timestamp(son)) if is_gunu(g.date())]
    if not var or len(gunler) > fiyat_yedek.EN_FAZLA_GUN:
        return tablolar, [], eksik
    ekler = [a[k][var].copy() for k in ("c", "v", "h", "o")]
    for g in gunler:
        try:
            x = bulten_oku(g).reindex(var)
        except Exception:
            continue
        for e, k in zip(ekler, ("c", "v", "h", "o")):
            e.loc[pd.Timestamp(g)] = x[k].values
    tablolar = tuple(pd.concat([t, e[e.index.isin(t.index) | (e.index > t.index[-1])]], axis=1).sort_index() for t, e in zip(tablolar, ekler))
    return tablolar, var, [k for k in eksik if k not in var]


def bulten_ile_tamamla(ham_c, v, ham_h, ham_o, simdi, gun_say=7):
    """Yahoo'nun eksik bıraktığı son günleri resmi bültenle doldurur; son günün kapanışlarını bültenle sağlar.
    Bülten akşam yayımlandığı için 18:45 çalışmasında son gün henüz olmayabilir; sonraki çalışmalar tamamlar."""
    son = simdi.date() if simdi.hour * 60 + simdi.minute >= 18 * 60 + 10 else simdi.date() - timedelta(days=1)
    gunler, d = [], son
    while len(gunler) < gun_say:
        if is_gunu(d):
            gunler.append(d)
        d -= timedelta(days=1)
    ref = int(ham_c.notna().sum(axis=1).iloc[-40:].max())
    rapor = {"ok": True, "doldurulan": [], "duzeltilen": 0, "son": None, "msg": None}
    tablolar = {"c": ham_c, "v": v, "h": ham_h, "o": ham_o}
    for g in sorted(gunler):
        ts = pd.Timestamp(g)
        n = int(ham_c.loc[ts].notna().sum()) if ts in ham_c.index else 0
        if n >= ref * 0.9 and g != gunler[0]:
            continue
        try:
            b = bulten_oku(g)
        except Exception as ex:
            if n < ref * 0.9:
                rapor["msg"] = f"{g}: {type(ex).__name__}"
            continue
        kod = [k for k in b.index if k in ham_c.columns]
        for k, t in tablolar.items():
            if ts not in t.index:
                t.loc[ts] = np.nan
            eski = t.loc[ts, kod]
            yeni = b.loc[kod, k]
            if k == "c":
                fark = ((eski / yeni - 1).abs() > 0.01) & eski.notna()
                rapor["duzeltilen"] += int(fark.sum())
                t.loc[ts, kod] = eski.where(eski.notna() & ~fark, yeni)
            else:
                t.loc[ts, kod] = eski.fillna(yeni)
        if n < ref * 0.9:
            rapor["doldurulan"].append(g.isoformat())
        rapor["son"] = g.isoformat()
    for k in tablolar:
        tablolar[k] = tablolar[k].sort_index()
    if rapor["msg"] and not rapor["son"]:
        rapor["ok"] = False
    return tablolar["c"], tablolar["v"], tablolar["h"], tablolar["o"], rapor


def seyrek_gunleri_at(ham_c, v):
    """Hisselerin çoğunun (son 30 günün en dolu gününün %60'ından azının) verisi olmayan günleri çıkarır."""
    dolu = ham_c.notna().sum(axis=1)
    ref = dolu.rolling(30, min_periods=1).max()
    seyrek = (dolu < ref * 0.6) & (ref >= 50)
    atlanan = [(g.date().isoformat(), int(dolu[g])) for g in dolu.index[seyrek]]
    tut = ~seyrek
    return ham_c[tut], v[v.index.isin(ham_c.index[tut])], atlanan


def main():
    t0 = time.time()
    simdi = datetime.now(TR)
    print("Başladı:", simdi.isoformat())
    ayar = ayarlari_oku()
    kaynaklar, uyarilar = {}, []
    _BULTEN.clear()
    onceki_veri = json_oku(CIKTI, {})

    yedek = None                                     # Yahoo gelmezse: kendi fiyat arşivimiz
    try:
        semboller = bist_listesi()
        print(len(semboller), "hisse bulundu")
        ham_c, v, ham_h, ham_o = indir(semboller)
    except Exception as e:
        print("Yahoo hatası:", type(e).__name__, e)
        ham_c = pd.DataFrame()
    n_yahoo = int(ham_c.shape[1])
    if n_yahoo < 300:
        yedek = fiyat_yedek.oku()
        if yedek is None:
            raise RuntimeError(f"Çok az hisse indirildi ({n_yahoo}) ve fiyat arşivi yok")
        ham_c, v, ham_h, ham_o = (yedek[k] for k in ("c", "v", "h", "o"))
        print("Yahoo yerine fiyat arşivi kullanılıyor, son gün:", ham_c.index[-1].date())
    arsivden, hala_eksik = [], []                    # Yahoo'nun göndermediği hisseler
    if yedek is None:
        (ham_c, v, ham_h, ham_o), arsivden, hala_eksik = eksik_tamamla((ham_c, v, ham_h, ham_o), list(onceki_veri.get("stocks") or {}), simdi)
        if arsivden or hala_eksik:
            print("Yahoo'nun göndermediği hisseler | arşivden:", ", ".join(arsivden) or "yok", "| eksik:", ", ".join(hala_eksik) or "yok")
    # Seans içinde elle çalıştırılırsa bugünün yarım mumu kullanılmaz
    if simdi.hour * 60 + simdi.minute < 18 * 60 + 10:
        bugun_ts = pd.Timestamp(simdi.date())
        ham_c, v = ham_c[ham_c.index < bugun_ts], v[v.index < bugun_ts]
    gun_say = 7
    if yedek is not None:
        gun_say = sum(is_gunu(d.date()) for d in pd.bdate_range(ham_c.index[-1] + pd.Timedelta(days=1), pd.Timestamp(simdi.date()))) + 1
        if gun_say > fiyat_yedek.EN_FAZLA_GUN:
            raise RuntimeError(f"Yahoo {gun_say} iş günüdür yok; arşiv bu kadar uzun süre güvenilir değil")
    ham_c, v, ham_h, ham_o, bulten = bulten_ile_tamamla(ham_c, v, ham_h, ham_o, simdi, max(2, gun_say))
    if bulten["doldurulan"] or bulten["duzeltilen"]:
        print("Resmi bültenle tamamlandı:", bulten["doldurulan"], "| düzeltilen kapanış:", bulten["duzeltilen"])
    # Yahoo bazı günleri sadece birkaç hisse için verir (son gün ya da aradaki bir gün). Hisselerin çoğunun
    # verisi olmayan gün tamamen atlanır; yoksa 200 günlük ortalama o günden sonra 200 gün boyunca hesaplanamaz.
    ham_c, v, atlanan = seyrek_gunleri_at(ham_c, v)
    for g, n in atlanan:
        print("Eksik gün atlandı:", g, n, "hisse")
    atlanan_gunler = {g for g, _ in atlanan}
    kaynaklar["yahoo"] = {"ok": yedek is None, "n": int(ham_c.shape[1]), "msg": None if yedek is None else "gelmedi; kendi arşivimiz ve resmi bülten kullanıldı"}
    if yedek is not None:
        uyarilar.append("Yahoo bugün fiyat vermedi. Hisse fiyatları kendi arşivimizden ve resmi bültenden tamamlandı; liste ve satış sinyalleri geçerli.")
    kaynaklar["bulten"] = bulten
    hala_eksik += [k for k in arsivden if pd.isna(ham_c[k].iloc[-1])]       # arşivden geldi ama bugünün resmi kapanışı henüz yok
    if arsivden:
        kaynaklar["yahoo"]["arsivden"] = len(arsivden)
    if hala_eksik:
        kaynaklar["yahoo"]["eksik"] = sorted(hala_eksik)[:30]
        onemli = {x["code"] for x in ((onceki_veri.get("list") or {}).get("ranked") or [])[:HISSE_SAYISI + YEDEK_SAYISI]}
        if len(hala_eksik) >= 5 or onemli & set(hala_eksik):
            kaynaklar["yahoo"]["ok"] = False
            kaynaklar["yahoo"]["msg"] = f"{len(hala_eksik)} hissenin fiyatı gelmedi"
            uyarilar.append(f"{len(hala_eksik)} hissenin fiyatı hiçbir kaynaktan gelmedi ({', '.join(sorted(hala_eksik)[:6])}{'…' if len(hala_eksik) > 6 else ''}). "
                            "Liste eksik olabilir; motorun sonraki çalışmasını bekle, o zamana kadar yeni hisse alma.")
    C = ham_c.apply(bolunme_duzelt)
    # yüksek/açılış fiyatları da aynı bölünme düzeltmesiyle (gölge portföydeki limitli satış için)
    oran = (C / ham_c).reindex(columns=C.columns)
    H = (ham_h.reindex(index=C.index, columns=C.columns) * oran)
    O = (ham_o.reindex(index=C.index, columns=C.columns) * oran)

    def seri(ticker, ad, evds_kod):
        """Yahoo serisi; gelmezse arşivdeki seri, sonu TCMB'den."""
        s = tek_seri(ticker, zorunlu=False)
        if s is not None:
            return s
        a = yedek or fiyat_yedek.oku()
        if a is None or ad not in a["seri"]:
            raise RuntimeError(f"{ticker} indirilemedi ve arşivde yok")
        s = a["seri"][ad].dropna()
        ek, hata_e = evds([evds_kod], s.index[-1].date(), C.index[-1].date())
        print(f"{ticker} arşivden, sonu TCMB'den:", s.index[-1].date(), hata_e)
        return fiyat_yedek.seri_uzat(s, ek[evds_kod] if ek else None)

    xu = seri("XU100.IS", "xu", "TP.MK.F.BILESIK")
    ons = seri("GC=F", "ons", "TP.ALTINPIYASA.KAP03")
    usdtry = seri("TRY=X", "usdtry", "TP.DK.USD.S.YTL")
    xu, kaynaklar["endeks"] = fiyat_yedek.endeks_tamamla(xu, list(C.index[-10:]), evds)
    if kaynaklar["endeks"]["eklenen"]:
        print("BIST100 eksik kapanışı tamamlandı:", kaynaklar["endeks"])
    try:                                             # haftada bir: Yahoo'suz da çalışabilmek için fiyatların kopyası
        if yedek is None and len(hala_eksik) < 5 and fiyat_yedek.yaz(ham_c, v, {"xu": xu, "ons": ons, "usdtry": usdtry}, C.index[-1]):
            print("Fiyat arşivi yazıldı:", C.index[-1].date(), ham_c.shape)
        ar = fiyat_yedek.tarih()
        kaynaklar["arsiv"] = {"ok": ar is not None, "date": ar.date().isoformat() if ar is not None else None}
    except Exception as e:
        print("Fiyat arşivi yazılamadı:", type(e).__name__, e)
        kaynaklar["arsiv"] = {"ok": False, "msg": f"{type(e).__name__}: {e}"[:120]}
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
    if veri_tarihi.isoformat() < (onceki_veri.get("dataDate") or ""):         # kaynaklar kapalıyken eski gün yeninin üstüne yazılmasın
        raise RuntimeError(f"Alınabilen son gün {veri_tarihi}, eldeki veri daha yeni ({onceki_veri['dataDate']}); üzerine yazılmadı")
    ay_sonu = ayin_son_is_gunu_mu(veri_tarihi)
    # BIST100'ün son kapanışı hiçbir kaynakta yoksa ve sonuç değişebilecekse karar verilmez; ay sonuysa eski karar geçerli kalır
    bekle = None
    if gun not in xu.index:
        son_xu = xu[xu.index < gun]
        uzak = (float(son_xu.iloc[-1]) / float(XU_SMA.asof(son_xu.index[-1])) - 1) * 100
        n_eksik = int((C.index > son_xu.index[-1]).sum())
        if fiyat_yedek.karar_kesin(uzak, n_eksik):
            kaynaklar["endeks"]["msg"] = f"{veri_tarihi.day}.{veri_tarihi.month} kapanışı yok ama borsa ortalamasından %{abs(uzak):.0f} uzakta: sonuç değişemez"
        else:
            bekle = {"date": veri_tarihi.isoformat(), "aySonu": bool(ay_sonu), "son": son_xu.index[-1].date().isoformat(), "uzak": r2(uzak, 1)}
            ay_sonu = False
    islem_gunu = sonraki_is_gunu(veri_tarihi)       # kararların uygulanacağı gün

    # ---- piyasa değeri (pay adedi x kapanış, 20 günlük medyan)
    tum_olaylar = bolunme_olaylari(ham_c, len(ham_c) - 1)
    adet, adet_durum = hisse_adetleri(list(C.columns), tum_olaylar, bugun)
    adet_s = pd.Series(adet, dtype=float).reindex(C.columns)
    son_c = C.iloc[-260:]
    PD = (son_c * adet_s).rolling(20, min_periods=10).median()
    PD_SIRA = PD.where(son_c.notna()).rank(axis=1, ascending=False)
    kaynaklar["payAdedi"] = {"ok": adet_s.notna().mean() > 0.9, "n": int(adet_s.notna().sum()), **adet_durum}

    # ---- Borsa İstanbul pazar ve tedbir bilgisi
    bilgi = json_oku(BILGI_DOSYASI, {})
    pz, hata_thm = thm_oku(simdi)
    if pz is None:
        pz, hata_end = endeks_dosyasi_oku()
        if pz is None:
            hata_thm = f"{hata_thm} / endeks dosyası: {hata_end}"
    if pz is not None:
        pz["alindi"] = simdi.isoformat(timespec="minutes")
        bilgi["pazar"] = pz
    pazar = bilgi.get("pazar")
    pazar_yas = (bugun - date.fromisoformat(pazar["date"])).days if pazar else None
    kaynaklar["pazar"] = {"ok": pz is not None, "msg": hata_thm if pz is None else None,
                          "src": pazar.get("src") if pazar else None, "date": pazar.get("date") if pazar else None}
    izinli = None
    if pazar and pazar_yas is not None and pazar_yas <= 45:
        izinli = {k for k, s in pazar["seg"].items() if s in ayar["segments"]}
        yip = set((bilgi.get("kap") or {}).get("yip", {}))
        izinli -= yip
    if pazar is None or pz is None:
        uyarilar.append("Borsa İstanbul pazar bilgisi alınamadı"
                        + (f"; {pazar['date']} tarihli kayıt kullanılıyor." if pazar else "; Alt Pazar/Yakın İzleme süzgeci şu an çalışmıyor.")
                        + " Almadan önce hissenin pazarını aracı kurumda kontrol et.")
    kap_tedbirleri(bilgi, bugun)
    kap = bilgi.get("kap", {})
    kaynaklar["tedbir"] = {"ok": bool(kap.get("ok")), "msg": kap.get("hata"), "at": kap.get("alindi")}
    if not kap.get("ok"):
        uyarilar.append("Tedbir verisi alınamadı (KAP). Brüt takas, tek fiyat gibi tedbirleri almadan önce aracı kurumda kontrol et.")
    tedbir_simdi = tedbir_durumu(bilgi, islem_gunu)
    gecmis = bilgi.setdefault("gecmis", {})
    gecmis[veri_tarihi.isoformat()] = {k: v["lv"] for k, v in tedbir_simdi.items()}
    for k in sorted(gecmis)[:-300]:
        del gecmis[k]
    tufe_ok, tufe_msg = tufe_oku(bilgi)
    kaynaklar["tufe"] = {"ok": tufe_ok, "msg": tufe_msg, "date": (bilgi.get("tufe") or {}).get("son")}
    hata_bek = beklenti.oku(bilgi, bugun, http_al)
    kaynaklar["beklenti"] = {"ok": hata_bek is None and bool(bilgi.get("bek", {}).get("son")), "msg": hata_bek, "date": (bilgi.get("bek", {}).get("son") or {}).get("ay")}
    try:                                             # bedelsiz ve bedelli: gün ve tür resmi bültenden (hata ana akışı bozmaz)
        ozs = ozsermaye_kaydi(bilgi, gun)
    except Exception as e:
        print("Özsermaye kaydı okunamadı:", type(e).__name__, e)
        ozs = bilgi.get("ozs") or {}
    json_yaz(BILGI_DOSYASI, bilgi)

    def tedbir_tarihte(t):
        """Geçmiş bir karar günü için o gün kaydedilen tedbirler; kayıt yoksa bugünkü durum."""
        x = gecmis.get(pd.Timestamp(t).date().isoformat())
        if x is None:
            return tedbir_simdi
        return {k: {"lv": lv, "ad": TEDBIR_ADI.get(lv, "Tedbir"), "son": None} for k, lv in x.items()}

    # ---- PPF (EVDS mevduat faizi)
    ppf_net, ppf_oran, hata, ppf_kaynak, ppf_oran_seri = ppf_gunluk_net(gun, ayar)
    kaynaklar["evdsPpf"] = {"ok": hata is None, "msg": hata}
    if hata:
        uyarilar.append(f"PPF getirisi otomatik alınamadı: {hata}. Uygulama ay sonunda bu rakamı senden isteyecek.")

    def pozisyon(t):
        return int(C.index.get_indexer([pd.Timestamp(t)], method="pad")[0])

    def ppf_12(t):
        t = pd.Timestamp(t)
        return ppf_getiri(ppf_net, t - pd.Timedelta(days=365), t, ayar["stopajPct"] / 100)

    def ppf_esik(t):
        i = pozisyon(t)
        if i < 252:
            return None
        return ppf_getiri(ppf_net, C.index[i - 252], C.index[i - 21], ayar["stopajPct"] / 100)

    # ---- piyasa
    def xu_ust(t):
        t = pd.Timestamp(t)
        a, b = xu.asof(t), XU_SMA.asof(t)
        return bool(pd.notna(a) and pd.notna(b) and a > b)

    xu_son, xu_ort = float(xu.asof(gun)), float(XU_SMA.asof(gun))
    piyasa = {"xu100": r2(xu_son, 0), "sma200": r2(xu_ort, 0), "diffPct": r2((xu_son / xu_ort - 1) * 100, 1),
              "ok": bool(xu_son > xu_ort), "donus": uyari.donus(xu, XU_SMA, gun)}
    _xg = xu[xu.index <= gun]                        # bir önceki kapanışa göre günlük değişim (sert düşüş kartı bunu kullanır)
    piyasa["d1"] = r2((float(_xg.iloc[-1]) / float(_xg.iloc[-2]) - 1) * 100, 2) if gun in xu.index and len(_xg) > 1 else None
    _xh, _xs = xu[xu.index <= gun].resample("W").last().tail(53), XU_SMA[XU_SMA.index <= gun].resample("W").last().tail(53)
    piyasa["chart"] = {"xu": [r2(x, 0) for x in _xh.values], "sma": [r2(x, 0) if pd.notna(x) else None for x in _xs.reindex(_xh.index).values],
                       "from": _xh.index[0].date().isoformat(), "to": min(_xh.index[-1].date(), gun.date()).isoformat()}

    # ---- altın (gram = ons x USD/TRY / 31,1035)
    gunler = ons.index.union(usdtry.index)
    gram = (ons.reindex(gunler).ffill() * usdtry.reindex(gunler).ffill() / 31.1035).dropna()
    gram = gram[gram.index <= gun]
    gram_sma = gram.rolling(200).mean()

    def altin_12(t):
        t = pd.Timestamp(t)
        return float(gram.asof(t) / gram.asof(t - pd.Timedelta(days=365)) - 1)

    # ---- karar günleri
    ay_sonlari = [d for d in C.groupby(C.index.to_period("M")).apply(lambda x: x.index[-1])]
    if not ay_sonu:
        ay_sonlari = [d for d in ay_sonlari if d < pd.Timestamp(veri_tarihi.replace(day=1))]

    def son_ay_sonu(t):
        t = pd.Timestamp(t)
        once = [d for d in ay_sonlari if d <= t]
        return once[-1] if once else None

    # boştaki para: başlangıç durumundan itibaren her ay sonunda 5 puan paylı karar (göreli kural).
    # Reel faiz kuralı: PPF'nin izlediği faiz son 12 aylık enflasyonun altındaysa (reel faiz eksi) para altında durur;
    # değilse göreli kural geçerlidir. Göreli kuralın kendi durumu ayrı izlenir (testteki kuralla birebir).
    tufe_aylik = (bilgi.get("tufe") or {}).get("aylik") or {}

    def reel_faiz(t):
        if not ayar.get("realRateRule", True):
            return None
        return reel_faiz_hesapla(t, ppf_oran_seri, tufe_aylik, float(ayar.get("realRateThresholdPct", 0.0)))

    bosta_bas = pd.Timestamp(ayar["idleStart"]["date"])
    bosta, bosta_goreli = {}, {}
    durum = ayar["idleStart"]["pick"]
    for m in ay_sonlari:
        if m <= bosta_bas:
            continue
        durum = bosta_secim(durum, altin_net(altin_12(m), ayar), ppf_12(m), ayar["idleMarginPts"])
        rf = reel_faiz(m)
        bosta_goreli[m] = durum
        bosta[m] = "ALTIN" if rf and rf["on"] else durum

    def altin_secimi(t):
        t = pd.Timestamp(t)
        if t in bosta:
            return bosta[t]
        once = [m for m in bosta if m <= t]
        return bosta[once[-1]] if once else ayar["idleStart"]["pick"]

    def altin_durum(t):
        g, s = float(gram.asof(t)), float(gram_sma.asof(t))
        p = ppf_12(t)
        b12 = altin_12(t)
        net = altin_net(b12, ayar)
        t = pd.Timestamp(t)
        once = [m for m in bosta if m < t]
        onceki = bosta[once[-1]] if once else ayar["idleStart"]["pick"]
        onceki_g = bosta_goreli[once[-1]] if once else ayar["idleStart"]["pick"]
        goreli = bosta_secim(onceki_g, net, p, ayar["idleMarginPts"]) if p is not None else None
        rf = reel_faiz(t)
        secim = "ALTIN" if rf and rf["on"] else goreli
        return {"date": t.date().isoformat(), "gram": r2(g, 0), "sma200": r2(s, 0),
                "diffPct": r2((g / s - 1) * 100, 1), "up": bool(g > s), "ret12m": r2(b12 * 100, 1),
                "net12": r2(net * 100, 1), "ppf12": r2(p * 100, 1) if p is not None else None,
                "gap": r2((net - p) * 100, 1) if p is not None else None,
                "prev": onceki, "prevRel": onceki_g, "pickRel": goreli, "real": rf, "pick": secim}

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

    # ---- kâr şartı: KAP'taki yeni bilançolar okunur; KAP cevap vermezse son kayıtla sürer (bilanco.py)
    kar_kayit, kar_onbellek = {"v": {}, "kuyruk": [], "alindi": None}, {}
    if ayar["karRule"]:
        try:
            hs_ = IS_HACMI.loc[gun].where(C.loc[gun].notna()).rank(ascending=False)
            aday_ = [x["code"] for x in liste_hesapla(gun, C, IS_HACMI, MOM, SMA200, EMA9, EMA21, TAVAN, ppf_esik(gun), ayar, PD_SIRA, izinli, tedbir_simdi)["ranked"]]
            oncelik = aday_ + [k for k in hs_[hs_ <= 260].sort_values().index if k not in aday_]
            kar_kayit, n_, u_ = bilanco.guncelle(list(C.columns), oncelik, bugun)
            okunmadi = bilanco.okunmayan(kar_kayit, pd.Timestamp(bugun) + pd.Timedelta(days=1))
            eksik_ = [k for k in aday_[:HISSE_SAYISI + YEDEK_SAYISI] if k in bilanco.okunmayan(kar_kayit, gun)]
            kaynaklar["bilanco"] = {"ok": not any(x.startswith("KAP") for x in u_) and not eksik_, "msg": "; ".join(u_)[:160] or None, "date": kar_kayit["alindi"],
                                    "n": len(kar_kayit["v"]), "yeni": n_, "kalan": sum(k in oncelik for k in okunmadi)}
            if eksik_:
                uyarilar.append("Yeni bilançosu henüz okunamayan hisseler var, kâr şartı bunlara uygulanamadı: " + ", ".join(eksik_) + ". Almadan önce KAP'tan bak.")
            if kar_kayit["alindi"] and (bugun - date.fromisoformat(kar_kayit["alindi"])).days > 3:
                uyarilar.append(f"Bilançolar {kar_kayit['alindi']} gününden beri yenilenemedi; kâr şartı eski bilgiyle çalışıyor.")
            print("Bilanço:", kaynaklar["bilanco"])
        except Exception as e:
            print("Bilançolar okunamadı:", type(e).__name__, e)
            kar_kayit, kaynaklar["bilanco"] = bilanco.oku(), {"ok": False, "msg": f"{type(e).__name__}: {e}"[:120]}

    def kar_kotu(t):
        """t akşamı kârı gerilemiş sayılan hisseler; kural kapalıysa boş."""
        t = pd.Timestamp(t)
        if t not in kar_onbellek:
            kar_onbellek[t] = bilanco.durum(kar_kayit, t, C.index, sonraki_is_gunu)
        return kar_onbellek[t]

    liste_onbellek = {}

    def liste(t, guncel=False, kar=True):
        t = pd.Timestamp(t)
        anahtar = (t, guncel, kar)
        if anahtar not in liste_onbellek:
            td = tedbir_simdi if guncel else tedbir_tarihte(t)
            liste_onbellek[anahtar] = liste_hesapla(t, C, IS_HACMI, MOM, SMA200, EMA9, EMA21, TAVAN, ppf_esik(t),
                                                    ayar, PD_SIRA, izinli, td, kar_kotu(t) if kar else None)
        return liste_onbellek[anahtar]

    K = karar_tarihi_bul(gun)
    ay_sonu_karar = son_ay_sonu(gun)
    tur = "aysonu" if K == ay_sonu_karar else "erken"
    karar = dict(liste(K, guncel=True))
    karar.update({"date": K.date().isoformat(), "kind": tur, "marketOk": bool(xu_ust(K)) if tur == "aysonu" else True,
                  "isToday": bool(K == gun), "monthEnd": ay_sonu_karar.date().isoformat()})
    altin_karar = altin_durum(ay_sonu_karar)

    # ---- hisseler
    alt = (EMA9 < EMA21) & EMA21.notna()
    try:                                             # kilit riski işaretleri ve haftalık birlikte hareket dosyası: yalnız bilgi, hata ana akışı bozmaz
        isaret = uyari.isaretler(C, xu)
        if uyari.birlik_yaz(C, gun):
            print("Birlikte hareket dosyası yazıldı:", gun.date())
        kaynaklar["uyari"] = {"ok": True, "msg": None}
    except Exception as e:
        print("Kilit işaretleri hesaplanamadı:", type(e).__name__, e)
        isaret, kaynaklar["uyari"] = {}, {"ok": False, "msg": f"{type(e).__name__}: {e}"[:120]}
    hisseler, geriledi = {}, kar_kotu(gun)
    onceki_gun = C.index[-2]
    for kod in C.columns:
        p = C.loc[gun, kod]
        if pd.isna(p):
            continue
        e9, e21 = EMA9.loc[gun, kod], EMA21.loc[gun, kod]
        p0 = C.loc[onceki_gun, kod]
        p10 = C[kod].iloc[-11] if len(C) > 11 else np.nan
        h = {"p": r2(p), "d": r2((p / p0 - 1) * 100 if pd.notna(p0) else None, 1),
             "e9": r2(e9), "e21": r2(e21), "x": bool(e9 < e21) if pd.notna(e9) and pd.notna(e21) else None,
             "tr": bool(pd.notna(p10) and p / p10 - 1 > 0.40)}
        if h["x"] is False:                          # yarın bunun altında kapanırsa satış sinyali çıkar
            h["sf"] = uyari.satis_siniri(float(e9), float(e21), fiyat_adimi)
        if kod in isaret:
            q = uyari.isaret_ozeti(isaret[kod])
            if q:
                h["kr"] = q
        if h["x"]:                                   # satış sinyalinin başladığı gün (en çok 120 iş günü geriye bakılır)
            a = alt[kod].values[-120:]
            n_alt = int(np.argmin(a[::-1])) if not a.all() else len(a)
            h["xs"] = C.index[-n_alt].date().isoformat() if n_alt else None
        if kod in geriledi:                          # kâr şartı bozuldu: x satış işaretidir, xe yalnız kısa vadeli trendinki
            h["kg"], h["xe"] = geriledi[kod], bool(h["x"])
            h["x"], h["xs"] = True, min(h.get("xs") or "9", max(geriledi[kod]["i"], KAR_ILK))
            h.pop("sf", None)
        try:  # likidite uyarısı için 60 günlük ortalama günlük işlem hacmi (milyon TL); hata ana akışı bozmaz
            vm = float(IS_HACMI.loc[gun, kod])
            if np.isfinite(vm):
                h["vm"] = r2(vm / 1e6, 1)
        except Exception:
            pass
        if pazar and kod in pazar["seg"]:
            h["pz"] = pazar["seg"][kod]
        t = tedbir_simdi.get(kod)
        if t:
            h["td"] = t["lv"]
            h["tdSon"] = t.get("son")
        hisseler[kod] = h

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
                uyarilar.append(f"BIST100 verisi resmi kapanıştan %{abs(fark):.1f} farklı. Borsanın güçlü mü zayıf mı olduğunu aracı kurumdan kontrol et.")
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
        if is_gunu(d.date()) and d not in C.index and d.date().isoformat() not in atlanan_gunler:
            eksik.append(d.date().isoformat())
    if eksik:
        uyarilar.append("Şu iş günlerinde veri yok: " + ", ".join(eksik)
                        + ". Bu günler resmi tatilse motorun tatil listesine eklenmeli.")
    if bekle:
        uyarilar.append(f"BIST100'ün {veri_tarihi.day}.{veri_tarihi.month} kapanışı hiçbir kaynaktan alınamadı. Yeni alım kararı verilmedi; motor yeniden çalışana kadar bekle.")
    yil_sonu = date(int(max(TATILLER)[:4]), 12, 31)
    if (yil_sonu - bugun).days <= 45:
        uyarilar.append(f"Tatil listesi {yil_sonu.year} sonunda bitiyor. Karar günleri kaymasın diye {yil_sonu.year + 1} tatilleri eklenmeli.")
    if is_gunu(bugun) and veri_tarihi < bugun and simdi.hour >= 18:
        uyarilar.append("Bugün iş günü ama bugünün verisi henüz gelmedi. Tatil olabilir ya da veri gecikiyor; "
                        "motor daha sonra tekrar deneyecek, o zamana kadar işlem yapma.")
    bilinmeyen = [x["code"] for x in karar["ranked"][:15] if x.get("mcapRank") is None]
    if bilinmeyen:
        uyarilar.append("Şu hisselerin pay adedi bilinmiyor, piyasa değeri şartı uygulanamadı: " + ", ".join(bilinmeyen))

    # ---- gölge portföyler: mevcut sistem, 3 kat önlemi, en iyi model (parasız; kararı etkilemez, hata ana akışı bozmaz)
    def ara_karar(t):
        """'hizli' kuralının ay ortasındaki karar günü: ay sonundan 11 iş günü önce."""
        d = ayin_son_is_gunu(t.year, t.month)
        for _ in range(11):
            d -= timedelta(days=1)
            while not is_gunu(d):
                d -= timedelta(days=1)
        return d == t.date()

    ctx = {"C": C, "H": H, "O": O, "gun": gun, "gram": gram, "ppf_net": ppf_net, "xu": xu,
           "ay_sonlari": ay_sonlari + ([gun] if ay_sonu and gun not in ay_sonlari else []),
           "EMA9": EMA9, "EMA21": EMA21, "IS_HACMI": IS_HACMI, "MOM": MOM, "SMA200": SMA200, "TAVAN": TAVAN, "PD_SIRA": PD_SIRA,
           "izinli": izinli, "tedbir": lambda t: tedbir_simdi if t == gun else tedbir_tarihte(t), "ayar": ayar, "limit_fiyat": limit_fiyat,
           "xu_ust": xu_ust, "altin_secimi": altin_secimi, "liste": liste, "ara_karar": ara_karar,
           "karar_tarihi_bul": karar_tarihi_bul, "son_ay_sonu": son_ay_sonu, "kar": kar_kotu}
    try:
        if yedek is not None:
            raise RuntimeError("Yahoo yok, gün içi fiyat eksik")
        golge_cikti = golge.hesapla(ctx, ayar["shadowStart"])
    except Exception as e:
        eski_g = json_oku(CIKTI, {}).get("shadow") or {}
        golge_cikti = eski_g if (yedek is not None or hala_eksik) and eski_g.get("started") else {"started": False, "start": ayar["shadowStart"], "error": f"{type(e).__name__}: {e}"}
        print("Gölge hatası:", f"{type(e).__name__}: {e}")
    if not golge_cikti["started"] and yedek is None:
        try:
            golge.prova(ctx, "2026-06-30")
        except Exception as e:
            print("Gölge provası hatası:", type(e).__name__, e)

    sonraki_ay_sonu = ayin_son_is_gunu(bugun.year, bugun.month)
    if sonraki_ay_sonu < bugun or (sonraki_ay_sonu == veri_tarihi and ay_sonu):
        y, a = (bugun.year + (bugun.month == 12), bugun.month % 12 + 1)
        sonraki_ay_sonu = ayin_son_is_gunu(y, a)

    # ---- önceki çalıştırmalar (sağlık paneli)
    eski = json_oku(CIKTI, {}).get("health", {}).get("runs", [])
    calisma = {"at": simdi.isoformat(timespec="minutes"), "dataDate": veri_tarihi.isoformat(),
               "sec": round(time.time() - t0), "warnings": len(uyarilar)}

    # ---- altın: geçmişteki benzer dönemler (haftada bir yenilenir; kararı etkilemez, hata ana akışı bozmaz)
    analog = json_oku(CIKTI, {}).get("gold", {}).get("analog")
    try:
        if not analog or (pd.Timestamp(veri_tarihi) - pd.Timestamp(analog["at"])).days >= 7:
            uzun = tek_seri("GC=F", period="max", zorunlu=False)
            if uzun is not None and len(uzun) > 1500:
                analog = altin_benzer(uzun, veri_tarihi)
            else:
                print("altın benzer dönemler: uzun geçmiş alınamadı, eski kayıt korunuyor")
    except Exception as e:
        print("altın benzer dönemler hesaplanamadı:", e)
    # ---- altın tetikleyici: sıradaki ay sonunda göreli kuralın gerektirdiği gram altın fiyatı (PPF getirisi şimdiki gibi kalırsa)
    tetik = None
    try:
        p12 = ppf_12(gun)
        once_g = [mm for mm in bosta_goreli if mm <= gun]
        goreli_son = bosta_goreli[once_g[-1]] if once_g else ayar["idleStart"]["pick"]
        if p12 is not None:
            T = pd.Timestamp(sonraki_ay_sonu)
            pay = ayar["idleMarginPts"] / 100
            hedef = p12 + pay if goreli_son == "PPF" else p12 - pay
            x = hedef / (1 - ayar["goldStopajPct"] / 100) if hedef > 0 else hedef
            brut = x + ayar["goldFeePct"] / 100
            taban = float(gram.asof(T - pd.Timedelta(days=365)))
            gerek, simdi_g = taban * (1 + brut), float(gram.asof(gun))
            tetik = {"date": T.date().isoformat(), "side": "giris" if goreli_son == "PPF" else "cikis",
                     "need": r2(gerek, 0), "now": r2(simdi_g, 0), "pct": r2((gerek / simdi_g - 1) * 100, 1), "ppf12": r2(p12 * 100, 1)}
    except Exception as e:
        print("altın tetikleyici hesaplanamadı:", e)
    # ---- Kıyas sekmesi: aylık seriler (günde bir; eksik kalan bir şey varsa her çalışmada yeniden dener; hata ana akışı bozmaz)
    try:
        eskik = json_oku("kiyas.json", {})
        konut_var = any(x is not None for x in (eskik.get("s", {}).get("ist") or [])) and any(x is not None for x in (eskik.get("s", {}).get("tr") or []))
        kaynaklar["kiyas"] = {"ok": True, "msg": None}
        if eskik.get("uretim") != bugun.isoformat() or not konut_var or eskik.get("hata"):
            yeni_k, kayit_k = kiyas.uret(eskik, bugun, lambda t: tek_seri(t, period="max", zorunlu=False), dict(TUFE_TAM), ppf_net,
                                         os.environ.get("EVDS_KEY", "").strip())
            json_yaz("kiyas.json", yeni_k)
            print("Kıyas:", " | ".join(kayit_k), "| hata:", yeni_k.get("hata"), "| tanı:", yeni_k.get("tani"))
            kaynaklar["kiyas"] = {"ok": not yeni_k.get("hata"), "msg": "; ".join(f"{k}: {v}" for k, v in (yeni_k.get("hata") or {}).items())[:160] or None}
    except Exception as e:
        print("Kıyas verisi hesaplanamadı:", type(e).__name__, e)
        kaynaklar["kiyas"] = {"ok": False, "msg": f"{type(e).__name__}: {e}"[:120]}
    # ---- konut nabzı verisi: kredi faizi, satış, kira (günde bir; yalnız bilgi kartı, hata ana akışı bozmaz)
    try:
        eski_kn = json_oku("konut.json", {})
        if eski_kn.get("uretim") != bugun.isoformat():
            yeni_kn, kaynaklar["konut"] = konut.uret(eski_kn, bugun, os.environ.get("EVDS_KEY", "").strip())
            json_yaz("konut.json", yeni_kn)
            print("Konut:", yeni_kn.get("son"), yeni_kn.get("hafta"), "|", kaynaklar["konut"])
        else:
            kaynaklar["konut"] = {"ok": True, "msg": None}
    except Exception as e:
        print("Konut verisi hesaplanamadı:", type(e).__name__, e)
        kaynaklar["konut"] = {"ok": False, "msg": f"{type(e).__name__}: {e}"[:120]}
    # ---- piyasa nabzı: yalnız bilgi kartı, hiçbir kararı etkilemez (hata ana akışı bozmaz)
    nabiz_cikti = json_oku(CIKTI, {}).get("nabiz")
    try:
        nabiz_cikti, kaynaklar["nabiz"] = nabiz.uret(gun, C, EMA9, EMA21, SMA200, lambda t: reel_faiz_hesapla(t, ppf_oran_seri, tufe_aylik), evds, nabiz_cikti)
        print("Nabız:", {k: (v if k != "gen" or not v else {a: b for a, b in v.items() if not a.startswith("seri")}) for k, v in nabiz_cikti.items()}, "|", kaynaklar["nabiz"])
    except Exception as e:
        print("Piyasa nabzı hesaplanamadı:", type(e).__name__, e)
        kaynaklar["nabiz"] = {"ok": False, "msg": f"{type(e).__name__}: {e}"[:120]}
    # ---- Türkiye'nin bugünkü düzeni: Merkez Bankası rezervi, fonlama, kur, reel kur (yalnız bilgi; hiçbir karara girmez, hata ana akışı bozmaz)
    duzen_cikti = json_oku(CIKTI, {}).get("duzen")
    try:
        rz, duzen_cikti, kaynaklar["duzen"] = duzen.uret(json_oku("rezerv.json", {}), gun, evds, ((nabiz_cikti or {}).get("faiz") or {}).get("simdi"), bugun)
        json_yaz("rezerv.json", rz)
        print("Düzen:", {k: v for k, v in duzen_cikti.items() if k != "seri"}, "|", kaynaklar["duzen"])
    except Exception as e:
        print("Düzen hesaplanamadı:", type(e).__name__, e)
        kaynaklar["duzen"] = {"ok": False, "msg": f"{type(e).__name__}: {e}"[:120]}
    # ---- kriz nöbeti: on iki tür, ikaz seviyesi, süren krizler, ikaz karnesi (yalnız bilgi; hiçbir karara girmez, hata ana akışı bozmaz)
    kriz_cikti = json_oku(CIKTI, {}).get("kriz")
    try:
        def abd(ticker, kod=None, period="5y"):                               # ABD piyasası akşam açıktır: bugünün yarım günü kullanılmaz
            s = tek_seri(ticker, period=period, zorunlu=False)
            if s is None and not kod:
                raise RuntimeError("alınamadı")
            s = ongoru.fred(kod) if s is None else s
            return s[s.index < pd.Timestamp(bugun)]
        kriz_cikti, kg, kaynaklar["kriz"] = kriz.uret(
            bugun, {"usd": lambda: usdtry, "usd_resmi": lambda: evds(["TP.DK.USD.A.YTL"], bugun - timedelta(days=21), bugun)[0]["TP.DK.USD.A.YTL"].dropna(),
                    "dunya": lambda: abd("^GSPC", "SP500"), "yz": lambda: abd("^IXIC", "NASDAQCOM"), "petrol": lambda: ongoru.fred("DCOILBRENTEU"), "vade": lambda: abd("BZ=F"),
                    "gpr": lambda: kriz.gpr_oku(http_al(kriz.GPR_URL, zaman=90)), "egri": lambda: ongoru.fred("T10Y3M"), "baa": lambda: ongoru.fred("BAA10Y"), "nfci": lambda: ongoru.fred("NFCI")},
            xu, json_oku("kiyas.json", {}), duzen_cikti, json_oku("kriz_haber.json", {}), json_oku("kriz_gecmis.json", None), kriz_cikti)
        json_yaz("kriz_gecmis.json", kg)
        print("Kriz nöbeti:", {k: v for k, v in kriz_cikti.items() if k not in ("T", "sinir")}, {k: {a: b for a, b in v.items() if a != "h"} for k, v in kriz_cikti["T"].items()}, "|", kaynaklar["kriz"])
    except Exception as e:
        print("Kriz nöbeti hesaplanamadı:", type(e).__name__, e)
        kaynaklar["kriz"] = {"ok": False, "msg": f"{type(e).__name__}: {e}"[:120]}
    # ---- nabız kartlarının «önümüzdeki dönem» bölümü: borsa, altın, konut (yalnız bilgi, hata ana akışı bozmaz)
    try:
        eski_on = (json_oku(CIKTI, {}).get("nabiz") or {}).get("on")
        nabiz_cikti = nabiz_cikti or {}
        def ay_reel(m):
            rf = reel_faiz(pd.Period(m, "M").end_time.normalize())
            return rf["real"] if rf else None
        nabiz_cikti["on"], kaynaklar["ongoru"], karne = ongoru.uret(gun, tek_seri, xu, gram, json_oku("kiyas.json", {}), json_oku("konut.json", {}), ayar,
                                                                     goreli_son == "PPF" if tetik else True, donem.endeks_duzelt, eski_on, json_oku("karne.json", {}), altin_durum, ay_reel)
        if karne:
            json_yaz("karne.json", karne)
        print("Öngörü:", {k: {a: b for a, b in (v or {}).items() if a in ("p", "ar", "ih", "son")} for k, v in nabiz_cikti["on"].items() if isinstance(v, dict)}, "|", kaynaklar["ongoru"])
    except Exception as e:
        print("Önümüzdeki dönem hesaplanamadı:", type(e).__name__, e)
        kaynaklar["ongoru"] = {"ok": False, "msg": f"{type(e).__name__}: {e}"[:120]}
    # ---- altını neyle alayım: borsadaki altın araçları (yalnız bilgi; altın mı PPF mi kararına girmez, hata ana akışı bozmaz)
    arac = (json_oku(CIKTI, {}).get("gold") or {}).get("arac")
    try:
        arac, kaynaklar["altinArac"] = altin_arac.uret(gun, evds, http_al, gram, arac, is_gunu)
        for x in (arac or {}).get("f", []) + ([{"k": "ALTIN.S1", **arac["s1"]}] if arac and arac.get("s1") else []):
            fon_fiyat.setdefault(x["k"], {"p": x["p"], "date": arac["date"]})
        print("Altın araçları:", arac, "|", kaynaklar["altinArac"])
    except Exception as e:
        print("Altın araçları hesaplanamadı:", type(e).__name__, e)
        kaynaklar["altinArac"] = {"ok": False, "msg": f"{type(e).__name__}: {e}"[:120]}
    # ---- altın açık mı, kapalı mı: parasız denenen kurallar ve sıçrama uyarısı (boştaki paranın yerini değiştirmez, hata ana akışı bozmaz)
    altin_ac, altin_sic = (json_oku(CIKTI, {}).get("gold") or {}).get("kural"), None
    try:
        altin_sic = altin_kural.sicrama(gram, C.index[C.index <= gun])
        def abd_gunluk(ticker, kod):
            s = tek_seri(ticker, zorunlu=False)
            return ongoru.fred(kod) if s is None else s
        altin_ac, kaynaklar["altinKural"] = altin_kural.uret(bugun, ons, usdtry, abd_gunluk("^TNX", "DGS10"), abd_gunluk("^IRX", "DTB3"), ppf_net, altin_secimi, ayar)
        print("Altın kuralı:", {k: v for k, v in altin_ac.items() if k != "acik"}, "| sıçrama", altin_sic, "|", kaynaklar["altinKural"])
    except Exception as e:
        print("Altın kuralı hesaplanamadı:", type(e).__name__, e)
        kaynaklar["altinKural"] = {"ok": False, "msg": f"{type(e).__name__}: {e}"[:120]}
    # ---- mercek: dünya borsaları, kaç hisse kazandırdı, herkesin parası (yalnız bilgi; hiçbir karara girmez, hata ana akışı bozmaz)
    try:
        mercek_cikti, kaynaklar["mercek"] = mercek.uret(gun, bugun, C, xu, usdtry, adet_s, lambda t: tek_seri(t, period="max", zorunlu=False),
                                                        lambda a, b: ppf_getiri(ppf_net, pd.Timestamp(a), pd.Timestamp(b), ayar["stopajPct"] / 100), evds, json_oku("mercek.json", {}), donem.endeks_duzelt)
        json_yaz("mercek.json", mercek_cikti)
        print("Mercek:", (mercek_cikti.get("dunya") or {}).get("don"), (mercek_cikti.get("hisse") or {}).get("d"), (mercek_cikti.get("para") or {}).get("stok"), ((mercek_cikti.get("para") or {}).get("borc") or {}).get("son"), "|", kaynaklar["mercek"])
    except Exception as e:
        print("Mercek hesaplanamadı:", type(e).__name__, e)
        kaynaklar["mercek"] = {"ok": False, "msg": f"{type(e).__name__}: {e}"[:120]}
    # ---- araştır: BIST 100, ons ve gram kartları, uzun fiyat serileri (yalnız bilgi; hiçbir karara girmez, hata ana akışı bozmaz)
    try:
        hs, es = IS_HACMI.loc[gun].where(C.loc[gun].notna()).rank(ascending=False), ppf_esik(gun)

        def iv_sart(k):                              # İvme'nin alım şartlarından tutmayanlar (bit) ve 12 aylık getiri (son ay hariç)
            m, x = MOM.loc[gun, k], C.loc[gun, k]
            yok = [not hs[k] <= ayar["universeTurnover"], PD_SIRA.loc[gun, k] > ayar["universeMcap"], izinli is not None and k not in izinli, not x > SMA200.loc[gun, k], not EMA9.loc[gun, k] > EMA21.loc[gun, k],
                   not TAVAN.loc[gun, k] <= TAVAN_EN_FAZLA, not m == m or (es is not None and not m > es), tedbir_simdi.get(k, {}).get("lv", 0) >= ayar["tedbirMinLevel"], k in geriledi]
            return [sum(1 << i for i, y in enumerate(yok) if y), None if m != m else r2(m * 100, 1)]
        ar_cikti, kaynaklar["arastir"] = arastir.uret(gun, bugun, C, xu, usdtry, lambda a, b: ppf_getiri(ppf_net, pd.Timestamp(a), pd.Timestamp(b), ayar["stopajPct"] / 100),
                                                      lambda g: arastir.uyelik(g, http_al), iv_sart, json_oku("arastir.json", {}), (json_oku(CIKTI, {}).get("ppf") or {}).get("idx"))
        ar_cikti["esik"] = None if es is None else r2(es * 100, 1)       # PPF eşiği bilinmiyorsa kart «geçti» demez
        try:                                                             # hisse kimliğinin sayıları; aksarsa kartların kalanı yine yazılır
            kaynaklar["kimlik"] = kimlik.isle(ar_cikti)
        except Exception as e:
            print("Kimlik hesaplanamadı:", type(e).__name__, e)
            kaynaklar["kimlik"] = {"ok": False, "msg": f"{type(e).__name__}: {e}"[:120]}
            for k_, v_ in (json_oku("arastir.json", {}).get("v") or {}).items():
                if k_ in ar_cikti["v"]:
                    ar_cikti["v"][k_].update({a: v_[a] for a in ("k", "z", "g12") if a in v_ and a not in ar_cikti["v"][k_]})   # dünkü sayılar kalır
        json_yaz("arastir.json", ar_cikti)
        try:                                                             # şirket bilançoları (KAP): yeni raporlar okunur, oranlar bugünkü fiyatla yenilenir; aksarsa dünkü dosya kalır
            kaynaklar["sirket"] = sirket.isle(ar_cikti)
        except Exception as e:
            print("Şirket verisi hesaplanamadı:", type(e).__name__, e)
            kaynaklar["sirket"] = {"ok": False, "msg": f"{type(e).__name__}: {e}"[:120]}
        print("Araştır:", len(ar_cikti["v"]), "kart | liste", ar_cikti["liste"], "|", kaynaklar["arastir"], "| kimlik", kaynaklar["kimlik"], "| şirket", kaynaklar["sirket"])
    except Exception as e:
        print("Araştır hesaplanamadı:", type(e).__name__, e)
        kaynaklar["arastir"] = {"ok": False, "msg": f"{type(e).__name__}: {e}"[:120]}
    # ---- geçmişte benzer dönemler (yalnız bilgi kartı; karara girmez, hata ana akışı bozmaz)
    donem_cikti = json_oku(CIKTI, {}).get("donem")
    try:
        donem_cikti, kaynaklar["donem"] = donem.uret(gun, tek_seri, altin_benzer, json_oku("kiyas.json", {}), donem_cikti)
        print("Dönemler:", {g: {k: v for k, v in donem_cikti[g].items() if k != "eps"} for g in ("borsa", "altin")}, "|", kaynaklar["donem"])
    except Exception as e:
        print("Benzer dönemler hesaplanamadı:", type(e).__name__, e)
        kaynaklar["donem"] = {"ok": False, "msg": f"{type(e).__name__}: {e}"[:120]}
    # ---- Öğren ekranındaki bilgilerin aylık yeniden sayımı (yeni enflasyon gelince bir kez; karara girmez, hata ana akışı bozmaz)
    try:
        yeni_o, kaynaklar["ogren"] = ogren.uret(tek_seri, json_oku("kiyas.json", {}), json_oku("ogren_say.json", {}), donem.endeks_duzelt)
        if yeni_o:
            json_yaz("ogren_say.json", yeni_o)
            print("Öğren sayımı:", yeni_o["ay"], "| değişen:", [g for g in yeni_o["gec"] if g["ay"] == yeni_o["ay"]])
    except Exception as e:
        print("Öğren sayımı yapılamadı:", type(e).__name__, e)
        kaynaklar["ogren"] = {"ok": False, "msg": f"{type(e).__name__}: {e}"[:120]}
    # ---- haftanın zinciri (yalnız öğretir; hafta bitince ve sonraki ilk iş gününde hesaplanır, hata ana akışı bozmaz)
    try:
        bitti = islem_gunu.isocalendar()[:2] != veri_tarihi.isocalendar()[:2]
        yeni_h, kaynaklar["hafta"] = hafta.uret(tek_seri, xu, json_oku("hafta.json", {}), veri_tarihi, bitti, donem.endeks_duzelt)
        if yeni_h:
            json_yaz("hafta.json", yeni_h)
            print("Haftanın zinciri:", yeni_h["hafta"], [(x["id"], x["y"], x["ok"]) for x in yeni_h["H"]])
    except Exception as e:
        print("Haftanın zinciri hesaplanamadı:", type(e).__name__, e)
        kaynaklar["hafta"] = {"ok": False, "msg": f"{type(e).__name__}: {e}"[:120]}
    # ---- grafik verisi ve sektör haritası (yalnız gösterim, hata ana akışı bozmaz)
    harita_cikti = json_oku(CIKTI, {}).get("harita")
    try:
        json_yaz("grafik.json", grafik.uret(gun, tek_seri, donem.endeks_duzelt, xu, donem_cikti, json_oku("grafik.json", {}),
                                             json_oku("olaylar.json", {}), json_oku("kiyas.json", {}), ongoru.abd_reel))
        kaynaklar["grafik"] = {"ok": True, "msg": None}
    except Exception as e:
        print("Grafik verisi hazırlanamadı:", type(e).__name__, e)
        kaynaklar["grafik"] = {"ok": False, "msg": f"{type(e).__name__}: {e}"[:120]}
    try:
        sek = json_oku("sektor.json", {})
        if grafik.sektorleri_tamamla([k for k in PD_SIRA.columns if PD_SIRA[k].iloc[-1] <= 400], sek):
            json_yaz("sektor.json", sek)
        harita_cikti = {"t": veri_tarihi.isoformat(), "s": grafik.harita(C, adet_s.dropna().to_dict(), sek)}
        print("Sektörler (1 ay):", {x["k"]: x.get("a") for x in harita_cikti["s"]})
        try:                                                                  # önümüzdeki 3 ayın sektör beklentisi: ayda iki kez, yalnız bilgi
            bek, ozet = sektor_beklenti.uret(C, IS_HACMI, sek, xu, veri_tarihi, sonraki_is_gunu, json_oku("sektor_beklenti.json", {}))
            json_yaz("sektor_beklenti.json", bek)
            harita_cikti["bek"] = ozet
            print("Sektör beklentisi:", ozet["d"], "öne", ozet["u"], "geride", ozet["a"], "| karne", ozet["kar"])
        except Exception as e:
            print("Sektör beklentisi hesaplanamadı:", type(e).__name__, e)
            harita_cikti["bek"] = ((json_oku(CIKTI, {}).get("harita") or {}).get("bek"))
    except Exception as e:
        print("Sektör haritası hesaplanamadı:", type(e).__name__, e)
    # ---- beklenen reel faiz (yalnız bilgi kartı)
    try:
        rf = reel_faiz(gun)
        bek_cikti = beklenti.cikti(bilgi, rf["rate"] if rf else None, enflasyon_12, tufe_aylik, lambda a: pd.Period(a, "M"))
    except Exception as e:
        print("Beklenti kartı hesaplanamadı:", type(e).__name__, e)
        bek_cikti = None
    # ---- beklenti ekranı: tahminlerin ortalaması, yanılma payı, güven puanı (yalnız bilgi; karara girmez, hata ana akışı bozmaz)
    tahmin_cikti = json_oku(CIKTI, {}).get("tahmin")
    try:
        rt = reel_faiz(gun)
        seri_t, tahmin_cikti, kaynaklar["tahmin"] = tahmin.uret(json_oku("tahmin_seri.json", {}), json_oku("kurum_tahmin.json", {}), bugun, evds, tufe_aylik,
                                                                {"ons": ons, "usd": usdtry, "bist": xu}, (rt["rate"], ayar["stopajPct"]) if rt else None)
        json_yaz("tahmin_seri.json", seri_t)
        ay_t, son_t = tahmin_cikti["ank"], (bilgi.get("bek") or {}).get("son")
        if son_t and ay_t > son_t["ay"]:                                      # anketin raporu indirilemediyse aynı rakamlar EVDS'ten tamamlanır
            s_t = seri_t["S"]
            bilgi["bek"]["son"] = {"ay": ay_t, "enf12": s_t["E12"][ay_t], "onceki": s_t["E12"].get(tahmin.ek(ay_t, -1)), "faiz": s_t["F0"].get(ay_t), "faiz12": s_t["F12"].get(ay_t)}
            bilgi["bek"].setdefault("gecmis", {})[ay_t] = s_t["E12"][ay_t]
            json_yaz(BILGI_DOSYASI, bilgi)
            bek_cikti = beklenti.cikti(bilgi, rt["rate"] if rt else None, enflasyon_12, tufe_aylik, lambda a: pd.Period(a, "M"))
            kaynaklar["beklenti"] = {"ok": True, "msg": None, "date": ay_t}
        print("Beklentiler:", {k: [(h["h"], h["o"], h["g"]["p"]) for h in v["H"]] for k, v in tahmin_cikti["L"].items()}, "| 100 TL", tahmin_cikti["yuz"], "|", kaynaklar["tahmin"])
    except Exception as e:
        print("Beklenti ekranı hesaplanamadı:", type(e).__name__, e)
        kaynaklar["tahmin"] = {"ok": False, "msg": f"{type(e).__name__}: {e}"[:120]}
    haftalik = gram.resample("W").last().tail(53)
    haftalik_sma = gram_sma.resample("W").last().tail(53)
    tedbir_cikti = {k: {"lv": v["lv"], "ad": v["ad"], "son": v.get("son"), "src": v.get("kaynak")} for k, v in tedbir_simdi.items()}
    veri = {
        "version": 4,
        "updated": simdi.isoformat(timespec="minutes"),
        "dataDate": veri_tarihi.isoformat(),
        "execDate": islem_gunu.isoformat(),
        "isMonthEnd": bool(ay_sonu),
        "nextMonthEnd": sonraki_ay_sonu.isoformat(),
        "warnings": uyarilar,
        "config": {k: ayar[k] for k in ("ppfCode", "goldCodes", "ppfFeePct", "ppfSpreadPct", "stopajPct", "costPct", "shadowStart",
                                       "universeTurnover", "universeMcap", "segments", "tedbirMinLevel", "capPct", "trimToPct",
                                       "sellLimitPct", "goldFeePct", "goldStopajPct", "idleMarginPts", "idleStart",
                                       "realRateRule", "realRateThresholdPct", "karRule")},
        "market": piyasa,
        "nabiz": nabiz_cikti, "duzen": duzen_cikti, "kriz": kriz_cikti, "donem": donem_cikti, "bek": bek_cikti, "tahmin": tahmin_cikti, "harita": harita_cikti,
        "ppf": {"source": "evds" if ppf_net is not None else None, "rate1m": r2(ppf_oran, 2), "basis": ppf_kaynak,
                "dailyNet": round(float(ppf_net.iloc[-1]) * 100, 5) if ppf_net is not None else None,
                "ret12": r2(ppf_12(gun) * 100, 1) if ppf_net is not None else None,
                "ytd": r2(ppf_getiri(ppf_net, pd.Timestamp(veri_tarihi.year - 1, 12, 31), gun, ayar["stopajPct"] / 100) * 100, 2)
                if ppf_net is not None else None,
                "idx": ppf_endeksi(ppf_net, ayar["stopajPct"] / 100)},
        "xuYtd": r2((xu_son / float(xu[xu.index.year < veri_tarihi.year].iloc[-1]) - 1) * 100, 2)
        if (xu.index.year < veri_tarihi.year).any() else None,
        "gold": {"today": altin_durum(gun), "decision": altin_karar,
                 "altins1Limit": r2(float(gram.asof(gun)) * 1.04 / 100, 2), "funds": fon_fiyat, "arac": arac,
                 "kural": altin_ac, "sic": altin_sic,
                 "analog": analog,
                 "trigger": tetik,
                 "chart": {"gram": [r2(x, 0) for x in haftalik.values], "sma": [r2(x, 0) for x in haftalik_sma.values],
                           "from": haftalik.index[0].date().isoformat(), "to": haftalik.index[-1].date().isoformat()}},
        "decision": karar,
        "list": liste(gun, guncel=True),
        "universe": {"turnover": ayar["universeTurnover"], "mcap": ayar["universeMcap"],
                     "segment": {"ok": izinli is not None, "src": pazar.get("src") if pazar else None,
                                 "date": pazar.get("date") if pazar else None, "n": len(izinli) if izinli else 0},
                     "mcapKnown": r2(adet_s.notna().mean() * 100, 0)},
        "tedbir": tedbir_cikti,
        "tedbirInfo": {"ok": bool(kap.get("ok")), "at": kap.get("alindi"), "forDate": islem_gunu.isoformat(),
                       "n": len(tedbir_cikti), "bistDate": pazar.get("date") if pazar else None},
        "stocks": hisseler,
        "events": {"splits": bolunme_cikti(ham_c, ozs), "dividends": temettu_olaylari(gun)},
        "bekle": bekle,
        "shadow": golge_cikti,
        "cpi": bilgi.get("tufe"),
        "health": {"sources": kaynaklar, "checks": kontroller, "missingDays": eksik,
                   "runs": (eski + [calisma])[-15:]},
    }
    json_yaz(CIKTI, veri)
    try:                                             # hata ana akışı bozmaz
        json_yaz(SONFIYAT_DOSYASI, son_fiyatlar(C, H, O, list(hisseler), ayar["sellLimitPct"]))
    except Exception as e:
        print("Son fiyatlar yazılamadı:", type(e).__name__, e)
    print("Yazıldı:", CIKTI, "| veri", veri_tarihi, "| karar", karar["date"], tur, "| piyasa", piyasa["ok"],
          "| PPF eşiği", karar["ppfThr"], "| boştaki para", altin_karar["pick"], f"(fark {altin_karar['gap']})",
          "| evren", karar["scanned"], "| uygun", karar["eligible"], "| tedbirli", len(tedbir_cikti),
          "| pazar", pazar.get("src") if pazar else None, pazar.get("date") if pazar else None,
          "| KAP", "tamam" if kap.get("ok") else kap.get("hata"),
          "| adet", adet_durum, "| süre", calisma["sec"], "sn")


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
        if os.environ.get("FIREBASE_SA", "").strip() and datetime.now(TR).hour >= 20:   # günün son denemesi de olmadıysa telefona haber ver
            import subprocess
            subprocess.run([sys.executable, "-m", "pip", "install", "--quiet", "firebase-admin"], check=False)
            subprocess.run([sys.executable, "bildirim.py", "--hata"], check=False)
        sys.exit(1)
    else:
        if os.path.exists("motor_hata.txt"):
            os.remove("motor_hata.txt")
