"""Sanal (parasız) portföyler. Dördü de aynı gün, aynı emir kurallarıyla, kâğıt üstünde yürür:

sistem  uygulamanın bugünkü kuralları (telefondaki "Sistem" karşılaştırması budur)
eski    26 Aralık 2026'ya kadarki kurallar: kâr şartı yok, gerisi sistemle aynı. Yeni kuralın gerçekte ne kattığı bununla görülür
kat3    aynı kurallar + son bir yılda BIST100'e göre 3 kattan fazla değerlenen hisse alınmaz, karar günü elde tutulmaz
hizli   2010-2026 testinde en çok kazandıran kural takımı (EK 14b); görmediği yıllarda sistemi geçemedi, bu yüzden yalnız izlenir

Emirler gerçekçidir: karar kapanışta, işlem ertesi gün. Alım kapanıştan yapılır; hisse tavanda kapandıysa alınamaz. Satış önceki
kapanışın %0,5 üstünden limitlidir, dolmazsa kapanıştan satılır; hisse tabanda kapandıysa satılamaz ve emir ertesi güne kalır.
Durum golge_durum.json'da saklanır: son 3 işlem günü her akşam yeniden hesaplanır, daha eskisi değişmez."""
import copy
import json
import os

import numpy as np
import pandas as pd

DURUM_DOSYASI = "golge_durum.json"
KILIT = 0.095            # günlük ±%10 sınırı: kapanış bundan büyük hareketse hisse tavanda/tabanda sayılır
YENIDEN = 3              # son kaç işlem günü yeniden hesaplanır
SAKLA = 8                # kaç günlük ara durum tutulur
KAT_SINIR = 3.0
KURALLAR = {
    "sistem": {"ad": "Mevcut sistem", "n": 10},
    "eski": {"ad": "Eski kural", "n": 10},
    "kat3": {"ad": "3 kat önlemi", "n": 10},
    "hizli": {"ad": "En iyi model", "n": 5, "iz": 0.10, "kar": 1.0},
}


def _r(x, n=2):
    return None if x is None or not np.isfinite(x) else round(float(x), n)


# ---------------------------------------------------------------- ölçüler
def hazirla(c):
    """Yeni kuralların ölçüleri; c: motorun hesapladığı tablolar."""
    C = c["C"]
    xu = c["xu"].reindex(C.index.union(c["xu"].index)).ffill().reindex(C.index)
    xm = xu.shift(21) / xu.shift(252)
    c["KAT"] = (1 + c["MOM"]).div(xm, axis=0)                    # hissenin 12-1 aylık katı / BIST100'ün katı
    c["XM"] = xm - 1
    c["EMA5"] = C.ewm(span=5, adjust=False).mean()
    c["EMA20"] = C.ewm(span=20, adjust=False).mean()
    d = C.diff()
    yuk = d.clip(lower=0).ewm(alpha=1 / 14, adjust=False).mean()
    dus = (-d.clip(upper=0)).ewm(alpha=1 / 14, adjust=False).mean()
    c["RSI"] = 100 - 100 / (1 + yuk / dus)
    c["M12"] = C / C.shift(252) - 1
    c["R"] = C.pct_change()
    return c


def genislik(c, g):
    """İşlem hacminde ilk 200 hissenin yüzde kaçı 200 günlük ortalamasının üstünde (0-1)."""
    f, s = c["C"].loc[g], c["SMA200"].loc[g]
    ilk = c["IS_HACMI"].loc[g].where(f.notna()).rank(ascending=False) <= 200
    return float(((f > s) & ilk).sum() / max(1, int((ilk & s.notna()).sum())))


def hizli_sirali(c, g):
    """'hizli' kuralına o gün uyan hisseler, son 12 ayın getirisine göre."""
    C, pd_sira = c["C"].loc[g], c["PD_SIRA"].loc[g] if g in c["PD_SIRA"].index else pd.Series(np.nan, c["C"].columns)
    hs = c["IS_HACMI"].loc[g].where(C.notna()).rank(ascending=False)
    m, m12 = c["MOM"].loc[g], c["M12"].loc[g]
    u = (hs <= 300) & ~(pd_sira > 500) & m.notna() & m12.notna() & c["R"].loc[g].notna() & (c["EMA5"].loc[g] > c["EMA20"].loc[g]) \
        & (m > c["XM"].loc[g]) & (c["TAVAN"].loc[g] <= 1) & (c["RSI"].loc[g] <= 80)
    if c["izinli"] is not None:
        u &= u.index.isin(c["izinli"])
    td = c["tedbir"](g)
    return [k for k in m12[u].sort_values(ascending=False, kind="stable").index if (td.get(k) or {}).get("lv", 0) < c["ayar"]["tedbirMinLevel"]]


