/* Altın açık mı, kapalı mı? (Altın › Karar) ve altın sıçrama uyarısı (Bugün).
   Veri: data.json → gold.kural ve gold.sic (motor: altin_kural.py). Kural yalnız parasız denenir; boştaki paranın yerini ay sonu kararı belirler.
   Sıçramada kararı kullanıcı verir: «PPF’ye geç» derse sıçrama sönene kadar boştaki paranın hedefi PPF olur, sönünce altına dönüş emri çıkar. */
'use strict';

const AK = () => { const K = D && D.gold && D.gold.kural; return K && K.H && K.tr && K.dl && K.fz ? K : null; };
let AK_S = 'g'; // seçili kutu: g gram, o ons
const akBeri = (t) => (t.slice(0, 4) === bugunIso().slice(0, 4) ? `${gunEk(t, 'den')} beri` : `${trTarih(t)}'${sayiEk(t.slice(0, 4), 'den')} beri`);
const akAd = (s) => (s === 'g' ? 'gram altın' : 'ons'), akAcik = (a) => (a ? 'açık' : 'kapalı');
const akBaslik = (K) => { const g = K.H.g.a, o = K.H.o.a; return g === o ? `Altın ${akAcik(g)}` : `Gram ${akAcik(g)}, ons ${akAcik(o)}`; };

/* ---------- geçmişteki sonuç (EK 59, 24 Aralık 2026’ya kadar; gram stopajdan sonra TL, ons dolar) ---------- */
const AK_GEC = {
  g: { yil: '2005', L: [['Faizsiz kural', 29.6, 32], ['Faizli kural', 30.2, 29], ['Hep altın', 28.4, 36], ['Hep PPF', 15.0, 0]], y: '22 yılın 16’sında hep altında durmakla aynı sonucu verdi, 5’inde öne geçti, 1’inde geride kaldı. Fark 2013, 2018, 2021 ve 2026’dan geliyor.' },
  o: { yil: '2000', L: [['Faizsiz kural', 10.4, 34], ['Faizli kural', 11.7, 26], ['Hep ons', 9.6, 45], ['ABD bonosu', 1.9, 0]], y: '27 yılın 10’unda hep onsta durmakla aynı sonucu verdi, 9’unda öne geçti, 8’inde geride kaldı. Asıl yararı düşüşü azaltması.' }
};

/* ---------- şartlar: sarı çubuk griyi geçince şart tamam ---------- */
const akCub = (ad, v, mx, yazi, al) => `<div class="ak-c${al ? ' al' : ''}"><span>${ad}</span><i><u style="width:${Math.max(3, Math.min(100, v / mx * 100)).toFixed(1)}%"></u></i><b>${yazi}</b></div>`;
function akSart(soru, ok, a, b, ek, etiket = '') { // a: sarı çubuk [ad, değer, yazı], b: gri çubuk
  const mx = Math.max(a[1], b[1], 1e-9);
  return `<div class="ak-s"><div class="ak-q"><span>${soru}${etiket ? `<em class="nb-g">${etiket}</em>` : ''}</span><b class="${ok ? 'al' : ''}">${ok ? 'Evet' : 'Hayır'}</b></div>${akCub(a[0], a[1], mx, a[2], 1)}${akCub(b[0], b[1], mx, b[2])}<small>${ek}</small></div>`;
}
function akSartlar(K, s) {
  const T = K.tr, L = K.dl, F = K.fz, dol = (x) => `${num(x)} $`, L_ = [];
  L_.push(akSart('Ons yükselişte mi?', T.ok, ['75 günlük ort.', T.k, dol(T.k)], ['250 günlük ort.', T.u, dol(T.u)],
    T.ok ? (T.ger < K.ons ? `Ons 3 ay boyunca ortalama ${dol(T.ger)}’ın altında kalırsa bozulur; şimdi ${dol(K.ons)}.` : `Ons bugünkü yerinde (${dol(K.ons)}) kalırsa 3 ay içinde bozulur.`)
      : T.ger > K.ons ? `Ons 3 ay boyunca ortalama ${dol(T.ger)} olursa geçer; şimdi ${dol(K.ons)}.` : `Ons bugünkü yerinde (${dol(K.ons)}) kalsa bile 3 ay içinde geçer.`));
  if (s === 'g') L_.push(akSart('Dolar PPF’den çok kazandırdı mı?', L.ok, ['Dolar, 9 ay', L.d, pct(L.d)], ['PPF, 9 ay', L.p, pct(L.p)],
    L.ok ? `Bugün dolar ${num(L.kur, 2)} TL’nin altında olsaydı bozulurdu; şimdi ${num(K.usd, 2)} TL.` : `Bugün dolar ${num(L.kur, 2)} TL olsaydı geçerdi; şimdi ${num(K.usd, 2)} TL.`));
  L_.push(akSart('ABD faizi düştü mü?', F.ok, ['6 ay önce', F.e, `%${num(F.e, 2)}`], ['Şimdi', F.s, `%${num(F.s, 2)}`],
    `${F.ok ? '10 yıllık faiz 6 ay öncekinin üstüne çıkarsa bozulur.' : `10 yıllık faiz 6 ay öncekinin altına inmeli.${F.tar ? ` Yerinde kalırsa bu ${F.tar.slice(0, 4) === bugunIso().slice(0, 4) ? kisaTarih(F.tar) : trTarih(F.tar)} günü olur.` : ''}`} Tek başına zayıf bir işaret.`, 'yalnız faizli denemede'));
  return L_.join('');
}

