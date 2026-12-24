/* Kıyas › Evim: üç bölüm (Alsam mı?, Fiyatlar, Benim evim) ve «Ev için şimdi mi, sonra mı?» kartı.
   Kart, paranın bugün durduğu yere göre cevap verir: şimdi almak mı, 12 ay bekleyip almak mı? Tanımlar hesaptan önce yazıldı (EK 36). Yalnız gösterir, kararı değiştirmez. gecmisten.js'ten sonra yüklenir. */
'use strict';

/* ---------- üç bölüm ---------- */
const EV_BOL = [['al', 'Alsam mı?'], ['fiyat', 'Fiyatlar'], ['benim', 'Benim evim']];
KY.ev = store.get('kyEv', 'al'); if (!EV_BOL.some(([k]) => k === KY.ev)) KY.ev = 'al';
function evBolum(k) { KY.ev = k; store.set('kyEv', k, true); } // başka ekrandan gelen bağlantılar doğru bölümü açar
function evEkrani(C) {
  const seg = (L, on, act, ad, c = '') => `<div class="seg ${c}"${act === 'evBolum' ? ' data-bolum' : ''} role="group" aria-label="${ad}">${L.map(([k, a]) => `<button class="${k === on ? 'on' : ''}" aria-pressed="${k === on}" data-act="${act}" data-v="${k}">${a}</button>`).join('')}</div>`;
  const kart = { al: () => kyEkKart('evAlKart', C) || kyEkKart('evBozKart', C), fiyat: () => kyEkKart('konutNabzi', C) + kyEkKart('konutGrafik'), benim: () => kyBenKart(C) + kyKiraKart() };
  return `<div class="ky-ust">${seg(EV_BOL, KY.ev, 'evBolum', 'Evim bölümleri', 'ev-3')}<div class="ev-y"><span>Fiyat endeksi</span>${seg([['ist', 'İstanbul'], ['tr', 'Türkiye']], KY.hedef, 'kyHedef', 'Konut endeksi', 'ev-2')}</div></div>${kart[KY.ev]() || '<div class="card"><div class="small sub">Konut verisi şu an alınamadı. Motor bir sonraki çalışmada yeniden dener.</div></div>'}`;
}

