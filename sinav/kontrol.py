"""15 günlük kontrol: sistem düzgün çalışıyor mu? Sonucu fikir.json → kontrol bölümüne yazar, uygulamada «Fikir defteri › Kontrol»de görünür.

  python3 sinav/kontrol.py              bütün otomatik kontroller (canlı listeyi ayrı bir hesapla karşılaştırır, 1-2 dakika)
  python3 sinav/kontrol.py --denetle    fikir.json yayımlanabilir mi? (biçim, uzunluk, silinen ya da elle değiştirilen kayıt)

Her satır: [anahtar, ad, durum, açıklama] ve isteğe bağlı kaynak. Durum: 0 iyi, 1 dikkat, 2 sorun. «vergi» ve «borsa» satırlarını taramayı
yapan yazar; bu betik onları korur, 20 günden eskiyse «bakılmadı» diye işaretler. Hiçbir ayarı ve listeyi değiştirmez."""
import json
import os
import re
import subprocess
import sys
import urllib.request
import warnings
from datetime import date, datetime, timedelta

import numpy as np
import pandas as pd

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import motor_sinav as M  # noqa: E402

warnings.filterwarnings("ignore")
DEFTER, KURAL = os.path.join(M.DEPO, "fikir.json"), os.path.join(M.BURASI, "kural.json")
SITE = "https://emre997.github.io/bist-momentum/"
ELLE = {"vergi": "Vergi ve komisyon", "borsa": "Borsa kuralları"}
AYLAR = "Ocak Şubat Mart Nisan Mayıs Haziran Temmuz Ağustos Eylül Ekim Kasım Aralık".split()


def tr(g, yil=False):
    g = date.fromisoformat(g) if isinstance(g, str) else g
    return f"{g.day} {AYLAR[g.month - 1]}" + (f" {g.year}" if yil else "")


def metin(ad):
    with open(os.path.join(M.DEPO, ad), encoding="utf-8") as f:
        return f.read()


def git(*a):
    return subprocess.run(["git", "-C", M.DEPO, *a], capture_output=True, text=True).stdout


def tatiller():
    s = metin("motor.py")
    return set(re.findall(r'"(\d{4}-\d\d-\d\d)"', s[s.index("TATILLER = {"):s.index("}", s.index("TATILLER = {"))]))


def is_gunleri(a, b):
    T = tatiller()
    return [d.date().isoformat() for d in pd.bdate_range(a, b) if d.date().isoformat() not in T]


# ---------------------------------------------------------------- otomatik kontroller
def k_motor(D, gun=15):
    """Son 15 günde her iş gününün verisi geldi mi?"""
    L = git("log", f"--since={gun + 4} days ago", "--format=%cI", "--", "data.json").split()
    geldi = {(datetime.fromisoformat(x) + timedelta(hours=3 - datetime.fromisoformat(x).utcoffset().total_seconds() / 3600)) for x in L}
    son, ilk = date.fromisoformat(D["dataDate"]), git("log", "--reverse", "--format=%cs", "--", "data.json").split()[0]
    G = [g for g in is_gunleri(son - timedelta(days=gun), son) if g > ilk]                      # motor kurulmadan önceki günler sayılmaz
    if not G:
        return 1, "Çalışma kaydı okunamadı (depo eksik kopyalanmış olabilir)."
    eksik = [g for g in G if not any(x.date().isoformat() == g and x.hour >= 18 or x.date().isoformat() == (date.fromisoformat(g) + timedelta(days=1)).isoformat() for x in geldi)]
    bekle = is_gunleri(son + timedelta(days=1), date.today() - timedelta(days=1))
    if bekle:
        return 2, f"Son veri {tr(son)} gününden; {len(bekle)} iş günüdür yenisi gelmiyor."
    if eksik or D["health"].get("missingDays"):
        return 1, f"Son {len(G)} iş gününün {len(eksik or D['health']['missingDays'])} tanesinde veri zamanında gelmedi, sonradan tamamlandı."
    return 0, f"Son {len(G)} iş gününün hepsinde veri akşam geldi."


