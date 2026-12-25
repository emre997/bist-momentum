/* Grafiklerdeki olay işaretleri, yanına eklenen çizgiler ve büyük konut grafiği. Hiçbiri kararı etkilemez.
   Olaylar: olaylar.json (metinler haberlerden elle yazıldı, siyasi olaylar yalnız olgu); sonrasındaki hareketler motordan: grafik.json → ol, yan (grafik.py).
   grafik.js ve kiyas.js'ten sonra yüklenir. */
'use strict';

let OL = [], OL_KM = null; // OL_KM: kamu bankası konut kampanyası (15 günlük görevde yenilenir)
const olUygula = (x) => { if (!(x && Array.isArray(x.L) && x.L.length)) return false; OL = x.L.filter((o) => o && /^\d{4}-\d\d-\d\d$/.test(o.t) && o.ad && o.y); OL_KM = x.kampanya && x.kampanya.m ? x.kampanya : null; return true; };
olUygula(store.get('olaylar', null));
fetch('olaylar.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then((x) => { const km = x && JSON.stringify(x.kampanya || null) !== JSON.stringify(OL_KM); if (x && (km || JSON.stringify(x.L) !== JSON.stringify(OL)) && olUygula(x)) { store.set('olaylar', x, true); if (window.BM_CIZ && !document.querySelector('#bk') && (/^#(liste|altin|kiyas|rapor)/.test(location.hash) || (km && /^(#bugun.*)?$/.test(location.hash)))) window.BM_CIZ(); } }).catch(() => { /* çevrimdışı: saklanan kopya */ });

const OL_K = { faiz: 'Faiz kararı', kur: 'Kur', siyaset: 'Siyaset', dunya: 'Dünya', piyasa: 'Piyasa', olay: 'Olay', karar: 'Devlet kararı' };
const olAd = (o) => o.ad, olR = (x) => (x === null || x === undefined ? '–' : grP(x, Math.abs(x) < 10 ? 1 : 0)), olS = (x) => (x === null || x === undefined || Math.abs(x) < 0.05 ? '' : x > 0 ? 'up' : 'dn');
function olEtki(o) { // olaydan önceki kapanışa göre: ilk iş günü, 1 hafta, 1 ay
  const r = GRF && GRF.ol && GRF.ol[o.t + (o.g ? 'g' : '')]; if (!r) return '';
  const L = [['xu', 'BIST100'], ['gram', 'Gram altın'], ['usd', 'Dolar/TL']].filter(([k]) => r[k]);
  return L.length ? `<div class="yol-k"><b>Sonra ne oldu?</b></div><div class="nb-t h"><span></span><span>ilk gün</span><span>1 hafta</span><span>1 ay</span></div>${L.map(([k, ad]) => `<div class="nb-t"><span>${ad}</span>${r[k].map((x) => `<span class="${olS(x)}">${olR(x)}</span>`).join('')}</div>`).join('')}` : '';
}
function olKonutEtki(o) { // aylık endeks: olay ayının sonuna göre
  const C = kyBaglam(); if (!C) return ''; const i = C.K.ay.indexOf(o.t.slice(0, 7)), F = C.K.s.tufe; if (i < 0) return '';
  const L = [['ist', 'İstanbul'], ['tr', 'Türkiye']].filter(([k]) => C.mevcut.includes(k)), f = (k, h) => (i + h <= C.iT ? (C.K.s[k][i + h] / C.K.s[k][i] / (F[i + h] / F[i]) - 1) * 100 : null);
  return `<div class="yol-k"><b>Konut fiyatı sonra ne yaptı?</b> Enflasyondan arındırılmış.</div><div class="nb-t h"><span></span><span>3 ay</span><span>6 ay</span><span>1 yıl</span></div>${L.map(([k, ad]) => `<div class="nb-t"><span>${ad}</span>${[3, 6, 12].map((h) => { const x = f(k, h); return `<span class="${olS(x)}">${olR(x)}</span>`; }).join('')}</div>`).join('')}`;
}
const OL_NOT = '<div class="note" style="margin-top:9px">Olaydan önceki kapanışa göre. O günlerde başka haberler de vardı; değişimin tamamı bu olaydan gelmez.</div>';
const olNot = (konut) => (konut ? OL_NOT.replace('Olaydan önceki kapanışa göre.', 'Olay ayının sonuna göre.') : OL_NOT);
const olIc = (o, konut) => `<p>${o.m}${o.u ? ` <a class="dn-l" href="${esc(o.u)}" target="_blank" rel="noopener">kaynak</a>` : ''}</p>${konut ? olKonutEtki(o) : olEtki(o)}`;
const olBaslik = (o) => `${o.ad}<small class="ol-t">${grTarih(o.t)}${OL_K[o.k] ? `, ${OL_K[o.k].toLocaleLowerCase('tr')}` : ''}</small>`;
function olListe(yer, a, b) { // yer: b borsa, a altın, k konut; aynı günün olayları tek noktada
  const G = {}; OL.filter((o) => o.y.includes(yer)).forEach((o) => { const g = grGun(o.t); if (g >= a && g <= b) (G[g] = G[g] || []).push(o); });
  return Object.keys(G).map(Number).sort((x, y) => x - y).map((g) => ({ g, L: G[g] }));
}
const olNokta = (q, yer) => olListe(yer, q.t[0], q.t[q.t.length - 1] + 6).map((e) => { let i = 0; while (i < q.t.length - 1 && q.t[i + 1] <= e.g) i++; if (i < q.t.length - 1 && Math.abs(q.t[i + 1] - e.g) < Math.abs(q.t[i] - e.g)) i++; return { i, L: e.L }; });
const olKutu = (L, konut) => (L.length === 1 ? olIc(L[0], konut) + olNot(konut) : L.map((o) => `<h4>${o.ad}</h4>${olIc(o, konut)}`).join('') + olNot(konut));
function olSatir(id, N, konut) { // grafiğin altındaki satır: listenin tamamı
  if (!N.length) return ''; const L = N.flatMap((n) => n.L).reverse();
  return `<button class="ol-s" ${kt('ol_' + id, 'Grafikteki olaylar', () => `<p>Dokununca ne olduğu ve sonrasında fiyatların ne yaptığı açılır.</p>${L.map((o) => `<details class="ol-d"><summary><span><b>${o.ad}</b><small>${grTarih(o.t)}</small></span></summary><div>${olIc(o, konut)}</div></details>`).join('')}${olNot(konut)}`)}><i></i><span>${L.length} olay işaretli. Noktaya dokun ya da listeyi aç.</span></button>`;
}
/* noktaya dokunma: parmak kaymadan kalkarsa en yakın olayın kutusu açılır */
let OL_B = null;
document.addEventListener('pointerdown', (e) => { const s = e.target.closest && e.target.closest('.gr-svg[data-gr]'); OL_B = s ? { x: e.clientX, y: e.clientY, s } : null; });
document.addEventListener('click', (e) => {
  const s = e.target.closest && e.target.closest('.gr-svg[data-gr]'), g = s && GR[s.dataset.gr], N = g && g.o.olay; if (!N || !N.length || !OL_B || OL_B.s !== s || Math.hypot(e.clientX - OL_B.x, e.clientY - OL_B.y) > 9) return;
  const r = s.getBoundingClientRect(), k = r.width / g.W, x = (e.clientX - r.left) / k, y = (e.clientY - r.top) / k; let en = null, d = 17;
  N.forEach((n, j) => { const u = Math.hypot(g.X(g.o.t[n.i]) - x, (g.Y(g.o.S[0].v[n.i]) - y) * 0.7); if (u < d) { d = u; en = j; } });
  if (en === null) return; const n = N[en], c = s.querySelectorAll('.ol-n')[en]; if (typeof grSec === 'function') grSec(s.dataset.gr, n.i);
  kutuAc(c || s, n.L.length === 1 ? olBaslik(n.L[0]) : `${grTarih(n.L[0].t)}: ${n.L.length} olay`, () => olKutu(n.L, g.o.konut));
});

/* ---------- yanına ekle: ikinci çizgi, kendi ölçeğinde ---------- */
const YN = { usd: ['Dolar/TL', (v) => num(v, 2)], faiz: ['TL faizi', (v) => `%${virgul(v, 1)}`], reel: ['ABD faizi', (v) => `%${virgul(v, 2)}`], dxy: ['Dolar endeksi', (v) => virgul(v, 1)], kredi: ['Kredi faizi', (v) => `%${virgul(v, 1)}`] };
const YN_AC = { faiz: "PPF'nin aylık net getirisinin yıllık karşılığı.", reel: "ABD'nin enflasyondan arındırılmış 10 yıllık faizi.", dxy: 'Doların altı büyük para birimine karşı değeri.', usd: '', kredi: 'Bankaların konut kredisinin ortalama yıllık faizi.' };
const YN_SEC = { xu: ['faiz', 'usd'], gram: ['reel', 'usd', 'dxy'], konut: ['kredi', 'faiz'] };
const ynAl = (id) => { const v = store.get('grYan_' + id, ''); return (YN_SEC[id] || []).includes(v) ? v : ''; };
function ynSeri(k) { // { t, v }: haftalık (faizler aylık)
  if (k === 'kredi') { const O = nbOn().konut, s = O && O.kredi && O.kredi.seri; if (!s) return null; const b = Number(O.kredi.bas.slice(0, 4)) * 12 + Number(O.kredi.bas.slice(5)) - 1; return { t: s.map((_, i) => olAySon(b + i)), v: s }; }
  const q = GRF && GRF.yan && GRF.yan[k]; if (!q || !q.v || q.v.length < 20) return null; let g = grGun(q.d0); return { t: q.a.map((x) => (g += x)), v: q.v };
}
const olAySon = (n) => Math.round(Date.UTC(Math.floor(n / 12), n % 12 + 1, 0) / 864e5);
const ynBul = (s, g) => { let a = 0, b = s.t.length - 1; if (g < s.t[0]) return null; while (b - a > 1) { const m = (a + b) >> 1; if (s.t[m] <= g) a = m; else b = m; } return s.v[s.t[b] <= g ? b : a]; };
function ynHaz(id, t) { // grafiğin günlerine oturtulmuş ikinci çizgi
  const k = ynAl(id), s = k && ynSeri(k); if (!s) return null; const v = t.map((g) => ynBul(s, g)); return v.filter((x) => x !== null).length > 5 ? { k, ad: YN[k][0], v, y: YN[k][1], s } : null;
}
function ynSoz(id, Y) { // son 10 yılda 3 aylık değişimler: o yükselirken ve düşerken asıl çizgi ne yaptı (aynı anda; sonrası değil)
  const ana = id === 'konut' ? olKonutDizi(KY.hedef, true, 0) : grDizi(id, 10); if (!ana) return ''; const A = { t: ana.t, v: ana.v }, R = [], son = A.t[A.t.length - 1];
  for (let g = son; g - 91 >= Math.max(A.t[0], Y.s.t[0]); g -= 28) { const a = ynBul(A, g), b = ynBul(A, g - 91), c = ynBul(Y.s, g), d = ynBul(Y.s, g - 91); if (a && b && c !== null && d !== null) R.push([a / b - 1, Y.k === 'usd' ? c / d - 1 : c - d]); }
  if (R.length < 40) return ''; const ort = Y.k === 'usd' ? R.map((x) => x[1]).sort((x, y) => x - y)[R.length >> 1] : 0, u = R.filter((x) => x[1] > ort), a = R.filter((x) => (Y.k === 'usd' ? x[1] <= ort : x[1] < 0)), p = (L) => Math.round(L.filter((x) => x[0] > 0).length / L.length * 100);
  if (u.length < 12 || a.length < 12) return ''; const ne = { xu: 'BIST100', gram: 'gram altın', konut: 'konut (enflasyona göre)' }[id], yil = Math.round((son - Math.max(A.t[0], Y.s.t[0])) / 365.25);
  return `Son ${yil} yılda 3 aylık dönemlerde ${ne}, ${Y.ad} ${Y.k === 'usd' ? 'hızlı artarken' : 'yükselirken'} <b>%${p(u)}</b>, ${Y.k === 'usd' ? 'yavaş artarken' : 'düşerken'} <b>%${p(a)}</b> oranında yükseldi. Aynı anda olanı anlatır, sonrasını söylemez.`;
}
function ynSecici(id, Y) {
  const L = YN_SEC[id].filter((k) => ynSeri(k)); if (!L.length) return ''; const sec = ynAl(id);
  return `<div class="yn"><span>Yanına ekle</span><div class="yn-s" role="group" aria-label="Yanına eklenecek çizgi">${L.map((k) => `<button class="${k === sec ? 'on' : ''}" aria-pressed="${k === sec}" data-act="grYan" data-id="${id}" data-v="${k}">${YN[k][0]}</button>`).join('')}</div></div>${Y ? `<p class="yn-p">${ynSoz(id, Y)}${YN_AC[Y.k] ? ` <span>${Y.ad}: ${YN_AC[Y.k]}</span>` : ''}</p>` : ''}`;
}

/* ---------- konut fiyatı, büyük grafik (Kıyas > Evim) ---------- */
const KG_SURE = [[3, '3 yıl'], [10, '10 yıl'], [0, "2010'dan"]];
function olKonutDizi(k, reel, yil) {
  const C = kyBaglam(); if (!C || !C.mevcut.includes(k)) return null; const P = C.K.s[k], F = C.K.s.tufe, T = C.iT, i0 = Math.max(0, yil ? T - yil * 12 : 0), t = [], v = [];
  for (let i = i0; i <= T; i++) if (P[i] > 0 && F[i] > 0) { t.push(olAySon(Number(C.K.ay[i].slice(0, 4)) * 12 + Number(C.K.ay[i].slice(5)) - 1)); v.push(reel ? P[i] / F[i] : P[i]); }
  if (v.length < 24) return null; const b = v[0]; return { t, v: v.map((x) => x / b * 100) };
}
function konutGrafik() {
  const k = KY.hedef, g = store.get('kgGor', 'reel') === 'tl' ? 'tl' : 'reel', s0 = Number(store.get('kgSure', 10)), sure = KG_SURE.some((x) => x[0] === s0) ? s0 : 10, q = olKonutDizi(k, g === 'reel', sure); if (!q) return '';
  const n = q.v.length - 1, son = q.v[n], zi = q.v.reduce((p, v, i) => (v > q.v[p] ? i : p), 0), dus = (son / q.v[zi] - 1) * 100, yer = k === 'tr' ? 'Türkiye' : 'İstanbul', ayY = (d) => kyAy(grIso(d).slice(0, 7)), Y = ynHaz('konut', q.t), N = olNokta(q, 'k');
  const oku = (i) => `<span>${ayY(q.t[i])}</span><b>${nf(0).format(q.v[i])}</b><span>${i === n ? `${ayY(q.t[0])} = 100` : `bugüne kadar ${grP((son / q.v[i] - 1) * 100)}`}</span>${Y ? `<em class="yn-o">${Y.ad} ${Y.v[i] === null ? '–' : Y.y(Y.v[i])}</em>` : ''}`;
  const y12 = q.v.length > 12 ? (son / q.v[n - 12] - 1) * 100 : null, nm = nbOn().konut, C = kyBaglam(), kr = nm && nm.kredi && nm.kredi.seri, H = kr && C ? nbKonutHal(C, k, kr) : null;
  const ne = `${g === 'reel' ? 'Enflasyondan arındırınca' : 'TL olarak'} ${yer} konutu 1 yılda ${y12 === null ? '–' : grP(y12)}${Math.abs(dus) >= 1 ? `, ${ayY(q.t[zi])} zirvesinin %${nf(0).format(Math.abs(dus))} altında` : ', bu dönemin zirvesinde'}.`;
  const neden = H ? `Kredi faizi yıllık %${nf(0).format(H.kr)}; pahalı kredi alıcıyı azaltıyor. ${g === 'reel' ? 'Fiyat TL olarak artsa da enflasyon daha hızlıysa çizgi iner.' : 'Bu çizginin büyük kısmı enflasyondur; alım gücü için «Reel»e bak.'}` : '';
  const ben = `Alacağın ya da elindeki ev genelde bu çizgiyle hareket eder, ama semt ve bina farkı büyüktür. Kendi evin için «Benim evim» bölümüne bak.`;
  return `<div class="card" id="konutgrafik">${kb('Konut fiyatı', { i: bi('kgnot', 'Konut fiyatı grafiği', '<p>Merkez Bankası’nın Konut Fiyat Endeksi: bankaların kredi için yaptırdığı değerlemelerden hesaplanır. Dönemin ilk ayı 100 sayılır.</p><p><b>Reel:</b> enflasyondan arındırılmış. Çizgi iniyorsa konut enflasyonun gerisinde kalıyor demektir, TL fiyatı artıyor olsa bile.</p><p>Yalnız geçmişi gösterir; tek bir dairenin fiyatı farklı olabilir.</p>'), sag: yer })}
    ${ucSatir(ne, neden, ben)}
    <div class="seg" style="margin-bottom:10px">${[['reel', 'Reel'], ['tl', 'TL']].map(([v, ad]) => `<button class="${g === v ? 'on' : ''}" aria-pressed="${g === v}" data-act="grKonut" data-a="kgGor" data-v="${v}">${ad}</button>`).join('')}</div>
    <div class="seg gr-seg">${KG_SURE.map(([y, ad]) => `<button class="${y === sure ? 'on' : ''}" aria-pressed="${y === sure}" data-act="grKonut" data-a="kgSure" data-v="${y}">${ad}</button>`).join('')}</div>
    ${grCiz('konut', { t: q.t, S: [{ v: q.v, renk: `var(--k-${k})`, w: 2.4 }], yan: Y, olay: N, konut: true, iki: !!Y, H: 210, log: g === 'tl' && sure !== 3, sifir: 100, y: (v) => nf(0).format(v), x: grXEtiket(q.t, sure === 3 ? 3 : 10), oku, etiket: `${yer} konut fiyatı, ${g === 'reel' ? 'enflasyondan arındırılmış' : 'TL'}` })}
    <div class="leje gr-lej"><span><i style="border-color:var(--k-${k})"></i>${yer}, ${ayY(q.t[0])} = 100</span>${Y ? `<span><i class="yn-c"></i>${Y.ad}, kendi ölçeğinde</span>` : ''}</div>${olSatir('konut', N, true)}${ynSecici('konut', Y)}</div>`;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-act="grYan"],[data-act="grKonut"]'); if (!b) return;
  if (b.dataset.act === 'grYan') store.set('grYan_' + b.dataset.id, ynAl(b.dataset.id) === b.dataset.v ? '' : b.dataset.v, true); else store.set(b.dataset.a, b.dataset.a === 'kgSure' ? Number(b.dataset.v) : b.dataset.v, true);
  const y = window.scrollY; if (window.BM_CIZ) window.BM_CIZ(); window.scrollTo(0, y);
});

