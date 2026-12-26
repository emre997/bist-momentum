"""Hisse kimliği: bir hissenin yıllar içinde pek değişmeyen huyları. Yalnız bilgi; listeye, karara ve emre girmez, hata ana akışı bozmaz.

Sayılar her akşam motorla yenilenir ve arastir.json'a yazılır:
    v[KOD].x   borsa payı, beta, en çok benzediği hisseler, dolar ve altınla bağı (son 5 yılın haftaları; 2 yıldan daha kalıcı çıktı, EK 69)
    v[KOD].k   oynaklık, sıradan gün, en derin düşüş; kimliği hazır olanlarda ayrıca kötü haftalarda yanındakiler, paya göre getiri ve düşüş
    v[KOD].z, g12   TL ve dolar zirvesinden uzaklık, son 12 ayın getirisi (hisse kartının başındaki özet)
Sert günlerin nedenleri ve «neyle oynuyor» bölümü elle araştırılır, kimlik.json'da kaynağıyla durur; ayın 1'inde ve 16'sında beş hisse eklenir.

    python3 kimlik.py sirada [5]        sıradaki hisselerin taslağı → kimlik_taslak.json (sayılar dolu, nedenler boş)
    python3 kimlik.py ekle taslak.json  denetler, eksiksizse kimlik.json'a işler
    python3 kimlik.py denetle           kimlik.json bugünkü verilerle tutuyor mu, yeni sert gün var mı
    python3 kimlik.py sayilar           arastir.json'daki kimlik sayılarını yeniden hesaplar (motorun sürümüyle çakışınca)

Tanımlar (kriterler EK 69) değişmez: bütün hisselere aynı tarif uygulanır, sonuç beğenilmedi diye ölçü değiştirilmez."""
import json
import math
import os
import re
import sys

import numpy as np
import pandas as pd

import arastir

DOSYA, TASLAK = "kimlik.json", "kimlik_taslak.json"
PAY = (100, 50, 25, 10, 0)                                                   # hissedeki pay, yüzde; kalanı PPF'de, ayda bir dengelenir
MASRAF = .002
KUYRUK = pd.Timestamp("2018-01-01")                                          # kötü haftalar bu tarihten beri (kısa pencere sonrasını kötü anlattı)
UYUMSUZ = 2.5                                                                # BIST100 ile BIST 30 hisselerinin ortalaması bu kadar puan ayrışıyorsa o günün verisi eksiktir
ARA = 10                                                                     # iki sert gün arasında en az bu kadar işlem günü
# aynı işi yapanlar: sert gün yalnız bu hissenin mi, bütün sektörün mü?
ESLER = {"THYAO": ["PGSUS", "TAVHL"], "PGSUS": ["THYAO", "TAVHL"], "TAVHL": ["THYAO", "PGSUS"], "ASELS": ["OTKAR", "ALTNY"], "TUPRS": ["PETKM", "AYGAZ"], "PETKM": ["TUPRS", "SASA"],
         "GARAN": ["AKBNK", "YKBNK"], "AKBNK": ["GARAN", "YKBNK"], "YKBNK": ["AKBNK", "GARAN"], "ISCTR": ["AKBNK", "GARAN"], "VAKBN": ["HALKB", "AKBNK"], "BIMAS": ["MGROS", "SOKM"], "MGROS": ["BIMAS", "SOKM"],
         "SAHOL": ["AKBNK", "KCHOL"], "KCHOL": ["TUPRS", "FROTO"], "FROTO": ["TOASO", "KCHOL"], "TOASO": ["FROTO", "DOAS"], "EREGL": ["KRDMD", "ISDMR"], "KRDMD": ["EREGL", "ISDMR"], "SISE": ["TRKCM", "EREGL"],
         "ASTOR": ["KONTR", "EUPWR"], "SASA": ["PETKM", "KORDS"], "TCELL": ["TTKOM", "BIMAS"], "TTKOM": ["TCELL", "BIMAS"], "EKGYO": ["TRGYO", "ISGYO"], "ENKAI": ["TKFEN", "KCHOL"], "GUBRF": ["HEKTS", "BAGFS"],
         "TRALT": ["TRMET", "TRENJ"], "TRMET": ["TRALT", "TRENJ"], "AEFES": ["CCOLA", "ULKER"]}
