"""Kıyas sekmesi için aylık seriler (kiyas.json).

Altın (gram, TL), PPF (net), dolar/TL, BIST100, TÜFE ve konut fiyat endeksi (Türkiye ve İstanbul) için
ay sonu değerleri. Yalnız tamamlanmış aylar yazılır. Bir kaynak alınamazsa o serinin eski değerleri korunur.
Anahtarlar kodda durmaz: EVDS_KEY ortam değişkeninden okunur.
"""
import json
import os
import re
import urllib.request

import pandas as pd

BASLANGIC = "2010-01"
ONS_GRAM = 31.1035
KFE_ADAYLAR = {"tr": ["TP.KFE.TR"], "ist": ["TP.KFE.TR10"]}
EVDS_TABAN = "https://evds3.tcmb.gov.tr/igmevdsms-dis/"


# ---------------------------------------------------------------- yardımcılar
def ay_sonu(s, bitis_ay):
    """Günlük seriden ay sonu değerleri; yalnız tamamlanmış aylar (bitis_ay dahil değil)."""
    s = s.dropna()
    s = s[~s.index.duplicated(keep="last")].sort_index()
    m = s.groupby(s.index.to_period("M")).last()
    m.index = m.index.strftime("%Y-%m")
    return {k: float(v) for k, v in m.items() if BASLANGIC <= k < bitis_ay}


def ay_anahtari(t):
    t = str(t).strip()
    m = re.match(r"^(\d{4})-(\d{1,2})$", t)
    if m:
        return f"{m.group(1)}-{int(m.group(2)):02d}"
    m = re.match(r"^(\d{1,2})-(\d{1,2})-(\d{4})$", t)
    if m:
        return f"{m.group(3)}-{int(m.group(2)):02d}"
    return None