/* ---------- şimdi mi, sonra mı? ---------- */
const EV_PARA = { ppf: ['PPF', "parasını PPF'de tutandan", 'PPF'], altin: ['Altın', 'parasını altın olarak tutandan', 'altın'], usd: ['Dolar', 'parasını dolar olarak tutandan', 'dolar'], bist: ['Borsa', 'parasını borsada tutandan', 'borsada'], kredi: ['Kredi', '', 'kredi'] };
let EV_P = store.get('evPara', 'ppf'), EV_K = store.get('evKira', true) !== false, EV_B = null; // paranın yeri; kira ödüyor mu; bir kez hesaplanan koşul geçmişi
const evKiraOran = () => { const r = kyKiraSon(); return r ? kyKiraNet(r) : KY_KIRA_BUGUN; }; // yılda, evin fiyatının yüzdesi
function evKosul(C, h) { // 2015-01'den beri her ayın koşul sayısı: Map(ay sırası → 0-4)
  const a = `${C.K.uretim}|${C.iT}|${h}`; if (EV_B && EV_B.a === a) return EV_B.m; const m = new Map(), i0 = C.K.ay.indexOf('2015-01');
  for (let i = i0; i >= 0 && i <= C.iT; i++) { const x = gcEvHal(C, h, C.iT - i); if (x) m.set(i, x.p); } EV_B = { a, m }; return m;
}
const evGrup = (p) => (p >= 3 ? 'iyi' : p === 2 ? 'orta' : 'zayif');
function evOlc(C, h, v, kira, n = 12) { // { n: normal %, iyi|orta|zayif: { p, y:[ilk yarı, son yarı], k: karar, ay, d: ayrı dönem } }
  const M = evKosul(C, h), S = C.K.s, K = nbOn().konut.kredi, b0 = C.K.ay.indexOf(K.bas), yil = n / 12, T = [...M.keys()].filter((i) => i + n <= C.iT); if (T.length < 60) return null;
  const W = new Map(T.map((i) => [i, S[h][i + n] / S[h][i] * (1 + kira / 100) ** yil > (v === 'kredi' ? (1 + K.seri[i - b0] / 100) ** yil : S[v][i + n] / S[v][i])])), pay = (L) => L.filter((i) => W.get(i)).length / L.length * 100, orta = T[Math.floor(T.length / 2)], N = pay(T), R = { n: N };
  ['iyi', 'orta', 'zayif'].forEach((g) => { const L = T.filter((i) => evGrup(M.get(i)) === g); if (!L.length) return; const y = [L.filter((i) => i < orta), L.filter((i) => i >= orta)].filter((z) => z.length >= 6).map(pay), p = pay(L);
    R[g] = { p, y, ay: L.length, d: 1 + L.filter((i, j) => j && i - L[j - 1] > 6).length, k: p >= 60 && p >= N + 10 && y.every((q) => q >= 50) ? 1 : p <= 40 && p <= N - 10 && y.every((q) => q <= 50) ? -1 : 0 }; });
  R.lv = R.iyi && R.zayif ? (R.iyi.k !== 0) + (R.zayif.k !== 0) : 0; return R;
}
const EV_SOZ = { 1: 'Beklemek pahalıya gelebilir.', '-1': 'Fiyat için acele yok.', 0: 'Belirgin bir işaret yok.' };
const evTaksit = (tutar, yillik, ay) => { const r = (1 + yillik / 100) ** (1 / 12) - 1; return tutar * r / (1 - (1 + r) ** -ay); };
function evBozKart(C) { const B = kyBozIc(C); return B ? `<div class="card" id="kyBoz">${kb('Neyi bozdurayım?')}${B.ic}</div>` : ''; } // kredi verisi gelmediyse koşullar hesaplanamaz, bu bölüm yine görünür
function evAlKart(C) {
  const h = KY.hedef, H = gcEvHal(C, h), o = gcEvHal(C, h, 1); if (!H) return ''; const P = ['ppf', 'altin', 'usd', 'bist'].filter((k) => C.mevcut.includes(k)).concat('kredi'), v = P.includes(EV_P) ? EV_P : P[0], kr = evKiraOran(), R = evOlc(C, h, v, EV_K ? kr : 0); if (!R || !R[H.hal]) return '';
  const G = R[H.hal], R2 = evOlc(C, h, v, EV_K ? kr : 0, 24), Q = EV_PARA[v], yer = h === 'tr' ? 'Türkiye' : 'İstanbul', S = C.K.s, T = C.iT, faiz = nbOn().konut.kredi.seri[T - C.K.ay.indexOf(nbOn().konut.kredi.bas)], yz = (x) => `%${Math.round(x)}`, kre = v === 'kredi', p12 = D.ppf && D.ppf.ret12;
  const kac = (n) => (T - n >= 0 && S[v] ? ((S[v][T] / S[h][T]) / (S[v][T - n] / S[h][T - n]) - 1) * 100 : null), ev12 = (S[h][T] / S[h][T - 12] - 1) * 100, kutu = (a, b, c = '', alt = '') => `<div><div class="k1">${a}</div><div class="k2 ${c}">${b}</div>${alt ? `<small>${alt}</small>` : ''}</div>`;
  const say = kre ? `${kutu('Kredi faizi', `%${virgul(faiz, 1)}`, '', 'yıllık')}${kutu('Ev fiyatı', nbIsaretli(ev12), '', 'son 1 yıl')}${kutu('1 milyon TL', `${num(Math.round(evTaksit(1e6, faiz, 120) / 100) * 100)}`, '', '10 yıl, aylık taksit')}` : [[12, 'son 1 yılda'], [36, 'son 3 yılda'], [60, 'son 5 yılda']].map(([n, a]) => { const x = kac(n); return kutu(a, x === null ? '–' : Math.abs(x) < 0.5 ? '%0' : nbIsaretli(x), x === null || Math.abs(x) < 0.5 ? '' : kySinif(x)); }).join('');
  const neden = kre ? `Bugünkü gibi dönemlerde krediyle alanın evi, 12 ayda ayların %${Math.round(G.p)} kadarında faizden çok kazandırdı.` : `Bugünkü gibi dönemlerde şimdi alan, 12 ay sonra ayların %${Math.round(G.p)} kadarında ${Q[1]} iyi durumdaydı.`;
  const not = v === 'ppf' && p12 ? (faiz > p12 ? `Paran yetiyorsa kredi pahalı: faizi yılda %${virgul(faiz, 1)}, PPF'nin son 1 yılı net %${virgul(p12, 1)}.` : `Kredi faizi (%${virgul(faiz, 1)}) PPF'nin son 1 yıllık net getirisinin (%${virgul(p12, 1)}) altında.`)
    : v === 'altin' ? `Altının geçmişi son yılların rekor yükselişini içerir, bu yüzden oran düşüktür.${kac(12) < -3 ? ' Son 1 yılda tersi oldu: ev altını geçti.' : ''}` : v === 'bist' ? 'BIST100 ile ölçüldü; senin hisselerin farklı hareket eder.' : kre && p12 ? `Bu faiz, PPF'nin son 1 yıllık net getirisinin (%${virgul(p12, 1)}) ${faiz > p12 ? 'üstünde; peşinat büyüdükçe bedel düşer' : 'altında'}. Faiz inerse krediyi yenileme şansı hesapta yok.` : '';
  const kiraS = EV_K ? `Ödediğin kira hesaba katıldı: yılda evin fiyatının %${virgul(kr, 1)} kadarı. <button class="lnk" data-act="evKiraGit">Kiranı gir</button>` : "Yalnız fiyat karşılaştırıldı. Evi kiraya vereceksen Evet'i seç.";
  const tb = (g, a) => { const x = R[g], y = R2 && R2[g]; return x ? `<div class="nb-t"><span>${a}</span><b>${yz(x.p)}</b><span>${y ? yz(y.p) : '–'}</span><span>${x.ay} ay</span></div>` : ''; };
  const ic = `<p>Soru şu: evi şimdi almak mı, 12 ay bekleyip almak mı daha iyi sonuç verdi? Alış masrafını iki durumda da ödersin, bu yüzden hesapta yok.</p><p>2015'ten beri her ay dört fiyat koşuluna bakıldı ve sonrası, paranın durduğu yere göre ölçüldü (${yer}${EV_K ? ', kira dahil' : ', kira hariç'}).</p>
    <div class="nb-t h"><span>${kre ? 'Ev faizi geçti' : 'Şimdi alan önde'}</span><span>12 ay</span><span>24 ay</span><span>örnek</span></div>${tb('iyi', '3-4 koşul')}${tb('orta', '2 koşul')}${tb('zayif', '0-1 koşul')}<div class="nb-t"><span>Bütün aylar</span><b>${yz(R.n)}</b><span>${R2 ? yz(R2.n) : '–'}</span><span></span></div>
    <div class="gv-k"><h4>Ne kadar güvenilir? ${R.lv ? gvIsaret(R.lv) : ''}</h4><div class="gv-m${R.lv === 2 ? ' ok' : ''}"><i></i><span>${R.lv === 2 ? 'Koşullar iyiyken de zayıfken de yol gösterdi, iki yarı dönemde de' : R.lv === 1 ? 'Koşullar yalnız bir uçta yol gösterdi; öbür uçta normalden ayrılmadı' : `Koşullar ${kre ? 'burada' : `parası ${Q[2]} olan için`} yol göstermedi`}</span></div><div class="gv-m"><i></i><span>Örnek az: ${H.hal === 'iyi' ? '3-4' : H.hal === 'orta' ? '2' : '0-1'} koşullu ${G.d} ayrı dönem var</span></div></div>
    <div class="yol-k">Sonuç cümlesi ancak oran %60'ı geçer ya da %40'ın altına inerse, normalden en az 10 puan ayrılırsa ve iki yarı dönemde de aynı yöndeyse değişir. ${yer} geneli fiyat endeksidir: beğendiğin dairenin fiyatı, pazarlık ve ihtiyacın bu hesapta yok. Yatırım tavsiyesi değildir.</div>`;
  const E = GC_EV[h], te = (q, a) => `<div class="nb-t"><span>${a}</span><b>%${q[0]}</b><span>${kyD(q[1])}</span><span>${kyD(q[3])}</span></div>`;
  const enf = `<p>Dört soru, her biri evet ya da hayır. 2015'ten beri her ay aynı dört soru soruldu ve sonra ne olduğuna bakıldı (${yer}).</p><div class="nb-t h"><span></span><span>12 ayda enflasyonu geçti</span><span>12 ay sonra</span><span>24 ay sonra</span></div>${te(E.iyi, '3-4 evet')}${te(E.orta, '2 evet')}${te(E.zayif, '0-1 evet')}<div class="yol-k">Son iki sütun, fiyatın enflasyondan arındırılmış ortanca değişimi. Normalde ayların %${E.n} kadarında fiyat 12 ay sonra enflasyonu geçti.</div>
    <div class="gv-k"><h4>Ne kadar güvenilir? ${gvIsaret(2)}</h4><div class="gv-m ok"><i></i><span>Sonuçlara bakmadan koyduğum sınavı iki bölgede ve iki yarı dönemde de geçti</span></div><div class="gv-m"><i></i><span>Örnek az: 3-4 evet denen yalnız ${E.iyi[5]} ayrı dönem var</span></div></div>`;
  const kat = (id, ad, oz, x) => `<details class="nb-dn evk-d" data-kat="${id}"${ACIK[id] ? ' open' : ''}><summary>${ad}<small>${oz}</small></summary><div>${x}</div></details>`, B = kyBozIc(C);
  return `<div class="card" id="evzaman">${kb('Ev için şimdi mi, sonra mı?', { i: bi('evzaman', 'Şimdi mi, sonra mı?', ic) })}
    <div class="evk-s">Paran nerede?</div><div class="seg gc-s evk-p" role="group" aria-label="Paran nerede?">${P.map((k) => `<button class="${k === v ? 'on' : ''}" aria-pressed="${k === v}" data-act="evPara" data-v="${k}">${EV_PARA[k][0]}</button>`).join('')}</div>
    <div class="ev-y"><span>Kira ödüyor musun?</span><div class="seg ev-2" role="group" aria-label="Kira ödüyor musun?">${[[1, 'Evet'], [0, 'Hayır']].map(([k, a]) => `<button class="${!!k === EV_K ? 'on' : ''}" aria-pressed="${!!k === EV_K}" data-act="evKira" data-v="${k}">${a}</button>`).join('')}</div></div>
    <p class="evk-k">${EV_SOZ[G.k]}${R.lv ? gvIsaret(R.lv) : ''}</p><p class="evk-n">${neden}</p>
    <div class="evk-b" role="img" aria-label="${kre ? 'Ev faizi geçti' : 'Şimdi alan önde'} ${yz(G.p)}, ${kre ? 'geçemedi' : 'bekleyen önde'} ${yz(100 - Math.round(G.p))}, normali ${yz(R.n)}"><i style="width:${G.p.toFixed(1)}%"></i><u style="left:${R.n.toFixed(1)}%"></u></div>
    <div class="evk-e"><span><b>${yz(G.p)}</b>${kre ? 'ev faizi geçti' : 'şimdi alan önde'}</span><span><b>%${100 - Math.round(G.p)}</b>${kre ? 'geçemedi' : 'bekleyen önde'}</span></div><div class="nb-a"><u class="nb-im"></u>kırmızı çizgi: bütün ayların normali, ${yz(R.n)}</div>
    <div class="evk-s">${kre ? 'Kredinin bedeli' : 'Bu para ne kadar ev alıyor?'}</div><div class="kutular evk-u">${say}</div>
    <p class="evk-n">${not ? not + ' ' : ''}${kiraS}</p>
    ${kat('evkosul', 'Fiyat koşulları', `${H.p}/4${o && o.p !== H.p ? `, geçen ay ${o.p}/4` : ''}`, `<div class="ev-b">${H.L.map(([q, s, a]) => `<span class="ev-m${q ? ' ok' : ''}"><i aria-hidden="true"></i><span>${s}<small>${a}</small></span><b>${q ? 'evet' : 'hayır'}</b></span>`).join('')}</div><button class="lnk" ${kt('evenf', 'Koşullar ve enflasyon', enf)}>Geçmişte enflasyonu geçti mi?</button>`)}${B ? kat('evboz', 'Neyi bozdurayım?', B.oz, `<div id="kyBoz">${B.ic}</div>`) : ''}</div>`;
}

document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-act="evBolum"],[data-act="evPara"],[data-act="evKira"],[data-act="evKiraGit"]'); if (!b) return; const a = b.dataset.act;
  if (a === 'evBolum') { if (KY.ev === b.dataset.v) return; evBolum(b.dataset.v); if (window.BM_CIZ) window.BM_CIZ(); return window.scrollTo(0, 0); }
  if (a === 'evKiraGit') { evBolum('benim'); KY.ac.kira = true; store.set('kyAc', KY.ac, true); if (window.BM_CIZ) window.BM_CIZ(); const el = document.getElementById('kyKiraKart'); return el && el.scrollIntoView({ block: 'start' }); }
  if (a === 'evPara') { EV_P = b.dataset.v; store.set('evPara', EV_P, true); } else { EV_K = b.dataset.v === '1'; store.set('evKira', EV_K, true); }
  const C = kyBaglam(), el = document.getElementById('evzaman'); if (C && el) el.outerHTML = evAlKart(C); // yalnız kart yenilenir, sayfa yerinde kalır
});
