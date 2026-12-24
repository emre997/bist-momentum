"""kurum_tahmin.json, olaylar.json ve kriz_haber.json yayımlanmadan önce denetlenir: python3 kurum_denetle.py [--uygula]
--uygula: denetim temizse data.json'daki «tahmin» bölümünü ve taramada bulunan riskleri de yeniler (başka hiçbir alana dokunmaz).
Bir önceki sürümle (git HEAD) karşılaştırır; HATA varsa 1 ile çıkar, DİKKAT satırları kaynaktan bir kez daha bakılması gerekenlerdir.
Uygulamaya girmez, motor çağırmaz; 15 günlük yenileme görevi kullanır."""
import json
import re
import subprocess
import sys
from datetime import date

AD = {"enf": "Enflasyon", "faiz": "Politika faizi", "dolar": "Dolar/TL", "altin": "Ons altın", "bist": "BIST100"}
TAZE, SICRAMA = 120, 25                                                           # gün; aynı kurumun tahmini bu kadar % oynadıysa yeniden bak


def denetle(Y, E, D, bugun):
    """Y: yeni, E: önceki dosya, D: data.json. Dönen (hatalar, dikkatler, değişenler)."""
    H, U, G = [], [], []
    onceki = f"{bugun.year - (bugun.month == 1)}-{(bugun.month - 2) % 12 + 1:02d}"                # yıl sonu enflasyonu ocak başında açıklanır; o hedef ocakta durabilir
    x = {i: (D["tahmin"]["L"].get(i) or {}).get("x") for i in AD}
    sinir = {"enf": (3, 90), "faiz": (3, 90), "dolar": (x["dolar"] * .8, x["dolar"] * 2.2), "altin": (x["altin"] * .4, x["altin"] * 2.5), "bist": (x["bist"] * .4, x["bist"] * 3)}
    if set(Y.get("L", {})) != set(AD):
        return ["L içinde tam olarak şu listeler olmalı: " + ", ".join(AD)], U, G
    for i, L in Y["L"].items():
        gor, eski = set(), {(q["ad"], q["h"]): q for q in E["L"].get(i, [])}
        if not L:
            H.append(f"{i}: liste boş")
        for q in L:
            ad = f"{i} / {q.get('ad')}"
            if not (isinstance(q.get("ad"), str) and q["ad"].strip() and isinstance(q.get("v"), (int, float)) and not isinstance(q.get("v"), bool)):
                H.append(f"{ad}: ad ya da v eksik"); continue
            if not re.fullmatch(r"20\d\d-12", str(q.get("h"))) or q["h"] < onceki:
                H.append(f"{ad}: hedef yıl sonu olmalı (ör. 2027-12) ve geçmişte kalmamalı: {q.get('h')}")
            try:
                g = (bugun - date.fromisoformat(str(q.get("t")))).days
                if g < 0:
                    H.append(f"{ad}: tarih gelecekte: {q['t']}")
                elif g > TAZE:
                    U.append(f"{ad}: {g} günlük; ortalamaya girmez")
            except ValueError:
                H.append(f"{ad}: tarih (t) yanlış: {q.get('t')}")
            if not str(q.get("u", "")).startswith("https://"):
                H.append(f"{ad}: https kaynağı yok")
            a, u = sinir[i]
            if not a <= q["v"] <= u:
                H.append(f"{ad}: {q['v']} akla yatkın aralığın ({a:.0f}-{u:.0f}) dışında; birim yanlış olabilir (altın: ons başına dolar)")
            k = (q["ad"], q.get("h"))
            if k in gor:
                H.append(f"{ad}: aynı kurum ve hedef iki kez")
            gor.add(k); e = eski.get(k)
            if e is None:
                G.append(f"{ad}: yeni, {q['v']}")
            elif e["v"] != q["v"]:
                G.append(f"{ad}: {e['v']} → {q['v']}")
                if str(q.get("t")) < e["t"]:
                    H.append(f"{ad}: yeni değer eskisinden daha eski tarihli")
                if abs(q["v"] / e["v"] - 1) * 100 > SICRAMA:
                    U.append(f"{ad}: %{SICRAMA}'ten çok değişti ({e['v']} → {q['v']})")
        for k, e in eski.items():
            if k not in gor and k[1] >= f"{bugun:%Y-%m}" and (bugun - date.fromisoformat(e["t"])).days <= TAZE:
                H.append(f"{i} / {k[0]}: hâlâ taze olan tahmin silinmiş")
    for i, L in E["gec"].items():
        for q in L:
            if q not in Y.get("gec", {}).get(i, []):
                H.append(f"gec {i}: {q} değişmiş ya da silinmiş")
        for q in Y.get("gec", {}).get(i, []):
            if q not in L:
                G.append(f"gec {i}: yeni yıl {q}")
        if [q[0] for q in Y["gec"][i]] != sorted({q[0] for q in Y["gec"][i]}):
            H.append(f"gec {i}: yıllar sıralı değil ya da yineleniyor")
    for a, v in E["memur"].items():
        if Y.get("memur", {}).get(a) != v:
            H.append(f"memur {a}: eski oran değişmiş")
    G += [f"memur {a}: %{v}" for a, v in Y.get("memur", {}).items() if a not in E["memur"]]
    if any(not isinstance(v, (int, float)) or not 0 < v < 60 for v in Y.get("memur", {}).values()):
        H.append("memur: oran yanlış")
    q = Y.get("diger") or {}                                                  # başka enflasyon ölçüleri: [ad, yıllık %, tarih, kaynak]
    if q:
        if not re.fullmatch(r"20\d\d-(0[1-9]|1[0-2])", str(q.get("ay"))) or len(q.get("L") or []) < 2:
            H.append("diger: ay ya da liste eksik")
        for x_ in q.get("L") or []:
            if not (len(x_) == 4 and isinstance(x_[1], (int, float)) and 3 <= x_[1] <= 200 and str(x_[3]).startswith("https://")):
                H.append(f"diger: satır yanlış: {x_}")
        if q != (E.get("diger") or {}):
            G.append(f"diger {q.get('ay')}: " + ", ".join(f"{x_[0]} %{x_[1]}" for x_ in q.get("L") or []))
    elif E.get("diger"):
        H.append("diger: silinmiş")
    if G and Y.get("t") != bugun.isoformat():
        H.append(f"en üstteki t bugünün tarihi olmalı: {bugun.isoformat()}")
    return H, U, G