def sistem_listesi(c, t, elde, kat3, kar=True):
    """Uygulamanın listesindeki ilk 10; kat3 ise BIST100'e göre 3 kattan fazla değerlenenler atlanır. kar=False: kâr şartı olmayan eski liste."""
    out, kat = [], c["KAT"].loc[t]
    for s in (c["liste"](t) if kar else c["liste"](t, kar=False))["ranked"]:
        k = s["code"]
        if s["beats"] is False or (s.get("td", 0) >= c["ayar"]["tedbirMinLevel"] and k not in elde):
            continue
        if kat3 and kat.get(k, 0) > KAT_SINIR:
            continue
        out.append(k)
        if len(out) >= KURALLAR["sistem"]["n"]:
            break
    return out


# ---------------------------------------------------------------- bir günlük adım
def bos_durum():
    return {"nakit": 100.0, "gw": 0.0, "acik": False, "poz": {}, "al": [], "kis": {}, "cikan": [], "satis": 0, "limit": 0, "satilamadi": 0, "alinamadi": 0}


def _satis_getirisi(c, k, g, g0, s):
    """Limitli satışın getirisi ve tabanda kilitli olup olmadığı."""
    p0, r = c["C"].at[g0, k], c["R"].at[g, k]
    if pd.isna(p0) or pd.isna(r):
        return (0.0 if pd.isna(r) else float(r)), False
    lim = c["limit_fiyat"](p0, c["ayar"]["sellLimitPct"])
    h = c["H"].at[g, k] if k in c["H"].columns else np.nan
    o = c["O"].at[g, k] if k in c["O"].columns else np.nan
    if pd.notna(o) and o >= lim and abs(o - p0) > 1e-9:
        return float(o / p0 - 1), False
    if pd.notna(h) and h >= lim:
        return float(lim / p0 - 1), False
    return float(r), bool(r <= -KILIT)


