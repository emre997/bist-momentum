/* BIST Momentum – uygulama v4
   data.json'u okur, kuralları portföyüne göre TL ve yüzdeyle uygular.
   Portföy telefonda saklanır; Firebase ayarlıysa buluta da yedeklenir. */
'use strict';

const TATILLER = new Set([
  '2026-01-01','2026-03-20','2026-04-23','2026-05-01','2026-05-19','2026-05-27','2026-05-28','2026-05-29',
  '2026-07-15','2026-10-29','2027-01-01','2027-03-09','2027-03-10','2027-03-11','2027-04-23','2027-05-17',
  '2027-05-18','2027-05-19','2027-07-15','2027-08-30','2027-10-29'
]);
const AYLAR = ['Ocak','Şubat','Mart','Nisan','Mayıs','Haziran','Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'];
const AY3 = ['Oca','Şub','Mar','Nis','May','Haz','Tem','Ağu','Eyl','Eki','Kas','Ara'];
const GUNLER = ['Pazar','Pazartesi','Salı','Çarşamba','Perşembe','Cuma','Cumartesi'];
const HISSE_SAYISI = 10, YEDEK = 5;
const TEDBIR_ADI = { 1: 'Açığa satış ve kredili işlem yasağı', 2: 'Brüt takas', 3: 'Emir paketi', 4: 'Tek fiyat', 5: 'İnternet emir yasağı' };
const TEDBIR_KISA = { 1: 'Kredili yasağı', 2: 'Brüt takas', 3: 'Emir paketi', 4: 'Tek fiyat', 5: 'İnternet yasağı' };
/* Testteki (2010–2026, ay sonu işlemli) %10'dan büyük düşüşler: başlangıç ayı, derinlik, zirveye dönüş (ay) */
const DUSUSLER = [{t:'2010-04',d:-12.3,ay:5.8},{t:'2011-08',d:-11.1,ay:7.9},{t:'2013-05',d:-13.3,ay:11.6},{t:'2015-09',d:-10.9,ay:4.5},
  {t:'2016-02',d:-16.1,ay:12.2},{t:'2018-08',d:-20.1,ay:12.9},{t:'2019-09',d:-12.9,ay:2.1},{t:'2020-02',d:-20.0,ay:2.6},
  {t:'2020-10',d:-11.8,ay:1.1},{t:'2021-02',d:-22.3,ay:9.1},{t:'2021-12',d:-19.7,ay:3.7},{t:'2023-01',d:-14.1,ay:5.1},
  {t:'2025-03',d:-14.0,ay:4.0},{t:'2026-08',d:-16.9,ay:null}];
/* 10 yıllık reel (enflasyondan arındırılmış) senaryo bandı, 3 ayda bir: testteki aylık getirilerden 12 aylık bloklarla
   20.000 rastgele yol; temkin için yılda 4 puan düşülmüş. p10 kötü, p50 orta, p90 iyi. */
const BANT = {
  p10: [1.0,0.906,0.89,0.918,0.93,0.939,0.951,0.988,1.01,1.028,1.058,1.099,1.125,1.16,1.19,1.234,1.277,1.314,1.362,1.416,1.464,1.514,1.565,1.631,1.697,1.743,1.811,1.886,1.949,2.018,2.104,2.192,2.273,2.373,2.447,2.558,2.634,2.73,2.832,2.949,3.089],
  p50: [1.0,1.044,1.101,1.156,1.202,1.272,1.351,1.428,1.498,1.582,1.672,1.764,1.847,1.942,2.055,2.17,2.281,2.404,2.528,2.675,2.81,2.953,3.114,3.28,3.453,3.638,3.864,4.077,4.292,4.522,4.783,5.053,5.33,5.607,5.916,6.27,6.56,6.911,7.295,7.72,8.098],
  p90: [1.0,1.235,1.396,1.549,1.735,1.865,2.018,2.179,2.363,2.566,2.771,2.997,3.209,3.465,3.734,3.993,4.281,4.62,4.976,5.318,5.734,6.175,6.593,7.096,7.583,8.115,8.728,9.33,9.967,10.684,11.431,12.276,13.087,14.004,14.955,16.032,17.168,18.382,19.759,20.88,22.327]
};

/* ---------- yardımcılar ---------- */
const $app = document.getElementById('app');
const nf = (d) => new Intl.NumberFormat('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });
const num = (x, d = 0) => (x === null || x === undefined || isNaN(x)) ? '–' : nf(d).format(x);
const tl = (x) => num(x) + ' TL';
const pct = (x, d = 1) => (x === null || x === undefined || isNaN(x)) ? '–' : (x >= 0 ? '+%' : '−%') + nf(d).format(Math.abs(x));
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
const virgul = (x, d = 2) => String(Math.round(x * 10 ** d) / 10 ** d).replace('.', ',');
function trSimdi() { const n = new Date(); return new Date(n.getTime() + (n.getTimezoneOffset() + 180) * 60000); }
const bugunIso = () => iso(trSimdi());
function beklenenVeriTarihi() {
  const n = trSimdi(); const d = new Date(n.getFullYear(), n.getMonth(), n.getDate());
  if (!(isGunu(d) && n.getHours() * 60 + n.getMinutes() >= 19 * 60 + 15)) { do { d.setDate(d.getDate() - 1); } while (!isGunu(d)); }
  return iso(d);
}
function isGunuFarki(a, b) { let n = 0; const d = parseIso(a), son = parseIso(b); while (d < son) { d.setDate(d.getDate() + 1); if (isGunu(d)) n++; } return n; }
function sonrakiIsGunu(s) { const d = parseIso(s); do { d.setDate(d.getDate() + 1); } while (!isGunu(d)); return iso(d); }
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
  cal: '<svg viewBox="0 0 24 24" stroke="#B45309"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  warn: '<svg viewBox="0 0 24 24" stroke="#B45309"><path d="M12 3l9 16H3z"/><path d="M12 10v4M12 17v.5"/></svg>',
  gold: '<svg viewBox="0 0 24 24" stroke="#D8B35A" style="width:26px;height:26px"><path d="M4 18h16l-3-8H7z"/><path d="M9 10l1.5-4h3L15 10"/></svg>',
  ok: '<svg viewBox="0 0 24 24" stroke="#16A34A" style="width:22px;height:22px"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.5 2.5L16 9.5"/></svg>',
  tip: '<svg viewBox="0 0 24 24" stroke="#6B6862" style="width:22px;height:22px"><path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 00-3.5 10.9V16h7v-2.1A6 6 0 0012 3z"/></svg>',
  calm: '<svg viewBox="0 0 24 24" stroke="#6B6862" style="width:22px;height:22px"><path d="M3 12h4l3-7 4 14 3-7h4"/></svg>',
  gear: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/></svg>'
};
const LOGO = '<div class="logo"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 16.5 9.5 11l4 4L20 8"/><path d="M15 8h5v5"/></svg></div>';
/* ---------- terimler sözlüğü: (i) düğmeleri buradan açılır ---------- */
const SOZLUK = {
  ppf: ['PPF', 'Para piyasası fonu. Parayı kısa vadeli faizde tutar. Hisseye yatmayan para burada bekler; hisseler de bu fonu geçebiliyorsa alınır.'],
  mom: ['12 aylık getiri (son ay hariç)', 'Hissenin son 12 aydaki getirisi, en son ay sayılmadan. Son ay, kısa süreli sıçramalar sırayı bozmasın diye dışarıda bırakılır. Liste bu değere göre sıralanır; en güçlü 10 hisse alınır. Teknik adı: 12-1 momentum.'],
  ppfesik: ['PPF eşiği', 'PPF\'nin aynı dönemdeki net getirisi. Bunun altında kalan hisse alınmaz: PPF\'yi geçemeyen bir hisseyi risk alarak tutmanın anlamı yok.'],
  sma200: ['Borsa güçlü mü?', 'BIST100, son 200 iş gününün ortalamasıyla karşılaştırılır. Üstündeyse borsa güçlü sayılır ve hisse alınır. Altındaysa zayıf sayılır: yeni hisse alınmaz, ay sonunda eldeki hisseler de satılır. Teknik adı: 200 günlük ortalama (SMA200).'],
  ema: ['Kısa vadeli trend', 'Hissenin son 9 günlük ortalaması 21 günlük ortalamasının üstündeyse trend yukarı sayılır ve hisse tutulur. Altına inerse trend aşağı dönmüş sayılır ve hisse ertesi gün satılır. Teknik adı: EMA9 / EMA21.'],
  limit: ['Limitli satış', 'Satış, sinyalin ertesi sabahı son kapanışın %0,5 üstüne verilen günlük limit emirle yapılır. Gün içinde dolmazsa 17:50\'de emir iptal edilip piyasa emriyle satılır.'],
  tavan: ['%15 tavan (azaltma)', 'Ay sonunda listede kalan bir hissenin payı portföyün %15\'ini aşmışsa fazlası satılıp %10\'a indirilir. Tek bir hissenin portföyü fazla sallamasını önler.'],
  bosta: ['Boştaki para kuralı', 'Hisseye yatmayan para PPF ya da altın fonunda durur. Her ay sonunda altın fonunun 12 aylık net getirisi (gider ve stopaj düşülmüş) PPF\'ninkiyle karşılaştırılır. Fark 5 puanı aşarsa öndekine geçilir; aşmazsa para yerinde kalır. Ayrıca reel faiz eksiyse para altında durur.'],
  reel: ['Reel faiz', 'PPF\'nin izlediği faiz (TLREF) eksi son 12 aylık enflasyon. Eksiyse TL\'de durmak alım gücü kaybettirir; bu durumda boştaki para, 12 ay kuralına bakılmadan altın fonunda durur. Artıysa karar 12 aylık getiri karşılaştırmasıyla verilir.'],
  tedbir: ['Tedbir', 'Borsa İstanbul\'un aşırı hareketli hisselere koyduğu kısıtlar: brüt takas, emir paketi, tek fiyat gibi. Brüt takas ve daha ağır tedbirdeki hisse yeni alınmaz; elindeyse bu yüzden satılmaz, çıkış kuralı aynen geçerli.'],
  erken: ['Erken giriş', 'Ay sonunda borsa zayıfsa hisse alınmaz. Ay içinde borsa güçlenirse (BIST100 200 günlük ortalamanın üstünde kapanırsa) ertesi gün o günün listesi alınır; ay sonu beklenmez.'],
  uyum: ['Uyum', 'Sistemin söylediği işlerin ne kadarını zamanında yaptığın. Geciken ya da yapılmayan işler oranı düşürür.'],
  sapma: ['Sapma bedeli', 'Senin portföyün ile kuralları birebir uygulayan sanal portföy arasındaki fark, TL olarak. Gecikmelerin ve kural dışı işlemlerin maliyetini gösterir.'],
  golge: ['Sanal portföy', 'Motorun her akşam kuralları birebir uygulayarak tuttuğu hayali portföy. Kendi sonucunu bununla karşılaştırırsın.'],
  stopaj: ['Stopaj', 'Fon kazancından kesilen vergi (şu an %17,5). PPF ve altın fonu karşılaştırılırken iki taraftan da düşülür. Hisse senedi kazancında stopaj yoktur.'],
  tlref: ['TLREF', 'Türk Lirası gecelik referans faizi. Para piyasası fonları bu faizi yakından izlediği için PPF\'nin günlük getirisi bundan hesaplanır.'],
  valor: ['Valör', 'Satılan fonun parasının hesaba geçme süresi. Aracı kurumda fonun sayfasında yazar; alım yapacağın an para hesapta olmalı.'],
  kydahil: ['Masraf ve kira', 'Kıyas ekranında her varlık için tek hesap var: o gün satsan eline ne geçerdi? Bunun için her varlıktan kendi alım satım masrafı düşülür (konutta tapu harcı ve komisyon). Konuta kira da eklenir, çünkü PPF\'nin faizi sayılırken evin kirasını saymamak haksız olur; evde kendin otursan da kira ödemezsin. Masraf ve kira oranları tahminidir, Kıyas → Evim bölümünden değiştirebilirsin.'],
  ppffark: ['PPF ile kıyas', 'Hisse aldığın günden bugüne (ya da sattığın güne) kadar aynı para PPF\'de dursaydı ne kazandıracağı. Fark artıysa hisse PPF\'den fazla kazandırmış demektir.']
};
const ib = (k) => SOZLUK[k] ? `<button class="ib" data-act="bilgi" data-k="${k}" aria-label="${esc(SOZLUK[k][0])} nedir?"></button>` : '';
const puan = (x) => (x === null || x === undefined || isNaN(x)) ? '–' : `${x >= 0 ? '+' : '−'}${nf(1).format(Math.abs(x))} puan`;
function toast(metin) {
  let t = document.getElementById('toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.textContent = metin; t.style.display = 'block';
  clearTimeout(toast.z); toast.z = setTimeout(() => { t.style.display = 'none'; }, 1800);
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
const katla = (id, baslik, ozet, icerik, acik = false) => `<details class="card kat" data-kat="${id}"${(ACIK[id] !== undefined ? ACIK[id] : acik) ? ' open' : ''}><summary><span class="ct">${baslik}</span><small>${ozet || ''}</small></summary><div class="kat-ic">${icerik}</div></details>`;
const nasil = (id, icerik, baslik = 'Nasıl okunur?') => `<details class="ky-nasil" data-kat="n_${id}"${ACIK['n_' + id] ? ' open' : ''}><summary>${baslik}</summary><div class="note">${icerik}</div></details>`;
const kzTl = (x) => Math.abs(x) < 0.5 ? '0 TL' : (x >= 0 ? '+' : '−') + tl(Math.abs(x)), kzSinif = (x) => Math.abs(x) < 0.5 ? '' : x >= 0 ? 'up' : 'dn';
const head = (b, a, sag = '') => `<div class="head"><div style="min-width:0"><div class="subt">${a}</div><h1>${b}</h1></div>${sag}</div>`;
const kaydetSatiri = (id, deger, ph, etiket, mod = 'decimal') => `<label class="f">${etiket}<div class="inrow"><input class="in" id="${id}" inputmode="${mod}" placeholder="${ph}" value="${deger}"><button class="btn sm" data-act="kaydet" data-id="${id}">Kaydet</button></div><span class="okmsg" id="${id}Msg"></span></label>`;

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
    if (r.ok) { GECMIS = await r.json(); store.set('gecmisKopya', GECMIS, true); if (!vardi && window.BM_CIZ) window.BM_CIZ(); }
  } catch (e) { /* çevrimdışı: varsa son kopya kullanılır */ }
  return GECMIS;
}
gecmisYukle();
const cfg = (k, def) => (D && D.config && D.config[k] !== undefined && D.config[k] !== null) ? D.config[k] : def;
const islemGunu = () => (D && D.execDate) || sonrakiIsGunu(D.dataDate);