/* ---------- ne oldu, ne gerekiyor: tek cümle ---------- */
function akSoz(K, s) {
  const q = K.H[s], f = K.H[s + 'f'], simdi = s === 'g' ? K.gram : K.ons, d = (simdi / q.f - 1) * 100, ix = D.ppf && D.ppf.idx, pp = s === 'g' && ix && ix.from <= q.t ? ppfDonem(q.t, K.t) : null, ad = akAd(s);
  const nw = (x) => `<span class="nw">${x}</span>`, ne = `${q.a ? 'Açıldığından' : 'Kapandığından'} beri ${nw(`${ad} ${pct(d)}`)}${s === 'o' ? ', dolar bazında' : pp === null ? '' : `, ${nw(`PPF ${pct(pp)}`)}`}.`;
  const bek = q.a ? '' : s === 'g' && K.sic ? ` <b>Hızlı sıçradı:</b> 10 iş gününde ${pct(K.s10)}. Artış %20’nin altına inince ve şart sürüyorsa açılır.` : q.s && !K.al ? ` <b>Şart tamam, geri çekilme bekleniyor:</b> ons 75 günlük ortalamasının (${num(K.tr.k)} $) altına inince açılır.` : '';
  return `${ne}${bek}${f.a !== q.a ? ` Faizli hâli ${akAcik(f.a)}.` : ''}`;
}
function akCanli(K, s, B) { // canlı kararla ilişkisi: para buna göre yer değiştirmez
  if (B.kural === null || B.kural === undefined) return 'Boştaki paranın yerini bu kural değil, ay sonu kararı belirler.';
  const yer = B.kural === 'ALTIN' ? 'altın fonu' : 'PPF', ayni = (B.kural === 'ALTIN') === !!K.H.g.a;
  return ayni ? `Boştaki paranın yerini bu kural değil, ay sonu kararı belirler: şimdi <b>${yer}</b>.` : `<b>Canlı karar ${yer}, bu kural ${akAcik(K.H.g.a)}.</b> Paran canlı karara göre durur; bu kural yalnız deneniyor.`;
}
const akBilgi = (K) => `<p>Parasız denenen bir kural. Açıkken altında, kapalıyken PPF’de durur; ons tarafında ABD bonosunda.</p><p><b>Açılması:</b> şartlardan biri tamamlanır, sonra ons 75 günlük ortalamasının altına iner. Şimdi ${K.al ? 'altında' : 'üstünde'}.</p><p><b>Kapanması:</b> şartların hepsi bozulur. Gram ayrıca 10 iş gününde %20’den çok sıçrarsa, sönene kadar kapalı sayılır; şimdi ${pct(K.s10)}. Boştaki paran altındayken böyle sıçrarsa Bugün ekranı sana sorar.</p><p><b>Kapalı, altın düşecek demek değildir.</b> Yalnız geçmişte altını taşıyan şartların şu an olmadığını söyler: 2005’ten beri 9 kapanışın 7’sinde gram, 12 ay sonra yine PPF’nin önündeydi.</p><p>Son hesap ${kisaTarih(K.t)} kapanışı. Deneme başlamadan önceki açılış ve kapanışlar geriye dönük hesaptır. Yatırım tavsiyesi değildir.</p>`;

