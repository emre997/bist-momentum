/* Öğren (#ogren): olaylar birbirini nasıl tetikler? Dört bölüm: neden zinciri, zaman makinesi, önce sen söyle, doğru mu bu.
   Yalnız öğretir; hiçbir alım satım kararına girmez. Sayılar ogren_veri.js (sabit), kiyas.json (aylık) ve data.json → donem.zincir (bugün) içinden gelir.
   Kullanıcının cevapları yalnız bu telefonda durur (bm.ogren), yedek dosyasına da yazılır. kiyas.js ve donem.js'ten sonra yüklenir. */
'use strict';

const OG_SEK = [['zincir', 'Zincir'], ['zaman', 'Geçmiş'], ['tahmin', 'Tahmin'], ['dogru', 'Doğru mu?']];
const OG_ALT = { zincir: 'Olaylar birbirini nasıl tetikler?', zaman: 'Geçmişte bir aya git, sen karar ver', tahmin: 'Önce sen söyle, sonra bak', dogru: 'Bildiklerini veriyle sına' };
const OG_ET = { g: ['Güçlü', 'En az 8 olayın %70’inden fazlasında tuttu ve rastgele bir döneme göre belirgin sık.'], m: ['Muhtemel', 'Çoğu kez tuttu ama kesin demek için fark ya da örnek küçük.'], b: ['Belirsiz', 'Rastgele bir dönemden ayırt edilemiyor. Bunu bilerek bir karar verilemez.'], t: ['Tutmadı', 'Beklenen, olayların azında gerçekleşti.'] };
const OG_NE = { g: ['Güçlü', 'Fiyat, haberin geldiği gün sert oynadı.'], m: ['Muhtemel', 'Haberlerde öne çıkan açıklama; başka etkenler de vardı.'], b: ['Belirsiz', 'Tek bir neden gösterilemiyor.'] };
/* olay tablosunun sütunları: [tetik adı, birim, sonuç adı, birim] */
const OG_K = { '1a': ['Faiz', 'p', 'Dolar endeksi', '%'], '1at': ['Faiz', 'p', 'Dolar endeksi', '%'], '1b': ['Dolar endeksi', '%', 'Ons', '%'], '1bt': ['Dolar endeksi', '%', 'Ons', '%'], '1c': ['Ons', '%', 'Gram, TL', '%'], '1ct': ['Ons', '%', 'Gram, TL', '%'],
  '2a': ['Dolar/TL', '%', 'Enflasyon farkı', 'p'], '2b': ['Enflasyon', 'p', 'TL faizi', 'p'], '2c': ['TL faizi', 'p', 'Kur artışı farkı', 'p'], '2d': ['Dolar/TL', '%', 'Gram altın', '%'], '2e': ['Dolar/TL', '%', 'BIST100', '%'], '2f': ['Dolar/TL', '%', 'BIST100, reel', '%'],
  '3a': ['TL faizi', 'p', 'BIST100, reel', '%'], '3b': ['TL faizi', 'p', 'Konut, reel', '%'], '3c': ['Faiz − enflasyon', 'p', 'Altın − PPF', 'p'], '3d': ['Faiz − enflasyon', 'p', 'Altın − PPF', 'p'], '3e': ['TL faizi', 'p', 'BIST100, reel', '%'],
  '4a': ['S&amp;P 500', '%', 'BIST100', '%'], '4b': ['S&amp;P 500', '%', 'Ons', '%'], '4c': ['S&amp;P 500', '%', 'Dolar/TL', '%'], '5a': ['Petrol', '%', 'Enflasyon farkı', 'p'], '5b': ['Petrol', '%', 'ABD faizi', 'p'], '5c': ['Petrol', '%', 'BIST100, reel', '%'] };
const OG_DN_GUC = new Set(['2025-03-19', '2020-03-09', '2013-06-03', '2013-04-15']); // donem.js'teki olaylardan aynı gün sert fiyat hareketi olanlar

const OG = { sekme: OG_SEK.some(([k]) => k === store.get('ogSekme', '')) ? store.get('ogSekme', 'zincir') : 'zincir', yon: {}, son: null, d: null };
const ogOku = () => { const o = store.get('ogren', null); return Object.assign({ z: {}, l: {}, d: {}, t: {}, m: [], s: null, tur: null }, o && typeof o === 'object' ? o : {}); };
const ogYaz = (o) => store.set('ogren', o, true);
const ogB = (x, b, d = 1) => (x === null || x === undefined || !isFinite(x) ? '–' : (x > 0 ? '+' : x < 0 ? '−' : '') + (b === '%' ? '%' + virgul(Math.abs(x), d) : virgul(Math.abs(x), d) + ' puan'));
const ogDol = (s, h) => { const [n, k, baz] = OG_H[h]; return s.replace(/\{n\}/g, n).replace(/\{hit\}/g, k).replace(/\{kal\}/g, n - k).replace(/\{baz\}/g, baz); };
const ogEt = (e, T = OG_ET) => `<span class="og-e ${e}">${T[e][0]}</span>`;
const ogAy = (t) => `${AYLAR[Number(t.slice(5, 7)) - 1]} ${t.slice(0, 4)}`;
const ogGunFark = (a, b) => Math.round((parseIso(b) - parseIso(a)) / 864e5);
const ogCizDurarak = () => { const y = window.scrollY; if (window.BM_CIZ) window.BM_CIZ(); window.scrollTo(0, y); };

