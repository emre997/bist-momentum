"""Kural sınavı: bekleyen fikirleri mevcut kuralla yan yana, ölçütü baştan yazılı olarak sınar. Canlı kuralı değiştirmez.

  python3 sinav/sinav.py                  bekleyen bütün fikirler, yalnız ekrana
  python3 sinav/sinav.py kimlik …         yalnız bunlar
  python3 sinav/sinav.py --yaz            sonucu fikir.json'a yazar (tanımlar GitHub'a gönderilmiş olmalı)
  --ham dosya                             indirilen fiyatları bu dosyada saklar, varsa oradan okur

ÖLÇÜTLER (24 Aralık 2026'da, ilk sınavın sonuçları görülmeden yazıldı; değiştirilmez)
Δg: yıllık reel getiri farkı. Δd: en derin düşüş farkı, artısı daha az düşüş. İkisi de 22 ayrı karar gününün ortalaması, 2010'dan bugüne,
işlem başına %0,2 masraf, gerçekçi emir. «Yarım ölçüt»: Δg ≥ +0,5 ya da (Δg ≥ −0,5 ve Δd ≥ +1,5).
K1 büyüklük     Δg ≥ +1,0 (getiri yolu) ya da Δg ≥ −0,3 ve Δd ≥ +3,0 (koruma yolu)
K2 tutarlılık   22 karar gününün en az 16'sında: getiri yolunda Δg > 0; koruma yolunda Δd > 0 ve Δg > −0,5
K3 iki dönem    2010–2017 ve 2018–bugün, ikisinde de Δg ≥ −0,5; getiri yolunda birinde ≥ +0,5
K4 komşu ayar   bir tık aşağı ve yukarı ayarların hepsi yarım ölçütü sağlar
K5 zor koşul    masraf %0,4 iken ve bütün emirler bir gün geç uygulanınca yarım ölçüt sağlanır
K6 şans         getiri yolunda: aylık farkın bootstrap olasılığı, o güne kadar sınanan fikir sayısıyla düzeltilince ≤ 0,05;
                koruma yolunda: mevcut kuralın en derin 5 düşüşünün en az 3'ünde daha az düşer ve en derin düşüşün
                yaşandığı yıl hiç yaşanmamış sayılınca da Δd ≥ +1,0 (tek bir olay kanıt sayılmaz)
K7 en kötü yıl  en kötü reel yıl en çok 1,5 puan kötüleşir
K8 tek yıl      fikrin en çok kazandırdığı yıl çıkarılınca Δg ≥ 0 (getiri) ya da ≥ −0,5 (koruma)
GEÇTİ: hepsi var. UMUT VAR: K1, K2, K5, K8 var ve öbürlerinden en çok biri yok. Gerisi KALDI.
Geçen ya da umut veren fikir yalnız parasız denemeye önerilir (en az 12 ay). Canlı kural yalnız kullanıcının onayıyla değişir."""
import json
import os
import pickle
import subprocess
import sys
import time
import warnings
from datetime import date

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fikirler  # noqa: E402
import motor_sinav as M  # noqa: E402

warnings.filterwarnings("ignore")
KG, MASRAF, ZOR = 22, 0.002, 0.004
ONCEKI = 40                                                       # bu programdan önce sınanan fikir ailesi (K6 düzeltmesi buradan başlar)
DEFTER = os.path.join(M.DEPO, "fikir.json")
REF = {"gun": "2026-12-24", "yil": 52.51, "dusus": -34.38, "kat3": [0.78, 11.48],         # bu güne kadarki bilinen sonuç (kâr şartından önceki kural); program ya da veri bozulursa buradan anlaşılır
       "yeni": [60.43, -21.45]}                                                          # kâr şartıyla, 26 Aralık 2026'dan beri geçerli kural


# ---------------------------------------------------------------- ölçüm
def kos(V, K, masraf=MASRAF):
    """22 karar günü: günlük getiriler [22, gün], yıllar [22, yıl], düşüşler [22]."""
    b, tek = {}, {}
    for k in range(KG):
        tek[k] = M.benzet(V, K, k, masraf, b)[0]
    G = np.stack([np.mean([tek[(k + d) % KG] for d in K.DILIM], axis=0) for k in range(KG)])
    o = [M.olc(V, g) for g in G]
    return {"G": G, "yil": np.stack([x["yil"] for x in o]), "dusus": np.array([x["dusus"] for x in o])}


