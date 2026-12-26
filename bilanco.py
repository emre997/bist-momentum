"""Al sat kuralının kâr şartı: son bilançosunda kârı gerileyen hisse alınmaz, elde varsa ertesi gün satılır (26 Aralık 2026'da eklendi).

Gerileme  son yayımlanan raporun ÇEYREK net kârı (ana ortaklık payı), geçen yılın aynı çeyreğinin TÜFE ile bugüne getirilmiş kârından düşükse
Süre      raporun yayımlandığı günü izleyen ilk işlem akşamından başlayarak 42 işlem akşamı (yaklaşık 60 gün). Yeni rapor gelince ona bakılır
Bilinmeyen  geçen yılı olmayan (yeni halka arz) ya da raporu okunamayan hisse bu şarttan etkilenmez
Kaynak    KAP finansal raporları. bilanco.json: her hissenin son yedi dönemi [dönem, ilk yayın anı, bildirim no, çeyrek kârı, geçen yılın çeyreği
          (bugünün parasıyla), birikimli kâr, geçen yılın birikimlisi, enflasyon muhasebesi mi, konsolide mi]; bin TL
Tanım sinav/kar_gecmis.json ile 2010'dan beri sınandı (sinav/fikirler.py, «kar-60»). Değişmesi kullanıcının onayını gerektirir."""
import json
import os
import re
import time
from datetime import date, datetime, timedelta

import pandas as pd

import kalem
import sirket as S

DOSYA = "bilanco.json"
SURE = 42                                                                    # işlem akşamı
SAKLA = 7                                                                    # hisse başına dönem
DOVIZ = {"BRSAN", "BRYAT", "ENKAI", "EREGL", "ISDMR", "KORDS", "PGSUS", "TAVHL", "THYAO"}      # defterini dövizle tutanlar: raporda geçen yıl TÜFE ile düzeltilmemiştir
ALAN = ("d", "t", "no", "q", "qg", "k", "k0", "e", "ko")


def oku():
    try:
        with open(DOSYA, encoding="utf-8") as f:
            H = json.load(f)
    except (OSError, ValueError):
        H = {}
    H["v"] = {k: [dict(zip(ALAN, x)) for x in L] for k, L in H.get("v", {}).items()}
    for a, b in (("alindi", None), ("oid", {}), ("kuyruk", [])):
        H.setdefault(a, b)
    return H


def yaz(H):
    """Her hisse kendi satırında: git yalnız değişen satırı saklasın."""
    d = lambda x: json.dumps(x, ensure_ascii=False, separators=(",", ":"))
    m = "{" + ",\n".join([f'"{a}":{d(H[a])}' for a in ("alindi", "kuyruk", "oid")] + ['"v":{\n' + ",\n".join(f'"{k}":{d([[o.get(a) for a in ALAN] for o in L])}' for k, L in sorted(H["v"].items())) + "}"]) + "}\n"
    with open(DOSYA + ".yeni", "w", encoding="utf-8") as f:
        f.write(m)
    json.load(open(DOSYA + ".yeni", encoding="utf-8"))                       # bozuk dosya eskisinin yerine geçmesin
    os.replace(DOSYA + ".yeni", DOSYA)


# ---------------------------------------------------------------- bir raporun çeyreği
def _tufe(E, yil, ceyrek):
    """Dönemin son ayının fiyat düzeyi; ay henüz açıklanmadıysa son ayın hızıyla."""
    a = f"{yil}-{3 * ceyrek:02d}"
    if a in E:
        return E[a]
    A = sorted(E)
    if a < A[0]:
        return None
    n = (pd.Period(a) - pd.Period(A[-1])).n
    return E[A[-1]] * (E[A[-1]] / E[A[-2]]) ** n


def _sutunlar(o, c):
    """[bu yıl birikimli, geçen yıl birikimli, bu çeyrek, geçen yılın çeyreği]; sütunun yeri değil, başlığındaki tarih belirler"""
    a, D = list(o.get("kar") or []), [x for x in o.get("d") or []]
    if len(D) < len(a) or not any(len(x) > 1 and x[1] for x in D):
        return (a + [None] * 4)[:4]
    son, r = max(x[1] for x in D if x[1]), [None] * 4
    for v, (b, s) in zip(a, D):
        if not s:
            continue
        ay = round((date.fromisoformat(s) - date.fromisoformat(b)).days / 30.44) if b else 3 * c
        i = (0 if ay > 3 or c == 1 else 2) + (0 if s == son else 1)
        if r[i] is None:
            r[i] = v
    return r