/* ---------- zincir ---------- */
const ogSimdi = (v) => { const z = D && D.donem && D.donem.zincir, x = z ? z[v] : null; return x === undefined ? null : x; };
const ogAcik = (Y) => { const x = ogSimdi(Y.v); return x === null ? null : Y.e === 0 ? (Y.y > 0 ? x >= 0 : x < 0) : Y.y > 0 ? x >= Y.e : x <= Y.e; };
const ogHalkalar = (Y) => [...(Y.dal ? Y.dal.L : []), ...Y.L, ...(Y.dal2 ? Y.dal2.L : [])]; // ekrandaki sırayla
const ogYon = (z) => z.yon.find((y) => y.id === OG.yon[z.id]) || z.yon.find((y) => ogAcik(y)) || z.yon[0];
const ogBul = (h) => { for (const z of OG_Z) for (const y of z.yon) for (const l of ogHalkalar(y)) if (l.h === h) return { z, y, l }; return null; };
function ogTuttu(h, sec) { // tahmin geçmişin çoğuyla uyuşuyor mu: true / false / null (yazı tura)
  const [n, k] = OG_H[h], o = k / n; return o > .4 && o < .6 ? null : (o >= .6) === (sec === 0);
}
function ogMini(Y) { // satırdaki küçük zincir: düz çizgi güçlü, ince muhtemel, kesikli belirsiz, kopuk tutmadı
  const L = ogHalkalar(Y).slice(0, 6);
  return `<span class="og-mini" aria-hidden="true"><i></i>${L.map((l) => `<u class="${OG_H[l.h][3]}"></u><i></i>`).join('')}</span>`;
}
function ogZincirListe() {
  const S = OG_Z.map((z) => ({ z, y: z.yon.find((y) => ogAcik(y)) })), var_ = OG_Z.some((z) => ogSimdi(z.yon[0].v) !== null);
  const satir = ({ z, y }) => { const Y = y || z.yon[0], x = ogSimdi(Y.v); return `<a class="og-z" href="#ogren/${z.id}"><b>${z.ad}</b><span>${y ? `${Y.bas}: ${ogB(x, Y.b)}` : x === null ? Y.olc : `${z.kisa} şu an ${ogB(x, Y.b)}`}</span>${ogMini(Y)}</a>`; };
  const ac = S.filter((s) => s.y), kap = S.filter((s) => !s.y);
  return `${ac.length ? `<div class="card">${kb('Şu an çalışan zincirler', { i: bi('ogacik', 'Çalışan zincir ne demek?', '<p>Zinciri başlatan olay şu an yaşanıyor. Örneğin ABD’nin 10 yıllık faizi son 1 yılda yarım puandan fazla arttıysa “ABD faizi” zinciri çalışıyor sayılır.</p><p>Çalışması, sonunun mutlaka geleceği anlamına gelmez; hangi halkanın kaç kez tuttuğunu içeride görürsün.</p>'), sag: String(ac.length) })}${ac.map(satir).join('')}</div>` : ''}
    <div class="card">${kb(ac.length ? 'Şu an sakin olanlar' : 'Zincirler', { sag: String(kap.length) })}${var_ ? '' : '<div class="small sub" style="margin:-4px 0 8px">Bugünkü değerler motorun bir sonraki çalışmasında gelecek.</div>'}${kap.map(satir).join('')}</div>
    <div class="og-lej"><span><u class="g"></u>Güçlü</span><span><u class="m"></u>Muhtemel</span><span><u class="b"></u>Belirsiz</span><span><u class="t"></u>Tutmadı</span></div>`;
}
function ogHalkaKutu(l) {
  const [n, k, baz, et, ev] = OG_H[l.h], K = OG_K[l.h];
  const olay = ev.slice().reverse().map((e) => `<div class="og-ol"><span>${dnAy(e[0])}</span><span>${ogB(e[1], K[1])}</span><span>${ogB(e[2], K[3])}</span><i class="${e[3] ? 'v' : ''}" aria-label="${e[3] ? 'tuttu' : 'tutmadı'}"></i></div>`).join('');
  return `<p><b>Neden beklenir?</b> ${ogDol(l.neden, l.h)}</p><p><b>Neden kopabilir?</b> ${ogDol(l.kop, l.h)}</p>
    ${bks('Tuttu', `${k}/${n}`, '', l.ne ? `${l.ne}, ${l.sure}` : l.sure)}${bks('Rastgele bir dönemde', `%${baz}`, '', 'tetik olmadan ne sıklıkta oluyor')}${bks('Kanıt', OG_ET[et][0], '', OG_ET[et][1])}
    <h4>Bütün olaylar</h4><div class="og-ol h"><span></span><span>${K[0]}</span><span>${K[2]}</span><i class="b"></i></div>${olay}`;
}
function ogHalka(l, acik, cls) { // bir halka: beklenen sonuç, kaç kez tuttu, bugün ne durumda
  const [n, k, baz, et, ev] = OG_H[l.h], x = acik && l.v ? ogSimdi(l.v) : null, b = OG_K[l.h][3], o = ogOku().l[l.h];
  const uy = x === null || Math.abs(x) < .05 ? null : (x > 0) === (l.yon > 0), son = OG.son === l.h && o ? ogTuttu(l.h, o.c) : undefined;
  const cvp = son === undefined ? '' : `<span class="og-c">${son === null ? `“${l.sec[o.c]}” dedin. Geçmiş yarı yarıya: iki cevap da savunulur.` : son ? `“${l.sec[o.c]}” dedin. Geçmişin çoğu da böyle.` : `“${l.sec[o.c]}” dedin. Geçmişin çoğu tersini gösterdi.`}</span>`;
  return `<button class="og-h ${et}${cls}" ${kt('og_' + l.h, l.ad, () => ogHalkaKutu(l))}><i class="og-n"></i><span class="og-u"><b>${l.ad}</b>${ogEt(et)}</span>
    <span class="og-i" aria-hidden="true">${ev.map((e) => `<i class="${e[3] ? 'v' : ''}"></i>`).join('')}</span><span class="og-a"><b>${k}/${n}</b> tuttu, rastgele dönemde %${baz}</span>
    ${x === null ? '' : `<span class="og-s">Şu an ${ogB(x, b)}${uy === null ? '' : uy ? ': zincire uyuyor' : ': zincire uymuyor'}</span>`}${cvp}</button>`;
}
function ogSoru(l, kalan, cls) {
  return `<div class="og-h soru${cls}"><i class="og-n"></i><span class="og-u"><b>${l.soru}</b></span><div class="grid2">${l.sec.map((s, i) => `<button class="btn ghost sm" data-act="ogTah" data-h="${l.h}" data-v="${i}">${s}</button>`).join('')}</div>${kalan ? `<span class="og-a">Sonra ${kalan} halka daha var.</span>` : ''}</div>`;
}
function ogZincirDetay(z) {
  const Y = ogYon(z), O = ogOku(), a = ogAcik(Y), x = ogSimdi(Y.v), H = ogHalkalar(Y), hep = !!O.z[z.id + '.' + Y.id];
  const ilk = hep ? -1 : H.findIndex((l) => !O.l[l.h]), kalan = ilk < 0 ? 0 : H.length - ilk - 1, bitti = ilk < 0;
  // al: bu parçadan bir sonrakine inen çizginin türü (g m b t = halkanın kanıtı, d = yan dalların gövdesi)
  const gorun = (l) => { const j = H.indexOf(l); return bitti || j <= ilk; }, guc = (l) => (!bitti && H.indexOf(l) === ilk ? 'b' : OG_H[l.h][3]);
  const yaz = (l, cls) => { const j = H.indexOf(l); return bitti || j < ilk ? ogHalka(l, a, cls) : j === ilk ? ogSoru(l, kalan, cls) : ''; };
  const dal = (d, sur) => (d && gorun(d.L[0]) ? `<div class="og-dal${sur ? ' sur' : ''}"><h3>${d.ad}</h3>${d.L.map((l) => yaz(l, '')).join('')}</div>` : '');
  const L0 = Y.L.length && gorun(Y.L[0]) ? Y.L[0] : null, d2 = dal(Y.dal2, false), d1 = dal(Y.dal, !!L0);
  const cz = Y.L.map((l, i) => { const n = Y.L[i + 1], al = n ? (gorun(n) ? guc(n) : '') : d2 ? 'd' : ''; return yaz(l, al ? ' al-' + al : ''); }).join(''), altB = d1 ? 'd' : L0 ? guc(L0) : '';
  return `<div class="card">${kb(z.ad)}
    ${z.yon.length > 1 ? `<div class="seg">${z.yon.map((y) => `<button class="${y === Y ? 'on' : ''}" aria-pressed="${y === Y}" data-act="ogYon" data-z="${z.id}" data-v="${y.id}">${y.ad}</button>`).join('')}</div>` : ''}
    <div class="og-zn"><div class="og-h bas${a ? ' on' : ''}${altB ? ' al-' + altB : ''}"><i class="og-n"></i><span class="og-u"><b>${Y.bas}</b></span><span class="og-a">${Y.olc}</span>${x === null ? '' : `<span class="og-s">Şu an ${ogB(x, Y.b)}${a ? ': zincir çalışıyor' : ''}</span>`}</div>
      ${d1}${d1 && L0 ? `<div class="og-ara al-${guc(L0)}">Arkasından</div>` : ''}${cz}${d2}</div>
    ${bitti ? nasil('ogolcum', `Her halka ayrı ölçüldü: olay başladığı ay ne oldu, sonra ne oldu? 2003 – ${ogAy(OG_SON)} arası aylık veri (konut 2010’dan beri). Birbirine 1 yıldan yakın aynı tür olaylar tek sayılır.</p><p>Küçük kareler olaylardır, soldan sağa eskiden yeniye: dolu olan tuttu, boş olan tutmadı.</p><p><b>Güçlü</b> demek için en az 8 olay, %70 isabet ve rastgele bir döneme göre 20 puan fark aranıyor. Bu ölçüler sonuçlara bakılmadan önce yazıldı.</p><p>Az sayıda olay var. Birlikte olmak, birinin ötekine yol açtığını tek başına kanıtlamaz.`, 'Nasıl ölçüldü?') : `<button class="lnk" data-act="ogHep" data-v="${z.id}.${Y.id}">Tahmin etmeden hepsini göster</button>`}</div>
    ${bitti ? `<div class="card">${kb('Zincir nerede kopuyor?')}<p class="og-p">${Y.kopuk}</p><h4 class="dn-h">Sistem için anlamı</h4><p class="og-p sub">${Y.sistem}</p></div>` : ''}`;
}