def fark(V, a, b):
    orta = V.yillar.index(2018)
    g = lambda q, *z: M.yillik(V, q["yil"], *z)
    dg, dd = g(a) - g(b), a["dusus"] - b["dusus"]
    ya, yb = np.log(a["yil"]).mean(0), np.log(b["yil"]).mean(0)
    en = int(np.argmax(ya - yb))                                   # fikrin en çok kazandırdığı yıl
    kalan = [i for i in range(len(ya)) if i != en]
    sure = len(kalan) - (1 - V.pay_yil if en != len(ya) - 1 else 0)
    e = lambda y: (np.exp(y[kalan].sum() / sure) - 1) * 100
    return {"g": float(dg.mean()), "d": float(dd.mean()), "ng": int((dg > 0).sum()), "nd": int((dd > 0).sum()), "n05": int((dg > -0.5).sum()),
            "g1": float((g(a, 0, orta) - g(b, 0, orta)).mean()), "g2": float((g(a, orta) - g(b, orta)).mean()),
            "kotu": float((a["yil"].min(1) - b["yil"].min(1)).mean() * 100), "enyil": int(V.yillar[en]), "eny": float(e(ya) - e(yb)),
            "reel": float(g(a).mean()), "dus": float(a["dusus"].mean()), "lo": float(g(a).min()), "hi": float(g(a).max())}


yarim = lambda f: f["g"] >= 0.5 or (f["g"] >= -0.5 and f["d"] >= 1.5)


def sans(V, a, b, sayi, tekrar=5000, blok=6, tohum=55):
    """Aylık farkın (22 karar gününün ortalaması) durağan bootstrap olasılığı; sınanan fikir sayısıyla düzeltilir."""
    ay = V.cal.to_period("M")
    f = (np.log1p(a["G"]) - np.log1p(b["G"])).mean(0)
    d = np.array([f[(ay == p)].sum() for p in sorted(set(ay[V.s0:]))])
    r, n = np.random.default_rng(tohum), len(d)
    if not np.any(np.abs(d) > 1e-9):
        return 1.0, 1.0
    say = 0
    for _ in range(tekrar):
        yeni = r.random(n) < 1 / blok
        yeni[0] = True
        bas = r.integers(0, n, n)
        grup = np.cumsum(yeni) - 1
        ilk = np.flatnonzero(yeni)
        i = (bas[grup] + np.arange(n) - ilk[grup]) % n
        say += (d - d.mean())[i].mean() >= d.mean()
    p = (say + 1) / (tekrar + 1)
    return p, 1 - (1 - p) ** sayi


def bolumler(V, b, kac=5):
    """Mevcut kuralın (22 karar gününün ortalaması) en derin düşüş bölümleri: (zirve, dip) gün sıraları."""
    e = np.cumprod(1 + b["G"].mean(0)[V.s0:])
    L, i = [], 0
    tepe = np.maximum.accumulate(e)
    alt = e < tepe * (1 - 1e-12)
    while i < len(e):
        if alt[i]:
            j = i
            while j < len(e) and alt[j]:
                j += 1
            dip = i + int(np.argmin(e[i:j]))
            L.append((float(e[dip] / tepe[dip] - 1), i - 1, dip))
            i = j
        i += 1
    return sorted(L)[:kac]


def koruma_say(V, a, b):
    """(en derin 5 düşüşün kaçında daha az düşer, en derin düşüşün yılı çıkınca Δd)"""
    e, B = np.cumprod(1 + a["G"].mean(0)[V.s0:]), bolumler(V, b)
    y = V.yil[V.s0 + B[0][2]]
    sil = lambda q: np.array([M.olc(V, np.where(V.yil == y, 0.0, g))["dusus"] for g in q["G"]])
    return sum((e[t:u + 1].min() / e[t] - 1) > d for d, t, u in B), float((sil(a) - sil(b)).mean())


def bilinen(V, a, b):
    """REF gününe kadar yıllık TL getiri (%) ve en derin düşüş, a'nın b'ye farkıyla. Sonraki veriden etkilenmez."""
    z = int(V.cal.searchsorted(np.datetime64(REF["gun"]), side="right"))
    sure = (V.cal[z - 1] - V.cal[V.s0]).days / 365.25

    def o(q):
        e = np.cumprod(1 + q["G"][:, V.s0:z], axis=1)
        return ((e[:, -1] ** (1 / sure) - 1).mean() * 100, (e / np.maximum.accumulate(e, axis=1) - 1).min(1).mean() * 100)
    (ga, da), (gb, db) = o(a), o(b)
    return ga, da, ga - gb, da - db