/* ---------- gece modu ---------- */
function temaUygula() {
  const t = ayar.tema();
  const koyu = t === 'koyu' || (t !== 'acik' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.tema = koyu ? 'koyu' : 'acik';
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = koyu ? '#0B0B0C' : '#E7E4DE';
}
try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', temaUygula); } catch (e) { /* eski tarayıcı */ }
const TEMA_AD = { oto: 'OTOMATİK', acik: 'AÇIK', koyu: 'KOYU' };

/* ---------- ayarlar ---------- */
const ayar = {
  kom: () => store.get('kom', 0.2) / 100,
  ppfAd: () => store.get('ppfAd', cfg('ppfCode', 'ZP8')),
  altinAd: () => store.get('altinAd', (cfg('goldCodes', ['ZGOLD']))[0] || 'ZGOLD'),
  stopaj: () => cfg('stopajPct', 17.5) / 100,
  ucret: () => (cfg('ppfFeePct', 1) + cfg('ppfSpreadPct', 7)) / 100,
  altinStopaj: () => store.get('altinStopaj', cfg('goldStopajPct', 17.5)),
  tavsiye: () => store.get('tavsiye', true),
  tema: () => store.get('tema', 'oto'),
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
  const son = t.son ? ` · ${kisaTarih(t.son)}'a kadar` : '';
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
  if (P.ret12 === null || net === null) return { ay, onceki, secim: reelAltin ? 'ALTIN' : null, goreli: null, reel, net, ppf: null, fark: null, pay };
  const ppf = P.ret12 * 100, fark = net - ppf;
  let goreli = oncekiGoreli;
  if (oncekiGoreli === 'PPF' && fark > pay) goreli = 'ALTIN';
  else if (oncekiGoreli === 'ALTIN' && fark < -pay) goreli = 'PPF';
  const secim = reelAltin ? 'ALTIN' : goreli;
  return { ay, onceki, secim, goreli, reel, net, ppf, fark, pay };
}
function bostaNeden(B) {
  if (!B) return '';
  if (B.reel && B.reel.on) return `reel faiz eksi (${puan(B.reel.real)}): faiz enflasyonun altında, para altında durur`;
  if (B.fark === null) return '';
  const f = nf(1).format(Math.abs(B.fark));
  if (B.secim === 'ALTIN') return B.fark >= 0 ? `altın fonu 12 ayda PPF'yi ${f} puan geçiyor` : `altın ${f} puan geride ama fark ${virgul(B.pay, 0)} puanı aşmadı`;
  return B.fark <= 0 ? `PPF 12 ayda altın fonunu ${f} puan geçiyor` : `altın ${f} puan önde ama fark ${virgul(B.pay, 0)} puanı aşmadı`;
}
const altinSecimi = () => bostaDurum(pfOku()).secim;
const altinPayi = () => { const s = altinSecimi(); return s === null ? null : s === 'ALTIN' ? 100 : 0; };
const payYazi = (s) => s === null ? 'PPF getirisini gir' : s === 'ALTIN' ? 'Altın fonu' : 'PPF';
function bostaEylem(b) {
  if (!b || b.secim === null) return '';
  if (b.secim === b.onceki) return b.secim === 'ALTIN' ? 'ALTINDA KAL' : 'PPF\'DE KAL';
  return b.secim === 'ALTIN' ? 'ALTINA GEÇ' : 'PPF\'YE GEÇ';
}
function bostaKisa(b) {
  if (!b || b.secim === null) return '';
  if (b.secim === b.onceki) return b.secim === 'ALTIN' ? 'Altında kal' : 'PPF\'de kal';
  return b.secim === 'ALTIN' ? 'Altına geç' : 'PPF\'ye geç';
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
function bosPf() { return { v: 4, holdings: [], cash: { ppf: { tl: 0, date: null }, gold: { units: 0, tl: 0, gram: null } }, trades: [], flows: [], snaps: {}, plans: {}, seen: {}, ayPlan: null, splitsDone: [], mutabakat: {}, tips: {}, bosta: {}, uyum: {}, zararNotu: null }; }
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
function ppfDeger(c) {
  if (!c.tl) return 0;
  const gun = c.date ? Math.max(0, (parseIso(D.dataDate) - parseIso(c.date)) / 86400000) : 0;
  return c.tl * Math.pow(1 + ppfGunlukNet(), gun);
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
    const s = D.stocks[h.code] || null;
    const fiyat = s ? s.p : h.cost;
    const deger = h.lot * fiyat, maliyet = h.lot * h.cost;
    return { ...h, s, fiyat, deger, kz: deger - maliyet, kzPct: maliyet ? (deger / maliyet - 1) * 100 : null };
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
function bosParayaEkle(p, tutar, pay) { ppfSabitle(p); if (pay === 100) altinEkle(p, tutar); else p.cash.ppf.tl += tutar; }
function bosParadanDus(p, tutar) {
  ppfSabitle(p);
  const x = Math.min(tutar, p.cash.ppf.tl); p.cash.ppf.tl -= x; tutar -= x;
  if (tutar > 0) altinCikar(p, tutar);
}

/* ---------- ay sonu / erken giriş planı ---------- */
const adayKaydi = (x) => ({ code: x.code, rank: x.fRank, price: x.price });
function ayPlani(p, V) {
  const K = D.decision.date;
  let ap = p.ayPlan && p.ayPlan.date === K ? p.ayPlan : null;
  // Plan, kullanıcı ilk işlemini kaydedince kilitlenir; o güne kadar motorun yeni verisiyle yeniden hesaplanır.
  const canli = !(ap && ap.kilit) && (D.decision.isToday || (!ap && isGunuFarki(K, D.dataDate) <= 2));
  const esikNow = ppfDurum().thr;
  const elde = V.hisseler.map((h) => h.code);
  if (ap && !canli && ap.ok && ap.thr !== esikNow && isGunuFarki(K, D.dataDate) <= 5) {
    ap.cands = etkinAdaylar(elde).slice(0, HISSE_SAYISI + YEDEK + ap.skips.length).map(adayKaydi);
    ap.thr = esikNow; p.ayPlan = ap; pfYaz(p, true);
  }
  if (!canli || V.toplam <= 0) return ap;
  const ok = D.decision.marketOk;
  const skips = ap ? ap.skips : [], trDone = ap ? ap.trDone : false;
  const A = etkinAdaylar(elde);
  const liste = ok ? A.filter((x) => !skips.includes(x.code)).slice(0, HISSE_SAYISI) : [];
  const listeKod = liste.map((x) => x.code);
  const kom = ayar.kom();
  const haric = [...new Set([...(ap ? ap.haric : []), ...elde])];
  const cands = ok ? A.slice(0, HISSE_SAYISI + YEDEK + skips.length).map(adayKaydi) : [];
  const erken = D.decision.kind === 'erken';
  const kalan = elde.filter((c) => listeKod.includes(c));
  const slot = ok ? HISSE_SAYISI - (erken ? elde.length : kalan.length) : 0;
  const nb = Math.min(Math.max(slot, 0), cands.filter((c) => !haric.includes(c.code) && !skips.includes(c.code)).length);
  const satilacak = erken ? [] : V.hisseler.filter((h) => !listeKod.includes(h.code) || (h.s && h.s.x));
  // %15 tavan: listede kalan ve payı %15'i aşan hisse %10'a indirilir
  const azalt = [];
  if (ok && !erken) for (const h of V.hisseler) {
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
         sat: erken ? [] : elde.filter((c) => !listeKod.includes(c)), azalt, skips, trDone };
  p.ayPlan = ap; pfYaz(p, true);
  return ap;
}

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
    if (h.eksik) { tut.push(h); continue; }
    if (s && s.x) neden = 'Kısa vadeli trend aşağı döndü';
    else if (ap && ap.sat.includes(h.code)) neden = ap.ok ? 'Ay sonu listesinde yok' : 'Borsa zayıf';
    if (neden) satis.push(satisSatiri(h, neden, hedefYeri));
    else tut.push(h);
  }
  if (ap && ap.azalt) for (const a of ap.azalt) {
    const h = V.hisseler.find((x) => x.code === a.code);
    if (!h || h.eksik || satis.some((x) => x.code === a.code)) continue;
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
  if (pay !== null && Math.abs(fark) > esik && (ayIcinde || Math.abs(fark) > Math.max(esik, bosSonra * 0.25)))
    transfer = { key: `TR|${pay}`, yon: fark > 0 ? 'altina' : 'ppfye', tutar: Math.abs(fark), altinHedef, ppfHedef };
  return { ap, satis, azalt, alis, tut, transfer, bosSlot, pay, ppfBekle, hedef: { hisse: hisseSonra, altin: altinHedef, ppf: ppfHedef, toplam: V.toplam, n: tut.length + alis.length } };
}

/* ---------- v6.2: karar yolu, tetikleyici seviyeler, süreç karnesi, haftalık değişim, filtre-kapalı geçmişi ---------- */
const sgn = (x, d = 1) => (x === null || x === undefined || isNaN(x) ? '–' : (x >= 0 ? '+' : '−') + nf(d).format(Math.abs(x)));
const buyukHarf = (m) => m ? m.charAt(0).toLocaleUpperCase('tr-TR') + m.slice(1) : '';
function ozetPano(P, V, B, kalan, eski, ust, bitti) { // ekranın tepesi: ne yapılacak (başlık) + borsa, boştaki para, sıradaki karar
  const ne = buyukHarf(neZaman().toLocaleLowerCase('tr-TR')), kod = (a, f) => `${a.length <= 2 ? a.map((x) => x.code).join(' ve ') : `${a.length} hisse`} ${f}`;
  const is = [];
  if (P.satis.length) is.push(kod(P.satis, 'satılacak'));
  if (P.azalt.length) is.push(kod(P.azalt, 'azaltılacak'));
  if (P.alis.length) is.push(kod(P.alis, 'alınacak'));
  if (P.transfer) is.push(`boştaki para ${P.transfer.yon === 'altina' ? 'altın fonuna' : 'PPF\'ye'} geçecek`);
  const bas = kalan.length ? `${ne} ${is.join(', ')}` : bitti ? 'İşler tamam' : P.tut.length ? `İşlem yok, ${P.tut.length} hisseyi tutuyoruz` : 'İşlem yok, bekliyoruz';
  const M = D.market, gun = D.nextMonthEnd ? Math.max(isGunuFarki(bugunIso(), D.nextMonthEnd), 0) : null;
  const hucre = (act, ek, ad, deger, alt, renk) => `<button data-act="${act}"${ek}><span>${ad}</span><b>${renk ? `<i style="background:${renk}"></i>` : ''}${deger}</b><small>${alt}</small></button>`;
  const not = eski ? `${kisaTarih(D.dataDate)} verisine göre` : ust;
  return `<section class="ozet" id="ozet" aria-label="Bugünün özeti">${not ? `<div class="oz-u">${not}</div>` : ''}<h2 class="oz-b">${bas}</h2>
    <div class="oz-h">${hucre('yolGit', ' data-k="yol1"', 'Borsa', M.ok ? 'Güçlü' : 'Zayıf', M.ok ? 'alım açık' : 'yeni alım yok', M.ok ? 'var(--up)' : 'var(--amber)')}${B.secim === null ? hucre('yolGit', ' data-k="yol3"', 'Boştaki para', 'Eksik', 'getiriyi gir', 'var(--amber)')
    : hucre('yolGit', ' data-k="yol3"', 'Boştaki para', B.secim === 'ALTIN' ? 'Altın fonu' : 'PPF', P.transfer ? 'geçiş bekliyor' : tl(V.bos), B.secim === 'ALTIN' ? 'var(--gold)' : 'var(--txt)')}${gun === null ? '' : hucre('takvim', '', 'Sıradaki karar', kisaTarih(D.nextMonthEnd), gun === 0 ? 'bu akşam' : `${gun} iş günü sonra`)}</div></section>`;
}
const yolAdim = (id, no, soru, cevap, renk, ek, ic) => `<details class="yol" data-kat="${id}"${ACIK[id] ? ' open' : ''}><summary><i>${no}</i><span class="yol-m"><span class="yol-s">${soru}</span><span class="yol-c"><b class="${renk}">${cevap}</b> ${ek}</span></span></summary><div class="yol-ic">${ic}</div></details>`;
const kuralNeden = (kural, neden) => `<div class="yol-k"><b>Kural</b> ${kural}</div><div class="yol-k"><b>Neden var?</b> ${neden}</div>`;
function kararYolu(P, V, B) { // sistemin sırayla sorduğu sorular, bugünkü cevapları ve cevabı değiştirecek seviyeler
  const M = D.market, G = D.gold || {}, T = G.trigger, R = B.reel, A = [], S = GECMIS && GECMIS.rejim && GECMIS.rejim.sum;
  const altin = B.secim === 'ALTIN', kararG = D.nextMonthEnd ? kisaTarih(D.nextMonthEnd) : 'Ay sonu';
  // 1) borsa
  const bekleyen = P.alis.length && !M.ok && P.ap ? ` Bekleyen alımlar ${kisaTarih(P.ap.date)} kararından.` : '';
  A.push(yolAdim('yol1', A.length + 1, 'Borsa güçlü mü?', M.ok ? 'Evet.' : 'Hayır.', M.ok ? 'up' : 'am', (M.ok ? 'Hisse alımı açık.' : 'Yeni hisse alınmaz.') + bekleyen,
    piyasaOlcer() + kuralNeden('BIST100 son 200 iş gününün ortalamasının üstündeyse borsa güçlü sayılır ve hisse alınır. Altındaysa yeni hisse alınmaz, ay sonunda eldekiler de satılır. Ay içinde güçlenirse ay sonu beklenmez, ertesi gün alım yapılır.',
      `Geniş düşüşlerde güçlü hisseler de düşer; kural parayı o dönemlerde dışarıda tutar. Bedeli, dönüşün ilk kısmını kaçırmaktır.${S ? ` 2010'dan beri ${S.n} zayıf dönem oldu, ortanca ${virgul(S.ayMed, 1)} ay sürdü.` : ''}`) + '<a class="lnk" href="#liste/nabiz">Piyasa nabzını gör</a>'));
  // 2) hangi hisseler: yalnız alım açıkken ya da alım beklerken sorulur
  if (M.ok || P.alis.length) A.push(yolAdim('yol2', A.length + 1, 'Hangi hisseler?', P.alis.length ? `${P.alis.length} hisse alınacak.` : `En güçlü ${HISSE_SAYISI}.`, 'up', P.alis.length ? P.alis.map((x) => x.code).join(', ') : 'Karar gününün listesinden alınır.',
    kuralNeden(`Son 12 ayda (son ay hariç) en çok kazandıran ve PPF'yi geçen ${HISSE_SAYISI} hisse alınır, her birine portföyün %10'u ayrılır.${ib('mom')}`, 'Güçlü giden hisseler bir süre daha güçlü gitme eğiliminde. Sistemin kazancı bu eğilimden gelir; tek tek hisselerde yanılabilir, bu yüzden para bölünür.') + '<a class="lnk" href="#liste">Listeyi gör</a>'));
  // 3) boştaki para
  A.push(B.secim === null ? yolAdim('yol3', A.length + 1, 'Boştaki para nerede dursun?', 'PPF getirisi eksik.', 'am', 'Altın sekmesinden gir.', `<a class="lnk" href="#altin">Altın sekmesine git</a>`)
    : yolAdim('yol3', A.length + 1, 'Boştaki para nerede dursun?', altin ? 'Altın fonunda.' : 'PPF\'de.', altin ? 'al' : '', `${P.transfer ? 'Geçiş bekliyor. ' : ''}${buyukHarf(bostaNeden(B))}${bostaNeden(B) ? '.' : ''}`,
      bostaOlcer(B) + kuralNeden(`Ay sonunda altın fonunun ve PPF'nin 12 aylık net getirisi karşılaştırılır. Fark ${virgul(B.pay, 0)} puanı aşarsa öndekine geçilir. Faiz enflasyonun altındaysa karşılaştırmaya bakılmaz, para altında durur.${ib('bosta')}`,
        `Hisse almadığın dönemde de para erimesin diye. ${virgul(B.pay, 0)} puan şartı, her küçük dalgada gidip gelmeyi önler.`) + '<a class="lnk" href="#altin">Altın ve PPF ekranını gör</a>'));
  // 4) eldeki hisseler
  if (V.hisseler.length) {
    const zayif = P.satis.filter((x) => x.neden.startsWith('Kısa vadeli')), diger = P.satis.filter((x) => !zayif.includes(x)), veriYok = P.tut.filter((x) => !x.s), tut = P.tut.filter((x) => x.s);
    const ek = [zayif.length ? `<b>${zayif.map((x) => x.code).join(', ')}</b> satılacak.` : '', diger.length ? `Ay sonu kararıyla <b>${diger.map((x) => x.code).join(', ')}</b> satılacak.` : '', tut.length ? `${zayif.length || diger.length ? 'Tutulan: ' : 'Hepsini tut: '}${tut.map((x) => x.code).join(', ')}.` : '', veriYok.length ? `Verisi yok: ${veriYok.map((x) => x.code).join(', ')}.` : ''].filter(Boolean).join(' ');
    A.push(yolAdim('yol4', A.length + 1, 'Elindeki hisselerden zayıflayan var mı?', zayif.length ? 'Evet.' : 'Hayır.', zayif.length ? 'dn' : 'up', ek,
      kuralNeden(`Her akşam her hissenin kısa vadeli trendine bakılır. Aşağı dönen hisse, kârda da olsa zararda da olsa ertesi gün satılır.${ib('ema')}`, 'Kaybı küçükken kesmek, kazananı taşımak için. Testte işlemlerin yaklaşık %45\'i kârla kapandı, ama ortalama kazanç ortalama kaybın 3 katıydı.') + '<a class="lnk" href="#portfoy">Hisselerimi gör</a>'));
  }
  // ne olursa ne değişir
  const Q = [], uzak = (x) => `%${nf(1).format(Math.abs(x))}`;
  if (!M.ok) {
    Q.push([`BIST100 ${num(M.sma200)} üstünde kapanırsa`, `şimdi ${num(M.xu100)}, ${uzak((M.sma200 / M.xu100 - 1) * 100)} yükselmeli`, 'Hisse alımı açılır']);
    if (P.tut.length) Q.push([`${kararG} günü borsa hâlâ zayıfsa`, 'ay sonu kapanışına bakılır', `Kalan ${P.tut.length} hisse de satılır`]);
  } else Q.push([`${kararG} günü BIST100 ≈ ${num(M.sma200)} altındaysa`, `şimdi ${num(M.xu100)}, ${uzak(M.diffPct)} üstünde`, P.tut.length || P.alis.length ? 'Bütün hisseler satılır' : 'Yeni hisse alınmaz']);
  if (B.secim !== null && T && !(R && R.on)) Q.push(T.side === 'giris'
    ? [`${kisaTarih(T.date)} günü gram altın ≈ ${num(T.need)} TL üstündeyse`, `şimdi ${num(G.today.gram)}, %${nf(0).format(Math.abs(T.pct))} yükselmeli`, 'Para altına geçer']
    : [`${kisaTarih(T.date)} günü gram altın ≈ ${num(T.need)} TL altındaysa`, `şimdi ${num(G.today.gram)}`, 'Para PPF\'ye döner']);
  if (R && R.rate !== undefined && R.infl12 !== undefined) {
    const alt = `faiz %${virgul(R.rate, 1)}, enflasyon %${virgul(R.infl12, 1)}`;
    if (R.on) Q.push(['Ay sonunda faiz enflasyonun üstüne çıkarsa', alt, '12 aylık karşılaştırmaya dönülür']);
    else if (!altin) Q.push(['Ay sonunda faiz enflasyonun altına inerse', alt, 'Para altına geçer']);
  }
  return `<div class="card" id="yol"><span class="ct">Karar nasıl verildi?</span>${A.join('')}
    <details class="yol-d" data-kat="degisir"${ACIK.degisir ? ' open' : ''}><summary>Ne olursa ne değişir?</summary>${Q.map((q) => `<div class="yol-q"><span>${q[0]}<em>${q[1]}</em></span><b>${q[2]}</b></div>`).join('')}<div class="note" style="margin-top:6px">${T && B.secim !== null && !(R && R.on) ? 'Altın seviyesi, PPF getirisi böyle giderse geçerli. ' : ''}Bunlar kuralların hesabıdır; tahmin ya da yatırım tavsiyesi değildir.</div></details></div>`;
}
/* Karnem: üç soru tek yerde. 1) kazandırıyor mu 2) kurala uyuyor muyum 3) yıl özeti ve 10 yıllık yol */
function karneSurec(p, V) {
  const u = uyumOzet(p), dd = dususDurumu(p), s = sapmaBedeli(p, V), derin = dd && dd.dd < -28;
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
    ${u.n ? sat(`Kurala uyum (son 12 ay)${ib('uyum')}`, `${yuzde(u.oran)} · ${u.ok}/${u.n}`) : ''}
    ${u.n && (u.gec || u.kacti) ? sat('Geç yapılan · yapılmayan', `${u.gec} · ${u.kacti}${u.sonKotu ? ` <span class="small muted">(son ${kisaTarih(u.sonKotu)})</span>` : ''}`, 'dn') : ''}
    ${dd ? sat('Portföy zirveden', aralikYazi(dd.dd)) : ''}
    ${s ? sat(`Sapma bedeli${ib('sapma')}`, az ? '0 TL' : (s.tl >= 0 ? '+' : '−') + tl(Math.abs(s.tl)), az ? '' : s.tl >= 0 ? 'up' : 'dn') : ''}${sistem}` };
}
function karneSatiri(p, V) { // Bugün ekranı: tek satır, dokununca Karnem açılır
  if (!Object.keys(p.snaps).length) return '';
  const r = reelKazanc(p), u = uyumOzet(p), ayni = r && Math.abs(r.fark) < Math.max(1, r.dursa * 0.003);
  const oz = [r ? (ayni ? 'PPF ile aynı' : `PPF'ye göre <span class="${kzSinif(r.fark)}">${kzTl(r.fark)}</span>`) : 'ay sonunda başlar', u.n ? `uyum ${yuzde(u.oran)}` : ''].filter(Boolean).join(' · ');
  return `<button class="card kr-git" data-act="karne"><span class="ct">Karnem</span><small>${oz}</small></button>`;
}
function rejimKarti() {
  const R = GECMIS && GECMIS.rejim; if (!R || !R.sum) return '';
  const S = R.sum, N = R.now, kapali = !D.market.ok;
  const ayYil = (isoD) => `${AY3[Number(isoD.slice(5, 7)) - 1]} ’${isoD.slice(2, 4)}`, sg0 = (x) => (x === null || x === undefined ? '–' : sgn(x, 0));
  const simdi = kapali && N ? `Borsa ${ayYil(N.start)} tarihinden beri zayıf; endeks o günden en fazla %${nf(0).format(Math.abs(N.dd))} düştü.` : kapali ? 'Borsa şu an zayıf.' : 'Borsa şu an güçlü: hisse alımı açık.';
  const satir = (e) => `<div class="gtr" style="grid-template-columns:54px repeat(4,1fr)"><span>${ayYil(e.start)}</span><span>${virgul(e.ay, 1)} ay</span><span class="dn">${sg0(e.dd)}</span><b class="${(e.r6 || 0) >= 0 ? 'up' : 'dn'}">${sg0(e.r6)}</b><b class="${(e.r12 || 0) >= 0 ? 'up' : 'dn'}">${sg0(e.r12)}</b></div>`;
  return katla('rejim', 'Borsa zayıfken ne oluyor?', `${S.n} dönem`, `
    <div class="small" style="line-height:1.5"><b>${simdi}</b> Bu dönemlerde sistem hisse almaz; para PPF ya da altın fonunda bekler.</div>
    <div class="small sub" style="line-height:1.5;margin-top:8px">2010'dan beri ${S.n} zayıf dönem oldu, ortanca ${virgul(S.ayMed, 1)} ay (${virgul(S.ayMin, 1)} ile ${virgul(S.ayMax, 1)} arası); ${S.uzun} tanesi 6 aydan uzun sürdü. Borsa yeniden güçlendikten 12 ay sonra BIST100 ortanca <b style="color:var(--txt)">${sg0(S.r12Med)}%</b> (${sg0(S.r12Min)}% ile ${sg0(S.r12Max)}% arası).</div>
    <div class="gtab" style="margin-top:10px"><div class="gth" style="grid-template-columns:54px repeat(4,1fr)"><span>dönem</span><span>süre</span><span>düşüş</span><span>6 ay</span><span>12 ay</span></div>${R.eps.map(satir).join('')}</div>
    <div class="note" style="margin-top:8px">Düşüş: dönemin ilk gününden en kötü seviyeye. 6 ve 12 ay: borsa yeniden güçlendikten sonra BIST100'ün TL getirisi (nominal; enflasyon dahil, sistemin getirisi değil). Son 6 tamamlanmış dönem gösterildi. Geçmiş tekrar etmeyebilir. Yatırım tavsiyesi değildir.</div>`);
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
  return `⚠ Emir, hissenin ortalama günlük işlem hacminin %${virgul(l.oran, 1)}'i. ${l.seviye === 2 ? 'Yüksek: emri parçalara bölüp limitle ver, fiyatı kaydırabilir.' : 'Biraz yüksek: tek emirde fiyat kayabilir, limitle ver.'}`;
}
const refFiyat = (code, tarih) => (D.stocks && D.stocks[code] && tarih === D.dataDate ? D.stocks[code].p : undefined);
function dolumKarti(p) {
  const T = p.trades.filter((t) => (t.side === 'AL' || t.side === 'SAT') && t.ref && t.price && t.amount);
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
    <div class="note">Artı fark senin aleyhine. Kapanış, işlemi kaydettiğin günün kapanışıdır; yalnız o gün kaydedilen işlemler sayılır. Gerçek maliyet modeldekinden düşükse Ayarlar'daki maliyeti düşürebilirsin; yüksekse sebebi genelde kayma ya da geç emirdir.</div>`);
}
function cikisKriteri() {
  const bas = D.shadow && D.shadow.start; if (!bas) return '';
  const [y, m] = bas.split('-').map(Number), mm = m + 18, yy = y + Math.floor((mm - 1) / 12), ay = ((mm - 1) % 12) + 1;
  const son = `${yy}-${String(ay).padStart(2, '0')}-${String(new Date(yy, ay, 0).getDate()).padStart(2, '0')}`;
  const kalan = Math.max(0, Math.round(isGunuFarki(bugunIso(), son) / 21));
  return katla('cikis', 'Çıkış kriteri', trTarih(son), `<div class="note">Baştan yazıldı. Değerlendirme günü: <b>${trTarih(son)}</b>${kalan ? ` (yaklaşık ${kalan} ay sonra)` : ''}. O gün sistemin sanal portföyünün başlangıçtan beri net getirisi PPF'nin net getirisinin <b>altındaysa</b> sistemi bırakıp PPF'ye geçmek kuraldır; üstündeyse devam edilir. Arada kötü bir ay ya da düşüş çıkış sebebi sayılmaz, tek ölçü o gündür. Amaç, kötü dönemde duygusal karar vermemek. Yatırım tavsiyesi değildir.</div>`);
}

/* ---------- işlem kaydı ---------- */
function islemKaydet(p, { tur, code, lot, fiyat, tarih, tutar, nasil, azalt }) {
  const kom = ayar.kom();
  if (p.ayPlan && tarih >= p.ayPlan.date) p.ayPlan.kilit = true;
  if (tur === 'AL') {
    const tut = lot * fiyat, masraf = tut * kom;
    const h = p.holdings.find((x) => x.code === code);
    if (h && !h.eksik) { const l = h.lot + lot; h.cost = (h.lot * h.cost + tut + masraf) / l; h.lot = l; }
    else if (h) { h.lot = lot; h.cost = (tut + masraf) / lot; h.date = tarih; delete h.eksik; }
    else p.holdings.push({ code, lot, cost: (tut + masraf) / lot, date: tarih });
    bosParadanDus(p, tut + masraf);
    p.trades.unshift({ date: tarih, code, side: 'AL', lot, price: fiyat, amount: tut, fee: masraf, ref: refFiyat(code, tarih) });
    uyumIsle(p, ['AL|' + code], tarih);
  } else if (tur === 'SAT') {
    const h = p.holdings.find((x) => x.code === code); if (!h) return;
    lot = Math.min(lot, h.lot);
    const tut = lot * fiyat, masraf = tut * kom, kz = tut - masraf - lot * h.cost;
    h.lot -= lot; if (h.lot <= 0) p.holdings = p.holdings.filter((x) => x !== h);
    bosParayaEkle(p, tut - masraf, altinPayi() ?? 0);
    const t = { date: tarih, code, side: 'SAT', lot, price: fiyat, amount: tut, fee: masraf, pl: kz, cost: h.cost, buyDate: h.date || null, ref: refFiyat(code, tarih) };
    if (nasil) t.how = nasil;
    if (azalt) t.azalt = true;
    p.trades.unshift(t);
    uyumIsle(p, ['SAT|' + code, 'AZALT|' + code], tarih);
    if (kz < 0 && !azalt) p.zararNotu = { date: tarih, code, pct: kz / (tut - masraf - kz) * 100 };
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
  const t0 = parseIso(g[0]).getTime(), t1 = parseIso(g[g.length - 1]).getTime() || t0 + 1;
  const tum = A.concat(B), mn = Math.min(...tum), mx = Math.max(...tum), pay = Math.max((mx - mn) * 0.15, 0.05);
  const X = (d) => ((parseIso(d).getTime() - t0) / Math.max(t1 - t0, 1) * 300).toFixed(1);
  const Y = (v) => (52 - (v - (mn - pay)) / ((mx + pay) - (mn - pay)) * 48).toFixed(1);
  const hat = (S) => S.map((v, i) => X(g[i]) + ',' + Y(v)).join(' ');
  const gun = Math.round((t1 - t0) / 86400000);
  return `<div class="spark"><svg viewBox="0 0 300 56" preserveAspectRatio="none" role="img" aria-label="Son ${gun} gün: portföy ve PPF"><polyline points="${hat(B)}" fill="none" stroke="#8C8880" stroke-width="1.6" stroke-dasharray="4 4" vector-effect="non-scaling-stroke"/><polyline points="${hat(A)}" fill="none" stroke="#F6F5F2" stroke-width="2.4" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>
    <div class="sl"><span>Son ${gun} gün</span><span>Sen <b>${pct(A[A.length - 1] - 100)}</b> · PPF <b>${pct(B[B.length - 1] - 100)}</b></span></div></div>`;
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
const DUSUS_OZET = () => { const o = GECMIS && GECMIS.dusus_ozet, k = GECMIS && GECMIS.mdd_k; return o ? `Testte sistem yılda ortalama ${virgul(o.yilda, 1)} kez %10'dan büyük düşüş yaşadı; bunların yarısı %${nf(0).format(Math.abs(o.medyan_derinlik))}'ten derindi. Ay sonu kuralında en derini %${nf(0).format(Math.abs(o.en_derin))}, karar günü farklı olsaydı %${nf(0).format(Math.abs(k.en_kotu))}'ya kadar çıkıyordu.` : 'Testte sistem yılda ortalama 1 kez %10\'dan büyük düşüş yaşadı; bunların yarısı %14\'ten derindi, en derini %26 oldu.'; };
function dususKarti(dd, p, V) {
  const derin = DUSUSLER.filter((x) => x.d <= dd).length, n = DUSUSLER.length;
  const u = uyumOzet(p);
  return `<div class="card calm"><div style="display:flex;gap:10px;align-items:flex-start">${ICON.calm}<div style="flex:1">
    <span class="ct">Düşüş modu: sakin ol</span>
    <div style="font-weight:800;font-size:17px;margin-top:4px">Portföy zirvesinden ${yuzde1(dd)} aşağıda</div>
    <div class="small sub" style="line-height:1.55;margin-top:6px">${DUSUS_OZET()}
    ${derin ? `Testteki ${n} büyük düşüşün ${derin} tanesi bundan derindi.` : 'Bu düşüş testtekilerin hepsinden derin; yine de kurallar 10 yıllık simülasyonlarda %39\'a kadar düşüşü olası gösteriyor.'}
    Dipten toparlanma genelde 3 ay, zirveye dönüş ortalama 5 ay sürdü. <b style="color:var(--txt)">−%28'e kadar düşüş normal, sistem bozulmadı.</b> Yapılacak tek şey listeyi uygulamak.</div>
    ${u.n ? `<div class="small muted" style="margin-top:6px">Disiplin: uyum ${yuzde(u.oran)}${u.ay >= 1 && !u.gec && !u.kacti ? ` · ${u.ay} aydır kesintisiz` : ''}</div>` : ''}</div></div></div>`;
}

/* ---------- getiri hesapları (telefondaki günlük kayıtlardan) ---------- */
function anlikKaydet(p, V) {
  const f = p.flows.reduce((a, x) => a + x.amount, 0);
  if (V.toplam > 0) { const g = D.gold && D.gold.today && D.gold.today.gram; p.snaps[D.dataDate] = { v: Math.round(V.toplam), f: Math.round(f), ...(g ? { g } : {}) }; pfYaz(p, true); }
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
  if (sat.length < 5) return `${bas} Bu normal: testte işlemlerin yaklaşık %45'i kârla kapandı, ama ortalama kazanç ortalama kaybın 3 katıydı. Sistemin kazancı az sayıdaki büyük kazançtan gelir.`;
  return `${bas} Bu yıl ${sat.length} satışın ${kar.length}'i kârlı (${yuzde(kar.length / sat.length * 100)}); testte beklenen yaklaşık %45. Ortalama kazanç ${pct(ort(kar))}, ortalama kayıp ${pct(ort(zar))}. Zararı küçük tutmak kuralın işi; sen sadece uygula.`;
}

/* ---------- durumsal tavsiyeler ---------- */
function tavsiyeBul(p, V, P) {
  if (!ayar.tavsiye()) return null;
  const ay = D.dataDate.slice(0, 7);
  if (p.tips[ay]) return null;
  const H = aylikHarita(p);
  const buAy = H[ay];
  if (buAy !== undefined && buAy <= -8)
    return { id: 'kotu-ay', metin: `Bu ay portföy ${pct(buAy)} oldu. Testte sistemin büyük düşüşleri genelde %14 civarındaydı; −%28'e kadar düşüş normal. Kuralları değiştirmek için en kötü zaman şimdi. Bir sonraki ay sonuna kadar sadece listeyi uygula.` };
  const yil = D.dataDate.slice(0, 4), benim = donemGetirisi(H, yil);
  if (benim !== null && Number(ay.slice(5)) >= 4 && D.ppf && D.ppf.ytd !== null && benim < D.ppf.ytd - 10)
    return { id: 'ppf-geride', metin: `Bu yıl şu ana kadar PPF önde (sen ${pct(benim)}, PPF ${pct(D.ppf.ytd)}). 17 yıllık testte bu birkaç yılda yaşandı ve sonraki yıllar çoğunlukla telafi etti. Sistemi tek yıla göre değil, 3 yıllık sonuca göre değerlendir.` };
  for (const s of [...P.satis, ...P.azalt]) {
    const ilk = p.seen[s.key];
    if (ilk && isGunuFarki(ilk, D.dataDate) >= 2)
      return { id: 'sat-gecikti', metin: `${s.code} için satış ${isGunuFarki(ilk, D.dataDate)} iş günüdür bekliyor. Sistemin zararı küçük tutmasının yolu çıkışları geciktirmemek. Limitli emri sabah girebilirsin; dolmazsa 17:50'de piyasa emriyle satarsın.` };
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
  return D.dataDate < beklenenVeriTarihi() ? `<button class="fresh old" data-act="saglik"><i></i>Veri eski · ${kisaTarih(D.dataDate)}</button>`
    : `<button class="fresh ok" data-act="saglik"><i></i>${D.updated.slice(11, 16)} · güncel</button>`;
}
function dagilimKarti(h, baslik) {
  const t = h.toplam || 1;
  const seg = [['Hisseler', h.hisse, 'var(--red)'], ['Altın fonu', h.altin, 'var(--gold)'], ['PPF', h.ppf, 'var(--plat)']];
  return `<div class="card"><div class="h2row"><span class="lbl">${baslik}</span><span class="small muted">${tl(h.toplam)}</span></div>
    <div class="stack">${seg.filter((x) => x[1] > 0.5).map((x) => `<i style="width:${x[1] / t * 100}%;background:${x[2]}"></i>`).join('')}</div>
    ${seg.map((x) => `<div class="row"><span><span style="color:${x[2]}">■</span> ${x[0]}${x[0] === 'Hisseler' && h.n !== undefined ? ` <span class="small muted">(${h.n} hisse)</span>` : ''}</span><span><b>${yuzde(x[1] / t * 100)}</b> <span class="sub small">· ${tl(x[1])}</span></span></div>`).join('')}</div>`;
}
function kurulumKarti() {
  return `<div class="card"><div class="lbl">BAŞLANGIÇ</div><div class="small sub" style="margin:6px 0 10px;line-height:1.5">Sisteme ayırdığın toplam parayı gir. Elinde hisse varsa sonra Portföy'den ekleyebilirsin.</div>
    ${kaydetSatiri('basIn', '', 'ör. 400.000', 'Toplam para (TL)', 'numeric')}
    <div class="small sub" style="margin-top:6px">Telefon değiştirdiysen yedeğini yükle${window.BMCloud && window.BMCloud.hazir() ? ' ya da Google hesabınla gir' : ''}:</div>
    <div class="grid2" style="margin-top:8px"><button class="btn ghost sm" data-act="yedekYukle">YEDEĞİ YÜKLE</button>${window.BMCloud && window.BMCloud.hazir() ? '<button class="btn ghost sm" data-act="girisYap">GOOGLE İLE GİR</button>' : ''}</div>
    <input type="file" id="yedekDosya" accept="application/json,.json" style="display:none"><span class="okmsg" id="yedekMsg"></span></div>`;
}
function bolunmeKartlari(p) {
  const done = p.splitsDone || [];
  const ev = ((D.events && D.events.splits) || []).filter((e) => !done.includes(e.code + '|' + e.date)
    && p.holdings.some((h) => h.code === e.code && !h.eksik && h.date < e.date));
  return ev.map((e) => {
    const h = p.holdings.find((x) => x.code === e.code);
    const tahmin = Math.round(h.lot * e.ratio);
    return `<div class="card" style="border-color:rgba(245,184,74,.45)"><div class="lbl" style="color:#F5B84A">BEDELSİZ / BÖLÜNME</div>
      <div class="small" style="margin:6px 0 10px;line-height:1.5"><b>${e.code}</b> ${kisaTarih(e.date)} günü fiyatı fiyat limitinin üstünde değişti (oran ${virgul(e.ratio, 3)}). Bu genelde bedelsiz ya da bölünme demektir. Aracı kurumdaki <b>yeni lot sayını</b> gir; maliyetin buna göre düzeltilir.</div>
      <div class="inrow"><input class="in" id="blm_${e.code}" inputmode="numeric" value="${tahmin}"><button class="btn sm" data-act="bolunmeUygula" data-kod="${e.code}" data-tarih="${e.date}">UYGULA</button></div>
      <button class="btn xs ghost" style="margin-top:8px" data-act="bolunmeYoksay" data-kod="${e.code}" data-tarih="${e.date}">LOT SAYIM DEĞİŞMEDİ</button></div>`;
  }).join('');
}
function tedbirliEldekiler(V) {
  const satirlar = [];
  for (const h of V.hisseler) {
    const t = tedbirBul(h.code); if (!t || t.lv < ayar.tedbirEsik()) continue;
    satirlar.push(`<b>${h.code}</b>: ${esc(t.ad)}${t.son ? ` (${kisaTarih(t.son)}'a kadar)` : ''}`);
  }
  return satirlar.length ? `<div class="banner warn">${ICON.warn}<span>${satirlar.join(' · ')}. Elindeki hisse bu yüzden satılmaz; çıkış kuralı aynen geçerli.${V.hisseler.some((h) => tekFiyat(h.code)) ? ' Tek fiyatta satış gerekirse kapanış seansında satılır.' : ''}</span></div>` : '';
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
    .map((v) => `<line class="gg" x1="0" y1="${Y(v)}" x2="${gw}" y2="${Y(v)}"/><text class="gt" x="2" y="${Number(Y(v)) - 3}" font-size="10">×${String(v).replace('.', ',')}</text>`).join('');
  const yil = [2010, 2014, 2018, 2022, 2026].map((y) => { const i = ay.indexOf(y + '-01'); const j = y === 2010 ? 0 : i; return j < 0 ? '' : `<text class="gt" x="${X(j)}" y="${Hh + 14}" font-size="10" text-anchor="${y === 2010 ? 'start' : y === 2026 ? 'end' : 'middle'}">${y}</text>`; }).join('');
  const cizgi = seriler.map((s) => `<polyline points="${s.v.map((v, i) => `${X(i)},${Y(v)}`).join(' ')}" fill="none" class="${s.cls || ''}" ${s.cls ? '' : `stroke="${s.renk}"`} stroke-width="${s.kalin || 1.6}" ${s.kesik ? 'stroke-dasharray="4 3"' : ''}/>`).join('');
  const et = seriler.map((s) => ({ y: Number(Y(s.v[n - 1])), s })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < et.length; i++) if (et[i].y - et[i - 1].y < 11) et[i].y = et[i - 1].y + 11;
  const son = et.map((e) => `<text x="${gw + 4}" y="${(e.y + 3).toFixed(1)}" font-size="11" font-weight="700" ${e.s.cls ? 'class="gts"' : `fill="${e.s.renk}"`}>×${e.s.v[n - 1] >= 100 ? Math.round(e.s.v[n - 1]) : virgul(e.s.v[n - 1], 1)}</text>`).join('');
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
  return `<h3 style="margin-top:14px">BEKLENTİ ARALIĞI · REEL</h3>
    <div class="card tight gtab" style="margin:0"><div class="gth"><span>süre</span><span>kötü %5</span><span>%25</span><span>orta</span><span>%75</span><span>iyi %5</span></div>${satir('1 yıl', b[12])}${satir('3 yıl*', b[36])}</div>
    <div class="note">Simülasyonda her başlangıç ayından 1 ya da 3 yıl ilerisine bakıldı (${b[12].n} ve ${b[36].n} kaydırmalı pencere). 1 yıllık pencerelerin %${nf(0).format(b[12].neg)}'i reel olarak eksi bitti, en kötüsü ${s1(b[12].min)}. * 3 yıl: yıllık ortalama. Pencereler üst üste biner; bağımsız 3 yıllık dönem sayısı 6 civarıdır, bu yüzden "3 yılda hiç kaybetmedi" bir garanti değildir. Borsadan çıkan hisseler eksik olduğu için gerçek beklentiyi yılda yaklaşık 0,3–1,5 puan daha düşük tut. Yatırım tavsiyesi değildir.</div>`;
}
function gecmisHtml() {
  if (!GECMIS) return '<h3>SİSTEM GEÇMİŞİ</h3><div class="small sub">Yükleniyor… İnternet bağlantın yoksa bu sayfa ilk açılışta görünmez.</div>';
  const g = GECMIS, kom = ayar.kom(), { eg, mdd, reelC, nomC, kisit } = gecmisEgri(kom), reel = store.get('gecmisReel', true);
  const ay = g.ay, tu = g.tufe_endeks, n = ay.length;
  const yilSon = (s, y) => s[ay.indexOf(y + '-12')];
  const YILLAR = []; for (let y = 2010; y <= 2026; y++) YILLAR.push(y);
  const nom = YILLAR.map((y) => (yilSon(eg, y) / (y === 2010 ? 1 : yilSon(eg, y - 1)) - 1) * 100);
  const enf = g.tufe_yillik, rl = nom.map((x, i) => ((1 + x / 100) / (1 + enf[i] / 100) - 1) * 100);
  const yr = (parseIso(g.veri_sonu) - new Date(2009, 11, 31)) / 86400000 / 365.25;
  const cgE = (s) => (Math.pow(s[n - 1] / tu[n - 1], 1 / yr) - 1) * 100;
  const xu = g.yillik_xu100, pp = g.yillik_ppf;
  const bol = (s) => s.map((v, i) => reel ? v / tu[i] : v);
  const seri = [{ v: bol(g.xu100), renk: '#8C8880', kalin: 1.4 }, { v: bol(g.ppf), renk: '#D8B35A', kalin: 1.4 }, { v: bol(eg), cls: 'gs', kalin: 2.2 }];
  if (!reel) seri.push({ v: tu, renk: '#B45309', kesik: true, kalin: 1.2 });
  const kr = g.karar_gunu_reel, d1 = (x) => (x >= 0 ? '+' : '−') + nf(0).format(Math.abs(x));
  const satir = (y, i) => `<div class="gtr"><span>${y}${y === 2026 ? '*' : ''}</span><b class="${nom[i] >= 0 ? 'up' : 'dn'}">${d1(nom[i])}</b><b class="${rl[i] >= 0 ? 'up' : 'dn'}">${d1(rl[i])}</b><span>${d1(xu[i])}</span><span>${d1(pp[i])}</span><span>${d1(enf[i])}</span></div>`;
  const mal = '%' + nf(2).format(kom * 100);
  return `<h3>SİSTEM GEÇMİŞİ · SİMÜLASYON</h3>
    <div class="small sub" style="line-height:1.5;margin-top:-4px">Kuralların 2010'dan ${trTarih(g.veri_sonu)}'a kadar geriye dönük uygulanması. Gerçek sonuç değildir.</div>
    <div class="seg"><button class="${reel ? 'on' : ''}" data-act="gecmisMod" data-v="reel">REEL</button><button class="${!reel ? 'on' : ''}" data-act="gecmisMod" data-v="nom">NOMİNAL</button></div>
    <div class="card" style="margin:0">${gecmisGrafik(seri, ay)}
      <div style="display:flex;gap:12px;font-size:11px;color:var(--sub);margin-top:6px;flex-wrap:wrap"><span><b style="color:var(--txt)">━</b> sistem</span><span><span style="color:#8C8880">━</span> BIST100</span><span><span style="color:#D8B35A">━</span> PPF</span>${reel ? '<span>1 = enflasyon</span>' : '<span><span style="color:#B45309">┅</span> enflasyon</span>'}</div></div>
    <div class="card tight" style="margin:0">
      <div class="row"><span class="small sub">Sistem, yıllık reel</span><b>%${nf(1).format(reelC)}</b></div>
      <div class="row"><span class="small sub">Sistem, yıllık nominal</span><b>%${nf(1).format(nomC)}</b></div>
      <div class="row"><span class="small sub">BIST100 · PPF, yıllık reel</span><b>${pct(cgE(g.xu100), 1)} · ${pct(cgE(g.ppf), 1)}</b></div>
      <div class="row"><span class="small sub">1 TL → bugün (nominal · reel)</span><b>${num(eg[n - 1], 0)} · ${num(eg[n - 1] / tu[n - 1], 0)} TL</b></div>
      <div class="row"><span class="small sub">En büyük düşüş</span><b class="dn">−%${nf(1).format(Math.abs(mdd))}</b></div>
      <div class="row"><span class="small sub">En kötü yıl (reel)</span><b class="dn">${pct(Math.min(...rl), 0)}</b></div></div>
    <div class="card tight gtab" style="margin:0"><div class="gth"><span>yıl</span><span>sistem</span><span>reel</span><span>BIST100</span><span>PPF</span><span>TÜFE</span></div>${YILLAR.map((y, i) => satir(y, i)).join('')}</div>
    ${beklentiKarti(eg, tu)}
    <div class="note">Yüzde olarak, yıllık. * 2026: ${kisaTarih(g.veri_sonu)}'e kadar. Maliyet: Ayarlar'daki işlem maliyetin (${mal}, her alış ve satışta) kullanıldı${kisit ? '; değer simülasyonun sınırına (0 ile %0,6) çekildi' : ''}. Maliyeti değiştirirsen bu sayfa kendiliğinden yeniden hesaplanır.</div>
    <div class="note">Karar gününü ayın son gününden farklı seçseydin reel getiri yılda %${nf(0).format(kr.min)} ile %${nf(0).format(kr.max)} arasında değişirdi (22 farklı günün ortalaması %${nf(0).format(kr.ort)}; maliyet %0,20 için). Burada gösterilen, kuralın uyguladığı ay sonu günüdür. Bu fark şans payıdır, tekrarlanmasını beklemek yanlış olur.</div>
    <details class="detay" style="margin:0"><summary><span>Varsayımlar</span><small>nasıl hesaplandı</small></summary><div class="detay-ic"><ul class="gvar">${g.varsayim.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><div class="note">Hazırlanma: ${trTarih(g.uretim)}. Kurallar değişince bu simülasyon yeniden hazırlanır; tarih eskiyse güncel kurallarla uyuşmayabilir.</div></div></details>
    <div class="note">Geçmiş getiri geleceği garanti etmez. Simülasyonda gerçek hayattaki gecikmeler, aracı kurum farkları ve geçmiş tedbir kararları tam yansımaz. Yatırım tavsiyesi değildir.</div>`;
}
const NORMAL_DUSUS = 28;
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
  if (!r) return '<div class="small sub" style="line-height:1.5">Bir ay sonu geçince burada her ay tek satır oluşur: senin paran, PPF, altın ve enflasyon aynı sürede ne yaptı.</div>';
  const fE = r.sen - r.enf, fP = r.sen - r.ppf, f = (x) => nf(1).format(Math.abs(x)), ayni = Math.abs(r.fark) < Math.max(1, r.dursa * 0.003);
  const cevap = ayni ? `Şimdilik PPF ile aynı.${p.holdings.length || p.cash.gold.units ? '' : ' Paran PPF\'de beklediği için bu normal; fark, sistem hisseye ya da altına geçince oluşur.'}`
    : `Sistem PPF'ye göre <span class="${kzSinif(r.fark)}">${tl(Math.abs(r.fark))}</span> ${r.fark > 0 ? 'kazandırdı' : 'geride bıraktı'}.`;
  const yz = (x) => Math.abs(x) < 0.05 ? '%0,0' : pct(x), h = (x, ek = '') => `<span class="${x === null ? '' : kzSinif(Math.abs(x) < 0.05 ? 0 : x * 100)}">${x === null ? '–' : ek + yz(x)}</span>`, duz = (x, ek = '') => `<span>${x === null ? '–' : ek + yz(x)}</span>`;
  const sat = (ad, x, cls = '') => `<div class="dk ${cls}"><span>${ad}</span>${h(x.sen)}${duz(x.ppf)}${duz(x.altin)}${duz(x.enf, x.tahmin ? '≈' : '')}</div>`;
  const son = r.satir.slice(-12).reverse();
  const bas = `${fE >= 0 ? 'Enflasyonu' : 'Enflasyonun'} ${f(fE)} puan ${fE >= 0 ? 'geçtin' : 'gerisindesin'}${ayni ? '' : `, PPF'${fP >= 0 ? 'yi' : 'nin'} ${f(fP)} puan ${fP >= 0 ? 'geçtin' : 'altında kaldın'}`}.`;
  return `<div class="dk-c kr-c">${cevap}</div>
    <div class="small sub" style="margin-top:6px;line-height:1.5">Bugün <b>${tl(r.simdi)}</b>, hep PPF'de dursaydı <b>${tl(r.dursa)}</b>. ${bas}</div>
    <div class="dk h" style="margin-top:12px"><span></span><span>Sen</span><span>PPF</span><span>Altın</span><span>Enflasyon</span></div>${son.map((x) => sat(`${AY3[+x.ay.slice(5) - 1]} ’${x.ay.slice(2, 4)}${x.suruyor ? '<em>sürüyor</em>' : ''}`, x)).join('')}${sat(`Toplam<em>${r.n} ay</em>`, r, 'top')}
    ${r.n < 12 ? `<div class="ky-kutu"><b>Henüz erken.</b> ${r.n} ayın sonucu büyük ölçüde şanstır. Hüküm için en az 12 ay, bırakma kararı için Portföy'deki çıkış kriteri geçerli.</div>` : ''}
    ${nasil('deger', `Para giriş-çıkışın hesaptan arındırılır; «PPF'de dursaydı» tutarına aynı günlerde aynı para eklenir. PPF net, altın masrafsız gram altındır. «≈»: o ayın enflasyonu açıklanmadı, son açıklanan ay kullanıldı. Bu sürümden önceki günlerin altın fiyatı haftalık grafikten yaklaşık alınır. Kayıt telefonda tutulur, uygulamayı ay sonlarında açman gerekir.`)}`;
}
const SOK_ESIK = -5; /* BIST100 günlük değişimi bu seviyeye eşit ya da altındaysa sakin not çıkar */
function sokGunu() {
  const c = D && D.market && D.market.chart, xu = c && c.xu;
  if (!xu || xu.length < 2 || c.to !== D.dataDate) return null;
  const a = xu[xu.length - 2], b = xu[xu.length - 1]; if (!a || !b) return null;
  const d = (b / a - 1) * 100; return d <= SOK_ESIK ? d : null;
}
function sokKarti(V) {
  const d = sokGunu(); if (d === null) return '';
  const pf = V && V.hisseler.length ? ` Portföyün bugün ${pct(gunlukFark(V))}.` : '';
  return `<div class="card sok"><span class="ct">Sert düşüş günü</span>
    <div style="font-weight:800;font-size:17px;margin-top:4px">BIST100 ${kisaTarih(D.dataDate)} günü %${virgul(Math.abs(d), 1)} düştü.${pf}</div>
    <div class="small sub" style="margin-top:6px;line-height:1.55">Bu büyüklükte günler 2010'dan beri 35 kez yaşandı, yani yılda yaklaşık 2. Geçmişte bu günlerde sistem endeksin kabaca yarısı kadar düştü.</div>
    <div class="small sub" style="margin-top:6px;line-height:1.55">Bugün kuralları değiştirmene gerek yok. Karar günü ve çıkış sinyalleri her zamanki gibi geçerli; listende iş varsa onu yap, yoksa bekle. Testlerde panik satışı ya da acil korunma sonucu iyileştirmedi.</div></div>`;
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
  const saat = trSimdi().getHours(), selam = saat < 11 ? 'Günaydın' : saat < 18 ? 'İyi günler' : 'İyi akşamlar';
  let h = `<div class="head" style="justify-content:flex-start"><div style="flex:1;min-width:0"><div class="wm">İvme<i>.</i></div><div class="subt" style="margin:4px 0 0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${selam} · ${kisaTarih(D.dataDate)}</div></div><div class="hbtns">${tazelik()}<button class="iconbtn" data-act="ayarlar" aria-label="Ayarlar">${ICON.gear}</button></div></div>`;
  if (!D.decision) return h + `<div class="banner red">${ICON.warn}<span>Motor eski sürümde. GitHub'daki motor.py dosyasını güncelle.</span></div>`;
  const p = pfOku(), V = degerleme(p);
  anlikKaydet(p, V);
  const P = plan(p, V);
  const kalan = [...P.satis, ...P.azalt, ...P.alis, ...(P.transfer ? [P.transfer] : [])];
  for (const x of kalan) if (!p.seen[x.key]) p.seen[x.key] = D.dataDate;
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
  if (B.secim !== null) { p.bosta = p.bosta || {}; p.bosta[B.ay] = B.secim; }
  pfYaz(p, true);
  const toplamIs = (p.plans[pk] || []).length, biten = Math.max(0, toplamIs - kalan.length);
  const oncekiKalan = SON_KALAN; SON_KALAN = kalan.length;
  if (oncekiKalan !== null && oncekiKalan > 0 && kalan.length === 0 && toplamIs > 0 && SAKIN_PK !== pk) {
    SAKIN_PK = pk; const uo = uyumOzet(p);
    setTimeout(() => sakinOnay(`Bu kararın bütün işleri portföyüne işlendi. ${D.nextMonthEnd ? 'Sıradaki karar ' + kisaTarih(D.nextMonthEnd) + ', ' + Math.max(isGunuFarki(bugunIso(), D.nextMonthEnd), 0) + ' iş günü sonra.' : ''}${uo.n ? ' Uyum ' + yuzde(uo.oran) + '.' : ''}`), 350);
  }
  const eski = D.dataDate < beklenenVeriTarihi();
  const erken = D.decision.kind === 'erken';

  if (eski) h += `<div class="banner red">${ICON.warn}<span>Bugünün verisi henüz gelmedi. Motor 19:30 ve 21:00'de tekrar dener; güncellenene kadar işlem yapma.</span></div>`;
  for (const w of D.warnings || []) h += `<div class="banner red">${ICON.warn}<span>${esc(w)}</span></div>`;
  const KAYNAK_AD = { yahoo: 'hisse fiyatları', evdsPpf: 'PPF getirisi', tufe: 'enflasyon', pazar: 'pazar bilgisi', tedbir: 'tedbirler', bulten: 'resmi bülten', payAdedi: 'pay adedi' };
  const hs = (D.health && D.health.sources) || {}, bozuk = Object.keys(KAYNAK_AD).filter((k) => hs[k] && hs[k].ok === false).map((k) => KAYNAK_AD[k]);
  if (bozuk.length) h += `<div class="banner red">${ICON.warn}<span>Alınamayan veri: ${bozuk.join(', ')}. Karar günündeysen işlemden önce <b data-act="saglik" style="text-decoration:underline;cursor:pointer">Sistem durumu</b>na bak.</span></div>`;
  if (V.toplam <= 0 && !p.holdings.length) return h + kurulumKarti();
  h += bolunmeKartlari(p);
  h += sokKarti(V);
  const eksik = p.holdings.filter((x) => x.eksik);
  if (eksik.length) h += `<div class="banner red">${ICON.warn}<span>${eksik.map((x) => x.code).join(', ')} için lot ve maliyet eksik. Portföy sekmesinden tamamla.</span></div>`;

  const ne = neZaman();
  const baslik = `${ne}: ${kalan.length} İŞLEM`;
  const etiket = ayAcik ? (erken ? 'ERKEN GİRİŞ KARARI' : 'AY SONU KARARI') + (D.decision.isToday ? '' : ' · ' + kisaTarih(P.ap.date).toLocaleUpperCase('tr-TR')) : 'BUGÜNÜN KARARI';
  const H = aylikHarita(p), buAy = H[D.dataDate.slice(0, 7)];
  const degisim = ayar.gunluk() ? (V.hisseler.length ? ` · bugün <span class="${gunlukFark(V) >= 0 ? 'up' : 'dn'}">${pct(gunlukFark(V))}</span>` : '')
    : (buAy !== undefined ? ` · bu ay <span class="${buAy >= 0 ? 'up' : 'dn'}">${pct(buAy)}</span>` : '');
  const dag = [['hisse', V.hisse], ['ppf', V.ppf], ['altın', V.altin]].filter((x) => x[1] > V.toplam * 0.005);
  const dagYazi = dag.length === 1 ? (dag[0][0] === 'ppf' ? 'Tamamı PPF\'de' : dag[0][0] === 'altın' ? 'Tamamı altın fonunda' : 'Tamamı hissede') : `%${Math.round(V.hisse / (V.toplam || 1) * 100)} hisse`;
  const gunluk = ppfGunlukNet() * V.ppf;
  h += ozetPano(P, V, B, kalan, eski, ayAcik ? `${erken ? 'Erken giriş kararı' : 'Ay sonu kararı'} · ${kisaTarih(P.ap.date)}` : '', toplamIs > 0);
  h += `<div class="hero"><div class="lbl">Toplam portföy</div><div class="big">${num(V.toplam)} <span style="font-size:18px;color:#8C8880;font-weight:600">TL</span></div>
    <div class="chips">${V.hisseler.length ? '' : `<span class="chipx g">↗ +${tl(gunluk)} / gün</span>`}<span class="chipx">${dagYazi}</span>${degisim ? `<span class="chipx">${degisim.replace(/^ · /, '')}</span>` : ''}</div>
    ${hero30(p)}<div class="qa"><a href="#liste"><svg viewBox="0 0 24 24"><path d="M5 18V11M10 18V6M15 18v-4M20 18V9"/></svg>Piyasa</a><button data-act="karne"><svg viewBox="0 0 24 24"><path d="M7 4h10v16l-5-3-5 3V4Z"/></svg>Karnem</button><button data-act="saglik"><svg viewBox="0 0 24 24"><path d="M3 12h4l3-7 4 14 3-7h4"/></svg>Sistem</button></div></div>`;
  if (kalan.length) h += `<div class="strip act" data-k="etiket"><div class="ic"><svg viewBox="0 0 24 24"><path d="M5 7h14M5 12h14M5 17h9"/></svg></div><div style="flex:1;min-width:0"><div style="font-size:11px;letter-spacing:.06em;opacity:.85">${etiket}</div><b>${baslik.charAt(0) + baslik.slice(1).toLocaleLowerCase('tr-TR')}</b><div class="s">Aşağıdaki işleri sırayla yap. Satışlar limitli emirle, alımlar kapanışa yakın.</div>
    <div class="prog" style="background:rgba(255,255,255,.3)"><i style="width:${biten / toplamIs * 100}%;background:#fff"></i></div><div class="s">${biten}/${toplamIs} tamamlandı</div></div></div>`;
  if (ppfDurum().kaynak === null) h += `<div class="banner red">${ICON.warn}<span>PPF'nin 1 yıllık getirisi otomatik alınamadı. <a href="#altin" style="color:inherit;font-weight:800">Altın sekmesinden</a> ${ppfEt()} fonunun 1 yıllık getirisini gir.${P.ppfBekle ? ' Hisse alımları bu değer girilince listelenecek, çünkü hangi hisselerin PPF\'yi geçtiği buna bağlı.' : ''}</span></div>`;
  h += tedbirliEldekiler(V);

  // 1) yapılacaklar (her işin altında aracı kuruma yazılacak emir satırı ve gerekçesi)
  if (kalan.length) {
    const kom = ayar.kom(), esikP = ppfDurum().thr;
    h += `<div class="h2row" id="isler"><h2>${(ne === 'BUGÜN' || ne === 'YARIN' ? ne : ne + ' GÜNÜ').charAt(0) + (ne === 'BUGÜN' || ne === 'YARIN' ? ne : ne + ' GÜNÜ').slice(1).toLocaleLowerCase('tr-TR')} yapılacaklar</h2></div><div class="card tight">`;
    for (const s of P.satis) { const sn = satisNedeni(s); h += isSatiri({ cls: 'sat', chip: 'SAT', baslik: s.code, detay: `≈ ${tl(s.tutar)}${sn ? '' : ' · ' + s.neden}`, uyari: [s.tf ? satisNotu(s) : '', lkNot(s.code, s.tutar)].filter(Boolean).join(' '), alt: s.tf ? '' : satisNotu(s), key: s.key, emir: emirSatiri(s, 'SAT'), neden: sn }); }
    for (const a of P.azalt) h += isSatiri({ cls: 'azalt', chip: 'AZALT', baslik: a.code, detay: `≈ ${tl(a.tutar)} · ${a.neden}`, uyari: a.tf ? satisNotu(a) : '', alt: a.tf ? '' : satisNotu(a), key: a.key, emir: emirSatiri(a, 'SAT'), neden: `payı portföyün ${yuzde(a.pay)}'i; ay sonunda %15'i aşan hisse %10'a indirilir${ib('tavan')}` });
    for (const a of P.alis) h += isSatiri({ cls: 'al', chip: 'AL', baslik: a.code, detay: `≈ ${tl(a.tutar)}${a.yedek ? ' · yedekten' : ''}`, uyari: [a.risk ? '⚠ Son 10 günde %40\'tan fazla yükseldi: tedbir riski yüksek, mutlaka kontrol et.' : '', lkNot(a.code, a.tutar)].filter(Boolean).join(' '), key: a.key, atla: true, emir: emirSatiri(a, 'AL'), neden: alisNedeni(a, esikP) });
    if (P.transfer) h += isSatiri({ cls: 'gold', chip: 'GEÇİŞ', baslik: P.transfer.yon === 'altina' ? 'PPF → ALTIN' : 'ALTIN → PPF', detay: P.pay === 100 ? 'boştaki paranın tamamı altın fonuna' : 'boştaki paranın tamamı PPF\'ye', key: P.transfer.key, emir: emirSatiri(P.transfer, 'TR'), neden: bostaNeden(B) + ' ' + ib('bosta') });
    h += `</div><div class="grid2"><button class="btn sm" data-act="topluOnay">✓ Hepsini yaptım</button><button class="btn ghost sm" data-act="emirKopyala">Emirleri kopyala</button></div><span class="okmsg" id="emirMsg"></span>`;
    if (P.transfer && P.transfer.yon === 'altina') h += aracIpucu(p);
    if (P.alis.length) h += paraKontrolu(P, V, B, kom);
    if (P.satis.length || P.azalt.length) h += `<div class="note">Satış: sabah limitli emri gir (gün sonuna kadar geçerli). Dolmazsa 17:50'de iptal edip piyasa emriyle sat. Satılan hissenin parası hesaba 2 iş günü sonra geçer; PPF'ye o zaman aktarılır.</div>`;
    if (P.alis.length) h += `<div class="banner warn">${ICON.warn}<span>Tedbir ve pazar bilgisi otomatik kontrol edildi${D.tedbirInfo && D.tedbirInfo.at ? ` (${D.tedbirInfo.at.slice(11, 16)})` : ''}. Yine de aracı kurum ekranında brüt takas, tek fiyat ya da Yakın İzleme Pazarı görürsen <b>Atla</b>'ya bas, yerine sıradaki yedek gelir.</span></div>`;
    if (P.alis.length && P.ap.tutar < P.ap.hedefTutar * 0.98) h += `<div class="note">Boştaki para her alıma %10 (${tl(P.ap.hedefTutar)}) vermeye yetmiyor: kalan para alımlara eşit bölündü, her biri ≈ ${tl(P.ap.tutar)}. Eldeki hisseler satılıp dengelenmez.</div>`;
    if (P.bosSlot > 0 && P.ap && P.ap.ok) h += `<div class="note">Şartları geçen hisse sayısı ${HISSE_SAYISI}'dan az: ${P.bosSlot} hissenin payı boşta (${payYazi(B.secim)}) kalır.</div>`;
  }

  // 2) sistem bu karara nasıl vardı; para yer değiştirecekse nereye
  h += kararYolu(P, V, B);
  if (kalan.length) h += yerKarti(V, P);
  const dd = dususDurumu(p), dususVar = dd && dd.dd <= -10;
  if (dususVar) h += dususKarti(dd.dd, p, V);

  // 3) senden istenen tek şey: birden çok kart varsa sırayla, her gün en çok biri
  const ipucu = (metin, act, id = '') => `<div class="card" style="display:flex;gap:10px;align-items:flex-start">${ICON.tip}<div style="flex:1"><div class="small" style="line-height:1.55">${metin}</div><button class="btn xs ghost" style="margin-top:8px" data-act="${act}"${id ? ` data-id="${id}"` : ''}>Tamam</button></div></div>`;
  const tip = tavsiyeBul(p, V, P), tipKart = () => ipucu(tip.metin, 'tavsiyeTamam', tip.id), acil = tip && ['sat-gecikti', 'kotu-ay'].includes(tip.id);
  const sor = [
    () => (acil ? tipKart() : ''),
    () => { const zn = zararNotuMetni(p); return zn ? ipucu(zn, 'zararTamam') : ''; },
    () => yedekHatirlatma(p),
    () => { const mt = mutabakatGerekli(p); return mt ? `<div class="card" style="border-color:rgba(158,167,179,.35)"><div class="lbl">AY SONU MUTABAKATI · ${AYLAR[parseIso(mt + '-01').getMonth()].toLocaleUpperCase('tr-TR')}</div><div class="small sub" style="margin:6px 0 10px;line-height:1.5">Aracı kurumdaki fon bakiyelerini girip uygulamadaki rakamlarla eşitle. Temettüler ve küçük farklar da böylece düzelir.</div><button class="btn ghost sm" data-act="mutabakat" data-ay="${mt}">Mutabakat yap</button></div>` : ''; },
    () => (typeof kyKiraHatirlat === 'function' ? kyKiraHatirlat() : ''),
    () => (typeof hnHatirlat === 'function' ? hnHatirlat() : ''),
    () => (tip ? tipKart() : '')
  ];
  for (const f of sor) { const x = f(); if (x) { h += x; break; } }

  // 4) takip: başlıktan özeti okunur, istenirse açılır
  h += '<div class="bolum"><h2>Takip</h2></div>';
  if (typeof tkHafta === 'function') h += tkHafta(p, V, P, B, kalan.length > 0) + tkGunler(V, B);
  h += karneSatiri(p, V);
  return h;
}
function satisNedeni(s) {
  const st = D.stocks[s.code];
  if (s.neden && s.neden.startsWith('Kısa vadeli') && st && st.e9 && st.e21) return `kısa vadeli trend aşağı döndü: 9 günlük ortalama (${num(st.e9, 2)}) 21 günlüğün (${num(st.e21, 2)}) altında${ib('ema')}`;
  if (s.neden === 'Ay sonu listesinde yok') return `yeni ay listesinde ilk ${HISSE_SAYISI}'da değil; yerine daha güçlü hisse alınır${ib('mom')}`;
  if (s.neden === 'Borsa zayıf') return `borsa zayıf (BIST100 200 günlük ortalamanın altında): ay sonunda bütün hisseler satılır${ib('sma200')}`;
  return '';
}
function alisNedeni(a, esik) {
  const r = (D.decision.ranked || []).find((x) => x.code === a.code);
  if (!r) return '';
  return `listede ${a.rank}. sırada${a.yedek ? ' (yedek)' : ''}; 12 aylık getirisi ${pct(r.mom)}${esik !== null && esik !== undefined ? `, PPF eşiği ${pct(esik * 100)}` : ''}${ib('mom')}`;
}
function emirSatiri(x, tur) {
  if (tur === 'SAT') return x.tf ? `SAT ${x.code} · ${num(x.lot)} lot · kapanış seansında (tek fiyat)` : `SAT ${x.code} · ${num(x.lot)} lot · LİMİT ${num(x.limit, 2)} TL · günlük`;
  if (tur === 'AL') return `AL ${x.code} · ${num(x.lot)} lot · kapanışa yakın ≈ ${num(x.fiyat, 2)} TL`;
  return x.yon === 'altina' ? `SAT ${ayar.ppfAd()} ≈ ${tl(x.tutar)} → AL ${ayar.altinAd()}` : `SAT ${ayar.altinAd()} ≈ ${tl(x.tutar)} → AL ${ayar.ppfAd()}`;
}
function paraKontrolu(P, V, B, kom) {
  const gerekli = P.alis.reduce((a, x) => a + x.tutar * (1 + kom), 0);
  const satis = [...P.satis, ...P.azalt].reduce((a, x) => a + x.tutar * (1 - kom), 0);
  const var_ = V.bos + satis, eksik = gerekli - var_;
  const fondan = Math.max(0, gerekli - satis);
  const fon = V.altin > V.ppf ? altinEt() : ppfEt();
  const parca = [`${ppfEt()} ${tl(V.ppf)}`];
  if (V.altin > 0.5) parca.push(`altın ${tl(V.altin)}`);
  if (satis > 0.5) parca.push(`bugünkü satışlar ${tl(satis)}`);
  return `<div class="kontrol${eksik > Math.max(500, gerekli * 0.01) ? ' eksik' : ''}"><b>Para yeterli mi?</b> Alımlar için ≈ ${tl(gerekli)} gerekiyor; kullanılabilir ≈ ${tl(var_)} (${parca.join(' + ')}). ${eksik > Math.max(500, gerekli * 0.01) ? `<b>⚠ ≈ ${tl(eksik)} eksik.</b> Son alımı atla ya da lotu azalt.` : '<b>✓ Yeterli.</b>'}
    ${fondan > 0.5 ? `<div style="margin-top:6px">Alımdan önce ${fon} fonundan ≈ ${tl(fondan)} sat; paranın hesaba geçme süresine dikkat${ib('valor')}. Satış gelirleri çoğu aracı kurumda aynı gün alımda kullanılabilir.</div>` : ''}</div>`;
}
function yedekHatirlatma(p) {
  if (window.BMCloud && window.BMCloud.kullanici && window.BMCloud.kullanici()) return '';
  if (!p.trades.length && !p.holdings.length) return '';
  const son = store.get('sonYedek', null), ertele = store.get('yedekErtele', null), bugun = bugunIso();
  if (ertele && ertele > bugun) return '';
  const gun = son ? Math.round((parseIso(bugun) - parseIso(son)) / 86400000) : null;
  if (gun !== null && gun < 30) return '';
  return `<div class="card yedek"><span class="ct">Yedek al</span><div class="small" style="margin:6px 0 10px;line-height:1.5">${gun === null ? 'Portföy kayıtların sadece bu telefonda duruyor.' : `Son yedek ${gun} gün önce alındı.`} Telefon değişirse ya da site verisi silinirse hepsi gider. Yedeği Google Drive'a kaydet; gerekirse Ayarlar'dan geri yüklersin.</div>
    <div class="grid2"><button class="btn sm" data-act="yedekAl">Drive'a yedekle</button><button class="btn ghost sm" data-act="yedekErtele">Sonra</button></div></div>`;
}
const cubuk = (dilim) => `<div class="dag">${dilim.filter((d) => d[0] > 0.004).map((d) => `<i style="flex:${d[0].toFixed(4)};background:${d[1]}"></i>`).join('')}</div>`;
function yerKarti(V, P) { // yalnız yapılacak iş varken: para nereden nereye gidiyor?
  const t = V.toplam || 1, H = P.hedef;
  const yer = [[ppfEt(), V.ppf, H.ppf, '#111111'], [AltinEt(), V.altin, H.altin, '#C98A1A'], ['Hisseler', V.hisse, H.hisse, '#2E9E57']];
  const esik = Math.max(1000, t * 0.01);
  const fark = yer.filter((y) => Math.abs(y[2] - y[1]) >= esik).length;
  const satir = (y) => {
    const f = y[2] - y[1];
    const d = Math.abs(f) < esik ? '<span class="up">✓ yerinde</span>' : f > 0 ? `<span class="up">+${tl(f)} girecek</span>` : `<span class="dn">−${tl(-f)} çıkacak</span>`;
    const pasif = y[1] < 0.5 && y[2] < 0.5;
    return `<div class="leg" style="${pasif ? 'color:#8C8880' : ''}"><span><i style="background:${y[3]}"></i><span style="display:block"><span style="display:block">${y[0]}</span>${pasif ? '' : `<span class="small" style="display:block;font-weight:500">${d}</span>`}</span></span><b style="font-weight:${pasif ? 500 : 700}">${num(y[2])}</b></div>`;
  };
  return `<div class="card"><div class="h2row"><span class="ct">Paran nerede olmalı</span><span class="small" style="font-weight:600;color:${fark ? 'var(--amber)' : 'var(--upt)'}">${fark ? `${fark} yerde değişiklik` : '✓ Her şey yerinde'}</span></div>
    <div style="margin-top:12px"><div class="dagrow"><span>Şimdi</span>${cubuk(yer.map((y) => [y[1] / t, y[3]]))}</div><div class="dagrow"><span>Sonra</span>${cubuk(yer.map((y) => [y[2] / t, y[3]]))}</div></div>
    <div style="margin-top:6px">${yer.filter((y) => y[1] >= 0.5 || y[2] >= 0.5).map(satir).join('')}</div></div>`;
}
function piyasaOlcer() {
  const m = D.market, f = Math.max(0, Math.min(1, (m.diffPct + 30) / 60)), n = 30;
  let cizgi = '';
  for (let i = 0; i < n; i++) {
    const g = i / (n - 1), a = Math.PI * (1 - g), c = Math.cos(a), sn = Math.sin(a);
    const renk = g <= f ? (m.ok ? '#2E9E57' : '#C98A1A') : Math.abs(g - 0.5) < 0.02 ? '#8C8880' : '#E1DDD5';
    cizgi += `<line x1="${(120 + c * 76).toFixed(1)}" y1="${(118 - sn * 76).toFixed(1)}" x2="${(120 + c * 98).toFixed(1)}" y2="${(118 - sn * 98).toFixed(1)}" stroke="${renk}" stroke-width="5" stroke-linecap="round"/>`;
  }
  const isaret = m.diffPct >= 0 ? '+' : '−';
  return `<div style="display:flex;justify-content:center"><svg width="240" height="140" viewBox="0 0 240 140" role="img" aria-label="BIST 100 ortalamaya göre ${yuzde1(m.diffPct)} ${m.diffPct >= 0 ? 'üstünde' : 'altında'}">${cizgi}
    <text x="120" y="112" text-anchor="middle" font-size="30" font-weight="700" fill="#111111" font-family="Barlow Condensed">${isaret}%${nf(1).format(Math.abs(m.diffPct))}</text>
    <text x="120" y="132" text-anchor="middle" font-size="11" fill="#6B6862" font-family="Barlow Condensed">200 günlük ortalamaya göre</text></svg></div>
    <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--mut);margin-bottom:10px"><span>zayıf</span><span>BIST100 ${num(m.xu100)} · ortalama ${num(m.sma200)}</span><span>güçlü</span></div>`;
}
function bostaOlcer(B) {
  if (B.ppf === null || B.net === null) return '';
  const mx = Math.max(Math.abs(B.ppf), Math.abs(B.net), 1), w = (v) => Math.max(4, Math.abs(v) / mx * 100);
  return `<div class="small muted">Son 12 ay, net getiri</div>
    <div class="mini"><span>PPF</span><i style="width:${w(B.ppf)}%;background-color:#111111"></i><b>${pct(B.ppf)}</b></div>
    <div class="mini" style="margin-bottom:10px"><span>Altın</span><i style="width:${w(B.net)}%;background-color:#C98A1A"></i><b>${pct(B.net)}</b></div>`;
}
function satisNotu(s) {
  const yer = `Para → ${s.hedef}`;
  return s.tf ? `Tek fiyat tedbiri var: limit kullanma, kapanış seansında sat. ${yer}` : `Limit <b style="color:var(--txt)">${num(s.limit, 2)} TL</b> (son kapanış +%${virgul(ayar.limitPay(), 1)}) · dolmazsa 17:50'de piyasa emri · ${yer}${ib('limit')}`;
}
function gunlukFark(V) {
  let once = 0, simdi = 0;
  for (const h of V.hisseler) if (h.s && h.s.d !== null) { simdi += h.deger; once += h.deger / (1 + h.s.d / 100); }
  return once ? ((simdi - once) / (V.toplam - simdi + once)) * 100 : 0;
}
function isSatiri(o) { // girilecek emir ana satır; gerekçe "Neden?" ile açılır, uyarılar hep açıkta
  const emir = o.emir ? o.emir.replace(/^(AL|SAT) \S+ · /, o.cls === 'azalt' ? '$1 ' : '') : ''; // AZALT'ta kısmi satış olduğu açık yazılır
  return `<div class="row isrow">
    <div class="is-ana"><div class="is-ust"><span class="chip ${o.cls}">${o.chip}</span><span class="code">${o.baslik}</span><span class="small sub">${o.detay}</span></div><div class="is-emir">${esc(emir)}</div></div>
    <button class="btn xs" data-act="yaptim" data-key="${o.key}">✓ Yaptım</button>
    ${o.uyari ? `<div class="is-uy">${o.uyari}</div>` : ''}
    <div class="is-alt">${o.emir ? `<button class="lnk" data-act="kopyalaTek" data-txt="${esc(o.emir)}" aria-label="${esc(o.baslik)} emrini kopyala">Emri kopyala</button>` : ''}${o.atla ? `<button class="lnk" data-act="atla" data-key="${o.key}" aria-label="${esc(o.baslik)} alımını atla">Atla</button>` : ''}${o.neden || o.alt ? '<button class="lnk" data-act="nedenAc" aria-expanded="false">Neden?</button>' : ''}</div>
    ${o.neden || o.alt ? `<div class="neden" hidden>${o.neden ? `<b>Neden:</b> ${o.neden}` : ''}${o.alt ? `<div style="margin-top:${o.neden ? 4 : 0}px">${o.alt}</div>` : ''}</div>` : ''}</div>`;
}
function mutabakatGerekli(p) {
  const me = D.decision.monthEnd; const ay = me.slice(0, 7);
  if (p.mutabakat[ay]) return null;
  if (D.dataDate === me || (D.dataDate > me && isGunuFarki(me, D.dataDate) <= 5)) return ay;
  return null;
}
function emirMetni(P) {
  const s = [];
  const sat = (x, ek) => x.tf ? `SAT ${x.code} ${num(x.lot)} lot${ek} (tek fiyat: kapanış seansında)` : `SAT ${x.code} ${num(x.lot)} lot${ek} LİMİT ${num(x.limit, 2)} TL (günlük) · dolmazsa 17:50'de piyasa`;
  for (const x of P.satis) s.push(sat(x, ''));
  for (const x of P.azalt) s.push(sat(x, ' (azaltma)'));
  for (const x of P.alis) s.push(`AL ${x.code} ${num(x.lot)} lot (≈ ${num(x.fiyat, 2)} TL, kapanış)`);
  if (P.transfer) s.push(P.transfer.yon === 'altina' ? `${ayar.ppfAd()} SAT ≈ ${tl(P.transfer.tutar)} → ${ayar.altinAd()} AL` : `${ayar.altinAd()} SAT ≈ ${tl(P.transfer.tutar)} → ${ayar.ppfAd()} AL`);
  return s.join('\n');
}

function ekranPortfoy() {
  const p = pfOku(), V = degerleme(p);
  let h = head('Portföy', `${trTarih(D.dataDate)} kapanışı`, `<div class="hbtns"><button class="iconbtn" data-act="ayarlar" aria-label="Ayarlar">${ICON.gear}</button><button class="btn sm" data-act="yeniIslem" style="border-radius:6px">+ İşlem</button></div>`);
  if (V.toplam <= 0 && !p.holdings.length) return h + kurulumKarti();
  const kzAcik = V.hisseler.reduce((a, x) => a + (x.eksik ? 0 : x.kz), 0);
  const yil = D.dataDate.slice(0, 4);
  const satislar = p.trades.filter((t) => t.side === 'SAT' && t.date.startsWith(yil));
  const kzGer = satislar.reduce((a, t) => a + (t.pl || 0), 0);
  h += `<div class="hero"><div class="lbl">Portföy değeri</div><div class="big">${num(V.toplam)} <span style="font-size:18px;color:#8C8880;font-weight:600">TL</span></div>
    <div class="grid2" style="margin-top:12px"><div><div class="lbl">Açık kâr/zarar</div><div class="${kzSinif(kzAcik)}" style="font-weight:800;font-size:18px">${kzTl(kzAcik)}</div></div>
    <div><div class="lbl">Gerçekleşen ${yil}</div><div class="${kzSinif(kzGer)}" style="font-weight:800;font-size:18px">${kzTl(kzGer)}</div>${satislar.length ? `<div class="small" style="color:#9A968F">${satislar.length} satış, ${satislar.filter((t) => t.pl > 0).length} kârlı</div>` : ''}</div></div></div>`;

  h += `<h2>Hisseler</h2>`;
  h += V.hisseler.length ? `<div class="card tight">${V.hisseler.map((x) => {
    const s = x.s;
    const durum = !s ? '<span class="chip tut">VERİ YOK</span>' : s.x ? '<span class="chip sat">SAT</span>' : '<span class="chip al">TUT</span>';
    const pay = V.toplam ? x.deger / V.toplam * 100 : 0;
    const kv = (a, b) => `<div><span>${a}</span><b>${b}</b></div>`;
    let ic = '';
    if (s) ic += kv('Son fiyat', num(s.p, 2) + ' TL' + (ayar.gunluk() ? ` · bugün <span class="${s.d >= 0 ? 'up' : 'dn'}">${pct(s.d)}</span>` : ''));
    if (!x.eksik) ic += kv('Maliyet', num(x.cost, 2) + ' TL');
    if (!x.eksik && x.date) {
      const gun = Math.max(0, Math.round((parseIso(D.dataDate) - parseIso(x.date)) / 86400000)), pp = ppfDonem(x.date, D.dataDate), f = x.kzPct - pp;
      ic += kv('Alış', `${kisaTarih(x.date)} · ${gun} gün`) + kv(`PPF aynı sürede${ib('ppffark')}`, `${pct(pp)} · <span class="${f >= 0 ? 'up' : 'dn'}">fark ${puan(f)}</span>`);
    }
    if (s) ic += kv(`Kısa vadeli trend${ib('ema')}`, s.x ? '<span class="dn">aşağı döndü, sat</span>' : '<span class="up">yukarı, tut</span>');
    const tdb = tedbirEtiketi(x.code, true);
    return `<details class="hs"${x.eksik ? ' open' : ''}><summary><div style="min-width:0"><div class="code">${x.code}</div><div class="small sub">${x.eksik ? 'lot/maliyet eksik' : `${num(x.lot)} lot · payı <span class="${pay > ayar.tavan() * 100 ? 'dn' : ''}">${yuzde(pay)}</span>`}</div>${tdb ? `<div style="margin-top:4px">${tdb}</div>` : ''}</div>
      <div class="hs-d"><b>${x.eksik ? '–' : tl(x.deger)}</b>${x.eksik ? '' : `<span class="small ${kzSinif(x.kz)}">${kzTl(x.kz)} · ${pct(x.kzPct)}</span>`}</div>${durum}</summary>
      <div class="hs-ic">${ic}<button class="btn xs ghost" data-act="duzenle" data-kod="${x.code}">Düzenle</button></div></details>`;
  }).join('')}</div>` : `<div class="card note">Elinde hisse yok.</div>`;

  const f = altinFiyat();
  h += `<h2>Boştaki para</h2><div class="card tight">
    <div class="row"><span><span style="color:var(--plat)">■</span> ${ppfEt()} <span class="small muted">(günlük faizle tahmini)</span></span><b>${tl(V.ppf)}</b></div>
    <div class="row"><span><span style="color:var(--gold)">■</span> ${AltinEt()}${p.cash.gold.units ? ` <span class="small muted">${num(p.cash.gold.units, 0)} adet${f ? ' × ' + num(f, 2) : ''}</span>` : ''}</span><b>${tl(V.altin)}</b></div>
    <div class="row"><span class="small sub">Kurala göre şu an</span><span class="small" style="font-weight:700">${payYazi(altinSecimi())}</span></div></div>
    <div class="grid2"><button class="btn ghost sm" data-act="mutabakat" data-ay="">Bakiyeyi düzelt</button><button class="btn ghost sm" data-act="akis">Para ekle / çek</button></div>`;

  if (typeof haneKarti === 'function') h += haneKarti(V);
  h += '<div class="bolum"><h2>Geçmiş</h2></div>';
  // aylık getiri grafiği
  const H = aylikHarita(p);
  const ag = AY3.map((_, i) => { const k = `${yil}-${String(i + 1).padStart(2, '0')}`; return H[k] !== undefined ? H[k] : null; });
  const sonAy = ag.reduce((x, v, i) => (v === null ? x : `${AYLAR[i]} ${pct(v)}`), '');
  h += katla('aylik', `Aylık getiri · ${yil}`, sonAy, (() => {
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

  h += kapananlarHtml(p);
  if (p.trades.length) h += katla('sonislem', 'Son işlemler', kisaTarih(p.trades[0].date), `<div>${p.trades.slice(0, 12).map((t) => `<div class="row"><div><span class="small muted">${kisaTarih(t.date)}</span> <b>${esc(t.code)}</b> <span class="small sub">${t.side === 'TRANSFER' ? tl(t.amount) : (t.azalt ? 'AZALT' : t.side) + ' · ' + num(t.lot) + ' lot · ' + num(t.price, 2) + (t.how === 'limit' ? ' · limit' : '')}</span></div>${t.side === 'SAT' ? `<span class="small ${t.pl >= 0 ? 'up' : 'dn'}" style="font-weight:700">${t.pl >= 0 ? '+' : '−'}${tl(Math.abs(t.pl))}</span>` : ''}</div>`).join('')}</div>`);
  h += dolumKarti(p);
  h += cikisKriteri();
  h += `<div class="grid2"><button class="btn ghost sm" data-act="karne">Karnem</button><button class="btn ghost sm" data-act="csv">İşlemleri indir</button></div>`;
  return h;
}
let KAPANAN_TUM = false;
function kapananlar(p) {
  return p.trades.filter((t) => t.side === 'SAT').map((t) => {
    const net = t.amount - t.fee, maliyet = t.cost ? t.cost * t.lot : net - (t.pl || 0);
    const yuz = maliyet ? (net / maliyet - 1) * 100 : null;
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
  let h = '';
  const goster = KAPANAN_TUM ? K : K.slice(0, 8);
  const gecen = K.filter((x) => x.fark !== null && x.fark > 0).length, kar = K.filter((x) => (x.pl || 0) > 0).length;
  const ortGun = K.filter((x) => x.gun !== null).reduce((a, x, i, A) => a + x.gun / A.length, 0);
  h += `<div>${goster.map((x) => `<div class="row" style="align-items:flex-start"><div style="min-width:0"><div class="code">${esc(x.code)}${x.azalt ? ' <span class="tag">azaltma</span>' : ''}</div>
      <div class="small sub">${x.alis ? kisaTarih(x.alis) + ' → ' : ''}${kisaTarih(x.date)}${x.gun !== null ? ` · ${x.gun} gün` : ''}</div>
      <div class="small muted">PPF aynı sürede ${x.pp !== null ? pct(x.pp) : '–'} · <span class="${(x.fark || 0) >= 0 ? 'up' : 'dn'}">fark ${puan(x.fark)}</span></div></div>
      <div style="text-align:right;white-space:nowrap"><div class="${(x.pl || 0) >= 0 ? 'up' : 'dn'}" style="font-weight:800">${x.yuz !== null ? pct(x.yuz) : '–'}</div><div class="small ${(x.pl || 0) >= 0 ? 'up' : 'dn'}">${(x.pl || 0) >= 0 ? '+' : '−'}${tl(Math.abs(x.pl || 0))}</div></div></div>`).join('')}
    ${K.length > 8 ? `<div class="row" style="justify-content:center"><button class="btn xs ghost" data-act="kapananTum">${KAPANAN_TUM ? 'Daha az göster' : `Tümünü göster (${K.length})`}</button></div>` : ''}</div>
    <div class="note">${K.length} satışın ${kar}'i kârlı; ${gecen}'i aynı sürede PPF'den fazla kazandırdı. Ortalama elde tutma ${Math.round(ortGun)} gün. Sistemin kazancı az sayıdaki büyük kazançtan gelir; tek tek işlemlere değil toplama bak.</div>`;
  return katla('kapanan', 'Kapanan pozisyonlar', `${kar}/${K.length} kârlı`, h);
}
function ayarlarHtml() {
  const bulut = window.BMCloud && window.BMCloud.hazir();
  const kul = bulut ? window.BMCloud.kullanici() : null;
  const el = tedbirElle();
  return `<h3>AYARLAR</h3><div style="display:flex;flex-direction:column;gap:12px">
    ${kaydetSatiri('komIn', virgul(store.get('kom', 0.2), 2), 'ör. 0,2', 'İşlem maliyeti (%, komisyon + fark)')}
    ${kaydetSatiri('ppfAdIn', esc(ayar.ppfAd()), 'ör. ZP8', 'PPF fonu kodu', 'text')}
    ${kaydetSatiri('altinAdIn', esc(ayar.altinAd()), 'ör. ZGOLD', 'Altın fonu kodu', 'text')}
    ${kaydetSatiri('altinStopajIn', virgul(ayar.altinStopaj(), 1), 'ör. 17,5', 'Altın fonu stopaj oranı (%)')}
    <div class="note">Altın fonunun günlük fiyatı motorun listesindeki fonlar için gelir (${esc((cfg('goldCodes', []) || []).join(', '))}). Başka bir fon seçersen GitHub'daki config.json dosyasına da ekle.</div>
    <label class="f" style="flex-direction:row;align-items:center;justify-content:space-between">Görünüm (gece modu)<button class="btn xs ghost" data-act="temaDegis">${TEMA_AD[ayar.tema()] || 'OTOMATİK'}</button></label>
    <div class="note" style="margin-top:-6px">Otomatik: telefonun karanlık modunu izler. Dokundukça Otomatik, Açık, Koyu arasında döner.</div>
    <label class="f" style="flex-direction:row;align-items:center;justify-content:space-between">Günlük değişimi göster<button class="btn xs ${ayar.gunluk() ? '' : 'ghost'}" data-act="gunlukAc">${ayar.gunluk() ? 'AÇIK' : 'KAPALI'}</button></label>
    <div class="note" style="margin-top:-6px">Kapalıyken ana ekranda günlük kâr/zarar yerine aylık sonuç görünür. Sık bakmak kayıp korkusunu büyütür.</div>
    <label class="f" style="flex-direction:row;align-items:center;justify-content:space-between">Durumsal tavsiyeler<button class="btn xs ${ayar.tavsiye() ? '' : 'ghost'}" data-act="tavsiyeAc">${ayar.tavsiye() ? 'AÇIK' : 'KAPALI'}</button></label>
    <details id="tdDetay"><summary class="lbl" style="cursor:pointer">TEDBİRLİ HİSSE EKLE (YEDEK)${el.length ? ` · ${el.length}` : ''}</summary>
      <div class="note" style="margin:8px 0">Tedbirler her akşam KAP ve Borsa İstanbul'dan otomatik alınır. Otomatik bilgi gelmezse ya da aracı kurumda farklı bir tedbir görürsen buraya ekle; bitiş tarihinde kendiliğinden düşer.</div>
      <div class="grid3"><input class="in" id="tdKod" placeholder="KOD" maxlength="6" style="text-transform:uppercase"><select class="in" id="tdLv">${[2, 3, 4, 5, 1].map((l) => `<option value="${l}">${TEDBIR_KISA[l]}</option>`).join('')}</select><input class="in" id="tdSon" type="date"></div>
      <button class="btn ghost sm" style="margin-top:8px;width:100%" data-act="tedbirEkle">EKLE</button><span class="okmsg" id="tdMsg"></span>
      ${el.map((x, i) => `<div class="row"><span><b>${esc(x.code)}</b> <span class="small sub">${TEDBIR_KISA[x.lv]}${x.son ? ' · ' + kisaTarih(x.son) + '\'a kadar' : ''}</span></span><button class="btn xs ghost" data-act="tedbirSil" data-i="${i}">SİL</button></div>`).join('')}
    </details>
    ${bulut ? `<div class="row" style="border:0;padding:0"><span class="small sub">${kul ? 'Bulut yedeği: ' + esc(kul.email || 'açık') : 'Bulut yedeği kapalı'}</span>${kul ? '<button class="btn xs ghost" data-act="cikisYap">ÇIKIŞ</button>' : '<button class="btn xs" data-act="girisYap">GOOGLE İLE GİR</button>'}</div>
      ${kul ? `<div class="row" style="border:0;padding:0"><span class="small sub">Telefon bildirimleri: ${window.BMCloud.bildirimDurumu()}</span><button class="btn xs" data-act="bildirimAc">AÇ</button></div>` : ''}` : '<div class="note">Bulut yedeği ve bildirimler için Firebase kurulumu gerekiyor (KURULUM.md).</div>'}
    <div class="lbl" style="margin-top:4px">YEDEK</div>
    <div class="note" style="margin-top:-6px">"Yedek al" telefonun paylaşım menüsünü açar: Drive'ı seçip kaydet. ${store.get('sonYedek', null) ? `Son yedek: ${kisaTarih(store.get('sonYedek'))}.` : 'Henüz yedek alınmadı.'}</div>
    <div class="grid2"><button class="btn ghost sm" data-act="yedekAl">YEDEK AL</button><button class="btn ghost sm" data-act="yedekYukle">YEDEĞİ YÜKLE</button></div>
    <input type="file" id="yedekDosya" accept="application/json,.json" style="display:none">
    <span class="okmsg" id="yedekMsg"></span>
    <div class="grid2"><button class="btn ghost sm" data-act="sozluk">TERİMLER SÖZLÜĞÜ</button><button class="btn ghost sm" data-act="takvim">TAKVİME EKLE</button></div>
    <button class="btn ghost sm" data-act="gecmis">SİSTEM GEÇMİŞİ (SİMÜLASYON)</button>
    <button class="btn ghost sm" data-act="saglik">SİSTEM DURUMU</button></div>`;
}

let LISTE_MOD = null;
function listeSatirlari(liste, elde, esik) {
  const mx = Math.sqrt(Math.max(...liste.map((x) => x.mom), 1));
  let cizgiKondu = esik === null, h = '';
  liste.forEach((x, i) => {
    const gecmez = esik !== null && x.mom <= esik;
    const kapali = alimaKapali(x.code) && !elde.includes(x.code);
    if (gecmez && !cizgiKondu) { h += `<div class="esik"><i></i>PPF eşiği ${pct(esik)}${ib('ppfesik')}<i></i></div>`; cizgiKondu = true; }
    const soluk = gecmez || kapali;
    const etiket = gecmez ? '<span class="tag" style="background:#ECE9E3;color:#6B6862">PPF altı</span>' : `<span class="tag ${elde.includes(x.code) ? 'elde' : 'yeni'}">${elde.includes(x.code) ? 'Elde' : 'Yeni'}</span>`;
    h += `<div class="lrow${soluk ? ' soluk' : ''}"><span class="rk">${soluk || !x.fRank ? '–' : x.fRank}</span>
<div style="flex:1;min-width:0"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px"><span style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0"><span class="code">${x.code}</span>${etiket}${tedbirEtiketi(x.code, elde.includes(x.code))}${D.stocks[x.code] && D.stocks[x.code].tr ? '<span class="tag">⚠ hızlı yükseliş</span>' : ''}</span><span style="font-size:14px;font-weight:700;color:${soluk ? 'var(--mut)' : x.mom > 0 ? 'var(--upt)' : 'var(--txt)'};white-space:nowrap">${pct(x.mom)}</span></div>
      <div style="display:flex;align-items:center;gap:8px;margin-top:6px"><div class="mbar"><i style="width:${Math.max(6, Math.round(Math.sqrt(Math.max(x.mom, 0)) / mx * 100))}%;${soluk ? 'background:#CFCBC4' : ''}"></i></div><span class="small muted" style="width:60px;text-align:right">${num(x.price, 2)}</span></div></div></div>`;
  });
  if (!cizgiKondu && esik !== null) h += `<div class="esik"><i></i>PPF eşiği ${pct(esik)}<i></i></div>`;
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
  const alt = mod === 'karar' ? `${K.kind === 'erken' ? 'Erken giriş' : 'Ay sonu kararı'} · ${trTarih(K.date)} · ${A.length} uygun hisse` : `Bugünkü sıralama · ${trTarih(D.list.date)}`;
  let h = `<div class="bolum" id="hisseler"><h2>${baslik}</h2><button class="btn xs ghost" data-act="sartlar">Şartlar</button><span>${alt}</span></div>`;
  if (bugunVar) h += `<div class="seg"><button class="${mod === 'bugun' ? 'on' : ''}" data-act="listeMod" data-v="bugun">Bugün</button><button class="${mod === 'karar' ? 'on' : ''}" data-act="listeMod" data-v="karar">${K.kind === 'erken' ? 'Erken giriş' : 'Ay sonu kararı'}</button></div>`;
  h += `<div class="pills" id="sartlar" style="display:none">${[`Hacimde ilk ${U.turnover || 200}`, `Piyasa değerinde ilk ${U.mcap || 300}`, 'Yıldız/Ana Pazar', 'Brüt takas ve üstü tedbir yok', 'Uzun vadeli trend yukarı (200 gün)', 'Kısa vadeli trend yukarı (9/21 gün)', 'Son 60 günde en çok 1 tavan ya da taban', esik !== null ? `12 aylık getiri PPF'nin üstünde (${pct(esik)})` : '12 aylık getiri PPF\'nin üstünde (değer yok)', K.marketOk ? 'Borsa güçlü ✓' : 'Borsa güçlü olmalı ✕'].map((t) => `<span class="pill">${t}</span>`).join('')}</div>`;
  if (!K.marketOk) h += `<div class="banner red">${ICON.warn}<span><b>Borsa zayıf.</b> Güçlenene kadar bu listeden hisse alınmaz${mod === 'bugun' ? '; sıralama bilgi içindir' : ''}.</span></div>`;
  if (D.tedbirInfo && !D.tedbirInfo.ok) h += `<div class="banner red">${ICON.warn}<span>Tedbir verisi bu akşam alınamadı. Almadan önce hissenin tedbir durumunu aracı kurumda kontrol et.</span></div>`;
  if (U.segment && !U.segment.ok) h += `<div class="banner red">${ICON.warn}<span>Pazar bilgisi alınamadı: Alt Pazar ve Yakın İzleme Pazarı süzgeci çalışmıyor. Almadan önce hissenin pazarını kontrol et.</span></div>`;
  const ex = K.excl || {};
  const cikan = [];
  if (ex.mcap && ex.mcap.length) cikan.push(`${ex.mcap.length} hisse piyasa değeri yüzünden`);
  if (ex.segment && ex.segment.length) cikan.push(`${ex.segment.length} hisse pazarı yüzünden (${ex.segment.slice(0, 6).join(', ')}${ex.segment.length > 6 ? '…' : ''})`);
  const listeNotu = `${mod === 'karar' && K.scanned ? `${K.scanned} hisse tarandı. ` : ''}${cikan.length ? `Hacimde ilk ${U.turnover || 200}'den ${cikan.join(', ')} evrene alınmadı. ` : ''}Soluk satırlar alınmaz: ya son 12 ayda (son ay hariç) PPF'yi geçemiyor ya da brüt takas veya daha ağır bir tedbir altında. Tedbir ve pazar bilgisi her akşam KAP ve Borsa İstanbul'dan alınır${D.tedbirInfo && D.tedbirInfo.forDate ? `; ${kisaTarih(D.tedbirInfo.forDate)} işlem günü için` : ''}. "Hızlı yükseliş" son 10 günde %40'tan fazla artışı gösterir.`;
  const kaynak = mod === 'karar' ? K.ranked.slice(0, 15).map((x) => ({ ...x, fRank: fr.get(x.code) || null })) : D.list.ranked.slice(0, 15).map((x) => ({ ...x, fRank: x.fRank || null }));
  h += kaynak.length ? `<div class="card tight">${listeSatirlari(kaynak, elde, esik)}<div class="note" style="padding:4px 0 0">Yüzde, son 12 ayın getirisi (son ay hariç)${ib('mom')}. Borsa güçlenince eşiğin üstündeki en güçlü ${HISSE_SAYISI} hisse alınır.</div><div style="padding-bottom:10px">${nasil('liste', listeNotu, 'Listeye kim girer, kim girmez?')}</div></div>`
    : `<div class="card note">Trend şartlarını geçen hisse yok.</div>`;
  const piyasa = (typeof nabizKarti === 'function' ? nabizKarti() : '') + piyasaGrafigi() + rejimKarti();
  const bas = head('Piyasa', `Borsa ne durumda, hangi hisseler önde · ${trTarih(D.dataDate)}`);
  return D.market.ok || K.isToday || K.kind === 'erken' ? bas + h + piyasa : bas + piyasa + h;
}

function cizgiGrafik(seri, sma, from, to, renk, id, etiket) {
  const W = 326, Hh = 140, all = seri.concat(sma).filter((x) => x !== null && x !== undefined);
  const lo = Math.min(...all) * 0.97, hi = Math.max(...all) * 1.02;
  const pts = (a) => a.map((v, i) => v === null || v === undefined ? null : `${(i * W / (a.length - 1)).toFixed(1)},${(Hh - (v - lo) / (hi - lo) * Hh).toFixed(1)}`).filter(Boolean).join(' ');
  const son = seri[seri.length - 1];
  return `<svg viewBox="0 0 ${W} ${Hh + 18}" width="100%" role="img" aria-label="${etiket}">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${renk}" stop-opacity=".28"/><stop offset="1" stop-color="${renk}" stop-opacity="0"/></linearGradient></defs>
    <line x1="0" y1="${Hh}" x2="${W}" y2="${Hh}" stroke="#E1DDD5"/>
    <polygon points="${pts(seri)} ${W},${Hh} 0,${Hh}" fill="url(#${id})"/>
    <polyline points="${pts(sma)}" fill="none" stroke="#8C8880" stroke-width="1.5" stroke-dasharray="4 4"/>
    <polyline points="${pts(seri)}" fill="none" stroke="${renk}" stroke-width="2.4" stroke-linejoin="round"/>
    <circle cx="${W - 4}" cy="${(Hh - (son - lo) / (hi - lo) * Hh).toFixed(1)}" r="5" fill="${renk}" stroke="#fff" stroke-width="2"/>
    <text x="0" y="${Hh + 15}" fill="#8C8880" font-size="11">${kisaTarih(from)} ${from.slice(0, 4)}</text>
    <text x="${W}" y="${Hh + 15}" fill="#8C8880" font-size="11" text-anchor="end">${kisaTarih(to)} ${to.slice(0, 4)}</text></svg>`;
}
const grafik = (c) => cizgiGrafik(c.gram, c.sma, c.from, c.to, '#C98A1A', 'ga', 'Gram altın ve 200 günlük ortalaması');
function piyasaGrafigi() {
  const m = D.market, c = m.chart; if (!c || !c.xu || c.xu.length < 2) return '';
  const gereken = m.ok ? `+%${nf(1).format(m.diffPct)}` : `+%${nf(1).format((m.sma200 / m.xu100 - 1) * 100)}`;
  return `<div class="card"><div class="h2row" style="align-items:center"><span class="ct">BIST 100${ib('sma200')}</span><span class="badge2 ${m.ok ? 'green' : 'amber'}">${m.ok ? 'Borsa güçlü' : 'Borsa zayıf'}</span></div>
    <div style="display:flex;gap:14px;font-size:12px;color:var(--mut);margin:8px 0"><span><span style="color:#111111">━</span> BIST 100</span><span><span style="color:#8C8880">┅</span> 200 günlük ortalama</span></div>
    ${cizgiGrafik(c.xu, c.sma, c.from, c.to, '#111111', 'gx', 'BIST 100 ve 200 günlük ortalaması')}
    <div class="grid3" style="margin-top:12px"><div class="kutu"><div class="k1">BIST 100</div><div class="k2">${num(m.xu100)}</div></div><div class="kutu"><div class="k1">Ortalama</div><div class="k2">${num(m.sma200)}</div></div><div class="kutu" style="background:${m.ok ? '#E9F8EF' : '#FFF4E5'}"><div class="k1">${m.ok ? 'Üstünde' : 'Gereken'}</div><div class="k2" style="color:${m.ok ? '#15803D' : '#B45309'}">${gereken}</div></div></div>
    <div class="note" style="margin-top:10px">Kalın çizgi kesikli çizginin <b style="color:var(--txt)">üstündeyken</b> hisse alınır.${m.ok ? '' : ' Ay içinde ortalamanın üstünde kapanırsa ertesi gün erken giriş listesi çıkar.'}</div></div>`;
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
  const satir = (x) => `<div class="ar${x.k === sec.k ? ' en' : ''}"><span class="ar-k"><b>${x.k}</b><small>${AR_AD[x.k] || ''}${x.k === simdi ? ' · kullandığın' : ''}</small></span><span>${x.faz < 0.05 ? 'yok' : '%' + y1(x.faz)}</span><span>${isg(x.d12)}</span><span>${x.vergi ? '%' + virgul(x.vergi, 1) : 'yok'}</span></div>`;
  const s1 = !S ? '' : sec.k === 'ALTIN.S1' ? `<div class="ar-s1"><b>Dikkat:</b> bu fark büyüyüp küçülür. Son 2 yılda %${y1(S.min)} ile %${y1(S.max)} arasında gezdi. %${virgul(S.esik, 0)} üstüne çıkarsa öneri fona döner.</div>`
    : `<div class="ar-s1"><b>ALTIN.S1 neden değil?</b> Vergisi yok ama bugün altından %${y1(S.prim)} pahalı. Bu fark erirse vergi avantajı boşa gider. <b class="nw">${num(S.limit, 2)} TL</b> altına inerse en uygunu o olur (şimdi ${num(S.p, 2)} TL).</div>`;
  const alt = simdi === sec.k ? '<div class="small sub" style="margin-top:12px">Uygulama zaten bunu kullanıyor.</div>'
    : elde ? `<div class="small sub" style="margin-top:12px;line-height:1.5">Elinde ${esc(simdi)} var. Yalnız bunun için satıp değiştirme: kazançtan vergi kesilir. Bir sonraki altın alımında geçersin.</div>`
      : `<div style="margin-top:12px"><button class="btn sm" data-act="aracSec" data-k="${sec.k}">${sec.k} kullan</button></div>`;
  return `<div class="card" id="arac"><span class="ct">Altını neyle alayım?</span>
    <div class="ar-c"><b>${sec.k}</b><span>${num(sec.p, 2)} TL${A.date === D.dataDate ? '' : ` · ${kisaTarih(A.date)}`}</span></div>
    <div class="small sub" style="margin-top:4px;line-height:1.5">${neden}</div>
    <div class="ar h"><span></span><span>Altından pahalı</span><span>1 yılda altına göre</span><span>Kazanç vergisi</span></div>${L.map(satir).join('')}
    ${s1}${alt}
    ${nasil('arac', `Dördü de borsada hisse gibi alınır, evde altın saklamazsın. <b>Altından pahalı:</b> fiyatın, içindeki altının değerinden ne kadar yüksek olduğu. ALTIN.S1'de tam hesaptır (1 adet = 0,01 gram); fonlarda, son 2 yılda altına en yakın işlem gördüğü seviyeye göre yaklaşıktır. <b>1 yılda altına göre:</b> altından kaç puan fazla ya da az kazandırdı. <b>Seçim:</b> ALTIN.S1 altından en çok %${S ? virgul(S.esik, 0) : 4} pahalıysa o; değilse fonlardan pahalı olmayanı, eşitlikte altını en yakından izleyeni. Fonların yıllık ücreti ${Object.entries(AR_GIDER).map(([k, v]) => `${k} %${String(v).replace('.', ',')}`).join(', ')}; fiyatın içindedir. Vergi oranları değişebilir, alırken kontrol et. <b>Altın madeni hisseleri</b> burada yok: onlar altın değil, şirkettir; altın çıkarken düşebilirler. Bu kart yalnız aracı seçer; altın mı PPF mi kararını değiştirmez. Fiyatlar: Borsa İstanbul bülteni, ${kisaTarih(A.date)}. Yatırım tavsiyesi değildir.`, 'Nasıl seçiliyor?')}</div>`;
}
function ekranAltin() {
  const G = D.gold, P = ppfDurum(), p = pfOku(), B = bostaDurum(p), sec = B.secim;
  const V = degerleme(p);
  const ay = AYLAR[parseIso(G.decision.date).getMonth() === 11 ? 0 : parseIso(G.decision.date).getMonth() + 1];
  let h = head('Altın ve PPF', `Boştaki para nerede duracak · ${trTarih(D.dataDate)}`);
  const kutu = (a, b, renk = '#fff') => `<div style="padding:12px;border-radius:6px;background:rgba(255,255,255,.08)"><div style="font-size:11px;opacity:.75">${a}</div><div style="font-size:22px;font-weight:700;margin-top:4px;color:${renk}">${b}</div></div>`;
  h += `<div class="hero gold"><div class="lbl">${ay.toLocaleUpperCase('tr-TR')} KARARI</div>
    <div style="font-size:30px;font-weight:700;margin-top:8px">${sec === null ? 'PPF getirisini gir' : bostaKisa(B)}</div>
    <div class="sub small" style="margin-top:4px">${kisaTarih(G.decision.date)} kapanışına göre, ay boyunca geçerli. Önceki ay: ${B.onceki === 'ALTIN' ? 'altın fonu' : 'PPF'}.</div>
    ${bostaNeden(B) ? `<div class="sub small" style="margin-top:4px">Neden: ${bostaNeden(B)}.</div>` : ''}
    <div class="grid2" style="margin-top:16px">${kutu(`${ppfEt()} · 12 ay net`, B.ppf !== null ? pct(B.ppf) : '–')}${kutu('Altın fonu · 12 ay net', pct(B.net), '#F6C877')}</div>
    <div class="sub small" style="margin-top:10px">Gram altın brüt ${pct(G.decision.ret12m)}. Geçiş için en az ${virgul(B.pay, 0)} puan fark gerekir.</div></div>`;
  if (B.fark !== null) {
    const x = Math.max(3, Math.min(97, (B.fark + 40) / 80 * 100)), bL = (40 - B.pay) / 80 * 100, bW = B.pay * 2 / 80 * 100;
    h += `<div class="card"><div class="h2row" style="align-items:center"><span class="ct">Hangisi önde?${ib('bosta')}</span><b>${B.fark > 0 ? 'Altın' : 'PPF'} ${nf(1).format(Math.abs(B.fark))} puan önde</b></div>
      <div style="position:relative;height:56px;margin-top:14px">
        <div style="position:absolute;left:0;right:0;top:20px;height:10px;border-radius:5px;background:linear-gradient(90deg,var(--kz1) 0 ${bL}%,var(--kz2) ${bL}% ${bL + bW}%,var(--kz3) ${bL + bW}% 100%)"></div>
        <div style="position:absolute;left:${bL}%;width:${bW}%;top:14px;height:22px;border-radius:6px;border:1.5px dashed #6B6862"></div>
        <div style="position:absolute;left:${x}%;top:10px;width:30px;height:30px;margin-left:-15px;border-radius:15px;background:${B.fark > 0 ? '#C98A1A' : '#111111'};border:3px solid #fff;box-shadow:0 4px 10px rgba(0,0,0,.25)"></div>
        <div style="position:absolute;left:${x}%;top:42px;width:60px;margin-left:-30px;text-align:center;font-size:12px;font-weight:700;color:${B.fark > 0 ? '#B7791F' : '#111111'}">${B.fark >= 0 ? '+' : '−'}${nf(1).format(Math.abs(B.fark))}</div></div>
      <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--mut);margin-top:6px"><span>PPF önde</span><span>±${virgul(B.pay, 0)} yerinde kal</span><span>Altın önde</span></div>${nasil('kural', `Ayın son işlem günü altın fonunun 12 aylık <b>net</b> getirisi (yıllık gider %${virgul(cfg('goldFeePct', 0.35), 2)} ve stopaj %${virgul(ayar.altinStopaj(), 1)} düşülmüş; oranı Ayarlar'dan değiştirebilirsin) PPF'nin net getirisiyle karşılaştırılır. Fark ${virgul(B.pay, 0)} puanı aşmazsa para yerinde kalır; aşarsa öndekine geçilir. Karar ay boyunca değişmez. Ek kural: reel faiz eksiyse (faiz enflasyonun altında) para bu karşılaştırmaya bakılmadan altında durur.`, 'Kural nasıl işliyor?')}</div>`;
  }
  if (B.reel) {
    const r = B.reel, ayAd = r.cpiMonth ? `${AYLAR[Number(r.cpiMonth.slice(5)) - 1]} ${r.cpiMonth.slice(0, 4)}` : '';
    h += `<div class="card"><div class="h2row" style="align-items:center"><span class="ct">Reel faiz${ib('reel')}</span><span class="badge2 ${r.on ? 'gold' : 'blue'}">${r.on ? 'Eksi · altın' : 'Artı · kural devrede değil'}</span></div>
      <div class="grid3" style="margin-top:12px"><div class="kutu"><div class="k1">PPF faizi${ib('tlref')}</div><div class="k2">%${virgul(r.rate, 1)}</div></div><div class="kutu"><div class="k1">12 ay enflasyon</div><div class="k2">%${virgul(r.infl12, 1)}</div></div><div class="kutu"><div class="k1">Reel faiz</div><div class="k2 ${r.real < 0 ? 'dn' : 'up'}">${r.real >= 0 ? '+' : '−'}${virgul(Math.abs(r.real), 1)}</div></div></div>
      <div class="note" style="margin-top:10px">${r.on ? 'Faiz enflasyonun altında: TL\'de durmak alım gücü kaybettirir. Boştaki para, 12 aylık karşılaştırmaya bakılmadan altın fonunda durur.' : 'Faiz enflasyonun üstünde: karar 12 aylık getiri karşılaştırmasıyla verilir. Faiz enflasyonun altına inerse boştaki para altına geçer.'} Enflasyon: ${ayAd} itibarıyla son 12 ay (TÜİK, TCMB sitesinden).</div></div>`;
  }
  h += `<div class="card"><div class="h2row"><span class="ct">Gram altın · 1 yıl</span><b>${num(G.today.gram)} TL</b></div>
    <div style="display:flex;gap:14px;font-size:12px;color:var(--mut);margin:6px 0 8px"><span><span style="color:#C98A1A">━</span> Gram altın</span><span><span style="color:#8C8880">┅</span> 200 günlük ortalama (bilgi)</span></div>${grafik(G.chart)}</div>`;
  h += aracKart(p);
  const fon = G.funds || {}, af = fon[ayar.altinAd()];
  h += `<div class="card tight"><div class="lrow"><span class="av" style="background:#E4E1DB;color:#111111">${esc(ayar.ppfAd()).slice(0, 4)}</span><div style="flex:1"><div style="font-size:14px;font-weight:600">PPF</div><div class="small muted">Günlük faizle tahmini</div></div><b>${tl(V.ppf)}</b></div>
    <div class="lrow"><span class="av" style="background:#FDF3E3;color:#B7791F">${esc(ayar.altinAd()).slice(0, 5)}</span><div style="flex:1"><div style="font-size:14px;font-weight:600">${AltinEt()}</div><div class="small muted">${af ? `Son fiyat ${num(af.p, 2)} TL` : ''}</div></div><b style="${V.altin > 0.5 ? '' : 'color:#8C8880'}">${tl(V.altin)}</b></div></div>`;
  const kay = P.kaynak === 'elle' ? `Senin girdiğin değer kullanılıyor (brüt %${virgul(P.brut, 1)}).` : P.kaynak === 'evds' ? (D.ppf && D.ppf.basis === 'tlref' ? `Otomatik değer TLREF'ten (Türk Lirası gecelik referans faizi) hesaplanıyor; para piyasası fonlarının getirisi bu faizi yakından izler.` : `Otomatik değer bir tahmin: EVDS mevduat faizinden, fonun gerçek getirisinin biraz altında kalacak şekilde hesaplandı.`) + ` Ay sonunda fon sayfasındaki gerçek 1 yıllık getiriyi girersen o ay için o kullanılır.` : `Otomatik değer alınamadı. Fon sayfasındaki 1 yıllık getiriyi gir.`;
  h += katla('ppfgir', 'PPF getirisini elle gir', P.kaynak === 'elle' ? 'elle girildi' : P.kaynak ? 'otomatik' : 'gerekli', `<div style="display:flex;flex-direction:column;gap:8px">${kaydetSatiri('ppfIn', P.kaynak === 'elle' ? virgul(P.brut, 1) : '', 'ör. 46,9', `${ppfEt()} fonunun son 1 yıllık getirisi (%)`)}
    <div class="small muted" style="line-height:1.5">${kay} Bu değer hem altın kararında hem de hisse seçiminde (12 aylık getiri PPF'yi geçmeli) kullanılır.</div></div>`, P.kaynak === null);
  return h;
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
const TAKVIM_KARAR = ['İvme · ay sonu kararı', 'Uygulamayı aç: yeni ayın listesi ve altın/PPF kararı. Veri 19:30 civarı gelir.'];
const TAKVIM_ISLEM = ['İvme · işlem günü', 'Satışlar sabah limitli emirle, alımlar kapanışa yakın. Uygulamadaki yapılacaklar listesini aç.'];
function takvimHtml() {
  const k = D.nextMonthEnd, x = sonrakiIsGunu(k), gunler = takvimGunleri();
  return `<h3>TAKVİME EKLE</h3><div class="small sub" style="line-height:1.5">Sıradaki karar ${trTarih(k, true)}, işlem günü ${trTarih(x, true)}.</div>
    <a class="btn" href="${gTakvim(TAKVIM_KARAR[0], TAKVIM_KARAR[1], k, '194500', '201500', -1)}" target="_blank" rel="noopener">Ay sonu kararı · her ayın son iş günü 19:45</a>
    <a class="btn ghost" href="${gTakvim(TAKVIM_ISLEM[0], TAKVIM_ISLEM[1], x, '095000', '101000', 1)}" target="_blank" rel="noopener">İşlem günü · her ayın ilk iş günü 09:50</a>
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
function pencereAc(tip, veri) { SHEET = { tip, veri }; pencereCiz(); }
function pencereKapat() { SHEET = null; const s = document.getElementById('sheet'); if (s) s.remove(); }
function pencereCiz() {
  let s = document.getElementById('sheet');
  if (!s) { s = document.createElement('div'); s.id = 'sheet'; document.body.appendChild(s); }
  const { tip, veri } = SHEET; const kom = ayar.kom();
  let ic = '', kaydetYok = false, dugme = 'Kaydet';
  if (tip === 'islem') {
    const limitli = veri.tur === 'SAT' && veri.limit && !veri.tf;
    ic = `<h3>${veri.tur === 'AL' ? 'ALIŞI KAYDET' : veri.azalt ? 'AZALTMAYI KAYDET' : 'SATIŞI KAYDET'}</h3>
      ${veri.emir ? `<div class="emir"><code>${esc(veri.emir)}</code><button data-act="kopyalaTek" data-txt="${esc(veri.emir)}" aria-label="Emri kopyala">Kopyala</button></div>` : ''}
      ${veri.sabitKod ? `<div class="code" style="font-size:22px">${veri.code}</div>` : `<div class="seg"><button class="${veri.tur === 'AL' ? 'on' : ''}" data-act="turSec" data-v="AL">AL</button><button class="${veri.tur === 'SAT' ? 'on' : ''}" data-act="turSec" data-v="SAT">SAT</button></div>
      <label class="f">Hisse kodu<input class="in" id="shKod" value="${veri.code || ''}" autocapitalize="characters" style="text-transform:uppercase" maxlength="6"></label>`}
      ${limitli ? `<div class="seg"><button class="${veri.nasil !== 'kapanis' ? 'on' : ''}" data-act="nasilSec" data-v="limit">LİMİTTEN DOLDU</button><button class="${veri.nasil === 'kapanis' ? 'on' : ''}" data-act="nasilSec" data-v="kapanis">KAPANIŞTA SATTIM</button></div>` : ''}
      <div class="grid2"><label class="f">Lot<input class="in" id="shLot" inputmode="numeric" value="${veri.lot || ''}"></label><label class="f">Fiyat (TL)<input class="in" id="shFiyat" inputmode="decimal" value="${veri.fiyat ? virgul(veri.fiyat, 2) : ''}"></label></div>
      <label class="f">Tarih<input class="in" id="shTarih" type="date" value="${veri.tarih || bugunIso()}"></label>
      <div class="small sub">${limitli ? (veri.nasil === 'kapanis' ? 'Gerçekleşen satış fiyatını yaz. ' : `Limit emrin ${num(veri.limit, 2)} TL'den doldu. `) : ''}${veri.sabitKod ? 'Lot ve fiyat emirdeki gibi hazır; gerçekleşen farklıysa düzelt. ' : 'Gerçekleşen lot ve fiyatı yaz. '}Masraf %${nf(2).format(kom * 100)} olarak hesaplanır.</div>`;
  } else if (tip === 'transfer') {
    ic = `<h3>${veri.yon === 'altina' ? 'PPF → ALTIN FONU' : 'ALTIN FONU → PPF'}</h3>
      <label class="f">Aktarılan tutar (TL)<input class="in" id="shTutar" inputmode="decimal" value="${Math.round(veri.tutar)}"></label>
      <label class="f">Tarih<input class="in" id="shTarih" type="date" value="${bugunIso()}"></label>`;
  } else if (tip === 'toplu') {
    ic = `<h3>HEPSİNİ YAPTIM</h3><div class="small sub">Aşağıdaki işlemler planlanan lotla kaydedilecek; satışlar limit fiyatıyla. Bir satış kapanışta ya da farklı fiyattan gerçekleştiyse önce onu tek tek "Yaptım" ile gir.</div>
      <div class="card tight" style="margin:0">${veri.satirlar.map((x) => `<div class="row"><span class="small">${esc(x)}</span></div>`).join('')}</div>
      <label class="f">Tarih<input class="in" id="shTarih" type="date" value="${bugunIso()}"></label>`;
  } else if (tip === 'duzenle') {
    ic = `<h3>${veri.code} · DÜZENLE</h3>
      <div class="grid2"><label class="f">Lot<input class="in" id="shLot" inputmode="numeric" value="${veri.eksik ? '' : veri.lot}"></label><label class="f">Ortalama maliyet (TL)<input class="in" id="shFiyat" inputmode="decimal" value="${veri.eksik ? '' : virgul(veri.cost, 2)}"></label></div>
      <div class="small sub">Satış yaptıysan "+ İŞLEM" ile SAT kaydı gir; burası sadece düzeltme içindir.</div>
      <button class="btn ghost sm" data-act="hisseSil">HİSSEYİ PORTFÖYDEN KALDIR</button>`;
  } else if (tip === 'mutabakat') {
    ic = `<h3>${veri.ay ? 'AY SONU MUTABAKATI' : 'BAKİYEYİ DÜZELT'}</h3><div class="small sub">Aracı kurum ekranındaki güncel değerleri yaz. Bilmediğin alanı boş bırakırsan değişmez.</div>
      <label class="f">${ppfEt()} bakiyesi (TL) <span class="muted">· uygulamada ${tl(veri.ppf)}</span><input class="in" id="shPpf" inputmode="decimal" placeholder="${Math.round(veri.ppf)}"></label>
      <label class="f">${altinEt()} adedi <span class="muted">· uygulamada ${num(veri.units, 0)}</span><input class="in" id="shAdet" inputmode="decimal" placeholder="${Math.round(veri.units)}"></label>
      ${altinFiyat() ? '' : `<label class="f">ya da ${altinEt()} bakiyesi (TL) <span class="muted">· uygulamada ${tl(veri.altin)}</span><input class="in" id="shAltin" inputmode="decimal" placeholder="${Math.round(veri.altin)}"></label>`}
      <div class="small sub">Hisse lotları işlem kayıtlarından gelir; farklıysa Portföy'de hisseyi düzenle.</div>`;
  } else if (tip === 'akis') {
    ic = `<h3>PARA EKLE / ÇEK</h3>
      <div class="seg"><button class="${veri.yon !== 'cek' ? 'on' : ''}" data-act="akisYon" data-v="ekle">EKLE</button><button class="${veri.yon === 'cek' ? 'on' : ''}" data-act="akisYon" data-v="cek">ÇEK</button></div>
      <label class="f">Tutar (TL)<input class="in" id="shTutar" inputmode="decimal" value="${veri.tutar ? num(veri.tutar) : ''}"></label>
      <div class="small sub">Eklenen para önce PPF'ye yazılır; kural altın diyorsa Bugün ekranında geçiş işlemi çıkar. Getiri hesabında ayrı tutulur.</div>`;
  } else if (tip === 'yedekOnay') {
    ic = `<h3>YEDEĞİ YÜKLE</h3><div class="small sub" style="line-height:1.5">Yedekteki portföy yüklenecek ve telefondaki mevcut portföyün yerini alacak.</div>`; dugme = 'Yükle';
  } else if (tip === 'bilgi') {
    const x = SOZLUK[veri.k] || ['', ''];
    ic = `<h3>${esc(x[0])}</h3><div style="font-size:15px;line-height:1.6;color:var(--sub)">${esc(x[1])}</div><button class="btn ghost sm" data-act="sozluk">Tüm terimler</button>`; kaydetYok = true;
  } else if (tip === 'sozluk') {
    ic = `<h3>TERİMLER SÖZLÜĞÜ</h3><dl class="sozluk">${Object.values(SOZLUK).map((x) => `<dt>${esc(x[0])}</dt><dd>${esc(x[1])}</dd>`).join('')}</dl>`; kaydetYok = true;
  } else if (tip === 'takvim') { ic = takvimHtml(); kaydetYok = true;
  } else if (tip === 'ayarlar') { ic = ayarlarHtml(); kaydetYok = true;
  } else if (tip === 'karne') { ic = karneHtml(veri.yil); kaydetYok = true;
  } else if (tip === 'saglik') { ic = saglikHtml(); kaydetYok = true;
  } else if (tip === 'gecmis') { ic = gecmisHtml(); kaydetYok = true; }
  s.innerHTML = `<div class="sheet-bg" data-act="kapat"></div><div class="sheet" role="dialog" aria-modal="true">${ic}
    <div class="msg dn small" id="shMsg"></div>
    ${kaydetYok ? '<button class="btn ghost" data-act="kapat">Kapat</button>' : `<div class="grid2"><button class="btn ghost" data-act="kapat">Vazgeç</button><button class="btn" data-act="shKaydet">${dugme}</button></div>`}</div>`;
}
function pencereKaydet() {
  const { tip, veri } = SHEET; const p = pfOku();
  const v = (id) => (document.getElementById(id) || {}).value;
  const hata = (m) => { document.getElementById('shMsg').textContent = m; };
  if (tip === 'islem') {
    const code = veri.sabitKod ? veri.code : String(v('shKod') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const lot = sayiOku(v('shLot')), fiyat = sayiOku(v('shFiyat')), tarih = v('shTarih') || bugunIso();
    if (!code) return hata('Hisse kodunu yaz.');
    if (!D.stocks[code] && veri.tur === 'AL') return hata(`${code} bulunamadı. Kodu kontrol et.`);
    if (!lot || lot <= 0 || !fiyat || fiyat <= 0) return hata('Lot ve fiyatı yaz.');
    if (veri.tur === 'SAT' && !p.holdings.find((x) => x.code === code)) return hata(`${code} portföyünde yok.`);
    const nasil = veri.tur === 'SAT' && veri.limit ? (veri.tf ? 'kapanis' : veri.nasil === 'kapanis' ? 'kapanis' : (Math.abs(fiyat - veri.limit) < 0.005 ? 'limit' : 'elle')) : null;
    islemKaydet(p, { tur: veri.tur, code, lot: Math.round(lot), fiyat, tarih, nasil, azalt: !!veri.azalt });
  } else if (tip === 'transfer') {
    const t = sayiOku(v('shTutar')); if (!t || t <= 0) return hata('Tutarı yaz.');
    islemKaydet(p, { tur: veri.yon === 'altina' ? 'ALTINA' : 'PPFYE', tutar: t, tarih: v('shTarih') || bugunIso() });
  } else if (tip === 'toplu') {
    const tarih = v('shTarih') || bugunIso(), P = veri.P;
    for (const s of P.satis) islemKaydet(p, { tur: 'SAT', code: s.code, lot: s.lot, fiyat: s.tf ? s.fiyat : s.limit, tarih, nasil: s.tf ? 'kapanis' : 'limit' });
    for (const s of P.azalt) islemKaydet(p, { tur: 'SAT', code: s.code, lot: s.lot, fiyat: s.tf ? s.fiyat : s.limit, tarih, nasil: s.tf ? 'kapanis' : 'limit', azalt: true });
    for (const a of P.alis) islemKaydet(p, { tur: 'AL', code: a.code, lot: a.lot, fiyat: a.fiyat, tarih });
    if (P.transfer) islemKaydet(p, { tur: P.transfer.yon === 'altina' ? 'ALTINA' : 'PPFYE', tutar: P.transfer.tutar, tarih });
  } else if (tip === 'duzenle') {
    const h = p.holdings.find((x) => x.code === veri.code); const lot = sayiOku(v('shLot')), cost = sayiOku(v('shFiyat'));
    if (!lot || lot <= 0 || !cost || cost <= 0) return hata('Lot ve maliyeti yaz.');
    h.lot = Math.round(lot); h.cost = cost; delete h.eksik;
  } else if (tip === 'mutabakat') {
    const a = sayiOku(v('shPpf')), u = sayiOku(v('shAdet')), b = sayiOku(v('shAltin'));
    if ([a, u, b].some((x) => x !== null && x < 0)) return hata('Negatif değer olamaz.');
    if (a !== null) p.cash.ppf = { tl: a, date: D.dataDate };
    if (u !== null) { p.cash.gold.units = u; p.cash.gold.tl = 0; }
    if (b !== null && u === null) { p.cash.gold = { units: 0, tl: b, gram: D.gold.today.gram }; }
    if (veri.ay) p.mutabakat[veri.ay] = true;
  } else if (tip === 'akis') {
    const t = sayiOku(v('shTutar')); if (!t || t <= 0) return hata('Tutarı yaz.');
    const tutar = veri.yon === 'cek' ? -t : t;
    if (tutar > 0) bosParayaEkle(p, tutar, 0); else bosParadanDus(p, -tutar);
    p.flows.push({ date: D.dataDate, amount: tutar });
    if (veri.hane && tutar > 0 && typeof hnEklendi === 'function') hnEklendi(tutar);
  } else if (tip === 'yedekOnay') {
    store.set('pf', veri.pf); if (veri.ayar) for (const [k, x] of Object.entries(veri.ayar)) if (x !== undefined && x !== null) store.set(k, x);
    pencereKapat(); ciz(); return;
  }
  pfYaz(p); pencereKapat(); ciz();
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
  const izgara = [1, 2, 5, 10, 20].map((v) => `<line x1="0" y1="${Y(v)}" x2="${W}" y2="${Y(v)}" stroke="#E1DDD5"/><text x="2" y="${Number(Y(v)) - 3}" fill="#8C8880" font-size="10">×${v}</text>`).join('');
  const yillar = [0, 2, 4, 6, 8, 10].map((y) => `<text x="${X(y * 12)}" y="${Hh + 14}" fill="#8E959E" font-size="10" text-anchor="${y === 0 ? 'start' : y === 10 ? 'end' : 'middle'}">${y}. yıl</text>`).join('');
  const benim = n.length ? `<polyline points="0,${Y(1)} ${n.map((q) => `${X(q.ay)},${Y(Math.max(0.61, Math.min(24.5, q.v)))}`).join(' ')}" fill="none" stroke="#111111" stroke-width="2.4"/><circle cx="${X(n[n.length - 1].ay)}" cy="${Y(Math.max(0.61, Math.min(24.5, n[n.length - 1].v)))}" r="4" fill="#111111"/>` : '';
  let yorum = 'Senin çizgin, ilk ay tamamlanınca görünür.';
  if (n.length) {
    const son = n[n.length - 1], i = Math.min(40, Math.round(son.ay / 3));
    const yer = son.v < BANT.p10[i] ? 'bandın altında: testteki kötü senaryolardan da zayıf. Disiplini kontrol et; kurallar uygulanıyorsa sabret.' : son.v > BANT.p90[i] ? 'bandın üstünde: iyi senaryoların da önünde. Şanslı bir dönem; beklentiyi yükseltme.' : son.v < BANT.p50[i] ? 'bandın içinde, ortanın altında: normal aralıkta.' : 'bandın içinde, ortanın üstünde: normal aralıkta.';
    yorum = `${son.ay}. ay: reel ×${virgul(son.v, 2)} — ${yer}`;
  }
  return `<div style="margin-top:8px"><svg viewBox="0 0 ${W} ${Hh + 18}" width="100%" role="img" aria-label="10 yıllık senaryo bandı ve portföyün yeri">
      ${izgara}<polygon points="${ust.join(' ')} ${alt.join(' ')}" fill="rgba(216,179,90,.16)"/>
      <polyline points="${orta}" fill="none" stroke="#D8B35A" stroke-width="1.6" stroke-dasharray="5 4"/>${benim}${yillar}</svg>
      <div style="display:flex;gap:12px;font-size:11px;color:var(--sub);margin-top:6px;flex-wrap:wrap"><span><span style="color:#D8B35A">▮</span> iyi–kötü aralığı (%90–%10)</span><span><span style="color:#D8B35A">┅</span> orta senaryo</span><span><span style="color:#111111">━</span> sen</span></div>
      <div class="small" style="margin-top:8px;line-height:1.5">${yorum}</div>
      <div class="note" style="margin-top:6px">Enflasyondan arındırılmış. Bant testteki aylık getirilerden üretilen 20.000 rastgele yoldan çizildi; temkin için yılda 4 puan düşüldü. Orta senaryo yılda reel ≈%23, kötü ≈%12. ${yol.tufe ? (n.some((q) => q.tahmin) ? 'Henüz açıklanmayan ayların enflasyonu son ayınki gibi varsayıldı.' : '') : 'Enflasyon verisi alınamadı; çizgi nominal.'}</div></div>`;
}
function karneHtml(yil) {
  const p = pfOku(), H = aylikHarita(p), G = golgeHarita();
  const sen = donemGetirisi(H, yil), sis = donemGetirisi(G, yil);
  const t = p.trades.filter((x) => x.date.startsWith(yil) && x.side !== 'TRANSFER');
  const sat = t.filter((x) => x.side === 'SAT');
  const masraf = t.reduce((a, x) => a + (x.fee || 0), 0);
  const buYil = yil === D.dataDate.slice(0, 4);
  const satir = (a, b) => `<div class="row"><span class="small sub">${a}</span><b>${b}</b></div>`;
  return `<h3>KARNEM</h3>
    <div class="kr-b"><h4>Kazandırıyor mu?</h4>${karneDeger(p)}</div>
    <div class="kr-b"><h4>Kurala uyuyor muyum?</h4>${karneSurec(p, degerleme(p)).html}</div>
    <div class="kr-b"><h4>Yıl özeti</h4><div class="seg"><button class="${!buYil ? 'on' : ''}" data-act="karneYil" data-v="${Number(D.dataDate.slice(0, 4)) - 1}">${Number(D.dataDate.slice(0, 4)) - 1}</button><button class="${buYil ? 'on' : ''}" data-act="karneYil" data-v="${D.dataDate.slice(0, 4)}">${D.dataDate.slice(0, 4)}</button></div>
    <div class="card tight" style="margin:0">
      ${satir('Senin getirin', sen !== null ? pct(sen) : 'kayıt yok')}
      ${satir('Sistem (sanal portföy)', sis !== null ? pct(sis) : 'kayıt yok')}
      ${sen !== null && sis !== null ? satir('Fark', pct(sen - sis)) : ''}
      ${buYil && D.ppf && D.ppf.ytd !== null ? satir('PPF (EVDS tahmini)', pct(D.ppf.ytd)) : ''}
      ${buYil && D.xuYtd !== null && D.xuYtd !== undefined ? satir('BIST100', pct(D.xuYtd)) : ''}
      ${satir('İşlem sayısı', `${t.length} (${sat.length} satış, ${sat.filter((x) => x.pl > 0).length} kârlı)`)}
      ${satir('Gerçekleşen kâr/zarar', tl(sat.reduce((a, x) => a + (x.pl || 0), 0)))}
      ${satir('Tahmini işlem maliyeti', tl(masraf))}</div>
    <div class="note">${sen !== null && sis !== null && Math.abs(sen - sis) > 3 ? 'Sistemle aran 3 puandan fazla. Sebebi çoğunlukla geciken satışlar, atlanan hisseler ya da kuraldışı işlemlerdir.' : ''}</div></div>
    <details class="yol-d kr-y" data-kat="yol10"${ACIK.yol10 ? ' open' : ''}><summary>10 yıllık yol haritası</summary>${yolHaritasi(p)}</details>
    <div class="note">İyi bir süreç her ay kazandırmaz, ama kötü bir süreç uzun vadede zarar yazar. Yatırım tavsiyesi değildir.</div>`;
}
function saglikHtml() {
  const hl = D.health || {}, k = hl.sources || {}, c = hl.checks || {};
  const runs = (hl.runs || []).slice(-6).reverse();
  const durum = (o) => !o ? '–' : o.ok ? '<span class="up">✓ çalışıyor</span>' : `<span class="dn">✕ ${esc(o.msg || 'hata')}</span>`;
  const bul = window.BMCloud && window.BMCloud.hazir();
  const pz = k.pazar, td = k.tedbir;
  return `<h3>SİSTEM DURUMU</h3>
    <div class="card tight" style="margin:0">
      <div class="row"><span class="small sub">Son güncelleme</span><b>${D.updated.replace('T', ' ').slice(0, 16)}</b></div>
      <div class="row"><span class="small sub">Veri tarihi</span><b>${trTarih(D.dataDate)}${D.dataDate < beklenenVeriTarihi() ? ' <span class="dn">(eski)</span>' : ''}</b></div>
      <div class="row"><span class="small sub">Hisse verisi (Yahoo)</span><b>${k.yahoo ? `<span class="up">✓ ${k.yahoo.n} hisse</span>` : '–'}</b></div>
      ${k.bulten ? `<div class="row"><span class="small sub">Resmi bülten kontrolü</span><b>${k.bulten.ok ? `<span class="up">✓ ${k.bulten.son ? kisaTarih(k.bulten.son) : ''}${k.bulten.doldurulan && k.bulten.doldurulan.length ? ' · ' + k.bulten.doldurulan.map(kisaTarih).join(', ') + ' tamamlandı' : ''}</span>` : `<span class="dn">✕ ${esc(k.bulten.msg || 'alınamadı')}</span>`}</b></div>` : ''}
      ${k.payAdedi ? `<div class="row"><span class="small sub">Pay adedi (piyasa değeri)</span><b class="${k.payAdedi.ok ? 'up' : 'dn'}">${k.payAdedi.ok ? '✓' : '✕'} ${k.payAdedi.n} hisse</b></div>` : ''}
      ${pz ? `<div class="row"><span class="small sub">Pazar bilgisi (Borsa İstanbul)</span><b>${pz.ok ? `<span class="up">✓ ${pz.date ? kisaTarih(pz.date) : ''}</span>` : `<span class="dn">✕ ${esc(pz.msg || 'alınamadı')}</span>`}</b></div>` : ''}
      ${td ? `<div class="row"><span class="small sub">Tedbirler (KAP)</span><b>${durum(td)}</b></div>` : ''}
      ${k.tufe ? `<div class="row"><span class="small sub">Enflasyon (TCMB)</span><b>${durum(k.tufe)}</b></div>` : ''}
      ${k.kiyas ? `<div class="row"><span class="small sub">Kıyas verisi (konut, altın…)</span><b>${durum(k.kiyas)}</b></div>` : ''}
      <div class="row"><span class="small sub">PPF getirisi (EVDS)</span><b>${durum(k.evdsPpf)}</b></div>
      <div class="row"><span class="small sub">Sağlama (EVDS)</span><b>${durum(k.evdsKontrol)}</b></div>
      ${c.xu100 ? `<div class="row"><span class="small sub">BIST100 resmi kapanışla fark</span><b class="${c.xu100.ok ? 'up' : 'dn'}">%${virgul(Math.abs(c.xu100.diffPct), 2)}</b></div>` : ''}
      ${c.gold ? `<div class="row"><span class="small sub">Gram altın resmi veriyle fark</span><b class="${c.gold.ok ? 'up' : 'dn'}">%${virgul(Math.abs(c.gold.diffPct), 2)}</b></div>` : ''}
      ${(hl.missingDays || []).length ? `<div class="row"><span class="small sub">Verisi olmayan iş günleri</span><b class="dn">${hl.missingDays.map(kisaTarih).join(', ')}</b></div>` : ''}
      ${bul ? `<div class="row"><span class="small sub">Bulut yedeği</span><b>${window.BMCloud.kullanici() ? '<span class="up">✓ ' + esc(window.BMCloud.sonSenkron()) + '</span>' : 'kapalı'}</b></div><div class="row"><span class="small sub">Bildirimler</span><b>${esc(window.BMCloud.bildirimDurumu())}</b></div>` : ''}
    </div>
    <div class="lbl" style="margin-top:4px">SON ÇALIŞMALAR</div>
    <div class="card tight" style="margin:0">${runs.map((r) => `<div class="row"><span class="small">${r.at.replace('T', ' ').slice(5, 16)}</span><span class="small sub">veri ${kisaTarih(r.dataDate)} · ${r.sec} sn${r.warnings ? ' · ' + r.warnings + ' uyarı' : ''}</span></div>`).join('') || '<div class="note">Kayıt yok.</div>'}</div>
    <div class="lbl" style="margin-top:4px">MOTOR ÇALIŞMAZSA</div>
    <div class="note" style="line-height:1.6">1) GitHub'da deponun <b>Actions</b> sekmesinde <b>Motor</b> işini aç, <b>Run workflow</b>'a bas.<br>2) Yine olmazsa Colab'da BIST_Momentum_Sistemi defterini aç, <b>Çalışma zamanı → Tümünü çalıştır</b> de. Çıkan listeyi ve altın kararını kullan.<br>3) Veri gelene kadar yeni işlem yapma; satılacak hisseleri Colab'daki Bölüm 4'ten kontrol et.</div>`;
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
const TITRET = new Set(['shKaydet', 'yaptim', 'topluOnay', 'emirKopyala', 'kopyalaTek', 'kaydet', 'yedekAl', 'temaDegis', 'tavsiyeTamam', 'atla']);
const titret = (ms = 14) => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* yok say */ } };

function ciz() {
  const [tab0, alt] = (location.hash || '#bugun').slice(1).split('/');
  const tab = tab0 === 'islem' ? 'bugun' : tab0;
  document.querySelectorAll('.tabbar a').forEach((a) => a.classList.toggle('on', a.dataset.tab === (EKRAN[tab] ? tab : 'bugun')));
  if (!D) { $app.innerHTML = head('BUGÜN', '') + '<div class="banner red">Veri yüklenemedi. İnternet bağlantını kontrol et.</div>'; return; }
  if (!D.decision && tab !== 'portfoy') { $app.innerHTML = ekranBugun(); return; }
  const gecis = tab !== SON_EKRAN; SON_EKRAN = tab;
  $app.innerHTML = (EKRAN[tab] || ekranBugun)();
  if (gecis && !AZ_HAREKET()) { document.body.classList.add('gecis'); clearTimeout(GECIS_ZAMAN); GECIS_ZAMAN = setTimeout(() => document.body.classList.remove('gecis'), 900); sayiSay(); }
  if (alt) { const el = document.getElementById(alt); if (el) setTimeout(() => el.scrollIntoView({ block: 'start' }), 60); }
  if (tab0 === 'islem' && !SHEET) { history.replaceState(null, '', '#bugun'); pencereAc('islem', { tur: 'AL' }); }
}
window.BM_CIZ = () => { if (!SHEET) ciz(); };
window.addEventListener('hashchange', () => { window.scrollTo(0, 0); ciz(); });
document.addEventListener('click', (e) => { // özet hücresi → karar yolundaki soru
  const b = e.target.closest('[data-act="yolGit"]'); if (!b) return;
  const q = document.querySelector(`.yol[data-kat="${b.dataset.k}"]`); if (!q) return;
  q.open = true; q.scrollIntoView({ block: 'center', behavior: AZ_HAREKET() ? 'auto' : 'smooth' });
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
            altinStopaj: store.get('altinStopaj', null), gunlukGoster: store.get('gunlukGoster', false), tedbirElle: store.get('tedbirElle', []) } };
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
  if (act === 'akis') return pencereAc('akis', { yon: 'ekle' });
  if (act === 'karne') { const p = pfOku(); p.tips['karne-' + D.dataDate.slice(0, 4)] = true; pfYaz(p); return pencereAc('karne', { yil: D.dataDate.slice(5, 7) === '01' ? String(Number(D.dataDate.slice(0, 4)) - 1) : D.dataDate.slice(0, 4) }); }
  if (act === 'saglik') return pencereAc('saglik', {});
  if (act === 'gecmis') { gecmisYukle().then(() => { if (SHEET && SHEET.tip === 'gecmis') pencereCiz(); }); return pencereAc('gecmis', {}); }
  if (act === 'gecmisMod') { store.set('gecmisReel', b.dataset.v === 'reel', true); return pencereCiz(); }
  if (act === 'ayarlar') return pencereAc('ayarlar', {});
  if (act === 'listeMod') { LISTE_MOD = b.dataset.v; return ciz(); }
  if (act === 'sartlar') { const e = document.getElementById('sartlar'); if (e) e.style.display = e.style.display === 'none' ? 'flex' : 'none'; return; }
  if (act === 'csv') return csvIndir();
  if (act === 'bilgi') return pencereAc('bilgi', { k: b.dataset.k });
  if (act === 'sozluk') return pencereAc('sozluk', {});
  if (act === 'takvim') return pencereAc('takvim', {});
  if (act === 'icsIndir') { await icsIndir(); return toast('Takvim dosyası indirildi'); }
  if (act === 'nedenAc') { const k = b.closest('.isrow').querySelector('.neden'); k.hidden = !k.hidden; b.setAttribute('aria-expanded', String(!k.hidden)); return; }
  if (act === 'kopyalaTek') { const ok = await kopyala(b.dataset.txt || ''); return toast(ok ? 'Emir kopyalandı' : 'Kopyalanamadı'); }
  if (act === 'kapananTum') { KAPANAN_TUM = !KAPANAN_TUM; return ciz(); }
  if (act === 'yedekErtele') { store.set('yedekErtele', iso(new Date(parseIso(bugunIso()).getTime() + 14 * 86400000)), true); return ciz(); }
  if (act === 'mutabakat') { const p = pfOku(), V = degerleme(p); return pencereAc('mutabakat', { ay: b.dataset.ay, ppf: V.ppf, altin: V.altin, units: p.cash.gold.units || 0 }); }
  if (act === 'duzenle') { const h = pfOku().holdings.find((x) => x.code === b.dataset.kod); return pencereAc('duzenle', { ...h }); }
  if (act === 'hisseSil') { const p = pfOku(); p.holdings = p.holdings.filter((x) => x.code !== SHEET.veri.code); pfYaz(p); pencereKapat(); return ciz(); }
  if (act === 'yedekAl') return yedekAl();
  if (act === 'yedekYukle') return document.getElementById('yedekDosya').click();
  if (act === 'tavsiyeAc') { store.set('tavsiye', !ayar.tavsiye()); ciz(); return ayarYenile(); }
  if (act === 'temaDegis') { const sira = ['oto', 'acik', 'koyu']; store.set('tema', sira[(sira.indexOf(ayar.tema()) + 1) % 3], true); temaUygula(); return ayarYenile(); }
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
    const p = pfOku(), kod = b.dataset.kod, t = b.dataset.tarih;
    if (act === 'bolunmeUygula') {
      const yeni = sayiOku((document.getElementById('blm_' + kod) || {}).value);
      const h = p.holdings.find((x) => x.code === kod);
      if (!yeni || yeni <= 0 || !h) return;
      h.cost = h.cost * h.lot / Math.round(yeni); h.lot = Math.round(yeni);
    }
    p.splitsDone = [...(p.splitsDone || []), kod + '|' + t]; pfYaz(p); return ciz();
  }
  if (act === 'atla') {
    const p = pfOku(); const k = b.dataset.key;
    if (p.ayPlan) { p.ayPlan.skips.push(k.split('|')[1]); uyumIsle(p, [k], bugunIso(), 'atla'); pfYaz(p); }
    return ciz();
  }
  if (act === 'yaptim' || act === 'topluOnay' || act === 'emirKopyala') {
    const p = pfOku(), V = degerleme(p), P = plan(p, V);
    if (act === 'emirKopyala') { const ok = await kopyala(emirMetni(P)); toast(ok ? 'Emir listesi kopyalandı' : 'Kopyalanamadı'); return mesaj('emirMsg', ok ? 'Emir listesi kopyalandı ✓' : 'Kopyalanamadı', !ok); }
    if (act === 'topluOnay') return pencereAc('toplu', { P, satirlar: emirMetni(P).split('\n') });
    const key = b.dataset.key;
    const s = [...P.satis, ...P.azalt].find((x) => x.key === key);
    if (s) return pencereAc('islem', { tur: 'SAT', code: s.code, lot: s.lot, fiyat: s.tf ? s.fiyat : s.limit, limit: s.limit, tf: s.tf, sabitKod: true, azalt: s.tip === 'AZALT', nasil: s.tf ? 'kapanis' : 'limit', sinyal: p.seen[key] || D.dataDate, emir: emirSatiri(s, 'SAT') });
    const a = P.alis.find((x) => x.key === key); if (a) return pencereAc('islem', { tur: 'AL', code: a.code, lot: a.lot, fiyat: a.fiyat, sabitKod: true, emir: emirSatiri(a, 'AL') });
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
  if (e.key === 'Enter' && e.target.matches('.inrow input')) { const btn = e.target.parentElement.querySelector('[data-act="kaydet"]'); if (btn) btn.click(); }
});

(async function basla() {
  if ('serviceWorker' in navigator) {
    const vardi = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((r) => r.update()).catch(() => {});
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (vardi && !window.__yenilendi) { window.__yenilendi = true; location.reload(); } });
  }
  await veriYukle(); ciz();
  if (window.BMCloud) window.BMCloud.baslat().then(() => ciz()).catch(() => {});
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState === 'visible' && !SHEET) { await veriYukle(); ciz(); }
  });
})();