/* ---------- zaman makinesi ---------- */
const OG_V = [['bist', 'Hisse (BIST100)', 'Borsa'], ['altin', 'Gram altın', 'Altın'], ['ppf', 'PPF', 'PPF'], ['usd', 'Dolar', 'Dolar']];
function ogDizi(C) { // Ağustos 2000'den bugüne aylık seriler; o: Ocak 2010'un sırası
  const d = {}; for (const k of ['bist', 'altin', 'ppf', 'usd', 'tufe']) { d[k] = kyUzunDizi(C, k); if (!d[k]) return null; } d.o = d.tufe.length - C.iT - 1; return d;
}
function ogHavuz(C, d) { const r = []; for (let i = 0; i <= C.iT - 12 && i < OG_S.m.length; i++) if (OG_V.every(([k]) => d[k][d.o + i] > 0 && d[k][d.o + i + 12] > 0)) r.push(i); return r; }
function ogYeniTur(C, d, O) { // son oynanan aylardan uzak, rastgele bir ay
  const H = ogHavuz(C, d); if (!H.length) return null;
  const son = O.m.slice(-14).map((x) => C.K.ay.indexOf(x[0])), uz = H.filter((i) => son.every((j) => Math.abs(i - j) > 4)), P = uz.length ? uz : H;
  return { ay: C.K.ay[P[Math.floor(Math.random() * P.length)]], c: null };
}
const ogGet = (a, i, j) => (a[j] / a[i] - 1) * 100;
function ogBilgi(d, u) { // o ay sonunda bilinenler: enflasyon bir ay gecikmeli
  const p = d.ppf, f = (Math.pow(p[u] / p[u - 1], 12) - 1) * 100, e = ogGet(d.tufe, u - 13, u - 1); return { f, e, r: f - e };
}
function ogGrafik(d, u, ileri) { // karar günü = 100; ileri: sonraki 12 ay da çizilir
  const W = 330, Hh = 168, bas = u - 24, son = ileri ? u + 12 : u, n = son - bas, S = [['ppf', 'var(--k-ppf)'], ['usd', 'var(--k-usd)'], ['altin', 'var(--k-altin)'], ['bist', 'var(--txt)']].map(([k, r]) => ({ k, r, v: Array.from({ length: n + 1 }, (_, i) => Math.log(d[k][bas + i] / d[k][u])) }));
  const tum = S.flatMap((s) => s.v), lo = Math.min(...tum), hi = Math.max(...tum), pay = (hi - lo) * .06 || .05, X = (i) => (i / n * (W - 8) + 2).toFixed(1), Y = (v) => (Hh - (v - lo + pay) / (hi - lo + 2 * pay) * Hh).toFixed(1), kx = X(24);
  return `<svg class="og-gr" viewBox="0 0 ${W} ${Hh + 20}" width="100%" role="img" aria-label="Borsa, altın, dolar ve PPF: karar gününden önceki 2 yıl${ileri ? ' ve sonraki 1 yıl' : ''}">${ileri ? `<rect x="${kx}" y="0" width="${(W - kx).toFixed(1)}" height="${Hh}" style="fill:var(--surf2)"/>` : ''}<line x1="0" x2="${W}" y1="${Y(0)}" y2="${Y(0)}" style="stroke:var(--line)"/>
    ${S.map((s) => `<polyline points="${s.v.map((v, i) => `${X(i)},${Y(v)}`).join(' ')}" fill="none" style="stroke:${s.r}" stroke-width="${s.k === 'ppf' ? 1.6 : 2.2}" stroke-linejoin="round" stroke-linecap="round"/>`).join('')}
    <line x1="${kx}" x2="${kx}" y1="0" y2="${Hh}" style="stroke:var(--red)" stroke-width="1.6"/><text class="eks" x="0" y="${Hh + 15}">2 yıl önce</text><text class="eks" x="${ileri ? kx : W}" y="${Hh + 15}" text-anchor="${ileri ? 'middle' : 'end'}">karar günü</text>${ileri ? `<text class="eks" x="${W}" y="${Hh + 15}" text-anchor="end">1 yıl sonra</text>` : ''}</svg>
    <div class="og-lj">${[['bist', 'var(--txt)', 'Borsa'], ['altin', 'var(--k-altin)', 'Gram altın'], ['usd', 'var(--k-usd)', 'Dolar'], ['ppf', 'var(--k-ppf)', 'PPF']].map(([, r, a]) => `<span><i style="background:${r}"></i>${a}</span>`).join('')}</div>`;
}
function ogOlaylar(a, b) { // iki ay sonu arasındaki kayıtlı olaylar, eskiden yeniye
  const L = OG_O.map(([t, et, ad, m, u]) => ({ t, et, ad, m, u })), ek = (S, on) => { for (const t of Object.keys(S)) { const [tur, ad, m, u] = S[t]; if (tur === 'y') continue; L.push({ t, et: OG_DN_GUC.has(t) ? 'g' : 'm', ad: ad || on, m, u }); } };
  if (typeof DN_BORSA !== 'undefined') ek(DN_BORSA, 'Borsa zayıfladı'); if (typeof DN_ALTIN !== 'undefined') ek(DN_ALTIN, 'Altında sert düşüş');
  return L.filter((o) => o.t.slice(0, 7) > a && o.t.slice(0, 7) <= b).sort((x, y) => (x.t < y.t ? -1 : 1));
}
function ogSistem(ay, C) { // geçmişe uygulanmış sistem: o ay ne durumdaydı, sonraki 12 ayda ne getirdi
  const i = C.K.ay.indexOf(ay), h = OG_S.h[i], m = OG_S.m[i] === '1', al = OG_S.a[i] === '1'; let g = null;
  if (GECMIS && GECMIS.ay) { const j = GECMIS.ay.indexOf(ay), eg = j >= 0 && j + 12 < GECMIS.ay.length ? gecmisEgri(ayar.kom()).eg : null; if (eg) g = (eg[j + 12] / eg[j] - 1) * 100; }
  const s12 = OG_S.h.slice(i + 1, i + 13), ort = s12.length ? s12.reduce((a, b) => a + b, 0) / s12.length : null, yer = al ? 'altın fonunda' : 'PPF’de';
  const soz = !m ? `Borsa zayıftı: sistem hisse almadı, para ${yer} bekledi.` : h >= 95 ? 'Borsa güçlüydü: paranın tamamı hissedeydi.' : `Borsa güçlüydü: paranın %${h} kadarı hissedeydi, kalanı ${yer} bekledi.`;
  return { g, soz: `${soz}${ort === null ? '' : ` Sonraki 12 ayın ortalamasında paranın %${Math.round(ort)} kadarı hissede kaldı.`}` };
}
function ogZaman() {
  const C = typeof kyBaglam === 'function' ? kyBaglam() : null, d = C && ogDizi(C); if (!d) return '<div class="card"><div class="small sub">Kıyas verisi yükleniyor. Gelince burada bir ay açılacak.</div></div>';
  if (!GECMIS) gecmisYukle();
  const O = ogOku(); let T = O.tur, i = T ? C.K.ay.indexOf(T.ay) : -1;
  if (i < 0 || i > C.iT - 12) { T = O.tur = ogYeniTur(C, d, O); if (!T) return ''; ogYaz(O); i = C.K.ay.indexOf(T.ay); }
  const u = d.o + i, B = ogBilgi(d, u), m = OG_S.m[i] === '1', y1 = (k) => ogGet(d[k], u - 12, u), acik = !!T.c;
  const bilgi = `<div class="og-b">${[['Enflasyon, yıllık', '%' + virgul(B.e, 0)], ['PPF faizi, yıllık', '%' + virgul(B.f, 0)], ['Borsa', m ? 'Güçlü' : 'Zayıf'], ['Borsa, 1 yılda', ogB(y1('bist'), '%', 0)], ['Altın, 1 yılda', ogB(y1('altin'), '%', 0)], ['Dolar, 1 yılda', ogB(y1('usd'), '%', 0)]].map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('')}</div>`;
  if (!acik) return `<div class="card">${kb('Gizli bir aydasın', { i: bi('ogzm', 'Nasıl oynanır?', '<p>2010’dan bugüne rastgele bir ay sonuna götürüldün. Tarih gizli. O gün bilinen rakamlar ve önceki 2 yılın gidişi aşağıda.</p><p>Paranı sonraki 1 yıl için nereye koyacağını seç. Sonra tarih, gerçekte ne olduğu, neden olduğu ve sistemin o gün ne yaptığı açılır.</p><p>“Güçlü” ve “zayıf”, borsanın 200 günlük ortalamasının üstünde ya da altında olduğunu söyler.</p>') })}
    ${ogGrafik(d, u, false)}${bilgi}<h4 class="dn-h">Paranı sonraki 1 yıl nereye koyardın?</h4><div class="grid2">${OG_V.map(([k, ad]) => `<button class="btn ghost" data-act="ogSec" data-v="${k}">${ad}</button>`).join('')}</div></div>${ogDefter(C, d, O)}`;
  const t12 = ogGet(d.tufe, u, u + 12), R = OG_V.map(([k, ad]) => ({ k, ad, g: ogGet(d[k], u, u + 12) })), S = ogSistem(T.ay, C);
  if (S.g !== null) R.push({ k: 'sis', ad: 'Sistem', g: S.g });
  R.sort((a, b) => b.g - a.g); const mx = Math.max(...R.map((r) => Math.abs(r.g)), 1), son = C.K.ay[i + 12], P = R.filter((r) => r.k !== 'sis'), sira = P.findIndex((r) => r.k === T.c) + 1, L = ogOlaylar(ogAyKay(T.ay, -2), son); // son bir iki aydaki olay da sonraki yılı etkiler
  const soz = sira === 1 ? 'En iyi yeri seçtin.' : sira === 4 ? 'Seçimin dördünün en kötüsüydü.' : `Seçimin dört seçenek içinde ${sira}. oldu.`;
  return `<div class="card">${kb(ogAy(T.ay), { sag: `sonuç: ${ogAy(son)}` })}${ogGrafik(d, u, true)}<p class="og-p" style="margin-top:14px"><b>${soz}</b> O yıl enflasyon %${virgul(t12, 0)} oldu.</p>
      <div class="og-r h"><span></span><span></span><span>1 yılda</span><span>Alım gücü</span></div>${R.map((r) => { const re = ((1 + r.g / 100) / (1 + t12 / 100) - 1) * 100; return `<div class="og-r${r.k === T.c ? ' sen' : ''}"><span>${r.ad}${r.k === T.c ? '<em>senin seçimin</em>' : ''}</span><span class="og-cb"><i class="${r.g < 0 ? 'as' : ''}" style="width:${Math.max(2, Math.abs(r.g) / mx * 100).toFixed(1)}%"></i></span><span>${ogB(r.g, '%', 0)}</span><span class="${dnR(re)}">${ogB(re, '%', 0)}</span></div>`; }).join('')}
      <button class="btn og-yeni" data-act="ogYeni">Başka bir aya git</button></div>
    <div class="card">${kb('Neden böyle oldu?', { i: bi('ogne', 'Bu nedenler nereden geliyor?', `<p>Dönemin haberlerinden elle yazıldı. Sonradan bakınca her şey olduğundan net görünür; o gün yaşayanlar bunu bilmiyordu.</p>${['g', 'm'].map((e) => bks(OG_NE[e][0], '', '', OG_NE[e][1])).join('')}`) })}${L.length ? L.map((o) => `<div class="og-o"><div><b>${o.ad}</b>${ogEt(o.et, OG_NE)}</div><p><em>${kisaTarih(o.t)} ${o.t.slice(0, 4)}.</em> ${o.m}${o.u ? ` <a class="dn-l" href="${esc(o.u)}" target="_blank" rel="noopener">kaynak</a>` : ''}</p></div>`).join('') : '<p class="og-p sub">Bu yıl için kayıtlı büyük bir olay yok. Fiyatı tek bir habere bağlamak zor; bu da sık görülen bir durum.</p>'}</div>
    <div class="card">${kb('Sistem ne yaptı?')}<p class="og-p">${S.soz}</p>${S.g === null ? '' : `<p class="og-p sub" style="margin-top:6px">Sonuç ${ogB(S.g, '%', 0)}. Geçmişe uygulanmış hesaptır, gerçek işlem değildir.</p>`}</div>${ogDefter(C, d, O)}`;
}
function ogDefter(C, d, O) { // birikmiş turlar: seçimlerin sonucu, sistem ve hep PPF ile yan yana
  const M = O.m.map(([ay, c]) => { const i = C.K.ay.indexOf(ay); if (i < 0 || i > C.iT - 12) return null; const u = d.o + i, g = (k) => ogGet(d[k], u, u + 12), en = Math.max(...OG_V.map(([k]) => g(k))), S = ogSistem(ay, C); return { ay, c, g: g(c), p: g('ppf'), s: S.g, en: g(c) === en }; }).filter(Boolean);
  if (!M.length) return ''; const ort = (f) => { const a = M.map(f).filter((x) => x !== null); return a.length ? a.reduce((x, y) => x + y, 0) / a.length : null; }, n = M.length;
  return `<div class="card">${kb('Defterin', { sag: `${n} tur` })}${n < 5 ? `<p class="og-p sub">En iyi yeri ${M.filter((x) => x.en).length} kez seçtin. Karşılaştırma 5 turdan sonra açılır; ${5 - n} tur kaldı.</p>` : `${bks('En iyi yeri seçtin', `${M.filter((x) => x.en).length}/${n}`, '', 'rastgele seçen dörtte birini tutturur')}${bks('Seçimlerinin ortalaması', ogB(ort((x) => x.g), '%', 0), '', '1 yıllık getiri')}${ort((x) => x.s) === null ? '' : bks('Sistem aynı aylarda', ogB(ort((x) => x.s), '%', 0))}${bks('Hep PPF deseydin', ogB(ort((x) => x.p), '%', 0))}<p class="note" style="margin-top:8px">${n < 20 ? 'Tur sayısı az: fark büyük ölçüde şans olabilir.' : 'Aylar birbirine yakın düşebilir; yine de şansın payı var.'}</p>`}</div>`;
}

