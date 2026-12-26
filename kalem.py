"""Bilanço arşivi: motorun okuduğu her finansal raporun ana kalemleri bilanco_kalem.jsonl dosyasına eklenir (26 Aralık 2026'da başladı).

Uygulama bu dosyayı okumaz, al sat kuralına da girmez; yalnız yeni fikirleri sınarken KAP'tan toplu indirme gerekmesin diye durur.
Satır   [hisse, dönem, yayın anı, bildirim no, konsolide mi, para birimi, enflasyon muhasebesi mi, {kalem: [cari, önceki, cari 3 ay, önceki 3 ay]}]
Birim   bin (raporun para birimi). Bilanço kalemlerinde «önceki» yılbaşıdır. Satır yalnız eklenir, değiştirilmez; dosyanın ilk satırı alan adlarıdır.
2010–2026'nın geçmişi kullanıcının gizli bist-arsiv deposunda; ikisini oradaki kur.py birleştirir."""
import json
import re

import sirket as S

DOSYA = "bilanco_kalem.jsonl"
BAS = '["kod","donem","yayin","no","konsolide","para","enflasyon","kalemler (bin): [cari, onceki, cari 3 ay, onceki 3 ay]"]\n'
R = re.compile


def N(s):
    """Etiketi karşılaştırılabilir yazıma çevirir: büyük harf, Türkçe harfsiz, tek boşluk"""
    s = (s or "").replace("İ", "I").replace("ı", "I").replace("i", "I").upper()
    return re.sub(r"\s+", " ", s.translate(str.maketrans("ÂÎÛÖÜÇŞĞ", "AIUOUCSG")).replace("*", "")).strip(" -:.")


GELIR = [("satis", R(r"^(HASILAT|SATIS GELIRLERI|SATISLAR|NET SATISLAR|SATIS GELIRLERI \(NET\)|HASILAT \(NET\))$")), ("finh", R(r"^FINANS SEKTORU FAALIYETLERI HASILATI$")),
         ("brut", R(r"^BRUT KAR ?/?\(?ZARARI?\)?$|^BRUT KAR/ZARAR$|^BRUT KAR$|^BRUT KAR/\(ZARAR\)$|^BRUT ESAS FAALIYET KARI.*")), ("tbrut", R(r"^TICARI FAALIYETLERDEN BRUT KAR.*")),
         ("gyg", R(r"^GENEL YONETIM GIDERLERI.*")), ("paz", R(r"^PAZARLAMA.*GIDERLERI.*|^PAZARLAMA GIDERLERI.*")), ("arge", R(r"^ARASTIRMA VE GELISTIRME GIDERLERI.*")),
         ("efk", R(r"^(ESAS )?FAALIYET KARI ?/? ?\(?ZARARI?\)?$|^(ESAS )?FAALIYET KARI$|^NET ESAS FAALIYET KARI.*|^FAALIYET KARI/\(ZARARI\)$")), ("fing", R(r"^(FINANSMAN|FINANSAL) GIDERLERI? ?(\(-\))?$|^FINANSMAN GIDERLERI.*|^FINANSAL GIDERLER.*"))]
NET = R(r"^(NET )?DONEM (NET )?KARI? ?(/|VEYA|\() ?\(?ZARARI?\)?( ?\(.*\))?$")
ANA = R(r"^(ANA ORTAKLIK PAYLARI|ANA ORTAKLIK PAYI|GRUBUN KARI ?/? ?\(?ZARARI?\)?.*|ANA ORTAKLIGA AIT.*PAY.*)$")
BILANCO = [("nakit", R(r"^NAKIT VE (NAKIT )?BENZERLERI$|^NAKIT DEGERLER VE.*")), ("stok", R(r"^STOKLAR( \(NET\))?$")), ("alacak", R(r"^TICARI ALACAKLAR( \(NET\))?$")), ("donen", R(r"^(TOPLAM )?DONEN VARLIKLAR( TOPLAMI)?$")),
           ("varlik", R(r"^(TOPLAM VARLIKLAR|VARLIKLAR TOPLAMI|AKTIF TOPLAMI|TOPLAM AKTIFLER|VARLIK TOPLAMI)$")), ("kvy", R(r"^(TOPLAM )?KISA VADELI YUKUMLULUKLER( TOPLAMI)?$")), ("uvy", R(r"^(TOPLAM )?UZUN VADELI YUKUMLULUKLER( TOPLAMI)?$")),
           ("kvb", R(r"^KISA VADELI BORCLANMALAR$")), ("uvkv", R(r"^UZUN VADELI BORCLANMALARIN KISA.*")), ("uvb", R(r"^UZUN VADELI BORCLANMALAR$")),
           ("oz", R(r"^([XVI]+[.] ?)?(TOPLAM )?(OZKAYNAKLAR|OZSERMAYE)( TOPLAMI)?$")), ("anaoz", R(r"^ANA ORTAKLIGA AIT OZKAYNAKLAR$")), ("sermaye", R(r"^ODENMIS SERMAYE$")), ("azinlik", R(r"^(AZINLIK PAYLARI|KONTROL GUCU OLMAYAN PAYLAR)$"))]
