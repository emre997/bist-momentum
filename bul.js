/* Nerede ne var? Her ekranın sağ üstündeki büyüteç: önce uygulamanın haritası, yazınca bölüm, soru ve terim araması.
   Bir ekrana kart eklenince BUL listesine de bir satır yazılır. Son yüklenen dosyadır; hiçbir hesap yapmaz, yalnız doğru yeri açar. */
'use strict';

/* harita: [ekran, [[ad, bağlantı ya da pencere, içinde ne var]]] */
const BUL_HARITA = [
  ['Bugün', [['Karar ve özet', '#bugun', 'emirler, kriz uyarısı, paran, piyasa, takip']]],
  ['Piyasa', [['Nabız', '#liste/nabiz', 'borsa, Türkiye’nin düzeni, krizler'], ['Öngörü', '#liste/ongoru', 'İvme’nin hesabı, fiyat aralıkları, uzmanların tahmini'], ['Grafikler', '#liste/bist', 'BIST100, düşüş, sektörler'], ['Hisseler', '#liste/hisse', 'hisse listesi, parasız deneme']]],
  ['Altın ve PPF', [['Karar', '#altin/karar', 'altın mı PPF mi, sendeki tutar, altını neyle alayım'], ['Nabız', '#altin/nabiz', 'altında önümüzdeki dönem ve göstergeler'], ['Dolar', '#altin/dolar', 'dolar için iki yol, sıçrama riski'], ['Geçmiş', '#altin/gecmis', 'gram altın grafiği, benzer dönemler']]],
  ['Kıyas', [['Getiri', '#kiyas/getiri', 'hangisi alım gücünü korudu, sistem nerede duruyor, yıl yıl kim kazandı'], ['Risk', '#kiyas/risk', 'ne sıklıkla kazandırdı, en kötüsü, kim kimi korur'], ['Birikim', '#kiyas/birikim', 'her ay koysaydın'], ['Evim', '#kiyas/evim', 'alsam mı, fiyatlar, benim evim, kira'], ['Senaryo', '#kiyas/ihtimal', 'ihtimal, hesapla, kriz provası']]],
  ['Portföy', [['Varlıklar', '#portfoy/varlik', 'hisselerin, boştaki para'], ['Kazanç', '#portfoy/kazanc', 'kârın nereden geldi, aylık getiri, kapanan pozisyonlar'], ['Bütçe', '#portfoy/butce', 'hane bütçen, artan para nereye']]],
  ['Öbür ekranlar', [['Kriz nöbeti', '#kriz/durum', 'durum, hazırlık, karne'], ['Fikir defteri', '#fikir/fikirler', 'kuralı iyileştirecek fikirler, sınav sonuçları, 15 günlük kontrol'], ['Öğren', '#ogren/zincir', 'zincir, geçmiş, tahmin, doğru mu?'], ['Rapor', '#rapor/ay', 'ayın ve yılın özeti'], ['Karnem', 'karne', 'kazandırıyor mu, kurala uyuyor muyum'], ['Sistem geçmişi', '#gecmis/getiri', 'getirisi, yanlış kararları, tutmayan tahminler, düzeltmeler ve nedenleri'], ['Sistem durumu', 'saglik', 'veri kaynakları ve yıllık bakım'], ['Takvim', 'takvim', 'karar günlerini takvimime ekle'], ['Sözlük', 'sozluk', 'terimlerin anlamı'], ['Ayarlar', 'ayarlar', 'fon kodları, masraf, yedek, bildirim']]]
];

