"""Veri yedekleri: Yahoo çalışmazsa kullanılacak kendi fiyat arşivimiz ve BIST100'ün eksik kapanışı için ikinci, üçüncü kaynak.

Arşiv (arsiv/ klasörü) haftada bir yazılır: son iki yılın düzeltilmiş kapanışları, son 130 günün işlem adedi, endeks, ons ve dolar.
Yahoo gelmezse motor arşivi okur, aradaki günleri Borsa İstanbul'un resmi bülteninden ekler. En fazla 45 iş günü böyle gidebilir.
"""
import os

import numpy as np
import pandas as pd

KLASOR = "arsiv"
HACIM_GUN = 130
EN_FAZLA_GUN = 45      # arşivden sonra bültenle doldurulabilecek iş günü
LIMIT = 10.5           # endeks bir günde en çok bu kadar oynayabilir (yüzde, günlük ±%10 fiyat sınırı)


def _yol(ad):
    return os.path.join(KLASOR, ad + ".csv")


def yaz(ham_c, v, seriler, simdi_gun):
    """Haftada bir yazar; yazdıysa True. Satır gün, sütun hisse: her hafta yalnız sona birkaç satır eklenir."""
    son = tarih()
    if son is not None and (simdi_gun - son).days < 7:
        return False
    os.makedirs(KLASOR, exist_ok=True)
    c = ham_c.sort_index(axis=1)
    for ad, t in (("kapanis", c), ("hacim", v.reindex(index=c.index, columns=c.columns).iloc[-HACIM_GUN:]), ("seri", pd.DataFrame(seriler).loc[c.index[0]:])):
        t.to_csv(_yol(ad), float_format="%.6g", date_format="%Y-%m-%d", index_label="gun")
    return True


def tarih():
    try:
        with open(_yol("kapanis"), "rb") as f:
            f.seek(0, 2)
            f.seek(max(0, f.tell() - 60000))
            return pd.Timestamp(f.read().decode("utf-8", "ignore").strip().split("\n")[-1].split(",")[0])
    except Exception:
        return None


def kodlar():
    """Arşivdeki hisse kodları (yalnız başlık satırı okunur)."""
    try:
        with open(_yol("kapanis"), encoding="utf-8") as x:
            return x.readline().strip().split(",")[1:]
    except Exception:
        return []


def oku():
    """{c, v, h, o, seri} ya da None."""
    try:
        al = lambda ad: pd.read_csv(_yol(ad), index_col=0, parse_dates=True)
        c, v, s = al("kapanis").astype(float), al("hacim").astype(float), al("seri").astype(float)
        if c.shape[1] < 300 or len(c) < 260:
            return None
        bos = pd.DataFrame(np.nan, index=c.index, columns=c.columns)
        return {"c": c, "v": v.reindex(index=c.index, columns=c.columns), "h": bos.copy(), "o": bos.copy(), "seri": s}
    except Exception as e:
        print("Fiyat arşivi okunamadı:", type(e).__name__, e)
        return None


def seri_uzat(s, ek):
    """Kendi serimizin sonuna resmi kaynağın yalnız sonraki günlerini ekler."""
    if ek is None or not len(ek):
        return s
    ek = ek.dropna()
    return pd.concat([s, ek[ek.index > s.index[-1]]]).sort_index()


def _yahoo_anlik():
    """Yahoo'nun anlık endeks bilgisi: (gün, saat, fiyat, günlük değişim yüzdesi). Geçmiş tablosunda eksik gün burada bulunabilir."""
    import yfinance as yf
    t = yf.Ticker("XU100.IS")
    t.history(period="5d")
    m = t.history_metadata
    z = pd.Timestamp(m["regularMarketTime"])
    if z.tzinfo is None:
        z = z.tz_localize("UTC")
    z = z.tz_convert("Europe/Istanbul")
    return pd.Timestamp(z.date()), z.hour * 60 + z.minute, float(m["regularMarketPrice"]), float(m["regularMarketChangePercent"])


def endeks_tamamla(xu, gunler, evds, anlik=_yahoo_anlik):
    """BIST100'ün eksik kapanışlarını önce TCMB'den, sonra Yahoo'nun anlık değerinden tamamlar.

    gunler: hisse verisi olan son iş günleri. Döner: (seri, {ok, eklenen, kaynak, eksik, msg}).
    Önceki güne göre %10,5'ten büyük fark veren değer kullanılmaz."""
    rapor = {"ok": True, "eklenen": [], "kaynak": None, "eksik": [], "msg": None}
    eksik = [g for g in gunler if g not in xu.index]
    if not eksik:
        return xu, rapor
    hata = []

    def ekle(g, x, kaynak):
        nonlocal xu
        once = xu[xu.index < g]
        if not len(once) or not np.isfinite(x) or abs(x / float(once.iloc[-1]) - 1) * 100 > LIMIT * max(1, len([e for e in gunler if once.index[-1] < e <= g])):
            hata.append(f"{kaynak} {g.date()} değeri tutarsız")
            return
        xu = pd.concat([xu, pd.Series([float(x)], index=[g])]).sort_index()
        rapor["eklenen"].append(g.date().isoformat())
        rapor["kaynak"] = kaynak if rapor["kaynak"] in (None, kaynak) else rapor["kaynak"] + ", " + kaynak

    d, h = evds(["TP.MK.F.BILESIK"], (eksik[0] - pd.Timedelta(days=7)).date(), gunler[-1].date())
    if h:
        hata.append(f"TCMB: {h}")
    e = d["TP.MK.F.BILESIK"].dropna() if d else pd.Series(dtype=float)
    for g in eksik:
        if g in e.index:
            ekle(g, float(e.loc[g]), "TCMB")
    kalan = [g for g in eksik if g not in xu.index]
    if kalan:
        try:
            gun, dk, fiyat, yuzde = anlik()
            if gun in kalan and dk >= 18 * 60 + 5:
                ekle(gun, fiyat, "Yahoo anlık")
            elif gun > kalan[-1] and len(pd.bdate_range(kalan[-1], gun)) <= 6 and gunler[-1] == kalan[-1]:
                ekle(kalan[-1], fiyat / (1 + yuzde / 100), "Yahoo anlık")   # bugünkü fiyat ve günlük değişimden önceki kapanış
        except Exception as ex:
            hata.append(f"Yahoo anlık: {type(ex).__name__}")
    rapor["eksik"] = [g.date().isoformat() for g in eksik if g not in xu.index]
    rapor["ok"] = gunler[-1] in xu.index
    rapor["msg"] = "; ".join(hata)[:160] or None
    return xu, rapor


def karar_kesin(uzaklik_yuzde, eksik_gun):
    """Kapanış bilinmese de borsa şartı değişebilir mi? Uzaklık, sondaki eksik günlerde oynanabilecek en büyük hareketten büyükse değişemez."""
    e = (1 + LIMIT / 100) ** eksik_gun if uzaklik_yuzde < 0 else (1 - LIMIT / 100) ** eksik_gun
    x = (1 + uzaklik_yuzde / 100) * e
    return x < 1 if uzaklik_yuzde < 0 else x > 1