# neyle oynadığına bakılacak adaylar, sonuç görülmeden yazıldı: herkese ortak olanlar ve hisseye özel olanlar (Yahoo kodu ya da BIST kodu)
ORTAK = {"Dolar/TL": "TRY=X", "Euro/dolar": "EURUSD=X", "Ons altın": "GC=F", "Petrol (Brent)": "BZ=F", "ABD borsası": "^GSPC", "ABD faizi": "^TNX", "Korku endeksi": "^VIX", "Gelişen ülkeler": "EEM"}
OZEL = {"THYAO": {"Lufthansa": "LHA.DE", "ABD havayolları": "JETS", "Pegasus": "PGSUS"}, "ASELS": {"Rheinmetall": "RHM.DE", "ABD savunma": "ITA"}, "TUPRS": {"Benzin marjı": "RB=F-BZ=F", "Motorin marjı": "HO=F-BZ=F", "Valero": "VLO"},
        "GARAN": {"BBVA": "BBVA.MC", "Öbür bankalar": "AKBNK+ISCTR+YKBNK"}, "BIMAS": {"Migros": "MGROS"}, "AKBNK": {"Öbür bankalar": "GARAN+ISCTR+YKBNK"}, "ISCTR": {"Öbür bankalar": "AKBNK+GARAN+YKBNK", "Şişecam": "SISE"},
        "YKBNK": {"Öbür bankalar": "AKBNK+GARAN+ISCTR"}, "VAKBN": {"Halkbank": "HALKB", "Özel bankalar": "AKBNK+GARAN+ISCTR+YKBNK"}, "SAHOL": {"Akbank": "AKBNK"}, "KCHOL": {"Tüpraş": "TUPRS", "Ford Otosan": "FROTO", "Yapı Kredi": "YKBNK"},
        "FROTO": {"Ford": "F", "Tofaş": "TOASO"}, "TOASO": {"Stellantis": "STLAM.MI", "Ford Otosan": "FROTO"}, "PGSUS": {"Türk Hava Yolları": "THYAO", "Ryanair": "RYAAY"}, "TAVHL": {"Fraport": "FRA.DE", "Türk Hava Yolları": "THYAO"},
        "EREGL": {"Çelik hisseleri": "SLX", "Demir cevheri": "TIO=F"}, "KRDMD": {"Çelik hisseleri": "SLX", "Ereğli": "EREGL"}, "SISE": {"Saint-Gobain": "SGO.PA", "Doğal gaz": "NG=F"}, "ASTOR": {"Bakır": "HG=F", "Siemens Energy": "ENR.DE"},
        "SASA": {"Petkim": "PETKM", "Dow": "DOW"}, "TCELL": {"Türk Telekom": "TTKOM", "Vodafone": "VOD"}, "TTKOM": {"Turkcell": "TCELL", "Vodafone": "VOD"}, "EKGYO": {"Öbür GYO'lar": "TRGYO+ISGYO"}, "ENKAI": {"Ruble": "RUB=X"}, "MGROS": {"BİM": "BIMAS"},
        "PETKM": {"Tüpraş": "TUPRS", "Dow": "DOW"}, "GUBRF": {"Mosaic (gübre)": "MOS", "Altın madencileri": "GDX"}, "TRALT": {"Altın madencileri": "GDX"}, "TRMET": {"Altın madencileri": "GDX", "Gümüş": "SI=F"}, "AEFES": {"Heineken": "HEIA.AS", "Ruble": "RUB=X"}}
