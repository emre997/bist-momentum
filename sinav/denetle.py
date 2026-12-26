"""fikir.json yayımlanabilir mi? Bir önceki sürümle karşılaştırır. «python3 sinav/kontrol.py --denetle» ile çalışır.

Ne arar: biçim ve uzunluk, silinen fikir, elle değiştirilen sınav sonucu, onaysız durum değişikliği, kaynak bağlantısı."""
import json
import os
import re
import subprocess
from datetime import date

import motor_sinav as M

ALAN = {"masraf", "emir", "risk", "sira", "piyasa", "para"}
DURUM = {"bekliyor", "veri", "sende", "gecti", "umut", "kaldi", "deneme", "kullanimda", "vazgecildi"}
GECIS = {("bekliyor", "gecti"), ("bekliyor", "umut"), ("bekliyor", "kaldi"), ("veri", "bekliyor"), ("bekliyor", "veri"), ("sende", "kullanimda"),
         ("gecti", "deneme"), ("umut", "deneme"), ("umut", "kullanimda"), ("gecti", "kullanimda"), ("gecti", "vazgecildi"), ("umut", "vazgecildi"), ("deneme", "kullanimda"), ("deneme", "vazgecildi")}
ONAYLI = {"deneme", "kullanimda", "vazgecildi"}                    # bu durumlara yalnız kullanıcının sohbetteki açık onayıyla geçilir
KONTROL = ["motor", "kaynak", "liste", "karar", "kural", "gecmis", "deneme", "canli", "vergi", "borsa"]


