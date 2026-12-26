# Kural sınavı

Al sat kuralını daha iyi yapabilecek fikirler burada sınanır. Buradaki hiçbir dosya canlı listeyi ya da kararları değiştirmez.

- `motor_sinav.py` geçmiş fiyatları indirir, ölçüleri hesaplar, kuralı gerçekçi emirle geçmişte çalıştırır. Canlı motordan ayrı yazılmıştır.
- `fikirler.py` sınanacak fikirlerin tanımı. Tanım sonuç görülmeden yazılır ve GitHub'a gönderilir.
- `sinav.py` fikirleri mevcut kuralla yan yana sınar; ölçütler dosyanın başında yazılıdır ve değiştirilmez.
- `kontrol.py` 15 günde bir: canlı liste ayrı bir hesapla karşılaştırılır, motorun ve verilerin aksayıp aksamadığına bakılır.
- `gecmis_yenile.py` 15 günde bir: sistem geçmişini baştan hesaplayıp yeni günleri ekler (`gecmis.json`), yanlış çıkan kararları nedenleriyle yazar
  (`yanilgi.json`). Kapanmış aylar sessizce değişmez: tutmazsa eski rakam kalır, değişen işlemler listelenir; `--kabul "neden"` yalnız neden bulununca; `--kural "neden"` yalnız kullanıcının onayıyla kural değişince.
- `gecmis_islem.csv` geçmişteki bütün alış satışların dökümü; geçmiş farklı çıkarsa neden buradan aranır.
- `denetle.py` fikir.json yayımlanabilir mi? (`kontrol.py --denetle`): biçim, uzunluk, silinen ya da elle değiştirilen kayıt.
- Mercek ekranındaki asgari ücret tablosu elle tutulur (`mercek.js`, `MR_ASG`): net ücret ocakta, ara zam olursa temmuzda bir satır eklenir; `kontrol.py` yeni yıl eksikse uyarır.
- `karne.js` Araştır ekranındaki hisse karnesini ve şans oranlarını yeniden hesaplar (`node sinav/karne.js`). `--denetle` «YENİLE» derse satırlar `arastir.js`'e geçirilir; yılda bir, ocakta bakmak yeter.
- Araştır ekranının uzun fiyat dosyaları `seri/` klasöründedir (motor: `arastir.py`); `kontrol.py` dosyaların birbirini tutup tutmadığına bakar.
- Hisse kimliği (`../kimlik.py`, `../kimlik.json`): sayıları motor her akşam yeniler, haber bölümü aşağıdaki tarifle elle eklenir; `kontrol.py` 24 gündür eklenmediyse uyarır.
- Şirket bilançoları (`../sirket.py`): motor her akşam KAP'taki yeni finansal raporları okur (`../sirket_ham.json`), uygulamanın gösterdiği kârı, F/K'yı ve bilanço günlerini hesaplar (`../sirket.json`). `python3 sirket.py denetle` eksik ve tutarsız kaydı yazar, `python3 sirket.py tazele 40` sırada bekleyen raporları okur. KAP dakikada 15-20 istekten sonrasını geri çevirir; aradaki bekleme kısaltılmaz. BIST 100'e giren hissenin raporları kendiliğinden eklenir. Sıradaki bilançonun günü, şirketin «Finansal Takvim» bildiriminden (KAP, sınıf DG) okunur; yoksa geçen yılın aynı dönemine bakan tahmindir. Eski yılların rakamları gerekirse KAP'ın «Kalem Karşılaştırma» ekranı 2016'dan beri veriyor: istek başına en çok 10 şirket ve 2 yıl, bu sınır aşılmaz.
- Kâr şartı (`../bilanco.py`, `../bilanco.json`): 26 Aralık 2026'da kullanıcının onayıyla kurala girdi. Son bilançosunda çeyrek kârı, enflasyon düşülünce, geçen yılın aynı çeyreğinden düşük olan hisse rapordan sonraki 42 işlem akşamı alınmaz, elde varsa ertesi gün satılır. Motor her akşam KAP'taki yeni raporları okur; `python3 bilanco.py` eksiği yazar, `python3 bilanco.py tazele 60` sırada bekleyenleri okur. Geçmişi `kar_gecmis.json` (2010 – 26 Aralık 2026, elle değiştirilmez), sonrası `bilanco.json`. `motor_sinav.eski_kural(V)` bu şarttan önceki kuraldır; parasız denemede «eski» adıyla sürer.
- Bilanço arşivi (`../kalem.py`, `../bilanco_kalem.jsonl`): motor her akşam okuduğu raporların satış, brüt kâr, faaliyet kârı, net kâr, işletme nakdi, borç, stok, özkaynak gibi kalemlerini sona ekler. Uygulama ve al sat kuralı kullanmaz; elle değiştirilmez. 2010–2026 geçmişi, fiyatlar, araştırma notları ve deneme programları kullanıcının gizli `bist-arsiv` deposunda; orada `python3 kur.py` ikisini birleştirir.
- `kural.json` onaylanmış kuralın kaydı; kod bundan ayrılırsa kontrol uyarır.
- `pay.json` hisselerin geçmiş pay adetleri (Yahoo), yalnız piyasa değeri sıralaması için.

