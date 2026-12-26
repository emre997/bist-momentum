/* Araştır (#arastir): BIST 100 hisseleri, BIST100, ons ve gram altın için gösterge kartları; kural deneme, gösterge karnesi ve deneme defteri. Tanımlar EK 65 ve EK 66; hisse kimliği kimlik.js'te.
   Veri: arastir.json ve seri/ klasörü (motor: arastir.py), hesap telefonda (dene.js). Denemeler (bm.arsDefter) ve notlar (bm.arsNot) telefonda ve yedekte durur.
   Yalnız araştırma içindir: listeyi, kararı ve emirleri değiştirmez. dene.js ve mercek.js'ten sonra yüklenir. */
'use strict';

/* ---------- veri: kartlar açılışta, uzun fiyat dosyaları kart açılınca iner ---------- */
let ARS = null, ARS_SAAT = 0, ARS_BEK = null; // arastir.json, son deneme saati, süren indirme
const ARS_DOS = {}, ARS_SER = {}, ARS_TAB = {}, ARS_HAL = {}; // inen dosyalar, kurulan seriler, gösterge tabloları, { kod: 'bekle' | 'hata' }
const arsUygun = (x) => !!(x && typeof x.t === 'string' && x.v && x.v.ONS && x.v.XU && Array.isArray(x.g) && x.yer);
const arsJson = (u) => fetch(u, { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.json(); });
function arsCiz(n = 0) { if (!/^#arastir/.test(location.hash) || !window.BM_CIZ) return; if (document.querySelector('#bk') && n < 60) { setTimeout(() => arsCiz(n + 1), 400); return; } window.BM_CIZ(); } // açık bilgi kutusu kapanana kadar bekler
function arsYukle() {
  if (ARS_BEK) return ARS_BEK; ARS_SAAT = Date.now();
  return ARS_BEK = arsJson('arastir.json').then((x) => {
    if (!arsUygun(x)) throw new Error('arastir.json eksik'); if (ARS && JSON.stringify(ARS) === JSON.stringify(x)) return;
    ARS = x; [ARS_DOS, ARS_SER, ARS_TAB, ARS_HAL].forEach((o) => Object.keys(o).forEach((k) => delete o[k])); arsCiz();
  }).catch((e) => { console.warn('araştır', e); ARS_BEK = null; if (!ARS) arsCiz(); }).finally(() => { ARS_BEK = null; });
}
setTimeout(arsYukle, 1800); // açılışı yavaşlatmasın
const arsDosya = (n) => ARS_DOS[n] || (ARS_DOS[n] = arsJson(`seri/${n}.json`).catch((e) => { delete ARS_DOS[n]; throw e; }));
const arsHs = (k) => !['ONS', 'GRAM', 'XU'].includes(k), arsAltin = (k) => k === 'ONS' || k === 'GRAM';
async function arsSeri(k) {
  if (ARS_SER[k]) return ARS_SER[k]; const X = ARS;
  const [T, A, S, H] = await Promise.all([arsDosya('000'), arsAltin(k) ? arsDosya('001') : null, arsDosya('son'), arsHs(k) ? arsDosya(String(X.yer[k]).padStart(3, '0')) : null]);
  if (X !== ARS) return arsSeri(k); if (H && H.k !== k) throw new Error(`${k}: dosya yenileniyor`);
  const s = kdKur(k, { T, A, S, H, p: X.v[k].p }); if (s.t.length !== s.c.length || !(s.c[s.c.length - 1] > 0)) throw new Error(`${k}: dosyalar farklı günlerden`);
  return ARS_SER[k] = s;
}
function arsIste(k) { // hazırsa seriyi verir; değilse indirir, gelince ekran yeniden çizilir
  if (ARS_SER[k]) return ARS_SER[k];
  if (!ARS_HAL[k]) { ARS_HAL[k] = 'bekle'; arsSeri(k).then(() => { delete ARS_HAL[k]; arsCiz(); }).catch((e) => { console.warn('araştır', e); ARS_HAL[k] = 'hata'; arsCiz(); }); }
  return null;
}
const arsBekle = (k, ne = 'Fiyat geçmişi') => (ARS_HAL[k] === 'hata' ? `<div class="card"><div class="small sub">${ne} inemedi. İnternet bağlantını kontrol et.</div><button class="btn ghost sm" style="margin-top:12px" data-act="arsYeniden" data-k="${k}">Yeniden dene</button></div>` : `<div class="card" aria-busy="true"><div class="small sub ars-bk">${ne} yükleniyor</div></div>`);

/* ---------- göstergeler: [anahtar, ad, tür, al, sat, hisse karnesi] ----------
   Karne EK 66 (25 Aralık 2026): bugünkü BIST 100'ün 2010–17 ve 2018–26'da ölçülebilen 71 hissesinin ortalaması.
   Sıra: tutmaya göre fark (yılda puan) iki dönem, tutmayı geçen hisse yüzdesi iki dönem, en derin düşüşlerin ortancası iki dönem, yılda alım, elde geçen süre % */
const ARS_I = [
  ['s20', 'Fiyat, SMA 20', 'yon', [[['fu', [20, 's', 0, 1]]]], [[['fa', [20, 's', 0, 1]]]], [-8.6, -1.5, 21, 45, -44, -41, 14, 55]],
  ['s50', 'Fiyat, SMA 50', 'yon', [[['fu', [50, 's', 0, 1]]]], [[['fa', [50, 's', 0, 1]]]], [-6.6, 0.9, 24, 48, -39, -41, 8.4, 57]],
  ['s200', 'Fiyat, SMA 200', 'yon', [[['fu', [200, 's', 0, 1]]]], [[['fa', [200, 's', 0, 1]]]], [-5.6, 0.2, 20, 44, -45, -45, 4, 66]],
  ['e50', 'Fiyat, EMA 50', 'yon', [[['fu', [50, 'e', 0, 1]]]], [[['fa', [50, 'e', 0, 1]]]], [-7.6, -0.7, 17, 38, -45, -42, 9.6, 58]],
  ['k2050', 'SMA 20 ve 50', 'yon', [[['ou', [20, 50, 's']]]], [[['oa', [20, 50, 's']]]], [-5.1, 4.2, 25, 66, -41, -41, 2.7, 57]],
  ['k50200', 'SMA 50 ve 200', 'yon', [[['ou', [50, 200, 's']]]], [[['oa', [50, 200, 's']]]], [-4.7, 0.7, 20, 48, -41, -50, 0.8, 67]],
  ['k75250', 'SMA 75 ve 250', 'yon', [[['ou', [75, 250, 's']]]], [[['oa', [75, 250, 's']]]], [-3, 4, 31, 54, -42, -49, 0.5, 70]],
  ['e921', 'EMA 9 ve 21', 'yon', [[['ou', [9, 21, 'e']]]], [[['oa', [9, 21, 'e']]]], [-3.8, 2.3, 31, 56, -37, -41, 5.2, 56]],
  ['e1226', 'EMA 12 ve 26', 'yon', [[['ou', [12, 26, 'e']]]], [[['oa', [12, 26, 'e']]]], [-3.7, 3, 31, 54, -38, -40, 4, 57]],
  ['macd', 'MACD 12-26-9', 'yon', [[['mu', [12, 26, 9]]]], [[['ma', [12, 26, 9]]]], [-7.6, -5.8, 17, 27, -39, -47, 9.8, 51]],
  ['st', 'Supertrend 10-3', 'yon', [[['su', [10, 3]]]], [[['sa', [10, 3]]]], [-4.2, 2.6, 31, 58, -36, -40, 3.5, 54]],
  ['r50', 'RSI 14, 50 çizgisi', 'yon', [[['ru', [14, 50]]]], [[['ra', [14, 50]]]], [-8.3, -0.2, 17, 45, -42, -42, 13.2, 56]],
  ['z250', '250 günün zirvesi, 100 günün dibi', 'yon', [[['zu', [250]]]], [[['zd', [100]]]], [-6.4, -2.5, 21, 39, -38, -47, 0.6, 51]],
  ['z55', '55 günün zirvesi, 20 günün dibi', 'yon', [[['zu', [55]]]], [[['zd', [20]]]], [-6.1, 2.6, 21, 56, -31, -34, 2.6, 38]],
  ['g250', '12 aylık getirisi artı', 'yon', [[['gu', [250, 0]]]], [[['gd', [250, 0]]]], [-5.9, 4, 10, 58, -47, -48, 2.7, 72]],
  ['p250', "12 ayda PPF'yi geçti", 'yon', [[['pu', [250]]]], [[['pd', [250]]]], [-5.9, 7.2, 15, 75, -45, -44, 3, 59]],
  ['eg', "BIST100'e göre güçlü", 'yon', [[['eu', [200]]]], [[['ed', [200]]]], [-9.2, -4.1, 13, 30, -46, -45, 4.5, 52]],
  ['bx', 'BIST100, SMA 200 üstünde', 'yon', [[['xu', [200]]]], [[['xd', [200]]]], [-2.3, 0.1, 34, 51, -42, -49, 4.1, 71]],
  ['iki', 'BIST100 ve hisse, SMA 200 üstünde', 'yon', [[['xu', [200]], ['fu', [200, 's', 0, 1]]]], [[['xd', [200]]], [['fa', [200, 's', 0, 1]]]], [-4.1, -0.2, 25, 49, -37, -44, 4.9, 56]],
  ['iz', '250 günün zirvesi, zirveden %20 düşüş', 'yon', [[['zu', [250]]]], [[['iz', [20]]]], [-5.4, -2.1, 25, 39, -34, -37, 0.8, 41]],
  ['r30', 'RSI 14: 30 al, 70 sat', 'dip', [[['ra', [14, 30]]]], [[['ru', [14, 70]]]], [-5.2, -9, 34, 35, -35, -43, 1, 35]],
  ['r2', 'RSI 2: 10 al, 70 sat', 'dip', [[['ra', [2, 10]]]], [[['ru', [2, 70]]]], [-11.5, -17.7, 15, 4, -35, -38, 10.9, 26]],
  ['sk', 'Stokastik 14: 20 al, 80 sat', 'dip', [[['ka', [14, 20]]]], [[['ku', [14, 80]]]], [-9, -13.2, 23, 14, -37, -45, 4.1, 48]],
  ['bb', 'Bollinger 20-2: alt bant al, üst bant sat', 'dip', [[['ba', [20, 2]]]], [[['bu', [20, 2]]]], [-8.3, -15.2, 18, 6, -36, -43, 2.7, 41]],
  ['r40', 'SMA 200 üstünde RSI 14: 40 al, 70 sat', 'dip', [[['fu', [200, 's', 0, 1]], ['ra', [14, 40]]]], [[['ru', [14, 70]]]], [-5.5, -9.7, 28, 25, -35, -46, 1.4, 46]],
  ['geri', 'SMA 75 ve 250, geri çekilmede al', 'yon', [[['ou', [75, 250, 's']], ['fa', [75, 's', 0, 1]]]], [[['oa', [75, 250, 's']]]], [-4, 4.3, 27, 65, -40, -47, 0.5, 61]]
];
const ARS_HT = { n: 71, et: ['2010–17', '2018–26'], tut: [16.5, 34.5], dus: [-48, -57] }; // hisse karnesinde tutmanın sonucu
const ARS_SANS = { ONS: 0.4, GRAM: 0.3, XU: 1.5, H: 6.9 }; // rastgele kurulan 100 kuraldan kaçı iki dönemde de tutmayı en az yarım puan geçti (EK 66)
const ARS_EK = [ // hazır kurallarda, bilinen göstergelerin dışında
  ['k1', "75 ve 250, fiyat 75'in altına inince sat", [[['ou', [75, 250, 's']], ['fu', [75, 's', 0, 1]]]], [[['fa', [75, 's', 0, 1]]], [['oa', [75, 250, 's']]]]],
  ['k2', "75 ve 250, 75'in altında 2 kapanışta sat", [[['ou', [75, 250, 's']], ['fu', [75, 's', 0, 1]]]], [[['fa', [75, 's', 0, 2]]], [['oa', [75, 250, 's']]]]],
  ['mk', "75 ve 250, arası %15 açılınca 75'in altında 2 kapanışta sat", [[['ou', [75, 250, 's']], ['fu', [75, 's', 0, 1]]]], [[['mg', [75, 250, 's', 15]], ['fa', [75, 's', 0, 2]]], [['oa', [75, 250, 's']]]]]
];
const arsI = (id) => ARS_I.find((x) => x[0] === id);
const arsKural = (id) => { const x = arsI(id), e = x ? null : ARS_EK.find((q) => q[0] === id); return x ? { al: x[3], sat: x[4] } : e ? { al: e[2], sat: e[3] } : null; };
const arsKopya = (x) => JSON.parse(JSON.stringify(x));
const arsAdVar = (ad, k) => (k === 'ONS' ? ad.replace("PPF'yi", 'ABD bonosunu') : ad); // onsta boştaki para ABD bonosunda durur
const arsAdi = (R, k) => { const q = kdAnahtar(R), x = ARS_I.find((i) => kdAnahtar({ al: i[3], sat: i[4] }) === q), e = x ? null : ARS_EK.find((i) => kdAnahtar({ al: i[2], sat: i[3] }) === q); return x || e ? arsAdVar((x || e)[1], k) : ''; }; // bilinen kuralsa adı
const arsUyar = (R, k) => [...R.al, ...R.sat].every((g) => g.every(([s]) => KD_K[s] && kdUygun(s, { tur: arsHs(k) ? 'hisse' : '' })));

/* göstergenin düz anlatımı */
const ARS_NE = {
  s20: 'Fiyat son 20 günün ortalamasının üstündeyken elde tutar. Çabuk tepki verir, çok işlem yaptırır.', s50: 'Fiyat son 50 günün ortalamasının üstündeyken elde tutar.', s200: 'Fiyat son 200 günün ortalamasının üstündeyken elde tutar. İvme, borsanın yönüne de böyle bakar.', e50: 'Fiyat 50 günlük ortalamanın üstündeyken elde tutar; bu ortalama son günlere daha çok ağırlık verir.',
  k2050: '20 günlük ortalama 50 günlüğün üstündeyken elde tutar.', k50200: '50 günlük ortalama 200 günlüğün üstündeyken elde tutar. Geç haber verir, az işlem yaptırır.', k75250: '75 günlük ortalama 250 günlüğün üstündeyken elde tutar. Geç haber verir, çok az işlem yaptırır.', e921: '9 günlük ortalama 21 günlüğün üstündeyken elde tutar; ortalamalar son günlere daha çok ağırlık verir. İvme’nin kısa vade şartı da bu.', e1226: '12 günlük ortalama 26 günlüğün üstündeyken elde tutar; ortalamalar son günlere daha çok ağırlık verir.',
  macd: 'İki ortalamanın farkını, o farkın 9 günlük ortalamasıyla karşılaştırır. Çok sık işaret verir.', st: 'Fiyatın altına, günlük dalgalanmanın 3 katı uzağa bir çizgi çizer. Kapanış çizginin altına inince satar.', r50: 'Son 14 günde yükselişler düşüşlerden ağır basıyorsa elde tutar.', z250: 'Son bir yılın en yüksek kapanışında alır, son 100 günün en düşük kapanışında satar.', z55: 'Son 55 günün en yüksek kapanışında alır, son 20 günün en düşük kapanışında satar.',
  g250: 'Fiyat bir yıl öncesinden yüksekse elde tutar.', p250: 'Son bir yılda boştaki paradan çok kazandırdıysa elde tutar.', eg: 'Hissenin BIST100’e oranı kendi 200 günlük ortalamasının üstündeyken elde tutar.', bx: 'Hisseye değil borsaya bakar: BIST100, 200 günlük ortalamasının üstündeyken elde tutar.', iki: 'Hem borsa hem hisse 200 günlük ortalamasının üstündeyken elde tutar.', iz: 'Son bir yılın en yüksek kapanışında alır, alıştan sonraki zirveden %20 düşünce satar.',
  r30: 'Sert düştükten sonra alır, iyice yükselince satar. RSI 0 ile 100 arasında gezer.', r2: 'Birkaç gün üst üste düşünce alır, ilk toparlanmada satar.', sk: 'Kapanış son 14 günün dibine yakınken alır, zirvesine yakınken satar.', bb: 'Fiyat, 20 günlük ortalamanın çok altına inince alır, çok üstüne çıkınca satar.', r40: 'Uzun vadeli yön yukarıyken düşüşte alır, iyice yükselince satar.', geri: '75 günlük ortalama 250 günlüğün üstündeyken alır, ama fiyatın 75 günlüğün altına çekilmesini bekler.'
};
/* TradingView ayarı: [grafik, gösterge, ayar]; grafik boşsa varlığın kendi grafiği */
const arsOrtAd = (t) => (t === 'e' ? 'Moving Average Exponential' : t === 'a' ? 'Moving Average Weighted' : 'Moving Average');
const ARS_TV = {
  f: ([n, t]) => [['', arsOrtAd(t), `Length ${n}`]], o: ([a, b, t]) => [a, b].map((n) => ['', arsOrtAd(t), `Length ${n}`]), m: ([a, b, s]) => [['', 'MACD', `Fast Length ${a}, Slow Length ${b}, Signal Smoothing ${s}`]], s: ([n, k]) => [['', 'Supertrend', `ATR Length ${n}, Factor ${virgul(k)}`]], r: ([n]) => [['', 'Relative Strength Index', `RSI Length ${n}`]],
  z: ([n]) => [['', 'Donchian Channels', `Length ${n}`]], g: ([n]) => [['', 'Rate Of Change', `Length ${n}`]], e: ([n], k) => [[`BIST:${k || 'THYAO'}/BIST:XU100`, 'Moving Average', `Length ${n}`]], x: ([n]) => [['BIST:XU100', 'Moving Average', `Length ${n}`]], b: ([n, k]) => [['', 'Bollinger Bands', `Length ${n}, StdDev ${virgul(k)}`]], k: ([n]) => [['', 'Stochastic', `%K Length ${n}, %K Smoothing 3`]]
};
const arsTur = (s) => ({ fu: 'f', fa: 'f', ou: 'o', oa: 'o', mg: 'o', md: 'o', mu: 'm', ma: 'm', su: 's', sa: 's', ru: 'r', ra: 'r', zu: 'z', zd: 'z', gu: 'g', gd: 'g', eu: 'e', ed: 'e', xu: 'x', xd: 'x', bu: 'b', ba: 'b', ku: 'k', ka: 'k' }[s]);
function arsNasil(R, k) { // kuraldaki göstergeleri TradingView'de kurmanın tarifi; hazır göstergesi yoksa boş
  const G = new Map(); let fitil = false; [...R.al, ...R.sat].flat().forEach(([s, p]) => { const t = arsTur(s); if (!t) return; if (t === 'z') fitil = true; ARS_TV[t](p, k && arsHs(k) ? k : '').forEach(([gr, ad, ay]) => { if (!G.has(gr)) G.set(gr, new Map()); const M = G.get(gr); if (!M.has(ad)) M.set(ad, new Set()); M.get(ad).add(ay); }); });
  if (!G.size) return ''; const M = (x) => [...x].flatMap(([ad, A]) => [...A].map((ay) => `«${ad}» (${ay})`)).join(' ve '), kendi = G.get('');
  return `${kendi ? `Indicators (Göstergeler) düğmesinden ${M(kendi)} ekle.` : ''}${[...G].filter(([gr]) => gr).map(([gr, x]) => ` Sembol kutusuna ${gr} yaz, açılan grafiğe ${kendi ? 'aynı düğmeden' : 'Indicators (Göstergeler) düğmesinden'} ${M(x)} ekle.`).join('')} Günlük mum (1D) seç.${fitil ? ' Çizgiyi fitilin değil kapanışın geçmesine bak.' : ''}`.trim();
}

/* ---------- söz ve sayı ---------- */
const arsBuyuk = (m) => (m ? m.charAt(0).toLocaleUpperCase('tr-TR') + m.slice(1) : '');
const arsKod = (k) => (k === 'XU' ? 'BIST100' : k === 'ONS' ? 'Ons altın' : k === 'GRAM' ? 'Gram altın' : k);
const arsAra = (k) => ({ ONS: 'ons altın', GRAM: 'gram altın' }[k] || arsKod(k)); // cümle içinde
const arsBos = (k) => (k === 'ONS' ? 'ABD bonosu' : 'PPF');
const arsY = (x, d = 1) => `${Math.round(x * 10 ** d) < 0 ? '−\u2060' : ''}%${nf(d).format(Math.abs(x))}`; // düzey: %14,2
const arsFk = (x, d = 1) => `${Math.round(x * 10 ** d) > 0 ? '+' : Math.round(x * 10 ** d) < 0 ? '−' : ''}${nf(d).format(Math.abs(x))}`; // fark, puan
const arsYon = (x) => { const y = Math.round(x * 10) / 10; return y >= 0.5 ? 1 : y <= -0.5 ? -1 : 0; }, arsRk = (x) => ['dn', '', 'up'][arsYon(x) + 1], arsOnde = (d) => arsYon(d.kural - d.tut) === 1; // yarım puanın altı fark sayılmaz
const arsFy = (v) => num(v, v < 1000 ? 2 : v < 10000 ? 1 : 0);
const arsSayi = (n, tur) => `${num(n)}'${sayiEk(num(n), tur)}`, arsInde = (n, on = '') => { const x = `${on}${arsSayi(n, 'si')}`; return `${x}n${/[ıu]$/.test(x) ? 'da' : 'de'}`; }; // 4'ü, 4'ünde, %51'inde
const arsUc = (L) => `<div class="uc">${L.filter((x) => x[1]).map(([s, m], i) => `<p${i ? '' : ' class="ne"'}><b>${s}</b>${m}</p>`).join('')}</div>`;
const arsYil = (g) => Number(kdIso(g).slice(0, 4)), arsDn = (A, d) => { const a = arsYil(A.t[d.a]), b = arsYil(A.t[d.b - 1]); return a === b ? String(a) : `${a}–${String(b).slice(2)}`; }, arsDe = (et) => `${et}'${sayiEk(et.slice(-2), 'de')}`;
const arsGun = (t) => { const y = t.slice(0, 4); return `${kisaTarih(t)}${y === D.dataDate.slice(0, 4) ? '' : ` ${y}`}`; }, arsGunDen = (t) => { const y = t.slice(0, 4); return y === D.dataDate.slice(0, 4) ? gunEk(t, 'den') : `${kisaTarih(t)} ${y}'${sayiEk(y, 'den')}`; };
const arsGunDe = (t) => { const y = t.slice(0, 4); return y === D.dataDate.slice(0, 4) ? gunEk(t, 'de') : `${kisaTarih(t)} ${y}'${sayiEk(y, 'de')}`; };
const arsBit = (m, i) => (parseInt(m[m.length - 1 - (i >> 2)] || '0', 16) >> (i & 3)) & 1; // onaltılık yazıda i. gösterge
const arsSon = (v) => v.w[v.w.length - 1], arsOnce = (v) => v.w[v.w.length - 5]; // yukarı diyenlerin payı: bugün, dört hafta önce
function arsOylar(k) { // [[ad, vade, yukarı mı]] bu varlıkta kullanılanlar
  const m = ARS.v[k].m, h = arsHs(k); return ARS.g.map((g, i) => [g[0], g[1], arsBit(m, i), g[2]]).filter((x) => h || !x[3]);
}
const arsRenk = (p) => (p >= 80 ? 'var(--up)' : p <= 20 ? 'var(--dn)' : 'var(--mut)');
const arsMasraf = (k) => (arsAltin(k) ? undefined : ayar.kom()); // hisse ve BIST100: Ayarlar'daki işlem maliyeti; altın: dene.js'teki oran
const arsKos = (k, R) => kdKos(ARS_SER[k], R, { masraf: arsMasraf(k) });
const arsSeg = (act, L, sec, ad, cls = '') => `<div class="seg ${cls}" style="grid-template-columns:repeat(${L.length},minmax(0,1fr))" role="group" aria-label="${ad}">${L.map(([v, t]) => `<button class="${String(v) === String(sec) ? 'on' : ''}" aria-pressed="${String(v) === String(sec)}" data-act="${act}" data-v="${v}">${t}</button>`).join('')}</div>`;

/* çoğunluk yukarı ya da aşağı dedikten sonraki 3 ay (EK 66): [2010–17, 2018–26]; hissede BIST100'e, öbürlerinde boştaki paraya göre puan */
const ARS_KN = { 30: { u: [2.9, 1.2], a: [0.8, 1.6], gu: [57, 50], ga: [51, 55] }, 100: { u: [2.8, 3.3], a: [0.2, -1.8], gu: [55, 54], ga: [47, 42] }, ONS: { u: [3, 2.3], a: [-2.2, 1.4], et: ['1972–99', '2000–26'] }, GRAM: { u: [2.1, 4.2], a: [3, 7.7], et: ['2005–15', '2016–26'] }, XU: { u: [0.4, -0.3], a: [4.3, 3.3] } };
const arsGrp = (k) => (arsHs(k) ? (ARS.v[k].b === 30 ? 30 : 100) : k);
function arsKanit(k) { // bilgi kutusu: sayım ne söylüyor, ne söylemiyor
  const g = arsGrp(k), K = ARS_KN[g], et = K.et || ARS_HT.et, h = arsHs(k), n = arsOylar(k).length;
  const sr = (ad, i) => bks(ad, K[i].map((x) => arsFk(x)).join(' ve '), '', K[`g${i}`] ? `BIST100'ü geçen: ${K[`g${i}`].map((x) => `%${x}`).join(' ve ')}` : '');
  return `<p>Bilinen ${n} gösterge ayarının kaçı bugün «yukarı» diyor? Ortalamalar, MACD, RSI, Supertrend, zirve ve dip kuralları, hacim göstergeleri sayılır. Hepsi aynı ağırlıkta.</p>
    <p><b>Sonraki 3 ayda ne oldu?</b> ${h ? "BIST100'e göre puan" : `${arsBos(k)} getirisine göre puan`}, ${et[0]} ve ${et[1]}:</p>${sr('En az %80 yukarı', 'u')}${sr('En çok %20 yukarı', 'a')}
    <p style="margin-top:9px">${{ 30: 'BIST 30 hisselerinde ikisinin arasında güvenilir bir fark çıkmadı: çoğunluk yön söylemiyor.', 100: 'BIST 100’ün geri kalanında küçük bir üstünlük var, ama 100 seferin ancak 54’ünde tutuyor.', ONS: '2000’den önce işe yaramış, sonra fark kapanmış.', GRAM: 'Gramda ters bile çalışmış: çoğunluk aşağı derken sonrası daha iyi.', XU: 'Borsada ters bile çalışmış: çoğunluk aşağı derken sonrası daha iyi.' }[g]} Bugünkü listedeki şirketlerle ölçüldü, geçmişte batanlar yok; gerçek sonuç biraz daha zayıftır.</p>`;
}

/* ---------- 1) Varlıklar: sayımın listesi ---------- */
let ARS_L = ['100', 'kim'].includes(store.get('arsListe', '30')) ? store.get('arsListe', '30') : '30', ARS_SR = 0, ARS_ARA = '';
const ARS_SIRA = [['Sıra: çoğunluk', (a, b) => arsSon(ARS.v[b]) - arsSon(ARS.v[a]) || a.localeCompare(b)], ['Sıra: değişim', (a, b) => { const f = (k) => arsSon(ARS.v[k]) - arsOnce(ARS.v[k]); return f(b) - f(a) || a.localeCompare(b); }], ['Sıra: ad', (a, b) => a.localeCompare(b)]];
function arsSatir(k) {
  const v = ARS.v[k], p = arsSon(v), o = arsOnce(v), f = o === null || o === undefined ? 0 : p - o;
  return `<a class="ars-r" href="#arastir/${k}"><span><span class="ars-a"><b class="code">${arsKod(k)}</b>${arsHs(k) ? `<small>${esc(v.ad)}</small>` : ''}</span><span class="mbar"><i style="width:${Math.max(2, p)}%;background:${arsRenk(p)}"></i></span></span><span class="l-d"><b>%${p}</b><small>${f ? `${arsFk(f, 0)} puan` : 'değişmedi'}</small></span></a>`;
}
const arsHisseler = () => Object.keys(ARS.v).filter((k) => arsHs(k) && ARS.v[k].b);
function arsListeIc() {
  const q = bulDuz(ARS_ARA), L = arsHisseler().filter((k) => (q ? bulDuz(`${k} ${ARS.v[k].ad}`).split(' ').some((w) => w.startsWith(q)) || bulDuz(ARS.v[k].ad).includes(q) : ARS_L === 'kim' ? kimVar(k) : ARS_L === '100' || ARS.v[k].b === 30)).sort(ARS_SIRA[ARS_SR][1]);
  if (q && !L.length) return `<div class="note">«${esc(ARS_ARA.trim())}» BIST 100'de yok. Kartlar yalnız BIST 100 hisseleri için var.</div>`;
  if (!q && ARS_L === 'kim') { const S = kimSirada(); return `<div class="ars-d"><div class="small sub">${L.length ? `${L.length} hissenin kimliği hazır: huyu, payına göre geçmişi, en sert günlerinin nedeni.` : KIM ? 'Henüz hazır kimlik yok.' : KIM_HATA ? 'Kimlikler inemedi. İnternet bağlantını kontrol et.' : 'Kimlikler yükleniyor.'}${S.length ? ` Ayın 1'inde ve 16'sında beş hisse ekleniyor; sırada ${S.slice(0, 5).join(', ')} var.` : ''}</div></div>${L.sort((a, b) => ARS.v[a].k.o[0] - ARS.v[b].k.o[0] || ARS.v[a].k.sr - ARS.v[b].k.sr || a.localeCompare(b)).map(kimSatir).join('')}`; }
  const u = L.filter((k) => arsSon(ARS.v[k]) >= 80).length, a = L.filter((k) => arsSon(ARS.v[k]) <= 20).length;
  return `${q ? '' : `<div class="ars-d"><div class="dag">${[[u, 'var(--up)'], [L.length - u - a, 'var(--surf3)'], [a, 'var(--dn)']].filter((x) => x[0]).map((x) => `<i style="flex:${x[0]};background:${x[1]}"></i>`).join('')}</div><div class="small sub">${L.length} hissenin ${u ? arsInde(u) : 'hiçbirinde'} çoğunluk yukarı ${u ? 'diyor' : 'demiyor'}${a ? `, ${arsInde(a)} aşağı` : ''}${L.length - u - a ? `, ${arsSayi(L.length - u - a, 'si')} karışık` : ''}.</div></div>`}${L.map(arsSatir).join('')}`;
}
function arsListe() {
  const not = `<p>Her varlıkta bilinen gösterge ayarlarının yüzde kaçı bugün «yukarı» diyor. Alttaki sayı, dört hafta öncesine göre değişim.</p><p>Yeşil: en az %80. Kırmızı: en çok %20.</p><p>Bu bir al sat listesi değil. BIST 30 hisselerinde çoğunluğun yukarı demesi sonraki 3 ay için güvenilir bir şey söylemedi; satıra dokununca o varlıkta neyin işe yaradığını görürsün.</p>`;
  return `<div class="card"><div class="small sub" style="margin-bottom:4px">Bilinen göstergelerin yüzde kaçı bugün yukarı diyor? Altta dört haftalık değişimi.</div><div class="ars-l">${['ONS', 'GRAM', 'XU'].filter((k) => ARS.v[k]).map(arsSatir).join('')}</div></div>
    <div class="card" id="arsHisse">${kb('Hisseler', { i: bi('ars_liste', 'Bu yüzde ne?', not), sag: ARS_L === 'kim' ? 'sakinden oynağa' : `<button class="lnk ars-sr" data-act="arsSira" aria-label="Sıralamayı değiştir">${ARS_SIRA[ARS_SR][0]}</button>` })}
      <input class="in" id="arsAra" type="search" placeholder="Kod ya da şirket adı" aria-label="Hisse ara" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="search" value="${esc(ARS_ARA)}">
      ${arsSeg('arsListe', [['30', 'BIST 30'], ['100', 'BIST 100'], ['kim', 'Kimlikler']], ARS_L, 'Liste', 'ars-s')}
      <div class="ars-l" id="arsL">${arsListeIc()}</div></div>`;
}

/* ---------- 2) bir varlığın kartı: Bugün, Göstergeler, Geçmiş ---------- */
const ARS_VD = ['Kısa vade', 'Orta vade', 'Uzun vade'];
function arsSoz(k) { // [ne oluyor, neden, benim için ne demek]
  const v = ARS.v[k], O = arsOylar(k), u = O.filter((x) => x[2]).length, p = arsSon(v), o = arsOnce(v), S = [0, 1, 2].map((i) => { const L = O.filter((x) => x[1] === i); return L.filter((x) => x[2]).length / L.length * 100; }), g = arsGrp(k);
  const ne = `${O.length} göstergenin ${u ? `${arsSayi(u, 'si')} yukarı diyor` : 'hiçbiri yukarı demiyor'}. ${o === null || o === undefined ? '' : Math.abs(p - o) < 5 ? 'Dört hafta önce de böyleydi.' : `Dört hafta önce oran %${o} idi, şimdi %${p}.`}`;
  const vade = S[0] - S[2] >= 40 ? 'Kısa vade yukarı döndü, uzun vade henüz dönmedi.' : S[2] - S[0] >= 40 ? 'Uzun vade hâlâ yukarı, kısa vade bozuldu.' : '';
  let neden = vade, ben;
  if (arsHs(k)) {
    const x = arsSon(ARS.v.XU), n = p - x >= 30 ? `Hareket hissenin kendisinden: BIST100'de bu oran yalnız %${x}.` : x - p >= 30 ? `Borsanın gerisinde: BIST100'de bu oran %${x}.` : `Borsayla aynı havada: BIST100'de bu oran %${x}.`; neden = `${n} ${vade}`.trim();
    ben = p >= 80 ? (g === 30 ? 'Tek başına al demek değil: BIST 30 hisselerinde çoğunluk yukarı derken de aşağı derken de sonraki 3 ay benzer geçti.' : 'Küçük bir artı, tek başına al demek değil: böyle hisseler sonraki 3 ayda 100 seferin 54’ünde BIST100’ü geçti.') : p <= 20 ? (g === 30 ? 'Tek başına sat demek değil: BIST 30’da çoğunluk aşağı derken alınanlar da sonraki 3 ayda BIST100’den kötü gitmedi.' : 'Acele etmeye değmez: böyle hisselerin sonraki 3 ayda BIST100’ü geçtiği seferler 100’de 42 ile 47 arasında kaldı.') : 'Göstergeler kararsız; bu hâl yön söylemez.';
  } else if (k === 'ONS') ben = 'Ons için sayıma değil, 75 ve 250 günlük ortalamaya bak: 1972–99’da da 2000–26’da da hep tutmanın gerisine düşmeyen tek ikili bu.';
  else if (k === 'GRAM') { neden = `Gram altın, ons ile doların çarpımı. Onsta bu oran %${arsSon(ARS.v.ONS)}.`; ben = 'Gramda hiçbir gösterge iki dönemde birden tutmayı geçemedi. Al sat zamanı için ons grafiğine bak.'; }
  else ben = 'Borsada çoğunluk yön söylemedi. Sistem tek şeye bakar: BIST100, 200 günlük ortalamasının üstünde mi?';
  return [ne, neden, ben];
}
function arsHalKart(k) {
  const v = ARS.v[k], O = arsOylar(k), gun = v.t || ARS.t, t = v.w.map((_, i) => grGun(ARS.t) - 7 * (v.w.length - 1 - i)), S = arsSoz(k);
  const kare = [0, 1, 2].map((i) => { const L = O.filter((x) => x[1] === i).sort((a, b) => b[2] - a[2]); return `<div><span>${ARS_VD[i]}</span><span class="ars-k">${L.map((x) => `<i${x[2] ? ' class="on"' : ''}></i>`).join('')}</span><b>${L.filter((x) => x[2]).length}/${L.length}</b></div>`; }).join('');
  const oku = (i) => `<span>${i === t.length - 1 ? 'Bugün' : `${kisaTarih(grIso(t[i]))} haftası`}</span><b>%${v.w[i] === null ? '–' : v.w[i]}</b><span>yukarı diyen</span>`;
  return `<div class="card" id="arsHal">${arsHs(k) ? '' : `<div class="ars-f"><b>${arsFy(v.p)}</b><span>${k === 'ONS' ? 'dolar' : k === 'XU' ? 'puan' : 'TL'}</span><span class="${v.d > 0.004 ? 'up' : v.d < -0.004 ? 'dn' : ''}">${pct(v.d, 2)}</span><small>${gun === D.dataDate ? 'kapanış' : `${kisaTarih(gun)} kapanışı`}</small></div>`}
    ${kb('Göstergelerin kaçı yukarı diyor?', { i: bi('ars_kanit', 'Bu sayım ne işe yarar?', arsKanit(k)) })}<div class="ars-v">${kare}</div>${ucSatir(...S)}
    ${v.w.filter((x) => x !== null).length > 8 ? grCiz('arsw', { t, S: [{ v: v.w, renk: k === 'XU' || arsHs(k) ? 'var(--txt)' : 'var(--gold)', w: 2 }, { v: v.w.map(() => 50), renk: 'var(--mut)', w: 1.2, kes: true }], y: (x) => `%${x}`, x: grXEtiket(t, 1), H: 104, oku, etiket: `${arsKod(k)}: yukarı diyen göstergelerin payı, son 6 ay` }) : ''}</div>`;
}
const arsSart = ([ad, ok, ek, dug = '']) => `<div class="ars-c${ok === false ? ' yok' : ok === null ? ' bos' : ''}"><i aria-hidden="true">${ok === null ? '–' : ok ? '✓' : '✕'}</i><span>${ad}${ek ? `<small>${ek}</small>` : ''}${dug}</span></div>`; // ✓ tutuyor, ✕ tutmuyor, – bilinmiyor
const ARS_IV = () => { const U = D.universe || {}; return [`Hacimde ilk ${U.turnover || 200}`, `Piyasa değerinde ilk ${U.mcap || 300}`, 'Yıldız ya da Ana Pazar', '200 günlük ortalamasının üstünde', '9 günlük ortalaması 21 günlüğün üstünde', 'Son 60 günde en çok 1 tavan ya da taban', "12 aylık getirisi PPF'nin üstünde", 'Ağır tedbir yok', 'Son bilançosunda kârı gerilememiş']; };
function arsIvKart(k) { // İvme'nin kendi şartlarıyla bugünkü hâl
  const v = ARS.v[k]; if (!v.iv) return ''; const [b, g] = v.iv, es = ARS.esik, L = ARS_IV().map((ad, i) => [ad, i !== 6 ? !((b >> i) & 1) : es === null || es === undefined ? null : g !== null && g > es, i === 6 && g !== null ? `son ay hariç ${pct(g, 0)}${es === null || es === undefined ? '' : `, eşik ${pct(es, 0)}`}` : i === 8 && D.stocks[k] && D.stocks[k].kg ? `${karSoz(D.stocks[k].kg)}; ${gunEk(D.stocks[k].kg.b, 'e')} kadar` : '']), kal = L.filter((x) => x[1] === false).length, M = D.market;
  const bos = L.some((x) => x[1] === null), baslik = M.ok ? (kal ? `Hayır, ${kal} şart tutmuyor.` : bos ? 'PPF eşiği bu akşam alınamadı, öbür şartlar tamam.' : 'Evet, sıralamaya girerdi.') : kal ? `Hayır: borsa zayıf, ayrıca ${kal} şart tutmuyor.` : `Şimdilik hayır: borsa zayıf. ${bos ? 'PPF eşiği alınamadı, öbür şartlar tamam.' : 'Öbür şartların hepsi tamam.'}`, T = [['Borsa güçlü', M.ok, `BIST100, 200 günlük ortalamasının %${nf(1).format(Math.abs(M.diffPct))} ${M.diffPct >= 0 ? 'üstünde' : 'altında'}`], ...L], tut = T.filter((x) => x[1]);
  const not = '<p>İvme bir hisseyi ancak bu şartların hepsi tutunca aday yapar. Adaylar 12 aylık getirisine göre sıralanır (son ay hariç), ilk 10’u alınır.</p><p>Karar ay sonunda verilir; burası bugünkü hâli gösterir.</p>';
  return `<div class="card">${kb('İvme bugün alır mıydı?', { i: bi('ars_iv', 'Bu şartlar ne?', not) })}<div class="ars-h">${baslik}</div>${T.filter((x) => !x[1]).map(arsSart).join('')}${tut.length ? `<details class="nb-dn" data-kat="arstut"${ACIK.arstut ? ' open' : ''}><summary>Tutan ${tut.length} şart</summary><div>${tut.map(arsSart).join('')}</div></details>` : ''}</div>`;
}
function arsNeOynatir(k) {
  if (k === 'ONS') return `<div class="card">${kb('Fiyatı ne oynatıyor?')}<div class="uc" style="margin-bottom:0"><p><b>Dolar</b>Ons dolarla fiyatlanır; dolar dünyada güçlenince ons çoğu zaman geriler. 2005’ten beri haftalık ilişki −0,35 ile −0,51 arasında (−1 tam ters demek).</p><p><b>ABD faizi</b>Altın faiz getirmez, faiz düşerken taşıması ucuzlar. Haftalık bağı dolardan zayıf; ama 2000’den beri ons, ABD 10 yıllık faizi altı aydır düşerken daha iyi gitti.</p><p><b>Yarını söylemez</b>Doların ya da faizin bu haftası, onsun sonraki 4 haftası için bilgi vermedi.</p></div></div>`;
  if (k === 'GRAM' || k === 'XU') return typeof mrLink === 'function' ? mrLink(...(k === 'XU' ? ['dunya', 'kachisse'] : ['lira'])) : '';
  const x = ARS.v[k].x; if (!x) return ''; const es = (x.es || []).filter((e) => ARS.v[e[0]]), B = [['dolarla', x.usd], ['altınla', x.ons]].filter((q) => q[1] !== null && Math.abs(q[1]) >= 0.25);
  const guc = x.r2 >= 60 ? 'Hareketinin çoğu borsadan geliyor' : x.r2 >= 40 ? 'Hareketinin yarısı borsadan, yarısı kendisinden geliyor' : x.r2 >= 25 ? 'Hareketinin çoğu kendisinden, bir kısmı borsadan geliyor' : 'Borsadan çok kendi haberleriyle oynuyor';
  const not = `<p>Son ${ARS.xy === 5 ? 'beş yılın haftalık değişimlerinden; yeni hisselerde daha kısa' : 'iki yılın haftalık değişimlerinden'}. Borsa payı, hissenin haftalık hareketinin ne kadarının BIST100 ile açıklandığıdır.</p><p>Borsa payı yüksek hissede önce borsanın yönüne, düşük olanda şirketin haberlerine bakmak gerekir. Benzer hisselere borsanın etkisi çıkarıldıktan sonra bakılır.</p>`;
  return `<div class="card">${kb('Fiyatı ne oynatıyor?', { i: bi('ars_oyn', 'Nasıl hesaplandı?', not) })}<div class="ars-o2"><div class="dag"><i style="flex:${Math.max(3, x.r2)};background:var(--yan)"></i><i style="flex:${Math.max(3, 100 - x.r2)};background:var(--surf3)"></i></div><div><span>Borsa %${x.r2}</span><span>Kendisi %${100 - x.r2}</span></div></div>
    <div class="small sub">${guc}. BIST100 bir haftada %10 oynadığında ${k} ${x.b >= 0 ? 'aynı' : 'ters'} yönde ortalama %${virgul(Math.abs(x.b) * 10, 1)} oynadı. Borsanın etkisi çıkarılınca ${es.length ? `en çok ${es.map((e) => `<a href="#arastir/${e[0]}">${e[0]}</a>`).join(', ').replace(/, (?=[^,]*$)/, ' ve ')} ile birlikte hareket ediyor` : 'belirgin biçimde birlikte hareket ettiği hisse kalmıyor'}. ${B.length ? `${arsBuyuk(B.map((q) => `${q[0]} ${q[1] > 0 ? 'aynı' : 'ters'} yönde`).join(', '))} bir bağı da var.` : 'Dolar ve altınla belirgin bir bağı yok.'}</div></div>`;
}
const arsTv = (k) => ({ ONS: 'TVC:GOLD', GRAM: 'FX_IDC:XAUTRYG', XU: 'BIST:XU100' }[k] || `BIST:${k}`);
const arsNot = () => { const o = store.get('arsNot', null); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; };
function arsNotKart(k) {
  const n = arsNot()[k] || ''; return `<div class="card">${kb('Notum')}<textarea class="in ars-n" id="arsNotIn" data-k="${k}" maxlength="1500" rows="3" placeholder="${arsKod(k)} için aklında tutmak istediklerin" aria-label="${arsKod(k)} notum">${esc(n)}</textarea><div class="note" style="margin-top:8px">Yazdıkça saklanır. Yalnız bu telefonda ve aldığın yedekte durur.</div></div>`;
}
function arsIgneKart(k) { // karta sabitlenen kurallar: bugün ne diyorlar
  const L = arsDef().filter((x) => x.k === k && x.ig && arsUyar(x, k)); if (!L.length) return ''; const A = arsIste(k);
  return `<div class="card">${kb('Kuralların bugün ne diyor?')}${L.map((x) => { const r = A && arsKos(k, x); return `<button class="ars-w" data-act="arsAc" data-i="${x.i}"><span>${esc(arsDefAd(x))}</span><b class="${r ? (r.simdi.h ? 'up' : 'dn') : ''}">${r ? (r.simdi.h ? 'elinde olurdu' : 'dışarıda') : '…'}</b><small>${r ? `${arsGunDen(r.simdi.t)} beri` : 'hesaplanıyor'}</small></button>`; }).join('')}</div>`;
}
function arsBugun(k) {
  return `${arsHs(k) ? srkUst(k) : ''}${arsHalKart(k)}${arsIgneKart(k)}${arsHs(k) ? arsIvKart(k) : ''}${arsNeOynatir(k)}${grup(`<a class="kr-git" href="#arastir/dene" data-act="arsGit" data-k="${k}"><span class="ct">${arsKod(k)} için kural dene</span><small>al sat şartını sına</small></a>`, arsAltin(k) ? '<a class="kr-git" href="#altin/altinkural"><span class="ct">İvme altını ne zaman alır?</span><small>altın kuralı</small></a>' : k === 'XU' ? '<a class="kr-git" href="#liste/nabiz"><span class="ct">Piyasa nabzı</span><small>borsada ne oluyor</small></a>' : '', `<a class="kr-git" href="https://tr.tradingview.com/chart/?symbol=${encodeURIComponent(arsTv(k))}" target="_blank" rel="noopener"><span class="ct">TradingView'de aç</span><small>${arsTv(k).split(':')[1]}</small></a>`)}${arsHs(k) ? '' : arsNotKart(k)}${arsHs(k) && !kimVar(k) ? kimSiraNot(k) : ''}`;
}

/* gösterge tablosu: aynı 26 kural bu varlığın geçmişinde (kural denemenin motoruyla, aynı masrafla) */
let ARS_OL = 'g'; // ölçü: g getiri farkı, d en derin düşüş farkı
function arsTabloKur(k) {
  const A = ARS_SER[k], L = ARS_I.filter((x) => arsUyar({ al: x[3], sat: x[4] }, k)).map((x) => { const r = arsKos(k, { al: x[3], sat: x[4] }); return { id: x[0], ad: arsAdVar(x[1], k), tur: x[2], f: r.D.map((d) => d.kural - d.tut), d: r.D.map((d) => d.dus - d.dusT), D: r.D, s: r.simdi, n: r.T.islem / 2 / r.T.y, ic: r.T.ic * 100 }; });
  return ARS_TAB[k] = { L, et: L[0].D.map((d) => arsDn(A, d)), iki: L[0].D.length === 2 };
}
function arsTabloIste(k) { if (ARS_TAB[k]) return ARS_TAB[k]; if (!arsIste(k)) return null; const h = `t_${k}`; if (!ARS_HAL[h]) { ARS_HAL[h] = 'bekle'; setTimeout(() => { delete ARS_HAL[h]; if (ARS_SER[k]) { arsTabloKur(k); arsCiz(); } }, 40); } return null; }
const arsEnAz = (a) => Math.min(...a);
const arsIsaretli = (v) => `<span class="${arsRk(v)}">${arsFk(v)}</span>`;
function arsTabloHtml(L, et, kutu) { // L: [{ id, ad, alt, f, d }]
  const o = ARS_OL === 'd' ? 'd' : 'f', S = L.slice().sort((a, b) => arsEnAz(b[o]) - arsEnAz(a[o])), sut = et.length === 2 ? '' : ' tek', sr = (x) => `<button class="ars-i${sut}" ${kt(`ars_${x.id}`, x.ad, kutu(x))}><span><b>${x.ad}</b>${x.alt ? `<small>${x.alt}</small>` : ''}</span>${x[o].map(arsIsaretli).join('')}</button>`;
  return `${arsSeg('arsOlcu', [['g', 'Getiri farkı'], ['d', 'Düşüş farkı']], ARS_OL, 'Ölçü', 'ars-s')}<div class="ars-i h${sut}"><span>${o === 'f' ? 'hep tutmaya göre, yılda puan' : 'en derin düşüş kaç puan daha sığ'}</span>${et.map((e) => `<span>${e}</span>`).join('')}</div>${S.slice(0, 8).map(sr).join('')}${S.length > 8 ? `<details class="nb-dn" data-kat="arstb"${ACIK.arstb ? ' open' : ''}><summary>Öbür ${S.length - 8} gösterge</summary><div>${S.slice(8).map(sr).join('')}</div></details>` : ''}<div class="note" style="margin-top:12px">Satıra dokun: kuralı, TradingView ayarı ve dökümü açılır.</div>`;
}
function arsKutuBas(id, k) { // göstergenin tarifi: ne yapar, al ve sat şartı, TradingView ayarı
  const R = arsKural(id), tv = arsNasil(R, k);
  return `<p>${arsAdVar(ARS_NE[id] || '', k)}</p><p><b>Al:</b> ${kdCumle(R.al, k ? { kod: k } : null)}.<br><b>Sat:</b> ${kdCumle(R.sat, k ? { kod: k } : null)}.</p>${tv ? `<p><b>TradingView'de:</b> ${tv}</p>` : "<p>TradingView'de hazır göstergesi yok; bugünkü hâli bu tabloda.</p>"}`;
}
const arsSik = (n) => (n >= 0.67 ? `yılda ${Math.round(n)}` : n > 0.02 ? `${Math.round(1 / n)} yılda 1` : 'hiç'); // yılda kaç alım
const arsDeneBag = (id, k) => `<a class="btn sm" style="margin-top:10px" href="#arastir/dene" data-act="arsGit" data-k="${k}" data-r="${id}">Bu kuralı dene</a>`;
function arsGosterge(k, yalniz = false) { // yalniz: Karne sekmesinde, tek tek göstergelerin listesi olmadan
  const T = arsTabloIste(k); if (!T) return arsBekle(k, ARS_SER[k] ? 'Hesap' : 'Fiyat geçmişi').replace('Hesap yükleniyor', '26 gösterge hesaplanıyor');
  const gec = T.L.filter((x) => x.f.every((f) => arsYon(f) === 1)), ad = arsKod(k), hal = (x) => `bugün ${x.s.h ? 'elde' : 'dışarıda'}, ${arsGunDen(x.s.t)} beri`;
  const kutu = (x) => `${arsKutuBas(x.id, k)}${x.D.map((d, i) => bks(`${T.et[i]}, yılda`, arsY(d.kural), arsRk(x.f[i]), `hep tutmak ${arsY(d.tut)}, ${arsBos(k)} ${arsY(d.nakit)}`)).join('')}${bks('En derin düşüş', x.D.map((d) => arsY(d.dus, 0)).join(' ve '), '', `tutmak ${x.D.map((d) => arsY(d.dusT, 0)).join(' ve ')}`)}${bks('Alım', arsSik(x.n), '', `sürenin ${arsInde(Math.round(x.ic), '%')} elde`)}${arsDeneBag(x.id, k)}`;
  let ders = '';
  if (T.iki) { const S = T.L.slice().sort((a, b) => b.f[0] - a.f[0]), b = S[0], s = T.L.filter((x) => x.f[1] > b.f[1]).length + 1; ders = `${arsDe(T.et[0])} en iyisi «${b.ad}» idi; ${arsDe(T.et[1])} ${T.L.length} gösterge içinde ${s}. oldu.${arsHs(k) ? ' Hisselerin genelinde de ilk dönemin birincisi sonra ortalarda kaldı.' : ''}`; }
  const ne = !T.iki ? `${ad} borsaya yeni sayılır; tek dönem var, sonuçlara az güven.` : gec.length ? `${T.L.length} göstergenin ${arsSayi(gec.length, 'si')} ${arsAra(k)} için iki dönemde birden hep tutmayı geçti: ${gec.map((x) => x.ad).slice(0, 4).join('; ')}${gec.length > 4 ? ' ve öbürleri' : ''}.` : `${T.L.length} göstergenin hiçbiri ${arsAra(k)} için iki dönemde birden hep tutmayı geçmedi.`;
  const zay = T.L[0].D.map((d, i) => (d.tut < d.nakit ? T.et[i] : '')).filter(Boolean), ben = arsHs(k) ? `${T.iki && gec.length > 2 && zay.length ? `${ad}, ${zay.map(arsDe).join(' ve ')} PPF'nin bile gerisinde kaldı; dışarıda bekleyen her kural bu yüzden iyi görünür. ` : T.iki && gec.length ? `Rastgele kurulan ${T.L.length} kuraldan 2’si de geçerdi; geçenlere «kanıtlandı» deme. ` : ''}Düşüş farkına aldanma: onu gösterge değil, hisseyi daha az tutmak sağlıyor. Payını baştan küçük tutup hiç değiştirmemek 71 hissede daha az düşürdü.` : k === 'ONS' ? '75 ve 250 günlük ortalamayı izle, öbürleriyle vakit kaybetme: iki dönemde de hep tutmanın gerisine düşmeyen tek ikili bu. Düşüşü azaltması ise daha az ons tutmaktan geliyor.' : k === 'GRAM' ? 'Gramı girip çıkarak değil, uzun tutarak kullanmak daha iyi sonuç vermiş. Zamanlama için ons kartına bak.' : 'Temettü burada yok: tutan temettüsünü hep alır, girip çıkan bir kısmını kaçırır. Küçük farklara güvenme.';
  const not = `<p>Bilinen ${T.L.length} göstergeyi ${arsAra(k)} fiyatının geçmişinde aynı kurallarla çalıştırdık. İşaret kapanışta oluşur, işlem ertesi günün kapanışında yapılır.</p><p>Elde değilken para ${k === 'ONS' ? 'ABD 13 haftalık bonosunda' : "PPF'de"} durur. ${arsMasrafYz(k)} Vergi yok.${arsHs(k) ? ' Temettü dahil.' : ''}</p><p><b>Neden iki dönem?</b> Yalnız birinde işe yarayan gösterge çoğu zaman şanstır. Tablo, iki dönemin kötü olanına göre sıralı.</p>`;
  const O = arsOylar(k);
  return `<div class="card" id="arsTablo">${kb('Hangi gösterge işe yaradı?', { i: bi('ars_tb', 'Nasıl ölçüldü?', not) })}${arsUc([['Ne oluyor?', ne], ['En iyisi kalıcı mı?', ders], ['Benim için ne demek?', ben]])}${arsTabloHtml(T.L.map((x) => ({ ...x, alt: hal(x) })), T.et, kutu)}</div>${yalniz ? '' : grup(...[0, 1, 2].map((i) => { const L = O.filter((x) => x[1] === i).sort((a, b) => b[2] - a[2]); return katla(`ars_v${i}`, `${ARS_VD[i]} göstergeleri`, `${arsSayi(L.length, 'de')} ${L.filter((x) => x[2]).length} yukarı`, `<div class="ars-g">${L.map((x) => `<span class="${x[2] ? 'on' : ''}"><i aria-hidden="true">${x[2] ? '▲' : '▼'}</i>${x[0]}</span>`).join('')}</div>`); }))}`;
}
const arsMasrafYz = (k) => (k === 'ONS' ? 'Her alış ve satışta %0,1, elde tutarken yılda %0,25 gider sayılır.' : k === 'GRAM' ? 'Her alış ve satışta %0,2, elde tutarken yılda %0,35 gider sayılır.' : `Her alış ve satışta %${virgul(ayar.kom() * 100)} masraf sayılır (Ayarlar'daki oran).`);

/* fiyat ve ortalamalar */
const ARS_ORT = { '75,250': [75, 250], '50,200': [50, 200], '20,50': [20, 50] }; let ARS_GO = '75,250', ARS_GS = '3';
const arsSeyrek = (a, b, m = 400) => { const s = Math.max(1, Math.ceil((b - a) / m)), o = []; for (let i = b - 1; i >= a; i -= s) o.push(i); return o.reverse(); };
const arsBas = (A, s) => { if (s === 'hep') return 0; const g = A.t[A.t.length - 1] - Math.round(Number(s) * 365.25); let i = 0; while (i < A.t.length && A.t[i] < g) i++; return i; };
const arsXe = (t, s) => (s === '1' ? grXEtiket(t, 1) : mrXe(t, Math.max(1, Math.round((t[t.length - 1] - t[0]) / 365.25 / 5))));
const arsYEks = (v) => (v >= 10000 ? `${virgul(v / 1000, 1)} bin` : virgul(v, v < 10 ? 2 : v < 100 ? 1 : 0));
const arsSureler = (A) => { const y = (A.t[A.t.length - 1] - A.t[0]) / 365.25; return [['1', '1 yıl'], ['3', '3 yıl'], ['10', '10 yıl'], ['hep', 'Hepsi']].filter(([s]) => s === 'hep' || s === '1' || y > Number(s) * 1.05); };
function arsFiyatKart(k) {
  const A = ARS_SER[k], SR = arsSureler(A), s = SR.some((x) => x[0] === ARS_GS) ? ARS_GS : 'hep', [a, b] = ARS_ORT[ARS_GO], x = kdO(A, a, 's'), y = kdO(A, b, 's'), i0 = arsBas(A, s), I = arsSeyrek(i0, A.c.length), n = A.c.length - 1, renk = arsAltin(k) ? 'var(--gold)' : 'var(--txt)';
  const t = I.map((i) => A.t[i]), sf = (d) => I.map((i) => (isNaN(d[i]) ? null : d[i])), ust = x[n] > y[n]; let j = n; while (j > 0 && x[j - 1] > y[j - 1] === ust && !isNaN(y[j - 1])) j--;
  const bant = []; for (let i = i0, bs = -1; i <= n; i++) { const u = x[i] > y[i]; if (u && bs < 0) bs = i; if (bs >= 0 && (!u || i === n)) { bant.push([A.t[bs], A.t[i]]); bs = -1; } }
  const oku = (q) => { const i = I[q]; return `<span>${i === n ? 'Bugün' : arsGun(kdIso(A.t[i]))}</span><b>${arsFy(A.c[i])}</b><em>${isNaN(y[i]) ? '' : `${a} günlük ${arsFy(x[i])}, ${b} günlük ${arsFy(y[i])}`}</em>`; };
  return `<div class="card" id="arsFiyat">${kb('Fiyat ve ortalamalar', { sag: `<select class="ars-sc" id="arsOrt" aria-label="Ortalamalar">${Object.keys(ARS_ORT).map((q) => `<option value="${q}"${q === ARS_GO ? ' selected' : ''}>${ARS_ORT[q].join(' ve ')}</option>`).join('')}</select>` })}
    ${isNaN(y[n]) ? '' : `<div class="small sub" style="margin-bottom:12px">${a} günlük ortalama, ${arsGunDen(kdIso(A.t[j]))} beri ${b} günlüğün <b class="${ust ? 'up' : 'dn'}">${ust ? 'üstünde' : 'altında'}</b>. Fiyat ${a} günlüğün ${mrYo((A.c[n] / x[n] - 1) * 100)} ${A.c[n] >= x[n] ? 'üstünde' : 'altında'}.</div>`}
    ${arsSeg('arsSure', SR, s, 'Süre', 'ars-s')}${grCiz('arsf', { t, S: [{ v: sf(A.c), renk, w: 2 }, { v: sf(x), renk: 'var(--yan)', w: 1.6 }, { v: sf(y), renk: 'var(--mut)', w: 1.6, kes: true }], bant, log: s === '10' || s === 'hep', y: arsYEks, x: arsXe(t, s), H: 190, iki: 1, oku, etiket: `${arsKod(k)} fiyatı, ${a} ve ${b} günlük ortalama` })}
    <div class="leje gr-lej"><span><i style="border-color:${renk}"></i>Fiyat</span><span><i style="border-color:var(--yan)"></i>${a} günlük</span><span><i class="kes"></i>${b} günlük</span><span><i class="gr-lb"></i>${a} üstteyken</span></div></div>`;
}
function arsYillik(A, dizi) { // yıl yıl değişim %: { 2018: 12.3 }; dizi: birikimli log getiri ya da fiyatın logu
  const o = {}, son = {}; for (let i = 0; i < A.t.length; i++) son[arsYil(A.t[i])] = dizi(i); Object.keys(son).forEach((y) => { if (son[y - 1] !== undefined) o[y] = (Math.exp(son[y] - son[y - 1]) - 1) * 100; }); return o;
}
const arsYilSoz = (n, L) => { const v = L.filter((x) => x[0]), y = L.filter((x) => !x[0]); return [v.length ? `${n} yılın ${v.map((x) => `${arsInde(x[0])} ${x[1]}`).join(', ')} geçti` : '', y.length ? `${v.length ? '' : `${n} yılın `}hiçbirinde ${y.map((x) => x[1]).join(' ya da ')} geçemedi` : ''].filter(Boolean).join(', '); }; // 10 yılın 4'ünde PPF'yi, 6'sında BIST100'ü geçti
function arsYilKart(k) {
  const A = ARS_SER[k], y1 = arsYil(A.t[A.t.length - 1]), Y = Array.from({ length: 10 }, (_, i) => y1 - 9 + i), V = arsYillik(A, (i) => Math.log(A.c[i])), N = arsYillik(A, (i) => A.n[i]), X = A.x ? arsYillik(A, (i) => Math.log(A.x[i])) : null, al = (o) => Y.map((y) => (o[y] === undefined ? null : o[y]));
  const S = [[arsHs(k) ? k : arsKod(k), al(V)], ...(X ? [['BIST100', al(X).map((v, i) => (V[Y[i]] === undefined ? null : v))]] : []), [arsBos(k), al(N).map((v, i) => (V[Y[i]] === undefined ? null : v))]], var_ = Y.filter((y) => V[y] !== undefined), g = var_.filter((y) => V[y] > N[y]).length, gx = X ? var_.filter((y) => V[y] > X[y]).length : 0;
  return `<div class="card">${kb('Yıl yıl', { sag: k === 'ONS' ? 'dolarla, %' : 'yıllık değişim, %' })}${mrIsi(Y, S, 90)}<div class="note" style="margin-top:10px">${var_.length ? `${arsKod(k)}, ${arsYilSoz(var_.length, [[g, k === 'ONS' ? 'ABD bonosunu' : "PPF'yi"], ...(X ? [[gx, "BIST100'ü"]] : [])])}.` : 'Tam yılı yok.'}${mrBugune(ARS.t)}${arsHs(k) ? ' Hissede temettü dahil, BIST100’de değil.' : k === 'XU' ? ' Temettü yok.' : ''}</div></div>`;
}
function arsGecmis(k) { return arsIste(k) ? (arsHs(k) ? srkGercekKart(k) : '') + arsFiyatKart(k) + arsYilKart(k) : arsBekle(k); }
function arsAyrinti(k) {
  const v = ARS.v[k], geri = `<a class="iconbtn" href="#arastir/varlik" data-act="geri" aria-label="Geri dön">${ARS_GERI}</a>`, km = kimVar(k), hs = arsHs(k), F = { bugun: arsBugun, ...(hs ? { sirket: srkSekme } : {}), ...(km ? { kimlik: kimSekme } : {}), gosterge: arsGosterge, gecmis: arsGecmis }, s = F[BOL.arsD] ? BOL.arsD : 'bugun', L = [['bugun', 'Bugün'], ...(hs ? [['sirket', 'Şirket']] : []), ...(km ? [['kimlik', 'Kimlik']] : []), ['gosterge', 'Göstergeler'], ['gecmis', 'Geçmiş']];
  return `${head(arsKod(k), arsHs(k) ? `${esc(v.ad)}${v.b ? `, BIST ${v.b}` : ', artık BIST 100’de değil'}` : { ONS: 'Dünya fiyatı, dolarla', GRAM: 'Ons ile doların çarpımı', XU: 'Borsanın geneli' }[k], geri)}<div class="seg bol${L.length > 4 ? ' ars-5' : hs ? ' ars-4' : ''}" data-bolum style="grid-template-columns:${L.map(([a]) => (L.length > 3 && a === 'gosterge' ? 'minmax(0,1.42fr)' : 'minmax(0,1fr)')).join(' ')}" role="group" aria-label="${arsKod(k)} bölümleri">${L.map(([a, b]) => `<button class="${a === s ? 'on' : ''}" aria-pressed="${a === s}" data-act="bolum" data-b="arsD" data-v="${a}">${b}</button>`).join('')}</div>${F[s](k)}${ARS_NOT}`;
}
const ARS_GERI = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5 8 12l6.5 6.5"/></svg>', ARS_NOT = '<div class="note ky-alt-not">Araştırma içindir, sistemin al sat kuralına girmez. Geçmiş sonuç geleceği garanti etmez. Yatırım tavsiyesi değildir.</div>';

/* ---------- 3) Kural dene ---------- */
let ARS_K = null, ARS_R = null, ARS_CG = 'fiyat', ARS_CS = '10', ARS_30 = null; // kural; son sonuç { a: anahtar, r }; grafik ve süresi; BIST 30 taraması
function arsKur() { // ekrandaki kural: { k, al, sat }
  if (!ARS_K) { const x = store.get('arsKural', null); ARS_K = x && ARS.v[x.k] && Array.isArray(x.al) && Array.isArray(x.sat) && x.al.length && x.sat.length && arsUyar(x, x.k) ? x : { k: 'ONS', ...arsKopya(arsKural('geri')) }; } if (!ARS.v[ARS_K.k]) ARS_K.k = 'ONS'; return ARS_K;
}
const arsYaz = () => store.set('arsKural', ARS_K, true), arsAnah = (K) => `${K.k}|${kdAnahtar(K)}`;
function arsKurDegis(k, R) { // varlığı ya da kuralı değiştirir; hisseye özel şartlar öbür varlıklarda düşer
  const K = arsKur(); if (R) { K.al = arsKopya(R.al); K.sat = arsKopya(R.sat); } if (k && ARS.v[k]) K.k = k;
  if (!arsUyar(K, K.k)) { const u = { tur: arsHs(K.k) ? 'hisse' : '' }; ['al', 'sat'].forEach((y) => { K[y] = K[y].map((g) => g.filter(([s]) => kdUygun(s, u))).filter((g) => g.length); }); if (!K.al.length || !K.sat.length) Object.assign(K, arsKopya(arsKural('k75250'))); }
  arsYaz();
}
const arsSartAd = (s, k) => arsAdVar(KD_K[s].ad, k);
function arsSartHtml(y, gi, i, [s, p], K, tek) {
  const u = { tur: arsHs(K.k) ? 'hisse' : '' }, yer = `${y}|${gi}|${i}`;
  const sec = KD_GR.map((g, q) => [g, Object.keys(KD_K).filter((x) => KD_K[x].gr === q && (y === 'sat' || !KD_K[x].sat) && kdUygun(x, u))]).filter((x) => x[1].length).map(([g, L]) => `<optgroup label="${g}">${L.map((x) => `<option value="${x}"${x === s ? ' selected' : ''}>${arsSartAd(x, K.k)}</option>`).join('')}</optgroup>`).join('');
  const olc = KD_K[s].p.map((q, j) => (q.k === 'tur' ? `<label class="ars-p gen"><span>Ortalama</span><select class="in" data-ars="${yer}|${j}">${Object.keys(KD_TUR).map((t) => `<option value="${t}"${t === p[j] ? ' selected' : ''}>${KD_TUR[t]}</option>`).join('')}</select></label>` : `<label class="ars-p"><span>${q.k === 'kap' ? 'Kapanış' : q.ad}</span><input class="in" inputmode="decimal" value="${virgul(p[j])}" data-ars="${yer}|${j}"${q.k === 'kap' ? ' aria-label="Üst üste kapanış sayısı"' : ''}></label>`)).join('');
  return `<div class="ars-q"><div class="ars-qs"><select class="in" data-ars="${yer}|s" aria-label="${y === 'al' ? 'Al' : 'Sat'} şartı">${sec}</select>${tek ? '' : `<button class="ars-x" data-act="arsSil" data-y="${yer}" aria-label="Şartı sil">×</button>`}</div><div class="ars-ps">${olc}</div></div>`;
}
function arsYan(y, K) { // al ya da sat bloğu
  const n = K[y].reduce((t, g) => t + g.length, 0);
  return `<div class="ars-y y-${y}"><h3>${y === 'al' ? 'Al' : 'Sat'}</h3>${K[y].map((g, gi) => `${gi ? '<div class="ars-ya"><span>ya da</span></div>' : ''}${g.map((x, i) => `${i ? '<div class="ars-ve">ve</div>' : ''}${arsSartHtml(y, gi, i, x, K, n === 1)}`).join('')}<div class="ars-ek">${g.length < 3 && n < 6 ? `<button class="lnk" data-act="arsVe" data-y="${y}|${gi}">+ ve</button>` : ''}${gi === K[y].length - 1 && gi < 2 && n < 6 ? `<button class="lnk" data-act="arsYa" data-y="${y}">+ ya da</button>` : ''}</div>`).join('')}</div>`;
}
const arsVarlikSec = (sec) => { const o = (k) => `<option value="${k}"${k === sec ? ' selected' : ''}>${arsHs(k) ? `${k}, ${esc(ARS.v[k].ad)}` : arsKod(k)}</option>`, H = arsHisseler().sort((a, b) => a.localeCompare(b)), d = arsHs(sec) && !ARS.v[sec].b ? [sec] : []; return `<optgroup label="Altın ve borsa">${['ONS', 'GRAM', 'XU'].map(o).join('')}</optgroup><optgroup label="BIST 30">${H.filter((k) => ARS.v[k].b === 30).map(o).join('')}</optgroup><optgroup label="BIST 100’ün kalanı">${H.filter((k) => ARS.v[k].b !== 30).concat(d).map(o).join('')}</optgroup>`; };
const arsHazirSec = (K) => { const ad = kdAnahtar(K), o = (id, a) => { const R = arsKural(id); return arsUyar(R, K.k) ? `<option value="${id}"${kdAnahtar(R) === ad ? ' selected' : ''}>${arsAdVar(a, K.k)}</option>` : ''; }, var_ = !!arsAdi(K); return `<option value=""${var_ ? '' : ' selected'}>Kendi kuralım</option><optgroup label="Yön izleyenler">${ARS_I.filter((x) => x[2] === 'yon').map((x) => o(x[0], x[1])).join('')}</optgroup><optgroup label="Satışı değiştirilmiş 75 ve 250">${ARS_EK.map((x) => o(x[0], x[1])).join('')}</optgroup><optgroup label="Dipten alanlar">${ARS_I.filter((x) => x[2] === 'dip').map((x) => o(x[0], x[1])).join('')}</optgroup>`; };
function arsFormIc() {
  const K = arsKur(), not = `<p>Bir al, bir sat şartı seç; İvme bunu o varlığın gerçek geçmişinde çalıştırsın.</p><p><b>ve:</b> şartların hepsi aynı gün tutmalı. <b>ya da:</b> yollardan biri yeter.</p><p>İşaret kapanışta oluşur, işlem ertesi günün kapanışında yapılır. Elde değilken para ${K.k === 'ONS' ? 'ABD 13 haftalık bonosunda' : "PPF'de"} durur. ${arsMasrafYz(K.k)} Vergi yok.</p><p>Zarar, kâr ya da süre yüzünden satıldıysa, al şartı bozulup yeniden oluşana kadar beklenir.</p>`;
  return `${kb('Kuralını kur', { i: bi('ars_kur', 'Nasıl çalışır?', not) })}<div class="ars-t"><label class="f">Varlık<select class="in" id="arsVarlik">${arsVarlikSec(K.k)}</select></label><label class="f">Hazır kural<select class="in" id="arsHazir">${arsHazirSec(K)}</select></label></div>${arsYan('al', K)}${arsYan('sat', K)}<button class="btn ars-dn" data-act="arsDene">Dene</button>`;
}
/* defter: { i, k, al, sat, t, et: [dönem adları], d: [[kural, tutmak, boşta, en derin düşüş, tutmanınki, işlem]], ig: karta sabit, n: not } */
const ARS_TOHUM = [['geri', [[14.3453, 6.7254, 6.709, -44, -71, 19], [10.3896, 9.572, 1.9249, -34, -45, 23]]], ['k1', [[14.2141, 6.7254, 6.709, -32, -71, 188], [5.1092, 9.572, 1.9249, -29, -45, 296]]], ['k2', [[14.674, 6.7254, 6.709, -32, -71, 130], [6.2876, 9.572, 1.9249, -26, -45, 202]]], ['mk', [[14.9583, 6.7254, 6.709, -38, -71, 27], [9.7404, 9.572, 1.9249, -34, -45, 39]]]];
function arsDef() { // ilk açılışta 25 Aralık 2026'da konuşulan dört ons kuralı
  const x = store.get('arsDefter', null); if (Array.isArray(x)) return x.filter((q) => q && ARS && q.k && Array.isArray(q.al) && Array.isArray(q.sat) && Array.isArray(q.d) && q.al.flat().concat(q.sat.flat()).every((s) => KD_K[s[0]]));
  return ARS_TOHUM.map(([id, d], i) => ({ i: i + 1, k: 'ONS', ...arsKopya(arsKural(id)), t: '2026-12-25', et: ['1972–99', '2000–26'], d, ig: i ? 0 : 1, n: '' }));
}
const arsDefYaz = (L) => { const ig = L.filter((x) => x.ig || x.n), ob = L.filter((x) => !x.ig && !x.n); store.set('arsDefter', ig.concat(ob.slice(-120)).sort((a, b) => a.i - b.i)); }, arsDefAd = (x) => arsAdi(x, x.k) || arsBuyuk(`al: ${kdCumle(x.al, { kod: x.k })}; sat: ${kdCumle(x.sat, { kod: x.k })}`);
function arsDefEkle(K, r) { // aynı kural aynı varlıkta yeniden denenirse satırı yenilenir
  const L = arsDef(), a = arsAnah(K), e = L.find((x) => arsAnah(x) === a), y = (v) => Math.round(v * 1e4) / 1e4, k = { et: r.D.map((d) => arsDn(ARS_SER[K.k], d)), d: r.D.map((d) => [y(d.kural), y(d.tut), y(d.nakit), Math.round(d.dus), Math.round(d.dusT), d.islem]), t: bugunIso() };
  if (e) Object.assign(e, k); else L.push({ i: Math.max(0, ...L.map((x) => x.i)) + 1, k: K.k, al: arsKopya(K.al), sat: arsKopya(K.sat), ig: 0, n: '', ...k }); arsDefYaz(L);
}
function arsHukum(r, k) { // [başlık, renk]
  const h = r.D.map((d) => arsYon(d.kural - d.tut)), et = r.D.map((d) => arsDn(ARS_SER[k], d)), i = h.indexOf(1);
  if (h.length === 1) return [['Hep tutmanın gerisinde kaldı', 'dn'], ['Hep tutmaktan farkı yok', ''], ['Hep tutmayı geçti, ama tek dönemde', 'am']][h[0] + 1]; if (h[0] === h[1]) return [['İki dönemde de hep tutmanın gerisinde', 'dn'], ['Hep tutmaktan farkı yok', ''], ['İki dönemde de hep tutmayı geçti', 'up']][h[0] + 1];
  return i >= 0 ? [`Yalnız ${arsDe(et[i])} öne geçti${h[1 - i] ? '' : ', öbüründe fark yok'}`, 'am'] : [`Öne geçemedi, ${arsDe(et[h.indexOf(-1)])} geride kaldı`, 'dn'];
}
function arsSonucKart(K, r) {
  if (!r.L.length) return `<div class="card" id="arsSnc">${kb(`${arsKod(K.k)}: sonuç`)}<div class="ars-h dn">Bu kural hiç alım yapmadı</div><div class="small sub">Al şartı hiç oluşmadı ya da her seferinde sat şartıyla aynı güne geldi. Şartlardan birini değiştir.</div></div>`;
  const A = ARS_SER[K.k], [bas, renk] = arsHukum(r, K.k), b = arsBos(K.k), hep = r.D.flatMap((d) => [d.kural, d.tut, d.nakit]).map((v) => ['', v]), al = r.D.map((d) => Math.ceil(d.islem / 2));
  return `<div class="card" id="arsSnc">${kb(`${arsKod(K.k)}: sonuç`, { sag: K.k === 'ONS' ? 'yılda, dolarla' : 'yılda, TL' })}<div class="ars-h ${renk}">${bas}</div>
    ${r.D.map((d, i) => `<div class="ars-b"><h4>${arsDn(A, d)}<span class="${arsRk(d.kural - d.tut)}">${arsFk(d.kural - d.tut)} puan</span></h4>${mrCb([['Kuralın', d.kural, d.kural >= d.tut ? 'var(--up)' : 'var(--dn)'], ['Hep tutmak', d.tut, 'var(--txt)'], [b, d.nakit, 'var(--k-ppf)']], (v) => arsY(v), false, hep)}<div class="small sub">En derin düşüş ${arsY(d.dus, 0)}, tutsaydın ${arsY(d.dusT, 0)}. ${al[i]} alım, sürenin ${arsInde(Math.round(d.ic * 100), '%')} elde.</div></div>`).join('')}</div>`;
}
/* şans mı, gerçek mi: sonucun dayanıklılığı */
function arsGuven(K, r) {
  const iki = r.D.length === 2 && r.D.every(arsOnde), Y = r.yk || (r.yk = kdYakin(K).map((R) => arsKos(K.k, R).D.every(arsOnde))), yg = Y.filter(Boolean).length, al = Math.ceil(r.T.islem / 2), n = arsDef().filter((x) => x.k === K.k).length || 1, p = ARS_SANS[K.k] || ARS_SANS.H, sans = (1 - (1 - p / 100) ** n) * 100, T = ARS_30 && ARS_30.a === kdAnahtar(K) ? ARS_30 : null, bp = r.D.every((d) => d.kural > d.nakit);
  const S = [
    [r.D.length === 2 ? iki : null, 'İki ayrı dönemde de hep tutmayı geçti mi?', r.D.length === 2 ? `${r.D.map((d) => `${arsDe(arsDn(ARS_SER[K.k], d))} ${arsFk(d.kural - d.tut)}`).join(', ')} puan.${r.D.some((d) => !arsYon(d.kural - d.tut)) ? ' Yarım puanın altı fark sayılmaz.' : ''}` : 'Geçmişi kısa, tek dönem var. Bu soru yanıtsız.'],
    [bp, `Boştaki parayı (${arsBos(K.k)}) geçti mi?`, bp ? 'Evet.' : `Hayır: ${r.D.filter((d) => d.kural <= d.nakit).map((d) => `${arsDe(arsDn(ARS_SER[K.k], d))} ${arsBos(K.k)} ${arsY(d.nakit)}, kuralın ${arsY(d.kural)}`).join('; ')}.`],
    [Y.length ? yg / Y.length >= 0.6 : null, 'Yakın ayarlar da geçiyor mu?', Y.length ? `Sayıları %20 oynatınca çıkan ${Y.length} kuralın ${yg === Y.length ? 'hepsi' : yg ? arsSayi(yg, 'si') : 'hiçbiri'} ${r.D.length === 2 ? 'iki dönemde de ' : ''}${yg ? 'geçti' : 'geçmedi'}.${iki && yg / Y.length < 0.6 ? ' Sonuç seçtiğin sayıya bağlı, şans payı büyük.' : ''}` : 'Oynatılacak sayı yok.'],
    [al >= 15, 'Yeterince alım var mı?', al >= 15 ? `${al} alım.` : `${al} alım. Sonuç birkaç alımın iyi ya da kötü gitmesine bağlı.`]];
  if (arsHs(K.k)) S.push([T && T.b ? T.iki / T.n >= 0.4 : null, 'Öbür BIST 30 hisselerinde de işe yarıyor mu?', T ? (T.b ? `Geçmişi yeten ${T.n} hissenin ${T.iki ? arsInde(T.iki) : 'hiçbirinde'} iki dönemde de öne geçti${T.iki ? '' : 'diği olmadı'}${T.bir ? `, ${arsInde(T.bir)} yalnız birinde` : ''}. Ortalama fark ${T.f.map((x) => arsFk(x)).join(' ve ')} puan.` : `Bakılıyor: ${T.s}/${T.h}`) : 'Tek hissede tutan kural çoğu zaman şanstır.', T ? '' : '<button class="btn ghost xs" data-act="ars30" style="margin-top:9px">30 hissede dene</button>']);
  const evet = S.filter((x) => x[0] === true).length, cv = S.filter((x) => x[0] !== null).length, yuz = p < 5 ? `1.000 kuraldan ${arsSayi(Math.round(p * 10), 'si')}` : `100 kuraldan ${arsSayi(Math.round(p), 'si')}`, sec = arsAltin(K.k) && /\[75,250,"s"/.test(kdAnahtar(K));
  return `<div class="card" id="arsGuven">${kb('Şans mı, gerçek mi?', { sag: `${cv} soruda ${evet} evet` })}${S.map(([ok, ad, alt, dug]) => arsSart([ad, ok, alt, dug])).join('')}<div class="note" style="margin-top:10px">${arsKod(K.k)} için ${n}. denemen. Rastgele kurulan ${yuz} de iki dönemde birden geçiyor; ${n > 1 ? `${n} denemeden en az birinin şansla geçme ihtimali %${Math.max(1, Math.round(sans))}` : 'çok deneme yaptıkça şansla geçen de çıkar'}.${sec ? ' 75 ve 250 ikilisini altın için binlerce ayar arasından seçmiştik; gerçek şans payı bundan büyüktür.' : ''}</div></div>`;
}
function arsDeger(A, s, p, r) { // şartın bugünkü sayıları
  const n = A.c.length - 1, c = A.c[n], fk = (a, b) => { const x = (a / b - 1) * 100; return `${mrYo(x)} ${x >= 0 ? 'üstünde' : 'altında'}`; }, h = r && r.simdi.h ? r.L[r.L.length - 1] : null, hv = h && h.s === null;
  switch (s) {
    case 'fu': case 'fa': { const o = kdO(A, p[0], p[1])[n]; return `Fiyat ${arsFy(c)}, ortalama ${arsFy(o)}: ${fk(c, o)}`; }
    case 'ou': case 'oa': { const a = kdO(A, p[0], p[2])[n], b = kdO(A, p[1], p[2])[n]; return `${arsFy(a)} ve ${arsFy(b)}: ${fk(a, b)}`; }
    case 'mg': case 'md': { const x = (kdO(A, p[0], p[2])[n] / kdO(A, p[1], p[2])[n] - 1) * 100; return `Arası şu an ${rpY(x)}`; }
    case 'zu': { const u = kdUc(A.c, p[0], true)[n]; return `Zirve ${arsFy(u)}, fiyat ${c >= u ? 'zirvede' : `${mrYo((c / u - 1) * 100)} altında`}`; }
    case 'zd': { const u = kdUc(A.c, p[0], false)[n]; return `Dip ${arsFy(u)}, fiyat ${c <= u ? 'dipte' : `${mrYo((c / u - 1) * 100)} üstünde`}`; }
    case 'gu': case 'gd': return `Şu an ${rpY((c / A.c[n - p[0]] - 1) * 100)}`;
    case 'pu': case 'pd': return `${arsKod(A.kod)} ${rpY((c / A.c[n - p[0]] - 1) * 100)}, ${arsBos(A.kod)} ${rpY((Math.exp(A.n[n] - A.n[n - p[0]]) - 1) * 100)}`;
    case 'ru': case 'ra': return `RSI şu an ${Math.round(kdBel(A, `r${p[0]}`, () => kdRsi(A.c, p[0]))[n])}`;
    case 'mu': case 'ma': { const [m, g] = kdBel(A, `m${p[0]},${p[1]},${p[2]}`, () => kdMacd(A.c, p[0], p[1], p[2])); return `MACD ${m[n] >= g[n] ? 'sinyalin üstünde' : 'sinyalin altında'}`; }
    case 'su': case 'sa': { const z = kdBel(A, `s${p[0]},${p[1]}`, () => kdSuper(A.h, A.l, A.c, p[0], p[1]))[1][n]; return `Çizgi ${arsFy(z)}, fiyat ${fk(c, z)}`; }
    case 'bu': case 'ba': { const m = kdO(A, p[0], 's')[n], d = kdStd(A.c, kdO(A, p[0], 's'), p[0])[n], z = m + (s === 'bu' ? 1 : -1) * p[1] * d; return `Bant ${arsFy(z)}, fiyat ${fk(c, z)}`; }
    case 'ku': case 'ka': return `Stokastik şu an ${Math.round(kdBel(A, `k${p[0]}`, () => kdStok(A.h, A.l, A.c, p[0]))[n])}`;
    case 'eu': case 'ed': { const q = A.c.map((v, i) => v / A.x[i]), o = kdSma(q, p[0])[n]; return `Oran ortalamasının ${fk(q[n], o)}`; }
    case 'xu': case 'xd': return `BIST100 ortalamasının ${fk(A.x[n], kdSma(A.x, p[0])[n])}`;
    case 'iz': case 'zk': case 'kr': case 'gn': { if (!hv) return 'Yalnız eldeyken bakılır'; if (s === 'gn') return `${n - h.a} iş günü geçti`; if (s === 'iz') { let z = 0; for (let i = h.a; i <= n; i++) z = Math.max(z, A.c[i]); return `Zirveden şu an ${rpY((c / z - 1) * 100)}`; } return `Alıştan beri ${rpY((c / A.c[h.a] - 1) * 100)}`; }
    default: return '';
  }
}
const arsKz = (x) => rpY(x, Math.abs(x) >= 99.5 ? 0 : 1); // alımın kazancı
function arsBugunKart(K, r) { // kuralın bugünkü hâli, şart şart
  const A = ARS_SER[K.k], n = A.c.length - 1, son = r.L[r.L.length - 1], blok = (y) => `<h4 class="ars-bs y-${y}">${y === 'al' ? 'Al' : 'Sat'}</h4>${K[y].map((g, gi) => `${gi ? '<div class="ars-ya"><span>ya da</span></div>' : ''}${g.map(([s, p]) => { const d = !!KD_K[s].din, ok = d ? null : !!KD_K[s].f(A, p)[n]; return `<div class="ars-c${ok ? (y === 'sat' ? ' yok' : '') : ' bos'}"><i aria-hidden="true">${ok === null ? '–' : ok ? '✓' : '✕'}</i><span>${arsBuyuk(KD_K[s].yz(p, A))}<small>${arsDeger(A, s, p, r)}</small></span></div>`; }).join('')}`).join('')}`;
  const yeni = r.simdi.i === n, ne = r.simdi.h ? (yeni ? `Al işareti ${arsGunDe(r.simdi.t)} geldi; kurala göre sonraki kapanışta alınır.` : `Kurala göre ${arsAra(K.k)} elinde olurdu: al işareti ${arsGunDe(r.simdi.t)} geldi, alımdan beri ${arsKz(son.g)}.`) : yeni ? `Sat işareti ${arsGunDe(r.simdi.t)} geldi; kurala göre sonraki kapanışta satılır.` : r.simdi.i ? `Kurala göre dışarıda olurdun: sat işareti ${arsGunDe(r.simdi.t)} geldi. Son alım ${Math.abs(son.g) < 0.05 ? 'başa baş' : `${arsKz(son.g)} ile`} kapandı.` : 'Kurala göre dışarıda olurdun.';
  const tv = arsNasil(K, K.k); return `<div class="card">${kb('Kuralın bugün ne diyor?', { i: tv ? bi('ars_tv', "TradingView'de nasıl kurarım?", `<p>${tv}</p><p>${arsHs(K.k) ? "TradingView temettüyü düşmeyebilir; ortalamalar birkaç kuruş farklı çıkabilir." : K.k === 'XU' ? 'Rakamlar aynı kapanışlardan hesaplanır.' : 'Burada New York vadeli altının kapanışı kullanılır; spot fiyatla küçük fark olabilir.'}</p>`) : '', sag: `<span class="${r.simdi.h ? 'up' : 'dn'}">${r.simdi.h ? 'elinde' : 'dışarıda'}</span>` })}<div class="small sub" style="margin-bottom:4px">${ne}</div>${blok('al')}${blok('sat')}</div>`;
}
function arsCizimIc(K, r) {
  const A = ARS_SER[K.k], n = A.c.length, SR = arsSureler(A).filter((x) => x[0] !== '1'), s = SR.some((x) => x[0] === ARS_CS) ? ARS_CS : 'hep', i0 = Math.max(r.i0, arsBas(A, s)), I = arsSeyrek(i0, n), t = I.map((i) => A.t[i]), yer = (i) => { let a = 0, b = I.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (I[m] < i) a = m; else b = m; } return i - I[a] < I[b] - i ? a : b; }, renk = arsAltin(K.k) ? 'var(--gold)' : 'var(--txt)', fy = ARS_CG === 'fiyat', L = r.L.filter((x) => (x.s === null ? n : x.s) > i0), uzun = A.t[n - 1] - A.t[i0] > 1500;
  let g; if (fy) {
    const nokta = L.length > 24 ? [] : L.flatMap((x) => [...(x.a >= i0 ? [{ i: yer(x.a), v: A.c[I[yer(x.a)]], al: true }] : []), ...(x.s !== null ? [{ i: yer(x.s), v: A.c[I[yer(x.s)]], al: false }] : [])]);
    g = grCiz('arsc', { t, S: [{ v: I.map((i) => A.c[i]), renk, w: 2 }], bant: L.map((x) => [A.t[x.a], A.t[x.s === null ? n - 1 : x.s]]), nokta, log: uzun, y: arsYEks, x: arsXe(t, s), H: 200, oku: (q) => { const i = I[q], x = L.find((e) => e.a <= i && (e.s === null || i <= e.s)); return `<span>${i === n - 1 ? 'Bugün' : arsGun(kdIso(A.t[i]))}</span><b>${arsFy(A.c[i])}</b><span>${x ? `elde, ${arsGunDe(kdIso(A.t[x.a]))} aldı` : 'dışarıda'}</span>`; }, etiket: `${arsKod(K.k)} fiyatı ve kuralın elde tuttuğu dönemler` });
  } else {
    const e0 = r.E[i0], q0 = r.Q[i0], e = I.map((i) => 100 * Math.exp(r.E[i] - e0)), q = I.map((i) => 100 * Math.exp(r.Q[i] - q0));
    g = grCiz('arsc', { t, S: [{ v: e, renk: 'var(--up)', w: 2.2 }, { v: q, renk, w: 1.6 }], log: uzun, y: arsYEks, x: arsXe(t, s), H: 200, oku: (j) => `<span>${j === I.length - 1 ? 'Bugün' : arsGun(kdIso(t[j]))}</span><b>${num(e[j])}</b><span>tutsaydın ${num(q[j])}</span>`, etiket: 'Kuralla ve hep tutarak 100 birimin değeri' });
  }
  const son = r.L.slice(-10).reverse();
  return `${kb(fy ? 'Nerede aldı, nerede sattı?' : `100 ${K.k === 'ONS' ? 'dolar' : 'TL'} ne oldu?`)}${arsSeg('arsCg', [['fiyat', 'Al sat yerleri'], ['yuz', `100 ${K.k === 'ONS' ? 'dolar' : 'TL'}`]], ARS_CG, 'Grafik', 'ars-s')}${arsSeg('arsCs', SR, s, 'Süre', 'ars-s ince')}${g}
    <div class="leje gr-lej">${fy ? `<span><i class="gr-lb"></i>elde tuttuğu günler</span>${L.length > 24 ? '' : '<span><i class="gr-u al"></i>al</span><span><i class="gr-u"></i>sat</span>'}` : `<span><i style="border-color:var(--up)"></i>Kuralın</span><span><i style="border-color:${renk}"></i>Hep tutmak</span>`}</div>
    <details class="nb-dn" data-kat="arsyil"${ACIK.arsyil ? ' open' : ''}><summary>Yıl yıl</summary><div>${arsYilTablo(K, r)}</div></details>${son.length ? `<details class="nb-dn" data-kat="arsal"${ACIK.arsal ? ' open' : ''}><summary>Son alımlar</summary><div>${son.map((x) => `<div class="ars-z"><span>${arsGun(kdIso(A.t[x.a]))} <i>→</i> ${x.s === null ? 'sürüyor' : arsGun(kdIso(A.t[x.s]))}<small>${arsFy(A.c[x.a])} ve ${arsFy(A.c[x.s === null ? n - 1 : x.s])}</small></span><b class="${kzSinif(x.g)}">${arsKz(x.g)}</b></div>`).join('')}<div class="note" style="margin-top:8px">Fiyatlar ${arsHs(K.k) ? 'temettü ve bölünmeye göre düzeltilmiş, ' : ''}masraf düşülmüş.</div></div></details>` : ''}`;
}
function arsYilTablo(K, r) {
  const A = ARS_SER[K.k], y1 = arsYil(A.t[A.t.length - 1]), Y = Array.from({ length: 10 }, (_, i) => y1 - 9 + i), t0 = arsYil(A.t[r.i0]), E = arsYillik(A, (i) => r.E[i]), Q = arsYillik(A, (i) => r.Q[i]), al = (o) => Y.map((y) => (y <= t0 || o[y] === undefined ? null : o[y])), e = al(E), q = al(Q), g = Y.filter((_, i) => e[i] !== null && e[i] > q[i]).length, n = e.filter((v) => v !== null).length;
  return `${mrIsi(Y, [['Kuralın', e], ['Hep tutmak', q]], 90)}<div class="note" style="margin-top:8px">${n ? (g ? `${n} yılın ${arsInde(g)} kuralın önde. ` : `Kuralın ${n} yılın hiçbirinde öne geçemedi. `) : ''}Yılın değişimi, %.${mrBugune(ARS.t)}</div>`;
}
function arsSonucIc() { // form altındaki bölüm: sonuç ya da ne yapılacağı
  const K = arsKur(), a = arsAnah(K), tanidik = arsDef().some((x) => arsAnah(x) === a);
  if ((!ARS_R || ARS_R.a !== a) && tanidik && arsIste(K.k)) ARS_R = { a, r: arsKos(K.k, K) };
  if (ARS_R && ARS_R.a === a) { const r = ARS_R.r; if (!r.L.length) return arsSonucKart(K, r); return `${arsSonucKart(K, r)}${arsGuven(K, r)}<div class="card" id="arsCizim">${arsCizimIc(K, r)}</div>${arsBugunKart(K, r)}${arsIgneDug(K)}`; }
  if (ARS_HAL[K.k]) return arsBekle(K.k); return `<div class="card"><div class="small sub">${ARS_R ? 'Kural değişti. Sonucu görmek için <b>Dene</b>’ye bas.' : 'Şartlarını seç, <b>Dene</b>’ye bas. Sonuç burada çıkar ve defterine yazılır.'}</div></div>`;
}
function arsIgneDug(K) { const x = arsDef().find((q) => arsAnah(q) === arsAnah(K)); return x ? `<button class="btn ghost" data-act="arsIgne" data-i="${x.i}">${x.ig ? `${arsKod(K.k)} kartından çıkar` : `${arsKod(K.k)} kartına ekle`}</button>` : ''; }
const arsDene = () => `<div class="card" id="arsForm">${arsFormIc()}</div><div id="arsSonuc" aria-live="polite">${arsSonucIc()}</div>`;
const arsParca = (id, f) => { const e = document.getElementById(id); if (e) e.innerHTML = f(); };
async function arsCalistir() {
  const K = arsKur(), b = document.querySelector('.ars-dn'); if (b) { b.disabled = true; b.textContent = 'Hesaplanıyor'; }
  try { await arsSeri(K.k); delete ARS_HAL[K.k]; await new Promise((f) => setTimeout(f, 30)); const r = arsKos(K.k, K); ARS_R = { a: arsAnah(K), r }; arsDefEkle(K, r); arsParca('arsSonuc', arsSonucIc); const s = document.getElementById('arsSnc'); if (s) window.scrollTo({ top: s.getBoundingClientRect().top + window.scrollY - 56, behavior: AZ_HAREKET() ? 'auto' : 'smooth' }); } catch (e) { console.warn('araştır', e); toast('Fiyat geçmişi inemedi. Bağlantını kontrol et.'); }
  const c = document.querySelector('.ars-dn'); if (c) { c.disabled = false; c.textContent = 'Dene'; }
}
async function arsOtuz() { // aynı kuralı bugünkü BIST 30'un geçmişi yeten hisselerinde dener
  const K = arsKopya(arsKur()), a = kdAnahtar(K), H = arsHisseler().filter((k) => ARS.v[k].b === 30), T = ARS_30 = { a, s: 0, h: H.length, n: 0, iki: 0, bir: 0, b: false }, O = [], ln = (x) => Math.log(1 + x / 100), bu = () => /^#arastir/.test(location.hash) && ARS_30 === T && ARS_R && kdAnahtar(arsKur()) === a;
  const yaz = () => { if (bu()) { const e = document.getElementById('arsGuven'); if (e) e.outerHTML = arsGuven(arsKur(), ARS_R.r); } }; yaz();
  for (let i = 0; i < H.length; i += 5) {
    if (ARS_30 !== T) return; let A; try { A = await Promise.all(H.slice(i, i + 5).map((k) => arsSeri(k))); } catch (e) { ARS_30 = null; toast('Hisselerin geçmişi inemedi. Bağlantını kontrol et.'); if (bu() || document.getElementById('arsGuven')) arsParca('arsSonuc', arsSonucIc); return; }
    for (const s of A) { const r = kdKos(s, K, { masraf: ayar.kom() }); T.s++; if (r.D.length === 2 && s.t[r.i0] <= kdGunNo('2012-12-31')) O.push(r.D); } await new Promise((f) => setTimeout(f, 20)); if (i % 10 === 0) yaz();
  }
  T.n = O.length; T.iki = O.filter((d) => d.every(arsOnde)).length; T.bir = O.filter((d) => d.filter(arsOnde).length === 1).length;
  T.f = [0, 1].map((i) => { const o = (y) => (Math.exp(O.reduce((t, d) => t + ln(d[i][y]), 0) / O.length) - 1) * 100; return o('kural') - o('tut'); }); T.b = true; yaz();
}

/* ---------- 4) Karne: hangi gösterge işe yarıyor? ---------- */
let ARS_KV = 'H';
function arsKarne() {
  const seg = arsSeg('arsKv', [['H', 'Hisse'], ['XU', 'BIST100'], ['ONS', 'Ons'], ['GRAM', 'Gram']], ARS_KV, 'Varlık');
  if (ARS_KV !== 'H') return seg + arsGosterge(ARS_KV, true) + kimKarne(ARS_KV);
  const L = ARS_I.map(([id, ad, tur, al, sat, h]) => ({ id, ad, tur, alt: tur === 'dip' ? 'dipten alır' : '', f: h.slice(0, 2), d: [h[4] - ARS_HT.dus[0], h[5] - ARS_HT.dus[1]], h, al, sat }));
  const kutu = (x) => `${arsKutuBas(x.id, '')}${[0, 1].map((i) => bks(`${ARS_HT.et[i]}, yılda`, arsY(ARS_HT.tut[i] + x.f[i]), arsRk(x.f[i]), `hep tutmak ${arsY(ARS_HT.tut[i])}; hisselerin ${arsInde(x.h[2 + i], '%')} öne geçti`)).join('')}${bks('En derin düşüş', `${arsY(x.h[4], 0)} ve ${arsY(x.h[5], 0)}`, '', `tutmak ${arsY(ARS_HT.dus[0], 0)} ve ${arsY(ARS_HT.dus[1], 0)}`)}${bks('Alım', arsSik(x.h[6]), '', `sürenin ${arsInde(x.h[7], '%')} elde`)}${arsDeneBag(x.id, arsHs(arsKur().k) ? arsKur().k : 'THYAO')}`;
  const not = `<p>Bugünkü BIST 100’den, 2010–17 ve 2018–26’da ölçülebilen ${ARS_HT.n} hissede aynı kural çalıştırıldı; tablo ortalamalarını gösterir. Boştaki para PPF'de, her alış ve satışta %0,2 masraf, temettü dahil, vergi yok.</p><p>Bugünkü listeye girenler geçmişte iyi giden şirketler. Batanlar burada yok; tutmanın gerçek sonucu daha zayıftı.</p><p>Ölçüm tarihi 25 Aralık 2026.</p>`;
  return `${seg}<div class="card" id="arsKarne">${kb('Hissede hangi gösterge işe yarıyor?', { i: bi('ars_kn', 'Nasıl ölçüldü?', not) })}${ucSatir(`${ARS_I.length} göstergenin hiçbiri hisselerde iki dönemde birden hep tutmayı geçmedi. Dipten alanlar ikisinde de geride kaldı.`, 'Gösterge yönü gecikerek görür: yükselişin başını kaçırır, düşüşün başına yakalanır. 2018–26’da yükselişler sert ve uzun olduğu için bir bölümü işe yaradı.', 'Gösterge zararı da sınırlamıyor: 26’sı da, parayı baştan hisse ve PPF diye bölüp payını hiç değiştirmemekten daha derin düştü. Düşüşü azaltmak istiyorsan göstergeye değil, ne kadar koyduğuna bak.')}${arsTabloHtml(L, ARS_HT.et, kutu)}</div>${kimKarne('H')}`;
}

/* ---------- 5) Defterim ---------- */
let ARS_DA = 0; // açık satır
function arsDefterim() {
  const L = arsDef().slice().sort((a, b) => (b.ig || 0) - (a.ig || 0) || b.i - a.i), gec = L.filter((x) => x.d.length === 2 && x.d.every((d) => arsYon(d[0] - d[1]) === 1)).length;
  if (!L.length) return srkKararlar() + '<div class="card"><div class="small sub">Defterin boş. Kural dene bölümünde denediğin her kural, tutsa da tutmasa da buraya yazılır.</div></div>';
  const sr = (x) => { const v = ARS.v[x.k], ac = ARS_DA === x.i; return `<div class="ars-e${ac ? ' ac' : ''}"><button data-act="arsDefAc" data-i="${x.i}" aria-expanded="${ac}"><span class="ars-eu"><b class="code">${arsKod(x.k)}</b>${x.ig ? '<em>kartta</em>' : ''}<small>${kisaTarih(x.t)}</small></span><span class="ars-ea">${esc(arsDefAd(x))}</span><span class="ars-ed">${x.d.map((d, i) => `<span>${x.et[i]} <b class="${arsRk(d[0] - d[1])}">${arsFk(d[0] - d[1])}</b></span>`).join('')}</span></button>${ac ? `<div class="ars-ei">${arsAdi(x, x.k) ? `<p><b>Al:</b> ${kdCumle(x.al, { kod: x.k })}.</p><p><b>Sat:</b> ${kdCumle(x.sat, { kod: x.k })}.</p>` : ''}${x.d.map((d, i) => bks(`${x.et[i]}, yılda`, arsY(d[0]), arsRk(d[0] - d[1]), `hep tutmak ${arsY(d[1])}. En derin düşüş ${arsY(d[3], 0)}, tutmakta ${arsY(d[4], 0)}`)).join('')}<textarea class="in ars-n" data-defnot="${x.i}" rows="2" maxlength="600" placeholder="Not: ne öğrendin?" aria-label="Deneme notu">${esc(x.n || '')}</textarea><div class="ars-dg">${v ? `<button class="btn sm" data-act="arsAc" data-i="${x.i}">Aç</button><button class="btn ghost sm" data-act="arsIgne" data-i="${x.i}">${x.ig ? 'Karttan çıkar' : 'Karta ekle'}</button>` : ''}<button class="btn ghost sm" data-act="arsDefSil" data-i="${x.i}">Sil</button></div></div>` : ''}</div>`; };
  const not = '<p>Denediğin her kural kendiliğinden yazılır; tutmayanlar da kalır. Yalnız tutanları saklamak insanı yanıltır: yüz kural deneyen biri, işe yaramasa da birkaç «kazanan» bulur.</p><p>Rakamlar hep tutmaya göre yılda puan farkı, denediğin günkü hesapla. Karta eklediğin kural, varlığın kartında bugünkü hâliyle görünür.</p>';
  return `${srkKararlar()}<div class="card" id="arsDefter">${kb('Denediğin kurallar', { i: bi('ars_df', 'Neden tutmayanlar da var?', not), sag: `${L.length} deneme` })}<div class="small sub" style="margin-bottom:6px">${gec ? `${L.length} denemenin ${arsSayi(gec, 'si')} iki dönemde de hep tutmayı geçti.` : 'Hiçbiri iki dönemde birden hep tutmayı geçmedi.'} Satıra dokun; aç, not yaz ya da varlığın kartına ekle.</div>${L.map(sr).join('')}</div>`;
}

/* ---------- ekran ---------- */
function ekranArastir() {
  const [, alt, bol] = (location.hash || '').split('/'), bas = () => head('Araştır', 'Göstergeler ne diyor, kuralın tutar mıydı?', `<a class="iconbtn" href="#liste/hisse" data-act="geri" aria-label="Geri dön">${ARS_GERI}</a>`);
  if (!ARS) { const bek = !!ARS_BEK || Date.now() - ARS_SAAT > 8000; if (bek) arsYukle(); return `${bas()}<div class="card"${bek ? ' aria-busy="true"' : ''}><div class="small sub${bek ? ' ars-bk' : ''}">${bek ? 'Kartlar yükleniyor' : 'Kartlar inemedi. İnternet bağlantını kontrol et.'}</div>${bek ? '' : '<button class="btn ghost sm" style="margin-top:12px" data-act="arsYeniden">Yeniden dene</button>'}</div>`; }
  if (ARS.t < D.dataDate && Date.now() - ARS_SAAT > 6e5) arsYukle();
  kimIste(); srkIste();
  if (alt && ARS.v[alt]) { if (bol && (bol !== 'kimlik' || KIM)) { BOL.arsD = bol; history.replaceState(history.state, '', `#arastir/${alt}`); } else if (BOL.arsK !== alt) BOL.arsD = 'bugun'; BOL.arsK = alt; return arsAyrinti(alt); } // doğrudan bölüme gelen bağlantı; yeni açılan hisse özetle başlar, geri tuşu kaldığın bölüme döner
  const yok = alt && !SEK_YER.arastir[alt] ? `<div class="banner">${ICON.warn}<span>${esc(decodeURIComponent(alt)).slice(0, 12)} için kart yok. Kartlar yalnız BIST 100 hisseleri, BIST100 ve altın için hazırlanıyor.</span></div>` : '';
  return `${bas()}${yok}${sekmeli('arastir', 'Araştır bölümleri', [['varlik', 'Varlıklar', true, arsListe], ['dene', 'Kural dene', true, arsDene], ['karne', 'Karne', true, arsKarne], ['defter', 'Defterim', true, arsDefterim]], 'varlik')}${ARS_NOT}`;
}
SEK_YER.arastir = { varlik: ['varlik'], dene: ['dene'], karne: ['karne'], defter: ['defter'] };
EKRAN.arastir = ekranArastir;
const arsLink = (h, ad, alt) => grup(`<a class="kr-git" href="${h}"><span class="ct">${ad}</span><small>${alt}</small></a>`); // öbür ekranlardan tek satırlık bağlantı

document.addEventListener('click', (e) => { // bağlantı ekranı değiştirmeden önce seçim hazırlanır
  const a = e.target.closest && e.target.closest('[data-act="arsGit"]'); if (!a || !ARS) return; arsKurDegis(a.dataset.k, a.dataset.r ? arsKural(a.dataset.r) : null);
}, true);
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-act^="ars"]'); if (!b) return; const v = b.dataset.v, act = b.dataset.act, K = ARS && ARS_K, [y, gi, i] = (b.dataset.y || '').split('|'), no = Number(b.dataset.i);
  const form = () => { arsYaz(); arsParca('arsForm', arsFormIc); arsParca('arsSonuc', arsSonucIc); };
  switch (act) {
    case 'arsYeniden': if (b.dataset.k) delete ARS_HAL[b.dataset.k]; else ARS_SAAT = 0; break;
    case 'arsListe': ARS_L = v; ARS_ARA = ''; store.set('arsListe', v, true); break;
    case 'arsSira': ARS_SR = (ARS_SR + 1) % ARS_SIRA.length; b.textContent = ARS_SIRA[ARS_SR][0]; return arsParca('arsL', arsListeIc);
    case 'arsOlcu': ARS_OL = v; break;
    case 'arsSure': ARS_GS = v; break;
    case 'arsKv': ARS_KV = v; break;
    case 'arsCg': ARS_CG = v; return arsParca('arsCizim', () => arsCizimIc(K, ARS_R.r));
    case 'arsCs': ARS_CS = v; return arsParca('arsCizim', () => arsCizimIc(K, ARS_R.r));
    case 'arsVe': K[y][gi].push([y === 'al' ? 'fu' : 'fa', kdVars('fu')]); return form();
    case 'arsYa': K[y].push([[y === 'al' ? 'fu' : 'iz', kdVars(y === 'al' ? 'fu' : 'iz')]]); return form();
    case 'arsSil': K[y][gi].splice(Number(i), 1); if (!K[y][gi].length) K[y].splice(Number(gi), 1); return form();
    case 'arsDene': arsCalistir(); return;
    case 'ars30': arsOtuz(); return;
    case 'arsDefAc': ARS_DA = ARS_DA === no ? 0 : no; break;
    case 'arsAc': { const x = arsDef().find((q) => q.i === no); if (!x) return; arsKurDegis(x.k, x); ARS_R = null; location.hash = '#arastir/dene'; if (/^#arastir$/.test(location.hash)) break; return; }
    case 'arsIgne': { const L = arsDef(), x = L.find((q) => q.i === no); if (!x) return; x.ig = x.ig ? 0 : 1; arsDefYaz(L); toast(x.ig ? `${arsKod(x.k)} kartına eklendi` : 'Karttan çıkarıldı'); break; }
    case 'arsDefSil': arsDefYaz(arsDef().filter((q) => q.i !== no)); toast('Deneme silindi'); break;
    default: return;
  }
  ciz();
});
document.addEventListener('input', (e) => {
  const el = e.target; if (!el || !el.matches) return;
  if (el.id === 'arsAra') { ARS_ARA = el.value; arsParca('arsL', arsListeIc); }
  else if (el.id === 'arsNotIn') { const o = arsNot(), m = el.value; if (m.trim()) o[el.dataset.k] = m; else delete o[el.dataset.k]; store.set('arsNot', o); }
  else if (el.dataset && el.dataset.defnot) { const L = arsDef(), x = L.find((q) => q.i === Number(el.dataset.defnot)); if (x) { x.n = el.value; arsDefYaz(L); } }
});
document.addEventListener('change', (e) => {
  const el = e.target; if (!el || !el.dataset || !ARS) return;
  if (el.id === 'arsOrt') { ARS_GO = el.value; ciz(); return; }
  if (el.id === 'arsVarlik') { arsKurDegis(el.value, null); arsParca('arsForm', arsFormIc); arsParca('arsSonuc', arsSonucIc); return; }
  if (el.id === 'arsHazir') { if (el.value) arsKurDegis(null, arsKural(el.value)); arsParca('arsForm', arsFormIc); arsParca('arsSonuc', arsSonucIc); return; }
  if (!el.dataset.ars) return; const [y, gi, i, j] = el.dataset.ars.split('|'), K = arsKur(), x = K[y] && K[y][gi] && K[y][gi][i]; if (!x) return;
  if (j === 's') { x[0] = el.value; x[1] = kdVars(el.value); arsYaz(); arsParca('arsForm', arsFormIc); arsParca('arsSonuc', arsSonucIc); return; }
  const q = KD_K[x[0]].p[j]; if (q.k === 'tur') x[1][j] = el.value; else { const n = sayiOku(el.value); if (n === null || isNaN(n)) { el.value = virgul(x[1][j]); return toast('Sayı yaz'); } const s = Math.min(q.b, Math.max(q.a, q.s === 1 ? Math.round(n) : Math.round(n / q.s) * q.s)); x[1][j] = s; el.value = virgul(s); if (Math.abs(s - n) > 1e-9) toast(`En az ${virgul(q.a)}, en çok ${virgul(q.b)}${q.s === 1 ? ', tam sayı' : ''}`); }
  arsYaz(); arsParca('arsSonuc', arsSonucIc); const h = document.getElementById('arsHazir'); if (h) h.innerHTML = arsHazirSec(K);
});
if (/^#arastir/.test(location.hash) && window.BM_CIZ) window.BM_CIZ();
