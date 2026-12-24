/* Geçmişte benzer dönemler: borsanın zayıf dönemleri (Piyasa) ve altının derin düşüş dönemleri (Altın).
   Rakamlar motordan (data.json → donem), nedenler buradan gelir: her biri dönemin haberlerinden elle yazıldı.
   Yalnız anlatır; alım satım kararına girmez. app.js'ten sonra yüklenir. */
'use strict';

/* tur: d = dünya, t = Türkiye, i = ikisi birden, y = belirgin tek neden yok */
const DN_BORSA = {
  '2026-09-16': ['i', 'Yatırım fonu krizi', 'Bazı fonlar ödeme yapamadı, SPK 131 fonun tasfiyesine karar verdi; fonların zorunlu satışları düşüşü derinleştirdi. Petrol de 100 doların üstündeydi.', 'https://www.haberler.com/haber/borsa-neden-dusuyor-son-dakika-bist-100-endeksi-20387083-haberi/'],
  '2025-03-19': ['t', 'Siyasi gerilim', 'İstanbul Büyükşehir Belediye Başkanı’nın gözaltına alındığı gün endeks %8,7 düştü; ardından yabancı çıkışı sürdü.', 'https://www.bloomberght.com/borsa-gune-devre-kesiciyle-girdi-3744371'],
  '2025-02-03': ['i', 'ABD gümrük vergileri', 'ABD’nin yeni vergi kararı ile yüksek gelen ocak enflasyonu aynı güne denk geldi.', 'https://www.tgrthaber.com/aktuel/borsa-neden-dustu-2996460'],
  '2024-10-01': ['i', 'İran-İsrail gerilimi, yüksek faiz', 'Füze saldırısı haberi satış getirdi. Mevduat faizi yüksekti, şirket kârları zayıftı.', 'https://www.cumhuriyet.com.tr/ekonomi/borsa-neden-dustu-iran-israil-gerilimi-ve-yuksek-faiz-oranlari-2253496'],
  '2021-09-08': ['y', 'Belirgin tek neden yok', 'Dünyada risk iştahı düşüktü; içeride faiz indirimi 23 Eylül’de başladı. Kısa ve sığ bir dönemdi.', 'https://www.bloomberght.com/yurtdisinda-dusuk-istah-borsa-istanbul-a-da-yansidi-2287115'],
  '2021-06-28': ['y', 'Belirgin tek neden yok', 'Salgında delta varyantı kaygısı ve yabancı satışı konuşuluyordu. Düşüş %2’de kaldı.', 'https://bigpara.hurriyet.com.tr/borsa/haber/borsa-istanbul-gune-dususle-basladi_ID1470514/'],
  '2020-03-09': ['d', 'Salgın ve petrol çöküşü', 'Koronavirüs kaygısına Suudi Arabistan-Rusya petrol anlaşmazlığı eklendi; dünya borsaları sert düştü.', 'https://www.ntv.com.tr/ekonomi/piyasalarda-kara-pazartesi,Izy5Jt385kyWVinPwoiKCg'],
  '2019-03-27': ['t', 'TL sıkışması ve seçim', 'Yurt dışında TL bulamayan yabancı, hisse ve tahvil sattı. Sonra İstanbul seçiminin yenilenmesi ve S-400 gerilimi geldi.', 'https://www.capital.com.tr/blog/para-borsa/borsada-kayip-yuzde-5i-asti'],
  '2018-04-11': ['t', 'Kur şoku', 'TL hızla değer kaybetti; yazın ABD ile Brunson gerilimi ve ağustosta doların 7 lirayı aşması eklendi.', 'https://www.ekonomist.com.tr/makale/tl-varliklar-2019da-firsatlar-sunabilir-6245'],
  '2016-11-01': ['i', 'ABD seçimi, dolar rekoru', 'Trump’ın seçilmesiyle gelişen ülkelerden para çıktı; içeride siyasi gerilim TL’yi daha da zayıflattı.', 'https://www.cumhuriyet.com.tr/haber/lira-siyasetle-pul-oldu-632717'],
  '2016-08-24': ['y', 'Belirgin tek neden yok', 'Eylülde Moody’s Türkiye’nin notunu düşürdü ama endeks dönem başının altına inmedi.', 'https://uzmanpara.milliyet.com.tr/haber-detay/gundem/borsa-gunu-dususle-tamamladi/57431/'],
  '2016-05-20': ['i', 'Başbakan değişikliği, Fed', 'Hükümet değişikliğine Fed’in faiz artıracağı beklentisi ve İngiltere’nin AB oylaması eklendi.', 'https://www.ekonomist.com.tr/makale/yaz-stratejisinde-temkinde-fayda-var-756'],
  '2015-11-19': ['i', 'Rus uçağı krizi', 'Uçağın düşürüldüğü gün endeks %4,4 düştü. Yılbaşında Çin kaynaklı satış geldi.', 'https://uzmanpara.milliyet.com.tr/haber-detay/gundem2/bist-yuzde-4-4-dustu/32000/32729'],
  '2015-06-01': ['i', 'Seçim sonrası belirsizlik', '7 Haziran seçiminden tek parti hükümeti çıkmadı, koalisyon kurulamadı. Ağustosta Çin kaygısı eklendi.', 'https://www.yeniasir.com.tr/yazarlar/bilal_dogan/2015/08/24/dolar-deger-kaybetti-bist-100-son-1-yilin-en-dusuk-seviyesinde'],
  '2015-03-05': ['i', 'Güçlü dolar, faiz tartışması', 'Fed’in faiz artıracağı beklentisi doları güçlendirdi; içeride Merkez Bankası üzerindeki faiz tartışması sürüyordu.', 'https://www.capital.com.tr/piyasalar/borsa/6-yildir-mart-ayinda-dusmuyor'],
  '2013-06-03': ['i', 'Gezi olayları ve Fed', 'Endeks bir günde %10,5 düştü. 20 Haziran’da Fed’in para desteğini azaltacağını söylemesi ikinci dalgayı getirdi.', 'https://www.bloomberght.com/ht-yazarlar/yazi/1370252-gezinin-yan-etkileri'],
  '2011-05-13': ['i', 'Avrupa borç krizi, cari açık', 'Avrupa’da kriz derinleşti; Türkiye’nin yüksek cari açığı riski büyüttü.', 'https://www.capital.com.tr/kose-yazisi/kose-yazisi-433671/2011de-doviz-haric-yatirim-araclari-kaybettirdi'],
  '2011-02-24': ['d', 'Libya ve petrol', 'Kuzey Afrika’daki çatışmalar petrolü sıçrattı, dünya borsaları geriledi.', 'https://www.bloomberght.com/imkbde-rekor-kirildi-yurtdisi-karisik-864657']
};
const DN_TUR = { i: 'Dünya ve Türkiye birlikte', t: 'Türkiye kaynaklı', d: 'Dünya kaynaklı', y: 'Belirgin neden yok' };
/* altın: aynı hikâyenin parçaları tek grupta */
const DN_GRUP = [
  { id: 'fed', ad: 'ABD’de para bolluğunun bitişi', yil: '2013-2016', yazi: 'Fed önce para desteğini kesti, sonra faiz artırmaya hazırlandı. Dolar güçlendikçe faiz getirmeyen altın gözden düştü.' },
  { id: 'kriz', ad: 'Küresel krizde nakit ihtiyacı', yil: '2008', yazi: 'Kriz büyürken fonlar zararlarını kapatmak için altın bile sattı, dolar hızla güçlendi.' }
];
const DN_ALTIN = {
  '2026-10-30': ['', 'Fed yeniden faiz artırıyor', 'ABD’de faizler ve dolar yükseliyor. Ocaktaki rekordan sonra kâr satışı ve fonlardan çıkış da düşüşü büyüttü.', 'https://goldenarkreserve.com/insights/why-is-gold-falling/'],
  '2016-11-30': ['fed', '', 'Trump’ın seçilmesiyle dolar ve ABD tahvil faizleri sıçradı.', 'https://uk.news.yahoo.com/gold-slides-upbeat-u-data-045521553.html'],
  '2015-11-17': ['fed', '', 'Fed’in ilk faiz artışı yaklaşıyordu.', 'https://clips.cato.org/sites/default/files/investing-nov13.pdf'],
  '2015-07-21': ['fed', '', 'Faiz artışı beklentisi ve güçlü dolar; Çin’in altın rezervi de beklenenden az çıktı.', 'https://www.khaleejtimes.com/article/gold-at-five-year-low'],
  '2014-10-31': ['fed', '', 'Fed tahvil alımını bitirdi, aynı hafta Japonya para desteğini büyüttü, dolar fırladı.', 'https://www.bloomberg.com/news/2014-10-31/gold-set-for-second-monthly-loss-on-double-whammy-from-fed-data.html'],
  '2013-04-15': ['fed', '', 'Fed’in desteği azaltacağı kaygısı ve Kıbrıs’ın altın satacağı haberi: bir günde %9 düşüş.', 'https://www.mprnews.org/story/2013/04/15/economy/gold-market'],
  '2008-09-11': ['kriz', '', 'Dolar temmuzdan beri hızla yükseliyordu; ekimde zorunlu satışlar başladı.', 'https://zealllc.com/2008/usdxgold.htm']
};
const dnAy = (t) => `${AY3[Number(t.slice(5, 7)) - 1]} ’${t.slice(2, 4)}`, dnAyU = (t) => `${AYLAR[Number(t.slice(5, 7)) - 1]} ${t.slice(0, 4)}`;
const dnY = (x) => (x === null || x === undefined ? '–' : (x > 0 ? '+' : x < 0 ? '−' : '') + '%' + nf(0).format(Math.abs(x)));
const dnR = (x) => (x === null || x === undefined || x === 0 ? '' : x > 0 ? 'up' : 'dn');
const dnKaynak = (n) => (n && n[3] ? ` <a class="dn-l" href="${esc(n[3])}" target="_blank" rel="noopener">kaynak</a>` : '');
const dnBul = (S, t) => { // motorun başlangıç günü birkaç gün oynarsa da doğru nedeni bulur
  if (S[t]) return S[t]; const g = parseIso(t), k = Object.keys(S).find((x) => Math.abs(parseIso(x) - g) <= 8 * 864e5); return k ? S[k] : null;
};
const dnMed = (a) => { const s = a.filter((x) => x !== null && x !== undefined).sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
const dnPuan = (x, d = 1) => (x === null || x === undefined ? '–' : (x > 0 ? '+' : x < 0 ? '−' : '') + virgul(Math.abs(x), d));
/* koşul tablosu: bugün ne durumda, geçmişte kaç dönem böyleydi */
function dnKosul(ad, B, eps) {
  const satir = ad.map(([et, yon, birim, d], i) => {
    const k = B.k[i], v = B.v[i]; if (k === null || k === undefined) return `<div class="dn-k"><span>${et}</span><b>veri yok</b><span>–</span></div>`;
    const n = eps.filter((e) => e.k[i] === k).length;
    return `<div class="dn-k"><span>${et}</span><b>${yon[k + 1]}<small>${birim === '%' ? (v > 0 ? '+' : v < 0 ? '−' : '') + '%' + virgul(Math.abs(v), d) : dnPuan(v, d) + ' puan'}</small></b><span>${n}/${eps.length}</span></div>`;
  }).join('');
  return `<div class="dn-k h"><span>Koşul</span><b>Bugün</b><span>Geçmişte böyle olan</span></div>${satir}`;
}
const DN_KB = [['Dolar/TL, 3 ay', ['düşüyor', 'sakin', 'hızlı yükseliyor'], '%', 1], ['TL faizi, 6 ay', ['düşüyor', 'yatay', 'yükseliyor'], 'p', 1], ['ABD borsası, 3 ay', ['düşüyor', 'yatay', 'yükseliyor'], '%', 1], ['Net faiz, enflasyona göre', ['altında', '', 'üstünde'], 'p', 1]];
const DN_KA = [['ABD kısa faizi, 1 yıl', ['düşüyor', 'yatay', 'yükseliyor'], 'p', 2], ['ABD 10 yıllık faiz, 1 yıl', ['düşüyor', 'yatay', 'yükseliyor'], 'p', 2], ['Dolar endeksi, 1 yıl', ['zayıflıyor', 'yatay', 'güçleniyor'], '%', 1]];
const DN_DI = { 'düşüyor': 'düşüyordu', 'sakin': 'sakindi', 'hızlı yükseliyor': 'hızlı yükseliyordu', 'yatay': 'yataydı', 'yükseliyor': 'yükseliyordu', 'altında': 'altındaydı', 'üstünde': 'üstündeydi', 'zayıflıyor': 'zayıflıyordu', 'güçleniyor': 'güçleniyordu' };
function dnFark(ad, B, e) { // eşleşen dönemde bugünden farklı olan koşullar
  return ad.map(([et, yon], i) => (B.k[i] !== null && e.k[i] !== null && B.k[i] !== e.k[i] ? `o zaman ${et.split(',')[0]} ${DN_DI[yon[e.k[i] + 1]] || ''}` : '')).filter(Boolean).join('; ');
}
/* TL kazancının alım gücü karşılığı: enflasyon ve PPF aylık seriden (kiyas.json), bu yüzden bir iki puan oynayabilir */
function dnReel(L) { // L: [[başlangıç günü, 12 aylık TL getiri %]] → { orta: reel ortanca, n, g: PPF'yi geçen }
  const C = typeof kyBaglam === 'function' ? kyBaglam() : null; if (!C || typeof gcSeri !== 'function') return null; const B = gcSeri(C), F = B.S.tufe, P = B.S.ppf;
  const R = L.filter(([t, r]) => t && r !== null && r !== undefined).map(([t, r]) => { const i = B.ay.indexOf(t.slice(0, 7)), j = i + 12; return i < 0 || j > B.n ? null : { r: ((1 + r / 100) / (F[j] / F[i]) - 1) * 100, p: 1 + r / 100 > P[j] / P[i] }; }).filter(Boolean);
  return R.length >= 3 ? { orta: dnMed(R.map((x) => x.r)), n: R.length, g: R.filter((x) => x.p).length } : null;
}
const dnReelSoz = (q) => (q ? ` Bu TL olarak; enflasyon düşülünce ortanca <b style="color:var(--txt)">${dnY(q.orta)}</b>, ${q.n} dönemin ${q.g} tanesinde PPF'yi geçti.` : '');
let DN_TUM = false;

/* ---------- Piyasa: borsa zayıfken ne oluyor? ---------- */
function borsaDonemKart() {
  const R = D.donem && D.donem.borsa; if (!R || !R.eps || !R.eps.length) return '';
  const E = R.eps, S = R.sum, N = R.now, kapali = !D.market.ok, ne = N ? dnBul(DN_BORSA, N.s) : null;
  const simdi = kapali && N ? `<div class="dn-s"><b>Şu an zayıf: ${kisaTarih(N.s)} gününden beri ${virgul(N.ay, 1)} ay, en çok %${nf(0).format(Math.abs(N.dd))} düşüş.</b><span>${ne ? `<b>${ne[1]}.</b> ${ne[2]}${dnKaynak(ne)}` : 'Bu dönemin nedeni henüz eklenmedi.'}</span></div>`
    : `<div class="small"><b>${kapali ? 'Borsa şu an zayıf.' : 'Borsa şu an güçlü: hisse alımı açık.'}</b></div>`;
  let benzer = '';
  if (kapali && N && R.bugun) {
    const M = R.ben.s.map((s) => E.find((e) => e.s === s)).filter(Boolean), m = M[0];
    const soz = M.length === 1 ? `<b>En çok ${dnAyU(m.s)} dönemine benziyor:</b> ${R.ben.kac} koşuldan ${R.ben.say} tanesi aynı. ${dnFark(DN_KB, R.bugun, m) ? `Fark: ${dnFark(DN_KB, R.bugun, m)}. ` : ''}O dönem ${virgul(m.ay, 1)} ay sürdü${m.r12 !== null ? `; borsa güçlendikten 12 ay sonra endeks ${dnY(m.r12)}` : ''}. Tek örnek, tahmin değil.`
      : M.length ? `<b>En çok şunlara benziyor:</b> ${M.map((e) => dnAyU(e.s)).join(', ')} (${R.ben.kac} koşuldan ${R.ben.say} tanesi aynı). ${virgul(Math.min(...M.map((e) => e.ay)), 1)} ile ${virgul(Math.max(...M.map((e) => e.ay)), 1)} ay sürdüler. Az örnek, tahmin değil.`
        : `<b>Bugünkü koşullara yakın bir dönem yok.</b> En çok ${R.ben.say} koşul tutuyor. Eski sonuçlara fazla güvenme.`;
    benzer = `<h4 class="dn-h">Bugün hangisine benziyor?</h4>${dnKosul(DN_KB, R.bugun, E)}<div class="ky-kutu" style="margin-top:12px">${soz}</div>`;
  }
  const tur = ['i', 't', 'd', 'y'].map((t) => ({ t, L: E.filter((e) => (dnBul(DN_BORSA, e.s) || ['y'])[0] === t) })).filter((x) => x.L.length);
  const turler = `<h4 class="dn-h">Neden türüne göre</h4><div class="dn-t h"><span></span><span>Kaç kez</span><span>Süre</span><span>12 ay sonra</span></div>${tur.map(({ t, L }) => `<div class="dn-t"><span>${DN_TUR[t]}</span><span>${L.length}</span><span>${virgul(dnMed(L.map((e) => e.ay)), 1)} ay</span><span class="${dnR(dnMed(L.map((e) => e.r12)))}">${dnY(dnMed(L.map((e) => e.r12)))}</span></div>`).join('')}`;
  const satir = (e) => { const n = dnBul(DN_BORSA, e.s); return `<div class="dn-e"><div class="dn-b"><b>${dnAy(e.s)}</b><span>${virgul(e.ay, 1)} ay</span><span class="${dnR(e.dd)}">${dnY(e.dd)}</span><span class="${dnR(e.r6)}">${dnY(e.r6)}</span><span class="${dnR(e.r12)}">${dnY(e.r12)}</span></div><p>${n ? `<b>${n[1]}.</b> ${n[2]}${dnKaynak(n)}` : 'Nedeni henüz eklenmedi.'}</p></div>`; };
  const L = DN_TUM ? E : E.slice(0, 6);
  return katla('rejim', 'Borsa zayıfken ne oluyor?', `${S.n} dönem`, `${simdi}
    <div class="small sub" style="line-height:1.5;margin-top:10px">Bu dönemlerde sistem hisse almaz; para PPF ya da altında bekler. 2010’dan beri ${S.n} kez oldu, ortanca <b style="color:var(--txt)">${virgul(S.ayMed, 1)} ay</b> sürdü (${virgul(S.ayMin, 1)} ile ${virgul(S.ayMax, 1)} arası), ${S.uzun} tanesi 6 ayı geçti. Borsa yeniden güçlendikten 12 ay sonra BIST100 ortanca <b style="color:var(--txt)">${dnY(S.r12Med)}</b> (${dnY(S.r12Min)} ile ${dnY(S.r12Max)} arası).${dnReelSoz(dnReel(E.map((e) => [e.e, e.r12])))}</div>
    ${kapali ? '' : grDusSvg('borsa')}${benzer}
    ${turler}
    <h4 class="dn-h">Dönem dönem</h4><div class="small sub" style="margin:-2px 0 8px">6 ve 12 ay: borsa yeniden güçlendikten sonra BIST100.</div><div class="dn-b h"><span></span><span>Süre</span><span>Düşüş</span><span>6 ay</span><span>12 ay</span></div>${L.map(satir).join('')}
    ${E.length > 6 ? `<div style="margin-top:10px"><button class="btn ghost sm" data-act="dnTum">${DN_TUM ? 'Daha az göster' : `Hepsini göster (${E.length})`}</button></div>` : ''}
    ${nasil('donemb', `<b>Neden:</b> dönemin haberlerinde öne çıkan gelişme; kesin sebep değildir, sonradan bakınca olduğundan net görünür.</p><p><b>Düşüş:</b> ilk günden en kötü seviyeye.</p><p><b>6 ve 12 ay:</b> borsa yeniden güçlendikten sonra BIST100’ün TL getirisi; enflasyon dahil, sistemin getirisi değil. Tür tablosunda ortanca değerler var; bazı türlerde yalnız 2-3 örnek bulunur. 2021’deki dönemlerin yüksek getirisi, TL’nin hızla değer kaybettiği yıla denk gelmesinden.</p><p><b>Koşullar:</b> eski dönemlerde ilk gün, bugün için son veri günü ölçülür. TL faizi, PPF’nin vergi sonrası getirisidir; bu yüzden Piyasa Nabzı’ndaki vergi öncesi farktan küçüktür. Bu kart hiçbir kararı değiştirmez. Yatırım tavsiyesi değildir.`)}`);
}

/* ---------- Altın: geçmişte benzer dönemler ---------- */
function altinDonemKart() {
  const R = D.donem && D.donem.altin; if (!R || !R.eps || !R.eps.length) return '';
  const E = R.eps, S = R.sum, N = R.now || {}, ne = N.start ? dnBul(DN_ALTIN, N.start) : null;
  const simdi = N.active ? `<div class="dn-s"><b>Şu an böyle bir dönemdeyiz: ${kisaTarih(N.start)} gününden beri ${N.days} gün, zirveden en çok %${nf(0).format(Math.abs(N.depth))} düşüş.</b><span>${ne ? `<b>${ne[1]}.</b> ${ne[2]}${dnKaynak(ne)}` : 'Bu dönemin nedeni henüz eklenmedi.'}</span></div>`
    : `<div class="small"><b>Şu an böyle bir dönem yok.</b> Ons zirvesinden %${nf(0).format(Math.abs(N.dd || 0))} aşağıda.</div>`;
  let benzer = '';
  if (N.active && R.bugun) {
    const M = R.ben.s.map((s) => E.find((e) => e.s === s)).filter(Boolean), hepsi = R.bugun.k.every((k) => k === 1);
    const soz = M.length ? `<b>En çok şuna benziyor:</b> ${M.map((e) => dnAyU(e.s)).join(', ')} (${R.ben.kac} koşuldan ${R.ben.say} tanesi aynı). Az örnek, tahmin değil.`
      : `<b>Bugüne benzeyen yok.</b> ${hepsi ? 'Bugün üçü birden yükseliyor; geçmiş dönemlerin hiçbirinde böyle değildi.' : `En çok ${R.ben.say} koşul tutuyor.`} Eski sonuçlara fazla güvenme.`;
    benzer = `<h4 class="dn-h">Bugün hangisine benziyor?</h4>${dnKosul(DN_KA, R.bugun, E)}<div class="ky-kutu" style="margin-top:12px">${soz}</div>`;
  }
  const uc = (ad, e, k) => `<div class="dn-u"><span>${ad}</span>${['3', '6', '12'].map((m) => `<span class="${dnR(e[k + m])}">${dnY(e[k + m])}</span>`).join('')}</div>`;
  const satir = (e) => { const n = dnBul(DN_ALTIN, e.s); return `<div class="dn-e"><div class="dn-o"><b>${dnAyU(e.s)}</b><span>düşüş <b class="dn">${dnY(e.dd)}</b></span><span>toparlanma <b>${e.rec === null ? 'olmadı' : e.rec + ' gün'}</b></span></div>${uc('Ons, dolar', e, 'r')}${uc('Gram, TL', e, 't')}<p>${n ? n[2] + dnKaynak(n) : 'Nedeni henüz eklenmedi.'}</p></div>`; };
  const bas = '<div class="dn-u h"><span></span><span>3 ay</span><span>6 ay</span><span>12 ay</span></div>';
  const gr = DN_GRUP.map((g) => ({ g, L: E.filter((e) => (dnBul(DN_ALTIN, e.s) || [''])[0] === g.id) })).filter((x) => x.L.length), dis = E.filter((e) => !gr.some((x) => x.L.includes(e)));
  const bolum = (ad, yil, yazi, L) => `<div class="dn-g"><h4 class="dn-h">${ad}${yil ? ` <small>${yil}</small>` : ''}</h4>${yazi ? `<div class="small sub">${yazi}</div>` : ''}${bas}${L.map(satir).join('')}</div>`;
  const T = E.map((e) => e.t12).filter((x) => x !== null), PP = E.map((e) => e.p12).filter((x) => x !== null && x !== undefined), P = ppfDurum(), ppf = P.ret12 === null ? null : P.ret12 * 100;
  const anlam = T.length && PP.length ? `<h4 class="dn-h">Sonra ne oldu?</h4><div class="small">12 ay sonra gram altın TL olarak ${T.every((x) => x > 0) ? 'her seferinde arttı' : `${T.filter((x) => x > 0).length}/${T.length} kez arttı`}: ${dnY(Math.min(...T))} ile ${dnY(Math.max(...T))} arası. Bunda dolar/TL’deki yükselişin payı büyük; onsun kendisi ortanca ${dnY(S.r12Med)}.${dnReelSoz(dnReel(E.map((e) => [e.s, e.t12]))).replace('Bu TL olarak; enflasyon', 'Enflasyon')}</div>
    ${ppf === null ? '' : `<div class="ky-kutu" style="margin-top:10px"><b>Çıta bugün daha yüksek.</b> O yıllarda PPF yılda %${nf(0).format(Math.min(...PP))}-${nf(0).format(Math.max(...PP))} kazandırıyordu, son 12 ayda %${nf(0).format(ppf)}. Altının PPF’yi geçmesi için o günkünden çok daha fazla yükselmesi gerekir.</div>`}` : '';
  return katla('benzer', 'Geçmişte benzer dönemler', `${S.n} dönem`, `${simdi}
    <div class="small sub" style="line-height:1.5;margin-top:10px">Ons altın 5 yıllık zirvesinden en az %${R.rule.dus} düşmüş ve 200 günlük ortalamasının en az %${R.rule.sma} altındayken. ${S.n} dönem var ama aslında ${gr.length} ayrı hikâye: gerçek örnek sayısı çok az.</div>
    <div class="small sub" style="line-height:1.5;margin-top:8px">Fiyatın 200 günlük ortalamanın üstüne dönmesi ortanca <b style="color:var(--txt)">${S.recMed} gün</b> sürdü (${S.recMin} ile ${S.recMax} arası). Dönem başından 12 ay sonra ons ortanca <b style="color:var(--txt)">${dnY(S.r12Med)}</b> (${dnY(S.r12Min)} ile ${dnY(S.r12Max)} arası).</div>
    ${N.active ? '' : grDusSvg('altin')}${benzer}${gr.map((x) => bolum(x.g.ad, x.g.yil, x.g.yazi, x.L)).join('')}${dis.length ? bolum('Diğer', '', '', dis) : ''}${anlam}
    ${nasil('donema', `<b>Neden:</b> dönemin haberlerinde öne çıkan gelişme; kesin sebep değildir, sonradan bakınca olduğundan net görünür.</p><p><b>Düşüş:</b> dönem içinde zirveye göre en derin seviye.</p><p><b>Toparlanma:</b> fiyatın 200 günlük ortalamasının üstüne ilk dönüşü; 2008’deki gibi sonra yeniden düşebilir.</p><p><b>3, 6, 12 ay:</b> dönemin ilk gününden sonraki getiri; ons dolar, gram TL olarak. Aynı hikâyenin dönemleri birbirinden bağımsız değildir.</p><p><b>Koşullar:</b> eski dönemlerde ilk gün, bugün için son veri günü ölçülür. Altın mı PPF mi kararını değiştirmez. Yatırım tavsiyesi değildir.`)}`);
}
document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('[data-act="dnTum"]')) { DN_TUM = !DN_TUM; if (window.BM_CIZ) window.BM_CIZ(); } });
/* grafiğin altındaki yazılı özet: ortalamanın altında ne kadar kaldı */
function dnSure(tip) {
  const R = D.donem && D.donem[tip], E = R && R.eps; if (!E || !E.length) return ''; const altin = tip === 'altin', N = R.now || {};
  const L = E.map((e) => ({ s: e.s, x: altin ? e.rec : e.ay })).filter((e) => typeof e.x === 'number').sort((a, b) => a.x - b.x); if (L.length < 3) return '';
  const y = (x) => (altin ? `${nf(0).format(x)} gün` : `${virgul(x, 1)} ay`), a = L[0], b = L[L.length - 1], bas = altin ? N.start : N.s;
  return `<div class="yol-k"><b>${altin ? 'Ortalamanın üstüne çıkması ne kadar sürdü?' : 'Ortalamanın altında ne kadar kaldı?'}</b></div>
    ${bas ? bks('Bu kez', y(altin ? N.days : N.ay), 'am', `${kisaTarih(bas)} gününden beri sürüyor`) : ''}${bks('Ortanca', y(dnMed(L.map((e) => e.x))), '', `geçmiş ${L.length} dönem`)}${bks('En kısa', y(a.x), '', dnAyU(a.s))}${bks('En uzun', y(b.x), '', dnAyU(b.s))}${R.sum && typeof R.sum.r12Med === 'number' ? bks(altin ? 'Ons, 12 ay sonra' : 'BIST100, 12 ay sonra', dnY(R.sum.r12Med), dnR(R.sum.r12Med), `ortanca; ${dnY(R.sum.r12Min)} ile ${dnY(R.sum.r12Max)} arası${altin ? '' : ', güçlendiği günden'}`) : ''}
    <button class="lnk" data-act="dnAc" data-k="${altin ? 'benzer' : 'rejim'}">${E.length} dönemi nedenleriyle oku</button>`;
}
document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-act="dnAc"]'); if (!b) return; const d = document.querySelector(`[data-kat="${b.dataset.k}"]`); if (d) { d.open = true; d.scrollIntoView({ behavior: 'smooth', block: 'start' }); } });