def main():
    H, U = [], []                                                  # hata, dikkat
    with open(os.path.join(M.DEPO, "fikir.json"), encoding="utf-8") as f:
        N = json.load(f)
    x = subprocess.run(["git", "-C", M.DEPO, "show", "origin/main:fikir.json"], capture_output=True, text=True).stdout
    E = json.loads(x) if x else None
    bugun = date.today().isoformat()
    gun = lambda t: isinstance(t, str) and re.fullmatch(r"\d{4}-\d\d-\d\d", t)

    def yazi(ad, v, lo, hi):
        if not isinstance(v, str) or not lo <= len(v) <= hi:
            H.append(f"{ad}: {lo}-{hi} karakter olmalı ({len(v) if isinstance(v, str) else 'yok'})")

    def bag(ad, u):
        for k in ([u] if isinstance(u, str) else u or []):
            if not re.match(r"https://[^\s/]+\.[^\s/]+", k):
                H.append(f"{ad}: kaynak https olmalı: {k}")

    kimlik = [r.get("id") for r in N["L"]]
    if len(set(kimlik)) != len(kimlik):
        H.append("aynı kimlikle iki fikir var")
    try:
        import fikirler
        tanim = set(fikirler.FIKIR)
    except Exception as e:                                         # fikirler.py bozuksa sınav da çalışmaz
        H.append(f"fikirler.py çalışmıyor: {e}")
        tanim = set()
    for r in N["L"]:
        k = r.get("id", "?")
        if not re.fullmatch(r"[a-z0-9-]{3,16}", k):
            H.append(f"{k}: kimlik 3-16 küçük harf, rakam ya da tire")
        yazi(f"{k}.ad", r.get("ad"), 6, 40)
        yazi(f"{k}.f", r.get("f"), 20, 130)
        yazi(f"{k}.n", r.get("n"), 15, 170)
        for a, b in (("y", 190), ("sn", 150), ("k", 110)):
            if a in r:
                yazi(f"{k}.{a}", r[a], 10, b)
        bag(k, r.get("u"))
        if r.get("a") not in ALAN or r.get("d") not in DURUM or not gun(r.get("ilk")) or r["ilk"] > bugun:
            H.append(f"{k}: alan, durum ya da tarih geçersiz")
        if r.get("d") in ("gecti", "umut", "kaldi") and not r.get("s"):
            H.append(f"{k}: sonuç durumu var ama sınav sonucu yok; sonucu yalnız sinav.py --yaz yazar")
        if r.get("d") == "bekliyor" and k not in tanim:
            U.append(f"{k}: tanımı sinav/fikirler.py'de yok, bir sonraki sınavdan önce yazılmalı")
        if r.get("d") in ("kaldi", "gecti", "umut") and not r.get("y"):
            U.append(f"{k}: yorum (y) yazılmamış")
    if sum(r.get("d") in ("bekliyor", "veri") for r in N["L"]) > 14:
        H.append("sırada en çok 14 fikir durabilir; en zayıfını çıkar")
    if E:
        eski = {r["id"]: r for r in E["L"]}
        for k, e in eski.items():
            y = next((r for r in N["L"] if r["id"] == k), None)
            if y is None:
                if e.get("s") or e["d"] not in ("bekliyor", "veri"):
                    H.append(f"{k}: sınanmış ya da denemedeki fikir silinemez")
                else:
                    U.append(f"{k}: bekleyen fikir çıkarılmış")
                continue
            if y["ilk"] != e["ilk"] or (e.get("s") and (y["f"] != e["f"] or y["ad"] != e["ad"])):
                H.append(f"{k}: ilk tarih ya da sınanmış fikrin tanımı değişmiş")
            if e.get("s") and y.get("s") != e["s"]:
                H.append(f"{k}: yazılmış sınav sonucu değiştirilemez")
            if y.get("s") and not e.get("s") and y["s"].get("tanim") != (N.get("sinav") or {}).get("tanim"):
                H.append(f"{k}: sınav sonucu sinav.py'den gelmemiş")
            if y.get("h") != e.get("h"):
                U.append(f"{k}: hesap (h) değişmiş, kaynağını yaz")
            if y["d"] != e["d"]:
                if (e["d"], y["d"]) not in GECIS:
                    H.append(f"{k}: {e['d']} → {y['d']} geçişi yok")
                elif y["d"] in ONAYLI and not gun(y.get("onay")):
                    H.append(f"{k}: {y['d']} için kullanıcının onay günü (onay) gerekir")
        for r in N["L"]:
            if r["id"] not in eski and r["d"] not in ("bekliyor", "veri", "sende") and not (r["d"] == "deneme" and gun(r.get("onay"))):
                H.append(f"{r['id']}: yeni fikir «bekliyor», «veri» ya da «sende» ile başlar; doğrudan denemeye yalnız kullanıcının onay günüyle (onay) girer")
        if N["E"] != E["E"]:
            H.append("E (daha önce sınananlar) değiştirilemez")
        if (N.get("sinav") or {}) != (E.get("sinav") or {}) and (N.get("sinav") or {}).get("t") != bugun and E.get("sinav"):
            H.append("sinav bölümü elle değişmiş")
    if len(N.get("degisen", [])) > 8:
        H.append("değişen kurallar en çok 8 satır")
    for q, g in enumerate(N.get("degisen", [])):
        yazi(f"degisen[{q}].ad", g.get("ad"), 8, 46)
        yazi(f"degisen[{q}].m", g.get("m"), 30, 230)
        yazi(f"degisen[{q}].e", g.get("e"), 15, 200)
        bag(f"degisen[{q}]", g.get("u"))
        if not g.get("u") or not (g.get("t") is None or gun(g["t"])):
            H.append(f"degisen[{q}]: kaynak ya da tarih eksik")
    K = N.get("kontrol") or {}
    if [x["k"] for x in K.get("L", [])] != KONTROL:
        H.append("kontrol satırları eksik ya da sırası bozuk; sinav/kontrol.py'yi çalıştır")
    for x in K.get("L", []):
        yazi(f"kontrol.{x['k']}", x.get("m"), 10, 170)
        if x.get("s") not in (0, 1, 2):
            H.append(f"kontrol.{x['k']}: durum 0, 1 ya da 2 olmalı")
        if x["k"] in ("vergi", "borsa") and not (gun(x.get("t")) and x["t"] <= bugun):
            H.append(f"kontrol.{x['k']}: bakıldığı gün (t) yok")
    if not gun(K.get("t")) or K["t"] > bugun or not gun(N.get("t")) or N["t"] > bugun:
        H.append("tarihler geçersiz")
    for a in H:
        print("HATA", a)
    for a in U:
        print("DİKKAT", a)
    print("TAMAM" if not H else f"{len(H)} hata var, yayımlama")
    return 1 if H else 0
