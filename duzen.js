/* Türkiye'nin bugünkü düzeni: faiz enflasyonun üstünde mi, Merkez Bankası rezervi eriyor mu, buna karşılık verdi mi, kur sakin mi, TL pahalı mı?
   Veri: data.json → duzen (motor: duzen.py), aylık geçmiş rezerv.json, bağların dönem dönem sayımı ogren_say.json (ogren.py). Tanımlar EK 44-47.
   Yalnız anlatır; listeyi, alım satımı ve boştaki paranın yerini değiştirmez. nabiz_ek.js'ten sonra yüklenir. */
'use strict';

const DZ = () => (D && D.duzen && D.duzen.hal ? D.duzen : null);
let DZ_R = null; // rezerv.json: Ocak 2002'den beri ay sonları
const dzUygula = (x) => { if (!(x && x.ay && typeof x.ay.bas === 'string' && Array.isArray(x.ay.net) && x.ay.net.length > 100)) return false; DZ_R = x; return true; };
dzUygula(store.get('rezerv', null));
fetch('rezerv.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then((x) => { if (x && dzUygula(x)) store.set('rezerv', x, true); }).catch(() => { /* çevrimdışı: saklanan kopya */ });

const dzE = (x) => `%${virgul(x, 1)}`, dzMlr = (x) => `${x < 0 ? '−' : ''}${virgul(Math.abs(x), 1)}`; // 3,9 · −65,5
const dzDen = (x) => `%${virgul(x, 1)}'${kyEk(dzSonHane(x))}`, dzE2 = (x) => `%${virgul(x, 1)}'${kyEkE(dzSonHane(x))}`; // %36'dan, %39'a, %38,2'ye
const dzSonHane = (x) => { const s = virgul(x, 1).split(','); return Number(s[s.length - 1]) || Number(s[0]); }; // virgülden sonraki rakam okunur

/* ---------- oranlar: bugünkü faiz düzeni mi, bütün yıllar mı? ---------- */
/* Düzen: PPF'nin 12 aylık net getirisi enflasyonun üstünde (arti) ya da altında (eksi). Oranların çoğu faizin enflasyonun altında tutulduğu yıllardan geliyordu. */
let DZ_M = store.get('dzMod', 'bugun');
function dzRejim() { const t = D && D.gold && D.gold.today, R = t && t.real; return !t || t.ppf12 === null || t.ppf12 === undefined || !R ? null : t.ppf12 > R.infl12 ? 'arti' : 'eksi'; }
const dzMod = () => (DZ_M === 'hepsi' ? 'hepsi' : dzRejim() || 'hepsi');
const DZ_SOZ = { arti: "PPF enflasyonun üstünde kazandırırken", eksi: "PPF enflasyonun altında kalırken", hepsi: 'bütün yıllarda' };
const dzSecim = () => (dzRejim() ? `<div class="seg dz-m" role="group" aria-label="Oranlar hangi yıllardan?">${[['bugun', 'Bugünkü düzen'], ['hepsi', 'Bütün yıllar']].map(([v, t]) => { const on = (DZ_M === 'hepsi') === (v === 'hepsi'); return `<button class="${on ? 'on' : ''}" aria-pressed="${on}" data-act="dzMod" data-v="${v}">${t}</button>`; }).join('')}</div>` : '');
const dzYeter = (n) => n && n[0] >= 12 && n[1] >= 3; // [ay, ayrı dönem]: daha azı «benzeri yok» sayılır

/* ---------- geçmişteki rezerv erimeleri (resmî veri, EK 47) ---------- */
/* [dönem, para maliyeti önce, sonra, sonraki 6 ayda en sert 3 aylık dolar artışı %, kaç ay sonra, dolar %, PPF %] */
const DZ_OLAY = [
  ['2011 sonu', 5.75, 9.04, 7, 12, 3, 6], ['2017 başı', 8.31, 11.35, 6, 12, 0, 9], ['2018 yaz', 16.5, 19.25, 51, 12, 26, 15], ['2019 bahar', 24, 25.5, 14, 12, 18, 15],
  ['2020 bahar', 10.54, 7.9, 16, 12, 27, 10], ['2021 bahar', 19, 19, 17, 12, 81, 15], ['2021 sonu', 15, 14, 42, 12, 41, 16], ['2023 bahar', 9, 8.56, 38, 12, 65, 32],
  ['2024 bahar', 44, 52.24, 10, 12, 17, 49], ['2025 bahar', 42.5, 48.98, 7, 12, 17, 42], ['2026 bahar', 37, 40, 5, 8, 14, 23]
];
const dzPahali = (o) => o[2] - o[1] >= 1;
function dzTarih() {
  const s = (o) => `<div class="dz-t"><span>${o[0]}<small>${dzE(o[1])} → ${dzE(o[2])}</small></span><b class="${o[3] > 10 ? 'dn' : ''}">%${o[3]}</b><span>${o[5] > 0 ? '+' : ''}${o[5]}</span><span>+${o[6]}${o[4] < 12 ? '*' : ''}</span></div>`;
  const P = DZ_OLAY.filter(dzPahali), N = DZ_OLAY.filter((o) => !dzPahali(o)), bas = '<div class="dz-t h"><span>dönem ve paranın maliyeti</span><span>en sert 3 ay</span><span>1 yıl dolar</span><span>1 yıl PPF</span></div>';
  return `<h4>Merkez Bankası parayı pahalılaştırınca</h4>${bas}${P.map(s).join('')}<h4>Pahalılaştırmayınca</h4>${bas}${N.map(s).join('')}
    <div class="yol-k">2002'den beri rezerv ${DZ_OLAY.length} kez hızla eridi. Para pahalılaşan ${P.length} seferin ${P.filter((o) => o[3] <= 10).length}'inde dolar üç ayda en çok %10 arttı; 2018'de yetmedi, 2019'da faiz çabuk geri indi. Pahalılaşmayan ${N.length} seferin hepsinde dolar sert sıçradı.</div>
    <div class="note">Yüzde: erimenin başından sonraki 6 ayda doların 3 ay içindeki en sert artışı. Rakamlar TL olarak, PPF vergisi düşülmüş. * 8 ay. ${DZ_OLAY.length} olay azdır; kesin kural değil.</div>`;
}
function dzCizgi() { // ay sonu net rezerv, Ocak 2002'den bugüne; sıfır çizgisiyle
  const Z = DZ(); if (!DZ_R || !Z) return ''; const a = DZ_R.ay.net.concat([Z.net]), W = 300, H = 104, lo = Math.min(...a) - 4, hi = Math.max(...a) + 4, x = (i) => (i * (W - 6) / (a.length - 1)).toFixed(1), y = (v) => (H - (v - lo) / (hi - lo) * H).toFixed(1), b0 = Number(DZ_R.ay.bas.slice(0, 4)), yil = [2006, 2011, 2016, 2021, 2026].filter((q) => q > b0);
  return `<svg class="nb-svg" viewBox="0 0 ${W} ${H + 15}" width="100%" role="img" aria-label="Ödünç dövizler hariç net rezerv, milyar dolar: en düşük ${dzMlr(Z.dip[0])} (${kyAy(Z.dip[1])}), şimdi ${dzMlr(Z.net)}"><line x1="0" x2="${W}" y1="${y(0)}" y2="${y(0)}" style="stroke:var(--mut)" stroke-dasharray="3 3"/><text x="0" y="${(Number(y(0)) + 12).toFixed(1)}" class="eks">0</text>
    <polyline points="${a.map((v, i) => `${x(i)},${y(v)}`).join(' ')}" fill="none" style="stroke:var(--txt)" stroke-width="2" stroke-linejoin="round"/><circle cx="${W - 6}" cy="${y(a[a.length - 1])}" r="3" style="fill:var(--red)"/>
    ${yil.map((q) => `<text x="${x((q - b0) * 12)}" y="${H + 13}" text-anchor="middle" class="eks">${q}</text>`).join('')}</svg><div class="note" style="margin-top:2px">Ödünç dövizler hariç net rezerv, milyar dolar.</div>`;
}

/* ---------- bugünün durumu ---------- */
const DZ_HAL = { er: 'Eriyor', art: 'Artıyor', yat: 'Yerinde' };
function dzYol(Z = DZ()) { return !Z ? null : Z.uyari ? 'bozuk' : 'sakin'; } // dolar için hangi yol öne çıkar
Object.assign(NB_KANIT, { zRez: 1 });
Object.assign(NB_GECMIS, {
  zFaiz: '<b>Evet, dolar için.</b> 2001\'den beri faiz enflasyonun üstündeyken dolar sonraki 12 ayda PPF\'yi %29, altındayken %64 oranında geçti. Altın kuralı da bu farka bakar.',
  zRez: '<b>Biraz.</b> Rezerv erirken sonraki 6 ayda dolarda sert sıçrama (3 ayda %15) %49, erimezken %21 sıklıkta oldu. Doların 8 sert aylık sıçramasının 5\'inden önceki 6 ayda bu işaret yanmıştı; 2006, 2008 ve Mayıs 2018\'de yanmadı. Borsa, altın ve konutta ek bilgi vermedi: erimeden sonraki 12 ayda borsa enflasyonu %74 oranında yendi, normali %51.',
  zFon: '<b>Sonucu en çok bu ayırdı.</b> Tablo «Rezerv ne durumda?» satırında. Az olay olduğu için kesin kural değil.',
  zKur: '<b>Hayır.</b> Sakin giden kur sonrasını söylemiyor. Aralık 2022 ile Haziran 2023 arasında da böyle sakindi; ardından bir ayda %26 sıçradı. Rezerv işareti ise şubatta yanmıştı.',
  zTl: '<b>Türkiye için ölçmeye yetmiyor.</b> Dünyada 80\'den çok araştırmayı tarayan bir çalışmada (Frankel ve Saravelos), krizleri en iyi haber veren iki gösterge rezerv ve paranın gerçek değeri çıktı.'
});
function dzSatirlar(Z) {
  const h = [], F = Z.faiz, f = Z.fon, k = Z.kur, t = Z.tl;
  if (F) h.push(nbSatir('zFaiz', 'Faiz enflasyonun üstünde mi?', F.real >= 0 ? 'Üstünde' : 'Altında', '', `${virgul(Math.abs(F.real), 1)} puan; geçmiş ayların %${F.yz} kadarından yüksek`,
    `${bks('PPF\'nin izlediği faiz', dzE(F.rate), '', 'vergi öncesi')}${bks('Enflasyon, 12 ay', dzE(F.infl12))}${bks('Fark', `${F.real >= 0 ? '+' : '−'}${virgul(Math.abs(F.real), 1)} puan`)}<div class="yol-k">2002'den beri ayların %${F.yz} kadarında fark bundan düşüktü. Faiz enflasyonun üstündeyken TL'de duran kazanır, dolara talep azalır.</div>`));
  h.push(nbSatir('zRez', 'Rezerv ne durumda?', DZ_HAL[Z.hal], '', `3 ayda ${dzMlr(Z.net13)} → ${dzMlr(Z.net)} milyar $`,
    `<p>Merkez Bankası'nın kasasından ödünç aldığı dövizler çıkınca geriye kalan: <b>${dzMlr(Z.net)} milyar dolar</b>.</p>${dzCizgi()}${bks(`${kisaTarih(Z.t13)} haftası`, `${dzMlr(Z.net13)} milyar $`)}${bks(`${kisaTarih(Z.t)} haftası`, `${dzMlr(Z.net)} milyar $`)}${bks('Ödünç dövizlerle', `${dzMlr(Z.nur)} milyar $`, '', 'haberlerde «net rezerv» diye geçen')}${bks('Altın dahil toplam', `${dzMlr(Z.brut)} milyar $`, '', '«brüt rezerv»')}${bks('En düşük olduğu ay', `${dzMlr(Z.dip[0])} milyar $`, '', kyAy(Z.dip[1]))}
    <div class="yol-k">${Z.hal === 'er' ? `Üç aylık azalış, 2002'den beri ayların yaklaşık %${Math.max(1, 100 - Z.yz)} kadarında görülenden sert. ` : ''}Eriyor demek için: bu rakam üç ayda, toplam rezervin en az %10'u kadar azalmalı; ya da kasadaki döviz üç ayda %10, altı ayda %20 azalmalı. Rezerv azalınca Merkez Bankası'nın doları tutma gücü azalır; ya faizi yükseltir ya da kur sıçrar.</div>${dzTarih()}<div class="note">Kaynak: Merkez Bankası, her perşembe. 2026'daki 12 haftada hesabım basına yansıyan rakamı 0,3 milyar dolar içinde tutturdu.</div>`, grMini(Z.seri)));
  if (f) h.push(nbSatir('zFon', 'Merkez Bankası karşılık verdi mi?', f.kar ? 'Verdi' : f.gev ? 'Gevşetti' : 'Hayır', '', `bankalara verdiği paranın faizi ${f.kar ? `${dzE(f.min13)} → ${dzE(f.v)}` : dzE(f.v)}`,
    `<p>Merkez Bankası bankalara her gün para verir. Bu paranın ortalama maliyeti <b>${dzE(f.v)}</b> (${kisaTarih(f.t)}).</p>${bks('Son 3 ayın en düşüğü', dzE(f.min13))}${bks('Son 4 haftanın en yükseği', dzE(f.max4))}<div class="yol-k">Politika faizi aynı kalsa da bu maliyet değişebilir: 26 Kasım 2026'da haftalık ihaleler durdu, bankalar pahalı günlük borca kaldı ve maliyet %36'dan %39'a çıktı. Buna «örtülü faiz artışı» deniyor. PPF'nin faizi de bunu izler.</div><div class="yol-k">«Verdi» demek için: maliyet son 3 ayın en düşüğünden en az 1 puan yüksek.</div>`));
  if (k) h.push(nbSatir('zKur', 'Dolar sakin mi?', k.sakin ? 'Sakin' : 'Oynak', '', `26 haftanın ${k.yuk}'${['', 'inde', 'sinde', 'ünde', 'ünde', 'inde', 'sında', 'sinde', 'inde', 'unda'][k.yuk % 10] || (k.yuk === 20 ? 'sinde' : 'unda')} arttı, 3 ayda ${nbIsaretli(k.w13, 1)}`,
    `<p>Sakin demek için: 26 haftanın en az %80'inde yükselmiş ve haftalık oynaklık %1'in altında olmalı. Kur serbest bırakılmıyor, her hafta azar azar artıyor demektir.</p>${bks('Son 4 hafta', nbIsaretli(k.w4, 1))}${bks('Son 3 ay', nbIsaretli(k.w13, 1))}${bks('Haftalık oynaklık', dzE(k.ss))}`));
  if (t) h.push(nbSatir('zTl', 'TL pahalı mı?', t.fark >= 10 ? 'Pahalı' : t.fark <= -10 ? 'Ucuz' : 'Orta', '', `5 yıllık ortalamasının %${Math.round(Math.abs(t.fark))} ${t.fark >= 0 ? 'üstünde' : 'altında'}`,
    `<p>Reel kur: TL'nin değeri, Türkiye ile ticaret ortaklarının fiyat farkı hesaba katılarak ölçülür. Endeks ${virgul(t.v, 1)} (${kyAy(t.ay)}).</p>${bks('5 yıllık ortalamasına göre', nbIsaretli(t.fark))}${bks('Geçmiş ayların', `%${t.yz} kadarından pahalı`)}<div class="yol-k">Enflasyon dolardan hızlı arttıkça TL gerçekte değer kazanır: ithalat ucuzlar, ihracat zorlaşır, rezerv üstündeki baskı büyür.</div>`));
  return h.join('');
}
function dzNe(Z) { // tek cümle
  const F = Z.faiz, k = Z.kur; return `${F ? `Faiz enflasyonun ${F.real >= 0 ? 'üstünde' : 'altında'}` : ''}${k ? `, dolar ${k.sakin ? 'sakin' : 'oynak'}` : ''}${Z.hal === 'er' ? ', ama rezerv eriyor' : Z.hal === 'art' ? ', rezerv artıyor' : ', rezerv yerinde'}.`;
}
function dzNeden(Z) {
  const f = Z.fon, a = `Merkez Bankası'nın kendi dövizi üç ayda ${dzMlr(Z.net13)} milyar dolardan ${dzMlr(Z.net)} milyara ${Z.net < Z.net13 ? 'indi' : 'çıktı'}.`;
  return `${a}${f ? (f.kar ? ` Bankalara verdiği paranın faizini ${dzDen(f.min13)} ${dzE2(f.v)} çıkararak karşılık verdi.` : f.gev ? ` Bankalara verdiği parayı son haftalarda ucuzlattı: ${dzDen(f.max4)} ${dzE2(f.v)}.` : ` Bankalara verdiği paranın faizi değişmedi, ${dzE(f.v)}.`) : ''}`;
}
function dzBen(Z) {
  if (Z.uyari) return 'Geçmişte karşılık verilmeyen erimelerin hepsinde dolar sert sıçradı. Boştaki paranın yerini yine kural belirler; dolar kartında ikinci yol öne çıktı.';
  if (Z.hal === 'er') return 'Geçmişte böyle karşılık verilince dolar çoğunlukla sakin kaldı. Faiz indirimi gecikebilir: PPF bir süre daha yüksek kazandırır, kredi pahalı kalır.';
  return Z.faiz && Z.faiz.real >= 0 ? 'Rezervde baskı yok. TL\'de duran para enflasyonun üstünde kazanıyor.' : 'Faiz enflasyonun altında: TL\'de duran para alım gücü kaybediyor, sistemin altın kuralı buna bakar.';
}

/* ---------- hangi bağ şu an çalışıyor? (ogren_say.json, üç dönem) ---------- */
const DZ_BAG = [['1ct', 'Ons artarsa gram altın artar'], ['3a', 'Faiz düşerse borsa enflasyonu yener'], ['3e', 'Faiz yükselirse borsa enflasyona yenilir'], ['2c', 'Faiz yükselirse dolar yavaşlar'], ['1bt', 'Dolar dünyada zayıflarsa ons artar'], ['3b', 'Faiz düşerse konut enflasyonu yener'],
  ['2a', 'Dolar hızlanırsa enflasyon da hızlanır'], ['2e', 'Dolar hızlanırsa borsa düşer'], ['4a', 'ABD borsası düşerse bizim borsa da düşer'], ['5a', 'Petrol artarsa enflasyon hızlanır']];
const DZ_DONEM = ['2003–2017', '2018–Mayıs 2023', 'Haziran 2023 sonrası'];
function dzBagHal(d) { // d: [tetikli ay, tuttu %, normal %, olay]; en az 8 tetikli ay
  if (!d || d[0] < 8 || d[1] === null) return ['yok', d && d[0] ? 'örnek az' : 'örnek yok']; const f = d[1] - d[2];
  return f >= 10 || (d[1] >= 85 && f >= 0) ? ['iyi', 'çalışıyor'] : f <= -10 ? ['ters', 'ters çalışıyor'] : ['yok2', 'şu an çalışmıyor'];
}
function dzDonemIc(d, birim) { // kutu içi: bir bağın üç dönemdeki hâli; d: [[sayı, tuttu %, normal %, olay]×3]
  if (!d || d.length !== 3) return ''; const [k, t] = dzBagHal(d[2]);
  return `<h4>Dönem dönem</h4>${d.map((x, i) => bks(DZ_DONEM[i], x[0] && x[1] !== null ? `%${x[1]}` : '–', '', x[0] ? `${x[0]} ${birim}; normali %${x[2]}` : 'koşul hiç oluşmadı')).join('')}<div class="yol-k"><b>Bugünkü düzende ${k === 'yok' ? `yargıya varılmaz: ${t}` : t}.</b> ${k === 'iyi' ? 'Son dönemde de normalin en az 10 puan üstünde.' : k === 'yok2' ? 'Son dönemde normalden belirgin farkı yok.' : k === 'ters' ? 'Son dönemde beklenenin tersi daha sık oldu.' : ''}</div>`;
}
function dzBaglar() {
  if (typeof OG_H === 'undefined') return ''; const L = DZ_BAG.map(([id, ad]) => { const x = OG_H[id], d = x && x[5]; return d && d.length === 3 ? { id, ad, d, h: dzBagHal(d[2]) } : null; }).filter(Boolean); if (L.length < 5) return '';
  const satir = (q) => `<button class="dz-b" ${kt('dzb_' + q.id, q.ad, `<p>Koşul oluştuğu ayların yüzde kaçında beklenen oldu? Parantezde o dönemin normali.</p>${q.d.map((d, i) => bks(DZ_DONEM[i], d[0] ? `%${d[1]}` : '–', '', d[0] ? `${d[0]} ay, ${d[3]} ayrı olay${d[2] === null ? '' : ` (normali %${d[2]})`}` : 'koşul hiç oluşmadı')).join('')}<div class="yol-k">Çalışıyor demek için: bugünkü dönemde en az 8 ay ve normalin en az 10 puan üstü.</div>`)}><span>${q.ad}</span><em class="dz-${q.h[0]}">${q.h[1]}</em></button>`;
  return `<details class="nb-dn" data-kat="dzbag"${ACIK.dzbag ? ' open' : ''}><summary>Hangi bağ şu an çalışıyor?</summary><div><div class="small sub" style="margin-bottom:6px">«O artarsa bu düşer» bağları dönemden döneme değişti. Haziran 2023'ten beri, yani yüksek faiz ve sakin kur döneminde durum:</div>${L.sort((a, b) => ['iyi', 'yok2', 'ters', 'yok'].indexOf(a.h[0]) - ['iyi', 'yok2', 'ters', 'yok'].indexOf(b.h[0])).map(satir).join('')}</div></details>`;
}
function dzKararlar() { // olaylar.json, y içinde «d»: kredi sınırı, fonlama, akaryakıt vergisi gibi devlet kararları; ayın 1'inde ve 16'sında yenilenir
  const L = (typeof OL !== 'undefined' ? OL : []).filter((o) => o.y.includes('d')).slice().sort((a, b) => (a.t < b.t ? 1 : -1)).slice(0, 8); if (L.length < 2) return '';
  return `<details class="nb-dn" data-kat="dzkarar"${ACIK.dzkarar ? ' open' : ''}><summary>Son devlet kararları</summary><div><div class="small sub" style="margin-bottom:6px">Türkiye'de fiyatları çoğu zaman bunlar değiştiriyor: kredi sınırı, bankaların maliyeti, vergi.</div>${L.map((o) => `<div class="dz-k"><small>${kisaTarih(o.t)} ${o.t.slice(0, 4)}</small><b>${o.ad}</b><p>${o.m}${o.u ? ` <a class="dn-l" href="${esc(o.u)}" target="_blank" rel="noopener">kaynak</a>` : ''}</p></div>`).join('')}</div></details>`;
}
function dzKart() {
  const Z = DZ(); if (!Z) return '';
  const nas = `<p>Türkiye'de fiyatları tek başına dolar ya da ABD belirlemiyor. Dört şey çok şey değiştiriyor: faizin enflasyona göre yeri, Merkez Bankası'nın rezervi, buna verdiği tepki ve kurun tutulup tutulmadığı.</p><p>«Geçmiş ayların şu kadarından yüksek» sözleri bir tahmin değildir, bugünün geçmişe göre yerini gösterir.</p><p>Bu satırları tek bir «kriz ihtimali» yüzdesine çevirmeyi denedim: 51 formülün 49'u, her ay aynı ortalamayı söylemekten iyi çıkmadı. Bu yüzden yüzde yok.</p><p>Yalnız bilgidir, alım satım kararını değiştirmez. Yatırım tavsiyesi değildir.</p>`;
  return `<div class="card" id="duzen">${kb("Türkiye'nin bugünkü düzeni", { i: bi('dznot', "Türkiye'nin bugünkü düzeni", nas), sag: kisaTarih(Z.t) })}${ucSatir(dzNe(Z), dzNeden(Z), dzBen(Z))}${dzSatirlar(Z)}${dzKararlar()}${dzBaglar()}</div>`;
}

/* ---------- dolar: iki yol (Altın › Dolar nabzı) ---------- */
function dzIkiYol() {
  const Z = DZ(), T = typeof THV === 'function' ? THV() : null, v = T && T.L.dolar; if (!v || !v.H.length) return '';
  const z = thAna(v), bozuk = Z && dzYol(Z) === 'bozuk', vade = thSon(z.h), kur = (x) => `${num(Math.round(x))} TL`;
  const soz = !Z ? 'Rezerv verisi alınamadı.' : bozuk ? `Rezerv eriyor ve ${Z.uyari === 'gevseme' ? 'Merkez Bankası parayı ucuzlattı' : 'karşılık gelmedi'}: ikinci yol öne çıktı.` : Z.hal === 'er' ? 'Rezerv eriyor ama Merkez Bankası karşılık verdi: ilk yol önde.' : 'Rezerv erimiyor: ilk yol önde.';
  const ic = `<p>Tek bir dolar tahmini yanıltıyor. Uzmanların ortalaması kur tutulduğu sürece yakın çıkıyor; tutulmadığında çok geride kalıyor.</p>${bks('Sakin yol', kur(z.o), '', `${vade}, ${z.n} kaynağın ortalaması`)}${bks('Bozulma yolu', `${kur(z.m)}+`, '', 'eski tahminler ne kadar düşük kaldıysa o pay eklenince')}${bks('Yanılma payı', `${num(Math.round(z.r[0]))} – ${num(Math.round(z.r[1]))} TL`)}
    <div class="yol-k"><b>Hangi yol?</b> İki soru: rezerv eriyor mu, Merkez Bankası parayı pahalılaştırdı mı? Eriyor ve pahalılaşmadıysa ikinci yol.</div>
    <div class="yol-k"><b>Tahmin ne kadar şaştı?</b> 2013'ten beri, kasadaki kendi dövizi eksideyken dolar 12 ay sonra tahminden ortanca %21 yüksek çıktı ve dört tahminden birinde fark %50'yi geçti. Artıdayken ortanca %11, dörtte birinde %19. Haziran 2023'ten beri ise yüksek faizle eksiyken de tahminler tuttu.</div>${dzTarih()}`;
  return `<button class="nb-on" ${kt('dz_yol', 'Dolar için iki yol', ic)}>${gvBas(`Dolar ${vade}: iki yol`, thPuan(z.g))}
    <span class="dz-y${bozuk ? '' : ' on'}"><span>Sakin yol<small>kur tutulmaya devam ederse</small></span><b>${kur(z.o)}</b></span>
    <span class="dz-y${bozuk ? ' on' : ''}"><span>Bozulma yolu<small>rezerv erirken para ucuzlarsa</small></span><b>${kur(z.m)}+</b></span>
    <span class="nb-a">${soz}</span></button>`;
}
function dzDolarSatir() { const Z = DZ(); if (!Z) return ''; const el = document.createElement('div'); el.innerHTML = dzSatirlar(Z); return [...el.children].filter((b) => /nb_z(Rez|Fon)$/.test(b.dataset.k)).map((b) => b.outerHTML).join(''); }

/* ---------- faiz ve PPF tahminine not (Piyasa › Beklenti) ---------- */
function dzFaizNot() { const Z = DZ(); return !Z || Z.hal !== 'er' ? '' : Z.uyari ? 'Rezerv eriyor ama faizle karşılık verilmedi; geçmişte bunun ardından faiz sonradan hızla yükseldi ya da kur sıçradı.' : `Rezerv eriyor: ${kisaTarih(Z.t13)} haftasından beri ${dzMlr(Z.net13)} milyar dolardan ${dzMlr(Z.net)} milyara indi. Böyle dönemlerde faiz indirimi gecikebilir; o zaman PPF daha uzun süre yüksek kalır.`; }

/* ---------- açılışta uyarı (Bugün) ---------- */
function dzUyari() {
  const Z = DZ(); if (!Z || !Z.uyari) return ''; if (store.get('dzUyGor', '') === Z.uyari + Z.t.slice(0, 7)) return '';
  return `<div class="card dz-uy" id="dzuyari">${kb('Rezerv eriyor, para ucuzluyor')}<div class="small">${dzNeden(Z)} Geçmişte karşılık verilmeyen 4 erimenin 4'ünde dolar 6 ay içinde sert sıçradı.</div>
    <div class="small" style="margin-top:8px">Sistemin kuralları değişmez: hisse ve altın kararını yine ay sonunda verirsin. Dolar borcun varsa ya da yakında dövizle ödeme yapacaksan şimdi gözden geçir.</div>
    <div class="grid2" style="margin-top:12px"><button class="btn sm" data-act="dzGit">Ayrıntı</button><button class="btn ghost sm" data-act="dzGor">Gördüm</button></div></div>`;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-act="dzMod"],[data-act="dzGit"],[data-act="dzGor"]'); if (!b) return;
  if (b.dataset.act === 'dzMod') { DZ_M = b.dataset.v; store.set('dzMod', DZ_M, true); const y = window.scrollY; if (window.BM_CIZ) window.BM_CIZ(); window.scrollTo(0, y); }
  else if (b.dataset.act === 'dzGit') location.hash = '#liste/turkiye';
  else { const Z = DZ(); if (Z) store.set('dzUyGor', Z.uyari + Z.t.slice(0, 7), true); if (window.BM_CIZ) window.BM_CIZ(); }
});