/* ---------- önce sen söyle ---------- */
const OG_P = [[10, 'Hayır'], [30, 'Sanmam'], [50, 'Yarı'], [70, 'Sanırım'], [90, 'Evet']];
const OG_TS = [['bist', (a) => `BIST100 ${a} ayını artıda kapatır mı?`], ['altin', (a) => `Gram altın ${a} ayında yükselir mi?`], ['usd', (a) => `Dolar/TL ${a} ayında %2’den fazla artar mı?`], ['enf', (a, o) => `Aylık enflasyon ${a} ayında, ${o} ayındakinden yüksek çıkar mı?`], ['altppf', (a) => `Gram altın ${a} ayında PPF’yi geçer mi?`]];
const ogAyKay = (t, k) => { const x = Number(t.slice(0, 4)) * 12 + Number(t.slice(5, 7)) - 1 + k; return `${Math.floor(x / 12)}-${String(x % 12 + 1).padStart(2, '0')}`; };
const ogAyAd = (t) => AYLAR[Number(t.slice(5, 7)) - 1].toLocaleLowerCase('tr-TR');
function ogSonuc(k, i) { // ay sırası i için gerçekleşti mi: 1 / 0 / null (veri yok)
  const s = KIYAS.s, v = (a, j) => { const x = s[a] && j >= 0 ? s[a][j] : null; return x === undefined ? null : x; }, r = (a, j) => { const p = v(a, j), q = v(a, j - 1); return p === null || q === null ? null : p / q - 1; };
  if (k === 'enf') { const a = r('tufe', i), b = r('tufe', i - 1); return a === null || b === null ? null : a > b ? 1 : 0; }
  if (k === 'altppf') { const a = r('altin', i), b = r('ppf', i); return a === null || b === null ? null : a > b ? 1 : 0; }
  const a = r(k, i); return a === null ? null : a > (k === 'usd' ? .02 : 0) ? 1 : 0;
}
function ogSiklik(k, once) { let n = 0, e = 0; for (let i = 1; i < once; i++) { const x = ogSonuc(k, i); if (x !== null) { n++; e += x; } } return n ? e / n * 100 : null; }
const ogHedef = () => (D && D.nextMonthEnd ? { ay: ogAyKay(D.nextMonthEnd, 1), kilit: D.nextMonthEnd } : null);
const ogPuan = (p, s) => 100 - (p / 100 - s) * (p / 100 - s) * 100;
function ogSonuclar(O) { // sonucu belli olan tahminler
  if (!KIYAS || !KIYAS.ay) return []; const r = [];
  for (const ay of Object.keys(O.t).sort()) { const i = KIYAS.ay.indexOf(ay); if (i < 1) continue; const T = O.t[ay], S = OG_TS.map(([k]) => (T[k] === undefined ? undefined : { k, p: T[k], s: ogSonuc(k, i), b: ogSiklik(k, i) })).filter(Boolean); if (S.length && S.every((x) => x.s !== null)) r.push({ ay, S, g: !!T.g }); }
  return r;
}
function ogTahmin() {
  const H = ogHedef(); if (!KIYAS || !KIYAS.ay || !H) return '<div class="card"><div class="small sub">Kıyas verisi yükleniyor.</div></div>';
  const O = ogOku(), T = O.t[H.ay] || {}, a = ogAyAd(H.ay), o = ogAyAd(ogAyKay(H.ay, -1)), n = OG_TS.filter(([k]) => T[k] !== undefined).length;
  const satir = ([k, f]) => { const c = T[k], b = c === undefined ? null : ogSiklik(k, KIYAS.ay.length); return `<div class="og-t"><p>${f(a, o)}</p><div class="seg og-5">${OG_P.map(([p, ad]) => `<button class="${c === p ? 'on' : ''}" aria-pressed="${c === p}" data-act="ogP" data-k="${k}" data-v="${p}">${ad}<small>%${p}</small></button>`).join('')}</div>${b === null ? '' : `<span class="og-a">2010’dan beri ayların %${Math.round(b)}’${sonEk(Math.round(b))} oldu.</span>`}</div>`; };
  const R = ogSonuclar(O), tum = R.flatMap((x) => x.S); let sonuc = '';
  if (tum.length) {
    const p = (L, f) => L.reduce((x, y) => x + f(y), 0) / L.length, em = tum.filter((x) => x.p === 10 || x.p === 90), sa = tum.filter((x) => x.p === 30 || x.p === 70), tut = (L) => L.filter((x) => (x.p > 50) === (x.s === 1)).length;
    const yorum = em.length < 10 ? `“Evet” ya da “Hayır” dediğin tahminler 10’u geçince, kendine fazla güvenip güvenmediğini de yazacağım (şimdi ${em.length}).` : tut(em) / em.length < .75 ? `Çok emin olduğun ${em.length} tahminin ${tut(em)} tanesi tuttu. %90 emin olan biri ${Math.round(em.length * .9)} tanesini tutturmalıydı: kendine fazla güveniyorsun.` : `Çok emin olduğun ${em.length} tahminin ${tut(em)} tanesi tuttu. Güvenin isabetinle uyumlu.`;
    sonuc = `<div class="card">${kb('Ne kadar tuttu?', { i: bi('ogpuan', 'Puan nasıl hesaplanıyor?', '<p>Tam emin olup bilirsen 99, tam emin olup yanılırsan 19 puan alırsın. Hep “yarı” diyen 75 alır.</p><p>Yani 75’in üstü yazı turadan iyi demek. Emin olmadığın yerde bunu söylemek puan kazandırır.</p>'), sag: `${tum.length} tahmin` })}${bks('Puanın', virgul(p(tum, (x) => ogPuan(x.p, x.s)), 0), '', 'hep “yarı” diyen 75 alır')}${bks('Geçmiş sıklığı söyleseydin', virgul(p(tum, (x) => ogPuan(x.b, x.s)), 0), '', 'geçmeye çalıştığın çıta')}${em.length ? bks('Çok emin oldukların', `${tut(em)}/${em.length}`) : ''}${sa.length ? bks('Az emin oldukların', `${tut(sa)}/${sa.length}`) : ''}<p class="note" style="margin-top:8px">${yorum}</p>
      ${R.slice().reverse().slice(0, 6).map((x) => `<div class="og-ts"><b>${ogAy(x.ay)}</b>${x.S.map((s) => `<span><i class="${(s.p > 50) === (s.s === 1) && s.p !== 50 ? 'v' : ''}"></i>${{ bist: 'Borsa', altin: 'Altın', usd: 'Dolar', enf: 'Enflasyon', altppf: 'Altın-PPF' }[s.k]}: sen %${s.p}, ${s.s ? 'oldu' : 'olmadı'}</span>`).join('')}</div>`).join('')}</div>`;
  }
  const bek = Object.keys(O.t).filter((x) => x < H.ay && !R.some((r) => r.ay === x)).sort();
  return `<div class="card">${kb(ogAy(H.ay), { i: bi('ogtah', 'Neden önce ben söylüyorum?', '<p>Sonucu gördükten sonra herkes “biliyordum” der. Önceden yazınca neyi gerçekten bildiğin ortaya çıkar.</p><p>Yüzde, ne kadar emin olduğundur. Tahminlerin sistemi etkilemez.</p>'), sag: `${n}/5` })}<div class="small sub" style="margin:-4px 0 4px">${kisaTarih(H.kilit)} akşamına kadar değiştirebilirsin. Sonuç ${ogAyAd(ogAyKay(H.ay, 1))} başında, veriler gelince yazılır.</div>${OG_TS.map(satir).join('')}</div>
    ${bek.length ? `<div class="note" style="padding:0 2px">${bek.map(ogAy).join(', ')} tahminin sonucunu bekliyor.</div>` : ''}${sonuc}`;
}
function sonEk(n) { // %56'sında, %40'ında: sayının okunuşuna göre
  const b = n % 10, o = Math.floor(n / 10) % 10; if (n === 0) return 'ında'; if (b) return ['', 'inde', 'sinde', 'ünde', 'ünde', 'inde', 'sında', 'sinde', 'inde', 'unda'][b]; if (n === 100) return 'ünde'; return ['', 'unda', 'sinde', 'unda', 'ında', 'sinde', 'ında', 'inde', 'inde', 'ında'][o];
}

