/* Kriz nöbeti: on iki kriz türü ne sıklıkta gelir, şu an başlıyor mu, parama etkisi ne, ne hazırlayayım, ikazlar ne kadar tuttu?
   Veri: data.json → kriz (motor: kriz.py); geçmiş dönemler ve ikaz karnesi kriz_gecmis.json; savaş, salgın, fon krizi, siyasi şok ve deprem kriz_haber.json'dan (ayda iki kez haberlerden).
   On iki türün dışındaki riskleri de aynı tarama bulur; motor önem puanıyla kriz.T'ye ekler (ek: 1), burada öbür türlerle aynı ekranları kullanır (krzEkle).
   Yalnız anlatır; alım satım kararını, listeyi ve boştaki paranın yerini değiştirmez. Tanımlar ve sınavlar EK 48-51.
   Hazırlık işaretleri (bm.krzHaz) ve «Gördüm» kaydı (bm.krzGor) yalnız bu cihazda durur. rapor.js'ten sonra yüklenir. */
'use strict';

const KRZ = () => { const K = D && D.kriz && D.kriz.T ? D.kriz : null; if (K && K !== KRZ_SON) krzEkle(K); return K; };
let KRZ_SON = null, KRZ_EK = []; // taramada bulunan risklerin kimlikleri, önem sırasıyla
let KRZ_G = null; // kriz_gecmis.json: { T: { tür: { E: [başladığı aylar], bas } }, ikaz: [[gün, türler, seviye, sonuç]], kod: [[gün, türler, 3 ay sonra borsa]] }
const krzUygula = (x) => { if (!(x && x.T && Array.isArray(x.ikaz) && Array.isArray(x.kod))) return false; KRZ_G = x; return true; };
krzUygula(store.get('krizGecmis', null));
fetch('kriz_gecmis.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then((x) => { if (x && krzUygula(x)) { store.set('krizGecmis', x, true); if (window.BM_CIZ && (location.hash || '').startsWith('#kriz')) window.BM_CIZ(); } }).catch(() => { /* çevrimdışı: saklanan kopya */ });

/* id: [ad, cümle içinde, ne olursa kriz sayılır] */
const KRZ_T = {
  yz: ['Yapay zekâ balonu', 'yapay zekâ balonu', "Nasdaq son 12 ayın zirvesinden en az %25 düşerse. Yapay zekâya en çok para yatıran şirketler bu borsada."],
  kur: ['Kur şoku', 'kur şoku', 'Dolar 3 ayda en az %15 artarsa.'],
  borsa: ['Borsa çöküşü', 'borsa çöküşü', "BIST100 3 ayda alım gücünün en az %20'sini kaybederse."],
  petrol: ['Petrol şoku', 'petrol şoku', 'Brent petrol 3 ayda en az %30 artarsa.'],
  siyasi: ['Siyasi şok', 'siyasi şok', 'Borsa iç siyaset yüzünden bir günde en az %5 düşerse.'],
  savas: ['Savaş', 'savaş', 'Haberlerden doğrulanan büyük bir savaş varsa ya da gazetelerdeki savaş haberleri son 5 yılın ortalamasının 1,75 katını geçerse.'],
  enf: ['Enflasyon krizi', 'enflasyon krizi', 'Yıllık enflasyon 6 ayda en az 10 puan artarsa.'],
  dunya: ['Dünya borsası çöküşü', 'dünya borsası çöküşü', 'ABD borsası (S&P 500) son 12 ayın zirvesinden en az %20 düşerse.'],
  konut: ['Konut krizi', 'konut krizi', 'Ev fiyatı 12 ayda enflasyona göre en az %10 gerilerse.'],
  fon: ['Banka, fon krizi', 'fon krizi', 'Banka ya da fonlar parayı ödeyemez hâle gelip kapatılırsa.'],
  salgin: ['Salgın', 'salgın', '2020 gibi dünyayı durduran bir salgın çıkarsa.'],
  deprem: ["İstanbul'da büyük deprem", 'deprem', "Marmara'da 7,3 ya da daha büyük bir deprem olursa."]
};
const KRZ_ID = Object.keys(KRZ_T), KRZ_KISA = { yz: 'yapay zekâ', kur: 'kur', borsa: 'borsa', petrol: 'petrol', savas: 'savaş', dunya: 'dünya borsası' };

/* Hazırlık listeleri. g: şimdiden güvenceye al (işaretlenir), b: başlarsa yap, k: kaçın, not. Sıra değişirse eski işaretler kayar; yeni madde sona eklenir. */
const KRZ_L = {
  yz: { g: ['Teknoloji fonu ve hissesi payını gözden geçir', 'İşini tek bir yapay zekâ hizmetine bağlama, yedeğin olsun'], b: ['Ay sonu kararını bekle', 'Kullandığın hizmet kapanırsa verini hemen yedekle'], k: ['Düştü diye teknoloji hissesine toplu para koyma'] },
  kur: { g: ['Gelirin TL ise döviz borcu taşıma', 'Yakında dövizle ödeyeceğin tutarı önceden ayır', 'Güvenlik paran en az 3 aylık gideri karşılasın'], b: ['Ay sonu kuralını bekle, altına geçişe o karar verir', 'Fiyatı dövize bağlı zorunlu alışverişi erteleme'], k: ['Sıçradıktan sonra dolar ya da altın peşinden koşma', 'Borçla döviz alma'] },
  borsa: { g: ['5 yıl içinde lazım olacak parayı borsaya koyma', 'Hisseyi borçla alma', 'Ne zaman satacağın önceden belli olsun, kuralında var'], b: ['Ay sonu kararını bekle, kural sattırmıyorsa satma', 'Alım kapısı açılana kadar yeni hisse alma'], k: ['Düşerken ucuzladı diye ek alım yapma', 'Dipte panikle satma'] },
  petrol: { g: ['Yakıt ve ısınma giderini bütçende ayrı yaz', 'Kombi bakımını ve yalıtımı kıştan önce yaptır'], b: ['Yakıt ve ısınma bütçeni yeniden hesapla', 'Enflasyona yansımasını Öngörü ekranından izle'], k: ["Korunmak için dolar alma, 12 kezin 10'unda geride kaldı"] },
  siyasi: { g: ['Hisse payın, bir günde %10 düşse katlanabileceğin kadar olsun', 'Kararını önceden yaz: yalnız ay sonu kuralı'], b: ['İlk gün kural dışı işlem yapma'], k: ['İlk gün panikle satma', 'Siyasi tahmine göre alım satım yapma'] },
  savas: { g: ['Evde 3 günlük su, gıda, ilaç ve biraz nakit bulunsun', 'Kimlik, tapu ve sigorta belgelerinin kopyasını al'], b: ['AFAD ve valilik duyurularını izle', 'İhtiyacın kadar al, stok yapma'], k: ['Savaşta altın kazandırır diye topluca altına geçme', 'Söylentiyle bankadan toplu para çekme'] },
  enf: { g: ['Parayı vadesiz hesapta bekletme', 'Değişken faizli borcu ve kart borcunu bitir', 'Maaş ve kira artış tarihlerini bütçene yaz'], b: ['PPF faizi enflasyonun altına indi mi, Altın ekranından izle', 'Zorunlu büyük alışverişi erteleme'], k: ['Uzun vadeli sabit faizli mevduata bağlanma'] },
  dunya: { g: ['Yabancı hisse ve fon payını bil', 'Borsaya koyduğun para uzun vadeli olsun'], b: ['Ay sonu kararını bekle', 'Toparlanma hızlı olabilir, kapı açılınca kuralı uygula'], k: ['Çöküşün ortasında satma'] },
  konut: { g: ['Taksit hane gelirinin üçte birini geçmesin', '6 aylık taksit kadar para kenarda dursun', 'Almadan önce ekspertizi ve yakın satışları gör'], b: ['Zorunlu değilsen satma', 'Kredi faizi düşünce yenilemeyi hesapla (Evim, Kredi)'], k: ['Kısa vadeli borçla ev alma', 'Kira taksiti karşılar diye ikinci ev alma'] },
  fon: { g: ['Güvenlik paranı en az iki kuruma böl', 'Mevduatta devlet güvencesi sınırını aşma', 'Bir aylık giderin hemen ulaşılır yerde dursun', 'PPF seçerken kurucusuna ve neye yatırdığına bak'], b: ['SPK ve KAP duyurularını izle, başvuru süresini kaçırma'], k: ['Benzerlerinden çok yüksek getiri vaat eden fona girme', 'Bütün parayı tek fonda tutma'], not: "Eylül 2026'da 7 şirketin 131 fonu kapandı, aralarında para piyasası fonları da vardı." },
  salgin: { g: ['3-6 aylık giderin kenarda dursun', 'Düzenli ilacın ve temel malzemen iki hafta yetsin', 'Tek gelire bağlıysan ikinci bir kaynak hazırla'], b: ['Sağlık Bakanlığı önerilerini izle', 'Harcamayı zorunlu giderlere indir'], k: ['Çöküşün ortasında satma'] },
  deprem: { g: ['Binanın deprem dayanımını öğren', "DASK'ı her yıl yenile; eşya ve üst sınırı aşan kısım için konut sigortası ekle", '72 saatlik çanta ve ailece buluşma noktası hazır olsun', 'Belgelerin kopyası ve biraz nakit elinin altında dursun'], b: ['Çök, kapan, tutun; sarsıntı bitince çık', "Hasarı DASK'a hemen bildir"], k: ['Hasarlı binaya girme', 'Gereksiz telefon görüşmesi yapma, mesaj at'], not: 'Burada asıl korunan para değil, can ve ev.' }
};

function krzEkle(K) { // taramada bulunan riskleri türlerin arasına katar; veri yenilenince eskileri çıkarır
  KRZ_SON = K; KRZ_EK.forEach((id) => { delete KRZ_T[id]; delete KRZ_L[id]; KRZ_ID.splice(KRZ_ID.indexOf(id), 1); });
  KRZ_EK = Object.keys(K.T).filter((id) => K.T[id].ek && !KRZ_T[id] && K.T[id].L).sort((a, b) => K.T[b].s - K.T[a].s || K.T[b].puan - K.T[a].puan);
  KRZ_EK.forEach((id) => { const q = K.T[id], ad = esc(q.ad), m = (L) => (L || []).map((x) => esc(x)); q.i = [0, 0, 0]; KRZ_T[id] = [ad, /^.[A-ZÇĞİÖŞÜ]/.test(q.ad) ? ad : ad.charAt(0).toLocaleLowerCase('tr') + ad.slice(1), esc(q.kr)]; KRZ_L[id] = { g: m(q.L.g), b: m(q.L.b), k: m(q.L.k) }; KRZ_ID.push(id); });
}

/* Alım gücü değişimi, %: [krizden 3 ay önce → 3 ay sonra: ortanca, en kötü, artıda, kaç kriz; kriz ayı → 3 ay sonra: ortanca, en kötü, artıda]. EK 50, 2001-2026. */
const KRZ_E = {
  kur: { altin: [19, -9, 10, 12, -2, -18, 6], usd: [11, -4, 11, 12, -2, -16, 5], ppf: [-2, -24, 4, 12, -2, -22, 3], bist: [-7, -41, 4, 12, 0, -19, 6], ist: [3, -9, 5, 8, 1, -6, 4] },
  borsa: { altin: [15, -7, 10, 12, 11, -13, 7], usd: [8, -8, 10, 12, 4, -9, 8], ppf: [-1, -8, 5, 12, -1, -6, 5], bist: [-25, -43, 0, 12, -3, -22, 5], ist: [3, -13, 4, 6, 2, -10, 4] },
  enf: { altin: [7, -12, 4, 5, 7, -7, 3], usd: [-8, -18, 2, 5, -2, -13, 0], ppf: [-3, -27, 2, 5, 2, -15, 3], bist: [-10, -22, 1, 5, -9, -18, 0], ist: [-8, -11, 1, 4, -1, -5, 2] },
  konut: { altin: [9, 1, 2, 2, 10, 6, 2], usd: [10, -12, 1, 2, 7, -6, 1], ppf: [-6, -8, 0, 2, -3, -6, 1], bist: [-11, -25, 1, 2, -1, -5, 1], ist: [-12, -13, 0, 2, -7, -10, 0] },
  dunya: { altin: [12, -13, 2, 4, 4, -4, 3], usd: [12, 2, 4, 4, 3, 1, 4], ppf: [-2, -13, 1, 4, -2, -6, 1], bist: [-7, -39, 1, 4, 20, -36, 3], ist: [23, 7, 2, 2, 7, 3, 2] },
  yz: { altin: [12, -7, 2, 3, 15, -5, 2], usd: [9, 2, 3, 3, 2, 1, 3], ppf: [-2, -15, 1, 3, -1, -5, 1], bist: [-4, -26, 1, 3, 14, -28, 2], ist: [24, 7, 2, 2, 10, 3, 2] },
  savas: { altin: [-10, -14, 1, 7, -3, -22, 1], usd: [-10, -16, 0, 7, -5, -18, 1], ppf: [-1, -30, 3, 7, 0, -11, 4], bist: [-3, -12, 3, 7, 3, 0, 5], ist: [-2, -14, 1, 4, -2, -10, 1] },
  petrol: { altin: [-3, -15, 5, 12, 1, -15, 6], usd: [-9, -15, 2, 12, -2, -13, 5], ppf: [1, -24, 7, 12, 1, -11, 7], bist: [4, -28, 7, 12, -5, -19, 5], ist: [2, -4, 4, 5, 2, -1, 4] },
  salgin: { altin: [29, null, null, 1, 15, null, null], usd: [9, null, null, 1, 1, null, null], ppf: [-2, null, null, 1, -1, null, null], bist: [-4, null, null, 1, 26, null, null], ist: [7, null, null, 1, 3, null, null] }
};
const KRZ_V = { altin: 'Altın', usd: 'Dolar', ppf: 'PPF', bist: 'Borsa', ist: 'İstanbul konut' };
/* iç siyasetin borsayı bir günde en az %5 düşürdüğü günler: [gün, ilk gün %, üç ay sonra o günün kapanışına göre %] */
const KRZ_SIYASI = [['2003-03-03', -12.5, 14], ['2013-06-03', -10.5, -13], ['2013-12-17', -5.2, -10], ['2015-06-08', -5, -6], ['2016-07-18', -7.1, 3], ['2021-03-22', -9.8, 2], ['2023-05-15', -6.1, 70], ['2025-03-19', -8.7, -5], ['2026-05-21', -6.1, 10]];

/* ---------- yazı yardımcıları ---------- */
const KRZ_AYDE = ['ocakta', 'şubatta', 'martta', 'nisanda', 'mayısta', 'haziranda', 'temmuzda', 'ağustosta', 'eylülde', 'ekimde', 'kasımda', 'aralıkta'], KRZ_DAN = ['tan', 'tan', 'tan', 'dan', 'tan', 'dan', 'dan', 'tan', 'den', 'den', 'dan', 'tan'];
const krzY = (x, d = 0) => `%${virgul(Math.abs(x), d)}`, krzI = (x, d = 0) => (Math.abs(x) < (d ? 0.05 : 0.5) ? '%0' : `${x < 0 ? '−' : '+'}%${virgul(Math.abs(x), d)}`);
const krzYon = (x, d = 0) => `${krzY(x, d)} ${x >= 0 ? 'arttı' : 'düştü'}`;
const krzDen = (t) => { const y = Number(t.slice(0, 4)); return y === Number(bugunIso().slice(0, 4)) ? `${kisaTarih(t)}'${KRZ_DAN[Number(t.slice(5, 7)) - 1]}` : `${kisaTarih(t)} ${y}'${kyEk(y)}`; }; // 30 Eylül'den, 30 Eylül 2026'dan
const krzGun = (t) => Math.max(0, Math.round((parseIso(bugunIso()) - parseIso(t)) / 864e5));
const krzP = (x) => (x < 1 ? '<%1' : `%${virgul(x, 0)}`);
const krzSay = (L) => (L.length < 2 ? L.join('') : `${L.slice(0, -1).join(', ')} ve ${L[L.length - 1]}`);
const krzLi = (L) => `<ul class="krz-li">${L.map((x) => `<li>${x}</li>`).join('')}</ul>`;

/* ---------- seviye ---------- */
const KRZ_SV = ['Sakin', 'İzle', 'Dikkat', 'Alarm', 'Kırmızı kod'];
const krzEt = (id, q) => (q.ek && q.bit && !q.s ? ['Geçti', 'sv0'] : q.s === 3 ? (q.yeni ? ['Alarm', 'sv3'] : ['Sürüyor', 'sv4']) : id === 'deprem' && !q.s ? ['Bilinmez', 'sv0'] : [KRZ_SV[q.s], `sv${q.s}`]);
const krzCip = (id, q) => { const [t, c] = krzEt(id, q); return `<em class="krz-c ${c}">${t}</em>`; };
const krzBas = (q) => q.b || q.bas || '';                                              // son ikazın günü: ilk alarm ya da yeniden sertleştiği gün
const krzListe = (K, f) => KRZ_ID.filter((id) => K.T[id] && f(K.T[id], id));
const krzOncelik = (K) => krzListe(K, (q) => q.s >= 2).sort((a, b) => K.T[b].s - K.T[a].s); // hazırlığı önce gelen türler: sürenler, sonra Dikkat
function krzSoz(K) { // genel durum, bir iki kısa cümle
  const ad = (L) => krzSay(L.map((i) => KRZ_T[i][1])), Y = krzListe(K, (q) => q.yeni), S = krzListe(K, (q) => q.s === 3 && !q.yeni), H = krzListe(K, (q) => q.yuk && q.s < 3), A = krzListe(K, (q) => q.s === 2 && !q.yuk), o = [];
  if (K.kod) o.push(`Son 30 günde ${K.kod.tur.length} ayrı yerde sert hareket oldu: ${krzSay(K.kod.tur.map((i) => KRZ_KISA[i]))}.`);
  o.push(Y.length ? `Yeni alarm: ${ad(Y)}.` : S.length ? 'Yeni alarm yok.' : 'Yeni alarm ve süren kriz yok.');
  if (S.length) o.push(S.length === 1 ? `Süren kriz: ${ad(S)}.` : `${S.length} kriz sürüyor: ${ad(S)}.`);
  if (H.length) o.push(`İhtimali yüksek: ${ad(H)}.`);
  if (A.length) o.push(`Dikkat isteyen: ${ad(A)}.`);
  const R = KRZ_EK.filter((i) => K.T[i].s < 2 && !K.T[i].bit && krzGun(K.T[i].ilk) <= 16); // son taramada listeye girenler
  if (R.length) o.push(R.length === 1 ? `Taramada çıkan yeni risk: ${ad(R)}.` : `Taramada ${R.length} yeni risk çıktı, en önemlisi: ${ad(R.slice(0, 1))}.`);
  return o.join(' ');
}

/* ---------- bir türün durumu ---------- */
function krzNe(id, q) { // listede tek satır
  const s = q.s, sert = q.ia ? `Son sert hareket ${kisaTarih(q.ia)}` : '';
  if (q.h && (q.hb || s < 3) && q.h.k) return esc(q.h.k);
  if (id === 'yz') return s === 3 ? `Nasdaq zirvesinden ${krzY(q.m)} aşağıda` : q.is ? `Nasdaq ${KRZ_AYDE[Number(q.is.slice(5)) - 1]} 3 yılda iki katını geçmişti` : q.y3 !== undefined && q.y3 !== null ? `Nasdaq 3 yılda ${krzYon(q.y3)}` : sert;
  if (id === 'kur') return s === 3 ? `Dolar 3 ayda ${krzYon(q.m)}` : q.is ? 'Rezerv eriyor, karşılık gelmedi' : q.er ? 'Merkez Bankası rezervi eriyor' : s ? sert : q.m === undefined ? '' : `Dolar 3 ayda ${krzYon(q.m, 1)}`;
  if (id === 'borsa') return s === 3 || !s ? (q.m === undefined ? '' : `3 ayda enflasyona göre ${krzYon(q.m)}`) : sert;
  if (id === 'petrol') return q.p ? `Brent ${num(q.p)} $${s === 3 || !sert ? `, 3 ayda ${krzYon(q.m)}` : `, son sıçrama ${kisaTarih(q.ia)}`}` : '';
  if (id === 'dunya') return q.is ? `3 öncü işaretin ${q.is}'${q.is === 2 ? 'si' : 'ü'} yanıyor` : s && s < 3 && q.ia ? `Son sert düşüş ${kisaTarih(q.ia)}` : q.m === undefined ? '' : `S&P 500 zirvesinden ${krzY(q.m)} aşağıda`;
  if (id === 'siyasi') return q.g1 ? `Borsa ${kisaTarih(q.g1[1])} günü ${krzY(q.g1[0], 1)} düştü` : `Son örneği ${kisaTarih(KRZ_SIYASI[KRZ_SIYASI.length - 1][0])} ${KRZ_SIYASI[KRZ_SIYASI.length - 1][0].slice(0, 4)}`;
  if (id === 'savas') return q.x ? `Savaş haberleri 1 yıl ortalamasının ${virgul(q.x, 1)} katı` : '';
  if (id === 'enf') return `Yıllık ${krzY(q.x, 1)}, 6 ayda ${virgul(Math.abs(q.m), 1)} puan ${q.m >= 0 ? 'çıktı' : 'indi'}`;
  if (id === 'konut') { const m = Math.min(...[q.x, q.m].filter((x) => x !== null && x !== undefined)); return `12 ayda enflasyona göre ${krzYon(m)}`; }
  return id === 'fon' ? 'Yeni kapanan kurum yok' : id === 'salgin' ? 'Uluslararası acil durum yok' : 'Önceden işareti yok';
}
function krzNeden(id, q) { // ayrıntıda bir iki cümle
  const n = (x) => krzNe(id, { ...q, ...x }), ek = [];
  if (q.h) ek.push(esc(q.h.m));
  if (id === 'yz') { ek.push(q.is ? `Nasdaq ${KRZ_AYDE[Number(q.is.slice(5)) - 1]} üç yıl önceki değerinin iki katını geçti. Bu işaret 6 ay geçerli sayılıyor.` : `Nasdaq 3 yılda ${krzYon(q.y3 || 0)}; işaret %100'de yanıyor.`); if (q.en) ek.push(`Zirvesinden en çok ${krzY(q.en[0])} düştü (${kisaTarih(q.en[1])}), şimdi ${krzY(q.m)} aşağıda.`); }
  if (id === 'kur' && q.s === 3) { if (q.x !== undefined) ek.push(`Dolar son 10 iş gününde ${(q.x < 0) === (q.m < 0) ? krzY(q.x, 1) : krzYon(q.x, 1)}, 3 ayda ${krzYon(q.m, 1)}.`); if (q.er) ek.push('Merkez Bankası rezervi de eriyor.'); }
  if (id === 'kur' && q.s < 3) { if (q.er) ek.push(q.is ? 'Merkez Bankası rezervi eriyor ve buna faizle karşılık vermiyor. Geçmişte bunun ardından dolar sıçradı.' : "Merkez Bankası rezervi eriyor ama bankalara verdiği parayı pahalılaştırarak karşılık verdi. Geçmişte böyle olunca dolar çoğunlukla sakin kaldı."); if (q.m !== undefined) ek.push(`Dolar 3 ayda ${krzYon(q.m, 1)}.`); }
  if (id === 'borsa' && q.m !== undefined) ek.push(`BIST100 3 ayda enflasyona göre ${krzYon(q.m)}${q.en && q.en[0] < q.m - 2 ? `; en kötüsü ${kisaTarih(q.en[1])} günü ${krzY(q.en[0])} idi` : ''}.`);
  if (id === 'petrol' && q.p) ek.push(`Brent ${num(q.p)} $, 3 ayda ${krzYon(q.m)}${q.en && q.en[0] > 30 && q.m < 30 ? `; ${kisaTarih(q.en[1])} günü 3 aylık artış ${krzY(q.en[0])} olmuştu` : ''}.`);
  if (id === 'dunya' && q.m !== undefined) ek.push(`S&P 500 son 12 ayın zirvesinden ${krzY(q.m)} aşağıda. ${q.say ? `Üç öncü işaretten ${q.say[0] ? `${q.say[0]} tanesi` : 'hiçbiri'} yanıyor.` : ''}`);
  if (id === 'savas' && q.x) ek.push(`Gazetelerdeki savaş haberleri son 1 yılın ortalamasının ${virgul(q.x, 1)} katı.`);
  if (id === 'enf') ek.push(`${n({})}.${q.k3 >= 8 ? ` Dolar 3 ayda ${krzY(q.k3)} arttı; bu enflasyonu hızlandırabilir.` : ''}`);
  if (id === 'konut') { const a = q.x, b = q.m, var2 = (x) => x !== null && x !== undefined; ek.push(var2(a) && var2(b) ? `Ev fiyatı 12 ayda enflasyona göre İstanbul'da ${(a < 0) === (b < 0) ? krzY(a, 1) : krzYon(a, 1)}, Türkiye genelinde ${krzYon(b, 1)}.` : `Ev fiyatı 12 ayda enflasyona göre ${krzYon(var2(a) ? a : b, 1)}.`); }
  if (id === 'siyasi' && (q.g1 || !q.h)) ek.push(q.g1 ? `Borsa ${kisaTarih(q.g1[1])} günü ${krzY(q.g1[0], 1)} düştü. Nedeni iç siyasetse bu bir siyasi şoktur; neden haberlerden ayda iki kez işlenir.` : 'Son 30 günde borsada bir günlük sert düşüş olmadı.');
  if (id === 'fon' && !q.h) ek.push('Haberlerde yeni kapanan banka ya da fon yok.');
  if (id === 'salgin' && !q.h) ek.push('Dünya Sağlık Örgütü’nün geçerli bir acil durum ilanı yok.');
  if (id === 'deprem' && !q.h) ek.push('Depremin gününü ya da ayını önceden bildiren bir işaret yok. Bu yüzden burada seviye değil, yalnız hazırlık var.');
  return ek.join(' ') || 'Bugünkü ölçüm alınamadı, son bilinen durum yazıyor.';
}
const krzHaberTarih = () => { const K = KRZ(); return K && K.hbt ? kisaTarih(K.hbt) : ''; };

/* ölçek: bugünkü değer eşiğe ne kadar yakın */
function krzOlcek(ad, x, yaz, T) { // T: [[eşik, ad, renk]]
  const v = Math.max(0, x), ust = Math.max(T[T.length - 1][0] * 1.22, v * 1.04), y = (a) => (Math.min(1, a / ust) * 100).toFixed(1), gec = T.filter((t) => v >= t[0]).pop();
  return `<div class="krz-o"><span>${ad}</span><b class="${gec ? gec[2] : ''}">${yaz}</b><span class="krz-ol" aria-hidden="true"><i class="${gec ? gec[2] : ''}" style="width:${y(v)}%"></i>${T.map(([a]) => `<u style="left:${y(a)}%"></u>`).join('')}</span><span class="krz-on">${T.map(([a, t]) => `<small style="left:${y(a)}%">${t}</small>`).join('')}</span></div>`;
}
function krzOlcekler(id, q) {
  const e = (x) => (x === undefined || x === null ? null : x), A = (a, b, br = '%') => [[a, `Dikkat ${br === '%' ? `%${a}` : `${a} ${br}`}`, 'am'], [b, `Alarm ${br === '%' ? `%${b}` : `${b} ${br}`}`, 'dn']], o = [];
  if (e(q.x) === null) return '';
  if (id === 'kur') o.push(krzOlcek('Dolar, 10 iş gününde', q.x, krzI(q.x, 1), A(4, 8)), krzOlcek('Dolar, 3 ayda', q.m, krzI(q.m, 1), [[15, 'Kriz %15', 'dn']]));
  if (id === 'borsa') o.push(krzOlcek('Borsa, 10 iş gününde', -q.x, krzI(q.x, 1), A(10, 15)), krzOlcek('Borsa, 3 ayda', -q.m, krzI(q.m, 1), [[20, 'Kriz %20', 'dn']]));
  if (id === 'dunya') o.push(krzOlcek('S&P 500, 20 iş gününde', -q.x, krzI(q.x, 1), A(8, 12)), krzOlcek('Zirvesine uzaklık', -q.m, krzI(q.m, 1), [[20, 'Kriz %20', 'dn']]));
  if (id === 'yz') o.push(krzOlcek('Nasdaq, 20 iş gününde', -q.x, krzI(q.x, 1), A(10, 15)), krzOlcek('Zirvesine uzaklık', -q.m, krzI(q.m, 1), [[25, 'Kriz %25', 'dn']]), e(q.y3) === null ? '' : krzOlcek('Nasdaq, 3 yılda', q.y3, krzI(q.y3), [[100, 'İşaret %100', 'am']]));
  if (id === 'petrol') o.push(krzOlcek('Brent, 20 iş gününde', q.x, krzI(q.x, 1), A(20, 35)), krzOlcek('Brent, 3 ayda', q.m, krzI(q.m, 1), [[30, 'Kriz %30', 'dn']]));
  if (id === 'savas') o.push(krzOlcek('Savaş haberleri, son 7 gün ÷ son 1 yıl', q.x, `${virgul(q.x, 1)} kat`, A(2, 3, 'kat')), krzOlcek('Son 30 gün ÷ önceki 5 yıl', q.m, `${virgul(q.m, 1)} kat`, [[1.75, 'Kriz 1,75 kat', 'dn']]));
  if (id === 'enf') o.push(krzOlcek('Yıllık enflasyon, 6 ayda', q.m, `${q.m >= 0 ? '+' : '−'}${virgul(Math.abs(q.m), 1)} puan`, [[10, 'Kriz 10 puan', 'dn']]), e(q.k3) === null ? '' : krzOlcek('Dolar, 3 ayda', q.k3, krzI(q.k3, 1), [[8, 'İzle %8', 'am']]));
  if (id === 'konut') ['x', 'm'].forEach((k) => { if (e(q[k]) !== null) o.push(krzOlcek(`${k === 'x' ? 'İstanbul' : 'Türkiye'}, 12 ayda`, -q[k], krzI(q[k], 1), [[5, 'İzle %5', 'am'], [10, 'Kriz %10', 'dn']])); });
  return o.join('');
}

/* ---------- ihtimal ---------- */
function krzIhtNeden(id, q) { // bu yüzde nereden geliyor?
  const t = KRZ_G && KRZ_G.T[id], n = t && t.E ? t.E.length : 0, y = n ? Math.round((Number(bugunIso().slice(0, 4)) * 12 + Number(bugunIso().slice(5, 7)) - Number(t.bas.slice(0, 4)) * 12 - Number(t.bas.slice(5, 7))) / 12) : 0, a = n ? `${t.bas.slice(0, 4)}'${kyEk(Number(t.bas.slice(0, 4)))} beri, ${y} yılda ${n} kez başladı.` : '';
  const isr = !q.is ? '' : id === 'yz' ? " Nasdaq 3 yılda iki katına çıktıktan sonraki 1 yılda bu düşüş daha sık geldi: 1971'den beri böyle biten 7 dönemin 4'ünde, 7 ile 16 ay sonra." : id === 'petrol' ? ' Savaş haberleri 5 yıllık ortalamasının 1,5 katını geçtiği aylardan sonraki 1 yılda petrol daha sık sıçradı; yüzde bu yüzden yüksek.' : id === 'dunya' ? ' Üç öncü işaretten en az ikisi yanıyor (ABD kısa vadeli faizi uzun vadeliyi geçti, şirket borçlanması pahalandı, finansal koşullar sıkılaştı); böyle zamanlarda daha sık oldu.' : " Rezerv erirken Merkez Bankası karşılık vermediğinde, 2002'den beri 4 kezin 4'ünde dolar sıçradı. Örnek az olduğu için %100 değil %80 yazıyor.";
  if (id === 'salgin') return "Araştırmalar Covid büyüklüğünde bir salgının herhangi bir yılda çıkma ihtimalini yaklaşık %2 hesaplıyor (PNAS, 2021).";
  if (id === 'deprem') return "Araştırmalar Marmara'da 7,3 ve üstü bir deprem için 30 yılda %35-47 veriyor; bu, yılda %1,5-2 eder.";
  return `${a}${isr}`;
}
const KRZ_ONEM = [['Olursa etkisi', ['bütçene hafif dokunur', 'bütçeni ya da bir yatırımını zorlar', 'parana ulaşamazsın ya da varlıkların sert düşer']], ['Ne kadar yakın?', ['şimdilik uzak bir ihtimal', 'başka ülkede oldu ya da kararı yolda', "Türkiye'de başladı"]], ['Kanıtı', ['uzman görüşü', 'resmî kurum uyarısı', 'belgelenmiş olay ya da resmî rakam']]];
const KRZ_ONOT = `<p>On iki tür sabittir. Bunların dışında kalan riskleri ayda iki kez yapılan haber taraması arar.</p><p>Taramayı yapan yapay zekâ her riske üç not verir (1-3): olursa etkisi, ne kadar yakın olduğu, kanıtı. Uygulama bunları 10 üzerinden tek puana çevirir; etki en ağır basar. Puanı 5'in altında kalan listeye girmez, 45 gün doğrulanmayan kendiliğinden düşer.</p><p>Önem bir ihtimal değildir. Bu olayların sayılabilecek geçmişi olmadığı için yüzde yazmıyorum.</p><p>Her risk için en az iki ayrı kaynak aranır; söylenti tek başına yetmez. Türkiye'de gerçekleşirse «Alarm» olur ve Bugün ekranına çıkar.</p>`;
function krzOnemKart(q) {
  return `<div class="card">${kb('Ne kadar önemli?', { i: bi('krzonem', 'Önem puanı', KRZ_ONOT) })}<div class="krz-on10"><b>${q.puan}<small>/10</small></b><div>${KRZ_ONEM.map(([ad, S], i) => `<div class="krz-no"><span>${ad}<small>${S[q.p[i] - 1]}</small></span><i class="n${q.p[i]}" role="img" aria-label="3 üzerinden ${q.p[i]}"><u></u><u></u><u></u></i></div>`).join('')}</div></div><div class="note" style="margin-top:10px">Önem, ihtimal demek değildir. Sayılacak kadar örneği olmadığı için yüzde yazmıyorum.</div></div>`;
}
function krzIhtKart(id, q) {
  if (q.ek) return krzOnemKart(q);
  const [y, a, n] = q.i, t = KRZ_G && KRZ_G.T[id], gec = id !== 'siyasi' && t && t.E && t.E.length ? dok('krzdon_' + id, 'Hangi aylarda?', `${KRZ_T[id][0]}: başladığı aylar`, `<p>${t.E.map((x) => (id === 'fon' ? { '2000-01': '2000-2001 bankacılık krizi', '2003-07': 'Temmuz 2003, İmar Bankası', '2026-09': 'Eylül 2026, yatırım fonları' }[x] || kyAy(x) : kyAy(x))).join(', ')}</p><p>${KRZ_T[id][2]} Üç aydan kısa aralar aynı kriz sayılır.</p>`) : '';
  const kol = (ad, p, m) => `<div><small>${ad}</small><b>${krzP(p)}</b>${ihNk(p, p, m !== null && m !== p ? m : 0, m !== null && p >= 2 * m && p >= 40 ? 'am' : '')}</div>`;
  return `<div class="card">${kb(q.s === 3 ? 'Yenisi başlar mı?' : 'Ne sıklıkta gelir?', { i: bi('krziht', 'Yüzdeler nasıl bulundu?', KRZ_NOT) })}<div class="krz-ih">${kol('1 ay içinde', a, null)}${kol('1 yıl içinde', y, n)}</div>${y !== n ? `<div class="krz-nr">Çizgi normali gösterir: <b>%${n}</b></div>` : ''}<div class="small sub">${krzIhtNeden(id, q)} ${gec}</div></div>`;
}
const KRZ_NOT = "<p>Yüzde bir tahmin değil, geçmişteki sıklıktır: krizde olunmayan ayların yüzde kaçında sonraki 1 ay ya da 1 yıl içinde böyle bir kriz başladı?</p><p>Yirmi öncü işareti geçmişte sınadım, altısı fark yarattı. Onlardan biri yanınca o zamanki sıklık yazılır, yanında normali gösterilir. Hiçbiri «kriz şu ay gelecek» diyemedi.</p><p>Örnek azdır, yüzdeleri kabaca oku. Yeni kriz oldukça ya da yıllar krizsiz geçtikçe kendiliğinden değişir.</p>";

/* ---------- sana etkisi ---------- */
function krzEtki(id, q) { // { n, L: [{ ad, tutar, o, k }], top }: benzer krizlerdeki ortanca ve en kötü, portföyüne uygulanmış
  const E = KRZ_E[id]; if (!E) return null; const V = degerleme(pfOku()), s = q.s === 3 ? 4 : 0;
  const L = [['bist', 'Hisselerin', V.hisse], ['ppf', "PPF'deki paran", V.ppf], ['altin', 'Altının', V.altin]].filter((x) => x[2] > V.toplam * 0.005 && x[2] > 0.5).map(([k, ad, t]) => ({ k, ad, t, o: E[k][s], kot: E[k][s + 1], n: E[k][3] }));
  return { n: E.bist[3], sur: s > 0, gec: s > 0 && krzGun(krzBas(q)) > 100, L, toplam: V.toplam, top: L.reduce((a, x) => a + x.t * x.o / 100, 0) };
}
const krzTl = (x) => { const y = Math.abs(x) >= 1e5 ? 1000 : Math.abs(x) >= 1000 ? 100 : 10, z = Math.round(x / y) * y; return z === 0 ? '0 TL' : `${z < 0 ? '−' : '+'}${tl(Math.abs(z))}`; };
function krzEtkiSoz(id, q) { // tek cümle, Bugün kartında
  if (q.ek) return `<b>Sana etkisi:</b> ${esc(q.et)}`;
  const V = degerleme(pfOku()); if (!(V.toplam > 0)) return '';
  if (id === 'siyasi') return V.hisse > 0.5 ? `<b>Sana etkisi:</b> geçmişteki 9 siyasi şokta borsa ilk gün tipik olarak %7 düştü; senin hisselerinde yaklaşık <span class="nw">${krzTl(-0.071 * V.hisse)}</span>.` : 'Şu an hissen yok; borsadaki ilk gün düşüşü portföyünü etkilemez.';
  const E = krzEtki(id, q); if (!E || !E.L.length) return ''; const p = E.top / E.toplam * 100;
  return `<b>Sana etkisi:</b> ${E.n === 1 ? '2020 salgınında' : `benzer ${E.n} krizde`} portföyünün alım gücü ${E.sur ? 'ilk 3 ayda' : '3 ay öncesinden 3 ay sonrasına'} ${Math.abs(p) < 0.5 ? 'tipik olarak belirgin değişmezdi' : `${E.n === 1 ? '' : 'tipik olarak '}<span class="nw">${krzTl(E.top)} (${krzI(p)})</span> değişirdi`}.`;
}
function krzEtkiKart(id, q) {
  if (q.ek) return `<div class="card">${kb('Sana etkisi')}<div class="small krz-nd">${esc(q.et)}</div></div>`;
  const V = degerleme(pfOku()), K = KRZ(), bas = (ic, i = '') => `<div class="card">${kb('Sana etkisi', { i })}${ic}</div>`, sat = (ad, alt, d, c = '') => `<div class="krz-e"><span>${ad}${alt ? `<small>${alt}</small>` : ''}</span><b class="${c}">${d}</b></div>`;
  if (id === 'siyasi') return bas(V.hisse > 0.5 ? `${sat('Hisselerin', `${tl(V.hisse)}, ilk gün tipik`, krzTl(-0.071 * V.hisse), 'dn')}${sat('Hisselerin', 'en kötü ilk gün (3 Mart 2003)', krzTl(-0.125 * V.hisse), 'dn')}<div class="note" style="margin-top:8px">Üç ay sonra 9 kezin 5'inde borsa o günün üstündeydi. İlk gün satmak çoğu zaman dipte satmak oldu.</div>` : '<div class="small sub">Şu an hissen yok; ilk gün düşüşü portföyünü etkilemez.</div>');
  if (id === 'fon') { const S = (K.sinir && K.sinir.tmsf) || {}, y = bugunIso().slice(0, 4), bu = S[y]; return bas(`${V.ppf > 0.5 ? sat("PPF'deki paran", 'devlet güvencesi yok, fonun kendi varlıklarına bağlı', tl(V.ppf)) : ''}${bu ? sat('Banka mevduatında güvence', `kişi ve banka başına, ${y}`, tl(bu)) : ''}<div class="small sub" style="margin-top:8px">Fonun kapatılırsa para bir süre kilitlenir: 17 Eylül 2026'da kapatılan fonlarda ara ödemeler 27 Kasım'da tamamlandı, kalanı bekliyor. Paranın hepsi tek fondaysa hepsi birden kilitlenir.</div>`); }
  if (id === 'deprem') return bas(`<div class="small sub">${K.sinir && K.sinir.dask ? `Zorunlu deprem sigortası (DASK) bir konut için en çok <b class="nw">${tl(K.sinir.dask)}</b> öder. Evini yeniden yapmak bundan pahalıysa fark sende kalır; konut sigortası bu farkı kapatabilir.` : 'Evinin sigortası yeniden yapım bedelini karşılıyor mu, poliçenden bak.'}</div>`);
  const E = krzEtki(id, q); if (!E) return '';
  const nas = `<p>Rakamlar alım gücüdür: enflasyon düşülmüş. ${E.sur ? 'Kriz başladığı için krizin başladığı aydan 3 ay sonrasına bakılıyor.' : 'Krizden 3 ay öncesinden 3 ay sonrasına bakılıyor.'}</p><p>«Tipik» ortadaki krizdir, «en kötü» tek bir krizde görülen en kötü sonuç. Satırların en kötüsü ayrı krizlerden gelir, toplanmaz.</p><p>Hiç dokunmasaydın diye hesaplandı. Kural ay sonunda hisseyi satıp parayı PPF'ye ya da altına geçirebilir.</p>`;
  if (!E.L.length) return bas('<div class="small sub">Portföyünü girersen etkisini TL olarak yazarım. Yüzdeleri aşağıdaki tabloda.</div>');
  let h = E.L.map((x) => sat(x.ad, `${tl(x.t)}${x.kot === null ? '' : `, en kötü ${krzTl(x.t * x.kot / 100)}`}`, krzTl(x.t * x.o / 100), Math.abs(x.t * x.o) < 50 ? '' : x.o < 0 ? 'dn' : 'up')).join('');
  if (E.L.length > 1) h += sat('Toplam, tipik', tl(E.toplam), `${krzTl(E.top)}`, E.top < 0 ? 'dn' : 'up').replace('krz-e', 'krz-e t');
  if (id === 'konut' && typeof kyBaglam === 'function') { const C = kyBaglam(), B = C && kyBenAyar(), R = B && kyBenHesap(C, B); if (R && R.deger) h += sat('Evin', `yaklaşık ${tl(Math.round(R.deger / 1000) * 1000)}; borcun aynı kalır`, krzTl(R.deger * KRZ_E.konut.ist[E.sur ? 4 : 0] / 100), 'dn'); }
  const nere = `${E.n === 1 ? '2020 salgınında' : `benzer ${E.n} krizde`} ${E.sur ? 'başladıktan sonraki 3 ayda' : '3 ay öncesinden 3 ay sonrasına'} tipik değişim`;
  return bas(`<div class="small sub" style="margin:-2px 0 6px">${E.gec ? `Kriz ${krzGun(krzBas(q))} gündür sürüyor, ilk darbe geride kaldı. Yeniden sertleşirse beklenen, ${nere}:` : `${nere.charAt(0).toLocaleUpperCase('tr')}${nere.slice(1)}:`}</div>${h}${['kur', 'borsa'].includes(id) ? `<button class="lnk" style="margin-top:4px" data-act="krzProva" data-v="${id}">Kriz provası: geçmiş krizleri dene</button>` : ''}`, bi('krzetki', 'Sana etkisi', nas));
}

/* ---------- geçmişte ne oldu? ---------- */
function krzGecmisKart(id) {
  const T = (L, b, iki = '') => `<div class="dz-t${iki} h">${b.map((x) => `<span>${x}</span>`).join('')}</div>${L.join('')}`, z = (x) => (x === null ? '–' : krzI(x)), c = (x) => (x > 2 ? 'up' : x < -2 ? 'dn' : '');
  if (id === 'siyasi') return `<div class="card">${kb('Geçmişte ne oldu?')}${T(KRZ_SIYASI.slice().reverse().map((x) => `<div class="dz-t dz-t2"><span>${kisaTarih(x[0])} ${x[0].slice(0, 4)}</span><span class="dn">${krzI(x[1])}</span><span class="${c(x[2])}">${krzI(x[2])}</span></div>`), ['siyasi şokun günü', 'ilk gün', '3 ay sonra'], ' dz-t2')}<div class="note" style="margin-top:8px">BIST100, TL olarak. Üçüncü sütun ilk günün kapanışına göre.</div></div>`;
  const E = KRZ_E[id]; if (!E) return '';
  const S = Object.entries(E).sort((a, b) => b[1][0] - a[1][0]), iyi = S.filter(([, v]) => v[3] >= 4 && v[2] / v[3] >= .7).map(([k]) => KRZ_V[k].toLocaleLowerCase('tr').replace('ppf', 'PPF').replace('istanbul', 'İstanbul')), kotu = S.filter(([, v]) => v[3] >= 4 && v[2] / v[3] <= .3).map(([k]) => KRZ_V[k].toLocaleLowerCase('tr').replace('ppf', 'PPF').replace('istanbul', 'İstanbul')), n = E.bist[3];
  const soz = n < 4 ? `Yalnız ${n} örnek var, sonuç çıkarmaya yetmez.` : `${iyi.length ? `Krizden önce tutanı çoğunlukla koruyan: <b>${krzSay(iyi)}</b>.` : 'Hiçbir varlık çoğunlukla korumadı.'}${kotu.length ? ` Korumayan: ${krzSay(kotu)}.` : ''}`;
  return `<div class="card">${kb('Geçmişte ne oldu?')}<div class="small sub" style="margin:-2px 0 10px">${soz}</div>${T(S.map(([k, v]) => `<div class="dz-t"><span>${KRZ_V[k]}${v[3] === n ? '' : `<small>${v[3]} kriz</small>`}</span><b class="${c(v[0])}">${z(v[0])}</b><span>${z(v[1])}</span><span>${z(v[4])}</span></div>`), ['alım gücü', 'önceden tutan', 'en kötü', 'kriz ayında alan'])}
    <div class="note" style="margin-top:8px">${n === 1 ? '2020 salgını' : `${n} kriz`}, enflasyon düşülmüş. Önceden tutan: 3 ay öncesinden 3 ay sonrasına. Kriz ayında alan: o aydan 3 ay sonrasına.</div></div>`;
}

/* ---------- hazırlık ---------- */
const krzHaz = () => { const o = store.get('krzHaz', null); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; };
function krzRakam(id, i) { // Hane bütçem doluysa maddeyi rakamla yanıtlar: { ok: true, false ya da null (yalnız bilgi), t }
  const k = id + i, K = KRZ(), S = (K && K.sinir) || {}, H = typeof hnOku === 'function' ? hnOku() : null, var_ = H && hnTam(H), gid = var_ ? H.gider + (H.taksit || 0) : 0, y = (t) => tl(Math.round(t / 100) * 100);
  const kenar = (ay, t, ad) => (H.nakit >= t ? { ok: true, t: `Kenardaki paran ${y(H.nakit)}; ${ad} ${y(t)}` } : { ok: false, t: `${ad} ${y(t)}, sende ${y(H.nakit)}. Eksik ${y(t - H.nakit)}` });
  if (k === 'fon1' && S.tmsf) { const a = bugunIso().slice(0, 4), b = String(Number(a) + 1); return S.tmsf[a] ? { ok: null, t: `${a} sınırı kişi ve banka başına ${tl(S.tmsf[a])}${S.tmsf[b] ? `, 1 Ocak'tan sonra ${tl(S.tmsf[b])}` : ''}. PPF bu güvencede değil` } : null; }
  if (!var_) return null;
  if (k === 'kur2') return kenar(3, 3 * gid, '3 aylık giderin');
  if (k === 'salgin0') { const r = kenar(3, 3 * gid, '3 aylık giderin'); return r.ok ? { ok: true, t: `Kenardaki paran ${virgul(H.nakit / gid, 1)} aylık giderine yetiyor` } : r; }
  if (k === 'fon2') return { ok: null, t: `Bir aylık giderin ${y(gid)}` };
  if (k === 'konut0' && H.taksit > 0) { const p = H.taksit / H.gelir * 100; return { ok: p <= 33.4, t: `Taksitin gelirinin ${krzY(p)} kadarı` }; }
  if (k === 'konut1' && H.taksit > 0) return kenar(6, 6 * H.taksit, '6 aylık taksitin');
  return null;
}
function krzMaddeler(id) { // [{ k, t, R, d: tamam mı, oto, eski }]
  const h = krzHaz(), sinir = kyAyEkle(bugunIso(), -12);
  return KRZ_L[id].g.map((t, i) => { const k = id + i, R = krzRakam(id, i), oto = !!(R && R.ok !== null), is = typeof h[k] === 'string' ? h[k] : '', eski = !!is && is < sinir; return { k, t, R, oto, eski: eski && !oto, d: oto ? R.ok : !!is && !eski }; });
}
const krzSayim = (ids) => { const L = ids.flatMap(krzMaddeler); return [L.filter((x) => x.d).length, L.length]; };
function krzTik(id) {
  return `<div class="krz-ml">${krzMaddeler(id).map((x) => { const alt = x.R ? x.R.t : x.eski ? 'Bir yıl önce işaretlemiştin, yeniden bak' : '', ic = `<i aria-hidden="true"></i><span>${x.t}${alt ? `<small class="${x.oto && !x.d ? 'am' : ''}">${alt}</small>` : ''}</span>`;
    return x.oto ? `<div class="krz-m oto${x.d ? ' on' : ' ek'}">${ic}</div>` : `<button class="krz-m${x.d ? ' on' : ''}" data-act="krzHaz" data-k="${x.k}" aria-pressed="${x.d}">${ic}</button>`; }).join('')}</div>`;
}
function krzHazKart(id, q) { // ayrıntı ekranında
  const L = KRZ_L[id], [a, n] = krzSayim([id]), sur = q.s === 3, H = typeof hnOku === 'function' && ['kur', 'konut', 'salgin', 'fon'].includes(id) && !hnTam(hnOku());
  const g = `<h4 class="krz-h">${sur ? 'Güvencen tam mı?' : 'Şimdiden güvenceye al'}<span>${a}/${n}</span></h4>${krzTik(id)}${H ? '<button class="lnk" data-act="hnDegis">Hane bütçeni gir, eksiğini TL olarak yazayım</button>' : ''}`, b = `<h4 class="krz-h">${sur ? 'Şimdi yap' : 'Başlarsa yap'}</h4>${krzLi(L.b)}`, k = `<h4 class="krz-h">Kaçın</h4><div class="krz-kc">${krzLi(L.k)}</div>`;
  return `<div class="card">${kb(sur ? 'Ne yapmalıyım?' : 'Hazırlık')}${sur ? b + k + g : g + b + k}${L.not ? `<div class="note" style="margin-top:12px">${L.not}</div>` : ''}</div>`;
}

/* ---------- ekranlar ---------- */
const krzOlcer = (g) => `<div class="krz-g" role="img" aria-label="Genel seviye: ${KRZ_SV[g]}">${KRZ_SV.map((t, i) => `<span class="${i === g ? `on sv${i}` : i < g ? 'gec' : ''}"><i></i>${t}</span>`).join('')}</div>`;
function krzSatir(id, q, cip = true) {
  const [y, a, n] = q.i, sur = q.s === 3 && q.bas ? `${krzDen(q.bas)} beri. ` : '';
  if (q.ek) return `<a class="krz-r ek" href="#kriz/${id}"><span><b>${KRZ_T[id][0]}</b>${cip ? krzCip(id, q) : ''}<small>${sur}${krzNe(id, q)}</small></span><span class="y">${q.puan}<small>/10</small><i class="krz-b" aria-hidden="true"><i class="${q.puan >= 8 ? 'am' : ''}" style="width:${q.puan * 10}%"></i></i></span></a>`;
  return `<a class="krz-r" href="#kriz/${id}"><span><b>${KRZ_T[id][0]}</b>${cip ? krzCip(id, q) : ''}<small>${sur}${krzNe(id, q)}</small></span><span>${krzP(a)}</span><span class="y">${krzP(y)}${ihNk(y, y, y !== n ? n : 0, q.yuk ? 'am' : '')}</span></a>`;
}
function krzDurum(K) {
  const sir = (L) => L.sort((a, b) => K.T[b].i[0] - K.T[a].i[0] || K.T[b].i[1] - K.T[a].i[1]), Y = sir(krzListe(K, (q) => q.yeni)), S = sir(krzListe(K, (q) => q.s === 3 && !q.yeni)), I = sir(krzListe(K, (q) => !q.ek && (q.s === 1 || q.s === 2))).sort((a, b) => K.T[b].s - K.T[a].s), N = sir(krzListe(K, (q) => !q.ek && !q.s)), R = KRZ_EK.filter((i) => K.T[i].s < 3), el = (K.tara && K.tara.el) || [], H = krzListe(K, (q) => q.yuk && q.s < 3), bas = Y[0] || H[0] || S[0] || I[0], O = krzOncelik(K), [a, n] = krzSayim(O.length ? O : KRZ_ID);
  const neden = !Y.length && H.length ? H.map((i) => `${KRZ_T[i][0]} için 1 yıllık ihtimal ${krzP(K.T[i].i[0])}, normali %${K.T[i].i[2]}: ${krzNe(i, K.T[i])}.`).join(' ') : bas ? `${krzNe(bas, K.T[bas])}.` : '';
  const ben = K.g >= 3 ? 'Kural dışı alım satım yapma; hisse ve altın kararını yine ay sonunda verirsin. Aşağıda türe dokun: ne yapacağın sırayla yazıyor.' : `Alım satım kuralın değişmez${D.nextMonthEnd ? `, sıradaki karar ${kisaTarih(D.nextMonthEnd)}` : ''}. ${O.length ? 'Süren ve ihtimali yüksek krizler' : 'Bütün türler'} için ${n} hazırlıktan ${a === n ? 'hepsi tamam' : a ? `${a} tanesi tamam` : 'henüz hiçbiri tamam değil'}.`;
  const nas = `<p><b>1 ay, 1 yıl:</b> o krizin bu süre içinde yeniden başlama sıklığı. Sağdaki on noktada gri çizgi normali gösterir; dolu noktalar çizgiyi geçtiyse şimdi olağandan yüksektir.</p><p><b>Seviye</b> ise şu an başlayıp başlamadığını söyler:</p>${bks('İzle', 'hafif işaret')}${bks('Dikkat', 'sert hareket ya da çok yüksek ihtimal')}${bks('Alarm', 'çok sert hareket ya da kriz koşulu oluştu')}${bks('Kırmızı kod', '30 günde en az 4 türde sert hareket')}<div class="yol-k">Süren kriz, 30 gün boyunca yeni sert hareket olmayıp koşulu da kalkınca «geçti» sayılır. Genel seviye yalnız yeni alarmla yükselir.</div><div class="yol-k">Hiçbiri «sat» demek değildir. Yatırım tavsiyesi değildir.</div>`;
  const gr = (ad, L, cip, c = '') => (L.length ? `<h3 class="nb-h${c}">${ad}</h3>${L.map((i) => krzSatir(i, K.T[i], cip)).join('')}` : '');
  return `<div class="card">${kb('Şu an', { i: bi('krznas', 'Nasıl okunur?', nas), sag: kisaTarih(K.t) })}${krzOlcer(K.g)}${ucSatir(krzSoz(K), neden, ben)}</div>
    <div class="card krz-ls">${kb('Ne kadar olası?')}<div class="krz-r h"><span>Kriz türü</span><span>1 ay</span><span>1 yıl</span></div>${gr('Yeni alarm', Y, false, ' krz-hk')}${gr('Sürüyor', S, false, ' krz-hk')}${gr('Öne çıkan', I, true)}${gr('Sakin', N, false)}</div>
    ${R.length || el.length ? `<div class="card krz-ls">${kb('Taramada çıkan yeni riskler', { i: bi('krzonem', 'Önem puanı', KRZ_ONOT) })}<div class="krz-r ek h"><span>Önemine göre sıralı</span><span>önem</span></div>${R.length ? R.map((i) => krzSatir(i, K.T[i])).join('') : '<div class="small sub">Son taramada listeye girecek yeni bir risk çıkmadı.</div>'}${el.length ? `<details class="nb-dn" data-kat="krzel"${ACIK.krzel ? ' open' : ''}><summary>Bakıldı, önemi 5'in altında kaldı: ${el.length}</summary><div>${el.map((x) => `<div class="krz-e"><span>${esc(x[0])}<small>${esc(x[2])}</small></span><b>${Number(x[1])}</b></div>`).join('')}</div></details>` : ''}</div>` : ''}
    <div class="note ky-alt-not">Türe dokun: neden, sana etkisi, ne yapmalı, geçmişte ne oldu. Savaş, salgın, fon ve siyaset haberlerden ayda iki kez güncellenir${K.hbt ? `, son ${kisaTarih(K.hbt)}` : ''}.${K.tara && K.tara.t ? ` Yeni riskler de aynı gün aranır, son ${kisaTarih(K.tara.t)}.` : ''}</div>`;
}
function krzHazirlik(K) {
  const O = krzOncelik(K), D2 = KRZ_ID.filter((i) => !O.includes(i)), [a, n] = krzSayim(KRZ_ID), [oa, on] = krzSayim(O), kal = O.flatMap(krzMaddeler).find((x) => !x.d);
  const k = (id) => { const q = K.T[id], [x, y] = krzSayim([id]); return `<div class="card">${kb(KRZ_T[id][0], { sag: `${x}/${y}` })}<div class="krz-ha">${krzCip(id, q)}<span>${krzNe(id, q)}</span></div>${krzTik(id)}<a class="lnk" href="#kriz/${id}">${q.s === 3 ? 'Şimdi yapılacaklar, kaçınılacaklar' : 'Başlarsa yapılacaklar, kaçınılacaklar'}</a></div>`; };
  return `<div class="card">${kb('Hazırlık', { sag: `${a}/${n}` })}<div class="prog" role="img" aria-label="${n} hazırlığın ${a} tanesi tamam"><i style="width:${a / n * 100}%"></i></div><div class="small sub" style="margin-top:12px">${O.length ? `Önce süren ve ihtimali yüksek olanlar: ${oa}/${on}. ` : ''}${kal ? `Sıradaki: <b>${kal.t}</b>.` : 'Öncelikli olanların hepsi tamam.'}</div><div class="note" style="margin-top:8px">Yaptığına dokun, işaretlensin. İşaretler yalnız bu telefonda durur; «Yedek al» dersen yedek dosyana da girer. Bir yıl sonra yeniden sorarım.</div></div>
    ${O.map(k).join('')}${D2.length ? `<div class="bolum"><h2>Öbür krizler</h2></div>${grup(...D2.map((id) => { const [x, y] = krzSayim([id]); return katla(`krzh_${id}`, KRZ_T[id][0], `${x}/${y}`, `${krzTik(id)}<a class="lnk" href="#kriz/${id}">Başlarsa yapılacaklar, kaçınılacaklar</a>`); }))}` : ''}`;
}
function krzNokta(L) { // yıl yıl ikazlar: dolu nokta krize döndü, boş nokta boşa çıktı, büyük nokta Alarm düzeyi
  const y0 = 2005, y1 = Math.max(2026, Number(bugunIso().slice(0, 4))), W = 312, a = W / (y1 - y0 + 1), say = {}, H = 7 + 12.5 * Math.max(...Object.values(L.reduce((o, x) => { o[x[0].slice(0, 4)] = (o[x[0].slice(0, 4)] || 0) + 1; return o; }, {})));
  const n = L.map(([t, , s, r]) => { const y = Number(t.slice(0, 4)), i = say[y] = (say[y] || 0) + 1, R = s === 3 ? 4.6 : 3.2; return `<circle cx="${((y - y0 + .5) * a).toFixed(1)}" cy="${(H - 6 - (i - 1) * 12.5).toFixed(1)}" r="${R}" class="${r === 1 ? 'd' : r === 0 ? 'b' : 'x'}"/>`; }).join('');
  return `<svg class="krz-n" viewBox="0 0 ${W} ${H + 15}" width="100%" role="img" aria-label="${L.length} ikazın ${L.filter((x) => x[3] === 1).length} tanesi krize döndü"><line x1="0" x2="${W}" y1="${H + 1}" y2="${H + 1}" style="stroke:var(--line)"/>${n}${[2005, 2010, 2015, 2020, 2026].map((y) => `<text x="${((y - y0 + .5) * a).toFixed(1)}" y="${H + 13}" text-anchor="${y === 2005 ? 'start' : y === y1 ? 'end' : 'middle'}" ${y === 2005 ? 'dx="-6"' : y === y1 ? 'dx="6"' : ''}>${y}</text>`).join('')}</svg><div class="nb-l" style="margin-top:8px"><span><i class="krz-l d"></i>krize döndü</span><span><i class="krz-l"></i>boşa çıktı</span><span><i class="krz-l d b"></i>Alarm düzeyi</span></div>`;
}
const KRZ_CANLI = '2026-12-24'; // bu günden sonraki ikazlar canlı, öncekiler geçmişe uygulama
function krzKarne() {
  const G = KRZ_G; if (!G || !G.ikaz.length) return '<div class="card"><div class="small sub">Karne verisi yükleniyor…</div></div>';
  const B = G.ikaz.filter((x) => x[3] !== null), t = (L) => [L.filter((x) => x[3] === 1).length, L.length], [a, n] = t(B), [a3, n3] = t(B.filter((x) => x[2] === 3)), [a2, n2] = t(B.filter((x) => x[2] === 2)), yil = (parseIso(bugunIso()) - parseIso('2005-06-01')) / 31557600000, C = G.ikaz.filter((x) => x[0] > KRZ_CANLI), [ca, cn] = t(C.filter((x) => x[3] !== null));
  const tur = (L) => L.map((i) => KRZ_KISA[i]).join(', '), satir = (x) => `<div class="krz-k"><span>${kisaTarih(x[0])} ${x[0].slice(0, 4)}<small>${tur(x[1])}</small></span><span>${x[2] === 3 ? 'Alarm' : 'Dikkat'}</span><b class="${x[3] === 1 ? '' : 'sub'}">${x[3] === 1 ? 'krize döndü' : x[3] === 0 ? 'boşa çıktı' : 'belli değil'}</b></div>`, R = G.ikaz.slice().reverse();
  const nas = `<p>İkaz: altı ölçülen türden (kur, borsa, dünya borsası, yapay zekâ, petrol, savaş) en az birinde Dikkat eşiği aşıldı. 45 gün içindeki tekrarlar tek ikaz sayıldı.</p><p>Krize döndü: ikazdan sonraki 3 ayda kur, borsa, dünya borsası, teknoloji ya da petrolden biri kriz koşuluna ulaştı.</p><p>Eşikleri sonuca bakmadan koydum, sonra 21 yıla uyguladım. Eşikler %20 oynatılınca isabet %55 ile %72 arasında kaldı.</p>`;
  return `<div class="card">${kb('İkazlar ne kadar tuttu?', { i: bi('krzkarne', 'Karne nasıl tutuluyor?', nas) })}<div class="krz-bg"><b>${a}<small>/${n}</small></b><span>ikaz üç ay içinde krize döndü, ${n - a} tanesi boşa çıktı. Yılda ortalama ${virgul(n / yil, 1)} ikaz.</span></div>${krzNokta(G.ikaz)}
      <div class="krz-e" style="margin-top:12px"><span>Alarm düzeyine çıkanlar</span><b>${a3}/${n3}</b></div><div class="krz-e"><span>Dikkat düzeyinde kalanlar</span><b>${a2}/${n2}</b></div>
      <div class="krz-e"><span>Uygulama nöbete başladığından beri<small>24 Aralık 2026 sonrası, gerçek ikazlar</small></span><b>${C.length ? (cn ? `${ca}/${cn}` : `${C.length} ikaz, sonucu bekleniyor`) : 'henüz yok'}</b></div></div>
    <div class="card">${kb('İkaz «sat» demek mi?')}<div class="small sub"><b>Hayır.</b> 24 Aralık 2026'ya kadarki 45 ikazın 20'sinden sonraki 3 ayda borsa enflasyonu yendi; sıradan günlerde de oran yarı yarıya. Alarm düzeyine çıkan 15 ikazda ise yalnız 5 kez yendi. İkaz hazırlığı hatırlatır; ne zaman satılacağını ay sonu kuralı söyler.</div></div>
    <div class="card">${kb('Kırmızı kod', { sag: `${G.kod.length} kez` })}<div class="small sub" style="margin:-2px 0 8px">Otuz gün içinde en az dört türde sert hareket. Sağdaki yüzde, borsanın 3 ay sonraki alım gücü.</div>${G.kod.slice().reverse().map((x) => `<div class="krz-k iki"><span>${kisaTarih(x[0])} ${x[0].slice(0, 4)}<small>${tur(x[1])}</small></span><b class="${x[2] === null || x[2] === undefined ? 'sub' : x[2] < 0 ? 'dn' : 'up'}">${x[2] === null || x[2] === undefined ? 'bekliyor' : krzI(x[2])}</b></div>`).join('')}</div>
    <div class="card">${kb('Son ikazlar')}${R.slice(0, 5).map(satir).join('')}<details class="nb-dn" data-kat="krzikaz"${ACIK.krzikaz ? ' open' : ''}><summary>Önceki ${R.length - 5} ikaz</summary><div>${R.slice(5).map(satir).join('')}</div></details></div>`;
}
function krzAyrinti(id) {
  const K = KRZ(), q = K.T[id], [, c] = krzEt(id, q), geri = '<a class="iconbtn" href="#kriz" data-act="geri" aria-label="Geri dön"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5 8 12l6.5 6.5"/></svg></a>', sur = q.s === 3, O = krzOlcekler(id, q), haber = q.ek || ['savas', 'fon', 'salgin', 'siyasi', 'deprem'].includes(id);
  const alt = sur ? `${krzDen(q.bas)} beri${q.b ? `, ${kisaTarih(q.b)} günü yeniden sertleşti` : ''}` : q.bit ? `Son kriz ${kisaTarih(q.bit)} günü geçti` : q.ek ? `Önemi ${q.puan}/10, ${kisaTarih(q.ilk)} günü listeye girdi` : q.yuk ? '1 yıllık ihtimali olağanın çok üstünde' : id === 'deprem' ? 'Önceden işareti yok' : q.s === 2 ? 'Son 30 günde sert hareket oldu' : q.s === 1 ? 'Hafif işaret var' : 'İşaret yok';
  const bos = sur && q.bos !== undefined && q.bos !== null ? `<div class="krz-bt"><span>Geçti sayılması için 30 gün sakin geçmeli</span><b>${q.bos}/30</b><span class="krz-b"><i style="width:${Math.max(1, q.bos / 30 * 100)}%"></i></span></div>` : sur && q.h && q.h.e ? `<div class="krz-bt"><span>${esc(q.h.e)}</span></div>` : '';
  return `${head(KRZ_T[id][0], alt, geri)}<div class="card krz-u ${c}">${kb('Şu an', { sag: krzCip(id, q) })}<div class="small krz-nd">${krzNeden(id, q)}</div>${bos}${O ? `<h4 class="krz-h">Eşiğe ne kadar yakın?</h4>${O}` : ''}<div class="note" style="margin-top:12px"><b>Kriz ne demek?</b> ${KRZ_T[id][2]}${haber && id !== 'deprem' ? ` Haberlerden ayda iki kez bakılır${q.ek ? `, son ${kisaTarih(q.son)}` : K.hbt ? `, son ${krzHaberTarih()}` : ''}.` : ''}${q.esk ? ' Bu akşam veri alınamadı, son bilinen durum yazıyor.' : ''}${q.ek ? `<span class="krz-ky">Kaynak: ${q.u.map((u) => `<a class="dn-l" href="${esc(u)}" target="_blank" rel="noopener">${esc(u.split('/')[2].replace(/^www\./, ''))}</a>`).join(' ')}</span>` : ''}${q.h && q.h.u ? ` <a class="dn-l" href="${esc(q.h.u)}" target="_blank" rel="noopener">Haberin kaynağı</a>` : ''}</div></div>
    ${sur ? krzHazKart(id, q) + krzEtkiKart(id, q) : krzEtkiKart(id, q) + krzHazKart(id, q)}${krzIhtKart(id, q)}${krzGecmisKart(id)}<div class="note ky-alt-not">Geçmişi anlatır; alım satım kararını değiştirmez. Yatırım tavsiyesi değildir.</div>`;
}
SEK_YER.kriz = { durum: ['durum'], hazirlik: ['hazirlik'], karne: ['karne'] };
function ekranKriz() {
  const alt = (location.hash || '').split('/')[1], K = KRZ(), geri = '<a class="iconbtn" href="#bugun" data-act="geri" aria-label="Geri dön"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5 8 12l6.5 6.5"/></svg></a>';
  if (!K) return `${head('Kriz nöbeti', '', geri)}<div class="card"><div class="small sub">Bu ekranın verisi motorun bu akşamki çalışmasıyla gelecek (18.45, 19.30 ve 21.00).</div></div>`;
  if (KRZ_T[alt] && K.T[alt]) return krzAyrinti(alt);
  return head('Kriz nöbeti', 'Ne geliyor, bana etkisi ne, hazır mıyım?', geri) + sekmeli('kriz', 'Kriz nöbeti bölümleri', [['durum', 'Durum', true, () => krzDurum(K)], ['hazirlik', 'Hazırlık', true, () => krzHazirlik(K)], ['karne', 'Karne', true, krzKarne]], 'durum');
}
EKRAN.kriz = ekranKriz;

/* ---------- Bugün: kriz geçene kadar ---------- */
/* Kayıt: g → görülen ikaz { tür: anahtar }, s → ekranda duran krizler { tür: 'a' sürüyor, 'y' ihtimali yüksek }, k → görülen kırmızı kod */
const krzAnahtar = (q) => (q.s === 3 ? `a${krzBas(q)}` : q.yuk ? `y${q.is}` : '');
function krzDefter(K) {
  let F = store.get('krzGor', null), yaz = false;
  if (!F || typeof F !== 'object' || !F.g || !F.s) { F = { g: {}, s: {}, k: '' }; yaz = true; krzListe(K, (q) => q.s === 3 && !q.yeni).forEach((i) => { F.g[i] = krzAnahtar(K.T[i]); }); } // ilk açılış: bir aydan eski krizler büyük kart olmaz, süren krizler listesine girer
  krzListe(K, (q) => krzAnahtar(q)).forEach((i) => { const d = K.T[i].s === 3 ? 'a' : 'y'; if (F.s[i] !== d) { F.s[i] = d; yaz = true; } });
  if (yaz) store.set('krzGor', F, true);
  return F;
}
const krzBuyuk = (K, F) => krzListe(K, (q, i) => krzAnahtar(q) && F.g[i] !== krzAnahtar(q)).sort((a, b) => K.T[b].s - K.T[a].s || (krzBas(K.T[a]) < krzBas(K.T[b]) ? 1 : -1)).slice(0, 2); // en çok iki büyük kart
const krzKodSerit = () => { const K = KRZ(); return K && K.kod ? `<a class="krz-sr" href="#kriz"><b>Kırmızı kod</b><span>${krzDen(K.kod.bas)} beri. Kural dışı işlem yapma.</span></a>` : ''; };
function krzYeniIc(id, K) { // henüz «Gördüm» denmemiş alarm ya da ihtimali çok yüksek tür: açılan satırın içinde
  const q = K.T[id], a = q.s === 3, et = krzEtkiSoz(id, q), M = krzMaddeler(id).filter((m) => !m.d);
  return `<div class="krz-al" id="krzal_${id}">${kb(KRZ_T[id][0], { sag: `<em class="krz-c ${a ? 'sv3' : 'sv2'}">${a ? 'Alarm' : 'İhtimal yüksek'}</em>` })}
      <div class="small">${a ? `${q.b ? `${krzDen(q.bas)} beri sürüyordu, ${kisaTarih(q.b)} günü yeniden sertleşti. ` : ''}${krzNeden(id, q)}` : `1 yıl içinde başlama ihtimali <b>${krzP(q.i[0])}</b>, normali %${q.i[2]}. ${krzNe(id, q)}.${id === 'yz' ? " 1971'den beri böyle biten 7 dönemin 4'ünde teknoloji borsası 7 ile 16 ay sonra çöktü." : ''}`}</div>${et ? `<div class="krz-ae">${et}</div>` : ''}
      <h4 class="krz-h">${a ? 'Şimdi yap' : 'Şimdiden güvenceye al'}</h4>${a ? krzLi(KRZ_L[id].b) : krzTik(id)}${a ? `<h4 class="krz-h">Kaçın</h4><div class="krz-kc">${krzLi(KRZ_L[id].k)}</div>${M.length ? `<div class="note" style="margin-top:10px">Eksik hazırlığın ${M.length}: ${M.map((m) => m.t.charAt(0).toLocaleLowerCase('tr') + m.t.slice(1)).join('; ')}.</div>` : ''}` : ''}
      <div class="grid2" style="margin-top:14px"><a class="btn ghost sm" href="#kriz/${id}">Ayrıntı</a><button class="btn ghost sm" data-act="krzGor" data-v="${id}">Gördüm</button></div><div class="note" style="margin-top:9px">«Gördüm» deyince küçülür ama ${a ? 'kriz geçene' : 'ihtimal normale dönene'} kadar bu ekranda kalır.</div></div>`;
}
function krzSerit() { // Bugün'de kararın altında tek satır: yeni uyarı, ihtimali yüksek tür, süren krizler, geçenler. Dokununca açılır, kriz geçene kadar durur
  const K = KRZ(); if (!K) return ''; const F = krzDefter(K), ust = krzBuyuk(K, F), hep = krzListe(K, (q) => krzAnahtar(q)).sort((a, b) => K.T[b].s - K.T[a].s || (krzBas(K.T[a]) < krzBas(K.T[b]) ? 1 : -1)), aktif = hep.filter((i) => !ust.includes(i)), gecti = Object.keys(F.s).filter((i) => KRZ_T[i] && !hep.includes(i)), O = krzOncelik(K), [a, n] = krzSayim(O.length ? O : KRZ_ID);
  if (!hep.length && !gecti.length) return `<a class="card krz-sb" id="krzbugun" href="#kriz"><i class="sv0" aria-hidden="true"></i><span><b>Kriz nöbeti</b><small>${KRZ_SV[K.g].toLocaleLowerCase('tr')}, süren kriz yok</small></span></a>`;
  const sur = hep.filter((i) => K.T[i].s === 3), yuk = hep.filter((i) => K.T[i].s !== 3), al = ust.find((i) => K.T[i].s === 3), kisa = (L) => L.map((i) => KRZ_KISA[i] || (K.T[i].kisa ? esc(K.T[i].kisa).toLocaleLowerCase('tr') : KRZ_T[i][1])).join(', '), one = al || yuk[0];
  const bas = one ? `<b>${KRZ_T[one][0]}</b> <em class="${al ? 'sv3' : 'sv2'}">${al ? 'alarm' : 'ihtimal yüksek'}</em>` : sur.length ? `<b>${sur.length} kriz sürüyor</b>` : '<b>Kriz nöbeti</b>', dig = yuk.filter((i) => i !== one);
  const alt = [sur.length ? (one ? `${sur.length} kriz sürüyor: ${kisa(sur)}` : kisa(sur)) : '', dig.length ? `ihtimali yüksek: ${kisa(dig)}` : '', gecti.length ? `${kisa(gecti)} geçti` : ''].filter(Boolean).join('; ');
  const satir = (i) => { const q = K.T[i]; return `<a class="krz-s" href="#kriz/${i}"><i class="${q.s === 3 ? (q.yeni ? 'sv3' : 'sv4') : 'sv2'}" aria-hidden="true"></i><span>${KRZ_T[i][0]}</span><small>${q.s === 3 ? `${q.yeni ? 'alarm, ' : ''}${krzDen(q.bas)} beri` : `1 yılda ${krzP(q.i[0])}, normali %${q.i[2]}`}</small></a>`; };
  return `<details class="card krz-sd${al ? ' alarm' : ''}" id="krzbugun" data-kat="krzbugun"${ACIK.krzbugun ? ' open' : ''}><summary class="krz-sb"><i class="${al ? 'sv3' : one ? 'sv2' : sur.length ? 'sv4' : 'sv0'}" aria-hidden="true"></i><span>${bas}${ust.length ? '<u>yeni</u>' : ''}<small>${alt}</small></span></summary><div class="krz-si">${ust.map((i) => krzYeniIc(i, K)).join('')}
    ${aktif.length ? `<div class="krz-al">${kb(aktif.some((i) => K.T[i].s === 3) ? 'Süren krizler' : 'İhtimali yüksek')}${aktif.map(satir).join('')}</div>` : ''}
    ${gecti.map((i) => `<div class="krz-gc"><span><b>${KRZ_T[i][0]}${F.s[i] === 'a' ? ' geçti' : ': ihtimal normale döndü'}</b><small>${F.s[i] === 'a' ? 'Otuz gündür yeni sert hareket yok.' : `1 yılda ${krzP(K.T[i].i[0])}`}</small></span><button class="btn xs ghost" data-act="krzGecti" data-v="${i}">Tamam</button></div>`).join('')}
    <a class="kr-git" href="#kriz/durum"><span class="small sub">Bütün türler ve hazırlığın</span><small>${a}/${n}</small></a></div></details>`;
}
function krzKodTam(is) { // kırmızı kodun ilk günü: Bugün'ün yerine tam ekran uyarı, «Gördüm» denene kadar
  const K = KRZ(); if (!K || !K.kod) return ''; const F = krzDefter(K); if (F.k === K.kod.bas) return '';
  const T = K.kod.tur, tek = (L) => [...new Set(L)], ay = (x) => /^Ay sonu k/.test(x), yap = tek(T.flatMap((i) => KRZ_L[i].b)).filter((x) => !ay(x)), kac = tek(T.flatMap((i) => KRZ_L[i].k)).slice(0, 5), M = tek(T.flatMap(krzMaddeler).filter((m) => !m.d).map((m) => m.t)).slice(0, 4), n = KRZ_G ? KRZ_G.kod.filter((x) => x[0] < K.kod.bas).length : 7;
  return `<div class="krz-kod" role="region" aria-label="Kırmızı kod"><h1>Kırmızı kod</h1><p class="krz-kk">Son 30 günde ${T.length} ayrı yerde birden sert hareket oldu: ${krzSay(T.map((i) => KRZ_KISA[i]))}.</p>
    <p>Bu 2005'ten beri ${n} kez oldu. Her birinin ardından en az bir kriz geldi, ama borsa 3 ay sonra bazen aşağıda, bazen yukarıdaydı. Önümüzdeki haftalarda iki yönde de sert hareket olabilir.</p>
    <h2>Şimdi yap</h2>${krzLi([`Ay sonu kararını bekle, kural dışı alım satım yapma${is ? `. Bugün bekleyen ${is} işin ise kuralın parçası, onları yap` : ''}`, ...yap].slice(0, 6))}<h2>Kaçın</h2><div class="krz-kc">${krzLi(kac)}</div>${M.length ? `<h2>Eksik hazırlığın</h2>${krzLi(M)}` : ''}
    <button class="btn" data-act="krzKod">Gördüm, Bugün'e geç</button><a class="lnk" href="#kriz">Kriz nöbetini aç</a><p class="krz-kn">Kriz geçene kadar Bugün'de kırmızı şerit kalır. Yatırım tavsiyesi değildir.</p></div>`;
}

/* ---------- Piyasa › Nabız › Krizler: on iki tür ve taramada bulunanlar bir bakışta ---------- */
const KRZ_IZ = [['kur', 'Kur'], ['borsa', 'Borsa'], ['enf', 'Enflasyon'], ['konut', 'Konut'], ['fon', 'Banka, fon'], ['petrol', 'Petrol'], ['dunya', 'Dünya'], ['yz', 'Yapay zekâ'], ['savas', 'Savaş'], ['siyasi', 'Siyaset'], ['salgin', 'Salgın'], ['deprem', 'Deprem']];
const krzAgir = (q) => (q.s === 3 ? (q.yeni ? 5 : 4) : q.yuk ? 3 : q.s) * 1000 + (q.i ? q.i[0] : q.puan || 0); // önem sırası: alarm, süren, ihtimali yüksek, dikkat, izle; eşitlikte 1 yıllık ihtimal
function krzKart() {
  const K = KRZ(); if (!K) return '';
  const L = KRZ_IZ.concat(KRZ_EK.map((i) => [i, esc(K.T[i].kisa)])).sort((a, b) => krzAgir(K.T[b[0]]) - krzAgir(K.T[a[0]])), art = L.length % 3; // tek kalan kutu olmasın: en önemlisi büyür, nedenini de söyler
  return `<div class="card" id="krznabiz">${kb('Kriz nöbeti', { sag: `<em class="krz-c sv${Math.min(3, K.g)}">${KRZ_SV[K.g]}</em>` })}<div class="small sub" style="margin:-2px 0 12px">Önem sırasında. Dokun: ne oluyor, sana etkisi, ne yapmalı.</div><div class="krz-iz">${L.map(([i, ad], j) => { const q = K.T[i], [t, c] = krzEt(i, q), g = !j && art; return `<a class="${c}${g ? ` g${art}` : ''}" href="#kriz/${i}"><b>${ad}</b><small>${t}${g ? `. ${krzNe(i, q)}` : ''}</small></a>`; }).join('')}</div><a class="lnk" style="margin-top:8px" href="#kriz">İhtimaller, sana etkisi, hazırlık</a></div>`;
}

document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-act="krzHaz"],[data-act="krzGor"],[data-act="krzGecti"],[data-act="krzKod"],[data-act="krzProva"]'); if (!b) return;
  const K = KRZ(), v = b.dataset.v, F = K && krzDefter(K), y = window.scrollY; if (!K) return;
  if (b.dataset.act === 'krzProva') { GC_KT = v; store.set('gcKrizTur', v, true); location.hash = '#kiyas/prova'; return; } // Kıyas › Senaryo'daki kart, aynı kriz türüyle
  if (b.dataset.act === 'krzHaz') { const h = krzHaz(), k = b.dataset.k, sinir = kyAyEkle(bugunIso(), -12); if (h[k] && h[k] >= sinir) delete h[k]; else { h[k] = bugunIso(); titret(); } store.set('krzHaz', h, true); }
  else if (b.dataset.act === 'krzGor') { F.g[v] = krzAnahtar(K.T[v]); store.set('krzGor', F, true); }
  else if (b.dataset.act === 'krzGecti') { delete F.s[v]; delete F.g[v]; store.set('krzGor', F, true); }
  else { F.k = K.kod ? K.kod.bas : ''; store.set('krzGor', F, true); ciz(); window.scrollTo(0, 0); return; }
  ciz(); window.scrollTo(0, y);
});
