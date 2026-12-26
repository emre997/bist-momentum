/* Kıyas sekmesi: altın, PPF, konut (İstanbul ve Türkiye), dolar/TL ve BIST100 geçmişte alım gücünü nasıl korudu?
   Veri: kiyas.json (motor günde bir yeniler). Ekran bir tavsiye değil, geçmişin dökümüdür.
   app.js'ten sonra yüklenir; oradaki yardımcıları (store, nf, num, AY3, head, ib …) kullanır. */
'use strict';

const KY_SIRA = ['altin', 'ppf', 'ist', 'tr', 'usd', 'bist'];
const KY_AD = { altin: 'Altın', ppf: 'PPF', ist: 'İstanbul konut', tr: 'Türkiye konut', usd: 'Dolar/TL', bist: 'BIST 100' };
const KY_KISA = { altin: 'Altın', ppf: 'PPF', ist: 'İst. konut', tr: 'TR konut', usd: 'Dolar', bist: 'BIST100' };
const KY_VERI = { altin: 'gram spot', ppf: 'vergi düşülmüş', ist: 'kira dahil', tr: 'kira dahil', usd: 'faiz hariç', bist: 'temettü hariç' };
const KY_VERI_AC = {
  altin: 'Ons altın × dolar/TL. Kuyumcu ya da banka farkı dahil değil.',
  ppf: "Vergi düşülmüş getiri: 2019-2025 yılları gerçek para piyasası fonlarının ortalaması, son aylar TLREF'ten. Senin fonun biraz farklı olabilir.",
  ist: 'Bankaların değerleme raporlarına dayalı endeks; gerçekleşen satış fiyatı değil. Yaklaşık 1 ay gecikmeli. Üstüne tahmini masraf ve kira eklendi.',
  tr: 'Bankaların değerleme raporlarına dayalı endeks; gerçekleşen satış fiyatı değil. Yaklaşık 1 ay gecikmeli. Üstüne tahmini masraf ve kira eklendi.',
  usd: 'Kurun kendisi. Dolar faizi eklenseydi sonuç biraz daha iyi olurdu.',
  bist: 'Fiyat endeksi. Temettü eklenseydi sonuç biraz daha iyi olurdu.'
};
const KY_SEKME = [['getiri', 'Getiri'], ['risk', 'Risk'], ['birikim', 'Birikim'], ['evim', 'Evim'], ['senaryo', 'Senaryo']];
const KY_RENK = { altin: 'var(--k-altin)', ppf: 'var(--k-ppf)', ist: 'var(--k-ist)', tr: 'var(--k-tr)', usd: 'var(--k-usd)', bist: 'var(--txt)' };
const KY_DONEMLER = [['1', '1 yıl'], ['3', '3 yıl'], ['5', '5 yıl'], ['10', '10 yıl'], ['max', "2010'dan"]];
const KY_DONEM_AD = { 1: 'Son 1 yılda', 3: 'Son 3 yılda', 5: 'Son 5 yılda', 10: 'Son 10 yılda', max: "2010'dan bu yana" };

let KIYAS = store.get('kiyasKopya', null);
const KY = { hedef: store.get('kyHedef', 'ist') === 'tr' ? 'tr' : 'ist', sekme: store.get('kySekme', 'getiri'), g: null, donem: store.get('kyDonem', '5'), gorunum: store.get('kyGorunum', 'reel'), gizli: store.get('kyGizli', []), kf: null, ac: store.get('kyAc', {}) || {} };
if (!KY_SEKME.some(([k]) => k === KY.sekme)) KY.sekme = 'getiri';
{ const o = store.get('kyBen', null); if (o && o.end && !o.tek) { if (o.fiyat > 0) { KY.hedef = o.end === 'tr' ? 'tr' : 'ist'; store.set('kyHedef', KY.hedef, true); } o.tek = 1; store.set('kyBen', o, true); } } // eskiden «Benim konutum»un ayrı seçimi vardı; artık Evim'de tek seçim var
let KY_A = null; const kyA = () => KY_A || (KY_A = kyKonutAyar());
async function kiyasYukle() {
  const vardi = !!KIYAS;
  try {
    const r = await fetch('kiyas.json?ts=' + Date.now(), { cache: 'no-store' });
    if (r.ok) {
      KIYAS = await r.json(); store.set('kiyasKopya', KIYAS, true);
      if (window.BM_CIZ && (!vardi || (location.hash || '').startsWith('#kiyas'))) window.BM_CIZ();
    }
  } catch (e) { /* çevrimdışı: varsa son kopya kullanılır */ }
}

/* ---------- hesap ---------- */
function kyBaglam() {
  const K = KIYAS;
  if (!K || !Array.isArray(K.ay) || !K.s || !K.s.tufe) return null;
  const son = (a) => { if (!a) return -1; for (let i = a.length - 1; i >= 0; i--) if (a[i] !== null && a[i] !== undefined) return i; return -1; };
  const mevcut = KY_SIRA.filter((k) => son(K.s[k]) >= 0);
  if (!mevcut.length) return null;
  const iT = Math.min(son(K.s.tufe), ...mevcut.map((k) => son(K.s[k])));
  if (iT < 24) return null;
  return { K, mevcut, iT, eksik: KY_SIRA.filter((k) => !mevcut.includes(k)) };
}
const kyBaz = (C, d) => d === 'max' ? 0 : Math.max(0, C.iT - 12 * Number(d));
function kyMasrafAS(k, A) { // [alış %, satış %]
  let a = 0, sa = 0;
  if (k === 'ist' || k === 'tr') { a = A.a; sa = A.s; }
  else if (k === 'altin') a = sa = A.g / 2;
  else if (k === 'usd') a = sa = A.d / 2;
  else if (k === 'bist') a = sa = A.b / 2;
  return [a, sa];
}
function kyMasrafCarpan(k, A) { // gidiş-dönüş: alışta ×(1+a), satışta ×(1−s) → bugün satsan eline geçen oran
  const [a, sa] = kyMasrafAS(k, A); return (1 - sa / 100) / (1 + a / 100);
}
function kyGoreli(C, k, i, b, reel) { // b ayına göre bağıl değer: o gün satsan eline geçen (alım satım masrafı düşülmüş, konutta tahmini kira dahil)
  const s = C.K.s[k], t = C.K.s.tufe, a = s[i], z = s[b], bos = (x) => x === null || x === undefined || !isFinite(x);
  if (bos(a) || bos(z)) return NaN;
  const A = kyA(); let nom = a / z;
  if (k === 'ist' || k === 'tr') { // kira her ay aynı endekse yeniden yatırılır (tahmini)
    const kd = A.kd || (A.kd = kyKiraDizi(C, A)); nom = 1;
    for (let j = b + 1; j <= i; j++) { if (bos(s[j - 1]) || bos(s[j])) return NaN; nom *= s[j] / s[j - 1] + kd[j] / 1200; }
  }
  nom *= kyMasrafCarpan(k, A);
  return reel ? nom / (t[i] / t[b]) : nom;
}
function kyIstat(C, k, b, reel) {
  const rel = kyGoreli(C, k, C.iT, b, reel);
  if (!isFinite(rel)) return null;
  const ay = C.iT - b, r12 = kyGoreli(C, k, C.iT, C.iT - 12, reel);
  let zirve = -Infinity, dus = 0;
  for (let i = b; i <= C.iT; i++) { const v = kyGoreli(C, k, i, b, reel); if (!isFinite(v)) continue; zirve = Math.max(zirve, v); dus = Math.min(dus, v / zirve - 1); }
  return { ret: (rel - 1) * 100, yillik: (Math.pow(rel, 12 / ay) - 1) * 100, r12: (r12 - 1) * 100, dus: dus * 100 };
}
/* ---------- biçim ---------- */
function kyP(x) {
  if (x === null || x === undefined || !isFinite(x)) return '–';
  if (x >= 1000) return '×' + nf(0).format(x / 100 + 1);
  return (x >= 0 ? '+' : '−') + '%' + nf(Math.abs(x) >= 100 ? 0 : 1).format(Math.abs(x));
}
const kyD = (x) => (x === null || x === undefined || !isFinite(x)) ? '–' : Math.abs(x) < 0.05 ? '%0' : kyP(x);
const kySinif = (x) => (x === null || x === undefined || !isFinite(x)) ? '' : x >= 0 ? 'up' : 'dn';
const kyAy = (a) => `${AY3[Number(a.slice(5)) - 1]} ${a.slice(0, 4)}`;
const kyNokta = (v) => v >= 10000 ? `${nf(0).format(v / 1000)} bin` : nf(0).format(v);