def mercek_eksik(t=None):
    """Mercek ekranının elle tutulan tek tablosu (mercek.js, MR_ASG: net asgari ücret) ve haftalık banka verisi güncel mi? Sorun varsa cümlesi, yoksa None."""
    t = t or date.today()
    yil, P = t.year + (t.month == 12 and t.day >= 28), json.loads(metin("mercek.json")).get("para") or {}
    if f"['{yil}-01'," not in metin("mercek.js"):
        return f"Mercek'teki asgari ücret tablosuna {yil} eklenmeli."
    return f"Merkez Bankası'nın haftalık banka verisi {tr(P['t'])} haftasında kalmış." if P.get("t") and (t - date.fromisoformat(P["t"])).days > 24 else None


def arastir_eksik(D):
    """Araştır ekranının dosyaları birbirini tutuyor mu? (kartların günü, fiyat dosyalarının günü, her hissenin kendi dosyası) Sorun varsa cümlesi, yoksa None."""
    A, T, S = (json.loads(metin(x)) for x in ("arastir.json", "seri/000.json", "seri/son.json"))
    if A["t"] < D["dataDate"]:
        return f"Araştır kartları {tr(A['t'])} gününde kalmış."
    if S["e"] != T["e"] or (S["g"] or [T["e"]])[-1] != A["t"]:
        return "Araştır'ın fiyat dosyaları kartlarla aynı günde değil."
    yok = [k for k, v in A["v"].items() if v.get("b") and k not in A["yer"]] + [k for k, n in A["yer"].items() if json.loads(metin(f"seri/{n:03d}.json")).get("k") != k]
    return f"Araştır'da {len(yok)} hissenin fiyat dosyası eksik: {', '.join(yok[:4])}." if yok else None


def kimlik_eksik():
    """Hisse kimliklerinin elle araştırılan bölümü (kimlik.json) duruyor mu, sıradakiler zamanında ekleniyor mu? Sorun varsa cümlesi, yoksa None."""
    A, K = json.loads(metin("arastir.json")), json.loads(metin("kimlik.json"))
    yok = [k for k in K["v"] if k in A["v"] and "p" not in (A["v"][k].get("k") or {})]
    if yok:
        return f"Hisse kimliğinin sayıları eksik: {', '.join(yok[:4])}."
    b30 = [k for k, v in A["v"].items() if v.get("b") == 30 and k not in K["v"]]
    return f"Hisse kimliklerine {tr(K['t'])} gününden beri yenisi eklenmedi, {len(b30)} hisse bekliyor." if b30 and (date.today() - date.fromisoformat(K["t"])).days > 24 else None


def sirket_eksik():
    """Şirket bilançoları (sirket.json) her akşam yenileniyor mu, son günü geçen rapor okunmuş mu? Sorun varsa cümlesi, yoksa None."""
    A, X, H = (json.loads(metin(y)) for y in ("arastir.json", "sirket.json", "sirket_ham.json"))
    b30 = [k for k, v in A["v"].items() if v.get("b") == 30]
    yok = [k for k in b30 if k not in X["v"]]
    if yok:
        return f"Hisse kartında {len(yok)} şirketin bilançosu yok: {', '.join(yok[:4])}."
    if X["t"] != A["t"]:
        return "Şirket oranları kartlardaki fiyatla aynı günde değil."
    sinir = str(date.today() - timedelta(days=4))
    gec = [k for k in b30 if X["v"][k]["s"][2] and X["v"][k]["s"][2] < sinir]
    if gec:
        return f"{len(gec)} şirketin yeni bilançosu okunamadı: {', '.join(gec[:4])}."
    return f"KAP'tan {len(H['kuyruk'])} rapor okunmayı bekliyor." if len(H["kuyruk"]) > 60 else None


def bilanco_eksik():
    """Kâr şartının verisi (bilanco.json) yenileniyor mu, bekleyen rapor birikti mi? Sorun varsa cümlesi, yoksa None."""
    H = json.loads(metin("bilanco.json"))
    if not H["alindi"] or (date.today() - date.fromisoformat(H["alindi"])).days > 4:
        return f"Kâr şartının bilançoları {tr(H['alindi'])} gününden beri yenilenemedi."
    esk = [q for q in H["kuyruk"] if (date.today() - date.fromisoformat(q[2][:10])).days > 6]
    return f"Kâr şartı için {len(esk)} bilanço altı günden uzun süredir okunmayı bekliyor." if len(esk) > 60 else None