YARI = (("2018-01-01", "2021-12-31"), ("2022-01-01", "2100-01-01"))
BAG = .15                                                                    # iki yarıda da bu kadar ve aynı yönde: «var»; yalnız birinde: «degisken»; öbürü: «yok»


# ---------------------------------------------------------------- uzun seriler
def seriler(yer, klasor="seri"):
    """seri/ klasöründen: C (gün × hisse), XU, PPF (birikimli log), ONS, USD, GRAM. Fiyatlar düzeltilmiş kapanış, son güne göre."""
    al = lambda ad: arastir._json(os.path.join(klasor, ad))
    T, A, S = al("000.json"), al("001.json"), al("son.json") or {}
    eu, ox = S.get("e") == T["e"], bool(S.get("og")) and S["og"][0] > A["e"]
    s = S.get("s", {})
    ix = arastir.takvim_oku(T["t0"], T["g"]).append(pd.DatetimeIndex(S["g"] if eu else []))
    ox_ = arastir.takvim_oku(A["t0"], A["g"]).append(pd.DatetimeIndex(S["og"] if ox else []))

    def kur(d, ek, t):
        L = np.r_[arastir.kapanis_oku(d["l0"], d["c"]), ek[0] if ek else []].astype(float)
        i = d.get("i", 0)
        return pd.Series(np.exp((L - L[-1]) / 1e4), t[i:i + len(L)])
    C = {}
    for k, n in yer.items():
        d = al(f"{n:03d}.json")
        if d and d.get("k") == k:
            C[k] = kur(d, s.get(k) if eu else None, ix)
    N, t0 = T["n"], pd.Timestamp(T["n"]["t0"])
    G = [[g, v] for g, v in N["g"]] + ([[(pd.Timestamp(g) - t0).days, N["son"] + v] for g, v in zip(S["g"], S["n"])] if eu else [])
    ons, usd = kur(A["ons"], s.get("ONS") if ox else None, ox_), kur(A["usd"], s.get("USD") if ox else None, ox_)
    return {"C": pd.DataFrame(C).reindex(ix), "XU": kur(T["xu"], s.get("XU") if eu else None, ix), "PPF": pd.Series(np.interp((ix - t0).days, [g for g, _ in G], [v for _, v in G]) / 1e5, ix),
            "ONS": ons, "USD": usd, "GRAM": (ons * usd).dropna()}


hafta = lambda s: np.log(s.resample("W-FRI").last()).diff()
yuz = lambda x, d=1: round(float(x) * 100, d) + 0.0


def donemler(t):
    """Göstergeler bölümüyle aynı dönemler (dene.js kdDonem): 2010–17 ve 2018–bugün; geç halka açılanda tek dönem."""
    i0 = max(int(t.searchsorted(pd.Timestamp("2010-01-01"))), min(252, len(t) - 1))
    return [(i0, int(t.searchsorted(KUYRUK))), (int(t.searchsorted(KUYRUK)), len(t))] if t[i0] <= pd.Timestamp("2012-12-31") else [(i0, len(t))]


def karisim(c, f, p):
    """Payı p olan karışımın günlük log değeri. c: kapanış, f: PPF'nin birikimli log getirisi; ayın ilk işlem gününde dengelenir."""
    r, g, ay = np.r_[0, c.values[1:] / c.values[:-1] - 1], np.r_[0, np.exp(np.diff(f.values)) - 1], c.index.month.values
    if p in (0, 1):
        return np.cumsum(np.log1p(r if p else g))
    h, n, o = p, 1 - p, [1.0]
    for i in range(1, len(c)):
        h, n = h * (1 + r[i]), n * (1 + g[i])
        if ay[i] != ay[i - 1]:
            t = (h + n) - abs(p * (h + n) - h) * MASRAF
            h, n = p * t, (1 - p) * t
        o.append(h + n)
    return np.log(o)