/* arama: [yer, bağlantı ya da pencere, [[başlık, aranacak öbür sözler, ekrandaki yeri]]]; üçüncü yoksa başlığın kendisi aranır, | birden çok olasılık demek */
const BUL = [
  ['Bugün', '#bugun', [['Emirler', 'yapılacaklar satış alış lot limit iş karar günü yaptım', '#isler'], ['Emir vermeden önce', 'para yeterli mi not atla brüt takas', '.is-n'], ['Borsa güçlü mü, zayıf mı?', 'kadran ibre bist100 200 günlük ortalama', '#ozet'], ['Paran nerede olmalı', 'dağılım geçiş aktar'], ['Toplam portföy', 'param bu ay toplam kazanç ppf günde 30 gün grafik', '#para'], ['Piyasa özeti', 'nabız borsa altın konut beklenti', '#nabizozet'], ['Kriz uyarısı ve süren krizler', 'alarm kırmızı kod ihtimal yüksek', '#krzbugun'], ['Kaçan karar günü', 'geç kaldım geciktim karar akşamı', 'Karar günü kaçmış'], ['Bedelsiz ve bedelli', 'bölünme sermaye artırımı lot sayısı değişti', 'Bedelsiz pay|Bedelli sermaye artırımı'], ['Düzeltilen işlem fiyatları', 'plan fiyatı kapanış hepsini yaptım', 'İşlem fiyatları düzeltildi'], ['Kasa eksiye düştü', 'para yetmedi fazla alış bakiye', 'Kasan eksi görünüyor'],
    ['Karar nasıl verildi?', 'neden kural sebep'], ['Ne olursa ne değişir?', 'seviye eşik tetik'], ['Bu hafta', 'haftanın özeti ne değişti', 'Bu hafta|Haftanın özeti'], ['Yaklaşan günler', 'takvim fed merkez bankası toplantı enflasyon açıklaması tatil karar günü']]],
  ['Piyasa › Nabız › Borsa', '#liste/nabiz', [['Piyasa nabzı', 'borsa bist100 ne oluyor', '#nabiz'], ['Hisse alımı açılır mı?', 'ihtimal güçlenir zayıflar olasılık', 'Hisse alımı açılır mı?|Borsa ortalamasının altına iner mi?'], ['BIST100 şu seviyede olsaydı', 'şöyle olursa sürgü hesap', 'Şöyle olursa?'], ['Borsa tahminleri tutuyor mu?', 'karne isabet', 'Tahminler tutuyor mu?'], ['Borsa göstergeleri', 'gösterge lehine aleyhine', 'Göstergeler'],
    ['Borsa ucuz mu?', 'pahalı değerleme zirve'], ['Faiz hangi yönde?', 'ppf faizi'], ['Dalgalanma ne kadar sert?', 'oynaklık risk volatilite'], ['Kaç hisse yükselişte?', 'genişlik'], ['Faiz borsaya rakip mi?', 'reel faiz'], ['Yabancı ne yapıyor?', 'yabancı alım satım takas milyon dolar', '.nb-y']]],
  ['Piyasa › Nabız › Türkiye', '#liste/turkiye', [["Türkiye'nin bugünkü düzeni", 'ekonomi rezerv faiz kur'], ['Faiz enflasyonun üstünde mi?', 'reel faiz'], ['Rezerv ne durumda?', 'merkez bankası net döviz rezervi swap'], ['Merkez Bankası karşılık verdi mi?', 'fonlama faizi tcmb'], ['Dolar sakin mi?', 'kur oynaklık'], ['TL pahalı mı?', 'reel kur değerli'], ['Son devlet kararları', 'vergi kredi sınırı kanun düzenleme bddk'], ['Hangi bağ şu an çalışıyor?', 'o artarsa bu artar ilişki']]],
  ['Piyasa › Nabız › Krizler', '#liste/krizler', [['Kriz türleri bir bakışta', 'kur borsa savaş fon salgın deprem siber', '#krznabiz']]],
  ['Piyasa › Öngörü › İvme’nin hesabı', '#liste/ongoru', [['Önümüzdeki dönem', 'öngörü görünüm tahmin 3 ay'], ['Ne kadar olası?', 'ihtimal yüzde altın ppf konut dolar geçer mi'], ['Öne geçmesi beklenen sektörler', 'hangi sektör', '.ot-s'], ['Fiyat nerede olabilir?', 'aralık bist100 gram altın'], ['BIST100 nerede olur?', 'aralık tahmin 1 ay 3 ay seviye', '.ot-a'], ['Gram altın nerede olur?', 'aralık tahmin 1 ay', '.ot-a'], ['Öngörüler tuttu mu?', 'karne isabet'], ['Tabloyu ne değiştirir?', 'tetik eşik uzakta seviye']]],
  ['Piyasa › Öngörü › Uzmanların tahmini', '#liste/beklenti', [['Piyasa ne bekliyor?', 'beklenti anket uzman banka jpmorgan'], ['Beklentiler tutarsa', '100 tl kaç olur 12 ay sonra'], ['Beklentiler tuttu mu?', 'karne isabet'], ['Enflasyon beklentisi', 'tüfe yıl sonu', '#th-enf'], ['Memur zammı', 'maaş ocak temmuz emekli toplu sözleşme', '#th-zam'], ['Kira artış tavanı', 'kira zammı yüzde sınır', '#th-kira'], ['Politika faizi beklentisi', 'merkez bankası faiz indirimi', '#th-faiz'], ['Dolar beklentisi', 'kur yıl sonu', '#th-dolar'], ['Altın beklentisi', 'ons gram yıl sonu', '#th-altin'], ['BIST100 beklentisi', 'borsa hedef yıl sonu', '#th-bist']]],
  ['Piyasa › Grafikler › BIST100', '#liste/bist', [['BIST100 grafiği', '1 yıl 3 yıl 10 yıl ortalama olaylar', 'BIST100'], ['Borsa zayıfken ne oluyor?', 'geçmiş dönemler sma 200 altında ne kadar'], ['Neden zinciri: borsa', 'abd borsası dolar bist', 'Dolar/TL ve borsa|ABD borsası ve BIST']]],
  ['Piyasa › Grafikler › Düşüş', '#liste/dusus', [['Bu düşüş öncekilere benziyor mu?', 'düşüş dip toparlanma ne kadar sürdü']]],
  ['Piyasa › Grafikler › Sektörler', '#liste/sektor', [['Hangi sektör yükseliyor?', 'harita banka sanayi gıda teknoloji petrol'], ['Sektörlerde önümüzdeki 3 ay', 'öne geçmesi beklenen geride kalması', 'Önümüzdeki 3 ay']]],
  ['Piyasa › Hisseler', '#liste/hisse', [['Hisse listesi', 'sıralama en güçlü 10 hisse momentum aday', '#hisseler'], ['Parasız deneme', 'sanal kağıt üstünde kural deneyi']]],
  ['Altın › Karar', '#altin/karar', [['Altın mı, PPF mi?', 'boştaki para nerede dursun karar', '.hero'], ['Sendeki tutar', 'param fon bakiyesi'], ['Hangisi önde?', '12 ay net fark puan'], ['Reel faiz', 'faiz enflasyon farkı'], ['Altını neyle alayım?', 'zgold gldtr isglk altın.s1 darphane sertifikası fon'], ['PPF getirisini elle gir', 'fon getirisi yıllık']]],
  ['Altın › Nabız', '#altin/nabiz', [['Altın nabzı', 'altın yükselir mi düşer mi'], ["Altın PPF'yi geçer mi?", 'ihtimal'], ['Boştaki para altına geçer mi?', 'ihtimal ne zaman altın alırım'], ['Gram altın şu fiyatta olsaydı', 'şöyle olursa sürgü hesap', 'Şöyle olursa?'], ['Altın göstergeleri', 'gösterge lehine aleyhine', 'Göstergeler'], ["Altın PPF'nin önünde mi?", '12 ay'], ['ABD faizi hangi yönde?', 'fed reel tahvil'], ['Dolar endeksi güçleniyor mu?', 'dxy dünya', 'Dolar güçleniyor mu?'], ['Altın pahalı mı?', 'ucuz zirve ons']]],
  ['Altın › Dolar', '#altin/dolar', [['Dolar nabzı', 'dolar tl kur'], ['Dolar yıl sonu: iki yol', 'sakin yol bozulma yolu tahmin', '#dolarnabiz + .card .nb-on'], ["Dolar PPF'yi geçer mi?", 'ihtimal'], ['Sıçrama riski', 'kur şoku devalüasyon'], ['Dolar göstergeleri', 'gösterge lehine aleyhine', 'Göstergeler'], ["Dolar PPF'nin önünde mi?", '6 ay'], ['Dolar dünyada güçleniyor mu?', 'dxy endeks'], ['Dolar ucuz mu?', 'reel kur']]],
  ['Altın › Geçmiş', '#altin/gecmis', [['Gram altın grafiği', '1 yıl 3 yıl 10 yıl', 'Gram altın'], ['Altın böyle düşünce ne yaptı?', 'düşüş dönem toparlanma'], ['ABD faizi ve altın', 'neden zinciri fed'], ['Geçmişte benzer dönemler', 'altın 2008 2013']]],
  ['Kıyas › Getiri', '#kiyas/getiri', [['100 TL ne kadar alım gücüne döndü?', 'grafik reel getiri enflasyon'], ['Enflasyona göre sıralama', 'hangisi kazandırdı konut altın dolar borsa ppf'], ['Yıl yıl kim kazandı?', 'yıllık birinci'], ['Sistem nerede duruyor?', 'sistemin getirisi bu yıl altın konut dolar borsa ppf karşılaştırma kazandırdı mı', '#sistem']]],
  ['Kıyas › Risk', '#kiyas/risk', [['Ne sıklıkla kazandırdı?', 'yüzde 1 yıl 5 yıl 20 yıl'], ['En kötü ne oldu?', 'en derin düşüş bekleme zirve'], ['Kim kimi korur?', 'borsa düşerken altın korelasyon']]],
  ['Kıyas › Birikim', '#kiyas/birikim', [['Her ay koysaydın?', 'aylık birikim tasarruf düzenli']]],
  ['Kıyas › Evim › Alsam mı?', '#kiyas/evim', [['Ev için şimdi mi, sonra mı?', 'konut daire almak beklemek elverişli'], ['Kaç yıl beklesem?', 'bekleme ev'], ['Faiz düşerse?', 'kredi faizi iner ev fiyatı'], ['Evin asıl işareti', 'kredi faizi enflasyon farkı 5 puan'], ['Kredi ve peşinat', 'konut kredisi taksit yenileme', 'Kredi'], ['Ev piyasası', 'dört koşul uygun'], ['Neyi bozdurayım?', 'altın dolar ppf satıp ev almak']]],
  ['Kıyas › Evim › Fiyatlar', '#kiyas/fiyat', [['Konut nabzı', 'ev fiyatı istanbul türkiye'], ['Fiyat enflasyonu geçer mi?', 'konut ihtimal'], ['Konut göstergeleri', 'gösterge lehine aleyhine', 'Göstergeler'], ['Fiyat ne kadar hızlı?', 'konut reel artış'], ['Kredi faizi hangi yönde?', 'konut kredisi'], ['Satışlar canlı mı?', 'konut satışı ipotek'], ['Kira mı hızlı, fiyat mı?', 'yeni kiralar kira getirisi'], ['Konut pahalı mı?', 'ucuz metrekare'], ['Konut fiyatı grafiği', 'ev fiyat endeksi', 'Konut fiyatı']]],
  ['Kıyas › Evim › Benim evim', '#kiyas/benim', [['Benim konutum', 'evimin değeri borç taksit satsam'], ['Kira kontrolü', 'kiramı gir benzer ev kira oranı'], ['Masraf oranlarını düzenle', 'tapu harcı komisyon alım satım masrafı']]],
  ['Kıyas › Senaryo › İhtimal', '#kiyas/ihtimal', [["12 ayda hangisi PPF'yi geçer?", 'borsa altın dolar konut sıklık']]],
  ['Kıyas › Senaryo › Hesapla', '#kiyas/hesap', [['Şu olursa ne olur?', 'dolar artarsa enflasyon varsayım hesap makinesi'], ['Varsayımları düzenle', 'enflasyon ppf bist konut yüzde']]],
  ['Kıyas › Senaryo › Kriz provası', '#kiyas/prova', [['Kriz provası', '2001 2008 2018 2020 2021 olsaydı param'], ['Ne sıklıkta olur?', 'kur şoku borsa düşüşü 10 yılda']]],
  ['Portföy › Varlıklar', '#portfoy/varlik', [['Portföy değeri', 'toplam kazanç değer çizgisi bu ay açık kâr zarar gerçekleşen', '#degerim'], ['Hisselerim', 'elimdeki hisse lot maliyet tut sat satış sınırı', 'Hisseler'], ['Kaç farklı hissen var?', 'birlikte hareket çeşitlendirme'], ['Boştaki para', 'bakiyeyi düzelt para ekle çek mutabakat ppf']]],
  ['Portföy › Kazanç', '#portfoy/kazanc', [['Kârım nereden geldi?', 'kazanan kaybeden masraf temettü'], ['Aylık getiri', 'ay ay kazanç'], ['Kapanan pozisyonlar', 'sattığım hisseler kâr zarar'], ['Son işlemler', 'alış satış geçmişi kayıt'], ['Yanlış yazılan işlemi düzelt', 'işlem sil geri al lot fiyat tarih hatalı', 'Son işlemler'], ['Dolum kalitesi', 'fiyat kayması limit'], ['Sistem bozuldu mu?', 'çıkış ölçütü bırakma sınır'], ['İşlemleri indir', 'csv excel dosya', '[data-act=csv]']]],
  ['Portföy › Bütçe', '#portfoy/butce', [['Hane bütçem', 'gelir gider artan para nereye'], ['Güvenlik parası', 'acil durum kenardaki para 3 ay'], ['Kredi erken ödeme', 'borç kapatma kârlı mı', 'Kredi'], ['BES bir seçenek mi?', 'emeklilik devlet katkısı']]],
  ['Kriz nöbeti › Durum', '#kriz/durum', [['Şu an hangi krizler var?', 'uyarı alarm düzey', 'Şu an'], ['Krizler ne kadar olası?', 'ihtimal 1 ay 1 yıl sürüyor sakin', 'Ne kadar olası?'], ['Taramada çıkan yeni riskler', 'siber saldırı banka ödeme önem 15 gün']]],
  ['Kriz nöbeti › Hazırlık', '#kriz/hazirlik', [['Hazırlık listesi', 'krize karşı güvence yapılacak kaçınılacak', 'Hazırlık']]],
  ['Kriz nöbeti › Karne', '#kriz/karne', [['İkazlar ne kadar tuttu?', 'isabet boşa çıktı'], ['İkaz «sat» demek mi?', 'satmalı mıyım'], ['Kırmızı kod', 'en üst alarm'], ['Son ikazlar', 'geçmiş uyarılar']]],
  ['Fikir defteri › Fikirler', '#fikir/fikirler', [['Bir fikir nasıl kural olur?', 'yeni yöntem al sat kuralını değiştirme aşama onay'], ['Karar sende', 'sıfır komisyon komisyonsuz aracı kurum enpara midas üç karar günü bölmek'], ['Sırada', 'bekleyen fikir sınav ne zaman'], ['Parasız denemede', '3 kat önlemi en iyi model gölge']]],
  ['Fikir defteri › Sınananlar', '#fikir/sinanan', [['Fikir haritası', 'getiri düşüş nokta karşılaştırma'], ['Son sınav', 'kural sınavı sonuç geçti kaldı']]],
  ['Fikir defteri › Kontrol', '#fikir/kontrol', [['Sistem kontrolü', '15 günde bir çalışıyor mu doğru mu hata ayrı hesap'], ['Değişen kurallar', 'vergi stopaj takas t+1 tatil borsa spk yıldız pazar']]],
  ['Öğren › Zincir', '#ogren/zincir', [['Haftanın zinciri', 'bu hafta ne neyi tetikledi'], ['Şu an çalışan zincirler', 'neden sonuç']]],
  ['Öğren › Geçmiş', '#ogren/zaman', [['Gizli bir aydasın', 'zaman makinesi oyun sen karar ver', '.og-il + *']]],
  ['Öğren › Tahmin', '#ogren/tahmin', [['Gelecek ay için tahminin', 'önce sen söyle 5 tahmin', '.og-il + *']]],
  ['Öğren › Doğru mu?', '#ogren/dogru', [['Bu söz doğru mu?', 'yaygın sözler efsane sınama', '.og-il + *']]],
  ['Rapor › Ay', '#rapor/ay', [['Ay raporu', 'ayın özeti kim önde ne oldu', '.screen .card'], ['Ne oldu?', 'ayın olayları'], ['Devlet ne karar aldı?', 'kararlar bu ay'], ['Senin ayın', 'portföy bu ay'], ['Bir ay önce ne demiştik?', 'öngörü tuttu mu isabet'], ['Önümüzdeki ay ne var?', 'takvim olay', 'Sırada ne var?|Önümüzdeki ay']]],
  ['Rapor › Yıl', '#rapor/yil', [['Yılın özeti', 'yıl sonu birinci', '.screen .card'], ['Ay ay', 'aylık tablo'], ['Yılı ne belirledi?', 'yılın olayları'], ['Sistem ve sen', 'portföy yıl benzetim'], ['Gelecek yılın beklentileri', 'enflasyon faiz dolar', 'beklentileri']]],
  ['Karnem', 'karne', [['Karnem', 'kazandırıyor mu ppf farkı uyum disiplin 10 yıllık yol sanal portföy sapma', '']]],
  ['Sistem geçmişi › Getiri', '#gecmis/getiri', [['Sistem ne kazandırdı?', 'sistem geçmişi 2010 simülasyon test yıllık getiri en derin düşüş', 'Ne kazandırdı?']]],
  ['Sistem geçmişi › Kararlar', '#gecmis/karar', [['Sistem nerede yanıldı?', 'hatalı tespit yanlış karar hata yanılgı'], ['Neden yanıldı?', 'hatanın nedeni borsa düştü altın düştü hisse kilitlendi'], ['Son kararlar', 'doğru mu çıktı son ay sonu kararı'], ['En pahalı yanılgılar', 'en kötü karar eylül 2026 zarar'], ['Yeni uyarılar geçmişte işe yarar mıydı?', 'kilit uyarısı 3 kat önlemi kriz ikazı']]],
  ['Sistem geçmişi › Tahminler', '#gecmis/tahmin', [['Tahminler ne kadar tuttu?', 'tutmayan öngörü karne isabet yanılma']]],
  ['Sistem geçmişi › Düzeltmeler', '#gecmis/duzeltme', [['Uygulama nerede yanıldı?', 'hatalı rakam yanlış tespit neden hata türü'], ['Düzeltilen tespitler', 'düzeltme eski rakam doğrusu ne değişti']]],
  ['Sistem durumu', 'saglik', [['Sistem durumu', 'veri kaynakları alınamayan motor çalışmadı github actions colab bakım', '']]],
  ['Takvim', 'takvim', [['Karar günlerini takvime ekle', 'google takvim hatırlatma ics', '']]],
  ['Ayarlar', 'ayarlar', [['Günlük değişimi göster', 'görünüm'], ['Durumsal tavsiyeler', 'not ipucu'], ['İşlem maliyeti', 'komisyon masraf onbinde'], ['PPF fonu kodu', 'zp8'], ['Altın fonu kodu', 'zgold'], ['Altın fonu stopaj oranı', 'vergi'], ['Tedbirli hisse ekle', 'brüt takas'], ['Yedek al ya da yükle', 'google drive telefon değişince', 'Yedek'], ['Bulut yedeği ve bildirimler', 'firebase kurulum google ile gir', 'Yedek']]]
];

