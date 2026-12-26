"""Şirket verisi: kâr, satış, özkaynak, borç ve bilanço günleri. Yalnız bilgi; listeye, karara ve emre girmez, hata ana akışı bozmaz.

Kaynak KAP'taki «Finansal Rapor» bildirimleri (resmî tablolar). Motor her akşam yeni raporlara bakar, geleni okur:
    sirket_ham.json   raporlardan okunan rakamlar ve bilanço açıklama anları; uygulama bunu indirmez
    sirket.json       uygulamanın gösterdiği hesap: yıllar, çeyrekler, son 12 ay, F/K, PD/DD, borç, bilanço günü tepkileri, sıradaki bilanço

    python3 sirket.py tazele [en çok kaç rapor]   KAP'taki eksik raporları okur, hesabı yeniler
    python3 sirket.py hesapla                     yalnız hesabı yeniler
    python3 sirket.py denetle                     eksik ve tutarsız kayıtları yazar

Tanımlar (kriterler EK 70) değişmez: bütün hisselere aynı tarif uygulanır. Para üç türlüdür:
    e   enflasyon muhasebesi uygulayan: rakam bilanço gününün parasıyla, TÜFE ile bugüne getirilir
    n   uygulamayan banka, sigorta ve aracı kurum: dönem aylarının ortalama TÜFE'siyle bugüne getirilir
    d   defterini dövizle tutan: her çeyrek kendi ortalama dolar kuruyla dolara çevrilir, dolar gösterilir"""
import gzip
import html
import json
import math
import os
import re
import sys
import time
import urllib.request
from datetime import date, datetime, timedelta

import numpy as np
import pandas as pd

import arastir

HAM, DOSYA = "sirket_ham.json", "sirket.json"
KAP = "https://www.kap.org.tr/tr"
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/126 Safari/537.36"
SAYFA = {}                                                                   # bu akşam bilanco.py'nin zaten okuduğu rapor sayfaları: aynı sayfa iki kez istenmez
ARA_SN = 3                                                                   # iki rapor arasında bekleme: KAP dakikada 15-20 istekten sonrasını geri çeviriyor
ARACI = {"ISMEN", "GEDIK", "INFO", "OSMEN"}                                  # aracı kurum: tablosu sanayi şirketininkiyle aynı, satışı anlamsız


# ---------------------------------------------------------------- KAP
def al(adres, veri=None, sure=60):
    b = {"User-Agent": UA, "Accept": "application/json, text/html, */*", "Accept-Encoding": "gzip"}
    if veri is not None:
        b.update({"Content-Type": "application/json", "Origin": "https://www.kap.org.tr", "Referer": KAP + "/bildirim-sorgu"})
    with urllib.request.urlopen(urllib.request.Request(adres, data=None if veri is None else json.dumps(veri).encode(), headers=b), timeout=sure) as y:
        g = y.read()
    return (gzip.decompress(g) if g[:2] == b"\x1f\x8b" else g).decode("utf-8", "replace")


def liste(bas, son, oidler, sinif):
    """KAP bildirim listesi: iki tarih arası, seçilen şirketler, bir bildirim sınıfı (FR finansal rapor, DG diğer)"""
    g = {"fromDate": str(bas), "toDate": str(son), "memberType": "", "mkkMemberOidList": list(oidler), "inactiveMkkMemberOidList": [], "disclosureClass": sinif, "subjectList": [], "isLate": "",
         "mainSector": "", "sector": "", "subSector": "", "marketOid": "", "index": "", "bdkReview": "", "bdkMemberOidList": [], "year": "", "term": "", "ruleType": "", "period": "",
         "fromSrc": False, "srcCategory": "", "disclosureIndexList": []}
    x = json.loads(al(KAP + "/api/disclosure/members/byCriteria", g))
    if not isinstance(x, list):
        raise ValueError("KAP beklenmeyen yanıt verdi")
    return x


def raporlar(bas, son, oidler):
    """İki tarih arasındaki finansal raporlar: [{no, t (yayın anı), kod: [..], yil, ceyrek, eski}]. eski: sonradan düzeltilmiş sürüm; okunmaz, ama dönemin ilk açıklama günü odur."""
    return [{**rapor_satiri(q), "eski": q.get("modifyStatus") == "DUZELTILEN"} for q in liste(bas, son, oidler, "FR") if q.get("subject") == "Finansal Rapor" and q.get("ruleType") in CEYREK]


def duyurular(bas, son, oidler):
    """Şirketin bilançosunu hangi gün açıklayacağını yazdığı «Finansal Takvim» bildirimleri: [(no, duyuru günü, [kodlar])]. Büyük şirketlerin çoğu 2-3 hafta önceden yayımlar."""
    return [(q["disclosureIndex"], "-".join(reversed(q["publishDate"][:10].split("."))), [k for k in re.split(r"[,\s]+", q["stockCodes"] or "") if k])
            for q in liste(bas, son, oidler, "DG") if q.get("subject") == "Finansal Takvim" and q.get("modifyStatus") != "DUZELTILEN"]


def duyuru_oku(metin):
    """Finansal Takvim bildiriminin tablosu: {'2026/4': '2027-02-04'}. Satırda dönem başı, dönem sonu ve kamuya açıklanma tarihi var."""
    x = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", metin, flags=re.S))))
    y, o = [(x.find(a + "|"), c) for a, c in (("oda_FirstQuarter", 1), ("oda_SecondQuarter", 2), ("oda_ThirdQuarter", 3), ("oda_Annual", 4))], {}
    if all(i < 0 for i, _ in y):
        raise ValueError("takvim tablosu bulunamadı")
    for i, c in y:
        g = [date(int(a[2]), int(a[1]), int(a[0])) for a in re.findall(r"(\d{1,2})/(\d{1,2})/(20\d\d)", x[i:min([k for k, _ in y if k > i] or [i + 400])])] if i >= 0 else []
        if len(g) > 1 and 0 < (g[-1] - g[-2]).days <= 150:
            o[f"{(g[-2].year * 12 + g[-2].month - 3 * c) // 12}/{c}"] = str(g[-1])      # hesap yılı, başladığı yılla anılır (FENER Haziran'da, MAVI Şubat'ta başlar)
    return o


