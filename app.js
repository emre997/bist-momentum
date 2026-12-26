/* BIST Momentum – uygulama v4
   data.json'u okur, kuralları portföyüne göre TL ve yüzdeyle uygular.
   Portföy telefonda saklanır; Firebase ayarlıysa buluta da yedeklenir. */
'use strict';

const TATILLER = new Set([
  '2026-01-01','2026-03-20','2026-04-23','2026-05-01','2026-05-19','2026-05-27','2026-05-28','2026-05-29',
  '2026-07-15','2026-10-29','2027-01-01','2027-03-09','2027-03-10','2027-03-11','2027-04-23','2027-05-17',
  '2027-05-18','2027-05-19','2027-07-15','2027-08-30','2027-10-29'
]);
const YARIM = new Set(['2027-03-08', '2027-10-28']); // arife ve 28 Ekim: pay piyasası 12.40'ta kapanır
const AYLAR = ['Ocak','Şubat','Mart','Nisan','Mayıs','Haziran','Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'];
const AY3 = ['Oca','Şub','Mar','Nis','May','Haz','Tem','Ağu','Eyl','Eki','Kas','Ara'];
const GUNLER = ['Pazar','Pazartesi','Salı','Çarşamba','Perşembe','Cuma','Cumartesi'];
const HISSE_SAYISI = 10, YEDEK = 5;
const TEDBIR_ADI = { 1: 'Açığa satış ve kredili işlem yasağı', 2: 'Brüt takas', 3: 'Emir paketi', 4: 'Tek fiyat', 5: 'İnternet emir yasağı' };
const TEDBIR_KISA = { 1: 'Kredili yasağı', 2: 'Brüt takas', 3: 'Emir paketi', 4: 'Tek fiyat', 5: 'İnternet yasağı' };
/* Testteki (2010–2026, ay sonu işlemli, gerçekçi emir) %10'dan büyük düşüşler: dip ayı, derinlik, zirveye dönüş (ay) */
const DUSUSLER = [{t:'2010-07',d:-12.3,ay:5.8},{t:'2011-09',d:-11.1,ay:7.9},{t:'2012-07',d:-11.2,ay:2.0},{t:'2013-06',d:-12.4,ay:2.8},{t:'2013-12',d:-14.0,ay:7.4},{t:'2015-12',d:-10.9,ay:4.5},{t:'2016-11',d:-16.1,ay:12.2},{t:'2018-11',d:-20.1,ay:12.9},{t:'2019-10',d:-12.9,ay:2.1},{t:'2020-03',d:-17.5,ay:1.9},{t:'2020-10',d:-11.8,ay:1.1},{t:'2021-07',d:-21.2,ay:8.7},{t:'2021-12',d:-19.6,ay:3.7},{t:'2023-03',d:-14.5,ay:5.1},{t:'2025-03',d:-14.0,ay:4.0},{t:'2026-10',d:-33.1,ay:null}];
/* 10 yıllık reel (enflasyondan arındırılmış) senaryo bandı, 3 ayda bir: testteki aylık getirilerden 12 aylık bloklarla
   200.000 rastgele yol; temkin için yılda 4 puan düşülmüş. p10 kötü, p50 orta, p90 iyi. */
const BANT = {
  p10: [1.0,0.912,0.884,0.901,0.913,0.922,0.933,0.963,0.98,0.998,1.023,1.059,1.087,1.108,1.14,1.182,1.217,1.244,1.282,1.331,1.372,1.409,1.451,1.508,1.56,1.605,1.654,1.722,1.784,1.835,1.896,1.972,2.04,2.098,2.175,2.259,2.347,2.414,2.502,2.6,2.693],
  p50: [1.0,1.041,1.083,1.146,1.215,1.26,1.32,1.377,1.439,1.51,1.583,1.657,1.736,1.818,1.907,1.996,2.09,2.191,2.294,2.403,2.514,2.632,2.762,2.892,3.032,3.174,3.324,3.478,3.641,3.813,3.996,4.187,4.375,4.582,4.798,5.023,5.265,5.51,5.771,6.043,6.322],
  p90: [1.0,1.217,1.368,1.449,1.607,1.74,1.874,1.99,2.143,2.313,2.475,2.622,2.802,3.012,3.212,3.397,3.62,3.874,4.124,4.362,4.641,4.962,5.274,5.583,5.925,6.314,6.702,7.104,7.511,8.012,8.497,8.975,9.499,10.094,10.717,11.333,11.997,12.777,13.514,14.231,15.028]
};

