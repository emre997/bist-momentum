"""Türkiye'nin bugünkü düzeni (data.json → duzen, rezerv.json): Merkez Bankası rezervi eriyor mu, buna karşılık verdi mi,
kur sakin tutuluyor mu, TL geçmişe göre pahalı mı?

Yalnız bilgi verir; listeyi, alım satım kararını ve boştaki para kuralını etkilemez. Tanımlar araştırma notu EK 45-47'de:
- Rezerv: Merkez Bankası'nın net uluslararası rezervinden ödünç (swap) dövizler düşülür. Haftalık: TP.AB.N06 ÷ dolar kuru
  − bankalardan alınan swap stoku + satılan altın/döviz swapı − yabancı merkez bankası swapları (aylık tablodan, K15).
  Aynı hesap 2026'da basının yazdığı 12 haftalık «swap hariç net rezerv» rakamını 0,3 milyar dolar içinde tutturdu.
- Eriyor: 13 haftadaki azalış, 13 hafta önceki toplam rezervin en az %10'u; ya da döviz varlığı 13 haftada %10, 26 haftada %20 azaldı.
- Karşılık: Merkez Bankası'nın bankalara verdiği paranın ortalama maliyeti son 13 haftanın en düşüğünden en az 1 puan yüksek.
- Gevşeme: aynı maliyet son 4 haftanın en yükseğinden en az 1 puan düşük.
- Kur sakin: dolar/TL son 26 haftanın en az %80'inde yükseldi ve haftalık oynaklığı %1'in altında (kur bırakılmıyor, yavaş yavaş artıyor).
Seri kodları gizli değildir; anahtar yalnız GitHub'ın gizli değişkeninde durur.
"""
import json

import numpy as np
import pandas as pd

SURUM = 1
NUR, DOV, TOP = "TP.AB.N06", "TP.AB.C2", "TP.AB.TOPLAM"                      # haftalık: net rezerv (bin TL), döviz (SDR dahil) ve toplam (mn $)
ALIM, SATIM, KUR = "TP.SWAPTEKTAR.TOTALSTOKALIMYONLU", "TP.SWAPTEKTAR.TOTALSTOKSATIMYONLU", "TP.DK.USD.A.YTL"     # günlük
SWAP, DIGER, BRUT_A, DOV_A, IMF_A, SDR_A = "TP.DOVVARNC.K15", "TP.DOVVARNC.K23", "TP.REZVARPD.K1", "TP.REZVARPD.K2", "TP.REZVARPD.K8", "TP.REZVARPD.K9"   # aylık, mn $
FON, REK = "TP.APIFON4", "TP.RK.T1.Y"                                          # günlük fonlama maliyeti (%), aylık reel kur endeksi
HAFTA = 110                                                                    # rezerv.json'da tutulan hafta sayısı
# Faiz (Merkez Bankası'nın fonlama maliyeti) eksi bilinen enflasyon, 2002-02'den beri ayların %0, 5, 10 ... 100'lük dilimleri (EK 47)
FAIZ_DILIM = [-76.2, -34.6, -16.9, -3.5, -2.0, -1.2, -0.7, -0.0, 0.5, 1.1, 1.7, 2.4, 3.1, 4.6, 5.5, 6.1, 6.9, 7.6, 9.3, 12.0, 17.9]


def _r(x, n=1):
    return None if x is None or pd.isna(x) else round(float(x), n)


def ek(ay, n):
    t = int(ay[:4]) * 12 + int(ay[5:7]) - 1 + n
    return f"{t // 12}-{t % 12 + 1:02d}"