/* ---------- doğru mu bu ---------- */
const OG_HK = { d: 'Doğru', y: 'Yanlış', n: 'Net değil' };
const ogDCevap = (x, c) => (x.h === 'n' ? (c === 'e' ? true : null) : c === 'e' ? null : c === x.h);
const ogDSoz = (x, c) => { const k = ogDCevap(x, c); return x.h === 'n' ? (c === 'e' ? 'Haklısın, veri de net değil.' : 'Veri net bir şey söylemiyor.') : k === null ? `Veri “${OG_HK[x.h].toLocaleLowerCase('tr-TR')}” diyor.` : k ? 'Bildin.' : `Veri tersini söylüyor: ${OG_HK[x.h].toLocaleLowerCase('tr-TR')}.`; };
const ogDIc = (x) => `<div class="og-bk"><b>${x.b[0]}</b><span>${x.b[1]}</span></div><p>${x.m}</p><p><b>Neden?</b> ${x.n}</p><p><b>Sistemde:</b> ${x.s2}</p>${x.z ? `<a class="lnk" href="#ogren/${x.z}">Zincirini gör</a>` : ''}`;
function ogDogru() {
  const O = ogOku(), kal = OG_D.filter((x) => !O.d[x.id]), sec = OG_D.find((x) => x.id === OG.d) || kal[0], c = sec && O.d[sec.id], bak = OG_D.filter((x) => O.d[x.id] && x !== sec);
  const kart = !sec ? '' : `<div class="card">${kb('Bu söz doğru mu?', { sag: `${OG_D.length - kal.length}/${OG_D.length}` })}<p class="og-soz">“${sec.s}”</p>${c ? `<div class="og-hk"><span class="og-e ${sec.h}">${OG_HK[sec.h]}</span><span>${ogDSoz(sec, c.c)}</span></div>${ogDIc(sec)}${kal.length ? '<button class="btn sm" style="margin-top:14px" data-act="ogDSonra">Sıradaki söz</button>' : ''}` : `<div class="grid3">${[['d', 'Doğru'], ['y', 'Yanlış'], ['e', 'Bilmiyorum']].map(([k, a]) => `<button class="btn ghost sm" data-act="ogDog" data-id="${sec.id}" data-v="${k}">${a}</button>`).join('')}</div>`}</div>`;
  const satir = (x) => (O.d[x.id] ? `<button class="og-ds" ${kt('ogd_' + x.id, OG_HK[x.h], () => `<p>“${x.s}”</p>${ogDIc(x)}`)}><span>${x.s}</span><span class="og-e ${x.h}">${OG_HK[x.h]}</span></button>` : `<button class="og-ds" data-act="ogDAc" data-id="${x.id}"><span>${x.s}</span><span class="og-e yok">?</span></button>`);
  const sir = kal.filter((x) => x !== sec);
  return `${kart}${grup(bak.length ? katla('ogbak', 'Baktıkların', `${bak.length} söz`, bak.map(satir).join(''), true) : '', sir.length ? katla('ogsir', 'Sırada bekleyenler', `${sir.length} söz`, sir.map(satir).join('')) : '')}
    <div class="small" style="padding:0 2px">${nasil('ogdog', 'Her söz için neyin “doğru” sayılacağı, sonuca bakılmadan önce yazıldı: örneklerin en az %60’ında ve rastgele bir döneme göre belirgin sık tutmalı. %40’ın altı “yanlış”, arası “net değil”.</p><p>Hisseyle ilgili olanlar 2010–2026 arası günlük veriyle, altın, dolar ve PPF 2001’den, konut 2010’dan beri aylık veriyle ölçüldü. Geçmişte böyle olması gelecekte de olacağı anlamına gelmez.', 'Nasıl karar verildi?')}</div>`;
}

