/* Kıyas'ın geçmişten okuyan kartları: yıl yıl kim kazandı (Getiri), kim kimi korur (Risk), kriz provası (Senaryo), ev için koşullar (Evim).
   Hepsi kiyas.json ve kiyas_uzun.js'ten telefonda hesaplanır; tanımlar hesaptan önce yazıldı (EK 34). Yalnız gösterir, kararı değiştirmez. kiyas.js ve nabiz_ek.js'ten sonra yüklenir. */
'use strict';

const GC_KISA = { bist: 'Borsa', altin: 'Altın', usd: 'Dolar', ppf: 'PPF', ist: 'Konut', tr: 'Konut' };
let GC_B = null; // aynı veriyle bir kez hesaplanır
function gcSeri(C) { // aylık tek seri: 2000-08'den (konutta 2010-01'den) son veri ayına
  if (GC_B && GC_B.K === C.K && GC_B.iT === C.iT) return GC_B;
  const uz = kyUzunDizi(C, 'tufe'), ay = uz ? kyUzunAy(C) : C.K.ay.slice(0, C.iT + 1), kay = ay.length - (C.iT + 1), S = {};
  ['bist', 'altin', 'usd', 'ppf', 'ist', 'tr', 'tufe'].forEach((k) => { if (!C.K.s[k]) return; const u = k === 'ist' || k === 'tr' ? null : kyUzunDizi(C, k); S[k] = u || Array(kay).fill(null).concat(C.K.s[k].slice(0, C.iT + 1)); });
  return (GC_B = { K: C.K, iT: C.iT, ay, S, n: ay.length - 1 });
}
const gcReel = (B, k, a, b) => { const s = B.S[k], f = B.S.tufe; return s && s[a] > 0 && s[b] > 0 ? (s[b] / s[a] / (f[b] / f[a]) - 1) * 100 : null; };
const gcNom = (B, k, a, b) => { const s = B.S[k]; return s && s[a] > 0 && s[b] > 0 ? (s[b] / s[a] - 1) * 100 : null; };
const gcRejim = (B, i) => { const p = B.S.ppf, f = B.S.tufe; return i >= 12 && p && p[i - 12] > 0 && f[i - 12] > 0 ? (p[i] / p[i - 12] > f[i] / f[i - 12] ? 'arti' : 'eksi') : null; }; // PPF'nin 12 ayı enflasyonu geçti mi?
const gcOrta = (a) => { const s = a.slice().sort((p, q) => p - q), n = s.length; return !n ? null : n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
const gcV = (C) => ['bist', 'altin', 'usd', 'ppf', KY.hedef].filter((k) => C.mevcut.includes(k));
const gcIsaret = (x) => (x === null ? '–' : `${x > 0.5 ? '+' : x < -0.5 ? '−' : ''}${Math.round(Math.abs(x))}`);
const GC_CUM = { bist: 'BIST100', altin: 'altın', usd: 'dolar', ppf: 'PPF', ist: 'İstanbul konut', tr: 'Türkiye konut' }; // cümle içinde
const gcTint = (k, o = 30) => `background:color-mix(in srgb,${KY_RENK[k]} ${o}%,transparent)`;

/* ---------- yıl yıl kim kazandı? ---------- */
function gcYillar(C) { // [{ y, son, L: [[varlık, %]] }] en yenisi önce
  const B = gcSeri(C), reel = KY.gorunum !== 'nominal', V = gcV(C), O = [];
  for (let y = Number(B.ay[B.n].slice(0, 4)); y >= 2001; y--) {
    const a = B.ay.indexOf(`${y - 1}-12`), b0 = B.ay.indexOf(`${y}-12`), b = b0 < 0 ? B.n : b0; if (a < 0 || b <= a) continue;
    const L = V.map((k) => [k, (reel ? gcReel : gcNom)(B, k, a, b)]).filter((x) => x[1] !== null).sort((p, q) => q[1] - p[1]); if (L.length) O.push({ y, son: b0 < 0 ? B.ay[b] : null, L, enf: (B.S.tufe[b] / B.S.tufe[a] - 1) * 100 });
  }
  return O;
}
function gcYilKart(C) {
  const Y = gcYillar(C); if (Y.length < 5) return ''; const reel = KY.gorunum !== 'nominal', T = {}, tam = Y.filter((q) => !q.son);
  tam.forEach((q) => { T[q.L[0][0]] = (T[q.L[0][0]] || 0) + 1; }); const S = Object.entries(T).sort((a, b) => b[1] - a[1]), ez = {}; tam.forEach((q) => { const k = q.L[q.L.length - 1][0]; ez[k] = (ez[k] || 0) + 1; });
  const satir = (q) => `<button class="yy" ${kt('yy_' + q.y, `${q.y}${q.son ? ` (${kyAy(q.son)} sonuna kadar)` : ''}`, `${q.L.map(([k, v]) => bks(KY_AD[k], kyD(v), kySinif(v))).join('')}${bks('Enflasyon', kyD(q.enf))}<div class="yol-k">${reel ? 'Enflasyondan arındırılmış: artı, alım gücü arttı demektir.' : 'TL olarak artış. Enflasyonun altında kalan, alım gücü kaybetmiştir.'} Masraf, vergi ve kira yok.</div>`)}><b>${String(q.y)}${q.son ? '*' : ''}</b>${q.L.map(([k, v]) => `<span style="${gcTint(k)}"><small>${GC_KISA[k]}</small>${gcIsaret(v)}</span>`).join('')}</button>`;
  const nas = `<p>Her satır bir yıl. Soldaki en çok kazanan, sağdaki en çok geride kalan. Sayı, yıl sonundan yıl sonuna ${reel ? 'alım gücündeki' : 'TL olarak'} değişim, yüzde.</p><p>Renk varlığı gösterir: aynı rengin yeri yıldan yıla çok değişiyorsa, geçen yılın kazananına bakıp seçmek işe yaramıyor demektir.</p><p>2010 öncesinin PPF getirisi tahmindir. Konutun resmî verisi 2010'da başladığı için 2011'den beri var. Masraf, vergi ve kira hesapta yok.</p>`;
  const t2 = tam.filter((q, i) => tam[i + 1] && q.L[0][0] === tam[i + 1].L[0][0]).length, son = Y.find((q) => q.son);
  return `<div class="card" id="yilyil">${kb('Yıl yıl kim kazandı?', { i: kyBi('yilyil', nas.replace(/^<p>|<\/p>$/g, '')), sag: reel ? 'alım gücü, %' : 'TL olarak, %' })}
    <p class="ky-bzo"><b>${tam.length}</b> yılın <b>${S[0][1]}</b> tanesinde ${GC_CUM[S[0][0]]} birinci oldu. Geçen yılın birincisi ertesi yıl da yalnız ${t2} kez birinci oldu.</p>
    <div class="yy-h"><span></span><span>en iyi</span><span>en kötü</span></div>${Y.slice(0, 10).map(satir).join('')}
    <details class="nb-dn" data-kat="yilyil"${ACIK.yilyil ? ' open' : ''}><summary>Önceki yıllar, ${Y[Y.length - 1].y}'${sayiEk(Y[Y.length - 1].y, 'e')} kadar</summary><div>${Y.slice(10).map(satir).join('')}</div></details>${son ? `<div class="note" style="margin-top:8px">* ${son.y}: ${kyAy(son.son)} sonuna kadar.</div>` : ''}</div>`;
}

/* ---------- kim kimi korur? ---------- */
const GC_N = 20; // «en kötü 20 ay»: her varlık için aynı ölçü; yalnız bugünkü faiz düzenine bakılınca 10
function gcKoruma(C, x, mod = 'hepsi') { // x'in en kötü aylarında diğerleri: { L: [{ k, p, n, m, y:[ilk yarı, son yarı], d }], kendi, ay, N, mod, say }
  const B = gcSeri(C), b0 = B.ay.indexOf('2010-01'), V = gcV(C), AY_ = []; for (let i = b0 + 1; i <= B.n; i++) AY_.push(i); let R = mod === 'hepsi' ? AY_ : AY_.filter((i) => gcRejim(B, i) === mod); if (R.length < 40) { R = AY_; mod = 'hepsi'; }
  const N = mod === 'hepsi' ? GC_N : GC_N / 2, g = (k) => R.map((i) => gcReel(B, k, i - 1, i));
  const X = g(x), med = gcOrta, pay = (a) => Math.round(a.filter((v) => v > 0).length / a.length * 100);
  const I = X.map((v, i) => i).sort((p, q) => X[p] - X[q]).slice(0, N).sort((p, q) => p - q);
  const L = V.filter((k) => k !== x).map((k) => { const s = g(k), w = I.map((i) => s[i]), p = pay(w), n = pay(s), m = med(w), y = [pay(w.slice(0, N / 2)), pay(w.slice(N / 2))];
    return { k, p, n, m, y, d: p >= 60 && p > n ? (y[0] > n) === (y[1] > n) ? 2 : 1 : p < 40 || m < -1 ? -1 : 0 }; }).sort((p, q) => q.p - p.p);
  return { L, kendi: med(I.map((i) => X[i])), ilk: B.ay[R[I[0]]], bol: B.ay[R[I[N / 2]]], enk: I.reduce((p, i) => (X[i] < X[p] ? i : p), I[0]), ay: (i) => B.ay[R[i]], X, N, mod, say: R.length };
}
const GC_DN = { 2: 'korudu', 1: 'korudu, ama her dönemde değil', 0: 'kararsız', '-1': 'korumadı' };
const GC_IY = { bist: 'Borsanın', altin: 'Altının', usd: 'Doların', ppf: 'PPF’nin', ist: 'Konutun', tr: 'Konutun' };
let GC_X = store.get('gcKoruma', 'bist');
function gcKorumaKart(C) {
  const V = gcV(C); if (V.length < 4) return ''; const x = V.includes(GC_X) || (GC_X === 'konut' && V.includes(KY.hedef)) ? (GC_X === 'konut' ? KY.hedef : GC_X) : 'bist', K = gcKoruma(C, x, typeof dzMod === 'function' ? dzMod() : 'hepsi'), N = K.N, hepsi = K.mod === 'hepsi', en = K.L[0], iyi = K.L.filter((q) => q.d > 0);
  const soz = iyi.length ? `${hepsi ? '' : `${DZ_SOZ[K.mod][0].toLocaleUpperCase('tr')}${DZ_SOZ[K.mod].slice(1)}, `}${hepsi ? GC_IY[x] : GC_IY[x].charAt(0).toLocaleLowerCase('tr') + GC_IY[x].slice(1).replace(/^PF/, 'PF')} en kötü ${N} ayında en çok <b>${GC_CUM[iyi[0].k]}</b> korudu: ${N} ayın ${Math.round(iyi[0].p * N / 100)} tanesinde alım gücünü artırdı.${iyi[0].d === 1 ? ` Ama her dönemde değil: ${iyi[0].y[1] < iyi[0].y[0] ? 'son' : 'ilk'} ${N / 2} kötü ayda yalnız ${Math.round(Math.min(...iyi[0].y) * N / 200)}.` : ''}` : `${GC_IY[x]} en kötü ${N} ayında güvenle koruyan olmadı. En yakını <b>${GC_CUM[en.k]}</b>, o da ${N} ayın ${Math.round(en.p * N / 100)} tanesinde.`;
  const nas = `<b>Nasıl bulundu?</b> 2010'dan beri ${x === 'usd' ? 'doların' : 'seçilen varlığın'} alım gücünü en çok kaybettiği ${N} ay alındı ve diğerlerinin aynı ayda ne yaptığına bakıldı.${hepsi ? '' : ` Yalnız ${DZ_SOZ[K.mod]} geçen ${K.say} ay sayıldı; bütün yıllarda en kötü borsa ayları faizin düşük tutulduğu yıllardan geldiği için PPF zayıf görünüyordu.`}</p><p><b>Yüzde:</b> o ayların kaçında alım gücünü artırdı. Kırmızı çizgi, bütün ayların normali. Çubuk çizgiyi geçmiyorsa kötü günde özel bir koruması yok demektir.</p><p>Bir ay içindeki hareketi gösterir; uzun bir düşüşte sonuç farklı olabilir. Yatırım tavsiyesi değildir.`;
  const satir = (q) => `<button class="nb-ar gc-k" ${kt('gck_' + q.k, `${KY_AD[q.k]}: ${GC_DN[q.d]}`, `${bks(`${N} kötü ayda alım gücü arttı`, `%${q.p}`, '', `normal aylarda %${q.n}`)}${bks('O aylarda ortanca değişim', kyD(q.m), kySinif(q.m))}${bks(`İlk ${N / 2} kötü ay (${kyAy(K.ilk)} sonrası)`, `%${q.y[0]}`)}${bks(`Son ${N / 2} kötü ay (${kyAy(K.bol)} sonrası)`, `%${q.y[1]}`)}<div class="yol-k">İki yarı birbirinden çok farklıysa bu ilişkiye güvenme.</div>`)}><span><i class="nb-nk" style="background:${KY_RENK[q.k]}"></i>${KY_AD[q.k]} <small>${GC_DN[q.d]}</small></span><b>%${q.p}</b><i class="nb-iz"><i style="left:0;width:${q.p}%"></i><u style="left:${q.n}%"></u></i></button>`;
  return `<div class="card" id="koruma">${kb('Kim kimi korur?', { i: kyBi('koruma', nas) })}${nbSecim()}<div class="small sub" style="margin-top:12px">Hangisi düşerken diğerlerine bakalım?</div>
    <div class="seg gc-s" role="group" aria-label="Düşen varlık">${V.map((k) => `<button class="${k === x ? 'on' : ''}" aria-pressed="${k === x}" data-act="gcKoru" data-v="${k === KY.hedef ? 'konut' : k}">${GC_KISA[k]}</button>`).join('')}</div>
    <p class="ky-bzo">${soz}</p>${K.L.map(satir).join('')}<div class="nb-a" style="margin-top:12px"><u class="nb-im"></u>kırmızı çizgi: ${hepsi ? 'bütün ayların normali' : `bu düzendeki ${K.say} ayın normali`}</div></div>`;
}
/* ---------- uzun dönem sıralaması ikiye ayrılınca: faiz enflasyonun altındayken ve üstündeyken ---------- */
function gcIkiDonem(C, b) { // { L: [{ k, eksi, arti }], n: { eksi, arti } } yılda reel %, konutta kira dahil, masrafsız
  const B = gcSeri(C), kay = B.ay.length - (C.iT + 1), n = { eksi: 0, arti: 0 }, A = kyA(), kd = kyKiraDizi(C, A), T = {}; C.mevcut.forEach((k) => { T[k] = { eksi: 0, arti: 0 }; });
  for (let i = Math.max(b, 0) + 1; i <= C.iT; i++) { const r = gcRejim(B, i + kay); if (!r) continue; n[r]++; const f = Math.log(C.K.s.tufe[i] / C.K.s.tufe[i - 1]); C.mevcut.forEach((k) => { const s = C.K.s[k]; T[k][r] += Math.log(s[i] / s[i - 1] + (kyKonut(k) ? kd[i] / 1200 : 0)) - f; }); }
  if (n.eksi < 6 || n.arti < 6) return null; const y = (k, r) => (Math.exp(T[k][r] / n[r] * 12) - 1) * 100;
  return { n, L: C.mevcut.map((k) => ({ k, eksi: y(k, 'eksi'), arti: y(k, 'arti') })).filter((x) => isFinite(x.eksi) && isFinite(x.arti)) };
}
function gcIkiSatir(C, b, ilk) { // sıralama kartının altına bir cümle ve dökümü; ilk: dönemin birincisi
  const Q = gcIkiDonem(C, b), bu = typeof dzRejim === 'function' ? dzRejim() : null; if (!Q || !bu) return ''; const o = bu === 'arti' ? 'eksi' : 'arti', S = Q.L.slice().sort((p, q) => q[bu] - p[bu]), E = Q.L.slice().sort((p, q) => q[o] - p[o]);
  const ic = `<p>Sıralama iki farklı düzenin karışımı. PPF'nin 12 aylık getirisi enflasyonun altında ve üstünde kaldığı ayları ayırınca, yılda ortalama alım gücü değişimi:</p><div class="dz-t dz-t2 h"><span></span><span>faiz altta, ${Q.n.eksi} ay</span><span>faiz üstte, ${Q.n.arti} ay</span></div>${S.map((x) => `<div class="dz-t dz-t2"><span><i class="nb-nk" style="background:${KY_RENK[x.k]}"></i>${KY_AD[x.k]}</span><span class="${kySinif(x.eksi)}">${kyD(x.eksi)}</span><span class="${kySinif(x.arti)}">${kyD(x.arti)}</span></div>`).join('')}
    <div class="yol-k">Konutta kira dahil. Masraf düşülmedi, çünkü iki döneme bölünemez.</div>`;
  return `<div class="ky-kutu" style="margin-top:12px"><b>Bugünkü düzende sıralama ${S[0].k === ilk ? 'aynı mı?' : 'farklı.'}</b> Bu sürenin ${Q.n[bu]} ayında, bugünkü gibi, faiz enflasyonun ${bu === 'arti' ? 'üstündeydi' : 'altındaydı'}: önde <b>${KY_AD[S[0].k]}</b>, sonra ${KY_AD[S[1].k]}. Öbür ${Q.n[o]} ayda önde ${KY_AD[E[0].k]}. ${dok('gciki', 'Dökümü gör', 'Sıralama iki düzende', ic)}</div>`;
}

/* ---------- kriz provası ---------- */
/* [anahtar, kısa ad, ad, krizden önceki son ay, ne oldu]; ay seçimi sonuçlara bakmadan yapıldı */
const GC_KRIZ = [
  ['2001', '2001 bankacılık krizi', '2001-01', 'Şubat 2001’de siyasi kriz ve batan bankalarla kur serbest bırakıldı, dolar bir ayda üçte birden fazla arttı.'],
  ['2008', '2008 küresel kriz', '2008-08', 'Eylül 2008’de ABD bankası Lehman Brothers battı, bütün dünyada borsalar çöktü.'],
  ['2018', '2018 kur krizi', '2018-07', 'Ağustos 2018’de ABD ile gerilim ve gümrük vergileriyle dolar bir ayda yaklaşık üçte bir arttı.'],
  ['2020', '2020 salgın', '2020-01', 'Şubat ve mart 2020’de salgınla borsalar ve petrol çöktü.'],
  ['2021', '2021 kur şoku', '2021-10', 'Enflasyon yükselirken faiz indirildi; dolar iki ayda hızla arttı, 20 Aralık’ta kur korumalı mevduat açıklandı.'],
  ['2025', '2025 Mart', '2025-02', '19 Mart 2025’te İstanbul Büyükşehir Belediye Başkanı gözaltına alındı, borsa sert düştü, faiz yükseldi.'],
  ['2026', '2026 fon krizi', '2026-08', 'Eylül 2026’da yatırım fonu krizi başladı ve Fed faiz artırdı. Etkisi sürüyor.']
];
let GC_KR = store.get('gcKriz', '2018'), GC_KT = store.get('gcKrizTur', 'tek');
/* Kriz türleri, sonuçlara bakmadan kondu (EK 46): kur şoku, doların 3 ayda en az %15 artması; borsa düşüşü, BIST100'ün 3 ayda alım gücünün en az %20'sini kaybetmesi. 3 aydan uzun arayla yeni dönem sayılır. */
const GC_TUR = { kur: ['Kur şoku', 'Dolar 3 ayda en az %15 arttı.'], borsa: ['Borsa düşüşü', 'BIST100 3 ayda alım gücünün en az %20 kadarını kaybetti.'] };
function gcTurKosul(B, tur) { // her ay için: koşul var mı?
  const s = B.S.usd, b = B.S.bist, f = B.S.tufe; return B.ay.map((_, i) => (i < 3 ? null : tur === 'kur' ? s[i] / s[i - 3] >= 1.15 : b[i] / b[i - 3] / (f[i] / f[i - 3]) <= 0.8));
}
function gcTurDonem(B, tur) { // başlangıç aylarının sırası, 2001'den beri
  const K = gcTurKosul(B, tur), i0 = B.ay.indexOf('2001-01'), o = []; let son = -99; K.forEach((v, i) => { if (!v || i < i0) return; if (i - son > 3) o.push(i); son = i; }); return o;
}
function gcTurHesap(C, tur) { // krizden 3 ay öncesinden 3 ay sonrasına; { L: [{ k, orta, kotu, arti, n }], ben: { orta, kotu, ay }, E: [ay] }
  const B = gcSeri(C), E = gcTurDonem(B, tur), P = gcParan(), V = gcV(C), ab = E.map((i) => [i - 3, Math.min(i + 3, B.n)]).filter(([a]) => a >= 0);
  const L = V.map((k) => { const v = ab.map(([a, b]) => gcReel(B, k, a, b)).filter((x) => x !== null); return { k, orta: gcOrta(v), kotu: Math.min(...v), arti: v.filter((x) => x > 0).length, n: v.length }; }).filter((x) => x.n >= 3).sort((p, q) => q.orta - p.orta);
  const ben = ab.map(([a, b]) => Object.entries(P.p).reduce((t, [k, w]) => t + w * (1 + gcReel(B, k, a, b) / 100), 0) * 100 - 100), en = ben.indexOf(Math.min(...ben));
  return { L, P, E: E.map((i) => B.ay[i]), ben: { orta: gcOrta(ben), kotu: ben[en], ay: B.ay[E[en]], v: ben } };
}
function gcBugunFaiz(C, a) { // aynı kriz bugünkü faiz ve enflasyonla: PPF'nin alım gücü, 1/3/6/12 ay sonra
  const B = gcSeri(C), t = D.gold && D.gold.today, R = t && t.real, F = B.S.tufe; if (!R || t.ppf12 === null || a < 12) return null; const pi0 = F[a] / F[a - 12], pi = 1 + R.infl12 / 100, g = 1 + t.ppf12 / 100;
  return [1, 3, 6, 12].map((h) => (a + h > B.n ? null : (g ** (h / 12) / (pi ** (h / 12) * F[a + h] / F[a] / pi0 ** (h / 12)) - 1) * 100));
}
function gcParan() { // bugünkü dağılımın; para girilmemişse 100.000 TL PPF
  const V = D ? degerleme(pfOku()) : null; if (!V || !(V.toplam > 0)) return { t: 100000, p: { ppf: 1 }, ornek: true };
  return { t: V.toplam, p: { ppf: V.ppf / V.toplam, altin: V.altin / V.toplam, bist: V.hisse / V.toplam }, ornek: false };
}
function gcKrizHesap(C, id) {
  const B = gcSeri(C), q = GC_KRIZ.find((x) => x[0] === id), a = B.ay.indexOf(q[2]); if (a < 0) return null;
  const P = gcParan(), H = [1, 3, 6, 12].map((h) => (a + h <= B.n ? a + h : null)), sure = Math.min(12, B.n - a), V = gcV(C).filter((k) => gcReel(B, k, a, a + 1) !== null);
  const ben = (b) => Object.entries(P.p).reduce((t, [k, w]) => t + w * (1 + gcReel(B, k, a, b) / 100), 0) * 100 - 100;
  const dip = (f) => { let m = null; for (let i = 1; i <= sure; i++) { const v = f(a + i); if (m === null || v < m[0]) m = [v, i]; } return m; };
  const L = V.map((k) => ({ k, v: H.map((b) => (b === null ? null : gcReel(B, k, a, b))), dip: dip((b) => gcReel(B, k, a, b)) }));
  let sis = null; // İvme'nin benzetimi: yalnız 2010 sonrası
  if (GECMIS && GECMIS.sistem) { const i0 = GECMIS.ay.indexOf(q[2]); if (i0 >= 0) { const e = gecmisEgri(ayar.kom()).eg, f = B.S.tufe, g = (b) => { const j = i0 + (b - a); return j < e.length ? (e[j] / e[i0] / (f[b] / f[a]) - 1) * 100 : null; }; if (g(a + 1) !== null) sis = { v: H.map((b) => (b === null ? null : g(b))) }; } }
  return { q, P, L, sis, ben: { v: H.map((b) => (b === null ? null : ben(b))), dip: dip(ben) }, sure, enf: (B.S.tufe[a + sure] / B.S.tufe[a] - 1) * 100 };
}
function gcTurKart(C, tur) { // kartın içi: tür seçiliyken
  const T = gcTurHesap(C, tur), hu = (x) => `<span class="${x === null || Math.abs(x) < 0.5 ? '' : kySinif(x)}">${gcIsaret(x)}</span>`, dag = Object.entries(T.P.p).filter(([, w]) => w > 0.005).map(([k, w]) => `%${Math.round(w * 100)} ${k === 'bist' ? 'hisse' : k === 'ppf' ? 'PPF' : 'altın'}`).join(', '), b = T.ben, S26 = T.E.includes('2026-10');
  const ic = `<p>Her dönemde, başlangıçtan 3 ay öncesinden 3 ay sonrasına alım gücü değişimi.</p>${T.E.map((a, i) => bks(kyAy(a), kyD(b.v[i]), kySinif(b.v[i]), 'senin dağılımınla')).join('')}`;
  return `<p class="kz-n"><b>${GC_TUR[tur][0]}.</b> ${GC_TUR[tur][1]} 2001'den beri ${T.E.length} kez oldu.</p>
    <div class="kz-b"><span>${T.P.ornek ? 'Örnek: 100.000 TL, hepsi PPF' : `Senin ${kyTL(T.P.t)} (${dag})`}</span><b>${kyTL(T.P.t * (1 + b.orta / 100))}</b><small class="${kySinif(b.orta)}">tipik sonuç, alım gücü ${kyD(b.orta)}; en kötüsü ${kyD(b.kotu)} (${kyAy(b.ay)})</small></div>
    <div class="dz-t h"><span>krizden 3 ay önce → 3 ay sonra, %</span><span>tipik</span><span>en kötü</span><span>arttığı</span></div>${T.L.map((x) => `<div class="dz-t"><span><i class="nb-nk" style="background:${KY_RENK[x.k]}"></i>${GC_KISA[x.k]}</span>${hu(x.orta)}${hu(x.kotu)}<span>${x.arti}/${x.n}</span></div>`).join('')}
    <div class="nb-k">Bu tür krizde alım gücünü en iyi koruyan: <b>${GC_CUM[T.L[0].k]}</b>.${tur === 'borsa' && S26 ? ' Ekim 2026 istisna: altın da düştü, PPF korudu.' : ''} ${dok('krizdonem', 'Dönem dönem', `${GC_TUR[tur][0]}: dönemler`, ic)}</div>`;
}
/* ---------- ne sıklıkta olur? ---------- */
function gcSiklikKart(C) { // herhangi bir 12 ayda en az bir kez; 2001'den beri kayan pencereler
  const B = gcSeri(C), i0 = B.ay.indexOf('2001-01'), K = { kur: gcTurKosul(B, 'kur'), borsa: gcTurKosul(B, 'borsa') }; K.biri = K.kur.map((v, i) => (v === null ? null : v || K.borsa[i])); if (i0 < 0) return '';
  const pay = (k) => { let t = 0, n = 0; for (let i = i0; i + 12 <= B.n; i++) { n++; if (k.slice(i + 1, i + 13).some(Boolean)) t++; } return t / n * 100; }, on = (p) => `10'da ${Math.round(p / 10)}`;
  const L = [['Kur şoku', 'dolar 3 ayda en az %15 artar', pay(K.kur)], ['Borsa düşüşü', 'BIST100 3 ayda alım gücünün en az %20 kadarını kaybeder', pay(K.borsa)], ['İkisinden biri', '', pay(K.biri)]], E = { kur: gcTurDonem(B, 'kur'), borsa: gcTurDonem(B, 'borsa') }, s0 = B.ay.indexOf('2023-07'), son = E.kur.filter((i) => i >= s0).length, kacAy = B.n - s0 + 1;
  const nas = `2001'den beri her ay için “sonraki 12 ayda en az bir kez oldu mu?” diye bakıldı.</p><p><b>Kur şokları:</b> ${E.kur.map((i) => kyAy(B.ay[i])).join(', ')}.</p><p><b>Borsa düşüşleri:</b> ${E.borsa.map((i) => kyAy(B.ay[i])).join(', ')}.</p><p><b>Neden bugüne özel bir yüzde yok?</b> Faiz, rezerv, doların hızı, dünyadaki gerginlik gibi 8 işaretle 51 formül denendi. 49'u, her ay aynı ortalamayı söylemekten daha iyi bilemedi. Kesin görünen bir yüzde yanıltırdı.</p><p>Bir tahmin değil, geçmişteki sıklıktır.`;
  return `<div class="card" id="sikolur">${kb('Ne sıklıkta olur?', { i: kyBi('sikolur', nas) })}<div class="small sub" style="margin-top:-4px">Herhangi bir 12 ayda en az bir kez olma sıklığı, 2001'den beri.</div>
    ${L.map(([a, b, p]) => `<div class="nb-ar"><span>${a}${b ? ` <small>${b}</small>` : ''}</span><b>${on(p)}</b><i class="nb-iz"><i style="left:0;width:${p.toFixed(0)}%"></i></i></div>`).join('')}
    <div class="nb-k">${son ? `Haziran 2023'ten sonraki ${kacAy} ayda ${son} kur şoku başladı.` : `Haziran 2023'ten sonraki ${kacAy} ayda yeni bir kur şoku başlamadı. Yine de “artık olmaz” demeye yetmez.`}</div>${typeof dzKart === 'function' && DZ() ? '<button class="lnk" data-act="dzGit">Bugün durum ne?</button>' : ''}${typeof KRZ === 'function' && KRZ() ? '<a class="lnk" style="margin-left:22px" href="#kriz">On iki kriz türü</a>' : ''}</div>`;
}
function gcKrizKart(C) {
  const TS = `<div class="seg gc-t" role="group" aria-label="Kriz türü">${[['tek', 'Tek kriz'], ['kur', 'Kur şoku'], ['borsa', 'Borsa düşüşü']].map(([v, a]) => `<button class="${v === GC_KT ? 'on' : ''}" aria-pressed="${v === GC_KT}" data-act="gcTur" data-v="${v}">${a}</button>`).join('')}</div>`;
  const R = gcKrizHesap(C, GC_KR) || gcKrizHesap(C, '2018'); if (!R) return ''; const q = R.q, S = R.L.slice().sort((a, b) => (b.v[3] === null ? b.v[1] : b.v[3]) - (a.v[3] === null ? a.v[1] : a.v[3])), hu = (x) => `<span class="${x === null || Math.abs(x) < 0.5 ? '' : kySinif(x)}">${x === null ? '–' : gcIsaret(x)}</span>`;
  const son = R.ben.v[3] !== null ? 3 : R.ben.v[2] !== null ? 2 : 1, sure = ['1 ay', '3 ay', '6 ay', '12 ay'][son], tl_ = (x) => kyTL(R.P.t * (1 + x / 100)), dag = Object.entries(R.P.p).filter(([, w]) => w > 0.005).map(([k, w]) => `%${Math.round(w * 100)} ${k === 'bist' ? 'hisse' : k === 'ppf' ? 'PPF' : 'altın'}`).join(', ');
  const bf = q[2] < '2023-06' && dzRejim() === 'arti' ? gcBugunFaiz(C, gcSeri(C).ay.indexOf(q[2])) : null; // o günkü faiz bugünkünden çok farklıydı
  const en = S[0], ne = R.ben.v[son], sa = (ad, v, cls, renk) => `<div class="kz-t${cls}"><span>${renk ? `<i class="nb-nk" style="background:${renk}"></i>` : ''}${ad}</span>${v.map(hu).join('')}</div>`;
  const ic = `${R.L.map((x) => bks(KY_AD[x.k], `${kyD(x.dip[0])}`, kySinif(x.dip[0]), `ilk ${R.sure} ayın en düşük ay sonu, ${x.dip[1]}. ay`)).join('')}${bks('Senin dağılımın', kyD(R.ben.dip[0]), kySinif(R.ben.dip[0]), `en düşük ay sonu, ${R.ben.dip[1]}. ay`)}${bks('Enflasyon', kyD(R.enf), '', `aynı ${R.sure} ayda`)}<div class="yol-k">Ay sonu değerleriyle; ay içindeki en kötü gün bundan daha derindi.</div>`;
  const nas = `<b>Ne yapıyor?</b> Bugünkü paranı krizden önceki son ay sonuna koyar ve o dönemdeki gibi değişseydi ne olacağını hesaplar. Rakamlar alım gücüdür: enflasyon düşülmüştür.</p><p>Hissen varsa BIST100 gibi hareket ettiği varsayılır; gerçekte senin hisselerin farklı oynar ve sistem ay sonunda hisseyi satabilir. «Sistem» satırı, kuralların o dönemdeki benzetimidir ve gerçekte olacaktan biraz iyi gösterir.</p><p><b>Bugünkü faizle:</b> eski krizlerin çoğunda faiz enflasyonun altındaydı. Bu satır, aynı ek enflasyon bugünkü faiz ve enflasyonun üstüne gelseydi PPF'nin alım gücünü gösterir.</p><p>Her kriz farklıdır: bir tahmin değil, ne kadar dayanıklı olduğunu görme denemesidir. 2010 öncesinde PPF getirisi tahmindir, konut verisi yoktur.`;
  return `<div class="card" id="kriz">${kb('Kriz provası', { i: kyBi('kriz', nas) })}<div class="small sub" style="margin-top:-4px">Aynı kriz bugün başlasaydı paran ne olurdu?</div>${TS}
    ${GC_KT !== 'tek' && GC_TUR[GC_KT] ? gcTurKart(C, GC_KT) + '</div>' : `<div class="seg gc-s gc-7" role="group" aria-label="Kriz">${GC_KRIZ.map(([id]) => `<button class="${id === q[0] ? 'on' : ''}" aria-pressed="${id === q[0]}" data-act="gcKriz" data-v="${id}">${id}</button>`).join('')}</div>
    <p class="kz-n"><b>${q[1]}.</b> ${q[3]}</p>
    <div class="kz-b"><span>${R.P.ornek ? 'Örnek: 100.000 TL, hepsi PPF' : `Senin ${kyTL(R.P.t)} (${dag})`}</span><b>${tl_(ne)}</b><small class="${kySinif(ne)}">${sure} sonraki alım gücü, ${kyD(ne)}</small></div>
    <div class="kz-t h"><span>alım gücü, %</span><span>1 ay</span><span>3 ay</span><span>6 ay</span><span>12 ay</span></div>
    ${sa(R.P.ornek ? 'Hepsi PPF' : 'Senin dağılımın', R.ben.v, ' ben')}${R.sis ? sa('Sistem', R.sis.v, '') : ''}${S.map((x) => sa(GC_KISA[x.k], x.v, '', KY_RENK[x.k]) + (x.k === 'ppf' && bf ? sa('<small>bugünkü faizle</small>', bf, ' kz-bf') : '')).join('')}
    <div class="nb-k">Bu dönemde alım gücünü en iyi koruyan: <b>${GC_CUM[en.k]}</b>. ${dok('krizdip', 'En kötü an neydi?', `${q[1]}: en kötü an`, ic)}</div></div>`}`;
}

/* ---------- ev için dört fiyat koşulu (kartı ev.js çizer) ---------- */
/* Koşul sayısına göre sonrası: [12 ayda enflasyonu geçme %, ortanca reel % (12 ay), 24 ay geçme %, ortanca reel % (24 ay), ay, ayrı dönem]; 2015-2025, EK 34 ve EK 47 */
const GC_EV = { ist: { n: 48, iyi: [82, 12.4, 79, 42.2, 44, 6], orta: [41, -2.0, 33, -9.1, 41, 7], zayif: [22, -5.4, 25, -9.0, 46, 5] }, tr: { n: 52, iyi: [78, 14.6, 84, 38.5, 40, 6], orta: [53, 0.4, 49, -0.4, 45, 6], zayif: [28, -4.7, 36, -7.7, 46, 5] } }; // hız ocak etkisinden arındırılınca yeniden sayıldı (EK 47)
function gcEvHal(C, k, geri = 0) {
  const O = nbOn().konut; if (!O || !O.kredi || !C.mevcut.includes(k)) return null; const kr = O.kredi.seri, P = C.K.s[k], F = C.K.s.tufe, T = C.iT - geri, ort_ = (n) => { let t = 0; for (let i = 0; i < n; i++) t += P[T - i] / F[T - i]; return t / n; }, b0 = C.K.ay.indexOf(O.kredi.bas), j = (i) => kr[i - b0]; if (b0 < 0 || T < 60 || j(T) === undefined) return null;
  const rf = (i) => P[i] / F[i], ort = ort_(60), on = T >= 119 ? (rf(T) / ort_(120) - 1) * 100 : null, B = gcSeri(C), kay = B.ay.length - (C.iT + 1), G = B.S.tufe, yuk = (i) => j(i) - (G[i + kay] / G[i + kay - 12] - 1) * 100, Y = []; for (let i = Math.max(b0, 12 - kay); i <= T; i++) Y.push(yuk(i));
  const s = Y.slice().sort((a, b) => a - b), n = s.length, med = n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2, r3 = nbHiz3(C, k, T), f6 = Math.round((j(T) - j(T - 6)) * 10) / 10, pah = (rf(T) / ort - 1) * 100;
  const L = [[pah < 0, 'Fiyat ucuz mu?', `5 yıllık ortalamasının %${Math.round(Math.abs(pah))} ${pah < 0 ? 'altında' : 'üstünde'}${on === null ? '' : `, 10 yıllığın %${Math.round(Math.abs(on))} ${on < 0 ? 'altında' : 'üstünde'}`}`], [f6 < 1, 'Kredi faizi yükselmiyor mu?', `6 ayda ${f6 >= 0 ? '+' : '−'}${virgul(Math.abs(f6), 1)} puan, şimdi %${virgul(j(T), 1)}`],
    [r3 > 0, 'Fiyat enflasyonu geçmeye başladı mı?', `son 3 ayda enflasyona göre ${kyD(r3)}, ocak etkisi ayıklanmış`], [yuk(T) < med, 'Kredi pahalı değil mi?', `faiz enflasyonun ${virgul(Math.abs(yuk(T)), 1)} puan ${yuk(T) >= 0 ? 'üstünde' : 'altında'}, normali ${virgul(med, 1)}`]];
  const p = L.filter((x) => x[0]).length; return { L, p, hal: p >= 3 ? 'iyi' : p === 2 ? 'orta' : 'zayif' };
}
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-act="gcKoru"],[data-act="gcKriz"],[data-act="gcTur"]'); if (!b) return; const id = b.dataset.act === 'gcKoru' ? 'koruma' : 'kriz';
  if (id === 'koruma') { GC_X = b.dataset.v; store.set('gcKoruma', GC_X, true); } else if (b.dataset.act === 'gcTur') { GC_KT = b.dataset.v; store.set('gcKrizTur', GC_KT, true); } else { GC_KR = b.dataset.v; store.set('gcKriz', GC_KR, true); }
  const C = kyBaglam(), el = document.getElementById(id); if (C && el) el.outerHTML = id === 'koruma' ? gcKorumaKart(C) : gcKrizKart(C); // yalnız kart yenilenir, sayfa yerinde kalır
});
