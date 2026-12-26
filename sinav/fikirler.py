"""Sınanacak fikirler. Her fikir küçük bir işlevdir: işlev(V, ayar) → Kural.

KURAL 1  Tanım, sonuç görülmeden yazılır ve GitHub'a gönderilir; sinav.py --yaz gönderilmemiş tanımla çalışmaz.
KURAL 2  Ana ayar baştan seçilir. Komşular «bir tık aşağısı ve yukarısı»dır; sonuç iyi çıkan komşu sonradan ana ayar yapılmaz.
KURAL 3  Sınanmış bir fikrin tanımı değiştirilmez; değişmesi gerekiyorsa yeni adla yeni fikir olarak yazılır.

V'deki ölçüler motor_sinav.kur() içinde; hepsi [gün, hisse] dizisi ve o günün kapanışında bilinen veri. Kural'ın alanları (EL, SKOR, EX,
PAY, LIM, ALINAMAZ, PARCA, DILIM, aksam…) aynı dosyadaki Kural sınıfında."""
import numpy as np
import pandas as pd

from motor_sinav import FON_GIDER, STOPAJ, YER_DEGIS, Kural, eski_kural, kar_geriledi

FIKIR = {}                                                        # kimlik → (işlev, ana ayar, komşular)


def fikir(kimlik, ana, *komsu):
    def kaydet(f):
        FIKIR[kimlik] = (f, ana, komsu)
        return f
    return kaydet


def _puan(x, icinde):
    """O gün 'icinde' olan hisseler arasında standart puan (ortalama 0, sapma 1)."""
    x = np.where(icinde, x, np.nan)
    with np.errstate(all="ignore"):
        o, s = np.nanmean(x, axis=1, keepdims=True), np.nanstd(x, axis=1, keepdims=True)
        return (x - o) / np.where(s > 0, s, np.nan)


# ---------------------------------------------------------------- denetim: sonucu bilinen kural, programın bozulmadığını gösterir
def kat3(V, a=3.0):
    """3 kat önlemi, kâr şartından önceki kuralla: son bir yılda (son ay hariç) BIST100'e göre 3 kattan fazla değerlenen hisse alınmaz."""
    K = eski_kural(V)
    endeks = (V.xu.shift(21) / V.xu.shift(252)).values[:, None]
    with np.errstate(invalid="ignore"):
        K.EL = V.EL0 & ~((1 + V.MOM.values) / endeks > a)
    return K


# ---------------------------------------------------------------- 1. tur, 24 Aralık 2026
@fikir("taban-sat", 1.0, 0.85, 0.70)
def taban_sat(V, a):
    """Tabanda kapanan hisse, satış işareti beklenmeden ertesi gün satılır. a: günlük fiyat sınırının kaçta kaçı."""
    K = Kural(V)
    K.EX = V.EX | (np.nan_to_num(V.RT) <= -V.ESIK * a)
    return K


@fikir("temiz-60", 60, 40, 90)
def temiz(V, a):
    """Son a günde hiç tavan ya da taban günü olmasın (şimdi 60 günde en çok 1)."""
    K = Kural(V)
    gun = (V.C.pct_change(fill_method=None).abs() >= 0.095).astype(float).rolling(a, min_periods=min(40, a)).sum()
    K.EL = V.EL & np.asarray(gun < 1)
    return K


@fikir("kovalama", 0.05, 0.03, 0.07)
def kovalama(V, a):
    """Alış günü a'dan çok yükselen hisse alınmaz; parası bir sonraki karar gününe kadar bekler."""
    K = Kural(V)
    K.ALINAMAZ = V.ALINAMAZ | (np.nan_to_num(V.RT) > a)
    return K


@fikir("iki-gun", 2, 3)
def iki_gun(V, a):
    """Alış a güne eşit bölünür."""
    K = Kural(V)
    K.PARCA = a
    return K


@fikir("az-islem-yarim", 100, 75, 125)
def az_islem_yarim(V, a):
    """İşlem tutarında a. sıradan sonraki hisseye yarım pay (%5)."""
    K = Kural(V)
    K.PAY = np.where(V.HS.values > a, 0.5, 1.0)
    return K


@fikir("acilista-sat", 1.0, 0.5)
def acilista_sat(V, a):
    """Satışın a kadarı ertesi gün açılış fiyatından; açılış tabandaysa ya da açılış verisi yoksa şimdiki yol."""
    K = Kural(V)
    ac = np.isfinite(V.ACILIS) & (V.ACILIS > -V.ESIK)
    K.LIM = np.where(ac, a * np.clip(np.nan_to_num(V.ACILIS), -V.SINIR, V.SINIR) + (1 - a) * V.LIM, V.LIM)
    K.SATILAMAZ = V.SATILAMAZ & ~ac if a == 1 else V.SATILAMAZ
    return K