def ceyrek(kod, donem, o, L, E):
    """Okunan rapordan (sirket.ozet) satır. L: hissenin eski satırları. Kurulamayan rakam None kalır."""
    y, c = map(int, donem.split("/"))
    a = _sutunlar(o, c)
    ias = int(o.get("fin") not in (2, 3) and kod not in DOVIZ and bool(o.get("e")))
    bul = lambda d: next((x for x in L if x["d"] == d), None)
    once, gy = bul(f"{y}/{c - 1}") if c > 1 else None, bul(f"{y - 1}/{c}")
    f = _tufe(E, y, c) / _tufe(E, y, c - 1) if once and ias else 1.0
    fark = lambda x, p: None if x is None or not once or once.get(p) is None else x - once[p] * f
    q = a[0] if c == 1 else a[2] if c < 4 and a[2] is not None else fark(a[0], "k")
    x = _tufe(E, y, c) / _tufe(E, y - 1, c) if _tufe(E, y - 1, c) else None
    if gy and gy.get("q") is not None and x:                                 # geçen yılın kendi raporundaki rakam, bugünün parasıyla
        qg = gy["q"] * x
    else:
        qg = a[1] if c == 1 else a[3] if c < 4 and a[3] is not None else fark(a[1], "k0")
        qg = None if qg is None or (not ias and not x) else qg * (1 if ias else x)
    r = lambda v: None if v is None else round(v)
    return {"d": donem, "q": r(q), "qg": r(qg), "k": r(a[0]), "k0": r(a[1]), "e": ias, "ko": int(o.get("k", 1))}


def ekle(H, kod, t, no, donem, o, E):
    L = H["v"].setdefault(kod, [])
    e = next((x for x in L if x["d"] == donem), None)
    if e and e["ko"] and not o.get("k", 1):                                  # konsolide varken tek başına tablo kullanılmaz
        return False
    s = ceyrek(kod, donem, o, [x for x in L if x is not e], E)
    s.update({"t": min(e["t"], t) if e else t, "no": no})                    # düzeltilen raporda süre ilk yayından sayılır
    if e:
        L.remove(e)
    L.append({a: s.get(a) for a in ALAN})
    H["v"][kod] = sorted(L, key=lambda x: x["d"])[-SAKLA:]
    return True


# ---------------------------------------------------------------- KAP'tan yenileme
def guncelle(kodlar, oncelik, bugun=None, en_cok=80, sure=330, ek=8):
    """Yeni raporları listeler ve okur. oncelik: önem sırasıyla hisseler (aday olabilecekler başta); hepsi okunur.
    Kalan hisselerden sakin akşamlarda en çok ek kadar okunur. Döner: (H, okunan, uyarı)"""
    H, bas, uyari, bugun = oku(), time.time(), [], bugun or date.today()
    try:
        yok = [k for k in kodlar if k not in H["oid"]]
        if yok:
            H["oid"].update(S.uyeler(set(yok)))
        a = max(date.fromisoformat(H["alindi"] or str(bugun - timedelta(days=20))) - timedelta(days=3), bugun - timedelta(days=120))
        okunan = {(x[0], x[3]) for x in kalem.oku()}                         # konsolidesi varken gelen tek başına rapor her akşam yeniden okunmasın
        while a <= bugun:                                                    # üye süzgeçsiz kısa aralık KAP'ta en hızlısı
            b = min(a + timedelta(days=3), bugun)
            for x in S.raporlar(a, b, []):
                d = f"{x['yil']}/{x['ceyrek']}"
                for k in x["kod"]:
                    if k in H["oid"] and not x["eski"] and (k, x["no"]) not in okunan and not any(o["no"] == x["no"] for o in H["v"].get(k, [])) and not any(q[0] == x["no"] and q[1] == k for q in H["kuyruk"]):
                        H["kuyruk"].append([x["no"], k, x["t"], d])
            a = b + timedelta(days=1)
            time.sleep(1.5)
        H["alindi"] = str(bugun)
    except Exception as e:
        uyari.append(f"KAP listesi: {type(e).__name__} {e}"[:90])
    sira = {k: i for i, k in enumerate(oncelik)}
    E, n, m, kalan, dur, okundu, arsiv = S.tufe_dizi(), 0, 0, [], False, {}, []
    for no, k, t, d in sorted(H["kuyruk"], key=lambda q: (sira.get(q[1], 9999), q[2])):
        ana = k in sira
        if dur or (ana and (n >= en_cok or time.time() - bas > sure)) or (not ana and (m >= ek or n > 20 or time.time() - bas > sure / 3)):
            kalan.append([no, k, t, d])
            continue
        try:
            if no not in okundu:
                time.sleep(S.ARA_SN)
                S.SAYFA[no] = S.al(f"{S.KAP}/Bildirim/{no}")
                okundu[no] = S.ozet(S.SAYFA[no])
                n, m = n + ana, m + (not ana)
            ekle(H, k, t, no, d, okundu[no], E)
            arsiv.append((k, d, t, no, S.SAYFA.get(no)))
        except Exception as e:
            dur = "429" in str(e)
            if ana:
                uyari.append(f"{k} {d}: {type(e).__name__} {e}"[:70])
            if dur or (bugun - date.fromisoformat(t[:10])).days < (20 if ana else 400):
                kalan.append([no, k, t, d])
    H["kuyruk"] = sorted(kalan, key=lambda q: q[2])
    yaz(H)
    try:                                                                     # bütün kalemler test arşivine; al sat kuralını etkilemez
        a, h = kalem.ekle(arsiv)
        if arsiv:
            print("Bilanço arşivi:", a, "rapor eklendi" + (f", {len(h)} okunamadı: {h[:3]}" if h else ""))
    except Exception as e:
        print("Bilanço arşivi yazılamadı:", type(e).__name__, str(e)[:100])
    return H, n + m, uyari


