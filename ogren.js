/* Öğren (#ogren): olaylar birbirini nasıl tetikler? Dört bölüm: neden zinciri, zaman makinesi, önce sen söyle, doğru mu bu.
   Yalnız öğretir; hiçbir alım satım kararına girmez. Metinler ogren_veri.js, sayılar ogren_say.json (motor her ay yeniden sayar), kiyas.json (aylık) ve data.json → donem.zincir (bugün) içinden gelir.
   Sorular aralıklarla ve başka biçimde geri gelir: 3, 10, 30, 90, 180 gün. Kullanıcının cevapları yalnız bu telefonda durur (bm.ogren), yedek dosyasına da yazılır. kiyas.js ve donem.js'ten sonra yüklenir. */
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

const OG = { sekme: OG_SEK.some(([k]) => k === store.get('ogSekme', '')) ? store.get('ogSekme', 'zincir') : 'zincir', yon: {}, son: null, d: null, tk: null };
const ogOku = () => { const o = store.get('ogren', null); return Object.assign({ z: {}, l: {}, d: {}, t: {}, m: [], a: {}, s: null, tur: null }, o && typeof o === 'object' ? o : {}); };
const ogYaz = (o) => store.set('ogren', o, true);
const ogB = (x, b, d = 1) => (x === null || x === undefined || !isFinite(x) ? '–' : (x > 0 ? '+' : x < 0 ? '−' : '') + (b === '%' ? '%' + virgul(Math.abs(x), d) : virgul(Math.abs(x), d) + ' puan'));
const ogDol = (s, h) => { const [n, k, baz] = OG_H[h]; return s.replace(/\{n\}/g, n).replace(/\{hit\}/g, k).replace(/\{kal\}/g, n - k).replace(/\{baz\}/g, baz); };
const ogKop = (l) => { const [n, k] = OG_H[l.h]; return ogDol(l.kg && !l.kg(n, k) ? l.kop2 : l.kop, l.h); }; // kesin söz yeni olayla bozulduysa ikinci metin
const ogEt = (e, T = OG_ET) => `<span class="og-e ${e}">${T[e][0]}</span>`;
const ogAy = (t) => `${AYLAR[Number(t.slice(5, 7)) - 1]} ${t.slice(0, 4)}`;
const ogGunFark = (a, b) => Math.round((parseIso(b) - parseIso(a)) / 864e5);
const ogCizDurarak = () => { const y = window.scrollY; if (window.BM_CIZ) window.BM_CIZ(); window.scrollTo(0, y); };