CEYREK = {"3 Aylık": 1, "6 Aylık": 2, "9 Aylık": 3, "Yıllık": 4}
rapor_satiri = lambda q: {"no": q["disclosureIndex"], "t": datetime.strptime(q["publishDate"], "%d.%m.%Y %H:%M:%S").isoformat(" ")[:16], "kod": [k for k in re.split(r"[,\s]+", q["stockCodes"] or "") if k],
                          "yil": q["year"], "ceyrek": CEYREK[q["ruleType"]]}


# ---------------------------------------------------------------- tablo okuma (rapor sayfası ve toplu dosyadaki .xls aynı düzende)
duz = lambda x: re.sub(r"\s+", " ", x or "").strip()
kucuk = lambda x: duz(x).replace("I", "ı").replace("İ", "i").lower().replace("â", "a").replace("î", "i").replace("û", "u")


def sayi(x):
    x = duz(x).replace(".", "").replace(",", ".")
    try:
        return float(x)
    except ValueError:
        return None


def tablo(metin):
    """(başlık bilgisi, {rol: sütun başlıkları}, [(rol, ad, [değerler])])"""
    from lxml import html as LH
    if "\\u003ctable" in metin:                                              # rapor sayfasında tablo, betiğin içinde kaçışlı durur
        metin = metin.replace('\\"', '"').replace("\\u003c", "<").replace("\\u003e", ">").replace("\\u0026", "&").replace("\\r", " ").replace("\\n", " ").replace("\\t", " ")
    d = LH.fromstring(metin)
    B, T, rol, bekleyen = {}, [], None, None
    for tr in d.iter("tr"):
        s = tr.get("class") or ""
        b = tr.xpath('./td[contains(@class,"context-header")]')
        if b:
            z = [duz(" ".join(x.xpath('.//div[contains(@class,"content-tr")]//text()')) or x.text_content()) for x in b]
            if any(re.search(r"\d\d\.\d\d\.\d{4}", y) for y in z):
                bekleyen = z
            continue
        m = re.search(r"role_(\d+)", s)
        if m:
            rol = m[1]
            if rol not in B and bekleyen:
                B[rol] = bekleyen
        if "input-row" not in s:
            continue
        ad = [duz(x.text_content()) for x in tr.xpath('.//td[contains(@class,"taxonomy-field-title")]//div[contains(@class,"content-tr")]')]
        ad = [x for x in ad if x]
        T.append((rol, ad[0] if ad else "", [sayi(x.text_content()) for x in tr.xpath('./td[contains(@class,"taxonomy-context-value")]')]))
    y = duz(re.sub(r"<[^>]+>", " ", metin[max(0, metin.find("Sunum Para Birimi") - 10):][:3000]))
    p = re.search(r"Sunum Para Birimi\s+([\d.]*)\s*([A-ZÇĞİÖŞÜ]+)", y)
    return {"birim": int((p and p[1] or "1").replace(".", "") or 1), "para": p and p[2], "konsolide": "Konsolide Olmayan" not in y[:400]}, B, T


def donem(bas):
    """Sütun başlığı → (başlangıç, bitiş) ya da (None, gün)"""
    g = [f"{x[6:]}-{x[3:5]}-{x[:2]}" for x in re.findall(r"\d\d\.\d\d\.\d{4}", bas)]
    return (g[0], g[1]) if len(g) > 1 else (None, g[0]) if g else (None, None)