ISLETME, DEGIL, AMORT, YATIRIM = R(r"^(A[.)] ?)?(ISLETME|ESAS|FAALIYETLERDEN).*NAKIT"), R(r"ONCE|DEGISIM|DEGISIK|VARLIK VE YUK|DUZELTME"), R(r"^AMORTISMAN"), R(r"YATIRIM FAALIYET")
CAPEX = R(r"^MADDI VE MADDI OLMAYAN DURAN VARLIKLARIN ALIMINDAN")
dolu = lambda v: any(x not in (None, 0) for x in v)


def _sec(L, tanim):
    o = {}
    for a, v in L:
        if dolu(v):
            k = next((k for k, r in tanim if k not in o and r.match(a)), None)
            if k:
                o[k] = v
    return o


def _nakit(L):
    o, A = {}, []
    for n, (a, v) in enumerate(L):
        if not dolu(v):
            continue
        if AMORT.match(a):
            o.setdefault("amort", v)
        if CAPEX.match(a):
            o.setdefault("yatirim", v)
        if YATIRIM.search(a) and (A or n > 5):
            A.append(None)
        elif ISLETME.match(a) and not DEGIL.search(a) and None not in A:
            A.append((n, v))
    A = [x for x in A if x]
    if A:                                                                    # toplam satırı tablonun başında (yeni biçim) ya da bölümün sonunda
        o["cfo"] = A[0][1] if A[0][0] <= 2 else A[-1][1]
    return o


def _net(L):
    net = None
    for a, v in L:
        if net is None:
            if NET.match(a) and dolu(v):
                net = v
        elif ANA.match(a):
            return net, v if dolu(v) else net
        elif a.startswith(("TOPLAM KAPSAMLI", "DIGER KAPSAMLI")):
            break
    return net, net


def kalemler(metin):
    """Rapor sayfası ya da .xls → (konsolide mi, para, enflasyon muhasebesi mi, {kalem: değerler (bin)})"""
    ust, B, T = S.tablo(metin)
    f = ust["birim"] / 1000
    T = [(r or "", N(a), [None if x is None else x * f for x in v]) for r, a, v in T]
    gelir = next((r for r, a, v in T if r[:1] == "3" and NET.match(a)), None)
    bil, nak = next((r for r in B if r and r.startswith("21")), None), next((r for r in B if r and r[:2] in ("51", "52")), None)
    al = lambda rol: [(a, v) for r, a, v in T if rol and r == rol]
    G = al(gelir) or [(a, v) for r, a, v in T if r[:1] == "3"]
    o = _sec(G, GELIR)
    o["net"], o["ana"] = _net(G)
    o.update(_sec([(a, [v[2], v[5]] if len(v) >= 6 else v) for a, v in al(bil)], BILANCO))      # banka: TP, YP, toplam × iki dönem
    o.update(_nakit(al(nak)))
    par = next((v for a, v in G if a.startswith("NET PARASAL POZISYON")), None)
    o = {k: [None if x is None else round(x, 3 if abs(x) < 1000 else 0) for x in v[:4]] for k, v in o.items() if v}
    if not o.get("net") and not o.get("varlik"):
        raise ValueError("raporda gelir tablosu da bilanço da bulunamadı")
    return int(ust["konsolide"]), ust["para"] or "", int(bool(par and any(par))), o


def oku():
    """[[hisse, dönem, yayın, no, …]]; dosya yoksa boş"""
    try:
        with open(DOSYA, encoding="utf-8") as f:
            return [json.loads(x) for x in f.read().splitlines()[1:] if x]
    except OSError:
        return []


def ekle(yeni):
    """yeni: [(hisse, dönem, yayın anı, bildirim no, rapor metni)]. Döner: (eklenen satır, okunamayanlar)"""
    var, satir, hata, o = {(x[0], x[3]) for x in oku()}, [], [], {}
    for k, d, t, no, metin in yeni:
        if (k, no) in var:
            continue
        try:
            if no not in o:
                o[no] = kalemler(metin)
            ko, para, enf, v = o[no]
            satir.append(json.dumps([k, d, t, no, ko, para, enf, v], ensure_ascii=False, separators=(",", ":")).replace(".0,", ",").replace(".0]", "]"))
            var.add((k, no))
        except Exception as e:
            hata.append(f"{k} {d}: {type(e).__name__} {e}"[:80])
    if satir:
        try:
            bos = not open(DOSYA, encoding="utf-8").read(1)
        except OSError:
            bos = True
        with open(DOSYA, "a", encoding="utf-8") as f:
            f.write((BAS if bos else "") + "\n".join(satir) + "\n")
    return len(satir), hata