def haftalik(h, g, a):
    """Haftalık tablo: net (ödünç dövizler hariç), nur (net rezerv), dov, brut; hepsi milyar dolar."""
    if h[NUR].dropna().empty:
        raise ValueError("haftalık rezerv boş")
    ix = h[NUR].dropna().index
    al = lambda s: s.dropna().reindex(s.dropna().index.union(ix)).ffill().reindex(ix)
    kur, alim, satim = al(g[KUR]), al(g[ALIM]) / 1e3, al(g[SATIM]) / 1e3
    ay = [f"{t:%Y-%m}" for t in ix]
    kap = lambda s: pd.Series({f"{t:%Y-%m}": v for t, v in s.dropna().items()})
    k15, sdr = kap(a[SWAP]) / 1e3, (kap(a[IMF_A]) + kap(a[SDR_A])) / 1e3
    son_alim = {}                                                               # ay sonundaki bankalar swapı: yabancı merkez bankası payını ayırmak için
    for t, v in (g[ALIM].dropna() / 1e3).items():
        son_alim[f"{t:%Y-%m}"] = v
    ymb = pd.Series({m: max(0.0, -k15[m] - son_alim[m]) for m in k15.index if m in son_alim})
    if ymb.empty or sdr.empty:
        raise ValueError("aylık rezerv tablosu boş")
    gec = lambda s, m: s[s.index <= m].iloc[-1] if (s.index <= m).any() else s.iloc[0]
    nur = h[NUR].dropna() / kur / 1e6
    out = pd.DataFrame({"nur": nur, "net": nur - alim + satim - [gec(ymb, m) for m in ay]}, index=ix)
    out["dov"] = al(h[DOV]) / 1e3 - [gec(sdr, m) for m in ay]
    out["brut"] = al(h[TOP]) / 1e3
    return out.dropna()


def aylik_ekle(A, a, hf, fon):
    """Aylık geçmişe, tablosu yayımlanmış yeni ayları ekler. A: {"bas": "2002-01", "net": [...], ...}"""
    kap = lambda s: {f"{t:%Y-%m}": v for t, v in s.dropna().items()}
    k = {n: kap(a[n]) for n in (SWAP, DIGER, BRUT_A, DOV_A)}
    nur = {f"{t:%Y-%m}": v for t, v in hf["nur"].items()}
    fa = {f"{t:%Y-%m}": v for t, v in fon.dropna().items()}
    while True:
        m = ek(A["bas"], len(A["net"]))
        if m not in nur or any(m not in k[n] for n in k):
            return A
        A["net"].append(_r(nur[m] + (k[SWAP][m] + k[DIGER][m]) / 1e3)); A["dov"].append(_r(k[DOV_A][m] / 1e3)); A["brut"].append(_r(k[BRUT_A][m] / 1e3))
        A["fon"].append(_r(fa.get(m), 2))


def dilim(x, tablo):
    """x, geçmişteki ayların yüzde kaçından yüksek (0-100)."""
    return int(round(float(np.interp(x, tablo, np.linspace(0, 100, len(tablo))))))