@fikir("uc-parca", 3, 2, 4)
def uc_parca(V, a):
    """Para a eşit parçaya bölünür; her parçanın karar günü ayın başka bir gününe denk gelir."""
    K = Kural(V)
    K.DILIM = tuple(round(22 * i / a) for i in range(a))
    return K


@fikir("oynak-ceza", 0.5, 0.25, 1.0)
def oynak_ceza(V, a):
    """Sıralama puanı: 12-1 getirinin standart puanı eksi a × son 252 günün oynaklığının standart puanı."""
    K = Kural(V)
    ic = V.EVREN & V.GECERLI
    oy = V.C.pct_change(fill_method=None).rolling(252, min_periods=200).std().values
    s = _puan(V.MOM.values, ic) - a * np.nan_to_num(_puan(oy, ic))
    K.SKOR = np.where(np.isfinite(s), s, -np.inf)
    return K


@fikir("ppf-20", 0.20, 0.10, 0.30)
def ppf_20(V, a):
    """Hissenin 12-1 getirisi PPF'yi en az a kadar geçsin (şimdi yalnız geçmesi yeter)."""
    K = Kural(V)
    with np.errstate(invalid="ignore"):
        K.EL = V.EL & (V.MOM.values > V.b["pp121"][:, None] + a)
    return K


@fikir("kademeli", 10, 5, 15)
def kademeli(V, a):
    """Önce yarım pay alınır; a iş günü sonra hisse hâlâ alınabilir durumdaysa öbür yarısı da alınır."""
    K = Kural(V)
    K.KADEME = a
    return K


# ---------------------------------------------------------------- 2. tur için bekleyenler (24 Aralık 2026'da, 1. turdan sonra yazıldı)
@fikir("toplu-taban", 0.05, 0.03, 0.08)
def toplu_taban(V, a):
    """Son 5 günün birinde ilk 200 hissenin a kadarı tabanda kapandıysa yeni hisse alınmaz; parası bir sonraki karar gününe kadar bekler."""
    K = Kural(V)
    ilk = V.HS.values <= 200
    pay = ((np.nan_to_num(V.RT) <= -V.ESIK) & ilk).sum(1) / np.maximum(1, ilk.sum(1))
    son5 = pd.Series(pay).rolling(5, min_periods=1).max().values
    K.ALINAMAZ = V.ALINAMAZ | np.r_[False, son5[:-1] >= a][:, None]
    return K


# ---------------------------------------------------------------- boştaki para (25 Aralık 2026; ön denemesi görüldü: EK 60 S1, yılda +1,1 puan, yalnız K6 eksik)
@fikir("sicrama", (10, 0.20), (7, 0.20), (12, 0.20), (10, 0.15), (10, 0.25))
def sicrama(V, a):
    """Boştaki para altındayken gram altın a[0] iş gününde a[1]'den çok artmışsa para PPF'de bekler; artış sınırın altına inince altına döner."""
    K = Kural(V)
    gram = pd.Series(np.cumprod(1 + V.b["altin"] / (1 - STOPAJ) + FON_GIDER / 252))                 # fon getirisinden altının kendi fiyatına
    w = np.where((gram / gram.shift(a[0]) - 1).values > a[1], 0.0, V.b["w0"])                       # akşam istenen altın payı
    w = pd.Series(w).shift(2).fillna(0.0)                                                           # işlem ertesi gün, getiri ondan sonraki günden
    K.rc = ((1 - w) * V.b["ppf"] + w * V.b["altin"] - w.diff().abs().fillna(0) * YER_DEGIS).values
    return K


# ---------------------------------------------------------------- şirketin kârı (26 Aralık 2026; ön denemeleri görüldü: 113 çeşidin en iyisi, 2010'dan beri KAP raporlarıyla)
@fikir("kar-60", 42, 31, 53)
def kar60(V, a):
    """Son bilançosunda çeyrek kârı (enflasyon düşülünce) geçen yılın aynı çeyreğinden düşük olan hisse, rapordan sonraki a işlem akşamı alınmaz; elde varsa satılır."""
    K, k = Kural(V), kar_geriledi(V.cal, V.kod, a)
    K.EL, K.EX = V.EL0 & ~k, V.EX0 | k                                                              # EL0, EX0: bu şart kurala girmeden önceki kural
    return K
