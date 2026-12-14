"""Telefon bildirimleri (isteğe bağlı).

Motor çalıştıktan sonra GitHub Actions tarafından çalıştırılır. Firebase'deki portföyünü okur,
data.json'daki kararlara göre kısa bir mesaj hazırlar ve telefonuna gönderir.
Aynı veri günü için ikinci kez bildirim göndermez.

Gerekli gizli değişken: FIREBASE_SA (Firebase hizmet hesabı anahtarının JSON içeriği)
İsteğe bağlı: BILDIRIM_EPOSTA (virgülle ayrılmış e-posta listesi; sadece bu kullanıcılara gönderilir)
Bu dosya emir göndermez, sadece bilgi verir.
"""
import json
import os
import sys
from datetime import datetime, timedelta, timezone

from motor import is_gunu, sonraki_is_gunu

TR = timezone(timedelta(hours=3))
GUNLER = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"]
AYLAR = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"]
HISSE_SAYISI = 10


def kisa_tarih(s):
    y, a, g = (int(x) for x in s.split("-"))
    return f"{g} {AYLAR[a - 1]}"


def yuzde(x):
    return ("+%" if x >= 0 else "−%") + f"{abs(x):.1f}".replace(".", ",")


def tl(x):
    return f"{x:,.0f}".replace(",", ".") + " TL"


def portfoy(u):
    try:
        return json.loads((u.get("veri") or {}).get("pf") or "null") or {}
    except Exception:
        return {}


def ppf_esik(D, u):
    """Uygulamadaki gibi: önce kullanıcının o ay için girdiği PPF getirisi, sonra motorun EVDS değeri."""
    try:
        el = json.loads((u.get("veri") or {}).get("ppfElle") or "null")
    except Exception:
        el = None
    ay = D["decision"]["monthEnd"][:7]
    if el and el.get("ay") == ay and el.get("v") is not None:
        net = el["v"] / 100 * (1 - D["config"]["stopajPct"] / 100)
        return ((1 + net) ** (11 / 12) - 1) * 100, net * 100
    if D["decision"].get("ppfThr") is not None:
        return D["decision"]["ppfThr"], D["gold"]["decision"].get("ppf12")
    return None, None


def mesaj_olustur(D, u, simdi):
    bugun = simdi.date()
    veri_gunu = D["dataDate"]
    if veri_gunu < bugun.isoformat():
        if is_gunu(bugun) and simdi.hour >= 20:
            return {"key": "eski-" + bugun.isoformat(), "title": "Bugünün verisi gelmedi",
                    "body": "Motor bugünün borsa verisini alamadı. Uygulamada Sistem durumu'na bak; veri gelene kadar işlem yapma."}
        return None

    pf = portfoy(u)
    elde = [h for h in pf.get("holdings", []) if h.get("lot", 0) > 0 or h.get("eksik")]
    kodlar = [h["code"] for h in elde]
    S = D["stocks"]
    K = D["decision"]
    satis, alis, notlar = [], [], []

    for h in elde:
        s = S.get(h["code"])
        if s and s.get("x"):
            satis.append(h["code"])

    if K.get("isToday"):
        esik, ppf12 = ppf_esik(D, u)
        if K["marketOk"]:
            if esik is None:
                notlar.append("Alım listesi için PPF getirisini gir")
            else:
                aday = [x["code"] for x in K["ranked"] if x["mom"] > esik]
                liste = aday[:HISSE_SAYISI]
                if K["kind"] == "aysonu":
                    satis = sorted(set(satis) | {k for k in kodlar if k not in liste})
                kalan = [k for k in kodlar if k not in satis]
                bos = max(0, HISSE_SAYISI - len(kalan))
                alis = [k for k in aday if k not in kodlar][:bos]
        elif K["kind"] == "aysonu":
            satis = sorted(set(kodlar))
        if K["kind"] == "aysonu":
            gd = D["gold"]["decision"]
            if ppf12 is not None and gd.get("ret12m") is not None:
                secim = "altın fonu" if gd["ret12m"] > ppf12 else "PPF"
                notlar.append(f"Boştaki para: {secim}")

    olay = [e["code"] for e in D.get("events", {}).get("splits", []) if e["date"] == veri_gunu and e["code"] in kodlar]
    if olay:
        notlar.append(", ".join(olay) + ": bedelsiz/bölünme, lot sayını gir")
    riskli = [k for k in alis if S.get(k, {}).get("tr")]
    if riskli:
        notlar.append(", ".join(riskli) + " tedbir riski, kontrol et")

    from datetime import date as _d
    x = sonraki_is_gunu(_d.fromisoformat(veri_gunu))
    gun_adi = "yarın" if (x - bugun).days == 1 else GUNLER[x.weekday()]
    if satis or alis:
        if K.get("isToday") and K["kind"] == "erken":
            baslik = "Erken giriş kararı"
        elif K.get("isToday"):
            baslik = "Ay sonu kararı"
        else:
            baslik = f"{len(satis) + len(alis)} işlem var"
        parca = []
        if satis:
            parca.append("SAT " + ", ".join(satis))
        if alis:
            parca.append("AL " + ", ".join(alis))
        govde = " · ".join(parca + notlar) + f". İşlemler {gun_adi} kapanışa yakın; ayrıntı uygulamada."
        return {"key": f"islem-{veri_gunu}", "title": baslik, "body": govde}

    # işlem yoksa kısa günlük özet
    once = simdi_deger = 0.0
    for h in elde:
        s = S.get(h["code"])
        if s and s.get("d") is not None and h.get("lot"):
            d = h["lot"] * s["p"]
            simdi_deger += d
            once += d / (1 + s["d"] / 100)
    parca = []
    if once:
        parca.append(f"Hisselerin bugün {yuzde((simdi_deger / once - 1) * 100)} ({tl(simdi_deger)})")
    parca.append(f"Sıradaki ay sonu {kisa_tarih(D['nextMonthEnd'])}")
    if K.get("isToday") and not K["marketOk"]:
        parca.insert(0, "Piyasa şartı yok, alım yapılmayacak")
    govde = ". ".join(parca + notlar) + "."
    return {"key": f"ozet-{veri_gunu}", "title": "İşlem yok", "body": govde}