def ozet(metin):
    """Bir finansal rapordan uygulamanın kullandığı rakamlar; bin TL. Bulunamayan alan None kalır."""
    ust, B, T = tablo(metin)
    f = ust["birim"] / 1000
    gel = next((r for r in B if r and r[0] == "3" and any(x[0] == r and kucuk(x[1]).startswith(("dönem karı", "dönem net karı", "sürdürülen")) for x in T)), None)
    bil = next((r for r in B if r and r.startswith("21")), None)
    nak = next((r for r in B if r and r[:2] in ("51", "52")), None)
    if not gel or not bil:
        raise ValueError("gelir tablosu ya da bilanço bulunamadı")
    D = [donem(x) for x in B[gel]]
    G = [x for x in T if x[0] == gel]
    B_ = [x for x in T if x[0] == bil]
    al_ = lambda L, *ad: next((x[2] for a in ad for x in L if kucuk(x[1]) == a and any(v is not None for v in x[2])), None)
    kat = lambda v: None if v is None else [None if x is None else round(x * f) for x in v]
    i = next(n for n, x in enumerate(G) if kucuk(x[1]) in ("dönem karı (zararı)", "dönem net karı veya zararı", "dönem net karı/zararı", "dönem karı veya zararı"))
    kar = al_(G[i:], "ana ortaklık payları", "grubun karı (zararı)", "grubun karı / zararı") or G[i][2]
    topla = lambda *L: None if all(x is None for x in L) else [None if all(a is None for a in q) else sum(a or 0 for a in q) for q in zip(*[x for x in L if x is not None])]
    sat = topla(al_(G, "hasılat"), al_(G, "finans sektörü faaliyetleri hasılatı"))
    gid = [al_(G, a) for a in ("genel yönetim giderleri", "pazarlama giderleri", "araştırma ve geliştirme giderleri")]
    ef = topla(al_(G, "brüt kar (zarar)"), *gid) if al_(G, "brüt kar (zarar)") else None
    N = [x for x in T if x[0] == nak]
    am = al_(N, "amortisman ve itfa gideri ile ilgili düzeltmeler", "amortisman ve itfa giderleri ile ilgili düzeltmeler")
    fav = [None if a is None or b is None else a + b for a, b in zip(ef[:2], am[:2])] if ef and am else None
    par = al_(G, "net parasal pozisyon kazançları (kayıpları)", "net parasal pozisyon karı (zararı)", "net parasal pozisyon karı/zararı")
    oz = al_(B_, "ana ortaklığa ait özkaynaklar")
    if oz is None:                                                           # banka: TP, YP, toplam × iki dönem
        t, az = al_(B_, "özkaynaklar", "xvı. özkaynaklar", "toplam özkaynaklar", "özsermaye toplamı", "toplam özsermaye"), al_(B_, "azınlık payları")
        if t is not None:
            t = [t[2], t[5]] if len(t) >= 6 else t[:2]
            az = [az[2], az[5]] if az and len(az) >= 6 else (az or [0, 0])[:2]
            oz = [None if a is None else a - (b or 0) for a, b in zip(t, az)]
    bor = topla(al_(B_, "kısa vadeli borçlanmalar"), al_(B_, "uzun vadeli borçlanmaların kısa vadeli kısımları"), al_(B_, "uzun vadeli borçlanmalar"))
    nkt = topla(al_(B_, "nakit ve nakit benzerleri"), next((x[2] for x in B_ if kucuk(x[1]) == "finansal yatırımlar"), None))
    fs = al_(G, "finans sektörü faaliyetleri hasılatı")
    tip = 2 if bil[:5] == "21001" and bil != "210015" else 3 if bil[:5] == "21000" else 0                      # tablo biçimi: banka 21001x, sigorta 21000x, ötekiler 210015
    ser = al_(B_, "ödenmiş sermaye", "ödenmiş sermaye ")
    ser = ser and ([ser[2]] if len(ser) >= 6 else ser[:1])
    return {"b": D[0][0], "s": D[0][1], "d": [list(x) for x in D], "k": int(ust["konsolide"]), "p": ust["para"], "kar": kat(kar), "sat": kat(sat), "fav": kat(fav),
            "e": int(bool(par and any(par))), "oz": kat(oz and oz[:2]), "bor": kat(bor and bor[:2]), "nkt": kat(nkt and nkt[:2]), "fin": tip or int(bool(fs and sat and (fs[0] or 0) > .05 * (sat[0] or 1))), "ser": kat(ser)}


# ---------------------------------------------------------------- hesap
def tufe_dizi():
    """Aylık TÜFE düzeyi, 'YYYY-MM' → sayı; kiyas.json 2010'dan, borsa_bilgi.json son ayları"""
    K, B = arastir._json("kiyas.json"), (arastir._json("borsa_bilgi.json") or {}).get("tufe", {})
    d = {a: v for a, v in zip(K["ay"], K["s"]["tufe"]) if v}
    for a, y in sorted(B.get("aylik", {}).items()):
        o = (pd.Period(a) - 1).strftime("%Y-%m")
        if a not in d and o in d:
            d[a] = d[o] * (1 + y / 100)
    return d


def aylar(son, n=3):
    """Dönemin ayları: ('2026-09-30', 3) → ['2026-07', '2026-08', '2026-09']"""
    p = pd.Period(son[:7])
    return [(p - i).strftime("%Y-%m") for i in range(n)][::-1]


def kac_ay(o):
    return round((pd.Timestamp(o["s"]) - pd.Timestamp(o["b"])).days / 30.44) if o["b"] else 12


def tur(k, L):
    """Rakamlar hangi parayla? e: bilanço gününün parası, n: olduğu gibi, d: defter dövizle.
    Enflasyon muhasebesinde geçen yıl sonunun özkaynağı her raporda yeniden çevrilir; iki raporda aynı duruyorsa çevrilmiyordur."""
    if k in ARACI or L and L[-1]["fin"] in (2, 3):
        return "n"
    A = sorted((o for o in L if kac_ay(o) < 12 and o["oz"] and o["oz"][1:] and o["oz"][1]), key=lambda o: o["s"], reverse=True)   # en yeni hesap yılı belirler: 2023 sonuna dek kimse enflasyon muhasebesi uygulamadı
    for a in A:
        for b in A:
            if a["b"] == b["b"] and a["s"] > b["s"] and a["k"] == b["k"]:
                return "d" if abs(a["oz"][1] / b["oz"][1] - 1) < .002 else "e"
    return "e" if L[-1]["e"] else "d"


def donemler(L):
    """Raporlardan çeyrek ve yıl tablosu. {('c', bitiş): {alan: (rakam, hangi ayın parası)}}, {('y', bitiş): ...}. Her dönemde kendi raporu, yoksa sonraki yılın karşılaştırma sütunu."""
    C, Y = {}, {}
    ay_ = lambda s: s[:7]
    once = lambda s: (pd.Period(ay_(s)) - 12).strftime("%Y-%m")

    def koy(D, s, ad, v, para, asil):
        if v is None:
            return
        h = D.setdefault(s, {})
        if ad not in h or (asil and not h[ad][2]):
            h[ad] = (v, para, asil)
    for o in L:
        n, s = kac_ay(o), ay_(o["s"])
        for ad in ("kar", "sat"):
            v = o[ad]
            if not v:
                continue
            if n >= 11:
                koy(Y, s, ad, v[0], s, True)
                koy(Y, once(o["s"]), ad, v[1] if len(v) > 1 else None, s, False)
            elif n <= 4:
                koy(C, s, ad, v[0], s, True)
                koy(C, once(o["s"]), ad, v[1] if len(v) > 1 else None, s, False)
            elif len(v) >= 4:
                koy(C, s, ad, v[2], s, True)
                koy(C, once(o["s"]), ad, v[3], s, False)
    return C, Y