def sina(V, kimlik, taban, sayi):
    f, ana, komsu = fikirler.FIKIR[kimlik]
    A = kos(V, f(V, ana))
    F = fark(V, A, taban[MASRAF])
    yol = "getiri" if F["g"] >= 1.0 else "koruma" if F["g"] >= -0.3 and F["d"] >= 3.0 else None
    kom = [(a, fark(V, kos(V, f(V, a)), taban[MASRAF])) for a in komsu]
    zor = fark(V, kos(V, f(V, ana), ZOR), taban[ZOR])
    gec = fark(V, kos(V, f(V, ana).geciktir()), taban["gec"])
    p, pd = sans(V, A, taban[MASRAF], sayi)
    kor = koruma_say(V, A, taban[MASRAF])
    K = {"K1": yol is not None,
         "K2": (F["ng"] >= 16) if yol != "koruma" else (F["nd"] >= 16 and F["n05"] >= 16),
         "K3": min(F["g1"], F["g2"]) >= -0.5 and (yol == "koruma" or max(F["g1"], F["g2"]) >= 0.5),
         "K4": all(yarim(x) for _, x in kom),
         "K5": yarim(zor) and yarim(gec),
         "K6": (kor[0] >= 3 and kor[1] >= 1.0) if yol == "koruma" else pd <= 0.05,
         "K7": F["kotu"] >= -1.5,
         "K8": F["eny"] >= (-0.5 if yol == "koruma" else 0)}
    yok = [k for k, v in K.items() if not v]
    karar = "gecti" if not yok else "umut" if len(yok) == 1 and yok[0] in ("K3", "K4", "K6", "K7") else "kaldi"
    return {"karar": karar, "yol": yol, "F": F, "kom": kom, "zor": zor, "gec": gec, "p": p, "pd": pd, "kor": kor, "yok": yok}


# ---------------------------------------------------------------- defter
def tanim_gonderildi():
    """Tanım ve ölçüt dosyaları GitHub'daki sürümle aynı mı? Değilse sonuç yazılmaz: önce tanım gönderilir, sonra sınanır."""
    g = lambda *a: subprocess.run(["git", "-C", M.DEPO, *a], capture_output=True, text=True).stdout.strip()
    dosya = ["sinav/fikirler.py", "sinav/sinav.py", "sinav/motor_sinav.py"]
    if g("status", "--porcelain", "--", *dosya):
        return None
    g("fetch", "-q", "origin")
    if g("diff", "--name-only", "origin/main", "--", *dosya):
        return None
    return g("log", "-1", "--format=%h", "--", *dosya)


def sonuc_yaz(S, V, taban, imza):
    with open(DEFTER, encoding="utf-8") as f:
        D = json.load(f)
    bugun, y1 = date.today().isoformat(), lambda x: round(x, 1) + 0.0
    for r in D["L"]:
        if r["id"] in S:
            s = S[r["id"]]
            r["d"] = s["karar"]
            r["s"] = {"t": bugun, "g": y1(s["F"]["g"]), "d": y1(s["F"]["d"]), "g1": y1(s["F"]["g1"]), "g2": y1(s["F"]["g2"]), "n": s["F"]["ng"], "nd": s["F"]["nd"],
                      "kotu": y1(s["F"]["kotu"]), "zor": y1(s["zor"]["g"]), "gec": y1(s["gec"]["g"]), "kom": [[a, y1(x["g"]), y1(x["d"])] for a, x in s["kom"]],
                      "p": round(s["pd"], 2), "kor": [int(s["kor"][0]), y1(s["kor"][1])], "enyil": s["F"]["enyil"], "eny": y1(s["F"]["eny"]), "a": [y1(s["F"]["lo"]), y1(s["F"]["hi"])], "yok": s["yok"], "tanim": imza}
    b = fark(V, taban[MASRAF], taban[MASRAF])
    D["sinav"] = {"t": bugun, "son": V.cal[-1].date().isoformat(), "n": len(S), "gecti": sum(s["karar"] == "gecti" for s in S.values()),
                  "umut": sum(s["karar"] == "umut" for s in S.values()), "g": y1(b["reel"]), "d": y1(b["dus"]), "a": [y1(b["lo"]), y1(b["hi"])], "tanim": imza}
    D["sinavGec"] = [x for x in D.get("sinavGec", []) if x["t"] != bugun] + [D["sinav"]]
    D["t"] = bugun
    with open(DEFTER, "w", encoding="utf-8") as f:
        json.dump(D, f, ensure_ascii=False, indent=1)
        f.write("\n")