const bulDuz = (x) => String(x).toLocaleLowerCase('tr-TR').replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f\u2060]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const bulSatir = (ad, alt, git, hedef = '') => { const ic = `<span>${ad}${alt ? `<small>${alt}</small>` : ''}</span>`, h = hedef ? ` data-hedef="${esc(hedef)}"` : ''; return git[0] === '#' ? `<a class="ay ay-l" href="${git}"${h}>${ic}</a>` : `<button class="ay ay-l" data-act="${git}"${h}>${ic}</button>`; };
const bulHarita = () => BUL_HARITA.map(([ekran, L]) => `<div class="sh-g">${ekran}</div><div class="card tight">${L.map(([ad, git, ne]) => bulSatir(ad, ne, git)).join('')}</div>`).join('');
const bulHtml = () => `<h3>Nerede ne var?</h3><div class="bul-a"><input class="in" id="bulIn" type="search" placeholder="Ara: kira, rezerv, stopaj…" aria-label="Uygulamada ara" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search"><span id="bulN" class="gizli" role="status"></span></div><div class="bul-l" id="bulL">${bulHarita()}</div>`;

let BUL_L = null; // aranacak satırlar; ilk aramada hazırlanır
function bulListe() {
  const L = BUL.flatMap(([yer, git, S]) => S.map(([ad, soz, hedef]) => ({ ad, yer: yer === ad ? '' : yer, git, hedef: hedef === undefined ? ad : hedef, soz })));
  const K = typeof KRZ === 'function' ? KRZ() : null; if (K) Object.keys(K.T).forEach((i) => L.push({ ad: K.T[i].ek ? K.T[i].ad : KRZ_T[i][0], yer: 'Kriz nöbeti', git: `#kriz/${i}`, hedef: '', soz: 'kriz ihtimal ne yapmalı hazırlık' }));
  if (typeof FK !== 'undefined' && FK) { FK.E.forEach((g) => g[1].forEach((r) => L.push({ ad: r[0], yer: 'Fikir defteri › Sınananlar', git: '#fikir/sinanan', hedef: r[0], soz: `fikir sınandı ${r[4]}` }))); FK.L.forEach((r) => L.push({ ad: r.ad, yer: `Fikir defteri › ${r.s ? 'Sınananlar' : 'Fikirler'}`, git: `#fikir/${r.s ? 'sinanan' : 'fikirler'}`, hedef: r.ad, soz: `fikir ${r.f}` })); }
  if (typeof YG !== 'undefined' && YG) YG.D.forEach((d) => L.push({ ad: d.ad, yer: 'Sistem geçmişi › Düzeltmeler', git: '#gecmis/duzeltme', hedef: d.ad, soz: `düzeltme yanlış ${d.dogru}` }));
  if (typeof OG_Z !== 'undefined') OG_Z.forEach((z) => L.push({ ad: z.ad, yer: 'Öğren › Zincir', git: `#ogren/${z.id}`, hedef: '', soz: `neden zinciri ${z.kisa || ''}` }));
  Object.entries(SOZLUK).forEach(([k, [ad, ne]]) => L.push({ ad, yer: 'Terim', terim: k, soz: ne.slice(0, 90) }));
  return L.map((x) => ({ ...x, a: bulDuz(x.ad), h: bulDuz(`${x.ad} ${x.yer} ${x.soz}`) }));
}
function bulAra(metin) { // sıra: başlığı o sözle başlayan, başlıkta geçen, öbür sözlerde geçen; eki olan söz (kiram, faizi) kısaltılarak da denenir
  const q = bulDuz(metin), S = q.split(' ').filter(Boolean); if (!S.length) return bulHarita(); if (!BUL_L) BUL_L = bulListe();
  const var_ = (h, s) => (` ${h}`.includes(` ${s}`) ? 1 : 0), kok = (h, s) => { for (let n = 1; n <= 3 && s.length - n >= 4; n++) if (var_(h, s.slice(0, -n))) return 1; return 0; };
  const puan_ = (x) => (x.a.startsWith(q) ? 0 : S.every((s) => var_(x.a, s)) ? 1 : S.every((s) => var_(x.a, s) || kok(x.a, s)) ? 2 : S.every((s) => var_(x.h, s)) ? 3 : S.every((s) => var_(x.h, s) || kok(x.h, s)) ? 4 : 9);
  const R = BUL_L.map((x, i) => [puan_(x) + (x.terim ? .5 : 0), i, x]).filter((r) => r[0] < 9).sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, 25).map((r) => r[2]);
  if (!R.length) return `<div class="note">«${esc(metin.trim())}» bulunamadı. Daha kısa bir sözle dene ya da kutuyu silip listeden seç.</div>`;
  return `<div class="card tight">${R.map((x) => (x.terim ? `<button class="ay ay-l" data-act="bilgi" data-k="${x.terim}"><span>${esc(x.ad)}<small>Terim</small></span></button>` : bulSatir(esc(x.ad), esc(x.yer), x.git, x.hedef))).join('')}</div>`;
}
document.addEventListener('input', (e) => { if (e.target.id !== 'bulIn') return; const l = document.getElementById('bulL'), s = l && l.closest('.sheet'); if (l) { l.innerHTML = bulAra(e.target.value); s.scrollTop = 0; document.getElementById('bulN').textContent = e.target.value.trim() ? `${l.querySelectorAll('.ay').length} sonuç` : ''; } });
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'bulIn') { e.preventDefault(); const b = document.querySelector('#bulL .ay-l'); if (b && e.target.value.trim()) b.click(); } });