def main():
    sa = os.environ.get("FIREBASE_SA", "").strip()
    if not sa:
        print("FIREBASE_SA tanımlı değil, bildirim adımı atlandı.")
        return
    import firebase_admin
    from firebase_admin import credentials, firestore, messaging

    with open("data.json", encoding="utf-8") as f:
        D = json.load(f)
    if not D.get("decision"):
        print("data.json eski sürümde, bildirim atlandı.")
        return
    simdi = datetime.now(TR)
    firebase_admin.initialize_app(credentials.Certificate(json.loads(sa)))
    db = firestore.client()
    izinli = [x.strip().lower() for x in os.environ.get("BILDIRIM_EPOSTA", "").split(",") if x.strip()]

    gonderilen = 0
    for belge in db.collection("kullanicilar").stream():
        u = belge.to_dict() or {}
        tokenlar = u.get("tokens") or []
        if not tokenlar:
            continue
        if izinli and (u.get("email") or "").lower() not in izinli:
            continue
        m = mesaj_olustur(D, u, simdi)
        if not m or u.get("sonBildirim") == m["key"]:
            continue
        mesajlar = [messaging.Message(
            token=t,
            data={"title": m["title"], "body": m["body"][:230], "tag": "bm-" + m["key"].split("-")[0], "url": "./#bugun"},
            webpush=messaging.WebpushConfig(headers={"Urgency": "high", "TTL": "43200"}),
        ) for t in tokenlar]
        sonuc = messaging.send_each(mesajlar)
        gecersiz = [t for t, r in zip(tokenlar, sonuc.responses)
                    if not r.success and isinstance(r.exception, (messaging.UnregisteredError, messaging.SenderIdMismatchError))]
        guncelle = {"sonBildirim": m["key"], "sonBildirimZaman": simdi.isoformat(timespec="minutes")}
        if gecersiz:
            guncelle["tokens"] = firestore.ArrayRemove(gecersiz)
        belge.reference.update(guncelle)
        gonderilen += sonuc.success_count
        print(f"{m['title']}: {sonuc.success_count} cihaza gönderildi, {len(gecersiz)} geçersiz anahtar silindi")
    print("Toplam gönderilen:", gonderilen)


if __name__ == "__main__":
    try:
        main()
    except Exception as e:  # bildirim hatası motoru bozmasın
        print("Bildirim hatası:", type(e).__name__, e)
        sys.exit(0)
