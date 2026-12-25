# Kural sınavı

Al sat kuralını daha iyi yapabilecek fikirler burada sınanır. Buradaki hiçbir dosya canlı listeyi ya da kararları değiştirmez.

- `motor_sinav.py` geçmiş fiyatları indirir, ölçüleri hesaplar, kuralı gerçekçi emirle geçmişte çalıştırır. Canlı motordan ayrı yazılmıştır.
- `fikirler.py` sınanacak fikirlerin tanımı. Tanım sonuç görülmeden yazılır ve GitHub'a gönderilir.
- `sinav.py` fikirleri mevcut kuralla yan yana sınar; ölçütler dosyanın başında yazılıdır ve değiştirilmez.
- `kontrol.py` 15 günde bir: canlı liste ayrı bir hesapla karşılaştırılır, motorun ve verilerin aksayıp aksamadığına bakılır.
- `gecmis_yenile.py` 15 günde bir: sistem geçmişini baştan hesaplayıp yeni günleri ekler (`gecmis.json`), yanlış çıkan kararları nedenleriyle yazar
  (`yanilgi.json`). Kapanmış aylar sessizce değişmez: tutmazsa eski rakam kalır, değişen işlemler listelenir; `--kabul "neden"` yalnız neden bulununca.
- `gecmis_islem.csv` geçmişteki bütün alış satışların dökümü; geçmiş farklı çıkarsa neden buradan aranır.
- `denetle.py` fikir.json yayımlanabilir mi? (`kontrol.py --denetle`): biçim, uzunluk, silinen ya da elle değiştirilen kayıt.
- Mercek ekranındaki asgari ücret tablosu elle tutulur (`mercek.js`, `MR_ASG`): net ücret ocakta, ara zam olursa temmuzda bir satır eklenir; `kontrol.py` yeni yıl eksikse uyarır.
- `karne.js` Araştır ekranındaki hisse karnesini ve şans oranlarını yeniden hesaplar (`node sinav/karne.js`). `--denetle` «YENİLE» derse satırlar `arastir.js`'e geçirilir; yılda bir, ocakta bakmak yeter.
- Araştır ekranının uzun fiyat dosyaları `seri/` klasöründedir (motor: `arastir.py`); `kontrol.py` dosyaların birbirini tutup tutmadığına bakar.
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