def adim(kim, s, g, g0, c):
    """s durumunu g gününün kapanışına taşır (yerinde değiştirir), portföy değerini döndürür. g0: önceki işlem günü, ilk günde None."""
    K, ay, mal = KURALLAR[kim], c["ayar"], c["ayar"]["costPct"] / 100
    P, R, C = s["poz"], c["R"], c["C"]
    if g0 is not None:
        kilitli = set()
        for k, p in P.items():
            r = R.at[g, k]
            r = 0.0 if pd.isna(r) else float(r)
            if p["sat"]:
                r2_, kl = _satis_getirisi(c, k, g, g0, s)
                s["satis"] += 0 if kl else 1
                s["limit"] += 1 if (not kl and r2_ != r) else 0
                r = r2_
                if kl:
                    kilitli.add(k)
            p["w"] *= 1 + r
            p["x"] *= 1 + r
            p["tepe"] = max(p["tepe"], p["x"])
        # boştaki para
        net, pg = c["ppf_net"], 0.0
        if net is not None:
            pg = float(np.prod(1 + net[(net.index > g0) & (net.index <= g)].values) - 1)
        gr = c["GRAM_R"].get(g, 0.0)
        gr = 0.0 if pd.isna(gr) else float(gr)
        ag = (gr - ay["goldFeePct"] / 100 / 252) * (1 - ay["goldStopajPct"] / 100)
        s["nakit"] *= 1 + s["gw"] * ag + (1 - s["gw"]) * pg
        # satışlar: tabanda kilitli olan yarına kalır
        for k in [k for k, p in P.items() if p["sat"]]:
            if k in kilitli:
                P[k]["bek"] = True
                s["satilamadi"] += 1
            else:
                s["nakit"] += P.pop(k)["w"] * (1 - mal)
                s["cikan"].append(k)
        V = s["nakit"] + sum(p["w"] for p in P.values())
        for k, hedef in s["kis"].items():                        # %15'i aşan hisse %10'a iner
            if k in P and not P[k]["sat"]:
                d = P[k]["w"] - hedef * V
                if d > 0:
                    P[k]["w"] -= d
                    s["nakit"] += d * (1 - mal)
        V = s["nakit"] + sum(p["w"] for p in P.values())
        al = []
        for k in s["al"]:
            r = R.at[g, k]
            if pd.isna(C.at[g, k]):
                continue
            if pd.notna(r) and r >= KILIT:
                s["alinamadi"] += 1
                continue
            al.append(k)
        if al:
            her = min(V / K["n"], s["nakit"] / (len(al) * (1 + mal)))
            if her > 1e-6 * V:
                for k in al:
                    P[k] = {"w": her, "x": 1.0, "tepe": 1.0, "sat": False, "bek": False}
                    s["nakit"] -= her * (1 + mal)
        s["al"], s["kis"] = [], {}
    V = s["nakit"] + sum(p["w"] for p in P.values())

    # ---- akşam: çıkış işaretleri
    hiz, yav = (c["EMA5"], c["EMA20"]) if kim == "hizli" else (c["EMA9"], c["EMA21"])
    geriledi = c["kar"](g) if kim in ("sistem", "kat3") else {}      # kâr şartı bozulan hisse ertesi gün satılır
    for k, p in P.items():
        p["sat"] = bool(p["bek"] or k in geriledi or hiz.at[g, k] < yav.at[g, k] or ("iz" in K and p["x"] / p["tepe"] - 1 <= -K["iz"]) or ("kar" in K and p["x"] - 1 >= K["kar"]))
    # ---- akşam: karar
    aysonu = g in c["AY_SONLARI"]
    if aysonu or g0 is None:                                     # boştaki paranın yeri herkes için ay sonunda belirlenir
        ng = 1.0 if c["altin_secimi"](g if aysonu else c["son_ay_sonu"](g)) == "ALTIN" else 0.0
        if ng != s["gw"]:
            s["nakit"] *= 1 - 0.001
            s["gw"] = ng
    if kim == "hizli":
        acik = genislik(c, g) > 0.5
        sec = False
        if aysonu or g0 is None or c["ara_karar"](g):
            s["acik"], s["cikan"], sec = acik, [], acik
            kapat = not acik
        else:
            kapat = s["acik"] and not acik
            s["acik"] = s["acik"] and acik
            sec = s["acik"]
        if kapat:
            for p in P.values():
                p["sat"] = True
        if sec:
            bos = K["n"] - sum(not p["sat"] for p in P.values())
            if bos > 0:
                s["al"] = [k for k in hizli_sirali(c, g) if k not in P and k not in s["cikan"]][:bos]
        return V
    kt = g
    if aysonu:
        karar = "aysonu"
    elif g0 is None:
        karar, kt = "baslangic", c["karar_tarihi_bul"](g)
    else:
        karar = "erken" if not s["acik"] and c["xu_ust"](g) else None
    if karar:
        s["acik"], s["cikan"] = bool(c["xu_ust"](kt)) if karar != "erken" else True, []
        if s["acik"]:
            lst = sistem_listesi(c, kt, set(P), kim == "kat3", kim != "eski")
            for k, p in P.items():
                if k not in lst:
                    p["sat"] = True
            s["al"] = [k for k in lst if k not in P]
            if karar == "aysonu":
                s["kis"] = {k: ay["trimToPct"] / 100 for k, p in P.items() if not p["sat"] and p["w"] / V > ay["capPct"] / 100}
        else:
            for p in P.values():
                p["sat"] = True
    return V


# ---------------------------------------------------------------- yürütme
def yurut(kim, c, bas, kayit=None, izle=False):
    """bas gününden c['gun']'e kadar yürütür. kayit: {'anlik': {gün: durum}, 'deger': {gün: değer}}; son YENIDEN gün yeniden hesaplanır."""
    T = [g for g in c["C"].index if g >= pd.Timestamp(bas)]
    kayit = kayit or {}
    anlik, deger = dict(kayit.get("anlik", {})), dict(kayit.get("deger", {}))
    s, g0 = None, None
    if anlik and T:
        var = sorted(d for d in anlik if pd.Timestamp(d) in c["C"].index)
        sinir = [d for d in var if d <= T[max(0, len(T) - 1 - YENIDEN)].date().isoformat()] or var[:1]
        if sinir:
            g0 = pd.Timestamp(sinir[-1])
            s = copy.deepcopy(anlik[sinir[-1]])
    if s is None:
        s, anlik, deger = bos_durum(), {}, {}
    son = g0.date().isoformat() if g0 is not None else ""
    anlik, deger = {d: v for d, v in anlik.items() if d <= son}, {d: v for d, v in deger.items() if d <= son}
    iz = {}
    for g in T:
        if g0 is not None and g <= g0:
            continue
        deger[g.date().isoformat()] = round(adim(kim, s, g, g0, c), 5)
        anlik[g.date().isoformat()] = copy.deepcopy(s)
        iz[g.date().isoformat()] = sorted(s["poz"])
        g0 = g
    out = {"anlik": {d: anlik[d] for d in sorted(anlik)[-SAKLA:]}, "deger": {d: deger[d] for d in sorted(deger)}}
    return {**out, "_iz": iz} if izle else out