def olay_denetle(Y, E, bugun):
    """olaylar.json: eski kayıt silinmez ve değişmez, yenisi kurala uyar, konut kampanyası işareti tutarlıdır."""
    H, U, G, T = [], [], [], {"faiz", "kur", "siyaset", "dunya", "piyasa", "olay", "karar"}
    L, eski = Y.get("L") or [], E.get("L") or []
    H += [f"olay {e['t']} {e['ad']}: değişmiş ya da silinmiş" for e in eski if e not in L]
    if [e.get("t") for e in L] != sorted(str(e.get("t")) for e in L):
        H.append("olaylar tarih sırasında değil")
    for e in L:
        if e in eski:
            continue
        ad = f"olay {e.get('t')} {e.get('ad')}"; G.append(ad)
        try:
            g = (bugun - date.fromisoformat(str(e.get("t")))).days
            if not 0 <= g <= 60:
                H.append(f"{ad}: yeni olay gelecekte ya da 60 günden eski")
        except ValueError:
            H.append(f"{ad}: tarih yanlış")
        if e.get("k") not in T:
            H.append(f"{ad}: tür (k) şunlardan biri olmalı: {', '.join(sorted(T))}")
        if not e.get("y") or set(e["y"]) - set("bakd") or len(set(e["y"])) != len(e["y"]):
            H.append(f"{ad}: yer (y) b, a, k, d harflerinden oluşur")
        if not 3 <= len(str(e.get("ad") or "")) <= 60 or not 10 <= len(str(e.get("m") or "")) <= 200:
            H.append(f"{ad}: başlık en çok 60, metin en çok 200 karakter")
        if not str(e.get("u", "")).startswith("https://"):
            H.append(f"{ad}: https kaynağı yok")
        if set(e) - set("ty") - {"k", "ad", "m", "u", "g"}:
            H.append(f"{ad}: bilinmeyen alan")
        if any(e["t"] == q["t"] and e["k"] == q["k"] for q in L if q is not e):
            U.append(f"{ad}: aynı gün aynı türde başka olay var, iki kez yazılmış olmasın")
    k, o = Y.get("kampanya") or {}, E.get("kampanya") or {}
    if not k:
        H.append("kampanya: silinmiş")
    elif k != o:
        G.append(f"kampanya: {'VAR' if k.get('var') else 'yok'}, {k.get('t')}")
        if k.get("var") not in (0, 1) or not 10 <= len(str(k.get("m") or "")) <= 200 or not str(k.get("u", "")).startswith("https://"):
            H.append("kampanya: var 0 ya da 1, metin 10-200 karakter, kaynak https olmalı")
        if k.get("t") != bugun.isoformat():
            H.append(f"kampanya: t bugünün tarihi olmalı: {bugun.isoformat()}")
        if k.get("var") and not o.get("var"):
            U.append("kampanya: Bugün ekranında uyarı çıkacak; en az üç kamu bankasının resmî duyurusuyla doğrula")
    return H, U, G


