"""Telefon bildirimleri (isteğe bağlı), sürüm 6.

Motor çalıştıktan sonra GitHub Actions tarafından çalıştırılır. Firebase'deki portföyünü okur,
data.json'daki kararlara göre kısa bir mesaj hazırlar ve telefonuna gönderir.
Aynı veri günü için ikinci kez bildirim göndermez. Uygulamada «Yaptım» denmeyen satış her akşam yeniden hatırlatılır.
Motor günün son denemesinde de çalışmazsa «--hata» ile çağrılır ve yalnız bunu haber verir.
Yeni kriz alarmı ve kırmızı kod ayrı bildirim olarak gider; her ikaz bir kez, süren kriz yeniden yazılmaz.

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


def is_gunu_farki(a, b):
    """a gününden b gününe kaç iş günü (a hariç, b dahil)."""
    a, b, n = date.fromisoformat(a), date.fromisoformat(b), 0
    while a < b:
        a += timedelta(days=1)
        n += is_gunu(a)
    return n


def dusus(pf):
    """Portföyün zirvesinden uzaklığı (%), para giriş çıkışı ayrılmış; uygulamadaki dususDurumu ile aynı."""
    S = pf.get("snaps") or {}
    g = sorted(S)
    if len(g) < 5:
        return None
    x = pk = 1.0
    for i in range(1, len(g)):
        a, b = S[g[i - 1]], S[g[i]]
        if not a.get("v"):
            continue
        x *= (b["v"] - (b.get("f", 0) - a.get("f", 0))) / a["v"]
        pk = max(pk, x)
    return (x / pk - 1) * 100


def hata_mesaji(simdi):
    """Motor akşamın son denemesinde de çalışmadıysa."""
    bugun = simdi.date()
    if not is_gunu(bugun):
        return None
    return {"key": "hata-" + bugun.isoformat(), "title": "Motor bu akşam çalışmadı",
            "body": "Bugünün listesi ve satış sinyalleri hesaplanamadı. Yarın yeni alım yapma; uygulamada Sistem durumu'ndaki adımları izle.", "url": "./#bugun"}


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
    satis, azalt, alis, notlar, bekleyen = [], [], [], [], {}
    gecis = False
    esik_lv = C.get("tedbirMinLevel", 2)

    for h in elde:
        s = S.get(h["code"])
        if s and s.get("x"):
            satis.append(h["code"])
            ilk = max(s.get("xs") or veri_gunu, h.get("date") or "")      # sinyal alıştan önce başladıysa alış gününden say
            bekleyen[h["code"]] = is_gunu_farki(ilk, veri_gunu)

    # önceki günlerin kararından kalan işler: «Yaptım» denmedikçe hatırlatılır. Satışlar ay boyunca; alımlar uygulamadaki gibi: ilk 2 iş günü,
    # sonrasında borsa hâlâ güçlüyse ve sıradaki karara 5 iş gününden fazla varsa (EK 57)
    gecen = 0 if K.get("isToday") else is_gunu_farki(K["date"], veri_gunu)
    if gecen and not D.get("bekle"):
        islem = [t for t in pf.get("trades", []) if t.get("date", "") >= K["date"]]
        yeni_alinan = {t["code"] for t in islem if t.get("side") == "AL"}
        eski_elde = [k for k in kodlar if k not in yeni_alinan]
        esik, _ = ppf_esik(D, u)
        aday = [x["code"] for x in K["ranked"] if esik is not None and x["mom"] > esik
                and not (tedbir_seviye(D, u, x["code"]) >= esik_lv and x["code"] not in kodlar)] if K["marketOk"] else []
        plan = pf.get("ayPlan") or {}
        atla = set(plan.get("skips") or []) if plan.get("date") == K["date"] else set()
        liste = [k for k in aday if k not in atla][:HISSE_SAYISI]
        if K["kind"] == "aysonu" and (not K["marketOk"] or esik is not None):
            for k in eski_elde:
                if k not in liste and k not in satis:
                    satis.append(k)
                    bekleyen[k] = gecen
        vardi = any(x.get("date", "9") <= K["date"] for x in pf.get("flows", []) + elde)
        gec_olur = vardi and D["market"].get("ok") and is_gunu_farki(veri_gunu, D["nextMonthEnd"]) > 5
        if K["marketOk"] and esik is not None and (gecen <= 2 or gec_olur):
            kalan = [k for k in eski_elde if k not in satis or k in liste]
            cikan = {t["code"] for t in islem if t.get("side") == "SAT" and not t.get("azalt") and t["code"] in liste and t["code"] not in yeni_alinan}
            bos = HISSE_SAYISI - len(kalan) - len(cikan) - len(yeni_alinan)
            alis = [k for k in aday if k not in kodlar and k not in atla and k not in yeni_alinan and k not in cikan
                    and not (S.get(k) or {}).get("x")][:max(0, bos)]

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

    olay = [e for e in D.get("events", {}).get("splits", []) if e["date"] == veri_gunu and e["code"] in kodlar]
    for tur, yazi in (("bedelsiz", "bedelsiz verdi, yeni lot sayını onayla"), ("bedelli", "bedelli sermaye artırımı yaptı, hakkın için aracı kurumuna bak"), ("ikisi", "bedelsiz ve bedelli yaptı, aracı kurumuna bak")):
        kod = [e["code"] for e in olay if e.get("tur", "bedelsiz") == tur]
        if kod:
            notlar.append(", ".join(kod) + " " + yazi)
    temettu = [e["code"] for e in D.get("events", {}).get("dividends", []) if e["date"] == veri_gunu and e["code"] in kodlar]
    if temettu:
        notlar.append(", ".join(temettu) + " temettü verdi, hesabına geçince uygulamaya yaz")
    sic, sec_ = (D.get("gold") or {}).get("sic") or {}, pf.get("sic") or {}          # altın 10 iş gününde %20'den çok sıçradıysa: uygulamadaki soruyu haber verir, cevaplandıysa susar
    cevap = sec_.get("g") and ((sic.get("bas") or "9") <= sonraki_is_gunu(date.fromisoformat(sec_["g"])).isoformat() or (sec_.get("s") == "kal" and is_gunu_farki(sec_["g"], veri_gunu) <= 30))
    if sic.get("on") and not cevap and bosta(D, u, pf, ppf_esik(D, u)[1])[1] == "ALTIN":
        notlar.append(f"Gram altın 10 iş gününde %{sic['x']:.0f} sıçradı: altında kalmak mı PPF'ye geçmek mi, uygulamada seç")
    if D.get("bekle"):
        notlar.insert(0, "BIST100 kapanışı gelmedi, alım kararı verilmedi: bekle")
    dd = dusus(pf)
    if dd is not None and dd <= -30:
        notlar.append(f"Portföy zirvesinden %{abs(dd):.0f} aşağıda: yeni alımı durdur, durma kuralına bak")
    riskli = [k for k in alis if S.get(k, {}).get("tr")]
    if riskli:
        notlar.append(", ".join(riskli) + " son 10 günde çok yükseldi, kontrol et")
    geriledi = [k for k in satis if (S.get(k) or {}).get("kg") and not (S.get(k) or {}).get("xe")]
    if geriledi:
        notlar.append(", ".join(geriledi) + ": son bilançosunda kârı geriledi")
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

    geciken = {k: n for k, n in bekleyen.items() if n >= 1}
    if satis or alis or azalt or gecis:
        if geciken and not K.get("isToday"):
            en = max(geciken.values())
            baslik = f"{len(geciken)} satış bekliyor, {en} iş günü oldu" if en > 1 else f"{len(geciken)} satış dünden bekliyor"
            notlar.append("Sattıysan uygulamada Yaptım'a bas" + (". Testte 5 iş günü gecikme yılda 4 puan götürdü" if en >= 2 else ""))
        elif K.get("isToday") and K["kind"] == "erken":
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
    if x.isocalendar()[:2] != date.fromisoformat(veri_gunu).isocalendar()[:2]:
        parca.append("Haftanın zinciri Öğren'de")
    govde = ". ".join(parca + notlar) + "."
    return {"key": f"ozet-{veri_gunu}", "title": "Bekle: karar verilmedi" if D.get("bekle") else "İşlem yok", "body": govde, "url": "./#bugun"}


KRIZ_AD = {"yz": "yapay zekâ balonu", "kur": "kur şoku", "borsa": "borsa çöküşü", "petrol": "petrol şoku", "siyasi": "siyasi şok", "savas": "savaş", "enf": "enflasyon krizi",
           "dunya": "dünya borsası çöküşü", "konut": "konut krizi", "fon": "fon krizi", "salgin": "salgın", "deprem": "deprem"}
KRIZ_YAP = {"kur": "Dolar ya da altın peşinden koşma, ay sonu kuralını bekle", "borsa": "Panikle satma, düşerken ek alım yapma", "dunya": "Ay sonu kararını bekle", "yz": "Ay sonu kararını bekle",
            "petrol": "Yakıt ve ısınma bütçeni yeniden hesapla", "savas": "AFAD ve valilik duyurularını izle", "enf": "PPF faizini enflasyonla karşılaştır", "konut": "Zorunlu değilsen ev satma",
            "fon": "SPK ve KAP duyurularını izle", "siyasi": "İlk gün kural dışı işlem yapma", "salgin": "Sağlık Bakanlığı önerilerini izle", "deprem": "Hasarlı binaya girme, AFAD'ı izle"}


def kriz_mesaji(D, u, simdi):
    """(mesaj ya da None, kaydedilecek anahtarlar). Yalnız yeni alarm ve kırmızı kod; ilk kurulumda eskiler sessizce görülmüş sayılır."""
    K = D.get("kriz") or {}
    if not K.get("T") or (simdi.date() - date.fromisoformat(K["t"])).days > 1:
        return None, None
    ilk, gor = u.get("sonKriz") is None, list(u.get("sonKriz") or [])
    gun = lambda t: (simdi.date() - date.fromisoformat(t)).days
    yeni, kayit = [], list(gor)
    for id_, q in K["T"].items():
        t = q.get("b") or q.get("bas")
        a = f"{id_}-{t}"
        if q.get("s") != 3 or not t or a in gor:
            continue
        kayit.append(a)
        if gun(t) <= (3 if ilk or not q.get("hb") else 20):                    # haberden gelen kriz ayda iki kez işlenir, başlangıcı daha eski olabilir
            yeni.append(id_)
    kod = K.get("kod")
    kod_yeni = bool(kod) and f"kod-{kod['bas']}" not in gor
    if kod_yeni:
        kayit.append(f"kod-{kod['bas']}")
    if not yeni and not kod_yeni:
        return None, (kayit[-40:] if kayit != gor or ilk else None)
    ad = lambda L: ", ".join(L[:-1]) + (" ve " if len(L) > 1 else "") + L[-1] if L else ""
    adi = lambda i: KRIZ_AD.get(i) or K["T"][i]["ad"]                          # taramada bulunan riskler adını ve yapılacağını kendi kaydından alır
    yap = lambda i: KRIZ_YAP.get(i) or K["T"][i]["L"]["b"][0]
    if kod_yeni:
        m = {"title": "Kırmızı kod: birden çok krizin işareti", "body": f"Son 30 günde {len(kod['tur'])} ayrı yerde sert hareket oldu: {ad([KRIZ_AD[i] for i in kod['tur']])}. Kural dışı işlem yapma. Yapılacaklar uygulamada."}
    else:
        m = {"title": "Alarm: " + ad([adi(i) for i in yeni]), "body": ". ".join(dict.fromkeys(yap(i) for i in yeni[:3])) + ". Sana etkisi ve yapılacaklar uygulamada."}
    return {**m, "key": f"kriz-{K['t']}", "url": "./#bugun"}, kayit[-40:]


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
        def gonder(m, guncelle):
            mesajlar = [messaging.Message(
                token=t,
                data={"title": m["title"], "body": m["body"][:330], "tag": "bm-" + m["key"].split("-")[0], "url": m.get("url", "./#bugun")},
                webpush=messaging.WebpushConfig(headers={"Urgency": "high", "TTL": "43200"}),
            ) for t in tokenlar]
            sonuc = messaging.send_each(mesajlar)
            gecersiz = [t for t, r in zip(tokenlar, sonuc.responses)
                        if not r.success and isinstance(r.exception, (messaging.UnregisteredError, messaging.SenderIdMismatchError))]
            if gecersiz:
                guncelle["tokens"] = firestore.ArrayRemove(gecersiz)
            belge.reference.update(guncelle)
            print(f"{m['title']}: {sonuc.success_count} cihaza gönderildi, {len(gecersiz)} geçersiz anahtar silindi")
            return sonuc.success_count

        hata = "--hata" in sys.argv
        if not hata:                                                          # kriz ikazı günlük mesajdan ayrı gider; hatası günlük mesajı engellemez
            try:
                km, kayit = kriz_mesaji(D, u, simdi)
                if km:
                    gonderilen += gonder(km, {"sonKriz": kayit})
                elif kayit is not None:
                    belge.reference.update({"sonKriz": kayit})
            except Exception as e:
                print("Kriz bildirimi hatası:", type(e).__name__, e)
        m = hata_mesaji(simdi) if hata else mesaj_olustur(D, u, simdi)
        if not m or u.get("sonBildirim") == m["key"]:
            continue
        gonderilen += gonder(m, {"sonBildirim": m["key"], "sonBildirimZaman": simdi.isoformat(timespec="minutes")})
    print("Toplam gönderilen:", gonderilen)


if __name__ == "__main__":
    try:
        main()
    except Exception as e:  # bildirim hatası motoru bozmasın
        print("Bildirim hatası:", type(e).__name__, e)
        sys.exit(0)