/* ---------- Bugün ekranındaki tek kart ---------- */
function ogTekrar(k, b) { return k && k.o === false && (k.n || 0) < 2 && ogGunFark(k.g, b) >= (k.n ? 10 : 3); }
function ogGunlukSec(O, b) { // bugünün sorusu: önce tekrar zamanı gelen yanlışlar, sonra şu an çalışan zincirler, sonra diğerleri
  const L = OG_Z.flatMap((z) => z.yon.flatMap((y) => ogHalkalar(y).map((l) => ({ tip: 'l', id: l.h, a: !!ogAcik(y) })))).filter((x, i, A) => A.findIndex((q) => q.id === x.id) === i), acik = new Set(OG_Z.filter((z) => z.yon.some((y) => ogAcik(y))).map((z) => z.id));
  const P = L.concat(OG_D.map((x) => ({ tip: 'd', id: x.id, a: !!(x.z && acik.has(x.z)) }))), kay = (x) => O[x.tip][x.id];
  const tek = P.find((x) => ogTekrar(kay(x), b)); if (tek) return tek;
  const yeni = P.filter((x) => !kay(x)), on = yeni.filter((x) => x.a), H = on.length ? on : yeni; if (!H.length) return null;
  const g = Math.floor(parseIso(b).getTime() / 864e5), tip = g % 2 ? 'l' : 'd', S = H.filter((x) => x.tip === tip); return (S.length ? S : H)[0];
}
const ogBas = (ad, h = '#ogren') => `<div class="kb"><h2 class="ct">${ad}</h2><a class="og-git" href="${h}">Öğren</a></div>`;
function ogBugun(isVar) {
  if (isVar || !D || !D.decision) return ''; const O = ogOku(), b = bugunIso(), H = ogHedef();
  const yeniS = ogSonuclar(O).filter((x) => !x.g).pop();
  if (yeniS) { const n = yeniS.S.filter((s) => s.p !== 50 && (s.p > 50) === (s.s === 1)).length; return `<div class="card">${ogBas(`${ogAy(yeniS.ay)} tahminlerin belli oldu`)}<p class="og-p">${yeniS.S.length} tahminin ${n} tanesi doğru yöndeydi.</p><button class="btn sm" style="margin-top:12px" data-act="ogGit" data-v="tahmin">Sonuçlara bak</button></div>`; }
  if (H && ogGunFark(b, H.kilit) >= 0 && ogGunFark(b, H.kilit) <= 7 && b !== (O.s && O.s.ert) && OG_TS.some(([k]) => (O.t[H.ay] || {})[k] === undefined)) return `<div class="card">${ogBas(`${ogAy(H.ay)} için ne dersin?`)}<p class="og-p">Borsa, altın, dolar ve enflasyon için 5 kısa tahmin. Yeni ay başlamadan yaz, sonra ne kadar bildiğini gör.</p><div class="grid2" style="margin-top:12px"><button class="btn sm" data-act="ogGit" data-v="tahmin">Tahmin et</button><button class="btn ghost sm" data-act="ogErt">Bugün değil</button></div></div>`;
  let s = O.s && O.s.gun === b && O.s.id ? O.s : null; if (!s) { const x = ogGunlukSec(O, b); if (!x) return ''; s = { gun: b, tip: x.tip, id: x.id, ert: O.s && O.s.ert }; O.s = s; ogYaz(O); }
  if (s.tip === 'l') {
    const q = ogBul(s.id); if (!q) return ''; const { z, l } = q, [n, k, baz, et] = OG_H[l.h];
    if (s.c === undefined) return `<div class="card">${ogBas('Bugünün sorusu')}<p class="og-soz">${l.soru}</p><div class="grid2">${l.sec.map((t, i) => `<button class="btn ghost sm" data-act="ogGun" data-v="${i}">${t}</button>`).join('')}</div></div>`;
    const t = ogTuttu(l.h, s.c); return `<div class="card">${ogBas('Bugünün sorusu')}<p class="og-soz">${l.soru}</p><div class="og-hk">${ogEt(et)}<span>${t === null ? 'Yazı tura gibi.' : t ? 'Geçmişin çoğu da böyle.' : 'Geçmişin çoğu tersini gösterdi.'}</span></div><p class="og-p">Beklenen “${l.sec[0].toLocaleLowerCase('tr-TR')}”: ${n} olayın ${k} tanesinde tuttu (rastgele dönemde %${baz}). ${ogDol(t === true && k / n >= .6 ? l.neden : l.kop, l.h)}</p><a class="lnk" href="#ogren/${z.id}">Zincirin tamamını gör</a></div>`;
  }
  const x = OG_D.find((q) => q.id === s.id); if (!x) return '';
  if (s.c === undefined) return `<div class="card">${ogBas('Bugünün sorusu')}<p class="og-soz">“${x.s}” Doğru mu?</p><div class="grid3">${[['d', 'Doğru'], ['y', 'Yanlış'], ['e', 'Bilmiyorum']].map(([k, a]) => `<button class="btn ghost sm" data-act="ogGun" data-v="${k}">${a}</button>`).join('')}</div></div>`;
  return `<div class="card">${ogBas('Bugünün sorusu')}<p class="og-soz">“${x.s}”</p><div class="og-hk"><span class="og-e ${x.h}">${OG_HK[x.h]}</span><span>${ogDSoz(x, s.c)}</span></div><p class="og-p">${x.m}</p><button class="lnk" ${kt('oggun', OG_HK[x.h], () => `<p>“${x.s}”</p>${ogDIc(x)}`)}>Neden?</button></div>`;
}
const ogSatir = (id) => { const z = OG_Z.find((q) => q.id === id), a = z && z.yon.some((y) => ogAcik(y)); return z ? `<a class="kr-git" href="#ogren/${id}" style="text-decoration:none"><span class="ct">${{ altin: 'ABD faizi ve altın', abd: 'ABD borsası ve BIST', kur: 'Dolar/TL ve borsa' }[id]}</span><small>${a ? 'zincir çalışıyor' : 'neden zinciri'}</small></a>` : ''; }; // Altın ve Piyasa ekranlarındaki geçiş
const ogPiyasaSatir = () => ogSatir(OG_Z.find((z) => z.id === 'abd').yon.some((y) => ogAcik(y)) ? 'abd' : 'kur');