/* ---------- parasız deneme ---------- */
const AK_HAL = [['Faizsiz', 'ABD faizine bakmaz. Üstteki iki kutu bunu gösterir.', 'g', 'o'], ['Faizli', 'ABD faizi düşüyorsa da açık kalır.', 'gf', 'of'], ['İvme’nin kararı', 'Boştaki paranın şimdiki kuralı: ay sonunda 12 aylık kıyas.', 'ivme', ''], ['Hep altın', 'Alır, hiç satmaz.', 'ha', 'ho'], ['Hiç altın', 'Gramda PPF’de, onsta ABD bonosunda bekler.', 'ppf', 'bono']];
function akDeneme(K) {
  const N = K.den; if (!N) return '';
  const tanim = AK_HAL.map(([ad, ne]) => `<div class="gl-t"><b>${ad}</b><span>${ne}</span></div>`).join(''), giris = `<div class="small sub">Hepsi ${gunEk(N.bas, 'de')} 100 ile başlar, paran kullanılmaz. En az 12 ay sürer.</div>`;
  const nas = nasil('akden', `İşaret bitmiş günün kapanışında çıkar, kâğıt üstündeki işlem ertesi kapanışta yapılır. Gramda her alış ve satıştan %0,2 masraf, yılda %0,35 fon gideri ve satınca kârdan %17,5 stopaj düşülür; altında duran için bugün satsa eline geçecek para yazılır. Ons dolar bazında ve vergisizdir, masrafı %0,1.</p><p>Son 3 günden eski sonuçlar sonradan değişmez.</p><p><b>Yıl dolunca nasıl okunacak?</b> Baştan yazıldı: faizli ile faizsiz arasında 3 puandan az fark varsa sade olan, faizsiz kalır. Gram kuralı İvme’nin kararını geçemezse denemeden çıkar. Geçse bile kurala kendiliğinden girmez; yeniden sınanır ve sana sorulur.</p><p>Tek yılın farkı 15–20 puan olabilir, bu yüzden bir yıl tek başına kanıt sayılmaz. Yatırım tavsiyesi değildir.`, 'Nasıl hesaplanıyor?');
  if (!N.ok || !N.gun) return katla('akden', 'Parasız deneme', N.ok ? 'yeni başladı' : `${kisaTarih(N.bas)} akşamı başlıyor`, `${giris}<div style="margin-top:6px">${tanim}</div><div class="lnk-d">${nas}${GL_DEFTER}</div>`);
  const V = N.V, ay = glAy(N.bas, K.t), h = (k) => { if (!k || !V[k]) return '<span></span>'; const x = V[k][0] - 100, d = Math.abs(x) < 0.05 ? 0 : x; return `<span class="${d > 0 ? 'up' : d < 0 ? 'dn' : ''}">${pct(d)}<small>${Math.abs(V[k][1]) < 0.05 ? '' : `düşüş ${nf(0).format(Math.abs(V[k][1])) === '0' ? '%1’den az' : `%${nf(0).format(Math.abs(V[k][1]))}`}`}</small></span>`; };
  const tablo = `<div class="ak-t h"><span></span><span>Gram, TL</span><span>Ons, $</span></div>${AK_HAL.map(([ad, , a, b], i) => `<div class="ak-t${i > 2 ? ' r' : ''}"><span>${ad}</span>${h(a)}${h(b)}</div>`).join('')}`;
  const f = V.g[0] / V.ivme[0] * 100 - 100, soz = Math.abs(f) < 0.05 ? 'Gram kuralı ile İvme’nin kararı şimdilik aynı yerde.' : `Gram kuralı İvme’nin kararının %${nf(1).format(Math.abs(f))} ${f > 0 ? 'önünde' : 'gerisinde'}.`;
  const ayri = N.ayri.g + N.ayri.o ? ` Faizli ile faizsiz hâl gramda ${N.ayri.g}, onsta ${N.ayri.o} gün ayrı durdu.` : ' Faizli ile faizsiz hâl hiç ayrılmadı.';
  const hukum = ay < 12 ? `<b>Karar için erken: ${ay < 1 ? 'ilk ay' : `${ay}. ay`}, en az 12 ay beklenecek.</b>` : `<b>${ay} ay doldu, sonuç konuşulabilir.</b> Yine de tek bir dönem.`;
  return katla('akden', 'Parasız deneme', ay < 1 ? 'yeni başladı' : `${ay}. ay`, `${giris}<div style="margin-top:10px">${tablo}</div><div class="ky-kutu" style="margin-top:12px">${soz}${ayri}<br>${hukum}</div><div class="lnk-d">${nasil('akhal', tanim, 'Farkları ne?')}${nas}${GL_DEFTER}</div>`);
}