def k_kaynak(D):
    S = D["health"]["sources"]
    bozuk = [k for k, v in S.items() if isinstance(v, dict) and v.get("ok") is False]
    if bozuk:
        return 2 if len(bozuk) > 3 else 1, f"{len(bozuk)} kaynak son akşam alınamadı: {', '.join(bozuk[:4])}."
    eksik = bilanco_eksik() or mercek_eksik() or arastir_eksik(D) or kimlik_eksik() or sirket_eksik()
    return (1, eksik) if eksik else (0, f"{len(S)} veri kaynağının hepsi çalışıyor.")


def son_gun_tamamla(H, g):
    """Yahoo bir önceki günün satırını sabah boş döndürür, ancak gün içinde doldurur. Eksik kapanışlar motorun o akşam yazdığı kayıttan
    (sonfiyat.json) tamamlanır; işlem tutarı bir önceki günkü sayılır. Kaç hissenin tamamlandığını döndürür."""
    K, C, gun = M.oku("sonfiyat.json"), H["C"], g.date().isoformat()
    if gun not in K["g"] or not len(C) or C.index[-1] > g:
        return 0
    q, once = K["g"].index(gun), C.index[C.index < g][-1]
    if g not in C.index:
        for a in "OHLCV":
            H[a].loc[g] = np.nan
    n = 0
    for k, v in K["c"].items():
        if k in C.columns and pd.isna(H["C"].at[g, k]) and pd.notna(H["C"].at[once, k]) and q < len(v) and v[q]:
            H["C"].at[g, k], H["V"].at[g, k], n = float(v[q]), H["V"].at[once, k], n + 1
    return n