Çalıştırma (depo klasöründe, internet gerekir, birkaç dakika sürer):

    pip install -r requirements.txt
    python3 sinav/sinav.py            # bekleyen fikirler, yalnız ekrana
    python3 sinav/sinav.py --yaz      # sonucu fikir.json'a yazar; tanımlar gönderilmiş olmalı
    python3 sinav/gecmis_yenile.py    # sistem geçmişi ve yanılgılar; ardından --denetle
    python3 sinav/kontrol.py          # 15 günlük kontrol

Sonuçlar uygulamada «Fikir defteri» ve «Sistem geçmişi» ekranlarında görünür. Bir fikir sınavı geçse bile önce en az 12 ay parasız denenir;
canlı kural yalnız kullanıcının onayıyla değişir. Yatırım tavsiyesi değildir.

## Hisse kimliği ekleme (ayın 1'inde ve 16'sında beş hisse)

Bütün hisselere aynı tarif uygulanır; ölçüler sonuç görülünce değiştirilmez (tanım: kimlik.py'nin başı).

1. `python3 kimlik.py sirada 5` sıradaki beş hissenin taslağını yazar (`kimlik_taslak.json`): en sert 6 gün, o gün BIST100 ve benzer hisseler, neyle oynadığı. Sayılara dokunulmaz.
2. Her sert gün için haber aranır: «KOD hisse 18 Şubat 2026 düşüş neden», «BIST 100 18 Şubat 2026 kapanış», şirketin bilanço günü. Benzerleri de aynı yönde oynadıysa haber sektörde, oynamadıysa şirkettedir.
   - Bulununca `h: 1`, `n`: tek cümle, kendi sözlerinle; `k`: `[["Kaynak adı", "https://…"]]`, o günü anlatan sayfa. Güvenilir kaynak öncelikli (AA, Reuters, Bloomberg HT, CNBC-e, şirket sayfası).
   - Bulunmazsa `h: 0` ve cümlede «Nedeni bulunamadı» ya da «Güne özel bir neden bulunamadı». Tahmin yazılmaz. Siyasi olaylar yalnız ne olduğuyla, yorumsuz yazılır.
3. `ne`: taslaktaki ölçümlerden anlamlı 3–5 satır kalır; «var» olanların hepsi, herkesin merak ettiği «yok»lar (dolar, petrol) birleştirilerek. Haberle oynuyorsa `{"a": …, "h": "haber", "s": [null, null], "m": …}` eklenir ve kaç günün böyle olduğu listeden sayılarak yazılır. `kim`: şirketin ne iş yaptığı ve hisseyi neyin oynattığı, iki cümle. `bak`: izlenecek 2–4 şey.
4. `python3 kimlik.py ekle kimlik_taslak.json` denetler; «eklenmedi» derse yazdığı kusur düzeltilip yeniden çalıştırılır. Ardından `python3 kimlik.py denetle` ve `python3 sinav/kimlik_ekran.py KOD KOD …` «TAMAM» demeli; ikincisi yeni kimlikleri iki telefon genişliğinde açar ve görüntülerini kaydeder, bir ikisine gözle bakılır.
5. `denetle` «YENİ SERT GÜN» yazarsa o hissenin `gun` listesine aynı biçimde eklenir, en eski gün çıkarılır, `t` bugüne çekilir. «BIST 30'a yeni girmiş» yazarsa kod `sira`nın sonuna eklenir.
6. `kimlik.json` ve `arastir.json` birlikte gönderilir (`git add kimlik.json arastir.json`). Araya motor girip `arastir.json` çakışırsa uzaktaki alınır, `python3 kimlik.py sayilar` çalıştırılıp yeniden gönderilir. `sw.js` sürümü değişmez, dosyalar açılışta internetten istenir.