def isle_hisse(k, L, E, kur, kur_son):
    """Bir hissenin yılları, çeyrekleri, son 12 ayı (milyar TL ya da milyar dolar, bugünkü parayla). E: TÜFE, kur: aylık ortalama dolar"""
    L = sorted((o for o in L if o["p"] == "TL"), key=lambda o: (o["s"], o["k"], o.get("no") or 0))
    # aynı dönemde konsolide varsa o, düzeltilmişse son sürümü
    T = {}
    for o in L:
        a = (o["b"], o["s"])
        if a not in T or o["k"] >= T[a]["k"]:
            T[a] = o
    L = sorted(T.values(), key=lambda o: (o["s"], o["b"] or ""))
    if not L:
        return None
    t, son = tur(k, L), max(E)
    C, Y = donemler(L)
    ort = lambda D, s, n: float(np.mean([D[a] for a in aylar(s + "-01", n) if a in D] or [np.nan]))
    en = lambda a: E.get(a) or E[max(x for x in E if x <= a)]

    def bugun(v, para, s, n):
        """v bin TL → milyar, bugünkü parayla (d: dolar)"""
        if v is None:
            return None
        x = v / 1e6 * (en(son) / en(para) if t == "e" else en(son) / ort(E, s, n) if t == "n" else 1 / ort(kur, s, n))
        return None if x != x else x
    # dördüncü çeyrek = yıl − ilk dokuz ay
    dokuz = {o["s"][:7]: o for o in L if 8 <= kac_ay(o) <= 10}
    for o in L:
        if kac_ay(o) < 11:
            continue
        s, d = o["s"][:7], dokuz.get((pd.Period(o["s"][:7]) - 3).strftime("%Y-%m"))
        if not d or d["k"] != o["k"]:
            continue
        cev = en(s) / en(d["s"][:7]) if t == "e" else 1
        for ad in ("kar", "sat"):
            if o[ad] and d[ad]:
                C.setdefault(s, {}).setdefault(ad, (o[ad][0] - d[ad][0] * cev, s, True))
                if len(o[ad]) > 1 and len(d[ad]) > 1 and o[ad][1] is not None and d[ad][1] is not None:
                    C.setdefault((pd.Period(s) - 12).strftime("%Y-%m"), {}).setdefault(ad, (o[ad][1] - d[ad][1] * cev, s, False))
    cey = {s: {ad: bugun(v[0], v[1], s, 3) for ad, v in h.items()} for s, h in C.items()}
    yil = {}
    for s, h in Y.items():
        if t == "d":                                                         # dolar: dört çeyreğin toplamı
            q = [cey.get(a, {}) for a in ((pd.Period(s) - 3 * i).strftime("%Y-%m") for i in range(4))]
            yil[s] = {ad: (sum(x[ad] for x in q) if all(x.get(ad) is not None for x in q) else None) for ad in h}
        else:
            yil[s] = {ad: bugun(v[0], v[1], s, 12) for ad, v in h.items()}
    o = L[-1]
    s = o["s"][:7]
    son4 = [cey.get((pd.Period(s) - 3 * i).strftime("%Y-%m"), {}) for i in range(4)]
    oniki = {ad: (sum(x[ad] for x in son4) if all(x.get(ad) is not None for x in son4) else None) for ad in ("kar", "sat")}
    # F/K için son 12 ay: son yıllık + bu yıl − geçen yılın aynı dönemi, son bilançonun parasıyla (bin TL)
    if kac_ay(o) >= 11:
        yl, fv = o["kar"][0], (o["fav"] or [None])[0]
    else:
        g = next((x for x in L if kac_ay(x) >= 11 and x["s"][:7] == (pd.Period(o["b"][:7]) - 1).strftime("%Y-%m")), None)
        c = (en(s) / en(g["s"][:7]) if t == "e" else 1) if g else None
        f = lambda ad: g[ad][0] * c + o[ad][0] - o[ad][1] if g and g[ad] and o[ad] and None not in (g[ad][0], o[ad][0], o[ad][1]) else None
        yl, fv = f("kar"), f("fav")
    return {"t": t, "o": o, "cey": cey, "yil": yil, "oniki": oniki, "yl": yl, "fv": fv}


# ---------------------------------------------------------------- bilanço günleri
def tepkiler(S, H, gunler):
    """{kod: [bilanço sayısı, tepki ortancası, sıradan gün ortancası, BIST100'ü geçenler, [[gün, fark, hisse, BIST100, dönem], ... son 8]]} ve bütün hisselerin özeti.
    Tepki günü: işlem günü 18.00'den önce yayımlandıysa o gün, değilse sonraki işlem günü. Fark: hisse % − BIST100 %. 2016'dan beri."""
    import kimlik
    C, X = S["C"], S["XU"].pct_change(fill_method=None) * 100
    ix, bas = C.index, pd.Timestamp("2016-01-01")
    atla = kimlik.uyumsuz(S, H)                                              # endeksin o günkü rakamı bozuk
    O, hep, yuk, sir, kat = {}, 0, 0, [], []
    for k in C.columns:
        d = C[k].dropna().pct_change(fill_method=None) * 100
        f = (d - X.reindex(d.index))[bas:].dropna()
        f = f[~f.index.isin(atla)]
        G = {}
        for don, t in gunler.get(k, []):
            t = pd.Timestamp(t)
            g = t.normalize()
            if t < bas:
                continue
            if g not in ix or t.hour >= 18:
                j = int(ix.searchsorted(g, side="right"))
                if j >= len(ix):
                    continue
                g = ix[j]
            if g in f.index:
                G.setdefault(g, don)
        if not G:
            continue
        L = sorted(G.items())
        y = [float(f[g]) for g, _ in L]
        o = f.drop(index=list(G))
        s8 = [[g.date().isoformat(), round(float(f[g]), 1) + 0.0, round(float(d[g]), 1) + 0.0, round(float(X[g]), 1) + 0.0, don] for g, don in L[-8:]]
        yet = len(y) >= 8
        O[k] = [len(y), round(float(np.median(np.abs(y))), 2) if yet else None, round(float(o.abs().median()), 2) if yet else None, sum(v > 0 for v in y), s8]
        if yet:
            hep, yuk = hep + len(y), yuk + sum(v > 0 for v in y)
            sir.append(float((o > 0).mean()))
            kat.append(np.median(np.abs(y)) / o.abs().median())
    return O, {"bn": hep, "bk": round(float(np.median(kat)), 1), "by": round(100 * yuk / max(1, hep)), "bs": round(100 * float(np.mean(sir)))}