KRIZ = {"savas": "savaş", "salgin": "salgın", "fon": "banka, fon krizi", "siyasi": "siyasi şok", "deprem": "deprem"}


def kriz_denetle(Y, E, bugun):
    """kriz_haber.json: haberden izlenen krizler. Süren kriz sessizce silinemez; önce «bit» yazılır, 40 gün sonra satır kalkar."""
    H, U, G = [], [], []
    gun = lambda x: (bugun - date.fromisoformat(str(x))).days
    try:
        if gun(Y.get("t")) != 0 and Y != E:
            H.append(f"kriz: en üstteki t bugünün tarihi olmalı: {bugun.isoformat()}")
    except ValueError:
        H.append("kriz: t yanlış")
    L, eski = Y.get("L") or [], {(q["id"], q["bas"]): q for q in E.get("L") or []}
    acik = [q.get("id") for q in L if not q.get("bit")]
    H += [f"kriz {i}: aynı türde iki açık satır var" for i in sorted({i for i in acik if acik.count(i) > 1}, key=str)]
    for q in L:
        ad = f"kriz {KRIZ.get(q.get('id'), q.get('id'))}"
        if q.get("id") not in KRIZ or q.get("sev") not in (1, 2, 3):
            H.append(f"{ad}: id {', '.join(KRIZ)} olabilir; sev 1 izle, 2 dikkat, 3 kriz"); continue
        try:
            b = gun(q["bas"])
            if b < 0 or (q.get("bit") and not 0 <= gun(q["bit"]) <= b) or (q.get("b") and not 0 <= gun(q["b"]) <= b):
                H.append(f"{ad}: tarih gelecekte ya da başlangıçtan önce")
            if q.get("bit") and gun(q["bit"]) > 40:
                U.append(f"{ad}: {gun(q['bit'])} gün önce bitti, satır artık silinebilir")
        except (KeyError, ValueError, TypeError):
            H.append(f"{ad}: bas, b ya da bit tarihi yanlış"); continue
        if not 5 <= len(str(q.get("k") or "")) <= 48 or not 20 <= len(str(q.get("m") or "")) <= 260 or not 10 <= len(str(q.get("e") or "")) <= 140:
            H.append(f"{ad}: k en çok 48, m 20-260, e 10-140 karakter")
        if not str(q.get("u", "")).startswith("https://"):
            H.append(f"{ad}: https kaynağı yok")
        if set(q) - {"id", "k", "sev", "bas", "b", "bit", "m", "e", "u"}:
            H.append(f"{ad}: bilinmeyen alan")
        o = eski.get((q["id"], q["bas"]))
        if o is None:
            G.append(f"{ad}: yeni, seviye {q['sev']}, {q['bas']}")
            if q["sev"] == 3:
                U.append(f"{ad}: Bugün ekranında kırmızı kart ve telefona bildirim çıkar; en az iki güvenilir kaynakla doğrula")
        elif o != q:
            G.append(f"{ad}: güncellendi" + (f", BİTTİ {q['bit']}" if q.get("bit") and not o.get("bit") else f", seviye {o['sev']} → {q['sev']}" if o["sev"] != q["sev"] else ""))
            if q.get("b") and q.get("b") != o.get("b"):
                U.append(f"{ad}: b yazıldı, kırmızı kart yeniden büyür; yalnız belirgin kötüleşmede kullan")
    for (i, b), o in eski.items():
        if not any(q.get("id") == i and q.get("bas") == b for q in L) and not (o.get("bit") and gun(o["bit"]) > 40):
            H.append(f"kriz {KRIZ[i]}: {b} satırı silinmiş; bittiyse önce bit yaz, 40 gün sonra sil")
    S, o = Y.get("sinir") or {}, E.get("sinir") or {}
    T = S.get("tmsf") or {}
    if str(bugun.year) not in T or any(not isinstance(v, int) or not 1_000_000 <= v <= 50_000_000 for v in T.values()) or not isinstance(S.get("dask"), int) or not 2_000_000 <= S["dask"] <= 50_000_000:
        H.append(f"kriz sinir: tmsf içinde {bugun.year} olmalı, tutarlar TL ve tam sayı")
    if S != o:
        G.append(f"kriz sınırları: {S}")
    return H, U, G