/* ---------- BIST100 ve gram altın kartlarının üç satırı ---------- */
const olDeg = (q, gun) => { const n = q.v.length - 1, g = q.t[n] - gun; if (g < q.t[0] - 4) return null; const b = ynBul(q, Math.max(g, q.t[0])); return b ? (q.v[n] / b - 1) * 100 : null; };
function olSonIki(yer) { // son iki olay, kısa: «Neden?» satırı için
  const L = OL.filter((o) => o.y.includes(yer) && o.t <= D.dataDate).slice(-2); return L.length ? `Son büyük olaylar: ${L.map((o) => `${o.ad.replace(/[.:].*$/, (m) => (m.length < 3 ? '' : m))} (${kisaTarih(o.t)})`).join('; ')}.` : '';
}
function ucGrafik(tip) {
  const q = grDizi(tip, 1); if (!q || q.v.length < 30) return ''; const n = q.v.length - 1, f = (q.v[n] / q.o[n] - 1) * 100, a1 = olDeg(q, 30), y1 = olDeg(q, 365), M = D.market;
  const ne = `${tip === 'xu' ? 'BIST100' : 'Gram altın'} 1 ayda ${grP(a1, 1)}, 1 yılda ${grP(y1)}. 200 günlük ortalamasının %${nf(0).format(Math.abs(f))} ${f >= 0 ? 'üstünde' : 'altında'}.`;
  if (tip === 'xu') return ucSatir(ne, olSonIki('b'), M.ok ? `Kesikli çizginin (${num(M.sma200)}) üstünde olduğu sürece hisse alımı açık.` : `Kesikli çizginin (${num(M.sma200)}) üstünde kapatınca hisse alımı açılır. O güne kadar ${anDurum().n ? 'yeni hisse alınmıyor' : anDurum().yer}.`);
  return ucSatir(ne, olSonIki('a'), ''); // «Benim için ne demek?» Altın › Nabız'da
}
function anAltin() {
  const S = anDurum(), T = D.gold && D.gold.trigger, sec = kuralSecimi(); if (sec === null) return '';
  const s = sec === 'ALTIN' ? `Boştaki paranın yeri altın${altinSecimi() === 'PPF' ? '; sen sıçrama sönene kadar PPF’de bekliyorsun' : ''}` : "Boştaki paranın yeri PPF, altın almıyorsun";
  return `${s}. ${T ? `${kisaTarih(T.date)} kapanışında gram altın ${num(T.need)} TL'nin ${T.side === 'giris' ? 'altındaysa' : 'üstündeyse'} bu değişmez.` : S.is ? anIs(S) : ''}`;
}
function anAltinNeden(O, t, uf, df) { // altını zorlayan ve taşıyan iki dış etken + PPF
  const L = []; if (O.us && uf !== null) L.push(`ABD faizi 6 ayda %${virgul(O.us.once, 1)}'${kyEk(Math.round(O.us.once * 10) % 10 || Math.round(O.us.once))} %${virgul(O.us.v, 1)}'${kyEkE(Math.round(O.us.v * 10) % 10 || Math.round(O.us.v))} ${uf >= .1 ? 'çıktı' : uf <= -.1 ? 'indi' : 'geldi'}`);
  if (O.dxy && df !== null) L.push(`dolar dünyada ${df >= 1 ? 'güçlendi' : df <= -1 ? 'zayıfladı' : 'yerinde saydı'}`);
  return `${L.length ? buyukHarf(L.join(', ')) + '. ' : ''}${t.ppf12 > t.ret12m ? `Bu arada PPF 12 ayda %${nf(0).format(t.ppf12)} kazandırdı, altının önüne geçti.` : `Altın 12 ayda PPF'den ${nf(0).format(t.ret12m - t.ppf12)} puan çok kazandırdı.`}`;
}
function anKonutNeden(f, simdiF, once, satis, pay) {
  return `Kredi faizi 6 ayda %${nf(0).format(once)}'${kyEk(Math.round(once))} %${nf(0).format(simdiF)}'${kyEkE(Math.round(simdiF))} ${f >= 1 ? 'çıktı' : f <= -1 ? 'indi' : 'geldi'}. ${satis !== null && satis !== undefined ? `Satışlar geçen yıla göre ${nbIsaretli(satis)}${pay ? `, alıcıların %${nf(0).format(pay)} kadarı kredi kullanıyor` : ''}.` : ''}`;
}
function anKonut(hal, S, N) {
  return hal === 'iyi' ? `Ev alacaksan beklemek pahalıya gelebilir: geçmişte böyle dönemlerin %${S.a[0]} kadarında fiyat 6 ay sonra da enflasyonu geçti. Evin varsa değeri korunuyor.`
    : hal === 'kotu' ? `Ev alacaksan acele ettiren bir tablo yok. Evin varsa değeri bir süre enflasyonun gerisinde kalabilir.` : 'Ev alacaksan ne acele ettiren ne de bekleten belirgin bir tablo var.';
}