# ---------------------------------------------------------------- uygulamanın dosyası
def hesapla(H, ar, S=None):
    """sirket_ham.json + bugünkü fiyatlar → sirket.json"""
    import kimlik
    S = S or kimlik.seriler(ar["yer"])
    V, E = ar["v"], tufe_dizi()
    b30 = [k for k, v in V.items() if v.get("b") == 30]
    son_kur = V["GRAM"]["p"] * 31.1035 / V["ONS"]["p"]
    kur = {a.strftime("%Y-%m"): float(v) * son_kur for a, v in S["USD"]["2015-01-01":].resample("ME").mean().items()}
    adet = arastir._json("hisse_adet.json") or {}
    T, ozt = tepkiler(S, b30, H["gun"])
    O = {}
    yv = lambda x, d: None if x is None or x != x else round(float(x), d) + 0.0
    y4 = lambda x: None if x is None or x != x else float(f"{x:.4g}") + 0.0    # dört anlamlı hane: küçük dolar kârları da ayırt edilsin
    for k, v in V.items():
        L = H["r"].get(k)
        if not L or k in ("XU", "ONS", "GRAM"):
            continue
        R = isle_hisse(k, L, E, kur, son_kur)
        if not R:
            continue
        o, t = R["o"], R["t"]
        g = "a" if k in ARACI else ("", "h", "b", "s")[o["fin"]]                 # b banka, s sigorta, a aracı kurum, h finans kolu olan holding ya da şirket
        ser = (o["ser"] or [None])[0]
        n = (adet.get(k) or {}).get("n")
        n = n / 1000 if n and (not ser or n / 1000 >= .9 * ser) else ser         # pay adedi (bin): motorun listesi; tek sınıf pay sayılmışsa sermaye
        pp = n * v["p"] / 1e6 if n else None                                     # piyasa değeri, milyar TL
        s = o["s"][:7]
        don = kur.get(s) or son_kur                                              # bilanço ayının ortalama kuru
        yl, oz = R["yl"], (o["oz"] or [None])[0]
        fk = pd_ = nb = None
        if pp and R["t"] == "d":
            q = R["oniki"]["kar"]
            fk = pp / son_kur / q if q and q > 0 else None
            pd_ = pp / son_kur / (oz / 1e6 / don) if oz and oz > 0 else None
        elif pp:
            fk = pp / (yl / 1e6) if yl and yl > 0 else None
            pd_ = pp / (oz / 1e6) if oz and oz > 0 else None
        bz = 0
        if g == "" and o["bor"] and o["nkt"] and o["bor"][0] is not None and R["fv"] is not None:
            net = o["bor"][0] - (o["nkt"][0] or 0)
            fv = R["fv"] * (don / np.mean([kur[a] for a in aylar(o["s"], 12) if a in kur]) if t == "d" else 1)
            nb = 0.0 if net <= 0 else net / fv if fv > 0 else None
            bz = int(net > 0 and fv <= 0)
        yil = [[a[:4] if a[5:7] in ("12", "11") else str(int(a[:4]) - 1), y4(x.get("kar")), y4(x.get("sat"))] for a, x in sorted(R["yil"].items())][-4:]
        cy = [[a, y4(x.get("kar")), y4(x.get("sat"))] for a, x in sorted(R["cey"].items())]
        while cy and cy[0][1] is None:
            cy.pop(0)
        bu, ge = R["cey"].get(s, {}), R["cey"].get((pd.Period(s) - 12).strftime("%Y-%m"), {})
        gz = {d: a for d, a in H["gun"].get(k, [])}
        O[k] = {"t": t, "g": g, "y": yil, "o": [y4(R["oniki"].get("kar")), y4(R["oniki"].get("sat"))], "c": cy[-8:], "q": [y4(bu.get("kar")), y4(ge.get("kar")), y4(bu.get("sat")), y4(ge.get("sat"))],
                "pp": yv(pp, 1), "fk": yv(fk, 1), "pd": yv(pd_, 2), "nb": yv(nb, 1), "bz": bz, "r": [o["no"], gz.get(o["yc"]) or o.get("t") or "", o["yc"], o["s"]], "s": siradaki(k, H, o["yc"], gz), "b": T.get(k)}
    bnk = [k for k in O if O[k]["g"] == "b"]
    ort = lambda ad, K: yv(np.median([O[k][ad] for k in K if k in O and O[k][ad]] or [np.nan]), 2 if ad == "pd" else 1)
    ayl = sorted(a for a in E if a >= "2010-01")
    x12 = lambda s: float(s.iloc[-1] / s.asof(s.index[-1] - pd.DateOffset(years=1)) - 1) * 100
    return {"t": ar["t"], "ort": {"fk": ort("fk", b30), "pd": ort("pd", b30), "fkb": ort("fk", bnk), "pdb": ort("pd", bnk), **ozt, **takvim_ozet(H)},
            "g12": [round(x12(S["XU"]), 1), round((math.exp(S["PPF"].iloc[-1] - S["PPF"].asof(S["PPF"].index[-1] - pd.DateOffset(years=1))) - 1) * 100, 1)],
            "tufe": {"bas": ayl[0], "son": ayl[-1], "v": [round(E[a], 1) for a in ayl]}, "v": O}