RISK = {"id", "ad", "kisa", "p", "ilk", "son", "ol", "b2", "bit", "k", "m", "kr", "e", "et", "g", "b", "x", "u"}
UZUN = {"ad": (5, 34), "kisa": (3, 12), "k": (10, 60), "m": (40, 400), "kr": (20, 140), "e": (10, 140), "et": (20, 300)}


def risk_denetle(Y, E, bugun):
    """kriz_haber.json → Y: taramanın kendi bulduğu riskler. Puan ve seviye kriz.py'de hesaplanır; burada yalnız kaydın doğruluğuna bakılır."""
    import kriz
    H, U, G = [], [], []
    L, eski = Y.get("Y") or [], {q["id"]: q for q in E.get("Y") or []}
    gun = lambda x: (bugun - date.fromisoformat(str(x))).days
    idler = [q.get("id") for q in L]
    if len(set(map(str, idler))) != len(L) or len(L) > 8:
        H.append("risk: aynı id iki kez yazılmış ya da 8'den çok risk var")
    for q in L:
        ad = f"risk {q.get('ad') or q.get('id')}"
        if not re.fullmatch("[a-z]{3,12}", str(q.get("id"))) or q["id"] in kriz.TURLER:
            H.append(f"{ad}: id 3-12 küçük harf olmalı, on iki türden biri olamaz ({', '.join(kriz.TURLER)})"); continue
        if set(q) - RISK or RISK - {"b2"} - set(q):
            H.append(f"{ad}: fazla ya da eksik alan {sorted(set(q) ^ (RISK - {'b2'}))}"); continue
        p = q["p"]
        if not (isinstance(p, list) and len(p) == 3 and all(x in (1, 2, 3) for x in p)):
            H.append(f"{ad}: p üç not olmalı [etki, yakınlık, kanıt], her biri 1-3"); continue
        try:
            if any(q.get(a) and gun(q[a]) < 0 for a in ("ilk", "son", "ol", "b2", "bit")) or gun(q["ilk"]) < gun(q["son"]) or (q.get("bit") and q.get("ol") and q["bit"] < q["ol"]):
                H.append(f"{ad}: tarih gelecekte ya da sırası yanlış")
        except (ValueError, TypeError):
            H.append(f"{ad}: ilk, son, ol ya da bit tarihi yanlış"); continue
        H += [f"{ad}: {a} {x}-{y} karakter olmalı, şimdi {len(str(q[a]))}" for a, (x, y) in UZUN.items() if not x <= len(str(q[a])) <= y]
        for a, x, y in (("g", 2, 4), ("b", 1, 3), ("x", 1, 3)):
            if not isinstance(q[a], list) or not x <= len(q[a]) <= y or any(not 8 <= len(str(z)) <= 90 for z in q[a]):
                H.append(f"{ad}: {a} listesi {x}-{y} madde, her madde 8-90 karakter")
        if not isinstance(q["u"], list) or len({str(u).split("/")[2] for u in q["u"] if str(u).startswith("https://") and str(u).count("/") > 2}) < 2 or not all(str(u).startswith("https://") for u in q["u"]):
            H.append(f"{ad}: en az iki ayrı siteden https kaynak gerekir")
        n, o = kriz.onem(p), eski.get(q["id"])
        if n < kriz.EN_AZ and not q.get("ol") and not q.get("bit"):
            H.append(f"{ad}: önemi {n}/10, listeye girmek için en az {kriz.EN_AZ} gerekir; satırı kaldır, el listesine yaz")
        if o and q["g"][:len(o["g"])] != o["g"]:
            H.append(f"{ad}: hazırlık maddelerinin sırası ya da yazısı değişmiş; kullanıcının işaretleri kayar. Yeni maddeyi yalnız sona ekle")
        if o and q["ilk"] != o["ilk"]:
            H.append(f"{ad}: ilk değişmez, {o['ilk']} kalmalı")
        if q.get("ol") and not (o and o.get("ol") == q["ol"]):
            U.append(f"{ad}: ALARM. Bugün ekranında kırmızı kart ve telefona bildirim çıkar; Türkiye'de gerçekleştiğini en az iki güvenilir kaynakla doğrula")
        if o is None:
            G.append(f"{ad}: listeye girdi, önem {n}/10")
        elif o != q:
            m = kriz.onem(o["p"])
            G.append(f"{ad}: " + (f"önem {m} → {n}" if m != n else "güncellendi") + (f", BİTTİ {q['bit']}" if q.get("bit") and not o.get("bit") else ""))
    for i, o in eski.items():
        if i not in idler:
            if o.get("ol") and not (o.get("bit") and gun(o["bit"]) > 40):
                H.append(f"risk {o['ad']}: süren kriz silinmiş; önce bit yaz, 40 gün sonra sil")
            else:
                G.append(f"risk {o['ad']}: listeden çıktı")
    el = Y.get("el") or []
    if len(el) > 6 or any(not (isinstance(x, list) and len(x) == 3 and 3 <= len(str(x[0])) <= 34 and isinstance(x[1], int) and 0 <= x[1] <= 10 and 10 <= len(str(x[2])) <= 110) for x in el):
        H.append("risk el: en çok 6 satır, her biri [ad (3-34), önem 0-10, neden (10-110 karakter)]")
    return H, U, G