/* ---------- aylık sayım (ogren_say.json) ---------- */
const OG_H0 = {}; for (const h of Object.keys(OG_H)) OG_H0[h] = OG_H[h].slice(0, 4);
for (const x of OG_D) { const v = OG_DV[x.id]; x.h0 = x.h; if (v) { x.dv = v; x.h = x.h0 = v.h; x.b[0] = `${v.k}/${v.n}`; } }
let OG_AY = OG_ILK, OG_GEC = [], OG_SV = 0; // sayımın ayı, etiketi değişenler [{ay, id, e, y}]
function ogSayUygula(s) { // biçimi beklenmeyen dosya hiç uygulanmaz
  const iyi = s && typeof s.ay === 'string' && s.ay >= OG_AY && s.H && s.D && Object.keys(s.H).every((h) => Array.isArray(s.H[h]) && s.H[h][0] > 0 && 'gmbt'.includes(s.H[h][3]) && Array.isArray(s.H[h][4])) && Object.keys(s.D).every((k) => s.D[k].n > 0 && 'dyn'.includes(s.D[k].h) && s.D[k].v);
  if (!iyi) return false; const once = OG_AY + JSON.stringify(OG_GEC) + OG_SV; OG_SV = s.surum || 1;
  for (const h of Object.keys(s.H)) if (OG_H[h]) OG_H[h] = s.H[h];
  for (const x of OG_D) { const v = s.D[x.id]; if (x.dv && v) { x.dv = v; x.h = v.h; x.b[0] = `${v.k}/${v.n}`; } }
  OG_AY = s.ay; OG_GEC = Array.isArray(s.gec) ? s.gec.filter((g) => OG_H[g.id] || OG_D.some((x) => x.id === g.id)) : []; return once !== OG_AY + JSON.stringify(OG_GEC) + OG_SV;
}
ogSayUygula(store.get('ogSay', null));
fetch('ogren_say.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then((s) => { if (s && ogSayUygula(s)) { store.set('ogSay', s, true); const O = ogOku(); if (O.s && O.s.c === undefined && O.s.id) { delete O.s.id; ogYaz(O); } if (window.BM_CIZ && !document.querySelector('#bk')) ogCizDurarak(); } }).catch(() => { /* çevrimdışı: eldeki sayım kalır */ });
const ogMetin = (x, s) => (!x.dv ? s : s.replace(/\{(\w+)(?:\|(\w+)(?::([^:}]*):([^}]*))?)?\}/g, (_, k, b, e1, e2) => {
  const d = x.dv, v = k === 'n' ? d.n : k === 'k' ? d.k : k === 'kal' ? d.n - d.k : d.v[k];
  return b === 'e' ? (v === 100 ? 'hepsinde' : `%${v}’${sonEk(v)}`) : b === 'p' ? ogB(v, '%', 0) : b === 'p1' ? ogB(v, '%') : b === 'ay' ? ogAy(v) : b === 'z' ? (v === 0 ? e1 : `${v} ${e2}`) : v;
}));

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
  return `${typeof hzKart === 'function' ? hzKart() : ''}${ac.length ? `<div class="card">${kb('Şu an çalışan zincirler', { i: bi('ogacik', 'Çalışan zincir ne demek?', '<p>Zinciri başlatan olay şu an yaşanıyor. Örneğin ABD’nin 10 yıllık faizi son 1 yılda yarım puandan fazla arttıysa “ABD faizi” zinciri çalışıyor sayılır.</p><p>Çalışması, sonunun mutlaka geleceği anlamına gelmez; hangi halkanın kaç kez tuttuğunu içeride görürsün.</p>'), sag: String(ac.length) })}${ac.map(satir).join('')}</div>` : ''}
    <div class="card">${kb(ac.length ? 'Şu an sakin olanlar' : 'Zincirler', { sag: String(kap.length) })}${var_ ? '' : '<div class="small sub" style="margin:-4px 0 8px">Bugünkü değerler motorun bir sonraki çalışmasında gelecek.</div>'}${kap.map(satir).join('')}</div>
    <div class="og-lej"><span><u class="g"></u>Güçlü</span><span><u class="m"></u>Muhtemel</span><span><u class="b"></u>Belirsiz</span><span><u class="t"></u>Tutmadı</span></div>
    ${ogDegisenler()}`;
}
function ogDegisenler() { // son sayım ve son bir yılda etiketi değişenler
  const G = OG_GEC.filter((g) => g.ay > ogAyKay(OG_AY, -12)), ad = (g) => { const q = ogBul(g.id), x = OG_D.find((d) => d.id === g.id); return q ? `${ogBuyuk(OG_DN[g.id].g)} ${OG_DN[g.id].s}` : x.s; }, T = (g, e) => (OG_H[g.id] ? OG_ET[e][0] : OG_HK[e]);
  return `${G.length ? `<div class="card">${kb('Değişen bilgiler', { sag: String(G.length) })}${G.map((g) => `<div class="og-dg"><p>${ad(g)}</p><span>${ogAy(g.ay)}</span><span><s>${T(g, g.e[2])}</s> <b>${T(g, g.y[2])}</b></span></div>`).join('')}</div>` : ''}<div class="note" style="padding:0 2px">Sayılar her ay yeni veriyle yeniden sayılır. Son sayım ${ogAy(OG_AY)}${G.length ? '' : '; değişen bilgi yok'}.</div>`;
}
function ogHalkaKutu(l) {
  const [n, k, baz, et, ev] = OG_H[l.h], K = OG_K[l.h];
  const olay = ev.slice().reverse().map((e) => `<div class="og-ol"><span>${dnAy(e[0])}</span><span>${ogB(e[1], K[1])}</span><span>${ogB(e[2], K[3])}</span><i class="${e[3] ? 'v' : ''}" aria-label="${e[3] ? 'tuttu' : 'tutmadı'}"></i></div>`).join('');
  return `<p><b>Neden beklenir?</b> ${ogDol(l.neden, l.h)}</p><p><b>Neden kopabilir?</b> ${ogKop(l)}</p>
    ${bks('Tuttu', `${k}/${n}`, '', l.ne ? `${l.ne}, ${l.sure}` : l.sure)}${bks('Rastgele bir dönemde', `%${baz}`, '', 'tetik olmadan ne sıklıkta oluyor')}${bks('Kanıt', OG_ET[et][0], '', OG_ET[et][1])}${ogGecSoz(l.h)}${typeof dzDonemIc === 'function' ? dzDonemIc(OG_H[l.h][5], 'ay') : ''}
    <h4>Bütün olaylar</h4><div class="og-ol h"><span></span><span>${K[0]}</span><span>${K[2]}</span><i class="b"></i></div>${olay}`;
}
const ogGecSoz = (id) => { const g = OG_GEC.find((x) => x.id === id), T = OG_H[id] ? (e) => OG_ET[e][0] : (e) => OG_HK[e]; return g ? `<p class="note" style="margin-top:10px">${ogAy(g.ay)} sayımında değişti: önce ${g.e[0]} ${OG_H[id] ? 'olayın' : 'örneğin'} ${g.e[1]} tanesi (${T(g.e[2])}), sonra ${g.y[0]} ${OG_H[id] ? 'olayın' : 'örneğin'} ${g.y[1]} tanesi (${T(g.y[2])}).</p>` : ''; };
const ogBugun3 = (h) => { const d = OG_H[h][5]; if (!d || typeof dzBagHal !== 'function') return ''; const [k, t] = dzBagHal(d[2]); return `<span class="og-3 dz-${k}">Haziran 2023'ten beri: ${t}</span>`; };
function ogHalka(l, acik, cls) { // bir halka: beklenen sonuç, kaç kez tuttu, bugün ne durumda
  const [n, k, baz, et, ev] = OG_H[l.h], x = acik && l.v ? ogSimdi(l.v) : null, b = OG_K[l.h][3], o = ogOku().l[l.h];
  const uy = x === null || Math.abs(x) < .05 ? null : (x > 0) === (l.yon > 0), son = OG.son === l.h && o ? ogTuttu(l.h, o.c) : undefined;
  const cvp = son === undefined ? '' : `<span class="og-c">${son === null ? `“${l.sec[o.c]}” dedin. Geçmiş yarı yarıya: iki cevap da savunulur.` : son ? `“${l.sec[o.c]}” dedin. Geçmişin çoğu da böyle.` : `“${l.sec[o.c]}” dedin. Geçmişin çoğu tersini gösterdi.`}</span>`;
  return `<button class="og-h ${et}${cls}" ${kt('og_' + l.h, l.ad, () => ogHalkaKutu(l))}><i class="og-n"></i><span class="og-u"><b>${l.ad}</b>${ogEt(et)}</span>
    <span class="og-i" aria-hidden="true">${ev.map((e) => `<i class="${e[3] ? 'v' : ''}"></i>`).join('')}</span><span class="og-a"><b>${k}/${n}</b> tuttu, rastgele dönemde %${baz}</span>${ogBugun3(l.h)}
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
    ${bitti ? nasil('ogolcum', `Her halka ayrı ölçüldü: olay başladığı ay ne oldu, sonra ne oldu? 2003 – ${ogAy(OG_AY)} arası aylık veri (konut 2010’dan beri). Her ay yeni enflasyon gelince baştan sayılır. Birbirine 1 yıldan yakın aynı tür olaylar tek sayılır.</p><p>Küçük kareler olaylardır, soldan sağa eskiden yeniye: dolu olan tuttu, boş olan tutmadı.</p><p><b>Güçlü</b> demek için en az 8 olay, %70 isabet ve rastgele bir döneme göre 20 puan fark aranıyor. Bu ölçüler sonuçlara bakılmadan önce yazıldı.</p><p>Az sayıda olay var. Birlikte olmak, birinin ötekine yol açtığını tek başına kanıtlamaz.`, 'Nasıl ölçüldü?') : `<button class="lnk" data-act="ogHep" data-v="${z.id}.${Y.id}">Tahmin etmeden hepsini göster</button>`}</div>
    ${bitti ? `<div class="card">${kb('Zincir nerede kopuyor?')}<p class="og-p">${Y.kopuk}</p>${H.some((l) => OG_H[l.h].slice(0, 4).join() !== OG_H0[l.h].join() && (OG_H[l.h][3] !== OG_H0[l.h][3] || OG_H[l.h][0] !== OG_H0[l.h][0])) ? `<p class="note" style="margin-top:8px">Bu özet ${ogAy(OG_ILK)} sayımına göre yazıldı; o günden beri yeni olay eklendi. Güncel sayılar yukarıda.</p>` : ''}<h4 class="dn-h">Sistem için anlamı</h4><p class="og-p sub">${Y.sistem}</p></div>` : ''}`;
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
const ogDCevap = (x, c) => (x.h === 'n' ? (c === 'e' || c === 'n' ? true : null) : c === 'e' ? null : c === x.h);
const ogDSoz = (x, c) => { const k = ogDCevap(x, c); return x.h === 'n' ? (k ? 'Haklısın, veri de net değil.' : 'Veri net bir şey söylemiyor.') : k === null ? `Veri “${OG_HK[x.h].toLocaleLowerCase('tr-TR')}” diyor.` : k ? 'Bildin.' : `Veri tersini söylüyor: ${OG_HK[x.h].toLocaleLowerCase('tr-TR')}.`; };
const ogDIc = (x) => `<div class="og-bk"><b>${x.b[0]}</b><span>${x.b[1]}</span></div><p>${ogMetin(x, x.m)}</p><p><b>Neden?</b> ${x.n}</p>${x.h !== x.h0 ? `<p class="note">Bu açıklama ${ogAy(OG_ILK)} sayımındaki “${OG_HK[x.h0].toLocaleLowerCase('tr-TR')}” hükmüne göre yazıldı; hüküm sonra değişti.</p>` : ''}<p><b>Sistemde:</b> ${ogMetin(x, x.s2)}</p>${ogGecSoz(x.id)}<p class="note">${x.dv ? `Son sayım ${ogAy(OG_AY)}; her ay yenilenir.` : 'Son ölçüm Aralık 2026. Hisse hisse ölçüldüğü için her ay yenilenmez.'}</p>${x.z ? `<a class="lnk" href="#ogren/${x.z}">Zincirini gör</a>` : ''}`;
function ogDogru() {
  const O = ogOku(), kal = OG_D.filter((x) => !O.d[x.id]), sec = OG_D.find((x) => x.id === OG.d) || kal[0], c = sec && O.d[sec.id], bak = OG_D.filter((x) => O.d[x.id] && x !== sec);
  const kart = !sec ? '' : `<div class="card">${kb('Bu söz doğru mu?', { sag: `${OG_D.length - kal.length}/${OG_D.length}` })}<p class="og-soz">“${sec.s}”</p>${c ? `<div class="og-hk"><span class="og-e ${sec.h}">${OG_HK[sec.h]}</span><span>${ogDSoz(sec, c.c)}</span></div>${ogDIc(sec)}${kal.length ? '<button class="btn sm" style="margin-top:14px" data-act="ogDSonra">Sıradaki söz</button>' : ''}` : `<div class="grid3">${[['d', 'Doğru'], ['y', 'Yanlış'], ['e', 'Bilmiyorum']].map(([k, a]) => `<button class="btn ghost sm" data-act="ogDog" data-id="${sec.id}" data-v="${k}">${a}</button>`).join('')}</div>`}</div>`;
  const satir = (x) => (O.d[x.id] ? `<button class="og-ds" ${kt('ogd_' + x.id, OG_HK[x.h], () => `<p>“${x.s}”</p>${ogDIc(x)}`)}><span>${x.s}</span><span class="og-e ${x.h}">${OG_HK[x.h]}</span></button>` : `<button class="og-ds" data-act="ogDAc" data-id="${x.id}"><span>${x.s}</span><span class="og-e yok">${x.y && ogGunFark(x.y, bugunIso()) < 45 ? 'Yeni' : '?'}</span></button>`);
  const sir = kal.filter((x) => x !== sec);
  return `${kart}${grup(bak.length ? katla('ogbak', 'Baktıkların', `${bak.length} söz`, bak.map(satir).join(''), true) : '', sir.length ? katla('ogsir', 'Sırada bekleyenler', `${sir.length} söz`, sir.map(satir).join('')) : '')}
    <div class="small" style="padding:0 2px">${nasil('ogdog', 'Her söz için neyin “doğru” sayılacağı, sonuca bakılmadan önce yazıldı: örneklerin en az %60’ında ve rastgele bir döneme göre belirgin sık tutmalı. %40’ın altı “yanlış”, arası “net değil”.</p><p>Hisseyle ilgili olanlar 2010–2026 arası günlük veriyle, altın, dolar ve PPF 2001’den, konut 2010’dan beri aylık veriyle ölçüldü. Altın, dolar, PPF, konut ve endeksle ilgili olanlar her ay yeniden sayılır. Geçmişte böyle olması gelecekte de olacağı anlamına gelmez.', 'Nasıl karar verildi?')}</div>`;
}

/* ---------- tekrar takvimi ve soru biçimleri ----------
   Kayıt (O.l halka, O.d söz): g son cevap günü, c ilk cevap, o doğru mu, b arka arkaya kaç kez bilindi, r kaç kez soruldu, e o günkü [örnek, tutan, etiket]. */
const OG_ARA = [3, 3, 10, 30, 90, 180], OG_OTUR = 4; // b kez bilinen kaç gün sonra gelir; kaç kez bilinince oturmuş sayılır
const ogSira = (k) => (k.b === undefined ? (k.o === true ? 1 : 0) : k.b);
const ogBekle = (k) => OG_ARA[Math.min(OG_ARA.length - 1, ogSira(k))];
const ogGecikme = (k, b) => ogGunFark(k.g, b) - ogBekle(k); // 0 ve üstü: tekrar zamanı geldi
const ogBuyuk = (s) => s.charAt(0).toLocaleUpperCase('tr-TR') + s.slice(1);
const ogDurum = (tip, id) => { if (tip === 'l') return [OG_H[id][0], OG_H[id][1], OG_H[id][3]]; const x = OG_D.find((q) => q.id === id); return x.dv ? [x.dv.n, x.dv.k, x.h] : [0, 0, x.h]; };
const ogEski = (tip, id, k) => k.e || (tip === 'l' ? [OG_H0[id][0], OG_H0[id][1], OG_H0[id][3]] : ((x) => [x.dv ? OG_DV[id].n : 0, x.dv ? OG_DV[id].k : 0, x.h0])(OG_D.find((q) => q.id === id))); // 9.0'da kaydı tutulmayanlar ilk sayımla karşılaştırılır
function ogBilgiler() { // bütün bilgiler; a: bugün çalışan bir zincirle ilgili
  const L = OG_Z.flatMap((z) => z.yon.flatMap((y) => ogHalkalar(y).map((l) => ({ tip: 'l', id: l.h, a: !!ogAcik(y) })))).filter((x, i, A) => A.findIndex((q) => q.id === x.id) === i), acik = new Set(OG_Z.filter((z) => z.yon.some((y) => ogAcik(y))).map((z) => z.id));
  return L.concat(OG_D.map((x) => ({ tip: 'd', id: x.id, a: !!(x.z && acik.has(x.z)) })));
}
function ogKoy(O, tip, id, c, ok, bic = 'a') {
  const e = O[tip][id]; O[tip][id] = { g: bugunIso(), c: bic === 'a' && c !== 'e' && c !== 'n' && c !== 2 || !e ? c : e.c, o: ok, b: ok === true ? Math.min(OG_ARA.length - 1, (e ? ogSira(e) : 0) + 1) : 0, r: e ? (e.r || 1) + 1 : 1, e: ogDurum(tip, id) };
}
const ogTipik = (h) => { const [n, k, , , ev] = OG_H[h], o = k / n; return o > .4 && o < .6 ? [] : ev.filter((x) => x[3] === (o >= .6 ? 1 : 0) && Math.abs(x[1]) >= .1 && Math.abs(x[2]) >= .5); }; // kuralın çoğunluğuna uyan dönemler
const ogBicim = (tip, id, r) => { // r: daha önce kaç kez soruldu; ilk soru asıl cümle, sonrakiler dönüşümlü
  if (!r) return 'a'; const x = tip === 'd' && OG_D.find((q) => q.id === id), T = tip === 'l' ? (ogTipik(id).length ? ['d', 's'] : ['s', 'a']) : x.q ? ['t', 's'] : ['t', 'a']; return T[(r - 1) % 2];
};
/* soru: {on: ön bilgi, soru, sec: [[anahtar, yazı]…], dog: doğru anahtarlar ya da null (ikisi de savunulur), bil: «Bilmiyorum» seçeneği ayrı mı} */
function ogKur(s) {
  if (s.tip === 'a') return ogAyKur(s);
  if (s.tip === 'l') {
    const l = ogBul(s.id).l, N = OG_DN[s.id], [n, k, , et] = OG_H[s.id], o = k / n, yari = o > .4 && o < .6;
    if (s.bic === 'd') { const E = ogTipik(s.id), ev = E.find((x) => x[0] === s.ev) || E[0]; if (ev) return { on: ogAy(ev[0]), soru: `${N.d.replace('{v}', ogB(Math.abs(ev[1]), OG_K[s.id][1]).replace('+', ''))} ${N.o}`, sec: N.c.map((t, i) => [String(i), t]), dog: [ev[3] ? '0' : '1'], bil: 1, ev }; }
    if (s.bic === 's') return { soru: `“${ogBuyuk(N.g)} ${N.s}.” Bu söz geçmişte ne kadar tuttu?`, sec: [['0', 'Çoğu kez'], ['1', 'Yarı yarıya'], ['2', 'Seyrek']], dog: yari ? ['1'] : o >= .6 ? (et === 'b' ? ['0', '1'] : ['0']) : ['2'], bil: 1 };
    const ilk = !s.r; return { soru: l.soru, on: ilk ? '' : `${ogBuyuk(N.g)}:`, sec: l.sec.map((t, i) => [String(i), t]).concat(ilk ? [] : [['2', 'Belli olmaz']]), dog: yari ? (ilk ? null : ['2']) : [o >= .6 ? '0' : '1'].concat(!ilk && et === 'b' ? ['2'] : []), bil: 1 };
  }
  const x = OG_D.find((q) => q.id === s.id), S3 = [['d', 'Doğru'], ['y', 'Yanlış'], ['n', 'Net değil']];
  if (s.bic === 't') return { soru: `“${x.t}”`, sec: S3, dog: [x.th || (x.ta || x.h === 'n' ? x.h : x.h === 'd' ? 'y' : 'd')], bil: 1 };
  if (s.bic === 's') { const [k, n] = x.b[0].split('/').map(Number), m = Math.max(1, Math.min(9, Math.round(k / n * 10))), S = [...new Set([m, m - 3 >= 1 ? m - 3 : m + 6, m + 3 <= 9 ? m + 3 : m - 6])].sort((a, b) => a - b); return { soru: x.q, sec: S.map((v) => [String(v), `10’da ${v}`]), dog: [String(m)], bil: 1 }; }
  return s.r ? { soru: `“${x.s}”`, sec: S3, dog: [x.h], bil: 1 } : { soru: `“${x.s}” Doğru mu?`, sec: [['d', 'Doğru'], ['y', 'Yanlış'], ['e', 'Bilmiyorum']], dog: x.h === 'n' ? ['e'] : [x.h] };
}
function ogYeniSoru(O, tip, id, b, ek) { // sorulacak bilginin sıradaki biçimi
  const k = O[tip][id], r = k ? k.r || 1 : 0, bic = ek && ek.deg ? (tip === 'l' || OG_D.find((q) => q.id === id).q ? 's' : 'a') : ogBicim(tip, id, r), s = Object.assign({ gun: b, tip, id, bic, r }, ek);
  if (bic === 'd') { const E = ogTipik(id); s.ev = E[(r + Math.floor(parseIso(b).getTime() / 864e5)) % E.length][0]; } if (k) s.on = { g: k.g, o: k.o, e: ogEski(tip, id, k) }; return s;
}
const ogBekleyen = (O, b) => ogBilgiler().map((x) => ({ x, k: O[x.tip][x.id] })).filter(({ k }) => k && ogGecikme(k, b) >= 0).sort((p, q) => ogGecikme(q.k, b) / ogBekle(q.k) - ogGecikme(p.k, b) / ogBekle(p.k)).map(({ x }) => x); // en çok gecikmiş önce
const ogSiradakiTekrar = (O, b) => { const x = ogBekleyen(O, b)[0]; return x ? ogYeniSoru(O, x.tip, x.id, b) : null; };
function ogGunlukSec(O, b) { // sıra: değişen bilgi, geçen ayın sorusu, sonra iki gün tekrar bir gün yeni
  const P = ogBilgiler(), kay = (x) => O[x.tip][x.id], deg = P.find((x) => kay(x) && ogEski(x.tip, x.id, kay(x))[2] !== ogDurum(x.tip, x.id)[2]); if (deg) return ogYeniSoru(O, deg.tip, deg.id, b, { deg: 1 });
  const ay = ogAySec(O, b); if (ay) return ay;
  const g = Math.floor(parseIso(b).getTime() / 864e5), tek = ogSiradakiTekrar(O, b), yeni = P.filter((x) => !kay(x)); if (tek && (g % 3 || !yeni.length)) return tek;
  const on = yeni.filter((x) => x.a), H = on.length ? on : yeni; if (!H.length) return null;
  const tip = g % 2 ? 'l' : 'd', S = H.filter((x) => x.tip === tip), x = (S.length ? S : H)[0]; return ogYeniSoru(O, x.tip, x.id, b);
}
function ogCevapla(O, s, v) {
  const q = ogKur(s), ok = q.dog === null ? null : v === 'e' && !(s.tip === 'd' && s.bic === 'a' && !s.r) ? null : q.dog.includes(v); s.c = v;
  if (s.tip === 'a') { (O.a[s.ay] || (O.a[s.ay] = {}))[s.id] = ok ? 1 : 0; const A = Object.keys(O.a).sort(); while (A.length > 36) delete O.a[A.shift()]; return; }
  const c = v === 'e' ? 'e' : s.tip === 'l' ? Number(v) : v; ogKoy(O, s.tip, s.id, c, s.tip === 'd' && s.bic === 'a' && !s.r ? ogDCevap(OG_D.find((x) => x.id === s.id), v) : ok, s.bic); s.son = ogBekle(O[s.tip][s.id]);
}

/* ---------- geçen ayın soruları: gerçek veriden kendiliğinden çıkar ---------- */
const OG_AS = ['ppfenf', 'enaylik', 'altyil', 'enfyon', 'bistyil', 'yuz', 'bistenf', 'usdyil'];
function ogAyVeri(ay) { // o ayın ve o ayda biten 1 yılın getirileri
  const i = KIYAS && KIYAS.ay ? KIYAS.ay.indexOf(ay) : -1, s = i > 12 ? KIYAS.s : null; if (!s) return null; const K = ['bist', 'altin', 'usd', 'ppf', 'tufe'], g = (k, n) => (s[k][i] / s[k][i - n] - 1) * 100;
  if (K.some((k) => [0, 1, 12, 13].some((n) => !(s[k][i - n] > 0)))) return null; const o = { a: {}, y: {} }; for (const k of K) { o.a[k] = g(k, 1); o.y[k] = g(k, 12); } o.y0 = (s.tufe[i - 1] / s.tufe[i - 13] - 1) * 100; return o;
}
const ogRe = (a, e) => ((1 + a / 100) / (1 + e / 100) - 1) * 100;
function ogAyKur(s) {
  const v = ogAyVeri(s.ay); if (!v) return null; const { a, y, y0 } = v, ad = ogAyAd(s.ay), AD = { bist: 'Borsa', altin: 'Altın', usd: 'Dolar', ppf: 'PPF' }, e1 = (x) => ogB(x, '%'), evet = (k, t1, t2) => ({ sec: [['1', t1], ['0', t2]], dog: [k ? '1' : '0'] });
  const re = (x) => `alım gücü %${virgul(Math.abs(x), 1)} ${x >= 0 ? 'arttı' : 'azaldı'}`, on = ogAy(s.ay), yil = `${ogBuyuk(ad)} sonunda biten 1 yılda`;
  const T = {
    ppfenf: () => ({ m: a.ppf - a.tufe, soru: `PPF’deki para ${ad} ayında enflasyonu yendi mi?`, ...evet(a.ppf > a.tufe, 'Yendi', 'Yenemedi'), cvp: `PPF ${e1(a.ppf)}, enflasyon ${e1(a.tufe)}: ${re(ogRe(a.ppf, a.tufe))}.`, ders: 'PPF hesapta hep artar. Asıl soru enflasyonu geçip geçmediği.' }),
    enaylik: () => { const L = Object.keys(AD).sort((p, q) => a[q] - a[p]); return { m: a[L[0]] - a[L[1]], soru: `${ogBuyuk(ad)} ayında hangisi en çok kazandırdı?`, sec: Object.keys(AD).map((k) => [k, AD[k]]), dog: [L[0]], cvp: `${L.map((k) => `${AD[k]} ${e1(a[k])}`).join(', ')}. Enflasyon ${e1(a.tufe)}.`, ders: 'Bir ayın birincisi gelecek ayı söylemez; sıra sık değişir.' }; },
    altyil: () => ({ m: y.altin - y.tufe, soru: `${yil} gram altın enflasyonu yendi mi?`, ...evet(y.altin > y.tufe, 'Yendi', 'Yenemedi'), cvp: `Gram altın ${e1(y.altin)}, enflasyon ${e1(y.tufe)}: ${re(ogRe(y.altin, y.tufe))}.`, ders: `Uzun dönemde 1 yıllık dönemlerin ${ogMetin(OG_D.find((x) => x.id === 'i7'), '{o|e}')} altın enflasyonu yendi.` }),
    enfyon: () => ({ m: y.tufe - y0, soru: `Yıllık enflasyon ${ad} ayında, bir ay öncesine göre ne yaptı?`, ...evet(y.tufe > y0, 'Yükseldi', 'Düştü'), cvp: `%${virgul(y0, 1)} iken %${virgul(y.tufe, 1)} oldu.`, ders: 'Enflasyonun düşmesi fiyatların düşmesi değildir; daha yavaş artması demektir.' }),
    bistyil: () => ({ m: y.bist - y.ppf, soru: `${yil} hangisi önde bitti?`, sec: [['bist', 'Borsa'], ['ppf', 'PPF']], dog: [y.bist > y.ppf ? 'bist' : 'ppf'], cvp: `BIST100 ${e1(y.bist)}, PPF ${e1(y.ppf)}, enflasyon ${e1(y.tufe)}.`, ders: 'Borsa uzun vadede öne geçse de tek bir yılda PPF’nin gerisinde kalması sık görülür.' }),
    yuz: () => { const d = 100 + Math.round(y.tufe), f = Math.max(6, Math.round(y.tufe * .4)); return { m: 9, soru: `1 yıl önce 100 TL tutan alışveriş ${ad} sonunda kaç TL’ye geldi?`, sec: [d - f, d, d + f].map((x) => [String(x), `${x} TL`]), dog: [String(d)], cvp: `Yıllık enflasyon %${virgul(y.tufe, 1)}. Kenarda duran 100 TL, eski parayla ${Math.round(1e4 / (100 + y.tufe))} TL’lik iş görüyor.`, ders: 'Para olduğu yerde dururken de erir; kaybı hesapta göremezsin.' }; },
    bistenf: () => ({ m: a.bist - a.tufe, soru: `Borsa ${ad} ayında enflasyonu yendi mi?`, ...evet(a.bist > a.tufe, 'Yendi', 'Yenemedi'), cvp: `BIST100 ${e1(a.bist)}, enflasyon ${e1(a.tufe)}: ${re(ogRe(a.bist, a.tufe))}.`, ders: 'Borsanın artıda kapanması yetmez; o ayki enflasyonu da geçmesi gerekir.' }),
    usdyil: () => ({ m: y.usd - y.tufe, soru: `${yil} dolar enflasyonu yendi mi?`, ...evet(y.usd > y.tufe, 'Yendi', 'Yenemedi'), cvp: `Dolar/TL ${e1(y.usd)}, enflasyon ${e1(y.tufe)}: ${re(ogRe(y.usd, y.tufe))}.`, ders: 'Kur yükselirken bile dolar tutan alım gücü kaybedebilir.' })
  };
  const q = T[s.id] && T[s.id](); return q ? Object.assign({ on }, q) : null;
}
function ogAyListe(ay) { // her ay sekiz kalıptan üçü; sonucu kıl payı olan sorulmaz
  const n = Number(ay.slice(0, 4)) * 12 + Number(ay.slice(5, 7)), L = OG_AS.map((_, i) => OG_AS[(n * 3 + i) % OG_AS.length]).filter((id) => { const q = ogAyKur({ ay, id }); return q && Math.abs(q.m) >= .2; }); return L.slice(0, 3);
}
const ogSonVeriAy = () => { if (!KIYAS || !KIYAS.ay) return null; for (let i = KIYAS.ay.length - 1; i > 12; i--) if (ogAyVeri(KIYAS.ay[i])) return KIYAS.ay[i]; return null; };
function ogAySec(O, b) {
  const ay = ogSonVeriAy(); if (!ay || ay < ogAyKay(b.slice(0, 7), -2)) return null; const id = ogAyListe(ay).find((k) => !O.a[ay] || O.a[ay][k] === undefined); return id ? { gun: b, tip: 'a', id, ay } : null;
}

/* ---------- soru kartı: Bugün ekranında günde bir, Öğren'de istenince ---------- */
const ogGunSoz = (n) => (n <= 10 ? `${n} gün` : n < 180 ? `${Math.round(n / 30)} ay` : '6 ay');
const ogOnce = (g) => { const n = ogGunFark(g, bugunIso()); return n < 1 ? 'bugün' : n < 45 ? `${n} gün önce` : `${Math.round(n / 30.4)} ay önce`; };
function ogCevapIc(s, q) { // cevaptan sonra: doğrusu, sayılar, neden
  const v = s.c, ok = q.dog === null ? null : q.dog.includes(v), dg = q.dog && q.sec.find(([k]) => k === q.dog[0])[1], bas = (et, soz) => `<div class="og-hk">${et}<span>${soz}</span></div>`, soz = `<p class="og-sn">${ok ? 'Bildin.' : `Doğrusu: ${dg}.`}</p>`;
  if (s.tip === 'a') return `${soz}<p class="og-p">${q.cvp}</p><p class="og-p sub" style="margin-top:6px">${q.ders}</p>`;
  let ic; const D0 = s.deg && s.on && s.on.e;
  if (s.tip === 'l') {
    const { z, l } = ogBul(s.id), [n, k, baz, et] = OG_H[s.id], say = `${n} olayın ${k} tanesinde tuttu (rastgele dönemde %${baz}).`, t = k / n >= .6;
    if (s.bic === 'a' && !s.r) { const w = v === 'e' ? undefined : ogTuttu(s.id, Number(v)); ic = `${bas(ogEt(et), w === undefined ? `Geçmişin çoğu: ${k / n >= .6 ? l.sec[0] : k / n <= .4 ? l.sec[1] : 'yarı yarıya'}.` : w === null ? 'Yazı tura gibi.' : w ? 'Geçmişin çoğu da böyle.' : 'Geçmişin çoğu tersini gösterdi.')}<p class="og-p">Beklenen “${l.sec[0].toLocaleLowerCase('tr-TR')}”: ${say} ${w === true && t ? ogDol(l.neden, l.h) : ogKop(l)}</p>`; }
    else ic = `${soz}<p class="og-p">${s.bic === 'd' && q.ev ? `${OG_K[s.id][2]} ${ogB(q.ev[2], OG_K[s.id][3])}. Bu, çoğunluğa uyan bir örnek. ` : ''}“${ogBuyuk(OG_DN[s.id].s)}” beklentisi ${say} ${t ? ogDol(l.neden, l.h) : ogKop(l)}</p><div class="og-hk" style="margin:10px 0 0"><span>Kanıt</span>${ogEt(et)}</div>`;
    if (D0) ic += `<p class="og-p" style="margin-top:8px"><b>Ne değişti?</b> Son cevapladığında ${D0[0]} olayda ${D0[1]} kez olmuştu, etiketi “${OG_ET[D0[2]][0]}” idi. ${ogAy(OG_AY)} sayımında ${n} olayda ${k} kez; etiketi artık “${OG_ET[et][0]}”.</p>`;
    ic += `<a class="lnk" href="#ogren/${z.id}">Zincirin tamamını gör</a>`;
  } else {
    const x = OG_D.find((d) => d.id === s.id), ilk = s.bic === 'a' && !s.r;
    const hk = `<span class="og-e ${x.h}">${OG_HK[x.h]}</span>`;
    ic = `${ilk ? bas(hk, ogDSoz(x, v)) : soz}<p class="og-p">${ogMetin(x, x.m)}</p>${ilk || s.bic === 'a' ? '' : `<div class="og-hk" style="margin:10px 0 0"><span>“${x.s}”</span>${hk}</div>`}`;
    if (D0) ic += `<p class="og-p" style="margin-top:8px"><b>Ne değişti?</b> Son cevapladığında hüküm “${OG_HK[D0[2]]}” idi${D0[0] ? ` (${D0[1]}/${D0[0]})` : ''}, ${ogAy(OG_AY)} sayımında “${OG_HK[x.h]}” oldu (${x.b[0]}).</p>`;
    ic += `<button class="lnk" ${kt('oggun', OG_HK[x.h], () => `<p>“${x.s}”</p>${ogDIc(x)}`)}>Neden?</button>`;
  }
  return ic + (s.son ? `<p class="note" style="margin-top:8px">${ogBuyuk(ogGunSoz(s.son))} sonra başka bir biçimde yeniden gelecek.</p>` : '');
}
function ogSoruIc(s, q, act) {
  const cv = s.c !== undefined, on = !cv && s.deg ? 'Son sayımda bu bilginin sonucu değişti. Önce sen söyle.' : !cv && s.on ? `Bunu ${ogOnce(s.on.g)} ${s.on.o === true ? 'bilmiştin.' : s.on.o === false ? 'bilememiştin.' : 'sormuştum.'}` : '';
  return `${on ? `<p class="note" style="margin:-4px 0 8px">${on}</p>` : ''}${q.on ? `<p class="og-on">${q.on}</p>` : ''}<p class="og-soz">${q.soru}</p>${cv ? ogCevapIc(s, q) : `<div class="${q.sec.length === 3 ? 'grid3' : 'grid2'}">${q.sec.map(([k, t]) => `<button class="btn ghost sm" data-act="${act}" data-v="${k}">${t}</button>`).join('')}</div>${q.bil ? `<button class="lnk" data-act="${act}" data-v="e">Bilmiyorum, göster</button>` : ''}`}`;
}
const ogSoruKart = (s, q, act, ust) => `<div class="card">${ust}${ogSoruIc(s, q, act)}</div>`;
let OG_BACIK = false; // Bugün'deki soru satırı: her açılışta kapalı başlar
const ogSatirB = (ad, oz, ic) => `<details class="kat" id="ogsoru"${OG_BACIK ? ' open' : ''}><summary><span class="ct">${ad}</span><small>${oz}</small></summary><div class="kat-ic">${ic}<a class="lnk" href="#ogren">Öğren bölümünü aç</a></div></details>`;
function ogBugun(isVar) {
  if (isVar || !D || !D.decision) return ''; const O = ogOku(), b = bugunIso(), H = ogHedef();
  const yeniS = ogSonuclar(O).filter((x) => !x.g).pop();
  if (yeniS) { const n = yeniS.S.filter((s) => s.p !== 50 && (s.p > 50) === (s.s === 1)).length; return ogSatirB(`${ogAy(yeniS.ay)} tahminlerin belli oldu`, `${n}/${yeniS.S.length}`, `<p class="og-p">${yeniS.S.length} tahminin ${n} tanesi doğru yöndeydi.</p><button class="btn sm" style="margin-top:12px" data-act="ogGit" data-v="tahmin">Sonuçlara bak</button>`); }
  if (H && ogGunFark(b, H.kilit) >= 0 && ogGunFark(b, H.kilit) <= 7 && b !== (O.s && O.s.ert) && OG_TS.some(([k]) => (O.t[H.ay] || {})[k] === undefined)) return ogSatirB(`${ogAy(H.ay)} için ne dersin?`, '5 tahmin', `<p class="og-p">Borsa, altın, dolar ve enflasyon için 5 kısa tahmin. Yeni ay başlamadan yaz, sonra ne kadar bildiğini gör.</p><div class="grid2" style="margin-top:12px"><button class="btn sm" data-act="ogGit" data-v="tahmin">Tahmin et</button><button class="btn ghost sm" data-act="ogErt">Bugün değil</button></div>`);
  let s = O.s && O.s.gun === b && O.s.id && (O.s.bic || O.s.tip === 'a') ? O.s : null; if (!KIYAS && (!s || s.tip === 'a')) return ''; // geçen ayın sorusu kıyas verisinden çıkar: gelince çizilir
  if (s && s.c === undefined && s.tip !== 'a' && (O[s.tip][s.id] || {}).g === b) s = null; // aynı bilgi bugün Öğren'de cevaplandı: yenisi seçilir
  let q = s && ogKur(s); if (!q) { s = ogGunlukSec(O, b); q = s && ogKur(s); if (!q) return ''; O.s = Object.assign(s, { ert: O.s && O.s.ert }); ogYaz(O); }
  return ogSatirB(s.tip === 'a' ? 'Geçen ay ne oldu?' : s.deg ? 'Bu bilgi değişti' : 'Bugünün sorusu', s.c === undefined ? 'cevapla' : 'cevapladın', ogSoruIc(s, q, 'ogGun'));
}

/* ---------- ilerleme ---------- */
function ogSayim(O, b) {
  const P = ogBilgiler(), K = P.map((x) => O[x.tip][x.id]), A = Object.values(O.a).flatMap((x) => Object.values(x));
  return { n: P.length, otur: K.filter((k) => k && ogSira(k) >= OG_OTUR).length, ogr: K.filter((k) => k && ogSira(k) < OG_OTUR).length, bek: ogBekleyen(O, b).length, ayN: A.length, ayD: A.filter((x) => x === 1).length };
}
function ogIlerleme() {
  const O = ogOku(), b = bugunIso(), S = ogSayim(O, b); if (OG.tk) return ogTekrarKart(O, b); const yz = (x) => (x / S.n * 100).toFixed(1);
  const kutu = () => `<p>Her bilgi sana aralıklarla geri gelir: bildikçe 3 gün, 10 gün, 1 ay, 3 ay ve 6 ay sonra. Bilemezsen ya da emin değilsen başa döner. Her gelişinde soru başka biçimde sorulur; ezber değil, mantık kalsın diye.</p><p>Arka arkaya ${OG_OTUR} kez bildiğin bilgi oturmuş sayılır. Bu en erken 43 günde olur.</p>${bks('Oturdu', String(S.otur))}${bks('Öğreniyorsun', String(S.ogr))}${bks('Henüz sorulmadı', String(S.n - S.otur - S.ogr))}${S.ayN ? bks('Geçen ayın soruları', `${S.ayD}/${S.ayN}`, '', 'gerçek veriden her ay üç soru') : ''}<p class="note">Bugün ekranında günde en çok bir soru çıkar. Etiketi değişen bilgi sırayı beklemeden gelir.</p>`;
  return `<div class="card og-il"><button ${kt('ogil', 'Ne kadarı aklında kaldı?', kutu)}><span><b>${S.otur}</b>/${S.n} bilgi oturdu</span><span class="og-bar" aria-hidden="true"><i style="width:${yz(S.otur)}%"></i><u style="width:${yz(S.ogr)}%"></u></span></button>${S.bek ? `<button class="btn sm" data-act="ogTkAc">${S.bek} tekrar</button>` : ''}</div>`;
}
function ogTekrarKart(O, b) {
  const s = OG.tk, q = ogKur(s); if (!q) { OG.tk = null; return ''; } const kal = ogBekleyen(O, b).length;
  return `${ogSoruKart(s, q, 'ogTkr', kb('Tekrar', { sag: kal ? `${kal} soru` : 'bitti' }))}<div class="${s.c !== undefined && kal ? 'grid2' : ''}">${s.c !== undefined && kal ? '<button class="btn sm" data-act="ogTkAc">Sıradaki</button>' : ''}<button class="btn ghost sm" style="width:100%" data-act="ogTkBit">${kal ? 'Sonra devam et' : 'Kapat'}</button></div>`;
}
const ogSatir = (id) => { const z = OG_Z.find((q) => q.id === id), a = z && z.yon.some((y) => ogAcik(y)); return z ? `<a class="kr-git" href="#ogren/${id}" style="text-decoration:none"><span class="ct">${{ altin: 'ABD faizi ve altın', abd: 'ABD borsası ve BIST', kur: 'Dolar/TL ve borsa' }[id]}</span><small>${a ? 'zincir çalışıyor' : 'neden zinciri'}</small></a>` : ''; }; // Altın ve Piyasa ekranlarındaki geçiş
const ogPiyasaSatir = () => ogSatir(OG_Z.find((z) => z.id === 'abd').yon.some((y) => ogAcik(y)) ? 'abd' : 'kur');

/* ---------- ekran ---------- */
function ekranOgren() {
  const alt = (location.hash || '').split('/')[1], z = OG_Z.find((q) => q.id === alt), sk = z ? 'zincir' : OG.sekme;
  const geri = `<a class="iconbtn" ${z ? 'href="#ogren" data-act="ogGeri" aria-label="Bütün zincirlere dön"' : 'href="#bugun" data-act="geri" aria-label="Geri dön"'}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5 8 12l6.5 6.5"/></svg></a>`;
  if (sk === 'tahmin' && KIYAS) { const O = ogOku(), g = ogSonuclar(O).filter((x) => !x.g); if (g.length) { g.forEach((x) => { O.t[x.ay].g = 1; }); ogYaz(O); } }
  const govde = z ? ogZincirDetay(z) : sk === 'zaman' ? ogZaman() : sk === 'tahmin' ? ogTahmin() : sk === 'dogru' ? ogDogru() : ogZincirListe();
  return `${head('Öğren', OG_ALT[sk], geri)}<div class="ky-tabs" role="tablist" aria-label="Öğren bölümleri">${OG_SEK.map(([k, a]) => `<button role="tab" class="${k === sk ? 'on' : ''}" aria-selected="${k === sk}" data-act="ogSekme" data-v="${k}">${a}</button>`).join('')}</div>${z ? '' : ogIlerleme()}${govde}
    <div class="note ky-alt-not">Geçmişi anlatır, geleceği söylemez. Hiçbir şey alım satım kararını değiştirmez; yatırım tavsiyesi değildir.</div>`;
}
EKRAN.ogren = ekranOgren;
SEK_YER.ogren = Object.fromEntries(OG_SEK.map(([k]) => [k, [null, 0, () => { OG.sekme = k; store.set('ogSekme', k, true); }]])); // #ogren/tahmin gibi bağlantılar; zincirlerin adıyla çakışmaz

let OG_DEN = false; // zincire listeden mi girildi: öyleyse geri düğmesi telefonun geri tuşuyla aynı işi yapar
document.addEventListener('click', (e) => {
  if (e.target.closest && e.target.closest('.og-z')) OG_DEN = true; else if (e.target.closest && e.target.closest('a[href^="#"]:not([data-act])')) OG_DEN = false;
  const b = e.target.closest && e.target.closest('[data-act^="og"]'); if (!b) return; const a = b.dataset.act, v = b.dataset.v, O = ogOku();
  if (a === 'ogSekme') { if (b.classList.contains('on') && !(location.hash || '').includes('/')) return basaDon(); OG.sekme = v; OG.son = null; OG.tk = null; store.set('ogSekme', v, true); if ((location.hash || '').includes('/')) return location.replace('#ogren'); if (window.BM_CIZ) window.BM_CIZ(); return window.scrollTo(0, 0); }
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
  if (a === 'ogGun') { if (!O.s || O.s.gun !== bugunIso() || O.s.c !== undefined) return; ogCevapla(O, O.s, v); ogYaz(O); titret(8); return ogCizDurarak(); }
  if (a === 'ogTkAc') { OG.tk = ogSiradakiTekrar(O, bugunIso()); if (window.BM_CIZ) window.BM_CIZ(); return window.scrollTo(0, 0); }
  if (a === 'ogTkr') { if (!OG.tk || OG.tk.c !== undefined) return; ogCevapla(O, OG.tk, v); ogYaz(O); titret(8); return ogCizDurarak(); }
  if (a === 'ogTkBit') { OG.tk = null; return ogCizDurarak(); }
});
document.addEventListener('toggle', (e) => { if (e.target && e.target.id === 'ogsoru') OG_BACIK = e.target.open; }, true);