def sonraki(yc):
    y, c = map(int, yc.split("/"))
    return f"{y + (c == 4)}/{c % 4 + 1}"


ISTISNA = {"2020/1", "2023/4", "2024/1", "2024/2"}                           # salgın ve enflasyon muhasebesine geçişte ek süre verilen dönemler


def tahmin_farki(gz):
    """Geçen yılın aynı dönemine bakan tahmin, son beş yılda gerçek açıklama gününden kaç gün uzaktı: [gün, ...]"""
    f = []
    for d, t in gz.items():
        y, c = d.split("/")
        e = gz.get(f"{int(y) - 1}/{c}")
        if e and d not in ISTISNA and f"{int(y) - 1}/{c}" not in ISTISNA and t[:10] >= str(date.today() - timedelta(days=5 * 366)):
            a, b = date.fromisoformat(t[:10]), pd.Timestamp(e[:10]) + pd.DateOffset(years=1)
            b += timedelta(days=max(0, 7 - b.weekday()) if b.weekday() > 4 else 0)
            f.append(abs((pd.Timestamp(a) - b).days))
    return f


def sapma(gz):
    """Tahmin bu hissede genelde kaç gün şaşıyor: farkların %80'inin içinde kaldığı gün sayısı (en az 2)"""
    f = tahmin_farki(gz)
    return max(2, int(math.ceil(np.quantile(f, .8)))) if len(f) >= 4 else None


def takvim_ozet(H):
    """Şirketlerin duyurduğu günlerin kaçı tuttu (rapor o gün ya da o gece, sabah altıdan önce); geçen yıla bakan tahminin yüzde kaçı 2 ve 7 gün içinde tuttu"""
    G = {(k, d): t for k, L in H["gun"].items() for d, t in L}
    D = [str(datetime.fromisoformat(G[(k, x[0])]) - timedelta(hours=6 if G[(k, x[0])][11:13] < "06" else 0))[:10] == x[1] for k, L in H["tak"].items() for x in L if (k, x[0]) in G and x[3] < G[(k, x[0])][:10]]
    f = np.array([g for L in H["gun"].values() for g in tahmin_farki(dict(L))])
    return {"dn": len(D), "dt": int(sum(D)), "t2": round(float((f <= 2).mean()) * 100) if len(f) else 0, "t7": round(float((f <= 7).mean()) * 100) if len(f) else 0}


def siradaki(k, H, yc, gz):
    """Sıradaki raporun dönemi, geçen yıl aynı dönemin açıklandığı gün, KAP'taki son gün, şirketin duyurduğu gün, duyurunun bildirim no'su,
    tahminin bu hissede kaç gün şaştığı, şirket son bir yılda kaç dönemin gününü duyurdu, ortanca kaç gün önce"""
    d = sonraki(yc)
    y, c = d.split("/")
    T = H["tak"].get(k, [])
    e = next((x for x in T if x[0] == d), None)
    yil = str(date.today() - timedelta(days=366))
    once = [(date.fromisoformat(x[1]) - date.fromisoformat(x[3])).days for x in T if yil <= x[1] and x[3] < x[1]]
    return [d, (gz.get(f"{int(y) - 1}/{c}") or "")[:10] or None, H.get("bek", {}).get(k, {}).get(d), e and e[1], e and e[2], sapma(gz), len(once), int(np.median(once)) if once else None]


def beklenen(oid):
    """KAP takvimi: {kod: {'2026/4': '2027-03-11'}}, finansal raporun son yayım günü. oid: {kod: [üye kimliği, KAP'taki unvan]}"""
    b = date.today()
    x = json.loads(al(KAP + "/api/expected-disclosure-inquiry/company", {"startDate": str(b), "endDate": str(b + timedelta(days=200)), "memberTypes": ["IGS"], "mkkMemberOidList": [v[0] for v in oid.values()], "disclosureClass": "",
                                                                          "subjects": [], "mainSector": "", "sector": "", "subSector": "", "market": "", "index": "", "year": "", "term": "", "ruleType": ""}))
    if not isinstance(x, list):
        raise ValueError("KAP takvimi beklenmeyen yanıt verdi")
    ad, O = {v[1]: k for k, v in oid.items()}, {}
    for q in x:
        k = ad.get(q.get("kapTitle"))
        if k and q.get("subject") == "Finansal Rapor" and q.get("ruleTypeTerm") in CEYREK:
            g, a, y = q["endDate"].split(".")
            h, e = O.setdefault(k, {}), f"{q['year']}/{CEYREK[q['ruleTypeTerm']]}"
            h[e] = min(h.get(e, "9"), f"{y}-{a}-{g}")                        # banka önce konsolide olmayan raporu yayımlar: ilk son gün
    return O


# ---------------------------------------------------------------- her akşam: yeni raporlar
ALAN = ("no", "t", "yc", "b", "s", "k", "p", "e", "fin", "kar", "sat", "fav", "oz", "bor", "nkt", "ser")   # ham dosyada her rapor bir liste


def ham_oku():
    H = arastir._json(HAM) or {}
    H["r"] = {k: [dict(zip(ALAN, x)) for x in L] for k, L in H.get("r", {}).items()}
    for a, b in (("oid", {}), ("gun", {}), ("bek", {}), ("kuyruk", []), ("tak", {}), ("takk", [])):
        H.setdefault(a, b)
    return H