def k_liste(D, H=None):
    """Canlı listeyi, ayrı yazılmış bir programla ve yeniden indirilen fiyatlarla baştan hesaplar."""
    g, yok = pd.Timestamp(D["list"]["date"]), ((1, "Fiyatların hepsi yeniden indirilemedi, bu kez karşılaştırılamadı."), (1, "Aynı nedenle bu kez karşılaştırılamadı."))
    canli = [s["code"] for s in D["list"]["ranked"] if s["beats"] is not False and s.get("td", 0) < D["config"]["tedbirMinLevel"]][:10]
    try:                                                                                       # eksik indirme «sorun» sayılmaz, «bakılamadı» yazar
        if H is None:
            H = M.ham_indir((g - pd.Timedelta(days=1000)).date().isoformat(), (g + pd.Timedelta(days=1)).date().isoformat())
            H["usd"], H["ons"] = M.tek("TRY=X", "2005-01-03"), M.tek("GC=F", "2004-01-02")
            n = son_gun_tamamla(H, g)
            if n:
                print(f"Yahoo'da {tr(D['list']['date'])} gününün satırı eksikti; {n} hissenin kapanışı motorun kaydından alındı")
        son = H["C"].loc[:g].iloc[-1].dropna()
        if len(son) < 0.97 * len(set(M.oku("semboller.json"))) or not set(canli) <= set(son.index):
            print("eksik indirme:", len(son), "hisse")
            return yok
        V = M.kur(H, H["C"].index[0].date().isoformat(), tam=False)
    except Exception as e:
        print("indirme hatası:", type(e).__name__, str(e)[:160])
        return yok
    if g not in V.cal:
        return (1, "Yeniden indirilen fiyatlarda listenin günü yok; karşılaştırılamadı."), yok[1]
    i = V.cal.get_loc(g)
    A = M.oku("hisse_adet.json")
    pd_ = pd.Series({k: V.C[k].iloc[i] * A[k]["n"] for k in V.kod if k in A}).rank(ascending=False)
    sg, td, mn = D["config"]["segments"], D.get("tedbir", {}), D["config"]["tedbirMinLevel"]
    ok = [k for q, k in enumerate(V.kod) if V.EL[i, q] or (V.HS.iat[i, q] <= 200 and V.GECERLI[i, q] and V.PPF_USTU[i, q] and V.SINIRDA.iat[i, q] < 2 and V.EMA9.iat[i, q] > V.EMA21.iat[i, q] and V.C.iat[i, q] > V.SMA200.iat[i, q] and not V.KAR[i, q])]
    ok = [k for k in ok if not pd_.get(k, 1) > 300 and (D["stocks"].get(k) or {}).get("pz") in sg and (td.get(k) or {}).get("lv", 0) < mn]
    benim = sorted(ok, key=lambda k: -V.MOM[k].iloc[i])[:10]
    ortak = len(set(benim) & set(canli))
    print("canlı", canli, "\nayrı ", benim, "| 12-1:", [round(V.MOM[k].iloc[i] * 100, 1) for k in benim])
    if benim == canli:
        r1 = (0, f"Ayrı yazılmış bir hesap aynı {len(canli)} hisseyi aynı sırada buldu." if canli else "Ayrı hesapta da şartları sağlayan hisse yok.")
    elif ortak >= max(len(canli), len(benim)) - 1:
        r1 = (0 if ortak == len(canli) == len(benim) else 1, f"Ayrı hesap {len(canli)} hissenin {ortak} tanesinde aynı. Fark: {', '.join(sorted(set(benim) ^ set(canli))) or 'yalnız sıra'}.")
    else:
        r1 = (2, f"Ayrı hesap farklı sonuç verdi: {len(canli)} hissenin yalnız {ortak} tanesi aynı.")
    guclu, kg = bool(V.MK[i]), V.cal.searchsorted(pd.Timestamp(D["gold"]["decision"]["date"]), side="right") - 1
    yer = "ALTIN" if V.b["w0"][kg] > 0.5 else "PPF"
    can = (bool(D["market"]["ok"]), D["gold"]["decision"]["pick"])
    fark = abs(V.xu.iloc[i] / V.XU200.iloc[i] - 1) * 100
    print("borsa canlı", can[0], "ayrı", guclu, "ortalamaya uzaklık %", round(fark, 1), "| boştaki para canlı", can[1], "ayrı", yer)
    if (guclu, yer) == can:
        r2 = (0, f"Borsa ölçütü ({'güçlü' if guclu else 'zayıf'}) ve boştaki paranın yeri ({'altın' if yer == 'ALTIN' else 'PPF'}) ayrı hesapla aynı.")
    else:
        r2 = (2, "Borsa ölçütü ya da PPF–altın seçimi ayrı hesapla tutmuyor.")
    return r1, r2


def kural_imza():
    s, g = metin("motor.py"), metin("golge.py")
    sab = {k: re.search(rf"^{k} = ([^\n#]+)", s, re.M).group(1).strip() for k in ("HISSE_SAYISI", "TAVAN_ESIK", "TAVAN_PENCERE", "TAVAN_EN_FAZLA")}
    sab["KURALLAR"] = re.sub(r"\s+", " ", g[g.index("KURALLAR = {"):g.index("\n}", g.index("KURALLAR = {")) + 2])
    sab["KAT_SINIR"] = re.search(r"^KAT_SINIR = ([^\n#]+)", g, re.M).group(1).strip()
    for ad in ("liste_hesapla", "bosta_secim", "reel_faiz_hesapla", "limit_fiyat"):    # kuralın kendisi: işlev metni (açıklama satırları hariç)
        b = s.index(f"def {ad}(")
        e = min(x for x in (s.find("\ndef ", b + 1), s.find("\n# ------", b + 1), len(s)) if x > 0)
        sab[ad] = re.sub(r"\s+", " ", re.sub(r"#[^\n]*", "", s[b:e])).strip()
    b = metin("bilanco.py")                                                              # kâr şartı: süresi ve tanımı
    sab["SURE"] = re.search(r"^SURE = ([^\n#]+)", b, re.M).group(1).strip()
    for ad in ("ceyrek", "durum"):
        i = b.index(f"def {ad}(")
        sab[f"kâr {ad}"] = re.sub(r"\s+", " ", re.sub(r"#[^\n]*", "", b[i:b.index("\ndef ", i + 1)])).strip()
    C = json.loads(metin("config.json"))
    sab.update({f"ayar {k}": json.dumps(C[k]) for k in ("universeTurnover", "universeMcap", "segments", "tedbirMinLevel", "capPct", "trimToPct", "sellLimitPct", "idleMarginPts", "karRule")})
    return sab