/* ---------- geçmiş: tablo ve açık dönemleri gösteren grafik ---------- */
function akGrafik(K, s) {
  const q = GRF && GRF[s === 'g' ? 'gram' : 'ons'], k = q && q.h; if (!k || !k.d0 || !Array.isArray(k.v) || k.v.length < 20 || !K.acik || !K.acik[s]) return '';
  let g = grGun(k.d0); const t = k.a.map((x) => (g += x)), n = t.length - 1, A = K.acik[s].map(([a, b]) => [grGun(a), b ? grGun(b) : Infinity]), ic = (x) => A.some(([a, b]) => x >= a && x < b), B = [];
  let son = t[0]; A.forEach(([a, b]) => { if (a > son) B.push([son, a]); son = Math.max(son, b); }); if (son <= t[n]) B.push([son, t[n]]); // kapalı dönemler: açıkların arası
  const bin = (v) => (v >= 1000 ? `${virgul(v / 1000, 1)} bin` : nf(0).format(v)), oku = (i) => `<span>${grTarih(grIso(t[i]))}</span><b>${num(k.v[i])}${s === 'g' ? ' TL' : ' $'}</b><span class="${ic(t[i]) ? 'al' : ''}">${akAcik(ic(t[i]))}</span>`;
  return `<div class="ak-g">${grCiz('ak' + s, { t, S: [{ v: k.v, renk: 'var(--gold)', w: 1.8 }], bant: B, log: true, H: 150, y: bin, x: grXEtiket(t, 10), oku, etiket: `${s === 'g' ? 'Gram altın' : 'Ons'}, son 10 yıl; kuralın kapalı olduğu dönemler gölgeli` })}<div class="leje gr-lej"><span><i style="border-color:var(--gold)"></i>${s === 'g' ? 'Gram altın, TL' : 'Ons, dolar'}</span><span><i class="gr-lb"></i>Kural kapalı</span></div></div>`;
}
function akGecmis(K, s) {
  const G = AK_GEC[s], a = G.L[0];
  return katla('akgec', 'Geçmişte ne yaptı?', `yılda %${nf(1).format(a[1])}`, `<div class="ak-t h"><span>${G.yil}–2026, ${s === 'g' ? 'vergiden sonra' : 'dolar'}</span><span>Yılda</span><span>En derin düşüş</span></div>${G.L.map(([ad, y, d], i) => `<div class="ak-t${i > 1 ? ' r' : ''}"><span>${ad}</span><span>%${nf(1).format(y)}</span><span>${d ? `%${d}` : 'yok'}</span></div>`).join('')}
    <div class="small sub" style="margin:12px 0 14px">${G.y} <b>Kural bu geçmişe bakılarak seçildi,</b> ileride daha az kazandırması beklenir; gerçek sınav parasız deneme.</div>${akGrafik(K, s)}`);
}

