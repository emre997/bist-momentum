"""Telefon bildirimleri (isteğe bağlı), sürüm 4.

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
from datetime import date, datetime, timedelta, timezone

from motor import is_gunu, limit_fiyat, sonraki_is_gunu

TR = timezone(timedelta(hours=3))
GUNLER = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"]
AYLAR = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"]
HISSE_SAYISI = 10
TEDBIR_KISA = {1: "kredili yasağı", 2: "brüt takas", 3: "emir paketi", 4: "tek fiyat", 5: "internet yasağı"}


def kisa_tarih(s):
    y, a, g = (int(x) for x in s.split("-"))
    return f"{g} {AYLAR[a - 1]}"


def yuzde(x):
    return ("+%" if x >= 0 else "−%") + f"{abs(x):.1f}".replace(".", ",")


def tl(x):
    return f"{x:,.0f}".replace(",", ".") + " TL"


def fiyat(x):
    return f"{x:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")


def yerel(u, k, varsayilan=None):
    """Uygulamanın telefonda sakladığı (buluta da yedeklenen) değerler JSON metni olarak durur."""
    try:
        v = json.loads((u.get("veri") or {}).get(k) or "null")
        return varsayilan if v is None else v
    except Exception:
        return varsayilan


def portfoy(u):
    return yerel(u, "pf", {}) or {}


def ppf_esik(D, u):
    """Uygulamadaki gibi: önce kullanıcının o ay için girdiği PPF getirisi, sonra motorun EVDS değeri."""
    el = yerel(u, "ppfElle")
    ay = D["decision"]["monthEnd"][:7]
    if el and el.get("ay") == ay and el.get("v") is not None:
        net = el["v"] / 100 * (1 - D["config"]["stopajPct"] / 100)
        return ((1 + net) ** (11 / 12) - 1) * 100, net * 100
    if D["decision"].get("ppfThr") is not None:
        return D["decision"]["ppfThr"], D["gold"]["decision"].get("ppf12")
    return None, None


def tedbir_seviye(D, u, kod):
    lv = (D.get("tedbir") or {}).get(kod, {}).get("lv", 0)
    ex = D.get("execDate") or D["dataDate"]
    for x in yerel(u, "tedbirElle", []) or []:
        if x.get("code") == kod and (not x.get("son") or x["son"] >= ex):
            lv = max(lv, int(x.get("lv", 0)))
    return lv


def bosta(D, u, pf, ppf12):
    """Boştaki para: altın fonunun net getirisi PPF'yi 5 puan geçerse altına, 5 puan geride kalırsa PPF'ye."""
    C = D.get("config", {})
    g = D["gold"]["decision"].get("ret12m")
    if g is None or ppf12 is None:
        return None, None
    stopaj = yerel(u, "altinStopaj", C.get("goldStopajPct", 17.5))
    x = g - C.get("goldFeePct", 0.35)
    net = x * (1 - float(stopaj) / 100) if x > 0 else x
    ay = D["decision"]["monthEnd"][:7]
    kayit = pf.get("bosta") or {}
    once = sorted(k for k in kayit if k < ay)
    onceki = kayit[once[-1]] if once else (D["gold"]["decision"].get("prev") or (C.get("idleStart") or {}).get("pick", "PPF"))
    fark, pay = net - ppf12, C.get("idleMarginPts", 5)
    G = D["gold"]["decision"]
    # göreli kuralın kendi önceki durumu (reel faiz kuralından bağımsız); kullanıcının kaydı motordan farklıysa onunki
    goreli = G["prevRel"] if G.get("prevRel") and G.get("prev") == onceki else onceki
    secim = goreli
    if goreli == "PPF" and fark > pay:
        secim = "ALTIN"
    elif goreli == "ALTIN" and fark < -pay:
        secim = "PPF"
    reel = G.get("real") or {}
    if reel.get("on"):  # PPF faizi son 12 aylık enflasyonun altında: boştaki para altında durur
        secim = "ALTIN"
    return onceki, secim


def portfoy_degeri(D, u, pf, elde):
    S = D["stocks"]
    hisse = {h["code"]: h.get("lot", 0) * S.get(h["code"], {}).get("p", h.get("cost", 0)) for h in elde}
    nakit = pf.get("cash", {})
    ppf = (nakit.get("ppf") or {}).get("tl", 0) or 0
    gold = nakit.get("gold") or {}
    fon = (D["gold"].get("funds") or {}).get(yerel(u, "altinAd") or (D["config"].get("goldCodes") or ["ZGOLD"])[0], {})
    altin = (gold.get("units") or 0) * (fon.get("p") or 0) + (gold.get("tl") or 0)
    return hisse, sum(hisse.values()) + ppf + altin


def mesaj_olustur(D, u, simdi):
    bugun = simdi.date()
    veri_gunu = D["dataDate"]
    if veri_gunu < bugun.isoformat():
        if is_gunu(bugun) and simdi.hour >= 20:
            return {"key": "eski-" + bugun.isoformat(), "title": "Bugünün verisi gelmedi",
                    "body": "Motor bugünün borsa verisini alamadı. Uygulamada Sistem durumu'na bak; veri gelene kadar işlem yapma."}
        return None

    C = D.get("config", {})
    pf = portfoy(u)
    elde = [h for h in pf.get("holdings", []) if h.get("lot", 0) > 0 or h.get("eksik")]
    kodlar = [h["code"] for h in elde]
    S = D["stocks"]
    K = D["decision"]
    satis, azalt, alis, notlar = [], [], [], []
    gecis = False
    esik_lv = C.get("tedbirMinLevel", 2)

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
                aday = [x["code"] for x in K["ranked"] if x["mom"] > esik
                        and not (tedbir_seviye(D, u, x["code"]) >= esik_lv and x["code"] not in kodlar)]
                liste = aday[:HISSE_SAYISI]
                if K["kind"] == "aysonu":
                    satis = sorted(set(satis) | {k for k in kodlar if k not in liste})
                    deger, toplam = portfoy_degeri(D, u, pf, elde)
                    tavan = C.get("capPct", 15) / 100
                    for k in kodlar:
                        if k in liste and k not in satis and toplam > 0 and deger.get(k, 0) / toplam > tavan:
                            azalt.append(k)
                kalan = [k for k in kodlar if k not in satis]
                bos = max(0, HISSE_SAYISI - len(kalan))
                alis = [k for k in aday if k not in kodlar][:bos]
        elif K["kind"] == "aysonu":
            satis = sorted(set(kodlar))
        if K["kind"] == "aysonu":
            onceki, secim = bosta(D, u, pf, ppf12)
            if secim:
                if secim == onceki:
                    notlar.append("Boştaki para: " + ("altında kal" if secim == "ALTIN" else "PPF'de kal"))
                else:
                    gecis = True
                    notlar.append("Boştaki para: " + ("PPF'den altın fonuna geç" if secim == "ALTIN" else "altın fonundan PPF'ye geç"))

    olay = [e["code"] for e in D.get("events", {}).get("splits", []) if e["date"] == veri_gunu and e["code"] in kodlar]
    if olay:
        notlar.append(", ".join(olay) + ": bedelsiz/bölünme, lot sayını gir")
    riskli = [k for k in alis if S.get(k, {}).get("tr")]
    if riskli:
        notlar.append(", ".join(riskli) + " son 10 günde çok yükseldi, kontrol et")
    tedbirli = [f"{k} {TEDBIR_KISA.get(tedbir_seviye(D, u, k), 'tedbir')}" for k in kodlar if tedbir_seviye(D, u, k) >= esik_lv]
    if tedbirli:
        notlar.append("Tedbir: " + ", ".join(tedbirli))

    x = sonraki_is_gunu(date.fromisoformat(veri_gunu))
    gun_adi = "yarın" if (x - bugun).days == 1 else GUNLER[x.weekday()]
    pay = C.get("sellLimitPct", 0.5)

    def sat_yazi(k):
        p = S.get(k, {}).get("p")
        if tedbir_seviye(D, u, k) >= 4:
            return f"{k} (kapanış seansı)"
        return f"{k} (limit {fiyat(limit_fiyat(p, pay))})" if p else k

    if satis or alis or azalt or gecis:
        if K.get("isToday") and K["kind"] == "erken":
            baslik = "Erken giriş kararı"
        elif K.get("isToday"):
            baslik = "Ay sonu kararı"
        else:
            baslik = f"{len(satis) + len(alis) + len(azalt)} işlem var"
        parca = []
        if satis:
            parca.append("SAT " + ", ".join(sat_yazi(k) for k in satis))
        if azalt:
            parca.append("AZALT " + ", ".join(sat_yazi(k) for k in azalt) + " %10'a")
        if alis:
            parca.append("AL " + ", ".join(alis))
        govde = " · ".join(parca + notlar) + (f". Satışlar {gun_adi} limitli, alımlar kapanışa yakın; ayrıntı uygulamada."
                                               if (satis or alis or azalt) else f". İşlemi {gun_adi} yap; ayrıntı uygulamada.")
        return {"key": f"islem-{veri_gunu}", "title": baslik, "body": govde, "url": "./#bugun/isler"}

    # işlem yoksa kısa günlük özet (günlük değişim sadece kullanıcı açtıysa)
    parca = []
    if yerel(u, "gunlukGoster", False):
        once = simdi_deger = 0.0
        for h in elde:
            s = S.get(h["code"])
            if s and s.get("d") is not None and h.get("lot"):
                d = h["lot"] * s["p"]
                simdi_deger += d
                once += d / (1 + s["d"] / 100)
        if once:
            parca.append(f"Hisselerin bugün {yuzde((simdi_deger / once - 1) * 100)} ({tl(simdi_deger)})")
    parca.append(f"Sıradaki ay sonu {kisa_tarih(D['nextMonthEnd'])}")
    if K.get("isToday") and not K["marketOk"]:
        parca.insert(0, "Borsa zayıf, yeni hisse alınmayacak")
    govde = ". ".join(parca + notlar) + "."
    return {"key": f"ozet-{veri_gunu}", "title": "İşlem yok", "body": govde, "url": "./#bugun"}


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
            data={"title": m["title"], "body": m["body"][:230], "tag": "bm-" + m["key"].split("-")[0], "url": m.get("url", "./#bugun")},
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