def sonuc(L, t, a, b):
    """[yılda %, en derin düşüş %]: a. günden b. güne (b hariç); başlangıç bir önceki kapanış."""
    z = L[max(0, a - 1):b]
    y = (t[b - 1] - t[max(0, a - 1)]).days / 365.25
    return [yuz(math.exp((z[-1] - z[0]) / y) - 1), round((math.exp((z - np.maximum.accumulate(z)).min()) - 1) * 100)]


def en_derin(c):
    """2010'dan beri en derin düşüş: [%, tepe günü, dip günü, tepeyi yeniden gördüğü gün ya da None]."""
    L = np.log(c[c.index >= pd.Timestamp("2010-01-01")])
    M = L.cummax()
    dip = (L - M).idxmin()
    tepe = L[:dip].idxmax()
    geri = L[dip:][L[dip:] >= L[tepe]]
    return [round((math.exp(L[dip] - L[tepe]) - 1) * 100), tepe.date().isoformat(), dip.date().isoformat(), geri.index[0].date().isoformat() if len(geri) else None]


def baglar(S, kodlar):
    """{kod: {r2, b, es, usd, ons}}; son 5 yılın haftaları, en az 40 hafta."""
    W = np.log(S["C"][kodlar].resample("W-FRI").last()).diff().iloc[-260:]
    X, U, O = (hafta(S[a]).reindex(W.index) for a in ("XU", "USD", "ONS"))
    o, kalan = {}, {}
    for k in kodlar:
        q = pd.concat([W[k], X], axis=1).dropna()
        if len(q) < 40:
            continue
        r, b = float(q.corr().iloc[0, 1]), float(np.polyfit(q.iloc[:, 1], q.iloc[:, 0], 1)[0])
        o[k], kalan[k] = {"r2": round(max(0.0, r) ** 2 * 100), "b": round(b, 2)}, W[k] - b * X
    K = pd.DataFrame(kalan).corr(min_periods=40)
    for k in o:
        z = K[k].drop(k).dropna().sort_values(ascending=False)
        o[k]["es"] = [[a, round(float(v), 2)] for a, v in z.head(3).items() if v >= .25]
        for a, y in (("usd", U), ("ons", O)):
            v = kalan[k].corr(y, min_periods=40)
            o[k][a] = None if v != v else round(float(v), 2)
    return o


def uyumsuz(S, b30):
    """BIST100'ün o günkü rakamı büyük hisselerin gidişiyle bağdaşmayan günler; sert gün listelerine alınmaz. Yahoo Noel'de (25 Aralık) endeksi yazmıyor:
    endeks düz kalıp hisseler oynadıysa o gün ve ertesi. 5–6 Ocak 2023'te hisselerin kapanışı eksik."""
    r, x = S["C"][b30].pct_change(fill_method=None).mean(axis=1) * 100, S["XU"].pct_change() * 100
    duz = np.flatnonzero((x.abs() < 1e-9) & (r.abs() >= 1))
    return set((r - x).abs()[lambda v: v > UYUMSUZ].index) | {x.index[i] for j in duz for i in (j, j + 1) if i < len(x)}


def sert(S, k, bozuk, n=3):
    """Son 5 yılda borsadan en çok ayrıştığı günler: n düşüş, n yükseliş, aralarında en az ARA işlem günü; çakışmada büyük olan kalır."""
    q = pd.DataFrame({"h": np.log(S["C"][k]).diff(), "x": np.log(S["XU"]).diff()})[S["XU"].index[-1] - pd.DateOffset(years=5):].dropna()
    f = q.h - np.polyfit(q.x, q.h, 1)[0] * q.x
    sec = []
    for t in f.abs().sort_values(ascending=False).index:
        i, y = q.index.get_loc(t), f[t] > 0
        if t not in bozuk and sum(a[1] == y for a in sec) < n and all(abs(i - a[0]) >= ARA for a in sec):
            sec.append((i, y))
        if len(sec) == 2 * n:
            break
    return [q.index[i] for i, _ in sorted(sec)]