/* seçilen yer: ekran çizildikten sonra bulunur, kapalıysa açılır, başa getirilir, kısa süre çerçevelenir */
let BUL_H = null;
document.addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('#sheet[data-tip="bul"] [data-hedef]'); if (a) BUL_H = a.dataset.hedef; }, true); // yakalama evresinde: ekran değişmeden önce yazılır
function bulYer(kok, hedef) {
  if (/^[#.[]/.test(hedef)) return kok.querySelector(hedef) || (hedef.startsWith('.screen ') ? kok.querySelector(hedef.slice(8)) : null);
  const E = [...kok.querySelectorAll('.ct,.nb-s,.lbl,.sh-g,.ay>span,label.f,.hn-a b,.sk-h h3,summary,.tk-b,.fk-r b,.fk-w b')];
  const t = E.map((el) => bulDuz(el.textContent)); // önce aynısı, sonra onunla başlayan, sonra içinde geçen
  for (const h of hedef.split('|')) { const q = bulDuz(h), j = [t.indexOf(q), t.findIndex((x) => x.startsWith(q)), t.findIndex((x) => x.includes(q))].find((i) => i >= 0); if (j !== undefined) return E[j]; }
  return null;
}
function bulGoster() {
  if (!BUL_H) return; const hedef = BUL_H; BUL_H = null;
  setTimeout(() => {
    const pen = document.querySelector('#sheet .sheet'), kok = pen || $app; let el = bulYer(kok, hedef); if (!el) { if (!pen) toast('Bu bölüm şu an boş'); return; }
    for (let d = el.closest('details'); d; d = d.parentElement.closest('details')) d.open = true;
    const kb_ = el.closest('.kb'), kat = el.closest('summary'); el = kb_ ? kb_.closest('.card') || kb_ : kat ? kat.parentElement : el.closest('.nb-on,.nb,.hero,.hn-a,.ay,.fk-r,.fk-w,label.f') || el;
    if (pen) el.scrollIntoView({ block: 'center' });
    else { const s = kok.querySelector('.ky-tabs'), pay = s ? s.offsetHeight + 12 : 12; window.scrollTo(0, Math.max(0, el.getBoundingClientRect().top + window.scrollY - pay)); }
    el.classList.add('bul-p'); setTimeout(() => el.classList.remove('bul-p'), 1900);
  }, 90);
}