def ozet(kim, k, yil):
    d = k["deger"]
    gun = sorted(d)
    s = k["anlik"][sorted(k["anlik"])[-1]]
    ay, onceki = {}, 100.0
    for g in gun:
        ay[g[:7]] = d[g]
    aylar = []
    for m, v in ay.items():
        aylar.append({"m": m, "r": _r((v / onceki - 1) * 100)})
        onceki = v
    y0 = [d[g] for g in gun if int(g[:4]) < yil]
    e = np.array([d[g] for g in gun])
    V = d[gun[-1]]
    return {"id": kim, "ad": KURALLAR[kim]["ad"], "value": _r(V), "ytd": _r((V / (y0[-1] if y0 else 100.0) - 1) * 100), "dd": _r((e / np.maximum.accumulate(e) - 1).min() * 100, 1),
            "months": aylar, "holdings": sorted(s["poz"]), "idle": "ALTIN" if s["gw"] else "PPF", "inStock": _r((1 - s["nakit"] / V) * 100, 0),
            "limitFills": s["limit"], "sells": s["satis"], "stuck": s["satilamadi"], "missed": s["alinamadi"]}


def baglam(motor):
    """Motorun tablolarından bu modülün kullandığı bağlamı kurar."""
    c = hazirla(dict(motor))
    c["AY_SONLARI"] = set(pd.Timestamp(d) for d in c["ay_sonlari"])
    c["GRAM_R"] = c["gram"].reindex(c["C"].index).ffill().pct_change()
    return c


def hesapla(motor, bas, dosya=DURUM_DOSYASI):
    """data.json → shadow. Başlangıç gelmediyse yalnız tarih döner."""
    if pd.Timestamp(motor["gun"]) < pd.Timestamp(bas):
        return {"started": False, "start": bas}
    c = baglam(motor)
    eski = {}
    if os.path.exists(dosya):
        with open(dosya, encoding="utf-8") as f:
            eski = json.load(f)
    if eski.get("start") != bas:
        eski = {}
    yeni = {kim: yurut(kim, c, bas, (eski.get("kural") or {}).get(kim)) for kim in KURALLAR}
    with open(dosya, "w", encoding="utf-8") as f:
        json.dump({"start": bas, "kural": yeni}, f, ensure_ascii=False, separators=(",", ":"))
    O = [ozet(kim, yeni[kim], motor["gun"].year) for kim in KURALLAR]
    xu, b = c["xu"], pd.Timestamp(bas)
    net = c["ppf_net"]
    ref = {"xu": _r((float(xu.asof(motor["gun"])) / float(xu.asof(b)) - 1) * 100),
           "ppf": None if net is None else _r((float(np.prod(1 + net[(net.index > b) & (net.index <= motor["gun"])].values)) - 1) * 100)}
    return {"started": True, "start": bas, "approx": net is None, **{k: v for k, v in O[0].items() if k not in ("id", "ad")}, "kars": O, "ref": ref}


def prova(motor, bas):
    """Başlangıçtan önce: aynı kod geçmiş bir tarihten çalıştırılır, sonuç yalnız kayda yazılır (uygulamada görünmez)."""
    c = baglam(motor)
    for kim in KURALLAR:
        k = yurut(kim, c, bas, izle=True)
        o = ozet(kim, k, motor["gun"].year)
        d = k["deger"]
        print("Gölge provası", kim, bas, "→", motor["gun"].date(), "| değer", o["value"], "| en derin", o["dd"], "| elde", ",".join(o["holdings"]) or "yok", "| 11 Ara", d.get("2026-12-11"),
              "| satış", o["sells"], "| satılamayan", o["stuck"], "| alınamayan", o["missed"])
        onceki, iz = set(), []
        for g in [x for x in c["C"].index if x >= pd.Timestamp(bas)]:
            simdi = set(k["_iz"].get(g.date().isoformat(), []))
            for h in sorted(simdi - onceki):
                iz.append(f"{g:%d.%m}+{h}")
            for h in sorted(onceki - simdi):
                iz.append(f"{g:%d.%m}-{h}")
            onceki = simdi
        print("   işlemler:", " ".join(iz))