def durum(hf, A, fon, kur, rek, reel):
    s, n = hf.iloc[-1], len(hf)
    o13, o26, o4 = hf.iloc[-14] if n >= 14 else hf.iloc[0], hf.iloc[-27] if n >= 27 else hf.iloc[0], hf.iloc[-5] if n >= 5 else hf.iloc[0]
    d13, v13, v26 = 100 * (s.net - o13.net) / o13.brut, 100 * (s.dov / o13.dov - 1), 100 * (s.dov / o26.dov - 1)
    er = d13 <= -10 or v13 <= -10 or v26 <= -20
    net, br = np.array(A["net"], float), np.array(A["brut"], float)
    gec = 100 * (net[3:] - net[:-3]) / br[:-3]                                    # geçmişteki 3 aylık değişimler
    out = {"t": hf.index[-1].date().isoformat(), "net": _r(s.net), "nur": _r(s.nur), "dov": _r(s.dov), "brut": _r(s.brut), "swap": _r(s.nur - s.net),
           "net13": _r(o13.net), "t13": (hf.index[-14] if n >= 14 else hf.index[0]).date().isoformat(), "net4": _r(o4.net), "d13": _r(d13), "v13": _r(v13), "v26": _r(v26),
           "hal": "er" if er else "art" if d13 >= 10 else "yat", "yz": int(round(100 * float((gec < d13).mean()))),
           "seri": [_r(x) for x in hf.net.tail(53)], "from": hf.index[max(0, n - 53)].date().isoformat(),
           "dip": [_r(net.min()), ek(A["bas"], int(net.argmin()))]}
    f = fon.dropna()
    if len(f) >= 60:
        simdi, son = float(f.iloc[-1]), f.index[-1]
        p13, p4 = f[f.index > son - pd.Timedelta(days=91)], f[f.index > son - pd.Timedelta(days=28)]
        out["fon"] = {"t": son.date().isoformat(), "v": _r(simdi, 2), "min13": _r(p13.min(), 2), "max4": _r(p4.max(), 2),
                      "kar": int(simdi - float(p13.min()) >= 1), "gev": int(simdi - float(p4.max()) <= -1)}
    k = kur.dropna()
    w = k.resample("W-FRI").last().dropna()
    w = w[w.index <= k.index[-1]] if k.index[-1].weekday() != 4 else w
    c = (w / w.shift(1) - 1).dropna().tail(26) * 100
    if len(c) == 26:
        yuk, ss = int((c > 0).sum()), float(c.std())
        out["kur"] = {"yuk": yuk, "ss": _r(ss, 2), "w4": _r(100 * (w.iloc[-1] / w.iloc[-5] - 1)), "w13": _r(100 * (w.iloc[-1] / w.iloc[-14] - 1)), "sakin": int(yuk / 26 >= .8 and ss < 1)}
    r = rek.dropna()
    if len(r) >= 120:
        fark = 100 * (r / r.rolling(60).mean() - 1)
        fark = fark.dropna()
        out["tl"] = {"ay": f"{r.index[-1]:%Y-%m}", "v": _r(r.iloc[-1]), "fark": _r(fark.iloc[-1]), "yz": int(round(100 * float((fark < fark.iloc[-1]).mean())))}
    if reel:
        out["faiz"] = {"rate": reel["rate"], "infl12": reel["infl12"], "real": reel["real"], "yz": dilim(reel["real"], FAIZ_DILIM)}
    F = out.get("fon")
    out["uyari"] = None if not er or not F else "gevseme" if F["gev"] else None if F["kar"] else "karsiliksiz"
    return out


def uret(eski, gun, evds_fn, reel, bugun=None):
    """(rezerv.json içeriği, duzen, kaynak durumu). Kaynak alınamazsa eski kayıtlar korunur (None, None döner)."""
    bugun = pd.Timestamp(bugun or gun)
    al = lambda seri, ay: evds_fn(seri, (bugun - pd.DateOffset(months=ay)).date(), bugun.date())
    P, hata = {}, []
    for ad, seri, ay in (("h", [NUR, DOV, TOP], 14), ("g", [ALIM, SATIM, KUR], 15), ("a", [SWAP, DIGER, BRUT_A, DOV_A, IMF_A, SDR_A], 18), ("f", [FON], 15), ("r", [REK], 400)):
        veri, h = al(seri, ay)
        if h or not veri or any(veri[s].dropna().empty for s in seri):
            hata.append(f"{seri[0]}: {h or 'boş'}")
        P[ad] = veri
    if hata:
        raise ValueError("; ".join(hata)[:150])
    hf = haftalik(P["h"], P["g"], P["a"])
    H = (eski or {}).get("hf") or {}
    if H.get("t"):
        e = pd.DataFrame({k: H[k] for k in ("nur", "net", "dov", "brut")}, index=pd.to_datetime(H["t"]), dtype=float)
        hf = pd.concat([e[~e.index.isin(hf.index)], hf]).sort_index()
    A = aylik_ekle(json.loads(json.dumps(eski["ay"])), P["a"], hf, P["f"][FON])
    hf = hf.tail(HAFTA)
    if len(hf) < 27:
        raise ValueError(f"haftalık rezerv kısa ({len(hf)} hafta)")
    d = durum(hf, A, P["f"][FON], P["g"][KUR], P["r"][REK], reel)
    rz = {"surum": SURUM, "ay": A, "hf": {"t": [t.date().isoformat() for t in hf.index], **{k: [_r(x, 2) for x in hf[k]] for k in ("nur", "net", "dov", "brut")}}}
    json.dumps([rz, d], allow_nan=False)
    gec_kal = (bugun - hf.index[-1]).days
    return rz, d, {"ok": gec_kal <= 16, "msg": None if gec_kal <= 16 else f"rezerv verisi {gec_kal} günlük", "date": d["t"]}