def ham_yaz(H):
    """Her hisse kendi satırında: git yalnız değişen satırı saklasın."""
    d = lambda x: json.dumps(x, ensure_ascii=False, separators=(",", ":"))
    b = {k: [[o.get(a) for a in ALAN] for o in L] for k, L in sorted(H["r"].items())}
    s = ["{" + ",\n".join([f'"{a}":{d(H.get(a))}' for a in ("alindi", "bekt", "kuyruk", "takk", "oid", "bek")]
                          + ['"tak":{\n' + ",\n".join(f'"{k}":{d(v)}' for k, v in sorted(H["tak"].items())) + "}", '"gun":{\n' + ",\n".join(f'"{k}":{d(v)}' for k, v in sorted(H["gun"].items())) + "}", '"r":{\n' + ",\n".join(f'"{k}":{d(v)}' for k, v in b.items()) + "}"]) + "}\n"]
    with open(HAM + ".yeni", "w", encoding="utf-8") as f:
        f.write(s[0])
    json.load(open(HAM + ".yeni", encoding="utf-8"))                         # bozuk dosya eskisinin yerine geçmesin
    os.replace(HAM + ".yeni", HAM)


def buda(k, L, bugun):
    """Uygulamanın gösterdiği süre kadarı kalır: yıllık raporlar 5 yıl, ara raporlar 26 ay (dolarla gösterilenlerde 5 yıl)."""
    y5, a26 = str(bugun - timedelta(days=5 * 366)), str(bugun - timedelta(days=26 * 31))
    L = list({(o["b"], o["s"], o["k"]): o for o in sorted(L, key=lambda o: o.get("no") or 0)}.values())                                                  # düzeltilen raporun yalnız son sürümü
    d = tur(k, sorted(L, key=lambda o: (o["s"], o["k"]))) == "d" if L else False
    return [o for o in L if o["s"] >= (y5 if d or kac_ay(o) >= 11 else a26)]


def uyeler(kodlar):
    """BIST 100'e yeni giren hisselerin KAP üye kimliği"""
    b = al(KAP + "/bist-sirketler").replace('\\"', '"')
    O = {}
    for m in re.finditer(r'\{"mkkMemberOid":"([0-9A-Fa-f]+)","kapMemberTitle":"([^"]*)"[^{}]*?"stockCode":"([^"]*)"', b):
        for k in re.split(r"[,\s]+", m[3]):
            if k in kodlar:
                O[k] = [m[1], m[2]]
    return O


def rapor_ekle(H, x, yeni_hisse=False):
    """Listeden gelen satırı işler: açıklama anını yazar, gerekiyorsa okunacaklara ekler."""
    don = f"{x['yil']}/{x['ceyrek']}"
    for k in x["kod"]:
        if k not in H["oid"]:
            continue
        G = H["gun"].setdefault(k, [])
        e = next((g for g in G if g[0] == don), None)
        if x["t"] >= "2016":
            if e is None:
                G.append([don, x["t"]])
                G.sort(key=lambda g: g[1])
            elif x["t"] < e[1]:
                e[1] = x["t"]
        if x.get("eski") or any(o["no"] == x["no"] for o in H["r"].get(k, [])) or any(q[0] == x["no"] and q[1] == k for q in H["kuyruk"]):
            continue
        yas = (date.today() - date.fromisoformat(x["t"][:10])).days
        if yas <= (1500 if x["ceyrek"] == 4 else 800):
            H["kuyruk"].append([x["no"], k, x["t"], don])


def duyuru_ekle(H, k, no, t, oku):
    """Okunan takvimi yazar: tak[kod] = [[dönem, açıklama günü, bildirim no, duyuru günü]]. Aynı dönemin son duyurusu geçerlidir; iki yıldan eskisi atılır."""
    L = [x for x in H["tak"].get(k, []) if not (x[0] in oku and x[2] <= no)]
    L += [[d, g, no, t] for d, g in oku.items() if not any(x[0] == d for x in L)]
    H["tak"][k] = sorted((x for x in L if x[1] >= str(date.today() - timedelta(days=760))), key=lambda x: x[1])


def tazele(ar, en_cok=12, sure=70):
    """KAP'taki yeni raporlar okunur; sığmayan sonraki çalışmaya kalır. Döner: (okunan, uyarı)"""
    H, bas, uyari = ham_oku(), time.time(), []
    bugun = date.today()
    kodlar = [k for k in ar["yer"] if k in ar["v"]]
    yeni = [k for k in kodlar if k not in H["oid"]]
    if yeni:
        H["oid"].update(uyeler(set(yeni)))
        for k in [k for k in yeni if k in H["oid"]][:3]:
            for i in range(4):
                time.sleep(ARA_SN)
                for x in raporlar(bugun - timedelta(days=365 * (i + 1)), bugun - timedelta(days=365 * i), [H["oid"][k][0]]):
                    rapor_ekle(H, x)
    ilk = date.fromisoformat(H.get("alindi") or str(bugun - timedelta(days=30))) - timedelta(days=4)
    for x in raporlar(max(ilk, bugun - timedelta(days=360)), bugun, [v[0] for v in H["oid"].values()]):
        rapor_ekle(H, x)
    if yeni or str(bugun - timedelta(days=6)) >= (H.get("bekt") or ""):
        try:
            H["bek"], H["bekt"] = beklenen(H["oid"]), str(bugun)
        except Exception as e:
            uyari.append(f"takvim {type(e).__name__}")
    kalan, n, m = [], 0, 0
    try:                                                                     # şirketlerin duyurduğu bilanço günleri
        time.sleep(ARA_SN)
        for no, t, kod in duyurular(ilk if H["tak"] else bugun - timedelta(days=100), bugun, [v[0] for v in H["oid"].values()]):
            H["takk"] += [[no, k, t] for k in kod if k in H["oid"] and not any(x[2] == no for x in H["tak"].get(k, [])) and not any(x[0] == no and x[1] == k for x in H["takk"])]
        sira, H["takk"] = sorted(H["takk"], reverse=True), []
        for i, (no, k, t) in enumerate(sira):
            if m >= en_cok or time.time() - bas > sure:
                H["takk"] += sira[i:]
                break
            try:
                time.sleep(ARA_SN)
                duyuru_ekle(H, k, no, t, duyuru_oku(al(f"{KAP}/Bildirim/{no}")))
                m += 1
            except Exception as e:
                uyari.append(f"{k} takvimi: {type(e).__name__} {e}"[:70])
                if (bugun - date.fromisoformat(t)).days < 20:
                    H["takk"].append([no, k, t])
    except Exception as e:
        uyari.append(f"duyurular {type(e).__name__}")
    H["kuyruk"].sort(key=lambda q: q[2], reverse=True)                      # en yeni rapor önce
    for i, (no, k, t, don) in enumerate(H["kuyruk"]):
        if n + m >= en_cok or time.time() - bas > sure or any("429" in u for u in uyari):
            kalan += H["kuyruk"][i:]
            break
        try:
            time.sleep(ARA_SN if n + m else 0)
            o = ozet(SAYFA.pop(no, None) or al(f"{KAP}/Bildirim/{no}"))
            H["r"].setdefault(k, []).append({**{a: o.get(a) for a in ALAN}, "no": no, "t": t, "yc": don})
            H["r"][k] = buda(k, H["r"][k], bugun)
            n += 1
        except Exception as e:
            uyari.append(f"{k} {don}: {type(e).__name__} {e}"[:70])
            if (bugun - date.fromisoformat(t[:10])).days < 20 or "429" in str(e):    # yirmi gün boyunca okunamayan rapor bırakılır
                kalan.append([no, k, t, don])
    H["kuyruk"], H["alindi"] = kalan, str(bugun)
    ham_yaz(H)
    return H, n, uyari