def k_kural():
    simdi = kural_imza()
    if not os.path.exists(KURAL):
        with open(KURAL, "w", encoding="utf-8") as f:
            json.dump({"t": date.today().isoformat(), "not": "Onaylanmış kuralın kaydı. Kural kullanıcının onayıyla değişince bu dosya silinip kontrol.py yeniden çalıştırılır.", "imza": simdi}, f, ensure_ascii=False, indent=1)
    with open(KURAL, encoding="utf-8") as f:
        E = json.load(f)
    fark = [k for k in simdi if E["imza"].get(k) != simdi[k]]
    return (2, f"Onaysız değişiklik var: {', '.join(fark)[:80]}.") if fark else (0, f"{tr(E['t'], True)} gününden beri değişmedi.")


def k_gecmis():
    """Sistem geçmişi son yenilemede baştan hesaplanınca yayımlananla aynı çıktı mı? Hesabı sinav/gecmis_yenile.py yapar, burada yalnız sonucu okunur."""
    S = json.loads(metin("gecmis.json")).get("saglama")
    if not S:
        return 1, "Sistem geçmişi henüz baştan hesaplanmadı."
    if (date.today() - date.fromisoformat(S["t"])).days > 20:
        return 1, f"Son yenileme {tr(S['t'])} gününden; bu kez yenilenemedi."
    return S["s"], S["m"] if len(S["m"]) <= 170 else S["m"][:169].rsplit(" ", 1)[0] + "…"


def altin_saglama(D, gun=60):
    """Altın kuralı denemesi: günlük kayıttaki durumlar, yeniden inen fiyatlarla ayrı yazılmış düz bir hesapla aynı mı? Sorun varsa cümlesi, yoksa None."""
    L = json.loads(metin("altin_kural.json"))["gun"]
    G = sorted(L)
    if (date.fromisoformat(D["dataDate"]) - date.fromisoformat(G[-1])).days > 5:
        return f"Altın denemesinin kaydı {tr(G[-1])} gününde kalmış."
    try:
        import yfinance as yf
        F = {}
        for t in ("GC=F", "TRY=X", "^TNX"):
            x = yf.download(t, period="5y", auto_adjust=True, progress=False)["Close"]
            x = (x.iloc[:, 0] if hasattr(x, "columns") else x).dropna()
            F[t] = {d.date().isoformat(): float(v) for d, v in x.items() if d.weekday() < 5}
        P, bas = D["ppf"]["idx"]["v"], date.fromisoformat(D["ppf"]["idx"]["from"])
        g = [x for x in sorted(F["GC=F"]) if x <= G[-1]]
        son = lambda t, x: F[t][max(y for y in F[t] if y <= x)]
        ons, usd, faiz = [F["GC=F"][x] for x in g], [son("TRY=X", x) for x in g], [son("^TNX", x) for x in g]
        ppf = [1 + (P[max(0, min(len(P) - 1, (date.fromisoformat(x) - bas).days))] - 1) * 0.825 for x in g]
    except Exception as e:
        print("Altın sağlaması yapılamadı:", type(e).__name__, e)
        return None
    K, ort = [x for x in G if x in g][-gun:], lambda i, n: sum(ons[i - n + 1:i + 1]) / n
    durum, ayri = {h: L[K[0]][5 + j] for j, h in enumerate(("g", "gf", "o", "of"))}, 0
    for x in K[1:]:
        i = g.index(x)
        tr_, fz = ort(i, 75) > ort(i, 250), faiz[i] < faiz[i - 126]
        dl = usd[i] / ppf[i] > usd[i - 189] / ppf[i - 189]
        for h, sart in (("g", tr_ or dl), ("gf", tr_ or dl or fz), ("o", tr_), ("of", tr_ or fz)):
            durum[h] = int(sart and (durum[h] or ons[i] < ort(i, 75)))
        ayri += [durum[h] for h in ("g", "gf", "o", "of")] != L[x][5:9]
    return f"Altın kuralı son {len(K) - 1} günün {ayri} tanesinde ayrı hesapla tutmadı." if ayri > 2 else None