def gunluk(S, k, t):
    c = S["C"][k] if k in S["C"] else S["XU"] if k == "XU" else None
    v = None if c is None else c.pct_change(fill_method=None).get(t)
    return None if v is None or v != v else yuz(v)


def huy(S, k, b30, borsa):
    """Bir hissenin kartındaki sayılar."""
    c = S["C"][k].dropna()
    r, t, f = np.log(c).diff().dropna(), c.index, S["PPF"].reindex(c.index)
    yil = lambda d: yuz(d.std() * 252 ** .5, 0)
    D, g = donemler(t), np.abs(np.exp(r.iloc[-504:]) - 1)
    o = {"o": [yil(r.iloc[-504:])] + ([yil(r.iloc[a - 1:b - 1]) for a, b in D] if len(D) == 2 else []), "g": [yuz(g.median()), yuz(g.quantile(1 - 1 / 21))], "dd": en_derin(c), "y": [t[a].year for a, _ in D]}
    if len(D) == 2:                                                          # 2010–17'de borsaya ne kadar bağlıydı
        q = pd.DataFrame({"h": hafta(c), "x": hafta(S["XU"])})[t[D[0][0]]:pd.Timestamp("2017-12-31")].dropna()
        o["e"] = [round(max(0.0, float(q.corr().iloc[0, 1])) ** 2 * 100), round(float(np.polyfit(q.iloc[:, 1], q.iloc[:, 0], 1)[0]), 2)]
    L = {p: karisim(c, f, p / 100) for p in PAY}
    o["p"] = [[sonuc(L[p], t, a, b) for a, b in D] for p in PAY]
    W = S["C"][b30].resample("W-FRI").last().pct_change(fill_method=None)[KUYRUK:]
    w = W[k].dropna()
    if len(w) >= 100:
        e = w.nsmallest(max(8, len(w) // 10)).index
        M = W.loc[e].drop(columns=k)
        M = M.loc[:, M.notna().mean() >= .9].mean().sort_values()
        XW, GW = (S[a].resample("W-FRI").last().pct_change(fill_method=None).reindex(e).mean() for a in ("XU", "GRAM"))
        o["w"] = {"n": len(e), "h": yuz(w[e].mean()), "x": yuz(XW), "g": yuz(GW), "a": [[a, yuz(v)] for a, v in M.head(3).items()], "u": [[a, yuz(v)] for a, v in M.tail(3)[::-1].items()]}
    o["bx"] = [gunluk(S, k, pd.Timestamp(q["g"])) for q in borsa]
    return o


def isle(ar, klasor="seri"):
    """arastir.json içeriğine kimlik sayılarını ekler (motor her akşam çağırır). Döner: kaynak durumu."""
    K = arastir._json(DOSYA, {})
    S = seriler(ar["yer"], klasor)
    kod = [k for k in ar["v"] if k in S["C"].columns]
    for k, x in baglar(S, kod).items():
        ar["v"][k]["x"] = x
    ar["xy"] = 5
    b30 = [k for k in kod if ar["v"][k].get("b") == 30]
    hazir, eksik, H = K.get("v") or {}, [], {}
    for k in dict.fromkeys([*b30, *[k for k in hazir if k in kod]]):
        try:
            H[k] = huy(S, k, b30 if k in b30 else [*b30, k], K.get("borsa") or [])
        except Exception as e:
            eksik.append(f"{k}: {type(e).__name__}: {e}"[:60])
    ham = {k: float(np.log(S["C"][k].dropna()).diff().iloc[-504:].std()) for k in H}                              # sıra yuvarlanmamış oynaklıktan: %33 yazan iki hisse eşit olmayabilir
    for k, v in H.items():
        v["sr"] = 1 + sum(ham[a] < ham[k] for a in H if a in b30 and a != k)
        ar["v"][k]["k"] = v if k in hazir else {"o": v["o"][:1], "g": v["g"], "dd": v["dd"], "sr": v["sr"]}     # kimliği hazır olmayanın yalnız bugünkü huyu gerekir
    for k in kod:                                                            # hisse kartındaki «Bir bakışta»: bütün hisseler
        try:
            c = S["C"][k].dropna()
            u = (c / S["USD"].reindex(c.index).ffill()).dropna()
            ar["v"][k]["z"] = [round((float(x.iloc[-1] / x.max()) - 1) * 100) + 0 for x in (c, u)]               # TL ve dolar zirvesinden uzaklık, %; temettü dahil
            e = c.asof(c.index[-1] - pd.DateOffset(years=1))
            ar["v"][k]["g12"] = None if e != e else yuz(c.iloc[-1] / e - 1)
            if k not in H and len(c) > 120:
                r = np.log(c).diff().dropna().iloc[-504:]
                g, h = np.abs(np.exp(r) - 1), float(r.std())
                ar["v"][k]["k"] = {"o": [yuz(h * 252 ** .5, 0)], "g": [yuz(g.median()), yuz(g.quantile(1 - 1 / 21))], "dd": en_derin(c), "sr": 1 + sum(ham[a] < h for a in H if a in b30)}
        except Exception as e:
            eksik.append(f"{k}: {type(e).__name__}: {e}"[:60])
    return {"ok": not eksik and len(H) >= 25, "msg": "; ".join(eksik)[:160] or None, "date": S["XU"].index[-1].date().isoformat(), "n": len(H)}


# ---------------------------------------------------------------- elle araştırılan bölüm: taslak, ekleme, denetim
def neyle(S, k, ek=None):
    """[[ad, 2018–21 bağı, 2022'den beri bağı, hal]]: BIST100'ün etkisi iki taraftan da çıkarılmış haftalık ilişki."""
    import yfinance as yf
    aday = {**ORTAK, **(ek if ek is not None else OZEL.get(k, {}))}
    dis = sorted({p for v in aday.values() for p in re.split(r"(?<=[A-Z])-(?=[A-Z])|\+", v) if p not in S["C"].columns})
    d = yf.download(dis, start="2017-06-01", auto_adjust=True, progress=False, threads=False)["Close"]
    d = d.to_frame(dis[0]) if isinstance(d, pd.Series) else d
    d.index = pd.DatetimeIndex(d.index).tz_localize(None)
    X, W, o = hafta(S["XU"]), np.log(S["C"].resample("W-FRI").last()).diff(), []

    def dizi(v):
        if v == "^TNX":
            return d[v].dropna().resample("W-FRI").last().diff()
        if "-BZ=F" in v:                                                     # ürün marjı: varil başına ürün eksi petrol, dolar
            return (d[v.split("-")[0]] * 42 - d["BZ=F"]).dropna().resample("W-FRI").last().diff()
        p = v.split("+")
        return pd.concat([W[a] if a in W else hafta(d[a].dropna()) for a in p], axis=1).mean(axis=1, skipna=False)
    art = lambda y, x: y - np.polyval(np.polyfit(x, y, 1), x)
    for ad, v in aday.items():
        try:
            r = []
            for a, b in YARI:
                q = pd.concat([W[k], dizi(v), X], axis=1)[a:b].replace([np.inf, -np.inf], np.nan).dropna()
                r.append(None if len(q) < 60 else round(float(np.corrcoef(art(q.iloc[:, 0], q.iloc[:, 2]), art(q.iloc[:, 1], q.iloc[:, 2]))[0, 1]), 2))
            z = [x for x in r if x is not None]
            hal = "var" if len(z) == 2 and min(map(abs, z)) >= BAG and z[0] * z[1] > 0 else "degisken" if z and max(map(abs, z)) >= BAG else "yok"
            o.append([ad, *r, hal])
        except Exception as e:
            print(f"  {k} {ad} ölçülemedi: {type(e).__name__} {e}")
    return o


def taslak(S, k, bozuk):
    es = [a for a in ESLER.get(k, []) if a in S["C"].columns]
    return {"t": S["XU"].index[-1].date().isoformat(), "kim": "", "ne": [{"a": ad, "h": h, "s": [a, b], "m": ""} for ad, a, b, h in neyle(S, k)],
            "gun": [{"g": t.date().isoformat(), "d": gunluk(S, k, t), "x": gunluk(S, "XU", t), "b": [[a, v] for a in es for v in [gunluk(S, a, t)] if v is not None], "h": 0, "n": "", "k": []} for t in sert(S, k, bozuk)], "bak": []}


UZUN = {"kim": 190, "m": 200, "n": 230, "bak": 130}


def kusurlar(k, v, S=None):
    """Bir hissenin elle yazılan bölümündeki eksik ve yanlışlar."""
    o, yaz = [], lambda ad, s, n: None if isinstance(s, str) and 15 <= len(s) <= n else f"{ad}: {'boş' if not s else f'{len(s)} harf (15–{n} olmalı)'}"
    o += [yaz("kim", v.get("kim"), UZUN["kim"])]
    if not 3 <= len(v.get("ne", [])) <= 6:
        o.append(f"ne: {len(v.get('ne', []))} satır (3–6 olmalı; ölçülenlerden anlamlı olanları seç)")
    for q in v.get("ne", []):
        o += [yaz(f"ne {q.get('a')}", q.get("m"), UZUN["m"]), None if q.get("h") in ("var", "degisken", "yok", "haber") else f"ne {q.get('a')}: hal {q.get('h')}"]
    if not 2 <= len(v.get("bak", [])) <= 4:
        o.append("bak: 2–4 satır olmalı")
    o += [yaz("bak", b, UZUN["bak"]) for b in v.get("bak", [])]
    if len(v.get("gun", [])) < 6 and S is not None and S["C"][k].notna().sum() > 750:
        o.append(f"gun: {len(v.get('gun', []))} gün")
    for q in v.get("gun", []):
        o.append(yaz(f"gün {q['g']}", q.get("n"), UZUN["n"]))
        for ad, u in q.get("k", []):
            if not re.match(r"https://[^\s\"'<>]+$", u) or not 2 <= len(ad) <= 30:
                o.append(f"gün {q['g']}: kaynak «{ad}» {u}")
        if q.get("h") and not q.get("k"):
            o.append(f"gün {q['g']}: haber deniyor, kaynağı yok")
        if not q.get("h") and "bulunamadı" not in q.get("n", ""):
            o.append(f"gün {q['g']}: haber yoksa «nedeni bulunamadı» yazılmalı")
        if S is not None:
            for ad, y, z in [("hisse", q["d"], gunluk(S, k, pd.Timestamp(q["g"]))), ("BIST100", q["x"], gunluk(S, "XU", pd.Timestamp(q["g"])))] + [(a, w, gunluk(S, a, pd.Timestamp(q["g"]))) for a, w in q.get("b", [])]:
                if z is not None and abs(y - z) > .25:
                    o.append(f"gün {q['g']}: {ad} {y} yazıyor, veri {z}")
    return [x for x in o if x]


def denetle(ar=None):
    ar, K = ar or arastir._json("arastir.json"), arastir._json(DOSYA)
    S, b30 = seriler(ar["yer"]), {k for k, v in ar["v"].items() if v.get("b") == 30}
    bozuk, o, haber = uyumsuz(S, sorted(b30 & set(S["C"].columns))), [], []
    for k, v in K["v"].items():
        o += [f"{k} {x}" for x in kusurlar(k, v, S if k in S["C"].columns else None)]
        if k in b30:
            for t in sert(S, k, bozuk):
                if t > pd.Timestamp(v["t"]):                                 # eski günlerin sırası küçük farklarla değişebilir, yalnız yenisi haberdir
                    haber.append(f"YENİ SERT GÜN {k} {t.date()}: hisse {gunluk(S, k, t)}, BIST100 {gunluk(S, 'XU', t)}")
    for q in K["borsa"]:
        z = gunluk(S, "XU", pd.Timestamp(q["g"]))
        if abs(z - q["x"]) > .15 or not q.get("k") or not q.get("n"):
            o.append(f"borsa {q['g']}: {q['x']} yazıyor, veri {z}; neden ve kaynak dolu olmalı")
    for k in sorted(b30 - set(K["v"]) - set(K["sira"])):
        haber.append(f"BIST 30'a yeni girmiş, sırada yok: {k}")
    if set(K["sira"]) & set(K["v"]):
        o.append(f"hem hazır hem sırada: {sorted(set(K['sira']) & set(K['v']))}")
    print("\n".join(haber + o) or f"{len(K['v'])} kimlik hazır, {len([k for k in K['sira'] if k in b30])} hisse sırada")
    print("DÜZELT" if o else "TAMAM")
    return not o


def sirada(n):
    ar, K = arastir._json("arastir.json"), arastir._json(DOSYA)
    b30 = [k for k, v in ar["v"].items() if v.get("b") == 30 and k not in K["v"]]
    L = [k for k in K["sira"] if k in b30] + [k for k in b30 if k not in K["sira"]]
    S = seriler(ar["yer"])
    bozuk, o = uyumsuz(S, [k for k, v in ar["v"].items() if v.get("b") == 30 and k in S["C"].columns]), {}
    for k in L[:n]:
        o[k] = taslak(S, k, bozuk)
        print(f"\n{k} {ar['v'][k]['ad']}")
        for q in o[k]["ne"]:
            print(f"   {q['a']:20} {q['s'][0]} / {q['s'][1]}  {q['h']}")
        for q in o[k]["gun"]:
            print(f"   {q['g']} hisse {q['d']:+.1f} BIST100 {q['x']:+.1f} | " + ", ".join(f"{a} {v:+.1f}" for a, v in q["b"]))
    arastir._kaydet(TASLAK, o)
    print(f"\n{TASLAK} yazıldı: {', '.join(o) or 'sırada hisse kalmadı'}")


def ekle(dosya):
    ar, K, T = arastir._json("arastir.json"), arastir._json(DOSYA), arastir._json(dosya)
    S, kalan = seriler(ar["yer"]), 0
    for k, v in T.items():
        x = kusurlar(k, v, S)
        if x:
            kalan += 1
            print(f"{k} eklenmedi:\n   " + "\n   ".join(x))
            continue
        K["v"][k], K["sira"], K["t"] = v, [a for a in K["sira"] if a != k], v["t"]
        print(k, "eklendi")
    with open(DOSYA, "w", encoding="utf-8") as f:
        json.dump(K, f, ensure_ascii=False, indent=1)
    durum = isle(ar)                                                         # yeni kimliğin sayıları akşamı beklemesin
    arastir._kaydet("arastir.json", ar)
    print("sayılar:", durum)
    if not kalan and os.path.basename(dosya) == TASLAK:
        os.remove(dosya)
    return not kalan


if __name__ == "__main__":
    A = sys.argv[1:]
    if A[:1] == ["sirada"]:
        sirada(int(A[1]) if len(A) > 1 else 5)
    elif A[:1] == ["ekle"] and len(A) == 2:
        sys.exit(0 if ekle(A[1]) else 1)
    elif A[:1] == ["denetle"]:
        sys.exit(0 if denetle() else 1)
    elif A[:1] == ["sayilar"]:
        ar = arastir._json("arastir.json")
        print(isle(ar))
        arastir._kaydet("arastir.json", ar)
    else:
        print(__doc__)