def uygula(K, D, bugun, haber=None):
    """Yeni tahminlerle data.json'daki «tahmin» bölümünü yeniden hesaplar (fiyat ve anket aynı kalır), böylece ekran motorun akşamını beklemez.
    Taramada bulunan riskler de aynı nedenle hemen yazılır (kriz.risk_yaz); on iki türün seviyesini akşam motor hesaplar."""
    import tahmin
    if haber and (D.get("kriz") or {}).get("T"):
        import kriz, pandas as pd
        kriz.risk_yaz(D["kriz"], haber, pd.Timestamp(bugun))
    t, o = D["gold"]["today"]["gram"], D["nabiz"]["on"]["dolar"]["p"]
    simdi = {"ons": t * tahmin.GRAM / o, "usd": float(o), "bist": float(D["market"]["xu100"])}
    S = json.load(open("tahmin_seri.json", encoding="utf8"))["S"]
    C = tahmin.hesapla(S, K, bugun, simdi, (D["bek"]["tlref"], D["config"]["stopajPct"]))
    if D["tahmin"].get("canli"):
        C["canli"] = D["tahmin"]["canli"]
    D["tahmin"] = C
    return D


if __name__ == "__main__":
    yeni, data = json.load(open("kurum_tahmin.json", encoding="utf8")), json.load(open("data.json", encoding="utf8"))
    eski = json.loads(subprocess.run(["git", "show", "HEAD:kurum_tahmin.json"], capture_output=True, text=True, check=True).stdout)
    H, U, G = denetle(yeni, eski, data, date.today())
    o_eski = json.loads(subprocess.run(["git", "show", "HEAD:olaylar.json"], capture_output=True, text=True, check=True).stdout)
    H, U, G = [a + b for a, b in zip((H, U, G), olay_denetle(json.load(open("olaylar.json", encoding="utf8")), o_eski, date.today()))]
    k_eski = subprocess.run(["git", "show", "HEAD:kriz_haber.json"], capture_output=True, text=True)
    k_yeni = json.load(open("kriz_haber.json", encoding="utf8"))
    H, U, G = [a + b for a, b in zip((H, U, G), kriz_denetle(k_yeni, json.loads(k_eski.stdout) if k_eski.returncode == 0 else {}, date.today()))]
    H, U, G = [a + b for a, b in zip((H, U, G), risk_denetle(k_yeni, json.loads(k_eski.stdout) if k_eski.returncode == 0 else {}, date.today()))]
    print("\n".join(["Değişen: " + (str(len(G)) if G else "yok")] + ["  " + q for q in G] + ["DİKKAT " + q for q in U] + ["HATA " + q for q in H]))
    for i, L in yeni["L"].items():
        h = max((q["h"] for q in L), key=lambda a: sum(q["h"] == a for q in L), default=None)
        v = [q["v"] for q in L if q["h"] == h]
        print(f"{AD[i]} {h}: {len(v)} kurum, ortalama {sum(v) / max(1, len(v)):.1f}")
    if not H and "--uygula" in sys.argv:
        with open("data.json", "w", encoding="utf8") as f:
            json.dump(uygula(yeni, data, date.today(), k_yeni), f, ensure_ascii=False, separators=(",", ":"))
        print("data.json yenilendi:", {k: [(h["h"], h["o"], h["g"]["p"]) for h in v["H"]] for k, v in data["tahmin"]["L"].items()})
    print("HATALI, yayımlama" if H else "TAMAM"); sys.exit(1 if H else 0)
