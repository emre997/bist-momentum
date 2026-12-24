"""kurum_tahmin.json yayımlanmadan önce denetlenir: python3 kurum_denetle.py [--uygula]
--uygula: denetim temizse data.json'daki «tahmin» bölümünü de yeniler (başka hiçbir alana dokunmaz).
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
    if G and Y.get("t") != bugun.isoformat():
        H.append(f"en üstteki t bugünün tarihi olmalı: {bugun.isoformat()}")
    return H, U, G


def uygula(K, D, bugun):
    """Yeni tahminlerle data.json'daki «tahmin» bölümünü yeniden hesaplar (fiyat ve anket aynı kalır), böylece ekran motorun akşamını beklemez."""
    import tahmin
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
    print("\n".join(["Değişen: " + (str(len(G)) if G else "yok")] + ["  " + q for q in G] + ["DİKKAT " + q for q in U] + ["HATA " + q for q in H]))
    for i, L in yeni["L"].items():
        h = max((q["h"] for q in L), key=lambda a: sum(q["h"] == a for q in L), default=None)
        v = [q["v"] for q in L if q["h"] == h]
        print(f"{AD[i]} {h}: {len(v)} kurum, ortalama {sum(v) / max(1, len(v)):.1f}")
    if not H and "--uygula" in sys.argv:
        with open("data.json", "w", encoding="utf8") as f:
            json.dump(uygula(yeni, data, date.today()), f, ensure_ascii=False, separators=(",", ":"))
        print("data.json yenilendi:", {k: [(h["h"], h["o"], h["g"]["p"]) for h in v["H"]] for k, v in data["tahmin"]["L"].items()})
    print("HATALI, yayımlama" if H else "TAMAM"); sys.exit(1 if H else 0)