/* ---------- kart ---------- */
function altinKuralKart(B) {
  const K = AK(); if (!K) return ''; const s = AK_S === 'o' ? 'o' : 'g';
  const kutu = (h, ad) => `<button class="ak-d${K.H[h].a ? ' ac' : ''}" aria-pressed="${s === h}" data-act="akSec" data-v="${h}"><span>${ad}</span><b><i></i>${K.H[h].a ? 'Açık' : 'Kapalı'}</b><small>${akBeri(K.H[h].t)}</small></button>`;
  const ac = K.H[s].a, bas = s === 'g' ? (ac ? 'Açık kalması için biri yeter' : 'Açılması için biri yeter') : ac ? 'Açık kalması için' : 'Açılması için';
  return `<div class="card" id="altinkural">${kb(akBaslik(K), { i: bi('akBilgi', 'Altın açık mı, kapalı mı?', akBilgi(K)), sag: 'parasız denemede' })}
    <div class="ak-2" role="group" aria-label="Gram ya da ons">${kutu('g', 'Gram altın')}${kutu('o', 'Ons altın')}</div>
    <p class="ak-n">${akSoz(K, s)}</p><h4 class="nb-h">${bas}</h4>${akSartlar(K, s)}
    <div class="ky-kutu">${akCanli(K, s, B)}</div></div>${grup(akDeneme(K), akGecmis(K, s)).replace('class="card grup"', 'class="card grup" id="akden"')}`;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-act="akSec"],[data-act="sicSec"]'); if (!b) return;
  if (b.dataset.act === 'akSec') { if (AK_S === b.dataset.v) return; AK_S = b.dataset.v; const y = window.scrollY; if (window.BM_CIZ) window.BM_CIZ(); window.scrollTo(0, y); const o = document.querySelector(`.ak-d[data-v="${AK_S}"]`); if (o) o.focus({ preventScroll: true }); return; }
  const p = pfOku(), S = SIC(); if (!S) return; // sıçramada kullanıcının kararı; portföy kaydında durur
  p.sic = { t: S.bas, g: D.dataDate, s: b.dataset.v === 'ppf' ? 'ppf' : 'kal' };
  pfYaz(p); if (window.BM_CIZ) window.BM_CIZ(); window.scrollTo(0, 0);
});