/* ---------- ekran ---------- */
function ekranOgren() {
  const alt = (location.hash || '').split('/')[1], z = OG_Z.find((q) => q.id === alt), sk = z ? 'zincir' : OG.sekme;
  const geri = `<a class="iconbtn" ${z ? 'href="#ogren" data-act="ogGeri" aria-label="Bütün zincirlere dön"' : 'href="#bugun" aria-label="Bugün ekranına dön"'}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5 8 12l6.5 6.5"/></svg></a>`;
  if (sk === 'tahmin' && KIYAS) { const O = ogOku(), g = ogSonuclar(O).filter((x) => !x.g); if (g.length) { g.forEach((x) => { O.t[x.ay].g = 1; }); ogYaz(O); } }
  const govde = z ? ogZincirDetay(z) : sk === 'zaman' ? ogZaman() : sk === 'tahmin' ? ogTahmin() : sk === 'dogru' ? ogDogru() : ogZincirListe();
  return `${head('Öğren', OG_ALT[sk], geri)}<div class="ky-tabs" role="tablist" aria-label="Öğren bölümleri">${OG_SEK.map(([k, a]) => `<button role="tab" class="${k === sk ? 'on' : ''}" aria-selected="${k === sk}" data-act="ogSekme" data-v="${k}">${a}</button>`).join('')}</div>${govde}
    <div class="note ky-alt-not">Geçmişi anlatır, geleceği söylemez. Hiçbir şey alım satım kararını değiştirmez; yatırım tavsiyesi değildir.</div>`;
}
EKRAN.ogren = ekranOgren;