def isle(ar, en_cok=12, sure=70):
    """Motorun her akşam çağırdığı adım. KAP cevap vermezse eldeki raporlarla hesap yine yenilenir."""
    n, uyari = 0, []
    try:
        H, n, uyari = tazele(ar, en_cok, sure)
    except Exception as e:
        H, uyari = ham_oku(), [f"KAP: {type(e).__name__} {e}"[:100]]
    X = hesapla(H, ar)
    if len(X["v"]) < 60:
        raise ValueError(f"yalnız {len(X['v'])} şirket hesaplandı")
    arastir._kaydet(DOSYA, X)
    return {"ok": not any(u.startswith("KAP") for u in uyari), "msg": "; ".join(uyari)[:160] or None, "date": H.get("alindi"), "n": len(X["v"]), "yeni": n, "kalan": len(H["kuyruk"])}


# ---------------------------------------------------------------- denetim ve komut satırı
def denetle():
    """Eksik ve tutarsız kayıtlar: [cümle]. Boşsa sorun yok."""
    H, X, ar = ham_oku(), arastir._json(DOSYA) or {"v": {}}, arastir._json("arastir.json")
    o, bugun, E = [], str(date.today()), tufe_dizi()
    for k, v in ar["v"].items():
        if k in ("XU", "ONS", "GRAM"):
            continue
        L = sorted(H["r"].get(k, []), key=lambda q: q["s"])
        if not L:
            o.append(f"{k}: okunmuş rapor yok")
            continue
        for a in L:
            if not a["kar"] or a["kar"][0] is None or not a["oz"]:
                o.append(f"{k} {a['yc']}: kâr ya da özkaynak okunamadı")
            p = next((b for b in L if b["b"] and b["b"] == a["b"] and b["k"] == a["k"] and kac_ay(b) == kac_ay(a) - 3), None)
            if p and a["kar"] and p["kar"] and len(a["kar"]) > 3 and None not in (a["kar"][0], a["kar"][2], p["kar"][0]):
                m, n = E.get(a["s"][:7]), E.get(p["s"][:7])                      # çeyrek = birikimli − önceki birikimli (enflasyon muhasebesinde bugünün parasıyla)
                bek = a["kar"][0] - p["kar"][0] * (m / n if m and n and tur(k, L) == "e" else 1)
                if abs(a["kar"][2] - bek) > .25 * max(abs(a["kar"][2]), abs(bek), .1 * abs(a["kar"][0])) + 2e5:
                    o.append(f"{k} {a['yc']}: çeyrek kârı {a['kar'][2] / 1e6:.2f}, birikimlilerden {bek / 1e6:.2f} milyar; sütunlar karışmış ya da eski dönem düzeltilmiş olabilir")
        x = X["v"].get(k)
        if not x:
            o.append(f"{k}: hesap yok")
        elif x["o"][0] is None:
            o.append(f"{k}: son 12 ay hesaplanamadı")
        g = (H.get("bek", {}).get(k) or {}).get(sonraki(L[-1]["yc"]))
        if g and g < bugun:
            o.append(f"{k}: {sonraki(L[-1]['yc'])} raporunun son günü {g} geçti, rapor okunmadı")
        e = next((x for x in H["tak"].get(k, []) if x[0] == sonraki(L[-1]["yc"])), None)
        if e and e[1] < str(date.today() - timedelta(days=3)):
            o.append(f"{k}: {e[0]} raporu {e[1]} günü açıklanacaktı, okunmadı")
    if H["kuyruk"] or H["takk"]:
        o.append(f"{len(H['kuyruk'])} rapor, {len(H['takk'])} takvim duyurusu sırada bekliyor")
    return o


if __name__ == "__main__":
    is_ = sys.argv[1] if len(sys.argv) > 1 else "denetle"
    AR = arastir._json("arastir.json")
    if is_ == "tazele":
        print(isle(AR, int(sys.argv[2]) if len(sys.argv) > 2 else 40, 1800))
    elif is_ == "hesapla":
        arastir._kaydet(DOSYA, hesapla(ham_oku(), AR))
        print("yazıldı")
    else:
        E_ = denetle()
        print("\n".join(E_ + ["DÜZELT" if E_ else "TAMAM"]))