/* ---------- sıçrama: gram 10 iş gününde %20’den çok artınca Bugün’de sorar ---------- */
const SIC = () => { const S = D && D.gold && D.gold.sic; return S && S.t && S.x !== null && S.x !== undefined ? S : null; }, SIC_SUS = 30; // «altında kal» dedikten sonra bu kadar iş günü yeniden sormaz
function sicAyni(p, S) { // kullanıcının seçimi süren sıçramaya mı ait? (motor başlangıcı bir gün oynatabilir)
  const c = p && p.sic; return !!(c && c.g && S && S.on && S.bas && (S.bas <= c.g || isGunuFarki(c.g, S.bas) <= 1));
}
function sicMola(p) { const S = SIC(); return !!(p && p.sic && p.sic.s === 'ppf' && sicAyni(p, S)); }
function sicTemizle(p, B, V) { // biten seçim silinir: karar altından çıktıysa, para altına döndüyse ya da süresi dolduysa
  const S = SIC(); if (!p.sic || !S) return;
  if ((B.kural && B.kural !== 'ALTIN') || (!S.on && p.sic.s === 'ppf' && V.altin > V.ppf) || (!sicAyni(p, S) && isGunuFarki(p.sic.g, D.dataDate) > SIC_SUS)) delete p.sic;
}
const sicSinav = () => { const r = typeof FK !== 'undefined' && FK && FK.L.find((x) => x.id === 'sicrama'); return r && r.s ? `${fkGun(r.s.t)} sınavında ${r.d === 'kaldi' ? 'kaldı' : r.d === 'gecti' ? 'geçti' : 'umut verdi'}.` : `Sıradaki kural sınavında (${fkGun(fkSinavGunu())}) yeniden bakılacak.`; };
const sicBilgi = (S) => `<p>Gram altın 10 iş günü öncesinin %20’den çok üstüne çıkınca bu soru gelir. 2010’dan beri 6 kez oldu.</p><p><b>PPF’ye geç:</b> geçiş emri çıkar. Artış %20’nin altına inince altına dönüş emri gelir; bugün için bu sınır <b>${tl(S.sinir)}</b>. Ertesi gün de olabilir: 2021 sonunda bir buçuk ayda beş kez girip çıkmıştı.</p><p><b>Altında kal:</b> hiçbir şey değişmez, ${SIC_SUS} iş günü yeniden sorulmaz.</p><p><b>Testte:</b> her seferinde PPF’ye geçip sönünce dönmek portföye yılda ortalama 1,1 puan kazandırdı. Kazancın neredeyse hepsi iki sert dönüşten geldi: Ağustos 2018 ve Aralık 2021. Öbür dört seferde fark küçüktü, bazısı zarardı. Bu yüzden canlı kural değil, uyarı. ${sicSinav()}</p><p>Yatırım tavsiyesi değildir.</p>`;
function sicKart(p, V, B) {
  const S = SIC(); if (!S || !S.on || B.kural !== 'ALTIN' || V.bos <= Math.max(1000, V.toplam * 0.02)) return ''; const altinda = V.altin > V.ppf;
  if (B.mola) return altinda ? '' : `<div class="card" id="sicrama">${kb('Para PPF’de bekliyor', { i: bi('sicBilgi', 'Altın sıçraması', sicBilgi(S)) })}<div class="small sub">Gram altın 10 iş gününde ${pct(S.x)}. Sıçrama sönünce altına dönüş emri kendiliğinden gelir; bugünkü sınır ${tl(S.sinir)}.</div><button class="btn ghost sm" style="margin-top:12px" data-act="sicSec" data-v="kal">Beklemeden altına dön</button></div>`;
  if (sicAyni(p, S) || (p.sic && p.sic.s === 'kal' && isGunuFarki(p.sic.g, D.dataDate) <= SIC_SUS)) return '';
  return `<div class="card" id="sicrama">${kb('Altın sert sıçradı', { i: bi('sicBilgi', 'Altın sıçraması', sicBilgi(S)), sag: kisaTarih(S.t) })}<div class="buyuk">Gram altın 10 iş gününde ${pct(S.x)}.</div>
    <div class="small sub" style="margin-top:6px">Kural altında ${altinda ? 'kalmayı' : 'durmayı'} söylüyor. Testte böyle günlerde PPF’ye geçip sıçrama sönünce dönmek 6 seferin 2’sinde çok işe yaradı, öbürlerinde fark küçüktü. Karar senin.</div>
    <div class="grid2" style="margin-top:12px"><button class="btn ghost sm" data-act="sicSec" data-v="ppf">${altinda ? 'PPF’ye geç' : 'PPF’de bekle'}</button><button class="btn ghost sm" data-act="sicSec" data-v="kal">${altinda ? 'Altında kal' : 'Altına geç'}</button></div></div>`;
}
function sicNeden(p, B) { // geçiş emrinin nedeni; sıçramayla ilgisi yoksa boş
  const S = SIC(); if (!S || !p.sic || p.sic.s !== 'ppf') return '';
  if (B.mola) return `gram altın 10 iş gününde ${pct(S.x)} sıçradı; sönene kadar PPF’de beklemeyi seçtin.`;
  return !S.on && B.kural === 'ALTIN' ? `sıçrama söndü (10 iş gününde ${pct(S.x)}), kural altın diyor: para geri döner.` : '';
}