/* ---------- parçalar ---------- */
const kySegDonem = () => `<div class="seg ky-seg" role="group" aria-label="Dönem">${KY_DONEMLER.map(([v, ad]) => `<button class="${KY.donem === v ? 'on' : ''}" aria-pressed="${KY.donem === v}" data-act="kyDonem" data-v="${v}">${ad}</button>`).join('')}</div>`;
const kySegGor = (reel) => `<div class="seg" role="group" aria-label="Görünüm"><button class="${reel ? 'on' : ''}" aria-pressed="${reel}" data-act="kyGorunum" data-v="reel" aria-label="Reel, alım gücü">Reel</button><button class="${!reel ? 'on' : ''}" aria-pressed="${!reel}" data-act="kyGorunum" data-v="nominal" aria-label="Nominal, TL">Nominal</button></div>`;
const kyDahil = () => '<button class="dok ky-dahil" data-act="bilgi" data-k="kydahil" aria-haspopup="dialog">Masraf ve kira dahil</button>';
const kySekmeler = () => `<div class="ky-tabs" role="tablist" aria-label="Kıyas bölümleri">${KY_SEKME.map(([k, ad]) => `<button role="tab" aria-selected="${KY.sekme === k}" class="${KY.sekme === k ? 'on' : ''}" data-act="kySekme" data-v="${k}">${ad}</button>`).join('')}</div>`;
function kyNasil(id, icerik, baslik) { return nasil('ky_' + id, icerik, baslik); }
const kyBi = (id, icerik, baslik = 'Nasıl okunur?') => bi('ky_' + id, baslik, `<p>${icerik}</p>`);
const kyKonut = (k) => k === 'ist' || k === 'tr';
function kyOzet(C, b, reel) {
  const ist = {}, rIst = {};
  C.mevcut.forEach((k) => { ist[k] = kyIstat(C, k, b, reel); rIst[k] = kyIstat(C, k, b, true); });
  const sira = C.mevcut.filter((k) => ist[k]).sort((p, q) => ist[q].ret - ist[p].ret);
  if (sira.length < 2) return { ist, rIst, sira, html: '' };
  const en = sira[0], kot = sira[sira.length - 1], gecen = C.mevcut.filter((k) => rIst[k] && rIst[k].ret > 0).length;
  const son12 = C.mevcut.filter((k) => rIst[k] && rIst[k].r12 > 0);
  const v = (k) => `<b class="nw ${kySinif(ist[k].ret)}">${kyP(ist[k].ret)}</b>`, a = (k) => `<b>${KY_AD[k]}</b>${k === 'ist' || k === 'tr' ? ' (kira dahil)' : ''}`;
  const ilk = reel ? (ist[en].ret > 0 ? `alım gücünü en çok ${a(en)} artırdı: ${v(en)}.` : `hiçbiri enflasyonu geçemedi. En az ${a(en)} eritti: ${v(en)}.`) : `TL olarak en çok ${a(en)} kazandırdı: ${v(en)}.`;
  const iki = reel ? (ist[kot].ret < 0 ? `En çok ${a(kot)} eritti: ${v(kot)}.` : `En az ${a(kot)} artırdı: ${v(kot)}.`) : (ist[kot].ret < 0 ? `En çok ${a(kot)} kaybettirdi: ${v(kot)}.` : `En az ${a(kot)} kazandırdı: ${v(kot)}.`);
  const html = `<div class="ky-cumle"><p>${KY_DONEM_AD[KY.donem] || KY_DONEM_AD[5]} ${ilk} ${iki}</p>
    <div class="small sub">Enflasyonu geçen <b>${gecen} / ${C.mevcut.length}</b>. Son 12 ayda geçen: <b>${son12.length ? son12.map((k) => KY_KISA[k]).join(', ') : 'hiçbiri'}</b>.</div></div>`;
  return { ist, rIst, sira, html };
}
function kyGrafik(C, b, reel) {
  const W = 326, H = 232, SOL = 2, SAG = 58, UST = 8, ALT = 24, pw = W - SOL - SAG, ph = H - UST - ALT, n = C.iT - b;
  const gor = C.mevcut.filter((k) => !KY.gizli.includes(k));
  const seri = {}; let lo = 100, hi = 100;
  C.mevcut.forEach((k) => {
    seri[k] = []; const g = gor.includes(k);
    for (let i = b; i <= C.iT; i++) { const v = kyGoreli(C, k, i, b, reel) * 100; seri[k].push(v); if (g && isFinite(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); } }
  });
  const l0 = Math.log(lo / 1.12), l1 = Math.log(hi * 1.12);
  const X = (j) => SOL + j / n * pw, Y = (v) => UST + (l1 - Math.log(v)) / (l1 - l0) * ph;
  KY.g = { b, n, W, SOL, pw, UST, ph, seri, X, Y, gor, ay: C.K.ay };
  // yatay çizgiler (logaritmik eksen)
  let tik = [10, 20, 30, 50, 70, 100, 150, 200, 300, 500, 700, 1000, 2000, 3000, 5000, 10000].filter((v) => Math.log(v) >= l0 && Math.log(v) <= l1);
  while (tik.length > 6) tik = tik.filter((v, i) => v === 100 || i % 2 === 0);
  const izgara = tik.map((v) => `<line x1="${SOL}" y1="${Y(v).toFixed(1)}" x2="${SOL + pw}" y2="${Y(v).toFixed(1)}" style="stroke:${v === 100 ? 'var(--mut)' : 'var(--line)'}" stroke-width="${v === 100 ? 1.2 : 1}" ${v === 100 ? 'stroke-dasharray="4 3"' : ''}/>`).join('');
  const eksenYazi = tik.map((v) => `<text x="${SOL + 2}" y="${(Y(v) - 3).toFixed(1)}" class="ky-ey" font-size="12">${kyNokta(v)}</text>`).join('');
  // yıl işaretleri
  const ay = C.K.ay; let ocak = [];
  for (let j = 3; j <= n - 3; j++) if (ay[b + j].endsWith('-01')) ocak.push(j);
  const adim = Math.max(1, Math.ceil(ocak.length / 5)); ocak = ocak.filter((j, i) => i % adim === 0 && X(j) > SOL + 62 && X(j) < SOL + pw - 62);
  const yillar = ocak.map((j) => `<line x1="${X(j).toFixed(1)}" y1="${UST + ph}" x2="${X(j).toFixed(1)}" y2="${UST + ph + 4}" style="stroke:var(--mut)"/><text x="${X(j).toFixed(1)}" y="${H - 6}" text-anchor="middle" class="eks">${ay[b + j].slice(0, 4)}</text>`).join('');
  const uclar = `<text x="${SOL}" y="${H - 6}" class="eks">${kyAy(ay[b])}</text><text x="${SOL + pw}" y="${H - 6}" text-anchor="end" class="eks">${kyAy(ay[C.iT])}</text>`;
  const yol = (a) => { let d = '', acik = false; a.forEach((v, j) => { if (!isFinite(v)) { acik = false; return; } d += `${acik ? 'L' : 'M'}${X(j).toFixed(1)},${Y(v).toFixed(1)}`; acik = true; }); return d; };
  const cizgi = gor.map((k) => `<path d="${yol(seri[k])}" fill="none" style="stroke:${KY_RENK[k]}" stroke-width="2.1" stroke-linejoin="round" stroke-linecap="round" ${k === 'tr' ? 'stroke-dasharray="5 3"' : ''}/>`).join('');
  // çizgi ucu etiketleri (üst üste binmesin)
  const et = gor.map((k) => { const son = seri[k][seri[k].length - 1]; return { k, v: son, y: isFinite(son) ? Y(son) : null }; }).filter((x) => x.y !== null).sort((p, q) => p.y - q.y);
  for (let i = 1; i < et.length; i++) if (et[i].y - et[i - 1].y < 12.5) et[i].y = et[i - 1].y + 12.5;
  if (et.length) { et[et.length - 1].y = Math.min(et[et.length - 1].y, UST + ph + 4); for (let i = et.length - 2; i >= 0; i--) et[i].y = Math.min(et[i].y, et[i + 1].y - 12.5); }
  const etiket = et.map((x) => `<circle cx="${(SOL + pw).toFixed(1)}" cy="${Y(x.v).toFixed(1)}" r="3" class="ky-gd" data-k="${x.k}" style="fill:${KY_RENK[x.k]}"/><text x="${SOL + pw + 6}" y="${(x.y + 3.5).toFixed(1)}" font-size="12" font-weight="600" style="fill:${KY_RENK[x.k]}">${KY_KISA[x.k]}</text>`).join('');
  return `<svg class="ky-svg" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Seçilen dönemde varlıkların bağıl değeri, başlangıç 100">${izgara}${yillar}${uclar}${cizgi}${eksenYazi}<line id="kyGL" x1="0" x2="0" y1="${UST}" y2="${UST + ph}" style="stroke:var(--txt);display:none" stroke-width="1"/>${etiket}</svg>`;
}
function kyGoster(j) { // grafikte seçilen ay: değerler düğmelerde güncellenir (j = null → son ay)
  const G = KY.g; if (!G) return;
  const son = j === null || j >= G.n, i = son ? G.n : j, x = G.X(i).toFixed(1);
  const L = document.getElementById('kyGL'); if (!L) return;
  L.setAttribute('x1', x); L.setAttribute('x2', x); L.style.display = son ? 'none' : '';
  document.querySelectorAll('.ky-gd').forEach((c) => { const v = G.seri[c.dataset.k][i]; c.style.display = isFinite(v) ? '' : 'none'; if (isFinite(v)) { c.setAttribute('cx', x); c.setAttribute('cy', G.Y(v).toFixed(1)); } });
  document.querySelectorAll('[data-kyv]').forEach((e) => { const v = G.seri[e.dataset.kyv][i]; e.textContent = isFinite(v) ? kyNokta(v) : '–'; });
  const a = document.getElementById('kyGAy'); if (a) a.textContent = kyAy(G.ay[G.b + i]);
  const s = document.getElementById('kyGSon'); if (s) s.hidden = son;
}
function kyGrafikKart(C, b, reel) {
  const svg = kyGrafik(C, b, reel), G = KY.g;
  const chips = C.mevcut.map((k) => { const v = G.seri[k][G.n], ac = !KY.gizli.includes(k); return `<button class="ky-chip ky-deg ${ac ? '' : 'off'}" data-act="kyGizle" data-k="${k}" aria-pressed="${ac}" aria-label="${KY_AD[k]} çizgisi"><span><i style="background:${KY_RENK[k]}"></i>${KY_KISA[k]}</span><b data-kyv="${k}">${isFinite(v) ? kyNokta(v) : '–'}</b></button>`; }).join('');
  const aciklama = reel
    ? '<b>Kesikli 100 çizgisi enflasyonla başa baş demek.</b> Üstü alım gücünü artırdı, altı eritti.'
    : 'Enflasyon düşülmedi. Bir çizgi TL olarak artsa da alım gücü kaybettirmiş olabilir; bunu görmek için Reel görünüme geç.';
  const nas = `${aciklama}</p><p>Grafikte parmağını gezdirince o ayın değerleri yukarıda görünür. Bir kutuya dokununca çizgisi gizlenir. Eksen logaritmiktir; çizgilerin eğimi yüzde değişimi gösterir.</p><p>Her çizgi, o gün satsan eline geçecek tutardır: alım satım masrafı düşülmüştür, bu yüzden 100'ün biraz altından başlar. Konut çizgileri tahmini kirayı da içerir.`;
  return `<div class="card">${kb(`100 TL ${reel ? 'ne kadar alım gücüne döndü?' : 'kaça geldi?'}`, { i: kyBi('grafik', nas) })}
    <div class="ky-gbas"><span>${kyAy(C.K.ay[b])} → <b id="kyGAy">${kyAy(C.K.ay[C.iT])}</b></span><button id="kyGSon" data-act="kyGSon" hidden>Son aya dön</button></div>
    <div class="ky-chips ky-degler">${chips}</div>${svg}
    ${reel ? '<div class="leje" style="margin:8px 0 0"><span><i class="kes"></i>Enflasyonla başa baş (100)</span></div>' : ''}</div>`;
}
function kySiraKart(C, b, reel, ist, rIst) {
  const sira = C.mevcut.filter((k) => ist[k]).sort((p, q) => ist[q].ret - ist[p].ret);
  const ln = (k) => rIst[k] ? Math.log(Math.max(1e-6, 1 + rIst[k].ret / 100)) : 0, mx = Math.max(0.01, ...sira.map((k) => Math.abs(ln(k))));
  const A = kyA(), tut = (p) => kyNokta(100 * (1 + p / 100));
  const uzunSayi = sira.some((k) => 100 * (1 + ist[k].ret / 100) >= 999.5); // uzun TL tutarlarında yer açmak için baştaki 100 yazılmaz
  const kutu = (k) => () => { // satırın dökümü: 100 TL ne oldu, konutta fiyat → masraf → kira
    const x = ist[k], h = kyKonut(k) ? kyKonutHesap(C, k, b, reel, A) : null, kat = (cls, v) => `<span class="${kySinif(v)} ${cls}">${kyP(v)}</span>`, be = ((1 + A.a / 100) / (1 - A.s / 100) - 1) * 100;
    return `<div class="bk-v ${kySinif(x.ret)}">${kyP(x.ret)} <small>${reel ? 'reel' : 'nominal'}, yılda ${kyP(x.yillik)}</small></div><p style="margin:4px 0 8px">${kyAy(C.K.ay[b])} ayında koyduğun 100 TL ${reel ? `bugünkü alım gücüyle <b>${tut(x.ret)} TL</b> eder.` : `TL olarak <b>${tut(x.ret)} TL</b> olmuş.`}</p>
      ${h ? `<div class="ky-dkm">${bks('Yalnız fiyat', kat('', h.fiyat))}${bks('Alım satım masrafı düşünce', kat('', h.masraf))}${bks('Kira eklenince', kat('', h.kira))}</div><p class="ky-bb"><b>Başa baş:</b> masrafı çıkarmak için fiyat ${reel ? 'enflasyonun üstünde' : ''} en az <b class="nw">%${nf(1).format(be)}</b> artmalı (alış %${nf(1).format(A.a)}, satış %${nf(1).format(A.s)}). Bu dönemde fiyat ${reel ? 'reel' : 'nominal'} <b class="nw ${kySinif(h.fiyat)}">${kyP(h.fiyat)}</b>: eşiği ${h.fiyat >= be ? 'aştı' : 'aşamadı'}.</p>` : ''}${bks('Son 12 ay', kyP(x.r12), 'ky-r12 ' + kySinif(x.r12))}${bks('Dönem içi en derin düşüş', kyD(x.dus), 'ky-dus ' + kySinif(x.dus))}<p>${KY_VERI_AC[k]}</p>`;
  };
  const satir = sira.map((k) => {
    const x = ln(k), yendi = x > 0, en = Math.max(2, Math.abs(x) / mx * 100).toFixed(1);
    const yazi = `<span class="ky-yt">${uzunSayi ? '' : '<i>100</i>'}→${tut(ist[k].ret)}</span>`, cubuk = `<span class="ky-cz"><i class="${yendi ? 'yk' : 'as'}" style="width:${en}%"></i></span>`;
    return `<button class="ky-row" ${kt('ky_s_' + k, KY_AD[k], kutu(k))} aria-label="${KY_AD[k]}, ${kyP(ist[k].ret)}, enflasyonu ${yendi ? 'yendi' : 'yenemedi'}"><span class="ky-ad"><i style="background:${KY_RENK[k]}"></i><span style="min-width:0">${KY_AD[k]}<span class="ky-ve">${KY_VERI[k]}</span></span></span>
      <span class="ky-cb ${yendi ? 'yendi' : 'kaybetti'}">${yendi ? yazi + cubuk : cubuk + yazi}</span><span class="ky-tot"><b class="${kySinif(ist[k].ret)}">${kyP(ist[k].ret)}</b><small class="ky-yil">${kyP(ist[k].yillik)} / yıl</small></span></button>`;
  }).join('');
  const nas = `Çubuklar enflasyon çizgisinden sağa gidiyorsa alım gücünü artırdı, sola gidiyorsa eritti; ${reel ? '' : 'yüzdeler nominal olsa da '}çubuk hep reel sonuca göredir.</p><p><b>100→X:</b> dönem başındaki 100 TL, ${reel ? 'bugünkü alım gücüyle X TL eder' : 'TL olarak X olmuş'}.</p><p>Her varlıktan kendi alım satım masrafı düşülmüştür; konuta tahmini kira eklenir. PPF'nin faizi sayılırken evin kirasını saymamak haksız olurdu. Dolar faizi ve BIST temettüsü ise dahil değil, bu ikisi gerçekte biraz daha iyidir.`;
  return `<div class="card">${kb('Enflasyona göre sıralama', { i: kyBi('sira', nas) })}
    <div class="ky-rowh"><span></span><span class="ky-cbh">enflasyon</span><span>${reel ? 'Reel' : 'Nominal'}</span></div>${satir}
    <div class="note" style="margin-top:10px">Satıra dokun: dökümü, son 12 ayı ve en derin düşüşü gör.</div>${typeof gcIkiSatir === 'function' ? gcIkiSatir(C, b, sira[0]) : ''}</div>`;
}
/* ---------- ne sıklıkla kazandırdı, en kötü ne oldu? (hep reel) ---------- */
const KY_VADE = [1, 3, 5, 10, 20];
function kyUzunDizi(C, k) { // 20 yıllık bekleyişler için: Ağustos 2000'den bugüne tek seri (2010 öncesi kiyas_uzun.js, sonrası motorun verisi)
  if (typeof KY_UZUN === 'undefined' || !KY_UZUN.s[k] || C.K.ay[0] !== '2010-01' || !(C.K.s[k][0] > 0)) return null;
  return KY_UZUN.s[k].map((v) => v * C.K.s[k][0]).concat(C.K.s[k].slice(0, C.iT + 1));
}
function kyUzunAy(C) { const [y, m] = KY_UZUN.bas.split('-').map(Number); return KY_UZUN.s.tufe.map((_, i) => { const t = y * 12 + m - 1 + i; return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}`; }).concat(C.K.ay.slice(0, C.iT + 1)); }
function kySiklik(C, k, yil) { // her ay girip yil kadar bekleyen bütün dönemler; 20 yıl için seri 2000'e uzar (konutta veri yok)
  const w = 12 * yil, r = [], uzun = yil >= 20; let ay = C.K.ay, son = C.iT, v = (i) => kyGoreli(C, k, i + w, i, true);
  if (uzun) {
    const a = kyUzunDizi(C, k), t = kyUzunDizi(C, 'tufe'); if (!a || !t) return null;
    const m = kyMasrafCarpan(k, kyA()); ay = kyUzunAy(C); son = a.length - 1; v = (i) => a[i + w] / a[i] * m / (t[i + w] / t[i]);
  }
  for (let i = 0; i + w <= son; i++) { const x = v(i); if (isFinite(x)) r.push({ ay: ay[i], p: (x - 1) * 100 }); }
  if (r.length < 24) return null;
  const s = r.slice().sort((p, q) => p.p - q.p), n = s.length, gec = r.filter((x) => x.p > 0).length;
  return { n, gec, yil, r, oran: 100 * gec / n, orta: n % 2 ? s[(n - 1) / 2].p : (s[n / 2 - 1].p + s[n / 2].p) / 2, kotu10: s[Math.floor(0.1 * (n - 1))].p, min: s[0].p, minAy: s[0].ay, max: s[n - 1].p, maxAy: s[n - 1].ay, ayri: Math.floor(son / w) };
}
function kySikSvg(q) { // her çubuk bir giriş ayı: enflasyonun üstünde mi bitti, altında mı?
  const W = 300, H = 78, L = q.r.map((x) => Math.log(1 + x.p / 100)), hi = Math.max(0.03, ...L), lo = Math.min(-0.03, ...L), g = W / L.length, Y = (v) => 2 + (hi - v) / (hi - lo) * (H - 4), o = Y(0);
  return `<svg viewBox="0 0 ${W} ${H + 16}" width="100%" role="img" aria-label="Giriş ayına göre sonuçlar">${L.map((v, i) => `<rect x="${(i * g).toFixed(2)}" y="${Math.min(o, Y(v)).toFixed(1)}" width="${Math.max(0.8, g - (g > 2.4 ? 0.7 : 0.25)).toFixed(2)}" height="${Math.max(0.8, Math.abs(Y(v) - o)).toFixed(1)}" style="fill:var(${v > 0 ? '--up' : '--dn'})"/>`).join('')}
    <line x1="0" x2="${W}" y1="${o.toFixed(1)}" y2="${o.toFixed(1)}" style="stroke:var(--txt)"/><text class="eks" x="0" y="${H + 13}">${kyAy(q.r[0].ay)} girişi</text><text class="eks" x="${W}" y="${H + 13}" text-anchor="end">${kyAy(q.r[q.r.length - 1].ay)} girişi</text></svg>`;
}
function kyDususGecmis(C, k) { // reel değerin zirveden düşüşü ve zirve altında geçen en uzun süre
  let zi = -1, z = -Infinity, dus = 0, dA = null, dB = null, uz = 0, uzAcik = false, son = NaN;
  for (let i = 0; i <= C.iT; i++) {
    const v = kyGoreli(C, k, i, 0, true); if (!isFinite(v)) continue; son = v;
    if (v >= z) { z = v; zi = i; continue; }
    if (v / z - 1 < dus) { dus = v / z - 1; dA = zi; dB = i; }
    if (i - zi > uz) { uz = i - zi; uzAcik = i === C.iT; }
  }
  return zi < 0 ? null : { dus: dus * 100, bas: dA === null ? null : C.K.ay[dA], bit: dB === null ? null : C.K.ay[dB], uz, uzAcik, simdi: (son / z - 1) * 100 };
}
const kyOranRenk = (o) => { const u = Math.abs(o - 50) / 50, al = (0.1 + 0.48 * u).toFixed(2); return o >= 50 ? `rgba(46,158,87,${al})` : `rgba(207,66,52,${(al * 0.85).toFixed(2)})`; };
function kySiklikKart(C) {
  const V = {}, D = {};
  C.mevcut.forEach((k) => { V[k] = KY_VADE.map((y) => kySiklik(C, k, y)); D[k] = kyDususGecmis(C, k); });
  const sira = C.mevcut.filter((k) => V[k][0] && D[k]); if (sira.length < 2) return '';
  const o = (k, j) => V[k][j] ? V[k][j].oran : -1;
  sira.sort((p, q) => o(q, 2) - o(p, 2) || o(q, 1) - o(p, 1) || o(q, 0) - o(p, 0));
  const yz = (x) => '%' + nf(0).format(x), yil = (p, y) => (y > 1 ? `yılda ${kyP((Math.pow(1 + p / 100, 1 / y) - 1) * 100)}` : '');
  const kutu = (k, q) => () => `<div class="bk-v">${yz(q.oran)}</div><p style="margin:2px 0 10px">${q.gec === q.n ? `${q.n} girişin hepsi` : q.gec ? `${q.n} girişin ${q.gec} tanesi` : `${q.n} girişin hiçbiri`} ${q.yil} yıl sonunda enflasyonu ${q.gec ? 'geçti' : 'geçemedi'}.</p>${kySikSvg(q)}
    ${bks('Tipik sonuç', kyP(q.orta), 'ky-orta ' + kySinif(q.orta), yil(q.orta, q.yil))}${bks('Kötü senaryo', kyP(q.kotu10), kySinif(q.kotu10), 'onda biri bundan da kötü')}${bks('En kötüsü', kyP(q.min), 'ky-min ' + kySinif(q.min), `${kyAy(q.minAy)} girişi`)}${bks('En iyisi', kyP(q.max), kySinif(q.max), `${kyAy(q.maxAy)} girişi`)}
    <p>Hepsi reel; masraf düşülmüş${kyKonut(k) ? ', tahmini kira dahil' : ''}. ${q.yil >= 20 ? `Girişler Ağustos 2000'den başlar.${k === 'ppf' ? ' PPF’nin 2010 öncesi, gecelik faizden hesaplanan kaba bir tahmindir.' : ''} ` : ''}Girişler iç içe geçer: birbirinden ayrı ${q.yil} yıllık dönem ${q.ayri > 1 ? `yalnız ${q.ayri} tane` : 'yalnız bir tane'}. Geçmişin dökümüdür, geleceğin olasılığı değil.</p>`;
  const konutYok = '<p>Resmî konut fiyat endeksi Ocak 2010’da başlıyor. 20 yıllık ilk sonuç ancak 2030’da çıkar.</p><p>Daha eski ilan ya da tahmin serileri var, ama aynı yöntemle ölçülmediği için bu tabloya koymadım.</p>';
  const hucre = (k, y, j) => { const x = V[k][j], ad = `${KY_AD[k]}, ${y} yıl`; return x ? `<button style="background:${kyOranRenk(x.oran)}" class="ky-sb" ${kt(`sik_${k}_${y}`, ad, kutu(k, x))} aria-label="${ad}: girişlerin ${yz(x.oran)}'inde enflasyonu geçti">${yz(x.oran)}</button>` : `<button class="ky-sb yok" ${kt(`sik_${k}_${y}`, ad, kyKonut(k) ? konutYok : '<p>Bu süre için yeterli veri yok.</p>')} aria-label="${ad}: veri yok">–</button>`; };
  const sat = sira.map((k) => `<div class="ky-sik"><span class="ky-ad">${KY_KISA[k]}</span>${KY_VADE.map((y, j) => hucre(k, y, j)).join('')}</div>`).join('');
  const r12 = {}; sira.forEach((k) => { r12[k] = kyGoreli(C, k, C.iT, C.iT - 12, true); });
  const l12 = sira.slice().sort((p, z) => r12[z] - r12[p])[0], bes = V[l12][2];
  const celiski = bes && l12 !== sira[0] && bes.oran < 50 ? `Son 12 ayın birincisi <b>${KY_AD[l12]}</b>, ama ${bes.gec ? `5 yıllık ${bes.n} girişin yalnız <b>${bes.gec}</b> tanesinde enflasyonu geçti` : '5 yıllık <b>hiçbir girişte</b> enflasyonu geçemedi'}. ` : '';
  const en5 = V[sira[0]][2] ? `5 yıl beklenince en sık geçen <b>${KY_AD[sira[0]]}</b> (${yz(V[sira[0]][2].oran)}${kyKonut(sira[0]) ? ', tahmini kirayla' : ''}). ` : '';
  const yir = sira.filter((k) => V[k][4]).sort((p, q) => o(q, 4) - o(p, 4)), y1 = yir[0], y2 = yir[yir.length - 1];
  const en20 = yir.length > 1 && o(y1, 4) - o(y2, 4) >= 20 ? `Uzun beklemek her varlığı kurtarmıyor: 20 yılda <b>${KY_AD[y1]}</b> ${yz(o(y1, 4))}, <b>${KY_AD[y2]}</b> ${yz(o(y2, 4))}.` : '';
  const dKutu = (k, d) => () => `${bks('En derin düşüş', kyD(d.dus), 'dn', d.bas ? `${kyAy(d.bas)} zirvesinden ${kyAy(d.bit)} dibine` : '')}${bks('Zirve altında en uzun süre', `${d.uz} ay`, '', d.uzAcik ? 'hâlâ sürüyor' : 'sonra zirvesine döndü')}${bks('Şu an zirveden', d.simdi < -0.05 ? kyP(d.simdi) : 'zirvede', d.simdi < -0.05 ? 'dn' : 'up')}<p>Hepsi reel: enflasyon düşüldükten sonra. ${kyKonut(k) ? 'Konut endeksi yumuşak seyreder, düşüşü olduğundan az gösterebilir. ' : ''}Zirveden uzaklık alım ya da satım işareti değildir.</p>`;
  const dsat = sira.slice().sort((p, z) => D[z].dus - D[p].dus).map((k) => { const d = D[k]; return `<button class="ky-du" ${kt('dus_' + k, KY_AD[k], dKutu(k, d))}><span class="ky-ad"><i style="background:${KY_RENK[k]}"></i>${KY_KISA[k]}</span><span class="dn">${kyD(d.dus)}</span><span>${d.uz} ay${d.uzAcik ? '+' : ''}</span><span class="${d.simdi < -0.05 ? 'dn' : 'up'}">${d.simdi < -0.05 ? kyP(d.simdi) : 'zirvede'}</span></button>`; }).join('');
  const nas = `Her ay girip 1, 3, 5, 10 ya da 20 yıl bekleyen herkesin sonucu tek tek hesaplandı; oran, kaçının enflasyonu geçtiğini söyler. Hepsi reel, masraf düşülmüş, konutta tahmini kira dahil.</p><p><b>1-10 yıl</b> 2010'dan bugüne. <b>20 yıl</b> için veri Ağustos 2000'e uzatıldı: altın ve dolar piyasa fiyatı, BIST100 resmî endeks, enflasyon TÜİK. PPF'nin 2010 öncesi gecelik faizden tahmindir. Konutun 2010 öncesi resmî verisi yok.</p><p>Geçmişin dökümüdür, geleceğin olasılığı değil: girişler iç içe geçer, birbirinden ayrı 5 yıllık dönem yalnız ${Math.floor(C.iT / 60)}, 20 yıllık dönem yalnız bir tane. BIST temettüsüz, dolar faizsizdir; gerçekte biraz daha iyi olabilirler.`;
  return `<div class="card">${kb('Ne sıklıkla kazandırdı?', { i: kyBi('siklik', nas) })}
    <div class="small sub" style="margin:-4px 0 12px">Her ay girip bekleseydin, girişlerin yüzde kaçında enflasyonu geçerdin? ${kyDahil()}</div>
    <div class="ky-sik h"><span></span>${KY_VADE.map((y) => `<span>${y} yıl</span>`).join('')}</div>${sat}
    <div class="note" style="margin-top:10px">Bir orana dokun: tipik, en iyi ve en kötü sonuç açılır.</div>
    ${celiski || en5 || en20 ? `<div class="ky-kutu" id="kySikOz" style="margin-top:12px">${en5}${celiski}${en20}</div>` : ''}</div>
    <div class="card">${kb('En kötü ne oldu?', { i: kyBi('dusus', "2010'dan beri reel zirveden en derin düşüş ve zirveyi en uzun bekleme.</p><p>«+» işareti bekleme hâlâ sürüyor demek. Zirveden uzaklık alım ya da satım işareti değildir. Konut endeksi yumuşak seyreder, düşüşü olduğundan az gösterebilir.") })}
    <div class="ky-du h"><span></span><span>En derin düşüş</span><span>En uzun bekleme</span><span>Şu an zirveden</span></div>${dsat}</div>`;
}
/* ---------- aylık birikim (katkı her ay enflasyon kadar artar; hep reel) ---------- */
const kyBirAyar = () => { const o = store.get('kyBir', null) || {}; return { m: (typeof o.m === 'number' && o.m > 0) ? o.m : 10000 }; };
function kyBirHesap(C, b, M) {
  const N = C.iT - b;
  return C.mevcut.map((k) => {
    const konut = k === 'ist' || k === 'tr', top = kyGoreli(C, k, C.iT, b, true); if (!isFinite(top)) return null;
    const o = { k, konut, topY: (Math.pow(top, 12 / N) - 1) * 100, top: (top - 1) * 100, fv: null, ayY: null, ay: null };
    if (konut) return o;
    let f = 0; for (let j = b; j < C.iT; j++) { const v = kyGoreli(C, k, C.iT, j, true); if (!isFinite(v)) return null; f += v; }
    let lo = 0.5, hi = 1.5; // iç verim: Σ g^(N−n) = f (aylık g)
    for (let t = 0; t < 80; t++) { const g = (lo + hi) / 2; let z = 0; for (let n = 1; n <= N; n++) z = (z + 1) * g; if (z > f) hi = g; else lo = g; }
    o.fv = f * M; o.ay = (f / N - 1) * 100; o.ayY = (Math.pow((lo + hi) / 2, 12) - 1) * 100;
    return o;
  }).filter(Boolean).sort((p, q) => (p.konut - q.konut) || (p.konut ? q.topY - p.topY : q.fv - p.fv));
}
function kyBirSonuc(C) {
  const b = kyBaz(C, KY.donem), N = C.iT - b, M = kyBirAyar().m, R = kyBirHesap(C, b, M), yat = M * N;
  const P = R.filter((x) => !x.konut); if (P.length < 2) return '<div class="small sub">Veri yetersiz.</div>';
  const yy = (x) => x === null ? '<span>–</span>' : `<span class="${kySinif(x)}">${kyD(x)}</span>`;
  const sat = R.map((x) => { const y = x.konut ? x.topY > 0 : x.ayY > 0; return `<div class="ky-bir"><span class="ky-ad"><i style="background:${KY_RENK[x.k]}"></i><span style="min-width:0;line-height:1.15">${KY_KISA[x.k]} <b class="${y ? 'up' : 'dn'}">${y ? '✓' : '✗'}</b></span></span><span>${x.fv === null ? '–' : x.fv >= 1e8 ? nf(1).format(x.fv / 1e6) + ' mn' : nf(0).format(Math.round(x.fv))}</span>${yy(x.ayY)}${yy(x.topY)}</div>`; }).join('');
  const iyi = P.filter((x) => x.ayY > x.topY + 0.05).map((x) => KY_AD[x.k]), kotu = P.filter((x) => x.ayY < x.topY - 0.05).map((x) => KY_AD[x.k]);
  return `<div class="small">${N} ayda koyduğun, bugünün parasıyla <b>${kyTL(yat)}</b>. En çok biriktiren: <b>${KY_AD[P[0].k]}</b>, <b>${kyTL(P[0].fv)}</b> (<span class="nw ${kySinif(P[0].ay)}">${kyD(P[0].ay)}</span>).</div>
    <div class="ky-bir h" style="margin-top:12px"><span></span><span>Bugün (TL)</span><span>Aylık<br>birikim</span><span>Toplu<br>para</span></div>${sat}
    <div class="small" style="margin-top:10px">${iyi.length ? `Bu dönemde aylık birikim daha iyi: <b>${iyi.join(', ')}</b>. ` : ''}${kotu.length ? `Baştan toplu koymak daha iyi: <b>${kotu.join(', ')}</b>.` : ''}</div>`;
}
function kyBirKart(C) {
  const nas = `Hep reel, masraf düşülmüş; konutta tahmini kira dahil. Son iki sütun <b>yıllık</b> getiridir; paranın ne kadar beklediğini hesaba kattığı için birbiriyle karşılaştırılabilir.</p><p>Geçmiş aylarda, bu tutarın o günkü alım gücü kadar TL konmuş sayılır (katkı enflasyonla artar). Konut aylık küçük parçalarla alınamadığı için yalnız toplu para gösterilir.</p><p>Aylık birikim tek bir giriş tarihine bağlı kalmayı azaltır, daha çok kazandıracağı anlamına gelmez.`;
  return `<div class="card">${kb('Her ay koysaydın?', { i: kyBi('bir', nas), sag: kyDahil() })}
    <label class="f ky-f">Aylık tutar (bugünkü TL)<input class="in" inputmode="numeric" data-kybir="m" value="${nf(0).format(kyBirAyar().m)}" aria-label="Aylık birikim tutarı" style="max-width:200px"></label>
    <div id="kyBirSonuc" style="margin-top:12px">${kyBirSonuc(C)}</div></div>`;
}
function kyDetay(id, baslik, icerik) {
  return `<details class="ky-det" data-kyd="${id}" ${KY.ac[id] ? 'open' : ''}><summary><span class="ky-sum-t">${baslik}</span><i class="ky-chev"></i></summary><div class="ky-det-b">${icerik}</div></details>`;
}
const kySayi = (v) => { const t = String(v).replace('−', '-').replace(/\s/g, '').replace(',', '.'); return (t === '' || t === '-' || t === '.' || t === '-.') ? NaN : Number(t); };
const kyTLOku = (v) => { const t = String(v).replace(/\s/g, '').replace(/\./g, '').replace(',', '.'); return t === '' ? null : Number(t); };
const kyTL = (x) => nf(0).format(Math.round(x)).replace('-', '−') + ' TL';
const kyTLk = (x) => Math.abs(x) >= 1e8 ? nf(1).format(x / 1e6).replace('-', '−') + ' mn TL' : kyTL(x); // tabloda dar sütun
/* ---------- konut: masraf ve kira (tahmini, varsayımlar düzenlenebilir) ---------- */
const KY_KONUT_VARS = { a: 4.4, s: 4.4, k: 4, g: 1, d: 0.5, b: 0.2 };
const KY_KIRA_YER = { ist: 7.1, tr: 6.8 }, KY_KIRA_AY = 'Kasım 2026'; // bugünkü net kira oranı varsayımı (yılda %), kendi kiran girilmemişse: Emlakjet–Endeksa brüt %7,9 ve %7,5'in %90'ı
const kyKiraVars = () => KY_KIRA_YER[KY.hedef] || KY_KIRA_YER.ist;
function kyKonutAyar() {
  const v = store.get('kyKonut', null) || {};
  const f = (x, d) => (typeof x === 'number' && isFinite(x) && x >= 0 && x <= 20) ? x : d;
  return { a: f(v.a, KY_KONUT_VARS.a), s: f(v.s, KY_KONUT_VARS.s), k: f(v.k, KY_KONUT_VARS.k), g: f(v.g, KY_KONUT_VARS.g), d: f(v.d, KY_KONUT_VARS.d), b: f(v.b, KY_KONUT_VARS.b) };
}
/* kira kontrolü: 3 ayda bir girilen gerçek kira ve ev değeri; yalnız bu cihazda (bm.kyKira) */
const KY_NET = { otur: 0.9, kira: 0.77 }; // brütten nete kabaca: oturan bakım vb. %10; kiraya veren boşluk ve bakım %10 + kira vergisi
function kyKiraKayit() {
  const o = store.get('kyKira', null) || {}, r = Array.isArray(o.kayit) ? o.kayit.filter((x) => x && /^\d{4}-\d{2}-\d{2}$/.test(x.t) && x.kira > 0 && x.deger > 0) : [];
  return { kayit: r.sort((p, q) => (p.t < q.t ? -1 : 1)), ertele: typeof o.ertele === 'string' ? o.ertele : null };
}
const kyKiraBrut = (r) => r.kira * 1200 / r.deger, kyKiraNet = (r) => kyKiraBrut(r) * (KY_NET[r.kul] || KY_NET.otur);
const kyKiraSon = () => { const k = kyKiraKayit().kayit; return k.length ? k[k.length - 1] : null; };
const kyKiraBugun = () => { const r = kyKiraSon(); return r ? kyKiraNet(r) : kyKiraVars(); };
function kyKiraDizi(C, A) { // her ayın net kira oranı: ilk kayda kadar varsayım, sonrasında o tarihte girilmiş son oran
  const R = kyKiraKayit().kayit; let q = -1;
  return C.K.ay.map((ay) => { while (q + 1 < R.length && R[q + 1].t.slice(0, 7) <= ay) q++; return q < 0 ? A.k : kyKiraNet(R[q]); });
}
function kyAyEkle(t, n) { const d = parseIso(t), g = d.getDate(), x = new Date(d.getFullYear(), d.getMonth() + n, 1); x.setDate(Math.min(g, new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate())); return iso(x); }
function kyKiraDurum() { // sırası geldi mi?
  const K = kyKiraKayit(), r = K.kayit[K.kayit.length - 1]; if (!r) return { r: null, sira: null, vakti: false, sor: false };
  const sira = kyAyEkle(r.t, 3), b = bugunIso(), vakti = b >= sira; return { r, sira, vakti, sor: vakti && !(K.ertele && K.ertele > b) };
}
function kyKiraDeger(r) { // eski ev değerini, girildiği günden beri konut endeksindeki artış kadar günceller
  const C = kyBaglam(); if (!C || !C.mevcut.includes('ist') || !r.e) return r.deger;
  const s = C.K.s.ist, i = C.K.ay.indexOf(r.e); if (i < 0 || !(s[i] > 0) || !(s[C.iT] > 0)) return r.deger;
  return Math.round(r.deger * s[C.iT] / s[i] / 1000) * 1000;
}
function kyKiraYaz(kira, deger, kul) {
  const C = kyBaglam(), o = kyKiraKayit(), t = bugunIso(), r = { t, kira, deger, kul: kul === 'kira' ? 'kira' : 'otur', e: C ? C.K.ay[C.iT] : null };
  store.set('kyKira', { kayit: o.kayit.filter((x) => x.t !== t).concat(r).slice(-40), ertele: null }, true); KY_A = null; KY.kf = null;
  const B = store.get('kyBen', null); if (B && B.fiyat > 0) { B.kira = Math.round(r.kul === 'kira' ? kira * KY_NET.kira : kira); store.set('kyBen', B, true); } // «Benim konutum» aynı kirayı kullanır
}
const kyYz = (x) => '%' + nf(1).format(x), kyTarih = (t) => `${kisaTarih(t)} ${t.slice(0, 4)}`;
const kyKiraSoru = (r) => `Son girişin ${kyTarih(r.t)}: aylık <b>${kyTL(r.kira)}</b>. Evin kirası bugün hâlâ bu kadar mı?`;
const kyKiraDugme = () => '<div class="grid2" style="margin-top:12px"><button class="btn sm" data-act="kyKiraAyni">Evet, aynı</button><button class="btn ghost sm" data-act="kyKiraDegis">Değişti</button></div>';
function kyKiraHatirlat() { // Bugün ekranı: yalnız 3 ay dolunca
  const D0 = kyKiraDurum(); if (!D0.sor) return '';
  return `<div class="card" id="kiraSor">${kb('Kira hâlâ aynı mı?')}<div class="small">${kyKiraSoru(D0.r)} Konut hesapları bu kirayla güncel kalır.</div>${kyKiraDugme()}<button class="lnk" data-act="kyKiraSonra">Bir hafta sonra sor</button></div>`;
}
function kyKiraForm() { // yazılanlar kaydedilene kadar KY.kf içinde durur
  if (KY.kf) return KY.kf;
  const r = kyKiraSon(), B = kyBenAyar(), C = kyBaglam(); let dg = null;
  if (r) dg = kyKiraDeger(r); else if (B.deger > 0) dg = B.deger; else if (C && B.fiyat > 0) { const R = kyBenHesap(C, B); if (R && R.deger) dg = Math.round(R.deger / 1000) * 1000; }
  return (KY.kf = { deger: dg, kira: r ? r.kira : B.kira, kul: r ? r.kul : 'otur' });
}
function kyKiraOn() { // form altındaki canlı sonuç
  const F = kyKiraForm(); if (!(F.deger > 0) || !(F.kira > 0)) return 'İki tutarı da girince kira oranı burada görünür.';
  const br = kyKiraBrut(F); if (br < 1 || br > 20) return `<span class="dn">Yıllık kira, ev değerinin ${kyYz(br)} kadarı çıkıyor. Rakamları kontrol et.</span>`;
  return `Brüt <b>${kyYz(br)}</b>, net yaklaşık <b>${kyYz(kyKiraNet(F))}</b> yılda.`;
}
function kyKiraKart() {
  const Q = kyKiraDurum(), r = Q.r, F = kyKiraForm(), K = kyKiraKayit().kayit, st = (ad, v) => `<div class="ky-krs"><span>${ad}</span><b>${v}</b></div>`;
  const gir = (id, et) => `<label class="f ky-f">${et}<input class="in" inputmode="numeric" data-kykira="${id}" value="${F[id] > 0 ? nf(0).format(F[id]) : ''}" aria-label="${et}"></label>`;
  const form = `<div class="ky-sengir" style="margin-top:12px">${gir('deger', 'Evin bugünkü değeri (TL)')}${gir('kira', 'Aylık kira (TL)')}</div>
    <div class="seg ky-seg2" style="margin-top:10px" role="group" aria-label="Evi nasıl kullanıyorsun?">${[['otur', 'Kendim oturuyorum'], ['kira', 'Kiraya veriyorum']].map(([v, ad]) => `<button class="${F.kul === v ? 'on' : ''}" aria-pressed="${F.kul === v}" data-act="kyKiraKul" data-v="${v}">${ad}</button>`).join('')}</div>
    <div class="ky-kutu" id="kyKiraOn" style="margin-top:12px">${kyKiraOn()}</div>
    <div style="margin-top:12px"><button class="btn sm" data-act="kyKiraKaydet">Kaydet</button></div>${r ? '<button class="lnk" style="margin-top:6px" data-act="kyKiraSil">Kira girişlerini sil</button>' : ''}`;
  const not = kyBi('kira', `Kendi evini ya da benzer bir daireyi yaz.</p><p><b>Net:</b> oturuyorsan bakım ve benzeri giderler için brütten %10 düşülür; kiraya veriyorsan boş kalma, bakım ve kira vergisi için yaklaşık %23. İkisi de kabaca varsayımdır.</p><p><b>Nerede kullanılır?</b> Senaryo bu oranla hesaplanır. Geçmiş sonuçlarda ilk girişten önceki aylar için yılda net ${kyYz(kyKonutAyar().k)} varsayılır, sonraki aylarda o tarihte girdiğin oran geçerlidir. Tek dairenin oranı bütün İstanbul'u ya da Türkiye'yi tam temsil etmez.</p><p>Bilgiler yalnız bu telefonda durur, yedek dosyasına girmez.`, 'Nasıl kullanılır?');
  if (!r) return `<div class="card" id="kyKiraKart">${kb('Kira kontrolü', { i: not })}<div class="small sub" style="margin-top:-4px">Bugünkü kirayı gir, konut hesapları gerçek kiraya dayansın. 3 ayda bir tekrar sorarım.</div><div style="height:12px"></div>${kyDetay('kira', 'Kirayı gir', form)}${kyOranlar()}</div>`;
  const gecmis = K.length > 1 ? `<div class="small sub" style="margin-top:10px">Net oran: ${K.slice(-6).map((x) => `${kyAy(x.t.slice(0, 7))} <b>${kyYz(kyKiraNet(x))}</b>`).join(', ')}</div>` : '';
  return `<div class="card" id="kyKiraKart">${kb('Kira kontrolü', { i: not })}${Q.vakti ? `<div class="small">3 ay doldu. ${kyKiraSoru(r)}</div>${kyKiraDugme()}<div style="height:12px"></div>` : ''}
    <div class="ky-dok">${st('Aylık kira', kyTL(r.kira))}${st('Evin değeri', kyTL(r.deger))}${st('Yıllık kira oranı', `brüt ${kyYz(kyKiraBrut(r))}, net ${kyYz(kyKiraNet(r))}`)}${st('Son giriş', kyTarih(r.t))}${Q.vakti ? '' : st('Tekrar sorulacak', kyTarih(Q.sira))}</div>${gecmis}
    <div style="height:12px"></div>${kyDetay('kira', 'Kirayı güncelle', form)}${kyOranlar()}</div>`;
}
function kyKonutHesap(C, k, b, reel, A) { // b..iT penceresi; masraf = alışta ×(1+a), satışta ×(1−s); kira = o ayın yıllık oranı/12, aynı endekse yeniden yatırılır
  const s = C.K.s[k], t = C.K.s.tufe, bos = (x) => x === null || x === undefined || !isFinite(x);
  if (!s || bos(s[b]) || bos(s[C.iT]) || bos(t[b]) || bos(t[C.iT])) return null;
  let tr = 1; const kd = A.kd || (A.kd = kyKiraDizi(C, A));
  for (let i = b + 1; i <= C.iT; i++) { if (bos(s[i - 1]) || bos(s[i])) return null; tr *= s[i] / s[i - 1] + kd[i] / 1200; }
  const m = (1 - A.s / 100) / (1 + A.a / 100), enf = reel ? t[C.iT] / t[b] : 1, nom = s[C.iT] / s[b];
  return { fiyat: (nom / enf - 1) * 100, masraf: (nom * m / enf - 1) * 100, kira: (tr * m / enf - 1) * 100, nom: (nom - 1) * 100 };
}
function kyOranlar() { // Kira kontrolü kartının içinde: bütün sonuçlarda ve senaryoda kullanılan masraf oranları
  const A = kyKonutAyar(), gir = (id, et) => `<label class="f ky-f">${et}<input class="in" inputmode="decimal" data-kykonut="${id}" value="${virgul(A[id], 2)}" aria-label="${et}"></label>`;
  return kyDetay('varsayim', 'Masraf oranlarını düzenle', `<div class="ky-kgir">${gir('a', 'Konut alış %')}${gir('s', 'Konut satış %')}${gir('k', 'Geçmiş net kira %')}</div>
    <div class="small" style="margin-top:14px;font-weight:600">Diğer varlıklar, gidiş-dönüş masraf %</div>
    <div class="ky-kgir" style="margin-top:8px">${gir('g', 'Altın')}${gir('d', 'Dolar')}${gir('b', 'BIST 100')}</div>
    ${nasil('ky_oran', `Bu oranlar Kıyas'taki bütün sonuçlarda kullanılır.</p><p><b>Konut:</b> tapu harcı %2 alıcı + %2 satıcı, emlakçı %2 + KDV her iki yandan (yasal tavan); toplam alışta ve satışta %4,4. Harcı çoğu zaman alıcı tek başına öder, komisyon pazarlıkla değişir.</p><p><b>Geçmiş net kira %4:</b> yıl yıl veri olmadığı için kaba ortalama; bugünkü kirayı yukarıya girersin.</p><p><b>Altın %1, dolar %0,5, BIST 100 %0,2</b> benim varsayımım; kurumunun fiyat farkına göre değiştir. PPF'de masraf yok sayıldı.</p><p><b>Satış vergisi hesapta yok:</b> 5 yıl içinde satarsan değer artış kazancı vergisi doğabilir (2026 satışlarında 150.000 TL istisna; 2027'de yeniden değerlemeyle yaklaşık 190.000 TL). Kira geliri 2026 için 58.000 TL'yi, 2027 için yaklaşık 74.000 TL'yi aşarsa beyan gerekir. 2027 rakamları ocak başındaki tebliğle kesinleşir.`, 'Bu oranlar nereden geliyor?')}
    <div style="margin-top:6px"><button class="btn ghost sm" data-act="kyKonutSifir">Varsayılana dön</button></div>`);
}
function kyNotlar(C) {
  const son = (k) => { const a = C.K.s[k]; for (let i = a.length - 1; i >= 0; i--) if (a[i] !== null && a[i] !== undefined) return kyAy(C.K.ay[i]); return '–'; };
  const konutVar = C.mevcut.includes('ist') || C.mevcut.includes('tr');
  return nasil('ky_notlar', `<b>Konut:</b> ${konutVar ? `TCMB konut fiyat endeksi bankaların kredi için yaptırdığı <b>değerleme raporlarına</b> dayanır, kalite etkisinden arındırılmıştır; gerçekleşen satış fiyatı değildir. Ekrandaki konut sonuçları bu endeksin üstüne <b>tahmini masraf ve kira</b> eklenmiş halidir; satışta doğabilecek vergi dahil değildir. Yalnız fiyat hareketini sıralamada konut satırına dokununca görürsün, oranları «Evim» sekmesinde değiştirebilirsin. Satış aylar sürebilir; PPF ve altın fonu ise günlük bozdurulur. Veri yaklaşık bir ay gecikmeli (son: ${son(C.mevcut.includes('ist') ? 'ist' : 'tr')}). Pendik gibi ilçeler için resmî endeks yok; İstanbul ortalaması kullanılır.` : 'Konut verisi şu an alınamadı.'}</p>
    <p><b>Altın:</b> ons altın × dolar/TL ÷ 31,1035, yani gram spot fiyatı. Kuyumcu ya da banka alış-satış farkı dahil değil.</p>
    <p><b>PPF:</b> 2019-2025 yılları gerçek para piyasası fonlarının ortalamasıyla düzeltildi, son aylar TLREF'ten hesaplanır; %17,5 stopaj düşülmüştür. Tek bir fon ortalamadan farklı olabilir. PPF düşük risklidir ama devlet güvencesinde değildir: Eylül 2026'da 7 portföy şirketinin 131 fonu işleme kapatıldı. Bireysel yatırımcıda fon stopajı %17,5 sürüyor; mevduattaki stopaj oranlarının süresi 31 Aralık 2026'da doluyor, yeni karar henüz yok.</p>
    <p><b>Dolar/TL:</b> kurun kendisi; faiz getirisi yok.</p>
    <p><b>BIST 100:</b> fiyat endeksi, temettü dahil değil. Endeksi doğrudan alamazsın; fon ya da ETF masrafı ayrıca vardır.</p>
    <p><b>Enflasyon:</b> TÜİK TÜFE (TCMB tablosu), son: ${son('tufe')}. Reel getiri bununla arındırılır.`, 'Veriler nasıl hesaplandı?');
}
/* ---------- sistem öbür araçların yanında ---------- */
function kySisSeri() { // { '2010-01': değer, … süren ay: bugünkü değer }. Aralık 2026 sonuna kadar kuralların geçmişe uygulanması (gecmis.json), sonrası motorun her akşam yürüttüğü canlı deneme (D.shadow)
  const G = GECMIS; if (!G || !Array.isArray(G.ay) || !G.sistem || !G.veri_sonu) return null; const cb = D.shadow && D.shadow.started ? D.shadow.start.slice(0, 7) : null, i = cb ? G.ay.indexOf(cb) : -1, e = gecmisEgri(ayar.kom()).eg, o = {}, n = i < 0 ? G.ay.length - 1 : i, a = G.ay[n], son = rpSonIsGunu(a);
  G.ay.forEach((x, i) => { if (x <= a) o[x] = e[i]; });
  if (G.veri_sonu < son) o[a] = e[n] * (1 + ppfDonem(G.veri_sonu, D.dataDate < son ? D.dataDate : son) / 100); // dosyanın son gününden sonrası: para PPF'deydi
  if (cb) { const g = golgeHarita(); let v = o[a]; for (const m of Object.keys(g).sort()) if (m > a && typeof g[m] === 'number') { v *= 1 + g[m] / 100; o[m] = v; } }
  return o;
}
const KY_SIS_SIRA = ['', 'birinci', 'ikinci', 'üçüncü', 'dördüncü', 'beşinci', 'altıncı', 'yedinci'], KY_SIS_AD = { ...KY_KISA, sis: 'Sistem' }, KY_SIS_RENK = 'var(--yan)';
function kySisYil(S) { // bu yıl şu ana kadar, TL olarak: { y, L: [[anahtar, %]], enf, ek }
  const sim = rpSim(), y = sim.slice(0, 4), a0 = `${Number(y) - 1}-12`, ay = []; for (let a = sim; a > a0; a = rpEk(a, -1)) ay.push(a); let ek = '';
  const L = ['altin', 'ppf', KY.hedef, 'usd', 'bist'].map((k) => { const s = ay.find((a) => rpDeg(k, a0, a) !== null); if (s && s !== sim) ek = s; return [k, s ? rpDeg(k, a0, s) : null]; }).concat([['sis', S[a0] && S[sim] ? (S[sim] / S[a0] - 1) * 100 : null]]).filter((x) => x[1] !== null).sort((p, q) => q[1] - p[1]);
  const t = ay.find((a) => rpDeg('tufe', a0, a) !== null); return { y, a0, sim, L, enf: t ? rpDeg('tufe', a0, t) : null, enfAy: t, ek };
}
function kySisKisa() { // Portföy › Kazanç'taki bağlantının özeti: «bu yıl +%25»
  try { const S = kySisSeri(), x = S && kySisYil(S).L.find((q) => q[0] === 'sis'); return x ? `bu yıl ${nbIsaretli(x[1])}` : 'altın, konut, dolarla'; } catch (e) { return ''; }
}
const kySisGuvenli = (C, reel) => { try { return kySisKart(C, reel); } catch (e) { console.warn('sistem kıyası', e); return ''; } }; // çizilemezse Kıyas yine açılır
function kySisKart(C, reel) { // bu yıl ve 1, 3, 5, 10 yıl yan yana; satırlar üstte seçili süreye göre sıralı, sistemin sırası öyle görülür
  const S = kySisSeri(); if (!S) return ''; const T = C.K.s.tufe, ay = C.K.ay, V = [1, 3, 5, 10].filter((y) => C.iT - 12 * y >= 0), sn = KY.donem === 'max' ? V.length - 1 : Math.max(0, V.indexOf(Number(KY.donem)));
  const al = (k, y, r) => { const b = C.iT - 12 * y; if (k !== 'sis') { const v = kyGoreli(C, k, C.iT, b, r); return isFinite(v) ? (v - 1) * 100 : null; } const x = S[ay[C.iT]], z = S[ay[b]]; return x && z ? (x / z / (r ? T[C.iT] / T[b] : 1) - 1) * 100 : null; };
  const L = ['sis'].concat(['altin', 'ppf', KY.hedef, 'usd', 'bist'].filter((k) => C.mevcut.includes(k))).map((k) => [k, V.map((y) => al(k, y, reel))]).filter((x) => x[1].every((v) => v !== null)); if (L.length < 3 || L[0][0] !== 'sis') return '';
  const sira = V.map((_, i) => L.filter((x) => x[1][i] > L[0][1][i]).length + 1), M = L.slice().sort((p, q) => q[1][sn] - p[1][sn]), Y = kySisYil(S), yS = Y.L.find((x) => x[0] === 'sis'), yP = Y.L.find((x) => x[0] === 'ppf'), f = yS && yP ? Math.round(yS[1]) - Math.round(yP[1]) : null;
  const grp = {}; sira.forEach((s, i) => { (grp[s] = grp[s] || []).push(V[i]); }); const uz = Object.keys(grp).map(Number).sort((a, b) => a - b).map((s) => `${grp[s].length > 1 ? `${grp[s].slice(0, -1).join(', ')} ve ${grp[s][grp[s].length - 1]}` : grp[s][0]} yılda ${KY_SIS_SIRA[s]}`).join(', ');
  const ne = `${f === null ? '' : f === 0 ? 'Sistem bu yıl PPF ile başa baş. ' : `Sistem bu yıl PPF'nin ${Math.abs(f)} puan ${f > 0 ? 'önünde' : 'gerisinde'}. `}${buyukHarf(uz)}.`;
  const aylik = Object.keys(S).filter((a) => a > Y.a0 && S[rpEk(a, -1)]).map((a) => [a, (S[a] / S[rpEk(a, -1)] - 1) * 100]).sort((p, q) => p[1] - q[1]), adA = (x) => `${AYLAR[Number(x[0].slice(5)) - 1].toLocaleLowerCase('tr')} (${nbIsaretli(x[1])})`, sg = D.shadow && D.shadow.started ? D.shadow : null, hs = sg ? sg.holdings || [] : null;
  const neden = aylik.length > 2 ? `Yılın en kötü ayı ${adA(aylik[0])}, en iyi ayı ${adA(aylik[aylik.length - 1])}.` : '', altinda = (sg ? sg.idle : kuralSecimi()) === 'ALTIN';
  const ben = hs && hs.length ? `Sistem şu an ${hs.length} hissede; getirisi borsayla birlikte oynar.` : `Sistem şu an hisse tutmuyor, para ${altinda ? "altın fonunda. Altınla aynı hızda kazanıyor ya da kaybediyor" : "PPF'de. PPF ile aynı hızda kazanıyor"}; fark, hisse alımı açılınca oluşur.`;
  const kon = Y.ek ? `; konut ${AYLAR[Number(Y.ek.slice(5)) - 1].toLocaleLowerCase('tr')} sonuna kadar` : '', enfN = Y.enf === null ? '' : isrt('en', `${Y.enfAy === Y.sim ? '' : `${AYLAR[Number(Y.enfAy.slice(5)) - 1].toLocaleLowerCase('tr')} sonuna kadar `}enflasyon${kon && Y.ek === Y.enfAy && Y.enfAy !== Y.sim ? '; konut da aynı aya kadar' : kon}`);
  const say = (v) => `<span class="${Math.abs(v) < 0.5 ? '' : kySinif(v)}">${Math.abs(v) < 0.5 ? '0' : `${v > 0 ? '+' : '−'}${nf(0).format(Math.abs(v))}`}</span>`;
  const nas = `<b>Sistemin rakamı gerçek sonuç değil.</b> Aralık 2026 sonuna kadarı bugünkü kuralların geçmişe uygulanmasıdır; sonrası motorun her akşam kâğıt üstünde yürüttüğü canlı denemeden gelir. 26 Aralık 2026’da kâr şartı eklenince bütün geçmiş yeni kuralla baştan hesaplandı.</p><p>Kuralları geçmişe bakarak seçtik, bu yüzden ileride daha düşük getiri bekle. Testteki en derin düşüş %${NORMAL_DUSUS} oldu.</p><p><b>Tablo:</b> ${kyAy(ay[C.iT])} sonuna kadar. Hepsinde alım satım masrafı düşülmüştür; sistemde Ayarlar’daki işlem maliyetin kullanılır (%${nf(2).format(ayar.kom() * 100)}, her alış ve satışta). Konuta tahmini kira eklenir, BIST100'de temettü yoktur.</p><p><b>Çubuklar:</b> bu yılın başından bugüne, TL olarak. Sistemde işlem masrafı düşülmüş, öbürlerinde masraf yok.</p><p>Yatırım tavsiyesi değildir.`;
  return `<div class="card" id="sistem">${kb('Sistem nerede duruyor?', { i: kyBi('sistem', nas) })}${ucSatir(ne, neden, ben)}
    ${Y.L.length >= 3 && yS ? `<h4 class="ks-h">${Y.y}, şu ana kadar <small>TL olarak</small></h4>${rpCubuk(Y.L.map(([k, v]) => [k === 'sis' ? '<b class="ks-b">Sistem</b>' : KY_SIS_AD[k], v, k === 'sis' ? KY_SIS_RENK : KY_RENK[k]]), Y.enf)}${enfN}` : ''}
    <h4 class="ks-h">Daha uzun sürede <small>${reel ? 'alım gücü' : 'TL olarak'}, %</small></h4><div class="ks-t h"><span></span>${V.map((y, i) => `<span${i === sn ? ' class="on"' : ''}>${y} yıl</span>`).join('')}</div>
    ${M.map(([k, v]) => `<div class="ks-t${k === 'sis' ? ' sis' : ''}"><span><i style="background:${k === 'sis' ? KY_SIS_RENK : KY_RENK[k]}"></i>${KY_SIS_AD[k]}</span>${v.map(say).join('')}</div>`).join('')}
    <div class="note" style="margin-top:10px">${V[sn]} yıla göre sıralı. Sistemin rakamı ${sg ? 'Aralık 2026’ya kadar geçmişe uygulama, sonrası canlı deneme' : 'geçmişe uygulamadır, gerçek sonuç değil; canlı deneme 31 Aralık’ta başlıyor'}.</div><div class="lnk-d"><a class="lnk" href="#gecmis/getiri">Sistem geçmişini aç</a><a class="lnk" href="#gecmis/karar">Nerede yanıldı, neden?</a></div></div>`;
}
function kyIvmeSatiri() {
  try {
    const sec = typeof kuralSecimi === 'function' ? kuralSecimi() : null;
    if (sec === null || sec === undefined) return '';
    return grup(`<a class="kr-git" href="#altin/karar" style="text-decoration:none"><span class="sub">Kurala göre boştaki para şu an</span><small><b>${sec === 'ALTIN' ? 'Altın fonunda' : 'PPF’de'}</b></small></a>`);
  } catch (e) { return ''; }
}

/* ---------- ekran ---------- */
/* ---------- senaryo: "şu olursa ne olur?" (tahmin değil, varsayımla hesap) ---------- */
const KY_SEN_ALAN = [['pi', 'Enflasyon %/yıl'], ['d', 'Dolar/TL artışı %/yıl'], ['g', 'Ons altın (USD) %/yıl'], ['r', 'PPF net faiz %/yıl'], ['b', 'BIST 100 %/yıl'], ['h', 'Konut fiyatı %/yıl']];
function kySenVars(C) { // başlangıç değerleri: son 12 ayın GERÇEKLEŞENLERİ (tahmin değil)
  const r12 = (k) => { const a = C.K.s[k]; if (!a) return null; const x = a[C.iT], y = a[C.iT - 12]; return (x === null || x === undefined || y === null || y === undefined) ? null : (x / y - 1) * 100; };
  const yu = (x) => x === null ? 0 : Math.round(x * 10) / 10, alt = r12('altin'), usd = r12('usd');
  return { v: 1, pi: yu(r12('tufe')), d: yu(usd), g: (alt === null || usd === null) ? 0 : yu(((1 + alt / 100) / (1 + usd / 100) - 1) * 100), r: yu(r12('ppf')), b: yu(r12('bist')), h: yu(r12('ist') !== null ? r12('ist') : r12('tr')) };
}
function kySenAyar(C) {
  const v = kySenVars(C), o = store.get('kySen', null) || {};
  Object.keys(v).forEach((k) => { if (typeof o[k] === 'number' && isFinite(o[k])) v[k] = o[k]; });
  if (![1, 2, 3, 5].includes(v.v)) v.v = 1;
  return v;
}
/* Dolar ile enflasyon birlikte hareket eder: 2018'den beri doların 12 ayda 10 puan fazla artması enflasyonu aynı sürede yaklaşık 6 puan yükseltti (3-7 arası), çoğu ilk üç ayda (EK 44) */
const KY_BAG = { orta: 0.57, az: 0.33, cok: 0.67 };
function kySenBag(C, d) { // dolar 12 ayda %d artarsa: { pi, lo, hi, b, h }; borsa ve konut, enflasyona göre son 12 aydaki yerini korur
  const v = kySenVars(C), x = Math.log((1 + d / 100) / (1 + v.d / 100)), f = (s) => ((1 + v.pi / 100) * Math.exp(s * x) - 1) * 100, yu = (q) => Math.round(q * 10) / 10, pi = f(KY_BAG.orta), k = (1 + pi / 100) / (1 + v.pi / 100), a = f(KY_BAG.az), c = f(KY_BAG.cok);
  return { pi: yu(pi), lo: Math.min(a, c), hi: Math.max(a, c), b: yu(((1 + v.b / 100) * k - 1) * 100), h: yu(((1 + v.h / 100) * k - 1) * 100) };
}
const kySenBagli = () => { const o = store.get('kySen', null); return !(o && o.bag === false); };
function kySenDolar(C) { // sürgünün altındaki cümle: enflasyon, faizin yeri, boştaki para
  const S = kySenAyar(C); if (!kySenBagli()) return '<div class="note">Kutular bağlı değil: her varsayımı ayrı ayrı sen girersin.</div>';
  const q = kySenBag(C, S.d), r = D.ppf && D.ppf.rate1m, yz = (x) => `%${nf(0).format(x)}`, ek = S.d - kySenVars(C).d, f = r ? r - q.pi : null, on = D.gold && D.gold.today && D.gold.today.ret12m > D.gold.today.ppf12;
  return `<p class="nb-so"><b>Enflasyon yaklaşık ${yz(q.pi)} olur</b>${Math.abs(ek) < 2 ? ', bugünkü gibi' : ` (${yz(q.lo)}–${nf(0).format(q.hi)} arası)`}.${f === null ? '' : f >= 0 ? ` Faiz bugünkü ${yz(r)}'${kyEk(Math.round(r)).replace('en', 'e').replace('an', 'a')} kalırsa enflasyonun ${nf(0).format(f)} puan üstünde: ${on ? 'altın kuralı sürer' : "boştaki para PPF'de kalır"}.` : ` Faiz bugünkü ${yz(r)}'${kyEk(Math.round(r)).replace('en', 'e').replace('an', 'a')} kalırsa enflasyonun ${nf(0).format(-f)} puan altında kalır: <b>sistem boştaki parayı altına geçirir.</b>`}</p>`;
}
function kySenHesap(C, S) {
  const A = kyKonutAyar(), n = S.v, enf = Math.pow(1 + S.pi / 100, n), m = (k) => kyMasrafCarpan(k, A);
  const dolar = Math.pow(1 + S.d / 100, n), altin = Math.pow(1 + S.g / 100, n) * dolar, ppf = Math.pow(1 + S.r / 100, n), bist = Math.pow(1 + S.b / 100, n);
  let konut = 1; const ay = Math.pow(1 + S.h / 100, 1 / 12), kr = kyKiraBugun() / 1200;
  for (let i = 0; i < 12 * n; i++) konut *= ay + kr;
  return [['altin', altin], ['usd', dolar], ['ppf', ppf], ['bist', bist], ['ist', konut]].map(([k, nom]) => {
    const tl = 100 * nom * m(k), re = tl / enf;
    return { k, tl, re, pct: (re / 100 - 1) * 100 };
  }).sort((p, q) => q.re - p.re);
}
function kySenSonuc(C) {
  const S = kySenAyar(C), R = kySenHesap(C, S);
  const ad = (k) => k === 'ist' ? 'Konut' : KY_AD[k];
  const sat = R.map((x) => `<div class="ky-sen"><span class="ky-ad"><i style="background:${KY_RENK[x.k]}"></i><span style="min-width:0;line-height:1.15">${ad(x.k)} <b class="${x.pct > 0 ? 'up' : 'dn'}">${x.pct > 0 ? '✓' : '✗'}</b></span></span><span>${kyNokta(x.tl)}</span><span class="${kySinif(x.pct)}">${kyNokta(x.re)}</span><span class="${kySinif(x.pct)}">${kyP(x.pct)}</span></div>`).join('');
  const f = (x) => `<span class="nw">${x >= 0 ? '+' : '−'}%${nf(1).format(Math.abs(x))}</span>`;
  return `<div class="ky-sen h"><span></span><span>TL olarak</span><span>Alım gücü</span><span>Reel</span></div>${sat}
    <div class="small sub" style="margin-top:10px">${S.v} yıl sonra. Yıllık varsayım: enflasyon %${nf(1).format(S.pi)}, dolar ${f(S.d)}, ons altın ${f(S.g)}, PPF %${nf(1).format(S.r)}, BIST ${f(S.b)}, konut ${f(S.h)}. Masraf düşüldü, konuta yılda net ${kyYz(kyKiraBugun())} kira eklendi (${kyKiraSon() ? 'senin girdiğin' : 'tahmini'}).</div>`;
}
function kySenKart(C) {
  const S = kySenAyar(C);
  const gir = ([id, et]) => `<label class="f ky-f">${et}<input class="in" data-kysen="${id}" value="${virgul(S[id], 2)}" aria-label="${et}" autocapitalize="off" autocomplete="off"></label>`;
  const ayar = `<div class="ky-sengir">${KY_SEN_ALAN.map(gir).join('')}</div>
    <div class="note" style="margin-top:8px">Başlangıç değerleri son 12 ayın <b>gerçekleşenleridir</b>, tahmin değil; kendi senaryonu yaz. Düşüş için eksi (−10) yaz. Masraf oranları ve kira «Evim» sekmesinden gelir.</div>
    <div style="margin-top:10px"><button class="btn ghost sm" data-act="kySenSifir">Son 12 ay değerlerine dön</button></div>`;
  return `<div class="card">${kb('Şu olursa ne olur?')}
    <div class="small sub" style="margin-top:-4px">Bugün koyduğun 100 TL vade sonunda ne olur? Tahmin değil, senin varsayımlarınla hesap.</div>
    <div class="seg ky-seg4" style="margin-top:12px" role="group" aria-label="Vade">${[1, 2, 3, 5].map((v) => `<button class="${S.v === v ? 'on' : ''}" aria-pressed="${S.v === v}" data-act="kySenVade" data-v="${v}">${v} yıl</button>`).join('')}</div>
    <div class="sen-d"><label class="nb-su"><span>Dolar bir yılda</span><b data-ksv>${nbIsaretli(S.d)}</b><input type="range" min="-10" max="120" step="1" value="${Math.round(S.d)}" data-kysend aria-label="Dolar bir yılda yüzde kaç artar"></label>
    <div id="kySenDolar">${kySenDolar(C)}</div>
    <div class="ev-y"><span>Öbürleri bağlı ${kyBi('senbag', "2018'den beri doların bir yılda 10 puan fazla artması, enflasyonu aynı yıl yaklaşık 6 puan yükseltti (3 ile 7 arası); çoğu ilk üç ayda geldi. 2018'den önce bu bağ çok zayıftı.</p><p>Gram altın, ons ile doların çarpımı olduğu için kendiliğinden değişir. Borsa ve konutun enflasyona göre son bir yıldaki yerini koruduğu varsayılır. Faiz bugünkü yerinde tutulur; Merkez Bankası faizi artırırsa sonuç değişir.", 'Bağlı ne demek?')}</span><div class="seg ev-2 sen-s" role="group" aria-label="Öbürleri dolara bağlı mı?">${[[1, 'Evet'], [0, 'Hayır']].map(([k, a]) => `<button class="${!!k === kySenBagli() ? 'on' : ''}" aria-pressed="${!!k === kySenBagli()}" data-act="kySenBagla" data-v="${k}">${a}</button>`).join('')}</div></div></div>
    <div id="kySenSonuc" style="margin-top:14px">${kySenSonuc(C)}</div>
    <div style="height:14px"></div>${kyDetay('sen', 'Varsayımları düzenle', ayar)}</div>`;
}

/* ---------- benim konutum (veriler yalnız bu cihazda) ---------- */
/* ---------- neyi bozdurayım? elindeki varlığın konut alım gücü, kendi geçmişine göre ---------- */
const KY_BZ = ['altin', 'ppf', 'usd', 'bist'], KY_BZ_UST = 80;
function kyBozHesap(C, k, h) {
  const a = C.K.s[k], b = C.K.s[h], T = C.iT, r = [];
  for (let i = 0; i <= T; i++) { const v = a[i] / b[i]; if (!(v > 0) || !isFinite(v)) return null; r.push(v); }
  const yz = (i) => { let n = 0; for (let j = 0; j <= i; j++) if (r[j] <= r[i]) n++; return 100 * n / (i + 1); }; // yalnız o güne kadarki aylarla
  let zi = 0; r.forEach((v, i) => { if (v > r[zi]) zi = i; });
  // karne: gösterge 80'i geçtiğinde (ilk 3 yıl geçmiş birikimi için sayılmaz) sonra ne oldu?
  const idx = [], donem = [];
  for (let i = 36; i <= T; i++) if (yz(i) >= KY_BZ_UST) { idx.push(i); const d = donem[donem.length - 1]; if (d && i - d.b <= 6) d.b = i; else donem.push({ a: i, b: i }); }
  donem.forEach((d) => { let m = d.a; for (let i = d.a; i <= d.b; i++) if (r[i] > r[m]) m = i; d.ek = (r[m] / r[d.a] - 1) * 100; d.sure = m - d.a; d.acik = d.b === T; });
  const karne = [12, 24, 36].map((w) => {
    const x = idx.filter((i) => i + w <= T).map((i) => (r[i] / r[i + w] - 1) * 100).sort((p, q) => p - q), n = x.length; // artı = konut öne geçti
    return n < 6 ? null : { n, onde: 100 * x.filter((v) => v > 0).length / n, orta: n % 2 ? x[(n - 1) / 2] : (x[n / 2 - 1] + x[n / 2]) / 2 };
  });
  const deg = (w) => T - w >= 0 ? (r[T] / r[T - w] - 1) * 100 : NaN;
  return { k, p: yz(T), zirve: C.K.ay[zi], zFark: (r[T] / r[zi] - 1) * 100, d12: deg(12), d36: deg(36), donem, karne };
}
const kyBozV = (k) => k === 'usd' ? 'Dolar' : k === 'bist' ? '<span class="nw">BIST 100</span>' : KY_AD[k];
const kyBozAd = (p) => p >= 80 ? 'elverişli' : p >= 60 ? 'ortanın üstü' : p > 40 ? 'ortada' : p > 20 ? 'ortanın altı' : 'zayıf';
function kyBozIc(C) { // { oz: tek satır özet, ic: içerik }; «Ev için şimdi mi, sonra mı?» kartının içinde açılır
  const h = KY.hedef, yer = h === 'tr' ? 'Türkiye' : 'İstanbul';
  if (!C.mevcut.includes(h)) return '';
  const R = KY_BZ.filter((k) => C.mevcut.includes(k)).map((k) => kyBozHesap(C, k, h)).filter(Boolean).sort((p, q) => q.p - p.p);
  if (R.length < 2) return '';
  const sayi = (p) => nf(0).format(Math.max(1, p)), en = R[0], kot = R[R.length - 1], AY = C.K.ay;
  const satir = R.map((x) => {
    const ad = kyBozV(x.k);
    const don = x.donem.map((d) => bks(`${kyAy(AY[d.a])}${d.acik ? ' – bugün' : d.a === d.b ? '' : ' – ' + kyAy(AY[d.b])}`, d.ek > 1 ? `${d.sure} ay daha <span class="nw">${kyP(d.ek)}</span>` : 'hemen döndü')).join('');
    const kar = x.karne.map((q, i) => q ? bks(`${i + 1} yıl sonra ev önde`, `%${nf(0).format(q.onde)}, tipik <span class="${kySinif(q.orta)}">${kyP(q.orta)}</span>`) : '').join('');
    const ic = `${bks('En güçlü olduğu ay', `${kyAy(x.zirve)}${x.zFark < -0.5 ? `, bugün <span class="dn">${kyP(x.zFark)}</span>` : ''}`)}${bks('Ev alım gücü, son 12 ay', kyD(x.d12), kySinif(x.d12))}${bks('Son 3 yıl', kyD(x.d36), kySinif(x.d36))}
      ${x.donem.length ? `<h4>${KY_BZ_UST} üstüne çıkınca evi ne kadar daha geçti?</h4>${don}<h4>O aylarda eve geçseydin</h4>${kar || '<p>Sonrasını ölçmek için henüz yeterli süre geçmedi.</p>'}` : `<p>2013'ten beri ${KY_BZ_UST} üstüne hiç çıkmadı; geçmiş karnesi yok.</p>`}`;
    return `<button class="ky-bz" ${kt('ky_bz_' + x.k, `${KY_AD[x.k]}: ${sayi(x.p)}, ${kyBozAd(x.p)}`, ic)} aria-label="${KY_AD[x.k]}: 100 üzerinden ${sayi(x.p)}, ${kyBozAd(x.p)}"><span class="ky-ad"><i style="background:${KY_RENK[x.k]}"></i><span style="min-width:0">${ad}</span></span>
      <span class="ky-bzc"><i style="left:${x.p.toFixed(1)}%"></i></span><span class="ky-bzs"><b>%${sayi(x.p)}</b><small>${kyBozAd(x.p)}</small></span></button>`;
  }).join('');
  const erken = en.donem.filter((d) => d.ek > 5).length, nD = en.donem.length;
  const uyari = en.p >= KY_BZ_UST && nD ? `<div class="ky-kutu" style="margin-top:12px"><b>Zamanlama işareti değil.</b> ${kyBozV(en.k)} bu bölgeye ${nD} kez girdi${erken ? `; ${erken === nD ? (nD === 1 ? 'o zaman' : nD === 2 ? 'ikisinde de' : 'hepsinde') : `${erken} tanesinde`} ev fiyatını bir süre daha geçmeyi sürdürdü` : ''}. Satıra dokun, karnesini gör.</div>` : `<div class="ky-kutu" style="margin-top:12px"><b>Zamanlama işareti değil.</b> Satıra dokun, geçmiş karnesini gör.</div>`;
  const nas = `<b>Yüzde:</b> %100, 2010'dan beri en çok ev alabildiği ay; %81 ise geçmişteki ayların yaklaşık %81 kadarından iyi demek. Varlıkları birbiriyle değil, her birini kendi geçmişiyle kıyaslar.</p><p><b>«Ev önde»:</b> o gün eve geçen, varlıkta kalandan iyi durumda. Karnedeki aylar iç içe geçer, ayrı dönem sayısı çok azdır; oranlar olasılık sayılmaz.</p><p>Alım satım masrafı ve kira yok. Konut ${yer} değerleme endeksidir, ilçeye göre değişir. BIST temettüsüz, dolar faizsizdir.</p><p>Yalnız ölçümdür; momentum sisteminin kurallarını değiştirmez.`;
  return { oz: `${kyBozV(en.k)} %${sayi(en.p)} elverişli`.replace('Altın', 'altın').replace('Dolar', 'dolar'), ic: `<div class="small sub">Ev alacaksan: elindeki varlık, kendi geçmişine göre bugün ne kadar ev alıyor?</div>
    <p class="ky-bzo">${yer} için en güçlü <b>${kyBozV(en.k)}</b>, en zayıf <b>${kyBozV(kot.k)}</b>.</p>
    <div class="ky-bzh"><span></span><span class="ky-bzl"><span>zayıf</span><span>elverişli</span></span><span></span></div>${satir}${uyari}${nasil('ky_boz', nas)}` };
}
function kyBenAyar() {
  const o = store.get('kyBen', null) || {}, sy = (x) => (typeof x === 'number' && isFinite(x)) ? x : null;
  return { end: KY.hedef, ay: typeof o.ay === 'string' ? o.ay : '', fiyat: sy(o.fiyat), masraf: sy(o.masraf), deger: sy(o.deger), kr: sy(o.kr), fz: sy(o.fz), vd: sy(o.vd), kira: sy(o.kira) };
}
function kyKredi(L, fz, n) { // eşit taksitli kredi; fz = aylık faiz/kâr payı %
  const i = fz / 100, q = i > 0 ? L * i / (1 - Math.pow(1 + i, -n)) : L / n;
  const kalan = (m) => m >= n ? 0 : i > 0 ? L * Math.pow(1 + i, m) - q * (Math.pow(1 + i, m) - 1) / i : L - q * m;
  return { L, n, taksit: q, kalan, toplam: q * n, yillik: (Math.pow(1 + i, 12) - 1) * 100 };
}
function kyBenHesap(C, B) {
  if (!B.ay || !(B.fiyat > 0)) return { bos: true };
  const E = B.end, EAD = E === 'tr' ? 'Türkiye' : 'İstanbul';
  if (!C.mevcut.includes(E)) return { hata: `${EAD} konut verisi şu an alınamadı.` };
  const ay = C.K.ay, A = kyKonutAyar(), s = C.K.s, t = s.tufe, T = C.iT;
  let b = ay.indexOf(B.ay), gec = false;
  if (b < 0 || b > T) { if (B.ay > ay[T]) { b = T; gec = true; } else return { hata: `Alış ayı veri aralığının (${kyAy(ay[0])} öncesi) dışında.` }; }
  const ilk = (B.masraf !== null && B.masraf >= 0) ? B.fiyat + B.masraf : B.fiyat * (1 + A.a / 100); // fiyat + masraf
  const deger = B.fiyat * s[E][T] / s[E][b], satsan = deger * (1 - A.s / 100);
  let kredi = null, eksik = false;
  if (B.kr > 0) {
    if (B.kr > B.fiyat) return { hata: 'Kredi tutarı alış fiyatından büyük olamaz.' };
    if (B.fz === null || !(B.vd >= 1)) eksik = true; else kredi = kyKredi(B.kr, B.fz, Math.round(B.vd));
  }
  // cebinden çıkanlar: peşin kısım (alış ayı) + her ay taksit (bir sonraki aydan başlar)
  const m = kredi ? Math.min(T - b, kredi.n) : 0, pesin = ilk - (kredi ? kredi.L : 0), akis = [[b, pesin]];
  for (let j = 1; j <= m; j++) akis.push([b + j, kredi.taksit]);
  const O = akis.reduce((x, [, v]) => x + v, 0), Oreel = akis.reduce((x, [i, v]) => x + v * t[T] / t[i], 0);
  const kalan = kredi ? kredi.kalan(T - b) : 0;
  const satir = [{ k: E, ad: kredi ? 'Konut (borç düşülmüş)' : `Konut (${EAD} endeksi)`, val: satsan - kalan }];
  ['altin', 'ppf', 'usd', 'bist'].forEach((k) => {
    if (!C.mevcut.includes(k) || akis.some(([i]) => s[k][i] === null || s[k][i] === undefined)) return;
    satir.push({ k, ad: KY_AD[k], val: akis.reduce((x, [i, v]) => x + v * s[k][T] / s[k][i], 0) * kyMasrafCarpan(k, A) });
  });
  satir.forEach((x) => { x.nom = (x.val / O - 1) * 100; x.re = (x.val / Oreel - 1) * 100; });
  satir.sort((p, q) => q.val - p.val);
  // kira: kirada otursaydın aynı bütçeden kira çıkar, kalanı yatırırdın (yetmezse yatırımdan çekerdin)
  let kira = null;
  if (B.kira > 0) {
    const N = T - b, ev = satsan - kalan, ky = [{ k: E, ev: true, ad: kredi ? 'Ev (borç düşülmüş)' : 'Ev', val: ev, fark: null, bitti: null }];
    ['altin', 'ppf', 'usd', 'bist'].forEach((k) => {
      if (!C.mevcut.includes(k)) return;
      const [al, sa] = kyMasrafAS(k, A), koy = (v) => v >= 0 ? v / (1 + al / 100) : v / (1 - sa / 100);
      let bk = koy(pesin), bitti = null;
      for (let i = b + 1; i <= T; i++) {
        if (s[k][i] === null || s[k][i] === undefined || !(s[k][i - 1] > 0)) return;
        bk = bk * s[k][i] / s[k][i - 1] + koy((i - b <= m ? kredi.taksit : 0) - B.kira * t[i] / t[T]);
        if (bk < 0) { bk = 0; bitti = kyAy(ay[i]); break; }
      }
      const val = bk * (1 - sa / 100); ky.push({ k, ad: KY_AD[k], val, fark: val - ev, bitti });
    });
    ky.sort((p, q) => q.val - p.val);
    kira = { ay: B.kira, N, toplam: B.kira * N, oran: B.kira * 1200 / deger, satir: ky };
  }
  let enfY = null, enfAd = '';
  if (kredi) { // kredi faizi ile aynı dönemin yıllık enflasyonu
    if (m >= 12) { enfY = (Math.pow(t[b + m] / t[b], 12 / m) - 1) * 100; enfAd = 'taksit ödediğin dönemde'; } else { enfY = (t[T] / t[T - 12] - 1) * 100; enfAd = 'son 12 ayda'; }
  }
  return { E, EAD, gec, b, O, Oreel, ilk, pesin, deger, satsan, kredi, eksik, m, kalan, enfY, enfAd, satir, kira, bas: kyAy(ay[b]), sonAy: kyAy(ay[T]), enf: (t[T] / t[b] - 1) * 100 };
}
function kyBenSonuc(C) {
  const B = kyBenAyar(), R = kyBenHesap(C, B);
  if (R.bos) return '<div class="small sub">Alış ayını ve fiyatı girince, daireni konut endeksiyle ve aynı parayı altın, PPF, dolar, borsaya koysan olacak sonuçla karşılaştırırım. Krediyi ve ödemediğin kirayı da ekleyebilirsin.</div>';
  if (R.hata) return `<div class="small dn">${R.hata}</div>`;
  const K = R.kredi, yz = (x) => '%' + nf(1).format(x);
  let kendi = '';
  if (B.deger !== null && B.deger > 0) { const fark = (B.deger / R.deger - 1) * 100; kendi = `<div class="small" style="margin-top:8px">Senin tahminin <b>${kyTL(B.deger)}</b>: endeksin hesabından <b class="${kySinif(fark)}">${kyP(fark)}</b> ${fark >= 0 ? 'yüksek' : 'düşük'}.</div>`; }
  const eksik = R.eksik ? '<div class="small" style="margin-top:8px;color:var(--amber)">Kredi hesabı için aylık oranı ve vadeyi de gir. Şimdilik peşin alınmış sayılıyor.</div>' : '';
  const Q = R.kira, st = (ad, v, ek) => `<div class="ky-krs"><span>${ad}${ek ? ` <em>${ek}</em>` : ''}</span><b>${v}</b></div>`, eksi = (v) => v >= 0.5 ? '−' + kyTL(v) : kyTL(0);
  let kredi = '';
  if (K) {
    const ucuz = K.yillik < R.enfY;
    kredi = `<div class="ky-alt">Kredi</div>${st('Aylık taksit', kyTL(K.taksit))}${st('Ödenen taksit', `${R.m} / ${K.n}`)}<div class="ky-ilr" aria-hidden="true"><i style="width:${(100 * R.m / K.n).toFixed(1)}%"></i></div>${st('Vade sonuna kadar toplam', kyTL(K.toplam))}${R.gec ? st('Peşin ödediğin', kyTL(R.pesin), 'masraf dahil') : st('Bugüne kadar cebinden çıkan', kyTL(R.O))}${Q && R.m < K.n ? st(K.taksit >= Q.ay ? 'Taksit kiradan fazla' : 'Taksit kiradan az', kyTL(Math.abs(K.taksit - Q.ay)), 'ayda') : ''}
      <div class="small" style="margin-top:8px">Kredinin yıllık maliyeti <b class="nw">${yz(K.yillik)}</b>, ${R.enfAd} yıllık enflasyon <b class="nw">${yz(R.enfY)}</b>: ${K.yillik === R.enfY ? 'başa baş.' : ucuz ? 'borç <b class="up">enflasyonun altında</b> kalıyor, yani reel olarak eriyor. Enflasyon düşerse bu avantaj azalır.' : 'borç <b class="dn">enflasyondan pahalı</b>. Enflasyon düşerse aradaki fark büyür.'}</div>`;
  }
  const bas = `<div class="ky-dok">${st('Endekse göre bugünkü değer', kyTL(R.deger))}${st('Satış masrafı', eksi(R.deger - R.satsan))}${K ? st('Kalan borç', eksi(R.kalan)) : ''}<div class="ky-krs top"><span>Satsan elinde kalan</span><b>${kyTL(R.satsan - R.kalan)}</b></div>${st(K ? 'Alış bedeli' : 'Toplam harcaman', kyTL(R.ilk), 'fiyat + masraf')}</div>${kendi}${eksik}`;
  const not = `Pendik'e özel endeks olmadığı için ${R.EAD} ortalaması kullanıldı; gerçek değer ilçeye ve daireye göre farklıdır. ${Q ? '' : 'Evde oturarak ödemediğin kira hesaba girmedi; bugünkü kirayı aşağıdaki kutuya yazarsan eklerim.'}${K ? ' Taksit eşit ödemeli hesaplandı; bankanın ödeme planıyla küçük fark olabilir.' : ''}`;
  const kiraNot = Q ? `Yazdığın kira, evin endekse göre bugünkü değerinin yılda %${nf(1).format(Q.oran)} kadarı. ` : '';
  if (R.gec) return `${bas}${kredi}<div class="small sub" style="margin-top:12px"><b>Alış ayı için veri henüz yok</b> (son verili ay ${R.sonAy}). Altın, PPF, dolar ve borsayla karşılaştırma, veri gelince kendiliğinden başlar.</div>${kyNasil('ben', kiraNot + not, 'Nasıl hesaplandı?')}`;
  if (Q) {
    const on = Q.satir.filter((x) => !x.ev && x.fark < 0).map((x) => x.ad), ge = Q.satir.filter((x) => !x.ev && x.fark >= 0).map((x) => x.ad);
    const ks = Q.satir.map((x) => `<div class="ky-bk"><span class="ky-ad"><i style="background:${KY_RENK[x.k]}"></i><span style="min-width:0;line-height:1.2">${x.ad}${x.bitti ? `<span class="ky-ve dn">para ${x.bitti} ayında biterdi</span>` : ''}</span></span><span>${kyTLk(x.val)}</span><span class="${x.ev ? '' : kySinif(x.fark)}">${x.ev ? '–' : (x.fark >= 0 ? '+' : '') + kyTLk(x.fark)}</span></div>`).join('');
    return `${bas}
    <div class="ky-alt">Kirada oturup parayı yatırsaydın?</div>
    <div class="small" style="margin-top:6px">Evin sayesinde ${Q.N} ayda, bugünün parasıyla <b>${kyTL(Q.toplam)}</b> kira ödemedin.${on.length ? ` Ev şunlardan <b class="up">önde</b>: <b>${on.join(', ')}</b>.` : ''}${ge.length ? ` Şunların <b class="dn">gerisinde</b>: <b>${ge.join(', ')}</b>.` : ''}</div>
    <div class="ky-bk h" style="margin-top:12px"><span></span><span>Bugün elinde</span><span>Eve göre fark</span></div>${ks}
    ${kredi}${kyNasil('ben', `Kirada otursaydın peşin paran (${kyTL(R.pesin)}) o varlığa girerdi; her ay ${K ? 'taksit kadar paradan kira ödenir, kalanı yatırılır, yetmezse yatırımdan çekilirdi' : 'kira yatırımdan çekilirdi'}. Geçmiş kiralar, bugünkü kiranın enflasyonla geriye götürülmüş halidir. Alım satım masrafı dahil; emlak vergisi, DASK ve büyük tamir dahil değil. ${kiraNot}${not}`, 'Nasıl hesaplandı?')}`;
  }
  const sat = R.satir.map((x) => `<div class="ky-ben"><span class="ky-ad"><i style="background:${KY_RENK[x.k]}"></i><span style="min-width:0;line-height:1.15">${x.ad} <b class="${x.re > 0 ? 'up' : 'dn'}">${x.re > 0 ? '✓' : '✗'}</b></span></span><span>${kyTLk(x.val)}</span><span class="${kySinif(x.nom)}">${kyP(x.nom)}</span><span class="${kySinif(x.re)}">${kyP(x.re)}</span></div>`).join('');
  const ayni = K ? `Diğer satırlar: peşin ödediğin ${kyTL(R.pesin)} ${R.bas} ayında, taksitler de ödendikleri aylarda o varlığa konsaydı ${R.sonAy} sonunda eline geçecek para` : `Aynı ${kyTL(R.O)} ${R.bas} ayında diğer seçeneklere konsaydı ${R.sonAy} sonunda ulaşacağı değer`;
  return `${bas}
    <div class="ky-alt">Aynı parayı başka yere koysaydın?</div>
    <div class="ky-ben h" style="margin-top:8px"><span></span><span>Bugün</span><span>Nominal</span><span>Alım gücü</span></div>${sat}
    ${kredi}${kyNasil('ben', `${ayni}; masraflar dahil. Bu dönemde enflasyon %${nf(1).format(R.enf)}. ${not}`, 'Nasıl hesaplandı?')}`;
}
function kyBenKart(C) {
  const B = kyBenAyar();
  const ayar = `<div class="ky-sengir"><label class="f ky-f">Alış ayı<input class="in" type="month" data-kyben="ay" value="${B.ay}" aria-label="Alış ayı"></label>
    <label class="f ky-f">Alış fiyatı (TL)<input class="in" inputmode="numeric" data-kyben="fiyat" value="${B.fiyat !== null ? nf(0).format(B.fiyat) : ''}" aria-label="Alış fiyatı"></label>
    <label class="f ky-f">Ödediğin masraf (TL, isteğe bağlı)<input class="in" inputmode="numeric" data-kyben="masraf" value="${B.masraf !== null ? nf(0).format(B.masraf) : ''}" aria-label="Alış masrafı" placeholder="boşsa %${nf(1).format(kyKonutAyar().a)}"></label>
    <label class="f ky-f">Bugünkü tahminin (TL, isteğe bağlı)<input class="in" inputmode="numeric" data-kyben="deger" value="${B.deger !== null ? nf(0).format(B.deger) : ''}" aria-label="Bugünkü tahmini değer"></label></div>
    <div class="ky-alt">Kredi (varsa)</div>
    <div class="ky-kgir ky-krg" style="margin-top:8px"><label class="f ky-f">Kredi tutarı (TL)<input class="in" inputmode="numeric" data-kyben="kr" value="${B.kr !== null ? nf(0).format(B.kr) : ''}" aria-label="Kredi tutarı"></label>
    <label class="f ky-f">Aylık faiz / kâr payı %<input class="in" inputmode="decimal" data-kyben="fz" value="${B.fz !== null ? virgul(B.fz, 3) : ''}" aria-label="Aylık faiz veya kâr payı yüzdesi" placeholder="2,79"></label>
    <label class="f ky-f">Vade (ay)<input class="in" inputmode="numeric" data-kyben="vd" value="${B.vd !== null ? B.vd : ''}" aria-label="Kredi vadesi, ay" placeholder="120"></label></div>
    <div class="note" style="margin-top:6px">Dosya, ekspertiz ve sigorta ücretlerini «Ödediğin masraf» kutusuna ekleyebilirsin.</div>
    <div class="ky-alt">Ödemediğin kira (isteğe bağlı)</div>
    <div class="ky-sengir" style="margin-top:8px"><label class="f ky-f" style="grid-column:1/-1">Aylık kira (bugünkü TL)<input class="in" style="max-width:180px" inputmode="numeric" data-kyben="kira" value="${B.kira !== null ? nf(0).format(B.kira) : ''}" aria-label="Ödemediğin aylık kira"></label></div>
    <div class="note" style="margin-top:6px">Benzer bir evin bugünkü aylık kirası. Evi kiraya verdiysen eline geçen net kirayı yaz. Kutu doluyken tablo «kirada oturup parayı yatırsaydın» olur; boşaltınca eskisine döner.</div>
    <div class="note" style="margin-top:8px">Girdiğin tutarlar yalnız bu cihazda saklanır, hiçbir yere gönderilmez. Tarayıcı verisini temizlersen silinir.</div>
    <div style="margin-top:10px"><button class="btn ghost sm" data-act="kyBenSifir">Bilgileri sil</button></div>`;
  const bosMu = !B.ay || !(B.fiyat > 0);
  return `<div class="card">${kb('Benim konutum')}
    <div id="kyBenSonuc" style="margin-top:-2px">${kyBenSonuc(C)}</div>
    <div style="height:12px"></div>${kyDetay('ben', bosMu ? 'Bilgilerimi gir' : 'Bilgilerimi gir ya da değiştir', ayar)}</div>`;
}

const kyAc = (sekme, ek) => () => { KY.sekme = sekme; store.set('kySekme', sekme, true); if (ek) ek(); }; // #kiyas/evim, #kiyas/fiyat gibi bağlantılar
SEK_YER.kiyas = { getiri: [null, 0, kyAc('getiri')], sistem: [null, 1, kyAc('getiri')], risk: [null, 0, kyAc('risk')], birikim: [null, 0, kyAc('birikim')], evim: [null, 0, kyAc('evim', () => evBolum('al'))], fiyat: [null, 0, kyAc('evim', () => evBolum('fiyat'))], benim: [null, 0, kyAc('evim', () => evBolum('benim'))],
  ihtimal: [null, 0, kyAc('senaryo', bolAc('senaryo', 'ihtimal'))], hesap: [null, 0, kyAc('senaryo', bolAc('senaryo', 'hesap'))], prova: [null, 0, kyAc('senaryo', bolAc('senaryo', 'kriz'))] };
const kyEkKart = (ad, C) => { try { return typeof window[ad] === 'function' ? window[ad](C) : ''; } catch (e) { console.warn(ad, e); return ''; } }; // gecmisten.js'teki kartlar; biri çizilemezse ekran yine açılır
function ekranKiyas() {
  let h = head('Kıyas', 'Hangisi alım gücünü korudu?');
  const C = kyBaglam();
  if (!C) {
    return h + '<div class="card"><div class="small sub">' + (KIYAS ? 'Kıyas verisi eksik görünüyor. Motor çalışınca dolacak.' : 'Kıyas verisi yükleniyor…') + '</div></div>';
  }
  const reel = KY.gorunum !== 'nominal', b = kyBaz(C, KY.donem), sk = KY.sekme;
  KY_A = null; KY.g = null;
  h += kySekmeler();
  if (C.eksik.length) h += `<div class="banner warn">${ICON.warn}<span>${C.eksik.map((k) => KY_AD[k]).join(', ')} verisi şu an alınamadı; ekranda yok. Motor bir sonraki çalışmada yeniden dener.</span></div>`;
  if (sk === 'getiri') {
    const oz = kyOzet(C, b, reel);
    h += `<div class="ky-ust">${kySegDonem()}<div class="ky-iki">${kySegGor(reel)}${kyDahil()}</div></div>${oz.html}` + kyGrafikKart(C, b, reel) + kySisGuvenli(C, reel) + kySiraKart(C, b, reel, oz.ist, oz.rIst) + kyEkKart('gcYilKart', C) + kyIvmeSatiri();
  } else if (sk === 'risk') h += kySiklikKart(C) + kyEkKart('gcKorumaKart', C);
  else if (sk === 'birikim') h += `<div class="ky-ust">${kySegDonem()}</div>` + kyBirKart(C);
  else if (sk === 'evim') h += evEkrani(C);
  else h += bolumlu('senaryo', 'Senaryo bölümleri', [['ihtimal', 'İhtimal', () => (typeof nbCetvel === 'function' ? nbCetvel(C) : '')], ['hesap', 'Hesapla', () => kySenKart(C)], ['kriz', 'Kriz provası', () => kyEkKart('gcKrizKart', C) + kyEkKart('gcSiklikKart', C)]]);
  h += `<div class="note ky-alt-not">${sk === 'senaryo' ? '' : kyNotlar(C) + '<br>'}Veri sonu ${kyAy(C.K.ay[C.iT])}, güncelleme ${Number(String(C.K.uretim).slice(8, 10))} ${kyAy(String(C.K.uretim).slice(0, 7))}. ${sk === 'senaryo' ? 'Senaryo hesabıdır' : 'Geçmişi gösterir'}, yatırım tavsiyesi değildir.</div>`;
  return h;
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act^="ky"]'); if (!b) return;
  const act = b.dataset.act;
  if (act === 'kySekme') { if (KY.sekme === b.dataset.v) return basaDon(); KY.sekme = b.dataset.v; store.set('kySekme', KY.sekme, true); if (window.BM_CIZ) window.BM_CIZ(); window.scrollTo(0, 0); return; }
  if (act === 'kyHedef') { KY.hedef = b.dataset.v === 'tr' ? 'tr' : 'ist'; store.set('kyHedef', KY.hedef, true); if (window.BM_CIZ) window.BM_CIZ(); return; }
  if (act === 'kyGSon') { kyGoster(null); return; }
  if (act === 'kyDonem') { KY.donem = b.dataset.v; store.set('kyDonem', KY.donem, true); }
  else if (act === 'kyGorunum') { KY.gorunum = b.dataset.v; store.set('kyGorunum', KY.gorunum, true); }
  else if (act === 'kyGizle') { const k = b.dataset.k; KY.gizli = KY.gizli.includes(k) ? KY.gizli.filter((x) => x !== k) : KY.gizli.concat(k); store.set('kyGizli', KY.gizli, true); }
  else if (act === 'kyKonutSifir') { store.set('kyKonut', null, true); KY_A = null; }
  else if (act === 'kyKiraKul') { kyKiraForm().kul = b.dataset.v === 'kira' ? 'kira' : 'otur'; }
  else if (act === 'kyKiraKaydet') {
    const F = kyKiraForm(), br = F.deger > 0 && F.kira > 0 ? kyKiraBrut(F) : NaN;
    if (!(br >= 1 && br <= 20)) { const h = document.getElementById('kyKiraOn'); if (h) h.innerHTML = isFinite(br) ? kyKiraOn() : '<span class="dn">Ev değerini ve aylık kirayı gir.</span>'; return; }
    KY.ac.kira = false; store.set('kyAc', KY.ac, true); kyKiraYaz(F.kira, F.deger, F.kul); toast('Kira kaydedildi');
  }
  else if (act === 'kyKiraSil') { store.set('kyKira', null, true); KY_A = null; KY.kf = null; }
  else if (act === 'kyKiraAyni') { const r = kyKiraSon(); if (!r) return; kyKiraYaz(r.kira, kyKiraDeger(r), r.kul); toast('Kira güncel'); }
  else if (act === 'kyKiraSonra') { const o = kyKiraKayit(), x = parseIso(bugunIso()); x.setDate(x.getDate() + 7); store.set('kyKira', { kayit: o.kayit, ertele: iso(x) }, true); }
  else if (act === 'kyKiraDegis') {
    KY.sekme = 'evim'; store.set('kySekme', 'evim', true); evBolum('benim'); KY.ac.kira = true; store.set('kyAc', KY.ac, true); KY.kf = null;
    const git = () => { const el = document.getElementById('kyKiraKart'); if (el) el.scrollIntoView({ block: 'start' }); };
    if ((location.hash || '').startsWith('#kiyas')) { if (window.BM_CIZ) window.BM_CIZ(); git(); } else { location.hash = '#kiyas'; setTimeout(git, 80); }
    return;
  }
  else if (act === 'kySenVade') { const o = store.get('kySen', null) || {}; o.v = Number(b.dataset.v); store.set('kySen', o, true); }
  else if (act === 'kySenSifir') { store.set('kySen', null, true); }
  else if (act === 'kySenBagla') { const o = store.get('kySen', null) || {}; o.bag = b.dataset.v === '1'; if (o.bag) { const C1 = kyBaglam(), q = kySenBag(C1, kySenAyar(C1).d); o.pi = q.pi; o.b = q.b; o.h = q.h; } store.set('kySen', o, true); }
  else if (act === 'kyBenSifir') { store.set('kyBen', null, true); }
  else return;
  if (window.BM_CIZ) window.BM_CIZ();
});

document.addEventListener('input', (e) => {
  const el0 = e.target;
  if (el0 && el0.matches && el0.matches('[data-kysend]')) { // dolar sürgüsü: bağlıysa enflasyon, borsa ve konut da değişir
    const o = store.get('kySen', null) || {}, C0 = kyBaglam(); o.d = Number(el0.value); if (!C0) return; if (o.bag !== false) { const q = kySenBag(C0, o.d); o.pi = q.pi; o.b = q.b; o.h = q.h; } store.set('kySen', o, true);
    const y = document.querySelector('[data-ksv]'), a = document.getElementById('kySenDolar'), h = document.getElementById('kySenSonuc'); if (y) y.textContent = nbIsaretli(o.d); if (a) a.innerHTML = kySenDolar(C0); if (h) h.innerHTML = kySenSonuc(C0);
    document.querySelectorAll('[data-kysen]').forEach((x) => { const v = kySenAyar(C0)[x.dataset.kysen]; if (v !== undefined) x.value = virgul(v, 2); }); return;
  }
  if (el0 && el0.matches && el0.matches('[data-kysen]')) { // senaryo: sonuç yerinde güncellenir, odak kaybolmaz
    const n = kySayi(el0.value);
    if (!isFinite(n) || n < -90 || n > 1000) { el0.setAttribute('aria-invalid', 'true'); return; }
    el0.removeAttribute('aria-invalid');
    const o = store.get('kySen', null) || {}; o[el0.dataset.kysen] = n; store.set('kySen', o, true);
    const C0 = kyBaglam(), h0 = document.getElementById('kySenSonuc'); if (C0 && h0) h0.innerHTML = kySenSonuc(C0);
    return;
  }
  if (el0 && el0.matches && el0.matches('[data-kyben]')) { // benim konutum
    const id = el0.dataset.kyben, o = store.get('kyBen', null) || {};
    if (id === 'ay') o.ay = el0.value || '';
    else if (id === 'fz' || id === 'vd') {
      const bosMu = el0.value.trim() === '', n = bosMu ? null : kySayi(el0.value), gecer = bosMu || (isFinite(n) && (id === 'fz' ? n >= 0 && n <= 15 : Number.isInteger(n) && n >= 1 && n <= 360));
      if (!gecer) { el0.setAttribute('aria-invalid', 'true'); return; } el0.removeAttribute('aria-invalid'); o[id] = n;
    } else { const n = kyTLOku(el0.value); if (n !== null && (!isFinite(n) || n < 0)) { el0.setAttribute('aria-invalid', 'true'); return; } el0.removeAttribute('aria-invalid'); o[id] = n; }
    store.set('kyBen', o, true); if (!kyKiraSon()) KY.kf = null;
    const C0 = kyBaglam(), h0 = document.getElementById('kyBenSonuc'); if (C0 && h0) h0.innerHTML = kyBenSonuc(C0);
    return;
  }
  if (el0 && el0.matches && el0.matches('[data-kykira]')) { // kira kontrolü formu: kaydedilene kadar taslak
    const n = kyTLOku(el0.value), F = kyKiraForm();
    if (n !== null && (!isFinite(n) || n < 0 || n > 1e11)) { el0.setAttribute('aria-invalid', 'true'); return; }
    el0.removeAttribute('aria-invalid'); F[el0.dataset.kykira] = n;
    const h0 = document.getElementById('kyKiraOn'); if (h0) h0.innerHTML = kyKiraOn(); return;
  }
  if (el0 && el0.matches && el0.matches('[data-kybir]')) { // aylık birikim tutarı
    const n = kyTLOku(el0.value);
    if (n === null || !isFinite(n) || n <= 0 || n > 1e9) { el0.setAttribute('aria-invalid', 'true'); return; }
    el0.removeAttribute('aria-invalid'); store.set('kyBir', { m: n }, true);
    const C0 = kyBaglam(), h0 = document.getElementById('kyBirSonuc'); if (C0 && h0) h0.innerHTML = kyBirSonuc(C0);
    return;
  }
  const el = e.target; if (!el || !el.matches || !el.matches('[data-kykonut]')) return;
  const n = Number(String(el.value).replace(',', '.').trim());
  if (el.value.trim() === '' || !isFinite(n) || n < 0 || n > 20) { el.setAttribute('aria-invalid', 'true'); return; }
  el.removeAttribute('aria-invalid');
  const A = kyKonutAyar(); A[el.dataset.kykonut] = n; store.set('kyKonut', A, true);
  KY_A = null;
  const C = kyBaglam(), hb = document.getElementById('kyBenSonuc');
  if (C && hb) hb.innerHTML = kyBenSonuc(C); // diğer sekmeler açılınca yeni oranla çizilir
});

// grafikte parmakla / fareyle gezme
function kyGez(e) {
  const svg = e.target.closest && e.target.closest('.ky-svg'); if (!svg || !KY.g) return;
  if (e.type === 'pointermove' && e.pointerType !== 'mouse' && !e.buttons && !e.pressure) return;
  const r = svg.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * KY.g.W;
  kyGoster(Math.max(0, Math.min(KY.g.n, Math.round((x - KY.g.SOL) / KY.g.pw * KY.g.n))));
}
document.addEventListener('pointerdown', kyGez);
document.addEventListener('pointermove', kyGez);

document.addEventListener('toggle', (e) => { const d = e.target; if (d && d.dataset && d.dataset.kyd) { KY.ac[d.dataset.kyd] = d.open; store.set('kyAc', KY.ac, true); } }, true);

EKRAN.kiyas = ekranKiyas;
kiyasYukle();
if ((location.hash || '').startsWith('#kiyas') && window.BM_CIZ) window.BM_CIZ();