def k_deneme(D):
    S = D.get("shadow") or {}
    if S.get("error"):
        return 1, "Parasız denemenin hesabı son akşam yapılamadı."
    altin = altin_saglama(D)
    if altin:
        return 1, altin
    if not S.get("started"):
        return (2, "Başlangıç günü geçti ama deneme başlamadı.") if D["dataDate"] > S["start"] else (0, f"{tr(S['start'])} akşamı başlıyor.")
    K = json.loads(metin("golge_durum.json"))["kural"]
    G = [g for g in is_gunleri(S["start"], D["dataDate"])]
    eksik = {k: [g for g in G if g not in v["deger"]] for k, v in K.items()}
    n = max(map(len, eksik.values()))
    return (1, f"{n} iş gününün kaydı eksik.") if n else (0, f"{len(K)} hisse denemesi ve altın denemesi {len(G)} iş günüdür aksamadan yürüyor.")


def k_canli(D):
    try:
        al = lambda ad: urllib.request.urlopen(urllib.request.Request(f"{SITE}{ad}?t={int(datetime.now().timestamp())}", headers={"User-Agent": "Mozilla/5.0"}), timeout=40).read().decode("utf-8")
        U = json.loads(al("data.json"))
        s = lambda x: re.search(r"SURUM = '([^']+)'", x).group(1)
        a, b = s(al("sw.js")), s(git("show", "origin/main:sw.js") or metin("sw.js"))
    except Exception as e:
        return 1, f"Yayındaki adres okunamadı ({type(e).__name__})."
    if a != b or U["dataDate"] < D["dataDate"]:
        return 1, f"Yayındaki sürüm geride: {a}, veri {U['dataDate']}."
    return 0, f"Telefonuna gelen sürüm ({a.replace('bm-v', '')}) ve veri güncel."


AD = {"motor": "Akşam çalışmaları", "kaynak": "Veri kaynakları", "liste": "Hisse listesi", "karar": "Borsa ve altın kararı", "kural": "Al sat kuralı",
      "gecmis": "Sistem geçmişi", "deneme": "Parasız deneme", "canli": "Yayındaki uygulama", **ELLE}


def calistir(ham=None):
    with open(DEFTER, encoding="utf-8") as f:
        F = json.load(f)
    D, bugun = M.oku("data.json"), date.today()
    eski = {x["k"]: x for x in (F.get("kontrol") or {}).get("L", [])}
    r1, r2 = k_liste(D, ham)
    S = {"motor": k_motor(D), "kaynak": k_kaynak(D), "liste": r1, "karar": r2, "kural": k_kural(), "gecmis": k_gecmis(), "deneme": k_deneme(D), "canli": k_canli(D)}
    L = [{"k": k, "ad": AD[k], "s": s, "m": m} for k, (s, m) in S.items()]
    for k in ELLE:
        x = dict(eski.get(k) or {"k": k, "ad": AD[k], "s": 1, "m": "Henüz bakılmadı.", "t": "2026-01-01"})
        if (bugun - date.fromisoformat(x["t"])).days > 20:
            x["s"], x["m"] = 1, "Bu kontrolde bakılmadı."
        L.append(x)
    F["kontrol"] = {"t": bugun.isoformat(), "L": L}
    F["kontrolGec"] = ([x for x in F.get("kontrolGec", []) if x[0] != bugun.isoformat()] + [[bugun.isoformat(), sum(x["s"] == 2 for x in L), sum(x["s"] == 1 for x in L)]])[-24:]
    F["t"] = bugun.isoformat()
    with open(DEFTER, "w", encoding="utf-8") as f:
        json.dump(F, f, ensure_ascii=False, indent=1)
        f.write("\n")
    for x in L:
        print(["iyi   ", "DİKKAT", "SORUN "][x["s"]], x["ad"], "-", x["m"])


if __name__ == "__main__":
    if "--denetle" in sys.argv:
        import denetle
        sys.exit(denetle.main())
    calistir()