def main():
    arg = [a for a in sys.argv[1:] if not a.startswith("--")]
    yaz = "--yaz" in sys.argv
    ham = sys.argv[sys.argv.index("--ham") + 1] if "--ham" in sys.argv else None
    arg = [a for a in arg if a != ham]
    with open(DEFTER, encoding="utf-8") as f:
        D = json.load(f)
    bekleyen = [r["id"] for r in D["L"] if r["d"] == "bekliyor" and r["id"] in fikirler.FIKIR]
    L = arg or bekleyen
    tanimsiz = [r["id"] for r in D["L"] if r["d"] == "bekliyor" and r["id"] not in fikirler.FIKIR]
    if tanimsiz:
        print("Tanımı yazılmamış bekleyen fikir:", ", ".join(tanimsiz))
    imza = tanim_gonderildi() if yaz else None
    if yaz and not imza:
        sys.exit("DUR: tanım dosyaları GitHub'daki sürümle aynı değil. Önce fikirler.py'yi gönder, sonra sına.")
    t0 = time.time()
    if ham and os.path.exists(ham):
        with open(ham, "rb") as f:
            H = pickle.load(f)
    else:
        H = M.ham_indir()
        if ham:
            with open(ham, "wb") as f:
                pickle.dump(H, f)
    V = M.kur(H)
    print(f"Veri: {V.m} hisse, {V.cal[0].date()} – {V.cal[-1].date()} ({time.time() - t0:.0f} sn)")
    taban = {MASRAF: kos(V, M.Kural(V)), ZOR: kos(V, M.Kural(V), ZOR), "gec": kos(V, M.Kural(V).geciktir())}
    b = fark(V, taban[MASRAF], taban[MASRAF])
    k3, eski = kos(V, fikirler.kat3(V)), kos(V, M.eski_kural(V))
    g, d, _, _ = bilinen(V, eski, eski)
    yg, yd, _, _ = bilinen(V, taban[MASRAF], taban[MASRAF])
    _, _, kg, kd = bilinen(V, k3, eski)
    print(f"Mevcut kural: yılda reel %{b['reel']:.1f}, en derin düşüş %{b['dus']:.1f}")
    print(f"Denetim, {REF['gun']} gününe kadar: yılda TL %{yg:.2f} / {yd:.2f}; kâr şartı olmadan %{g:.2f} / {d:.2f}, 3 kat önlemi {kg:+.2f} / {kd:+.2f}")
    if max(abs(g - REF["yil"]) - 2.0, abs(d - REF["dusus"]) - 3.0, abs(kg - REF["kat3"][0]) - 1.0, abs(kd - REF["kat3"][1]) - 3.0, abs(yg - REF["yeni"][0]) - 2.0, abs(yd - REF["yeni"][1]) - 3.0) > 0:
        sys.exit("DUR: bilinen sonuçlar tutmuyor; veri ya da program bozulmuş olabilir. Ölçütü değil, nedeni ara.")
    onceki = ONCEKI + sum(1 for r in D["L"] if r.get("s"))
    S = {}
    for q, kim in enumerate(L):
        S[kim] = s = sina(V, kim, taban, onceki + len(L))
        F = s["F"]
        print(f"{kim:16s} {s['karar'].upper():6s} Δg {F['g']:+5.2f}  Δd {F['d']:+5.2f}  | 10-17 {F['g1']:+5.2f}  18- {F['g2']:+5.2f} | {F['ng']:2d}/22 {F['nd']:2d}/22 | kötü yıl {F['kotu']:+5.2f} | en iyi yıl ({F['enyil']}) çıkınca {F['eny']:+5.2f}"
              f" | komşu {', '.join(f'{a}: {x['g']:+.2f}/{x['d']:+.2f}' for a, x in s['kom'])} | zor {s['zor']['g']:+.2f}/{s['zor']['d']:+.2f}, geç {s['gec']['g']:+.2f}/{s['gec']['d']:+.2f}"
              f" | p {s['p']:.3f} → {s['pd']:.2f} | koruma {s['kor'][0]}/5, o yıl çıkınca {s['kor'][1]:+.1f} | yok: {','.join(s['yok']) or '-'}", flush=True)
    if yaz:
        sonuc_yaz(S, V, taban, imza)
        print("Yazıldı:", DEFTER)
    print(f"Bitti, {time.time() - t0:.0f} sn")


if __name__ == "__main__":
    main()