def evds_ham(yol, anahtar):
    req = urllib.request.Request(EVDS_TABAN + yol, headers={"key": anahtar, "User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=40) as r:
        return json.load(r)


def evds_aylik(kod, bugun, anahtar):
    """Tek bir EVDS serisini {'YYYY-MM': değer} olarak döndürür; (veri, hata)."""
    yol = f"series={kod}&startDate=01-01-2009&endDate={bugun:%d-%m-%Y}&type=json"
    try:
        js = evds_ham(yol, anahtar)
    except Exception as e:
        return None, f"{kod}: ulaşılamadı ({type(e).__name__})"
    if not isinstance(js, dict) or "items" not in js:
        return None, f"{kod}: beklenmeyen yanıt"
    kol = kod.replace(".", "_")
    out = {}
    for it in js["items"]:
        ay, x = ay_anahtari(it.get("Tarih")), it.get(kol)
        if ay and x not in (None, ""):
            out[ay] = float(x)
    if len(out) < 24:
        return None, f"{kod}: veri az ({len(out)} ay)"
    return out, None


def evds_liste(anahtar, grup="bie_kfe"):
    """Seri kodları bilinmiyorsa teşhis için EVDS'ten veri grubunun seri listesini ister (en çok 40 kayıt)."""
    for yol in (f"serieList/type=json&code={grup}",):
        try:
            js = evds_ham(yol, anahtar)
            if isinstance(js, list) and js:
                return [[x.get("SERIE_CODE"), (x.get("SERIE_NAME") or "")[:70]] for x in js][:40]
        except Exception:
            continue
    return None


def tufe_endeksi(aylik, bitis_ay):
    """Aylık % değişimlerden 2009-12 = 100 olan endeks ve varsa ilk eksik ay (endeks oradan önce durur)."""
    seviye, out = 100.0, {}
    ay = BASLANGIC
    while ay < bitis_ay:
        if ay not in aylik:
            return out, ay
        seviye *= 1 + aylik[ay] / 100
        out[ay] = seviye
        y, m = int(ay[:4]), int(ay[5:])
        ay = f"{y + (m == 12)}-{m % 12 + 1:02d}"
    return out, None


def ppf_aylik(eski_ppf, ppf_net, bitis_ay):
    """Eski ay sonu seviyelerini PPF'nin günlük net getirisiyle ilerletir (yalnız tamamlanmış aylar)."""
    out = dict(eski_ppf)
    if ppf_net is None or not len(eski_ppf):
        return out
    son = max(out)
    gunluk = ppf_net.copy()
    gunluk.index = pd.to_datetime(gunluk.index)
    ay = son
    while True:
        y, m = int(ay[:4]), int(ay[5:])
        ay = f"{y + (m == 12)}-{m % 12 + 1:02d}"
        if ay >= bitis_ay:
            break
        dilim = gunluk[gunluk.index.to_period("M").strftime("%Y-%m") == ay]
        if len(dilim) < 25:
            break
        out[ay] = out[max(out)] * float((1 + dilim).prod())
    return out


# ---------------------------------------------------------------- ana işlev
def uret(eski, bugun, getir, tufe_aylik, ppf_net, evds_anahtar=""):
    """eski: önceki kiyas.json (ya da {}); getir(ticker): uzun geçmişli günlük seri ya da None.
    (yeni_kiyas, kayıt satırları) döndürür."""
    bitis = f"{bugun:%Y-%m}"
    log, hata, kaynak = [], {}, {}
    eski_s = (eski or {}).get("s", {})
    eski_ay = (eski or {}).get("ay", [])
    eski_d = {k: {a: v for a, v in zip(eski_ay, vals) if v is not None} for k, vals in eski_s.items()}
    yeni = {}

    ons, usd, xu = getir("GC=F"), getir("TRY=X"), getir("XU100.IS")
    if ons is not None and usd is not None and len(ons) > 1500 and len(usd) > 1500:
        gun = ons.index.union(usd.index)
        gram = (ons.reindex(gun).ffill() * usd.reindex(gun).ffill() / ONS_GRAM).dropna()
        yeni["altin"] = ay_sonu(gram, bitis)
        kaynak["altin"] = "GC=F × TRY=X ÷ 31,1035"
    else:
        hata["altin"] = "ons ya da kur alınamadı"
    if usd is not None and len(usd) > 1500:
        yeni["usd"] = ay_sonu(usd, bitis)
        kaynak["usd"] = "TRY=X"
    else:
        hata["usd"] = "kur alınamadı"
    if xu is not None and len(xu) > 1500:
        yeni["bist"] = ay_sonu(xu, bitis)
        kaynak["bist"] = "XU100.IS (temettü hariç)"
    else:
        hata["bist"] = "BIST100 alınamadı"

    if tufe_aylik:
        t, eksik_ay = tufe_endeksi(tufe_aylik, bitis)
        gecen_ay = f"{bugun.year - (bugun.month == 1)}-{(bugun.month - 2) % 12 + 1:02d}"
        if t:
            yeni["tufe"] = t
            kaynak["tufe"] = "TCMB TÜFE tablosu (aylık %)"
        # biten ayın enflasyonu izleyen ayın ilk günlerinde açıklanır (3'ü, tatile denk gelirse birkaç gün sonra): o güne kadar eksik olması olağan
        if eksik_ay and not (eksik_ay == gecen_ay and bugun.day <= 6):
            hata["tufe"] = "TÜFE tablosunda eksik ay var"
    else:
        hata["tufe"] = "TÜFE tablosu alınamadı"

    # 2019-2025: para piyasası fonlarının gerçek yıllık ortalaması (24 Aralık 2026'da düzeltildi, EK 41). Önceki seri yıllık ortalama faizi
    # tek seferde yazdığı için düşüktü (2023: %20,5 yerine %27,3; 2024: %42,5 yerine %49,9). 2026'dan beri TLREF'ten günlük.
    yeni["ppf"] = ppf_aylik(eski_d.get("ppf", {}), ppf_net, bitis)
    kaynak["ppf"] = "2019-2025 fonların gerçek ortalama getirisi, sonra TLREF (stopaj sonrası)"

    tani = None
    for ad, kodlar in KFE_ADAYLAR.items():
        if not evds_anahtar:
            hata[ad] = "EVDS anahtarı tanımlı değil"
            continue
        for kod in kodlar:
            v, h = evds_aylik(kod, bugun, evds_anahtar)
            if v is not None:
                yeni[ad] = {k: x for k, x in v.items() if BASLANGIC <= k < bitis}
                kaynak[ad] = f"EVDS {kod}"
                hata.pop(ad, None)
                break
            hata[ad] = h
    if any(k in hata for k in ("tr", "ist")) and evds_anahtar:
        tani = evds_liste(evds_anahtar)

    # her seri için: yeni değerler eskinin üstüne yazılır (konut revizyonları dahil), eksikler eskiden doldurulur
    ay_hepsi = set()
    birlesik = {}
    for k in ("altin", "ppf", "ist", "tr", "usd", "bist", "tufe"):
        d = dict(eski_d.get(k, {}))
        d.update(yeni.get(k, {}))
        d = {a: v for a, v in d.items() if BASLANGIC <= a < bitis}
        birlesik[k] = d
        ay_hepsi |= set(d)
    aylar = []
    ay = BASLANGIC
    while ay < bitis:
        aylar.append(ay)
        y, m = int(ay[:4]), int(ay[5:])
        ay = f"{y + (m == 12)}-{m % 12 + 1:02d}"
    cikti = {"uretim": bugun.isoformat(), "ay": aylar,
             "s": {k: [round(birlesik[k][a], 4) if a in birlesik[k] else None for a in aylar] for k in birlesik},
             "kaynak": {**(eski or {}).get("kaynak", {}), **kaynak}}
    if hata:
        cikti["hata"] = hata
    if tani:
        cikti["tani"] = tani
    for k, v in cikti["s"].items():
        n = sum(1 for x in v if x is not None)
        son = next((aylar[i] for i in range(len(v) - 1, -1, -1) if v[i] is not None), None)
        log.append(f"{k}: {n} ay, son {son}")
    return cikti, log