# ---------------------------------------------------------------- kural
def durum(H, t, takvim, sonraki_is_gunu=None):
    """t akşamı kârı gerilemiş sayılan hisseler: {kod: {d: dönem, g: yayın günü, i: ilk akşam, b: son akşam, q, qg (milyon TL)}}. takvim: işlem günleri."""
    t = pd.Timestamp(t).normalize()
    n = int(takvim.searchsorted(t, side="right")) - 1
    out = {}
    for k, L in H["v"].items():
        G = [x for x in L if x["t"][:10] < str(t.date())]
        x = max(G, key=lambda x: (x["t"], x["d"])) if G else None
        if not x or x["q"] is None or x["qg"] is None or x["q"] >= x["qg"]:
            continue
        i = int(takvim.searchsorted(pd.Timestamp(x["t"][:10]) + pd.Timedelta(days=1)))
        if i > n or n - i >= SURE:
            continue
        son = i + SURE - 1
        if son < len(takvim):
            b = takvim[son].date()
        else:                                                                # ileri tarih: iş günleri sayılır
            b = takvim[-1].date()
            for _ in range(son - len(takvim) + 1):
                b = sonraki_is_gunu(b) if sonraki_is_gunu else (pd.Timestamp(b) + pd.offsets.BDay(1)).date()
        out[k] = {"d": x["d"], "g": x["t"][:10], "i": takvim[i].date().isoformat(), "b": b.isoformat(), "q": round(x["q"] / 1000, 1), "qg": round(x["qg"] / 1000, 1)}
    return out


def okunmayan(H, t):
    """Yayımlandığı hâlde henüz okunamamış raporu olan hisseler (t gününden önce yayımlanan)."""
    return {k: d for no, k, y, d in H["kuyruk"] if y[:10] < str(pd.Timestamp(t).date())}


def denetle():
    """Eksik ve tutarsız kayıtlar: [cümle]. Boşsa sorun yok."""
    H, o, bugun = oku(), [], date.today()
    if len(H["v"]) < 400:
        o.append(f"yalnız {len(H['v'])} hissenin kârı kayıtlı")
    if not H["alindi"] or (bugun - date.fromisoformat(H["alindi"])).days > 4:
        o.append(f"KAP listesi {H['alindi']} gününden beri yenilenmedi")
    for k, L in H["v"].items():
        for x in L:
            if not re.fullmatch(r"20\d\d/[1-4]", x["d"]) or not re.fullmatch(r"\d{4}-\d\d-\d\d \d\d:\d\d", x["t"]):
                o.append(f"{k}: bozuk satır {x['d']} {x['t']}")
    try:
        K = {(x[0], x[3]) for x in kalem.oku()}
        ek_ = [f"{k} {x['d']}" for k, L in H["v"].items() for x in L if x["t"] >= "2026-12-27" and (k, x["no"]) not in K]
        if len(ek_) > 10:
            o.append(f"test arşivinde {len(ek_)} raporun kalemleri eksik: {', '.join(ek_[:3])}")
    except ValueError as e:
        o.append(f"{kalem.DOSYA} bozuk: {e}")
    esk = [q for q in H["kuyruk"] if (bugun - date.fromisoformat(q[2][:10])).days > 6]
    if len(esk) > 60:
        o.append(f"{len(esk)} rapor altı günden uzun süredir okunmadı")
    return o


if __name__ == "__main__":
    import sys
    if len(sys.argv) > 1 and sys.argv[1] == "tazele":
        S_ = [k.replace(".IS", "") for k in json.load(open("semboller.json", encoding="utf-8"))]
        H_, n_, u_ = guncelle(S_, S_, en_cok=int(sys.argv[2]) if len(sys.argv) > 2 else 40, sure=1500)
        print("okunan", n_, "sırada", len(H_["kuyruk"]), u_)
    X = denetle()
    print("\n".join(X) if X else "TAMAM")