/* ---------- yardımcılar ---------- */
const $app = document.getElementById('app');
const nf = (d) => new Intl.NumberFormat('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });
const num = (x, d = 0) => (x === null || x === undefined || isNaN(x)) ? '–' : nf(d).format(x);
const tl = (x) => num(x) + ' TL';
const pct = (x, d = 1) => (x === null || x === undefined || isNaN(x)) ? '–' : (x >= 0 ? '+' : '−') + '\u2060%' + nf(d).format(Math.abs(x)); // \u2060: eksi işareti rakamdan ayrılıp alt satıra düşmesin
const yuzde = (x) => '%' + nf(0).format(x);
const yuzde1 = (x) => '%' + nf(1).format(Math.abs(x));
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parseIso = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const trTarih = (s, gun = false) => { const d = parseIso(s); return `${d.getDate()} ${AYLAR[d.getMonth()]} ${d.getFullYear()}` + (gun ? ` · ${GUNLER[d.getDay()]}` : ''); };
const kisaTarih = (s) => { const d = parseIso(s); return `${d.getDate()} ${AYLAR[d.getMonth()]}`; };
const isGunu = (d) => d.getDay() > 0 && d.getDay() < 6 && !TATILLER.has(iso(d));
const sayiOku = (s) => { // Türkçe yazımı da anlar: 568.037 → 568037 · 46,9 → 46.9 · 15.75 → 15.75
  s = String(s || '').trim().replace(/\s|TL|%/gi, ''); if (!s) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const v = Number(s); return isNaN(v) ? null : v;
};
/* sayının ve ay adının okunuşuna göre ek: 36 → dan, 29,2 → ye, 12 → si, Aralık → a. tur: e, den, de, si (12'si kârlı), in */
function sozEk(soz, tur) {
  const w = soz.toLocaleLowerCase('tr-TR'), v = [...w].filter((c) => 'aıoueiöü'.includes(c)), son = v[v.length - 1], h = w[w.length - 1], unlu = 'aıoueiöü'.includes(h);
  const a = 'aıou'.includes(son) ? 'a' : 'e', i = { a: 'ı', ı: 'ı', o: 'u', u: 'u', e: 'i', i: 'i', ö: 'ü', ü: 'ü' }[son], t = 'fstkçşhp'.includes(h) ? 't' : 'd';
  return { e: (unlu ? 'y' : '') + a, den: t + a + 'n', de: t + a, si: (unlu ? 's' : '') + i, in: (unlu ? 'n' : '') + i + 'n' }[tur];
}
function sayiEk(x, tur) { // x: ekrandaki sayı ya da yazısı («29,2», «1.234», 2026); ondalıkta son basamak okunur
  const m = String(x).replace(/\./g, '').match(/(\d+)(?:,(\d+))?$/); if (!m) return ''; const n = Number(m[2] === undefined ? m[1] : m[2]), b = n % 10, o = Math.floor(n / 10) % 10;
  return sozEk(b ? ['', 'bir', 'iki', 'üç', 'dört', 'beş', 'altı', 'yedi', 'sekiz', 'dokuz'][b] : o ? ['', 'on', 'yirmi', 'otuz', 'kırk', 'elli', 'altmış', 'yetmiş', 'seksen', 'doksan'][o] : n === 0 ? 'sıfır' : n % 1000 ? 'yüz' : n % 1e6 ? 'bin' : 'milyon', tur);
}
const gunEk = (s, tur) => `${kisaTarih(s)}'${sozEk(AYLAR[parseIso(s).getMonth()], tur)}`; // 13 Ocak'a, 5 Eylül'e
const virgul = (x, d = 2) => String(Math.round(x * 10 ** d) / 10 ** d).replace('.', ',');
function trSimdi() { const n = new Date(); return new Date(n.getTime() + (n.getTimezoneOffset() + 180) * 60000); }
const bugunIso = () => iso(trSimdi());
/* Motor 18:45, 19:30 ve 21:00'e kurulu; GitHub yarım saat kadar geç başlatıyor. Verinin geldiği saatler, dakika (15-24 Aralık 2026 kayıtları): */
const VERI_SAAT = [[1180, '19:40'], [1220, '20:20'], [1300, '21:40']];
function beklenenVeriTarihi() {
  const n = trSimdi(); const d = new Date(n.getFullYear(), n.getMonth(), n.getDate());
  if (!(isGunu(d) && n.getHours() * 60 + n.getMinutes() >= VERI_SAAT[0][0])) { do { d.setDate(d.getDate() - 1); } while (!isGunu(d)); }
  return iso(d);
}
function veriGecNot() { // beklenen gün gelmediyse ne zaman yeniden denenir
  const n = trSimdi(), dk = n.getHours() * 60 + n.getMinutes(), aksam = isGunu(n) && dk >= VERI_SAAT[0][0], S = VERI_SAAT.slice(1).filter((x) => dk < x[0]).map((x) => x[1]);
  if (aksam && S.length) return `Bugünün verisi henüz gelmedi. Motor ${S.join(' ve ')} civarında yeniden dener; güncellenene kadar işlem yapma.`;
  return `${aksam ? 'Bugünün verisi bu akşam gelmedi' : 'Son iş gününün verisi gelmedi'}. Motor ${aksam ? 'sıradaki iş günü' : isGunu(n) ? 'bu akşam' : 'sıradaki iş günü'} ${VERI_SAAT[0][1]} civarında yeniden dener. Güncellenene kadar işlem yapma; beklemek istemezsen <b data-act="saglik" style="text-decoration:underline;cursor:pointer">Sistem durumu</b>ndaki adımları izle.`;
}
function isGunuFarki(a, b) { let n = 0; const d = parseIso(a), son = parseIso(b); while (d < son) { d.setDate(d.getDate() + 1); if (isGunu(d)) n++; } return n; }
function sonrakiIsGunu(s) { const d = parseIso(s); do { d.setDate(d.getDate() + 1); } while (!isGunu(d)); return iso(d); }
const yarimMi = () => { const x = sonrakiIsGunu(D.dataDate), b = bugunIso(); return YARIM.has(b > x ? b : x); };
const sonSaat = () => (yarimMi() ? '12:20' : '17:50'); // dolmayan limitli satışın piyasa emrine çevrileceği saat
function neZaman() {
  const x = sonrakiIsGunu(D.dataDate), b = bugunIso();
  if (b >= x) return 'BUGÜN';
  const yarin = new Date(parseIso(b)); yarin.setDate(yarin.getDate() + 1);
  return iso(yarin) === x ? 'YARIN' : GUNLER[parseIso(x).getDay()].toLocaleUpperCase('tr-TR');
}
const store = {
  get(k, def) { try { const v = localStorage.getItem('bm.' + k); return v === null ? def : JSON.parse(v); } catch (e) { return def; } },
  set(k, v, sessiz = false) { try { localStorage.setItem('bm.' + k, JSON.stringify(v)); } catch (e) { /* yok say */ } if (!sessiz && window.BMCloud && k !== 'lastData') window.BMCloud.degisti(k); }
};
const ICON = {
  ara: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.3"/><path d="M15.5 15.5 20 20"/></svg>',
  warn: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l9 16H3z"/><path d="M12 10v4M12 17v.5"/></svg>',
  tip: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 00-3.5 10.9V16h7v-2.1A6 6 0 0012 3z"/></svg>',
  gear: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/></svg>'
};
/* ---------- terimler sözlüğü: (i) düğmeleri buradan açılır ---------- */
const SOZLUK = {
  ppf: ['PPF', 'Para piyasası fonu. Parayı kısa vadeli faizde tutar. Hisseye yatmayan para burada bekler; hisseler de bu fonu geçebiliyorsa alınır. Ekranlarda iki tür oran görürsün. «Vergi öncesi»: fonun izlediği bugünkü gecelik faiz, enflasyonla bununla karşılaştırılır. «Net» ya da «son 12 ay»: gerçekten kazandırdığı, stopaj düşülmüş; altınla ve hisseyle bununla karşılaştırılır. Faiz ay içinde değiştiği için iki oran birbirini birebir tutmaz.'],
  mom: ['12 aylık getiri (son ay hariç)', 'Hissenin son 12 aydaki getirisi, en son ay sayılmadan. Son ay, kısa süreli sıçramalar sırayı bozmasın diye dışarıda bırakılır. Liste bu değere göre sıralanır; en güçlü 10 hisse alınır. Teknik adı: 12-1 momentum.'],
  ppfesik: ['PPF eşiği', 'PPF\'nin aynı dönemdeki net getirisi. Bunun altında kalan hisse alınmaz: PPF\'yi geçemeyen bir hisseyi risk alarak tutmanın anlamı yok.'],
  sma200: ['Borsa güçlü mü?', 'BIST100, son 200 iş gününün ortalamasıyla karşılaştırılır. Üstündeyse borsa güçlü sayılır ve hisse alınır. Altındaysa zayıf sayılır: yeni hisse alınmaz, ay sonunda eldeki hisseler de satılır. Teknik adı: 200 günlük ortalama (SMA200).'],
  ema: ['Kısa vadeli trend', 'Hissenin son 9 günlük ortalaması 21 günlük ortalamasının üstündeyse trend yukarı sayılır ve hisse tutulur. Altına inerse trend aşağı dönmüş sayılır ve hisse ertesi gün satılır. Teknik adı: EMA9 / EMA21.'],
  kar: ['Kâr şartı', 'Son bilançosunda çeyrek kârı, enflasyon düşülünce, geçen yılın aynı çeyreğinden düşük olan hisse rapordan sonraki 42 işlem günü (yaklaşık 60 gün) alınmaz; elindeyse ertesi gün satılır. Yeni bilançosu gelince ona bakılır. Geçen yılı olmayan (yeni halka arz) ya da raporu okunamayan hisse bu şarttan etkilenmez. 26 Aralık 2026’da kurala girdi.'],
  limit: ['Limitli satış', 'Satış, sinyalin ertesi sabahı son kapanışın %0,5 üstüne verilen günlük limit emirle yapılır. Gün içinde dolmazsa 17:50\'de emir iptal edilip piyasa emriyle satılır.'],
  tavan: ['%15 tavan (azaltma)', 'Ay sonunda listede kalan bir hissenin payı portföyün %15\'ini aşmışsa fazlası satılıp %10\'a indirilir. Tek bir hissenin portföyü fazla sallamasını önler.'],
  bosta: ['Boştaki para kuralı', 'Hisseye yatmayan para PPF ya da altın fonunda durur. Her ay sonunda altın fonunun 12 aylık net getirisi (gider ve stopaj düşülmüş) PPF\'ninkiyle karşılaştırılır. Fark 5 puanı aşarsa öndekine geçilir; aşmazsa para yerinde kalır. Ayrıca reel faiz eksiyse para altında durur.'],
  reel: ['Reel faiz', 'PPF\'nin izlediği faiz (TLREF) eksi son 12 aylık enflasyon. Eksiyse TL\'de durmak alım gücü kaybettirir; bu durumda boştaki para, 12 ay kuralına bakılmadan altın fonunda durur. Artıysa karar 12 aylık getiri karşılaştırmasıyla verilir.'],
  tedbir: ['Tedbir', 'Borsa İstanbul\'un aşırı hareketli hisselere koyduğu kısıtlar: brüt takas, emir paketi, tek fiyat gibi. Brüt takas ve daha ağır tedbirdeki hisse yeni alınmaz; elindeyse bu yüzden satılmaz, çıkış kuralı aynen geçerli.'],
  erken: ['Erken giriş', 'Ay sonunda borsa zayıfsa hisse alınmaz. Ay içinde borsa güçlenirse (BIST100 200 günlük ortalamanın üstünde kapanırsa) ertesi gün o günün listesi alınır; ay sonu beklenmez.'],
  uyum: ['Uyum', 'Sistemin söylediği işlerin ne kadarını zamanında yaptığın. Geciken ya da yapılmayan işler oranı düşürür.'],
  sapma: ['Sapma bedeli', 'Senin portföyün ile kuralları birebir uygulayan sanal portföy arasındaki fark, TL olarak. Gecikmelerin ve kural dışı işlemlerin maliyetini gösterir.'],
  golge: ['Sanal portföy', 'Motorun her akşam kuralları birebir uygulayarak tuttuğu hayali portföy. Kendi sonucunu bununla karşılaştırırsın. Tavanda kapanan hisseyi alamaz, tabanda kapananı satamaz.'],
  stopaj: ['Stopaj', 'Fon kazancından kesilen vergi (şu an %17,5). PPF ve altın fonu karşılaştırılırken iki taraftan da düşülür. Hisse senedi kazancında stopaj yoktur.'],
  tlref: ['TLREF', 'Türk Lirası gecelik referans faizi. Para piyasası fonları bu faizi yakından izlediği için PPF\'nin günlük getirisi bundan hesaplanır.'],
  valor: ['Valör', 'Satılan fonun parasının hesaba geçme süresi. Aracı kurumda fonun sayfasında yazar; alım yapacağın an para hesapta olmalı.'],
  kydahil: ['Masraf ve kira', 'Kıyas ekranında her varlık için tek hesap var: o gün satsan eline ne geçerdi? Bunun için her varlıktan kendi alım satım masrafı düşülür (konutta tapu harcı ve komisyon). Konuta kira da eklenir, çünkü PPF\'nin faizi sayılırken evin kirasını saymamak haksız olur; evde kendin otursan da kira ödemezsin. Masraf ve kira oranları tahminidir, Kıyas → Evim bölümünden değiştirebilirsin.'],
  ppffark: ['PPF ile kıyas', 'Hisse aldığın günden bugüne (ya da sattığın güne) kadar aynı para PPF\'de dursaydı ne kazandıracağı. Fark artıysa hisse PPF\'den fazla kazandırmış demektir.'],
  fk: ['F/K (fiyat / kâr)', 'Şirketin bugünkü değeri, son 12 ayda kazandığı kâra bölünür. 7 demek, bugünkü kârla paranın 7 yılda geri dönmesi demek. Düşük olması ucuz gösterir; kâr düşecekse yanıltır.'],
  pddd: ['PD/DD (piyasa değeri / özkaynak)', 'Şirketin bugünkü değeri, defterindeki özkaynağa bölünür. 1\'in altı, piyasanın şirkete kendi defterinden az değer biçtiğini gösterir.'],
  favok: ['FAVÖK', 'Faiz, amortisman ve vergi öncesi kâr: şirketin ana işinden bir yılda kazandığı para. Net borç buna bölünür; 3\'ün üstü yüksek borç sayılır.']
};
/* ---------- bilgi kutusu: altı noktalı yazıya, (i) düğmesine ya da sayıya dokununca yanında açılır ---------- */
const KUTU = {}; // id → [başlık, içerik ya da içeriği üreten işlev]; ekran çizilirken dolar
const kt = (id, baslik, ic) => { KUTU[id] = [baslik, ic]; return `data-act="kutu" data-k="${id}" aria-haspopup="dialog"`; };
const bi = (id, baslik, ic) => `<button class="ib" ${kt(id, baslik, ic)} aria-label="${esc(baslik)}: bilgi"></button>`;
const dok = (id, yazi, baslik, ic) => `<button class="dok" ${kt(id, baslik, ic)}>${yazi}</button>`;
const bks = (ad, deger, cls = '', alt = '') => `<div class="bk-s"><span>${ad}${alt ? `<em>${alt}</em>` : ''}</span><b class="${cls}">${deger}</b></div>`;
const dokS = (k, yazi) => SOZLUK[k] ? `<button class="dok" data-act="bilgi" data-k="${k}" aria-haspopup="dialog">${yazi}</button>` : yazi; // sözlükteki terim, yazının içinde
const ib = (k) => SOZLUK[k] ? `<button class="ib" data-act="bilgi" data-k="${k}" aria-haspopup="dialog" aria-label="${esc(SOZLUK[k][0])} nedir?"></button>` : '';
let KUTU_EL = null;
function kutuKapat(odak = true, geri = true) {
  if (!KUTU_EL) return;
  ['bkO', 'bk'].forEach((x) => { const e = document.getElementById(x); if (e) e.remove(); });
  const el = KUTU_EL; KUTU_EL = null; el.classList.remove('acik'); if (odak && document.contains(el)) el.focus({ preventScroll: true }); if (geri) katKapat();
}
function kutuYer() { // dokunulan yerin altına; sığmazsa üstüne, o da olmazsa ekrana sığdığı yere
  const b = document.getElementById('bk'); if (!b || !KUTU_EL) return;
  const r = KUTU_EL.getBoundingClientRect(), H = window.innerHeight, W = document.documentElement.clientWidth, g = b.offsetWidth, h = b.offsetHeight, m = 12, x0 = r.left + r.width / 2;
  const sol = Math.max(m, Math.min(W - g - m, x0 - g / 2)), altYer = H - r.bottom - m - 10, ustYer = r.top - m - 10, alt = altYer >= h || altYer >= ustYer, sigar = (alt ? altYer : ustYer) >= h;
  const y = alt ? r.bottom + 10 : r.top - 10 - h;
  b.classList.toggle('alt', alt); b.classList.toggle('ust', !alt); b.style.setProperty('--bky', alt ? '-6px' : '6px');
  b.style.left = `${sol}px`; b.style.top = `${sigar ? y : Math.max(m, Math.min(H - h - m, y))}px`;
  const ok = b.querySelector('.bk-ok'); ok.style.left = `${Math.max(20, Math.min(g - 20, x0 - sol))}px`; ok.hidden = !sigar;
}
function kutuAc(el, baslik, ic) {
  if (KUTU_EL && el.closest('#bk')) el = KUTU_EL; // kutunun içinden açılan kutu, ilkinin yerine geçer
  if (KUTU_EL) kutuKapat(false, false); else katAc();
  KUTU_EL = el; el.classList.add('acik'); titret(8);
  const o = document.createElement('div'), b = document.createElement('div');
  o.id = 'bkO'; o.className = 'bk-o'; o.dataset.act = 'kutuKapat';
  b.id = 'bk'; b.className = 'bk'; b.setAttribute('role', 'dialog'); b.setAttribute('aria-modal', 'true'); b.setAttribute('aria-labelledby', 'bkB');
  b.innerHTML = `<i class="bk-ok"></i><div class="bk-b"><h3 id="bkB" tabindex="-1">${baslik}</h3><button class="bk-x" data-act="kutuKapat" aria-label="Kapat"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div><div class="bk-ic">${typeof ic === 'function' ? ic() : ic}</div>`;
  document.body.append(o, b); kutuYer(); b.querySelector('#bkB').focus({ preventScroll: true });
}
window.addEventListener('resize', kutuYer);
const puan = (x) => (x === null || x === undefined || isNaN(x)) ? '–' : `${x >= 0 ? '+' : '−'}${nf(1).format(Math.abs(x))} puan`;
function toast(metin, geri = false) { // geri: son kaydı geri alan düğmeyle, daha uzun kalır
  let t = document.getElementById('toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.innerHTML = `<span>${esc(metin)}</span>${geri ? '<button data-act="geriAl">Geri al</button>' : ''}`; t.style.display = 'flex';
  clearTimeout(toast.z); toast.z = setTimeout(() => { t.style.display = 'none'; }, geri ? 7000 : 1800);
}
async function dosyaVer(blob, ad, paylas = false) { // 'paylasildi' | 'indirildi' | 'iptal'
  if (paylas && navigator.canShare) {
    try {
      const f = new File([blob], ad, { type: blob.type });
      if (navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: ad }); return 'paylasildi'; }
    } catch (e) { if (e && e.name === 'AbortError') return 'iptal'; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = ad;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  return 'indirildi';
}
const ACIK = store.get('acikBolum', {}) || {};
const kb = (baslik, { i = '', sag = '' } = {}) => `<div class="kb"><h2 class="ct">${baslik}</h2>${i}${sag ? `<span class="kb-s">${sag}</span>` : ''}</div>`; // kart başlığı
const grup = (...x) => { const y = x.filter(Boolean).join(''); return y ? `<div class="card grup">${y}</div>` : ''; }; // katlanan bölümler tek panelde
const katla = (id, baslik, ozet, icerik, acik = false) => `<details class="kat" data-kat="${id}"${(ACIK[id] !== undefined ? ACIK[id] : acik) ? ' open' : ''}><summary><span class="ct">${baslik}</span><small>${ozet || ''}</small></summary><div class="kat-ic">${icerik}</div></details>`;
const nasil = (id, icerik, baslik = 'Nasıl okunur?') => `<button class="lnk" ${kt('n_' + id, baslik, `<p>${icerik}</p>`)}>${baslik}</button>`;
const kzTl = (x) => Math.abs(x) < 0.5 ? '0 TL' : (x >= 0 ? '+' : '−') + tl(Math.abs(x)), kzSinif = (x) => Math.abs(x) < 0.5 ? '' : x >= 0 ? 'up' : 'dn';
/* her ekranın sağ üstünde aynı yerde: ara, yanında ayarlar (alt ekranlarda geri) */
const araDug = () => `<button class="iconbtn" data-act="bulAc" aria-label="Ara: nerede ne var?">${ICON.ara}</button>`, ayarDug = () => `<button class="iconbtn" data-act="ayarlar" aria-label="Ayarlar">${ICON.gear}</button>`;
const head = (b, a, sag = ayarDug()) => `<div class="head"><div><h1>${b}</h1><div class="subt">${a}</div></div><div class="hbtns">${araDug()}${sag}</div></div>`;
const kaydetSatiri = (id, deger, ph, etiket, mod = 'decimal') => `<label class="f">${etiket}<div class="inrow"><input class="in" id="${id}" inputmode="${mod}" placeholder="${ph}" value="${deger}"><button class="btn sm${id === 'basIn' ? '' : ' ghost'}" data-act="kaydet" data-id="${id}">Kaydet</button></div><span class="okmsg" id="${id}Msg"></span></label>`;

/* ---------- veri ---------- */
let D = null;
async function veriYukle() {
  try {
    const r = await fetch('data.json?ts=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error(r.status);
    D = await r.json(); store.set('lastData', D);
  } catch (e) { D = store.get('lastData', null); }
}
let GECMIS = store.get('gecmisKopya', null);
async function gecmisYukle() {
  const vardi = !!GECMIS;
  try {
    const r = await fetch('gecmis.json', { cache: 'no-cache' });
    if (r.ok) { const once = GECMIS && GECMIS.uretim; GECMIS = await r.json(); store.set('gecmisKopya', GECMIS, true); if (window.BM_CIZ && (!vardi || (GECMIS.uretim !== once && /^#gecmis(\/|$)/.test(location.hash) && !document.querySelector('#bk')))) window.BM_CIZ(); }
  } catch (e) { /* çevrimdışı: varsa son kopya kullanılır */ }
  return GECMIS;
}
gecmisYukle();
const cfg = (k, def) => (D && D.config && D.config[k] !== undefined && D.config[k] !== null) ? D.config[k] : def;
const islemGunu = () => (D && D.execDate) || sonrakiIsGunu(D.dataDate);

/* ---------- ayarlar ---------- */
const ayar = {
  kom: () => store.get('kom', 0.2) / 100,
  ppfAd: () => store.get('ppfAd', cfg('ppfCode', 'ZP8')),
  altinAd: () => store.get('altinAd', (cfg('goldCodes', ['ZGOLD']))[0] || 'ZGOLD'),
  stopaj: () => cfg('stopajPct', 17.5) / 100,
  ucret: () => (cfg('ppfFeePct', 1) + cfg('ppfSpreadPct', 7)) / 100,
  altinStopaj: () => store.get('altinStopaj', cfg('goldStopajPct', 17.5)),
  tavsiye: () => store.get('tavsiye', true),
  gunluk: () => store.get('gunlukGoster', false),
  tavan: () => cfg('capPct', 15) / 100,
  azaltHedef: () => cfg('trimToPct', 10) / 100,
  limitPay: () => cfg('sellLimitPct', 0.5),
  tedbirEsik: () => cfg('tedbirMinLevel', 2),
  payPuan: () => cfg('idleMarginPts', 5)
};
const ppfEt = () => `PPF (${esc(ayar.ppfAd())})`;
const altinSertifika = () => ayar.altinAd() === 'ALTIN.S1';
const altinEt = () => altinSertifika() ? 'altın sertifikası (ALTIN.S1)' : `altın fonu (${esc(ayar.altinAd())})`;
const AltinEt = () => altinSertifika() ? 'Altın sertifikası (ALTIN.S1)' : `Altın fonu (${esc(ayar.altinAd())})`;

/* ---------- fiyat adımı ve limitli satış ---------- */
function fiyatAdimi(p) {
  const t = [[20, 0.01], [50, 0.02], [100, 0.05], [250, 0.10], [500, 0.25], [1000, 0.50], [2500, 1.00]];
  for (const [ust, a] of t) if (p < ust) return a;
  return 2.50;
}
function limitFiyat(kapanis) {
  const x = kapanis * (1 + ayar.limitPay() / 100), a = fiyatAdimi(x);
  return Math.round(Math.ceil(Math.round(x / a * 1e6) / 1e6) * a * 100) / 100;
}

/* ---------- tedbirler: motorun listesi + elle eklenenler ---------- */
const tedbirElle = () => store.get('tedbirElle', []);
function tedbirBul(code) {
  const ex = islemGunu();
  let t = D.tedbir && D.tedbir[code] ? { ...D.tedbir[code], kaynak: 'oto' } : null;
  for (const x of tedbirElle()) {
    if (x.code !== code || (x.son && x.son < ex)) continue;
    if (!t || x.lv > t.lv) t = { lv: x.lv, ad: TEDBIR_ADI[x.lv], son: x.son || null, kaynak: 'elle' };
  }
  return t;
}
const tedbirSeviye = (code) => (tedbirBul(code) || { lv: 0 }).lv;
const alimaKapali = (code) => tedbirSeviye(code) >= ayar.tedbirEsik();
const tekFiyat = (code) => tedbirSeviye(code) >= 4;
function tedbirEtiketi(code, elde) {
  const t = tedbirBul(code); if (!t) return '';
  const son = t.son ? ` · ${gunEk(t.son, 'e')} kadar` : '';
  if (t.lv >= ayar.tedbirEsik()) return `<span class="tag red">${TEDBIR_KISA[t.lv] || 'Tedbir'}${son}${elde ? '' : ' · alınmaz'}</span>`;
  return `<span class="tag">⚠ ${TEDBIR_KISA[t.lv] || 'Tedbir'}</span>`;
}

/* PPF'nin 12 aylık net getirisi ve 12-1 aylık eşik: önce senin girdiğin değer (o ay için), sonra EVDS */
function ppfDurum() {
  const ay = D.decision.monthEnd.slice(0, 7);
  const el = store.get('ppfElle', null);
  if (el && el.ay === ay && el.v !== null) {
    const net = el.v / 100 * (1 - ayar.stopaj());
    return { ret12: net, thr: Math.pow(1 + net, 11 / 12) - 1, kaynak: 'elle', brut: el.v };
  }
  if (D.decision.ppfThr !== null && D.decision.ppfThr !== undefined && D.gold.decision.ppf12 !== null && D.gold.decision.ppf12 !== undefined)
    return { ret12: D.gold.decision.ppf12 / 100, thr: D.decision.ppfThr / 100, kaynak: 'evds' };
  return { ret12: null, thr: null, kaynak: null };
}

/* ---------- boştaki para: altın fonunun net getirisi, PPF ile 5 puan paylı karşılaştırma ---------- */
function altinNet12() { // yüzde olarak
  const g = D.gold.decision.ret12m; if (g === null || g === undefined) return null;
  const x = g - cfg('goldFeePct', 0.35);
  return x > 0 ? x * (1 - ayar.altinStopaj() / 100) : x;
}
function bostaDurum(p) {
  const ay = D.decision.monthEnd.slice(0, 7);
  const kayit = (p && p.bosta) || {};
  const once = Object.keys(kayit).filter((k) => k < ay).sort();
  const bas = cfg('idleStart', { date: '2026-09-30', pick: 'PPF' });
  const onceki = once.length ? kayit[once[once.length - 1]] : (D.gold.decision && D.gold.decision.prev) || bas.pick;
  const P = ppfDurum(), net = altinNet12(), pay = ayar.payPuan();
  const G = D.gold.decision || {};
  const reel = G.real || null;               // PPF faizi − 12 aylık enflasyon (motor ay sonu için hesaplar)
  const reelAltin = !!(reel && reel.on);
  // göreli kuralın kendi önceki durumu: motorunki, senin kaydın motorla aynıysa; değilse senin kaydın
  const oncekiGoreli = G.prevRel && (G.prev || null) === onceki ? G.prevRel : onceki;
  const yer = (kural) => { const mola = kural === 'ALTIN' && typeof sicMola === 'function' && sicMola(p); return { kural, mola, secim: mola ? 'PPF' : kural }; }; // mola: altın sıçrayınca PPF'de beklemeyi sen seçtin (altinkural.js); kural değişmez
  if (P.ret12 === null || net === null) return { ay, onceki, ...yer(reelAltin ? 'ALTIN' : null), goreli: null, reel, net, ppf: null, fark: null, pay };
  const ppf = P.ret12 * 100, fark = net - ppf;
  let goreli = oncekiGoreli;
  if (oncekiGoreli === 'PPF' && fark > pay) goreli = 'ALTIN';
  else if (oncekiGoreli === 'ALTIN' && fark < -pay) goreli = 'PPF';
  return { ay, onceki, ...yer(reelAltin ? 'ALTIN' : goreli), goreli, reel, net, ppf, fark, pay };
}
function bostaNeden(B, kural = false) { // kural: yalnız kuralın nedeni, sıçrama molası sayılmaz
  if (!B) return '';
  if (B.mola && !kural) return 'altın sert sıçradı, sönene kadar PPF\'de beklemeyi seçtin';
  if (B.reel && B.reel.on) return `reel faiz eksi (${puan(B.reel.real)}): faiz enflasyonun altında, para altında durur`;
  if (B.fark === null) return '';
  const f = nf(1).format(Math.abs(B.fark));
  if (B.kural === 'ALTIN') return B.fark >= 0 ? `altın fonu 12 ayda PPF'yi ${f} puan geçiyor` : `altın ${f} puan geride ama fark ${virgul(B.pay, 0)} puanı aşmadı`;
  return B.fark <= 0 ? `PPF 12 ayda altın fonunu ${f} puan geçiyor` : `altın ${f} puan önde ama fark ${virgul(B.pay, 0)} puanı aşmadı`;
}
const altinSecimi = () => bostaDurum(pfOku()).secim, kuralSecimi = () => bostaDurum(pfOku()).kural; // secim: paranın şu an durması gereken yer; kural: sıçrama molası sayılmadan
const altinPayi = () => { const s = altinSecimi(); return s === null ? null : s === 'ALTIN' ? 100 : 0; };
const payYazi = (s) => s === null ? 'PPF getirisini gir' : s === 'ALTIN' ? 'Altın fonu' : 'PPF';
function bostaKisa(b) {
  if (!b || b.kural === null) return '';
  if (b.kural === b.onceki) return b.kural === 'ALTIN' ? 'Altında kal' : 'PPF\'de kal';
  return b.kural === 'ALTIN' ? 'Altına geç' : 'PPF\'ye geç';
}
function adaylar() {
  const P = ppfDurum(); const esik = P.thr === null ? null : P.thr * 100;
  return D.decision.ranked.filter((x) => esik === null || x.mom > esik).map((x, i) => ({ ...x, fRank: i + 1 }));
}
function etkinAdaylar(elde) { // tedbirli hisse yeni alıma girmez, elde ise listede kalabilir
  return adaylar().filter((x) => !(alimaKapali(x.code) && !elde.includes(x.code))).map((x, i) => ({ ...x, fRank: i + 1 }));
}
const altinFiyat = () => { const f = D.gold.funds && D.gold.funds[ayar.altinAd()]; return f ? f.p : null; };

/* ---------- portföy ---------- */
function bosPf() { return { v: 4, holdings: [], cash: { ppf: { tl: 0, date: null }, gold: { units: 0, tl: 0, gram: null } }, trades: [], flows: [], snaps: {}, plans: {}, seen: {}, ayPlan: null, splitsDone: [], mutabakat: {}, tips: {}, bosta: {}, uyum: {}, zararNotu: null, temettu: [] }; }
function pfOku() {
  let p = store.get('pf', null);
  if (!p) {
    p = bosPf();
    const sermaye = store.get('capital', null), kodlar = store.get('holdings', []);
    if (sermaye) { p.cash.ppf = { tl: sermaye, date: bugunIso() }; p.flows.push({ date: bugunIso(), amount: sermaye }); }
    for (const k of kodlar) p.holdings.push({ code: k, lot: 0, cost: 0, date: bugunIso(), eksik: true });
    store.set('pf', p, !sermaye && !kodlar.length);
  }
  p = Object.assign(bosPf(), p);
  p.cash.gold = Object.assign({ units: 0, tl: 0, gram: null }, p.cash.gold);
  return p;
}
const pfYaz = (p, sessiz = false) => store.set('pf', p, sessiz);

function ppfGunlukNet() { // motorun TLREF'ten hesapladığı günlük net getiri; eski veride mevduat faizinden tahmin
  if (D.ppf && D.ppf.dailyNet !== null && D.ppf.dailyNet !== undefined) return D.ppf.dailyNet / 100;
  const r = D.ppf && D.ppf.rate1m !== null && D.ppf.rate1m !== undefined ? D.ppf.rate1m / 100 : 0.40;
  return (Math.pow(1 + (r - ayar.ucret()) / 12, 12 / 365) - 1) * (1 - ayar.stopaj());
}
const ppfYillik = () => (Math.pow(1 + ppfGunlukNet() / (1 - ayar.stopaj()), 365) - 1) * (1 - ayar.stopaj()) * 100; // bugünkü faiz bir yıl sürerse, vergi sonrası (%)
function ppfDonem(bas, son) { // bas kapanışından son kapanışına PPF net getirisi (%)
  if (!bas || !son || son <= bas) return 0;
  const st = ayar.stopaj(), gunluk = ppfGunlukNet() / (1 - st);
  const I = D.ppf && D.ppf.idx;
  if (I && I.v && I.v.length && I.from) {
    const g0 = Math.round((parseIso(bas) - parseIso(I.from)) / 86400000), g1 = Math.round((parseIso(son) - parseIso(I.from)) / 86400000);
    const n = I.v.length - 1;
    if (g0 >= 0 && g0 <= n) {
      let r = I.v[Math.min(g1, n)] / I.v[g0];
      if (g1 > n) r *= Math.pow(1 + gunluk, g1 - n);
      return (r - 1) * (1 - st) * 100;
    }
  }
  const gun = (parseIso(son) - parseIso(bas)) / 86400000;
  return (Math.pow(1 + gunluk, gun) - 1) * (1 - st) * 100;
}
function ppfDeger(c) { // her gün o günün faiziyle büyür; bugünkü faiz geçmişe uygulanmaz
  if (!c.tl) return 0;
  return c.tl * (1 + (c.date ? ppfDonem(c.date, D.dataDate) : 0) / 100);
}
function altinDeger(c) {
  const f = altinFiyat();
  let v = 0;
  if (c.units && f) v += c.units * f;
  if (c.tl) v += c.gram ? c.tl * D.gold.today.gram / c.gram : c.tl;
  return v;
}
function degerleme(p) {
  const hisseler = p.holdings.map((h) => {
    const s = D.stocks[h.code] || null, b = s && typeof bolBekler === 'function' ? bolBekler(p, h) : null;
    const lot = b ? bolLot(h, b) : h.lot, cost = b ? h.cost * h.lot / lot : h.cost; // bedelsiz onaylanana kadar yeni lotla hesaplanır, hisse yarıya inmiş görünmez
    const fiyat = s ? s.p : (h.sp || h.cost);                                       // fiyatı gelmediyse son bilinen fiyat
    const deger = lot * fiyat, maliyet = lot * cost;
    const kz = deger - maliyet + (h.tem || 0); // alınan temettü kâra dahildir
    return { ...h, lot, cost, bol: b, s, fiyat, deger, kz, kzPct: maliyet ? kz / maliyet * 100 : null };
  });
  const hisse = hisseler.reduce((a, x) => a + x.deger, 0);
  const ppf = ppfDeger(p.cash.ppf), altin = altinDeger(p.cash.gold);
  return { hisseler, hisse, ppf, altin, bos: ppf + altin, toplam: hisse + ppf + altin };
}
function ppfSabitle(p) { p.cash.ppf = { tl: ppfDeger(p.cash.ppf), date: D.dataDate }; }
function altinEkle(p, tutar) {
  const f = altinFiyat();
  if (f) p.cash.gold.units = (p.cash.gold.units || 0) + tutar / f;
  else { const g = p.cash.gold; g.tl = (g.gram ? g.tl * D.gold.today.gram / g.gram : g.tl) + tutar; g.gram = D.gold.today.gram; }
}
function altinCikar(p, tutar) {
  const g = p.cash.gold, f = altinFiyat();
  let kalan = tutar;
  if (g.tl) { const v = g.gram ? g.tl * D.gold.today.gram / g.gram : g.tl; const x = Math.min(v, kalan); g.tl = v - x; g.gram = D.gold.today.gram; kalan -= x; }
  if (kalan > 0 && g.units && f) g.units = Math.max(0, g.units - kalan / f);
}
function bosParayaEkle(p, tutar, pay) {
  ppfSabitle(p);
  if (p.cash.ppf.tl < 0) { const x = Math.min(tutar, -p.cash.ppf.tl); p.cash.ppf.tl += x; tutar -= x; } // önce eksiye düşen kasa kapanır
  if (pay === 100) altinEkle(p, tutar); else p.cash.ppf.tl += tutar;
}
function bosParadanDus(p, tutar) {
  ppfSabitle(p);
  const x = Math.min(tutar, Math.max(0, p.cash.ppf.tl)); p.cash.ppf.tl -= x; tutar -= x;
  const a = Math.min(tutar, altinDeger(p.cash.gold)); if (a > 0) { altinCikar(p, a); tutar -= a; }
  if (tutar > 0.005) p.cash.ppf.tl -= tutar; // kayıtlı paradan büyük alış: aradaki fark kazanç sayılmasın, PPF eksiye düşer ve Bugün'de sorulur
}

/* ---------- ay sonu / erken giriş planı ---------- */
const GEC_PAY = 2, GEC_KALAN = 5; // 2 iş gününden sonra karar «geç» sayılır; sıradaki karara 5 iş günü ya da daha az kaldıysa geç alım yapılmaz (araştırma notları EK 57)
function gecKarar(p) { // karar akşamından sonraki iki iş gününde uygulama hiç açılmadıysa: { gun, kalan, alim: '' | 'yok' | 'zayif' | 'az' }
  const K = D.decision.date, gun = isGunuFarki(K, D.dataDate);
  if (D.decision.isToday || gun <= GEC_PAY || ![...p.flows, ...p.holdings].some((x) => x.date && x.date <= K)) return null; // o gün sistemde olmayan sıradaki kararı bekler
  const kalan = isGunuFarki(D.dataDate, D.nextMonthEnd);
  return { gun, kalan, alim: !D.decision.marketOk ? 'yok' : !(D.market && D.market.ok) ? 'zayif' : kalan <= GEC_KALAN ? 'az' : '' };
}
const adayKaydi = (x) => ({ code: x.code, rank: x.fRank, price: x.price });
function ayPlani(p, V) {
  const K = D.decision.date;
  let ap = p.ayPlan && p.ayPlan.date === K ? p.ayPlan : null;
  // Plan, kullanıcı ilk işlemini kaydedince kilitlenir; o güne kadar motorun yeni verisiyle yeniden hesaplanır.
  // İki iş gününden geç açılırsa da kurulur (gec): satışlar hep, alımlar gecKarar'daki şartla.
  const gec = !ap || (ap.gec && ap.alimYok === 'zayif' && !ap.kilit) ? gecKarar(p) : null;
  const canli = !(ap && ap.kilit) && (D.decision.isToday || (!ap && isGunuFarki(K, D.dataDate) <= GEC_PAY) || !!gec);
  const esikNow = ppfDurum().thr;
  const elde = V.hisseler.map((h) => h.code);
  if (ap && !canli && ap.ok && ap.thr !== esikNow && isGunuFarki(K, D.dataDate) <= 5) {
    ap.cands = etkinAdaylar(elde).slice(0, HISSE_SAYISI + YEDEK + ap.skips.length).map(adayKaydi);
    ap.thr = esikNow; p.ayPlan = ap; pfYaz(p, true);
  }
  if (!canli || V.toplam <= 0) return ap;
  const ok = D.decision.marketOk, alimVar = ok && !(gec && gec.alim);
  const skips = ap ? ap.skips : [], trDone = ap ? ap.trDone : false;
  const A = etkinAdaylar(elde);
  const liste = ok ? A.filter((x) => !skips.includes(x.code)).slice(0, HISSE_SAYISI) : [];
  const listeKod = liste.map((x) => x.code);
  const kom = ayar.kom();
  const haric = [...new Set([...(ap ? ap.haric : []), ...elde])];
  const cands = alimVar ? A.slice(0, HISSE_SAYISI + YEDEK + skips.length).map(adayKaydi) : [];
  const erken = D.decision.kind === 'erken';
  const sonra = gec ? V.hisseler.filter((h) => h.date && h.date > K).map((h) => h.code) : []; // geç açılışta: karardan sonra kendin aldıkların satışa girmez
  const kalan = elde.filter((c) => listeKod.includes(c) || sonra.includes(c));
  const slot = alimVar ? HISSE_SAYISI - (erken ? elde.length : kalan.length) : 0;
  const nb = Math.min(Math.max(slot, 0), cands.filter((c) => !haric.includes(c.code) && !skips.includes(c.code)).length);
  const satilacak = erken ? [] : V.hisseler.filter((h) => !sonra.includes(h.code) && (!listeKod.includes(h.code) || (h.s && h.s.x)));
  // %15 tavan: listede kalan ve payı %15'i aşan hisse %10'a indirilir
  const azalt = [];
  if (alimVar && !erken) for (const h of V.hisseler) {
    if (h.eksik || !listeKod.includes(h.code) || (h.s && h.s.x)) continue;
    const pay = h.deger / V.toplam;
    if (pay > ayar.tavan()) {
      const lot = Math.floor((h.deger - ayar.azaltHedef() * V.toplam) / h.fiyat);
      if (lot > 0) azalt.push({ code: h.code, lot, pay: pay * 100 });
    }
  }
  const bos = V.bos + satilacak.reduce((t, h) => t + h.deger * (1 - kom), 0)
    + azalt.reduce((t, a) => t + a.lot * (V.hisseler.find((h) => h.code === a.code).fiyat) * (1 - kom), 0);
  const hedef = V.toplam * 0.10;
  const tutar = nb > 0 ? Math.min(hedef, bos / (nb * (1 + kom))) : hedef;
  ap = { date: K, kind: D.decision.kind, ok, thr: esikNow, tutar, hedefTutar: hedef, slot, haric, cands,
         sat: erken ? [] : elde.filter((c) => !listeKod.includes(c) && !sonra.includes(c)), azalt, skips, trDone,
         ...(gec ? { gec: gec.gun, alimYok: gec.alim || null, kacan: gec.alim ? liste.filter((x) => !elde.includes(x.code)).length : 0 } : {}) };
  p.ayPlan = ap; pfYaz(p, true);
  return ap;
}

const KAR_NEDEN = 'Son bilançosunda kârı geriledi';
const trAsagi = (s) => (s.xe === undefined ? !!s.x : !!s.xe); // x: satış işareti; xe: yalnız kısa vadeli trendinki (kâr şartı bozulunca ayrılır)
const karPara = (v) => { const a = Math.abs(v), m = a >= 1000; return `${nf(m ? 1 : 0).format(m ? a / 1000 : a)} ${m ? 'milyar' : 'milyon'} TL${v < 0 ? ' zarar' : ''}`; }; // milyon TL
const karDonem = (d) => `${d.slice(0, 4)} ${d[5]}. çeyrek`;
const karSoz = (g) => `${karDonem(g.d)} kârı ${karPara(g.q)}; geçen yılın aynı çeyreği bugünün parasıyla ${karPara(g.qg)}`;
const karSatir = (g) => (g ? bks('Son bilanço', 'kârı geriledi', 'dn', `${karSoz(g)}. ${kisaTarih(g.g)} günü yayımlandı`) : '');
function satisSatiri(h, neden, hedefYeri, tip = 'SAT', extra = {}) {
  const fiyat = h.s ? h.s.p : h.cost;
  const lot = extra.lot !== undefined ? extra.lot : h.lot;
  return { key: `${tip}|${h.code}`, tip, code: h.code, lot, fiyat, tutar: lot * fiyat, neden, hedef: hedefYeri,
           limit: limitFiyat(fiyat), tf: tekFiyat(h.code), ...extra };
}
function plan(p, V) {
  const kom = ayar.kom();
  const pay = altinPayi();
  const hedefYeri = pay === 100 ? altinEt() : ppfEt();
  const ap = ayPlani(p, V);
  const sonrasi = ap && !D.decision.isToday;
  const elde = V.hisseler.map((h) => h.code);
  const satis = [], tut = [], azalt = [];
  for (const h of V.hisseler) {
    const s = h.s;
    let neden = null;
    if (h.eksik || !s) { tut.push(h); continue; } // fiyatı gelmeyen hisse için satış yazılmaz: karar bilinmiyor
    if (s.x) neden = trAsagi(s) ? 'Kısa vadeli trend aşağı döndü' : KAR_NEDEN;
    else if (ap && ap.sat.includes(h.code)) neden = ap.ok ? 'Ay sonu listesinde yok' : 'Borsa zayıf';
    if (neden) satis.push(satisSatiri(h, neden, hedefYeri));
    else tut.push(h);
  }
  if (ap && ap.azalt) for (const a of ap.azalt) {
    const h = V.hisseler.find((x) => x.code === a.code);
    if (!h || h.eksik || !h.s || satis.some((x) => x.code === a.code)) continue;
    const yapildi = p.trades.some((t) => t.side === 'SAT' && t.code === a.code && t.date >= ap.date);
    if (yapildi) continue;
    const lot = Math.min(a.lot, h.lot);
    if (lot > 0) azalt.push(satisSatiri(h, `Payı ${yuzde(a.pay)}: %15 tavanı aştı, %10'a iner`, hedefYeri, 'AZALT', { lot, pay: a.pay }));
  }
  const alis = [];
  let bosSlot = 0;
  const ppfBekle = !!(ap && ap.ok && ppfDurum().thr === null);
  if (ap && ap.ok && !ppfBekle) {
    // bu plan için alınmış hisseler (sonradan EMA ile satılsa bile yerine ay sonuna kadar yenisi alınmaz)
    const alinan = new Set(p.trades.filter((t) => t.side === 'AL' && t.date >= ap.date && !ap.haric.includes(t.code)
      && ap.cands.some((c) => c.code === t.code)).map((t) => t.code));
    const gerek = Math.max(0, ap.slot - alinan.size);
    for (const x of ap.cands) {
      if (alis.length >= gerek) break;
      if (elde.includes(x.code) || alinan.has(x.code) || ap.haric.includes(x.code) || ap.skips.includes(x.code)) continue;
      if (alimaKapali(x.code)) continue; // plan yapıldıktan sonra tedbir geldiyse sıradakine geç
      const st = D.stocks[x.code];
      if (sonrasi && st && st.x) continue;
      const fiyat = sonrasi && st ? st.p : x.price;
      const lot = Math.floor(ap.tutar / (fiyat * (1 + kom)));
      if (lot > 0) alis.push({ key: `AL|${x.code}`, code: x.code, rank: x.rank, yedek: x.rank > HISSE_SAYISI, fiyat, lot, tutar: lot * fiyat, risk: !!(st && st.tr) });
    }
    bosSlot = gerek - alis.length;
  }
  const hisseSonra = tut.reduce((a, h) => a + h.deger, 0) - azalt.reduce((a, x) => a + x.tutar, 0) + alis.reduce((a, x) => a + x.tutar * (1 + kom), 0);
  const bosSonra = Math.max(0, V.toplam - hisseSonra - [...satis, ...azalt].reduce((a, x) => a + x.tutar * kom, 0));
  const altinHedef = bosSonra * (pay || 0) / 100, ppfHedef = bosSonra - altinHedef;
  let transfer = null;
  const esik = Math.max(1000, V.toplam * 0.02), fark = altinHedef - V.altin;
  const ayIcinde = ap && !ap.trDone;
  // para altın fonundayken alım varsa eksilen kısım hisseye gider, PPF'ye geçiş değildir: «Para yeterli mi?» altında ne kadar satılacağı yazar
  const gerek = Math.max(0, alis.reduce((a, x) => a + x.tutar * (1 + kom), 0) - [...satis, ...azalt].reduce((a, x) => a + x.tutar * (1 - kom), 0));
  const alima = pay === 0 && fark < 0 ? Math.min(V.altin, V.altin > V.ppf ? gerek : Math.max(0, gerek - V.ppf)) : 0; // altından PPF'ye geçerken alım da varsa: satılan altının hisselere giden kısmı
  if (pay !== null && !(pay === 100 && fark < 0) && Math.abs(fark) > esik && (ayIcinde || Math.abs(fark) > Math.max(esik, bosSonra * 0.25)))
    transfer = { key: `TR|${pay}`, yon: fark > 0 ? 'altina' : 'ppfye', tutar: Math.abs(fark), altinHedef, ppfHedef, alima, kalan: Math.abs(fark) - alima > esik ? Math.abs(fark) - alima : 0 }; // kalan: alımlardan sonra PPF'ye geçecek para
  return { ap, satis, azalt, alis, tut, transfer, bosSlot, pay, ppfBekle, hedef: { hisse: hisseSonra, altin: altinHedef, ppf: ppfHedef, toplam: V.toplam, n: tut.length + alis.length } };
}

/* ---------- v6.2: karar yolu, tetikleyici seviyeler, süreç karnesi, haftalık değişim, filtre-kapalı geçmişi ---------- */
const buyukHarf = (m) => m ? m.charAt(0).toLocaleUpperCase('tr-TR') + m.slice(1) : '';
function ozetPano(P, V, B, kalan, eski, ust, bitti) { // ekranın tepesi, iki parça: ne yapılacak (cümle) ve panel (borsa kadranı, boştaki para, sıradaki karar). İş varken araya emirler girer
  const ne = buyukHarf(neZaman().toLocaleLowerCase('tr-TR')), kod = (a, f) => `${a.length <= 2 ? a.map((x) => x.code).join(' ve ') : `${a.length} hisse`} ${f}`;
  const is = [];
  if (P.satis.length) is.push(kod(P.satis, 'satılacak'));
  if (P.azalt.length) is.push(kod(P.azalt, 'azaltılacak'));
  if (P.alis.length) is.push(kod(P.alis, 'alınacak'));
  if (P.transfer) is.push(P.transfer.kalan ? `boştaki para ${P.transfer.yon === 'altina' ? 'altın fonuna' : 'PPF\'ye'} geçecek` : 'altın fonu satılacak');
  const uzun = `${ne} ${is.join(', ')}`, kisa = `${ne} ${[P.satis.length + P.azalt.length ? `${P.satis.length + P.azalt.length} satış` : '', P.alis.length ? `${P.alis.length} alış` : '', P.transfer ? 'fon geçişi' : ''].filter(Boolean).join(', ')}`; // tek satıra sığan yazılır
  const bas = kalan.length ? (uzun.length <= 27 ? uzun : kisa) : bitti ? 'İşler tamam' : P.tut.length ? `İşlem yok, ${P.tut.length} hisseyi tutuyoruz` : 'İşlem yok, bekliyoruz';
  const M = D.market, kg = D.nextMonthEnd, gun = kg ? Math.max(isGunuFarki(bugunIso(), kg), 0) : null, not = eski ? `${kisaTarih(D.dataDate)} verisine göre` : ust;
  const uzak = yuzde1(M.ok ? (1 - M.sma200 / M.xu100) * 100 : (M.sma200 / M.xu100 - 1) * 100), yon = M.ok ? 'üstünde' : 'altında';
  const borsa = `<p>BIST100, son 200 iş gününün ortalamasının <b>${yuzde1(M.diffPct)} ${yon}</b>. ${M.ok ? 'Bu yüzden hisse alımı açık.' : 'Bu yüzden yeni hisse alınmaz.'}</p>${bks('BIST100', num(M.xu100))}${bks('200 günlük ortalama', num(M.sma200))}${bks(M.ok ? 'Zayıflaması için' : 'Güçlenmesi için', `${uzak} ${M.ok ? 'düşmeli' : 'yükselmeli'}`)}<p>İbre endeksin ortalamaya uzaklığını gösterir. ${M.ok ? '0’ın soluna geçerse ay sonunda hisseler satılır.' : '0’ın sağına geçince ay sonu beklenmez, ertesi gün alım başlar.'}</p><a class="lnk" href="#liste/nabiz">Piyasa ekranını aç</a>`;
  const nd = bostaNeden(B), para = B.secim === null ? '<p>PPF’nin 12 aylık getirisi eksik. Girince para nerede dursun hesaplanır.</p><a class="lnk" href="#altin/karar">Altın ve PPF ekranını aç</a>'
    : `<p>${P.transfer ? 'Geçiş bekliyor. ' : ''}${buyukHarf(nd)}${nd ? '.' : ''}</p>${B.ppf === null ? '' : bks('PPF, 12 ay net', pct(B.ppf))}${B.net === null ? '' : bks('Altın fonu, 12 ay net', pct(B.net))}${bks('Boştaki paran', tl(V.bos))}<p>Hisseye yatmayan para bu ikisinden birinde durur. Yer, ay sonunda ve fark ${virgul(B.pay, 0)} puanı aşarsa değişir.</p><a class="lnk" href="#altin/karar">Altın ve PPF ekranını aç</a>`;
  const karar = kg ? `<p><b>${trTarih(kg, true).replace(' · ', ' ')}</b> akşamı, borsa kapandıktan sonra üç soruya bakılır:</p><ul class="bk-l"><li>Borsa güçlü mü?</li><li>Hangi hisseler listede?</li><li>Boştaki para nerede dursun?</li></ul><p>İşlemler ertesi iş günü yapılır.</p><button class="btn ghost sm" data-act="takvim">Takvimime ekle</button>` : '';
  return [`<section class="ozet" aria-label="Bugünün özeti">${not ? `<div class="oz-u">${not}</div>` : ''}<h2 class="oz-b">${bas}</h2></section>`, `<div class="kok" id="ozet"><button class="kd" ${kt('borsa', M.ok ? 'Borsa güçlü' : 'Borsa zayıf', borsa)}>${kadran(M)}<span class="kd-m"><span>Borsa</span><b><i style="background:${M.ok ? 'var(--up)' : 'var(--amber)'}"></i>${M.ok ? 'Güçlü' : 'Zayıf'}</b><span>${M.ok ? 'Hisse alımı açık.' : 'Yeni alım yok.'}</span><em>${M.ok ? `Ortalamanın <strong>${yuzde1(M.diffPct)}</strong> üstünde.` : `Açılması için <strong>${uzak}</strong> yükselmeli.`}</em></span></button>
      <div class="kok-h"><button ${kt('para', 'Boştaki para', para)}><span>Boştaki para</span><b${B.secim === 'ALTIN' ? ' class="al"' : B.secim === null ? ' class="am"' : ''}>${B.secim === null ? 'Eksik' : B.secim === 'ALTIN' ? 'Altın fonu' : 'PPF'}</b><small>${B.secim === null ? 'getiriyi gir' : P.transfer ? 'geçiş bekliyor' : tl(V.bos)}</small></button>${gun === null ? '' : `<button ${kt('karar', 'Sıradaki karar', karar)}><span>Sıradaki karar</span><b>${kisaTarih(kg)}</b><small>${gun === 0 ? 'bu akşam' : `${gun} iş günü sonra`}</small></button>`}</div></div>`];
}
function kadran(M) { // imza parça: BIST100'ün 200 günlük ortalamaya uzaklığı; ibre 0'ı geçince alım açılır
  const U = 30, S = 224, X = 100, Y = 97, aci = (y) => (Math.max(-U, Math.min(U, y)) + U) / (2 * U) * S - S / 2;
  const n = (y, r) => { const a = aci(y) * Math.PI / 180; return `${(X + Math.sin(a) * r).toFixed(1)} ${(Y - Math.cos(a) * r).toFixed(1)}`; };
  const yay = (a, b, r) => `M${n(a, r)}A${r} ${r} 0 ${aci(b) - aci(a) > 180 ? 1 : 0} 1 ${n(b, r)}`, v = Math.max(-U, Math.min(U, M.diffPct)); let c = '';
  for (let y = -U; y <= U; y += 2.5) { const ana = y % 10 === 0; c += `<path class="kd-c${ana ? ' a' : ''}${y > 0 ? ' s' : ''}" d="M${n(y, 80)}L${n(y, ana ? 68 : 74)}"/>`; }
  const et = [-20, 0, 20].filter((y) => Math.abs(y - v) > 5).map((y) => { const [x, z] = n(y, 57).split(' '); return `<text class="kd-e" x="${x}" y="${(Number(z) + 4).toFixed(1)}" text-anchor="middle">${y < 0 ? '−' : y > 0 ? '+' : ''}${Math.abs(y)}</text>`; }).join('');
  return `<svg class="kd-s" viewBox="0 0 200 134" aria-hidden="true"><path class="kd-y" d="${yay(-U, U, 87)}"/>${Math.abs(v) < 0.4 ? '' : `<path class="kd-k" style="stroke:var(${M.ok ? '--up' : '--amber'})" d="${v < 0 ? yay(v, 0, 87) : yay(0, v, 87)}"/>`}${c}${et}
    <path d="M100 9.5l-4.6-7.5h9.2z" style="fill:var(--txt)"/><g class="kd-i" style="transform:rotate(${aci(v).toFixed(1)}deg)"><path d="M100 24 102.7 97 101.6 113H98.4L97.3 97z"/></g><circle class="kd-g" cx="100" cy="97" r="8.5"/><circle class="kd-n" cx="100" cy="97" r="2.6"/>
    <text class="kd-d" x="100" y="130" text-anchor="middle">${M.diffPct >= 0 ? '+' : '−'}%${nf(1).format(Math.abs(M.diffPct))}</text></svg>`;
}
const yolAdim = (id, no, soru, cevap, renk, ek, ic) => `<button class="yol" data-kat="${id}" ${kt(id, soru, ic)}><i>${no}</i><span class="yol-m"><span class="yol-s">${soru}</span><span class="yol-c"><b class="${renk}">${cevap}</b> ${ek}</span></span></button>`;
const kuralNeden = (kural, neden) => `<div class="yol-k"><b>Kural</b> ${kural}</div><div class="yol-k"><b>Neden var?</b> ${neden}</div>`;
function kararYolu(P, V, B) { // sistemin sırayla sorduğu sorular, bugünkü cevapları ve cevabı değiştirecek seviyeler
  const M = D.market, G = D.gold || {}, T = G.trigger, R = B.reel, A = [], S = GECMIS && GECMIS.rejim && GECMIS.rejim.sum;
  const altin = B.secim === 'ALTIN', kararG = D.nextMonthEnd ? kisaTarih(D.nextMonthEnd) : 'Ay sonu', uc = (L) => `<div class="kutular">${L.map(([a, b, c = '']) => `<div><div class="k1">${a}</div><div class="k2 ${c}">${b}</div></div>`).join('')}</div>`;
  // 1) borsa
  const bekleyen = P.alis.length && !M.ok && P.ap ? ` Bekleyen alımlar ${kisaTarih(P.ap.date)} kararından.` : '';
  A.push(yolAdim('yol1', A.length + 1, 'Borsa güçlü mü?', M.ok ? 'Evet.' : 'Hayır.', M.ok ? 'up' : 'am', (M.ok ? `Hisse alımı açık.${gsDonus() ? ` ${kisaTarih(gsDonus().date)} günü güçlendi, geri bozulabilir.` : ''}` : 'Yeni hisse alınmaz.') + bekleyen,
    uc([['BIST100', num(M.xu100)], ['Ortalama', num(M.sma200)], ['Fark', `${M.diffPct >= 0 ? '+' : '−'}%${nf(1).format(Math.abs(M.diffPct))}`, M.ok ? 'up' : 'am']]) + kuralNeden('BIST100 son 200 iş gününün ortalamasının üstündeyse borsa güçlü sayılır ve hisse alınır. Altındaysa yeni hisse alınmaz, ay sonunda eldekiler de satılır. Ay içinde güçlenirse ay sonu beklenmez, ertesi gün alım yapılır.',
      `Geniş düşüşlerde güçlü hisseler de düşer; kural parayı o dönemlerde dışarıda tutar. Bedeli, dönüşün ilk kısmını kaçırmaktır.${S ? ` 2010'dan beri ${S.n} zayıf dönem oldu, ortanca ${virgul(S.ayMed, 1)} ay sürdü.` : ''}`) + gsDonusKutu(M.ok) + '<a class="lnk" href="#liste/nabiz">Piyasa nabzını gör</a>'));
  // 2) hangi hisseler: yalnız alım açıkken ya da alım beklerken sorulur
  if (M.ok || P.alis.length) A.push(yolAdim('yol2', A.length + 1, 'Hangi hisseler?', P.alis.length ? `${P.alis.length} hisse alınacak.` : `En güçlü ${HISSE_SAYISI}.`, 'up', P.alis.length ? P.alis.map((x) => x.code).join(', ') : 'Karar gününün listesinden alınır.',
    kuralNeden(`Son 12 ayda (son ay hariç) en çok kazandıran ve PPF'yi geçen ${HISSE_SAYISI} hisse alınır, her birine portföyün %10'u ayrılır. Son bilançosunda kârı gerileyen hisse atlanır, yerine sıradaki alınır.`, 'Güçlü giden hisseler bir süre daha güçlü gitme eğiliminde. Sistemin kazancı bu eğilimden gelir; tek tek hisselerde yanılabilir, bu yüzden para bölünür. Kârı gerileyenlerde bu eğilim geçmişte PPF kadar bile kazandırmadı.') + '<a class="lnk" href="#liste">Listeyi gör</a>'));
  // 3) boştaki para
  A.push(B.secim === null ? yolAdim('yol3', A.length + 1, 'Boştaki para nerede dursun?', 'PPF getirisi eksik.', 'am', 'Altın ekranından gir.', `<p>PPF’nin 12 aylık getirisi otomatik alınamadı. Fon sayfasındaki getiriyi Altın ekranına girince paranın yeri hesaplanır.</p><a class="lnk" href="#altin">Altın sekmesine git</a>`)
    : yolAdim('yol3', A.length + 1, 'Boştaki para nerede dursun?', altin ? 'Altın fonunda.' : 'PPF\'de.', altin ? 'al' : '', `${P.transfer ? 'Geçiş bekliyor. ' : ''}${buyukHarf(bostaNeden(B))}${bostaNeden(B) ? '.' : ''}`,
      bostaOlcer(B) + kuralNeden(`Ay sonunda altın fonunun ve PPF'nin 12 aylık net getirisi karşılaştırılır. Fark ${virgul(B.pay, 0)} puanı aşarsa öndekine geçilir. Faiz enflasyonun altındaysa karşılaştırmaya bakılmaz, para altında durur.`,
        `Hisse almadığın dönemde de para erimesin diye. ${virgul(B.pay, 0)} puan şartı, her küçük dalgada gidip gelmeyi önler.`) + '<a class="lnk" href="#altin/karar">Altın ve PPF ekranını gör</a>'));
  // 4) eldeki hisseler
  if (V.hisseler.length) {
    const zayif = P.satis.filter((x) => x.neden.startsWith('Kısa vadeli') || x.neden === KAR_NEDEN), diger = P.satis.filter((x) => !zayif.includes(x)), veriYok = P.tut.filter((x) => !x.s), tut = P.tut.filter((x) => x.s);
    const ek = [zayif.length ? `<b>${zayif.map((x) => x.code).join(', ')}</b> satılacak.` : '', diger.length ? `Ay sonu kararıyla <b>${diger.map((x) => x.code).join(', ')}</b> satılacak.` : '', tut.length ? `${zayif.length || diger.length ? 'Tutulan: ' : 'Hepsini tut: '}${tut.map((x) => x.code).join(', ')}.` : '', veriYok.length ? `Verisi yok: ${veriYok.map((x) => x.code).join(', ')}.` : ''].filter(Boolean).join(' ');
    const sn = gsSinirKarar(tut);
    A.push(yolAdim('yol4', A.length + 1, 'Elindeki hisselerden zayıflayan var mı?', zayif.length ? 'Evet.' : 'Hayır.', zayif.length ? 'dn' : 'up', ek + sn.ek,
      kuralNeden(`Her akşam her hissenin kısa vadeli trendine ve yeni bilançosuna bakılır. Trendi aşağı dönen ya da kârı gerileyen hisse, kârda da olsa zararda da olsa ertesi gün satılır.`, 'Kaybı küçükken kesmek, kazananı taşımak için. Testte işlemlerin yaklaşık yarısı kârla kapandı, ama ortalama kazanç ortalama kaybın 3 katıydı.') + sn.ic + '<a class="lnk" href="#portfoy">Hisselerimi gör</a>'));
  }
  // ne olursa ne değişir
  const Q = [], uzak = (x) => `%${nf(1).format(Math.abs(x))}`;
  if (!M.ok) {
    Q.push([`BIST100 ${num(M.sma200)} üstünde kapanırsa`, `şimdi ${num(M.xu100)}, ${uzak((M.sma200 / M.xu100 - 1) * 100)} yükselmeli`, 'Hisse alımı açılır']);
    if (P.tut.length) Q.push([`${kararG} günü borsa hâlâ zayıfsa`, 'ay sonu kapanışına bakılır', `Kalan ${P.tut.length} hisse de satılır`]);
  } else Q.push([`${kararG} günü BIST100 ≈ ${num(M.sma200)} altındaysa`, `şimdi ${num(M.xu100)}, ${uzak(M.diffPct)} üstünde`, P.tut.length || P.alis.length ? 'Bütün hisseler satılır' : 'Yeni hisse alınmaz']);
  for (const { x, q } of gsYakinlar(P.tut).filter((a) => a.q.olur).slice(0, 2)) Q.push([`${gsGun()} ${x.code} ${num(q.f, 2)} TL altında kapanırsa`, `şimdi ${num(x.s.p, 2)} TL`, 'Ertesi gün satılır']);
  if (B.secim !== null && T && !(R && R.on)) Q.push(T.side === 'giris'
    ? [`${kisaTarih(T.date)} günü gram altın ≈ ${num(T.need)} TL üstündeyse`, `şimdi ${num(G.today.gram)}, %${nf(0).format(Math.abs(T.pct))} yükselmeli`, 'Para altına geçer']
    : [`${kisaTarih(T.date)} günü gram altın ≈ ${num(T.need)} TL altındaysa`, `şimdi ${num(G.today.gram)}`, 'Para PPF\'ye döner']);
  if (B.mola) Q.push([`Gram altın ≈ ${num(G.sic.sinir)} TL altına inerse`, `şimdi ${num(G.today.gram)}; sıçrama söner`, 'Para altına döner']);
  if (R && R.rate !== undefined && R.infl12 !== undefined) {
    const alt = `faiz %${virgul(R.rate, 1)}, enflasyon %${virgul(R.infl12, 1)}`;
    if (R.on) Q.push(['Ay sonunda faiz enflasyonun üstüne çıkarsa', alt, '12 aylık karşılaştırmaya dönülür']);
    else if (B.kural !== 'ALTIN') Q.push(['Ay sonunda faiz enflasyonun altına inerse', alt, 'Para altına geçer']);
  }
  return `<div class="card" id="yol">${kb('Karar nasıl verildi?', { i: bi('yolnot', 'Karar nasıl verilir?', '<p>Sistem her akşam aynı soruları aynı sırayla sorar. Cevaplar yalnız fiyat, faiz ve enflasyon verisinden çıkar; yorum ya da tahmin yoktur.</p><p>Bir satıra dokununca kuralı, nedenini ve bugünkü rakamları görürsün.</p>') })}${A.join('')}
    <details class="yol-d" data-kat="degisir"${ACIK.degisir ? ' open' : ''}><summary>Ne olursa ne değişir?</summary>${Q.map((q) => `<div class="yol-q"><span>${q[0]}<em>${q[1]}</em></span><b>${q[2]}</b></div>`).join('')}<div class="note" style="margin-top:6px">${T && B.secim !== null && !(R && R.on) ? 'Altın seviyesi, PPF getirisi böyle giderse geçerli. ' : ''}Bunlar kuralların hesabıdır; tahmin ya da yatırım tavsiyesi değildir.</div></details></div>`;
}
/* Karnem: üç soru tek yerde. 1) kazandırıyor mu 2) kurala uyuyor muyum 3) yıl özeti ve 10 yıllık yol */
function karneSurec(p, V) {
  const u = uyumOzet(p), dd = dususDurumu(p), s = sapmaBedeli(p, V), derin = dd && dd.dd < -NORMAL_DUSUS;
  let yorum = '';
  if (u.n >= 3 && u.oran < 70) yorum = 'Kuraldan sapma var; sonuç sistemin sonucu olmayabilir. Asıl iş, listeyi olduğu gibi uygulamak.';
  else if (derin) yorum = 'Düşüş testte yaşanan aralığın dışında. Kurallara uysan bile veriyi ve kayıtlarını kontrol et.';
  else if (u.n >= 3 && u.oran >= 90) yorum = 'Kuralı uyguluyorsun' + (dd ? ', düşüş de testte yaşanan aralıkta.' : '.');
  else if (u.n || dd || s) yorum = 'Genel olarak yolunda' + (u.n && u.oran < 90 ? '; küçük gecikmeler var.' : '.');
  const H = aylikHarita(p), G = golgeHarita(), ortak = D.shadow && D.shadow.started ? Object.keys(G).filter((k) => H[k] !== undefined).sort().slice(-6) : [];
  const sat = (a, b, cls = '') => `<div class="row"><span class="small sub">${a}</span><b class="${cls}">${b}</b></div>`, az = s && Math.abs(s.tl) < V.toplam * 0.001;
  const sistem = ortak.length ? `<div class="kr-s h"><span>Ay</span><span>Sen</span><span>Sistem</span><span>Fark</span></div>${ortak.map((k) => { const f = H[k] - G[k]; return `<div class="kr-s"><span>${AY3[Number(k.slice(5)) - 1]} ${k.slice(0, 4)}</span><span>${pct(H[k])}</span><span>${pct(G[k])}</span><span class="${Math.abs(f) > 2 ? 'dn' : 'muted'}">${pct(f)}</span></div>`; }).join('')}
      <div class="note" style="margin-top:6px">${D.shadow.approx ? 'PPF verisi alınamadığı için sistem getirisi yaklaşık. ' : ''}Sistem: kuralları birebir uygulayan sanal portföy. Fark 2 puanı aşarsa sebebi genelde geciken işlem, atlanan hisse ya da fiyat kaymasıdır.</div>`
    : `<div class="note" style="margin-top:6px">${D.shadow && D.shadow.started ? 'Sistemle aylık farkın, ilk ay tamamlanınca burada görünecek.' : `Kuralları birebir uygulayan sanal portföy ${D.shadow ? kisaTarih(D.shadow.start) : '31 Aralık'} kapanışında başlar; seninle farkı ay ay burada görünür.`}</div>`;
  return { u, html: `${yorum ? `<div class="dk-c kr-c">${yorum}</div>` : ''}
    ${u.n ? sat(dokS('uyum', 'Kurala uyum (son 12 ay)'), `${yuzde(u.oran)} · ${u.ok}/${u.n}`) : ''}
    ${u.n && (u.gec || u.kacti) ? sat('Geç yapılan ve yapılmayan', `${u.gec} ve ${u.kacti}${u.sonKotu ? ` <span class="small muted">(son ${kisaTarih(u.sonKotu)})</span>` : ''}`, 'dn') : ''}
    ${dd ? sat('Portföy zirveden', aralikYazi(dd.dd)) : ''}
    ${s ? sat(dokS('sapma', 'Sapma bedeli'), az ? '0 TL' : (s.tl >= 0 ? '+' : '−') + tl(Math.abs(s.tl)), az ? '' : s.tl >= 0 ? 'up' : 'dn') : ''}${sistem}` };
}
function karneSatiri(p, V) { // Bugün ekranı: tek satır, dokununca Karnem açılır
  if (!Object.keys(p.snaps).length) return '';
  const r = reelKazanc(p), u = uyumOzet(p), ayni = r && Math.abs(r.fark) < Math.max(1, r.dursa * 0.003);
  const oz = [r ? (ayni ? 'PPF ile aynı' : `PPF'ye göre <span class="${kzSinif(r.fark)}">${kzTl(r.fark)}</span>`) : 'ay sonunda başlar', u.n ? `uyum ${yuzde(u.oran)}` : ''].filter(Boolean).join(' · ');
  return `<button class="kr-git" data-act="karne"><span class="ct">Karnem</span><small>${oz}</small></button>`;
}

/* ---------- likidite uyarısı, dolum kalitesi, çıkış kriteri (v6.0) ---------- */
const LK_UYARI = 2, LK_YUKSEK = 5; // emir / 60 günlük ortalama günlük hacim, yüzde (ihtiyat eşiği; geriye dönük test edilmedi)
function likidite(code, tutar) {
  const s = D.stocks && D.stocks[code], vm = s && s.vm; if (!vm || !tutar) return null;
  const oran = tutar / (vm * 1e6) * 100;
  return { oran, seviye: oran >= LK_YUKSEK ? 2 : oran >= LK_UYARI ? 1 : 0 };
}
function lkNot(code, tutar) {
  const l = likidite(code, tutar); if (!l || !l.seviye) return '';
  return `⚠ Emir, hissenin ortalama günlük işlem hacminin %${virgul(l.oran, 1)}'${sayiEk(virgul(l.oran, 1), 'si')}. ${l.seviye === 2 ? 'Yüksek: emri parçalara bölüp limitle ver, fiyatı kaydırabilir.' : 'Biraz yüksek: tek emirde fiyat kayabilir, limitle ver.'}`;
}
const refFiyat = (code, tarih) => (D.stocks && D.stocks[code] && tarih === D.dataDate ? D.stocks[code].p : undefined);
function dolumKarti(p) {
  const T = p.trades.filter((t) => (t.side === 'AL' || t.side === 'SAT') && t.ref && t.price && t.amount && !t.tah); // plan ya da kapanış fiyatıyla yazılanlar dolum sayılmaz
  if (T.length < 3) return '';
  const fark = (t) => (t.side === 'AL' ? t.price / t.ref - 1 : t.ref / t.price - 1) * 100; // artı = senin aleyhine
  const ort = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  const al = ort(T.filter((t) => t.side === 'AL').map(fark)), sat = ort(T.filter((t) => t.side === 'SAT').map(fark));
  const kom = T.reduce((x, t) => x + (t.fee || 0), 0) / T.reduce((x, t) => x + t.amount, 0) * 100, kay = ort(T.map(fark));
  const toplam = kom + kay, model = ayar.kom() * 100;
  const f = (x) => (x === null ? '–' : (x >= 0 ? '+' : '−') + '%' + nf(2).format(Math.abs(x)));
  return katla('dolum', 'Dolum kalitesi', `maliyet %${nf(2).format(Math.max(toplam, 0))}`, `<div>
    <div class="row"><span class="small sub">Kayıtlı işlem</span><b>${T.length}</b></div>
    <div class="row"><span class="small sub">Alış, günün kapanışına göre</span><b class="${al > 0.1 ? 'dn' : ''}">${f(al)}</b></div>
    <div class="row"><span class="small sub">Satış, günün kapanışına göre</span><b class="${sat > 0.1 ? 'dn' : ''}">${f(sat)}</b></div>
    <div class="row"><span class="small sub">Komisyon (ortalama)</span><b>%${nf(2).format(kom)}</b></div>
    <div class="row"><span class="small sub">Tek yönlü gerçek maliyet · modeldeki</span><b class="${toplam > model ? 'dn' : 'up'}">%${nf(2).format(Math.max(toplam, 0))} · %${nf(2).format(model)}</b></div></div>
    <div class="note">Artı fark senin aleyhine. Kapanış, işlemin yapıldığı günün kapanışıdır; yalnız gerçekleşen fiyatını yazdığın işlemler sayılır. Gerçek maliyet modeldekinden düşükse Ayarlar'daki maliyeti düşürebilirsin; yüksekse sebebi genelde kayma ya da geç emirdir.</div>`);
}
function cikisKriteri(p) {
  const bas = D.shadow && D.shadow.start; if (!bas) return '';
  const [y, m] = bas.split('-').map(Number), mm = m + 18, yy = y + Math.floor((mm - 1) / 12), ay = ((mm - 1) % 12) + 1;
  const son = `${yy}-${String(ay).padStart(2, '0')}-${String(new Date(yy, ay, 0).getDate()).padStart(2, '0')}`;
  const kalan = Math.max(0, Math.round(isGunuFarki(bugunIso(), son) / 21));
  return katla('cikis', 'Sistem bozuldu mu?', krDurmaOzet(p), krDurmaIc(p, `Değerlendirme günü ${trTarih(son)}${kalan ? ` (yaklaşık ${kalan} ay sonra)` : ''}. O gün sanal portföyün net getirisi PPF'nin altındaysa <b>dur, birlikte inceleyelim:</b> yeni alımı durdur, eldeki hisseler kendi satış sinyaliyle çıksın. Bu tek başına bırakma sebebi değildir; sağlam sistem de 18 ay sonunda yaklaşık 4 kezde 1 PPF'nin gerisinde kalıyor.`));
}

/* ---------- işlem kaydı ---------- */
function islemKaydet(p, { tur, code, lot, fiyat, tarih, tutar, nasil, azalt, tah }) { // tah: plan fiyatıyla yazıldı, akşam gerçek fiyatla düzelir (kayit.js)
  const kom = ayar.kom();
  if (code && typeof bolIsle === 'function') bolIsle(p, code, tarih, tur === 'SAT' ? lot : 0);
  if (p.ayPlan && tarih >= p.ayPlan.date) p.ayPlan.kilit = true;
  const g0 = altinDeger(p.cash.gold), kasaYeri = (t) => { const kg = altinDeger(p.cash.gold) - g0; if (altinPayi() === 100 || Math.abs(kg) > 0.005) t.kg = Math.round(kg * 100) / 100; }; // kg: tutarın altın fonuna giren ya da oradan çıkan kısmı; kayıt düzeltilirse para aynı yere döner
  if (tur === 'AL') {
    const tut = lot * fiyat, masraf = tut * kom;
    const h = p.holdings.find((x) => x.code === code);
    if (h && !h.eksik) { const l = h.lot + lot; h.cost = (h.lot * h.cost + tut + masraf) / l; h.lot = l; }
    else if (h) { h.lot = lot; h.cost = (tut + masraf) / lot; h.date = tarih; delete h.eksik; }
    else p.holdings.push({ code, lot, cost: (tut + masraf) / lot, date: tarih });
    bosParadanDus(p, tut + masraf);
    p.trades.unshift({ date: tarih, code, side: 'AL', lot, price: fiyat, amount: tut, fee: masraf, ref: refFiyat(code, tarih), ...(tah ? { tah: 1 } : {}) }); kasaYeri(p.trades[0]);
    uyumIsle(p, ['AL|' + code], tarih);
  } else if (tur === 'SAT') {
    const h = p.holdings.find((x) => x.code === code); if (!h) return;
    lot = Math.min(lot, h.lot);
    const tem = (h.tem || 0) * lot / h.lot, tut = lot * fiyat, masraf = tut * kom, kz = tut - masraf - lot * h.cost + tem;
    if (tem) h.tem -= tem;
    h.lot -= lot; if (h.lot <= 0) p.holdings = p.holdings.filter((x) => x !== h);
    bosParayaEkle(p, tut - masraf, altinPayi() ?? 0);
    const t = { date: tarih, code, side: 'SAT', lot, price: fiyat, amount: tut, fee: masraf, pl: kz, cost: h.cost, buyDate: h.date || null, ref: refFiyat(code, tarih) };
    if (nasil) t.how = nasil;
    if (tem) t.tem = tem;
    if (azalt) t.azalt = true;
    if (tah) t.tah = 1;
    kasaYeri(t); p.trades.unshift(t);
    uyumIsle(p, ['SAT|' + code, 'AZALT|' + code], tarih);
    if (kz < 0 && !azalt) p.zararNotu = { date: tarih, code, pct: kz / (lot * h.cost) * 100 };
  } else if (tur === 'ALTINA' || tur === 'PPFYE') {
    ppfSabitle(p);
    if (tur === 'ALTINA') { const x = Math.min(tutar, p.cash.ppf.tl); p.cash.ppf.tl -= x; altinEkle(p, x); tutar = x; }
    else { const v = altinDeger(p.cash.gold); const x = Math.min(tutar, v); altinCikar(p, x); p.cash.ppf.tl += x; tutar = x; }
    p.trades.unshift({ date: tarih, code: tur === 'ALTINA' ? 'PPF → ALTIN' : 'ALTIN → PPF', side: 'TRANSFER', amount: tutar });
    if (p.ayPlan) p.ayPlan.trDone = true;
    uyumIsle(p, ['TR|100', 'TR|0'], tarih);
  }
}

/* ---------- disiplin: sistemin söylediği işler zamanında yapıldı mı ---------- */
function isGunu0(x, P, p) { // işin doğduğu gün: uygulama geç açıldıysa uyum gerçek günden sayılır
  const st = D.stocks[x.code], h = p.holdings.find((y) => y.code === x.code);
  if (x.tip === 'SAT' && st && st.x && st.xs) return h && h.date && h.date > st.xs ? h.date : st.xs;
  return P.ap && P.ap.gec ? P.ap.date : D.dataDate;
}
function uyumGuncelle(p, kalan) {
  p.uyum = p.uyum || {};
  const bugun = bugunIso();
  const acik = new Set();
  for (const x of kalan) {
    const sig = p.seen[x.key] || D.dataDate;
    const id = `${x.key}@${sig}`; acik.add(id);
    if (!p.uyum[id]) p.uyum[id] = { k: x.key, s: sig, d: sonrakiIsGunu(sig), t: null };
  }
  for (const [id, u] of Object.entries(p.uyum)) {
    if (u.t || u.x || acik.has(id)) continue;
    if (bugun > u.d) u.x = 'kacti'; else delete p.uyum[id]; // vadesinden önce plandan düştüyse sayılmaz
  }
  const sinir = iso(new Date(parseIso(bugun).getTime() - 400 * 86400000));
  for (const [id, u] of Object.entries(p.uyum)) if (u.d < sinir) delete p.uyum[id];
}
function uyumIsle(p, anahtarlar, tarih, x = null) {
  p.uyum = p.uyum || {};
  for (const u of Object.values(p.uyum)) if (!u.t && !u.x && anahtarlar.includes(u.k)) { u.t = tarih; if (x) u.x = x; }
}
function uyumOzet(p) {
  const bugun = bugunIso(), sinir = iso(new Date(parseIso(bugun).getTime() - 365 * 86400000));
  let ok = 0, gec = 0, kacti = 0, sonKotu = null;
  for (const u of Object.values(p.uyum || {})) {
    if (u.d < sinir) continue;
    if (u.x === 'atla' || (u.t && u.t <= u.d)) ok++;
    else if (u.t) { gec++; if (!sonKotu || u.t > sonKotu) sonKotu = u.t; }
    else if (u.x === 'kacti' || bugun > u.d) { kacti++; if (!sonKotu || u.d > sonKotu) sonKotu = u.d; }
  }
  const n = ok + gec + kacti;
  const ilk = Object.values(p.uyum || {}).map((u) => u.d).sort()[0] || null;
  const bas = sonKotu || ilk;
  const ay = bas ? Math.floor((parseIso(bugun) - parseIso(bas)) / (30.44 * 86400000)) : 0;
  return { n, ok, gec, kacti, oran: n ? ok / n * 100 : null, sonKotu, ay };
}
function sapmaBedeli(p, V) {
  if (!D.shadow || !D.shadow.started) return null;
  const H = aylikHarita(p), G = golgeHarita(), basAy = D.shadow.start.slice(0, 7);
  const ortak = Object.keys(G).filter((k) => H[k] !== undefined && k > basAy).sort();
  if (!ortak.length) return null;
  const sen = ortak.reduce((a, k) => a * (1 + H[k] / 100), 1), sis = ortak.reduce((a, k) => a * (1 + G[k] / 100), 1);
  return { tl: V.toplam - V.toplam * sis / sen, sen: (sen - 1) * 100, sis: (sis - 1) * 100, ay: ortak.length };
}

/* ---------- 30 günlük çizgi: portföy ve PPF ---------- */
function hero30(p) {
  const ilkAkis = p.flows.length ? p.flows.map((x) => x.date).sort()[0] : ''; /* para ilk girmeden önceki günlerde PPF işlemiyordu; kıyas oradan başlamasın */
  const g = Object.keys(p.snaps).sort().filter((d) => d >= ilkAkis).slice(-31); if (g.length < 5) return '';
  const A = [100], B = [100]; let idx = 100;
  for (let i = 1; i < g.length; i++) {
    const a = p.snaps[g[i - 1]], b = p.snaps[g[i]];
    if (a.v) idx *= (b.v - (b.f - a.f)) / a.v;
    A.push(idx); B.push(100 + ppfDonem(g[0], g[i]));
  }
  const t0 = parseIso(g[0]).getTime(), t1 = parseIso(g[g.length - 1]).getTime() || t0 + 1, W = 320, H = 62;
  const tum = A.concat(B), mn = Math.min(...tum), mx = Math.max(...tum), pay = Math.max((mx - mn) * 0.12, 0.05);
  const X = (d) => ((parseIso(d).getTime() - t0) / Math.max(t1 - t0, 1) * (W - 5)).toFixed(1), Y = (v) => (H - 5 - (v - (mn - pay)) / ((mx + pay) - (mn - pay)) * (H - 10)).toFixed(1);
  const hat = (S) => S.map((v, i) => X(g[i]) + ',' + Y(v)).join(' '), gun = Math.round((t1 - t0) / 86400000), son = A[A.length - 1], sP = B[B.length - 1], fark = son - sP;
  const ac = `<p>Paran son ${gun} günde <b class="${kzSinif((son - 100) * 100)}">${pct(son - 100)}</b> değişti. Aynı para PPF'de dursaydı <b>${pct(sP - 100)}</b> kazanırdı.</p><p>${Math.abs(fark) < 0.05 ? 'Aralarında fark yok.' : `Aradaki fark ${nf(1).format(Math.abs(fark))} puan, ${fark > 0 ? 'senin lehine' : 'PPF önde'}.`} Para ekleyip çekmen hesaptan ayrılır. Kesikli çizgi PPF'dir.</p><button class="btn ghost sm" data-act="karne">Karnemi aç</button>`;
  return `<div class="spark"><button class="spark-b" data-act="pfGrafik" aria-label="Son ${gun} gün: portföy ve PPF. Büyüt"><svg viewBox="0 0 ${W} ${H}" aria-hidden="true"><defs><linearGradient id="hg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F5F3EE" stop-opacity=".2"/><stop offset="1" stop-color="#F5F3EE" stop-opacity="0"/></linearGradient></defs><polygon points="0,${H} ${hat(A)} ${W - 5},${H}" fill="url(#hg)"/><polyline points="${hat(B)}" fill="none" style="stroke:var(--mut)" stroke-width="1.6" stroke-dasharray="4 4"/><polyline points="${hat(A)}" fill="none" style="stroke:var(--txt)" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${W - 5}" cy="${Y(son)}" r="3.6" style="fill:var(--txt)"/></svg></button>
    <div class="sl"><button class="dok" data-act="pfGrafik">Son ${gun} gün, büyüt</button>${dok('sen_ppf', `Sen <b>${pct(son - 100)}</b>, PPF <b>${pct(sP - 100)}</b>`, 'Sen ve PPF', ac)}</div></div>`;
}

/* ---------- düşüş modu ---------- */
function dususDurumu(p) {
  const g = Object.keys(p.snaps).sort(); if (g.length < 5) return null;
  let idx = 1, pk = 1, pkT = g[0];
  for (let i = 1; i < g.length; i++) {
    const a = p.snaps[g[i - 1]], b = p.snaps[g[i]]; if (!a.v) continue;
    idx *= (b.v - (b.f - a.f)) / a.v;
    if (idx > pk) { pk = idx; pkT = g[i]; }
  }
  return { dd: (idx / pk - 1) * 100, zirve: pkT };
}
const DUSUS_OZET = () => { const o = GECMIS && GECMIS.dusus_ozet, k = GECMIS && GECMIS.mdd_k; return o ? `Testte sistem yılda ortalama ${virgul(o.yilda, 1)} kez %10'dan büyük düşüş yaşadı; bunların yarısı %${nf(0).format(Math.abs(o.medyan_derinlik))}'${sayiEk(nf(0).format(Math.abs(o.medyan_derinlik)), 'den')} derindi. En derini %${nf(0).format(Math.abs(o.en_derin))}${(GECMIS.dususler || []).some((x) => x.d === o.en_derin && x.t !== '2026-10') ? '.' : ': 2026’da üç hisse haftalarca tabanda kilitlendi ve satılamadı.'} Karar günü farklı olsaydı en kötü durumda %${nf(0).format(Math.abs(k.en_kotu))} olurdu.` : 'Testte sistem yılda ortalama 1 kez %10\'dan büyük düşüş yaşadı; bunların yarısı %14\'ten derindi, en derini %33 oldu (kâr şartından önceki kuralla).'; };
function dususKarti(dd, p, V) {
  const DL = (GECMIS && GECMIS.dususler) || DUSUSLER, derin = DL.filter((x) => x.d <= dd).length, n = DL.length;
  const u = uyumOzet(p);
  return `<div class="card calm">${kb('Düşüş modu: sakin ol')}
    <div class="buyuk">Portföy zirvesinden ${yuzde1(dd)} aşağıda</div>
    <div class="small sub" style="margin-top:6px">${DUSUS_OZET()}
    ${derin ? `Testteki ${n} büyük düşüşün ${derin} tanesi bundan derindi.` : 'Bu düşüş testtekilerin hepsinden derin; yine de 10 yıllık simülasyonlar %45\'e kadar düşüşü olası gösteriyor.'}
    Dipten toparlanma genelde 3 ay, zirveye dönüş ortalama 5 ay sürdü. ${krRenk(dd) === 'k' ? '' : "<b style=\"color:var(--txt)\">−%33'e kadar düşüş testte de yaşandı; tek başına sistemin bozulduğunu göstermez.</b> Yapılacak tek şey listeyi uygulamak."}</div>${krDusus(dd)}
    ${u.n ? `<div class="small muted" style="margin-top:6px">Disiplin: uyum ${yuzde(u.oran)}${u.ay >= 1 && !u.gec && !u.kacti ? ` · ${u.ay} aydır kesintisiz` : ''}</div>` : ''}</div>`;
}

/* ---------- getiri hesapları (telefondaki günlük kayıtlardan) ---------- */
function gunDegeri(p, V) { // veri gününün kapanışındaki değer: o günden sonra kaydedilen işlemlerin fiyat farkı ve masrafı ayrılır, geçmiş gün bozulmaz
  return p.trades.reduce((x, t) => {
    const s = t.date > D.dataDate && t.side !== 'TRANSFER' ? D.stocks[t.code] : null; if (!s) return x;
    return x + (t.side === 'AL' ? t.amount + t.fee - t.lot * s.p : t.lot * s.p - t.amount + t.fee);
  }, V.toplam);
}
function anlikKaydet(p, V) {
  const f = p.flows.reduce((a, x) => a + x.amount, 0);
  if (V.toplam > 0) { const g = D.gold && D.gold.today && D.gold.today.gram; p.snaps[D.dataDate] = { v: Math.round(gunDegeri(p, V)), f: Math.round(f), ...(g ? { g } : {}) }; pfYaz(p, true); }
}
function aylikHarita(p) { // {'2027-01': getiri%} para giriş-çıkışından arındırılmış
  const g = Object.keys(p.snaps).sort(), out = {};
  const aylar = [...new Set(g.map((d) => d.slice(0, 7)))];
  for (const ay of aylar) {
    const icinde = g.filter((d) => d.startsWith(ay)), once = g.filter((d) => d < ay + '-01');
    if (!once.length) continue;
    const a = p.snaps[once[once.length - 1]], b = p.snaps[icinde[icinde.length - 1]];
    if (a.v) out[ay] = ((b.v - (b.f - a.f)) / a.v - 1) * 100;
  }
  return out;
}
function donemGetirisi(harita, onEk) { // yıl ya da dönem için zincirlenmiş getiri
  const v = Object.entries(harita).filter(([k]) => k.startsWith(onEk)).map(([, x]) => x);
  return v.length ? (v.reduce((a, x) => a * (1 + x / 100), 1) - 1) * 100 : null;
}
const golgeHarita = () => { const o = {}; if (D.shadow && D.shadow.started) for (const m of D.shadow.months) o[m.m] = m.r; return o; };

/* ---------- zarar sonrası kısa not ---------- */
function zararNotuMetni(p) {
  const z = p.zararNotu; if (!z) return null;
  const yil = z.date.slice(0, 4);
  const sat = p.trades.filter((t) => t.side === 'SAT' && !t.azalt && t.date.startsWith(yil) && t.pl !== undefined);
  const yuz = (t) => { const mal = t.amount - t.fee - t.pl; return mal ? t.pl / mal * 100 : 0; };
  const kar = sat.filter((t) => t.pl > 0), zar = sat.filter((t) => t.pl <= 0);
  const ort = (a) => a.length ? a.reduce((s, t) => s + yuz(t), 0) / a.length : null;
  const bas = `${esc(z.code)} ${pct(z.pct)} zararla kapandı.`;
  if (sat.length < 5) return `${bas} Bu normal: testte işlemlerin yaklaşık yarısı kârla kapandı, ama ortalama kazanç ortalama kaybın 3 katıydı. Sistemin kazancı az sayıdaki büyük kazançtan gelir.`;
  return `${bas} Bu yıl ${sat.length} satışın ${kar.length}'${sayiEk(kar.length, 'si')} kârlı (${yuzde(kar.length / sat.length * 100)}); testte beklenen yaklaşık %48. Ortalama kazanç ${pct(ort(kar))}, ortalama kayıp ${pct(ort(zar))}. Zararı küçük tutmak kuralın işi; sen sadece uygula.`;
}

/* ---------- durumsal tavsiyeler ---------- */
function tavsiyeBul(p, V, P) {
  if (!ayar.tavsiye()) return null;
  const ay = D.dataDate.slice(0, 7);
  if (p.tips[ay]) return null;
  const H = aylikHarita(p);
  const buAy = H[ay];
  if (buAy !== undefined && buAy <= -8)
    return { id: 'kotu-ay', metin: `Bu ay portföy ${pct(buAy)} oldu. Testte sistemin büyük düşüşleri genelde %14 civarındaydı; −%33'e kadarı testte de yaşandı. Kuralları değiştirmek için en kötü zaman şimdi. Bir sonraki ay sonuna kadar sadece listeyi uygula.` };
  const yil = D.dataDate.slice(0, 4), benim = donemGetirisi(H, yil);
  if (benim !== null && Number(ay.slice(5)) >= 4 && D.ppf && D.ppf.ytd !== null && benim < D.ppf.ytd - 10)
    return { id: 'ppf-geride', metin: `Bu yıl şu ana kadar PPF önde (sen ${pct(benim)}, PPF ${pct(D.ppf.ytd)}). 17 yıllık testte bu birkaç yılda yaşandı ve sonraki yıllar çoğunlukla telafi etti. Sistemi tek yıla göre değil, 3 yıllık sonuca göre değerlendir.` };
  for (const s of [...P.satis, ...P.azalt]) {
    const ilk = p.seen[s.key];
    if (ilk && isGunuFarki(ilk, D.dataDate) >= 2)
      return { id: 'sat-gecikti', metin: `${s.code} için satış ${isGunuFarki(ilk, D.dataDate)} iş günüdür bekliyor. Testte satışı 5 iş günü geciktirmek yılda 4,3, 10 gün geciktirmek 7,8 puan götürdü. Limitli emri sabah girebilirsin; dolmazsa ${sonSaat()}'de piyasa emriyle satarsın.` };
  }
  for (const h of V.hisseler) {
    if (!h.eksik && h.kzPct >= 50 && !(p.tips.buyuk || []).includes(h.code))
      return { id: 'buyuk:' + h.code, metin: `${h.code} alıştan bu yana ${pct(h.kzPct, 0)} kazandırdı. Kâr almak cazip gelebilir ama sistemin kazancı bu tür hisselerden geliyor. Payı %15'i aşarsa ay sonunda %10'a indirilecek; kısa vadeli trendi aşağı dönerse sistem zaten sattırır.` };
  }
  if (ay.endsWith('-01')) {
    const gecen = String(Number(yil) - 1);
    const t = p.trades.filter((x) => x.date.startsWith(gecen) && x.side !== 'TRANSFER');
    const masraf = t.reduce((a, x) => a + (x.fee || 0), 0);
    if (t.length >= 10)
      return { id: 'komisyon', metin: `Geçen yıl ${t.length} işlem yaptın ve yaklaşık ${tl(masraf)} işlem maliyeti ödedin. Maliyet yarıya inseydi yaklaşık ${tl(masraf / 2)} daha kazanırdın. Aracı kurumunun güncel komisyonunu kontrol etmeye değer.` };
  }
  return null;
}

/* ---------- ekranlar ---------- */
function tazelik() {
  return D.dataDate < beklenenVeriTarihi() ? `<button class="fresh old" data-act="saglik"><i></i><span>Veri eski</span></button>`
    : `<button class="fresh ok" data-act="saglik"><i></i><span>${D.dataDate === bugunIso() ? `${D.updated.slice(11, 16)}<span class="fr-u"> güncel</span>` : `${kisaTarih(D.dataDate)}<span class="fr-u"> verisi</span>`}</span></button>`; // başlıkta günün tarihi, burada verinin günü
}
const pfKoyulan = (p) => p.flows.reduce((a, x) => a + x.amount, 0);
function pfBas(p, V, ad) { // toplam; sağda paranın durduğu yer (dökümü kutuda)
  const dag = [['Tamamı hissede', V.hisse], ['Tamamı PPF\'de', V.ppf], ['Tamamı altın fonunda', V.altin]].filter((x) => x[1] > V.toplam * 0.005), pay = (x) => `%${nf(0).format(x / (V.toplam || 1) * 100)}`;
  const ic = `${bks('Hisseler', tl(V.hisse), '', pay(V.hisse))}${bks(ppfEt(), tl(V.ppf), '', pay(V.ppf))}${bks(AltinEt(), tl(V.altin), '', pay(V.altin))}${V.ppf > 0.5 ? `<p>PPF'deki paran bugünkü faizle günde yaklaşık <b>${tl(ppfGunlukNet() * V.ppf)}</b> kazanıyor (vergi düşülmüş).</p>` : ''}`;
  return `<div class="pf-l"><span class="lbl">${ad}</span>${dok('dagilim', dag.length === 1 ? dag[0][0] : `%${Math.round(V.hisse / (V.toplam || 1) * 100)} hisse`, 'Paran nerede?', ic)}</div><div class="big">${num(V.toplam)} <small>TL</small></div>`;
}
function pfBuAy(p, V) { // bu ayın getirisi; ilk ay henüz kayıt yokken, para yalnız PPF'deyse PPF'nin getirisi
  const ay = D.dataDate.slice(0, 7), H = aylikHarita(p); if (H[ay] !== undefined) return H[ay];
  if (V.hisseler.length || V.altin > 0.5 || p.trades.length || !p.flows.length) return null;
  const ilk = p.flows.map((x) => x.date).sort()[0], bas = ilk > `${ay}-01` ? ilk : `${ay}-01`; return bas < D.dataDate ? ppfDonem(bas, D.dataDate) : null;
}
function pfDeger(p, V) { // değer çizgisi: günlük kayıtlar; kesikli basamak koyduğun para. Kayıt azken ve para yalnız PPF'deyken aradaki günler faizle hesaplanır
  let N = Object.keys(p.snaps).sort().map((g) => [g, p.snaps[g].v, p.snaps[g].f]); const ilk = p.flows.map((x) => x.date).sort()[0]; if (!ilk || !(pfKoyulan(p) > 0)) return '';
  if (N.length < 5 && !p.trades.length && !V.hisseler.length && V.altin <= 0.5 && ilk < D.dataDate) {
    const gun = Math.round((parseIso(D.dataDate) - parseIso(ilk)) / 864e5), ad = Math.max(1, Math.ceil(gun / 40)), son = p.flows.filter((x) => x.date <= D.dataDate), P = []; if (gun < 4) return '';
    for (let i = 0; i <= gun; i += ad) { const g = iso(new Date(parseIso(ilk).getTime() + Math.min(i, gun) * 864e5 + 432e5)), f = son.filter((x) => x.date <= g); P.push([g, f.reduce((a, x) => a + x.amount * (1 + ppfDonem(x.date, g) / 100), 0), f.reduce((a, x) => a + x.amount, 0)]); }
    const oran = gunDegeri(p, V) / (P[P.length - 1][1] || 1); N = Math.abs(oran - 1) < 0.03 ? P.concat(P[P.length - 1][0] < D.dataDate ? [[D.dataDate, gunDegeri(p, V), pfKoyulan(p)]] : []) : []; // bakiye elle düzeltildiyse uydurma çizgi çizilmez
  }
  N = N.filter((x) => x[0] >= ilk && x[1] > 0); if (N.length < 5) return '';
  const W = 320, H = 92, t0 = parseIso(N[0][0]).getTime(), t1 = parseIso(N[N.length - 1][0]).getTime(), hep = N.flatMap((x) => [x[1], x[2]]), mn = Math.min(...hep), mx = Math.max(...hep), X = (g) => ((parseIso(g).getTime() - t0) / Math.max(1, t1 - t0) * (W - 6)).toFixed(1), Y = (v) => (H - 7 - (v - mn) / Math.max(mx - mn, 1) * (H - 18)).toFixed(1);
  const hat = N.map((x) => `${X(x[0])},${Y(x[1])}`).join(' '), koy = N.map((x, i) => (i && x[2] !== N[i - 1][2] ? `${X(x[0])},${Y(N[i - 1][2])} ` : '') + `${X(x[0])},${Y(x[2])}`).join(' '), son = N[N.length - 1];
  return `<svg class="pf-g" viewBox="0 0 ${W} ${H}" role="img" aria-label="Portföy değeri ${kisaTarih(N[0][0])} gününden bugüne: ${tl(N[0][1])}, şimdi ${tl(son[1])}; koyduğun ${tl(son[2])}"><defs><linearGradient id="pg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F5F3EE" stop-opacity=".2"/><stop offset="1" stop-color="#F5F3EE" stop-opacity="0"/></linearGradient></defs><polygon points="0,${H} ${hat} ${X(son[0])},${H}" fill="url(#pg)"/><polyline points="${koy}" fill="none" style="stroke:var(--mut)" stroke-width="1.5" stroke-dasharray="4 4"/><polyline points="${hat}" fill="none" style="stroke:var(--txt)" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${X(son[0])}" cy="${Y(son[1])}" r="4" style="fill:var(--txt)"/></svg>
    <div class="pf-e"><span>${gunEk(N[0][0], 'den')} beri</span><span>kesikli çizgi: koyduğun para</span></div>`;
}
function pfUclu(p, V) { // üç rakam: bu ay (ya da bugün), toplam kazanç, PPF'nin günlük kazancı ya da son düşüş
  const L = [], koy = pfKoyulan(p), kar = V.toplam - koy, gun = ayar.gunluk() && V.hisseler.length, d = gun ? gunlukFark(V) : pfBuAy(p, V), f = ppfGunlukNet() * V.ppf, r = (x) => kzSinif(x);
  if (d !== null) L.push([gun ? 'Bugün' : 'Bu ay', pct(d), r(d * 100)]);
  if (koy > 0) L.push([dok('topkar', 'Toplam kazanç', 'Toplam kazanç', `${bks('Bugünkü değer', tl(V.toplam))}${bks('Koyduğun para', tl(koy))}${bks('Fark', kzTl(kar), r(kar), pct(kar / koy * 100))}<p>Hisse, PPF, altın ve temettü birlikte; masraflar düşülmüş. Nereden geldiği Portföy › Kazanç’ta.</p>`), kzTl(kar), r(kar)]);
  if (f >= 0.5) L.push(['PPF günde', `+${tl(f)}`, 'up']);
  return L.length ? `<div class="pf-u">${L.map(([a, b, c]) => `<div><small>${a}</small><b class="${c}">${b}</b></div>`).join('')}</div>` : '';
}
function kurulumKarti() {
  return `<div class="card">${kb('Başlangıç')}<div class="small sub" style="margin:-4px 0 12px">Sisteme ayırdığın toplam parayı gir. Elinde hisse varsa sonra Portföy'den ekleyebilirsin.</div>
    ${kaydetSatiri('basIn', '', 'ör. 400.000', 'Toplam para (TL)', 'numeric')}
    <div class="small sub" style="margin-top:14px">Telefon değiştirdiysen yedeğini yükle${window.BMCloud && window.BMCloud.hazir() ? ' ya da Google hesabınla gir' : ''}:</div>
    <div class="grid2" style="margin-top:8px"><button class="btn ghost sm" data-act="yedekYukle">Yedeği yükle</button>${window.BMCloud && window.BMCloud.hazir() ? '<button class="btn ghost sm" data-act="girisYap">Google ile gir</button>' : ''}</div>
    <input type="file" id="yedekDosya" accept="application/json,.json" style="display:none"><span class="okmsg" id="yedekMsg"></span></div>`;
}
function tedbirliEldekiler(V) {
  const satirlar = [];
  for (const h of V.hisseler) {
    const t = tedbirBul(h.code); if (!t || t.lv < ayar.tedbirEsik()) continue;
    satirlar.push(`<b>${h.code}</b>: ${esc(t.ad)}${t.son ? ` (${gunEk(t.son, 'e')} kadar)` : ''}`);
  }
  return satirlar.length ? `<div class="banner warn">${ICON.warn}<span>${satirlar.join(', ')}. Elindeki hisse bu yüzden satılmaz; çıkış kuralı aynen geçerli.${V.hisseler.some((h) => tekFiyat(h.code)) ? ' Tek fiyatta satış gerekirse kapanış seansında satılır.' : ''}</span></div>` : '';
}

/* ---------- sistem geçmişi: Motor dışında hazırlanan simülasyon (gecmis.json) ---------- */
function gecmisEgri(kom) { // 6 maliyet seviyesinin eğrisi arasında log-doğrusal ara değer
  const C = GECMIS.maliyetler, S = GECMIS.sistem, Y = GECMIS.yillik;
  const x = Math.max(C[0], Math.min(C[C.length - 1], kom));
  let i = 0; while (i < C.length - 2 && x > C[i + 1]) i++;
  const t = (x - C[i]) / (C[i + 1] - C[i]);
  const eg = S[i].map((v, j) => Math.exp(Math.log(v) * (1 - t) + Math.log(S[i + 1][j]) * t));
  const ara = (k) => Y[i][k] * (1 - t) + Y[i + 1][k] * t;
  return { eg, mdd: ara('mdd'), reelC: ara('reel_cagr'), nomC: ara('nom_cagr'), kisit: kom < C[0] || kom > C[C.length - 1] };
}
function gecmisGrafik(seriler, ay) {
  const W = 340, Hh = 188, sag = 44, gw = W - sag, n = ay.length;
  const tum = seriler.flatMap((s) => s.v), lo = Math.log(Math.min(1, ...tum) * 0.9), hi = Math.log(Math.max(...tum) * 1.1);
  const X = (i) => (i / (n - 1) * gw).toFixed(1), Y = (v) => (Hh - (Math.log(v) - lo) / (hi - lo) * Hh).toFixed(1);
  const izg = [0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000].filter((v) => Math.log(v) > lo && Math.log(v) < hi)
    .map((v) => `<line class="gg" x1="0" y1="${Y(v)}" x2="${gw}" y2="${Y(v)}"/><text class="eks" x="2" y="${Number(Y(v)) - 3}">×${String(v).replace('.', ',')}</text>`).join('');
  const yil = Array.from({ length: Math.floor((Number(ay[n - 1].slice(0, 4)) - 2010) / 4) + 1 }, (_, i) => 2010 + 4 * i).map((y) => { const i = ay.indexOf(y + '-01'); const j = y === 2010 ? 0 : i; return j < 0 ? '' : `<text class="eks" x="${X(j)}" y="${Hh + 15}" text-anchor="${y === 2010 ? 'start' : X(j) > gw - 20 ? 'end' : 'middle'}">${y}</text>`; }).join('');
  const cizgi = seriler.map((s) => `<polyline points="${s.v.map((v, i) => `${X(i)},${Y(v)}`).join(' ')}" fill="none" class="${s.cls || ''}" style="${s.cls ? '' : `stroke:${s.renk}`}" stroke-width="${s.kalin || 1.6}" ${s.kesik ? 'stroke-dasharray="4 3"' : ''}/>`).join('');
  const et = seriler.map((s) => ({ y: Math.max(8, Number(Y(s.v[n - 1]))), s })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < et.length; i++) if (et[i].y - et[i - 1].y < 12) et[i].y = et[i - 1].y + 12;
  const son = et.map((e) => `<text x="${gw + 4}" y="${(e.y + 3).toFixed(1)}" font-size="12" font-weight="700" ${e.s.cls ? 'class="gts"' : `style="fill:${e.s.yazi || e.s.renk}"`}>×${e.s.v[n - 1] >= 100 ? Math.round(e.s.v[n - 1]) : virgul(e.s.v[n - 1], 1)}</text>`).join('');
  return `<svg viewBox="0 0 ${W} ${Hh + 18}" width="100%" role="img" aria-label="Sistem, BIST100 ve PPF birikimli getirisi">${izg}${cizgi}${yil}${son}</svg>`;
}
function gecmisBeklenti(eg, tu) { // kaydırmalı pencerelerde reel getiri dağılımı (aylık eğriden)
  const n = eg.length, cikti = {};
  for (const h of [12, 36]) {
    const r = [];
    for (let i = 0; i + h < n; i++) { const x = (eg[i + h] / eg[i]) / (tu[i + h] / tu[i]); r.push((h === 12 ? x - 1 : Math.pow(x, 12 / h) - 1) * 100); }
    const s = r.slice().sort((a, b) => a - b), q = (p) => { const k = (s.length - 1) * p, a = Math.floor(k), b = Math.ceil(k); return s[a] + (s[b] - s[a]) * (k - a); };
    cikti[h] = { n: r.length, p5: q(0.05), p25: q(0.25), p50: q(0.5), p75: q(0.75), p95: q(0.95), neg: r.filter((x) => x < 0).length / r.length * 100, min: s[0] };
  }
  return cikti;
}
function beklentiKarti(eg, tu) {
  const b = gecmisBeklenti(eg, tu), s1 = (x) => (x >= 0 ? '+' : '−') + nf(0).format(Math.abs(x));
  const satir = (ad, k) => `<div class="gtr"><span>${ad}</span><b class="${k.p5 >= 0 ? 'up' : 'dn'}">${s1(k.p5)}</b><span>${s1(k.p25)}</span><b>${s1(k.p50)}</b><span>${s1(k.p75)}</span><span>${s1(k.p95)}</span></div>`;
  return `<div class="kr-b"><h4>Beklenti aralığı, reel</h4>
    <div class="card tight gtab"><div class="gth"><span>Süre</span><span>Kötü %5</span><span>%25</span><span>Orta</span><span>%75</span><span>İyi %5</span></div>${satir('1 yıl', b[12])}${satir('3 yıl*', b[36])}</div>
    <div class="note" style="margin-top:10px">Bir yıllık dönemlerin %${nf(0).format(b[12].neg)}'${sayiEk(nf(0).format(b[12].neg), 'si')} reel olarak eksi bitti, en kötüsü ${s1(b[12].min)}. ${dok('beklenti', 'Nasıl okunur?', 'Beklenti aralığı', `<p>Simülasyonda her başlangıç ayından 1 ya da 3 yıl ilerisine bakıldı (${b[12].n} ve ${b[36].n} kaydırmalı pencere).</p><p>* 3 yıl: yıllık ortalama. Pencereler üst üste biner; bağımsız 3 yıllık dönem sayısı 6 civarıdır, bu yüzden «3 yılda hiç kaybetmedi» bir garanti değildir.</p><p>Borsadan çıkan hisseler eksik olduğu için gerçek beklentiyi yılda yaklaşık 0,3–1,5 puan daha düşük tut. Yatırım tavsiyesi değildir.</p>`)}</div></div>`;
}
function eskiKuralKart(g) { // kâr şartı ne değiştirdi: iki kural yan yana (işlem maliyeti %0,20)
  const E = g.eskiKural; if (!E) return ''; const a = E.eski, b = E.yeni, Y = a.reel.map((x, i) => [2010 + i, b.reel[i] - x]), iyi = Y.filter((x) => x[1] >= 0.05).length, geri = Y.filter((x) => x[1] <= -0.05), en = geri.slice().sort((p, q) => p[1] - q[1])[0], top = Y.slice().sort((p, q) => q[1] - p[1])[0];
  const sr = (ad, x, y, dn) => `<div class="gl-s gl-3"><span>${ad}</span><span class="${dn ? 'dn' : ''}">${x}</span><span class="${dn ? 'dn' : 'up'}">${y}</span></div>`, y1 = (x) => `${x < 0 ? '−' : ''}%${nf(1).format(Math.abs(x))}`;
  return `<div class="card" id="eskikural">${kb('Kâr şartı ne değiştirdi?', { i: bi('eskikural', 'Kâr şartı', `<p>${SOZLUK.kar[1]}</p><p>113 çeşit denendi, en iyisi buydu. Kâr bilgileri hisseler arasında 100 kez karıştırılıp aynı arama yapıldı; hiçbiri bu sonuca ulaşamadı. Resmî sınavda sekiz ölçütün yedisi tamam, şans ölçütü eksik.</p><p>Eski kural parasız denemede yan yana yürümeye devam ediyor: gerçek farkı orada göreceksin.</p>`), sag: `${kisaTarih(E.t)} ${E.t.slice(0, 4)}` })}
    <div class="gl-s gl-3 h"><span></span><span>Eski kural</span><span>Şimdiki</span></div>${sr('Yıllık reel getiri', y1(a.reel_cagr), y1(b.reel_cagr))}${sr('En derin düşüş', y1(a.mdd), y1(b.mdd), 1)}${sr('En kötü yıl, reel', y1(Math.min(...a.reel)), y1(Math.min(...b.reel)), 1)}
    <p class="small sub" style="margin:10px 0 0">${Y.length} yılın ${iyi} tanesinde şimdiki kural önde${en ? `; en çok ${en[0]}’${sayiEk(String(en[0]), 'de')} geride kaldı (${nf(0).format(Math.abs(en[1]))} puan)` : ''}. Farkın büyük parçası ${top[0]}’${sayiEk(String(top[0]), 'den')} geliyor (${nf(0).format(top[1])} puan)${top[0] === 2026 ? ': o yıl tabana kilitlenen IEYHO, MANAS ve ALKLC’yi kâr şartı elerdi' : ''}. Kuralı bu rakamlara bakarak seçtik; ileride fark daha küçük olabilir.</p></div>`;
}
function gecmisHtml() { // Sistem geçmişi › Getiri (ekranın kendisi yanilgi.js'te)
  if (!GECMIS) return '<div class="card"><div class="small sub">Yükleniyor… İnternet bağlantın yoksa bu sayfa ilk açılışta görünmez.</div></div>';
  const g = GECMIS, kom = ayar.kom(), { eg, mdd, reelC, nomC, kisit } = gecmisEgri(kom), reel = store.get('gecmisReel', true);
  const ay = g.ay, tu = g.tufe_endeks, n = ay.length;
  const sonYil = Number(ay[n - 1].slice(0, 4)), yarim = g.veri_sonu < rpSonIsGunu(`${sonYil}-12`), yilSon = (s, y) => { const i = ay.indexOf(y + '-12'); return s[i < 0 ? n - 1 : i]; };
  const YILLAR = []; for (let y = 2010; y <= sonYil; y++) YILLAR.push(y);
  const nom = YILLAR.map((y) => (yilSon(eg, y) / (y === 2010 ? 1 : yilSon(eg, y - 1)) - 1) * 100);
  const enf = g.tufe_yillik, rl = nom.map((x, i) => ((1 + x / 100) / (1 + enf[i] / 100) - 1) * 100);
  const yr = (parseIso(g.veri_sonu) - new Date(2009, 11, 31)) / 86400000 / 365.25;
  const cgE = (s) => (Math.pow(s[n - 1] / tu[n - 1], 1 / yr) - 1) * 100;
  const xu = g.yillik_xu100, pp = g.yillik_ppf;
  const bol = (s) => s.map((v, i) => reel ? v / tu[i] : v);
  const seri = [{ v: bol(g.xu100), renk: 'var(--mut)', kalin: 1.5 }, { v: bol(g.ppf), renk: 'var(--gold)', yazi: 'var(--goldt)', kalin: 1.5 }, { v: bol(eg), cls: 'gs', kalin: 2.4 }];
  if (!reel) seri.push({ v: tu, renk: 'var(--dn)', kesik: true, kalin: 1.3 });
  const kr = g.karar_gunu_reel, d1 = (x) => (x >= 0 ? '+' : '−') + nf(0).format(Math.abs(x));
  const satir = (y, i) => `<div class="gtr"><span>${y}${y === sonYil && yarim ? '*' : ''}</span><b class="${nom[i] >= 0 ? 'up' : 'dn'}">${d1(nom[i])}</b><b class="${rl[i] >= 0 ? 'up' : 'dn'}">${d1(rl[i])}</b><span>${d1(xu[i])}</span><span>${d1(pp[i])}</span><span>${d1(enf[i])}</span></div>`;
  const mal = '%' + nf(2).format(kom * 100), sat = (a, b, cls = '') => `<div class="row"><span class="sub">${a}</span><b class="${cls}">${b}</b></div>`;
  const iyi = rl.indexOf(Math.max(...rl)), kotu = rl.indexOf(Math.min(...rl)), sg = g.saglama;
  return `<div class="card">${kb('Ne kazandırdı?', { sag: `${gunEk(g.veri_sonu, 'e')} kadar` })}${ucSatir(`Sistem 2010’dan beri alım gücünü yılda %${nf(1).format(reelC)} artırdı. BIST100 ${pct(cgE(g.xu100), 1)}, PPF ${pct(cgE(g.ppf), 1)}.`, `Kazanç birkaç güçlü yılda toplanıyor: en iyisi ${YILLAR[iyi]} (reel ${pct(rl[iyi], 0)}), en kötüsü ${YILLAR[kotu]} (${pct(rl[kotu], 0)}).`, 'Bu gerçek sonuç değil. Kuralı geçmişe bakarak seçtiğimiz için ileride daha azını bekle.')}</div>
    <div class="small sub">Kuralların 2010'dan ${trTarih(g.veri_sonu)}'${sayiEk(g.veri_sonu.slice(0, 4), 'e')} kadar geriye dönük uygulanması. Simülasyondur, gerçek sonuç değildir.${g.canli ? ` ${trTarih(g.canli)} gününden sonrası canlı denemedir: kararlar o gün verildi.` : ''}</div>
    <div class="seg"><button class="${reel ? 'on' : ''}" aria-pressed="${reel}" data-act="gecmisMod" data-v="reel">Reel</button><button class="${!reel ? 'on' : ''}" aria-pressed="${!reel}" data-act="gecmisMod" data-v="nom">Nominal</button></div>
    <div class="card">${gecmisGrafik(seri, ay)}
      <div class="leje" style="margin:10px 0 0"><span><i></i>Sistem</span><span><i style="border-color:var(--mut)"></i>BIST100</span><span><i style="border-color:var(--gold)"></i>PPF</span>${reel ? '<span>1 = enflasyon</span>' : '<span><i class="kes" style="border-color:var(--dn)"></i>Enflasyon</span>'}</div></div>
    <div class="card tight">
      ${sat('Sistem, yıllık reel', '%' + nf(1).format(reelC))}${sat('Sistem, yıllık nominal', '%' + nf(1).format(nomC))}
      ${sat('BIST100 ve PPF, yıllık reel', `${pct(cgE(g.xu100), 1)} ve ${pct(cgE(g.ppf), 1)}`)}
      ${sat('1 TL bugün ne oldu?', `${num(eg[n - 1], 0)} TL <span class="small muted">(reel ${num(eg[n - 1] / tu[n - 1], 0)})</span>`)}
      ${sat('En büyük düşüş', `−%${nf(1).format(Math.abs(mdd))}`, 'dn')}${sat('En kötü yıl (reel)', pct(Math.min(...rl), 0), 'dn')}</div>
    ${eskiKuralKart(g)}
    <div class="lnk-d"><a class="lnk" href="#kiyas/sistem">Altın, konut ve dolarla karşılaştır</a><a class="lnk" href="#gecmis/karar">Nerede yanıldı, neden?</a></div>
    <div class="note">26 Aralık 2026’da kâr şartı kurala girdi; bu sayfadaki bütün rakamlar yeni kuralla baştan hesaplandı. 23 Aralık 2026’da düzeltildi: tabanda kilitlenen hisse artık satılmış, tavandaki alınmış sayılmıyor. O düzeltmeden önce eski kuralda yıllık reel %27,0, en büyük düşüş %22,3 yazıyordu. <a href="#gecmis/duzeltme">Bütün düzeltmeler</a></div>
    <div class="note">Buradaki PPF getirisi temkinlidir: 2019-2025'te gerçek fonlar yılda 1-7 puan daha çok kazandırdı. Gerçek fon getirisiyle eski kuralın yıllık reel getirisi 0,4 puan düşük çıkmıştı (maliyet %0,20 için), çünkü yedi ay boştaki para altın yerine PPF'de dururdu.</div>
    <div class="kr-b"><h4>Yıl yıl, yüzde</h4><div class="card tight gtab"><div class="gth"><span>Yıl</span><span>Sistem</span><span>Reel</span><span>BIST100</span><span>PPF</span><span>TÜFE</span></div>${YILLAR.map((y, i) => satir(y, i)).join('')}</div>
    <div class="note" style="margin-top:10px">${yarim ? `* ${sonYil}: ${gunEk(g.veri_sonu, 'e')} kadar. ` : ''}Ayarlar'daki işlem maliyetin (${mal}, her alış ve satışta) kullanıldı${kisit ? '; değer simülasyonun sınırına (0 ile %0,6) çekildi' : ''}. Maliyeti değiştirirsen sayfa yeniden hesaplanır.</div></div>
    ${beklentiKarti(eg, tu)}
    <div class="note">Karar gününü ayın son gününden farklı seçseydin reel getiri yılda %${nf(0).format(kr.min)} ile %${nf(0).format(kr.max)} arasında değişirdi (22 farklı günün ortalaması %${nf(0).format(kr.ort)}; maliyet %0,20 için). Burada gösterilen, kuralın uyguladığı ay sonu günüdür. Bu fark şans payıdır, tekrarlanmasını beklemek yanlış olur.</div>
    <details class="ky-det"><summary><span class="ky-sum-t">Varsayımlar</span><i class="ky-chev"></i></summary><div class="ky-det-b"><ul class="gvar">${g.varsayim.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><div class="note">Hazırlanma: ${trTarih(g.uretim)}. Ayın 1’inde ve 16’sında baştan hesaplanır, yeni günler eklenir. Kurallar değişince bu simülasyon yeniden hazırlanır; tarih eskiyse güncel kurallarla uyuşmayabilir.</div></div></details>
    ${sg ? `<div class="note">${trTarih(sg.t)}: ${esc(sg.m)}</div>` : ''}
    <div class="note">Geçmiş getiri geleceği garanti etmez. Simülasyonda gerçek hayattaki gecikmeler, aracı kurum farkları ve geçmiş tedbir kararları tam yansımaz. Yatırım tavsiyesi değildir.</div>`;
}
const NORMAL_DUSUS = 33; // kâr şartından önceki kuralın testteki en derin düşüşü; yeni kuralınki daha az (%21), temkin için sınır değişmedi
function aralikYazi(dd) {
  const w = Math.min(100, Math.abs(dd) / NORMAL_DUSUS * 100);
  const d = dd > -10 ? 'normal aralık' : dd >= -NORMAL_DUSUS ? 'testte yaşanan aralıkta' : 'testin dışında, kontrol et';
  return `${dd > -0.5 ? 'zirvede' : 'zirveden −' + yuzde1(dd)} · ${d}<span class="aralik"><i style="width:${w.toFixed(0)}%"></i></span>`;
}
function gramAltin(p, d) { // o günün gram altını: kayıtlı görüntü → bugünkü veri → 1 yıllık haftalık grafikten ara değer
  if (p.snaps[d] && p.snaps[d].g) return p.snaps[d].g;
  const T = D.gold && D.gold.today, c = D.gold && D.gold.chart; if (T && T.date === d) return T.gram;
  if (!c || !c.gram || c.gram.length < 2 || !c.from || !c.to || d < c.from || d > c.to) return null;
  const a = parseIso(c.from), x = (parseIso(d) - a) / (parseIso(c.to) - a) * (c.gram.length - 1), k = Math.min(Math.floor(x), c.gram.length - 2);
  return c.gram[k] + (c.gram[k + 1] - c.gram[k]) * (x - k);
}
function reelKazanc(p) { // ay ay ve toplam: sen, PPF, gram altın, enflasyon; ayrıca "PPF'de dursaydı" tutarı
  const H = aylikHarita(p), aylar = Object.keys(H).sort(); if (!aylar.length) return null;
  const tufe = (D.cpi && D.cpi.aylik) || {}, sonT = Object.keys(tufe).sort().slice(-1)[0], g = Object.keys(p.snaps).sort();
  let sen = 1, enf = 1, ppf = 1, altin = 1, tahmin = false, bas = null; const satir = [];
  for (const a of aylar) {
    const once = g.filter((d) => d < a + '-01').pop(), son = g.filter((d) => d.startsWith(a)).pop(), th = tufe[a] === undefined;
    if (!bas) bas = once; if (th) tahmin = true;
    const e = !th ? tufe[a] : (sonT ? tufe[sonT] : 0), pp = ppfDonem(once, son), g0 = gramAltin(p, once), g1 = gramAltin(p, son), al = g0 && g1 ? (g1 / g0 - 1) * 100 : null;
    sen *= 1 + H[a] / 100; enf *= 1 + e / 100; ppf *= 1 + pp / 100; altin = altin === null || al === null ? null : altin * (1 + al / 100);
    satir.push({ ay: a, sen: H[a], ppf: pp, altin: al, enf: e, tahmin: th, suruyor: a === D.dataDate.slice(0, 7) && !D.isMonthEnd });
  }
  const son = g[g.length - 1], ic = g.filter((d) => d >= bas); // aynı para, aynı giriş-çıkışlarla PPF'de dursaydı
  let dursa = p.snaps[bas].v * (1 + ppfDonem(bas, son) / 100);
  for (let i = 1; i < ic.length; i++) { const f = p.snaps[ic[i]].f - p.snaps[ic[i - 1]].f; if (f) dursa += f * (1 + ppfDonem(ic[i], son) / 100); }
  const y = (x) => x === null ? null : (x - 1) * 100;
  return { n: aylar.length, sen: y(sen), enf: y(enf), ppf: y(ppf), altin: y(altin), tahmin, satir, bas, son, simdi: p.snaps[son].v, dursa, fark: p.snaps[son].v - dursa };
}
function karneDeger(p) {
  const r = reelKazanc(p);
  if (!r) return '<div class="small sub">Bir ay sonu geçince burada her ay tek satır oluşur: senin paran, PPF, altın ve enflasyon aynı sürede ne yaptı.</div>';
  const fE = r.sen - r.enf, fP = r.sen - r.ppf, f = (x) => nf(1).format(Math.abs(x)), ayni = Math.abs(r.fark) < Math.max(1, r.dursa * 0.003);
  const cevap = ayni ? `Şimdilik PPF ile aynı.${p.holdings.length || p.cash.gold.units ? '' : ' Paran PPF\'de beklediği için bu normal; fark, sistem hisseye ya da altına geçince oluşur.'}`
    : `Sistem PPF'ye göre <span class="${kzSinif(r.fark)}">${tl(Math.abs(r.fark))}</span> ${r.fark > 0 ? 'kazandırdı' : 'geride kaldı'}.`;
  const yz = (x) => Math.abs(x) < 0.05 ? '%0,0' : pct(x), h = (x, ek = '') => `<span class="${x === null ? '' : kzSinif(Math.abs(x) < 0.05 ? 0 : x * 100)}">${x === null ? '–' : ek + yz(x)}</span>`, duz = (x, ek = '') => `<span>${x === null ? '–' : ek + yz(x)}</span>`;
  const sat = (ad, x, cls = '') => `<div class="dk ${cls}"><span>${ad}</span>${h(x.sen)}${duz(x.ppf)}${duz(x.altin)}${duz(x.enf, x.tahmin ? '≈' : '')}</div>`;
  const son = r.satir.slice(-12).reverse();
  const bas = `${fE >= 0 ? 'Enflasyonu' : 'Enflasyonun'} ${f(fE)} puan ${fE >= 0 ? 'geçtin' : 'gerisindesin'}${ayni ? '' : `, PPF'${fP >= 0 ? 'yi' : 'nin'} ${f(fP)} puan ${fP >= 0 ? 'geçtin' : 'altında kaldın'}`}.`;
  return `<div class="dk-c kr-c">${cevap}</div>
    <div class="small sub" style="margin-top:6px">Bugün <b>${tl(r.simdi)}</b>, hep PPF'de dursaydı <b>${tl(r.dursa)}</b>. ${bas}</div>
    <div class="dk h" style="margin-top:12px"><span></span><span>Sen</span><span>PPF</span><span>Altın</span><span>Enflasyon</span></div>${son.map((x) => sat(`${AY3[+x.ay.slice(5) - 1]} ’${x.ay.slice(2, 4)}${x.suruyor ? '<em>sürüyor</em>' : ''}`, x)).join('')}${sat(`Toplam<em>${r.n} ay</em>`, r, 'top')}
    ${r.n < 12 ? `<div class="ky-kutu" style="margin-top:12px"><b>Henüz erken.</b> ${r.n} ayın sonucu büyük ölçüde şanstır. Hüküm için en az 12 ay, bir sorun olup olmadığını Portföy › Kazanç'taki «Sistem bozuldu mu?» bölümü söyler.</div>` : ''}
    ${nasil('deger', `Para giriş-çıkışın hesaptan arındırılır; «PPF'de dursaydı» tutarına aynı günlerde aynı para eklenir. PPF net, altın masrafsız gram altındır. «≈»: o ayın enflasyonu açıklanmadı, son açıklanan ay kullanıldı.</p><p>Bu sürümden önceki günlerin altın fiyatı haftalık grafikten yaklaşık alınır. Kayıt telefonda tutulur, uygulamayı ay sonlarında açman gerekir.`)}`;
}
const SOK_ESIK = -5; /* BIST100 günlük değişimi bu seviyeye eşit ya da altındaysa sakin not çıkar */
function sokGunu() { // motorun yazdığı günlük değişim (bir önceki kapanışa göre)
  const d = D && D.market ? D.market.d1 : null; return typeof d === 'number' && d <= SOK_ESIK ? d : null;
}
function sokKarti(V) {
  const d = sokGunu(); if (d === null) return '';
  const pf = V && V.hisseler.length ? ` Portföyün bugün ${pct(gunlukFark(V))}.` : '';
  return `<div class="card sok">${kb('Sert düşüş günü')}
    <div class="buyuk">BIST100 ${kisaTarih(D.dataDate)} günü %${virgul(Math.abs(d), 1)} düştü.${pf}</div>
    <div class="small sub" style="margin-top:6px">Bu büyüklükte günler 2010'dan beri 35 kez yaşandı, yani yılda yaklaşık 2. Geçmişte bu günlerde sistem endeksin kabaca yarısı kadar düştü.</div>
    <div class="small sub" style="margin-top:6px">Bugün kuralları değiştirmene gerek yok. Karar günü ve çıkış sinyalleri her zamanki gibi geçerli; listende iş varsa onu yap, yoksa bekle. Testlerde panik satışı ya da acil korunma sonucu iyileştirmedi.</div></div>`;
}
let SON_KALAN = null, SAKIN_PK = null;
function sakinOnay(ek) {
  const eski = document.getElementById('sakin'); if (eski) eski.remove();
  const d = document.createElement('div'); d.id = 'sakin'; d.className = 'sakin'; d.setAttribute('role', 'status');
  d.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.5 2.5L16 9.5"/></svg><div class="st">İşler tamam</div><div class="ss">${ek}</div>`;
  d.addEventListener('click', () => d.remove()); document.body.appendChild(d);
  setTimeout(() => { if (d.parentNode) d.remove(); }, 4200);
  if (typeof titret === 'function') try { titret(); } catch (e) { /* yok say */ }
}

function ekranBugun() {
  let h = `<div class="head"><div><svg class="wm" viewBox="0 0 1874 745" role="img" aria-label="ivme"><use href="#ivme"/></svg><div class="subt gun">${GUNLER[trSimdi().getDay()]}, ${kisaTarih(bugunIso())}</div></div><div class="hbtns">${tazelik()}${araDug()}${ayarDug()}</div></div>`;
  if (!D.decision) return h + `<div class="banner red">${ICON.warn}<span>Motor eski sürümde. GitHub'daki motor.py dosyasını güncelle.</span></div>`;
  let p = pfOku(); { const dz = kytDuzelt(p); if (dz) { p = dz; pfYaz(p); } } // plan fiyatıyla yazılanlar gerçek fiyatla düzelir
  const V = degerleme(p);
  anlikKaydet(p, V);
  const P = plan(p, V);
  const kalan = [...P.satis, ...P.azalt, ...P.alis, ...(P.transfer ? [P.transfer] : [])];
  for (const h of p.holdings) if (D.stocks[h.code]) { h.sp = D.stocks[h.code].p; h.spt = D.dataDate; } // son bilinen fiyat
  for (const x of kalan) if (!p.seen[x.key]) p.seen[x.key] = isGunu0(x, P, p);
  if (P.ap && P.ap.gec && P.ap.kacan) { const id = `AY|${P.ap.date}@${P.ap.date}`; p.uyum = p.uyum || {}; if (!p.uyum[id]) p.uyum[id] = { k: `AY|${P.ap.date}`, s: P.ap.date, d: sonrakiIsGunu(P.ap.date), t: null, x: 'kacti' }; } // kaçan alımlar uyuma sayılır
  const ayAcik = P.ap && (D.decision.isToday || P.alis.length || P.azalt.length || P.satis.some((x) => P.ap.sat.includes(x.code)) || isGunuFarki(P.ap.date, D.dataDate) <= 2);
  const pk = ayAcik ? 'ay-' + P.ap.date : D.dataDate;
  const atlanan = P.ap ? P.ap.skips.map((k) => 'AL|' + k) : [];
  const plananlar = new Set((p.plans[pk] || []).filter((k) => !atlanan.includes(k)));
  kalan.forEach((x) => plananlar.add(x.key));
  if (JSON.stringify([...plananlar]) !== JSON.stringify(p.plans[pk] || [])) {
    p.plans[pk] = [...plananlar];
    const sinir = iso(new Date(parseIso(D.dataDate).getTime() - 60 * 86400000));
    for (const k of Object.keys(p.plans)) if (k.replace('ay-', '') < sinir) delete p.plans[k];
  }
  for (const k of Object.keys(p.seen)) if (!kalan.some((x) => x.key === k)) delete p.seen[k];
  uyumGuncelle(p, kalan);
  const B = bostaDurum(p);
  if (B.kural !== null) { p.bosta = p.bosta || {}; p.bosta[B.ay] = B.kural; }
  if (typeof sicTemizle === 'function') sicTemizle(p, B, V);
  pfYaz(p, true);
  const toplamIs = (p.plans[pk] || []).length, biten = Math.max(0, toplamIs - kalan.length);
  const oncekiKalan = SON_KALAN; SON_KALAN = kalan.length;
  if (oncekiKalan !== null && oncekiKalan > 0 && kalan.length === 0 && toplamIs > 0 && SAKIN_PK !== pk) {
    SAKIN_PK = pk; const uo = uyumOzet(p);
    setTimeout(() => sakinOnay(`Bu kararın bütün işleri portföyüne işlendi. ${D.nextMonthEnd ? 'Sıradaki karar ' + kisaTarih(D.nextMonthEnd) + ', ' + Math.max(isGunuFarki(bugunIso(), D.nextMonthEnd), 0) + ' iş günü sonra.' : ''}${uo.n ? ' Uyum ' + yuzde(uo.oran) + '.' : ''}`), 350);
  }
  const eski = D.dataDate < beklenenVeriTarihi();
  const erken = D.decision.kind === 'erken';

  if (eski) h += `<div class="banner red">${ICON.warn}<span>${veriGecNot()}</span></div>`;
  for (const w of D.warnings || []) h += `<div class="banner red">${ICON.warn}<span>${esc(w)}</span></div>`;
  const KAYNAK_AD = { yahoo: 'hisse fiyatları', evdsPpf: 'PPF getirisi', tufe: 'enflasyon', pazar: 'pazar bilgisi', tedbir: 'tedbirler', bulten: 'resmi bülten', payAdedi: 'pay adedi', bilanco: 'bilançolar (kâr şartı)' };
  const hs = (D.health && D.health.sources) || {}, bozuk = Object.keys(KAYNAK_AD).filter((k) => hs[k] && hs[k].ok === false).map((k) => KAYNAK_AD[k]);
  if (bozuk.length) h += `<div class="banner red">${ICON.warn}<span>Alınamayan veri: ${bozuk.join(', ')}. Karar günündeysen işlemden önce <b data-act="saglik" style="text-decoration:underline;cursor:pointer">Sistem durumu</b>na bak.</span></div>`;
  if (V.toplam <= 0 && !p.holdings.length) return h + kurulumKarti();
  if (typeof krzKodTam === 'function') { const kod = krzKodTam(kalan.length); if (kod) return h + kod; } // kırmızı kodun ilk açılışı tam ekrandır; «Gördüm» deyince Bugün gelir
  if (typeof krzKodSerit === 'function') h += krzKodSerit(); // kırmızı kod sürdükçe en üstte tek satır
  h += krBekle();
  if (typeof fkUst === 'function') h += fkUst(); // 15 günlük kontrolde sorun çıktıysa
  if (typeof dzUyari === 'function') h += dzUyari(); // rezerv erirken para ucuzlarsa bir kez söyler; kararı değiştirmez
  if (typeof evUyari === 'function') h += evUyari(); // kredi faizi enflasyona yaklaşınca bir kez
  h += bolunmeKartlari(p) + veriYokKart(p, V) + kasaKart(p, V);
  h += krTemettuKart(p);
  h += sokKarti(V);
  if (typeof sicKart === 'function') h += sicKart(p, V, B); // boştaki para altındayken gram 10 iş gününde %20'den çok sıçrarsa sorar; kararı sen verirsin
  const eksik = p.holdings.filter((x) => x.eksik);
  if (eksik.length) h += `<div class="banner red">${ICON.warn}<span>${eksik.map((x) => x.code).join(', ')} için lot ve maliyet eksik. Portföy sekmesinden tamamla.</span></div>`;

  const kararAd = ayAcik ? `${erken ? 'Erken giriş kararı' : 'Ay sonu kararı'}, ${kisaTarih(P.ap.date)}${P.ap.gec ? ', geç görüldü' : ''}` : '', [bas, panel] = ozetPano(P, V, B, kalan, eski, kalan.length ? '' : kararAd, toplamIs > 0);
  h += bas;
  if (ppfDurum().kaynak === null) h += `<div class="banner red">${ICON.warn}<span>PPF'nin 1 yıllık getirisi otomatik alınamadı. <a href="#altin/ppf" style="font-weight:700">Altın ekranından</a> ${ppfEt()} fonunun 1 yıllık getirisini gir.${P.ppfBekle ? ' Hisse alımları bu değer girilince listelenecek, çünkü hangi hisselerin PPF\'yi geçtiği buna bağlı.' : ''}</span></div>`;
  h += tedbirliEldekiler(V);

  h += kacanKart(P, kalan.length > 0);
  // 1) iş varsa her şeyden önce emirler; yoksa borsanın durumu
  h += kalan.length ? islerKarti(P, V, B, p, biten, toplamIs, kararAd) : panel;
  if (typeof krzSerit === 'function') h += krzSerit(); // kriz uyarısı ve süren krizler: kararın altında tek satır, dokununca açılır; kararı değiştirmez

  // 2) para: toplam, seyir, kazanç; iş varken altında paranın nereye geçeceği ve borsanın durumu
  h += `<div class="hero" id="para">${pfBas(p, V, 'Toplam portföy')}${hero30(p)}${pfUclu(p, V)}</div>`;
  if (kalan.length) h += yerKarti(V, P) + panel;

  const dd = dususDurumu(p), dususVar = dd && dd.dd <= -10;
  if (dususVar) h += dususKarti(dd.dd, p, V);
  h += duzKart(p); // akşam düzeltilen işlem fiyatları

  // 3) senden istenen tek şey: birden çok kart varsa sırayla, her gün en çok biri
  const ipucu = (metin, act, id = '') => `<div class="card ipu">${ICON.tip}<div>${metin}<button class="btn xs ghost" data-act="${act}"${id ? ` data-id="${id}"` : ''}>Tamam</button></div></div>`;
  const tip = tavsiyeBul(p, V, P), tipKart = () => ipucu(tip.metin, 'tavsiyeTamam', tip.id), acil = tip && ['sat-gecikti', 'kotu-ay'].includes(tip.id);
  const sor = [
    () => (acil ? tipKart() : ''),
    () => (store.get('kutuTanit', false) ? '' : ipucu('<b>Altı noktalı yazılara, rakamlara ve (i) işaretine dokun.</b> Açıklaması ya da dökümü küçük bir kutuda açılır. Geri tuşu da kutuyu kapatır.', 'kutuTanit')),
    () => (store.get('yeniKar', false) ? '' : ipucu(`<b>Al sat kuralı güncellendi: kâr şartı eklendi.</b> Son bilançosunda kârı gerileyen hisse 60 gün alınmaz, eldeyse ertesi gün satılır.${D.market && !D.market.ok ? ' Borsa zayıfken yeni alım zaten yok; fark alımlar başlayınca görünür.' : ''} <a href="#gecmis/getiri">Geçmişte ne değiştirirdi?</a>`, 'yeniKar')),
    () => (store.get('yeni12', false) ? '' : ipucu('<b>Ekranlar sadeleşti, hiçbir bilgi kalkmadı.</b> Emirler en üste geldi. Kriz uyarısı kararın altında tek satır, dokununca açılır. BIST100 ve altının fiyat aralıkları Piyasa › Öngörü’de. Aradığını sağ üstteki büyüteçle bulursun.', 'yeni12')),
    () => (typeof srkHatirlat === 'function' ? srkHatirlat() : ''), // Araştır'daki karar defterinde yeniden bakma günü gelen hisse: günü sen seçtin, sıradan hatırlatmalardan önce
    () => { const zn = zararNotuMetni(p); return zn ? ipucu(zn, 'zararTamam') : ''; },
    () => yedekHatirlatma(p),
    () => { const mt = mutabakatGerekli(p); return mt ? `<div class="card">${kb('Ay sonu mutabakatı', { sag: AYLAR[parseIso(mt + '-01').getMonth()] })}<div class="small sub" style="margin:-2px 0 12px">Aracı kurumdaki fon bakiyelerini girip uygulamadaki rakamlarla eşitle. Temettüler ve küçük farklar da böylece düzelir.</div><button class="btn ghost sm" data-act="mutabakat" data-ay="${mt}">Mutabakat yap</button></div>` : ''; },
    () => (typeof kyKiraHatirlat === 'function' ? kyKiraHatirlat() : ''),
    () => (typeof hnHatirlat === 'function' ? hnHatirlat() : ''),
    () => krBakimKart(),
    () => (tip ? tipKart() : '')
  ];
  for (const f of sor) { const x = f(); if (x) { h += x; break; } }
  // 4) günün merceği (günde tek satır, mercek.js) ve piyasada ne oluyor: her varlık bir satır
  if (typeof mrBugun === 'function') h += mrBugun();
  if (typeof nabizOzet === 'function') h += nabizOzet();

  // 5) sistem bu karara nasıl vardı, ne olursa değişir
  h += kararYolu(P, V, B);

  // 6) takip: başlıktan özeti okunur, istenirse açılır; önce kendi sonucun ve tarihler, sonra öğrenme
  h += '<div class="bolum"><h2>Takip</h2></div>' + grup(...(typeof tkHafta === 'function' ? [tkHafta(p, V, P, B, kalan.length > 0), tkGunler(V, B)] : []), karneSatiri(p, V), typeof rpSatir === 'function' ? rpSatir() : '', typeof fkBugun === 'function' ? fkBugun() : '', typeof ygBugun === 'function' ? ygBugun() : '', hzSatir(), typeof ogBugun === 'function' ? ogBugun(kalan.length > 0) : '', // öğrenme sorusu tek satır, iş varken çıkmaz
    '<button class="kr-git" data-act="bulAc"><span class="ct">Nerede ne var?</span><small>bütün bölümler</small></button>');
  return h;
}
function islerKarti(P, V, B, p, biten, toplamIs, kararAd) { // emirler, saatine göre gruplu; notlar tek satırda kapalı, para eksikse açık
  const kom = ayar.kom(), esikP = ppfDurum().thr, yarim = yarimMi(), sat = [...P.satis, ...P.azalt];
  const nasilGir = `${kararAd ? `<p><b>${kararAd}.</b></p>` : ''}<ul class="bk-l"><li><b>Satış:</b> sabah limitli emri gir, gün sonuna kadar geçerli olsun. Dolmazsa ${sonSaat()}'de iptal edip piyasa emriyle sat.</li><li><b>Alış:</b> kapanışa yakın al.</li><li><b>Para:</b> satılan hissenin parası hesaba 2 iş günü sonra geçer; PPF'ye o zaman aktarılır.</li></ul>`;
  const uyAr = new Map(); for (const s of P.satis) { const u = krSatisUyari(s, V, p); if (u) uyAr.set(u, (uyAr.get(u) || []).concat(s.code)); } // aynı uyarı birden çok hissedeyse satırlarda yinelenmez, bölümün sonunda bir kez yazar
  const uyTek = (s) => { const u = krSatisUyari(s, V, p); return u && uyAr.get(u).length === 1 ? u : ''; }, uyOrtak = (L) => [...uyAr].map(([u, k]) => [u, k.filter((c) => L.some((x) => x.code === c))]).filter(([u, k]) => k.length && uyAr.get(u).length > 1).map(([u, k]) => `<div class="is-uy">${k.join(', ')}: ${u}</div>`).join('');
  const satisSatir = (s) => { const az = s.tip === 'AZALT', sn = az ? '' : satisNedeni(s); return isSatiri({ chip: az ? 'AZALT' : 'SAT', baslik: s.code, alti: `≈ ${tl(s.tutar)}`, ek: az || !sn ? s.neden : '', lot: num(s.lot), fiyat: s.tf ? 'tek fiyat' : num(s.limit, 2), uyari: az ? (s.tf ? satisNotu(s) : '') : [uyTek(s), s.tf ? satisNotu(s) : '', lkNot(s.code, s.tutar)].filter(Boolean).join(' '), alt: s.tf ? '' : satisNotu(s), key: s.key, emir: emirSatiri(s, 'SAT'),
    neden: az ? `payı portföyün ${yuzde(s.pay)}'${sayiEk(nf(0).format(s.pay), 'si')}; ay sonunda %15'i aşan hisse %10'a indirilir.` : sn }); };
  const alisSatir = (a) => isSatiri({ chip: 'AL', baslik: a.code, alti: `≈ ${tl(a.tutar)}${a.yedek ? ', yedekten' : ''}`, lot: num(a.lot), fiyat: num(a.fiyat, 2), uyari: [a.risk ? '⚠ Son 10 günde %40\'tan fazla yükseldi: tedbir riski yüksek, mutlaka kontrol et.' : '', gsKilitNot(a.code), lkNot(a.code, a.tutar)].filter(Boolean).join(' '), key: a.key, atla: true, emir: emirSatiri(a, 'AL'), neden: alisNedeni(a, esikP) });
  const bolum = (ad, cls, f, L, satir, son = '') => L.length ? `<div class="is-g"><h3 class="${cls}">${ad}</h3><span>lot</span><span>${f}</span><span>yaptım</span></div>${L.map(satir).join('')}${son}` : '', acikS = sat.filter((x) => !x.tf), tekS = sat.filter((x) => x.tf);
  const alim = P.alis.reduce((a, x) => a + x.tutar * (1 + kom), 0), satis = sat.reduce((a, x) => a + x.tutar * (1 - kom), 0), fondan = Math.max(0, alim - satis), eksik = alim - V.bos - satis, yetmez = eksik > Math.max(500, alim * 0.01);
  let h = `<div class="card isler" id="isler">${kb('Emirler', { i: bi('emirnot', 'Emirleri nasıl gireceğim?', nasilGir), sag: `${biten}/${toplamIs} tamam` })}<div class="prog" role="img" aria-label="${toplamIs} işin ${biten} tanesi tamam"><i style="width:${biten / toplamIs * 100}%"></i></div>`;
  if (yarim) h += '<div class="note" style="margin:8px 0 2px"><b>Yarım gün:</b> borsa 12.40’ta kapanıyor. Dolmayan satışı 12.20’de piyasa emrine çevir, alışı 12.30’dan önce yap.</div>';
  const alt_ = P.transfer && P.transfer.alima > 0.5 ? P.transfer.alima : 0; // altının alımlara giden kısmı aşağıda, geçiş satırında yazar
  if (fondan - alt_ > 0.5) h += `<div class="is-p"><span>Alımdan önce ${!alt_ && V.altin > V.ppf ? AltinEt() : ppfEt()} sat</span><b>≈ ${tl(fondan - alt_)}</b></div>`;
  h += bolum('Sabah sat, limitli', 'dn', 'limit, TL', acikS, satisSatir, uyOrtak(acikS)) + bolum('Kapanış seansında sat', 'dn', '', tekS, satisSatir, uyOrtak(tekS)) + bolum(yarim ? 'Kapanıştan önce al' : 'Kapanışa yakın al', 'up', 'yaklaşık, TL', P.alis, alisSatir);
  if (P.transfer) h += `<div class="is-g tek"><h3 class="al">${P.transfer.kalan ? 'Boştaki parayı taşı' : 'Alımlardan önce sat'}</h3><span>yaptım</span></div>${isSatiri({ chip: P.transfer.kalan ? 'GEÇİŞ' : 'SAT', baslik: P.transfer.yon === 'altina' ? 'PPF → ALTIN' : P.transfer.kalan ? 'ALTIN → PPF' : 'ALTIN FONU', alti: `${P.transfer.yon === 'altina' ? 'Boştaki paranın tamamı altın fonuna' : !P.transfer.kalan ? 'Parası alımlara gidiyor' : P.transfer.alima > 0.5 ? `Altını alımlardan önce sat; alımlardan kalan ≈ ${tl(P.transfer.kalan)} PPF'ye` : 'Boştaki paranın tamamı PPF\'ye'}<br>${emirSatiri(P.transfer, 'TR')}`, key: P.transfer.key, emir: emirSatiri(P.transfer, 'TR'), neden: (typeof sicNeden === 'function' && sicNeden(p, B)) || bostaNeden(B) + '.' })}`;
  h += `<div class="is-d"><button class="btn sm" data-act="topluOnay">✓ Hepsini yaptım</button><button class="btn ghost sm" data-act="emirKopyala" aria-label="Emirleri kopyala">Kopyala</button></div><span class="okmsg" id="emirMsg"></span>`;
  // notlar: para yetmiyorsa açıkta, gerisi kapalı satırda
  const N = [], para = P.alis.length ? paraKontrolu(P, V, B, kom) : '';
  if (yetmez) h += para; else if (para) N.push(para);
  if (P.alis.length && gsDonusNot()) N.push(gsDonusNot());
  if (P.alis.length) N.push(`<div class="kontrol"><b>Almadan önce:</b> aracı kurumda brüt takas, tek fiyat ya da Yakın İzleme Pazarı görürsen ${dok('atla', 'o alımı atla', 'Neden atlayayım?', `<p>Tedbir ve pazar bilgisi her akşam otomatik kontrol edilir${D.tedbirInfo && D.tedbirInfo.at ? ` (son: ${D.tedbirInfo.at.slice(11, 16)})` : ''}, ama gün içinde yeni tedbir gelebilir.</p><p>Brüt takastaki ya da tek fiyattaki hisse zor alınıp satılır. Hissenin koduna dokunup <b>Bu alımı atla</b> dersen yerine sıradaki yedek gelir.</p><p>“Çok çıktı” diye atlama: testte listenin ilk 3 hissesini almayan yılda 3,7 puan geride kaldı.</p>`)}.</div>`);
  if (P.alis.length && P.ap.tutar < P.ap.hedefTutar * 0.98) N.push(`<div class="kontrol">Boştaki para her alıma %10 (${tl(P.ap.hedefTutar)}) vermeye yetmiyor: kalan para alımlara eşit bölündü, her biri ≈ ${tl(P.ap.tutar)}. Eldeki hisseler satılıp dengelenmez.</div>`);
  if (P.bosSlot > 0 && P.ap && P.ap.ok) N.push(`<div class="kontrol">Şartları geçen hisse sayısı ${HISSE_SAYISI}'dan az: ${P.bosSlot} hissenin payı boşta (${payYazi(B.secim)}) kalır.</div>`);
  if (P.transfer && P.transfer.yon === 'altina' && aracIpucu(p)) N.push(aracIpucu(p));
  N.push(`<div class="kontrol">Koda dokun: neden, emri kopyala${P.alis.length ? ', atla' : ''}. ${sat.length || P.alis.length ? krHataLink() : ''}</div>`);
  const oz = [para && !yetmez ? 'para yeterli' : '', `${N.length} not`].filter(Boolean).join(', ');
  return `${h}<details class="is-n" data-kat="isnot"${ACIK.isnot ? ' open' : ''}><summary>Emir vermeden önce<small>${oz}</small></summary>${N.join('')}</details></div>`;
}
function satisNedeni(s) {
  const st = D.stocks[s.code];
  if (s.neden && s.neden.startsWith('Kısa vadeli') && st && st.e9 && st.e21) return `kısa vadeli trend aşağı döndü: 9 günlük ortalama (${num(st.e9, 2)}) 21 günlüğün (${num(st.e21, 2)}) altında. Kârda da olsa zararda da olsa ertesi gün satılır.`;
  if (s.neden === KAR_NEDEN && st && st.kg) return `${karSoz(st.kg)}. Kâr şartı bozulan hisse, kârda da olsa zararda da olsa ertesi gün satılır.`;
  if (s.neden === 'Ay sonu listesinde yok') return `yeni ay listesinde ilk ${HISSE_SAYISI}'da değil; yerine daha güçlü hisse alınır.`;
  if (s.neden === 'Borsa zayıf') return 'borsa zayıf (BIST100 200 günlük ortalamanın altında): ay sonunda bütün hisseler satılır.';
  return '';
}
function alisNedeni(a, esik) {
  const r = (D.decision.ranked || []).find((x) => x.code === a.code);
  if (!r) return '';
  return `listede ${a.rank}. sırada${a.yedek ? ' (yedek)' : ''}; 12 aylık getirisi (son ay hariç) ${pct(r.mom)}${esik !== null && esik !== undefined ? `, PPF eşiği ${pct(esik * 100)}` : ''}.`;
}
function emirSatiri(x, tur) {
  if (tur === 'SAT') return x.tf ? `SAT ${x.code} · ${num(x.lot)} lot · kapanış seansında (tek fiyat)` : `SAT ${x.code} · ${num(x.lot)} lot · LİMİT ${num(x.limit, 2)} TL · günlük`;
  if (tur === 'AL') return `AL ${x.code} · ${num(x.lot)} lot · kapanışa yakın ≈ ${num(x.fiyat, 2)} TL`;
  return x.yon === 'altina' ? `SAT ${ayar.ppfAd()} ≈ ${tl(x.tutar)} → AL ${ayar.altinAd()}` : `SAT ${ayar.altinAd()} ≈ ${tl(x.tutar)}${x.kalan ? ` → AL ${ayar.ppfAd()}${x.alima > 0.5 ? ` ≈ ${tl(x.kalan)}` : ''}` : ''}`;
}
function paraKontrolu(P, V, B, kom) {
  const gerekli = P.alis.reduce((a, x) => a + x.tutar * (1 + kom), 0);
  const satis = [...P.satis, ...P.azalt].reduce((a, x) => a + x.tutar * (1 - kom), 0);
  const var_ = V.bos + satis, eksik = gerekli - var_;
  const fondan = Math.max(0, gerekli - satis);
  const fon = V.altin > V.ppf ? (altinSertifika() ? 'altın sertifikandan' : `altın fonundan (${esc(ayar.altinAd())})`) : `${ppfEt()} fonundan`;
  const parca = V.ppf > 0.5 || V.altin <= 0.5 ? [`${ppfEt()} ${tl(V.ppf)}`] : [];
  if (V.altin > 0.5) parca.push(`altın ${tl(V.altin)}`);
  if (satis > 0.5) parca.push(`bugünkü satışlar ${tl(satis)}`);
  return `<div class="kontrol${eksik > Math.max(500, gerekli * 0.01) ? ' eksik' : ''}"><b>Para yeterli mi?</b> Alımlar için ≈ ${tl(gerekli)} gerekiyor; kullanılabilir ≈ ${tl(var_)} (${parca.join(' + ')}). ${eksik > Math.max(500, gerekli * 0.01) ? `<b>⚠ ≈ ${tl(eksik)} eksik.</b> Son alımı atla ya da lotu azalt.` : `<b>✓ ${kisaTarih(D.dataDate)} kapanışına göre yeterli.</b>${P.alis.length > 1 ? ' Fiyatlar yükselirse biraz fazlası gerekir: listedeki sırayla al, para yetmezse son hissenin lotunu azalt.' : ''}`}
    ${fondan > 0.5 ? `<div style="margin-top:6px">Alımdan önce ${fon} ≈ ${tl(fondan)} sat; ${dokS('valor', 'paranın hesaba geçme süresine')} dikkat. Satış gelirleri çoğu aracı kurumda aynı gün alımda kullanılabilir.</div>` : ''}</div>`;
}
function yedekHatirlatma(p) {
  if (window.BMCloud && window.BMCloud.kullanici && window.BMCloud.kullanici()) return '';
  if (!p.trades.length && !p.holdings.length) return '';
  const son = store.get('sonYedek', null), ertele = store.get('yedekErtele', null), bugun = bugunIso();
  if (ertele && ertele > bugun) return '';
  const gun = son ? Math.round((parseIso(bugun) - parseIso(son)) / 86400000) : null;
  if (gun !== null && gun < 30) return '';
  return `<div class="card yedek">${kb('Yedek al')}<div class="small" style="margin:-2px 0 12px">${gun === null ? 'Portföy kayıtların sadece bu telefonda duruyor.' : `Son yedek ${gun} gün önce alındı.`} Telefon değişirse ya da site verisi silinirse hepsi gider. Yedeği Google Drive'a kaydet; gerekirse Ayarlar'dan geri yüklersin.</div>
    <div class="grid2"><button class="btn sm" data-act="yedekAl">Drive'a yedekle</button><button class="btn ghost sm" data-act="yedekErtele">Sonra</button></div></div>`;
}
const cubuk = (dilim) => `<div class="dag">${dilim.filter((d) => d[0] > 0.004).map((d) => `<i style="flex:${d[0].toFixed(4)};background:${d[1]}"></i>`).join('')}</div>`;
function yerKarti(V, P) { // yalnız yapılacak iş varken: para nereden nereye gidiyor?
  const t = V.toplam || 1, H = P.hedef;
  const yer = [[ppfEt(), V.ppf, H.ppf, 'var(--plat)'], [AltinEt(), V.altin, H.altin, 'var(--gold)'], ['Hisseler', V.hisse, H.hisse, 'var(--up)']];
  const esik = Math.max(1000, t * 0.01);
  const fark = yer.filter((y) => Math.abs(y[2] - y[1]) >= esik).length;
  const satir = (y) => {
    const f = y[2] - y[1], d = Math.abs(f) < esik ? '<small class="up">✓ yerinde</small>' : f > 0 ? `<small class="up">+${tl(f)} girecek</small>` : `<small class="dn">−${tl(-f)} çıkacak</small>`;
    return `<div class="leg"><span><i style="background:${y[3]}"></i><span>${y[0]}${d}</span></span><b>${num(y[2])}</b></div>`;
  };
  return `<div class="card">${kb('Paran nerede olmalı', { sag: `<span class="${fark ? 'am' : 'up'}">${fark ? `${fark} yerde değişiklik` : '✓ Her şey yerinde'}</span>` })}
    <div class="dagrow"><span>Şimdi</span>${cubuk(yer.map((y) => [y[1] / t, y[3]]))}</div><div class="dagrow"><span>Sonra</span>${cubuk(yer.map((y) => [y[2] / t, y[3]]))}</div>
    <div style="margin-top:8px">${yer.filter((y) => y[1] >= 0.5 || y[2] >= 0.5).map(satir).join('')}</div></div>`;
}
function bostaOlcer(B) {
  if (B.ppf === null || B.net === null) return '';
  const mx = Math.max(Math.abs(B.ppf), Math.abs(B.net), 1), w = (v) => Math.max(4, Math.abs(v) / mx * 100);
  return `<div class="small muted">Son 12 ay, net getiri</div>
    <div class="mini"><span>PPF</span><i style="width:${w(B.ppf)}%;background:var(--plat)"></i><b>${pct(B.ppf)}</b></div>
    <div class="mini" style="margin-bottom:10px"><span>Altın</span><i style="width:${w(B.net)}%;background:var(--gold)"></i><b>${pct(B.net)}</b></div>`;
}
function satisNotu(s) {
  const yer = `Para → ${s.hedef}`;
  return s.tf ? `Tek fiyat tedbiri var: limit kullanma, kapanış seansında sat. ${yer}` : `Limit <b>${num(s.limit, 2)} TL</b> (son kapanış +%${virgul(ayar.limitPay(), 1)}) · dolmazsa ${sonSaat()}'de piyasa emri · ${yer}`;
}
function gunlukFark(V) {
  let once = 0, simdi = 0;
  for (const h of V.hisseler) if (h.s && h.s.d !== null) { simdi += h.deger; once += h.deger / (1 + h.s.d / 100); }
  return once ? ((simdi - once) / (V.toplam - simdi + once)) * 100 : 0;
}
function isSatiri(o) { // tek satır: kod ve tutar, lot, fiyat, işaretleme yuvarlağı. Neden, kopyala ve atla kodun kutusunda; uyarılar hep açıkta
  const ic = `${o.neden ? `<p><b>Neden:</b> ${o.neden}</p>` : ''}${o.alt ? `<p>${o.alt}</p>` : ''}<div class="emir" style="margin-top:12px"><code>${esc(o.emir || '')}</code><button data-act="kopyalaTek" data-txt="${esc(o.emir || '')}" aria-label="${esc(o.baslik)} emrini kopyala">Kopyala</button></div>${o.atla ? `<button class="btn ghost sm" data-act="atla" data-key="${o.key}" aria-label="${esc(o.baslik)} alımını atla">Bu alımı atla</button>` : ''}`;
  return `<div class="isrow${o.lot ? '' : ' tek'}" data-emir="${esc(o.emir || '')}">
    <button class="is-ana" ${kt('is_' + o.key, `${o.chip} ${o.baslik}`, ic)}><span class="code">${o.baslik}</span>${o.chip === 'AZALT' ? '<em>kısmi satış</em>' : ''}<small>${o.alti}</small></button>
    ${o.lot ? `<span class="is-l">${o.lot}</span><span class="is-f">${o.fiyat}</span>` : ''}
    <button class="is-t" data-act="yaptim" data-key="${o.key}" aria-label="${o.chip} ${esc(o.baslik)}, yaptım"><i></i></button>
    ${o.ek ? `<div class="is-uy is-ek">${o.ek}</div>` : ''}${o.uyari ? `<div class="is-uy">${o.uyari}</div>` : ''}</div>`;
}
function mutabakatGerekli(p) {
  const me = D.decision.monthEnd; const ay = me.slice(0, 7);
  if (p.mutabakat[ay]) return null;
  if (D.dataDate === me || (D.dataDate > me && isGunuFarki(me, D.dataDate) <= 5)) return ay;
  return null;
}
function emirMetni(P) {
  const s = [];
  const sat = (x, ek) => x.tf ? `SAT ${x.code} ${num(x.lot)} lot${ek} (tek fiyat: kapanış seansında)` : `SAT ${x.code} ${num(x.lot)} lot${ek} LİMİT ${num(x.limit, 2)} TL (günlük) · dolmazsa ${sonSaat()}'de piyasa`;
  for (const x of P.satis) s.push(sat(x, ''));
  for (const x of P.azalt) s.push(sat(x, ' (azaltma)'));
  for (const x of P.alis) s.push(`AL ${x.code} ${num(x.lot)} lot (≈ ${num(x.fiyat, 2)} TL, kapanış)`);
  if (P.transfer) s.push(P.transfer.yon === 'altina' ? `${ayar.ppfAd()} SAT ≈ ${tl(P.transfer.tutar)} → ${ayar.altinAd()} AL` : `${ayar.altinAd()} SAT ≈ ${tl(P.transfer.tutar)}${P.transfer.kalan ? ` → ${ayar.ppfAd()} AL${P.transfer.alima > 0.5 ? ` ≈ ${tl(P.transfer.kalan)}, gerisi alımlara` : ''}` : ' (alımlardan önce)'}`);
  return s.join('\n');
}

function ekranPortfoy() {
  const p = pfOku(), V = degerleme(p);
  let h = head('Portföy', `${trTarih(D.dataDate)} kapanışı`, `${ayarDug()}<button class="btn xs" style="min-height:40px" data-act="yeniIslem">+ İşlem</button>`);
  if (V.toplam <= 0 && !p.holdings.length) return h + kurulumKarti();
  const kzAcik = V.hisseler.reduce((a, x) => a + (x.eksik ? 0 : x.kz), 0);
  const yil = D.dataDate.slice(0, 4);
  const satislar = p.trades.filter((t) => t.side === 'SAT' && t.date.startsWith(yil));
  const kzGer = satislar.reduce((a, t) => a + (t.pl || 0), 0);
  const acik = (yz = 'Açık kâr/zarar') => dok('acikkz', yz, 'Açık kâr/zarar', '<p>Elindeki hisselerin bugünkü değeri ile maliyeti arasındaki fark. Satmadığın için kesinleşmedi, her gün değişir. Alış masrafı maliyete dahildir.</p>'), gerc = (yz = `Gerçekleşen ${yil}`) => dok('gerkz', yz, `Gerçekleşen ${yil}`, '<p>Bu yıl sattığın hisselerin toplam kâr ya da zararı, masraf düşülmüş. Fon kazancı burada yok, «Toplam kazanç»ta var.</p>');
  const bas = h; h = `<div class="hero" id="degerim">${pfBas(p, V, 'Portföy değeri')}${pfDeger(p, V)}${pfUclu(p, V)}${V.hisseler.length || satislar.length ? `<div class="he-a"><div><div class="lbl">${acik()}</div><b class="${kzSinif(kzAcik)}">${kzTl(kzAcik)}</b></div>
    <div><div class="lbl">${gerc()}</div><b class="${kzSinif(kzGer)}">${kzTl(kzGer)}</b>${satislar.length ? `<small>${satislar.length} satış, ${satislar.filter((t) => t.pl > 0).length} kârlı</small>` : ''}</div></div>` : `<div class="pf-h">Hisseden: ${acik('açık kâr 0 TL')}, ${gerc(`${yil}'${sayiEk(yil, 'de')} gerçekleşen 0 TL`)}</div>`}</div>`;

  const hisse = `<div class="card">${kb('Hisseler', { sag: V.hisseler.length ? `${V.hisseler.length} hisse` : '' })}${V.hisseler.length ? V.hisseler.map((x) => {
    const s = x.s, pay = V.toplam ? x.deger / V.toplam * 100 : 0, tdb = tedbirEtiketi(x.code, true), t = tedbirBul(x.code);
    const durum = !s ? '<span class="chip tut">Veri yok</span>' : s.x ? '<span class="chip sat">SAT</span>' : '<span class="chip al">TUT</span>';
    let ic = x.eksik ? '' : `<div class="bk-v ${kzSinif(x.kz)}">${kzTl(x.kz)} <small>${pct(x.kzPct)}</small></div>`;
    if (s) ic += bks('Son fiyat', num(s.p, 2) + ' TL', '', ayar.gunluk() ? `bugün ${pct(s.d)}` : '');
    if (!x.eksik) ic += bks('Maliyet', num(x.cost, 2) + ' TL');
    if (!x.eksik && x.date) {
      const gun = Math.max(0, Math.round((parseIso(D.dataDate) - parseIso(x.date)) / 86400000)), pp = ppfDonem(x.date, D.dataDate), f = x.kzPct - pp;
      ic += bks('Alış', kisaTarih(x.date), '', `${gun} gün önce`) + bks('PPF aynı sürede', pct(pp), '', 'aynı para PPF\'de dursaydı') + bks('PPF\'ye göre fark', puan(f), f >= 0 ? 'up' : 'dn');
    }
    ic += bks('Portföydeki payı', yuzde1(pay), pay > ayar.tavan() * 100 ? 'dn' : '', pay > ayar.tavan() * 100 ? 'ay sonunda %10\'a indirilir' : '');
    if (s && s.kg) ic += bks('Son bilanço', 'kârı geriledi, sat', 'dn', karSoz(s.kg));
    if (s) ic += bks('Kısa vadeli trend', trAsagi(s) ? 'aşağı döndü, sat' : s.x ? 'yukarı' : 'yukarı, tut', trAsagi(s) ? 'dn' : 'up', s.e9 && s.e21 ? `9 günlük ortalama ${num(s.e9, 2)}; 21 günlük ${num(s.e21, 2)}` : '9 ve 21 günlük ortalama');
    if (s) ic += gsSinirSatir(s) + gsKilitSatir(x.code, true);
    if (t) ic += bks('Tedbir', esc(t.ad), 'am', t.son ? `${gunEk(t.son, 'e')} kadar` : '');
    if (x.tem) ic += bks('Aldığın temettü', tl(x.tem), 'up', 'kâr/zarara dahil');
    ic += `<button class="btn ghost sm" data-act="duzenle" data-kod="${x.code}">Lot ya da maliyeti düzelt</button>`;
    return `<button class="hs" data-kod="${x.code}" ${x.eksik ? 'data-act="duzenle"' : kt('hs_' + x.code, x.code, ic)}><span style="min-width:0"><span class="code">${x.code}</span><span class="small sub hs-a">${x.eksik ? 'lot ve maliyet eksik, tamamla' : `${num(x.lot)} lot, payı <span class="${pay > ayar.tavan() * 100 ? 'dn' : ''}">${yuzde(pay)}</span>`}</span>${x.eksik ? '' : `<span class="small sub hs-a"><span class="nw">maliyet ${num(x.cost, 2)}${s ? ',</span> <span class="nw">son ' + num(s.p, 2) : ''}</span></span>`}${gsSinirKisa(s)}${tdb || gsKilitTag(x.code) ? `<span class="hs-t">${tdb}${gsKilitTag(x.code)}</span>` : ''}</span>
      <span class="hs-d"><b>${x.eksik ? '–' : tl(x.deger)}</b>${x.eksik ? '' : `<span class="small ${kzSinif(x.kz)}">${pct(x.kzPct)}</span>`}</span>${durum}</button>`;
  }).join('') + gsBirlikSatir(V.hisseler) : '<div class="note">Elinde hisse yok.</div>'}</div>`;

  const f = altinFiyat(), bosta = `<div class="card">${kb('Boştaki para', { i: bi('bostanot', 'Boştaki para', `<p>Hisseye yatmayan para. ${bostaDurum(p).mola ? 'Kural altın diyor ama sen sıçrama sönene kadar <b>PPF</b>’de beklemeyi seçtin.' : `Kurala göre şu an <b>${payYazi(altinSecimi())}</b> tarafında durmalı.`}</p><p>PPF tutarı günlük faizle tahmin edilir. Aracı kurumdaki rakamla fark oluşursa «Bakiyeyi düzelt» ile eşitle.</p>`), sag: bostaDurum(p).mola ? 'sıçrama bitene kadar PPF' : `kural: ${payYazi(altinSecimi())}` })}
    <div class="row"><span><i class="nk" style="background:var(--plat);margin-right:10px"></i>${ppfEt()}</span><b>${tl(V.ppf)}</b></div>
    <div class="row"><span><i class="nk" style="background:var(--gold);margin-right:10px"></i>${AltinEt()}${p.cash.gold.units ? ` <span class="small muted">${num(p.cash.gold.units, 0)} adet${f ? ' × ' + num(f, 2) : ''}</span>` : ''}</span><b>${tl(V.altin)}</b></div>
    <div class="grid2" style="margin-top:10px"><button class="btn ghost sm" data-act="mutabakat" data-ay="">Bakiyeyi düzelt</button><button class="btn ghost sm" data-act="akis">Para ekle / çek</button></div></div>`;

  const varlik = h + (V.hisseler.length ? hisse + bosta : bosta + hisse); h = `${grKarKart(p, V)}<div class="bolum"><h2>Karne ve geçmiş</h2></div>`; // hisse yokken önce paranın durduğu yer
  // aylık getiri grafiği
  const H = aylikHarita(p);
  const ag = AY3.map((_, i) => { const k = `${yil}-${String(i + 1).padStart(2, '0')}`; return H[k] !== undefined ? H[k] : null; });
  const sonAy = ag.reduce((x, v, i) => (v === null ? x : `${AYLAR[i]} ${pct(v)}`), '');
  const aylik = katla('aylik', `Aylık getiri, ${yil}`, sonAy, (() => {
    const dolu = ag.filter((x) => x !== null).length;
    if (dolu && dolu < 3) return `<div>${ag.map((v, i) => v === null ? '' : `<div class="row"><span>${AYLAR[i]}</span><b class="${kzSinif(v * 100)}">${pct(v)}</b></div>`).join('')}</div>`;
    else if (dolu) {
      const mx = Math.max(5, ...ag.filter((x) => x !== null).map(Math.abs)), K = 86 / mx;
      return `<div><div class="mchart">${ag.map((v, i) => {
        if (v === null) return `<div><div class="mtop"></div><div class="mbase"></div><div class="mbot"><span class="small muted">–</span></div><div class="mlab">${AY3[i]}</div></div>`;
        const s = nf(1).format(Math.abs(v));
        return v >= 0 ? `<div><div class="mtop"><span class="mv up">${s}</span><i style="height:${Math.max(2, v * K)}px;background:var(--up)"></i></div><div class="mbase"></div><div class="mbot"></div><div class="mlab">${AY3[i]}</div></div>`
          : `<div><div class="mtop"></div><div class="mbase"></div><div class="mbot"><i style="height:${Math.max(2, -v * K * 0.45)}px;background:var(--dn)"></i><span class="mv dn">−${s}</span></div><div class="mlab">${AY3[i]}</div></div>`;
      }).join('')}</div><div class="note" style="margin-top:8px">Para ekleme ve çekmeler getiriden ayrılır.</div></div>`;
    } return '<div class="note">Grafik, uygulamayı kullandıkça dolacak: her gün açtığında o günün portföy değeri kaydedilir.</div>';
  })());
  const son = !p.trades.length ? '' : katla('sonislem', 'Son işlemler', kisaTarih(p.trades[0].date), `<div>${p.trades.slice(0, 12).map((t, i) => `<button class="row kyt-s" data-act="islemAc" data-i="${i}"><div><span class="small muted">${kisaTarih(t.date)}</span> <b>${esc(t.code)}</b> <span class="small sub">${t.side === 'TRANSFER' ? tl(t.amount) : (t.azalt ? 'AZALT' : t.side) + ' · ' + num(t.lot) + ' lot · ' + num(t.price, 2) + (t.how === 'limit' ? ' · limit' : '')}</span></div>${t.side === 'SAT' ? `<span class="small ${t.pl >= 0 ? 'up' : 'dn'}" style="font-weight:700">${t.pl >= 0 ? '+' : '−'}${tl(Math.abs(t.pl))}</span>` : ''}</button>`).join('')}</div><div class="note" style="margin-top:8px">Yanlış yazdığın kaydı düzeltmek ya da silmek için satıra dokun.</div>`);
  const git = (act, ad, oz) => `<button class="kr-git" data-act="${act}"><span class="ct">${ad}</span><small>${oz}</small></button>`;
  h += grup(karneSatiri(p, V) || git('karne', 'Karnem', 'ay sonunda başlar'), `<a class="kr-git" href="#kiyas/sistem"><span class="ct">Sistem nerede duruyor?</span><small>${kySisKisa()}</small></a>`, typeof ygGit === 'function' ? ygGit() : '', aylik, kapananlarHtml(p), son, dolumKarti(p), cikisKriteri(p), typeof fkGit === 'function' ? fkGit() : '', git('csv', 'İşlemleri indir', 'Excel için dosya'));
  return bas + sekmeli('portfoy', 'Portföy bölümleri', [['varlik', 'Varlıklar', true, () => varlik], ['kazanc', 'Kazanç', true, () => h], ['butce', 'Bütçe', typeof haneKarti === 'function', () => haneKarti(V) + (typeof mrLink === 'function' ? mrLink('maas') : '')]], 'varlik');
}
let KAPANAN_TUM = false;
function kapananlar(p) {
  return p.trades.filter((t) => t.side === 'SAT').map((t) => {
    const net = t.amount - t.fee, maliyet = t.cost ? t.cost * t.lot : net + (t.tem || 0) - (t.pl || 0);
    const yuz = maliyet ? ((net + (t.tem || 0)) / maliyet - 1) * 100 : null;
    let alis = t.buyDate || null;
    if (!alis) { const al = p.trades.filter((x) => x.side === 'AL' && x.code === t.code && x.date <= t.date).map((x) => x.date).sort(); alis = al.length ? al[al.length - 1] : null; }
    const gun = alis ? Math.max(0, Math.round((parseIso(t.date) - parseIso(alis)) / 86400000)) : null;
    const pp = alis ? ppfDonem(alis, t.date) : null;
    return { ...t, alis, gun, yuz, pp, fark: yuz !== null && pp !== null ? yuz - pp : null };
  });
}
function kapananlarHtml(p) {
  const K = kapananlar(p);
  if (!K.length) return '';
  const goster = KAPANAN_TUM ? K : K.slice(0, 8);
  const gecen = K.filter((x) => x.fark !== null && x.fark > 0).length, kar = K.filter((x) => (x.pl || 0) > 0).length;
  const ortGun = K.filter((x) => x.gun !== null).reduce((a, x, i, A) => a + x.gun / A.length, 0);
  const h = `<div>${goster.map((x) => `<div class="row" style="align-items:flex-start"><div style="min-width:0"><div class="code">${esc(x.code)}${x.azalt ? ' <span class="tag">azaltma</span>' : ''}</div>
      <div class="small sub">${x.alis ? kisaTarih(x.alis) + ' → ' : ''}${kisaTarih(x.date)}${x.gun !== null ? ` · ${x.gun} gün` : ''}</div>
      <div class="small muted">PPF aynı sürede ${x.pp !== null ? pct(x.pp) : '–'} · <span class="${(x.fark || 0) >= 0 ? 'up' : 'dn'}">fark ${puan(x.fark)}</span></div></div>
      <div style="text-align:right;white-space:nowrap"><b class="${(x.pl || 0) >= 0 ? 'up' : 'dn'}">${x.yuz !== null ? pct(x.yuz) : '–'}</b><div class="small ${(x.pl || 0) >= 0 ? 'up' : 'dn'}">${(x.pl || 0) >= 0 ? '+' : '−'}${tl(Math.abs(x.pl || 0))}</div></div></div>`).join('')}
    ${K.length > 8 ? `<div class="row" style="justify-content:center"><button class="btn xs ghost" data-act="kapananTum">${KAPANAN_TUM ? 'Daha az göster' : `Tümünü göster (${K.length})`}</button></div>` : ''}</div>
    <div class="note" style="margin-top:8px">${K.length} satıştan ${kar} tanesi kârlı; ${gecen} tanesi aynı sürede PPF'den fazla kazandırdı. Ortalama elde tutma ${Math.round(ortGun)} gün. Sistemin kazancı az sayıdaki büyük kazançtan gelir; tek tek işlemlere değil toplama bak.</div>`;
  return katla('kapanan', 'Kapanan pozisyonlar', `${kar}/${K.length} kârlı`, h);
}
function ayarlarHtml() {
  const bulut = window.BMCloud && window.BMCloud.hazir();
  const kul = bulut ? window.BMCloud.kullanici() : null;
  const el = tedbirElle(), an = (act, ac, ad) => `<button class="anah" role="switch" aria-checked="${ac}" data-act="${act}" aria-label="${ad}"></button>`, git = (act, ad, alt = '') => `<button class="ay ay-l" data-act="${act}"><span>${ad}${alt ? `<small>${alt}</small>` : ''}</span></button>`;
  return `<h3>Ayarlar</h3>
    <div class="sh-g">Görünüm</div>
    <div class="card tight"><div class="ay"><span>Günlük değişimi göster<small>Kapalıyken aylık sonuç görünür. Sık bakmak kayıp korkusunu büyütür.</small></span>${an('gunlukAc', ayar.gunluk(), 'Günlük değişimi göster')}</div>
      <div class="ay"><span>Durumsal tavsiyeler<small>Kötü ay, geciken satış gibi durumlarda kısa not.</small></span>${an('tavsiyeAc', ayar.tavsiye(), 'Durumsal tavsiyeler')}</div></div>
    <div class="sh-g">İşlem ve fonlar</div>
    <div class="card" style="display:flex;flex-direction:column;gap:14px">
      ${kaydetSatiri('komIn', virgul(store.get('kom', 0.2), 2), 'ör. 0,2', 'İşlem maliyeti (%, komisyon + fark)')}
      ${kaydetSatiri('ppfAdIn', esc(ayar.ppfAd()), 'ör. ZP8', 'PPF fonu kodu', 'text')}
      ${kaydetSatiri('altinAdIn', esc(ayar.altinAd()), 'ör. ZGOLD', 'Altın fonu kodu', 'text')}
      ${kaydetSatiri('altinStopajIn', virgul(ayar.altinStopaj(), 1), 'ör. 17,5', 'Altın fonu stopaj oranı (%)')}
      <div class="note">Altın fonunun günlük fiyatı şu fonlar için gelir: ${esc((cfg('goldCodes', []) || []).join(', '))}. Başka bir fon seçersen GitHub'daki config.json dosyasına da ekle.</div>
      <details id="tdDetay" class="ky-det" style="margin-bottom:-18px"><summary><span class="ky-sum-t">Tedbirli hisse ekle${el.length ? ` · ${el.length}` : ''}</span><i class="ky-chev"></i></summary><div class="ky-det-b">
        <div class="note" style="margin-bottom:10px">Tedbirler her akşam otomatik alınır. Aracı kurumda farklı bir tedbir görürsen buraya ekle; bitiş tarihinde kendiliğinden düşer.</div>
        <div class="grid3"><input class="in" id="tdKod" placeholder="Kod" maxlength="6" style="text-transform:uppercase" aria-label="Hisse kodu"><select class="in" id="tdLv" aria-label="Tedbir">${[2, 3, 4, 5, 1].map((l) => `<option value="${l}">${TEDBIR_KISA[l]}</option>`).join('')}</select><input class="in" id="tdSon" type="date" aria-label="Bitiş tarihi"></div>
        <button class="btn ghost sm" style="margin-top:10px;width:100%" data-act="tedbirEkle">Ekle</button><span class="okmsg" id="tdMsg"></span>
        ${el.map((x, i) => `<div class="row"><span><b>${esc(x.code)}</b> <span class="small sub">${TEDBIR_KISA[x.lv]}${x.son ? ' · ' + gunEk(x.son, 'e') + ' kadar' : ''}</span></span><button class="btn xs ghost" data-act="tedbirSil" data-i="${i}">Sil</button></div>`).join('')}</div></details></div>
    <div class="sh-g">Yedek</div>
    <div class="card"><div class="note" style="margin-bottom:12px">«Yedek al» telefonun paylaşım menüsünü açar: Drive'ı seçip kaydet. ${store.get('sonYedek', null) ? `Son yedek: ${kisaTarih(store.get('sonYedek'))}.` : 'Henüz yedek alınmadı.'}</div>
      <div class="grid2"><button class="btn ghost sm" data-act="yedekAl">Yedek al</button><button class="btn ghost sm" data-act="yedekYukle">Yedeği yükle</button></div>
      <input type="file" id="yedekDosya" accept="application/json,.json" style="display:none"><span class="okmsg" id="yedekMsg"></span>
      ${bulut ? `<div class="row" style="margin-top:10px"><span class="small sub">${kul ? 'Bulut yedeği: ' + esc(kul.email || 'açık') : 'Bulut yedeği kapalı'}</span>${kul ? '<button class="btn xs ghost" data-act="cikisYap">Çıkış</button>' : '<button class="btn xs" data-act="girisYap">Google ile gir</button>'}</div>
      ${kul ? `<div class="row"><span class="small sub">Telefon bildirimleri: ${window.BMCloud.bildirimDurumu()}</span><button class="btn xs" data-act="bildirimAc">Aç</button></div>` : ''}` : '<div class="note" style="margin-top:12px">Bulut yedeği ve bildirimler için bir kerelik Firebase kurulumu gerekiyor (10-15 dakika). <a class="lnk" href="https://github.com/emre997/bist-momentum/blob/main/KURULUM.md" target="_blank" rel="noopener">Adımları aç</a></div>'}</div>
    <div class="sh-g">Diğer</div>
    <div class="card tight"><a class="ay ay-l" href="#gecmis/getiri"><span>Sistem geçmişi<small>2010’dan bugüne getirisi, yanılgıları ve nedenleri</small></span></a>${git('saglik', 'Sistem durumu', 'Veri kaynakları ve yıllık bakım')}${git('takvim', 'Karar günlerini takvime ekle')}${git('sozluk', 'Terimler sözlüğü')}</div>`;
}

let LISTE_MOD = null;
function listeSatirlari(liste, elde, esik) {
  const mx = Math.sqrt(Math.max(...liste.map((x) => x.mom), 1));
  let cizgiKondu = esik === null, h = '';
  liste.forEach((x) => {
    const gecmez = esik !== null && x.mom <= esik, st = D.stocks[x.code] || {}, el = elde.includes(x.code), kapali = alimaKapali(x.code) && !el, kg = x.kg;
    if (gecmez && !cizgiKondu) { h += `<div class="esik"><i></i><span>${dokS('ppfesik', `PPF eşiği ${pct(esik)}`)}</span><i></i></div>`; cizgiKondu = true; }
    const soluk = gecmez || kapali || !!kg, tdb = tedbirBul(x.code);
    const hukum = kg ? `${el ? 'Elinde var, satılır' : 'Alınmaz'}: son bilançosunda kârı geriledi. ${gunEk(kg.b, 'e')} kadar ya da daha iyi bir bilanço gelene dek listeye girmez.` : kapali ? `Alınmaz: ${esc((tdb && tdb.ad) || 'tedbir')} var.` : gecmez ? `Alınmaz: PPF eşiğini (${pct(esik)}) geçemiyor.` : el ? 'Elinde var ve listede kalıyor.' : `Borsa güçlüyken alınabilir${x.fRank ? `; ${x.fRank}. sırada` : ''}.`;
    const ic = `<div class="bk-v ${x.mom > 0 ? 'up' : 'dn'}">${pct(x.mom)}</div><p style="margin:2px 0 8px">12 ayda, son ay hariç. ${hukum}</p>${bks('Son fiyat', `${num(x.price, 2)} TL`)}${x.volMn ? bks('Günlük işlem', `${num(x.volMn)} mn TL`, '', x.volRank ? `hacimde ${x.volRank}. sırada` : '') : ''}${x.mcapRank ? bks('Şirket büyüklüğü', `${x.mcapRank}. sırada`) : ''}${karSatir(kg)}${st.e9 && st.e21 ? bks('Kısa vadeli trend', trAsagi(st) ? 'aşağı' : 'yukarı', trAsagi(st) ? 'dn' : 'up') : ''}${x.limitDays !== undefined && x.limitDays !== null ? bks('Tavan ya da taban günü', x.limitDays ? `${x.limitDays} gün` : 'yok', '', 'son 60 günde') : ''}${tdb ? bks('Tedbir', esc(tdb.ad), 'dn', tdb.son ? `${gunEk(tdb.son, 'e')} kadar` : '') : ''}${gsKilitSatir(x.code, false)}${st.tr ? '<p class="am">Son 10 günde %40’tan fazla yükseldi; tedbir riski yüksek.</p>' : ''}${typeof ARS !== 'undefined' && ARS && ARS.v[x.code] ? `<a class="lnk" href="#arastir/${x.code}">Gösterge kartı</a>` : ''}`;
    h += `<button class="lrow${soluk ? ' soluk' : ''}" ${kt('h_' + x.code, x.code, ic)}><span class="rk">${soluk || !x.fRank ? '–' : x.fRank}</span>
      <span style="min-width:0"><span class="l-a"><span class="code">${x.code}</span>${el ? '<span class="tag elde">Elde</span>' : ''}${kg ? '<span class="tag">kârı geriledi</span>' : ''}${tedbirEtiketi(x.code, el)}${st.tr ? '<span class="tag">⚠ hızlı yükseliş</span>' : ''}${gsKilitTag(x.code)}</span><span class="mbar"><i style="width:${Math.max(4, Math.round(Math.sqrt(Math.max(x.mom, 0)) / mx * 100))}%"></i></span></span>
      <span class="l-d"><b class="${soluk ? '' : x.mom > 0 ? 'up' : ''}">${pct(x.mom)}</b><small>${num(x.price, 2)}</small></span></button>`;
  });
  if (!cizgiKondu && esik !== null) h += `<div class="esik"><i></i><span>${dokS('ppfesik', `PPF eşiği ${pct(esik)}`)}</span><i></i></div>`;
  return h;
}
function ekranListe() {
  const elde = pfOku().holdings.map((x) => x.code);
  const K = D.decision, P = ppfDurum(), esik = P.thr === null ? null : P.thr * 100;
  const A = etkinAdaylar(elde), fr = new Map(A.map((x) => [x.code, x.fRank]));
  const U = D.universe || {};
  const bugunVar = !K.isToday && D.list;
  const mod = bugunVar ? (LISTE_MOD || (K.marketOk ? 'karar' : 'bugun')) : 'karar';
  const baslik = K.kind === 'erken' ? 'Erken giriş listesi' : 'Hisse listesi';
  const alt = mod === 'karar' ? `${K.kind === 'erken' ? 'Erken giriş' : 'Ay sonu kararı'}, ${trTarih(K.date)}. ${A.length} uygun hisse.` : `Bugünkü sıralama, ${trTarih(D.list.date)}.`;
  const ex = K.excl || {}, cikan = [];
  if (ex.mcap && ex.mcap.length) cikan.push(`${ex.mcap.length} hisse piyasa değeri yüzünden`);
  if (ex.segment && ex.segment.length) cikan.push(`${ex.segment.length} hisse pazarı yüzünden (${ex.segment.slice(0, 6).join(', ')}${ex.segment.length > 6 ? '…' : ''})`);
  if (K.karDis && K.karDis.length && mod === 'karar') cikan.push(`${K.karDis.length} hisse kârı gerilediği için`);
  const sart = `<ul class="bk-l">${[`Hacimde ilk ${U.turnover || 200}, piyasa değerinde ilk ${U.mcap || 300}`, 'Yıldız ya da Ana Pazar', 'Brüt takas ve üstü tedbir yok', 'Uzun vadeli trend yukarı (200 gün)', 'Kısa vadeli trend yukarı (9/21 gün)', 'Son bilançosunda kârı gerilememiş (rapordan sonraki 60 gün)', 'Son 60 günde en çok 1 tavan ya da taban', esik !== null ? `12 aylık getiri PPF'nin üstünde (${pct(esik)})` : '12 aylık getiri PPF\'nin üstünde (değer yok)', K.marketOk ? 'Borsa güçlü ✓' : 'Borsa güçlü olmalı ✕'].map((t) => `<li>${t}</li>`).join('')}</ul>
    <p>${mod === 'karar' && K.scanned ? `${K.scanned} hisse tarandı. ` : ''}${cikan.length ? `Hacimde ilk ${U.turnover || 200}'den ${cikan.join(', ')} listeye alınmadı. ` : ''}Soluk satırlar alınmaz: PPF'yi geçemiyor, ağır bir tedbir altında ya da son bilançosunda kârı geriledi. Tedbir ve pazar bilgisi her akşam KAP ve Borsa İstanbul'dan alınır${D.tedbirInfo && D.tedbirInfo.forDate ? `; ${kisaTarih(D.tedbirInfo.forDate)} işlem günü için` : ''}.</p>`;
  const karli = (R, dis) => { const L = R.slice(0, 15), alt = R.length > 15 ? L[14].mom : -Infinity; return [...L, ...(dis || []).filter((x) => x.mom >= alt)].sort((a, b) => b.mom - a.mom); }; // kârı gerileyenler yerlerinde, soluk görünür
  const kaynak = mod === 'karar' ? karli(K.ranked, K.karDis).map((x) => ({ ...x, fRank: x.kg ? null : fr.get(x.code) || null })) : karli(D.list.ranked, D.list.karDis).map((x) => ({ ...x, fRank: x.kg ? null : x.fRank || null }));
  let h = '', uyari = '';
  if (D.tedbirInfo && !D.tedbirInfo.ok) uyari += `<div class="banner red">${ICON.warn}<span>Tedbir verisi bu akşam alınamadı. Almadan önce hissenin tedbir durumunu aracı kurumda kontrol et.</span></div>`;
  if (U.segment && !U.segment.ok) uyari += `<div class="banner red">${ICON.warn}<span>Pazar bilgisi alınamadı: Alt Pazar ve Yakın İzleme Pazarı süzgeci çalışmıyor. Almadan önce hissenin pazarını kontrol et.</span></div>`;
  h += `<div class="card" id="hisseler">${kb(baslik, { i: bi('sartlar', 'Listeye kim girer?', sart), sag: K.marketOk ? '' : '<span class="am">Borsa zayıf, alım yok</span>' })}
    ${bugunVar ? `<div class="seg"><button class="${mod === 'bugun' ? 'on' : ''}" aria-pressed="${mod === 'bugun'}" data-act="listeMod" data-v="bugun">Bugün</button><button class="${mod === 'karar' ? 'on' : ''}" aria-pressed="${mod === 'karar'}" data-act="listeMod" data-v="karar">${K.kind === 'erken' ? 'Erken giriş' : 'Ay sonu kararı'}</button></div>` : ''}
    <div class="small sub" style="margin:10px 0 4px">${alt}${K.marketOk ? '' : ` Borsa güçlenene kadar bu listeden hisse alınmaz${mod === 'bugun' ? '; sıralama bilgi içindir' : ''}.`}</div>
    ${kaynak.length ? `${listeSatirlari(kaynak, elde, esik)}<div class="note" style="margin-top:8px">Yüzde, ${dokS('mom', 'son 12 ayın getirisi (son ay hariç)')}. Satıra dokun, hissenin dökümünü gör.</div>` : '<div class="note" style="margin-top:8px">Trend şartlarını geçen hisse yok.</div>'}</div>`;
  const nabiz = typeof nabizKarti === 'function' ? nabizKarti() : '';
  const grafik = () => grSecili([['xu', 'BIST100', () => piyasaGrafigi() + (typeof borsaDonemKart === 'function' ? grup(typeof ogPiyasaSatir === 'function' ? ogPiyasaSatir() : '', borsaDonemKart()) : '')], ['dus', 'Düşüş', () => grDusKart('borsa')], ['sek', 'Sektörler', () => grHaritaKart()]]);
  const deneme = () => typeof golgeKart === 'function' ? grup(golgeKart()) : '';
  return head('Piyasa', trTarih(D.dataDate)) + uyari + sekmeli('liste', 'Piyasa bölümleri', [['nabiz', 'Nabız', nabiz, () => bolumlu('nabiz', 'Nabız bölümleri', [['borsa', 'Borsa', () => nabiz + (typeof mrLink === 'function' ? mrLink('dunya', 'kachisse') : '')], ['turkiye', 'Türkiye', () => { const x = typeof dzKart === 'function' ? dzKart() : ''; return x && typeof mrLink === 'function' ? x + mrLink('halk') : x; }], ['krizler', 'Krizler', () => (typeof krzKart === 'function' ? krzKart() : '')]])], ['ongoru', 'Öngörü', typeof ongoruEkrani === 'function' && otVar(), () => ongoruEkrani()], ['grafik', 'Grafikler', true, grafik], ['hisse', 'Hisseler', true, () => h + (typeof arsLink === 'function' ? arsLink('#arastir/varlik', 'Araştır', 'göstergeler, kural dene') : '') + deneme()]],
    D.market.ok || K.isToday || K.kind === 'erken' ? 'hisse' : 'nabiz'); // alım varken liste öne gelir
}

function piyasaGrafigi() {
  const m = D.market, c = m.chart; if (!c || !c.xu || c.xu.length < 2) return '';
  const gereken = m.ok ? `+%${nf(1).format(m.diffPct)}` : `+%${nf(1).format((m.sma200 / m.xu100 - 1) * 100)}`;
  const not = `<p>Son 200 iş gününün ortalaması, borsanın genel yönünü gösterir. Kalın çizgi kesikli çizginin <b>üstündeyken</b> hisse alınır, altındayken alınmaz.</p><p>${m.ok ? 'Ay sonunda altına inmişse eldeki hisseler de satılır.' : 'Ay içinde ortalamanın üstünde kapanırsa ertesi gün erken giriş listesi çıkar.'}</p>`;
  return `<div class="card">${kb('BIST100', { i: bi('bistnot', 'Borsa güçlü mü?', not), sag: `<span class="${m.ok ? 'up' : 'am'}">${m.ok ? 'Borsa güçlü' : 'Borsa zayıf'}</span>` })}
    ${ucGrafik('xu')}${grUzun('xu')}
    <div class="kutular"><div><div class="k1">BIST100</div><div class="k2">${num(m.xu100)}</div></div><div><div class="k1">Ortalama</div><div class="k2">${num(m.sma200)}</div></div><div><div class="k1">${m.ok ? 'Üstünde' : 'Gereken'}</div><div class="k2 ${m.ok ? 'up' : ''}">${gereken}</div></div></div></div>`;
}
/* ---------- altını neyle alayım: borsada hisse gibi alınan altın araçları (D.gold.arac; altın mı PPF mi kararına girmez) ---------- */
const AR_AD = { ZGOLD: 'Ziraat altın fonu', GLDTR: 'QNB altın fonu', ISGLK: 'İş altın fonu', 'ALTIN.S1': 'Darphane sertifikası' };
const AR_GIDER = { ZGOLD: 0.40, GLDTR: 0.475, ISGLK: 0.40 }; // yıllık yönetim ücreti, % (kurucu sayfaları, Aralık 2026)
function aracSecenek() { // [{k, p, faz, d12, vergi}], ALTIN.S1 sonda
  const A = D.gold && D.gold.arac; if (!A || !A.f || !A.f.length) return null;
  const st = ayar.altinStopaj();
  return { A, L: A.f.map((x) => ({ ...x, vergi: st })).concat(A.s1 ? [{ k: 'ALTIN.S1', ...A.s1, faz: A.s1.prim, vergi: 0 }] : []) };
}
function aracIpucu(p) { // altına geçiş işi varken, seçili araçtan daha uygunu varsa
  const q = aracSecenek(); if (!q || p.cash.gold.units > 0 || q.A.sec === ayar.altinAd()) return '';
  return `<div class="note">Altın için bugün en uygunu <b>${q.A.sec}</b>, uygulamada ${esc(ayar.altinAd())} seçili. <a class="lnk" href="#altin/arac">Karşılaştır</a></div>`;
}
function aracKart(p) {
  const q = aracSecenek(); if (!q) return '';
  const { A, L } = q, S = A.s1, sec = L.find((x) => x.k === A.sec) || L[0], simdi = ayar.altinAd(), elde = p.cash.gold.units > 0, y1 = (x) => nf(1).format(Math.abs(x));
  const isg = (x) => x === null || x === undefined ? '–' : Math.abs(x) < 0.05 ? '0,0' : (x > 0 ? '+' : '−') + y1(x);
  const neden = sec.k === 'ALTIN.S1' ? `Kazancından vergi kesilmez ve şu an altından yalnız %${y1(S.prim)} pahalı.`
    : (sec.faz < 2 ? 'Fiyatı şu an içindeki altına yakın' : `Fiyatı altından yaklaşık %${y1(sec.faz)} yüksek ama fonların en uygunu`) + '; fonlar içinde altını en yakından izleyen bu.';
  const s1 = !S ? '' : sec.k === 'ALTIN.S1' ? `<p><b>Dikkat:</b> altınla arasındaki fark büyüyüp küçülür. Son 2 yılda %${y1(S.min)} ile %${y1(S.max)} arasında gezdi. %${virgul(S.esik, 0)} üstüne çıkarsa öneri fona döner.</p>`
    : `<p><b>Neden seçilmedi?</b> Vergisi yok ama bugün altından %${y1(S.prim)} pahalı. Bu fark erirse vergi avantajı boşa gider. <b class="nw">${num(S.limit, 2)} TL</b> altına inerse en uygunu o olur (şimdi ${num(S.p, 2)} TL).</p><p>Fark son 2 yılda %${y1(S.min)} ile %${y1(S.max)} arasında gezdi.</p>`;
  const dokum = (x) => `<p>${AR_AD[x.k] || ''}${x.k === simdi ? ', uygulamada seçili' : ''}.</p>${bks('Fiyat', `${num(x.p, 2)} TL`)}${bks('Altından pahalı', x.faz < 0.05 ? 'yok' : '%' + y1(x.faz))}${bks('1 yılda altına göre', x.d12 === null || x.d12 === undefined ? '–' : `${isg(x.d12)} puan`)}${bks('Kazanç vergisi', x.vergi ? '%' + virgul(x.vergi, 1) : 'yok')}${AR_GIDER[x.k] ? bks('Yıllık ücret', `%${String(AR_GIDER[x.k]).replace('.', ',')}`, '', 'fiyatın içinde') : ''}${x.k === 'ALTIN.S1' ? s1 : x.k === sec.k ? `<p><b>Neden bu?</b> ${neden}</p>` : ''}`;
  const satir = (x) => `<button class="ar${x.k === sec.k ? ' en' : ''}" ${kt('ar_' + x.k, x.k, dokum(x))}><span class="ar-k"><b>${x.k}</b><small>${AR_AD[x.k] || ''}${x.k === simdi ? ' · kullandığın' : ''}</small></span><span>${x.faz < 0.05 ? 'yok' : '%' + y1(x.faz)}</span><span>${isg(x.d12)}</span><span>${x.vergi ? '%' + virgul(x.vergi, 1) : 'yok'}</span></button>`;
  const alt = simdi === sec.k ? '<div class="small sub" style="margin-top:12px">Uygulama zaten bunu kullanıyor.</div>'
    : elde ? `<div class="small sub" style="margin-top:12px">Elinde ${esc(simdi)} var. Yalnız bunun için satıp değiştirme: kazançtan vergi kesilir. Bir sonraki altın alımında geçersin.</div>`
      : `<div style="margin-top:14px"><button class="btn sm" data-act="aracSec" data-k="${sec.k}">${sec.k} kullan</button></div>`;
  const nas = `<p>Dördü de borsada hisse gibi alınır, evde altın saklamazsın.</p><p><b>Altından pahalı:</b> fiyatın, içindeki altının değerinden ne kadar yüksek olduğu. ALTIN.S1'de tam hesaptır (1 adet = 0,01 gram); fonlarda, son 2 yılda altına en yakın işlem gördüğü seviyeye göre yaklaşıktır.</p><p><b>1 yılda altına göre:</b> altından kaç puan fazla ya da az kazandırdı.</p><p><b>Seçim:</b> ALTIN.S1 altından en çok %${S ? virgul(S.esik, 0) : 4} pahalıysa o; değilse fonlardan pahalı olmayanı, eşitlikte altını en yakından izleyeni.</p><p>Vergi oranları değişebilir, alırken kontrol et. Altın madeni hisseleri burada yok: onlar altın değil, şirkettir. Bu kart yalnız aracı seçer; altın mı PPF mi kararını değiştirmez. Fiyatlar: Borsa İstanbul bülteni, ${kisaTarih(A.date)}. Yatırım tavsiyesi değildir.</p>`;
  return `<div class="card" id="arac">${kb('Altını neyle alayım?', { i: bi('n_arac', 'Nasıl seçiliyor?', nas) })}
    <div class="ar-c"><b>${sec.k}</b><span>${num(sec.p, 2)} TL${A.date === D.dataDate ? '' : ` · ${kisaTarih(A.date)}`}</span></div>
    <div class="small sub" style="margin-top:3px">${neden}</div>
    <div class="ar h"><span></span><span>Altından pahalı</span><span>1 yılda altına göre</span><span>Kazanç vergisi</span></div>${L.map(satir).join('')}
    <div class="note" style="margin-top:8px">Satıra dokun, neden seçildiğini ya da seçilmediğini gör.</div>${alt}</div>`;
}
function cetvel(v, pay, sol, sag, renk) { // iki yanlı cetvel: ortada «yerinde kal» bandı, ibre bugünkü fark
  const U = 40, W = 326, x = (y) => 8 + (Math.max(-U, Math.min(U, y)) + U) / (2 * U) * (W - 16), k = x(v); let c = '';
  for (let y = -U; y <= U; y += 2.5) { const a = y % 10 === 0; c += `<path class="ct-c${a ? ' a' : ''}" d="M${x(y).toFixed(1)} ${a ? 38 : 42}V52"/>`; }
  const yaz = `${v >= 0 ? '+' : '−'}${nf(1).format(Math.abs(v))} puan`, tx = Math.max(38, Math.min(W - 38, k));
  return `<div class="cet"><svg viewBox="0 0 ${W} 78" role="img" aria-label="${sag} tarafı ${yaz}"><rect class="ct-b" x="${x(-pay).toFixed(1)}" y="33" width="${(x(pay) - x(-pay)).toFixed(1)}" height="24" rx="4"/>${c}
    <path d="M${k.toFixed(1)} 57V33" style="stroke:var(--txt)" stroke-width="2.6" stroke-linecap="round"/><path d="M${k.toFixed(1)} 33l-5.5-8h11z" style="fill:var(--txt)"/><text class="ct-v" x="${tx.toFixed(1)}" y="17" text-anchor="middle" style="fill:${renk}">${yaz}</text>
    <text class="ct-t" x="2" y="74">${sol}</text><text class="ct-t" x="${W / 2}" y="74" text-anchor="middle">±${virgul(pay, 0)}: yerinde kal</text><text class="ct-t" x="${W - 2}" y="74" text-anchor="end">${sag}</text></svg></div>`;
}
function ekranAltin() {
  const G = D.gold, P = ppfDurum(), p = pfOku(), B = bostaDurum(p), sec = B.kural;
  const V = degerleme(p);
  const ay = AYLAR[parseIso(G.decision.date).getMonth() === 11 ? 0 : parseIso(G.decision.date).getMonth() + 1];
  const bas = head('Altın ve PPF', `Boştaki para nerede duracak? ${trTarih(D.dataDate)}`); let h = '';
  const karar = `<p>Karar <b>${trTarih(G.decision.date)}</b> kapanışına göre verildi ve ay boyunca değişmez. Önceki ay: ${B.onceki === 'ALTIN' ? 'altın fonu' : 'PPF'}.</p>${B.ppf === null ? '' : bks('PPF, 12 ay net', pct(B.ppf))}${B.net === null ? '' : bks('Altın fonu, 12 ay net', pct(B.net), '', `gram altın brüt ${pct(G.decision.ret12m)}`)}<p>Geçiş için en az ${virgul(B.pay, 0)} puan fark gerekir. Net: yıllık gider ve stopaj düşülmüş.</p>`;
  h += `<div class="hero gold"><div class="lbl">${ay} kararı</div><div class="he-k">${sec === null ? 'PPF getirisini gir' : bostaKisa(B)}</div>
    <div class="small sub">${bostaNeden(B, true) ? `${buyukHarf(bostaNeden(B, true))}. ` : ''}${dok('karardet', 'Ayrıntı', `${ay} kararı`, karar)}${B.mola ? '<br>Sen sıçrama sönene kadar PPF’de bekliyorsun.' : ''}</div>
    <div class="he-a"><div><div class="lbl">${ppfEt()}, 12 ay net</div><b>${B.ppf !== null ? pct(B.ppf) : '–'}</b></div><div><div class="lbl">Altın fonu, 12 ay net</div><b class="al">${pct(B.net)}</b></div></div></div>`;
  if (typeof altinKuralKart === 'function') h += altinKuralKart(B); // altın açık mı, kapalı mı: parasız denenen kural
  const fon = G.funds || {}, af = fon[ayar.altinAd()];
  h += `<div class="card">${kb('Sendeki tutar')}<div class="pr"><span class="av">${esc(ayar.ppfAd()).slice(0, 5)}</span><div>PPF<small>günlük faizle tahmini</small></div><b>${tl(V.ppf)}</b></div>
    <div class="pr"><span class="av al">${esc(ayar.altinAd()).slice(0, 5)}</span><div>${altinSertifika() ? 'Altın sertifikası' : 'Altın fonu'}<small>${af ? `son fiyat ${num(af.p, 2)} TL` : ''}</small></div><b class="${V.altin > 0.5 ? '' : 'muted'}">${tl(V.altin)}</b></div></div>`;
  if (B.fark !== null) {
    const nas = `<p>Ayın son işlem günü altın fonunun 12 aylık <b>net</b> getirisi (yıllık gider %${virgul(cfg('goldFeePct', 0.35), 2)} ve stopaj %${virgul(ayar.altinStopaj(), 1)} düşülmüş; oranı Ayarlar'dan değiştirebilirsin) PPF'nin net getirisiyle karşılaştırılır.</p><p>Fark ${virgul(B.pay, 0)} puanı aşmazsa para yerinde kalır; aşarsa öndekine geçilir. Karar ay boyunca değişmez.</p><p>Ek kural: reel faiz eksiyse (faiz enflasyonun altında) para bu karşılaştırmaya bakılmadan altında durur.</p>`;
    h += `<div class="card">${kb('Hangisi önde?', { i: bi('n_kural', 'Kural nasıl işliyor?', nas), sag: B.fark > 0 ? 'Altın' : 'PPF' })}${cetvel(B.fark, B.pay, 'PPF önde', 'Altın önde', B.fark > 0 ? 'var(--goldt)' : 'var(--txt)')}</div>`;
  }
  if (B.reel) {
    const r = B.reel, ayAd = r.cpiMonth ? `${AYLAR[Number(r.cpiMonth.slice(5)) - 1]} ${r.cpiMonth.slice(0, 4)}` : '';
    const nas = `<p>PPF'nin izlediği faiz (TLREF) eksi son 12 aylık enflasyon.</p><p>${r.on ? 'Faiz enflasyonun altında: TL\'de durmak alım gücü kaybettirir. Boştaki para, 12 aylık karşılaştırmaya bakılmadan altın fonunda durur.' : 'Faiz enflasyonun üstünde: karar 12 aylık getiri karşılaştırmasıyla verilir. Faiz enflasyonun altına inerse boştaki para altına geçer.'}</p><p>Enflasyon: ${ayAd} itibarıyla son 12 ay (TÜİK, TCMB sitesinden).</p>`;
    h += `<div class="card">${kb('Reel faiz', { i: bi('reelnot', 'Reel faiz', nas), sag: r.on ? '<span class="al">Eksi: para altında</span>' : 'Artı: kural devrede değil' })}
      <div class="kutular" style="margin-top:0;padding-top:0;border-top:0"><div><div class="k1">PPF faizi</div><div class="k2">%${virgul(r.rate, 1)}</div></div><div><div class="k1">Enflasyon</div><div class="k2">%${virgul(r.infl12, 1)}</div></div><div><div class="k1">Fark</div><div class="k2 ${r.real < 0 ? 'dn' : 'up'}">${r.real >= 0 ? '+' : '−'}${virgul(Math.abs(r.real), 1)}</div></div></div><div class="nb-a" style="margin-top:9px">PPF faizi: fonun izlediği gecelik faiz, vergi öncesi.${P.ret12 === null ? '' : ` Vergi sonrası son 12 ayda ${pct(P.ret12 * 100)} kazandırdı.`}</div>${gsBeklentiSatir()}</div>`;
  }
  if (typeof arsLink === 'function') h += arsLink('#arastir/ONS', 'Ons altın kartı', 'göstergeler, kural dene');
  h += aracKart(p);
  const kay = P.kaynak === 'elle' ? `Senin girdiğin değer kullanılıyor (brüt %${virgul(P.brut, 1)}).` : P.kaynak === 'evds' ? (D.ppf && D.ppf.basis === 'tlref' ? `Otomatik değer TLREF'ten (Türk Lirası gecelik referans faizi) hesaplanıyor; para piyasası fonlarının getirisi bu faizi yakından izler.` : `Otomatik değer bir tahmin: EVDS mevduat faizinden, fonun gerçek getirisinin biraz altında kalacak şekilde hesaplandı.`) + ` Ay sonunda fon sayfasındaki gerçek 1 yıllık getiriyi girersen o ay için o kullanılır.` : `Otomatik değer alınamadı. Fon sayfasındaki 1 yıllık getiriyi gir.`;
  h += grup(katla('ppfgir', 'PPF getirisini elle gir', P.kaynak === 'elle' ? 'elle girildi' : P.kaynak ? 'otomatik' : 'gerekli', `${kaydetSatiri('ppfIn', P.kaynak === 'elle' ? virgul(P.brut, 1) : '', 'ör. 46,9', `${ppfEt()} fonunun son 1 yıllık getirisi (%)`)}
    <div class="note" style="margin-top:8px">${kay} Bu değer hem altın kararında hem de hisse seçiminde (12 aylık getiri PPF'yi geçmeli) kullanılır.</div>`, P.kaynak === null)).replace('class="card grup"', 'class="card grup" id="ppf"');
  const gecmis = () => `<div class="card">${kb('Gram altın', { sag: `${num(G.today.gram)} TL` })}${ucGrafik('gram')}${grUzun('gram')}</div>` + grDusKart('altin') + grup(typeof ogSatir === 'function' ? ogSatir('altin') : '', typeof altinDonemKart === 'function' ? altinDonemKart() : '') + (typeof mrLink === 'function' ? mrLink('lira') : '');
  const an = typeof altinNabzi === 'function' ? altinNabzi() : '', dn = typeof dolarNabzi === 'function' ? dolarNabzi() : '';
  return bas + sekmeli('altin', 'Altın bölümleri', [['karar', 'Karar', true, () => h], ['nabiz', 'Nabız', an, () => an], ['dolar', 'Dolar', dn, () => dn], ['gecmis', 'Geçmiş', true, gecmis]], 'karar');
}

/* ---------- takvim: ay sonu karar günü ve işlem günü hatırlatmaları ---------- */
function ayinSonIsGunu(y, m) { const d = new Date(y, m + 1, 0); while (!isGunu(d)) d.setDate(d.getDate() - 1); return iso(d); }
function takvimGunleri(n = 12) { // tatil listesinin bildiği yıl sonuna kadar
  const sonYil = [...TATILLER].sort().pop().slice(0, 4), b = parseIso(D.nextMonthEnd), out = [];
  for (let i = 0; i < n; i++) { const m = b.getMonth() + i; const g = ayinSonIsGunu(b.getFullYear() + Math.floor(m / 12), m % 12); if (g.slice(0, 4) > sonYil) break; out.push(g); }
  return out;
}
function gTakvim(baslik, detay, gun, s1, s2, sira) {
  const g = gun.replace(/-/g, '');
  return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(baslik) + '&details=' + encodeURIComponent(detay)
    + `&dates=${g}T${s1}/${g}T${s2}&ctz=Europe/Istanbul&recur=` + encodeURIComponent('RRULE:FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=' + sira);
}
const TAKVIM_KARAR = ['İvme · ay sonu kararı', 'Uygulamayı aç: yeni ayın listesi ve altın/PPF kararı. Veri 19:40 civarı gelir.'];
const TAKVIM_ISLEM = ['İvme · işlem günü', 'Satışlar sabah limitli emirle, alımlar kapanışa yakın. Uygulamadaki emir listesini aç.'];
function takvimHtml() {
  const k = D.nextMonthEnd, x = sonrakiIsGunu(k), gunler = takvimGunleri();
  return `<h3>Takvime ekle</h3><div class="small sub">Sıradaki karar ${trTarih(k, true).replace(' · ', ', ')}. İşlem günü ${trTarih(x, true).replace(' · ', ', ')}.</div>
    <a class="btn" href="${gTakvim(TAKVIM_KARAR[0], TAKVIM_KARAR[1], k, '194500', '201500', -1)}" target="_blank" rel="noopener">Ay sonu kararı: her ayın son iş günü 19:45</a>
    <a class="btn ghost" href="${gTakvim(TAKVIM_ISLEM[0], TAKVIM_ISLEM[1], x, '095000', '101000', 1)}" target="_blank" rel="noopener">İşlem günü: her ayın ilk iş günü 09:50</a>
    <div class="note">Google Takvim bağlantısı her ay tekrar eden bir etkinlik açar; resmi tatilleri bilmez. Tatilleri de hesaba katan dosya için aşağıdakini kullan (${gunler.length} ay, ${gunler.length ? kisaTarih(gunler[gunler.length - 1]) + ' ' + gunler[gunler.length - 1].slice(0, 4) : ''} sonuna kadar). Erken giriş kararı ay içinde çıkabilir; onu uygulama ve bildirim haber verir.</div>
    <button class="btn ghost sm" data-act="icsIndir">Takvim dosyası indir (.ics)</button>`;
}
function icsIndir() {
  const esc2 = (t) => t.replace(/([,;\\])/g, '\\$1');
  const z = (gun, hhmm) => { const [y, mo, da] = gun.split('-').map(Number); return new Date(Date.UTC(y, mo - 1, da, Number(hhmm.slice(0, 2)) - 3, Number(hhmm.slice(2)))).toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z'; };
  const ev = (uid, gun, s1, s2, b) => ['BEGIN:VEVENT', `UID:${uid}@ivme`, `DTSTAMP:${z(bugunIso(), '0900')}`, `DTSTART:${z(gun, s1)}`, `DTEND:${z(gun, s2)}`,
    `SUMMARY:${esc2(b[0])}`, `DESCRIPTION:${esc2(b[1])}`, 'BEGIN:VALARM', 'TRIGGER:PT0M', 'ACTION:DISPLAY', `DESCRIPTION:${esc2(b[0])}`, 'END:VALARM', 'END:VEVENT'];
  const sat = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Ivme//TR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  for (const g of takvimGunleri()) { sat.push(...ev('karar-' + g, g, '1945', '2015', TAKVIM_KARAR)); const x = sonrakiIsGunu(g); sat.push(...ev('islem-' + x, x, '0950', '1010', TAKVIM_ISLEM)); }
  sat.push('END:VCALENDAR');
  return dosyaVer(new Blob([sat.join('\r\n')], { type: 'text/calendar' }), `ivme-takvim-${bugunIso()}.ics`);
}

/* ---------- alt pencere ---------- */
let SHEET = null;
function pencereAc(tip, veri) { if (!SHEET) katAc(); const t = document.getElementById('toast'); if (t) t.style.display = 'none'; SHEET = { tip, veri }; pencereCiz(); }
function pencereKapat(geri = true) { const vardi = !!SHEET; SHEET = null; kutuKapat(false); const s = document.getElementById('sheet'); if (s) s.remove(); if (vardi && geri) katKapat(); }
const CARPI = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
function pencereCiz() {
  let s = document.getElementById('sheet'); kutuKapat(false);
  if (!s) { s = document.createElement('div'); s.id = 'sheet'; document.body.appendChild(s); }
  const { tip, veri } = SHEET; const kom = ayar.kom(), seg = (act, v, ad, on) => `<button class="${on ? 'on' : ''}" aria-pressed="${!!on}" data-act="${act}" data-v="${v}">${ad}</button>`;
  let ic = '', kaydetYok = false, dugme = 'Kaydet';
  if (tip === 'islem') {
    const limitli = veri.tur === 'SAT' && veri.limit && !veri.tf;
    ic = `<h3>${veri.tur === 'AL' ? 'Alışı kaydet' : veri.azalt ? 'Azaltmayı kaydet' : 'Satışı kaydet'}</h3>
      ${veri.emir ? `<div class="emir"><code>${esc(veri.emir)}</code><button data-act="kopyalaTek" data-txt="${esc(veri.emir)}" aria-label="Emri kopyala">Kopyala</button></div>` : ''}
      ${veri.sabitKod ? `<div class="code" style="font-size:var(--y5)">${veri.code}</div>` : `<div class="seg">${seg('turSec', 'AL', 'Al', veri.tur === 'AL')}${seg('turSec', 'SAT', 'Sat', veri.tur === 'SAT')}</div>
      <label class="f">Hisse kodu<input class="in" id="shKod" value="${veri.code || ''}" autocapitalize="characters" style="text-transform:uppercase" maxlength="6"></label>`}
      ${limitli ? `<div class="seg">${seg('nasilSec', 'limit', 'Limitten doldu', veri.nasil !== 'kapanis')}${seg('nasilSec', 'kapanis', 'Kapanışta sattım', veri.nasil === 'kapanis')}</div>` : ''}
      <div class="grid2"><label class="f">Lot<input class="in" id="shLot" inputmode="numeric" value="${veri.lot || ''}"></label><label class="f">Fiyat (TL)<input class="in" id="shFiyat" inputmode="decimal" value="${veri.fiyat ? virgul(veri.fiyat, 2) : ''}"></label></div>
      <label class="f">Tarih<input class="in" id="shTarih" type="date" value="${veri.tarih || kytTarih()}"></label>
      <div class="small sub">${limitli ? (veri.nasil === 'kapanis' ? 'Gerçekleşen satış fiyatını yaz. ' : `Limit emrin ${num(veri.limit, 2)} TL'den doldu. `) : ''}${veri.sabitKod ? 'Lot ve fiyat emirdeki gibi hazır; gerçekleşen farklıysa düzelt. ' : 'Gerçekleşen lot ve fiyatı yaz. '}${veri.sabitKod && veri.tur === 'AL' ? 'Fiyatı değiştirmezsen akşam verisi gelince o günün kapanışı yazılır. ' : ''}Masraf %${nf(2).format(kom * 100)} olarak hesaplanır.</div>`;
  } else if (tip === 'transfer') {
    ic = `<h3>${veri.yon === 'altina' ? 'PPF’den altın fonuna' : veri.kalan ? 'Altın fonundan PPF’ye' : 'Altın fonunu sattım'}</h3>
      <label class="f">${veri.alima > 0.5 ? 'Satılan altın fonu (TL)' : 'Aktarılan tutar (TL)'}<input class="in" id="shTutar" inputmode="decimal" value="${Math.round(veri.tutar)}"></label>${veri.alima > 0.5 ? '<div class="small sub">Alımlara giden para da bu tutarın içinde; alımları ayrıca kaydet, para oradan düşülür.</div>' : ''}
      <label class="f">Tarih<input class="in" id="shTarih" type="date" value="${kytTarih()}"></label>`;
  } else if (tip === 'toplu') {
    ic = `<h3>Hepsini yaptım</h3><div class="small sub">Aşağıdaki işlemler planlanan lotla kaydedilecek. Fiyatları akşam verisi gelince kendim düzeltirim: alışlar o günün kapanışından, satışlar limite değdiyse limitten, değmediyse kapanıştan. Lotu farklı olan varsa önce onu tek tek «Yaptım» ile gir.</div>
      <div class="card tight">${veri.satirlar.map((x) => `<div class="row"><span class="small" style="text-align:left">${esc(x)}</span></div>`).join('')}</div>
      <label class="f">Tarih<input class="in" id="shTarih" type="date" value="${kytTarih()}"></label>`;
  } else if (tip === 'duzenle') {
    ic = `<h3>${veri.code} düzenle</h3>
      <div class="grid2"><label class="f">Lot<input class="in" id="shLot" inputmode="numeric" value="${veri.eksik ? '' : veri.lot}"></label><label class="f">Ortalama maliyet (TL)<input class="in" id="shFiyat" inputmode="decimal" value="${veri.eksik ? '' : virgul(veri.cost, 2)}"></label></div>
      <div class="small sub">Satış yaptıysan «+ İşlem» ile satış kaydı gir; burası sadece düzeltme içindir.</div>
      <button class="btn ghost sm" data-act="hisseSil">Hisseyi portföyden kaldır</button>`;
  } else if (tip === 'mutabakat') {
    ic = `<h3>${veri.ay ? 'Ay sonu mutabakatı' : 'Bakiyeyi düzelt'}</h3><div class="small sub">Aracı kurum ekranındaki güncel değerleri yaz. Bilmediğin alanı boş bırakırsan değişmez.</div>
      <label class="f"><span>${ppfEt()} bakiyesi (TL) <span class="muted" style="font-weight:400">uygulamada ${tl(veri.ppf)}</span></span><input class="in" id="shPpf" inputmode="decimal" placeholder="${Math.round(veri.ppf)}" value="${veri.yPpf || ''}"></label>
      <label class="f"><span>${AltinEt()} adedi <span class="muted" style="font-weight:400">uygulamada ${num(veri.units, 0)}</span></span><input class="in" id="shAdet" inputmode="decimal" placeholder="${Math.round(veri.units)}" value="${veri.yAdet || ''}"></label>
      ${altinFiyat() ? '' : `<label class="f"><span>ya da ${altinEt()} bakiyesi (TL) <span class="muted" style="font-weight:400">uygulamada ${tl(veri.altin)}</span></span><input class="in" id="shAltin" inputmode="decimal" placeholder="${Math.round(veri.altin)}" value="${veri.yAltin || ''}"></label>`}
      ${veri.fark ? `<div class="ky-kutu" style="margin-top:4px"><b>Kayıtlı bakiyeden ${kzTl(veri.fark)} farklı.</b> Bu fark nereden geldi?</div><div class="seg">${seg('farkTur', 'para', veri.fark > 0 ? 'Para ekledim' : 'Para çektim', veri.farkTur === 'para')}${seg('farkTur', 'getiri', veri.fark > 0 ? 'Kazanç ya da düzeltme' : 'Kayıp ya da düzeltme', veri.farkTur === 'getiri')}</div><div class="small sub">Eklenen ya da çekilen para getiriden ayrı tutulur; kazanç seçersen getirine yazılır.</div>` : ''}
      <div class="small sub">Hisse lotları işlem kayıtlarından gelir; farklıysa Portföy'de hisseyi düzenle.</div>`;
  } else if (tip === 'akis') {
    ic = `<h3>Para ekle ya da çek</h3>
      <div class="seg">${seg('akisYon', 'ekle', 'Ekle', veri.yon !== 'cek')}${seg('akisYon', 'cek', 'Çek', veri.yon === 'cek')}</div>
      <label class="f">Tutar (TL)<input class="in" id="shTutar" inputmode="decimal" value="${veri.tutar ? num(veri.tutar) : ''}"></label>
      <div class="small sub">Eklenen para önce PPF'ye yazılır; kural altın diyorsa Bugün ekranında geçiş işlemi çıkar. Getiri hesabında ayrı tutulur.</div>`;
  } else if (tip === 'yedekOnay') {
    ic = `<h3>Yedeği yükle</h3><div class="small sub">Yedekteki portföy yüklenecek ve telefondaki mevcut portföyün yerini alacak.</div>`; dugme = 'Yükle';
  } else if (tip === 'sozluk') {
    ic = `<h3>Terimler sözlüğü</h3><dl class="sozluk">${Object.values(SOZLUK).map((x) => `<dt>${esc(x[0])}</dt><dd>${esc(x[1])}</dd>`).join('')}</dl>`; kaydetYok = true;
  } else if (tip === 'bul') { ic = bulHtml(); kaydetYok = true;
  } else if (tip === 'takvim') { ic = takvimHtml(); kaydetYok = true;
  } else if (tip === 'ayarlar') { ic = ayarlarHtml(); kaydetYok = true;
  } else if (tip === 'karne') { ic = karneHtml(veri.yil); kaydetYok = true;
  } else if (tip === 'saglik') { ic = saglikHtml(); kaydetYok = true;
  } else if (tip === 'pfgrafik') { ic = grPortfoy(); kaydetYok = true;
  } else if (KYT_PENCERE[tip]) { [ic, kaydetYok] = KYT_PENCERE[tip].ciz(veri); }
  const eski = s.querySelector('.sheet'), kay = eski && s.dataset.tip === tip ? eski.scrollTop : 0; s.dataset.tip = tip; s.classList.toggle('sabit', !!eski);
  ic = ic.replace(/^<h3>([\s\S]*?)<\/h3>/, `<div class="sh-b"><h3 id="shB">$1</h3><button class="bk-x" data-act="kapat" aria-label="Kapat">${CARPI}</button></div>`);
  s.innerHTML = `<div class="sheet-bg" data-act="kapat"></div><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="shB">${ic}
    <div class="msg dn small" id="shMsg"></div>
    ${kaydetYok ? '<button class="btn ghost" data-act="kapat">Kapat</button>' : `<div class="grid2"><button class="btn ghost" data-act="kapat">Vazgeç</button><button class="btn" data-act="shKaydet">${dugme}</button></div>`}</div>`;
  if (kay) s.querySelector('.sheet').scrollTop = kay;
  if (typeof bulGoster === 'function') bulGoster();
}
function pencereKaydet() {
  const { tip, veri } = SHEET; let p = pfOku(), mesaj_ = 'Kaydedildi'; const once = JSON.stringify(p);
  const v = (id) => (document.getElementById(id) || {}).value;
  const hata = (m) => { document.getElementById('shMsg').textContent = m; };
  const sor = (m, imza) => { if (veri.onay === imza) return false; veri.onay = imza; hata(`${m} Doğruysa yeniden Kaydet'e bas.`); return true; }; // aynı rakamla ikinci basış kabul eder
  if (tip === 'islem') {
    const code = veri.sabitKod ? veri.code : String(v('shKod') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const lot = sayiOku(v('shLot')), fiyat = sayiOku(v('shFiyat')), tarih = v('shTarih') || bugunIso();
    if (!code) return hata('Hisse kodunu yaz.');
    if (!D.stocks[code] && veri.tur === 'AL') return hata(`${code} bulunamadı. Kodu kontrol et.`);
    if (!lot || lot <= 0 || !fiyat || fiyat <= 0) return hata('Lot ve fiyatı yaz.');
    if (veri.tur === 'SAT' && !p.holdings.find((x) => x.code === code)) return hata(`${code} portföyünde yok.`);
    const kn = kytKontrol(p, { tur: veri.tur, code, lot: Math.round(lot), fiyat, tarih }, veri);
    if (kn && kn.dur) return hata(kn.dur);
    if (kn && sor(kn.sor, [code, lot, fiyat, tarih].join('|'))) return;
    if (kn && kn.bol) bolUygula(p, p.holdings.find((x) => x.code === code), kn.bol, { code, date: tarih });
    const nasil = veri.tur === 'SAT' && veri.limit ? (veri.tf ? 'kapanis' : veri.nasil === 'kapanis' ? 'kapanis' : (Math.abs(fiyat - veri.limit) < 0.005 ? 'limit' : 'elle')) : null;
    const tah = !!veri.sabitKod && veri.fiyat0 !== undefined && Math.abs(fiyat - veri.fiyat0) < 0.005 && (veri.tur === 'AL' || nasil === 'limit');
    islemKaydet(p, { tur: veri.tur, code, lot: Math.round(lot), fiyat, tarih, nasil, azalt: !!veri.azalt, tah });
    mesaj_ = veri.lot0 && lot < veri.lot0 * 0.95 ? `${num(lot)} lot yazıldı, kalan ${num(veri.lot0 - lot)} lot ${veri.tur === 'AL' ? 'alınmamış' : 'elinde'} sayılır` : `${code} ${veri.tur === 'AL' ? 'alışı' : 'satışı'} yazıldı`;
  } else if (tip === 'transfer') {
    const t = sayiOku(v('shTutar')); if (!t || t <= 0) return hata('Tutarı yaz.');
    islemKaydet(p, { tur: veri.yon === 'altina' ? 'ALTINA' : 'PPFYE', tutar: t, tarih: v('shTarih') || bugunIso() });
  } else if (tip === 'toplu') {
    const tarih = v('shTarih') || kytTarih(), P = veri.P, tah = true;
    if (tarih > bugunIso()) return hata('Tarih bugünden ileri olamaz.');
    for (const s of P.satis) islemKaydet(p, { tur: 'SAT', code: s.code, lot: s.lot, fiyat: s.tf ? s.fiyat : s.limit, tarih, nasil: s.tf ? 'kapanis' : 'limit', tah });
    for (const s of P.azalt) islemKaydet(p, { tur: 'SAT', code: s.code, lot: s.lot, fiyat: s.tf ? s.fiyat : s.limit, tarih, nasil: s.tf ? 'kapanis' : 'limit', azalt: true, tah });
    for (const a of P.alis) islemKaydet(p, { tur: 'AL', code: a.code, lot: a.lot, fiyat: a.fiyat, tarih, tah });
    mesaj_ = `${P.satis.length + P.azalt.length + P.alis.length + (P.transfer ? 1 : 0)} işlem yazıldı`;
    if (P.transfer) islemKaydet(p, { tur: P.transfer.yon === 'altina' ? 'ALTINA' : 'PPFYE', tutar: P.transfer.tutar, tarih });
  } else if (tip === 'duzenle') {
    const h = p.holdings.find((x) => x.code === veri.code); const lot = sayiOku(v('shLot')), cost = sayiOku(v('shFiyat'));
    if (!lot || lot <= 0 || !cost || cost <= 0) return hata('Lot ve maliyeti yaz.');
    h.lot = Math.round(lot); h.cost = cost; delete h.eksik;
  } else if (tip === 'mutabakat') {
    const a = sayiOku(v('shPpf')), u = sayiOku(v('shAdet')), b = sayiOku(v('shAltin'));
    if ([a, u, b].some((x) => x !== null && x < 0)) return hata('Negatif değer olamaz.');
    const f0 = altinFiyat(), fark = (a === null ? 0 : a - veri.ppf) + ((u !== null && f0 ? u * f0 : u === null && b !== null ? b : veri.altin) - veri.altin);
    if (Math.abs(fark) > Math.max(1000, (veri.ppf + veri.altin) * 0.01) && !(veri.farkTur && Math.abs(fark - veri.fark) < 1)) { // büyük fark kazanç mı, eklenen para mı?
      SHEET.veri = { ...veri, yPpf: v('shPpf'), yAdet: v('shAdet'), yAltin: v('shAltin'), fark, farkTur: null }; pencereCiz(); return hata('Farkın nereden geldiğini seç, sonra Kaydet.');
    }
    if (veri.farkTur === 'para') p.flows.push({ date: D.dataDate, amount: Math.round(fark) });
    if (a !== null) p.cash.ppf = { tl: a, date: D.dataDate };
    if (u !== null) { p.cash.gold.units = u; p.cash.gold.tl = 0; }
    if (b !== null && u === null) { p.cash.gold = { units: 0, tl: b, gram: D.gold.today.gram }; }
    if (veri.ay) p.mutabakat[veri.ay] = true;
  } else if (tip === 'akis') {
    const t = sayiOku(v('shTutar')); if (!t || t <= 0) return hata('Tutarı yaz.');
    const kasa = degerleme(p).bos; if (veri.yon === 'cek' && t > kasa + 1) return hata(`Kasanda ${tl(Math.max(0, kasa))} var. Hisse sattıysan önce satışı yaz.`);
    const tutar = veri.yon === 'cek' ? -t : t; mesaj_ = `${tl(t)} ${tutar > 0 ? 'eklendi' : 'çekildi'}`;
    if (tutar > 0) bosParayaEkle(p, tutar, 0); else bosParadanDus(p, -tutar);
    p.flows.push({ date: D.dataDate, amount: tutar });
    if (veri.hane && tutar > 0 && typeof hnEklendi === 'function') hnEklendi(tutar);
  } else if (tip === 'yedekOnay') {
    store.set('pf', veri.pf); if (veri.ayar) for (const [k, x] of Object.entries(veri.ayar)) if (x !== undefined && x !== null) store.set(k, x);
    pencereKapat(); ciz(); return;
  } else if (KYT_PENCERE[tip]) {
    const q = KYT_PENCERE[tip].kaydet(p, veri, v, hata); if (!q) return; p = q; mesaj_ = 'Kayıt düzeltildi';
  }
  pencereKapat(); kytKaydet(p, once, mesaj_); ciz();
}

/* ---------- karne, yol haritası ve sağlık ---------- */
function reelYol(p) { // her ay sonundaki reel (enflasyondan arındırılmış) birikimli çarpan
  const H = aylikHarita(p), aylar = Object.keys(H).sort();
  if (!aylar.length) return { noktalar: [], tufe: !!(D.cpi && D.cpi.aylik) };
  const tufe = (D.cpi && D.cpi.aylik) || {};
  const sonTufe = Object.keys(tufe).sort().slice(-1)[0];
  let x = 1; const out = [];
  aylar.forEach((ay, i) => {
    const enf = tufe[ay] !== undefined ? tufe[ay] : (sonTufe ? tufe[sonTufe] : 0);
    x *= (1 + H[ay] / 100) / (1 + enf / 100);
    out.push({ ay: i + 1, v: x, tahmin: tufe[ay] === undefined });
  });
  return { noktalar: out, tufe: !!sonTufe, bas: aylar[0] };
}
function yolHaritasi(p) {
  const W = 326, Hh = 170, lo = Math.log(0.6), hi = Math.log(25);
  const X = (ay) => (ay / 120 * W).toFixed(1), Y = (v) => (Hh - (Math.log(v) - lo) / (hi - lo) * Hh).toFixed(1);
  const ust = BANT.p90.map((v, i) => `${X(i * 3)},${Y(v)}`), alt = BANT.p10.map((v, i) => `${X(i * 3)},${Y(v)}`).reverse();
  const orta = BANT.p50.map((v, i) => `${X(i * 3)},${Y(v)}`).join(' ');
  const yol = reelYol(p), n = yol.noktalar;
  const izgara = [1, 2, 5, 10, 20].map((v) => `<line class="gg" x1="0" y1="${Y(v)}" x2="${W}" y2="${Y(v)}"/><text class="eks" x="2" y="${Number(Y(v)) - 3}">×${v}</text>`).join('');
  const yillar = [0, 2, 4, 6, 8, 10].map((y) => `<text class="eks" x="${X(y * 12)}" y="${Hh + 15}" text-anchor="${y === 0 ? 'start' : y === 10 ? 'end' : 'middle'}">${y}. yıl</text>`).join('');
  const benim = n.length ? `<polyline points="0,${Y(1)} ${n.map((q) => `${X(q.ay)},${Y(Math.max(0.61, Math.min(24.5, q.v)))}`).join(' ')}" fill="none" style="stroke:var(--txt)" stroke-width="2.6"/><circle cx="${X(n[n.length - 1].ay)}" cy="${Y(Math.max(0.61, Math.min(24.5, n[n.length - 1].v)))}" r="4" style="fill:var(--txt)"/>` : '';
  let yorum = 'Senin çizgin, ilk ay tamamlanınca görünür.';
  if (n.length) {
    const son = n[n.length - 1], i = Math.min(40, Math.round(son.ay / 3));
    const yer = son.v < BANT.p10[i] ? 'bandın altında: testteki kötü senaryolardan da zayıf. Disiplini kontrol et; kurallar uygulanıyorsa sabret.' : son.v > BANT.p90[i] ? 'bandın üstünde: iyi senaryoların da önünde. Şanslı bir dönem; beklentiyi yükseltme.' : son.v < BANT.p50[i] ? 'bandın içinde, ortanın altında: normal aralıkta.' : 'bandın içinde, ortanın üstünde: normal aralıkta.';
    yorum = `${son.ay}. ayda reel ×${virgul(son.v, 2)}, ${yer}`;
  }
  return `<div style="padding-bottom:14px"><svg viewBox="0 0 ${W} ${Hh + 18}" width="100%" role="img" aria-label="10 yıllık senaryo bandı ve portföyün yeri">
      ${izgara}<polygon points="${ust.join(' ')} ${alt.join(' ')}" style="fill:var(--gold)" opacity=".17"/>
      <polyline points="${orta}" fill="none" style="stroke:var(--gold)" stroke-width="1.7" stroke-dasharray="5 4"/>${benim}${yillar}</svg>
      <div class="leje" style="margin:10px 0 8px"><span><i style="height:10px;border:0;border-radius:2px;background:var(--gold);opacity:.4"></i>10 yoldan 8'i burada</span><span><i class="kes" style="border-color:var(--gold)"></i>Orta senaryo</span><span><i></i>Sen</span></div>
      <div class="small">${yorum}</div>
      ${nasil('yol10', `Enflasyondan arındırılmış. Bant, testteki aylık getirilerden üretilen 200.000 rastgele yoldan çizildi: üst sınır yolların en iyi %10’unu, alt sınır en kötü %10’unu ayırır. Temkin için yılda 4 puan düşüldü ve kâr şartından önceki kuralın daha düşük getirisi kullanıldı. Orta senaryo yılda reel ≈%20, kötü ≈%10.</p><p>${yol.tufe ? (n.some((q) => q.tahmin) ? 'Henüz açıklanmayan ayların enflasyonu son ayınki gibi varsayıldı.' : 'Gerçekleşme garantisi yoktur.') : 'Enflasyon verisi alınamadı; çizgi nominal.'}`)}</div>`;
}
function karneHtml(yil) {
  const p = pfOku(), H = aylikHarita(p), G = golgeHarita();
  const sen = donemGetirisi(H, yil), sis = donemGetirisi(G, yil);
  const t = p.trades.filter((x) => x.date.startsWith(yil) && x.side !== 'TRANSFER');
  const sat = t.filter((x) => x.side === 'SAT');
  const masraf = t.reduce((a, x) => a + (x.fee || 0), 0);
  const tem = (p.temettu || []).filter((x) => x.date.startsWith(yil)).reduce((a, x) => a + x.amount, 0);
  const bu = D.dataDate.slice(0, 4), buYil = yil === bu, gecen = String(Number(bu) - 1);
  const satir = (a, b) => `<div class="row"><span class="sub">${a}</span><b>${b}</b></div>`;
  return `<h3>Karnem</h3>
    <div class="kr-b"><h4>Kazandırıyor mu?</h4>${karneDeger(p)}</div>
    <div class="kr-b"><h4>Kurala uyuyor muyum?</h4>${karneSurec(p, degerleme(p)).html}</div>
    <div class="kr-b"><h4>Yıl özeti</h4><div class="seg" style="margin-bottom:12px"><button class="${!buYil ? 'on' : ''}" aria-pressed="${!buYil}" data-act="karneYil" data-v="${gecen}">${gecen}</button><button class="${buYil ? 'on' : ''}" aria-pressed="${buYil}" data-act="karneYil" data-v="${bu}">${bu}</button></div>
    <div class="card tight">
      ${satir('Senin getirin', sen !== null ? pct(sen) : 'kayıt yok')}
      ${satir('Sistem (sanal portföy)', sis !== null ? pct(sis) : 'kayıt yok')}
      ${sen !== null && sis !== null ? satir('Fark', pct(sen - sis)) : ''}
      ${buYil && D.ppf && D.ppf.ytd !== null ? satir('PPF (EVDS tahmini)', pct(D.ppf.ytd)) : ''}
      ${buYil && D.xuYtd !== null && D.xuYtd !== undefined ? satir('BIST100', pct(D.xuYtd)) : ''}
      ${satir('İşlem sayısı', `${t.length} <span class="small muted">(${sat.length} satış, ${sat.filter((x) => x.pl > 0).length} kârlı)</span>`)}
      ${satir('Gerçekleşen kâr/zarar', tl(sat.reduce((a, x) => a + (x.pl || 0), 0)))}
      ${tem ? satir('Gelen temettü', tl(tem)) : ''}${satir('Tahmini işlem maliyeti', tl(masraf))}</div>
    ${sen !== null && sis !== null && Math.abs(sen - sis) > 3 ? '<div class="note" style="margin-top:10px">Sistemle aran 3 puandan fazla. Sebebi çoğunlukla geciken satışlar, atlanan hisseler ya da kuraldışı işlemlerdir.</div>' : ''}</div>
    <details class="yol-d kr-y" data-kat="yol10"${ACIK.yol10 ? ' open' : ''}><summary>10 yıllık yol haritası</summary>${yolHaritasi(p)}</details>
    <div class="note">İyi bir süreç her ay kazandırmaz, ama kötü bir süreç uzun vadede zarar yazar. Yatırım tavsiyesi değildir.</div>`;
}
function saglikHtml() {
  const hl = D.health || {}, k = hl.sources || {}, c = hl.checks || {};
  const runs = (hl.runs || []).slice(-6).reverse();
  const durum = (o) => !o ? '–' : o.ok ? '<span class="up">✓ çalışıyor</span>' : `<span class="dn">✕ ${esc(o.msg || 'hata')}</span>`;
  const bul = window.BMCloud && window.BMCloud.hazir();
  const pz = k.pazar, td = k.tedbir, sat = (a, b, cls = '') => `<div class="row"><span class="sub">${a}</span><b class="${cls}">${b}</b></div>`;
  const sorun = Object.keys(k).filter((x) => k[x] && k[x].ok === false).length, eski = D.dataDate < beklenenVeriTarihi();
  return `<h3>Sistem durumu</h3>
    <div class="ky-kutu"><b>${eski ? 'Bugünün verisi henüz gelmedi.' : sorun ? `${sorun} veri kaynağı bu akşam alınamadı.` : 'Her şey çalışıyor.'}</b> Son güncelleme ${kisaTarih(D.updated.slice(0, 10))} ${D.updated.slice(11, 16)}, veri tarihi ${trTarih(D.dataDate)}.</div>
    ${typeof fkSaglik === 'function' ? fkSaglik() : ''}
    <div class="kr-b"><h4>Veri kaynakları</h4><div class="card tight">
      ${sat('Hisse verisi (Yahoo)', !k.yahoo ? '–' : k.yahoo.ok === false ? `<span class="dn">✕ ${k.yahoo.eksik ? esc(k.yahoo.msg || 'eksik geldi') : 'gelmedi, arşivle tamamlandı'}</span>` : `<span class="up">✓ ${k.yahoo.n} hisse${k.yahoo.arsivden ? `, ${k.yahoo.arsivden} tanesi arşivden` : ''}</span>`)}${k.endeks ? sat('BIST100 kapanışı', k.endeks.ok ? `<span class="up">✓ ${(k.endeks.eklenen || []).length ? `${kisaTarih(k.endeks.eklenen[k.endeks.eklenen.length - 1])}, ${esc(k.endeks.kaynak)}` : 'tam'}</span>` : `<span class="dn">✕ ${D.bekle ? 'yok, karar bekliyor' : 'yok, sonucu değiştirmez'}</span>`) : ''}${k.arsiv ? sat('Kendi fiyat arşivimiz', k.arsiv.date ? `<span class="up">✓ ${kisaTarih(k.arsiv.date)}</span>` : durum(k.arsiv)) : ''}
      ${k.bulten ? sat('Resmi bülten kontrolü', k.bulten.ok ? `<span class="up">✓ ${k.bulten.son ? kisaTarih(k.bulten.son) : ''}${k.bulten.doldurulan && k.bulten.doldurulan.length ? ', ' + k.bulten.doldurulan.map(kisaTarih).join(', ') + ' tamamlandı' : ''}</span>` : `<span class="dn">✕ ${esc(k.bulten.msg || 'alınamadı')}</span>`) : ''}
      ${k.payAdedi ? sat('Pay adedi (piyasa değeri)', `${k.payAdedi.ok ? '✓' : '✕'} ${k.payAdedi.n} hisse`, k.payAdedi.ok ? 'up' : 'dn') : ''}
      ${pz ? sat('Pazar bilgisi (Borsa İstanbul)', pz.ok ? `<span class="up">✓ ${pz.date ? kisaTarih(pz.date) : ''}</span>` : `<span class="dn">✕ ${esc(pz.msg || 'alınamadı')}</span>`) : ''}
      ${td ? sat('Tedbirler (KAP)', durum(td)) : ''}${k.bilanco ? sat('Bilançolar, kâr şartı (KAP)', k.bilanco.ok ? `<span class="up">✓ ${k.bilanco.n} hisse${k.bilanco.kalan ? `, ${k.bilanco.kalan} rapor sırada` : ''}</span>` : durum(k.bilanco)) : ''}${k.tufe ? sat('Enflasyon (TCMB)', durum(k.tufe)) : ''}${k.beklenti ? sat('Enflasyon anketi (TCMB)', durum(k.beklenti)) : ''}${k.tahmin ? sat('Beklenti ekranı (TCMB anketi)', durum(k.tahmin)) : ''}${k.uyari ? sat('Kilit riski işaretleri', durum(k.uyari)) : ''}${k.grafik ? sat('Uzun grafikler', durum(k.grafik)) : ''}${k.kiyas ? sat('Kıyas verisi (konut, altın…)', durum(k.kiyas)) : ''}${k.konut ? sat('Konut verisi (satış, kredi, kira)', durum(k.konut)) : ''}${k.kriz ? sat('Kriz nöbeti (kur, borsalar, petrol, savaş endeksi)', durum(k.kriz)) : ''}${k.altinKural ? sat('Altın kuralı (ons, ABD faizi)', durum(k.altinKural)) : ''}${k.ongoru ? sat('Önümüzdeki dönem hesabı', durum(k.ongoru)) : ''}${k.ogren ? sat('Öğren sayımı (ayda bir)', durum(k.ogren)) : ''}${k.hafta ? sat('Haftanın zinciri', durum(k.hafta)) : ''}${k.mercek ? sat('Mercek (dünya borsaları, hesaplar, borçlar)', durum(k.mercek)) : ''}${k.arastir ? sat('Araştır (BIST 100 ve altın kartları)', durum(k.arastir)) : ''}${k.kimlik ? sat('Hisse kimliği (sayılar)', durum(k.kimlik)) : ''}${k.sirket ? sat('Şirket bilançoları (KAP)', durum(k.sirket)) : ''}
      ${sat('PPF getirisi (EVDS)', durum(k.evdsPpf))}${sat('Sağlama (EVDS)', durum(k.evdsKontrol))}
      ${c.xu100 ? sat('BIST100 resmi kapanışla fark', '%' + virgul(Math.abs(c.xu100.diffPct), 2), c.xu100.ok ? 'up' : 'dn') : ''}${c.gold ? sat('Gram altın resmi veriyle fark', '%' + virgul(Math.abs(c.gold.diffPct), 2), c.gold.ok ? 'up' : 'dn') : ''}
      ${(hl.missingDays || []).length ? sat('Verisi olmayan iş günleri', hl.missingDays.map(kisaTarih).join(', '), 'dn') : ''}
      ${bul ? sat('Bulut yedeği', window.BMCloud.kullanici() ? '<span class="up">✓ ' + esc(window.BMCloud.sonSenkron()) + '</span>' : 'kapalı') + sat('Bildirimler', esc(window.BMCloud.bildirimDurumu())) : ''}</div></div>
    ${krBakimIc()}
    <div class="kr-b"><h4>Son çalışmalar</h4><div class="card tight">${runs.map((r) => `<div class="row"><span>${kisaTarih(r.at.slice(0, 10))} ${r.at.slice(11, 16)}</span><span class="small sub">veri ${kisaTarih(r.dataDate)}, ${r.sec} sn${r.warnings ? `, ${r.warnings} uyarı` : ''}</span></div>`).join('') || '<div class="note" style="padding:14px 0">Kayıt yok.</div>'}</div></div>
    <div class="kr-b"><h4>Motor çalışmazsa</h4><ul class="gvar" style="list-style:decimal"><li>GitHub'da deponun <b>Actions</b> sekmesinde <b>Motor</b> işini aç, <b>Run workflow</b>'a bas.</li><li>Yine olmazsa Colab'da BIST_Momentum_Sistemi defterini aç, <b>Çalışma zamanı → Tümünü çalıştır</b> de. Çıkan listeyi ve altın kararını kullan.</li><li>Veri gelene kadar yeni işlem yapma; satılacak hisseleri Colab'daki Bölüm 5'ten kontrol et.</li></ul></div>`;
}
function csvIndir() {
  const p = pfOku();
  const n = (x, d = 2) => (x === undefined || x === null) ? '' : String(Math.round(x * 10 ** d) / 10 ** d).replace('.', ',');
  const satirlar = [['Tarih', 'İşlem', 'Kod', 'Lot', 'Fiyat', 'Tutar', 'Masraf', 'Kâr/Zarar', 'Nasıl'].join(';')]
    .concat(p.trades.slice().reverse().map((t) => [t.date, t.azalt ? 'AZALT' : t.side, t.code, t.lot ?? '', n(t.price), n(t.amount), n(t.fee), n(t.pl), t.how || ''].join(';')));
  const blob = new Blob(['﻿' + satirlar.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `bist-momentum-islemler-${bugunIso()}.csv`;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

/* ---------- yönlendirme ve olaylar ---------- */
/* ---------- üst sekmeler (Piyasa ve Altın): kartlar aynı, yalnız yerleri ayrıldı ---------- */
window.addEventListener('scroll', () => document.body.classList.toggle('kay', window.scrollY > 60), { passive: true }); // sekme şeridi yalnız kaydırınca zemin alır
const SEK = {}; // açık sekme; uygulama açıkken hatırlanır, yeniden açılınca ilkinden başlar
const BOL = {}; // sekme içindeki açık bölüm: { nabiz: 'turkiye' }
const bolAc = (id, k) => () => { BOL[id] = k; };
const SEK_YER = { // bağlantıdaki ad (#altin/arac gibi) hangi sekmede? ikinci değer: karta kaydır, üçüncü: sekmenin içindeki bölümü aç
  liste: { nabiz: ['nabiz', 0, bolAc('nabiz', 'borsa')], turkiye: ['nabiz', 0, bolAc('nabiz', 'turkiye')], krizler: ['nabiz', 0, bolAc('nabiz', 'krizler')], ongoru: ['ongoru'], beklenti: ['ongoru'], grafik: ['grafik'], bist: ['grafik', 0, () => grBolum('xu')], dusus: ['grafik', 0, () => grBolum('dus')], sektor: ['grafik', 0, () => grBolum('sek')], hisse: ['hisse'], hisseler: ['hisse', 1] },
  altin: { karar: ['karar'], altinkural: ['karar', 1], akden: ['karar', 1, () => { ACIK.akden = true; }], arac: ['karar', 1], ppf: ['karar', 1], nabiz: ['nabiz'], altinnabiz: ['nabiz'], dolar: ['dolar'], dolarnabiz: ['dolar'], gecmis: ['gecmis'] },
  portfoy: { varlik: ['varlik'], kazanc: ['kazanc'], butce: ['butce'], hane: ['butce'] }
};
function sekmeli(ekran, ad, liste, ilk) { // liste: [[anahtar, ad, var mı, çizen]]
  const L = liste.filter((x) => x[2]), sec = L.find((x) => x[0] === SEK[ekran]) || L.find((x) => x[0] === ilk) || L[0]; SEK[ekran] = sec[0];
  return `<div class="ky-tabs" role="tablist" aria-label="${ad}">${L.map(([k, et]) => `<button role="tab" aria-selected="${k === sec[0]}" class="${k === sec[0] ? 'on' : ''}" data-act="sekme" data-e="${ekran}" data-v="${k}">${et}</button>`).join('')}</div>${sec[3]()}`;
}
function bolumlu(id, ad, liste) { // sekmenin içindeki bölümler; liste: [[anahtar, ad, çizen]], boş çizilen bölüm seçeneklere girmez
  const V = liste.map(([k, et, f]) => [k, et, f()]).filter((x) => x[2]); if (!V.length) return ''; const s = V.find((x) => x[0] === BOL[id]) || V[0];
  return (V.length > 1 ? `<div class="seg bol" data-bolum style="grid-template-columns:repeat(${V.length},minmax(0,1fr))" role="group" aria-label="${ad}">${V.map(([k, et]) => `<button class="${k === s[0] ? 'on' : ''}" aria-pressed="${k === s[0]}" data-act="bolum" data-b="${id}" data-v="${k}">${et}</button>`).join('')}</div>` : '') + s[2];
}
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-act="sekme"],[data-act="bolum"]'); if (!b) return; const sk = b.dataset.act === 'sekme', K = sk ? SEK : BOL, k = sk ? b.dataset.e : b.dataset.b;
  if (K[k] === b.dataset.v || (!sk && b.classList.contains('on'))) return basaDon(); // açık olana yeniden dokununca başa döner
  K[k] = b.dataset.v; if (sk && location.hash.includes('/')) history.replaceState(history.state, '', '#' + b.dataset.e);
  ciz(); window.scrollTo(0, 0);
});
const EKRAN = { bugun: ekranBugun, portfoy: ekranPortfoy, liste: ekranListe, altin: ekranAltin };
/* ---------- hareket ve titreşim ---------- */
const AZ_HAREKET = () => (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) || navigator.webdriver;
let SON_EKRAN = null, GECIS_ZAMAN = null;
function sayiSay() {
  const el = document.querySelector('.hero .big'); if (!el || !el.firstChild || el.firstChild.nodeType !== 3) return;
  const yazi = el.firstChild.nodeValue, hedef = parseInt(yazi.replace(/\D/g, ''), 10); if (!hedef) return;
  const bas = performance.now(), sure = 650;
  const adim = (t) => {
    const k = Math.min(1, (t - bas) / sure), e = 1 - Math.pow(1 - k, 3);
    if (el.firstChild && el.firstChild.nodeType === 3) el.firstChild.nodeValue = k < 1 ? num(Math.round(hedef * e)) + ' ' : yazi;
    if (k < 1) requestAnimationFrame(adim);
  };
  requestAnimationFrame(adim);
}
const TITRET = new Set(['shKaydet', 'yaptim', 'topluOnay', 'emirKopyala', 'kopyalaTek', 'kaydet', 'yedekAl', 'tavsiyeTamam', 'atla']);
const titret = (ms = 14) => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* yok say */ } };

/* ---------- katmanlar: açık pencere ve bilgi kutusu, telefonun geri tuşuyla da kapanır ---------- */
let KAT = 0, KAY = 0, GERI_YOK = false, KAT_Z = null; // KAT: açık katman, KAY: geçmişe eklediğimiz kayıt; ikisi her dokunuştan sonra eşitlenir
function katDenk() {
  KAT_Z = null; if (GERI_YOK) return; // bizim geri dönüşümüz sürüyor, bitince yeniden bakılır
  if (KAT > KAY) while (KAY < KAT) history.pushState({ bm: ++KAY }, '');
  else if (KAT < KAY) { const f = KAT - KAY; GERI_YOK = true; KAY = KAT; history.go(f); }
}
const katPlan = () => { if (KAT_Z === null) KAT_Z = setTimeout(katDenk, 0); };
function katAc() { KAT++; if (KAT > KAY) katDenk(); } // açılış hemen, kapanış dokunuş işlenince: «kutuyu kapat, pencere aç» geçmişi hiç oynatmaz
function katKapat() { if (KAT > 0) { KAT--; katPlan(); } }
window.addEventListener('popstate', () => {
  if (GERI_YOK) { GERI_YOK = false; katPlan(); return; }
  if (!KUTU_EL && !SHEET) { if (location.hash === SON_HASH) gyDon(); return; } // aynı ekranın önceki sekmesine dönüş: adres değişmediği için hashchange gelmez
  KAT = Math.max(0, KAT - 1); KAY = Math.max(0, KAY - 1);
  if (KUTU_EL) kutuKapat(true, false); else pencereKapat(false);
});

/* pencereyi başlığından aşağı çekince kapat; açık sekmeye yeniden dokununca başa dön */
let CEK = null;
document.addEventListener('touchstart', (e) => { const h = e.touches.length === 1 && e.target.closest && e.target.closest('.sh-b'), s = h && h.closest('.sheet'); CEK = s && s.scrollTop <= 0 && !e.target.closest('button') ? { s, y: e.touches[0].clientY, d: 0 } : null; }, { passive: true });
document.addEventListener('touchmove', (e) => { if (!CEK) return; CEK.d = Math.max(0, e.touches[0].clientY - CEK.y); if (CEK.d > 0 && e.cancelable) e.preventDefault(); CEK.s.style.transition = 'none'; CEK.s.style.transform = CEK.d ? `translateY(${CEK.d}px)` : ''; }, { passive: false });
const cekBirak = () => { if (!CEK) return; const { s, d } = CEK; CEK = null; if (d > 90) return pencereKapat(); s.style.transition = 'transform .18s ease'; s.style.transform = ''; };
document.addEventListener('touchend', cekBirak); document.addEventListener('touchcancel', cekBirak);
const basaDon = () => { if (window.scrollY > 0) window.scrollTo({ top: 0, behavior: AZ_HAREKET() ? 'auto' : 'smooth' }); };
document.addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('.tabbar a.on'); if (a && a.getAttribute('href') === (location.hash || '#bugun')) basaDon(); });

function bekleyenIs() { // girilmemiş emir sayısı; + düğmesi yalnız o zaman kırmızı olur
  try { const p = pfOku(), V = degerleme(p); if (!D || !D.decision || V.toplam <= 0) return 0; const P = plan(p, V); return P.satis.length + P.azalt.length + P.alis.length + (P.transfer ? 1 : 0); } catch (e) { return 0; }
}
function ciz() {
  const [tab0, alt] = (location.hash || '#bugun').slice(1).split('/');
  const tab = tab0 === 'islem' ? 'bugun' : tab0;
  kutuKapat(false);
  document.querySelectorAll('.tabbar a').forEach((a) => { const on = a.dataset.tab === (tab === 'arastir' ? 'liste' : EKRAN[tab] && !['ogren', 'rapor', 'kriz', 'fikir', 'gecmis', 'mercek'].includes(tab) ? tab : 'bugun'); a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  if (!D) { $app.innerHTML = `<div class="head"><div><h1>İvme</h1></div></div><div class="banner red">${ICON.warn}<span>Veri yüklenemedi. İnternet bağlantını kontrol et.</span></div>`; return; }
  if (!D.decision && tab !== 'portfoy') { $app.innerHTML = ekranBugun(); return; }
  const yer = alt && SEK_YER[tab] && SEK_YER[tab][alt]; if (yer) { SEK[tab] = yer[0]; if (yer[2]) yer[2](); }
  const gecis = tab !== SON_EKRAN; SON_EKRAN = tab;
  $app.innerHTML = (EKRAN[tab] || ekranBugun)();
  if (gecis && !AZ_HAREKET()) { document.body.classList.add('gecis'); clearTimeout(GECIS_ZAMAN); GECIS_ZAMAN = setTimeout(() => document.body.classList.remove('gecis'), 1100); sayiSay(); }
  if (alt && (!yer || yer[1])) { const el = document.getElementById(alt); if (el) setTimeout(() => el.scrollIntoView({ block: 'start' }), 60); }
  if (yer) history.replaceState(history.state, '', '#' + tab); // yoksa sonraki her çizimde aynı sekmeye geri dönerdi
  SON_HASH = location.hash; document.body.classList.toggle('is-var', bekleyenIs() > 0);
  if (typeof bulGoster === 'function') bulGoster();
  if (tab0 === 'islem' && !SHEET) { history.replaceState(null, '', '#bugun'); pencereAc('islem', { tur: 'AL' }); }
}
window.BM_CIZ = () => { if (!SHEET) ciz(); };
/* geri tuşu kaldığın yere döndürür: her geçmiş kaydının açık sekmeleri ve kaydırma yeri hatırlanır. Tarayıcı kaydı tanıyamıyorsa ekran baştan açılır. */
const GY = {}; let GY_TUR = '', SON_HASH = '';
const gyHal = () => ({ y: window.scrollY, sek: { ...SEK }, bol: { ...BOL }, ky: [KY.sekme, KY.ev], ot: OT_G, gr: GR_BOL });
function gyKur(g) { for (const [k, v] of [[SEK, g.sek], [BOL, g.bol]]) { Object.keys(k).forEach((x) => delete k[x]); Object.assign(k, v); } [KY.sekme, KY.ev] = g.ky; OT_G = g.ot; GR_BOL = g.gr; }
if (window.navigation && navigation.addEventListener) navigation.addEventListener('navigate', (e) => { const c = navigation.currentEntry; try { if (c) GY[c.key] = gyHal(); } catch (er) { /* dosyalar daha yüklenmedi */ } GY_TUR = e.navigationType; });
function gyDon() { // geri ya da ileri gelindiyse o kaydın hâlini kurar
  const g = GY_TUR === 'traverse' && navigation.currentEntry && GY[navigation.currentEntry.key]; GY_TUR = ''; if (!g) return false;
  gyKur(g); ciz(); window.scrollTo(0, g.y); return true;
}
window.addEventListener('hashchange', () => { KAT = KAY = 0; if (!gyDon()) { window.scrollTo(0, 0); ciz(); } }); // yeni ekran yeni kayıttır, katman sayacı sıfırlanır
document.addEventListener('click', (e) => { // alt ekranların geri düğmesi: uygulamanın içinden gelindiyse telefonun geri tuşuyla aynı; bildirimden açıldıysa bağlantısı çalışır
  const a = e.target.closest && e.target.closest('[data-act="geri"]'); if (a && window.navigation && navigation.canGoBack) { e.preventDefault(); history.back(); }
});
document.addEventListener('click', (e) => { // kutunun ya da pencerenin içindeki ekran bağlantısı: katmanın kaydının yerine geçer, geri tuşu şaşmaz
  const a = e.target.closest && e.target.closest('#bk a[href^="#"], #sheet a[href^="#"]'); if (!a) return;
  e.preventDefault(); const h = a.getAttribute('href'), burada = h === (location.hash || '#bugun') || h === (location.hash || '#bugun').split('/')[0];
  if (burada) { kutuKapat(false); pencereKapat(); return ciz(); }
  const n = KAY; KAT = KAY = 0; kutuKapat(false, false); pencereKapat(false); if (n) location.replace(h); else location.hash = h;
});
document.addEventListener('toggle', (e) => { const k = e.target && e.target.dataset && e.target.dataset.kat; if (k) { ACIK[k] = e.target.open; store.set('acikBolum', ACIK, true); } }, true);

function ayarYenile() { if (SHEET && SHEET.tip === 'ayarlar') pencereCiz(); }
function mesaj(id, metin, hata = false) {
  const m = document.getElementById(id); if (!m) return;
  m.textContent = metin; m.className = 'okmsg ' + (hata ? 'dn' : 'up');
  setTimeout(() => { if (m) m.textContent = ''; }, 2500);
}
function alanKaydet(id) {
  const val = (document.getElementById(id) || {}).value;
  if (id === 'basIn') {
    const t = sayiOku(val); if (!t || t <= 0) return mesaj(id + 'Msg', 'Tutarı yaz.', true);
    const p = pfOku(); bosParayaEkle(p, t, 0); p.flows.push({ date: D.dataDate, amount: t }); pfYaz(p);
    return ciz();
  }
  if (id === 'ppfIn') {
    const s = String(val || '').trim(), x = sayiOku(s);
    if (s && x === null) return mesaj(id + 'Msg', 'Sayı yaz, ör. 46,9', true);
    store.set('ppfElle', s ? { ay: D.decision.monthEnd.slice(0, 7), v: x } : null); ciz(); return mesaj(id + 'Msg', 'Kaydedildi ✓');
  }
  if (id === 'altinStopajIn') {
    const x = sayiOku(val); if (x === null || x < 0 || x > 40) return mesaj(id + 'Msg', '0 ile 40 arasında bir oran yaz.', true);
    store.set('altinStopaj', x); ciz(); return mesaj(id + 'Msg', 'Kaydedildi ✓');
  }
  if (id === 'komIn') {
    const x = sayiOku(val); if (x === null || x < 0 || x > 2) return mesaj(id + 'Msg', '0 ile 2 arasında bir oran yaz.', true);
    store.set('kom', x); return mesaj(id + 'Msg', 'Kaydedildi ✓');
  }
  if (id === 'ppfAdIn' || id === 'altinAdIn') {
    const x = String(val || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!x) return mesaj(id + 'Msg', 'Fon kodunu yaz.', true);
    store.set(id === 'ppfAdIn' ? 'ppfAd' : 'altinAd', id === 'altinAdIn' && x === 'ALTINS1' ? 'ALTIN.S1' : x); ciz(); return mesaj(id + 'Msg', 'Kaydedildi ✓');
  }
}
async function yedekAl() {
  const veri = { app: 'bist-momentum', v: 4, tarih: new Date().toISOString(), pf: pfOku(),
    ayar: { kom: store.get('kom', 0.2), ppfAd: store.get('ppfAd', null), altinAd: store.get('altinAd', null), ppfElle: store.get('ppfElle', null), tavsiye: store.get('tavsiye', true),
            altinStopaj: store.get('altinStopaj', null), gunlukGoster: store.get('gunlukGoster', false), tedbirElle: store.get('tedbirElle', []), ogren: store.get('ogren', null), bakim: store.get('bakim', null), krzHaz: store.get('krzHaz', null), arsDefter: store.get('arsDefter', null), arsNot: store.get('arsNot', null), arsKarar: store.get('arsKarar', null), arsTutar: store.get('arsTutar', null) } };
  const blob = new Blob([JSON.stringify(veri)], { type: 'application/json' });
  const sonuc = await dosyaVer(blob, `bist-momentum-yedek-${bugunIso()}.json`, true);
  if (sonuc === 'iptal') return;
  store.set('sonYedek', bugunIso(), true);
  mesaj('yedekMsg', sonuc === 'paylasildi' ? 'Yedek kaydedildi ✓' : 'Yedek indirildi ✓');
  toast(sonuc === 'paylasildi' ? 'Yedek kaydedildi' : 'Yedek indirildi');
  if (!SHEET) ciz();
}
async function kopyala(metin) {
  try { await navigator.clipboard.writeText(metin); return true; } catch (e) {
    const t = document.createElement('textarea'); t.value = metin; document.body.appendChild(t); t.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (er) { ok = false; } t.remove(); return ok;
  }
}

document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const act = b.dataset.act;
  if (TITRET.has(act)) titret();
  if (act === 'kutuKapat') return kutuKapat();
  if (act === 'kutu') { const k = KUTU[b.dataset.k]; if (!k) return; return KUTU_EL === b ? kutuKapat() : kutuAc(b, k[0], k[1]); }
  if (act === 'bilgi') { const x = SOZLUK[b.dataset.k]; if (!x) return; return KUTU_EL === b ? kutuKapat() : kutuAc(b, esc(x[0]), `<p>${esc(x[1])}</p><button class="lnk" data-act="sozluk">Bütün terimler</button>`); }
  if (KUTU_EL && b.closest('#bk')) kutuKapat(false); // kutudaki düğme: önce kutu kapanır, sonra işi yapılır
  if (act === 'kutuTanit') { store.set('kutuTanit', true, true); store.set('yeni12', true, true); store.set('yeniKar', true, true); return ciz(); } // yeni başlayana yerleşim değişikliği anlatılmaz
  if (act === 'yeni12') { store.set('yeni12', true, true); return ciz(); }
  if (act === 'yeniKar') { store.set('yeniKar', true, true); return ciz(); }
  if (act === 'kaydet') return alanKaydet(b.dataset.id);
  if (act === 'kapat') return pencereKapat();
  if (act === 'shKaydet') return pencereKaydet();
  if (act === 'turSec') { SHEET.veri.tur = b.dataset.v; SHEET.veri.code = (document.getElementById('shKod') || {}).value; return pencereCiz(); }
  if (act === 'nasilSec') {
    SHEET.veri.nasil = b.dataset.v; SHEET.veri.lot = sayiOku((document.getElementById('shLot') || {}).value) || SHEET.veri.lot;
    const st = D.stocks[SHEET.veri.code];
    SHEET.veri.fiyat = b.dataset.v === 'limit' ? SHEET.veri.limit : (st && D.dataDate > (SHEET.veri.sinyal || '') ? st.p : null);
    return pencereCiz();
  }
  if (act === 'akisYon') { SHEET.veri.yon = b.dataset.v; return pencereCiz(); }
  if (act === 'aracSec') { const p = pfOku(); if (p.cash.gold.units > 0) return; store.set('altinAd', b.dataset.k); ciz(); return toast(`Altın aracı: ${b.dataset.k}`); }
  if (act === 'karneYil') { SHEET.veri.yil = b.dataset.v; return pencereCiz(); }
  if (act === 'yeniIslem') return pencereAc('islem', { tur: 'AL' });
  if (act === 'akis') return pencereAc('akis', { yon: 'ekle', tutar: Number(b.dataset.tutar) || null });
  if (act === 'farkTur') { const g = (id) => (document.getElementById(id) || {}).value; Object.assign(SHEET.veri, { farkTur: b.dataset.v, yPpf: g('shPpf'), yAdet: g('shAdet'), yAltin: g('shAltin') }); return pencereCiz(); }
  if (act === 'karne') { const p = pfOku(); p.tips['karne-' + D.dataDate.slice(0, 4)] = true; pfYaz(p); return pencereAc('karne', { yil: D.dataDate.slice(5, 7) === '01' ? String(Number(D.dataDate.slice(0, 4)) - 1) : D.dataDate.slice(0, 4) }); }
  if (act === 'saglik') return pencereAc('saglik', {});
  if (act === 'gecmisMod') { store.set('gecmisReel', b.dataset.v === 'reel', true); return ciz(); }
  if (act === 'ayarlar') return pencereAc('ayarlar', {});
  if (act === 'bulAc') return pencereAc('bul', {});
  if (act === 'listeMod') { LISTE_MOD = b.dataset.v; return ciz(); }
  if (act === 'csv') return csvIndir();
  if (act === 'sozluk') return pencereAc('sozluk', {});
  if (act === 'takvim') return pencereAc('takvim', {});
  if (act === 'icsIndir') { await icsIndir(); return toast('Takvim dosyası indirildi'); }
  if (act === 'kopyalaTek') { const ok = await kopyala(b.dataset.txt || ''); return toast(ok ? 'Emir kopyalandı' : 'Kopyalanamadı'); }
  if (act === 'kapananTum') { KAPANAN_TUM = !KAPANAN_TUM; return ciz(); }
  if (act === 'yedekErtele') { store.set('yedekErtele', iso(new Date(parseIso(bugunIso()).getTime() + 14 * 86400000)), true); return ciz(); }
  if (act === 'mutabakat') { const p = pfOku(), V = degerleme(p); return pencereAc('mutabakat', { ay: b.dataset.ay, ppf: V.ppf, altin: V.altin, units: p.cash.gold.units || 0 }); }
  if (act === 'duzenle') { const h = pfOku().holdings.find((x) => x.code === b.dataset.kod); return pencereAc('duzenle', { ...h }); }
  if (act === 'hisseSil') { const p = pfOku(), once = JSON.stringify(p); p.holdings = p.holdings.filter((x) => x.code !== SHEET.veri.code); pencereKapat(); kytKaydet(p, once, 'Hisse kaldırıldı'); return ciz(); }
  if (act === 'yedekAl') return yedekAl();
  if (act === 'yedekYukle') return document.getElementById('yedekDosya').click();
  if (act === 'tavsiyeAc') { store.set('tavsiye', !ayar.tavsiye()); ciz(); return ayarYenile(); }
  if (act === 'gunlukAc') { store.set('gunlukGoster', !ayar.gunluk()); ciz(); return ayarYenile(); }
  if (act === 'zararTamam') { const p = pfOku(); p.zararNotu = null; pfYaz(p); return ciz(); }
  if (act === 'tedbirEkle') {
    const kod = String((document.getElementById('tdKod') || {}).value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const lv = Number((document.getElementById('tdLv') || {}).value), son = (document.getElementById('tdSon') || {}).value || null;
    if (!kod) return mesaj('tdMsg', 'Hisse kodunu yaz.', true);
    store.set('tedbirElle', [...tedbirElle().filter((x) => !(x.code === kod && x.lv === lv)), { code: kod, lv, son }]); ciz(); ayarYenile();
    const d = document.getElementById('tdDetay'); if (d) d.open = true; return;
  }
  if (act === 'tedbirSil') { const l = tedbirElle(); l.splice(Number(b.dataset.i), 1); store.set('tedbirElle', l); ciz(); ayarYenile(); const d = document.getElementById('tdDetay'); if (d) d.open = true; return; }
  if (act === 'tavsiyeTamam') {
    const p = pfOku(); const id = b.dataset.id; p.tips[D.dataDate.slice(0, 7)] = id;
    if (id.startsWith('buyuk:')) p.tips.buyuk = [...(p.tips.buyuk || []), id.slice(6)];
    pfYaz(p); return ciz();
  }
  if (act === 'bolunmeUygula' || act === 'bolunmeYoksay') {
    const p = pfOku(), once = JSON.stringify(p), kod = b.dataset.kod, t = b.dataset.tarih;
    if (act === 'bolunmeUygula') {
      const yeni = sayiOku((document.getElementById('blm_' + kod) || {}).value);
      const h = p.holdings.find((x) => x.code === kod);
      if (!yeni || yeni <= 0 || !h) return toast('Yeni lot sayını yaz');
      bolUygula(p, h, Math.round(yeni), { code: kod, date: t });
    } else p.splitsDone = [...(p.splitsDone || []), kod + '|' + t];
    kytKaydet(p, once, act === 'bolunmeUygula' ? 'Yeni lot yazıldı' : 'Tamam'); return ciz();
  }
  if (act === 'atla') {
    const p = pfOku(), once = JSON.stringify(p); const k = b.dataset.key;
    if (p.ayPlan) { p.ayPlan.skips.push(k.split('|')[1]); uyumIsle(p, [k], bugunIso(), 'atla'); kytKaydet(p, once, `${k.split('|')[1]} atlandı`); }
    return ciz();
  }
  if (act === 'yaptim' || act === 'topluOnay' || act === 'emirKopyala') {
    const p = pfOku(), V = degerleme(p), P = plan(p, V);
    if (act === 'emirKopyala') { const ok = await kopyala(emirMetni(P)); toast(ok ? 'Emir listesi kopyalandı' : 'Kopyalanamadı'); return mesaj('emirMsg', ok ? 'Emir listesi kopyalandı ✓' : 'Kopyalanamadı', !ok); }
    if (act === 'topluOnay') return pencereAc('toplu', { P, satirlar: emirMetni(P).split('\n') });
    const key = b.dataset.key;
    const s = [...P.satis, ...P.azalt].find((x) => x.key === key);
    if (s) return pencereAc('islem', { tur: 'SAT', code: s.code, lot: s.lot, fiyat: s.tf ? s.fiyat : s.limit, limit: s.limit, tf: s.tf, sabitKod: true, azalt: s.tip === 'AZALT', nasil: s.tf ? 'kapanis' : 'limit', sinyal: p.seen[key] || D.dataDate, emir: emirSatiri(s, 'SAT'), fiyat0: s.tf ? s.fiyat : s.limit, lot0: s.lot });
    const a = P.alis.find((x) => x.key === key); if (a) return pencereAc('islem', { tur: 'AL', code: a.code, lot: a.lot, fiyat: a.fiyat, sabitKod: true, emir: emirSatiri(a, 'AL'), fiyat0: a.fiyat, lot0: a.lot });
    if (P.transfer && P.transfer.key === key) return pencereAc('transfer', { ...P.transfer });
  }
  if (act === 'girisYap' && window.BMCloud) { try { await window.BMCloud.giris(); } catch (er) { alert('Giriş yapılamadı: ' + er.message); } return ciz(); }
  if (act === 'cikisYap' && window.BMCloud) { await window.BMCloud.cikis(); return ciz(); }
  if (act === 'bildirimAc' && window.BMCloud) { const m = await window.BMCloud.bildirimAc(); alert(m); return ciz(); }
});
document.addEventListener('change', (e) => {
  if (e.target.id !== 'yedekDosya' || !e.target.files.length) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const v = JSON.parse(r.result);
      if (v.app !== 'bist-momentum' || !v.pf) throw new Error('biçim');
      pencereAc('yedekOnay', { pf: v.pf, ayar: v.ayar || null });
    } catch (err) { mesaj('yedekMsg', 'Bu dosya bir BIST Momentum yedeği değil.', true); }
  };
  r.readAsText(e.target.files[0]);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { if (KUTU_EL) return kutuKapat(); if (SHEET) return pencereKapat(); }
  if (e.key === 'Tab' && KUTU_EL) { const L = [...document.querySelectorAll('#bk button, #bk a[href]')], i = L.indexOf(document.activeElement); if (L.length) { e.preventDefault(); L[(i + (e.shiftKey ? L.length - 1 : 1) + (i < 0 && e.shiftKey ? 1 : 0)) % L.length].focus(); } return; }
  if (e.key === 'Enter' && e.target.matches('.inrow input')) { const btn = e.target.parentElement.querySelector('[data-act="kaydet"]'); if (btn) btn.click(); }
});

(async function basla() {
  if ('serviceWorker' in navigator) {
    const vardi = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((r) => r.update()).catch(() => {});
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (vardi && !window.__yenilendi) { window.__yenilendi = true; location.reload(); } });
  }
  await veriYukle();
  if (document.readyState === 'loading') await new Promise((r) => document.addEventListener('DOMContentLoaded', r, { once: true })); // veri, sayfanın öbür dosyalarından önce inebilir
  ciz(); if (window.BM_HAZIR) window.BM_HAZIR();
  if (window.BMCloud) window.BMCloud.baslat().then(() => ciz()).catch(() => {});
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState === 'visible' && !SHEET) { await veriYukle(); ciz(); }
  });
})();
