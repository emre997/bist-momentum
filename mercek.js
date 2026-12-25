/* Mercek (#mercek): aynı rakama başka gözle bakan kartlar ve Bugün'deki «Günün merceği» satırı. Tanımlar EK 62.
   Değer: ev, borsa ve altın birbirine göre ucuz mu; artış kendisinden mi, liradan mı. Borsa: düşüş bizden mi, dünyadan mı; hisselerin kaçı kazandırdı.
   Maaş: gelirin altın, dolar ve sepet cinsinden değeri (yalnız bu telefonda, bm.maas). Para: halkın ve şirketlerin parası nereye gidiyor, borçlar ödeniyor mu.
   Veri: kiyas.json, data.json ve mercek.json (motor: mercek.py). Yalnız gösterir; listeyi, kararı ve emirleri değiştirmez. rapor.js ve altinkural.js'ten sonra yüklenir. */
'use strict';

let MR = null; // mercek.json: { dunya, hisse, para }
const mrUygula = (x) => { if (!(x && typeof x.t === 'string' && (x.dunya || x.hisse || x.para))) return false; MR = x; return true; };
mrUygula(store.get('mercek', null));
const mrYukle = () => fetch('mercek.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then((x) => { const eski = MR && JSON.stringify(MR); if (x && mrUygula(x)) { store.set('mercek', x, true); if (JSON.stringify(x) !== eski && window.BM_CIZ && !document.querySelector('#bk') && /^(#(bugun|mercek)(\/|$)|$)/.test(location.hash)) window.BM_CIZ(); } }).catch(() => { /* çevrimdışı: saklanan kopya */ });
mrYukle();
const mrDu = () => (MR && MR.dunya && MR.dunya.don && MR.dunya.don['1'] && Array.isArray(MR.dunya.b) ? MR.dunya : null);
const mrHi = () => (MR && MR.hisse && MR.hisse.d && MR.hisse.d.y1 ? MR.hisse : null);
const mrPa = () => (MR && MR.para && MR.para.stok && MR.para.akis && MR.para.borc ? MR.para : null);

/* Net asgari ücret (ÇSGB tablosu; 2022 öncesi bekâr işçinin asgari geçim indirimi dahil). Değişince sona eklenir; 15 günlük görev denetler. */
const MR_ASG = [['2010-01', 576.57], ['2010-07', 599.12], ['2011-01', 629.96], ['2011-07', 658.95], ['2012-01', 701.13], ['2012-07', 739.79], ['2013-01', 773.01], ['2013-07', 803.68], ['2014-01', 846], ['2014-07', 891.03], ['2015-01', 949.07], ['2015-07', 1000.54],
  ['2016-01', 1300.99], ['2017-01', 1404.06], ['2018-01', 1603.12], ['2019-01', 2020.9], ['2020-01', 2324.71], ['2021-01', 2825.9], ['2022-01', 4253.4], ['2022-07', 5500.35], ['2023-01', 8506.8], ['2023-07', 11402.32], ['2024-01', 17002.12], ['2025-01', 22104.67], ['2026-01', 28075.5], ['2027-01', 36521.1]];
const mrAy = () => bugunIso().slice(0, 7), mrAsgari = (a) => MR_ASG.reduce((v, x) => (x[0] <= a ? x[1] : v), null);

/* ---------- söz ve sayı ---------- */
const mrT = (x) => nf(0).format(Math.abs(x)), mrYz = (x) => `%${mrT(x)}`, mrYo = (x) => `%${Math.abs(x) < 9.95 ? virgul(Math.abs(x), 1) : mrT(x)}`; // mrYz: tam sayı, mrYo: ondan küçükse bir basamaklı değişim
const mrOldu = (x, art = 'arttı', dus = 'düştü') => (Math.abs(x) < 0.5 ? 'yerinde saydı' : x >= 300 ? `${x >= 900 ? num(1 + x / 100) : virgul(1 + x / 100, 1)} katına çıktı` : `${mrYo(x)} ${x > 0 ? art : dus}`);
const mrIkisi = (A, a, B, b, art = 'yükseldi', dus = 'düştü') => { const duz = (x) => Math.abs(x) >= 0.5 && x < 300; return duz(a) && duz(b) && (a > 0) === (b > 0) ? `${A} ${mrYo(a)}, ${B} ${mrYo(b)} ${a > 0 ? art : dus}` : `${A} ${mrOldu(a, art, dus)}, ${B} ${mrOldu(b, art, dus)}`; }; // aynı yöndeyse fiil bir kez
const mrSayi = (n, tur) => `${num(n)}'${sayiEk(num(n), tur)}`, mrPayi = (p) => `${mrYz(p)}'${sayiEk(mrT(p), 'si')}`, mrPayini = (p) => { const x = mrPayi(p); return `${x}n${x.slice(-1)}`; }; // 31'i, %5'i, %22'sini
const mrYs = (x) => rpY(x, Math.abs(x) < 9.95 ? 1 : 0); // işaretli: −%18, +%4,4
const mrErken = () => Number(rpSim().slice(5)) <= 3; // yılın ilk üç ayında «bu yıl» çok kısa kalır, yerine son 12 ay
const mrGecti = (t) => bugunIso().slice(0, 4) > t.slice(0, 4), mrBuYil = (t) => (mrGecti(t) ? [t.slice(0, 4), `${t.slice(0, 4)}'${sayiEk(t.slice(0, 4), 'de')}`] : ['Bu yıl', 'bu yıl']); // yıl bitti ama yeni yılın verisi gelmediyse yılın adı
const mrBugune = (t) => (mrGecti(t) ? '' : ` ${t.slice(0, 4)} bugüne kadar.`);
const mrYb = () => (mrErken() ? ['Son 12 ay', 'son 12 ayda'] : mrBuYil(D.dataDate));
const MR_D = { 3: ['3 yıl', 'son 3 yılda'], 5: ['5 yıl', 'son 5 yılda'], 10: ['10 yıl', 'son 10 yılda'], max: ["2010'dan", "2010'dan beri"] };
const mrDonem = (d) => (d === 'yb' ? mrYb() : MR_D[d]);
const mrSeg = (act, L, sec, ad) => `<div class="seg mr-s" style="grid-template-columns:repeat(${L.length},minmax(0,1fr))" role="group" aria-label="${ad}">${L.map(([v, t]) => `<button class="${v === sec ? 'on' : ''}" aria-pressed="${v === sec}" data-act="${act}" data-v="${v}">${t}</button>`).join('')}</div>`;
const mrCb = (L, yaz, renkli = true, ort = L) => { // [[ad, değer, renk]]: sıfırdan iki yana çubuk; renkli: rakam kazanç ya da kayıp; ort: ölçeği paylaşan bütün satırlar
  const lo = Math.min(0, ...ort.map((x) => x[1])), hi = Math.max(0, ...ort.map((x) => x[1])), g = hi - lo || 1, z = -lo / g * 100;
  return `<div class="rp-c mr-c">${L.map(([ad, v, r]) => `<div><span>${ad}</span><span class="rp-i"><i style="background:${r};${v >= 0 ? `left:${z.toFixed(1)}%` : `right:${(100 - z).toFixed(1)}%`};width:${Math.max(0.8, Math.abs(v) / g * 100).toFixed(1)}%"></i>${lo < 0 && hi > 0 ? `<s style="left:${z.toFixed(1)}%"></s>` : ''}</span><b class="${renkli ? kzSinif(v) : ''}">${yaz(v)}</b></div>`).join('')}</div>`;
};
const mrIsi = (yillar, satir, mx) => `<div class="mr-t" style="--n:${yillar.length}"><div class="h">${yillar.map((y) => `<span>${String(y).slice(2)}</span>`).join('')}</div>${satir.map(([ad, L]) => `<p>${ad}</p><div>${L.map((v) => (v === null ? '<span class="bos">–</span>' : Math.abs(v) < 0.5 ? '<span class="sf">0</span>' : `<span style="background:rgba(${v >= 0 ? '98,214,151' : '242,131,119'},${Math.min(0.6, 0.07 + Math.abs(v) / mx * 0.53).toFixed(2)})">${gcIsaret(v)}</span>`)).join('')}</div>`).join('')}</div>`; // yıl yıl renkli tablo
const mrXe = (t, adim) => { const o = []; for (let y = Number(grIso(t[0]).slice(0, 4)) + 1; y <= Number(grIso(t[t.length - 1]).slice(0, 4)); y++) if (y % adim === 0) o.push([grGun(`${y}-01-01`), String(y)]); return o; };
const mrAyGun = (a) => grGun(rpSonGun(a)), rpSonGun = (a) => iso(new Date(Number(a.slice(0, 4)), Number(a.slice(5)), 0));

/* ---------- 1) fiyatların birbirine oranı ---------- */
const MR_AD = { ev: ['ev', 'evin', 'Ev'], bist: ['borsa', 'borsanın', 'Borsa'], altin: ['altın', 'altının', 'Altın'], usd: ['dolar', 'doların', 'Dolar'] };
const mrEvAd = () => (KY.hedef === 'tr' ? 'Türkiye' : 'İstanbul'), mrEvDe = () => (KY.hedef === 'tr' ? "Türkiye'de" : "İstanbul'da");
function mrFiyat(a) { // { v: ay sonları (kiyas.json aylarıyla), son, i: son verili ay, bu: bugünkü fiyat mı }
  const K = KIYAS, k = a === 'ev' ? KY.hedef : a, s = K.s[k]; if (!s) return null; let i = s.length - 1; while (i >= 0 && !(s[i] > 0)) i--; if (i < 24) return null;
  if (a === 'ev') { // 100 m²: ortanca metrekare fiyatı üç ayda bir gelir, arası konut endeksiyle yürür
    const m = (nbOn().konut || {})[k], q = m && m.m2, j = q ? K.ay.indexOf(q[0]) : -1, T = j < 0 ? [] : [j, j + 1, j + 2].map((x) => s[x]).filter((x) => x > 0); if (!T.length) return null;
    const c = q[1] * 100 / (T.reduce((t, x) => t + x, 0) / T.length), v = s.map((x) => (x > 0 ? x * c : null)); return { v, son: v[i], i, bu: false };
  }
  const b = rpSim() > K.ay[i] ? rpDeger(a, rpSim()) : null; return { v: s, son: b || s[i], i, bu: !!b };
}
function mrBirim(u) { if (u !== 'tufe') return mrFiyat(u); const s = KIYAS.s.tufe; let i = s.length - 1; while (i >= 0 && !(s[i] > 0)) i--; return i < 24 ? null : { v: s.map((x) => (x > 0 ? x / s[i] : null)), son: 1, i, bu: false }; } // tufe: bugünkü paraya çevirir
function mrOran(a, u) { // { H: [[ay, oran]], son, ort, fark %, p: ayların yüzde kaçından yüksek, mn, mx, ay: son verinin ayı (bugünse null) }
  const P = mrFiyat(a), B = mrBirim(u); if (!P || !B || a === u) return null; const c = a === 'altin' && u === 'usd' ? 31.1035 : 1; // gram × 31,1035 = ons
  const H = KIYAS.ay.map((ay, i) => [ay, P.v[i] > 0 && B.v[i] > 0 ? P.v[i] / B.v[i] * c : null]).filter((x) => x[1] !== null); if (H.length < 60) return null;
  const bu = P.bu || B.bu || (u === 'tufe' ? P.i > B.i : P.i !== B.i), son = bu ? P.son / B.son * c : H[H.length - 1][1], ort = H.reduce((t, x) => t + x[1], 0) / H.length, tum = bu ? H.concat([[rpSim(), son]]) : H, uc = (f) => tum.reduce((x, y) => (f(y[1], x[1]) ? y : x));
  return { H, son, ort, fark: (son / ort - 1) * 100, p: H.filter((x) => x[1] < son).length / H.length * 100, mn: uc((y, x) => y < x), mx: uc((y, x) => y > x), ay: bu ? null : H[H.length - 1][0] };
}
const MR_YER = [[10, 'çok ucuz', 0], [30, 'ucuz', 1], [70, 'ortada', 2], [90, 'pahalı', 3], [101, 'çok pahalı', 4]], mrYer = (p) => MR_YER.find((x) => p < x[0]);
const MR_BR = { 'ev|altin': (v) => `${num(v)} gram altın`, 'ev|usd': (v) => `${num(v / 1000)} bin dolar`, 'ev|tufe': (v) => `${nf(1).format(v / 1e6)} milyon TL`, 'bist|altin': (v) => `${nf(2).format(v)} gram altın`, 'bist|usd': (v) => `${num(v)} dolar`, 'bist|tufe': (v) => num(v), 'altin|usd': (v) => `${num(v)} dolar`, 'altin|tufe': (v) => `${num(v)} TL` };
const MR_KS = { 'ev|altin': (v) => num(v), 'ev|usd': (v) => `${num(v / 1000)} bin`, 'ev|tufe': (v) => `${virgul(v / 1e6, 1)} mn`, 'bist|altin': (v) => virgul(v, 1), 'bist|usd': (v) => num(v), 'bist|tufe': (v) => `${num(v / 1000)} bin`, 'altin|usd': (v) => num(v), 'altin|tufe': (v) => num(v) };
const MR_O = store.get('mrOran', null) || {}; let MR_A = MR_AD[MR_O.a] && MR_O.a !== 'usd' ? MR_O.a : 'ev', MR_U = ['altin', 'usd', 'tufe'].includes(MR_O.u) && MR_O.u !== MR_A ? MR_O.u : MR_A === 'altin' ? 'usd' : 'altin';
function mrOranSoz(a, u, R) { // üç satır: ne oluyor, neden, benim için
  const br = MR_BR[`${a}|${u}`];
  const ad = a === 'ev' ? `${mrEvDe()} 100 m² ev` : a === 'bist' ? 'BIST100' : u === 'usd' ? 'Altının onsu' : 'Gram altın';
  const ne = u === 'tufe' ? `${ad} ${R.ay ? '' : 'bugün '}${br(R.son)}. Bugünkü parayla 2010'dan beri ortalaması ${br(R.ort)}.` : a === 'altin' ? `${ad} bugün ${br(R.son)}. 2010'dan beri ortalaması ${br(R.ort)}.` : `${ad} bugün ${br(R.son)} ediyor. 2010'dan beri ortalaması ${br(R.ort)}.`;
  let neden = '';
  if (u === 'tufe' || a === 'altin') { const son = R.son / R.mx[1] - 1, dip = R.son / R.mn[1] - 1; neden = son > -0.02 ? "Şu an 2010'dan beri en yüksek yerinde." : `${hnAyAd(R.mx[0])}: ${br(R.mx[1])}. O günden beri ${mrYz(son * 100)} geriledi.${dip < 0.02 ? " Şu an 2010'dan beri en düşük yerinde." : ''}`; }
  else { // oran iki fiyattan oluşur: hangisi kendi ortalamasından daha uzak?
    const X = mrOran(a, 'tufe'), Y = u === 'usd' ? mrDolarReel() : mrOran('altin', 'tufe');
    if (X && Y) { const x = Math.log(X.son / X.ort), y = Math.log(Y.son / Y.ort), yon = (f) => `${mrYz(f)} ${f >= 0 ? 'üstünde' : 'altında'}`, hal = (f, n) => `${n} ${f >= 0 ? 'pahalı' : 'ucuz'}`;
      neden = `Enflasyona göre ${MR_AD[a][0]} ortalamasının ${yon(X.fark)}, ${MR_AD[u][0]} ${yon(Y.fark)}. ${Math.abs(R.fark) < 5 ? 'Oran bu yüzden ortalamaya yakın.' : Math.abs(y) > 1.5 * Math.abs(x) ? `Fark daha çok ${hal(y, MR_AD[u][1])} olmasından.` : Math.abs(x) > 1.5 * Math.abs(y) ? `Fark daha çok ${hal(x, MR_AD[a][1])} olmasından.` : 'Fark ikisinden birden.'}`; }
  }
  let ben;
  if (a === 'ev' && u !== 'tufe') { const n = u === 'altin' ? 100 : 10000, m = (v) => nf(1).format(n * 100 / v); ben = `${u === 'altin' ? '100 gram altın' : '10.000 dolar'} bugün ${m(R.son)} m² ev alıyor; ortalama günlerde ${m(R.ort)} m² alırdı.`; }
  else if (a === 'bist') ben = `${R.p < 30 ? 'Ucuz olması yükseleceği anlamına gelmez.' : R.p >= 70 ? 'Pahalı olması düşeceği anlamına gelmez.' : 'Bu oran yön söylemez.'} Sistem ucuzluğa değil, borsanın 200 günlük ortalamasını geçip geçmediğine bakar.`;
  else if (a === 'altin') { const E = mrOran('ev', 'altin'), B = mrOran('bist', 'altin'), L = [E && E.p < 30 ? 'ev' : '', B && B.p < 30 ? 'borsa' : ''].filter(Boolean); ben = `${L.length ? `Elinde altın olana ${L.join(' ve ')} geçmişe göre ucuz görünür. ` : ''}Altının ${R.p >= 70 ? 'pahalı olması düşeceği' : R.p < 30 ? 'ucuz olması yükseleceği' : 'ortada olması yerinde kalacağı'} anlamına gelmez.`; }
  else ben = `Bugünkü fiyat, 2010'dan beri ayların ${mrPayi(R.p)}nden yüksek. Alıp almamak için Kıyas › Evim'deki koşullara bak.`;
  return [ne, neden, ben];
}
function mrDolarReel() { const s = KIYAS.s.usd, B = mrBirim('tufe'), P = mrFiyat('usd'); if (!B || !P) return null; const H = s.map((x, i) => (x > 0 && B.v[i] > 0 ? x / B.v[i] : null)).filter((x) => x !== null), ort = H.reduce((t, x) => t + x, 0) / H.length; return { son: P.son, ort, fark: (P.son / ort - 1) * 100 }; }
function mrOranKart() {
  const A = [['ev', 'Ev', mrEvAd()], ['bist', 'Borsa', 'BIST100'], ['altin', 'Altın', 'gram']], U = [['altin', 'altınla'], ['usd', 'dolarla'], ['tufe', 'enflasyona göre']], T = {}; A.forEach(([a]) => U.forEach(([u]) => { T[`${a}|${u}`] = a === u ? null : mrOran(a, u); }));
  let a = MR_A, u = MR_U, R = T[`${a}|${u}`]; if (!R) { const k = Object.keys(T).find((x) => T[x]); if (!k) return ''; [a, u] = k.split('|'); R = T[k]; }
  const hc = (x, y) => { const q = T[`${x}|${y}`]; if (!q) return '<span class="mr-h bos">–</span>'; const s = mrYer(q.p), on = x === a && y === u; return `<button class="mr-h c${s[2]}${on ? ' on' : ''}" aria-pressed="${on}" data-act="mrOran" data-a="${x}" data-u="${y}"><b>${s[1]}</b><small>${q.fark >= 0 ? '+' : '−'}\u2060${mrYz(q.fark)}</small></button>`; };
  const t = R.H.map((x) => mrAyGun(x[0])), v = R.H.map((x) => x[1]); if (!R.ay) { t.push(grGun(D.dataDate)); v.push(R.son); } const br = MR_BR[`${a}|${u}`], ks = MR_KS[`${a}|${u}`], renk = a === 'ev' ? KY_RENK[KY.hedef] : KY_RENK[a], S = mrOranSoz(a, u, R);
  const oku = (i) => { const f = (v[i] / R.ort - 1) * 100; return `<span>${i === t.length - 1 && !R.ay ? 'Bugün' : kyAy(R.H[i][0])}</span><b>${br(v[i])}</b><span>ortalamanın ${mrYz(f)} ${f >= 0 ? 'üstünde' : 'altında'}</span>`; };
  const nas = `<p>Aynı şey bir ölçüye göre ucuz, öbürüne göre pahalı olabilir. Tablo üç ölçüyü yan yana koyar; kutuya dokununca geçmişi açılır.</p><p><b>Ucuz ya da pahalı:</b> bugünkü oran, 2010'dan beri ay sonlarının yüzde kaçından yüksek? %10'un altı çok ucuz, %30'un altı ucuz, %70'in üstü pahalı, %90'ın üstü çok pahalı. Alttaki yüzde, aynı dönemin ortalamasına uzaklık.</p><p><b>Dolarla:</b> dolar da yıllar içinde değer kaybeder, bu yüzden dolarla «pahalı» biraz abartılı çıkar.</p><p><b>Ev:</b> 100 m². Merkez Bankası'nın üç ayda bir açıkladığı ortanca metrekare fiyatı, arası konut endeksiyle. ${mrEvAd()} ortalamasıdır, senin ilçen farklı olabilir. BIST100'de temettü yok.</p><p>Yön söylemez: ucuz olan daha da ucuzlayabilir. Yatırım tavsiyesi değildir.</p>`;
  return `<div class="card" id="oran">${kb('Neye göre ucuz, neye göre pahalı?', { i: bi('mr_oran', 'Nasıl okunur?', nas) })}
    <div class="mr-m" role="group" aria-label="Ölçü seç"><span></span>${U.map((x) => `<span class="mr-mb">${x[1]}</span>`).join('')}${A.map(([k, ad, alt]) => `<span class="mr-ma">${ad}<small>${alt}</small></span>${U.map((x) => hc(k, x[0])).join('')}`).join('')}</div>
    ${u === 'tufe' || a === 'altin' ? ucSatir(...S).replace('Neden?', 'Zirvesi') : ucSatir(...S)}${grCiz('mroran', { t, S: [{ v, renk, w: 2 }, { v: v.map(() => R.ort), renk: 'var(--mut)', w: 1.5, kes: true }], y: ks, x: mrXe(t, 4), oku, etiket: `${MR_AD[a][2]}, ${U.find((x) => x[0] === u)[1]}, 2010'dan beri` })}
    <div class="leje gr-lej"><span><i style="border-color:${renk}"></i>${a === 'ev' ? '100 m² ev' : a === 'bist' ? 'BIST100' : u === 'usd' ? 'Ons altın' : 'Gram altın'}</span><span><i class="kes"></i>2010'dan beri ortalama</span></div>
    <div class="note" style="margin-top:10px">En ucuz ${hnAyAd(R.mn[0])}: ${br(R.mn[1])}. En pahalı ${hnAyAd(R.mx[0])}: ${br(R.mx[1])}.${a === 'ev' ? ` Ev fiyatı ${AYLAR[Number(KIYAS.ay[mrFiyat('ev').i].slice(5)) - 1].toLocaleLowerCase('tr')} verisi.` : ''}</div></div>`;
}

/* ---------- 2) kendisi mi arttı, lira mı düştü? ---------- */
let MR_BA = store.get('mrLira', 'altin'), MR_BD = 'yb'; if (!['altin', 'bist', 'ev'].includes(MR_BA)) MR_BA = 'altin';
const mrGeri = (y) => rpEk(rpSim(), -12 * y - (Number(D.dataDate.slice(8)) <= 15 ? 1 : 0)); // y yıl öncesine en yakın ay sonu
const mrTaban = (d) => (d === 'max' ? KIYAS.ay[0] : d === 'yb' ? (mrErken() ? mrGeri(1) : `${Number(rpSim().slice(0, 4)) - 1}-12`) : mrGeri(Number(d)));
function mrAyrim(a, b, s = null) { // b ayının sonundan s ayına (boşsa bugüne): { tl, us, kur, ay } yüzde
  const P = mrFiyat(a), U = mrFiyat('usd'), i = KIYAS.ay.indexOf(b); if (!P || !U || i < 0 || !(P.v[i] > 0)) return null; let p, q, ay = null;
  if (s) { const j = KIYAS.ay.indexOf(s); if (j < 0 || !(P.v[j] > 0) || !(U.v[j] > 0)) return null; p = P.v[j]; q = U.v[j]; } else if (a === 'ev') { p = P.son; q = U.v[P.i]; ay = KIYAS.ay[P.i]; if (P.i <= i) return null; } else { p = P.son; q = U.son; }
  const tl_ = p / P.v[i], kur = q / U.v[i]; return { tl: (tl_ - 1) * 100, kur: (kur - 1) * 100, us: (tl_ / kur - 1) * 100, pay: Math.log(kur) / Math.log(tl_) * 100, ay };
}
const MR_BS = { altin: ['Gram altın', 'altının kendisi', 'Altın mı yükseldi, lira mı düştü?', 'Altın, dolarla'], bist: ['BIST100', 'dolarla bakınca', 'Borsa mı yükseldi, lira mı düştü?', 'BIST100, dolarla'], ev: ['Ev', 'dolarla bakınca', 'Ev mi değerlendi, lira mı düştü?', 'Ev, dolarla'] };
function mrLiraSoz(a, X, dn) { // [ne oluyor, neden, benim için, benim için (payı söylemeden)]
  const ad = a === 'ev' ? `${mrEvAd()} evi` : MR_BS[a][0], o = X.us, k = X.kur, t = X.tl, dl = a === 'altin' ? 'altının kendisi dolarla' : 'dolarla bakınca', sakin = `Dolar sakin kalırsa artışı ${MR_AD[a][1]} kendisi taşımak zorunda.`;
  const zit = (t > 0.5) !== (o > 0.5) && Math.abs(o) >= 0.5 && Math.abs(t) >= 0.5, bas = `${ad} ${dn} ${mrOldu(t)}`, ne = zit ? `${bas}, ama ${dl} ${mrOldu(o)}. Dolar ${mrOldu(k, 'yükseldi')}.` : `${bas}: ${mrIkisi(dl, o, 'dolar', k)}.`;
  let ben, kisa = '';
  if (k < 0.5) ben = `Bu dönemde lira değer kaybetmedi; sonucu ${MR_AD[a][1]} kendi fiyatı belirledi.`;
  else if (o < -0.5 && t >= 0) ben = `TL'deki artış yalnız liranın düşüşünden. Aynı parayı dolarda tutan bugün ${mrYo((1 / (1 + o / 100) - 1) * 100)} daha önde olurdu.`;
  else if (o < -0.5) ben = `Doların artışı kaybın bir kısmını gizledi. Dolarla bakınca kayıp ${mrYo(o)}.`;
  else if (o <= 0.5) ben = `${MR_AD[a][2]} yalnız kur kadar arttı: liranın düşüşünden korudu, üstüne kazandırmadı.`;
  else { kisa = X.pay >= 40 ? sakin : ''; ben = X.pay >= 60 ? `Artışın ${mrPayi(X.pay)} liranın düşüşünden. ${sakin}` : X.pay >= 40 ? `Artışın yarısı ${MR_AD[a][1]} kendisinden, yarısı liranın düşüşünden.` : `Artışın çoğu ${MR_AD[a][1]} kendisinden, liradan değil.`; }
  return [ne, { altin: 'Gram altın iki fiyatın çarpımı: altının dünya fiyatı ve dolar/TL. Birincisini daha çok ABD faizi ve dünyadaki gerginlik, ikincisini Türkiye’deki enflasyon ve faiz oynatır.', bist: 'Enflasyon yüksekken hisse fiyatları da TL olarak şişer. Borsanın gerçekten büyüyüp büyümediği dolarla ya da enflasyona göre bakınca görülür.', ev: 'Evin TL fiyatı enflasyonla birlikte artar. Dolarla bakmak, artışın ne kadarının evin kendisinden geldiğini gösterir.' }[a], ben, kisa || ben];
}
function mrLiraKart() {
  const a = mrFiyat(MR_BA) ? MR_BA : 'altin', L = [['yb', mrYb()[0]], ['3', '3 yıl'], ['5', '5 yıl'], ['10', '10 yıl'], ['max', "2010'dan"]].filter(([d]) => mrAyrim(a, mrTaban(d))); if (!L.length) return '';
  const d = L.some((x) => x[0] === MR_BD) ? MR_BD : L[0][0], X = mrAyrim(a, mrTaban(d)), S = mrLiraSoz(a, X, mrDonem(d)[1]), y1 = Number(rpSim().slice(0, 4)), yil = []; for (let y = y1 - 9; y <= y1; y++) yil.push([y, mrAyrim(a, `${y - 1}-12`, y === y1 ? null : `${y}-12`)]);
  const renk = a === 'ev' ? KY_RENK[KY.hedef] : KY_RENK[a], yaz = (v) => (v >= 900 ? `×${nf(0).format(1 + v / 100)}` : rpY(v, Math.abs(v) >= 100 ? 0 : 1)), nas = `<p>Çubuklar aynı dönemin üç değişimi: varlığın dolarla fiyatı, dolar/TL ve ikisinin çarpımı olan TL fiyatı.</p><p>Toplanmazlar, çarpılırlar: dolarla %10 artan bir şey, dolar da %20 artınca TL olarak %32 artar.</p><p>${a === 'ev' ? 'Ev fiyatı bir ay gecikmeli gelir; dolar da aynı aya kadar alındı. ' : ''}Vergi, masraf, kira ve temettü hesapta yok.</p>`;
  return `<div class="card" id="lira">${kb(MR_BS[a][2], { i: bi('mr_lira', 'Nasıl okunur?', nas) })}${mrSeg('mrLira', [['altin', 'Altın'], ['bist', 'Borsa'], ['ev', 'Ev']].filter(([k]) => mrFiyat(k)), a, 'Varlık')}
    <div class="mr-ar">${ucSatir(S[0], S[1], S[2])}</div>${mrSeg('mrDonem', L, d, 'Dönem')}
    ${mrCb([[MR_BS[a][3], X.us, renk], ['Dolar/TL', X.kur, KY_RENK.usd], [`${a === 'altin' ? 'Gram altın' : MR_BS[a][0]}, TL`, X.tl, 'var(--txt)']], yaz)}
    ${X.ay ? `<div class="note">${hnAyAd(X.ay)} sonuna kadar.</div>` : ''}
    <details class="nb-dn" data-kat="mrlira"${ACIK.mrlira ? ' open' : ''}><summary>Yıl yıl</summary><div>${mrIsi(yil.map((x) => x[0]), [[MR_BS[a][3], yil.map((x) => x[1] && x[1].us)], ['Dolar/TL', yil.map((x) => x[1] && x[1].kur)], [`${a === 'altin' ? 'Gram altın' : MR_BS[a][0]}, TL`, yil.map((x) => x[1] && x[1].tl)]], 90)}<div class="note" style="margin-top:8px">Yılın değişimi, %.${X.ay ? ` ${X.ay.slice(0, 4)} ${AYLAR[Number(X.ay.slice(5)) - 1].toLocaleLowerCase('tr')} sonuna kadar.` : mrBugune(D.dataDate)}</div></div></details></div>`;
}

/* ---------- 3) bizden mi, dünyadan mı? ---------- */
let MR_DD = null;
const mrDd = () => MR_DD || (mrErken() ? '1' : 'yb');
const MR_DA = { get yb() { return mrBuYil(mrDu() ? mrDu().t : D.dataDate); }, 1: ['1 yıl', 'son 1 yılda'], 3: MR_D[3], 5: MR_D[5], 10: MR_D[10] };
function mrHukum(b, e, uzun, es = uzun ? 10 : 5) { // [hüküm, kısa cümle]
  const pay = ((1 + b / 100) / (1 + e / 100) - 1) * 100, f = Math.abs(Math.round(b) - Math.round(e));
  if (Math.abs(pay) <= es) return uzun ? ['aynı yer', 'Dönemin sonunda fark küçük: dünyayla aynı yere geldik.'] : ['dünyayla birlikte', 'Fark küçük: borsamız dünyayla birlikte hareket etti.'];
  if (b < 0 && b > -es && e >= 0) return ['geride', 'Dünya yükselirken biz yerimizde saydık.'];
  if (b < 0) return e > -0.5 ? ['bizden', 'Düşüş dünyadan değil, bizden.'] : pay < 0 ? ['ikisinden', `Dünya da düştü ama biz daha çok düştük; aradaki ${f} puan bizden.`] : ['dünyadan', 'Düşüş dünyadan geldi, biz daha az düştük.'];
  return e < 0.5 ? ['bizden', `Yükseliş bizden: dünya ${e > -0.5 ? 'yerinde sayarken' : 'düşerken'} biz yükseldik.`] : pay > 0 ? ['ikisinden', `Dünya da yükseldi, biz ${f} puan daha çok yükseldik.`] : ['geride', `Dünya yükselirken ${f} puan geride kaldık.`];
}
function mrDunyaSoz(d) {
  const W = mrDu(), [, b, e] = W.don[d], H = mrHukum(b, e, Number(d) >= 3), F = D.nabiz && D.nabiz.faiz && D.nabiz.faiz.simdi, Y = D.nabiz && D.nabiz.yab;
  const ne = `${mrIkisi(`Borsamız ${MR_DA[d][1]} dolarla`, b, 'gelişen ülkelerin borsaları', e)}. ${H[1]}`; let neden = '';
  if (Number(d) >= 3) { const L = W.yil.filter((x) => x[0] > Number(D.dataDate.slice(0, 4)) - Number(d) && x[0] <= Number(D.dataDate.slice(0, 4))).map((x) => [x[0], Math.round(x[1]) - Math.round(x[2])]).sort((p, q) => q[1] - p[1]), i = L[0], s = L[L.length - 1]; neden = `${i[1] > 0 ? `En çok ${i[0]}'${sayiEk(i[0], 'de')} öne geçtik (${i[1]} puan)` : ''}${i[1] > 0 && s[1] < 0 ? ', ' : ''}${s[1] < 0 ? `${i[1] > 0 ? 'en' : 'En'} çok ${s[0]}'${sayiEk(s[0], 'de')} geride kaldık (${-s[1]} puan)` : ''}.`; }
  else { const L = []; if (F) L.push(F.real >= 2 ? `Faiz enflasyonun ${mrT(F.real)} puan üstünde, para borsa yerine PPF ve mevduatta kalıyor.` : F.real < 0 ? 'Faiz enflasyonun altında, tasarruf sahibi borsaya yöneliyor.' : 'Faiz enflasyona yakın.'); if (Y) L.push(`Yabancı son 4 haftada ${Math.abs(Y.d4) < 50 ? 'kararsız' : `net ${num(Math.abs(Y.d4))} milyon dolarlık hisse ${Y.d4 > 0 ? 'aldı' : 'sattı'}`}.`); neden = L.join(' '); }
  return [ne, neden, mrDunyaBen(H[0], b)];
}
function mrDunyaBen(h, b) {
  return `${{ bizden: b < 0 ? 'Sebep içerideyse düzelme de içeriden gelir: önce faizin, kurun ve siyasetin seyrine bak.' : 'Sebep içerideyse yükselişin sonunu da içerisi belirler: önce faizin, kurun ve siyasetin seyrine bak.', dünyadan: 'Sebep dışarıdaysa Türkiye’deki haberler tek başına yetmez; dünya borsalarının dönmesi gerekir.', ikisinden: 'Hem dünya hem Türkiye haberleri fiyatı oynatıyor.', geride: 'Dünyadaki iyi hava bize yetmedi; eksik olan içeride.', 'dünyayla birlikte': 'Bu dönemde dünya borsalarını izlemek bizimkini anlamaya yetti.', 'aynı yer': 'Yol çok farklıydı: yıl yıl bakınca bizdeki iniş çıkış dünyadan sert.' }[h]} Sistem bu ayrıma bakmaz${D.market.ok ? '' : ', borsa 200 günlük ortalamasını geçince hisse alır'}.`;
}
function mrDunyaKart() {
  const W = mrDu(); if (!W) return ''; const L = Object.keys(MR_DA).filter((k) => W.don[k]).sort((p, q) => (p === 'yb' ? -1 : q === 'yb' ? 1 : p - q)), d = W.don[mrDd()] ? mrDd() : L[0], [t0, ...r] = W.don[d], g0 = grGun(t0), gs = grGun(W.t), dz = grGun(W.d0), T = [g0], V = [[100], [100], [100]], tb = r.map((x, i) => W.son[i] / (1 + x / 100));
  W.b.forEach((_, i) => { const g = dz + i * 7; if (g > g0 && g < gs) { T.push(g); ['b', 'e', 'w'].forEach((k, j) => V[j].push(W[k][i] / tb[j] * 100)); } }); T.push(gs); W.son.forEach((x, j) => V[j].push(x / tb[j] * 100));
  const oku = (i) => `<span>${grTarih(grIso(T[i]))}</span><b>${mrT(V[0][i])}</b><span>gelişen ${mrT(V[1][i])}, dünya ${mrT(V[2][i])}</span>`, uzun = d === '10' || d === '5', S = W.sert, yl = W.yil;
  const nas = `<p>BIST100'ün dolar karşılığı, gelişen ülkelerin borsa fonu (EEM: Çin, Tayvan, Hindistan, Güney Kore, Brezilya…) ve bütün dünyanın borsa fonuyla (ACWI) karşılaştırılır. Hepsi dönem başında 100.</p><p>Hiçbirinde temettü yok. Temettü eklenince üçü de biraz daha iyi görünür, sıralama değişmez.</p><p><b>Hüküm:</b> fark %5'i (3 yıl ve üstünde %10'u) aşmazsa «dünyayla birlikte» sayılır.</p><p>Türkiye bu fonların içinde çok küçük bir pay tutar. Yatırım tavsiyesi değildir.</p>`;
  return `<div class="card" id="dunya">${kb('Bizden mi, dünyadan mı?', { i: bi('mr_dunya', 'Nasıl okunur?', nas), sag: 'dolarla' })}${ucSatir(...mrDunyaSoz(d))}${mrSeg('mrDunya', L.map((k) => [k, MR_DA[k][0]]), d, 'Dönem')}
    <div class="mr-gr">${grCiz('mrdunya', { t: T, S: [{ v: V[0], renk: 'var(--txt)', w: 2.3 }, { v: V[1], renk: 'var(--yan)', w: 1.9 }, { v: V[2], renk: 'var(--mut)', w: 1.6, kes: true }], sifir: 100, y: (v) => num(v), x: uzun ? mrXe(T, d === '10' ? 2 : 1) : d === '3' ? mrXe(T, 1) : grXEtiket(T, 1), oku, etiket: `BIST100 dolarla, gelişen ülkeler ve dünya, ${MR_DA[d][1]}` })}</div>
    <div class="leje gr-lej"><span><i></i>Borsamız ${mrYs(r[0])}</span><span><i style="border-color:var(--yan)"></i>Gelişen ülkeler ${mrYs(r[1])}</span><span><i class="kes"></i>Dünya ${mrYs(r[2])}</span></div>
    ${S && S.n >= 3 ? `<div class="note" style="margin-top:12px">Son bir yılda borsamızın dolarla %3'ten çok düştüğü ${S.n} haftanın ${S.ile} tanesinde gelişen ülkeler de düştü. Tek haftalık sert düşüşlerde dünyaya da bak.</div>` : ''}
    <details class="nb-dn" data-kat="mrdunya"${ACIK.mrdunya ? ' open' : ''}><summary>Yıl yıl</summary><div>${mrIsi(yl.map((x) => x[0]), [['Borsamız, dolarla', yl.map((x) => x[1])], ['Gelişen ülkeler', yl.map((x) => x[2])], ['Dünya', yl.map((x) => x[3])]], 60)}<div class="note" style="margin-top:8px">Yılın değişimi, dolarla, %.${mrBugune(W.t)}</div></div></details></div>`;
}

/* ---------- 4) hisselerin kaçı kazandırdı? ---------- */
let MR_HD = null;
const mrHd = () => MR_HD || (mrErken() ? 'y1' : 'yb'), MR_HA = { a1: ['1 ay', 'son 1 ayda'], get yb() { return mrBuYil(mrHi() ? mrHi().t : D.dataDate); }, y1: ['1 yıl', 'son 1 yılda'] };
const mrYuz = (x) => { const a = Math.round(x.gec / x.n * 100), b = Math.round(x.art / x.n * 100); return [a, Math.max(0, b - a), 100 - Math.max(a, b)]; }; // 100 hissede: PPF'yi geçen, kazandıran, zarar ettiren
function mrHisseSoz(d) {
  const X = mrHi().d[d], dn = MR_HA[d][1], az = X.gec / X.n < 0.35, pz = mrYuz(X);
  const ne = `${X.n} hissenin ${az ? 'yalnız ' : ''}${X.gec} tanesi ${dn} PPF'yi geçti. Ortadaki hisse ${mrOldu(X.med, 'kazandırdı', 'kaybettirdi')}, BIST100 ${mrOldu(X.xu, 'yükseldi')}.`;
  const fk = X.buy === null ? null : X.med - X.buy, es = X.buy === null ? 0 : Math.max(5, Math.abs(X.buy) * 0.15), bo = X.buy === null ? '' : `en büyük 30 hissenin ortası ${mrOldu(X.buy, 'kazandırdı', 'kaybettirdi')}`;
  const neden = fk === null ? '' : fk < -es ? `Endeksi büyük şirketler belirler: ${bo}. Küçükler daha kötü gitti ama endekste ağırlıkları az.` : fk > es ? `Bu kez küçük hisseler büyüklerden iyi gitti: ${bo}.` : `Büyük ve küçük hisseler birbirine yakın gitti: ${bo}.${X.xu - X.med > 15 ? ' Endeksi birkaç hissedeki sert yükseliş taşıdı.' : ''}`;
  return [ne, neden, pz[2] >= 50 ? `Gözün kapalı bir hisse seçseydin 100 denemenin ${pz[2]} tanesi zararla biterdi. Sistem bu yüzden önce borsanın yönüne, sonra en güçlü 10 hisseye bakar.` : `Gözün kapalı seçseydin bile 100 denemenin ${100 - pz[2]} tanesi kazandırırdı. ${X.xu > 0 ? 'Böyle dönemde kazanmak çoğu zaman hisse seçmekten değil, borsanın yönünden gelir.' : 'Yalnız endekse bakan bunu göremezdi: BIST100 düşerken hisselerin çoğu yükseldi.'}`];
}
function mrYilCubuk(Y) { // yıl yıl PPF'yi geçen hisse oranı
  return `<div class="mr-y" role="img" aria-label="PPF'yi geçen hisselerin oranı: ${Y.map((x) => `${x[0]} yüzde ${x[2]}`).join(', ')}">${Y.map((x, i) => `<span class="${i === Y.length - 1 ? 'son' : ''}"><b>${x[2]}</b><i style="height:${Math.max(2, x[2] * 0.72).toFixed(0)}px"></i><small>${String(x[0]).slice(2)}</small></span>`).join('')}</div>`;
}
function mrHisseKart() {
  const H = mrHi(); if (!H) return ''; const L = Object.keys(MR_HA).filter((k) => H.d[k]), d = H.d[mrHd()] ? mrHd() : 'y1', X = H.d[d], [g, a, z] = mrYuz(X), S = mrHisseSoz(d), bu = Number(H.t.slice(0, 4)), yb = H.d.yb, Y = H.yil.map((x) => x.slice()); if (yb && !mrErken()) Y.push([bu, yb.n, Math.round(yb.gec / yb.n * 100), Math.round(yb.art / yb.n * 100), yb.med, yb.xu, yb.ppf]);
  const kare = Array.from({ length: 100 }, (_, i) => `<i class="${i < g ? 'g' : i < g + a ? 'a' : ''}"></i>`).join(''), satir = (c, n, t) => `<div class="${c}"><b>${n}</b><span>${t}</span></div>`, T = Y.slice().sort((p, q) => q[2] - p[2]), en = T[0], ez = T[T.length - 1];
  const nas = `<p>Dönemin başında da sonunda da işlem gören bütün hisseler sayılır; her hisse eşit. Bölünmeler düzeltilmiş, temettüler eklenmiştir. PPF vergi sonrası.</p><p><b>Ortadaki hisse:</b> hepsini iyiden kötüye dizsen tam ortada kalan.</p><p><b>Yıl yıl:</b> yalnız bugün hâlâ işlem gören hisseler var. Kapanan şirketler sayılmadığı için eski yılların oranı gerçekte biraz daha düşüktür.</p><p>Yatırım tavsiyesi değildir.</p>`;
  return `<div class="card" id="kachisse">${kb('Hisselerin kaçı kazandırdı?', { i: bi('mr_hisse', 'Nasıl sayıldı?', nas) })}${ucSatir(...S)}${mrSeg('mrHisse', L.map((k) => [k, MR_HA[k][0]]), d, 'Dönem')}
    <div class="mr-w"><div class="mr-k" role="img" aria-label="100 hisseden ${g} tanesi PPF'yi geçti, ${a} tanesi kazandırdı ama geçemedi, ${z} tanesi zarar ettirdi">${kare}</div><div class="mr-wl"><small>100 hisseden</small>${satir('g', g, "PPF'yi geçti")}${satir('a', a, 'kazandırdı ama geçemedi')}${satir('', z, 'zarar ettirdi')}</div></div>
    ${mrCb([['PPF', X.ppf, KY_RENK.ppf], ['BIST100', X.xu, 'var(--txt)'], ...(X.buy === null ? [] : [['En büyük 30', X.buy, 'var(--yan)']]), ['Ortadaki hisse', X.med, 'var(--mut)']], mrYs)}
    ${Y.length > 5 ? `<h4 class="ks-h">Yıl yıl PPF'yi geçenler <small>hisselerin yüzdesi</small></h4>${mrYilCubuk(Y)}<div class="note" style="margin-top:9px">${en[0]}'${sayiEk(en[0], 'de')} ${mrYz(en[2])}, ${ez[0]}'${sayiEk(ez[0], 'de')} ${mrYz(ez[2])}. Hangi hisse sorusundan önce hangi yıl sorusu gelir.${Y[Y.length - 1][0] === bu ? mrBugune(H.t) : ''}</div>` : ''}</div>`;
}

/* ---------- 5) maaşın gerçekten arttı mı? ---------- */
function mrMaasOku() { const o = store.get('maas', null), s = (x) => (typeof x === 'number' && isFinite(x) && x > 0 ? x : null), v = o && typeof o === 'object' ? o : {}; return { e: s(v.e), s: s(v.s), ay: typeof v.ay === 'string' && /^\d{4}-\d{2}$/.test(v.ay) ? v.ay : '' }; }
const mrMaasTam = (M) => M.e && M.s && M.ay && KIYAS && KIYAS.ay.includes(M.ay);
let MR_MU = 'altin';
function mrMaasHesap(e, ay, s) { // eski maaş o ayın, yeni maaş bugünün fiyatlarıyla
  const i = KIYAS.ay.indexOf(ay), T = mrBirim('tufe'), A = mrFiyat('altin'), U = mrFiyat('usd'), E = mrFiyat('ev'); if (i < 0 || !T || !A || !U) return null; const enf = T.son / T.v[i], c = (x, y) => (y / x - 1) * 100, sat = (ad, x, y, yaz) => [ad, yaz(x), yaz(y), c(x, y)];
  const L = [sat('Gram altın', e / A.v[i], s / A.son, (v) => `${nf(1).format(v)} gr`), sat('Dolar', e / U.v[i], s / U.son, (v) => `${num(v)} $`)]; if (E && E.v[i] > 0) L.push(sat(`Ev, ${mrEvAd()}`, e / (E.v[i] / 100), s / (E.son / 100), (v) => `${nf(2).format(v)} m²`));
  return { tl: c(e, s), enf: (enf - 1) * 100, es: e * enf, reel: (s / e / enf - 1) * 100, L, ay: KIYAS.ay[T.i] };
}
function mrMaasSonuc(M) {
  if (!mrMaasTam(M)) return '';
  const R = mrMaasHesap(M.e, M.ay, M.s); if (!R) return ''; const z = thZam(), g = R.reel >= 0, yakin = Math.abs(R.reel) < 1;
  return `<div class="mr-ms"><small>${hnAyAd(M.ay)}'${sayiEk(M.ay.slice(0, 4), 'den')} bugüne alım gücün</small><b class="${yakin ? '' : g ? 'up' : 'dn'}">${rpY(R.reel, 0)}</b><p>${mrIkisi('Maaşın TL olarak', R.tl, 'fiyatlar', R.enf, 'arttı', 'azaldı')}. ${yakin ? 'Başa baş.' : `Enflasyon kadar artsaydı bugün ${kyTL(R.es)} olurdu: ${kyTL(Math.abs(M.s - R.es))} ${g ? 'fazlası var' : 'eksik'}.`}</p></div>
    <div class="mr-mt h"><span></span><span>o zaman</span><span>şimdi</span><span></span></div>${R.L.map(([ad, x, y, f]) => `<div class="mr-mt"><span>${ad}</span><span>${x}</span><span>${y}</span><b class="${Math.abs(f) < 0.5 ? '' : kySinif(f)}">${rpY(f, 0)}</b></div>`).join('')}
    ${z ? `<div class="note" style="margin-top:10px">Memursan: ${AYLAR[Number(z.h.slice(5)) - 1].toLocaleLowerCase('tr')} zammı beklentisi ${thY(z.o)}. Gelirse maaşın yaklaşık ${kyTL(M.s * (1 + z.o / 100))} olur, ${nf(1).format(M.s * (1 + z.o / 100) / mrFiyat('altin').son)} gram altın.</div>` : ''}<div class="note" style="margin-top:6px">Enflasyon ${hnAyAd(R.ay)} sonuna kadar.</div>`;
}
const thZam = () => { const O = typeof THV === 'function' ? THV() : null, z = O && O.L.zam && O.L.zam.H && O.L.zam.H[0]; return z && z.h > rpSim() && z.o > 0 ? z : null; };
function mrMaasKart() {
  const M = mrMaasOku(), tam = mrMaasTam(M), son = KIYAS.ay[KIYAS.ay.length - 1], gir = (k, et, ph) => `<label class="f ky-f">${et}<input class="in" inputmode="numeric" data-mrm="${k}" value="${M[k] ? nf(0).format(M[k]) : ''}" placeholder="${ph}" aria-label="${et}"></label>`;
  const form = `<div class="ky-sengir"><label class="f ky-f" style="grid-column:1/-1">Hangi ayla karşılaştıralım?<input class="in" type="month" min="2010-01" max="${son}" data-mrm="ay" value="${M.ay}" aria-label="Hangi ayla karşılaştıralım?"></label>${gir('e', 'O ayki maaşın (TL)', 'eline geçen')}${gir('s', 'Şimdiki maaşın (TL)', 'eline geçen')}</div><div class="note" style="margin-top:8px">Rakamlar yalnız bu telefonda durur; yedeğe, buluta ya da başka bir yere gitmez.</div>${M.e || M.s || M.ay ? '<button class="lnk" data-act="mrMaasSil">Bilgileri sil</button>' : ''}`;
  const nas = '<p>Eski maaşın o ayın sonundaki fiyatlarla, şimdiki maaşın bugünkü fiyatlarla altına, dolara ve eve çevrilir. Alım gücü resmî enflasyonla (TÜİK) hesaplanır; senin harcamaların farklıysa senin enflasyonun da farklıdır.</p><p>Eline geçen net tutarı yaz. İkramiye ve ek ödeme varsa iki tarafta da aynı biçimde say.</p>';
  return `<div class="card" id="maas">${kb('Maaşın gerçekten arttı mı?', { i: bi('mr_maas', 'Nasıl hesaplandı?', nas) })}<div id="mrMaasSonuc">${tam ? mrMaasSonuc(M) : '<p class="small sub" style="margin:-2px 0 14px">Bir ay seç, o ayki ve şimdiki maaşını yaz: aradaki zam altına, dolara, eve ve market sepetine göre gerçekten zam mı, gör.</p>'}</div>
    ${tam ? `<details class="nb-dn" data-kat="mrmaas"${ACIK.mrmaas ? ' open' : ''}><summary>Rakamları değiştir</summary><div>${form}</div></details>` : form}</div>`;
}
function mrAsgSeri(u) { // ay sonları; son nokta bugün. { t, v, H: [[ay, değer]], son, yeni: [ay, değer] | null }
  const B = mrBirim(u); if (!B) return null; const H = KIYAS.ay.map((a, i) => [a, B.v[i] > 0 ? mrAsgari(a) / B.v[i] : null]).filter((x) => x[1] !== null), s = mrAy(), son = mrAsgari(s) / B.son, y = MR_ASG.find((x) => x[0] > s), bu = B.bu || s > H[H.length - 1][0];
  return { H, son, bu, g: B.bu ? D.dataDate : bugunIso(), yeni: y ? [y[0], y[1], y[1] / B.son] : null };
}
const MR_AU = { altin: ['Altınla', (v) => `${virgul(v, 1)} gram`, (v) => virgul(v, 1)], usd: ['Dolarla', (v) => `${num(v)} $`, (v) => num(v)], tufe: ['Alım gücü', (v) => `${num(v)} TL`, (v) => `${num(v / 1000)} bin`] };
function mrAsgariKart() {
  const u = MR_MU, Q = mrAsgSeri(u), G = mrAsgSeri('altin'), E = mrAsgSeri('tufe'); if (!Q || !G || !E) return ''; const [, yaz, ks] = MR_AU[u], t = Q.H.map((x) => mrAyGun(x[0])), v = Q.H.map((x) => x[1]); if (Q.bu) { t.push(grGun(Q.g)); v.push(Q.son); }
  const mx = Q.H.reduce((p, x) => (x[1] > p[1] ? x : p)), s = mrAy(), bas = MR_ASG.filter((x) => x[0] <= s).pop()[0], ib = KIYAS.ay.indexOf(rpEk(bas, -1)), T = mrBirim('tufe'), er = ib >= 0 && KIYAS.ay[T.i] >= bas ? (1 - T.v[ib] / T.son) * 100 : null, ayA = (a) => AYLAR[Number(a.slice(5)) - 1].toLocaleLowerCase('tr');
  const ne = `Net asgari ücret bugün ${yaz(Q.son)} ediyor.${Q.yeni ? ` ${buyukHarf(ayA(Q.yeni[0]))}ta ${kyTL(Q.yeni[1])} olunca ${u === 'tufe' ? 'alım gücü de o kadar olur' : `bugünkü fiyatla ${yaz(Q.yeni[2])} eder`}.`.replace('Temmuzta', 'Temmuzda') : ''} En yükseği ${hnAyAd(mx[0])}: ${yaz(mx[1])}.`;
  const neden = er !== null && er >= 1 ? `Zam yılda bir gelir, fiyatlar her ay artar. ${hnAyAd(bas)} zammının alım gücü ${ayA(KIYAS.ay[T.i])} sonuna kadar ${mrYz(er)} eridi.` : 'Zam yılda bir gelir, fiyatlar her ay artar; bu yüzden çizgi testere gibi iner çıkar.';
  const oku = (i) => `<span>${Q.bu && i === t.length - 1 ? 'Bugün' : kyAy(Q.H[i][0])}</span><b>${yaz(v[i])}</b><span>${kyTL(mrAsgari(i < Q.H.length ? Q.H[i][0] : s))}</span>`;
  return `<div class="card" id="asgari">${kb('Asgari ücret kaç gram altın?', { i: bi('mr_asg', 'Nasıl okunur?', '<p>Örnek olarak herkesin bildiği ücret alındı. Rakam net asgari ücrettir; 2022 öncesinde bekâr bir işçinin asgari geçim indirimi dahildir. Kaynak: Çalışma ve Sosyal Güvenlik Bakanlığı.</p><p>Çizginin dik çıktığı aylar zam ayları. Zamdan sonraki iniş, fiyatların ücreti yakalamasıdır.</p>') })}${ucSatir(ne, neden, 'Zammın yüzdesine değil, maaşının kaç gram altın, kaç dolar ve kaç sepet ettiğine bak. Yüzde büyük görünürken alım gücü aynı kalabilir.')}${mrSeg('mrMaasU', Object.entries(MR_AU).map(([k, x]) => [k, x[0]]), u, 'Ölçü')}
    <div class="mr-gr">${grCiz('mrasg', { t, S: [{ v, renk: u === 'altin' ? KY_RENK.altin : u === 'usd' ? KY_RENK.usd : 'var(--txt)', w: 2 }], y: ks, x: mrXe(t, 4), oku, etiket: `Net asgari ücret, ${MR_AU[u][0].toLocaleLowerCase('tr')}, 2010'dan beri` })}</div></div>`;
}

/* ---------- 6) herkesin parası nereye gidiyor? ---------- */
let MR_PD = null;
const mrMl = (x, d = 1) => (Math.abs(x) < 0.95 ? `${num(Math.abs(x) * 1000)} milyon dolar` : `${nf(d).format(Math.abs(x)).replace(/,0$/, '')} milyar dolar`), MR_PA = { h: ['Son hafta', 'son hafta'], a: ['4 hafta', 'son 4 haftada'], get yb() { return mrBuYil(mrPa().t); }, y1: ['1 yıl', 'son 1 yılda'] };
function mrAkis(d) { // milyar dolar: kişi altın, kişi dolar, kişi euro ve öbürleri, şirket altın, şirket döviz
  const P = mrPa(), n = { h: 1, a: 4, y1: 52 }[d]; if (d === 'yb') { const x = P.yil.find((y) => y[0] === Number(P.t.slice(0, 4))); return x ? { ka: x[1], kd: x[2], ke: x[3], sa: x[4], sd: x[5] } : null; }
  return Object.fromEntries(['ka', 'kd', 'ke', 'sa', 'sd'].map((k) => [k, P.akis[k].slice(-n).reduce((t, x) => t + x, 0) / 1000]));
}
const mrAl = (x, ne) => (Math.abs(x) < 0.02 ? `${ne} hesabını değiştirmedi` : `${mrMl(x)}lık ${ne} ${x > 0 ? 'aldı' : 'bozdurdu'}`), mrPd = () => MR_PD || (mrPa() && Number(mrPa().t.slice(5, 7)) <= 3 ? 'y1' : 'yb');
const mrPay = (S) => { const T = S.ktl + (S.kau + S.kdv) * S.kur, a = Math.round(S.kau * S.kur / T * 100), d = Math.round(S.kdv * S.kur / T * 100); return [100 - a - d, a, d]; }; // kişilerin banka hesabı: TL, altın, döviz (%)
function mrHalkSoz(d) {
  const P = mrPa(), S = P.stok, F = mrAkis(d), kdv = F.kd + F.ke, dn = MR_PA[d][1], Y = P.yil.slice().sort((p, q) => q[1] - p[1]).slice(0, 3).sort((p, q) => p[0] - q[0]), Z = typeof DZ === 'function' ? DZ() : null;
  const bir = Math.abs(F.ka) >= 0.02 && Math.abs(kdv) >= 0.02 && (F.ka > 0) === (kdv > 0), ne = `${buyukHarf(dn)} kişiler ${bir ? `${mrMl(F.ka)}lık altın ve ${mrAl(kdv, 'döviz')}` : `${mrAl(F.ka, 'altın')}, ${mrAl(kdv, 'döviz')}`}. Şirketler ${mrAl(F.sd, 'döviz')}.`;
  const neden = `Halk bankada ${S.kau > S.kdv ? 'artık dövizden çok altın' : 'altından çok döviz'} tutuyor: ${S.kau > S.kdv ? `${mrMl(S.kau, 0)}lık altına karşı ${mrMl(S.kdv, 0)}lık döviz` : `${mrMl(S.kdv, 0)}lık dövize karşı ${mrMl(S.kau, 0)}lık altın`}. En çok altın alınan yıllar ${Y.map((x) => x[0]).join(', ').replace(/, (\d+)$/, ' ve $1')}. ${F.sd < -0.2 ? 'Şirketler TL’ye ihtiyaç duyunca ya da TL faizi cazipken döviz bozdurur.' : 'Şirketler dövizi borç ödemek, mal almak ya da kura karşı korunmak için alır.'}`;
  const rz = Z ? ` Rezerv şu an ${{ er: 'eriyor', art: 'artıyor', yat: 'yerinde' }[Z.hal]}.` : '';
  return [ne, neden, F.sd > 0.2 ? `Şirketlerin döviz talebi doları yukarı iter ya da Merkez Bankası'nın rezervinden karşılanır.${rz}` : F.sd < -0.2 ? `Şirketler döviz satınca kurdaki baskı azalır, Merkez Bankası rezerv biriktirebilir.${rz}` : 'Şirketlerin döviz talebi zayıf; bu, kurun sakin kalmasına yardım eder.'];
}
function mrHalkKart() {
  const P = mrPa(); if (!P) return ''; const erken = Number(P.t.slice(5, 7)) <= 3, L = ['h', 'a', erken ? 'y1' : 'yb'], d = L.includes(mrPd()) ? mrPd() : L[2], F = mrAkis(d), S = P.stok, O = P.once, [tl_, au, dv] = mrPay(S), po = O ? mrPay(O) : null, yil = P.yil.slice(-10), mn = d !== 'yb' && d !== 'y1', KS = [['Altın', F.ka, KY_RENK.altin], ['Dolar', F.kd, KY_RENK.usd], ['Euro ve öbürleri', F.ke, 'var(--yan)']], SS = [['Altın', F.sa, KY_RENK.altin], ['Döviz', F.sd, KY_RENK.usd]], yaz = (v) => { const x = mn ? Math.round(v * 1000) : Math.round(v * 10) / 10; return `${x === 0 ? '' : x > 0 ? '+' : '−'}${nf(mn ? 0 : 1).format(Math.abs(x))}`; }, bir = mn ? 'milyon dolar' : 'milyar dolar';
  const pc = (c, p, ad, alt, on) => `<div class="${c}"><b>${mrYz(p)}</b><span>${ad}<small>${alt}${on === null ? '' : `, bir yıl önce ${mrYz(on)}`}</small></span></div>`;
  const nas = '<p>Merkez Bankası bankalardaki bütün hesapları her perşembe açıklar. <b>Kişiler</b> bireysel müşteriler, <b>şirketler</b> tüzel müşterilerdir. Altın, bankadaki altın hesabıdır; evdeki altın ve altın fonu sayılmaz.</p><p><b>Alım ve bozdurma:</b> kurun ve altın fiyatının değişmesi çıkarılmıştır, yalnız gerçek giriş çıkış kalır. Milyar dolar.</p><p>PPF, hisse ve nakit burada yok. Kimin neden aldığını söylemez.</p>';
  return `<div class="card" id="halk">${kb('Herkesin parası nereye gidiyor?', { i: bi('mr_halk', 'Bu veri ne?', nas) })}${ucSatir(...mrHalkSoz(d))}${mrSeg('mrHalk', L.map((k) => [k, MR_PA[k][0]]), d, 'Dönem')}
    <h4 class="ks-h">Kişiler <small>net alım, ${bir}</small></h4>${mrCb(KS, yaz, false, KS.concat(SS))}<h4 class="ks-h">Şirketler <small>net alım, ${bir}</small></h4>${mrCb(SS, yaz, false, KS.concat(SS))}
    <h4 class="ks-h">Kişilerin bankadaki parası</h4><div class="mr-p" role="img" aria-label="TL yüzde ${tl_}, altın yüzde ${au}, döviz yüzde ${dv}"><i style="flex:${tl_};background:${KY_RENK.ppf}"></i><i style="flex:${au};background:${KY_RENK.altin}"></i><i style="flex:${dv};background:${KY_RENK.usd}"></i></div>
    <div class="mr-pl">${pc('t', tl_, 'TL mevduat', `${nf(1).format(S.ktl / 1000)} trilyon TL`, po && po[0])}${pc('a', au, 'Altın hesabı', mrMl(S.kau, 0), po && po[1])}${pc('d', dv, 'Döviz', mrMl(S.kdv, 0), po && po[2])}</div><div class="note">Merkez Bankası verisi, ${gunEk(P.t, 'de')} biten haftaya kadar.</div>
    <details class="nb-dn" data-kat="mrhalk"${ACIK.mrhalk ? ' open' : ''}><summary>Yıl yıl</summary><div>${mrIsi(yil.map((x) => x[0]), [['Kişiler, altın', yil.map((x) => x[1])], ['Kişiler, döviz', yil.map((x) => x[2] + x[3])], ['Şirketler, döviz', yil.map((x) => x[5])]], 20)}<div class="note" style="margin-top:8px">Net alım, milyar dolar. Eksi: bozdurdu.</div></div></details></div>`;
}
function mrBorcSoz() {
  const B = mrPa().borc, s = B.son, o = B.once, a = o ? (s.top / o.top - 1) * 100 : null, t = o ? (s.tkp / o.tkp - 1) * 100 : null, art = o && s.ok > o.ok + 0.2, az = o && s.ok < o.ok - 0.2;
  return [`Her 100 liralık kart borcunun ${virgul(s.ok, 1)} lirası ödenmiyor.${o ? ` Bir yıl önce ${virgul(o.ok, 1)} liraydı.` : ''}`, o ? `${mrIkisi('Kişilerin kart ve kredi borcu bir yılda', a, 'ödenmeyen kısmı', t, 'arttı', 'azaldı')}.${art ? ' Ödenmeyen kısım borcun kendisinden hızlı büyüyor.' : az ? ' Ödenmeyen kısım borçtan yavaş büyüyor.' : ''}` : '',
    `${art ? 'Ödenmeyen borç artınca bankalar kredi verirken seçici davranır, harcama yavaşlar; bu da şirket kârlarına ve banka hisselerine yansır. ' : 'Bankaların ve harcamanın nabzı burada görülür. '}Kart borcun varsa önce onu kapat: faizi vergileriyle PPF'nin kazandırdığından yüksektir.`];
}
function mrBorcKart() {
  const P = mrPa(); if (!P) return ''; const B = P.borc, s = B.son, o = B.once, n = B.ok.length, g1 = grGun(P.t), t = B.ok.map((_, i) => g1 - (n - 1 - i) * 7), oku = (i) => `<span>${grTarih(grIso(t[i]))}</span><b>%${virgul(B.ok[i], 1)}</b><span>kart; ihtiyaç kredisi %${virgul(B.oi[i], 1)}</span>`, tr_ = (x) => (x >= 1000 ? `${nf(1).format(x / 1000)} trilyon TL` : `${num(x)} milyar TL`);
  const x = []; for (let q = grIso(t[0]).slice(0, 7); q <= P.t.slice(0, 7); q = rpEk(q, 1)) if (['01', '07'].includes(q.slice(5)) && grGun(`${q}-01`) >= t[0]) x.push([grGun(`${q}-01`), `${AY3[Number(q.slice(5)) - 1]}${q.slice(5) === '01' ? ` ${q.slice(0, 4)}` : ''}`]);
  const nas = '<p>Borcunu 90 günden uzun süre ödemeyenin kalan borcu «takipteki» sayılır. Oran, takipteki borcun toplam borca bölünmesidir; Merkez Bankası her hafta açıklar.</p><p>Bankaların sattığı ya da sildiği borçlar bu rakamdan çıkar, bu yüzden gerçek oran biraz daha yüksektir.</p>';
  return `<div class="card" id="borc">${kb('Borçlar ödeniyor mu?', { i: bi('mr_borc', 'Bu oran ne?', nas), sag: kisaTarih(P.t) })}${ucSatir(...mrBorcSoz())}
    ${grCiz('mrborc', { t, S: [{ v: B.ok, renk: 'var(--amber)', w: 2.2 }, { v: B.oi, renk: 'var(--yan)', w: 1.9 }], y: (v) => `%${virgul(v, 1)}`, x, oku, etiket: 'Ödenmeyen kart ve ihtiyaç kredisi borcunun oranı' })}<div class="leje gr-lej"><span><i style="border-color:var(--amber)"></i>Kredi kartı %${virgul(s.ok, 1)}</span><span><i style="border-color:var(--yan)"></i>İhtiyaç kredisi %${virgul(s.oi, 1)}</span></div>
    <div style="margin-top:12px">${bks('Kart ve kredi borcu', tr_(s.top), '', o ? `bir yıl önce ${tr_(o.top)}` : '')}${bks('Bunun kredi kartı', tr_(s.kart), '', o ? `bir yıl önce ${tr_(o.kart)}` : '')}${bks('Ek hesap (KMH)', tr_(s.kmh), '', o ? `bir yıl önce ${tr_(o.kmh)}` : '')}${bks('Ödenmeyen, takipte', tr_(s.tkp), '', o ? `bir yıl önce ${tr_(o.tkp)}` : '')}</div></div>`;
}

/* ---------- Günün merceği: Bugün'de günde tek satır. Önce bu hafta yeni gelen ya da sert oynayan, yoksa en uzun süredir gösterilmeyen ---------- */
const mrLiraKisa = (a, d) => { // [cümle, neden, ne değişir, bağlantı, hazırlık]
  const X = mrAyrim(a, mrTaban(d)); if (!X) return null; const S = mrLiraSoz(a, X, mrDonem(d)[1]), ad = a === 'ev' ? `${mrEvAd()} evi` : MR_BS[a][0], zit = (X.tl > 0.5) !== (X.us > 0.5) || Math.abs(X.us) < 0.5;
  const c = !zit && a === 'altin' && X.pay >= 40 && X.kur > 0.5 ? `${ad} ${mrDonem(d)[1]} ${mrOldu(X.tl)}; artışın ${mrPayi(X.pay)} liranın düşüşünden.` : `${ad} ${mrDonem(d)[1]} ${mrOldu(X.tl)}${zit ? ` ama ${a === 'altin' ? 'altının kendisi dolarla' : 'dolarla bakınca'} ${mrOldu(X.us)}` : `; dolarla bakınca ${X.us >= 300 ? mrOldu(X.us) : `${X.us > 0 ? 'artış' : 'düşüş'} ${mrYo(X.us)}`}`}.`;
  return [c, `Aynı sürede dolar ${mrOldu(X.kur, 'yükseldi')}. ${S[1]}`, /düşüşünden\.$/.test(c) ? S[3] : S[2], '#mercek/lira', () => { MR_BA = a; MR_BD = d; }];
};
const mrOranKisa = (a, u) => { const R = mrOran(a, u); if (!R) return null; const S = mrOranSoz(a, u, R), br = MR_BR[`${a}|${u}`]; return [`${a === 'ev' ? `${mrEvDe()} 100 m² ev` : 'BIST100'} bugün ${br(R.son)}; 2010'dan beri ortalaması ${br(R.ort).replace(/ gram altın| dolar/, '')}.`, S[1], S[2], '#mercek/oran', () => mrOranSec(a, u)]; };
const mrDunyaKisa = (d, f) => { const W = mrDu(), x = W && W.don[d]; return x ? [`${mrIkisi(`Borsamız ${MR_DA[d][1]} dolarla`, x[1], 'gelişen ülkeler', x[2])}.`, `${mrHukum(x[1], x[2], Number(d) >= 3)[1]} ${mrDunyaSoz(d)[1]}`, mrDunyaSoz(d)[2], '#mercek/dunya', f] : null; };
const mrTaze = (t) => { const b = bugunIso(); return !!t && t <= b && (parseIso(b) - parseIso(t)) / 864e5 <= 3; }; // son üç günde mi geldi?
const mrHafta = () => { const W = mrDu(), n = W ? W.b.length : 0; return n > 1 && Math.abs(W.h1 || 0) >= 4 ? sonCuma(W.t) : ''; }; // borsanın dolarla %4'ten çok oynadığı hafta
function mrHaftaKisa() {
  const W = mrDu(), n = W.b.length, f = (k) => (W[k][n - 1] / W[k][n - 2] - 1) * 100, b = f('b'), e = f('e'), H = mrHukum(b, e, false, 2), Y = D.nabiz && D.nabiz.yab, S = W.sert;
  return [`${mrIkisi('Borsamız son haftada dolarla', b, 'gelişen ülkeler', e)}.`, `${H[1]}${b < 0 && S && S.n >= 3 ? ` Son bir yılda böyle düştüğümüz ${S.n} haftanın ${S.ile} tanesinde onlar da düştü.` : ''}${Y && Math.abs(Y.d4) >= 50 ? ` Yabancı son 4 haftada net ${num(Math.abs(Y.d4))} milyon dolarlık hisse ${Y.d4 > 0 ? 'aldı' : 'sattı'}.` : ''}`, mrDunyaBen(H[0], b), '#mercek/dunya'];
}
const MR_G = [ // [anahtar, tazelik günü, içerik]; veri yoksa null
  ['lira', () => '', () => mrLiraKisa('altin', 'yb')],
  ['hisse', () => '', () => { const H = mrHi(); if (!H) return null; const d = H.d[mrHd()] ? mrHd() : 'y1', X = H.d[d], S = mrHisseSoz(d); return [`${X.n} hisseden ${X.gec / X.n < 0.35 ? 'yalnız ' : ''}${mrSayi(X.gec, 'si')} ${MR_HA[d][1]} PPF'yi geçti.`, `Ortadaki hisse ${mrOldu(X.med, 'kazandırdı', 'kaybettirdi')}, BIST100 ${mrOldu(X.xu, 'yükseldi')}. ${S[1]}`, S[2], '#mercek/kachisse']; }],
  ['evaltin', () => '', () => mrOranKisa('ev', 'altin')],
  ['dunya', mrHafta, () => (mrTaze(mrHafta()) ? mrHaftaKisa() : mrDunyaKisa(mrDd()))],
  ['maas', () => { const b = bugunIso(); return ['01', '07'].includes(b.slice(5, 7)) && Number(b.slice(8)) <= 10 ? `${b.slice(0, 7)}-01` : ''; }, () => {
    const Q = mrAsgSeri('altin'), U = mrAsgSeri('usd'), o = Q && Q.H.find((x) => x[0] === '2016-01'), ou = U && U.H.find((x) => x[0] === '2016-01'); if (!o || !ou) return null; const y = Q.yeni, v = y ? y[2] : Q.son, vu = y ? U.yeni[2] : U.son;
    return [`${y ? 'Yeni asgari ücret' : 'Asgari ücret'} bugünkü fiyatla ${virgul(v, 1)} gram altın; 2016 başında ${virgul(o[1], 1)} gramdı.`, `${v < o[1] ? 'Altın o günden beri ücretten hızlı arttı.' : 'Ücret o günden beri altından hızlı arttı.'} Dolarla bakınca 2016 başında ${num(ou[1])} dolardı, ${y ? 'yenisi' : 'bugün'} ${num(vu)} dolar.`, 'Zammın yüzdesine değil, maaşının kaç gram altın ve kaç sepet ettiğine bak. Kendi maaşını Mercek’te deneyebilirsin.', '#mercek/maas']; }],
  ['halk', () => (mrPa() ? mrPa().at : ''), () => { // yeni hafta gelince o hafta, öbür günler yılın toplamı
    const P = mrPa(); if (!P) return null; const y = mrTaze(P.at), d = y ? 'h' : mrPd(), F = mrAkis(d), T = mrAkis(mrPd()); if (!F || !T) return null; const S = mrHalkSoz(d), kdv = F.kd + F.ke, iki = (x) => `kişiler ${mrAl(x.ka, 'altın')}, şirketler ${mrAl(x.sd, 'döviz')}.`;
    return [`${buyukHarf(MR_PA[d][1])} ${iki(F)}`, `Kişiler ${mrAl(kdv, 'döviz')}. ${y ? `${buyukHarf(MR_PA[mrPd()][1])} toplamda ${iki(T)}` : S[1]}`, S[2], '#mercek/halk', () => { MR_PD = d; }]; }],
  ['borsaaltin', () => '', () => mrOranKisa('bist', 'altin')],
  ['yillar', () => '', () => { const H = mrHi(); if (!H || H.yil.length < 6) return null; const T = H.yil.slice().sort((p, q) => q[2] - p[2]), yb = H.d.yb, bu = yb && !mrErken() ? Math.round(yb.gec / yb.n * 100) : null, i = bu !== null && bu >= 50 ? T[T.length - 1] : T[0], s = T[T.length - 1]; return [`${i[0]}'${sayiEk(i[0], 'de')} hisselerin ${mrPayi(i[2])} PPF'yi geçti, ${bu !== null ? `${mrBuYil(H.t)[1]} ${mrPayi(bu)}` : `${s[0]}'${sayiEk(s[0], 'de')} ${mrPayi(s[2])}`}.`, 'Hisseler tek tek değil, çoğu zaman birlikte yükselir ve düşer. Kötü yılda kazanan hisseyi bulmak çok zordur.', 'Hangi hisse sorusundan önce borsanın yönü gelir. Sistem bu yüzden borsa zayıfken hiç hisse almaz.', '#mercek/kachisse']; }],
  ['evdolar', () => '', () => mrOranKisa('ev', 'usd')],
  ['borc', () => '', () => { const P = mrPa(); if (!P) return null; const s = P.borc.son, o = P.borc.once, S = mrBorcSoz(); return [`Her 100 liralık kart borcunun ${virgul(s.ok, 1)} lirası ödenmiyor${o ? `; bir yıl önce ${virgul(o.ok, 1)} liraydı` : ''}.`, S[1], S[2], '#mercek/borc']; }],
  ['lira5', () => '', () => mrLiraKisa('altin', '5')],
  ['erime', () => '', () => { const T = mrBirim('tufe'), y = `${mrAy().slice(0, 4)}-01`, i = KIYAS.ay.indexOf(rpEk(y, -1)); if (i < 0 || !T || KIYAS.ay[T.i] < rpEk(y, 4)) return null; const e = (1 - T.v[i] / T.son) * 100, a = AYLAR[Number(KIYAS.ay[T.i].slice(5)) - 1].toLocaleLowerCase('tr'); return e >= 1 ? [`Ocakta zamlanan maaş, ${a} sonuna kadar alım gücünün ${mrPayini(e)} kaybetti.`, `Fiyatlar aynı sürede ${mrOldu((T.son / T.v[i] - 1) * 100)}. Zam bir kez gelir, enflasyon her ay işler.`, 'Yılın ikinci yarısında bütçenin sıkışması bundandır. Hemen harcamayacağın parayı PPF’de bekletmek bu erimeyi azaltır.', '#mercek/maas'] : null; }],
  ['borsalira', () => '', () => mrLiraKisa('bist', '5')],
  ['dunya5', () => '', () => mrDunyaKisa('5', () => { MR_DD = '5'; })]
];
const sonCuma = (t) => { const d = parseIso(t); while (d.getDay() !== 5) d.setDate(d.getDate() - 1); return iso(d); };
function mrOranSec(a, u) { MR_A = a; MR_U = u; store.set('mrOran', { a, u }, true); }
function mrGunSec() { // [anahtar, içerik]; aynı gün değişmez
  const b = bugunIso(), S = store.get('mrGun', null) || {}, G = S.g || {}, al = (k) => { const x = MR_G.find((q) => q[0] === k); try { return x ? x[2]() : null; } catch (e) { console.warn('mercek', k, e); return null; } };
  if (S.t === b && S.id) { const c = al(S.id); if (c) return [S.id, c]; }
  const taze = MR_G.filter((q) => { let t = ''; try { t = q[1](); } catch (e) { /* yok say */ } return mrTaze(t) && !(G[q[0]] >= t); }).map((q) => q[0]), sira = taze.concat(MR_G.map((q) => q[0]).filter((k) => !taze.includes(k)).sort((p, q) => (G[p] || '').localeCompare(G[q] || '')));
  for (const k of sira) { const c = al(k); if (c) { store.set('mrGun', { t: b, id: k, g: { ...G, [k]: b } }, true); return [k, c]; } }
  return null;
}
const MR_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.8"/><path d="M15.6 15.6 20.4 20.4M7.4 12.2l2.2-2.4 1.8 1.5 2.3-3"/></svg>';
function mrBugun() { // Bugün: tek satır, dokununca nedeni ve «bunu bilince ne değişir»
  if (!KIYAS || !KIYAS.s || !KIYAS.s.tufe) return ''; const x = mrGunSec(); if (!x) return ''; const [ne, neden, ben, git] = x[1];
  return `<details class="card krz-sd mr-g" id="mercekgun" data-kat="mrgun"${ACIK.mrgun ? ' open' : ''}><summary class="krz-sb">${MR_SVG}<span><small>Günün merceği</small>${ne}</span></summary><div class="krz-si"><div class="uc">${neden ? `<p><b>Neden?</b>${neden}</p>` : ''}<p><b>Bunu bilince ne değişir?</b>${ben}</p></div><a class="kr-git" href="${git}" data-act="mrGit"><span class="small sub">Grafiği ve dökümü</span><small>Mercek</small></a></div></details>`;
}

/* ---------- ekran ---------- */
const MR_LNK = { lira: ['Altın mı, lira mı?', () => { const X = mrAyrim('altin', mrTaban('yb')); return X ? `altın dolarla ${mrYs(X.us)}` : ''; }, () => { MR_BA = 'altin'; }], oran: ['Ev kaç gram altın?', () => { const R = mrOran('ev', 'altin'); return R ? `${num(R.son)} gram, ${mrYer(R.p)[1]}` : ''; }, () => mrOranSec('ev', 'altin')], dunya: ['Bizden mi, dünyadan mı?', () => { const W = mrDu(), x = W && W.don[mrDd()]; return x ? `fark ${Math.abs(Math.round(x[1]) - Math.round(x[2]))} puan` : ''; }], kachisse: ['Hisselerin kaçı kazandırdı?', () => { const H = mrHi(), x = H && (H.d[mrHd()] || H.d.y1); return x ? `${mrSayi(x.n, 'de')} ${x.art}` : ''; }], halk: ['Herkesin parası nerede?', () => (mrPa() ? 'altın, döviz' : '')], maas: ['Maaşın gerçekten arttı mı?', () => 'hesapla'] };
function mrLink(...L) { // öbür ekranlardan Mercek'e tek satırlık bağlantılar
  if (!KIYAS || !KIYAS.s) return ''; return grup(...L.map((k) => { let alt = ''; try { alt = MR_LNK[k][1](); } catch (e) { alt = ''; } return alt ? `<a class="kr-git" href="#mercek/${k}" data-act="mrGit" data-k="${k}"><span class="ct">${MR_LNK[k][0]}</span><small>${alt}</small></a>` : ''; }));
}
const mrKart = (f) => { try { return f(); } catch (e) { console.warn('mercek kartı', e); return ''; } }, mrBos = '<div class="card"><div class="small sub">Bu bölüm yükleniyor. İnternet bağlantın yoksa bağlanınca gelir.</div></div>';
const mrIki = (...F) => () => F.map(mrKart).join('') || mrBos; // veri gelmeden açılan bölüm de yerinde durur, gelince dolar
function ekranMercek() {
  const geri = '<a class="iconbtn" href="#bugun" data-act="geri" aria-label="Geri dön"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5 8 12l6.5 6.5"/></svg></a>', bas = head('Mercek', 'Aynı rakama başka gözle bak', geri);
  if (!KIYAS || !KIYAS.s || !KIYAS.s.tufe) return `${bas}<div class="card"><div class="small sub">Aylık veriler yükleniyor. İnternet bağlantın yoksa bağlanınca gelir.</div></div>`;
  return `${bas}${sekmeli('mercek', 'Mercek bölümleri', [['deger', 'Değer', true, mrIki(mrOranKart, mrLiraKart)], ['borsa', 'Borsa', true, mrIki(mrDunyaKart, mrHisseKart)], ['maas', 'Maaş', true, mrIki(mrMaasKart, mrAsgariKart)], ['para', 'Para', true, mrIki(mrHalkKart, mrBorcKart)]], 'deger')}<div class="note ky-alt-not">Bilgi verir, al sat kuralına girmez. Geçmişi ve bugünü anlatır, yatırım tavsiyesi değildir.</div>`;
}
SEK_YER.mercek = { deger: ['deger'], oran: ['deger', 1], lira: ['deger', 1], borsa: ['borsa'], dunya: ['borsa', 1], kachisse: ['borsa', 1], maas: ['maas'], asgari: ['maas', 1], para: ['para'], halk: ['para'], borc: ['para', 1] };
EKRAN.mercek = ekranMercek;
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-act^="mr"]'); if (!b) return; const v = b.dataset.v;
  switch (b.dataset.act) {
    case 'mrOran': mrOranSec(b.dataset.a, b.dataset.u); break;
    case 'mrLira': MR_BA = v; store.set('mrLira', v, true); break;
    case 'mrDonem': MR_BD = v; break;
    case 'mrDunya': MR_DD = v; break;
    case 'mrHisse': MR_HD = v; break;
    case 'mrMaasU': MR_MU = v; break;
    case 'mrHalk': MR_PD = v; break;
    case 'mrMaasSil': store.set('maas', null, true); toast('Silindi'); break;
    case 'mrGit': { const k = b.dataset.k, f = k ? MR_LNK[k][2] : (() => { const x = mrGunSec(); return x && x[1][4]; })(); if (f) f(); return; } // bağlantı kendi açılır; yalnız doğru seçim hazırlanır
    default: return;
  }
  ciz();
});
document.addEventListener('input', (e) => {
  const el = e.target; if (!el || !el.matches || !el.matches('[data-mrm]')) return; const k = el.dataset.mrm, o = store.get('maas', null) || {}, once = mrMaasTam(mrMaasOku());
  if (k === 'ay') o.ay = el.value || ''; else { const n = el.value.trim() === '' ? null : kyTLOku(el.value); if (n !== null && (!isFinite(n) || n < 0 || n > 1e9)) { el.setAttribute('aria-invalid', 'true'); return; } el.removeAttribute('aria-invalid'); o[k] = n; }
  store.set('maas', o, true); const M = mrMaasOku(), h = document.getElementById('mrMaasSonuc'); if (h && (mrMaasTam(M) || once)) h.innerHTML = mrMaasTam(M) ? mrMaasSonuc(M) : '<p class="small sub" style="margin:-2px 0 14px">Üç kutuyu da doldurunca sonuç burada çıkar.</p>';
});
if (/^#mercek/.test(location.hash) && window.BM_CIZ) window.BM_CIZ();