let OG_DEN = false; // zincire listeden mi girildi: öyleyse geri düğmesi telefonun geri tuşuyla aynı işi yapar
const ogKoy = (O, tip, id, c, ok) => { const e = O[tip][id]; O[tip][id] = { g: bugunIso(), c, o: ok, n: e ? (ok === false ? (e.n || 0) + 1 : 2) : 0 }; };
document.addEventListener('click', (e) => {
  if (e.target.closest && e.target.closest('.og-z')) OG_DEN = true; else if (e.target.closest && e.target.closest('a[href^="#"]:not([data-act])')) OG_DEN = false;
  const b = e.target.closest && e.target.closest('[data-act^="og"]'); if (!b) return; const a = b.dataset.act, v = b.dataset.v, O = ogOku();
  if (a === 'ogSekme') { OG.sekme = v; OG.son = null; store.set('ogSekme', v, true); if ((location.hash || '').includes('/')) return location.replace('#ogren'); if (window.BM_CIZ) window.BM_CIZ(); return window.scrollTo(0, 0); }
  if (a === 'ogGeri') { e.preventDefault(); OG.son = null; if (OG_DEN) { OG_DEN = false; return history.back(); } return location.replace('#ogren'); }
  if (a === 'ogGit') { OG.sekme = v; store.set('ogSekme', v, true); location.hash = '#ogren'; return; }
  if (a === 'ogYon') { OG.yon[b.dataset.z] = v; OG.son = null; return ogCizDurarak(); }
  if (a === 'ogHep') { O.z[v] = 1; ogYaz(O); OG.son = null; return ogCizDurarak(); }
  if (a === 'ogTah') { const h = b.dataset.h, c = Number(v); ogKoy(O, 'l', h, c, ogTuttu(h, c)); ogYaz(O); OG.son = h; titret(8); return ogCizDurarak(); }
  if (a === 'ogSec') { if (!O.tur || O.tur.c) return; O.tur.c = v; O.m = O.m.concat([[O.tur.ay, v]]).slice(-200); ogYaz(O); titret(12); if (window.BM_CIZ) window.BM_CIZ(); return window.scrollTo(0, 0); }
  if (a === 'ogYeni') { O.tur = null; ogYaz(O); if (window.BM_CIZ) window.BM_CIZ(); return window.scrollTo(0, 0); }
  if (a === 'ogP') { const H = ogHedef(); if (!H) return; const T = O.t[H.ay] || (O.t[H.ay] = {}); T[b.dataset.k] = Number(v); ogYaz(O); titret(8); return ogCizDurarak(); }
  if (a === 'ogDog') { const x = OG_D.find((q) => q.id === b.dataset.id); if (!x) return; ogKoy(O, 'd', x.id, v, ogDCevap(x, v)); ogYaz(O); OG.d = x.id; titret(8); return ogCizDurarak(); }
  if (a === 'ogDSonra') { OG.d = null; if (window.BM_CIZ) window.BM_CIZ(); return window.scrollTo(0, 0); }
  if (a === 'ogDAc') { OG.d = b.dataset.id; if (window.BM_CIZ) window.BM_CIZ(); return window.scrollTo(0, 0); }
  if (a === 'ogErt') { O.s = Object.assign({}, O.s, { ert: bugunIso() }); ogYaz(O); return ogCizDurarak(); }
  if (a === 'ogGun') {
    const s = O.s; if (!s || s.gun !== bugunIso()) return; const x = s.tip === 'd' && OG_D.find((q) => q.id === s.id); s.c = s.tip === 'l' ? Number(v) : v;
    ogKoy(O, s.tip, s.id, s.c, s.tip === 'l' ? ogTuttu(s.id, s.c) : ogDCevap(x, v)); ogYaz(O); titret(8); return ogCizDurarak();
  }
});
